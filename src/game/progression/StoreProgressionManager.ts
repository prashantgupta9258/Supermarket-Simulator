import type { TransactionManager } from '../checkout/TransactionManager';
import type { ExpenseManager } from '../business/ExpenseManager';
import type { PurchaseManager } from '../business/PurchaseManager';
import type { BusinessAnalytics } from '../business/BusinessAnalytics';
import type { InventoryManager } from '../inventory/InventoryManager';
import type { EmployeeManager } from '../employees/EmployeeManager';
import type { CustomerManager } from '../customers/CustomerManager';
import { ReputationManager, type ReputationSerializedState } from './ReputationManager';
import { UpgradeManager, type UpgradePurchaseResult, type UpgradeSerializedState } from './UpgradeManager';
import { AchievementManager, type AchievementSerializedItem } from './AchievementManager';
import type { LifetimeStatsManager } from './LifetimeStatsManager';
import type {
  EmployeeRole,
  ProgressionNotification,
  ProgressionStateSnapshot,
  StoreLevelDefinition,
  UpgradeEffectModifiers,
  UpgradeId,
} from '../types';

export const PROGRESSION_STORAGE_KEY = 'supermarket_sim_progression_v1';

export const STORE_LEVELS: StoreLevelDefinition[] = [
  {
    level: 1,
    title: 'Corner Market',
    requiredRevenue: 0,
    requiredTransactions: 0,
    requiredReputation: 0,
    rewards: ['Starter Supermarket Operations', 'Access to Level 1 Store Upgrades'],
  },
  {
    level: 2,
    title: 'Neighborhood Grocer',
    requiredRevenue: 120,
    requiredTransactions: 8,
    requiredReputation: 54,
    rewards: [
      'Unlocks Level 2 Upgrades (Staff Training & Promotions)',
      'Unlocks Smart Restock, Queue Comfort, Floor & Wall Decor',
    ],
  },
  {
    level: 3,
    title: 'Community FreshMart',
    requiredRevenue: 420,
    requiredTransactions: 22,
    requiredReputation: 62,
    rewards: [
      'Unlocks Level 3 Upgrades (Hospitality Desk & Grand Decor Pack)',
      'Unlocks Rising Flagship Milestone',
    ],
  },
  {
    level: 4,
    title: 'Metro Supermarket',
    requiredRevenue: 1100,
    requiredTransactions: 50,
    requiredReputation: 70,
    rewards: [
      '+1 Bonus Max Employee Roster Capacity',
      'Metro Supermarket Prestige Status',
    ],
  },
  {
    level: 5,
    title: 'Premier Hypermarket',
    requiredRevenue: 2400,
    requiredTransactions: 95,
    requiredReputation: 78,
    rewards: [
      '+1 Bonus Concurrent Shopper Capacity',
      'Premier Hypermarket Prestige Status',
    ],
  },
  {
    level: 6,
    title: 'Grand Retail Empire',
    requiredRevenue: 5000,
    requiredTransactions: 175,
    requiredReputation: 86,
    rewards: [
      'Maximum Supermarket Level Achieved',
      'Master Grocer Legacy Recognition',
    ],
  },
];

interface ProgressionSaveData {
  version: 1;
  savedAt: number;
  storeLevel: number;
  unlockedLevels: number[];
  totalEmployeesHiredEver: number;
  hasProfitableDayEver: boolean;
  reputation: ReputationSerializedState;
  upgrades: UpgradeSerializedState;
  achievements: AchievementSerializedItem[];
}

export interface ProgressionDeps {
  transactionManager: TransactionManager;
  expenseManager: ExpenseManager;
  purchaseManager: PurchaseManager;
  businessAnalytics: BusinessAnalytics;
  inventoryManager: InventoryManager;
  employeeManager: EmployeeManager;
  customerManager: CustomerManager;
  lifetimeStatsManager: LifetimeStatsManager;
}

/**
 * Central Store Progression orchestrator combining Store Levels (1–6),
 * live Reputation, Store Upgrades, Achievements, notifications, and LocalStorage persistence.
 */
