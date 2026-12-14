import * as THREE from 'three';
import { getProductById, PRODUCT_CATEGORIES } from '../products/ProductCatalog';
import type { ProductManager } from '../products/ProductManager';
import type {
  CustomerHairStyle,
  EmployeeAppearance,
  EmployeeRole,
  EmployeeTaskType,
} from '../types';

export interface EmployeeRoleMeta {
  role: EmployeeRole;
  label: string;
  shortLabel: string;
  defaultTask: EmployeeTaskType;
  shirtColor: string;
  pantsColor: string;
  accentColor: string;
  badgeBg: string;
  badgeText: string;
  baseSalary: number;
  baseHiringCost: number;
  description: string;
}

export const EMPLOYEE_ROLE_META: Record<EmployeeRole, EmployeeRoleMeta> = {
  CASHIER: {
    role: 'CASHIER',
    label: 'Cashier',
    shortLabel: 'Cashier',
    defaultTask: 'CHECKOUT',
    shirtColor: '#10b981',
    pantsColor: '#1e293b',
    accentColor: '#0f766e',
    badgeBg: '#d1fae5',
    badgeText: '#047857',
    baseSalary: 65,
    baseHiringCost: 140,
    description: 'Operates Checkout Lane 01, scans baskets & completes payments automatically.',
  },
  SHELF_STOCKER: {
    role: 'SHELF_STOCKER',
    label: 'Shelf Stocker',
    shortLabel: 'Stocker',
    defaultTask: 'RESTOCK_SHELVES',
    shirtColor: '#0284c7',
    pantsColor: '#334155',
    accentColor: '#38bdf8',
    badgeBg: '#e0f2fe',
    badgeText: '#0369a1',
    baseSalary: 60,
    baseHiringCost: 125,
    description: 'Fetches real warehouse stock and refills low or empty retail shelves.',
  },
  WAREHOUSE_WORKER: {
    role: 'WAREHOUSE_WORKER',
    label: 'Warehouse Worker',
    shortLabel: 'Warehouse',
    defaultTask: 'ORGANIZE_WAREHOUSE',
    shirtColor: '#1e3a8a',
    pantsColor: '#334155',
    accentColor: '#f97316',
    badgeBg: '#ffedd5',
    badgeText: '#c2410c',
    baseSalary: 58,
    baseHiringCost: 120,
    description: 'Consolidates partial cartons and organizes boxes onto category racks.',
  },
  CLEANER: {
    role: 'CLEANER',
    label: 'Cleaner',
    shortLabel: 'Cleaner',
    defaultTask: 'CLEAN_STORE',
    shirtColor: '#14b8a6',
    pantsColor: '#475569',
    accentColor: '#fbbf24',
    badgeBg: '#ccfbf1',
    badgeText: '#0f766e',
    baseSalary: 50,
    baseHiringCost: 100,
    description: 'Patrols aisles, sweeps up customer litter, and maintains store cleanliness.',
  },
  STORE_MANAGER: {
    role: 'STORE_MANAGER',
    label: 'Store Manager',
    shortLabel: 'Manager',
    defaultTask: 'SUPERVISE_STORE',
    shirtColor: '#1e293b',
    pantsColor: '#0f172a',
    accentColor: '#dc2626',
    badgeBg: '#ede9fe',
    badgeText: '#6d28d9',
    baseSalary: 95,
    baseHiringCost: 220,
    description: 'Monitors aisles, queues, and staff to provide live management recommendations.',
  },
};

export const EMPLOYEE_ROLES: EmployeeRole[] = [
  'CASHIER',
  'SHELF_STOCKER',
  'WAREHOUSE_WORKER',
  'CLEANER',
  'STORE_MANAGER',
];

export interface EmployeeRig {
  root: THREE.Group;
  pelvis: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  carryBoxGroup: THREE.Group;
  broomGroup: THREE.Group | null;
  clipboardGroup: THREE.Group | null;
  hitProxy: THREE.Mesh;
  role: EmployeeRole;
  appearance: EmployeeAppearance;
  syncCarriedBox: (productId: string | null, quantity: number) => void;
  disposeInstance: () => void;
}

