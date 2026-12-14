import { getProductById } from '../products/ProductCatalog';
import type { InventoryManager } from '../inventory/InventoryManager';
import type { CleanlinessManager, LitterItem } from './CleanlinessManager';
import type {
  CheckoutMode,
  CleanlinessSnapshot,
  CustomerStatsSnapshot,
  EmployeeRecord,
  ManagerRecommendation,
  ShelfSlotConfig,
} from '../types';

export interface RestockTaskClaim {
  shelfSlotId: string;
  warehouseSlotId: string;
  productId: string;
  neededQty: number;
}

export interface WarehouseOrganizeClaim {
  fromSlotId: string;
  toSlotId: string;
  productId: string;
  quantity: number;
  reason: 'consolidate' | 'relocate';
}

/**
 * Coordinates non-conflicting task reservations across all hired employees
 * (cashier lane ownership, shelf/warehouse restocking locks, litter reservations)
 * and generates live Store Manager recommendations using real store state.
 */
export class EmployeeTaskManager {
  private activeCashierId: string | null = null;
  private reservedShelfSlots = new Map<string, string>(); // shelfSlotId -> employeeId
  private reservedWarehouseSlots = new Map<string, string>(); // warehouseSlotId -> employeeId
  private reservedLitterIds = new Map<string, string>(); // litterId -> employeeId

  public releaseAllForEmployee(employeeId: string): void {
    if (this.activeCashierId === employeeId) {
      this.activeCashierId = null;
    }
    for (const [k, v] of this.reservedShelfSlots.entries()) {
      if (v === employeeId) this.reservedShelfSlots.delete(k);
    }
    for (const [k, v] of this.reservedWarehouseSlots.entries()) {
      if (v === employeeId) this.reservedWarehouseSlots.delete(k);
    }
    for (const [k, v] of this.reservedLitterIds.entries()) {
      if (v === employeeId) this.reservedLitterIds.delete(k);
    }
  }

  public releaseWarehouseSlot(slotId: string, employeeId: string): void {
    if (this.reservedWarehouseSlots.get(slotId) === employeeId) {
      this.reservedWarehouseSlots.delete(slotId);
    }
  }

  public releaseShelfSlot(slotId: string, employeeId: string): void {
    if (this.reservedShelfSlots.get(slotId) === employeeId) {
      this.reservedShelfSlots.delete(slotId);
    }
  }

  public releaseLitter(litterId: string, employeeId: string): void {
    if (this.reservedLitterIds.get(litterId) === employeeId) {
      this.reservedLitterIds.delete(litterId);
    }
  }

  public claimCashierSlot(employeeId: string): boolean {
    if (this.activeCashierId === null || this.activeCashierId === employeeId) {
      this.activeCashierId = employeeId;
      return true;
    }
    return false;
  }

  public getActiveCashierId(): string | null {
    return this.activeCashierId;
  }

