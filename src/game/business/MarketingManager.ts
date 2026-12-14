import type { ExpenseManager } from './ExpenseManager';
import type { TransactionManager } from '../checkout/TransactionManager';
import type {
  ActiveMarketingCampaign,
  CompletedMarketingCampaign,
  MarketingCampaignDefinition,
  MarketingCampaignId,
  MarketingEffectModifiers,
  MarketingStateSnapshot,
} from '../types';

export const MARKETING_STORAGE_KEY = 'supermarket_sim_marketing_v1';
const MARKETING_SCHEMA_VERSION = 1;
const MAX_COMPLETED_HISTORY = 60;

export const MARKETING_CAMPAIGNS: MarketingCampaignDefinition[] = [
  {
    id: 'local_newspaper',
    name: 'Local Newspaper Ad',
    description: 'Print a weekend grocery circular in the neighborhood gazette to draw steady foot traffic.',
    effectSummary: '+22% Customer Arrivals · +1 Max Shopper · 180 game mins',
    cost: 45,
    durationGameMinutes: 180,
    requiredStoreLevel: 1,
    arrivalRateBonus: 0.22,
    extraCustomerCap: 1,
    extraBasketChanceBonus: 0.05,
    satisfactionRepBonus: 0.04,
    returningCustomerChanceBonus: 0.05,
    promoDiscountRate: 0,
  },
  {
    id: 'social_media',
    name: 'Social Media Promo',
    description: 'Targeted local reels & neighborhood stories highlighting fresh shelves and fast checkout.',
    effectSummary: '+34% Customer Arrivals · +2 Max Shoppers · +12% Basket Size',
    cost: 95,
    durationGameMinutes: 240,
    requiredStoreLevel: 2,
    arrivalRateBonus: 0.34,
    extraCustomerCap: 2,
    extraBasketChanceBonus: 0.12,
    satisfactionRepBonus: 0.08,
    returningCustomerChanceBonus: 0.1,
    promoDiscountRate: 0,
  },
  {
    id: 'discount_weekend',
    name: 'Discount Weekend',
    description: 'Storewide 5% promo event transparently applied on checkout receipts to attract larger baskets.',
    effectSummary: '+42% Arrivals · +20% Basket Size · 5% Receipt Discount',
    cost: 120,
    durationGameMinutes: 240,
    requiredStoreLevel: 2,
    arrivalRateBonus: 0.42,
    extraCustomerCap: 2,
    extraBasketChanceBonus: 0.2,
    satisfactionRepBonus: 0.15,
    returningCustomerChanceBonus: 0.14,
    promoDiscountRate: 0.05,
  },
  {
    id: 'loyalty_rewards',
    name: 'Loyalty Rewards Drive',
    description: 'Invite returning regulars back with double appreciation and stronger neighborhood buzz.',
    effectSummary: '+30% Returning Regulars · +18% Satisfaction Rep · +15% Basket',
    cost: 150,
    durationGameMinutes: 300,
    requiredStoreLevel: 3,
    arrivalRateBonus: 0.24,
    extraCustomerCap: 1,
    extraBasketChanceBonus: 0.15,
    satisfactionRepBonus: 0.18,
    returningCustomerChanceBonus: 0.3,
    promoDiscountRate: 0,
  },
  {
    id: 'grand_opening',
    name: 'Grand Feature Event',
    description: 'Full-scale neighborhood showcase with banners, tastings, and maximum shopper turnout.',
    effectSummary: '+55% Arrivals · +3 Max Shoppers · +24% Basket · +20% Rep',
    cost: 240,
    durationGameMinutes: 360,
    requiredStoreLevel: 4,
    arrivalRateBonus: 0.55,
    extraCustomerCap: 3,
    extraBasketChanceBonus: 0.24,
    satisfactionRepBonus: 0.2,
    returningCustomerChanceBonus: 0.22,
    promoDiscountRate: 0,
  },
];

interface PersistedMarketingState {
  version: number;
  nextSeq: number;
  totalMarketingSpend: number;
  activeCampaigns: ActiveMarketingCampaign[];
  completedCampaigns: CompletedMarketingCampaign[];
  runCounts: Partial<Record<MarketingCampaignId, number>>;
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

function isValidCampaignId(value: unknown): value is MarketingCampaignId {
  return MARKETING_CAMPAIGNS.some((c) => c.id === value);
}

/**
 * Manages supermarket marketing campaigns: real cost deduction through ExpenseManager,
 * game-time duration progression, expiration, duplicate-activation guards, real customer-traffic
 * & basket modifiers, and LocalStorage persistence.
 */
export class MarketingManager {
  private nextSeq = 1;
  private totalMarketingSpend = 0;
  private activeCampaigns: ActiveMarketingCampaign[] = [];
  private completedCampaigns: CompletedMarketingCampaign[] = [];
  private runCounts = new Map<MarketingCampaignId, number>();
  private listeners = new Set<() => void>();

