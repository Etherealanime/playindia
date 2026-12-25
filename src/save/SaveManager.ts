import type { SimCore } from '../wasm/simCore';
import type { AtmosphereSetting, GraphicsSettings, QualitySetting, SaveMeta, SaveSummary, UserSettings } from './types';
import { DEFAULT_SETTINGS, SAVE_FIELD_COUNT, SAVE_VERSION } from './types';

const DB_NAME = 'khelo-india';
const DB_STORE = 'kv';
const SAVE_KEY = 'save:patna';
const LS_SAVE_KEY = 'khelo.save.patna.v2';
const PREFS_KEY = 'khelo.prefs.v2';
const LANDMARK_TOTAL = 10;

export const QUALITY_INDEX: Record<QualitySetting, number> = { auto: 0, low: 1, balanced: 2, high: 3 };
export const QUALITY_BY_INDEX: QualitySetting[] = ['auto', 'low', 'balanced', 'high'];
export const ATMOSPHERE_INDEX: Record<AtmosphereSetting, number> = { cycle: 0, afternoon: 1, golden: 2, dusk: 3, night: 4 };
export const ATMOSPHERE_BY_INDEX: AtmosphereSetting[] = ['cycle', 'afternoon', 'golden', 'dusk', 'night'];

export function popcount(n: number): number {
  let x = n | 0;
  let c = 0;
  while (x) {
    x &= x - 1;
    c++;
  }
  return c;
}

export function fxMaskOf(s: Pick<GraphicsSettings, 'waterDetail' | 'volumetric' | 'particles' | 'shadows' | 'bloomGrading'>): number {
  return (s.waterDetail ? 1 : 0) | (s.volumetric ? 2 : 0) | (s.particles ? 4 : 0) | (s.shadows ? 8 : 0) | (s.bloomGrading ? 16 : 0);
}

export function metaFromSettings(meta: SaveMeta, settings: UserSettings): SaveMeta {
  return {
    ...meta,
    quality: QUALITY_INDEX[settings.quality],
    audio: settings.audio ? 1 : 0,
    sensitivity: settings.sensitivity,
    fxMask: fxMaskOf(settings),
    atmosphere: ATMOSPHERE_INDEX[settings.atmosphere],
    showFps: settings.showFps ? 1 : 0,
  };
}

export function settingsFromMeta(meta: SaveMeta, base: UserSettings = DEFAULT_SETTINGS): UserSettings {
  return {
    ...base,
    quality: QUALITY_BY_INDEX[meta.quality | 0] ?? 'auto',
    audio: meta.audio > 0.5,
    sensitivity: clampSens(meta.sensitivity),
    waterDetail: !!(meta.fxMask & 1),
    volumetric: !!(meta.fxMask & 2 || !meta.fxMask),
    particles: !!(meta.fxMask & 4 || !meta.fxMask),
    shadows: !!(meta.fxMask & 8 || !meta.fxMask),
    bloomGrading: !!(meta.fxMask & 16 || !meta.fxMask),
    atmosphere: ATMOSPHERE_BY_INDEX[meta.atmosphere | 0] ?? 'cycle',
    showFps: meta.showFps > 0.5,
  };
}

export function clampSens(v: number): number {
  if (!Number.isFinite(v) || v <= 0) return 1;
  return Math.min(3, Math.max(0.3, v));
}

export function blankMeta(mapIndex = 0): SaveMeta {
  return {
    version: SAVE_VERSION,
    mapIndex,
    playtimeSeconds: 0,
    playerX: 0,
    playerZ: 0,
    playerYaw: 0,
    camYaw: 0,
    camPitch: 0.2,
    camDist: 7.5,
    quality: 0,
    audio: 1,
    sensitivity: 1,
    landmarksMask: 0,
    flags: 0,
    vehicleKind: 0,
    vehicleX: 0,
    vehicleZ: 0,
    vehicleYaw: 0,
    vehicleId: -1,
    timeOfDay: 15.5,
    fxMask: 31,
    atmosphere: 0,
    showFps: 0,
    volume: 0,
  };
}