const SKIN_TONES = ['#fde2c8', '#f5cba7', '#e5b287', '#c68652', '#9c6238', '#6e4228'];
const HAIR_COLORS = ['#1e1b18', '#5c3a21', '#92400e', '#d97706', '#e2b857', '#64748b'];
const HAIR_STYLES: CustomerHairStyle[] = ['short', 'bob', 'ponytail', 'curly', 'cap'];

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Procedural 3D Cartoon Employee Factory with distinct role uniforms, work props
 * (stock carton, broom, manager clipboard), and shared low-poly geometries for mobile.
 */
export class EmployeeFactory {
  private productManager: ProductManager;
  private sharedGeos: Record<string, THREE.BufferGeometry> = {};
  private sharedMats: THREE.Material[] = [];
  private faceTextures: THREE.CanvasTexture[] = [];
  private faceMaterials: THREE.MeshStandardMaterial[] = [];
  private matCache = new Map<string, THREE.MeshStandardMaterial>();
  private proxyMat: THREE.MeshBasicMaterial;
  private cardboardMat: THREE.MeshStandardMaterial;
  private woodMat: THREE.MeshStandardMaterial;
  private bristleMat: THREE.MeshStandardMaterial;
  private badgeGoldMat: THREE.MeshStandardMaterial;
  private whiteShirtMat: THREE.MeshStandardMaterial;

