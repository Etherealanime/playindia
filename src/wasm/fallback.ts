/**
 * Pure-TypeScript fallback for the Rust/WASM simulation core.
 *
 * Mirrors the public contract of `crates/sim-core` (traffic, pedestrians, spatial
 * queries, OBB collision, chunk LOD, compact save codec and noise) so the game
 * still runs if WebAssembly is unavailable or blocked by the host.
 */
import type { SimSimulation } from './simCore';

const VEH_STRIDE = 10;
const PED_STRIDE = 8;

const KIND_CAR = 0;
const KIND_BIKE = 1;
const KIND_AUTO = 2;
const KIND_ERICK = 3;
const KIND_BUS = 4;

const LANE_BUS = 1 << 4;
const LANE_ALL = 0b1111;

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const wrap = (v: number, len: number) => {
  const r = v % len;
  return r < 0 ? r + len : r;
};
const wrapDelta = (a: number, b: number, len: number) => wrap(b - a, len);

class Rng {
  private s: number;
  constructor(seed: number) {
    this.s = (seed >>> 0) || 0x9e3779b9;
  }
  next(): number {
    let x = this.s;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.s = x >>> 0;
    return this.s;
  }
  f32(): number {
    return (this.next() >>> 8) / 16777216;
  }
  range(lo: number, hi: number): number {
    return lo + (hi - lo) * this.f32();
  }
  usize(n: number): number {
    return n === 0 ? 0 : this.next() % n;
  }
}

class Path {
  pts: Array<[number, number]>;
  cum: number[];
  len: number;
  speed: number;
  flags: number;
  closed: boolean;
  constructor(points: ArrayLike<number>, speed: number, flags: number, closed: boolean) {
    const pts: Array<[number, number]> = [];
    for (let i = 0; i + 1 < points.length; i += 2) {
      const x = points[i];
      const z = points[i + 1];
      const last = pts[pts.length - 1];
      if (last && Math.abs(last[0] - x) < 0.0001 && Math.abs(last[1] - z) < 0.0001) continue;
      pts.push([x, z]);
    }
    if (closed && pts.length > 2) {
      const a = pts[0];
      const b = pts[pts.length - 1];
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.05) pts.pop();
    }
    this.pts = pts;
    this.cum = [0];
    for (let i = 1; i < pts.length; i++) {
      this.cum.push(this.cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    }
    let len = this.cum[this.cum.length - 1] ?? 0;
    if (closed) {
      const a = pts[0];
      const b = pts[pts.length - 1];
      len += Math.hypot(a[0] - b[0], a[1] - b[1]);
    }
    this.len = len;
    this.speed = Math.max(0.1, speed);
    this.flags = flags;
    this.closed = closed;
  }
  sample(s: number): [number, number, number, number, number] {
    const n = this.pts.length;
    const ss = wrap(s, this.len);
    let seg = n - 1;
    if (ss <= this.cum[n - 1]) {
      let lo = 0;
      let hi = n - 1;
      while (lo + 1 < hi) {
        const mid = (lo + hi) >> 1;
        if (this.cum[mid] <= ss) lo = mid;
        else hi = mid;
      }
      seg = lo;
    }
    const a = this.pts[seg];
    const b = seg + 1 < n ? this.pts[seg + 1] : this.pts[0];
    const segLen = Math.max(0.0001, Math.hypot(b[0] - a[0], b[1] - a[1]));
    const t = clamp((ss - this.cum[seg]) / segLen, 0, 1);
    const tx = (b[0] - a[0]) / segLen;
    const tz = (b[1] - a[1]) / segLen;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, tx, tz, Math.atan2(tx, tz)];
  }
}

interface Vehicle {
  lane: number;
  s: number;
  speed: number;
  baseSpeed: number;
  kind: number;
  color: number;
  district: number;
  letters: number;
  number: number;
  halfLen: number;
  brake: number;
  x: number;
  z: number;
  yaw: number;
}

interface Ped {
  path: number;
  s: number;
  dir: number;
  speed: number;
  kind: number;
  variant: number;
  phase: number;
  lateral: number;
  wander: number;
  x: number;
  z: number;
  yaw: number;
  idleYaw: number;
  moving: boolean;
}

interface Collider {
  x: number;
  z: number;
  hx: number;
  hz: number;
  cos: number;
  sin: number;
  boundR: number;
}