  constructor() {
    this.loadFromStorage();
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  public getCampaignDefinition(id: MarketingCampaignId): MarketingCampaignDefinition | undefined {
    return MARKETING_CAMPAIGNS.find((c) => c.id === id);
  }

  public isCampaignActive(id: MarketingCampaignId): boolean {
    return this.activeCampaigns.some((c) => c.campaignId === id);
  }

  public getActiveCampaigns(): ActiveMarketingCampaign[] {
    return this.activeCampaigns.map((c) => ({ ...c }));
  }

  public startCampaign(params: {
    campaignId: MarketingCampaignId;
    storeLevel: number;
    day: number;
    formattedTime: string;
    expenseManager: ExpenseManager;
    transactionManager: TransactionManager;
  }): { ok: boolean; error?: string; campaign?: ActiveMarketingCampaign } {
    const def = this.getCampaignDefinition(params.campaignId);
    if (!def) {
      return { ok: false, error: 'Unknown marketing campaign.' };
    }

    if (params.storeLevel < def.requiredStoreLevel) {
      return {
        ok: false,
        error: `Requires Store Level ${def.requiredStoreLevel} (currently Level ${params.storeLevel}).`,
      };
    }

    if (this.isCampaignActive(def.id)) {
      return {
        ok: false,
        error: `${def.name} is already active! Wait for it to finish before launching again.`,
      };
    }

    const balance = params.transactionManager.getMoney();
    if (balance + 0.001 < def.cost) {
      return {
        ok: false,
        error: `Insufficient funds! Need $${def.cost.toFixed(2)} (balance: $${balance.toFixed(2)}).`,
      };
    }

    // Deduct real money cleanly through ExpenseManager (which uses TransactionManager.spendMoney)
    const expResult = params.expenseManager.recordExpense({
      name: `Marketing: ${def.name}`,
      category: 'marketing',
      amount: def.cost,
      day: params.day,
      formattedTime: params.formattedTime,
    });

    if (!expResult.ok) {
      return {
        ok: false,
        error: expResult.message || 'Failed to pay for marketing campaign.',
      };
    }

    const instance: ActiveMarketingCampaign = {
      instanceId: `MKT-${String(this.nextSeq++).padStart(4, '0')}`,
      campaignId: def.id,
      campaignName: def.name,
      cost: def.cost,
      startedDay: params.day,
      startedTime: params.formattedTime,
      durationGameMinutes: def.durationGameMinutes,
      elapsedGameMinutes: 0,
      remainingGameMinutes: def.durationGameMinutes,
      progressPct: 0,
      customersArrivedDuring: 0,
      transactionsDuring: 0,
    };

    this.activeCampaigns.unshift(instance);
    this.totalMarketingSpend = roundCurrency(this.totalMarketingSpend + def.cost);
    this.runCounts.set(def.id, (this.runCounts.get(def.id) ?? 0) + 1);

    this.saveToStorage();
    this.notify();
    return { ok: true, campaign: { ...instance } };
  }

  /**
   * Advances active campaigns by elapsed in-game minutes and expires completed ones cleanly.
   * Returns any campaigns that finished during this tick (for subtle player toast notifications).
   */
  public update(
    gameMinutesDelta: number,
    currentDay: number,
    formattedTime: string
  ): CompletedMarketingCampaign[] {
    if (gameMinutesDelta <= 0 || this.activeCampaigns.length === 0) {
      return [];
    }

    const finishedNow: CompletedMarketingCampaign[] = [];
    const stillActive: ActiveMarketingCampaign[] = [];

    for (const active of this.activeCampaigns) {
      const nextElapsed = Math.min(
        active.durationGameMinutes,
        active.elapsedGameMinutes + gameMinutesDelta
      );
      const remaining = Math.max(0, active.durationGameMinutes - nextElapsed);
      const pct =
        active.durationGameMinutes > 0
          ? Math.min(100, Math.round((nextElapsed / active.durationGameMinutes) * 100))
          : 100;

      if (remaining <= 0.001) {
        const done: CompletedMarketingCampaign = {
          instanceId: active.instanceId,
          campaignId: active.campaignId,
          campaignName: active.campaignName,
          cost: active.cost,
          startedDay: active.startedDay,
          completedDay: currentDay,
          completedTime: formattedTime,
          durationGameMinutes: active.durationGameMinutes,
          customersArrivedDuring: active.customersArrivedDuring,
          transactionsDuring: active.transactionsDuring,
        };
        finishedNow.push(done);
        this.completedCampaigns.unshift(done);
      } else {
        active.elapsedGameMinutes = Math.round(nextElapsed * 100) / 100;
        active.remainingGameMinutes = Math.round(remaining * 100) / 100;
        active.progressPct = pct;
        stillActive.push(active);
      }
    }

    this.activeCampaigns = stillActive;
    if (this.completedCampaigns.length > MAX_COMPLETED_HISTORY) {
      this.completedCampaigns = this.completedCampaigns.slice(0, MAX_COMPLETED_HISTORY);
    }

    if (finishedNow.length > 0) {
      this.saveToStorage();
      this.notify();
    }

    return finishedNow;
  }

  /**
   * Tracks real customer arrivals while campaigns are running (no fabricated metrics).
   */
  public recordCustomerArrived(): void {
    if (this.activeCampaigns.length === 0) return;
    for (const active of this.activeCampaigns) {
      active.customersArrivedDuring += 1;
    }
    this.saveToStorage();
  }

  /**
   * Tracks real completed checkout transactions occurring while campaigns are running.
   */
  public recordTransactionDuringCampaign(): void {
    if (this.activeCampaigns.length === 0) return;
    for (const active of this.activeCampaigns) {
      active.transactionsDuring += 1;
    }
    this.saveToStorage();
  }

  public getEffectModifiers(): MarketingEffectModifiers {
    let arrivalRateBonus = 0;
    let extraCustomerCap = 0;
    let extraBasketChanceBonus = 0;
    let positiveRepMultiplierBonus = 0;
    let returningCustomerChanceBonus = 0;
    let promoDiscountRate = 0;

    for (const active of this.activeCampaigns) {
      const def = this.getCampaignDefinition(active.campaignId);
      if (!def) continue;
      arrivalRateBonus += def.arrivalRateBonus;
      extraCustomerCap += def.extraCustomerCap;
      extraBasketChanceBonus += def.extraBasketChanceBonus;
      positiveRepMultiplierBonus += def.satisfactionRepBonus;
      returningCustomerChanceBonus += def.returningCustomerChanceBonus;
      promoDiscountRate = Math.max(promoDiscountRate, def.promoDiscountRate);
    }

    return {
      arrivalRateMultiplier: Math.min(2.0, 1 + arrivalRateBonus),
      extraCustomerCap: Math.min(4, extraCustomerCap),
      extraBasketChanceBonus: Math.min(0.35, extraBasketChanceBonus),
      positiveRepMultiplierBonus: Math.min(0.45, positiveRepMultiplierBonus),
      returningCustomerChanceBonus: Math.min(0.45, returningCustomerChanceBonus),
      promoDiscountRate: Math.min(0.08, promoDiscountRate),
      activeCampaignCount: this.activeCampaigns.length,
    };
  }

  public getSnapshot(storeLevel: number, currentMoney: number): MarketingStateSnapshot {
    const campaigns = MARKETING_CAMPAIGNS.map((def) => {
      const activeInstance =
        this.activeCampaigns.find((a) => a.campaignId === def.id) ?? null;
      const isLocked = storeLevel < def.requiredStoreLevel;
      const status: 'available' | 'active' | 'locked' = activeInstance
        ? 'active'
        : isLocked
          ? 'locked'
          : 'available';
      return {
        ...def,
        status,
        canAfford: currentMoney + 0.001 >= def.cost,
        activeInstance: activeInstance ? { ...activeInstance } : null,
        timesRun: this.runCounts.get(def.id) ?? 0,
      };
    });

    return {
      campaigns,
      activeCampaigns: this.activeCampaigns.map((c) => ({ ...c })),
      completedCampaigns: this.completedCampaigns.slice(0, 30).map((c) => ({ ...c })),
      totalMarketingSpend: this.totalMarketingSpend,
    };
  }

  public saveToStorage(): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      const runCountsObj: Partial<Record<MarketingCampaignId, number>> = {};
      for (const [id, count] of this.runCounts.entries()) {
        runCountsObj[id] = count;
      }
      const payload: PersistedMarketingState = {
        version: MARKETING_SCHEMA_VERSION,
        nextSeq: this.nextSeq,
        totalMarketingSpend: this.totalMarketingSpend,
        activeCampaigns: this.activeCampaigns,
        completedCampaigns: this.completedCampaigns.slice(0, MAX_COMPLETED_HISTORY),
        runCounts: runCountsObj,
      };
      window.localStorage.setItem(MARKETING_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota / privacy storage failures gracefully
    }
  }

