import * as THREE from 'three';
import type { ProductManager } from '../products/ProductManager';
import type { CustomerManager } from '../customers/CustomerManager';
import type { CustomerAI } from '../customers/CustomerAI';
import type { CheckoutHardwareHandle } from '../world/SupermarketBuilder';
import type { SoundManager } from '../audio/SoundManager';
import { BillingSystem } from './BillingSystem';
import { PaymentSystem } from './PaymentSystem';
import type { TransactionManager } from './TransactionManager';
import { getLoyaltyPerksForLevel } from '../customers/CustomerLoyaltyManager';
import type {
  CheckoutSnapshot,
  CheckoutState,
  InteractableDefinition,
  PaymentMethod,
  TransactionRecord,
} from '../types';

interface BeltProductVisual {
  unitId: string;
  productId: string;
  group: THREE.Group;
  currentX: number;
  currentZ: number;
  targetX: number;
  targetZ: number;
  scanned: boolean;
  bagIndex: number;
}

/**
 * Orchestrates the interactive Checkout Counter state machine (IDLE -> CUSTOMER_READY ->
 * SCANNING -> PAYMENT_PENDING -> PAYMENT_COMPLETE), 3D conveyor belt product visualization,
 * barcode scanning, Cash/Card payments, TransactionManager recording, and customer release.
 */
export class CheckoutManager {
  public readonly beltProductsGroup = new THREE.Group();

  private hardware: CheckoutHardwareHandle;
  private productManager: ProductManager;
  private customerManager: CustomerManager;
  private transactionManager: TransactionManager;
  private sound: SoundManager;
  private getDayAndTime: () => { day: number; formattedTime: string };
  private onModalVisibilityChange: (open: boolean) => void;
  private onFeedbackToast: (message: string) => void;
  private onStateChanged: () => void;
  public onTransactionCompleted?: (tx: TransactionRecord, customerId: string | null) => void;

  private billing = new BillingSystem();
  private payment = new PaymentSystem();

  private state: CheckoutState = 'IDLE';
  private isModalOpen = false;
  private activeCustomerId: string | null = null;
  private lastScannedItem: { unitId: string; productName: string; unitPrice: number } | null = null;
  private completedTransactionId: string | null = null;

  private beltVisuals: BeltProductVisual[] = [];
  private scannedBagCount = 0;
  private promoDiscountRate = 0;

  constructor(params: {
    hardware: CheckoutHardwareHandle;
    productManager: ProductManager;
    customerManager: CustomerManager;
    transactionManager: TransactionManager;
    sound: SoundManager;
    getDayAndTime: () => { day: number; formattedTime: string };
    onModalVisibilityChange: (open: boolean) => void;
    onFeedbackToast: (message: string) => void;
    onStateChanged: () => void;
    onTransactionCompleted?: (tx: TransactionRecord, customerId: string | null) => void;
  }) {
    this.hardware = params.hardware;
    this.productManager = params.productManager;
    this.customerManager = params.customerManager;
    this.transactionManager = params.transactionManager;
    this.sound = params.sound;
    this.getDayAndTime = params.getDayAndTime;
    this.onModalVisibilityChange = params.onModalVisibilityChange;
    this.onFeedbackToast = params.onFeedbackToast;
    this.onStateChanged = params.onStateChanged;
    this.onTransactionCompleted = params.onTransactionCompleted;

    this.beltProductsGroup.name = 'CheckoutBeltProducts';
    this.hardware.checkoutGroup.add(this.beltProductsGroup);

    // Sync any already-persisted transaction IDs into PaymentSystem duplicate guard
    const report = this.transactionManager.getDailyReport();
    for (const tx of report.transactions) {
      this.payment.markAlreadyProcessed(tx.id);
    }
  }

  public setCheckoutSpeedMultiplier(multiplier: number): void {
    this.payment.setSpeedMultiplier(multiplier);
  }

  public setPromoDiscountRate(rate: number): void {
    this.promoDiscountRate = Math.max(0, Math.min(0.08, rate));
  }

