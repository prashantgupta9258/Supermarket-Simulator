import { PRODUCT_CATALOG, formatCategoryList, getProductById } from '../products/ProductCatalog';
import type {
  CarriedBoxState,
  InventorySaveData,
  ProductStockSummary,
  ShelfSlotConfig,
  ShelfSlotState,
  WarehouseBoxSlotConfig,
  WarehouseBoxSlotState,
  WarehouseCapacityOverview,
  WarehouseDeliveryAllocation,
  WarehouseDeliveryPlan,
} from '../types';

export const INVENTORY_STORAGE_KEY = 'supermarket_sim_inventory_v1';

export interface InventoryActionOutcome {
  ok: boolean;
  message: string;
  sound: 'pickup' | 'place' | 'stock' | 'error';
  changedWarehouseBoxIds?: string[];
  changedShelfSlotIds?: string[];
}

/**
 * Authoritative Inventory & Stock Manager with strict quantity conservation
 * (zero duplication) and safe localStorage persistence.
 */
export class InventoryManager {
  private warehouseConfigs = new Map<string, WarehouseBoxSlotConfig>();
  private warehouseStates = new Map<string, WarehouseBoxSlotState>();

  private shelfConfigs = new Map<string, ShelfSlotConfig>();
  private shelfStates = new Map<string, ShelfSlotState>();

  private carriedBox: CarriedBoxState | null = null;
  private extraWarehouseBoxUnits = 0;
  private extraShelfSlotUnits = 0;
  private pendingSavedWarehouse = new Map<string, WarehouseBoxSlotState>();
  private pendingSavedShelves = new Map<string, ShelfSlotState>();
  private onChangeListeners = new Set<() => void>();

  constructor(
    warehouseConfigs: WarehouseBoxSlotConfig[],
    shelfConfigs: ShelfSlotConfig[]
  ) {
    for (const wc of warehouseConfigs) {
      this.warehouseConfigs.set(wc.id, wc);
    }
    for (const sc of shelfConfigs) {
      this.shelfConfigs.set(sc.id, sc);
    }

    this.initDefaultInventory();
    this.tryRestoreFromStorage();
  }

  public subscribe(listener: () => void): () => void {
    this.onChangeListeners.add(listener);
    return () => this.onChangeListeners.delete(listener);
  }

  private notifyAndSave(): void {
    this.saveToStorage();
    for (const listener of this.onChangeListeners) {
      listener();
    }
  }

  /**
   * Part 7: Applies real Warehouse Capacity and Shelf Capacity upgrade bonuses
   * across all active boxes and retail shelf slots without duplicating inventory.
   */
  public setCapacityBonuses(extraWarehouseBoxUnits: number, extraShelfSlotUnits: number): void {
    const nextBoxBonus = Math.max(0, Math.min(18, Math.floor(extraWarehouseBoxUnits)));
    const nextShelfBonus = Math.max(0, Math.min(12, Math.floor(extraShelfSlotUnits)));
    if (
      nextBoxBonus === this.extraWarehouseBoxUnits &&
      nextShelfBonus === this.extraShelfSlotUnits
    ) {
      return;
    }

    this.extraWarehouseBoxUnits = nextBoxBonus;
    this.extraShelfSlotUnits = nextShelfBonus;

    // Refresh displayed maxCapacity on all slots immediately
    for (const [id, wb] of this.warehouseStates.entries()) {
      const prod = wb.productId ? getProductById(wb.productId) : undefined;
      const cfg = this.warehouseConfigs.get(id);
      wb.maxCapacity = prod
        ? this.getEffectiveBoxCapacity(prod.boxCapacity)
        : (cfg?.maxCapacity ?? 10) + this.extraWarehouseBoxUnits;
    }
    for (const [id, ss] of this.shelfStates.entries()) {
      const cfg = this.shelfConfigs.get(id);
      const prod = ss.productId ? getProductById(ss.productId) : undefined;
      if (cfg && prod) {
        ss.maxCapacity = this.getEffectiveShelfCapacity(cfg, prod.maxShelfCapacity);
      } else if (cfg) {
        ss.maxCapacity = cfg.maxCapacity + this.extraShelfSlotUnits;
      }
    }
    if (this.carriedBox) {
      const prod = getProductById(this.carriedBox.productId);
      if (prod) {
        this.carriedBox.maxQuantity = this.getEffectiveBoxCapacity(prod.boxCapacity);
      }
    }

    for (const listener of this.onChangeListeners) {
      listener();
    }
  }

  public getEffectiveBoxCapacity(baseBoxCapacity: number): number {
    return baseBoxCapacity + this.extraWarehouseBoxUnits;
  }

  public getEffectiveShelfCapacity(config: ShelfSlotConfig, baseProductMaxShelf: number): number {
    return Math.min(config.maxCapacity, baseProductMaxShelf) + this.extraShelfSlotUnits;
  }

