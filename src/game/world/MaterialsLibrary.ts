import * as THREE from 'three';

/**
 * Shared procedural texture & cartoon PBR material library.
 * Centralizes materials to minimize draw calls and cleanly dispose GPU resources.
 */
export class MaterialsLibrary {
  private textures: THREE.Texture[] = [];
  private materials: THREE.Material[] = [];
  private maxAnisotropy: number;
  private isSoftwareGl: boolean;

  // Named shared materials
  public floorTile!: THREE.MeshStandardMaterial;
  public storageFloor!: THREE.MeshStandardMaterial;
  public sidewalkFloor!: THREE.MeshStandardMaterial;
  public roadAsphalt!: THREE.MeshStandardMaterial;
  public grassLawn!: THREE.MeshStandardMaterial;

  public wallUpper!: THREE.MeshStandardMaterial;
  public wallLowerMint!: THREE.MeshStandardMaterial;
  public wallAccentCoral!: THREE.MeshStandardMaterial;
  public wallStorage!: THREE.MeshStandardMaterial;
  public wallExterior!: THREE.MeshStandardMaterial;
  public ceilingTile!: THREE.MeshStandardMaterial;
  public ceilingBeam!: THREE.MeshStandardMaterial;
  public lightFixtureEmissive!: THREE.MeshStandardMaterial;
  public lightFixtureFrame!: THREE.MeshStandardMaterial;

  public glassStorefront!: THREE.MeshPhysicalMaterial;
  public glassDoor!: THREE.MeshPhysicalMaterial;
  public aluminumFrame!: THREE.MeshStandardMaterial;
  public chromeMetal!: THREE.MeshStandardMaterial;
  public darkSteel!: THREE.MeshStandardMaterial;

  public shelfBodyWhite!: THREE.MeshStandardMaterial;
  public shelfBackCream!: THREE.MeshStandardMaterial;
  public shelfTrimCoral!: THREE.MeshStandardMaterial;
  public shelfTrimTeal!: THREE.MeshStandardMaterial;
  public shelfTrimAmber!: THREE.MeshStandardMaterial;

  public chillerBody!: THREE.MeshStandardMaterial;
  public chillerInterior!: THREE.MeshStandardMaterial;
  public chillerGlass!: THREE.MeshPhysicalMaterial;

  public checkoutBody!: THREE.MeshStandardMaterial;
  public checkoutAccent!: THREE.MeshStandardMaterial;
  public conveyorBelt!: THREE.MeshStandardMaterial;
  public scannerGlass!: THREE.MeshStandardMaterial;
  public posScreenMat!: THREE.MeshStandardMaterial;
  public posScreenTexture!: THREE.CanvasTexture;
  private posScreenCanvas!: HTMLCanvasElement;

  public rackBlue!: THREE.MeshStandardMaterial;
  public rackOrange!: THREE.MeshStandardMaterial;
  public woodPallet!: THREE.MeshStandardMaterial;
  public cardboardBox!: THREE.MeshStandardMaterial;
  public hazardFloor!: THREE.MeshStandardMaterial;
  public welcomeMat!: THREE.MeshStandardMaterial;
  public awningMat!: THREE.MeshStandardMaterial;

  public basketTeal!: THREE.MeshStandardMaterial;
  public basketCoral!: THREE.MeshStandardMaterial;
  public cartHandleRed!: THREE.MeshStandardMaterial;
  public wheelRubber!: THREE.MeshStandardMaterial;

  public treeBark!: THREE.MeshStandardMaterial;
  public treeFoliageLight!: THREE.MeshStandardMaterial;
  public treeFoliageDark!: THREE.MeshStandardMaterial;

  public openSignMat!: THREE.MeshStandardMaterial;
  private openSignCanvas!: HTMLCanvasElement;
  private openSignTexture!: THREE.CanvasTexture;