export class StoreProgressionManager {
  private deps: ProgressionDeps;
  private reputation = new ReputationManager();
  private upgrades = new UpgradeManager();
  private achievements = new AchievementManager();

  private storeLevel = 1;
  private unlockedLevels = new Set<number>([1]);
  private totalEmployeesHiredEver = 0;
  private hasProfitableDayEver = false;

  private notificationQueue: ProgressionNotification[] = [];
  private activeNotification: ProgressionNotification | null = null;
  private notificationTimer = 0;
  private nextNotifSeq = 1;

  private externalPositiveRepBonus = 0;
  private externalQueueGraceBonus = 0;

  private listeners = new Set<() => void>();

  constructor(deps: ProgressionDeps) {
    this.deps = deps;
    this.loadFromStorage();
    // Sync initial lifetime stats cleanly without faking rewards
    this.totalEmployeesHiredEver = Math.max(
      this.totalEmployeesHiredEver,
      this.deps.employeeManager.getEmployeeCount()
    );
    this.deps.lifetimeStatsManager.syncUpgradeSpendFloor(this.upgrades.getTotalSpend());
  }

  public setExternalReputationBonuses(params: {
    positiveRepMultiplierBonus: number;
    queueWaitGraceBonusSeconds: number;
  }): void {
    this.externalPositiveRepBonus = Math.max(0, Math.min(1.5, params.positiveRepMultiplierBonus));
    this.externalQueueGraceBonus = Math.max(0, Math.min(60, params.queueWaitGraceBonusSeconds));
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    for (const cb of this.listeners) cb();
  }

  public getStoreLevel(): number {
    return this.storeLevel;
  }

  public getEffectModifiers(): UpgradeEffectModifiers {
    const base = this.upgrades.getEffectModifiers(this.storeLevel);
    return {
      ...base,
      positiveRepMultiplier: base.positiveRepMultiplier + this.externalPositiveRepBonus,
      queueWaitGraceBonusSeconds: base.queueWaitGraceBonusSeconds + this.externalQueueGraceBonus,
    };
  }

  public dismissNotification(): void {
    this.activeNotification = null;
    this.notificationTimer = 0;
    this.promoteNextNotification();
    this.notify();
  }

  private enqueueNotification(notif: Omit<ProgressionNotification, 'id'>): void {
    this.notificationQueue.push({
      ...notif,
      id: `prog-notif-${this.nextNotifSeq++}`,
    });
    if (!this.activeNotification) {
      this.promoteNextNotification();
    }
  }

  private promoteNextNotification(): void {
    if (this.activeNotification || this.notificationQueue.length === 0) return;
    this.activeNotification = this.notificationQueue.shift() ?? null;
    this.notificationTimer = this.activeNotification?.kind === 'level_up' ? 7.5 : 5.5;
  }

  // --- Real Gameplay Event Handlers ---

  public onTransactionCompleted(params: {
    day: number;
    formattedTime: string;
    waitSeconds: number;
    itemCount: number;
    loyaltyBonusRep?: number;
  }): void {
    const cleanliness = this.deps.employeeManager.getCleanlinessSnapshot();
    const mods = this.getEffectModifiers();

    this.reputation.recordCompletedTransaction({
      day: params.day,
      formattedTime: params.formattedTime,
      waitSeconds: params.waitSeconds,
      cleanlinessScore: cleanliness.score,
      itemCount: params.itemCount,
      modifiers: {
        ...mods,
        positiveRepMultiplier:
          mods.positiveRepMultiplier + Math.max(0, params.loyaltyBonusRep ?? 0),
      },
    });

    this.evaluateProgressionAndAchievements(params.day);
    this.saveToStorage();
    this.notify();
  }

  public onEmployeeHired(day: number): void {
    this.totalEmployeesHiredEver = Math.max(
      this.totalEmployeesHiredEver + 1,
      this.deps.employeeManager.getEmployeeCount()
    );
    this.evaluateProgressionAndAchievements(day);
    this.saveToStorage();
    this.notify();
  }