const DISTRICTS = [1, 1, 1, 1, 1, 1, 1, 1, 6, 7, 9, 10, 28, 33, 34, 37, 38, 45, 49, 50, 55, 56];

export class FallbackSimulation implements SimSimulation {
  private rng = new Rng(1);
  private time = 0;
  private lanes: Path[] = [];
  private pedPaths: Path[] = [];
  private idleSpots: Array<{ x: number; z: number; yaw: number; variant: number }> = [];
  private vehicles: Vehicle[] = [];
  private peds: Ped[] = [];
  private colliders: Collider[] = [];
  private chunks: Array<{ x: number; z: number; half: number }> = [];
  private bounds = { minX: -4500, minZ: -3500, maxX: 4500, maxZ: 3500, set: false };
  private cell = 48;
  private gridMinX = -5000;
  private gridMinZ = -4000;
  private gridCols = 0;
  private gridRows = 0;
  private gridCells: number[][] = [];

  constructor(seed: number) {
    this.rng = new Rng(seed);
  }

  clearWorld(): void {
    this.lanes = [];
    this.pedPaths = [];
    this.idleSpots = [];
    this.vehicles = [];
    this.peds = [];
    this.colliders = [];
    this.chunks = [];
    this.gridCells = [];
    this.time = 0;
    this.bounds.set = false;
  }

  setBounds(minX: number, minZ: number, maxX: number, maxZ: number): void {
    this.bounds = { minX, minZ, maxX, maxZ, set: true };
  }

  addLane(points: Float32Array | number[], speed: number, flags: number, closed: boolean): number {
    const p = new Path(points, speed, flags | LANE_ALL, closed);
    if (p.pts.length < 2 || p.len < 1) return 0xffffffff;
    this.lanes.push(p);
    return this.lanes.length - 1;
  }

  addPedPath(points: Float32Array | number[], flags: number, closed: boolean): number {
    const p = new Path(points, 1.3, flags & 7, closed);
    if (p.pts.length < 2 || p.len < 1) return 0xffffffff;
    this.pedPaths.push(p);
    return this.pedPaths.length - 1;
  }

  addIdleSpot(x: number, z: number, yaw: number, variant: number): void {
    this.idleSpots.push({ x, z, yaw, variant });
  }

  addCollider(x: number, z: number, hx: number, hz: number, rot: number): void {
    this.colliders.push({ x, z, hx, hz, cos: Math.cos(rot), sin: Math.sin(rot), boundR: Math.hypot(hx, hz) });
    this.gridCells = [];
  }

  colliderCount(): number {
    return this.colliders.length;
  }

  spawnTraffic(count: number, seed: number): void {
    this.rng = new Rng((seed ^ 0xa53c9e17) >>> 0);
    this.vehicles = [];
    if (!this.lanes.length || count === 0) return;
    const totalLen = this.lanes.reduce((s, l) => s + Math.max(l.len, 60), 0);
    const perLane = this.lanes.map((l) => (Math.max(l.len, 60) / totalLen) * count);
    let remainder = count - perLane.reduce((s, v) => s + Math.floor(v), 0);
    let cursor = 0;
    while (remainder > 0) {
      perLane[cursor % this.lanes.length] += 1;
      cursor++;
      remainder--;
    }
    const order = this.lanes.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = this.rng.usize(i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }
    let spawned = 0;
    for (const li of order) {
      const n = Math.floor(perLane[li]);
      if (n <= 0) continue;
      const lane = this.lanes[li];
      const spacing = lane.len / n;
      for (let k = 0; k < n; k++) {
        const r = clamp(this.rng.f32() + ((spawned * 0.618034) % 1), 0, 0.9999) * 0.5;
        const allowBus = (lane.flags & LANE_BUS) !== 0 && lane.len > 280;
        let kind: number;
        if (r < 0.3) kind = KIND_BIKE;
        else if (r < 0.58) kind = KIND_CAR;
        else if (r < 0.78) kind = KIND_AUTO;
        else if (r < 0.92) kind = KIND_ERICK;
        else kind = allowBus ? KIND_BUS : KIND_AUTO;
        const [halfLen, factor] =
          kind === KIND_BUS ? [5.2, 0.62] : kind === KIND_CAR ? [2.1, 0.92] : kind === KIND_AUTO ? [1.35, 0.85] : kind === KIND_ERICK ? [1.35, 0.72] : [1.0, 0.95];
        const base = spacing * k + this.rng.range(0, Math.min(spacing * 0.35, 6));
        const s = wrap(base + this.rng.range(0, 3), lane.len);
        const baseSpeed = Math.max(2.2, lane.speed * factor * this.rng.range(0.82, 1.05));
        const district = DISTRICTS[this.rng.usize(DISTRICTS.length)];
        const letters = this.rng.next() % 676;
        const number = this.rng.next() % 10000;
        const color = kind === KIND_CAR ? this.rng.usize(8) : this.rng.usize(6);
        const [x, z, , , yaw] = lane.sample(s);
        this.vehicles.push({ lane: li, s, speed: baseSpeed, baseSpeed, kind, color, district, letters, number, halfLen, brake: 0, x, z, yaw });
        spawned++;
      }
    }
  }

