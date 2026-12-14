import type {
  DailyReportSnapshot,
  EconomySaveData,
  PaymentMethod,
  TransactionLineRecord,
  TransactionRecord,
} from '../types';

const ECONOMY_STORAGE_KEY = 'supermarket_sim_economy_v1';
const DEFAULT_STARTING_BALANCE = 1000;
const MAX_STORED_TRANSACTIONS = 150;

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

function isValidNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/**
 * Authoritative business economy & transaction history ledger.
 * Persists player balance, completed transactions, daily revenue, served customers,
 * and total products sold under a dedicated versioned LocalStorage key.
 * Designed to extend cleanly into Part 5 (supplier purchasing, expenses, profit).
 */
export class TransactionManager {
  private day = 1;
  private startingBalance = DEFAULT_STARTING_BALANCE;
  private dayStartingBalances: Record<number, number> = { 1: DEFAULT_STARTING_BALANCE };
  private currentMoney = DEFAULT_STARTING_BALANCE;
  private dailyRevenue = 0;
  private customersServed = 0;
  private totalProductsSold = 0;
  private allTimeTransactionCount = 0;
  private allTimeRevenue = 0;
  private allTimeCogs = 0;
  private nextTransactionSeq = 1;
  private transactions: TransactionRecord[] = [];
  private processedIds = new Set<string>();
  private listeners = new Set<() => void>();

