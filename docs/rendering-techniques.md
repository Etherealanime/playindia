# Khelo India — Rendering Techniques

Map 1: Patna uses 10 visual techniques, all implemented in Three.js + custom GLSL with a Rust/WASM simulation core. Everything is procedural/lightweight and scales across quality presets (Low / Mobile, Balanced, High, Auto).

## 1. Noise displacement (FBM)
**File:** `src/render/shaders/noise.glsl.ts`, `src/wasm/simCore.ts` (`fbm`, `terrain_elevation`)

Deterministic value-noise FBM (fractal Brownian motion) drives:
- Terrain elevation along the Ganga riverbank, Gandhi Maidan lawns, unpaved shoulders, and subtle road undulation (WASM `terrain_elevation(x, z, kind)`).
- Animated wind displacement on laundry, banners, and cloth awnings (vertex shader, `shaders/wind.ts`).

FBM octaves and frequency are configurable; the TS fallback mirrors the Rust implementation exactly.

## 2. Procedural modeling
**File:** `src/maps/patna/index.ts`, `src/render/procedural/GeoBuilder.ts`

All Patna geometry is generated procedurally from OSM footprints:
- Buildings extruded from footprint rings with OBB rotation, height derived from area + hash.
- Facade atlas tiles (windows, plaster, brick, shutters, roof, tanks, ACs, railings) mapped per building.
- Golghar and other landmarks placed as custom models (OSM footprint skipped for Golghar).
- Three LOD tiers: near (merged facade + sign + cloth meshes), mid (simplified), far (vertex-coloured boxes).
- GeoBuilder produces merged indexed geometry (position/normal/UV/color) for minimal draw calls.

## 3. InstancedMesh foliage
**File:** `src/render/shaders/wind.ts`, `src/Game.ts`

Trees, shrubs, and grass tufts use `THREE.InstancedMesh` with per-instance scale/rotation/tint. Vertex-shader wind sway (`applyFoliageWind`) is synced to a global `uWind` uniform. One draw call per foliage family. Grass density scales with quality preset (off on Low).

## 4. PBR materials via procedural canvas textures
**File:** `src/render/materials/proceduralTextures.ts`, `src/render/materials/materialLibrary.ts`

All textures are generated once at startup from HTML Canvas (zero downloaded images):
- Facade atlas (1024², 4×4 tiles): albedo, roughness, normal (Sobel-derived), emissive (lit vs dark windows).
- Signboard atlas: 16 hand-lettered Hindi/English shop signs.
- Laundry atlas: 16 Indian garment patterns.
- Bihar plate atlas: 16 randomised `BR-XX-XX-XXXX` plates.
- Tiling PBR sets: weathered asphalt, concrete pavers, dusty earth, lawn (each with albedo/roughness/normal).
- `MeshStandardMaterial` everywhere; `MeshPhysicalMaterial` selective for glass/wet asphalt/water edges.

## 5. Shadow mapping
**File:** `src/render/Atmosphere.ts`, `src/render/Renderer.ts`

Directional sun light with `PCFSoftShadowMap` (`BasicShadowMap` fallback on Low). Tight camera-following, texel-snapped shadow frustum prevents shimmer. Map sizes: 512 (Mobile), 1024 (Balanced), 2048 (High). Shadow extent and bias tuned for Patna's street-scale geometry.

## 6. Custom GLSL water shader (Ganga)
**File:** `src/render/shaders/water.ts`

Multi-layer animated waves with finite-difference normals, Fresnel sky/sun reflection, shallow-to-deep murky gradient, shoreline foam lapping at banks, and warm sun glitter. `uWaterDetail` toggle adds extra octaves. Pond material is a cheaper variant. Fog-matched to scene `FogExp2`.

## 7. Fake volumetric shafts / god-rays
**File:** `src/render/shaders/beam.ts`

Additive soft-depth shader (no full-screen ray marching) used for:
- Golden-hour god-ray shafts between buildings/trees (`edgeMode = 1`).
- Headlight cones and streetlamp cones at dusk/night (`edgeMode = 0`).
- Fresnel-faded, noise-streaked; driven by time-of-day `nightFactor`.

## 8. Emissive lighting (time-of-day driven)
**File:** `src/render/Atmosphere.ts`, `src/render/materials/materialLibrary.ts`

`nightFactor` from the Atmosphere drives emissive intensity on:
- Hindi/English signboards (emissive map on sign atlas).
- Streetlamps, traffic signals, vehicle headlights/brake lights.
- Auto-rickshaw interiors, lit apartment windows (facade emissive map has lit/dark window tiles).

## 9. Pooled GPU particle systems
**File:** `src/render/particles/` (planned)

Sunlit dust motes, road dust puffs, river mist near JP Ganga Path, drifting neem/peepal leaves, ambient birds over Gandhi Maidan. Instanced/pooled, capped on Low/Mobile.

## 10. EffectComposer post-processing
**File:** `src/render/postprocess/PostFX.ts`, `src/render/shaders/grading.ts`

Pipeline: RenderPass → UnrealBloomPass (thresholded, emissives/sun glints/headlights only) → ColorGradingPass → OutputPass (ACES Filmic tone mapping + sRGB). Custom color grading: warmth, contrast, saturation, vignette, grain. Bypassed/downsampled on Low/Mobile or when dynamic resolution drops below target FPS.

## Quality matrix

| Feature | Low / Mobile | Balanced | High |
|---|---|---|---|
| DPR cap | 1.0 | 1.5 | 2.0 |
| Shadow map | 512 (Basic) | 1024 (PCFSoft) | 2048 (PCFSoft) |
| Bloom/grading | Off | On | On |
| Water detail | Off | On | On |
| Grass density | Off | Medium | Full |
| Particles | Reduced | Medium | Full |
| Post process | Bypassed | On | On |

## Perf reporting

Draw calls, triangle budget, texture memory, and build size are captured via:
- `renderer.info.render.calls` (draw calls)
- Geometry `index.count` / `attributes.position.count` (triangles)
- `estimateTextureMemoryMB()` (texture footprint)
- `dist/` directory size (build size)
