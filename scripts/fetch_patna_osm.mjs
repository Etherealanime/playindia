#!/usr/bin/env node
/**
 * Khelo India — live OpenStreetMap ingestion for Patna.
 *
 * Pulls real road vectors, building footprints, water bodies, parks, railway
 * lines and landmarks from the Overpass API and writes a clean, simplified
 * GeoJSON FeatureCollection. Falls back across public Overpass mirrors.
 *
 * Usage:
 *   node scripts/fetch_patna_osm.mjs
 *   node scripts/fetch_patna_osm.mjs --bbox=25.595,85.100,25.631,85.180 --out=public/maps/patna/patna-osm-live.geojson
 *   node scripts/fetch_patna_osm.mjs --skip-buildings
 *
 * Data © OpenStreetMap contributors, ODbL 1.0.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const m = a.match(/^--([^=]+)(?:=(.*))?$/);
    return m ? [m[1], m[2] ?? 'true'] : [a, 'true'];
  })
);

// Overpass bbox order: south,west,north,east
const BBOX = args.bbox || '25.5945,85.1000,25.6310,85.1800';
const OUT = path.resolve(ROOT, args.out || 'public/maps/patna/patna-osm-live.geojson');
const SKIP_BUILDINGS = args['skip-buildings'] === 'true';
const MIRRORS = [
  args.mirror,
  'https://overpass.openstreetmap.fr/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
].filter(Boolean);

const LAT0 = 25.6115;
const LON0 = 85.1435;
const M_LAT = 110540;
const M_LON = 111320 * Math.cos((LAT0 * Math.PI) / 180);
const project = (lon, lat) => [(lon - LON0) * M_LON, (LAT0 - lat) * M_LAT];
const round5 = (v) => Math.round(v * 1e5) / 1e5;

function simplifyLocal(pts, tolerance) {
  if (pts.length <= 2) return pts.slice();
  const sqTol = tolerance * tolerance;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [first, last] = stack.pop();
    let maxSq = 0, index = -1;
    const ax = pts[first][0], az = pts[first][1];
    const bx = pts[last][0], bz = pts[last][1];
    const dx = bx - ax, dz = bz - az, lenSq = dx * dx + dz * dz;
    for (let i = first + 1; i < last; i++) {
      const px = pts[i][0] - ax, pz = pts[i][1] - az;
      const t = lenSq > 0 ? Math.max(0, Math.min(1, (px * dx + pz * dz) / lenSq)) : 0;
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

function simplifyGeo(geometry, tolerance, maxPoints) {
  let local = geometry.map((p) => project(p.lon, p.lat));
  local = simplifyLocal(local, tolerance);
  const closed = geometry[0].lon === geometry[geometry.length - 1].lon && geometry[0].lat === geometry[geometry.length - 1].lat;
  if (closed && local.length > 2 && Math.hypot(local[0][0] - local[local.length - 1][0], local[0][1] - local[local.length - 1][1]) > 0.5) {
    local.push(local[0]);
  }
  if (maxPoints && local.length > maxPoints) {
    const step = Math.ceil(local.length / maxPoints);
    const reduced = local.filter((_, i) => i % step === 0);
    if (closed) reduced.push(reduced[0]);
    local = reduced;
  }
  return local.map(([x, z]) => [round5(LON0 + x / M_LON), round5(LAT0 - z / M_LAT)]);
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function overpass(query, label) {
  let lastErr;
  for (let attempt = 0; attempt < 2; attempt++) {
    for (const mirror of MIRRORS) {
      const started = Date.now();
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 150000);
        const res = await fetch(mirror, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
            'Accept': 'application/json',
            'User-Agent': 'KheloIndiaGame/1.0 (local OSM ingestion; contact: local dev)',
          },
          body: new URLSearchParams({ data: query }).toString(),
          signal: controller.signal,
        });
        clearTimeout(timer);
        const text = await res.text();
        if (!res.ok || text.trimStart().startsWith('<')) throw new Error(`HTTP ${res.status}`);
        const json = JSON.parse(text);
        if (!Array.isArray(json.elements)) throw new Error('Unexpected Overpass payload');
        console.log(`  ✓ ${label}: ${json.elements.length} elements via ${new URL(mirror).host} (${((Date.now() - started) / 1000).toFixed(1)}s)`);
        return json.elements;
      } catch (err) {
        lastErr = err;
        console.warn(`  … ${label} failed on ${new URL(mirror).host}: ${err.message}`);
      }
    }
    if (attempt === 0) { console.log('  retrying after 6s…'); await sleep(6000); }
  }
  throw new Error(`Overpass failed for ${label}: ${lastErr?.message || 'unknown error'}`);
}

const BBOX_ITEM = `(${BBOX})`;

async function main() {
  console.log(`Khelo India · OSM Patna ingestion\n  bbox (S,W,N,E): ${BBOX}\n  output: ${path.relative(ROOT, OUT)}`);
  const features = [];
  const counts = {};
  const add = (kind, geometry, props) => {
    features.push({ type: 'Feature', properties: { kind, ...props }, geometry });
    counts[kind] = (counts[kind] || 0) + 1;
  };

  // 1 — Road vectors
  const roads = await overpass(`[out:json][timeout:120];way["highway"]${BBOX_ITEM};out geom;`, 'roads');
  for (const e of roads) {
    if (!e.geometry || e.geometry.length < 2) continue;
    const coords = simplifyGeo(e.geometry, 2.2);
    if (coords.length < 2) continue;
    const t = e.tags || {};
    add('road', { type: 'LineString', coordinates: coords }, {
      osmId: e.id, name: t.name || '', highway: t.highway || '', lanes: t.lanes ? parseInt(t.lanes, 10) || undefined : undefined,
      oneway: t.oneway === 'yes' || t.oneway === '1' ? true : undefined, bridge: t.bridge === 'yes' ? true : undefined,
      surface: t.surface || undefined,
    });
  }

  // 2 — Building footprints
  if (!SKIP_BUILDINGS) {
    const buildings = await overpass(`[out:json][timeout:150];way["building"]${BBOX_ITEM};out geom;`, 'buildings');
    for (const e of buildings) {
      if (!e.geometry || e.geometry.length < 4) continue;
      const first = e.geometry[0], last = e.geometry[e.geometry.length - 1];
      const ring = first.lon === last.lon && first.lat === last.lat ? e.geometry : [...e.geometry, first];
      const coords = simplifyGeo(ring, 1.3, 12);
      if (coords.length < 4) continue;
      const t = e.tags || {};
      add('building', { type: 'Polygon', coordinates: [coords] }, {
        osmId: e.id, building: t.building || 'yes', name: t.name || undefined,
        levels: t['building:levels'] ? Math.min(15, parseInt(t['building:levels'], 10) || undefined) : undefined,
      });
    }
  }

  // 3 — Water, parks, green areas, railway lines
  const nature = await overpass(
    `[out:json][timeout:120];(way["natural"="water"]${BBOX_ITEM};way["water"]${BBOX_ITEM};way["waterway"]${BBOX_ITEM};way["leisure"~"park|garden|recreation_ground|playground|stadium|pitch"]${BBOX_ITEM};way["landuse"~"grass|forest|recreation_ground|cemetery|village_green"]${BBOX_ITEM};way["railway"~"rail|light_rail|subway|tram"]${BBOX_ITEM};);out geom;`,
    'water, parks, rail'
  );
  for (const e of nature) {
    if (!e.geometry || e.geometry.length < 2) continue;
    const t = e.tags || {};
    if (t.railway) {
      const coords = simplifyGeo(e.geometry, 5);
      if (coords.length >= 2) add('rail', { type: 'LineString', coordinates: coords }, { osmId: e.id, name: t.name || '', service: t.service || undefined });
      continue;
    }
    if (t.waterway) {
      const coords = simplifyGeo(e.geometry, 4);
      if (coords.length >= 2) add('waterway', { type: 'LineString', coordinates: coords }, { osmId: e.id, name: t.name || '', waterway: t.waterway });
      continue;
    }
    const isWater = t.natural === 'water' || Boolean(t.water);
    if (e.geometry.length < 4) continue;
    const first = e.geometry[0], last = e.geometry[e.geometry.length - 1];
    const ring = first.lon === last.lon && first.lat === last.lat ? e.geometry : [...e.geometry, first];
    const coords = simplifyGeo(ring, isWater ? 4 : 3.5, isWater ? 40 : 22);
    if (coords.length < 4) continue;
    add(isWater ? 'water' : 'park', { type: 'Polygon', coordinates: [coords] }, {
      osmId: e.id, name: t.name || undefined, subtype: t.natural || t.leisure || t.landuse || undefined,
      water: isWater ? (t.water || 'water') : undefined,
    });
  }

  // 4 — Landmarks & points of interest
  const pois = await overpass(
    `[out:json][timeout:90];(nwr["tourism"]${BBOX_ITEM};nwr["historic"]${BBOX_ITEM};nwr["railway"~"station|halt"]${BBOX_ITEM};nwr["amenity"~"marketplace|university|college|place_of_worship"]${BBOX_ITEM};);out center;`,
    'landmarks'
  );
  for (const e of pois) {
    const t = e.tags || {};
    const lat = e.lat ?? e.center?.lat;
    const lon = e.lon ?? e.center?.lon;
    if (lat == null || lon == null) continue;
    add('landmark', { type: 'Point', coordinates: [round5(lon), round5(lat)] }, {
      osmId: e.id, osmType: e.type, name: t.name || 'Unnamed landmark',
      nameHi: t['name:hi'] || undefined, category: t.tourism || t.historic || t.railway || t.amenity || 'landmark',
    });
  }

  const out = {
    type: 'FeatureCollection',
    name: 'khelo-india-patna-osm-live',
    attribution: '© OpenStreetMap contributors, ODbL 1.0',
    generated: new Date().toISOString(),
    bbox: BBOX.split(',').map(Number),
    features,
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(out));
  console.log(`\nDone. ${features.length} features → ${path.relative(ROOT, OUT)} (${(fs.statSync(OUT).size / 1024).toFixed(0)} KB)`);
  console.log('By kind:', counts);
  console.log('Tip: the bundled game slice lives in public/maps/patna/patna-slice.geojson and is rebuilt from cached extracts with `npm run slice:patna`.');
}

main().catch((err) => {
  console.error('\nOSM ingestion failed:', err.message);
  console.error('Try again later, pass another Overpass mirror with --mirror=https://…/api/interpreter, or keep using the bundled vertical slice.');
  process.exit(1);
});