  /**
   * Part 8: Dynamically registers newly unlocked Warehouse Expansion Annex slots.
   * Restores any previously persisted stock in those slots safely without duplication.
   */
  public registerExpansionWarehouseSlots(
    slots: WarehouseBoxSlotConfig[]
  ): WarehouseBoxSlotConfig[] {
    const added: WarehouseBoxSlotConfig[] = [];
    for (const cfg of slots) {
      if (this.warehouseConfigs.has(cfg.id)) continue;
      this.warehouseConfigs.set(cfg.id, cfg);

      const saved = this.pendingSavedWarehouse.get(cfg.id);
      if (saved && saved.productId && saved.quantity > 0) {
        const prod = getProductById(saved.productId);
        if (prod) {
          const effCap = this.getEffectiveBoxCapacity(prod.boxCapacity);
          this.warehouseStates.set(cfg.id, {
            id: cfg.id,
            productId: prod.id,
            quantity: Math.min(saved.quantity, effCap),
            maxCapacity: effCap,
          });
        } else {
          this.warehouseStates.set(cfg.id, {
            id: cfg.id,
            productId: null,
            quantity: 0,
            maxCapacity: cfg.maxCapacity + this.extraWarehouseBoxUnits,
          });
        }
        this.pendingSavedWarehouse.delete(cfg.id);
      } else {
        this.warehouseStates.set(cfg.id, {
          id: cfg.id,
          productId: null,
          quantity: 0,
          maxCapacity: cfg.maxCapacity + this.extraWarehouseBoxUnits,
        });
      }
      added.push(cfg);
    }

    if (added.length > 0) {
      this.notifyAndSave();
    }
    return added;
  }

  /**
   * Part 8: Dynamically registers newly unlocked Retail Shelf Expansion slots.
   * Restores any previously persisted stock in those slots safely without duplication.
   */
  public registerExpansionShelfSlots(slots: ShelfSlotConfig[]): ShelfSlotConfig[] {
    const added: ShelfSlotConfig[] = [];
    for (const cfg of slots) {
      if (this.shelfConfigs.has(cfg.id)) continue;
      this.shelfConfigs.set(cfg.id, cfg);

      const saved = this.pendingSavedShelves.get(cfg.id);
      if (saved && saved.productId && saved.quantity > 0) {
        const prod = getProductById(saved.productId);
        if (prod && cfg.allowedCategories.includes(prod.category)) {
          const effCap = this.getEffectiveShelfCapacity(cfg, prod.maxShelfCapacity);
          this.shelfStates.set(cfg.id, {
            slotId: cfg.id,
            productId: prod.id,
            quantity: Math.min(saved.quantity, effCap),
            maxCapacity: effCap,
          });
        } else {
          this.shelfStates.set(cfg.id, {
            slotId: cfg.id,
            productId: null,
            quantity: 0,
            maxCapacity: cfg.maxCapacity + this.extraShelfSlotUnits,
          });
        }
        this.pendingSavedShelves.delete(cfg.id);
      } else {
        this.shelfStates.set(cfg.id, {
          slotId: cfg.id,
          productId: null,
          quantity: 0,
          maxCapacity: cfg.maxCapacity + this.extraShelfSlotUnits,
        });
      }
      added.push(cfg);
    }

    if (added.length > 0) {
      this.notifyAndSave();
    }
    return added;
  }

  /**
   * Initializes starting warehouse delivery boxes plus a few lightly pre-stocked
   * retail shelf slots so empty, partially-stocked, and warehouse states are all visible on launch.
   */
  private initDefaultInventory(): void {
    this.warehouseStates.clear();
    this.shelfStates.clear();
    this.carriedBox = null;

    // 1. Seed all warehouse slots from layout configs
    for (const wc of this.warehouseConfigs.values()) {
      this.warehouseStates.set(wc.id, {
        id: wc.id,
        productId: wc.initialQuantity > 0 ? wc.initialProductId : null,
        quantity: wc.initialQuantity,
        maxCapacity: wc.maxCapacity,
      });
    }

    // 2. Seed all shelf slots as empty
    for (const sc of this.shelfConfigs.values()) {
      this.shelfStates.set(sc.id, {
        slotId: sc.id,
        productId: null,
        quantity: 0,
        maxCapacity: sc.maxCapacity,
      });
    }

    // 3. Move a small starter display sample from warehouse -> select shelves
    // so total product counts remain strictly conserved while showing partially stocked shelves!
    const starterDisplays: Array<{ slotId: string; productId: string; count: number }> = [
      { slotId: 'gondola-1-right-t1-s0', productId: 'chips', count: 3 },
      { slotId: 'gondola-2-left-t1-s0', productId: 'cereal', count: 2 },
      { slotId: 'gondola-3-left-t1-s0', productId: 'water_bottle', count: 4 },
      { slotId: 'west-wall-t1-s1', productId: 'bread', count: 2 },
      { slotId: 'chiller-0-t1', productId: 'milk', count: 3 },
    ];

    for (const sample of starterDisplays) {
      const shelfState = this.shelfStates.get(sample.slotId);
      const prod = getProductById(sample.productId);
      if (!shelfState || !prod) continue;

      // Deduct from matching warehouse box to guarantee conservation
      let deducted = 0;
      for (const wb of this.warehouseStates.values()) {
        if (wb.productId === sample.productId && wb.quantity > 0) {
          const take = Math.min(wb.quantity, sample.count - deducted);
          wb.quantity -= take;
          deducted += take;
          if (wb.quantity === 0) wb.productId = null;
          if (deducted >= sample.count) break;
        }
      }

      if (deducted > 0) {
        shelfState.productId = sample.productId;
        shelfState.quantity = deducted;
        shelfState.maxCapacity = prod.maxShelfCapacity;
      }
    }
  }

