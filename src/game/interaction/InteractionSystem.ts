import * as THREE from 'three';
import type { InteractableDefinition, InteractableInfo, InteractionResult } from '../types';

const _centerNdc = new THREE.Vector2(0, 0);
const _objPos = new THREE.Vector3();
const _camForward = new THREE.Vector3();
const _toObj = new THREE.Vector3();

/**
 * Reusable, extensible First-Person Interaction System.
 * Supports center-screen raycasting with friendly proximity fallback and distance gating.
 */
export class InteractionSystem {
  private interactables = new Map<string, InteractableDefinition>();
  private raycaster = new THREE.Raycaster();
  private activeDef: InteractableDefinition | null = null;
  private activeInfo: InteractableInfo | null = null;
  private lastCheckTime = 0;
  private nearbyDefs: InteractableDefinition[] = [];
  private nearbyRoots: THREE.Object3D[] = [];

  constructor() {
    this.raycaster.far = 4.6;
  }

  public register(def: InteractableDefinition): void {
    this.interactables.set(def.id, def);
  }

  public registerMany(defs: InteractableDefinition[]): void {
    for (const def of defs) {
      this.register(def);
    }
  }

  public unregister(id: string): void {
    if (this.activeDef?.id === id) {
      this.activeDef = null;
      this.activeInfo = null;
    }
    this.interactables.delete(id);
  }

  public clear(): void {
    this.interactables.clear();
    this.activeDef = null;
    this.activeInfo = null;
    this.nearbyDefs.length = 0;
    this.nearbyRoots.length = 0;
  }

  public getActiveInfo(): InteractableInfo | null {
    return this.activeInfo;
  }

  /**
   * Evaluates which registered interactive object the player is looking at within range.
   * Distance-culls before raycasting with zero per-frame array allocations for 150+ FPS performance.
   */
  public update(camera: THREE.Camera, playerPos: THREE.Vector3, nowMs: number): InteractableInfo | null {
    if (nowMs - this.lastCheckTime < 65) {
      return this.activeInfo;
    }
    this.lastCheckTime = nowMs;

    if (this.interactables.size === 0) {
      this.activeDef = null;
      this.activeInfo = null;
      return null;
    }

    this.nearbyDefs.length = 0;
    this.nearbyRoots.length = 0;

    // Distance-cull interactables BEFORE raycasting so distant shelves/props are never tested
    for (const def of this.interactables.values()) {
      def.object.getWorldPosition(_objPos);
      const dx = playerPos.x - _objPos.x;
      const dz = playerPos.z - _objPos.z;
      const cullRange = def.maxDistance + 2.4;
      if (dx * dx + dz * dz <= cullRange * cullRange) {
        this.nearbyDefs.push(def);
        this.nearbyRoots.push(def.object);
      }
    }

    if (this.nearbyDefs.length === 0) {
      this.activeDef = null;
      this.activeInfo = null;
      return null;
    }

    // 1. Primary check: exact center-screen raycast against nearby interactables only
    this.raycaster.setFromCamera(_centerNdc, camera);
    const hits = this.raycaster.intersectObjects(this.nearbyRoots, true);

    let matchedDef: InteractableDefinition | null = null;
    let matchedDist = Infinity;

    for (const hit of hits) {
      const def = this.findOwnerDefinition(hit.object, this.nearbyDefs);
      if (def && hit.distance <= def.maxDistance) {
        matchedDef = def;
        matchedDist = hit.distance;
        break;
      }
    }

    // 2. Friendly proximity cone fallback (only when center ray misses small objects, e.g. door sign)
    if (!matchedDef) {
      camera.getWorldDirection(_camForward);
      let bestScore = -1;

      for (const def of this.nearbyDefs) {
        def.object.getWorldPosition(_objPos);
        if (_objPos.y < 0.2) _objPos.y = 1.15;
        const dist = playerPos.distanceTo(_objPos);
        if (dist > def.maxDistance) continue;

        _toObj.subVectors(_objPos, camera.position).normalize();
        const alignment = _camForward.dot(_toObj);
        if (alignment > 0.88) {
          const score = alignment / (0.4 + dist * 0.45);
          if (score > bestScore) {
            bestScore = score;
            matchedDef = def;
            matchedDist = dist;
          }
        }
      }
    }

    this.activeDef = matchedDef;
    if (matchedDef) {
      this.activeInfo = {
        id: matchedDef.id,
        name: matchedDef.getName ? matchedDef.getName() : matchedDef.name,
        actionLabel: matchedDef.getActionLabel(),
        detailText: matchedDef.getDetailText ? matchedDef.getDetailText() : undefined,
        distance: matchedDist,
      };
    } else {
      this.activeInfo = null;
    }

    return this.activeInfo;
  }

  public triggerActive(): InteractionResult | null {
    if (!this.activeDef) return null;
    const result = this.activeDef.onInteract();
    // Refresh dynamic name, action label, and detail text immediately after interaction
    if (this.activeInfo) {
      this.activeInfo = {
        ...this.activeInfo,
        name: this.activeDef.getName ? this.activeDef.getName() : this.activeDef.name,
        actionLabel: this.activeDef.getActionLabel(),
        detailText: this.activeDef.getDetailText ? this.activeDef.getDetailText() : undefined,
      };
    }
    return result;
  }

  private findOwnerDefinition(
    obj: THREE.Object3D,
    defs: InteractableDefinition[]
  ): InteractableDefinition | null {
    let curr: THREE.Object3D | null = obj;
    while (curr) {
      for (const def of defs) {
        if (def.object === curr) return def;
      }
      curr = curr.parent;
    }
    return null;
  }
}
