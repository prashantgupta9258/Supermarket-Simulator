import type { PaymentMethod, PaymentSnapshot, PaymentStatus } from '../types';

export interface PaymentCompletionPayload {
  transactionId: string;
  method: PaymentMethod;
  amount: number;
}

/**
 * Simulated offline Cash & Card payment processor.
 * Enforces one-time confirmation per transactionId and drives staged UI/3D animation progress.
 */
export class PaymentSystem {
  private status: PaymentStatus = 'idle';
  private method: PaymentMethod | null = null;
  private amount = 0;
  private activeTransactionId: string | null = null;
  private elapsed = 0;
  private duration = 1.2;
  private speedMultiplier = 1.0;
  private confirmedTransactionIds = new Set<string>();

  public setSpeedMultiplier(multiplier: number): void {
    this.speedMultiplier = Math.max(1, Math.min(2.5, multiplier));
  }

  public reset(): void {
    this.status = 'idle';
    this.method = null;
    this.amount = 0;
    this.activeTransactionId = null;
    this.elapsed = 0;
  }

  public markAlreadyProcessed(transactionId: string): void {
    if (transactionId) {
      this.confirmedTransactionIds.add(transactionId);
    }
  }

  public isProcessed(transactionId: string): boolean {
    return this.confirmedTransactionIds.has(transactionId);
  }

  public beginPayment(
    transactionId: string,
    method: PaymentMethod,
    amount: number
  ): boolean {
    if (!transactionId || amount <= 0) return false;
    if (this.status === 'processing') return false;
    if (this.confirmedTransactionIds.has(transactionId)) return false;

    this.activeTransactionId = transactionId;
    this.method = method;
    this.amount = Math.round(amount * 100) / 100;
    this.status = 'processing';
    this.elapsed = 0;
    const base = method === 'cash' ? 1.15 : 1.35;
    this.duration = Math.max(0.4, base / this.speedMultiplier);
    return true;
  }

  /**
   * Advances simulated payment animation; returns completion payload ONCE when payment confirms.
   */
  public update(dt: number): PaymentCompletionPayload | null {
    if (this.status !== 'processing' || !this.method || !this.activeTransactionId) {
      return null;
    }

    this.elapsed += Math.min(dt, 0.05);
    if (this.elapsed >= this.duration) {
      this.elapsed = this.duration;
      this.status = 'completed';
      const payload: PaymentCompletionPayload = {
        transactionId: this.activeTransactionId,
        method: this.method,
        amount: this.amount,
      };
      this.confirmedTransactionIds.add(this.activeTransactionId);
      return payload;
    }

    return null;
  }

  private getStageLabel(): string {
    if (this.status === 'idle' || !this.method) return 'Select a payment method';
    const progress = this.duration > 0 ? Math.min(1, this.elapsed / this.duration) : 1;

    if (this.method === 'cash') {
      if (this.status === 'completed') return 'Cash received — Drawer confirmed';
      if (progress < 0.45) return 'Receiving exact cash tender...';
      return 'Opening cash drawer & storing bills...';
    } else {
      if (this.status === 'completed') return 'Card approved — Receipt issued';
      if (progress < 0.35) return 'Customer tapping contactless card...';
      if (progress < 0.78) return 'Authorizing card terminal...';
      return 'Payment approved!';
    }
  }

  public getSnapshot(): PaymentSnapshot {
    const progress =
      this.status === 'completed'
        ? 1
        : this.status === 'processing' && this.duration > 0
          ? Math.min(0.99, this.elapsed / this.duration)
          : 0;

    return {
      status: this.status,
      method: this.method,
      amount: this.amount,
      progress,
      stageLabel: this.getStageLabel(),
    };
  }
}