  // --- Read Accessors ---
  public getCarriedBox(): CarriedBoxState | null {
    return this.carriedBox ? { ...this.carriedBox } : null;
  }

  public getWarehouseBoxState(boxId: string): WarehouseBoxSlotState | undefined {
    return this.warehouseStates.get(boxId);
  }

  public getWarehouseBoxConfig(boxId: string): WarehouseBoxSlotConfig | undefined {
    return this.warehouseConfigs.get(boxId);
  }

  public getAllWarehouseStates(): WarehouseBoxSlotState[] {
    return Array.from(this.warehouseStates.values());
  }

  public getShelfSlotState(slotId: string): ShelfSlotState | undefined {
    return this.shelfStates.get(slotId);
  }

  public getShelfSlotConfig(slotId: string): ShelfSlotConfig | undefined {
    return this.shelfConfigs.get(slotId);
  }

  public getAllShelfStates(): ShelfSlotState[] {
    return Array.from(this.shelfStates.values());
  }

  public getStockSummaries(): ProductStockSummary[] {
    const warehouseTotals = new Map<string, number>();
    const shelfTotals = new Map<string, number>();
    const carriedTotals = new Map<string, number>();

    for (const wb of this.warehouseStates.values()) {
      if (wb.productId && wb.quantity > 0) {
        warehouseTotals.set(wb.productId, (warehouseTotals.get(wb.productId) || 0) + wb.quantity);
      }
    }

    for (const ss of this.shelfStates.values()) {
      if (ss.productId && ss.quantity > 0) {
        shelfTotals.set(ss.productId, (shelfTotals.get(ss.productId) || 0) + ss.quantity);
      }
    }

    if (this.carriedBox && this.carriedBox.quantity > 0) {
      carriedTotals.set(this.carriedBox.productId, this.carriedBox.quantity);
    }

    return PRODUCT_CATALOG.map((p) => {
      const warehouseQuantity = warehouseTotals.get(p.id) || 0;
      const shelfQuantity = shelfTotals.get(p.id) || 0;
      const carriedQuantity = carriedTotals.get(p.id) || 0;
      return {
        productId: p.id,
        warehouseQuantity,
        shelfQuantity,
        carriedQuantity,
        totalQuantity: warehouseQuantity + shelfQuantity + carriedQuantity,
      };
    });
  }

  // --- Warehouse Operations ---
  public interactWithWarehouseSlot(boxId: string): InventoryActionOutcome {
    const slot = this.warehouseStates.get(boxId);
    if (!slot) {
      return { ok: false, message: 'Storage slot not found.', sound: 'error' };
    }

    // Case A: Player is NOT carrying a box -> pick up this box if non-empty
    if (!this.carriedBox) {
      if (!slot.productId || slot.quantity <= 0) {
        return {
          ok: false,
          message: 'Empty warehouse slot — bring a carried box here to store it.',
          sound: 'error',
        };
      }
      const product = getProductById(slot.productId);
      const prodName = product?.name ?? slot.productId;

      this.carriedBox = {
        productId: slot.productId,
        quantity: slot.quantity,
        maxQuantity: slot.maxCapacity,
        sourceSlotId: slot.id,
      };
      slot.productId = null;
      slot.quantity = 0;

      this.notifyAndSave();
      return {
        ok: true,
        message: `Picked up ${prodName} box (${this.carriedBox.quantity}/${this.carriedBox.maxQuantity})`,
        sound: 'pickup',
        changedWarehouseBoxIds: [boxId],
      };
    }

    // Case B: Player IS carrying a box
    const carriedProduct = getProductById(this.carriedBox.productId);
    const carriedName = carriedProduct?.name ?? this.carriedBox.productId;

    // B1: Slot is empty -> place carried box back into storage
    if (!slot.productId || slot.quantity <= 0) {
      slot.productId = this.carriedBox.productId;
      slot.quantity = this.carriedBox.quantity;
      slot.maxCapacity = this.carriedBox.maxQuantity;
      this.carriedBox = null;

      this.notifyAndSave();
      return {
        ok: true,
        message: `Stored ${carriedName} box (${slot.quantity}/${slot.maxCapacity}) in warehouse`,
        sound: 'place',
        changedWarehouseBoxIds: [boxId],
      };
    }

    // B2: Slot holds the SAME product with room -> merge carried items into warehouse box
    if (slot.productId === this.carriedBox.productId && slot.quantity < slot.maxCapacity) {
      const space = slot.maxCapacity - slot.quantity;
      const move = Math.min(space, this.carriedBox.quantity);
      slot.quantity += move;
      this.carriedBox.quantity -= move;
      if (this.carriedBox.quantity <= 0) {
        this.carriedBox = null;
      }

      this.notifyAndSave();
      return {
        ok: true,
        message: this.carriedBox
          ? `Stored ${move}x ${carriedName} (${this.carriedBox.quantity} remaining in box)`
          : `Returned all ${move}x ${carriedName} to storage`,
        sound: 'place',
        changedWarehouseBoxIds: [boxId],
      };
    }

    // B3: Already carrying a box and target slot is occupied
    return {
      ok: false,
      message: `Hands full (${carriedName}) — place your box in an empty storage slot first.`,
      sound: 'error',
    };
  }

