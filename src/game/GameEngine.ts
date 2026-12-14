import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CollisionSystem } from './world/CollisionSystem';
import { MaterialsLibrary } from './world/MaterialsLibrary';
import { SupermarketBuilder, type BuiltSupermarket } from './world/SupermarketBuilder';
import { PlayerController } from './player/PlayerController';
import { InteractionSystem } from './interaction/InteractionSystem';
import { SoundManager } from './audio/SoundManager';
import { ProductManager } from './products/ProductManager';
import { InventoryManager } from './inventory/InventoryManager';
import { WarehouseManager } from './warehouse/WarehouseManager';
import { ShelfManager } from './inventory/ShelfManager';
import { CustomerManager } from './customers/CustomerManager';
import { TransactionManager } from './checkout/TransactionManager';
import { CheckoutManager } from './checkout/CheckoutManager';
import { SupplierManager } from './business/SupplierManager';
import { PurchaseManager, type PurchaseConfirmResult } from './business/PurchaseManager';
import { PricingManager } from './business/PricingManager';
import { ExpenseManager, type RecordExpenseResult } from './business/ExpenseManager';
import { BusinessAnalytics } from './business/BusinessAnalytics';
import { EmployeeManager, type EmployeeActionResult } from './employees/EmployeeManager';
import { StoreDecorationsManager } from './world/StoreDecorationsManager';
import { StoreProgressionManager } from './progression/StoreProgressionManager';
import { LifetimeStatsManager } from './progression/LifetimeStatsManager';
import { MarketingManager } from './business/MarketingManager';
import {
  CustomerLoyaltyManager,
  getLoyaltyPerksForLevel,
} from './customers/CustomerLoyaltyManager';
import { ExpansionManager } from './expansion/ExpansionManager';
import { StoreExpansionZonesBuilder } from './expansion/StoreExpansionZonesBuilder';
import type { UpgradePurchaseResult } from './progression/UpgradeManager';
import {
  DEFAULT_SETTINGS,
  type BusinessStateSnapshot,
  type CheckoutMode,
  type CheckoutSnapshot,
  type DailyReportSnapshot,
  type EmployeeRole,
  type EmployeeShift,
  type EmployeeTaskType,
  type EmployeesStateSnapshot,
  type ExpansionStateSnapshot,
  type ExpansionZoneId,
  type ExpenseCategory,
  type FinancialMetricsPeriod,
  type GameScreen,
  type GameSettings,
  type GameStateSnapshot,
  type InteractableInfo,
  type LifetimeStatsSnapshot,
  type LoyaltyStateSnapshot,
  type MarketingCampaignId,
  type MarketingStateSnapshot,
  type PaymentMethod,
  type ProgressionStateSnapshot,
  type UpgradeId,
} from './types';

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    window.matchMedia('(pointer: coarse)').matches
  );
}