  private computeCheckoutDiscountRate(customer: CustomerAI): number {
    const loyaltyDisc = getLoyaltyPerksForLevel(customer.loyaltyLevel).discountRate;
    return Math.min(0.12, this.promoDiscountRate + loyaltyDisc);
  }

  public getState(): CheckoutState {
    return this.state;
  }

  public isCheckoutModalOpen(): boolean {
    return this.isModalOpen;
  }

  public getInteractable(): InteractableDefinition {
    return {
      id: 'checkout-counter',
      name: 'Checkout Counter',
      getName: () => {
        const front = this.customerManager.getFrontQueueCustomer();
        if (front) {
          return `Checkout · ${front.rig.appearance.name}`;
        }
        return 'Checkout Counter · Lane 01';
      },
      getActionLabel: () => {
        const front = this.customerManager.getFrontQueueCustomer();
        if (!front) {
          return this.customerManager.getQueueLength() > 0
            ? 'Customer Approaching Counter...'
            : 'No Customer Waiting';
        }
        if (this.activeCustomerId === front.id && (this.state === 'SCANNING' || this.state === 'PAYMENT_PENDING')) {
          return 'Resume Checkout';
        }
        return 'Start Checkout';
      },
      getDetailText: () => {
        const front = this.customerManager.getFrontQueueCustomer();
        if (!front) {
          return 'Open the store and wait for shoppers to line up';
        }
        const count = front.getCollectedCount();
        const total = front.getBasketTotalValue();
        return `${count} product${count === 1 ? '' : 's'} in basket · Est. $${total.toFixed(2)}`;
      },
      maxDistance: 3.3,
      object: this.hardware.checkoutGroup,
      highlightMeshes: this.hardware.highlightMeshes,
      onInteract: () => this.handleCounterInteract(),
    };
  }

  private handleCounterInteract() {
    const front = this.customerManager.getFrontQueueCustomer();
    if (!front) {
      return {
        message:
          this.customerManager.getQueueLength() > 0
            ? 'Next customer is stepping up to Checkout Lane 01...'
            : 'No customer at Checkout Lane 01 yet — open the store and let shoppers finish browsing!',
        sound: 'ui' as const,
      };
    }

    const started = this.openCheckoutForCustomer(front);
    if (!started) {
      return {
        message: 'Unable to start checkout for this customer.',
        sound: 'error' as const,
      };
    }

    return {
      message: `Serving ${front.rig.appearance.name} (${front.getCollectedCount()} items)`,
      sound: 'checkout' as const,
    };
  }

  public openCheckoutForCustomer(customer: CustomerAI): boolean {
    const basket = customer.getBasketItems();
    if (basket.length === 0) {
      // Edge safety: customer somehow queued with empty basket -> release cleanly
      this.customerManager.cancelCustomerCheckout(customer.id);
      return false;
    }

    // If resuming an already-started session for the exact same front customer, just reopen modal
    if (
      this.activeCustomerId === customer.id &&
      this.billing.hasActiveBill() &&
      (this.state === 'SCANNING' || this.state === 'PAYMENT_PENDING')
    ) {
      this.isModalOpen = true;
      this.onModalVisibilityChange(true);
      this.onStateChanged();
      return true;
    }

    // Begin fresh checkout session for front customer
    const txId = this.transactionManager.reserveTransactionId();
    this.activeCustomerId = customer.id;
    this.completedTransactionId = null;
    this.lastScannedItem = null;
    this.payment.reset();
    this.billing.startBill(
      txId,
      customer.id,
      customer.rig.appearance.name,
      basket,
      this.computeCheckoutDiscountRate(customer)
    );
    this.state = 'SCANNING';

    // Load the customer's actual basket products onto the 3D conveyor belt
    this.populateBeltVisuals(customer);
    this.hardware.pulseConveyor(0.8);
    this.hardware.updatePosDisplay(
      `SERVING ${customer.rig.appearance.name.toUpperCase()}`,
      '$0.00',
      '#0284c7'
    );

    this.isModalOpen = true;
    this.onModalVisibilityChange(true);
    this.onStateChanged();
    return true;
  }

