/* tslint:disable */
/* eslint-disable */

export class Simulation {
    free(): void;
    [Symbol.dispose](): void;
    add_chunk(x: number, z: number, half: number): number;
    /**
     * Static oriented-box collider (buildings, landmark bases, walls).
     */
    add_collider(x: number, z: number, hx: number, hz: number, rot: number): void;
    add_idle_spot(x: number, z: number, yaw: number, variant: number): void;
    /**
     * Adds a lane polyline. `points` = [x0,z0,x1,z1,...]. Flags: bit0 car, bit1 bike, bit2 auto, bit3 e-rickshaw, bit4 bus.
     */
    add_lane(points: Float32Array | number[], speed: number, flags: number, closed: boolean): number;
    /**
     * Adds a pedestrian sidewalk/park path. Flags: bit0 promenade, bit1 park lawn, bit2 market.
     */
    add_ped_path(points: Float32Array | number[], flags: number, closed: boolean): number;
    chunk_count(): number;
    /**
     * Returns packed [chunkIndex, lod, priority, distance] sorted near-first.
     * LOD 0 = near (full micro-details), 1 = mid, 2 = far silhouette.
     * Chunks outside `far` or clearly behind the viewer are omitted (culled).
     */
    chunk_lods(view_x: number, view_z: number, dir_x: number, dir_z: number, near: number, mid: number, far: number): Float32Array;
    /**
     * Reset all world data (keeps the object alive for map reloads).
     */
    clear_world(): void;
    collider_count(): number;
    nearest_ped(x: number, z: number, radius: number): Float32Array;
    /**
     * Nearest ambient traffic vehicle to a point, via the spatial hash grid.
     * Returns [vehicleIndex, distance] or [-1, -1].
     */
    nearest_vehicle(x: number, z: number, radius: number): Float32Array;
    constructor(seed: number);
    ped_states(): Float32Array;
    ped_stride(): number;
    /**
     * Resolves a circle against all static oriented-box colliders and playable bounds.
     * Returns [x, z, hit(0|1)].
     */
    resolve_circle(x: number, z: number, radius: number, apply_bounds: boolean): Float32Array;
    set_bounds(min_x: number, min_z: number, max_x: number, max_z: number): void;
    /**
     * Spawns pedestrians on pedestrian paths + vendors at idle spots.
     */
    spawn_pedestrians(count: number, seed: number): void;
    /**
     * Spawns traffic across all lanes. Vehicles are stable-indexed for InstancedMesh use.
     */
    spawn_traffic(count: number, seed: number): void;
    stats(): Float32Array;
    /**
     * One simulation step. `player_speed` is used so traffic slows for the player ahead.
     */
    update(dt: number, player_x: number, player_z: number, player_speed: number, driving: boolean): void;
    vehicle_states(): Float32Array;
    vehicle_stride(): number;
    /**
     * All vehicles within `radius` (packed [index, distance, ...]) for audio / near effects.
     */
    vehicles_in_radius(x: number, z: number, radius: number): Float32Array;
}

/**
 * Generic LZSS compression for browser storage experiments.
 */
export function compress_bytes(data: Uint8Array | number[]): Uint8Array;

export function core_version(): string;

export function crc32_bytes(data: Uint8Array | number[]): number;

/**
 * Validates + decompresses an `encode_save` blob. Returns meta values, or an empty
 * array when the magic, checksum or payload is corrupt.
 */
export function decode_save(data: Uint8Array | number[]): Float32Array;

/**
 * Decompresses output from `compress_bytes`.
 */
export function decompress_bytes(data: Uint8Array | number[]): Uint8Array;

/**
 * Pack a compact save state. `meta` is a fixed schema of 18+ little-endian f32 values
 * (see src/wasm/simCore.ts). Output: "KIS1" + u32 orig_len + LZSS(payload + CRC32).
 */
export function encode_save(meta: Float32Array | number[]): Uint8Array;

/**
 * Fractal Brownian motion in [-1, 1]. `octaves` is clamped to 1..=6.
 */
export function fbm(x: number, z: number, octaves: number, seed: number): number;

/**
 * Elevation offset in metres for a feature kind:
 * 0 = city ground, 1 = Ganga riverbank/floodplain, 2 = Gandhi Maidan lawn,
 * 3 = unpaved roadside shoulder, 4 = road surface undulation.
 */
export function terrain_elevation(x: number, z: number, kind: number): number;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_simulation_free: (a: number, b: number) => void;
    readonly compress_bytes: (a: number, b: number, c: number) => void;
    readonly core_version: (a: number) => void;
    readonly crc32_bytes: (a: number, b: number) => number;
    readonly decode_save: (a: number, b: number, c: number) => void;
    readonly decompress_bytes: (a: number, b: number, c: number) => void;
    readonly encode_save: (a: number, b: number, c: number) => void;
    readonly fbm: (a: number, b: number, c: number, d: number) => number;
    readonly simulation_add_chunk: (a: number, b: number, c: number, d: number) => number;
    readonly simulation_add_collider: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly simulation_add_idle_spot: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly simulation_add_lane: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly simulation_add_ped_path: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly simulation_chunk_count: (a: number) => number;
    readonly simulation_chunk_lods: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly simulation_clear_world: (a: number) => void;
    readonly simulation_collider_count: (a: number) => number;
    readonly simulation_nearest_ped: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly simulation_nearest_vehicle: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly simulation_new: (a: number) => number;
    readonly simulation_ped_states: (a: number, b: number) => void;
    readonly simulation_ped_stride: (a: number) => number;
    readonly simulation_resolve_circle: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly simulation_set_bounds: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly simulation_spawn_pedestrians: (a: number, b: number, c: number) => void;
    readonly simulation_spawn_traffic: (a: number, b: number, c: number) => void;
    readonly simulation_stats: (a: number, b: number) => void;
    readonly simulation_update: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly simulation_vehicle_states: (a: number, b: number) => void;
    readonly simulation_vehicle_stride: (a: number) => number;
    readonly simulation_vehicles_in_radius: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly terrain_elevation: (a: number, b: number, c: number) => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_add_to_stack_pointer: (a: number) => number;
    readonly __wbindgen_export: (a: number, b: number) => number;
    readonly __wbindgen_export2: (a: number, b: number, c: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
