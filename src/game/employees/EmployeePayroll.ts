import type { ExpenseManager } from '../business/ExpenseManager';
import type { TransactionManager } from '../checkout/TransactionManager';
import type { EmployeeRecord, PayrollDayRecord, UnpaidWageRecord } from '../types';

export const PAYROLL_STORAGE_KEY = 'supermarket_sim_payroll_v1';
const MAX_STORED_PAYROLL_DAYS = 90;

interface PayrollSaveData {
  version: 1;
  savedAt: number;
  paidEmployeeDays: string[];
  payrollHistory: PayrollDayRecord[];
  unpaidWageRecords: UnpaidWageRecord[];
  nextUnpaidSeq: number;
}

function roundCurrency(v: number): number {
  return Math.round(v * 100) / 100;
}

function isValidNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/**
 * Manages daily employee payroll deductions integrated with ExpenseManager (`staff_wages`)
 * and TransactionManager. Deduplicates strictly per (day, employeeId), never allows negative
 * balances, and tracks unpaid wages cleanly if funds run short.
 */
export class EmployeePayroll {
  private expenseManager: ExpenseManager;
  private transactionManager: TransactionManager;

  private paidEmployeeDays = new Set<string>();
  private payrollHistory: PayrollDayRecord[] = [];
  private unpaidWageRecords: UnpaidWageRecord[] = [];
  private nextUnpaidSeq = 1;
  private latestWarning: string | null = null;

  constructor(expenseManager: ExpenseManager, transactionManager: TransactionManager) {
    this.expenseManager = expenseManager;
    this.transactionManager = transactionManager;
    this.loadFromStorage();
  }

  public getDailyPayrollTotal(employees: EmployeeRecord[]): number {
    return roundCurrency(employees.reduce((sum, e) => sum + e.salaryPerDay, 0));
  }

  public getUnpaidWagesTotal(): number {
    return roundCurrency(this.unpaidWageRecords.reduce((sum, r) => sum + r.amount, 0));
  }

  public getUnpaidWageRecords(): UnpaidWageRecord[] {
    return this.unpaidWageRecords.map((r) => ({ ...r }));
  }

  public getPayrollHistory(): PayrollDayRecord[] {
    return this.payrollHistory.map((h) => ({ ...h }));
  }

  public getLatestWarning(): string | null {
    return this.latestWarning;
  }

  public dismissWarning(): void {
    this.latestWarning = null;
  }

  /**
   * Processes end-of-day payroll for `completedDay`.
   * Guarantees each employee is paid AT MOST ONCE per day and records wages under `staff_wages`
   * in ExpenseManager so BusinessAnalytics counts payroll accurately with zero double-counting.
   */
  public processEndOfDayPayroll(
    completedDay: number,
    formattedTime: string,
    employees: EmployeeRecord[]
  ): {
    employeesPaid: number;
    totalPaid: number;
    unpaidCount: number;
    unpaidAmount: number;
    summaryMessage: string | null;
  } {
    if (employees.length === 0) {
      return {
        employeesPaid: 0,
        totalPaid: 0,
        unpaidCount: 0,
        unpaidAmount: 0,
        summaryMessage: null,
      };
    }

    let employeesPaid = 0;
    let totalPaid = 0;
    let unpaidCount = 0;
    let unpaidAmount = 0;

    for (const emp of employees) {
      const key = `${completedDay}:${emp.id}`;
      if (this.paidEmployeeDays.has(key)) {
        continue; // Already processed for this day
      }

      const wage = roundCurrency(Math.max(0, emp.salaryPerDay));
      if (wage <= 0) {
        this.paidEmployeeDays.add(key);
        continue;
      }

      const available = this.transactionManager.getMoney();
      if (available >= wage) {
        const res = this.expenseManager.recordExpense({
          name: `Day ${completedDay} Wage · ${emp.name}`,
          category: 'staff_wages',
          amount: wage,
          day: completedDay,
          formattedTime,
        });

        if (res.ok) {
          this.paidEmployeeDays.add(key);
          employeesPaid += 1;
          totalPaid = roundCurrency(totalPaid + wage);
        } else {
          this.recordUnpaid(emp, completedDay, wage, formattedTime, key);
          unpaidCount += 1;
          unpaidAmount = roundCurrency(unpaidAmount + wage);
        }
      } else {
        // Never allow negative balance -> record unpaid wage + warning
        this.recordUnpaid(emp, completedDay, wage, formattedTime, key);
        unpaidCount += 1;
        unpaidAmount = roundCurrency(unpaidAmount + wage);
      }
    }

    if (employeesPaid > 0 || unpaidCount > 0) {
      this.payrollHistory.unshift({
        day: completedDay,
        formattedTime,
        employeesPaid,
        totalPaid,
        unpaidCount,
        unpaidAmount,
      });
      if (this.payrollHistory.length > MAX_STORED_PAYROLL_DAYS) {
        this.payrollHistory.length = MAX_STORED_PAYROLL_DAYS;
      }
      this.saveToStorage();
    }

    let summaryMessage: string | null = null;
    if (unpaidCount > 0) {
      this.latestWarning = `Day ${completedDay} payroll shortfall: $${unpaidAmount.toFixed(
        2
      )} unpaid wages (${unpaidCount} staff). Earn revenue and settle in Employees.`;
      summaryMessage = this.latestWarning;
    } else if (employeesPaid > 0) {
      summaryMessage = `Day ${completedDay} payroll paid: $${totalPaid.toFixed(2)} across ${employeesPaid} employee${
        employeesPaid === 1 ? '' : 's'
      }.`;
    }

    return {
      employeesPaid,
      totalPaid,
      unpaidCount,
      unpaidAmount,
      summaryMessage,
    };
  }

