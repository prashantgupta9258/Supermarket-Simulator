import * as THREE from 'three';
import type { CleanlinessSnapshot } from '../types';

export interface LitterItem {
  id: string;
  kind: 'cup' | 'wrapper' | 'receipt';
  x: number;
  z: number;
  mesh: THREE.Group;
}

const MAX_ACTIVE_LITTER = 12;

/**
 * Manages lightweight, non-colliding 3D cartoon floor litter occasionally dropped by shoppers
 * and cleaned up by Cleaner employees, plus the live store cleanliness score (0–100%).
 */
export class CleanlinessManager {
  public readonly root = new THREE.Group();

  private items: LitterItem[] = [];
  private nextSeq = 1;
  private totalCleaned = 0;
  private spawnTimer = 14;
  private litterIntervalMultiplier = 1.0;
  private litterPenaltyReduction = 0;

  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];

  private cupGeo: THREE.CylinderGeometry;
  private wrapperGeo: THREE.BoxGeometry;
  private receiptGeo: THREE.BoxGeometry;

  private cupMat: THREE.MeshStandardMaterial;
  private wrapperCoralMat: THREE.MeshStandardMaterial;
  private wrapperAmberMat: THREE.MeshStandardMaterial;
  private receiptMat: THREE.MeshStandardMaterial;

  constructor() {
    this.root.name = 'StoreLitter';

    this.cupGeo = this.trackGeo(new THREE.CylinderGeometry(0.042, 0.032, 0.1, 8));
    this.wrapperGeo = this.trackGeo(new THREE.BoxGeometry(0.11, 0.028, 0.07));
    this.receiptGeo = this.trackGeo(new THREE.BoxGeometry(0.12, 0.008, 0.06));

    this.cupMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 }));
    this.wrapperCoralMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.55 })
    );
    this.wrapperAmberMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.55 })
    );
    this.receiptMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.85 })
    );
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geos.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.mats.push(m);
    return m;
  }

  public setUpgradeModifiers(litterIntervalMultiplier: number, litterPenaltyReduction: number): void {
    this.litterIntervalMultiplier = Math.max(1.0, Math.min(2.5, litterIntervalMultiplier));
    this.litterPenaltyReduction = Math.max(0, Math.min(4, litterPenaltyReduction));
  }

  public update(
    dt: number,
    storeOpen: boolean,
    indoorCustomers: Array<{ x: number; z: number; browsing: boolean }>
  ): boolean {
    if (!storeOpen || this.items.length >= MAX_ACTIVE_LITTER) return false;

    const browsing = indoorCustomers.filter((c) => c.browsing);
    if (browsing.length === 0) return false;

    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return false;

    this.spawnTimer = (16 + Math.random() * 12) * this.litterIntervalMultiplier;
    const chosen = browsing[Math.floor(Math.random() * browsing.length)];
    const jitterX = (Math.random() - 0.5) * 0.45;
    const jitterZ = (Math.random() - 0.5) * 0.45;
    const lx = THREE.MathUtils.clamp(chosen.x + jitterX, -7.2, 7.1);
    const lz = THREE.MathUtils.clamp(chosen.z + jitterZ, -4.6, 8.2);

    this.spawnLitterAt(lx, lz);
    return true;
  }

  public spawnLitterAt(x: number, z: number): LitterItem {
    const id = `litter-${this.nextSeq++}`;
    const roll = Math.random();
    const kind: LitterItem['kind'] = roll < 0.35 ? 'cup' : roll < 0.72 ? 'wrapper' : 'receipt';

    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = Math.random() * Math.PI * 2;

    if (kind === 'cup') {
      const cup = new THREE.Mesh(this.cupGeo, this.cupMat);
      cup.rotation.z = Math.PI * 0.48;
      cup.position.y = 0.04;
      group.add(cup);
    } else if (kind === 'wrapper') {
      const mat = Math.random() < 0.5 ? this.wrapperCoralMat : this.wrapperAmberMat;
      const wrap = new THREE.Mesh(this.wrapperGeo, mat);
      wrap.position.y = 0.015;
      wrap.rotation.x = 0.14;
      group.add(wrap);
    } else {
      const rec = new THREE.Mesh(this.receiptGeo, this.receiptMat);
      rec.position.y = 0.008;
      group.add(rec);
    }

    this.root.add(group);
    const item: LitterItem = { id, kind, x, z, mesh: group };
    this.items.push(item);
    return item;
  }

  public getLitterById(id: string): LitterItem | undefined {
    return this.items.find((l) => l.id === id);
  }

  public findNearestAvailableLitter(
    x: number,
    z: number,
    reservedIds: Set<string>
  ): LitterItem | null {
    let best: LitterItem | null = null;
    let bestDistSq = Infinity;

    for (const item of this.items) {
      if (reservedIds.has(item.id)) continue;
      const dx = item.x - x;
      const dz = item.z - z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = item;
      }
    }
    return best;
  }

  public removeLitter(id: string): boolean {
    const idx = this.items.findIndex((i) => i.id === id);
    if (idx < 0) return false;
    const item = this.items[idx];
    this.root.remove(item.mesh);
    item.mesh.clear();
    this.items.splice(idx, 1);
    this.totalCleaned += 1;
    return true;
  }

  public getSnapshot(): CleanlinessSnapshot {
    const litterCount = this.items.length;
    const penaltyPerItem = Math.max(3, 7 - this.litterPenaltyReduction);
    const score = Math.max(15, Math.min(100, Math.round(100 - litterCount * penaltyPerItem)));
    return {
      score,
      litterCount,
      totalCleaned: this.totalCleaned,
    };
  }

  public dispose(): void {
    for (const item of this.items) {
      this.root.remove(item.mesh);
      item.mesh.clear();
    }
    this.items = [];
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
    this.geos = [];
    this.mats = [];
  }
}