  spawnPedestrians(count: number, seed: number): void {
    this.rng = new Rng((seed ^ 0x51ed270b) >>> 0);
    this.peds = [];
    for (const spot of this.idleSpots) {
      this.peds.push({
        path: -1,
        s: 0,
        dir: 1,
        speed: 0,
        kind: 2,
        variant: this.rng.usize(6),
        phase: this.rng.range(0, 6.28),
        lateral: 0,
        wander: this.rng.range(0, 6.28),
        x: spot.x,
        z: spot.z,
        yaw: spot.yaw,
        idleYaw: spot.yaw,
        moving: false,
      });
    }
    const vendorCount = this.peds.length;
    if (!this.pedPaths.length || count <= vendorCount) return;
    const walkers = count - vendorCount;
    const weight = (p: Path) => 1 + (p.flags & 1 ? 0.6 : 0) + (p.flags & 2 ? 1.2 : 0) + (p.flags & 4 ? 0.5 : 0);
    const totalWeight = this.pedPaths.reduce((s, p) => s + weight(p), 0);
    let spawned = 0;
    for (let pi = 0; pi < this.pedPaths.length; pi++) {
      const path = this.pedPaths[pi];
      const share = (weight(path) / totalWeight) * walkers;
      const n = Math.min(Math.max(Math.floor(share), spawned < walkers ? 1 : 0), walkers - spawned);
      for (let k = 0; k < n; k++) {
        const frac = (k + this.rng.f32()) / Math.max(1, n);
        const s = path.closed ? wrap(path.len * frac, path.len) : path.len * (0.04 + 0.92 * frac);
        const roll = this.rng.f32();
        const kind = roll < 0.54 ? 0 : roll < 0.92 ? 1 : 3;
        const variant = this.rng.usize(8);
        const speed = kind === 3 ? this.rng.range(1.15, 1.55) : kind === 1 ? this.rng.range(0.78, 1.18) : this.rng.range(0.9, 1.4);
        const dir = this.rng.f32() < 0.5 ? 1 : -1;
        const lateral = this.rng.range(-0.55, 0.55);
        const phase = this.rng.range(0, 6.28);
        const wander = this.rng.range(0, 6.28);
        const [x, z, , , yaw] = path.sample(s);
        this.peds.push({ path: pi, s, dir, speed, kind, variant, phase, lateral, wander, x, z, yaw, idleYaw: yaw, moving: true });
        spawned++;
        if (spawned >= walkers) break;
      }
      if (spawned >= walkers) break;
    }
  }

  update(dt: number, playerX: number, playerZ: number, playerSpeed: number, driving: boolean): void {
    dt = clamp(dt, 0.001, 0.05);
    this.time += dt;
    this.updateVehicles(dt, playerX, playerZ, playerSpeed, driving);
    this.updatePeds(dt, playerX, playerZ, driving);
  }

