import * as THREE from 'three';
import type { CollisionSystem } from '../world/CollisionSystem';
import type { InteractionSystem } from '../interaction/InteractionSystem';
import type { ProductManager } from '../products/ProductManager';
import type { InventoryManager } from '../inventory/InventoryManager';
import type { CustomerManager } from '../customers/CustomerManager';
import type { CheckoutManager } from '../checkout/CheckoutManager';
import type { TransactionManager } from '../checkout/TransactionManager';
import type { ExpenseManager } from '../business/ExpenseManager';
import {
  EmployeeFactory,
  EMPLOYEE_ROLES,
  EMPLOYEE_ROLE_META,
} from './EmployeeFactory';
import { EmployeeNavigation } from './EmployeeNavigation';
import { CleanlinessManager } from './CleanlinessManager';
import { EmployeePayroll } from './EmployeePayroll';
import { EmployeeTaskManager } from './EmployeeTaskManager';
import { EmployeeAI } from './EmployeeAI';
import type {
  CheckoutMode,
  EmployeeAppearance,
  EmployeeCandidate,
  EmployeeRecord,
  EmployeeRole,
  EmployeeShift,
  EmployeeTaskType,
  EmployeesStateSnapshot,
  ShelfSlotConfig,
  WarehouseBoxSlotConfig,
} from '../types';

export const EMPLOYEES_STORAGE_KEY = 'supermarket_sim_employees_v1';
export const DEFAULT_MAX_EMPLOYEES = 10;
const CANDIDATE_POOL_SIZE = 6;

const FIRST_NAMES = [
  'Maya',
  'Liam',
  'Noah',
  'Chloe',
  'Ethan',
  'Sofia',
  'Lucas',
  'Zara',
  'Owen',
  'Hana',
  'Mateo',
  'Nora',
  'Caleb',
  'Priya',
  'Leo',
  'Amara',
  'Sam',
  'Elena',
  'Julian',
  'Tessa',
];

const LAST_INITIALS = ['K.', 'R.', 'M.', 'S.', 'T.', 'B.', 'P.', 'D.', 'L.', 'W.', 'C.', 'N.'];

const ROLE_BIOS: Record<EmployeeRole, string[]> = {
  CASHIER: [
    'Fast barcode scanner with friendly customer service.',
    'Experienced lane operator who keeps queues moving.',
    'Accurate with cash & card terminals during rush hours.',
  ],
  SHELF_STOCKER: [
    'Quickly spots empty bays and keeps aisles crisp.',
    'Strong stamina for back-to-back warehouse runs.',
    'Detail-oriented merchandiser who minimizes shelf gaps.',
  ],
  WAREHOUSE_WORKER: [
    'Keeps backroom racks sorted and consolidates partial boxes.',
    'Fast pallet handler with neat category organization.',
    'Experienced stockroom coordinator who frees rack space.',
  ],
  CLEANER: [
    'Keeps retail aisles spotless even during busy afternoons.',
    'Quickly sweeps litter so shoppers enjoy a fresh store.',
    'Thorough floor-care specialist with steady pace.',
  ],
  STORE_MANAGER: [
    'Tracks queues, shelf gaps & staff balance in real time.',
    'Operations coach who flags bottlenecks before rush hour.',
    'Experienced retail lead focused on smooth store flow.',
  ],
};

interface EmployeesSaveData {
  version: 1;
  savedAt: number;
  maxEmployees: number;
  checkoutMode: CheckoutMode;
  nextEmpSeq: number;
  employees: EmployeeRecord[];
}

export interface EmployeeActionResult {
  ok: boolean;
  message: string;
  employee?: EmployeeRecord;
}

function roundCurrency(v: number): number {
  return Math.round(v * 100) / 100;
}

function isValidRole(v: unknown): v is EmployeeRole {
  return (
    v === 'CASHIER' ||
    v === 'SHELF_STOCKER' ||
    v === 'WAREHOUSE_WORKER' ||
    v === 'CLEANER' ||
    v === 'STORE_MANAGER'
  );
}

function isValidShift(v: unknown): v is EmployeeShift {
  return v === 'morning' || v === 'evening' || v === 'full_day';
}