  // --- Part 6: Automated AI Cashier Checkout Bridges (reuses exact BillingSystem & PaymentSystem) ---

  public getActiveCustomerId(): string | null {
    return this.activeCustomerId;
  }

  public isPaymentProcessing(): boolean {
    return this.payment.getSnapshot().status === 'processing';
  }

  /**
   * Starts a real checkout session for the front queue customer without opening the player modal.
   * Reuses the exact same BillingSystem, conveyor belt visuals, and duplicate-transaction guards.
   */
  public startAutomatedCheckout(customer: CustomerAI, cashierName: string): boolean {
    if (this.isModalOpen) return false;
    const basket = customer.getBasketItems();
    if (basket.length === 0) {
      this.customerManager.cancelCustomerCheckout(customer.id);
      return false;
    }

    // Already actively serving this exact customer
    if (
      this.activeCustomerId === customer.id &&
      this.billing.hasActiveBill() &&
      (this.state === 'SCANNING' || this.state === 'PAYMENT_PENDING')
    ) {
      return true;
    }

    // Reset if previous automated payment completed
    if (this.state === 'PAYMENT_COMPLETE') {
      this.resetToNextCustomer();
    }

    const txId = this.transactionManager.reserveTransactionId();
    this.activeCustomerId = customer.id;
    this.completedTransactionId = null;
    this.lastScannedItem = null;
    this.payment.reset();
    this.billing.startBill(
      txId,
      customer.id,
      customer.rig.appearance.name,
      basket,
      this.computeCheckoutDiscountRate(customer)
    );
    this.state = 'SCANNING';

    this.populateBeltVisuals(customer);
    this.hardware.pulseConveyor(0.8);
    this.hardware.updatePosDisplay(
      `${cashierName.toUpperCase()} · SCANNING`,
      '$0.00',
      '#0284c7'
    );
    this.onStateChanged();
    return true;
  }

  /**
   * Performs one real barcode scan on the active bill via the single scanItem() path.
   */
  public stepAutomatedScan(): boolean {
    if (this.isModalOpen || this.state !== 'SCANNING') return false;
    return this.scanItem();
  }

  /**
   * Initiates simulated Cash or Card payment via the single startPayment() path.
   */
  public startAutomatedPayment(): boolean {
    if (this.isModalOpen || this.state !== 'PAYMENT_PENDING') return false;
    if (this.payment.getSnapshot().status !== 'idle') return false;
    const method: PaymentMethod = Math.random() < 0.55 ? 'card' : 'cash';
    return this.startPayment(method);
  }

  /**
   * Resets checkout lane cleanly after an automated payment completes so the next customer steps up.
   */
  public completeAutomatedResetIfDone(): boolean {
    if (this.isModalOpen || this.state !== 'PAYMENT_COMPLETE') return false;
    this.resetToNextCustomer();
    this.onStateChanged();
    return true;
  }

  /**
   * Scans the next unscanned item (or a specific unitId) one product at a time.
   */
  public scanItem(unitId?: string): boolean {
    if (this.state !== 'SCANNING' || !this.billing.hasActiveBill()) return false;

    const scanned = unitId ? this.billing.scanUnit(unitId) : this.billing.scanNext();
    if (!scanned) {
      this.sound.playErrorBuzz();
      return false;
    }

    this.sound.playScanBeep();
    this.lastScannedItem = {
      unitId: scanned.unitId,
      productName: scanned.productName,
      unitPrice: scanned.unitPrice,
    };

    // Animate scanned 3D product over scanner onto stainless steel bagging deck, advance remaining belt items
    this.advanceBeltVisualAfterScan(scanned.unitId);

    const billSnap = this.billing.getSnapshot();
    const runningText = `$${(billSnap?.scannedSubtotal ?? 0).toFixed(2)}`;
    this.hardware.pulseConveyor(0.55);
    this.hardware.triggerScannerFlash(
      scanned.productName.toUpperCase(),
      runningText,
      billSnap?.allScanned ? '#10b981' : '#0284c7'
    );

    if (this.billing.isAllScanned()) {
      this.state = 'PAYMENT_PENDING';
      this.hardware.updatePosDisplay(
        'TOTAL DUE',
        `$${(billSnap?.finalAmount ?? 0).toFixed(2)}`,
        '#f59e0b'
      );
    }

    this.onStateChanged();
    return true;
  }

