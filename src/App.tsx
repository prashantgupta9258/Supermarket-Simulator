import { useCallback, useEffect, useRef, useState } from 'react';
import { GameEngine } from './game/GameEngine';
import {
  DEFAULT_SETTINGS,
  type FinancialMetricsPeriod,
  type GameSettings,
  type GameStateSnapshot,
} from './game/types';
import { MainMenu } from './components/MainMenu';
import { PauseMenu } from './components/PauseMenu';
import { SettingsModal } from './components/SettingsModal';
import { InventoryModal } from './components/InventoryModal';
import { CheckoutModal } from './components/CheckoutModal';
import { DailyReportModal } from './components/DailyReportModal';
import { SupplierModal } from './components/SupplierModal';
import { PurchaseCartModal } from './components/PurchaseCartModal';
import { DeliveryNotification } from './components/DeliveryNotification';
import { PricingManagementModal } from './components/PricingManagementModal';
import { ExpenseManagementModal } from './components/ExpenseManagementModal';
import { BusinessAnalyticsModal } from './components/BusinessAnalyticsModal';
import { EmployeeManagementModal } from './components/EmployeeManagementModal';
import { EmployeeHiringModal } from './components/EmployeeHiringModal';
import { EmployeeDetailsModal } from './components/EmployeeDetailsModal';
import { EmployeeTaskModal } from './components/EmployeeTaskModal';
import { UpgradeManagementModal } from './components/UpgradeManagementModal';
import { StoreProgressionModal } from './components/StoreProgressionModal';
import { MarketingModal } from './components/MarketingModal';
import { ExpansionModal } from './components/ExpansionModal';
import { AchievementNotification } from './components/AchievementNotification';
import { GameHUD } from './components/GameHUD';
import { MobileControls } from './components/MobileControls';
import { ErrorScreen, ExitScreen, LoadingScreen } from './components/LoadingAndErrorScreens';

const SETTINGS_STORAGE_KEY = 'supermarket_sim_settings_v1';

type ActiveGameplayModal =
  | 'none'
  | 'inventory'
  | 'report'
  | 'suppliers'
  | 'cart'
  | 'pricing'
  | 'expenses'
  | 'analytics'
  | 'employees'
  | 'employee_hiring'
  | 'employee_details'
  | 'employee_task'
  | 'upgrades'
  | 'progression'
  | 'marketing'
  | 'expansions';

function loadSavedSettings(): GameSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

const EMPTY_METRICS: FinancialMetricsPeriod = {
  salesRevenue: 0,
  costOfGoodsSold: 0,
  grossProfit: 0,
  operatingExpenses: 0,
  netProfit: 0,
  totalPurchases: 0,
  transactionCount: 0,
  customersServed: 0,
  productsSold: 0,
  purchaseOrderCount: 0,
  expenseCount: 0,
};