  // --- Retail Shelf Operations ---
  public interactWithShelfSlot(slotId: string): InventoryActionOutcome {
    const config = this.shelfConfigs.get(slotId);
    const state = this.shelfStates.get(slotId);
    if (!config || !state) {
      return { ok: false, message: 'Shelf slot not found.', sound: 'error' };
    }

    // Case 1: Player IS carrying a box -> attempt to restock this shelf slot
    if (this.carriedBox) {
      const product = getProductById(this.carriedBox.productId);
      if (!product) {
        return { ok: false, message: 'Unknown product in box.', sound: 'error' };
      }

      // 1a. Validate shelf category
      if (!config.allowedCategories.includes(product.category)) {
        return {
          ok: false,
          message: `${product.name} doesn't belong here — ${config.label} accepts ${formatCategoryList(
            config.allowedCategories
          )}.`,
          sound: 'error',
        };
      }

      // 1b. Validate existing product on this slot
      if (state.productId && state.quantity > 0 && state.productId !== product.id) {
        const existingProd = getProductById(state.productId);
        return {
          ok: false,
          message: `Slot already holds ${existingProd?.name ?? state.productId} — use an empty slot for ${product.name}.`,
          sound: 'error',
        };
      }

      // 1c. Validate capacity (including Deep-Stack Shelf Risers upgrade bonus)
      const slotCap = this.getEffectiveShelfCapacity(config, product.maxShelfCapacity);
      state.maxCapacity = slotCap;

      const availableSpace = slotCap - state.quantity;
      if (availableSpace <= 0) {
        return {
          ok: false,
          message: `${config.label} is already full (${state.quantity}/${slotCap} ${product.name}).`,
          sound: 'error',
        };
      }

      // 1d. Transfer items cleanly (strict conservation)
      const transferCount = Math.min(this.carriedBox.quantity, availableSpace);
      state.productId = product.id;
      state.quantity += transferCount;
      this.carriedBox.quantity -= transferCount;

      const boxEmptied = this.carriedBox.quantity <= 0;
      if (boxEmptied) {
        this.carriedBox = null;
      }

      this.notifyAndSave();
      return {
        ok: true,
        message: boxEmptied
          ? `Stocked ${transferCount}x ${product.name} (${state.quantity}/${slotCap}) — box empty!`
          : `Stocked ${transferCount}x ${product.name} (${state.quantity}/${slotCap}) · ${this.carriedBox!.quantity} left in box`,
        sound: 'stock',
        changedShelfSlotIds: [slotId],
      };
    }

    // Case 2: Player is NOT carrying a box
    if (state.productId && state.quantity > 0) {
      const product = getProductById(state.productId);
      const prodName = product?.name ?? state.productId;
      const boxCap = product?.boxCapacity ?? 10;

      // Allow taking 1 product off the shelf into a fresh box to reorganize / test dynamic removal
      state.quantity -= 1;
      const pickedProductId = state.productId;
      if (state.quantity <= 0) {
        state.quantity = 0;
        state.productId = null;
      }

      this.carriedBox = {
        productId: pickedProductId,
        quantity: 1,
        maxQuantity: boxCap,
        sourceSlotId: null,
      };

      this.notifyAndSave();
      return {
        ok: true,
        message: `Removed 1x ${prodName} from ${config.label} into box (shelf: ${state.quantity}/${state.maxCapacity})`,
        sound: 'pickup',
        changedShelfSlotIds: [slotId],
      };
    }

    return {
      ok: false,
      message: `${config.label} is empty — carry a ${formatCategoryList(config.allowedCategories)} box from the warehouse to stock it.`,
      sound: 'error',
    };
  }

  /**
   * Ready for Part 3 AI Customers: atomically takes quantity from a stocked shelf slot.
   */
  public consumeFromShelf(slotId: string, count = 1): { productId: string; taken: number } | null {
    const state = this.shelfStates.get(slotId);
    if (!state || !state.productId || state.quantity <= 0) return null;

    const taken = Math.min(state.quantity, Math.max(1, count));
    const productId = state.productId;
    state.quantity -= taken;
    if (state.quantity <= 0) {
      state.quantity = 0;
      state.productId = null;
    }

    this.notifyAndSave();
    return { productId, taken };
  }