  /**
   * Begins simulated Cash or Card payment ONLY after every item has been scanned.
   */
  public startPayment(method: PaymentMethod): boolean {
    if (this.state !== 'PAYMENT_PENDING') return false;
    if (!this.billing.isAllScanned()) {
      this.sound.playErrorBuzz();
      this.onFeedbackToast('Scan all products on the conveyor belt before taking payment!');
      return false;
    }

    const bill = this.billing.getSnapshot();
    if (!bill || this.transactionManager.hasTransaction(bill.transactionId)) {
      return false;
    }

    const started = this.payment.beginPayment(bill.transactionId, method, bill.finalAmount);
    if (!started) return false;

    if (method === 'cash') {
      this.sound.playClick();
      this.hardware.openCashDrawer(2.6);
      this.hardware.updatePosDisplay('CASH TENDER', `$${bill.finalAmount.toFixed(2)}`, '#10b981');
    } else {
      this.sound.playClick();
      this.hardware.flashCardTerminal(1.8);
      this.hardware.updatePosDisplay('CARD TERMINAL', `$${bill.finalAmount.toFixed(2)}`, '#0284c7');
    }

    this.onStateChanged();
    return true;
  }

  /**
   * Explicitly cancels the current checkout session and releases the customer without crediting money.
   */
  public cancelCheckout(): void {
    if (this.payment.getSnapshot().status === 'processing') return;

    const customerId = this.activeCustomerId;
    this.clearBeltVisuals();
    this.billing.clear();
    this.payment.reset();
    this.activeCustomerId = null;
    this.lastScannedItem = null;
    this.completedTransactionId = null;
    this.state = 'IDLE';

    if (customerId) {
      this.customerManager.cancelCustomerCheckout(customerId);
    }

    this.hardware.setConveyorActive(false);
    this.hardware.updatePosDisplay('READY · LANE 01', '$0.00', '#10b981');

    this.isModalOpen = false;
    this.onModalVisibilityChange(false);
    this.onFeedbackToast('Checkout cancelled — customer has left the lane.');
    this.onStateChanged();
  }

  /**
   * Closes the Checkout UI modal. If payment is complete, resets lane cleanly for next customer.
   */
  public closeCheckoutModal(): void {
    if (!this.isModalOpen) return;
    // Prevent closing mid-payment animation so payment confirms cleanly
    if (this.payment.getSnapshot().status === 'processing') return;

    this.isModalOpen = false;
    if (this.state === 'PAYMENT_COMPLETE') {
      this.resetToNextCustomer();
    }
    this.onModalVisibilityChange(false);
    this.onStateChanged();
  }

  /**
   * Advances immediately to the next waiting customer (when clicking "Serve Next Customer" in UI).
   */
  public serveNextWaitingCustomer(): boolean {
    if (this.state === 'PAYMENT_COMPLETE') {
      this.resetToNextCustomer();
    }
    const nextCustomer = this.customerManager.getFrontQueueCustomer();
    if (nextCustomer) {
      return this.openCheckoutForCustomer(nextCustomer);
    }
    this.isModalOpen = false;
    this.onModalVisibilityChange(false);
    this.onStateChanged();
    return false;
  }

  private resetToNextCustomer(): void {
    this.clearBeltVisuals();
    this.billing.clear();
    this.payment.reset();
    this.activeCustomerId = null;
    this.lastScannedItem = null;
    this.completedTransactionId = null;
    const front = this.customerManager.getFrontQueueCustomer();
    this.state = front ? 'CUSTOMER_READY' : 'IDLE';
    this.hardware.setConveyorActive(false);
    this.hardware.updatePosDisplay(
      front ? `NEXT: ${front.rig.appearance.name.toUpperCase()}` : 'READY · LANE 01',
      '$0.00',
      '#10b981'
    );
  }

