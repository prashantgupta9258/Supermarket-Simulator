import type { ExpenseManager } from '../business/ExpenseManager';
import type { TransactionManager } from '../checkout/TransactionManager';
import type {
  UpgradeCategory,
  UpgradeDefinition,
  UpgradeEffectModifiers,
  UpgradeId,
  UpgradeItemSnapshot,
  UpgradePurchaseRecord,
} from '../types';

export const UPGRADE_CATEGORY_META: Record<
  UpgradeCategory,
  { label: string; shortLabel: string; description: string }
> = {
  business: {
    label: 'Business Operations',
    shortLabel: 'Business',
    description: 'Boost checkout speed, wholesale logistics, staff efficiency, and foot traffic.',
  },
  inventory: {
    label: 'Inventory & Storage',
    shortLabel: 'Inventory',
    description: 'Expand carton and shelf capacities plus smarter proactive restocking.',
  },
  customer_experience: {
    label: 'Customer Experience',
    shortLabel: 'Experience',
    description: 'Keep floors cleaner, shorten perceived queue waits, and elevate hospitality.',
  },
  appearance: {
    label: 'Store Appearance',
    shortLabel: 'Appearance',
    description: 'Add non-colliding 3D cartoon lighting, floor runners, wall art, and market decor.',
  },
};

