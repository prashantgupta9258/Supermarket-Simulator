import type { TransactionManager } from '../checkout/TransactionManager';
import type { PurchaseManager } from '../business/PurchaseManager';
import type { ExpenseManager } from '../business/ExpenseManager';
import type {
  ExpenseRecord,
  LifetimeStatsSnapshot,
  PurchaseOrderRecord,
  TransactionRecord,
} from '../types';

export const LIFETIME_STATS_STORAGE_KEY = 'supermarket_sim_lifetime_stats_v1';
const MAX_DEDUP_IDS = 350;

interface LifetimeStatsSaveData {
  version: 1;
  savedAt: number;
  migratedFromLegacy: boolean;
  lifetimeTransactions: number;
  lifetimeRevenue: number;
  lifetimeCogs: number;
  lifetimeCustomersServed: number;
  lifetimeProductsSold: number;
  lifetimeSupplierOrders: number;
  lifetimeSupplierSpend: number;
  lifetimeExpenses: number;
  lifetimeUpgradeSpending: number;
  lifetimeMarketingSpending: number;
  lifetimeExpansionSpending: number;
  lifetimeLoyaltyDiscounts: number;
  seenTransactionIds: string[];
  seenOrderIds: string[];
  seenExpenseIds: string[];
}

function roundCurrency(v: number): number {
  return Math.round(v * 100) / 100;
}

function safeNonNegInt(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : fallback;
}

function safeNonNegCurrency(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? roundCurrency(v) : fallback;
}

function safeStringArray(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const item of v) {
    if (typeof item === 'string' && item.length > 0 && item.length <= 64) {
      out.push(item);
    }
  }
  return out.slice(-MAX_DEDUP_IDS);
}

/**
 * Authoritative permanent cumulative statistics ledger.
 * Completely independent of capped 150-item history arrays so lifetime totals
 * (including Store Level 6's 175-transaction milestone) never cap or drift,
 * never count cancelled transactions, and never double-count across reloads.
 */
export class LifetimeStatsManager {
  private lifetimeTransactions = 0;
  private lifetimeRevenue = 0;
  private lifetimeCogs = 0;
  private lifetimeCustomersServed = 0;
  private lifetimeProductsSold = 0;
  private lifetimeSupplierOrders = 0;
  private lifetimeSupplierSpend = 0;
  private lifetimeExpenses = 0;
  private lifetimeUpgradeSpending = 0;
  private lifetimeMarketingSpending = 0;
  private lifetimeExpansionSpending = 0;
  private lifetimeLoyaltyDiscounts = 0;
  private migratedFromLegacy = false;

  // Bounded FIFO deduplication sets prevent any accidental double-counting on reload or replay
  private seenTransactionIds: string[] = [];
  private seenTransactionSet = new Set<string>();
  private seenOrderIds: string[] = [];
  private seenOrderSet = new Set<string>();
  private seenExpenseIds: string[] = [];
  private seenExpenseSet = new Set<string>();

  private listeners = new Set<() => void>();

  constructor(deps: {
    transactionManager: TransactionManager;
    purchaseManager: PurchaseManager;
    expenseManager: ExpenseManager;
  }) {
    const loadedExisting = this.loadFromStorage();
    if (!loadedExisting) {
      this.migrateFromLegacySaves(deps);
    } else {
      // Reconcile any unrecorded events safely without double-counting already-seen IDs
      this.reconcileWithExistingSystems(deps);
    }
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    for (const cb of this.listeners) cb();
  }

  private trackId(list: string[], set: Set<string>, id: string): boolean {
    if (!id || set.has(id)) return false;
    set.add(id);
    list.push(id);
    if (list.length > MAX_DEDUP_IDS) {
      const removed = list.shift();
      if (removed) set.delete(removed);
    }
    return true;
  }

