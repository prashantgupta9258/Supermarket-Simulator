import { getProductById } from '../products/ProductCatalog';
import type {
  BillingLineItem,
  CheckoutBillSnapshot,
  CustomerBasketItem,
  ScannableBeltItem,
  TransactionLineRecord,
} from '../types';

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Pure billing and barcode-scan tracking engine for an active customer checkout session.
 * Uses authoritative ProductCatalog definitions and prevents duplicate scanning of any unit.
 */
export class BillingSystem {
  private transactionId = '';
  private customerId = '';
  private customerName = '';
  private beltItems: ScannableBeltItem[] = [];
  private scannedUnitIds = new Set<string>();
  private discountRate = 0;

  public startBill(
    transactionId: string,
    customerId: string,
    customerName: string,
    basketItems: CustomerBasketItem[],
    discountRate = 0
  ): void {
    this.transactionId = transactionId;
    this.customerId = customerId;
    this.customerName = customerName;
    this.discountRate = Math.max(0, Math.min(0.5, discountRate));
    this.scannedUnitIds.clear();
    this.beltItems = [];

    let unitSeq = 0;
    for (const entry of basketItems) {
      const product = getProductById(entry.productId);
      if (!product || entry.quantity <= 0) continue;
      for (let i = 0; i < entry.quantity; i++) {
        unitSeq += 1;
        this.beltItems.push({
          unitId: `${transactionId}-u${unitSeq}`,
          productId: product.id,
          productName: product.name,
          unitPrice: product.sellingPrice,
          scanned: false,
        });
      }
    }
  }

  public clear(): void {
    this.transactionId = '';
    this.customerId = '';
    this.customerName = '';
    this.beltItems = [];
    this.scannedUnitIds.clear();
    this.discountRate = 0;
  }

  public hasActiveBill(): boolean {
    return this.transactionId.length > 0 && this.beltItems.length > 0;
  }

  public getTransactionId(): string {
    return this.transactionId;
  }

  public getCustomerId(): string {
    return this.customerId;
  }

  public getCustomerName(): string {
    return this.customerName;
  }

  public getNextUnscannedItem(): ScannableBeltItem | null {
    return this.beltItems.find((item) => !item.scanned) ?? null;
  }

  /**
   * Scans a single unscanned product unit. Strictly prevents duplicate scanning.
   */
  public scanUnit(unitId: string): ScannableBeltItem | null {
    if (!unitId || this.scannedUnitIds.has(unitId)) {
      return null;
    }
    const target = this.beltItems.find((item) => item.unitId === unitId);
    if (!target || target.scanned) {
      return null;
    }
    target.scanned = true;
    this.scannedUnitIds.add(unitId);
    return target;
  }

  public scanNext(): ScannableBeltItem | null {
    const next = this.getNextUnscannedItem();
    if (!next) return null;
    return this.scanUnit(next.unitId);
  }

  public isAllScanned(): boolean {
    return this.beltItems.length > 0 && this.scannedUnitIds.size === this.beltItems.length;
  }

  public getLineItems(): BillingLineItem[] {
    const grouped = new Map<string, BillingLineItem>();
    for (const unit of this.beltItems) {
      let row = grouped.get(unit.productId);
      if (!row) {
        row = {
          productId: unit.productId,
          productName: unit.productName,
          quantity: 0,
          scannedQuantity: 0,
          unitPrice: unit.unitPrice,
          lineTotal: 0,
          scannedTotal: 0,
        };
        grouped.set(unit.productId, row);
      }
      row.quantity += 1;
      row.lineTotal = roundCurrency(row.quantity * row.unitPrice);
      if (unit.scanned) {
        row.scannedQuantity += 1;
        row.scannedTotal = roundCurrency(row.scannedQuantity * row.unitPrice);
      }
    }
    return Array.from(grouped.values());
  }

  public getTransactionLineRecords(): TransactionLineRecord[] {
    const lines = this.getLineItems();
    return lines.map((line) => {
      const def = getProductById(line.productId);
      const unitCost = def ? def.purchaseCost : 0;
      return {
        productId: line.productId,
        productName: line.productName,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        unitCost,
        lineTotal: line.lineTotal,
      };
    });
  }

  public getSnapshot(): CheckoutBillSnapshot | null {
    if (!this.hasActiveBill()) return null;

    const lineItems = this.getLineItems();
    const totalCount = this.beltItems.length;
    const scannedCount = this.scannedUnitIds.size;
    const remainingCount = Math.max(0, totalCount - scannedCount);

    const subtotal = roundCurrency(lineItems.reduce((sum, l) => sum + l.lineTotal, 0));
    const scannedSubtotal = roundCurrency(lineItems.reduce((sum, l) => sum + l.scannedTotal, 0));
    const discount = roundCurrency(subtotal * this.discountRate);
    const finalAmount = roundCurrency(Math.max(0, subtotal - discount));

    return {
      transactionId: this.transactionId,
      customerId: this.customerId,
      customerName: this.customerName,
      beltItems: this.beltItems.map((b) => ({ ...b })),
      lineItems,
      scannedCount,
      remainingCount,
      totalCount,
      scannedSubtotal,
      subtotal,
      discount,
      finalAmount,
      allScanned: scannedCount === totalCount && totalCount > 0,
    };
  }
}
