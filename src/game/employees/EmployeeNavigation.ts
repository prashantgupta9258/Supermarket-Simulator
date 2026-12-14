import * as THREE from 'three';
import {
  CustomerNavigation,
  type NavNode,
  type NavPoint,
  type ShelfStandTarget,
} from '../customers/CustomerNavigation';
import type { EmployeeRole, ShelfSlotConfig, WarehouseBoxSlotConfig } from '../types';

export interface StaffStandTarget {
  x: number;
  z: number;
  facingYaw: number;
}

/**
 * Employee Navigation Graph extending the supermarket retail aisles with
 * Cashier Booth access, Storage Archway, Warehouse Racks, Break Area, and Manager Patrols.
 * Reuses CustomerNavigation.getShelfStandTarget() for exact shelf alignment.
 */
export class EmployeeNavigation {
  private customerNav = new CustomerNavigation();
  private nodes = new Map<string, NavNode>();

  private breakSpots: StaffStandTarget[] = [
    { x: 7.3, z: -6.45, facingYaw: Math.PI },
    { x: 6.1, z: -6.45, facingYaw: Math.PI },
    { x: 4.9, z: -6.45, facingYaw: Math.PI },
    { x: 3.7, z: -6.45, facingYaw: Math.PI },
    { x: 2.5, z: -6.45, facingYaw: Math.PI },
    { x: 7.3, z: -7.5, facingYaw: -Math.PI * 0.5 },
    { x: 4.1, z: -7.45, facingYaw: 0 },
    { x: -3.2, z: -6.55, facingYaw: Math.PI },
    { x: -4.4, z: -6.55, facingYaw: Math.PI },
    { x: -2.0, z: -6.55, facingYaw: Math.PI },
  ];

  private managerPatrolPoints: StaffStandTarget[] = [
    { x: 0.0, z: 5.8, facingYaw: Math.PI },
    { x: -2.3, z: 3.35, facingYaw: -Math.PI * 0.35 },
    { x: -2.3, z: -0.5, facingYaw: 0 },
    { x: 2.3, z: -0.5, facingYaw: Math.PI },
    { x: 0.0, z: -4.35, facingYaw: 0 },
    { x: 0.0, z: -7.35, facingYaw: Math.PI },
    { x: 6.5, z: 1.5, facingYaw: -Math.PI * 0.5 },
  ];

  constructor() {
    this.buildStaffGraph();
  }

  private addNode(id: string, x: number, z: number, neighbors: string[]): void {
    this.nodes.set(id, { id, x, z, neighbors });
  }

  private buildStaffGraph(): void {
    // Retail Lobby & Cashier Booth (behind Checkout Counter X = -5.0, Z = 5.8, clear of stool at -6.28, 6.22)
    this.addNode('lobby-mid', 0.0, 6.0, ['s-center', 'chk-entry']);
    this.addNode('chk-entry', -2.9, 4.3, ['lobby-mid', 's-lane1']);
    this.addNode('cashier-entry', -7.25, 4.35, ['s-lane0', 'cashier-booth']);
    this.addNode('cashier-booth', -6.45, 5.45, ['cashier-entry']);

    // South Cross Corridor (z = +3.35)
    this.addNode('s-lane0', -6.6, 3.35, ['m0-s', 's-lane1', 'cashier-entry']);
    this.addNode('s-lane1', -2.3, 3.35, ['s-lane0', 'm1-s', 's-center', 'chk-entry']);
    this.addNode('s-center', 0.0, 3.35, ['s-lane1', 'lobby-mid', 's-lane2']);
    this.addNode('s-lane2', 2.3, 3.35, ['s-center', 'm2-s', 's-lane3']);
    this.addNode('s-lane3', 6.5, 3.35, ['s-lane2', 'm3-s']);

    // 4 Retail Aisles
    this.addNode('m0-s', -6.6, 1.2, ['s-lane0', 'm0-c']);
    this.addNode('m0-c', -6.6, -0.5, ['m0-s', 'm0-n']);
    this.addNode('m0-n', -6.6, -2.2, ['m0-c', 'n-lane0']);

    this.addNode('m1-s', -2.3, 1.2, ['s-lane1', 'm1-c']);
    this.addNode('m1-c', -2.3, -0.5, ['m1-s', 'm1-n']);
    this.addNode('m1-n', -2.3, -2.2, ['m1-c', 'n-lane1']);

    this.addNode('m2-s', 2.3, 1.2, ['s-lane2', 'm2-c']);
    this.addNode('m2-c', 2.3, -0.5, ['m2-s', 'm2-n']);
    this.addNode('m2-n', 2.3, -2.2, ['m2-c', 'n-lane2']);

    this.addNode('m3-s', 6.5, 1.8, ['s-lane3', 'm3-c']);
    this.addNode('m3-c', 6.5, -0.1, ['m3-s', 'm3-n']);
    this.addNode('m3-n', 6.5, -2.3, ['m3-c', 'n-lane3']);

    // North Cross Corridor (z = -4.35) + Storage Archway (x = 0, z = -5.6)
    this.addNode('n-lane0', -6.6, -4.35, ['m0-n', 'n-lane1']);
    this.addNode('n-lane1', -2.3, -4.35, ['n-lane0', 'm1-n', 'n-arch-s']);
    this.addNode('n-arch-s', 0.0, -4.35, ['n-lane1', 'n-lane2', 'wh-arch']);
    this.addNode('n-lane2', 2.3, -4.35, ['n-arch-s', 'm2-n', 'n-lane3']);
    this.addNode('n-lane3', 6.5, -4.35, ['n-lane2', 'm3-n']);

    // Warehouse Storage Room (z ∈ [-8.5, -6.0], clear of racks at z=-9.15 & pallet at -7.6,-6.95)
    this.addNode('wh-arch', 0.0, -5.65, ['n-arch-s', 'wh-center']);
    this.addNode('wh-center', 0.0, -7.45, ['wh-arch', 'wh-mid-w', 'wh-mid-e']);
    this.addNode('wh-mid-w', -3.0, -7.5, ['wh-center', 'wh-west']);
    this.addNode('wh-west', -5.4, -7.65, ['wh-mid-w']);
    this.addNode('wh-mid-e', 3.0, -7.45, ['wh-center', 'wh-east', 'wh-break-e']);
    this.addNode('wh-east', 5.8, -7.65, ['wh-mid-e', 'wh-break-e']);
    this.addNode('wh-break-e', 6.2, -6.55, ['wh-mid-e', 'wh-east']);
  }

