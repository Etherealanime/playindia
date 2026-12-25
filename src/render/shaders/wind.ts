import type { Material } from 'three';
import { U } from '../uniforms';

/**
 * Vertex-shader wind shared by cloth (laundry, banners, awnings, tricolour) and
 * foliage (instanced trees, shrubs, grass). Injected through `onBeforeCompile`
 * so we keep Three's lighting, fog, shadows and PBR pipeline for free.
 */
export interface WindMaterial extends Material {
  userData: { shader?: any; [k: string]: unknown };
}

/** Hanging laundry / banners: uv.y = 1 at the fixed attachment edge, uv.y = 0 at the loose hem. */
export function applyClothWind(material: WindMaterial, opts: { amp?: number; mode?: 'hang' | 'hoist' } = {}): void {
  const amp = opts.amp ?? 0.62;
  const mode = opts.mode ?? 'hang';
  const weightExpr = mode === 'hang' ? '(1.0 - uv.y)' : 'uv.x';
  material.onBeforeCompile = (shader: any) => {
    shader.uniforms.uTime = U.uTime;
    shader.uniforms.uWind = U.uWind;
    shader.uniforms.uClothAmp = { value: amp };
    material.userData.shader = shader;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
uniform float uTime;
uniform vec2 uWind;
uniform float uClothAmp;`,
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
{
  vec4 khWp = modelMatrix * vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    khWp = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
  #endif
  float khW = clamp(${weightExpr}, 0.0, 1.0);
  khW = khW * khW;
  float khT = uTime * 2.5 + khWp.x * 0.33 + khWp.z * 0.27;
  float khSwing = sin(khT + uv.x * 1.9 + khWp.y * 0.2) * 0.64 + sin(khT * 2.07 + khWp.z * 0.55) * 0.36;
  float khBillow = (0.5 + 0.5 * khSwing) * khW;
  transformed.x += uWind.x * khBillow * uClothAmp;
  transformed.z += uWind.y * khBillow * uClothAmp;
  transformed.y += (0.35 - 0.35 * khSwing) * khW * uClothAmp * 0.32;
}`,
      );
  };
  material.customProgramCacheKey = () => `khelo-cloth-${mode}-v1`;
  material.needsUpdate = true;
}

/** Instanced foliage sway: stronger toward the crown top, phased per instance world position. */
export function applyFoliageWind(material: WindMaterial, opts: { sway?: number; baseHeight?: number; span?: number } = {}): void {
  const sway = opts.sway ?? 0.3;
  const baseHeight = opts.baseHeight ?? 1.4;
  const span = opts.span ?? 4.2;
  material.onBeforeCompile = (shader: any) => {
    shader.uniforms.uTime = U.uTime;
    shader.uniforms.uWind = U.uWind;
    shader.uniforms.uSway = { value: sway };
    material.userData.shader = shader;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
uniform float uTime;
uniform vec2 uWind;
uniform float uSway;`,
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
{
  float khW = clamp((position.y - ${baseHeight.toFixed(2)}) / ${span.toFixed(2)}, 0.0, 1.0);
  khW = khW * khW;
  vec3 khInst = vec3(0.0);
  #ifdef USE_INSTANCING
    khInst = instanceMatrix[3].xyz;
  #endif
  float khPh = uTime * 1.3 + khInst.x * 0.12 + khInst.z * 0.15;
  float khSw = sin(khPh + position.y * 0.3) * 0.62 + sin(khPh * 2.13 + position.x * 0.45) * 0.38;
  float khGust = 0.72 + 0.28 * sin(uTime * 0.42 + khInst.x * 0.03 + khInst.z * 0.02);
  transformed.x += uWind.x * khSw * uSway * khW * khGust + sin(khPh * 1.7) * khW * 0.06;
  transformed.z += uWind.y * khSw * uSway * khW * khGust + cos(khPh * 1.5) * khW * 0.06;
  transformed.y += sin(khPh * 2.3) * khW * 0.045;
}`,
      );
  };
  material.customProgramCacheKey = () => `khelo-foliage-wind-${sway}-${baseHeight}-${span}-v1`;
  material.needsUpdate = true;
}