  private updateVehicles(dt: number, playerX: number, playerZ: number, playerSpeed: number, driving: boolean): void {
    const n = this.vehicles.length;
    if (!n) return;
    const targets = new Array<number>(n);
    const brakes = new Array<number>(n);
    for (let i = 0; i < n; i++) {
      const v = this.vehicles[i];
      const laneLen = this.lanes[v.lane].len;
      let target = v.baseSpeed;
      let nearestGap = Infinity;
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const o = this.vehicles[j];
        if (o.lane !== v.lane) continue;
        let d = wrapDelta(v.s, o.s, laneLen);
        if (d < 0.2) d += laneLen;
        const gap = d - (v.halfLen + o.halfLen + 1.7);
        if (d > 0.01 && gap < nearestGap) {
          nearestGap = gap;
          if (gap < 0) target = 0;
          else {
            const follow = o.speed * clamp(gap / 9, 0.25, 1);
            const close = clamp(gap / 5, 0, 1);
            target = Math.min(target, o.speed * 0.92 + (follow - o.speed * 0.92) * close);
            if (gap < 6) target = Math.min(target, follow);
          }
        }
      }
      const fx = Math.sin(v.yaw);
      const fz = Math.cos(v.yaw);
      const rx = playerX - v.x;
      const rz = playerZ - v.z;
      const along = rx * fx + rz * fz;
      const across = Math.abs(rx * fz - rz * fx);
      const look = driving ? 12 : 9;
      const halfLane = driving ? 2.4 : 1.6;
      if (along > 0.5 && along < look && across < halfLane && v.speed > 0.6) {
        const gap = along - (v.halfLen + 1.2);
        const zone = clamp(gap / 5, 0, 1);
        target = Math.min(target, Math.max(0, playerSpeed) * zone + 0.15 * zone);
      }
      targets[i] = target;
      brakes[i] = target < v.speed - 0.15 ? 1 : 0;
    }
    for (let i = 0; i < n; i++) {
      const v = this.vehicles[i];
      const dv = targets[i] - v.speed;
      v.speed = Math.max(0, v.speed + (dv > 0 ? Math.min(dv, 2.6 * dt + 0.02) : Math.max(dv, -7.5 * dt - 0.02)));
      if (v.speed < 0.02) v.speed = 0;
      v.brake += (brakes[i] - v.brake) * clamp(dt * 7, 0, 1);
      const lane = this.lanes[v.lane];
      v.s = wrap(v.s + v.speed * dt, lane.len);
      const [x, z, , , yaw] = lane.sample(v.s);
      v.x = x;
      v.z = z;
      v.yaw = yaw;
    }
  }

  private updatePeds(dt: number, playerX: number, playerZ: number, driving: boolean): void {
    const time = this.time;
    const peds = this.peds;
    for (let i = 0; i < peds.length; i++) {
      const p = peds[i];
      if (p.path < 0) {
        p.phase += dt * 1.2;
        p.yaw = p.idleYaw + Math.sin(time * 0.45 + p.wander) * 0.12;
        continue;
      }
      const path = this.pedPaths[p.path];
      if (path.closed) {
        p.s = wrap(p.s + p.speed * dt, path.len);
      } else {
        p.s += p.dir * p.speed * dt;
        if (p.s > path.len - 0.4) {
          p.s = path.len - 0.4;
          p.dir = -1;
        } else if (p.s < 0.4) {
          p.s = 0.4;
          p.dir = 1;
        }
      }
      p.moving = true;
      p.phase += dt * (4.3 + p.speed * 1.6);
      const [bx, bz, tx, tz, baseYaw] = path.sample(p.s);
      const side = p.lateral + Math.sin(time * 0.37 + p.wander) * 0.22;
      let x = bx + tz * side;
      let z = bz - tx * side;
      const yaw = p.dir >= 0 ? baseYaw : baseYaw + Math.PI;
      let ax = 0;
      let az = 0;
      let cnt = 0;
      for (let j = 0; j < peds.length; j++) {
        if (j === i) continue;
        const o = peds[j];
        const dx = x - o.x;
        const dz = z - o.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > 0.0004 && d2 < 1.32 * 1.32) {
          const d = Math.sqrt(d2);
          const w = (1.32 - d) / 1.32;
          ax += (dx / d) * w;
          az += (dz / d) * w;
          cnt++;
        }
      }
      if (cnt) {
        x += (ax / cnt) * 0.75;
        z += (az / cnt) * 0.75;
      }
      const pdx = x - playerX;
      const pdz = z - playerZ;
      const pd = Math.hypot(pdx, pdz);
      const minR = driving ? 2.6 : 0.85;
      if (pd > 0.02 && pd < minR) {
        const w = ((minR - pd) / minR) * 0.9;
        x += (pdx / pd) * w;
        z += (pdz / pd) * w;
      }
      p.x = x;
      p.z = z;
      p.yaw = yaw;
    }
  }

  vehicleStates(): Float32Array {
    const out = new Float32Array(this.vehicles.length * VEH_STRIDE);
    let o = 0;
    for (const v of this.vehicles) {
      out[o++] = v.kind;
      out[o++] = v.x;
      out[o++] = v.z;
      out[o++] = v.yaw;
      out[o++] = v.speed;
      out[o++] = v.color;
      out[o++] = v.district;
      out[o++] = v.letters;
      out[o++] = v.number;
      out[o++] = v.brake;
    }
    return out;
  }

  vehicleStride(): number {
    return VEH_STRIDE;
  }

  pedStates(): Float32Array {
    const out = new Float32Array(this.peds.length * PED_STRIDE);
    let o = 0;
    for (const p of this.peds) {
      out[o++] = p.kind;
      out[o++] = p.variant;
      out[o++] = p.x;
      out[o++] = p.z;
      out[o++] = p.yaw;
      out[o++] = p.phase;
      out[o++] = p.moving ? 1 : 0;
      out[o++] = p.speed;
    }
    return out;
  }

  pedStride(): number {
    return PED_STRIDE;
  }

  stats(): Float32Array {
    return new Float32Array([this.vehicles.length, this.peds.length, this.lanes.length, this.colliders.length, this.chunks.length, this.time, 0]);
  }

  nearestVehicle(x: number, z: number, radius: number): Float32Array {
    let best = -1;
    let bestD = radius;
    for (let i = 0; i < this.vehicles.length; i++) {
      const d = Math.hypot(this.vehicles[i].x - x, this.vehicles[i].z - z);
      if (d <= bestD) {
        bestD = d;
        best = i;
      }
    }
    return new Float32Array([best, best >= 0 ? bestD : -1]);
  }

  nearestPed(x: number, z: number, radius: number): Float32Array {
    let best = -1;
    let bestD = radius;
    for (let i = 0; i < this.peds.length; i++) {
      const d = Math.hypot(this.peds[i].x - x, this.peds[i].z - z);
      if (d <= bestD) {
        bestD = d;
        best = i;
      }
    }
    return new Float32Array([best, best >= 0 ? bestD : -1]);
  }

  vehiclesInRadius(x: number, z: number, radius: number): Float32Array {
    const out: number[] = [];
    for (let i = 0; i < this.vehicles.length; i++) {
      const d = Math.hypot(this.vehicles[i].x - x, this.vehicles[i].z - z);
      if (d <= radius) out.push(i, d);
    }
    return new Float32Array(out);
  }

  private ensureGrid(): void {
    if (this.gridCells.length) return;
    const b = this.bounds;
    this.gridMinX = b.minX - 80;
    this.gridMinZ = b.minZ - 80;
    this.gridCols = clamp(Math.ceil((b.maxX - this.gridMinX + 80) / this.cell) + 1, 4, 1024);
    this.gridRows = clamp(Math.ceil((b.maxZ - this.gridMinZ + 80) / this.cell) + 1, 4, 1024);
    this.gridCells = Array.from({ length: this.gridCols * this.gridRows }, () => []);
    this.colliders.forEach((c, i) => {
      const cx0 = Math.max(0, Math.floor((c.x - c.boundR - this.gridMinX) / this.cell));
      const cz0 = Math.max(0, Math.floor((c.z - c.boundR - this.gridMinZ) / this.cell));
      const cx1 = Math.min(this.gridCols - 1, Math.floor((c.x + c.boundR - this.gridMinX) / this.cell));
      const cz1 = Math.min(this.gridRows - 1, Math.floor((c.z + c.boundR - this.gridMinZ) / this.cell));
      for (let cz = cz0; cz <= cz1; cz++) for (let cx = cx0; cx <= cx1; cx++) this.gridCells[cz * this.gridCols + cx].push(i);
    });
  }

  resolveCircle(x: number, z: number, radius: number, applyBounds: boolean): Float32Array {
    this.ensureGrid();
    let px = x;
    let pz = z;
    let hit = 0;
    const reach = radius + 2.5;
    const cx0 = Math.max(0, Math.floor((px - reach - this.gridMinX) / this.cell));
    const cz0 = Math.max(0, Math.floor((pz - reach - this.gridMinZ) / this.cell));
    const cx1 = Math.min(this.gridCols - 1, Math.floor((px + reach - this.gridMinX) / this.cell));
    const cz1 = Math.min(this.gridRows - 1, Math.floor((pz + reach - this.gridMinZ) / this.cell));
    const set = new Set<number>();
    for (let cz = cz0; cz <= cz1; cz++) for (let cx = cx0; cx <= cx1; cx++) for (const ci of this.gridCells[cz * this.gridCols + cx]) set.add(ci);
    const nearby = [...set].sort((a, b) => a - b);
    for (let pass = 0; pass < 3; pass++) {
      let any = false;
      for (const ci of nearby) {
        const c = this.colliders[ci];
        const dx = px - c.x;
        const dz = pz - c.z;
        if (Math.abs(dx) > c.boundR + reach + 2 || Math.abs(dz) > c.boundR + reach + 2) continue;
        const lx = dx * c.cos - dz * c.sin;
        const lz = dx * c.sin + dz * c.cos;
        const qx = clamp(lx, -c.hx, c.hx);
        const qz = clamp(lz, -c.hz, c.hz);
        let ox = lx - qx;
        let oz = lz - qz;
        const d2 = ox * ox + oz * oz;
        if (d2 > radius * radius) continue;
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2);
          const push = radius - d + 0.001;
          ox = (ox / d) * push;
          oz = (oz / d) * push;
        } else {
          const penX = c.hx - Math.abs(lx) + radius;
          const penZ = c.hz - Math.abs(lz) + radius;
          if (penX < penZ) {
            ox = lx >= 0 ? penX + 0.001 : -(penX + 0.001);
            oz = 0;
          } else {
            oz = lz >= 0 ? penZ + 0.001 : -(penZ + 0.001);
            ox = 0;
          }
        }
        px += ox * c.cos + oz * c.sin;
        pz += -ox * c.sin + oz * c.cos;
        any = true;
        hit = 1;
      }
      if (!any) break;
    }
    if (applyBounds && this.bounds.set) {
      const nx = clamp(px, this.bounds.minX + radius, this.bounds.maxX - radius);
      const nz = clamp(pz, this.bounds.minZ + radius, this.bounds.maxZ - radius);
      if (Math.abs(nx - px) > 0.0001 || Math.abs(nz - pz) > 0.0001) hit = 1;
      px = nx;
      pz = nz;
    }
    return new Float32Array([px, pz, hit]);
  }

  addChunk(x: number, z: number, half: number): number {
    this.chunks.push({ x, z, half });
    return this.chunks.length - 1;
  }

  chunkCount(): number {
    return this.chunks.length;
  }

  chunkLods(viewX: number, viewZ: number, dirX: number, dirZ: number, near: number, mid: number, far: number): Float32Array {
    const dl = Math.hypot(dirX, dirZ);
    const dxn = dl > 1e-5 ? dirX / dl : 0;
    const dzn = dl > 1e-5 ? dirZ / dl : 1;
    const rows: Array<[number, number, number, number]> = [];
    this.chunks.forEach((c, i) => {
      const dx = c.x - viewX;
      const dz = c.z - viewZ;
      const centerD = Math.hypot(dx, dz);
      const d = Math.max(0, centerD - c.half * 0.62);
      if (d > far + c.half * 0.2) return;
      const align = centerD > 0.01 ? (dx * dxn + dz * dzn) / centerD : 1;
      if (d > near * 1.05 && align < -0.22) return;
      const lod = d <= near ? 0 : d <= mid ? 1 : 2;
      rows.push([i, lod, d * (1 - 0.18 * Math.max(0, align)), d]);
    });
    rows.sort((a, b) => a[1] - b[1] || a[2] - b[2]);
    const out = new Float32Array(rows.length * 4);
    rows.forEach((r, i) => out.set(r, i * 4));
    return out;
  }

  terrainElevation(x: number, z: number, kind: number): number {
    return fallbackTerrainElevation(x, z, kind);
  }
}