export function metaToArray(meta: SaveMeta): Float32Array {
  const arr = new Float32Array(SAVE_FIELD_COUNT);
  arr[0] = meta.version;
  arr[1] = meta.mapIndex;
  arr[2] = meta.playtimeSeconds;
  arr[3] = meta.playerX;
  arr[4] = meta.playerZ;
  arr[5] = meta.playerYaw;
  arr[6] = meta.camYaw;
  arr[7] = meta.camPitch;
  arr[8] = meta.camDist;
  arr[9] = meta.quality;
  arr[10] = meta.audio;
  arr[11] = meta.sensitivity;
  arr[12] = meta.landmarksMask;
  arr[13] = meta.flags;
  arr[14] = meta.vehicleKind;
  arr[15] = meta.vehicleX;
  arr[16] = meta.vehicleZ;
  arr[17] = meta.vehicleYaw;
  arr[18] = meta.vehicleId;
  arr[19] = meta.timeOfDay;
  arr[20] = meta.fxMask;
  arr[21] = meta.atmosphere;
  arr[22] = meta.showFps;
  arr[23] = meta.volume;
  return arr;
}

export function arrayToMeta(arr: Float32Array): SaveMeta | null {
  if (arr.length < 24) return null;
  const m: SaveMeta = {
    version: arr[0],
    mapIndex: arr[1] | 0,
    playtimeSeconds: arr[2],
    playerX: arr[3],
    playerZ: arr[4],
    playerYaw: arr[5],
    camYaw: arr[6],
    camPitch: arr[7],
    camDist: arr[8],
    quality: arr[9],
    audio: arr[10],
    sensitivity: arr[11],
    landmarksMask: arr[12] | 0,
    flags: arr[13] | 0,
    vehicleKind: arr[14] | 0,
    vehicleX: arr[15],
    vehicleZ: arr[16],
    vehicleYaw: arr[17],
    vehicleId: arr[18] | 0,
    timeOfDay: arr[19],
    fxMask: arr[20] | 0,
    atmosphere: arr[21] | 0,
    showFps: arr[22],
    volume: arr[23],
  };
  if (m.version !== SAVE_VERSION) return null;
  // Sanity checks defend against truncated/garbled blobs.
  if (!Number.isFinite(m.playerX) || !Number.isFinite(m.playerZ)) return null;
  if (Math.abs(m.playerX) > 20000 || Math.abs(m.playerZ) > 20000) return null;
  return m;
}

function summaryOf(meta: SaveMeta, sizeBytes: number, updatedAt: number): SaveSummary {
  return {
    exists: true,
    mapId: 'patna',
    landmarksFound: popcount(meta.landmarksMask & ((1 << LANDMARK_TOTAL) - 1)),
    landmarksTotal: LANDMARK_TOTAL,
    playtimeSeconds: meta.playtimeSeconds,
    updatedAt,
    sizeBytes,
  };
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('no indexedDB'));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(DB_STORE)) req.result.createObjectStore(DB_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('idb open failed'));
  });
}

async function idbGet<T>(key: string): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, 'readonly');
    const req = tx.objectStore(DB_STORE).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => db.close();
  });
}

async function idbSet(key: string, value: unknown): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, 'readwrite');
    tx.objectStore(DB_STORE).put(value, key);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => reject(tx.error);
  });
}

async function idbDelete(key: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, 'readwrite');
    tx.objectStore(DB_STORE).delete(key);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * Browser-local save storage. Full journey state is a compact Rust-encoded blob in
 * IndexedDB (tiny localStorage mirror as fallback); preferences live in localStorage.
 */
export class SaveManager {
  private core: SimCore | null = null;
  private idbOk = true;
  private lastBlob: Uint8Array | null = null;
  lastSaveSize = 0;

  constructor(core: SimCore | null = null) {
    this.core = core;
  }

  setCore(core: SimCore): void {
    this.core = core;
  }

  get storageBackend(): 'IndexedDB' | 'localStorage' {
    return this.idbOk ? 'IndexedDB' : 'localStorage';
  }

  private async writeBlob(key: string, blob: Uint8Array): Promise<void> {
    if (this.idbOk) {
      try {
        await idbSet(key, blob.buffer.slice(blob.byteOffset, blob.byteOffset + blob.byteLength));
        return;
      } catch {
        this.idbOk = false;
      }
    }
    try {
      let bin = '';
      for (let i = 0; i < blob.length; i++) bin += String.fromCharCode(blob[i]);
      localStorage.setItem(key, btoa(bin));
    } catch (err) {
      console.warn('[save] unable to persist blob', err);
    }
  }

