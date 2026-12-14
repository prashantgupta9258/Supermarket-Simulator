import { useState, type FormEvent } from 'react';
import { X, Wallet, PlusCircle, AlertTriangle, CheckCircle2, Receipt } from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_LIST,
} from '../game/business/ExpenseManager';
import type { ExpenseCategory, ExpenseRecord } from '../game/types';

interface ExpenseManagementModalProps {
  day: number;
  money: number;
  expenses: ExpenseRecord[];
  onRecordExpense: (
    name: string,
    category: ExpenseCategory,
    amount: number
  ) => { ok: boolean; message: string };
  onClose: () => void;
}

export function ExpenseManagementModal({
  day,
  money,
  expenses,
  onRecordExpense,
  onClose,
}: ExpenseManagementModalProps) {
  const [category, setCategory] = useState<ExpenseCategory>('electricity');
  const [name, setName] = useState<string>(EXPENSE_CATEGORIES.electricity.defaultLabel);
  const [amountText, setAmountText] = useState<string>(
    EXPENSE_CATEGORIES.electricity.suggestedAmount.toFixed(2)
  );
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const todayExpenses = expenses
    .filter((e) => e.day === day)
    .reduce((sum, e) => sum + e.amount, 0);
  const allTimeExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);

  const parsedAmount = Number(amountText);
  const amountValid = Number.isFinite(parsedAmount) && parsedAmount > 0;
  const hasFunds = amountValid && parsedAmount <= money;

  const handleSelectCategory = (nextCat: ExpenseCategory) => {
    setCategory(nextCat);
    const meta = EXPENSE_CATEGORIES[nextCat];
    setName(meta.defaultLabel);
    setAmountText(meta.suggestedAmount.toFixed(2));
    setFeedback(null);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFeedback({ ok: false, text: 'Enter a description for this operating expense.' });
      return;
    }
    if (!amountValid) {
      setFeedback({ ok: false, text: 'Expense amount must be greater than $0.00.' });
      return;
    }
    if (!hasFunds) {
      setFeedback({
        ok: false,
        text: `Insufficient funds: need $${parsedAmount.toFixed(2)}, have $${money.toFixed(2)}.`,
      });
      return;
    }

    const res = onRecordExpense(name.trim(), category, parsedAmount);
    setFeedback({ ok: res.ok, text: res.message });
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-3 sm:p-5">
      <div className="cartoon-card w-full max-w-3xl max-h-[90vh] rounded-3xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between bg-rose-500 border-b-[3px] border-slate-800 px-5 sm:px-6 py-3.5 text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <Wallet className="h-6 w-6 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-xl sm:text-2xl font-bold leading-tight truncate">
                OPERATING EXPENSES
              </h2>
              <div className="text-xs font-semibold text-rose-100 truncate">
                Day {day} · Pay electricity, rent, staff wages &amp; store upkeep
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close operating expenses"
            className="cartoon-btn flex h-11 w-11 items-center justify-center rounded-xl bg-white text-slate-900 cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Summary Strip */}
        <div className="p-4 sm:px-6 bg-amber-50/70 border-b-2 border-slate-200 grid grid-cols-3 gap-2.5">
          <div className="rounded-2xl border-2 border-slate-800 bg-white px-3 py-2">
            <div className="text-[11px] font-bold text-slate-500">Available Balance</div>
            <div className="font-mono-num text-base sm:text-lg font-bold text-emerald-700">
              ${money.toFixed(2)}
            </div>
          </div>

          <div className="rounded-2xl border-2 border-slate-800 bg-white px-3 py-2">
            <div className="text-[11px] font-bold text-slate-500">Day {day} Expenses</div>
            <div className="font-mono-num text-base sm:text-lg font-bold text-rose-600">
              -${todayExpenses.toFixed(2)}
            </div>
          </div>

          <div className="rounded-2xl border-2 border-slate-800 bg-white px-3 py-2">
            <div className="text-[11px] font-bold text-slate-500">All-Time Expenses</div>
            <div className="font-mono-num text-base sm:text-lg font-bold text-slate-900">
              -${allTimeExpenses.toFixed(2)}
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 bg-[#fffdf7] space-y-5">
          {/* Record Expense Form */}
          <form
            onSubmit={handleSubmit}
            className="rounded-2xl border-2 border-slate-800 bg-white p-4 space-y-3.5"
          >
            <div className="font-display text-base font-bold text-slate-900">
              Record Operating Expense
            </div>

            {/* Category Selector */}
            <div className="flex flex-wrap gap-1.5">
              {EXPENSE_CATEGORY_LIST.map((catId) => {
                const meta = EXPENSE_CATEGORIES[catId];
                const active = category === catId;
                return (
                  <button
                    key={catId}
                    type="button"
                    onClick={() => handleSelectCategory(catId)}
                    className={`rounded-xl border-2 border-slate-800 px-3 py-1.5 text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-amber-300 text-slate-900 shadow-[0_2px_0_#1e293b]'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {meta.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-6">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Expense Description
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Daily Store Rent"
                  className="w-full h-11 rounded-xl border-2 border-slate-800 bg-[#fffdf7] px-3 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Amount ($)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max="100000"
                  value={amountText}
                  onChange={(e) => setAmountText(e.target.value)}
                  className="w-full h-11 rounded-xl border-2 border-slate-800 bg-[#fffdf7] px-3 font-mono-num text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </div>

              <div className="sm:col-span-3 flex items-end">
                <button
                  type="submit"
                  disabled={!amountValid || !hasFunds || !name.trim()}
                  className={`cartoon-btn w-full h-11 flex items-center justify-center gap-1.5 rounded-xl font-display text-sm font-bold whitespace-nowrap ${
                    amountValid && hasFunds && name.trim()
                      ? 'bg-rose-500 hover:bg-rose-400 text-white cursor-pointer'
                      : 'bg-slate-300 text-slate-500 cursor-not-allowed opacity-70'
                  }`}
                >
                  <PlusCircle className="h-4 w-4" />
                  <span>Pay Expense</span>
                </button>
              </div>
            </div>

            {!hasFunds && amountValid && (
              <div className="flex items-center gap-1.5 text-xs font-bold text-rose-600">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  Amount exceeds your current balance (${money.toFixed(2)}). Balance cannot go
                  negative.
                </span>
              </div>
            )}

            {feedback && (
              <div
                className={`rounded-xl border-2 border-slate-800 px-3 py-2 text-xs sm:text-sm font-bold flex items-center gap-2 ${
                  feedback.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900'
                }`}
              >
                {feedback.ok ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : (
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}
          </form>

          {/* Expense History */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <div className="flex items-center gap-2">
                <Receipt className="h-4 w-4 text-slate-700" />
                <h3 className="font-display text-base font-bold text-slate-900">
                  Expense History
                </h3>
              </div>
              <span className="text-xs font-semibold text-slate-500">
                {expenses.length} recorded
              </span>
            </div>

            {expenses.length === 0 ? (
              <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 px-5 py-7 text-center">
                <div className="font-display text-base font-bold text-slate-700">
                  No Operating Expenses Recorded Yet
                </div>
                <p className="text-xs sm:text-sm text-slate-500 mt-1">
                  Record electricity, store rent, staff wages, or maintenance bills above to track
                  accurate net profit.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200 border-t border-b border-slate-200">
                {expenses.map((exp) => {
                  const meta = EXPENSE_CATEGORIES[exp.category];
                  return (
                    <div
                      key={exp.id}
                      className="py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-mono-num text-xs font-bold text-slate-500">
                            {exp.id}
                          </span>
                          <span className="font-display text-sm sm:text-base font-bold text-slate-900 truncate">
                            {exp.name}
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-slate-500 flex items-center gap-1.5 mt-0.5">
                          <span style={{ color: meta.badgeText }} className="font-bold">
                            {meta.label}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            Day {exp.day} · {exp.formattedTime}
                          </span>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="font-mono-num text-base font-bold text-rose-600">
                          -${exp.amount.toFixed(2)}
                        </div>
                        <div className="text-[11px] font-bold text-slate-500">Paid</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end bg-slate-100 border-t-[3px] border-slate-800 px-5 sm:px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="cartoon-btn rounded-xl bg-slate-900 hover:bg-slate-800 px-6 py-2 font-display text-base font-bold text-white cursor-pointer whitespace-nowrap"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
