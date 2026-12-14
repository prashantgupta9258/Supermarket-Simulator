import { useState } from 'react';
import {
  X,
  Truck,
  ShoppingCart,
  Plus,
  Minus,
  PackageCheck,
  DollarSign,
  Warehouse,
} from 'lucide-react';
import {
  PRODUCT_CATEGORIES,
  formatCategoryList,
  getProductById,
} from '../game/products/ProductCatalog';
import type {
  ProductStockSummary,
  PurchaseCartSnapshot,
  Supplier,
  WarehouseCapacityOverview,
} from '../game/types';

interface SupplierModalProps {
  suppliers: Supplier[];
  activeSupplierId: string;
  cart: PurchaseCartSnapshot;
  totalCartUnitsAllSuppliers: number;
  money: number;
  stockSummaries: ProductStockSummary[];
  warehouseCapacity: WarehouseCapacityOverview;
  onSelectSupplier: (supplierId: string) => void;
  onAddToCart: (supplierId: string, productId: string, quantity: number) => void;
  onOpenCart: () => void;
  onClose: () => void;
}

export function SupplierModal({
  suppliers,
  activeSupplierId,
  cart,
  totalCartUnitsAllSuppliers,
  money,
  stockSummaries,
  warehouseCapacity,
  onSelectSupplier,
  onAddToCart,
  onOpenCart,
  onClose,
}: SupplierModalProps) {
  const [draftQuantities, setDraftQuantities] = useState<Record<string, number>>({});

  const activeSupplier =
    suppliers.find((s) => s.id === activeSupplierId) ?? suppliers[0];

  const stockMap = new Map(stockSummaries.map((s) => [s.productId, s]));
  const cartQtyMap = new Map(cart.items.map((i) => [i.productId, i.quantity]));

  const getDraftQty = (supplierId: string, productId: string, minQty: number): number => {
    const key = `${supplierId}:${productId}`;
    const stored = draftQuantities[key];
    return typeof stored === 'number' && stored >= 1 ? stored : minQty;
  };

  const setDraftQty = (supplierId: string, productId: string, nextQty: number) => {
    const key = `${supplierId}:${productId}`;
    const clamped = Math.max(1, Math.min(200, Math.floor(nextQty)));
    setDraftQuantities((prev) => ({ ...prev, [key]: clamped }));
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-3 sm:p-5">
      <div className="cartoon-card w-full max-w-4xl max-h-[90vh] rounded-3xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between bg-sky-500 border-b-[3px] border-slate-800 px-5 sm:px-6 py-3.5 text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <Truck className="h-6 w-6 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-xl sm:text-2xl font-bold leading-tight truncate">
                WHOLESALE SUPPLIERS
              </h2>
              <div className="text-xs font-semibold text-sky-100 truncate">
                Order stock directly into warehouse delivery boxes
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close suppliers"
            className="cartoon-btn flex h-11 w-11 items-center justify-center rounded-xl bg-white text-slate-900 cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Balance & Warehouse Capacity Strip */}
        <div className="bg-amber-50 border-b-2 border-slate-200 px-5 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 font-bold text-slate-800">
            <span className="flex items-center gap-1 whitespace-nowrap">
              <DollarSign className="h-4 w-4 text-emerald-600" />
              <span>Balance:</span>
              <strong className="font-mono-num text-emerald-700">
                ${money.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </strong>
            </span>
            <span className="flex items-center gap-1.5 whitespace-nowrap">
              <Warehouse className="h-4 w-4 text-sky-600" />
              <span>Warehouse Slots Free:</span>
              <strong className="font-mono-num text-slate-900">
                {warehouseCapacity.freeSlots}/{warehouseCapacity.totalSlots}
              </strong>
              {warehouseCapacity.totalPartialUnits > 0 && (
                <span className="text-slate-500 font-semibold">
                  (+{warehouseCapacity.totalPartialUnits} partial room)
                </span>
              )}
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenCart}
            className="cartoon-btn flex items-center gap-2 rounded-xl bg-amber-300 hover:bg-amber-200 px-3.5 py-1.5 font-display text-xs sm:text-sm font-bold text-slate-900 cursor-pointer whitespace-nowrap"
          >
            <ShoppingCart className="h-4 w-4" />
            <span>
              Cart ({totalCartUnitsAllSuppliers})
              {cart.totalCost > 0 ? ` · $${cart.totalCost.toFixed(2)}` : ''}
            </span>
          </button>
        </div>

        {/* Supplier Tabs */}
        <div className="px-4 sm:px-6 pt-3.5 pb-3 bg-slate-50 border-b-2 border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {suppliers.map((supplier) => {
            const active = activeSupplier?.id === supplier.id;
            return (
              <button
                key={supplier.id}
                type="button"
                onClick={() => onSelectSupplier(supplier.id)}
                className={`text-left rounded-2xl border-2 border-slate-800 px-3.5 py-2.5 cursor-pointer transition-colors ${
                  active
                    ? 'bg-amber-300 text-slate-900 shadow-[0_3px_0_#1e293b]'
                    : 'bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                <div className="font-display text-sm sm:text-base font-bold leading-tight truncate">
                  {supplier.name}
                </div>
                <div className="text-[11px] font-semibold text-slate-700 truncate mt-0.5">
                  {formatCategoryList(supplier.categories)}
                </div>
                <div className="text-[11px] font-medium text-slate-600 mt-1 flex items-center justify-between gap-2">
                  <span className="truncate">{supplier.offerings.length} products</span>
                  <span className="font-bold text-emerald-800 shrink-0">Instant Dock</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Active Supplier Banner */}
        {activeSupplier && (
          <div className="px-5 sm:px-6 py-2.5 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-700">{activeSupplier.tagline}</span>
            <span className="font-bold text-sky-700">{activeSupplier.deliveryInfo}</span>
          </div>
        )}

        {/* Scrollable Offerings List */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-3 bg-[#fffdf7] divide-y divide-slate-200">
          {activeSupplier?.offerings.map((offering) => {
            const product = getProductById(offering.productId);
            if (!product) return null;

            const catMeta = PRODUCT_CATEGORIES[product.category];
            const stock = stockMap.get(product.id);
            const inCartQty = cartQtyMap.get(product.id) ?? 0;
            const qty = getDraftQty(activeSupplier.id, product.id, offering.minOrderQuantity);
            const lineCost = offering.wholesalePrice * qty;
            const receivable = warehouseCapacity.perProductReceivable[product.id] ?? 0;

            return (
              <div
                key={product.id}
                className="py-3 flex flex-col md:flex-row md:items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="font-display text-base font-bold text-slate-900">
                      {product.name}
                    </span>
                    <span
                      className="text-xs font-bold"
                      style={{ color: catMeta.badgeText }}
                    >
                      {catMeta.label}
                    </span>
                    {inCartQty > 0 && (
                      <span className="text-xs font-bold text-emerald-700">
                        · {inCartQty} in cart
                      </span>
                    )}
                  </div>

                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-600 font-medium">
                    <span>
                      Wholesale:{' '}
                      <strong className="font-mono-num text-slate-900">
                        ${offering.wholesalePrice.toFixed(2)}
                      </strong>
                    </span>
                    <span>
                      Retail:{' '}
                      <strong className="font-mono-num text-emerald-700">
                        ${product.sellingPrice.toFixed(2)}
                      </strong>
                    </span>
                    <span>
                      Min Qty:{' '}
                      <strong className="font-mono-num text-slate-800">
                        {offering.minOrderQuantity}
                      </strong>
                    </span>
                    <span>
                      Stock:{' '}
                      <strong className="font-mono-num text-slate-800">
                        {stock?.warehouseQuantity ?? 0} wh / {stock?.shelfQuantity ?? 0} shelf
                      </strong>
                    </span>
                    <span
                      className={
                        receivable === 0 ? 'text-rose-600 font-bold' : 'text-sky-700 font-semibold'
                      }
                    >
                      Dock Room: <strong className="font-mono-num">{receivable}</strong>
                    </span>
                  </div>
                </div>

                {/* Quantity Stepper + Add to Cart */}
                <div className="flex items-center justify-between md:justify-end gap-2 shrink-0">
                  <div className="flex items-center rounded-xl border-2 border-slate-800 bg-white overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setDraftQty(activeSupplier.id, product.id, qty - 1)}
                      aria-label={`Decrease ${product.name} quantity`}
                      className="flex h-10 w-10 items-center justify-center hover:bg-slate-100 text-slate-900 cursor-pointer"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={qty}
                      aria-label={`${product.name} order quantity`}
                      onChange={(e) => {
                        const parsed = parseInt(e.target.value, 10);
                        if (!Number.isNaN(parsed)) {
                          setDraftQty(activeSupplier.id, product.id, parsed);
                        }
                      }}
                      className="w-12 text-center font-mono-num text-sm font-bold text-slate-900 bg-transparent focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setDraftQty(activeSupplier.id, product.id, qty + 1)}
                      aria-label={`Increase ${product.name} quantity`}
                      className="flex h-10 w-10 items-center justify-center hover:bg-slate-100 text-slate-900 cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setDraftQty(activeSupplier.id, product.id, product.boxCapacity)
                    }
                    className="h-10 rounded-xl border-2 border-slate-800 bg-slate-100 hover:bg-slate-200 px-2.5 text-xs font-bold text-slate-800 cursor-pointer whitespace-nowrap"
                    title={`Set to 1 full box (${product.boxCapacity} units)`}
                  >
                    1 Box ({product.boxCapacity})
                  </button>

                  <button
                    type="button"
                    onClick={() => onAddToCart(activeSupplier.id, product.id, qty)}
                    className="cartoon-btn flex h-10 items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3.5 font-display text-xs sm:text-sm font-bold text-white cursor-pointer whitespace-nowrap"
                  >
                    <PackageCheck className="h-4 w-4" />
                    <span>Add (${lineCost.toFixed(2)})</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-100 border-t-[3px] border-slate-800 px-5 sm:px-6 py-3.5">
          <div className="text-xs font-semibold text-slate-600">
            Delivered stock arrives in warehouse boxes ready to carry &amp; stock on shelves.
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenCart}
              className="cartoon-btn flex items-center gap-2 rounded-xl bg-amber-300 hover:bg-amber-200 px-4 py-2 font-display text-sm sm:text-base font-bold text-slate-900 cursor-pointer whitespace-nowrap"
            >
              <ShoppingCart className="h-4 w-4" />
              <span>Review Cart ({cart.totalUnits})</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="cartoon-btn rounded-xl bg-white hover:bg-slate-50 px-5 py-2 font-display text-sm sm:text-base font-bold text-slate-900 cursor-pointer whitespace-nowrap"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
