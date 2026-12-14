import * as THREE from 'three';
import type { ShelfSlotConfig } from '../types';

export interface NavNode {
  id: string;
  x: number;
  z: number;
  neighbors: string[];
}

export interface NavPoint {
  x: number;
  z: number;
}

export interface QueueSlotTransform {
  x: number;
  z: number;
  facingYaw: number;
}

export interface ShelfStandTarget {
  x: number;
  z: number;
  facingYaw: number;
}

/**
 * Lightweight waypoint navigation graph aligned precisely to the existing
 * SupermarketBuilder aisles, lobby, checkout queue, and exterior sidewalk.
 * Guarantees customers navigate cleanly without clipping shelves or walls.
 */
export class CustomerNavigation {
  private nodes = new Map<string, NavNode>();
  private queueSlots: QueueSlotTransform[] = [];

  constructor() {
    this.buildGraph();
    this.buildQueueSlots();
  }

  private addNode(id: string, x: number, z: number, neighbors: string[]): void {
    this.nodes.set(id, { id, x, z, neighbors });
  }

  private buildGraph(): void {
    // Exterior sidewalk & entrance threshold
    this.addNode('ext-west', -8.2, 13.6, ['ext-mid-w']);
    this.addNode('ext-mid-w', -3.6, 12.8, ['ext-west', 'ext-door']);
    this.addNode('ext-east', 8.2, 13.6, ['ext-mid-e']);
    this.addNode('ext-mid-e', 3.6, 12.8, ['ext-east', 'ext-door']);
    this.addNode('ext-door', 0.0, 11.4, ['ext-mid-w', 'ext-mid-e', 'lobby-door']);

    // Interior entrance lobby (clear between Checkout X=-4.19 and Baskets X=+2.63)
    this.addNode('lobby-door', 0.0, 8.8, ['ext-door', 'lobby-mid', 'chk-exit']);
    this.addNode('lobby-mid', 0.0, 6.0, ['lobby-door', 's-center', 'chk-entry']);
    this.addNode('chk-exit', -2.0, 8.2, ['lobby-door', 'chk-front']);
    this.addNode('chk-front', -3.15, 6.4, ['chk-exit', 'chk-entry']);
    this.addNode('chk-entry', -2.9, 4.3, ['chk-front', 'lobby-mid', 's-lane1']);

    // South Cross Corridor (z = +3.35, clear between gondolas z=2.28 and checkout z=4.24)
    this.addNode('s-lane0', -6.6, 3.35, ['m0-s', 's-lane1']);
    this.addNode('s-lane1', -2.3, 3.35, ['s-lane0', 'm1-s', 's-center', 'chk-entry']);
    this.addNode('s-center', 0.0, 3.35, ['s-lane1', 'lobby-mid', 's-lane2']);
    this.addNode('s-lane2', 2.3, 3.35, ['s-center', 'm2-s', 's-lane3']);
    this.addNode('s-lane3', 6.5, 3.35, ['s-lane2', 'm3-s']);

    // 4 Walkable Vertical Aisle Lanes (x = -6.6, -2.3, +2.3, +6.5)
    // Lane 0: West Wall Shelf (-7.98) <-> Gondola 1 (-5.25)
    this.addNode('m0-s', -6.6, 1.2, ['s-lane0', 'm0-c']);
    this.addNode('m0-c', -6.6, -0.5, ['m0-s', 'm0-n']);
    this.addNode('m0-n', -6.6, -2.2, ['m0-c', 'n-lane0']);

    // Lane 1: Gondola 1 (-3.95) <-> Gondola 2 (-0.65)
    this.addNode('m1-s', -2.3, 1.2, ['s-lane1', 'm1-c']);
    this.addNode('m1-c', -2.3, -0.5, ['m1-s', 'm1-n']);
    this.addNode('m1-n', -2.3, -2.2, ['m1-c', 'n-lane1']);

    // Lane 2: Gondola 2 (+0.65) <-> Gondola 3 (+3.95)
    this.addNode('m2-s', 2.3, 1.2, ['s-lane2', 'm2-c']);
    this.addNode('m2-c', 2.3, -0.5, ['m2-s', 'm2-n']);
    this.addNode('m2-n', 2.3, -2.2, ['m2-c', 'n-lane2']);

    // Lane 3: Gondola 3 (+5.25) <-> East Chillers (+7.79)
    this.addNode('m3-s', 6.5, 1.8, ['s-lane3', 'm3-c']);
    this.addNode('m3-c', 6.5, -0.1, ['m3-s', 'm3-n']);
    this.addNode('m3-n', 6.5, -2.3, ['m3-c', 'n-lane3']);

    // North Cross Corridor (z = -4.35, clear between gondolas z=-3.28 and partition z=-5.38)
    this.addNode('n-lane0', -6.6, -4.35, ['m0-n', 'n-lane1']);
    this.addNode('n-lane1', -2.3, -4.35, ['n-lane0', 'm1-n', 'n-lane2']);
    this.addNode('n-lane2', 2.3, -4.35, ['n-lane1', 'm2-n', 'n-lane3']);
    this.addNode('n-lane3', 6.5, -4.35, ['n-lane2', 'm3-n']);
  }

