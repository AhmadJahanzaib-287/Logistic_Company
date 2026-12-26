// Builds js/geo.js from the Natural Earth 50m countries GeoJSON.
// Usage: node tools/build-map.mjs [--check]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW = path.join(ROOT, 'tools/_raw/ne_50m_countries.json');
const OUT = path.join(ROOT, 'js/geo.js');

const geo = JSON.parse(fs.readFileSync(RAW, 'utf8'));
const CHECK = process.argv.includes('--check');

// ---- Projection: Albers equal-area conic, tuned for Pakistan ----------------
const DEG = Math.PI / 180;
const LON0 = 69.6, LAT0 = 30.2, PHI1 = 24, PHI2 = 37;
const n = (Math.sin(PHI1 * DEG) + Math.sin(PHI2 * DEG)) / 2;
const C = Math.cos(PHI1 * DEG) ** 2 + 2 * n * Math.sin(PHI1 * DEG);
const rho = (phi) => Math.sqrt(C - 2 * n * Math.sin(phi * DEG)) / n;
const RHO0 = rho(LAT0);
function albers(lon, lat) {
  const theta = n * (lon - LON0) * DEG;
  const r = rho(lat);
  return [r * Math.sin(theta), r * Math.cos(theta) - RHO0]; // y grows north → negative = up in SVG
}

// ---- Canvas fit --------------------------------------------------------------
const W = 720, H = 780, PAD = 16;
const LON_MIN = 59.0, LON_MAX = 82.0, LAT_MIN = 21.5, LAT_MAX = 38.6;
const corners = [
  albers(LON_MIN, LAT_MIN), albers(LON_MAX, LAT_MIN),
  albers(LON_MIN, LAT_MAX), albers(LON_MAX, LAT_MAX),
];
const xs = corners.map((c) => c[0]), ys = corners.map((c) => c[1]);
const minX = Math.min(...xs), maxX = Math.max(...xs);
const minY = Math.min(...ys), maxY = Math.max(...ys);
const scale = Math.min((W - 2 * PAD) / (maxX - minX), (H - 2 * PAD) / (maxY - minY));
const offX = (W - (maxX - minX) * scale) / 2 - minX * scale;
const offY = (H - (maxY - minY) * scale) / 2 - minY * scale;
const project = (lon, lat) => {
  const [x, y] = albers(lon, lat);
  return [x * scale + offX, y * scale + offY];
};