function isValidTask(v: unknown): v is EmployeeTaskType {
  return (
    v === 'AUTO' ||
    v === 'CHECKOUT' ||
    v === 'RESTOCK_SHELVES' ||
    v === 'ORGANIZE_WAREHOUSE' ||
    v === 'CLEAN_STORE' ||
    v === 'SUPERVISE_STORE'
  );
}

function isValidAppearance(v: unknown): v is EmployeeAppearance {
  if (!v || typeof v !== 'object') return false;
  const a = v as Partial<EmployeeAppearance>;
  return (
    typeof a.heightScale === 'number' &&
    typeof a.buildScale === 'number' &&
    typeof a.skinColor === 'string' &&
    typeof a.hairColor === 'string' &&
    typeof a.hairStyle === 'string' &&
    typeof a.faceVariant === 'number'
  );
}

/**
 * Central Employee & Store Automation orchestrator.
 * Owns 3D employee characters, candidate hiring pool, conflict-free task coordination,
 * cleanliness & litter simulation, end-of-day payroll integration, and LocalStorage persistence.
 */
export class EmployeeManager {
  public readonly root = new THREE.Group();

  private factory: EmployeeFactory;
  private navigation = new EmployeeNavigation();
  private cleanliness = new CleanlinessManager();
  private taskManager = new EmployeeTaskManager();
  private payroll: EmployeePayroll;

  private inventory: InventoryManager;
  private customerManager: CustomerManager;
  private checkoutManager: CheckoutManager;
  private transactionManager: TransactionManager;
  private collisions: CollisionSystem;
  private interactions: InteractionSystem;
  private shelfConfigs: ShelfSlotConfig[];
  private warehouseConfigs: WarehouseBoxSlotConfig[];

  private employees: EmployeeAI[] = [];
  private candidates: EmployeeCandidate[] = [];
  private checkoutMode: CheckoutMode = 'auto';
  private maxEmployees = DEFAULT_MAX_EMPLOYEES;
  private productivityMultiplier = 1.0;
  private cashierSpeedMultiplier = 1.0;
  private cleanerSpeedMultiplier = 1.0;
  private restockThresholdRatio = 0.8;
  private nextEmpSeq = 1;
  private nextCandSeq = 1;
  private saveThrottleTimer = 0;

  public onEmployeeHired?: (emp: EmployeeRecord) => void;
  public onEmployeeTaskCompleted?: (role: EmployeeRole) => void;

  private listeners = new Set<() => void>();

  constructor(params: {
    productManager: ProductManager;
    inventoryManager: InventoryManager;
    customerManager: CustomerManager;
    checkoutManager: CheckoutManager;
    transactionManager: TransactionManager;
    expenseManager: ExpenseManager;
    collisions: CollisionSystem;
    interactions: InteractionSystem;
    shelfConfigs: ShelfSlotConfig[];
    warehouseConfigs: WarehouseBoxSlotConfig[];
    maxAnisotropy: number;
  }) {
    this.root.name = 'EmployeesAndCleanliness';
    this.inventory = params.inventoryManager;
    this.customerManager = params.customerManager;
    this.checkoutManager = params.checkoutManager;
    this.transactionManager = params.transactionManager;
    this.collisions = params.collisions;
    this.interactions = params.interactions;
    this.shelfConfigs = params.shelfConfigs;
    this.warehouseConfigs = params.warehouseConfigs;

    this.factory = new EmployeeFactory(params.productManager, params.maxAnisotropy);
    this.payroll = new EmployeePayroll(params.expenseManager, params.transactionManager);
    this.root.add(this.cleanliness.root);

    this.loadFromStorage();
    this.ensureCandidatePool();
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    for (const cb of this.listeners) cb();
  }

  public setUpgradeModifiers(mods: {
    extraMaxEmployees: number;
    productivityMultiplier: number;
    cashierSpeedMultiplier: number;
    cleanerSpeedMultiplier: number;
    restockThresholdRatio: number;
    litterIntervalMultiplier: number;
    litterPenaltyReduction: number;
  }): void {
    this.maxEmployees = Math.min(25, DEFAULT_MAX_EMPLOYEES + Math.max(0, Math.floor(mods.extraMaxEmployees)));
    this.productivityMultiplier = Math.max(1.0, Math.min(2.0, mods.productivityMultiplier));
    this.cashierSpeedMultiplier = Math.max(1.0, Math.min(2.0, mods.cashierSpeedMultiplier));
    this.cleanerSpeedMultiplier = Math.max(1.0, Math.min(2.0, mods.cleanerSpeedMultiplier));
    this.restockThresholdRatio = Math.max(0.75, Math.min(0.96, mods.restockThresholdRatio));
    this.cleanliness.setUpgradeModifiers(
      mods.litterIntervalMultiplier,
      mods.litterPenaltyReduction
    );
    this.notify();
  }

