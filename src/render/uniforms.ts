import { Color, Vector2, Vector3 } from 'three';

/**
 * Shared live uniforms. Every custom shader (sky, Ganga water, cloth wind,
 * foliage sway, volumetric beams, particles) references these same objects, so
 * the Atmosphere + game loop drive the entire world through a handful of writes.
 */
export const U = {
  uTime: { value: 0 },
  uNight: { value: 0 },
  uGolden: { value: 0.55 },
  uSunDir: { value: new Vector3(0.4, 0.72, 0.45).normalize() },
  uMoonDir: { value: new Vector3(-0.35, 0.58, -0.45).normalize() },
  uSunColor: { value: new Color('#fff0d2') },
  uSkyTop: { value: new Color('#5c8fc0') },
  uSkyHorizon: { value: new Color('#f5d8b4') },
  uSkyGround: { value: new Color('#d8bf9f') },
  uFogColor: { value: new Color('#f1d6b5') },
  uFogDensity: { value: 0.00086 },
  uWind: { value: new Vector2(0.87, 0.3) },
  uWaterDetail: { value: 1 },
  uExposure: { value: 1.0 },
};

export type SharedUniforms = typeof U;
