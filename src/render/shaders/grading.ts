/**
 * Lightweight colour-grading pass (runs before OutputPass so ACES Filmic tone
 * mapping still applies): split-toned shadows/highlights, balanced contrast,
 * gentle saturation, subtle warmth, vignette and a whisper of grain.
 */
export const ColorGradingShader = {
  name: 'KheloColorGrading',
  uniforms: {
    tDiffuse: { value: null as unknown },
    uTime: { value: 0 },
    uWarmth: { value: 1.0 },
    uContrast: { value: 1.06 },
    uSaturation: { value: 1.08 },
    uVignette: { value: 0.34 },
    uShadowTint: { value: [0.93, 0.98, 1.06] },
    uHighlightTint: { value: [1.07, 1.0, 0.9] },
    uGrain: { value: 0.014 },
    uLift: { value: 0.01 },
  },
  vertexShader: /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`,
  fragmentShader: /* glsl */ `
precision highp float;
uniform sampler2D tDiffuse;
uniform float uTime;
uniform float uWarmth;
uniform float uContrast;
uniform float uSaturation;
uniform float uVignette;
uniform float uGrain;
uniform float uLift;
uniform vec3 uShadowTint;
uniform vec3 uHighlightTint;
varying vec2 vUv;

void main() {
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  c = max(c, vec3(0.0));
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));

  // Split-toning: cool off the shadows, warm the highlights.
  float shadowW = smoothstep(0.32, 0.0, l);
  float highW = smoothstep(0.22, 0.95, l);
  c = mix(c, c * uShadowTint, shadowW * 0.42);
  c = mix(c, c * uHighlightTint, highW * 0.46);

  // Saturation against luminance.
  float l2 = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l2), c, uSaturation);

  // Contrast pivoted on linear mid-grey (0.18).
  c = max(vec3(0.0), (c - 0.18) * uContrast + 0.18);

  // Warm lift.
  c += uWarmth * vec3(0.012, 0.005, -0.006) * (0.45 + l);
  c += uLift * vec3(1.0, 0.9, 0.8);

  // Vignette.
  vec2 q = vUv - 0.5;
  float vig = smoothstep(0.92, 0.3, length(q * vec2(1.12, 1.0)) * 1.18);
  c *= mix(1.0, vig, uVignette);

  // Fine grain (breaks up gradient banding without costing anything).
  float g = fract(sin(dot(vUv * vec2(1837.0, 977.0) + fract(uTime), vec2(12.9898, 78.233))) * 43758.5453);
  c += (g - 0.5) * uGrain;

  gl_FragColor = vec4(max(c, 0.0), 1.0);
}
`,
};
