/**
 * Procedural Canvas PBR texture library — zero downloaded images.
 *
 * Everything is generated once at startup (after fonts are ready) and cached:
 *  - Facade atlas (1024²): albedo + roughness + normal + emissive map, 4×4 tiles
 *  - Signboard atlas (1024×512): 16 hand-lettered Hindi/English shop signs
 *  - Laundry atlas (512²): 16 Indian garment patterns for hanging clothes
 *  - Bihar number-plate atlas (512×128): 16 randomised BR-XX-XX-XXXX plates
 *  - Tiling PBR ground sets: weathered asphalt, concrete pavers, dusty earth, lawn
 *  - Utility sprites: glow, leaf, mist; tricolour flag; station sign
 */
import {
  CanvasTexture,
  ClampToEdgeWrapping,
  LinearFilter,
  LinearMipmapLinearFilter,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from 'three';

export interface PBRTextureSet {
  map: Texture;
  roughnessMap: Texture;
  normalMap: Texture;
}

export interface FacadeAtlas extends PBRTextureSet {
  emissiveMap: Texture;
}

export interface ProceduralTextures {
  facade: FacadeAtlas;
  signs: Texture;
  laundry: Texture;
  plates: Texture;
  asphalt: PBRTextureSet;
  paver: PBRTextureSet;
  ground: PBRTextureSet;
  grass: PBRTextureSet;
  tricolour: Texture;
  gatewaySign: Texture;
  stationSign: Texture;
  glow: Texture;
  leaf: Texture;
  mist: Texture;
  hub: Texture;
}

export const ATLAS_COLS = 4;
export const ATLAS_ROWS = 4;
export const LAUNDRY_COLS = 4;
export const LAUNDRY_ROWS = 4;

/** Profile-based texture atlas sizes (width in pixels). Low/Mobile = 256, Balanced = 512, High = 1024. */
export const TEXTURE_SIZES = {
  low:  { facade: 256, ground: 128, asphalt: 128, paver: 128, signs: 128, laundry: 128, plates: 64 },
  balanced: { facade: 512, ground: 256, asphalt: 256, paver: 256, signs: 256, laundry: 128, plates: 64 },
  high:   { facade: 1024, ground: 512, asphalt: 512, paver: 512, signs: 512, laundry: 256, plates: 128 },
} as const;

/** Profile-based priority order: core textures needed for immediate play. */
export const TEXTURE_PRIORITY = [
  'facade', 'ground', 'asphalt', 'paver',
] as const;

/** All texture names in generation priority order. */
export const TEXTURE_NAMES = [
  'facade', 'ground', 'asphalt', 'paver',
  'signs', 'laundry', 'plates', 'tricolour',
  'gatewaySign', 'stationSign', 'glow', 'leaf', 'mist', 'hub',
] as const;

/** Facade atlas tile indices. */
export const TILE = {
  windowDark: 0,
  windowLit: 1,
  plaster: 2,
  brickPlaster: 3,
  concrete: 4,
  shutter: 5,
  shopOpen: 6,
  shopGlass: 7,
  roof: 8,
  tank: 9,
  ac: 10,
  railing: 11,
  wood: 12,
  brickRaw: 13,
  damp: 14,
  tin: 15,
} as const;

export const DEVA_FONT = '"Tiro Devanagari Hindi", "Noto Sans Devanagari", "Nirmala UI", serif';
export const SANS_FONT = '"Manrope Variable", "Manrope", "Segoe UI", system-ui, sans-serif';

/** UV rectangle for a tile inside an atlas (flipY aware: row 0 is the canvas top). */
export function tileUv(index: number, cols: number, rows: number, pad = 0.004): { u0: number; v0: number; u1: number; v1: number } {
  const c = index % cols;
  const r = Math.floor(index / cols) % rows;
  return {
    u0: (c + pad) / cols,
    u1: (c + 1 - pad) / cols,
    v0: 1 - (r + 1 - pad) / rows,
    v1: 1 - (r + pad) / rows,
  };
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  return [c, ctx];
}

function tex(canvas: HTMLCanvasElement, opts: { srgb?: boolean; repeat?: boolean; anisotropy?: number; flipY?: boolean } = {}): Texture {
  const t = new CanvasTexture(canvas);
  t.colorSpace = opts.srgb === false ? NoColorSpace : SRGBColorSpace;
  const wrap = opts.repeat ? RepeatWrapping : ClampToEdgeWrapping;
  t.wrapS = wrap;
  t.wrapT = wrap;
  if (opts.repeat) t.repeat.set(1, 1);
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = opts.anisotropy ?? 4;
  if (opts.flipY === false) t.flipY = false;
  t.needsUpdate = true;
  return t;
}

/** Sobel-style normal map derived from canvas luminance (procedural bump relief). */
function normalFromCanvas(src: HTMLCanvasElement, strength = 2.0, anisotropy = 4): Texture {
  const w = src.width;
  const h = src.height;
  const sctx = src.getContext('2d', { willReadFrequently: true })!;
  const sd = sctx.getImageData(0, 0, w, h).data;
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    lum[i] = (sd[i * 4] * 0.299 + sd[i * 4 + 1] * 0.587 + sd[i * 4 + 2] * 0.114) / 255;
  }
  const [out, octx] = makeCanvas(w, h);
  const od = octx.createImageData(w, h);
  const at = (x: number, y: number) => lum[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (at(x - 1, y - 1) + at(x - 1, y) * 2 + at(x - 1, y + 1) - at(x + 1, y - 1) - at(x + 1, y) * 2 - at(x + 1, y + 1)) * strength;
      const dy = (at(x - 1, y - 1) + at(x, y - 1) * 2 + at(x + 1, y - 1) - at(x - 1, y + 1) - at(x, y + 1) * 2 - at(x + 1, y + 1)) * strength;
      const nx = dx;
      const ny = dy;
      const nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
      const o = (y * w + x) * 4;
      od.data[o] = (nx * inv * 0.5 + 0.5) * 255;
      od.data[o + 1] = (ny * inv * 0.5 + 0.5) * 255;
      od.data[o + 2] = (nz * inv * 0.5 + 0.5) * 255;
      od.data[o + 3] = 255;
    }
  }
  octx.putImageData(od, 0, 0);
  return tex(out, { srgb: false, anisotropy });
}

function speckle(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, rng: () => number, count: number, colors: string[], minS = 1, maxS = 3, alpha = 0.5): void {
  for (let i = 0; i < count; i++) {
    ctx.globalAlpha = alpha * (0.35 + rng() * 0.65);
    ctx.fillStyle = colors[Math.floor(rng() * colors.length)];
    const s = minS + rng() * (maxS - minS);
    ctx.fillRect(x + rng() * w, y + rng() * h, s, s * (0.5 + rng()));
  }
  ctx.globalAlpha = 1;
}

function streaks(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, rng: () => number, count: number, color: string, alpha = 0.12): void {
  for (let i = 0; i < count; i++) {
    const sx = x + rng() * w;
    const sw = 1 + rng() * 6;
    const sh = h * (0.15 + rng() * 0.7);
    const g = ctx.createLinearGradient(0, y, 0, y + sh);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = alpha * (0.5 + rng());
    ctx.fillStyle = g;
    ctx.fillRect(sx, y, sw, sh);
  }
  ctx.globalAlpha = 1;
}