  public update(dt: number): boolean {
    let changed = false;

    // 1. Track front customer presence when idle or ready
    const front = this.customerManager.getFrontQueueCustomer();
    if (this.state === 'IDLE' && front) {
      this.state = 'CUSTOMER_READY';
      this.hardware.updatePosDisplay(
        `READY: ${front.rig.appearance.name.toUpperCase()}`,
        `$${front.getBasketTotalValue().toFixed(2)}`,
        '#0284c7'
      );
      changed = true;
    } else if (this.state === 'CUSTOMER_READY' && !front) {
      this.state = 'IDLE';
      this.hardware.updatePosDisplay('READY · LANE 01', '$0.00', '#10b981');
      changed = true;
    }

    // 2. Smoothly animate 3D products gliding along the existing conveyor belt & bagging deck
    let anyBeltMoving = false;
    for (const vis of this.beltVisuals) {
      const dx = vis.targetX - vis.currentX;
      const dz = vis.targetZ - vis.currentZ;
      if (Math.abs(dx) > 0.003 || Math.abs(dz) > 0.003) {
        vis.currentX = THREE.MathUtils.damp(vis.currentX, vis.targetX, 7.5, dt);
        vis.currentZ = THREE.MathUtils.damp(vis.currentZ, vis.targetZ, 7.5, dt);
        vis.group.position.set(vis.currentX, 0.945, vis.currentZ);
        anyBeltMoving = true;
      }
    }
    this.hardware.setConveyorActive(anyBeltMoving);

    // 3. Advance simulated payment processing & credit economy strictly upon confirmation
    const prevPayProgress = this.payment.getSnapshot().progress;
    const completedPayment = this.payment.update(dt);
    const nextPaySnap = this.payment.getSnapshot();

    if (nextPaySnap.status === 'processing' && Math.abs(nextPaySnap.progress - prevPayProgress) > 0.015) {
      changed = true;
    }

    if (completedPayment) {
      this.finalizeConfirmedPayment(completedPayment.transactionId, completedPayment.method);
      changed = true;
    }

    return changed;
  }

  private finalizeConfirmedPayment(transactionId: string, method: PaymentMethod): void {
    const bill = this.billing.getSnapshot();
    if (!bill || bill.transactionId !== transactionId) return;

    const { day, formattedTime } = this.getDayAndTime();
    const record = this.transactionManager.recordCompletedTransaction({
      id: transactionId,
      day,
      formattedTime,
      customerName: bill.customerName,
      paymentMethod: method,
      items: this.billing.getTransactionLineRecords(),
      subtotal: bill.subtotal,
      discount: bill.discount,
      finalAmount: bill.finalAmount,
    });

    if (!record) return;

    // Play payment confirmation SFX & hardware feedback
    if (method === 'cash') {
      this.sound.playCashRegister();
      this.hardware.openCashDrawer(2.2);
    } else {
      this.sound.playCardApproved();
      this.hardware.flashCardTerminal(1.8);
    }

    this.hardware.updatePosDisplay(
      'PAID · THANK YOU!',
      `+$${record.finalAmount.toFixed(2)}`,
      '#10b981'
    );

    this.state = 'PAYMENT_COMPLETE';
    this.completedTransactionId = record.id;

    // Release customer cleanly from queue -> LEAVING -> exits store -> next customer advances!
    const customerId = this.activeCustomerId;
    this.clearBeltVisuals();
    if (customerId) {
      this.customerManager.completeCustomerCheckout(customerId);
    }

    this.onTransactionCompleted?.(record, customerId);

    this.onFeedbackToast(
      `Sale ${record.id} complete! Earned +$${record.finalAmount.toFixed(2)} (${
        method === 'cash' ? 'Cash' : 'Card'
      }) from ${record.customerName}.`
    );
    this.onStateChanged();
  }