  public onEmployeeTaskCompleted(day: number, formattedTime: string, role: EmployeeRole): void {
    const changed = this.reputation.recordEmployeeServiceTask({
      day,
      formattedTime,
      role,
      modifiers: this.getEffectModifiers(),
    });
    if (changed) {
      this.evaluateProgressionAndAchievements(day);
      this.saveToStorage();
      this.notify();
    }
  }

  public onSupplierOrderPlaced(day: number): void {
    this.evaluateProgressionAndAchievements(day);
    this.saveToStorage();
    this.notify();
  }

  public onStoreStateChanged(day: number): void {
    const changed = this.evaluateProgressionAndAchievements(day);
    if (changed) {
      this.saveToStorage();
      this.notify();
    }
  }

  public purchaseUpgrade(
    upgradeId: UpgradeId,
    day: number,
    formattedTime: string
  ): UpgradePurchaseResult {
    const result = this.upgrades.purchaseUpgrade({
      upgradeId,
      storeLevel: this.storeLevel,
      day,
      formattedTime,
      expenseManager: this.deps.expenseManager,
      transactionManager: this.deps.transactionManager,
    });

    if (result.ok) {
      this.evaluateProgressionAndAchievements(day);
      this.saveToStorage();
      this.notify();
    }

    return result;
  }

  public update(params: {
    dt: number;
    storeOpen: boolean;
    day: number;
    formattedTime: string;
  }): boolean {
    let dirty = false;

    // Auto-dismiss active notification banner after display duration
    if (this.activeNotification) {
      this.notificationTimer -= params.dt;
      if (this.notificationTimer <= 0) {
        this.activeNotification = null;
        this.promoteNextNotification();
        dirty = true;
      }
    }

    const stockSummaries = this.deps.inventoryManager.getStockSummaries();
    const cleanliness = this.deps.employeeManager.getCleanlinessSnapshot();
    const queueWaitMetrics = this.deps.customerManager.getQueueWaitMetrics();
    const custStats = this.deps.customerManager.getStats();
    const empSnap = this.deps.employeeManager.getSnapshot();

    const repChanged = this.reputation.evaluateStoreConditions({
      dt: params.dt,
      storeOpen: params.storeOpen,
      day: params.day,
      formattedTime: params.formattedTime,
      stockSummaries,
      cleanliness,
      queueWaitMetrics,
      activeCustomerCount: custStats.activeCount,
      activeEmployeeCount: empSnap.activeWorkingCount,
      modifiers: this.getEffectModifiers(),
    });

    const progChanged = this.evaluateProgressionAndAchievements(params.day);

    if (repChanged || progChanged) {
      this.saveToStorage();
      dirty = true;
    }

    return dirty;
  }

  private getLifetimeFinanceTotals(): {
    revenue: number;
    transactions: number;
    supplierOrders: number;
    upgradeSpend: number;
  } {
    const stats = this.deps.lifetimeStatsManager.getSnapshot();
    return {
      revenue: stats.lifetimeRevenue,
      transactions: stats.lifetimeTransactions,
      supplierOrders: stats.lifetimeSupplierOrders,
      upgradeSpend: Math.max(stats.lifetimeUpgradeSpending, this.upgrades.getTotalSpend()),
    };
  }