function brickPattern(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, rng: () => number, palette: string[], mortar: string, bw = 30, bh = 11): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = mortar;
  ctx.fillRect(x, y, w, h);
  let row = 0;
  for (let ry = y; ry < y + h; ry += bh) {
    const off = row % 2 === 0 ? 0 : -bw / 2;
    for (let rx = x + off; rx < x + w; rx += bw) {
      ctx.fillStyle = palette[Math.floor(rng() * palette.length)];
      ctx.fillRect(rx + 1, ry + 1, bw - 2, bh - 1.6);
      if (rng() < 0.25) {
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        ctx.fillRect(rx + 1, ry + bh - 4, bw - 2, 2);
      }
    }
    row++;
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Facade atlas
// ---------------------------------------------------------------------------
function buildFacadeAtlas(anisotropy: number): FacadeAtlas {
  const S = 1024;
  const T = 256;
  const [albedo, ctx] = makeCanvas(S, S);
  const [rough, rctx] = makeCanvas(S, S);
  const [emis, ectx] = makeCanvas(S, S);
  ctx.fillStyle = '#d9d2c4';
  ctx.fillRect(0, 0, S, S);
  rctx.fillStyle = '#d4d4d4';
  rctx.fillRect(0, 0, S, S);
  ectx.fillStyle = '#000';
  ectx.fillRect(0, 0, S, S);

  const plasterBase = (x: number, y: number, rng: () => number, tone = '#ded7c9') => {
    ctx.fillStyle = tone;
    ctx.fillRect(x, y, T, T);
    // mottled patches
    for (let i = 0; i < 26; i++) {
      ctx.globalAlpha = 0.05 + rng() * 0.07;
      ctx.fillStyle = rng() < 0.5 ? '#8d8272' : '#f6f0e2';
      const rw = 20 + rng() * 90;
      ctx.beginPath();
      ctx.ellipse(x + rng() * T, y + rng() * T, rw, rw * (0.3 + rng() * 0.5), rng() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    speckle(ctx, x, y, T, T, rng, 170, ['#7c7262', '#f4eee1', '#a29785', '#5f574a'], 1, 3, 0.3);
    streaks(ctx, x, y, T, T, rng, 9, 'rgba(72,62,48,0.5)', 0.16);
    // damp base grime
    const g = ctx.createLinearGradient(0, y + T * 0.72, 0, y + T);
    g.addColorStop(0, 'rgba(70,62,48,0)');
    g.addColorStop(1, 'rgba(70,62,48,0.36)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y + T * 0.72, T, T * 0.28);
  };

  const drawWindow = (x: number, y: number, rng: () => number, lit: boolean) => {
    const wx = x + 82;
    const wy = y + 46;
    const ww = 92;
    const wh = 128;
    // recessed frame
    ctx.fillStyle = '#b9b0a0';
    ctx.fillRect(wx - 9, wy - 9, ww + 18, wh + 18);
    ctx.fillStyle = '#6f675c';
    ctx.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);
    // glass
    if (lit) {
      const g = ctx.createLinearGradient(wx, wy, wx, wy + wh);
      g.addColorStop(0, '#ffdc9a');
      g.addColorStop(0.55, '#ffbe67');
      g.addColorStop(1, '#e08c3e');
      ctx.fillStyle = g;
      ctx.fillRect(wx, wy, ww, wh);
      // curtains
      ctx.fillStyle = 'rgba(140,70,30,0.34)';
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.quadraticCurveTo(wx + 26, wy + 50, wx + 8, wy + wh);
      ctx.lineTo(wx, wy + wh);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(wx + ww, wy);
      ctx.quadraticCurveTo(wx + ww - 24, wy + 46, wx + ww - 6, wy + wh);
      ctx.lineTo(wx + ww, wy + wh);
      ctx.fill();
    } else {
      const g = ctx.createLinearGradient(wx, wy, wx + ww, wy + wh);
      g.addColorStop(0, '#3c4c5a');
      g.addColorStop(0.5, '#1d2833');
      g.addColorStop(1, '#2a3742');
      ctx.fillStyle = g;
      ctx.fillRect(wx, wy, ww, wh);
      ctx.fillStyle = 'rgba(180,214,236,0.14)';
      ctx.beginPath();
      ctx.moveTo(wx + 6, wy);
      ctx.lineTo(wx + 44, wy);
      ctx.lineTo(wx + 8, wy + 74);
      ctx.lineTo(wx + 6, wy + 74);
      ctx.fill();
    }
    // mullions
    ctx.fillStyle = '#4a443c';
    ctx.fillRect(wx + ww / 2 - 2, wy, 4, wh);
    ctx.fillRect(wx, wy + wh * 0.42, ww, 4);
    // security grill
    ctx.strokeStyle = lit ? 'rgba(52,44,36,0.85)' : '#2f2c29';
    ctx.lineWidth = 2.4;
    for (let i = 1; i < 6; i++) {
      const gx = wx + (ww * i) / 6;
      ctx.beginPath();
      ctx.moveTo(gx, wy);
      ctx.lineTo(gx, wy + wh);
      ctx.stroke();
    }
    for (let j = 1; j < 4; j++) {
      const gy = wy + (wh * j) / 4;
      ctx.beginPath();
      ctx.moveTo(wx, gy);
      ctx.lineTo(wx + ww, gy);
      ctx.stroke();
    }
    // sill
    ctx.fillStyle = '#c7bdab';
    ctx.fillRect(wx - 14, wy + wh + 8, ww + 28, 10);
    ctx.fillStyle = 'rgba(40,32,24,0.35)';
    ctx.fillRect(wx - 14, wy + wh + 18, ww + 28, 5);
    // chajja / sunshade slab
    ctx.fillStyle = '#cfc6b5';
    ctx.fillRect(wx - 20, wy - 20, ww + 40, 9);
    ctx.fillStyle = 'rgba(40,32,24,0.3)';
    ctx.fillRect(wx - 20, wy - 11, ww + 40, 5);
    // roughness for glass
    rctx.fillStyle = '#3c3c3c';
    rctx.fillRect(wx, wy, ww, wh);
    if (lit) {
      const eg = ectx.createLinearGradient(wx, wy, wx, wy + wh);
      eg.addColorStop(0, 'rgba(255,210,140,1)');
      eg.addColorStop(1, 'rgba(255,150,70,0.85)');
      ectx.fillStyle = eg;
      ectx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
      // keep mullion + grill silhouettes dark in the emissive map
      ectx.fillStyle = '#000';
      ectx.fillRect(wx + ww / 2 - 2, wy, 4, wh);
      ectx.fillRect(wx, wy + wh * 0.42, ww, 4);
      for (let i = 1; i < 6; i++) ectx.fillRect(wx + (ww * i) / 6 - 1, wy, 2, wh);
    }
  };

  const rng = mulberry32(202601);
  const tiles = new Array<number>(16).fill(0);
  const fillTile = (idx: number, fn: (x: number, y: number) => void) => {
    const x = (idx % 4) * T;
    const y = Math.floor(idx / 4) * T;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, T, T);
    ctx.clip();
    rctx.save();
    rctx.beginPath();
    rctx.rect(x, y, T, T);
    rctx.clip();
    ectx.save();
    ectx.beginPath();
    ectx.rect(x, y, T, T);
    ectx.clip();
    fn(x, y);
    ctx.restore();
    rctx.restore();
    ectx.restore();
  };

  // 0 window dark
  fillTile(TILE.windowDark, (x, y) => {
    plasterBase(x, y, rng);
    drawWindow(x, y, rng, false);
    rctx.fillStyle = 'rgba(110,110,110,0.5)';
    rctx.fillRect(x, y, T, T);
  });
  // 1 window lit
  fillTile(TILE.windowLit, (x, y) => {
    plasterBase(x, y, rng, '#e2d9c8');
    drawWindow(x, y, rng, true);
    rctx.fillStyle = 'rgba(110,110,110,0.5)';
    rctx.fillRect(x, y, T, T);
  });
  // 2 plaster plain
  fillTile(TILE.plaster, (x, y) => {
    plasterBase(x, y, rng, '#ddd5c6');
    // peeling patch revealing brick
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x + 150, y + 200);
    ctx.lineTo(x + 214, y + 176);
    ctx.lineTo(x + 256, y + 212);
    ctx.lineTo(x + 256, y + 256);
    ctx.lineTo(x + 168, y + 256);
    ctx.closePath();
    ctx.clip();
    brickPattern(ctx, x, y, T, T, rng, ['#a25a3f', '#94503a', '#b06645', '#8a4934'], '#c7b8a2', 24, 9);
    ctx.restore();
    ctx.strokeStyle = 'rgba(70,58,44,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 150, y + 200);
    ctx.lineTo(x + 214, y + 176);
    ctx.lineTo(x + 256, y + 212);
    ctx.stroke();
    // hairline crack
    ctx.strokeStyle = 'rgba(60,52,42,0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x + 38, y + 24);
    ctx.lineTo(x + 52, y + 70);
    ctx.lineTo(x + 44, y + 104);
    ctx.lineTo(x + 62, y + 136);
    ctx.stroke();
    // junction box / conduit
    ctx.fillStyle = '#8a8378';
    ctx.fillRect(x + 22, y + 132, 16, 22);
    ctx.fillStyle = '#5f5a52';
    ctx.fillRect(x + 29, y + 154, 3, 60);
  });
  // 3 old brick + plaster patch
  fillTile(TILE.brickPlaster, (x, y) => {
    brickPattern(ctx, x, y, T, T, rng, ['#9c5a41', '#ab6649', '#8d4e38', '#b57252'], '#cbbda8', 34, 12);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 176, y);
    ctx.lineTo(x + 160, y + 54);
    ctx.lineTo(x + 192, y + 104);
    ctx.lineTo(x + 148, y + 158);
    ctx.lineTo(x + 70, y + 142);
    ctx.lineTo(x, y + 178);
    ctx.closePath();
    ctx.clip();
    plasterBase(x, y, rng, '#d8cdbb');
    ctx.restore();
    speckle(ctx, x, y, T, T, rng, 90, ['#3b2a20', '#e0c8a8'], 1, 3, 0.3);
    rctx.fillStyle = 'rgba(190,190,190,0.35)';
    rctx.fillRect(x, y, T, T);
  });
  // 4 concrete
  fillTile(TILE.concrete, (x, y) => {
    ctx.fillStyle = '#a9a59c';
    ctx.fillRect(x, y, T, T);
    for (let i = 0; i < 30; i++) {
      ctx.globalAlpha = 0.06 + rng() * 0.08;
      ctx.fillStyle = rng() < 0.5 ? '#6c675e' : '#cbc6bb';
      ctx.fillRect(x + rng() * T, y + rng() * T, 20 + rng() * 80, 12 + rng() * 60);
    }
    ctx.globalAlpha = 1;
    speckle(ctx, x, y, T, T, rng, 260, ['#807b72', '#c4bfb4', '#5d584f'], 1, 3, 0.45);
    streaks(ctx, x, y, T, T, rng, 14, 'rgba(50,46,40,0.55)', 0.24);
    ctx.strokeStyle = 'rgba(60,56,50,0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 2, y + 2, T - 4, T - 4);
    ctx.beginPath();
    ctx.moveTo(x + 4, y + 84);
    ctx.lineTo(x + T - 4, y + 84);
    ctx.moveTo(x + 4, y + 170);
    ctx.lineTo(x + T - 4, y + 170);
    ctx.stroke();
  });
  // 5 closed rolling shutter
  fillTile(TILE.shutter, (x, y) => {
    ctx.fillStyle = '#8c9094';
    ctx.fillRect(x, y, T, T);
    // shutter slats
    const top = y + 30;
    const slatH = 11;
    for (let sy = top; sy < y + T - 14; sy += slatH) {
      const g = ctx.createLinearGradient(0, sy, 0, sy + slatH);
      g.addColorStop(0, '#b7bcc0');
      g.addColorStop(0.45, '#8e9499');
      g.addColorStop(0.55, '#5e6469');
      g.addColorStop(1, '#7f858a');
      ctx.fillStyle = g;
      ctx.fillRect(x + 12, sy, T - 24, slatH - 1.2);
    }
    // rust + grime
    for (let i = 0; i < 16; i++) {
      ctx.globalAlpha = 0.14 + rng() * 0.2;
      ctx.fillStyle = rng() < 0.6 ? '#8a4a2a' : '#4a3a2c';
      const rx = x + 12 + rng() * (T - 40);
      const ry = y + T - 20 - rng() * 100;
      ctx.fillRect(rx, ry, 8 + rng() * 30, 10 + rng() * 70);
    }
    ctx.globalAlpha = 1;
    // rails / frame
    ctx.fillStyle = '#4a4f54';
    ctx.fillRect(x, y, 14, T);
    ctx.fillRect(x + T - 14, y, 14, T);
    ctx.fillStyle = '#654c3a';
    ctx.fillRect(x, y, T, 34);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(x, y + 30, T, 5);
    // lock + hasp
    ctx.fillStyle = '#b99a4e';
    ctx.fillRect(x + T / 2 - 11, y + T - 46, 22, 18);
    ctx.fillStyle = '#5a4a26';
    ctx.beginPath();
    ctx.arc(x + T / 2, y + T - 48, 7, Math.PI, 0);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#5a4a26';
    ctx.stroke();
    rctx.fillStyle = '#8f8f8f';
    rctx.fillRect(x, y, T, T);
  });
  // 6 open shop interior
  fillTile(TILE.shopOpen, (x, y) => {
    const g = ctx.createLinearGradient(0, y, 0, y + T);
    g.addColorStop(0, '#3a2a1d');
    g.addColorStop(0.55, '#2a1d14');
    g.addColorStop(1, '#47301e');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, T, T);
    // warm ceiling lamp glow
    const lg = ctx.createRadialGradient(x + T / 2, y + 44, 4, x + T / 2, y + 70, 120);
    lg.addColorStop(0, 'rgba(255,206,124,0.95)');
    lg.addColorStop(0.4, 'rgba(255,170,80,0.35)');
    lg.addColorStop(1, 'rgba(255,150,60,0)');
    ctx.fillStyle = lg;
    ctx.fillRect(x, y, T, T);
    // shelves with goods
    const goods = ['#d94b3a', '#e7b43c', '#3f8a5b', '#e8e0cf', '#3c6ea5', '#d97a2e', '#b64a8a', '#f0d060'];
    for (let s = 0; s < 4; s++) {
      const sy = y + 80 + s * 40;
      ctx.fillStyle = '#1a120c';
      ctx.fillRect(x + 16, sy, T - 32, 5);
      let gx = x + 20;
      while (gx < x + T - 30) {
        const gw = 8 + rng() * 14;
        const gh = 12 + rng() * 20;
        ctx.fillStyle = goods[Math.floor(rng() * goods.length)];
        ctx.fillRect(gx, sy - gh, gw, gh);
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.fillRect(gx, sy - gh, gw, 3);
        gx += gw + 3 + rng() * 4;
      }
    }
    // hanging packets
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = goods[Math.floor(rng() * goods.length)];
      ctx.globalAlpha = 0.9;
      ctx.fillRect(x + 18 + i * 18, y + 22 + (i % 3) * 8, 12, 20);
    }
    ctx.globalAlpha = 1;
    // counter
    ctx.fillStyle = '#5f4128';
    ctx.fillRect(x, y + T - 58, T, 58);
    ctx.fillStyle = '#7b5636';
    ctx.fillRect(x, y + T - 58, T, 12);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(x, y + T - 10, T, 10);
    // jars on the counter
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = ['#e2c187', '#bf7d4d', '#d8d2a0', '#c25b3f', '#f0e5cf'][i];
      ctx.beginPath();
      ctx.roundRect(x + 26 + i * 44, y + T - 86, 24, 30, 5);
      ctx.fill();
    }
    // emissive
    const eg = ectx.createLinearGradient(0, y, 0, y + T);
    eg.addColorStop(0, 'rgba(255,200,120,0.85)');
    eg.addColorStop(0.55, 'rgba(255,150,70,0.38)');
    eg.addColorStop(1, 'rgba(120,70,30,0.18)');
    ectx.fillStyle = eg;
    ectx.fillRect(x, y, T, T - 50);
    for (let i = 0; i < 12; i++) {
      ectx.fillStyle = goods[Math.floor(rng() * goods.length)];
      ectx.globalAlpha = 0.55;
      ectx.fillRect(x + 24 + i * 17, y + 92 + (i % 3) * 40, 10, 16);
    }
    ectx.globalAlpha = 1;
  });
  // 7 shop glass door (painted frame with glass)
  fillTile(TILE.shopGlass, (x, y) => {
    ctx.fillStyle = '#2f6a6a';
    ctx.fillRect(x, y, T, T);
    // door panels
    const panels = [
      [18, 56, 100, 184],
      [136, 56, 102, 184],
    ];
    for (const [px, py, pw, ph] of panels) {
      const g = ctx.createLinearGradient(0, y + py, 0, y + py + ph);
      g.addColorStop(0, '#8fb5c2');
      g.addColorStop(0.45, '#4a6a77');
      g.addColorStop(0.5, '#33474f');
      g.addColorStop(1, '#243035');
      ctx.fillStyle = g;
      ctx.fillRect(x + px, y + py, pw, ph);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.beginPath();
      ctx.moveTo(x + px + 8, y + py + ph);
      ctx.lineTo(x + px + pw * 0.55, y + py);
      ctx.lineTo(x + px + pw * 0.78, y + py);
      ctx.lineTo(x + px + 26, y + py + ph);
      ctx.fill();
      ctx.strokeStyle = '#1d4141';
      ctx.lineWidth = 6;
      ctx.strokeRect(x + px, y + py, pw, ph);
      // warm interior glow at bottom
      const ig = ctx.createLinearGradient(0, y + py + ph - 70, 0, y + py + ph);
      ig.addColorStop(0, 'rgba(255,190,110,0)');
      ig.addColorStop(1, 'rgba(255,178,96,0.55)');
      ctx.fillStyle = ig;
      ctx.fillRect(x + px + 4, y + py + ph - 70, pw - 8, 66);
      ectx.fillStyle = 'rgba(255,170,90,0.32)';
      ectx.fillRect(x + px + 6, y + py + ph - 56, pw - 12, 52);
    }
    // sign fascia stripe
    ctx.fillStyle = '#f0d489';
    ctx.fillRect(x + 14, y + 12, T - 28, 30);
    ctx.fillStyle = '#7a3b25';
    for (let i = 0; i < 9; i++) ctx.fillRect(x + 28 + i * 24, y + 22, 12, 10);
    ctx.fillStyle = '#1b3a3a';
    ctx.fillRect(x, y + T - 16, T, 16);
    rctx.fillStyle = '#565656';
    rctx.fillRect(x, y, T, T);
  });
  // 8 roof slab
  fillTile(TILE.roof, (x, y) => {
    ctx.fillStyle = '#77736c';
    ctx.fillRect(x, y, T, T);
    for (let i = 0; i < 22; i++) {
      ctx.globalAlpha = 0.08 + rng() * 0.12;
      ctx.fillStyle = rng() < 0.5 ? '#4a4741' : '#9b978d';
      ctx.beginPath();
      ctx.ellipse(x + rng() * T, y + rng() * T, 20 + rng() * 60, 14 + rng() * 40, rng() * 3, 0, 6.3);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    speckle(ctx, x, y, T, T, rng, 240, ['#4d4a44', '#a39e93', '#63605a'], 1, 3, 0.5);
    ctx.strokeStyle = 'rgba(40,38,34,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y + 128);
    ctx.lineTo(x + T, y + 128);
    ctx.moveTo(x + 128, y);
    ctx.lineTo(x + 128, y + 128);
    ctx.stroke();
    // mossy damp corners
    ctx.fillStyle = 'rgba(72,92,54,0.28)';
    ctx.beginPath();
    ctx.ellipse(x + 20, y + 22, 44, 26, 0.4, 0, 6.3);
    ctx.fill();
    rctx.fillStyle = '#ededed';
    rctx.fillRect(x, y, T, T);
  });
  // 9 water tank (ribbed plastic, tinted by vertex colour)
  fillTile(TILE.tank, (x, y) => {
    ctx.fillStyle = '#e5e8ea';
    ctx.fillRect(x, y, T, T);
    for (let i = 0; i < 9; i++) {
      const ry = y + 8 + i * 28;
      const g = ctx.createLinearGradient(0, ry, 0, ry + 28);
      g.addColorStop(0, 'rgba(255,255,255,0.55)');
      g.addColorStop(0.45, 'rgba(160,170,178,0.55)');
      g.addColorStop(0.58, 'rgba(60,70,80,0.45)');
      g.addColorStop(1, 'rgba(235,240,244,0.4)');
      ctx.fillStyle = g;
      ctx.fillRect(x, ry, T, 26);
    }
    ctx.fillStyle = '#c9d0d6';
    ctx.fillRect(x + 50, y, 44, 22);
    ctx.fillStyle = '#9aa5ae';
    ctx.fillRect(x + 56, y + 4, 32, 10);
    ctx.fillStyle = 'rgba(40,46,52,0.35)';
    ctx.fillRect(x, y + T - 12, T, 12);
    rctx.fillStyle = '#7c7c7c';
    rctx.fillRect(x, y, T, T);
  });
  // 10 AC outdoor unit
  fillTile(TILE.ac, (x, y) => {
    ctx.fillStyle = '#cfd3d2';
    ctx.fillRect(x, y, T, T);
    ctx.fillStyle = '#e2e5e3';
    ctx.fillRect(x + 28, y + 58, T - 56, 140);
    ctx.strokeStyle = '#8e9694';
    ctx.lineWidth = 4;
    ctx.strokeRect(x + 28, y + 58, T - 56, 140);
    // fan grille
    ctx.fillStyle = '#6e7775';
    ctx.beginPath();
    ctx.arc(x + 104, y + 128, 46, 0, 6.3);
    ctx.fill();
    ctx.strokeStyle = '#b8c0be';
    ctx.lineWidth = 3;
    for (let r = 10; r <= 46; r += 9) {
      ctx.beginPath();
      ctx.arc(x + 104, y + 128, r, 0, 6.3);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(x + 58, y + 128);
    ctx.lineTo(x + 150, y + 128);
    ctx.moveTo(x + 104, y + 82);
    ctx.lineTo(x + 104, y + 174);
    ctx.stroke();
    // louvers
    ctx.fillStyle = '#9ba3a1';
    for (let i = 0; i < 7; i++) ctx.fillRect(x + 170, y + 78 + i * 15, 44, 6);
    rctx.fillStyle = '#888';
    rctx.fillRect(x, y, T, T);
  });
  // 11 balcony jali / railing
  fillTile(TILE.railing, (x, y) => {
    ctx.fillStyle = '#d6cdbd';
    ctx.fillRect(x, y, T, T);
    ctx.fillStyle = '#3a352e';
    ctx.fillRect(x, y, T, 22);
    ctx.fillRect(x, y + T - 26, T, 26);
    // jali pattern: lattice of diamonds inside panels
    ctx.strokeStyle = '#5d554a';
    ctx.lineWidth = 5;
    for (let px = 0; px < 4; px++) {
      const x0 = x + px * 64;
      ctx.strokeRect(x0 + 6, y + 30, 52, T - 64);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0 + 10, y + 34, 44, T - 72);
      ctx.clip();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#6b6256';
      for (let k = -8; k < 12; k++) {
        ctx.beginPath();
        ctx.moveTo(x0 + k * 28, y + 20);
        ctx.lineTo(x0 + k * 28 + 200, y + 220);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x0 + k * 28 + 200, y + 20);
        ctx.lineTo(x0 + k * 28, y + 220);
        ctx.stroke();
      }
      ctx.restore();
    }
    speckle(ctx, x, y, T, T, rng, 90, ['#8d8475', '#f1e9da'], 1, 3, 0.3);
    streaks(ctx, x, y, T, T, rng, 8, 'rgba(60,50,40,0.4)', 0.18);
  });
  // 12 wood door
  fillTile(TILE.wood, (x, y) => {
    ctx.fillStyle = '#7a4f2e';
    ctx.fillRect(x, y, T, T);
    for (let i = 0; i < 6; i++) {
      const px = x + 16 + i * 38;
      ctx.fillStyle = i % 2 ? '#84562f' : '#6e4628';
      ctx.fillRect(px, y + 20, 32, T - 40);
      ctx.strokeStyle = 'rgba(40,22,10,0.55)';
      ctx.lineWidth = 2;
      ctx.strokeRect(px, y + 20, 32, T - 40);
      for (let k = 0; k < 5; k++) {
        ctx.strokeStyle = 'rgba(40,24,12,0.22)';
        ctx.beginPath();
        const gx = px + 6 + rng() * 20;
        ctx.moveTo(gx, y + 26);
        ctx.bezierCurveTo(gx + 6, y + 90, gx - 5, y + 160, gx + 3, y + T - 26);
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#3d2a1a';
    ctx.fillRect(x, y, 16, T);
    ctx.fillRect(x + T - 16, y, 16, T);
    rctx.fillStyle = '#b0b0b0';
    rctx.fillRect(x, y, T, T);
  });
  // 13 raw brick
  fillTile(TILE.brickRaw, (x, y) => {
    brickPattern(ctx, x, y, T, T, rng, ['#9f583e', '#ae684a', '#8d4c36', '#b87355', '#a35e44'], '#cdbfa9', 32, 11);
    speckle(ctx, x, y, T, T, rng, 160, ['#4f2e21', '#ddc6ac', '#6e4a3a'], 1, 3, 0.35);
    streaks(ctx, x, y, T, T, rng, 8, 'rgba(40,26,18,0.5)', 0.18);
  });
  // 14 damp plinth band
  fillTile(TILE.damp, (x, y) => {
    ctx.fillStyle = '#8a8a80';
    ctx.fillRect(x, y, T, T);
    for (let i = 0; i < 26; i++) {
      ctx.globalAlpha = 0.1 + rng() * 0.16;
      ctx.fillStyle = rng() < 0.5 ? '#4d5a44' : '#55524a';
      ctx.beginPath();
      ctx.ellipse(x + rng() * T, y + rng() * T, 18 + rng() * 60, 12 + rng() * 30, 0, 0, 6.3);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    speckle(ctx, x, y, T, T, rng, 200, ['#4a463e', '#adab9f', '#3d3d34'], 1, 3, 0.4);
    const g = ctx.createLinearGradient(0, y, 0, y + T);
    g.addColorStop(0, 'rgba(30,28,22,0.35)');
    g.addColorStop(1, 'rgba(30,28,22,0.1)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, T, T);
  });
  // 15 corrugated tin (stall roofs, shanties)
  fillTile(TILE.tin, (x, y) => {
    ctx.fillStyle = '#8a9aa2';
    ctx.fillRect(x, y, T, T);
    for (let px = 0; px < T; px += 16) {
      const g = ctx.createLinearGradient(x + px, 0, x + px + 16, 0);
      g.addColorStop(0, '#6d7c84');
      g.addColorStop(0.35, '#a9b8be');
      g.addColorStop(0.6, '#7f8f97');
      g.addColorStop(1, '#5d6b73');
      ctx.fillStyle = g;
      ctx.fillRect(x + px, y, 16, T);
    }
    for (let i = 0; i < 14; i++) {
      ctx.globalAlpha = 0.15 + rng() * 0.25;
      ctx.fillStyle = '#8c4a2b';
      ctx.beginPath();
      ctx.ellipse(x + rng() * T, y + rng() * T, 6 + rng() * 26, 8 + rng() * 34, 0.3, 0, 6.3);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    speckle(ctx, x, y, T, T, rng, 80, ['#3c464c', '#d4dde0'], 1, 2, 0.3);
    rctx.fillStyle = '#6a6a6a';
    rctx.fillRect(x, y, T, T);
  });

  void tiles;
  ctx.globalAlpha = 1;

  return {
    map: tex(albedo, { anisotropy }),
    roughnessMap: tex(rough, { srgb: false, anisotropy }),
    normalMap: normalFromCanvas(albedo, 2.4, anisotropy),
    emissiveMap: tex(emis, { anisotropy }),
  };
}

// ---------------------------------------------------------------------------
// Sign atlas — 16 Hindi/English shop signs
// ---------------------------------------------------------------------------
interface SignDef {
  hi: string;
  en: string;
  bg: [string, string];
  fg: string;
  accent: string;
  border?: string;
}

export const SIGN_DEFS: SignDef[] = [
  { hi: 'शर्मा जनरल स्टोर', en: 'SHARMA GENERAL STORE', bg: ['#1f6a4c', '#154b36'], fg: '#ffe9a8', accent: '#ffd45e' },
  { hi: 'चाय', en: 'CHAI · SNACKS', bg: ['#b8332a', '#8c211c'], fg: '#fff3dc', accent: '#ffcf6b' },
  { hi: 'लिट्टी चोखा', en: 'LITTI CHOKHA', bg: ['#f0b93a', '#e09a1f'], fg: '#5a2a12', accent: '#b83a1e' },
  { hi: 'सत्तू भंडार', en: 'SATTU BHANDAR', bg: ['#d96a1e', '#b04f10'], fg: '#fff6e0', accent: '#ffe08a' },
  { hi: 'मेडिकल हॉल', en: 'MEDICAL HALL · 24×7', bg: ['#f4f1e8', '#e2ddcf'], fg: '#1c6b48', accent: '#d13a2f', border: '#1c6b48' },
  { hi: 'बुक डिपो', en: 'BOOK DEPOT · PATNA', bg: ['#1e4f8a', '#143763'], fg: '#ffffff', accent: '#ffd35c' },
  { hi: 'मोबाइल रिचार्ज', en: 'MOBILE & RECHARGE', bg: ['#f2c230', '#e2a814'], fg: '#132e57', accent: '#132e57' },
  { hi: 'हलवाई की दुकान', en: 'HALWAI SWEETS', bg: ['#7a2a2e', '#591a1e'], fg: '#ffe7bd', accent: '#f2c14e' },
  { hi: 'साइकिल रिपेयर', en: 'CYCLE REPAIR', bg: ['#214d3a', '#163527'], fg: '#f5e27a', accent: '#f5e27a' },
  { hi: 'सलून', en: 'MODERN SALON', bg: ['#2c3e73', '#1c2a52'], fg: '#ffffff', accent: '#ff8a6b' },
  { hi: 'किराना स्टोर्स', en: 'KIRANA STORES', bg: ['#176b6f', '#0f4c50'], fg: '#fff1cf', accent: '#ffd166' },
  { hi: 'ट्यूशन क्लासेस', en: 'COACHING CLASSES', bg: ['#1d2f52', '#121f3a'], fg: '#ffd75e', accent: '#ffd75e' },
  { hi: 'जन औषधि', en: 'JAN AUSHADHI', bg: ['#f6f2e9', '#e9e2d2'], fg: '#d0611b', accent: '#1c7a4a', border: '#d0611b' },
  { hi: 'ऑटो स्पेयर', en: 'AUTO PARTS & SERVICE', bg: ['#a8281f', '#7f1b15'], fg: '#ffffff', accent: '#ffcf4a' },
  { hi: 'मिष्ठान भंडार', en: 'SWEET HOUSE', bg: ['#f3e3be', '#e7cf9c'], fg: '#8c271f', accent: '#1c6b48', border: '#8c271f' },
  { hi: 'स्टेशनरी', en: 'STATIONERY & PHOTOCOPY', bg: ['#4a2e6e', '#33204e'], fg: '#fff2d8', accent: '#ffc85a' },
];

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, weight: string, family: string, startPx: number, minPx: number): number {
  let px = startPx;
  while (px > minPx) {
    ctx.font = `${weight} ${px}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    px -= 1;
  }
  return px;
}

function drawSignTile(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, def: SignDef, seed: number): void {
  const rng = mulberry32(seed);
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, def.bg[0]);
  g.addColorStop(1, def.bg[1]);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  // subtle board streaks
  for (let i = 0; i < 8; i++) {
    ctx.globalAlpha = 0.07;
    ctx.fillStyle = rng() < 0.5 ? '#ffffff' : '#000000';
    ctx.fillRect(x + rng() * w, y + rng() * h, 20 + rng() * 60, 2 + rng() * 5);
  }
  ctx.globalAlpha = 1;
  // borders
  ctx.strokeStyle = def.border ?? def.accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(x + 6, y + 6, w - 12, h - 12);
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x + 12, y + 12, w - 24, h - 24);
  ctx.globalAlpha = 1;
  // side lamps
  ctx.fillStyle = def.accent;
  ctx.beginPath();
  ctx.arc(x + 22, y + 24, 4, 0, 6.3);
  ctx.arc(x + w - 22, y + 24, 4, 0, 6.3);
  ctx.arc(x + 22, y + h - 24, 4, 0, 6.3);
  ctx.arc(x + w - 22, y + h - 24, 4, 0, 6.3);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Main sign: either pure Hindi ("चाय") large, or Hindi + English subtitle.
  const hasSub = def.en.length > 0;
  const hiMax = w - 52;
  const hiPx = fitText(ctx, def.hi, hiMax, '700', DEVA_FONT, hasSub ? 58 : 92, 24);
  ctx.font = `700 ${hiPx}px ${DEVA_FONT}`;
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillText(def.hi, x + w / 2 + 1.5, y + (hasSub ? 56 : h / 2 + 2) + 2);
  ctx.fillStyle = def.fg;
  ctx.fillText(def.hi, x + w / 2, y + (hasSub ? 56 : h / 2 + 2));
  if (hasSub) {
    ctx.fillStyle = def.accent;
    const lw = 46;
    ctx.fillRect(x + w / 2 - lw - 116, y + 92, 0, 0);
    const enPx = fitText(ctx, def.en, w - 64, '800', SANS_FONT, 18, 11);
    ctx.font = `800 ${enPx}px ${SANS_FONT}`;
    ctx.fillText(def.en, x + w / 2, y + 96);
    ctx.strokeStyle = def.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 34, y + 96);
    ctx.lineTo(x + w / 2 - Math.min(104, ctx.measureText(def.en).width / 2 + 10), y + 96);
    ctx.moveTo(x + w / 2 + Math.min(104, ctx.measureText(def.en).width / 2 + 10), y + 96);
    ctx.lineTo(x + w - 34, y + 96);
    ctx.stroke();
  }
}

function buildSignAtlas(anisotropy: number): Texture {
  const W = 1024;
  const H = 512;
  const tw = W / 4;
  const th = H / 4;
  const [c, ctx] = makeCanvas(W, H);
  SIGN_DEFS.forEach((def, i) => {
    drawSignTile(ctx, (i % 4) * tw, Math.floor(i / 4) * th, tw, th, def, 100 + i * 17);
  });
  return tex(c, { anisotropy });
}

// ---------------------------------------------------------------------------
// Laundry atlas — 16 garment tiles
// ---------------------------------------------------------------------------
const LAUNDRY_TILES: Array<{ base: string; pattern: (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, rng: () => number) => void }> = [
  { base: '#f3ede0', pattern: (c, x, y, w, h) => { c.fillStyle = '#c9bfae'; c.fillRect(x + w * 0.4, y, w * 0.2, h * 0.16); } },
  { base: '#d4a23a', pattern: (c, x, y, w, h) => { c.strokeStyle = 'rgba(150,40,30,0.55)'; c.lineWidth = 4; for (let i = 0; i < 14; i++) { c.beginPath(); c.moveTo(x + i * 12, y); c.lineTo(x + i * 12 + 20, y + h); c.stroke(); c.beginPath(); c.moveTo(x + i * 12 + 20, y); c.lineTo(x + i * 12, y + h); c.stroke(); } } },
  { base: '#f0c93f', pattern: (c, x, y, w, h, r) => { for (let i = 0; i < 30; i++) { c.fillStyle = ['#ffffff', '#e2632f', '#3c7a56'][i % 3]; c.beginPath(); c.arc(x + r() * w, y + r() * h, 4 + r() * 4, 0, 6.3); c.fill(); } } },
  { base: '#4a6b96', pattern: (c, x, y, w, h) => { c.fillStyle = 'rgba(255,255,255,0.2)'; c.fillRect(x, y, w, 8); c.strokeStyle = 'rgba(230,190,90,0.75)'; c.lineWidth = 4; c.setLineDash([8, 5]); c.beginPath(); c.moveTo(x + 8, y); c.lineTo(x + 8, y + h); c.moveTo(x + w - 8, y); c.lineTo(x + w - 8, y + h); c.stroke(); c.setLineDash([]); } },
  { base: '#2f7d5b', pattern: (c, x, y, w, h) => { c.fillStyle = '#e8b73a'; c.fillRect(x, y + h - 24, w, 14); c.fillStyle = '#c53d2e'; c.fillRect(x, y + h - 10, w, 10); for (let i = 0; i < 8; i++) { c.fillStyle = '#f2d372'; c.beginPath(); c.arc(x + 14 + i * 28, y + 18, 5, 0, 6.3); c.fill(); } } },
  { base: '#e08a9a', pattern: (c, x, y, w, h, r) => { for (let i = 0; i < 26; i++) { c.fillStyle = 'rgba(255,245,230,0.8)'; c.beginPath(); c.arc(x + r() * w, y + r() * h, 2 + r() * 3, 0, 6.3); c.fill(); } } },
  { base: '#e9e2d2', pattern: (c, x, y, w, h) => { c.fillStyle = '#c8402f'; c.fillRect(x, y + 16, w, 22); c.fillRect(x, y + 96, w, 22); c.fillStyle = '#2f5a8a'; c.fillRect(x, y + 56, w, 10); } },
  { base: '#273b5e', pattern: (c, x, y, w, h) => { c.fillStyle = 'rgba(255,255,255,0.14)'; c.fillRect(x + w * 0.46, y, w * 0.08, h); c.fillStyle = '#e7c56b'; c.fillRect(x + 6, y + 24, w - 12, 5); } },
  { base: '#d9a13c', pattern: (c, x, y, w, h) => { c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(x + w * 0.44, y, w * 0.12, h); c.strokeStyle = 'rgba(110,60,20,0.4)'; c.lineWidth = 3; c.strokeRect(x + 10, y + 10, w - 20, h - 20); } },
  { base: '#f2efe6', pattern: (c, x, y, w, h) => { c.fillStyle = '#3e6fa3'; c.fillRect(x, y, w, 22); c.fillStyle = '#d2c7b2'; for (let i = 0; i < 4; i++) c.fillRect(x, y + 44 + i * 36, w, 5); } },
  { base: '#7a2c3a', pattern: (c, x, y, w, h) => { c.fillStyle = '#e8be5e'; for (let i = 0; i < 7; i++) c.fillRect(x + 8 + i * 24, y + 14, 4, h - 28); } },
  { base: '#8fb6d9', pattern: (c, x, y, w, h) => { c.strokeStyle = 'rgba(255,255,255,0.45)'; c.lineWidth = 2; for (let i = 0; i < 12; i++) { c.beginPath(); c.moveTo(x, y + i * 16); c.lineTo(x + w, y + i * 16); c.moveTo(x + i * 16, y); c.lineTo(x + i * 16, y + h); c.stroke(); } } },
  { base: '#e0702b', pattern: (c, x, y, w, h, r) => { for (let i = 0; i < 60; i++) { c.fillStyle = 'rgba(255,248,235,0.85)'; c.beginPath(); c.arc(x + r() * w, y + r() * h, 2.5, 0, 6.3); c.fill(); } } },
  { base: '#8b8f96', pattern: (c, x, y, w, h) => { c.fillStyle = '#e8e8e8'; c.fillRect(x, y + 20, w, 10); c.fillRect(x, y + h - 30, w, 10); } },
  { base: '#34477a', pattern: (c, x, y, w, h) => { for (let i = 0; i < 16; i++) { for (let j = 0; j < 16; j++) { if ((i + j) % 4 === 0) { c.fillStyle = 'rgba(240,232,214,0.85)'; c.beginPath(); c.arc(x + 8 + i * 16, y + 8 + j * 16, 3, 0, 6.3); c.fill(); } } } } },
  { base: '#e7c84a', pattern: (c, x, y, w, h) => { c.fillStyle = '#b8862e'; c.fillRect(x, y, 10, h); c.fillRect(x + w - 10, y, 10, h); c.fillRect(x, y + h - 14, w, 6); c.fillRect(x, y + h - 30, w, 4); } },
];

function buildLaundryAtlas(anisotropy: number): Texture {
  const S = 512;
  const T = 128;
  const [c, ctx] = makeCanvas(S, S);
  const rng = mulberry32(777);
  LAUNDRY_TILES.forEach((tile, i) => {
    const x = (i % 4) * T;
    const y = Math.floor(i / 4) * T;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, T, T);
    ctx.clip();
    ctx.fillStyle = tile.base;
    ctx.fillRect(x, y, T, T);
    tile.pattern(ctx, x, y, T, T, rng);
    // cloth weave + crumple shading
    const g = ctx.createLinearGradient(x, y, x + T, y + T);
    g.addColorStop(0, 'rgba(255,255,255,0.16)');
    g.addColorStop(0.45, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.24)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, T, T);
    for (let k = 0; k < 4; k++) {
      ctx.fillStyle = `rgba(0,0,0,${0.05 + rng() * 0.05})`;
      ctx.fillRect(x + rng() * T, y + 14, 3, T - 26);
    }
    ctx.restore();
  });
  return tex(c, { anisotropy });
}

// ---------------------------------------------------------------------------
// Bihar number plates — 16 variants
// ---------------------------------------------------------------------------
const PLATE_LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ';
function plateCode(district: number, letters: number, number: number): string {
  const l = Math.abs(letters) % 676;
  const a = PLATE_LETTERS[l % PLATE_LETTERS.length];
  const b = PLATE_LETTERS[Math.floor(l / PLATE_LETTERS.length) % PLATE_LETTERS.length];
  return `BR-${String(district).padStart(2, '0')}-${a}${b}-${String(Math.abs(number) % 10000).padStart(4, '0')}`;
}

export const PLATE_VARIANTS: string[] = Array.from({ length: 16 }, (_, i) => plateCode(1 + (i % 4), i * 37 + 11, i * 613 + 247));

function buildPlateAtlas(anisotropy: number): Texture {
  const W = 512;
  const H = 128;
  const tw = 128;
  const th = 32;
  const [c, ctx] = makeCanvas(W, H);
  ctx.fillStyle = '#e9e8e2';
  ctx.fillRect(0, 0, W, H);
  PLATE_VARIANTS.forEach((text, i) => {
    const x = (i % 4) * tw;
    const y = Math.floor(i / 4) * th;
    ctx.fillStyle = '#f4f3ec';
    ctx.fillRect(x, y, tw, th);
    ctx.strokeStyle = '#15171a';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(x + 2.5, y + 2.5, tw - 5, th - 5);
    ctx.fillStyle = '#111317';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 14px ${SANS_FONT}`;
    ctx.fillText(text, x + tw / 2, y + th / 2 + 1);
    ctx.fillStyle = '#1d4f9c';
    ctx.fillRect(x + 6, y + 5, 3, th - 10);
    ctx.fillStyle = '#d13a2f';
    ctx.fillRect(x + tw - 9, y + 5, 3, th - 10);
  });
  return tex(c, { anisotropy });
}

// ---------------------------------------------------------------------------
// Tiling ground / surface PBR sets
// ---------------------------------------------------------------------------
function finishSet(albedo: HTMLCanvasElement, rough: HTMLCanvasElement, strength: number, anisotropy: number): PBRTextureSet {
  return {
    map: tex(albedo, { repeat: true, anisotropy }),
    roughnessMap: tex(rough, { srgb: false, repeat: true, anisotropy }),
    normalMap: normalFromCanvas(albedo, strength, anisotropy),
  };
}

function buildAsphalt(anisotropy: number): PBRTextureSet {
  const S = 512;
  const [a, ctx] = makeCanvas(S, S);
  const [r, rctx] = makeCanvas(S, S);
  const rng = mulberry32(411);
  ctx.fillStyle = '#3f3e3c';
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 40; i++) {
    ctx.globalAlpha = 0.08 + rng() * 0.1;
    ctx.fillStyle = rng() < 0.5 ? '#2b2a29' : '#57544f';
    ctx.beginPath();
    ctx.ellipse(rng() * S, rng() * S, 30 + rng() * 90, 20 + rng() * 60, rng() * 3, 0, 6.3);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  speckle(ctx, 0, 0, S, S, rng, 5200, ['#6a6762', '#8a8780', '#2a2928', '#55524d', '#9c9790'], 1, 2.6, 0.55);
  // cracks & tar seams (wrap-safe: keep inside)
  ctx.strokeStyle = 'rgba(20,19,18,0.6)';
  ctx.lineWidth = 1.6;
  for (let k = 0; k < 3; k++) {
    let cx = rng() * S;
    let cy = rng() * S;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 14; s++) {
      cx += (rng() - 0.5) * 42;
      cy += 12 + rng() * 22;
      ctx.lineTo(Math.max(4, Math.min(S - 4, cx)), cy % S);
    }
    ctx.stroke();
  }
  rctx.fillStyle = '#d0d0d0';
  rctx.fillRect(0, 0, S, S);
  speckle(rctx, 0, 0, S, S, rng, 900, ['#a8a8a8', '#efefef', '#8c8c8c'], 2, 6, 0.5);
  return finishSet(a, r, 1.6, anisotropy);
}

function buildPaver(anisotropy: number): PBRTextureSet {
  const S = 512;
  const [a, ctx] = makeCanvas(S, S);
  const [r, rctx] = makeCanvas(S, S);
  const rng = mulberry32(523);
  ctx.fillStyle = '#6f6a60';
  ctx.fillRect(0, 0, S, S);
  const bw = 64;
  const bh = 32;
  const tones = ['#a8a196', '#9d968b', '#b2aa9e', '#948d82', '#a39a8e', '#9a8d80', '#a79e90'];
  for (let row = 0; row < S / bh; row++) {
    const off = row % 2 ? -bw / 2 : 0;
    for (let col = -1; col <= S / bw; col++) {
      const x = col * bw + off;
      const y = row * bh;
      ctx.fillStyle = tones[Math.floor(rng() * tones.length)];
      ctx.fillRect(x + 2, y + 2, bw - 4, bh - 4);
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fillRect(x + 2, y + 2, bw - 4, 3);
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.fillRect(x + 2, y + bh - 6, bw - 4, 4);
    }
  }
  speckle(ctx, 0, 0, S, S, rng, 2400, ['#7c766c', '#c2bbaf', '#57534c'], 1, 2.4, 0.35);
  streaks(ctx, 0, 0, S, S, rng, 14, 'rgba(50,46,40,0.45)', 0.12);
  rctx.fillStyle = '#d6d6d6';
  rctx.fillRect(0, 0, S, S);
  speckle(rctx, 0, 0, S, S, rng, 700, ['#b4b4b4', '#f4f4f4'], 2, 8, 0.45);
  return finishSet(a, r, 2.6, anisotropy);
}

function buildGround(anisotropy: number): PBRTextureSet {
  const S = 512;
  const [a, ctx] = makeCanvas(S, S);
  const [r, rctx] = makeCanvas(S, S);
  const rng = mulberry32(631);
  ctx.fillStyle = '#8d7f6b';
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 46; i++) {
    ctx.globalAlpha = 0.08 + rng() * 0.12;
    ctx.fillStyle = ['#6d6457', '#a39580', '#7d7a5c', '#6c5d4c', '#9b8a6e'][Math.floor(rng() * 5)];
    ctx.beginPath();
    ctx.ellipse(rng() * S, rng() * S, 24 + rng() * 80, 18 + rng() * 50, rng() * 3, 0, 6.3);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  speckle(ctx, 0, 0, S, S, rng, 4400, ['#5d5346', '#b2a48d', '#746a5b', '#8f9167', '#c8baa2'], 1, 3, 0.45);
  // dry grass flecks
  for (let i = 0; i < 260; i++) {
    ctx.strokeStyle = `rgba(${90 + rng() * 40},${100 + rng() * 36},${50 + rng() * 30},0.55)`;
    ctx.lineWidth = 1.4;
    const gx = rng() * S;
    const gy = rng() * S;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx + (rng() - 0.5) * 12, gy - 5 - rng() * 8);
    ctx.stroke();
  }
  rctx.fillStyle = '#ebebeb';
  rctx.fillRect(0, 0, S, S);
  speckle(rctx, 0, 0, S, S, rng, 600, ['#c4c4c4', '#ffffff'], 2, 6, 0.4);
  return finishSet(a, r, 2.2, anisotropy);
}

