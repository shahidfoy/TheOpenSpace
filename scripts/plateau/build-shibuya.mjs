// SHIBUYA FROM PLATEAU: Japan MLIT's open 3D city model of Shibuya-ku (2025 edition, spec V5) cut to a square round
// the Scramble and packed for the game: public/plateau/shibuya/.
//
//   node scripts/plateau/build-shibuya.mjs [path to the unpacked 3D Tiles folder]
//
// Source: 「3D都市モデル（Project PLATEAU）渋谷区（2025年度）」（国土交通省）
//   https://www.geospatial.jp/ckan/dataset/plateau-13113-shibuya-ku-2025  (PDL1.0, compatible with CC BY 4.0)
// The download (13113_shibuya-ku_pref_2025_3dtiles_mvt_1_op.zip, ~637 MB) stays outside the repo; unpack its bldg lod2
// (no texture), tran lod3, frn lod3, veg lod3 and brid lod2 folders and point this at them.
//
// What comes out, per 350 m chunk (a 4 x 4 grid over 1.4 km): the buildings (LOD2.2 shapes; the game's facade shader
// draws their windows and shopfronts from each building's recorded use and height), the road surfaces (LOD3:
// carriageway, junction, pavement and islands), the street furniture (LOD3, from a vehicle laser survey: crossing
// stripes, lane and stop lines, gutters, manholes, tactile paving, signals, lamps, signs, fences, subway entrances),
// the street trees (LOD3) and the bridges (LOD2). And for the whole square: the ground, a 2 m height grid made from
// the road surfaces and building bases, with a mask of what the roads and buildings already cover.
// Everything is in metres east (x), up (y, above the geoid, roughly mean sea level) and south (z) of the anchor.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { MeshoptEncoder } from 'meshoptimizer';
import { readB3dm, primitives, geodetic, leaves } from './b3dm.mjs';
import { Scramble, LOOKS, FRAMES } from './scramble.mjs';
import { frameLine, nearLine, clipAbove, buildFrame } from './frame.mjs';
import { dressBridge, splitTowers } from './bridgeDetail.mjs';
import { Carve } from './carve.mjs';
import { Bores, roadOpenings, stripOpening } from './bore.mjs';
import { missingRoads } from './roadsFirst.mjs';
import { PASSAGES, REBUILT } from './passages-shibuya.mjs';
import { RAILWAY, RAIL_CLEAR } from './rail-shibuya.mjs';
import { Signage, nearCore } from './signage.mjs';
import { Shopfronts } from './shopfronts.mjs';
import { buildExpressway } from './expressway.mjs';
import { StreetDetail } from './streetDetail.mjs';
import { decode, forget, sampleTri, settle } from './photoColour.mjs';

const SRC = process.argv[2] || 'C:/TAMAMO/game-assets/plateau/x';
const OUT = path.resolve(process.argv[3] || 'public/plateau/shibuya');
const PRE = '13113_shibuya-ku_pref_2025_citygml_1_op_';
// the anchor: the middle of the Scramble; the square runs HALF metres each way
const ANCHOR = { lat: 35.6595, lon: 139.7005 };
const HALF = 700, CN = 4, CS = (HALF * 2) / CN;
const GEOID = 36.75; // (the geoid over Shibuya, m above the ellipsoid: PLATEAU's heights are ellipsoidal; the game
//                      lines the result up with its own terrain anyway, see src/render/osm/plateau.js)
const CELL = 2, GN = (HALF * 2) / CELL;

// ---------------------------------------------------------------- local frame (east, up, south of the anchor)
const D = Math.PI / 180, A = 6378137, F = 1 / 298.257222101, E2 = F * (2 - F);
const ecef = (lat, lon, h) => {
  const s = Math.sin(lat * D), N = A / Math.sqrt(1 - E2 * s * s);
  return [(N + h) * Math.cos(lat * D) * Math.cos(lon * D), (N + h) * Math.cos(lat * D) * Math.sin(lon * D), (N * (1 - E2) + h) * s];
};
const O = ecef(ANCHOR.lat, ANCHOR.lon, 0);
const sl = Math.sin(ANCHOR.lat * D), cl = Math.cos(ANCHOR.lat * D), so = Math.sin(ANCHOR.lon * D), co = Math.cos(ANCHOR.lon * D);
const EAST = [-so, co, 0], NORTH = [-sl * co, -sl * so, cl], UP = [cl * co, cl * so, sl];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function local(pos, nrm) { // ECEF vertices → [x, y, z] local (y: height above the geoid), normals likewise
  const n = pos.length / 3, P = new Float64Array(n * 3), N = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const d = [pos[i * 3] - O[0], pos[i * 3 + 1] - O[1], pos[i * 3 + 2] - O[2]];
    const g = geodetic(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
    P[i * 3] = dot(d, EAST); P[i * 3 + 1] = g.h - GEOID; P[i * 3 + 2] = -dot(d, NORTH);
    if (nrm) { const v = [nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2]]; N[i * 3] = dot(v, EAST); N[i * 3 + 1] = dot(v, UP); N[i * 3 + 2] = -dot(v, NORTH); }
  }
  return { P, N, has: !!nrm };
}
const inBox = (x, z) => x > -HALF && x < HALF && z > -HALF && z < HALF;
const chunkOf = (x, z) => Math.min(CN - 1, Math.max(0, Math.floor((x + HALF) / CS))) + CN * Math.min(CN - 1, Math.max(0, Math.floor((z + HALF) / CS)));
const dLat = (HALF + 60) / 111195, dLon = (HALF + 60) / (111195 * cl);
const BOX = { s: ANCHOR.lat - dLat, n: ANCHOR.lat + dLat, w: ANCHOR.lon - dLon, e: ANCHOR.lon + dLon };

// ---------------------------------------------------------------- what each surface is (kept in the vertex as a code)
const ROAD = { 車道部: 1, 車道交差部: 2, 歩道部: 3, 島: 4 };
// 5: a shopping lane's paving. Udagawa-cho and Center Gai (センター街: tiled over the old Udagawa river culvert by
// its shopkeepers in the 1970s) are lanes of shops paved flush from wall to wall, people walking down the middle;
// the survey has them as carriageway with no pavement, which drew a ragged strip of asphalt between shopfronts.
// Inside this box (local metres: x east, z south of ANCHOR), a carriageway with no pavement beside it is paved
const LANES = { x0: -390, x1: -15, z0: -415, z1: 5 };
// street furniture by frn:function: the codes the game colours (src/render/osm/plateau.js FRN)
const FRN = {
  横断歩道: 10, 停止線: 11, 車線境界線: 12, 区画線: 12, 車道外側線: 12, 車道中央線: 13, 道路標示: 14, 規制標示: 14, 指示標示: 14,
  点字ブロック: 20, マンホール: 21, 側溝: 22, 電線共同溝: 23,
  '柵・壁': 30, 柱: 31, 照明施設: 32, 交通信号機: 33, 規制標識: 34, 指示標識: 34, 警戒標識: 34, 補助標識: 35, 案内標識: 36,
  '看板（自立式）': 37, 停留所: 38, 地下出入口: 39, 立像: 40, 電話ボックス: 41, 郵便ポスト: 42, 視線誘導標: 43, 道路情報管理施設: 44,
};
const FRN_OTHER = 49;
const TRUNK = 60, CROWN = 61, BRIDGE = 70;

