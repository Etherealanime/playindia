# Khelo India — Architecture

## Overview

Khelo India is a lightweight 3D browser open-world game set in Patna, Bihar. The architecture splits simulation (Rust/WASM) from rendering (Three.js/WebGL2) with a clean interface between them.

```
┌─────────────────────────────────────────────────────────────────┐
│                         Browser Tab                             │
│  ┌──────────────┐  ┌──────────────┐  ┌─────────────────────┐   │
│  │   UI (DOM)   │  │   Game (TS)  │  │  Renderer (3.js)    │   │
│  │ Landing/HUD  │  │ Player/Input │  │ Scene/Camera/Lights │   │
│  └──────┬───────┘  └──────┬───────┘  └─────────┬───────────┘   │
│         │                 │                     │               │
│  ┌──────▼───────┐  ┌──────▼───────┐  ┌─────────▼───────────┐   │
│  │ SaveManager  │  │   World      │  │   PostFX (Composer) │   │
│  │ IndexedDB    │  │ PatnaWorld   │  │ Bloom + Grading     │   │
│  └──────┬───────┘  └──────┬───────┘  └─────────────────────┘   │
│         │                 │                     │               │
│  ┌──────▼───────┐  ┌──────▼───────┐  ┌─────────▼───────────┐   │
│  │   SimCore    │──┤ Vehicles/Peds│  │   Atmosphere        │   │
│  │ (WASM + TS   │  │  InstancedMesh│  │ Sky + Sun + Shadows │   │
│  │   fallback)  │  └──────────────┘  └─────────────────────┘   │
│  └──────────────┘                                                │
└─────────────────────────────────────────────────────────────────┘
```

## Layers

### 1. Entry (`src/main.ts`)
Boot sequence: import fonts → create `<canvas>` → mount `App` → handle resize/visibility. The canvas is created up front so CSS can size it; `Game` takes ownership.

### 2. App state machine (`src/App.ts`)
Four states: `landing` → `loading` → `game` → `pause`. Owns `SaveManager`, `SimCore`, `UserSettings`, and `Game`. Persists settings + graphics toggles through `SaveManager` (IndexedDB + localStorage fallback). On `visibilitychange`, pauses when tab hides.

### 3. Simulation core (`src/wasm/simCore.ts` + `crates/sim-core/`)
Rust/WASM (`wasm-bindgen`) handles:
- Lane traffic with car-following, player yielding, Bihar plates (`BR-01-XX-XXXX`)
- Pedestrian crowds, idle vendors, spatial hash grids
- OBB collision resolution + playable bounds clamping
- Chunk streaming / 3-tier LOD priority
- Compact save encoding (KIS1 + LZSS + CRC32), deterministic FBM noise

A pure-TypeScript fallback (`src/wasm/fallback.ts`) mirrors the full contract if WASM is unavailable. The loader probes the WASM binary and falls back gracefully.

### 4. Game (`src/Game.ts`)
Owns the Three.js renderer, scene, camera, atmosphere, post-processing, world, player, vehicles, pedestrians, and HUD. Runs the render loop (`requestAnimationFrame`). Handles quality presets + dynamic pixel-ratio scaling. Autosaves every 30 s.

### 5. World (`src/maps/patna/index.ts`)
Parses the bundled OSM GeoJSON slice:
- 2,491 buildings → merged facade mesh (PBR atlas) + colliders
- 365 roads → asphalt ribbons with lane markings + colliders
- 89 parks → grass fans
- 17 water bodies → Ganga shader + pond shader
- Terrain elevation strips via WASM `terrain_elevation`
- Registers lanes/ped paths/idle spots with WASM sim

### 6. Rendering (`src/render/`)
- **Renderer.ts:** WebGL2 renderer, ACES Filmic tone mapping, 4 quality profiles
- **Atmosphere.ts:** Sky dome shader, sun/moon directional light, texel-snapped shadow frustum, fog, time-of-day cycle
- **PostFX.ts:** EffectComposer — UnrealBloomPass + ColorGradingPass + OutputPass (ACES)
- **Shaders/:** noise (FBM), sky, water (Ganga), beam (volumetric), grading, wind (cloth/foliage)
- **Materials/:** procedural canvas PBR textures + material library
- **Procedural/:** GeoBuilder — merged indexed geometry

### 7. Entities
- **Player.ts:** Third-person character + camera, WASD/joystick, drag look, collision via `resolveCircle`
- **Vehicles.ts:** InstancedMesh traffic (5 kinds) from WASM state + static parked vehicles
- **Pedestrians.ts:** InstancedMesh crowd from WASM state

### 8. UI (`src/ui/`, `src/styles/`)
Editorial Pinterest-inspired design: glassmorphic cards, soft shadows, rounded corners, terracotta/slate/plaster palette, Devanagari + sans typography. Landing, loading, HUD, pause/settings, map modal, mobile controls.

### 9. Save (`src/save/`)
- `types.ts`: `SaveMeta` (24 f32 fields), `GraphicsSettings`, `UserSettings`
- `SaveManager.ts`: IndexedDB `khelo-india`/`kv` + localStorage fallback, fxMask bitfield for 5 graphics toggles, <50 KB target

## Data flow

```
OSM GeoJSON → PatnaWorld → Three.js meshes ← WASM sim state
                                      ↑
                            Player input → WASM sim.update()
                                      ↑
                            Game loop → Renderer → PostFX → Canvas
```

## Build pipeline

```
npm run wasm     → crates/sim-core → wasm-pack → public/wasm/sim_core_bg.wasm
npm run build    → tsc + vite → dist/ (JS + WASM + CSS + assets)
npm run dev      → vite dev server with HMR
```

## Quality presets

Resolved in `src/render/Renderer.ts`. `Auto` detects device (coarse pointer / low memory → Low, else Balanced) and dynamically scales pixel ratio when FPS drops below 30.

## TS fallback

If `wasm-pack` output is missing or WebAssembly is blocked, `simCore.ts` transparently uses `src/wasm/fallback.ts`. All simulation features work identically; save blobs are NOT cross-compatible between modes (noted in code).

## Map registry

`src/maps/registry.ts` — 5 cities, only Patna live. Add a city: register entry + create `src/maps/<id>/` module.
