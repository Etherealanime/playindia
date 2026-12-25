#!/usr/bin/env node
/**
 * Builds the bundled, lightweight Patna vertical slice from cached OSM extracts.
 * The bundled slice is derived from real OpenStreetMap vectors (ODbL) and adds a
 * few hand-curated corridor connectors for roads whose OSM mapping is incomplete.
 *
 * Usage: npm run slice:patna
 * Input : scripts/.cache/{bld_core,bld_west,bld_east,bld_north,rest,q2}.json
 * Output: public/maps/patna/patna-slice.geojson (+ prints stats)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CACHE = path.join(__dirname, '.cache');
const OUT = path.join(ROOT, 'public', 'maps', 'patna', 'patna-slice.geojson');

// Must match src/maps/patna/meta.json projection.
const LAT0 = 25.6115;
const LON0 = 85.1435;
const M_PER_LAT = 110540;
const M_PER_LON = 111320 * Math.cos((LAT0 * Math.PI) / 180);
// Playable/visible slice bounds in local metres (x east, z south).
const BOUNDS = { minX: -4150, maxX: 3650, minZ: -2000, maxZ: 1950 };

const project = (lon, lat) => [(lon - LON0) * M_PER_LON, (LAT0 - lat) * M_PER_LAT];
const round5 = (v) => Math.round(v * 1e5) / 1e5;

function readJson(name) {
  return JSON.parse(fs.readFileSync(path.join(CACHE, name), 'utf8'));
}

function localPoints(geometry) {
  return geometry.map((p) => project(p.lon, p.lat));
}

function dist(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function lineLength(ptsLocal) {
  let total = 0;
  for (let i = 1; i < ptsLocal.length; i++) total += dist(ptsLocal[i - 1], ptsLocal[i]);
  return total;
}

function ringArea(ptsLocal) {
  let a = 0;
  for (let i = 0, j = ptsLocal.length - 1; i < ptsLocal.length; j = i++) {
    a += ptsLocal[j][0] * ptsLocal[i][1] - ptsLocal[i][0] * ptsLocal[j][1];
  }
  return Math.abs(a) / 2;
}

/** Douglas–Peucker simplification in local metres. */
function simplifyLocal(pts, tolerance) {
  if (pts.length <= 2) return pts.slice();
  const sqTol = tolerance * tolerance;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [first, last] = stack.pop();
    let maxSq = 0;
    let index = -1;
    const ax = pts[first][0], az = pts[first][1];
    const bx = pts[last][0], bz = pts[last][1];
    const dx = bx - ax, dz = bz - az;
    const lenSq = dx * dx + dz * dz;
    for (let i = first + 1; i < last; i++) {
      const px = pts[i][0] - ax, pz = pts[i][1] - az;
      let t = lenSq > 0 ? (px * dx + pz * dz) / lenSq : 0;
      t = Math.max(0, Math.min(1, t));
      const ex = px - dx * t, ez = pz - dz * t;
      const sq = ex * ex + ez * ez;
      if (sq > maxSq) { maxSq = sq; index = i; }
    }
    if (maxSq > sqTol && index !== -1) {
      keep[index] = 1;
      stack.push([first, index], [index, last]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

function simplifyLineGeometry(geometry, tolerance = 2.5) {
  if (!geometry || geometry.length < 2) return null;
  const local = localPoints(geometry);
  const simplified = simplifyLocal(local, tolerance);
  return simplified.map(([x, z]) => [round5(LON0 + x / M_PER_LON), round5(LAT0 - z / M_PER_LAT)]);
}

function polygonCentroid(local) {
  let x = 0, z = 0, n = 0;
  const end = local.length > 1 && dist(local[0], local[local.length - 1]) < 0.01 ? local.length - 1 : local.length;
  for (let i = 0; i < end; i++) { x += local[i][0]; z += local[i][1]; n++; }
  return [x / n, z / n];
}

function cleanRing(geometry, maxPoints = 10, tolerance = 1.2) {
  if (!geometry || geometry.length < 4) return null;
  // Ensure closed ring, then de-duplicate consecutive points.
  let pts = geometry.map((p) => ({ lon: p.lon, lat: p.lat }));
  if (pts[0].lon !== pts[pts.length - 1].lon || pts[0].lat !== pts[pts.length - 1].lat) pts.push({ ...pts[0] });
  const local = pts.map((p) => project(p.lon, p.lat));
  if (local.length < 4) return null;
  let simp = simplifyLocal(local, tolerance);
  if (simp.length < 4) simp = local.slice();
  // If still too detailed, drop every n-th interior vertex.
  if (simp.length > maxPoints) {
    const open = simp.slice(0, -1);
    const step = Math.ceil(open.length / (maxPoints - 1));
    const reduced = open.filter((_, i) => i % step === 0);
    simp = [...reduced, reduced[0]];
  }
  return {
    ring: simp.map(([x, z]) => [round5(LON0 + x / M_PER_LON), round5(LAT0 - z / M_PER_LAT)]),
    local: simp,
  };
}

function inBounds(localPt, margin = 0) {
  return localPt[0] >= BOUNDS.minX - margin && localPt[0] <= BOUNDS.maxX + margin &&
    localPt[1] >= BOUNDS.minZ - margin && localPt[1] <= BOUNDS.maxZ + margin;
}

const CLASS_PRIORITY = {
  motorway: 6, trunk: 5, primary: 4, secondary: 3, tertiary: 2,
  residential: 1, unclassified: 1, living_street: 1,
};

function canonicalRoadName(name) {
  if (!name) return '';
  const raw = name.trim();
  const lower = raw.toLowerCase();
  const aliases = {
    'fraser road (mazrul haque path)': 'Fraser Road',
    'fraser road': 'Fraser Road',
    'ashok rajpath': 'Ashok Rajpath',
    'ashok raj path': 'Ashok Rajpath',
    'kankarbagh main road': 'Kankarbagh Main Road',
    'kankarbagh marg': 'Kankarbagh Marg',
    'birchand patel path (gardner road)': 'Birchand Patel Path',
    'birchand patel path': 'Birchand Patel Path',
    'bailey road': 'Bailey Road',
    'boring road': 'Boring Road',
    'station road': 'Station Road',
    'exhibition road': 'Exhibition Road',
  };
  return aliases[lower] || raw;
}

function wayToLonLat(e) {
  return e.geometry.map((p) => [p.lon, p.lat]);
}

function lonLatToLocal(pts) {
  return pts.map(([lon, lat]) => project(lon, lat));
}

/** Greedily joins OSM ways with matching endpoints into continuous corridors. */
function chainWays(ways, maxGapM = 42, minDot = 0.15) {
  const items = ways
    .map((w) => ({ pts: w.pts, used: false }))
    .filter((w) => w.pts.length >= 2)
    .sort((a, b) => lineLength(lonLatToLocal(b.pts)) - lineLength(lonLatToLocal(a.pts)));
  const gap = (a, b) => dist(project(a[0], a[1]), project(b[0], b[1]));
  const chains = [];

  const tryExtend = (chain, atEnd) => {
    const edge = atEnd ? chain[chain.length - 1] : chain[0];
    let best = null;
    for (const item of items) {
      if (item.used) continue;
      const s = item.pts[0], e = item.pts[item.pts.length - 1];
      const gs = gap(edge, s), ge = gap(edge, e);
      // When appending, the candidate's start must meet the chain edge (reverse if its end is closer).
      // When prepending, the candidate's end must meet the chain edge (reverse if its start is closer).
      const reversed = atEnd ? ge < gs : gs < ge;
      const g = Math.min(gs, ge);
      if (g > maxGapM) continue;
      const cand = reversed ? item.pts.slice().reverse() : item.pts.slice();
      // Direction continuity: both segments should travel outward in the same direction.
      const cA = atEnd ? chain[Math.max(0, chain.length - 2)] : chain[1];
      const cB = atEnd ? chain[chain.length - 1] : chain[0];
      const dA = atEnd ? cand[0] : cand[cand.length - 1];
      const dB = atEnd ? cand[Math.min(cand.length - 1, 1)] : cand[Math.max(0, cand.length - 2)];
      const v1 = [cB[0] - cA[0], cB[1] - cA[1]];
      const v2 = [dB[0] - dA[0], dB[1] - dA[1]];
      const n1 = Math.hypot(v1[0], v1[1]), n2 = Math.hypot(v2[0], v2[1]);
      const dot = n1 > 1e-9 && n2 > 1e-9 ? (v1[0] * v2[0] + v1[1] * v2[1]) / (n1 * n2) : 1;
      if (dot < minDot) continue;
      if (!best || g < best.g) best = { item, g, cand };
    }
    if (!best) return false;
    best.item.used = true;
    if (atEnd) chain.push(...best.cand.slice(1));
    else chain.unshift(...best.cand.slice(0, -1));
    return true;
  };

  for (const first of items) {
    if (first.used) continue;
    first.used = true;
    const chain = first.pts.slice();
    let changed = true;
    while (changed) {
      changed = false;
      if (tryExtend(chain, true)) changed = true;
      if (tryExtend(chain, false)) changed = true;
    }
    chains.push(chain);
  }
  return chains;
}

function roundCoords(pts) {
  return pts.map(([lon, lat]) => [round5(lon), round5(lat)]);
}

function simplifyLonLatLine(pts, tolerance = 2.5) {
  const local = lonLatToLocal(pts);
  return simplifyLocal(local, tolerance).map(([x, z]) => [round5(LON0 + x / M_PER_LON), round5(LAT0 - z / M_PER_LAT)]);
}

// ---------------------------------------------------------------------------
// Load raw extracts
// ---------------------------------------------------------------------------
const rawBuildings = [
  ...readJson('bld_core.json').elements,
  ...readJson('bld_west.json').elements,
  ...readJson('bld_east.json').elements,
  ...readJson('bld_north.json').elements,
];
const rest = readJson('rest.json').elements;
const extra = readJson('q2.json').elements;
const allElements = [...rest, ...extra];

const features = [];
const stats = { buildings: 0, roads: 0, roadWays: 0, parks: 0, water: 0, landmarks: 0 };

// ---------------------------------------------------------------------------
// Buildings (real OSM footprints, deduplicated & simplified)
// ---------------------------------------------------------------------------
{
  const seen = new Set();
  for (const e of rawBuildings) {
    if (e.type !== 'way' || !e.geometry || seen.has(e.id)) continue;
    seen.add(e.id);
    const t = e.tags || {};
    const cleaned = cleanRing(e.geometry, 10, 1.4);
    if (!cleaned || cleaned.local.length < 4) continue;
    const area = ringArea(cleaned.local);
    if (area < 26 || area > 14000) continue;
    const c = polygonCentroid(cleaned.local);
    if (!inBounds(c, -20)) continue;
    // Skip building footprints that fall into the Ganga.
    if (t.name && /ganga/i.test(t.name)) continue;
    const props = { k: 'building' };
    if (t.building && t.building !== 'yes') props.b = t.building;
    if (t.name) props.n = t.name;
    const lv = parseInt(t['building:levels'], 10);
    if (Number.isFinite(lv) && lv > 0) props.l = Math.min(12, lv);
    features.push({ type: 'Feature', properties: props, geometry: { type: 'Polygon', coordinates: [cleaned.ring] } });
    stats.buildings++;
  }
}

// ---------------------------------------------------------------------------
// Parks, green areas, water bodies
// ---------------------------------------------------------------------------
{
  const seen = new Set();
  for (const e of rest) {
    if (e.type !== 'way' || !e.geometry || seen.has(e.id)) continue;
    const t = e.tags || {};
    const isWater = t.natural === 'water' || Boolean(t.water);
    if (!isWater) continue;
    const isGanga = t.name === 'Ganga' && isWater;
    const maxPts = isGanga ? 42 : (t.leisure === 'park' || t.natural === 'water' ? 20 : 9);
    const cleaned = cleanRing(e.geometry, maxPts, isGanga ? 28 : 3.5);
    if (!cleaned) continue;
    // Close the ring with the rounded first coordinate.
    const ring = [...cleaned.ring, cleaned.ring[0]];
    const localOpen = cleaned.local.slice(0, -1);
    const area = ringArea(localOpen);
    const c = polygonCentroid(cleaned.local);
    if (!isGanga) {
      if (area < (isWater ? 120 : 420)) continue;
      if (!inBounds(c, 150)) continue;
    } else {
      // Keep river polygons that intersect our visible region.
      const xs = cleaned.local.map((p) => p[0]);
      if (Math.max(...xs) < -4300) continue;
    }
    seen.add(e.id);
    const props = { k: 'water', w: isGanga ? 'river' : 'pond' };
    if (t.name) props.n = t.name;
    features.push({ type: 'Feature', properties: props, geometry: { type: 'Polygon', coordinates: [ring] } });
    stats.water++;
  }
  for (const e of rest) {
    if (e.type !== 'way' || !e.geometry) continue;
    const t = e.tags || {};
    const leisure = t.leisure;
    const landuse = t.landuse;
    const keepLeisure = ['park', 'garden', 'recreation_ground', 'playground', 'stadium'].includes(leisure);
    const keepLand = ['grass', 'forest', 'recreation_ground', 'cemetery', 'village_green'].includes(landuse);
    if (!keepLeisure && !keepLand) continue;
    if (leisure === 'pitch' || leisure === 'swimming_pool') continue;
    if (seen.has(e.id)) continue;
    const cleaned = cleanRing(e.geometry, 18, 3.5);
    if (!cleaned) continue;
    const localOpen = cleaned.local.slice(0, -1);
    const area = ringArea(localOpen);
    const c = polygonCentroid(cleaned.local);
    if (area < 520 || !inBounds(c, 80)) continue;
    // Avoid rendering hundreds of tiny unnamed lawn scraps.
    if (!t.name && area < 1600 && !['park', 'garden'].includes(leisure)) continue;
    seen.add(e.id);
    const props = { k: 'park', s: leisure || landuse };
    if (t.name) {
      props.n = t.name;
      const hindi = t['name:hi'];
      if (hindi) props.h = hindi;
    }
    const ring = [...cleaned.ring, cleaned.ring[0]];
    features.push({ type: 'Feature', properties: props, geometry: { type: 'Polygon', coordinates: [ring] } });
    stats.parks++;
  }
}

// ---------------------------------------------------------------------------
// Roads — chain named OSM ways into readable corridors
// ---------------------------------------------------------------------------
const roadWays = new Map(); // canonical name -> [{pts, cls, oneway}]
const unnamedMajor = [];
const DROP_HIGHWAYS = new Set(['footway', 'path', 'steps', 'service', 'track', 'construction', 'proposed', 'corridor', 'pedestrian', 'cycleway', 'bus_guideway', 'raceway', 'via_ferrata']);
let roadWayCount = 0;

for (const e of allElements) {
  if (e.type !== 'way' || !e.geometry || e.geometry.length < 2) continue;
  const t = e.tags || {};
  const hw = t.highway;
  if (!hw || DROP_HIGHWAYS.has(hw) || hw.endsWith('_link')) continue;
  const cls = hw;
  if (!(cls in CLASS_PRIORITY)) continue;
  const cname = canonicalRoadName(t.name || '');
  if (/flyover|overbridge|underpass/i.test(cname) && !/^atal path/i.test(cname)) continue;
  if (/^(atal path|jp ganga path)/i.test(cname)) continue; // added as curated corridors below
  let pts = wayToLonLat(e);
  // Drop ways entirely outside the slice.
  const localMid = project(pts[Math.floor(pts.length / 2)][0], pts[Math.floor(pts.length / 2)][1]);
  if (!inBounds(localMid, 160)) continue;
  // Simplify each way first to keep the chaining & output compact.
  const local = lonLatToLocal(pts);
  const length = lineLength(local);
  if (length < 18) continue;
  pts = simplifyLocal(local, 2.2).map(([x, z]) => [round5(LON0 + x / M_PER_LON), round5(LAT0 - z / M_PER_LAT)]);
  const oneway = t.oneway === 'yes' || t.oneway === '1' || t.junction === 'roundabout';
  roadWayCount++;
  if (cname) {
    if (!roadWays.has(cname)) roadWays.set(cname, []);
    roadWays.get(cname).push({ pts, cls, oneway, id: e.id });
  } else if (cls !== 'residential' && cls !== 'unclassified' && cls !== 'living_street' && length > 42) {
    unnamedMajor.push({ pts, cls, oneway, id: e.id });
  }
}

const bestClass = (ways) => ways.reduce((best, w) => CLASS_PRIORITY[w.cls] > CLASS_PRIORITY[best] ? w.cls : best, 'residential');

for (const [name, ways] of roadWays) {
  // Keep named roads (including localities like Boring Road, Fraser Road and gali networks).
  const cls = bestClass(ways);
  const chains = chainWays(ways, 46, 0.05);
  for (const chain of chains) {
    const local = lonLatToLocal(chain);
    if (lineLength(local) < 34) continue;
    const simplified = simplifyLonLatLine(chain, 2.6);
    if (simplified.length < 2) continue;
    const oneway = ways.every((w) => w.oneway);
    features.push({
      type: 'Feature',
      properties: { k: 'road', n: name, c: cls, ow: oneway ? 1 : 0 },
      geometry: { type: 'LineString', coordinates: simplified },
    });
    stats.roads++;
  }
}

// Unnamed major streets (secondary/tertiary links through colonies)
for (const w of unnamedMajor) {
  const simplified = simplifyLonLatLine(w.pts, 2.2);
  if (simplified.length < 2) continue;
  features.push({
    type: 'Feature',
    properties: { k: 'road', n: '', c: w.cls, ow: w.oneway ? 1 : 0 },
    geometry: { type: 'LineString', coordinates: simplified },
  });
  stats.roads++;
}

// --- Curated JP Ganga Path (Marine Drive) ---------------------------------
{
  // Real OSM carriageway pieces heading east from near Gandhi Maidan, connected
  // across the currently unmapped western stretch with a smooth riverfront arc.
  const byId = new Map(allElements.map((e) => [e.id, e]));
  const eastboundIds = [1206596733, 1353366840, 1353366842, 1289812387];
  const segs = eastboundIds.map((id) => byId.get(id)).filter(Boolean).map((e) => wayToLonLat(e));
  // Fallback: gather any JP Ganga ways in the east if IDs change.
  const realEast = segs.length ? segs : allElements.filter((e) =>
    e.type === 'way' && /^JP Ganga Path$/i.test(e.tags?.name || '') && e.geometry && e.geometry[0].lon > 85.14 && e.geometry[0].lon < 85.18
  ).map(wayToLonLat);
  const syntheticWest = [
    [85.0990, 25.6380], [85.1035, 25.6364], [85.1080, 25.6347], [85.1130, 25.6329],
    [85.1180, 25.6312], [85.1235, 25.6294], [85.1285, 25.6277], [85.1335, 25.6263],
    [85.1388, 25.6242],
  ];
  let jp = [];
  // Orient each real segment eastward and stitch.
  for (const seg of realEast) {
    const s = seg[0].lon > seg[seg.length - 1].lon ? seg.slice().reverse() : seg;
    if (jp.length) {
      // If this segment is far away, keep it only if it starts near the tail.
      const tail = jp[jp.length - 1];
      const gap = Math.hypot((s[0].lon - tail.lon) * M_PER_LON, (s[0].lat - tail.lat) * M_PER_LAT);
      if (gap > 400) continue;
      jp.push(...s.slice(1));
    } else {
      jp = s.slice();
    }
  }
  // Clip to the curated slice's east edge (and keep chain ordered by longitude).
  jp = jp.filter((p, i) => i === 0 || p.lon >= jp[i - 1].lon - 0.0005).filter((p) => p.lon <= 85.1805);
  if (jp.length < 2) {
    jp = [[85.1388, 25.6242], [85.145, 25.6234], [85.155, 25.6228], [85.165, 25.6225], [85.174, 25.6218], [85.180, 25.6209]];
  }
  const full = [...syntheticWest, ...jp];
  const simplified = simplifyLonLatLine(full, 8);
  const tailLon = simplified[simplified.length - 1][0];
  if (tailLon < 85.179) simplified.push([85.180, 25.6209]);
  features.push({
    type: 'Feature',
    properties: { k: 'road', n: 'JP Ganga Path', c: 'motorway', ow: 0, corridor: 'JP Ganga Path (Marine Drive)', lanes: 6 },
    geometry: { type: 'LineString', coordinates: simplified },
  });
  stats.roads++;
}

// --- Curated Atal Path corridor -------------------------------------------
{
  const atalWays = allElements
    .filter((e) => e.type === 'way' && e.geometry && /^atal path/i.test(e.tags?.name || '') && /^(primary|trunk|secondary)$/.test(e.tags?.highway || ''))
    .filter((e) => {
      const mid = e.geometry[Math.floor(e.geometry.length / 2)];
      const [x, z] = project(mid.lon, mid.lat);
      return x > -4400 && x < 200 && z > -950 && z < 1500;
    })
    .map((e) => ({ pts: wayToLonLat(e) }));
  const chains = chainWays(atalWays, 55, 0.0)
    .map((c) => simplifyLonLatLine(c, 4))
    .filter((c) => c.length >= 2)
    .sort((a, b) => lineLength(lonLatToLocal(b)) - lineLength(lonLatToLocal(a)));
  let atal = chains[0] || [[85.1015, 25.6302], [85.1105, 25.6260], [85.1150, 25.6198], [85.1170, 25.6100], [85.1197, 25.6010], [85.1257, 25.6000]];
  // Orient so that the south/east end is last (highest z = most south, or lowest lat).
  const [sx, sz] = project(atal[0][0], atal[0][1]);
  const [ex, ez] = project(atal[atal.length - 1][0], atal[atal.length - 1][1]);
  if (ez < sz) atal = atal.slice().reverse();
  // Make sure the real northern Digha-side piece is included.
  const [fx, fz] = project(atal[0][0], atal[0][1]);
  if (fz > project(85.103, 25.629)[1] + 100) {
    atal.unshift([85.1015, 25.6303], [85.1060, 25.6280]);
  }
  // Hand-curated eastern reach toward Kankarbagh (Atal Path extension).
  const extension = [
    [85.1310, 25.5988], [85.1375, 25.5980], [85.1450, 25.5976], [85.1530, 25.5979],
    [85.1600, 25.5989], [85.1652, 25.6004], [85.1695, 25.6019],
  ];
  const last = atal[atal.length - 1];
  if (last[0] < 85.14) atal = [...atal, ...extension];
  atal = simplifyLonLatLine(atal, 7);
  features.push({
    type: 'Feature',
    properties: { k: 'road', n: 'Atal Path', c: 'primary', ow: 0, corridor: 'Atal Path', lanes: 6 },
    geometry: { type: 'LineString', coordinates: atal },
  });
  stats.roads++;
}

// ---------------------------------------------------------------------------
// Landmarks (point features, lightweight; rich copy lives in patna-meta.json)
// ---------------------------------------------------------------------------
const LANDMARKS = [
  ['gandhi-maidan', 'Gandhi Maidan', 'गांधी मैदान', 25.61705, 85.14510],
  ['golghar', 'Golghar', 'गोलघर', 25.62035, 85.13948],
  ['jp-ganga-path', 'JP Ganga Path', 'जेपी गंगा पथ', 25.62345, 85.14620],
  ['dakbunglow-chauraha', 'Dakbunglow Chauraha', 'डाकबंगला चौराहा', 25.60996, 85.13771],
  ['fraser-road', 'Fraser Road', 'फ्रेजर रोड', 25.61264, 85.14085],
  ['bailey-road', 'Bailey Road (Nehru Path)', 'बेली रोड', 25.60862, 85.12500],
  ['patna-junction', 'Patna Junction', 'पटना जंक्शन', 25.60320, 85.13750],
  ['boring-road', 'Boring Road', 'बोरिंग रोड', 25.61510, 85.11350],
  ['kankarbagh', 'Kankarbagh', 'कंकड़बाग', 25.60185, 85.16320],
  ['atal-path', 'Atal Path', 'अटल पथ', 25.60005, 85.12550],
];
for (const [id, name, hi, lat, lon] of LANDMARKS) {
  features.push({
    type: 'Feature',
    properties: { k: 'landmark', id, n: name, h: hi },
    geometry: { type: 'Point', coordinates: [lon, lat] },
  });
  stats.landmarks++;
}

const out = {
  type: 'FeatureCollection',
  name: 'khelo-india-patna-vertical-slice',
  attribution: '© OpenStreetMap contributors (ODbL 1.0). Curated & simplified for Khelo India.',
  generated: new Date().toISOString(),
  features,
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(out));
const sizeKB = (fs.statSync(OUT).size / 1024).toFixed(0);
console.log('Patna vertical slice built:', stats, `raw road ways: ${roadWayCount}`, `features: ${features.length}`, `size: ${sizeKB} KB`);
const byKind = features.reduce((m, f) => { const k = f.properties.k; m[k] = (m[k] || 0) + 1; return m; }, {});
console.log('By kind:', byKind);
