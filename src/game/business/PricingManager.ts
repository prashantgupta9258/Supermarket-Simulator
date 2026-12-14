import {
  PRODUCT_CATALOG,
  getDefaultSellingPrice,
  getProductById,
  setAuthoritativeSellingPrice,
} from '../products/ProductCatalog';
import type { ProductPricingEntry } from '../types';

export const PRICING_STORAGE_KEY = 'supermarket_sim_pricing_v1';
const MIN_PRICE = 0.01;
const MAX_PRICE = 999.99;

interface PricingSaveData {
  version: 1;
  savedAt: number;
  prices: Record<string, number>;
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Single authoritative manager for custom retail selling prices.
 * Synchronizes directly with ProductCatalog.sellingPrice without altering purchaseCost.
 * New customer baskets and new checkout bills immediately read the updated sellingPrice,
 * while active checkout bills preserve the prices snapshotted when billing started.
 */
export class PricingManager {
  private customPrices = new Map<string, number>();
  private listeners = new Set<() => void>();

  constructor() {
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

  public setPrice(
    productId: string,
    rawPrice: number
  ): { ok: boolean; message: string; updatedPrice?: number } {
    const product = getProductById(productId);
    if (!product) {
      return { ok: false, message: 'Product not found.' };
    }

    if (typeof rawPrice !== 'number' || !Number.isFinite(rawPrice) || rawPrice <= 0) {
      return { ok: false, message: 'Selling price must be greater than $0.00.' };
    }

    const cleanPrice = roundCurrency(rawPrice);
    if (cleanPrice < MIN_PRICE || cleanPrice > MAX_PRICE) {
      return {
        ok: false,
        message: `Selling price must be between $${MIN_PRICE.toFixed(2)} and $${MAX_PRICE.toFixed(2)}.`,
      };
    }

    const updated = setAuthoritativeSellingPrice(productId, cleanPrice);
    if (!updated) {
      return { ok: false, message: 'Failed to update product price.' };
    }

    this.customPrices.set(productId, cleanPrice);
    this.saveToStorage();
    this.notify();

    return {
      ok: true,
      message: `Updated ${product.name} selling price to $${cleanPrice.toFixed(2)}.`,
      updatedPrice: cleanPrice,
    };
  }

  public resetPrice(productId: string): { ok: boolean; message: string } {
    const product = getProductById(productId);
    if (!product) return { ok: false, message: 'Product not found.' };

    const defaultPrice = getDefaultSellingPrice(productId);
    setAuthoritativeSellingPrice(productId, defaultPrice);
    this.customPrices.delete(productId);
    this.saveToStorage();
    this.notify();

    return {
      ok: true,
      message: `Reset ${product.name} price to default ($${defaultPrice.toFixed(2)}).`,
    };
  }

  public resetAllPrices(): { ok: boolean; message: string } {
    for (const product of PRODUCT_CATALOG) {
      setAuthoritativeSellingPrice(product.id, getDefaultSellingPrice(product.id));
    }
    this.customPrices.clear();
    this.saveToStorage();
    this.notify();
    return { ok: true, message: 'All product selling prices reset to catalog defaults.' };
  }

  public getPricingEntries(): ProductPricingEntry[] {
    return PRODUCT_CATALOG.map((product) => {
      const unitMargin = roundCurrency(product.sellingPrice - product.purchaseCost);
      const marginPercent =
        product.sellingPrice > 0
          ? Math.round((unitMargin / product.sellingPrice) * 1000) / 10
          : 0;
      return {
        productId: product.id,
        productName: product.name,
        category: product.category,
        purchaseCost: product.purchaseCost,
        defaultSellingPrice: getDefaultSellingPrice(product.id),
        currentSellingPrice: product.sellingPrice,
        unitMargin,
        marginPercent,
      };
    });
  }

  private saveToStorage(): void {
    try {
      const prices: Record<string, number> = {};
      for (const [id, price] of this.customPrices.entries()) {
        prices[id] = price;
      }
      const payload: PricingSaveData = {
        version: 1,
        savedAt: Date.now(),
        prices,
      };
      window.localStorage.setItem(PRICING_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage restrictions safely
    }
  }

  private loadFromStorage(): void {
    try {
      const raw = window.localStorage.getItem(PRICING_STORAGE_KEY);
      if (!raw) return;

      const parsed = JSON.parse(raw) as Partial<PricingSaveData>;
      if (!parsed || parsed.version !== 1 || !parsed.prices || typeof parsed.prices !== 'object') {
        return;
      }

      for (const [productId, price] of Object.entries(parsed.prices)) {
        if (
          typeof price === 'number' &&
          Number.isFinite(price) &&
          price >= MIN_PRICE &&
          price <= MAX_PRICE &&
          getProductById(productId)
        ) {
          const clean = roundCurrency(price);
          setAuthoritativeSellingPrice(productId, clean);
          this.customPrices.set(productId, clean);
        }
      }
    } catch {
      // Ignore corrupted JSON and retain catalog defaults
    }
  }
}
