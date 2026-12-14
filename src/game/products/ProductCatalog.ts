import type { ProductCategory, ProductDefinition } from '../types';

export interface CategoryMeta {
  id: ProductCategory;
  label: string;
  boxColor: string;
  badgeBg: string;
  badgeText: string;
}

export const PRODUCT_CATEGORIES: Record<ProductCategory, CategoryMeta> = {
  dairy: {
    id: 'dairy',
    label: 'Dairy',
    boxColor: '#0ea5e9',
    badgeBg: '#e0f2fe',
    badgeText: '#0369a1',
  },
  bakery: {
    id: 'bakery',
    label: 'Bakery',
    boxColor: '#d97706',
    badgeBg: '#fef3c7',
    badgeText: '#b45309',
  },
  pantry: {
    id: 'pantry',
    label: 'Pantry',
    boxColor: '#059669',
    badgeBg: '#d1fae5',
    badgeText: '#047857',
  },
  snacks: {
    id: 'snacks',
    label: 'Snacks',
    boxColor: '#ea580c',
    badgeBg: '#ffedd5',
    badgeText: '#c2410c',
  },
  beverages: {
    id: 'beverages',
    label: 'Beverages',
    boxColor: '#2563eb',
    badgeBg: '#dbeafe',
    badgeText: '#1d4ed8',
  },
};

