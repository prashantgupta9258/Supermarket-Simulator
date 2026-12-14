import * as THREE from 'three';
import type { InventoryManager } from '../inventory/InventoryManager';
import type { ProductManager } from '../products/ProductManager';
import type { CollisionSystem } from '../world/CollisionSystem';
import type { InteractionSystem } from '../interaction/InteractionSystem';
import { CustomerNavigation } from './CustomerNavigation';
import { CustomerFactory } from './CustomerFactory';
import { CustomerAI } from './CustomerAI';
import {
  CustomerLoyaltyManager,
  getLoyaltyPerksForLevel,
} from './CustomerLoyaltyManager';
import type {
  CustomerStatsSnapshot,
  DifficultyLevel,
  ShelfSlotConfig,
} from '../types';

/**
 * Orchestrates AI customer spawning, active simulation updates, checkout queue ordering,
 * automatic entrance door triggers, customer inspection interactions, and memory cleanup.
 */
export class CustomerManager {
  public readonly root = new THREE.Group();

  private navigation = new CustomerNavigation();
  private factory: CustomerFactory;
  private inventory: InventoryManager;
  private collisions: CollisionSystem;
  private interactions: InteractionSystem;
  private shelfConfigs: ShelfSlotConfig[];

  private customers: CustomerAI[] = [];
  private checkoutQueue: string[] = [];
  private queueWaitSeconds = new Map<string, number>();

  private maxCustomers = 8;
  private extraCustomerCap = 0;
  private spawnRateMultiplier = 1.0;
  private customerSpeedMultiplier = 1.0;
  private extraBasketItemChance = 0;
  private returningCustomerChanceBonus = 0;
  private loyaltyManager: CustomerLoyaltyManager | null = null;
  public onCustomerSpawned?: () => void;
  private difficulty: DifficultyLevel = 'normal';
  private spawnTimer = 1.6;
  private nextCustomerSeq = 1;
  private servedCount = 0; // Reserved for Part 4 checkout completion

  private doorSensorWasActive = false;

  constructor(
    inventory: InventoryManager,
    productManager: ProductManager,
    collisions: CollisionSystem,
    interactions: InteractionSystem,
    shelfConfigs: ShelfSlotConfig[],
    maxAnisotropy: number,
    maxCustomers: number,
    difficulty: DifficultyLevel
  ) {
    this.root.name = 'AICustomers';
    this.inventory = inventory;
    this.collisions = collisions;
    this.interactions = interactions;
    this.shelfConfigs = shelfConfigs;
    this.maxCustomers = Math.max(1, Math.min(12, maxCustomers));
    this.difficulty = difficulty;
    this.factory = new CustomerFactory(productManager, maxAnisotropy);
  }

  public configure(maxCustomers: number, difficulty: DifficultyLevel): void {
    this.maxCustomers = Math.max(1, Math.min(12, maxCustomers));
    this.difficulty = difficulty;
  }

  public setLoyaltyManager(manager: CustomerLoyaltyManager): void {
    this.loyaltyManager = manager;
  }

  public addExpansionShelfConfigs(extraSlots: ShelfSlotConfig[]): void {
    const existingIds = new Set(this.shelfConfigs.map((s) => s.id));
    for (const slot of extraSlots) {
      if (!existingIds.has(slot.id)) {
        this.shelfConfigs.push(slot);
        existingIds.add(slot.id);
      }
    }
  }

  public setExpansionNavigationNodes(unlockedShelfIsland: boolean): void {
    this.navigation.enableExpansionZoneNodes(unlockedShelfIsland);
  }

  public getCustomerById(customerId: string): CustomerAI | undefined {
    return this.customers.find((c) => c.id === customerId);
  }

  public setUpgradeModifiers(mods: {
    extraCustomerCap: number;
    spawnRateMultiplier: number;
    speedMultiplier: number;
    extraBasketItemChance: number;
    returningCustomerChanceBonus?: number;
  }): void {
    this.extraCustomerCap = Math.max(0, Math.min(10, Math.floor(mods.extraCustomerCap)));
    this.spawnRateMultiplier = Math.max(0.8, Math.min(2.8, mods.spawnRateMultiplier));
    this.customerSpeedMultiplier = Math.max(0.9, Math.min(1.4, mods.speedMultiplier));
    this.extraBasketItemChance = Math.max(0, Math.min(0.7, mods.extraBasketItemChance));
    this.returningCustomerChanceBonus = Math.max(
      0,
      Math.min(0.5, mods.returningCustomerChanceBonus ?? 0)
    );
  }

  public getEffectiveMaxCustomers(): number {
    return Math.min(20, this.maxCustomers + this.extraCustomerCap);
  }