function buildGrass(anisotropy: number): PBRTextureSet {
  const S = 512;
  const [a, ctx] = makeCanvas(S, S);
  const [r, rctx] = makeCanvas(S, S);
  const rng = mulberry32(739);
  ctx.fillStyle = '#6c7b4a';
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 36; i++) {
    ctx.globalAlpha = 0.1 + rng() * 0.14;
    ctx.fillStyle = ['#586b3a', '#7f8a52', '#8e8a54', '#4c6136', '#9a9156'][Math.floor(rng() * 5)];
    ctx.beginPath();
    ctx.ellipse(rng() * S, rng() * S, 26 + rng() * 70, 18 + rng() * 50, rng() * 3, 0, 6.3);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 5200; i++) {
    const gx = rng() * S;
    const gy = rng() * S;
    const len = 3 + rng() * 7;
    const shade = Math.floor(rng() * 3);
    ctx.strokeStyle = shade === 0 ? 'rgba(120,142,78,0.75)' : shade === 1 ? 'rgba(72,94,48,0.7)' : 'rgba(158,152,86,0.6)';
    ctx.lineWidth = 1.2 + rng();
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx + (rng() - 0.5) * 5, gy - len);
    ctx.stroke();
  }
  rctx.fillStyle = '#e4e4e4';
  rctx.fillRect(0, 0, S, S);
  speckle(rctx, 0, 0, S, S, rng, 500, ['#bcbcbc', '#ffffff'], 2, 6, 0.4);
  return finishSet(a, r, 2.0, anisotropy);
}

