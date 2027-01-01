import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import { railLines } from './grindRails.js';
import { BAY, WALLS, REGION_WALLS, KIT } from './palettes.js';
import { PITCH, roofMix, pickRoof, slopeUV, packSlope } from './roofs.js';
import { CORNERS } from '../../data/scrambleCorners.js';
const ROOFS = roofMix(35.66, 139.7); // (the surveyed zones are Tokyo's)

// PLATEAU CHUNKS, unpacked off the main thread (see plateau.js): the file fetched and inflated, the meshes decoded,
// the facade shader's attributes and the surface colours worked out, and the buildings' collision outlines found.
// Everything comes back as typed arrays (transferred), ready to go into buffer geometries.
// surface colours (linear), by the code the converter keeps per vertex
const s2l = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const lin = (h) => ({ r: s2l(((h >> 16) & 255) / 255), g: s2l(((h >> 8) & 255) / 255), b: s2l((h & 255) / 255) });
const ROAD_COL = { 1: lin(0x7b7d82), 2: lin(0x808287), 3: lin(0xb9b3a8), 4: lin(0xa39e95), 5: lin(0xaea596) }; // (5: a shopping lane's tiles, warmer than a pavement's)
const FRN_COL = {
  10: lin(0xf2f2ee), 11: lin(0xf2f2ee), 12: lin(0xf2f2ee), 13: lin(0xf0c419), 14: lin(0xe9e9e4), // markings
  20: lin(0xf2c300), 21: lin(0x3c3a38), 22: lin(0x4a4a4a), 23: lin(0x6f6d68),                     // tactile, manhole, gutter, duct
  24: lin(KIT.kerb), 25: lin(KIT.gutter), 26: lin(KIT.grate), 27: lin(0xaaa59a), 45: lin(KIT.rail), 46: lin(0xfff6dc), 47: lin(0x6a6d72), // kerb, gutter strip, grate, pavement side, guard rail, lamp head, span column
  30: lin(0x9aa0a6), 31: lin(0x8c9196), 32: lin(0x7d838a), 33: lin(0x3c4046), 34: lin(0x2f5fb8),   // fence, pole, lamp, signal, sign
  35: lin(0xf4f4f0), 36: lin(0x1f7a4d), 37: lin(0xd8d4cc), 38: lin(0x5b6b7a), 39: lin(0x6b7a86),   // plate, guide sign, board, stop, subway
  40: lin(0x7a6a50), 41: lin(0x4f9a5a), 42: lin(0xc8342c), 43: lin(0xd0d0d0), 44: lin(0x50565c), 49: lin(0x8a8e92),
  48: lin(0x868b90), 50: lin(0x34373c), // the billboard frame's galvanised steel, its panels
  60: lin(0x6a4c36), 61: lin(0x4f8a3e), 70: lin(0xb4b2ac),
  // the bridges, dressed (scripts/plateau/bridgeDetail.mjs): pedestrian deck top, expressway top, their undersides,
  // their sides, stair treads and risers, white railings
  71: lin(0x8e908e), 72: lin(0x55585d), 73: lin(0xc6c9ca), 74: lin(0x5f615f), 75: lin(0xcfd2d2), 76: lin(0x96958f),
  77: lin(0x858786), 78: lin(0xa4a6a5), 79: lin(0xeeefec), 80: lin(0x9c9e9f), 81: lin(0x4a6470),
};
const MARK = new Set([10, 11, 12, 13, 14, 20, 21, 22, 23, 25, 26]); // flat on the road: drawn over it
const WAY_DOWN = 39; // a subway entrance, a shell with no stair in it: a real one is built in its place (data/shibuyaExits.js)
const GROUND = lin(0x9c978e);