  /**
   * Finds the highest-priority low-stock or empty retail shelf that has REAL matching
   * stock available in an unreserved warehouse box. Prevents multiple stockers from conflicting.
   */
  public claimRestockTask(
    employeeId: string,
    inventory: InventoryManager,
    shelfConfigs: ShelfSlotConfig[],
    restockThresholdRatio = 0.8
  ): RestockTaskClaim | null {
    const warehouseStates = inventory.getAllWarehouseStates();

    // Helper: locate an unreserved warehouse slot holding `productId`
    const findWarehouseSource = (productId: string): { id: string; quantity: number } | null => {
      let best: { id: string; quantity: number } | null = null;
      for (const wb of warehouseStates) {
        if (wb.productId !== productId || wb.quantity <= 0) continue;
        if (this.reservedWarehouseSlots.has(wb.id)) continue;
        if (!best || wb.quantity > best.quantity) {
          best = { id: wb.id, quantity: wb.quantity };
        }
      }
      return best;
    };

    // Priority 1: Existing partially-stocked shelves below 75% capacity (lowest ratio first)
    const partialCandidates: Array<{
      shelfSlotId: string;
      warehouseSlotId: string;
      productId: string;
      neededQty: number;
      fillRatio: number;
    }> = [];

    for (const cfg of shelfConfigs) {
      if (this.reservedShelfSlots.has(cfg.id)) continue;
      const st = inventory.getShelfSlotState(cfg.id);
      if (!st || !st.productId || st.quantity <= 0) continue;
      const prod = getProductById(st.productId);
      if (!prod) continue;
      const cap = inventory.getEffectiveShelfCapacity(cfg, prod.maxShelfCapacity);
      const room = cap - st.quantity;
      if (room <= 0) continue;
      const ratio = st.quantity / Math.max(1, cap);
      if (ratio >= restockThresholdRatio) continue;

      const source = findWarehouseSource(prod.id);
      if (!source) continue;

      partialCandidates.push({
        shelfSlotId: cfg.id,
        warehouseSlotId: source.id,
        productId: prod.id,
        neededQty: Math.min(room, source.quantity, inventory.getEffectiveBoxCapacity(prod.boxCapacity)),
        fillRatio: ratio,
      });
    }

    if (partialCandidates.length > 0) {
      partialCandidates.sort((a, b) => a.fillRatio - b.fillRatio);
      const best = partialCandidates[0];
      this.reservedShelfSlots.set(best.shelfSlotId, employeeId);
      this.reservedWarehouseSlots.set(best.warehouseSlotId, employeeId);
      return {
        shelfSlotId: best.shelfSlotId,
        warehouseSlotId: best.warehouseSlotId,
        productId: best.productId,
        neededQty: best.neededQty,
      };
    }

    // Priority 2: Empty shelves matching products currently in warehouse that have ZERO or low shelf coverage
    const shelfCoverage = new Map<string, number>();
    for (const st of inventory.getAllShelfStates()) {
      if (st.productId && st.quantity > 0) {
        shelfCoverage.set(st.productId, (shelfCoverage.get(st.productId) || 0) + st.quantity);
      }
    }

    let bestEmpty: {
      shelfSlotId: string;
      warehouseSlotId: string;
      productId: string;
      neededQty: number;
      coverage: number;
    } | null = null;

    for (const cfg of shelfConfigs) {
      if (this.reservedShelfSlots.has(cfg.id)) continue;
      const st = inventory.getShelfSlotState(cfg.id);
      if (!st || (st.productId && st.quantity > 0)) continue;

      for (const wb of warehouseStates) {
        if (!wb.productId || wb.quantity <= 0 || this.reservedWarehouseSlots.has(wb.id)) continue;
        const prod = getProductById(wb.productId);
        if (!prod || !cfg.allowedCategories.includes(prod.category)) continue;

        const cov = shelfCoverage.get(prod.id) || 0;
        // Prefer filling products that aren't displayed on shelves yet
        if (cov >= prod.maxShelfCapacity * 2) continue;

        const cap = inventory.getEffectiveShelfCapacity(cfg, prod.maxShelfCapacity);
        const neededQty = Math.min(cap, wb.quantity);
        if (neededQty <= 0) continue;

        if (!bestEmpty || cov < bestEmpty.coverage) {
          bestEmpty = {
            shelfSlotId: cfg.id,
            warehouseSlotId: wb.id,
            productId: prod.id,
            neededQty,
            coverage: cov,
          };
        }
      }
    }

    if (bestEmpty) {
      this.reservedShelfSlots.set(bestEmpty.shelfSlotId, employeeId);
      this.reservedWarehouseSlots.set(bestEmpty.warehouseSlotId, employeeId);
      return {
        shelfSlotId: bestEmpty.shelfSlotId,
        warehouseSlotId: bestEmpty.warehouseSlotId,
        productId: bestEmpty.productId,
        neededQty: bestEmpty.neededQty,
      };
    }

    return null;
  }

  /**
   * Claims a real, non-conflicting warehouse organization move (consolidate partials or relocate to home rack).
   */
  public claimWarehouseOrganizeTask(
    employeeId: string,
    inventory: InventoryManager
  ): WarehouseOrganizeClaim | null {
    const reserved = new Set<string>(this.reservedWarehouseSlots.keys());
    const move = inventory.findOrganizableWarehouseMove(reserved);
    if (!move) return null;

    this.reservedWarehouseSlots.set(move.fromSlotId, employeeId);
    this.reservedWarehouseSlots.set(move.toSlotId, employeeId);
    return move;
  }

  /**
   * Claims the nearest unreserved floor litter item for a Cleaner.
   */
  public claimLitterTask(
    employeeId: string,
    x: number,
    z: number,
    cleanliness: CleanlinessManager
  ): LitterItem | null {
    const reserved = new Set<string>(this.reservedLitterIds.keys());
    const item = cleanliness.findNearestAvailableLitter(x, z, reserved);
    if (!item) return null;
    this.reservedLitterIds.set(item.id, employeeId);
    return item;
  }