// ---- Geometry helpers --------------------------------------------------------
function polygonsOf(feature) {
  const g = feature.geometry;
  if (g.type === 'Polygon') return [g.coordinates];
  if (g.type === 'MultiPolygon') return g.coordinates;
  return [];
}
const ringArea = (ring) => {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    a += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  }
  return Math.abs(a / 2);
};
function pointInRing(pt, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function rdp(points, tol) {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = points[a], [bx, by] = points[b];
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy || 1e-12;
    let maxD = -1, idx = -1;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = points[i];
      const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
      const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > tol) {
      keep[idx] = 1;
      stack.push([a, idx], [idx, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

// ---- Country set -------------------------------------------------------------
const WANT = {
  PAK: { tol: 0.3, minArea: 0, role: 'home' },
  IND: { tol: 0.7, minArea: 1.5, role: 'neighbour' },
  AFG: { tol: 0.7, minArea: 1.5, role: 'neighbour' },
  IRN: { tol: 0.7, minArea: 1.5, role: 'neighbour' },
  CHN: { tol: 0.8, minArea: 1.5, role: 'neighbour' },
  TJK: { tol: 0.7, minArea: 1.0, role: 'neighbour' },
  UZB: { tol: 0.7, minArea: 1.5, role: 'neighbour' },
  TKM: { tol: 0.7, minArea: 1.5, role: 'neighbour' },
  OMN: { tol: 0.7, minArea: 1.0, role: 'neighbour' },
  ARE: { tol: 0.7, minArea: 0.8, role: 'neighbour' },
  KGZ: { tol: 0.7, minArea: 1.0, role: 'neighbour' },
  KAZ: { tol: 0.8, minArea: 1.5, role: 'neighbour' },
  NPL: { tol: 0.7, minArea: 1.0, role: 'neighbour' },
  BGD: { tol: 0.7, minArea: 1.0, role: 'neighbour' },
  LKA: { tol: 0.7, minArea: 1.0, role: 'neighbour' },
  QAT: { tol: 0.6, minArea: 0.3, role: 'neighbour' },
  SAU: { tol: 0.7, minArea: 1.0, role: 'neighbour' },
  IRQ: { tol: 0.7, minArea: 1.0, role: 'neighbour' },
  KWT: { tol: 0.6, minArea: 0.3, role: 'neighbour' },
  BHR: { tol: 0.6, minArea: 0.2, role: 'neighbour' },
};
const byIso = {};
for (const f of geo.features) {
  const iso = f.properties.ADM0_A3 || f.properties.ISO_A3;
  if (WANT[iso]) byIso[iso] = f;
}

// ---- Diagnostic: does Natural Earth's Pakistan include GB + AJK? -----------
if (CHECK) {
  const test = { Gilgit: [74.31, 35.92], Skardu: [75.63, 35.3], Muzaffarabad: [73.47, 34.37], Mirpur: [73.75, 33.15], Lahore: [74.36, 31.52] };
  for (const iso of ['PAK', 'IND']) {
    const f = byIso[iso];
    const polys = polygonsOf(f).map((p) => p[0]);
    const hit = Object.entries(test).filter(([, pt]) => polys.some((ring) => pointInRing(pt, ring))).map(([k]) => k);
    const lons = polys.flat().map((c) => c[0]), lats = polys.flat().map((c) => c[1]);
    console.log(iso, 'contains:', hit.join(', ') || '—', '| lon', Math.min(...lons).toFixed(2), Math.max(...lons).toFixed(2), '| lat', Math.min(...lats).toFixed(2), Math.max(...lats).toFixed(2));
  }
}

// ---- Build paths -------------------------------------------------------------
const out = { w: W, h: H, countries: [] };
let bytes = 0;
for (const [iso, cfg] of Object.entries(WANT)) {
  const f = byIso[iso];
  if (!f) { console.warn('missing', iso); continue; }
  const parts = [];
  for (const poly of polygonsOf(f)) {
    const outer = poly[0].map(([lon, lat]) => project(lon, lat));
    if (ringArea(outer) < cfg.minArea) continue;
    // Cull islands and far-flung territories that fall outside the map viewport.
    const bx = outer.map((p) => p[0]), by = outer.map((p) => p[1]);
    if (Math.max(...bx) < 0 || Math.min(...bx) > W || Math.max(...by) < 0 || Math.min(...by) > H) continue;
    const sim = rdp(outer, cfg.tol);
    let d = '';
    sim.forEach(([x, y], i) => {
      d += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
    });
    d += 'Z';
    parts.push(d);
  }
  const d = parts.join('');
  bytes += d.length;
  out.countries.push({ id: iso, role: cfg.role, d });
}

// ---- Cities -------------------------------------------------------------------
// lat/lon are geographic centre points; px comes from the same projection.
const CITIES = [
  { id: 'karachi',    name: 'Karachi',    lat: 24.8607, lon: 67.0011, major: true,  label: 'r' },
  { id: 'hyderabad',  name: 'Hyderabad',  lat: 25.3960, lon: 68.3578, label: 'r' },
  { id: 'sukkur',     name: 'Sukkur',     lat: 27.7052, lon: 68.8574, label: 'r' },
  { id: 'quetta',     name: 'Quetta',     lat: 30.1798, lon: 67.0100, major: true,  label: 'l' },
  { id: 'multan',     name: 'Multan',     lat: 30.1575, lon: 71.5249, major: true,  label: 'b' },
  { id: 'bahawalpur', name: 'Bahawalpur', lat: 29.3956, lon: 71.6836, label: 'b' },
  { id: 'faisalabad', name: 'Faisalabad', lat: 31.4180, lon: 73.0790, major: true,  label: 'l' },
  { id: 'lahore',     name: 'Lahore',     lat: 31.5204, lon: 74.3587, major: true,  label: 'r' },
  { id: 'gujranwala', name: 'Gujranwala', lat: 32.1877, lon: 74.1945, label: 'r' },
  { id: 'sialkot',    name: 'Sialkot',    lat: 32.4945, lon: 74.5229, label: 'r' },
  { id: 'sargodha',   name: 'Sargodha',   lat: 32.0836, lon: 72.6711, label: 'l' },
  { id: 'islamabad',  name: 'Islamabad',  lat: 33.6844, lon: 73.0479, major: true,  label: 'r' },
  { id: 'peshawar',   name: 'Peshawar',   lat: 34.0151, lon: 71.5249, major: true,  label: 'l' },
  { id: 'abbottabad', name: 'Abbottabad', lat: 34.1688, lon: 73.2215, label: 'r' },
  { id: 'gwadar',     name: 'Gwadar',     lat: 25.1264, lon: 62.3225, label: 'r' },
  { id: 'gilgit',     name: 'Gilgit',     lat: 35.9208, lon: 74.3144, label: 'r' },
];
// Hand-tuned label offsets so labels clear the coastline and each other.
const LABEL_NUDGE = {
  karachi: [-12, 20], hyderabad: [14, 4], sukkur: [14, -4], quetta: [-12, -8], multan: [-8, 20],
  bahawalpur: [-10, 20], faisalabad: [-14, 16], lahore: [14, -6], gujranwala: [-10, 20], sialkot: [14, 0],
  sargodha: [-14, -6], islamabad: [14, 4], peshawar: [-12, -6], abbottabad: [14, -2], gwadar: [14, 4], gilgit: [14, 2],
};
// Waypoints: no dot or label on the map — only used to bend route lines along real roads.
const WAYPOINTS = [
  { id: 'ormara',  name: 'Ormara',  wp: true, lat: 25.21, lon: 64.64 },
  { id: 'pasni',   name: 'Pasni',   wp: true, lat: 25.26, lon: 63.47 },
  { id: 'hoshab',  name: 'Hoshab',  wp: true, lat: 26.02, lon: 63.05 },
  { id: 'panjgur', name: 'Panjgur', wp: true, lat: 26.97, lon: 64.10 },
  { id: 'khuzdar', name: 'Khuzdar', wp: true, lat: 27.81, lon: 66.61 },
  { id: 'kalat',   name: 'Kalat',   wp: true, lat: 29.03, lon: 66.59 },
  { id: 'loralai', name: 'Loralai', wp: true, lat: 30.37, lon: 68.60 },
  { id: 'dgkhan',  name: 'D.G. Khan', wp: true, lat: 30.05, lon: 70.64 },
  { id: 'zhob',    name: 'Zhob',    wp: true, lat: 31.34, lon: 69.45 },
  { id: 'dikhan',  name: 'D.I. Khan', wp: true, lat: 31.83, lon: 70.90 },
  { id: 'kohat',   name: 'Kohat',   wp: true, lat: 33.58, lon: 71.44 },
];
out.cities = [...CITIES, ...WAYPOINTS].map((c) => {
  const [x, y] = project(c.lon, c.lat);
  const [dx, dy] = LABEL_NUDGE[c.id] || [12, 0];
  return { ...c, x: +x.toFixed(1), y: +y.toFixed(1), lx: +(x + dx).toFixed(1), ly: +(y + dy).toFixed(1) };
});

// Area labels (neighbouring countries and sea) — geographic anchor points.
const AREA_LABELS = [
  { text: 'ARABIAN SEA', lat: 22.55, lon: 65.0, cls: 'sea' },
  { text: 'AFGHANISTAN', lat: 32.0, lon: 64.6, cls: 'land' },
  { text: 'IRAN', lat: 27.6, lon: 60.3, cls: 'land' },
  { text: 'INDIA', lat: 26.2, lon: 75.4, cls: 'land' },
  { text: 'CHINA', lat: 36.6, lon: 79.2, cls: 'land' },
];
out.labels = AREA_LABELS.map((l) => {
  const [x, y] = project(l.lon, l.lat);
  return { text: l.text, cls: l.cls, x: +x.toFixed(1), y: +y.toFixed(1) };
});

const banner = '// Generated by tools/build-map.mjs — Natural Earth 1:50m admin-0 countries (public domain).\n// Do not edit by hand; re-run the script instead.\n';
fs.writeFileSync(OUT, banner + 'window.RASTA_GEO = ' + JSON.stringify(out) + ';\n');
console.log(`geo.js written: ${(fs.statSync(OUT).size / 1024).toFixed(1)} KB · countries ${out.countries.length} · cities ${out.cities.length}`);
if (CHECK) console.log(out.cities.map((c) => `${c.id.padEnd(11)} x=${String(c.x).padStart(6)} y=${String(c.y).padStart(6)}`).join('\n'));