  public enableExpansionZoneNodes(
    unlockedShelfIsland: boolean,
    unlockedWarehouseAnnex: boolean
  ): void {
    const link = (a: string, b: string) => {
      const node = this.nodes.get(a);
      if (node && !node.neighbors.includes(b)) node.neighbors.push(b);
    };

    if (unlockedShelfIsland && !this.nodes.has('exp-island-n')) {
      this.addNode('exp-island-w', 1.85, 5.35, ['lobby-mid', 's-lane2', 'exp-island-n', 'exp-island-s']);
      this.addNode('exp-island-n', 3.55, 4.15, ['s-lane2', 's-lane3', 'exp-island-w']);
      this.addNode('exp-island-s', 3.55, 6.55, ['lobby-mid', 'exp-island-w']);
      link('lobby-mid', 'exp-island-w');
      link('lobby-mid', 'exp-island-s');
      link('s-lane2', 'exp-island-w');
      link('s-lane2', 'exp-island-n');
      link('s-lane3', 'exp-island-n');
    }

    if (unlockedWarehouseAnnex && !this.nodes.has('wh-annex')) {
      this.addNode('wh-annex', 7.0, -7.85, ['wh-east', 'wh-break-e']);
      link('wh-east', 'wh-annex');
      link('wh-break-e', 'wh-annex');
    }
  }

  public getCashierStationTarget(): StaffStandTarget {
    // Behind Checkout Lane 01 (-X side, clear of stool at -6.28, 6.22), facing +X toward scanner & customer
    return { x: -6.45, z: 5.45, facingYaw: Math.PI * 0.5 };
  }

  public getShelfStandTarget(slot: ShelfSlotConfig): ShelfStandTarget {
    return this.customerNav.getShelfStandTarget(slot);
  }

  public getWarehouseSlotStandTarget(slot: WarehouseBoxSlotConfig): StaffStandTarget {
    const [bx, , bz] = slot.position;
    // East Annex rack faces West (-X): stand at x = 7.05 facing East (+PI/2)
    if (slot.id.startsWith('exp-wh-')) {
      return {
        x: 7.05,
        z: THREE.MathUtils.clamp(bz, -8.55, -7.1),
        facingYaw: Math.PI * 0.5,
      };
    }
    // North racks sit along z = -9.15 (front edge z = -8.59); stand comfortably at z = -7.85 facing north (PI)
    const x = THREE.MathUtils.clamp(bx, -6.35, 7.2);
    const z = Math.max(bz + 1.18, -7.85);
    return { x, z, facingYaw: Math.PI };
  }

  public getBreakSpot(index: number): StaffStandTarget {
    return this.breakSpots[Math.abs(index) % this.breakSpots.length];
  }