// ---------------------------------------------------------------------------
// Utility sprites & bespoke signs
// ---------------------------------------------------------------------------
function buildGlowSprite(): Texture {
  const [c, ctx] = makeCanvas(64, 64);
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.65)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.16)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return tex(c, { anisotropy: 1 });
}

function buildLeafSprite(): Texture {
  const [c, ctx] = makeCanvas(64, 64);
  ctx.clearRect(0, 0, 64, 64);
  ctx.translate(32, 32);
  ctx.rotate(-0.5);
  const g = ctx.createLinearGradient(-22, 0, 22, 0);
  g.addColorStop(0, '#6f8a3e');
  g.addColorStop(0.5, '#9aad4c');
  g.addColorStop(1, '#c2a240');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-24, 0);
  ctx.quadraticCurveTo(-6, -16, 24, 0);
  ctx.quadraticCurveTo(-6, 16, -24, 0);
  ctx.fill();
  ctx.strokeStyle = 'rgba(70,80,30,0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-22, 0);
  ctx.lineTo(22, 0);
  ctx.stroke();
  return tex(c, { anisotropy: 1 });
}

function buildMistSprite(): Texture {
  const [c, ctx] = makeCanvas(128, 128);
  const rng = mulberry32(88);
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.26)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 12; i++) {
    const x = 24 + rng() * 80;
    const y = 30 + rng() * 68;
    const rg = ctx.createRadialGradient(x, y, 2, x, y, 18 + rng() * 18);
    rg.addColorStop(0, 'rgba(255,255,255,0.18)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, 128, 128);
  }
  return tex(c, { anisotropy: 1 });
}

