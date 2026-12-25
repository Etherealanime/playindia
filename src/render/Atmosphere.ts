import {
  Color,
  DirectionalLight,
  FogExp2,
  HemisphereLight,
  Mesh,
  PCFSoftShadowMap,
  BasicShadowMap,
  Scene,
  SphereGeometry,
  Vector3,
  type Camera,
  type WebGLRenderer,
} from 'three';
import type { AtmosphereSetting } from '../save/types';
import { U } from './uniforms';
import { createSkyMaterial } from './shaders/sky';
import type { EffectiveQuality } from './Renderer';

interface SkyKey {
  e: number;
  top: string;
  hor: string;
  fog: string;
  sun: string;
  sunI: number;
  hemiSky: string;
  hemiGround: string;
  hemiI: number;
  fogD: number;
  exposure: number;
  cloud?: number;
}

/**
 * Lighting/atmosphere keyframes indexed by sun elevation (sunDir.y).
 * Ordered from high noon → night so we can interpolate linearly between keys.
 */
const KEYS: SkyKey[] = [
  { e: 0.95, top: '#3d76b3', hor: '#b9d4e6', fog: '#c5d8e2', sun: '#fff5e0', sunI: 3.1, hemiSky: '#d3e6f7', hemiGround: '#9b8970', hemiI: 0.72, fogD: 0.00072, exposure: 0.98 },
  { e: 0.5, top: '#4c84bd', hor: '#e4d6bd', fog: '#e5d3ba', sun: '#ffeac6', sunI: 2.95, hemiSky: '#cfe1f3', hemiGround: '#9c8970', hemiI: 0.68, fogD: 0.0008, exposure: 1.0 },
  { e: 0.26, top: '#4d7fb3', hor: '#f2c592', fog: '#f0c493', sun: '#ffd392', sunI: 2.7, hemiSky: '#c6d9ee', hemiGround: '#a58a6c', hemiI: 0.6, fogD: 0.0009, exposure: 1.02 },
  { e: 0.12, top: '#44699e', hor: '#f4a567', fog: '#eea06c', sun: '#ffa65f', sunI: 2.35, hemiSky: '#b4c5e3', hemiGround: '#a87e62', hemiI: 0.52, fogD: 0.001, exposure: 1.04 },
  { e: 0.03, top: '#36518a', hor: '#e0785a', fog: '#d07865', sun: '#ff8453', sunI: 1.75, hemiSky: '#9aa8d3', hemiGround: '#946a5e', hemiI: 0.44, fogD: 0.00105, exposure: 1.06 },
  { e: -0.06, top: '#263a6f', hor: '#a2576a', fog: '#87536b', sun: '#e06a60', sunI: 0.85, hemiSky: '#7d8fc4', hemiGround: '#6f5663', hemiI: 0.36, fogD: 0.00105, exposure: 1.08 },
  { e: -0.16, top: '#16234b', hor: '#4e4468', fog: '#3f3f5f', sun: '#8f84c4', sunI: 0.42, hemiSky: '#5a6ca8', hemiGround: '#3d3a4c', hemiI: 0.3, fogD: 0.001, exposure: 1.1 },
  { e: -0.5, top: '#080d20', hor: '#1a2340', fog: '#161d36', sun: '#5e73b4', sunI: 0.34, hemiSky: '#3b4a7c', hemiGround: '#1d2033', hemiI: 0.26, fogD: 0.00095, exposure: 1.12 },
];

const PRESET_HOURS: Record<Exclude<AtmosphereSetting, 'cycle'>, number> = {
  afternoon: 15.2,
  golden: 17.55,
  dusk: 18.68,
  night: 21.4,
};

const colA = new Color();
const colB = new Color();
const tmpColor = new Color();