// ---------------------------------------------------------------- building styles (as the map's buildings: osmWorker)
// style 0 glass tower, 1 office (stone/concrete), 2 mid-rise, 3 small block / apartments, 4 house, 5 big low box
// (warehouse, mall), 6 brick walk-up, 7 Haussmann. Flags: 1 no windows, 2 shopfront, 8 small tile cladding,
// 16 dark plinth, 32 coloured trims.
const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
function styleOf(usage, H, area, hash) {
  const r = (n) => ((hash >>> n) & 1023) / 1024;
  let style;
  if (H >= 45) style = r(0) < 0.6 ? 0 : 1;
  else if (usage === '住宅' && H <= 10) style = 4;
  else if (area > 2500 && H < 16) style = 5;
  else if (usage === '業務施設' && H >= 20) style = r(0) < 0.3 ? 0 : 1;
  else if (usage === '文教厚生施設' || usage === '官公庁施設') style = 1;
  else if (H >= 20) style = r(0) < 0.15 ? 1 : 2;
  else style = r(0) < 0.55 ? 3 : 2;
  const midrise = style === 1 || style === 2 || style === 3;
  const shop = (usage === '商業施設' || usage === '店舗等併用住宅' || (usage === '業務施設' && r(5) < 0.6) || (usage === '不明' && r(5) < 0.5)) && H > 5;
  const flags = (shop ? 2 : 0) + (midrise && H < 45 && r(3) < 0.45 ? 8 : 0) + (midrise && r(7) < (shop ? 0.75 : 0.45) ? 16 : 0) + ((style === 2 || style === 3) && r(11) < 0.5 ? 32 : 0);
  return { style, flags };
}

// ---------------------------------------------------------------- collected geometry, per chunk and layer
let sampled = 0, faces = 0;
const chunks = Array.from({ length: CN * CN }, () => ({ bldg: mk(), road: mk(), frn: mk(), veg: mk(), brid: mk(), table: [] }));
function mk() { return { P: [], N: [], K: [], I: [], C: [], fixed: new Set() }; }
// tri: list of vertex indices (triangles) into P/N; code per vertex or a number; col (optional) per vertex: 4 bytes
// (the photo's colour, sRGB, and the glass share; 0 in the last when the face has no photo)
function addTris(L, P, N, tri, code, col) {
  const map = new Map();
  for (const v of tri) {
    let j = map.get(v);
    if (j === undefined) {
      j = L.P.length / 3; map.set(v, j);
      L.P.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); L.N.push(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]);
      L.K.push(typeof code === 'function' ? code(v) : code);
      if (col) { const c = col(v); L.C.push(c[0], c[1], c[2], c[3]); if (c[4]) L.fixed?.add(L.C.length / 4 - 1); }
    }
    L.I.push(j);
  }
}
const triNormal = (P, a, b, c) => {
  const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
  const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1;
  return [nx / l, ny / l, nz / l, l / 2];
};
// a layer's features: per batch id, its triangles (vertex indices), from every primitive of every leaf tile. A
// tile's primitives are merged first: a textured tile has a building's photographed faces in one primitive and the
// rest in another, and a building must come out whole. uv / imgs / tex: the photo coordinates, and per vertex which
// of the tile's decoded photos (-1: none)
async function eachFeature(layer, fn) {
  const dir = path.join(SRC, PRE + layer);
  const L = leaves(path.join(dir, 'tileset.json'), BOX);
  let n = 0;
  sampled = faces = 0;
  for (const l of L) {
    const { doc, bt, rtc } = await readB3dm(path.join(dir, l.uri));
    forget();
    const prims = primitives(doc, rtc), imgs = [];
    let nv = 0, ni = 0;
    for (const p of prims) { nv += p.pos.length / 3; ni += p.idx.length; }
    const P = new Float64Array(nv * 3), N = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), tex = new Int16Array(nv).fill(-1);
    const idx = new Uint32Array(ni), batch = new Uint32Array(nv);
    let vo = 0, io = 0;
    for (const p of prims) {
      const k = p.pos.length / 3, L2 = local(p.pos, p.nrm);
      P.set(L2.P, vo * 3); N.set(L2.N, vo * 3);
      if (p.batch) batch.set(p.batch, vo);
      if (p.uv) { uv.set(p.uv, vo * 2); imgs.push(await decode(p.texture)); tex.fill(imgs.length - 1, vo, vo + k); }
      for (let t = 0; t < p.idx.length; t++) idx[io + t] = p.idx[t] + vo;
      if (!L2.has) for (let t = 0; t < p.idx.length; t += 3) { // (no normals: flat ones per triangle, on its corners)
        const a = p.idx[t] + vo, b = p.idx[t + 1] + vo, c = p.idx[t + 2] + vo, [nx, ny, nz] = triNormal(P, a, b, c);
        for (const v of [a, b, c]) { N[v * 3] = nx; N[v * 3 + 1] = ny; N[v * 3 + 2] = nz; }
      }
      vo += k; io += p.idx.length;
    }
    const by = new Map();
    for (let t = 0; t < idx.length; t += 3) {
      const b = batch[idx[t]];
      let a = by.get(b); if (!a) by.set(b, (a = []));
      a.push(idx[t], idx[t + 1], idx[t + 2]);
    }
    for (const [b, tri] of by) { fn({ P, N, tri, uv, imgs, tex, attr: (k) => bt[k]?.[b], json: () => { const a = bt.attributes?.[b]; return typeof a === 'string' ? JSON.parse(a) : a || {}; } }); n++; }
  }
  console.log(`${layer}: ${L.length} tiles, ${n} features`);
  if (faces) console.log(`  faces with a photo colour: ${sampled} of ${faces}`);
}
const centre = (P, tri) => { let x = 0, z = 0; for (const v of tri) { x += P[v * 3]; z += P[v * 3 + 2]; } return [x / tri.length, z / tri.length]; };

// ---------------------------------------------------------------- the ground grid (filled as the layers go by)
const GH = new Float32Array(GN * GN).fill(Infinity); // lowest road surface or building base per cell
const MASK = new Uint8Array(GN * GN); // 1 road surface, 2 building
function raster(P, tri, val, bit) { // each up-facing triangle's cells: its height there (or val), the lowest kept
  for (let t = 0; t < tri.length; t += 3) {
    const a = tri[t], b = tri[t + 1], c = tri[t + 2];
    const [, ny] = triNormal(P, a, b, c);
    if (Math.abs(ny) < 0.35) continue;
    const ax = P[a * 3], az = P[a * 3 + 2], bx = P[b * 3], bz = P[b * 3 + 2], cx = P[c * 3], cz = P[c * 3 + 2];
    const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(det) < 1e-9) continue;
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx, cx) + HALF) / CELL)), i1 = Math.min(GN - 1, Math.floor((Math.max(ax, bx, cx) + HALF) / CELL));
    const j0 = Math.max(0, Math.floor((Math.min(az, bz, cz) + HALF) / CELL)), j1 = Math.min(GN - 1, Math.floor((Math.max(az, bz, cz) + HALF) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = -HALF + (i + 0.5) * CELL, z = -HALF + (j + 0.5) * CELL;
      const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / det, l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / det, l3 = 1 - l1 - l2;
      if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
      const h = val ?? l1 * P[a * 3 + 1] + l2 * P[b * 3 + 1] + l3 * P[c * 3 + 1];
      const k = j * GN + i;
      MASK[k] |= bit;
      if (h < GH[k]) GH[k] = h;
    }
  }
}