// a chunk file: 'PLT1', header length, JSON header, the layers' meshopt buffers; deflated
async function fetchChunk(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const buf = await new Response(res.body.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
  const b = new Uint8Array(buf), dv = new DataView(buf);
  if (String.fromCharCode(b[0], b[1], b[2], b[3]) !== 'PLT1') throw new Error(`${url}: not a PLATEAU chunk`);
  const jl = dv.getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(b.subarray(8, 8 + jl)));
  return { head, body: b.subarray(8 + jl) };
}
function decodeLayer(m, body, off) {
  const S = m.s || 12; // (16: with each corner's photo colour and glass share)
  const V = new Uint8Array(m.v * S), I = new Uint32Array(m.i);
  MeshoptDecoder.decodeVertexBuffer(V, m.v, S, body.subarray(off, off + m.vb));
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(I.buffer), m.i, 4, body.subarray(off + m.vb, off + m.vb + m.ib));
  const dv = new DataView(V.buffer), n = m.v;
  const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), code = new Uint16Array(n);
  const photo = S === 16 ? new Uint8Array(n * 4) : null;
  for (let i = 0; i < n; i++) {
    const b = i * S;
    if (photo) for (let k = 0; k < 4; k++) photo[i * 4 + k] = V[b + 12 + k];
    pos[i * 3] = m.ox + (dv.getUint16(b, true) / 65535) * m.qs;
    pos[i * 3 + 1] = m.y0 + (dv.getUint16(b + 2, true) / 65535) * m.ys;
    pos[i * 3 + 2] = m.oz + (dv.getUint16(b + 4, true) / 65535) * m.qs;
    code[i] = dv.getUint16(b + 6, true);
    const x = dv.getInt8(b + 8), y = dv.getInt8(b + 9), z = dv.getInt8(b + 10), l = Math.hypot(x, y, z) || 1;
    nrm[i * 3] = x / l; nrm[i * 3 + 1] = y / l; nrm[i * 3 + 2] = z / l;
  }
  return { pos, nrm, code, idx: I, photo, next: off + m.vb + m.ib };
}

