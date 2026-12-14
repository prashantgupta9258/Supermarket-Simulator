import type * as THREE from 'three';

export type GameScreen = 'loading' | 'menu' | 'playing' | 'paused' | 'exited' | 'error';

export type ControlMode = 'auto' | 'pc' | 'mobile';

export type DifficultyLevel = 'relaxed' | 'normal' | 'busy';

export type TargetFps = 60 | 120 | 150 | 240;

export type PerformanceMode = 'ultra_fps' | 'balanced' | 'high_quality';

export interface GameSettings {
  mouseSensitivity: number; // 0.3 to 2.5
  touchSensitivity: number; // 0.3 to 2.5
  fov: number; // 60 to 95
  masterVolume: number; // 0 to 1
  sfxEnabled: boolean;
  invertY: boolean;
  controlMode: ControlMode;
  showControlsHint: boolean;
  maxCustomers: number; // 2 to 12
  customerDifficulty: DifficultyLevel;
  targetFps: TargetFps;
  performanceMode: PerformanceMode;
}

export const DEFAULT_SETTINGS: GameSettings = {
  mouseSensitivity: 1.0,
  touchSensitivity: 1.0,
  fov: 72,
  masterVolume: 0.7,
  sfxEnabled: true,
  invertY: false,
  controlMode: 'auto',
  showControlsHint: true,
  maxCustomers: 8,
  customerDifficulty: 'normal',
  targetFps: 150,
  performanceMode: 'ultra_fps',
};

// --- Part 2: Product, Warehouse, Shelf & Inventory Types ---

export type ProductCategory = 'dairy' | 'bakery' | 'pantry' | 'snacks' | 'beverages';

export type ProductVisualShape =
  | 'milk_carton'
  | 'bread_loaf'
  | 'egg_carton'
  | 'rice_bag'
  | 'chips_bag'
  | 'chocolate_bar'
  | 'juice_carton'
  | 'water_bottle'
  | 'cereal_box'
  | 'canned_food'
  | 'biscuits_pack'
  | 'cooking_oil';

export interface ProductDefinition {
  id: string;
  name: string;
  category: ProductCategory;
  purchaseCost: number;
  sellingPrice: number;
  initialWarehouseStock: number;
  maxShelfCapacity: number;
  boxCapacity: number;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  shape: ProductVisualShape;
  /** Physical 3D bounding size [width, height, depth] in meters */
  dimensions: [number, number, number];
}

export interface CarriedBoxState {
  productId: string;
  quantity: number;
  maxQuantity: number;
  sourceSlotId: string | null;
}

export interface WarehouseBoxSlotConfig {
  id: string;
  initialProductId: string;
  initialQuantity: number;
  maxCapacity: number;
  position: [number, number, number];
  rotationY: number;
  rackLabel: string;
}

export interface WarehouseBoxSlotState {
  id: string;
  productId: string | null;
  quantity: number;
  maxCapacity: number;
}

export interface ShelfSlotConfig {
  id: string;
  shelfGroupId: string;
  label: string;
  allowedCategories: ProductCategory[];
  /** Center of the shelf surface where product bottoms sit */
  surfacePosition: [number, number, number];
  /** Outward facing unit direction [nx, ny, nz] */
  facingNormal: [number, number, number];
  /** Usable horizontal span along the shelf (meters) */
  width: number;
  /** Usable depth from spine to shelf lip (meters) */
  depth: number;
  /** Vertical clearance to shelf above (meters) */
  clearanceHeight: number;
  /** Default cap if product doesn't specify smaller */
  maxCapacity: number;
}

export interface ShelfSlotState {
  slotId: string;
  productId: string | null;
  quantity: number;
  maxCapacity: number;
}

export interface ProductStockSummary {
  productId: string;
  warehouseQuantity: number;
  shelfQuantity: number;
  carriedQuantity: number;
  totalQuantity: number;
}

export interface InventorySaveData {
  version: 1;
  savedAt: number;
  warehouseBoxes: WarehouseBoxSlotState[];
  shelfSlots: ShelfSlotState[];
  carriedBox: CarriedBoxState | null;
}

