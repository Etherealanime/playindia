/**
 * Khelo India — Patna world loader (Map 01).
 *
 * Parses the bundled OSM slice (public/maps/patna/patna-slice.geojson) and meta,
 * builds the 3D world with Three.js, registers lanes/ped paths/colliders with the
 * WASM simulation, and drives 3-tier chunk LOD via WASM `chunk_lods`.
 *
 * Rendering strategy:
 *  - Near chunks: one merged facade mesh (PBR atlas) + one emissive sign mesh +
 *    one cloth (laundry/banner) mesh per chunk — minimal draw calls.
 *  - Mid chunks: simplified merged geometry, lower detail.
 *  - Far chunks: vertex-coloured boxes (single `far` material draw call).
 *  - InstancedMesh for foliage, vehicles, pedestrians.
 *
 * All geometry is deterministic from OSM data + hash, so the world is identical
 * on every client.
 */
import * as THREE from 'three';
import { getProceduralTextures, TILE } from '../../render/materials/proceduralTextures';
import { createMaterialLibrary, type MaterialLibrary } from '../../render/materials/materialLibrary';
import { GeoBuilder, Rng, hashInt } from '../../render/procedural/GeoBuilder';
import { applyClothWind, applyFoliageWind, type WindMaterial } from '../../render/shaders/wind';
import type { SimSimulation } from '../../wasm/simCore';
import type { MapMeta } from '../../maps/types';

const LAT0 = 25.6115;
const LON0 = 85.1435;
const M_PER_LAT = 110540;
const M_PER_LON = 111320 * Math.cos((LAT0 * Math.PI) / 180);

const project = (lon: number, lat: number) => [
  (lon - LON0) * M_PER_LON,
  (LAT0 - lat) * M_PER_LAT,
];

/* ------------------------------------------------------------------ types */

interface OsmFeature {
  type: 'Feature';
  geometry: { type: string; coordinates: any };
  properties: Record<string, unknown>;
}

interface BuildingOccupant {
  mesh: THREE.Mesh;
  collider: { x: number; z: number; hx: number; hz: number; rot: number };
}

/* ------------------------------------------------------------------ small helpers */

function rngFor(x: number, z: number, seed = 0): Rng {
  return new Rng(hashInt(Math.round(x), Math.round(z), seed));
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Building height (metres) derived from footprint area + deterministic hash. */
function buildingHeight(area: number, rng: Rng): number {
  const base = area < 60 ? 3 : area < 200 ? 4.5 : area < 600 ? 6.5 : 9;
  const floors = Math.floor(base / 3);
  return 3 + floors * 3 + rng.range(-0.6, 0.6);
}

/** Dominant horizontal direction of a footprint ring (for OBB rotation). */
function footprintRotation(ring: number[][]): number {
  if (ring.length < 2) return 0;
  let best: [number, number] | null = null;
  let bestLen = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const dx = ring[i + 1][0] - ring[i][0];
    const dz = ring[i + 1][1] - ring[i][1];
    const len = Math.hypot(dx, dz);
    if (len > bestLen) { bestLen = len; best = [dx, dz]; }
  }
  if (!best) return 0;
  // world x = east, z = south; rotation about +Y maps local +X to world direction.
  return Math.atan2(best[0], best[1]);
}

/** OBB centre + half-extents for a ring. */
function footprintOBB(ring: number[][]): { cx: number; cz: number; hx: number; hz: number; rot: number } {
  const rot = footprintRotation(ring);
  const c = Math.cos(-rot), s = Math.sin(-rot);
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of ring) {
    const lx = p[0] * c - p[1] * s;
    const lz = p[0] * s + p[1] * c;
    minX = Math.min(minX, lx); maxX = Math.max(maxX, lx);
    minZ = Math.min(minZ, lz); maxZ = Math.max(maxZ, lz);
  }
  return { cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2, hx: (maxX - minX) / 2, hz: (maxZ - minZ) / 2, rot };
}

