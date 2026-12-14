import type { ExpenseManager } from '../business/ExpenseManager';
import type { TransactionManager } from '../checkout/TransactionManager';
import type {
  ExpansionEffectModifiers,
  ExpansionPurchaseRecord,
  ExpansionStateSnapshot,
  ExpansionZoneDefinition,
  ExpansionZoneId,
  ExpansionZoneSnapshot,
} from '../types';

export const EXPANSIONS_STORAGE_KEY = 'supermarket_sim_expansions_v1';
const EXPANSIONS_SCHEMA_VERSION = 1;
const MAX_EXPANSION_HISTORY = 25;

export const EXPANSION_ZONES: ExpansionZoneDefinition[] = [
  {
    id: 'warehouse_annex',
    name: 'Warehouse East Annex',
    zoneLabel: 'Backroom Storage · East Wall',
    description:
      'Install a heavy-duty 4th industrial pallet rack along the East storage wall for 6 additional live warehouse crate slots.',
    effectSummary: '+6 Interactive Warehouse Box Slots · Full Stocker & Delivery Support',
    cost: 280,
    requiredStoreLevel: 2,
    isLockedFuture: false,
  },
  {
    id: 'express_shelf_island',
    name: 'Front Feature Display Island',
    zoneLabel: 'Retail Lobby · East-South Floor',
    description:
      'Add a double-sided colorful promo display island in the front retail lobby with 6 live all-category shelf slots.',
    effectSummary: '+6 All-Category Retail Shelf Slots · Shopper & Stocker Navigable',
    cost: 420,
    requiredStoreLevel: 3,
    isLockedFuture: false,
  },
  {
    id: 'customer_waiting_lounge',
    name: 'Checkout Comfort Lounge',
    zoneLabel: 'Front Window Bay · South-West',
    description:
      'Build cushioned waiting benches, a magazine promo kiosk, and brass comfort rail near the checkout bay.',
    effectSummary: '+18s Queue Wait Grace · +10% Positive Reputation Gain',
    cost: 340,
    requiredStoreLevel: 3,
    isLockedFuture: false,
  },
  {
    id: 'store_decor_gallery',
    name: 'Storefront Feature Showcase',
    zoneLabel: 'Entrance Facade & Overhead Arches',
    description:
      'Install illuminated storefront window pedestals and decorative overhead arches to draw neighborhood attention.',
    effectSummary: '+2 Max Active Shoppers · +12% Positive Reputation Gain',
    cost: 560,
    requiredStoreLevel: 4,
    isLockedFuture: false,
  },
  {
    id: 'checkout_lane_2',
    name: 'Checkout Lane 02',
    zoneLabel: 'Front Register Bay · Future Phase',
    description:
      'Second parallel checkout register lane with dual-queue routing and multi-cashier assignment.',
    effectSummary: 'Planned Multi-Lane Expansion (Preserves Single-Lane Checkout Integrity)',
    cost: 950,
    requiredStoreLevel: 6,
    isLockedFuture: true,
    futureNote:
      'Locked as a future expansion so Checkout Lane 01, manual scanning, and AI cashier queues remain 100% reliable.',
  },
];

interface PersistedExpansionState {
  version: number;
  nextSeq: number;
  unlockedZones: ExpansionZoneId[];
  totalExpansionSpend: number;
  history: ExpansionPurchaseRecord[];
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

function isValidZoneId(value: unknown): value is ExpansionZoneId {
  return EXPANSION_ZONES.some((z) => z.id === value);
}

/**
 * Manages unlockable Store Expansion Zones:
 * validates Store Level, prevents duplicate purchases and future-locked purchases,
 * deducts real money via ExpenseManager ('store_expansion'), and persists cleanly.
 */
export class ExpansionManager {
  private nextSeq = 1;
  private unlockedZones = new Set<ExpansionZoneId>();
  private totalExpansionSpend = 0;
  private history: ExpansionPurchaseRecord[] = [];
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

  public getDefinition(zoneId: ExpansionZoneId): ExpansionZoneDefinition | undefined {
    return EXPANSION_ZONES.find((z) => z.id === zoneId);
  }

  public isUnlocked(zoneId: ExpansionZoneId): boolean {
    return this.unlockedZones.has(zoneId);
  }

