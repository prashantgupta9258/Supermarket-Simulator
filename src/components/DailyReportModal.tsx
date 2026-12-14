import { useState } from 'react';
import {
  X,
  ReceiptText,
  DollarSign,
  TrendingUp,
  Users,
  ShoppingBag,
  Banknote,
  CreditCard,
  RotateCcw,
  BarChart3,
} from 'lucide-react';
import type { DailyReportSnapshot } from '../game/types';

interface DailyReportModalProps {
  report: DailyReportSnapshot;
  onOpenAnalytics?: () => void;
  onResetEconomy: () => void;
  onClose: () => void;
}

function formatSigned(val: number): string {
  const abs = Math.abs(val).toFixed(2);
  if (val > 0) return `+$${abs}`;
  if (val < 0) return `-$${abs}`;
  return `$0.00`;
}

export function DailyReportModal({
  report,
  onOpenAnalytics,
  onResetEconomy,
  onClose,
}: DailyReportModalProps) {
  const [confirmReset, setConfirmReset] = useState(false);
  const [scope, setScope] = useState<'today' | 'all'>('today');

  const handleResetClick = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    setConfirmReset(false);
    onResetEconomy();
  };

  const shownTransactions = scope === 'today' ? report.transactions : report.allTransactions;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-3 sm:p-5">
      <div className="cartoon-card w-full max-w-3xl max-h-[88vh] rounded-3xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between bg-amber-400 border-b-[3px] border-slate-800 px-5 sm:px-6 py-3.5 text-slate-900">
          <div className="flex items-center gap-2.5 min-w-0">
            <ReceiptText className="h-6 w-6 text-slate-900 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-xl sm:text-2xl font-bold leading-tight truncate">
                DAILY BUSINESS REPORT
              </h2>
              <div className="text-xs font-bold text-slate-800">
                Day {report.day} · Fresh Mart Ledger
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close daily report"
            className="cartoon-btn flex h-11 w-11 items-center justify-center rounded-xl bg-white text-slate-900 cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scope Toggle */}
        <div className="px-4 sm:px-6 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setScope('today')}
              className={`rounded-xl border-2 border-slate-800 px-3 py-1 text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap ${
                scope === 'today'
                  ? 'bg-amber-300 text-slate-900 shadow-[0_2px_0_#1e293b]'
                  : 'bg-white text-slate-600 hover:bg-slate-100'
              }`}
            >
              Today (Day {report.day})
            </button>
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`rounded-xl border-2 border-slate-800 px-3 py-1 text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap ${
                scope === 'all'
                  ? 'bg-amber-300 text-slate-900 shadow-[0_2px_0_#1e293b]'
                  : 'bg-white text-slate-600 hover:bg-slate-100'
              }`}
            >
              All-Time ({report.allTimeTransactions})
            </button>
          </div>

          {onOpenAnalytics && (
            <button
              type="button"
              onClick={onOpenAnalytics}
              className="flex items-center gap-1.5 rounded-xl border-2 border-slate-800 bg-emerald-500 hover:bg-emerald-400 px-3 py-1 text-xs sm:text-sm font-bold text-white cursor-pointer whitespace-nowrap"
            >
              <BarChart3 className="h-3.5 w-3.5" />
              <span>Full Analytics</span>
            </button>
          )}
        </div>

        {/* Day-Scoped or All-Time Financial Summary Grid */}
        {scope === 'today' ? (
          <div className="p-4 sm:p-5 bg-amber-50/70 border-b-2 border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-2xl border-2 border-slate-800 bg-white px-3 py-2">
              <div className="text-[11px] font-bold text-slate-500">Day {report.day} Start</div>
              <div className="font-mono-num text-base sm:text-lg font-bold text-slate-800 mt-0.5">
                ${report.startingBalance.toFixed(2)}
              </div>
            </div>

            <div className="rounded-2xl border-2 border-slate-800 bg-white px-3 py-2">
              <div className="flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                <TrendingUp className="h-3.5 w-3.5" />
                <span>Sales (Day {report.day})</span>
              </div>
              <div className="font-mono-num text-base sm:text-lg font-bold text-emerald-700 mt-0.5">
                +${report.dailyRevenue.toFixed(2)}
              </div>
            </div>

            <div className="rounded-2xl border-2 border-slate-800 bg-sky-50 px-3 py-2">
              <div className="text-[11px] font-bold text-sky-800">Gross Profit</div>
              <div
                className={`font-mono-num text-base sm:text-lg font-bold mt-0.5 ${
                  report.dailyGrossProfit >= 0 ? 'text-sky-900' : 'text-rose-700'
                }`}
              >
                {formatSigned(report.dailyGrossProfit)}
              </div>
              <div className="text-[10px] font-semibold text-sky-700">
                COGS ${report.dailyCogs.toFixed(2)}
              </div>
            </div>

            <div
              className={`rounded-2xl border-2 border-slate-800 px-3 py-2 ${
                report.dailyNetProfit >= 0 ? 'bg-emerald-50' : 'bg-rose-50'
              }`}
            >
              <div className="text-[11px] font-bold text-slate-700">Day Net Profit</div>
              <div
                className={`font-mono-num text-base sm:text-lg font-bold mt-0.5 ${
                  report.dailyNetProfit >= 0 ? 'text-emerald-800' : 'text-rose-700'
                }`}
              >
                {formatSigned(report.dailyNetProfit)}
              </div>
              <div className="text-[10px] font-semibold text-rose-700">
                Exp -${report.dailyExpenses.toFixed(2)}
              </div>
            </div>

            <div className="rounded-2xl border-2 border-slate-800 bg-emerald-50 px-3 py-2">
              <div className="flex items-center gap-1 text-[11px] font-bold text-emerald-800">
                <DollarSign className="h-3.5 w-3.5" />
                <span>Current Balance</span>
              </div>
              <div className="font-mono-num text-base sm:text-lg font-bold text-emerald-900 mt-0.5">
                ${report.currentBalance.toFixed(2)}
              </div>
            </div>

            <div className="rounded-2xl border-2 border-slate-800 bg-white px-3 py-2">
              <div className="text-[11px] font-bold text-slate-500">Day Transactions</div>
              <div className="font-mono-num text-base sm:text-lg font-bold text-slate-900 mt-0.5">
                {report.totalTransactions}
              </div>
            </div>

            <div className="rounded-2xl border-2 border-slate-800 bg-white px-3 py-2">
              <div className="flex items-center gap-1 text-[11px] font-bold text-sky-700">
                <Users className="h-3.5 w-3.5" />
                <span>Customers (Day)</span>
              </div>
              <div className="font-mono-num text-base sm:text-lg font-bold text-sky-800 mt-0.5">
                {report.customersServed}
              </div>
            </div>

            <div className="rounded-2xl border-2 border-slate-800 bg-white px-3 py-2">
              <div className="flex items-center gap-1 text-[11px] font-bold text-amber-700">
                <ShoppingBag className="h-3.5 w-3.5" />
                <span>Sold (Day)</span>
              </div>
              <div className="font-mono-num text-base sm:text-lg font-bold text-amber-800 mt-0.5">
                {report.productsSold}
              </div>
            </div>
          </div>
        ) : (
          <div className="p-4 sm:p-5 bg-amber-50/70 border-b-2 border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-2xl border-2 border-slate-800 bg-white px-3 py-2">
              <div className="text-[11px] font-bold text-emerald-700">All-Time Revenue</div>
              <div className="font-mono-num text-base sm:text-lg font-bold text-emerald-700 mt-0.5">
                +${report.allTimeRevenue.toFixed(2)}
              </div>
            </div>

            <div className="rounded-2xl border-2 border-slate-800 bg-emerald-50 px-3 py-2">
              <div className="text-[11px] font-bold text-emerald-800">Current Balance</div>
              <div className="font-mono-num text-base sm:text-lg font-bold text-emerald-900 mt-0.5">
                ${report.currentBalance.toFixed(2)}
              </div>
            </div>

            <div className="rounded-2xl border-2 border-slate-800 bg-white px-3 py-2">
              <div className="text-[11px] font-bold text-sky-700">All-Time Served</div>
              <div className="font-mono-num text-base sm:text-lg font-bold text-sky-800 mt-0.5">
                {report.allTimeCustomersServed}
              </div>
            </div>

            <div className="rounded-2xl border-2 border-slate-800 bg-white px-3 py-2">
              <div className="text-[11px] font-bold text-amber-700">All-Time Sold</div>
              <div className="font-mono-num text-base sm:text-lg font-bold text-amber-800 mt-0.5">
                {report.allTimeProductsSold}
              </div>
            </div>
          </div>
        )}

        {/* Scrollable Transaction History */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 bg-[#fffdf7]">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-base sm:text-lg font-bold text-slate-900">
              {scope === 'today' ? `Day ${report.day} Completed Sales` : 'All Completed Sales'}
            </h3>
            <span className="text-xs font-semibold text-slate-500">
              {shownTransactions.length} recorded
            </span>
          </div>

          {shownTransactions.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 px-5 py-8 text-center">
              <div className="font-display text-base font-bold text-slate-700">
                No Completed Sales Yet
              </div>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                Open the store, let customers shop your stocked shelves, and check them out at Lane
                01 to record real sales here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 border-t border-b border-slate-200">
              {shownTransactions.map((tx) => (
                <div
                  key={tx.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-mono-num text-xs font-bold text-slate-900">
                        {tx.id}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-display text-sm sm:text-base font-bold text-slate-900">
                        {tx.customerName}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-xs font-semibold text-slate-500">
                        Day {tx.day} · {tx.formattedTime}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 mt-0.5 truncate">
                      {tx.items.map((i) => `${i.productName} ×${i.quantity}`).join(', ')}
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                    <span className="flex items-center gap-1 text-xs font-bold text-slate-600">
                      {tx.paymentMethod === 'cash' ? (
                        <Banknote className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <CreditCard className="h-3.5 w-3.5 text-sky-600" />
                      )}
                      <span>{tx.paymentMethod === 'cash' ? 'Cash' : 'Card'}</span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono-num">
                        {tx.itemCount} item{tx.itemCount === 1 ? '' : 's'}
                      </span>
                    </span>

                    <span className="font-mono-num text-base font-bold text-emerald-700">
                      +${tx.finalAmount.toFixed(2)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 bg-slate-100 border-t-[3px] border-slate-800 px-5 sm:px-6 py-3.5">
          <button
            type="button"
            onClick={handleResetClick}
            className={`flex items-center gap-1.5 rounded-xl border-2 border-slate-800 px-3.5 py-2 text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap ${
              confirmReset
                ? 'bg-rose-500 text-white hover:bg-rose-400'
                : 'bg-white text-slate-800 hover:bg-slate-50'
            }`}
          >
            <RotateCcw className="h-4 w-4" />
            <span>{confirmReset ? 'Confirm Reset Sales?' : 'Reset Sales'}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="cartoon-btn rounded-xl bg-emerald-500 hover:bg-emerald-400 px-6 py-2 font-display text-base font-bold text-white cursor-pointer whitespace-nowrap"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