function lerpColor(target: Color, a: string, b: string, t: number): void {
  colA.set(a);
  colB.set(b);
  target.copy(colA).lerp(colB, t);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Sky dome, sun/moon directional light with a tight texel-snapped shadow frustum,
 * hemisphere light, fog, time-of-day cycling and the shared sky/water uniforms.
 */
export class Atmosphere {
  readonly sky: Mesh;
  readonly sun: DirectionalLight;
  readonly hemi: HemisphereLight;
  readonly fog: FogExp2;
  readonly scene: Scene;
  readonly lightDir = new Vector3(0.4, 0.7, 0.5);
  readonly sunDir = new Vector3(0, 1, 0);
  readonly moonDir = new Vector3(-0.4, 0.6, 0.2);

  hour = 15.2;
  preset: AtmosphereSetting = 'cycle';
  night = 0;
  golden = 0.5;
  exposure = 1;

  shadowExtent = 58;
  shadowSize = 1024;
  private shadowFocus = new Vector3();

  constructor(scene: Scene) {
    this.scene = scene;
    this.fog = new FogExp2(0xf0d5b3, 0.00085);
    scene.fog = this.fog;

    this.sky = new Mesh(new SphereGeometry(900, 32, 18), createSkyMaterial());
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -1000;
    this.sky.matrixAutoUpdate = true;
    scene.add(this.sky);

    this.sun = new DirectionalLight(0xfff0d2, 2.8);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 460;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.45;
    scene.add(this.sun);
    scene.add(this.sun.target);

    this.hemi = new HemisphereLight(0xcfe1f3, 0x9c8970, 0.65);
    scene.add(this.hemi);

    this.setHour(this.hour);
  }

  setPreset(preset: AtmosphereSetting, hourOverride?: number): void {
    this.preset = preset;
    if (hourOverride !== undefined && Number.isFinite(hourOverride)) {
      this.hour = ((hourOverride % 24) + 24) % 24;
    } else if (preset !== 'cycle') {
      this.hour = PRESET_HOURS[preset];
    }
  }

  setHour(hour: number): void {
    this.hour = ((hour % 24) + 24) % 24;
    // --- sun position from a stylised Patna daylight arc (sunrise 5:48, sunset 18:54)
    const angle = ((this.hour - 5.8) / 13.1) * Math.PI;
    this.sunDir.set(-Math.cos(angle), Math.sin(angle) * 0.72, 0.5 + 0.18 * Math.sin(angle)).normalize();
    const e = this.sunDir.y;

    // Ensure the arc stays mathematically continuous through the night by wrapping sin.
    const eAdj = e;
    this.moonDir.set(-this.sunDir.x * 0.82, 0.6 - eAdj * 0.12, -0.22 + this.sunDir.z * 0.3).normalize();
    U.uSunDir.value.copy(this.sunDir);
    U.uMoonDir.value.copy(this.moonDir);

    // --- interpolate keyframes on elevation
    let k0 = KEYS[KEYS.length - 1];
    let k1 = KEYS[KEYS.length - 1];
    if (eAdj >= KEYS[0].e) {
      k0 = k1 = KEYS[0];
    } else {
      for (let i = 0; i < KEYS.length - 1; i++) {
        if (eAdj <= KEYS[i].e && eAdj >= KEYS[i + 1].e) {
          k0 = KEYS[i];
          k1 = KEYS[i + 1];
          break;
        }
      }
    }
    const span = k0.e - k1.e;
    const t = span > 0.0001 ? (k0.e - eAdj) / span : 0;

    lerpColor(U.uSkyTop.value, k0.top, k1.top, t);
    lerpColor(U.uSkyHorizon.value, k0.hor, k1.hor, t);
    lerpColor(U.uFogColor.value, k0.fog, k1.fog, t);
    tmpColor.copy(U.uSkyHorizon.value).lerp(U.uSkyTop.value, 0.35).multiplyScalar(0.82);
    U.uSkyGround.value.copy(tmpColor);
    lerpColor(U.uSunColor.value, k0.sun, k1.sun, t);

    const sunI = k0.sunI + (k1.sunI - k0.sunI) * t;
    const hemiI = k0.hemiI + (k1.hemiI - k0.hemiI) * t;
    const fogD = k0.fogD + (k1.fogD - k0.fogD) * t;
    this.exposure = k0.exposure + (k1.exposure - k0.exposure) * t;

    this.night = 1 - smoothstep(-0.14, 0.1, eAdj);
    this.golden = Math.max(0, 1 - Math.abs(eAdj - 0.14) / 0.18);
    U.uNight.value = this.night;
    U.uGolden.value = this.golden;
    U.uFogDensity.value = fogD;
    this.fog.color.copy(U.uFogColor.value);
    this.fog.density = fogD;

    // --- light source: sun above the horizon, moon below
    const lightBlend = smoothstep(-0.08, 0.02, eAdj);
    this.lightDir.copy(this.moonDir).lerp(this.sunDir, lightBlend).normalize();
    lerpColor(tmpColor, k0.sun, k1.sun, t);
    // At night tint the moon light cool blue.
    if (lightBlend < 0.5) tmpColor.lerp(new Color('#8fa5dd'), 0.65);

    this.sun.color.copy(tmpColor);
    // Directional intensity: warm strong sun by day, soft moon by night.
    const energy = sunI * (0.42 + 0.58 * lightBlend) + (1 - lightBlend) * 0.34;
    this.sun.intensity = energy;
    this.hemi.intensity = hemiI;
    lerpColor(this.hemi.color, k0.hemiSky, k1.hemiSky, t);
    lerpColor(this.hemi.groundColor, k0.hemiGround, k1.hemiGround, t);

    this.updateSunTransform();
  }

  get isNightLike(): boolean {
    return this.night > 0.45;
  }

  /** Normalised hour within [0,24) for HUD clock. */
  get clock(): string {
    const h = Math.floor(this.hour);
    const m = Math.floor((this.hour - h) * 60);
    const ampm = h >= 12 ? 'PM' : 'AM';
    const hh = h % 12 === 0 ? 12 : h % 12;
    return `${hh}:${String(m).padStart(2, '0')} ${ampm}`;
  }

  /** Time-of-day label used in the HUD pill. */
  get phaseLabel(): string {
    const e = this.sunDir.y;
    if (e > 0.42) return 'Afternoon haze';
    if (e > 0.16) return 'Golden hour';
    if (e > -0.03) return 'Sunset';
    if (this.night > 0.7) return 'Night lights';
    return 'Dusk';
  }

  /** Advance the cycle clock (only when preset === 'cycle'). */
  tick(dt: number): void {
    if (this.preset === 'cycle') {
      const prev = this.hour;
      this.hour += dt * (24 / 480); // full day in 8 minutes
      if (this.hour >= 24) this.hour -= 24;
      // Skip through midnight→dawn slightly faster so players see mornings.
      if (this.hour > 23.6 || (this.hour < 5.2 && prev < 23.6 && prev >= 5.2)) {
        if (this.hour > 23.6) this.hour = 5.2;
      }
      this.setHour(this.hour);
    }
    // Gentle wind drift.
    const a = 0.34 + Math.sin(U.uTime.value * 0.043) * 0.22;
    U.uWind.value.set(Math.cos(a), Math.sin(a));
  }

  // -------------------------------------------------------------------------
  // Shadows
  // -------------------------------------------------------------------------
  applyShadowQuality(size: number, extent: number, quality: EffectiveQuality, enabled: boolean): void {
    this.shadowExtent = extent;
    const rendererChanged = this.shadowSize !== size;
    this.shadowSize = size;
    this.sun.castShadow = enabled;
    this.sun.shadow.mapSize.set(size, size);
    const cam = this.sun.shadow.camera;
    cam.left = -extent;
    cam.right = extent;
    cam.top = extent;
    cam.bottom = -extent;
    cam.near = 1;
    cam.far = 460;
    cam.updateProjectionMatrix();
    if (this.sun.shadow.map && rendererChanged) {
      this.sun.shadow.map.dispose();
      // Force three.js to recreate the render target at the new resolution.
      (this.sun.shadow as unknown as { map: null }).map = null;
    }
    void quality;
    this.sun.shadow.needsUpdate = true;
  }

  /** Tight, camera-following, texel-snapped shadow frustum (no shimmer). */
  setShadowFocus(x: number, z: number, fx: number, fz: number, renderer?: WebGLRenderer): void {
    if (!this.sun.castShadow) return;
    void renderer;
    const lead = 20;
    const cx = x + fx * lead;
    const cz = z + fz * lead;
    const extent = this.shadowExtent;
    const texel = (extent * 2) / this.shadowSize;
    const ld = this.lightDir;
    // Two axes perpendicular to light direction.
    const rx = -ld.z;
    const rz = ld.x;
    const rl = Math.hypot(rx, rz) || 1;
    const rxn = rx / rl;
    const rzn = rz / rl;
    // up = ld × right
    const ux = ld.y * rzn - ld.z * 0;
    const uy = ld.z * rxn - ld.x * rzn;
    const uz = ld.x * 0 - ld.y * rxn;
    let pr = cx * rxn + cz * rzn;
    let pu = cx * ux + cz * uz;
    pr = Math.round(pr / texel) * texel;
    pu = Math.round(pu / texel) * texel;
    const dr = pr - (cx * rxn + cz * rzn);
    const du = pu - (cx * ux + cz * uz);
    // Move focus in the light plane; vertical axis handled by light placement.
    const sx = cx + rxn * dr + ux * du;
    const sz = cz + rzn * dr + uz * du;
    const dist = 210;
    this.sun.position.set(sx + ld.x * dist, ld.y * dist, sz + ld.z * dist);
    this.sun.target.position.set(sx, 0, sz);
    this.sun.target.updateMatrixWorld();
  }

  private updateSunTransform(): void {
    const ld = this.lightDir;
    const dist = 210;
    const x = this.shadowFocus.x;
    const z = this.shadowFocus.z;
    this.sun.position.set(x + ld.x * dist, ld.y * dist, z + ld.z * dist);
    this.sun.target.position.set(x, 0, z);
    this.sun.target.updateMatrixWorld();
  }

  followCamera(camera: Camera): void {
    this.sky.position.copy(camera.position);
  }

  setShadowType(renderer: WebGLRenderer, quality: EffectiveQuality): void {
    renderer.shadowMap.type = quality === 'low' ? BasicShadowMap : PCFSoftShadowMap;
    renderer.shadowMap.needsUpdate = true;
  }
}