export const UPGRADE_CATALOG: UpgradeDefinition[] = [
  // --- Business Upgrades ---
  {
    id: 'checkout_efficiency',
    category: 'business',
    name: 'Express Checkout Scanners',
    description: 'High-speed barcode optics and faster POS card/cash processing at Lane 01.',
    effectSummary: '+20% checkout & cashier scan speed per level',
    baseCost: 140,
    costMultiplier: 1.75,
    requiredStoreLevel: 1,
    maxLevel: 3,
  },
  {
    id: 'supplier_logistics',
    category: 'business',
    name: 'Preferred Supplier Contracts',
    description: 'Negotiates bulk wholesale discounts and priority warehouse delivery dispatch.',
    effectSummary: '-4% wholesale prices & -18% delivery time per level',
    baseCost: 180,
    costMultiplier: 1.8,
    requiredStoreLevel: 1,
    maxLevel: 3,
  },
  {
    id: 'employee_productivity',
    category: 'business',
    name: 'Staff Training Program',
    description: 'Improves employee movement/task pace and expands store hiring roster capacity.',
    effectSummary: '+14% employee task speed & +2 max staff slots per level',
    baseCost: 260,
    costMultiplier: 1.85,
    requiredStoreLevel: 2,
    maxLevel: 3,
  },
  {
    id: 'customer_service',
    category: 'business',
    name: 'Local Promotions & Signage',
    description: 'Draws more neighborhood shoppers into FreshMart with faster arrival cadence.',
    effectSummary: '+1 max shoppers & +15% customer arrival rate per level',
    baseCost: 290,
    costMultiplier: 1.85,
    requiredStoreLevel: 2,
    maxLevel: 3,
  },

  // --- Inventory & Storage Upgrades ---
  {
    id: 'warehouse_capacity',
    category: 'inventory',
    name: 'Reinforced Storage Cartons',
    description: 'Higher-density backroom crates hold more product units in every warehouse rack slot.',
    effectSummary: '+3 units per warehouse box slot per level',
    baseCost: 150,
    costMultiplier: 1.75,
    requiredStoreLevel: 1,
    maxLevel: 3,
  },
  {
    id: 'shelf_capacity',
    category: 'inventory',
    name: 'Deep-Tier Shelf Dividers',
    description: 'Adds vertical upper-stack shelving capacity so popular items stay stocked longer.',
    effectSummary: '+2 units per retail shelf slot per level',
    baseCost: 170,
    costMultiplier: 1.8,
    requiredStoreLevel: 1,
    maxLevel: 3,
  },
  {
    id: 'inventory_management',
    category: 'inventory',
    name: 'Smart Restock Sensors',
    description: 'Alerts Shelf Stockers earlier when shelves dip so aisles stay full during rushes.',
    effectSummary: 'Earlier employee restocking threshold (+5%/level)',
    baseCost: 220,
    costMultiplier: 1.8,
    requiredStoreLevel: 2,
    maxLevel: 3,
  },

  // --- Customer Experience Upgrades ---
  {
    id: 'cleanliness_efficiency',
    category: 'customer_experience',
    name: 'Eco-Floor Sealant & Kits',
    description: 'Keeps floors cleaner between rushes and speeds up Cleaner sweeping tasks.',
    effectSummary: '+28% slower litter buildup & +15% cleaner speed per level',
    baseCost: 130,
    costMultiplier: 1.75,
    requiredStoreLevel: 1,
    maxLevel: 3,
  },
  {
    id: 'waiting_time_reduction',
    category: 'customer_experience',
    name: 'Queue Comfort & Wayfinding',
    description: 'Clear aisle wayfinding and comfortable queue displays boost shopper patience.',
    effectSummary: '+12s queue wait patience & +8% shopper walking pace per level',
    baseCost: 210,
    costMultiplier: 1.8,
    requiredStoreLevel: 2,
    maxLevel: 3,
  },
  {
    id: 'customer_satisfaction',
    category: 'customer_experience',
    name: 'FreshMart Hospitality Desk',
    description: 'Amplifies positive reputation earned from happy shoppers and encourages larger baskets.',
    effectSummary: '+14% rep gain, -12% rep penalties & +12% larger basket chance/level',
    baseCost: 320,
    costMultiplier: 1.85,
    requiredStoreLevel: 3,
    maxLevel: 3,
  },

  // --- Store Appearance Upgrades (Non-Colliding 3D Visuals + Atmosphere Bonus) ---
  {
    id: 'decor_lighting',
    category: 'appearance',
    name: 'Warm Pendant Lighting',
    description: 'Suspends cartoon ceiling lanterns, warm aisle orbs, and entrance marquee lights.',
    effectSummary: '3D ceiling lighting tiers + +4% reputation atmosphere per level',
    baseCost: 160,
    costMultiplier: 1.75,
    requiredStoreLevel: 1,
    maxLevel: 3,
  },
  {
    id: 'decor_floor',
    category: 'appearance',
    name: 'Signature Floor Runners',
    description: 'Adds a flat lobby welcome runner, aisle trim stripes, and gilded entrance crest.',
    effectSummary: '3D non-colliding floor accents + +4% reputation atmosphere per level',
    baseCost: 190,
    costMultiplier: 1.8,
    requiredStoreLevel: 2,
    maxLevel: 3,
  },
  {
    id: 'decor_walls',
    category: 'appearance',
    name: 'Fresh Market Wall Art',
    description: 'Hangs colorful framed produce posters and department strips along upper walls.',
    effectSummary: '3D wall artwork tiers + +4% reputation atmosphere per level',
    baseCost: 210,
    costMultiplier: 1.8,
    requiredStoreLevel: 2,
    maxLevel: 3,
  },
  {
    id: 'decor_extras',
    category: 'appearance',
    name: 'Grand Market Decor Pack',
    description: 'Adds overhead festive bunting, corner potted ferns, and an archway award plaque.',
    effectSummary: '3D festive bunting, ferns & plaque + +4% reputation atmosphere/level',
    baseCost: 280,
    costMultiplier: 1.85,
    requiredStoreLevel: 3,
    maxLevel: 3,
  },
];

const UPGRADE_MAP = new Map<UpgradeId, UpgradeDefinition>(
  UPGRADE_CATALOG.map((def) => [def.id, def])
);

export interface UpgradeSerializedState {
  levels: Partial<Record<UpgradeId, number>>;
  history: UpgradePurchaseRecord[];
  nextRecordSeq: number;
}

export interface UpgradePurchaseResult {
  ok: boolean;
  message: string;
  record?: UpgradePurchaseRecord;
}

function roundCurrency(v: number): number {
  return Math.round(v * 100) / 100;
}

