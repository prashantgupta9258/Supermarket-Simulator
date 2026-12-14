import type {
  CustomerAppearance,
  LoyaltyCustomerRecord,
  LoyaltyStateSnapshot,
  LoyaltyTier,
} from '../types';

export const LOYALTY_STORAGE_KEY = 'supermarket_sim_loyalty_v1';
const LOYALTY_SCHEMA_VERSION = 1;
const MAX_LOYALTY_PROFILES = 60;

interface PersistedLoyaltyState {
  version: number;
  nextProfileSeq: number;
  customers: LoyaltyCustomerRecord[];
}

export interface LoyaltyPerks {
  extraBasketChance: number;
  discountRate: number;
  repBonus: number;
  tierLabel: LoyaltyTier;
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

export function computeLoyaltyTier(
  previousVisits: number,
  totalSpent: number
): { level: number; label: LoyaltyTier } {
  if (previousVisits >= 10 || totalSpent >= 200) {
    return { level: 4, label: 'VIP' };
  }
  if (previousVisits >= 6 || totalSpent >= 100) {
    return { level: 3, label: 'Gold' };
  }
  if (previousVisits >= 3 || totalSpent >= 40) {
    return { level: 2, label: 'Silver' };
  }
  return { level: 1, label: 'Regular' };
}

export function getLoyaltyPerksForLevel(loyaltyLevel: number): LoyaltyPerks {
  if (loyaltyLevel >= 4) {
    return { extraBasketChance: 0.28, discountRate: 0.06, repBonus: 0.4, tierLabel: 'VIP' };
  }
  if (loyaltyLevel >= 3) {
    return { extraBasketChance: 0.2, discountRate: 0.04, repBonus: 0.28, tierLabel: 'Gold' };
  }
  if (loyaltyLevel >= 2) {
    return { extraBasketChance: 0.14, discountRate: 0, repBonus: 0.18, tierLabel: 'Silver' };
  }
  if (loyaltyLevel >= 1) {
    return { extraBasketChance: 0.08, discountRate: 0, repBonus: 0.1, tierLabel: 'Regular' };
  }
  return { extraBasketChance: 0, discountRate: 0, repBonus: 0, tierLabel: 'Regular' };
}

const VALID_HAIR_STYLES = new Set(['short', 'bob', 'ponytail', 'curly', 'cap']);

function isValidAppearance(value: unknown): value is CustomerAppearance {
  if (!value || typeof value !== 'object') return false;
  const a = value as Partial<CustomerAppearance>;
  return (
    typeof a.name === 'string' &&
    a.name.trim().length > 0 &&
    typeof a.skinColor === 'string' &&
    typeof a.hairColor === 'string' &&
    typeof a.shirtColor === 'string' &&
    typeof a.pantsColor === 'string' &&
    typeof a.shoeColor === 'string' &&
    typeof a.heightScale === 'number' &&
    Number.isFinite(a.heightScale) &&
    typeof a.buildScale === 'number' &&
    Number.isFinite(a.buildScale) &&
    typeof a.hairStyle === 'string' &&
    VALID_HAIR_STYLES.has(a.hairStyle) &&
    typeof a.faceVariant === 'number' &&
    typeof a.usesTrolley === 'boolean'
  );
}

/**
 * Persistent Customer Loyalty system.
 * Customers are enrolled or upgraded strictly after genuine completed transactions
 * (never on cancelled checkouts), and returning regulars respawn with their saved appearance
 * and name while receiving honest, receipt-recorded loyalty discounts at Gold/VIP tiers.
 */
export class CustomerLoyaltyManager {
  private nextProfileSeq = 1;
  private customers = new Map<string, LoyaltyCustomerRecord>();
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

  /**
   * Records a genuine completed transaction for a customer.
   * Creates a new returning regular profile or upgrades an existing returning profile.
   */
  public recordCompletedVisit(params: {
    profileId: string | null;
    appearance: CustomerAppearance;
    amountSpent: number;
    day: number;
    rewardDiscountApplied: boolean;
  }): LoyaltyCustomerRecord | null {
    if (!Number.isFinite(params.amountSpent) || params.amountSpent <= 0) {
      return null;
    }

    let record: LoyaltyCustomerRecord | undefined;
    if (params.profileId) {
      record = this.customers.get(params.profileId);
    }

    if (!record) {
      const id = params.profileId ?? `LOY-${String(this.nextProfileSeq++).padStart(4, '0')}`;
      const visits = 1;
      const spent = roundCurrency(params.amountSpent);
      const tier = computeLoyaltyTier(visits, spent);
      record = {
        customerId: id,
        name: params.appearance.name,
        appearance: { ...params.appearance },
        previousVisits: visits,
        totalSpent: spent,
        lastVisitDay: Math.max(1, Math.floor(params.day)),
        loyaltyLevel: tier.level,
        tierLabel: tier.label,
        rewardsClaimed: params.rewardDiscountApplied ? 1 : 0,
      };
      this.customers.set(id, record);
      this.pruneExcessProfiles();
    } else {
      record.previousVisits += 1;
      record.totalSpent = roundCurrency(record.totalSpent + params.amountSpent);
      record.lastVisitDay = Math.max(record.lastVisitDay, Math.floor(params.day));
      if (params.rewardDiscountApplied) {
        record.rewardsClaimed += 1;
      }
      const tier = computeLoyaltyTier(record.previousVisits, record.totalSpent);
      record.loyaltyLevel = tier.level;
      record.tierLabel = tier.label;
    }

    this.saveToStorage();
    this.notify();
    return { ...record, appearance: { ...record.appearance } };
  }

