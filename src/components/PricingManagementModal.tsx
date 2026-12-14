import { useState } from 'react';
import { X, Tag, RotateCcw, Check, AlertTriangle } from 'lucide-react';
import { PRODUCT_CATEGORIES } from '../game/products/ProductCatalog';
import type { ProductCategory, ProductPricingEntry } from '../game/types';

interface PricingManagementModalProps {
  entries: ProductPricingEntry[];
  onUpdatePrice: (productId: string, newPrice: number) => { ok: boolean; message: string };
  onResetPrice: (productId: string) => void;
  onResetAllPrices: () => void;
  onClose: () => void;
}

const CATEGORY_TABS: Array<{ id: 'all' | ProductCategory; label: string }> = [
  { id: 'all', label: 'All (12)' },
  { id: 'dairy', label: 'Dairy' },
  { id: 'bakery', label: 'Bakery' },
  { id: 'pantry', label: 'Pantry' },
  { id: 'snacks', label: 'Snacks' },
  { id: 'beverages', label: 'Beverages' },
];

export function PricingManagementModal({
  entries,
  onUpdatePrice,
  onResetPrice,
  onResetAllPrices,
  onClose,
}: PricingManagementModalProps) {
  const [selectedCategory, setSelectedCategory] = useState<'all' | ProductCategory>('all');
  const [draftInputs, setDraftInputs] = useState<Record<string, string>>({});
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});

  const filtered =
    selectedCategory === 'all'
      ? entries
      : entries.filter((e) => e.category === selectedCategory);

  const avgMargin =
    entries.length > 0
      ? entries.reduce((sum, e) => sum + e.marginPercent, 0) / entries.length
      : 0;

  const getInputValue = (entry: ProductPricingEntry): string => {
    return draftInputs[entry.productId] !== undefined
      ? draftInputs[entry.productId]
      : entry.currentSellingPrice.toFixed(2);
  };

  const handleApply = (entry: ProductPricingEntry) => {
    const rawStr = getInputValue(entry).trim();
    const parsed = Number(rawStr);
    if (!rawStr || !Number.isFinite(parsed) || parsed <= 0) {
      setRowErrors((prev) => ({
        ...prev,
        [entry.productId]: 'Price must be greater than $0.00.',
      }));
      return;
    }

    const res = onUpdatePrice(entry.productId, parsed);
    if (!res.ok) {
      setRowErrors((prev) => ({ ...prev, [entry.productId]: res.message }));
    } else {
      setRowErrors((prev) => {
        const next = { ...prev };
        delete next[entry.productId];
        return next;
      });
      setDraftInputs((prev) => {
        const next = { ...prev };
        delete next[entry.productId];
        return next;
      });
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-3 sm:p-5">
      <div className="cartoon-card w-full max-w-4xl max-h-[90vh] rounded-3xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between bg-violet-500 border-b-[3px] border-slate-800 px-5 sm:px-6 py-3.5 text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <Tag className="h-6 w-6 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-xl sm:text-2xl font-bold leading-tight truncate">
                PRODUCT PRICING
              </h2>
              <div className="text-xs font-semibold text-violet-100 truncate">
                Set retail prices · Applies to new baskets &amp; checkouts immediately
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close pricing management"
            className="cartoon-btn flex h-11 w-11 items-center justify-center rounded-xl bg-white text-slate-900 cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Summary & Category Tabs */}
        <div className="bg-amber-50 border-b-2 border-slate-200 px-5 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
          <div className="font-bold text-slate-800">
            Catalog Average Gross Margin:{' '}
            <span className="font-mono-num text-emerald-700">{avgMargin.toFixed(1)}%</span>
          </div>
          <div className="text-xs font-semibold text-slate-600">
            Active checkout bills keep their original scanned prices.
          </div>
        </div>

        <div className="px-5 sm:px-6 pt-3 pb-2 flex items-center gap-1.5 overflow-x-auto border-b border-slate-200 bg-white">
          {CATEGORY_TABS.map((tab) => {
            const active = selectedCategory === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedCategory(tab.id)}
                className={`rounded-xl border-2 border-slate-800 px-3 py-1.5 text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap shrink-0 ${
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

        {/* Scrollable Pricing Rows */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-3 bg-[#fffdf7] divide-y divide-slate-200">
          {filtered.map((entry) => {
            const catMeta = PRODUCT_CATEGORIES[entry.category];
            const inputVal = getInputValue(entry);
            const parsedPreview = Number(inputVal);
            const previewPrice =
              Number.isFinite(parsedPreview) && parsedPreview > 0
                ? parsedPreview
                : entry.currentSellingPrice;
            const previewMargin = previewPrice - entry.purchaseCost;
            const previewPct = previewPrice > 0 ? (previewMargin / previewPrice) * 100 : 0;
            const isCustomized =
              Math.abs(entry.currentSellingPrice - entry.defaultSellingPrice) > 0.001;
            const errorMsg = rowErrors[entry.productId];

            return (
              <div key={entry.productId} className="py-3 space-y-1.5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  {/* Product Info */}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-display text-base font-bold text-slate-900">
                        {entry.productName}
                      </span>
                      <span
                        className="text-xs font-bold"
                        style={{ color: catMeta.badgeText }}
                      >
                        {catMeta.label}
                      </span>
                      {isCustomized && (
                        <span className="text-xs font-bold text-violet-700">· Custom Price</span>
                      )}
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-0.5 text-xs font-semibold text-slate-600">
                      <span>
                        Purchase Cost:{' '}
                        <strong className="font-mono-num text-slate-900">
                          ${entry.purchaseCost.toFixed(2)}
                        </strong>
                      </span>
                      <span>
                        Current Sell:{' '}
                        <strong className="font-mono-num text-slate-900">
                          ${entry.currentSellingPrice.toFixed(2)}
                        </strong>
                      </span>
                      <span
                        className={
                          previewMargin >= 0 ? 'text-emerald-700 font-bold' : 'text-rose-600 font-bold'
                        }
                      >
                        Est. Margin:{' '}
                        <strong className="font-mono-num">
                          {previewMargin >= 0 ? '+' : '-'}${Math.abs(previewMargin).toFixed(2)} (
                          {previewPct.toFixed(0)}%)
                        </strong>
                      </span>
                    </div>
                  </div>

                  {/* Price Editor Controls */}
                  <div className="flex items-center justify-between md:justify-end gap-2 shrink-0">
                    <label className="flex items-center rounded-xl border-2 border-slate-800 bg-white px-2.5 h-10 focus-within:ring-2 focus-within:ring-violet-400">
                      <span className="font-mono-num text-sm font-bold text-slate-500 mr-1">$</span>
                      <input
                        type="number"
                        step="0.10"
                        min="0.01"
                        max="999.99"
                        value={inputVal}
                        aria-label={`New selling price for ${entry.productName}`}
                        onChange={(e) => {
                          setDraftInputs((prev) => ({
                            ...prev,
                            [entry.productId]: e.target.value,
                          }));
                          if (rowErrors[entry.productId]) {
                            setRowErrors((prev) => {
                              const next = { ...prev };
                              delete next[entry.productId];
                              return next;
                            });
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleApply(entry);
                        }}
                        className="w-20 font-mono-num text-sm font-bold text-slate-900 bg-transparent focus:outline-none"
                      />
                    </label>

                    <button
                      type="button"
                      onClick={() => handleApply(entry)}
                      className="cartoon-btn flex h-10 items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3.5 font-display text-xs sm:text-sm font-bold text-white cursor-pointer whitespace-nowrap"
                    >
                      <Check className="h-4 w-4" />
                      <span>Set</span>
                    </button>

                    {isCustomized && (
                      <button
                        type="button"
                        onClick={() => {
                          setDraftInputs((prev) => {
                            const next = { ...prev };
                            delete next[entry.productId];
                            return next;
                          });
                          onResetPrice(entry.productId);
                        }}
                        aria-label={`Reset ${entry.productName} price to default`}
                        title={`Reset to $${entry.defaultSellingPrice.toFixed(2)}`}
                        className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-slate-800 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
                      >
                        <RotateCcw className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                {errorMsg && (
                  <div className="flex items-center gap-1.5 text-xs font-bold text-rose-600">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 bg-slate-100 border-t-[3px] border-slate-800 px-5 sm:px-6 py-3.5">
          <button
            type="button"
            onClick={() => {
              setDraftInputs({});
              setRowErrors({});
              onResetAllPrices();
            }}
            className="flex items-center gap-1.5 rounded-xl border-2 border-slate-800 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs sm:text-sm font-bold text-slate-800 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Reset All Defaults</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="cartoon-btn rounded-xl bg-violet-500 hover:bg-violet-400 px-6 py-2 font-display text-base font-bold text-white cursor-pointer whitespace-nowrap"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
