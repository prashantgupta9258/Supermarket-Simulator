import * as THREE from 'three';
import { getProductById, PRODUCT_CATALOG } from '../products/ProductCatalog';
import type { InventoryManager } from '../inventory/InventoryManager';
import type { CollisionSystem } from '../world/CollisionSystem';
import type { CustomerNavigation, NavPoint } from './CustomerNavigation';
import type { CustomerRig } from './CustomerFactory';
import { CustomerAnimator } from './CustomerAnimator';
import type {
  CustomerBasketItem,
  CustomerState,
  DifficultyLevel,
  ShelfSlotConfig,
  ShoppingListItem,
} from '../types';

const _posScratch = new THREE.Vector3();

function wrapAngleDiff(current: number, target: number): number {
  let diff = (target - current + Math.PI) % (Math.PI * 2);
  if (diff < 0) diff += Math.PI * 2;
  return diff - Math.PI;
}

export const CUSTOMER_STATE_LABELS: Record<CustomerState, string> = {
  ENTERING: 'Entering Store',
  WALKING_TO_AISLE: 'Walking to Aisle',
  SEARCHING_FOR_PRODUCT: 'Searching Shelf',
  PICKING_PRODUCT: 'Picking Product',
  WALKING_TO_NEXT_PRODUCT: 'Next Item',
  GOING_TO_CHECKOUT: 'Heading to Checkout',
  WAITING_IN_QUEUE: 'Waiting in Queue',
  LEAVING: 'Leaving Store',
  EXITED: 'Exited',
};

export interface CustomerUpdateContext {
  dt: number;
  playerPos: THREE.Vector3;
  otherCustomers: CustomerAI[];
  shelfConfigs: ShelfSlotConfig[];
  queueIndex: number;
  requestJoinQueue: (customerId: string) => number;
  leaveQueue: (customerId: string) => void;
}

/**
 * Finite-State Machine AI agent for an individual 3D supermarket customer.
 * Integrates directly with InventoryManager.consumeFromShelf without duplicating inventory.
 */
export class CustomerAI {
  public readonly id: string;
  public readonly rig: CustomerRig;
  public readonly loyaltyProfileId: string | null;
  public readonly loyaltyLevel: number;
  public state: CustomerState = 'ENTERING';
  public readonly position = new THREE.Vector3();
  public yaw = 0;

  private navigation: CustomerNavigation;
  private inventory: InventoryManager;
  private collisions: CollisionSystem;
  private animator = new CustomerAnimator();

  private shoppingList: ShoppingListItem[];
  private currentItemIndex = 0;
  private targetSlotId: string | null = null;
  private targetFacingYaw = 0;
  private triedSlotsForCurrentItem = new Set<string>();

  private path: NavPoint[] = [];
  private pathIndex = 0;
  private stateTimer = 0;
  private walkSpeed = 1.65;
  private exitSide: 'west' | 'east';

  // Anti-stuck safeguard
  private lastProgressPos = new THREE.Vector3();
  private stuckTimer = 0;

  constructor(
    id: string,
    rig: CustomerRig,
    spawnPoint: NavPoint,
    exitSide: 'west' | 'east',
    shoppingList: ShoppingListItem[],
    navigation: CustomerNavigation,
    inventory: InventoryManager,
    collisions: CollisionSystem,
    difficulty: DifficultyLevel,
    speedMultiplier = 1.0,
    loyaltyProfileId: string | null = null,
    loyaltyLevel = 0
  ) {
    this.id = id;
    this.rig = rig;
    this.loyaltyProfileId = loyaltyProfileId;
    this.loyaltyLevel = Math.max(0, Math.min(4, Math.floor(loyaltyLevel)));
    this.exitSide = exitSide;
    this.shoppingList = shoppingList;
    this.navigation = navigation;
    this.inventory = inventory;
    this.collisions = collisions;

    const clampedMult = Math.max(0.85, Math.min(1.4, speedMultiplier));
    this.walkSpeed = (1.48 + Math.random() * 0.38) * clampedMult;
    void difficulty;

    this.position.set(spawnPoint.x, 0, spawnPoint.z);
    this.lastProgressPos.copy(this.position);

    // Begin ENTERING: route from exterior sidewalk through entrance doors into lobby
    const entryGoal = this.navigation.getEntranceInteriorPoint();
    this.setPathTo(entryGoal);
    if (this.path.length > 0) {
      this.yaw = Math.atan2(this.path[0].x - this.position.x, this.path[0].z - this.position.z);
    }

    this.rig.root.position.copy(this.position);
    this.rig.root.rotation.y = this.yaw;
  }