  public getEmployeeCount(): number {
    return this.employees.length;
  }

  public addExpansionConfigs(
    extraWarehouse: WarehouseBoxSlotConfig[],
    extraShelves: ShelfSlotConfig[],
    unlockedShelfIsland: boolean,
    unlockedWarehouseAnnex: boolean
  ): void {
    const existingWh = new Set(this.warehouseConfigs.map((w) => w.id));
    for (const w of extraWarehouse) {
      if (!existingWh.has(w.id)) {
        this.warehouseConfigs.push(w);
        existingWh.add(w.id);
      }
    }
    const existingSh = new Set(this.shelfConfigs.map((s) => s.id));
    for (const s of extraShelves) {
      if (!existingSh.has(s.id)) {
        this.shelfConfigs.push(s);
        existingSh.add(s.id);
      }
    }
    this.navigation.enableExpansionZoneNodes(unlockedShelfIsland, unlockedWarehouseAnnex);
  }

  public getCleanlinessSnapshot() {
    return this.cleanliness.getSnapshot();
  }

  // --- Candidate Hiring Pool ---
  private generateCandidate(forcedRole?: EmployeeRole): EmployeeCandidate {
    const role = forcedRole ?? EMPLOYEE_ROLES[Math.floor(Math.random() * EMPLOYEE_ROLES.length)];
    const meta = EMPLOYEE_ROLE_META[role];
    const roll = Math.random();
    const skillLevel = roll < 0.5 ? 1 : roll < 0.85 ? 2 : 3;
    const productivity = Math.round((0.9 + (skillLevel - 1) * 0.18) * 100) / 100;
    const salaryPerDay = roundCurrency(meta.baseSalary + (skillLevel - 1) * 9);
    const hiringCost = roundCurrency(meta.baseHiringCost + (skillLevel - 1) * 35);

    const usedNames = new Set([
      ...this.employees.map((e) => e.name),
      ...this.candidates.map((c) => c.name),
    ]);

    let name = '';
    for (let attempt = 0; attempt < 18; attempt++) {
      const first = FIRST_NAMES[Math.floor(Math.random() * FIRST_NAMES.length)];
      const last = LAST_INITIALS[Math.floor(Math.random() * LAST_INITIALS.length)];
      const candidateName = `${first} ${last}`;
      if (!usedNames.has(candidateName)) {
        name = candidateName;
        break;
      }
    }
    if (!name) {
      name = `Staff #${this.nextCandSeq}`;
    }

    const bios = ROLE_BIOS[role];
    const bio = bios[Math.floor(Math.random() * bios.length)];

    return {
      candidateId: `CAND-${String(this.nextCandSeq++).padStart(4, '0')}`,
      name,
      role,
      appearance: EmployeeFactory.generateRandomAppearance(),
      skillLevel,
      productivity,
      salaryPerDay,
      hiringCost,
      bio,
    };
  }

  private ensureCandidatePool(): void {
    // Guarantee at least one candidate for each of the 5 roles so players can always hire any role
    for (const role of EMPLOYEE_ROLES) {
      if (!this.candidates.some((c) => c.role === role)) {
        this.candidates.push(this.generateCandidate(role));
      }
    }
    while (this.candidates.length < CANDIDATE_POOL_SIZE) {
      this.candidates.push(this.generateCandidate());
    }
  }

  public refreshCandidates(): void {
    this.candidates = [];
    this.ensureCandidatePool();
    this.notify();
  }

  public rejectCandidate(candidateId: string): void {
    const idx = this.candidates.findIndex((c) => c.candidateId === candidateId);
    if (idx < 0) return;
    this.candidates.splice(idx, 1);
    this.ensureCandidatePool();
    this.notify();
  }

