import { useEffect } from 'react';
import {
  X,
  ScanBarcode,
  Banknote,
  CreditCard,
  CheckCircle2,
  ShoppingBasket,
  ArrowRight,
  Ban,
} from 'lucide-react';
import { getProductById, PRODUCT_CATEGORIES } from '../game/products/ProductCatalog';
import type { CheckoutSnapshot, PaymentMethod } from '../game/types';

interface CheckoutModalProps {
  checkout: CheckoutSnapshot;
  waitingQueueCount: number;
  isMobile: boolean;
  onScanItem: (unitId?: string) => void;
  onStartPayment: (method: PaymentMethod) => void;
  onCancelCheckout: () => void;
  onServeNext: () => void;
  onClose: () => void;
}

const STATE_LABELS: Record<CheckoutSnapshot['state'], string> = {
  IDLE: 'Lane Idle',
  CUSTOMER_READY: 'Customer Ready',
  SCANNING: 'Scanning Products',
  PAYMENT_PENDING: 'Ready for Payment',
  PAYMENT_COMPLETE: 'Payment Complete',
};

export function CheckoutModal({
  checkout,
  waitingQueueCount,
  isMobile,
  onScanItem,
  onStartPayment,
  onCancelCheckout,
  onServeNext,
  onClose,
}: CheckoutModalProps) {
  const bill = checkout.bill;
  const payment = checkout.payment;
  const isProcessingPayment = payment.status === 'processing';
  const isComplete = checkout.state === 'PAYMENT_COMPLETE';
  const nextUnscanned = bill?.beltItems.find((item) => !item.scanned) ?? null;
  const nextProductDef = nextUnscanned ? getProductById(nextUnscanned.productId) : null;

  // PC keyboard shortcuts inside Checkout POS (Space/Enter to scan or finish, 1=Cash, 2=Card, Esc=Close)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isProcessingPayment) return;

      if (e.code === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }

      if (checkout.state === 'SCANNING' && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        onScanItem();
        return;
      }

      if (checkout.state === 'PAYMENT_PENDING' && bill?.allScanned) {
        if (e.code === 'Digit1') {
          e.preventDefault();
          onStartPayment('cash');
          return;
        }
        if (e.code === 'Digit2') {
          e.preventDefault();
          onStartPayment('card');
          return;
        }
      }

      if (isComplete && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        if (checkout.waitingCustomerName) {
          onServeNext();
        } else {
          onClose();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    checkout.state,
    checkout.waitingCustomerName,
    bill?.allScanned,
    isProcessingPayment,
    isComplete,
    onScanItem,
    onStartPayment,
    onServeNext,
    onClose,
  ]);

  const scanProgressPct =
    bill && bill.totalCount > 0 ? Math.round((bill.scannedCount / bill.totalCount) * 100) : 0;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-2.5 sm:p-5">
      <div className="cartoon-card w-full max-w-4xl max-h-[92vh] rounded-3xl overflow-hidden flex flex-col">
        {/* Top POS Header */}
        <div className="flex items-center justify-between gap-3 bg-blue-600 border-b-[3px] border-slate-800 px-4 sm:px-6 py-3.5 text-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-300 border-2 border-slate-900 text-slate-900 shadow-[0_2px_0_#1e293b]">
              <ScanBarcode className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg sm:text-2xl font-bold leading-tight truncate">
                CHECKOUT LANE 01 {bill ? `· ${bill.customerName}` : ''}
              </h2>
              <div className="text-xs font-semibold text-blue-100 flex items-center gap-2 truncate">
                <span>{STATE_LABELS[checkout.state]}</span>
                {bill && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num">{bill.transactionId}</span>
                  </>
                )}
                {waitingQueueCount > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Queue: {waitingQueueCount}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isProcessingPayment}
            aria-label="Close checkout"
            className="cartoon-btn flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-slate-900 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Main 2-Column POS Body */}
        {bill ? (
          <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-[1.12fr_0.92fr] divide-y-2 lg:divide-y-0 lg:divide-x-2 divide-slate-200">
            {/* LEFT COLUMN: Conveyor Belt & Barcode Scanner */}
            <div className="p-4 sm:p-5 flex flex-col gap-4 bg-[#fffdf7]">
              {/* Progress Bar Header */}
              <div>
                <div className="flex items-center justify-between text-xs sm:text-sm font-bold text-slate-700 mb-1.5">
                  <span className="flex items-center gap-1.5">
                    <ShoppingBasket className="h-4 w-4 text-blue-600" />
                    <span>Conveyor Belt Scanner</span>
                  </span>
                  <span className="font-mono-num text-slate-900">
                    Scanned {bill.scannedCount}/{bill.totalCount} · Remaining {bill.remainingCount}
                  </span>
                </div>
                <div className="h-3.5 w-full rounded-full bg-slate-200 border-2 border-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 transition-all duration-200"
                    style={{ width: `${scanProgressPct}%` }}
                  />
                </div>
              </div>

              {/* Active Barcode Scanner Spotlight OR Completion State */}
              {!isComplete ? (
                nextUnscanned && nextProductDef ? (
                  <div className="rounded-2xl border-[3px] border-slate-800 bg-slate-900 p-4 text-white flex flex-col gap-3.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
                      <span>NEXT ITEM AT BARCODE SCANNER</span>
                      <span className="font-mono-num text-amber-300">
                        Unit Price ${nextUnscanned.unitPrice.toFixed(2)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-2 border-white/80 font-display text-lg font-bold text-slate-900"
                          style={{ backgroundColor: nextProductDef.primaryColor }}
                        >
                          <span
                            className="h-6 w-6 rounded-lg border-2 border-slate-900"
                            style={{ backgroundColor: nextProductDef.secondaryColor }}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="font-display text-xl font-bold text-white truncate">
                            {nextUnscanned.productName}
                          </div>
                          <div className="text-xs font-medium text-slate-300">
                            {PRODUCT_CATEGORIES[nextProductDef.category].label} · Ready to scan
                          </div>
                        </div>
                      </div>

                      <div className="font-mono-num text-2xl font-bold text-emerald-400 shrink-0">
                        ${nextUnscanned.unitPrice.toFixed(2)}
                      </div>
                    </div>

                    {/* Laser Scanner Accent Line */}
                    <div className="h-1 w-full rounded-full bg-rose-500/85" aria-hidden="true" />

                    <button
                      type="button"
                      onClick={() => onScanItem(nextUnscanned.unitId)}
                      className="cartoon-btn w-full min-h-12 rounded-2xl bg-emerald-500 hover:bg-emerald-400 px-5 py-3 font-display text-base sm:text-lg font-bold text-white flex items-center justify-center gap-2.5 cursor-pointer"
                    >
                      <ScanBarcode className="h-5 w-5" />
                      <span>Scan {nextUnscanned.productName}</span>
                      {!isMobile && (
                        <span className="font-mono-num text-xs bg-white/90 text-slate-900 rounded-md px-2 py-0.5 border border-slate-900/30">
                          SPACE
                        </span>
                      )}
                    </button>
                  </div>
                ) : (
                  <div className="rounded-2xl border-[3px] border-emerald-700 bg-emerald-50 p-4 flex items-center gap-3">
                    <CheckCircle2 className="h-8 w-8 text-emerald-600 shrink-0" />
                    <div>
                      <div className="font-display text-lg font-bold text-emerald-900">
                        All {bill.totalCount} Products Scanned
                      </div>
                      <div className="text-xs sm:text-sm font-medium text-emerald-800">
                        Choose Cash or Card on the right to complete {bill.customerName}&apos;s
                        payment.
                      </div>
                    </div>
                  </div>
                )
              ) : (
                <div className="rounded-2xl border-[3px] border-emerald-700 bg-emerald-50 p-5 flex flex-col gap-3">
                  <div className="flex items-center gap-3">
                    <CheckCircle2 className="h-9 w-9 text-emerald-600 shrink-0" />
                    <div>
                      <div className="font-display text-xl font-bold text-emerald-900">
                        Transaction Complete!
                      </div>
                      <div className="text-sm font-semibold text-emerald-800">
                        {bill.customerName} paid{' '}
                        <span className="font-mono-num font-bold">
                          ${bill.finalAmount.toFixed(2)}
                        </span>{' '}
                        via {payment.method === 'cash' ? 'Cash' : 'Card'} ·{' '}
                        <span className="font-mono-num">{checkout.completedTransactionId}</span>
                      </div>
                    </div>
                  </div>
                  <p className="text-xs sm:text-sm font-medium text-slate-700">
                    Money has been added to your store balance and {bill.customerName} is heading
                    for the exit.
                  </p>
                </div>
              )}

              {/* Individual Belt Items Track (Click any unscanned item to scan individually) */}
              <div>
                <div className="text-xs font-bold text-slate-500 mb-2">
                  PRODUCTS ON CONVEYOR BELT ({bill.totalCount} INDIVIDUAL UNITS)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {bill.beltItems.map((unit, idx) => {
                    const def = getProductById(unit.productId);
                    const isNext = nextUnscanned?.unitId === unit.unitId;
                    return (
                      <button
                        key={unit.unitId}
                        type="button"
                        disabled={unit.scanned || isComplete || isProcessingPayment}
                        onClick={() => onScanItem(unit.unitId)}
                        className={`rounded-xl border-2 px-3 py-2 text-left transition-transform flex items-center justify-between gap-2 min-h-12 ${
                          unit.scanned
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-800 cursor-default'
                            : isNext
                              ? 'border-slate-900 bg-amber-100 text-slate-900 shadow-[0_2px_0_#1e293b] cursor-pointer hover:bg-amber-200'
                              : 'border-slate-300 bg-white text-slate-800 cursor-pointer hover:border-slate-800'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold truncate flex items-center gap-1.5">
                            <span
                              className="inline-block h-2.5 w-2.5 rounded-sm border border-slate-900 shrink-0"
                              style={{ backgroundColor: def?.primaryColor ?? '#cbd5e1' }}
                            />
                            <span className="truncate">
                              #{idx + 1} {unit.productName}
                            </span>
                          </div>
                          <div className="font-mono-num text-[11px] font-semibold text-slate-500">
                            ${unit.unitPrice.toFixed(2)}
                          </div>
                        </div>
                        {unit.scanned ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                        ) : (
                          <ScanBarcode className="h-4 w-4 text-slate-400 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: Itemized Receipt & Cash / Card Payment Terminal */}
            <div className="p-4 sm:p-5 flex flex-col justify-between gap-4 bg-slate-50">
              {/* Itemized Receipt */}
              <div className="rounded-2xl border-2 border-slate-800 bg-white p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between border-b-2 border-dashed border-slate-300 pb-2.5">
                  <div>
                    <div className="text-[11px] font-bold text-slate-500">CUSTOMER RECEIPT</div>
                    <div className="font-display text-lg font-bold text-slate-900">
                      Customer: {bill.customerName}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] font-semibold text-slate-500">BASKET</div>
                    <div className="font-mono-num text-sm font-bold text-slate-800">
                      {bill.totalCount} item{bill.totalCount === 1 ? '' : 's'}
                    </div>
                  </div>
                </div>

                {/* Line Items */}
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {bill.lineItems.map((line) => {
                    const lineDone = line.scannedQuantity === line.quantity;
                    return (
                      <div
                        key={line.productId}
                        className="flex items-center justify-between gap-2 text-sm"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">
                            {line.productName}{' '}
                            <span className="font-mono-num text-slate-600">× {line.quantity}</span>
                          </div>
                          <div className="text-xs text-slate-500 font-mono-num">
                            ${line.unitPrice.toFixed(2)} each · Scanned {line.scannedQuantity}/
                            {line.quantity}
                          </div>
                        </div>
                        <div
                          className={`font-mono-num font-bold shrink-0 ${
                            lineDone ? 'text-emerald-700' : 'text-slate-700'
                          }`}
                        >
                          ${line.lineTotal.toFixed(2)}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Totals */}
                <div className="border-t-2 border-dashed border-slate-300 pt-2.5 space-y-1 text-sm">
                  <div className="flex justify-between text-slate-600 font-medium">
                    <span>Scanned So Far</span>
                    <span className="font-mono-num">${bill.scannedSubtotal.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600 font-medium">
                    <span>Subtotal</span>
                    <span className="font-mono-num">${bill.subtotal.toFixed(2)}</span>
                  </div>
                  {bill.discount > 0 && (
                    <div className="flex justify-between text-emerald-700 font-semibold">
                      <span>Discount</span>
                      <span className="font-mono-num">-${bill.discount.toFixed(2)}</span>
                    </div>
                  )}
                  <div className="flex justify-between items-baseline pt-1.5 border-t border-slate-200">
                    <span className="font-display text-base font-bold text-slate-900">
                      Final Total
                    </span>
                    <span className="font-mono-num text-2xl font-bold text-emerald-700">
                      ${bill.finalAmount.toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Payment Terminal Panel */}
              <div className="flex flex-col gap-3">
                {isProcessingPayment ? (
                  <div className="rounded-2xl border-[3px] border-slate-900 bg-slate-900 p-4 text-white space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 font-display text-base font-bold">
                        {payment.method === 'cash' ? (
                          <Banknote className="h-5 w-5 text-emerald-400" />
                        ) : (
                          <CreditCard className="h-5 w-5 text-sky-400" />
                        )}
                        <span>
                          {payment.method === 'cash' ? 'Cash Drawer Active' : 'Card Terminal'}
                        </span>
                      </div>
                      <span className="font-mono-num text-lg font-bold text-amber-300">
                        ${payment.amount.toFixed(2)}
                      </span>
                    </div>

                    <div className="text-xs sm:text-sm font-semibold text-slate-200">
                      {payment.stageLabel}
                    </div>

                    <div className="h-3 w-full rounded-full bg-slate-700 overflow-hidden border border-slate-600">
                      <div
                        className={`h-full transition-all duration-100 ${
                          payment.method === 'cash' ? 'bg-emerald-400' : 'bg-sky-400'
                        }`}
                        style={{ width: `${Math.round(payment.progress * 100)}%` }}
                      />
                    </div>
                  </div>
                ) : !isComplete ? (
                  <div className="space-y-2.5">
                    {!bill.allScanned && (
                      <div className="text-xs font-bold text-amber-800 bg-amber-100 border-2 border-amber-300 rounded-xl px-3 py-2 text-center">
                        Scan {bill.remainingCount} remaining product
                        {bill.remainingCount === 1 ? '' : 's'} to unlock payment
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        disabled={!bill.allScanned}
                        onClick={() => onStartPayment('cash')}
                        className={`cartoon-btn min-h-14 rounded-2xl px-3 py-2.5 font-display text-sm sm:text-base font-bold flex flex-col items-center justify-center gap-1 cursor-pointer ${
                          bill.allScanned
                            ? 'bg-emerald-500 hover:bg-emerald-400 text-white'
                            : 'bg-slate-200 text-slate-400 cursor-not-allowed opacity-70'
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          <Banknote className="h-5 w-5" />
                          <span>Cash</span>
                        </div>
                        <span className="text-[11px] font-semibold opacity-90">
                          Exact ${bill.finalAmount.toFixed(2)} {!isMobile ? '· [1]' : ''}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={!bill.allScanned}
                        onClick={() => onStartPayment('card')}
                        className={`cartoon-btn min-h-14 rounded-2xl px-3 py-2.5 font-display text-sm sm:text-base font-bold flex flex-col items-center justify-center gap-1 cursor-pointer ${
                          bill.allScanned
                            ? 'bg-sky-500 hover:bg-sky-400 text-white'
                            : 'bg-slate-200 text-slate-400 cursor-not-allowed opacity-70'
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          <CreditCard className="h-5 w-5" />
                          <span>Card</span>
                        </div>
                        <span className="text-[11px] font-semibold opacity-90">
                          Tap Terminal {!isMobile ? '· [2]' : ''}
                        </span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {checkout.waitingCustomerName ? (
                      <button
                        type="button"
                        onClick={onServeNext}
                        className="cartoon-btn min-h-12 w-full rounded-2xl bg-emerald-500 hover:bg-emerald-400 px-4 py-3 font-display text-base font-bold text-white flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <span>Serve Next: {checkout.waitingCustomerName}</span>
                        <ArrowRight className="h-5 w-5" />
                      </button>
                    ) : null}

                    <button
                      type="button"
                      onClick={onClose}
                      className="cartoon-btn min-h-11 w-full rounded-2xl bg-amber-300 hover:bg-amber-200 px-4 py-2.5 font-display text-base font-bold text-slate-900 cursor-pointer"
                    >
                      Done · Return to Store
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="p-8 text-center text-slate-600 font-semibold">
            No active customer at Checkout Lane 01.
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 bg-slate-100 border-t-[3px] border-slate-800 px-4 sm:px-6 py-3">
          {!isComplete && bill ? (
            <button
              type="button"
              disabled={isProcessingPayment}
              onClick={onCancelCheckout}
              className="flex items-center gap-1.5 rounded-xl border-2 border-slate-800 bg-white hover:bg-rose-50 px-3 py-2 text-xs sm:text-sm font-bold text-rose-700 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Ban className="h-4 w-4" />
              <span>Cancel Sale</span>
            </button>
          ) : (
            <div className="text-xs font-semibold text-slate-500">
              {checkout.lastScannedItem
                ? `Last scanned: ${checkout.lastScannedItem.productName} ($${checkout.lastScannedItem.unitPrice.toFixed(2)})`
                : 'Fresh Mart POS · Lane 01'}
            </div>
          )}

          <button
            type="button"
            disabled={isProcessingPayment}
            onClick={onClose}
            className="rounded-xl border-2 border-slate-800 bg-white hover:bg-slate-50 px-4 py-2 text-xs sm:text-sm font-bold text-slate-800 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            {isComplete ? 'Close' : 'Step Away'}
          </button>
        </div>
      </div>
    </div>
  );
}