// ---------------------------------------------------------------- the layers
await MeshoptEncoder.ready;
console.log('reading PLATEAU from', SRC);
const scramble = new Scramble(ANCHOR);
const spans = []; // (buildings over the street, open underneath: LOOKS span)
// the carriageways first, for carve.mjs: what stands on them opens up over them
const carve = new Carve(), paved = new Carve(); // (paved: every surface of the street, pavements too)
await eachFeature('tran_3dtiles_lod3', ({ P, tri, attr }) => {
  paved.road(P, tri);
  const kind = ROAD[attr('tran:function')] || 1;
  if (kind === 1 || kind === 2) carve.road(P, tri);
});
const footprint = new Map(); // 1 m cells under a building → its foot's height
await eachFeature('bldg_3dtiles_13113_shibuya-ku_lod2', ({ P, tri }) => {
  let lo = Infinity; for (const v of tri) lo = Math.min(lo, P[v * 3 + 1]);
  for (let t = 0; t < tri.length; t += 3) {
    const [a, b, c] = [tri[t], tri[t + 1], tri[t + 2]].map((v) => [P[v * 3], P[v * 3 + 2]]), det = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    if (Math.abs(det) < 0.05) continue;
    for (let i = Math.floor(Math.min(a[0], b[0], c[0])); i <= Math.max(a[0], b[0], c[0]); i++) for (let j = Math.floor(Math.min(a[1], b[1], c[1])); j <= Math.max(a[1], b[1], c[1]); j++) {
      const x = i + 0.5, z = j + 0.5, u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (z - c[1])) / det, v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (z - c[1])) / det;
      if (u >= 0 && v >= 0 && u + v <= 1) footprint.set(i * 65536 + j, Math.min(lo, footprint.get(i * 65536 + j) ?? Infinity));
    }
  }
});
const gaps = missingRoads((x, z) => carve.levels(x, z), (x, z) => footprint.has(Math.floor(x) * 65536 + Math.floor(z)), HALF, (x, z) => { const l = paved.levels(x, z); return l.length ? Math.min(...l) : null; }, (x, z) => footprint.get(Math.floor(x) * 65536 + Math.floor(z))); // (the streets the survey lost under buildings: roadsFirst.mjs)
for (const g of gaps) carve.road(g.P, g.tri);
// the ways on foot through a building (the station's exits), a storey high
const foot = new Carve(4.3);
for (const q of PASSAGES) foot.road(q.flat(), [0, 1, 2, 0, 2, 3]);
// and the railway, with its own headroom: the station's buildings stood solid across its tracks and platforms
const rails = new Carve(RAIL_CLEAR);
let railGone = 0;
const below = new Carve(RAIL_CLEAR);
for (let i = 0; i + 1 < RAILWAY.length; i++) {
  const P = [RAILWAY[i], RAILWAY[i + 1]].flatMap(([x, z, y, x2, z2, y2]) => [x, y, z, x2, y2, z2]);
  rails.road(P, [0, 1, 2, 1, 3, 2]);
  if (i >= 4 && i < 20) below.road(P, [0, 1, 2, 1, 3, 2]);
}
// what is taken out of the buildings, clean (bore.mjs): over the carriageways, the ways on foot, the railway
const bores = new Bores([...roadOpenings((x, z) => carve.levels(x, z), footprint, carve.clear), ...PASSAGES.map((q) => stripOpening([[q[0][0], q[0][2], q[0][1], q[3][0], q[3][2], q[3][1]], [q[1][0], q[1][2], q[1][1], q[2][0], q[2][2], q[2][1]]], 'foot', foot.clear)), stripOpening(RAILWAY, 'rail', RAIL_CLEAR)]);
const signage = new Signage();
const shops = new Shopfronts(LANES); // (the lanes' shop fronts: shopfronts.mjs)
const street = new StreetDetail(); // (kerbs, gutters, grates, lamps, rails off the survey's roads: streetDetail.mjs) // (rooftop billboards and blade signs: signage.mjs) // (what the survey leaves out at the crossing: scramble.mjs)