  /**
   * Lets the player settle accrued unpaid wages once they have sufficient balance.
   */
  public settleUnpaidWages(
    currentDay: number,
    formattedTime: string
  ): { ok: boolean; settledCount: number; settledAmount: number; message: string } {
    if (this.unpaidWageRecords.length === 0) {
      return { ok: true, settledCount: 0, settledAmount: 0, message: 'No unpaid wages remaining.' };
    }

    let settledCount = 0;
    let settledAmount = 0;
    const remaining: UnpaidWageRecord[] = [];

    for (const rec of this.unpaidWageRecords) {
      if (this.transactionManager.getMoney() >= rec.amount) {
        const res = this.expenseManager.recordExpense({
          name: `Back Wage (Day ${rec.day}) · ${rec.employeeName}`,
          category: 'staff_wages',
          amount: rec.amount,
          day: currentDay,
          formattedTime,
        });
        if (res.ok) {
          settledCount += 1;
          settledAmount = roundCurrency(settledAmount + rec.amount);
        } else {
          remaining.push(rec);
        }
      } else {
        remaining.push(rec);
      }
    }

    this.unpaidWageRecords = remaining;
    if (this.unpaidWageRecords.length === 0) {
      this.latestWarning = null;
    }
    this.saveToStorage();

    if (settledCount === 0) {
      return {
        ok: false,
        settledCount: 0,
        settledAmount: 0,
        message: 'Insufficient balance to settle unpaid wages.',
      };
    }

    return {
      ok: true,
      settledCount,
      settledAmount,
      message: `Settled $${settledAmount.toFixed(2)} in back wages (${settledCount} record${
        settledCount === 1 ? '' : 's'
      }).`,
    };
  }

  private recordUnpaid(
    emp: EmployeeRecord,
    day: number,
    amount: number,
    formattedTime: string,
    key: string
  ): void {
    this.paidEmployeeDays.add(key);
    this.unpaidWageRecords.push({
      id: `UNP-${String(this.nextUnpaidSeq++).padStart(4, '0')}`,
      employeeId: emp.id,
      employeeName: emp.name,
      day,
      amount,
      formattedTime,
    });
  }

  private saveToStorage(): void {
    try {
      const payload: PayrollSaveData = {
        version: 1,
        savedAt: Date.now(),
        paidEmployeeDays: Array.from(this.paidEmployeeDays).slice(-600),
        payrollHistory: this.payrollHistory,
        unpaidWageRecords: this.unpaidWageRecords,
        nextUnpaidSeq: this.nextUnpaidSeq,
      };
      window.localStorage.setItem(PAYROLL_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota restrictions safely
    }
  }

  private loadFromStorage(): void {
    try {
      const raw = window.localStorage.getItem(PAYROLL_STORAGE_KEY);
      if (!raw) return;

      const parsed = JSON.parse(raw) as Partial<PayrollSaveData>;
      if (!parsed || parsed.version !== 1) return;

      this.paidEmployeeDays.clear();
      if (Array.isArray(parsed.paidEmployeeDays)) {
        for (const k of parsed.paidEmployeeDays) {
          if (typeof k === 'string') this.paidEmployeeDays.add(k);
        }
      }

      this.payrollHistory = Array.isArray(parsed.payrollHistory)
        ? parsed.payrollHistory.filter(
            (h) =>
              h &&
              isValidNumber(h.day) &&
              isValidNumber(h.employeesPaid) &&
              isValidNumber(h.totalPaid)
          )
        : [];

      this.unpaidWageRecords = Array.isArray(parsed.unpaidWageRecords)
        ? parsed.unpaidWageRecords.filter(
            (r) =>
              r &&
              typeof r.id === 'string' &&
              typeof r.employeeId === 'string' &&
              typeof r.employeeName === 'string' &&
              isValidNumber(r.amount) &&
              r.amount > 0
          )
        : [];

      this.nextUnpaidSeq =
        isValidNumber(parsed.nextUnpaidSeq) && parsed.nextUnpaidSeq >= 1
          ? Math.floor(parsed.nextUnpaidSeq)
          : this.unpaidWageRecords.length + 1;

      if (this.unpaidWageRecords.length > 0) {
        this.latestWarning = `Unpaid wages balance: $${this.getUnpaidWagesTotal().toFixed(
          2
        )} (${this.unpaidWageRecords.length} record${this.unpaidWageRecords.length === 1 ? '' : 's'}).`;
      }
    } catch {
      this.paidEmployeeDays.clear();
      this.payrollHistory = [];
      this.unpaidWageRecords = [];
    }
  }
}
