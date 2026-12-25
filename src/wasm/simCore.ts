/**
 * Unified access to the Rust/WASM simulation core with an automatic pure-TS fallback.
 *
 * Engine responsibilities in Rust (`crates/sim-core`):
 *  - lane traffic with car-following, player yielding and Bihar plate data
 *  - pedestrian crowds, idle vendors and local avoidance on spatial hash grids
 *  - static OBB collision resolution & playable-bounds clamping
 *  - chunk streaming / 3-tier LOD priority decisions
 *  - compact save encoding (KIS1 + LZSS + CRC32), deterministic FBM noise
 */
import init, {
  Simulation as WasmSimulation,
  core_version,
  decode_save,
  decompress_bytes,
  compress_bytes,
  encode_save,
  fbm as wasmFbm,
  terrain_elevation as wasmTerrain,
} from './pkg/sim_core.js';
import {
  FallbackSimulation,
  fallbackCompress,
  fallbackDecodeSave,
  fallbackDecompress,
  fallbackEncodeSave,
  fallbackFbm,
  fallbackTerrainElevation,
} from './fallback';

export interface SimSimulation {
  addLane(points: Float32Array | number[], speed: number, flags: number, closed: boolean): number;
  addPedPath(points: Float32Array | number[], flags: number, closed: boolean): number;
  addIdleSpot(x: number, z: number, yaw: number, variant: number): void;
  addCollider(x: number, z: number, hx: number, hz: number, rot: number): void;
  colliderCount(): number;
  setBounds(minX: number, minZ: number, maxX: number, maxZ: number): void;
  clearWorld(): void;
  spawnTraffic(count: number, seed: number): void;
  spawnPedestrians(count: number, seed: number): void;
  update(dt: number, playerX: number, playerZ: number, playerSpeed: number, driving: boolean): void;
  vehicleStates(): Float32Array;
  vehicleStride(): number;
  pedStates(): Float32Array;
  pedStride(): number;
  stats(): Float32Array;
  nearestVehicle(x: number, z: number, radius: number): Float32Array;
  nearestPed(x: number, z: number, radius: number): Float32Array;
  vehiclesInRadius(x: number, z: number, radius: number): Float32Array;
  resolveCircle(x: number, z: number, radius: number, applyBounds: boolean): Float32Array;
  addChunk(x: number, z: number, half: number): number;
  chunkCount(): number;
  chunkLods(viewX: number, viewZ: number, dirX: number, dirZ: number, near: number, mid: number, far: number): Float32Array;
  terrainElevation(x: number, z: number, kind: number): number;
}

/** Adapter that gives the wasm-bindgen class the camelCase contract above. */
class WasmSimAdapter implements SimSimulation {
  private inner: WasmSimulation;
  constructor(seed: number) {
    this.inner = new WasmSimulation(seed);
  }
  addLane(points: Float32Array | number[], speed: number, flags: number, closed: boolean) {
    return this.inner.add_lane(points, speed, flags, closed);
  }
  addPedPath(points: Float32Array | number[], flags: number, closed: boolean) {
    return this.inner.add_ped_path(points, flags, closed);
  }
  addIdleSpot(x: number, z: number, yaw: number, variant: number) {
    this.inner.add_idle_spot(x, z, yaw, variant);
  }
  addCollider(x: number, z: number, hx: number, hz: number, rot: number) {
    this.inner.add_collider(x, z, hx, hz, rot);
  }
  colliderCount() {
    return this.inner.collider_count();
  }
  setBounds(minX: number, minZ: number, maxX: number, maxZ: number) {
    this.inner.set_bounds(minX, minZ, maxX, maxZ);
  }
  clearWorld() {
    this.inner.clear_world();
  }
  spawnTraffic(count: number, seed: number) {
    this.inner.spawn_traffic(count, seed);
  }
  spawnPedestrians(count: number, seed: number) {
    this.inner.spawn_pedestrians(count, seed);
  }
  update(dt: number, px: number, pz: number, speed: number, driving: boolean) {
    this.inner.update(dt, px, pz, speed, driving);
  }
  vehicleStates() {
    return this.inner.vehicle_states();
  }
  vehicleStride() {
    return this.inner.vehicle_stride();
  }
  pedStates() {
    return this.inner.ped_states();
  }
  pedStride() {
    return this.inner.ped_stride();
  }
  stats() {
    return this.inner.stats();
  }
  nearestVehicle(x: number, z: number, radius: number) {
    return this.inner.nearest_vehicle(x, z, radius);
  }
  nearestPed(x: number, z: number, radius: number) {
    return this.inner.nearest_ped(x, z, radius);
  }
  vehiclesInRadius(x: number, z: number, radius: number) {
    return this.inner.vehicles_in_radius(x, z, radius);
  }
  resolveCircle(x: number, z: number, radius: number, applyBounds: boolean) {
    return this.inner.resolve_circle(x, z, radius, applyBounds);
  }
  addChunk(x: number, z: number, half: number) {
    return this.inner.add_chunk(x, z, half);
  }
  chunkCount() {
    return this.inner.chunk_count();
  }
  chunkLods(vx: number, vz: number, dx: number, dz: number, near: number, mid: number, far: number) {
    return this.inner.chunk_lods(vx, vz, dx, dz, near, mid, far);
  }
  terrainElevation(x: number, z: number, kind: number) {
    return wasmTerrain(x, z, kind);
  }
}

