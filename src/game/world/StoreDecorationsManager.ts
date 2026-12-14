import * as THREE from 'three';

/**
 * Manages optional, non-colliding 3D cartoon decorative upgrades inside the supermarket.
 * Strictly preserves existing supermarket geometry, shelf/warehouse layout, and A* navigation paths.
 */
export class StoreDecorationsManager {
  public readonly root = new THREE.Group();

  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];
  private textures: THREE.Texture[] = [];

  private lightingTiers: THREE.Group[] = [];
  private floorTiers: THREE.Group[] = [];
  private wallTiers: THREE.Group[] = [];
  private extraTiers: THREE.Group[] = [];

  private animatedBunting: THREE.Group[] = [];
  private animatedGlowMats: THREE.MeshStandardMaterial[] = [];
  private animClock = 0;

  private maxAnisotropy: number;

  constructor(maxAnisotropy = 4) {
    this.root.name = 'StoreUpgradeDecorations';
    this.maxAnisotropy = maxAnisotropy;

    this.buildLightingTiers();
    this.buildFloorTiers();
    this.buildWallTiers();
    this.buildExtraTiers();

    // Start hidden until unlocked/purchased
    this.applyLevels(0, 0, 0, 0);
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geos.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.mats.push(m);
    return m;
  }

  private trackTex<T extends THREE.Texture>(t: T): T {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(4, this.maxAnisotropy);
    this.textures.push(t);
    return t;
  }

  public applyLevels(lighting: number, floor: number, walls: number, extras: number): void {
    this.lightingTiers.forEach((grp, idx) => {
      grp.visible = lighting >= idx + 1;
    });
    this.floorTiers.forEach((grp, idx) => {
      grp.visible = floor >= idx + 1;
    });
    this.wallTiers.forEach((grp, idx) => {
      grp.visible = walls >= idx + 1;
    });
    this.extraTiers.forEach((grp, idx) => {
      grp.visible = extras >= idx + 1;
    });
  }

  public update(dt: number): void {
    this.animClock += dt;

    // Gentle ceiling breeze sway on festive bunting
    for (let i = 0; i < this.animatedBunting.length; i++) {
      const grp = this.animatedBunting[i];
      if (!grp.visible) continue;
      grp.rotation.x = Math.sin(this.animClock * 1.6 + i * 1.2) * 0.045;
    }

    // Subtle warm shimmer on marquee bulbs
    if (this.animatedGlowMats.length > 0) {
      const pulse = 0.85 + Math.sin(this.animClock * 2.4) * 0.12;
      for (const m of this.animatedGlowMats) {
        m.emissiveIntensity = pulse;
      }
    }
  }

  // --- Category 1: Warm Pendant Lighting (y = 3.25..4.10, completely overhead) ---
  private buildLightingTiers(): void {
    const cordGeo = this.trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.72, 8));
    const shadeGeo = this.trackGeo(new THREE.ConeGeometry(0.32, 0.24, 14, 1, true));
    const capGeo = this.trackGeo(new THREE.CylinderGeometry(0.08, 0.11, 0.08, 10));
    const bulbGeo = this.trackGeo(new THREE.SphereGeometry(0.11, 12, 10));
    const orbGeo = this.trackGeo(new THREE.SphereGeometry(0.16, 14, 12));
    const marqueeBarGeo = this.trackGeo(new THREE.BoxGeometry(5.8, 0.14, 0.14));
    const smallBulbGeo = this.trackGeo(new THREE.SphereGeometry(0.07, 10, 8));

    const brassMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.35, metalness: 0.45 })
    );
    const shadeMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x0f766e,
        roughness: 0.42,
        metalness: 0.1,
        side: THREE.DoubleSide,
      })
    );
    const bulbMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfff7ed,
        emissive: 0xfde68a,
        emissiveIntensity: 0.9,
        roughness: 0.2,
      })
    );
    const marqueeMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: 0xfbbf24,
        emissiveIntensity: 0.88,
        roughness: 0.25,
      })
    );
    this.animatedGlowMats.push(marqueeMat);

    // Tier 1: 3 Central Aisle Pendant Lanterns + soft warm PointLight
    const t1 = new THREE.Group();
    const centralZs = [-2.2, 2.2, 6.2];
    for (const z of centralZs) {
      const lamp = new THREE.Group();
      lamp.position.set(0, 4.1, z);

      const cord = new THREE.Mesh(cordGeo, brassMat);
      cord.position.y = -0.36;
      lamp.add(cord);

      const cap = new THREE.Mesh(capGeo, brassMat);
      cap.position.y = -0.7;
      lamp.add(cap);

      const shade = new THREE.Mesh(shadeGeo, shadeMat);
      shade.position.y = -0.82;
      lamp.add(shade);

      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.y = -0.88;
      lamp.add(bulb);

      t1.add(lamp);
    }
    const pLight1 = new THREE.PointLight(0xffedd5, 0.55, 11, 1.8);
    pLight1.position.set(0, 3.15, 2.2);
    t1.add(pLight1);
    this.root.add(t1);
    this.lightingTiers.push(t1);

    // Tier 2: 4 Side Aisle Warm Globe Pendants + soft lobby PointLight
    const t2 = new THREE.Group();
    const orbCoords: Array<[number, number]> = [
      [-4.5, -1.2],
      [4.5, -1.2],
      [-4.5, 3.2],
      [4.5, 3.2],
    ];
    for (const [x, z] of orbCoords) {
      const fixture = new THREE.Group();
      fixture.position.set(x, 4.1, z);
      const cord = new THREE.Mesh(cordGeo, brassMat);
      cord.scale.y = 0.78;
      cord.position.y = -0.28;
      fixture.add(cord);

      const orb = new THREE.Mesh(orbGeo, bulbMat);
      orb.position.y = -0.64;
      fixture.add(orb);
      t2.add(fixture);
    }
    const pLight2 = new THREE.PointLight(0xfef3c7, 0.5, 10, 1.8);
    pLight2.position.set(0, 3.15, 6.2);
    t2.add(pLight2);
    this.root.add(t2);
    this.lightingTiers.push(t2);

    // Tier 3: Entrance Marquee Warm Light Bar
    const t3 = new THREE.Group();
    const bar = new THREE.Mesh(marqueeBarGeo, brassMat);
    bar.position.set(0, 3.62, 9.74);
    t3.add(bar);
    for (let i = 0; i < 9; i++) {
      const bx = -2.56 + i * 0.64;
      const b = new THREE.Mesh(smallBulbGeo, marqueeMat);
      b.position.set(bx, 3.53, 9.68);
      t3.add(b);
    }
    this.root.add(t3);
    this.lightingTiers.push(t3);
  }

  // --- Category 2: Signature Non-Colliding Floor Runners (y = 0.014, polygonOffset) ---
  private buildFloorTiers(): void {
    const createFlatMat = (color: number, map?: THREE.Texture) =>
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color,
          map: map ?? null,
          roughness: 0.78,
          metalness: 0.02,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
          transparent: Boolean(map),
        })
      );

    // Tier 1: Emerald & Gold Welcome Carpet Runner in Entrance Lobby
    const t1 = new THREE.Group();
    const outerGeo = this.trackGeo(new THREE.PlaneGeometry(2.7, 3.7));
    const innerGeo = this.trackGeo(new THREE.PlaneGeometry(2.38, 3.38));

    const goldMat = createFlatMat(0xeab308);
    const emeraldMat = createFlatMat(0x0f766e);

    const outer = new THREE.Mesh(outerGeo, goldMat);
    outer.rotation.x = -Math.PI / 2;
    outer.position.set(0, 0.012, 6.45);
    t1.add(outer);

    const inner = new THREE.Mesh(innerGeo, emeraldMat);
    inner.rotation.x = -Math.PI / 2;
    inner.position.set(0, 0.015, 6.45);
    t1.add(inner);

    this.root.add(t1);
    this.floorTiers.push(t1);

    // Tier 2: Crisp Cross-Corridor Trim Stripes along main aisles
    const t2 = new THREE.Group();
    const stripGeo = this.trackGeo(new THREE.PlaneGeometry(14.2, 0.34));
    const trimGeo = this.trackGeo(new THREE.PlaneGeometry(14.2, 0.07));
    const mintStripMat = createFlatMat(0x14b8a6);

    for (const zPos of [3.35, -4.35]) {
      const strip = new THREE.Mesh(stripGeo, mintStripMat);
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(0, 0.013, zPos);
      t2.add(strip);

      const topTrim = new THREE.Mesh(trimGeo, goldMat);
      topTrim.rotation.x = -Math.PI / 2;
      topTrim.position.set(0, 0.015, zPos - 0.16);
      t2.add(topTrim);

      const botTrim = new THREE.Mesh(trimGeo, goldMat);
      botTrim.rotation.x = -Math.PI / 2;
      botTrim.position.set(0, 0.015, zPos + 0.16);
      t2.add(botTrim);
    }
    this.root.add(t2);
    this.floorTiers.push(t2);

    // Tier 3: Gilded FreshMart Entrance Crest Medallion
    const t3 = new THREE.Group();
    const crestTex = this.createMedallionTexture();
    const crestGeo = this.trackGeo(new THREE.CircleGeometry(1.08, 32));
    const crestMat = createFlatMat(0xffffff, crestTex);
    const crest = new THREE.Mesh(crestGeo, crestMat);
    crest.rotation.x = -Math.PI / 2;
    crest.position.set(0, 0.018, 6.45);
    t3.add(crest);
    this.root.add(t3);
    this.floorTiers.push(t3);
  }

  // --- Category 3: Framed Wall Art & Department Banners ---
  private buildWallTiers(): void {
    const frameGeo = this.trackGeo(new THREE.BoxGeometry(1.96, 1.24, 0.07));
    const canvasGeo = this.trackGeo(new THREE.PlaneGeometry(1.78, 1.06));
    const bannerFrameGeo = this.trackGeo(new THREE.BoxGeometry(2.8, 0.78, 0.07));
    const bannerFaceGeo = this.trackGeo(new THREE.PlaneGeometry(2.62, 0.62));

    const woodFrameMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.55 })
    );

    const makePoster = (
      title: string,
      subtitle: string,
      bg: string,
      accent: string,
      pos: [number, number, number],
      rotY: number
    ): THREE.Group => {
      const grp = new THREE.Group();
      grp.position.set(pos[0], pos[1], pos[2]);
      grp.rotation.y = rotY;

      const frame = new THREE.Mesh(frameGeo, woodFrameMat);
      grp.add(frame);

      const tex = this.createPosterTexture(title, subtitle, bg, accent);
      const mat = this.trackMat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 }));
      const face = new THREE.Mesh(canvasGeo, mat);
      face.position.z = 0.038;
      grp.add(face);
      return grp;
    };

    // Tier 1: East & West Main Framed Posters
    const t1 = new THREE.Group();
    t1.add(
      makePoster(
        'FARM FRESH DAIRY',
        'CHILLED DAILY · GRADE A',
        '#e0f2fe',
        '#0284c7',
        [8.88, 2.58, 1.6],
        -Math.PI / 2
      )
    );
    t1.add(
      makePoster(
        'SUNRISE BAKERY',
        'WARM LOAVES & TREATS',
        '#fef3c7',
        '#d97706',
        [-8.88, 2.58, 1.6],
        Math.PI / 2
      )
    );
    this.root.add(t1);
    this.wallTiers.push(t1);

    // Tier 2: Secondary Wall Posters
    const t2 = new THREE.Group();
    t2.add(
      makePoster(
        'CRISP MARKET',
        'QUALITY PANTRY GOODS',
        '#dcfce7',
        '#15803d',
        [8.88, 2.58, -2.3],
        -Math.PI / 2
      )
    );
    t2.add(
      makePoster(
        'COOL REFRESHERS',
        'JUICES & SPRING WATER',
        '#fce7f3',
        '#be185d',
        [-8.88, 2.58, -2.3],
        Math.PI / 2
      )
    );
    this.root.add(t2);
    this.wallTiers.push(t2);

    // Tier 3: North Partition Department Banners flanking Storage Archway (x = ±5.4, z = -5.45)
    const t3 = new THREE.Group();
    const bannerSpecs: Array<{ x: number; title: string; subtitle: string; bg: string; accent: string }> = [
      {
        x: -5.4,
        title: 'QUALITY GROCERIES',
        subtitle: 'EVERYDAY GREAT VALUE',
        bg: '#0f766e',
        accent: '#fbbf24',
      },
      {
        x: 5.4,
        title: 'FRESH NEIGHBORHOOD MARKET',
        subtitle: 'FRIENDLY SERVICE DAILY',
        bg: '#1d4ed8',
        accent: '#fde047',
      },
    ];
    for (const spec of bannerSpecs) {
      const grp = new THREE.Group();
      grp.position.set(spec.x, 2.75, -5.45);
      const frame = new THREE.Mesh(bannerFrameGeo, woodFrameMat);
      grp.add(frame);

      const tex = this.createBannerTexture(spec.title, spec.subtitle, spec.bg, spec.accent);
      const mat = this.trackMat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4 }));
      const face = new THREE.Mesh(bannerFaceGeo, mat);
      face.position.z = 0.038;
      grp.add(face);
      t3.add(grp);
    }
    this.root.add(t3);
    this.wallTiers.push(t3);
  }

  // --- Category 4: Grand Market Decor Pack (Overhead Bunting, Corner Ferns, Award Plaque) ---
  private buildExtraTiers(): void {
    // Tier 1: Overhead Festive Pennant Bunting Strings (y = 3.55)
    const t1 = new THREE.Group();
    const stringGeo = this.trackGeo(new THREE.CylinderGeometry(0.012, 0.012, 15.2, 6));
    const flagGeo = this.trackGeo(new THREE.ConeGeometry(0.16, 0.34, 3));
    const stringMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.8 }));
    const flagColors = [0xef4444, 0xf59e0b, 0x10b981, 0x3b82f6, 0xec4899];
    const flagMats = flagColors.map((c) =>
      this.trackMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 }))
    );

    for (const zPos of [5.3, 0.4]) {
      const row = new THREE.Group();
      row.position.set(0, 3.55, zPos);

      const wire = new THREE.Mesh(stringGeo, stringMat);
      wire.rotation.z = Math.PI / 2;
      row.add(wire);

      for (let i = 0; i < 18; i++) {
        const fx = -7.0 + i * (14.0 / 17);
        const flag = new THREE.Mesh(flagGeo, flagMats[i % flagMats.length]);
        flag.position.set(fx, -0.18, 0);
        flag.rotation.z = Math.PI;
        row.add(flag);
      }

      this.animatedBunting.push(row);
      t1.add(row);
    }
    this.root.add(t1);
    this.extraTiers.push(t1);

    // Tier 2: Stylized Cartoon Potted Corner Ferns tucked flush in unused front corners
    const t2 = new THREE.Group();
    const potGeo = this.trackGeo(new THREE.CylinderGeometry(0.28, 0.21, 0.44, 12));
    const soilGeo = this.trackGeo(new THREE.CylinderGeometry(0.25, 0.25, 0.04, 10));
    const leafGeo = this.trackGeo(new THREE.ConeGeometry(0.18, 0.62, 6));

    const potMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.6 }));
    const soilMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.9 }));
    const leafMatA = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.55 }));
    const leafMatB = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.55 }));

    const cornerPositions: Array<[number, number]> = [
      [-8.35, 9.15],
      [8.35, 9.15],
    ];
    for (const [cx, cz] of cornerPositions) {
      const plant = new THREE.Group();
      plant.position.set(cx, 0, cz);

      const pot = new THREE.Mesh(potGeo, potMat);
      pot.position.y = 0.22;
      plant.add(pot);

      const soil = new THREE.Mesh(soilGeo, soilMat);
      soil.position.y = 0.43;
      plant.add(soil);

      for (let i = 0; i < 7; i++) {
        const angle = (i / 7) * Math.PI * 2;
        const leaf = new THREE.Mesh(leafGeo, i % 2 === 0 ? leafMatA : leafMatB);
        leaf.position.set(Math.cos(angle) * 0.16, 0.68, Math.sin(angle) * 0.16);
        leaf.rotation.z = -Math.cos(angle) * 0.48;
        leaf.rotation.x = Math.sin(angle) * 0.48;
        plant.add(leaf);
      }

      const centerLeaf = new THREE.Mesh(leafGeo, leafMatB);
      centerLeaf.position.y = 0.78;
      centerLeaf.scale.set(0.85, 1.15, 0.85);
      plant.add(centerLeaf);

      t2.add(plant);
    }
    this.root.add(t2);
    this.extraTiers.push(t2);

    // Tier 3: Illuminated Golden Archway Award Plaque (above storage archway at y = 3.48)
    const t3 = new THREE.Group();
    const plaqueFrameGeo = this.trackGeo(new THREE.BoxGeometry(2.9, 0.62, 0.08));
    const plaqueFaceGeo = this.trackGeo(new THREE.PlaneGeometry(2.72, 0.48));
    const goldFrameMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xd97706,
        emissiveIntensity: 0.28,
        roughness: 0.3,
        metalness: 0.5,
      })
    );

    const plaque = new THREE.Group();
    plaque.position.set(0, 3.48, -5.42);
    plaque.add(new THREE.Mesh(plaqueFrameGeo, goldFrameMat));

    const plaqueTex = this.createBannerTexture(
      '★ PREMIER FRESHMART ★',
      'TOP RATED NEIGHBORHOOD GROCER',
      '#1e293b',
      '#fde047'
    );
    const plaqueFaceMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: plaqueTex,
        emissive: 0xfef08a,
        emissiveMap: plaqueTex,
        emissiveIntensity: 0.22,
        roughness: 0.35,
      })
    );
    const plaqueFace = new THREE.Mesh(plaqueFaceGeo, plaqueFaceMat);
    plaqueFace.position.z = 0.044;
    plaque.add(plaqueFace);
    t3.add(plaque);

    this.root.add(t3);
    this.extraTiers.push(t3);
  }

  // --- Procedural Canvas Textures ---
  private createPosterTexture(
    title: string,
    subtitle: string,
    bg: string,
    accent: string
  ): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 304;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Inner cartoon card border
    ctx.strokeStyle = accent;
    ctx.lineWidth = 14;
    ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36);

    // Decorative top badge circle
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(256, 86, 36, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★', 256, 88);

    ctx.fillStyle = '#0f172a';
    ctx.font = '900 40px sans-serif';
    ctx.fillText(title, 256, 174);

    ctx.fillStyle = accent;
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(subtitle, 256, 226);

    return this.trackTex(new THREE.CanvasTexture(canvas));
  }

  private createBannerTexture(
    title: string,
    subtitle: string,
    bg: string,
    accent: string
  ): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 160;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = accent;
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

    ctx.fillStyle = accent;
    ctx.font = '900 36px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 320, 66);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(subtitle, 320, 114);

    return this.trackTex(new THREE.CanvasTexture(canvas));
  }

  private createMedallionTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;

    ctx.clearRect(0, 0, 512, 512);

    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(256, 256, 236, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.arc(256, 256, 224, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#0f766e';
    ctx.beginPath();
    ctx.arc(256, 256, 176, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 64px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★', 256, 178);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 44px sans-serif';
    ctx.fillText('FRESHMART', 256, 266);

    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('EST. FRESH DAILY', 256, 326);

    return this.trackTex(new THREE.CanvasTexture(canvas));
  }

  public dispose(): void {
    this.root.clear();
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
    for (const t of this.textures) t.dispose();
    this.geos = [];
    this.mats = [];
    this.textures = [];
    this.lightingTiers = [];
    this.floorTiers = [];
    this.wallTiers = [];
    this.extraTiers = [];
    this.animatedBunting = [];
    this.animatedGlowMats = [];
  }
}