// --------------------------- codec + noise fallback ---------------------------

const SAVE_MAGIC = [0x4b, 0x49, 0x53, 0x31]; // "KIS1" — same container as WASM

export function fallbackEncodeSave(meta: Float32Array): Uint8Array {
  if (!meta.length || meta.length > 512) return new Uint8Array();
  const payload = new Uint8Array(meta.length * 4 + 4);
  const dv = new DataView(payload.buffer);
  for (let i = 0; i < meta.length; i++) dv.setFloat32(i * 4, Number.isFinite(meta[i]) ? meta[i] : 0, true);
  dv.setUint32(meta.length * 4, fallbackCrc32(payload.subarray(0, meta.length * 4)), true);
  // Minimal LZSS-compatible literal stream (valid for the WASM decoder too).
  const out: number[] = [];
  for (const b of payload) out.push(b);
  // Wrap as flag bytes: every 8 literals share a zero flag byte.
  const body: number[] = [];
  for (let i = 0; i < out.length; i += 8) {
    body.push(0);
    for (let j = 0; j < 8 && i + j < out.length; j++) body.push(out[i + j]);
  }
  // This fallback writes an uncompressed container readable by fallbackDecodeSave.
  const result = new Uint8Array(12 + payload.length);
  result.set(SAVE_MAGIC, 0);
  result[4] = 0; // 0 => raw payload (fallback only)
  new DataView(result.buffer).setUint32(8, payload.length, true);
  result.set(payload, 12);
  void body;
  return result;
}

