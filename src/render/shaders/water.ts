import { Color, ShaderMaterial } from 'three';
import { NOISE_GLSL } from './noise.glsl';
import { U } from '../uniforms';

/**
 * Ganga river shader.
 *  - multi-layered animated wave ripples (extra octaves when Water Detail is on)
 *  - perturbed normals from finite differences of the wave field
 *  - Fresnel sky/sun reflection
 *  - shallow-to-deep murky river colour gradient driven by the mesh's depth UV
 *  - lapping shoreline foam near v=0 (the bank edge)
 *  - warm specular sun glitter, strongest in golden hour
 */
export const waterVertex = /* glsl */ `
varying vec3 vWorld;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const waterFragment = /* glsl */ `
precision highp float;
uniform float uTime;
uniform float uNight;
uniform float uGolden;
uniform float uWaterDetail;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyTop;
uniform vec3 uSkyHorizon;
uniform vec3 uFogColor;
uniform float uFogDensity;
varying vec3 vWorld;
varying vec2 vUv;
${NOISE_GLSL}

float waveHeight(vec2 p, float t) {
  float h = 0.0;
  h += sin(p.x * 0.17 + p.y * 0.11 + t * 0.85) * 0.55;
  h += sin(p.x * 0.39 - p.y * 0.27 + t * 1.35) * 0.26;
  h += (kh_noise(p * 0.55 + vec2(t * 0.11, -t * 0.085)) - 0.5) * 1.15;
  if (uWaterDetail > 0.5) {
    h += sin(p.x * 1.15 + p.y * 0.82 + t * 2.1) * 0.12;
    h += (kh_noise(p * 1.85 + vec2(-t * 0.24, t * 0.19)) - 0.5) * 0.42;
    h += (kh_noise(p * 4.6 + vec2(t * 0.5, t * 0.31)) - 0.5) * 0.16;
  }
  return h;
}

void main() {
  vec2 p = vWorld.xz;
  float t = uTime;
  float e = 0.6;
  float h0 = waveHeight(p, t);
  float hx = waveHeight(p + vec2(e, 0.0), t);
  float hz = waveHeight(p + vec2(0.0, e), t);
  float depth = clamp(vUv.y, 0.0, 1.0);
  float amp = mix(0.62, 0.28, smoothstep(0.0, 0.4, depth));
  vec3 n = normalize(vec3((h0 - hx) * amp * 1.15, 1.0, (h0 - hz) * amp * 1.15));

  vec3 viewVec = cameraPosition - vWorld;
  float dist = length(viewVec);
  vec3 viewDir = viewVec / max(dist, 0.001);
  float ndv = max(dot(n, viewDir), 0.0);
  float fres = mix(0.045, 0.82, pow(1.0 - ndv, 4.2));

  vec3 refl = reflect(-viewDir, n);
  float ry = clamp(refl.y, 0.0, 1.0);
  vec3 skyRef = mix(uSkyHorizon, uSkyTop, pow(ry, 0.48));
  skyRef += uSunColor * pow(max(dot(n, normalize(uSunDir + viewDir)), 0.0), 6.0) * 0.22 * smoothstep(-0.05, 0.1, uSunDir.y);

  // Murky Ganga body colour, shallow (bank) → deep channel.
  float turb = kh_fbm(p * 0.065 + vec2(t * 0.02, -t * 0.013));
  float fine = kh_fbm(p * 0.23 + vec2(-t * 0.05, t * 0.04));
  vec3 shallow = mix(vec3(0.40, 0.37, 0.25), vec3(0.16, 0.19, 0.2), uNight);
  vec3 midC = mix(vec3(0.22, 0.27, 0.21), vec3(0.055, 0.085, 0.11), uNight);
  vec3 deepC = mix(vec3(0.115, 0.165, 0.155), vec3(0.028, 0.05, 0.085), uNight);
  vec3 body = mix(shallow, midC, smoothstep(0.0, 0.30, depth + (turb - 0.5) * 0.22));
  body = mix(body, deepC, smoothstep(0.26, 0.92, depth + (fine - 0.5) * 0.12));
  body += vec3(0.055, 0.05, 0.03) * (fine - 0.5) * (1.0 - uNight * 0.55);

  vec3 col = mix(body, skyRef * mix(1.0, 0.3, uNight), fres);

  // Sun glitter & soft specular.
  vec3 hv = normalize(uSunDir + viewDir);
  float ndh = max(dot(n, hv), 0.0);
  float sunUp = smoothstep(-0.08, 0.08, uSunDir.y);
  float spec = pow(ndh, 260.0) * 7.0 + pow(ndh, 46.0) * 0.5 + pow(ndh, 12.0) * 0.1;
  col += uSunColor * spec * sunUp * mix(1.0, 1.7, uGolden);
  // Cool moon glitter at night.
  vec3 mh = normalize(vec3(-uSunDir.x, 0.6, -uSunDir.z) + viewDir);
  col += vec3(0.6, 0.72, 0.95) * pow(max(dot(n, mh), 0.0), 90.0) * 0.55 * uNight;

  // Shoreline foam lapping at the bank (vUv.y → 0 at water's edge).
  float lap = kh_noise(p * 0.7 + vec2(t * 0.42, 0.0)) * 0.05 + 0.02;
  float shore = 1.0 - smoothstep(0.0, 0.085 + lap, vUv.y);
  float foamTex = kh_noise(p * 2.3 + vec2(t * 0.6, t * 0.35));
  float foam = shore * (0.35 + 0.65 * smoothstep(0.25, 0.8, foamTex));
  float foamBand = (1.0 - smoothstep(0.07 + lap, 0.13 + lap, vUv.y)) * 0.22 * smoothstep(0.45, 0.85, foamTex + sin(t * 0.8 + p.x * 0.12) * 0.2);
  foam = clamp((foam + foamBand) * (0.55 + 0.45 * uWaterDetail), 0.0, 0.9);
  vec3 foamCol = mix(vec3(0.9, 0.87, 0.78), vec3(0.24, 0.3, 0.42), uNight);
  col = mix(col, foamCol, foam);

  // Atmospheric fog matching the scene FogExp2.
  float fog = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
  col = mix(col, uFogColor, clamp(fog, 0.0, 1.0));

  gl_FragColor = vec4(max(col, 0.0), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function createWaterMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    name: 'KheloGangaWater',
    uniforms: {
      uTime: U.uTime,
      uNight: U.uNight,
      uGolden: U.uGolden,
      uWaterDetail: U.uWaterDetail,
      uSunDir: U.uSunDir,
      uSunColor: U.uSunColor,
      uSkyTop: U.uSkyTop,
      uSkyHorizon: U.uSkyHorizon,
      uFogColor: U.uFogColor,
      uFogDensity: U.uFogDensity,
      uTint: { value: new Color('#ffffff') },
    },
    vertexShader: waterVertex,
    fragmentShader: waterFragment,
    fog: false,
  });
}