const INITIAL_SNAPSHOT: GameStateSnapshot = {
  screen: 'loading',
  loadingProgress: 0,
  loadingStage: 'Starting Supermarket Simulator...',
  errorMessage: null,
  day: 1,
  money: 1000,
  dailyRevenue: 0,
  storeOpen: false,
  timeMinutes: 8 * 60,
  formattedTime: '08:00 AM',
  isSprinting: false,
  isPointerLocked: false,
  activeControlType: 'pc',
  activeInteractable: null,
  feedbackToast: null,
  carriedBox: null,
  stockSummaries: [],
  customerStats: { activeCount: 0, waitingCount: 0, servedCount: 0 },
  checkout: {
    state: 'IDLE',
    isModalOpen: false,
    waitingCustomerName: null,
    waitingItemCount: 0,
    bill: null,
    payment: {
      status: 'idle',
      method: null,
      amount: 0,
      progress: 0,
      stageLabel: 'Select a payment method',
    },
    lastScannedItem: null,
    completedTransactionId: null,
  },
  dailyReport: {
    day: 1,
    startingBalance: 1000,
    dailyRevenue: 0,
    dailyCogs: 0,
    dailyGrossProfit: 0,
    dailyExpenses: 0,
    dailyNetProfit: 0,
    totalTransactions: 0,
    customersServed: 0,
    productsSold: 0,
    allTimeTransactions: 0,
    allTimeCustomersServed: 0,
    allTimeProductsSold: 0,
    allTimeRevenue: 0,
    currentBalance: 1000,
    transactions: [],
    allTransactions: [],
  },
  business: {
    suppliers: [],
    activeSupplierId: 'fresh-foods',
    cart: {
      supplierId: 'fresh-foods',
      supplierName: 'Fresh Foods Supplier',
      items: [],
      totalUnits: 0,
      totalCost: 0,
      availableMoney: 1000,
      hasSufficientFunds: true,
      minOrderViolations: [],
      warehousePlan: {
        canFit: false,
        reason: 'Your purchase cart is empty.',
        allocations: [],
        boxesUsed: 0,
        totalUnits: 0,
      },
      canConfirm: false,
      blockReason: 'Add products from a supplier to place an order.',
    },
    totalCartUnitsAllSuppliers: 0,
    warehouseCapacity: {
      totalSlots: 24,
      usedSlots: 0,
      freeSlots: 24,
      totalPartialUnits: 0,
      perProductReceivable: {},
    },
    latestDelivery: null,
    pricingEntries: [],
    expenses: [],
    analytics: {
      currentDay: 1,
      currentBalance: 1000,
      availableDays: [1],
      todayMetrics: EMPTY_METRICS,
      allTimeMetrics: EMPTY_METRICS,
      byDayMetrics: { 1: EMPTY_METRICS },
      salesHistory: [],
      purchaseHistory: [],
      deliveryHistory: [],
      expenseHistory: [],
    },
  },
  employees: {
    employees: [],
    candidates: [],
    maxEmployees: 10,
    totalEmployees: 0,
    activeWorkingCount: 0,
    onBreakCount: 0,
    offDutyCount: 0,
    activeTaskCount: 0,
    dailyPayroll: 0,
    checkoutMode: 'auto',
    unpaidWagesTotal: 0,
    unpaidWageRecords: [],
    payrollHistory: [],
    cleanliness: {
      score: 100,
      litterCount: 0,
      totalCleaned: 0,
    },
    managerRecommendations: [],
    hasManager: false,
    latestPayrollWarning: null,
  },
  progression: {
    storeLevel: 1,
    storeTitle: 'Corner Market',
    maxStoreLevel: 6,
    unlockedLevels: [1],
    nextLevel: null,
    lifetimeRevenue: 0,
    lifetimeTransactions: 0,
    revenueProgressPct: 0,
    transactionsProgressPct: 0,
    reputationProgressPct: 0,
    overallLevelProgressPct: 0,
    reputation: {
      score: 50,
      trend: 'steady',
      positiveFactors: [],
      negativeFactors: [],
      recentChanges: [],
    },
    upgrades: [],
    upgradeHistory: [],
    totalUpgradeSpend: 0,
    totalUpgradesPurchased: 0,
    achievements: [],
    unlockedAchievementCount: 0,
    activeNotification: null,
  },
  lifetimeStats: {
    lifetimeTransactions: 0,
    lifetimeRevenue: 0,
    lifetimeCogs: 0,
    lifetimeCustomersServed: 0,
    lifetimeProductsSold: 0,
    lifetimeSupplierOrders: 0,
    lifetimeSupplierSpend: 0,
    lifetimeExpenses: 0,
    lifetimeUpgradeSpending: 0,
    lifetimeMarketingSpending: 0,
    lifetimeExpansionSpending: 0,
    lifetimeLoyaltyDiscounts: 0,
    migratedFromLegacy: false,
  },
  marketing: {
    campaigns: [],
    activeCampaigns: [],
    completedCampaigns: [],
    totalMarketingSpend: 0,
  },
  loyalty: {
    totalReturningCustomers: 0,
    vipCount: 0,
    goldCount: 0,
    silverCount: 0,
    totalLoyaltyVisits: 0,
    totalLoyaltySpend: 0,
    customers: [],
  },
  expansions: {
    zones: [],
    unlockedCount: 0,
    availablePurchasableCount: 0,
    totalExpansionSpend: 0,
    history: [],
  },
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [settings, setSettings] = useState<GameSettings>(() => loadSavedSettings());
  const [gameState, setGameState] = useState<GameStateSnapshot>(INITIAL_SNAPSHOT);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [activeModal, setActiveModal] = useState<ActiveGameplayModal>('none');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(null);

  const toggleInventoryRef = useRef<() => void>(() => {});
  const toggleReportRef = useRef<() => void>(() => {});

  const syncEngineOverlay = useCallback((next: ActiveGameplayModal) => {
    const engine = engineRef.current;
    if (!engine) return;
    if (next === 'inventory') {
      engine.setInventoryOverlayOpen(true);
    } else if (next === 'report') {
      engine.setReportOverlayOpen(true);
    } else if (next === 'none') {
      engine.setInventoryOverlayOpen(false);
      engine.setReportOverlayOpen(false);
      engine.setBusinessOverlayOpen(false);
    } else {
      engine.setBusinessOverlayOpen(true);
    }
  }, []);

  const openModal = useCallback(
    (target: ActiveGameplayModal) => {
      engineRef.current?.playUiClick();
      setActiveModal(target);
      syncEngineOverlay(target);
    },
    [syncEngineOverlay]
  );

  const closeModal = useCallback(() => {
    engineRef.current?.playUiClick();
    setActiveModal('none');
    syncEngineOverlay('none');
  }, [syncEngineOverlay]);

  const handleToggleInventory = useCallback(() => {
    setActiveModal((prev) => {
      const next: ActiveGameplayModal = prev === 'inventory' ? 'none' : 'inventory';
      engineRef.current?.playUiClick();
      syncEngineOverlay(next);
      return next;
    });
  }, [syncEngineOverlay]);

  const handleToggleReport = useCallback(() => {
    setActiveModal((prev) => {
      const next: ActiveGameplayModal = prev === 'report' ? 'none' : 'report';
      engineRef.current?.playUiClick();
      syncEngineOverlay(next);
      return next;
    });
  }, [syncEngineOverlay]);

  useEffect(() => {
    toggleInventoryRef.current = handleToggleInventory;
  }, [handleToggleInventory]);

  useEffect(() => {
    toggleReportRef.current = handleToggleReport;
  }, [handleToggleReport]);

  // Initialize Three.js GameEngine once in an isolated ref container
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const initialSettings = loadSavedSettings();
    const engine = new GameEngine(
      mountEl,
      initialSettings,
      (snapshot) => {
        setGameState(snapshot);
      },
      () => toggleInventoryRef.current(),
      () => toggleReportRef.current()
    );
    engineRef.current = engine;
    engine.init();

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Ensure overlays close cleanly whenever leaving active gameplay
  useEffect(() => {
    if (gameState.screen !== 'playing' && activeModal !== 'none') {
      setActiveModal('none');
      syncEngineOverlay('none');
    }
  }, [gameState.screen, activeModal, syncEngineOverlay]);

  const handleSettingsChange = useCallback((next: GameSettings) => {
    setSettings(next);
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors in restricted frames
    }
    engineRef.current?.applySettings(next);
  }, []);

  const handleOpenSettings = useCallback(() => {
    engineRef.current?.playUiClick();
    setSettingsOpen(true);
  }, []);

  const handleCloseSettings = useCallback(() => {
    engineRef.current?.playUiClick();
    setSettingsOpen(false);
  }, []);

  // Keyboard shortcuts while Settings or Gameplay Modals are open
  useEffect(() => {
    if (!settingsOpen && activeModal === 'none') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (settingsOpen && e.code === 'Escape') {
        e.preventDefault();
        setSettingsOpen(false);
        return;
      }
      if (activeModal !== 'none') {
        if (e.code === 'Escape') {
          e.preventDefault();
          closeModal();
          return;
        }
        // Avoid triggering hotkeys while typing inside inputs
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

        if (activeModal === 'inventory' && e.code === 'KeyI') {
          e.preventDefault();
          closeModal();
        } else if (activeModal === 'report' && e.code === 'KeyR') {
          e.preventDefault();
          closeModal();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [settingsOpen, activeModal, closeModal]);

  const handleReload = useCallback(() => {
    window.location.reload();
  }, []);

  const checkoutModalOpen = gameState.screen === 'playing' && gameState.checkout.isModalOpen;
  const anyGameplayModalOpen = activeModal !== 'none' || checkoutModalOpen;

  return (
    <main className="relative h-full w-full overflow-hidden bg-[#182230]">
      {/* Isolated WebGL 3D Canvas Container */}
      <div
        ref={canvasMountRef}
        className="fixed inset-0 h-full w-full"
        aria-label="3D Supermarket Game Viewport"
      />

      {/* Loading & Error Overlays */}
      {gameState.screen === 'loading' && (
        <LoadingScreen progress={gameState.loadingProgress} stage={gameState.loadingStage} />
      )}

      {gameState.screen === 'error' && (
        <ErrorScreen
          message={gameState.errorMessage || 'WebGL failed to initialize.'}
          onRetry={handleReload}
        />
      )}

      {/* Main Menu */}
      {gameState.screen === 'menu' && !settingsOpen && (
        <MainMenu
          onPlay={() => engineRef.current?.startGame()}
          onOpenSettings={handleOpenSettings}
          onExit={() => engineRef.current?.exitGame()}
        />
      )}

      {/* Active First-Person Gameplay HUD + Mobile Controls */}
      {gameState.screen === 'playing' && (
        <>
          <GameHUD
            state={gameState}
            settings={settings}
            modalOpen={anyGameplayModalOpen}
            onPause={() => {
              if (activeModal !== 'none') closeModal();
              if (checkoutModalOpen) engineRef.current?.closeCheckoutModal();
              engineRef.current?.pauseGame();
            }}
            onToggleInventory={handleToggleInventory}
            onToggleReport={handleToggleReport}
            onOpenSuppliers={() => openModal('suppliers')}
            onOpenCart={() => openModal('cart')}
            onOpenPricing={() => openModal('pricing')}
            onOpenExpenses={() => openModal('expenses')}
            onOpenAnalytics={() => openModal('analytics')}
            onOpenEmployees={() => openModal('employees')}
            onOpenUpgrades={() => openModal('upgrades')}
            onOpenProgression={() => openModal('progression')}
            onOpenMarketing={() => openModal('marketing')}
            onOpenExpansions={() => openModal('expansions')}
            onInteract={() => engineRef.current?.triggerInteraction()}
            onLockPointer={() => engineRef.current?.requestPointerLock()}
          />

          {gameState.progression.activeNotification && (
            <AchievementNotification
              notification={gameState.progression.activeNotification}
              onDismiss={() => engineRef.current?.dismissProgressionNotification()}
            />
          )}

          {gameState.business.latestDelivery && !anyGameplayModalOpen && (
            <DeliveryNotification
              delivery={gameState.business.latestDelivery}
              onDismiss={() => engineRef.current?.dismissDeliveryNotification()}
            />
          )}

          {gameState.activeControlType === 'mobile' && !anyGameplayModalOpen && (
            <MobileControls
              activeInteractable={gameState.activeInteractable}
              onMoveChange={(x, y) => engineRef.current?.setMobileMove(x, y)}
              onLookDelta={(dx, dy) => engineRef.current?.applyMobileLookDelta(dx, dy)}
              onSprintChange={(s) => engineRef.current?.setMobileSprint(s)}
              onInteract={() => engineRef.current?.triggerInteraction()}
              onToggleInventory={handleToggleInventory}
            />
          )}
        </>
      )}

      {/* Interactive Checkout & Billing POS Modal */}
      {checkoutModalOpen && (
        <CheckoutModal
          checkout={gameState.checkout}
          waitingQueueCount={gameState.customerStats.waitingCount}
          isMobile={gameState.activeControlType === 'mobile'}
          onScanItem={(unitId) => engineRef.current?.scanCheckoutItem(unitId)}
          onStartPayment={(method) => engineRef.current?.startCheckoutPayment(method)}
          onCancelCheckout={() => engineRef.current?.cancelCheckoutSession()}
          onServeNext={() => engineRef.current?.serveNextCheckoutCustomer()}
          onClose={() => engineRef.current?.closeCheckoutModal()}
        />
      )}

      {/* Daily Business Report Modal */}
      {gameState.screen === 'playing' && activeModal === 'report' && !checkoutModalOpen && (
        <DailyReportModal
          report={gameState.dailyReport}
          onOpenAnalytics={() => openModal('analytics')}
          onResetEconomy={() => engineRef.current?.resetEconomyData()}
          onClose={closeModal}
        />
      )}

      {/* Store Inventory Overlay */}
      {gameState.screen === 'playing' && activeModal === 'inventory' && !checkoutModalOpen && (
        <InventoryModal
          stockSummaries={gameState.stockSummaries}
          carriedBox={gameState.carriedBox}
          onResetStock={() => engineRef.current?.resetInventoryData()}
          onClose={closeModal}
        />
      )}

      {/* Part 5: Wholesale Suppliers Modal */}
      {gameState.screen === 'playing' && activeModal === 'suppliers' && !checkoutModalOpen && (
        <SupplierModal
          suppliers={gameState.business.suppliers}
          activeSupplierId={gameState.business.activeSupplierId}
          cart={gameState.business.cart}
          totalCartUnitsAllSuppliers={gameState.business.totalCartUnitsAllSuppliers}
          money={gameState.money}
          stockSummaries={gameState.stockSummaries}
          warehouseCapacity={gameState.business.warehouseCapacity}
          onSelectSupplier={(id) => engineRef.current?.selectSupplier(id)}
          onAddToCart={(supplierId, productId, qty) => {
            engineRef.current?.addToPurchaseCart(supplierId, productId, qty);
          }}
          onOpenCart={() => openModal('cart')}
          onClose={closeModal}
        />
      )}

      {/* Part 5: Purchase Cart Modal */}
      {gameState.screen === 'playing' && activeModal === 'cart' && !checkoutModalOpen && (
        <PurchaseCartModal
          suppliers={gameState.business.suppliers}
          activeSupplierId={gameState.business.activeSupplierId}
          cart={gameState.business.cart}
          warehouseCapacity={gameState.business.warehouseCapacity}
          onSelectSupplier={(id) => engineRef.current?.selectSupplier(id)}
          onUpdateQty={(supplierId, productId, qty) =>
            engineRef.current?.updatePurchaseCartQty(supplierId, productId, qty)
          }
          onRemoveItem={(supplierId, productId) =>
            engineRef.current?.removeFromPurchaseCart(supplierId, productId)
          }
          onClearCart={(supplierId) => engineRef.current?.clearPurchaseCart(supplierId)}
          onConfirmPurchase={(supplierId) =>
            engineRef.current?.confirmPurchaseOrder(supplierId) ?? {
              ok: false,
              message: 'Purchasing system unavailable.',
            }
          }
          onBackToSuppliers={() => openModal('suppliers')}
          onClose={closeModal}
        />
      )}

      {/* Part 5: Product Pricing Management Modal */}
      {gameState.screen === 'playing' && activeModal === 'pricing' && !checkoutModalOpen && (
        <PricingManagementModal
          entries={gameState.business.pricingEntries}
          onUpdatePrice={(productId, newPrice) =>
            engineRef.current?.updateProductSellingPrice(productId, newPrice) ?? {
              ok: false,
              message: 'Pricing system unavailable.',
            }
          }
          onResetPrice={(productId) => engineRef.current?.resetProductPrice(productId)}
          onResetAllPrices={() => engineRef.current?.resetAllProductPrices()}
          onClose={closeModal}
        />
      )}

      {/* Part 5: Operating Expenses Management Modal */}
      {gameState.screen === 'playing' && activeModal === 'expenses' && !checkoutModalOpen && (
        <ExpenseManagementModal
          day={gameState.day}
          money={gameState.money}
          expenses={gameState.business.expenses}
          onRecordExpense={(name, category, amount) =>
            engineRef.current?.recordOperatingExpense(name, category, amount) ?? {
              ok: false,
              message: 'Expense system unavailable.',
            }
          }
          onClose={closeModal}
        />
      )}

      {/* Part 5: Business Analytics & Profit Modal */}
      {gameState.screen === 'playing' && activeModal === 'analytics' && !checkoutModalOpen && (
        <BusinessAnalyticsModal
          analytics={gameState.business.analytics}
          onClose={closeModal}
        />
      )}

      {/* Part 6: Employee Management Dashboard */}
      {gameState.screen === 'playing' && activeModal === 'employees' && !checkoutModalOpen && (
        <EmployeeManagementModal
          day={gameState.day}
          formattedTime={gameState.formattedTime}
          money={gameState.money}
          employeesState={gameState.employees}
          onOpenHiring={() => openModal('employee_hiring')}
          onOpenDetails={(empId) => {
            setSelectedEmployeeId(empId);
            openModal('employee_details');
          }}
          onOpenTask={(empId) => {
            setSelectedEmployeeId(empId);
            openModal('employee_task');
          }}
          onFireEmployee={(empId) => engineRef.current?.fireEmployee(empId)}
          onAssignTask={(empId, task) => engineRef.current?.assignEmployeeTask(empId, task)}
          onSetCheckoutMode={(mode) => engineRef.current?.setCheckoutMode(mode)}
          onSettleUnpaidWages={() => engineRef.current?.settleUnpaidEmployeeWages()}
          onDismissPayrollWarning={() => engineRef.current?.dismissPayrollWarning()}
          onClose={closeModal}
        />
      )}

      {/* Part 6: Employee Hiring Center */}
      {gameState.screen === 'playing' &&
        activeModal === 'employee_hiring' &&
        !checkoutModalOpen && (
          <EmployeeHiringModal
            money={gameState.money}
            totalEmployees={gameState.employees.totalEmployees}
            maxEmployees={gameState.employees.maxEmployees}
            candidates={gameState.employees.candidates}
            onHireCandidate={(candId) =>
              engineRef.current?.hireEmployeeCandidate(candId) ?? {
                ok: false,
                message: 'Hiring system unavailable.',
              }
            }
            onRejectCandidate={(candId) => engineRef.current?.rejectEmployeeCandidate(candId)}
            onRefreshCandidates={() => engineRef.current?.refreshEmployeeCandidates()}
            onBack={() => openModal('employees')}
            onClose={closeModal}
          />
        )}

      {/* Part 6: Employee Details Modal */}
      {gameState.screen === 'playing' &&
        activeModal === 'employee_details' &&
        !checkoutModalOpen &&
        (() => {
          const emp = gameState.employees.employees.find((e) => e.id === selectedEmployeeId);
          if (!emp) return null;
          return (
            <EmployeeDetailsModal
              employee={emp}
              onChangeRole={(id, role) => engineRef.current?.changeEmployeeRole(id, role)}
              onSetShift={(id, shift) => engineRef.current?.setEmployeeShift(id, shift)}
              onOpenTask={(id) => {
                setSelectedEmployeeId(id);
                openModal('employee_task');
              }}
              onFireEmployee={(id) => engineRef.current?.fireEmployee(id)}
              onBack={() => openModal('employees')}
              onClose={closeModal}
            />
          );
        })()}

      {/* Part 6: Employee Task Assignment Modal */}
      {gameState.screen === 'playing' &&
        activeModal === 'employee_task' &&
        !checkoutModalOpen &&
        (() => {
          const emp = gameState.employees.employees.find((e) => e.id === selectedEmployeeId);
          if (!emp) return null;
          return (
            <EmployeeTaskModal
              employee={emp}
              onAssignTask={(id, task) => engineRef.current?.assignEmployeeTask(id, task)}
              onBack={() => openModal('employees')}
              onClose={closeModal}
            />
          );
        })()}

      {/* Part 7: Store Upgrades Modal */}
      {gameState.screen === 'playing' && activeModal === 'upgrades' && !checkoutModalOpen && (
        <UpgradeManagementModal
          day={gameState.day}
          formattedTime={gameState.formattedTime}
          money={gameState.money}
          progression={gameState.progression}
          onPurchaseUpgrade={(upgradeId) =>
            engineRef.current?.purchaseStoreUpgrade(upgradeId) ?? {
              ok: false,
              message: 'Upgrade system unavailable.',
            }
          }
          onOpenProgression={() => openModal('progression')}
          onClose={closeModal}
        />
      )}

      {/* Part 7: Store Progression, Reputation & Achievements Modal */}
      {gameState.screen === 'playing' && activeModal === 'progression' && !checkoutModalOpen && (
        <StoreProgressionModal
          day={gameState.day}
          formattedTime={gameState.formattedTime}
          progression={gameState.progression}
          onOpenUpgrades={() => openModal('upgrades')}
          onClose={closeModal}
        />
      )}

      {/* Part 8: Marketing Campaigns & Customer Loyalty Modal */}
      {gameState.screen === 'playing' && activeModal === 'marketing' && !checkoutModalOpen && (
        <MarketingModal
          storeLevel={gameState.progression.storeLevel}
          money={gameState.money}
          marketing={gameState.marketing}
          loyalty={gameState.loyalty}
          lifetimeStats={gameState.lifetimeStats}
          onStartCampaign={(campaignId) =>
            engineRef.current?.startMarketingCampaign(campaignId) ?? {
              ok: false,
              message: 'Marketing system unavailable.',
            }
          }
          onClose={closeModal}
        />
      )}

      {/* Part 8: Store Expansion Zones Modal */}
      {gameState.screen === 'playing' && activeModal === 'expansions' && !checkoutModalOpen && (
        <ExpansionModal
          money={gameState.money}
          progression={gameState.progression}
          expansions={gameState.expansions}
          lifetimeStats={gameState.lifetimeStats}
          onPurchaseExpansion={(zoneId) =>
            engineRef.current?.purchaseStoreExpansion(zoneId) ?? {
              ok: false,
              message: 'Expansion system unavailable.',
            }
          }
          onClose={closeModal}
        />
      )}

      {/* Pause Menu */}
      {gameState.screen === 'paused' && !settingsOpen && (
        <PauseMenu
          onResume={() => engineRef.current?.resumeGame()}
          onOpenSettings={handleOpenSettings}
          onMainMenu={() => engineRef.current?.returnToMainMenu()}
        />
      )}

      {/* Exit Screen */}
      {gameState.screen === 'exited' && (
        <ExitScreen onReturn={() => engineRef.current?.reopenFromExit()} />
      )}

      {/* Settings Modal (accessible from Main Menu and Pause Menu) */}
      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onChange={handleSettingsChange}
          onClose={handleCloseSettings}
        />
      )}
    </main>
  );
}