// buildings: kept whole by their centre; each one's base, height, use and facade style in the chunk's table
await eachFeature('bldg_3dtiles_13113_shibuya-ku_lod2', ({ P, N, tri, uv, imgs, tex, attr }) => {
  const [cx, cz] = centre(P, tri);
  if (!inBox(cx, cz)) return;
  if (REBUILT.some((r) => r.is(P, tri))) { console.log('left out, built in the game:', REBUILT.find((r) => r.is(P, tri)).id); return; }
  let lo = Infinity, hi = -Infinity, area = 0;
  for (const v of tri) { lo = Math.min(lo, P[v * 3 + 1]); hi = Math.max(hi, P[v * 3 + 1]); }
  for (let t = 0; t < tri.length; t += 3) { const n = triNormal(P, tri[t], tri[t + 1], tri[t + 2]); if (n[1] > 0.35) area += n[3] * n[1]; }
  const H = +attr('bldg:measuredHeight') > 0 ? +attr('bldg:measuredHeight') : hi - lo;
  const id = String(attr('gml_id') || `${cx.toFixed(1)},${cz.toFixed(1)}`);
  const hash = hashStr(id);
  let { style, flags } = styleOf(attr('bldg:usage'), H, area, hash);
  // the nightlife core round the Scramble, Dogenzaka and Center-gai: shops on every street front, lit up at night
  if (H > 5 && nearCore(cx, cz) > 0.25) flags |= 2 | 64;
  shops.building(P, tri, lo, H, hash, (flags & 2) !== 0 && H < 60 && style !== 4); // (and beyond the lanes: buildings with a shop ground floor)
  const C = chunks[chunkOf(cx, cz)];
  const bi = C.table.length;
  C.table.push([style, (hash % 997) / 997, +H.toFixed(1), flags, +lo.toFixed(2), +hi.toFixed(2), hash % 4096, +(attr('bldg:storeysAboveGround') || 0)]);
  // each face's real colour and glass share, from the photos (photoColour.mjs), spread onto its corners
  const F = [];
  for (let t = 0; t < tri.length; t += 3) {
    const n = triNormal(P, tri[t], tri[t + 1], tri[t + 2]);
    const ti = tex[tri[t]];
    F.push({ roof: Math.abs(n[1]) > 0.5, down: n[1] < -0.5, a: n[3], s: ti >= 0 ? sampleTri(imgs[ti], uv, tri[t], tri[t + 1], tri[t + 2], n[3]) : null });
  }
  settle(F);
  // (faces the survey didn't photograph: the building's own mean wall or roof colour)
  for (const roof of [false, true]) {
    let w = 0; const m = [0, 0, 0, 0];
    for (const f of F) if (f.s && f.roof === roof) { w += f.s.w; for (let k = 0; k < 3; k++) m[k] += f.s.rgb[k] * f.s.w; m[3] += f.s.glass * f.s.w; }
    if (w > 0) for (const f of F) if (!f.s && f.roof === roof) f.s = { rgb: m.slice(0, 3).map((v) => v / w), glass: m[3] / w, w: Math.max(0.01, f.a) };
  }
  // the landmarks' own looks (scramble.mjs LOOKS)
  let lookStyle = null, spanned = false;
  let bx0 = Infinity, bx1 = -Infinity, bz0 = Infinity, bz1 = -Infinity;
  for (const v of tri) { bx0 = Math.min(bx0, P[v * 3]); bx1 = Math.max(bx1, P[v * 3]); bz0 = Math.min(bz0, P[v * 3 + 2]); bz1 = Math.max(bz1, P[v * 3 + 2]); }
  const look = LOOKS.find((k) => k.at[0] > bx0 && k.at[0] < bx1 && k.at[1] > bz0 && k.at[1] < bz1 && H > (k.minH ?? 30));
  if (look) {
    C.table[bi][0] = look.style; lookStyle = look.style;
    if (look.flags != null) C.table[bi][3] |= look.flags;
    if (look.unflag) C.table[bi][3] &= ~look.unflag;
    for (const f of F) if (!f.roof) f.s = { glass: 0, ...f.s, w: f.s?.w ?? Math.max(0.01, f.a), rgb: look.wall.map((v) => v / 255), fixed: true };
    if (look.span) {
      // open underneath: all below the soffit comes up to it (the block's floor becomes the soffit, its walls
      // start there), dark grey slats; columns and ceiling lights below (spans[], after the roads are in)
      const y = lo + look.span;
      for (const v of tri) if (P[v * 3 + 1] < y) P[v * 3 + 1] = y;
      for (const f of F) if (f.down) f.s = { glass: 0, w: Math.max(0.01, f.a), rgb: [0.3, 0.31, 0.33], fixed: true };
      spans.push({ id: look.id, lo, y, P, tri: tri.slice() });
      C.table[bi][4] = +y.toFixed(2);
      lo = y; spanned = true;
    }
    console.log(`look: ${look.id} (H ${H.toFixed(1)})`);
  }
  // the billboard frame (frame.mjs): the survey's solid prisms cut off at the real roof, the frame built there
  const FR = FRAMES.find((k) => k.at[0] > bx0 && k.at[0] < bx1 && k.at[1] > bz0 && k.at[1] < bz1 && H > 30);
  let frameFront = null;
  if (FR) {
    const line = frameLine(FR), y0 = lo + FR.roof, y1 = lo + FR.top;
    const cut = clipAbove(P, N, tri, y0, (x, z) => nearLine(line, x, z).d > FR.reach + 3);
    // (the cut faces take the colour of the face they came from: by nearest old vertex)
    const old = P, near = (x, y, z) => { let b = 0, bd = Infinity; for (const v of tri) { const d = (old[v * 3] - x) ** 2 + (old[v * 3 + 1] - y) ** 2 + (old[v * 3 + 2] - z) ** 2; if (d < bd) { bd = d; b = v; } } return b; };
    const remap = cut.P.length ? Array.from({ length: cut.P.length / 3 }, (_, i) => near(cut.P[i * 3], cut.P[i * 3 + 1], cut.P[i * 3 + 2])) : [];
    const Fn = [];
    for (let t = 0; t < cut.tri.length; t += 3) {
      const a = remap[cut.tri[t]];
      const k = tri.findIndex((v) => v === a);
      Fn.push(F[Math.floor(k / 3)] ?? F[0]);
    }
    P = cut.P; N = cut.N; tri = cut.tri; F.length = 0; F.push(...Fn);
    hi = y1; C.table[bi][5] = +y0.toFixed(2); // (the block itself now tops out at its roof)
    const fr = buildFrame(FR, line, y0, y1);
    const put = (M, code) => { const by = new Map(); for (let t = 0; t < M.I.length; t += 3) { const v = M.I[t]; const c = chunkOf(M.P[v * 3], M.P[v * 3 + 2]); let a = by.get(c); if (!a) by.set(c, (a = [])); a.push(M.I[t], M.I[t + 1], M.I[t + 2]); } for (const [c, I] of by) addTris(chunks[c].frn, M.P, M.N, I, code); };
    put(fr.steel, 48); put(fr.panel, 50); put({ P: fr.front.P, N: fr.front.N, I: fr.front.tri }, 50); put(fr.roof, 50);
    frameFront = fr.front;
    console.log(`frame: ${FR.id}, ${(fr.steel.I.length / 36) | 0} members, wall ${line[line.length - 1].run.toFixed(0)} m long, ${(FR.top - FR.roof).toFixed(1)} m tall`);
  }
  const acc = new Map();
  F.forEach((f, k) => {
    faces++;
    if (!f.s) return;
    sampled++;
    for (let q = 0; q < 3; q++) {
      const v = tri[k * 3 + q];
      let a = acc.get(v); if (!a) acc.set(v, (a = [0, 0, 0, 0, 0]));
      a[0] += f.s.rgb[0] * f.s.w; a[1] += f.s.rgb[1] * f.s.w; a[2] += f.s.rgb[2] * f.s.w; a[3] += f.s.glass * f.s.w; a[4] += f.s.w;
      if (f.s.fixed) a[5] = 1;
    }
  });
  const col = (v) => { const a = acc.get(v); if (!a || !a[4]) return [0, 0, 0, 0, 0]; return [a[0] / a[4], a[1] / a[4], a[2] / a[4]].map((x) => Math.round(x * 255)).concat([1 + Math.round((a[3] / a[4]) * 254), a[5] ? 1 : 0]); };
  // (a building that is mostly glass in the photos draws as a glass tower)
  let gw = 0, gs = 0;
  for (const f of F) if (f.s && !f.roof) { gw += f.s.w; gs += f.s.glass * f.s.w; }
  if (gw > 0 && gs / gw > 0.5 && H >= 25 && lookStyle == null) C.table[bi][0] = 0;
  // (cars first: what stands on a carriageway is opened over it, bore.mjs)
  {
    const cols = new Float32Array((P.length / 3) * 5);
    for (const v of new Set(tri)) cols.set(col(v), v * 5);
    const cut = bores.building(P, N, tri, cols, `c${chunkOf(cx, cz)}.bin:${bi}`);
    if (cut) addTris(C.bldg, cut.P, cut.N, cut.tri, bi, (v) => { const c = cut.C.slice(v * 5, v * 5 + 5); return [Math.round(c[0]), Math.round(c[1]), Math.round(c[2]), c[3] > 0 ? Math.max(1, Math.round(c[3])) : 0, c[4] > 0.5 ? 1 : 0]; });
    else addTris(C.bldg, P, N, tri, bi, col);
  }
  if (!spanned) raster(P, tri, lo, 2); // (a span keeps the street under it)
  if (frameFront) { // (the screens hang on the frame's front, not on the block under it)
    scramble.building(frameFront.P, frameFront.N, frameFront.tri, lo, hi, cx, cz);
  } else scramble.building(P, N, tri, lo, hi, cx, cz);
  if (!spanned && !frameFront) signage.building(P, tri, lo, hi, cx, cz, attr('bldg:usage'), hash); // (no rooftop boards on the spans: plain roof edges in the photos)
});
// roads: by triangle (a long road crosses chunks), carriageway / junction / pavement / island
const roadFeats = [];
await eachFeature('tran_3dtiles_lod3', ({ P, N, tri, attr }) => {
  const kind = ROAD[attr('tran:function')] || 1;
  const by = new Map();
  for (let t = 0; t < tri.length; t += 3) {
    const [cx, cz] = centre(P, [tri[t], tri[t + 1], tri[t + 2]]);
    if (!inBox(cx, cz)) continue;
    const c = chunkOf(cx, cz);
    let a = by.get(c); if (!a) by.set(c, (a = []));
    a.push(tri[t], tri[t + 1], tri[t + 2]);
  }
  for (const [c, t] of by) { raster(P, t, null, 1); scramble.roadTris(P, t, kind); street.roadTris(P, t, kind); }
  if (by.size) roadFeats.push({ P, N, by, kind });
});
for (const g of gaps) { const by = new Map(); for (let t = 0; t < g.tri.length; t += 3) { const [cx, cz] = centre(g.P, g.tri.slice(t, t + 3)), c = chunkOf(cx, cz); let a = by.get(c); if (!a) by.set(c, (a = [])); a.push(g.tri[t], g.tri[t + 1], g.tri[t + 2]); } for (const t of by.values()) { raster(g.P, t, null, 1); street.roadTris(g.P, t, 1); } roadFeats.push({ P: g.P, N: g.N, by, kind: 1, laid: true }); }
// (now every pavement is in: which of the shopping district's carriageways have none beside them)
let lanes = 0;
const laneSurf = new StreetDetail(); // (the lanes' paving, for the shop fronts: its carGrid)
for (const F of roadFeats) {
  let { P, N, by, kind } = F;
  if ((kind === 1 || kind === 2) && !F.laid) {
    let n = 0, inside = 0, kerbed = 0;
    for (const t of by.values()) for (const v of t) {
      const x = P[v * 3], z = P[v * 3 + 2];
      n++;
      if (x > LANES.x0 && x < LANES.x1 && z > LANES.z0 && z < LANES.z1) inside++;
      if (street.walk.near(x, z, 2, (q) => Math.hypot((q[0] + q[3] + q[6]) / 3 - x, (q[2] + q[5] + q[8]) / 3 - z) < 2.5)) kerbed++;
    }
    if (inside > n * 0.5 && kerbed < n * 0.25) { kind = 5; lanes++; } // (a lane can touch a pavement where it meets a street)
  }
  for (const [c, t] of by) { addTris(chunks[c].road, P, N, t, kind); if (kind === 5) laneSurf.roadTris(P, t, 1); }
}
console.log(`shopping lanes paved: ${lanes} carriageway pieces`);
// street furniture: by its centre, coded by what it is
await eachFeature('frn_3dtiles_lod3', ({ P, N, tri, json }) => {
  const [cx, cz] = centre(P, tri);
  if (!inBox(cx, cz)) return;
  const j = json(), code = FRN[j['frn:function']] ?? FRN_OTHER;
  addTris(chunks[chunkOf(cx, cz)].frn, P, N, tri, code);
  street.furniture(cx, cz, code);
});
// street trees: trunk below 40% of the height, crown above
for (const layer of ['veg_SolitaryVegetationObject_3dtiles_lod3']) {
  await eachFeature(layer, ({ P, N, tri }) => {
    const [cx, cz] = centre(P, tri);
    if (!inBox(cx, cz)) return;
    let lo = Infinity, hi = -Infinity;
    for (const v of tri) { lo = Math.min(lo, P[v * 3 + 1]); hi = Math.max(hi, P[v * 3 + 1]); }
    addTris(chunks[chunkOf(cx, cz)].veg, P, N, tri, (v) => (P[v * 3 + 1] < lo + (hi - lo) * 0.4 ? TRUNK : CROWN));
  });
}
// bridges and decks
// (the ground under a point: the lowest road or building base in its cell or the ones round it)
const groundAt = (x, z) => {
  const i = Math.floor((x + HALF) / CELL), j = Math.floor((z + HALF) / CELL);
  let g = Infinity;
  for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) { const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a < GN && b < GN) g = Math.min(g, GH[b * GN + a]); }
  return isFinite(g) ? g : null;
};
await eachFeature('brid_3dtiles_lod2', ({ P, N, tri }) => {
  const raised = new Set();
  // (the Ginza Line's viaduct runs inside the JR–Inokashira corridor, surveyed as blocks down to the street: in a
  // span's footprint it too comes up to the soffit, the street open beneath on the columns)
  for (const S of spans) {
    if (!S.box) { S.box = [Infinity, -Infinity, Infinity, -Infinity]; for (const v of S.tri) { S.box[0] = Math.min(S.box[0], S.P[v * 3]); S.box[1] = Math.max(S.box[1], S.P[v * 3]); S.box[2] = Math.min(S.box[2], S.P[v * 3 + 2]); S.box[3] = Math.max(S.box[3], S.P[v * 3 + 2]); } }
    for (const v of tri) {
      const x = P[v * 3], z = P[v * 3 + 2];
      if (x > S.box[0] - 4 && x < S.box[1] + 4 && z > S.box[2] - 4 && z < S.box[3] + 4 && P[v * 3 + 1] < S.y) { P[v * 3 + 1] = S.y; raised.add(v); }
    }
  }
  // (and what that leaves sloping from the soffit down to the street at the footprint's edge goes)
  if (raised.size) {
    const keep = [];
    for (let t = 0; t < tri.length; t += 3) {
      const tv = [tri[t], tri[t + 1], tri[t + 2]];
      if (tv.some((v) => raised.has(v)) && tv.some((v) => !raised.has(v) && P[v * 3 + 1] < P[tv.find((u) => raised.has(u)) * 3 + 1] - 0.5)) continue;
      keep.push(...tv);
    }
    tri = keep;
  }
  const by = new Map();
  for (let t = 0; t < tri.length; t += 3) {
    const [cx, cz] = centre(P, [tri[t], tri[t + 1], tri[t + 2]]);
    if (!inBox(cx, cz)) continue;
    const c = chunkOf(cx, cz);
    let a = by.get(c); if (!a) by.set(c, (a = []));
    a.push(tri[t], tri[t + 1], tri[t + 2]);
  }
  const nearSpan = (t) => spans.some((S) => t.some((v) => P[v * 3] > S.box[0] - 20 && P[v * 3] < S.box[1] + 20 && P[v * 3 + 2] > S.box[2] - 20 && P[v * 3 + 2] < S.box[3] + 20));
  for (const [c, all] of by) {
    // the towers (lift and stair shafts, from the street up to a deck) stay out of the carve, which would leave them
    // in shards: one standing in a driving lane goes whole (cars first), the rest stay whole
    const { towers, rest } = splitTowers(P, all, groundAt);
    const t = rest, keepT = [];
    for (const g of towers) {
      if (g.some((v) => carve.roadUnder(P[v * 3], P[v * 3 + 2], P[v * 3 + 1] + 0.5) != null)) continue;
      // (a slim one is a pier: a painted column, not a glazed shaft)
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const v of g) { x0 = Math.min(x0, P[v * 3]); x1 = Math.max(x1, P[v * 3]); z0 = Math.min(z0, P[v * 3 + 2]); z1 = Math.max(z1, P[v * 3 + 2]); }
      if (Math.min(x1 - x0, z1 - z0) < 2.0 || (x1 - x0) * (z1 - z0) < 6) {
        const rev = []; for (let k = 0; k < g.length; k += 3) rev.push(g[k], g[k + 2], g[k + 1]);
        addTris(chunks[c].brid, P, N, [...g, ...rev], 80);
      } else keepT.push(...g);
    }
    const cut = nearSpan(t) ? carve.mesh(P, N, t, [], true) : null;
    // dressed as what it is: decks, stairs, railings, towers, the expressway (bridgeDetail.mjs)
    let M = cut ? { P: cut.P, N: cut.N, tri: [...cut.tri, ...keepT] } : { P, N, tri: [...t, ...keepT] };
    const way = rails.cutOut(M.P, M.N, M.tri); // (off the railway: a shaft stood across a platform)
    if (way) { M = way; railGone += way.gone; }
    const hall = below.cutOut(M.P, M.N, M.tri, -8, 0.6); // (nor in the concourse under the tracks: src/render/osm/shibuyaStation.js)
    if (hall) { M = hall; railGone += hall.gone; }
    const way2 = foot.cutOut(M.P, M.N, M.tri, 0.15, 4.25); // (nor across a way in on foot: the viaduct's side wall by Hachiko's)
    if (way2) { M = way2; railGone += way2.gone; }
    for (const q of dressBridge(M, groundAt)) addTris(chunks[c].brid, q.P, q.N, q.I, q.code);
  }
});