  private evaluateProgressionAndAchievements(day: number): boolean {
    let changed = false;

    const {
      revenue: lifetimeRevenue,
      transactions: lifetimeTransactions,
      supplierOrders: lifetimeSupplierOrders,
    } = this.getLifetimeFinanceTotals();
    const repScore = this.reputation.getScore();

    // 1. Check Store Level progression sequentially (unlock each level strictly once)
    for (const def of STORE_LEVELS) {
      if (def.level <= this.storeLevel) continue;
      if (this.unlockedLevels.has(def.level)) continue;

      const meetsRevenue = lifetimeRevenue >= def.requiredRevenue;
      const meetsTx = lifetimeTransactions >= def.requiredTransactions;
      const meetsRep = repScore >= def.requiredReputation;

      if (meetsRevenue && meetsTx && meetsRep) {
        this.storeLevel = def.level;
        this.unlockedLevels.add(def.level);
        this.enqueueNotification({
          kind: 'level_up',
          title: `Store Level ${def.level} Unlocked!`,
          subtitle: `Your store is now a ${def.title}`,
          rewards: [...def.rewards],
        });
        changed = true;
      } else {
        // Levels unlock sequentially
        break;
      }
    }

    // 2. Check real daily profitability for 'first_profitable_day'
    const analyticsSnap = this.deps.businessAnalytics.getSnapshot();
    const todayPnl = analyticsSnap.byDayMetrics[day] ?? analyticsSnap.todayMetrics;
    if (todayPnl.transactionCount > 0 && todayPnl.netProfit > 0 && !this.hasProfitableDayEver) {
      this.hasProfitableDayEver = true;
      changed = true;
    }

    // 3. Check real shelf stock coverage across catalog
    const stockSummaries = this.deps.inventoryManager.getStockSummaries();
    let stockedCatalogCount = 0;
    for (const s of stockSummaries) {
      if (s.shelfQuantity > 0) stockedCatalogCount += 1;
    }

    // 4. Evaluate real-data achievements using uncapped cumulative stats
    const newlyUnlocked = this.achievements.evaluate({
      day,
      lifetimeTransactions,
      totalEmployeesHiredEver: this.totalEmployeesHiredEver,
      currentEmployeeCount: this.deps.employeeManager.getEmployeeCount(),
      totalSupplierOrders: Math.max(
        lifetimeSupplierOrders,
        this.deps.purchaseManager.getPurchaseOrders().length
      ),
      hasProfitableDay: this.hasProfitableDayEver,
      totalUpgradesPurchased: this.upgrades.getTotalPurchasedCount(),
      stockedCatalogCount,
      reputationScore: repScore,
      storeLevel: this.storeLevel,
    });

    if (newlyUnlocked.length > 0) {
      for (const ach of newlyUnlocked) {
        this.enqueueNotification({
          kind: 'achievement',
          title: `Achievement Unlocked: ${ach.title}`,
          subtitle: ach.description,
        });
      }
      changed = true;
    }

    return changed;
  }

  public getSnapshot(): ProgressionStateSnapshot {
    const { revenue: lifetimeRevenue, transactions: lifetimeTransactions } =
      this.getLifetimeFinanceTotals();
    const repSnap = this.reputation.getSnapshot();
    const currentDef =
      STORE_LEVELS.find((l) => l.level === this.storeLevel) ?? STORE_LEVELS[0];
    const nextLevel =
      STORE_LEVELS.find((l) => l.level === this.storeLevel + 1) ?? null;

    let revenueProgressPct = 100;
    let transactionsProgressPct = 100;
    let reputationProgressPct = 100;
    let overallLevelProgressPct = 100;

    if (nextLevel) {
      revenueProgressPct = Math.min(
        100,
        Math.round((lifetimeRevenue / Math.max(1, nextLevel.requiredRevenue)) * 100)
      );
      transactionsProgressPct = Math.min(
        100,
        Math.round((lifetimeTransactions / Math.max(1, nextLevel.requiredTransactions)) * 100)
      );
      reputationProgressPct = Math.min(
        100,
        Math.round((repSnap.score / Math.max(1, nextLevel.requiredReputation)) * 100)
      );
      overallLevelProgressPct = Math.round(
        (revenueProgressPct + transactionsProgressPct + reputationProgressPct) / 3
      );
    }

    const currentMoney = this.deps.transactionManager.getMoney();

    return {
      storeLevel: this.storeLevel,
      storeTitle: currentDef.title,
      maxStoreLevel: STORE_LEVELS[STORE_LEVELS.length - 1].level,
      unlockedLevels: Array.from(this.unlockedLevels).sort((a, b) => a - b),
      nextLevel: nextLevel ? { ...nextLevel, rewards: [...nextLevel.rewards] } : null,
      lifetimeRevenue,
      lifetimeTransactions,
      revenueProgressPct,
      transactionsProgressPct,
      reputationProgressPct,
      overallLevelProgressPct,
      reputation: repSnap,
      upgrades: this.upgrades.getUpgradesSnapshot(this.storeLevel, currentMoney),
      upgradeHistory: this.upgrades.getHistory(),
      totalUpgradeSpend: this.getLifetimeFinanceTotals().upgradeSpend,
      totalUpgradesPurchased: this.upgrades.getTotalPurchasedCount(),
      achievements: this.achievements.getRecords(),
      unlockedAchievementCount: this.achievements.getUnlockedCount(),
      activeNotification: this.activeNotification
        ? {
            ...this.activeNotification,
            rewards: this.activeNotification.rewards
              ? [...this.activeNotification.rewards]
              : undefined,
          }
        : null,
    };
  }

