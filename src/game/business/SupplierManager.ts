import { PRODUCT_CATALOG, getProductById } from '../products/ProductCatalog';
import type { ProductCategory, Supplier, SupplierProductOffering } from '../types';

interface SupplierBlueprint {
  id: string;
  name: string;
  tagline: string;
  categories: ProductCategory[];
  deliveryInfo: string;
  estimatedDeliverySeconds: number;
  items: Array<{ productId: string; minOrderQuantity: number }>;
}

const SUPPLIER_BLUEPRINTS: SupplierBlueprint[] = [
  {
    id: 'fresh-foods',
    name: 'Fresh Foods Supplier',
    tagline: 'Chilled dairy, farm eggs, artisan bakery & fresh juice',
    categories: ['dairy', 'bakery', 'beverages'],
    deliveryInfo: 'Direct Chilled Van · Instant Warehouse Unload',
    estimatedDeliverySeconds: 0,
    items: [
      { productId: 'milk', minOrderQuantity: 2 },
      { productId: 'eggs', minOrderQuantity: 2 },
      { productId: 'bread', minOrderQuantity: 2 },
      { productId: 'juice', minOrderQuantity: 2 },
    ],
  },
  {
    id: 'daily-grocery',
    name: 'Daily Grocery Wholesale',
    tagline: 'Pantry staples, snacks & everyday bottled beverages',
    categories: ['pantry', 'snacks', 'beverages'],
    deliveryInfo: 'Regional Pallet Truck · Instant Warehouse Unload',
    estimatedDeliverySeconds: 0,
    items: [
      { productId: 'rice', minOrderQuantity: 2 },
      { productId: 'cereal', minOrderQuantity: 2 },
      { productId: 'canned_food', minOrderQuantity: 3 },
      { productId: 'cooking_oil', minOrderQuantity: 2 },
      { productId: 'chips', minOrderQuantity: 2 },
      { productId: 'chocolate', minOrderQuantity: 3 },
      { productId: 'biscuits', minOrderQuantity: 2 },
      { productId: 'water_bottle', minOrderQuantity: 4 },
    ],
  },
  {
    id: 'supermart-dist',
    name: 'SuperMart Distributors',
    tagline: 'Full-catalog national distributor for all 12 store products',
    categories: ['dairy', 'bakery', 'pantry', 'snacks', 'beverages'],
    deliveryInfo: 'National Distributor Fleet · Instant Warehouse Unload',
    estimatedDeliverySeconds: 0,
    items: PRODUCT_CATALOG.map((p) => ({
      productId: p.id,
      minOrderQuantity: p.boxCapacity >= 12 ? 3 : 2,
    })),
  },
];

/**
 * Manages fictional wholesale suppliers referencing the single authoritative ProductCatalog.
 * Wholesale prices derive dynamically from ProductDefinition.purchaseCost with zero duplicate product definitions.
 */
export class SupplierManager {
  private logisticsLevel = 0;
  private wholesaleDiscountRate = 0;

  public setLogisticsUpgrade(level: number, discountRate: number): void {
    this.logisticsLevel = Math.max(0, Math.min(3, Math.floor(level)));
    this.wholesaleDiscountRate = Math.max(0, Math.min(0.25, discountRate));
  }

  public getLogisticsLevel(): number {
    return this.logisticsLevel;
  }

  public getWholesaleDiscountRate(): number {
    return this.wholesaleDiscountRate;
  }

  public getSuppliers(): Supplier[] {
    return SUPPLIER_BLUEPRINTS.map((bp) => this.materializeSupplier(bp));
  }

  public getSupplierById(supplierId: string): Supplier | undefined {
    const bp = SUPPLIER_BLUEPRINTS.find((s) => s.id === supplierId);
    return bp ? this.materializeSupplier(bp) : undefined;
  }

  public getDefaultSupplierId(): string {
    return SUPPLIER_BLUEPRINTS[0].id;
  }

  public getOffering(supplierId: string, productId: string): SupplierProductOffering | undefined {
    const supplier = this.getSupplierById(supplierId);
    if (!supplier) return undefined;
    return supplier.offerings.find((o) => o.productId === productId);
  }

  private materializeSupplier(bp: SupplierBlueprint): Supplier {
    const offerings: SupplierProductOffering[] = [];
    const discountMult = 1 - this.wholesaleDiscountRate;
    for (const item of bp.items) {
      const product = getProductById(item.productId);
      if (!product) continue;
      const discounted = Math.max(0.25, Math.round(product.purchaseCost * discountMult * 100) / 100);
      offerings.push({
        productId: product.id,
        wholesalePrice: discounted,
        minOrderQuantity: item.minOrderQuantity,
      });
    }

    const baseDispatchSec = bp.estimatedDeliverySeconds > 0 ? bp.estimatedDeliverySeconds : 12;
    const reducedDispatchSec = Math.max(0, baseDispatchSec - this.logisticsLevel * 4);
    const deliveryInfo =
      this.logisticsLevel > 0
        ? `${bp.deliveryInfo.split('·')[0].trim()} · Priority Lv.${this.logisticsLevel} (-${Math.round(
            this.wholesaleDiscountRate * 100
          )}% Freight)`
        : bp.deliveryInfo;

    return {
      id: bp.id,
      name: bp.name,
      tagline: bp.tagline,
      categories: [...bp.categories],
      offerings,
      deliveryInfo,
      estimatedDeliverySeconds: reducedDispatchSec,
    };
  }
}