// ---------------------------------------------------------------- the ground: decks out, gaps filled
// a cell far above its neighbourhood's low ground is a deck (an expressway, a footbridge) with no road under it
// in the data: the ground there comes from round about instead. The low ground is the streets' alone: a building on
// a hillside stands on its downhill foot, a storey or two under the street above it, and measured from that the
// pavement up the hill (Dogenzaka, Center-gai's back streets) was taken for a deck and dropped, leaving it in the
// air over a ground filled from the building's foot
{
  const R = 8, lowest = new Float32Array(GN * GN);
  for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
    let m = Infinity;
    for (let jj = Math.max(0, j - R); jj <= Math.min(GN - 1, j + R); jj += 2) for (let ii = Math.max(0, i - R); ii <= Math.min(GN - 1, i + R); ii += 2) if (MASK[jj * GN + ii] & 1) m = Math.min(m, GH[jj * GN + ii]);
    lowest[j * GN + i] = m;
  }
  let decks = 0;
  for (let k = 0; k < GN * GN; k++) if (GH[k] < Infinity && GH[k] > lowest[k] + 4.5) { GH[k] = Infinity; decks++; }
  console.log('deck cells dropped from the ground:', decks);
}
// fill the gaps: from coarse to fine, each empty cell takes the average of its known neighbours
function fill(G, n) {
  if (n <= 8) { let s = 0, c = 0; for (const v of G) if (v < Infinity) { s += v; c++; } return G.map((v) => (v < Infinity ? v : c ? s / c : 0)); }
  const m = n >> 1, S = new Float32Array(m * m).fill(Infinity);
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
    let s = 0, c = 0;
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const v = G[(j * 2 + b) * n + i * 2 + a]; if (v < Infinity) { s += v; c++; } }
    if (c) S[j * m + i] = s / c;
  }
  const C = fill(S, m), out = Float32Array.from(G);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (!(out[j * n + i] < Infinity)) out[j * n + i] = C[Math.min(m - 1, j >> 1) * m + Math.min(m - 1, i >> 1)];
  // a few smoothing passes over the filled cells only
  for (let it = 0; it < 6; it++) for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
    if (G[j * n + i] < Infinity) continue;
    out[j * n + i] = (out[j * n + i - 1] + out[j * n + i + 1] + out[(j - 1) * n + i] + out[(j + 1) * n + i]) / 4;
  }
  return out;
}
const ground = fill(GH, GN);

