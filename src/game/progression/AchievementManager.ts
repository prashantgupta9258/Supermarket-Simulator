import type { AchievementId, AchievementRecord } from '../types';

interface AchievementDefinition {
  id: AchievementId;
  title: string;
  description: string;
  targetProgress: number;
  unitLabel: string;
}

export const ACHIEVEMENT_DEFINITIONS: AchievementDefinition[] = [
  {
    id: 'first_sale',
    title: 'First Sale',
    description: 'Complete your first real customer checkout transaction.',
    targetProgress: 1,
    unitLabel: 'sale',
  },
  {
    id: 'first_employee',
    title: 'First Hire',
    description: 'Hire your first supermarket employee to help automate operations.',
    targetProgress: 1,
    unitLabel: 'employee',
  },
  {
    id: 'first_supplier_order',
    title: 'Wholesale Partner',
    description: 'Place your first wholesale restock order with a supplier.',
    targetProgress: 1,
    unitLabel: 'order',
  },
  {
    id: 'first_profitable_day',
    title: 'In the Green',
    description: 'Achieve positive net profit on a day with completed customer sales.',
    targetProgress: 1,
    unitLabel: 'profitable day',
  },
  {
    id: 'first_upgrade',
    title: 'Store Improver',
    description: 'Purchase your first permanent store upgrade.',
    targetProgress: 1,
    unitLabel: 'upgrade',
  },
  {
    id: 'fully_stocked_shelves',
    title: 'Full Catalog Display',
    description: 'Stock all 12 catalog products on retail shelves at the same time.',
    targetProgress: 12,
    unitLabel: 'products',
  },
  {
    id: 'reputation_75',
    title: 'Neighborhood Favorite',
    description: 'Build Store Reputation to 75 or higher through great service.',
    targetProgress: 75,
    unitLabel: 'rep',
  },
  {
    id: 'transactions_25',
    title: 'Busy Register',
    description: 'Complete 25 lifetime customer checkout transactions.',
    targetProgress: 25,
    unitLabel: 'sales',
  },
  {
    id: 'transactions_100',
    title: 'Checkout Veteran',
    description: 'Complete 100 lifetime customer checkout transactions.',
    targetProgress: 100,
    unitLabel: 'sales',
  },
  {
    id: 'store_level_3',
    title: 'Rising Flagship',
    description: 'Grow your supermarket to Store Level 3.',
    targetProgress: 3,
    unitLabel: 'level',
  },
];

const DEF_MAP = new Map<AchievementId, AchievementDefinition>(
  ACHIEVEMENT_DEFINITIONS.map((d) => [d.id, d])
);

export interface AchievementEvalMetrics {
  day: number;
  lifetimeTransactions: number;
  totalEmployeesHiredEver: number;
  currentEmployeeCount: number;
  totalSupplierOrders: number;
  hasProfitableDay: boolean;
  totalUpgradesPurchased: number;
  stockedCatalogCount: number;
  reputationScore: number;
  storeLevel: number;
}

export interface AchievementSerializedItem {
  id: AchievementId;
  currentProgress: number;
  unlocked: boolean;
  unlockedDay: number | null;
  unlockedAt: number | null;
}

/**
 * Evaluates and persists real gameplay milestones & achievements.
 * Every achievement unlocks strictly once based on real store metrics.
 */
export class AchievementManager {
  private records = new Map<AchievementId, AchievementRecord>();

  constructor() {
    for (const def of ACHIEVEMENT_DEFINITIONS) {
      this.records.set(def.id, {
        id: def.id,
        title: def.title,
        description: def.description,
        currentProgress: 0,
        targetProgress: def.targetProgress,
        unitLabel: def.unitLabel,
        unlocked: false,
        unlockedDay: null,
        unlockedAt: null,
      });
    }
  }

  public getRecords(): AchievementRecord[] {
    return ACHIEVEMENT_DEFINITIONS.map((def) => ({ ...this.records.get(def.id)! }));
  }

  public getUnlockedCount(): number {
    let count = 0;
    for (const rec of this.records.values()) {
      if (rec.unlocked) count += 1;
    }
    return count;
  }

  /**
   * Updates real progress across all achievements and returns any newly unlocked ones.
   */
  public evaluate(metrics: AchievementEvalMetrics): AchievementRecord[] {
    const newlyUnlocked: AchievementRecord[] = [];

    const progressById: Record<AchievementId, number> = {
      first_sale: metrics.lifetimeTransactions,
      first_employee: Math.max(metrics.totalEmployeesHiredEver, metrics.currentEmployeeCount),
      first_supplier_order: metrics.totalSupplierOrders,
      first_profitable_day: metrics.hasProfitableDay ? 1 : 0,
      first_upgrade: metrics.totalUpgradesPurchased,
      fully_stocked_shelves: metrics.stockedCatalogCount,
      reputation_75: Math.floor(metrics.reputationScore),
      transactions_25: metrics.lifetimeTransactions,
      transactions_100: metrics.lifetimeTransactions,
      store_level_3: metrics.storeLevel,
    };

    for (const def of ACHIEVEMENT_DEFINITIONS) {
      const rec = this.records.get(def.id)!;
      const rawVal = Math.max(0, Math.floor(progressById[def.id]));

      if (rec.unlocked) {
        rec.currentProgress = rec.targetProgress;
        continue;
      }

      // Track peak progress cleanly so high-water marks (e.g. reputation or stocked shelves) don't regress awkwardly
      rec.currentProgress = Math.min(rec.targetProgress, Math.max(rec.currentProgress, rawVal));

      if (rawVal >= rec.targetProgress) {
        rec.currentProgress = rec.targetProgress;
        rec.unlocked = true;
        rec.unlockedDay = metrics.day;
        rec.unlockedAt = Date.now();
        newlyUnlocked.push({ ...rec });
      }
    }

    return newlyUnlocked;
  }

  public serialize(): AchievementSerializedItem[] {
    return ACHIEVEMENT_DEFINITIONS.map((def) => {
      const rec = this.records.get(def.id)!;
      return {
        id: rec.id,
        currentProgress: rec.currentProgress,
        unlocked: rec.unlocked,
        unlockedDay: rec.unlockedDay,
        unlockedAt: rec.unlockedAt,
      };
    });
  }

  public hydrate(data: unknown): void {
    if (!Array.isArray(data)) return;
    for (const item of data) {
      if (!item || typeof item !== 'object') continue;
      const raw = item as Partial<AchievementSerializedItem>;
      if (typeof raw.id !== 'string' || !DEF_MAP.has(raw.id as AchievementId)) continue;
      const id = raw.id as AchievementId;
      const rec = this.records.get(id)!;
      const unlocked = Boolean(raw.unlocked);
      const progress =
        typeof raw.currentProgress === 'number' && Number.isFinite(raw.currentProgress)
          ? Math.max(0, Math.min(rec.targetProgress, Math.floor(raw.currentProgress)))
          : 0;
      rec.unlocked = unlocked;
      rec.currentProgress = unlocked ? rec.targetProgress : progress;
      rec.unlockedDay =
        unlocked && typeof raw.unlockedDay === 'number' && Number.isFinite(raw.unlockedDay)
          ? Math.max(1, Math.floor(raw.unlockedDay))
          : null;
      rec.unlockedAt =
        unlocked && typeof raw.unlockedAt === 'number' && Number.isFinite(raw.unlockedAt)
          ? raw.unlockedAt
          : null;
    }
  }
}
