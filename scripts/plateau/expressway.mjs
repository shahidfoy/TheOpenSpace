// THE EXPRESSWAY'S LINE: Shuto Route 3 (首都高速3号渋谷線) as PLATEAU surveyed it, cut into cross-sections for the game
// to dress (src/render/osm/expressway.js: barriers, sound walls, girders, piers, lamps, gantries, lane lines).
//
//   node scripts/plateau/expressway.mjs [path to the unpacked 3D Tiles folder]   (about 20 s)
//
// The survey has its road surface (deck, median, the slip road) and a plain solid under it, nothing else. Here its
// centre line is walked in steps of STEP metres, and at each the surface is cut square across. Written to
// public/plateau/shibuya/expressway.json, in the zone's frame (build-shibuya.mjs: metres east, up, south):
//   lines[].s   per section: x, y, z, tangent x, tangent z, left edge, right edge, median left, median right (metres
//               across, + to the right going on; median 0, 0: none), height of the street under it, of one over it (the
//               tunnel), of the ground beside its left and right edges (-999: none)
//   lines[].piers  [section, street height, foot offset, ...]: where a pier can stand without blocking a lane
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { readB3dm, primitives, geodetic, leaves } from './b3dm.mjs';

const ANCHOR = { lat: 35.6595, lon: 139.7005 }, REACH = 1000, GEOID = 36.75, STEP = 4, NAME = /首都高速3号/;
// where each line starts, and which way it sets off
const LINES = [
  { id: 'main', from: [-713, 646], dir: [0.87, -0.5], pick: (id) => !RAMPS.has(id) },
  { id: 'ramp', from: [-441, 422], dir: [0.95, -0.3], pick: (id) => RAMPS.has(id) },
];
const RAMPS = new Set(['tran_7d4534bf-17b2-49a3-8225-08f690796f01']);

// triangles in 8 m bins
class Bins {
  constructor() { this.m = new Map(); }
  add(q) {
    for (let i = Math.floor(Math.min(q[0], q[3], q[6]) / 8); i <= Math.floor(Math.max(q[0], q[3], q[6]) / 8); i++)
      for (let j = Math.floor(Math.min(q[2], q[5], q[8]) / 8); j <= Math.floor(Math.max(q[2], q[5], q[8]) / 8); j++) { const k = i * 4096 + j; let a = this.m.get(k); if (!a) this.m.set(k, (a = [])); a.push(q); }
  }
  at(x, z) { // every surface's height there
    const out = [];
    for (const q of this.m.get(Math.floor(x / 8) * 4096 + Math.floor(z / 8)) || []) {
      const det = (q[5] - q[8]) * (q[0] - q[6]) + (q[6] - q[3]) * (q[2] - q[8]);
      if (Math.abs(det) < 1e-9) continue;
      const a = ((q[5] - q[8]) * (x - q[6]) + (q[6] - q[3]) * (z - q[8])) / det, b = ((q[8] - q[2]) * (x - q[6]) + (q[0] - q[6]) * (z - q[8])) / det;
      if (a >= -1e-6 && b >= -1e-6 && a + b <= 1 + 1e-6) out.push(a * q[1] + b * q[4] + (1 - a - b) * q[7]);
    }
    return out;
  }
}

