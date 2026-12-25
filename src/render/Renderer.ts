import {
  ACESFilmicToneMapping,
  BasicShadowMap,
  PCFSoftShadowMap,
  SRGBColorSpace,
  WebGLRenderer,
} from 'three';
import type { QualitySetting } from '../save/types';

export type EffectiveQuality = 'low' | 'balanced' | 'high';

export interface QualityProfile {
  name: EffectiveQuality;
  label: string;
  /** Max devicePixelRatio (dynamic resolution scales below this). */
  pixelRatioCap: number;
  minPixelRatio: number;
  antialias: boolean;
  shadowMapSize: number;
  shadowExtent: number;
  /** Chunk streaming radii in metres handed to the Rust LOD selector. */
  near: number;
  mid: number;
  far: number;
  trafficCount: number;
  pedCount: number;
  particleScale: number;
  grassDensity: number;
  foliageScale: number;
  postAllowed: boolean;
  waterDetail: boolean;
}

export const PROFILES: Record<EffectiveQuality, QualityProfile> = {
  low: {
    name: 'low',
    label: 'Low / Mobile',
    pixelRatioCap: 1.0,
    minPixelRatio: 0.62,
    antialias: false,
    shadowMapSize: 512,
    shadowExtent: 44,
    near: 140,
    mid: 340,
    far: 660,
    trafficCount: 32,
    pedCount: 40,
    particleScale: 0.45,
    grassDensity: 0,
    foliageScale: 0.72,
    postAllowed: false,
    waterDetail: false,
  },
  balanced: {
    name: 'balanced',
    label: 'Balanced',
    pixelRatioCap: 1.5,
    minPixelRatio: 0.7,
    antialias: true,
    shadowMapSize: 1024,
    shadowExtent: 56,
    near: 172,
    mid: 400,
    far: 820,
    trafficCount: 58,
    pedCount: 66,
    particleScale: 0.8,
    grassDensity: 0.55,
    foliageScale: 1.0,
    postAllowed: true,
    waterDetail: true,
  },
  high: {
    name: 'high',
    label: 'High',
    pixelRatioCap: 2.0,
    minPixelRatio: 0.8,
    antialias: true,
    shadowMapSize: 2048,
    shadowExtent: 68,
    near: 196,
    mid: 456,
    far: 920,
    trafficCount: 78,
    pedCount: 92,
    particleScale: 1.15,
    grassDensity: 1.0,
    foliageScale: 1.15,
    postAllowed: true,
    waterDetail: true,
  },
};

export function detectMobileLike(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const touch = (navigator.maxTouchPoints ?? 0) > 1;
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const mobileUa = /Android|iPhone|iPad|iPod|Mobile|Silk|Kindle/i.test(ua);
  return mobileUa || (touch && coarse);
}

/** Resolves a user setting ('auto' or explicit) into a concrete quality profile. */
export function resolveQuality(setting: QualitySetting): { profile: QualityProfile; auto: boolean } {
  if (setting !== 'auto') return { profile: PROFILES[setting], auto: false };
  const mobile = detectMobileLike();
  if (mobile) return { profile: PROFILES.low, auto: true };
  // Modest desktops (few cores / low memory) start at Low too.
  const nav = navigator as Navigator & { deviceMemory?: number };
  if ((nav.hardwareConcurrency && nav.hardwareConcurrency <= 4) || (nav.deviceMemory && nav.deviceMemory <= 4)) {
    return { profile: PROFILES.low, auto: true };
  }
  return { profile: PROFILES.balanced, auto: true };
}

/** Creates the WebGL2 renderer with ACES Filmic tone mapping + soft shadow maps. */
export function createRenderer(canvas: HTMLCanvasElement, profile: QualityProfile): WebGLRenderer {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: profile.antialias,
    alpha: false,
    stencil: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = profile.name === 'low' ? BasicShadowMap : PCFSoftShadowMap;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, profile.pixelRatioCap));
  renderer.info.autoReset = true;
  return renderer;
}
