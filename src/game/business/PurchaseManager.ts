import { getProductById } from '../products/ProductCatalog';
import type { InventoryManager } from '../inventory/InventoryManager';
import type { TransactionManager } from '../checkout/TransactionManager';
import type { SupplierManager } from './SupplierManager';
import type {
  DeliveryRecord,
  PurchaseCartItem,
  PurchaseCartSnapshot,
  PurchaseOrderItemRecord,
  PurchaseOrderRecord,
} from '../types';

export const PURCHASES_STORAGE_KEY = 'supermarket_sim_purchases_v1';
const MAX_STORED_ORDERS = 150;

interface PurchasesSaveData {
  version: 1;
  savedAt: number;
  nextOrderSeq: number;
  nextDeliverySeq: number;
  orders: PurchaseOrderRecord[];
  deliveries: DeliveryRecord[];
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

function isValidNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

export interface PurchaseConfirmResult {
  ok: boolean;
  message: string;
  order?: PurchaseOrderRecord;
  delivery?: DeliveryRecord;
}

/**
 * Manages supplier purchase carts, atomic order confirmation, warehouse delivery placement,
 * duplicate-order prevention, and persistent purchase/delivery history.
 * Ready for future delayed delivery trucks or automated restocking orders (Part 6).
 */
export class PurchaseManager {
  private supplierManager: SupplierManager;
  private inventoryManager: InventoryManager;
  private transactionManager: TransactionManager;

  private activeSupplierId: string;
  /** Per-supplier shopping carts: supplierId -> (productId -> quantity) */
  private carts = new Map<string, Map<string, number>>();

  private nextOrderSeq = 1;
  private nextDeliverySeq = 1;
  private orders: PurchaseOrderRecord[] = [];
  private deliveries: DeliveryRecord[] = [];
  private processedOrderIds = new Set<string>();
  private latestDelivery: DeliveryRecord | null = null;
  private isConfirming = false;

  private listeners = new Set<() => void>();