  // --- Hire / Fire / Manage Employees ---
  public hireCandidate(candidateId: string, currentDay: number): EmployeeActionResult {
    if (this.employees.length >= this.maxEmployees) {
      return {
        ok: false,
        message: `Staff limit reached (${this.maxEmployees}/${this.maxEmployees}). Fire or expand capacity first.`,
      };
    }

    const idx = this.candidates.findIndex((c) => c.candidateId === candidateId);
    if (idx < 0) {
      return { ok: false, message: 'Candidate is no longer available.' };
    }

    const cand = this.candidates[idx];
    const available = this.transactionManager.getMoney();
    if (available < cand.hiringCost) {
      return {
        ok: false,
        message: `Insufficient funds to hire ${cand.name} (need $${cand.hiringCost.toFixed(
          2
        )}, have $${available.toFixed(2)}).`,
      };
    }

    const spent = this.transactionManager.spendMoney(cand.hiringCost);
    if (!spent) {
      return { ok: false, message: 'Could not deduct hiring fee.' };
    }

    const spawn = this.navigation.getIdleHomeSpot(cand.role, this.employees.length);
    const empId = `EMP-${String(this.nextEmpSeq++).padStart(3, '0')}`;
    const record: EmployeeRecord = {
      id: empId,
      name: cand.name,
      role: cand.role,
      appearance: { ...cand.appearance },
      salaryPerDay: cand.salaryPerDay,
      skillLevel: cand.skillLevel,
      productivity: cand.productivity,
      experience: (cand.skillLevel - 1) * 120,
      shift: 'full_day',
      assignedTask: 'AUTO',
      state: 'IDLE',
      statusText: 'Reporting for duty',
      hiredDay: currentDay,
      position: { x: spawn.x, z: spawn.z },
      carryingProductId: null,
      carryingQuantity: 0,
      tasksCompleted: 0,
    };

    const emp = this.spawnEmployeeInstance(record, this.employees.length);
    this.employees.push(emp);

    this.candidates.splice(idx, 1);
    this.ensureCandidatePool();
    this.saveToStorage();
    const hiredRec = emp.toRecord();
    this.onEmployeeHired?.(hiredRec);
    this.notify();

    return {
      ok: true,
      message: `Hired ${cand.name} as ${EMPLOYEE_ROLE_META[cand.role].label} (-$${cand.hiringCost.toFixed(2)}).`,
      employee: hiredRec,
    };
  }

  public fireEmployee(employeeId: string): EmployeeActionResult {
    const idx = this.employees.findIndex((e) => e.id === employeeId);
    if (idx < 0) {
      return { ok: false, message: 'Employee not found.' };
    }

    const emp = this.employees[idx];
    // Conserve any carried inventory safely back to warehouse & release all locks
    emp.clearTaskAndReturnStock(this.inventory, this.taskManager);
    this.interactions.unregister(`employee-${emp.id}`);
    this.root.remove(emp.rig.root);
    emp.rig.disposeInstance();
    this.employees.splice(idx, 1);

    this.saveToStorage();
    this.notify();

    return {
      ok: true,
      message: `${emp.name} (${EMPLOYEE_ROLE_META[emp.role].label}) has been dismissed.`,
    };
  }

  public assignTask(employeeId: string, task: EmployeeTaskType): EmployeeActionResult {
    const emp = this.employees.find((e) => e.id === employeeId);
    if (!emp) return { ok: false, message: 'Employee not found.' };

    if (emp.assignedTask !== task) {
      emp.clearTaskAndReturnStock(this.inventory, this.taskManager);
      emp.assignedTask = task;
      emp.state = 'IDLE';
      emp.statusText =
        task === 'AUTO'
          ? `Auto (${EMPLOYEE_ROLE_META[emp.role].label})`
          : `Assigned: ${task.replace(/_/g, ' ').toLowerCase()}`;
      this.saveToStorage();
      this.notify();
    }

    return {
      ok: true,
      message: `Updated ${emp.name}'s task assignment.`,
      employee: emp.toRecord(),
    };
  }

