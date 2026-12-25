import { BackSide, Color, ShaderMaterial } from 'three';
import { NOISE_GLSL } from './noise.glsl';
import { U } from '../uniforms';

export const skyVertex = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = (modelMatrix * vec4(position, 1.0)).xyz - cameraPosition;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const skyFragment = /* glsl */ `
precision highp float;
uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform vec3 uSkyTop;
uniform vec3 uSkyHorizon;
uniform vec3 uSkyGround;
uniform vec3 uSunColor;
uniform float uTime;
uniform float uNight;
uniform float uGolden;
varying vec3 vDir;
${NOISE_GLSL}

void main() {
  vec3 d = normalize(vDir);
  float h = max(d.y, 0.0);
  vec3 col = mix(uSkyHorizon, uSkyTop, pow(h, 0.42));
  if (d.y < 0.0) {
    col = mix(uSkyHorizon, uSkyGround, clamp(-d.y * 4.0, 0.0, 1.0));
  }

  // Warm haze band hugging the horizon.
  float haze = exp(-abs(d.y) * 9.0);
  col += uSunColor * haze * 0.12 * (1.0 - uNight * 0.7);

  // Sun disc + broad Mie halo (hazy Patna afternoon).
  float sd = max(dot(d, uSunDir), 0.0);
  float sunUp = smoothstep(-0.12, 0.04, uSunDir.y);
  col += uSunColor * (pow(sd, 520.0) * 16.0 + pow(sd, 42.0) * 0.55 + pow(sd, 5.0) * 0.16) * sunUp * (1.0 - uNight * 0.85);

  // Golden-hour side glow.
  col += uSunColor * pow(sd, 2.0) * 0.16 * uGolden * (1.0 - uNight * 0.6);

  // Layered fbm cloud deck drifting slowly.
  float cy = max(d.y + 0.075, 0.022);
  vec2 cuv = d.xz / cy * 0.5 + vec2(uTime * 0.0045, uTime * 0.0022);
  float base = kh_fbm(cuv * 1.35);
  float detail = kh_fbm(cuv * 3.3 + base * 1.8 + 2.0);
  float c = smoothstep(0.50, 0.83, base * 0.72 + detail * 0.38);
  float cover = c * smoothstep(0.0, 0.11, d.y);
  vec3 cloudLit = mix(vec3(1.0, 0.955, 0.88), uSkyHorizon * 1.08, 0.3);
  cloudLit += uSunColor * pow(sd, 3.0) * (0.5 + uGolden * 1.25) * (1.0 - uNight);
  vec3 cloudDark = mix(vec3(0.62, 0.64, 0.7), vec3(0.06, 0.085, 0.15), uNight);
  float thickness = smoothstep(0.55, 1.0, base + detail * 0.4);
  vec3 cloudCol = mix(cloudLit, cloudDark, thickness * 0.62 * (1.0 - uGolden * 0.35));
  col = mix(col, cloudCol, cover * 0.78);

  // Stars — only on clear night patches.
  if (d.y > 0.0) {
    vec2 st = d.xz / (d.y + 0.35) * 150.0;
    vec2 id = floor(st);
    float pick = kh_hash21(id);
    float star = step(0.9935, pick) * smoothstep(0.62, 0.02, length(fract(st) - 0.5));
    float twinkle = 0.65 + 0.35 * sin(uTime * 2.2 + pick * 90.0);
    col += vec3(0.85, 0.92, 1.0) * star * twinkle * uNight * 1.4 * (1.0 - cover);
  }

  // Moon disc opposite the sun.
  float md = max(dot(d, uMoonDir), 0.0);
  col += vec3(0.84, 0.9, 1.0) * (smoothstep(0.99962, 0.99982, md) * 2.4 + pow(md, 90.0) * 0.16) * uNight;

  gl_FragColor = vec4(max(col, 0.0), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function createSkyMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uSunDir: U.uSunDir,
      uMoonDir: U.uMoonDir,
      uSkyTop: U.uSkyTop,
      uSkyHorizon: U.uSkyHorizon,
      uSkyGround: U.uSkyGround,
      uSunColor: U.uSunColor,
      uTime: U.uTime,
      uNight: U.uNight,
      uGolden: U.uGolden,
    },
    vertexShader: skyVertex,
    fragmentShader: skyFragment,
    side: BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    toneMapped: true,
    name: 'KheloSky',
  });
}

export const SKY_FALLBACK_COLOR = new Color('#9fb9cf');