  /**
   * One-time safe migration from Part 1–7 saves when `supermarket_sim_lifetime_stats_v1`
   * does not yet exist. Preserves all existing player progress with zero resets.
   */
  private migrateFromLegacySaves(deps: {
    transactionManager: TransactionManager;
    purchaseManager: PurchaseManager;
    expenseManager: ExpenseManager;
  }): void {
    const txs = deps.transactionManager.getAllTransactions();
    const orders = deps.purchaseManager.getPurchaseOrders();
    const expenses = deps.expenseManager.getExpenses();

    let txRevSum = 0;
    let txCogsSum = 0;
    let txUnitsSum = 0;
    let txDiscountSum = 0;
    for (const tx of txs) {
      this.trackId(this.seenTransactionIds, this.seenTransactionSet, tx.id);
      txRevSum = roundCurrency(txRevSum + tx.finalAmount);
      txCogsSum = roundCurrency(txCogsSum + tx.totalCost);
      txUnitsSum += tx.itemCount;
      txDiscountSum = roundCurrency(txDiscountSum + tx.discount);
    }

    let orderSpendSum = 0;
    for (const ord of orders) {
      this.trackId(this.seenOrderIds, this.seenOrderSet, ord.id);
      orderSpendSum = roundCurrency(orderSpendSum + ord.totalCost);
    }

    let expSum = 0;
    let upgExpSum = 0;
    let mktExpSum = 0;
    let expnExpSum = 0;
    for (const exp of expenses) {
      this.trackId(this.seenExpenseIds, this.seenExpenseSet, exp.id);
      expSum = roundCurrency(expSum + exp.amount);
      if (exp.category === 'store_upgrades') upgExpSum = roundCurrency(upgExpSum + exp.amount);
      else if (exp.category === 'marketing') mktExpSum = roundCurrency(mktExpSum + exp.amount);
      else if (exp.category === 'store_expansion') expnExpSum = roundCurrency(expnExpSum + exp.amount);
    }

    this.lifetimeTransactions = Math.max(
      deps.transactionManager.getLifetimeTransactionCount(),
      deps.transactionManager.getCustomersServed(),
      txs.length
    );
    this.lifetimeCustomersServed = Math.max(
      deps.transactionManager.getCustomersServed(),
      this.lifetimeTransactions
    );
    this.lifetimeRevenue = Math.max(deps.transactionManager.getLifetimeRevenue(), txRevSum);
    this.lifetimeCogs = Math.max(deps.transactionManager.getLifetimeCogs(), txCogsSum);
    this.lifetimeProductsSold = Math.max(deps.transactionManager.getTotalProductsSold(), txUnitsSum);
    this.lifetimeSupplierOrders = orders.length;
    this.lifetimeSupplierSpend = orderSpendSum;
    this.lifetimeExpenses = expSum;
    this.lifetimeUpgradeSpending = upgExpSum;
    this.lifetimeMarketingSpending = mktExpSum;
    this.lifetimeExpansionSpending = expnExpSum;
    this.lifetimeLoyaltyDiscounts = txDiscountSum;
    this.migratedFromLegacy = true;

    this.saveToStorage();
  }

  /**
   * Ensures any legitimate records persisted in companion saves right before a crash
   * are reflected without ever double-counting already recorded IDs.
   */
  private reconcileWithExistingSystems(deps: {
    transactionManager: TransactionManager;
    purchaseManager: PurchaseManager;
    expenseManager: ExpenseManager;
  }): void {
    let changed = false;

    const tmTxCount = deps.transactionManager.getLifetimeTransactionCount();
    const tmRev = deps.transactionManager.getLifetimeRevenue();
    const tmCogs = deps.transactionManager.getLifetimeCogs();
    const tmServed = deps.transactionManager.getCustomersServed();
    const tmUnits = deps.transactionManager.getTotalProductsSold();

    if (tmTxCount > this.lifetimeTransactions) {
      this.lifetimeTransactions = tmTxCount;
      changed = true;
    }
    if (tmRev > this.lifetimeRevenue) {
      this.lifetimeRevenue = tmRev;
      changed = true;
    }
    if (tmCogs > this.lifetimeCogs) {
      this.lifetimeCogs = tmCogs;
      changed = true;
    }
    if (tmServed > this.lifetimeCustomersServed) {
      this.lifetimeCustomersServed = tmServed;
      changed = true;
    }
    if (tmUnits > this.lifetimeProductsSold) {
      this.lifetimeProductsSold = tmUnits;
      changed = true;
    }

    if (changed) {
      this.saveToStorage();
    }
  }

