import * as THREE from 'three';
import type { CollisionSystem } from '../world/CollisionSystem';
import type {
  ExpansionEffectModifiers,
  ProductCategory,
  ShelfSlotConfig,
  WarehouseBoxSlotConfig,
} from '../types';

const ALL_CATEGORIES: ProductCategory[] = [
  'dairy',
  'bakery',
  'pantry',
  'snacks',
  'beverages',
];

/**
 * Constructs and toggles the 4 unlockable physical 3D Store Expansion Zones without modifying
 * any existing supermarket walls, shelves, checkout counter, or base colliders.
 * Every zone stays completely hidden with disabled colliders until purchased via ExpansionManager.
 */
export class StoreExpansionZonesBuilder {
  public readonly root = new THREE.Group();
  public readonly annexWarehouseSlots: WarehouseBoxSlotConfig[] = [];
  public readonly islandShelfSlots: ShelfSlotConfig[] = [];

  private collisions: CollisionSystem;
  private warehouseAnnexGroup = new THREE.Group();
  private shelfIslandGroup = new THREE.Group();
  private waitingLoungeGroup = new THREE.Group();
  private decorGalleryGroup = new THREE.Group();

  private ownedGeometries: THREE.BufferGeometry[] = [];
  private ownedMaterials: THREE.Material[] = [];
  private ownedTextures: THREE.Texture[] = [];

  constructor(collisions: CollisionSystem, maxAnisotropy = 4) {
    this.collisions = collisions;
    this.root.name = 'StoreExpansionZones';

    this.buildWarehouseAnnexZone(maxAnisotropy);
    this.buildExpressShelfIslandZone(maxAnisotropy);
    this.buildCustomerWaitingLoungeZone(maxAnisotropy);
    this.buildStoreDecorGalleryZone();

    this.warehouseAnnexGroup.visible = false;
    this.shelfIslandGroup.visible = false;
    this.waitingLoungeGroup.visible = false;
    this.decorGalleryGroup.visible = false;

    this.root.add(
      this.warehouseAnnexGroup,
      this.shelfIslandGroup,
      this.waitingLoungeGroup,
      this.decorGalleryGroup
    );
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.ownedGeometries.push(geo);
    return geo;
  }

  private trackMat<T extends THREE.Material>(mat: T): T {
    this.ownedMaterials.push(mat);
    return mat;
  }

  private createSignTexture(
    title: string,
    subtitle: string,
    bgHex: string,
    accentHex: string,
    maxAnisotropy: number
  ): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 160;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = bgHex;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.strokeStyle = accentHex;
      ctx.lineWidth = 10;
      ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 44px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(title, canvas.width / 2, 66);

