export interface SaveSummary {
  exists: boolean;
  mapId: string;
  landmarksFound: number;
  landmarksTotal: number;
  playtimeSeconds: number;
  updatedAt: number;
  sizeBytes: number;
}

export const EMPTY_SAVE_SUMMARY: SaveSummary = {
  exists: false,
  mapId: 'patna',
  landmarksFound: 0,
  landmarksTotal: 10,
  playtimeSeconds: 0,
  updatedAt: 0,
  sizeBytes: 0,
};

export type QualitySetting = 'auto' | 'low' | 'balanced' | 'high';
export type AtmosphereSetting = 'cycle' | 'afternoon' | 'golden' | 'dusk' | 'night';

export interface GraphicsSettings {
  quality: QualitySetting;
  waterDetail: boolean;
  volumetric: boolean;
  particles: boolean;
  shadows: boolean;
  bloomGrading: boolean;
  atmosphere: AtmosphereSetting;
}

export interface UserSettings extends GraphicsSettings {
  sensitivity: number;
  audio: boolean;
  showFps: boolean;
}

export const DEFAULT_SETTINGS: UserSettings = {
  quality: 'auto',
  waterDetail: true,
  volumetric: true,
  particles: true,
  shadows: true,
  bloomGrading: true,
  atmosphere: 'cycle',
  sensitivity: 1.0,
  audio: true,
  showFps: false,
};

/** Fields stored inside the compact Rust-coded save blob. */
export interface SaveMeta {
  version: number;
  mapIndex: number;
  playtimeSeconds: number;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  camYaw: number;
  camPitch: number;
  camDist: number;
  quality: number;
  audio: number;
  sensitivity: number;
  landmarksMask: number;
  flags: number;
  vehicleKind: number;
  vehicleX: number;
  vehicleZ: number;
  vehicleYaw: number;
  vehicleId: number;
  timeOfDay: number;
  fxMask: number;
  atmosphere: number;
  showFps: number;
  volume: number;
}

export const SAVE_FIELD_COUNT = 24;
export const SAVE_VERSION = 2;