  public static generateShoppingList(
    inventory: InventoryManager,
    difficulty: DifficultyLevel,
    extraBasketItemChance = 0
  ): ShoppingListItem[] {
    const minTypes = 2;
    const maxTypes = difficulty === 'relaxed' ? 3 : difficulty === 'busy' ? 5 : 4;
    let typeCount = minTypes + Math.floor(Math.random() * (maxTypes - minTypes + 1));
    if (extraBasketItemChance > 0 && Math.random() < extraBasketItemChance) {
      typeCount = Math.min(6, typeCount + 1);
    }

    // Discover products currently stocked on shelves so customers find real stock often,
    // while still mixing in unstocked catalog products to exercise fallback searching!
    const stockedIds = new Set<string>();
    for (const s of inventory.getAllShelfStates()) {
      if (s.productId && s.quantity > 0) {
        stockedIds.add(s.productId);
      }
    }

    const stockedPool = PRODUCT_CATALOG.filter((p) => stockedIds.has(p.id));
    const otherPool = PRODUCT_CATALOG.filter((p) => !stockedIds.has(p.id));

    const shuffle = <T,>(arr: T[]): T[] => {
      const copy = [...arr];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    };

    const chosenIds: string[] = [];
    const shuffledStocked = shuffle(stockedPool);
    const shuffledOther = shuffle(otherPool);

    // Pick mostly from stocked items when available, plus 1 random catalog item for realism
    for (const p of shuffledStocked) {
      if (chosenIds.length >= Math.max(1, typeCount - 1)) break;
      chosenIds.push(p.id);
    }
    for (const p of shuffledOther) {
      if (chosenIds.length >= typeCount) break;
      if (!chosenIds.includes(p.id)) chosenIds.push(p.id);
    }
    for (const p of shuffledStocked) {
      if (chosenIds.length >= typeCount) break;
      if (!chosenIds.includes(p.id)) chosenIds.push(p.id);
    }

    return chosenIds.map((productId) => ({
      productId,
      requestedQty: 1 + Math.floor(Math.random() * 2), // 1-2 per item
      collectedQty: 0,
      unavailable: false,
    }));
  }

  public getBasketItems(): CustomerBasketItem[] {
    const items: CustomerBasketItem[] = [];
    for (const entry of this.shoppingList) {
      if (entry.collectedQty > 0) {
        items.push({ productId: entry.productId, quantity: entry.collectedQty });
      }
    }
    return items;
  }

  public getCollectedCount(): number {
    let total = 0;
    for (const entry of this.shoppingList) total += entry.collectedQty;
    return total;
  }

  public getRequestedCount(): number {
    let total = 0;
    for (const entry of this.shoppingList) total += entry.requestedQty;
    return total;
  }

  public getBasketTotalValue(): number {
    let total = 0;
    for (const entry of this.shoppingList) {
      if (entry.collectedQty > 0) {
        const p = getProductById(entry.productId);
        if (p) total += p.sellingPrice * entry.collectedQty;
      }
    }
    return total;
  }