function isValidUpgradeId(v: unknown): v is UpgradeId {
  return typeof v === 'string' && UPGRADE_MAP.has(v as UpgradeId);
}

/**
 * Manages the catalog of Store Upgrades across Business, Inventory, Customer Experience,
 * and Store Appearance. Deducts purchase costs cleanly through ExpenseManager (never duplicating
 * money deductions) and computes real gameplay effect modifiers.
 */
export class UpgradeManager {
  private levels = new Map<UpgradeId, number>();
  private history: UpgradePurchaseRecord[] = [];
  private nextRecordSeq = 1;
  private purchasingLock = false;

  constructor() {
    for (const def of UPGRADE_CATALOG) {
      this.levels.set(def.id, 0);
    }
  }

  public getLevel(id: UpgradeId): number {
    return this.levels.get(id) ?? 0;
  }

  public getNextCost(id: UpgradeId): number | null {
    const def = UPGRADE_MAP.get(id);
    if (!def) return null;
    const current = this.getLevel(id);
    if (current >= def.maxLevel) return null;
    return Math.round(def.baseCost * Math.pow(def.costMultiplier, current));
  }

  public getTotalPurchasedCount(): number {
    let total = 0;
    for (const lvl of this.levels.values()) total += lvl;
    return total;
  }

  public getTotalSpend(): number {
    let sum = 0;
    for (const rec of this.history) sum += rec.cost;
    return roundCurrency(sum);
  }

  public getHistory(): UpgradePurchaseRecord[] {
    return this.history.map((h) => ({ ...h }));
  }

  public getActiveEffectLabel(def: UpgradeDefinition, level: number): string {
    if (level <= 0) return 'Not yet purchased';
    switch (def.id) {
      case 'checkout_efficiency':
        return `+${level * 20}% checkout & scan speed`;
      case 'supplier_logistics':
        return `-${level * 4}% wholesale cost · -${level * 18}% delivery time`;
      case 'employee_productivity':
        return `+${level * 14}% staff speed · +${level * 2} max staff`;
      case 'customer_service':
        return `+${level} max shoppers · +${level * 15}% arrival flow`;
      case 'warehouse_capacity':
        return `+${level * 3} units per warehouse box`;
      case 'shelf_capacity':
        return `+${level * 2} units per retail shelf slot`;
      case 'inventory_management':
        return `Restock trigger at ${Math.round((0.8 + level * 0.05) * 100)}% fill`;
      case 'cleanliness_efficiency':
        return `+${level * 28}% slower litter · +${level * 15}% sweep speed`;
      case 'waiting_time_reduction':
        return `+${level * 12}s queue patience · +${level * 8}% shopper pace`;
      case 'customer_satisfaction':
        return `+${level * 14}% rep gain · -${level * 12}% rep drag`;
      case 'decor_lighting':
        return `Lighting Tier ${level}/3 active (+${level * 4}% rep)`;
      case 'decor_floor':
        return `Floor Decor Tier ${level}/3 active (+${level * 4}% rep)`;
      case 'decor_walls':
        return `Wall Art Tier ${level}/3 active (+${level * 4}% rep)`;
      case 'decor_extras':
        return `Market Decor Tier ${level}/3 active (+${level * 4}% rep)`;
    }
  }

  public getUpgradesSnapshot(storeLevel: number, currentMoney: number): UpgradeItemSnapshot[] {
    return UPGRADE_CATALOG.map((def) => {
      const currentLevel = this.getLevel(def.id);
      const isMaxed = currentLevel >= def.maxLevel;
      const nextCost = isMaxed ? null : this.getNextCost(def.id);
      const isLocked = storeLevel < def.requiredStoreLevel;
      const canAfford = !isMaxed && !isLocked && nextCost !== null && currentMoney >= nextCost;
      return {
        ...def,
        currentLevel,
        nextCost,
        isMaxed,
        isLocked,
        canAfford,
        activeEffectLabel: this.getActiveEffectLabel(def, currentLevel),
      };
    });
  }