  /**
   * Computes current warehouse storage capacity across existing configured slots
   * (used for pre-order validation and UI indicators).
   */
  public getWarehouseCapacityOverview(): WarehouseCapacityOverview {
    let usedSlots = 0;
    let freeSlots = 0;
    let totalPartialUnits = 0;
    const partialByProduct = new Map<string, number>();

    for (const slot of this.warehouseStates.values()) {
      if (slot.productId && slot.quantity > 0) {
        usedSlots += 1;
        const prod = getProductById(slot.productId);
        const cap = prod ? this.getEffectiveBoxCapacity(prod.boxCapacity) : slot.maxCapacity;
        const room = Math.max(0, cap - slot.quantity);
        if (room > 0) {
          totalPartialUnits += room;
          partialByProduct.set(slot.productId, (partialByProduct.get(slot.productId) || 0) + room);
        }
      } else {
        freeSlots += 1;
      }
    }

    const perProductReceivable: Record<string, number> = {};
    for (const prod of PRODUCT_CATALOG) {
      const partialRoom = partialByProduct.get(prod.id) || 0;
      const boxCap = this.getEffectiveBoxCapacity(prod.boxCapacity);
      perProductReceivable[prod.id] = partialRoom + freeSlots * boxCap;
    }

    return {
      totalSlots: this.warehouseStates.size,
      usedSlots,
      freeSlots,
      totalPartialUnits,
      perProductReceivable,
    };
  }

  /**
   * Pure dry-run planner verifying that an entire multi-SKU supplier order can fit into
   * existing warehouse slots (topping up same-product boxes first, then using empty slots).
   * Mutates ZERO state.
   */
  public planWarehouseDelivery(
    items: Array<{ productId: string; quantity: number }>
  ): WarehouseDeliveryPlan {
    if (!Array.isArray(items) || items.length === 0) {
      return {
        canFit: false,
        reason: 'Order has no items.',
        allocations: [],
        boxesUsed: 0,
        totalUnits: 0,
      };
    }

    // Clone current warehouse slot state for pure simulation
    const simSlots = Array.from(this.warehouseStates.values()).map((s) => ({ ...s }));
    const allocations: WarehouseDeliveryAllocation[] = [];
    let totalUnits = 0;
    const touchedSlotIds = new Set<string>();

    for (const item of items) {
      const prod = getProductById(item.productId);
      const qty = Math.floor(item.quantity);
      if (!prod || !Number.isFinite(qty) || qty <= 0) {
        return {
          canFit: false,
          reason: `Invalid product or quantity (${item.productId}).`,
          allocations: [],
          boxesUsed: 0,
          totalUnits: 0,
        };
      }

      let remaining = qty;
      totalUnits += qty;
      const effBoxCap = this.getEffectiveBoxCapacity(prod.boxCapacity);

      // 1. Top up existing boxes of the same product with spare capacity
      for (const slot of simSlots) {
        if (remaining <= 0) break;
        if (slot.productId === prod.id && slot.quantity > 0 && slot.quantity < effBoxCap) {
          const room = effBoxCap - slot.quantity;
          const add = Math.min(room, remaining);
          slot.quantity += add;
          slot.maxCapacity = effBoxCap;
          remaining -= add;
          touchedSlotIds.add(slot.id);
          allocations.push({
            slotId: slot.id,
            productId: prod.id,
            addedQuantity: add,
            resultingQuantity: slot.quantity,
            maxCapacity: effBoxCap,
            isNewBox: false,
          });
        }
      }

      // 2. Place remaining units into empty warehouse slots (supports multiple boxes for large orders)
      for (const slot of simSlots) {
        if (remaining <= 0) break;
        if (!slot.productId || slot.quantity <= 0) {
          const add = Math.min(effBoxCap, remaining);
          slot.productId = prod.id;
          slot.quantity = add;
          slot.maxCapacity = effBoxCap;
          remaining -= add;
          touchedSlotIds.add(slot.id);
          allocations.push({
            slotId: slot.id,
            productId: prod.id,
            addedQuantity: add,
            resultingQuantity: slot.quantity,
            maxCapacity: effBoxCap,
            isNewBox: true,
          });
        }
      }

      if (remaining > 0) {
        return {
          canFit: false,
          reason: `Warehouse full: need space for ${remaining} more ${prod.name}. Stock shelves to free rack slots.`,
          allocations: [],
          boxesUsed: 0,
          totalUnits,
        };
      }
    }

    return {
      canFit: true,
      allocations,
      boxesUsed: touchedSlotIds.size,
      totalUnits,
    };
  }