function buildTricolour(): Texture {
  const [c, ctx] = makeCanvas(384, 256);
  ctx.fillStyle = '#ff9933';
  ctx.fillRect(0, 0, 384, 86);
  ctx.fillStyle = '#f5f1e6';
  ctx.fillRect(0, 86, 384, 86);
  ctx.fillStyle = '#138808';
  ctx.fillRect(0, 172, 384, 84);
  // Ashoka Chakra
  ctx.save();
  ctx.translate(192, 129);
  ctx.strokeStyle = '#0a1a5c';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, 32, 0, 6.3);
  ctx.stroke();
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 5, Math.sin(a) * 5);
    ctx.lineTo(Math.cos(a) * 31, Math.sin(a) * 31);
    ctx.stroke();
  }
  ctx.fillStyle = '#0a1a5c';
  ctx.beginPath();
  ctx.arc(0, 0, 6, 0, 6.3);
  ctx.fill();
  ctx.restore();
  // weave shading
  const g = ctx.createLinearGradient(0, 0, 384, 256);
  g.addColorStop(0, 'rgba(255,255,255,0.16)');
  g.addColorStop(0.5, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 384, 256);
  return tex(c, { anisotropy: 4 });
}

function buildBespokeSign(lines: string[], sub: string, bg: string, fg: string, accent: string, w = 1024, h = 256): Texture {
  const [c, ctx] = makeCanvas(w, h);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, w - 28, h - 28);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const px = fitText(ctx, lines[0], w - 120, '700', DEVA_FONT, 128, 40);
  ctx.font = `700 ${px}px ${DEVA_FONT}`;
  ctx.fillStyle = fg;
  ctx.fillText(lines[0], w / 2, h * 0.42);
  ctx.font = `800 ${Math.round(h * 0.13)}px ${SANS_FONT}`;
  ctx.fillStyle = accent;
  ctx.fillText(sub, w / 2, h * 0.8);
  return tex(c, { anisotropy: 4 });
}