  public getQueueWaitMetrics(): {
    maxWaitSeconds: number;
    avgWaitSeconds: number;
    waitingCount: number;
  } {
    let maxWait = 0;
    let sumWait = 0;
    let count = 0;
    for (const cid of this.checkoutQueue) {
      const w = this.queueWaitSeconds.get(cid) ?? 0;
      if (w > maxWait) maxWait = w;
      sumWait += w;
      count += 1;
    }
    return {
      maxWaitSeconds: maxWait,
      avgWaitSeconds: count > 0 ? sumWait / count : 0,
      waitingCount: count,
    };
  }

  public consumeCustomerWaitSeconds(customerId: string): number {
    const val = this.queueWaitSeconds.get(customerId) ?? 0;
    this.queueWaitSeconds.delete(customerId);
    return val;
  }

  private getSpawnInterval(): number {
    const base =
      this.difficulty === 'relaxed' ? 10.5 : this.difficulty === 'busy' ? 3.8 : 6.4;
    return base / Math.max(0.5, this.spawnRateMultiplier);
  }

  public getStats(): CustomerStatsSnapshot {
    let waitingCount = 0;
    for (const c of this.customers) {
      if (c.state === 'WAITING_IN_QUEUE' || c.state === 'GOING_TO_CHECKOUT') {
        waitingCount += 1;
      }
    }
    return {
      activeCount: this.customers.length,
      waitingCount,
      servedCount: this.servedCount,
    };
  }

  public setServedCount(count: number): void {
    this.servedCount = Math.max(0, Math.floor(count));
  }

  public getQueueLength(): number {
    return this.checkoutQueue.length;
  }

  /**
   * Read-only positions of active customers currently browsing inside the retail floor
   * (used for occasional litter spawning & soft employee avoidance without altering CustomerAI).
   */
  public getActiveIndoorCustomerPositions(): Array<{ x: number; z: number; browsing: boolean }> {
    const out: Array<{ x: number; z: number; browsing: boolean }> = [];
    for (const c of this.customers) {
      if (c.position.z < 9.2 && c.position.z > -5.2) {
        const browsing =
          c.state === 'WALKING_TO_AISLE' ||
          c.state === 'SEARCHING_FOR_PRODUCT' ||
          c.state === 'WALKING_TO_NEXT_PRODUCT';
        out.push({ x: c.position.x, z: c.position.z, browsing });
      }
    }
    return out;
  }

  /**
   * Returns the front customer settled at Checkout Lane 01 ready to be served.
   */
  public getFrontQueueCustomer(): CustomerAI | null {
    if (this.checkoutQueue.length === 0) return null;
    const frontId = this.checkoutQueue[0];
    const customer = this.customers.find((c) => c.id === frontId);
    if (customer && customer.isSettledAtQueueSlot(0)) {
      return customer;
    }
    return null;
  }

  /**
   * Completes checkout for the front customer: updates servedCount, removes from queue,
   * triggers LEAVING state, and allows the next queued customer to advance smoothly.
   */
  public completeCustomerCheckout(customerId: string): boolean {
    const customer = this.customers.find((c) => c.id === customerId);
    if (!customer) return false;
    this.servedCount += 1;
    customer.releaseFromCheckout((id) => this.removeFromQueue(id));
    return true;
  }

  /**
   * Explicitly cancels checkout for a customer without counting as served or crediting money.
   */
  public cancelCustomerCheckout(customerId: string): boolean {
    const customer = this.customers.find((c) => c.id === customerId);
    if (!customer) return false;
    customer.releaseFromCheckout((id) => this.removeFromQueue(id));
    return true;
  }