// --- Core Interaction & Game State ---

export interface InteractableInfo {
  id: string;
  name: string;
  actionLabel: string;
  detailText?: string;
  distance: number;
}

export interface InteractableDefinition {
  id: string;
  name: string;
  getName?: () => string;
  getActionLabel: () => string;
  getDetailText?: () => string | undefined;
  maxDistance: number;
  object: THREE.Object3D;
  highlightMeshes: THREE.Mesh[];
  onInteract: () => InteractionResult;
}

export interface InteractionResult {
  message: string;
  sound?:
    | 'door'
    | 'checkout'
    | 'sign'
    | 'ui'
    | 'pickup'
    | 'place'
    | 'stock'
    | 'error'
    | 'scan'
    | 'cash'
    | 'card';
}

export interface ColliderBox {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  enabled: boolean;
}

// --- Part 3: AI Customer Types ---

export type CustomerState =
  | 'ENTERING'
  | 'WALKING_TO_AISLE'
  | 'SEARCHING_FOR_PRODUCT'
  | 'PICKING_PRODUCT'
  | 'WALKING_TO_NEXT_PRODUCT'
  | 'GOING_TO_CHECKOUT'
  | 'WAITING_IN_QUEUE'
  | 'LEAVING'
  | 'EXITED';

export type CustomerHairStyle = 'short' | 'bob' | 'ponytail' | 'curly' | 'cap';

export interface CustomerAppearance {
  name: string;
  heightScale: number;
  buildScale: number;
  skinColor: string;
  shirtColor: string;
  pantsColor: string;
  shoeColor: string;
  hairColor: string;
  hairStyle: CustomerHairStyle;
  faceVariant: number;
  usesTrolley: boolean;
}

export interface ShoppingListItem {
  productId: string;
  requestedQty: number;
  collectedQty: number;
  unavailable: boolean;
}

export interface CustomerBasketItem {
  productId: string;
  quantity: number;
}

export interface CustomerStatsSnapshot {
  activeCount: number;
  waitingCount: number;
  servedCount: number;
}

// --- Part 4: Checkout, Billing, Payment & Economy Types ---

export type CheckoutState =
  | 'IDLE'
  | 'CUSTOMER_READY'
  | 'SCANNING'
  | 'PAYMENT_PENDING'
  | 'PAYMENT_COMPLETE';

export type PaymentMethod = 'cash' | 'card';

export type PaymentStatus = 'idle' | 'processing' | 'completed';

export interface ScannableBeltItem {
  unitId: string;
  productId: string;
  productName: string;
  unitPrice: number;
  scanned: boolean;
}

export interface BillingLineItem {
  productId: string;
  productName: string;
  quantity: number;
  scannedQuantity: number;
  unitPrice: number;
  lineTotal: number;
  scannedTotal: number;
}

export interface CheckoutBillSnapshot {
  transactionId: string;
  customerId: string;
  customerName: string;
  beltItems: ScannableBeltItem[];
  lineItems: BillingLineItem[];
  scannedCount: number;
  remainingCount: number;
  totalCount: number;
  scannedSubtotal: number;
  subtotal: number;
  discount: number;
  finalAmount: number;
  allScanned: boolean;
}

export interface PaymentSnapshot {
  status: PaymentStatus;
  method: PaymentMethod | null;
  amount: number;
  progress: number; // 0..1 animation progress
  stageLabel: string;
}

export interface CheckoutSnapshot {
  state: CheckoutState;
  isModalOpen: boolean;
  waitingCustomerName: string | null;
  waitingItemCount: number;
  bill: CheckoutBillSnapshot | null;
  payment: PaymentSnapshot;
  lastScannedItem: { unitId: string; productName: string; unitPrice: number } | null;
  completedTransactionId: string | null;
}

export interface TransactionLineRecord {
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  lineTotal: number;
}

export interface TransactionRecord {
  id: string;
  day: number;
  timestamp: number;
  formattedTime: string;
  customerName: string;
  paymentMethod: PaymentMethod;
  items: TransactionLineRecord[];
  itemCount: number;
  subtotal: number;
  discount: number;
  finalAmount: number;
  totalCost: number; // Ready for Part 5 profit analytics
}

