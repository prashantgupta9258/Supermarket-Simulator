import type { TransactionManager } from '../checkout/TransactionManager';
import type { ExpenseCategory, ExpenseRecord } from '../types';

export const EXPENSES_STORAGE_KEY = 'supermarket_sim_expenses_v1';
const MAX_STORED_EXPENSES = 150;

export interface ExpenseCategoryMeta {
  id: ExpenseCategory;
  label: string;
  badgeBg: string;
  badgeText: string;
  defaultLabel: string;
  suggestedAmount: number;
}

export const EXPENSE_CATEGORIES: Record<ExpenseCategory, ExpenseCategoryMeta> = {
  electricity: {
    id: 'electricity',
    label: 'Electricity',
    badgeBg: '#fef3c7',
    badgeText: '#b45309',
    defaultLabel: 'Store Electricity & Coolers',
    suggestedAmount: 45,
  },
  rent: {
    id: 'rent',
    label: 'Rent',
    badgeBg: '#e0e7ff',
    badgeText: '#4338ca',
    defaultLabel: 'Daily Store Lease',
    suggestedAmount: 120,
  },
  staff_wages: {
    id: 'staff_wages',
    label: 'Staff Wages',
    badgeBg: '#dcfce7',
    badgeText: '#15803d',
    defaultLabel: 'Shift Staff Wages',
    suggestedAmount: 85,
  },
  maintenance: {
    id: 'maintenance',
    label: 'Maintenance',
    badgeBg: '#ffedd5',
    badgeText: '#c2410c',
    defaultLabel: 'Aisle & Cooler Maintenance',
    suggestedAmount: 35,
  },
  store_upgrades: {
    id: 'store_upgrades',
    label: 'Store Upgrades',
    badgeBg: '#fef3c7',
    badgeText: '#92400e',
    defaultLabel: 'Store Upgrade Investment',
    suggestedAmount: 150,
  },
  marketing: {
    id: 'marketing',
    label: 'Marketing',
    badgeBg: '#fce7f3',
    badgeText: '#9d174d',
    defaultLabel: 'Local Promotion Campaign',
    suggestedAmount: 120,
  },
  store_expansion: {
    id: 'store_expansion',
    label: 'Store Expansion',
    badgeBg: '#ccfbf1',
    badgeText: '#115e59',
    defaultLabel: 'Store Expansion Construction',
    suggestedAmount: 400,
  },
  other: {
    id: 'other',
    label: 'Other',
    badgeBg: '#f1f5f9',
    badgeText: '#475569',
    defaultLabel: 'Store Supplies & Misc',
    suggestedAmount: 25,
  },
};

export const EXPENSE_CATEGORY_LIST: ExpenseCategory[] = [
  'electricity',
  'rent',
  'staff_wages',
  'maintenance',
  'store_upgrades',
  'marketing',
  'store_expansion',
  'other',
];

interface ExpensesSaveData {
  version: 1;
  savedAt: number;
  nextExpenseSeq: number;
  expenses: ExpenseRecord[];
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

function isValidNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function isValidCategory(c: unknown): c is ExpenseCategory {
  return (
    c === 'electricity' ||
    c === 'rent' ||
    c === 'staff_wages' ||
    c === 'maintenance' ||
    c === 'store_upgrades' ||
    c === 'marketing' ||
    c === 'store_expansion' ||
    c === 'other'
  );
}

export interface RecordExpenseResult {
  ok: boolean;
  message: string;
  expense?: ExpenseRecord;
}

/**
 * Manages supermarket operating expenses (electricity, rent, staff wages, maintenance, other).
 * Validates positive amounts and available funds before deducting via TransactionManager.
 * Structured to support Part 6 automated employee payroll via staff_wages records.
 */
export class ExpenseManager {
  private transactionManager: TransactionManager;
  private nextExpenseSeq = 1;
  private expenses: ExpenseRecord[] = [];
  private processedIds = new Set<string>();
  private listeners = new Set<() => void>();
  public onExpenseRecorded?: (expense: ExpenseRecord) => void;

  constructor(transactionManager: TransactionManager) {
    this.transactionManager = transactionManager;
    this.loadFromStorage();
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    for (const fn of this.listeners) {
      fn();
    }
  }

