import { BufferAttribute, BufferGeometry } from 'three';

export type RGB = number[];
export interface UVRect {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function hexToRgb(hex: string): RGB {
  const n = parseInt(hex.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function shade(c: RGB, f: number): RGB {
  return [clamp01(c[0] * f), clamp01(c[1] * f), clamp01(c[2] * f)];
}

export function mixRgb(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/**
 * Accumulates merged, indexed triangle geometry (position / normal / uv / color)
 * so an entire chunk of buildings or street furniture becomes one draw call per
 * material instead of one per object. Fully deterministic, zero allocations per face.
 */
export class GeoBuilder {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  idx: number[] = [];

  get vertexCount(): number {
    return this.pos.length / 3;
  }
  get isEmpty(): boolean {
    return this.idx.length === 0;
  }

  private pushVertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, c: RGB): number {
    const i = this.pos.length / 3;
    this.pos.push(x, y, z);
    this.nor.push(nx, ny, nz);
    this.uv.push(u, v);
    this.col.push(c[0], c[1], c[2]);
    return i;
  }

  /** Quad a→b→c→d (counter-clockwise seen from the front) with explicit per-corner UVs. */
  quadUv(a: number[], b: number[], c: number[], d: number[], ua: number[], ub: number[], uc: number[], ud: number[], color: RGB): void {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = d[0] - a[0];
    const vy = d[1] - a[1];
    const vz = d[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l;
    ny /= l;
    nz /= l;
    const base = this.vertexCount;
    this.pushVertex(a[0], a[1], a[2], nx, ny, nz, ua[0], ua[1], color);
    this.pushVertex(b[0], b[1], b[2], nx, ny, nz, ub[0], ub[1], color);
    this.pushVertex(c[0], c[1], c[2], nx, ny, nz, uc[0], uc[1], color);
    this.pushVertex(d[0], d[1], d[2], nx, ny, nz, ud[0], ud[1], color);
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  /** Quad with a full tile/atlas rectangle mapped a→(u0,v0), b→(u1,v0), c→(u1,v1), d→(u0,v1). */
  quadRect(a: number[], b: number[], c: number[], d: number[], r: UVRect, color: RGB): void {
    this.quadUv(a, b, c, d, [r.u0, r.v0], [r.u1, r.v0], [r.u1, r.v1], [r.u0, r.v1], color);
  }

  /** Quad with tiling UVs derived from two edge lengths (metres / tileMetres). */
  quadTile(a: number[], b: number[], c: number[], d: number[], tileU: number, tileV: number, color: RGB, offU = 0, offV = 0): void {
    const lu = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / tileU;
    const lv = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]) / tileV;
    this.quadUv(a, b, c, d, [offU, offV], [offU + lu, offV], [offU + lu, offV + lv], [offU, offV + lv], color);
  }

  tri(a: number[], b: number[], c: number[], ua: number[], ub: number[], uc: number[], color: RGB): void {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l;
    ny /= l;
    nz /= l;
    const base = this.vertexCount;
    this.pushVertex(a[0], a[1], a[2], nx, ny, nz, ua[0], ua[1], color);
    this.pushVertex(b[0], b[1], b[2], nx, ny, nz, ub[0], ub[1], color);
    this.pushVertex(c[0], c[1], c[2], nx, ny, nz, uc[0], uc[1], color);
    this.idx.push(base, base + 1, base + 2);
  }

  /**
   * Oriented box. `cy` is the centre height. `rect` maps an atlas tile to every face;
   * `uvTile` tiles in metres (for tiling textures). `faces` limits which sides are emitted.
   */
  boxRot(
    cx: number,
    cy: number,
    cz: number,
    hx: number,
    hy: number,
    hz: number,
    rot: number,
    color: RGB,
    opts: { rect?: UVRect; uvTile?: number; faces?: string; shadeTop?: number } = {},
  ): void {
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    const P = (lx: number, ly: number, lz: number): number[] => [cx + lx * c + lz * s, cy + ly, cz - lx * s + lz * c];
    const faces = opts.faces ?? 'fbrltd';
    const r = opts.rect;
    const tile = opts.uvTile ?? 4;
    const emit = (key: string, a: number[], b: number[], c2: number[], d: number[], width: number, height: number, tint = 1) => {
      if (!faces.includes(key)) return;
      const col = tint === 1 ? color : shade(color, tint);
      if (r) {
        this.quadRect(a, b, c2, d, r, col);
      } else {
        const baseOff = ((cx * 13 + cz * 7 + cy * 3) % 1 + 1) % 1;
        this.quadTile(a, b, c2, d, tile, tile, col, baseOff, baseOff * 0.37);
      }
      void width;
      void height;
    };
    const top = opts.shadeTop ?? 1.06;
    emit('f', P(-hx, -hy, hz), P(hx, -hy, hz), P(hx, hy, hz), P(-hx, hy, hz), hx * 2, hy * 2);
    emit('b', P(hx, -hy, -hz), P(-hx, -hy, -hz), P(-hx, hy, -hz), P(hx, hy, -hz), hx * 2, hy * 2);
    emit('r', P(hx, -hy, -hz), P(hx, -hy, hz), P(hx, hy, hz), P(hx, hy, -hz), hz * 2, hy * 2, 0.96);
    emit('l', P(-hx, -hy, hz), P(-hx, -hy, -hz), P(-hx, hy, -hz), P(-hx, hy, hz), hz * 2, hy * 2, 0.96);
    emit('t', P(-hx, hy, hz), P(hx, hy, hz), P(hx, hy, -hz), P(-hx, hy, -hz), hx * 2, hz * 2, top);
    emit('d', P(-hx, -hy, -hz), P(hx, -hy, -hz), P(hx, -hy, hz), P(-hx, -hy, hz), hx * 2, hz * 2, 0.8);
  }

  /** Vertical prism / cylinder centred at (cx, cz) from y0 to y0+height. */
  cylinder(
    cx: number,
    y0: number,
    cz: number,
    rBottom: number,
    rTop: number,
    height: number,
    segments: number,
    color: RGB,
    opts: { rect?: UVRect; uvTile?: number; capTop?: boolean; capBottom?: boolean; topColor?: RGB; startAngle?: number } = {},
  ): void {
    const tile = opts.uvTile ?? 3;
    const r = opts.rect;
    const a0 = opts.startAngle ?? 0;
    for (let i = 0; i < segments; i++) {
      const t0 = a0 + (i / segments) * Math.PI * 2;
      const t1 = a0 + ((i + 1) / segments) * Math.PI * 2;
      const c0 = Math.cos(t0);
      const s0 = Math.sin(t0);
      const c1 = Math.cos(t1);
      const s1 = Math.sin(t1);
      const a = [cx + c0 * rBottom, y0, cz + s0 * rBottom];
      const b = [cx + c1 * rBottom, y0, cz + s1 * rBottom];
      const c = [cx + c1 * rTop, y0 + height, cz + s1 * rTop];
      const d = [cx + c0 * rTop, y0 + height, cz + s0 * rTop];
      // Outward-facing for CCW around +Y with x=cos, z=sin: a→b→c→d.
      const u0 = i / segments;
      const u1 = (i + 1) / segments;
      if (r) {
        this.quadUv(a, b, c, d, [r.u0 + (r.u1 - r.u0) * u0, r.v0], [r.u0 + (r.u1 - r.u0) * u1, r.v0], [r.u0 + (r.u1 - r.u0) * u1, r.v1], [r.u0 + (r.u1 - r.u0) * u0, r.v1], color);
      } else {
        const circum = ((rBottom + rTop) * 0.5 * Math.PI * 2) / segments;
        this.quadUv(
          a, b, c, d,
          [u0 * circum / tile, 0],
          [u1 * circum / tile, 0],
          [u1 * circum / tile, height / tile],
          [u0 * circum / tile, height / tile],
          color,
        );
      }
    }
    if (opts.capTop && rTop > 0.001) {
      const tc = opts.topColor ?? color;
      for (let i = 0; i < segments; i++) {
        const t0 = a0 + (i / segments) * Math.PI * 2;
        const t1 = a0 + ((i + 1) / segments) * Math.PI * 2;
        const center = [cx, y0 + height, cz];
        const p0 = [cx + Math.cos(t0) * rTop, y0 + height, cz + Math.sin(t0) * rTop];
        const p1 = [cx + Math.cos(t1) * rTop, y0 + height, cz + Math.sin(t1) * rTop];
        this.tri(center, p1, p0, [0.5, 0.5], [0.8, 0.8], [0.2, 0.8], tc);
      }
    }
    if (opts.capBottom && rBottom > 0.001) {
      const bc = shade(color, 0.8);
      for (let i = 0; i < segments; i++) {
        const t0 = a0 + (i / segments) * Math.PI * 2;
        const t1 = a0 + ((i + 1) / segments) * Math.PI * 2;
        const center = [cx, y0, cz];
        const p0 = [cx + Math.cos(t0) * rBottom, y0, cz + Math.sin(t0) * rBottom];
        const p1 = [cx + Math.cos(t1) * rBottom, y0, cz + Math.sin(t1) * rBottom];
        this.tri(center, p0, p1, [0.5, 0.5], [0.2, 0.2], [0.8, 0.2], bc);
      }
    }
  }

  append(other: GeoBuilder): void {
    const base = this.vertexCount;
    for (let i = 0; i < other.pos.length; i++) this.pos.push(other.pos[i]);
    for (let i = 0; i < other.nor.length; i++) this.nor.push(other.nor[i]);
    for (let i = 0; i < other.uv.length; i++) this.uv.push(other.uv[i]);
    for (let i = 0; i < other.col.length; i++) this.col.push(other.col[i]);
    for (let i = 0; i < other.idx.length; i++) this.idx.push(other.idx[i] + base);
  }

  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3));
    const IndexArray = this.vertexCount > 65535 ? Uint32Array : Uint16Array;
    g.setIndex(new BufferAttribute(new IndexArray(this.idx), 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

/** Deterministic hash helpers shared by procedural builders. */
export function hashInt(x: number, y = 0, z = 0): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return h >>> 0;
}

export class Rng {
  private s: number;
  constructor(seed: number) {
    this.s = seed >>> 0 || 1;
  }
  next(): number {
    let t = (this.s += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number): number {
    return a + (b - a) * this.next();
  }
  int(n: number): number {
    return Math.floor(this.next() * n);
  }
  pick<T>(arr: T[]): T {
    return arr[Math.min(arr.length - 1, Math.floor(this.next() * arr.length))];
  }
  chance(p: number): boolean {
    return this.next() < p;
  }
}
