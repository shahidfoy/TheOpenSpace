// SHIBUYA'S ENTRANCE (渋谷入口, toward the city): the slip road that climbs from Route 246 at Dogenzaka-ue to the
// expressway's north side. The survey has only its plain solid, no road surface, so it isn't in expressway.mjs' cut: its
// course and breadth are measured here on that solid's top, its height is one even climb from the street to the deck.
//
//   node scripts/plateau/entryRamp.mjs [path to the unpacked 3D Tiles folder]   (a few seconds; after expressway.mjs)
import fs from 'node:fs';
import path from 'node:path';
import { readB3dm, primitives, geodetic, leaves } from './b3dm.mjs';
import { tidy } from '../../src/render/osm/expressway.js';

const SRC = process.argv[2] || 'C:/TAMAMO/game-assets/plateau/x', FILE = path.resolve('public/plateau/shibuya/expressway.json');
const ANCHOR = { lat: 35.6595, lon: 139.7005 }, GEOID = 36.75, cl = Math.cos((ANCHOR.lat * Math.PI) / 180), LANE = 2.6;
const FOOT = 53, SOLID = [60, 86], END = 87; // (sections of the main line beside it: where it leaves the street, where the solid can be measured, where it reaches the deck's side)

const tri = [], box = { s: ANCHOR.lat - 640 / 111195, n: ANCHOR.lat - 380 / 111195, w: ANCHOR.lon - 660 / 111195 / cl, e: ANCHOR.lon - 400 / 111195 / cl };
const dir = path.join(SRC, '13113_shibuya-ku_pref_2025_citygml_1_op_brid_3dtiles_lod2');
for (const l of leaves(path.join(dir, 'tileset.json'), box)) {
  const { doc, rtc } = await readB3dm(path.join(dir, l.uri));
  for (const p of primitives(doc, rtc)) {
    const P = [];
    for (let i = 0; i < p.pos.length; i += 3) { const g = geodetic(p.pos[i], p.pos[i + 1], p.pos[i + 2]); P.push([(g.lon - ANCHOR.lon) * 111195 * cl, g.h - GEOID, -(g.lat - ANCHOR.lat) * 111195]); }
    for (let t = 0; t < p.idx.length; t += 3) tri.push([0, 1, 2].map((e) => P[p.idx[t + e]]));
  }
}
const top = (x, z, over) => {
  let best = null;
  for (const [a, b, c] of tri) {
    const det = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    if (Math.abs(det) < 1e-6) continue;
    const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / det, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / det, y = u * a[1] + v * b[1] + (1 - u - v) * c[1];
    if (u >= 0 && v >= 0 && u + v <= 1 && y < over && (best == null || y > best)) best = y;
  }
  return best;
};
const xw = JSON.parse(fs.readFileSync(FILE, 'utf8'));
xw.lines = xw.lines.filter((l) => l.id !== 'entry');
const M = tidy(structuredClone(xw)).lines[0].s, off = [];
// its middle, across from the main line's own: the run of its top that begins past the main deck's edge
for (let k = SOLID[0]; k <= SOLID[1]; k++) {
  const q = M[k]; let a = null, b = null;
  for (let o = q[6] + 1.2; o < 24; o += 0.1) { const y = top(q[0] + q[4] * o, q[2] - q[3] * o, q[1] + 2); if (y != null && y < q[1] - 0.5) { a ??= o; b = o; } }
  if (a != null && b - a > 3) off.push([k, (a + b) / 2, b]);
}
const at = (k) => { if (k <= off[0][0]) return off[0][1]; for (let i = 1; i < off.length; i++) if (k <= off[i][0]) { const t = (k - off[i - 1][0]) / (off[i][0] - off[i - 1][0]); return off[i - 1][1] + (off[i][1] - off[i - 1][1]) * t; } return off[off.length - 1][1]; };
const soft = (k) => { let s = 0, w = 0; for (let d = -6; d <= 6; d++) { const g = Math.exp((-d * d) / 12); s += at(k + d) * g; w += g; } return s / w; };
// evenly up: a tenth of its length to come up from the street's slope, and as much to go over into the deck's
const y0 = M[FOOT][9] + 0.25, y1 = M[END][1] - 0.03, n = END - FOOT, c = 0.16, m = 1 / (1 - c), rise = (t) => (t < c ? (m * t * t) / (2 * c) : t > 1 - c ? 1 - (m * (1 - t) ** 2) / (2 * c) : m * (t - c / 2));
const S = [];
for (let i = 0; i <= n; i++) { const k = FOOT + i, q = M[k], o = -soft(k); S.push([q[0] - q[4] * o, y0 + (y1 - y0) * rise(i / n), q[2] + q[3] * o, q[3], q[4], -LANE, LANE, 0, 0, q[9] > -900 ? q[9] : -999, -999, -999, -999]); }
S.forEach((q, i) => { const a = S[Math.max(0, i - 1)], b = S[Math.min(n, i + 1)], l = Math.hypot(b[0] - a[0], b[2] - a[2]); q[3] = (b[0] - a[0]) / l; q[4] = (b[2] - a[2]) / l; });
xw.lines.push({ id: 'entry', step: 4, run: 7, s: S.map((q) => q.map((v) => +v.toFixed(3))), piers: [] });
fs.writeFileSync(FILE, JSON.stringify(xw));
let g = 0; for (let i = 1; i <= n; i++) g = Math.max(g, (S[i][1] - S[i - 1][1]) / Math.hypot(S[i][0] - S[i - 1][0], S[i][2] - S[i - 1][2]));
console.log(`entry: ${S.length} sections, ${y0.toFixed(1)} → ${y1.toFixed(1)} m, at most ${(g * 100).toFixed(1)} %, ${off[0][1].toFixed(1)} → ${off[off.length - 1][1].toFixed(1)} m beside the main line`);