  public recordExpense(params: {
    name: string;
    category: ExpenseCategory;
    amount: number;
    day: number;
    formattedTime: string;
  }): RecordExpenseResult {
    const trimmedName = params.name.trim().slice(0, 60);
    if (!trimmedName) {
      return { ok: false, message: 'Please enter an expense description.' };
    }

    if (!isValidCategory(params.category)) {
      return { ok: false, message: 'Please choose a valid expense category.' };
    }

    if (!isValidNumber(params.amount) || params.amount <= 0) {
      return { ok: false, message: 'Expense amount must be greater than $0.00.' };
    }

    const cleanAmount = roundCurrency(params.amount);
    if (cleanAmount <= 0 || cleanAmount > 100000) {
      return { ok: false, message: 'Expense amount must be between $0.01 and $100,000.00.' };
    }

    const available = this.transactionManager.getMoney();
    if (available < cleanAmount) {
      return {
        ok: false,
        message: `Insufficient funds: need $${cleanAmount.toFixed(2)}, available $${available.toFixed(2)}.`,
      };
    }

    const id = `EXP-${String(this.nextExpenseSeq).padStart(4, '0')}`;
    if (this.processedIds.has(id)) {
      return { ok: false, message: 'Duplicate expense ID detected.' };
    }

    // Deduct atomically via TransactionManager (never allows negative balance)
    const paid = this.transactionManager.spendMoney(cleanAmount);
    if (!paid) {
      return {
        ok: false,
        message: `Insufficient funds: available $${this.transactionManager.getMoney().toFixed(2)}.`,
      };
    }

    const record: ExpenseRecord = {
      id,
      name: trimmedName,
      category: params.category,
      amount: cleanAmount,
      day: Math.max(1, Math.floor(params.day)),
      timestamp: Date.now(),
      formattedTime: params.formattedTime,
      status: 'paid',
    };

    this.nextExpenseSeq += 1;
    this.processedIds.add(id);
    this.expenses.unshift(record);
    if (this.expenses.length > MAX_STORED_EXPENSES) {
      this.expenses.length = MAX_STORED_EXPENSES;
    }

    this.saveToStorage();
    this.onExpenseRecorded?.({ ...record });
    this.notify();

    return {
      ok: true,
      message: `Paid ${trimmedName} ($${cleanAmount.toFixed(2)}) · ${id}`,
      expense: record,
    };
  }

  public getExpenses(): ExpenseRecord[] {
    return this.expenses.map((e) => ({ ...e }));
  }

  public getDayExpensesTotal(day: number): number {
    return roundCurrency(
      this.expenses.filter((e) => e.day === day).reduce((sum, e) => sum + e.amount, 0)
    );
  }

  public getTotalExpenses(): number {
    return roundCurrency(this.expenses.reduce((sum, e) => sum + e.amount, 0));
  }

  private saveToStorage(): void {
    try {
      const payload: ExpensesSaveData = {
        version: 1,
        savedAt: Date.now(),
        nextExpenseSeq: this.nextExpenseSeq,
        expenses: this.expenses,
      };
      window.localStorage.setItem(EXPENSES_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota or sandbox restrictions safely
    }
  }

  private loadFromStorage(): void {
    try {
      const raw = window.localStorage.getItem(EXPENSES_STORAGE_KEY);
      if (!raw) return;

      const parsed = JSON.parse(raw) as Partial<ExpensesSaveData>;
      if (!parsed || parsed.version !== 1) return;

      this.nextExpenseSeq =
        isValidNumber(parsed.nextExpenseSeq) && parsed.nextExpenseSeq >= 1
          ? Math.floor(parsed.nextExpenseSeq)
          : 1;

      this.expenses = [];
      this.processedIds.clear();
      if (Array.isArray(parsed.expenses)) {
        for (const e of parsed.expenses) {
          if (
            e &&
            typeof e.id === 'string' &&
            typeof e.name === 'string' &&
            isValidCategory(e.category) &&
            isValidNumber(e.amount) &&
            e.amount > 0 &&
            !this.processedIds.has(e.id)
          ) {
            this.processedIds.add(e.id);
            this.expenses.push({
              id: e.id,
              name: e.name.slice(0, 60),
              category: e.category,
              amount: roundCurrency(e.amount),
              day: isValidNumber(e.day) ? Math.max(1, Math.floor(e.day)) : 1,
              timestamp: isValidNumber(e.timestamp) ? e.timestamp : Date.now(),
              formattedTime: typeof e.formattedTime === 'string' ? e.formattedTime : '08:00 AM',
              status: 'paid',
            });
          }
        }
      }

      if (this.nextExpenseSeq <= this.expenses.length) {
        this.nextExpenseSeq = this.expenses.length + 1;
      }
    } catch {
      this.expenses = [];
      this.processedIds.clear();
    }
  }
}