  // --- Safe LocalStorage Persistence ---

  public saveToStorage(): void {
    try {
      const payload: ProgressionSaveData = {
        version: 1,
        savedAt: Date.now(),
        storeLevel: this.storeLevel,
        unlockedLevels: Array.from(this.unlockedLevels).sort((a, b) => a - b),
        totalEmployeesHiredEver: this.totalEmployeesHiredEver,
        hasProfitableDayEver: this.hasProfitableDayEver,
        reputation: this.reputation.serialize(),
        upgrades: this.upgrades.serialize(),
        achievements: this.achievements.serialize(),
      };
      window.localStorage.setItem(PROGRESSION_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore sandbox or quota errors gracefully
    }
  }

  private loadFromStorage(): void {
    try {
      const raw = window.localStorage.getItem(PROGRESSION_STORAGE_KEY);
      if (!raw) return;

      const parsed = JSON.parse(raw) as Partial<ProgressionSaveData>;
      if (!parsed || parsed.version !== 1) return;

      const maxLvl = STORE_LEVELS[STORE_LEVELS.length - 1].level;
      if (
        typeof parsed.storeLevel === 'number' &&
        Number.isFinite(parsed.storeLevel) &&
        parsed.storeLevel >= 1 &&
        parsed.storeLevel <= maxLvl
      ) {
        this.storeLevel = Math.floor(parsed.storeLevel);
      }

      this.unlockedLevels = new Set<number>([1]);
      for (let lvl = 1; lvl <= this.storeLevel; lvl++) {
        this.unlockedLevels.add(lvl);
      }
      if (Array.isArray(parsed.unlockedLevels)) {
        for (const lvl of parsed.unlockedLevels) {
          if (typeof lvl === 'number' && Number.isFinite(lvl) && lvl >= 1 && lvl <= maxLvl) {
            this.unlockedLevels.add(Math.floor(lvl));
          }
        }
      }

      if (
        typeof parsed.totalEmployeesHiredEver === 'number' &&
        Number.isFinite(parsed.totalEmployeesHiredEver) &&
        parsed.totalEmployeesHiredEver >= 0
      ) {
        this.totalEmployeesHiredEver = Math.floor(parsed.totalEmployeesHiredEver);
      }

      if (typeof parsed.hasProfitableDayEver === 'boolean') {
        this.hasProfitableDayEver = parsed.hasProfitableDayEver;
      }

      if (parsed.reputation) {
        this.reputation.hydrate(parsed.reputation);
      }
      if (parsed.upgrades) {
        this.upgrades.hydrate(parsed.upgrades);
      }
      if (parsed.achievements) {
        this.achievements.hydrate(parsed.achievements);
      }
    } catch {
      // Recover cleanly to safe defaults on corrupted LocalStorage data
      this.storeLevel = 1;
      this.unlockedLevels = new Set<number>([1]);
    }
  }

  public dispose(): void {
    this.listeners.clear();
  }
}