  /**
   * Syncs persisted upgrade history floor on first migration if expenses were capped earlier.
   */
  public syncUpgradeSpendFloor(upgradeHistoryTotalSpend: number): void {
    const clean = safeNonNegCurrency(upgradeHistoryTotalSpend);
    if (clean > this.lifetimeUpgradeSpending) {
      this.lifetimeUpgradeSpending = clean;
      this.saveToStorage();
      this.notify();
    }
  }

  // --- Authoritative Event Recorders (strictly once per real event) ---

  public recordCompletedTransaction(tx: TransactionRecord): boolean {
    if (!tx || typeof tx.id !== 'string' || tx.finalAmount <= 0) return false;
    if (!this.trackId(this.seenTransactionIds, this.seenTransactionSet, tx.id)) {
      return false;
    }

    this.lifetimeTransactions += 1;
    this.lifetimeCustomersServed += 1;
    this.lifetimeRevenue = roundCurrency(this.lifetimeRevenue + tx.finalAmount);
    this.lifetimeCogs = roundCurrency(this.lifetimeCogs + Math.max(0, tx.totalCost));
    this.lifetimeProductsSold += Math.max(0, Math.floor(tx.itemCount));
    this.lifetimeLoyaltyDiscounts = roundCurrency(
      this.lifetimeLoyaltyDiscounts + Math.max(0, tx.discount)
    );

    this.saveToStorage();
    this.notify();
    return true;
  }

  public recordSupplierOrder(order: PurchaseOrderRecord): boolean {
    if (!order || typeof order.id !== 'string' || order.totalCost <= 0) return false;
    if (!this.trackId(this.seenOrderIds, this.seenOrderSet, order.id)) {
      return false;
    }

    this.lifetimeSupplierOrders += 1;
    this.lifetimeSupplierSpend = roundCurrency(this.lifetimeSupplierSpend + order.totalCost);

    this.saveToStorage();
    this.notify();
    return true;
  }

  public recordExpense(expense: ExpenseRecord): boolean {
    if (!expense || typeof expense.id !== 'string' || expense.amount <= 0) return false;
    if (!this.trackId(this.seenExpenseIds, this.seenExpenseSet, expense.id)) {
      return false;
    }

    this.lifetimeExpenses = roundCurrency(this.lifetimeExpenses + expense.amount);
    if (expense.category === 'store_upgrades') {
      this.lifetimeUpgradeSpending = roundCurrency(this.lifetimeUpgradeSpending + expense.amount);
    } else if (expense.category === 'marketing') {
      this.lifetimeMarketingSpending = roundCurrency(
        this.lifetimeMarketingSpending + expense.amount
      );
    } else if (expense.category === 'store_expansion') {
      this.lifetimeExpansionSpending = roundCurrency(
        this.lifetimeExpansionSpending + expense.amount
      );
    }

    this.saveToStorage();
    this.notify();
    return true;
  }

  public getSnapshot(): LifetimeStatsSnapshot {
    return {
      lifetimeTransactions: this.lifetimeTransactions,
      lifetimeRevenue: this.lifetimeRevenue,
      lifetimeCogs: this.lifetimeCogs,
      lifetimeCustomersServed: this.lifetimeCustomersServed,
      lifetimeProductsSold: this.lifetimeProductsSold,
      lifetimeSupplierOrders: this.lifetimeSupplierOrders,
      lifetimeSupplierSpend: this.lifetimeSupplierSpend,
      lifetimeExpenses: this.lifetimeExpenses,
      lifetimeUpgradeSpending: this.lifetimeUpgradeSpending,
      lifetimeMarketingSpending: this.lifetimeMarketingSpending,
      lifetimeExpansionSpending: this.lifetimeExpansionSpending,
      lifetimeLoyaltyDiscounts: this.lifetimeLoyaltyDiscounts,
      migratedFromLegacy: this.migratedFromLegacy,
    };
  }