export function getProceduralTextures(anisotropy = 4, profile: 'low' | 'balanced' | 'high' = 'balanced'): ProceduralTextures {
  // Use profile-capped sizes; no module-level cache to avoid retain-old-textures issue.
  const sizes = TEXTURE_SIZES[profile];
  return {
    facade: buildFacadeAtlas(sizes.facade, anisotropy),
    signs: buildSignAtlas(sizes.signs, anisotropy),
    laundry: buildLaundryAtlas(sizes.laundry, anisotropy),
    plates: buildPlateAtlas(sizes.plates, anisotropy),
    asphalt: buildAsphalt(sizes.asphalt, anisotropy),
    paver: buildPaver(sizes.paver, anisotropy),
    ground: buildGround(sizes.ground, anisotropy),
    grass: buildGrass(sizes.grass, anisotropy),
    tricolour: buildTricolour(),
    gatewaySign: buildBespokeSign(['जेपी गंगा पथ'], 'JP GANGA PATH · MARINE DRIVE · PATNA', '#1d4a5c', '#ffe9b8', '#f0b84a'),
    stationSign: buildBespokeSign(['पटना जंक्शन'], 'PATNA JUNCTION · PNBE', '#7a2a24', '#fff0d2', '#f2c14e'),
    glow: buildGlowSprite(),
    leaf: buildLeafSprite(),
    mist: buildMistSprite(),
    hub: buildBespokeSign(['खेलो इंडिया'], 'KHELO INDIA · PATNA', '#b5502e', '#fff3df', '#f4c45a', 512, 160),
  };
}

/** Wait for the display/Devanagari fonts so canvas lettering renders crisply. */
export async function ensureDisplayFonts(): Promise<void> {
  try {
    const anyDoc = document as Document & { fonts?: FontFaceSet };
    if (!anyDoc.fonts) return;
    await Promise.race([
      Promise.all([
        anyDoc.fonts.load('700 48px "Tiro Devanagari Hindi"', 'खेलो इंडिया चाय'),
        anyDoc.fonts.load('400 48px "Tiro Devanagari Hindi"', 'पटना जंक्शन'),
        anyDoc.fonts.load('800 24px "Manrope Variable"', 'KHELO INDIA BR-01'),
        anyDoc.fonts.load('600 24px "Fraunces Variable"', 'Patna'),
      ]),
      new Promise((resolve) => setTimeout(resolve, 2500)),
    ]);
  } catch {
    /* fall back to system fonts */
  }
}