export type EngineMode = 'wasm' | 'ts-fallback';

export interface SimCore {
  mode: EngineMode;
  version: string;
  createSim(seed: number): SimSimulation;
  encodeSave(meta: Float32Array): Uint8Array;
  decodeSave(data: Uint8Array): Float32Array;
  fbm(x: number, z: number, octaves: number, seed: number): number;
  terrainElevation(x: number, z: number, kind: number): number;
  compress(bytes: Uint8Array): Uint8Array;
  decompress(bytes: Uint8Array): Uint8Array;
}

let cached: Promise<SimCore> | null = null;

function fallbackCore(): SimCore {
  return {
    mode: 'ts-fallback',
    version: '0.1.0-ts',
    createSim: (seed) => new FallbackSimulation(seed),
    encodeSave: (meta) => fallbackEncodeSave(meta),
    decodeSave: (data) => fallbackDecodeSave(data),
    fbm: fallbackFbm,
    terrainElevation: fallbackTerrainElevation,
    compress: fallbackCompress,
    decompress: fallbackDecompress,
  };
}

function wasmCore(): SimCore {
  return {
    mode: 'wasm',
    version: core_version(),
    createSim: (seed) => new WasmSimAdapter(seed),
    encodeSave: (meta) => encode_save(meta),
    decodeSave: (data) => decode_save(data),
    fbm: (x, z, octaves, seed) => wasmFbm(x, z, octaves, seed),
    terrainElevation: (x, z, kind) => wasmTerrain(x, z, kind),
    compress: (bytes) => compress_bytes(bytes),
    decompress: (bytes) => decompress_bytes(bytes),
  };
}

/** Loads the WASM core (preferring `/wasm/sim_core_bg.wasm`) with graceful fallback. */
export async function loadSimCore(): Promise<SimCore> {
  if (cached) return cached;
  cached = (async () => {
    try {
      if (typeof WebAssembly === 'undefined') return fallbackCore();
      const base = new URL(import.meta.env.BASE_URL ?? './', document.baseURI);
      const wasmUrl = new URL('wasm/sim_core_bg.wasm', base).href;
      await init({ module_or_path: wasmUrl });
      // Quick smoke test so a corrupt/mismatched binary falls back cleanly.
      const probe = new WasmSimulation(1);
      const ok = probe.vehicle_states() instanceof Float32Array;
      probe.free();
      if (!ok) throw new Error('WASM probe failed');
      // If a stale fallback-encoded save exists in storage, ignore rather than crash.
      return wasmCore();
    } catch (err) {
      console.warn('[sim-core] WASM unavailable, using TypeScript fallback:', err);
      return fallbackCore();
    }
  })();
  return cached;
}

// -------------------------- vehicle plate helpers ---------------------------

const LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ';
const DISTRICT_NAMES: Record<number, string> = {
  1: 'Patna', 6: 'Muzaffarpur', 7: 'Darbhanga', 9: 'Begusarai', 10: 'Bhagalpur', 28: 'Gaya', 33: 'Nalanda',
  34: 'Nawada', 37: 'Saran', 38: 'Siwan', 45: 'Purnia', 49: 'Bhojpur', 50: 'Buxar', 55: 'Saharsa', 56: 'Madhepura',
};

export function plateDistrictCode(district: number): string {
  return `BR-${String(Math.max(1, Math.round(district))).padStart(2, '0')}`;
}

export function plateLetters(letters: number): string {
  const l = Math.abs(Math.round(letters)) % (26 * 26);
  return LETTERS[l % LETTERS.length] + (LETTERS[Math.floor(l / LETTERS.length) % LETTERS.length] ?? 'A');
}

export function plateNumber(num: number): string {
  return String(Math.abs(Math.round(num)) % 10000).padStart(4, '0');
}

export function plateText(district: number, letters: number, number: number): string {
  return `${plateDistrictCode(district)}-${plateLetters(letters)}-${plateNumber(number)}`;
}

export function districtName(district: number): string {
  return DISTRICT_NAMES[Math.round(district)] ?? 'Bihar';
}
