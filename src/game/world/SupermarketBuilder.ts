import * as THREE from 'three';
import { CollisionSystem } from './CollisionSystem';
import { MaterialsLibrary } from './MaterialsLibrary';
import { PRODUCT_CATALOG } from '../products/ProductCatalog';
import type {
  InteractableDefinition,
  ProductCategory,
  ShelfSlotConfig,
  WarehouseBoxSlotConfig,
} from '../types';

export interface CheckoutHardwareHandle {
  checkoutGroup: THREE.Group;
  highlightMeshes: THREE.Mesh[];
  pulseConveyor: (seconds: number) => void;
  setConveyorActive: (active: boolean) => void;
  triggerScannerFlash: (status: string, amountText: string, accentHex?: string) => void;
  openCashDrawer: (duration?: number) => void;
  flashCardTerminal: (duration?: number) => void;
  updatePosDisplay: (status: string, amountText: string, accentHex?: string) => void;
}

export interface BuiltSupermarket {
  root: THREE.Group;
  interactables: InteractableDefinition[];
  shelfSlots: ShelfSlotConfig[];
  warehouseSlots: WarehouseBoxSlotConfig[];
  checkoutHardware: CheckoutHardwareHandle;
  updateAnimations: (dt: number) => void;
  setStoreOpenVisual: (isOpen: boolean) => void;
  setAutoDoorSensorActive: (active: boolean) => void;
  dispose: () => void;
}

interface DoorAnimationState {
  manualOpen: boolean;
  autoSensorOpen: boolean;
  progress: number; // 0 = closed, 1 = open
  leftDoor: THREE.Group;
  rightDoor: THREE.Group;
}

interface CheckoutAnimationState {
  beltSpinTimer: number;
  beltContinuous: boolean;
  scannerFlashTimer: number;
  cashDrawerTimer: number;
  cashDrawerProgress: number;
  cardFlashTimer: number;
  checkoutGroup: THREE.Group | null;
  highlightMeshes: THREE.Mesh[];
  cashDrawerMesh: THREE.Mesh | null;
  cardLedMat: THREE.MeshStandardMaterial | null;
}

/**
 * Builds the complete 3D cartoon supermarket interior, storage room, checkout lane,
 * shopping carts/baskets, grocery shelves, and sunlit exterior streetscape.
 */
export class SupermarketBuilder {
  private geometries: THREE.BufferGeometry[] = [];
  private localMaterials: THREE.Material[] = [];
  private materials: MaterialsLibrary;
  private collisions: CollisionSystem;

  private doorState!: DoorAnimationState;
  private checkoutState: CheckoutAnimationState = {
    beltSpinTimer: 0,
    beltContinuous: false,
    scannerFlashTimer: 0,
    cashDrawerTimer: 0,
    cashDrawerProgress: 0,
    cardFlashTimer: 0,
    checkoutGroup: null,
    highlightMeshes: [],
    cashDrawerMesh: null,
    cardLedMat: null,
  };
  private storeOpenFlag = false;
  private onToggleStoreStatus?: (nextOpen: boolean) => void;

  constructor(
    materials: MaterialsLibrary,
    collisions: CollisionSystem,
    onToggleStoreStatus?: (nextOpen: boolean) => void
  ) {
    this.materials = materials;
    this.collisions = collisions;
    this.onToggleStoreStatus = onToggleStoreStatus;
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.geometries.push(geo);
    return geo;
  }

  private trackLocalMat<T extends THREE.Material>(mat: T): T {
    this.localMaterials.push(mat);
    return mat;
  }

  private createBoxMesh(
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    castShadow = false,
    receiveShadow = true
  ): THREE.Mesh {
    const geo = this.trackGeo(new THREE.BoxGeometry(w, h, d));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    return mesh;
  }

  public build(): BuiltSupermarket {
    const root = new THREE.Group();
    root.name = 'SupermarketWorld';

    const interactables: InteractableDefinition[] = [];
    const shelfSlots: ShelfSlotConfig[] = [];
    const warehouseSlots: WarehouseBoxSlotConfig[] = [];

    this.buildFloorsAndExterior(root);
    this.buildWallsAndCeiling(root);
    this.buildLightingFixtures(root);
    this.buildEntranceDoors(root, interactables);
    this.buildGondolaShelves(root, shelfSlots);
    this.buildWallShelvesAndChillers(root, shelfSlots);
    this.buildCheckoutAndCashierArea(root, interactables);
    this.buildCartsAndBaskets(root);
    this.buildStorageArea(root, warehouseSlots);

    const updateAnimations = (dt: number) => {
      // Smooth sliding glass entrance doors (opens if manually opened OR customer sensor triggered)
      if (this.doorState) {
        const shouldBeOpen = this.doorState.manualOpen || this.doorState.autoSensorOpen;
        const target = shouldBeOpen ? 1 : 0;
        this.doorState.progress = THREE.MathUtils.damp(this.doorState.progress, target, 6.5, dt);
        const slideOffset = this.doorState.progress * 1.65;
        this.doorState.leftDoor.position.x = -1.0 - slideOffset;
        this.doorState.rightDoor.position.x = 1.0 + slideOffset;
        this.collisions.setEnabled('entrance-doors', this.doorState.progress < 0.65);
      }

      // Checkout conveyor belt UV scrolling
      if (this.checkoutState.beltSpinTimer > 0 || this.checkoutState.beltContinuous) {
        if (this.checkoutState.beltSpinTimer > 0) {
          this.checkoutState.beltSpinTimer = Math.max(0, this.checkoutState.beltSpinTimer - dt);
        }
        if (this.materials.conveyorBelt.map) {
          this.materials.conveyorBelt.map.offset.y -= dt * 0.9;
        }
      }

      // Barcode scanner glass green flash
      if (this.checkoutState.scannerFlashTimer > 0) {
        this.checkoutState.scannerFlashTimer = Math.max(0, this.checkoutState.scannerFlashTimer - dt);
        const active = this.checkoutState.scannerFlashTimer > 0;
        this.materials.scannerGlass.emissive.setHex(active ? 0x22c55e : 0xef4444);
        this.materials.scannerGlass.emissiveIntensity = active ? 2.2 : 0.9;
      }

      // Cash drawer smooth slide out/in toward cashier side (-X)
      if (this.checkoutState.cashDrawerMesh) {
        if (this.checkoutState.cashDrawerTimer > 0) {
          this.checkoutState.cashDrawerTimer = Math.max(0, this.checkoutState.cashDrawerTimer - dt);
        }
        const targetOpen = this.checkoutState.cashDrawerTimer > 0 ? 1 : 0;
        this.checkoutState.cashDrawerProgress = THREE.MathUtils.damp(
          this.checkoutState.cashDrawerProgress,
          targetOpen,
          9,
          dt
        );
        this.checkoutState.cashDrawerMesh.position.x =
          -0.26 - this.checkoutState.cashDrawerProgress * 0.24;
      }

      // Card terminal green approval LED glow
      if (this.checkoutState.cardLedMat) {
        if (this.checkoutState.cardFlashTimer > 0) {
          this.checkoutState.cardFlashTimer = Math.max(0, this.checkoutState.cardFlashTimer - dt);
          const lit = this.checkoutState.cardFlashTimer > 0;
          this.checkoutState.cardLedMat.emissive.setHex(lit ? 0x10b981 : 0x0284c7);
          this.checkoutState.cardLedMat.emissiveIntensity = lit ? 2.1 : 0.55;
        }
      }
    };

    const checkoutHardware: CheckoutHardwareHandle = {
      checkoutGroup: this.checkoutState.checkoutGroup!,
      highlightMeshes: this.checkoutState.highlightMeshes,
      pulseConveyor: (seconds: number) => {
        this.checkoutState.beltSpinTimer = Math.max(this.checkoutState.beltSpinTimer, seconds);
      },
      setConveyorActive: (active: boolean) => {
        this.checkoutState.beltContinuous = active;
      },
      triggerScannerFlash: (status: string, amountText: string, accentHex = '#10b981') => {
        this.checkoutState.scannerFlashTimer = 0.45;
        this.materials.scannerGlass.emissive.setHex(0x22c55e);
        this.materials.scannerGlass.emissiveIntensity = 2.2;
        this.materials.drawPosScreen(status, amountText, accentHex);
      },
      openCashDrawer: (duration = 2.4) => {
        this.checkoutState.cashDrawerTimer = Math.max(this.checkoutState.cashDrawerTimer, duration);
      },
      flashCardTerminal: (duration = 1.6) => {
        this.checkoutState.cardFlashTimer = Math.max(this.checkoutState.cardFlashTimer, duration);
      },
      updatePosDisplay: (status: string, amountText: string, accentHex = '#10b981') => {
        this.materials.drawPosScreen(status, amountText, accentHex);
      },
    };

    const setStoreOpenVisual = (isOpen: boolean) => {
      this.storeOpenFlag = isOpen;
      this.materials.updateOpenSign(isOpen);
    };

    const setAutoDoorSensorActive = (active: boolean) => {
      if (this.doorState) {
        this.doorState.autoSensorOpen = active;
      }
    };

    const dispose = () => {
      for (const geo of this.geometries) {
        geo.dispose();
      }
      for (const mat of this.localMaterials) {
        mat.dispose();
      }
      this.geometries = [];
      this.localMaterials = [];
    };

    return {
      root,
      interactables,
      shelfSlots,
      warehouseSlots,
      checkoutHardware,
      updateAnimations,
      setStoreOpenVisual,
      setAutoDoorSensorActive,
      dispose,
    };
  }