  constructor(productManager: ProductManager, maxAnisotropy: number) {
    this.productManager = productManager;

    this.proxyMat = this.trackSharedMat(new THREE.MeshBasicMaterial({ visible: false }));
    this.cardboardMat = this.trackSharedMat(
      new THREE.MeshStandardMaterial({ color: 0xd4a373, roughness: 0.82 })
    );
    this.woodMat = this.trackSharedMat(
      new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.72 })
    );
    this.bristleMat = this.trackSharedMat(
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.85 })
    );
    this.badgeGoldMat = this.trackSharedMat(
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3, metalness: 0.4 })
    );
    this.whiteShirtMat = this.trackSharedMat(
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 })
    );

    this.buildSharedGeometries();
    this.buildFaceVariants(Math.min(maxAnisotropy, 4));
  }

  private trackSharedMat<T extends THREE.Material>(mat: T): T {
    this.sharedMats.push(mat);
    return mat;
  }

  private getColorMaterial(
    hex: string,
    roughness = 0.65,
    metalness = 0.04
  ): THREE.MeshStandardMaterial {
    const key = `${hex}:${roughness.toFixed(2)}:${metalness.toFixed(2)}`;
    const existing = this.matCache.get(key);
    if (existing) return existing;

    const mat = this.trackSharedMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(hex),
        roughness,
        metalness,
      })
    );
    this.matCache.set(key, mat);
    return mat;
  }

  private buildSharedGeometries(): void {
    this.sharedGeos.torso = new THREE.BoxGeometry(0.41, 0.52, 0.24);
    this.sharedGeos.torso.translate(0, 0.26, 0);

    this.sharedGeos.apron = new THREE.BoxGeometry(0.36, 0.44, 0.04);
    this.sharedGeos.vest = new THREE.BoxGeometry(0.44, 0.46, 0.265);
    this.sharedGeos.vestStripe = new THREE.BoxGeometry(0.45, 0.06, 0.275);
    this.sharedGeos.badge = new THREE.BoxGeometry(0.08, 0.045, 0.02);
    this.sharedGeos.tie = new THREE.BoxGeometry(0.06, 0.28, 0.03);
    this.sharedGeos.shirtFront = new THREE.BoxGeometry(0.14, 0.36, 0.03);

    this.sharedGeos.collar = new THREE.CylinderGeometry(0.08, 0.09, 0.09, 8);
    this.sharedGeos.collar.translate(0, 0.55, 0);

    this.sharedGeos.head = new THREE.SphereGeometry(0.175, 14, 12);
    this.sharedGeos.facePlate = new THREE.PlaneGeometry(0.24, 0.22);

    this.sharedGeos.limb = new THREE.CylinderGeometry(0.062, 0.052, 0.48, 8);
    this.sharedGeos.limb.translate(0, -0.24, 0);

    this.sharedGeos.hand = new THREE.SphereGeometry(0.058, 8, 8);
    this.sharedGeos.hand.translate(0, -0.49, 0);

    this.sharedGeos.leg = new THREE.CylinderGeometry(0.075, 0.064, 0.64, 8);
    this.sharedGeos.leg.translate(0, -0.32, 0);

    this.sharedGeos.shoe = new THREE.BoxGeometry(0.12, 0.09, 0.21);
    this.sharedGeos.shoe.translate(0, -0.66, 0.035);

    // Hairstyles + Uniform cap
    this.sharedGeos.hairShort = new THREE.SphereGeometry(
      0.186,
      12,
      10,
      0,
      Math.PI * 2,
      0,
      Math.PI * 0.56
    );
    this.sharedGeos.hairBob = new THREE.SphereGeometry(
      0.194,
      12,
      10,
      0,
      Math.PI * 2,
      0,
      Math.PI * 0.72
    );
    this.sharedGeos.hairPony = new THREE.SphereGeometry(0.095, 10, 8);
    this.sharedGeos.hairCurly = new THREE.DodecahedronGeometry(0.205, 1);
    this.sharedGeos.capBrim = new THREE.BoxGeometry(0.22, 0.03, 0.14);

    // Work Props: Stock box, Broom, Clipboard
    this.sharedGeos.stockBox = new THREE.BoxGeometry(0.38, 0.26, 0.3);
    this.sharedGeos.stockBand = new THREE.BoxGeometry(0.39, 0.06, 0.31);
    this.sharedGeos.broomPole = new THREE.CylinderGeometry(0.018, 0.018, 1.25, 8);
    this.sharedGeos.broomHead = new THREE.BoxGeometry(0.32, 0.12, 0.07);
    this.sharedGeos.clipboard = new THREE.BoxGeometry(0.22, 0.28, 0.02);
    this.sharedGeos.clipPaper = new THREE.BoxGeometry(0.18, 0.22, 0.024);

    // Raycast hit cylinder for player look-at inspection
    this.sharedGeos.hitProxy = new THREE.CylinderGeometry(0.38, 0.38, 1.74, 8);
    this.sharedGeos.hitProxy.translate(0, 0.87, 0);
  }

  private buildFaceVariants(maxAnisotropy: number): void {
    for (let v = 0; v < 4; v++) {
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 128;
      const ctx = canvas.getContext('2d')!;
      ctx.clearRect(0, 0, 128, 128);

      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(42, 54, 7.5, 0, Math.PI * 2);
      ctx.arc(86, 54, 7.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(45, 51, 2.6, 0, Math.PI * 2);
      ctx.arc(89, 51, 2.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(32, 38);
      ctx.quadraticCurveTo(42, 34, 52, 38);
      ctx.moveTo(76, 38);
      ctx.quadraticCurveTo(86, 34, 96, 38);
      ctx.stroke();

      ctx.fillStyle = 'rgba(244, 114, 182, 0.3)';
      ctx.beginPath();
      ctx.ellipse(29, 72, 8, 4.5, 0, 0, Math.PI * 2);
      ctx.ellipse(99, 72, 8, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.arc(64, 73, v % 2 === 0 ? 14 : 12, 0.18 * Math.PI, 0.82 * Math.PI);
      ctx.stroke();

      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = maxAnisotropy;
      this.faceTextures.push(tex);

      const mat = this.trackSharedMat(
        new THREE.MeshStandardMaterial({
          map: tex,
          transparent: true,
          alphaTest: 0.08,
          roughness: 0.4,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
      );
      this.faceMaterials.push(mat);
    }
  }

  public static generateRandomAppearance(): EmployeeAppearance {
    return {
      heightScale: 0.94 + Math.random() * 0.14,
      buildScale: 0.94 + Math.random() * 0.14,
      skinColor: pick(SKIN_TONES),
      hairColor: pick(HAIR_COLORS),
      hairStyle: pick(HAIR_STYLES),
      faceVariant: Math.floor(Math.random() * 4),
    };
  }

  public createEmployeeRig(
    name: string,
    role: EmployeeRole,
    appearance: EmployeeAppearance
  ): EmployeeRig {
    const meta = EMPLOYEE_ROLE_META[role];
    const root = new THREE.Group();
    root.name = `Employee_${name}_${role}`;

    const skinMat = this.getColorMaterial(appearance.skinColor, 0.72, 0.02);
    const shirtMat = this.getColorMaterial(meta.shirtColor, 0.62, 0.04);
    const pantsMat = this.getColorMaterial(meta.pantsColor, 0.76, 0.02);
    const accentMat = this.getColorMaterial(meta.accentColor, 0.56, 0.06);
    const shoeMat = this.getColorMaterial('#1e293b', 0.55, 0.06);
    const hairMat = this.getColorMaterial(appearance.hairColor, 0.7, 0.04);

    const pelvis = new THREE.Group();
    pelvis.position.y = 0.71;
    root.add(pelvis);

    // Legs
    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.11, 0, 0);
    const lLegMesh = new THREE.Mesh(this.sharedGeos.leg, pantsMat);
    lLegMesh.castShadow = true;
    const lShoeMesh = new THREE.Mesh(this.sharedGeos.shoe, shoeMat);
    leftLeg.add(lLegMesh, lShoeMesh);
    pelvis.add(leftLeg);

    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.11, 0, 0);
    const rLegMesh = new THREE.Mesh(this.sharedGeos.leg, pantsMat);
    rLegMesh.castShadow = true;
    const rShoeMesh = new THREE.Mesh(this.sharedGeos.shoe, shoeMat);
    rightLeg.add(rLegMesh, rShoeMesh);
    pelvis.add(rightLeg);

    // Torso & Role-Specific Uniform Styling
    const torso = new THREE.Group();
    const torsoMesh = new THREE.Mesh(this.sharedGeos.torso, shirtMat);
    torsoMesh.scale.set(appearance.buildScale, 1, 0.96);
    torsoMesh.castShadow = true;
    const neckMesh = new THREE.Mesh(this.sharedGeos.collar, skinMat);
    torso.add(torsoMesh, neckMesh);

    if (role === 'CASHIER') {
      // Supermarket apron + gold staff name tag
      const apron = new THREE.Mesh(this.sharedGeos.apron, accentMat);
      apron.position.set(0, 0.2, 0.125);
      const badge = new THREE.Mesh(this.sharedGeos.badge, this.badgeGoldMat);
      badge.position.set(0.11, 0.4, 0.13);
      torso.add(apron, badge);
    } else if (role === 'WAREHOUSE_WORKER') {
      // High-visibility safety vest with reflective yellow band
      const vest = new THREE.Mesh(this.sharedGeos.vest, accentMat);
      vest.position.set(0, 0.27, 0);
      const stripe = new THREE.Mesh(this.sharedGeos.vestStripe, this.badgeGoldMat);
      stripe.position.set(0, 0.22, 0);
      torso.add(vest, stripe);
    } else if (role === 'CLEANER') {
      // Utility cleaning apron with yellow pocket trim
      const apron = new THREE.Mesh(this.sharedGeos.apron, accentMat);
      apron.position.set(0, 0.18, 0.125);
      const badge = new THREE.Mesh(this.sharedGeos.badge, this.whiteShirtMat);
      badge.position.set(-0.11, 0.4, 0.13);
      torso.add(apron, badge);
    } else if (role === 'STORE_MANAGER') {
      // Professional blazer front: crisp white dress shirt + crimson tie + gold pin
      const shirtFront = new THREE.Mesh(this.sharedGeos.shirtFront, this.whiteShirtMat);
      shirtFront.position.set(0, 0.34, 0.122);
      const tie = new THREE.Mesh(this.sharedGeos.tie, accentMat);
      tie.position.set(0, 0.31, 0.135);
      const pin = new THREE.Mesh(this.sharedGeos.badge, this.badgeGoldMat);
      pin.position.set(0.12, 0.4, 0.13);
      torso.add(shirtFront, tie, pin);
    } else {
      // SHELF_STOCKER: neat work polo badge + utility waist belt
      const badge = new THREE.Mesh(this.sharedGeos.badge, this.badgeGoldMat);
      badge.position.set(0.11, 0.4, 0.13);
      const belt = new THREE.Mesh(this.sharedGeos.vestStripe, pantsMat);
      belt.position.set(0, 0.04, 0);
      torso.add(badge, belt);
    }

    pelvis.add(torso);

    // Arms
    const shoulderX = 0.25 * appearance.buildScale;
    const leftArm = new THREE.Group();
    leftArm.position.set(-shoulderX, 0.46, 0);
    const lArmMesh = new THREE.Mesh(this.sharedGeos.limb, shirtMat);
    const lHandMesh = new THREE.Mesh(this.sharedGeos.hand, skinMat);
    leftArm.add(lArmMesh, lHandMesh);
    torso.add(leftArm);

    const rightArm = new THREE.Group();
    rightArm.position.set(shoulderX, 0.46, 0);
    const rArmMesh = new THREE.Mesh(this.sharedGeos.limb, shirtMat);
    const rHandMesh = new THREE.Mesh(this.sharedGeos.hand, skinMat);
    rightArm.add(rArmMesh, rHandMesh);
    torso.add(rightArm);

    // Head + Face + Hairstyle / Uniform Cap
    const head = new THREE.Group();
    head.position.set(0, 0.72, 0);
    const headMesh = new THREE.Mesh(this.sharedGeos.head, skinMat);
    headMesh.castShadow = true;
    head.add(headMesh);

    const faceMesh = new THREE.Mesh(
      this.sharedGeos.facePlate,
      this.faceMaterials[appearance.faceVariant % this.faceMaterials.length]
    );
    faceMesh.position.set(0, -0.01, 0.172);
    head.add(faceMesh);

    if (role === 'CASHIER' || role === 'WAREHOUSE_WORKER') {
      // Uniform cap matching role color
      const dome = new THREE.Mesh(this.sharedGeos.hairShort, accentMat);
      dome.position.y = 0.02;
      const brim = new THREE.Mesh(this.sharedGeos.capBrim, accentMat);
      brim.position.set(0, 0.04, 0.16);
      head.add(dome, brim);
    } else {
      this.attachHairstyle(head, appearance.hairStyle, hairMat, accentMat);
    }
    torso.add(head);

    // Carried Stock Box (hidden unless Stocker/Warehouse Worker is actively carrying real inventory)
    const carryBoxGroup = new THREE.Group();
    carryBoxGroup.position.set(0, 0.22, 0.34);
    carryBoxGroup.visible = false;
    const boxBody = new THREE.Mesh(this.sharedGeos.stockBox, this.cardboardMat);
    boxBody.castShadow = true;
    const boxBand = new THREE.Mesh(this.sharedGeos.stockBand, accentMat);
    const boxItemMount = new THREE.Group();
    boxItemMount.position.set(0, 0.14, 0);
    carryBoxGroup.add(boxBody, boxBand, boxItemMount);
    torso.add(carryBoxGroup);

    // Cleaner Broom prop
    let broomGroup: THREE.Group | null = null;
    if (role === 'CLEANER') {
      broomGroup = new THREE.Group();
      broomGroup.position.set(0, -0.44, 0.16);
      broomGroup.rotation.x = 0.32;
      const pole = new THREE.Mesh(this.sharedGeos.broomPole, this.woodMat);
      pole.position.y = -0.18;
      const bHead = new THREE.Mesh(this.sharedGeos.broomHead, this.bristleMat);
      bHead.position.y = -0.82;
      broomGroup.add(pole, bHead);
      rightArm.add(broomGroup);
    }

    // Store Manager Clipboard prop
    let clipboardGroup: THREE.Group | null = null;
    if (role === 'STORE_MANAGER') {
      clipboardGroup = new THREE.Group();
      clipboardGroup.position.set(0.02, -0.45, 0.12);
      clipboardGroup.rotation.x = -0.65;
      const board = new THREE.Mesh(this.sharedGeos.clipboard, this.woodMat);
      const paper = new THREE.Mesh(this.sharedGeos.clipPaper, this.whiteShirtMat);
      clipboardGroup.add(board, paper);
      leftArm.add(clipboardGroup);
    }

    // Grounded proportional scaling
    pelvis.scale.setScalar(appearance.heightScale);
    pelvis.position.y = 0.71 * appearance.heightScale;

    const hitProxy = new THREE.Mesh(this.sharedGeos.hitProxy, this.proxyMat);
    root.add(hitProxy);

    let lastCarriedSig = '';
    const syncCarriedBox = (productId: string | null, quantity: number) => {
      const sig = productId && quantity > 0 ? `${productId}:${quantity}` : '';
      if (sig === lastCarriedSig) return;
      lastCarriedSig = sig;

      if (!productId || quantity <= 0) {
        carryBoxGroup.visible = false;
        while (boxItemMount.children.length > 0) {
          boxItemMount.remove(boxItemMount.children[0]);
        }
        return;
      }

      carryBoxGroup.visible = true;
      const prod = getProductById(productId);
      if (prod) {
        const catColor = PRODUCT_CATEGORIES[prod.category].boxColor;
        boxBand.material = this.getColorMaterial(catColor, 0.55, 0.05);
      }

      while (boxItemMount.children.length > 0) {
        boxItemMount.remove(boxItemMount.children[0]);
      }
      const asset = this.productManager.getAsset(productId);
      if (asset) {
        const preview = new THREE.Group();
        preview.add(
          new THREE.Mesh(asset.bodyGeometry, asset.bodyMaterial),
          new THREE.Mesh(asset.accentGeometry, asset.accentMaterial)
        );
        preview.scale.setScalar(0.62);
        boxItemMount.add(preview);
      }
    };

    const disposeInstance = () => {
      while (boxItemMount.children.length > 0) {
        boxItemMount.remove(boxItemMount.children[0]);
      }
      root.clear();
    };

    return {
      root,
      pelvis,
      torso,
      head,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      carryBoxGroup,
      broomGroup,
      clipboardGroup,
      hitProxy,
      role,
      appearance,
      syncCarriedBox,
      disposeInstance,
    };
  }

  private attachHairstyle(
    head: THREE.Group,
    style: CustomerHairStyle,
    hairMat: THREE.Material,
    accentMat: THREE.Material
  ): void {
    if (style === 'short') {
      const cap = new THREE.Mesh(this.sharedGeos.hairShort, hairMat);
      cap.position.y = 0.015;
      head.add(cap);
    } else if (style === 'bob') {
      const bob = new THREE.Mesh(this.sharedGeos.hairBob, hairMat);
      bob.position.set(0, 0.01, -0.02);
      head.add(bob);
    } else if (style === 'ponytail') {
      const top = new THREE.Mesh(this.sharedGeos.hairShort, hairMat);
      top.position.y = 0.015;
      const tail = new THREE.Mesh(this.sharedGeos.hairPony, hairMat);
      tail.position.set(0, 0.02, -0.19);
      head.add(top, tail);
    } else if (style === 'curly') {
      const puff = new THREE.Mesh(this.sharedGeos.hairCurly, hairMat);
      puff.position.set(0, 0.06, -0.02);
      head.add(puff);
    } else {
      const dome = new THREE.Mesh(this.sharedGeos.hairShort, accentMat);
      dome.position.y = 0.02;
      const brim = new THREE.Mesh(this.sharedGeos.capBrim, accentMat);
      brim.position.set(0, 0.04, 0.16);
      head.add(dome, brim);
    }
  }

  public dispose(): void {
    for (const geo of Object.values(this.sharedGeos)) geo.dispose();
    for (const mat of this.sharedMats) mat.dispose();
    for (const tex of this.faceTextures) tex.dispose();
    this.sharedGeos = {};
    this.sharedMats = [];
    this.faceTextures = [];
    this.faceMaterials = [];
    this.matCache.clear();
  }
}
