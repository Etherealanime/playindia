/* @ts-self-types="./sim_core.d.ts" */

export class Simulation {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        SimulationFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_simulation_free(ptr, 0);
    }
    /**
     * @param {number} x
     * @param {number} z
     * @param {number} half
     * @returns {number}
     */
    add_chunk(x, z, half) {
        const ret = wasm.simulation_add_chunk(this.__wbg_ptr, x, z, half);
        return ret >>> 0;
    }
    /**
     * Static oriented-box collider (buildings, landmark bases, walls).
     * @param {number} x
     * @param {number} z
     * @param {number} hx
     * @param {number} hz
     * @param {number} rot
     */
    add_collider(x, z, hx, hz, rot) {
        wasm.simulation_add_collider(this.__wbg_ptr, x, z, hx, hz, rot);
    }
    /**
     * @param {number} x
     * @param {number} z
     * @param {number} yaw
     * @param {number} variant
     */
    add_idle_spot(x, z, yaw, variant) {
        wasm.simulation_add_idle_spot(this.__wbg_ptr, x, z, yaw, variant);
    }
    /**
     * Adds a lane polyline. `points` = [x0,z0,x1,z1,...]. Flags: bit0 car, bit1 bike, bit2 auto, bit3 e-rickshaw, bit4 bus.
     * @param {Float32Array | number[]} points
     * @param {number} speed
     * @param {number} flags
     * @param {boolean} closed
     * @returns {number}
     */
    add_lane(points, speed, flags, closed) {
        const val2 = +speed;
        const val3 = +flags;
        const val4 = +closed;
        const ptr0 = passArrayF32ToWasm0(points, wasm.__wbindgen_export);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.simulation_add_lane(this.__wbg_ptr, ptr0, len0, val2, val3, val4);
        return ret >>> 0;
    }
    /**
     * Adds a pedestrian sidewalk/park path. Flags: bit0 promenade, bit1 park lawn, bit2 market.
     * @param {Float32Array | number[]} points
     * @param {number} flags
     * @param {boolean} closed
     * @returns {number}
     */
    add_ped_path(points, flags, closed) {
        const val2 = +flags;
        const val3 = +closed;
        const ptr0 = passArrayF32ToWasm0(points, wasm.__wbindgen_export);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.simulation_add_ped_path(this.__wbg_ptr, ptr0, len0, val2, val3);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    chunk_count() {
        const ret = wasm.simulation_chunk_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * Returns packed [chunkIndex, lod, priority, distance] sorted near-first.
     * LOD 0 = near (full micro-details), 1 = mid, 2 = far silhouette.
     * Chunks outside `far` or clearly behind the viewer are omitted (culled).
     * @param {number} view_x
     * @param {number} view_z
     * @param {number} dir_x
     * @param {number} dir_z
     * @param {number} near
     * @param {number} mid
     * @param {number} far
     * @returns {Float32Array}
     */
    chunk_lods(view_x, view_z, dir_x, dir_z, near, mid, far) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
            wasm.simulation_chunk_lods(retptr, this.__wbg_ptr, view_x, view_z, dir_x, dir_z, near, mid, far);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var v1 = getArrayF32FromWasm0(r0, r1).slice();
            wasm.__wbindgen_export2(r0, r1 * 4, 4);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * Reset all world data (keeps the object alive for map reloads).
     */
    clear_world() {
        wasm.simulation_clear_world(this.__wbg_ptr);
    }
    /**
     * @returns {number}
     */
    collider_count() {
        const ret = wasm.simulation_collider_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} x
     * @param {number} z
     * @param {number} radius
     * @returns {Float32Array}
     */
    nearest_ped(x, z, radius) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
            wasm.simulation_nearest_ped(retptr, this.__wbg_ptr, x, z, radius);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var v1 = getArrayF32FromWasm0(r0, r1).slice();
            wasm.__wbindgen_export2(r0, r1 * 4, 4);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * Nearest ambient traffic vehicle to a point, via the spatial hash grid.
     * Returns [vehicleIndex, distance] or [-1, -1].
     * @param {number} x
     * @param {number} z
     * @param {number} radius
     * @returns {Float32Array}
     */
    nearest_vehicle(x, z, radius) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
            wasm.simulation_nearest_vehicle(retptr, this.__wbg_ptr, x, z, radius);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var v1 = getArrayF32FromWasm0(r0, r1).slice();
            wasm.__wbindgen_export2(r0, r1 * 4, 4);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * @param {number} seed
     */
    constructor(seed) {
        const ret = wasm.simulation_new(seed);
        this.__wbg_ptr = ret;
        SimulationFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {Float32Array}
     */
    ped_states() {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
            wasm.simulation_ped_states(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var v1 = getArrayF32FromWasm0(r0, r1).slice();
            wasm.__wbindgen_export2(r0, r1 * 4, 4);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * @returns {number}
     */
    ped_stride() {
        const ret = wasm.simulation_ped_stride(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * Resolves a circle against all static oriented-box colliders and playable bounds.
     * Returns [x, z, hit(0|1)].
     * @param {number} x
     * @param {number} z
     * @param {number} radius
     * @param {boolean} apply_bounds
     * @returns {Float32Array}
     */
    resolve_circle(x, z, radius, apply_bounds) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
            wasm.simulation_resolve_circle(retptr, this.__wbg_ptr, x, z, radius, apply_bounds);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var v1 = getArrayF32FromWasm0(r0, r1).slice();
            wasm.__wbindgen_export2(r0, r1 * 4, 4);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * @param {number} min_x
     * @param {number} min_z
     * @param {number} max_x
     * @param {number} max_z
     */
    set_bounds(min_x, min_z, max_x, max_z) {
        wasm.simulation_set_bounds(this.__wbg_ptr, min_x, min_z, max_x, max_z);
    }
    /**
     * Spawns pedestrians on pedestrian paths + vendors at idle spots.
     * @param {number} count
     * @param {number} seed
     */
    spawn_pedestrians(count, seed) {
        wasm.simulation_spawn_pedestrians(this.__wbg_ptr, count, seed);
    }
    /**
     * Spawns traffic across all lanes. Vehicles are stable-indexed for InstancedMesh use.
     * @param {number} count
     * @param {number} seed
     */
    spawn_traffic(count, seed) {
        wasm.simulation_spawn_traffic(this.__wbg_ptr, count, seed);
    }
    /**
     * @returns {Float32Array}
     */
    stats() {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
            wasm.simulation_stats(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var v1 = getArrayF32FromWasm0(r0, r1).slice();
            wasm.__wbindgen_export2(r0, r1 * 4, 4);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * One simulation step. `player_speed` is used so traffic slows for the player ahead.
     * @param {number} dt
     * @param {number} player_x
     * @param {number} player_z
     * @param {number} player_speed
     * @param {boolean} driving
     */
    update(dt, player_x, player_z, player_speed, driving) {
        wasm.simulation_update(this.__wbg_ptr, dt, player_x, player_z, player_speed, driving);
    }
    /**
     * @returns {Float32Array}
     */
    vehicle_states() {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
            wasm.simulation_vehicle_states(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var v1 = getArrayF32FromWasm0(r0, r1).slice();
            wasm.__wbindgen_export2(r0, r1 * 4, 4);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * @returns {number}
     */
    vehicle_stride() {
        const ret = wasm.simulation_vehicle_stride(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * All vehicles within `radius` (packed [index, distance, ...]) for audio / near effects.
     * @param {number} x
     * @param {number} z
     * @param {number} radius
     * @returns {Float32Array}
     */
    vehicles_in_radius(x, z, radius) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
            wasm.simulation_vehicles_in_radius(retptr, this.__wbg_ptr, x, z, radius);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var v1 = getArrayF32FromWasm0(r0, r1).slice();
            wasm.__wbindgen_export2(r0, r1 * 4, 4);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
}
if (Symbol.dispose) Simulation.prototype[Symbol.dispose] = Simulation.prototype.free;

/**
 * Generic LZSS compression for browser storage experiments.
 * @param {Uint8Array | number[]} data
 * @returns {Uint8Array}
 */
export function compress_bytes(data) {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
        const ptr0 = passArray8ToWasm0(data, wasm.__wbindgen_export);
        const len0 = WASM_VECTOR_LEN;
        wasm.compress_bytes(retptr, ptr0, len0);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var v2 = getArrayU8FromWasm0(r0, r1).slice();
        wasm.__wbindgen_export2(r0, r1 * 1, 1);
        return v2;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * @returns {string}
 */
export function core_version() {
    let deferred1_0;
    let deferred1_1;
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
        wasm.core_version(retptr);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        deferred1_0 = r0;
        deferred1_1 = r1;
        return getStringFromWasm0(r0, r1);
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
        wasm.__wbindgen_export2(deferred1_0, deferred1_1, 1);
    }
}

/**
 * @param {Uint8Array | number[]} data
 * @returns {number}
 */
export function crc32_bytes(data) {
    const ptr0 = passArray8ToWasm0(data, wasm.__wbindgen_export);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.crc32_bytes(ptr0, len0);
    return ret >>> 0;
}

/**
 * Validates + decompresses an `encode_save` blob. Returns meta values, or an empty
 * array when the magic, checksum or payload is corrupt.
 * @param {Uint8Array | number[]} data
 * @returns {Float32Array}
 */
export function decode_save(data) {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
        const ptr0 = passArray8ToWasm0(data, wasm.__wbindgen_export);
        const len0 = WASM_VECTOR_LEN;
        wasm.decode_save(retptr, ptr0, len0);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var v2 = getArrayF32FromWasm0(r0, r1).slice();
        wasm.__wbindgen_export2(r0, r1 * 4, 4);
        return v2;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * Decompresses output from `compress_bytes`.
 * @param {Uint8Array | number[]} data
 * @returns {Uint8Array}
 */
export function decompress_bytes(data) {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
        const ptr0 = passArray8ToWasm0(data, wasm.__wbindgen_export);
        const len0 = WASM_VECTOR_LEN;
        wasm.decompress_bytes(retptr, ptr0, len0);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var v2 = getArrayU8FromWasm0(r0, r1).slice();
        wasm.__wbindgen_export2(r0, r1 * 1, 1);
        return v2;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * Pack a compact save state. `meta` is a fixed schema of 18+ little-endian f32 values
 * (see src/wasm/simCore.ts). Output: "KIS1" + u32 orig_len + LZSS(payload + CRC32).
 * @param {Float32Array | number[]} meta
 * @returns {Uint8Array}
 */
export function encode_save(meta) {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
        const ptr0 = passArrayF32ToWasm0(meta, wasm.__wbindgen_export);
        const len0 = WASM_VECTOR_LEN;
        wasm.encode_save(retptr, ptr0, len0);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var v2 = getArrayU8FromWasm0(r0, r1).slice();
        wasm.__wbindgen_export2(r0, r1 * 1, 1);
        return v2;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * Fractal Brownian motion in [-1, 1]. `octaves` is clamped to 1..=6.
 * @param {number} x
 * @param {number} z
 * @param {number} octaves
 * @param {number} seed
 * @returns {number}
 */
export function fbm(x, z, octaves, seed) {
    const ret = wasm.fbm(x, z, octaves, seed);
    return ret;
}

/**
 * Elevation offset in metres for a feature kind:
 * 0 = city ground, 1 = Ganga riverbank/floodplain, 2 = Gandhi Maidan lawn,
 * 3 = unpaved roadside shoulder, 4 = road surface undulation.
 * @param {number} x
 * @param {number} z
 * @param {number} kind
 * @returns {number}
 */
export function terrain_elevation(x, z, kind) {
    const ret = wasm.terrain_elevation(x, z, kind);
    return ret;
}
function __wbg_get_imports() {
    const import0 = {
        __proto__: null,
        __wbg___wbindgen_throw_a69a1cfc42edeaa0: function(arg0, arg1) {
            throw new Error(getStringFromWasm0(arg0, arg1));
        },
        __wbindgen_init_externref_table: function() {
            const table = wasm.__wbindgen_externrefs;
            table.set(0, undefined);
            table.set(1024, undefined);
            table.set(1025, null);
            table.set(1026, true);
            table.set(1027, false);
        },
    };
    return {
        __proto__: null,
        "./sim_core_bg.js": import0,
    };
}

const SimulationFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_simulation_free(ptr, 1));

function getArrayF32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getFloat32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
}

function getArrayU8FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint8ArrayMemory0().subarray(ptr / 1, ptr / 1 + len);
}

let cachedDataViewMemory0 = null;
function getDataViewMemory0() {
    if (cachedDataViewMemory0 === null || cachedDataViewMemory0.buffer.detached === true || (cachedDataViewMemory0.buffer.detached === undefined && cachedDataViewMemory0.buffer !== wasm.memory.buffer)) {
        cachedDataViewMemory0 = new DataView(wasm.memory.buffer);
    }
    return cachedDataViewMemory0;
}

let cachedFloat32ArrayMemory0 = null;
function getFloat32ArrayMemory0() {
    if (cachedFloat32ArrayMemory0 === null || cachedFloat32ArrayMemory0.byteLength === 0) {
        cachedFloat32ArrayMemory0 = new Float32Array(wasm.memory.buffer);
    }
    return cachedFloat32ArrayMemory0;
}

function getStringFromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    if (len <= 12) {
        const mem = getUint8ArrayMemory0();
        const end = ptr + len;
        let str = '';
        let i = ptr;
        for (; i + 4 <= end; i += 4) {
            const a = mem[i], b = mem[i + 1], c = mem[i + 2], d = mem[i + 3];
            if ((a | b | c | d) > 0x7F) break;
            str += String.fromCharCode(a, b, c, d);
        }
        for (; i < end; i++) {
            if (mem[i] > 0x7F) break;
            str += String.fromCharCode(mem[i]);
        }
        if (i === end) return str;
    }
    return decodeText(getUint8ArrayMemory0().subarray(ptr, ptr + len));
}

let cachedUint8ArrayMemory0 = null;
function getUint8ArrayMemory0() {
    if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) {
        cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
    }
    return cachedUint8ArrayMemory0;
}

function passArray8ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 1, 1) >>> 0;
    getUint8ArrayMemory0().set(arg, ptr / 1);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

function passArrayF32ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 4, 4) >>> 0;
    getFloat32ArrayMemory0().set(arg, ptr / 4);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

let cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true });
cachedTextDecoder.decode();
const MAX_SAFARI_DECODE_BYTES = 2146435072;
let numBytesDecoded = 0;
function decodeText(bytes) {
    numBytesDecoded += bytes.length;
    if (numBytesDecoded >= MAX_SAFARI_DECODE_BYTES) {
        cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true });
        cachedTextDecoder.decode();
        numBytesDecoded = bytes.length;
    }
    return cachedTextDecoder.decode(bytes);
}

let WASM_VECTOR_LEN = 0;

let wasmModule, wasmInstance, wasm;
function __wbg_finalize_init(instance, module) {
    wasmInstance = instance;
    wasm = instance.exports;
    wasmModule = module;
    cachedDataViewMemory0 = null;
    cachedFloat32ArrayMemory0 = null;
    cachedUint8ArrayMemory0 = null;
    wasm.__wbindgen_start();
    return wasm;
}

async function __wbg_load(module, imports) {
    if (typeof Response === 'function' && module instanceof Response) {
        if (!module.ok) {
            throw new Error(`failed to fetch Wasm: ${module.status} ${module.statusText} fetching '${module.url}'`);
        }

        if (typeof WebAssembly.instantiateStreaming === 'function') {
            try {
                return await WebAssembly.instantiateStreaming(module, imports);
            } catch (e) {
                const validResponse = expectedResponseType(module.type);

                if (validResponse && module.headers.get('Content-Type') !== 'application/wasm') {
                    console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve Wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n", e);

                } else { throw e; }
            }
        }

        const bytes = await module.arrayBuffer();
        return await WebAssembly.instantiate(bytes, imports);
    } else {
        const instance = await WebAssembly.instantiate(module, imports);

        if (instance instanceof WebAssembly.Instance) {
            return { instance, module };
        } else {
            return instance;
        }
    }

    function expectedResponseType(type) {
        switch (type) {
            case 'basic': case 'cors': case 'default': return true;
        }
        return false;
    }
}

function initSync(module) {
    if (wasm !== undefined) return wasm;


    if (module !== undefined) {
        if (Object.getPrototypeOf(module) === Object.prototype) {
            ({module} = module)
        } else {
            console.warn('using deprecated parameters for `initSync()`; pass a single object instead')
        }
    }

    const imports = __wbg_get_imports();
    if (!(module instanceof WebAssembly.Module)) {
        module = new WebAssembly.Module(module);
    }
    const instance = new WebAssembly.Instance(module, imports);
    return __wbg_finalize_init(instance, module);
}

let __wbg_init_promise;
async function __wbg_init(module_or_path) {
    if (wasm !== undefined) return wasm;
    if (__wbg_init_promise === undefined) {
        __wbg_init_promise = __wbg_init_once(module_or_path);
        __wbg_init_promise.catch(() => { __wbg_init_promise = undefined; });
    }
    return __wbg_init_promise;
}

async function __wbg_init_once(module_or_path) {

    if (module_or_path !== undefined) {
        if (Object.getPrototypeOf(module_or_path) === Object.prototype) {
            ({module_or_path} = module_or_path)
        } else {
            console.warn('using deprecated parameters for the initialization function; pass a single object instead')
        }
    }

    if (module_or_path === undefined) {
        module_or_path = new URL('sim_core_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