  public getInspectSummary(): { name: string; actionLabel: string; detailText: string } {
    const collected = this.getCollectedCount();
    const requested = this.getRequestedCount();
    const stateLabel = CUSTOMER_STATE_LABELS[this.state];
    const doneItems = this.shoppingList.filter(
      (i) => i.collectedQty >= i.requestedQty || i.unavailable
    ).length;

    const tierTag =
      this.loyaltyLevel >= 4
        ? ' · VIP'
        : this.loyaltyLevel === 3
          ? ' · Gold'
          : this.loyaltyLevel === 2
            ? ' · Silver'
            : this.loyaltyLevel === 1
              ? ' · Regular'
              : '';

    return {
      name: `${this.rig.appearance.name}${tierTag}`,
      actionLabel: `${stateLabel} · ${collected} item${collected === 1 ? '' : 's'} in ${
        this.rig.appearance.usesTrolley ? 'trolley' : 'basket'
      }`,
      detailText: `Shopping List: ${doneItems}/${this.shoppingList.length} stops (${collected}/${requested} qty)`,
    };
  }

  /**
   * Returns true once the customer has settled at their assigned checkout queue slot.
   */
  public isSettledAtQueueSlot(slotIdx: number): boolean {
    if (this.state !== 'WAITING_IN_QUEUE' || slotIdx < 0) return false;
    const slotTransform = this.navigation.getQueueSlot(slotIdx);
    const dist = Math.hypot(
      slotTransform.x - this.position.x,
      slotTransform.z - this.position.z
    );
    return dist <= 0.45;
  }

  /**
   * Releases customer cleanly from the checkout queue after completed payment or explicit cancellation.
   */
  public releaseFromCheckout(leaveQueue: (id: string) => void): void {
    if (this.state === 'WAITING_IN_QUEUE' || this.state === 'GOING_TO_CHECKOUT') {
      leaveQueue(this.id);
      this.transitionToLeaving();
    }
  }