  public getManagerPatrolPoint(index: number): StaffStandTarget {
    return this.managerPatrolPoints[Math.abs(index) % this.managerPatrolPoints.length];
  }

  public getIdleHomeSpot(role: EmployeeRole, index: number): StaffStandTarget {
    if (role === 'CASHIER') return this.getCashierStationTarget();
    if (role === 'WAREHOUSE_WORKER') {
      const xs = [-2.2, 0.0, 2.2, 4.4];
      return { x: xs[index % xs.length], z: -7.35, facingYaw: Math.PI };
    }
    if (role === 'SHELF_STOCKER') {
      const spots: StaffStandTarget[] = [
        { x: -1.6, z: -7.1, facingYaw: 0 },
        { x: 1.6, z: -7.1, facingYaw: 0 },
        { x: 0.0, z: -4.35, facingYaw: 0 },
      ];
      return spots[index % spots.length];
    }
    if (role === 'CLEANER') {
      const spots: StaffStandTarget[] = [
        { x: 2.3, z: 3.35, facingYaw: Math.PI },
        { x: -2.3, z: 3.35, facingYaw: Math.PI },
        { x: 0.0, z: 6.2, facingYaw: Math.PI },
      ];
      return spots[index % spots.length];
    }
    return this.getManagerPatrolPoint(index);
  }

  private findNearestNode(x: number, z: number): NavNode {
    // Keep warehouse and retail nodes strictly separated across the partition wall at z = -5.6
    const inWarehouse = z < -5.65;
    let best: NavNode | null = null;
    let bestDistSq = Infinity;

    for (const node of this.nodes.values()) {
      const nodeInWarehouse = node.z < -5.65;
      if (inWarehouse !== nodeInWarehouse && node.id !== 'wh-arch') continue;

      const dx = node.x - x;
      const dz = node.z - z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = node;
      }
    }

    return best ?? this.nodes.get('wh-center')!;
  }

  /**
   * A* pathfinding across the full employee navigation graph (retail + cashier + warehouse).
   */
  public findPath(from: NavPoint, to: NavPoint): NavPoint[] {
    const startNode = this.findNearestNode(from.x, from.z);
    const goalNode = this.findNearestNode(to.x, to.z);

    // Direct short walk if sharing same node on the same side of partition wall
    if (startNode.id === goalNode.id && (from.z < -5.6) === (to.z < -5.6)) {
      return [{ x: to.x, z: to.z }];
    }

    const openSet = new Set<string>([startNode.id]);
    const cameFrom = new Map<string, string>();
    const gScore = new Map<string, number>([[startNode.id, 0]]);
    const fScore = new Map<string, number>([
      [startNode.id, Math.hypot(goalNode.x - startNode.x, goalNode.z - startNode.z)],
    ]);

    while (openSet.size > 0) {
      let currentId = '';
      let lowestF = Infinity;
      for (const id of openSet) {
        const f = fScore.get(id) ?? Infinity;
        if (f < lowestF) {
          lowestF = f;
          currentId = id;
        }
      }

      if (currentId === goalNode.id) {
        const nodePath: NavNode[] = [];
        let curr: string | undefined = currentId;
        while (curr) {
          const n = this.nodes.get(curr);
          if (n) nodePath.push(n);
          curr = cameFrom.get(curr);
        }
        nodePath.reverse();

        const points: NavPoint[] = nodePath.map((n) => ({ x: n.x, z: n.z }));
        if (points.length > 1) {
          const d0 = Math.hypot(points[0].x - from.x, points[0].z - from.z);
          if (d0 < 0.5) points.shift();
        }

        const last = points[points.length - 1];
        if (!last || Math.hypot(last.x - to.x, last.z - to.z) > 0.15) {
          points.push({ x: to.x, z: to.z });
        }
        return points;
      }

      openSet.delete(currentId);
      const currentNode = this.nodes.get(currentId)!;
      const currentG = gScore.get(currentId) ?? Infinity;

      for (const neighborId of currentNode.neighbors) {
        const neighbor = this.nodes.get(neighborId);
        if (!neighbor) continue;

        const stepCost = Math.hypot(neighbor.x - currentNode.x, neighbor.z - currentNode.z);
        const tentativeG = currentG + stepCost;

        if (tentativeG < (gScore.get(neighborId) ?? Infinity)) {
          cameFrom.set(neighborId, currentId);
          gScore.set(neighborId, tentativeG);
          const h = Math.hypot(goalNode.x - neighbor.x, goalNode.z - neighbor.z);
          fScore.set(neighborId, tentativeG + h);
          openSet.add(neighborId);
        }
      }
    }

    return [{ x: to.x, z: to.z }];
  }
}