  public purchaseExpansion(params: {
    zoneId: ExpansionZoneId;
    storeLevel: number;
    day: number;
    formattedTime: string;
    expenseManager: ExpenseManager;
    transactionManager: TransactionManager;
  }): { ok: boolean; error?: string; record?: ExpansionPurchaseRecord } {
    const def = this.getDefinition(params.zoneId);
    if (!def) {
      return { ok: false, error: 'Unknown store expansion zone.' };
    }

    if (def.isLockedFuture) {
      return {
        ok: false,
        error: `${def.name} is reserved as a future expansion and cannot be purchased yet.`,
      };
    }

    if (this.unlockedZones.has(def.id)) {
      return { ok: false, error: `${def.name} is already unlocked!` };
    }

    if (params.storeLevel < def.requiredStoreLevel) {
      return {
        ok: false,
        error: `Requires Store Level ${def.requiredStoreLevel} (currently Level ${params.storeLevel}).`,
      };
    }

    const balance = params.transactionManager.getMoney();
    if (balance + 0.001 < def.cost) {
      return {
        ok: false,
        error: `Insufficient funds! Need $${def.cost.toFixed(2)} (balance: $${balance.toFixed(2)}).`,
      };
    }

    // Deduct real money cleanly through ExpenseManager
    const expRes = params.expenseManager.recordExpense({
      name: `Expansion: ${def.name}`,
      category: 'store_expansion',
      amount: def.cost,
      day: params.day,
      formattedTime: params.formattedTime,
    });

    if (!expRes.ok) {
      return {
        ok: false,
        error: expRes.message || 'Failed to process store expansion payment.',
      };
    }

    const record: ExpansionPurchaseRecord = {
      id: `EXPZ-${String(this.nextSeq++).padStart(4, '0')}`,
      zoneId: def.id,
      zoneName: def.name,
      cost: def.cost,
      day: params.day,
      formattedTime: params.formattedTime,
      timestamp: Date.now(),
    };

    this.unlockedZones.add(def.id);
    this.totalExpansionSpend = roundCurrency(this.totalExpansionSpend + def.cost);
    this.history.unshift(record);
    if (this.history.length > MAX_EXPANSION_HISTORY) {
      this.history = this.history.slice(0, MAX_EXPANSION_HISTORY);
    }

    this.saveToStorage();
    this.notify();
    return { ok: true, record: { ...record } };
  }

  public getEffectModifiers(): ExpansionEffectModifiers {
    const unlockedWarehouseAnnex = this.unlockedZones.has('warehouse_annex');
    const unlockedShelfIsland = this.unlockedZones.has('express_shelf_island');
    const unlockedWaitingLounge = this.unlockedZones.has('customer_waiting_lounge');
    const unlockedDecorGallery = this.unlockedZones.has('store_decor_gallery');

    return {
      extraQueueGraceSeconds: unlockedWaitingLounge ? 18 : 0,
      extraCustomerCap: unlockedDecorGallery ? 2 : 0,
      positiveRepMultiplierBonus:
        (unlockedWaitingLounge ? 0.1 : 0) + (unlockedDecorGallery ? 0.12 : 0),
      unlockedWarehouseAnnex,
      unlockedShelfIsland,
      unlockedWaitingLounge,
      unlockedDecorGallery,
    };
  }

  public getSnapshot(storeLevel: number, currentMoney: number): ExpansionStateSnapshot {
    let unlockedCount = 0;
    let availablePurchasableCount = 0;

    const zones: ExpansionZoneSnapshot[] = EXPANSION_ZONES.map((def) => {
      const purchased = this.unlockedZones.has(def.id);
      if (purchased) unlockedCount += 1;
      const isLevelLocked = storeLevel < def.requiredStoreLevel;
      const canAfford = currentMoney + 0.001 >= def.cost;
      if (!def.isLockedFuture && !purchased && !isLevelLocked) {
        availablePurchasableCount += 1;
      }
      const purchaseRec = this.history.find((h) => h.zoneId === def.id);
      return {
        ...def,
        purchased,
        isLevelLocked,
        canAfford,
        purchasedDay: purchaseRec ? purchaseRec.day : null,
        purchasedTime: purchaseRec ? purchaseRec.formattedTime : null,
      };
    });

    return {
      zones,
      unlockedCount,
      availablePurchasableCount,
      totalExpansionSpend: this.totalExpansionSpend,
      history: this.history.map((h) => ({ ...h })),
    };
  }

  public saveToStorage(): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      const payload: PersistedExpansionState = {
        version: EXPANSIONS_SCHEMA_VERSION,
        nextSeq: this.nextSeq,
        unlockedZones: Array.from(this.unlockedZones),
        totalExpansionSpend: this.totalExpansionSpend,
        history: this.history.slice(0, MAX_EXPANSION_HISTORY),
      };
      window.localStorage.setItem(EXPANSIONS_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota / privacy storage failures gracefully
    }
  }

  private loadFromStorage(): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      const raw = window.localStorage.getItem(EXPANSIONS_STORAGE_KEY);
      if (!raw) return;

      const parsed = JSON.parse(raw) as Partial<PersistedExpansionState>;
      if (!parsed || typeof parsed !== 'object') return;

      if (typeof parsed.nextSeq === 'number' && Number.isFinite(parsed.nextSeq) && parsed.nextSeq >= 1) {
        this.nextSeq = Math.floor(parsed.nextSeq);
      }
      if (
        typeof parsed.totalExpansionSpend === 'number' &&
        Number.isFinite(parsed.totalExpansionSpend) &&
        parsed.totalExpansionSpend >= 0
      ) {
        this.totalExpansionSpend = roundCurrency(parsed.totalExpansionSpend);
      }

      if (Array.isArray(parsed.unlockedZones)) {
        for (const z of parsed.unlockedZones) {
          if (isValidZoneId(z)) {
            const def = this.getDefinition(z);
            if (def && !def.isLockedFuture) {
              this.unlockedZones.add(z);
            }
          }
        }
      }

      if (Array.isArray(parsed.history)) {
        this.history = parsed.history
          .filter((h): h is ExpansionPurchaseRecord => {
            return (
              Boolean(h) &&
              typeof h === 'object' &&
              typeof h.id === 'string' &&
              isValidZoneId(h.zoneId) &&
              typeof h.cost === 'number'
            );
          })
          .slice(0, MAX_EXPANSION_HISTORY);
      }
    } catch {
      this.unlockedZones.clear();
      this.totalExpansionSpend = 0;
      this.history = [];
    }
  }
}
