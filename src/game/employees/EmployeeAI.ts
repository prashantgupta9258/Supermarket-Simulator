import * as THREE from 'three';
import { getProductById } from '../products/ProductCatalog';
import type { NavPoint } from '../customers/CustomerNavigation';
import type { CollisionSystem } from '../world/CollisionSystem';
import type { InventoryManager } from '../inventory/InventoryManager';
import type { CustomerManager } from '../customers/CustomerManager';
import type { CheckoutManager } from '../checkout/CheckoutManager';
import type { EmployeeRig } from './EmployeeFactory';
import { EMPLOYEE_ROLE_META } from './EmployeeFactory';
import { EmployeeAnimator } from './EmployeeAnimator';
import type { EmployeeNavigation } from './EmployeeNavigation';
import type { CleanlinessManager } from './CleanlinessManager';
import type {
  EmployeeTaskManager,
  RestockTaskClaim,
  WarehouseOrganizeClaim,
} from './EmployeeTaskManager';
import type {
  CheckoutMode,
  EmployeeAIState,
  EmployeeAppearance,
  EmployeeRecord,
  EmployeeRole,
  EmployeeShift,
  EmployeeTaskType,
  ShelfSlotConfig,
  WarehouseBoxSlotConfig,
} from '../types';

export interface EmployeeUpdateContext {
  dt: number;
  timeMinutes: number;
  storeOpen: boolean;
  checkoutMode: CheckoutMode;
  playerPos: THREE.Vector3;
  otherEmployees: EmployeeAI[];
  indoorCustomers: Array<{ x: number; z: number; browsing: boolean }>;
  inventory: InventoryManager;
  customerManager: CustomerManager;
  checkoutManager: CheckoutManager;
  cleanliness: CleanlinessManager;
  taskManager: EmployeeTaskManager;
  shelfConfigs: ShelfSlotConfig[];
  warehouseConfigs: WarehouseBoxSlotConfig[];
  productivityMultiplier?: number;
  cashierSpeedMultiplier?: number;
  cleanerSpeedMultiplier?: number;
  restockThresholdRatio?: number;
  onXpOrCompletion: () => void;
  onTaskCompleted?: (role: EmployeeRole) => void;
}

export function evaluateShiftAvailability(
  shift: EmployeeShift,
  timeMinutes: number
): 'work' | 'break' | 'off_duty' {
  const mins = ((Math.floor(timeMinutes) % 1440) + 1440) % 1440;
  if (shift === 'morning') {
    if (mins >= 6 * 60 && mins < 14 * 60) {
      return mins >= 10 * 60 && mins < 10 * 60 + 30 ? 'break' : 'work';
    }
    return 'off_duty';
  }
  if (shift === 'evening') {
    if (mins >= 13 * 60 && mins < 22 * 60) {
      return mins >= 17 * 60 + 30 && mins < 18 * 60 ? 'break' : 'work';
    }
    return 'off_duty';
  }
  // full_day: 08:00 AM – 09:00 PM with lunch break 01:00 PM – 01:45 PM
  if (mins >= 8 * 60 && mins < 21 * 60) {
    return mins >= 13 * 60 && mins < 13 * 60 + 45 ? 'break' : 'work';
  }
  return 'off_duty';
}