export const PRODUCT_CATALOG: ProductDefinition[] = [
  {
    id: 'milk',
    name: 'Milk',
    category: 'dairy',
    purchaseCost: 1.8,
    sellingPrice: 3.2,
    initialWarehouseStock: 20,
    maxShelfCapacity: 8,
    boxCapacity: 10,
    primaryColor: '#f8fafc',
    secondaryColor: '#38bdf8',
    accentColor: '#0284c7',
    shape: 'milk_carton',
    dimensions: [0.11, 0.24, 0.11],
  },
  {
    id: 'bread',
    name: 'Bread',
    category: 'bakery',
    purchaseCost: 1.4,
    sellingPrice: 2.8,
    initialWarehouseStock: 16,
    maxShelfCapacity: 6,
    boxCapacity: 8,
    primaryColor: '#d97706',
    secondaryColor: '#fde68a',
    accentColor: '#92400e',
    shape: 'bread_loaf',
    dimensions: [0.22, 0.14, 0.13],
  },
  {
    id: 'eggs',
    name: 'Eggs',
    category: 'dairy',
    purchaseCost: 2.4,
    sellingPrice: 4.2,
    initialWarehouseStock: 16,
    maxShelfCapacity: 6,
    boxCapacity: 8,
    primaryColor: '#e7d7be',
    secondaryColor: '#facc15',
    accentColor: '#b45309',
    shape: 'egg_carton',
    dimensions: [0.24, 0.09, 0.13],
  },
  {
    id: 'rice',
    name: 'Rice',
    category: 'pantry',
    purchaseCost: 3.0,
    sellingPrice: 5.5,
    initialWarehouseStock: 16,
    maxShelfCapacity: 6,
    boxCapacity: 8,
    primaryColor: '#f5f0e1',
    secondaryColor: '#16a34a',
    accentColor: '#15803d',
    shape: 'rice_bag',
    dimensions: [0.19, 0.22, 0.12],
  },
  {
    id: 'chips',
    name: 'Chips',
    category: 'snacks',
    purchaseCost: 1.5,
    sellingPrice: 3.0,
    initialWarehouseStock: 20,
    maxShelfCapacity: 8,
    boxCapacity: 10,
    primaryColor: '#ef4444',
    secondaryColor: '#facc15',
    accentColor: '#b91c1c',
    shape: 'chips_bag',
    dimensions: [0.16, 0.24, 0.08],
  },
  {
    id: 'chocolate',
    name: 'Chocolate',
    category: 'snacks',
    purchaseCost: 1.1,
    sellingPrice: 2.4,
    initialWarehouseStock: 24,
    maxShelfCapacity: 10,
    boxCapacity: 12,
    primaryColor: '#7c2d12',
    secondaryColor: '#fbbf24',
    accentColor: '#a855f7',
    shape: 'chocolate_bar',
    dimensions: [0.14, 0.19, 0.05],
  },
  {
    id: 'juice',
    name: 'Juice',
    category: 'beverages',
    purchaseCost: 1.6,
    sellingPrice: 3.0,
    initialWarehouseStock: 20,
    maxShelfCapacity: 8,
    boxCapacity: 10,
    primaryColor: '#fb923c',
    secondaryColor: '#fef08a',
    accentColor: '#16a34a',
    shape: 'juice_carton',
    dimensions: [0.11, 0.25, 0.11],
  },
  {
    id: 'water_bottle',
    name: 'Water Bottle',
    category: 'beverages',
    purchaseCost: 0.6,
    sellingPrice: 1.5,
    initialWarehouseStock: 24,
    maxShelfCapacity: 10,
    boxCapacity: 12,
    primaryColor: '#bae6fd',
    secondaryColor: '#2563eb',
    accentColor: '#0284c7',
    shape: 'water_bottle',
    dimensions: [0.09, 0.25, 0.09],
  },
  {
    id: 'cereal',
    name: 'Cereal',
    category: 'pantry',
    purchaseCost: 2.5,
    sellingPrice: 4.5,
    initialWarehouseStock: 16,
    maxShelfCapacity: 6,
    boxCapacity: 8,
    primaryColor: '#f59e0b',
    secondaryColor: '#fef3c7',
    accentColor: '#dc2626',
    shape: 'cereal_box',
    dimensions: [0.19, 0.28, 0.08],
  },
  {
    id: 'canned_food',
    name: 'Canned Food',
    category: 'pantry',
    purchaseCost: 1.0,
    sellingPrice: 2.2,
    initialWarehouseStock: 24,
    maxShelfCapacity: 10,
    boxCapacity: 12,
    primaryColor: '#dc2626',
    secondaryColor: '#fef9c3',
    accentColor: '#cbd5e1',
    shape: 'canned_food',
    dimensions: [0.1, 0.14, 0.1],
  },
  {
    id: 'biscuits',
    name: 'Biscuits',
    category: 'snacks',
    purchaseCost: 1.2,
    sellingPrice: 2.5,
    initialWarehouseStock: 20,
    maxShelfCapacity: 8,
    boxCapacity: 10,
    primaryColor: '#eab308',
    secondaryColor: '#fef9c3',
    accentColor: '#0ea5e9',
    shape: 'biscuits_pack',
    dimensions: [0.18, 0.14, 0.09],
  },
  {
    id: 'cooking_oil',
    name: 'Cooking Oil',
    category: 'pantry',
    purchaseCost: 3.2,
    sellingPrice: 5.8,
    initialWarehouseStock: 16,
    maxShelfCapacity: 6,
    boxCapacity: 8,
    primaryColor: '#facc15',
    secondaryColor: '#15803d',
    accentColor: '#ca8a04',
    shape: 'cooking_oil',
    dimensions: [0.11, 0.28, 0.11],
  },
];

const PRODUCT_MAP = new Map<string, ProductDefinition>(
  PRODUCT_CATALOG.map((p) => [p.id, p])
);

const DEFAULT_SELLING_PRICES = new Map<string, number>(
  PRODUCT_CATALOG.map((p) => [p.id, p.sellingPrice])
);

export function getProductById(id: string): ProductDefinition | undefined {
  return PRODUCT_MAP.get(id);
}

export function getDefaultSellingPrice(id: string): number {
  return DEFAULT_SELLING_PRICES.get(id) ?? 0;
}

/**
 * Updates the single authoritative sellingPrice in ProductCatalog without touching purchaseCost.
 */
export function setAuthoritativeSellingPrice(productId: string, newPrice: number): boolean {
  const product = PRODUCT_MAP.get(productId);
  if (!product) return false;
  if (typeof newPrice !== 'number' || !Number.isFinite(newPrice) || newPrice <= 0) {
    return false;
  }
  product.sellingPrice = Math.round(newPrice * 100) / 100;
  return true;
}

export function formatCategoryList(categories: ProductCategory[]): string {
  return categories.map((c) => PRODUCT_CATEGORIES[c].label).join(' & ');
}