// ---------------------------------------------------------------- the Scramble's own (scramble.mjs)
const field = {
  height: (x, z) => ground[Math.max(0, Math.min(GN - 1, Math.floor((z + HALF) / CELL))) * GN + Math.max(0, Math.min(GN - 1, Math.floor((x + HALF) / CELL)))],
  covered: (x, z) => MASK[Math.max(0, Math.min(GN - 1, Math.floor((z + HALF) / CELL))) * GN + Math.max(0, Math.min(GN - 1, Math.floor((x + HALF) / CELL)))],
};
// the lanes' shop fronts, against the real walls (shopfronts.mjs): on the lanes' paving or a pavement, never in a building
const shopItems = shops.build(
  (x, z) => laneSurf.walkY(x, z, laneSurf.carGrid) ?? street.walkY(x, z),
  (x, z) => (field.covered(x, z) & 2) !== 0,
);
{ // (nothing of a shop's front hangs where its wall was taken out)
  const I = shopItems.items, keep = []; let n = 0;
  for (let i = 0; i < I.length; i += 6) if (bores.inside(I[i + 1], I[i + 4], I[i + 2])) n++; else for (let k = 0; k < 6; k++) keep.push(I[i + k]);
  shopItems.items = keep; console.log(`shop fronts: ${n} pieces in the openings left out`);
}
console.log(`shop fronts: ${shopItems.fronts} fronts, ${shopItems.items.length / 6} pieces (walls ${JSON.stringify(shopItems.skip)})`);
const quads = scramble.stripes();
for (const p of street.build(quads.filter((q) => q.code === 10).map((q) => [(q.c[0][0] + q.c[2][0]) / 2, (q.c[0][2] + q.c[2][2]) / 2]), field.height)) {
  // (each piece into the chunk its first corner is in)
  addTris(chunks[chunkOf(p.P[0], p.P[2])].frn, p.P, p.N, p.I, p.code);
}
// under the spans (LOOKS span): the soffit's recessed lights, whose glow reaches the street at night, and the
// round grey columns that hold it up, off the carriageway
{
  let cols = 0, lamps = 0;
  const under = (S, x, z) => { // (on the span's floor, now its soffit)
    for (let t = 0; t < S.tri.length; t += 3) {
      const [a, b, c] = [S.tri[t], S.tri[t + 1], S.tri[t + 2]].map((v) => [S.P[v * 3], S.P[v * 3 + 1], S.P[v * 3 + 2]]);
      if (Math.abs(a[1] - S.y) > 0.05 || Math.abs(b[1] - S.y) > 0.05 || Math.abs(c[1] - S.y) > 0.05) continue;
      const det = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
      if (Math.abs(det) < 1e-9) continue;
      const l1 = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / det, l2 = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / det;
      if (l1 >= 0 && l2 >= 0 && l1 + l2 <= 1) return true;
    }
    return false;
  };
  const road = (x, z) => street.walkY(x, z, street.carGrid);
  const ground = (x, z) => street.walkY(x, z) ?? road(x, z);
  for (const S of spans) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const v of S.tri) { x0 = Math.min(x0, S.P[v * 3]); x1 = Math.max(x1, S.P[v * 3]); z0 = Math.min(z0, S.P[v * 3 + 2]); z1 = Math.max(z1, S.P[v * 3 + 2]); }
    for (let x = x0 + 1.5; x < x1 - 1; x += 3) for (let z = z0 + 1.5; z < z1 - 1; z += 3) {
      if (!under(S, x, z)) continue;
      const g = ground(x, z); if (g == null) continue;
      const i = Math.round((x - x0) / 3), j = Math.round((z - z0) / 3);
      // a light every 6 m by 3 m, a little under the soffit, facing down
      if (i % 2 === 0) {
        const y = S.y - 0.04, P = [x - 1.2, y, z - 0.3, x + 1.2, y, z - 0.3, x + 1.2, y, z + 0.3, x - 1.2, y, z + 0.3];
        addTris(chunks[chunkOf(x, z)].frn, P, [0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0], [0, 1, 2, 0, 2, 3], 46);
        lamps++;
        if (j % 3 === 0) street.lights.push([+x.toFixed(2), +g.toFixed(2), +z.toFixed(2)]);
      }
    }
  }
  // the columns: across the street every 9 m along it, in each run of pavement or median under the span, 1.2 m in
  // from the kerb at either end and every 9 m between (as in the photos: rows along the kerbs and down the median)
  const column = (S, x, z, g) => {
    const P = [], N = [], I = [], r = 0.5, n = 10;
    for (let k = 0; k <= n; k++) {
      const a = (k / n) * Math.PI * 2, cx = Math.cos(a), sz = Math.sin(a);
      P.push(x + cx * r, g - 0.2, z + sz * r, x + cx * r, S.y, z + sz * r); N.push(cx, 0, sz, cx, 0, sz);
      if (k < n) { const b = k * 2; I.push(b, b + 1, b + 3, b, b + 3, b + 2); }
    }
    addTris(chunks[chunkOf(x, z)].frn, P, N, I, 47);
    cols++;
  };
  for (const S of spans) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const v of S.tri) { x0 = Math.min(x0, S.P[v * 3]); x1 = Math.max(x1, S.P[v * 3]); z0 = Math.min(z0, S.P[v * 3 + 2]); z1 = Math.max(z1, S.P[v * 3 + 2]); }
    for (let z = z0 + 2; z < z1 - 1; z += 9) {
      let run = null;
      const close = (xe) => {
        if (!run) return;
        const w = xe - run.a;
        const at = w < 2.6 ? [run.a + w / 2] : [run.a + 1.2, ...Array.from({ length: Math.max(0, Math.floor((w - 2.4) / 9)) }, (_, k) => run.a + 1.2 + (k + 1) * 9).filter((x) => x < xe - 3), xe - 1.2];
        if (w >= 1.4) for (const x of at) { const g = ground(x, z); if (g != null && under(S, x, z)) column(S, x, z, g); }
        run = null;
      };
      for (let x = x0; x <= x1; x += 0.25) {
        const open = under(S, x, z) && road(x, z) == null && ground(x, z) != null;
        if (open && !run) run = { a: x };
        if (!open) close(x);
      }
      close(x1);
    }
  }
  console.log(`spans: ${spans.map((S) => S.id).join(', ')}: ${cols} columns, ${lamps} soffit lights`);
  console.log(`railway: ${railGone} bridge pieces cut away`);
  console.log(`openings: ${bores.used.size} through buildings, ${bores.walls.length} walls and ${bores.ceil.length} ceiling pieces to line`);
}
for (const q of quads) { // the bars and stop lines, flat on the road: street furniture codes 10 / 11
  const [a, b, c, d] = q.c, P = [...a, ...b, ...c, ...d], N = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0];
  const cx = (a[0] + c[0]) / 2, cz = (a[2] + c[2]) / 2;
  addTris(chunks[chunkOf(cx, cz)].frn, P, N, [0, 2, 1, 0, 3, 2], q.code);
}
const statues = scramble.statues(field);
const screens = scramble.screens();
const signs = signage.place(field);
// (PLT_DIAG=1: where the pavements stand highest over the ground beside them, to go and look)
if (process.env.PLT_DIAG) for (const [d, x, z, L] of street.highEdges.slice(0, 25)) console.log(`  pavement ${d} m over the ground at ${(ANCHOR.lat - z / 111195).toFixed(5)}, ${(ANCHOR.lon + x / (111195 * cl)).toFixed(5)} (${L} m)`);