  private loadFromStorage(): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      const raw = window.localStorage.getItem(MARKETING_STORAGE_KEY);
      if (!raw) return;

      const parsed = JSON.parse(raw) as Partial<PersistedMarketingState>;
      if (!parsed || typeof parsed !== 'object') return;

      if (typeof parsed.nextSeq === 'number' && Number.isFinite(parsed.nextSeq) && parsed.nextSeq >= 1) {
        this.nextSeq = Math.floor(parsed.nextSeq);
      }
      if (
        typeof parsed.totalMarketingSpend === 'number' &&
        Number.isFinite(parsed.totalMarketingSpend) &&
        parsed.totalMarketingSpend >= 0
      ) {
        this.totalMarketingSpend = roundCurrency(parsed.totalMarketingSpend);
      }

      if (Array.isArray(parsed.activeCampaigns)) {
        const seenIds = new Set<MarketingCampaignId>();
        this.activeCampaigns = parsed.activeCampaigns
          .filter((c): c is ActiveMarketingCampaign => {
            if (!c || typeof c !== 'object' || !isValidCampaignId(c.campaignId)) return false;
            if (seenIds.has(c.campaignId)) return false;
            seenIds.add(c.campaignId);
            return typeof c.durationGameMinutes === 'number' && c.durationGameMinutes > 0;
          })
          .map((c) => {
            const elapsed = Math.max(
              0,
              Math.min(c.durationGameMinutes, Number(c.elapsedGameMinutes) || 0)
            );
            const remaining = Math.max(0, c.durationGameMinutes - elapsed);
            return {
              instanceId: typeof c.instanceId === 'string' ? c.instanceId : `MKT-R${this.nextSeq++}`,
              campaignId: c.campaignId,
              campaignName:
                typeof c.campaignName === 'string'
                  ? c.campaignName
                  : this.getCampaignDefinition(c.campaignId)?.name ?? 'Campaign',
              cost: typeof c.cost === 'number' && Number.isFinite(c.cost) ? roundCurrency(c.cost) : 0,
              startedDay: typeof c.startedDay === 'number' && c.startedDay >= 1 ? Math.floor(c.startedDay) : 1,
              startedTime: typeof c.startedTime === 'string' ? c.startedTime : '08:00',
              durationGameMinutes: c.durationGameMinutes,
              elapsedGameMinutes: Math.round(elapsed * 100) / 100,
              remainingGameMinutes: Math.round(remaining * 100) / 100,
              progressPct: Math.min(100, Math.round((elapsed / c.durationGameMinutes) * 100)),
              customersArrivedDuring: Math.max(0, Math.floor(Number(c.customersArrivedDuring) || 0)),
              transactionsDuring: Math.max(0, Math.floor(Number(c.transactionsDuring) || 0)),
            };
          })
          .filter((c) => c.remainingGameMinutes > 0.001);
      }

      if (Array.isArray(parsed.completedCampaigns)) {
        this.completedCampaigns = parsed.completedCampaigns
          .filter((c): c is CompletedMarketingCampaign => {
            return (
              Boolean(c) &&
              typeof c === 'object' &&
              typeof c.instanceId === 'string' &&
              isValidCampaignId(c.campaignId)
            );
          })
          .slice(0, MAX_COMPLETED_HISTORY);
      }

      if (parsed.runCounts && typeof parsed.runCounts === 'object') {
        for (const [id, count] of Object.entries(parsed.runCounts)) {
          if (isValidCampaignId(id) && typeof count === 'number' && Number.isFinite(count) && count >= 0) {
            this.runCounts.set(id, Math.floor(count));
          }
        }
      }
    } catch {
      // Corrupted storage safely ignored -> clean initial state
      this.activeCampaigns = [];
      this.completedCampaigns = [];
      this.totalMarketingSpend = 0;
      this.runCounts.clear();
    }
  }
}