  private populateBeltVisuals(customer: CustomerAI): void {
    this.clearBeltVisuals();
    const bill = this.billing.getSnapshot();
    if (!bill) return;

    // Clear customer's handheld basket visuals while items sit on the conveyor belt
    customer.rig.syncBasketVisuals([]);

    this.scannedBagCount = 0;
    const total = bill.beltItems.length;

    bill.beltItems.forEach((item, index) => {
      const asset = this.productManager.getAsset(item.productId);
      if (!asset) return;

      const group = new THREE.Group();
      const body = new THREE.Mesh(asset.bodyGeometry, asset.bodyMaterial);
      const accent = new THREE.Mesh(asset.accentGeometry, asset.accentMaterial);
      body.castShadow = true;
      group.add(body);
      group.add(accent);

      // Position items neatly along the conveyor belt (local X around 0.14, Z from +0.12 back to -1.22)
      const { x, z } = this.computeBeltSlotPosition(index, total);
      // Slight entrance glide from north end of belt
      const startZ = Math.max(-1.32, z - 0.18);
      group.position.set(x, 0.945, startZ);
      group.rotation.y = (index % 3 - 1) * 0.14;
      this.beltProductsGroup.add(group);

      this.beltVisuals.push({
        unitId: item.unitId,
        productId: item.productId,
        group,
        currentX: x,
        currentZ: startZ,
        targetX: x,
        targetZ: z,
        scanned: false,
        bagIndex: -1,
      });
    });
  }

  private computeBeltSlotPosition(unscannedIndex: number, remainingCount: number): { x: number; z: number } {
    // Conveyor belt surface runs X ∈ [-0.15, +0.43], Z ∈ [-1.32, +0.16] with scanner at Z = +0.42
    const laneOffset = unscannedIndex % 2 === 0 ? -0.1 : 0.12;
    const x = 0.14 + (remainingCount <= 4 ? 0 : laneOffset);
    const spacing = remainingCount <= 5 ? 0.26 : 0.17;
    const z = Math.max(-1.26, 0.12 - unscannedIndex * spacing);
    return { x, z };
  }

  private advanceBeltVisualAfterScan(scannedUnitId: string): void {
    const scannedVis = this.beltVisuals.find((v) => v.unitId === scannedUnitId);
    if (scannedVis) {
      scannedVis.scanned = true;
      scannedVis.bagIndex = this.scannedBagCount++;
      // Slide scanned item across the scanner onto the stainless steel bagging deck (Z ∈ [0.80, 1.32])
      const col = scannedVis.bagIndex % 3;
      const row = Math.floor(scannedVis.bagIndex / 3);
      scannedVis.targetX = -0.24 + col * 0.26;
      scannedVis.targetZ = Math.min(1.32, 0.84 + row * 0.22);
    }

    // Advance every remaining unscanned item forward toward the barcode scanner
    const remaining = this.beltVisuals.filter((v) => !v.scanned);
    remaining.forEach((vis, idx) => {
      const nextPos = this.computeBeltSlotPosition(idx, remaining.length);
      vis.targetX = nextPos.x;
      vis.targetZ = nextPos.z;
    });
  }

  private clearBeltVisuals(): void {
    // Shared ProductManager geometries/materials are NOT disposed here—only detached cleanly
    for (const vis of this.beltVisuals) {
      this.beltProductsGroup.remove(vis.group);
    }
    this.beltVisuals = [];
    this.scannedBagCount = 0;
  }

  public getSnapshot(): CheckoutSnapshot {
    const front = this.customerManager.getFrontQueueCustomer();
    return {
      state: this.state,
      isModalOpen: this.isModalOpen,
      waitingCustomerName: front ? front.rig.appearance.name : null,
      waitingItemCount: front ? front.getCollectedCount() : 0,
      bill: this.billing.getSnapshot(),
      payment: this.payment.getSnapshot(),
      lastScannedItem: this.lastScannedItem ? { ...this.lastScannedItem } : null,
      completedTransactionId: this.completedTransactionId,
    };
  }

  public dispose(): void {
    this.clearBeltVisuals();
    this.hardware.checkoutGroup.remove(this.beltProductsGroup);
  }
}