export interface DailyReportSnapshot {
  day: number;
  startingBalance: number;
  dailyRevenue: number;
  dailyCogs: number;
  dailyGrossProfit: number;
  dailyExpenses: number;
  dailyNetProfit: number;
  totalTransactions: number; // Day-scoped count
  customersServed: number; // Day-scoped count
  productsSold: number; // Day-scoped count
  allTimeTransactions: number;
  allTimeCustomersServed: number;
  allTimeProductsSold: number;
  allTimeRevenue: number;
  currentBalance: number;
  transactions: TransactionRecord[]; // Day-scoped transactions
  allTransactions: TransactionRecord[]; // Complete preserved history
}

export interface EconomySaveData {
  version: 1;
  savedAt: number;
  day: number;
  startingBalance: number;
  dayStartingBalances?: Record<number, number>;
  currentMoney: number;
  dailyRevenue: number;
  customersServed: number;
  totalProductsSold: number;
  allTimeTransactionCount?: number;
  allTimeRevenue?: number;
  allTimeCogs?: number;
  nextTransactionSeq: number;
  transactions: TransactionRecord[];
}

// --- Part 5: Suppliers, Purchasing, Deliveries, Pricing, Expenses & Analytics ---

export interface SupplierProductOffering {
  productId: string;
  wholesalePrice: number;
  minOrderQuantity: number;
}

export interface Supplier {
  id: string;
  name: string;
  tagline: string;
  categories: ProductCategory[];
  offerings: SupplierProductOffering[];
  deliveryInfo: string;
  estimatedDeliverySeconds: number; // 0 = immediate now; ready for future delayed trucks
}

export interface PurchaseCartItem {
  productId: string;
  productName: string;
  wholesalePrice: number;
  minOrderQuantity: number;
  quantity: number;
  subtotal: number;
}

export interface WarehouseDeliveryAllocation {
  slotId: string;
  productId: string;
  addedQuantity: number;
  resultingQuantity: number;
  maxCapacity: number;
  isNewBox: boolean;
}

export interface WarehouseDeliveryPlan {
  canFit: boolean;
  reason?: string;
  allocations: WarehouseDeliveryAllocation[];
  boxesUsed: number;
  totalUnits: number;
}

export interface WarehouseCapacityOverview {
  totalSlots: number;
  usedSlots: number;
  freeSlots: number;
  totalPartialUnits: number;
  perProductReceivable: Record<string, number>;
}

export interface PurchaseCartSnapshot {
  supplierId: string;
  supplierName: string;
  items: PurchaseCartItem[];
  totalUnits: number;
  totalCost: number;
  availableMoney: number;
  hasSufficientFunds: boolean;
  minOrderViolations: string[];
  warehousePlan: WarehouseDeliveryPlan;
  canConfirm: boolean;
  blockReason: string | null;
}