  public update(ctx: CustomerUpdateContext): void {
    if (this.state === 'EXITED') return;

    const dt = Math.min(ctx.dt, 0.05);
    let actualSpeed = 0;
    let turnRate = 0;

    switch (this.state) {
      case 'ENTERING': {
        const res = this.followPath(dt, ctx.playerPos, ctx.otherCustomers, true);
        actualSpeed = res.speed;
        turnRate = res.turnRate;
        if (res.arrived) {
          this.selectNextProductDestination(ctx.shelfConfigs, 'WALKING_TO_AISLE', ctx);
        }
        break;
      }

      case 'WALKING_TO_AISLE':
      case 'WALKING_TO_NEXT_PRODUCT': {
        const res = this.followPath(dt, ctx.playerPos, ctx.otherCustomers, false);
        actualSpeed = res.speed;
        turnRate = res.turnRate;
        if (res.arrived) {
          this.state = 'SEARCHING_FOR_PRODUCT';
          this.stateTimer = 1.0 + Math.random() * 0.7;
        }
        break;
      }

      case 'SEARCHING_FOR_PRODUCT': {
        turnRate = this.rotateToward(this.targetFacingYaw, dt, 7.5);
        this.stateTimer -= dt;

        if (this.stateTimer <= 0) {
          const item = this.shoppingList[this.currentItemIndex];
          if (!item) {
            this.finishShoppingOrLeave(ctx);
            break;
          }

          // Check actual live shelf quantity at target slot
          const slotState = this.targetSlotId
            ? this.inventory.getShelfSlotState(this.targetSlotId)
            : undefined;

          if (
            this.targetSlotId &&
            slotState &&
            slotState.productId === item.productId &&
            slotState.quantity > 0
          ) {
            this.state = 'PICKING_PRODUCT';
            this.stateTimer = 0.85;
            this.animator.resetPickupAnimation();
          } else {
            // Product unavailable at this slot -> search another stocked slot for same product
            if (this.targetSlotId) {
              this.triedSlotsForCurrentItem.add(this.targetSlotId);
            }
            const altSlot = this.findBestSlotForProduct(
              item.productId,
              ctx.shelfConfigs,
              true
            );
            if (altSlot) {
              this.routeToShelfSlot(altSlot, 'WALKING_TO_NEXT_PRODUCT');
            } else {
              // No stock available anywhere in store -> mark unavailable & move to next list item
              item.unavailable = true;
              this.currentItemIndex += 1;
              this.triedSlotsForCurrentItem.clear();
              this.selectNextProductDestination(
                ctx.shelfConfigs,
                'WALKING_TO_NEXT_PRODUCT',
                ctx
              );
            }
          }
        }
        break;
      }

      case 'PICKING_PRODUCT': {
        turnRate = this.rotateToward(this.targetFacingYaw, dt, 7.5);
        this.stateTimer -= dt;

        if (this.stateTimer <= 0) {
          const item = this.shoppingList[this.currentItemIndex];
          if (item && this.targetSlotId) {
            const needed = Math.max(0, item.requestedQty - item.collectedQty);
            if (needed > 0) {
              const slotState = this.inventory.getShelfSlotState(this.targetSlotId);
              if (slotState && slotState.productId === item.productId && slotState.quantity > 0) {
                const consumed = this.inventory.consumeFromShelf(this.targetSlotId, needed);
                if (consumed && consumed.taken > 0) {
                  item.collectedQty += consumed.taken;
                  this.rig.syncBasketVisuals(this.getBasketItems());
                }
              }
            }
          }

          // If still need more of this product (shelf had partial qty), check another slot; else next item
          if (item && item.collectedQty < item.requestedQty) {
            if (this.targetSlotId) this.triedSlotsForCurrentItem.add(this.targetSlotId);
            const anotherSlot = this.findBestSlotForProduct(
              item.productId,
              ctx.shelfConfigs,
              true
            );
            if (anotherSlot) {
              this.routeToShelfSlot(anotherSlot, 'WALKING_TO_NEXT_PRODUCT');
              break;
            }
          }

          this.currentItemIndex += 1;
          this.triedSlotsForCurrentItem.clear();
          this.selectNextProductDestination(
            ctx.shelfConfigs,
            'WALKING_TO_NEXT_PRODUCT',
            ctx
          );
        }
        break;
      }

      case 'GOING_TO_CHECKOUT': {
        const slotIdx = ctx.queueIndex >= 0 ? ctx.queueIndex : ctx.requestJoinQueue(this.id);
        const slotTransform = this.navigation.getQueueSlot(slotIdx);

        // Keep final path point synced if the queue moved up while walking toward it
        const lastPt = this.path[this.path.length - 1];
        if (!lastPt || Math.hypot(lastPt.x - slotTransform.x, lastPt.z - slotTransform.z) > 0.35) {
          this.setPathTo({ x: slotTransform.x, z: slotTransform.z });
        }

        const res = this.followPath(dt, ctx.playerPos, ctx.otherCustomers, false);
        actualSpeed = res.speed;
        turnRate = res.turnRate;

        if (res.arrived) {
          this.state = 'WAITING_IN_QUEUE';
          this.targetFacingYaw = slotTransform.facingYaw;
        }
        break;
      }

      case 'WAITING_IN_QUEUE': {
        const slotIdx = ctx.queueIndex >= 0 ? ctx.queueIndex : 0;
        const slotTransform = this.navigation.getQueueSlot(slotIdx);
        const distToSlot = Math.hypot(
          slotTransform.x - this.position.x,
          slotTransform.z - this.position.z
        );

        if (distToSlot > 0.16) {
          // Smoothly glide forward as the queue advances
          const step = Math.min(distToSlot, this.walkSpeed * 0.85 * dt);
          const dx = (slotTransform.x - this.position.x) / distToSlot;
          const dz = (slotTransform.z - this.position.z) / distToSlot;
          this.position.x += dx * step;
          this.position.z += dz * step;
          actualSpeed = step / Math.max(dt, 0.001);
          turnRate = this.rotateToward(Math.atan2(dx, dz), dt, 8);
        } else {
          // Patiently wait at checkout counter until cashier completes payment or explicitly cancels
          turnRate = this.rotateToward(slotTransform.facingYaw, dt, 6.5);
        }
        break;
      }

      case 'LEAVING': {
        const res = this.followPath(dt, ctx.playerPos, ctx.otherCustomers, true);
        actualSpeed = res.speed;
        turnRate = res.turnRate;
        if (res.arrived) {
          this.state = 'EXITED';
        }
        break;
      }
    }

    this.rig.root.position.copy(this.position);
    this.rig.root.rotation.y = this.yaw;
    this.animator.update(this.rig, this.state, actualSpeed, turnRate, dt);
  }