export function fallbackDecodeSave(data: Uint8Array): Float32Array {
  if (data.length < 12) return new Float32Array();
  for (let i = 0; i < 4; i++) if (data[i] !== SAVE_MAGIC[i]) return new Float32Array();
  if (data[4] !== 0) return new Float32Array(); // real WASM LZSS blob — cannot decode without WASM
  const len = new DataView(data.buffer, data.byteOffset, data.byteLength).getUint32(8, true);
  if (data.length < 12 + len || len < 8 || len % 4 !== 0) return new Float32Array();
  const payload = data.subarray(12, 12 + len);
  const bodyLen = len - 4;
  const crc = new DataView(payload.buffer, payload.byteOffset, payload.byteLength).getUint32(bodyLen, true);
  if (fallbackCrc32(payload.subarray(0, bodyLen)) !== crc) return new Float32Array();
  const out = new Float32Array(bodyLen / 4);
  const dv = new DataView(payload.buffer, payload.byteOffset, bodyLen);
  for (let i = 0; i < out.length; i++) out[i] = dv.getFloat32(i * 4, true);
  return out;
}

export function fallbackCrc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc ^= data[i];
    for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function hash2(ix: number, iz: number, seed: number): number {
  let h = (Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(seed, 2246822519)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  h ^= h >>> 16;
  return (h & 0xffffff) / 16777216;
}

function valueNoise(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const uz = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);
  const ab = a + (b - a) * ux;
  const cd = c + (d - c) * ux;
  return (ab + (cd - ab) * uz) * 2 - 1;
}