  /**
   * Atomically commits a validated warehouse delivery plan into warehouse slots ONLY.
   * Never modifies shelf quantities or carried boxes. Triggers immediate 3D visual sync & save.
   */
  public commitWarehouseDelivery(
    allocations: WarehouseDeliveryAllocation[]
  ): { ok: boolean; slotsUpdated: string[]; totalUnitsAdded: number } {
    if (!Array.isArray(allocations) || allocations.length === 0) {
      return { ok: false, slotsUpdated: [], totalUnitsAdded: 0 };
    }

    // Re-verify every single target slot before mutating anything
    const staged = new Map<string, WarehouseBoxSlotState>();
    for (const [id, state] of this.warehouseStates.entries()) {
      staged.set(id, { ...state });
    }

    let totalUnitsAdded = 0;
    const slotsUpdated = new Set<string>();

    for (const alloc of allocations) {
      const slot = staged.get(alloc.slotId);
      const prod = getProductById(alloc.productId);
      if (!slot || !prod || alloc.addedQuantity <= 0) {
        return { ok: false, slotsUpdated: [], totalUnitsAdded: 0 };
      }

      if (slot.productId && slot.quantity > 0 && slot.productId !== prod.id) {
        return { ok: false, slotsUpdated: [], totalUnitsAdded: 0 };
      }

      const effBoxCap = this.getEffectiveBoxCapacity(prod.boxCapacity);
      const nextQty = slot.quantity + alloc.addedQuantity;
      if (nextQty > effBoxCap) {
        return { ok: false, slotsUpdated: [], totalUnitsAdded: 0 };
      }

      slot.productId = prod.id;
      slot.quantity = nextQty;
      slot.maxCapacity = effBoxCap;
      totalUnitsAdded += alloc.addedQuantity;
      slotsUpdated.add(slot.id);
    }

    // Commit staged map atomically
    this.warehouseStates = staged;
    this.notifyAndSave();

    return {
      ok: true,
      slotsUpdated: Array.from(slotsUpdated),
      totalUnitsAdded,
    };
  }

  // --- Part 6: Employee Stocking & Warehouse Organization Helpers (strict conservation) ---

  /**
   * Atomically withdraws up to `requestedQty` units of `productId` from a specific warehouse slot.
   * Never creates free products or negative quantities.
   */
  public takeFromWarehouseSlotForEmployee(
    slotId: string,
    productId: string,
    requestedQty: number
  ): number {
    const slot = this.warehouseStates.get(slotId);
    const cleanReq = Math.floor(requestedQty);
    if (!slot || slot.productId !== productId || slot.quantity <= 0 || cleanReq <= 0) {
      return 0;
    }

    const taken = Math.min(slot.quantity, cleanReq);
    slot.quantity -= taken;
    if (slot.quantity <= 0) {
      slot.quantity = 0;
      slot.productId = null;
    }
    this.notifyAndSave();
    return taken;
  }

  /**
   * Atomically transfers up to `availableQty` units carried by a Shelf Stocker onto a valid retail shelf slot.
   * Validates category, existing SKU, and max capacity strictly. Returns exact units stocked.
   */
  public restockShelfSlotFromEmployee(
    slotId: string,
    productId: string,
    availableQty: number
  ): number {
    const config = this.shelfConfigs.get(slotId);
    const state = this.shelfStates.get(slotId);
    const prod = getProductById(productId);
    const cleanQty = Math.floor(availableQty);
    if (!config || !state || !prod || cleanQty <= 0) return 0;

    if (!config.allowedCategories.includes(prod.category)) return 0;
    if (state.productId && state.quantity > 0 && state.productId !== prod.id) return 0;

    const slotCap = this.getEffectiveShelfCapacity(config, prod.maxShelfCapacity);
    state.maxCapacity = slotCap;
    const room = Math.max(0, slotCap - state.quantity);
    if (room <= 0) return 0;

    const transfer = Math.min(cleanQty, room);
    state.productId = prod.id;
    state.quantity += transfer;
    this.notifyAndSave();
    return transfer;
  }

  /**
   * Safely returns leftover units carried by an employee back into warehouse storage slots
   * (used when shelf fills before arrival, shift ends, or employee is reassigned/fired).
   */
  public returnStockToWarehouseForEmployee(productId: string, quantity: number): number {
    const prod = getProductById(productId);
    const cleanQty = Math.floor(quantity);
    if (!prod || cleanQty <= 0) return 0;

    const effBoxCap = this.getEffectiveBoxCapacity(prod.boxCapacity);
    let remaining = cleanQty;
    // 1. Top up same-product boxes first
    for (const slot of this.warehouseStates.values()) {
      if (remaining <= 0) break;
      if (slot.productId === prod.id && slot.quantity > 0 && slot.quantity < effBoxCap) {
        const room = effBoxCap - slot.quantity;
        const add = Math.min(room, remaining);
        slot.quantity += add;
        slot.maxCapacity = effBoxCap;
        remaining -= add;
      }
    }
    // 2. Place remaining into empty warehouse slots
    for (const slot of this.warehouseStates.values()) {
      if (remaining <= 0) break;
      if (!slot.productId || slot.quantity <= 0) {
        const add = Math.min(effBoxCap, remaining);
        slot.productId = prod.id;
        slot.quantity = add;
        slot.maxCapacity = effBoxCap;
        remaining -= add;
      }
    }

    const returned = cleanQty - remaining;
    if (returned > 0) {
      this.notifyAndSave();
    }
    return returned;
  }

