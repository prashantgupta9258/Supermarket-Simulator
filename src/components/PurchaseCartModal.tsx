import { useState } from 'react';
import {
  X,
  ShoppingCart,
  Trash2,
  Plus,
  Minus,
  AlertTriangle,
  CheckCircle2,
  Truck,
  ArrowLeft,
} from 'lucide-react';
import type { PurchaseCartSnapshot, Supplier, WarehouseCapacityOverview } from '../game/types';

interface PurchaseCartModalProps {
  suppliers: Supplier[];
  activeSupplierId: string;
  cart: PurchaseCartSnapshot;
  warehouseCapacity: WarehouseCapacityOverview;
  onSelectSupplier: (supplierId: string) => void;
  onUpdateQty: (supplierId: string, productId: string, quantity: number) => void;
  onRemoveItem: (supplierId: string, productId: string) => void;
  onClearCart: (supplierId: string) => void;
  onConfirmPurchase: (supplierId: string) => { ok: boolean; message: string };
  onBackToSuppliers: () => void;
  onClose: () => void;
}

export function PurchaseCartModal({
  suppliers,
  activeSupplierId,
  cart,
  warehouseCapacity,
  onSelectSupplier,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onConfirmPurchase,
  onBackToSuppliers,
  onClose,
}: PurchaseCartModalProps) {
  const [statusMessage, setStatusMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const handleConfirm = () => {
    const result = onConfirmPurchase(cart.supplierId);
    setStatusMessage({ ok: result.ok, text: result.message });
    if (result.ok) {
      onClose();
    }
  };

  const remainingAfterOrder = cart.availableMoney - cart.totalCost;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-3 sm:p-5">
      <div className="cartoon-card w-full max-w-3xl max-h-[90vh] rounded-3xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between bg-amber-400 border-b-[3px] border-slate-800 px-5 sm:px-6 py-3.5 text-slate-900">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShoppingCart className="h-6 w-6 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-xl sm:text-2xl font-bold leading-tight truncate">
                PURCHASE CART
              </h2>
              <div className="text-xs font-bold text-slate-800 truncate">
                {cart.supplierName} · Instant Warehouse Delivery
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close purchase cart"
            className="cartoon-btn flex h-11 w-11 items-center justify-center rounded-xl bg-white text-slate-900 cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Supplier Switcher */}
        <div className="px-4 sm:px-6 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center gap-2 overflow-x-auto">
          {suppliers.map((s) => {
            const active = s.id === activeSupplierId;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setStatusMessage(null);
                  onSelectSupplier(s.id);
                }}
                className={`rounded-xl border-2 border-slate-800 px-3 py-1.5 text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-sky-500 text-white shadow-[0_2px_0_#1e293b]'
                    : 'bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                {s.name}
              </button>
            );
          })}
        </div>

        {/* Financial & Warehouse Summary Cards */}
        <div className="p-4 sm:px-6 bg-amber-50/70 border-b-2 border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-2xl border-2 border-slate-800 bg-white px-3 py-2">
            <div className="text-[11px] font-bold text-slate-500">Order Total</div>
            <div className="font-mono-num text-base sm:text-lg font-bold text-slate-900">
              ${cart.totalCost.toFixed(2)}
            </div>
          </div>

          <div className="rounded-2xl border-2 border-slate-800 bg-white px-3 py-2">
            <div className="text-[11px] font-bold text-slate-500">Available Balance</div>
            <div
              className={`font-mono-num text-base sm:text-lg font-bold ${
                cart.hasSufficientFunds ? 'text-emerald-700' : 'text-rose-600'
              }`}
            >
              ${cart.availableMoney.toFixed(2)}
            </div>
          </div>

          <div className="rounded-2xl border-2 border-slate-800 bg-white px-3 py-2">
            <div className="text-[11px] font-bold text-slate-500">After Order</div>
            <div
              className={`font-mono-num text-base sm:text-lg font-bold ${
                remainingAfterOrder >= 0 ? 'text-slate-800' : 'text-rose-600'
              }`}
            >
              ${remainingAfterOrder.toFixed(2)}
            </div>
          </div>

          <div className="rounded-2xl border-2 border-slate-800 bg-white px-3 py-2">
            <div className="text-[11px] font-bold text-slate-500">Warehouse Space</div>
            <div
              className={`font-mono-num text-base sm:text-lg font-bold ${
                cart.items.length === 0
                  ? 'text-slate-700'
                  : cart.warehousePlan.canFit
                    ? 'text-emerald-700'
                    : 'text-rose-600'
              }`}
            >
              {cart.items.length === 0
                ? `${warehouseCapacity.freeSlots}/${warehouseCapacity.totalSlots} free`
                : cart.warehousePlan.canFit
                  ? `${cart.warehousePlan.boxesUsed} box${cart.warehousePlan.boxesUsed === 1 ? '' : 'es'}`
                  : 'Full'}
            </div>
          </div>
        </div>

        {/* Cart Line Items */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 bg-[#fffdf7]">
          {statusMessage && (
            <div
              className={`mb-3 rounded-2xl border-2 border-slate-800 px-3.5 py-2.5 text-xs sm:text-sm font-bold flex items-center gap-2 ${
                statusMessage.ok ? 'bg-emerald-100 text-emerald-900' : 'bg-rose-100 text-rose-900'
              }`}
            >
              {statusMessage.ok ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              )}
              <span>{statusMessage.text}</span>
            </div>
          )}

          {cart.items.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 px-5 py-10 text-center">
              <div className="font-display text-lg font-bold text-slate-800">
                Cart Empty for {cart.supplierName}
              </div>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                Browse suppliers and add products to create a wholesale purchase order.
              </p>
              <button
                type="button"
                onClick={onBackToSuppliers}
                className="cartoon-btn mt-4 inline-flex items-center gap-2 rounded-xl bg-sky-500 hover:bg-sky-400 px-4 py-2 font-display text-sm font-bold text-white cursor-pointer"
              >
                <Truck className="h-4 w-4" />
                <span>Browse Suppliers</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 border-t border-b border-slate-200">
              {cart.items.map((item) => {
                const belowMin = item.quantity < item.minOrderQuantity;
                return (
                  <div
                    key={item.productId}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <div className="font-display text-base font-bold text-slate-900">
                        {item.productName}
                      </div>
                      <div className="text-xs font-medium text-slate-600 flex flex-wrap items-center gap-x-2">
                        <span className="font-mono-num">
                          ${item.wholesalePrice.toFixed(2)} / unit
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className={belowMin ? 'text-rose-600 font-bold' : 'text-slate-500'}>
                          Min order: {item.minOrderQuantity}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                      <div className="flex items-center rounded-xl border-2 border-slate-800 bg-white overflow-hidden">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateQty(cart.supplierId, item.productId, item.quantity - 1)
                          }
                          aria-label={`Decrease ${item.productName}`}
                          className="flex h-10 w-10 items-center justify-center hover:bg-slate-100 text-slate-900 cursor-pointer"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <span className="w-10 text-center font-mono-num text-sm font-bold text-slate-900">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateQty(cart.supplierId, item.productId, item.quantity + 1)
                          }
                          aria-label={`Increase ${item.productName}`}
                          className="flex h-10 w-10 items-center justify-center hover:bg-slate-100 text-slate-900 cursor-pointer"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="w-20 text-right font-mono-num text-base font-bold text-slate-900">
                        ${item.subtotal.toFixed(2)}
                      </div>

                      <button
                        type="button"
                        onClick={() => onRemoveItem(cart.supplierId, item.productId)}
                        aria-label={`Remove ${item.productName}`}
                        className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-slate-800 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Validation Status Banner */}
          {cart.items.length > 0 && cart.blockReason && (
            <div className="mt-4 rounded-2xl border-2 border-slate-800 bg-rose-50 px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm font-bold text-rose-800">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{cart.blockReason}</span>
            </div>
          )}

          {cart.items.length > 0 && cart.canConfirm && (
            <div className="mt-4 rounded-2xl border-2 border-slate-800 bg-emerald-50 px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm font-bold text-emerald-900">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Ready to deliver {cart.totalUnits} unit{cart.totalUnits === 1 ? '' : 's'} into{' '}
                {cart.warehousePlan.boxesUsed} warehouse storage slot
                {cart.warehousePlan.boxesUsed === 1 ? '' : 's'}.
              </span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 bg-slate-100 border-t-[3px] border-slate-800 px-5 sm:px-6 py-3.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBackToSuppliers}
              className="flex items-center gap-1.5 rounded-xl border-2 border-slate-800 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs sm:text-sm font-bold text-slate-800 cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Suppliers</span>
            </button>

            {cart.items.length > 0 && (
              <button
                type="button"
                onClick={() => onClearCart(cart.supplierId)}
                className="flex items-center gap-1.5 rounded-xl border-2 border-slate-800 bg-white hover:bg-rose-50 px-3 py-2 text-xs sm:text-sm font-bold text-rose-700 cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="h-4 w-4" />
                <span>Clear</span>
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={!cart.canConfirm}
            onClick={handleConfirm}
            className={`cartoon-btn flex items-center gap-2 rounded-xl px-5 py-2.5 font-display text-sm sm:text-base font-bold whitespace-nowrap ${
              cart.canConfirm
                ? 'bg-emerald-500 hover:bg-emerald-400 text-white cursor-pointer'
                : 'bg-slate-300 text-slate-500 cursor-not-allowed opacity-70'
            }`}
          >
            <Truck className="h-4 w-4" />
            <span>Confirm Order (${cart.totalCost.toFixed(2)})</span>
          </button>
        </div>
      </div>
    </div>
  );
}