  /**
   * Dynamically registers walkable loop waypoints around the Front Feature Display Island
   * once that expansion zone is unlocked, keeping customers clear of its collider.
   */
  public enableExpansionZoneNodes(unlockedShelfIsland: boolean): void {
    if (!unlockedShelfIsland || this.nodes.has('exp-island-n')) return;

    this.addNode('exp-island-w', 1.85, 5.35, ['lobby-mid', 's-lane2', 'exp-island-n', 'exp-island-s']);
    this.addNode('exp-island-n', 3.55, 4.15, ['s-lane2', 's-lane3', 'exp-island-w']);
    this.addNode('exp-island-s', 3.55, 6.55, ['lobby-mid', 'exp-island-w']);

    const link = (a: string, b: string) => {
      const node = this.nodes.get(a);
      if (node && !node.neighbors.includes(b)) node.neighbors.push(b);
    };
    link('lobby-mid', 'exp-island-w');
    link('lobby-mid', 'exp-island-s');
    link('s-lane2', 'exp-island-w');
    link('s-lane2', 'exp-island-n');
    link('s-lane3', 'exp-island-n');
  }

  private buildQueueSlots(): void {
    // Organized queue standing along the customer (+X) side of Checkout Counter (-4.19, z 4.24..7.36)
    // Facing -X (-Math.PI/2) at the front, smoothly curving along the open lobby behind.
    this.queueSlots = [
      { x: -3.22, z: 6.1, facingYaw: -Math.PI * 0.5 },
      { x: -3.12, z: 4.9, facingYaw: 0.08 },
      { x: -2.85, z: 3.8, facingYaw: 0.22 },
      { x: -1.85, z: 3.55, facingYaw: -Math.PI * 0.42 },
      { x: -0.85, z: 3.55, facingYaw: -Math.PI * 0.5 },
      { x: 0.15, z: 3.55, facingYaw: -Math.PI * 0.5 },
      { x: 1.15, z: 3.55, facingYaw: -Math.PI * 0.5 },
      { x: 2.15, z: 3.55, facingYaw: -Math.PI * 0.5 },
      { x: 3.15, z: 3.55, facingYaw: -Math.PI * 0.5 },
      { x: 4.15, z: 3.55, facingYaw: -Math.PI * 0.5 },
      { x: 5.15, z: 3.55, facingYaw: -Math.PI * 0.5 },
      { x: 6.15, z: 3.55, facingYaw: -Math.PI * 0.5 },
    ];
  }

  public getSpawnPoint(side: 'west' | 'east'): NavPoint {
    const node = this.nodes.get(side === 'west' ? 'ext-west' : 'ext-east')!;
    return { x: node.x, z: node.z + (Math.random() - 0.5) * 0.5 };
  }

  public getEntranceInteriorPoint(): NavPoint {
    return { x: (Math.random() - 0.5) * 0.6, z: 7.4 };
  }

  public getExitPoint(side: 'west' | 'east'): NavPoint {
    const node = this.nodes.get(side === 'west' ? 'ext-west' : 'ext-east')!;
    return { x: node.x, z: node.z };
  }

  public getQueueSlot(index: number): QueueSlotTransform {
    const clamped = Math.max(0, Math.min(index, this.queueSlots.length - 1));
    return this.queueSlots[clamped];
  }

  /**
   * Computes a walkable stand position directly in front of any shelf slot
   * so customers face the exact product bay without intersecting the shelf.
   */
  public getShelfStandTarget(slot: ShelfSlotConfig): ShelfStandTarget {
    const [sx, , sz] = slot.surfacePosition;
    const [nx, , nz] = slot.facingNormal;

    // Stand 0.85m outward from shelf surface center (always lands cleanly inside the lane)
    const standDistance = slot.depth * 0.5 + 0.62;
    let x = sx + nx * standDistance;
    const z = sz + nz * standDistance;

    // Clamp gently into the walkable aisle corridors
    x = THREE.MathUtils.clamp(x, -7.2, 7.15);

    // Facing yaw looking directly at the shelf (-nx, -nz)
    const facingYaw = Math.atan2(-nx, -nz);
    return { x, z, facingYaw };
  }

  /**
   * Finds the nearest graph node to an arbitrary XZ world position,
   * preferring nodes on the same side of the front wall (interior vs exterior).
   */
  private findNearestNode(x: number, z: number): NavNode {
    const isOutside = z > 10.0;
    let best: NavNode | null = null;
    let bestDistSq = Infinity;

    for (const node of this.nodes.values()) {
      const nodeOutside = node.z > 10.0;
      // Avoid picking an interior node from outside across glass windows
      if (isOutside !== nodeOutside) continue;

      const dx = node.x - x;
      const dz = node.z - z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = node;
      }
    }

    if (best) return best;
    return this.nodes.get('lobby-door')!;
  }

  /**
   * A* pathfinding over the supermarket waypoint graph from `from` to `to`.
   */
  public findPath(from: NavPoint, to: NavPoint): NavPoint[] {
    const startNode = this.findNearestNode(from.x, from.z);
    const goalNode = this.findNearestNode(to.x, to.z);

    // If both share the same local node and are on the same side of the storefront, go direct
    if (startNode.id === goalNode.id && (from.z > 10) === (to.z > 10)) {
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
        // Reconstruct node sequence
        const nodePath: NavNode[] = [];
        let curr: string | undefined = currentId;
        while (curr) {
          const n = this.nodes.get(curr);
          if (n) nodePath.push(n);
          curr = cameFrom.get(curr);
        }
        nodePath.reverse();

        const points: NavPoint[] = nodePath.map((n) => ({ x: n.x, z: n.z }));

        // Skip redundant first node if already very close to it
        if (points.length > 1) {
          const d0 = Math.hypot(points[0].x - from.x, points[0].z - from.z);
          if (d0 < 0.55) {
            points.shift();
          }
        }

        // Append exact final destination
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

    // Fallback direct point
    return [{ x: to.x, z: to.z }];
  }

  /**
   * Returns true if a point is near the sliding entrance doors (z = 10, x ∈ [-2.2, 2.2]).
   */
  public isNearEntranceDoor(x: number, z: number): boolean {
    return Math.abs(x) < 2.25 && z > 7.8 && z < 12.2;
  }
}
