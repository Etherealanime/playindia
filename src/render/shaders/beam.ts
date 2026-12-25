import { AdditiveBlending, Color, DoubleSide, ShaderMaterial, Vector3 } from 'three';
import { NOISE_GLSL } from './noise.glsl';
import { U } from '../uniforms';

/**
 * Lightweight fake-volumetric shader used for:
 *  - golden-hour god-ray shafts between Patna's buildings and trees (uEdgeMode = 1)
 *  - headlight cones & street-lamp cones at dusk/night (uEdgeMode = 0)
 * Additive, depth-tested but not depth-writing: no full-screen ray marching.
 */
export const beamVertex = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorld;
varying vec3 vNormalW;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const beamFragment = /* glsl */ `
precision highp float;
uniform vec3 uColor;
uniform float uIntensity;
uniform float uEdgeMode;
uniform float uTime;
uniform float uSpeed;
varying vec2 vUv;
varying vec3 vWorld;
varying vec3 vNormalW;
${NOISE_GLSL}
void main() {
  float along = vUv.y;
  float edge = 1.0;
  if (uEdgeMode > 0.5) {
    edge = smoothstep(0.0, 0.34, vUv.x) * smoothstep(1.0, 0.66, vUv.x);
  }
  float fade = smoothstep(0.0, 0.09, along) * (1.0 - smoothstep(0.34, 1.0, along));
  float n = kh_fbm(vec2(vUv.x * 3.4 + along * 1.3, along * 4.2 - uTime * uSpeed));
  float streaks = 0.42 + 0.58 * smoothstep(0.3, 0.82, n);
  vec3 V = normalize(cameraPosition - vWorld);
  float facing = abs(dot(normalize(vNormalW), V));
  float a = edge * fade * streaks * uIntensity;
  if (uEdgeMode < 0.5) {
    a *= 0.22 + 0.78 * pow(1.0 - clamp(1.0 - facing, 0.0, 1.0), 1.4);
    a *= 1.0 - smoothstep(0.72, 1.0, along);
  }
  gl_FragColor = vec4(uColor * a, a);
}
`;

export function createBeamMaterial(opts: { color?: string; intensity?: number; edgeMode?: boolean; speed?: number } = {}): ShaderMaterial {
  const mat = new ShaderMaterial({
    name: 'KheloBeam',
    uniforms: {
      uColor: { value: new Color(opts.color ?? '#ffd9a0') },
      uIntensity: { value: opts.intensity ?? 0.5 },
      uEdgeMode: { value: opts.edgeMode === false ? 0 : 1 },
      uTime: U.uTime,
      uSpeed: { value: opts.speed ?? 0.25 },
    },
    vertexShader: beamVertex,
    fragmentShader: beamFragment,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    side: DoubleSide,
    fog: false,
  });
  return mat;
}

/** Soft additive cone (unit geometry: origin at narrow end, +Z forward, height 1, base radius 1). */
export function createHeadlightMaterial(opts: { color?: string; intensity?: number } = {}): ShaderMaterial {
  return createBeamMaterial({ color: opts.color ?? '#fff1c9', intensity: opts.intensity ?? 0.55, edgeMode: false, speed: 0.6 });
}

export const BEAM_AXIS = new Vector3(0, 1, 0);