  public changeRole(employeeId: string, nextRole: EmployeeRole): EmployeeActionResult {
    const emp = this.employees.find((e) => e.id === employeeId);
    if (!emp) return { ok: false, message: 'Employee not found.' };
    if (emp.role === nextRole) {
      return { ok: true, message: `${emp.name} is already a ${EMPLOYEE_ROLE_META[nextRole].label}.` };
    }

    emp.clearTaskAndReturnStock(this.inventory, this.taskManager);
    emp.role = nextRole;
    emp.assignedTask = 'AUTO';
    emp.salaryPerDay = roundCurrency(
      EMPLOYEE_ROLE_META[nextRole].baseSalary + (emp.skillLevel - 1) * 9
    );
    emp.state = 'IDLE';
    emp.statusText = `Reassigned to ${EMPLOYEE_ROLE_META[nextRole].label}`;

    // Swap 3D character uniform & props live in the supermarket
    const prevPos = emp.position.clone();
    const prevRotY = emp.rig.root.rotation.y;
    this.interactions.unregister(`employee-${emp.id}`);
    this.root.remove(emp.rig.root);
    emp.rig.disposeInstance();

    const nextRig = this.factory.createEmployeeRig(emp.name, nextRole, emp.appearance);
    nextRig.root.position.copy(prevPos);
    nextRig.root.rotation.y = prevRotY;
    emp.rig = nextRig;
    this.root.add(nextRig.root);
    this.registerEmployeeInteractable(emp);

    this.saveToStorage();
    this.notify();

    return {
      ok: true,
      message: `${emp.name} is now a ${EMPLOYEE_ROLE_META[nextRole].label} ($${emp.salaryPerDay}/day).`,
      employee: emp.toRecord(),
    };
  }

  public setShift(employeeId: string, shift: EmployeeShift): EmployeeActionResult {
    const emp = this.employees.find((e) => e.id === employeeId);
    if (!emp) return { ok: false, message: 'Employee not found.' };

    emp.shift = shift;
    this.saveToStorage();
    this.notify();

    const label = shift === 'full_day' ? 'Full Day' : shift === 'morning' ? 'Morning' : 'Evening';
    return {
      ok: true,
      message: `${emp.name}'s shift updated to ${label}.`,
      employee: emp.toRecord(),
    };
  }

  public setCheckoutMode(mode: CheckoutMode): void {
    if (this.checkoutMode === mode) return;
    this.checkoutMode = mode;
    this.saveToStorage();
    this.notify();
  }

  public getCheckoutMode(): CheckoutMode {
    return this.checkoutMode;
  }

  // --- End-of-Day Payroll ---
  public handleDayCompleted(completedDay: number, formattedTime: string) {
    const records = this.employees.map((e) => e.toRecord());
    const result = this.payroll.processEndOfDayPayroll(completedDay, formattedTime, records);
    this.notify();
    return result;
  }

  public settleUnpaidWages(currentDay: number, formattedTime: string) {
    const result = this.payroll.settleUnpaidWages(currentDay, formattedTime);
    this.notify();
    return result;
  }

  public dismissPayrollWarning(): void {
    this.payroll.dismissWarning();
    this.notify();
  }

  // --- Simulation Update ---
  public update(
    dt: number,
    timeMinutes: number,
    storeOpen: boolean,
    playerPos: THREE.Vector3
  ): boolean {
    let dirty = false;

    const indoorCustomers = this.customerManager.getActiveIndoorCustomerPositions();
    if (this.cleanliness.update(dt, storeOpen, indoorCustomers)) {
      dirty = true;
    }

    let xpChanged = false;
    for (const emp of this.employees) {
      const changed = emp.update({
        dt,
        timeMinutes,
        storeOpen,
        checkoutMode: this.checkoutMode,
        playerPos,
        otherEmployees: this.employees,
        indoorCustomers,
        inventory: this.inventory,
        customerManager: this.customerManager,
        checkoutManager: this.checkoutManager,
        cleanliness: this.cleanliness,
        taskManager: this.taskManager,
        shelfConfigs: this.shelfConfigs,
        warehouseConfigs: this.warehouseConfigs,
        productivityMultiplier: this.productivityMultiplier,
        cashierSpeedMultiplier: this.cashierSpeedMultiplier,
        cleanerSpeedMultiplier: this.cleanerSpeedMultiplier,
        restockThresholdRatio: this.restockThresholdRatio,
        onXpOrCompletion: () => {
          xpChanged = true;
        },
        onTaskCompleted: (role) => {
          this.onEmployeeTaskCompleted?.(role);
        },
      });
      if (changed) dirty = true;
    }

    if (xpChanged) {
      dirty = true;
      this.saveToStorage();
    } else if (this.employees.length > 0) {
      this.saveThrottleTimer += dt;
      if (this.saveThrottleTimer >= 8) {
        this.saveThrottleTimer = 0;
        this.saveToStorage();
      }
    }

    return dirty;
  }

