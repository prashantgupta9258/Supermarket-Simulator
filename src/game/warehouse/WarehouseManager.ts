import * as THREE from 'three';
import { getProductById, PRODUCT_CATEGORIES } from '../products/ProductCatalog';
import type { ProductManager } from '../products/ProductManager';
import type { InventoryManager } from '../inventory/InventoryManager';
import type { InteractionSystem } from '../interaction/InteractionSystem';
import type { InteractableDefinition, WarehouseBoxSlotConfig } from '../types';

interface BoxVisualEntry {
  config: WarehouseBoxSlotConfig;
  group: THREE.Group;
  boxGroup: THREE.Group;
  emptyMarker: THREE.Mesh;
  labelCanvas: HTMLCanvasElement;
  labelTexture: THREE.CanvasTexture;
  sideMaterial: THREE.MeshStandardMaterial;
  topTapeMaterial: THREE.MeshStandardMaterial;
  hitProxy: THREE.Mesh;
}

const _carryTargetPos = new THREE.Vector3();
const _carryRight = new THREE.Vector3();
const _carryUp = new THREE.Vector3();
const _carryForward = new THREE.Vector3();

/**
 * Manages interactive 3D Warehouse Delivery Boxes on the storage racks
 * and the smooth first-person Carried Box view-model attached to the player camera.
 */
export class WarehouseManager {
  public readonly root = new THREE.Group();
  public readonly carriedGroup = new THREE.Group();

  private inventory: InventoryManager;
  private productManager: ProductManager;
  private maxAnisotropy: number;

  private boxEntries = new Map<string, BoxVisualEntry>();
  private sharedGeometries: THREE.BufferGeometry[] = [];
  private sharedMaterials: THREE.Material[] = [];
  private ownedTextures: THREE.Texture[] = [];

  private bodyGeo!: THREE.BoxGeometry;
  private tapeGeo!: THREE.BoxGeometry;
  private emptyFrameGeo!: THREE.BoxGeometry;
  private proxyGeo!: THREE.BoxGeometry;
  private emptyMarkerMat!: THREE.MeshStandardMaterial;
  private proxyMat!: THREE.MeshBasicMaterial;
  private cardboardBaseMat!: THREE.MeshStandardMaterial;

  // Carried box view-model state
  private carriedLabelCanvas: HTMLCanvasElement;
  private carriedLabelTexture: THREE.CanvasTexture;
  private carriedSideMat: THREE.MeshStandardMaterial;
  private carriedTapeMat: THREE.MeshStandardMaterial;
  private lastCarriedKey = '';
  private carriedSwayTimer = 0;

