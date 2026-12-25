# Khelo India (खेलो इंडिया)

A lightweight 3D browser open-world game set in **Patna, Bihar**.

- **Simulation:** Rust → WebAssembly (`crates/sim-core`) — traffic/lane AI, pedestrian crowds, spatial grids, collision, chunk streaming/LOD, deterministic FBM noise, compact save codec.
- **Rendering:** Vite + TypeScript + Three.js (WebGL2) — custom GLSL shaders, procedural PBR textures, instanced foliage/vehicles/peds, shadow mapping, fake volumetric light, post-processing bloom + ACES Filmic + color grading.
- **Maps:** Multi-map registry; only **Patna** live (Varanasi, Jaipur, Kochi, Shillong marked "Coming Soon"). Patna data is a curated OSM slice (ODbL 1.0) bundled offline.

## Tech stack

| Layer | Tech |
|---|---|
| Simulation | Rust 1.101 + wasm-bindgen + wasm-pack → `sim_core_bg.wasm` (~70 kB) |
| Rendering | Three.js 0.180, WebGL2, GLSL shaders |
| Build tool | Vite 7 |
| Language | TypeScript (strict) |
| Fonts | Manrope, Fraunces (variable), Noto Sans Devanagari, Tiro Devanagari Hindi |
| Save | IndexedDB (`khelo-india`) + localStorage fallback |

## Prerequisites

- Node.js (≥20) and npm
- Rust + `wasm32-unknown-unknown` target + `wasm-pack` (for the WASM core)
- Google Chrome (for local dev/verification)

## Install

```bash
npm install
```

## Build the WASM simulation core

```bash
npm run wasm          # production WASM (opt-level z, LTO, strip)
npm run wasm:dev      # dev WASM
```

Output: `public/wasm/sim_core_bg.wasm` (~70 kB gzip ~30 kB) + JS bindings in `src/wasm/pkg/`.

The `scripts/build-wasm.mjs` script locates `wasm-pack` automatically. Build log: `scripts/.cache/wasm-build.log`.

## Build the game (frontend)

```bash
npm run build         # typecheck + vite build → dist/
npm run dev           # dev server at http://127.0.0.1:5173
npm run preview       # preview production build
npm run typecheck     # tsc --noEmit
```

## Deploy to Vercel (`playindia.vercel.app`)

The project is pre-configured for Vercel with `vercel.json` (static build → `dist/`) and `.vercelignore`.

### One-time setup

1. Push the repo to GitHub.
2. In Vercel: **Add New Project → Import Git Repository** → select your `khelo-india` repo.
3. Framework preset: **Vite** (auto-detected).
   - Build command: `npm run vercel-build` (builds WASM + frontend together)
   - Output directory: `dist`
4. Add domain `playindia.vercel.app` in **Settings → Domains**.
5. Deploy.

### Update workflow (edit → republish)

Because Vercel is connected to GitHub, updating the live site is just:

```bash
# 1. Edit source files (src/, crates/, public/, etc.)
# 2. Commit and push
git add -A
git commit -m "Your update"
git push origin main
# 3. Vercel auto-detects the push, runs `npm run vercel-build`, and deploys to playindia.vercel.app
```

### Local build before deploy (optional test)

```bash
npm run build:all      # builds WASM core + frontend → dist/
npm run preview        # preview production build locally at http://127.0.0.1:4173
```

### Important notes

- **WASM must be built before deploying** so `public/wasm/sim_core_bg.wasm` is bundled into `dist/`. The `vercel-build` script handles this automatically.
- The game degrades gracefully to a pure-TypeScript simulation if WebAssembly is unavailable on the host.
- All settings/saves live in the browser (IndexedDB + localStorage), so they persist across deployments for returning players.
- To change runtime behavior without redeploying, you can add environment variables in Vercel **Settings → Environment Variables** and read them via `import.meta.env.VITE_*`.


## Data pipeline (Patna OSM slice)

```bash
npm run fetch:patna   # fetch raw OSM from Overpass mirrors (cached in scripts/.cache/)
npm run slice:patna   # build public/maps/patna/patna-slice.geojson
```

The slice is already bundled: 2,491 buildings, 365 roads, 89 parks, 17 water bodies, 10 landmarks.

## Project layout