  private selectNextProductDestination(
    shelfConfigs: ShelfSlotConfig[],
    walkState: 'WALKING_TO_AISLE' | 'WALKING_TO_NEXT_PRODUCT',
    ctx: CustomerUpdateContext
  ): void {
    while (this.currentItemIndex < this.shoppingList.length) {
      const item = this.shoppingList[this.currentItemIndex];
      if (item.collectedQty >= item.requestedQty || item.unavailable) {
        this.currentItemIndex += 1;
        this.triedSlotsForCurrentItem.clear();
        continue;
      }

      // 1. Prefer a shelf slot that actually has this product in stock
      const stockedSlot = this.findBestSlotForProduct(item.productId, shelfConfigs, true);
      if (stockedSlot) {
        this.routeToShelfSlot(stockedSlot, walkState);
        return;
      }

      // 2. Otherwise walk to a compatible category shelf to visually inspect & confirm unavailable
      const compatibleSlot = this.findBestSlotForProduct(item.productId, shelfConfigs, false);
      if (compatibleSlot) {
        this.routeToShelfSlot(compatibleSlot, walkState);
        return;
      }

      item.unavailable = true;
      this.currentItemIndex += 1;
    }

    // All shopping list entries processed -> checkout or leave
    this.finishShoppingOrLeave(ctx);
  }

  private finishShoppingOrLeave(ctx: CustomerUpdateContext): void {
    if (this.getCollectedCount() > 0) {
      const slotIdx = ctx.requestJoinQueue(this.id);
      const slotTransform = this.navigation.getQueueSlot(slotIdx);
      this.state = 'GOING_TO_CHECKOUT';
      this.targetSlotId = null;
      this.setPathTo({ x: slotTransform.x, z: slotTransform.z });
    } else {
      this.transitionToLeaving();
    }
  }

  private transitionToLeaving(): void {
    this.state = 'LEAVING';
    this.targetSlotId = null;
    const exitPt = this.navigation.getExitPoint(this.exitSide);
    this.setPathTo(exitPt);
  }

  private findBestSlotForProduct(
    productId: string,
    shelfConfigs: ShelfSlotConfig[],
    requireStock: boolean
  ): ShelfSlotConfig | null {
    const product = getProductById(productId);
    if (!product) return null;

    let best: ShelfSlotConfig | null = null;
    let bestDistSq = Infinity;

    for (const cfg of shelfConfigs) {
      if (this.triedSlotsForCurrentItem.has(cfg.id)) continue;

      if (requireStock) {
        const st = this.inventory.getShelfSlotState(cfg.id);
        if (!st || st.productId !== productId || st.quantity <= 0) continue;
      } else {
        if (!cfg.allowedCategories.includes(product.category)) continue;
      }

      const stand = this.navigation.getShelfStandTarget(cfg);
      const dx = stand.x - this.position.x;
      const dz = stand.z - this.position.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = cfg;
      }
    }