  private buildFloorsAndExterior(root: THREE.Group): void {
    // Retail tiled floor (18m x 15.6m, z from -5.6 to +10.0)
    const retailFloorGeo = this.trackGeo(new THREE.PlaneGeometry(18, 15.6));
    const retailFloor = new THREE.Mesh(retailFloorGeo, this.materials.floorTile);
    retailFloor.rotation.x = -Math.PI / 2;
    retailFloor.position.set(0, 0, 2.2);
    retailFloor.receiveShadow = true;
    root.add(retailFloor);

    // Storage area concrete floor (18m x 4.4m, z from -10.0 to -5.6)
    const storageFloorGeo = this.trackGeo(new THREE.PlaneGeometry(18, 4.4));
    const storageFloor = new THREE.Mesh(storageFloorGeo, this.materials.storageFloor);
    storageFloor.rotation.x = -Math.PI / 2;
    storageFloor.position.set(0, 0.002, -7.8);
    storageFloor.receiveShadow = true;
    root.add(storageFloor);

    // Storage archway safety floor strip
    const hazardGeo = this.trackGeo(new THREE.PlaneGeometry(3.4, 0.42));
    const hazardMesh = new THREE.Mesh(hazardGeo, this.materials.hazardFloor);
    hazardMesh.rotation.x = -Math.PI / 2;
    hazardMesh.position.set(0, 0.015, -5.6);
    root.add(hazardMesh);

    // Welcome mat inside entrance
    const matGeo = this.trackGeo(new THREE.PlaneGeometry(3.2, 1.45));
    const welcomeMat = new THREE.Mesh(matGeo, this.materials.welcomeMat);
    welcomeMat.rotation.x = -Math.PI / 2;
    welcomeMat.position.set(0, 0.015, 8.95);
    welcomeMat.receiveShadow = true;
    root.add(welcomeMat);

    // Exterior sunlit sidewalk & stylized streetscape outside the wide glass entrance
    const sidewalkGeo = this.trackGeo(new THREE.PlaneGeometry(38, 8));
    const sidewalk = new THREE.Mesh(sidewalkGeo, this.materials.sidewalkFloor);
    sidewalk.rotation.x = -Math.PI / 2;
    sidewalk.position.set(0, -0.02, 14);
    sidewalk.receiveShadow = true;
    root.add(sidewalk);

    // Sidewalk curb
    const curb = this.createBoxMesh(38, 0.16, 0.35, this.materials.wallStorage, false, true);
    curb.position.set(0, 0.04, 17.85);
    root.add(curb);

    // Stylized street asphalt & far park lawn
    const roadGeo = this.trackGeo(new THREE.PlaneGeometry(54, 9));
    const road = new THREE.Mesh(roadGeo, this.materials.roadAsphalt);
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, -0.08, 22.4);
    road.receiveShadow = true;
    root.add(road);

    const lawnGeo = this.trackGeo(new THREE.PlaneGeometry(70, 26));
    const lawn = new THREE.Mesh(lawnGeo, this.materials.grassLawn);
    lawn.rotation.x = -Math.PI / 2;
    lawn.position.set(0, -0.06, 39.5);
    root.add(lawn);

    // Composite stylized cartoon trees flanking the exterior sidewalk
    const treePositions: [number, number, number][] = [
      [-10.5, 0, 14.5],
      [-6.5, 0, 15.8],
      [6.8, 0, 15.8],
      [11.0, 0, 14.2],
      [-12.5, 0, 29.0],
      [-4.0, 0, 29.5],
      [4.5, 0, 29.2],
      [12.5, 0, 28.8],
    ];
    for (let i = 0; i < treePositions.length; i++) {
      const [tx, ty, tz] = treePositions[i];
      const tree = this.buildStylizedTree(i % 2 === 0 ? 1.05 : 0.88);
      tree.position.set(tx, ty, tz);
      root.add(tree);
    }

    // Exterior striped awning over entrance + storefront facade sign
    const awning = this.createBoxMesh(12.6, 0.24, 1.9, this.materials.awningMat, true, false);
    awning.position.set(0, 3.65, 10.95);
    awning.rotation.x = 0.22;
    root.add(awning);

    const facadeSignMat = this.materials.createSignMaterial(
      'FRESH MART',
      'SUPERMARKET',
      '#0f766e',
      '#ffffff',
      '#fbbf24'
    );
    const facadeSign = this.createBoxMesh(7.6, 1.25, 0.22, facadeSignMat, false, false);
    facadeSign.position.set(0, 4.7, 10.18);
    root.add(facadeSign);