// ---------------------------------------------------------------- packing
// a mesh: positions quantised in the chunk's box (u16 x 3), the surface code (u16), the normal (i8 x 3, pad), then
// meshopt's vertex and index codecs; the whole file is deflated
function packMesh(L, x0, z0) {
  const n = L.P.length / 3;
  if (!n) return null;
  let y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < n; i++) { y0 = Math.min(y0, L.P[i * 3 + 1]); y1 = Math.max(y1, L.P[i * 3 + 1]); }
  // (x, z: the chunk plus 10% each side, for buildings that overhang it, or as far as one does: a big block by the edge of
  // its chunk had all of it past that pressed flat against it)
  let ox = x0 - CS * 0.1, oz = z0 - CS * 0.1, ex = x0 + CS * 1.1, ez = z0 + CS * 1.1, out = 0;
  for (let i = 0; i < n; i++) { const x = L.P[i * 3], z = L.P[i * 3 + 2]; out = Math.max(out, x0 - x, z0 - z, x - x0 - CS, z - z0 - CS); ox = Math.min(ox, x); ex = Math.max(ex, x); oz = Math.min(oz, z); ez = Math.max(ez, z); }
  if (out > CS * 0.1) console.log(`chunk at ${x0}, ${z0}: reaches ${out.toFixed(0)} m past its square`);
  const qs = Math.max(ex - ox, ez - oz), ys = Math.max(1, y1 - y0);
  const idx = Uint32Array.from(L.I);
  const [remap, unique] = MeshoptEncoder.reorderMesh(idx, true, true);
  const S = L.C.length ? 16 : 12; // (16: with the photo colour)
  const V = new Uint8Array(unique * S), dv = new DataView(V.buffer);
  const q = (v, o, s) => Math.max(0, Math.min(65535, Math.round(((v - o) / s) * 65535)));
  for (let i = 0; i < n; i++) {
    const j = remap[i];
    if (j === 0xffffffff) continue;
    const b = j * S;
    if (S === 16) for (let k = 0; k < 4; k++) V[b + 12 + k] = L.C[i * 4 + k];
    dv.setUint16(b, q(L.P[i * 3], ox, qs), true); dv.setUint16(b + 2, q(L.P[i * 3 + 1], y0, ys), true); dv.setUint16(b + 4, q(L.P[i * 3 + 2], oz, qs), true);
    dv.setUint16(b + 6, L.K[i], true);
    dv.setInt8(b + 8, Math.round(L.N[i * 3] * 127)); dv.setInt8(b + 9, Math.round(L.N[i * 3 + 1] * 127)); dv.setInt8(b + 10, Math.round(L.N[i * 3 + 2] * 127));
  }
  const vb = MeshoptEncoder.encodeVertexBuffer(V, unique, S);
  const ib = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(idx.buffer), idx.length, 4);
  return { meta: { s: S, v: unique, i: idx.length, ox: +ox.toFixed(4), oz: +oz.toFixed(4), qs: +qs.toFixed(4), y0: +y0.toFixed(3), ys: +ys.toFixed(3), vb: vb.length, ib: ib.length }, bufs: [vb, ib] };
}
function writeFile(name, head, bufs) {
  const J = Buffer.from(JSON.stringify(head));
  const len = Buffer.alloc(4); len.writeUInt32LE(J.length);
  const raw = Buffer.concat([Buffer.from('PLT1'), len, J, ...bufs.map((b) => Buffer.from(b.buffer, b.byteOffset, b.byteLength))]);
  const z = zlib.deflateRawSync(raw, { level: 9 });
  fs.writeFileSync(path.join(OUT, name), z);
  return z.length;
}
// ---------------------------------------------------------------- the photos' colours, corrected
// Aerial photos come out hazy and blue (the air between the plane and the street, the sky in every window): over the
// whole zone, the walls' grey is made neutral (grey-world) and their range stretched so the middle walls land where
// Shibuya's are, light grey, white tile and beige, with the dark glass towers kept dark
{
  const Ls = [], sum = [0, 0, 0];
  let cnt = 0;
  for (const C of chunks) for (let i = 0; i < C.bldg.C.length; i += 4) {
    if (!C.bldg.C[i + 3] || C.bldg.fixed.has(i / 4)) continue;
    const r = C.bldg.C[i], g = C.bldg.C[i + 1], b = C.bldg.C[i + 2];
    sum[0] += r; sum[1] += g; sum[2] += b; cnt++;
    Ls.push(0.2126 * r + 0.7152 * g + 0.0722 * b);
  }
  if (cnt) {
    const grey = (sum[0] + sum[1] + sum[2]) / 3, gain = sum.map((v) => grey / v);
    Ls.sort((a, b) => a - b);
    const lo = Ls[Math.floor(Ls.length * 0.05)], mid = Ls[Math.floor(Ls.length * 0.5)], hi = Ls[Math.floor(Ls.length * 0.97)];
    // luminance: lo → 40, mid → 178, hi → 238 (sRGB), piecewise; the colour kept by scaling all three channels
    const map = (l) => (l <= mid ? 40 + ((l - lo) / Math.max(1, mid - lo)) * 138 : 178 + ((l - mid) / Math.max(1, hi - mid)) * 60);
    for (const C of chunks) for (let i = 0; i < C.bldg.C.length; i += 4) {
      if (!C.bldg.C[i + 3] || C.bldg.fixed.has(i / 4)) continue;
      const r = C.bldg.C[i] * gain[0], g = C.bldg.C[i + 1] * gain[1], b = C.bldg.C[i + 2] * gain[2];
      const l = Math.max(1, 0.2126 * r + 0.7152 * g + 0.0722 * b), k = Math.max(0, map(l)) / l;
      C.bldg.C[i] = Math.min(255, Math.round(r * k)); C.bldg.C[i + 1] = Math.min(255, Math.round(g * k)); C.bldg.C[i + 2] = Math.min(255, Math.round(b * k));
    }
    console.log(`photo colours: gains ${gain.map((v) => v.toFixed(2))}, luminance ${lo.toFixed(0)}/${mid.toFixed(0)}/${hi.toFixed(0)} → 40/178/238`);
  }
}
if (fs.existsSync(OUT)) for (const f of fs.readdirSync(OUT)) if (f !== 'posters') fs.rmSync(OUT + (/[\\/]$/.test(OUT) ? '' : '/') + f, { recursive: true, force: true }); // (the 109's posters are shot from the game, not built here)
fs.mkdirSync(OUT, { recursive: true });
const list = [];
let total = 0;
for (let c = 0; c < CN * CN; c++) {
  const C = chunks[c], x0 = -HALF + (c % CN) * CS, z0 = -HALF + Math.floor(c / CN) * CS;
  const head = { x0, z0, size: CS, table: C.table, layers: {} }, bufs = [];
  for (const k of ['bldg', 'road', 'frn', 'veg', 'brid']) {
    const m = packMesh(C[k], x0, z0);
    if (!m) continue;
    head.layers[k] = m.meta; bufs.push(...m.bufs);
  }
  const name = `c${c}.bin`, bytes = writeFile(name, head, bufs);
  total += bytes;
  list.push({ file: name, x0, z0, size: CS, buildings: C.table.length, tris: Object.fromEntries(Object.entries(head.layers).map(([k, m]) => [k, m.i / 3])) });
}
// the ground: heights in cm over the lowest, and the cover mask
let gmin = Infinity; for (const v of ground) gmin = Math.min(gmin, v);
const G16 = new Uint16Array(GN * GN);
for (let k = 0; k < GN * GN; k++) G16[k] = Math.round((ground[k] - gmin) * 100);
total += writeFile('ground.bin', { n: GN, cell: CELL, half: HALF, min: +gmin.toFixed(2) }, [new Uint8Array(G16.buffer), MASK]);
const meta = {
  source: '「3D都市モデル（Project PLATEAU）渋谷区（2025年度）」（国土交通省）を加工して作成',
  sourceUrl: 'https://www.geospatial.jp/ckan/dataset/plateau-13113-shibuya-ku-2025',
  licence: 'PDL1.0 (compatible with CC BY 4.0)',
  anchor: ANCHOR, half: HALF, geoid: GEOID, chunks: list, statues, screens, signs, lanes: LANES, shops: shopItems.items, lights: street.lights, open: [...carve.cells(), ...bores.cells((k) => k !== 'rail')], rail: bores.cells((k) => k === 'rail').map((c) => c.join(',')).join(' '), crossing: [0, +(Scramble.hit(scramble.road, 0, 0) ?? 0).toFixed(2), 0],
};
fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify(meta, null, 1));
fs.writeFileSync(path.join(OUT, 'tunnels.json'), JSON.stringify(bores.json())); // (the openings' sides and ceilings, for src/render/osm/passages.js)
await buildExpressway(SRC, OUT); // (expressway.json: Route 3's cross-sections, for src/render/osm/expressway.js)
console.log(`wrote ${list.length} chunks + ground, ${(total / 1e6).toFixed(2)} MB`);
for (const l of list) console.log(l.file, l.buildings, JSON.stringify(l.tris));