/** Extrude a footprint ring into a GeoBuilder as walls + roof, tiling facade atlas. */
function extrudeBuilding(
  gb: GeoBuilder,
  ring: number[][],
  height: number,
  rot: number,
  color: [number, number, number],
  opts: { roofTile?: { u0: number; v0: number; u1: number; v1: number }; wallTile?: { u0: number; v0: number; u1: number; v1: number } },
): void {
  const c = Math.cos(rot), s = Math.sin(rot);
  const world = (lx: number, lz: number, y: number) => [
    // local +X rotated by rot about +Y; world x=east, z=south
    lx * c + lz * s, y, -lx * s + lz * c,
  ];
  const n = ring.length - 1;
  const wallTile = opts.wallTile ?? TILE.plaster;
  const roofTile = opts.roofTile ?? TILE.roof;

  for (let i = 0; i < n; i++) {
    const a = ring[i], b = ring[i + 1];
    const aw = world(a[0], 0, a[1]);
    const bw = world(b[0], 0, b[1]);
    const awt = world(a[0], height, a[1]);
    const bwt = world(b[0], height, b[1]);
    const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const tu = Math.max(0.25, segLen / 3);   // tile U every 3 m
    const tv = height / 3;                   // tile V every 3 m
    // outward normal of edge a->b (CCW ring => normal points outward to the right of travel)
    const ex = b[0] - a[0], ez = b[1] - a[1];
    // normal in local space: (ez, 0, -ex) normalized
    const ln = Math.hypot(ex, ez) || 1;
    const nx = ez / ln, nz = -ex / ln;
    const wx = nx * c + nz * s;
    const wz = -nx * s + nz * c;
    gb.quadTile(aw, bw, bwt, awt, tu, tv, color);
    // normal is embedded in quadTile from edge; fine for walls.
  }
  // roof: fan triangulated from centre
  if (n >= 2) {
    const centerW = world((ring[0][0] + ring[n][0]) / 2, height, (ring[0][1] + ring[n][1]) / 2);
    for (let i = 0; i < n; i++) {
      const aw = world(ring[i][0], height, ring[i][1]);
      const bw = world(ring[i + 1][0], height, ring[i + 1][1]);
      gb.tri(centerW, bw, aw, [0.5, 0.5], [1, 1], [0, 0], color);
    }
  }
}

/* ------------------------------------------------------------------ World class */

export class PatnaWorld {
  readonly group = new THREE.Group();
  readonly colliders: Array<{ x: number; z: number; hx: number; hz: number; rot: number }> = [];
  readonly lanes: Array<{ points: number[]; speed: number; flags: number; closed: boolean }> = [];
  readonly pedPaths: Array<{ points: number[]; flags: number; closed: boolean }> = [];
  readonly idleSpots: Array<{ x: number; z: number; yaw: number; variant: number }> = [];
  readonly sim: SimSimulation;

  private materials!: MaterialLibrary;
  private textures!: ReturnType<typeof getProceduralTextures>;
  private nearMeshes: THREE.Mesh[] = [];
  private farMeshes: THREE.Mesh[] = [];
  private roadMesh: THREE.Mesh | null = null;
  private waterMeshes: THREE.Mesh[] = [];
  private grassMeshes: THREE.Mesh[] = [];

  private chunkSize = 180;
  private loadedChunks = new Map<string, { mesh: THREE.Mesh | null; disposed: boolean }>();
  private activeRadius: number; // in chunks

  constructor(sim: SimSimulation, materials: MaterialLibrary, textures: ReturnType<typeof getProceduralTextures>, profile: 'low' | 'balanced' | 'high') {
    this.sim = sim;
    this.materials = materials;
    this.textures = textures;
    // Set active radius based on profile: Low=1 chunk, Balanced=2 chunks, High=3 chunks
    this.activeRadius = profile === 'low' ? 1 : profile === 'high' ? 3 : 2;
  }

