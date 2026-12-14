import * as THREE from 'three';
import type { ColliderBox } from '../types';

/**
 * Spatial AABB collision registry with smooth cylinder-vs-AABB push-out.
 * Keeps the first-person player sliding cleanly along walls, shelves, and counters.
 */
export class CollisionSystem {
  private colliders = new Map<string, ColliderBox>();

  public addBox(id: string, minX: number, maxX: number, minZ: number, maxZ: number, enabled = true): void {
    this.colliders.set(id, {
      id,
      minX: Math.min(minX, maxX),
      maxX: Math.max(minX, maxX),
      minZ: Math.min(minZ, maxZ),
      maxZ: Math.max(minZ, maxZ),
      enabled,
    });
  }

  public addCenteredBox(
    id: string,
    centerX: number,
    centerZ: number,
    width: number,
    depth: number,
    enabled = true
  ): void {
    this.addBox(
      id,
      centerX - width * 0.5,
      centerX + width * 0.5,
      centerZ - depth * 0.5,
      centerZ + depth * 0.5,
      enabled
    );
  }

  public setEnabled(id: string, enabled: boolean): void {
    const c = this.colliders.get(id);
    if (c) c.enabled = enabled;
  }

  public remove(id: string): void {
    this.colliders.delete(id);
  }

  public clear(): void {
    this.colliders.clear();
  }

  /**
   * Resolves a proposed player XZ position against all enabled AABB colliders.
   * Performs 3 relaxation iterations so corners never jitter or tunnel.
   */
  public resolveMovement(position: THREE.Vector3, radius: number): void {
    for (let iter = 0; iter < 3; iter++) {
      let pushed = false;

      for (const box of this.colliders.values()) {
        if (!box.enabled) continue;

        const closestX = Math.max(box.minX, Math.min(position.x, box.maxX));
        const closestZ = Math.max(box.minZ, Math.min(position.z, box.maxZ));

        const dx = position.x - closestX;
        const dz = position.z - closestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < radius * radius) {
          pushed = true;
          if (distSq > 0.000001) {
            const dist = Math.sqrt(distSq);
            const overlap = radius - dist;
            position.x += (dx / dist) * overlap;
            position.z += (dz / dist) * overlap;
          } else {
            // Center is inside the AABB: push out along nearest edge
            const penLeft = Math.abs(position.x - box.minX);
            const penRight = Math.abs(box.maxX - position.x);
            const penTop = Math.abs(position.z - box.minZ);
            const penBottom = Math.abs(box.maxZ - position.z);
            const minPen = Math.min(penLeft, penRight, penTop, penBottom);

            if (minPen === penLeft) position.x = box.minX - radius;
            else if (minPen === penRight) position.x = box.maxX + radius;
            else if (minPen === penTop) position.z = box.minZ - radius;
            else position.z = box.maxZ + radius;
          }
        }
      }

      if (!pushed) break;
    }
  }
}