function formatGameClock(totalMinutes: number): string {
  const minsInDay = ((Math.floor(totalMinutes) % 1440) + 1440) % 1440;
  const hours24 = Math.floor(minsInDay / 60);
  const mins = minsInDay % 60;
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${String(hours12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${period}`;
}

/**
 * Core GameEngine orchestrating Three.js rendering, supermarket world,
 * first-person player controller, interaction system, lighting, audio, and UI snapshots.
 */
export class GameEngine {
  private container: HTMLElement;
  private onSnapshot: (snapshot: GameStateSnapshot) => void;
  private isSoftwareGl: boolean;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private envTexture: THREE.Texture | null = null;

  private collisions = new CollisionSystem();
  private materials!: MaterialsLibrary;
  private world!: BuiltSupermarket;
  private productManager!: ProductManager;
  private inventoryManager!: InventoryManager;
  private warehouseManager!: WarehouseManager;
  private shelfManager!: ShelfManager;
  private customerManager!: CustomerManager;
  private transactionManager!: TransactionManager;
  private checkoutManager!: CheckoutManager;
  private pricingManager!: PricingManager;
  private supplierManager!: SupplierManager;
  private purchaseManager!: PurchaseManager;
  private expenseManager!: ExpenseManager;
  private businessAnalytics!: BusinessAnalytics;
  private employeeManager!: EmployeeManager;
  private storeDecorationsManager!: StoreDecorationsManager;
  private storeProgressionManager!: StoreProgressionManager;
  private lifetimeStatsManager!: LifetimeStatsManager;
  private marketingManager!: MarketingManager;
  private customerLoyaltyManager!: CustomerLoyaltyManager;
  private expansionManager!: ExpansionManager;
  private expansionZonesBuilder!: StoreExpansionZonesBuilder;
  private player!: PlayerController;
  private interactions = new InteractionSystem();
  private sound = new SoundManager();

  private inventoryOverlayOpen = false;
  private reportOverlayOpen = false;
  private businessOverlayOpen = false;
  private onToggleInventoryRequested?: () => void;
  private onToggleReportRequested?: () => void;

  private settings: GameSettings = { ...DEFAULT_SETTINGS };
  private screen: GameScreen = 'loading';
  private loadingProgress = 0;
  private loadingStage = 'Initializing 3D renderer...';
  private errorMessage: string | null = null;

  // Game simulation state (Part 1 foundation)
  private day = 1;
  private money = 1000;
  private storeOpen = false;
  private timeMinutes = 8 * 60; // 08:00 AM
  private activeInteractable: InteractableInfo | null = null;
  private feedbackToast: { id: number; message: string } | null = null;
  private toastTimer = 0;
  private toastCounter = 0;
  private menuCameraAngle = 0;

  // Loop & high-FPS performance management
  private running = false;
  private disposed = false;
  private frameId = 0;
  private lastTickTime = 0;
  private lastRenderedFrameTime = 0;
  private lastHudEmit = 0;
  private hasTouchHardware = false;

  // Lighting & adaptive high-FPS controls
  private hemiLight: THREE.HemisphereLight | null = null;
  private keyLight: THREE.DirectionalLight | null = null;
  private fillLight: THREE.DirectionalLight | null = null;
  private interiorPointLights: THREE.PointLight[] = [];
  private activePixelRatio = 1;
  private smoothedFrameMs = 6.5;
  private detectedVsyncMs = 6.6;
  private lastAdaptiveCheckMs = 0;
  private lastShadowUpdateMs = 0;
  private shadowUpdateIntervalMs = 33;

  private boundResize: () => void;
  private boundContextLost: (e: Event) => void;
  private boundContextRestored: () => void;

  constructor(
    container: HTMLElement,
    initialSettings: GameSettings,
    onSnapshot: (snapshot: GameStateSnapshot) => void,
    onToggleInventoryRequested?: () => void,
    onToggleReportRequested?: () => void
  ) {
    this.container = container;
    this.settings = { ...initialSettings };
    this.onSnapshot = onSnapshot;
    this.onToggleInventoryRequested = onToggleInventoryRequested;
    this.onToggleReportRequested = onToggleReportRequested;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.hasTouchHardware = detectTouchDevice();

    this.boundResize = this.handleResize.bind(this);
    this.boundContextLost = this.handleContextLost.bind(this);
    this.boundContextRestored = this.handleContextRestored.bind(this);

    this.sound.configure(this.settings.masterVolume, this.settings.sfxEnabled);
  }

  public init(): void {
    this.emitSnapshot();
    try {
      this.loadingProgress = 20;
      this.loadingStage = 'Configuring WebGL pipeline...';
      this.emitSnapshot();

      this.initRendererAndScene();

      this.loadingProgress = 50;
      this.loadingStage = 'Building 3D cartoon supermarket...';
      this.emitSnapshot();

      this.materials = new MaterialsLibrary(
        this.renderer.capabilities.getMaxAnisotropy(),
        this.isSoftwareGl
      );

      const builder = new SupermarketBuilder(this.materials, this.collisions, (nextOpen) => {
        this.storeOpen = nextOpen;
        this.emitSnapshot();
      });
      this.world = builder.build();
      this.scene.add(this.world.root);
      this.freezeStaticWorldMatrices(this.world.root);
      this.interactions.registerMany(this.world.interactables);

      this.loadingProgress = 68;
      this.loadingStage = 'Stocking warehouse boxes and 3D products...';
      this.emitSnapshot();

      // Part 5 PricingManager initializes before WarehouseManager so 3D box labels show persisted retail prices
      this.pricingManager = new PricingManager();

      // Part 2: Product Catalog 3D Assets, Inventory, Warehouse & Functional Shelves
      const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
      this.productManager = new ProductManager(maxAniso);
      this.inventoryManager = new InventoryManager(
        this.world.warehouseSlots,
        this.world.shelfSlots
      );

      this.warehouseManager = new WarehouseManager(
        this.world.warehouseSlots,
        this.inventoryManager,
        this.productManager,
        maxAniso
      );
      this.scene.add(this.warehouseManager.root);
      this.scene.add(this.warehouseManager.carriedGroup);
      this.interactions.registerMany(this.warehouseManager.getInteractables());

      this.shelfManager = new ShelfManager(
        this.world.shelfSlots,
        this.inventoryManager,
        this.productManager
      );
      this.scene.add(this.shelfManager.root);
      this.interactions.registerMany(this.shelfManager.getInteractables());

      // Part 3: AI Customer System
      this.customerManager = new CustomerManager(
        this.inventoryManager,
        this.productManager,
        this.collisions,
        this.interactions,
        this.world.shelfSlots,
        maxAniso,
        this.settings.maxCustomers,
        this.settings.customerDifficulty
      );
      this.scene.add(this.customerManager.root);

      // Part 4: Economy Ledger & Interactive Checkout Counter
      this.transactionManager = new TransactionManager();
      this.money = this.transactionManager.getMoney();
      this.day = this.transactionManager.getDay();
      this.customerManager.setServedCount(this.transactionManager.getCustomersServed());

      // Part 5: Suppliers, Purchasing, Operating Expenses & Business Analytics
      this.supplierManager = new SupplierManager();
      this.purchaseManager = new PurchaseManager(
        this.supplierManager,
        this.inventoryManager,
        this.transactionManager
      );
      this.expenseManager = new ExpenseManager(this.transactionManager);
      this.businessAnalytics = new BusinessAnalytics(
        this.transactionManager,
        this.purchaseManager,
        this.expenseManager
      );

      // Part 8: Permanent Uncapped Lifetime Statistics, Marketing, Loyalty & Store Expansions
      this.lifetimeStatsManager = new LifetimeStatsManager({
        transactionManager: this.transactionManager,
        purchaseManager: this.purchaseManager,
        expenseManager: this.expenseManager,
      });
      this.businessAnalytics.attachLifetimeStats(this.lifetimeStatsManager);
      this.expenseManager.onExpenseRecorded = (expense) => {
        this.lifetimeStatsManager.recordExpense(expense);
      };

      this.marketingManager = new MarketingManager();
      this.customerLoyaltyManager = new CustomerLoyaltyManager();
      this.customerManager.setLoyaltyManager(this.customerLoyaltyManager);
      this.customerManager.onCustomerSpawned = () => {
        this.marketingManager.recordCustomerArrived();
      };

      this.expansionManager = new ExpansionManager();
      this.expansionZonesBuilder = new StoreExpansionZonesBuilder(this.collisions, maxAniso);
      this.scene.add(this.expansionZonesBuilder.root);

      this.transactionManager.subscribe(() => {
        this.money = this.transactionManager.getMoney();
        this.day = this.transactionManager.getDay();
        this.customerManager.setServedCount(this.transactionManager.getCustomersServed());
        this.businessAnalytics.persistSummary();
        this.emitSnapshot();
      });

      this.pricingManager.subscribe(() => {
        this.warehouseManager.syncAllVisuals();
        this.emitSnapshot();
      });

      this.purchaseManager.subscribe(() => {
        this.businessAnalytics.persistSummary();
        this.emitSnapshot();
      });

      this.expenseManager.subscribe(() => {
        this.businessAnalytics.persistSummary();
        this.emitSnapshot();
      });

      this.checkoutManager = new CheckoutManager({
        hardware: this.world.checkoutHardware,
        productManager: this.productManager,
        customerManager: this.customerManager,
        transactionManager: this.transactionManager,
        sound: this.sound,
        getDayAndTime: () => ({
          day: this.day,
          formattedTime: formatGameClock(this.timeMinutes),
        }),
        onModalVisibilityChange: (open) => {
          this.handleOverlayStateChanged(open);
        },
        onFeedbackToast: (message) => {
          this.showToast(message);
        },
        onStateChanged: () => {
          this.emitSnapshot();
        },
      });
      this.interactions.register(this.checkoutManager.getInteractable());

      // Part 6: Employees, Store Automation, Cleanliness & Payroll
      this.employeeManager = new EmployeeManager({
        productManager: this.productManager,
        inventoryManager: this.inventoryManager,
        customerManager: this.customerManager,
        checkoutManager: this.checkoutManager,
        transactionManager: this.transactionManager,
        expenseManager: this.expenseManager,
        collisions: this.collisions,
        interactions: this.interactions,
        shelfConfigs: this.world.shelfSlots,
        warehouseConfigs: this.world.warehouseSlots,
        maxAnisotropy: maxAniso,
      });
      this.scene.add(this.employeeManager.root);
      this.employeeManager.subscribe(() => {
        this.emitSnapshot();
      });

      // Part 7: Store Progression, Live Reputation, Upgrades, Achievements & 3D Decorations
      this.storeDecorationsManager = new StoreDecorationsManager(maxAniso);
      this.scene.add(this.storeDecorationsManager.root);

      this.storeProgressionManager = new StoreProgressionManager({
        transactionManager: this.transactionManager,
        expenseManager: this.expenseManager,
        purchaseManager: this.purchaseManager,
        businessAnalytics: this.businessAnalytics,
        inventoryManager: this.inventoryManager,
        employeeManager: this.employeeManager,
        customerManager: this.customerManager,
        lifetimeStatsManager: this.lifetimeStatsManager,
      });

      this.checkoutManager.onTransactionCompleted = (tx, customerId) => {
        this.lifetimeStatsManager.recordCompletedTransaction(tx);
        this.marketingManager.recordTransactionDuringCampaign();

        const customer = customerId
          ? this.customerManager.getCustomerById(customerId)
          : undefined;
        let loyaltyBonusRep = 0;

        if (customer) {
          const perks = getLoyaltyPerksForLevel(customer.loyaltyLevel);
          loyaltyBonusRep = perks.repBonus;
          this.customerLoyaltyManager.recordCompletedVisit({
            profileId: customer.loyaltyProfileId,
            appearance: customer.rig.appearance,
            amountSpent: tx.finalAmount,
            day: tx.day,
            rewardDiscountApplied: tx.discount > 0 && customer.loyaltyLevel >= 3,
          });
        }

        const waitSeconds = customerId
          ? this.customerManager.consumeCustomerWaitSeconds(customerId)
          : 0;
        this.storeProgressionManager.onTransactionCompleted({
          day: tx.day,
          formattedTime: tx.formattedTime,
          waitSeconds,
          itemCount: tx.itemCount,
          loyaltyBonusRep,
        });
      };

      this.employeeManager.onEmployeeHired = () => {
        this.storeProgressionManager.onEmployeeHired(this.day);
      };

      this.employeeManager.onEmployeeTaskCompleted = (role) => {
        this.storeProgressionManager.onEmployeeTaskCompleted(
          this.day,
          formatGameClock(this.timeMinutes),
          role
        );
      };

      this.storeProgressionManager.subscribe(() => {
        this.applyUpgradeModifiersToSystems();
        this.emitSnapshot();
      });

      this.marketingManager.subscribe(() => {
        this.applyUpgradeModifiersToSystems();
        this.emitSnapshot();
      });

      this.expansionManager.subscribe(() => {
        this.applyUpgradeModifiersToSystems();
        this.emitSnapshot();
      });

      this.customerLoyaltyManager.subscribe(() => {
        this.emitSnapshot();
      });

      this.lifetimeStatsManager.subscribe(() => {
        this.businessAnalytics.persistSummary();
        this.emitSnapshot();
      });

      // Apply all persisted upgrade, marketing & expansion effects immediately on startup
      this.applyUpgradeModifiersToSystems();

      // Keep 3D warehouse boxes & shelf stock visuals automatically synced on every inventory change
      this.inventoryManager.subscribe(() => {
        this.warehouseManager.syncAllVisuals();
        this.shelfManager.rebuildAllShelfVisuals();
        this.storeProgressionManager?.onStoreStateChanged(this.day);
        this.emitSnapshot();
      });

      this.loadingProgress = 86;
      this.loadingStage = 'Calibrating controls and lighting...';
      this.emitSnapshot();

      this.player = new PlayerController(
        this.camera,
        this.renderer.domElement,
        this.collisions,
        this.sound,
        this.settings,
        {
          onInteract: () => this.triggerInteraction(),
          onRequestPause: () => {
            if (this.screen === 'playing' && !this.isAnyModalOverlayOpen()) {
              this.pauseGame();
            }
          },
          onToggleInventory: () => {
            if (this.screen === 'playing' && !this.checkoutManager.isCheckoutModalOpen()) {
              this.onToggleInventoryRequested?.();
            }
          },
          onToggleReport: () => {
            if (this.screen === 'playing' && !this.checkoutManager.isCheckoutModalOpen()) {
              this.onToggleReportRequested?.();
            }
          },
          onPointerLockChange: () => {
            this.emitSnapshot();
          },
        }
      );
      this.player.setControlType(this.resolveControlType());
      this.player.setEnabled(false);

      if (!this.isSoftwareGl) {
        this.renderer.compile(this.scene, this.camera);
      }

      window.addEventListener('resize', this.boundResize);
      this.renderer.domElement.addEventListener('webglcontextlost', this.boundContextLost);
      this.renderer.domElement.addEventListener('webglcontextrestored', this.boundContextRestored);

      this.loadingProgress = 100;
      this.loadingStage = 'Ready!';
      this.screen = 'menu';
      this.emitSnapshot();

      this.running = true;
      this.lastTickTime = performance.now();
      this.tick();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to initialize WebGL 3D context.';
      this.screen = 'error';
      this.errorMessage = msg;
      this.emitSnapshot();
    }
  }

  private initRendererAndScene(): void {
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && !this.hasTouchHardware,
      powerPreference: 'high-performance',
      stencil: false,
      preserveDrawingBuffer: false,
    });
    this.renderer.setSize(width, height);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9bd7ff);
    this.scene.fog = new THREE.Fog(0x9bd7ff, 26, 62);

    this.camera = new THREE.PerspectiveCamera(this.settings.fov, width / height, 0.1, 100);
    this.camera.position.set(0, 1.65, 7.6);

    // Studio environment reflections (PMREM + RoomEnvironment) on every device
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTexture;
    pmremGenerator.dispose();

    // Warm/cool balanced cartoon supermarket lighting rig (<= 1 shadow caster for 150+ FPS headroom)
    const hemiLight = new THREE.HemisphereLight(0xeef6ff, 0xffe4c4, 0.92);
    hemiLight.position.set(0, 12, 0);
    this.scene.add(hemiLight);
    this.hemiLight = hemiLight;

    // Warm key directional sunlight coming from front-right through storefront + skylight
    const keyLight = new THREE.DirectionalLight(0xfff6e5, 1.15);
    keyLight.position.set(9, 14, 14);
    keyLight.castShadow = !this.isSoftwareGl;
    const initialShadowRes = this.hasTouchHardware ? 512 : 1024;
    keyLight.shadow.mapSize.set(initialShadowRes, initialShadowRes);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 42;
    keyLight.shadow.camera.left = -14;
    keyLight.shadow.camera.right = 14;
    keyLight.shadow.camera.top = 14;
    keyLight.shadow.camera.bottom = -14;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.025;
    this.scene.add(keyLight);
    this.keyLight = keyLight;

    // Cool subtle interior rim/fill directional light from back-left
    const fillLight = new THREE.DirectionalLight(0xdbeafe, 0.48);
    fillLight.position.set(-10, 8, -10);
    this.scene.add(fillLight);
    this.fillLight = fillLight;

    // Soft non-shadow interior overhead point lights (toggled by performanceMode to eliminate per-fragment cost in Ultra-FPS mode)
    const retailGlowFront = new THREE.PointLight(0xfffaf0, 14, 19, 1.6);
    retailGlowFront.position.set(0, 3.6, 4.5);
    this.scene.add(retailGlowFront);

    const retailGlowMid = new THREE.PointLight(0xfffaf0, 14, 19, 1.6);
    retailGlowMid.position.set(0, 3.6, -1.6);
    this.scene.add(retailGlowMid);

    const storageGlow = new THREE.PointLight(0xf1f5f9, 11, 14, 1.6);
    storageGlow.position.set(0, 3.6, -7.8);
    this.scene.add(storageGlow);

    this.interiorPointLights = [retailGlowFront, retailGlowMid, storageGlow];
    this.applyPerformanceProfile();
  }

  /**
   * Freezes world matrices on all non-animated static supermarket meshes so Three.js
   * skips hundreds of redundant matrix multiplications every frame at 150+ FPS.
   */
  private freezeStaticWorldMatrices(root: THREE.Object3D): void {
    root.updateMatrixWorld(true);
    const dynamicNodes = new Set<THREE.Object3D>();
    root.traverse((obj) => {
      if (obj.userData && obj.userData.dynamicTransform) {
        let cur: THREE.Object3D | null = obj;
        while (cur) {
          dynamicNodes.add(cur);
          cur = cur.parent;
        }
        obj.traverse((child) => dynamicNodes.add(child));
      }
    });
    root.traverse((obj) => {
      if (!dynamicNodes.has(obj)) {
        obj.matrixAutoUpdate = false;
      }
    });
  }

  private getTargetPixelRatioBounds(): { initial: number; min: number; max: number } {
    if (this.isSoftwareGl) {
      return { initial: 1, min: 1, max: 1 };
    }
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const mode = this.settings.performanceMode ?? 'ultra_fps';
    if (mode === 'ultra_fps') {
      if (this.hasTouchHardware) {
        return { initial: 1.0, min: 0.75, max: Math.min(dpr, 1.25) };
      }
      return { initial: Math.min(dpr, 1.25), min: 0.85, max: Math.min(dpr, 1.5) };
    }
    if (mode === 'balanced') {
      if (this.hasTouchHardware) {
        return { initial: Math.min(dpr, 1.25), min: 0.85, max: Math.min(dpr, 1.5) };
      }
      return { initial: Math.min(dpr, 1.5), min: 1.0, max: Math.min(dpr, 1.75) };
    }
    return { initial: Math.min(dpr, 2), min: 1.0, max: Math.min(dpr, 2) };
  }

  private applyPerformanceProfile(): void {
    if (!this.renderer) return;

    const bounds = this.getTargetPixelRatioBounds();
    this.activePixelRatio = bounds.initial;
    this.renderer.setPixelRatio(this.activePixelRatio);

    const mode = this.settings.performanceMode ?? 'ultra_fps';
    if (mode === 'ultra_fps') {
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      this.shadowUpdateIntervalMs = this.hasTouchHardware ? 50 : 33; // ~20-30Hz shadow refresh instead of 150Hz+
      // Replace 3 expensive per-fragment PointLights with boosted Hemisphere + Fill so cartoon brightness stays vibrant at 150+ FPS
      for (const pl of this.interiorPointLights) pl.visible = false;
      if (this.hemiLight) this.hemiLight.intensity = 1.32;
      if (this.fillLight) this.fillLight.intensity = 0.72;
      if (this.keyLight) this.keyLight.intensity = 1.22;
    } else if (mode === 'balanced') {
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      this.shadowUpdateIntervalMs = this.hasTouchHardware ? 33 : 22;
      this.interiorPointLights.forEach((pl, idx) => {
        pl.visible = idx === 1;
      });
      if (this.hemiLight) this.hemiLight.intensity = 1.12;
      if (this.fillLight) this.fillLight.intensity = 0.58;
      if (this.keyLight) this.keyLight.intensity = 1.18;
    } else {
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.shadowUpdateIntervalMs = 16;
      for (const pl of this.interiorPointLights) pl.visible = true;
      if (this.hemiLight) this.hemiLight.intensity = 0.92;
      if (this.fillLight) this.fillLight.intensity = 0.48;
      if (this.keyLight) this.keyLight.intensity = 1.15;
    }

    this.renderer.shadowMap.needsUpdate = true;
  }

  private updateAdaptiveResolution(nowMs: number, rawFrameMs: number, frameWorkMs: number): void {
    if (this.isSoftwareGl || !this.renderer) return;
    if (rawFrameMs <= 0 || rawFrameMs > 120) return;

    // Detect display hardware VSync floor (e.g., 4.17ms@240Hz, 6.06ms@165Hz, 8.33ms@120Hz, 16.67ms@60Hz)
    if (rawFrameMs >= 3.5 && rawFrameMs <= 18) {
      if (this.detectedVsyncMs <= 6.65 && rawFrameMs > 12) {
        this.detectedVsyncMs = rawFrameMs;
      } else {
        this.detectedVsyncMs = Math.min(this.detectedVsyncMs, rawFrameMs);
      }
    }

    // Exponential moving average of frame interval
    this.smoothedFrameMs = this.smoothedFrameMs * 0.9 + rawFrameMs * 0.1;

    if (nowMs - this.lastAdaptiveCheckMs < 750) return;
    this.lastAdaptiveCheckMs = nowMs;

    const targetFps = this.settings.targetFps ?? 150;
    const effectiveBudgetMs = Math.max(1000 / Math.max(60, targetFps), this.detectedVsyncMs);
    const bounds = this.getTargetPixelRatioBounds();

    let nextRatio = this.activePixelRatio;
    if (
      (this.smoothedFrameMs > effectiveBudgetMs * 1.18 || frameWorkMs > effectiveBudgetMs * 0.85) &&
      this.activePixelRatio > bounds.min
    ) {
      nextRatio = Math.max(bounds.min, Math.round((this.activePixelRatio - 0.1) * 100) / 100);
    } else if (
      this.smoothedFrameMs <= effectiveBudgetMs * 1.05 &&
      frameWorkMs < effectiveBudgetMs * 0.55 &&
      this.activePixelRatio < bounds.max
    ) {
      nextRatio = Math.min(bounds.max, Math.round((this.activePixelRatio + 0.05) * 100) / 100);
    }

    if (Math.abs(nextRatio - this.activePixelRatio) >= 0.04) {
      this.activePixelRatio = nextRatio;
      this.renderer.setPixelRatio(this.activePixelRatio);
    }
  }

  private resolveControlType(): 'pc' | 'mobile' {
    if (this.settings.controlMode === 'pc') return 'pc';
    if (this.settings.controlMode === 'mobile') return 'mobile';
    return this.hasTouchHardware ? 'mobile' : 'pc';
  }

  // --- Public Game Lifecycle Controls ---
  public startGame(): void {
    if (this.disposed || !this.player) return;
    this.sound.playClick();
    this.player.resetToSpawn();
    this.player.setControlType(this.resolveControlType());
    this.player.setEnabled(true);
    if (this.warehouseManager) {
      this.warehouseManager.syncAllVisuals();
    }
    this.screen = 'playing';
    this.activeInteractable = null;
    this.emitSnapshot();

    if (this.resolveControlType() === 'pc') {
      this.player.requestPointerLock();
    }
  }

  public pauseGame(): void {
    if (this.screen !== 'playing') return;
    this.sound.playClick();
    this.screen = 'paused';
    this.player.setEnabled(false);
    this.emitSnapshot();
  }

  public resumeGame(): void {
    if (this.screen !== 'paused') return;
    this.sound.playClick();
    this.screen = 'playing';
    this.player.setControlType(this.resolveControlType());
    this.player.setEnabled(true);
    this.emitSnapshot();

    if (this.resolveControlType() === 'pc') {
      this.player.requestPointerLock();
    }
  }

  private isAnyModalOverlayOpen(): boolean {
    return (
      this.inventoryOverlayOpen ||
      this.reportOverlayOpen ||
      this.businessOverlayOpen ||
      (this.checkoutManager ? this.checkoutManager.isCheckoutModalOpen() : false)
    );
  }

  private handleOverlayStateChanged(opened: boolean): void {
    if (this.screen !== 'playing' || !this.player) return;
    if (opened || this.isAnyModalOverlayOpen()) {
      this.player.setEnabled(false);
    } else {
      this.player.setControlType(this.resolveControlType());
      this.player.setEnabled(true);
      if (this.resolveControlType() === 'pc') {
        this.player.requestPointerLock();
      }
    }
    this.emitSnapshot();
  }

  private showToast(message: string, duration = 2.8): void {
    this.toastCounter += 1;
    this.feedbackToast = { id: this.toastCounter, message };
    this.toastTimer = duration;
    this.emitSnapshot();
  }

  public returnToMainMenu(): void {
    this.sound.playClick();
    this.inventoryOverlayOpen = false;
    this.reportOverlayOpen = false;
    this.businessOverlayOpen = false;
    this.checkoutManager?.closeCheckoutModal();
    this.screen = 'menu';
    this.player.setEnabled(false);
    this.world?.setAutoDoorSensorActive(false);
    this.activeInteractable = null;
    this.feedbackToast = null;
    this.emitSnapshot();
  }

  public setInventoryOverlayOpen(open: boolean): void {
    if (this.inventoryOverlayOpen === open) return;
    this.inventoryOverlayOpen = open;
    if (open) {
      this.reportOverlayOpen = false;
      this.businessOverlayOpen = false;
    }
    this.handleOverlayStateChanged(open);
  }

  public setReportOverlayOpen(open: boolean): void {
    if (this.reportOverlayOpen === open) return;
    this.reportOverlayOpen = open;
    if (open) {
      this.inventoryOverlayOpen = false;
      this.businessOverlayOpen = false;
    }
    this.handleOverlayStateChanged(open);
  }

  public setBusinessOverlayOpen(open: boolean): void {
    if (this.businessOverlayOpen === open) return;
    this.businessOverlayOpen = open;
    if (open) {
      this.inventoryOverlayOpen = false;
      this.reportOverlayOpen = false;
    }
    this.handleOverlayStateChanged(open);
  }

  // --- Part 5: Suppliers, Purchasing, Pricing & Expenses Action Bridges ---
  public selectSupplier(supplierId: string): void {
    this.sound.playClick();
    this.purchaseManager?.setActiveSupplier(supplierId);
  }

  public addToPurchaseCart(
    supplierId: string,
    productId: string,
    quantity: number
  ): { ok: boolean; message: string } {
    if (!this.purchaseManager) return { ok: false, message: 'Purchasing system not ready.' };
    const res = this.purchaseManager.addToCart(supplierId, productId, quantity);
    if (res.ok) {
      this.sound.playClick();
    } else {
      this.sound.playErrorBuzz();
    }
    this.showToast(res.message);
    return res;
  }

  public updatePurchaseCartQty(supplierId: string, productId: string, quantity: number): void {
    this.purchaseManager?.updateCartQuantity(supplierId, productId, quantity);
  }

  public removeFromPurchaseCart(supplierId: string, productId: string): void {
    this.sound.playClick();
    this.purchaseManager?.removeFromCart(supplierId, productId);
  }

  public clearPurchaseCart(supplierId: string): void {
    this.sound.playClick();
    this.purchaseManager?.clearCart(supplierId);
  }

  public confirmPurchaseOrder(supplierId: string): PurchaseConfirmResult {
    if (!this.purchaseManager) {
      return { ok: false, message: 'Purchasing system not ready.' };
    }
    const res = this.purchaseManager.confirmPurchase(
      supplierId,
      this.day,
      formatGameClock(this.timeMinutes)
    );
    if (res.ok) {
      if (res.order) {
        this.lifetimeStatsManager?.recordSupplierOrder(res.order);
      }
      this.sound.playStockPop();
      this.sound.playCashRegister();
      this.storeProgressionManager?.onSupplierOrderPlaced(this.day);
    } else {
      this.sound.playErrorBuzz();
    }
    this.showToast(res.message, 3.4);
    return res;
  }

  public dismissDeliveryNotification(): void {
    this.sound.playClick();
    this.purchaseManager?.dismissLatestDelivery();
  }

  public updateProductSellingPrice(
    productId: string,
    newPrice: number
  ): { ok: boolean; message: string; updatedPrice?: number } {
    if (!this.pricingManager) return { ok: false, message: 'Pricing system not ready.' };
    const res = this.pricingManager.setPrice(productId, newPrice);
    if (res.ok) {
      this.sound.playSignFlip();
    } else {
      this.sound.playErrorBuzz();
    }
    this.showToast(res.message);
    return res;
  }

  public resetProductPrice(productId: string): void {
    if (!this.pricingManager) return;
    const res = this.pricingManager.resetPrice(productId);
    if (res.ok) {
      this.sound.playClick();
      this.showToast(res.message);
    }
  }

  public resetAllProductPrices(): void {
    if (!this.pricingManager) return;
    const res = this.pricingManager.resetAllPrices();
    this.sound.playClick();
    this.showToast(res.message);
  }

  public recordOperatingExpense(
    name: string,
    category: ExpenseCategory,
    amount: number
  ): RecordExpenseResult {
    if (!this.expenseManager) {
      return { ok: false, message: 'Expense system not ready.' };
    }
    const res = this.expenseManager.recordExpense({
      name,
      category,
      amount,
      day: this.day,
      formattedTime: formatGameClock(this.timeMinutes),
    });
    if (res.ok) {
      this.sound.playCashRegister();
    } else {
      this.sound.playErrorBuzz();
    }
    this.showToast(res.message, 3.2);
    return res;
  }

  // --- Part 6: Employees & Store Automation Action Bridges ---
  public hireEmployeeCandidate(candidateId: string): EmployeeActionResult {
    if (!this.employeeManager) {
      return { ok: false, message: 'Employee system not ready.' };
    }
    const res = this.employeeManager.hireCandidate(candidateId, this.day);
    if (res.ok) {
      this.sound.playCashRegister();
    } else {
      this.sound.playErrorBuzz();
    }
    this.showToast(res.message, 3.2);
    return res;
  }

  public rejectEmployeeCandidate(candidateId: string): void {
    this.sound.playClick();
    this.employeeManager?.rejectCandidate(candidateId);
  }

  public refreshEmployeeCandidates(): void {
    this.sound.playClick();
    this.employeeManager?.refreshCandidates();
    this.showToast('Refreshed hiring candidates');
  }

  public fireEmployee(employeeId: string): EmployeeActionResult {
    if (!this.employeeManager) {
      return { ok: false, message: 'Employee system not ready.' };
    }
    const res = this.employeeManager.fireEmployee(employeeId);
    if (res.ok) {
      this.sound.playClick();
    } else {
      this.sound.playErrorBuzz();
    }
    this.showToast(res.message, 3.0);
    return res;
  }

  public assignEmployeeTask(employeeId: string, task: EmployeeTaskType): EmployeeActionResult {
    if (!this.employeeManager) {
      return { ok: false, message: 'Employee system not ready.' };
    }
    const res = this.employeeManager.assignTask(employeeId, task);
    if (res.ok) {
      this.sound.playClick();
    } else {
      this.sound.playErrorBuzz();
    }
    this.showToast(res.message, 2.6);
    return res;
  }

  public changeEmployeeRole(employeeId: string, role: EmployeeRole): EmployeeActionResult {
    if (!this.employeeManager) {
      return { ok: false, message: 'Employee system not ready.' };
    }
    const res = this.employeeManager.changeRole(employeeId, role);
    if (res.ok) {
      this.sound.playSignFlip();
    } else {
      this.sound.playErrorBuzz();
    }
    this.showToast(res.message, 3.0);
    return res;
  }

  public setEmployeeShift(employeeId: string, shift: EmployeeShift): EmployeeActionResult {
    if (!this.employeeManager) {
      return { ok: false, message: 'Employee system not ready.' };
    }
    const res = this.employeeManager.setShift(employeeId, shift);
    if (res.ok) {
      this.sound.playClick();
    }
    this.showToast(res.message, 2.6);
    return res;
  }

  public setCheckoutMode(mode: CheckoutMode): void {
    if (!this.employeeManager) return;
    this.sound.playSignFlip();
    this.employeeManager.setCheckoutMode(mode);
    this.showToast(
      mode === 'auto'
        ? 'Checkout Mode: Automated Cashier enabled'
        : 'Checkout Mode: Manual Player Checkout enabled'
    );
  }

  public settleUnpaidEmployeeWages(): {
    ok: boolean;
    settledCount: number;
    settledAmount: number;
    message: string;
  } {
    if (!this.employeeManager) {
      return { ok: false, settledCount: 0, settledAmount: 0, message: 'Employee system not ready.' };
    }
    const res = this.employeeManager.settleUnpaidWages(this.day, formatGameClock(this.timeMinutes));
    if (res.ok && res.settledCount > 0) {
      this.sound.playCashRegister();
    } else if (!res.ok) {
      this.sound.playErrorBuzz();
    }
    this.showToast(res.message, 3.4);
    return res;
  }

  public dismissPayrollWarning(): void {
    this.sound.playClick();
    this.employeeManager?.dismissPayrollWarning();
  }

  // --- Part 7 & 8: Store Progression, Upgrades, Marketing & Expansions ---
  private applyUpgradeModifiersToSystems(): void {
    if (!this.storeProgressionManager) return;
    const mods = this.storeProgressionManager.getEffectModifiers();
    const mktMods = this.marketingManager
      ? this.marketingManager.getEffectModifiers()
      : {
          arrivalRateMultiplier: 1,
          extraCustomerCap: 0,
          extraBasketChanceBonus: 0,
          positiveRepMultiplierBonus: 0,
          returningCustomerChanceBonus: 0,
          promoDiscountRate: 0,
          activeCampaignCount: 0,
        };
    const expMods = this.expansionManager
      ? this.expansionManager.getEffectModifiers()
      : {
          extraQueueGraceSeconds: 0,
          extraCustomerCap: 0,
          positiveRepMultiplierBonus: 0,
          unlockedWarehouseAnnex: false,
          unlockedShelfIsland: false,
          unlockedWaitingLounge: false,
          unlockedDecorGallery: false,
        };

    this.storeProgressionManager.setExternalReputationBonuses({
      positiveRepMultiplierBonus:
        mktMods.positiveRepMultiplierBonus + expMods.positiveRepMultiplierBonus,
      queueWaitGraceBonusSeconds: expMods.extraQueueGraceSeconds,
    });

    this.inventoryManager?.setCapacityBonuses(
      mods.extraWarehouseBoxUnits,
      mods.extraShelfSlotUnits
    );
    this.checkoutManager?.setCheckoutSpeedMultiplier(mods.checkoutSpeedMultiplier);
    this.checkoutManager?.setPromoDiscountRate(mktMods.promoDiscountRate);
    this.supplierManager?.setLogisticsUpgrade(
      mods.supplierLogisticsLevel,
      mods.supplierDiscountRate
    );
    this.customerManager?.setUpgradeModifiers({
      extraCustomerCap:
        mods.extraCustomerCap + mktMods.extraCustomerCap + expMods.extraCustomerCap,
      spawnRateMultiplier:
        mods.customerSpawnRateMultiplier * mktMods.arrivalRateMultiplier,
      speedMultiplier: mods.customerSpeedMultiplier,
      extraBasketItemChance:
        mods.extraBasketItemChance + mktMods.extraBasketChanceBonus,
      returningCustomerChanceBonus: mktMods.returningCustomerChanceBonus,
    });
    this.employeeManager?.setUpgradeModifiers({
      extraMaxEmployees: mods.extraMaxEmployees,
      productivityMultiplier: mods.employeeProductivityMultiplier,
      cashierSpeedMultiplier: mods.checkoutSpeedMultiplier,
      cleanerSpeedMultiplier: mods.cleanerSpeedMultiplier,
      restockThresholdRatio: mods.restockThresholdRatio,
      litterIntervalMultiplier: mods.litterIntervalMultiplier,
      litterPenaltyReduction: mods.litterPenaltyReduction,
    });
    this.storeDecorationsManager?.applyLevels(
      mods.decorLightingLevel,
      mods.decorFloorLevel,
      mods.decorWallsLevel,
      mods.decorExtrasLevel
    );

    // Apply physical 3D Store Expansion Zones, dynamic slots, interactables & navigation nodes
    if (this.expansionZonesBuilder) {
      this.expansionZonesBuilder.applyUnlockedZones(expMods);

      const addedWh = expMods.unlockedWarehouseAnnex
        ? this.inventoryManager.registerExpansionWarehouseSlots(
            this.expansionZonesBuilder.annexWarehouseSlots
          )
        : [];
      if (expMods.unlockedWarehouseAnnex) {
        this.warehouseManager?.addExpansionSlots(
          this.expansionZonesBuilder.annexWarehouseSlots,
          this.interactions
        );
      }

      const addedSh = expMods.unlockedShelfIsland
        ? this.inventoryManager.registerExpansionShelfSlots(
            this.expansionZonesBuilder.islandShelfSlots
          )
        : [];
      if (expMods.unlockedShelfIsland) {
        this.shelfManager?.addExpansionSlots(
          this.expansionZonesBuilder.islandShelfSlots,
          this.interactions
        );
        this.customerManager?.addExpansionShelfConfigs(
          this.expansionZonesBuilder.islandShelfSlots
        );
        this.customerManager?.setExpansionNavigationNodes(true);
      }

      if (expMods.unlockedWarehouseAnnex || expMods.unlockedShelfIsland) {
        this.employeeManager?.addExpansionConfigs(
          expMods.unlockedWarehouseAnnex ? this.expansionZonesBuilder.annexWarehouseSlots : [],
          expMods.unlockedShelfIsland ? this.expansionZonesBuilder.islandShelfSlots : [],
          expMods.unlockedShelfIsland,
          expMods.unlockedWarehouseAnnex
        );
      }
      void addedWh;
      void addedSh;
    }

    this.warehouseManager?.syncAllVisuals();
    this.shelfManager?.rebuildAllShelfVisuals();
  }

  public startMarketingCampaign(
    campaignId: MarketingCampaignId
  ): { ok: boolean; message: string } {
    if (!this.marketingManager || !this.storeProgressionManager) {
      return { ok: false, message: 'Marketing system not ready.' };
    }
    const res = this.marketingManager.startCampaign({
      campaignId,
      storeLevel: this.storeProgressionManager.getStoreLevel(),
      day: this.day,
      formattedTime: formatGameClock(this.timeMinutes),
      expenseManager: this.expenseManager,
      transactionManager: this.transactionManager,
    });
    if (res.ok && res.campaign) {
      this.sound.playCashRegister();
      this.sound.playSignFlip();
      this.applyUpgradeModifiersToSystems();
      const msg = `Launched ${res.campaign.campaignName} (-$${res.campaign.cost.toFixed(2)})!`;
      this.showToast(msg, 3.6);
      this.emitSnapshot();
      return { ok: true, message: msg };
    }
    this.sound.playErrorBuzz();
    const errMsg = res.error ?? 'Could not start marketing campaign.';
    this.showToast(errMsg, 3.2);
    return { ok: false, message: errMsg };
  }

  public purchaseStoreExpansion(
    zoneId: ExpansionZoneId
  ): { ok: boolean; message: string } {
    if (!this.expansionManager || !this.storeProgressionManager) {
      return { ok: false, message: 'Expansion system not ready.' };
    }
    const res = this.expansionManager.purchaseExpansion({
      zoneId,
      storeLevel: this.storeProgressionManager.getStoreLevel(),
      day: this.day,
      formattedTime: formatGameClock(this.timeMinutes),
      expenseManager: this.expenseManager,
      transactionManager: this.transactionManager,
    });
    if (res.ok && res.record) {
      this.sound.playCashRegister();
      this.sound.playStockPop();
      this.applyUpgradeModifiersToSystems();
      const msg = `Unlocked ${res.record.zoneName} (-$${res.record.cost.toFixed(2)})!`;
      this.showToast(msg, 4.0);
      this.emitSnapshot();
      return { ok: true, message: msg };
    }
    this.sound.playErrorBuzz();
    const errMsg = res.error ?? 'Could not unlock store expansion.';
    this.showToast(errMsg, 3.4);
    return { ok: false, message: errMsg };
  }

  public purchaseStoreUpgrade(upgradeId: UpgradeId): UpgradePurchaseResult {
    if (!this.storeProgressionManager) {
      return { ok: false, message: 'Progression system not ready.' };
    }
    const res = this.storeProgressionManager.purchaseUpgrade(
      upgradeId,
      this.day,
      formatGameClock(this.timeMinutes)
    );
    if (res.ok) {
      this.sound.playCashRegister();
      this.sound.playStockPop();
      this.applyUpgradeModifiersToSystems();
    } else {
      this.sound.playErrorBuzz();
    }
    this.showToast(res.message, 3.4);
    this.emitSnapshot();
    return res;
  }

  public dismissProgressionNotification(): void {
    this.sound.playClick();
    this.storeProgressionManager?.dismissNotification();
  }

  // --- Part 4: Checkout & Economy Action Bridges ---
  public scanCheckoutItem(unitId?: string): boolean {
    if (!this.checkoutManager) return false;
    return this.checkoutManager.scanItem(unitId);
  }

  public startCheckoutPayment(method: PaymentMethod): boolean {
    if (!this.checkoutManager) return false;
    return this.checkoutManager.startPayment(method);
  }

  public cancelCheckoutSession(): void {
    this.checkoutManager?.cancelCheckout();
  }

  public closeCheckoutModal(): void {
    this.sound.playClick();
    this.checkoutManager?.closeCheckoutModal();
  }

  public serveNextCheckoutCustomer(): void {
    this.sound.playClick();
    this.checkoutManager?.serveNextWaitingCustomer();
  }

  public resetEconomyData(): void {
    if (!this.transactionManager) return;
    this.sound.playClick();
    this.transactionManager.resetEconomy();
    this.showToast('Daily sales ledger and balance reset to $1,000.00');
  }

  public resetInventoryData(): void {
    if (!this.inventoryManager) return;
    this.sound.playClick();
    this.inventoryManager.resetInventory();
    this.showToast('Warehouse and shelf stock reset to starter inventory');
  }

  public exitGame(): void {
    this.sound.playClick();
    this.screen = 'exited';
    this.player.setEnabled(false);
    this.emitSnapshot();
  }

  public reopenFromExit(): void {
    this.sound.playClick();
    this.screen = 'menu';
    this.emitSnapshot();
  }

  public requestPointerLock(): void {
    if (this.screen === 'playing' && this.resolveControlType() === 'pc') {
      this.player.requestPointerLock();
    }
  }

  public applySettings(next: GameSettings): void {
    this.settings = { ...next };
    this.sound.configure(next.masterVolume, next.sfxEnabled);
    if (this.camera) {
      this.camera.fov = next.fov;
      this.camera.updateProjectionMatrix();
    }
    if (this.player) {
      this.player.setSettings(next);
      this.player.setControlType(this.resolveControlType());
    }
    if (this.customerManager) {
      this.customerManager.configure(next.maxCustomers, next.customerDifficulty);
    }
    this.applyPerformanceProfile();
    this.emitSnapshot();
  }

  public playUiClick(): void {
    this.sound.playClick();
  }

  // --- Mobile Control Bridges ---
  public setMobileMove(x: number, y: number): void {
    if (this.player) this.player.setMobileMove(x, y);
  }

  public setMobileSprint(active: boolean): void {
    if (this.player) this.player.setMobileSprint(active);
  }

  public applyMobileLookDelta(dx: number, dy: number): void {
    if (this.player) this.player.applyMobileLookDelta(dx, dy);
  }

  public triggerInteraction(): void {
    if (this.screen !== 'playing' || this.isAnyModalOverlayOpen()) return;
    const result = this.interactions.triggerActive();
    if (!result) return;

    if (result.sound === 'door') {
      this.sound.playDoorSlide(result.message.includes('opened'));
    } else if (result.sound === 'checkout') {
      this.sound.playCheckoutBeep();
    } else if (result.sound === 'scan') {
      this.sound.playScanBeep();
    } else if (result.sound === 'cash') {
      this.sound.playCashRegister();
    } else if (result.sound === 'card') {
      this.sound.playCardApproved();
    } else if (result.sound === 'sign') {
      this.sound.playSignFlip();
    } else if (result.sound === 'pickup') {
      this.sound.playPickup();
    } else if (result.sound === 'place') {
      this.sound.playPlace();
    } else if (result.sound === 'stock') {
      this.sound.playStockPop();
    } else if (result.sound === 'error') {
      this.sound.playErrorBuzz();
    } else {
      this.sound.playClick();
    }

    this.toastCounter += 1;
    this.feedbackToast = { id: this.toastCounter, message: result.message };
    this.toastTimer = 2.8;
    this.activeInteractable = this.interactions.getActiveInfo();
    this.emitSnapshot();
  }

  // --- Render & Simulation Loop ---
  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed || !this.running) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private tick = (): void => {
    if (this.disposed || !this.running) return;

    const now = performance.now();

    // Respect explicit lower FPS caps (60 / 120) while running 150+ / Max completely uncapped at native rAF speed
    const targetFps = this.settings.targetFps ?? 150;
    if (!this.isSoftwareGl && targetFps < 150 && this.lastRenderedFrameTime > 0) {
      const minIntervalMs = 1000 / targetFps - 0.8;
      if (now - this.lastRenderedFrameTime < minIntervalMs) {
        this.frameId = requestAnimationFrame(this.tick);
        return;
      }
    }

    const rawFrameMs = this.lastRenderedFrameTime > 0 ? now - this.lastRenderedFrameTime : 6.6;
    this.lastRenderedFrameTime = now;
    const dt = Math.min((now - this.lastTickTime) / 1000, 0.1);
    this.lastTickTime = now;

    // Advance world animations (doors, conveyor belt, scanner)
    this.world.updateAnimations(dt);

    if (this.screen === 'playing') {
      const anyModalOpen = this.isAnyModalOverlayOpen();
      const simPausedByModal =
        this.inventoryOverlayOpen || this.reportOverlayOpen || this.businessOverlayOpen;

      if (!anyModalOpen) {
        this.player.update(dt);
      }

      if (this.warehouseManager) {
        this.warehouseManager.updateCarriedBox(
          this.camera,
          dt,
          !anyModalOpen && this.player.isMoving,
          this.player.isSprinting
        );
      }

      // Advance AI Customers during gameplay & checkout (freezes cleanly on pause / inventory / report)
      let customerStatsChanged = false;
      if (this.customerManager && !simPausedByModal) {
        customerStatsChanged = this.customerManager.update(
          dt,
          this.storeOpen,
          this.player.position,
          (active) => this.world.setAutoDoorSensorActive(active)
        );
      }

      // Advance 3D Checkout conveyor belt products & payment processing
      let checkoutChanged = false;
      if (this.checkoutManager && !simPausedByModal) {
        checkoutChanged = this.checkoutManager.update(dt);
      }

      // Advance Employee AI automation & store cleanliness
      let employeeChanged = false;
      if (this.employeeManager && !simPausedByModal) {
        employeeChanged = this.employeeManager.update(
          dt,
          this.timeMinutes,
          this.storeOpen,
          this.player.position
        );
      }

      // Advance Store Progression, Reputation conditions, Achievements & 3D decoration animations
      let progressionChanged = false;
      if (this.storeProgressionManager && !simPausedByModal) {
        progressionChanged = this.storeProgressionManager.update({
          dt,
          storeOpen: this.storeOpen,
          day: this.day,
          formattedTime: formatGameClock(this.timeMinutes),
        });
      }
      this.storeDecorationsManager?.update(dt);

      // Advance in-game clock gently (1 game minute every ~2.5 real seconds) & tick marketing campaigns
      if (!simPausedByModal) {
        const gameMinutesDelta = dt * 0.4;
        this.timeMinutes += gameMinutesDelta;

        if (this.marketingManager) {
          const finished = this.marketingManager.update(
            gameMinutesDelta,
            this.day,
            formatGameClock(this.timeMinutes)
          );
          if (finished.length > 0) {
            this.applyUpgradeModifiersToSystems();
            this.showToast(
              `Campaign ended: ${finished[0].campaignName} (${finished[0].transactionsDuring} sales during promo)`,
              3.8
            );
          }
        }

        if (this.timeMinutes >= 24 * 60) {
          const completedDay = this.day;
          this.timeMinutes -= 24 * 60;
          this.day += 1;
          this.transactionManager?.setDay(this.day);
          const payrollRes = this.employeeManager?.handleDayCompleted(completedDay, '11:59 PM');
          if (payrollRes?.summaryMessage) {
            this.showToast(payrollRes.summaryMessage, 4.2);
          }
        }
      }

      // Check interactions
      const prevId = this.activeInteractable?.id ?? null;
      const prevLabel = this.activeInteractable?.actionLabel ?? null;
      const prevName = this.activeInteractable?.name ?? null;
      const nextInteractable = anyModalOpen
        ? null
        : this.interactions.update(this.camera, this.player.position, now);
      this.activeInteractable = nextInteractable;

      if (this.toastTimer > 0) {
        this.toastTimer -= dt;
        if (this.toastTimer <= 0) {
          this.feedbackToast = null;
          this.emitSnapshot();
        }
      }

      // Emit HUD snapshot immediately on interaction/game events, or every ~500ms for clock ticks
      if (
        customerStatsChanged ||
        checkoutChanged ||
        employeeChanged ||
        progressionChanged ||
        prevId !== (nextInteractable?.id ?? null) ||
        prevLabel !== (nextInteractable?.actionLabel ?? null) ||
        prevName !== (nextInteractable?.name ?? null) ||
        now - this.lastHudEmit > 500
      ) {
        this.lastHudEmit = now;
        this.emitSnapshot();
      }
    } else if (this.screen === 'menu' || this.screen === 'exited') {
      if (this.warehouseManager) {
        this.warehouseManager.carriedGroup.visible = false;
      }
      // Gentle cinematic overview pan across the colorful 3D supermarket behind the Main Menu
      this.menuCameraAngle += dt * 0.16;
      const camX = Math.sin(this.menuCameraAngle) * 3.4;
      const camZ = 6.9 + Math.cos(this.menuCameraAngle * 0.7) * 0.8;
      this.camera.position.set(camX, 2.55, camZ);
      this.camera.lookAt(0, 1.35, -1.2);
    }

    // Refresh shadow map at smart cadence instead of every frame (huge 150+ FPS GPU win)
    if (
      !this.isSoftwareGl &&
      this.renderer.shadowMap.enabled &&
      now - this.lastShadowUpdateMs >= this.shadowUpdateIntervalMs
    ) {
      this.renderer.shadowMap.needsUpdate = true;
      this.lastShadowUpdateMs = now;
    }

    this.renderer.render(this.scene, this.camera);
    const frameWorkMs = performance.now() - now;
    this.updateAdaptiveResolution(now, rawFrameMs, frameWorkMs);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private handleResize(): void {
    if (this.disposed || !this.renderer || !this.camera) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    const bounds = this.getTargetPixelRatioBounds();
    this.activePixelRatio = Math.min(bounds.max, Math.max(bounds.min, this.activePixelRatio));
    this.renderer.setPixelRatio(this.activePixelRatio);
  }

  private handleContextLost(e: Event): void {
    e.preventDefault();
    this.running = false;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.screen = 'error';
    this.errorMessage = 'WebGL graphics context was interrupted. Click Reload to restore the 3D supermarket.';
    this.emitSnapshot();
  }

  private handleContextRestored(): void {
    this.errorMessage = null;
    this.screen = 'menu';
    this.running = true;
    this.lastTickTime = performance.now();
    this.emitSnapshot();
    this.tick();
  }

  private emitSnapshot(): void {
    const defaultCheckout: CheckoutSnapshot = {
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
    };

    const defaultReport: DailyReportSnapshot = {
      day: this.day,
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
      currentBalance: this.money,
      transactions: [],
      allTransactions: [],
    };

    const emptyMetrics: FinancialMetricsPeriod = {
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

    const defaultBusiness: BusinessStateSnapshot = {
      suppliers: [],
      activeSupplierId: 'fresh-foods',
      cart: {
        supplierId: 'fresh-foods',
        supplierName: 'Fresh Foods Supplier',
        items: [],
        totalUnits: 0,
        totalCost: 0,
        availableMoney: this.money,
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
        currentDay: this.day,
        currentBalance: this.money,
        availableDays: [this.day],
        todayMetrics: emptyMetrics,
        allTimeMetrics: emptyMetrics,
        byDayMetrics: { [this.day]: emptyMetrics },
        salesHistory: [],
        purchaseHistory: [],
        deliveryHistory: [],
        expenseHistory: [],
      },
    };

    const dayExpenses = this.expenseManager
      ? this.expenseManager.getDayExpensesTotal(this.day)
      : 0;

    const businessSnapshot: BusinessStateSnapshot =
      this.supplierManager &&
      this.purchaseManager &&
      this.pricingManager &&
      this.expenseManager &&
      this.businessAnalytics &&
      this.inventoryManager
        ? {
            suppliers: this.supplierManager.getSuppliers(),
            activeSupplierId: this.purchaseManager.getActiveSupplierId(),
            cart: this.purchaseManager.getCartSnapshot(),
            totalCartUnitsAllSuppliers: this.purchaseManager.getTotalCartUnitsAllSuppliers(),
            warehouseCapacity: this.inventoryManager.getWarehouseCapacityOverview(),
            latestDelivery: this.purchaseManager.getLatestDelivery(),
            pricingEntries: this.pricingManager.getPricingEntries(),
            expenses: this.expenseManager.getExpenses(),
            analytics: this.businessAnalytics.getSnapshot(),
          }
        : defaultBusiness;

    const defaultEmployees: EmployeesStateSnapshot = {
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
    };

    const defaultProgression: ProgressionStateSnapshot = {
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
    };

    const defaultLifetimeStats: LifetimeStatsSnapshot = {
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
    };

    const defaultMarketing: MarketingStateSnapshot = {
      campaigns: [],
      activeCampaigns: [],
      completedCampaigns: [],
      totalMarketingSpend: 0,
    };

    const defaultLoyalty: LoyaltyStateSnapshot = {
      totalReturningCustomers: 0,
      vipCount: 0,
      goldCount: 0,
      silverCount: 0,
      totalLoyaltyVisits: 0,
      totalLoyaltySpend: 0,
      customers: [],
    };

    const defaultExpansions: ExpansionStateSnapshot = {
      zones: [],
      unlockedCount: 0,
      availablePurchasableCount: 0,
      totalExpansionSpend: 0,
      history: [],
    };

    const currentMoney = this.transactionManager ? this.transactionManager.getMoney() : this.money;
    const currentLevel = this.storeProgressionManager
      ? this.storeProgressionManager.getStoreLevel()
      : 1;

    this.onSnapshot({
      screen: this.screen,
      loadingProgress: this.loadingProgress,
      loadingStage: this.loadingStage,
      errorMessage: this.errorMessage,
      day: this.day,
      money: currentMoney,
      dailyRevenue: this.transactionManager ? this.transactionManager.getDailyRevenue(this.day) : 0,
      storeOpen: this.storeOpen,
      timeMinutes: this.timeMinutes,
      formattedTime: formatGameClock(this.timeMinutes),
      isSprinting: this.player ? this.player.isSprinting : false,
      isPointerLocked: this.player ? this.player.isPointerLocked() : false,
      activeControlType: this.resolveControlType(),
      activeInteractable: this.activeInteractable,
      feedbackToast: this.feedbackToast,
      carriedBox: this.inventoryManager ? this.inventoryManager.getCarriedBox() : null,
      stockSummaries: this.inventoryManager ? this.inventoryManager.getStockSummaries() : [],
      customerStats: this.customerManager
        ? this.customerManager.getStats()
        : { activeCount: 0, waitingCount: 0, servedCount: 0 },
      checkout: this.checkoutManager ? this.checkoutManager.getSnapshot() : defaultCheckout,
      dailyReport: this.transactionManager
        ? this.transactionManager.getDailyReport(this.day, dayExpenses)
        : defaultReport,
      business: businessSnapshot,
      employees: this.employeeManager ? this.employeeManager.getSnapshot() : defaultEmployees,
      progression: this.storeProgressionManager
        ? this.storeProgressionManager.getSnapshot()
        : defaultProgression,
      lifetimeStats: this.lifetimeStatsManager
        ? this.lifetimeStatsManager.getSnapshot()
        : defaultLifetimeStats,
      marketing: this.marketingManager
        ? this.marketingManager.getSnapshot(currentLevel, currentMoney)
        : defaultMarketing,
      loyalty: this.customerLoyaltyManager
        ? this.customerLoyaltyManager.getSnapshot()
        : defaultLoyalty,
      expansions: this.expansionManager
        ? this.expansionManager.getSnapshot(currentLevel, currentMoney)
        : defaultExpansions,
    });
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.running = false;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.boundResize);

    if (this.player) {
      this.player.dispose();
    }
    if (this.expansionZonesBuilder) {
      this.expansionZonesBuilder.dispose();
    }
    if (this.storeProgressionManager) {
      this.storeProgressionManager.dispose();
    }
    if (this.storeDecorationsManager) {
      this.storeDecorationsManager.dispose();
    }
    if (this.employeeManager) {
      this.employeeManager.dispose();
    }
    if (this.checkoutManager) {
      this.checkoutManager.dispose();
    }
    if (this.customerManager) {
      this.customerManager.dispose();
    }
    this.interactions.clear();
    this.collisions.clear();
    this.sound.dispose();

    if (this.warehouseManager) {
      this.warehouseManager.dispose();
    }
    if (this.shelfManager) {
      this.shelfManager.dispose();
    }
    if (this.productManager) {
      this.productManager.dispose();
    }
    if (this.world) {
      this.world.dispose();
    }
    if (this.materials) {
      this.materials.dispose();
    }
    if (this.envTexture) {
      this.envTexture.dispose();
      this.envTexture = null;
    }

    if (this.renderer) {
      this.renderer.domElement.removeEventListener('webglcontextlost', this.boundContextLost);
      this.renderer.domElement.removeEventListener('webglcontextrestored', this.boundContextRestored);
      this.renderer.dispose();
      if (this.renderer.domElement.parentNode === this.container) {
        this.container.removeChild(this.renderer.domElement);
      }
    }
  }
}