  /**
   * Finds a real, stock-conserving warehouse organization move:
   * (1) Consolidate two partial boxes of the same SKU into one fuller box to free a rack slot, OR
   * (2) Move a box currently placed on the wrong category rack onto an empty slot on its home rack.
   */
  public findOrganizableWarehouseMove(
    reservedSlotIds: Set<string>
  ): {
    fromSlotId: string;
    toSlotId: string;
    productId: string;
    quantity: number;
    reason: 'consolidate' | 'relocate';
  } | null {
    const slots = Array.from(this.warehouseStates.values());

    // Priority 1: Consolidate two partial boxes of the same product
    const partialsByProduct = new Map<string, WarehouseBoxSlotState[]>();
    for (const slot of slots) {
      if (!slot.productId || slot.quantity <= 0 || reservedSlotIds.has(slot.id)) continue;
      const prod = getProductById(slot.productId);
      if (!prod || slot.quantity >= prod.boxCapacity) continue;
      const list = partialsByProduct.get(slot.productId) ?? [];
      list.push(slot);
      partialsByProduct.set(slot.productId, list);
    }

    for (const [productId, list] of partialsByProduct.entries()) {
      if (list.length < 2) continue;
      const prod = getProductById(productId);
      if (!prod) continue;
      // Sort ascending by quantity: move from smaller partial into fuller partial
      list.sort((a, b) => a.quantity - b.quantity);
      const fromSlot = list[0];
      const toSlot = list[list.length - 1];
      const room = prod.boxCapacity - toSlot.quantity;
      const moveQty = Math.min(fromSlot.quantity, room);
      if (moveQty > 0) {
        return {
          fromSlotId: fromSlot.id,
          toSlotId: toSlot.id,
          productId,
          quantity: moveQty,
          reason: 'consolidate',
        };
      }
    }

    // Priority 2: Relocate a misplaced box to its home category rack (r0: dairy/beverages, r1: pantry, r2: bakery/snacks)
    const homeRackPrefix = (category: string): string => {
      if (category === 'dairy' || category === 'beverages') return 'r0-';
      if (category === 'pantry') return 'r1-';
      return 'r2-';
    };

    for (const fromSlot of slots) {
      if (!fromSlot.productId || fromSlot.quantity <= 0 || reservedSlotIds.has(fromSlot.id)) {
        continue;
      }
      const prod = getProductById(fromSlot.productId);
      if (!prod) continue;
      const desiredPrefix = homeRackPrefix(prod.category);
      if (fromSlot.id.startsWith(desiredPrefix)) continue;

      const emptyHome = slots.find(
        (s) =>
          s.id.startsWith(desiredPrefix) &&
          (!s.productId || s.quantity <= 0) &&
          !reservedSlotIds.has(s.id)
      );
      if (emptyHome) {
        return {
          fromSlotId: fromSlot.id,
          toSlotId: emptyHome.id,
          productId: fromSlot.productId,
          quantity: fromSlot.quantity,
          reason: 'relocate',
        };
      }
    }

    return null;
  }

  /**
   * Places units carried by a Warehouse Worker directly into a target warehouse slot (consolidating or relocating).
   */
  public depositToWarehouseSlotForEmployee(
    slotId: string,
    productId: string,
    quantity: number
  ): number {
    const slot = this.warehouseStates.get(slotId);
    const prod = getProductById(productId);
    const cleanQty = Math.floor(quantity);
    if (!slot || !prod || cleanQty <= 0) return 0;

    if (slot.productId && slot.quantity > 0 && slot.productId !== prod.id) return 0;

    const effBoxCap = this.getEffectiveBoxCapacity(prod.boxCapacity);
    const room = Math.max(0, effBoxCap - slot.quantity);
    if (room <= 0) return 0;

    const added = Math.min(cleanQty, room);
    slot.productId = prod.id;
    slot.quantity += added;
    slot.maxCapacity = effBoxCap;
    this.notifyAndSave();
    return added;
  }

  /**
   * Resets inventory to default starter layout (useful for future New Game or recovery).
   */
  public resetInventory(): void {
    this.initDefaultInventory();
    this.notifyAndSave();
  }

