/** Compact GLSL noise library shared by sky, Ganga water, beams and glass. */
export const NOISE_GLSL = /* glsl */ `
float kh_hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float kh_noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(kh_hash21(i), kh_hash21(i + vec2(1.0, 0.0)), u.x),
    mix(kh_hash21(i + vec2(0.0, 1.0)), kh_hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}
float kh_fbm(vec2 p) {
  float a = 0.5;
  float s = 0.0;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 4; i++) {
    s += a * kh_noise(p);
    p = m * p;
    a *= 0.5;
  }
  return s;
}
`;
