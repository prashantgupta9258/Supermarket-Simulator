import type { TransactionManager } from '../checkout/TransactionManager';
import type { PurchaseManager } from './PurchaseManager';
import type { ExpenseManager } from './ExpenseManager';
import type { LifetimeStatsManager } from '../progression/LifetimeStatsManager';
import type {
  BusinessAnalyticsSnapshot,
  ExpenseRecord,
  FinancialMetricsPeriod,
  PurchaseOrderRecord,
  TransactionRecord,
} from '../types';

export const ANALYTICS_STORAGE_KEY = 'supermarket_sim_analytics_v1';

interface AnalyticsSummarySaveData {
  version: 1;
  savedAt: number;
  currentDay: number;
  currentBalance: number;
  allTimeRevenue: number;
  allTimeCogs: number;
  allTimeGrossProfit: number;
  allTimeExpenses: number;
  allTimeNetProfit: number;
  allTimePurchases: number;
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

function computePeriodMetrics(
  sales: TransactionRecord[],
  purchases: PurchaseOrderRecord[],
  expenses: ExpenseRecord[]
): FinancialMetricsPeriod {
  const salesRevenue = roundCurrency(sales.reduce((sum, s) => sum + s.finalAmount, 0));
  const costOfGoodsSold = roundCurrency(sales.reduce((sum, s) => sum + s.totalCost, 0));
  const grossProfit = roundCurrency(salesRevenue - costOfGoodsSold);
  const operatingExpenses = roundCurrency(expenses.reduce((sum, e) => sum + e.amount, 0));
  // Net profit = Gross profit - Operating expenses (inventory purchases are tracked separately to avoid double-counting COGS)
  const netProfit = roundCurrency(grossProfit - operatingExpenses);
  const totalPurchases = roundCurrency(purchases.reduce((sum, p) => sum + p.totalCost, 0));
  const productsSold = sales.reduce((sum, s) => sum + s.itemCount, 0);

  return {
    salesRevenue,
    costOfGoodsSold,
    grossProfit,
    operatingExpenses,
    netProfit,
    totalPurchases,
    transactionCount: sales.length,
    customersServed: sales.length,
    productsSold,
    purchaseOrderCount: purchases.length,
    expenseCount: expenses.length,
  };
}

/**
 * Unified financial analytics aggregator computing accurate Gross Profit, Net Profit,
 * COGS, Operating Expenses, and Inventory Purchases across daily and all-time horizons.
 */
export class BusinessAnalytics {
  private transactionManager: TransactionManager;
  private purchaseManager: PurchaseManager;
  private expenseManager: ExpenseManager;
  private lifetimeStatsManager: LifetimeStatsManager | null = null;

  constructor(
    transactionManager: TransactionManager,
    purchaseManager: PurchaseManager,
    expenseManager: ExpenseManager
  ) {
    this.transactionManager = transactionManager;
    this.purchaseManager = purchaseManager;
    this.expenseManager = expenseManager;
    this.validateSavedSummary();
  }

  public attachLifetimeStats(manager: LifetimeStatsManager): void {
    this.lifetimeStatsManager = manager;
  }

  public getSnapshot(): BusinessAnalyticsSnapshot {
    const currentDay = this.transactionManager.getDay();
    const currentBalance = this.transactionManager.getMoney();

    const salesHistory = this.transactionManager.getAllTransactions();
    const purchaseHistory = this.purchaseManager.getPurchaseOrders();
    const deliveryHistory = this.purchaseManager.getDeliveries();
    const expenseHistory = this.expenseManager.getExpenses();

    const daySet = new Set<number>([currentDay]);
    for (const s of salesHistory) daySet.add(s.day);
    for (const p of purchaseHistory) daySet.add(p.day);
    for (const d of deliveryHistory) daySet.add(d.day);
    for (const e of expenseHistory) daySet.add(e.day);

    const availableDays = Array.from(daySet).sort((a, b) => b - a);
    const byDayMetrics: Record<number, FinancialMetricsPeriod> = {};

    for (const day of availableDays) {
      byDayMetrics[day] = computePeriodMetrics(
        salesHistory.filter((s) => s.day === day),
        purchaseHistory.filter((p) => p.day === day),
        expenseHistory.filter((e) => e.day === day)
      );
    }

    const todayMetrics =
      byDayMetrics[currentDay] ?? computePeriodMetrics([], [], []);
    const historyAllTime = computePeriodMetrics(salesHistory, purchaseHistory, expenseHistory);

    let allTimeMetrics = historyAllTime;
    if (this.lifetimeStatsManager) {
      const life = this.lifetimeStatsManager.getSnapshot();
      const salesRevenue = Math.max(historyAllTime.salesRevenue, life.lifetimeRevenue);
      const costOfGoodsSold = Math.max(historyAllTime.costOfGoodsSold, life.lifetimeCogs);
      const grossProfit = roundCurrency(salesRevenue - costOfGoodsSold);
      const operatingExpenses = Math.max(historyAllTime.operatingExpenses, life.lifetimeExpenses);
      const netProfit = roundCurrency(grossProfit - operatingExpenses);
      allTimeMetrics = {
        salesRevenue,
        costOfGoodsSold,
        grossProfit,
        operatingExpenses,
        netProfit,
        totalPurchases: Math.max(historyAllTime.totalPurchases, life.lifetimeSupplierSpend),
        transactionCount: Math.max(historyAllTime.transactionCount, life.lifetimeTransactions),
        customersServed: Math.max(historyAllTime.customersServed, life.lifetimeCustomersServed),
        productsSold: Math.max(historyAllTime.productsSold, life.lifetimeProductsSold),
        purchaseOrderCount: Math.max(
          historyAllTime.purchaseOrderCount,
          life.lifetimeSupplierOrders
        ),
        expenseCount: historyAllTime.expenseCount,
      };
    }

    return {
      currentDay,
      currentBalance,
      availableDays,
      todayMetrics,
      allTimeMetrics,
      byDayMetrics,
      salesHistory,
      purchaseHistory,
      deliveryHistory,
      expenseHistory,
    };
  }

  public persistSummary(): void {
    try {
      const snap = this.getSnapshot();
      const payload: AnalyticsSummarySaveData = {
        version: 1,
        savedAt: Date.now(),
        currentDay: snap.currentDay,
        currentBalance: snap.currentBalance,
        allTimeRevenue: snap.allTimeMetrics.salesRevenue,
        allTimeCogs: snap.allTimeMetrics.costOfGoodsSold,
        allTimeGrossProfit: snap.allTimeMetrics.grossProfit,
        allTimeExpenses: snap.allTimeMetrics.operatingExpenses,
        allTimeNetProfit: snap.allTimeMetrics.netProfit,
        allTimePurchases: snap.allTimeMetrics.totalPurchases,
      };
      window.localStorage.setItem(ANALYTICS_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage restrictions safely
    }
  }

  private validateSavedSummary(): void {
    try {
      const raw = window.localStorage.getItem(ANALYTICS_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<AnalyticsSummarySaveData>;
      if (!parsed || parsed.version !== 1) {
        window.localStorage.removeItem(ANALYTICS_STORAGE_KEY);
      }
    } catch {
      try {
        window.localStorage.removeItem(ANALYTICS_STORAGE_KEY);
      } catch {
        // Ignore
      }
    }
  }
}
