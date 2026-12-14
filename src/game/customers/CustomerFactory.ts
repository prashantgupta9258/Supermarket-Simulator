import * as THREE from 'three';
import type { ProductManager } from '../products/ProductManager';
import type {
  CustomerAppearance,
  CustomerBasketItem,
  CustomerHairStyle,
} from '../types';

export interface CustomerRig {
  root: THREE.Group;
  pelvis: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  carrierGroup: THREE.Group;
  itemsMount: THREE.Group;
  hitProxy: THREE.Mesh;
  appearance: CustomerAppearance;
  syncBasketVisuals: (items: CustomerBasketItem[]) => void;
  disposeInstance: () => void;
}

const FIRST_NAMES = [
  'Maya',
  'Liam',
  'Sofia',
  'Noah',
  'Chloe',
  'Ethan',
  'Ava',
  'Lucas',
  'Zoe',
  'Mason',
  'Nora',
  'Leo',
  'Aria',
  'Owen',
  'Mila',
  'Caleb',
  'Ruby',
  'Jack',
  'Hana',
  'Sam',
  'Elena',
  'Mateo',
  'Clara',
  'Dylan',
];

const SKIN_TONES = ['#fde2c8', '#f5cba7', '#e5b287', '#c68652', '#9c6238', '#6e4228'];
const SHIRT_COLORS = [
  '#ef4444',
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#8b5cf6',
  '#ec4899',
  '#14b8a6',
  '#f97316',
  '#0ea5e9',
  '#6366f1',
];
const PANTS_COLORS = ['#1e293b', '#334155', '#1d4ed8', '#3f6212', '#57534e', '#475569'];
const HAIR_COLORS = ['#1e1b18', '#5c3a21', '#92400e', '#d97706', '#e2b857', '#64748b'];
const SHOE_COLORS = ['#f8fafc', '#1e293b', '#ef4444', '#0284c7'];
const HAIR_STYLES: CustomerHairStyle[] = ['short', 'bob', 'ponytail', 'curly', 'cap'];

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Procedural 3D Cartoon Customer Factory.
 * Shares base geometries, face textures, and common materials across all customers
 * for low draw calls and smooth mobile performance.
 */
export class CustomerFactory {
  private productManager: ProductManager;
  private sharedGeos: Record<string, THREE.BufferGeometry> = {};
  private sharedMats: THREE.Material[] = [];
  private faceTextures: THREE.CanvasTexture[] = [];
  private faceMaterials: THREE.MeshStandardMaterial[] = [];
  private matCache = new Map<string, THREE.MeshStandardMaterial>();

  private chromeMat: THREE.MeshStandardMaterial;
  private handleRedMat: THREE.MeshStandardMaterial;
  private basketTealMat: THREE.MeshStandardMaterial;
  private wheelMat: THREE.MeshStandardMaterial;
  private proxyMat: THREE.MeshBasicMaterial;