  public update(
    dt: number,
    storeOpen: boolean,
    playerPos: THREE.Vector3,
    setAutoDoorSensor: (active: boolean) => void
  ): boolean {
    let statsChanged = false;

    // 1. Spawn new customers ONLY when store is OPEN and below cap
    const effectiveMax = this.getEffectiveMaxCustomers();
    if (storeOpen && this.customers.length < effectiveMax) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnCustomer();
        this.spawnTimer = this.getSpawnInterval() * (0.85 + Math.random() * 0.35);
        statsChanged = true;
      }
    } else if (!storeOpen) {
      // Keep quick initial spawn ready for whenever player flips the store open
      this.spawnTimer = Math.min(this.spawnTimer, 1.5);
    }

    // 2. Advance every active customer FSM
    let anyNearDoor = false;
    const prevWaiting = this.checkoutQueue.length;

    for (const customer of this.customers) {
      const queueIdx = this.checkoutQueue.indexOf(customer.id);
      customer.update({
        dt,
        playerPos,
        otherCustomers: this.customers,
        shelfConfigs: this.shelfConfigs,
        queueIndex: queueIdx,
        requestJoinQueue: (cid) => this.enqueueCustomer(cid),
        leaveQueue: (cid) => this.removeFromQueue(cid),
      });

      if (customer.state === 'WAITING_IN_QUEUE') {
        this.queueWaitSeconds.set(
          customer.id,
          (this.queueWaitSeconds.get(customer.id) ?? 0) + dt
        );
      }

      if (
        (customer.state === 'ENTERING' || customer.state === 'LEAVING') &&
        this.navigation.isNearEntranceDoor(customer.position.x, customer.position.z)
      ) {
        anyNearDoor = true;
      }
    }

    // 3. Auto-open existing sliding entrance doors while a customer passes through
    if (anyNearDoor !== this.doorSensorWasActive) {
      this.doorSensorWasActive = anyNearDoor;
      setAutoDoorSensor(anyNearDoor);
    }

    // 4. Cleanly remove and dispose any customers who reached EXITED
    for (let i = this.customers.length - 1; i >= 0; i--) {
      const c = this.customers[i];
      if (c.state === 'EXITED') {
        this.removeCustomerAt(i);
        statsChanged = true;
      }
    }

    if (prevWaiting !== this.checkoutQueue.length) {
      statsChanged = true;
    }

    return statsChanged;
  }

  private spawnCustomer(): void {
    const id = `cust-${this.nextCustomerSeq++}`;

    // Check if an eligible returning regular visits the store
    const activeProfileIds = new Set<string>();
    for (const c of this.customers) {
      if (c.loyaltyProfileId) activeProfileIds.add(c.loyaltyProfileId);
    }

    const returningChance = 0.28 + this.returningCustomerChanceBonus;
    const returningRecord = this.loyaltyManager
      ? this.loyaltyManager.pickReturningCustomer(activeProfileIds, returningChance)
      : null;

    const loyaltyPerks = returningRecord
      ? getLoyaltyPerksForLevel(returningRecord.loyaltyLevel)
      : null;

    const combinedBasketChance = Math.min(
      0.8,
      this.extraBasketItemChance + (loyaltyPerks?.extraBasketChance ?? 0)
    );

    const list = CustomerAI.generateShoppingList(
      this.inventory,
      this.difficulty,
      combinedBasketChance
    );

    const appearance = returningRecord
      ? { ...returningRecord.appearance }
      : this.factory.generateRandomAppearance(list.length);

    const rig = this.factory.createCustomerRig(appearance);

    const spawnSide: 'west' | 'east' = Math.random() < 0.5 ? 'west' : 'east';
    const exitSide: 'west' | 'east' = Math.random() < 0.5 ? 'west' : 'east';
    const spawnPt = this.navigation.getSpawnPoint(spawnSide);

    const customer = new CustomerAI(
      id,
      rig,
      spawnPt,
      exitSide,
      list,
      this.navigation,
      this.inventory,
      this.collisions,
      this.difficulty,
      this.customerSpeedMultiplier,
      returningRecord ? returningRecord.customerId : null,
      returningRecord ? returningRecord.loyaltyLevel : 0
    );

    this.root.add(rig.root);
    this.customers.push(customer);
    this.onCustomerSpawned?.();

    // Register customer in existing InteractionSystem for compact look-at info & greeting
    this.interactions.register({
      id: `customer-${id}`,
      name: appearance.name,
      getName: () => customer.getInspectSummary().name,
      getActionLabel: () => customer.getInspectSummary().actionLabel,
      getDetailText: () => customer.getInspectSummary().detailText,
      maxDistance: 3.4,
      object: rig.hitProxy,
      highlightMeshes: [],
      onInteract: () => {
        const summary = customer.getInspectSummary();
        return {
          message: `${summary.name}: ${summary.actionLabel} (${summary.detailText})`,
          sound: 'ui',
        };
      },
    });
  }

  private enqueueCustomer(customerId: string): number {
    const existing = this.checkoutQueue.indexOf(customerId);
    if (existing >= 0) return existing;
    this.checkoutQueue.push(customerId);
    return this.checkoutQueue.length - 1;
  }

  private removeFromQueue(customerId: string): void {
    const idx = this.checkoutQueue.indexOf(customerId);
    if (idx >= 0) {
      this.checkoutQueue.splice(idx, 1);
    }
  }

  private removeCustomerAt(index: number): void {
    const c = this.customers[index];
    this.removeFromQueue(c.id);
    this.queueWaitSeconds.delete(c.id);
    this.interactions.unregister(`customer-${c.id}`);
    this.root.remove(c.rig.root);
    c.rig.disposeInstance();
    this.customers.splice(index, 1);
  }

  public clearAllCustomers(setAutoDoorSensor?: (active: boolean) => void): void {
    for (let i = this.customers.length - 1; i >= 0; i--) {
      this.removeCustomerAt(i);
    }
    this.checkoutQueue = [];
    this.queueWaitSeconds.clear();
    this.doorSensorWasActive = false;
    setAutoDoorSensor?.(false);
  }

  public dispose(): void {
    this.clearAllCustomers();
    this.factory.dispose();
  }
}