```
khelo-india/
├── index.html                      # entry HTML (loads /src/main.ts)
├── vite.config.ts                  # Vite config (base './', three manual chunk)
├── tsconfig.json                   # strict TypeScript
├── package.json
├── README.md
├── vercel.json                # Vercel deployment config (static build → dist/)
├── .vercelignore              # Files excluded from deployment
├── crates/
│   └── sim-core/              # Rust/WASM simulation (lib.rs + Cargo.toml)
├── public/
│   ├── maps/patna/            # bundled Patna OSM slice + meta
│   │   ├── patna-slice.geojson
│   │   └── patna-meta.json
│   ├── wasm/sim_core_bg.wasm  # built simulation core (built before deploy)
│   └── images/patna-hero.webp # in-game hero screenshot
├── scripts/
│   ├── build-all.mjs          # combined WASM + frontend build
│   ├── build-wasm.mjs         # WASM build pipeline
│   ├── fetch_patna_osm.mjs    # fetch raw OSM from Overpass
│   └── build_patna_slice.mjs  # build bundled Patna slice
└── src/
    ├── main.ts                     # boot: fonts → canvas → App
    ├── App.ts                      # state machine (landing/loading/game/pause)
    ├── Game.ts                     # Three.js renderer, scene, loop, entities
    ├── Player.ts                   # third-person character + camera
    ├── Input.ts                    # keyboard/mouse input
    ├── Vehicles.ts                 # ambient traffic InstancedMesh + parked vehicles
    ├── Pedestrians.ts              # crowd InstancedMesh
    ├── save/                       # SaveManager, IndexedDB, types, codec
    ├── wasm/                       # simCore loader/adapter, TS fallback, pkg bindings
    ├── maps/
    │   ├── registry.ts             # 5-city registry (Patna live)
    │   ├── types.ts                # MapMeta, LandmarkDef, projection
    │   └── patna/index.ts          # Patna world loader (GeoJSON → 3D)
    ├── render/
    │   ├── uniforms.ts             # shared live shader uniforms
    │   ├── Atmosphere.ts           # sky dome, sun/moon light, shadows, ToD
    │   ├── Renderer.ts             # WebGL2 renderer + quality profiles
    │   ├── postprocess/PostFX.ts   # EffectComposer: bloom + color grading + ACES
    │   ├── shaders/                # noise.glsl, sky, water, beam, grading, wind
    │   ├── materials/              # proceduralTextures, materialLibrary
    │   └── procedural/GeoBuilder.ts# merged indexed geometry builder
    ├── ui/                         # LandingScreen, LoadingScreen, MapModal,
    │   │   Hud, PauseMenu, MobileControls, icons, MapArt
    └── styles/                     # tokens.css, game.css (editorial design system)
```

## Controls

| Action | Desktop | Mobile |
|---|---|---|
| Move / drive | W A S D | left joystick |
| Look around | drag (pointer lock) | drag right half |
| Sprint / boost | Shift | sprint button |
| Interact / enter vehicle | E | interact button |
| Pause / settings | Esc / menu button | menu button |

## Quality presets

Preset | DPR cap | Shadow | Bloom | Grass | Particles | Target
---|---|---|---|---|---|---
Low / Mobile | 1.0 | 512 | off | off | reduced | 30–60 FPS phones
Balanced | 1.5 | 1024 | on | medium | medium | 30–60 FPS
High | 2.0 | 2048 | on | full | full | 60 FPS
Auto | detect | detect | detect | detect | detect | dynamic

`Auto` picks Low on coarse-pointer / low-memory devices, else Balanced, and dynamically scales pixel ratio when FPS drops below 30.

Individual graphics toggles (Water Detail, Volumetric Light, Particles, Shadows, Bloom/Grading) persist in `khelo.prefs.v2` localStorage.

## Saves

- Journey state: compact Rust-encoded blob (KIS1 + LZSS + CRC32) in IndexedDB `khelo-india` / `kv`, key `save:patna`.
- Fallback: `localStorage` `khelo.save.patna.v2`.
- Target <50 KB; typical save ~100–300 bytes (shown as `0.0 KB` on HUD).
- Autosave every 30 s and on `visibilitychange`; manual Save/Load via pause menu; Reset Save with confirmation.

## OSM attribution

Map data © OpenStreetMap contributors, licensed under ODbL 1.0. Curated Patna slice used offline.

## Measured performance (from dev build)

These are collected during final verification (draw calls via `renderer.info.render.calls`, triangle count, texture-memory estimate via `estimateTextureMemoryMB`, and `dist/` build size) and reported in the project's final build note.

### Build artifacts (latest `npm run build`)

| Asset | Size | Gzip |
|---|---|---|
| `index-TIbpgIxB.js` (app) | 183.72 kB | 58.75 kB |
| `three-BWXuQ6hy.js` | 478.92 kB | 119.39 kB |
| `sim_core_bg-DM9yPJfq.wasm` | 71.78 kB | 29.86 kB |
| `index-gQMLvAu1.css` | 31.07 kB | 9.15 kB |

Total initial JS+WASM+CSS ≈ 765 kB uncompressed (~248 kB gzip), plus fonts.

## TS fallback

If WebAssembly is unavailable, `src/wasm/simCore.ts` probes the WASM binary and transparently falls back to a pure-TypeScript simulation (`src/wasm/fallback.ts`) mirroring the Rust contract — traffic, pedestrians, collision, chunk LOD, and the save codec all work without WASM.

## License

Internal project. Map data ODbL 1.0.