export interface PurchaseOrderItemRecord {
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export type DeliveryStatus = 'delivered' | 'in_transit' | 'cancelled';

export interface PurchaseOrderRecord {
  id: string;
  supplierId: string;
  supplierName: string;
  day: number;
  timestamp: number;
  formattedTime: string;
  items: PurchaseOrderItemRecord[];
  totalUnits: number;
  totalCost: number;
  status: 'completed';
  deliveryId: string;
}

export interface DeliveryRecord {
  id: string;
  orderId: string;
  supplierId: string;
  supplierName: string;
  day: number;
  timestamp: number;
  formattedTime: string;
  items: PurchaseOrderItemRecord[];
  receivedQuantity: number;
  totalCost: number;
  boxesPlaced: number;
  status: DeliveryStatus;
}

export interface ProductPricingEntry {
  productId: string;
  productName: string;
  category: ProductCategory;
  purchaseCost: number;
  defaultSellingPrice: number;
  currentSellingPrice: number;
  unitMargin: number;
  marginPercent: number;
}

export type ExpenseCategory =
  | 'electricity'
  | 'rent'
  | 'staff_wages'
  | 'maintenance'
  | 'store_upgrades'
  | 'marketing'
  | 'store_expansion'
  | 'other';

export interface ExpenseRecord {
  id: string;
  name: string;
  category: ExpenseCategory;
  amount: number;
  day: number;
  timestamp: number;
  formattedTime: string;
  status: 'paid';
}

export interface FinancialMetricsPeriod {
  salesRevenue: number;
  costOfGoodsSold: number;
  grossProfit: number;
  operatingExpenses: number;
  netProfit: number;
  totalPurchases: number;
  transactionCount: number;
  customersServed: number;
  productsSold: number;
  purchaseOrderCount: number;
  expenseCount: number;
}

export interface BusinessAnalyticsSnapshot {
  currentDay: number;
  currentBalance: number;
  availableDays: number[];
  todayMetrics: FinancialMetricsPeriod;
  allTimeMetrics: FinancialMetricsPeriod;
  byDayMetrics: Record<number, FinancialMetricsPeriod>;
  salesHistory: TransactionRecord[];
  purchaseHistory: PurchaseOrderRecord[];
  deliveryHistory: DeliveryRecord[];
  expenseHistory: ExpenseRecord[];
}

export interface BusinessStateSnapshot {
  suppliers: Supplier[];
  activeSupplierId: string;
  cart: PurchaseCartSnapshot;
  totalCartUnitsAllSuppliers: number;
  warehouseCapacity: WarehouseCapacityOverview;
  latestDelivery: DeliveryRecord | null;
  pricingEntries: ProductPricingEntry[];
  expenses: ExpenseRecord[];
  analytics: BusinessAnalyticsSnapshot;
}

// --- Part 6: Employees, Automation, Schedules, Cleanliness & Payroll ---

export type EmployeeRole =
  | 'CASHIER'
  | 'SHELF_STOCKER'
  | 'WAREHOUSE_WORKER'
  | 'CLEANER'
  | 'STORE_MANAGER';

export type EmployeeShift = 'morning' | 'evening' | 'full_day';

export type EmployeeAIState =
  | 'IDLE'
  | 'MOVING_TO_TASK'
  | 'WORKING'
  | 'COLLECTING_STOCK'
  | 'RESTOCKING'
  | 'SCANNING'
  | 'CLEANING'
  | 'RETURNING'
  | 'BREAK'
  | 'OFF_DUTY';

export type EmployeeTaskType =
  | 'AUTO'
  | 'CHECKOUT'
  | 'RESTOCK_SHELVES'
  | 'ORGANIZE_WAREHOUSE'
  | 'CLEAN_STORE'
  | 'SUPERVISE_STORE';

export type CheckoutMode = 'auto' | 'manual';

export interface EmployeeAppearance {
  heightScale: number;
  buildScale: number;
  skinColor: string;
  hairColor: string;
  hairStyle: CustomerHairStyle;
  faceVariant: number;
}

export interface EmployeeRecord {
  id: string;
  name: string;
  role: EmployeeRole;
  appearance: EmployeeAppearance;
  salaryPerDay: number;
  skillLevel: number; // 1 to 5
  productivity: number; // Multiplier ~0.85 to 1.75
  experience: number; // Accumulated task XP
  shift: EmployeeShift;
  assignedTask: EmployeeTaskType;
  state: EmployeeAIState;
  statusText: string;
  hiredDay: number;
  position: { x: number; z: number };
  carryingProductId: string | null;
  carryingQuantity: number;
  tasksCompleted: number;
}

export interface EmployeeCandidate {
  candidateId: string;
  name: string;
  role: EmployeeRole;
  appearance: EmployeeAppearance;
  salaryPerDay: number;
  skillLevel: number;
  productivity: number;
  hiringCost: number;
  bio: string;
}

export interface UnpaidWageRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  day: number;
  amount: number;
  formattedTime: string;
}

export interface PayrollDayRecord {
  day: number;
  formattedTime: string;
  employeesPaid: number;
  totalPaid: number;
  unpaidCount: number;
  unpaidAmount: number;
}

export interface ManagerRecommendation {
  id: string;
  severity: 'high' | 'medium' | 'info';
  title: string;
  detail: string;
  suggestedEmployeeId?: string;
  suggestedTask?: EmployeeTaskType;
}