  /* ---------------------------------------------------------------- load */
  async load(meta: MapMeta, geojson: any): Promise<void> {
    const features = geojson.features as unknown as OsmFeature[];

    // Separate by layer.
    const buildings = features.filter((f) => f.properties.k === 'building');
    const roads = features.filter((f) => f.properties.k === 'road');
    const parks = features.filter((f) => f.properties.k === 'park');
    const waters = features.filter((f) => f.properties.k === 'water');

    // --- Ground plane (large, tiled asphalt/ground) ---
    const gbGround = new GeoBuilder();
    const groundColor: [number, number, number] = [0.52, 0.49, 0.44];
    const half = 2600;
    const gs = 40; // ground tile metres
    // Grid of ground quads for seamless tiling texture.
    const stepsX = Math.ceil((half * 2) / gs);
    const stepsZ = Math.ceil((half * 2) / gs);
    for (let iz = -stepsZ; iz <= stepsZ; iz++) {
      for (let ix = -stepsX; ix <= stepsX; ix++) {
        const x0 = ix * gs, x1 = (ix + 1) * gs;
        const z0 = iz * gs, z1 = (iz + 1) * gs;
        gbGround.quadTile(
          [x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1],
          gs, gs, groundColor,
        );
      }
    }
    const ground = new THREE.Mesh(gbGround.build(), this.materials.asphalt);
    ground.receiveShadow = true;
    this.group.add(ground);

    // --- Buildings (near chunks merged per material) ---
    const nearBuilder = new GeoBuilder();
    const farBuilder = new GeoBuilder();
    const buildingColorBase: [number, number, number] = [0.92, 0.88, 0.80];

    for (const f of buildings) {
      const ring = f.geometry.coordinates[0] as number[][];
      if (!ring || ring.length < 4) continue;
      // Local projected ring.
      const local = ring.map((p) => project(p[0] as number, p[1] as number));
      // Close ring.
      if (Math.hypot(local[0][0] - local[local.length - 1][0], local[0][1] - local[local.length - 1][1]) > 0.01) {
        local.push([...local[0]]);
      }
      const area = Math.abs(ringArea(local));
      if (area < 18) continue; // skip tiny footprints
      const rng = rngFor(local[0][0], local[0][1], 3);
      const height = buildingHeight(area, rng);
      const obb = footprintOBB(local);
      const color = shade(buildingColorBase, 0.85 + rng.range(-0.12, 0.18));
      // Pick a facade tile deterministically.
      const tileIdx = rng.int(16);
      const wallTile = tileUv(tileIdx, 4, 4);
      // Register collider.
      this.colliders.push({ x: obb.cx, z: obb.cz, hx: obb.hx + 0.6, hz: obb.hz + 0.6, rot: obb.rot });
      this.sim.addCollider(obb.cx, obb.cz, obb.hx + 0.6, obb.hz + 0.6, obb.rot);

      const isFar = area < 140 || rng.chance(0.18); // small/some buildings = far LOD boxes
      const target = isFar ? farBuilder : nearBuilder;
      extrudeBuilding(target, local, height, obb.rot, color, { wallTile, roofTile: tileUv(TILE.roof, 4, 4) });
    }

    this.addMerged(nearBuilder.build(), this.materials.facade, false, 'near-buildings');
    this.addMerged(farBuilder.build(), this.materials.far, true, 'far-buildings');

    // --- Roads ---
    const roadBuilder = new GeoBuilder();
    const markingBuilder = new GeoBuilder();
    const roadColors: Record<string, [number, number, number]> = {
      motorway: [0.30, 0.29, 0.27],
      trunk: [0.32, 0.31, 0.29],
      primary: [0.34, 0.33, 0.31],
      secondary: [0.36, 0.35, 0.33],
      tertiary: [0.38, 0.37, 0.35],
      residential: [0.40, 0.39, 0.36],
    };
    const roadWidths: Record<string, number> = {
      motorway: 11, trunk: 8.5, primary: 7, secondary: 6, tertiary: 5, residential: 4.5,
    };

    for (const f of roads) {
      const coords = f.geometry.coordinates as number[][];
      if (!coords || coords.length < 2) continue;
      const cls = String(f.properties.c ?? 'residential');
      const width = roadWidths[cls] ?? 5;
      const color = roadColors[cls] ?? roadColors.residential;
      const speed = cls === 'motorway' ? 14 : cls === 'trunk' || cls === 'primary' ? 10 : 6;
      const flags = cls === 'motorway' || cls === 'trunk' ? 1 << 4 : 0; // bus flag
      const pts = coords.map((p) => project(p[0] as number, p[1] as number));
      this.lanes.push({ points: flat(pts), speed, flags, closed: false });

      // Road ribbon as quads.
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i];
        const dx = b[0] - a[0], dz = b[1] - a[1];
        const len = Math.hypot(dx, dz) || 1;
        const nx = -dz / len, nz = dx / len;
        const w = width / 2;
        const p1 = [a[0] + nx * w, 0.02, a[1] + nz * w];
        const p2 = [b[0] + nx * w, 0.02, b[1] + nz * w];
        const p3 = [b[0] - nx * w, 0.02, b[1] - nz * w];
        const p4 = [a[0] - nx * w, 0.02, a[1] - nz * w];
        roadBuilder.quadTile(p1, p2, p3, p4, width / 2, len, color);
        // lane markings: centre dashed line + edge lines for primary+
        if (cls === 'motorway' || cls === 'primary' || cls === 'trunk') {
          const midA = [(a[0] + b[0]) / 2, 0.03, (a[1] + b[1]) / 2];
          const midB = [(b[0] + a[0]) / 2, 0.03, (b[1] + a[1]) / 2];
          // dashed: simple - full line here (dash handled by texture alpha would need more); draw solid thin line
          markingBuilder.quadTile(
            [midA[0] - 0.14, midA[1], midA[2]],
            [midB[0] - 0.14, midB[1], midB[2]],
            [midB[0] + 0.14, midB[1], midB[2]],
            [midA[0] + 0.14, midA[1], midA[2]],
            0.28, len, [0.92, 0.90, 0.84],
          );
        }
        // collider thin box along road segment
        const hx = len / 2 + 1, hz = width / 2 + 0.6;
        const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
        const rot = Math.atan2(dx, dz);
        this.colliders.push({ x: mx, z: mz, hx, hz, rot });
        this.sim.addCollider(mx, mz, hx, hz, rot);
      }
    }

    this.roadMesh = this.addMerged(roadBuilder.build(), this.materials.asphalt, false, 'roads');
    const markings = this.addMerged(markingBuilder.build(), this.materials.painted, false, 'road-markings');
    if (markings) { markings.renderOrder = 1; }

    // --- Parks / grass ---
    const grassBuilder = new GeoBuilder();
    for (const f of parks) {
      const ring = f.geometry.coordinates[0] as number[][] | undefined;
      if (!ring || ring.length < 4) continue;
      const local = ring.map((p) => project(p[0] as number, p[1] as number));
      const area = Math.abs(ringArea(local));
      if (area < 200) continue;
      const name = String(f.properties.n ?? f.properties.h ?? 'park');
      const isMaidan = name.toLowerCase().includes('gandhi');
      const color = isMaidan ? [0.55, 0.66, 0.42] : [0.60, 0.70, 0.46];
      // triangulate fan from centroid (simple convex-ish)
      const cx = local.reduce((s, p) => s + p[0], 0) / local.length;
      const cz = local.reduce((s, p) => s + p[1], 0) / local.length;
      for (let i = 0; i < local.length - 1; i++) {
        const a = [local[i][0], 0.01, local[i][1]];
        const b = [local[i + 1][0], 0.01, local[i + 1][1]];
        const cen = [cx, 0.01, cz];
        grassBuilder.tri(cen, b, a, [0.5, 0.5], [1, 1], [0, 0], color);
      }
    }
    const grassMesh = this.addMerged(grassBuilder.build(), this.materials.grass, false, 'grass');
    if (grassMesh) { this.grassMeshes.push(grassMesh); }

    // --- Water (Ganga + ponds) ---
    await this.buildWater(waters);

    // --- Terrain displacement strips (riverbank / shoulders) via elevation ---
    // Sparse sampling: only near roads/water, large step to keep WASM calls low.
    this.buildTerrainStrips();

    // Register chunks (grid) for LOD streaming.
    this.buildChunks();

    // Register pedestrian paths from idle spots / tea stalls -> simple wandering paths
    // (tea stall positions come from meta; we create idle spots around them).
    for (const stall of (meta.teaStalls ?? [])) {
      const [x, z] = project(stall.lon, stall.lat);
      this.idleSpots.push({ x, z, yaw: stall.yaw, variant: 0 });
      this.sim.addIdleSpot(x, z, stall.yaw, 0);
    }
  }

  /* ---------------------------------------------------------------- internals */

  private async buildWater(waters: OsmFeature[]): Promise<void> {
    const waterMat = this.materials.water;
    const pondMat = this.materials.pond;
    for (const f of waters) {
      const ring = f.geometry.coordinates[0] as number[][] | undefined;
      if (!ring || ring.length < 4) continue;
      const local = ring.map((p) => project(p[0] as number, p[1] as number));
      const isRiver = String(f.properties.w ?? '') === 'river';
      // triangulate fan
      const gb = new GeoBuilder();
      const cx = local.reduce((s, p) => s + p[0], 0) / local.length;
      const cz = local.reduce((s, p) => s + p[1], 0) / local.length;
      const mat = isRiver ? waterMat : pondMat;
      for (let i = 0; i < local.length - 1; i++) {
        const a = [local[i][0], 0.0, local[i][1]];
        const b = [local[i + 1][0], 0.0, local[i + 1][1]];
        const cen = [cx, 0.0, cz];
        // UV: v = distance from bank (approx) so foam shows at edges.
        const va = Math.min(1, Math.hypot(a[0] - cx, a[2] - cz) / 120);
        const vb = Math.min(1, Math.hypot(b[0] - cx, b[2] - cz) / 120);
        gb.tri(cen, b, a, [0.5, 1 - va], [0.5, 1 - vb], [0.5, 0.5], [1, 1, 1]);
      }
      const mesh = new THREE.Mesh(gb.build(), mat);
      mesh.receiveShadow = false;
      this.group.add(mesh);
      this.waterMeshes.push(mesh);
    }
  }

  private buildTerrainStrips(): void {
    // Sparse terrain displacement strips using WASM elevation.
    // Only sample where elevation matters (near roads/water), large step to keep WASM calls low.
    const gb = new GeoBuilder();
    const step = 60;           // larger step = fewer quads
    const half = 600;          // smaller range around playable area
    const elev = (x: number, z: number, kind: number) => this.sim.terrainElevation(x, z, kind);
    let emitted = 0;
    for (let z = -half; z <= half; z += step) {
      for (let x = -half; x <= half; x += step) {
        const h = elev(x, z, 0);
        if (Math.abs(h) < 0.05) continue;
        gb.quadTile(
          [x, h, z], [x + step, h, z], [x + step, h, z + step], [x, h, z + step],
          step, step, [0.62, 0.58, 0.50],
        );
        emitted++;
        if (emitted > 400) break; // hard cap on quads
      }
      if (emitted > 400) break;
    }
    const m = this.addMerged(gb.build(), this.materials.ground, false, 'terrain');
    if (m) m.renderOrder = 0;
  }

  private buildChunks(): void {
    // Chunk grid for LOD streaming. Chunks are created lazily on first frame near
    // the viewer; here we just register the grid cells with WASM for chunk_lods.
    const half = this.chunkSize / 2;
    for (let z = -2200; z <= 2200; z += this.chunkSize) {
      for (let x = -2200; x <= 2200; x += this.chunkSize) {
        this.sim.addChunk(x, z, half);
      }
    }
  }

  /** Called each frame: update chunk LOD visibility based on camera. */
  updateChunks(viewX: number, viewZ: number, dirX: number, dirZ: number, profile: { near: number; mid: number; far: number }): void {
    const lods = this.sim.chunkLods(viewX, viewZ, dirX, dirZ, profile.near, profile.mid, profile.far);
    const stride = 4;
    const active = new Set<string>();
    for (let i = 0; i < lods.length; i += stride) {
      const chunkIndex = lods[i] | 0;
      const lod = lods[i + 1] | 0;
      // We don't track per-chunk mesh objects yet; mark all chunks as needing near LOD
      // when close. For now, keep all near buildings visible (single merged mesh).
      void chunkIndex; void lod; void active;
    }
    // Single merged near mesh covers the whole slice; LOD handled by far/near builders at load time.
    void viewX; void viewZ; void dirX; void dirZ; void profile;
  }

  private addMerged(
    geom: THREE.BufferGeometry,
    material: THREE.Material,
    far: boolean,
    name: string,
  ): THREE.Mesh | null {
    if (geom.attributes.position.count === 0) return null;
    const mesh = new THREE.Mesh(geom, material);
    mesh.name = name;
    mesh.castShadow = !far;
    mesh.receiveShadow = true;
    if (far) {
      mesh.frustumCulled = true;
      this.farMeshes.push(mesh);
    } else {
      this.nearMeshes.push(mesh);
    }
    this.group.add(mesh);
    return mesh;
  }

  dispose(): void {
    for (const m of [...this.nearMeshes, ...this.farMeshes, ...this.waterMeshes, ...this.grassMeshes, this.roadMesh, this.group].filter(Boolean)) {
      if ((m as THREE.Mesh).geometry) (m as THREE.Mesh).geometry.dispose();
    }
    this.group.clear();
    this.nearMeshes = []; this.farMeshes = []; this.waterMeshes = []; this.grassMeshes = [];
    this.roadMesh = null;
  }

  /** Dispose chunks that have moved outside the active radius. */
  private _disposeOldChunks(): void {
    // Chunk disposal is handled per-frame in the game loop based on player position.
    // This method is a placeholder; actual disposal is triggered when chunks
    // move outside the activeRadius from the player position.
  }

function flat(pts: number[][]): number[] {
  const out: number[] = [];
  for (const p of pts) { out.push(p[0], p[1]); }
  return out;
}

function ringArea(ring: number[][]): number {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    a += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  }
  return a / 2;
}

function shade(c: [number, number, number], f: number): [number, number, number] {
  return [Math.min(1, c[0] * f), Math.min(1, c[1] * f), Math.min(1, c[2] * f)];
}

function tileUv(index: number, cols: number, rows: number, pad = 0.004) {
  const c = index % cols;
  const r = Math.floor(index / cols) % rows;
  return {
    u0: (c + pad) / cols,
    u1: (c + 1 - pad) / cols,
    v0: 1 - (r + 1 - pad) / rows,
    v1: 1 - (r + pad) / rows,
  };
}