  public getEffectModifiers(storeLevel: number): UpgradeEffectModifiers {
    const checkoutLvl = this.getLevel('checkout_efficiency');
    const logisticsLvl = this.getLevel('supplier_logistics');
    const empProdLvl = this.getLevel('employee_productivity');
    const custSvcLvl = this.getLevel('customer_service');
    const whCapLvl = this.getLevel('warehouse_capacity');
    const shelfCapLvl = this.getLevel('shelf_capacity');
    const invMgmtLvl = this.getLevel('inventory_management');
    const cleanLvl = this.getLevel('cleanliness_efficiency');
    const waitLvl = this.getLevel('waiting_time_reduction');
    const satLvl = this.getLevel('customer_satisfaction');
    const lightLvl = this.getLevel('decor_lighting');
    const floorLvl = this.getLevel('decor_floor');
    const wallLvl = this.getLevel('decor_walls');
    const extraLvl = this.getLevel('decor_extras');

    const totalDecorLevels = lightLvl + floorLvl + wallLvl + extraLvl;
    const levelStaffBonus = storeLevel >= 4 ? 1 : 0;
    const levelCustomerBonus = storeLevel >= 5 ? 1 : 0;

    return {
      checkoutSpeedMultiplier: 1 + checkoutLvl * 0.2,
      supplierDiscountRate: logisticsLvl * 0.04,
      supplierLogisticsLevel: logisticsLvl,
      employeeProductivityMultiplier: 1 + empProdLvl * 0.14 + invMgmtLvl * 0.04,
      extraCustomerCap: custSvcLvl + levelCustomerBonus,
      customerSpawnRateMultiplier: 1 + custSvcLvl * 0.15,
      extraWarehouseBoxUnits: whCapLvl * 3,
      extraShelfSlotUnits: shelfCapLvl * 2,
      restockThresholdRatio: Math.min(0.95, 0.8 + invMgmtLvl * 0.05),
      extraMaxEmployees: empProdLvl * 2 + levelStaffBonus,
      litterIntervalMultiplier: 1 + cleanLvl * 0.28,
      cleanerSpeedMultiplier: 1 + cleanLvl * 0.15,
      litterPenaltyReduction: cleanLvl,
      queueWaitGraceBonusSeconds: waitLvl * 12,
      customerSpeedMultiplier: 1 + waitLvl * 0.08,
      extraBasketItemChance: satLvl * 0.12,
      positiveRepMultiplier: 1 + satLvl * 0.14 + totalDecorLevels * 0.04,
      negativeRepMultiplier: Math.max(0.55, 1 - satLvl * 0.12),
      decorLightingLevel: lightLvl,
      decorFloorLevel: floorLvl,
      decorWallsLevel: wallLvl,
      decorExtrasLevel: extraLvl,
    };
  }

