import * as THREE from 'three';
import { formatCategoryList, getProductById, PRODUCT_CATALOG } from '../products/ProductCatalog';
import type { ProductManager } from '../products/ProductManager';
import type { InventoryManager } from '../inventory/InventoryManager';
import type { InteractionSystem } from '../interaction/InteractionSystem';
import type { InteractableDefinition, ShelfSlotConfig } from '../types';

interface ProductInstancePool {
  bodyMesh: THREE.InstancedMesh;
  accentMesh: THREE.InstancedMesh;
  capacity: number;
}

const _dummy = new THREE.Object3D();
const _zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);

/**
 * Functional Shelf & 3D Product Visual System.
 * - Converts existing supermarket gondola shelves, wall shelves, and chillers into stocking slots.
 * - Renders all stocked products via batched InstancedMeshes with neat non-overlapping rows,
 *   flush surface alignment, subtle variation, and zero per-frame allocations.
 */
export class ShelfManager {
  public readonly root = new THREE.Group();

  private configs: ShelfSlotConfig[];
  private inventory: InventoryManager;
  private productManager: ProductManager;

  private pools = new Map<string, ProductInstancePool>();
  private hitMeshes = new Map<string, THREE.Mesh>();
  private slotTagMeshes = new Map<string, THREE.Mesh>();

  private ownedGeometries: THREE.BufferGeometry[] = [];
  private ownedMaterials: THREE.Material[] = [];

  private emptyTagMat: THREE.MeshStandardMaterial;
  private stockedTagMat: THREE.MeshStandardMaterial;
  private proxyMat: THREE.MeshBasicMaterial;
  private tagGeo: THREE.BoxGeometry;