    // Exterior sidewalk perimeter bounds (when entrance doors are opened, player can walk onto front sidewalk safely)
    this.collisions.addBox('ext-south', -12, 12, 16.8, 17.5);
    this.collisions.addBox('ext-west', -10.2, -9.5, 9.8, 17.2);
    this.collisions.addBox('ext-east', 9.5, 10.2, 9.8, 17.2);
  }

  private buildStylizedTree(scale: number): THREE.Group {
    const group = new THREE.Group();
    const trunkGeo = this.trackGeo(new THREE.CylinderGeometry(0.18, 0.28, 1.7, 8));
    const trunk = new THREE.Mesh(trunkGeo, this.materials.treeBark);
    trunk.position.y = 0.85;
    trunk.castShadow = true;
    group.add(trunk);

    const canopy1Geo = this.trackGeo(new THREE.DodecahedronGeometry(1.15, 1));
    const canopy1 = new THREE.Mesh(canopy1Geo, this.materials.treeFoliageDark);
    canopy1.position.set(0, 2.25, 0);
    canopy1.castShadow = true;
    group.add(canopy1);

    const canopy2Geo = this.trackGeo(new THREE.DodecahedronGeometry(0.82, 1));
    const canopy2 = new THREE.Mesh(canopy2Geo, this.materials.treeFoliageLight);
    canopy2.position.set(0.45, 2.85, 0.25);
    group.add(canopy2);

    const canopy3Geo = this.trackGeo(new THREE.DodecahedronGeometry(0.68, 1));
    const canopy3 = new THREE.Mesh(canopy3Geo, this.materials.treeFoliageLight);
    canopy3.position.set(-0.48, 2.68, -0.2);
    group.add(canopy3);

    // Planter box base
    const planter = this.createBoxMesh(1.3, 0.35, 1.3, this.materials.wallStorage, false, true);
    planter.position.y = 0.175;
    group.add(planter);

    group.scale.setScalar(scale);
    return group;
  }

  private buildWallsAndCeiling(root: THREE.Group): void {
    const H = 4.2;
    const W = 18;
    const D = 20;

    // Ceiling plane
    const ceilingGeo = this.trackGeo(new THREE.PlaneGeometry(W, D));
    const ceiling = new THREE.Mesh(ceilingGeo, this.materials.ceilingTile);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, H, 0);
    root.add(ceiling);

    // Ceiling structural beams (running X-wise every 4m)
    for (let z = -8; z <= 8; z += 4) {
      const beam = this.createBoxMesh(W, 0.18, 0.26, this.materials.ceilingBeam, false, false);
      beam.position.set(0, H - 0.09, z);
      root.add(beam);
    }

    // Helper for colorful two-tone cartoon supermarket interior wall
    const buildRetailWall = (length: number, x: number, z: number, rotY: number) => {
      const wg = new THREE.Group();
      wg.position.set(x, 0, z);
      wg.rotation.y = rotY;

      const lower = this.createBoxMesh(length, 1.25, 0.28, this.materials.wallLowerMint, false, true);
      lower.position.y = 0.625;
      wg.add(lower);

      const stripe = this.createBoxMesh(length, 0.14, 0.31, this.materials.wallAccentCoral, false, true);
      stripe.position.y = 1.3;
      wg.add(stripe);

      const upper = this.createBoxMesh(length, H - 1.35, 0.28, this.materials.wallUpper, false, true);
      upper.position.y = 1.35 + (H - 1.35) * 0.5;
      wg.add(upper);

      // Baseboard trim
      const base = this.createBoxMesh(length, 0.12, 0.32, this.materials.aluminumFrame, false, true);
      base.position.y = 0.06;
      wg.add(base);

      root.add(wg);
    };

    // West wall (X = -9, full depth 20m)
    buildRetailWall(15.6, -9, 2.2, Math.PI / 2);
    const westStorageWall = this.createBoxMesh(4.4, H, 0.28, this.materials.wallStorage, false, true);
    westStorageWall.rotation.y = Math.PI / 2;
    westStorageWall.position.set(-9, H / 2, -7.8);
    root.add(westStorageWall);

    // East wall (X = +9)
    buildRetailWall(15.6, 9, 2.2, -Math.PI / 2);
    const eastStorageWall = this.createBoxMesh(4.4, H, 0.28, this.materials.wallStorage, false, true);
    eastStorageWall.rotation.y = -Math.PI / 2;
    eastStorageWall.position.set(9, H / 2, -7.8);
    root.add(eastStorageWall);

    // North back wall (Z = -10, storage back wall)
    const northWall = this.createBoxMesh(W + 0.3, H, 0.3, this.materials.wallStorage, false, true);
    northWall.position.set(0, H / 2, -10);
    root.add(northWall);

    // Partition wall between Retail and Storage Area (Z = -5.6) with 3.2m central archway
    buildRetailWall(7.4, -5.3, -5.6, 0);
    buildRetailWall(7.4, 5.3, -5.6, 0);

    // Archway header lintel above storage opening
    const archHeader = this.createBoxMesh(3.4, H - 2.85, 0.32, this.materials.wallUpper, false, true);
    archHeader.position.set(0, 2.85 + (H - 2.85) * 0.5, -5.6);
    root.add(archHeader);

    // Archway aluminum frame jambs
    const leftJamb = this.createBoxMesh(0.14, 2.85, 0.36, this.materials.aluminumFrame, false, true);
    leftJamb.position.set(-1.62, 1.425, -5.6);
    root.add(leftJamb);
    const rightJamb = this.createBoxMesh(0.14, 2.85, 0.36, this.materials.aluminumFrame, false, true);
    rightJamb.position.set(1.62, 1.425, -5.6);
    root.add(rightJamb);

    // Storage Room Sign above archway
    const storageSignMat = this.materials.createSignMaterial(
      'STORAGE AREA',
      'STAFF & DELIVERIES',
      '#1e293b',
      '#ffffff',
      '#f59e0b'
    );
    const storageSign = this.createBoxMesh(3.1, 0.72, 0.08, storageSignMat, false, false);
    storageSign.position.set(0, 3.38, -5.4);
    root.add(storageSign);

    // Decorative back retail wall banners flanking storage archway
    const freshBannerMat = this.materials.createSignMaterial(
      'FRESH GROCERIES',
      'DAILY DEALS',
      '#ff6b4a',
      '#ffffff',
      '#fef08a'
    );
    const leftBanner = this.createBoxMesh(3.8, 0.88, 0.08, freshBannerMat, false, false);
    leftBanner.position.set(-5.3, 3.15, -5.42);
    root.add(leftBanner);

    const chilledBannerMat = this.materials.createSignMaterial(
      'CHILLED & DAIRY',
      'FARM FRESH',
      '#0284c7',
      '#ffffff',
      '#bae6fd'
    );
    const rightBanner = this.createBoxMesh(3.8, 0.88, 0.08, chilledBannerMat, false, false);
    rightBanner.position.set(5.3, 3.15, -5.42);
    root.add(rightBanner);

    // South Front Storefront Wall (Z = +10) with huge glass windows flanking the wide 4.0m entrance!
    // Left storefront window bay (X from -9 to -2)
    this.buildStorefrontWindowBay(root, -5.5, 7.0, 10);
    // Right storefront window bay (X from +2 to +9)
    this.buildStorefrontWindowBay(root, 5.5, 7.0, 10);

    // Top fascia header across entire South storefront
    const southHeader = this.createBoxMesh(W + 0.4, 1.15, 0.36, this.materials.wallExterior, false, true);
    southHeader.position.set(0, H - 0.55, 10);
    root.add(southHeader);

    // Exterior roof parapet cap
    const roofParapet = this.createBoxMesh(W + 0.6, 1.3, 0.4, this.materials.wallLowerMint, false, false);
    roofParapet.position.set(0, H + 0.65, 10);
    root.add(roofParapet);

    // Wall colliders
    this.collisions.addBox('wall-west', -9.4, -8.85, -10.3, 10.3);
    this.collisions.addBox('wall-east', 8.85, 9.4, -10.3, 10.3);
    this.collisions.addBox('wall-north', -9.4, 9.4, -10.4, -9.85);
    this.collisions.addBox('partition-west', -9.1, -1.62, -5.82, -5.38);
    this.collisions.addBox('partition-east', 1.62, 9.1, -5.82, -5.38);
    this.collisions.addBox('wall-south-west', -9.3, -2.0, 9.75, 10.25);
    this.collisions.addBox('wall-south-east', 2.0, 9.3, 9.75, 10.25);
  }

  private buildStorefrontWindowBay(root: THREE.Group, centerX: number, width: number, z: number): void {
    // Low knee wall under storefront glass
    const kneeWall = this.createBoxMesh(width, 0.72, 0.28, this.materials.wallLowerMint, false, true);
    kneeWall.position.set(centerX, 0.36, z);
    root.add(kneeWall);

    const sill = this.createBoxMesh(width + 0.04, 0.09, 0.34, this.materials.aluminumFrame, false, true);
    sill.position.set(centerX, 0.75, z);
    root.add(sill);

    // Large glass window pane
    const glass = this.createBoxMesh(width - 0.2, 2.42, 0.05, this.materials.glassStorefront, false, false);
    glass.position.set(centerX, 2.0, z);
    glass.renderOrder = 2;
    root.add(glass);

    // Vertical aluminum mullions
    const mullionOffsets = [-width / 2 + 0.06, -width / 6, width / 6, width / 2 - 0.06];
    for (const ox of mullionOffsets) {
      const mullion = this.createBoxMesh(0.11, 2.52, 0.2, this.materials.aluminumFrame, false, true);
      mullion.position.set(centerX + ox, 2.0, z);
      root.add(mullion);
    }

    // Horizontal transom bar
    const transom = this.createBoxMesh(width, 0.12, 0.22, this.materials.aluminumFrame, false, true);
    transom.position.set(centerX, 3.22, z);
    root.add(transom);
  }

  private buildLightingFixtures(root: THREE.Group): void {
    // 3x4 grid of sleek recessed LED ceiling troffers across retail & storage areas
    const xCoords = [-5.2, 0, 5.2];
    const zCoords = [-7.8, -2.8, 2.0, 6.8];

    for (const x of xCoords) {
      for (const z of zCoords) {
        const fixture = new THREE.Group();
        fixture.position.set(x, 4.14, z);

        const housing = this.createBoxMesh(1.65, 0.1, 0.72, this.materials.lightFixtureFrame, false, false);
        fixture.add(housing);

        const panel = this.createBoxMesh(1.48, 0.04, 0.56, this.materials.lightFixtureEmissive, false, false);
        panel.position.y = -0.05;
        fixture.add(panel);

        root.add(fixture);
      }
    }

    // Hanging aisle overhead signs (double-sided)
    const aisleSpecs = [
      { x: -4.6, title: 'AISLE 1', sub: 'SNACKS & TREATS', bg: '#ea580c' },
      { x: 0.0, title: 'AISLE 2', sub: 'PANTRY & CEREAL', bg: '#0d9488' },
      { x: 4.6, title: 'AISLE 3', sub: 'DRINKS & DAIRY', bg: '#2563eb' },
    ];

    for (const spec of aisleSpecs) {
      const signGroup = new THREE.Group();
      signGroup.position.set(spec.x, 3.35, 2.4);

      const signMat = this.materials.createSignMaterial(spec.title, spec.sub, spec.bg, '#ffffff', '#fef08a');
      const board = this.createBoxMesh(1.85, 0.58, 0.08, signMat, false, false);
      signGroup.add(board);

      // Two chrome suspension rods to ceiling
      for (const rx of [-0.72, 0.72]) {
        const rodGeo = this.trackGeo(new THREE.CylinderGeometry(0.02, 0.02, 0.85, 8));
        const rod = new THREE.Mesh(rodGeo, this.materials.chromeMetal);
        rod.position.set(rx, 0.56, 0);
        signGroup.add(rod);
      }
      root.add(signGroup);
    }
  }

  private buildEntranceDoors(root: THREE.Group, interactables: InteractableDefinition[]): void {
    const entranceGroup = new THREE.Group();
    entranceGroup.name = 'EntranceDoors';
    entranceGroup.position.set(0, 0, 10);

    // Outer heavy aluminum portal header & side tracks
    const topTrack = this.createBoxMesh(4.2, 0.24, 0.34, this.materials.aluminumFrame, false, true);
    topTrack.position.set(0, 3.12, 0);
    entranceGroup.add(topTrack);

    // Automatic sensor box above center of doors
    const sensor = this.createBoxMesh(0.55, 0.12, 0.22, this.materials.darkSteel, false, false);
    sensor.position.set(0, 3.24, -0.15);
    entranceGroup.add(sensor);

    const buildDoorLeaf = (isLeft: boolean): { group: THREE.Group; handleMesh: THREE.Mesh } => {
      const leaf = new THREE.Group();
      const leafW = 1.98;
      const leafH = 2.98;

      // Glass panel
      const glass = this.createBoxMesh(leafW - 0.16, leafH - 0.28, 0.05, this.materials.glassDoor, false, false);
      glass.position.set(0, leafH / 2 + 0.04, 0);
      glass.renderOrder = 3;
      leaf.add(glass);

      // Perimeter aluminum rails
      const topRail = this.createBoxMesh(leafW, 0.12, 0.1, this.materials.aluminumFrame, false, true);
      topRail.position.set(0, leafH - 0.04, 0);
      leaf.add(topRail);

      const bottomKick = this.createBoxMesh(leafW, 0.26, 0.1, this.materials.aluminumFrame, false, true);
      bottomKick.position.set(0, 0.13, 0);
      leaf.add(bottomKick);

      const outerStile = this.createBoxMesh(0.11, leafH, 0.1, this.materials.aluminumFrame, false, true);
      outerStile.position.set(isLeft ? -leafW / 2 + 0.055 : leafW / 2 - 0.055, leafH / 2, 0);
      leaf.add(outerStile);

      const innerStile = this.createBoxMesh(0.09, leafH, 0.1, this.materials.aluminumFrame, false, true);
      innerStile.position.set(isLeft ? leafW / 2 - 0.045 : -leafW / 2 + 0.045, leafH / 2, 0);
      leaf.add(innerStile);

      // Safety visibility stripe across glass
      const decalStripe = this.createBoxMesh(leafW - 0.18, 0.12, 0.06, this.materials.wallAccentCoral, false, false);
      decalStripe.position.set(0, 1.38, 0);
      leaf.add(decalStripe);

      // Chrome vertical handle bars (both sides)
      const handleGeo = this.trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.65, 10));
      const handleMesh = new THREE.Mesh(handleGeo, this.materials.chromeMetal);
      const handleX = isLeft ? leafW / 2 - 0.2 : -leafW / 2 + 0.2;
      handleMesh.position.set(handleX, 1.25, -0.09);
      leaf.add(handleMesh);

      const handleOut = new THREE.Mesh(handleGeo, this.materials.chromeMetal);
      handleOut.position.set(handleX, 1.25, 0.09);
      leaf.add(handleOut);

      return { group: leaf, handleMesh };
    };

    const left = buildDoorLeaf(true);
    left.group.position.set(-1.0, 0, 0);
    entranceGroup.add(left.group);

    const right = buildDoorLeaf(false);
    right.group.position.set(1.0, 0, 0);
    entranceGroup.add(right.group);

    // Invisible unified raycast proxy box over the glass doorway so targeting is effortless
    const doorProxyGeo = this.trackGeo(new THREE.BoxGeometry(4.0, 3.0, 0.45));
    const doorProxyMat = this.trackLocalMat(new THREE.MeshBasicMaterial({ visible: false }));
    const doorProxy = new THREE.Mesh(doorProxyGeo, doorProxyMat);
    doorProxy.position.set(0, 1.5, 0);
    doorProxy.name = 'EntranceDoorsProxy';
    entranceGroup.add(doorProxy);

    root.add(entranceGroup);

    // Closed door collider (disabled when door slides open)
    this.collisions.addBox('entrance-doors', -2.0, 2.0, 9.75, 10.25, true);

    left.group.userData.dynamicTransform = true;
    right.group.userData.dynamicTransform = true;
    this.doorState = {
      manualOpen: false,
      autoSensorOpen: false,
      progress: 0,
      leftDoor: left.group,
      rightDoor: right.group,
    };

    // Register Entrance Doors in reusable InteractionSystem
    interactables.push({
      id: 'entrance-doors',
      name: 'Entrance Glass Doors',
      getActionLabel: () => (this.doorState.manualOpen ? 'Close Doors' : 'Open Doors'),
      maxDistance: 3.6,
      object: entranceGroup,
      highlightMeshes: [left.handleMesh, right.handleMesh, topTrack],
      onInteract: () => {
        this.doorState.manualOpen = !this.doorState.manualOpen;
        return {
          message: this.doorState.manualOpen
            ? 'Entrance Glass Doors latched open — path to sidewalk clear'
            : 'Entrance Glass Doors set to auto-close',
          sound: 'door',
        };
      },
    });

    // Hanging OPEN / CLOSED Door Sign mounted right beside the entrance frame
    const signGroup = new THREE.Group();
    signGroup.position.set(-2.55, 1.85, 9.72);

    const signBoard = this.createBoxMesh(0.76, 0.38, 0.05, this.materials.openSignMat, true, false);
    signGroup.add(signBoard);

    const signFrame = this.createBoxMesh(0.82, 0.44, 0.03, this.materials.darkSteel, false, false);
    signFrame.position.z = 0.02;
    signGroup.add(signFrame);

    // Little chain string up to window bar
    const cordGeo = this.trackGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.4, 6));
    const cord = new THREE.Mesh(cordGeo, this.materials.chromeMetal);
    cord.position.set(0, 0.36, 0);
    signGroup.add(cord);

    root.add(signGroup);

    interactables.push({
      id: 'store-status-sign',
      name: 'Store Open/Closed Sign',
      getActionLabel: () => (this.storeOpenFlag ? 'Flip Sign to Closed' : 'Flip Sign to Open'),
      maxDistance: 3.2,
      object: signGroup,
      highlightMeshes: [signBoard],
      onInteract: () => {
        const nextOpen = !this.storeOpenFlag;
        this.storeOpenFlag = nextOpen;
        this.materials.updateOpenSign(nextOpen);
        this.onToggleStoreStatus?.(nextOpen);
        return {
          message: nextOpen ? 'Store status flipped to OPEN' : 'Store status flipped to CLOSED',
          sound: 'sign',
        };
      },
    });
  }

  private buildGondolaShelves(root: THREE.Group, shelfSlots: ShelfSlotConfig[]): void {
    // 3 double-sided grocery gondola aisles with wide 2.1m clear walkways between them
    const gondolaSpecs: Array<{
      id: string;
      aisleLabel: string;
      x: number;
      z: number;
      trim: THREE.Material;
      categories: ProductCategory[];
    }> = [
      {
        id: 'gondola-1',
        aisleLabel: 'Aisle 1 Shelf',
        x: -4.6,
        z: -0.5,
        trim: this.materials.shelfTrimCoral,
        categories: ['snacks', 'bakery'],
      },
      {
        id: 'gondola-2',
        aisleLabel: 'Aisle 2 Shelf',
        x: 0.0,
        z: -0.5,
        trim: this.materials.shelfTrimTeal,
        categories: ['pantry'],
      },
      {
        id: 'gondola-3',
        aisleLabel: 'Aisle 3 Shelf',
        x: 4.6,
        z: -0.5,
        trim: this.materials.shelfTrimAmber,
        categories: ['beverages', 'snacks'],
      },
    ];

    const shelfLength = 5.4;
    const shelfWidth = 1.22;
    const shelfHeight = 2.02;

    for (const spec of gondolaSpecs) {
      const g = new THREE.Group();
      g.position.set(spec.x, 0, spec.z);

      // Base kick plinth
      const plinth = this.createBoxMesh(shelfWidth - 0.08, 0.16, shelfLength, this.materials.darkSteel, true, true);
      plinth.position.y = 0.08;
      g.add(plinth);

      // Center perforated spine panel
      const spine = this.createBoxMesh(0.1, shelfHeight - 0.16, shelfLength - 0.06, this.materials.shelfBackCream, true, true);
      spine.position.y = 0.16 + (shelfHeight - 0.16) * 0.5;
      g.add(spine);

      // Vertical end caps (North & South rounded-feel display frames)
      for (const ez of [-shelfLength / 2, shelfLength / 2]) {
        const endCap = this.createBoxMesh(shelfWidth + 0.04, shelfHeight, 0.1, this.materials.shelfBodyWhite, true, true);
        endCap.position.set(0, shelfHeight / 2, ez);
        g.add(endCap);

        const endHeader = this.createBoxMesh(shelfWidth + 0.08, 0.18, 0.14, spec.trim, false, false);
        endHeader.position.set(0, shelfHeight + 0.05, ez);
        g.add(endHeader);
      }

      // Top canopy bar
      const topBar = this.createBoxMesh(0.32, 0.12, shelfLength + 0.04, spec.trim, false, false);
      topBar.position.set(0, shelfHeight + 0.04, 0);
      g.add(topBar);

      // 4 tiers of shelves on BOTH left (-X) and right (+X) sides with colorful price-tag rails
      const tierHeights = [0.22, 0.72, 1.22, 1.7];
      for (let tIdx = 0; tIdx < tierHeights.length; tIdx++) {
        const ty = tierHeights[tIdx];
        const board = this.createBoxMesh(shelfWidth, 0.05, shelfLength - 0.1, this.materials.shelfBodyWhite, true, true);
        board.position.y = ty;
        g.add(board);

        // Price rail strips on both outer faces
        for (const side of [-1, 1]) {
          const rail = this.createBoxMesh(0.03, 0.065, shelfLength - 0.1, spec.trim, false, false);
          rail.position.set(side * (shelfWidth / 2 + 0.005), ty, 0);
          g.add(rail);
        }

        // Register 3 functional stocking bays per side on the 3 accessible tiers (y = 0.72, 1.22, 1.70)
        if (tIdx >= 1) {
          const bayZOffsets = [-1.7, 0.0, 1.7];
          const surfaceY = ty + 0.025;
          for (const side of [-1, 1] as const) {
            const sideName = side < 0 ? 'left' : 'right';
            for (let bIdx = 0; bIdx < bayZOffsets.length; bIdx++) {
              shelfSlots.push({
                id: `${spec.id}-${sideName}-t${tIdx}-s${bIdx}`,
                shelfGroupId: spec.id,
                label: `${spec.aisleLabel}`,
                allowedCategories: spec.categories,
                surfacePosition: [spec.x + side * 0.34, surfaceY, spec.z + bayZOffsets[bIdx]],
                facingNormal: [side, 0, 0],
                width: 1.54,
                depth: 0.46,
                clearanceHeight: 0.43,
                maxCapacity: 10,
              });
            }
          }
        }
      }

      root.add(g);
      this.collisions.addCenteredBox(spec.id, spec.x, spec.z, shelfWidth + 0.08, shelfLength + 0.16);
    }
  }

  private buildWallShelvesAndChillers(root: THREE.Group, shelfSlots: ShelfSlotConfig[]): void {
    // West Wall Single-Sided Shelving (X = -8.42, Z from -3.4 to +2.4)
    const wallShelfGroup = new THREE.Group();
    wallShelfGroup.position.set(-8.42, 0, -0.5);

    const len = 5.8;
    const depth = 0.76;
    const height = 2.25;

    const backPanel = this.createBoxMesh(0.08, height, len, this.materials.shelfBackCream, false, true);
    backPanel.position.set(-depth / 2 + 0.04, height / 2, 0);
    wallShelfGroup.add(backPanel);

    const base = this.createBoxMesh(depth, 0.18, len, this.materials.darkSteel, true, true);
    base.position.set(0, 0.09, 0);
    wallShelfGroup.add(base);

    const topCanopy = this.createBoxMesh(depth + 0.12, 0.22, len + 0.08, this.materials.shelfTrimCoral, false, false);
    topCanopy.position.set(0.04, height + 0.08, 0);
    wallShelfGroup.add(topCanopy);

    const westTiers = [0.22, 0.74, 1.26, 1.78];
    for (let tIdx = 0; tIdx < westTiers.length; tIdx++) {
      const ty = westTiers[tIdx];
      const board = this.createBoxMesh(depth, 0.05, len - 0.06, this.materials.shelfBodyWhite, true, true);
      board.position.set(0, ty, 0);
      wallShelfGroup.add(board);

      const rail = this.createBoxMesh(0.03, 0.06, len - 0.06, this.materials.shelfTrimAmber, false, false);
      rail.position.set(depth / 2 + 0.01, ty, 0);
      wallShelfGroup.add(rail);

      if (tIdx >= 1) {
        const bayZ = [-2.25, -0.5, 1.25];
        for (let bIdx = 0; bIdx < bayZ.length; bIdx++) {
          shelfSlots.push({
            id: `west-wall-t${tIdx}-s${bIdx}`,
            shelfGroupId: 'west-wall-shelf',
            label: 'Bakery & Pantry Wall',
            allowedCategories: ['bakery', 'pantry'],
            surfacePosition: [-8.38, ty + 0.025, bayZ[bIdx]],
            facingNormal: [1, 0, 0],
            width: 1.62,
            depth: 0.56,
            clearanceHeight: 0.44,
            maxCapacity: 10,
          });
        }
      }
    }

    root.add(wallShelfGroup);
    this.collisions.addCenteredBox('west-wall-shelf', -8.42, -0.5, depth + 0.12, len + 0.1);

    // East Wall Refrigerated Chiller Display Cases (3 units along X = +8.32)
    const chillerZ = [-2.5, -0.1, 2.3];
    for (let i = 0; i < chillerZ.length; i++) {
      const cg = new THREE.Group();
      cg.position.set(8.32, 0, chillerZ[i]);

      const cw = 0.96;
      const ch = 2.32;
      const cd = 2.15;

      // Outer chiller cabinet
      const back = this.createBoxMesh(0.14, ch, cd, this.materials.chillerBody, true, true);
      back.position.set(cw / 2 - 0.07, ch / 2, 0);
      cg.add(back);

      const bottom = this.createBoxMesh(cw, 0.42, cd, this.materials.chillerBody, true, true);
      bottom.position.set(0, 0.21, 0);
      cg.add(bottom);

      const header = this.createBoxMesh(cw + 0.06, 0.28, cd, this.materials.chillerBody, true, false);
      header.position.set(-0.02, ch - 0.14, 0);
      cg.add(header);

      for (const sz of [-cd / 2 + 0.05, cd / 2 - 0.05]) {
        const sideWall = this.createBoxMesh(cw, ch, 0.1, this.materials.chillerBody, true, true);
        sideWall.position.set(0, ch / 2, sz);
        cg.add(sideWall);
      }

      // Glowing chilled back liner
      const innerBack = this.createBoxMesh(0.04, ch - 0.72, cd - 0.2, this.materials.chillerInterior, false, false);
      innerBack.position.set(cw / 2 - 0.16, 0.42 + (ch - 0.72) * 0.5, 0);
      cg.add(innerBack);

      // Chiller interior shelves + functional chilled stocking slots
      const chillerTiers = [0.82, 1.24, 1.66];
      for (let tIdx = 0; tIdx < chillerTiers.length; tIdx++) {
        const ty = chillerTiers[tIdx];
        const s = this.createBoxMesh(cw - 0.24, 0.04, cd - 0.22, this.materials.shelfBodyWhite, false, true);
        s.position.set(0.02, ty, 0);
        cg.add(s);

        shelfSlots.push({
          id: `chiller-${i}-t${tIdx}`,
          shelfGroupId: `chiller-${i}`,
          label: `Chiller ${i + 1}`,
          allowedCategories: ['dairy', 'beverages'],
          surfacePosition: [8.34, ty + 0.02, chillerZ[i]],
          facingNormal: [-1, 0, 0],
          width: 1.72,
          depth: 0.56,
          clearanceHeight: 0.36,
          maxCapacity: 10,
        });
      }

      // Glass door front + center mullion + chrome handles
      const glass = this.createBoxMesh(0.04, ch - 0.72, cd - 0.2, this.materials.chillerGlass, false, false);
      glass.position.set(-cw / 2 + 0.04, 0.42 + (ch - 0.72) * 0.5, 0);
      glass.renderOrder = 2;
      cg.add(glass);

      const centerBar = this.createBoxMesh(0.06, ch - 0.7, 0.06, this.materials.aluminumFrame, false, false);
      centerBar.position.set(-cw / 2 + 0.03, 0.42 + (ch - 0.7) * 0.5, 0);
      cg.add(centerBar);

      for (const hz of [-0.14, 0.14]) {
        const handleGeo = this.trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.55, 8));
        const handle = new THREE.Mesh(handleGeo, this.materials.chromeMetal);
        handle.position.set(-cw / 2 - 0.04, 1.25, hz);
        cg.add(handle);
      }

      root.add(cg);
      this.collisions.addCenteredBox(`chiller-${i}`, 8.32, chillerZ[i], cw + 0.1, cd + 0.04);
    }
  }

  private buildCheckoutAndCashierArea(root: THREE.Group, interactables: InteractableDefinition[]): void {
    // Positioned cleanly on the left-front of the store with generous customer & cashier walkways
    const checkoutGroup = new THREE.Group();
    checkoutGroup.name = 'CheckoutCounter';
    checkoutGroup.position.set(-5.1, 0, 5.8);

    // 1. Main L-shaped cartoon counter cabinet
    const mainBody = this.createBoxMesh(1.18, 0.9, 3.0, this.materials.checkoutBody, true, true);
    mainBody.position.set(0, 0.45, 0);
    checkoutGroup.add(mainBody);

    const yellowTrim = this.createBoxMesh(1.22, 0.1, 3.04, this.materials.checkoutAccent, false, true);
    yellowTrim.position.set(0, 0.86, 0);
    checkoutGroup.add(yellowTrim);

    const baseKick = this.createBoxMesh(1.1, 0.1, 2.92, this.materials.darkSteel, false, true);
    baseKick.position.set(0, 0.05, 0);
    checkoutGroup.add(baseKick);

    // 2. Textured conveyor belt on top (North half of counter)
    const belt = this.createBoxMesh(0.68, 0.04, 1.58, this.materials.conveyorBelt, false, true);
    belt.position.set(0.14, 0.92, -0.58);
    checkoutGroup.add(belt);

    // Metallic conveyor side rails
    for (const rx of [-0.22, 0.5]) {
      const rail = this.createBoxMesh(0.06, 0.07, 1.62, this.materials.chromeMetal, false, true);
      rail.position.set(rx, 0.935, -0.58);
      checkoutGroup.add(rail);
    }

    // 3. Built-in Barcode Scanner Window
    const scannerFrame = this.createBoxMesh(0.46, 0.05, 0.36, this.materials.darkSteel, false, true);
    scannerFrame.position.set(0.12, 0.92, 0.42);
    checkoutGroup.add(scannerFrame);

    const scannerGlass = this.createBoxMesh(0.32, 0.055, 0.24, this.materials.scannerGlass, false, false);
    scannerGlass.position.set(0.12, 0.925, 0.42);
    checkoutGroup.add(scannerGlass);

    // 4. Stainless Steel Bagging Area (South end)
    const baggingDeck = this.createBoxMesh(1.06, 0.05, 0.78, this.materials.chromeMetal, false, true);
    baggingDeck.position.set(0, 0.92, 1.04);
    checkoutGroup.add(baggingDeck);

    // 5. POS Cashier Monitor & Stand (angled toward cashier on -X side)
    const standPoleGeo = this.trackGeo(new THREE.CylinderGeometry(0.035, 0.045, 0.36, 10));
    const standPole = new THREE.Mesh(standPoleGeo, this.materials.darkSteel);
    standPole.position.set(-0.28, 1.08, 0.38);
    checkoutGroup.add(standPole);

    const monitorGroup = new THREE.Group();
    monitorGroup.position.set(-0.28, 1.32, 0.38);
    monitorGroup.rotation.y = Math.PI / 5;
    monitorGroup.rotation.x = -0.18;

    const monitorCase = this.createBoxMesh(0.48, 0.36, 0.07, this.materials.darkSteel, true, false);
    monitorGroup.add(monitorCase);

    const posScreen = this.createBoxMesh(0.42, 0.3, 0.015, this.materials.posScreenMat, false, false);
    posScreen.position.z = 0.038;
    monitorGroup.add(posScreen);

    // Customer-facing mini price display on back of monitor
    const custDisplay = this.createBoxMesh(0.28, 0.12, 0.02, this.materials.posScreenMat, false, false);
    custDisplay.position.set(0, 0.04, -0.042);
    custDisplay.rotation.y = Math.PI;
    monitorGroup.add(custDisplay);
    checkoutGroup.add(monitorGroup);

    // 6. Cash Drawer (animated sliding tray) & Card Terminal (with status LED)
    const cashDrawerHousing = this.createBoxMesh(0.46, 0.04, 0.44, this.materials.darkSteel, false, true);
    cashDrawerHousing.position.set(-0.26, 0.92, 0.74);
    checkoutGroup.add(cashDrawerHousing);

    const cashDrawer = this.createBoxMesh(0.44, 0.1, 0.4, this.materials.darkSteel, true, true);
    cashDrawer.position.set(-0.26, 0.98, 0.74);
    checkoutGroup.add(cashDrawer);

    const cardTerminal = this.createBoxMesh(0.14, 0.14, 0.2, this.materials.darkSteel, true, false);
    cardTerminal.position.set(0.42, 1.02, 0.42);
    cardTerminal.rotation.z = -0.25;
    checkoutGroup.add(cardTerminal);

    const cardLedMat = this.trackLocalMat(
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        emissive: 0x0284c7,
        emissiveIntensity: 0.55,
        roughness: 0.2,
      })
    );
    const cardScreen = this.createBoxMesh(0.11, 0.02, 0.13, cardLedMat, false, false);
    cardScreen.position.set(0.435, 1.088, 0.42);
    cardScreen.rotation.z = -0.25;
    checkoutGroup.add(cardScreen);

    // 7. Overhead Lane Sign ("LANE 01") on Chrome Pole
    const poleGeo = this.trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 1.85, 10));
    const lanePole = new THREE.Mesh(poleGeo, this.materials.chromeMetal);
    lanePole.position.set(-0.42, 1.82, -1.25);
    checkoutGroup.add(lanePole);

    const laneSignMat = this.materials.createSignMaterial('CHECKOUT', 'LANE 01', '#1d4ed8', '#ffffff', '#fbbf24');
    const laneSign = this.createBoxMesh(0.95, 0.44, 0.1, laneSignMat, true, false);
    laneSign.position.set(-0.42, 2.72, -1.25);
    checkoutGroup.add(laneSign);

    // 8. Cashier Stool in the Cashier Workspace (-X side of counter)
    const stool = new THREE.Group();
    stool.position.set(-1.18, 0, 0.42);

    const baseGeo = this.trackGeo(new THREE.CylinderGeometry(0.26, 0.28, 0.06, 12));
    const stoolBase = new THREE.Mesh(baseGeo, this.materials.darkSteel);
    stoolBase.position.y = 0.03;
    stool.add(stoolBase);

    const stemGeo = this.trackGeo(new THREE.CylinderGeometry(0.035, 0.035, 0.62, 10));
    const stoolStem = new THREE.Mesh(stemGeo, this.materials.chromeMetal);
    stoolStem.position.y = 0.34;
    stool.add(stoolStem);

    const seatGeo = this.trackGeo(new THREE.CylinderGeometry(0.24, 0.22, 0.08, 14));
    const seat = new THREE.Mesh(seatGeo, this.materials.checkoutAccent);
    seat.position.y = 0.67;
    seat.castShadow = true;
    stool.add(seat);

    const backrest = this.createBoxMesh(0.07, 0.28, 0.36, this.materials.checkoutBody, true, false);
    backrest.position.set(-0.22, 0.86, 0);
    stool.add(backrest);

    checkoutGroup.add(stool);

    // Floor anti-fatigue mat in cashier area
    const cashierMat = this.createBoxMesh(0.95, 0.02, 1.65, this.materials.darkSteel, false, true);
    cashierMat.position.set(-1.12, 0.01, 0.35);
    checkoutGroup.add(cashierMat);

    // Checkout impulse candy mini-rack on customer side
    const impulseRack = this.createBoxMesh(0.32, 0.86, 1.0, this.materials.shelfTrimCoral, true, true);
    impulseRack.position.set(0.76, 0.43, -0.45);
    checkoutGroup.add(impulseRack);

    root.add(checkoutGroup);

    // Colliders for checkout counter + stool (unchanged)
    this.collisions.addCenteredBox('checkout-counter', -5.0, 5.8, 1.62, 3.12);
    this.collisions.addCenteredBox('cashier-stool', -6.28, 6.22, 0.6, 0.6);

    // Store checkout hardware references for CheckoutManager (Part 4)
    this.checkoutState.checkoutGroup = checkoutGroup;
    this.checkoutState.highlightMeshes = [monitorCase, yellowTrim];
    cashDrawer.userData.dynamicTransform = true;
    this.checkoutState.cashDrawerMesh = cashDrawer;
    this.checkoutState.cardLedMat = cardLedMat;
    void interactables;
  }

  private buildCartsAndBaskets(root: THREE.Group): void {
    // Shopping Cart Corral (East-Front corner: X from 4.6 to 8.0, Z around 7.5)
    const corralGroup = new THREE.Group();
    corralGroup.position.set(6.2, 0, 7.6);

    // Chrome corral divider rails
    for (const rz of [-0.95, 0.95]) {
      const rail = this.createBoxMesh(3.2, 0.05, 0.05, this.materials.chromeMetal, false, false);
      rail.position.set(0, 0.62, rz);
      corralGroup.add(rail);

      for (const px of [-1.5, 0, 1.5]) {
        const postGeo = this.trackGeo(new THREE.CylinderGeometry(0.03, 0.03, 0.68, 8));
        const post = new THREE.Mesh(postGeo, this.materials.chromeMetal);
        post.position.set(px, 0.34, rz);
        corralGroup.add(post);
      }
    }

    // 4 nested multi-part cartoon Shopping Carts
    for (let i = 0; i < 4; i++) {
      const cart = this.buildShoppingCart();
      cart.position.set(1.05 - i * 0.68, 0, 0);
      cart.rotation.y = Math.PI / 2;
      corralGroup.add(cart);
    }

    root.add(corralGroup);
    this.collisions.addCenteredBox('shopping-carts', 6.2, 7.6, 3.4, 2.05);

    // Shopping Basket Stacks right near entrance (X = 3.25, Z = 8.45)
    const basketArea = new THREE.Group();
    basketArea.position.set(3.35, 0, 8.55);

    // Chrome basket base stand
    const stand = this.createBoxMesh(1.3, 0.08, 0.68, this.materials.chromeMetal, false, true);
    stand.position.y = 0.04;
    basketArea.add(stand);

    // Two neat stacks of 5 colorful shopping baskets (teal & coral)
    for (let stackIdx = 0; stackIdx < 2; stackIdx++) {
      const bx = stackIdx === 0 ? -0.34 : 0.34;
      const mat = stackIdx === 0 ? this.materials.basketTeal : this.materials.basketCoral;
      for (let b = 0; b < 5; b++) {
        const basket = this.buildShoppingBasket(mat);
        basket.position.set(bx, 0.08 + b * 0.13, 0);
        basketArea.add(basket);
      }
    }

    root.add(basketArea);
    this.collisions.addCenteredBox('shopping-baskets', 3.35, 8.55, 1.45, 0.85);
  }

  private buildShoppingCart(): THREE.Group {
    const cart = new THREE.Group();

    // Lower chrome chassis frame
    const chassis = this.createBoxMesh(0.56, 0.05, 0.82, this.materials.chromeMetal, false, true);
    chassis.position.set(0, 0.16, 0);
    cart.add(chassis);

    // 4 rubber caster wheels
    for (const wx of [-0.24, 0.24]) {
      for (const wz of [-0.34, 0.34]) {
        const wheelGeo = this.trackGeo(new THREE.CylinderGeometry(0.065, 0.065, 0.045, 10));
        const wheel = new THREE.Mesh(wheelGeo, this.materials.wheelRubber);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wx, 0.065, wz);
        cart.add(wheel);
      }
    }

    // Rear upright frame legs
    for (const lx of [-0.26, 0.26]) {
      const leg = this.createBoxMesh(0.035, 0.84, 0.035, this.materials.chromeMetal, false, false);
      leg.position.set(lx, 0.56, 0.38);
      leg.rotation.x = 0.12;
      cart.add(leg);
    }

    // Basket body (slanted wireframe-feel perimeter rails + floor tray)
    const basketFloor = this.createBoxMesh(0.54, 0.035, 0.74, this.materials.chromeMetal, true, true);
    basketFloor.position.set(0, 0.52, -0.02);
    cart.add(basketFloor);

    // Basket walls (open-top hollow look with 4 slim side panels)
    const leftWall = this.createBoxMesh(0.03, 0.36, 0.74, this.materials.chromeMetal, true, false);
    leftWall.position.set(-0.27, 0.7, -0.02);
    cart.add(leftWall);

    const rightWall = this.createBoxMesh(0.03, 0.36, 0.74, this.materials.chromeMetal, true, false);
    rightWall.position.set(0.27, 0.7, -0.02);
    cart.add(rightWall);

    const frontWall = this.createBoxMesh(0.56, 0.36, 0.03, this.materials.chromeMetal, true, false);
    frontWall.position.set(0, 0.7, -0.39);
    cart.add(frontWall);

    const childSeat = this.createBoxMesh(0.5, 0.03, 0.22, this.materials.cartHandleRed, false, false);
    childSeat.position.set(0, 0.74, 0.22);
    cart.add(childSeat);

    // Bright red cartoon push handle bar
    const handleGeo = this.trackGeo(new THREE.CylinderGeometry(0.028, 0.028, 0.58, 10));
    const handle = new THREE.Mesh(handleGeo, this.materials.cartHandleRed);
    handle.rotation.z = Math.PI / 2;
    handle.position.set(0, 0.96, 0.44);
    cart.add(handle);

    return cart;
  }

  private buildShoppingBasket(mat: THREE.Material): THREE.Group {
    const g = new THREE.Group();
    const base = this.createBoxMesh(0.48, 0.04, 0.36, mat, true, true);
    base.position.y = 0.02;
    g.add(base);

    const wallH = 0.22;
    const front = this.createBoxMesh(0.52, wallH, 0.03, mat, true, false);
    front.position.set(0, wallH / 2 + 0.02, 0.18);
    g.add(front);

    const back = this.createBoxMesh(0.52, wallH, 0.03, mat, true, false);
    back.position.set(0, wallH / 2 + 0.02, -0.18);
    g.add(back);

    const left = this.createBoxMesh(0.03, wallH, 0.36, mat, true, false);
    left.position.set(-0.25, wallH / 2 + 0.02, 0);
    g.add(left);

    const right = this.createBoxMesh(0.03, wallH, 0.36, mat, true, false);
    right.position.set(0.25, wallH / 2 + 0.02, 0);
    g.add(right);

    // Resting folded handle rim
    const handle = this.createBoxMesh(0.46, 0.025, 0.04, this.materials.darkSteel, false, false);
    handle.position.set(0, wallH + 0.03, 0.15);
    g.add(handle);

    return g;
  }

  private buildStorageArea(root: THREE.Group, warehouseSlots: WarehouseBoxSlotConfig[]): void {
    // Preserve exact Part 1 industrial storage racks in the North Back Room (Z ∈ [-9.8, -6.0])
    const rackSpecs = [
      { id: 'storage-rack-1', label: 'Dairy & Drinks Rack', x: -5.8, z: -9.15, rotY: 0 },
      { id: 'storage-rack-2', label: 'Pantry Rack', x: 0.0, z: -9.15, rotY: 0 },
      { id: 'storage-rack-3', label: 'Bakery & Snacks Rack', x: 5.8, z: -9.15, rotY: 0 },
    ];

    // Assign all 12 products neatly across the 3 racks (2 boxes per product = 24 interactive delivery boxes)
    const rackProductAssignments: string[][] = [
      // Rack 1 (8 slots across levels 0 & 1): Dairy & Beverages
      ['milk', 'milk', 'eggs', 'eggs', 'juice', 'juice', 'water_bottle', 'water_bottle'],
      // Rack 2 (8 slots across levels 0 & 1): Pantry
      ['rice', 'rice', 'cereal', 'cereal', 'canned_food', 'canned_food', 'cooking_oil', 'cooking_oil'],
      // Rack 3 (8 slots across levels 0 & 1): Bakery & Snacks
      ['bread', 'bread', 'chips', 'chips', 'chocolate', 'chocolate', 'biscuits', 'biscuits'],
    ];

    for (let rIdx = 0; rIdx < rackSpecs.length; rIdx++) {
      const spec = rackSpecs[rIdx];
      const rack = new THREE.Group();
      rack.position.set(spec.x, 0, spec.z);
      rack.rotation.y = spec.rotY;

      const rw = 3.4;
      const rh = 2.75;
      const rd = 1.0;

      // 4 blue steel vertical uprights
      for (const ux of [-rw / 2 + 0.06, rw / 2 - 0.06]) {
        for (const uz of [-rd / 2 + 0.06, rd / 2 - 0.06]) {
          const post = this.createBoxMesh(0.09, rh, 0.09, this.materials.rackBlue, true, true);
          post.position.set(ux, rh / 2, uz);
          rack.add(post);
        }
      }

      // 3 levels of orange beams + wooden decking
      const levels = [0.22, 1.18, 2.12];
      const boxOffsetsX = [-1.14, -0.38, 0.38, 1.14];

      for (let lvl = 0; lvl < levels.length; lvl++) {
        const y = levels[lvl];
        for (const bz of [-rd / 2 + 0.05, rd / 2 - 0.05]) {
          const beam = this.createBoxMesh(rw, 0.1, 0.06, this.materials.rackOrange, false, true);
          beam.position.set(0, y, bz);
          rack.add(beam);
        }

        const deck = this.createBoxMesh(rw - 0.14, 0.04, rd - 0.12, this.materials.woodPallet, false, true);
        deck.position.set(0, y + 0.04, 0);
        rack.add(deck);

        if (lvl < 2) {
          // Levels 0 & 1: Register 8 functional interactive Product Delivery Box slots per rack
          const deckTopY = y + 0.06;
          for (let col = 0; col < 4; col++) {
            const assignIdx = lvl * 4 + col;
            const prodId = rackProductAssignments[rIdx][assignIdx];
            const prod = PRODUCT_CATALOG.find((p) => p.id === prodId)!;

            warehouseSlots.push({
              id: `r${rIdx}-l${lvl}-c${col}`,
              initialProductId: prod.id,
              initialQuantity: prod.boxCapacity,
              maxCapacity: prod.boxCapacity,
              position: [spec.x + boxOffsetsX[col], deckTopY, spec.z + 0.06],
              rotationY: 0,
              rackLabel: spec.label,
            });
          }
        } else {
          // Top high reserve level (y = 2.18): decorative sealed reserve cartons
          for (let b = 0; b < boxOffsetsX.length; b++) {
            if (b === 2) continue;
            const bw = 0.56 + (b % 2) * 0.06;
            const bh = 0.44 + (b % 2) * 0.08;
            const box = this.createBoxMesh(bw, bh, 0.6, this.materials.cardboardBox, true, true);
            box.position.set(boxOffsetsX[b], y + 0.06 + bh / 2, 0);
            rack.add(box);
          }
        }
      }

      root.add(rack);
      this.collisions.addCenteredBox(spec.id, spec.x, spec.z, rw + 0.1, rd + 0.12);
    }

    // Wooden delivery pallet with stacked supply boxes on West side of storage room (preserved)
    const palletGroup = new THREE.Group();
    palletGroup.position.set(-7.6, 0, -6.95);

    const palletBase = this.createBoxMesh(1.35, 0.14, 1.35, this.materials.woodPallet, true, true);
    palletBase.position.y = 0.07;
    palletGroup.add(palletBase);

    const pBox1 = this.createBoxMesh(0.58, 0.52, 0.58, this.materials.cardboardBox, true, true);
    pBox1.position.set(-0.32, 0.4, -0.3);
    palletGroup.add(pBox1);

    const pBox2 = this.createBoxMesh(0.6, 0.52, 0.56, this.materials.cardboardBox, true, true);
    pBox2.position.set(0.32, 0.4, -0.28);
    palletGroup.add(pBox2);

    const pBox3 = this.createBoxMesh(0.62, 0.48, 0.62, this.materials.cardboardBox, true, true);
    pBox3.position.set(0.0, 0.38, 0.32);
    palletGroup.add(pBox3);

    const pBoxTop = this.createBoxMesh(0.54, 0.46, 0.54, this.materials.cardboardBox, true, true);
    pBoxTop.position.set(-0.24, 0.89, -0.25);
    pBoxTop.rotation.y = 0.15;
    palletGroup.add(pBoxTop);

    root.add(palletGroup);
    this.collisions.addCenteredBox('storage-pallet', -7.6, -6.95, 1.45, 1.45);
  }
}