  // --- Snapshot for HUD & React Modals ---
  public getSnapshot(): EmployeesStateSnapshot {
    const records = this.employees.map((e) => e.toRecord());
    const cleanliness = this.cleanliness.getSnapshot();
    const hasManager = records.some(
      (e) => e.role === 'STORE_MANAGER' || e.assignedTask === 'SUPERVISE_STORE'
    );

    let activeWorkingCount = 0;
    let onBreakCount = 0;
    let offDutyCount = 0;
    let activeTaskCount = 0;

    for (const r of records) {
      if (r.state === 'BREAK') {
        onBreakCount += 1;
      } else if (r.state === 'OFF_DUTY') {
        offDutyCount += 1;
      } else {
        activeWorkingCount += 1;
        if (r.state !== 'IDLE') {
          activeTaskCount += 1;
        }
      }
    }

    const managerRecommendations = hasManager
      ? this.taskManager.generateManagerRecommendations({
          employees: records,
          inventory: this.inventory,
          shelfConfigs: this.shelfConfigs,
          customerStats: this.customerManager.getStats(),
          cleanliness,
          checkoutMode: this.checkoutMode,
        })
      : [];

    return {
      employees: records,
      candidates: this.candidates.map((c) => ({ ...c, appearance: { ...c.appearance } })),
      maxEmployees: this.maxEmployees,
      totalEmployees: records.length,
      activeWorkingCount,
      onBreakCount,
      offDutyCount,
      activeTaskCount,
      dailyPayroll: this.payroll.getDailyPayrollTotal(records),
      checkoutMode: this.checkoutMode,
      unpaidWagesTotal: this.payroll.getUnpaidWagesTotal(),
      unpaidWageRecords: this.payroll.getUnpaidWageRecords(),
      payrollHistory: this.payroll.getPayrollHistory(),
      cleanliness,
      managerRecommendations,
      hasManager,
      latestPayrollWarning: this.payroll.getLatestWarning(),
    };
  }

  // --- Internal Spawning & Interactable Registration ---
  private spawnEmployeeInstance(record: EmployeeRecord, slotIndex: number): EmployeeAI {
    const rig = this.factory.createEmployeeRig(record.name, record.role, record.appearance);
    const emp = new EmployeeAI({
      record,
      rig,
      slotIndex,
      navigation: this.navigation,
      collisions: this.collisions,
    });
    this.root.add(rig.root);
    this.registerEmployeeInteractable(emp);
    return emp;
  }

  private registerEmployeeInteractable(emp: EmployeeAI): void {
    this.interactions.register({
      id: `employee-${emp.id}`,
      name: emp.name,
      object: emp.rig.hitProxy,
      highlightMeshes: [],
      maxDistance: 3.1,
      getName: () => emp.getInspectSummary().name,
      getActionLabel: () => emp.getInspectSummary().actionLabel,
      getDetailText: () => emp.getInspectSummary().detailText,
      onInteract: () => {
        const info = emp.getInspectSummary();
        return {
          message: `${info.name}: ${info.actionLabel} (${info.detailText})`,
          sound: 'ui',
        };
      },
    });
  }