export interface CleanlinessSnapshot {
  score: number; // 0 to 100
  litterCount: number;
  totalCleaned: number;
}

export interface EmployeesStateSnapshot {
  employees: EmployeeRecord[];
  candidates: EmployeeCandidate[];
  maxEmployees: number;
  totalEmployees: number;
  activeWorkingCount: number;
  onBreakCount: number;
  offDutyCount: number;
  activeTaskCount: number;
  dailyPayroll: number;
  checkoutMode: CheckoutMode;
  unpaidWagesTotal: number;
  unpaidWageRecords: UnpaidWageRecord[];
  payrollHistory: PayrollDayRecord[];
  cleanliness: CleanlinessSnapshot;
  managerRecommendations: ManagerRecommendation[];
  hasManager: boolean;
  latestPayrollWarning: string | null;
}

// --- Part 7: Store Progression, Reputation, Upgrades & Achievements ---

export interface StoreLevelDefinition {
  level: number;
  title: string;
  requiredRevenue: number;
  requiredTransactions: number;
  requiredReputation: number;
  rewards: string[];
}

export type ReputationTrend = 'rising' | 'steady' | 'falling';

export type ReputationEventSource =
  | 'transaction'
  | 'queue_wait'
  | 'shelf_stock'
  | 'cleanliness'
  | 'employee_service';

export interface ReputationEvent {
  id: string;
  day: number;
  formattedTime: string;
  delta: number;
  reason: string;
  source: ReputationEventSource;
}

export interface ReputationSnapshot {
  score: number; // 0 to 100
  trend: ReputationTrend;
  positiveFactors: string[];
  negativeFactors: string[];
  recentChanges: ReputationEvent[];
}

export type UpgradeCategory =
  | 'business'
  | 'inventory'
  | 'customer_experience'
  | 'appearance';

export type UpgradeId =
  | 'checkout_efficiency'
  | 'supplier_logistics'
  | 'employee_productivity'
  | 'customer_service'
  | 'warehouse_capacity'
  | 'shelf_capacity'
  | 'inventory_management'
  | 'cleanliness_efficiency'
  | 'waiting_time_reduction'
  | 'customer_satisfaction'
  | 'decor_lighting'
  | 'decor_floor'
  | 'decor_walls'
  | 'decor_extras';

export interface UpgradeDefinition {
  id: UpgradeId;
  category: UpgradeCategory;
  name: string;
  description: string;
  effectSummary: string;
  baseCost: number;
  costMultiplier: number;
  requiredStoreLevel: number;
  maxLevel: number;
}

export interface UpgradeItemSnapshot extends UpgradeDefinition {
  currentLevel: number;
  nextCost: number | null;
  isMaxed: boolean;
  isLocked: boolean;
  canAfford: boolean;
  activeEffectLabel: string;
}

export interface UpgradePurchaseRecord {
  id: string;
  upgradeId: UpgradeId;
  upgradeName: string;
  category: UpgradeCategory;
  newLevel: number;
  cost: number;
  day: number;
  timestamp: number;
  formattedTime: string;
}

export interface UpgradeEffectModifiers {
  checkoutSpeedMultiplier: number; // >= 1.0 (faster payment & cashier scan)
  supplierDiscountRate: number; // 0.0 to 0.12
  supplierLogisticsLevel: number; // 0..3
  employeeProductivityMultiplier: number; // >= 1.0
  extraCustomerCap: number; // 0..3
  customerSpawnRateMultiplier: number; // >= 1.0
  extraWarehouseBoxUnits: number; // 0..9
  extraShelfSlotUnits: number; // 0..6
  restockThresholdRatio: number; // 0.80 up to 0.95
  extraMaxEmployees: number; // 0..6
  litterIntervalMultiplier: number; // >= 1.0
  cleanerSpeedMultiplier: number; // >= 1.0
  litterPenaltyReduction: number; // 0..3
  queueWaitGraceBonusSeconds: number; // 0..36
  customerSpeedMultiplier: number; // >= 1.0
  extraBasketItemChance: number; // 0..0.45
  positiveRepMultiplier: number; // >= 1.0
  negativeRepMultiplier: number; // <= 1.0
  decorLightingLevel: number; // 0..3
  decorFloorLevel: number; // 0..3
  decorWallsLevel: number; // 0..3
  decorExtrasLevel: number; // 0..3
}