  constructor(maxAnisotropy: number, isSoftwareGl: boolean) {
    this.maxAnisotropy = Math.min(maxAnisotropy, 8);
    this.isSoftwareGl = isSoftwareGl;
    this.initMaterials();
  }

  private trackTex<T extends THREE.Texture>(tex: T, isColor = true): T {
    if (isColor) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    tex.anisotropy = this.maxAnisotropy;
    this.textures.push(tex);
    return tex;
  }

  private trackMat<T extends THREE.Material>(mat: T): T {
    this.materials.push(mat);
    return mat;
  }

  private makeCanvasTexture(
    width: number,
    height: number,
    draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
    repeatX = 1,
    repeatY = 1
  ): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    draw(ctx, width, height);

    const tex = new THREE.CanvasTexture(canvas);
    if (repeatX !== 1 || repeatY !== 1) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
    }
    return this.trackTex(tex, true);
  }

  private initMaterials(): void {
    // 1. Polished cartoon supermarket ceramic floor tiles
    const floorTex = this.makeCanvasTexture(
      512,
      512,
      (ctx, w, h) => {
        ctx.fillStyle = '#f8f5ee';
        ctx.fillRect(0, 0, w, h);

        const tiles = 4;
        const step = w / tiles;
        for (let x = 0; x < tiles; x++) {
          for (let y = 0; y < tiles; y++) {
            const alt = (x + y) % 2 === 0;
            ctx.fillStyle = alt ? '#faf7f0' : '#f1ece1';
            ctx.fillRect(x * step + 3, y * step + 3, step - 6, step - 6);

            // Soft top-left highlight bevel inside each tile
            ctx.fillStyle = 'rgba(255,255,255,0.45)';
            ctx.fillRect(x * step + 5, y * step + 5, step - 10, 6);
          }
        }
        // Subtle warm grout lines
        ctx.strokeStyle = '#ddd5c5';
        ctx.lineWidth = 4;
        for (let i = 0; i <= tiles; i++) {
          ctx.beginPath();
          ctx.moveTo(i * step, 0);
          ctx.lineTo(i * step, h);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, i * step);
          ctx.lineTo(w, i * step);
          ctx.stroke();
        }
      },
      9,
      10
    );

    this.floorTile = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.28,
        metalness: 0.04,
      })
    );

    // 2. Storage room industrial concrete floor
    const storageFloorTex = this.makeCanvasTexture(
      512,
      512,
      (ctx, w, h) => {
        ctx.fillStyle = '#cdd3da';
        ctx.fillRect(0, 0, w, h);
        // Subtle concrete speckles
        for (let i = 0; i < 450; i++) {
          const rx = (Math.sin(i * 12.9898) * 43758.5453) % 1;
          const ry = (Math.sin(i * 78.233) * 43758.5453) % 1;
          const x = Math.abs(rx) * w;
          const y = Math.abs(ry) * h;
          ctx.fillStyle = i % 2 === 0 ? 'rgba(100,116,139,0.16)' : 'rgba(255,255,255,0.22)';
          ctx.fillRect(x, y, 4, 4);
        }
        ctx.strokeStyle = '#aeb6c2';
        ctx.lineWidth = 4;
        ctx.strokeRect(2, 2, w - 4, h - 4);
      },
      6,
      3
    );

    this.storageFloor = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: storageFloorTex,
        roughness: 0.82,
        metalness: 0.02,
      })
    );

    // 3. Exterior sidewalk & road & grass
    const sidewalkTex = this.makeCanvasTexture(
      256,
      256,
      (ctx, w, h) => {
        ctx.fillStyle = '#e5e0d5';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#cbc3b4';
        ctx.lineWidth = 4;
        ctx.strokeRect(2, 2, w - 4, h - 4);
        ctx.beginPath();
        ctx.moveTo(w / 2, 0);
        ctx.lineTo(w / 2, h);
        ctx.stroke();
      },
      12,
      4
    );
    this.sidewalkFloor = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: sidewalkTex,
        roughness: 0.88,
        metalness: 0,
      })
    );

    const roadTex = this.makeCanvasTexture(
      512,
      256,
      (ctx, w, h) => {
        ctx.fillStyle = '#475569';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(40, h * 0.47, 160, 14);
        ctx.fillRect(290, h * 0.47, 160, 14);
      },
      4,
      1
    );
    this.roadAsphalt = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: roadTex,
        roughness: 0.9,
        metalness: 0,
      })
    );

    this.grassLawn = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x6cc26d,
        roughness: 0.92,
        metalness: 0,
      })
    );

    // 4. Walls & Ceiling
    this.wallUpper = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfff7e6,
        roughness: 0.78,
        metalness: 0,
      })
    );

    this.wallLowerMint = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3eb8a0,
        roughness: 0.52,
        metalness: 0.04,
      })
    );

    this.wallAccentCoral = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xff784f,
        roughness: 0.42,
        metalness: 0.05,
      })
    );

    this.wallStorage = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe6ecf2,
        roughness: 0.84,
        metalness: 0,
      })
    );

    this.wallExterior = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffeed6,
        roughness: 0.75,
        metalness: 0,
      })
    );

    const ceilingTex = this.makeCanvasTexture(
      256,
      256,
      (ctx, w, h) => {
        ctx.fillStyle = '#f5f7fa';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#dde3eb';
        ctx.lineWidth = 4;
        ctx.strokeRect(2, 2, w - 4, h - 4);
      },
      10,
      12
    );
    this.ceilingTile = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: ceilingTex,
        roughness: 0.88,
        metalness: 0,
      })
    );

    this.ceilingBeam = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xdbe4ee,
        roughness: 0.55,
        metalness: 0.15,
      })
    );

    this.lightFixtureEmissive = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xfff8e7,
        emissiveIntensity: 1.45,
        roughness: 0.2,
      })
    );

    this.lightFixtureFrame = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x64748b,
        roughness: 0.35,
        metalness: 0.55,
      })
    );

    // 5. Glass & Metals (respecting software-GL transmission guard)
    this.glassStorefront = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xd9f4ff,
        roughness: 0.08,
        metalness: 0.05,
        transmission: this.isSoftwareGl ? 0 : 0.78,
        transparent: true,
        opacity: this.isSoftwareGl ? 0.28 : 0.92,
        ior: 1.48,
        thickness: 0.12,
        depthWrite: false,
      })
    );

    this.glassDoor = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xcbeeff,
        roughness: 0.06,
        metalness: 0.08,
        transmission: this.isSoftwareGl ? 0 : 0.74,
        transparent: true,
        opacity: this.isSoftwareGl ? 0.34 : 0.94,
        ior: 1.5,
        thickness: 0.14,
        depthWrite: false,
      })
    );

    this.aluminumFrame = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x334155,
        roughness: 0.32,
        metalness: 0.72,
      })
    );

    this.chromeMetal = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xdce4ed,
        roughness: 0.18,
        metalness: 0.88,
      })
    );

    this.darkSteel = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.4,
        metalness: 0.65,
      })
    );

    // 6. Shelving & Chillers
    this.shelfBodyWhite = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        roughness: 0.42,
        metalness: 0.08,
      })
    );

    this.shelfBackCream = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xeaeef5,
        roughness: 0.62,
        metalness: 0.05,
      })
    );

    this.shelfTrimCoral = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xff6b4a,
        roughness: 0.35,
        metalness: 0.06,
      })
    );

    this.shelfTrimTeal = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x14b8a6,
        roughness: 0.35,
        metalness: 0.06,
      })
    );

    this.shelfTrimAmber = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        roughness: 0.35,
        metalness: 0.06,
      })
    );

    this.chillerBody = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x0ea5e9,
        roughness: 0.32,
        metalness: 0.18,
      })
    );

    this.chillerInterior = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xeef9ff,
        emissive: 0xbfefff,
        emissiveIntensity: 0.25,
        roughness: 0.4,
      })
    );

    this.chillerGlass = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xe6f8ff,
        roughness: 0.06,
        metalness: 0.05,
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
      })
    );

    // 7. Checkout Counter
    this.checkoutBody = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x2563eb,
        roughness: 0.38,
        metalness: 0.08,
      })
    );

    this.checkoutAccent = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        roughness: 0.34,
        metalness: 0.1,
      })
    );

    const beltTex = this.makeCanvasTexture(
      128,
      256,
      (ctx, w, h) => {
        ctx.fillStyle = '#27303f';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#334155';
        for (let y = 0; y < h; y += 24) {
          ctx.fillRect(0, y, w, 6);
        }
      },
      1,
      2
    );
    this.conveyorBelt = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: beltTex,
        roughness: 0.72,
        metalness: 0.05,
      })
    );

    this.scannerGlass = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x111827,
        emissive: 0xef4444,
        emissiveIntensity: 0.9,
        roughness: 0.15,
        metalness: 0.3,
      })
    );

    // Dynamic POS Screen Texture
    this.posScreenCanvas = document.createElement('canvas');
    this.posScreenCanvas.width = 256;
    this.posScreenCanvas.height = 192;
    this.posScreenTexture = this.trackTex(new THREE.CanvasTexture(this.posScreenCanvas), true);
    this.drawPosScreen('READY · LANE 01', '$0.00', '#10b981');
    this.posScreenMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: this.posScreenTexture,
        emissiveMap: this.posScreenTexture,
        emissive: 0xffffff,
        emissiveIntensity: 0.65,
        roughness: 0.2,
      })
    );

    // 8. Storage Room Materials
    this.rackBlue = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1d4ed8,
        roughness: 0.45,
        metalness: 0.4,
      })
    );

    this.rackOrange = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf97316,
        roughness: 0.4,
        metalness: 0.25,
      })
    );

    this.woodPallet = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xc9975b,
        roughness: 0.85,
        metalness: 0,
      })
    );

    const boxTex = this.makeCanvasTexture(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#d4a36a';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#b48046';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      // Packing tape strip
      ctx.fillStyle = '#e7c697';
      ctx.fillRect(w * 0.42, 0, w * 0.16, h);
      // Shipping label
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(24, 28, 76, 54);
      ctx.fillStyle = '#334155';
      for (let i = 0; i < 6; i++) {
        ctx.fillRect(32 + i * 10, 42, i % 2 === 0 ? 5 : 3, 28);
      }
    });
    this.cardboardBox = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: boxTex,
        roughness: 0.82,
        metalness: 0,
      })
    );

    const hazardTex = this.makeCanvasTexture(
      256,
      64,
      (ctx, w, h) => {
        ctx.fillStyle = '#facc15';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#1e293b';
        for (let x = -64; x < w + 64; x += 48) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x + 24, 0);
          ctx.lineTo(x, h);
          ctx.lineTo(x - 24, h);
          ctx.closePath();
          ctx.fill();
        }
      },
      3,
      1
    );
    this.hazardFloor = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: hazardTex,
        roughness: 0.6,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );

    const matTex = this.makeCanvasTexture(512, 256, (ctx, w, h) => {
      ctx.fillStyle = '#1e3a5f';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 14;
      ctx.strokeRect(14, 14, w - 28, h - 28);
      ctx.fillStyle = '#fffdf7';
      ctx.font = 'bold 58px Fredoka, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('WELCOME', w / 2, h / 2);
    });
    this.welcomeMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: matTex,
        roughness: 0.94,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );

    const awningTex = this.makeCanvasTexture(
      256,
      256,
      (ctx, w, h) => {
        const stripes = 4;
        const sw = w / stripes;
        for (let i = 0; i < stripes; i++) {
          ctx.fillStyle = i % 2 === 0 ? '#ef4444' : '#fffdf7';
          ctx.fillRect(i * sw, 0, sw, h);
        }
      },
      6,
      1
    );
    this.awningMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: awningTex,
        roughness: 0.68,
      })
    );

    // 9. Shopping Baskets, Carts & Outdoor Trees
    this.basketTeal = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x0d9488,
        roughness: 0.35,
        metalness: 0.05,
      })
    );
    this.basketCoral = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf97316,
        roughness: 0.35,
        metalness: 0.05,
      })
    );
    this.cartHandleRed = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        roughness: 0.35,
        metalness: 0.08,
      })
    );
    this.wheelRubber = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.85,
        metalness: 0.05,
      })
    );

    this.treeBark = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x8b5a3c,
        roughness: 0.9,
      })
    );
    this.treeFoliageLight = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x4ade80,
        roughness: 0.78,
      })
    );
    this.treeFoliageDark = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x22c55e,
        roughness: 0.82,
      })
    );

    // 10. Dynamic Store Open/Closed Hanging Door Sign
    this.openSignCanvas = document.createElement('canvas');
    this.openSignCanvas.width = 256;
    this.openSignCanvas.height = 128;
    this.openSignTexture = this.trackTex(new THREE.CanvasTexture(this.openSignCanvas), true);
    this.updateOpenSign(false);
    this.openSignMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: this.openSignTexture,
        roughness: 0.32,
        metalness: 0.06,
      })
    );
  }

  public updateOpenSign(isOpen: boolean): void {
    const ctx = this.openSignCanvas.getContext('2d')!;
    const w = this.openSignCanvas.width;
    const h = this.openSignCanvas.height;

    ctx.fillStyle = isOpen ? '#10b981' : '#ef4444';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, w - 20, h - 20);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 54px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isOpen ? 'OPEN' : 'CLOSED', w / 2, h / 2 + 2);

    this.openSignTexture.needsUpdate = true;
  }

  public drawPosScreen(status: string, amount: string, accentHex: string): void {
    const ctx = this.posScreenCanvas.getContext('2d')!;
    const w = this.posScreenCanvas.width;
    const h = this.posScreenCanvas.height;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, w, 44);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px Plus Jakarta Sans, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(status, w / 2, 22);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 15px Plus Jakarta Sans, sans-serif';
    ctx.fillText('FRESH MART POS', w / 2, 82);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 42px JetBrains Mono, monospace';
    ctx.fillText(amount, w / 2, 136);

    this.posScreenTexture.needsUpdate = true;
  }

  /**
   * Generates a crisp cartoon signage material for aisles, storage, and storefront branding.
   */
  public createSignMaterial(
    title: string,
    subtitle: string,
    bgColor: string,
    textColor = '#ffffff',
    accentColor = '#fbbf24'
  ): THREE.MeshStandardMaterial {
    const tex = this.makeCanvasTexture(512, 160, (ctx, w, h) => {
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 10;
      ctx.strokeRect(8, 8, w - 16, h - 16);

      ctx.fillStyle = textColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (subtitle) {
        ctx.font = 'bold 54px Fredoka, sans-serif';
        ctx.fillText(title, w / 2, h * 0.4);
        ctx.fillStyle = accentColor;
        ctx.font = 'bold 26px Plus Jakarta Sans, sans-serif';
        ctx.fillText(subtitle, w / 2, h * 0.76);
      } else {
        ctx.font = 'bold 64px Fredoka, sans-serif';
        ctx.fillText(title, w / 2, h * 0.52);
      }
    });

    return this.trackMat(
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.38,
        metalness: 0.05,
      })
    );
  }

  public dispose(): void {
    for (const tex of this.textures) {
      tex.dispose();
    }
    for (const mat of this.materials) {
      mat.dispose();
    }
    this.textures = [];
    this.materials = [];
  }
}