    return best;
  }

  private routeToShelfSlot(
    slot: ShelfSlotConfig,
    walkState: 'WALKING_TO_AISLE' | 'WALKING_TO_NEXT_PRODUCT'
  ): void {
    const stand = this.navigation.getShelfStandTarget(slot);
    this.state = walkState;
    this.targetSlotId = slot.id;
    this.targetFacingYaw = stand.facingYaw;
    this.setPathTo({ x: stand.x, z: stand.z });
  }

  private setPathTo(goal: NavPoint): void {
    this.path = this.navigation.findPath({ x: this.position.x, z: this.position.z }, goal);
    this.pathIndex = 0;
    this.stuckTimer = 0;
    this.lastProgressPos.copy(this.position);
  }

  private rotateToward(targetYaw: number, dt: number, speed: number): number {
    const diff = wrapAngleDiff(this.yaw, targetYaw);
    const step = diff * (1 - Math.exp(-speed * dt));
    this.yaw += step;
    return step / Math.max(dt, 0.001);
  }

  private followPath(
    dt: number,
    playerPos: THREE.Vector3,
    otherCustomers: CustomerAI[],
    allowDoorTransit: boolean
  ): { arrived: boolean; speed: number; turnRate: number } {
    if (this.pathIndex >= this.path.length) {
      return { arrived: true, speed: 0, turnRate: 0 };
    }

    const wp = this.path[this.pathIndex];
    let dx = wp.x - this.position.x;
    let dz = wp.z - this.position.z;
    const dist = Math.hypot(dx, dz);

    const arrivalTol = this.pathIndex === this.path.length - 1 ? 0.24 : 0.42;
    if (dist <= arrivalTol) {
      this.pathIndex += 1;
      this.stuckTimer = 0;
      this.lastProgressPos.copy(this.position);
      return { arrived: this.pathIndex >= this.path.length, speed: 0, turnRate: 0 };
    }

    dx /= dist;
    dz /= dist;

    // Local separation steering from other customers and the player
    let sepX = 0;
    let sepZ = 0;

    // Avoid walking through player
    const pdx = this.position.x - playerPos.x;
    const pdz = this.position.z - playerPos.z;
    const pDist = Math.hypot(pdx, pdz);
    if (pDist > 0.001 && pDist < 1.05) {
      const push = (1.05 - pDist) * 1.45;
      sepX += (pdx / pDist) * push;
      sepZ += (pdz / pDist) * push;
    }

    // Avoid colliding with other customers
    for (const other of otherCustomers) {
      if (other === this || other.state === 'EXITED') continue;
      const cdx = this.position.x - other.position.x;
      const cdz = this.position.z - other.position.z;
      const cDist = Math.hypot(cdx, cdz);
      if (cDist > 0.001 && cDist < 0.88) {
        const push = (0.88 - cDist) * 1.25;
        sepX += (cdx / cDist) * push;
        sepZ += (cdz / cDist) * push;
      }
    }

    let steerX = dx + sepX;
    let steerZ = dz + sepZ;
    const steerMag = Math.hypot(steerX, steerZ);
    if (steerMag > 0.001) {
      steerX /= steerMag;
      steerZ /= steerMag;
    }

    // Slow slightly when very close to final point or when squeezing past someone
    const speedFactor = pDist < 0.72 ? 0.55 : dist < 0.6 ? 0.75 : 1.0;
    const moveStep = this.walkSpeed * speedFactor * dt;

    _posScratch.set(this.position.x + steerX * moveStep, 0, this.position.z + steerZ * moveStep);

    // Only bypass the sliding entrance-door collider when centered inside the 4m doorway gap
    const inDoorwayGap =
      allowDoorTransit &&
      Math.abs(_posScratch.x) < 1.55 &&
      _posScratch.z > 9.1 &&
      _posScratch.z < 10.9;
    if (!inDoorwayGap) {
      this.collisions.resolveMovement(_posScratch, 0.34);
    }

    const actualDx = _posScratch.x - this.position.x;
    const actualDz = _posScratch.z - this.position.z;
    const actualDist = Math.hypot(actualDx, actualDz);

    this.position.x = _posScratch.x;
    this.position.z = _posScratch.z;

    let turnRate = 0;
    if (actualDist > 0.002) {
      const desiredYaw = Math.atan2(actualDx, actualDz);
      turnRate = this.rotateToward(desiredYaw, dt, 8.5);
    }

    // Anti-stuck safeguard: if progress stalls for > 3.2s, advance or recalculate cleanly
    if (this.position.distanceTo(this.lastProgressPos) > 0.35) {
      this.lastProgressPos.copy(this.position);
      this.stuckTimer = 0;
    } else {
      this.stuckTimer += dt;
      if (this.stuckTimer > 3.2) {
        this.stuckTimer = 0;
        this.pathIndex = Math.min(this.path.length, this.pathIndex + 1);
      }
    }

    return {
      arrived: this.pathIndex >= this.path.length,
      speed: actualDist / Math.max(dt, 0.001),
      turnRate,
    };
  }
}
