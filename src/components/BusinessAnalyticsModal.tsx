import { useState } from 'react';
import {
  X,
  BarChart3,
  TrendingUp,
  DollarSign,
  ShoppingCart,
  Truck,
  Wallet,
  ReceiptText,
  ChevronDown,
  ChevronUp,
  Banknote,
  CreditCard,
} from 'lucide-react';
import { EXPENSE_CATEGORIES } from '../game/business/ExpenseManager';
import type { BusinessAnalyticsSnapshot, FinancialMetricsPeriod } from '../game/types';

interface BusinessAnalyticsModalProps {
  analytics: BusinessAnalyticsSnapshot;
  onClose: () => void;
}

type HistoryTab = 'sales' | 'purchases' | 'deliveries' | 'expenses';

function formatSignedCurrency(val: number): string {
  const abs = Math.abs(val).toFixed(2);
  if (val > 0) return `+$${abs}`;
  if (val < 0) return `-$${abs}`;
  return `$0.00`;
}

export function BusinessAnalyticsModal({
  analytics,
  onClose,
}: BusinessAnalyticsModalProps) {
  const [selectedPeriod, setSelectedPeriod] = useState<'today' | 'all' | number>('today');
  const [activeTab, setActiveTab] = useState<HistoryTab>('sales');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const metrics: FinancialMetricsPeriod =
    selectedPeriod === 'today'
      ? analytics.todayMetrics
      : selectedPeriod === 'all'
        ? analytics.allTimeMetrics
        : (analytics.byDayMetrics[selectedPeriod] ?? analytics.todayMetrics);

  const periodLabel =
    selectedPeriod === 'today'
      ? `Today (Day ${analytics.currentDay})`
      : selectedPeriod === 'all'
        ? 'All-Time Summary'
        : `Day ${selectedPeriod}`;

  const filterByPeriod = <T extends { day: number }>(rows: T[]): T[] => {
    if (selectedPeriod === 'all') return rows;
    const targetDay = selectedPeriod === 'today' ? analytics.currentDay : selectedPeriod;
    return rows.filter((r) => r.day === targetDay);
  };

  const visibleSales = filterByPeriod(analytics.salesHistory);
  const visiblePurchases = filterByPeriod(analytics.purchaseHistory);
  const visibleDeliveries = filterByPeriod(analytics.deliveryHistory);
  const visibleExpenses = filterByPeriod(analytics.expenseHistory);

  const toggleExpand = (id: string) => {
    setExpandedId((prev) => (prev === id ? null : id));
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-3 sm:p-5">
      <div className="cartoon-card w-full max-w-4xl max-h-[90vh] rounded-3xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between bg-emerald-600 border-b-[3px] border-slate-800 px-5 sm:px-6 py-3.5 text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <BarChart3 className="h-6 w-6 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-xl sm:text-2xl font-bold leading-tight truncate">
                BUSINESS ANALYTICS &amp; PROFIT
              </h2>
              <div className="text-xs font-semibold text-emerald-100 truncate">
                {periodLabel} · Revenue, COGS, Gross Profit, Expenses &amp; History
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close business analytics"
            className="cartoon-btn flex h-11 w-11 items-center justify-center rounded-xl bg-white text-slate-900 cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Period Switcher */}
        <div className="px-5 sm:px-6 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center gap-2 overflow-x-auto">
          <button
            type="button"
            onClick={() => setSelectedPeriod('today')}
            className={`rounded-xl border-2 border-slate-800 px-3 py-1.5 text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap shrink-0 ${
              selectedPeriod === 'today'
                ? 'bg-amber-300 text-slate-900 shadow-[0_2px_0_#1e293b]'
                : 'bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            Today (Day {analytics.currentDay})
          </button>

          <button
            type="button"
            onClick={() => setSelectedPeriod('all')}
            className={`rounded-xl border-2 border-slate-800 px-3 py-1.5 text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap shrink-0 ${
              selectedPeriod === 'all'
                ? 'bg-amber-300 text-slate-900 shadow-[0_2px_0_#1e293b]'
                : 'bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            All Time
          </button>

          {analytics.availableDays
            .filter((d) => d !== analytics.currentDay)
            .map((dayNum) => (
              <button
                key={dayNum}
                type="button"
                onClick={() => setSelectedPeriod(dayNum)}
                className={`rounded-xl border-2 border-slate-800 px-3 py-1.5 text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                  selectedPeriod === dayNum
                    ? 'bg-amber-300 text-slate-900 shadow-[0_2px_0_#1e293b]'
                    : 'bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                Day {dayNum}
              </button>
            ))}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 bg-[#fffdf7] space-y-5">
          {/* P&L KPI Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-2xl border-2 border-slate-800 bg-white p-3">
              <div className="flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                <TrendingUp className="h-3.5 w-3.5" />
                <span>Sales Revenue</span>
              </div>
              <div className="font-mono-num text-lg sm:text-xl font-bold text-emerald-700 mt-0.5">
                ${metrics.salesRevenue.toFixed(2)}
              </div>
              <div className="text-[11px] font-semibold text-slate-500">
                {metrics.transactionCount} sales · {metrics.productsSold} units
              </div>
            </div>

            <div className="rounded-2xl border-2 border-slate-800 bg-white p-3">
              <div className="text-[11px] font-bold text-slate-600">Cost of Goods Sold</div>
              <div className="font-mono-num text-lg sm:text-xl font-bold text-slate-800 mt-0.5">
                -${metrics.costOfGoodsSold.toFixed(2)}
              </div>
              <div className="text-[11px] font-semibold text-slate-500">Wholesale cost sold</div>
            </div>

            <div className="rounded-2xl border-2 border-slate-800 bg-sky-50 p-3">
              <div className="text-[11px] font-bold text-sky-800">Gross Profit</div>
              <div
                className={`font-mono-num text-lg sm:text-xl font-bold mt-0.5 ${
                  metrics.grossProfit >= 0 ? 'text-sky-900' : 'text-rose-700'
                }`}
              >
                {formatSignedCurrency(metrics.grossProfit)}
              </div>
              <div className="text-[11px] font-semibold text-sky-700">Revenue − COGS</div>
            </div>

            <div className="rounded-2xl border-2 border-slate-800 bg-white p-3">
              <div className="text-[11px] font-bold text-rose-700">Operating Expenses</div>
              <div className="font-mono-num text-lg sm:text-xl font-bold text-rose-600 mt-0.5">
                -${metrics.operatingExpenses.toFixed(2)}
              </div>
              <div className="text-[11px] font-semibold text-slate-500">
                {metrics.expenseCount} bill{metrics.expenseCount === 1 ? '' : 's'} paid
              </div>
            </div>

            <div
              className={`rounded-2xl border-2 border-slate-800 p-3 ${
                metrics.netProfit >= 0 ? 'bg-emerald-50' : 'bg-rose-50'
              }`}
            >
              <div className="text-[11px] font-bold text-slate-700">Net Profit</div>
              <div
                className={`font-mono-num text-lg sm:text-xl font-bold mt-0.5 ${
                  metrics.netProfit >= 0 ? 'text-emerald-800' : 'text-rose-700'
                }`}
              >
                {formatSignedCurrency(metrics.netProfit)}
              </div>
              <div className="text-[11px] font-semibold text-slate-600">
                Gross Profit − Expenses
              </div>
            </div>

            <div className="rounded-2xl border-2 border-slate-800 bg-amber-50 p-3">
              <div className="flex items-center gap-1 text-[11px] font-bold text-amber-800">
                <DollarSign className="h-3.5 w-3.5" />
                <span>Current Balance</span>
              </div>
              <div className="font-mono-num text-lg sm:text-xl font-bold text-slate-900 mt-0.5">
                ${analytics.currentBalance.toFixed(2)}
              </div>
              <div className="text-[11px] font-semibold text-amber-800">Cash on hand</div>
            </div>

            <div className="rounded-2xl border-2 border-slate-800 bg-white p-3">
              <div className="text-[11px] font-bold text-slate-600">Inventory Purchases</div>
              <div className="font-mono-num text-lg sm:text-xl font-bold text-slate-900 mt-0.5">
                ${metrics.totalPurchases.toFixed(2)}
              </div>
              <div className="text-[11px] font-semibold text-slate-500">
                {metrics.purchaseOrderCount} PO{metrics.purchaseOrderCount === 1 ? '' : 's'} (tracked
                separately)
              </div>
            </div>

            <div className="rounded-2xl border-2 border-slate-800 bg-white p-3">
              <div className="text-[11px] font-bold text-slate-600">Customers Served</div>
              <div className="font-mono-num text-lg sm:text-xl font-bold text-slate-900 mt-0.5">
                {metrics.customersServed}
              </div>
              <div className="text-[11px] font-semibold text-slate-500">Completed checkouts</div>
            </div>
          </div>

          {/* Unified Inspectable Business History Tabs */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-2.5">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('sales');
                  setExpandedId(null);
                }}
                className={`flex items-center gap-1.5 rounded-xl border-2 border-slate-800 px-3 py-1.5 text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap ${
                  activeTab === 'sales'
                    ? 'bg-emerald-500 text-white shadow-[0_2px_0_#1e293b]'
                    : 'bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                <ReceiptText className="h-4 w-4" />
                <span>Sales ({visibleSales.length})</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('purchases');
                  setExpandedId(null);
                }}
                className={`flex items-center gap-1.5 rounded-xl border-2 border-slate-800 px-3 py-1.5 text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap ${
                  activeTab === 'purchases'
                    ? 'bg-sky-500 text-white shadow-[0_2px_0_#1e293b]'
                    : 'bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                <ShoppingCart className="h-4 w-4" />
                <span>Purchases ({visiblePurchases.length})</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('deliveries');
                  setExpandedId(null);
                }}
                className={`flex items-center gap-1.5 rounded-xl border-2 border-slate-800 px-3 py-1.5 text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap ${
                  activeTab === 'deliveries'
                    ? 'bg-amber-400 text-slate-900 shadow-[0_2px_0_#1e293b]'
                    : 'bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Truck className="h-4 w-4" />
                <span>Deliveries ({visibleDeliveries.length})</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('expenses');
                  setExpandedId(null);
                }}
                className={`flex items-center gap-1.5 rounded-xl border-2 border-slate-800 px-3 py-1.5 text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap ${
                  activeTab === 'expenses'
                    ? 'bg-rose-500 text-white shadow-[0_2px_0_#1e293b]'
                    : 'bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Wallet className="h-4 w-4" />
                <span>Expenses ({visibleExpenses.length})</span>
              </button>
            </div>

            {/* Tab 1: Completed Sales */}
            {activeTab === 'sales' && (
              visibleSales.length === 0 ? (
                <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 px-5 py-7 text-center text-sm font-semibold text-slate-500">
                  No completed customer sales recorded for {periodLabel}.
                </div>
              ) : (
                <div className="divide-y divide-slate-200 border-t border-b border-slate-200">
                  {visibleSales.map((tx) => {
                    const isOpen = expandedId === tx.id;
                    const gross = tx.finalAmount - tx.totalCost;
                    return (
                      <div key={tx.id} className="py-2.5">
                        <button
                          type="button"
                          onClick={() => toggleExpand(tx.id)}
                          className="w-full text-left flex items-center justify-between gap-3 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 text-sm font-bold text-slate-900">
                              <span className="font-mono-num text-xs text-slate-500">{tx.id}</span>
                              <span className="font-display">{tx.customerName}</span>
                              <span className="text-xs font-semibold text-slate-500">
                                Day {tx.day} · {tx.formattedTime}
                              </span>
                            </div>
                            <div className="text-xs text-slate-600 flex items-center gap-2 mt-0.5">
                              {tx.paymentMethod === 'cash' ? (
                                <Banknote className="h-3.5 w-3.5 text-emerald-600" />
                              ) : (
                                <CreditCard className="h-3.5 w-3.5 text-sky-600" />
                              )}
                              <span>
                                {tx.paymentMethod === 'cash' ? 'Cash' : 'Card'} · {tx.itemCount}{' '}
                                item{tx.itemCount === 1 ? '' : 's'} · Gross{' '}
                                <strong className="font-mono-num text-sky-700">
                                  {formatSignedCurrency(gross)}
                                </strong>
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono-num text-base font-bold text-emerald-700">
                              +${tx.finalAmount.toFixed(2)}
                            </span>
                            {isOpen ? (
                              <ChevronUp className="h-4 w-4 text-slate-500" />
                            ) : (
                              <ChevronDown className="h-4 w-4 text-slate-500" />
                            )}
                          </div>
                        </button>

                        {isOpen && (
                          <div className="mt-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-1.5">
                            {tx.items.map((item) => (
                              <div
                                key={`${tx.id}-${item.productId}`}
                                className="flex items-center justify-between gap-2 font-medium text-slate-700"
                              >
                                <span>
                                  {item.productName} ×{item.quantity} (@ ${item.unitPrice.toFixed(2)}
                                  , cost ${item.unitCost.toFixed(2)})
                                </span>
                                <span className="font-mono-num font-bold text-slate-900">
                                  ${item.lineTotal.toFixed(2)}
                                </span>
                              </div>
                            ))}
                            <div className="pt-1.5 border-t border-slate-200 flex items-center justify-between font-bold text-slate-800">
                              <span>COGS: ${tx.totalCost.toFixed(2)}</span>
                              <span>Gross Profit: {formatSignedCurrency(gross)}</span>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )
            )}

            {/* Tab 2: Supplier Purchases */}
            {activeTab === 'purchases' && (
              visiblePurchases.length === 0 ? (
                <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 px-5 py-7 text-center text-sm font-semibold text-slate-500">
                  No supplier purchase orders placed for {periodLabel}.
                </div>
              ) : (
                <div className="divide-y divide-slate-200 border-t border-b border-slate-200">
                  {visiblePurchases.map((po) => {
                    const isOpen = expandedId === po.id;
                    return (
                      <div key={po.id} className="py-2.5">
                        <button
                          type="button"
                          onClick={() => toggleExpand(po.id)}
                          className="w-full text-left flex items-center justify-between gap-3 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 text-sm font-bold text-slate-900">
                              <span className="font-mono-num text-xs text-sky-700">{po.id}</span>
                              <span className="font-display">{po.supplierName}</span>
                              <span className="text-xs font-semibold text-slate-500">
                                Day {po.day} · {po.formattedTime}
                              </span>
                            </div>
                            <div className="text-xs text-slate-600 mt-0.5">
                              {po.totalUnits} units ordered · Delivery {po.deliveryId}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono-num text-base font-bold text-slate-900">
                              -${po.totalCost.toFixed(2)}
                            </span>
                            {isOpen ? (
                              <ChevronUp className="h-4 w-4 text-slate-500" />
                            ) : (
                              <ChevronDown className="h-4 w-4 text-slate-500" />
                            )}
                          </div>
                        </button>

                        {isOpen && (
                          <div className="mt-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-1.5">
                            {po.items.map((item) => (
                              <div
                                key={`${po.id}-${item.productId}`}
                                className="flex items-center justify-between gap-2 font-medium text-slate-700"
                              >
                                <span>
                                  {item.productName} ×{item.quantity} (@ ${item.unitPrice.toFixed(2)}
                                  )
                                </span>
                                <span className="font-mono-num font-bold text-slate-900">
                                  ${item.lineTotal.toFixed(2)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )
            )}

            {/* Tab 3: Incoming Deliveries */}
            {activeTab === 'deliveries' && (
              visibleDeliveries.length === 0 ? (
                <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 px-5 py-7 text-center text-sm font-semibold text-slate-500">
                  No warehouse deliveries received for {periodLabel}.
                </div>
              ) : (
                <div className="divide-y divide-slate-200 border-t border-b border-slate-200">
                  {visibleDeliveries.map((del) => {
                    const isOpen = expandedId === del.id;
                    return (
                      <div key={del.id} className="py-2.5">
                        <button
                          type="button"
                          onClick={() => toggleExpand(del.id)}
                          className="w-full text-left flex items-center justify-between gap-3 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 text-sm font-bold text-slate-900">
                              <span className="font-mono-num text-xs text-amber-700">{del.id}</span>
                              <span className="font-display">{del.supplierName}</span>
                              <span className="text-xs font-bold text-emerald-700">
                                · {del.status.toUpperCase()}
                              </span>
                            </div>
                            <div className="text-xs text-slate-600 mt-0.5">
                              Order {del.orderId} · +{del.receivedQuantity} units into{' '}
                              {del.boxesPlaced} warehouse box{del.boxesPlaced === 1 ? '' : 'es'} ·
                              Day {del.day} · {del.formattedTime}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono-num text-sm font-bold text-slate-900">
                              ${del.totalCost.toFixed(2)}
                            </span>
                            {isOpen ? (
                              <ChevronUp className="h-4 w-4 text-slate-500" />
                            ) : (
                              <ChevronDown className="h-4 w-4 text-slate-500" />
                            )}
                          </div>
                        </button>

                        {isOpen && (
                          <div className="mt-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-1.5">
                            {del.items.map((item) => (
                              <div
                                key={`${del.id}-${item.productId}`}
                                className="flex items-center justify-between gap-2 font-medium text-slate-700"
                              >
                                <span>
                                  {item.productName} ×{item.quantity}
                                </span>
                                <span className="font-mono-num font-bold text-slate-900">
                                  ${item.lineTotal.toFixed(2)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )
            )}

            {/* Tab 4: Operating Expenses */}
            {activeTab === 'expenses' && (
              visibleExpenses.length === 0 ? (
                <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 px-5 py-7 text-center text-sm font-semibold text-slate-500">
                  No operating expenses recorded for {periodLabel}.
                </div>
              ) : (
                <div className="divide-y divide-slate-200 border-t border-b border-slate-200">
                  {visibleExpenses.map((exp) => {
                    const meta = EXPENSE_CATEGORIES[exp.category];
                    return (
                      <div
                        key={exp.id}
                        className="py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 text-sm font-bold text-slate-900">
                            <span className="font-mono-num text-xs text-slate-500">{exp.id}</span>
                            <span className="font-display">{exp.name}</span>
                          </div>
                          <div className="text-xs font-semibold text-slate-500 mt-0.5 flex items-center gap-1.5">
                            <span style={{ color: meta.badgeText }} className="font-bold">
                              {meta.label}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              Day {exp.day} · {exp.formattedTime}
                            </span>
                          </div>
                        </div>

                        <div className="font-mono-num text-base font-bold text-rose-600 shrink-0">
                          -${exp.amount.toFixed(2)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end bg-slate-100 border-t-[3px] border-slate-800 px-5 sm:px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="cartoon-btn rounded-xl bg-emerald-600 hover:bg-emerald-500 px-6 py-2 font-display text-base font-bold text-white cursor-pointer whitespace-nowrap"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