  // --- Safe Local Persistence (never touches settings key) ---
  public saveToStorage(): void {
    try {
      const payload: InventorySaveData = {
        version: 1,
        savedAt: Date.now(),
        warehouseBoxes: this.getAllWarehouseStates(),
        shelfSlots: this.getAllShelfStates(),
        carriedBox: this.carriedBox,
      };
      window.localStorage.setItem(INVENTORY_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota / sandbox restrictions gracefully
    }
  }

  private tryRestoreFromStorage(): void {
    try {
      const raw = window.localStorage.getItem(INVENTORY_STORAGE_KEY);
      if (!raw) return;

      const parsed = JSON.parse(raw) as Partial<InventorySaveData>;
      if (!parsed || parsed.version !== 1) return;
      if (!Array.isArray(parsed.warehouseBoxes) || !Array.isArray(parsed.shelfSlots)) return;

      // Validate warehouse entries against known slot IDs and catalog products
      const nextWarehouse = new Map<string, WarehouseBoxSlotState>();
      for (const wc of this.warehouseConfigs.values()) {
        nextWarehouse.set(wc.id, {
          id: wc.id,
          productId: null,
          quantity: 0,
          maxCapacity: wc.maxCapacity,
        });
      }

      for (const entry of parsed.warehouseBoxes) {
        if (!entry || typeof entry.id !== 'string') continue;
        const target = nextWarehouse.get(entry.id);
        const qty =
          typeof entry.quantity === 'number' && Number.isFinite(entry.quantity)
            ? Math.max(0, Math.floor(entry.quantity))
            : 0;
        const prod = typeof entry.productId === 'string' ? getProductById(entry.productId) : undefined;

        if (!target) {
          // Preserve expansion warehouse slot saves until ExpansionManager activates those slots
          if (entry.id.startsWith('exp-wh-') && prod && qty > 0) {
            const savedCap =
              typeof entry.maxCapacity === 'number' && Number.isFinite(entry.maxCapacity)
                ? Math.floor(entry.maxCapacity)
                : prod.boxCapacity;
            const restoredCap = Math.max(prod.boxCapacity, Math.min(prod.boxCapacity + 18, savedCap));
            this.pendingSavedWarehouse.set(entry.id, {
              id: entry.id,
              productId: prod.id,
              quantity: Math.min(qty, restoredCap),
              maxCapacity: restoredCap,
            });
          }
          continue;
        }

        if (prod && qty > 0) {
          const savedCap =
            typeof entry.maxCapacity === 'number' && Number.isFinite(entry.maxCapacity)
              ? Math.floor(entry.maxCapacity)
              : prod.boxCapacity;
          const restoredCap = Math.max(prod.boxCapacity, Math.min(prod.boxCapacity + 18, savedCap));
          target.productId = prod.id;
          target.maxCapacity = restoredCap;
          target.quantity = Math.min(qty, restoredCap);
        } else {
          target.productId = null;
          target.quantity = 0;
        }
      }

      // Validate shelf entries against known slot IDs, categories, and capacities
      const nextShelves = new Map<string, ShelfSlotState>();
      for (const sc of this.shelfConfigs.values()) {
        nextShelves.set(sc.id, {
          slotId: sc.id,
          productId: null,
          quantity: 0,
          maxCapacity: sc.maxCapacity,
        });
      }

      for (const entry of parsed.shelfSlots) {
        if (!entry || typeof entry.slotId !== 'string') continue;
        const config = this.shelfConfigs.get(entry.slotId);
        const target = nextShelves.get(entry.slotId);
        const qty =
          typeof entry.quantity === 'number' && Number.isFinite(entry.quantity)
            ? Math.max(0, Math.floor(entry.quantity))
            : 0;
        const prod = typeof entry.productId === 'string' ? getProductById(entry.productId) : undefined;

        if (!config || !target) {
          // Preserve expansion shelf slot saves until ExpansionManager activates those slots
          if (entry.slotId.startsWith('exp-island-') && prod && qty > 0) {
            const savedCap =
              typeof entry.maxCapacity === 'number' && Number.isFinite(entry.maxCapacity)
                ? Math.floor(entry.maxCapacity)
                : prod.maxShelfCapacity;
            const restoredCap = Math.max(
              prod.maxShelfCapacity,
              Math.min(prod.maxShelfCapacity + 12, savedCap)
            );
            this.pendingSavedShelves.set(entry.slotId, {
              slotId: entry.slotId,
              productId: prod.id,
              quantity: Math.min(qty, restoredCap),
              maxCapacity: restoredCap,
            });
          }
          continue;
        }

        if (prod && qty > 0 && config.allowedCategories.includes(prod.category)) {
          const baseCap = Math.min(config.maxCapacity, prod.maxShelfCapacity);
          const savedCap =
            typeof entry.maxCapacity === 'number' && Number.isFinite(entry.maxCapacity)
              ? Math.floor(entry.maxCapacity)
              : baseCap;
          const cap = Math.max(baseCap, Math.min(baseCap + 12, savedCap));
          target.productId = prod.id;
          target.maxCapacity = cap;
          target.quantity = Math.min(qty, cap);
        } else {
          target.productId = null;
          target.quantity = 0;
        }
      }

      // Validate carried box
      let nextCarried: CarriedBoxState | null = null;
      if (parsed.carriedBox && typeof parsed.carriedBox === 'object') {
        const cb = parsed.carriedBox;
        const prod = typeof cb.productId === 'string' ? getProductById(cb.productId) : undefined;
        const qty =
          typeof cb.quantity === 'number' && Number.isFinite(cb.quantity)
            ? Math.max(0, Math.floor(cb.quantity))
            : 0;
        if (prod && qty > 0) {
          nextCarried = {
            productId: prod.id,
            quantity: Math.min(qty, prod.boxCapacity),
            maxQuantity: prod.boxCapacity,
            sourceSlotId:
              typeof cb.sourceSlotId === 'string' && this.warehouseConfigs.has(cb.sourceSlotId)
                ? cb.sourceSlotId
                : null,
          };
        }
      }

      this.warehouseStates = nextWarehouse;
      this.shelfStates = nextShelves;
      this.carriedBox = nextCarried;
    } catch {
      // Corrupted JSON or invalid structure -> keep clean default inventory
    }
  }
}