  constructor() {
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

  public getMoney(): number {
    return this.currentMoney;
  }

  public getDay(): number {
    return this.day;
  }

  public getDailyRevenue(targetDay = this.day): number {
    return roundCurrency(
      this.transactions
        .filter((t) => t.day === targetDay)
        .reduce((sum, t) => sum + t.finalAmount, 0)
    );
  }

  public getCustomersServed(): number {
    return this.customersServed;
  }

  public getDayCustomersServed(targetDay = this.day): number {
    return this.transactions.filter((t) => t.day === targetDay).length;
  }

  public getTotalProductsSold(): number {
    return this.totalProductsSold;
  }

  public getLifetimeTransactionCount(): number {
    return this.allTimeTransactionCount;
  }

  public getLifetimeRevenue(): number {
    return this.allTimeRevenue;
  }

  public getLifetimeCogs(): number {
    return this.allTimeCogs;
  }

  public getAllTransactions(): TransactionRecord[] {
    return this.transactions.map((t) => ({
      ...t,
      items: t.items.map((i) => ({ ...i })),
    }));
  }

  public setDay(day: number): void {
    const cleanDay = Math.max(1, Math.floor(day));
    if (cleanDay !== this.day) {
      this.day = cleanDay;
      if (this.dayStartingBalances[cleanDay] === undefined) {
        this.dayStartingBalances[cleanDay] = this.currentMoney;
      }
      this.startingBalance = this.dayStartingBalances[cleanDay];
      this.dailyRevenue = this.getDailyRevenue(cleanDay);
      this.saveToStorage();
      this.notify();
    }
  }

  public reserveTransactionId(): string {
    const seq = this.nextTransactionSeq;
    this.nextTransactionSeq += 1;
    this.saveToStorage();
    return `TXN-${String(seq).padStart(4, '0')}`;
  }

  public hasTransaction(transactionId: string): boolean {
    return this.processedIds.has(transactionId);
  }

  /**
   * Records a confirmed checkout sale and credits player balance exactly once.
   */
  public recordCompletedTransaction(params: {
    id: string;
    day: number;
    formattedTime: string;
    customerName: string;
    paymentMethod: PaymentMethod;
    items: TransactionLineRecord[];
    subtotal: number;
    discount: number;
    finalAmount: number;
  }): TransactionRecord | null {
    if (!params.id || this.processedIds.has(params.id)) {
      return null;
    }

    const finalAmount = roundCurrency(Math.max(0, params.finalAmount));
    if (finalAmount <= 0) return null;

    const itemCount = params.items.reduce((sum, i) => sum + i.quantity, 0);
    const totalCost = roundCurrency(
      params.items.reduce((sum, i) => sum + i.unitCost * i.quantity, 0)
    );

    const record: TransactionRecord = {
      id: params.id,
      day: params.day,
      timestamp: Date.now(),
      formattedTime: params.formattedTime,
      customerName: params.customerName,
      paymentMethod: params.paymentMethod,
      items: params.items.map((i) => ({ ...i })),
      itemCount,
      subtotal: roundCurrency(params.subtotal),
      discount: roundCurrency(params.discount),
      finalAmount,
      totalCost,
    };

    this.processedIds.add(record.id);
    this.transactions.unshift(record);
    if (this.transactions.length > MAX_STORED_TRANSACTIONS) {
      this.transactions.length = MAX_STORED_TRANSACTIONS;
    }

    this.currentMoney = roundCurrency(this.currentMoney + finalAmount);
    this.dailyRevenue = this.getDailyRevenue(this.day);
    this.customersServed += 1;
    this.totalProductsSold += itemCount;
    this.allTimeTransactionCount += 1;
    this.allTimeRevenue = roundCurrency(this.allTimeRevenue + finalAmount);
    this.allTimeCogs = roundCurrency(this.allTimeCogs + totalCost);

    this.saveToStorage();
    this.notify();
    return record;
  }

  /**
   * Atomically deducts money for supplier purchases or operating expenses.
   * Never permits negative balances.
   */
  public spendMoney(amount: number): boolean {
    const clean = roundCurrency(amount);
    if (!Number.isFinite(clean) || clean <= 0 || this.currentMoney < clean) return false;
    this.currentMoney = roundCurrency(this.currentMoney - clean);
    this.saveToStorage();
    this.notify();
    return true;
  }

  /**
   * Rollback safety helper if a downstream atomic delivery step fails after deduction.
   */
  public refundMoney(amount: number): void {
    const clean = roundCurrency(amount);
    if (!Number.isFinite(clean) || clean <= 0) return;
    this.currentMoney = roundCurrency(this.currentMoney + clean);
    this.saveToStorage();
    this.notify();
  }

  /**
   * Produces a strictly day-scoped daily report while preserving all-time totals & full history.
   */
  public getDailyReport(targetDay = this.day, dayOperatingExpenses = 0): DailyReportSnapshot {
    const dayTx = this.transactions.filter((t) => t.day === targetDay);
    const dayRevenue = roundCurrency(dayTx.reduce((sum, t) => sum + t.finalAmount, 0));
    const dayCogs = roundCurrency(dayTx.reduce((sum, t) => sum + t.totalCost, 0));
    const dayGrossProfit = roundCurrency(dayRevenue - dayCogs);
    const cleanExpenses = roundCurrency(Math.max(0, dayOperatingExpenses));
    const dayNetProfit = roundCurrency(dayGrossProfit - cleanExpenses);
    const dayProductsSold = dayTx.reduce((sum, t) => sum + t.itemCount, 0);

    const historyRevenue = roundCurrency(
      this.transactions.reduce((sum, t) => sum + t.finalAmount, 0)
    );
    const allTimeRevenue = Math.max(this.allTimeRevenue, historyRevenue);
    const allTimeTxCount = Math.max(this.allTimeTransactionCount, this.transactions.length);

    const startBal =
      this.dayStartingBalances[targetDay] !== undefined
        ? this.dayStartingBalances[targetDay]
        : this.startingBalance;

    return {
      day: targetDay,
      startingBalance: startBal,
      dailyRevenue: dayRevenue,
      dailyCogs: dayCogs,
      dailyGrossProfit: dayGrossProfit,
      dailyExpenses: cleanExpenses,
      dailyNetProfit: dayNetProfit,
      totalTransactions: dayTx.length,
      customersServed: dayTx.length,
      productsSold: dayProductsSold,
      allTimeTransactions: allTimeTxCount,
      allTimeCustomersServed: Math.max(this.customersServed, allTimeTxCount),
      allTimeProductsSold: this.totalProductsSold,
      allTimeRevenue,
      currentBalance: this.currentMoney,
      transactions: dayTx.map((t) => ({
        ...t,
        items: t.items.map((i) => ({ ...i })),
      })),
      allTransactions: this.getAllTransactions(),
    };
  }

  public resetEconomy(): void {
    this.day = 1;
    this.startingBalance = DEFAULT_STARTING_BALANCE;
    this.dayStartingBalances = { 1: DEFAULT_STARTING_BALANCE };
    this.currentMoney = DEFAULT_STARTING_BALANCE;
    this.dailyRevenue = 0;
    this.customersServed = 0;
    this.totalProductsSold = 0;
    this.allTimeTransactionCount = 0;
    this.allTimeRevenue = 0;
    this.allTimeCogs = 0;
    this.nextTransactionSeq = 1;
    this.transactions = [];
    this.processedIds.clear();
    this.saveToStorage();
    this.notify();
  }

  private saveToStorage(): void {
    try {
      const payload: EconomySaveData = {
        version: 1,
        savedAt: Date.now(),
        day: this.day,
        startingBalance: this.startingBalance,
        dayStartingBalances: { ...this.dayStartingBalances },
        currentMoney: this.currentMoney,
        dailyRevenue: this.getDailyRevenue(this.day),
        customersServed: this.customersServed,
        totalProductsSold: this.totalProductsSold,
        allTimeTransactionCount: this.allTimeTransactionCount,
        allTimeRevenue: this.allTimeRevenue,
        allTimeCogs: this.allTimeCogs,
        nextTransactionSeq: this.nextTransactionSeq,
        transactions: this.transactions,
      };
      window.localStorage.setItem(ECONOMY_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota or sandbox iframe restrictions safely
    }
  }

  private loadFromStorage(): void {
    try {
      const raw = window.localStorage.getItem(ECONOMY_STORAGE_KEY);
      if (!raw) return;

      const parsed = JSON.parse(raw) as Partial<EconomySaveData>;
      if (!parsed || parsed.version !== 1) return;

      this.day = isValidNumber(parsed.day) && parsed.day >= 1 ? Math.floor(parsed.day) : 1;
      this.startingBalance =
        isValidNumber(parsed.startingBalance) && parsed.startingBalance >= 0
          ? roundCurrency(parsed.startingBalance)
          : DEFAULT_STARTING_BALANCE;

      this.dayStartingBalances = { [this.day]: this.startingBalance };
      if (parsed.dayStartingBalances && typeof parsed.dayStartingBalances === 'object') {
        for (const [k, v] of Object.entries(parsed.dayStartingBalances)) {
          const dNum = Number(k);
          if (Number.isInteger(dNum) && dNum >= 1 && isValidNumber(v) && v >= 0) {
            this.dayStartingBalances[dNum] = roundCurrency(v);
          }
        }
      }

      this.currentMoney =
        isValidNumber(parsed.currentMoney) && parsed.currentMoney >= 0
          ? roundCurrency(parsed.currentMoney)
          : DEFAULT_STARTING_BALANCE;
      this.customersServed =
        isValidNumber(parsed.customersServed) && parsed.customersServed >= 0
          ? Math.floor(parsed.customersServed)
          : 0;
      this.totalProductsSold =
        isValidNumber(parsed.totalProductsSold) && parsed.totalProductsSold >= 0
          ? Math.floor(parsed.totalProductsSold)
          : 0;
      this.nextTransactionSeq =
        isValidNumber(parsed.nextTransactionSeq) && parsed.nextTransactionSeq >= 1
          ? Math.floor(parsed.nextTransactionSeq)
          : 1;

      this.transactions = [];
      this.processedIds.clear();

      if (Array.isArray(parsed.transactions)) {
        for (const item of parsed.transactions) {
          if (
            item &&
            typeof item.id === 'string' &&
            typeof item.customerName === 'string' &&
            (item.paymentMethod === 'cash' || item.paymentMethod === 'card') &&
            isValidNumber(item.finalAmount) &&
            Array.isArray(item.items)
          ) {
            if (!this.processedIds.has(item.id)) {
              this.processedIds.add(item.id);
              this.transactions.push({
                id: item.id,
                day: isValidNumber(item.day) ? item.day : this.day,
                timestamp: isValidNumber(item.timestamp) ? item.timestamp : Date.now(),
                formattedTime:
                  typeof item.formattedTime === 'string' ? item.formattedTime : '08:00 AM',
                customerName: item.customerName,
                paymentMethod: item.paymentMethod,
                items: item.items.filter(
                  (li) =>
                    li &&
                    typeof li.productId === 'string' &&
                    typeof li.productName === 'string' &&
                    isValidNumber(li.quantity) &&
                    isValidNumber(li.unitPrice)
                ),
                itemCount: isValidNumber(item.itemCount) ? Math.floor(item.itemCount) : 0,
                subtotal: isValidNumber(item.subtotal) ? roundCurrency(item.subtotal) : item.finalAmount,
                discount: isValidNumber(item.discount) ? roundCurrency(item.discount) : 0,
                finalAmount: roundCurrency(item.finalAmount),
                totalCost: isValidNumber(item.totalCost) ? roundCurrency(item.totalCost) : 0,
              });
            }
          }
        }
      }

      this.dailyRevenue = this.getDailyRevenue(this.day);

      // Migrate permanent cumulative counters safely from existing saves without double-counting
      const historyRev = roundCurrency(
        this.transactions.reduce((sum, t) => sum + t.finalAmount, 0)
      );
      const historyCogs = roundCurrency(
        this.transactions.reduce((sum, t) => sum + t.totalCost, 0)
      );
      this.allTimeTransactionCount =
        isValidNumber(parsed.allTimeTransactionCount) && parsed.allTimeTransactionCount >= 0
          ? Math.max(Math.floor(parsed.allTimeTransactionCount), this.transactions.length)
          : Math.max(this.customersServed, this.transactions.length);
      this.allTimeRevenue =
        isValidNumber(parsed.allTimeRevenue) && parsed.allTimeRevenue >= 0
          ? Math.max(roundCurrency(parsed.allTimeRevenue), historyRev)
          : historyRev;
      this.allTimeCogs =
        isValidNumber(parsed.allTimeCogs) && parsed.allTimeCogs >= 0
          ? Math.max(roundCurrency(parsed.allTimeCogs), historyCogs)
          : historyCogs;

      if (this.nextTransactionSeq <= Math.max(this.transactions.length, this.allTimeTransactionCount)) {
        this.nextTransactionSeq = Math.max(this.transactions.length, this.allTimeTransactionCount) + 1;
      }
    } catch {
      this.resetEconomy();
    }
  }
}