export function fallbackFbm(x: number, z: number, octaves: number, seed: number): number {
  const oct = clamp(octaves | 0, 1, 6);
  let amp = 1;
  let freq = 1;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < oct; i++) {
    sum += valueNoise(x * freq, z * freq, (seed + i * 1013) >>> 0) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return clamp(sum / norm, -1, 1);
}

export function fallbackTerrainElevation(x: number, z: number, kind: number): number {
  switch (kind) {
    case 1:
      return (fallbackFbm(x * 0.013, z * 0.013, 4, 71) * 0.55 + 0.55) * 0.75 + (fallbackFbm(x * 0.09, z * 0.09, 2, 72) * 0.5 + 0.5) * 0.18;
    case 2:
      return fallbackFbm(x * 0.035, z * 0.035, 3, 91) * 0.16;
    case 3:
      return (fallbackFbm(x * 0.11, z * 0.11, 3, 33) * 0.5 + 0.5) * 0.14;
    case 4:
      return fallbackFbm(x * 0.06, z * 0.06, 2, 17) * 0.035;
    default:
      return fallbackFbm(x * 0.02, z * 0.02, 3, 11) * 0.06;
  }
}

/** Fallback "compression": deterministic RLE container for preference blobs. */
export function fallbackCompress(data: Uint8Array): Uint8Array {
  const out: number[] = [data.length & 0xff, (data.length >> 8) & 0xff, (data.length >> 16) & 0xff];
  let i = 0;
  while (i < data.length) {
    const b = data[i];
    let run = 1;
    while (i + run < data.length && data[i + run] === b && run < 255) run++;
    out.push(run, b);
    i += run;
  }
  return new Uint8Array(out);
}

export function fallbackDecompress(data: Uint8Array): Uint8Array {
  if (data.length < 3) return new Uint8Array();
  const len = data[0] | (data[1] << 8) | (data[2] << 16);
  const out = new Uint8Array(len);
  let o = 0;
  for (let i = 3; i + 1 < data.length && o < len; i += 2) {
    const run = data[i];
    const b = data[i + 1];
    for (let k = 0; k < run && o < len; k++) out[o++] = b;
  }
  return out;
}