  /**
   * Produces real-time Store Manager recommendations without creating money, stock, or transactions.
   */
  public generateManagerRecommendations(params: {
    employees: EmployeeRecord[];
    inventory: InventoryManager;
    shelfConfigs: ShelfSlotConfig[];
    customerStats: CustomerStatsSnapshot;
    cleanliness: CleanlinessSnapshot;
    checkoutMode: CheckoutMode;
  }): ManagerRecommendation[] {
    const { employees, inventory, shelfConfigs, customerStats, cleanliness, checkoutMode } = params;
    const recs: ManagerRecommendation[] = [];

    // 1. Checkout Queue Monitoring
    const activeCashiers = employees.filter(
      (e) =>
        (e.assignedTask === 'CHECKOUT' || (e.assignedTask === 'AUTO' && e.role === 'CASHIER')) &&
        e.state !== 'OFF_DUTY' &&
        e.state !== 'BREAK'
    );

    if (customerStats.waitingCount > 0 && checkoutMode === 'manual') {
      recs.push({
        id: 'rec-manual-mode',
        severity: 'medium',
        title: `${customerStats.waitingCount} customer(s) waiting in Manual Checkout mode`,
        detail: 'Switch Checkout Mode to Auto or serve Lane 01 manually to keep queue flowing.',
      });
    } else if (customerStats.waitingCount >= 1 && activeCashiers.length === 0) {
      const idleEmp = employees.find((e) => e.state === 'IDLE');
      recs.push({
        id: 'rec-need-cashier',
        severity: 'high',
        title: `Checkout queue building (${customerStats.waitingCount} waiting)`,
        detail: idleEmp
          ? `Assign ${idleEmp.name} to Checkout or hire an on-duty Cashier.`
          : 'Hire a Cashier on the current shift to automate Checkout Lane 01.',
        suggestedEmployeeId: idleEmp?.id,
        suggestedTask: idleEmp ? 'CHECKOUT' : undefined,
      });
    }

    // 2. Low-Stock Shelf Detection
    let lowShelfCount = 0;
    let emptyCatalogProducts = 0;
    const summaries = inventory.getStockSummaries();
    for (const s of summaries) {
      if (s.shelfQuantity === 0 && s.warehouseQuantity > 0) {
        emptyCatalogProducts += 1;
      }
    }
    for (const cfg of shelfConfigs) {
      const st = inventory.getShelfSlotState(cfg.id);
      if (st && st.productId && st.quantity > 0 && st.quantity <= 2) {
        lowShelfCount += 1;
      }
    }

    if (emptyCatalogProducts > 0 || lowShelfCount >= 2) {
      const idleOrNonStocker = employees.find(
        (e) =>
          e.state === 'IDLE' &&
          e.role !== 'CASHIER' &&
          e.assignedTask !== 'RESTOCK_SHELVES'
      );
      recs.push({
        id: 'rec-low-stock',
        severity: emptyCatalogProducts >= 4 ? 'high' : 'medium',
        title: `${emptyCatalogProducts} warehouse product(s) missing from shelves`,
        detail: `${lowShelfCount} shelf bay(s) running critically low. Assign a Shelf Stocker to refill aisles.`,
        suggestedEmployeeId: idleOrNonStocker?.id,
        suggestedTask: idleOrNonStocker ? 'RESTOCK_SHELVES' : undefined,
      });
    }

    // 3. Cleanliness Monitoring
    if (cleanliness.litterCount >= 2 || cleanliness.score < 85) {
      const activeCleaner = employees.find(
        (e) =>
          (e.assignedTask === 'CLEAN_STORE' || (e.assignedTask === 'AUTO' && e.role === 'CLEANER')) &&
          e.state !== 'OFF_DUTY' &&
          e.state !== 'BREAK'
      );
      if (!activeCleaner) {
        const idleEmp = employees.find((e) => e.state === 'IDLE');
        recs.push({
          id: 'rec-cleanliness',
          severity: cleanliness.score < 70 ? 'high' : 'medium',
          title: `Store cleanliness dropped to ${cleanliness.score}% (${cleanliness.litterCount} litter)`,
          detail: idleEmp
            ? `Assign ${idleEmp.name} to Clean Store or hire a Cleaner.`
            : 'Hire a Cleaner to sweep up customer litter across aisles.',
          suggestedEmployeeId: idleEmp?.id,
          suggestedTask: idleEmp ? 'CLEAN_STORE' : undefined,
        });
      }
    }

    // 4. Idle / Unassigned Employees
    const idleStaff = employees.filter((e) => e.state === 'IDLE');
    if (idleStaff.length > 0 && recs.length < 4) {
      recs.push({
        id: 'rec-idle-staff',
        severity: 'info',
        title: `${idleStaff.length} employee(s) currently idle`,
        detail: `${idleStaff.map((e) => e.name).join(', ')} ready for reassignment or next workload.`,
      });
    }

    if (recs.length === 0) {
      recs.push({
        id: 'rec-all-good',
        severity: 'info',
        title: 'Store operations running smoothly',
        detail: 'Shelves, checkout lane, and floor cleanliness are well-balanced.',
      });
    }

    return recs;
  }
}