      ctx.fillStyle = accentHex;
      ctx.font = '700 24px system-ui, -apple-system, sans-serif';
      ctx.fillText(subtitle, canvas.width / 2, 118);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(maxAnisotropy, 8);
    this.ownedTextures.push(tex);
    return tex;
  }

  /**
   * Zone 1: Warehouse East Annex — 4th heavy-duty storage rack along East backroom wall
   * at x = +8.32, z = -7.85 (6 live interactive warehouse crate slots).
   */
  private buildWarehouseAnnexZone(maxAnisotropy: number): void {
    this.warehouseAnnexGroup.name = 'Expansion_WarehouseAnnex';

    const cx = 8.32;
    const cz = -7.85;
    const rackLen = 2.04; // along Z
    const rackDepth = 0.86; // along X
    const rackH = 2.28;

    const steelMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.48, metalness: 0.35 })
    );
    const beamMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45, metalness: 0.2 })
    );
    const deckMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xd6b489, roughness: 0.82 })
    );

    const postGeo = this.trackGeo(new THREE.BoxGeometry(0.08, rackH, 0.08));
    const postOffsets: Array<[number, number]> = [
      [-rackDepth * 0.46, -rackLen * 0.48],
      [rackDepth * 0.46, -rackLen * 0.48],
      [-rackDepth * 0.46, rackLen * 0.48],
      [rackDepth * 0.46, rackLen * 0.48],
    ];
    for (const [ox, oz] of postOffsets) {
      const post = new THREE.Mesh(postGeo, steelMat);
      post.position.set(cx + ox, rackH * 0.5, cz + oz);
      post.castShadow = true;
      post.receiveShadow = true;
      this.warehouseAnnexGroup.add(post);
    }

    const beamGeo = this.trackGeo(new THREE.BoxGeometry(0.06, 0.08, rackLen));
    const deckGeo = this.trackGeo(new THREE.BoxGeometry(rackDepth - 0.08, 0.05, rackLen - 0.1));
    const deckHeights = [0.22, 1.16, 2.08];

    for (const h of deckHeights) {
      const frontBeam = new THREE.Mesh(beamGeo, beamMat);
      frontBeam.position.set(cx - rackDepth * 0.46, h - 0.02, cz);
      const backBeam = new THREE.Mesh(beamGeo, beamMat);
      backBeam.position.set(cx + rackDepth * 0.46, h - 0.02, cz);
      const deck = new THREE.Mesh(deckGeo, deckMat);
      deck.position.set(cx, h, cz);
      deck.receiveShadow = true;
      this.warehouseAnnexGroup.add(frontBeam, backBeam, deck);
    }

    // Header sign facing West into the warehouse room
    const signTex = this.createSignTexture(
      'EAST ANNEX',
      'EXTRA STOCK RACK',
      '#1e3a8a',
      '#fbbf24',
      maxAnisotropy
    );
    const signMat = this.trackMat(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45 }));
    const signBoard = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.06, 0.34, 1.35)), signMat);
    signBoard.position.set(cx - rackDepth * 0.45, rackH + 0.14, cz);
    this.warehouseAnnexGroup.add(signBoard);

    // 6 live interactive warehouse crate slots (2 accessible levels × 3 bays)
    const slotLevels = [
      { levelIdx: 0, y: 0.25 },
      { levelIdx: 1, y: 1.19 },
    ];
    const zSlots = [cz - 0.64, cz, cz + 0.64];

    for (const lvl of slotLevels) {
      zSlots.forEach((slotZ, colIdx) => {
        this.annexWarehouseSlots.push({
          id: `exp-wh-l${lvl.levelIdx}-c${colIdx}`,
          initialProductId: '',
          initialQuantity: 0,
          maxCapacity: 12,
          position: [cx - 0.04, lvl.y, slotZ],
          rotationY: -Math.PI / 2, // Label faces West (-X) into warehouse floor
          rackLabel: `East Annex Rack · Tier ${lvl.levelIdx + 1} Bay ${colIdx + 1}`,
        });
      });
    }

    this.collisions.addCenteredBox('exp-warehouse-annex', cx, cz, rackDepth + 0.08, rackLen + 0.08, false);
  }

  /**
   * Zone 2: Front Feature Display Island — double-sided colorful promo island in open lobby
   * at x = +3.55, z = +5.35 (6 live all-category retail shelf slots).
   */
  private buildExpressShelfIslandZone(maxAnisotropy: number): void {
    this.shelfIslandGroup.name = 'Expansion_ExpressShelfIsland';

    const cx = 3.55;
    const cz = 5.35;
    const widthX = 2.24;
    const depthZ = 1.04;

    const baseMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 })
    );
    const trimMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.42 })
    );
    const woodMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xe6c89c, roughness: 0.72 })
    );
    const spineMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 })
    );

    // Rounded-look plinth base & lower accent skirt
    const skirt = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(widthX, 0.22, depthZ)),
      trimMat
    );
    skirt.position.set(cx, 0.11, cz);
    skirt.castShadow = true;
    skirt.receiveShadow = true;

    const lowerBody = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(widthX - 0.06, 0.54, depthZ - 0.08)),
      baseMat
    );
    lowerBody.position.set(cx, 0.49, cz);
    lowerBody.castShadow = true;
    lowerBody.receiveShadow = true;

    // Display tabletop deck (y = 0.78 top surface)
    const deck = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(widthX + 0.04, 0.06, depthZ + 0.02)),
      woodMat
    );
    deck.position.set(cx, 0.77, cz);
    deck.castShadow = true;
    deck.receiveShadow = true;

    // Central divider spine separating North & South display bays
    const spine = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(widthX - 0.08, 0.62, 0.08)),
      spineMat
    );
    spine.position.set(cx, 1.11, cz);
    spine.castShadow = true;

    // End cap pillars
    const capGeo = this.trackGeo(new THREE.BoxGeometry(0.08, 1.44, depthZ - 0.04));
    const capW = new THREE.Mesh(capGeo, trimMat);
    capW.position.set(cx - widthX * 0.5 + 0.04, 0.72, cz);
    const capE = new THREE.Mesh(capGeo, trimMat);
    capE.position.set(cx + widthX * 0.5 - 0.04, 0.72, cz);

    // Overhead feature header sign
    const signTex = this.createSignTexture(
      'FEATURE ISLAND',
      'FRESH PICKS · ALL AISLES',
      '#ea580c',
      '#fef08a',
      maxAnisotropy
    );
    const signMat = this.trackMat(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4 }));
    const signBoard = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.52, 0.34, 0.09)),
      signMat
    );
    signBoard.position.set(cx, 1.66, cz);

    const poleGeo = this.trackGeo(new THREE.CylinderGeometry(0.026, 0.026, 0.34, 10));
    const poleMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.5, roughness: 0.35 })
    );
    const poleW = new THREE.Mesh(poleGeo, poleMat);
    poleW.position.set(cx - 0.52, 1.48, cz);
    const poleE = new THREE.Mesh(poleGeo, poleMat);
    poleE.position.set(cx + 0.52, 1.48, cz);

    this.shelfIslandGroup.add(skirt, lowerBody, deck, spine, capW, capE, signBoard, poleW, poleE);

    // 6 live retail shelf slots (3 North-facing + 3 South-facing along X)
    const bayXs = [cx - 0.7, cx, cx + 0.7];
    const surfaceY = 0.805;

    bayXs.forEach((bx, idx) => {
      this.islandShelfSlots.push({
        id: `exp-island-n-${idx}`,
        shelfGroupId: 'expansion-feature-island',
        label: `Feature Island · North Bay ${idx + 1}`,
        allowedCategories: [...ALL_CATEGORIES],
        surfacePosition: [bx, surfaceY, cz - 0.28],
        facingNormal: [0, 0, -1],
        width: 0.64,
        depth: 0.42,
        clearanceHeight: 0.52,
        maxCapacity: 8,
      });

      this.islandShelfSlots.push({
        id: `exp-island-s-${idx}`,
        shelfGroupId: 'expansion-feature-island',
        label: `Feature Island · South Bay ${idx + 1}`,
        allowedCategories: [...ALL_CATEGORIES],
        surfacePosition: [bx, surfaceY, cz + 0.28],
        facingNormal: [0, 0, 1],
        width: 0.64,
        depth: 0.42,
        clearanceHeight: 0.52,
        maxCapacity: 8,
      });
    });

    this.collisions.addCenteredBox('exp-shelf-island', cx, cz, widthX + 0.08, depthZ + 0.08, false);
  }

  /**
   * Zone 3: Checkout Comfort Lounge — benches, magazine rack & comfort rail
   * in the open South-West window bay at x = -6.55, z = +8.92.
   */
  private buildCustomerWaitingLoungeZone(maxAnisotropy: number): void {
    this.waitingLoungeGroup.name = 'Expansion_WaitingLounge';

    const cx = -6.55;
    const cz = 8.92;

    const woodMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xb47b47, roughness: 0.65 })
    );
    const cushionMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.72 })
    );
    const brassMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.32, metalness: 0.65 })
    );
    const rugMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.9 })
    );

    // Decorative floor runner mat
    const matMesh = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(3.15, 0.014, 0.96)),
      rugMat
    );
    matMesh.position.set(cx, 0.007, cz);
    matMesh.receiveShadow = true;
    this.waitingLoungeGroup.add(matMesh);

    // Two cozy cartoon waiting benches
    const benchPositions = [cx - 0.82, cx + 0.45];
    const seatGeo = this.trackGeo(new THREE.BoxGeometry(1.12, 0.08, 0.46));
    const cushionGeo = this.trackGeo(new THREE.BoxGeometry(1.04, 0.09, 0.42));
    const backGeo = this.trackGeo(new THREE.BoxGeometry(1.08, 0.36, 0.07));
    const legGeo = this.trackGeo(new THREE.BoxGeometry(0.07, 0.42, 0.07));

    for (const bx of benchPositions) {
      const seat = new THREE.Mesh(seatGeo, woodMat);
      seat.position.set(bx, 0.44, cz + 0.04);
      seat.castShadow = true;

      const cushion = new THREE.Mesh(cushionGeo, cushionMat);
      cushion.position.set(bx, 0.51, cz + 0.04);
      cushion.castShadow = true;

      const back = new THREE.Mesh(backGeo, cushionMat);
      back.position.set(bx, 0.74, cz + 0.25);
      back.castShadow = true;

      this.waitingLoungeGroup.add(seat, cushion, back);

      for (const lx of [-0.46, 0.46]) {
        for (const lz of [-0.15, 0.18]) {
          const leg = new THREE.Mesh(legGeo, woodMat);
          leg.position.set(bx + lx, 0.21, cz + 0.04 + lz);
          this.waitingLoungeGroup.add(leg);
        }
      }
    }

    // Magazine & promo flyer kiosk on east edge of lounge
    const kioskX = cx + 1.32;
    const kioskBody = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.46, 1.08, 0.44)),
      woodMat
    );
    kioskBody.position.set(kioskX, 0.54, cz);
    kioskBody.castShadow = true;

    const signTex = this.createSignTexture(
      'WEEKLY DEALS',
      'LOUNGE & FLYERS',
      '#0f766e',
      '#fef08a',
      maxAnisotropy
    );
    const signMat = this.trackMat(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45 }));
    const signHeader = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.48, 0.24, 0.06)),
      signMat
    );
    signHeader.position.set(kioskX, 1.2, cz - 0.12);

    // Colorful flyer stacks
    const flyerColors = [0xef4444, 0x3b82f6, 0xf59e0b];
    const flyerGeo = this.trackGeo(new THREE.BoxGeometry(0.11, 0.16, 0.03));
    flyerColors.forEach((col, i) => {
      const fMat = this.trackMat(new THREE.MeshStandardMaterial({ color: col, roughness: 0.4 }));
      const fMesh = new THREE.Mesh(flyerGeo, fMat);
      fMesh.position.set(kioskX - 0.13 + i * 0.13, 0.88, cz - 0.23);
      this.waitingLoungeGroup.add(fMesh);
    });

    // Brass comfort stanchion accent posts flanking the lounge
    const postGeo = this.trackGeo(new THREE.CylinderGeometry(0.025, 0.035, 0.78, 10));
    const leftPost = new THREE.Mesh(postGeo, brassMat);
    leftPost.position.set(cx - 1.5, 0.39, cz - 0.35);
    const rightPost = new THREE.Mesh(postGeo, brassMat);
    rightPost.position.set(cx + 1.52, 0.39, cz - 0.35);

    this.waitingLoungeGroup.add(kioskBody, signHeader, leftPost, rightPost);

    this.collisions.addCenteredBox('exp-waiting-lounge', cx, cz, 3.24, 1.0, false);
  }

  /**
   * Zone 4: Storefront Feature Showcase — two illuminated window display pedestals
   * plus overhead warm timber welcome arches over the entrance lobby.
   */
  private buildStoreDecorGalleryZone(): void {
    this.decorGalleryGroup.name = 'Expansion_DecorGallery';

    const pedMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.45 })
    );
    const goldMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        roughness: 0.28,
        metalness: 0.55,
      })
    );
    const glowMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xfde047,
        emissiveIntensity: 0.75,
        roughness: 0.25,
      })
    );
    const archTimberMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.58 })
    );

    const pedestalCoords: Array<[number, number, number]> = [
      [-3.85, 9.25, 0x10b981],
      [4.75, 9.25, 0xf97316],
    ];

    const pedGeo = this.trackGeo(new THREE.BoxGeometry(0.84, 0.92, 0.5));
    const trimGeo = this.trackGeo(new THREE.BoxGeometry(0.9, 0.08, 0.56));
    const orbGeo = this.trackGeo(new THREE.SphereGeometry(0.16, 14, 12));
    const coneGeo = this.trackGeo(new THREE.ConeGeometry(0.22, 0.42, 12));

    for (const [px, pz, accentColor] of pedestalCoords) {
      const base = new THREE.Mesh(pedGeo, pedMat);
      base.position.set(px, 0.46, pz);
      base.castShadow = true;
      base.receiveShadow = true;

      const crown = new THREE.Mesh(trimGeo, goldMat);
      crown.position.set(px, 0.95, pz);

      const accentMat = this.trackMat(
        new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.35 })
      );
      const sculpture = new THREE.Mesh(coneGeo, accentMat);
      sculpture.position.set(px, 1.2, pz);
      sculpture.castShadow = true;

      const topper = new THREE.Mesh(orbGeo, glowMat);
      topper.position.set(px, 1.48, pz);

      this.decorGalleryGroup.add(base, crown, sculpture, topper);
    }

    // Overhead welcome arches spanning entrance lobby (y = 3.35+, non-colliding)
    const beamGeo = this.trackGeo(new THREE.BoxGeometry(4.6, 0.16, 0.24));
    const stripGeo = this.trackGeo(new THREE.BoxGeometry(4.2, 0.045, 0.09));
    for (const az of [7.65, 9.2]) {
      const beam = new THREE.Mesh(beamGeo, archTimberMat);
      beam.position.set(0, 3.38, az);
      const strip = new THREE.Mesh(stripGeo, glowMat);
      strip.position.set(0, 3.29, az);
      this.decorGalleryGroup.add(beam, strip);
    }

    this.collisions.addCenteredBox('exp-decor-ped-w', -3.85, 9.25, 0.92, 0.58, false);
    this.collisions.addCenteredBox('exp-decor-ped-e', 4.75, 9.25, 0.92, 0.58, false);
  }

  /**
   * Synchronizes 3D visibility and CollisionSystem AABBs with unlocked expansions.
   */
  public applyUnlockedZones(mods: ExpansionEffectModifiers): void {
    this.warehouseAnnexGroup.visible = mods.unlockedWarehouseAnnex;
    this.collisions.setEnabled('exp-warehouse-annex', mods.unlockedWarehouseAnnex);

    this.shelfIslandGroup.visible = mods.unlockedShelfIsland;
    this.collisions.setEnabled('exp-shelf-island', mods.unlockedShelfIsland);

    this.waitingLoungeGroup.visible = mods.unlockedWaitingLounge;
    this.collisions.setEnabled('exp-waiting-lounge', mods.unlockedWaitingLounge);

    this.decorGalleryGroup.visible = mods.unlockedDecorGallery;
    this.collisions.setEnabled('exp-decor-ped-w', mods.unlockedDecorGallery);
    this.collisions.setEnabled('exp-decor-ped-e', mods.unlockedDecorGallery);
  }

  public dispose(): void {
    for (const geo of this.ownedGeometries) geo.dispose();
    for (const mat of this.ownedMaterials) mat.dispose();
    for (const tex of this.ownedTextures) tex.dispose();
    this.ownedGeometries = [];
    this.ownedMaterials = [];
    this.ownedTextures = [];
  }
}