  constructor(
    configs: WarehouseBoxSlotConfig[],
    inventory: InventoryManager,
    productManager: ProductManager,
    maxAnisotropy: number
  ) {
    this.root.name = 'WarehouseDeliveryBoxes';
    this.carriedGroup.name = 'CarriedBoxViewModel';
    this.inventory = inventory;
    this.productManager = productManager;
    this.maxAnisotropy = Math.min(maxAnisotropy, 8);

    // Build shared box geometries (bottom anchored at y = 0)
    const boxW = 0.56;
    const boxH = 0.44;
    const boxD = 0.56;

    this.bodyGeo = new THREE.BoxGeometry(boxW, boxH, boxD);
    this.bodyGeo.translate(0, boxH / 2, 0);
    this.sharedGeometries.push(this.bodyGeo);

    this.tapeGeo = new THREE.BoxGeometry(boxW * 0.22, 0.014, boxD + 0.008);
    this.tapeGeo.translate(0, boxH + 0.007, 0);
    this.sharedGeometries.push(this.tapeGeo);

    this.emptyFrameGeo = new THREE.BoxGeometry(boxW * 0.94, 0.03, boxD * 0.94);
    this.emptyFrameGeo.translate(0, 0.015, 0);
    this.sharedGeometries.push(this.emptyFrameGeo);

    this.proxyGeo = new THREE.BoxGeometry(boxW + 0.08, boxH + 0.12, boxD + 0.08);
    this.proxyGeo.translate(0, (boxH + 0.12) / 2, 0);
    this.sharedGeometries.push(this.proxyGeo);

    this.emptyMarkerMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.5,
      transparent: true,
      opacity: 0.48,
    });
    this.proxyMat = new THREE.MeshBasicMaterial({ visible: false });
    this.cardboardBaseMat = new THREE.MeshStandardMaterial({
      color: 0xd4a36a,
      roughness: 0.82,
      metalness: 0,
    });
    this.sharedMaterials.push(this.emptyMarkerMat, this.proxyMat, this.cardboardBaseMat);

    // Create each rack slot's visual box + empty storage pad
    for (const cfg of configs) {
      this.createBoxVisualEntry(cfg);
    }

    // Build first-person Carried Box ViewModel (compact lower-right so it never blocks crosshair!)
    const carryW = 0.34;
    const carryH = 0.26;
    const carryD = 0.34;
    const carryGeo = new THREE.BoxGeometry(carryW, carryH, carryD);
    const carryTapeGeo = new THREE.BoxGeometry(carryW * 0.22, 0.01, carryD + 0.006);
    carryTapeGeo.translate(0, carryH * 0.5 + 0.005, 0);
    this.sharedGeometries.push(carryGeo, carryTapeGeo);

    this.carriedLabelCanvas = document.createElement('canvas');
    this.carriedLabelCanvas.width = 256;
    this.carriedLabelCanvas.height = 256;
    this.carriedLabelTexture = new THREE.CanvasTexture(this.carriedLabelCanvas);
    this.carriedLabelTexture.colorSpace = THREE.SRGBColorSpace;
    this.carriedLabelTexture.anisotropy = this.maxAnisotropy;
    this.ownedTextures.push(this.carriedLabelTexture);

    const carriedLabelMat = new THREE.MeshStandardMaterial({
      map: this.carriedLabelTexture,
      roughness: 0.62,
      metalness: 0.02,
    });
    this.carriedSideMat = new THREE.MeshStandardMaterial({
      color: 0xc9965c,
      roughness: 0.78,
    });
    this.carriedTapeMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      roughness: 0.45,
    });
    this.sharedMaterials.push(carriedLabelMat, this.carriedSideMat, this.carriedTapeMat);

    const carriedMesh = new THREE.Mesh(carryGeo, [
      this.carriedSideMat,
      this.carriedSideMat,
      carriedLabelMat, // top label visible when looking slightly down
      this.carriedSideMat,
      carriedLabelMat,
      carriedLabelMat, // rear face facing player camera!
    ]);
    carriedMesh.renderOrder = 4;
    const carriedTape = new THREE.Mesh(carryTapeGeo, this.carriedTapeMat);
    carriedTape.renderOrder = 4;

    this.carriedGroup.add(carriedMesh, carriedTape);
    this.carriedGroup.visible = false;

    this.syncAllVisuals();
  }

  private createBoxVisualEntry(cfg: WarehouseBoxSlotConfig): BoxVisualEntry {
    const group = new THREE.Group();
    group.position.set(...cfg.position);
    group.rotation.y = cfg.rotationY;

    const labelCanvas = document.createElement('canvas');
    labelCanvas.width = 256;
    labelCanvas.height = 256;
    const labelTexture = new THREE.CanvasTexture(labelCanvas);
    labelTexture.colorSpace = THREE.SRGBColorSpace;
    labelTexture.anisotropy = this.maxAnisotropy;
    this.ownedTextures.push(labelTexture);

    const labelMat = new THREE.MeshStandardMaterial({
      map: labelTexture,
      roughness: 0.65,
      metalness: 0.02,
    });
    const sideMat = new THREE.MeshStandardMaterial({
      color: 0xc9965c,
      roughness: 0.8,
      metalness: 0.02,
    });
    const topTapeMat = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      roughness: 0.45,
    });
    this.sharedMaterials.push(labelMat, sideMat, topTapeMat);

    const boxGroup = new THREE.Group();
    const bodyMesh = new THREE.Mesh(this.bodyGeo, [
      sideMat,
      sideMat,
      this.cardboardBaseMat,
      this.cardboardBaseMat,
      labelMat,
      labelMat,
    ]);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    boxGroup.add(bodyMesh);

    const tapeMesh = new THREE.Mesh(this.tapeGeo, topTapeMat);
    boxGroup.add(tapeMesh);
    group.add(boxGroup);

    const emptyMarker = new THREE.Mesh(this.emptyFrameGeo, this.emptyMarkerMat);
    emptyMarker.visible = false;
    group.add(emptyMarker);

    const hitProxy = new THREE.Mesh(this.proxyGeo, this.proxyMat);
    group.add(hitProxy);

    this.root.add(group);
    const entry: BoxVisualEntry = {
      config: cfg,
      group,
      boxGroup,
      emptyMarker,
      labelCanvas,
      labelTexture,
      sideMaterial: sideMat,
      topTapeMaterial: topTapeMat,
      hitProxy,
    };
    this.boxEntries.set(cfg.id, entry);
    return entry;
  }

  private buildInteractableForEntry(entry: BoxVisualEntry): InteractableDefinition {
    const boxId = entry.config.id;
    return {
      id: `warehouse-${boxId}`,
      name: entry.config.rackLabel,
      getName: () => {
        const state = this.inventory.getWarehouseBoxState(boxId);
        if (state?.productId && state.quantity > 0) {
          const prod = getProductById(state.productId);
          return `${prod?.name ?? state.productId} Delivery Box`;
        }
        return 'Empty Warehouse Slot';
      },
      getActionLabel: () => {
        const state = this.inventory.getWarehouseBoxState(boxId);
        const carried = this.inventory.getCarriedBox();

        if (!carried) {
          if (state?.productId && state.quantity > 0) {
            return `Pick Up Box (${state.quantity}/${state.maxCapacity})`;
          }
          return 'Empty Slot';
        }

        const carriedProd = getProductById(carried.productId);
        if (!state?.productId || state.quantity <= 0) {
          return `Store ${carriedProd?.name ?? 'Box'} Here`;
        }
        if (state.productId === carried.productId && state.quantity < state.maxCapacity) {
          return `Merge ${carriedProd?.name ?? 'Items'} Into Box`;
        }
        return 'Hands Full — Find Empty Slot';
      },
      getDetailText: () => {
        const state = this.inventory.getWarehouseBoxState(boxId);
        if (state?.productId && state.quantity > 0) {
          const prod = getProductById(state.productId);
          const cat = prod ? PRODUCT_CATEGORIES[prod.category].label : '';
          return `${cat} · Qty ${state.quantity}/${state.maxCapacity}`;
        }
        return entry.config.rackLabel;
      },
      maxDistance: 3.1,
      object: entry.group,
      highlightMeshes: [],
      onInteract: () => {
        const outcome = this.inventory.interactWithWarehouseSlot(boxId);
        this.syncAllVisuals();
        return {
          message: outcome.message,
          sound: outcome.sound,
        };
      },
    };
  }

  public addExpansionSlots(
    slots: WarehouseBoxSlotConfig[],
    interactions: InteractionSystem
  ): void {
    let added = false;
    for (const cfg of slots) {
      if (this.boxEntries.has(cfg.id)) continue;
      const entry = this.createBoxVisualEntry(cfg);
      interactions.register(this.buildInteractableForEntry(entry));
      added = true;
    }
    if (added) {
      this.syncAllVisuals();
    }
  }

  public getInteractables(): InteractableDefinition[] {
    const list: InteractableDefinition[] = [];
    for (const entry of this.boxEntries.values()) {
      list.push(this.buildInteractableForEntry(entry));
    }
    return list;
  }

  public syncAllVisuals(): void {
    for (const [id, entry] of this.boxEntries.entries()) {
      const state = this.inventory.getWarehouseBoxState(id);
      const hasProduct = Boolean(state && state.productId && state.quantity > 0);

      entry.boxGroup.visible = hasProduct;
      entry.emptyMarker.visible = !hasProduct;

      if (hasProduct && state && state.productId) {
        const product = getProductById(state.productId);
        if (product) {
          const catColor = PRODUCT_CATEGORIES[product.category].boxColor;
          entry.topTapeMaterial.color.set(catColor);
          // Warm cardboard gently tinted toward category color
          entry.sideMaterial.color.set('#d4a36a').lerp(new THREE.Color(catColor), 0.16);
          this.productManager.drawDeliveryBoxCanvas(
            entry.labelCanvas,
            product,
            state.quantity,
            state.maxCapacity
          );
          entry.labelTexture.needsUpdate = true;
        }
      }
    }

    // Update carried box visual
    const carried = this.inventory.getCarriedBox();
    if (!carried || carried.quantity <= 0) {
      this.carriedGroup.visible = false;
      this.lastCarriedKey = '';
      return;
    }

    this.carriedGroup.visible = true;
    const key = `${carried.productId}:${carried.quantity}/${carried.maxQuantity}`;
    if (key !== this.lastCarriedKey) {
      this.lastCarriedKey = key;
      const product = getProductById(carried.productId);
      if (product) {
        const catColor = PRODUCT_CATEGORIES[product.category].boxColor;
        this.carriedTapeMat.color.set(catColor);
        this.carriedSideMat.color.set('#d4a36a').lerp(new THREE.Color(catColor), 0.2);
        this.productManager.drawDeliveryBoxCanvas(
          this.carriedLabelCanvas,
          product,
          carried.quantity,
          carried.maxQuantity
        );
        this.carriedLabelTexture.needsUpdate = true;
      }
    }
  }

  /**
   * Smoothly positions the carried box in the lower-right foreground of the camera
   * with subtle walking sway and zero center-view occlusion.
   */
  public updateCarriedBox(camera: THREE.Camera, dt: number, isMoving: boolean, isSprinting: boolean): void {
    if (!this.carriedGroup.visible) return;

    if (isMoving) {
      this.carriedSwayTimer += dt * (isSprinting ? 11.5 : 7.5);
    } else {
      this.carriedSwayTimer += dt * 1.4;
    }

    const swayX = isMoving ? Math.cos(this.carriedSwayTimer * 0.5) * 0.016 : 0;
    const swayY = isMoving
      ? Math.abs(Math.sin(this.carriedSwayTimer)) * 0.018
      : Math.sin(this.carriedSwayTimer) * 0.004;

    camera.updateMatrixWorld();
    _carryForward.set(0, 0, -1).applyQuaternion(camera.quaternion);
    _carryRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
    _carryUp.set(0, 1, 0).applyQuaternion(camera.quaternion);

    // Lower-right offset: clearly visible in hands without blocking the reticle or shelves
    _carryTargetPos
      .copy(camera.position)
      .addScaledVector(_carryForward, 0.66)
      .addScaledVector(_carryRight, 0.34 + swayX)
      .addScaledVector(_carryUp, -0.33 + swayY);

    if (this.carriedGroup.position.lengthSq() < 0.001) {
      this.carriedGroup.position.copy(_carryTargetPos);
      this.carriedGroup.quaternion.copy(camera.quaternion);
    } else {
      const alpha = 1 - Math.exp(-18 * Math.min(dt, 0.05));
      this.carriedGroup.position.lerp(_carryTargetPos, alpha);
      this.carriedGroup.quaternion.slerp(camera.quaternion, alpha);
    }
  }

  public dispose(): void {
    for (const geo of this.sharedGeometries) geo.dispose();
    for (const mat of this.sharedMaterials) mat.dispose();
    for (const tex of this.ownedTextures) tex.dispose();
    this.sharedGeometries = [];
    this.sharedMaterials = [];
    this.ownedTextures = [];
    this.boxEntries.clear();
  }
}