function shortestAngleDiff(from: number, to: number): number {
  let diff = (to - from) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Autonomous delta-time-driven Employee AI agent supporting all 5 supermarket roles,
 * game-clock shift schedules, collision/separation steering, and real store automation.
 */
export class EmployeeAI {
  public readonly id: string;
  public name: string;
  public role: EmployeeRole;
  public appearance: EmployeeAppearance;
  public salaryPerDay: number;
  public skillLevel: number;
  public productivity: number;
  public experience: number;
  public shift: EmployeeShift;
  public assignedTask: EmployeeTaskType;
  public hiredDay: number;
  public tasksCompleted: number;

  public state: EmployeeAIState = 'IDLE';
  public statusText = 'Ready for tasks';
  public readonly position = new THREE.Vector3();
  public rig: EmployeeRig;

  public carryingProductId: string | null = null;
  public carryingQuantity = 0;

  private yaw = 0;
  private slotIndex: number;
  private navigation: EmployeeNavigation;
  private collisions: CollisionSystem;
  private animator = new EmployeeAnimator();

  private waypoints: NavPoint[] = [];
  private desiredEndYaw: number | null = null;
  private workTimer = 0;
  private scanCooldown = 0;
  private idleRecheckTimer = 0.6;
  private patrolIndex = 0;
  private hasCashierClaim = false;

  // Active sub-task state
  private activeRestock: RestockTaskClaim | null = null;
  private restockStage: 'to_warehouse' | 'collecting' | 'to_shelf' | 'restocking' | null = null;

  private activeOrganize: WarehouseOrganizeClaim | null = null;
  private organizeStage: 'to_source' | 'picking' | 'to_dest' | 'placing' | null = null;

  private activeLitterId: string | null = null;

  constructor(params: {
    record: EmployeeRecord;
    rig: EmployeeRig;
    slotIndex: number;
    navigation: EmployeeNavigation;
    collisions: CollisionSystem;
  }) {
    const r = params.record;
    this.id = r.id;
    this.name = r.name;
    this.role = r.role;
    this.appearance = { ...r.appearance };
    this.salaryPerDay = r.salaryPerDay;
    this.skillLevel = r.skillLevel;
    this.productivity = r.productivity;
    this.experience = r.experience;
    this.shift = r.shift;
    this.assignedTask = r.assignedTask;
    this.hiredDay = r.hiredDay;
    this.tasksCompleted = r.tasksCompleted;

    this.rig = params.rig;
    this.slotIndex = params.slotIndex;
    this.navigation = params.navigation;
    this.collisions = params.collisions;

    this.position.set(r.position.x, 0, r.position.z);
    this.rig.root.position.copy(this.position);
    this.patrolIndex = params.slotIndex;
  }

  public getEffectiveTask(): Exclude<EmployeeTaskType, 'AUTO'> {
    if (this.assignedTask !== 'AUTO') return this.assignedTask;
    return EMPLOYEE_ROLE_META[this.role].defaultTask as Exclude<EmployeeTaskType, 'AUTO'>;
  }

  public clearTaskAndReturnStock(
    inventory: InventoryManager,
    taskManager: EmployeeTaskManager
  ): void {
    if (this.carryingProductId && this.carryingQuantity > 0) {
      inventory.returnStockToWarehouseForEmployee(this.carryingProductId, this.carryingQuantity);
      this.carryingProductId = null;
      this.carryingQuantity = 0;
      this.rig.syncCarriedBox(null, 0);
    }
    this.activeRestock = null;
    this.restockStage = null;
    this.activeOrganize = null;
    this.organizeStage = null;
    this.activeLitterId = null;
    this.hasCashierClaim = false;
    this.waypoints = [];
    taskManager.releaseAllForEmployee(this.id);
  }

  public toRecord(): EmployeeRecord {
    return {
      id: this.id,
      name: this.name,
      role: this.role,
      appearance: { ...this.appearance },
      salaryPerDay: this.salaryPerDay,
      skillLevel: this.skillLevel,
      productivity: this.productivity,
      experience: this.experience,
      shift: this.shift,
      assignedTask: this.assignedTask,
      state: this.state,
      statusText: this.statusText,
      hiredDay: this.hiredDay,
      position: {
        x: Math.round(this.position.x * 100) / 100,
        z: Math.round(this.position.z * 100) / 100,
      },
      carryingProductId: this.carryingProductId,
      carryingQuantity: this.carryingQuantity,
      tasksCompleted: this.tasksCompleted,
    };
  }

  public getInspectSummary(): { name: string; actionLabel: string; detailText: string } {
    const meta = EMPLOYEE_ROLE_META[this.role];
    return {
      name: `${this.name} (${meta.label})`,
      actionLabel: this.statusText,
      detailText: `Skill Lv.${this.skillLevel} · Shift: ${this.shift.replace('_', ' ')} · $${this.salaryPerDay}/day`,
    };
  }

  public update(ctx: EmployeeUpdateContext): boolean {
    const prevState = this.state;
    const prevStatus = this.statusText;
    const prevYaw = this.yaw;

    const availability = evaluateShiftAvailability(this.shift, ctx.timeMinutes);

    // 1. Handle BREAK or OFF_DUTY schedule state driven purely by game clock
    if (availability !== 'work') {
      const targetState: EmployeeAIState = availability === 'break' ? 'BREAK' : 'OFF_DUTY';
      if (this.state !== targetState) {
        // Safely return any carried stock before leaving duty
        this.clearTaskAndReturnStock(ctx.inventory, ctx.taskManager);
        this.state = targetState;
        this.statusText = availability === 'break' ? 'On scheduled break' : 'Off duty';
        const spot = this.navigation.getBreakSpot(this.slotIndex);
        this.setPathTo(spot.x, spot.z, spot.facingYaw);
      }

      const speed = this.advanceMovement(ctx);
      const turnRate = shortestAngleDiff(prevYaw, this.yaw) / Math.max(ctx.dt, 0.001);
      this.animator.update(this.rig, this.state, speed, turnRate, false, ctx.dt);
      this.rig.root.position.copy(this.position);
      this.rig.root.rotation.y = this.yaw;
      return prevState !== this.state || prevStatus !== this.statusText;
    }

    // Transitioning back onto shift from BREAK / OFF_DUTY
    if (this.state === 'BREAK' || this.state === 'OFF_DUTY') {
      this.state = 'IDLE';
      this.statusText = 'Starting shift';
      this.idleRecheckTimer = 0.2;
      this.waypoints = [];
    }

    // 2. Execute role / assigned task behavior
    const task = this.getEffectiveTask();
    if (task === 'CHECKOUT') {
      this.updateCashierBehavior(ctx);
    } else if (task === 'RESTOCK_SHELVES') {
      this.updateRestockBehavior(ctx);
    } else if (task === 'ORGANIZE_WAREHOUSE') {
      this.updateWarehouseBehavior(ctx);
    } else if (task === 'CLEAN_STORE') {
      this.updateCleanerBehavior(ctx);
    } else {
      this.updateManagerBehavior(ctx);
    }

    // 3. Move smoothly along A* waypoints with soft separation & AABB collision resolution
    const speed = this.advanceMovement(ctx);
    const turnRate = shortestAngleDiff(prevYaw, this.yaw) / Math.max(ctx.dt, 0.001);

    this.rig.syncCarriedBox(this.carryingProductId, this.carryingQuantity);
    this.animator.update(
      this.rig,
      this.state,
      speed,
      turnRate,
      this.carryingProductId !== null && this.carryingQuantity > 0,
      ctx.dt
    );
    this.rig.root.position.copy(this.position);
    this.rig.root.rotation.y = this.yaw;

    return prevState !== this.state || prevStatus !== this.statusText;
  }

  // --- Behavior 1: Cashier Automation ---
  private updateCashierBehavior(ctx: EmployeeUpdateContext): void {
    // Claim Lane 01 so only one cashier operates the counter at a time
    if (!this.hasCashierClaim) {
      const claimed = ctx.taskManager.claimCashierSlot(this.id);
      if (!claimed) {
        this.state = 'IDLE';
        this.statusText = 'Lane 01 staffed by another cashier';
        return;
      }
      this.hasCashierClaim = true;
    }

    const station = this.navigation.getCashierStationTarget();
    const dist = Math.hypot(this.position.x - station.x, this.position.z - station.z);

    if (dist > 0.36) {
      if (this.waypoints.length === 0) {
        this.setPathTo(station.x, station.z, station.facingYaw);
      }
      this.state = 'MOVING_TO_TASK';
      this.statusText = 'Heading to Checkout Lane 01';
      return;
    }

    this.desiredEndYaw = station.facingYaw;

    // Respect manual checkout mode & player modal ownership cleanly
    if (ctx.checkoutMode === 'manual') {
      this.state = 'IDLE';
      this.statusText = 'Standby (Manual Checkout Mode)';
      return;
    }

    if (ctx.checkoutManager.isCheckoutModalOpen()) {
      this.state = 'IDLE';
      this.statusText = 'Assisting player at Lane 01';
      return;
    }

    const chkState = ctx.checkoutManager.getState();

    // If previous automated sale finished, reset lane after short pause so next customer steps up
    if (chkState === 'PAYMENT_COMPLETE') {
      this.state = 'WORKING';
      this.statusText = 'Finishing receipt';
      this.scanCooldown -= ctx.dt;
      if (this.scanCooldown <= 0) {
        ctx.checkoutManager.completeAutomatedResetIfDone();
        this.awardTaskExperience(ctx, 18);
        this.scanCooldown = 0.6;
      }
      return;
    }

    // If payment is currently animating via PaymentSystem, wait patiently
    if (ctx.checkoutManager.isPaymentProcessing()) {
      this.state = 'SCANNING';
      this.statusText = 'Processing customer payment';
      return;
    }

    // If all items scanned, initiate payment once
    if (chkState === 'PAYMENT_PENDING') {
      this.state = 'SCANNING';
      this.statusText = 'Collecting payment';
      this.scanCooldown -= ctx.dt;
      if (this.scanCooldown <= 0) {
        ctx.checkoutManager.startAutomatedPayment();
        this.scanCooldown = 0.9;
      }
      return;
    }

    // If actively scanning items on conveyor belt, scan one item per interval
    const cashierEff =
      this.productivity * (ctx.productivityMultiplier ?? 1.0) * (ctx.cashierSpeedMultiplier ?? 1.0);
    if (chkState === 'SCANNING') {
      this.state = 'SCANNING';
      this.statusText = 'Scanning customer basket';
      this.scanCooldown -= ctx.dt;
      if (this.scanCooldown <= 0) {
        const interval = THREE.MathUtils.clamp(1.15 / cashierEff, 0.28, 1.35);
        ctx.checkoutManager.stepAutomatedScan();
        this.scanCooldown = interval;
      }
      return;
    }

    // Otherwise check for front settled customer in queue
    const front = ctx.customerManager.getFrontQueueCustomer();
    if (front) {
      const started = ctx.checkoutManager.startAutomatedCheckout(front, this.name);
      if (started) {
        this.state = 'SCANNING';
        this.statusText = `Serving ${front.rig.appearance.name}`;
        this.scanCooldown = THREE.MathUtils.clamp(0.95 / cashierEff, 0.25, 1.1);
        return;
      }
    }

    this.state = 'IDLE';
    this.statusText = 'Waiting for customers at Lane 01';
  }

  // --- Behavior 2: Shelf Stocker Automation ---
  private updateRestockBehavior(ctx: EmployeeUpdateContext): void {
    // Handle returning leftover stock safely to warehouse
    if (this.state === 'RETURNING' && this.carryingProductId && this.carryingQuantity > 0) {
      if (this.waypoints.length === 0) {
        ctx.inventory.returnStockToWarehouseForEmployee(
          this.carryingProductId,
          this.carryingQuantity
        );
        this.carryingProductId = null;
        this.carryingQuantity = 0;
        this.state = 'IDLE';
        this.statusText = 'Returned leftover stock';
        this.idleRecheckTimer = 0.8;
      }
      return;
    }

    // If no active restock assignment, look for a real low-stock shelf + warehouse box
    if (!this.activeRestock) {
      this.idleRecheckTimer -= ctx.dt;
      if (this.idleRecheckTimer > 0) return;
      this.idleRecheckTimer = 1.6;

      const claim = ctx.taskManager.claimRestockTask(
        this.id,
        ctx.inventory,
        ctx.shelfConfigs,
        ctx.restockThresholdRatio ?? 0.8
      );
      if (!claim) {
        this.state = 'IDLE';
        this.statusText = 'All shelves stocked (or warehouse empty)';
        return;
      }

      const whCfg = ctx.warehouseConfigs.find((w) => w.id === claim.warehouseSlotId);
      if (!whCfg) {
        ctx.taskManager.releaseAllForEmployee(this.id);
        return;
      }

      this.activeRestock = claim;
      this.restockStage = 'to_warehouse';
      const stand = this.navigation.getWarehouseSlotStandTarget(whCfg);
      this.setPathTo(stand.x, stand.z, stand.facingYaw);
      const prod = getProductById(claim.productId);
      this.state = 'MOVING_TO_TASK';
      this.statusText = `Fetching ${prod?.name ?? claim.productId} from warehouse`;
      return;
    }

    const claim = this.activeRestock;
    const prodName = getProductById(claim.productId)?.name ?? claim.productId;

    if (this.restockStage === 'to_warehouse') {
      if (this.waypoints.length === 0) {
        this.restockStage = 'collecting';
        this.state = 'COLLECTING_STOCK';
        this.statusText = `Picking up ${prodName} carton`;
        this.workTimer = Math.max(
          0.4,
          1.15 / (this.productivity * (ctx.productivityMultiplier ?? 1.0))
        );
      }
      return;
    }

    if (this.restockStage === 'collecting') {
      this.workTimer -= ctx.dt;
      if (this.workTimer > 0) return;

      const taken = ctx.inventory.takeFromWarehouseSlotForEmployee(
        claim.warehouseSlotId,
        claim.productId,
        claim.neededQty
      );
      ctx.taskManager.releaseWarehouseSlot(claim.warehouseSlotId, this.id);

      if (taken <= 0) {
        // Warehouse slot emptied before arrival
        ctx.taskManager.releaseShelfSlot(claim.shelfSlotId, this.id);
        this.activeRestock = null;
        this.restockStage = null;
        this.state = 'IDLE';
        this.statusText = 'Warehouse box already empty';
        this.idleRecheckTimer = 1.0;
        return;
      }

      this.carryingProductId = claim.productId;
      this.carryingQuantity = taken;

      const shelfCfg = ctx.shelfConfigs.find((s) => s.id === claim.shelfSlotId);
      if (!shelfCfg) {
        this.beginReturnToWarehouse();
        ctx.taskManager.releaseShelfSlot(claim.shelfSlotId, this.id);
        this.activeRestock = null;
        this.restockStage = null;
        return;
      }

      const stand = this.navigation.getShelfStandTarget(shelfCfg);
      this.setPathTo(stand.x, stand.z, stand.facingYaw);
      this.restockStage = 'to_shelf';
      this.state = 'MOVING_TO_TASK';
      this.statusText = `Carrying ${taken}× ${prodName} to ${shelfCfg.label}`;
      return;
    }

    if (this.restockStage === 'to_shelf') {
      if (this.waypoints.length === 0) {
        this.restockStage = 'restocking';
        this.state = 'RESTOCKING';
        this.statusText = `Restocking ${prodName}`;
        this.workTimer = Math.max(
          0.55,
          1.55 / (this.productivity * (ctx.productivityMultiplier ?? 1.0))
        );
      }
      return;
    }

    if (this.restockStage === 'restocking') {
      this.workTimer -= ctx.dt;
      if (this.workTimer > 0) return;

      const stocked = ctx.inventory.restockShelfSlotFromEmployee(
        claim.shelfSlotId,
        claim.productId,
        this.carryingQuantity
      );
      this.carryingQuantity = Math.max(0, this.carryingQuantity - stocked);
      if (this.carryingQuantity === 0) {
        this.carryingProductId = null;
      }

      ctx.taskManager.releaseShelfSlot(claim.shelfSlotId, this.id);
      this.activeRestock = null;
      this.restockStage = null;

      if (stocked > 0) {
        this.awardTaskExperience(ctx, 14);
      }

      if (this.carryingQuantity > 0 && this.carryingProductId) {
        this.beginReturnToWarehouse();
      } else {
        this.state = 'IDLE';
        this.statusText = stocked > 0 ? `Stocked ${stocked}× ${prodName}` : 'Shelf already full';
        this.idleRecheckTimer = 0.7;
      }
    }
  }

  private beginReturnToWarehouse(): void {
    this.state = 'RETURNING';
    this.statusText = 'Returning leftover stock to warehouse';
    this.setPathTo(0, -7.45, Math.PI);
  }

  // --- Behavior 3: Warehouse Worker Automation ---
  private updateWarehouseBehavior(ctx: EmployeeUpdateContext): void {
    if (!this.activeOrganize) {
      this.idleRecheckTimer -= ctx.dt;
      if (this.idleRecheckTimer > 0) return;
      this.idleRecheckTimer = 2.0;

      const move = ctx.taskManager.claimWarehouseOrganizeTask(this.id, ctx.inventory);
      if (!move) {
        // Patrol warehouse racks checking stock organization
        const spot = this.navigation.getIdleHomeSpot('WAREHOUSE_WORKER', this.patrolIndex++);
        const dist = Math.hypot(this.position.x - spot.x, this.position.z - spot.z);
        if (dist > 0.5 && this.waypoints.length === 0) {
          this.setPathTo(spot.x, spot.z, spot.facingYaw);
          this.state = 'MOVING_TO_TASK';
          this.statusText = 'Inspecting warehouse racks';
        } else if (this.waypoints.length === 0) {
          this.state = 'IDLE';
          this.statusText = 'Warehouse racks organized';
        }
        return;
      }

      const fromCfg = ctx.warehouseConfigs.find((w) => w.id === move.fromSlotId);
      if (!fromCfg) {
        ctx.taskManager.releaseAllForEmployee(this.id);
        return;
      }

      this.activeOrganize = move;
      this.organizeStage = 'to_source';
      const stand = this.navigation.getWarehouseSlotStandTarget(fromCfg);
      this.setPathTo(stand.x, stand.z, stand.facingYaw);
      const prodName = getProductById(move.productId)?.name ?? move.productId;
      this.state = 'MOVING_TO_TASK';
      this.statusText =
        move.reason === 'consolidate'
          ? `Consolidating partial ${prodName} boxes`
          : `Relocating ${prodName} to home rack`;
      return;
    }

    const move = this.activeOrganize;
    const prodName = getProductById(move.productId)?.name ?? move.productId;

    if (this.organizeStage === 'to_source') {
      if (this.waypoints.length === 0) {
        this.organizeStage = 'picking';
        this.state = 'COLLECTING_STOCK';
        this.statusText = `Lifting ${prodName} carton`;
        this.workTimer = Math.max(
          0.4,
          1.1 / (this.productivity * (ctx.productivityMultiplier ?? 1.0))
        );
      }
      return;
    }

    if (this.organizeStage === 'picking') {
      this.workTimer -= ctx.dt;
      if (this.workTimer > 0) return;

      const taken = ctx.inventory.takeFromWarehouseSlotForEmployee(
        move.fromSlotId,
        move.productId,
        move.quantity
      );
      ctx.taskManager.releaseWarehouseSlot(move.fromSlotId, this.id);

      if (taken <= 0) {
        ctx.taskManager.releaseWarehouseSlot(move.toSlotId, this.id);
        this.activeOrganize = null;
        this.organizeStage = null;
        this.state = 'IDLE';
        this.statusText = 'Warehouse slot already moved';
        return;
      }

      this.carryingProductId = move.productId;
      this.carryingQuantity = taken;

      const toCfg = ctx.warehouseConfigs.find((w) => w.id === move.toSlotId);
      if (!toCfg) {
        ctx.inventory.returnStockToWarehouseForEmployee(move.productId, taken);
        this.carryingProductId = null;
        this.carryingQuantity = 0;
        ctx.taskManager.releaseWarehouseSlot(move.toSlotId, this.id);
        this.activeOrganize = null;
        this.organizeStage = null;
        return;
      }

      const stand = this.navigation.getWarehouseSlotStandTarget(toCfg);
      this.setPathTo(stand.x, stand.z, stand.facingYaw);
      this.organizeStage = 'to_dest';
      this.state = 'MOVING_TO_TASK';
      this.statusText = `Moving ${taken}× ${prodName} to ${toCfg.rackLabel}`;
      return;
    }

    if (this.organizeStage === 'to_dest') {
      if (this.waypoints.length === 0) {
        this.organizeStage = 'placing';
        this.state = 'WORKING';
        this.statusText = `Organizing ${prodName} onto rack`;
        this.workTimer = Math.max(
          0.45,
          1.25 / (this.productivity * (ctx.productivityMultiplier ?? 1.0))
        );
      }
      return;
    }

    if (this.organizeStage === 'placing') {
      this.workTimer -= ctx.dt;
      if (this.workTimer > 0) return;

      const placed = ctx.inventory.depositToWarehouseSlotForEmployee(
        move.toSlotId,
        move.productId,
        this.carryingQuantity
      );
      const leftover = this.carryingQuantity - placed;
      if (leftover > 0) {
        ctx.inventory.returnStockToWarehouseForEmployee(move.productId, leftover);
      }
      this.carryingProductId = null;
      this.carryingQuantity = 0;

      ctx.taskManager.releaseWarehouseSlot(move.toSlotId, this.id);
      this.activeOrganize = null;
      this.organizeStage = null;

      if (placed > 0) {
        this.awardTaskExperience(ctx, 12);
      }
      this.state = 'IDLE';
      this.statusText = `Organized ${placed}× ${prodName}`;
      this.idleRecheckTimer = 1.2;
    }
  }

  // --- Behavior 4: Cleaner Automation ---
  private updateCleanerBehavior(ctx: EmployeeUpdateContext): void {
    if (!this.activeLitterId) {
      this.idleRecheckTimer -= ctx.dt;
      if (this.idleRecheckTimer > 0) return;
      this.idleRecheckTimer = 1.4;

      const litter = ctx.taskManager.claimLitterTask(
        this.id,
        this.position.x,
        this.position.z,
        ctx.cleanliness
      );
      if (!litter) {
        // Gentle idle patrol when store is spotless
        if (this.waypoints.length === 0) {
          this.state = 'IDLE';
          this.statusText = 'Store spotless · patrolling';
        }
        return;
      }

      this.activeLitterId = litter.id;
      this.setPathTo(litter.x, litter.z, null);
      this.state = 'MOVING_TO_TASK';
      this.statusText = 'Walking to floor litter';
      return;
    }

    const litter = ctx.cleanliness.getLitterById(this.activeLitterId);
    if (!litter) {
      ctx.taskManager.releaseLitter(this.activeLitterId, this.id);
      this.activeLitterId = null;
      this.state = 'IDLE';
      this.statusText = 'Area already clean';
      return;
    }

    if (this.state === 'MOVING_TO_TASK') {
      const dist = Math.hypot(this.position.x - litter.x, this.position.z - litter.z);
      if (dist <= 0.65 || this.waypoints.length === 0) {
        this.waypoints = [];
        this.desiredEndYaw = Math.atan2(litter.x - this.position.x, litter.z - this.position.z);
        this.state = 'CLEANING';
        this.statusText = 'Sweeping floor';
        const cleanEff =
          this.productivity *
          (ctx.productivityMultiplier ?? 1.0) *
          (ctx.cleanerSpeedMultiplier ?? 1.0);
        this.workTimer = Math.max(0.55, 1.9 / cleanEff);
      }
      return;
    }

    if (this.state === 'CLEANING') {
      this.workTimer -= ctx.dt;
      if (this.workTimer > 0) return;

      const removed = ctx.cleanliness.removeLitter(this.activeLitterId);
      ctx.taskManager.releaseLitter(this.activeLitterId, this.id);
      this.activeLitterId = null;
      if (removed) {
        this.awardTaskExperience(ctx, 10);
      }
      this.state = 'IDLE';
      this.statusText = 'Cleaned floor litter';
      this.idleRecheckTimer = 0.7;
    }
  }

  // --- Behavior 5: Store Manager Oversight ---
  private updateManagerBehavior(ctx: EmployeeUpdateContext): void {
    if (this.state === 'MOVING_TO_TASK') {
      if (this.waypoints.length === 0) {
        this.state = 'WORKING';
        this.statusText = 'Reviewing store performance';
        this.workTimer = Math.max(3.2, 5.0 / this.productivity);
      }
      return;
    }

    if (this.state === 'WORKING') {
      this.workTimer -= ctx.dt;
      if (this.workTimer > 0) return;
      this.awardTaskExperience(ctx, 6);
      this.state = 'IDLE';
      this.idleRecheckTimer = 0.8;
      return;
    }

    this.idleRecheckTimer -= ctx.dt;
    if (this.idleRecheckTimer > 0) return;

    const pt = this.navigation.getManagerPatrolPoint(this.patrolIndex++);
    this.setPathTo(pt.x, pt.z, pt.facingYaw);
    this.state = 'MOVING_TO_TASK';
    this.statusText = 'Inspecting aisles & queues';
  }

  private awardTaskExperience(ctx: EmployeeUpdateContext, xpGain: number): void {
    this.tasksCompleted += 1;
    this.experience += xpGain;
    // Level up skill gradually (up to Lv.5) and boost productivity subtly
    const targetSkill = Math.min(5, 1 + Math.floor(this.experience / 120));
    if (targetSkill > this.skillLevel) {
      this.skillLevel = targetSkill;
      this.productivity = Math.round((0.9 + (this.skillLevel - 1) * 0.18) * 100) / 100;
    }
    ctx.onXpOrCompletion();
    ctx.onTaskCompleted?.(this.role);
  }

  private setPathTo(x: number, z: number, endYaw: number | null): void {
    this.waypoints = this.navigation.findPath({ x: this.position.x, z: this.position.z }, { x, z });
    this.desiredEndYaw = endYaw;
  }

  private advanceMovement(ctx: EmployeeUpdateContext): number {
    const prodEff = this.productivity * (ctx.productivityMultiplier ?? 1.0);
    const baseSpeed = 1.65 + (prodEff - 1.0) * 0.45;
    const walkSpeed = THREE.MathUtils.clamp(baseSpeed, 1.35, 2.7);

    if (this.waypoints.length === 0) {
      if (this.desiredEndYaw !== null) {
        const diff = shortestAngleDiff(this.yaw, this.desiredEndYaw);
        this.yaw += diff * Math.min(1, ctx.dt * 7.5);
      }
      return 0;
    }

    const target = this.waypoints[0];
    const dx = target.x - this.position.x;
    const dz = target.z - this.position.z;
    const dist = Math.hypot(dx, dz);

    if (dist < 0.22) {
      this.waypoints.shift();
      return this.waypoints.length > 0 ? walkSpeed * 0.6 : 0;
    }

    let vx = (dx / dist) * walkSpeed;
    let vz = (dz / dist) * walkSpeed;

    // Soft separation from other employees so staff never overlap
    for (const other of ctx.otherEmployees) {
      if (other.id === this.id) continue;
      const sx = this.position.x - other.position.x;
      const sz = this.position.z - other.position.z;
      const sd = Math.hypot(sx, sz);
      if (sd > 0.001 && sd < 0.8) {
        const push = ((0.8 - sd) / 0.8) * 1.15;
        vx += (sx / sd) * push;
        vz += (sz / sd) * push;
      }
    }

    // Gentle separation from customers & player
    const px = this.position.x - ctx.playerPos.x;
    const pz = this.position.z - ctx.playerPos.z;
    const pd = Math.hypot(px, pz);
    if (pd > 0.001 && pd < 0.72) {
      const push = ((0.72 - pd) / 0.72) * 0.9;
      vx += (px / pd) * push;
      vz += (pz / pd) * push;
    }

    const totalSpeed = Math.hypot(vx, vz);
    if (totalSpeed > walkSpeed * 1.15) {
      vx = (vx / totalSpeed) * walkSpeed * 1.15;
      vz = (vz / totalSpeed) * walkSpeed * 1.15;
    }

    this.position.x += vx * ctx.dt;
    this.position.z += vz * ctx.dt;

    // Resolve against walls, shelves, checkout counter, and warehouse racks
    this.collisions.resolveMovement(this.position, 0.3);

    // Smooth facing rotation toward movement direction
    const moveYaw = Math.atan2(vx, vz);
    const diff = shortestAngleDiff(this.yaw, moveYaw);
    this.yaw += diff * Math.min(1, ctx.dt * 9.0);

    return Math.min(walkSpeed, totalSpeed);
  }
}