  constructor(
    supplierManager: SupplierManager,
    inventoryManager: InventoryManager,
    transactionManager: TransactionManager
  ) {
    this.supplierManager = supplierManager;
    this.inventoryManager = inventoryManager;
    this.transactionManager = transactionManager;
    this.activeSupplierId = supplierManager.getDefaultSupplierId();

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

  public getActiveSupplierId(): string {
    return this.activeSupplierId;
  }

  public setActiveSupplier(supplierId: string): void {
    if (!this.supplierManager.getSupplierById(supplierId)) return;
    if (this.activeSupplierId !== supplierId) {
      this.activeSupplierId = supplierId;
      this.notify();
    }
  }

  private getOrCreateCart(supplierId: string): Map<string, number> {
    let cart = this.carts.get(supplierId);
    if (!cart) {
      cart = new Map<string, number>();
      this.carts.set(supplierId, cart);
    }
    return cart;
  }

  public addToCart(
    supplierId: string,
    productId: string,
    quantity: number
  ): { ok: boolean; message: string } {
    const supplier = this.supplierManager.getSupplierById(supplierId);
    const offering = this.supplierManager.getOffering(supplierId, productId);
    const product = getProductById(productId);
    const cleanQty = Math.floor(quantity);

    if (!supplier || !offering || !product) {
      return { ok: false, message: 'Product is not supplied by this vendor.' };
    }
    if (!Number.isFinite(cleanQty) || cleanQty <= 0) {
      return { ok: false, message: 'Order quantity must be greater than zero.' };
    }

    const cart = this.getOrCreateCart(supplierId);
    const existing = cart.get(productId) || 0;
    const nextQty = Math.min(200, existing + cleanQty);
    cart.set(productId, nextQty);

    this.activeSupplierId = supplierId;
    this.notify();
    return {
      ok: true,
      message: `Added ${cleanQty}× ${product.name} to ${supplier.name} cart (${nextQty} total).`,
    };
  }

  public updateCartQuantity(supplierId: string, productId: string, quantity: number): void {
    const offering = this.supplierManager.getOffering(supplierId, productId);
    if (!offering) return;

    const cart = this.getOrCreateCart(supplierId);
    const cleanQty = Math.floor(quantity);
    if (!Number.isFinite(cleanQty) || cleanQty <= 0) {
      cart.delete(productId);
    } else {
      cart.set(productId, Math.min(200, cleanQty));
    }
    this.notify();
  }

  public removeFromCart(supplierId: string, productId: string): void {
    const cart = this.carts.get(supplierId);
    if (!cart || !cart.has(productId)) return;
    cart.delete(productId);
    this.notify();
  }

  public clearCart(supplierId: string): void {
    const cart = this.carts.get(supplierId);
    if (!cart || cart.size === 0) return;
    cart.clear();
    this.notify();
  }

  public getTotalCartUnitsAllSuppliers(): number {
    let total = 0;
    for (const cart of this.carts.values()) {
      for (const qty of cart.values()) {
        total += qty;
      }
    }
    return total;
  }

  public getCartSnapshot(supplierId = this.activeSupplierId): PurchaseCartSnapshot {
    const supplier =
      this.supplierManager.getSupplierById(supplierId) ??
      this.supplierManager.getSuppliers()[0];

    const cart = this.carts.get(supplier.id);
    const items: PurchaseCartItem[] = [];
    const minOrderViolations: string[] = [];
    let totalUnits = 0;
    let totalCost = 0;

    if (cart) {
      for (const [productId, quantity] of cart.entries()) {
        if (quantity <= 0) continue;
        const offering = this.supplierManager.getOffering(supplier.id, productId);
        const product = getProductById(productId);
        if (!offering || !product) continue;

        const subtotal = roundCurrency(offering.wholesalePrice * quantity);
        items.push({
          productId,
          productName: product.name,
          wholesalePrice: offering.wholesalePrice,
          minOrderQuantity: offering.minOrderQuantity,
          quantity,
          subtotal,
        });
        totalUnits += quantity;
        totalCost = roundCurrency(totalCost + subtotal);

        if (quantity < offering.minOrderQuantity) {
          minOrderViolations.push(
            `${product.name} requires a minimum order of ${offering.minOrderQuantity} units.`
          );
        }
      }
    }

    const availableMoney = this.transactionManager.getMoney();
    const hasSufficientFunds = totalCost <= availableMoney;

    const warehousePlan =
      items.length > 0
        ? this.inventoryManager.planWarehouseDelivery(
            items.map((i) => ({ productId: i.productId, quantity: i.quantity }))
          )
        : {
            canFit: false,
            reason: 'Your purchase cart is empty.',
            allocations: [],
            boxesUsed: 0,
            totalUnits: 0,
          };

    let blockReason: string | null = null;
    if (items.length === 0) {
      blockReason = 'Add products from a supplier to place an order.';
    } else if (minOrderViolations.length > 0) {
      blockReason = minOrderViolations[0];
    } else if (!hasSufficientFunds) {
      blockReason = `Insufficient funds: need $${totalCost.toFixed(2)}, have $${availableMoney.toFixed(2)}.`;
    } else if (!warehousePlan.canFit) {
      blockReason = warehousePlan.reason ?? 'Insufficient warehouse space for this delivery.';
    }

    return {
      supplierId: supplier.id,
      supplierName: supplier.name,
      items,
      totalUnits,
      totalCost,
      availableMoney,
      hasSufficientFunds,
      minOrderViolations,
      warehousePlan,
      canConfirm: blockReason === null,
      blockReason,
    };
  }

  /**
   * Atomically validates funds + warehouse capacity, deducts funds, commits stock to
   * warehouse delivery boxes ONLY, and records both PurchaseOrderRecord & DeliveryRecord.
   */
  public confirmPurchase(
    supplierId: string,
    day: number,
    formattedTime: string
  ): PurchaseConfirmResult {
    if (this.isConfirming) {
      return { ok: false, message: 'Purchase confirmation already in progress.' };
    }
    this.isConfirming = true;

    try {
      const snapshot = this.getCartSnapshot(supplierId);
      if (!snapshot.canConfirm || snapshot.items.length === 0) {
        return {
          ok: false,
          message: snapshot.blockReason ?? 'Unable to confirm purchase order.',
        };
      }

      if (snapshot.totalCost <= 0) {
        return { ok: false, message: 'Order total must be greater than $0.00.' };
      }

      // Generate unique PO & Delivery IDs with duplicate guard
      const orderId = `PO-${String(this.nextOrderSeq).padStart(4, '0')}`;
      if (this.processedOrderIds.has(orderId)) {
        return { ok: false, message: 'Duplicate purchase order detected.' };
      }
      const deliveryId = `DEL-${String(this.nextDeliverySeq).padStart(4, '0')}`;

      // Re-run dry-run delivery plan immediately prior to money deduction
      const freshPlan = this.inventoryManager.planWarehouseDelivery(
        snapshot.items.map((i) => ({ productId: i.productId, quantity: i.quantity }))
      );
      if (!freshPlan.canFit || freshPlan.allocations.length === 0) {
        return {
          ok: false,
          message: freshPlan.reason ?? 'Warehouse does not have enough space for this delivery.',
        };
      }

      // Step 1: Deduct money atomically (blocks negative balance)
      const deducted = this.transactionManager.spendMoney(snapshot.totalCost);
      if (!deducted) {
        return {
          ok: false,
          message: `Insufficient balance ($${this.transactionManager.getMoney().toFixed(2)}) for $${snapshot.totalCost.toFixed(2)} order.`,
        };
      }

      // Step 2: Commit warehouse delivery atomically (rollback funds if anything fails)
      const commit = this.inventoryManager.commitWarehouseDelivery(freshPlan.allocations);
      if (!commit.ok) {
        this.transactionManager.refundMoney(snapshot.totalCost);
        return {
          ok: false,
          message: 'Warehouse delivery failed — payment was refunded in full.',
        };
      }

      // Step 3: Persist immutable PO & Delivery records and clear cart
      const now = Date.now();
      const orderItems: PurchaseOrderItemRecord[] = snapshot.items.map((i) => ({
        productId: i.productId,
        productName: i.productName,
        quantity: i.quantity,
        unitPrice: i.wholesalePrice,
        lineTotal: i.subtotal,
      }));

      const order: PurchaseOrderRecord = {
        id: orderId,
        supplierId: snapshot.supplierId,
        supplierName: snapshot.supplierName,
        day,
        timestamp: now,
        formattedTime,
        items: orderItems,
        totalUnits: snapshot.totalUnits,
        totalCost: snapshot.totalCost,
        status: 'completed',
        deliveryId,
      };

      const delivery: DeliveryRecord = {
        id: deliveryId,
        orderId,
        supplierId: snapshot.supplierId,
        supplierName: snapshot.supplierName,
        day,
        timestamp: now,
        formattedTime,
        items: orderItems.map((i) => ({ ...i })),
        receivedQuantity: commit.totalUnitsAdded,
        totalCost: snapshot.totalCost,
        boxesPlaced: commit.slotsUpdated.length,
        status: 'delivered',
      };

      this.nextOrderSeq += 1;
      this.nextDeliverySeq += 1;
      this.processedOrderIds.add(orderId);

      this.orders.unshift(order);
      if (this.orders.length > MAX_STORED_ORDERS) {
        this.orders.length = MAX_STORED_ORDERS;
      }

      this.deliveries.unshift(delivery);
      if (this.deliveries.length > MAX_STORED_ORDERS) {
        this.deliveries.length = MAX_STORED_ORDERS;
      }

      this.carts.get(snapshot.supplierId)?.clear();
      this.latestDelivery = delivery;

      this.saveToStorage();
      this.notify();

      return {
        ok: true,
        message: `Order ${orderId} delivered! +${commit.totalUnitsAdded} units placed in warehouse.`,
        order,
        delivery,
      };
    } finally {
      this.isConfirming = false;
    }
  }

  public getLatestDelivery(): DeliveryRecord | null {
    return this.latestDelivery
      ? {
          ...this.latestDelivery,
          items: this.latestDelivery.items.map((i) => ({ ...i })),
        }
      : null;
  }

  public dismissLatestDelivery(): void {
    if (this.latestDelivery !== null) {
      this.latestDelivery = null;
      this.notify();
    }
  }

  public getPurchaseOrders(): PurchaseOrderRecord[] {
    return this.orders.map((o) => ({
      ...o,
      items: o.items.map((i) => ({ ...i })),
    }));
  }

  public getDeliveries(): DeliveryRecord[] {
    return this.deliveries.map((d) => ({
      ...d,
      items: d.items.map((i) => ({ ...i })),
    }));
  }

  public getDayPurchasesTotal(day: number): number {
    return roundCurrency(
      this.orders.filter((o) => o.day === day).reduce((sum, o) => sum + o.totalCost, 0)
    );
  }

  public getAllTimePurchasesTotal(): number {
    return roundCurrency(this.orders.reduce((sum, o) => sum + o.totalCost, 0));
  }

  private saveToStorage(): void {
    try {
      const payload: PurchasesSaveData = {
        version: 1,
        savedAt: Date.now(),
        nextOrderSeq: this.nextOrderSeq,
        nextDeliverySeq: this.nextDeliverySeq,
        orders: this.orders,
        deliveries: this.deliveries,
      };
      window.localStorage.setItem(PURCHASES_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota / sandbox restrictions gracefully
    }
  }

  private loadFromStorage(): void {
    try {
      const raw = window.localStorage.getItem(PURCHASES_STORAGE_KEY);
      if (!raw) return;

      const parsed = JSON.parse(raw) as Partial<PurchasesSaveData>;
      if (!parsed || parsed.version !== 1) return;

      this.nextOrderSeq =
        isValidNumber(parsed.nextOrderSeq) && parsed.nextOrderSeq >= 1
          ? Math.floor(parsed.nextOrderSeq)
          : 1;
      this.nextDeliverySeq =
        isValidNumber(parsed.nextDeliverySeq) && parsed.nextDeliverySeq >= 1
          ? Math.floor(parsed.nextDeliverySeq)
          : 1;

      this.orders = [];
      this.processedOrderIds.clear();
      if (Array.isArray(parsed.orders)) {
        for (const o of parsed.orders) {
          if (
            o &&
            typeof o.id === 'string' &&
            typeof o.supplierId === 'string' &&
            typeof o.supplierName === 'string' &&
            isValidNumber(o.totalCost) &&
            Array.isArray(o.items) &&
            !this.processedOrderIds.has(o.id)
          ) {
            this.processedOrderIds.add(o.id);
            this.orders.push({
              id: o.id,
              supplierId: o.supplierId,
              supplierName: o.supplierName,
              day: isValidNumber(o.day) ? Math.max(1, Math.floor(o.day)) : 1,
              timestamp: isValidNumber(o.timestamp) ? o.timestamp : Date.now(),
              formattedTime: typeof o.formattedTime === 'string' ? o.formattedTime : '08:00 AM',
              items: o.items.filter(
                (i) =>
                  i &&
                  typeof i.productId === 'string' &&
                  typeof i.productName === 'string' &&
                  isValidNumber(i.quantity) &&
                  isValidNumber(i.unitPrice)
              ),
              totalUnits: isValidNumber(o.totalUnits) ? Math.max(0, Math.floor(o.totalUnits)) : 0,
              totalCost: roundCurrency(Math.max(0, o.totalCost)),
              status: 'completed',
              deliveryId: typeof o.deliveryId === 'string' ? o.deliveryId : '',
            });
          }
        }
      }

      this.deliveries = [];
      if (Array.isArray(parsed.deliveries)) {
        for (const d of parsed.deliveries) {
          if (
            d &&
            typeof d.id === 'string' &&
            typeof d.orderId === 'string' &&
            typeof d.supplierName === 'string' &&
            Array.isArray(d.items)
          ) {
            this.deliveries.push({
              id: d.id,
              orderId: d.orderId,
              supplierId: typeof d.supplierId === 'string' ? d.supplierId : '',
              supplierName: d.supplierName,
              day: isValidNumber(d.day) ? Math.max(1, Math.floor(d.day)) : 1,
              timestamp: isValidNumber(d.timestamp) ? d.timestamp : Date.now(),
              formattedTime: typeof d.formattedTime === 'string' ? d.formattedTime : '08:00 AM',
              items: d.items.filter(
                (i) =>
                  i &&
                  typeof i.productId === 'string' &&
                  typeof i.productName === 'string' &&
                  isValidNumber(i.quantity) &&
                  isValidNumber(i.unitPrice)
              ),
              receivedQuantity: isValidNumber(d.receivedQuantity)
                ? Math.max(0, Math.floor(d.receivedQuantity))
                : 0,
              totalCost: isValidNumber(d.totalCost) ? roundCurrency(Math.max(0, d.totalCost)) : 0,
              boxesPlaced: isValidNumber(d.boxesPlaced) ? Math.max(0, Math.floor(d.boxesPlaced)) : 0,
              status:
                d.status === 'delivered' || d.status === 'in_transit' || d.status === 'cancelled'
                  ? d.status
                  : 'delivered',
            });
          }
        }
      }

      if (this.nextOrderSeq <= this.orders.length) {
        this.nextOrderSeq = this.orders.length + 1;
      }
      if (this.nextDeliverySeq <= this.deliveries.length) {
        this.nextDeliverySeq = this.deliveries.length + 1;
      }
    } catch {
      // Corrupted JSON -> start with clean purchase history without affecting other saved systems
      this.orders = [];
      this.deliveries = [];
      this.processedOrderIds.clear();
    }
  }
}