  // --- Persistence ---
  private saveToStorage(): void {
    try {
      const payload: EmployeesSaveData = {
        version: 1,
        savedAt: Date.now(),
        maxEmployees: this.maxEmployees,
        checkoutMode: this.checkoutMode,
        nextEmpSeq: this.nextEmpSeq,
        employees: this.employees.map((e) => e.toRecord()),
      };
      window.localStorage.setItem(EMPLOYEES_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota restrictions safely
    }
  }

  private loadFromStorage(): void {
    try {
      const raw = window.localStorage.getItem(EMPLOYEES_STORAGE_KEY);
      if (!raw) return;

      const parsed = JSON.parse(raw) as Partial<EmployeesSaveData>;
      if (!parsed || parsed.version !== 1) return;

      if (
        typeof parsed.maxEmployees === 'number' &&
        Number.isFinite(parsed.maxEmployees) &&
        parsed.maxEmployees >= 5 &&
        parsed.maxEmployees <= 30
      ) {
        this.maxEmployees = Math.floor(parsed.maxEmployees);
      }

      if (parsed.checkoutMode === 'auto' || parsed.checkoutMode === 'manual') {
        this.checkoutMode = parsed.checkoutMode;
      }

      if (typeof parsed.nextEmpSeq === 'number' && parsed.nextEmpSeq >= 1) {
        this.nextEmpSeq = Math.floor(parsed.nextEmpSeq);
      }

      if (Array.isArray(parsed.employees)) {
        const validRecords = parsed.employees.slice(0, this.maxEmployees);
        for (let i = 0; i < validRecords.length; i++) {
          const item = validRecords[i] as Partial<EmployeeRecord>;
          if (!item || typeof item.id !== 'string' || typeof item.name !== 'string') continue;
          if (!isValidRole(item.role)) continue;

          const appearance = isValidAppearance(item.appearance)
            ? item.appearance
            : EmployeeFactory.generateRandomAppearance();
          const skillLevel =
            typeof item.skillLevel === 'number' && Number.isFinite(item.skillLevel)
              ? Math.max(1, Math.min(5, Math.floor(item.skillLevel)))
              : 1;
          const productivity =
            typeof item.productivity === 'number' && Number.isFinite(item.productivity)
              ? Math.max(0.75, Math.min(2.0, item.productivity))
              : Math.round((0.9 + (skillLevel - 1) * 0.18) * 100) / 100;
          const salaryPerDay =
            typeof item.salaryPerDay === 'number' && Number.isFinite(item.salaryPerDay)
              ? roundCurrency(Math.max(20, item.salaryPerDay))
              : EMPLOYEE_ROLE_META[item.role].baseSalary;
          const shift: EmployeeShift = isValidShift(item.shift) ? item.shift : 'full_day';
          const assignedTask: EmployeeTaskType = isValidTask(item.assignedTask)
            ? item.assignedTask
            : 'AUTO';

          // If an employee had carried stock when the browser exited, return it safely to warehouse
          if (
            typeof item.carryingProductId === 'string' &&
            typeof item.carryingQuantity === 'number' &&
            item.carryingQuantity > 0
          ) {
            this.inventory.returnStockToWarehouseForEmployee(
              item.carryingProductId,
              Math.floor(item.carryingQuantity)
            );
          }

          const fallbackSpot = this.navigation.getIdleHomeSpot(item.role, i);
          const posX =
            item.position && typeof item.position.x === 'number' && Number.isFinite(item.position.x)
              ? THREE.MathUtils.clamp(item.position.x, -7.4, 7.4)
              : fallbackSpot.x;
          const posZ =
            item.position && typeof item.position.z === 'number' && Number.isFinite(item.position.z)
              ? THREE.MathUtils.clamp(item.position.z, -8.3, 8.6)
              : fallbackSpot.z;

          const cleanRecord: EmployeeRecord = {
            id: item.id,
            name: item.name,
            role: item.role,
            appearance,
            salaryPerDay,
            skillLevel,
            productivity,
            experience:
              typeof item.experience === 'number' && Number.isFinite(item.experience)
                ? Math.max(0, Math.floor(item.experience))
                : (skillLevel - 1) * 120,
            shift,
            assignedTask,
            state: 'IDLE',
            statusText: 'Ready for tasks',
            hiredDay:
              typeof item.hiredDay === 'number' && Number.isFinite(item.hiredDay)
                ? Math.max(1, Math.floor(item.hiredDay))
                : 1,
            position: { x: posX, z: posZ },
            carryingProductId: null,
            carryingQuantity: 0,
            tasksCompleted:
              typeof item.tasksCompleted === 'number' && Number.isFinite(item.tasksCompleted)
                ? Math.max(0, Math.floor(item.tasksCompleted))
                : 0,
          };

          const emp = this.spawnEmployeeInstance(cleanRecord, i);
          this.employees.push(emp);
        }
      }
    } catch {
      // Recover cleanly on corrupted LocalStorage data
      this.employees = [];
    }
  }

  public dispose(): void {
    for (const emp of this.employees) {
      this.interactions.unregister(`employee-${emp.id}`);
      this.root.remove(emp.rig.root);
      emp.rig.disposeInstance();
    }
    this.employees = [];
    this.root.remove(this.cleanliness.root);
    this.cleanliness.dispose();
    this.factory.dispose();
    this.listeners.clear();
  }
}
