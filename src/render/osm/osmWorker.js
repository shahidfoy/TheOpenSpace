import { Highways, mouths } from './highway.js';
import { planTunnels } from './tunnelPlan.js';
import { VectorTile } from '@mapbox/vector-tile';
import Pbf from 'pbf';
import earcut from 'earcut';
import { areaAt, bridgeAreas, flatOn } from './bridgeAreas.js';
import { trackGaps } from './trackGaps.js';
import { cutGreen, offTracks } from './cutGreen.js';
import { yardsOf } from './railYard.js';
import { deckOf, inDeck } from '../../data/trackDecks.js';
import { railways } from './railWorker.js';
import { makeRoom } from './roadRoom.js';
import { mouthsRound, withRamps } from './tunnelRamps.js';
import { cutEdge } from './cutEdge.js';
import { onTheLevel, spotsOf } from './levelBridges.js';
import { railGrade, gradeAt, railsRound, trackSides, tunnelOf, isRail } from './railGrade.js';
import { setOf, unitsOf } from './shading/rooms.js';
import { WM, wetAt } from './waterMask.js';
import { LANDMARKS } from '../../data/landmarks.js';
import { inOutline } from '../../data/shinagawa.js';
import { endAtShell } from '../../data/ohashi.js';
import { lanesOfTile, alongside } from '../../data/lanes.js';
import { cutOfTile, planned, inCut, inBore, onCross, linked, covered as roofed, dropped, landOf, plantsOf, table } from '../../data/cuts.js';
import { PLATEAU_ZONES, zoneBox } from '../../data/plateau.js';
import { PLATEAU_GAPS } from '../../data/plateauGaps.js';
import { BAY, WALLS, REGION_WALLS, lin, CHIMNEY } from './palettes.js';
import { FLAT, ZINC, LEAD, roofMix, pickRoof, hasSlope, isHip, spireRoof, slopeUV, packSlope } from './roofs.js';

// Decodes one OpenStreetMap vector tile (OpenMapTiles schema, served by OpenFreeMap) into flat geometry
// buffers, off the main thread. Everything is in tile-local metres: x east, z south from the tile's NW
// corner, y up from the ground. Ground heights aren't known here, so each vertex also carries the
// tile-space point the main thread samples the terrain at.
//
// What is REAL here (from OSM): every building's outline, height, min height and colour (building:colour
// or building:material, where mapped); every road, its class, one-way-ness and bridges; every shop, café,
// restaurant… with its real name and position (signs and shopfronts go on the building it sits in); parks
// and woods (trees). What is a guess: a facade style per building (from its height, size, colour and the
// region), the shape of small houses' roofs, and where the street props stand.

const EXT = 4096;
// city pavements: the kerb's height above the road (m); the dropped kerb at a junction is at road level up to
// KERB_DROP[0] m from the junction node along the street, then ramps up to full height at KERB_DROP[1]
const KERB = 0.13, KERB_DROP = [6.5, 8.5];
// the outer edge of a raised pavement skirts down to the ground (the ribbons float ROAD_LIFT above the terrain)
const ROAD_SKIRT = 0.12; // = ROAD_LIFT (osmLayer.js)
// how far below the ground a skirt reaches: the terrain mesh between two ribbon vertices can dip under the line
// joining them, so a skirt that stops at the ground leaves a slit of daylight under the edge (a floating sheet)
const SKIRT_DEEP = ROAD_SKIRT + 0.45;
const BACK = 2, PATH_EDGE = 0.6; // how far out a pavement's back / a path's edges slope down to the ground (m)
// road class → [half width m, kind, class id]: kind 0 asphalt, 1 rail, 2 path / track
const ROAD = {
  motorway: [7.5, 0, 0], trunk: [6.5, 0, 1], primary: [5.5, 0, 2], secondary: [4.8, 0, 3], tertiary: [4.2, 0, 4],
  minor: [3.4, 0, 5], service: [2.4, 0, 6], raceway: [5, 0, 7], busway: [3.4, 0, 8], track: [1.8, 2, 9], path: [0.9, 2, 10],
  rail: [1.6, 1, 11], transit: [1.4, 1, 12],
};
// POI classes that get a shopfront and a sign; the rest (bus stops, schools…) don't
const SHOPS = new Set(['shop', 'grocery', 'fast_food', 'clothing_store', 'bar', 'restaurant', 'cafe', 'bakery', 'bank', 'pharmacy',
  'hairdresser', 'ice_cream', 'alcohol_shop', 'beer', 'laundry', 'butcher', 'art_gallery', 'lodging', 'car', 'bicycle', 'florist',
  'jewelry', 'optician', 'books', 'music', 'mobile_phone', 'electronics', 'furniture', 'hardware', 'gift', 'shoes', 'convenience',
  'cinema', 'theatre', 'post', 'doctors', 'dentist', 'veterinary', 'karaoke', 'nightclub', 'pub', 'atm']);
const AWNING = new Set(['cafe', 'restaurant', 'bakery', 'ice_cream', 'bar', 'pub', 'grocery', 'florist', 'beer']);

function hexRGB(c) {
  if (!c) return null;
  const named = { white: [0.95, 0.95, 0.93], beige: [0.9, 0.85, 0.74], brown: [0.55, 0.4, 0.3], grey: [0.6, 0.6, 0.6], gray: [0.6, 0.6, 0.6], lightgrey: [0.8, 0.8, 0.8], silver: [0.78, 0.79, 0.8], black: [0.25, 0.25, 0.27], red: [0.72, 0.32, 0.27], teal: [0.4, 0.62, 0.64], blue: [0.45, 0.58, 0.75], yellow: [0.92, 0.85, 0.55], lightyellow: [0.96, 0.93, 0.78], green: [0.5, 0.66, 0.5], orange: [0.9, 0.62, 0.4], pink: [0.92, 0.75, 0.75], tan: [0.82, 0.71, 0.55], cream: [0.95, 0.92, 0.82] };
  if (named[c]) return named[c];
  const m = /^#?([0-9a-f]{6})$/i.exec(c);
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
const ringArea = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j].x - r[i].x) * (r[j].y + r[i].y); return a; };
function inPoly(x, z, P) { // P: flat [x, z, ...]
  let c = false;
  for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) {
    const xi = P[i], zi = P[i + 1], xj = P[j], zj = P[j + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
// the point d metres along a polyline (flat [x, z, ...], run: cumulative lengths) and its left normal
function pointAt(pts, run, d) {
  const n = run.length;
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (run[m] <= d) lo = m; else hi = m; }
  while (run[hi] - run[lo] < 1e-6 && (lo > 0 || hi < n - 1)) { if (hi < n - 1) hi++; else lo--; } // repeated points
  const L = run[hi] - run[lo] || 1e-9, t = Math.max(0, Math.min(1, (d - run[lo]) / L));
  const dx = (pts[hi * 2] - pts[lo * 2]) / L, dz = (pts[hi * 2 + 1] - pts[lo * 2 + 1]) / L;
  return { x: pts[lo * 2] + dx * L * t, z: pts[lo * 2 + 1] + dz * L * t, nx: -dz, nz: dx };
}
// a seeded random stream
function rng(seed) { let s = (seed >>> 0) || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }

class Buf {
  constructor() { this.a = []; }
  push(...v) { for (const x of v) this.a.push(x); }
  get length() { return this.a.length; }
  f32() { return new Float32Array(this.a); }
  u32() { return new Uint32Array(this.a); }
}

// a spatial hash of building outlines, for "is this point inside a building?" and "which building is this shop in?"
class Grid {
  constructor(cell) { this.c = cell; this.m = new Map(); }
  add(i, x0, z0, x1, z1) {
    for (let gx = Math.floor(x0 / this.c); gx <= Math.floor(x1 / this.c); gx++) for (let gz = Math.floor(z0 / this.c); gz <= Math.floor(z1 / this.c); gz++) {
      const k = gx * 65536 + gz; let a = this.m.get(k); if (!a) this.m.set(k, (a = [])); a.push(i);
    }
  }
  near(x, z) { return this.m.get(Math.floor(x / this.c) * 65536 + Math.floor(z / this.c)) || []; }
}

// points along every street (sampled every 6 m, in 24 m cells), so a building's signs can go on the wall that
// faces one; the full road build runs after the buildings
// facadeKit.js's hash, for what both must decide alike
const kitHash = (a, b, c) => { let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// is (x, y) inside this ring of tile points?
function ringHas(r, x, y) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i].y > y) !== (r[j].y > y) && x < ((r[j].x - r[i].x) * (y - r[i].y)) / (r[j].y - r[i].y) + r[i].x) c = !c;
  return c;
}
// WHAT STANDS ON WHAT. Many buildings are mapped in parts, the upper ones starting some way up (render_min_height). Where
// nothing drawn reaches up to one, it hung in the air. Each raised part's ring → where it starts: m (its own height, or
// down on the highest thing under it, or 0: the ground), sink (how far its walls go on into what it stands on), posts
// (a thin canopy: at its corners) or gone (over a street, with nothing to hold it). bears: the rings something stands on
function restingPlaces(parts, standsUnder, streets, k) {
  const out = new Map(), bears = out.bears = new Set(), moved = [], cells = new Map(), C = 64, box = (r) => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const p of r) { a = Math.min(a, p.x * k); b = Math.min(b, p.y * k); c = Math.max(c, p.x * k); d = Math.max(d, p.y * k); } return [a, b, c, d]; };
  const drawn = parts.filter((q) => !q.hide || (q.h > 12 && standsUnder(q.ring, q.h)));
  for (const q of drawn) {
    const B = q.box = box(q.ring);
    for (let i = Math.floor(B[0] / C); i <= Math.floor(B[2] / C); i++) for (let j = Math.floor(B[1] / C); j <= Math.floor(B[3] / C); j++) { const c = i * 65536 + j, l = cells.get(c); if (l) l.push(q); else cells.set(c, [q]); }
  }
  let on = null; // (the ring of what `at` found)
  const at = (x, z, f) => { let best = 0; on = null; for (const o of cells.get(Math.floor(x / C) * 65536 + Math.floor(z / C)) || []) { const B = o.box; if (x < B[0] || x > B[2] || z < B[1] || z > B[3] || !f(o) || !ringHas(o.ring, x / k, z / k) || o.holes?.some((h) => ringHas(h, x / k, z / k))) continue; if (o.h > best || !on) { best = Math.max(o.h, 0.01); on = o.ring; } } return best; };
  // (lowest first: what one comes down to is there for the next one up)
  for (const q of drawn.filter((o) => o.m > 0).sort((a, b) => a.m - b.m)) {
    const [x0, z0, x1, z1] = q.box, tops = [], under = new Set();
    let street = false;
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
      const x = x0 + ((x1 - x0) * (i + 0.5)) / 6, z = z0 + ((z1 - z0) * (j + 0.5)) / 6;
      if (!ringHas(q.ring, x / k, z / k)) continue;
      const t = at(x, z, (o) => o !== q && o.m < q.m - 0.5);
      tops.push(t);
      if (t > q.m - 1.5) under.add(on);
      if (t < 1 && streets.near(x, z) < 3) street = true;
    }
    if (!tops.length) tops.push(at(q.x, q.z, (o) => o !== q && o.m < q.m - 0.5));
    const held = tops.filter((t) => t > q.m - 1.5).length / tops.length;
    // (a tower over a narrower core or half on a podium: the rest of its foot hung a few storeys up. Down to what is there)
    if (held > 0.5 && held < 0.9 && q.h - q.m >= 25 && q.m <= 20 && !street) {
      const m = Math.min(...tops) > 1 ? Math.min(...tops) : 0;
      moved.push([q, q.m]); q.m = m;
      out.set(q.ring, { m, sink: m ? 0.5 : 0 });
      continue;
    }
    if (held > 0.5) { for (const o of under) bears.add(o); out.set(q.ring, { m: q.m, sink: held > 0.99 ? Math.min(8, q.m * 0.6) : 0.5 }); continue; }
    // held at its side, by a building as high as it? (a balcony, an awning, a bridge between two)
    const n = q.ring.length - 1, side = [];
    for (let i = 0; i < n; i++) {
      const a = q.ring[i], b = q.ring[i + 1], dx = (b.x - a.x) * k, dz = (b.y - a.y) * k, L = Math.hypot(dx, dz) || 1, mx = (a.x * k + b.x * k) / 2, mz = (a.y * k + b.y * k) / 2;
      for (const e of [0.7, -0.7]) if (at(mx - (dz / L) * e, mz + (dx / L) * e, (o) => o !== q && o.m < q.m - 0.5 && o.h > q.m + 0.3)) { side.push(L); break; }
    }
    const thin = q.h - q.m < 3.5;
    if (side.length && (thin || q.area < 60 || street)) { out.set(q.ring, { m: q.m, sink: 0 }); continue; }
    if (thin && q.m < 16) {
      if (q.area < 6) { out.set(q.ring, { gone: true }); continue; }
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, posts = [];
      for (let i = 0; i < n; i++) { // (a post in from each corner, not one on top of another, nor in a street)
        const x = q.ring[i].x * k, z = q.ring[i].y * k, d = Math.hypot(cx - x, cz - z) || 1, X = x + ((cx - x) / d) * Math.min(0.5, d * 0.3), Z = z + ((cz - z) / d) * Math.min(0.5, d * 0.3);
        if (streets.near(X, Z) > 2.5 && !posts.some((p) => Math.hypot(p[0] - X, p[1] - Z) < 3)) posts.push([X, Z]);
      }
      out.set(q.ring, posts.length > 1 ? { m: q.m, sink: 0, posts } : { gone: true });
      continue;
    }
    if (street && q.m > 4.5) { out.set(q.ring, held > 0 ? { m: q.m, sink: 0.5 } : { gone: true }); continue; }
    // down to what most of it is over: a lower roof, or the ground
    const some = tops.filter((t) => t > 1).sort((a, b) => a - b), m = some.length > tops.length * 0.5 ? some[0] : 0;
    moved.push([q, q.m]); q.m = m;
    out.set(q.ring, { m, sink: m ? Math.min(8, m * 0.6) : 0 });
  }
  for (const [q, m] of moved) q.m = m; // (the mapped heights again, for whoever asks after this)
  return out;
}
// THE HIGHWAYS UP ON THEIR DECKS, for what stands on them: how much of an outline (corners x k metres) lies over their lanes
function deckIndex(layer, S) {
  const k = S / EXT, seg = [];
  if (layer) for (let f = 0; f < layer.length; f++) {
    const feat = layer.feature(f), p = feat.properties;
    if (feat.type !== 2 || !/^(motorway|trunk)$/.test(p.class) || !p.brunnel || p.brunnel === 'ford' || p.layer < 0) continue;
    for (const line of feat.loadGeometry()) for (let i = 1; i < line.length; i++) seg.push([line[i - 1].x * k, line[i - 1].y * k, line[i].x * k, line[i].y * k, p.brunnel === 'bridge']);
  }
  return (r) => {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const v of r) { x0 = Math.min(x0, v.x * k); x1 = Math.max(x1, v.x * k); z0 = Math.min(z0, v.y * k); z1 = Math.max(z1, v.y * k); }
    const by = seg.filter((s) => Math.min(s[0], s[2]) < x1 + 5 && Math.max(s[0], s[2]) > x0 - 5 && Math.min(s[1], s[3]) < z1 + 5 && Math.max(s[1], s[3]) > z0 - 5);
    if (!by.some((s) => s[4])) return 0;
    let n = 0, on = 0;
    for (let x = x0 + 0.5; x < x1; x++) for (let z = z0 + 0.5; z < z1; z++) {
      if (!ringHas(r, x / k, z / k)) continue;
      n++;
      if (by.some((s) => { const ex = s[2] - s[0], ez = s[3] - s[1], u = Math.max(0, Math.min(1, ((x - s[0]) * ex + (z - s[1]) * ez) / (ex * ex + ez * ez || 1))); return (s[0] + ex * u - x) ** 2 + (s[1] + ez * u - z) ** 2 < 20; })) on++;
    }
    return n ? on / n : 0;
  };
}
// THE LANES OF THE BIGGER STREETS, for the small things the map has standing in them (the roof over a metro's stairs on a
// traffic island, a kiosk, a police box): as houses three storeys high they stood in the middle of the traffic.
// → how much of an outline (in tile points) lies on such a street
export function laneIndex(layer, S) {
  const k = S / EXT, seg = [];
  if (layer) for (let f = 0; f < layer.length; f++) {
    const feat = layer.feature(f), p = feat.properties;
    if (feat.type !== 2 || !/^(motorway|trunk|primary|secondary|tertiary)$/.test(p.class) || p.brunnel === 'tunnel' || p.brunnel === 'bridge') continue;
    const r = ROAD[p.class][0] * rampK(p) - 0.4;
    for (const line of feat.loadGeometry()) for (let i = 1; i < line.length; i++) seg.push([line[i - 1].x * k, line[i - 1].y * k, line[i].x * k, line[i].y * k, r * r]);
  }
  return (r) => {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const v of r) { x0 = Math.min(x0, v.x * k); x1 = Math.max(x1, v.x * k); z0 = Math.min(z0, v.y * k); z1 = Math.max(z1, v.y * k); }
    const by = seg.filter((s) => Math.min(s[0], s[2]) < x1 + 8 && Math.max(s[0], s[2]) > x0 - 8 && Math.min(s[1], s[3]) < z1 + 8 && Math.max(s[1], s[3]) > z0 - 8);
    if (!by.length) return 0;
    let n = 0, on = 0;
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
      const x = x0 + ((x1 - x0) * (i + 0.5)) / 8, z = z0 + ((z1 - z0) * (j + 0.5)) / 8;
      if (!ringHas(r, x / k, z / k)) continue;
      n++;
      if (by.some((s) => { const ex = s[2] - s[0], ez = s[3] - s[1], u = Math.max(0, Math.min(1, ((x - s[0]) * ex + (z - s[1]) * ez) / (ex * ex + ez * ez || 1))); return (s[0] + ex * u - x) ** 2 + (s[1] + ez * u - z) ** 2 < s[4]; })) on++;
    }
    return n ? on / n : 0;
  };
}
function streetIndex(layer, S) {
  const k = S / EXT, C = 24, cells = new Map(), key = (x, z) => (Math.floor(x / C) + 512) * 4096 + Math.floor(z / C) + 512;
  if (layer) for (let f = 0; f < layer.length; f++) {
    const feat = layer.feature(f), p = feat.properties, spec = ROAD[p.class];
    if (feat.type !== 2 || !spec || p.brunnel === 'tunnel' || p.indoor || (spec[1] === 2 && ((p.level || 0) !== 0 || (p.layer || 0) !== 0))) continue;
    for (const line of feat.loadGeometry()) for (let i = 1; i < line.length; i++) {
      const ax = line[i - 1].x * k, az = line[i - 1].y * k, bx = line[i].x * k, bz = line[i].y * k;
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 6));
      for (let j = 0; j <= n; j++) {
        const x = ax + ((bx - ax) * j) / n, z = az + ((bz - az) * j) / n, kk = key(x, z);
        let c = cells.get(kk); if (!c) cells.set(kk, (c = [])); c.push(x, z);
      }
    }
  }
  return { // distance to the nearest street point, up to 24 m (Infinity beyond)
    near(x, z) {
      let best = Infinity;
      const cx = Math.floor(x / C) + 512, cz = Math.floor(z / C) + 512;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const c = cells.get((cx + i) * 4096 + cz + j);
        if (c) for (let q = 0; q < c.length; q += 2) best = Math.min(best, Math.hypot(c[q] - x, c[q + 1] - z));
      }
      return best < C ? best : Infinity;
    },
  };
}
// WHICH OUTLINES ARE CHURCHES: ring → { kind, stained, colour, hash }, one entry shared by all the parts of one. A house
// of worship on the map is a point, and in a big city it is as often a chapel in an office tower or a hall over a shop as a
// building of its own. So an outline with one inside counts only if nothing on it is taller than a nave but a slender tower
// or a dome, and only what stands on that outline goes with it. In Europe a tall slender tower with nothing as high beside it
// (a town hall's, a city gate's) is old stone too; and what clings to its foot is of a piece with it.
function findChurches(parts, worship, shops, region, k) {
  const out = new Map(), C = 48, cells = new Map(), eu = region.eu;
  for (const q of parts) { const key = Math.floor(q.x / C) * 4096 + Math.floor(q.z / C), c = cells.get(key); if (c) c.push(q); else cells.set(key, [q]); }
  const near = (x, z, r) => {
    const l = [];
    for (let i = Math.floor((x - r) / C); i <= Math.floor((x + r) / C); i++) for (let j = Math.floor((z - r) / C); j <= Math.floor((z + r) / C); j++) for (const q of cells.get(i * 4096 + j) || []) if (Math.hypot(q.x - x, q.z - z) < r) l.push(q);
    return l;
  };
  const inRing = (r, x, z) => ringHas(r, x / k, z / k);
  const entry = (q, kind, stained) => ({ kind, stained, colour: q.colour, hash: (Math.round(q.x * 7) * 73856093 ^ Math.round(q.z * 7) * 19349663) >>> 0 });
  for (const w of worship) {
    for (const F of near(w.x, w.z, 90).sort((a, b) => b.area - a.area)) {
      if (F.m > 0 || F.area > 15000 || out.has(F.ring) || !inRing(F.ring, w.x, w.z)) continue;
      const on = near(F.x, F.z, 90).filter((q) => q !== F && inRing(F.ring, q.x, q.z));
      const inside = shops.reduce((n, s) => n + (Math.abs(s.x - F.x) < 90 && Math.abs(s.z - F.z) < 90 && inRing(F.ring, s.x, s.z) ? 1 : 0), 0);
      // (a nave: the corners of an apse and transepts set a tall one apart from an office outside Europe)
      const nave = (q) => q.h <= 35 || (eu ? q.h <= 65 : !region.asia && q.h <= 46 && q.ring.length > 12);
      const tower = (q) => q.hide || nave(q) || (!region.asia && F.area > 300 && (q.area < 150 || (eu && (q.area < 260 || q.area < Math.min(2500, F.area * 0.4)))));
      const itself = F.hide || nave(F) || (eu && (F.area < 260 || (F.ring.length > 24 && F.h < 160)));
      if (!itself || !on.every(tower) || inside >= (F.area < 600 ? 1 : 3)) continue;
      // (whole: one outline and one height, that of its dome or its tower: the nave's is guessed)
      const e = { ...entry(F, w.flat ? 2 : 1, !w.flat), whole: !F.hide && !on.length };
      out.set(F.ring, e);
      for (const q of on) out.set(q.ring, e);
    }
  }
  if (eu) for (const q of parts) {
    if (q.area >= 150 || q.h < 28 || out.has(q.ring) || (q.area < 80 && q.ring.length > 12 && !(q.m > 0))) continue; // (small, round and from the ground up: a factory chimney)
    const by = near(q.x, q.z, 60);
    // (but for the gallery it stands on itself: a thin stage a little wider than the tower)
    if (by.some((o) => o.area >= 150 && o.h > q.h * 0.7 && !out.has(o.ring) && !(o.m > 0 && o.h - o.m < 6 && o.area < 260 && inRing(o.ring, q.x, q.z)))) continue;
    // the whole column: its stages, turrets and oriels, in the stone of the lowest
    const col = by.filter((o) => o.area < 150 && !out.has(o.ring) && (o === q || o.ring.some((v) => near1(q.ring, v)) || inRing(q.ring, o.x, o.z) || inRing(o.ring, q.x, q.z)));
    const foot = col.reduce((a, o) => (o.area > 80 && o.m < a.m ? o : a), q), e = entry(foot, 1, false);
    // (what leans on something taller ends flat: a spire on it came out through the tower)
    for (const o of col) out.set(o.ring, { ...e, flat: !(o.m > 0) && col.some((t) => t.h > o.h + 3 && t.area > o.area * 0.5) });
  }
  // (within a couple of metres of a ring's corners' box)
  function near1(r, v) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of r) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    const g = 0.5 / k;
    return v.x > x0 - g && v.x < x1 + g && v.y > y0 - g && v.y < y1 + g;
  }
  return out;
}
function buildings(layer, S, region, pois, skip, streets, worship, quiet = [], onDeck = null, inLanes = null, lifts = []) {
  const gates = [];
  const pos = new Buf(), nrm = new Buf(), uv = new Buf(), col = new Buf(), bid = new Buf(), fac = new Buf();
  const samples = new Buf(), sampleOff = new Buf();
  const crowns = []; // the screens on the towers' roofs, end to end: [building, foot and top over its collider's top, corners, x, z, ...]
  const footprints = []; // collisions: [{ ring: [x, z, ...], h, minH }]
  const walls = new Buf(), roofs = new Buf();
  const gone = []; // the outlines left out for landmarks
  const grid = new Grid(48), outlines = []; // per building: { P (flat outer ring), x0, z0, x1, z1 }
  const signs = [];
  const roofing = roofMix(region.lat, region.lon); // what roofs are made of here (roofs.js)
  const roofItems = []; // [type, x, z, rotY, height above the building's base, building index]
  // street walls for the facade kit (fire escapes, balconies, AC units, window boxes, placed near the camera):
  // [ax, az, bx, bz, nx, nz, style, flags, seed, h, bays, building] per outer wall edge, as the facade shader sees it
  const fwall = new Buf();
  const fronts = new Buf(); // a point on the pavement every few metres along every shop wall: x, z (nightLights.js lights them)
  let nb = 0;
  const shopWalls = []; // the building in hand's shop walls: [first vertex, its place in fwall or -1, ax, az, bx, bz, bays]
  const doorWalls = []; // per building with a front door: [its index, a house?, wall, ...] (a wall: [first vertex, its place in fwall or -1, ax, az, bx, bz, nx, nz, bays])
  const k = S / EXT;
  const quad = (a, b, c, d, n, color, f, uvs, into) => { // a b c d counter-clockwise seen from outside
    const s = pos.length / 3;
    for (const p of [a, b, c, d]) { pos.push(p[0], p[1], p[2]); nrm.push(n[0], n[1], n[2]); col.push(color[0], color[1], color[2]); bid.push(nb - 1); fac.push(f[0], f[1], f[2], f[3]); }
    uv.push(...uvs);
    into.push(s, s + 1, s + 2, s, s + 2, s + 3);
  };
  const faceN = (a, b, c) => { // normal of triangle a b c
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1;
    return [nx / l, ny / l, nz / l];
  };
  // shops by position, matched to the building they stand in
  const shopAt = pois.map((p) => ({ ...p, used: false }));
  // every outline first, on its own: which are churches, and what stands on what, can't be told one at a time
  const geoms = [], parts = [];
  for (let f = 0; f < layer.length; f++) {
    const feat = layer.feature(f), q = feat.properties, m = +q.render_min_height || 0;
    const rings = geoms[f] = feat.loadGeometry();
    let neg;
    for (const r of rings) {
      const a = r.length > 3 ? ringArea(r) : 0;
      if (a !== 0 && (neg ??= a < 0) !== a < 0) { (parts[parts.length - 1].holes ||= []).push(r); continue; } // (a courtyard, or the place of a taller part)
      if (a === 0) continue;
      let x = 0, z = 0;
      for (let i = 1; i < r.length; i++) { x += r[i].x; z += r[i].y; }
      parts.push({ ring: r, x: (x * k) / (r.length - 1), z: (z * k) / (r.length - 1), m, h: +q.render_height || 0, area: (Math.abs(a) * k * k) / 2, hide: !!q.hide_3d, colour: q.colour });
    }
  }
  const raised = parts.filter((q) => q.m > 0 && !q.hide), grounded = parts.filter((q) => !(q.m > 0) && !q.hide);
  const middle = (r) => { let x = 0, y = 0; for (let i = 1; i < r.length; i++) { x += r[i].x; y += r[i].y; } return [x / (r.length - 1), y / (r.length - 1)]; };
  const standsUnder = (r, h) => {
    const [rx, rz] = middle(r), on = (q) => ringHas(r, q.x / k, q.z / k) || ringHas(q.ring, rx, rz);
    return raised.some((q) => Math.abs(q.m - h) < 1.5 && on(q)) && !raised.some((q) => q.m < h - 3 && q.h > h - 3 && on(q)) && !grounded.some((q) => q.h > h - 3 && on(q));
  };
  const rests = restingPlaces(parts, standsUnder, streets, k); // (what each raised part stands on)
  const churches = findChurches(parts, worship, shopAt, region, k);
  for (let f = 0; f < layer.length; f++) {
    const feat = layer.feature(f);
    const p = feat.properties;
    const rings = geoms[f];
    // (hidden, as its parts stand in for it. But where a part begins right at its roof and none is mapped under that, it
    // is the bottom of the tower itself: without it the top hung in the air)
    if (p.hide_3d && !(+p.render_height > 12)) continue;
    let polys = [];
    let outerNeg;
    for (const r of rings) {
      if (r.length < 4) continue;
      const a = ringArea(r);
      if (a === 0) continue;
      if (outerNeg === undefined) outerNeg = a < 0;
      if (outerNeg === a < 0 || !polys.length) polys.push([r]); else polys[polys.length - 1].push(r);
    }
    if (p.hide_3d) { polys = polys.filter((q) => standsUnder(q[0], +p.render_height)); if (!polys.length) continue; } // (each block on its own: several can come as one)
    // a landmark's own parts: the game draws its model there instead. By the centre of the whole part (the
    // Eiffel Tower's legs are one part of four separate footprints) or of each polygon (Tokyo Tower's body comes
    // in a part that also holds buildings far off)
    // (a skip is a circle [x, z, r], or a PLATEAU zone's box [x0, z0, x1, z1, 'box']: its buildings come from PLATEAU)
    const inSkip = (cx, cz) => skip.find((q) => (q[6] ? q[6](cx, cz) : q[4] === 'box' ? cx > q[0] && cx < q[2] && cz > q[1] && cz < q[3] : (cx - q[0]) ** 2 + (cz - q[1]) ** 2 < q[2] * q[2]));
    // (the ground under it stays what it was, a built-up place with no trees on it: not the bare desert round old tombs)
    const leave = (q, ring) => {
      if (q[4] === 'box' || q[4] === 'bare' || +p.render_min_height > 0) return;
      const P = []; let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (const v of ring.slice(0, -1)) { const x = v.x * k, z = v.y * k; P.push(x, z); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      gone.push({ P, x0, z0, x1, z1 });
    };
    if (skip.length) { // (several towers can come as one: in an outline each is judged by itself, below)
      let cx = 0, cz = 0, c = 0;
      for (const r of rings) for (const q of r) { cx += q.x * k; cz += q.y * k; c++; }
      const q = inSkip(cx / (c || 1), cz / (c || 1));
      if (q && q[4] !== 'box' && !(q[6] && polys.length > 1)) { for (const poly of polys) leave(q, poly[0]); continue; }
    }
    for (const poly of polys) {
      const outer = poly[0];
      let cx = 0, cy = 0;
      for (const q of outer) { cx += q.x; cy += q.y; }
      cx /= outer.length; cy /= outer.length;
      const q = skip.length && inSkip(cx * k, cy * k);
      // (in a zone's box: kept where the survey has nothing at all, every corner of it)
      if (q && !(q[5] && q[5](cx * k, cy * k) && outer.every((v) => q[5](v.x * k, v.y * k)))) { leave(q, outer); continue; }
      if (cx < 0 || cx >= EXT || cy < 0 || cy >= EXT) continue; // the tile that owns the centroid draws it
      const area = Math.abs(ringArea(outer)) * k * k / 2;
      const hash = ((f * 2654435761) ^ (cx * 73856093) ^ (cy * 19349663)) >>> 0;
      const R = rng(hash);
      // height: OpenMapTiles fills unmapped buildings with 5 m; give those a believable storey count instead
      let h = +p.render_height || 0;
      const rest = rests.get(outer), lift = h > 60 && lifts.find(([a, b]) => Math.hypot(a - cx * k, b - cy * k) < 20), minH = lift ? lift[2] : rest ? rest.m : +p.render_min_height || 0;
      if (rest?.gone) continue;
      // (small, tall enough to reach up there, and mostly highway: a toll gate, on the deck and not on the ground: overRoad.js)
      if (onDeck && minH === 0 && h > 11 && h < 45 && area > 40 && area < 800 && onDeck(outer) > 0.55) { gates.push(outer.slice(0, -1).flatMap((v) => [v.x * k, v.y * k])); continue; }
      if (inLanes && minH === 0 && h < 13 && area < 150 && !rests.bears.has(outer) && inLanes(outer) > 0.4) continue; // (roads first)
      // (in Singapore the low ones are mapped as low: pavilions, covered ways and, under a metre or two, lawns on a mound)
      if (region.sg && minH === 0 && h < 1.6 && p.render_height != null) continue;
      if (h <= 5.01 && minH === 0 && !(region.sg && (h < 4.9 || quiet.some((q) => (cx * k - q[0]) ** 2 + (cy * k - q[1]) ** 2 < q[2] * q[2])))) h = area < 260 ? 6 + R() * 2.5 : area < 1500 ? 9 + Math.floor(R() * 4) * 3 : 8 + R() * 5;
      // a church, a mosque or an old European tower: stone, whatever its height says (findChurches)
      const px = cx * k, pz = cy * k;
      const ch = churches.get(outer), church = ch ? ch.kind : 0; // 1: tiled roof and spire, 2: flat roof
      if (church && minH === 0 && area > 200 && (ch.whole || +p.render_height <= 5.01)) { // (one block mapped as high as its dome or tower: the nave's height instead, unless the dome is mapped too and stands on it)
        if (+p.render_height <= 5.01) h = 7 + Math.min(9, Math.sqrt(area) * 0.25);
        else if (area > 600 && !rests.bears.has(outer)) h = Math.min(h, 14 + Math.sqrt(area) * 0.5);
      }
      h = Math.max(3, h);
      if (h - minH < 0.5) continue;
      // facade style from what we know
      const asia = region.asia, r1 = R();
      let style;
      if (church) style = 8;
      else if (minH > 0 && h - minH < 8) style = region.uk && h < 20 ? 6 : 1; // (in Britain's low streets an upper storey is brick and sashes: Covent Garden's market was a strip of office glass)
      else if (h >= 45) style = r1 < 0.6 ? 0 : 1;
      else if (area > 2000 && h < (region.eu ? 9 : 16)) style = 5;
      else if (h <= 10 && area < 260) style = region.uk && r1 < 0.6 ? 6 : 4;
      else if (region.eu && h < 40) style = region.uk ? (r1 < 0.75 ? 6 : 3) : (r1 < (region.fr ? 0.92 : 0.7) ? 7 : r1 < 0.85 ? 6 : 3); // European city blocks
      else if (region.nyc && h < 40) style = r1 < 0.7 ? 6 : r1 < 0.85 ? 3 : 1;
      else if (h >= 20) style = r1 < 0.15 ? 0 : r1 < 0.4 ? 1 : r1 < 0.75 || asia ? 2 : 6;
      else style = r1 < 0.5 ? 3 : r1 < 0.8 && !asia ? 6 : 2;
      const pal = (style === 6 && region.uk && REGION_WALLS.uk6) || (style === 6 && region.americas && REGION_WALLS.ny6)
        || (asia && (style === 2 || style === 3 || (style === 1 && h < 45)) && REGION_WALLS[region.sg ? 'sg' : 'asia'])
        || (style === 7 && !region.fr && (region.south ? REGION_WALLS.south7 : REGION_WALLS.north7)) || WALLS[style];
      let c = hexRGB(ch ? ch.colour : p.colour);
      if (c && style === 6 && c[2] > c[0] * 1.08) c = null; // (brick is never blue: that was the colour of its glass, or of nothing)
      if (c) c = lin(c.map((v) => v * 0.8 + 0.2)); // OSM colour, lifted into the pastel range
      else c = pal[(ch ? ch.hash : hash) % pal.length]; // (all of one church in one stone)
      const P = [];
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (let i = 0; i < outer.length - 1; i++) {
        const x = outer[i].x * k, z = outer[i].y * k; P.push(x, z);
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
      }
      const b = nb++;
      outlines.push({ P, x0, z0, x1, z1, h: minH === 0 ? h : 0, lo: minH });
      grid.add(b, x0, z0, x1, z1);
      sampleOff.push(samples.length);
      samples.push(outer.length - 1);
      for (let i = 0; i < outer.length - 1; i++) samples.push(outer[i].x / EXT, outer[i].y / EXT);
      // a shop inside (or right at) this building makes its ground floor a shopfront
      let shop = null;
      if (minH === 0 && !church) {
        for (const s of shopAt) {
          if (s.used || s.x < x0 - 4 || s.x > x1 + 4 || s.z < z0 - 4 || s.z > z1 + 4) continue;
          if (inPoly(s.x, s.z, P) || nearEdge(s.x, s.z, P) < 4) { s.used = true; (shop ||= []).push(s); }
        }
      }
      // roof shape: small simple near-rectangles get a pitched roof (gable or hipped), the rest are flat with a parapet
      const rect = poly.length === 1 && outer.length === 5 && ((style === 4 && hasSlope(roofing, hash)) || (church === 1 && minH === 0 && area > 60)) && !(church && h > 22) ? rectOf(P) : null;
      const rise = rect ? (church ? Math.min(rect.short * 0.5, h * 0.7, 8) : Math.min(rect.short * 0.38, 3.2)) : 0;
      // (a church's roof slopes up from its walls all round in the same way, in tiles)
      // (only where its slopes fit: round a chapel or a deep corner they ran through each other)
      const fits = () => poly.every((r, ri) => {
        const o = r.slice(0, -1).map((q) => [q.x * k, q.y * k]), m = o.length;
        let A = 0; for (let i = 0; i < m; i++) { const j = (i + 1) % m; A += o[i][0] * o[j][1] - o[j][0] * o[i][1]; }
        const s = offsetRing(o, 2.2, A > 0 === !ri ? -1 : 1);
        return o.every((a, i) => { const j = (i + 1) % m, b = o[j], ex = b[0] - a[0], ez = b[1] - a[1], l = Math.hypot(ex, ez); return l < 0.05 || (s[j][0] - s[i][0]) * ex + (s[j][1] - s[i][1]) * ez > 0.1 * l * l; });
      });
      const nave = church === 1 && !rect && minH === 0 && area > 260 && fits();
      // (a town house's outside France: tiles sloping up from the eaves, with a chimney or two, and not Paris's zinc)
      const tiled = nave || (style === 7 && !region.fr && !rect && minH === 0 && h > 6 && area > 90 && fits());
      const mansard = tiled || (region.fr && style === 7 && !rect && minH === 0 && h > 9 && area > 60);
      // a tower's spire, within its mapped height, unless another stage of the tower stands on it
      let spire = 0;
      if (church === 1 && !ch.flat && !rect && !nave && poly.length === 1 && h > 14 && h - minH > 2 && !raised.some((q) => q.m > h - 5 && q.m < h + 5 && inPoly(q.x, q.z, P))) {
        spire = Math.min(Math.sqrt(area) * 1.6, (h - minH) * 0.5, 20);
        h -= spire;
      }
      const parapet = !rect && !mansard && !spire && h > 6 && minH === 0 ? 0.9 : 0;
      const mRise = nave ? 3 : tiled ? 1.5 : mansard ? Math.min(3.4, 1.6 + h * 0.06) : 0, mIn = tiled ? 2.2 : mansard ? Math.min(1.7, mRise * 0.55) : 0;
      // the collider stops at the wall tops (eaves, parapet); above that you stand on the drawn roof (osmLayer.roofAt)
      footprints.push({ ring: P, h: h + parapet, minH });
      // a water tank on some flat roofs: wooden towers in New York, panel tanks in East Asia
      if (parapet && h > 9 && h < 80 && area > 140 && area < 4000 && R() < (region.nyc ? 0.45 : region.asia ? 0.35 : 0)) {
        const rx = cx * k, rz = cy * k;
        if (inPoly(rx, rz, P)) roofItems.push(region.nyc ? 16 : 17, rx, rz, R() * 6.28, h, b);
      }
      // flag bits for the facade shader: 1 no windows, 2 shopfront, 4 fire escapes (New York walk-ups), 8 small tile
      // cladding (East Asian mid-rises), 16 a dark stone or tile plinth on the ground floor, 32 coloured trims (bands
      // over the ground floor and under the parapet, window surrounds; colour from the seed)
      const hb = (n) => ((hash >>> n) & 1023) / 1024; // (from the hash, so the rest of the random stream is unchanged)
      const midrise = style === 1 || style === 2 || style === 3;
      // (East Asian and New York streets: most ground floors are shops, mapped or not)
      const plain = quiet.some((q) => (cx * k - q[0]) ** 2 + (cy * k - q[1]) ** 2 < q[2] * q[2]); // (128: no posters, paint or stickers beside a monument)
      const shopFloor = shop || (!plain && minH === 0 && h > 6 && (midrise || style === 6) && hb(13) < (asia ? 0.7 : region.nyc ? 0.45 : 0));
      shopWalls.length = 0;
      const signs0 = signs.length;
      const flags = (shopFloor ? 2 : 0) + (style === 6 && region.americas && h > 9 && R() < 0.75 ? 4 : 0)
        + (asia && midrise && h < 45 && hb(3) < 0.45 ? 8 : 0)
        + (midrise && hb(7) < (asia ? (shop ? 0.75 : 0.45) : 0.25) ? 16 : 0)
        + ((style === 2 || style === 3) && hb(11) < (asia ? 0.5 : 0.2) ? 32 : 0)
        + ((church ? !ch.stained : plain) ? 128 : 0); // (one flag, two meanings: a church carries no posters anyway)
      // (its ground floor gets 3D shopfronts, their fascia box 0.46 m out: facadeKit.js)
      const front = !!shopFloor && (style === 1 || (h < 70 && (style === 2 || style === 3 || style === 6)) || (style === 4 && asia));
      // ground floors sink into slopes; a raised part goes some way into what it stands on (each has its own lowest ground:
      // on a slope the upper one hung a little over the lower one's roof)
      const bottom = minH > 0 ? minH - (rest?.sink || 0) : -4;
      const top = h + parapet;
      const doors = minH === 0 && !shopFloor && h > 3.2 && (style === 2 || style === 3 || style === 4 || style === 6 || style === 7) ? [b, style === 4] : null;
      if (rest?.posts) for (const [x, z] of rest.posts) for (const [nx, nz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { // (a canopy's posts)
        const e = 0.14, A = [x + (nx - nz) * e, z + (nz + nx) * e], B = [x + (nx + nz) * e, z + (nz - nx) * e];
        quad([A[0], -4, A[1]], [B[0], -4, B[1]], [B[0], minH + 0.1, B[1]], [A[0], minH + 0.1, A[1]], [nx, 0, nz], [0.32, 0.33, 0.35], [style, 0, h, 1], [0, -4, 0, -4, 0, minH, 0, minH], walls);
      }
      // walls: every edge of every ring. u counts window bays (a whole number per edge, so windows never cut at a
      // corner), v is metres up from the ground
      for (let ri = 0; ri < poly.length; ri++) {
        const r = poly[ri];
        let A = 0;
        for (let i = 0; i < r.length - 1; i++) A += r[i].x * r[i + 1].y - r[i + 1].x * r[i].y;
        const sg = (A > 0 ? 1 : -1) * (ri ? -1 : 1);
        // the outer ring stands a few cm out (a different amount per building, so walls that touch don't fight),
        // moved out as a whole ring: each corner along the mitre of its two walls, so the walls still meet there
        const eps = ri ? 0 : 0.015 + 0.06 * ((hash >>> 8) % 64) / 64;
        const m = r.length - 1, en = [];
        for (let i = 0; i < m; i++) {
          const dx = (r[i + 1].x - r[i].x) * k, dz = (r[i + 1].y - r[i].y) * k, L = Math.hypot(dx, dz);
          en.push(L < 0.05 ? null : [(sg * dz) / L, (-sg * dx) / L]);
        }
        const corner = (i) => { // the offset at ring point i (between edges i - 1 and i), skipping tiny edges
          let p = null, q = null;
          for (let j = 1; j <= m && !p; j++) p = en[(i - j + m) % m];
          for (let j = 0; j < m && !q; j++) q = en[(i + j) % m];
          if (!p || !q) return [0, 0];
          const mx = p[0] + q[0], mz = p[1] + q[1], d = Math.max(mx * q[0] + mz * q[1], 0.35);
          return [(mx / d) * eps, (mz / d) * eps];
        };
        const off = eps ? Array.from({ length: m }, (_, i) => corner(i)) : null;
        for (let i = 0; i < r.length - 1; i++) {
          const ax = r[i].x * k, az = r[i].y * k, bx = r[i + 1].x * k, bz = r[i + 1].y * k;
          const L = Math.hypot(bx - ax, bz - az);
          if (L < 0.05) continue;
          const nx = (sg * (bz - az)) / L, nz = (-sg * (bx - ax)) / L;
          const oa = off ? off[i] : [0, 0], ob = off ? off[(i + 1) % m] : [0, 0];
          const ax2 = ax + oa[0], az2 = az + oa[1], bx2 = bx + ob[0], bz2 = bz + ob[1];
          const bays = Math.round(L / BAY[style]);
          const fl = (flags | (bays < 1 || ri ? 1 : 0)) + (minH > 0 && !asia && style > 1 && style < 8 ? 256 * (1000 + Math.round((h - minH) * 4)) : 0); // (a raised part says how tall it is: shading/facade.js)
          const n = Math.max(bays, 1);
          // keep the quad outward-facing: (a, b) runs with the interior on the side sg says
          const pa = [ax2, bottom, az2], pb = [bx2, bottom, bz2], pc = [bx2, top, bz2], pd = [ax2, top, az2];
          const f4 = [style, (hash % 997) / 997, h, fl];
          if (sg < 0) quad(pa, pb, pc, pd, [nx, 0, nz], c, f4, [0, bottom, n, bottom, n, top, 0, top], walls);
          else quad(pb, pa, pd, pc, [nx, 0, nz], c, f4, [n, bottom, 0, bottom, 0, top, n, top], walls);
          if (fl & 2) shopWalls.push([pos.length / 3 - 4, -1, ax2, az2, bx2, bz2, n]);
          if (fl & 2) for (let k = 0, m = Math.max(1, Math.round(L / 9)); k < m; k++) fronts.push(ax2 + ((bx2 - ax2) * (k + 0.5)) / m + nx * 1.5, az2 + ((bz2 - az2) * (k + 0.5)) / m + nz * 1.5);
          if (doors && !ri && bays >= 1) doors.push([pos.length / 3 - 4, -1, ax2, az2, bx2, bz2, nx, nz, n]);
          if (!ri && minH === 0 && bays >= 1 && ((h < 70 && (style === 1 || style === 2 || style === 3 || style === 6 || style === 7)) || (style === 4 && asia) || (fl & 2 && style === 1))) {
            if (doors) doors[doors.length - 1][1] = fwall.length;
            if (fl & 2) shopWalls[shopWalls.length - 1][1] = fwall.length;
            fwall.push(ax2, az2, bx2, bz2, nx, nz, style, fl, f4[1], h, n, b);
          }
        }
      }
      if (doors?.length > 2) doorWalls.push(doors);
      // how far out from the wall its projecting signs start: past the balconies of an East Asian apartment block, or the
      // open corridor along a small block's longest wall (the same rule as facadeKit.js), which cut them in two
      let maxL = 0;
      if (asia && style === 3) for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) maxL = Math.max(maxL, Math.hypot(P[i] - P[j], P[i + 1] - P[j + 1]));
      const outBy = (e) => (!asia || h >= 70 ? 0 : style === 2 ? 1.15 : style === 3 && e.L > 6.5 && e.L > maxL - 0.2 && kitHash(b, 61, 5) < 0.6 ? 1.35 : 0);
      // the stretch of a wall [from, to] (m) its signs have to themselves between the fire escapes (facadeKit.js hangs one on
      // two bays in every five), whose landings and stairs ran through them: the one round the shop, or the longest
      const freeOf = (e, t) => {
        const n = Math.round(e.L / BAY[style]), bw = e.L / n;
        if (!(flags & 4) || n < 2) return null;
        let from = 0, best = null;
        for (let i = (((1 - Math.floor(((hash % 997) / 997) * 5)) % 5) + 5) % 5; ; i += 5) {
          const last = i + 1 >= n, to = last ? n : i;
          if (to - from >= 1 && (!best || (t * n >= from && t * n <= to) || (to - from > best[1] - best[0] && !(t * n >= best[0] && t * n <= best[1])))) best = [from, to];
          if (last) break;
          from = i + 2;
        }
        return best ? [best[0] * bw + 0.1, best[1] * bw - 0.1] : [0, 0];
      };
      // shop signs: on the outer wall nearest each shop, above the shopfront
      let billed = false;
      if (shop) for (const s of shop.slice(0, 3)) {
        const e = nearestEdge(s.x, s.z, P);
        if (!e || e.L < 2.2) continue;
        const w = Math.min(e.L - 0.6, Math.max(2.2, 0.42 * s.name.length + 1.2), 9);
        let t = Math.min(Math.max(e.t, w / 2 / e.L + 0.02), 1 - w / 2 / e.L - 0.02);
        if (!(t > 0 && t < 1)) t = 0.5;
        const ox = e.ax + (e.bx - e.ax) * t, oz = e.az + (e.bz - e.az) * t;
        // outward normal: away from the building's centre side
        let nx = -(e.bz - e.az) / e.L, nz = (e.bx - e.ax) / e.L;
        if (inPoly(ox + nx * 0.5, oz + nz * 0.5, P)) { nx = -nx; nz = -nz; }
        // vertical signs crowd Asian streets (and some downtowns); a billboard up the wall of taller buildings;
        // a round projecting sign (pictogram) over many shopfronts
        const tall = asia ? h > 7 && R() < 0.85 : h > 10 && R() < 0.3;
        const bill = !billed && h > 13 && e.L > 7 && R() < (asia ? 0.7 : 0.35);
        if (bill) billed = true;
        signs.push({ out: outBy(e), free: freeOf(e, t), x: ox, z: oz, nx, nz, w, b, h, front, wallL: e.L, at: Math.hypot(ox - e.ax, oz - e.az) * (nz * (e.bx - e.ax) - nx * (e.bz - e.az) > 0 ? 1 : -1), name: s.name, mapped: 1, cls: s.cls, awning: AWNING.has(s.cls), tall, bill, round: !tall && R() < 0.55 });
      }
      // Asian streets without a mapped shop still glow: the tenants nobody tagged (karaoke on the 3rd floor, a
      // ramen counter, a dentist) get a generic sign on the building's longest wall
      // the wall for generated signs: the one facing the nearest street (a longer wall wins a near tie), else the longest
      const filler = asia ? fillerAsia(region) : region.fr ? FILLER_FR : region.nyc ? FILLER_NYC : region.uk ? FILLER_UK : null;
      let longE = null;
      if (filler && minH === 0 && h > (asia ? 8 : 5)) {
        let bestS = Infinity;
        for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) {
          const L = Math.hypot(P[i] - P[j], P[i + 1] - P[j + 1]);
          if (L < 3.5) continue;
          let score = -L * 0.001;
          {
            const mx = (P[i] + P[j]) / 2, mz = (P[i + 1] + P[j + 1]) / 2;
            let nx = -(P[i + 1] - P[j + 1]) / L, nz = (P[i] - P[j]) / L;
            if (inPoly(mx + nx * 0.5, mz + nz * 0.5, P)) { nx = -nx; nz = -nz; }
            const d = streets.near(mx + nx * 5, mz + nz * 5);
            score = (d === Infinity ? 1000 : d) - L * 0.15;
          }
          if (score < bestS) { bestS = score; longE = { ax: P[j], az: P[j + 1], bx: P[i], bz: P[i + 1], L }; }
        }
      }
      // the stacked tenant board (縦看板) up the corner of a mid-rise: one block per floor's tenant, seen down the street
      if (asia && longE && h > 12 && h < 80 && R() < 0.55) {
        const e = longE, t = R() < 0.5 ? 0.06 : 0.94, ox = e.ax + (e.bx - e.ax) * t, oz = e.az + (e.bz - e.az) * t;
        let nx = -(e.bz - e.az) / e.L, nz = (e.bx - e.ax) / e.L;
        if (inPoly(ox + nx * 0.5, oz + nz * 0.5, P)) { nx = -nx; nz = -nz; }
        const floors = Math.min(7, Math.floor((h - 5) / 3.2));
        const tenants = [];
        for (let f = 0; f < floors; f++) tenants.push(filler[Math.floor(R() * filler.length)][0]);
        signs.push({ out: outBy(e), x: ox, z: oz, nx, nz, w: 0, b, h, wallL: e.L, at: Math.hypot(ox - e.ax, oz - e.az) * (nz * (e.bx - e.ax) - nx * (e.bz - e.az) > 0 ? 1 : -1), name: '', cls: '', tower: tenants });
      }
      if (longE && !shop && h < (asia ? 140 : 60) && R() < (asia ? 0.5 : 0.45)) {
        const e = longE;
        {
          const [name, cls] = filler[Math.floor(R() * filler.length)];
          const w = Math.min(e.L - 0.6, Math.max(2.2, (asia ? 0.55 : 0.32) * name.length + 1.2), 7);
          const t0 = 0.3 + R() * 0.4, half = w / 2 / e.L + 0.02, t = Math.min(Math.max(t0, half), Math.max(1 - half, 0.5)); // (all of the board on its wall)
          const ox = e.ax + (e.bx - e.ax) * t, oz = e.az + (e.bz - e.az) * t;
          let nx = -(e.bz - e.az) / e.L, nz = (e.bx - e.ax) / e.L;
          if (inPoly(ox + nx * 0.5, oz + nz * 0.5, P)) { nx = -nx; nz = -nz; }
          if (asia) signs.push({ out: outBy(e), free: freeOf(e, t), x: ox, z: oz, nx, nz, w, b, h, front, wallL: e.L, at: Math.hypot(ox - e.ax, oz - e.az) * (nz * (e.bx - e.ax) - nx * (e.bz - e.az) > 0 ? 1 : -1), name, cls, awning: false, tall: R() < 0.8, bill: h > 13 && e.L > 7 && R() < 0.45, round: R() < 0.3 });
          // Paris: blade signs and café awnings; New York: neon in the window and awnings; London: hanging pub signs
          else signs.push({ out: outBy(e), free: freeOf(e, t), x: ox, z: oz, nx, nz, w, b, h, front, wallL: e.L, at: Math.hypot(ox - e.ax, oz - e.az) * (nz * (e.bx - e.ax) - nx * (e.bz - e.az) > 0 ? 1 : -1), name, cls, tall: false, bill: false,
            awning: AWNING.has(cls) || (region.nyc && R() < 0.45),
            round: R() < (region.fr ? 0.65 : region.uk ? 0.5 : 0.2),
            neon: R() < (region.nyc ? 0.7 : region.uk ? 0.25 : 0.2) ? NEON[Math.floor(R() * NEON.length)] : null });
        }
      }
      // which shop is where along each shop wall, for the rooms behind the glass and the names over them (rooms.js
      // shopUnit): packed over the wall's flags its bays, the mapped shop's kind and the street's language, over its
      // seed a bit for every unit a real sign hangs on
      const script = !asia || region.sg ? (region.fr ? 2 : 3) : filler === FILLER ? 0 : 1;
      for (let wi = 0; wi < shopWalls.length; wi++) {
        const q = shopWalls[wi];
        const [v0, fw, ax, az, bx, bz, n] = q, L = Math.hypot(bx - ax, bz - az) || 1, nu = unitsOf(n, BAY[style]);
        let mask = 0, kind = 0, kb = Infinity;
        for (let i = signs0; i < signs.length; i++) {
          const g = signs[i];
          if (g.tower || !(g.w > 0)) continue;
          const u = ((g.x - ax) * (bx - ax) + (g.z - az) * (bz - az)) / L, off = Math.abs((g.x - ax) * (bz - az) - (g.z - az) * (bx - ax)) / L;
          if (off > 0.3 || u < 0 || u > L) continue;
          for (let k = 0; k < Math.min(nu, 10); k++) {
            const a = (k * L) / nu, b = ((k + 1) * L) / nu;
            if (u + g.w / 2 > a + 0.4 && u - g.w / 2 < b - 0.4) mask |= 1 << k;
            // (one kind to a wall: the first unit with a board on it takes it)
            if (u >= a && u < b && k < kb) { const t = setOf(g.cls, asia); if (t >= 0) { kb = k; kind = t + 1; } }
          }
        }
        // (16: no 3D frames stand on it, so the shader draws the whole front: facadeKit.js knows only the walls in fwall)
        const bare = fw < 0 || style === 7 ? 16 : 0;
        const word = 256 * (Math.min(n, 255) + 256 * (kind + bare + 32 * script + 128 * (wi % 2))); // (128: every other wall, or a corner's two sides would be the same shop)
        for (let v = v0; v < v0 + 4; v++) { fac.a[v * 4 + 3] += word; fac.a[v * 4 + 1] += mask; }
        if (fw >= 0) { fwall.a[fw + 7] += word; fwall.a[fw + 8] += mask; }
      }
      // roof
      const cover = church && (rect || nave || spire) ? spireRoof(roofing, hash) : pickRoof(rect || tiled ? roofing.pitched : roofing.flat, hash);
      const deck = rect ? null : nave || spire ? { kind: FLAT.zinc, colour: LEAD, seed: cover.seed } : tiled ? pickRoof(roofing.flat, hash) : mansard ? { kind: FLAT.zinc, colour: ZINC, seed: cover.seed } : cover, rc = (deck || cover).colour;
      // (laid along the building's longest wall, from its first corner)
      let lx = 1, lz = 0, lL = 0;
      for (let i = 0; i < P.length; i += 2) { const j = (i + 2) % P.length, dx = P[j] - P[i], dz = P[j + 1] - P[i + 1], l = Math.hypot(dx, dz); if (l > lL) { lL = l; lx = dx / l; lz = dz / l; } }
      const deckUV = (x, z) => uv.push((x - P[0]) * lx + (z - P[1]) * lz, (z - P[1]) * lx - (x - P[0]) * lz);
      if (rect) {
        // ridge along the long side; hipped (all four sides slope) or gable (two triangular wall ends)
        const { a, b2, c2, d } = rect; // corners, a→b2 the long side
        const hip = isHip(hash);
        const m1 = [(a[0] + d[0]) / 2, h + rise, (a[1] + d[1]) / 2], m2 = [(b2[0] + c2[0]) / 2, h + rise, (b2[1] + c2[1]) / 2];
        if (hip) {
          const dx = m2[0] - m1[0], dz = m2[2] - m1[2], l = Math.hypot(dx, dz), inset = Math.min(rise, l * 0.45) / l;
          m1[0] += dx * inset; m1[2] += dz * inset; m2[0] -= dx * inset; m2[2] -= dz * inset;
        }
        const A3 = [a[0], h, a[1]], B3 = [b2[0], h, b2[1]], C3 = [c2[0], h, c2[1]], D3 = [d[0], h, d[1]];
        const tri = (p, q, s2, into, color, f4) => {
          let n = faceN(p, q, s2); if ((into === roofs && n[1] < 0) || (into === walls && false)) { [q, s2] = [s2, q]; n = faceN(p, q, s2); }
          const s = pos.length / 3;
          for (const v of [p, q, s2]) { pos.push(v[0], v[1], v[2]); nrm.push(n[0], n[1], n[2]); col.push(color[0], color[1], color[2]); bid.push(b); fac.push(f4[0], f4[1], f4[2], f4[3]); }
          if (into === roofs) for (const v of [p, q, s2]) uv.push(...slopeUV(v, n, a, h)); else uv.push(p[0] + p[2], p[1], q[0] + q[2], q[1], s2[0] + s2[2], s2[1]);
          into.push(s, s + 1, s + 2);
        };
        const RF = [20, cover.seed, h, packSlope(cover.kind, Math.hypot(rect.short / 2, rise))];
        tri(A3, B3, m2, roofs, rc, RF); tri(A3, m2, m1, roofs, rc, RF);
        tri(C3, D3, m1, roofs, rc, RF); tri(C3, m1, m2, roofs, rc, RF);
        if (hip) { tri(B3, C3, m2, roofs, rc, RF); tri(D3, A3, m1, roofs, rc, RF); }
        else {
          // gable ends are wall (no windows): face them away from the house
          const g = (p, q, m) => { let n = faceN(p, q, m); const cxm = (p[0] + q[0]) / 2 - (A3[0] + C3[0]) / 2, czm = (p[2] + q[2]) / 2 - (A3[2] + C3[2]) / 2; if (n[0] * cxm + n[2] * czm < 0) [p, q] = [q, p]; tri(p, q, m, walls, c, [style, 0, h, 1]); };
          g(B3, C3, m2); g(D3, A3, m1);
        }
      } else {
        const flat = [], holes = [];
        let roofH = h;
        if (mansard) {
          // a zinc mansard: each wall edge slopes in by mIn over mRise (dormers are drawn on it), then the
          // flat top sits on the inset outline. Every ring is inset toward the building's solid side.
          const insetRings = poly.map((r, ri) => {
            let A = 0; for (let i = 0; i < r.length - 1; i++) A += r[i].x * r[i + 1].y - r[i + 1].x * r[i].y;
            const sg = (A > 0 ? 1 : -1) * (ri ? -1 : 1);
            return offsetRing(r.slice(0, -1).map((q) => [q.x * k, q.y * k]), mIn, -sg);
          });
          for (let ri = 0; ri < poly.length; ri++) {
            const o = poly[ri].slice(0, -1).map((q) => [q.x * k, q.y * k]), n2 = insetRings[ri], m = o.length;
            for (let i = 0; i < m; i++) {
              const j = (i + 1) % m;
              const a0 = [o[i][0], h, o[i][1]], b0 = [o[j][0], h, o[j][1]], b1 = [n2[j][0], h + mRise, n2[j][1]], a1 = [n2[i][0], h + mRise, n2[i][1]];
              const L = Math.hypot(b0[0] - a0[0], b0[2] - a0[2]);
              if (L < 0.05) continue;
              let nrmF = faceN(a0, b0, b1);
              const mx = (a0[0] + b0[0]) / 2, mz = (a0[2] + b0[2]) / 2, ix = (a1[0] + b1[0]) / 2, iz = (a1[2] + b1[2]) / 2;
              const outward = (mx - ix) * nrmF[0] + (mz - iz) * nrmF[2] > 0;
              const nb2 = Math.max(1, Math.round(L / BAY[7]));
              const f4 = [tiled ? 20 : 24, (hash % 997) / 997, h + mRise, tiled ? packSlope(cover.kind, Math.hypot(mIn, mRise)) : 0], skin = tiled ? cover.colour : ZINC;
              if (outward) quad(a0, b0, b1, a1, nrmF, skin, f4, tiled ? [a0, b0, b1, a1].flatMap((v) => slopeUV(v, nrmF, o[i], h)) : [0, 0, nb2, 0, nb2, 1, 0, 1], roofs);
              else { nrmF = nrmF.map((v) => -v); quad(b0, a0, a1, b1, nrmF, skin, f4, tiled ? [b0, a0, a1, b1].flatMap((v) => slopeUV(v, nrmF, o[i], h)) : [nb2, 0, 0, 0, 0, 1, nb2, 1], roofs); }
            }
          }
          for (let ri = 0; ri < insetRings.length; ri++) { if (ri) holes.push(flat.length / 2); for (const q of insetRings[ri]) flat.push(q[0], q[1]); }
          roofH = h + mRise;
          // chimney stacks along the ridge line: tall dressed-stone boxes, a Paris roofline's signature
          const nCh = nave ? 0 : Math.min(6, 1 + Math.floor(area / 220));
          const ring0 = insetRings[0];
          for (let j = 0; j < nCh && ring0.length > 2; j++) {
            const q = ring0[Math.floor(R() * ring0.length)], q2 = ring0[(ring0.indexOf(q) + 1) % ring0.length];
            const t = R(), px = q[0] + (q2[0] - q[0]) * t, pz = q[1] + (q2[1] - q[1]) * t;
            box(px, roofH - 0.2, pz, 0.7 + R() * 1.4, 1.3 + R() * 0.8, 0.5, CHIMNEY, 23, Math.atan2(-(q2[1] - q[1]), q2[0] - q[0])); // (square to the wall it rises over)
          }
        } else for (let ri = 0; ri < poly.length; ri++) {
          if (ri) holes.push(flat.length / 2);
          const r = poly[ri];
          for (let i = 0; i < r.length - 1; i++) flat.push(r[i].x * k, r[i].y * k);
        }
        if (spire) {
          const m = P.length / 2, sc = cover.colour, top3 = [px, h + spire, pz];
          for (let i = 0; i < m; i++) {
            let p = [P[i * 2], h, P[i * 2 + 1]], q = [P[((i + 1) % m) * 2], h, P[((i + 1) % m) * 2 + 1]], n = faceN(p, q, top3);
            if (n[1] < 0) { [p, q] = [q, p]; n = faceN(p, q, top3); }
            const p0 = [p[0], p[2]];
            const s = pos.length / 3;
            for (const v of [p, q, top3]) { pos.push(v[0], v[1], v[2]); nrm.push(n[0], n[1], n[2]); col.push(sc[0], sc[1], sc[2]); bid.push(b); fac.push(20, cover.seed, h, packSlope(cover.kind, 0)); uv.push(...slopeUV(v, n, p0, h)); }
            roofs.push(s, s + 1, s + 2);
          }
        }
        // the parapet round a flat roof has a coping and an inner side: drawn from the street alone, it was a wall you could
        // not see from the roof. (Among the walls, not the roofs: nobody stands on it, streetParkour.js)
        if (parapet) for (let ri = 0; ri < poly.length; ri++) {
          const o = poly[ri].slice(0, -1).map((q) => [q.x * k, q.y * k]), m = o.length;
          let A = 0; for (let i = 0; i < m; i++) { const j = (i + 1) % m; A += o[i][0] * o[j][1] - o[j][0] * o[i][1]; }
          const inn = offsetRing(o, 0.22, A > 0 === !ri ? -1 : 1), cc = c.map((v) => v * 0.8), f4 = [23, 0, h + parapet, 0], y1 = h + parapet;
          for (let i = 0; i < m; i++) {
            const j = (i + 1) % m, L = Math.hypot(o[j][0] - o[i][0], o[j][1] - o[i][1]); if (L < 0.3) continue;
            const top = [[o[i][0], y1, o[i][1]], [o[j][0], y1, o[j][1]], [inn[j][0], y1, inn[j][1]], [inn[i][0], y1, inn[i][1]]];
            const side = [[inn[i][0], y1, inn[i][1]], [inn[j][0], y1, inn[j][1]], [inn[j][0], h, inn[j][1]], [inn[i][0], h, inn[i][1]]];
            if (faceN(...top)[1] < 0) { top.reverse(); }
            let n = faceN(...side); if (n[0] * (inn[i][0] - o[i][0]) + n[2] * (inn[i][1] - o[i][1]) < 0) { side.reverse(); n = faceN(...side); }
            quad(...top, [0, 1, 0], c, f4, [0, 0, 1, 0, 1, 1, 0, 1], walls); quad(...side, n, cc, f4, [0, 0, 1, 0, 1, 1, 0, 1], walls);
          }
        }
        const tri = earcut(flat, holes, 2);
        const s = pos.length / 3;
        for (let i = 0; i < flat.length; i += 2) {
          pos.push(flat[i], roofH, flat[i + 1]); nrm.push(0, 1, 0); col.push(rc[0], rc[1], rc[2]); bid.push(b); fac.push(21, deck.seed, roofH, deck.kind);
          deckUV(flat[i], flat[i + 1]);
        }
        for (let i = 0; i < tri.length; i += 3) {
          const a = tri[i], b1 = tri[i + 1], c1 = tri[i + 2];
          const ux = flat[b1 * 2] - flat[a * 2], uz = flat[b1 * 2 + 1] - flat[a * 2 + 1], vx = flat[c1 * 2] - flat[a * 2], vz = flat[c1 * 2 + 1] - flat[a * 2 + 1];
          if (uz * vx - ux * vz > 0) roofs.push(s + a, s + b1, s + c1); else roofs.push(s + a, s + c1, s + b1);
        }
        // rooftop plant on big flat roofs: AC units (the street kit's outdoor units on a frame, lined up with the
        // building's longest wall), a water tank and a stair housing (solid boxes)
        if (minH === 0 && area > 250 && h > 7 && !mansard) {
          const n = Math.min(7, 1 + Math.floor(area / 500));
          let ea = 0, eL = 0;
          for (let i = 0; i + 3 < P.length; i += 2) { const L2 = Math.hypot(P[i + 2] - P[i], P[i + 3] - P[i + 1]); if (L2 > eL) { eL = L2; ea = Math.atan2(-(P[i + 3] - P[i + 1]), P[i + 2] - P[i]); } }
          const ec = Math.cos(ea), es = Math.sin(ea);
          for (let j = 0; j < n; j++) {
            const ti = Math.floor(R() * (tri.length / 3)) * 3;
            const px = (flat[tri[ti] * 2] + flat[tri[ti + 1] * 2] + flat[tri[ti + 2] * 2]) / 3, pz = (flat[tri[ti] * 2 + 1] + flat[tri[ti + 1] * 2 + 1] + flat[tri[ti + 2] * 2 + 1]) / 3;
            const sx = 1.2 + R() * (j ? 2 : 3.5), sz = 1.2 + R() * (j ? 2 : 3.5), sy = j ? 0.9 + R() * 1.1 : 2.4;
            if (![[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([u, v]) => inPoly(px + u * (sx / 2 + 0.6) * ec + v * (sz / 2 + 0.6) * es, pz - u * (sx / 2 + 0.6) * es + v * (sz / 2 + 0.6) * ec, P))) continue;
            // (the kit's unit is 3.4 x 1.1 m; it stands only where all of it is on the roof)
            if (j && [[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([u, v]) => inPoly(px + u * 1.9 * ec + v * 0.75 * es, pz - u * 1.9 * es + v * 0.75 * ec, P))) roofItems.push(35, px, pz, ea, h, b);
            else box(px, h, pz, sx, sy, sz, j ? lin([0.82, 0.83, 0.84]) : c.map((v) => v * 0.85), j ? 22 : 27, ea);
          }
        }
        // a tower's crown: a louvred screen set back from the edge, hiding the plant (Tokyo's office towers end in
        // one rather than a bare slab), and red aviation lights at its corners, blinking at night
        if (minH === 0 && !mansard && h > 45 && area > 300 && poly.length === 1) {
          const r0 = poly[0].slice(0, -1).map((q) => [q.x * k, q.y * k]);
          let A = 0; for (let i = 0; i < r0.length; i++) { const q = r0[i], n = r0[(i + 1) % r0.length]; A += q[0] * n[1] - n[0] * q[1]; }
          const ring = offsetRing(r0, 2.5, A > 0 ? -1 : 1), m = ring.length;
          const cH = 3.5 + Math.min(4, h / 40) + R() * 1.5, y0 = roofH, y1 = y0 + cH;
          const inside = ring.every(([x, z]) => inPoly(x, z, flat));
          if (inside && m >= 3) {
            crowns.push(b, y0 - h - parapet, y1 - h - parapet, m, ...ring.flat()); // (to climb: osmLayer.js crownCols)
            const crownC = c.map((v) => v * 0.92), f4 = [26, (hash % 997) / 997, y1, 0];
            for (let i = 0; i < m; i++) {
              const j = (i + 1) % m, a0 = [ring[i][0], y0, ring[i][1]], b0 = [ring[j][0], y0, ring[j][1]], b1 = [ring[j][0], y1, ring[j][1]], a1 = [ring[i][0], y1, ring[i][1]];
              const L = Math.hypot(b0[0] - a0[0], b0[2] - a0[2]);
              if (L < 0.05) continue;
              let nF = faceN(a0, b0, b1);
              const cx2 = ring.reduce((s2, q) => s2 + q[0], 0) / m, cz2 = ring.reduce((s2, q) => s2 + q[1], 0) / m;
              const out = ((a0[0] + b0[0]) / 2 - cx2) * nF[0] + ((a0[2] + b0[2]) / 2 - cz2) * nF[2] > 0;
              const nb2 = Math.max(1, Math.round(L / 3));
              if (out) quad(a0, b0, b1, a1, nF, crownC, f4, [0, 0, nb2, 0, nb2, 1, 0, 1], roofs);
              else { nF = nF.map((v) => -v); quad(b0, a0, a1, b1, nF, crownC, f4, [nb2, 0, 0, 0, 0, 1, nb2, 1], roofs); }
            }
            const cf = []; for (const q of ring) cf.push(q[0], q[1]);
            const ct = earcut(cf, [], 2), s2 = pos.length / 3;
            for (let i = 0; i < cf.length; i += 2) { pos.push(cf[i], y1, cf[i + 1]); nrm.push(0, 1, 0); col.push(rc[0], rc[1], rc[2]); bid.push(b); fac.push(21, deck.seed, y1, deck.kind); deckUV(cf[i], cf[i + 1]); }
            for (let i = 0; i < ct.length; i += 3) {
              const a2 = ct[i], b2 = ct[i + 1], c2 = ct[i + 2];
              const ux = cf[b2 * 2] - cf[a2 * 2], uz = cf[b2 * 2 + 1] - cf[a2 * 2 + 1], vx = cf[c2 * 2] - cf[a2 * 2], vz = cf[c2 * 2 + 1] - cf[a2 * 2 + 1];
              if (uz * vx - ux * vz > 0) roofs.push(s2 + a2, s2 + b2, s2 + c2); else roofs.push(s2 + a2, s2 + c2, s2 + b2);
            }
            // the lights: on the crown's corners (the sharpest turns), four at most
            const turn = ring.map((q, i) => { const p0 = ring[(i + m - 1) % m], n0 = ring[(i + 1) % m]; const e1 = [q[0] - p0[0], q[1] - p0[1]], e2 = [n0[0] - q[0], n0[1] - q[1]]; return [Math.abs(e1[0] * e2[1] - e1[1] * e2[0]) / ((Math.hypot(...e1) * Math.hypot(...e2)) || 1), i]; });
            turn.sort((p1, p2) => p2[0] - p1[0]);
            for (const [, i] of turn.slice(0, Math.min(4, m))) box(ring[i][0], y1, ring[i][1], 0.45, 0.45, 0.45, lin([0.6, 0.08, 0.06]), 25);
          }
        }
      }
      // (ang: turned about its middle; the stair housing, style 27, is laid out in metres, its door on one side)
      function box(x, y, z, sx, sy, sz, color, st, ang = 0) {
        const X0 = x - sx / 2, X1 = x + sx / 2, Z0 = z - sz / 2, Z1 = z + sz / 2, Y1 = y + sy, ca = Math.cos(ang), sa = Math.sin(ang);
        const T = ([px, py, pz]) => [x + (px - x) * ca + (pz - z) * sa, py, z - (px - x) * sa + (pz - z) * ca];
        const side = (a, b2, c2, d, n, w, door = 0) => quad(T(a), T(b2), T(c2), T(d), [n[0] * ca + n[2] * sa, n[1], -n[0] * sa + n[2] * ca], color, [st, st === 27 ? door : 0, y + sy, 1],
          st === 27 && w ? [-w / 2, 0, w / 2, 0, w / 2, sy, -w / 2, sy] : [0, 0, 1, 0, 1, 1, 0, 1], roofs);
        side([X0, Y1, Z1], [X1, Y1, Z1], [X1, Y1, Z0], [X0, Y1, Z0], [0, 1, 0], 0);
        side([X0, y, Z1], [X1, y, Z1], [X1, Y1, Z1], [X0, Y1, Z1], [0, 0, 1], sx, 1);
        side([X1, y, Z0], [X0, y, Z0], [X0, Y1, Z0], [X1, Y1, Z0], [0, 0, -1], sx);
        side([X1, y, Z1], [X1, y, Z0], [X1, Y1, Z0], [X1, Y1, Z1], [1, 0, 0], sz);
        side([X0, y, Z0], [X0, y, Z1], [X0, Y1, Z1], [X0, Y1, Z0], [-1, 0, 0], sz);
      }
    }
  }
  // the front doors: one bay of the wall that faces the nearest street (near the wall's middle, a longer wall winning a
  // near tie), where no other building stands against it; a big block of flats has one in each long street wall. The bay
  // goes to the facade shader and the kit in the wall's flags (from bit 8, counted from 1), and its place to the street's
  // clutter, which keeps clear of it
  const doorsAt = [];
  for (const D of doorWalls) {
    const [b, house] = D, walls2 = [];
    for (let i = 2; i < D.length; i++) {
      const w = D[i], L = Math.hypot(w[4] - w[2], w[5] - w[3]), d = streets.near((w[2] + w[4]) / 2 + w[6] * 5, (w[3] + w[5]) / 2 + w[7] * 5);
      walls2.push([(d === Infinity ? 1000 : d) - Math.min(L, 40) * 0.15, w, d]);
    }
    walls2.sort((p, q) => p[0] - q[0]);
    let made = 0;
    for (const [, w, d] of walls2) {
      if (made && (house || w[8] < 7 || d > 20)) continue;
      const n = w[8], mid = Math.min(n - 1, Math.floor(n / 2 + (house ? kitHash(b, 7, 9) * 2 - 1 : 0)));
      for (let t = 0; t < Math.min(n, 5); t++) {
        const i = mid + (t & 1 ? (t + 1) >> 1 : -(t >> 1));
        if (i < 0 || i >= n) continue;
        const u = (i + 0.5) / n, x = w[2] + (w[4] - w[2]) * u, z = w[3] + (w[5] - w[3]) * u, ox = x + w[6] * 0.9, oz = z + w[7] * 0.9;
        if (grid.near(ox, oz).some((j) => footprints[j].minH < 3 && ox > outlines[j].x0 && ox < outlines[j].x1 && oz > outlines[j].z0 && oz < outlines[j].z1 && inPoly(ox, oz, outlines[j].P))) continue;
        for (let v = w[0]; v < w[0] + 4; v++) fac.a[v * 4 + 3] += 256 * (i + 1);
        if (w[1] >= 0) fwall.a[w[1] + 7] += 256 * (i + 1);
        for (let j = house ? i : i % 9; j < (house ? i + 1 : n); j += 9) { const q = (j + 0.5) / n; doorsAt.push(w[2] + (w[4] - w[2]) * q + w[6] * 0.5, w[3] + (w[5] - w[3]) * q + w[7] * 0.5); }
        made++;
        break;
      }
    }
  }
  // how high another building stands right against each street wall, all along it (0: open to the street or the air):
  // nothing is hung on that part of it (facadeKit.js), or it came out through the neighbour's wall and at the joint
  const fhide = new Float32Array(fwall.length / 12), FW = fwall.a;
  for (let i = 0; i < fhide.length; i++) {
    const o = i * 12, b = FW[o + 11];
    let hid = Infinity;
    for (const u of [0.15, 0.5, 0.85]) {
      const x = FW[o] + (FW[o + 2] - FW[o]) * u + FW[o + 4] * 0.5, z = FW[o + 1] + (FW[o + 3] - FW[o + 1]) * u + FW[o + 5] * 0.5;
      let top = 0;
      for (const j of grid.near(x, z)) {
        const O = outlines[j];
        if (j !== b && x > O.x0 && x < O.x1 && z > O.z0 && z < O.z1 && !footprints[j].minH && footprints[j].h > top && inPoly(x, z, O.P)) top = footprints[j].h;
      }
      if ((hid = Math.min(hid, top)) === 0) break;
    }
    fhide[i] = hid;
  }
  // a shop's sign on a wall with another building standing right against it came out half through that building's front
  const open = signs.filter((s) => {
    const x = s.x + s.nx * 0.6, z = s.z + s.nz * 0.6;
    return !grid.near(x, z).some((j) => j !== s.b && !footprints[j].minH && footprints[j].h > 3 && inPoly(x, z, outlines[j].P));
  });
  const wallCount = walls.length;
  for (const i of roofs.a) walls.push(i);
  return {
    out: {
      pos: pos.f32(), nrm: nrm.f32(), uv: uv.f32(), col: col.f32(), fac: fac.f32(), bid: new Float32Array(bid.a), idx: walls.u32(),
      wallCount, samples: samples.f32(), sampleOff: sampleOff.u32(), count: nb, ...packRings(footprints), crowns: Float32Array.from(crowns), signs: open, roofItems, fwall: fwall.f32(), fhide, fronts: fronts.f32(),
    },
    grid, outlines, doorsAt, gone, gates,
  };
}
// the outlines end to end in one array, each one's start, height and foot in others: as an object and an array for each
// of a tile's ten thousand buildings, they made up a tenth of everything the browser goes through when it tidies its memory
function packRings(F) {
  const fpOff = new Uint32Array(F.length + 1);
  F.forEach((f, i) => { fpOff[i + 1] = fpOff[i] + f.ring.length; });
  const fpXZ = new Float32Array(fpOff[F.length]);
  F.forEach((f, i) => fpXZ.set(f.ring, fpOff[i]));
  return { fpXZ, fpOff, fpH: Float32Array.from(F, (f) => f.h), fpMin: Float32Array.from(F, (f) => f.minH || 0) };
}
// a ring ([[x, z], ...], open) moved d metres along each edge's normal (sg picks the side), with mitred corners
// clamped so sharp corners don't shoot out
function offsetRing(r, d, sg) {
  const m = r.length, out = [];
  for (let i = 0; i < m; i++) {
    const p = r[(i + m - 1) % m], c = r[i], n = r[(i + 1) % m];
    let e1x = c[0] - p[0], e1z = c[1] - p[1], e2x = n[0] - c[0], e2z = n[1] - c[1];
    const l1 = Math.hypot(e1x, e1z) || 1, l2 = Math.hypot(e2x, e2z) || 1;
    e1x /= l1; e1z /= l1; e2x /= l2; e2z /= l2;
    const n1x = sg * e1z, n1z = -sg * e1x, n2x = sg * e2z, n2z = -sg * e2x;
    let bx = n1x + n2x, bz = n1z + n2z; const bl = Math.hypot(bx, bz);
    if (bl < 1e-4) { bx = n1x; bz = n1z; } else { bx /= bl; bz /= bl; }
    const cosH = Math.max(0.5, bx * n1x + bz * n1z);
    const dd = Math.min(d / cosH, d * 2, Math.min(l1, l2) * 0.45);
    out.push([c[0] + bx * dd, c[1] + bz * dd]);
  }
  return out;
}
function nearEdge(x, z, P) { const e = nearestEdge(x, z, P); return e ? e.d : Infinity; }
const FILLER_FR = [['BOULANGERIE', 'bakery'], ['TABAC', 'convenience'], ['CAFÉ', 'cafe'], ['BRASSERIE', 'restaurant'], ['PHARMACIE', 'pharmacy'],
  ['BISTROT', 'restaurant'], ['HÔTEL', 'lodging'], ['FROMAGERIE', 'grocery'], ['LIBRAIRIE', 'books'], ['CAVE À VINS', 'alcohol_shop'],
  ['PÂTISSERIE', 'bakery'], ['COIFFURE', 'hairdresser'], ['BOUCHERIE', 'grocery'], ['CRÊPERIE', 'cafe'], ['FLEURISTE', 'florist'], ['BAR', 'bar']];
const FILLER_NYC = [['DELI', 'convenience'], ['BODEGA', 'grocery'], ['PIZZA', 'fast_food'], ['LIQUORS', 'alcohol_shop'], ['LAUNDROMAT', 'convenience'],
  ['NAILS', 'hairdresser'], ['DINER', 'restaurant'], ['BAR', 'bar'], ['GROCERY', 'grocery'], ['CHECKS CASHED', 'bank'], ['BAGELS', 'bakery'],
  ['PHARMACY', 'pharmacy'], ['TATTOO', 'clothing_store'], ['NOODLES', 'restaurant'], ['HOTEL', 'lodging'], ['COFFEE', 'cafe']];
const FILLER_UK = [['THE CROWN', 'pub'], ['THE RED LION', 'pub'], ['OFF LICENCE', 'alcohol_shop'], ['CHEMIST', 'pharmacy'], ['KEBAB', 'fast_food'],
  ['BOOKMAKERS', 'bank'], ['LAUNDERETTE', 'convenience'], ['NEWSAGENT', 'convenience'], ['FISH & CHIPS', 'fast_food'], ['CAFÉ', 'cafe'],
  ['BARBER', 'hairdresser'], ['TAILOR', 'clothing_store'], ['CURRY HOUSE', 'restaurant'], ['THE GEORGE', 'pub']];
// neon in the shop window: [text, colour]
const NEON = [['OPEN', '#ff3b6b'], ['BEER', '#ffb02e'], ['24 HRS', '#3bd6ff'], ['ATM', '#7cff6b'], ['COFFEE', '#ff8a3b'], ['LIVE MUSIC', '#c86bff'],
  ['PIZZA', '#ff4a3b'], ['LOTTO', '#3bffb5'], ['COLD BEER', '#3b9dff'], ['OPEN LATE', '#ff3bd2']];
// generic tenants for untagged buildings on Asian streets: [sign text, class for its colours and pictogram]
const FILLER = [['カラオケ', 'karaoke'], ['ラーメン', 'restaurant'], ['居酒屋', 'bar'], ['焼肉', 'restaurant'], ['寿司', 'sushi'],
  ['薬', 'pharmacy'], ['歯科', 'pharmacy'], ['BAR', 'bar'], ['喫茶', 'cafe'], ['美容室', 'hairdresser'], ['ホテル', 'hotel'],
  ['中華料理', 'restaurant'], ['不動産', 'bank'], ['漫画喫茶', 'books'], ['ゲーム', 'music'], ['英会話', 'books'],
  ['クリニック', 'pharmacy'], ['立ち飲み', 'beer'], ['そば', 'restaurant'], ['質', 'bank'], ['占い', 'gift'], ['スナック', 'bar']];
const FILLER_ZH = [['茶餐廳', 'cafe'], ['藥房', 'pharmacy'], ['火鍋', 'restaurant'], ['點心', 'restaurant'], ['酒樓', 'restaurant'], ['麵家', 'restaurant'],
  ['便利店', 'convenience'], ['髮廊', 'hairdresser'], ['珠寶', 'gift'], ['書店', 'books'], ['酒店', 'hotel'], ['牙科', 'pharmacy'],
  ['超級市場', 'grocery'], ['卡拉OK', 'karaoke'], ['地產', 'bank'], ['奶茶', 'cafe'], ['燒臘', 'restaurant'], ['服裝', 'clothing_store']];
const FILLER_KO = [['치킨', 'restaurant'], ['노래방', 'karaoke'], ['약국', 'pharmacy'], ['카페', 'cafe'], ['편의점', 'convenience'], ['미용실', 'hairdresser'],
  ['PC방', 'music'], ['고기집', 'restaurant'], ['호프', 'beer'], ['치과', 'pharmacy'], ['학원', 'books'], ['분식', 'restaurant'],
  ['부동산', 'bank'], ['꽃집', 'florist'], ['호텔', 'hotel'], ['서점', 'books']];
const FILLER_EN = [['CAFE', 'cafe'], ['HOTEL', 'hotel'], ['PHARMACY', 'pharmacy'], ['TAILOR', 'clothing_store'], ['BAKERY', 'bakery'], ['SWEETS', 'gift'],
  ['MOBILE', 'music'], ['BOOKS', 'books'], ['SALON', 'hairdresser'], ['DENTAL', 'pharmacy'], ['GENERAL STORE', 'grocery'], ['TRAVEL', 'bank'],
  ['JEWELLERS', 'gift'], ['RESTAURANT', 'restaurant'], ['FLORIST', 'florist'], ['JUICE', 'cafe']];
// Singapore: signs in English, and the food in whatever it is called
const FILLER_SG = [['KOPITIAM', 'cafe'], ['CHICKEN RICE', 'restaurant'], ['LAKSA', 'restaurant'], ['ROTI PRATA', 'restaurant'], ['NASI LEMAK', 'restaurant'],
  ['SATAY', 'restaurant'], ['CHILLI CRAB', 'restaurant'], ['KAYA TOAST', 'bakery'], ['BUBBLE TEA', 'cafe'], ['BAK KUT TEH', 'restaurant'], ['DIM SUM', 'restaurant'],
  ['MINIMART', 'convenience'], ['CLINIC', 'pharmacy'], ['DENTAL', 'pharmacy'], ['HAIR SALON', 'hairdresser'], ['TAILOR', 'clothing_store'], ['BATIK', 'clothing_store'],
  ['GOLDSMITH', 'gift'], ['BOOKS', 'books'], ['HOTEL', 'hotel'], ['KARAOKE', 'karaoke'], ['ICE KACHANG', 'cafe'], ['MONEY CHANGER', 'bank'], ['ORCHIDS', 'florist']];
// (in the country's own writing: Japanese in Japan, not in Hong Kong or Mumbai; Latin where neither is read)
function fillerAsia({ lat, lon, sg }) {
  if (sg) return FILLER_SG;
  if (lat > 24 && lat < 46 && lon > 122.8 && (lon > 129.6 || lat < 32.5)) return FILLER;
  if (lat > 33 && lat < 38.7 && lon > 125.8) return FILLER_KO;
  if ((lat > 21.4 && lat < 53 && lon > 105 && lon < 135) || (lat > 27.5 && lat < 45 && lon > 88)) return FILLER_ZH;
  return FILLER_EN;
}
function nearestEdge(x, z, P) {
  let best = null;
  for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) {
    const ax = P[j], az = P[j + 1], bx = P[i], bz = P[i + 1], ex = bx - ax, ez = bz - az, L2 = ex * ex + ez * ez;
    if (L2 < 1e-6) continue;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / L2));
    const d = Math.hypot(x - ax - ex * t, z - az - ez * t);
    if (!best || d < best.d) best = { d, t, ax, az, bx, bz, L: Math.sqrt(L2) };
  }
  return best;
}
// a 4-corner outline that is close to a rectangle → its corners ordered so a→b2 is a long side
function rectOf(P) {
  const c = [[P[0], P[1]], [P[2], P[3]], [P[4], P[5]], [P[6], P[7]]];
  for (let i = 0; i < 4; i++) {
    const a = c[i], b = c[(i + 1) % 4], d = c[(i + 3) % 4];
    const ux = b[0] - a[0], uz = b[1] - a[1], vx = d[0] - a[0], vz = d[1] - a[1];
    const cos = (ux * vx + uz * vz) / (Math.hypot(ux, uz) * Math.hypot(vx, vz) || 1);
    if (Math.abs(cos) > 0.22) return null;
  }
  const l01 = Math.hypot(c[1][0] - c[0][0], c[1][1] - c[0][1]), l12 = Math.hypot(c[2][0] - c[1][0], c[2][1] - c[1][1]);
  const [a, b2, c2, d] = l01 >= l12 ? [c[0], c[1], c[2], c[3]] : [c[1], c[2], c[3], c[0]];
  return { a, b2, c2, d, short: Math.min(l01, l12) };
}

// a slip road's share of its road's width. An expressway's is one lane and its shoulders, about 8 m: at three quarters
// (11 m) it spilled over the main lanes long after the two had parted, and into the next slip road
function rampK(p) { return p.slim ? p.slim / ROAD[p.class][0] : p.known ? (p.known * 3.3 + 1) / 2 / ROAD[p.class][0] : !p.ramp ? 1 : p.class === 'motorway' || p.class === 'trunk' ? 0.55 : 0.75; }

// THE LANE THAT STOPS SHORT: a road that just ends a few metres from the side of another (the map has a flight of steps
// there, a gate, or nothing), so a strip of paving lay between the two, across the way in. It is carried on to the
// other road's line and joined to it there with a node of its own: one road surface, one corner, one crossing, and the
// traffic can use it. Only straight on (within 50 degrees of its way), only over open ground, never up to a deck, a
// motorway or a main road mapped as one, and never where the tile's own edge has cut the line
const JOIN_GAP = 5.5; // m of open ground between its end and the other's kerb
function joinEnds(feats, k, S, deg, key, inside, surveyed) {
  const C = 40, grid = new Map(), ends = [];
  const fits = (p, spec) => spec[1] === 0 && spec[2] >= 2 && spec[2] !== 7 && p.brunnel !== 'bridge' && p.brunnel !== 'ford' && !p.ramp && !(p.layer < 0);
  for (const [p, spec, geom] of feats) {
    if (!fits(p, spec)) continue;
    const hw = spec[0] * rampK(p);
    for (const line of geom) {
      if (line.length < 2) continue;
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1], b = line[i], s = { line, a, b, hw };
        for (let cx = Math.floor((Math.min(a.x, b.x) * k - 12) / C); cx <= Math.floor((Math.max(a.x, b.x) * k + 12) / C); cx++)
          for (let cz = Math.floor((Math.min(a.y, b.y) * k - 12) / C); cz <= Math.floor((Math.max(a.y, b.y) * k + 12) / C); cz++) { const kk = cx + ',' + cz, l = grid.get(kk); if (l) l.push(s); else grid.set(kk, [s]); }
      }
      if (spec[2] >= 4) for (const e of [0, line.length - 1]) if (deg.get(key(line[e].x, line[e].y)) === 1) ends.push([line, e > 0, hw]);
    }
  }
  for (const [line, last, own] of ends) {
    const E = line[last ? line.length - 1 : 0], x = E.x * k, z = E.y * k;
    if (deg.get(key(E.x, E.y)) !== 1 || x < -12 || z < -12 || x > S + 12 || z > S + 12) continue; // (another has come to it since; cut off by the tile)
    if (surveyed.some((q) => x > q[0] && x < q[2] && z > q[1] && z < q[3])) continue; // (a surveyed district's streets are measured)
    // (which way it is going at its end: over its last 6 m)
    let B = E, far = 0;
    for (let i = 1; i < line.length && far < 6; i++) { B = line[last ? line.length - 1 - i : i]; far = Math.hypot(E.x - B.x, E.y - B.y) * k; }
    if (far < 2) continue;
    const dx = ((E.x - B.x) * k) / far, dz = ((E.y - B.y) * k) / far;
    let best = null, bd = 1e9;
    for (const s of grid.get(Math.floor(x / C) + ',' + Math.floor(z / C)) || []) {
      if (s.line === line) continue;
      const ax = s.a.x * k, az = s.a.y * k, ex = s.b.x * k - ax, ez = s.b.y * k - az, L2 = ex * ex + ez * ez;
      if (L2 < 0.01) continue;
      // (the two ends of a long one, or anywhere along it: a corner of the other within 3 m is taken as the place)
      let t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / L2));
      const L = Math.sqrt(L2);
      if (t * L < 3) t = 0; else if ((1 - t) * L < 3) t = 1;
      const px = ax + ex * t - x, pz = az + ez * t - z, d = Math.hypot(px, pz);
      if (d < 0.6 || d > s.hw + JOIN_GAP || d >= bd || (px * dx + pz * dz) / d < 0.64) continue;
      bd = d; best = { s, t };
    }
    if (!best) continue;
    const { s, t } = best, q = t === 0 ? s.a : t === 1 ? s.b : { x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t };
    const gx = (q.x - E.x) * k, gz = (q.y - E.y) * k;
    let open = true;
    for (let d = 0.5; d < bd && open; d += 1) for (const o of [0, own, -own]) if (inside(x + (gx * d - gz * o) / bd, z + (gz * d + gx * o) / bd)) open = false;
    if (!open) continue;
    if (t > 0 && t < 1) {
      const i = s.line.findIndex((v, i) => i && v === s.b && s.line[i - 1] === s.a);
      if (i < 1) continue; // (that stretch has had a node put in already: too close to another lane to be worth a second)
      s.line.splice(i, 0, q);
      deg.set(key(q.x, q.y), (deg.get(key(q.x, q.y)) || 0) + 2);
    }
    const end = { x: q.x, y: q.y };
    if (last) line.push(end); else line.unshift(end);
    deg.set(key(E.x, E.y), 2);
    deg.set(key(q.x, q.y), (deg.get(key(q.x, q.y)) || 0) + 1);
  }
}

// AN OLD STREET FITS BETWEEN ITS HOUSES. Every kind of street has one width, and in an old town that was wider than the
// room there is: the shop fronts stood in the lanes, or had to be cut back. From one junction to the next each street on
// the ground is as wide as the houses beside it leave it (solid(x, z): is one there?), with a step to spare for whoever
// walks; never under the least a car can pass. A small street the map draws nearer to one side than the other is moved
// to the middle of its gap first, easing back to where it was at the junctions and at the tile's edge (S), where the
// tile next door has it. What still sticks out into it then is cut back (roadCuts). The room it gives up is pavement: that
// goes on to the house walls, or its back edge stood along them as a second kerb with a strip of low ground behind
// (such a street's entry: [half width, kind, class, the usual half width, how much wider its pavements are])
const SPARE = 0.6, EASE = 0.2, slimmest = (cls, hw) => (cls === 6 ? 1.8 : cls === 5 ? 2.5 : hw * 0.72);
export function fitBetween(feats, k, solid, meets, S = Infinity) {
  let n = 0;
  // how far from (x, z) the houses stand on side s of a line that runs (dx, dz), up to `far`
  const gap = (x, z, dx, dz, s, far) => { for (let o = 0.3; o < far; o += 0.3) if (solid(x - dz * o * s, z + dx * o * s)) return o - 0.15; return far; };
  // the points of a stretch every 3 m, in metres: [x, z, the way it runs, the point of the map it is or null]
  const steps = (P) => {
    const out = [];
    for (let i = 0; i + 1 < P.length; i++) {
      const x = P[i].x * k, z = P[i].y * k, ex = P[i + 1].x * k - x, ez = P[i + 1].y * k - z, l = Math.hypot(ex, ez), m = Math.max(1, Math.ceil(l / 3)); if (l < 0.1) continue;
      for (let j = 0; j < m; j++) out.push([x + (ex * j) / m, z + (ez * j) / m, ex / l, ez / l, j ? null : P[i]]);
    }
    const e = P[P.length - 1], o = out[out.length - 1]; if (o) out.push([e.x * k, e.y * k, o[2], o[3], e]);
    return out;
  };
  const roomOf = (Q, hw, least) => { // the half width that fits all along
    let room = hw;
    for (let i = 0; i + 1 < Q.length && room > least; i++) {
      const x = (Q[i][0] + Q[i + 1][0]) / 2, z = (Q[i][1] + Q[i + 1][1]) / 2; if (solid(x, z)) continue; // (it goes through one: a tunnel)
      for (const s of [1, -1]) room = Math.min(room, gap(x, z, Q[i][2], Q[i][3], s, room + SPARE + 0.15) - SPARE);
    }
    return room > hw - 0.01 ? hw : Math.max(least, Math.round(room * 5) / 5);
  };
  const wider = (Q, w, hw, cls) => { // how much further than its usual pavement (sw) the houses stand, where there are any
    const sw = cls <= 3 ? 3.2 : 2.4, far = hw + sw + 2.5; let out = hw - w;
    for (const [x, z, dx, dz] of Q) if (!solid(x, z)) for (const s of [1, -1]) { const o = gap(x, z, dx, dz, s, far); if (o < far) out = Math.max(out, o + 0.3 - w - sw); }
    return Math.round(Math.min(3, out) * 10) / 10;
  };
  const toMiddle = (Q, hw) => { // → the points moved over, or null
    const need = hw + SPARE, D = Q.map(([x, z, dx, dz]) => {
      if (solid(x, z)) return 0;
      const a = gap(x, z, dx, dz, 1, need + 3), b = gap(x, z, dx, dz, -1, need + 3);
      return Math.min(a, b) >= need ? 0 : a < b ? -Math.min(need - a, (b - a) / 2) : Math.min(need - b, (a - b) / 2);
    });
    const M = D.map((_, i) => { let t = 0, c = 0; for (let j = Math.max(0, i - 2); j <= Math.min(D.length - 1, i + 2); j++) { t += D[j]; c++; } return t / c; });
    const cap = Q.map(([x, z]) => Math.min(3, EASE * Math.max(0, Math.min(x, z, S - x, S - z)))); cap[0] = cap[cap.length - 1] = 0;
    for (let i = 1; i < Q.length; i++) cap[i] = Math.min(cap[i], cap[i - 1] + EASE * Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]));
    for (let i = Q.length - 2; i >= 0; i--) cap[i] = Math.min(cap[i], cap[i + 1] + EASE * Math.hypot(Q[i][0] - Q[i + 1][0], Q[i][1] - Q[i + 1][1]));
    let any = false;
    const R = Q.map(([x, z, dx, dz, at], i) => { const d = Math.max(-cap[i], Math.min(cap[i], M[i])); if (Math.abs(d) < 0.05) return [x, z, dx, dz, at]; any = true; return [x - dz * d, z + dx * d, dx, dz, null]; });
    return any ? R : null;
  };
  for (let f = feats.length - 1; f >= 0; f--) {
    const [p, spec, geom] = feats[f];
    if (spec[1] !== 0 || spec[2] < 2 || p.brunnel === 'bridge' || p.ramp || p.slim || p.known) continue;
    const hw = spec[0], least = slimmest(spec[2], hw); if (hw <= least) continue;
    const out = []; let any = false;
    for (const line of geom) {
      for (let a = 0; a + 1 < line.length;) {
        let b = a + 1; while (b + 1 < line.length && !meets(line[b])) b++;
        let P = line.slice(a, b + 1), Q = steps(P), w = roomOf(Q, hw, least);
        if (w < hw && spec[2] >= 4) {
          const R = toMiddle(Q, hw);
          if (R) {
            const v = roomOf(R, hw, least);
            if (v >= w) { w = v; any = true; Q = R; P = R.filter((q, i) => q[4] || i % 2 === 0 || i === R.length - 1).map((q) => q[4] || { x: q[0] / k, y: q[1] / k }); }
          }
        }
        const more = w < hw ? wider(Q, w, hw, spec[2]) : 0, last = out[out.length - 1];
        if (last && last.line === line && last.w === w && last.more === more) last.pts.push(...P.slice(1)); else out.push({ line, w, more, pts: P });
        if (w < hw) { any = true; n++; }
        a = b;
      }
    }
    if (any) feats.splice(f, 1, ...out.map((o) => [p, o.w < hw ? [o.w, spec[1], spec[2], hw, o.more] : spec, [o.pts]]));
  }
  return n;
}

// THE WIDTH OF AN EXPRESSWAY'S HALVES. Every motorway carriageway was drawn 15 m wide, right for a road of three or four
// lanes, but a city's run two a side with their middles 8 m apart: the halves lay on each other, with walls in each
// other's lanes. Where the map has the two closer than they are wide, each takes half the space between them, two
// lanes at least; one width for all of a road that runs on through the tile, a stretch on its own included.
// (each such line becomes a feature by itself, its road's entry [half width, kind, class, the usual half width])
const LEAST = 4.1;
function ownWidth(feats, k) {
  const M = [];
  for (let f = feats.length - 1; f >= 0; f--) {
    const [p, spec, geom] = feats[f];
    if (p.class !== 'motorway' || p.ramp || !p.oneway) continue;
    feats.splice(f, 1, ...geom.map((line) => { const e = [p, spec, [line]]; M.push(e); return e; }));
  }
  if (M.length < 2) return;
  const C = 40, grid = new Map(), at = new Map(), up = M.map((_, i) => i), find = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  M.forEach(([p, , [line]], m) => {
    const one = Math.sign(p.oneway);
    line.forEach((q, i) => {
      const kk = Math.round(q.x) + ',' + Math.round(q.y), o = at.get(kk);
      if (o == null) at.set(kk, m); else up[find(m)] = find(o);
      if (!i) return;
      const a = line[i - 1], s = [a.x * k, a.y * k, (q.x - a.x) * k, (q.y - a.y) * k, one, m];
      for (let cx = Math.floor((Math.min(a.x, q.x) * k - 16) / C); cx <= Math.floor((Math.max(a.x, q.x) * k + 16) / C); cx++) for (let cz = Math.floor((Math.min(a.y, q.y) * k - 16) / C); cz <= Math.floor((Math.max(a.y, q.y) * k + 16) / C); cz++) { const c = cx + ',' + cz, l = grid.get(c); if (l) l.push(s); else grid.set(c, [s]); }
    });
  });
  const G = new Map(); // each road → the space to its other half, every 15 m of it (null: none near)
  M.forEach(([p, spec, [line]], m) => {
    const one = Math.sign(p.oneway), g = find(m), out = G.get(g) || G.set(g, []).get(g);
    for (let i = 1; i < line.length; i++) {
      const ax = line[i - 1].x * k, az = line[i - 1].y * k, ex = line[i].x * k - ax, ez = line[i].y * k - az, l = Math.hypot(ex, ez), n = Math.max(1, Math.round(l / 15));
      if (l < 1) continue;
      for (let j = 0; j < n; j++) {
        const x = ax + (ex * (j + 0.5)) / n, z = az + (ez * (j + 0.5)) / n;
        let d = null;
        for (const [bx, bz, fx, fz, o2, m2] of grid.get(Math.floor(x / C) + ',' + Math.floor(z / C)) || []) {
          const l2 = fx * fx + fz * fz;
          if (m2 === m || l2 < 0.01 || ((ex * fx + ez * fz) / (l * Math.sqrt(l2))) * one * o2 > -0.9) continue; // (the other way, side by side)
          const u = ((x - bx) * fx + (z - bz) * fz) / l2;
          if (u < -0.02 || u > 1.02) continue;
          const D = Math.hypot(bx + fx * u - x, bz + fz * u - z);
          if (D > 3 && D < 2 * spec[0] && (d == null || D < d)) d = D; // (nearer than 3 m: one over the other)
        }
        out.push(d);
      }
    }
  });
  const W = new Map();
  // (a stub under a metre, cut off by the tile's edge, has no measurements at all: its width came out NaN, and the search
  // along its cross-section never ended)
  for (const [g, D] of G) { const near = D.filter((d) => d != null).sort((a, b) => a - b); if (near.length && near.length >= D.length * 0.3) W.set(g, near[near.length >> 1] / 2 - 0.1); }
  M.forEach((e, m) => { const w = W.get(find(m)); if (w != null) { const s = e[1]; e[1] = [Math.min(s[0], Math.max(LEAST, w)), s[1], s[2], s[0]]; } });
}

// BRIDGES AND OVERPASSES: how far each carriageway is raised above the street (m), so a bridge passes over what it
// crosses instead of lying on it. A bridge deck stands CLEAR m per layer above the ground (plus its slab). All the
// roads that meet are one net of points, a few metres apart, and their heights are settled together: roads that join
// are level where they join, a road over another keeps a storey clear of it, and a road that lands on a street is down
// at it. The big roads are settled first (motorways, then trunk roads, their slip roads, the other streets) and the
// smaller ones climb to them, over as much of the road leading up as it takes. A road that runs off the tile keeps the
// height the tile next door gives it, so the two agree. All from the line work alone (flat ground): the layer adds
// the terrain, keeps the rise only for structures that cross a road the terrain doesn't already clear (a stream or
// river bridge, or one over a quay, stays where its ends are), and over a valley a deck still spans its ends.
// (each mapped layer above the first adds LAYER_UP, up to three levels: OSM layers count order, not storeys, so a
// layer=5 deck in a station is not 27 m up)
// is (X, Z), in the metres of tile (x, y) of N by N, in a surveyed district or so near it that a ramp would reach into it?
function surveyedBy(x, y, N, S, by = 160) {
  const row = (lat) => { const s = Math.sin((lat * Math.PI) / 180); return ((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * N - y) * S; }, col = (lon) => (((lon + 180) / 360) * N - x) * S;
  const L = PLATEAU_ZONES.map(zoneBox).map((B) => [col(B.w) - by, row(B.n) - by, col(B.e) + by, row(B.s) + by]).filter((q) => q[0] < 2 * S && q[2] > -S && q[1] < 2 * S && q[3] > -S);
  const keep = (X, Z) => L.some((q) => X > q[0] && X < q[2] && Z > q[1] && Z < q[3]);
  const [la, lo] = [35.6595, 139.7005], M = 111195; // (Shibuya's square: its anchor, and a tile's metres in its own: tunnelRamps.js upInHouse)
  if (L.length && Math.abs((180 / Math.PI) * Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / N))) - la) < 0.1 && Math.abs(((x + 0.5) / N) * 360 - 180 - lo) < 0.1) keep.square = (X, Z) => [(((x + X / S) / N) * 360 - 180 - lo) * M * Math.cos((la * Math.PI) / 180), (la - (180 / Math.PI) * Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + Z / S)) / N)))) * M];
  return keep;
}
const CLEAR = 5.5, SLAB = 0.9, LAYER_UP = 2.5, STOREY = 5.4;
function elevate(feats, k, round = [], boxes = [], areas = [], plan = null, under = null) { // under: where a road goes on into a tunnel at its own height: it needn't come down for it; round: the map past the tile's edges, for its railways (railGrade.js)
  if (!feats.some(([p, spec]) => p.brunnel === 'bridge' && spec[1] !== 2) && !round.some((q) => q.rail && (q.bridge || q.tunnel))) return null;
  const foot = []; // the footbridges [x, z, x, z]
  for (const [p, spec, geom] of feats) if (spec[1] === 2 && p.brunnel === 'bridge') for (const l of geom) for (let i = 0; i + 1 < l.length; i++) foot.push([l[i].x * k, l[i].y * k, l[i + 1].x * k, l[i + 1].y * k]);
  const L = [], at = new Map(); // lines; node key → [{ o, i }]
  feats.forEach(([p, spec, geom], fi) => {
    if (spec[1] === 2) return; // paths stay on the ground
    const bridge = p.brunnel === 'bridge';
    geom.forEach((line, li) => {
      if (line.length < 2) return;
      const o = { fi, li, bridge, rail: spec[1] === 1, own: spec[1] === 1 && isRail(p), layer: Math.max(1, p.layer || 1), cls: spec[2], ramp: !!(p.ramp || p.lands), way: !p.ramp, one: Math.sign(p.oneway || 0), W: bridge ? CLEAR + LAYER_UP * (Math.min(3, Math.max(1, p.layer || 0)) - 1) + SLAB : 0, hw: spec[0] * rampK(p), room: (spec[3] ?? spec[0]) * (p.ramp ? 0.75 : 1), x: [], z: [], d: [], keys: [], out: [] };
      for (let i = 0; i < line.length; i++) {
        const q = line[i], x = q.x * k, z = q.y * k;
        o.d.push(i ? o.d[i - 1] + Math.hypot(x - o.x[i - 1], z - o.z[i - 1]) : 0);
        o.x.push(x); o.z.push(z); o.out.push(q.x < 0 || q.y < 0 || q.x > EXT || q.y > EXT);
        const kk = spec[1] + ':' + Math.round(q.x) + ',' + Math.round(q.y);
        o.keys.push(kk);
        let a = at.get(kk); if (!a) at.set(kk, (a = [])); a.push({ o, i });
      }
      o.total = o.d[o.d.length - 1];
      o.flat = bridge && !o.rail && o.cls > 1 && flatOn(areas, o.x, o.z);
      L.push(o);
    });
  });
  const B = L.filter((o) => o.bridge);
  // (the railways first, and on their own)
  const RL = L.filter((o) => !o.rail || o.own).map((o) => ({ x: o.x.slice(), z: o.z.slice(), rail: o.rail, bridge: o.bridge, layer: feats[o.fi][0].layer || 0, hw: o.hw, car: o.cls !== 6, main: o.cls === 0, flat: o.flat, low: feats[o.fi][0].low, known: feats[o.fi][0].known, o }));
  railGrade(RL.concat(round), { over: CLEAR + SLAB, up: LAYER_UP, storey: STOREY }, (x, z) => boxes.some((q) => x > q[0] - 30 && x < q[2] + 30 && z > q[1] - 30 && z < q[3] + 30));
  for (const q of RL) if (q.rail && q.g) q.o.grade = q.g;
  const lie = (o) => o.grade?.y.some((y) => Math.abs(y) > 0.05);
  if (!B.length && !L.some(lie)) return null;
  // (an expressway over an avenue, each with a point at the same spot on the map's half-metre grid: two roads going
  // through there on two levels don't meet. What only ends there joins the one nearest its own level)
  for (const [kk, E] of [...at]) {
    if (E.length < 2) continue;
    const lv = ({ o }) => (o.bridge ? o.layer : 0), by = new Map();
    for (const e of E) { const l = lv(e), a = by.get(l); if (a) a.push(e); else by.set(l, [e]); }
    if (by.size < 2) continue;
    const dirOf = ({ o, i }) => { const j = i ? i - 1 : 1, x = o.x[j] - o.x[i], z = o.z[j] - o.z[i], l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
    const thru = [...by].filter(([, A]) => A.some(({ o, i }) => i > 0 && i < o.keys.length - 1) || A.some((a, n) => A.some((b, m) => { if (m <= n) return false; const p = dirOf(a), q = dirOf(b); return p[0] * q[0] + p[1] * q[1] < -0.85; }))).map(([l]) => l).sort((a, b) => a - b);
    if (thru.length < 2) continue;
    const to = new Map(thru.map((l, n) => [l, n ? kk + '^' + l : kk]));
    at.delete(kk);
    for (const e of E) { const l = lv(e), g = to.get(thru.reduce((a, b) => (Math.abs(b - l) < Math.abs(a - l) ? b : a))); e.o.keys[e.i] = g; const a = at.get(g); if (a) a.push(e); else at.set(g, [e]); }
  }
  // (the map tile's lines are thinned out: a slip road can end on a motorway where that has no point of its own any more,
  // and seemed to end in mid-air there. Such an end gets a point on the road it lies on)
  {
    const Q = 60, cells = new Map(), put = new Map();
    for (const o of L) for (let i = 1; i < o.x.length; i++) for (let cx = Math.floor((Math.min(o.x[i - 1], o.x[i]) - 2) / Q); cx <= Math.floor((Math.max(o.x[i - 1], o.x[i]) + 2) / Q); cx++) for (let cz = Math.floor((Math.min(o.z[i - 1], o.z[i]) - 2) / Q); cz <= Math.floor((Math.max(o.z[i - 1], o.z[i]) + 2) / Q); cz++) { const kk = cx + ',' + cz, a = cells.get(kk); if (a) a.push([o, i]); else cells.set(kk, [[o, i]]); }
    for (const o of L) for (const e of [0, o.keys.length - 1]) {
      const kk = o.keys[e], x = o.x[e], z = o.z[e];
      if (o.out[e] || at.get(kk).length > 1) continue;
      let best = null, bd = 2;
      for (const [q, i] of cells.get(Math.floor(x / Q) + ',' + Math.floor(z / Q)) || []) {
        if (q === o || q.rail !== o.rail) continue;
        const ex = q.x[i] - q.x[i - 1], ez = q.z[i] - q.z[i - 1], l2 = ex * ex + ez * ez || 1, u = ((x - q.x[i - 1]) * ex + (z - q.z[i - 1]) * ez) / l2, d = Math.hypot(q.x[i - 1] + ex * u - x, q.z[i - 1] + ez * u - z) + (q.bridge === o.bridge ? 0 : 0.8) + Math.abs(q.layer - o.layer) * 0.2;
        if (u > 0 && u < 1 && d < bd) { bd = d; best = !q.bridge && !o.bridge && o.cls > 1 ? null : [q, i, u]; } // (a street that ends on another street needs no point there; but the slip road overhead isn't what it ends on: it pulled that down from 22 m to 12)
      }
      if (best) { const [q, i, u] = best; let a = put.get(q); if (!a) put.set(q, (a = [])); a.push([i, u, kk]); }
    }
    for (const [q, A] of put) for (const [i, u, kk] of A.sort((a, b) => b[0] - a[0] || b[1] - a[1])) {
      const x = q.x[i - 1] + (q.x[i] - q.x[i - 1]) * u, z = q.z[i - 1] + (q.z[i] - q.z[i - 1]) * u;
      q.d.splice(i, 0, q.d[i - 1] + (q.d[i] - q.d[i - 1]) * u); q.x.splice(i, 0, x); q.z.splice(i, 0, z); q.keys.splice(i, 0, kk); q.out.splice(i, 0, false);
      for (const E of at.values()) for (const f of E) if (f.o === q && f.i >= i) f.i++;
      at.get(kk).push({ o: q, i });
    }
  }
  // (the raised roads in a grid: for what passes over what, and for the columns: one under an upper deck mustn't stand
  // in the lanes of a lower)
  const C = 40, decks = new Map();
  for (const o of B) for (let i = 1; i < o.x.length; i++) {
    const s = [o.x[i - 1], o.z[i - 1], o.x[i], o.z[i], o.hw, o, i];
    for (let cx = Math.floor((Math.min(s[0], s[2]) - 14) / C); cx <= Math.floor((Math.max(s[0], s[2]) + 14) / C); cx++) for (let cz = Math.floor((Math.min(s[1], s[3]) - 14) / C); cz <= Math.floor((Math.max(s[1], s[3]) + 14) / C); cz++) { const kk = cx + ',' + cz; const a = decks.get(kk); if (a) a.push(s); else decks.set(kk, [s]); }
  }
  const segD2 = (s, x, z) => { const ex = s[2] - s[0], ez = s[3] - s[1], l2 = ex * ex + ez * ez || 1, u = Math.max(0, Math.min(1, ((x - s[0]) * ex + (z - s[1]) * ez) / l2)); return (s[0] + ex * u - x) ** 2 + (s[1] + ez * u - z) ** 2; };
  // (room: the width of its kind of road, whatever it is drawn at (ownWidth) and a little more than its lanes for a slip road, so both halves of a road it brushes against are raised alike)
  // a deck that passes over another raised road stands a full storey over that one (LAYER_UP alone left them passing
  // through each other, and a car on one slipped on to the other). Lowest layer first, so stacks add up
  for (const o of [...B].sort((a, b) => a.layer - b.layer)) {
    if (o.layer < 2) continue;
    const mine = new Set(o.keys);
    for (let i = 1; i < o.x.length; i++) {
      const l = o.d[i] - o.d[i - 1], n = Math.max(1, Math.ceil(l / 8));
      for (let k = 0; k <= n; k++) {
        const x = o.x[i - 1] + ((o.x[i] - o.x[i - 1]) * k) / n, z = o.z[i - 1] + ((o.z[i] - o.z[i - 1]) * k) / n;
        for (const s of decks.get(Math.floor(x / C) + ',' + Math.floor(z / C)) || []) {
          const q = s[5];
          if (q.layer >= o.layer || q.W + STOREY <= o.W || segD2(s, x, z) > (q.room + o.room * 0.7) ** 2 || q.keys.some((kk) => mine.has(kk))) continue;
          o.W = Math.min(CLEAR + SLAB + 2 * STOREY, q.W + STOREY);
        }
      }
    }
  }
  // what each bridge crosses: ordinary roads under it (no shared vertex)
  const segs = new Map();
  for (const o of L) if (!o.bridge) for (let i = 1; i < o.x.length; i++) {
    const s = [o.x[i - 1], o.z[i - 1], o.x[i], o.z[i], o.hw, o, i];
    for (let cx = Math.floor(Math.min(s[0], s[2]) / C); cx <= Math.floor(Math.max(s[0], s[2]) / C); cx++)
      for (let cz = Math.floor(Math.min(s[1], s[3]) / C); cz <= Math.floor(Math.max(s[1], s[3]) / C); cz++) {
        const kk = cx + ',' + cz; let a = segs.get(kk); if (!a) segs.set(kk, (a = [])); a.push(s);
      }
  }
  const near = (x0, z0, x1, z1, visit) => {
    const seen = new Set();
    for (let cx = Math.floor(Math.min(x0, x1) / C); cx <= Math.floor(Math.max(x0, x1) / C); cx++)
      for (let cz = Math.floor(Math.min(z0, z1) / C); cz <= Math.floor(Math.max(z0, z1) / C); cz++)
        for (const s of segs.get(cx + ',' + cz) || []) if (!seen.has(s)) { seen.add(s); visit(s); }
  };
  const main = (o) => !o.rail && o.cls <= 1;
  const crossings = []; // [line key, metres along it, how high what it crosses is raised]: for the layer, which checks the clearance on the real terrain
  const over = []; // [line, metres along it, half the width of what it crosses there]
  for (const o of B) for (let i = 1; i < o.x.length; i++) {
    const ax = o.x[i - 1], az = o.z[i - 1], ex = o.x[i] - ax, ez = o.z[i] - az, l = o.d[i] - o.d[i - 1];
    if (l < 0.5) continue;
    near(ax, az, ax + ex, az + ez, ([cx, cz, dx, dz, hw, q, qi]) => {
      const fx = dx - cx, fz = dz - cz, den = ex * fz - ez * fx;
      if (Math.abs(den) < 1e-6) return;
      const t = ((cx - ax) * fz - (cz - az) * fx) / den, u = ((cx - ax) * ez - (cz - az) * ex) / den;
      if (t <= 0.001 || t >= 0.999 || u < 0 || u > 1) return;
      const sin = Math.abs(den) / (l * Math.hypot(fx, fz));
      const y = q.grade ? Math.min(0, gradeAt(q.grade, q.d[qi - 1] + u * (q.d[qi] - q.d[qi - 1]))) : 0; // (a railway in its cutting)
      over.push([o, o.d[i - 1] + t * l, Math.min(30, (hw + 1.5) / Math.max(0.2, sin)), y]);
      crossings.push([o.fi + ':' + o.li, o.d[i - 1] + t * l, y]);
    });
  }

  // (a street's bridge over nothing but railways in their cutting: no higher than those need, with the pieces it runs on in)
  {
    const low = new Map(); for (const [o,,, y] of over) low.set(o, Math.min(low.get(o) ?? 0, 0) === 0 && low.has(o) ? 0 : Math.max(low.get(o) ?? -1e3, y));
    for (const [o, y] of low) if (y < -0.5 && o.layer < 2 && o.cls) {
      const go = [o], seen = new Set(go);
      while (go.length) { const q = go.pop(); q.W = Math.min(q.W, Math.max(0, CLEAR + SLAB + y - (q.flat ? 0.5 : 0))); q.dug = true; for (const kk of [q.keys[0], q.keys[q.keys.length - 1]]) for (const e of at.get(kk)) if (e.o.bridge && !e.o.rail && !seen.has(e.o) && !(low.get(e.o) >= -0.5)) { seen.add(e.o); go.push(e.o); } }
    }
  }

  // THE HEIGHTS, SETTLED TOGETHER. Every raised road, every slip road and the roads leading up to them are one net of
  // points STEP m apart; roads that meet share the point they meet at, so there is never a step where one ends and the
  // next begins. The net is let settle under the rules a road engineer works to: it reaches for its deck height, no
  // steeper than its kind of road may be, its slope changing gently; a slip road lies level with the road it leaves or
  // joins until the two are clear of each other; the two halves of a road keep level; what passes over another keeps a
  // storey above it; and it lands on the street where it joins the street. (Worked out road by road before, each from its
  // own ends, neighbours came out up to 19 m apart where the map's pieces didn't line up)
  const STEP = 9;
  const net = new Map(), H = [], pin = [], want = [], pull = []; // each point: height, fixed?, the height it reaches for, how hard
  const point = (kk) => { let v = kk == null ? null : net.get(kk); if (v == null) { v = H.length; H.push(0); pin.push(0); want.push(0); pull.push(0); if (kk != null) net.set(kk, v); } return v; };
  const lines = [];
  const lay = (o) => { // a line's points: its own vertices and enough between them
    if (o.p) return;
    o.p = []; o.s = []; o.at = [];
    for (let i = 0; i < o.x.length; i++) {
      if (i) { const l = o.d[i] - o.d[i - 1], n = Math.ceil(l / STEP); for (let k = 1; k < n; k++) { o.p.push(point(null)); o.s.push(o.d[i - 1] + (l * k) / n); } }
      o.at.push(o.p.length); o.p.push(point(o.keys[i])); o.s.push(o.d[i]);
    }
    lines.push(o);
  };
  const flat = (o) => o.dug ? o.W : CLEAR + SLAB + LAYER_UP * (Math.min(3, o.layer) - 1); // (its height by its layer alone: what the next tile takes it for too)
  for (const o of B) {
    lay(o);
    o.p.forEach((v, j) => {
      let i = 0; while (i < o.at.length - 1 && o.at[i + 1] <= j) i++;
      const off = o.out[i] || o.out[Math.min(o.out.length - 1, i + 1)], w = off ? flat(o) : o.W;
      if (!pull[v] || w < want[v]) want[v] = w;
      pull[v] = Math.max(pull[v], off ? 0.3 : o.ramp ? 0.004 : 0.05);
    });
  }
  // the roads leading up to them: a main road's own slip roads and its next stretches as far as a gentle climb needs, a
  // street as far as its first junction, which stays on the ground
  const reach = new Map(), queue = [];
  for (const o of B) for (const kk of o.keys) if (!reach.has(kk)) { reach.set(kk, 0); queue.push(kk); }
  const FAR = 260;
  for (let q = 0; q < queue.length; q++) {
    const kk = queue[q], here = at.get(kk), D = reach.get(kk), v = net.get(kk), deck = here.some((e) => e.o.bridge);
    const plain = here.filter((e) => !e.o.bridge), streets = plain.filter((e) => !main(e.o));
    if (!plain.length) { // (a bridge that ends on nothing comes down there, before a tunnel; a railway's runs on into a building)
      if (here.length === 1 && !(under?.has(kk.slice(2)) && here[0].o.layer > 0) && !here[0].o.rail && !here[0].o.out[here[0].i] && (here[0].i === 0 || here[0].i === here[0].o.keys.length - 1)) pin[v] = 1;
      continue;
    }
    const ends = here.filter((e) => e.o.bridge && (e.i === 0 || e.i === e.o.keys.length - 1)).length, through = here.filter((e) => e.o.bridge).length - ends;
    if (deck && here.some((e) => e.o.bridge && e.o.total < 15 && e.o.keys.some((q) => q !== kk && at.get(q).some((f) => f.o !== e.o && f.o.bridge)))) { /* (a scrap of a bridge between it and the rest: no room to come down) */ }
    else if (deck ? !through && ends < 2 && streets.length > (main(here.find((e) => e.o.bridge).o) ? 0 : 1) : streets.length > 1 || (streets.length && plain.length > 1)) { pin[v] = 1; continue; }
    if (D >= FAR) { pin[v] = 1; continue; }
    for (const { o, i } of plain) {
      lay(o);
      for (const dir of [1, -1]) for (let j = i + dir; j >= 0 && j < o.keys.length; j += dir) {
        const k2 = o.keys[j], d = D + Math.abs(o.d[j] - o.d[i]);
        if (reach.has(k2) && reach.get(k2) <= d) break;
        const seen = reach.has(k2);
        reach.set(k2, d);
        if (d >= FAR && !(j === 0 || j === o.keys.length - 1)) pin[net.get(k2)] = 1;
        else if (at.get(k2).length > 1 || j === 0 || j === o.keys.length - 1) { if (!seen) queue.push(k2); break; }
      }
    }
  }
  for (const o of L) if (!o.p && lie(o)) lay(o);
  // (and whatever of those roads lies past where the climb ends stays on the ground)
  for (const o of lines) if (!o.bridge) o.keys.forEach((kk, i) => { if (!reach.has(kk)) pin[net.get(kk)] = 1; });
  // (but a slip road between two that are both up there doesn't come down to the street half way: it fell 7 m, and climbed
  // back in the last five to the highway it joins)
  for (const o of lines) if (!o.bridge && main(o) && o.ramp && o.total < 2 * FAR) {
    const n = o.keys.length - 1, far = (kk) => reach.has(kk) && reach.get(kk) < FAR && !pin[net.get(kk)];
    if (far(o.keys[0]) && far(o.keys[n]) && !o.out.some((q) => q)) for (let i = 1; i < n; i++) if (at.get(o.keys[i]).length === 1) pin[net.get(o.keys[i])] = 0;
  }
  // (a road that goes on the ground from there: its last point holds it down)
  for (const o of lines) if (!o.bridge) for (const i of [0, o.keys.length - 1]) { const v = net.get(o.keys[i]); if (at.get(o.keys[i]).length === 1 && !o.out[i]) pin[v] = 1; else if (o.out[i] && !pin[v]) { pull[v] = 0.3; want[v] = 0; } }
  // (nor does a slip road climb while it still lies in the lanes of a street that starts at the same corner: cars going
  // along that street dropped off its side. Not a motorway's: those are long and tight, and what they lost in length they
  // made up in steepness)
  for (const o of lines) if (!o.bridge && o.ramp && o.cls === 1) for (const e of [0, o.keys.length - 1]) {
    if (!pin[net.get(o.keys[e])] || o.total < 45) continue;
    // (one that comes up right beside a road that is low there, or comes down itself, needs all its length to meet that at its height)
    if (o.d.some((d, i) => (e ? o.total - d : d) < 80 && (decks.get(Math.floor(o.x[i] / C) + ',' + Math.floor(o.z[i] / C)) || []).some((s) => main(s[5]) && s[5].way && (s[5].ramp || s[5].layer < 2) && segD2(s, o.x[i], o.z[i]) < (s[4] + o.hw) ** 2))) continue;
    const S = at.get(o.keys[e]).filter(({ o: q }) => q !== o && !q.p && !q.rail && q.cls > 1 && q.cls < 6);
    const hold = []; let clear = false;
    for (let i = 0; S.length && i < o.p.length; i++) {
      const j = e ? o.p.length - 1 - i : i, d = e ? o.total - o.s[j] : o.s[j];
      let n = 1; while (n < o.d.length - 1 && o.d[n] < o.s[j]) n++;
      const t = (o.s[j] - o.d[n - 1]) / Math.max(1e-6, o.d[n] - o.d[n - 1]), x = o.x[n - 1] + (o.x[n] - o.x[n - 1]) * t, z = o.z[n - 1] + (o.z[n] - o.z[n - 1]) * t;
      if (!S.some(({ o: q }) => { for (let m = 1; m < q.x.length; m++) if (segD2([q.x[m - 1], q.z[m - 1], q.x[m], q.z[m]], x, z) < (q.hw + o.hw - 1) ** 2) return true; return false; })) { clear = true; break; }
      if (d > 24) break;
      hold.push(o.p[j]);
    }
    // (one that is still in them after that runs along that street: held down it lay lower than the street, and the drop was the other way)
    if (clear) for (const v of hold) pin[v] = 1;
  }
  const N = H.length;
  // a stretch of a main road on the ground between two bridges stays up as far as a gentle slope would carry it
  {
    const lab = new Float32Array(N); for (const o of B) if (main(o) && !o.ramp) for (const v of o.p) lab[v] = Math.max(lab[v], want[v]);
    const L2 = lines.filter((o) => !o.bridge && main(o) && !o.ramp);
    for (let v = 0; v < N; v++) if (pin[v]) lab[v] = 0;
    for (let it = 0; it < 12; it++) for (const o of L2) { for (let j = 1; j < o.p.length; j++) { if (!pin[o.p[j]]) lab[o.p[j]] = Math.max(lab[o.p[j]], lab[o.p[j - 1]] - 0.035 * (o.s[j] - o.s[j - 1])); } for (let j = o.p.length - 1; j > 0; j--) { if (!pin[o.p[j - 1]]) lab[o.p[j - 1]] = Math.max(lab[o.p[j - 1]], lab[o.p[j]] - 0.035 * (o.s[j] - o.s[j - 1])); } }
    for (const o of L2) for (const v of o.p) if (!pull[v]) { want[v] = lab[v]; pull[v] = 0.05; }
  }
  for (const o of lines) if (!o.bridge && !main(o)) for (const v of o.p) if (!pull[v]) pull[v] = 0.02;
  // every raised line's pieces in a grid, to find which lie over, on or beside which
  const G2 = new Map();
  for (const o of lines) for (let j = 1; j < o.p.length; j++) {
    let i = 1; while (i < o.d.length - 1 && o.d[i] < o.s[j] - 1e-6) i++;
    const f = (s) => { const t = (s - o.d[i - 1]) / Math.max(1e-6, o.d[i] - o.d[i - 1]); return [o.x[i - 1] + (o.x[i] - o.x[i - 1]) * t, o.z[i - 1] + (o.z[i] - o.z[i - 1]) * t]; };
    const [ax, az] = f(o.s[j - 1]), [bx, bz] = f(o.s[j]), s = [ax, az, bx - ax, bz - az, o, j, Math.hypot(bx - ax, bz - az) || 1e-3], m = o.hw + 9;
    (o.g ||= []).push(s);
    for (let cx = Math.floor((Math.min(ax, bx) - m) / C); cx <= Math.floor((Math.max(ax, bx) + m) / C); cx++) for (let cz = Math.floor((Math.min(az, bz) - m) / C); cz <= Math.floor((Math.max(az, bz) + m) / C); cz++) { const kk = cx * 8192 + cz, a = G2.get(kk); if (a) a.push(s); else G2.set(kk, [s]); }
  }
  const spot = (o, j) => { const s = o.g[Math.max(0, j - 1)]; return j ? [s[0] + s[2], s[1] + s[3], s[2] / s[6], s[3] / s[6]] : [s[0], s[1], s[2] / s[6], s[3] / s[6]]; };
  const beside = (x, z, visit) => { // visit(line, its piece, how far along the piece, distance)
    for (const s of G2.get(Math.floor(x / C) * 8192 + Math.floor(z / C)) || []) { const u = ((x - s[0]) * s[2] + (z - s[1]) * s[3]) / (s[6] * s[6]), v = Math.max(0, Math.min(1, u)); visit(s[4], s, v, Math.hypot(s[0] + s[2] * v - x, s[1] + s[3] * v - z), u); }
  };
  const rank = (o) => (o.rail ? 0 : main(o) ? (o.ramp ? 2 : o.cls) : 3); // (the bigger road first)
  const ties = []; // [point, its other's two points, how far between them, gap, how much of the correction it takes]: level with it (gap 0), or at least that far over it
  const joined = new Set(); // line pairs that run into each other
  const id = new Map(lines.map((o, n) => [o, n])), pk = (o, q) => Math.min(id.get(o), id.get(q)) * 65536 + Math.max(id.get(o), id.get(q));
  const nodes = new Map(); // where two lines meet
  for (const [kk, E] of at) { const A = E.filter((e) => e.o.p); if (A.length > 1) for (const e of A) for (const f of A) if (id.get(e.o) < id.get(f.o)) { const k = pk(e.o, f.o), l = nodes.get(k), P = [e.o.x[e.i], e.o.z[e.i]]; if (l) l.push(P); else nodes.set(k, [P]); } void kk; }
  // (a slip road's bridge mapped a level lower than the road it leaves, that goes from one side of that road to the other,
  // passes under it, as in Umeda: held level with it for as long as it lies on it, it wove through all its lanes. With the
  // bridges of its level that lead there. One mapped a level higher goes over it)
  const dives = new Set(), flies = new Set();
  // (how high a slip road that goes over has got by s, from its end e: no limit, unless a bridge of a lower level begins it)
  const climb = (o, e, s) => (at.get(o.keys[e ? o.keys.length - 1 : 0]).some((r) => r.o !== o && r.o.p && r.o.bridge && r.o.layer < o.layer) ? 0.072 * Math.max(0, (e ? o.total - s : s) - 8) : 1e3);
  for (const o of lines) if (o.bridge && o.ramp && !o.rail) for (const [set, way] of [[dives, 1], [flies, -1]]) {
    const was = new Map(); let over = 0; // (the side it lay on, road by road, those that run on into one another as one: to the left of one and to the right of another it crosses neither)
    for (let j = 0; j < o.p.length && !over; j++) {
      const [x, z, tx, tz] = spot(o, j); let b = 12, side = 0, by = null;
      beside(x, z, (q, s, u, d, raw) => { if (q.bridge && main(q) && q.way && (q.layer - o.layer) * way > 0 && d < b && raw > -0.05 && raw < 1.05 && Math.abs((s[2] * tx + s[3] * tz) / s[6]) > 0.8) { b = d; by = q; side = Math.sign((s[0] + s[2] * u - x) * tz - (s[1] + s[3] * u - z) * tx) * d; } });
      if (Math.abs(side) <= 2.5) continue;
      for (const [q, [v, t]] of was) if (v * side < 0 && (q === by || q.keys[0] === by.keys[by.keys.length - 1] || by.keys[0] === q.keys[q.keys.length - 1])) over = t + ((o.s[j] - t) * v) / (v - side);
      was.set(by, [side, o.s[j]]);
    }
    // (one that starts level with the road it leaves and is across another before it can have climbed clear of a car stays as it is: taken
    // apart all the same, that road went down three metres and up again in its place)
    if (over && !(way < 0 && [0, 1].some((e) => climb(o, e, over) < 3.8))) set.add(o);
  }
  for (const o of dives) for (const e of [0, o.keys.length - 1]) for (const { o: q } of at.get(o.keys[e])) if (q.p && q.bridge && q.ramp && q.layer === o.layer) dives.add(q);
  { // from every end of a road, along the roads it meets there, for as long as it lies on them
    const work = [];
    for (const o of lines) if (!o.rail) for (const e of [0, 1]) work.push([o, e, at.get(o.keys[e ? o.keys.length - 1 : 0]).filter((q) => q.o !== o && q.o.p && rank(q.o) <= rank(o)).map((q) => q.o), 0]);
    while (work.length) {
      const [o, e, from, deep] = work.pop(), cand = new Set(from), n = o.p.length;
      let all = cand.size > 0;
      for (let k = 0; k < n && all; k++) {
        const j = e ? n - 1 - k : k, [x, z, tx, tz] = spot(o, j);
        let b = null;
        beside(x, z, (q, s, u, d, raw) => {
          if (!cand.has(q) || d > o.hw + q.hw + 0.8 || (q.bridge && o.bridge && main(q) && (q.layer > o.layer ? dives.has(o) || flies.has(q) : q.layer < o.layer && (flies.has(o) || dives.has(q)))) || (q.bridge !== o.bridge && deep + (e ? o.total - o.s[j] : o.s[j]) > 35) || Math.abs((s[2] * tx + s[3] * tz) / s[6]) < 0.8 || (d > 1 && (raw < -0.3 || raw > 1.3))) return;
          if (!b || d < b[3]) b = [q, s, u, d];
        });
        if (!b) { all = k === 0; if (k) break; continue; }
        const [q, s, u] = b;
        joined.add(pk(o, q));
        if (k) ties.push([o.p[j], q.p[s[5] - 1], q.p[s[5]], u, 0, q.room > o.room + 0.4 ? 0.9 : q.room < o.room - 0.4 ? 0.1 : 0.5, o, q]);
        for (const i of [0, q.keys.length - 1]) if (Math.hypot(q.x[i] - x, q.z[i] - z) < 30) for (const r of at.get(q.keys[i])) if (r.o !== o && r.o.p && rank(r.o) <= rank(q)) cand.add(r.o); // (on along it, never off down another slip road)
        if (k === n - 1 && deep < 5) for (const r of at.get(o.keys[e ? 0 : o.keys.length - 1])) if (r.o !== o && r.o.p && !cand.has(r.o) && rank(r.o) >= rank(q)) work.push([r.o, r.i ? 1 : 0, [q], deep + 1]);
      }
    }
  }
  for (const o of lines) for (let j = 0; j < o.p.length; j++) {
    const [x, z, tx, tz] = spot(o, j), got = new Set();
    beside(x, z, (q, s, u, d, raw) => {
      if (q === o || got.has(q) || q.rail !== o.rail && !(q.bridge || o.bridge)) return;
      const along = Math.abs((s[2] * tx + s[3] * tz) / s[6]), ro = o.bridge ? o.layer : 0, rq = q.bridge ? q.layer : 0, meet = nodes.get(pk(o, q));
      if (raw < -0.05 || raw > 1.05 || meet?.some(([a, b]) => Math.hypot(a - x, b - z) < 45)) return;
      if (joined.has(pk(o, q)) && along > 0.7) return;
      if (ro === rq || (along > 0.9 && d > (o.hw + q.hw) * 0.8)) { // side by side: the halves of one road
        if (q.rail === o.rail && ro === rq && along > 0.95 && d > 2.5 && d < o.hw + q.hw + 5) { got.add(q); ties.push([o.p[j], q.p[s[5] - 1], q.p[s[5]], u, 0, 0.25, o, q]); }
        return;
      }
      if (ro < rq || d > (o.hw + q.hw) * 0.95 || ((dives.has(q) || flies.has(o)) && d > Math.max(o.hw, q.hw) + 0.5)) return;
      got.add(q);
      // (one that goes over climbs to it from where it leaves its own level)
      let gap = STOREY + 0.3;
      if (flies.has(o)) gap = Math.min(gap, climb(o, 0, o.s[j]), climb(o, 1, o.s[j]));
      if (gap > 0) ties.push([o.p[j], q.p[s[5] - 1], q.p[s[5]], u, gap, 0.7, o, q]);
    });
  }
  const least = new Float32Array(N); // over a street on the ground
  for (const [o, s, m, y] of over) o.s.forEach((v, j) => { if (Math.abs(v - s) < m) least[o.p[j]] = Math.max(least[o.p[j]], CLEAR + SLAB + y); });
  // The bigger road first: a motorway takes its height, then the trunk roads, then the slip roads fit themselves between
  // what they join, then the streets. (All at once, a slip road coming down to the street dragged its motorway with it)
  const held = Uint8Array.from(pin), rim = new Set(), mine = new Uint8Array(N), aim = new Float64Array(N);
  for (let v = 0; v < N; v++) H[v] = pin[v] ? 0 : want[v];
  // a street's bridge with a junction close by its end can't climb to its full clearance in the room there is: it goes as
  // high as a steep street gets it, and a slip road that ends on it meets it there
  const cap = new Float64Array(N).fill(1e6);
  {
    const Y = lines.filter((o) => rank(o) === 3 && !o.rail);
    for (const o of Y) for (const v of o.p) if (pin[v]) cap[v] = 0;
    for (let it = 0, more = true; more && it < 60; it++) { more = false; for (const o of Y) for (const d of [1, -1]) for (let j = d > 0 ? 1 : o.p.length - 2; j >= 0 && j < o.p.length; j += d) { const c = cap[o.p[j - d]] + 0.11 * Math.abs(o.s[j] - o.s[j - d]); if (c < cap[o.p[j]] - 1e-6) { cap[o.p[j]] = c; more = true; } } }
    for (let v = 0; v < N; v++) if (cap[v] < 1e5) cap[v] = (cap[v] * cap[v]) / (cap[v] + 0.6); // (the slope begins gently, no kink at its foot)
  }
  // (past the tile's edge, a height the tile next door gives it as well: a bridge's by its layer, any other road's by how far it is from a bridge)
  for (const br of [false, true]) for (const o of lines) if (o.bridge === br) o.keys.forEach((kk, i) => { if (o.out[i]) { const v = o.p[o.at[i]]; H[v] = br ? (rank(o) === 3 ? Math.min(flat(o), Math.max(2, cap[v])) : flat(o)) : pin[v] ? 0 : Math.max(0, CLEAR + SLAB - 0.065 * (reach.get(kk) ?? 1e3)); held[v] = 1; rim.add(v); } });
  for (const o of lines) if (o.grade) o.p.forEach((v, j) => { H[v] = gradeAt(o.grade, o.s[j]); held[v] = 1; });
  for (let R = 0; R < 4; R++) {
    const X = lines.filter((o) => rank(o) === R), pts = []; let T = ties.filter((t) => Math.max(rank(t[6]), rank(t[7])) === R);
    if (!X.length) continue;
    mine.fill(0);
    for (const o of X) for (const v of o.p) if (!held[v] && !mine[v]) { mine[v] = 1; pts.push(v); }
    const K = []; for (const o of X) for (let j = 1; j < o.p.length; j++) K.push([o.p[j - 1], o.p[j], Math.max(0.3, o.s[j] - o.s[j - 1]), o.rail ? 0.045 : o.ramp || !main(o) ? 0.085 : 0.05]);
    // how high and how low each point can be, from the held ones along the roads: what the steepest climb allows
    const steep = R === 0 || R === 1 ? 0.045 : 0.075, up = new Float64Array(N), lo = new Float64Array(N), hu = new Float64Array(N), du = new Float64Array(N), hl = new Float64Array(N), dl = new Float64Array(N);
    const spread = (g) => {
      for (const o of X) for (const v of o.p) { if (held[v]) { up[v] = lo[v] = hu[v] = hl[v] = H[v]; du[v] = dl[v] = 0; } else { up[v] = 1e6; lo[v] = -1e6; } }
      for (let it = 0, more = true; more && it < 60; it++) { more = false; for (const [a, b, l] of K) for (const [p, q] of [[a, b], [b, a]]) {
        if (up[p] + g * l < up[q] - 1e-6) { up[q] = up[p] + g * l; hu[q] = hu[p]; du[q] = du[p] + l; more = true; }
        if (lo[p] - g * l > lo[q] + 1e-6) { lo[q] = lo[p] - g * l; hl[q] = hl[p]; dl[q] = dl[p] + l; more = true; }
      } K.reverse(); }
    };
    const ease = (A, g, sign) => { for (let it = 0, more = true; more && it < 60; it++) { more = false; for (const [a, b, l] of K) { if (sign * (A[a] - A[b]) - g * l > 1e-6) { A[b] = A[a] - sign * g * l; more = true; } if (sign * (A[b] - A[a]) - g * l > 1e-6) { A[a] = A[b] - sign * g * l; more = true; } } K.reverse(); } };
    spread(R === 2 ? 0.1 : steep);
    // what lies on a bigger road is at its height, unless there's no way down from there to where it must land
    const on = [];
    for (const [v, a, b, u, gap,, o, q] of T) if (!gap && mine[v] && !mine[a] && !mine[b] && rank(q) < rank(o)) { const y = H[a] + (H[b] - H[a]) * u; if (y < up[v] + 0.3 && y > lo[v] - 0.3) { H[v] = y; held[v] = 1; mine[v] = 0; on.push(v); } }
    // (two of those it can't pass between are let go of, from there outward, till it can)
    const byTie = new Set(on);
    for (let it = 0, more = byTie.size > 0; more && it < 30; it++) {
      spread(0.095); more = false;
      const go = new Set();
      for (const [a, b, l] of K) for (const [p, v] of [[a, b], [b, a]]) if (byTie.has(v) && (up[p] + 0.095 * l < H[v] - 0.1 || lo[p] - 0.095 * l > H[v] + 0.1)) go.add(v);
      for (const v of go) { byTie.delete(v); held[v] = 0; mine[v] = 1; more = true; }
    }
    T = T.filter(([v, a, b,, gap,, o, q]) => gap || held[v] || mine[a] || mine[b] || rank(q) >= rank(o));
    if (byTie.size) { for (let n = pts.length - 1; n >= 0; n--) if (!mine[pts[n]]) pts.splice(n, 1); }
    spread(steep);
    // what it must clear below, and stay under
    const need = new Float64Array(N).fill(-1e6), roof = new Float64Array(N).fill(1e6);
    for (const v of pts) if (least[v]) need[v] = least[v];
    for (const [v, a, b, u, gap] of T) if (gap) {
      if (mine[v] && !mine[a] && !mine[b]) need[v] = Math.max(need[v], H[a] + (H[b] - H[a]) * u + gap);
      else if (!mine[v] && (mine[a] || mine[b])) for (const q of [a, b]) roof[q] = Math.min(roof[q], Math.max(0, H[v] - gap));
    }
    // (a slip road under a street's bridge that can't get high enough for it keeps down)
    if (R === 2) for (const [v, a, b,, gap,, o] of ties) if (gap && rank(o) === 3 && cap[v] < 1e5) for (const q of [a, b]) if (mine[q]) roof[q] = Math.min(roof[q], Math.max(0, cap[v] - gap));
    ease(need, steep, 1); ease(roof, steep, -1);
    if (R === 2) for (const v of pts) if (roof[v] < up[v] && roof[v] >= lo[v] && roof[v] >= need[v]) up[v] = roof[v];
    for (const v of pts) {
      let y = want[v];
      if (up[v] > 1e5) y = Math.max(y, need[v]); // (held nowhere)
      else if (lo[v] > up[v]) y = (hu[v] * dl[v] + hl[v] * du[v]) / (dl[v] + du[v] || 1); // (too short for that climb: as even as can be)
      else { if (R === 2) y = (Math.max(0, lo[v]) + up[v]) / 2; y = Math.min(up[v], Math.max(lo[v], Math.max(need[v], Math.min(roof[v], y)))); }
      if (R > 1 && y > cap[v] && !(lo[v] > cap[v])) y = up[v] = cap[v];
      H[v] = Math.max(0, y); aim[v] = H[v];
    }
    const ROUNDS = 160;
    for (let it = 0; it < ROUNDS; it++) {
      const last = it > ROUNDS - 60;
      if (!last) for (const v of pts) H[v] += (aim[v] - H[v]) * 0.06;
      for (const o of X) { // (a road's slope changes gently: each point toward the line between its neighbours)
        const P = o.p, s = o.s;
        for (let j = 1; j < P.length - 1; j++) { if (held[P[j]]) continue; const a = s[j] - s[j - 1], b = s[j + 1] - s[j]; H[P[j]] += (H[P[j - 1]] + ((H[P[j + 1]] - H[P[j - 1]]) * a) / (a + b || 1) - H[P[j]]) * 0.35; }
      }
      for (const [v, a, b, u, gap, w] of T) {
        const e = H[a] + (H[b] - H[a]) * u + gap - H[v];
        if (gap ? e <= 0 : Math.abs(e) < 1e-3) continue;
        const wv = mine[v] ? w : 0, wq = mine[a] || mine[b] ? 1 - w : 0;
        if (!wv && !wq) continue;
        const k = (gap ? (last ? 0.25 : 0.5) : 0.8) / (wv + wq);
        H[v] += e * wv * k;
        if (mine[a]) H[a] -= e * wq * k * (1 - u); if (mine[b]) H[b] -= e * wq * k * u;
      }
      for (let n = 0; n < K.length; n++) {
        const [a, b, l, g] = K[it & 1 ? n : K.length - 1 - n], m = (last ? g + 0.015 : g) * l, d = H[b] - H[a], e = Math.abs(d) - m;
        if (e <= 0) continue;
        const wa = mine[a], wb = mine[b]; if (!wa && !wb) continue;
        const c = (Math.sign(d) * e) / (wa + wb); H[a] += c * wa; H[b] -= c * wb;
      }
      for (const v of pts) { if (up[v] >= lo[v]) H[v] = Math.max(lo[v], Math.min(up[v], H[v])); if (H[v] < 0) H[v] = 0; }
    }
    for (const v of pts) held[v] = 1;
  }
  // the streets' slopes, evened out at last: no kink where the climb begins or the deck does (a change of slope over 5 % is
  // rounded off, as far as what lies under the deck keeps its room)
  {
    const Y = lines.filter((o) => rank(o) === 3 && !o.rail && o.p.length > 2), least3 = new Float32Array(N);
    for (const [o, s, m, y] of over) if (o.p) o.s.forEach((v, j) => { if (Math.abs(v - s) < m) least3[o.p[j]] = Math.max(least3[o.p[j]], CLEAR + SLAB + y); });
    for (const [v, a, b, u, gap] of ties) if (gap) { least3[v] = Math.max(least3[v], H[a] + (H[b] - H[a]) * u + gap); }
    const floor = Float32Array.from(H, (h, v) => Math.min(h, least3[v]));
    for (let it = 0; it < 80; it++) for (const o of Y) for (let j = 1; j < o.p.length - 1; j++) {
      const v = o.p[j]; if (pin[v] || rim.has(v)) continue;
      let i = j - 1, k = j + 1; while (i > 0 && o.s[j] - o.s[i] < 4) i--; while (k < o.p.length - 1 && o.s[k] - o.s[j] < 4) k++;
      const a = Math.max(0.5, o.s[j] - o.s[i]), b = Math.max(0.5, o.s[k] - o.s[j]), d = (H[o.p[k]] - H[v]) / b - (H[v] - H[o.p[i]]) / a, e = Math.abs(d) - 0.045;
      if (e > 0) H[v] = Math.max(floor[v], H[v] + (Math.sign(d) * e * 0.5) / (1 / a + 1 / b));
    }
  }
  { // (a street already climbing to the next bridge where it crosses the rails, by a little river: down there, and up later)
    const cap = new Map(), RS = L.filter((r) => r.own && !r.bridge && r.grade && r.grade.y.some((y) => Math.abs(y) < 0.3));
    for (const o of lines) {
      if (o.rail || o.bridge || rank(o) !== 3 || !o.p.some((v) => H[v] > 0.3 && H[v] < 2.4)) continue;
      const x0 = Math.min(...o.x), x1 = Math.max(...o.x), z0 = Math.min(...o.z), z1 = Math.max(...o.z);
      for (const r of RS) for (let j = 1; j < r.x.length; j++) {
        const cx = r.x[j - 1], cz = r.z[j - 1], fx = r.x[j] - cx, fz = r.z[j] - cz;
        if (Math.max(cx, r.x[j]) < x0 || Math.min(cx, r.x[j]) > x1 || Math.max(cz, r.z[j]) < z0 || Math.min(cz, r.z[j]) > z1) continue;
        for (let i = 1; i < o.x.length; i++) {
          const ax = o.x[i - 1], az = o.z[i - 1], ex = o.x[i] - ax, ez = o.z[i] - az, den = ex * fz - ez * fx; if (Math.abs(den) < 1e-6) continue;
          const u = ((cx - ax) * fz - (cz - az) * fx) / den, w = ((cx - ax) * ez - (cz - az) * ex) / den; if (u < 0 || u > 1 || w < 0 || w > 1) continue;
          if (Math.abs(gradeAt(r.grade, r.d[j - 1] + (r.d[j] - r.d[j - 1]) * w)) > 0.3) continue;
          const s = o.d[i - 1] + (o.d[i] - o.d[i - 1]) * u;
          o.p.forEach((v, q) => { const c = 0.11 * Math.max(0, Math.abs(o.s[q] - s) - 3); if (H[v] < 2.4 && c < H[v]) cap.set(v, Math.min(cap.get(v) ?? 1e6, c)); });
        }
      }
    }
    for (let it = 0; it < 12 && cap.size; it++) { // (and what goes on from there)
      let more = false;
      for (const o of lines) if (!o.rail && rank(o) === 3) for (let j = 1; j < o.p.length; j++) for (const [a, b] of [[o.p[j - 1], o.p[j]], [o.p[j], o.p[j - 1]]]) { const c = cap.get(a); if (c == null) continue; const d = c + 0.11 * (o.s[j] - o.s[j - 1]); if (H[b] < 2.4 && d < H[b] && d < (cap.get(b) ?? 1e6) - 1e-3) { cap.set(b, d); more = true; } }
      if (!more) break;
    }
    for (const [v, c] of cap) H[v] = Math.min(H[v], c);
  }
  let bound = []; // (roads that lie on or over one another, raised: they rise as one)
  { // last, where a car could not pass: a storey apart, or level (roadRoom.js). What is level there no longer passes over
    const car = (o) => !o.rail && o.cls <= 4, R = lines.filter((o) => car(o) && o.g).map((o) => ({ o, p: o.p, s: o.s, x: o.p.map((_, j) => spot(o, j)[0]), z: o.p.map((_, j) => spot(o, j)[1]), hw: o.hw, main: main(o), ramp: main(o) && o.ramp, bridge: o.bridge, layer: o.layer })), F = [];
    for (const o of L) if (!o.p && car(o) && !o.bridge) for (let i = 1; i < o.x.length; i++) F.push([o.x[i - 1], o.z[i - 1], o.x[i], o.z[i], o.hw, o]);
    // (in a highway's cut its lanes lie where the cut's plan has them)
    const Y = Float64Array.from(H), set = new Set();
    if (plan) for (const { o } of R) if (!o.cls) { const f = plan(o, (d) => { let j = 1; while (j < o.p.length - 1 && o.s[j] < d) j++; const u = Math.max(0, Math.min(1, (d - o.s[j - 1]) / (o.s[j] - o.s[j - 1] || 1))); return H[o.p[j - 1]] + (H[o.p[j]] - H[o.p[j - 1]]) * u; }); o.p.forEach((v, j) => { const y = f(o.s[j]); if (Math.abs(y - H[v]) > 0.02) { Y[v] = y; set.add(v); } }); }
    const was = Float64Array.from(Y), got = makeRoom(R, F, Y, (v) => pin[v] || rim.has(v) || set.has(v));
    for (let v = 0; v < N; v++) if (Y[v] !== was[v]) H[v] = Y[v];
    bound = got.bound;
    const same = got.level.map(([a, s, b]) => [a.o, s, b?.o]);
    if (same.length) {
      const lev = (o, s, q) => same.some(([a, t, b]) => a === o && Math.abs(t - s) < 12 && (!q || b === q)), key = new Map(lines.map((o) => [o.fi + ':' + o.li, o]));
      for (const t of ties) if (t[4] && (lev(t[6], t[6].s[t[6].p.indexOf(t[0])], t[7]) || lev(t[7], t[7].s[t[7].p.indexOf(t[1])], t[6]))) t[4] = 0;
      for (let i = crossings.length - 1; i >= 0; i--) { const o = key.get(crossings[i][0]); if (o && lev(o, crossings[i][1])) crossings.splice(i, 1); }
    }
  }
  for (const [v, a, b, u, gap,, o] of ties) if (gap && o.bridge && !o.rail) { const h = H[a] + (H[b] - H[a]) * u; if (h > 0.5) crossings.push([o.fi + ':' + o.li, o.s[o.p.indexOf(v)], h]); }
  const pairs = []; // what passes over what, and what is level with what: [upper line, metres along it, lower line, metres along that, 1 over, 0 level]
  for (const [v, a, b, u, gap,, o, q] of ties) if (!o.rail && !q.rail && o !== q) { const i = q.s[q.p.indexOf(a)], j = q.s[q.p.indexOf(b)]; pairs.push([o.fi + ':' + o.li, o.s[o.p.indexOf(v)], q.fi + ':' + q.li, i + (j - i) * u, gap ? 1 : 0]); }
  // which roads stand together as one structure (the layer decides per structure whether it must rise)
  const up = [...Array(N).keys()], find = (v) => { while (up[v] !== v) v = up[v] = up[up[v]]; return v; };
  for (const o of B) for (let j = 1; j < o.p.length; j++) up[find(o.p[j])] = find(o.p[0]);
  for (const o of lines) if (!o.bridge) { const P = o.p.filter((v) => H[v] > 0.05); for (let j = 1; j < P.length; j++) up[find(P[j])] = find(P[0]); }
  for (const [a, b] of bound) { const v = a.p.find((i) => H[i] > 0.05), w = b.p.find((i) => H[i] > 0.05); if (v != null && w != null) up[find(v)] = find(w); }
  const prof = new Map(), nodeH = new Map();
  for (const [kk, v] of net) if (H[v] > 0.02) nodeH.set(kk, H[v]);
  for (const o of lines) {
    let top = 0, k = 0; o.p.forEach((v, j) => { if (Math.abs(H[v]) > top) { top = Math.abs(H[v]); k = j; } });
    if (!o.bridge && top < 0.05) continue;
    const S1 = o.s, Y = o.p.map((v) => H[v]), n = S1.length;
    prof.set(o.fi + ':' + o.li, { comp: find(o.p[k]), open: o.grade?.open, anch: [0, n - 1].map((j) => o.bridge && Y[j] < 1.5), f: (s) => {
      if (s <= S1[0]) return Y[0]; if (s >= S1[n - 1]) return Y[n - 1];
      let a = 0, b = n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (S1[m] <= s) a = m; else b = m; }
      return Y[a] + ((Y[b] - Y[a]) * (s - S1[a])) / Math.max(1e-6, S1[b] - S1[a]);
    } });
  }
  const dugs = new Set(B.filter((o) => o.dug).map((o) => o.fi + ':' + o.li)); // (bridges over a railway's cutting)
  // where a column under a deck may stand: not on a carriageway below
  const onStreet = (x, z) => { // on a street's own lanes there, bridge or not
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const S of [segs, decks]) for (const s of S.get((Math.floor(x / C) + a) + ',' + (Math.floor(z / C) + b)) || []) {
      if (s[5].rail) continue;
      const ex = s[2] - s[0], ez = s[3] - s[1], u = Math.max(0, Math.min(1, ((x - s[0]) * ex + (z - s[1]) * ez) / (ex * ex + ez * ez || 1)));
      if ((s[0] + ex * u - x) ** 2 + (s[1] + ez * u - z) ** 2 < (s[4] + 0.35) ** 2) return true;
    }
    return !!areaAt(areas, x, z) || foot.some((s) => { // (or on a footbridge's deck, or a bridge's as it is mapped)
      const ex = s[2] - s[0], ez = s[3] - s[1], u = Math.max(0, Math.min(1, ((x - s[0]) * ex + (z - s[1]) * ez) / (ex * ex + ez * ez || 1)));
      return (s[0] + ex * u - x) ** 2 + (s[1] + ez * u - z) ** 2 < 1.7;
    });
  };
  const onRoad = (x, z) => (segs.get(Math.floor(x / C) + ',' + Math.floor(z / C)) || []).some((s) => { // on the lanes of a street that is no bridge
    if (s[5].rail) return false;
    const ex = s[2] - s[0], ez = s[3] - s[1], u = Math.max(0, Math.min(1, ((x - s[0]) * ex + (z - s[1]) * ez) / (ex * ex + ez * ez || 1)));
    return (s[0] + ex * u - x) ** 2 + (s[1] + ez * u - z) ** 2 < (s[4] + 0.3) ** 2;
  });
  const byDeck = (x, z, own) => { // another deck stands over that point
    for (const [ax, az, bx, bz, hw, o] of decks.get(Math.floor(x / C) + ',' + Math.floor(z / C)) || []) {
      if (o.fi + ':' + o.li === own) continue;
      const ex = bx - ax, ez = bz - az, L2 = ex * ex + ez * ez || 1, u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / L2));
      if ((ax + ex * u - x) ** 2 + (az + ez * u - z) ** 2 < (hw + 1) ** 2) return true;
    }
    return false;
  };
  const clearOf = (x, z, own) => {
    if (byDeck(x, z, own)) return false;
    let ok = true;
    near(x - 10, z - 10, x + 10, z + 10, ([ax, az, bx, bz, hw]) => {
      const ex = bx - ax, ez = bz - az, L2 = ex * ex + ez * ez || 1, u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / L2));
      if ((ax + ex * u - x) ** 2 + (az + ez * u - z) ** 2 < (hw + 1.2) ** 2) ok = false; // just clear of it: a column stands in the median of the avenue below (Route 3 over Route 246)
    });
    return ok;
  };
  // where a raised road has a parapet, asked at its edge (x, z, height h; tx, tz: the way it runs): 1 yes; 2 yes, but a
  // thin one, with another road just past it, at its height or not far off; 0 none, as a road carries on there at that height: a slip road's mouth, or
  // one mapped partly on top of this one, whose wall would stand in its lanes. Two one-way halves side by side keep the
  // wall between them. The drawing (bridgeBody) and what vehicles hit (osmLayer.deckRails) both go by this
  // (in a highway's cut the plan's own heights instead)
  if (plan) for (const o of L) { const q = prof.get(o.fi + ':' + o.li); if (q && !o.cls && !o.rail) q.f = plan(o, q.f); }
  const ground = () => 0, level = new Map(), tips = new Map(L.map((o) => [o.fi + ':' + o.li, [o.keys[0], o.keys[o.keys.length - 1]]]));
  for (const o of L) {
    const f = prof.get(o.fi + ':' + o.li)?.f || (!o.rail && o.cls <= 6 ? ground : null); // (the streets too: no wall across them where a road comes down)
    if (f) for (let i = 1; i < o.x.length; i++) {
      const s = [o, i, f, i === 1, i === o.x.length - 1], m = o.hw + 4;
      for (let cx = Math.floor((Math.min(o.x[i - 1], o.x[i]) - m) / C); cx <= Math.floor((Math.max(o.x[i - 1], o.x[i]) + m) / C); cx++) for (let cz = Math.floor((Math.min(o.z[i - 1], o.z[i]) - m) / C); cz <= Math.floor((Math.max(o.z[i - 1], o.z[i]) + m) / C); cz++) { const kk = cx + ',' + cz, a = level.get(kk); if (a) a.push(s); else level.set(kk, [s]); }
    }
  }
  const wallAt = (own, x, z, h, tx, tz) => {
    let w = 1;
    const mine = tips.get(own);
    for (const [q, i, f, first, last] of level.get(Math.floor(x / C) + ',' + Math.floor(z / C)) || []) {
      if (q.fi + ':' + q.li === own) continue;
      const ax = q.x[i - 1], az = q.z[i - 1], ex = q.x[i] - ax, ez = q.z[i] - az, l2 = ex * ex + ez * ez;
      if (l2 < 1e-4) continue;
      const v = ((x - ax) * ex + (z - az) * ez) / l2, u = Math.max(0, Math.min(1, v));
      const next = (first && v < 0.001 && mine.includes(q.keys[0])) || (last && v > 0.999 && mine.includes(q.keys[q.keys.length - 1])); // (the next way in line, not a neighbour)
      const inn = q.hw - Math.hypot(ax + ex * u - x, az + ez * u - z); // how far inside its lanes the edge is
      const dh = Math.abs(f(q.d[i - 1] + (q.d[i] - q.d[i - 1]) * u) - h);
      if (next) { if (inn > 1 && dh < 1.8) return 0; continue; } // (but a wider one's lanes begin there)
      if (inn < -3.4 || dh > 6) continue;
      if (dh > 1.8) { w = 2; continue; } // (a little over or under it: the wall stands, but thin, or its solid back, which nobody sees, reached into that road's lanes)
      const l = Math.sqrt(l2), facing = q.one && ((ex * tx + ez * tz) / l) * q.one < -0.8;
      if (inn < -0.9 || (facing && inn < 1)) w = 2; else return 0;
    }
    return w;
  };
  // the other half of a street, beside this edge (x, z) at its height: how far off its lanes begin, or null
  const half = (own, x, z, h, tx, tz) => {
    let best = null;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [q, i, f] of level.get((Math.floor(x / C) + a) + ',' + (Math.floor(z / C) + b)) || []) {
      if (q.rail || !q.bridge || q.cls < 2 || q.cls > 5 || q.fi + ':' + q.li === own) continue;
      const ax = q.x[i - 1], az = q.z[i - 1], ex = q.x[i] - ax, ez = q.z[i] - az, l = Math.hypot(ex, ez); if (l < 0.5 || Math.abs((ex * tx + ez * tz) / l) < 0.94) continue;
      const u = ((x - ax) * ex + (z - az) * ez) / (l * l); if (u < -0.1 || u > 1.1) continue;
      const o = Math.abs((x - ax) * ez - (z - az) * ex) / l - q.hw;
      if (o < -1.5 || o > 7 || Math.abs(f(q.d[i - 1] + (q.d[i] - q.d[i - 1]) * Math.max(0, Math.min(1, u))) - h) > 0.8) continue;
      if (best == null || o < best) best = Math.max(0, o);
    }
    return best;
  };
  const ends = new Map(); // each bridge line's end nodes, so the layer can follow the terrain along a whole bridge
  for (const o of B) ends.set(o.fi + ':' + o.li, [o.p[0], o.p[o.p.length - 1]]);
  return { prof, nodeH, clearOf, byDeck, onStreet, onRoad, dug: (key) => dugs.has(key), wallAt, half, ends, crossings, pairs, hops: new Set([...dives, ...flies].map((o) => o.fi + ':' + o.li)), beside: trackSides(L), tracks: trackGaps(L) };
}

// An elevated expressway that passes under a deck or through a building (Tokyo's Route 3 under the Shibuya Cross
// Tower deck) is mapped as a short tunnel between two plain stretches, with a viaduct a little way along. Left out
// like a real tunnel, the stretches either side came down to the street and climbed steep banks back up to the
// viaduct. Such a tunnel (motorway or trunk, under 160 m, the road going on at both ends, a viaduct within 500 m)
// is drawn as part of the viaduct instead; the plain stretches between it and the viaduct are then a gap in the
// viaduct, which elevate() raises. → the feature indices to treat as bridges
function passTunnels(layer, k) {
  const out = new Set(), tun = [], ends = new Map(), decks = [];
  const pk = (q) => Math.round(q.x) + ',' + Math.round(q.y);
  for (let f = 0; f < layer.length; f++) {
    const feat = layer.feature(f), p = feat.properties;
    if (feat.type !== 2 || (p.class !== 'motorway' && p.class !== 'trunk')) continue;
    const geom = feat.loadGeometry();
    if (p.brunnel === 'tunnel') { tun.push([f, geom]); continue; }
    for (const line of geom) {
      for (const q of [line[0], line[line.length - 1]]) ends.set(pk(q), true);
      if (p.brunnel === 'bridge') for (const q of line) decks.push(q.x * k, q.y * k);
    }
  }
  if (!tun.length || !decks.length) return out;
  for (const [f, geom] of tun) {
    let ok = geom.length > 0;
    for (const line of geom) {
      let len = 0;
      for (let i = 1; i < line.length; i++) len += Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y) * k;
      const a = line[0], b = line[line.length - 1];
      if (len > 160 || !ends.has(pk(a)) || !ends.has(pk(b))) { ok = false; break; }
      let near = Infinity;
      for (let i = 0; i < decks.length; i += 2) near = Math.min(near, Math.hypot(decks[i] - a.x * k, decks[i + 1] - a.y * k));
      if (near > 500) { ok = false; break; }
    }
    if (ok) out.add(f);
  }
  return out;
}

// ROADS FIRST: what was put on a pavement that turned out to lie in another road's lanes (a slip road beside its street
// has a pavement only on paper) is taken out. Not the roadworks and their cones, which belong there, and not what stands
// under a deck. Nor does anything stand past the tile's own edge: the tile next door sets out its own pavements there, and
// a tree put 17 m over the line grew up through a highway this tile knows nothing of.
function offRoads(items, lines, S) {
  const C = 24, grid = new Map();
  for (const L of lines) {
    if (!DRIVEN.has(L.cls) || L.cls === 'service') continue;
    for (let i = 0; i * 2 + 3 < L.pts.length; i++) {
      if (L.rise && Math.min(L.rise[i], L.rise[i + 1]) > 1.5) continue;
      const ax = L.pts[i * 2], az = L.pts[i * 2 + 1], bx = L.pts[i * 2 + 2], bz = L.pts[i * 2 + 3], E = L.edge, r = (L.hw || 3) - 0.35, seg = [ax, az, bx - ax, bz - az, r, E ? Math.max(E[i * 2], E[i * 2 + 2]) : 0, E ? Math.min(E[i * 2 + 1], E[i * 2 + 3]) : 0], w = Math.max(r, seg[5], -seg[6]);
      for (let a = Math.floor((Math.min(ax, bx) - w) / C); a <= Math.floor((Math.max(ax, bx) + w) / C); a++) for (let b = Math.floor((Math.min(az, bz) - w) / C); b <= Math.floor((Math.max(az, bz) + w) / C); b++) {
        const k = a * 65536 + b, l = grid.get(k); if (l) l.push(seg); else grid.set(k, [seg]);
      }
    }
  }
  let w = 0;
  for (let i = 0; i + 5 < items.length; i += 6) {
    const x = items[i + 1], z = items[i + 2];
    if (x < -1 || z < -1 || x > S + 1 || z > S + 1) continue;
    if (items[i] !== 8 && items[i] !== 9 && (grid.get(Math.floor(x / C) * 65536 + Math.floor(z / C)) || []).some(([ax, az, ex, ez, r, hi, lo]) => {
      const u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)));
      if ((ax + ex * u - x) ** 2 + (az + ez * u - z) ** 2 < r * r) return true;
      const o = ((z - az) * ex - (x - ax) * ez) / (Math.hypot(ex, ez) || 1); return hi > lo && u > 0 && u < 1 && o < hi && o > lo; // (the painted wedge where two highways part is road as well: lamps stood in it)
    })) continue;
    if (w !== i) for (let e = 0; e < 6; e++) items[w + e] = items[i + e];
    w += 6;
  }
  items.length = w;
}

// ROADS FIRST: where a street on the ground runs into a building, the building is what gives way: it is opened up along
// the street as a tunnel (railways.js openHalls, which does the same for a station's platforms). Often it is one in truth:
// an arcade, a gatehouse, a block built over a lane. → the stretches inside, each [half-width, x, z, x, z, ...]
const DRIVEN = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service', 'busway']);
function roadCuts(lines, grid, outlines, S) {
  const out = [], STEP = 2; out.edge = [];
  const under = (x, z, lo = 4) => { for (const i of grid.near(x, z)) { const o = outlines[i]; if (o.lo < lo && x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1 && inPoly(x, z, o.P)) return true; } return false; };
  for (const L of lines) {
    if (!DRIVEN.has(L.cls) || ((L.bridge || L.rise) && out.meets)) continue;
    const pts = [];
    for (let i = 0; i + 3 < L.pts.length; i += 2) {
      const ax = L.pts[i], az = L.pts[i + 1], bx = L.pts[i + 2], bz = L.pts[i + 3], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / STEP));
      for (let k = i ? 1 : 0; k <= n; k++) pts.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
    }
    // (up on a deck: only that it meets a building at all. Where it is opened hangs on the ground's height, which the
    // layer knows: railways.js raisedRoads)
    if (L.bridge || L.rise) { out.meets = pts.some(([x, z]) => under(x, z, Infinity)); continue; }
    const hit = pts.map(([x, z]) => x > -30 && z > -30 && x < S + 30 && z < S + 30 && under(x, z));
    for (let a = 0; a < pts.length; a++) {
      if (!hit[a]) continue;
      let b = a, gap = 0; // (two buildings with a yard between them: one tunnel)
      for (let j = a; j < pts.length && gap < 4; j++) if (hit[j]) { b = j; gap = 0; } else gap++;
      if (b - a >= 1) { const run = pts.slice(Math.max(0, a - 2), b + 3);
        // (a way that begins or ends at the very wall: on through it, or its front stays shut)
        const on = (p, q) => { const l = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1; return [p[0] + ((p[0] - q[0]) / l) * 4, p[1] + ((p[1] - q[1]) / l) * 4]; };
        if (a < 2) run.unshift(on(run[0], run[1])); if (b + 2 >= pts.length) run.push(on(run[run.length - 1], run[run.length - 2]));
        out.push([L.hw || 3, ...run.flat()]); hit.fill(true, a, b + 1); }
      a = b;
    }
    // (a corner or a front that only stands in one of its lanes: cut back to the kerb: out.edge)
    const w = (L.hw || 3) - 0.6, side = pts.map(([x, z], i) => {
      if (hit[i] || x < -30 || z < -30 || x > S + 30 || z > S + 30) return false;
      const p = pts[Math.max(0, i - 1)], q = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = -(q[1] - p[1]) / l, nz = (q[0] - p[0]) / l;
      return [-1, -0.5, 0.5, 1].some((e) => under(x + nx * w * e, z + nz * w * e));
    });
    for (let a = 0; a < pts.length; a++) {
      if (!side[a]) continue;
      let b = a; while (side[b + 1]) b++;
      const run = pts.slice(Math.max(0, a - 1), b + 2); if (run.length > 1) out.edge.push([L.hw || 3, ...run.flat()]);
      a = b;
    }
  }
  return out;
}

// Road ribbons, split to ≤ 16 m so they drape over the terrain. Each vertex carries its class, half width, lane
// count and flags (one-way, the Americas, dense city) and its distance to the junctions at either end, so the
// shader can paint the right markings and zebra crossings. Sidewalks are separate ribbons beside city roads.
const LAP = 0.12;
// A highway's bends: the map draws a slip road with a few straight pieces, and its edge lines and barriers turned at each
// with a sharp corner. Every such point but those other roads meet at (held) becomes a short arc
export function roundBends(feats, k, held) {
  for (const F of feats) {
    if (F[1][1] !== 0 || F[1][2] > 1) continue;
    for (const line of F[2]) for (let i = line.length - 2; i > 0; i--) {
      const a = line[i - 1], q = line[i], b = line[i + 1], ux = q.x - a.x, uy = q.y - a.y, vx = b.x - q.x, vy = b.y - q.y, l = Math.hypot(ux, uy), m = Math.hypot(vx, vy);
      if (l * k < 3 || m * k < 3 || held(q)) continue;
      const turn = Math.abs(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy));
      if (turn < 0.09 || turn > 1.3) continue;
      const t = Math.min(12 / k, l * 0.45, m * 0.45), n = Math.max(2, Math.min(6, Math.ceil(turn / 0.07))), arc = [];
      for (let j = 0; j <= n; j++) { const u = j / n, w = 1 - u, p = q.clone ? q.clone() : { ...q }; p.x = q.x - (ux / l) * t * w * w + (vx / m) * t * u * u; p.y = q.y - (uy / l) * t * w * w + (vy / m) * t * u * u; arc.push(p); }
      line.splice(i, 1, ...arc);
    }
  }
}

function roads(layer, S, region, dense, bgrid, outlines, water, hung = [], squares = [], surveyed = [], round = [], trench = null, vtNames = null, shell = null, laneFacts = null) {
  const pos = new Buf(), uv = new Buf(), geo = new Buf(), kind = new Buf(), idx = new Buf(), rd = new Buf(), jn = new Buf();
  // per-vertex lift below the carriageway (m): pavements, paths and junction fills sit a few cm under the asphalt so
  // the road always wins where they overlap (no z-fighting on the draped ribbons)
  const drop = new Buf();
  // per-vertex rise (m) of raised roads: bridge decks and their body, the roads climbing onto them (see elevate)
  const rise = new Buf(), rc = new Buf(); // rc: the bridge structure each raised vertex belongs to (-1 none)
  const lineOf = new Map(); // elevate's line key → index in lines
  const deck = []; // [vertex, line, point]: vertices that follow a deck the layer lifts further (spanning a valley)
  // the feet of the slopes from a pavement's back or a path's edges down to the ground: [foot, the top it slopes from,
  // the foot before it along the same edge (or itself)]. The layer sets them on the ground (setAprons)
  const apron = new Buf();
  const piers = []; // [x, z, half size, line, point]: columns under elevated decks (solid for cars)
  // per-vertex: how far in from the ribbon's u = 0 and u = 1 edges a carriageway lies under another road (m): the
  // shader paints no lines there, so the road on top shows its own markings through and nothing lies across them;
  // -1: a slip road merges in on that side (the edge line is dashed)
  const mg = new Buf();
  const nodes = new Map(); // junction key → { x, z, hw, sw, cls, lanes, flags }: a disc fills the wedge gaps there
  const walk = new Buf();
  // THE KERB KIT: Shibuya's kerb stones, gutter strips, drain grates and (in Japan) white guard-pipe rails, along
  // every kerbed city street. s: per stretch of kerb [road edge vertex at either end, pavement's kerb-side vertex at
  // either end, its outer vertex at either end, flags (1 gutter, 2 rail, 4 the rail starts here, 8 the road's other edge
  // is the vertex before, not after), pavement width cm];
  // g: the grates [stretch, how far along it]
  const kit = { s: new Buf(), g: new Buf() };
  const lines = [];
  // props: [type, x, z, rotY, scale, seed]: 0 tree, 1 conifer, 2 street lamp, 3 utility pole, 4 shrub; from 5 on the
  // scale slot carries the surface lift instead (see ITEM in streetProps.js for the full list)
  const items = [];
  const wires = []; // [x0, z0, x1, z1] pole to pole
  const spans = []; // [x0, y0, z0, x1, y1, z1] single cables (y above the ground): drops to buildings, across the street
  const k = S / EXT;
  const inside = (x, z) => { for (const i of bgrid.near(x, z)) { const o = outlines[i]; if (x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1 && inPoly(x, z, o.P)) return true; } return false; };
  // junction degrees from the raw vertices of every drivable line
  const deg = new Map(), key = (x, z) => `${Math.round(x)},${Math.round(z)}`;
  const feats = [];
  // (in a highway's cut a lane stands over the cut's floor, not over the street: no parapets on lanes that lie on it)
  // (o: its points x, z and how far along each lies, f: its rise so far along) → its rise there
  const sunk = (o, f) => (d) => {
    let i = 1;
    while (i < o.d.length - 1 && o.d[i] < d) i++;
    const u = Math.max(0, Math.min(1, (d - o.d[i - 1]) / (o.d[i] - o.d[i - 1] || 1))), [s, c] = trench.at(o.x[i - 1] + (o.x[i] - o.x[i - 1]) * u, o.z[i - 1] + (o.z[i] - o.z[i - 1]) * u);
    const q = inCut(trench.C, s, c, 3) && planned(trench.C, s, c, o.ramp);
    if (!q || q[2]?.low && f(d) > 5 || !q[2] && o.ramp && (q[1] < 0.999 && f(d) > 5.5 || !inCut(trench.C, s, c) && f(d) > 0.3)) return f(d); // (or it passes high over that ramp, or over the cut's own way in)
    const y = q[0] - table(trench.C.floor, s);
    if (!q[2] && q[1] < 0.999) return f(d) + (Math.max(0, y) - f(d)) * q[1];
    return y < 0.4 || (y > 5 && onCross(trench.C, s, c) && onCross(trench.C, s - 1.5, c) && onCross(trench.C, s + 1.5, c)) ? 0 : y; // (on an avenue over it: down on that street)
  };
  // pedestrian areas (station squares, shopping plazas; a landmark's own): [P (metres, flat), x0, z0, x1, z1]
  const plazas = squares.map((q) => [q.P, q.x0, q.z0, q.x1, q.z1]);
  const areas = bridgeAreas(layer, k, S);
  const through = passTunnels(layer, k), bores = [], tunnels = []; // (those left out)
  for (let f = 0; f < layer.length; f++) {
    const feat = layer.feature(f);
    let p = feat.properties;
    const spec = ROAD[p.class];
    if (through.has(f)) p = { ...p, brunnel: 'bridge', layer: 1 };
    // (a street mapped as a tunnel that isn't under the ground: the passage under a building. Drawn like the rest of it)
    if (spec && spec[1] === 0 && p.brunnel === 'tunnel' && !(p.layer < 0) && feat.type === 2 && feat.loadGeometry().every((line) => { let len = 0; for (let i = 1; i < line.length; i++) len += Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y) * k; const m = line[line.length >> 1], q = line[(line.length >> 1) - 1] || m; return len < 150 && inside(((m.x + q.x) / 2) * k, ((m.y + q.y) / 2) * k); })) p = { ...p, brunnel: undefined };
    // (a highway in its cut (data/cuts.js): neither a tunnel nor a bridge there, a road on the cut's floor; and the avenues
    // over it lie at the street's own height)
    if (trench && spec && spec[1] === 0 && p.brunnel && feat.type === 2) {
      const way = p.class === 'motorway', geom = feat.loadGeometry(), low = geom.map((line) => {
        const all = line.map((q) => trench.at(q.x * k, q.y * k));
        return way ? all.every(([s, c]) => inCut(trench.C, s, c, 4)) && (p.brunnel === 'tunnel' || !p.ramp || all.every(([s]) => linked(trench.C, s))) : p.brunnel === 'bridge' && (p.layer || 0) < 2 && all.every(([s, c]) => onCross(trench.C, s, c));
      });
      const add = (q, G) => { if (!G.length) return; feats.push([q, spec, G]); for (const line of G) line.forEach((v, i) => { const kk = key(v.x, v.y); deg.set(kk, (deg.get(kk) || 0) + (i === 0 || i === line.length - 1 ? 1 : 2)); }); };
      if (low.some((v) => v)) { add({ ...p, brunnel: '', layer: 0 }, geom.filter((_, i) => low[i])); if (p.brunnel !== 'tunnel') add(p, geom.filter((_, i) => !low[i])); continue; }
    }
    if (spec?.[1] === 0 && spec[2] < 5 && p.brunnel === 'tunnel' && feat.type === 2) tunnels.push([p, spec, feat.loadGeometry()]);
    if (p.brunnel === 'tunnel' && spec && isRail(p) && !p.indoor && feat.type === 2) for (const l of feat.loadGeometry()) if (l.length > 1) bores.push(tunnelOf(l, k));
    if (!spec || p.brunnel === 'tunnel' || p.indoor) continue;
    if (trench && p.class === 'service' && feat.type === 2) { const G = feat.loadGeometry(), left = G.filter((l) => !l.every((q) => dropped(trench.C, ...trench.at(q.x * k, q.y * k)))); if (left.length < G.length) { if (left.length) { feats.push([p, spec, left]); for (const line of left) line.forEach((v, i) => { const kk = key(v.x, v.y); deg.set(kk, (deg.get(kk) || 0) + (i === 0 || i === line.length - 1 ? 1 : 2)); }); } continue; } }
    // walkways on another level (station decks, footbridges, concourses not tagged as tunnels) aren't at street level
    if (spec[1] === 2 && ((p.level || 0) !== 0 || (p.layer || 0) !== 0)) continue;
    if (feat.type === 3) {
      if (p.class === 'path' && p.subclass === 'pedestrian') for (const r of feat.loadGeometry()) {
        if (r.length < 4) continue;
        const P = []; let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
        for (const q of r) { const x = q.x * k, z = q.y * k; P.push(x, z); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
        if (x1 < 0 || z1 < 0 || x0 > S || z0 > S) continue;
        plazas.push([P, x0, z0, x1, z1]);
      }
      continue;
    }
    if (feat.type !== 2) continue;
    let geom = feat.loadGeometry();
    if (spec[1] === 2 && p.brunnel === 'bridge') { // (a footway that is the pavement of a mapped bridge: drawn with that)
      geom = geom.filter((l) => { const a = l[0], b = l[l.length - 1], x = ((a.x + b.x) / 2) * k, z = ((a.y + b.y) / 2) * k; return ![[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].some(([u, v]) => areaAt(areas, x + u, z + v)); });
      if (!geom.length) continue;
    }
    // (a main road whose lanes are known: data/lanes.js)
    const facts = laneFacts && spec[1] === 0 && spec[2] <= 1 ? geom.map((l) => laneFacts.find(p.class, p.ramp, l, EXT, k)) : null;
    if (facts?.some((v) => v)) geom.forEach((l, i) => feats.push([facts[i] ? { ...p, known: facts[i].lanes, lands: facts[i].lands, ramp: facts[i].main && !facts[i].slip ? 0 : p.ramp, beside: facts[i].lane } : p, spec, [laneFacts.move(facts[i], l, EXT, k)]]));
    else feats.push([p, spec, geom]);
    if (spec[1] !== 0) continue;
    for (const line of geom) line.forEach((q, i) => { const kk = key(q.x, q.y); deg.set(kk, (deg.get(kk) || 0) + (i === 0 || i === line.length - 1 ? 1 : 2)); });
  }
  // (a slip road whose lane begins well before it leaves: data/lanes.js)
  for (const [p, spec, geom] of feats) if (p.beside) {
    const a = geom[0][0], M = feats.find(([q, t, g]) => t[1] === 0 && q.class === p.class && q.known && !q.ramp && g[0].length > 1 && key(g[0][g[0].length - 1].x, g[0][g[0].length - 1].y) === key(a.x, a.y));
    if (!M) continue;
    const l = alongside(geom[0], M[2][0], p.beside * 3.3, k);
    if (l === geom[0]) continue;
    deg.set(key(a.x, a.y), (deg.get(key(a.x, a.y)) || 1) - 1); deg.set(key(l[0].x, l[0].y), (deg.get(key(l[0].x, l[0].y)) || 0) + 1);
    geom[0] = l;
  }
  const runs = shell ? endAtShell(feats, tunnels, k, shell[0], shell[1], (F) => F[1][0] * rampK(F[0]), (q) => deg.set(key(q.x, q.y), 1)) : []; // (Ohashi Junction's ramps, up to the building they go into)
  // the road tunnels: what goes down into one is taken off the streets here (tunnelPlan.js; roadTunnels.js builds them)
  const bareAt = (x, z) => surveyed.some((q) => x > q[0] && x < q[2] && z > q[1] && z < q[3]) || !!(trench && inCut(trench.C, ...trench.at(x, z), 4));
  const downs = planTunnels({ feats, tunnels, k, S, width: (p, spec) => spec[0] * rampK(p), built: inside, bare: bareAt });
  const cutAt = new Set(); // (where a street goes on down a cut)
  for (const w of downs.ways) for (const e of [0, 1]) if (w.ends[e].R) { const i = e ? w.run.length - 1 : 0, kk = key(w.pts[i * 2] / k, w.pts[i * 2 + 1] / k); if (!(deg.get(kk) > 2)) deg.set(kk, 2); cutAt.add(kk); } // (the road goes on there, down the cut: no dead end's pavement round it)
  for (const F of feats.slice()) if (F[2].some((l) => l.slim)) { for (const l of F[2]) if (l.slim) feats.push([{ ...F[0], slim: l.slim }, F[1], [l]]); F[2] = F[2].filter((l) => !l.slim); }
  // a scrap of a road under 4 m that doesn't join two others isn't drawn: a driveway through an arcade, cut to a metre
  // or two in the map, lay in Florence's paving as a loose square of asphalt
  for (const [p, spec, geom] of feats) if (spec[1] === 0 && p.brunnel !== 'bridge') for (let i = geom.length - 1; i >= 0; i--) {
    const l = geom[i], a = l[0], b = l[l.length - 1];
    let len = 0;
    for (let j = 1; j < l.length; j++) len += Math.hypot(l[j].x - l[j - 1].x, l[j].y - l[j - 1].y) * k;
    if (len > 4 || (deg.get(key(a.x, a.y)) > 1 && deg.get(key(b.x, b.y)) > 1)) continue;
    if ([a, b].every((q) => q.x * k > 1 && q.y * k > 1 && q.x * k < S - 1 && q.y * k < S - 1)) geom.splice(i, 1); // (at the tile's edge it goes on)
  }
  joinEnds(feats, k, S, deg, key, inside, surveyed);
  roundBends(feats, k, (q) => deg.get(key(q.x, q.y)) > 2);
  // a city footpath is cut where it runs over a road, its sidewalk or a plaza (the mapped sidewalks and crossings
  // are drawn by the street's own pavements and zebras; drawn again they lie across them as strips of other paving)
  const cover = new Map(), CC = 24; // the ground each city carriageway covers, with its sidewalks: segments by cell
  // (a high bridge's approach comes down over some hundred metres, further than the map calls it a bridge: its short
  // pieces between two decks stand on columns too, not on a bank as high as a house: osmLayer.js landmarkDeck)
  for (const q of hung) if (q[6]) for (const F of feats) {
    if (F[0].class !== q[6] || F[0].brunnel === 'bridge') continue;
    const on = F[2].every((l) => l.every((v) => {
      const dx = v.x * k - q[0], dz = v.y * k - q[1], past = Math.abs(dx * q[2] - dz * q[3]) - q[4];
      return past > -20 && past < 300 && Math.abs(dx * q[3] + dz * q[2]) < 30;
    }));
    if (on) F[0] = { ...F[0], brunnel: 'bridge', layer: 1 };
  }
  ownWidth(feats, k);
  if (dense) fitBetween(feats, k, (x, z) => { for (const i of bgrid.near(x, z)) { const o = outlines[i]; if (o.lo < 4 && x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1 && inPoly(x, z, o.P)) return true; } return false; }, (q) => deg.get(key(q.x, q.y)) > 2, S);
  // (four carriageways side by side between two walls: as wide as their real lanes)
  if (trench) for (let f = feats.length - 1; f >= 0; f--) if (feats[f][0].class === 'motorway' && feats[f][2].length > 1) feats.splice(f, 1, ...feats[f][2].map((line) => [feats[f][0], feats[f][1], [line]]));
  if (trench) for (const F of feats) if (F[0].class === 'motorway' && F[1][0] > trench.C.half && F[2].flat().some((q) => { const [s, c] = trench.at(q.x * k, q.y * k); return (!F[0].ramp || linked(trench.C, s)) && inCut(trench.C, s, c, 2) && planned(trench.C, s, c, !!F[0].ramp); })) F[1] = [trench.C.half, ...F[1].slice(1)];
  const inStreet = (p) => p.subclass === 'tram' || p.subclass === 'light_rail'; // (railways that may run in the street)
  if (dense || feats.some(([p]) => inStreet(p))) for (const [p, spec, geom] of feats) {
    if (spec[1] !== 0) continue;
    const cl = spec[2], hw0 = spec[0] * rampK(p), deck = p.brunnel === 'bridge';
    const paved = dense && !deck && cl >= 2 && cl <= 5, r0 = hw0 + (paved ? (cl <= 3 ? 3.2 : 2.4) + (spec[4] || 0) : 0) + (deck ? 0.2 : 0.6);
    // (a mapped sidewalk runs beside its street, and where the real street is wider than ours it lay outside our
    // pavement: a second pavement along the first with a trench between them. Along the street it is covered further out)
    const r = r0 + (paved && !p.ramp ? 3.5 : 0);
    for (const line of geom) for (let i = 1; i < line.length; i++) {
      const ax = line[i - 1].x * k, az = line[i - 1].y * k, bx = line[i].x * k, bz = line[i].y * k;
      const seg = [ax, az, bx, bz, r0, r, deck, p];
      for (let cx = Math.floor((Math.min(ax, bx) - r) / CC); cx <= Math.floor((Math.max(ax, bx) + r) / CC); cx++)
        for (let cz = Math.floor((Math.min(az, bz) - r) / CC); cz <= Math.floor((Math.max(az, bz) + r) / CC); cz++) {
          const kk = cx + ',' + cz; let a = cover.get(kk); if (!a) cover.set(kk, (a = [])); a.push(seg);
        }
    }
  }
  const covered = (x, z, px, pz) => { // (px, pz: which way the path runs there, a unit vector)
    for (const [ax, az, bx, bz, r0, r1, deck] of cover.get(Math.floor(x / CC) + ',' + Math.floor(z / CC)) || []) {
      if (deck) continue;
      const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
      const r = Math.abs(px * dx + pz * dz) > 0.94 * Math.sqrt(L2) ? r1 : r0;
      if ((ax + dx * u - x) ** 2 + (az + dz * u - z) ** 2 < r * r) return true;
    }
    for (const [P, x0, z0, x1, z1] of plazas) if (x > x0 && x < x1 && z > z0 && z < z1 && inPoly(x, z, P)) return true;
    return false;
  };
  // TRAMS IN THE STREET. Where a tramway runs along a road, its pavement or a square, its rails lie flush in the paving
  // (railways.js) and no bed of its own is drawn: on ballast and sleepers it stood up out of the roadway like a
  // railway. One flag per point of the line; a gap in the street of less than 30 m (a junction, a square's edge) is
  // paved over too, so the track doesn't change back and forth
  // the deck of a road's bridge a tram rides over on: one it runs along, on its level (not a motorway's, nor one it only
  // passes over or under: a light railway's own viaduct lost its deck there, and its rails hung in the air)
  const shares = (x, z, tx, tz, own) => (cover.get(Math.floor(x / CC) + ',' + Math.floor(z / CC)) || []).some(([ax, az, bx, bz, r, , deck, p]) => {
    if (!deck || /^(motorway|trunk)/.test(p.class) || (p.layer || 1) !== (own.layer || 1)) return false;
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
    return (ax + dx * u - x) ** 2 + (az + dz * u - z) ** 2 < r * r && Math.abs(dx * tx + dz * tz) > 0.94 * Math.sqrt(L2);
  });
  // the other track of a pair lies in the same paving: beside the road's middle one was flush and its neighbour, a metre
  // outside the carriageway, stood on sleepers
  let tracks = null;
  const besidePaved = (x, z, tx, tz) => {
    if (!tracks) {
      tracks = new Map();
      for (const [q, spec, geom] of feats) if (spec[1] === 1 && q.brunnel !== 'bridge' && inStreet(q)) for (const l of geom) for (let i = 1; i < l.length; i++) {
        const g = [l[i - 1].x * k, l[i - 1].y * k, l[i].x * k, l[i].y * k];
        for (let a = Math.floor((Math.min(g[0], g[2]) - 6) / CC); a <= Math.floor((Math.max(g[0], g[2]) + 6) / CC); a++) for (let b = Math.floor((Math.min(g[1], g[3]) - 6) / CC); b <= Math.floor((Math.max(g[1], g[3]) + 6) / CC); b++) {
          const kk = a + ',' + b, c = tracks.get(kk); if (c) c.push(g); else tracks.set(kk, [g]);
        }
      }
    }
    return (tracks.get(Math.floor(x / CC) + ',' + Math.floor(z / CC)) || []).some(([ax, az, bx, bz]) => {
      const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
      const qx = ax + dx * u, qz = az + dz * u, d2 = (qx - x) ** 2 + (qz - z) ** 2;
      return d2 > 1 && d2 < 30 && Math.abs(dx * tx + dz * tz) > 0.96 * Math.sqrt(L2) && covered(qx, qz);
    });
  };
  const pavedRun = (pts, run, bridge, p) => {
    const n = run.length;
    if (bridge) { // (a tram on its own bridge keeps its deck and its bed)
      for (let i = 1; i < n; i++) {
        const ax = pts[i * 2 - 2], az = pts[i * 2 - 1], dx = pts[i * 2] - ax, dz = pts[i * 2 + 1] - az, l = Math.hypot(dx, dz) || 1, m = Math.max(1, Math.ceil(l / 12));
        for (let q = 0; q < m; q++) if (!shares(ax + (dx * (q + 0.5)) / m, az + (dz * (q + 0.5)) / m, dx / l, dz / l, p)) return null;
      }
      return new Uint8Array(n).fill(1);
    }
    const on = Uint8Array.from(run, (_, i) => {
      const x = pts[i * 2], z = pts[i * 2 + 1], a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
      const tx = pts[b * 2] - pts[a * 2], tz = pts[b * 2 + 1] - pts[a * 2 + 1], l = Math.hypot(tx, tz) || 1;
      return covered(x, z) || besidePaved(x, z, tx / l, tz / l) ? 1 : 0;
    });
    for (let i = 0; i < n;) {
      if (on[i]) { i++; continue; }
      let j = i;
      while (j + 1 < n && !on[j + 1]) j++;
      if (run[Math.min(n - 1, j + 1)] - run[Math.max(0, i - 1)] < 30) on.fill(1, i, j + 1);
      i = j + 1;
    }
    return on.some((v) => v) ? on : null;
  };
  // where two ways of one bridge, highway or railway meet end to end: the way the other one leaves that point, so both ribbons
  // end on the same mitre. (Each was cut square to itself: on a curve a wedge of daylight stood open in the deck and its
  // parapet, and the rails jogged)
  const tail = new Map(); let roomBy = null; // (how much pavement fits beside a street, by a railway's cutting: cutEdge.js)
  feats.forEach(([p, spec, geom], fi) => {
    if (spec[1] === 2) return;
    geom.forEach((line, li) => {
      const n = line.length;
      if (n < 2) return;
      line.forEach((q, i) => {
        const kk = spec[1] + ':' + key(q.x, q.y); let a = tail.get(kk); if (!a) tail.set(kk, (a = []));
        const o = line[i ? n - 2 : 1], l = Math.hypot(o.x - q.x, o.y - q.y) || 1;
        a.push({ fi, li, end: i === 0 || i === n - 1, deck: p.brunnel === 'bridge' || spec[1] === 1 || spec[2] < 2, dx: (o.x - q.x) / l, dz: (o.y - q.y) / l });
      });
    });
  });
  const onward = (kd, q, fi, li) => { // the direction the next way leaves q in, or null (none, a junction, or a hairpin)
    const a = tail.get(kd + ':' + key(q.x, q.y));
    if (a?.length !== 2 || !a[0].end || !a[1].end || !(a[0].deck || a[1].deck)) return null;
    const o = a[0].fi === fi && a[0].li === li ? a[1] : a[0];
    return o.fi === fi && o.li === li ? null : [o.dx, o.dz];
  };
  // the tracks on the ground, by cell: nothing may stand on them
  const track = new Map();
  for (const [p, spec, geom] of feats) if (spec[1] === 1 && p.brunnel !== 'bridge') for (const line of geom) for (let i = 1; i < line.length; i++) {
    const s = [line[i - 1].x * k, line[i - 1].y * k, line[i].x * k, line[i].y * k];
    for (let cx = Math.floor((Math.min(s[0], s[2]) - 2) / CC); cx <= Math.floor((Math.max(s[0], s[2]) + 2) / CC); cx++)
      for (let cz = Math.floor((Math.min(s[1], s[3]) - 2) / CC); cz <= Math.floor((Math.max(s[1], s[3]) + 2) / CC); cz++) { const kk = cx + ',' + cz, a = track.get(kk); if (a) a.push(s); else track.set(kk, [s]); }
  }
  const onTrack = (x, z, r = 1.9) => {
    for (const [ax, az, bx, bz] of track.get(Math.floor(x / CC) + ',' + Math.floor(z / CC)) || []) {
      const dx = bx - ax, dz = bz - az, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      if ((ax + dx * u - x) ** 2 + (az + dz * u - z) ** 2 < r * r) return true;
    }
    return false;
  };
  // a footpath cut into the runs that are on open ground (in tile units, like the source geometry)
  const freeRuns = (geom) => {
    const out = [];
    for (const line of geom) {
      let run = [];
      // (a scrap under 4 m left between two streets or by a corner isn't a path)
      const flush = () => {
        let len = 0;
        for (let i = 1; i < run.length; i++) len += Math.hypot(run[i].x - run[i - 1].x, run[i].y - run[i - 1].y) * k;
        if (run.length >= 2 && (len > 4 || run.length === line.length)) out.push(run);
        run = [];
      };
      const dir = (i) => { const a = line[Math.max(0, i - 1)], b = line[Math.max(1, i)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1; return [(b.x - a.x) / l, (b.y - a.y) / l]; };
      // (cut where it really meets the pavement or the square, and a hand's breadth in under it: cut at the last of these
      // 3 m steps, it stopped short, with a strip of bare ground before the pavement it leads to)
      let last = null;
      const edge = (a, b, px, pz) => { // (a in the open, b covered)
        for (let q = 0; q < 5; q++) { const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2; if (covered(x * k, y * k, px, pz)) b = { x, y }; else a = { x, y }; }
        const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        return { x: b.x + (b.x - a.x) / l * 0.2 / k, y: b.y + (b.y - a.y) / l * 0.2 / k };
      };
      const add = (x, y, px, pz, q = { x, y }) => {
        const c = covered(x * k, y * k, px, pz);
        if (last && c !== last.c) run.push(c ? edge(last.q, q, px, pz) : edge(q, last.q, px, pz));
        if (c) flush(); else run.push(q);
        last = { q, c };
      };
      for (let i = 0; i < line.length; i++) {
        const q = line[i], [px, pz] = dir(i);
        if (i) {
          const a = line[i - 1], n = Math.ceil(Math.hypot(q.x - a.x, q.y - a.y) * k / 3);
          for (let j = 1; j < n; j++) add(a.x + ((q.x - a.x) * j) / n, a.y + ((q.y - a.y) * j) / n, px, pz);
        }
        add(q.x, q.y, px, pz, q);
      }
      flush();
    }
    return out;
  };
  // flat triangles on the ground: v = [x, z, ...], t = triangle indices into it. Split until no edge is over 12 m,
  // so the fill drapes over the terrain like the ribbons do (an 80 m plaza triangle would cut into a slope)
  const flat = (v0, t0, kindV, into, lower, rdv, u) => {
    const v = v0.slice(), t = [];
    const split = (a, b, c, d) => {
      const L = (i, j) => Math.hypot(v[i * 2] - v[j * 2], v[i * 2 + 1] - v[j * 2 + 1]);
      const ab = L(a, b), bc = L(b, c), ca = L(c, a), m = Math.max(ab, bc, ca);
      if (m <= 12 || d > 9) { // facing up (y = z × x): earcut and the hull wind either way
        const up = (v[b * 2 + 1] - v[a * 2 + 1]) * (v[c * 2] - v[a * 2]) - (v[b * 2] - v[a * 2]) * (v[c * 2 + 1] - v[a * 2 + 1]) > 0;
        if (up) t.push(a, b, c); else t.push(a, c, b);
        return;
      }
      const mid = (i, j) => { v.push((v[i * 2] + v[j * 2]) / 2, (v[i * 2 + 1] + v[j * 2 + 1]) / 2); return v.length / 2 - 1; };
      if (m === ab) { const e = mid(a, b); split(a, e, c, d + 1); split(e, b, c, d + 1); }
      else if (m === bc) { const e = mid(b, c); split(a, b, e, d + 1); split(a, e, c, d + 1); }
      else { const e = mid(c, a); split(a, b, e, d + 1); split(e, b, c, d + 1); }
    };
    for (let i = 0; i < t0.length; i += 3) split(t0[i], t0[i + 1], t0[i + 2], 0);
    const s0 = pos.length / 3;
    for (let i = 0; i < v.length; i += 2) {
      pos.push(v[i], 0, v[i + 1]); uv.push(u, 0); geo.push(v[i] / S, v[i + 1] / S); kind.push(kindV);
      rd.push(...rdv); jn.push(0, 0); drop.push(lower); rise.push(0); rc.push(-1); mg.push(0, 0);
    }
    for (const i of t) into.push(s0 + i);
  };
  // ---- where carriageways meet at grade (bridges are left out): which one is drawn on top, where one lies over
  // another (its paint stops there and its sidewalk drops to the road), and how far each junction reaches along
  // each road (a street crossing at a shallow angle is under the other one for 20 m, not the 5 m of a square corner)
  const cw = [], cwId = new Map(), segs = new Map(), CI = 16, cellOf = (x, z) => (Math.floor(x / CI) + 4096) * 8192 + Math.floor(z / CI) + 4096;
  let nseg = 0;
  feats.forEach(([p, spec, geom], fi) => {
    if (spec[1] !== 0 || p.brunnel === 'bridge') return;
    geom.forEach((line, li) => {
      if (line.length < 2) return;
      const P = [], K = [];
      for (const q of line) { P.push(q.x * k, q.y * k); K.push(key(q.x, q.y)); }
      // its rank: the road class, half a step lower for a slip road or a short one-way link knitting a junction
      // together (so the road it joins stays on top and keeps its markings)
      let len = 0;
      for (let i = 2; i < P.length; i += 2) len += Math.hypot(P[i] - P[i - 2], P[i + 1] - P[i - 1]);
      const link = p.ramp || (p.oneway && len < 45 && ((deg.get(K[0]) || 0) >= 3 || (deg.get(K[K.length - 1]) || 0) >= 3));
      const C = { id: cw.length, cls: spec[2] + (link ? 0.5 : 0), hw: spec[0] * rampK(p), P, K, cont: new Set(), level: 0 };
      cwId.set(fi * 4096 + li, C.id);
      cw.push(C);
      // each segment as a capsule (round where the line bends at an inner vertex, square at the line's own ends)
      for (let i = 1; i < line.length; i++) {
        const s = { k: nseg++, id: C.id, ax: P[i * 2 - 2], az: P[i * 2 - 1], bx: P[i * 2], bz: P[i * 2 + 1], capA: i > 1, capB: i < line.length - 1 };
        const r = C.hw + 0.6;
        for (let cx = Math.floor((Math.min(s.ax, s.bx) - r) / CI); cx <= Math.floor((Math.max(s.ax, s.bx) + r) / CI); cx++)
          for (let cz = Math.floor((Math.min(s.az, s.bz) - r) / CI); cz <= Math.floor((Math.max(s.az, s.bz) + r) / CI); cz++) {
            const kk = (cx + 4096) * 8192 + cz + 4096; let a = segs.get(kk); if (!a) segs.set(kk, (a = [])); a.push(s);
          }
      }
    });
  });
  // the arms at each junction node: which way each carriageway leaves it (over its first 8 m)
  const arms = new Map();
  const armDir = (P, i, sg) => {
    const x0 = P[i * 2], z0 = P[i * 2 + 1];
    let j = i, x = x0, z = z0;
    while (j + sg >= 0 && j + sg < P.length / 2) { j += sg; x = P[j * 2]; z = P[j * 2 + 1]; if (Math.hypot(x - x0, z - z0) >= 8) break; }
    const L = Math.hypot(x - x0, z - z0) || 1;
    return [(x - x0) / L, (z - z0) / L];
  };
  for (const C of cw) for (let i = 0; i < C.K.length; i++) {
    if ((deg.get(C.K[i]) || 0) < 3) continue;
    let A = arms.get(C.K[i]); if (!A) arms.set(C.K[i], (A = []));
    if (i > 0) A.push({ id: C.id, i, sg: -1, d: armDir(C.P, i, -1) });
    if (i < C.K.length - 1) A.push({ id: C.id, i, sg: 1, d: armDir(C.P, i, 1) });
  }
  // how two carriageways meet at a node: 'cont' (one carries straight on from the other: two pieces of one street,
  // or the halves of a dual carriageway splitting off a two-way road), 'merge' (one joins or leaves the other at a
  // shallow angle: a slip road, a fork) or 'cross' (a junction: crossings, stop lines, dropped kerbs)
  const relAt = (A, L, M) => {
    let lo = 180, na = 0, nb = 0;
    for (const a of A) if (a.id === L) na++; else if (a.id === M) nb++;
    if (!na || !nb) return null;
    for (const a of A) if (a.id === L) for (const b of A) if (b.id === M) lo = Math.min(lo, Math.acos(Math.max(-1, Math.min(1, a.d[0] * b.d[0] + a.d[1] * b.d[1]))) * 57.2958);
    if (na === 1 && nb === 1) { const a = A.find((q) => q.id === L), b = A.find((q) => q.id === M); if (a.d[0] * b.d[0] + a.d[1] * b.d[1] < -0.866) return 'cont'; }
    return lo < 40 && (na === 1 || nb === 1) ? 'merge' : 'cross';
  };
  for (const A of arms.values()) for (const a of A) for (const b of A) if (a.id < b.id && relAt(A, a.id, b.id) === 'cont') { cw[a.id].cont.add(b.id); cw[b.id].cont.add(a.id); }
  // the other carriageways' segments whose cells a cross-section through (cx, cz) along (nx, nz), |t| <= w, touches
  const seen = new Int32Array(nseg), cand = [];
  let stamp = 0;
  const near = (cx, cz, nx, nz, w, self) => {
    stamp++; cand.length = 0;
    for (let t = -w; ; t = Math.min(w, t + 8)) {
      const l = segs.get(cellOf(cx + nx * t, cz + nz * t));
      if (l) for (const s of l) if (seen[s.k] !== stamp) { seen[s.k] = stamp; if (s.id !== self.id && !self.cont.has(s.id)) cand.push(s); }
      if (t >= w) break;
    }
    return cand;
  };
  // is any other carriageway's segment in the cells within r of the box (x0, z0)-(x1, z1)
  const anyNear = (x0, z0, x1, z1, r, self) => {
    for (let cx = Math.floor((Math.min(x0, x1) - r) / CI); cx <= Math.floor((Math.max(x0, x1) + r) / CI); cx++)
      for (let cz = Math.floor((Math.min(z0, z1) - r) / CI); cz <= Math.floor((Math.max(z0, z1) + r) / CI); cz++) {
        const l = segs.get((cx + 4096) * 8192 + cz + 4096);
        if (l) for (const s of l) if (s.id !== self.id && !self.cont.has(s.id)) return true;
      }
    return false;
  };
  // the stretch [t0, t1] of that cross-section lying within r of segment s (a capsule, so a single interval), or null
  const cut = (s, cx, cz, nx, nz, w, r) => {
    let lo = Infinity, hi = -Infinity, t0 = -w, t1 = w;
    const ex = s.bx - s.ax, ez = s.bz - s.az, L = Math.hypot(ex, ez) || 1e-9, dx = ex / L, dz = ez / L, rx = cx - s.ax, rz = cz - s.az;
    const clip = (p, q, a, b) => { // keep t with a <= p + q t <= b
      if (Math.abs(q) < 1e-9) { if (p < a || p > b) { t0 = 1; t1 = 0; } return; }
      let u = (a - p) / q, v = (b - p) / q; if (u > v) { const x = u; u = v; v = x; }
      t0 = Math.max(t0, u); t1 = Math.min(t1, v);
    };
    clip(rx * dx + rz * dz, nx * dx + nz * dz, 0, L);
    clip(rz * dx - rx * dz, nz * dx - nx * dz, -r, r);
    if (t0 <= t1) { lo = t0; hi = t1; }
    const disc = (px, pz) => {
      const qx = cx - px, qz = cz - pz, b = qx * nx + qz * nz, D = b * b - (qx * qx + qz * qz - r * r);
      if (D < 0) return;
      const sq = Math.sqrt(D), u = Math.max(-w, -b - sq), v = Math.min(w, -b + sq);
      if (u <= v) { lo = Math.min(lo, u); hi = Math.max(hi, v); }
    };
    if (s.capA) disc(s.ax, s.az);
    if (s.capB) disc(s.bx, s.bz);
    return lo <= hi ? [lo, hi] : null;
  };
  // what lies across carriageway C at (cx, cz), normal (nx, nz) (+: the ribbon's u = 0 edge, x = -hw in the shader):
  // o[0], o[1]: how far in from the + and - edges it is under another carriageway as or more important than itself
  // (its own paint stops there; the other's is drawn over it), o[2], o[3]: whether the + / - sidewalk (sw wide, 0:
  // none) lies on any other carriageway (it drops to road level there: no kerb across another road), o[4], o[5]:
  // whether a lesser carriageway (a slip road merging in) reaches its + / - edge (the edge line is dashed there)
  const iv = [];
  const section = (C, cx, cz, nx, nz, sw, o) => {
    const hw = C.hw;
    o[0] = o[1] = o[2] = o[3] = o[4] = o[5] = 0;
    const cs = near(cx, cz, nx, nz, hw + sw, C);
    if (!cs.length) return o;
    iv.length = 0;
    for (const s of cs) {
      const M = cw[s.id];
      if (sw > 0 && !(o[2] && o[3])) {
        const q = cut(s, cx, cz, nx, nz, hw + sw, M.hw + 0.2);
        if (q) { if (q[1] > hw) o[2] = 1; if (q[0] < -hw) o[3] = 1; }
      }
      if (M.cls <= C.cls) { const q = cut(s, cx, cz, nx, nz, hw, M.hw + 0.3); if (q) iv.push(q); }
      else if (!(o[4] && o[5])) { const q = cut(s, cx, cz, nx, nz, hw, M.hw); if (q) { if (q[1] >= hw - 0.05) o[4] = 1; if (q[0] <= 0.05 - hw) o[5] = 1; } }
    }
    if (iv.length) {
      iv.sort((a, b) => b[1] - a[1]);
      let e = hw; for (const q of iv) if (q[1] >= e - 1e-3 && q[0] < e) e = q[0];
      o[0] = hw - e;
      iv.sort((a, b) => a[0] - b[0]);
      e = -hw; for (const q of iv) if (q[0] <= e + 1e-3 && q[1] > e) e = q[1];
      o[1] = e + hw;
    }
    return o;
  };
  // draw order among carriageways that overlap: the more important class on top; two of one class that overlap
  // (a dual carriageway splitting, two streets crossing at a shallow angle) a step apart, so they never z-fight
  {
    const segDist = (a, b) => {
      const ps = (px, pz, s) => { const ex = s.bx - s.ax, ez = s.bz - s.az, u = Math.max(0, Math.min(1, ((px - s.ax) * ex + (pz - s.az) * ez) / (ex * ex + ez * ez || 1))); return Math.hypot(s.ax + ex * u - px, s.az + ez * u - pz); };
      const cr = (ax, az, bx, bz, cx, cz) => (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
      if (cr(a.ax, a.az, a.bx, a.bz, b.ax, b.az) * cr(a.ax, a.az, a.bx, a.bz, b.bx, b.bz) < 0 && cr(b.ax, b.az, b.bx, b.bz, a.ax, a.az) * cr(b.ax, b.az, b.bx, b.bz, a.bx, a.bz) < 0) return 0;
      return Math.min(ps(a.ax, a.az, b), ps(a.bx, a.bz, b), ps(b.ax, b.az, a), ps(b.bx, b.bz, a));
    };
    const over = cw.map(() => new Set());
    for (const l of segs.values()) for (const a of l) for (const b of l) {
      if (a.id >= b.id) continue;
      const A = cw[a.id], B = cw[b.id];
      if (A.cls !== B.cls || A.cont.has(B.id) || over[A.id].has(B.id)) continue;
      if (segDist(a, b) < A.hw + B.hw - 0.2) { over[A.id].add(B.id); over[B.id].add(A.id); }
    }
    const order = cw.slice().sort((a, b) => a.cls - b.cls || b.hw - a.hw || a.id - b.id), rank = new Int32Array(cw.length);
    order.forEach((C, i) => { rank[C.id] = i; });
    for (const C of order) for (const m of over[C.id]) if (rank[m] < rank[C.id]) C.level = Math.min(2, Math.max(C.level, cw[m].level + 1));
  }
  // how far a junction reaches along carriageway C (pts, run: its ribbon's points) from along s0 going sg: until its
  // ribbon is clear of every road that crosses it there (at least the old 5 m, at most 40)
  const reach = (C, pts, run, s0, sg, bx) => {
    const total = run[run.length - 1], hw = C.hw;
    for (let d = 0; d <= 40; d += 0.5) {
      const s = s0 + sg * d;
      if (s < 0 || s > total) return Math.max(5, d);
      const q = pointAt(pts, run, s);
      let hit = false;
      for (const seg of near(q.x, q.z, q.nx, q.nz, hw, C)) if (bx.has(seg.id) && cut(seg, q.x, q.z, q.nx, q.nz, hw, cw[seg.id].hw + 0.3)) { hit = true; break; }
      if (!hit) return zebraClear(C, pts, run, s0, sg, Math.max(5, d + 0.5));
    }
    return 40;
  };
  // the zebra crossing (and stop line) come just past where the junction ends (r): moved on a little, up to 12 m,
  // until its 4 m band lies on no other carriageway (a slip road, a second junction close by), so two crossings are
  // never painted over each other. Where it can't be cleared it stays put (the more important road covers it).
  const ZB = [0.5, 2, 3.5, 4.5];
  const zebraClear = (C, pts, run, s0, sg, r) => {
    const total = run[run.length - 1];
    const clear = (r2) => ZB.every((o) => {
      const s = s0 + sg * (r2 - 5 + 5 + o);
      if (s < 0 || s > total) return true;
      const q = pointAt(pts, run, s);
      for (const seg of near(q.x, q.z, q.nx, q.nz, C.hw, C)) if (cut(seg, q.x, q.z, q.nx, q.nz, C.hw, cw[seg.id].hw + 0.3)) return false;
      return true;
    });
    for (let e = 0; e <= 12; e += 1) {
      if (s0 + sg * (r + e + 5) < 0 || s0 + sg * (r + e + 5) > total) break;
      if (clear(r + e)) return r + e;
    }
    return r;
  };
  // is (x, z) on another carriageway than C (a prop standing there would be in the road)
  const onRoad = (x, z, C) => {
    for (const s of near(x, z, 1, 0, 0, C)) {
      const ex = s.bx - s.ax, ez = s.bz - s.az, u = Math.max(0, Math.min(1, ((x - s.ax) * ex + (z - s.az) * ez) / (ex * ex + ez * ez || 1)));
      if ((s.ax + ex * u - x) ** 2 + (s.az + ez * u - z) ** 2 < (cw[s.id].hw + 0.3) ** 2) return true;
    }
    return false;
  };
  // the poles that hold up a tram's wire: every 32 m, on whichever side the first free spot off the road lies, clear of
  // the other tracks and the buildings (none within 12 m: that one is left out). [pole x, z, track x, z]
  const NONE = { id: -1, cont: new Set() };
  const wirePoles = (pts, run) => {
    const out = [], total = run[run.length - 1];
    for (let d = 10; d < total - 4; d += 32) {
      const q = pointAt(pts, run, d);
      if (q.x < 0 || q.z < 0 || q.x > S || q.z > S) continue;
      let hit = null;
      for (let o = 2.3; o < 12 && !hit; o += 0.5) for (const sd of [1, -1]) {
        const x = q.x + q.nx * o * sd, z = q.z + q.nz * o * sd;
        if (!hit && !onTrack(x, z, 2) && !onRoad(x, z, NONE) && !inside(x, z)) hit = [x, z, q.x, q.z];
      }
      if (hit) out.push(hit);
    }
    return out;
  };
  const R = rng(S * 1000);
  const high = new Set(); for (const [p, , g] of tunnels) if (p.layer > 0) for (const l of g) for (const q of [l[0], l[l.length - 1]]) high.add(Math.round(q.x) + ',' + Math.round(q.y));
  const EL = elevate(feats, k, round.concat(bores), surveyed, areas, trench && sunk, high); // (high: a tunnel up in a building, as in Ohashi's shell)
  const HW = new Highways(feats, k, S, EL, rampK, trench && ((x, z) => { const [s, c] = trench.at(x, z); return inCut(trench.C, s, c, -1) && !!(planned(trench.C, s, c, true) || planned(trench.C, s, c, false)); })), noses = [], seams = [], hwLine = new Map(), anyLine = new Map(), goesUnder = mouths(feats, tunnels, k, S, rampK, (id, e) => { const q = EL?.prof.get(id), l = q?.f && feats[+id.split(':')[0]][2][+id.split(':')[1]]; return l ? q.f(e ? l.reduce((d, v, i) => d + (i ? Math.hypot(v.x - l[i - 1].x, v.y - l[i - 1].y) * k : 0), 0) : 0) : 0; }).filter((m) => bareAt(m.x, m.z) || !downs.portals.some((q) => !q.high && Math.hypot(q.x - m.x, q.z - m.z) < 1)); // (the rest are real ones now, or shut)
  // THE PEDESTRIAN STREETS (path/pedestrian: whole streets paved over): their stretches by cell, before anything is built
  const PED = 3.6, isPed = (p) => p.class === 'path' && p.subclass === 'pedestrian';
  const walkWays = [], pedWay = new Map(), pedSegs = new Map(); // (walkWays: every path on the ground, its vertices from .. to)
  for (let fi = 0; fi < feats.length; fi++) {
    if (!isPed(feats[fi][0]) || feats[fi][0].brunnel === 'bridge') continue;
    feats[fi][2].forEach((line, li) => {
      const W = { hw: PED, from: 0, to: 0, id: walkWays.length }, own = [];
      let d = 0;
      for (let i = 1; i < line.length; i++) {
        const g = { W, ax: line[i - 1].x * k, az: line[i - 1].y * k, bx: line[i].x * k, bz: line[i].y * k, r0: d, r1: 0, total: 0 };
        const L = Math.hypot(g.bx - g.ax, g.bz - g.az), m = Math.max(1, Math.ceil(L / CI)), seen = new Set(), o = CI * 0.75;
        d = g.r1 = d + L;
        own.push(g);
        for (let q = 0; q <= m; q++) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
          const kk = cellOf(g.ax + (g.bx - g.ax) * q / m + a * o, g.az + (g.bz - g.az) * q / m + b * o);
          if (seen.has(kk)) continue;
          seen.add(kk);
          const l = pedSegs.get(kk);
          if (l) l.push(g); else pedSegs.set(kk, [g]);
        }
      }
      for (const g of own) g.total = d;
      walkWays.push(W); pedWay.set(fi * 4096 + li, W);
    });
  }
  // is (x, z) on this stretch, `inset` m in from its edge (at the street's own two ends it stops square)
  const onPed = (g, x, z, inset) => {
    const ex = g.bx - g.ax, ez = g.bz - g.az, u = ((x - g.ax) * ex + (z - g.az) * ez) / (ex * ex + ez * ez || 1);
    if ((u < 0 && g.r0 < 0.01) || (u > 1 && g.r1 > g.total - 0.01)) return -1;
    const c = Math.max(0, Math.min(1, u));
    return (g.ax + ex * c - x) ** 2 + (g.az + ez * c - z) ** 2 < (g.W.hw - inset) ** 2 ? g.r0 + (g.r1 - g.r0) * c : -1;
  };
  for (let fi = 0; fi < feats.length; fi++) {
    const [p, spec, geom0] = feats[fi];
    let [hw, kd, cls] = spec;
    // no footpaths: laid over ground that is paved already they were strips of raised pavement across every plaza and
    // forecourt, with the crowd marching along them in file. (Whole streets for walkers stay, and footbridges)
    if (p.class === 'path' && p.subclass !== 'pedestrian' && p.brunnel !== 'bridge') continue;
    const geom = dense && kd === 2 && p.subclass !== 'pedestrian' ? freeRuns(geom0) : geom0;
    hw *= rampK(p);
    // pedestrian streets (Covent Garden, shopping lanes, station plazas) are whole streets paved over, not footpaths
    if (p.class === 'path' && p.subclass === 'pedestrian') hw = PED;
    const oneway = !!p.oneway, bridge = p.brunnel === 'bridge';
    // (a highway: lanes of its country's width, what is left over beside them its shoulders)
    const fast = kd === 0 && cls <= 1, LW = region.asia ? 3.3 : 3.6;
    const totalLanes = fast ? (p.known && oneway ? p.known : p.ramp && oneway ? 1 : oneway ? Math.max(hw < 3.6 ? 1 : 2, Math.floor((2 * hw - 1.2) / LW)) : 2 * Math.max(1, Math.floor((hw - 0.6) / LW))) : oneway ? Math.max(1, Math.floor((2 * hw) / 3.1)) : 2 * Math.max(1, Math.floor(hw / 3.1));
    const flags = (oneway ? 1 : 0) + (region.americas ? 2 : 0) + (dense ? 4 : 0) + (region.asia ? 8 : 0) + (fast ? 16 : 0) + (fast && bridge ? 32 : 0);
    const city = kd === 0 && cls >= 2 && cls <= 5 && dense && !bridge;
    for (let li = 0; li < geom.length; li++) {
      const line = geom[li];
      const pts = [], oi = [];
      for (let i = 0; i < line.length; i++) {
        const x = line[i].x * k, z = line[i].y * k;
        if (i) {
          const px = pts[pts.length - 2], pz = pts[pts.length - 1];
          const L = Math.hypot(x - px, z - pz), n = Math.ceil(L / (kd === 2 ? 6 : 16)); // (a path follows the lie of the land)
          for (let j = 1; j < n; j++) pts.push(px + ((x - px) * j) / n, pz + ((z - pz) * j) / n);
        }
        pts.push(x, z);
        oi.push(pts.length / 2 - 1);
      }
      let n = pts.length / 2;
      if (n < 2) continue;
      const j0 = kd === 0 && (deg.get(key(line[0].x, line[0].y)) || 0) >= 3, j1 = kd === 0 && (deg.get(key(line[line.length - 1].x, line[line.length - 1].y)) || 0) >= 3;
      // cumulative length
      let run = [0];
      for (let i = 1; i < n; i++) run.push(run[i - 1] + Math.hypot(pts[i * 2] - pts[i * 2 - 2], pts[i * 2 + 1] - pts[i * 2 - 1]));
      const total = run[n - 1];
      const insertAt = (d) => {
        if (d < 0.3 || d > total - 0.3) return;
        let i = 1; while (i < n - 1 && run[i] < d) i++;
        if (Math.abs(run[i] - d) < 0.3 || Math.abs(run[i - 1] - d) < 0.3) return;
        const u = (d - run[i - 1]) / (run[i] - run[i - 1]);
        pts.splice(i * 2, 0, pts[i * 2 - 2] + (pts[i * 2] - pts[i * 2 - 2]) * u, pts[i * 2 - 1] + (pts[i * 2 + 1] - pts[i * 2 - 1]) * u);
        run.splice(i, 0, d); n++;
      };
      // a pedestrian street's border stones stop where that side of it runs into another one (its paving goes on)
      const PW = pedWay.get(fi * 4096 + li), inPed = [[], []];
      if (PW) {
        const at = (d, sd) => {
          let i = 1; while (i < n - 1 && run[i] < d) i++;
          const L = run[i] - run[i - 1] || 1, t = (d - run[i - 1]) / L, dx = (pts[i * 2] - pts[i * 2 - 2]) / L, dz = (pts[i * 2 + 1] - pts[i * 2 - 1]) / L;
          const o = (sd ? -1 : 1) * (hw - 0.3), x = pts[i * 2 - 2] + dx * L * t - dz * o, z = pts[i * 2 - 1] + dz * L * t + dx * o;
          return (pedSegs.get(cellOf(x, z)) || []).some((g) => g.W !== PW && onPed(g, x, z, 0.3) >= 0);
        };
        const cuts = [];
        for (const sd of [0, 1]) {
          let was = at(0, sd), from = was ? -1 : 0;
          for (let d = 0.25; d <= total + 0.25; d += 0.25) {
            const is = d <= total && at(d, sd);
            if (is === was) continue;
            if (is) from = d; else inPed[sd].push([from, d > total ? total + 1 : d - 0.25]);
            cuts.push(is ? [d - 0.35, d] : [d - 0.25, d + 0.1]);
            was = is;
          }
        }
        for (const c of cuts) for (const d of c) insertAt(d);
      }
      // this carriageway in the at-grade road network (bridges and paths aren't)
      const C = kd === 0 && !bridge ? cw[cwId.get(fi * 4096 + li)] : null;
      const rdrop = C ? 0.0025 * Math.min(C.cls, 8.5) + 0.0006 * C.level : 0; // the more important road on top
      // slip roads, ramps and the short one-way turn lanes that knit a big junction together run through the corner
      // pavement: they get no kerbed sidewalks of their own (those cut across the main street's sidewalk)
      // (a main road up on a bank or a viaduct along a good part of it is one structure with its bridges: it has their
      // parapets, and no pavements; it stood there as a bare ribbon you drove off, its kerbs in the air)
      const upOn = kd === 0 && cls <= 1 && !bridge && EL?.prof.get(fi + ':' + li)?.f, high = upOn ? [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].filter((u) => upOn(u * total) > 0.7).length : 0;
      const raised = high > 0, walked = city && !p.ramp && !(oneway && total < 45 && (j0 || j1)) && high < 5;
      const sw = (cls <= 3 ? 3.2 : 2.4) + (spec[4] || 0); // (a street made narrower: its pavement goes on to the houses, fitBetween)
      // its junctions: its ends and every node it passes through where another road crosses or meets it (not where
      // a slip road merges in or a dual carriageway splits off), each with how far it reaches back (cB) and on (cF)
      // along this road before the road is clear of the other one. The paint stops inside, the crossing and the
      // dropped kerb come just past it
      const jx = [];
      if (C) for (let i = 0; i < line.length; i++) {
        const A = arms.get(C.K[i]);
        if (!A) continue;
        const bx = new Set();
        for (const a of A) if (a.id !== C.id && !bx.has(a.id) && relAt(A, C.id, a.id) === 'cross') bx.add(a.id);
        if (!bx.size) continue;
        const s0 = run[oi[i]];
        jx.push({ s: s0, cB: i > 0 ? reach(C, pts, run, s0, -1, bx) : 5, cF: i < line.length - 1 ? reach(C, pts, run, s0, 1, bx) : 5 });
      } else if (kd === 0) { if (j0) jx.push({ s: 0, cB: 5, cF: 5 }); if (j1) jx.push({ s: total, cB: 5, cF: 5 }); }
      const rawS = oi.map((i) => run[i]);
      // how far d metres along is from the nearest junction, counted from where the junction ends on this road (the
      // shader's junction box is under 5; the kerb is dropped under KERB_DROP[0])
      const djAt = (d) => { let m = 1e4; for (const J of jx) m = Math.min(m, d >= J.s ? d - J.s - (J.cF - 5) : J.s - d - (J.cB - 5)); return m; };
      // city streets: a vertex where the raised kerb starts dropping for the crossing, and one where it meets the road
      // (KERB_DROP), so the dropped kerb is a short ramp rather than a slope over a whole 16 m segment
      if (city) for (const J of jx) for (const d of KERB_DROP) { if (J.s > 0.1) insertAt(J.s - d - (J.cB - 5)); if (J.s < total - 0.1) insertAt(J.s + d + (J.cF - 5)); }
      // (its pavements stop short of a railway's cutting beside it: a point wherever that changes)
      if (walked && !bridge && EL) {
        roomBy ??= cutEdge(feats.flatMap(([q, sp, G], a) => (sp[1] === 1 && q.brunnel !== 'bridge' ? G.flatMap((l, b) => { const f = l.length > 1 && EL.prof.get(a + ':' + b)?.f; return f ? [[l.flatMap((v) => [v.x * k, v.y * k]), f, sp[0]]] : []; }) : []))) || false;
        if (roomBy) { const at = (d) => { let j = 1; while (j < n - 1 && run[j] < d) j++; const L = run[j] - run[j - 1] || 1, t = (d - run[j - 1]) / L, tx = (pts[j * 2] - pts[j * 2 - 2]) / L, tz = (pts[j * 2 + 1] - pts[j * 2 - 1]) / L, x = pts[j * 2 - 2] + tx * L * t, z = pts[j * 2 - 1] + tz * L * t; return [roomBy(x, z, -tz, tx, hw, sw + BACK), roomBy(x, z, tz, -tx, hw, sw + BACK)]; };
          const more = []; for (let d = 0, was = null, on = 0; d <= total; d += 2) { const R = at(d); if (was && Math.max(Math.abs(R[0] - was[0]), Math.abs(R[1] - was[1])) > 0.4) { if (on !== d - 2) more.push(d - 2); more.push(d); was = R; on = d; } was ??= R; }
          for (const d of more) insertAt(d); }
      }
      const laid = city && EL ? EL.tracks(pts, run, hw + sw) : []; // (tracks across it: no fence, no kerb stone there)
      for (const q of laid) for (const d of q) if (d > 0.1 && d < total - 0.1) insertAt(d);
      if (kd === 0 && bridge && dense && cls >= 2 && cls <= 6 && total < 120) for (let d = 2; d < total - 0.5; d += 2) insertAt(d); // (its railings end where a street joins it)
      // by the water a pavement's back is a quay wall (osmLayer.js setAprons): points where its edge meets the water and
      // leaves it, or the wall ran on along dry land to the next point, up to 16 m away
      if (water && !bridge && (walked || kd === 2)) {
        const cuts = [], o = walked ? hw + sw + BACK : hw + PATH_EDGE, wet = (x, z) => wetAt(water, x / S, z / S);
        for (const sd of [o, -o]) for (let i = 1, was = null; i < n; i++) {
          const L = run[i] - run[i - 1] || 1, dx = (pts[i * 2] - pts[i * 2 - 2]) / L, dz = (pts[i * 2 + 1] - pts[i * 2 - 1]) / L, m = Math.max(1, Math.ceil(L));
          for (let q = 0; q < m; q++) {
            const d = (L * q) / m, is = wet(pts[i * 2 - 2] + dx * d - dz * sd, pts[i * 2 - 1] + dz * d + dx * sd);
            if (was !== null && is !== was) cuts.push(run[i - 1] + d - 1, run[i - 1] + d);
            was = is;
          }
        }
        for (const d of cuts) insertAt(d);
      }
      // a raised road's walls open where another joins it: points where they start and stop, or a wall reached up to 9 m
      // into the mouth of a slip road, from the last point that had one
      const H = fast ? HW.by.get(fi + ':' + li) : null, wf = kd === 0 && EL?.prof.get(fi + ':' + li)?.f;
      // (and the parapet along a railway's cutting stops at a street over it)
      const rf = kd === 1 && EL && isRail(p) ? EL.prof.get(fi + ':' + li)?.f : null;
      if (rf) {
        const cuts = [];
        for (const sd of [1, -1]) for (let i = 1, was = null; i < n; i++) {
          const l = run[i] - run[i - 1] || 1, dx = (pts[i * 2] - pts[i * 2 - 2]) / l, dz = (pts[i * 2 + 1] - pts[i * 2 - 1]) / l, m = Math.max(1, Math.ceil(l));
          for (let q = 0; q < m; q++) {
            const d = (l * q) / m, h = rf(run[i - 1] + d); if (h > -0.05) { was = null; continue; }
            const x = pts[i * 2 - 2] + dx * d, z = pts[i * 2 - 1] + dz * d, t = EL.beside(fi + ':' + li, x, z, -dz * sd, dx * sd, h, h < -0.3 ? 17 : 9), is = !t && EL.onStreet(x - dz * sd * (hw + 1), z + dx * sd * (hw + 1));
            if (was !== null && is !== was) cuts.push(run[i - 1] + d - l / m, run[i - 1] + d);
            was = is;
          }
        }
        for (const d of cuts) insertAt(d);
      }
      // (a street goes through under this track's bank: the bank ends at its abutments)
      const gate = (kd === 1 && !bridge && EL?.prof.get(fi + ':' + li)?.open) || [];
      for (const [a, b] of gate) for (const d of [a - 0.05, a, b, b + 0.05]) if (d > 0.1 && d < total - 0.1) insertAt(d);
      if (wf && !H) {
        const cuts = [], one = Math.sign(p.oneway || 0) || 1, id = fi + ':' + li;
        for (const sd of [1, -1]) for (let i = 1, was = null; i < n; i++) {
          const l = run[i] - run[i - 1] || 1, dx = (pts[i * 2] - pts[i * 2 - 2]) / l, dz = (pts[i * 2 + 1] - pts[i * 2 - 1]) / l, m = Math.max(1, Math.ceil(l / 1.5));
          for (let q = 0; q < m; q++) {
            const d = (l * q) / m, x = pts[i * 2 - 2] + dx * d, z = pts[i * 2 - 1] + dz * d, h = wf(run[i - 1] + d), o = sd * (hw + 0.2);
            if (h < 0.3 || x < -2 || z < -2 || x > S + 2 || z > S + 2) { was = null; continue; }
            const is = !(bridge && dense && cls >= 2) && EL.wallAt(id, x - dz * o, z + dx * o, h, dx * one, dz * one) > 0;
            if (was !== null && is !== was) cuts.push(run[i - 1] + d - l / m, run[i - 1] + d);
            was = is;
          }
        }
        for (const d of cuts) insertAt(d);
      }
      // where other carriageways lie across it, metre by metre: how far in from each edge (its paint stops there)
      // and whether each sidewalk is on another road; vertices go in where that changes, so it is drawn sharp
      let prof = null;
      // a highway's two edges, its walls and its broken lines (highway.js)
      let ED = null;
      if (H) {
        const all = HW.along(H, run).map((v) => [v[0], v]);
        const q2 = all.map(([d]) => { const i = run.findIndex((r) => Math.abs(r - d) < 1e-6); if (i >= 0) return [pts[i * 2], pts[i * 2 + 1]]; const q = pointAt(pts, run, d); return [q.x, q.z]; });
        pts.length = 0; run = []; ED = [];
        all.forEach(([d, v], i) => { pts.push(...q2[i]); run.push(d); ED.push(v); });
        n = run.length;
      }
      if (C && !H) {
        // (inside a junction box the box already stops the paint and drops the kerb: nothing to track there)
        const swv = walked ? sw : 0, val = (d) => { if (djAt(d) < 5) return [0, 0, 0, 0, 0, 0]; const q = pointAt(pts, run, d); return section(C, q.x, q.z, q.nx, q.nz, swv, [0, 0, 0, 0, 0, 0]); };
        const V = run.map((d) => val(d)), add = [];
        for (let i = 0; i + 1 < n; i++) {
          const a = run[i], b = run[i + 1], m = Math.floor(b - a);
          if (m < 2 || (djAt(a) < 5 && djAt(b) < 5) || !anyNear(pts[i * 2], pts[i * 2 + 1], pts[i * 2 + 2], pts[i * 2 + 3], hw + swv + 1, C)) continue;
          const smp = [];
          let any = V[i].some((v) => v) || V[i + 1].some((v) => v);
          for (let j = 1; j < m; j++) { const d = a + ((b - a) * j) / m, v = val(d); smp.push([d, v]); any ||= v.some((x) => x); }
          if (!any) continue;
          const dp = (j0, j1, A, B, da, db) => { // keep the sample furthest off the straight line between A and B
            let best = -1, bd = 0.3;
            for (let j = j0; j < j1; j++) {
              const [d, v] = smp[j], f = (d - da) / (db - da);
              let e = Math.max(Math.abs(v[0] - A[0] - (B[0] - A[0]) * f), Math.abs(v[1] - A[1] - (B[1] - A[1]) * f));
              for (let c = 2; c < 6; c++) e = Math.max(e, 2 * Math.abs(v[c] - A[c] - (B[c] - A[c]) * f));
              if (e > bd) { bd = e; best = j; }
            }
            if (best < 0) return;
            add.push(smp[best]);
            dp(j0, best, A, smp[best][1], da, smp[best][0]); dp(best + 1, j1, smp[best][1], B, smp[best][0], db);
          };
          dp(0, smp.length, V[i], V[i + 1], a, b);
        }
        if (add.length) {
          const all = run.map((d, i) => [d, V[i], pts[i * 2], pts[i * 2 + 1]]);
          for (const [d, v] of add) { const q = pointAt(pts, run, d); all.push([d, v, q.x, q.z]); }
          all.sort((x, y) => x[0] - y[0]);
          pts.length = 0; run = []; prof = [];
          for (const [d, v, x, z] of all) { pts.push(x, z); run.push(d); prof.push(v); }
          n = run.length;
        } else prof = V;
      }
      // the ribbon is cut into pieces at its junctions, each piece with its own distances to the junction at either
      // end (jn: the shader's junction box, crossings and stop lines; the dropped kerbs), shifted so they count from
      // where the junction ends on this road rather than from its node
      const pieces = [];
      {
        const at = (s) => jx.find((J) => Math.abs(J.s - s) < 1e-6);
        let i0 = 0;
        for (let i = 1; i < n; i++) {
          if (i < n - 1 && !at(run[i])) continue;
          const A = at(run[i0]), B = at(run[i]);
          pieces.push({ i0, i1: i, a: A && run[i0], sa: A ? A.cF - 5 : 0, b: B && run[i], sb: B ? B.cB - 5 : 0 });
          i0 = i;
        }
      }
      const jnAt = (pc, i) => [pc.a != null ? run[i] - pc.a - pc.sa : 1e4, pc.b != null ? pc.b - run[i] - pc.sb : 1e4];
      // v0: its first ribbon vertex; sw: sidewalk width each side (0: none drawn); jx: its junctions [along, reach
      // back, reach on, ...] (the dropped kerbs, for the shopfront clutter)
      // how far each point is raised (bridges, and the roads climbing onto them)
      const pf = kd !== 2 && EL?.prof.get(fi + ':' + li), rp = pf?.f, rz = rp ? run.map(H ? (d) => HW.level(H, d) : rp) : null, mid = ED?.some((v) => v.mid) ? Uint8Array.from(ED, (v) => (v.mid ? 1 : 0)) : undefined, comp = pf ? pf.comp : -1;
      const up = rz ? rz.reduce((a, b) => Math.max(a, b), 0) : 0;
      if (rz && mid) for (let i = 1, a = 0; i < n; i++) if (!mid[i]) { for (let j = a + 1; j < i; j++) rz[j] = rz[a] + ((rz[i] - rz[a]) * (run[j] - run[a])) / (run[i] - run[a]); a = i; } // (points put in for its width only lie on the straight line between its own)
      const riseAt = (i) => (rz ? rz[i] : 0), dug = kd === 1 && !!rz && rz.some((v) => v < -0.05); // (dug: a railway in its cutting)
      let pv = kd === 1 && inStreet(p) ? pavedRun(pts, run, bridge, p) : null;
      // (a light railway's own ramp up to its viaduct keeps its bed, whatever street lies under it)
      // (and its way down into a tunnel its cutting: flush in the street to the last, it stopped 7 m over the tunnel, as all along the E Line in Los Angeles)
      if (pv && !bridge && rz && p.subclass !== 'tram') { for (let i = 0; i < n; i++) if ((rz[i] > 0.6 && p.subclass === 'light_rail') || rz[i] < -0.4) pv[i] = 0; if (!pv.some((v) => v)) pv = null; }
      lines.push({ edge: ED && Float32Array.from(ED.flatMap((v) => [v[1].hi, v[1].lo])), lanes: fast ? totalLanes : 0, lw: fast ? LW : 0, pts, cls: p.class, link: !!p.ramp, sub: kd === 1 ? p.subclass || 'rail' : undefined, svc: kd === 1 ? p.service || '' : undefined, layer: +p.layer || 0, oneway, bridge, hw, v0: pos.length / 3, sw: walked ? sw : 0, j0, j1, total, jx: jx.flatMap((J) => [J.s, J.cB, J.cF]),
        paved: pv, poles: kd === 1 && !bridge && !p.service && inStreet(p) && (pv || p.subclass === 'tram') ? wirePoles(pts, run) : null, rise: up > 0.02 || dug ? Float32Array.from(rz) : p.low ? new Float32Array(n) : null, low: p.low, ends: bridge && rz ? EL.ends.get(fi + ':' + li) : undefined, comp, mid, shut: line.shut, anch: pf?.anch, own: kd === 1 && isRail(p) });
      const LI = lines.length - 1;
      if (pf) lineOf.set(fi + ':' + li, LI);
      if (H) hwLine.set(H, LI);
      if (kd === 0) for (const e of [0, 1]) if (goesUnder.some((m) => m.ids.some((q) => q.id === fi + ':' + li && q.e === e))) { anyLine.set(fi + ':' + li, LI); lines[LI].mouth = (lines[LI].mouth || 0) | (1 << e); }
      // mitred normals: at a bend the ribbon keeps its full width instead of pinching (clamped on hairpins)
      const nrmAt = [];
      for (let i = 0; i < n; i++) {
        const sx = (i0, i1) => { const dx = pts[i1 * 2] - pts[i0 * 2], dz = pts[i1 * 2 + 1] - pts[i0 * 2 + 1], L = Math.hypot(dx, dz) || 1; return [-dz / L, dx / L]; };
        let n0 = i > 0 ? sx(i - 1, i) : null, n1 = i < n - 1 ? sx(i, i + 1) : null;
        if (!n0 && kd !== 2) { const o = onward(kd, line[0], fi, li); if (o && -o[0] * n1[1] + o[1] * n1[0] > 0.3) n0 = [o[1], -o[0]]; }
        else if (!n1 && kd !== 2) { const o = onward(kd, line[line.length - 1], fi, li); if (o && o[0] * n0[1] - o[1] * n0[0] > 0.3) n1 = [-o[1], o[0]]; }
        let mx, mz, sc = 1;
        if (n0 && n1) {
          mx = n0[0] + n1[0]; mz = n0[1] + n1[1];
          const l = Math.hypot(mx, mz);
          if (l < 1e-3) { mx = n1[0]; mz = n1[1]; } else { mx /= l; mz /= l; sc = 1 / Math.max(0.55, mx * n1[0] + mz * n1[1]); }
        } else [mx, mz] = n0 || n1;
        nrmAt.push(mx * sc, mz * sc);
      }
      // lower: drop below the lift, a number or (piece, i) => number
      const ribbon = (w0, w1, kindV, into, uvAcross, lower = kindV === 0 ? rdrop : kindV === 3 ? 0.06 : 0.035) => {
        const starts = []; // (each piece's first vertex: two per point, at w0 then w1)
        for (const pc of pieces) {
          const s = pos.length / 3;
          starts.push(s);
          for (let i = pc.i0; i <= pc.i1; i++) {
            const x = pts[i * 2], z = pts[i * 2 + 1];
            const nx = nrmAt[i * 2], nz = nrmAt[i * 2 + 1];
            const E = kindV === 0 && ED ? ED[i][1] : null, a0 = E ? E.hi + (E.b ? LAP : 0) : w0, a1 = E ? E.lo - (E.a ? LAP : 0) : w1; // (LAP: a hand's breadth in under the road it meets, at that road's height, or hair cracks show between them)
            const xa = x + nx * a0, za = z + nz * a0, xb = x + nx * a1, zb = z + nz * a1;
            pos.push(xa, 0, za, xb, 0, zb);
            const lw = typeof lower === 'number' ? lower : lower(pc, i);
            drop.push(lw, lw); if (E) { const f = (v) => { const e = v == null || !rz ? 0 : v + HW.rise(H, run[i]) - rz[i]; return Math.max(-0.7, Math.min(0.7, e)) - 0.012; }; rise.push(riseAt(i) + (E.b ? f(E.db) : 0), riseAt(i) + (E.a ? f(E.da) : 0)); } else rise.push(riseAt(i), riseAt(i)); rc.push(comp, comp);
            if (E) { (lines[LI].vr ||= new Int32Array(n))[i] = s + (i - pc.i0) * 2; for (const k of [0, 1]) { const q = k ? E.a && E.qa : E.b && E.qb; if (q && !q[0].st) seams.push([LI, i, s + (i - pc.i0) * 2 + k, q]); } }
            if (E) { // (the markings keep to an edge that is the road's own; past it, over a wedge, u runs on)
              const W = 2 * hw, own0 = E.b !== 1, own1 = E.a !== 1, hi = E.b === 2 ? Math.min(E.hi, E.w) : E.hi, lo = E.a === 2 ? Math.max(E.lo, -E.w) : E.lo;
              const u0 = own0 ? 0 : own1 ? 1 - (hi - lo) / W : (hw - hi) / W, u1 = own1 ? 1 : own0 ? (hi - lo) / W : (hw - lo) / W;
              uv.push(u0 - (a0 - hi) / W, run[i], u1 + (lo - a1) / W, run[i]);
            } else uv.push(uvAcross[0], run[i], uvAcross[1], run[i]);
            geo.push(xa / S, za / S, xb / S, zb / S);
            kind.push(kindV, kindV);
            rd.push(cls, hw, totalLanes, flags, cls, hw, totalLanes, flags);
            const [d0, d1] = jnAt(pc, i);
            jn.push(d0, d1, d0, d1);
            if (E) { const m = (c, sd, cut) => { if (ED[i][3][c]) return -1; const g = ED[i][4][c] === 1 || (cut !== 2 && !ED[i][2][c]) ? HW.hatch(H, run[i], sd) : -1; return g >= 0 ? 2 + g / 12 : cut || ED[i][4][c] ? 1 : 0; }, a = m(0, 1, E.b), b = m(1, -1, E.a); mg.push(a, b, a, b); } else if (kindV === 0 && prof) { const P = prof[i], a = P[0] || (P[4] ? -1 : 0), b = P[1] || (P[5] ? -1 : 0); mg.push(a, b, a, b); } else if (PW) {
              const f = (sd) => (inPed[sd].some(([a, b]) => run[i] > a - 0.02 && run[i] < b + 0.02) ? 1 : 0), a = f(0), b = f(1);
              mg.push(a, b, a, b);
            } else mg.push(0, 0, 0, 0);
            if (i > pc.i0 && !(pv && pv[i] && pv[i - 1])) { const q = s + (i - 1 - pc.i0) * 2; if (w0 > w1) into.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); else into.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
          }
        }
        return starts;
      };
      // a vertical strip along offset w: from top(piece, i) (the pavement) to `bottom` (drop below the lift: rdrop the
      // road, ROAD_SKIRT the ground). Both windings, so it shows from either side; skipped where the two meet (dropped kerb)
      // kv: the surface kind it is drawn as; out: its foot set this far further out from the line than its top (a
      // sloping apron rather than a wall)
      // (du: how far u runs on over that slope)
      const face = (w, top, bottom, into, u, kv = 3, out = 0, du = out) => {
        const wb = w + Math.sign(w) * out;
        for (const pc of pieces) {
          const s = pos.length / 3;
          let prev = 0;
          for (let i = pc.i0; i <= pc.i1; i++) {
            if (out > 0.3) { const f = pos.length / 3 + 1; apron.push(f, f - 1, i > pc.i0 ? f - 2 : f); }
            const x = pts[i * 2] + nrmAt[i * 2] * w, z = pts[i * 2 + 1] + nrmAt[i * 2 + 1] * w, tp = top(pc, i);
            const xb = pts[i * 2] + nrmAt[i * 2] * wb, zb = pts[i * 2 + 1] + nrmAt[i * 2 + 1] * wb;
            pos.push(x, 0, z, xb, 0, zb);
            drop.push(tp, bottom); rise.push(riseAt(i), bottom >= ROAD_SKIRT ? 0 : riseAt(i)); rc.push(comp, comp); // a skirt reaches the ground
            uv.push(u, run[i], u + du, run[i]);
            geo.push(x / S, z / S, xb / S, zb / S);
            kind.push(kv, kv);
            rd.push(cls, hw, totalLanes, flags, cls, hw, totalLanes, flags);
            const [d0, d1] = jnAt(pc, i);
            jn.push(d0, d1, d0, d1); mg.push(0, 0, 0, 0);
            if (i > pc.i0 && !(pv && pv[i] && pv[i - 1]) && (bottom - tp > 0.01 || bottom - prev > 0.01)) { const q = s + (i - 1 - pc.i0) * 2; into.push(q, q + 2, q + 1, q + 1, q + 2, q + 3, q, q + 1, q + 2, q + 1, q + 3, q + 2); }
            prev = tp;
          }
        }
      };
      // the kerb kit along one side (sd: 1 the +normal side, -1 the other): what Shibuya's survey streets get
      // (scripts/plateau/streetDetail.mjs), one record per stretch of kerb, which the layer builds into kerb stones,
      // gutter, grates and rails around you (kerbKit.js) from the road and pavement vertices as it placed them. The
      // gutter and its grates stop where the kerb drops for a crossing; the guard-pipe rail (Japan's main streets) runs
      // only where the kerb is up at full height, so it stops short of every junction
      const kerbKit = (sd, roadS, paveS) => {
        const ro = sd > 0 ? 0 : 1, pk = sd > 0 ? 1 : 0, side = sd > 0 ? 0 : 1, rails = region.asia && cls <= 4; // (Japan's main streets)
        let grate = 6, prevRail = false;
        pieces.forEach((pc, p) => {
          const RV = (i) => roadS[p] + (i - pc.i0) * 2 + ro, PV = (i) => paveS[p] + (i - pc.i0) * 2 + pk, OV = (i) => paveS[p] + (i - pc.i0) * 2 + 1 - pk;
          for (let i = pc.i0; i < pc.i1; i++) {
            const j = i + 1, L = run[j] - run[i];
            if (L < 0.05) continue;
            // (a side street's mouth: no kerb across it)
            if (prof && (prof[i][side + 2] || prof[j][side + 2])) { prevRail = false; continue; }
            if (laid.some(([a, b]) => run[i] < b - 0.05 && run[j] > a + 0.05)) { prevRail = false; continue; }
            const dj = Math.min(...jnAt(pc, i), ...jnAt(pc, j)), gut = dj >= KERB_DROP[0], rail = rails && dj >= KERB_DROP[1] - 0.01 && L <= 40;
            const seg = kit.s.length / 8;
            kit.s.push(RV(i), RV(j), PV(i), PV(j), OV(i), OV(j), (gut ? 1 : 0) | (rail ? 2 : 0) | (rail && !prevRail ? 4 : 0) | (ro ? 8 : 0), Math.round(sw * 100));
            if (gut) { for (; grate < run[j]; grate += 12) if (grate >= run[i]) kit.g.push(seg, (grate - run[i]) / L); }
            else grate = Math.max(grate, run[j] + 3);
            prevRail = rail;
          }
          prevRail = false;
        });
      };
      const c0 = pos.length / 3;
      // a bridge's body, in concrete (kind 4): a slab under the deck, its edges, and a parapet along both sides. Where
      // the deck is still low (the ramps at its ends) the sides come down to the ground as a solid embankment wall.
      // Columns stand under long elevated stretches where they don't land on a carriageway below
      const GND = ROAD_SKIRT + 0.3; // a drop that reaches just under the ground
      // OUT IN THE OPEN a raised road stands on an earth bank, not a wall: its sides slope down to the ground at about
      // 1 in 1.8, sown with grass. In town (buildings close round it) it keeps its retaining walls. The bank's foot
      // stops short of any other road and of the buildings beside it (the roads win: a bank never spills onto one),
      // and steepens to fit; with no room at all it's a wall again
      const openGround = (() => {
        const m = n >> 1, x = pts[m * 2], z = pts[m * 2 + 1], c = bgrid.c, seen = new Set();
        // (a surveyed district is town, though its buildings aren't the map's: the railway's bank filled Shibuya's Hachiko gate)
        if (surveyed.some((q) => x > q[0] && x < q[2] && z > q[1] && z < q[3])) return false;
        // (the ramps of a landmark's bridge keep their masonry, however few houses stand by them)
        if (hung.some((q) => Math.abs((x - q[0]) * q[2] - (z - q[1]) * q[3]) < q[4] + 150 && Math.abs((x - q[0]) * q[3] + (z - q[1]) * q[2]) < q[5])) return false;
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const k of bgrid.near(x + a * c, z + b * c)) seen.add(k);
        return seen.size < 8;
      })();
      const bankRun = (i, sd, e, h) => {
        let out = 1.8 * h + 0.4;
        for (; out > 0.6; out *= 0.7) {
          const o = sd * (e + out), x = pts[i * 2] + nrmAt[i * 2] * o, z = pts[i * 2 + 1] + nrmAt[i * 2 + 1] * o;
          if (EL.clearOf(x, z, fi + ':' + li) && !inside(x, z)) return out;
        }
        return 0;
      };
      const strip = (A, B, u, wind, kv = 4, on = null, span = null) => { // concrete (kv 4; 5 a grass bank; on: a point that has it, span: the stretch up to a point): A, B: (i) → [offset, drop, rise, follows the deck]; wind 1 up, -1 down, 0 both
          const s = pos.length / 3;
          for (let i = 0; i < n; i++) {
            for (const P of [A(i), B(i)]) {
              const x = pts[i * 2] + nrmAt[i * 2] * P[0], z = pts[i * 2 + 1] + nrmAt[i * 2 + 1] * P[0];
              if (P[3]) deck.push(pos.length / 3, LI, i);
              pos.push(x, 0, z); drop.push(P[1]); rise.push(P[2]); rc.push(comp); mg.push(0, 0); uv.push(u, run[i]); geo.push(x / S, z / S); kind.push(kv);
              rd.push(cls, hw, totalLanes, flags); jn.push(1e4, 1e4);
            }
            if (i && (!on || on(i) || on(i - 1)) && (!span || span(i))) {
              const q = s + (i - 1) * 2;
              if (wind >= 0) walk.push(q, q + 2, q + 1, q + 1, q + 2, q + 3);
              if (wind <= 0) walk.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
            }
          }
        };
      // a highway's barriers: a sloped foot, an upright face, a coping, and the outside down over the edge beam; where one
      // begins at a wedge's nose it comes up over 4 m, behind a crash cushion (noses)
      function highwayWalls(LI, wall, r, low, O, X) {
        for (const sd of [1, -1]) {
          const k = sd > 0 ? 0 : 1, w = (i) => wall[i * 2 + k], tall = new Float32Array(n);
          for (let i = 0; i < n; i++) if (w(i)) {
            let t = 1;
            for (const st of [-1, 1]) { let j = i; while (j + st >= 0 && j + st < n && w(j + st) && Math.abs(run[j] - run[i]) < 5) j += st; const q = j + st; if (q >= 0 && q < n && !w(q) && ED[q][4][k]) t = Math.min(t, 0.3 + (0.7 * Math.abs(run[j] - run[i])) / 4); }
            tall[i] = t * Math.max(0, Math.min(1, (r(i) - 0.25) / 0.7));
            for (const st of [-1, 1]) { const q = i + st; if (q >= 0 && q < n && !w(q) && ED[q][4][k]) { const o = O(i, sd) + sd * 1.2, tx = pts[q * 2] - pts[i * 2], tz = pts[q * 2 + 1] - pts[i * 2 + 1], l = Math.hypot(tx, tz) || 1; noses.push([pts[i * 2] + nrmAt[i * 2] * o, pts[i * 2 + 1] + nrmAt[i * 2 + 1] * o, tx / l, tz / l, LI, i]); } }
          }
          const on = (i) => tall[i] > 0, T = (h) => (i) => -h * tall[i], F = T(0.32), H1 = T(0.98), H2 = T(1.06), c = (i, a) => O(i, sd) + (tall[i] ? sd * a : 0);
          strip((i) => [c(i, -0.12), 0, r(i), true], (i) => [c(i, 0.05), F(i), r(i), true], 0.1, 0, 4, on);
          strip((i) => [c(i, 0.05), F(i), r(i), true], (i) => [c(i, 0.11), H1(i), r(i), true], 0.1, 0, 4, on);
          strip((i) => [c(i, 0.11), H1(i), r(i), true], (i) => [c(i, 0.07), H2(i), r(i), true], 0.4, 0, 4, on);
          strip((i) => [c(i, 0.07), H2(i), r(i), true], (i) => [X(i, sd) + (tall[i] ? sd * 0.04 : 0), H2(i), r(i), true], 0.5, 0, 4, on);
          strip((i) => [X(i, sd), H2(i), r(i), true], (i) => (low(i) ? [X(i, sd), GND, 0, false] : [X(i, sd), SLAB, r(i), true]), 0, 0, 4, (i) => !(sd > 0 ? ED[i][1].b : ED[i][1].a));
          if (openGround) {
            const runs = Array.from({ length: n }, (_, i) => (low(i) && !(sd > 0 ? ED[i][1].b : ED[i][1].a) ? bankRun(i, sd, Math.abs(X(i, sd)), r(i)) : 0));
            if (runs.some((q) => q > 0)) strip((i) => [X(i, sd), 0.25, r(i), true], (i) => (runs[i] > 0 ? [X(i, sd) + sd * runs[i], GND, 0, false] : [X(i, sd), 0.25, r(i), true]), 0, 0, 5);
          }
        }
      }
      // a railway's sides: how far its deck or bank goes to meet the track beside it (0: it ends there, with a wall)
      const gap = kd === 1 && EL && isRail(p) && rz ? new Float32Array(n * 2) : null;
      if (gap) for (let i = 0; i < n; i++) for (const c of [0, 1]) { const l = Math.hypot(nrmAt[i * 2], nrmAt[i * 2 + 1]) || 1, s = c ? -1 : 1, t = Math.abs(rz[i]) > 0.05 ? EL.beside(fi + ':' + li, pts[i * 2], pts[i * 2 + 1], (nrmAt[i * 2] / l) * s, (nrmAt[i * 2 + 1] / l) * s, rz[i], rz[i] < -0.3 ? 17 : 9) : 0; gap[i * 2 + c] = t ? Math.max(hw, t / 2 + 0.06) / l : 0; }
      if (gap) lines[LI].gap = gap;
      const gapAt = (i, sd) => (gap ? gap[i * 2 + (sd > 0 ? 0 : 1)] : 0);
      // (where its side stands as a wall down to the ground, and how far out: solid, bankWalls.js)
      const bankAt = (i, c, o) => { (lines[LI].bank ||= new Float32Array(n * 2))[i * 2 + c] = Math.abs(o); };
      function bridgeBody(LI) {
        const deep = kd === 0 && EL.dug(fi + ':' + li), e = hw + 0.35, PAR = 1.0, E = (i, sd) => gapAt(i, sd) || (street ? hw + street[sd > 0 ? 0 : 1].w : e);
        const r = (i) => riseAt(i), low = (i) => r(i) < SLAB + 2.6;
        const wall = new Uint8Array(n * 2), one = Math.sign(p.oneway || 0) || 1; // each point's [+offset side, -offset side]
        for (let i = 0; i < n; i++) {
          const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = pts[b * 2] - pts[a * 2], dz = pts[b * 2 + 1] - pts[a * 2 + 1], l = Math.hypot(dx, dz) || 1;
          // (none past the tile's edge: the next tile has that stretch, and here its neighbours are cut off, some sooner than
          // others, so a wall came up between two halves of one road)
          if (ED) { for (const k of [0, 1]) wall[i * 2 + k] = ED[i][2][k]; continue; }
          if (pts[i * 2] < -2 || pts[i * 2 + 1] < -2 || pts[i * 2] > S + 2 || pts[i * 2 + 1] > S + 2) continue;
          for (const k of [0, 1]) { const o = (k ? -1 : 1) * (hw + 0.2); wall[i * 2 + k] = EL.wallAt(fi + ':' + li, pts[i * 2] + nrmAt[i * 2] * o, pts[i * 2 + 1] + nrmAt[i * 2 + 1] * o, r(i), (dx / l) * one, (dz / l) * one); }
        }
        // (between two roads that run together, a stub of the thin wall left with an opening either end stood in the lanes)
        for (const k of [0, 1]) for (let i = 1; i < n; i++) {
          if (wall[i * 2 + k] !== 2 || wall[i * 2 - 2 + k]) continue;
          let j = i, len = 0;
          while (j < n && wall[j * 2 + k] === 2) { j++; if (j < n) len += Math.hypot(pts[j * 2] - pts[j * 2 - 2], pts[j * 2 + 1] - pts[j * 2 - 1]); }
          if (j < n && !wall[j * 2 + k] && len < 26) for (let q = i; q < j; q++) wall[q * 2 + k] = 0;
          i = j;
        }
        if (gap) for (let i = 0; i < n * 2; i++) wall[i] = gap[i] ? 0 : 1;
        if (street) for (let i = 0; i < n; i++) for (const k of [0, 1]) { if (street[k].open || !street[k].ok[i]) wall[i * 2 + k] = 0; else if (deep && pts[i * 2] > -2 && pts[i * 2 + 1] > -2 && pts[i * 2] < S + 2 && pts[i * 2 + 1] < S + 2) wall[i * 2 + k] = 1; }
        lines[LI].wall = wall; if (deep) lines[LI].over = true;
        if (!deep) for (let i = 0; i < n; i++) for (const c of [0, 1]) if (low(i) && r(i) > 0.3 && !gapAt(i, c ? -1 : 1) && !(ED && (c ? ED[i][1].a : ED[i][1].b)) && !street?.[c].open) bankAt(i, c, ED ? (c ? ED[i][1].lo : ED[i][1].hi) : E(i, c ? -1 : 1)); // (walled in down to the ground)
        // how far across its edge is, and the deck's own rim outside that (none where another road's deck goes on)
        const O = (i, sd) => (ED ? (sd > 0 ? ED[i][1].hi : ED[i][1].lo) : sd * hw), X = (i, sd) => O(i, sd) + (ED && (sd > 0 ? ED[i][1].b : ED[i][1].a) ? 0 : sd * 0.35);
        if (ED) highwayWalls(LI, wall, r, low, O, X);
        else for (const sd of [1, -1]) {
          if (street) { // a coping under the railing, and the deck's edge
            if (street[sd > 0 ? 0 : 1].open) continue;
            const o = E(0, sd), top = (i) => (wall[i * 2 + (sd > 0 ? 0 : 1)] ? -0.3 : 0);
            strip((i) => [sd * o, top(i), r(i), true], (i) => (low(i) && !deep ? [sd * o, GND, 0, false] : [sd * o, SLAB, r(i), true]), 0, 0);
            strip((i) => [sd * (o - 0.3), top(i), r(i), true], (i) => [sd * (o - 0.3), 0, r(i), true], 0, 0);
            strip((i) => [sd > 0 ? o : -o + 0.3, top(i), r(i), true], (i) => [sd > 0 ? o - 0.3 : -o, top(i), r(i), true], 0.5, 1);
            continue;
          }
          const par = (i) => (wall[i * 2 + (sd > 0 ? 0 : 1)] ? -PAR * (deep ? 1 : Math.max(0, Math.min(1, (r(i) - 0.25) / 0.7))) : 0); // (it tapers down where the road comes down to the street)
          strip((i) => [sd * E(i, sd), par(i), r(i), true], (i) => (gapAt(i, sd) ? [sd * E(i, sd), 0.06, r(i), true] : low(i) ? [sd * e, GND, 0, false] : [sd * e, SLAB, r(i), true]), 0, 0); // outer face
          strip((i) => [sd * hw, par(i), r(i), true], (i) => [sd * (gapAt(i, sd) || hw), gapAt(i, sd) ? 0.06 : 0, r(i), true], 0, 0); // the parapet's inner face (or the deck between two tracks)
          if (gap && gap.some((v) => v)) strip((i) => [sd * hw, 0.03, r(i), true], (i) => [sd * (gapAt(i, sd) || hw), 0.03, r(i), true], 0, 0, 1); // (its ballast)
          strip((i) => [sd > 0 ? E(i, 1) : -hw, par(i) + (gapAt(i, sd) ? 0.07 : 0), r(i), true], (i) => [sd > 0 ? hw : -E(i, -1), par(i) + (gapAt(i, sd) ? 0.07 : 0), r(i), true], 0.5, 1); // its top
          // out in the open, the low ends (on fill) on banks down to the ground in front of that wall
          if (openGround) {
            const runs = Array.from({ length: n }, (_, i) => (low(i) && !gapAt(i, sd) ? bankRun(i, sd, e, r(i)) : 0));
            if (runs.some((q) => q > 0)) strip((i) => [sd * e, 0.25, r(i), true], (i) => (runs[i] > 0 ? [sd * (e + runs[i]), GND, 0, false] : [sd * e, 0.25, r(i), true]), 0, 0, 5);
          }
        }
        strip((i) => [ED ? X(i, 1) : E(i, 1), SLAB, r(i), true], (i) => [ED ? X(i, -1) : -E(i, -1), SLAB, r(i), true], 1, -1); // the underside
        // columns
        for (let d = 14; d < total - 14; d += 28) {
          let i = 1; while (i < n - 1 && run[i] < d) i++;
          const t = (d - run[i - 1]) / Math.max(1e-3, run[i] - run[i - 1]), h = rp(d);
          if (h < SLAB + 3.5) continue;
          const cx = pts[i * 2 - 2] + (pts[i * 2] - pts[i * 2 - 2]) * t, cz = pts[i * 2 - 1] + (pts[i * 2 + 1] - pts[i * 2 - 1]) * t;
          let dx = pts[i * 2] - pts[i * 2 - 2], dz = pts[i * 2 + 1] - pts[i * 2 - 1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
          const pi = t < 0.5 ? i - 1 : i, half = 0.8;
          // (a landmark's towers, cables and arches carry it)
          if (hung.some((q) => { const y = (cx - q[0]) * q[2] - (cz - q[1]) * q[3]; return y > q[7] && y < q[8] && Math.abs((cx - q[0]) * q[3] + (cz - q[1]) * q[2]) < q[5]; })) continue;
          // a block of the structure on its own four corners (plan), from under the deck's slab down to drop t1 (hung from the deck), or to the ground
          const block = (Q, t1, down) => {
            const s = pos.length / 3;
            for (const [X, Z] of Q) {
              deck.push(pos.length / 3, LI, pi); if (down) deck.push(pos.length / 3 + 1, LI, pi);
              pos.push(X, 0, Z, X, 0, Z); drop.push(SLAB, t1); rise.push(h, down ? h : 0); rc.push(comp, comp); mg.push(0, 0, 0, 0); uv.push(2, 0, 2, h);
              geo.push(X / S, Z / S, X / S, Z / S); kind.push(4, 4); rd.push(cls, hw, totalLanes, flags, cls, hw, totalLanes, flags); jn.push(1e4, 1e4, 1e4, 1e4);
            }
            for (let c = 0; c < 4; c++) { const q = s + c * 2, w = s + ((c + 1) % 4) * 2; walk.push(q, w, q + 1, q + 1, w, w + 1, q, q + 1, w, q + 1, w + 1, w); }
            if (down) for (const e of [0, 1]) walk.push(s + e, s + 2 + e, s + 4 + e, s + e, s + 4 + e, s + 6 + e, s + e, s + 4 + e, s + 2 + e, s + e, s + 6 + e, s + 4 + e);
          };
          const free = (x, z) => EL.clearOf(x, z, fi + ':' + li) && !inside(x, z) && !onTrack(x, z, half + 1.6);
          const column = (x, z, half) => {
            piers.push(x, z, half, LI, pi);
            block([0, 1, 2, 3].map((c) => { const a = (c / 4) * Math.PI * 2 + Math.PI / 4; return [x + Math.cos(a) * half * Math.SQRT2, z + Math.sin(a) * half * Math.SQRT2]; }), GND, false);
          };
          let stood = false;
          for (const o of hw >= 5.5 ? [-hw * 0.55, hw * 0.55] : [0]) {
            const x = cx - dz * o, z = cz + dx * o;
            if (free(x, z)) { column(x, z, half); stood = true; }
          }
          // over a street with no room for one under the deck (the L down Lake Street, a line over an avenue): a frame
          // astride the road, a column at each kerb and a beam across under the deck. One frame for tracks side by side
          // (not for a road that shares its deck with a tramway: the frame stood out beside the bridge, in the river)
          if (!stood && (kd === 1 || !EL.byDeck(cx, cz, fi + ':' + li)) && !piers.some((v, q) => q % 5 === 0 && Math.hypot(v - cx, piers[q + 1] - cz) < 14)) {
            const foot = [1, -1].map((sd) => { for (let o = 1.5; o < 14; o += 0.5) if (free(cx - dz * o * sd, cz + dx * o * sd)) return o * sd; return null; });
            if (foot[0] != null && foot[1] != null && cx > 0 && cz > 0 && cx < S && cz < S) {
              for (const o of foot) column(cx - dz * o, cz + dx * o, 0.5); // (slim ones: they stand on the pavement)
              const q = (o, e) => [cx - dz * o + dx * e, cz + dx * o + dz * e], u = foot[0] + 0.6, v = foot[1] - 0.6;
              block([q(u, 0.45), q(u, -0.45), q(v, -0.45), q(v, 0.45)], SLAB + 1.1, true);
            }
          }
        }
      }
      let own = null, street = null;
      if (kd === 2 && !bridge && !(up > 0.15)) {
        own = PW || { hw, from: 0, to: 0, id: walkWays.length };
        if (!PW) walkWays.push(own);
        own.from = kind.length;
      }
      const roadS = ribbon(hw, -hw, kd, idx, [0, 1]);
      // A STREET'S BRIDGE IN TOWN: its two halves are one deck, level and open between them; along the outside a pavement
      // (as far out as the bridge is mapped) and a low railing (railBridges.js), no wall
      if (kd === 0 && bridge && dense && cls >= 2 && cls <= 6 && rz && !p.ramp) street = [1, -1].map((sd) => {
        const G = [], W = []; let inA = false;
        for (const u of [0.1, 0.3, 0.5, 0.7, 0.9]) {
          const q = pointAt(pts, run, u * total), x = q.x + q.nx * sd * hw, z = q.z + q.nz * sd * hw, g = EL.half(fi + ':' + li, x, z, rp(u * total), -q.nz, q.nx);
          if (g != null) G.push(g);
          const A = areaAt(areas, q.x, q.z); if (!A) continue;
          inA = true; let o = 0; while (o < 12 && inPoly(x + q.nx * sd * o, z + q.nz * sd * o, A[0])) o += 0.25; W.push(o);
        }
        const mid = (a) => a.sort((p, q) => p - q)[a.length >> 1];
        if (G.length >= 3) return { open: true, w: mid(G) / 2 + 0.05 };
        if (cls === 6) return { open: inA, w: inA ? 0 : 0.35 }; // (an alley; inside a mapped bridge its deck goes on)
        return { open: false, w: W.length ? Math.max(1.5, Math.min(9, mid(W))) : cls <= 3 ? 3 : 2.2 };
      });
      if (street) {
        for (const [k2, sd] of [[0, 1], [1, -1]]) { // (no pavement or railing across the mouth of a street that joins it)
          const q = street[k2]; q.ok = Array.from({ length: n }, (_, i) => q.open || ![0.4, Math.max(0.5, q.w - 0.2)].some((o) => EL.onRoad(pts[i * 2] + nrmAt[i * 2] * sd * (hw + o), pts[i * 2 + 1] + nrmAt[i * 2 + 1] * sd * (hw + o))));
        }
        const whole = pieces.slice(), only = (ok, f) => { pieces.length = 0; for (const pc of whole) for (let i = pc.i0; i <= pc.i1; i++) { if (!ok[i]) continue; let j = i; while (j < pc.i1 && ok[j + 1]) j++; if (j > i) pieces.push({ ...pc, i0: i, i1: j }); i = j; } f(); pieces.length = 0; pieces.push(...whole); };
        const onDeck = (from) => { for (let v = from; v < pos.length / 3;) for (const pc of pieces) for (let i = pc.i0; i <= pc.i1; i++) { deck.push(v++, LI, i); deck.push(v++, LI, i); } };
        for (const [k2, sd] of [[0, 1], [1, -1]]) {
          const { open, w } = street[k2], from = pos.length / 3; if (w < 0.1) continue;
          only(street[k2].ok, () => {
          if (open) ribbon(sd > 0 ? hw + w : -hw, sd > 0 ? hw : -hw - w, 0, idx, [0.12, 0.12]);
          else if (w > 1) { ribbon(sd > 0 ? hw + w : -hw, sd > 0 ? hw : -hw - w, 3, walk, sd > 0 ? [w, 0] : [0, w], rdrop - KERB); face(sd * hw, () => rdrop - KERB, rdrop, walk, 0); }
          onDeck(from);
          });
        }
        lines[LI].street = street;
      }
      if ((bridge || (raised && !walked)) && rz && !pv) { // (a tram over a road's bridge has that bridge's deck)
        for (let i = 0; i < n * 2; i++) deck.push(c0 + i, LI, i >> 1);
        if (!p.house) bridgeBody(LI); // (house: on a building's own floor, tunnelRamps.js upInHouse)
      }
      if (dug) for (const sd of [1, -1]) { // the cutting: its floor, its wall up to the street, and that wall's parapet
        const in_ = (i) => rz[i] < -0.05, w = (i, q = 0) => sd * (gapAt(i, sd) || hw + (in_(i) ? 1 + q : 0)); // (railCuts.js leaves the ground out just as wide)
        const par = (i) => { if (gapAt(i, sd) || !in_(i)) return 0; const x = pts[i * 2] + nrmAt[i * 2] * w(i), z = pts[i * 2 + 1] + nrmAt[i * 2 + 1] * w(i); return EL.onStreet(x, z) ? 0.12 : -0.35 * Math.min(1, -rz[i]); };
        const P = Array.from({ length: n }, (_, i) => par(i)); (lines[LI].para ||= new Uint8Array(n * 2)); P.forEach((v, i) => { lines[LI].para[i * 2 + (sd > 0 ? 0 : 1)] = v < -0.1 ? 1 : 0; });
        const up1 = (i) => !gapAt(i, sd) && in_(i);
        strip((i) => [sd * hw, 0.05, riseAt(i), true], (i) => (in_(i) ? [w(i), 0.08, riseAt(i), true] : [sd * hw, 0.05, riseAt(i), true]), 0, 0, 1);
        strip((i) => [w(i), 0.08, riseAt(i), true], (i) => (up1(i) ? [w(i), P[i], 0, false] : [w(i), 0.08, riseAt(i), true]), 0, 0);
        strip((i) => (up1(i) ? [w(i), P[i], 0, false] : [w(i), 0.08, riseAt(i), true]), (i) => (up1(i) ? [w(i, 0.3), P[i], 0, false] : [w(i), 0.08, riseAt(i), true]), 0.5, 0);
        strip((i) => (up1(i) ? [w(i, 0.3), P[i], 0, false] : [w(i), 0.08, riseAt(i), true]), (i) => (up1(i) ? [w(i, 0.3), GND, 0, false] : [w(i), 0.08, riseAt(i), true]), 0, 0);
        strip((i) => [w(i), 0.08, riseAt(i), true], (i) => [w(i), gapAt(i, sd) ? 1.4 : 0.08, riseAt(i), true], 0, 0); // (the next track's floor can lie a little lower: no slit between the two)
        { // (where the floor over to the next track ends, as one comes up sooner than the other: a wall along the tongue of ground between them)
          const ends = (i) => !gapAt(i, sd) !== !gapAt(i - 1, sd) && (in_(i) || in_(i - 1)), at = (i, q, d) => [w(i) + sd * q, d, rz[i] < 0 ? 0 : riseAt(i), rz[i] >= 0];
          strip((i) => [w(i), 0.08, riseAt(i), true], (i) => at(i, 0, -0.06), 0, 0, 4, null, ends);
          strip((i) => at(i, 0, -0.06), (i) => at(i, 0.45, -0.06), 0.5, 0, 4, null, ends);
          strip((i) => [w(i) - sd * 0.1, 1.38, riseAt(i), true], (i) => [w(i) + sd * (gapAt(i, sd) ? 2 : 0.6), 1.38, riseAt(i), true], 0, 0, 1, null, (i) => (gapAt(i, sd) || gapAt(i - 1, sd)) && (in_(i) || in_(i - 1))); // (and ballast under the seam: the ground is left out by a grid of 1.5 m, not to the line)
        }
      }
      if (gap && !bridge && up > 0.15 && !dug) for (const sd of [1, -1]) strip((i) => [sd * hw, 0.03, riseAt(i), true], (i) => [sd * (gapAt(i, sd) || hw), 0.03, riseAt(i), true], 0, 0, 1); // (ballast from track to track on a bank)
      const under = (i) => gate.some(([a, b]) => run[i] > a - 0.02 && run[i] < b + 0.02);
      if (gate.length && rz) {
        strip((i) => (under(i) ? [hw, SLAB, riseAt(i), true] : [0, SLAB, riseAt(i), true]), (i) => (under(i) ? [-hw, SLAB, riseAt(i), true] : [0, SLAB, riseAt(i), true]), 1, -1); // the underside
        for (let i = 0; i < n; i++) if (!under(i) && (under(i - 1) || under(i + 1))) { // the bank's end walls
          const s = pos.length / 3, e = [gapAt(i, 1) || hw, -(gapAt(i, -1) || hw)];
          for (const o of e) for (const top of [1, 0]) { const x = pts[i * 2] + nrmAt[i * 2] * o, z = pts[i * 2 + 1] + nrmAt[i * 2 + 1] * o; if (top) deck.push(pos.length / 3, LI, i); pos.push(x, 0, z); drop.push(top ? 0.06 : GND); rise.push(top ? riseAt(i) : 0); rc.push(comp); mg.push(0, 0); uv.push(o < 0 ? 0 : 2 * hw, top ? riseAt(i) : 0); geo.push(x / S, z / S); kind.push(4); rd.push(cls, hw, totalLanes, flags); jn.push(1e4, 1e4); }
          walk.push(s, s + 1, s + 2, s + 2, s + 1, s + 3, s, s + 2, s + 1, s + 2, s + 3, s + 1);
        }
      }
      if (!bridge && !(raised && !walked && rz) && up > 0.15 && !walked && !pv) { // a road climbing to a deck: retaining walls down to the ground, or out in the open its banks
        for (const sd of [1, -1]) {
          const O = (i) => (ED ? (sd > 0 ? ED[i][1].hi : ED[i][1].lo) : sd * hw), on = ED ? (i) => !(sd > 0 ? ED[i][1].b : ED[i][1].a) : null;
          for (let i = 0; i < n; i++) if (riseAt(i) > 0.3 && !gapAt(i, sd) && !under(i) && (!on || on(i))) bankAt(i, sd > 0 ? 0 : 1, O(i));
          if (openGround) {
            const runs = Array.from({ length: n }, (_, i) => (gapAt(i, sd) || under(i) ? 0 : bankRun(i, sd, Math.abs(O(i)), riseAt(i))));
            if (ED) strip((i) => [O(i), 0, riseAt(i), false], (i) => [O(i) + sd * runs[i], GND, 0, false], 0, 0, runs.some((r) => r > 0) ? 5 : 4, on);
            else strip((i) => [sd * hw, 0, riseAt(i), false], (i) => (gapAt(i, sd) ? [sd * gapAt(i, sd), 0.06, riseAt(i), false] : under(i) ? [sd * hw, SLAB, riseAt(i), true] : [sd * (hw + runs[i]), GND, 0, false]), 0, 0, runs.some((r) => r > 0) ? 5 : 4);
          } else if (ED) strip((i) => [O(i), 0, riseAt(i), false], (i) => [O(i), GND, 0, false], 0, 0, 4, on);
          else strip((i) => [sd * hw, 0, riseAt(i), false], (i) => (gapAt(i, sd) ? [sd * gapAt(i, sd), 0.06, riseAt(i), false] : under(i) ? [sd * hw, SLAB, riseAt(i), true] : [sd * hw, GND, 0, false]), 0, 0);
        }
      }
      // sidewalks both sides of city streets (u = metres out from the kerb), raised KERB above the road behind a kerb
      // face, and dropped to road level where the street meets a junction (the crossing; the corner pavement disc and
      // the cross street's carriageway are down there too, and the road draws over the pavement where they overlap),
      // and wherever another road runs across it (a side street's mouth, a road merging in at a shallow angle)
      const lift = (side) => (pc, i) => {
        if (prof && prof[i][side]) return 0.06;
        const [d0, d1] = jnAt(pc, i), dj = Math.min(d0, d1);
        const k2 = Math.min(1, Math.max(0, (dj - KERB_DROP[0]) / (KERB_DROP[1] - KERB_DROP[0])));
        return 0.06 + (rdrop - KERB - 0.06) * k2; // the old 6 cm below the road (the road wins) up to KERB above it
      };
      if (walked) {
        const lp = lift(2), lm = lift(3), v0 = pos.length / 3;
        const paveP = ribbon(hw + sw, hw, 3, walk, [sw, 0], lp), paveM = ribbon(-hw, -hw - sw, 3, walk, [0, sw], lm);
        if (!bridge && !(up > 0.15)) { kerbKit(1, roadS, paveP); kerbKit(-1, roadS, paveM); }
        // the kerb faces: road level up to the pavement along the inner edge, and the outer edge down to the ground
        face(hw, lp, rdrop, walk, 0); face(-hw, lm, rdrop, walk, 0);
        if (up > 0.15) { // raised: a retaining wall
          const pcOf = (i) => pieces.find((pc) => i >= pc.i0 && i <= pc.i1);
          for (const sd of [1, -1]) strip((i) => [sd * (hw + sw), (sd > 0 ? lp : lm)(pcOf(i), i), riseAt(i), false], (i) => [sd * (hw + sw), GND, 0, false], 0, 0);
        } else {
          // the back of the pavement slopes down into the ground over BACK metres (the paved ground behind it carries
          // on from there), instead of standing as a slab on the ground with a wall face at its edge
          face(hw + sw, lp, SKIRT_DEEP, walk, sw, 3, BACK); face(-hw - sw, lm, SKIRT_DEEP, walk, sw, 3, BACK);
        }
        if (roomBy && !bridge) { // (no farther out than the cutting's wall)
          const at = new Map(run.map((d, i) => [d, i])), room = new Float32Array(n * 2); let any = false;
          for (let i = 0; i < n; i++) { const l = Math.hypot(nrmAt[i * 2], nrmAt[i * 2 + 1]) || 1; for (const c of [0, 1]) { const sd = (c ? -1 : 1) / l; room[i * 2 + c] = roomBy(pts[i * 2], pts[i * 2 + 1], nrmAt[i * 2] * sd, nrmAt[i * 2 + 1] * sd, hw, sw + BACK); any ||= room[i * 2 + c] < sw + BACK; } }
          if (any) { lines[LI].room = room;
            for (let v = v0; v < pos.length / 3; v++) { const i = at.get(uv.a[v * 2 + 1]); if (i === undefined) continue;
              const nx = nrmAt[i * 2], nz = nrmAt[i * 2 + 1], w = ((pos.a[v * 3] - pts[i * 2]) * nx + (pos.a[v * 3 + 2] - pts[i * 2 + 1]) * nz) / (nx * nx + nz * nz || 1), m = room[i * 2 + (w > 0 ? 0 : 1)]; if (Math.abs(w) <= hw + m + 0.001) continue;
              const o = Math.sign(w) * (hw + m), x = pts[i * 2] + nx * o, z = pts[i * 2 + 1] + nz * o; pos.a[v * 3] = x; pos.a[v * 3 + 2] = z; geo.a[v * 2] = x / S; geo.a[v * 2 + 1] = z / S; uv.a[v * 2] = m; } }
        }
      } else if (!bridge && !(up > 0.15)) {
        // a road, path or track with no pavement: its edges go down into the ground (a kerb of concrete for a road),
        // so it lies on the land instead of floating as a thin sheet over every dip between its vertices
        const tp = kd === 0 ? rdrop : 0.035;
        // (a path's edges slope away in its own paving: cut straight down it lay on the ground like a plank)
        if (ED) for (const sd of [1, -1]) { const O = (i) => (sd > 0 ? ED[i][1].hi : ED[i][1].lo); strip((i) => [O(i), tp, 0, false], (i) => [O(i) + sd * 0.25, SKIRT_DEEP, 0, false], 0, 0, 4, (i) => !(sd > 0 ? ED[i][1].b : ED[i][1].a)); }
        else for (const w of [hw, -hw]) if (kd === 2) face(w, () => tp, SKIRT_DEEP, walk, w > 0 ? 0 : 1, 2, PATH_EDGE, 0); else face(w, () => tp, SKIRT_DEEP, walk, 0, kd === 0 ? 4 : 3, kd === 0 ? 0.25 : 0);
      }
      // where the line just stops (a footpath ending in a park, a dead-end street and its pavements: no other road or
      // path meets its last node), its end slopes down into the ground like its sides, instead of ending as an open
      // slab edge a step up off the grass that you (and the crowd) can't walk off. Not where the tile cuts it (it runs
      // on in the next tile), nor on a deck
      if (!bridge && !(up > 0.15)) for (const e of [0, n - 1]) {
        if (pv && pv[e]) continue;
        const L0 = e ? line[line.length - 1] : line[0];
        if ((deg.get(key(L0.x, L0.y)) || 0) > 1) continue;
        const ex = pts[e * 2], ez = pts[e * 2 + 1];
        if (ex < 1 || ez < 1 || ex > S - 1 || ez > S - 1) continue;
        const o = e ? e - 1 : 1, tl = Math.hypot(ex - pts[o * 2], ez - pts[o * 2 + 1]) || 1, tx = (ex - pts[o * 2]) / tl, tz = (ez - pts[o * 2 + 1]) / tl;
        const nx = nrmAt[e * 2], nz = nrmAt[e * 2 + 1], pc = pieces.find((q) => e >= q.i0 && e <= q.i1), [d0, d1] = jnAt(pc, e);
        // (e0, e1: how far the slope along its side at w0 / w1 reaches out, 0 none: the end's slope is flared to meet it)
        const cap = (w0, w1, top, kv, len, e0 = 0, e1 = 0) => {
          const s0 = pos.length / 3;
          apron.push(s0 + 2, s0, s0 + 2, s0 + 3, s0 + 1, s0 + 2, s0 + 4, s0, s0 + 2, s0 + 5, s0 + 1, s0 + 3);
          for (const [w, out] of [[w0, 0], [w1, 0], [w0 - e0, len], [w1 + e1, len], [w0 - e0, 0], [w1 + e1, 0]]) {
            const x = ex + nx * w + tx * out, z = ez + nz * w + tz * out;
            pos.push(x, 0, z); drop.push(out || w < w0 || w > w1 ? SKIRT_DEEP : top); rise.push(0); rc.push(comp); mg.push(0, 0);
            uv.push(kv === 2 ? (w < 0 ? 1 : 0) : Math.abs(w), run[e] + (e ? out : -out)); geo.push(x / S, z / S); kind.push(kv);
            rd.push(cls, hw, totalLanes, flags); jn.push(d0, d1);
          }
          walk.push(s0, s0 + 1, s0 + 2, s0 + 1, s0 + 3, s0 + 2, s0, s0 + 2, s0 + 1, s0 + 1, s0 + 2, s0 + 3);
          if (e0) walk.push(s0, s0 + 2, s0 + 4, s0, s0 + 4, s0 + 2);
          if (e1) walk.push(s0 + 1, s0 + 3, s0 + 5, s0 + 1, s0 + 5, s0 + 3);
        };
        if (walked) {
          cap(-hw, hw, rdrop, kd, 1.6);
          cap(hw, hw + sw, lift(2)(pc, e), 3, 1.6, 0, BACK); cap(-hw - sw, -hw, lift(3)(pc, e), 3, 1.6, BACK, 0);
        } else if (kd === 2) cap(-hw, hw, 0.035, 2, 1.0, PATH_EDGE, PATH_EDGE);
        else cap(-hw, hw, kd === 0 ? rdrop : 0.035, kd === 0 ? kd : 3, kd === 0 ? 1.6 : 1.0);
      }
      if (own) own.to = kind.length;
      lines[LI].v1 = pos.length / 3;
      if (C) Object.assign(C, { pts, run, total, rawS, walked, rdv: [cls, hw, totalLanes, flags] });
      // remember the junctions this carriageway meets (ends on a shared node, or passes through one)
      if (kd === 0) for (let i = 0; i < line.length; i++) {
        const kk = key(line[i].x, line[i].y), dg = deg.get(kk) || 0;
        if (dg < ((i === 0 || i === line.length - 1) ? 2 : 3)) continue;
        let J = nodes.get(kk);
        if (!J) nodes.set(kk, (J = { x: line[i].x * k, z: line[i].y * k, hw: 0, sw: 0, cls, lanes: totalLanes, flags, bridge: false }));
        if (hw > J.hw) { J.hw = hw; J.cls = cls; J.lanes = totalLanes; J.flags = flags; }
        const tight = lines[LI].room; let fit = sw; if (tight) for (let j = 0; j < n; j++) if (Math.hypot(pts[j * 2] - line[i].x * k, pts[j * 2 + 1] - line[i].y * k) < 16) fit = Math.min(fit, tight[j * 2], tight[j * 2 + 1]);
        if (walked && !cutAt.has(kk) && fit > 0.5) J.sw = Math.max(J.sw, hw + fit); // (a pavement round its corners lay right across the way down)
        J.bridge ||= (EL?.nodeH.get('0:' + kk) || 0) > 0.05; // up on a deck: no fill on the street
      }
      // street props along the line: lamps (or utility poles carrying wires, in Asia and the Americas), trees
      if (kd !== 0 || cls > 6 || bridge) continue;
      // a road climbing onto a bridge: no street furniture along the climb (it would stand in the embankment)
      if (up > 0.15 && region.wired && cls >= 4 && cls <= 6) continue; // (pole wires)
      const i0 = items.length;
      // nothing stands in another road where it crosses or joins this one (a side street's mouth)
      const blocked = (x, z) => inside(x, z) || (C && onRoad(x, z, C)) || onTrack(x, z);
      // (a tree wants room round its trunk: against a wall it grew through the corner of the house)
      const noTree = (x, z) => { if (blocked(x, z)) return true; for (let q = 0; q < 8; q++) if (inside(x + Math.cos(q * 0.785) * 1.3, z + Math.sin(q * 0.785) * 1.3)) return true; return false; };
      const endJ = (e) => jx.find((J) => J.s === (e ? total : 0));
      const polesHere = region.wired && cls >= 4 && cls <= 6;
      const lampHere = (dense && cls <= 5) || cls <= 2;
      const off = hw + (city ? 0.55 : 1.2);
      const at = (d, side) => {
        let i = 1; while (i < n - 1 && run[i] < d) i++;
        const t = (d - run[i - 1]) / Math.max(1e-3, run[i] - run[i - 1]);
        const x = pts[i * 2 - 2] + (pts[i * 2] - pts[i * 2 - 2]) * t, z = pts[i * 2 - 1] + (pts[i * 2 + 1] - pts[i * 2 - 1]) * t;
        let dx = pts[i * 2] - pts[i * 2 - 2], dz = pts[i * 2 + 1] - pts[i * 2 - 1]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
        return { x: x - dz * side, z: z + dx * side, dx, dz, nx: -dz * side, nz: dx * side };
      };
      // a single cable from the pole at P, through Q, on to the first house wall behind it (under its eaves). None within
      // reach: no cable (it was tied to where a wall ought to be, and over a yard or a car park it ended in mid-air)
      const span = (P, Q, y0, y1) => {
        const dx = Q.x - P.x, dz = Q.z - P.z, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L;
        for (let e = Math.max(0.5, L - 3); e < L + 9; e += 0.4) {
          const x = P.x + ux * e, z = P.z + uz * e;
          for (const i of bgrid.near(x, z)) {
            const o = outlines[i];
            if (x <= o.x0 || x >= o.x1 || z <= o.z0 || z >= o.z1 || !inPoly(x, z, o.P)) continue;
            if (o.h > 3.6) spans.push(P.x, y0, P.z, x, Math.min(y1, o.h - 0.5), z);
            return;
          }
        }
      };
      if (polesHere || lampHere) {
        let prev = null;
        for (let d = 16, kk = 0; d < total - 4; d += 32, kk++) {
          // poles stay on one side (wires run pole to pole); lamps alternate. The road shader draws matching light pools.
          const side = polesHere ? 1 : kk % 2 ? 1 : -1;
          const P = at(d, side * off);
          if (blocked(P.x, P.z) || djAt(d) < 8) { prev = null; continue; }
          items.push(polesHere ? 3 : 2, P.x, P.z, Math.atan2(-P.nx, -P.nz), 1, R());
          if (polesHere) {
            if (prev) wires.push(prev.x, prev.z, P.x, P.z);
            prev = P;
            const far = hw + (city ? sw : 2) + 0.4; // the far side: building faces across the street
            const n2 = 1 + (R() < 0.5 ? 1 : 0);
            for (let q = 0; q < n2; q++) {
              if (R() < 0.6) span(P, at(Math.min(total - 1, Math.max(1, d + (R() - 0.5) * 14)), -side * far), 8.9 - q * 0.5, 5.2 + R() * 2.4);
            }
            if (R() < 0.75) span(P, at(Math.min(total - 1, Math.max(1, d + (R() - 0.5) * 10)), side * (off + 2.2)), 8.6, 4.6 + R() * 2);
          }
        }
      }
      // the height of this street's pavement d metres along it (above the terrain, as the shopfront clutter's lift):
      // raised behind the kerb, down at road level by a junction (props standing on it use this, not a constant)
      const paveLift = (d) => {
        if (!walked) return 0.29;
        return 0.29 + (KERB + 0.06 - rdrop) * Math.min(1, Math.max(0, (djAt(d) - KERB_DROP[0]) / (KERB_DROP[1] - KERB_DROP[0])));
      };
      // bollards on the corner kerbs where the pavement drops for a crossing (steel posts that keep cars off the
      // corner): one each side at the top of the ramp, most often in East Asia
      if (walked && R() < (region.asia ? 0.85 : region.americas ? 0.45 : 0.6)) {
        for (const J of jx) for (const sg of [1, -1]) {
          const d = J.s + sg * (KERB_DROP[1] + 0.4 + (sg > 0 ? J.cF : J.cB) - 5);
          if (d < 1 || d > total - 1) continue;
          for (const side of [1, -1]) {
            const P = at(d, side * (hw + 0.4));
            if (!blocked(P.x, P.z)) items.push(18, P.x, P.z, Math.atan2(-P.nx, -P.nz), paveLift(d), R());
          }
        }
      }
      // traffic signals where this street meets a junction: on the kerb on the traffic's side, the arm out over the
      // lanes and the lamps facing the drivers coming in
      if (city && cls <= 5 && total > 30) {
        for (const end of [1, 0]) {
          const J = endJ(end);
          if (!J || R() > 0.8) continue;
          const d = end ? total - hw - 6 - (J.cB - 5) : hw + 6 + (J.cF - 5);
          const side = (region.lht ? -1 : 1) * (end ? 1 : -1);
          const P = at(d, side * (hw + 0.6));
          if (blocked(P.x, P.z)) continue;
          const fx = end ? -P.dx : P.dx, fz = end ? -P.dz : P.dz; // the lamps face the incoming traffic
          const rot = Math.atan2(fx, fz);
          const ax = Math.cos(rot), az = -Math.sin(rot); // where the model's arm (+x) points
          items.push(ax * -P.nx + az * -P.nz > 0 ? 14 : 15, P.x, P.z, rot, paveLift(d), R());
        }
      }
      // fire hydrants on American kerbs
      if (region.americas && kd === 0 && cls >= 2 && cls <= 6 && !bridge) {
        for (let d = 20; d < total - 10; d += 45 + R() * 30) {
          const P = at(d, (R() < 0.5 ? 1 : -1) * (hw + (city ? 0.55 : 0.9)));
          if (!blocked(P.x, P.z)) items.push(12, P.x, P.z, R() * 6.28, city ? paveLift(d) : 0, R());
        }
      }
      // now and then a stretch of roadworks: a striped barrier on the kerb and a line of cones down the lane edge
      if (city && cls >= 3 && total > 60 && R() < 0.07) {
        const d = 20 + R() * (total - 40), side = R() < 0.5 ? 1 : -1;
        const B = at(d, side * (hw + 0.5));
        if (!blocked(B.x, B.z)) items.push(9, B.x, B.z, Math.atan2(B.dx, B.dz) + Math.PI / 2, paveLift(d), R());
        for (let c = -2; c <= 2; c++) { const C = at(d + c * 2.2, side * (hw - 0.5)); items.push(8, C.x, C.z, R() * 6.28, 0.35, R()); }
      }
      // street trees. European boulevards and avenues get the regular double alignment of big plane trees (Paris,
      // Barcelona, Berlin); other leafy streets a looser scatter; wired Asian streets potted shrubs and planters
      const edge = city ? hw + sw - 0.9 : hw + 2.6;
      const clear = (d) => !(djAt(d) < 12 || Math.abs(((d - 16) % 32 + 32) % 32) < 2.5);
      if (region.eu && cls >= 1 && cls <= 4 && !bridge) {
        const step = cls <= 2 ? 8 : 9.5;
        for (let d = 6; d < total - 6; d += step) {
          if (!clear(d)) continue;
          for (const side of cls <= 3 || R() < 0.6 ? [1, -1] : [R() < 0.5 ? 1 : -1]) {
            let P = at(d, side * edge);
            if (city && noTree(P.x, P.z)) P = at(d, side * (hw + 0.9)); // (by the kerb, where the houses stand close)
            if (!noTree(P.x, P.z)) items.push(0, P.x, P.z, R() * 6.28, 1.25 + R() * 0.3, 0.35 + R() * 0.3);
          }
        }
      } else if (cls >= 2 && cls <= 6 && !polesHere) {
        for (let d = 7; d < total - 7; d += 10) {
          if (R() > (dense ? 0.6 : 0.45) || !clear(d)) continue;
          const side = R() < 0.5 ? 1 : -1;
          let P = at(d, side * edge);
          if (city && noTree(P.x, P.z)) P = at(d, side * (hw + 0.9));
          if (noTree(P.x, P.z)) continue;
          items.push(0, P.x, P.z, R() * 6.28, 0.8 + R() * 0.5, R());
          if (city && R() < 0.5) { const Q = at(Math.min(total - 1, d + 1.6), side * edge); if (!blocked(Q.x, Q.z)) items.push(4, Q.x, Q.z, R() * 6.28, 0.6 + R() * 0.3, R()); }
        }
      } else if (polesHere && city) {
        for (let d = 5; d < total - 5; d += 6) {
          if (R() > 0.3 || !clear(d)) continue;
          const side = R() < 0.5 ? 1 : -1;
          const P = at(d, side * (hw + sw - 0.45));
          if (!blocked(P.x, P.z)) items.push(4, P.x, P.z, R() * 6.28, 0.45 + R() * 0.25, R());
        }
      }
      if (up > 0.15) { // drop what landed beside the raised stretch
        const mine = items.splice(i0);
        for (let j = 0; j < mine.length; j += 6) {
          let bi = 0, bd = Infinity;
          for (let q = 0; q < n; q++) { const dd = (pts[q * 2] - mine[j + 1]) ** 2 + (pts[q * 2 + 1] - mine[j + 2]) ** 2; if (dd < bd) { bd = dd; bi = q; } }
          if (rz[bi] <= 0.15) for (let q = 0; q < 6; q++) items.push(mine[j + q]);
        }
      }
    }
  }
  // (what was put where a column under a deck came to stand: out)
  if (piers.length) {
    const at = new Set();
    for (let q = 0; q < piers.length; q += 5) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) at.add(Math.floor(piers[q] / 4) + a + ',' + (Math.floor(piers[q + 1] / 4) + b));
    let w = 0;
    for (let i = 0; i < items.length; i += 6) {
      const x = items[i + 1], z = items[i + 2];
      if (at.has(Math.floor(x / 4) + ',' + Math.floor(z / 4)) && piers.some((v, q) => q % 5 === 0 && Math.hypot(v - x, piers[q + 1] - z) < piers[q + 2] + 1)) continue;
      for (let e = 0; e < 6; e++) items[w++] = items[i + e];
    }
    items.length = w;
  }
  // plazas: paved in the sidewalk's world-space paving, so square, sidewalks and corners are one surface
  for (const [P] of plazas) {
    const t = earcut(P);
    if (t.length) flat(P, t, 3, walk, 0.075, [7, 3, 1, (region.americas ? 2 : 0) + (dense ? 4 : 0) + (region.asia ? 8 : 0)], 6);
  }
  // junction fills: a disc of plain asphalt (no paint: inside the junction box) where carriageways meet, so square
  // ribbon ends don't leave wedge-shaped holes; and a pavement disc under it at city corners, so the kerb turns the
  // corner instead of stopping short
  const disc = (J, R, kindV, into, uIn, uOut, lower) => {
    // (a pavement's in rings a couple of metres wide: one flat fan 10 m across stood out of the ground on a hill, and
    // the part of it under the roads can be left out: see coveredWalk)
    const s = pos.length / 3, M = kindV === 3 ? 24 : 18, K = kindV === 3 ? Math.max(1, Math.round(R / 2.5)) : 1;
    const put = (x, z, u) => { pos.push(x, 0, z); uv.push(u, 0); geo.push(x / S, z / S); kind.push(kindV); rd.push(J.cls, kindV === 3 ? R : J.hw, J.lanes, J.flags); jn.push(0, 0); drop.push(lower); rise.push(0); rc.push(-1); mg.push(0, 0); };
    put(J.x, J.z, uIn);
    for (let q = 1; q <= K; q++) for (let m = 0; m < M; m++) { const a = (m / M) * Math.PI * 2, r = R * q / K; put(J.x + Math.cos(a) * r, J.z + Math.sin(a) * r, uIn + (uOut - uIn) * q / K); }
    for (let m = 0; m < M; m++) into.push(s, s + 1 + ((m + 1) % M), s + 1 + m);
    for (let q = 1; q < K; q++) for (let m = 0; m < M; m++) {
      const a = s + 1 + (q - 1) * M + m, b = s + 1 + (q - 1) * M + ((m + 1) % M);
      into.push(a, b, a + M, b, b + M, a + M);
    }
  };
  for (const J of nodes.values()) {
    if (J.bridge) continue;
    if (J.sw > 0) disc(J, J.sw, 3, walk, -J.hw, J.sw - J.hw, 0.07);
    disc(J, J.hw * 1.02, 0, idx, 0.5, 0.5, 0.026); // under every carriageway (the lowest sits 0.0225 down)
  }
  // gores: where two carriageways part at a shallow angle (a slip road leaving the motorway, a fork, the halves of
  // a dual carriageway), plain asphalt fills the sliver between them from where their edges part until the gap is
  // GORE wide, so they join in one surface instead of a long grass spike running into the junction. Streets with
  // sidewalks don't need it (their pavements fill the gap)
  const GORE = 2.5;
  for (const A of arms.values()) for (let a = 0; a < A.length; a++) for (let b = a + 1; b < A.length; b++) {
    const P = A[a], Q = A[b], L = cw[P.id], M = cw[Q.id];
    if (P.id === Q.id || !L.pts || !M.pts || L.walked || M.walked || (L.cls < 2 && M.cls < 2) || P.d[0] * Q.d[0] + P.d[1] * Q.d[1] < 0.766) continue;
    if (relAt(A, P.id, Q.id) === 'cont') continue;
    const ua = P.sg > 0 ? L.total - L.rawS[P.i] : L.rawS[P.i], ub = Q.sg > 0 ? M.total - M.rawS[Q.i] : M.rawS[Q.i];
    const U = Math.min(120, ua, ub);
    if (U < 3) continue;
    const pa = (u) => pointAt(L.pts, L.run, L.rawS[P.i] + P.sg * u), pb = (u) => pointAt(M.pts, M.run, M.rawS[Q.i] + Q.sg * u);
    const a12 = pa(Math.min(12, U)), b12 = pb(Math.min(12, U));
    const sa = Math.sign((b12.x - a12.x) * a12.nx + (b12.z - a12.z) * a12.nz) || 1, sb = Math.sign((a12.x - b12.x) * b12.nx + (a12.z - b12.z) * b12.nz) || 1;
    const v = [];
    let open = false, last = null;
    for (let u = 0; u <= U; u += 1.5) {
      const p = pa(u), q = pb(u);
      const ex = p.x + p.nx * L.hw * sa, ez = p.z + p.nz * L.hw * sa, fx = q.x + q.nx * M.hw * sb, fz = q.z + q.nz * M.hw * sb;
      const gap = (fx - ex) * p.nx * sa + (fz - ez) * p.nz * sa;
      if (!open) { last = [ex, ez, fx, fz]; if (gap <= 0.05) continue; open = true; v.push(...last); }
      v.push(ex, ez, fx, fz);
      if (gap > GORE) break;
    }
    if (v.length < 8) continue;
    const t = [];
    for (let i = 0; i + 1 < v.length / 4; i++) t.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
    const W = L.cls <= M.cls ? L : M;
    flat(v, t, 0, idx, 0.026, W.rdv, 0.5);
  }
  // PAVEMENT UNDER THE ROADS: where pavements, corners and paths run on under a carriageway they lie only a few
  // centimetres down, and on a hill, where the two are draped at different points, they came up through the asphalt as
  // patches of paving on the crossings. What lies wholly under a road or a junction's fill isn't drawn at all
  const IN = 0.05, fills = new Map(); // (IN: this far in from the road's edge)
  for (const J of nodes.values()) if (!J.bridge) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const kk = cellOf(J.x + a * CI, J.z + b * CI), l = fills.get(kk);
    if (l) l.push(J); else fills.set(kk, [J]);
  }
  const under = (x, z) => {
    if (way && pedAt(x, z, way)) return true;
    const kk = cellOf(x, z);
    for (const s of segs.get(kk) || []) {
      const ex = s.bx - s.ax, ez = s.bz - s.az, u = ((x - s.ax) * ex + (z - s.az) * ez) / (ex * ex + ez * ez || 1);
      if ((u < 0 && !s.capA) || (u > 1 && !s.capB)) continue;
      const c = Math.max(0, Math.min(1, u)), r = cw[s.id].hw - IN;
      if ((s.ax + ex * c - x) ** 2 + (s.az + ez * c - z) ** 2 < r * r) return true;
    }
    for (const J of fills.get(kk) || []) if ((J.x - x) ** 2 + (J.z - z) ** 2 < (J.hw - IN) ** 2) return true;
    return false;
  };
  // Where pedestrian streets and paths meet, only one of them is drawn: both lay at one height, and the paving and the
  // border stones of the one flickered through the other. A path gives way to a street, a street that ends to the one
  // that runs on past it, else the later one to the earlier
  const END = 4.5, pedAt = (x, z, W) => {
    let mine = null, best = null;
    for (const g of pedSegs.get(cellOf(x, z)) || []) {
      const d = onPed(g, x, z, g.W === W ? -0.5 : IN);
      if (d < 0) continue;
      const rank = (d < END || d > g.total - END ? 1e6 : 0) + g.W.id;
      if (g.W === W) mine = mine === null ? rank : Math.min(mine, rank);
      else best = best === null ? rank : Math.min(best, rank);
    }
    return best !== null && (W.hw <= 2 || (mine ?? 1e6 + W.id) > best);
  };
  let way = null; // (the path whose triangle is being looked at)
  const known = new Uint8Array(kind.length); // (each vertex is in half a dozen triangles: 1 not under, 2 under)
  const underV = (v) => {
    if (v >= known.length) return under(pos.a[v * 3], pos.a[v * 3 + 2]);
    return (known[v] ||= under(pos.a[v * 3], pos.a[v * 3 + 2]) ? 2 : 1) === 2;
  };
  // how much of a triangle is under them, of 7 points: 0 none, 7 all of it
  const coveredWalk = (a, b, c, big) => {
    const k = kind.a[a];
    if (k < 1.5 || k > 4.5 || rise.a[a] || rise.a[b] || rise.a[c]) return 0;
    const n = underV(a) + underV(b) + underV(c);
    if (n < 3 && !big) return n; // (too small to split: some of it shows, so it stays)
    const P = pos.a, ax = P[a * 3], az = P[a * 3 + 2], bx = P[b * 3], bz = P[b * 3 + 2], cx = P[c * 3], cz = P[c * 3 + 2];
    return n + under((ax + bx + cx) / 3, (az + bz + cz) / 3)
      + under((ax + bx) / 2, (az + bz) / 2) + under((bx + cx) / 2, (bz + cz) / 2) + under((cx + ax) / 2, (cz + az) / 2);
  };
  {
    // (one partly under is split until its pieces are under 3 m, and those under go)
    let out = [];
    const mids = new Map(), ATT = [[pos, 3], [uv, 2], [geo, 2], [kind, 1], [rd, 4], [jn, 2], [drop, 1], [rise, 1], [rc, 1], [mg, 2]];
    const mid = (a, b) => {
      const kk = a < b ? a * 4194304 + b : b * 4194304 + a;
      let m = mids.get(kk);
      if (m === undefined) {
        mids.set(kk, (m = kind.length));
        for (const [B, n] of ATT) for (let i = 0; i < n; i++) B.a.push((B.a[a * n + i] + B.a[b * n + i]) / 2);
      }
      return m;
    };
    const L2 = (a, b) => (pos.a[a * 3] - pos.a[b * 3]) ** 2 + (pos.a[a * 3 + 2] - pos.a[b * 3 + 2]) ** 2;
    const put = (a, b, c, d) => {
      const ab = L2(a, b), bc = L2(b, c), ca = L2(c, a), m = Math.max(ab, bc, ca);
      const big = m > 7 && d < 9 && kind.a[a] < 3.5 && Math.max(drop.a[a], drop.a[b], drop.a[c]) <= ROAD_SKIRT;
      const n = coveredWalk(a, b, c, big);
      if (n === 7) return;
      if (!n || !big) {
        out.push(a, b, c);
        // (its corners under the road go down another few centimetres: nobody sees them there, and it stays under)
        const low = way ? 0.05 : 0.1; // (a path under a path only a little, or the ground comes through)
        if (n && kind.a[a] < 3.5) for (const v of [a, b, c]) if (drop.a[v] < low && underV(v)) drop.a[v] = low;
        return;
      }
      if (m === ab) { const e = mid(a, b); put(a, e, c, d + 1); put(e, b, c, d + 1); }
      else if (m === bc) { const e = mid(b, c); put(a, b, e, d + 1); put(a, e, c, d + 1); }
      else { const e = mid(c, a); put(a, b, e, d + 1); put(e, b, c, d + 1); }
    };
    const wayOf = new Int32Array(known.length);
    for (const w of walkWays) wayOf.fill(w.id + 1, w.from, w.to);
    const W = walk.a, I = idx.a;
    for (let i = 0; i < W.length; i += 3) { way = walkWays[wayOf[W[i]] - 1] || null; put(W[i], W[i + 1], W[i + 2], 0); }
    walk.a = out;
    // (the paths' own surfaces are among the roads')
    out = [];
    for (let i = 0; i < I.length; i += 3) {
      way = walkWays[wayOf[I[i]] - 1] || null;
      if (way) put(I[i], I[i + 1], I[i + 2], 0); else out.push(I[i], I[i + 1], I[i + 2]);
    }
    idx.a = out; way = null;
  }
  lines.plazas = plazas; lines.areas = areas;
  const walkCount = walk.length;
  for (const i of idx.a) walk.push(i);
  const tunnelled = downs.ways.length || downs.portals.some((m) => !m.on && !m.high) ? {
    ways: downs.ways.map((w) => ({ ...w, ...lanesOf(w, region), cid: ROAD[w.cls][2], flags: (w.oneway ? 1 : 0) + (region.americas ? 2 : 0) + (dense ? 4 : 0) + (region.asia ? 8 : 0) + (ROAD[w.cls][2] <= 1 ? 16 : 0) })),
    shut: downs.portals.filter((m) => !m.on && !m.high && m.chain && !bareAt(m.x, m.z)).map((m) => [m.x, m.z, m.dx, m.dz, m.hw]),
  } : null;
  return {
    tunnels: tunnelled,
    seams: Float32Array.from(seams.flatMap(([a, i, v, [q, d, f]]) => (hwLine.has(q) ? [a, i, v, hwLine.get(q), d, f] : []))), // (where one highway's surface goes over into another's: osmLayer.js meetSeams)
    noses, exits: exitSigns(HW, vtNames, k, S, region, hwLine, lines), mouths: goesUnder.map(({ ids, ...m }) => ({ ...m, line: anyLine.get(m.id) ?? -1, run: runs.find((r) => Math.hypot(r[0][0] - m.x, r[0][1] - m.z) < 1) })), // (highway.js)
    drop: drop.f32(), mg: mg.f32(), rise: rise.f32(), riseC: new Int32Array(rc.a), deck: new Uint32Array(deck), apron: apron.u32(), piers,
    pairs: EL ? EL.pairs.flatMap(([a, d, b, e, over]) => (lineOf.has(a) && lineOf.has(b) ? [lineOf.get(a), d, lineOf.get(b), e, over] : [])) : [],
    crossings: EL ? EL.crossings.flatMap(([kk, d, h]) => (lineOf.has(kk) ? [lineOf.get(kk), d, h] : [])) : [],
    pos: pos.f32(), uv: uv.f32(), geo: geo.f32(), kind: new Float32Array(kind.a), rd: rd.f32(), jn: jn.f32(),
    idx: walk.u32(), walkCount, lines, items, wires, spans, poled: spans.length,
    kit: kit.s.length ? { s: kit.s.u32(), g: kit.g.f32() } : null,
  };
}

// a tunnel road's lanes, by its width there: as roads() has them
function lanesOf(w, region) {
  const LW = region.asia ? 3.3 : 3.6, one = w.oneway;
  return { lw: LW, lanes: one ? Math.max(1, Math.floor((2 * w.hw) / 3.1)) : 2 * Math.max(1, Math.floor(w.hw / 3.1)) };
}

// the signs over a highway some way before each exit: what the road is called, and what the exit comes to
function exitSigns(HW, layer, k, S, region, hwLine, lines) {
  const out = [], ex = HW.exits();
  if (!ex.length) return out;
  const N = [];
  if (layer) for (let i = 0; i < layer.length; i++) {
    const f = layer.feature(i), p = f.properties;
    if (f.type !== 2 || /path|track|rail|transit|ferry/.test(p.class)) continue;
    const name = String((region.asia && !region.sg ? p.name || p['name:latin'] : p['name:latin'] || p.name) || '').replace(/ \(.*\)$/, ''), ref = String(p.ref || '').split(';')[0], t = [ref, name].filter(Boolean);
    if (t.length && !t.some((q) => /Hist\b/.test(q))) N.push([t, /motorway|trunk/.test(p.class), f.loadGeometry()]);
  }
  const named = (x, z, not, max) => {
    let best = null, bd = max;
    for (const [t, , g] of N) if (!not || (t[0] !== not[0] && t[t.length - 1] !== not[not.length - 1])) for (const l of g) for (let i = 1; i < l.length; i++) {
      const ax = l[i - 1].x * k, az = l[i - 1].y * k, dx = l[i].x * k - ax, dz = l[i].y * k - az, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(ax + dx * u - x, az + dz * u - z);
      if (d < bd) { bd = d; best = t; }
    }
    return best;
  };
  const EXIT = region.asia && !region.sg ? '出口' : region.uk || region.americas ? 'EXIT' : 'Exit';
  for (const [q0, dq, side, o] of ex) {
    let q = q0, d = dq - 130; // (back along the pieces of the road before it)
    for (let g = 0; g < 8 && d < 0; g++) { const n = [...(q.next || [])].find((r) => !r.link && !r.st && r.one > 0 && Math.hypot(r.x[r.n - 1] - q.x[0], r.z[r.n - 1] - q.z[0]) < 1); if (!n) break; q = n; d += n.total; }
    if (d < 0) { if (q === q0 && dq < 45) continue; d = 4; }
    const LI = hwLine.get(q);
    if (LI == null) continue;
    const P = HW.at(q, d);
    if (P.x < 0 || P.z < 0 || P.x > S || P.z > S || out.some((e) => e.line === LI && Math.abs(e.d - d) < 60)) continue;
    const E = HW.edges(q, d), on = named(P.x, P.z, null, 14), end = HW.at(o, o.total), to = named(end.x, end.z, on, 40), L = lines[LI].pts;
    let i = 0, bd = 1e9; for (let j = 0; j < L.length / 2; j++) { const v = Math.hypot(L[j * 2] - P.x, L[j * 2 + 1] - P.z); if (v < bd) { bd = v; i = j; } }
    out.push({ line: LI, i, d, x: P.x, z: P.z, tx: P.tx, tz: P.tz, lo: E.lo, hi: E.hi, side, on: on ? on.join('\n') : '', to: to ? to.join('\n') : EXIT });
  }
  return out;
}

// THE CITY MASK: where the ground is built up (UM x UM cells over the tile, 0..255), from the building footprints
// and the kerbed city streets, spread out a few cells and softened. Down in the streets the terrain shader paves
// the leftover ground only inside it: open country, mountains and coasts keep their natural ground.
const UM = 64;
function urbanMask(outlines, lines, S, zones) {
  const c = S / UM, g = new Float32Array(UM * UM);
  const add = (x, z, w) => { const i = Math.floor(x / c), j = Math.floor(z / c); if (i >= 0 && j >= 0 && i < UM && j < UM) g[j * UM + i] += w; };
  for (const o of outlines) {
    const a = Math.max(1, (o.x1 - o.x0) * (o.z1 - o.z0));
    // (a footprint's area spread over the cells its box covers)
    const n = Math.max(1, Math.ceil((o.x1 - o.x0) / c) * Math.ceil((o.z1 - o.z0) / c));
    for (let x = o.x0; x <= o.x1 + 1e-3; x += c) for (let z = o.z0; z <= o.z1 + 1e-3; z += c) add(Math.min(x, o.x1), Math.min(z, o.z1), a / n);
  }
  // the share of each cell under a building (a surveyed zone draws its own: call it half): how close-set the place is
  // decides, further on, whether its open ground is paved (osmLayer.js updateUrban)
  const built = Uint8Array.from(g, (v) => Math.round(Math.min(1, v / (c * c)) * 255));
  for (const [x0, z0, x1, z1, kind] of zones) if (kind === 'box') for (let j = 0; j < UM; j++) for (let i = 0; i < UM; i++) {
    const x = (i + 0.5) * c, z = (j + 0.5) * c;
    if (x > x0 && x < x1 && z > z0 && z < z1) built[j * UM + i] = 128;
  }
  for (const L of lines) {
    if (!(L.sw > 0)) continue; // kerbed streets: a town's, not a mountain road's
    const P = L.pts;
    for (let q = 0; q + 3 < P.length; q += 2) {
      const len = Math.hypot(P[q + 2] - P[q], P[q + 3] - P[q + 1]), n = Math.max(1, Math.ceil(len / (c * 0.5)));
      for (let t = 0; t <= n; t++) add(P[q] + (P[q + 2] - P[q]) * t / n, P[q + 1] + (P[q + 3] - P[q + 1]) * t / n, 60 * len / n);
    }
  }
  // built up: about a sixth of a cell covered; then a 2-cell spread (parks and plazas within the town are in it)
  const on = new Float32Array(UM * UM);
  for (let i = 0; i < UM * UM; i++) on[i] = Math.min(1, g[i] / (c * c * 0.16));
  const out = new Uint8Array(UM * UM);
  for (let j = 0; j < UM; j++) for (let i = 0; i < UM; i++) {
    let m = 0;
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= UM || b >= UM) continue;
      m = Math.max(m, on[b * UM + a] * (1 - 0.22 * Math.hypot(di, dj)));
    }
    out[j * UM + i] = Math.round(Math.min(1, m) * 255);
  }
  return { urban: out, built };
}

// trees in parks, gardens and woods (real polygons, scattered trees)
function greenery(layers, S, region, bgrid, outlines, items, lat, water, lines, gone = []) {
  const wet = (x, z) => water && water[(Math.min(WM - 1, Math.floor(z / S * WM)) * WM + Math.min(WM - 1, Math.floor(x / S * WM))) * 4] > 127; // (a marine park's trees stay ashore)
  const k = S / EXT, R = rng(S * 77 + 3);
  const inside = (x, z) => { for (const i of bgrid.near(x, z)) { const o = outlines[i]; if (x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1 && inPoly(x, z, o.P)) return true; } return false; };
  // clear of the streets and paths that cross a park (r: the plant's own reach), and of the walls beside it: a wide fir
  // set a metre from a house grew through its corner
  // (up: the roads on bridges too, for the slopes among a junction's ramps, whose trees would grow through them)
  const C = 24, segs = new Map(), over = new Map();
  for (const L of lines || []) {
    const segs_ = L.bridge ? over : segs;
    const P = L.pts, w = (L.hw || 1) + (L.sw || 0);
    for (let q = 0; q + 3 < P.length; q += 2) {
      const s = [P[q], P[q + 1], P[q + 2] - P[q], P[q + 3] - P[q + 1], w], m = w + 3;
      for (let a = Math.floor((Math.min(P[q], P[q + 2]) - m) / C); a <= Math.floor((Math.max(P[q], P[q + 2]) + m) / C); a++) for (let b = Math.floor((Math.min(P[q + 1], P[q + 3]) - m) / C); b <= Math.floor((Math.max(P[q + 1], P[q + 3]) + m) / C); b++) { const c = a + ',' + b, l = segs_.get(c); if (l) l.push(s); else segs_.set(c, [s]); }
    }
  }
  const crowded = (x, z, r, up) => {
    for (const M of up ? [segs, over] : [segs]) for (const [ax, az, ex, ez, w] of M.get(Math.floor(x / C) + ',' + Math.floor(z / C)) || []) {
      const u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)));
      if (Math.hypot(ax + ex * u - x, az + ez * u - z) < w + Math.min(r, 3)) return true;
    }
    for (let q = 0; q < 8; q++) if (inside(x + Math.cos(q * 0.785) * r, z + Math.sin(q * 0.785) * r)) return true;
    return false;
  };
  let budget = layers[0][0]?.feature ? 9000 : 7000;
  for (const [layer, pick] of layers) {
    if (!layer) continue;
    for (let f = 0; f < layer.length && budget > 0; f++) {
      const feat = layer.feature(f), p = feat.properties;
      const per = pick(p);
      if (!per || feat.type !== 3) continue;
      const rings = feat.loadGeometry();
      // (the holes in a wood or a park, its clearings and ponds, wind the other way from the outlines: left open)
      const holes = rings.filter((r) => r.length > 3 && ringArea(r) * ringArea(rings[0]) < 0).map((r) => r.flatMap((q) => [q.x * k, q.y * k]));
      for (const r of rings) {
        if (r.length < 4 || ringArea(r) * ringArea(rings[0]) <= 0) continue;
        const P = []; let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
        for (const q of r) { const x = q.x * k, z = q.y * k; P.push(x, z); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
        x0 = Math.max(x0, 0); z0 = Math.max(z0, 0); x1 = Math.min(x1, S); z1 = Math.min(z1, S);
        if (x1 <= x0 || z1 <= z0) continue;
        const area = (Math.abs(ringArea(r)) * k * k) / 2;
        let n = Math.min(p.per ? 3600 : 700, Math.floor(area / per), budget);
        for (let t = 0; t < n * 3 && n > 0; t++) {
          const x = x0 + R() * (x1 - x0), z = z0 + R() * (z1 - z0);
          if (!inPoly(x, z, P) || inside(x, z) || wet(x, z) || holes.some((H) => inPoly(x, z, H)) || gone.some((o) => x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1 && inPoly(x, z, o.P))) continue;
          // a third of a park's planting is shrubs and hedging under and between the trees
          // (the park and wood kinds: 49 park tree, 50 wood tree, 51 wood conifer, 52 park shrub; vegetation.js picks
          // their species by climate and height)
          const wood = per < 70;
          if (R() < 0.33) { if (crowded(x, z, 0.8, p.per)) continue; items.push(52, x, z, R() * 6.28, 0.6 + R() * 0.6, R()); n--; budget--; continue; }
          const conifer = R() < (Math.abs(lat) > 45 ? 0.55 : 0.12) * (per < 100 ? 1.4 : 0.6);
          if (crowded(x, z, conifer ? 3.5 : 2.5, p.per)) continue;
          items.push(conifer ? 51 : wood ? 50 : 49, x, z, R() * 6.28, 0.75 + R() * 0.6, R());
          n--; budget--;
        }
      }
    }
  }
}

// THE STREET-LEVEL LAYER: what stands on the pavement, placed believably against walls and kerbs.
//   shopfronts  deep fabric awnings (modules side by side over the shop's width), noren curtains, red lanterns,
//               counter stools, lit food display cases, standing lit signs, potted plants, crates, vending machines,
//               parked bikes and scooters, café A-boards, planters, New York's rubbish bags
//   walls       along every street-facing wall: electrical cabinets, recycling bins, ground AC condensers, bikes,
//               vending machines, plants (by region)
//   kerbs       along city pavements: signposts, bike racks, long planters, cabinets
// Nothing stands in a carriageway, inside a building or on top of another piece.
// Item types are the ITEM list in streetProps.js; for these the scale slot carries the surface lift.
const IT = { vending: 5, bike: 6, scooter: 7, aboard: 10, planter: 11, trash: 13, awning: 19, awningS: 20, noren: 21, stools: 22,
  menu: 23, stand: 24, lantern: 25, plants: 26, crates: 27, cabinet: 28, bins: 29, rack: 30, signpost: 31, planterL: 32, acGround: 33, valance: 34,
  vendingB: 36, bikeB: 37, post: 38, rail: 39, bench: 40, nobori: 41, noboriB: 42, garbage: 43, plantT: 44, styro: 45, delin: 46, buckets: 47,
  ashtray: 48 };
// the second variant of a piece, so two of a kind side by side are never the same model
const OTHER = { [IT.vending]: IT.vendingB, [IT.vendingB]: IT.vending, [IT.bike]: IT.bikeB, [IT.bikeB]: IT.bike, [IT.nobori]: IT.noboriB,
  [IT.noboriB]: IT.nobori, [IT.planter]: IT.plantT, [IT.plantT]: IT.planter };
function shopfronts(signs, region, bgrid, outlines, items, S, lines, doorsAt) {
  const R = rng(S * 31 + 7);
  // road and pavement segments in 24 m cells, for the surface queries below
  const CS = 24, segs = new Map();
  for (const L of lines) {
    if (L.bridge || L.rise) continue; // a deck overhead isn't what the clutter stands on
    const P = L.pts, reach = L.hw + L.sw + 0.1;
    for (let k = 0, along = 0; k + 3 < P.length; k += 2) {
      const ax = P[k], az = P[k + 1], ex = P[k + 2] - ax, ez = P[k + 3] - az, sl = Math.hypot(ex, ez);
      const sg = { L, ax, az, ex, ez, sl, a0: along, i: k / 2 };
      along += sl;
      for (let gx = Math.floor((Math.min(ax, ax + ex) - reach) / CS); gx <= Math.floor((Math.max(ax, ax + ex) + reach) / CS); gx++)
        for (let gz = Math.floor((Math.min(az, az + ez) - reach) / CS); gz <= Math.floor((Math.max(az, az + ez) + reach) / CS); gz++) {
          const key = gx * 65536 + gz; let a = segs.get(key); if (!a) segs.set(key, (a = [])); a.push(sg);
        }
    }
  }
  // how far the surface at (x, z) is drawn above the terrain: pavement, path or road ribbon, else bare ground
  // (the same lifts the layer gives them: ROAD_LIFT less each kind's drop), so props stand on it, not in it;
  // `road` is left true when (x, z) is on a carriageway
  let road = false;
  const lift = (x, z) => {
    let best = 0; road = false;
    for (const g of segs.get(Math.floor(x / CS) * 65536 + Math.floor(z / CS)) || []) {
      const L = g.L, reach = L.hw + L.sw + 0.1;
      if (Math.min(g.ax, g.ax + g.ex) - reach > x || Math.max(g.ax, g.ax + g.ex) + reach < x || Math.min(g.az, g.az + g.ez) - reach > z || Math.max(g.az, g.az + g.ez) + reach < z) continue;
      const l2 = g.ex * g.ex + g.ez * g.ez || 1, t = Math.max(0, Math.min(1, ((x - g.ax) * g.ex + (z - g.az) * g.ez) / l2));
      const d = Math.hypot(x - g.ax - g.ex * t, z - g.az - g.ez * t);
      const foot = L.cls === 'path' || L.cls === 'track';
      if (L.room && d > L.hw) { const i = g.i, c = (x - g.ax) * -g.ez + (z - g.az) * g.ex > 0 ? 0 : 1; if (d > L.hw + Math.min(L.room[i * 2 + c], L.room[i * 2 + 2 + c]) - 0.3) { if (d < L.hw + L.sw + 0.1) road = true; continue; } } // (its pavement ends at a railway's cutting)
      if (d < L.hw) { best = Math.max(best, foot ? ROAD_SKIRT - 0.035 : ROAD_SKIRT); if (!foot && L.cls !== 'rail' && L.cls !== 'transit') road = true; }
      else if (L.sw && d < L.hw + L.sw) { // the raised pavement, down at the dropped kerb by a junction
        const r = g.a0 + g.sl * t, J = L.jx || [];
        let dj = 1e4;
        for (let q = 0; q < J.length; q += 3) dj = Math.min(dj, r >= J[q] ? r - J[q] - (J[q + 2] - 5) : J[q] - r - (J[q + 1] - 5));
        const k2 = Math.min(1, Math.max(0, (dj - KERB_DROP[0]) / (KERB_DROP[1] - KERB_DROP[0])));
        best = Math.max(best, ROAD_SKIRT - 0.06 + (KERB + 0.06) * k2);
      }
    }
    for (const [P, x0, z0, x1, z1] of lines.plazas || []) if (x > x0 && x < x1 && z > z0 && z < z1 && inPoly(x, z, P)) best = Math.max(best, ROAD_SKIRT - 0.075);
    return best;
  };
  const inside = (x, z) => { for (const i of bgrid.near(x, z)) { const o = outlines[i]; if (x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1 && inPoly(x, z, o.P)) return true; } return false; };
  // what has been put down already (so two pieces never stand in each other): points with a radius, in 4 m cells
  const taken = new Map();
  const free = (x, z, r) => {
    for (let gx = Math.floor((x - 2) / 4); gx <= Math.floor((x + 2) / 4); gx++) for (let gz = Math.floor((z - 2) / 4); gz <= Math.floor((z + 2) / 4); gz++)
      for (const [px, pz, pr] of taken.get(gx * 65536 + gz) || []) if (Math.hypot(px - x, pz - z) < pr + r) return false;
    return true;
  };
  const take = (x, z, r) => { const k = Math.floor(x / 4) * 65536 + Math.floor(z / 4); let a = taken.get(k); if (!a) taken.set(k, (a = [])); a.push([x, z, r]); };
  for (let i = 0; i < doorsAt.length; i += 2) take(doorsAt[i], doorsAt[i + 1], 1.2); // (nothing is left standing across a front door)
  // r: its footprint radius (0: hung on the wall overhead, takes no pavement); dy: a height offset on the lift
  const place = (type, x, z, rot, r = 0.4, seed = R(), dy = 0) => {
    if (x < 0 || z < 0 || x > S || z > S || inside(x, z)) return false;
    const lf = lift(x, z);
    if (road || (r && !free(x, z, r))) return false;
    items.push(type, x, z, rot, lf + dy, seed);
    if (r) take(x, z, r);
    return true;
  };
  const asia = region.asia, nyc = region.nyc, eu = region.eu;
  for (const s of signs) {
    if (s.tower) continue;
    const tx = s.nz, tz = -s.nx; // along the wall
    const P = (along, out) => [s.x + tx * along + s.nx * out, s.z + tz * along + s.nz * out];
    const put = (type, along, out, rot, r, seed, dy) => { const [x, z] = P(along, out); return place(type, x, z, rot, r, seed, dy); };
    const clearOut = (along, out) => { const [x, z] = P(along, out); lift(x, z); return !road && !inside(x, z); };
    // room for a café table and its two chairs out front (streetLife), off the carriageway: where the road runs right by
    // the wall they stood among the cars
    if (s.awning) s.table = [-0.95, 0, 0.95].every((o) => clearOut(o, 1.75) && clearOut(o, 2.1));
    const face = Math.atan2(s.nx, s.nz), w = s.w || 2.4;
    const food = FOOD.has(s.cls);
    // a deep fabric awning over the shop's glass: modules of 2.4 m side by side (Asian food shops, cafés,
    // restaurants, many New York fronts); it replaces the flat awning the sign layer would paint
    if (s.awning || (asia && R() < (food ? 0.55 : 0.3)) || (nyc && R() < 0.3)) {
      const m = Math.max(1, Math.min(4, Math.round((w + 0.4) / 2.4)));
      const striped = R() < (asia ? 0.25 : 0.55), sd = R();
      // (a noodle bar or izakaya may hang a scalloped cloth valance across its front instead)
      const val = asia && food && !s.awning && R() < 0.45;
      if (val) {
        for (let i = 0; i < m; i++) put(IT.valance, -m * 1.2 + 1.2 + i * 2.4, 0.02, face, 0, sd, -0.25);
      } else if (clearOut(0, 1.5) && clearOut(-m * 1.2 + 0.3, 1.5) && clearOut(m * 1.2 - 0.3, 1.5)) {
        for (let i = 0; i < m; i++) put(striped ? IT.awningS : IT.awning, -m * 1.2 + 1.2 + i * 2.4, 0.05, face, 0, sd, -0.25);
        s.awning3d = true;
      }
    }
    const door = (R() < 0.5 ? -1 : 1) * Math.min(w * 0.22, 1.0);
    if (asia && food && R() < 0.55) put(IT.noren, door, 0.04, face, 0, R());
    if (asia && (food || s.cls === 'karaoke' || s.cls === 'pub') && R() < 0.45) put(IT.lantern, -door * 1.2, 0.04, face, 0);
    // (cafés and restaurants with an awning get tables and chairs 1.75 m out from the street life: keep clear of them)
    if (asia && food && !s.awning && R() < 0.35) put(IT.stools, (R() - 0.5) * w * 0.3, 0.8, face, 0.9);
    if (food && R() < (asia ? 0.45 : 0.12)) put(IT.menu, -door * 0.2 + (door > 0 ? -1 : 1) * Math.max(0.6, w / 2 - 0.7), 0.3, face, 0.6);
    if (R() < (asia ? 0.45 : 0.15)) { const sd = R() < 0.5 ? 1 : -1; put(IT.stand, sd * (w / 2 + (s.awning ? 1.3 : 0.5)), 1.1 + R() * 0.4, face + Math.PI / 2, 0.4); }
    if (R() < (asia ? 0.4 : eu ? 0.35 : 0.2)) put(IT.plants, (R() < 0.5 ? -1 : 1) * (w / 2 + 0.3), 0.35, face + (R() - 0.5) * 0.6, 0.45);
    if (asia && food && R() < 0.15) put(IT.crates, (R() < 0.5 ? -1 : 1) * (w / 2 + 1.0), 0.3, face + (R() - 0.5) * 0.3, 0.45);
    if (R() < (asia ? 0.55 : 0.12)) { // one or two machines side by side at the end of the shopfront
      const side = R() < 0.5 ? 1 : -1, a0 = side * (w / 2 + 0.7), v = R() < 0.5 ? IT.vending : IT.vendingB;
      if (put(v, a0, 0.5, face, 0.55) && R() < 0.45) put(OTHER[v], a0 + side * 1.08, 0.5, face, 0.55);
    }
    if (R() < (asia ? 0.5 : eu ? 0.3 : 0.15)) { // a few bikes leaning in a row, along the wall
      const nb = 1 + Math.floor(R() * 3), a0 = (R() - 0.5) * w * 0.6;
      const b0 = R() < 0.5 ? IT.bike : IT.bikeB; // (the two bikes alternate down the row)
      for (let i = 0; i < nb; i++) put(i % 2 ? OTHER[b0] : b0, a0 + i * 0.65, 0.9, face + Math.PI / 2 + (R() - 0.5) * 0.25, 0.32);
      if (asia && R() < 0.4) put(IT.scooter, a0 + nb * 0.65 + 0.5, 1.0, face + Math.PI / 2 + (R() - 0.5) * 0.3, 0.5); // and a scooter
    }
    // a café's chalk A-board out front; planters either side of the door; rubbish bags at the kerb in New York
    if (food && !asia && R() < 0.65) put(IT.aboard, (R() - 0.5) * w * 0.5, 1.6 + R() * 0.6, face + (R() - 0.5) * 0.5, 0.4);
    if (!region.americas && R() < 0.3) for (const sd of [-1, 1]) put(sd > 0 || !asia ? IT.planter : IT.plantT, sd * Math.min(w / 2 - 0.4, 1.6), 0.45, face + Math.PI / 2, 0.5);
    // East Asian fronts: banner flags out at the kerb edge of the shop (alternating designs), a tall pot by the door,
    // the smokers' stand by a konbini, fire buckets under a house's window
    if (asia) {
      if (R() < (food ? 0.5 : 0.22)) {
        const nf = 1 + Math.floor(R() * 3), f0 = R() < 0.5 ? IT.nobori : IT.noboriB, a0 = (R() - 0.5) * Math.max(0, w - nf * 0.9);
        for (let i = 0; i < nf; i++) put(i % 2 ? OTHER[f0] : f0, a0 + (i - (nf - 1) / 2) * 0.9, 1.5 + R() * 0.3, face + Math.PI / 2 + (R() - 0.5) * 0.3, 0.25);
      }
      if (R() < 0.2) put(IT.plantT, door + (door > 0 ? 0.7 : -0.7), 0.35, R() * 6.28, 0.3);
      if ((s.cls === 'convenience' || s.cls === 'tobacco') ? R() < 0.7 : R() < 0.05) put(IT.ashtray, (R() < 0.5 ? -1 : 1) * (w / 2 + 0.4), 0.8, face, 0.3);
      if (!food && R() < 0.08) put(IT.buckets, (R() - 0.5) * w * 0.6, 0.18, face, 0.3);
    }
    if (nyc && R() < 0.4) put(IT.trash, (R() - 0.5) * w, 2.4, R() * 6.28, 0.6);
  }
  // ---- along every street-facing wall: the furniture of a lived-in street, every 7-15 m
  const menu = asia ? [[IT.vending, 0.07], [IT.vendingB, 0.06], [IT.cabinet, 0.09], [IT.bins, 0.09], [IT.bike, 0.06], [IT.bikeB, 0.05], [IT.acGround, 0.12],
    [IT.plants, 0.09], [IT.scooter, 0.06], [IT.crates, 0.04], [IT.planter, 0.04], [IT.plantT, 0.05], [IT.styro, 0.06], [IT.garbage, 0.04], [IT.buckets, 0.04]]
    : nyc ? [[IT.trash, 0.25], [IT.bins, 0.08], [IT.cabinet, 0.04], [IT.plants, 0.12], [IT.bike, 0.12], [IT.planterL, 0.06], [IT.acGround, 0.03]]
    : eu ? [[IT.bins, 0.16], [IT.bike, 0.2], [IT.plants, 0.16], [IT.planterL, 0.08], [IT.cabinet, 0.05], [IT.planter, 0.08]]
    : [[IT.bins, 0.14], [IT.trash, 0.1], [IT.bike, 0.12], [IT.plants, 0.12], [IT.cabinet, 0.06], [IT.acGround, 0.04]];
  const pickMenu = () => { let r = R() * 1.1; for (const [t, p] of menu) { if ((r -= p) < 0) return t; } return -1; };
  const RAD = { [IT.vending]: 0.55, [IT.cabinet]: 0.55, [IT.bins]: 0.6, [IT.bike]: 0.32, [IT.acGround]: 0.5, [IT.plants]: 0.45, [IT.scooter]: 0.5, [IT.crates]: 0.45, [IT.planter]: 0.5, [IT.trash]: 0.6, [IT.planterL]: 0.95,
    [IT.vendingB]: 0.57, [IT.bikeB]: 0.32, [IT.plantT]: 0.3, [IT.styro]: 0.7, [IT.garbage]: 0.9, [IT.buckets]: 0.3 };
  const OUT = { [IT.vending]: 0.5, [IT.cabinet]: 0.4, [IT.bins]: 0.35, [IT.bike]: 0.75, [IT.acGround]: 0.05, [IT.plants]: 0.35, [IT.scooter]: 0.9, [IT.crates]: 0.3, [IT.planter]: 0.35, [IT.trash]: 0.5, [IT.planterL]: 0.4,
    [IT.vendingB]: 0.5, [IT.bikeB]: 0.75, [IT.plantT]: 0.35, [IT.styro]: 0.25, [IT.garbage]: 0.35, [IT.buckets]: 0.18 };
  const kin = (t) => (t === IT.bikeB ? IT.bike : t === IT.vendingB ? IT.vending : t); // (two bikes or two machines are one kind of thing)
  for (const o of outlines) {
    const Pp = o.P, n = Pp.length / 2;
    if (o.x1 - o.x0 < 3 && o.z1 - o.z0 < 3) continue;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ax = Pp[i * 2], az = Pp[i * 2 + 1], bx = Pp[j * 2], bz = Pp[j * 2 + 1];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 4) continue;
      const tx = (bx - ax) / L, tz = (bz - az) / L;
      let nx = -tz, nz = tx;
      const mx = (ax + bx) / 2, mz = (az + bz) / 2;
      if (inPoly(mx + nx * 0.4, mz + nz * 0.4, Pp)) { nx = -nx; nz = -nz; }
      // street-facing: a carriageway within 14 m out from the wall, and nothing built in between
      let street = false;
      for (const d of [3, 6, 9, 12, 14]) { const x = mx + nx * d, z = mz + nz * d; if (inside(x, z)) break; lift(x, z); if (road) { street = true; break; } }
      if (!street) continue;
      const face = Math.atan2(nx, nz);
      let prev = -1;
      for (let d = 1.2 + R() * 3; d < L - 1.2; d += (asia ? 3 + R() * 3.5 : 5 + R() * 6)) {
        let t = pickMenu();
        for (let k = 0; k < 4 && t >= 0 && kin(t) === kin(prev); k++) t = pickMenu(); // never the same thing twice in a row
        if (t < 0 || kin(t) === kin(prev)) continue;
        prev = t;
        const out = OUT[t], x = ax + tx * d + nx * out, z = az + tz * d + nz * out;
        if (t === IT.bike || t === IT.bikeB) { // a short row, the two bikes alternating
          const nb = 1 + Math.floor(R() * 2);
          for (let k = 0; k < nb && d + k * 0.65 < L - 0.8; k++) place(k % 2 ? OTHER[t] : t, x + tx * k * 0.65, z + tz * k * 0.65, face + Math.PI / 2 + (R() - 0.5) * 0.25, 0.32);
        } else if ((t === IT.vending || t === IT.vendingB) && R() < 0.4) {
          if (place(t, x, z, face, 0.55) && d + 1.08 < L - 0.6) place(OTHER[t], x + tx * 1.08, z + tz * 1.08, face, 0.55);
        } else place(t, x, z, t === IT.scooter ? face + Math.PI / 2 : t === IT.planterL ? face : face + (t === IT.plants || t === IT.trash ? (R() - 0.5) * 0.8 : 0), RAD[t]);
      }
    }
  }
  // ---- along the kerb of city pavements: signposts, bike racks, long planters, cabinets
  for (const L of lines) {
    if (!L.sw || L.sw < 1 || L.bridge || L.rise || L.total < (asia ? 16 : 30)) continue;
    const P = L.pts, run = [0];
    for (let k = 2; k < P.length; k += 2) run.push(run[run.length - 1] + Math.hypot(P[k] - P[k - 2], P[k + 1] - P[k - 1]));
    const J = L.jx || [], gap = asia ? 9 : 12;
    const nearJ = (d) => { for (let q = 0; q < J.length; q += 3) if (Math.abs(d - J[q]) < gap) return true; return d < gap - 2 || d > L.total - gap + 2; };
    const prevS = { 1: -1, [-1]: -1 }; // the last piece on each side of this road
    for (const sd0 of asia ? [1, -1] : [0]) for (let d = (asia ? 3 : 8) + R() * (asia ? 6 : 14); d < L.total - 6; d += asia ? 5.5 + R() * 4.5 : 16 + R() * 18) {
      if (nearJ(d)) continue;
      const side = sd0 || (R() < 0.5 ? 1 : -1), p = pointAt(P, run, d), off = L.hw + (asia ? 0.65 : 0.45); // (East Asia: each side its own run; behind the kerb's rail)
      const nx = p.nx * side, nz = p.nz * side, x = p.x + nx * off, z = p.z + nz * off;
      const dx = -p.nz, dz = p.nx; // along the road
      let r = R();
      if (asia) { // Japanese kerbs: white guard fences in runs, orange posts, benches, post boxes and the rest
        let k = 0;
        const kind = (v) => (v < 0.24 ? 0 : v < 0.34 ? 1 : v < 0.5 ? 2 : v < 0.6 ? 3 : v < 0.7 ? 4 : v < 0.77 ? 5 : v < 0.84 ? 6 : v < 0.92 ? 7 : 8);
        while (kind(r) === prevS[side] && k++ < 4) r = R();
        const kd = kind(r);
        if (kd === prevS[side]) continue;
        prevS[side] = kd;
        // (the kerb itself carries the kerb kit's guard-pipe rail now, the whole way between junctions: no fence
        // panels or kerb posts of the prop kit on it as well)
        if (kd <= 1) continue;
        const ra = Math.atan2(-dz, dx);
        if (kd === 2) place(IT.signpost, x, z, Math.atan2(dx, dz) + (R() < 0.5 ? Math.PI : 0), 0.2);
        else if (kd === 3) place(IT.planterL, x + nx * 0.15, z + nz * 0.15, ra, 0.95);
        else if (kd === 4) place(IT.cabinet, x + nx * 0.1, z + nz * 0.1, Math.atan2(-nx, -nz), 0.55);
        else if (kd === 5) place(IT.bench, x + nx * 1.1, z + nz * 1.1, Math.atan2(nx, nz), 0.95); // (behind the yellow guide strip, not on it)
        else if (kd === 6) place(IT.post, x + nx * 0.1, z + nz * 0.1, Math.atan2(nx, nz), 0.3);
        else if (kd === 7) place(IT.bins, x, z, Math.atan2(-nx, -nz), 0.6);
        else place(IT.vendingB, x + nx * 0.2, z + nz * 0.2, Math.atan2(nx, nz), 0.57);
        continue;
      }
      if (r < 0.32) place(IT.signpost, x, z, Math.atan2(dx, dz) + (R() < 0.5 ? Math.PI : 0), 0.2);
      else if (r < 0.48 && !asia) place(IT.rack, x + nx * 0.25, z + nz * 0.25, Math.atan2(-dz, dx), 1.2);
      else if (r < 0.62) place(IT.planterL, x + nx * 0.15, z + nz * 0.15, Math.atan2(-dz, dx), 0.95);
      else if (r < 0.72 && asia) place(IT.cabinet, x + nx * 0.1, z + nz * 0.1, Math.atan2(-nx, -nz), 0.55);
      else if (r < 0.8) place(IT.bins, x, z, Math.atan2(-nx, -nz), 0.6);
    }
  }
  // ---- the gap filler (East Asia): walk each pavement, both sides, every 5 m; where nothing at all stands within
  // 5 m, set down something small, at the back of the pavement first, then the middle, then the kerb. By a
  // junction only a kerb post (the corner stays open for the crossing), and never right at it
  if (asia) {
    const have = new Map();
    const mark = (x, z) => { const k = Math.floor(x / 5) * 65536 + Math.floor(z / 5); let a = have.get(k); if (!a) have.set(k, (a = [])); a.push(x, z); };
    for (let i = 0; i < items.length; i += 6) if (items[i] !== 16 && items[i] !== 17 && items[i] !== 35) mark(items[i + 1], items[i + 2]);
    const near = (x, z, r) => {
      for (let gx = Math.floor((x - r) / 5); gx <= Math.floor((x + r) / 5); gx++) for (let gz = Math.floor((z - r) / 5); gz <= Math.floor((z + r) / 5); gz++) {
        const a = have.get(gx * 65536 + gz);
        if (a) for (let q = 0; q < a.length; q += 2) if (Math.hypot(a[q] - x, a[q + 1] - z) < r) return true;
      }
      return false;
    };
    const FILL = [IT.plants, IT.bins, IT.cabinet, IT.bikeB, IT.styro, IT.plantT, IT.bike, IT.buckets, IT.acGround, IT.crates];
    const FR = { [IT.delin]: 0.12, [IT.plants]: 0.45, [IT.bins]: 0.6, [IT.cabinet]: 0.55, [IT.bikeB]: 0.32, [IT.styro]: 0.7, [IT.plantT]: 0.3, [IT.bike]: 0.32,
      [IT.buckets]: 0.3, [IT.acGround]: 0.5, [IT.crates]: 0.45 };
    for (const L of lines) {
      if (!L.sw || L.sw < 1 || L.bridge || L.rise) continue;
      const P = L.pts, run = [0];
      for (let k = 2; k < P.length; k += 2) run.push(run[run.length - 1] + Math.hypot(P[k] - P[k - 2], P[k + 1] - P[k - 1]));
      const total = run[run.length - 1], J = L.jx || [];
      for (const side of [1, -1]) {
        let prev = -1;
        for (let d = 2 + R() * 2; d < total - 2; d += 5) {
          const p = pointAt(P, run, d), nx = p.nx * side, nz = p.nz * side;
          if (near(p.x + nx * (L.hw + L.sw / 2), p.z + nz * (L.hw + L.sw / 2), 5)) continue;
          let dj = Math.min(d, total - d);
          for (let q = 0; q < J.length; q += 3) dj = Math.min(dj, Math.abs(d - J[q]));
          if (dj < 4) continue;
          let t = dj < 9 ? IT.delin : FILL[Math.floor(R() * FILL.length)];
          if (t === prev) t = FILL[(FILL.indexOf(t) + 1) % FILL.length];
          const back = Math.atan2(-nx, -nz); // (its front to the road)
          const rot = t === IT.bike || t === IT.bikeB ? back + Math.PI / 2 : t === IT.plants || t === IT.plantT ? R() * 6.28 : back;
          for (const o2 of t === IT.delin ? [0.22] : [L.sw - 0.45, L.sw * 0.5, 0.45 + FR[t]]) { // (the kerb's last: clear of its rail)
            const x = p.x + nx * (L.hw + o2), z = p.z + nz * (L.hw + o2);
            if (place(t, x, z, rot, FR[t])) { mark(x, z); prev = t; break; }
          }
        }
      }
    }
  }
}
// East Asian streets: telecom and power cables strung from one building's wall straight across the street to the
// building opposite, at second- or third-floor height, on top of the pole-to-pole wires
function streetCables(fw, bgrid, outlines, spans, S) {
  const R = rng(S * 17 + 3);
  const insideAny = (x, z) => { for (const i of bgrid.near(x, z)) { const o = outlines[i]; if (x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1 && inPoly(x, z, o.P)) return o; } return null; };
  for (let o = 0; o < fw.length; o += 12) {
    const ax = fw[o], az = fw[o + 1], bx = fw[o + 2], bz = fw[o + 3], nx = fw[o + 4], nz = fw[o + 5], h = fw[o + 9];
    const L = Math.hypot(bx - ax, bz - az);
    if (L < 6 || h < 6 || R() > 0.4) continue;
    const n = L > 18 ? 2 : 1;
    for (let c = 0; c < n; c++) {
      const t = 0.15 + R() * 0.7, x0 = ax + (bx - ax) * t + nx * 0.12, z0 = az + (bz - az) * t + nz * 0.12;
      let hit = 0;
      for (let d = 3; d < 42; d += 1) { if (insideAny(x0 + nx * d, z0 + nz * d)) { hit = d; break; } }
      if (hit < 9) continue; // nothing opposite, or just a gap between two buildings
      if (x0 < 0 || z0 < 0 || x0 > S || z0 > S) continue;
      const sk = (R() - 0.5) * Math.min(8, hit * 0.4), tx = -nz, tz = nx; // a little skew along the street
      // both ends on a wall, and under its top: on along the skewed line to the wall it really meets (it stopped short
      // of it), and no higher than that building (over a low one the cable ended in the air)
      const ex = nx * hit + tx * sk, ez = nz * hit + tz * sk;
      let far = null, u = 0.7;
      for (; u < 1.3 && !(far = insideAny(x0 + ex * u, z0 + ez * u)); u += 0.2 / hit);
      const own = insideAny(x0 - nx * 0.5, z0 - nz * 0.5), top0 = Math.min(h, own?.h || 0) - 0.6, top1 = (far?.h || 0) - 0.6;
      if (top0 < 4.4 || top1 < 4.4) continue;
      const x1 = x0 + ex * u, z1 = z0 + ez * u;
      const y0 = Math.min(top0, 4.6 + R() * 3.2), y1 = Math.min(y0 + (R() - 0.5) * 2.4, 9, top1);
      spans.push(x0, y0, z0, x1, Math.max(4.2, y1), z1);
      if (R() < 0.5) spans.push(x0 + tx * 0.25, y0 - 0.3, z0 + tz * 0.25, x1 + tx * 0.25, Math.max(4.0, y1 - 0.35), z1 + tz * 0.25);
    }
  }
}
const FOOD = new Set(['cafe', 'restaurant', 'fast_food', 'bar', 'pub', 'bakery', 'ice_cream', 'beer', 'sushi']);

// THE WATER (Earth): the tile's water areas (sea, rivers, lakes, docks, pools) as a WM x WM raster, RGBA:
// R how much of the cell is water (its area, so the shoreline runs smoothly between cells), G the distance to the
// nearest shore (0.5 m per step, up to 127 m: depth, foam and waves follow it), B the kind of water (255 sea, 170
// river / lake / dock, 85 swimming pool). Null when the tile has none. Culverts (brunnel=tunnel) and seasonal water
// are left out. See water/earthWater.js
// how much of each cell of an n x n raster over the tile a polygon covers, added to D (channel c of nc): four lines a
// cell, each span's ends counted by how far into the cell they reach. each(cell): called for every cell it touches
function areaCover(feat, n, D, c, nc, each) {
  const rings = feat.loadGeometry().map((r) => r.map((q) => [(q.x / EXT) * n, (q.y / EXT) * n])), xs = [];
  let y0 = n, y1 = 0, any = false;
  for (const r of rings) for (const q of r) { y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
  // even-odd scanlines over all the rings at once (holes are islands)
  for (let l = Math.max(0, Math.floor(y0 * 4)); l < Math.min(n * 4, Math.ceil(y1 * 4)); l++) {
    const yc = (l + 0.5) / 4, row = (l >> 2) * n;
    xs.length = 0;
    for (const r of rings) for (let i = 0, k = r.length - 1; i < r.length; k = i++) {
      const a = r[k], b = r[i];
      if ((a[1] > yc) !== (b[1] > yc)) xs.push(a[0] + ((yc - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
    }
    xs.sort((a, b) => a - b);
    for (let q = 0; q + 1 < xs.length; q += 2) {
      const a = Math.max(0, xs[q]), b = Math.min(n, xs[q + 1]);
      for (let i = Math.floor(a); i < b; i++) { D[(row + i) * nc + c] += (Math.min(b, i + 1) - Math.max(a, i)) / 4; each?.(row + i); any = true; }
    }
  }
  return any;
}

// WHAT COVERS THE GROUND, from the map (CM x CM cells over the tile, RGBA shares): lawn (parks, gardens, pitches,
// cemeteries), sand, woodland, ice. The satellite photo is 10 m a pixel at best: a park or a beach drawn from it alone
// was a blur without an edge. Null where the map has none. (Scrub, heath and the like are left to the photo.)
const CM = 128, LAWN = new Set(['grass', 'park', 'garden', 'golf_course', 'village_green', 'recreation_ground', 'cemetery', 'allotments', 'meadow', 'grassland']);
function coverMask(vt, land) {
  const D = new Float32Array(CM * CM * 4);
  let any = false;
  const add = (layer, pick) => {
    for (let f = 0; layer && f < layer.length; f++) {
      const feat = layer.feature(f), c = feat.type === 3 ? pick(feat.properties) : -1;
      if (c >= 0) any = areaCover(feat, CM, D, c, 4) || any;
    }
  };
  add(vt.layers.landcover, (p) => (p.class === 'wood' ? 2 : p.class === 'sand' ? 1 : p.class === 'ice' ? 3 : p.class === 'grass' && LAWN.has(p.subclass) ? 0 : -1));
  add(vt.layers.landuse, (p) => (p.class === 'cemetery' || p.class === 'pitch' ? 0 : -1));
  add(land, () => 0);
  if (!any) return null;
  return Uint8Array.from(D, (v) => Math.round(Math.min(1, v) * 255));
}

function waterMask(layer, S) {
  if (!layer) return null;
  const cov = new Float32Array(WM * WM), cls = new Uint8Array(WM * WM);
  const kindOf = (c) => (c === 'ocean' ? 255 : c === 'swimming_pool' ? 85 : c === 'lake' || c === 'river' || c === 'dock' || c === 'pond' ? 170 : 0);
  let any = false;
  for (let f = 0; f < layer.length; f++) {
    const feat = layer.feature(f), p = feat.properties;
    if (feat.type !== 3 || p.brunnel === 'tunnel' || +p.intermittent === 1) continue;
    const kind = kindOf(p.class);
    if (kind) any = areaCover(feat, WM, cov, 0, 1, (c) => { if (kind > cls[c]) cls[c] = kind; }) || any;
  }
  if (!any) return null;
  const out = new Uint8Array(WM * WM * 4), dist = new Float32Array(WM * WM), BIG = 1e9;
  for (let c = 0; c < WM * WM; c++) {
    const k = Math.min(1, cov[c]);
    out[c * 4] = Math.round(k * 255);
    dist[c] = k >= 0.5 ? BIG : 0;
  }
  // chamfer distance to the shore (cells), two passes; the tile's own edges are no shore
  const D1 = 1, D2 = Math.SQRT2;
  for (let j = 0; j < WM; j++) for (let i = 0; i < WM; i++) {
    const c = j * WM + i; let d = dist[c];
    if (d === 0) continue;
    if (i > 0) d = Math.min(d, dist[c - 1] + D1);
    if (j > 0) { d = Math.min(d, dist[c - WM] + D1); if (i > 0) d = Math.min(d, dist[c - WM - 1] + D2); if (i < WM - 1) d = Math.min(d, dist[c - WM + 1] + D2); }
    dist[c] = d;
  }
  for (let j = WM - 1; j >= 0; j--) for (let i = WM - 1; i >= 0; i--) {
    const c = j * WM + i; let d = dist[c];
    if (d === 0) continue;
    if (i < WM - 1) d = Math.min(d, dist[c + 1] + D1);
    if (j < WM - 1) { d = Math.min(d, dist[c + WM] + D1); if (i < WM - 1) d = Math.min(d, dist[c + WM + 1] + D2); if (i > 0) d = Math.min(d, dist[c + WM - 1] + D2); }
    dist[c] = d;
  }
  const m = S / WM;
  for (let c = 0; c < WM * WM; c++) {
    out[c * 4 + 1] = Math.min(255, Math.round(dist[c] * m * 2));
    out[c * 4 + 2] = cls[c] || (out[c * 4] ? 170 : 0);
    out[c * 4 + 3] = 255;
  }
  return out;
}

// The ground's way down to the sea. The elevation data (75 m between points as drawn) knows nothing of the shoreline: a
// hillside just stops at the water, metres up. So for a (WM + 1)² grid of points: how far the ground there is drawn down to
// sea level (1 at the waterline and under the sea, 0 about 26 m inland), and how deep it lies under the sea.
// Not in town, where a quay wall goes down to the water, unless there's a beach.
// The map's tiles carry a margin of 4 cells round them: with it, both sides of a tile's edge come out alike.
const PAD = 4, REACH = 3.6; // (cells)
function shoreEase(vt, urban, S) {
  const M = (WM + 2 * PAD) * 2, sea = new Uint8Array(M * M), sand = new Uint8Array(M * M);
  const fill = (layer, D, want) => {
    let any = false;
    const xs = [];
    for (let f = 0; layer && f < layer.length; f++) {
      const feat = layer.feature(f);
      if (feat.type !== 3 || !want(feat.properties)) continue;
      const rings = feat.loadGeometry().map((r) => r.map((q) => [((q.x / EXT) * WM + PAD) * 2, ((q.y / EXT) * WM + PAD) * 2]));
      let y0 = M, y1 = 0;
      for (const r of rings) for (const q of r) { y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
      for (let j = Math.max(0, Math.floor(y0)); j < Math.min(M, Math.ceil(y1)); j++) {
        const yc = j + 0.5;
        xs.length = 0;
        for (const r of rings) for (let i = 0, k = r.length - 1; i < r.length; k = i++) {
          const a = r[k], b = r[i];
          if ((a[1] > yc) !== (b[1] > yc)) xs.push(a[0] + ((yc - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
        }
        xs.sort((a, b) => a - b);
        for (let q = 0; q + 1 < xs.length; q += 2) for (let i = Math.max(0, Math.round(xs[q])), e = Math.min(M, Math.round(xs[q + 1])); i < e; i++) { D[j * M + i] = 1; any = true; }
      }
    }
    return any;
  };
  if (!fill(vt.layers.water, sea, (p) => p.class === 'ocean' && p.brunnel !== 'tunnel')) return null;
  fill(vt.layers.landcover, sand, (p) => p.class === 'sand');
  // distance (half cells) to the nearest cell that is (or isn't) sea
  const far = (v) => {
    const d = new Float32Array(M * M), r2 = Math.SQRT2;
    for (let k = 0; k < M * M; k++) d[k] = sea[k] === v ? 0 : 1e9;
    const at = (i, j) => (i < 0 || j < 0 || i >= M || j >= M ? 1e9 : d[j * M + i]);
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const k = j * M + i; if (d[k]) d[k] = Math.min(d[k], at(i - 1, j) + 1, at(i, j - 1) + 1, at(i - 1, j - 1) + r2, at(i + 1, j - 1) + r2); }
    for (let j = M - 1; j >= 0; j--) for (let i = M - 1; i >= 0; i--) { const k = j * M + i; if (d[k]) d[k] = Math.min(d[k], at(i + 1, j) + 1, at(i, j + 1) + 1, at(i + 1, j + 1) + r2, at(i - 1, j + 1) + r2); }
    return d;
  };
  const land = far(1), wet = far(0), n = WM + 1, out = new Uint8Array(n * n * 2), cell = S / WM, sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const town = (i, j) => { // (bilinear in the built-up mask)
    const x = Math.min(UM - 1, Math.max(0, (i / WM) * UM - 0.5)), y = Math.min(UM - 1, Math.max(0, (j / WM) * UM - 0.5)), a = Math.floor(x), b = Math.floor(y), a1 = Math.min(UM - 1, a + 1), b1 = Math.min(UM - 1, b + 1), u = x - a, v = y - b;
    return ((urban[b * UM + a] * (1 - u) + urban[b * UM + a1] * u) * (1 - v) + (urban[b1 * UM + a] * (1 - u) + urban[b1 * UM + a1] * u) * v) / 255;
  };
  let any = false;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    // the four half cells round the point: their mean distance to the shore, in cells, inland positive
    const k = (j + PAD) * 2 * M + (i + PAD) * 2;
    let d = 0, beach = 0;
    for (const q of [k, k - 1, k - M, k - M - 1]) { d += (land[q] - wet[q]) / 8; beach += sand[q] / 4; }
    if (d > REACH) continue;
    const p = d <= 0 ? 1 : (1 - sm(0, REACH, d)) * Math.max(beach, 1 - sm(0.35, 0.75, town(i, j)));
    out[(j * n + i) * 2] = Math.round(p * 255);
    // (from a third of a cell out: begun at the shoreline itself, the straight run between two points had the ground
    // down under the water before the water began, and you saw in under its edge)
    out[(j * n + i) * 2 + 1] = Math.round(Math.min(3, Math.max(0, -d - 0.35) * cell * 0.15) * 80);
    any ||= p > 0;
  }
  return any ? out : null;
}

let tileURL = null;
async function template() {
  if (tileURL) return tileURL;
  const j = await (await fetch('https://tiles.openfreemap.org/planet')).json();
  return (tileURL = j.tiles[0]);
}

// is tile point (x, z) where a zone's survey has nothing (outside its square too)? (plateauGaps.js)
const gapBits = {};
function gapsOf(id, x0, z0, x1, z1) {
  const G = PLATEAU_GAPS[id];
  if (!G) return null;
  const B = (gapBits[id] ||= Uint8Array.from(atob(G.bits), (c) => c.charCodeAt(0)));
  return (x, z) => {
    if (x < x0 || x > x1 || z < z0 || z > z1) return true;
    const i = Math.min(G.n - 1, Math.floor(((x - x0) / (x1 - x0)) * G.n)), j = Math.min(G.n - 1, Math.floor(((z - z0) / (z1 - z0)) * G.n)), k = j * G.n + i;
    return (B[k >> 3] >> (k & 7) & 1) === 1;
  };
}
self.onmessage = async (e) => {
  const { id, z, x, y, S } = e.data;
  try {
    const url = (await template()).replace('{z}', z).replace('{x}', x).replace('{y}', y);
    const r = await fetch(url);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const vt = new VectorTile(new Pbf(new Uint8Array(await r.arrayBuffer())));
    const N = 2 ** z, lon = ((x + 0.5) / N) * 360 - 180;
    const lat = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / N))) * (180 / Math.PI);
    const region = { asia: lon > 60 && lon < 150 && lat > -12 && lat < 55, americas: lon < -30, lat, lon };
    // the local architecture: European city blocks (Haussmann in France), London brick, Mediterranean ochre,
    // New York walk-ups
    region.eu = lon > -10 && lon < 30 && lat > 36 && lat < 60;
    region.uk = lon > -8.2 && lon < 1.9 && lat > 49.9 && lat < 58.7;
    region.fr = region.eu && !region.uk && lon > -5 && lon < 8.3 && lat > 42.3 && lat < 51.1;
    region.south = region.eu && lat < 44.5;
    region.nyc = lon > -80 && lon < -70 && lat > 38 && lat < 43;
    region.sg = lat > 1.15 && lat < 1.48 && lon > 103.6 && lon < 104.1;
    region.lht = region.uk || region.sg || (lon > 128 && lon < 146 && lat > 30 && lat < 46); // drive on the left: Britain, Singapore, Japan
    region.wired = (region.asia && !region.sg) || (region.americas && !region.nyc); // power on poles along the street (Manhattan's and Singapore's runs underground)
    // shops and the like, with their real names (ground floor only)
    const pois = [], worship = [];
    const P = vt.layers.poi, k = S / EXT;
    if (vt.layers.transportation) vt.layers.transportation = onTheLevel(withRamps(vt.layers.transportation, k, surveyedBy(x, y, N, S)), k, spotsOf(x, y, N, S));
    if (P) for (let i = 0; i < P.length; i++) {
      const f = P.feature(i), p = f.properties;
      // (a synagogue, a temple or a shrine isn't a church; one whose faith isn't mapped is taken for one, but not in Asia)
      if (p.class === 'place_of_worship' && f.type === 1 && (p.subclass === 'christian' || (!region.asia && (p.subclass === 'muslim' || !p.subclass || p.subclass === 'place_of_worship')))) {
        const g = f.loadGeometry()[0][0];
        worship.push({ x: g.x * k, z: g.y * k, flat: p.subclass === 'muslim' });
      }
      if (!SHOPS.has(p.class) && !SHOPS.has(p.subclass)) continue;
      if (p.level && +p.level !== 0) continue;
      const name = p['name:latin'] && (!region.asia || region.sg) ? p['name:latin'] : p.name;
      if (!name || f.type !== 1) continue;
      const g = f.loadGeometry()[0][0];
      pois.push({ x: g.x * k, z: g.y * k, name: String(name).slice(0, 28), cls: SHOPS.has(p.subclass) ? p.subclass : p.class });
    }
    // landmarks in this tile (tile metres)
    // grounds: the landmarks' own terraces, as outlines; open: their open ground; quiet: where buildings stay plain;
    // hung: the bridges among them, [x, z, sin, cos of the way they run, half length, half width, the class of road that
    // climbs to them, from and to where along them the model itself carries the road]
    const skip = [], grounds = [], open = [], quiet = [], hung = [], squares = [], lifts = []; let shell = null; // (squares: paved outlines of their own)
    for (const L of LANDMARKS) {
      const fx = ((L.lon + 180) / 360) * N - x;
      const s2 = Math.sin((L.lat * Math.PI) / 180);
      const fy = (0.5 - Math.log((1 + s2) / (1 - s2)) / (4 * Math.PI)) * N - y;
      if (fx > -0.05 && fx < 1.05 && fy > -0.05 && fy < 1.05) skip.push([fx * S, fy * S, L.clear, 0, L.bare && 'bare']);
      if (L.within && fx > -0.5 && fx < 1.5 && fy > -0.5 && fy < 1.5) skip.push([0, 0, 0, 0, '', null, (X, Z) => inOutline(L.within, X - fx * S, fy * S - Z)]);
      if (L.raise && fx > -0.2 && fx < 1.2 && fy > -0.2 && fy < 1.2) lifts.push([fx * S + L.raise.at[0], fy * S - L.raise.at[1], L.raise.up]);
      if (L.id === 'ohashi' && fx > -0.2 && fx < 1.2 && fy > -0.2 && fy < 1.2) shell = [fx * S, fy * S];
      if (L.also && fx > -0.7 && fx < 1.7 && fy > -0.7 && fy < 1.7) for (const [e, n, r] of L.also) skip.push([fx * S + e, fy * S - n, r, 0, L.bare && 'bare']);
      if (L.grounds && fx > -0.05 && fx < 1.05 && fy > -0.05 && fy < 1.05) {
        const r = L.grounds, X = fx * S, Z = fy * S, P = Array.from({ length: 32 }, (_, i) => (i % 2 ? Z + r * Math.sin(((i >> 1) * Math.PI) / 8) : X + r * Math.cos(((i >> 1) * Math.PI) / 8)));
        grounds.push({ P, x0: X - r, z0: Z - r, x1: X + r, z1: Z + r });
      }
      if (L.open && fx > -0.2 && fx < 1.2 && fy > -0.2 && fy < 1.2) {
        const X = fx * S, Z = fy * S, r = L.open, P = [];
        for (let a = 0; a < 16; a++) P.push(X + r * Math.cos(a * Math.PI / 8), Z + r * Math.sin(a * Math.PI / 8));
        open.push({ P, x0: X - r, z0: Z - r, x1: X + r, z1: Z + r, at: [X, Z, r] });
      }
      if (L.paved && fx > -0.05 && fx < 1.05 && fy > -0.05 && fy < 1.05) {
        const P = L.paved.flatMap(([e, n]) => [fx * S + e, fy * S - n]), X = P.filter((_, i) => i % 2 === 0), Z = P.filter((_, i) => i % 2);
        squares.push({ P, x0: Math.min(...X), z0: Math.min(...Z), x1: Math.max(...X), z1: Math.max(...Z) });
      }
      if (L.plain && fx > -0.2 && fx < 1.2 && fy > -0.2 && fy < 1.2) quiet.push([fx * S, fy * S, L.plain]);
      if (L.deck && fx > -1 && fx < 2 && fy > -1 && fy < 2) hung.push([fx * S, fy * S, Math.sin((L.heading * Math.PI) / 180), Math.cos((L.heading * Math.PI) / 180), L.deck.half, L.deck.wide ?? 30, L.deck.climb && L.deck.cls, L.deck.span?.[0] ?? -L.deck.half, L.deck.span?.[1] ?? L.deck.half]);
    }
    // (nothing of the map's stands over a highway's cut but where that is a tunnel: roadCut.js has its houses)
    const cut = cutOfTile(x, y, S);
    if (cut) skip.push([0, 0, 0, 0, 'bare', null, (X, Z) => { const [s, c] = cut.at(X, Z); return inCut(cut.C, s, c, 4) && !inBore(cut.C, s); }]);
    // PLATEAU zones over this tile: the zone draws its own buildings there
    const mercY = (lat) => { const s2 = Math.sin((lat * Math.PI) / 180); return (0.5 - Math.log((1 + s2) / (1 - s2)) / (4 * Math.PI)) * N - y; };
    for (const Z of PLATEAU_ZONES) {
      const B = zoneBox(Z), x0 = ((B.w + 180) / 360) * N - x, x1 = ((B.e + 180) / 360) * N - x, z0 = mercY(B.n), z1 = mercY(B.s);
      if (x1 > 0 && x0 < 1 && z1 > 0 && z0 < 1) skip.push([x0 * S, z0 * S, x1 * S, z1 * S, 'box', gapsOf(Z.id, x0 * S, z0 * S, x1 * S, z1 * S)]);
    }
    const B = vt.layers.building ? buildings(vt.layers.building, S, region, pois, skip, streetIndex(vt.layers.transportation, S), worship, quiet, deckIndex(vt.layers.transportation, S), laneIndex(vt.layers.transportation, S), lifts) : null;
    const b = B?.out || null;
    const gone = grounds.concat(B?.gone || []);
    const dense = (b?.count || 0) > 250;
    const water = waterMask(vt.layers.water, S);
    const round = new Map(), nextDoor = async (dx, dy) => { const n = await fetch((await template()).replace('{z}', z).replace('{x}', (x + dx + N) % N).replace('{y}', y + dy)); return n.ok ? onTheLevel(withRamps(new VectorTile(new Pbf(new Uint8Array(await n.arrayBuffer()))).layers.transportation, k, surveyedBy((x + dx + N) % N, y + dy, N, S)), k, spotsOf((x + dx + N) % N, y + dy, N, S)) : null; }, nextTo = (dx, dy) => { const q = dx + ',' + dy; if (!round.has(q)) round.set(q, nextDoor(dx, dy)); return round.get(q); }; // (the tiles round it, each read once)
    const rd = vt.layers.transportation ? roads(vt.layers.transportation, S, region, dense, B?.grid || new Grid(48), B?.outlines || [], water, hung, squares, skip.filter((q) => q[4] === 'box'), await railsRound(vt.layers.transportation, k, EXT, (p) => (ROAD[p.class] && ROAD[p.class][1] < 2 ? ROAD[p.class][0] : null), nextTo), cut, vt.layers.transportation_name, shell, lanesOfTile(x, y)) : null;
    if (rd) rd.areas = rd.lines.areas.map((q) => q[0]);
    if (rd && B) { rd.cuts = roadCuts(rd.lines, B.grid, B.outlines, S); rd.edge = rd.cuts.edge; rd.meets = !!rd.cuts.meets; }
    const land = cut && landOf(cut, EXT / S);
    if (rd) greenery([
      [land, (p) => p.per],
      // (not the map's park layer: those are national parks and protected sites, the Grand Canyon or the desert round the
      // Pyramids, planted like a city park. City parks are in the ground cover)
      [vt.layers.landcover, (p) => (p.class === 'wood' ? 55 : p.class === 'grass' && (p.subclass === 'park' || p.subclass === 'garden' || p.subclass === 'village_green' || p.subclass === 'recreation_ground' || p.subclass === 'cemetery') ? 90 : p.class === 'grass' ? 260 : 0)],
      [vt.layers.landuse, (p) => (p.class === 'cemetery' ? 120 : 0)],
    ], S, region, B?.grid || new Grid(48), B?.outlines || [], rd.items, lat, water, rd.lines, gone.concat(open, squares));
    if (rd && b) shopfronts(b.signs, region, B.grid, B.outlines, rd.items, S, rd.lines, B.doorsAt);
    if (rd && b && region.asia && region.wired && rd.spans) streetCables(b.fwall, B.grid, B.outlines, rd.spans, S);
    if (rd) offRoads(rd.items, [...rd.lines, ...(rd.tunnels?.ways || []).flatMap((w) => [0, 1].flatMap((e) => { // (nor in a tunnel's open cut)
      const R = w.ends[e].R; if (!R) return [];
      const P = []; for (let i = 0; i < w.run.length; i++) if ((e ? w.total - w.run[i] : w.run[i]) < R + 5) P.push(w.pts[i * 2], w.pts[i * 2 + 1]);
      return [{ cls: w.cls, pts: P, hw: Math.max(...w.hi, ...w.lo) + 1.2 }];
    }))], S);
    if (rd) { offTracks(rd.lines, rd.items); rd.yards = yardsOf(vt, k); }
    { const D = rd && z === 14 && deckOf(x, y); if (D) { const I = rd.items; let w = 0; for (let i = 0; i + 5 < I.length; i += 6) if (!inDeck(D.ring, I[i + 1], I[i + 2], 0.8)) for (let e = 0; e < 6; e++) I[w++] = I[i + e]; I.length = w; } } // (a deck over the tracks has plants of its own: trackDeck.js)
    if (rd) cutGreen(vt, k, S, rd.lines, rd.items, (x, z) => { for (const i of B?.grid.near(x, z) || []) { const o = B.outlines[i]; if (x > o.x0 - 1 && x < o.x1 + 1 && z > o.z0 - 1 && z < o.z1 + 1) return true; } return false; });
    if (rd && cut) { // (in a highway's cut grows only what was planted there)
      const own = plantsOf(cut, S), keep = [];
      if (own.length) { for (let i = 0; i + 5 < rd.items.length; i += 6) { const [s, c] = cut.at(rd.items[i + 1], rd.items[i + 2]); if (!inCut(cut.C, s, c, 0.3) || roofed(cut.C, s, c)) for (let q = 0; q < 6; q++) keep.push(rd.items[i + q]); } rd.items = keep.concat(own); }
    }
    if (rd && b) { for (const v of b.roofItems) rd.items.push(v); b.roofItems = null; }
    if (rd) for (const k of ['items', 'wires', 'spans']) if (Array.isArray(rd[k])) rd[k] = Float32Array.from(rd[k]);
    const { urban, built } = urbanMask(gone.concat(B?.outlines || []), rd?.lines || [], S, skip), cover = coverMask(vt, land);
    const shore = shoreEase(vt, urban, S);
    const transfer = [urban.buffer, built.buffer];
    if (cover) transfer.push(cover.buffer);
    if (shore) transfer.push(shore.buffer);
    if (water) transfer.push(water.buffer);
    for (const o of [b, rd, rd?.kit]) if (o) for (const v of Object.values(o)) if (ArrayBuffer.isView(v)) transfer.push(v.buffer);
    // the railway underground, its walkways and the stations (railWorker.js)
    const rail = railways(vt, S, S / EXT, region, vt.layers.transportation && (await mouthsRound(vt.layers.transportation, k, EXT, nextTo)));
    self.postMessage({ id, b, rd, region, dense, urban, built, cover, water, shore, rail, open: open.map((o) => o.at), gates: B?.gates || [] }, transfer);
  } catch (err) {
    self.postMessage({ id, error: String(err) });
  }
};