  /**
   * Purchases the next tier of an upgrade with full validation and atomic expense deduction
   * via ExpenseManager -> TransactionManager (single source of truth, zero double-deduction).
   */
  public purchaseUpgrade(params: {
    upgradeId: UpgradeId;
    storeLevel: number;
    day: number;
    formattedTime: string;
    expenseManager: ExpenseManager;
    transactionManager: TransactionManager;
  }): UpgradePurchaseResult {
    if (this.purchasingLock) {
      return { ok: false, message: 'Upgrade purchase already in progress.' };
    }

    const { upgradeId, storeLevel, day, formattedTime, expenseManager, transactionManager } = params;
    const def = UPGRADE_MAP.get(upgradeId);
    if (!def) {
      return { ok: false, message: 'Unknown store upgrade.' };
    }

    const currentLevel = this.getLevel(upgradeId);
    if (currentLevel >= def.maxLevel) {
      return { ok: false, message: `${def.name} is already at maximum level.` };
    }

    if (storeLevel < def.requiredStoreLevel) {
      return {
        ok: false,
        message: `${def.name} requires Store Level ${def.requiredStoreLevel}.`,
      };
    }

    const cost = this.getNextCost(upgradeId);
    if (cost === null || cost <= 0) {
      return { ok: false, message: 'Upgrade cannot be purchased.' };
    }

    const balance = transactionManager.getMoney();
    if (balance < cost) {
      return {
        ok: false,
        message: `Insufficient funds for ${def.name} (need $${cost.toFixed(
          2
        )}, have $${balance.toFixed(2)}).`,
      };
    }

    this.purchasingLock = true;
    try {
      const nextLevel = currentLevel + 1;
      const expenseRes = expenseManager.recordExpense({
        name: `Upgrade: ${def.name} (Lv.${nextLevel})`,
        category: 'store_upgrades',
        amount: cost,
        day,
        formattedTime,
      });

      if (!expenseRes.ok) {
        return { ok: false, message: expenseRes.message };
      }

      this.levels.set(upgradeId, nextLevel);
      const record: UpgradePurchaseRecord = {
        id: `UPG-${String(this.nextRecordSeq++).padStart(4, '0')}`,
        upgradeId,
        upgradeName: def.name,
        category: def.category,
        newLevel: nextLevel,
        cost,
        day,
        timestamp: Date.now(),
        formattedTime,
      };
      this.history.unshift(record);
      if (this.history.length > 120) {
        this.history.length = 120;
      }

      return {
        ok: true,
        message: `Purchased ${def.name} Lv.${nextLevel} (-$${cost.toFixed(2)})!`,
        record,
      };
    } finally {
      this.purchasingLock = false;
    }
  }

  public serialize(): UpgradeSerializedState {
    const levelsObj: Partial<Record<UpgradeId, number>> = {};
    for (const [id, lvl] of this.levels.entries()) {
      levelsObj[id] = lvl;
    }
    return {
      levels: levelsObj,
      history: this.history.map((h) => ({ ...h })),
      nextRecordSeq: this.nextRecordSeq,
    };
  }

  public hydrate(data: unknown): void {
    if (!data || typeof data !== 'object') return;
    const raw = data as Partial<UpgradeSerializedState>;

    if (raw.levels && typeof raw.levels === 'object') {
      for (const def of UPGRADE_CATALOG) {
        const val = (raw.levels as Record<string, unknown>)[def.id];
        if (typeof val === 'number' && Number.isFinite(val)) {
          this.levels.set(def.id, Math.max(0, Math.min(def.maxLevel, Math.floor(val))));
        }
      }
    }

    if (
      typeof raw.nextRecordSeq === 'number' &&
      Number.isFinite(raw.nextRecordSeq) &&
      raw.nextRecordSeq >= 1
    ) {
      this.nextRecordSeq = Math.floor(raw.nextRecordSeq);
    }

    if (Array.isArray(raw.history)) {
      const valid: UpgradePurchaseRecord[] = [];
      for (const entry of raw.history.slice(0, 120)) {
        if (!entry || typeof entry !== 'object') continue;
        const r = entry as Partial<UpgradePurchaseRecord>;
        if (
          typeof r.id === 'string' &&
          isValidUpgradeId(r.upgradeId) &&
          typeof r.upgradeName === 'string' &&
          typeof r.newLevel === 'number' &&
          Number.isFinite(r.newLevel) &&
          typeof r.cost === 'number' &&
          Number.isFinite(r.cost) &&
          r.cost > 0 &&
          typeof r.day === 'number' &&
          Number.isFinite(r.day) &&
          typeof r.formattedTime === 'string'
        ) {
          const def = UPGRADE_MAP.get(r.upgradeId)!;
          valid.push({
            id: r.id,
            upgradeId: r.upgradeId,
            upgradeName: r.upgradeName,
            category: def.category,
            newLevel: Math.max(1, Math.min(def.maxLevel, Math.floor(r.newLevel))),
            cost: roundCurrency(r.cost),
            day: Math.max(1, Math.floor(r.day)),
            timestamp:
              typeof r.timestamp === 'number' && Number.isFinite(r.timestamp)
                ? r.timestamp
                : Date.now(),
            formattedTime: r.formattedTime,
          });
        }
      }
      this.history = valid;
    }
  }
}