export async function buildExpressway(SRC, OUT) {
  const cl = Math.cos((ANCHOR.lat * Math.PI) / 180), pad = REACH;
  const box = { s: ANCHOR.lat - pad / 111195, n: ANCHOR.lat + pad / 111195, w: ANCHOR.lon - pad / 111195 / cl, e: ANCHOR.lon + pad / 111195 / cl };
  const dir = path.join(SRC, '13113_shibuya-ku_pref_2025_citygml_1_op_tran_3dtiles_lod3');
  const deck = new Map(LINES.map((l) => [l.id, new Bins()])), median = new Bins(), car = new Bins(), walk = new Bins(), cross = new Bins();
  for (const l of leaves(path.join(dir, 'tileset.json'), box)) {
    const { doc, bt, rtc } = await readB3dm(path.join(dir, l.uri));
    for (const p of primitives(doc, rtc)) {
      const n = p.pos.length / 3, P = new Float64Array(n * 3), what = new Map();
      for (let i = 0; i < n; i++) { const g = geodetic(p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]); P[i * 3] = (g.lon - ANCHOR.lon) * 111195 * cl; P[i * 3 + 1] = g.h - GEOID; P[i * 3 + 2] = -(g.lat - ANCHOR.lat) * 111195; }
      for (let t = 0; t < p.idx.length; t += 3) {
        const b = p.batch ? p.batch[p.idx[t]] : 0;
        let w = what.get(b);
        if (!w) { let a = bt.attributes?.[b]; if (typeof a === 'string') a = JSON.parse(a); const up = a?.ancestors?.[0] || {}; what.set(b, (w = { fn: a?.['tran:function'], exp: NAME.test(up['gml:name'] || ''), id: up['gml:id'] })); }
        const q = [0, 1, 2].flatMap((e) => { const v = p.idx[t + e]; return [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]; });
        if (w.exp) { for (const L of LINES) if (L.pick(w.id)) deck.get(L.id).add(q); if (w.fn === '島') median.add(q); }
        else { (w.fn === '車道部' || w.fn === '車道交差部' ? car : walk).add(q); if (w.fn === '車道交差部') cross.add(q); }
      }
    }
  }
  const lines = [];
  for (const L of LINES) {
    const D = deck.get(L.id), S = [];
    let [x, z] = L.from, [tx, tz] = L.dir, y = null;
    { const l = Math.hypot(tx, tz); tx /= l; tz /= l; }
    const at = (px, pz) => { let best = null; for (const h of D.at(px, pz)) if (y == null || Math.abs(h - y) < 2.5) if (best == null || (y == null ? h > best : Math.abs(h - y) < Math.abs(best - y))) best = h; return best; };
    for (let guard = 0; guard < 600 && Math.abs(x) < REACH && Math.abs(z) < REACH; guard++) {
      const nx = -tz, nz = tx; // (to the right, going on: x east, z south)
      // out from the middle both ways to the surface's edges (over gaps up to 3 m: the two carriageways part)
      const edge = (sd) => { let last = null, gap = 0; for (let o = 0; o < 26; o += 0.1) { if (at(x + nx * sd * o, z + nz * sd * o) != null) { last = o; gap = 0; } else if ((gap += 0.1) > (last == null ? 6 : 3)) break; } return last; };
      const r = edge(1), l = edge(-1);
      if (r == null && l == null) break;
      const R = r ?? 0, Lf = -(l ?? 0), mid = (R + Lf) / 2;
      const cx = x + nx * mid, cz = z + nz * mid, h = [at(cx, cz), at(cx + nx * 3, cz + nz * 3), at(cx - nx * 3, cz - nz * 3), at(cx + nx * 5, cz + nz * 5)].find((v) => v != null) ?? y;
      if (h == null) break;
      y = h;
      const half = (R - Lf) / 2;
      let m0 = null, m1 = null;
      for (let o = -half; o <= half; o += 0.1) if (median.at(cx + nx * o, cz + nz * o).some((v) => Math.abs(v - y) < 2)) { m0 ??= o; m1 = o; }
      if (m0 != null && m1 - m0 > 6) m0 = m1 = null;
      let g = -999;
      for (const v of [...car.at(cx, cz), ...walk.at(cx, cz)]) if (v < y + 1) g = Math.max(g, v);
      // a street over it (the tunnel), and the ground beside each edge (a trench where that is higher)
      let over = -999;
      for (const v of [...car.at(cx, cz), ...walk.at(cx, cz)]) if (v > y + 4) over = Math.max(over, v);
      const side = (sd) => { let b = -999; for (let o = half + 1; o < half + 7; o += 1) for (const v of [...car.at(cx + nx * sd * o, cz + nz * sd * o), ...walk.at(cx + nx * sd * o, cz + nz * sd * o)]) if (Math.abs(v - y) < 12 && (b < -900 || Math.abs(v - y) < Math.abs(b - y))) b = v; return b; };
      S.push([cx, y, cz, tx, tz, -half, half, m0 ?? 0, m1 ?? 0, g, over, side(-1), side(1)]);
      // on along the line, turning toward where its middle goes
      const px = cx + tx * STEP, pz = cz + tz * STEP;
      if (S.length > 2) { const a = S[S.length - 3], dx = cx - a[0], dz = cz - a[2], d = Math.hypot(dx, dz) || 1; tx = tx * 0.5 + (dx / d) * 0.5; tz = tz * 0.5 + (dz / d) * 0.5; const l2 = Math.hypot(tx, tz); tx /= l2; tz /= l2; }
      x = px; z = pz;
    }
    // (the surface runs on past the zone's square, as far as the survey goes: its last polygon is cut off at a slant,
    // so the line stops where it is still its full width)
    { const w = S.map((q) => q[6]).sort((a, b) => a - b)[S.length >> 1]; while (S.length > 9 && S[S.length - 1][6] < w * 0.93) S.pop(); while (S.length > 9 && S[0][6] < w * 0.8) S.shift(); }
    // smoothed (the survey's polygons step a little), the tangents from the smoothed line
    for (let it = 0; it < 6; it++) { const C = S.map((q) => q.slice()); for (let i = 1; i < S.length - 1; i++) for (const k of [0, 1, 2, 5, 6]) S[i][k] = (C[i - 1][k] + 2 * C[i][k] + C[i + 1][k]) / 4; }
    S.forEach((q, i) => { const a = S[Math.max(0, i - 1)], b = S[Math.min(S.length - 1, i + 1)], dx = b[0] - a[0], dz = b[2] - a[2], d = Math.hypot(dx, dz) || 1; q[3] = dx / d; q[4] = dz / d; });
    // piers, about every 32 m where there is headroom: down the middle, between Route 246's two carriageways (where
    // the real ones stand), never in a junction; else two legs on the nearest ground off the lanes each side
    const piers = [];
    for (let i = 5; i < S.length - 2; ) {
      let best = null;
      for (let k = i - 2; k <= Math.min(S.length - 1, i + 2); k++) {
        const [sx, sy, sz, ax, az, , , , , g] = S[k];
        if (g < -900 || sy - g < 6) continue;
        const free = (o) => { // no lane within 0.9 m of this offset, and the ground's height there
          let gy = null;
          for (const e of [-0.9, 0, 0.9]) for (const f of [-0.9, 0, 0.9]) {
            const wx = sx - az * (o + e) + ax * f, wz = sz + ax * (o + e) + az * f;
            if (car.at(wx, wz).some((v) => v < sy - 4)) return null;
            for (const v of walk.at(wx, wz)) if (v < sy - 4) gy = Math.max(gy ?? -999, v);
          }
          return gy;
        };
        let c = null;
        if (![-5, -2.5, 0, 2.5, 5].some((f) => cross.at(sx + ax * f, sz + az * f).some((v) => v < sy - 4))) c = { score: 10 - Math.abs(k - i) * 0.4, legs: [0], g };
        if (!c) {
          const leg = (sd) => { for (let o = 6; o <= 16.5; o += 0.5) { const gy = free(o * sd); if (gy != null) return [o * sd, gy]; } return null; };
          const a = leg(-1), b = leg(1);
          if (a && b) c = { score: 4 - (Math.abs(a[0]) + b[0]) * 0.05 - Math.abs(k - i) * 0.1, legs: [a[0], b[0]], g: Math.min(a[1], b[1]) };
        }
        if (c && (!best || c.score > best.score)) best = { ...c, k };
      }
      if (best) { piers.push([best.k, +best.g.toFixed(2), ...best.legs.map((v) => +v.toFixed(2))]); i = best.k + 8; } else i += 2;
    }
    lines.push({ id: L.id, step: STEP, s: S.map((q) => q.map((v) => +v.toFixed(3))), piers });
    const cm = S.reduce((s, q) => s + (q[9] > -900 ? 1 : 0), 0);
    console.log(`expressway ${L.id}: ${S.length} sections (${S.length * STEP} m), ${cm} over a street, ${piers.length} piers (${piers.filter((p) => p.length === 3).length} on the island)`);
  }
  fs.writeFileSync(path.join(OUT, 'expressway.json'), JSON.stringify({ lines }));
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await buildExpressway(process.argv[2] || 'C:/TAMAMO/game-assets/plateau/x', path.resolve('public/plateau/shibuya'));
