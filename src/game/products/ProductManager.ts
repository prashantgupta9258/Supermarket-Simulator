import * as THREE from 'three';
import { PRODUCT_CATALOG, PRODUCT_CATEGORIES } from './ProductCatalog';
import type { ProductDefinition } from '../types';

export interface ProductVisualAsset {
  product: ProductDefinition;
  bodyGeometry: THREE.BufferGeometry;
  bodyMaterial: THREE.MeshStandardMaterial;
  accentGeometry: THREE.BufferGeometry;
  accentMaterial: THREE.MeshStandardMaterial;
}

/**
 * Generates and caches procedural 3D cartoon product geometries, PBR materials,
 * and labeled delivery box textures for all 12 catalog products.
 * All product geometries have their bottom anchored at local y = 0 so items sit flush on shelves.
 */
export class ProductManager {
  private assets = new Map<string, ProductVisualAsset>();
  private textures: THREE.Texture[] = [];
  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];
  private maxAnisotropy: number;

  constructor(maxAnisotropy: number) {
    this.maxAnisotropy = Math.min(maxAnisotropy, 8);
    this.buildAllProductAssets();
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.geometries.push(geo);
    return geo;
  }

  private trackMat<T extends THREE.Material>(mat: T): T {
    this.materials.push(mat);
    return mat;
  }

  private trackTex<T extends THREE.Texture>(tex: T): T {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAnisotropy;
    this.textures.push(tex);
    return tex;
  }

  private buildAllProductAssets(): void {
    for (const product of PRODUCT_CATALOG) {
      const asset = this.createProductAsset(product);
      this.assets.set(product.id, asset);
    }
  }

  public getAsset(productId: string): ProductVisualAsset | undefined {
    return this.assets.get(productId);
  }

  public getAllAssets(): ProductVisualAsset[] {
    return Array.from(this.assets.values());
  }

  private createLabelTexture(product: ProductDefinition): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;

    // Base vibrant cartoon fill
    ctx.fillStyle = product.primaryColor;
    ctx.fillRect(0, 0, 256, 256);

    // Decorative top & bottom bands
    ctx.fillStyle = product.secondaryColor;
    ctx.fillRect(0, 24, 256, 46);
    ctx.fillStyle = product.accentColor;
    ctx.fillRect(0, 198, 256, 26);

    // Crisp center graphic medallion
    ctx.fillStyle = '#fffdf7';
    ctx.beginPath();
    ctx.roundRect(22, 82, 212, 102, 18);
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#1e293b';
    ctx.stroke();

    // Product title
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 34px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const shortName = product.name.toUpperCase();
    ctx.fillText(shortName.length > 10 ? shortName.split(' ')[0] : shortName, 128, 120);

    // Sub-tag
    ctx.fillStyle = product.accentColor;
    ctx.font = 'bold 18px Plus Jakarta Sans, sans-serif';
    ctx.fillText(PRODUCT_CATEGORIES[product.category].label.toUpperCase(), 128, 156);

    const tex = new THREE.CanvasTexture(canvas);
    return this.trackTex(tex);
  }

  private createProductAsset(product: ProductDefinition): ProductVisualAsset {
    const [w, h, d] = product.dimensions;
    const labelTex = this.createLabelTexture(product);

    let bodyGeometry: THREE.BufferGeometry;
    let accentGeometry: THREE.BufferGeometry;
    let bodyRoughness = 0.44;
    let bodyMetalness = 0.04;
    let accentColorHex = product.accentColor;
    let accentRoughness = 0.35;
    let accentMetalness = 0.08;

    switch (product.shape) {
      case 'milk_carton':
      case 'juice_carton': {
        // Rectangular carton lower body + pitched gable roof ridge on top
        const bodyH = h * 0.78;
        bodyGeometry = new THREE.BoxGeometry(w, bodyH, d);
        bodyGeometry.translate(0, bodyH * 0.5, 0);

        const roofH = h * 0.22;
        accentGeometry = new THREE.ConeGeometry(Math.max(w, d) * 0.68, roofH, 4);
        accentGeometry.rotateY(Math.PI / 4);
        accentGeometry.translate(0, bodyH + roofH * 0.5, 0);
        bodyRoughness = 0.36;
        break;
      }

      case 'bread_loaf': {
        // Golden loaf base + rounded domed crust top
        const baseH = h * 0.56;
        bodyGeometry = new THREE.BoxGeometry(w, baseH, d);
        bodyGeometry.translate(0, baseH * 0.5, 0);

        accentGeometry = new THREE.CylinderGeometry(d * 0.5, d * 0.5, w * 0.96, 12);
        accentGeometry.rotateZ(Math.PI / 2);
        accentGeometry.scale(1, 0.72, 1);
        accentGeometry.translate(0, baseH, 0);
        accentColorHex = '#b45309';
        bodyRoughness = 0.78;
        accentRoughness = 0.72;
        break;
      }

      case 'egg_carton': {
        // Molded carton base + slightly narrower domed lid
        const baseH = h * 0.52;
        bodyGeometry = new THREE.BoxGeometry(w, baseH, d);
        bodyGeometry.translate(0, baseH * 0.5, 0);

        const lidH = h * 0.46;
        accentGeometry = new THREE.BoxGeometry(w * 0.94, lidH, d * 0.92);
        accentGeometry.translate(0, baseH + lidH * 0.5, 0);
        accentColorHex = product.secondaryColor;
        bodyRoughness = 0.85;
        break;
      }

      case 'water_bottle': {
        // Translucent-sheen cylindrical bottle + tapered shoulder/cap
        const bodyH = h * 0.72;
        bodyGeometry = new THREE.CylinderGeometry(w * 0.48, w * 0.5, bodyH, 12);
        bodyGeometry.translate(0, bodyH * 0.5, 0);

        const topH = h * 0.28;
        accentGeometry = new THREE.CylinderGeometry(w * 0.2, w * 0.44, topH, 12);
        accentGeometry.translate(0, bodyH + topH * 0.5, 0);
        bodyRoughness = 0.16;
        bodyMetalness = 0.08;
        accentColorHex = '#2563eb';
        break;
      }

      case 'cooking_oil': {
        // Golden rounded bottle + slim neck & green cap
        const bodyH = h * 0.74;
        bodyGeometry = new THREE.CylinderGeometry(w * 0.46, w * 0.52, bodyH, 12);
        bodyGeometry.translate(0, bodyH * 0.5, 0);

        const neckH = h * 0.26;
        accentGeometry = new THREE.CylinderGeometry(w * 0.18, w * 0.34, neckH, 10);
        accentGeometry.translate(0, bodyH + neckH * 0.5, 0);
        bodyRoughness = 0.18;
        bodyMetalness = 0.06;
        accentColorHex = '#15803d';
        break;
      }

      case 'canned_food': {
        // Cylindrical printed can + metallic upper rim lid
        const bodyH = h * 0.88;
        bodyGeometry = new THREE.CylinderGeometry(w * 0.5, w * 0.5, bodyH, 14);
        bodyGeometry.translate(0, bodyH * 0.5 + 0.005, 0);

        accentGeometry = new THREE.CylinderGeometry(w * 0.52, w * 0.52, h * 0.12, 14);
        accentGeometry.translate(0, h - h * 0.06, 0);
        accentColorHex = '#cbd5e1';
        accentRoughness = 0.22;
        accentMetalness = 0.82;
        break;
      }

      case 'chips_bag': {
        // Puffed tapered snack pouch + crimped foil top seal
        const bodyH = h * 0.86;
        bodyGeometry = new THREE.CylinderGeometry(w * 0.44, w * 0.5, bodyH, 10);
        bodyGeometry.scale(1.0, 1.0, d / w);
        bodyGeometry.translate(0, bodyH * 0.5, 0);

        const crimpH = h * 0.14;
        accentGeometry = new THREE.BoxGeometry(w * 0.94, crimpH, d * 0.28);
        accentGeometry.translate(0, bodyH + crimpH * 0.45, 0);
        accentColorHex = product.secondaryColor;
        bodyRoughness = 0.28;
        bodyMetalness = 0.18;
        break;
      }

      case 'rice_bag': {
        // Stout plump burlap/woven sack + stitched top cuff
        const bodyH = h * 0.84;
        bodyGeometry = new THREE.BoxGeometry(w, bodyH, d);
        bodyGeometry.translate(0, bodyH * 0.5, 0);

        const cuffH = h * 0.16;
        accentGeometry = new THREE.BoxGeometry(w * 0.86, cuffH, d * 0.55);
        accentGeometry.translate(0, bodyH + cuffH * 0.48, 0);
        accentColorHex = product.secondaryColor;
        bodyRoughness = 0.82;
        break;
      }

      case 'chocolate_bar': {
        // Sleek standing bar wrapper + bright foil top edge
        const bodyH = h * 0.88;
        bodyGeometry = new THREE.BoxGeometry(w, bodyH, d);
        bodyGeometry.translate(0, bodyH * 0.5, 0);

        const foilH = h * 0.12;
        accentGeometry = new THREE.BoxGeometry(w * 0.96, foilH, d * 0.82);
        accentGeometry.translate(0, bodyH + foilH * 0.45, 0);
        accentColorHex = '#fbbf24';
        accentMetalness = 0.55;
        accentRoughness = 0.25;
        break;
      }

      case 'biscuits_pack':
      case 'cereal_box':
      default: {
        // Crisp box body + bold top accent cap
        const bodyH = h * 0.9;
        bodyGeometry = new THREE.BoxGeometry(w, bodyH, d);
        bodyGeometry.translate(0, bodyH * 0.5, 0);

        const capH = h * 0.1;
        accentGeometry = new THREE.BoxGeometry(w * 0.98, capH, d * 0.98);
        accentGeometry.translate(0, bodyH + capH * 0.5, 0);
        accentColorHex = product.accentColor;
        break;
      }
    }

    this.trackGeo(bodyGeometry);
    this.trackGeo(accentGeometry);

    const bodyMaterial = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: labelTex,
        roughness: bodyRoughness,
        metalness: bodyMetalness,
      })
    );

    const accentMaterial = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(accentColorHex),
        roughness: accentRoughness,
        metalness: accentMetalness,
      })
    );

    return {
      product,
      bodyGeometry,
      bodyMaterial,
      accentGeometry,
      accentMaterial,
    };
  }

  /**
   * Draws a high-contrast category-colored warehouse delivery box label onto a 2D canvas.
   */
  public drawDeliveryBoxCanvas(
    canvas: HTMLCanvasElement,
    product: ProductDefinition,
    quantity: number,
    maxCapacity: number
  ): void {
    const ctx = canvas.getContext('2d')!;
    const w = canvas.width;
    const h = canvas.height;
    const catMeta = PRODUCT_CATEGORIES[product.category];

    // Warm cardboard base
    ctx.fillStyle = '#d4a36a';
    ctx.fillRect(0, 0, w, h);

    // Subtle cardboard border shading
    ctx.strokeStyle = '#9c6b36';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, w - 10, h - 10);

    // Category color header band
    ctx.fillStyle = catMeta.boxColor;
    ctx.fillRect(10, 10, w - 20, 62);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(catMeta.label.toUpperCase(), w / 2, 42);

    // Crisp white product label card
    ctx.fillStyle = '#fffdf7';
    ctx.fillRect(22, 86, w - 44, 146);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 5;
    ctx.strokeRect(22, 86, w - 44, 146);

    // Color identity swatch
    ctx.fillStyle = product.primaryColor;
    ctx.fillRect(36, 102, 26, 26);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 3;
    ctx.strokeRect(36, 102, 26, 26);

    // Product Name
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 30px Fredoka, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(product.name, 74, 118);

    // Quantity bar & large readout
    ctx.fillStyle = quantity > 0 ? '#059669' : '#dc2626';
    ctx.font = 'bold 42px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`QTY: ${quantity}/${maxCapacity}`, w / 2, 178);

    // Price hint
    ctx.fillStyle = '#475569';
    ctx.font = 'bold 18px Plus Jakarta Sans, sans-serif';
    ctx.fillText(`SELL $${product.sellingPrice.toFixed(2)}`, w / 2, 214);
  }

  public dispose(): void {
    for (const tex of this.textures) tex.dispose();
    for (const geo of this.geometries) geo.dispose();
    for (const mat of this.materials) mat.dispose();
    this.textures = [];
    this.geometries = [];
    this.materials = [];
    this.assets.clear();
  }
}