  constructor(
    configs: ShelfSlotConfig[],
    inventory: InventoryManager,
    productManager: ProductManager
  ) {
    this.root.name = 'FunctionalShelfStock';
    this.configs = [...configs];
    this.inventory = inventory;
    this.productManager = productManager;

    this.emptyTagMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.55,
    });
    this.stockedTagMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      roughness: 0.42,
    });
    this.proxyMat = new THREE.MeshBasicMaterial({ visible: false });
    this.tagGeo = new THREE.BoxGeometry(0.018, 0.045, 0.24);
    this.ownedMaterials.push(this.emptyTagMat, this.stockedTagMat, this.proxyMat);
    this.ownedGeometries.push(this.tagGeo);

    for (const cfg of this.configs) {
      this.buildSingleSlotProxy(cfg);
    }
    this.buildProductInstancePools();
    this.rebuildAllShelfVisuals();
  }

  private buildSingleSlotProxy(cfg: ShelfSlotConfig): void {
    const [sx, sy, sz] = cfg.surfacePosition;
    const [nx, , nz] = cfg.facingNormal;
    const isZFacing = Math.abs(nz) > Math.abs(nx);

    // Invisible hit volume spanning the shelf bay above the board surface
    const boxH = Math.min(0.42, cfg.clearanceHeight);
    const hitGeo = isZFacing
      ? new THREE.BoxGeometry(cfg.width, boxH, cfg.depth)
      : new THREE.BoxGeometry(cfg.depth, boxH, cfg.width);
    this.ownedGeometries.push(hitGeo);

    const hitMesh = new THREE.Mesh(hitGeo, this.proxyMat);
    hitMesh.position.set(sx, sy + boxH * 0.5, sz);
    hitMesh.name = `ShelfSlot_${cfg.id}`;
    this.root.add(hitMesh);
    this.hitMeshes.set(cfg.id, hitMesh);

    // Tiny clean shelf-lip price tag marker showing empty (slate) vs stocked (emerald)
    const tag = new THREE.Mesh(this.tagGeo, this.emptyTagMat);
    if (isZFacing) {
      tag.rotation.y = Math.PI / 2;
      tag.position.set(sx, sy - 0.02, sz + nz * (cfg.depth * 0.5 + 0.04));
    } else {
      tag.position.set(sx + nx * (cfg.depth * 0.5 + 0.04), sy - 0.02, sz);
    }
    this.root.add(tag);
    this.slotTagMeshes.set(cfg.id, tag);
  }

  private buildProductInstancePools(): void {
    // Generous pre-allocated instance pool per product (covers up to 160 units of any single SKU)
    const MAX_PER_PRODUCT = 160;

    for (const prod of PRODUCT_CATALOG) {
      const asset = this.productManager.getAsset(prod.id);
      if (!asset) continue;

      const bodyMesh = new THREE.InstancedMesh(
        asset.bodyGeometry,
        asset.bodyMaterial,
        MAX_PER_PRODUCT
      );
      bodyMesh.count = 0;
      bodyMesh.frustumCulled = false;
      bodyMesh.receiveShadow = true;

      const accentMesh = new THREE.InstancedMesh(
        asset.accentGeometry,
        asset.accentMaterial,
        MAX_PER_PRODUCT
      );
      accentMesh.count = 0;
      accentMesh.frustumCulled = false;

      this.root.add(bodyMesh, accentMesh);
      this.pools.set(prod.id, {
        bodyMesh,
        accentMesh,
        capacity: MAX_PER_PRODUCT,
      });
    }
  }

  private buildInteractableForConfig(cfg: ShelfSlotConfig): InteractableDefinition | null {
    const hitMesh = this.hitMeshes.get(cfg.id);
    if (!hitMesh) return null;

    return {
      id: `shelf-${cfg.id}`,
      name: cfg.label,
      getName: () => {
        const state = this.inventory.getShelfSlotState(cfg.id);
        if (state?.productId && state.quantity > 0) {
          const prod = getProductById(state.productId);
          return `${cfg.label} · ${prod?.name ?? state.productId}`;
        }
        return `${cfg.label} (Empty)`;
      },
      getActionLabel: () => {
        const state = this.inventory.getShelfSlotState(cfg.id);
        const carried = this.inventory.getCarriedBox();

        if (carried) {
          const prod = getProductById(carried.productId);
          if (!prod) return 'Restock Shelf';

          if (!cfg.allowedCategories.includes(prod.category)) {
            return `Wrong Shelf (${formatCategoryList(cfg.allowedCategories)} Only)`;
          }
          if (state?.productId && state.quantity > 0 && state.productId !== prod.id) {
            const existing = getProductById(state.productId);
            return `Occupied by ${existing?.name ?? state.productId}`;
          }
          const cap = this.inventory.getEffectiveShelfCapacity(cfg, prod.maxShelfCapacity);
          const cur = state?.quantity ?? 0;
          if (cur >= cap) {
            return `Shelf Full (${cur}/${cap})`;
          }
          const toAdd = Math.min(carried.quantity, cap - cur);
          return `Stock +${toAdd} ${prod.name} (${cur}/${cap})`;
        }

        if (state?.productId && state.quantity > 0) {
          const prod = getProductById(state.productId);
          return `Take 1 ${prod?.name ?? 'Item'} (${state.quantity}/${state.maxCapacity})`;
        }
        return `Empty · Needs ${formatCategoryList(cfg.allowedCategories)}`;
      },
      getDetailText: () => {
        const state = this.inventory.getShelfSlotState(cfg.id);
        if (state?.productId && state.quantity > 0) {
          const prod = getProductById(state.productId);
          return `Stocked: ${state.quantity}/${state.maxCapacity} · $${prod?.sellingPrice.toFixed(2) ?? '0.00'}`;
        }
        return `Accepts: ${formatCategoryList(cfg.allowedCategories)}`;
      },
      maxDistance: 2.85,
      object: hitMesh,
      highlightMeshes: [],
      onInteract: () => {
        const outcome = this.inventory.interactWithShelfSlot(cfg.id);
        if (outcome.ok) {
          this.rebuildAllShelfVisuals();
        }
        return {
          message: outcome.message,
          sound: outcome.sound,
        };
      },
    };
  }

  public addExpansionSlots(slots: ShelfSlotConfig[], interactions: InteractionSystem): void {
    let added = false;
    for (const cfg of slots) {
      if (this.hitMeshes.has(cfg.id)) continue;
      this.configs.push(cfg);
      this.buildSingleSlotProxy(cfg);
      const inter = this.buildInteractableForConfig(cfg);
      if (inter) interactions.register(inter);
      added = true;
    }
    if (added) {
      this.rebuildAllShelfVisuals();
    }
  }

  public getInteractables(): InteractableDefinition[] {
    const list: InteractableDefinition[] = [];
    for (const cfg of this.configs) {
      const inter = this.buildInteractableForConfig(cfg);
      if (inter) list.push(inter);
    }
    return list;
  }

  /**
   * Recomputes exact InstancedMesh matrices for all stocked products across every shelf.
   * Guarantees neat rows, zero overlap, flush shelf surface contact, and instant removal of empty slots.
   */
  public rebuildAllShelfVisuals(): void {
    const counts = new Map<string, number>();
    for (const id of this.pools.keys()) {
      counts.set(id, 0);
    }

    for (const cfg of this.configs) {
      const state = this.inventory.getShelfSlotState(cfg.id);
      const tag = this.slotTagMeshes.get(cfg.id);
      const hasStock = Boolean(state && state.productId && state.quantity > 0);

      if (tag) {
        tag.material = hasStock ? this.stockedTagMat : this.emptyTagMat;
      }

      if (!hasStock || !state || !state.productId) continue;

      const product = getProductById(state.productId);
      const pool = this.pools.get(state.productId);
      if (!product || !pool) continue;

      const [sx, sy, sz] = cfg.surfacePosition;
      const [nx, , nz] = cfg.facingNormal;
      const isZFacing = Math.abs(nz) > Math.abs(nx);
      const [pw, , pd] = product.dimensions;

      // Determine tidy grid dimensions inside shelf bay (front row fills first)
      const maxCap = Math.max(1, state.maxCapacity);
      const usableW = Math.max(0.25, cfg.width - 0.14);
      const usableD = Math.max(0.18, cfg.depth - 0.08);

      const maxColsFit = Math.max(1, Math.floor(usableW / (pw + 0.04)));
      const maxRowsFit = Math.max(1, Math.min(2, Math.floor(usableD / (pd + 0.045))));
      const cols = Math.min(maxColsFit, Math.ceil(maxCap / maxRowsFit));
      const rows = Math.min(maxRowsFit, Math.ceil(maxCap / cols));

      const colSpacing = cols > 1 ? Math.min(pw + 0.08, usableW / cols) : 0;
      const rowSpacing = rows > 1 ? Math.min(pd + 0.08, usableD / rows) : 0;

      // Front label faces outward along facingNormal [nx, 0, nz]
      const baseRotY = Math.atan2(nx, nz);

      const perLayer = Math.max(1, cols * rows);
      const layerHeight = Math.min(product.dimensions[1] * 0.92, cfg.clearanceHeight * 0.42);

      for (let idx = 0; idx < state.quantity; idx++) {
        const currentPoolCount = counts.get(state.productId) || 0;
        if (currentPoolCount >= pool.capacity) break;

        const layer = Math.floor(idx / perLayer);
        const inLayerIdx = idx % perLayer;
        const row = Math.floor(inLayerIdx / cols);
        const col = inLayerIdx % cols;

        const spanOffset = cols > 1 ? (col - (cols - 1) * 0.5) * colSpacing : 0;
        const depthBias = rows > 1 ? (0.5 - row) * rowSpacing : 0.04;
        const xOffset = isZFacing ? spanOffset : nx * depthBias;
        const zOffset = isZFacing ? nz * depthBias : spanOffset;
        const yOffset = layer * layerHeight;

        // Deterministic subtle rotation & tiny scale variation so products feel handcrafted
        const seed = idx * 17 + cfg.id.length * 31;
        const jitterRot = ((seed % 7) - 3) * 0.018;
        const jitterScale = 0.985 + (seed % 4) * 0.01;

        _dummy.position.set(sx + xOffset, sy + yOffset, sz + zOffset);
        _dummy.rotation.set(0, baseRotY + jitterRot, 0);
        _dummy.scale.set(jitterScale, jitterScale, jitterScale);
        _dummy.updateMatrix();

        pool.bodyMesh.setMatrixAt(currentPoolCount, _dummy.matrix);
        pool.accentMesh.setMatrixAt(currentPoolCount, _dummy.matrix);
        counts.set(state.productId, currentPoolCount + 1);
      }
    }

    // Finalize instance counts and zero unused slots cleanly
    for (const [productId, pool] of this.pools.entries()) {
      const used = counts.get(productId) || 0;
      for (let i = used; i < pool.bodyMesh.count; i++) {
        pool.bodyMesh.setMatrixAt(i, _zeroMatrix);
        pool.accentMesh.setMatrixAt(i, _zeroMatrix);
      }
      pool.bodyMesh.count = used;
      pool.accentMesh.count = used;
      pool.bodyMesh.instanceMatrix.needsUpdate = true;
      pool.accentMesh.instanceMatrix.needsUpdate = true;
    }
  }

  public dispose(): void {
    for (const pool of this.pools.values()) {
      pool.bodyMesh.dispose();
      pool.accentMesh.dispose();
    }
    for (const geo of this.ownedGeometries) geo.dispose();
    for (const mat of this.ownedMaterials) mat.dispose();
    this.pools.clear();
    this.hitMeshes.clear();
    this.slotTagMeshes.clear();
    this.ownedGeometries = [];
    this.ownedMaterials = [];
  }
}