  // --- Safe LocalStorage Persistence ---

  public saveToStorage(): void {
    try {
      const payload: LifetimeStatsSaveData = {
        version: 1,
        savedAt: Date.now(),
        migratedFromLegacy: this.migratedFromLegacy,
        lifetimeTransactions: this.lifetimeTransactions,
        lifetimeRevenue: this.lifetimeRevenue,
        lifetimeCogs: this.lifetimeCogs,
        lifetimeCustomersServed: this.lifetimeCustomersServed,
        lifetimeProductsSold: this.lifetimeProductsSold,
        lifetimeSupplierOrders: this.lifetimeSupplierOrders,
        lifetimeSupplierSpend: this.lifetimeSupplierSpend,
        lifetimeExpenses: this.lifetimeExpenses,
        lifetimeUpgradeSpending: this.lifetimeUpgradeSpending,
        lifetimeMarketingSpending: this.lifetimeMarketingSpending,
        lifetimeExpansionSpending: this.lifetimeExpansionSpending,
        lifetimeLoyaltyDiscounts: this.lifetimeLoyaltyDiscounts,
        seenTransactionIds: [...this.seenTransactionIds],
        seenOrderIds: [...this.seenOrderIds],
        seenExpenseIds: [...this.seenExpenseIds],
      };
      window.localStorage.setItem(LIFETIME_STATS_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota / sandbox errors gracefully
    }
  }

  private loadFromStorage(): boolean {
    try {
      const raw = window.localStorage.getItem(LIFETIME_STATS_STORAGE_KEY);
      if (!raw) return false;

      const parsed = JSON.parse(raw) as Partial<LifetimeStatsSaveData>;
      if (!parsed || parsed.version !== 1) return false;

      this.migratedFromLegacy = Boolean(parsed.migratedFromLegacy);
      this.lifetimeTransactions = safeNonNegInt(parsed.lifetimeTransactions);
      this.lifetimeRevenue = safeNonNegCurrency(parsed.lifetimeRevenue);
      this.lifetimeCogs = safeNonNegCurrency(parsed.lifetimeCogs);
      this.lifetimeCustomersServed = safeNonNegInt(
        parsed.lifetimeCustomersServed,
        this.lifetimeTransactions
      );
      this.lifetimeProductsSold = safeNonNegInt(parsed.lifetimeProductsSold);
      this.lifetimeSupplierOrders = safeNonNegInt(parsed.lifetimeSupplierOrders);
      this.lifetimeSupplierSpend = safeNonNegCurrency(parsed.lifetimeSupplierSpend);
      this.lifetimeExpenses = safeNonNegCurrency(parsed.lifetimeExpenses);
      this.lifetimeUpgradeSpending = safeNonNegCurrency(parsed.lifetimeUpgradeSpending);
      this.lifetimeMarketingSpending = safeNonNegCurrency(parsed.lifetimeMarketingSpending);
      this.lifetimeExpansionSpending = safeNonNegCurrency(parsed.lifetimeExpansionSpending);
      this.lifetimeLoyaltyDiscounts = safeNonNegCurrency(parsed.lifetimeLoyaltyDiscounts);

      this.seenTransactionIds = safeStringArray(parsed.seenTransactionIds);
      this.seenTransactionSet = new Set(this.seenTransactionIds);
      this.seenOrderIds = safeStringArray(parsed.seenOrderIds);
      this.seenOrderSet = new Set(this.seenOrderIds);
      this.seenExpenseIds = safeStringArray(parsed.seenExpenseIds);
      this.seenExpenseSet = new Set(this.seenExpenseIds);
      return true;
    } catch {
      // Corrupted JSON -> fall back cleanly to migration from valid companion saves
      return false;
    }
  }

  public dispose(): void {
    this.listeners.clear();
  }
}