export type AchievementId =
  | 'first_sale'
  | 'first_employee'
  | 'first_supplier_order'
  | 'first_profitable_day'
  | 'first_upgrade'
  | 'fully_stocked_shelves'
  | 'reputation_75'
  | 'transactions_25'
  | 'transactions_100'
  | 'store_level_3';

export interface AchievementRecord {
  id: AchievementId;
  title: string;
  description: string;
  currentProgress: number;
  targetProgress: number;
  unitLabel: string;
  unlocked: boolean;
  unlockedDay: number | null;
  unlockedAt: number | null;
}

export interface ProgressionNotification {
  id: string;
  kind: 'level_up' | 'achievement';
  title: string;
  subtitle: string;
  rewards?: string[];
}

export interface ProgressionStateSnapshot {
  storeLevel: number;
  storeTitle: string;
  maxStoreLevel: number;
  unlockedLevels: number[];
  nextLevel: StoreLevelDefinition | null;
  lifetimeRevenue: number;
  lifetimeTransactions: number;
  revenueProgressPct: number;
  transactionsProgressPct: number;
  reputationProgressPct: number;
  overallLevelProgressPct: number;
  reputation: ReputationSnapshot;
  upgrades: UpgradeItemSnapshot[];
  upgradeHistory: UpgradePurchaseRecord[];
  totalUpgradeSpend: number;
  totalUpgradesPurchased: number;
  achievements: AchievementRecord[];
  unlockedAchievementCount: number;
  activeNotification: ProgressionNotification | null;
}

// --- Part 8: Permanent Lifetime Statistics, Marketing, Customer Loyalty & Store Expansion ---

export interface LifetimeStatsSnapshot {
  lifetimeTransactions: number;
  lifetimeRevenue: number;
  lifetimeCogs: number;
  lifetimeCustomersServed: number;
  lifetimeProductsSold: number;
  lifetimeSupplierOrders: number;
  lifetimeSupplierSpend: number;
  lifetimeExpenses: number;
  lifetimeUpgradeSpending: number;
  lifetimeMarketingSpending: number;
  lifetimeExpansionSpending: number;
  lifetimeLoyaltyDiscounts: number;
  migratedFromLegacy: boolean;
}

export type MarketingCampaignId =
  | 'local_newspaper'
  | 'social_media'
  | 'discount_weekend'
  | 'grand_opening'
  | 'loyalty_rewards';

export type MarketingCampaignStatus = 'available' | 'active' | 'locked';

export interface MarketingCampaignDefinition {
  id: MarketingCampaignId;
  name: string;
  description: string;
  effectSummary: string;
  cost: number;
  durationGameMinutes: number;
  requiredStoreLevel: number;
  arrivalRateBonus: number; // e.g., 0.22 = +22%
  extraCustomerCap: number;
  extraBasketChanceBonus: number;
  satisfactionRepBonus: number; // e.g., 0.15 = +15% positive rep
  returningCustomerChanceBonus: number;
  promoDiscountRate: number; // Real checkout discount rate (0..0.05) recorded on receipt
}

export interface ActiveMarketingCampaign {
  instanceId: string;
  campaignId: MarketingCampaignId;
  campaignName: string;
  cost: number;
  startedDay: number;
  startedTime: string;
  durationGameMinutes: number;
  elapsedGameMinutes: number;
  remainingGameMinutes: number;
  progressPct: number;
  customersArrivedDuring: number;
  transactionsDuring: number;
}

export interface CompletedMarketingCampaign {
  instanceId: string;
  campaignId: MarketingCampaignId;
  campaignName: string;
  cost: number;
  startedDay: number;
  completedDay: number;
  completedTime: string;
  durationGameMinutes: number;
  customersArrivedDuring: number;
  transactionsDuring: number;
}