  constructor(productManager: ProductManager, maxAnisotropy: number) {
    this.productManager = productManager;

    this.chromeMat = this.trackSharedMat(
      new THREE.MeshStandardMaterial({ color: 0xdce4ed, roughness: 0.22, metalness: 0.85 })
    );
    this.handleRedMat = this.trackSharedMat(
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.38, metalness: 0.08 })
    );
    this.basketTealMat = this.trackSharedMat(
      new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.36, metalness: 0.06 })
    );
    this.wheelMat = this.trackSharedMat(
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 })
    );
    this.proxyMat = this.trackSharedMat(new THREE.MeshBasicMaterial({ visible: false }));

    this.buildSharedGeometries();
    this.buildFaceVariants(Math.min(maxAnisotropy, 4));
  }

  private trackSharedMat<T extends THREE.Material>(mat: T): T {
    this.sharedMats.push(mat);
    return mat;
  }

  private getColorMaterial(hex: string, roughness = 0.65, metalness = 0.04): THREE.MeshStandardMaterial {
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
    // Low-poly smooth cartoon human parts
    this.sharedGeos.torso = new THREE.BoxGeometry(0.4, 0.52, 0.24);
    this.sharedGeos.torso.translate(0, 0.26, 0);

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

    // Hairstyles
    this.sharedGeos.hairShort = new THREE.SphereGeometry(0.186, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56);
    this.sharedGeos.hairBob = new THREE.SphereGeometry(0.194, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.72);
    this.sharedGeos.hairPony = new THREE.SphereGeometry(0.095, 10, 8);
    this.sharedGeos.hairCurly = new THREE.DodecahedronGeometry(0.205, 1);
    this.sharedGeos.capBrim = new THREE.BoxGeometry(0.22, 0.03, 0.14);

    // Handheld basket parts
    this.sharedGeos.basketBase = new THREE.BoxGeometry(0.32, 0.03, 0.24);
    this.sharedGeos.basketWallX = new THREE.BoxGeometry(0.34, 0.19, 0.022);
    this.sharedGeos.basketWallZ = new THREE.BoxGeometry(0.022, 0.19, 0.24);
    this.sharedGeos.basketHandle = new THREE.TorusGeometry(0.12, 0.014, 6, 12, Math.PI);

    // Compact shopping trolley parts
    this.sharedGeos.trolleyChassis = new THREE.BoxGeometry(0.42, 0.04, 0.58);
    this.sharedGeos.trolleyWallSide = new THREE.BoxGeometry(0.025, 0.28, 0.54);
    this.sharedGeos.trolleyWallEnd = new THREE.BoxGeometry(0.44, 0.28, 0.025);
    this.sharedGeos.trolleyLeg = new THREE.BoxGeometry(0.03, 0.62, 0.03);
    this.sharedGeos.trolleyHandle = new THREE.CylinderGeometry(0.022, 0.022, 0.46, 8);
    this.sharedGeos.trolleyHandle.rotateZ(Math.PI / 2);
    this.sharedGeos.trolleyWheel = new THREE.CylinderGeometry(0.05, 0.05, 0.035, 8);
    this.sharedGeos.trolleyWheel.rotateZ(Math.PI / 2);

    // Raycast hit cylinder for customer inspection
    this.sharedGeos.hitProxy = new THREE.CylinderGeometry(0.38, 0.38, 1.72, 8);
    this.sharedGeos.hitProxy.translate(0, 0.86, 0);
  }

  private buildFaceVariants(maxAnisotropy: number): void {
    // 4 friendly stylized cartoon face decals (transparent background so any skin tone shines through)
    for (let v = 0; v < 4; v++) {
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 128;
      const ctx = canvas.getContext('2d')!;
      ctx.clearRect(0, 0, 128, 128);

      // Eyes
      ctx.fillStyle = '#1e293b';
      const eyeY = 54;
      ctx.beginPath();
      ctx.arc(42, eyeY, v === 2 ? 7 : 8, 0, Math.PI * 2);
      ctx.arc(86, eyeY, v === 2 ? 7 : 8, 0, Math.PI * 2);
      ctx.fill();

      // Glossy cartoon eye catchlights
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(45, eyeY - 3, 2.8, 0, Math.PI * 2);
      ctx.arc(89, eyeY - 3, 2.8, 0, Math.PI * 2);
      ctx.fill();

      // Eyebrows
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(32, 38);
      ctx.quadraticCurveTo(42, v === 1 ? 33 : 35, 52, 38);
      ctx.moveTo(76, 38);
      ctx.quadraticCurveTo(86, v === 1 ? 33 : 35, 96, 38);
      ctx.stroke();

      // Rosy cheeks
      ctx.fillStyle = 'rgba(244, 114, 182, 0.35)';
      ctx.beginPath();
      ctx.ellipse(29, 72, 9, 5, 0, 0, Math.PI * 2);
      ctx.ellipse(99, 72, 9, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Friendly smile variation
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      if (v === 3) {
        // Big cheerful grin
        ctx.arc(64, 72, 16, 0.15 * Math.PI, 0.85 * Math.PI);
      } else if (v === 2) {
        // Gentle content smile
        ctx.arc(64, 76, 12, 0.2 * Math.PI, 0.8 * Math.PI);
      } else {
        ctx.arc(64, 74, 14, 0.18 * Math.PI, 0.82 * Math.PI);
      }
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

  public generateRandomAppearance(shoppingListTypesCount: number): CustomerAppearance {
    return {
      name: pick(FIRST_NAMES),
      heightScale: 0.91 + Math.random() * 0.18,
      buildScale: 0.9 + Math.random() * 0.2,
      skinColor: pick(SKIN_TONES),
      shirtColor: pick(SHIRT_COLORS),
      pantsColor: pick(PANTS_COLORS),
      shoeColor: pick(SHOE_COLORS),
      hairColor: pick(HAIR_COLORS),
      hairStyle: pick(HAIR_STYLES),
      faceVariant: Math.floor(Math.random() * this.faceMaterials.length),
      usesTrolley: shoppingListTypesCount >= 4,
    };
  }

  public createCustomerRig(appearance: CustomerAppearance): CustomerRig {
    const root = new THREE.Group();
    root.name = `Customer_${appearance.name}`;

    const skinMat = this.getColorMaterial(appearance.skinColor, 0.72, 0.02);
    const shirtMat = this.getColorMaterial(appearance.shirtColor, 0.62, 0.04);
    const pantsMat = this.getColorMaterial(appearance.pantsColor, 0.75, 0.02);
    const shoeMat = this.getColorMaterial(appearance.shoeColor, 0.55, 0.06);
    const hairMat = this.getColorMaterial(appearance.hairColor, 0.7, 0.04);

    // Pelvis sits at hip height (y = 0.72 so shoes touch y = 0 cleanly)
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

    // Torso
    const torso = new THREE.Group();
    const torsoMesh = new THREE.Mesh(this.sharedGeos.torso, shirtMat);
    torsoMesh.scale.set(appearance.buildScale, 1, 0.94 + (appearance.buildScale - 1) * 0.5);
    torsoMesh.castShadow = true;
    const neckMesh = new THREE.Mesh(this.sharedGeos.collar, skinMat);
    torso.add(torsoMesh, neckMesh);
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

    // Head + Cartoon Face + Hairstyle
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

    this.attachHairstyle(head, appearance.hairStyle, hairMat, shirtMat);
    torso.add(head);

    // Carrier (Handheld Basket OR Push Trolley)
    const carrierGroup = new THREE.Group();
    const itemsMount = new THREE.Group();

    if (appearance.usesTrolley) {
      this.buildTrolley(carrierGroup, itemsMount);
      carrierGroup.position.set(0, 0, 0.58);
      root.add(carrierGroup);
    } else {
      this.buildBasket(carrierGroup, itemsMount);
      carrierGroup.position.set(0.06, -0.62, 0.05);
      rightArm.add(carrierGroup);
    }

    // Apply proportional height scaling cleanly from ground y = 0
    pelvis.scale.setScalar(appearance.heightScale);
    pelvis.position.y = 0.71 * appearance.heightScale;

    // Invisible interaction proxy for inspecting customer details
    const hitProxy = new THREE.Mesh(this.sharedGeos.hitProxy, this.proxyMat);
    root.add(hitProxy);

    let lastBasketSig = '';
    const syncBasketVisuals = (items: CustomerBasketItem[]) => {
      const sig = items.map((i) => `${i.productId}:${i.quantity}`).join('|');
      if (sig === lastBasketSig) return;
      lastBasketSig = sig;

      // Clear previous lightweight child meshes (geometries & materials are shared by ProductManager!)
      while (itemsMount.children.length > 0) {
        itemsMount.remove(itemsMount.children[0]);
      }

      // Flatten up to 10 visible items neatly inside the basket or trolley
      const maxSlots = appearance.usesTrolley ? 10 : 6;
      const flatIds: string[] = [];
      for (const item of items) {
        for (let q = 0; q < item.quantity; q++) {
          if (flatIds.length < maxSlots) flatIds.push(item.productId);
        }
      }

      const cols = appearance.usesTrolley ? 3 : 2;
      const spacingX = appearance.usesTrolley ? 0.115 : 0.11;
      const spacingZ = appearance.usesTrolley ? 0.12 : 0.095;
      const itemScale = appearance.usesTrolley ? 0.58 : 0.52;

      flatIds.forEach((productId, idx) => {
        const asset = this.productManager.getAsset(productId);
        if (!asset) return;

        const col = idx % cols;
        const row = Math.floor(idx / cols) % 3;
        const stackY = Math.floor(idx / (cols * 3)) * 0.11;

        const itemGroup = new THREE.Group();
        const body = new THREE.Mesh(asset.bodyGeometry, asset.bodyMaterial);
        const accent = new THREE.Mesh(asset.accentGeometry, asset.accentMaterial);
        itemGroup.add(body, accent);

        itemGroup.scale.setScalar(itemScale);
        itemGroup.position.set(
          (col - (cols - 1) * 0.5) * spacingX,
          stackY,
          (row - 0.8) * spacingZ
        );
        itemGroup.rotation.y = (idx % 3 - 1) * 0.18;
        itemsMount.add(itemGroup);
      });
    };

    const disposeInstance = () => {
      // All geometries and materials are pooled in CustomerFactory & ProductManager;
      // just detach children cleanly so GC frees lightweight Object3D wrappers.
      while (itemsMount.children.length > 0) {
        itemsMount.remove(itemsMount.children[0]);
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
      carrierGroup,
      itemsMount,
      hitProxy,
      appearance,
      syncBasketVisuals,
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
      // Sporty cartoon cap
      const dome = new THREE.Mesh(this.sharedGeos.hairShort, accentMat);
      dome.position.y = 0.02;
      const brim = new THREE.Mesh(this.sharedGeos.capBrim, accentMat);
      brim.position.set(0, 0.04, 0.16);
      head.add(dome, brim);
    }
  }

  private buildBasket(carrierGroup: THREE.Group, itemsMount: THREE.Group): void {
    const base = new THREE.Mesh(this.sharedGeos.basketBase, this.basketTealMat);
    base.position.y = 0.015;
    carrierGroup.add(base);

    const front = new THREE.Mesh(this.sharedGeos.basketWallX, this.basketTealMat);
    front.position.set(0, 0.11, 0.11);
    const back = new THREE.Mesh(this.sharedGeos.basketWallX, this.basketTealMat);
    back.position.set(0, 0.11, -0.11);
    const left = new THREE.Mesh(this.sharedGeos.basketWallZ, this.basketTealMat);
    left.position.set(-0.16, 0.11, 0);
    const right = new THREE.Mesh(this.sharedGeos.basketWallZ, this.basketTealMat);
    right.position.set(0.16, 0.11, 0);

    const handle = new THREE.Mesh(this.sharedGeos.basketHandle, this.wheelMat);
    handle.position.set(0, 0.19, 0);

    itemsMount.position.set(0, 0.035, 0);
    carrierGroup.add(front, back, left, right, handle, itemsMount);
  }

  private buildTrolley(carrierGroup: THREE.Group, itemsMount: THREE.Group): void {
    // Grounded 4-wheel shopping trolley pushed ahead of customer
    const chassis = new THREE.Mesh(this.sharedGeos.trolleyChassis, this.chromeMat);
    chassis.position.y = 0.12;
    carrierGroup.add(chassis);

    for (const wx of [-0.18, 0.18]) {
      for (const wz of [-0.22, 0.22]) {
        const w = new THREE.Mesh(this.sharedGeos.trolleyWheel, this.wheelMat);
        w.position.set(wx, 0.05, wz);
        carrierGroup.add(w);
      }
      const leg = new THREE.Mesh(this.sharedGeos.trolleyLeg, this.chromeMat);
      leg.position.set(wx, 0.44, -0.24);
      carrierGroup.add(leg);
    }

    const floor = new THREE.Mesh(this.sharedGeos.trolleyChassis, this.chromeMat);
    floor.position.set(0, 0.44, 0.02);
    carrierGroup.add(floor);

    const lWall = new THREE.Mesh(this.sharedGeos.trolleyWallSide, this.chromeMat);
    lWall.position.set(-0.21, 0.58, 0.02);
    const rWall = new THREE.Mesh(this.sharedGeos.trolleyWallSide, this.chromeMat);
    rWall.position.set(0.21, 0.58, 0.02);
    const fWall = new THREE.Mesh(this.sharedGeos.trolleyWallEnd, this.chromeMat);
    fWall.position.set(0, 0.58, 0.29);
    const bWall = new THREE.Mesh(this.sharedGeos.trolleyWallEnd, this.chromeMat);
    bWall.position.set(0, 0.58, -0.25);

    const handle = new THREE.Mesh(this.sharedGeos.trolleyHandle, this.handleRedMat);
    handle.position.set(0, 0.78, -0.27);

    itemsMount.position.set(0, 0.47, 0.04);
    carrierGroup.add(lWall, rWall, fWall, bWall, handle, itemsMount);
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