  /**
   * Selects an eligible returning customer (not currently inside the store) to revisit.
   */
  public pickReturningCustomer(
    activeProfileIds: Set<string>,
    returningChance: number
  ): LoyaltyCustomerRecord | null {
    if (this.customers.size === 0) return null;
    const clampedChance = Math.max(0, Math.min(0.78, returningChance));
    if (Math.random() >= clampedChance) return null;

    const eligible: LoyaltyCustomerRecord[] = [];
    for (const rec of this.customers.values()) {
      if (!activeProfileIds.has(rec.customerId)) {
        eligible.push(rec);
      }
    }
    if (eligible.length === 0) return null;

    // Weight slightly toward higher loyalty levels so regulars feel familiar
    let totalWeight = 0;
    const weights = eligible.map((rec) => {
      const w = 1 + rec.loyaltyLevel * 0.45;
      totalWeight += w;
      return w;
    });

    let roll = Math.random() * totalWeight;
    for (let i = 0; i < eligible.length; i++) {
      roll -= weights[i];
      if (roll <= 0) {
        const chosen = eligible[i];
        return { ...chosen, appearance: { ...chosen.appearance } };
      }
    }

    const fallback = eligible[eligible.length - 1];
    return { ...fallback, appearance: { ...fallback.appearance } };
  }

  public getCustomerById(profileId: string): LoyaltyCustomerRecord | undefined {
    const rec = this.customers.get(profileId);
    return rec ? { ...rec, appearance: { ...rec.appearance } } : undefined;
  }

  public getSnapshot(): LoyaltyStateSnapshot {
    const list = Array.from(this.customers.values()).sort((a, b) => {
      if (b.loyaltyLevel !== a.loyaltyLevel) return b.loyaltyLevel - a.loyaltyLevel;
      if (b.previousVisits !== a.previousVisits) return b.previousVisits - a.previousVisits;
      return b.totalSpent - a.totalSpent;
    });

    let vipCount = 0;
    let goldCount = 0;
    let silverCount = 0;
    let totalLoyaltyVisits = 0;
    let totalLoyaltySpend = 0;

    for (const c of list) {
      if (c.loyaltyLevel >= 4) vipCount += 1;
      else if (c.loyaltyLevel === 3) goldCount += 1;
      else if (c.loyaltyLevel === 2) silverCount += 1;
      totalLoyaltyVisits += c.previousVisits;
      totalLoyaltySpend += c.totalSpent;
    }

    return {
      totalReturningCustomers: list.length,
      vipCount,
      goldCount,
      silverCount,
      totalLoyaltyVisits,
      totalLoyaltySpend: roundCurrency(totalLoyaltySpend),
      customers: list.map((c) => ({ ...c, appearance: { ...c.appearance } })),
    };
  }

  private pruneExcessProfiles(): void {
    if (this.customers.size <= MAX_LOYALTY_PROFILES) return;
    const sorted = Array.from(this.customers.values()).sort((a, b) => {
      if (b.loyaltyLevel !== a.loyaltyLevel) return b.loyaltyLevel - a.loyaltyLevel;
      if (b.previousVisits !== a.previousVisits) return b.previousVisits - a.previousVisits;
      return b.totalSpent - a.totalSpent;
    });
    const toKeep = sorted.slice(0, MAX_LOYALTY_PROFILES);
    this.customers.clear();
    for (const rec of toKeep) {
      this.customers.set(rec.customerId, rec);
    }
  }

  public saveToStorage(): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      const payload: PersistedLoyaltyState = {
        version: LOYALTY_SCHEMA_VERSION,
        nextProfileSeq: this.nextProfileSeq,
        customers: Array.from(this.customers.values()),
      };
      window.localStorage.setItem(LOYALTY_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota / privacy storage failures gracefully
    }
  }

  private loadFromStorage(): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      const raw = window.localStorage.getItem(LOYALTY_STORAGE_KEY);
      if (!raw) return;

      const parsed = JSON.parse(raw) as Partial<PersistedLoyaltyState>;
      if (!parsed || typeof parsed !== 'object') return;

      if (
        typeof parsed.nextProfileSeq === 'number' &&
        Number.isFinite(parsed.nextProfileSeq) &&
        parsed.nextProfileSeq >= 1
      ) {
        this.nextProfileSeq = Math.floor(parsed.nextProfileSeq);
      }

      if (Array.isArray(parsed.customers)) {
        for (const item of parsed.customers) {
          if (
            !item ||
            typeof item !== 'object' ||
            typeof item.customerId !== 'string' ||
            !item.customerId.trim() ||
            !isValidAppearance(item.appearance)
          ) {
            continue;
          }
          const visits = Math.max(1, Math.floor(Number(item.previousVisits) || 1));
          const spent = Math.max(0, roundCurrency(Number(item.totalSpent) || 0));
          const tier = computeLoyaltyTier(visits, spent);
          this.customers.set(item.customerId, {
            customerId: item.customerId,
            name: item.appearance.name,
            appearance: { ...item.appearance },
            previousVisits: visits,
            totalSpent: spent,
            lastVisitDay: Math.max(1, Math.floor(Number(item.lastVisitDay) || 1)),
            loyaltyLevel: tier.level,
            tierLabel: tier.label,
            rewardsClaimed: Math.max(0, Math.floor(Number(item.rewardsClaimed) || 0)),
          });
        }
        this.pruneExcessProfiles();
      }
    } catch {
      this.customers.clear();
      this.nextProfileSeq = 1;
    }
  }
}