export interface MarketingEffectModifiers {
  arrivalRateMultiplier: number;
  extraCustomerCap: number;
  extraBasketChanceBonus: number;
  positiveRepMultiplierBonus: number;
  returningCustomerChanceBonus: number;
  promoDiscountRate: number;
  activeCampaignCount: number;
}

export interface MarketingStateSnapshot {
  campaigns: Array<
    MarketingCampaignDefinition & {
      status: MarketingCampaignStatus;
      canAfford: boolean;
      activeInstance: ActiveMarketingCampaign | null;
      timesRun: number;
    }
  >;
  activeCampaigns: ActiveMarketingCampaign[];
  completedCampaigns: CompletedMarketingCampaign[];
  totalMarketingSpend: number;
}

export type LoyaltyTier = 'Regular' | 'Silver' | 'Gold' | 'VIP';

export interface LoyaltyCustomerRecord {
  customerId: string;
  name: string;
  appearance: CustomerAppearance;
  previousVisits: number;
  totalSpent: number;
  lastVisitDay: number;
  loyaltyLevel: number; // 1=Regular, 2=Silver, 3=Gold, 4=VIP
  tierLabel: LoyaltyTier;
  rewardsClaimed: number;
}

export interface LoyaltyStateSnapshot {
  totalReturningCustomers: number;
  vipCount: number;
  goldCount: number;
  silverCount: number;
  totalLoyaltyVisits: number;
  totalLoyaltySpend: number;
  customers: LoyaltyCustomerRecord[];
}

export type ExpansionZoneId =
  | 'warehouse_annex'
  | 'express_shelf_island'
  | 'customer_waiting_lounge'
  | 'store_decor_gallery'
  | 'checkout_lane_2';

export interface ExpansionZoneDefinition {
  id: ExpansionZoneId;
  name: string;
  zoneLabel: string;
  description: string;
  effectSummary: string;
  cost: number;
  requiredStoreLevel: number;
  isLockedFuture: boolean;
  futureNote?: string;
}

export interface ExpansionZoneSnapshot extends ExpansionZoneDefinition {
  purchased: boolean;
  isLevelLocked: boolean;
  canAfford: boolean;
  purchasedDay: number | null;
  purchasedTime: string | null;
}

export interface ExpansionPurchaseRecord {
  id: string;
  zoneId: ExpansionZoneId;
  zoneName: string;
  cost: number;
  day: number;
  formattedTime: string;
  timestamp: number;
}

export interface ExpansionEffectModifiers {
  extraQueueGraceSeconds: number;
  extraCustomerCap: number;
  positiveRepMultiplierBonus: number;
  unlockedWarehouseAnnex: boolean;
  unlockedShelfIsland: boolean;
  unlockedWaitingLounge: boolean;
  unlockedDecorGallery: boolean;
}

export interface ExpansionStateSnapshot {
  zones: ExpansionZoneSnapshot[];
  unlockedCount: number;
  availablePurchasableCount: number;
  totalExpansionSpend: number;
  history: ExpansionPurchaseRecord[];
}

export interface GameStateSnapshot {
  screen: GameScreen;
  loadingProgress: number;
  loadingStage: string;
  errorMessage: string | null;
  day: number;
  money: number;
  dailyRevenue: number;
  storeOpen: boolean;
  timeMinutes: number; // Minutes since midnight (e.g., 480 = 08:00 AM)
  formattedTime: string;
  isSprinting: boolean;
  isPointerLocked: boolean;
  activeControlType: 'pc' | 'mobile';
  activeInteractable: InteractableInfo | null;
  feedbackToast: { id: number; message: string } | null;
  carriedBox: CarriedBoxState | null;
  stockSummaries: ProductStockSummary[];
  customerStats: CustomerStatsSnapshot;
  checkout: CheckoutSnapshot;
  dailyReport: DailyReportSnapshot;
  business: BusinessStateSnapshot;
  employees: EmployeesStateSnapshot;
  progression: ProgressionStateSnapshot;
  lifetimeStats: LifetimeStatsSnapshot;
  marketing: MarketingStateSnapshot;
  loyalty: LoyaltyStateSnapshot;
  expansions: ExpansionStateSnapshot;
}