// ---------------------------------------------------------------- roof pieces (collision outlines from roof triangles)
function roofPieces(L, table) {
  const { pos, nrm, code, idx } = L;
  // welded vertex ids (the converter keeps one vertex per corner per face: weld by position)
  const key = new Map(), wid = new Int32Array(pos.length / 3);
  for (let i = 0; i < wid.length; i++) {
    const k = `${Math.round(pos[i * 3] * 20)},${Math.round(pos[i * 3 + 1] * 20)},${Math.round(pos[i * 3 + 2] * 20)}`;
    let w = key.get(k); if (w === undefined) key.set(k, (w = key.size));
    wid[i] = w;
  }
  // roof triangles grouped by building and height band
  const groups = new Map();
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    if (nrm[a * 3 + 1] + nrm[b * 3 + 1] + nrm[c * 3 + 1] < 1.05) continue; // (facing up)
    const y = (pos[a * 3 + 1] + pos[b * 3 + 1] + pos[c * 3 + 1]) / 3;
    const g = `${code[a]}:${Math.round(y / 2.5)}`;
    let G = groups.get(g); if (!G) groups.set(g, (G = { bi: code[a], tris: [] }));
    G.tris.push(a, b, c);
  }
  const out = [];
  for (const G of groups.values()) {
    // connected pieces (by shared welded edges), each one's outline: its edges used once, chained into loops
    const T = G.tris, nt = T.length / 3, parent = Int32Array.from({ length: nt }, (_, i) => i);
    const find = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
    const edgeTri = new Map();
    const ek = (u, v) => (u < v ? u * 1e7 + v : v * 1e7 + u);
    for (let t = 0; t < nt; t++) for (let e = 0; e < 3; e++) {
      const u = wid[T[t * 3 + e]], v = wid[T[t * 3 + (e + 1) % 3]], k = ek(u, v);
      const o = edgeTri.get(k);
      if (o === undefined) edgeTri.set(k, t); else { parent[find(o)] = find(t); edgeTri.set(k, -1 - t); }
    }
    const comps = new Map();
    for (let t = 0; t < nt; t++) { const r = find(t); let c = comps.get(r); if (!c) comps.set(r, (c = [])); c.push(t); }
    for (const tl of comps.values()) {
      // boundary edges: directed as in their triangle
      const cnt = new Map(), dir = [];
      for (const t of tl) for (let e = 0; e < 3; e++) { const u = wid[T[t * 3 + e]], v = wid[T[t * 3 + (e + 1) % 3]], k = ek(u, v); cnt.set(k, (cnt.get(k) || 0) + 1); dir.push([u, v, T[t * 3 + e], T[t * 3 + (e + 1) % 3]]); }
      const next = new Map();
      for (const [u, v, a] of dir) if (cnt.get(ek(u, v)) === 1) next.set(u, [v, a]);
      // the longest loop
      let best = null, bestA = 0;
      const seen = new Set();
      for (const s of next.keys()) {
        if (seen.has(s)) continue;
        const ring = [];
        let u = s, guard = 0;
        while (!seen.has(u) && next.has(u) && guard++ < 5000) { seen.add(u); const [v, a] = next.get(u); ring.push(pos[a * 3], pos[a * 3 + 2]); u = v; }
        let A = 0;
        for (let k = 0; k < ring.length; k += 2) { const j = (k + 2) % ring.length; A += ring[k] * ring[j + 1] - ring[j] * ring[k + 1]; }
        if (Math.abs(A) > bestA) { bestA = Math.abs(A); best = ring; }
      }
      if (!best || bestA < 2 * 4 || best.length < 6) continue; // (a piece under 4 m²: nothing to stand on)
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, top = -Infinity;
      for (let k = 0; k < best.length; k += 2) { x0 = Math.min(x0, best[k]); x1 = Math.max(x1, best[k]); z0 = Math.min(z0, best[k + 1]); z1 = Math.max(z1, best[k + 1]); }
      const tris = new Float32Array(tl.length * 9);
      tl.forEach((t, q) => { for (let e = 0; e < 3; e++) { const v = T[t * 3 + e]; tris[q * 9 + e * 3] = pos[v * 3]; tris[q * 9 + e * 3 + 1] = pos[v * 3 + 1]; tris[q * 9 + e * 3 + 2] = pos[v * 3 + 2]; top = Math.max(top, pos[v * 3 + 1]); } });
      const row = table[G.bi] || table[0];
      out.push({ ring: Float32Array.from(best), x0, x1, z0, z1, bi: G.bi, base: row[4], span: (row[3] & 128) > 0, top, tris });
    }
  }
  return out;
}
// ---------------------------------------------------------------- per chunk
function colours(L, COL) {
  const n = L.pos.length / 3, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const c = COL[L.code[i]] || GROUND; col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  return col;
}
// a layer's triangles split in two by a test on their code
function split(L, test) {
  const a = [], b = [];
  for (let t = 0; t < L.idx.length; t += 3) (test(L.code[L.idx[t]]) ? a : b).push(L.idx[t], L.idx[t + 1], L.idx[t + 2]);
  return [a.length ? Uint32Array.from(a) : null, b.length ? Uint32Array.from(b) : null];
}
// buildings: the facade shader's attributes, as the map's buildings have them (osmWorker buildings()): per wall
// vertex the style, seed, height and flags, window bays along the wall (u) and metres above the base (v); roofs
// style 21 with their plan position as uv
// the colour the photos give a corner (sRGB bytes), made linear and nudged toward the game's look: a touch lighter
// and cleaner than an aerial photo's haze, the hue kept
const SRGB = new Float32Array(256).map((_, k) => Math.pow(k / 255, 2.2));
function photoColour(P, i, wall, pal, pull) {
  let r = SRGB[P[i * 4]], g = SRGB[P[i * 4 + 1]], b = SRGB[P[i * 4 + 2]];
  const sat = 1.15;
  // (the sky lies blue over every aerial photo, a wall in shade most of all: most of a blue cast goes)
  const cold = Math.max(0, b - Math.max(r, g * 0.98));
  b -= cold * 0.8; g -= Math.max(0, g - r) * 0.35;
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  r = Math.max(0, l + (r - l) * sat); g = Math.max(0, l + (g - l) * sat); b = Math.max(0, l + (b - l) * sat);
  // then toward the game's own paint for it, keeping the photo's light and dark: mid-rises most (Tokyo's cream, peach,
  // salmon and brown tile), towers barely; and neither blown white nor black
  const pl = Math.max(0.02, 0.2126 * pal[0] + 0.7152 * pal[1] + 0.0722 * pal[2]);
  // (a roof's faces were each photographed in their own light: mostly the paint's own, or its triangles show)
  const L = wall ? Math.min(0.68, Math.max(0.075, l)) : pl * 0.75 + Math.min(0.46, Math.max(0.17, l)) * 0.25, k = L / Math.max(0.01, l);
  return [r, g, b].map((v, e) => Math.min(0.85, v * k * (1 - pull) + (pal[e] / pl) * L * pull));
}
// Tokyo's roofs: grey membrane, green waterproofing, warm screed, the odd brick red
const ROOF_PAINT = [[0.42, 0.41, 0.4], [0.33, 0.42, 0.36], [0.48, 0.43, 0.36], [0.38, 0.39, 0.43], [0.5, 0.46, 0.4], [0.46, 0.35, 0.29]];
// how high each wall really goes. The survey's measured height is the building's main roof, or an average: walls past
// it (a higher wing, a tower on a podium) came out as blank slabs over the last windows. Per flat wall face, its own
// foot, top and length: a vertex → [foot, top, length]
function wallFaces(L) {
  const { pos: P, nrm: N, idx: I, code: K } = L, faces = new Map(), of = new Array(P.length / 3);
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t], nx = N[a * 3], nz = N[a * 3 + 2], l = Math.hypot(nx, nz);
    if (Math.abs(N[a * 3 + 1]) >= 0.5 || l < 1e-3) continue;
    const ux = nx / l, uz = nz / l, k = `${K[a]},${Math.round(Math.atan2(ux, uz) * 12)},${Math.round((P[a * 3] * ux + P[a * 3 + 2] * uz) * 1.5)}`;
    let f = faces.get(k); if (!f) faces.set(k, (f = [Infinity, -Infinity, Infinity, -Infinity]));
    for (let e = 0; e < 3; e++) { const v = I[t + e], y = P[v * 3 + 1], s = P[v * 3] * uz - P[v * 3 + 2] * ux; f[0] = Math.min(f[0], y); f[1] = Math.max(f[1], y); f[2] = Math.min(f[2], s); f[3] = Math.max(f[3], s); of[v] = f; }
  }
  return of;
}
function buildingAttrs(L, table) {
  const n = L.pos.length / 3;
  const col = new Float32Array(n * 3), fac = new Float32Array(n * 4), uv = new Float32Array(n * 2);
  const faces = wallFaces(L);
  for (let i = 0; i < n; i++) {
    const T = table[L.code[i]] || table[0];
    const [style, seed, H, flags, base, top, ch] = T;
    const x = L.pos[i * 3], y = L.pos[i * 3 + 1], z = L.pos[i * 3 + 2], nx = L.nrm[i * 3], ny = L.nrm[i * 3 + 1], nz = L.nrm[i * 3 + 2];
    let c, roofC = null;
    if (Math.abs(ny) < 0.5) { // wall
      const tx = -nz, tz = nx, tl = Math.hypot(tx, tz) || 1;
      uv[i * 2] = (x * tx + z * tz) / tl / BAY[style];
      uv[i * 2 + 1] = y - base;
      fac[i * 4] = style; fac[i * 4 + 1] = seed; fac[i * 4 + 2] = H;
      const f = faces[i];
      if (f) {
        fac[i * 4 + 2] = Math.max(3, f[1] - base);
        // (a small box up on the roof, its lift room or tank: a louvred screen, no windows)
        if (f[0] - base > 7 && f[1] - f[0] < 8 && f[3] - f[2] < 11) fac[i * 4] = 26;
      }
      fac[i * 4 + 3] = flags;
      const pal = style === 2 || style === 3 || (style === 1 && H < 45) ? REGION_WALLS.asia : WALLS[style];
      c = pal[ch % pal.length];
    } else { // roof (and the odd underside)
      // (a real slope: tiles on a house, sheet metal on anything bigger)
      const slope = ny > 0.5 && ny < 0.97, m = pickRoof(slope ? ROOFS.pitched : ROOFS.flat, ch), on = slopeUV([x, y, z], [nx, ny, nz], [0, 0], base);
      const kind = slope && top - base > 13 ? PITCH.seam : m.kind;
      uv[i * 2] = slope ? on[0] : x; uv[i * 2 + 1] = slope ? on[1] : z;
      fac[i * 4] = slope ? 20 : 21; fac[i * 4 + 1] = seed; fac[i * 4 + 2] = Math.max(0, top - base); fac[i * 4 + 3] = slope ? packSlope(kind, 0) : kind;
      c = m.colour; roofC = slope ? c : null;
    }
    if (L.photo && L.photo[i * 4 + 3]) {
      const wall = Math.abs(ny) < 0.5;
      c = photoColour(L.photo, i, wall, wall ? c : roofC || ROOF_PAINT[(ch >> 3) % ROOF_PAINT.length], !wall ? 0.75 : style === 2 || style === 3 ? 0.5 : style === 1 ? 0.3 : style === 0 ? 0.1 : 0.4);
    }
    col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
  }
  return { col, fac, uv };
}
// the Scramble's corner buildings made of what they are made of (data/scrambleCorners.js), wall by wall
function cornerLooks(L, table, A) {
  const { pos: P, nrm: N, idx: I, code: K } = L, box = new Map();
  for (let i = 0; i < K.length; i++) { let b = box.get(K[i]); if (!b) box.set(K[i], (b = [Infinity, Infinity, -Infinity, -Infinity])); const x = P[i * 3], z = P[i * 3 + 2]; b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], z); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], z); }
  const of = new Map();
  for (const [k, b] of box) { const C = CORNERS.find(({ at: [x, z], over }) => x > b[0] && x < b[2] && z > b[1] && z < b[3] && table[k]?.[2] > over); if (C) of.set(k, C); }
  if (!of.size) return;
  for (let t = 0; t < I.length; t += 3) {
    const C = of.get(K[I[t]]);
    if (!C || Math.abs(N[I[t] * 3 + 1]) >= 0.5) continue;
    // (by the middle of the wall's own run: both triangles of an upright face have the same)
    const v = [I[t], I[t + 1], I[t + 2]], mid = (k) => { const q = v.map((i) => P[i * 3 + k]); return (Math.min(...q) + Math.max(...q)) / 2; }, look = C.look(mid(0), mid(2), Math.max(...v.map((i) => P[i * 3 + 2]))), was = table[K[v[0]]];
    for (const i of v) {
      for (let k = 0; k < 3; k++) A.col[i * 3 + k] = SRGB[look.wall[k]];
      if (A.fac[i * 4] !== 26 && A.fac[i * 4] !== look.style) { A.uv[i * 2] *= BAY[A.fac[i * 4]] / BAY[look.style]; A.fac[i * 4] = look.style; }
      A.fac[i * 4 + 3] = (was[3] | (look.on || 0)) & ~(look.off || 0);
    }
  }
}
// where the walls end at the bottom: the corners of every wall's lower edge with nothing of the same building straight
// under them (plateau.js footing brings them down to the ground)
function wallFeet(L) {
  const { pos: P, nrm: N, idx: I, code: K } = L, n = P.length / 3, low = new Map(), key = new Float64Array(n), feet = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const k = key[i] = (K[i] * 32768 + Math.round(P[i * 3] * 20) + 16384) * 32768 + Math.round(P[i * 3 + 2] * 20) + 16384, y = low.get(k);
    if (y === undefined || P[i * 3 + 1] < y) low.set(k, P[i * 3 + 1]);
  }
  const at = (i) => P[i * 3 + 1] < low.get(key[i]) + 0.06;
  for (let t = 0; t < I.length; t += 3) {
    if (Math.abs(N[I[t] * 3 + 1]) >= 0.5) continue;
    for (let e = 0; e < 3; e++) {
      const a = I[t + e], b = I[t + (e + 1) % 3], c = I[t + (e + 2) % 3];
      if (P[c * 3 + 1] > Math.max(P[a * 3 + 1], P[b * 3 + 1]) + 0.05 && at(a) && at(b)) feet[a] = feet[b] = 1; // (not a gable's peak: its wall is under it)
    }
  }
  // (and every other wall corner at the same spot: each face has its own, and one left behind tore the wall open)
  const foot = new Set();
  for (let i = 0; i < n; i++) if (feet[i]) foot.add(key[i]);
  // (but not where another wall reaches further down past that spot, a storey set back on the one under it: its top corner
  // came down along with the foot of the wall over it, and tore a hole in it several storeys high)
  for (let t = 0; t < I.length; t += 3) {
    if (Math.abs(N[I[t] * 3 + 1]) >= 0.5) continue;
    for (let e = 0; e < 3; e++) {
      const a = I[t + e], b = I[t + (e + 1) % 3], c = I[t + (e + 2) % 3];
      if (!foot.has(key[a]) || !at(a)) continue;
      const ex = P[c * 3] - P[b * 3], ez = P[c * 3 + 2] - P[b * 3 + 2], l2 = ex * ex + ez * ez; if (l2 < 1e-4) continue;
      const u = ((P[a * 3] - P[b * 3]) * ex + (P[a * 3 + 2] - P[b * 3 + 2]) * ez) / l2; // (over the edge across from it?)
      if (u > -1e-3 && u < 1.001 && P[a * 3 + 1] > P[b * 3 + 1] + (P[c * 3 + 1] - P[b * 3 + 1]) * u + 0.05) foot.delete(key[a]);
    }
  }
  for (let i = 0; i < n; i++) feet[i] = foot.has(key[i]) && at(i) && Math.abs(N[i * 3 + 1]) < 0.5 ? 1 : 0;
  return feet;
}
// the road polygons meet edge to edge but not corner to corner: hairline cracks between them, through which the
// ground 0.3 m down showed as rows of dark dots. Every open edge gets a short skirt hanging under it in the road's
// own colour and light (both faces), so a crack shows road
function skirts(L) {
  const { pos, idx } = L, key = (i) => `${Math.round(pos[i * 3] * 20)},${Math.round(pos[i * 3 + 2] * 20)}`;
  const count = new Map(), ek = (a, b) => { const p = key(a), q = key(b); return p < q ? p + '|' + q : q + '|' + p; };
  for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) { const k = ek(idx[t + e], idx[t + (e + 1) % 3]); count.set(k, (count.get(k) || 0) + 1); }
  const P = [], N = [], C = [], I = [];
  let n = pos.length / 3;
  for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) {
    const a = idx[t + e], b = idx[t + (e + 1) % 3];
    if (count.get(ek(a, b)) !== 1) continue;
    for (const v of [a, b, b, a]) { P.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); N.push(0, 1, 0); C.push(L.code[v]); }
    P[P.length - 5] -= 0.3; P[P.length - 2] -= 0.3; // (the last two corners hang 0.3 m down)
    I.push(n, n + 1, n + 2, n, n + 2, n + 3, n, n + 2, n + 1, n, n + 3, n + 2);
    n += 4;
  }
  if (!I.length) return;
  const grow = (A, B, T) => { const o = new T(A.length + B.length); o.set(A); o.set(B, A.length); return o; };
  L.pos = grow(pos, P, Float32Array); L.nrm = grow(L.nrm, N, Float32Array); L.code = grow(L.code, C, Uint16Array); L.idx = grow(idx, I, Uint32Array);
}
// the survey's road surfaces drawn by the world's own road shader (osmShaders ROADS), so the streets and pavements
// look the same inside the zone as outside it: carriageways as its asphalt, pavements and islands as its paving.
// They are polygons, not the map's ribbons, so the ribbon's own paint (lane lines, gutters, drains, the kerb band)
// is off: every point reads as inside a junction box (aJn 0), far from a kerb (u 8) on a wide road (hw 30). The
// real lines and crossings are the survey's, drawn on top. aRd: class 3, Tokyo (8) + dense (4) + one-way (1);
// 'along' runs in world space, so what the shader lays along a road (its tiles' fade, the cracks) stays steady
function roadAttrs(L) {
  const n = L.pos.length / 3, rd = new Float32Array(n * 4), jn = new Float32Array(n * 2), kind = new Float32Array(n), mg = new Float32Array(n * 2), uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const walk = L.code[i] >= 3;
    rd.set([3, 30, 1, 13], i * 4);
    kind[i] = walk ? 3 : 0;
    uv[i * 2] = walk ? 8 : 0.5;
    uv[i * 2 + 1] = (L.pos[i * 3] + L.pos[i * 3 + 2]) * 0.7071;
  }
  return { road: { rd, jn, kind, mg, uv } };
}
// where the carriageways are (not the pavements, islands or paved lanes): the half-metre squares whose middle is on one,
// as (row << 16 | column) from 4 km north-west of the zone's middle. Before the skirts go on
function carCells(L) {
  const { pos, idx, code } = L, out = [];
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    if (code[a] !== 1 && code[a] !== 2) continue;
    const ax = pos[a * 3] * 2 + 8192, az = pos[a * 3 + 2] * 2 + 8192, bx = pos[b * 3] * 2 + 8192, bz = pos[b * 3 + 2] * 2 + 8192, cx = pos[c * 3] * 2 + 8192, cz = pos[c * 3 + 2] * 2 + 8192;
    const A = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(A) < 1e-3) continue;
    for (let j = Math.ceil(Math.min(az, bz, cz) - 0.5); j + 0.5 <= Math.max(az, bz, cz); j++) for (let i = Math.ceil(Math.min(ax, bx, cx) - 0.5); i + 0.5 <= Math.max(ax, bx, cx); i++) {
      const x = i + 0.5 - ax, z = j + 0.5 - az, u = (x * (cz - az) - (cx - ax) * z) / A, v = ((bx - ax) * z - x * (bz - az)) / A;
      if (u >= 0 && v >= 0 && u + v <= 1) out.push((j << 16) | i);
    }
  }
  return new Uint32Array(out);
}
// the survey's street trees, one feature each (trunk and crown may be separate pieces): their pieces (triangles
// joined by shared corners) gathered by where they stand, each tree's foot, height and spread: [x, y, z, h, w] ...
function vegTrees(L) {
  const { pos, idx } = L, n = pos.length / 3;
  const key = new Map(), parent = new Int32Array(n).map((_, i) => i);
  const find = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(pos[i * 3] * 20)},${Math.round(pos[i * 3 + 1] * 20)},${Math.round(pos[i * 3 + 2] * 20)}`;
    const w = key.get(k);
    if (w === undefined) key.set(k, i); else parent[find(i)] = find(w);
  }
  for (let t = 0; t < idx.length; t += 3) { const a = find(idx[t]); parent[find(idx[t + 1])] = a; parent[find(idx[t + 2])] = a; }
  const box = new Map();
  for (let i = 0; i < n; i++) {
    const r = find(i), x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    let b = box.get(r);
    if (!b) box.set(r, (b = [x, y, z, x, y, z]));
    else { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.min(b[2], z); b[3] = Math.max(b[3], x); b[4] = Math.max(b[4], y); b[5] = Math.max(b[5], z); }
  }
  // pieces whose centres are within 1.5 m of each other are one tree
  const trees = [], grid = new Map();
  for (const b of box.values()) {
    const cx = (b[0] + b[3]) / 2, cz = (b[2] + b[5]) / 2, gk = `${Math.round(cx / 3)},${Math.round(cz / 3)}`;
    let t = null;
    for (let dx = -1; dx <= 1 && !t; dx++) for (let dz = -1; dz <= 1 && !t; dz++) {
      for (const c of grid.get(`${Math.round(cx / 3) + dx},${Math.round(cz / 3) + dz}`) || []) if (Math.hypot(c.cx - cx, c.cz - cz) < 1.5) { t = c; break; }
    }
    if (!t) { t = { cx, cz, b: b.slice() }; trees.push(t); (grid.get(gk) || grid.set(gk, []).get(gk)).push(t); continue; }
    for (let q = 0; q < 3; q++) { t.b[q] = Math.min(t.b[q], b[q]); t.b[q + 3] = Math.max(t.b[q + 3], b[q + 3]); }
  }
  const out = new Float32Array(trees.length * 5);
  trees.forEach((t, i) => out.set([t.cx, t.b[1], t.cz, t.b[4] - t.b[1], Math.max(t.b[3] - t.b[0], t.b[5] - t.b[2])], i * 5));
  return out;
}
// the same furniture for a chunk some way off: the triangles that still tell when it may be 5 cm out (over the same points)
async function plainer(L, idx, col) {
  try {
    await MeshoptSimplifier.ready;
    const n = L.pos.length / 3, A = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { A[i * 6 + k] = L.nrm[i * 3 + k]; A[i * 6 + 3 + k] = col[i * 3 + k]; }
    const [far] = MeshoptSimplifier.simplifyWithAttributes(idx, L.pos, 3, A, 6, [0.004, 0.004, 0.004, 0.05, 0.05, 0.05], null, 0, 0.05, ['ErrorAbsolute', 'Prune']);
    return far.length && far.length < idx.length * 0.75 ? far : null;
  } catch { return null; }
}
async function unpack(url) {
  await MeshoptDecoder.ready;
  const { head, body } = await fetchChunk(url);
  const meshes = [], keep = [];
  let off = 0, pieces = null, trees = null, car = null, rails = null;
  const put = (kind, L, idx, col, extra = {}) => { meshes.push({ kind, pos: L.pos, nrm: L.nrm, idx, col, ...extra }); };
  for (const k of ['bldg', 'road', 'frn', 'veg', 'brid']) {
    const m = head.layers[k];
    if (!m) continue;
    const L = decodeLayer(m, body, off);
    off = L.next;
    if (k !== 'bldg') rails = railLines(L.pos, L.idx, (v) => L.code[v] === 45) || rails; // (the guard rails: skateTricks.js)
    if (k === 'bldg') {
      const A = buildingAttrs(L, head.table); cornerLooks(L, head.table, A);
      put('bldg', L, L.idx, A.col, { fac: A.fac, uv: A.uv, bid: Uint16Array.from(L.code), feet: wallFeet(L) });
      pieces = roofPieces(L, head.table);
    } else if (k === 'frn') {
      L.idx = L.idx.filter((v, i) => L.code[L.idx[i - (i % 3)]] !== WAY_DOWN);
      const [flat, solid] = split(L, (c) => MARK.has(c)), col = colours(L, FRN_COL);
      if (flat) put('mark', L, flat, col);
      if (solid) put('prop', L, solid, col, { far: await plainer(L, solid, col) });
    } else if (k === 'veg') {
      trees = vegTrees(L); // (drawn as the game's own plants: src/render/veg)
    } else {
      // (the road surfaces lit as flat ground, like the map's roads: their polygons' own normals would make the toon
      // ramp step from one to the next)
      if (k === 'road') {
        for (let i = 0; i < L.nrm.length; i += 3) { L.nrm[i] = 0; L.nrm[i + 1] = 1; L.nrm[i + 2] = 0; }
        car = carCells(L);
        skirts(L);
      }
      put(k === 'road' ? 'road' : 'struct', L, L.idx, colours(L, k === 'road' ? ROAD_COL : FRN_COL), k === 'road' ? roadAttrs(L) : { code: L.code });
    }
  }
  for (const M of meshes) for (const a of [M.pos, M.nrm, M.idx, M.far, M.col, M.fac, M.uv, M.code, M.bid, M.feet, ...(M.road ? Object.values(M.road) : [])]) if (a && !keep.includes(a.buffer)) keep.push(a.buffer);
  for (const p of pieces || []) keep.push(p.ring.buffer, p.tris.buffer);
  if (trees) keep.push(trees.buffer);
  if (car) keep.push(car.buffer);
  if (rails) keep.push(rails.buffer);
  return { msg: { head: { x0: head.x0, z0: head.z0, size: head.size, buildings: head.table.length, base: Float32Array.from(head.table, (T) => T[4]), span: Uint8Array.from(head.table, (T) => (T[3] & 128 ? 1 : 0)) }, meshes, pieces, trees, car, rails }, keep };
}
async function unpackGround(url) {
  const { head, body } = await fetchChunk(url);
  const n = head.n, H = new Uint16Array(body.slice(0, n * n * 2).buffer), M = body.slice(n * n * 2, n * n * 3);
  return { msg: { n, cell: head.cell, half: head.half, min: head.min, H, M }, keep: [H.buffer, M.buffer] };
}
self.onmessage = async (e) => {
  const { id, url, ground } = e.data;
  try {
    const { msg, keep } = ground ? await unpackGround(url) : await unpack(url);
    self.postMessage({ id, ok: true, data: msg }, keep);
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err?.message || err) });
  }
};