  private async readBlob(key: string): Promise<Uint8Array | null> {
    if (this.idbOk) {
      try {
        const val = await idbGet<ArrayBuffer | Uint8Array>(key);
        if (val) return val instanceof Uint8Array ? val : new Uint8Array(val);
        // Not in IDB — fall through to legacy localStorage mirror check.
      } catch {
        this.idbOk = false;
      }
    }
    try {
      const b64 = localStorage.getItem(key);
      if (!b64) return null;
      const bin = atob(b64);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    } catch {
      return null;
    }
  }

  async deleteSave(): Promise<void> {
    this.lastSaveSize = 0;
    this.lastBlob = null;
    try {
      if (this.idbOk) await idbDelete(SAVE_KEY);
    } catch {
      this.idbOk = false;
    }
    try {
      localStorage.removeItem(SAVE_KEY);
      localStorage.removeItem(LS_SAVE_KEY);
    } catch {
      /* ignore */
    }
  }

  private decode(blob: Uint8Array): SaveMeta | null {
    if (!this.core) return null;
    try {
      const arr = this.core.decodeSave(blob);
      return arrayToMeta(arr);
    } catch {
      return null;
    }
  }

  /** Reads + validates the stored journey. Corrupt blobs are treated as "no save". */
  async load(): Promise<{ meta: SaveMeta; summary: SaveSummary } | null> {
    const blob = await this.readBlob(SAVE_KEY);
    if (blob) {
      const meta = this.decode(blob);
      if (meta) {
        this.lastBlob = blob;
        this.lastSaveSize = blob.length;
        const ts = await this.lastUpdated();
        return { meta, summary: summaryOf(meta, blob.length, ts) };
      }
    }
    // Corrupt or absent in IDB: if a localStorage mirror exists, try that.
    return null;
  }

  private async lastUpdated(): Promise<number> {
    try {
      const prefs = this.loadPrefs();
      return prefs.lastSavedAt ?? Date.now();
    } catch {
      return Date.now();
    }
  }

  async write(meta: SaveMeta): Promise<{ sizeBytes: number; summary: SaveSummary } | null> {
    if (!this.core) return null;
    const arr = metaToArray(meta);
    let blob: Uint8Array;
    try {
      blob = this.core.encodeSave(arr);
    } catch (err) {
      console.warn('[save] encode failed', err);
      return null;
    }
    if (!blob || blob.length < 8) return null;
    await this.writeBlob(SAVE_KEY, blob);
    this.lastBlob = blob;
    this.lastSaveSize = blob.length;
    const now = Date.now();
    const prefs = this.loadPrefs();
    this.savePrefs({ ...prefs, lastSavedAt: now });
    return { sizeBytes: blob.length, summary: summaryOf(meta, blob.length, now) };
  }

  // ------------------------------ preferences ------------------------------

  loadPrefs(): Partial<UserSettings> & { lastSavedAt?: number; seenIntro?: boolean } {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return typeof parsed === 'object' && parsed ? parsed : {};
    } catch {
      return {};
    }
  }

  savePrefs(prefs: Partial<UserSettings> & { lastSavedAt?: number; seenIntro?: boolean }): void {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      /* storage may be full or blocked */
    }
  }

  loadSettings(): UserSettings {
    const p = this.loadPrefs();
    return {
      ...DEFAULT_SETTINGS,
      ...p,
      quality: QUALITY_BY_INDEX[QUALITY_INDEX[(p.quality as QualitySetting) ?? 'auto']] ?? 'auto',
      sensitivity: clampSens(p.sensitivity ?? 1),
    };
  }

  saveSettings(s: UserSettings): void {
    const p = this.loadPrefs();
    this.savePrefs({ ...p, ...s });
  }
}

/** Human friendly KB string for the HUD storage indicator. */
export function formatStorage(sizeBytes: number): string {
  if (sizeBytes <= 0) return '0.0 KB';
  const kb = sizeBytes / 1024;
  return `${kb < 0.1 ? kb.toFixed(2) : kb.toFixed(1)} KB`;
}