/** Small pond material — calm, cheaper, still animated. */
export function createPondMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    name: 'KheloPondWater',
    uniforms: {
      uTime: U.uTime,
      uNight: U.uNight,
      uGolden: U.uGolden,
      uSunDir: U.uSunDir,
      uSunColor: U.uSunColor,
      uSkyTop: U.uSkyTop,
      uSkyHorizon: U.uSkyHorizon,
      uFogColor: U.uFogColor,
      uFogDensity: U.uFogDensity,
    },
    vertexShader: waterVertex,
    fragmentShader: /* glsl */ `
precision highp float;
uniform float uTime;
uniform float uNight;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyTop;
uniform vec3 uSkyHorizon;
uniform vec3 uFogColor;
uniform float uFogDensity;
varying vec3 vWorld;
varying vec2 vUv;
${NOISE_GLSL}
void main() {
  vec2 p = vWorld.xz;
  float r1 = kh_noise(p * 1.7 + vec2(uTime * 0.25, 0.0));
  float r2 = kh_noise(p * 1.7 + vec2(-uTime * 0.2, 0.3));
  vec3 n = normalize(vec3((r1 - 0.5) * 0.28, 1.0, (r2 - 0.5) * 0.28));
  vec3 V = normalize(cameraPosition - vWorld);
  float fres = mix(0.06, 0.7, pow(1.0 - max(dot(n, V), 0.0), 4.0));
  vec3 refl = reflect(-V, n);
  vec3 sky = mix(uSkyHorizon, uSkyTop, pow(clamp(refl.y, 0.0, 1.0), 0.5));
  vec3 body = mix(vec3(0.16, 0.24, 0.2), vec3(0.04, 0.07, 0.1), uNight);
  vec3 col = mix(body, sky * mix(1.0, 0.3, uNight), fres);
  col += uSunColor * pow(max(dot(n, normalize(uSunDir + V)), 0.0), 120.0) * 2.0 * smoothstep(-0.05, 0.1, uSunDir.y);
  float dist = length(cameraPosition - vWorld);
  float fog = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
  gl_FragColor = vec4(mix(col, uFogColor, clamp(fog, 0.0, 1.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`,
    fog: false,
  });
}
