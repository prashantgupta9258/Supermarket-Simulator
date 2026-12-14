import { useState } from 'react';
import { X, Package, Store, Box, RotateCcw } from 'lucide-react';
import { PRODUCT_CATALOG, PRODUCT_CATEGORIES, getProductById } from '../game/products/ProductCatalog';
import type {
  CarriedBoxState,
  ProductCategory,
  ProductDefinition,
  ProductStockSummary,
} from '../game/types';

interface InventoryModalProps {
  stockSummaries: ProductStockSummary[];
  carriedBox: CarriedBoxState | null;
  onResetStock: () => void;
  onClose: () => void;
}

function ProductEmblem({ product }: { product: ProductDefinition }) {
  return (
    <div
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-slate-900 shadow-[0_2px_0_#1e293b]"
      style={{ backgroundColor: product.primaryColor }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 36 36" className="h-7 w-7" fill="none">
        {product.shape === 'milk_carton' || product.shape === 'juice_carton' ? (
          <>
            <path d="M11 12L18 6L25 12V30H11V12Z" fill={product.secondaryColor} stroke="#1e293b" strokeWidth="2.4" strokeLinejoin="round" />
            <rect x="14" y="17" width="8" height="7" rx="1.5" fill="#fffdf7" stroke="#1e293b" strokeWidth="1.8" />
          </>
        ) : product.shape === 'water_bottle' || product.shape === 'cooking_oil' ? (
          <>
            <rect x="15" y="5" width="6" height="4" rx="1" fill={product.accentColor} stroke="#1e293b" strokeWidth="2" />
            <path d="M14 9H22L24 14V29C24 30.1 23.1 31 22 31H14C12.9 31 12 30.1 12 29V14L14 9Z" fill={product.secondaryColor} stroke="#1e293b" strokeWidth="2.2" />
            <rect x="12.5" y="17" width="11" height="6" fill="#fffdf7" stroke="#1e293b" strokeWidth="1.6" />
          </>
        ) : product.shape === 'bread_loaf' ? (
          <>
            <path d="M7 18C7 12.5 11.5 9 18 9C24.5 9 29 12.5 29 18V27H7V18Z" fill={product.secondaryColor} stroke="#1e293b" strokeWidth="2.4" strokeLinejoin="round" />
            <path d="M12 15L15 19M18 14L21 19M23 15L25 18" stroke={product.accentColor} strokeWidth="2" strokeLinecap="round" />
          </>
        ) : product.shape === 'egg_carton' ? (
          <>
            <rect x="6" y="13" width="24" height="14" rx="3" fill={product.secondaryColor} stroke="#1e293b" strokeWidth="2.2" />
            <circle cx="12" cy="18" r="2.3" fill="#fffdf7" stroke="#1e293b" strokeWidth="1.6" />
            <circle cx="18" cy="18" r="2.3" fill="#fffdf7" stroke="#1e293b" strokeWidth="1.6" />
            <circle cx="24" cy="18" r="2.3" fill="#fffdf7" stroke="#1e293b" strokeWidth="1.6" />
          </>
        ) : product.shape === 'canned_food' ? (
          <>
            <rect x="10" y="9" width="16" height="19" rx="2" fill={product.secondaryColor} stroke="#1e293b" strokeWidth="2.2" />
            <ellipse cx="18" cy="9.5" rx="8" ry="2.5" fill={product.accentColor} stroke="#1e293b" strokeWidth="2" />
            <rect x="10" y="15" width="16" height="7" fill={product.primaryColor} stroke="#1e293b" strokeWidth="1.6" />
          </>
        ) : (
          <>
            <rect x="9" y="7" width="18" height="22" rx="3" fill={product.secondaryColor} stroke="#1e293b" strokeWidth="2.2" />
            <rect x="12" y="12" width="12" height="9" rx="1.5" fill="#fffdf7" stroke="#1e293b" strokeWidth="1.8" />
            <rect x="12" y="23" width="12" height="3" rx="1" fill={product.accentColor} />
          </>
        )}
      </svg>
    </div>
  );
}

const CATEGORY_TABS: Array<{ id: 'all' | ProductCategory; label: string }> = [
  { id: 'all', label: 'All (12)' },
  { id: 'dairy', label: 'Dairy' },
  { id: 'bakery', label: 'Bakery' },
  { id: 'pantry', label: 'Pantry' },
  { id: 'snacks', label: 'Snacks' },
  { id: 'beverages', label: 'Beverages' },
];

export function InventoryModal({
  stockSummaries,
  carriedBox,
  onResetStock,
  onClose,
}: InventoryModalProps) {
  const [selectedCategory, setSelectedCategory] = useState<'all' | ProductCategory>('all');

  const summaryMap = new Map(stockSummaries.map((s) => [s.productId, s]));

  const totalWarehouse = stockSummaries.reduce((acc, s) => acc + s.warehouseQuantity, 0);
  const totalShelf = stockSummaries.reduce((acc, s) => acc + s.shelfQuantity, 0);
  const totalAll = stockSummaries.reduce((acc, s) => acc + s.totalQuantity, 0);

  const carriedProduct = carriedBox ? getProductById(carriedBox.productId) : null;

  const filteredProducts =
    selectedCategory === 'all'
      ? PRODUCT_CATALOG
      : PRODUCT_CATALOG.filter((p) => p.category === selectedCategory);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-3 sm:p-5">
      <div className="cartoon-card w-full max-w-3xl max-h-[88vh] rounded-3xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between bg-emerald-500 border-b-[3px] border-slate-800 px-5 sm:px-6 py-3.5">
          <div className="flex items-center gap-2.5">
            <Package className="h-6 w-6 text-white" />
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white tracking-tight">
              STORE INVENTORY
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close inventory"
            className="cartoon-btn flex h-10 w-10 items-center justify-center rounded-xl bg-white text-slate-900 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Summary Strip */}
        <div className="bg-amber-50 border-b-2 border-slate-200 px-5 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 font-semibold text-slate-700">
            <span className="flex items-center gap-1.5">
              <Box className="h-4 w-4 text-sky-600" />
              <span>Warehouse:</span>
              <strong className="font-mono-num text-slate-900">{totalWarehouse}</strong>
            </span>
            <span className="flex items-center gap-1.5">
              <Store className="h-4 w-4 text-emerald-600" />
              <span>On Shelves:</span>
              <strong className="font-mono-num text-slate-900">{totalShelf}</strong>
            </span>
            <span className="text-slate-500">
              Total Available: <strong className="font-mono-num text-slate-900">{totalAll}</strong>
            </span>
          </div>

          {carriedBox && carriedProduct && (
            <div className="font-semibold text-amber-800">
              Carrying: {carriedProduct.name} (
              <span className="font-mono-num">
                {carriedBox.quantity}/{carriedBox.maxQuantity}
              </span>
              )
            </div>
          )}
        </div>

        {/* Category Filter Tabs */}
        <div className="px-5 sm:px-6 pt-3.5 pb-2 flex items-center gap-1.5 overflow-x-auto border-b border-slate-200">
          {CATEGORY_TABS.map((tab) => {
            const active = selectedCategory === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedCategory(tab.id)}
                className={`rounded-xl border-2 border-slate-800 px-3 py-1.5 text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-amber-300 text-slate-900 shadow-[0_2px_0_#1e293b]'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Scrollable Product Rows */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-3 divide-y divide-slate-200">
          {filteredProducts.map((product) => {
            const stock = summaryMap.get(product.id) ?? {
              productId: product.id,
              warehouseQuantity: 0,
              shelfQuantity: 0,
              carriedQuantity: 0,
              totalQuantity: 0,
            };
            const catMeta = PRODUCT_CATEGORIES[product.category];

            return (
              <div
                key={product.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <ProductEmblem product={product} />
                  <div className="min-w-0">
                    <div className="font-display text-base font-bold text-slate-900 truncate">
                      {product.name}
                    </div>
                    <div className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
                      <span style={{ color: catMeta.badgeText }} className="font-bold">
                        {catMeta.label}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">Cost ${product.purchaseCost.toFixed(2)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num text-emerald-700 font-semibold">
                        Sell ${product.sellingPrice.toFixed(2)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Quantities Grid (Tabular Numerals) */}
                <div className="grid grid-cols-3 sm:flex items-center gap-3 sm:gap-5 text-right shrink-0 pl-14 sm:pl-0">
                  <div>
                    <div className="text-[11px] font-semibold text-slate-500">Warehouse</div>
                    <div className="font-mono-num text-sm sm:text-base font-bold text-sky-700">
                      {stock.warehouseQuantity}
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-semibold text-slate-500">On Shelf</div>
                    <div className="font-mono-num text-sm sm:text-base font-bold text-emerald-700">
                      {stock.shelfQuantity}
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-semibold text-slate-500">
                      {stock.carriedQuantity > 0 ? `Avail (+${stock.carriedQuantity})` : 'Available'}
                    </div>
                    <div className="font-mono-num text-sm sm:text-base font-bold text-slate-900">
                      {stock.totalQuantity}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 bg-slate-100 border-t-[3px] border-slate-800 px-5 sm:px-6 py-3.5">
          <button
            type="button"
            onClick={onResetStock}
            className="flex items-center gap-1.5 rounded-xl border-2 border-slate-800 bg-white px-3.5 py-2 text-xs sm:text-sm font-bold text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Reset Stock</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="cartoon-btn rounded-xl bg-emerald-500 hover:bg-emerald-400 px-6 py-2 font-display text-base font-bold text-white cursor-pointer whitespace-nowrap"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
