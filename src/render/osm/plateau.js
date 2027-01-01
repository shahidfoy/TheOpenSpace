import * as THREE from 'three';
import { PLATEAU_ZONES, zoneBox, plateauAt } from '../../data/plateau.js';
import { propMaterial, roadMaterial, groundMarkMaterial, groundWash, structMaterial } from './osmShaders.js';
import { Passages } from './passages.js';
import { Expressway, tidy } from './expressway.js';
import { WestExit } from './westExit.js';
import { KitTiers, tierKit } from './kitTiers.js';
import { tower109 } from './tower109.js';
import { scrambleCorners, cornerScreens, cornerSolids } from './corners.js';
import { scramblePaint } from './scramblePaint.js';
import { arcadeFronts, arcadeSolids, clearFronts } from '../arcade/front.js';
import { inFront, CLEAR } from '../../data/shops.js';
import { shells } from './under/realExits.js';
import { ShibuyaStation } from './shibuyaStation.js';
import { clearMesh, dropIn, openCells, overDeck, roomsAt, underHall } from './jr/clear.js';
import { GinzaStation } from './ginzaStation.js';
import * as STREET_GREEN from '../../data/shibuyaGreen.js';
import { onJr, inGinzaCut } from '../../data/shibuyaRail.js';
import { inWay } from '../../data/shibuyaKeio.js';
import { TUBES } from '../../data/shibuyaTubes.js';
import { boreOut } from './boreOut.js';
import { hall } from './hallCut.js';
import { roofKit } from './roofKit.js';
import { cellMeshes, joinCells } from './meshCells.js';
import { breath } from '../bootJobs.js';
import { bounds, gpuOnly, gpuOnlyAll, packedNormals } from '../lean.js';
import { loadKitFile, streetKit } from './streetKit.js';
import { Builder } from '../veg/foliage.js';
import { vegKit, loadVeg } from './vegetation.js';
import { ShibuyaGreen } from './shibuyaGreen.js';
import { HeroStretch } from './heroStretch.js';
import { BareGround } from './bareGround.js';
import { ivyClimb, ivyDrape, growthRng } from '../veg/wallGrowth.js';
import { WideFeed } from './wideScreens.js';
import { PasteUps } from './pasteUps.js';
import { Signs } from './signs.js';
import { LightPools } from './lightPools.js';
import { latOfRow, lonOfCol } from './osmLayer.js';
import { workerPool } from './workerPool.js';

// PLATEAU ZONES IN THE STREET (see src/data/plateau.js): the real city from Japan MLIT's surveyed 3D models, packed
// by scripts/plateau/build-<id>.mjs. Per zone: 16 chunks of buildings (drawn by the map's own facade shader, so
// they take the same windows, shopfronts and colours as the rest of the city), road surfaces, street furniture,
// trees and bridges, and the ground: a 2 m height grid that the walker, the cars and every prop stand on (through
// EarthView.groundHeight), drawn where no road or building covers it. The map's terrain steps aside inside the
// zone (uZone); outside it the zone's ground blends into the terrain over BAND metres.
// Heights: the survey's are above the geoid (~sea level), and so are the terrain tiles', but a few metres apart:
// the zone is lifted by the median difference round its edge, so its ground meets the terrain there.
const D2R = Math.PI / 180;
const BAND = 80;        // the blend from the zone's ground to the terrain, outside the zone (m): at least this wide,
const MAX_BAND = 480;   // and wider where they're far apart (the survey and the terrain model disagree by up to ~12 m
const IVY_NEAR = 220; // m: the green walls are drawn only within this of their chunk
const PLAIN_FAR = 48; // m: the survey's street furniture, plainer in the chunks further off than this
const ROOF_NEAR = 420; // m: what stands on the roofs, within this of its chunk
const VEG_FULL = { ultra: 180, high: 125, medium: 100, mobile: 110 }; // m: the surveyed trees' full models nearer than this, the light ones beyond
const GRADE = 0.045;    // along an edge, one lift can't fit every side): as wide as a gentle street grade needs
const LOAD = 3500;      // loaded within this far of a zone (m)
const SINK = 0.04;
const SHADOW_NEAR = 170; // chunks within this of you cast shadows (m)      // the ground grid under the surveyed road surfaces (m)


// the chunk files, unpacked in a worker (plateauWorker.js)
let worker = null, jobs = new Map(), nextJob = 1;
function unpack(url, ground = false) {
  worker ||= workerPool({
    make: () => new Worker(new URL('./plateauWorker.js', import.meta.url), { type: 'module' }),
    answer: (e) => { const j = jobs.get(e.data.id); jobs.delete(e.data.id); if (e.data.ok) j.res(e.data.data); else j.rej(new Error(e.data.error)); },
  });
  return new Promise((res, rej) => { const id = nextJob++; jobs.set(id, { res, rej }); worker.postMessage({ id, url: new URL(url, location.href).href, ground }); });
}
const GROUND = new THREE.Color(0xb9b3a8).convertSRGBToLinear(), ASPHALT = new THREE.Color(0x85878f).convertSRGBToLinear();

// The open ground of the survey (plazas, forecourts, lots: no road surface, no building on it) re-levelled from the
// paved surfaces round it alone. The converter filled it from everything near, building bases too, so it could sit a
// step below the pavement beside it; now it rises to meet the pavement and eases across between the kerbs round it.
// (first, the expressway's deck out of it: over the last 60 m to the square's west edge the survey has no street under
// it, so the converter took the deck itself, 11 m up, for the street. The open ground was filled up to it in a hill, and
// the blend past the edge carried that on into the city outside. xw: expressway.json)
function deckOffGround(G, xw) {
  const { n, cell, half, min, H, M } = G, gone = [], out = new Uint8Array(n * n);
  for (const L of xw?.lines || []) {
    const S = L.s, g = S.map((q) => (q[9] > -900 ? q[9] : q[11] > -900 ? q[11] : q[12]));
    S.forEach((q, i) => {
      let u = g[i];
      for (let d = 1; !(u > -900) && d < 40; d++) u = g[i - d] > -900 ? g[i - d] : g[i + d] ?? -999;
      const at = (x, z) => { const a = Math.floor((x + half) / cell), b = Math.floor((z + half) / cell); return a < 0 || b < 0 || a >= n || b >= n ? -1 : b * n + a; };
      const c = at(q[0], q[2]);
      if (!(u > -900) || q[1] < u + 4 || c < 0 || min + H[c] / 100 < u + 3) return; // (the street is there under it)
      (G.wasAt ||= []).push([q[0], q[2]]);
      const R = (q[6] - q[5]) / 2 + 10;
      for (let x = q[0] - R; x <= q[0] + R; x += cell) for (let z = q[2] - R; z <= q[2] + R; z += cell) {
        const k = at(x, z);
        if (k >= 0 && !out[k] && M[k] === 1 && min + H[k] / 100 > u + 0.8 && Math.hypot(x - q[0], z - q[2]) < R) { out[k] = 1; gone.push(k); }
      }
    });
  }
  // and beside the slip road up from Dogenzaka-ue: the street under the expressway there lay 1 to 3 m up, in ridges, and
  // nothing was drawn on it (a dark hole with a saw-tooth edge). Down to the street, all but the slip road's own strip
  const [main, ...slips] = xw?.lines || [];
  for (const q of main?.s || []) {
    const near = slips.flatMap((L) => L.s).filter((e) => Math.hypot(e[0] - q[0], e[2] - q[2]) < 45), u = q[11] > -900 ? q[11] : q[12];
    if (!near.length || !(u > -900) || q[1] < u + 4) continue;
    const R = (q[6] - q[5]) / 2 + 12;
    for (let x = q[0] - R; x <= q[0] + R; x += cell) for (let z = q[2] - R; z <= q[2] + R; z += cell) {
      const a = Math.floor((x + half) / cell), b = Math.floor((z + half) / cell), k = b * n + a;
      if (a < 0 || b < 0 || a >= n || b >= n || out[k] || M[k] !== 1 || min + H[k] / 100 < u + 0.5) continue;
      const cx = -half + (a + 0.5) * cell, cz = -half + (b + 0.5) * cell;
      if (near.some((e) => Math.hypot(cx - e[0], cz - e[2]) < (e[6] - e[5]) / 2 + 1.6)) continue;
      out[k] = 1; gone.push(k);
    }
  }
  if (!gone.length) return;
  // the open ground within 110 m of it, filled again from what is left: outward from it, then smoothed
  const T = Math.round(110 / cell), todo = [];
  for (const k of gone) M[k] = 0;
  const near = new Uint8Array(n * n);
  let f = gone.slice(); for (const k of f) near[k] = 1;
  for (let p = 0; p < T && f.length; p++) { const nx = []; for (const k of f) { const i = k % n; for (const q of [i ? k - 1 : -1, i < n - 1 ? k + 1 : -1, k - n, k + n]) if (q >= 0 && q < n * n && !near[q] && !M[q]) { near[q] = 1; nx.push(q); } } f = nx; }
  const h = Float32Array.from(H), set = new Uint8Array(n * n).fill(1);
  for (let k = 0; k < n * n; k++) if (near[k]) { set[k] = 0; todo.push(k); }
  const nb = (k) => { const i = k % n; return [i ? k - 1 : -1, i < n - 1 ? k + 1 : -1, k - n, k + n].filter((q) => q >= 0 && q < n * n); };
  for (let left = todo; left.length;) {
    const put = [], rest = [];
    for (const k of left) { let t = 0, c = 0; for (const q of nb(k)) if (set[q]) { t += h[q]; c++; } if (c) put.push([k, t / c]); else rest.push(k); }
    if (!put.length) break;
    for (const [k, v] of put) { h[k] = v; set[k] = 1; }
    left = rest;
  }
  for (let it = 0; it < 60; it++) for (const k of todo) { const N = nb(k); let t = 0; for (const q of N) t += h[q]; h[k] = t / N.length; }
  for (const k of todo) H[k] = Math.round(h[k]);
  // (the places it was, and 6 m round them: the survey's road surfaces slope down there from the deck to the street)
  const was = (G.wasDeck = new Uint8Array(n * n)), r = Math.ceil(6 / cell);
  for (const k of gone) { const i = k % n, j = (k - i) / n; for (let b = Math.max(0, j - r); b <= Math.min(n - 1, j + r); b++) for (let a = Math.max(0, i - r); a <= Math.min(n - 1, i + r); a++) was[b * n + a] = 1; }
}
// and where the slip road climbs off the street the ground beneath it stood through its deck, by up to 0.3 m: under it
function groundUnderSlip(G, xw) {
  const { n, cell, half, min, H } = G, at = (x, z) => { const a = Math.floor((x + half) / cell), b = Math.floor((z + half) / cell); return a < 0 || b < 0 || a >= n || b >= n ? -1 : b * n + a; };
  for (const { s: S } of (xw?.lines || []).slice(1)) {
    const k0 = at(S[0][0], S[0][2]), g0 = k0 < 0 ? S[0][1] : min + H[k0] / 100, up = g0 - S[0][1];
    if (Math.abs(up) < 0.6) for (let i = 0; i < 8 && i < S.length; i++) S[i][1] += (up + 0.02) * (1 - i / 8); // (its foot level with the street)
    for (let i = 0; i + 1 < S.length; i++) for (let u = 0; u < 1; u += 0.1) {
      const p = S[i], q = S[i + 1], y = p[1] + (q[1] - p[1]) * u, w = p[6] + 0.3 + cell * 0.7;
      if (!i && u < 0.5) continue;
      for (let o = -w; o <= w; o += cell * 0.4) {
        const k = at(p[0] + (q[0] - p[0]) * u - p[4] * o, p[2] + (q[2] - p[2]) * u + p[3] * o), h = k < 0 ? 0 : min + H[k] / 100;
        if (k >= 0 && h > y - 0.2 && h < y + 1.5) H[k] = Math.round((y - 0.2 - min) * 100);
      }
    }
  }
}
function levelOpenGround(G) {
  const { n, H, M } = G, open = (k) => M[k] === 0;
  const h = new Float32Array(n * n), fixed = new Uint8Array(n * n);
  for (let k = 0; k < n * n; k++) { h[k] = H[k]; fixed[k] = M[k] & 1 ? 1 : 0; }
  // seed: each open cell from the paved cells it reaches first (the highest of those met in the same pass)
  let front = [];
  for (let k = 0; k < n * n; k++) if (fixed[k]) front.push(k);
  const seen = Uint8Array.from(fixed);
  for (let pass = 0; pass < 40 && front.length; pass++) {
    const next = [], best = new Map();
    for (const k of front) {
      const i = k % n, j = (k - i) / n;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ii = i + a, jj = j + b;
        if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue;
        const q = jj * n + ii;
        if (seen[q] || !open(q)) continue;
        best.set(q, Math.max(best.get(q) ?? -Infinity, h[k]));
      }
    }
    for (const [q, v] of best) { h[q] = v; seen[q] = 1; next.push(q); }
    front = next;
  }
  // then smoothed with the pavement held where it is (the open cells only), never below the kerb beside them
  for (let it = 0; it < 24; it++) for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
    const k = j * n + i;
    if (!seen[k] || fixed[k] || !open(k)) continue;
    let s = 0, c = 0, lo = -Infinity;
    for (const q of [k - 1, k + 1, k - n, k + n]) { if (M[q] & 2) continue; s += h[q]; c++; if (fixed[q]) lo = Math.max(lo, h[q]); }
    if (c) h[k] = Math.max(lo, s / c);
  }
  for (let k = 0; k < n * n; k++) if (seen[k] && !fixed[k] && open(k)) H[k] = Math.max(0, Math.min(65535, Math.round(h[k])));
  // and the building cells along a building's edge (two deep), up to the paving beside them: a footprint's cells reach
  // past its walls on the 2 m grid, and left at the building's base they dragged the ground down into a dark wedge at
  // every wall foot (or, not drawn at all, left a jagged gap down to the underlay). Under the building it's hidden
  const ring = (k, i, j, ok) => { let m = -1; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const ii = i + a, jj = j + b; if ((a || b) && ii >= 0 && jj >= 0 && ii < n && jj < n && ok(jj * n + ii)) m = Math.max(m, H[jj * n + ii]); } return m; };
  const rim = new Uint8Array(n * n);
  for (const depth of [1, 2]) {
    const up = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i;
      if (!(M[k] & 2) || rim[k]) continue;
      const m = ring(k, i, j, (q) => (depth === 1 ? !(M[q] & 2) : rim[q] === 1));
      if (m >= 0) up.push(k, Math.max(H[k], m));
    }
    for (let q = 0; q < up.length; q += 2) { H[up[q]] = up[q + 1]; rim[up[q]] = depth; }
  }
  G.rim = rim;
}

// Where the survey has streets: G.cover, 1 within ~14 m of a paved cell. Its road data covers a rounded patch of the
// square, not its corners; there the map's own roads stay (osmLayer.js), on ground eased flat enough to drive: the grid
// has only the buildings' feet to go by, each at its own height
function surveyCover(G) {
  const { n, H, M } = G, C = new Uint8Array(n * n);
  let front = [];
  for (let k = 0; k < n * n; k++) if (M[k] & 1) { C[k] = 1; front.push(k); }
  for (let d = 0; d < 7; d++) {
    const next = [];
    for (const k of front) { const i = k % n; for (const q of [i ? k - 1 : -1, i < n - 1 ? k + 1 : -1, k - n, k + n]) if (q >= 0 && q < n * n && !C[q]) { C[q] = 1; next.push(q); } }
    front = next;
  }
  // (a wide blur of the uncovered cells alone, the covered ones held: 40 passes ≈ 18 m)
  const un = []; for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) if (!C[j * n + i]) un.push(j * n + i);
  let a = Float32Array.from(H);
  for (let it = 0; it < 80; it++) { const b = a.slice(); for (const k of un) b[k] = (a[k] * 2 + a[k - 1] + a[k + 1] + a[k - n] + a[k + n]) / 6; a = b; }
  for (const k of un) H[k] = Math.max(0, Math.min(65535, Math.round(a[k])));
  G.cover = C;
}
// the streets' heights along the zone's four edges: from the paved cells of its outermost rows alone, the gaps between
// them taken from what stands there, smoothed over ~25 m. Returns (x, z) on the edge → height
// (and where the expressway goes under the street at the edge, the street over it, not its trench: that was read as the
// street, and drew the land outside down after it by up to 5 m)
function edgeProfile({ n, cell, half, min, H, M }, xw) {
  const cuts = [];
  for (const L of xw?.lines || []) for (const q of L.s) {
    if (Math.abs(q[0]) < half - 40 && Math.abs(q[2]) < half - 40) continue;
    const g = [q[11], q[12]].filter((v) => v > -900);
    if (g.length && q[1] < Math.min(...g) - 1.5) cuts.push([q[0], q[2], (q[6] - q[5]) / 2 + 20, g.reduce((a, b) => a + b) / g.length]);
  }
  const street = (x, z) => { let b = null, bd = 1e9; for (const c of cuts) { const d = Math.hypot(x - c[0], z - c[1]); if (d < c[2] && d < bd) { bd = d; b = c[3]; } } return b; };
  const side = (R, at) => {
    // (each place's height and how much it counts: a street's in full, a building's foot or bare ground hardly)
    const v = new Float64Array(n), w = new Float64Array(n), out = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let k = at(i, 0);
      w[i] = 0.06;
      for (let d = 0; d < 6; d++) if ((M[at(i, d)] & 3) === 1) { k = at(i, d); w[i] = 1; break; }
      v[i] = min + H[k] / 100;
      const e = at(i, 0), y = cuts.length ? street((e % n + 0.5) * cell - half, (Math.floor(e / n) + 0.5) * cell - half) : null;
      if (y != null) { v[i] = y; w[i] = 1; }
    }
    for (let i = 0; i < n; i++) {
      let s = 0, t = 0;
      for (let j = Math.max(0, i - R * 2); j <= Math.min(n - 1, i + R * 2); j++) { const g = w[j] * Math.exp(-((j - i) ** 2) / (R * R * 0.5)); s += g * v[j]; t += g; }
      out[i] = s / t;
    }
    return out;
  };
  // (two: as the streets are, for the ground just outside; and broad, over ~200 m, for further off, where a dip in the
  // edge carried straight out would lie across the land as a ditch)
  const all = [14, 70].map((R) => [side(R, (i, d) => i * n + d), side(R, (i, d) => i * n + n - 1 - d), side(R, (i, d) => d * n + i), side(R, (i, d) => (n - 1 - d) * n + i)]);
  const get = (A, t) => { const u = Math.max(0, Math.min(n - 1.001, (t + half) / cell - 0.5)), i = Math.floor(u); return A[i] + (A[i + 1] - A[i]) * (u - i); };
  const val = ([W, E, N, S], x, z) => {
    // (at a corner the two edges' profiles meet: weighted by how near each edge is)
    const dx = half - Math.abs(x), dz = half - Math.abs(z), a = get(x > 0 ? E : W, z), b = get(z > 0 ? S : N, x);
    if (dx > 40) return b; if (dz > 40) return a;
    const w = (dz + 0.01) / (dx + dz + 0.02);
    return a * w + b * (1 - w);
  };
  const f = (x, z, out) => { const k = Math.min(1, Math.max(0, (out - 15) / 150)), t = k * k * (3 - 2 * k), a = val(all[0], x, z); return t ? a + (val(all[1], x, z) - a) * t : a; };
  f.cut = (x, z) => cuts.length > 0 && street(x, z) != null;
  return f;
}

const _fr = new THREE.Frustum(), _pm = new THREE.Matrix4(), _sp = new THREE.Sphere();

// a building that stood wholly in a road or on the railway (posts-shibuya.mjs): the opening left only its roof in the air
function clearShells(z, data, gone = []) { return leaveOut(data, z.Z.id === 'shibuya' ? [...gone, ...shells(data.pieces)] : gone); } // (its subway entrances, which it has as buildings too: ours stand there)
function leaveOut(data, gone) {
  if (!gone) return data;
  for (const M of data.meshes) {
    if (M.kind !== 'bldg') continue;
    const keep = [];
    for (let t = 0; t < M.idx.length; t += 3) if (!gone.includes(M.bid[M.idx[t]])) keep.push(M.idx[t], M.idx[t + 1], M.idx[t + 2]);
    M.idx = Uint32Array.from(keep);
  }
  data.pieces = data.pieces?.filter((p) => !gone.includes(p.bi));
  return data;
}
// where each shop's wall begins and how long it is, in bays: the survey's bays are counted from the city's corner, not
// the wall's, so without this a shopfront began and ended wherever a multiple of 2.6 m fell. Per corner of the mesh:
// [its wall's first bay, how many, 16 (nothing 3D stands on it: the whole front is painted) + 128 x which of its
// building's walls it is, 0] (facade.js aShop)
function shopWalls(M) {
  const { pos: P, nrm: N, idx: I, fac: F, uv } = M, n = P.length / 3, out = new Float32Array(n * 4), walls = new Map(), of = new Array(n), count = new Map();
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t];
    if (F[a * 4] > 19.5 || !(F[a * 4 + 3] & 2)) continue;
    const nx = N[a * 3], nz = N[a * 3 + 2], l = Math.hypot(nx, nz) || 1, ux = nx / l, uz = nz / l;
    const k = `${F[a * 4 + 1].toFixed(4)},${Math.round(Math.atan2(ux, uz) * 12)},${Math.round((P[a * 3] * ux + P[a * 3 + 2] * uz) * 1.5)}`;
    let f = walls.get(k); if (!f) { const b = k.split(',')[0], c = count.get(b) || 0; count.set(b, c + 1); walls.set(k, (f = [Infinity, -Infinity, c % 24])); }
    const low = Math.min(uv[a * 2 + 1], uv[I[t + 1] * 2 + 1], uv[I[t + 2] * 2 + 1]) < 3; // (only what comes down to the street)
    for (let e = 0; e < 3; e++) { const v = I[t + e]; of[v] = f; if (low) { f[0] = Math.min(f[0], uv[v * 2]); f[1] = Math.max(f[1], uv[v * 2]); } }
  }
  for (let v = 0; v < n; v++) { const f = of[v]; if (f && f[1] > f[0]) out.set([f[0], f[1] - f[0], 16 + 128 * f[2], 0], v * 4); }
  return out;
}

// the railway tunnels under the square, as the halls boreOut() clears (their insides: 0.7 m under the rails to just under the roof)
const tubeHalls = () => TUBES.map((T) => { const P = T.map(([x, , z]) => ({ x, z })), N = P.map((_, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; return [-(b.z - a.z) / l, (b.x - a.x) / l]; }); return hall(P, N, T.map((q) => q[1] + 0.75), -2.65, 2.65); });

export class Plateau {
  constructor(layer) {
    this.layer = layer;
    this.view = layer.view;
    const U = layer.U, ramp = layer.ramp;
    this.mats = {
      road: roadMaterial(U, ramp, false), // (the world's own road shader: plateauWorker roadAttrs)
      mark: groundMarkMaterial(U, ramp, { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }, 'plt-mark'),
      ground: propMaterial(U, ramp, { vertexColors: true }, 'plt-ground'),
      prop: propMaterial(U, ramp, { vertexColors: true }, 'plt-prop'),
      paint: structMaterial(U, ramp, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }),
      struct: structMaterial(U, ramp), // (the bridges, decks and the expressway: what each face is made of)
    };
    this.feeds = []; this.feedAt = 0;
    this.zones = PLATEAU_ZONES.map((Z) => ({ Z, B: zoneBox(Z), state: 'idle', group: null, chunks: [], ground: null, off: null, origin: null, t: 0 }));
  }

  // ---------------------------------------------------------------- per frame
  update(dt, lat, lon, hour = 12) {
    const cl = Math.cos(lat * D2R);
    let hole = null, cut = null;
    let screens = false;
    for (const z of this.zones) {
      const d = Math.hypot((z.Z.lat - lat) * 111195, (z.Z.lon - lon) * 111195 * cl);
      z.away = d >= LOAD + 1500; // (the menu's Tokyo, once you have gone somewhere else: no loading screen waits for it)
      if (d < LOAD && z.state === 'idle') this.load(z);
      if (z.state !== 'ready') continue;
      const want = !z.away;
      z.group.visible = want;
      // (far away it isn't anywhere in the scene: left standing where it last was, near the middle of every other city you
      // went to next, its square there still counted as surveyed ground, with no pavements, and everyone's feet sank in)
      if (!want) { z.origin = null; z.group.position.set(1e7, 0, 1e7); continue; }
      // lined up with the terrain round its edge (again now and then: finer terrain arrives as you come near)
      z.t -= dt;
      if (z.t <= 0) { z.t = 2; this.align(z); }
      if (z.off == null) continue;
      if (z.origin !== this.view.origin) this.place(z);
      for (const q of [z.station, z.ginza]) q?.update(this.view.osm?.rail?.trains?.list, z.group.position); // (its platform doors)
      hole = z.B;
      if (z.express?.hole) cut = z;
      screens ||= d < 1500 && z.screens?.length > 0;
      // shadows only from the chunks near you (the sun's shadow box is ~110 m each way; every chunk drawn into it
      // costs a third of the frame)
      const [px, pz] = this.local(z, lat, lon);
      for (const C of z.chunks) {
        const dx = Math.max(0, C.x0 - px, px - (C.x0 + C.size)), dz = Math.max(0, C.z0 - pz, pz - (C.z0 + C.size));
        const cast = Math.hypot(dx, dz) < SHADOW_NEAR;
        if (cast !== C.cast) { C.cast = cast; for (const m of C.casters) m.castShadow = cast; }
        if (C.ivy) for (const m of C.ivy) { const K = m.userData.cell; m.visible = Math.hypot(K[0] - px, K[1] - pz) - K[2] < IVY_NEAR; }
        // (its buildings and furniture: in squares round you, whole further off)
        if (C.split) { const far = Math.hypot(dx, dz) > (C.afar ? PLAIN_FAR : PLAIN_FAR + 6); if (far !== C.afar) { C.afar = far; for (const [cells, whole] of C.split) { for (const m of cells) m.visible = !far; for (const m of whole) m.visible = far; } } }
      }
      this.shopfronts(z, px, pz);
      z.green?.update(px, pz); z.hero?.update(px, pz);
      this.bareGround(z, px, pz);
      z.express?.update(px, pz, hour, this.layer.U.uWet.value);
    }
    // the big screens: only the ones you can see are redrawn, one a frame (each redraw and upload is over a millisecond)
    if (screens) {
      const cam = this.view.camera;
      _fr.setFromProjectionMatrix(_pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      const n = this.feeds.length;
      let drawn = false;
      for (let k = 0; k < n; k++) {
        const i = (this.feedAt + k) % n, f = this.feeds[i], m = f.mesh, s = m.geometry.boundingSphere || (m.geometry.computeBoundingSphere(), m.geometry.boundingSphere);
        _sp.copy(s).applyMatrix4(m.matrixWorld);
        const seen = f.first !== true || (_sp.center.distanceToSquared(cam.position) < 600 * 600 && _fr.intersectsSphere(_sp));
        if (f.update(dt, hour, seen && !drawn)) { drawn = true; f.first = true; this.feedAt = (i + 1) % n; }
      }
    }
    for (const z of this.zones) { z.signs?.update(hour); z.pools?.update(hour, this.layer.U.uWet.value); groundWash(z.pools); }
    // the terrain steps aside inside the zone (Mercator box for its shader)
    const u = this.view.terrainUniforms?.uZone;
    const m = (la) => { const s = Math.sin(la * D2R); return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };
    const uc = this.view.terrainUniforms?.uCut;
    if (uc) { // (and over the expressway's open cut, past the zone's edge)
      if (cut) { const [x0, s0, x1, s1] = cut.express.hole, cl2 = Math.cos(cut.Z.lat * D2R), lo = (x) => cut.Z.lon + x / (111195 * cl2), la = (s) => cut.Z.lat - s / 111195; uc.value.set((lo(x0) + 180) / 360, m(la(s0)), (lo(x1) + 180) / 360, m(la(s1))); }
      else uc.value.set(2, 2, 2, 2);
    }
    // (the same two in the scene's own metres, which is what the shader cuts by: a map coordinate in 32 bits is good to
    // 2.4 m, and the ground's edge frayed into specks along the zone's border)
    const T = this.view.terrainUniforms, um = T?.uZoneM, cm = T?.uCutM;
    if (um) {
      const Z = this.zones.find((q) => q.B === hole), p = Z?.group.position, h = Z?.Z.half;
      if (Z) um.value.set(p.x - h, p.z - h, p.x + h, p.z + h); else um.value.set(1, 1, 0, 0);
      if (cut) { const [a, b, c, d] = cut.express.hole, q = cut.group.position; cm.value.set(q.x + a, q.z + b, q.x + c, q.z + d); } else cm.value.set(1, 1, 0, 0);
    }
    if (u) {
      if (hole) { u.value.set((hole.w + 180) / 360, m(hole.n), (hole.e + 180) / 360, m(hole.s)); }
      else u.value.set(2, 2, 2, 2);
    }
  }

  async load(z) {
    z.state = 'loading';
    try {
      const base = `${import.meta.env.BASE_URL}plateau/${z.Z.id}/`;
      const meta = await (await fetch(base + 'meta.json')).json();
      z.meta = meta;
      // where the converter opened the buildings over a carriageway (bore.mjs): 1 m cells → the opening's top
      z.open = new Map((meta.open || []).map(([i, j, y]) => [i * 65536 + j, y]));
      for (const c of (meta.rail || '').split(' ')) { if (!c) continue; const [i, j, y] = c.split(',').map(Number), k = i * 65536 + j; z.open.set(k, Math.max(y, z.open.get(k) ?? -Infinity)); } // (and over the railway: the station's hall)
      z.ground = await unpack(base + 'ground.bin', true);
      z.levels = new Map();
      const xw = await fetch(base + 'expressway.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
      deckOffGround(z.ground, xw); // (by the survey's own lines: tidy() runs the slip road on 110 m further)
      tidy(xw);
      levelOpenGround(z.ground);
      groundUnderSlip(z.ground, xw);
      if (xw) z.express = new Expressway(xw, (x, s) => this.field(z, x, s), this.mats, this.view.app?.quality, z.Z.half);
      for (const [a, b, c, d] of z.express?.paved || []) { this.putLevel(z, [...a, ...b, ...c]); this.putLevel(z, [...a, ...c, ...d]); } // (the slip road's own surface)
      if (z.express) this.streetOverTunnel(z);
      surveyCover(z.ground);
      z.edge = edgeProfile(z.ground, xw);
      z.tubes = z.Z.id === 'shibuya' ? tubeHalls() : [];
      z.group = new THREE.Group();
      z.group.name = `plateau-${z.Z.id}`;
      z.group.add(this.groundMesh(z), this.underlay(z));
      if (z.express) z.group.add(z.express.group);
      if (z.Z.id === 'shibuya') { z.west = new WestExit((x, s) => this.field(z, x, s) ?? 15, this.mats); z.station = new ShibuyaStation((x, s) => this.field(z, x, s) ?? 15, this.mats); z.ginza = new GinzaStation((x, s) => this.field(z, x, s) ?? 15, this.mats); openCells(z.open, [...z.station.plan.clear(), ...z.ginza.plan.clear()]); z.group.add(z.west.group, z.station.group, z.ginza.group, tower109(this.layer.U), scrambleCorners(this.mats, this.view.app?.quality), scramblePaint((x, s) => this.field(z, x, s) ?? 15, this.mats.mark), arcadeFronts((x, s) => this.field(z, x, s), this.mats)); for (const q of [...z.station.decks, ...z.ginza.decks]) this.putLevel(z, q); }
      const bored = await fetch(base + 'tunnels.json').then((r) => (r.ok ? r.json() : null)).catch(() => null); // (the streets' ways through buildings: bore.mjs)
      if (bored && z.station) { bored.walls = overDeck(bored.walls, bored.regions); underHall(bored, z.station.plan.clear(), z.station.plan.mouths().filter((m) => m.bore)); }
      if (bored) { z.passages = new Passages(bored, this.mats, this.view.app?.quality); z.group.add(z.passages.group); for (const w of z.passages.walls) this.putWall(z, w); }
      gpuOnlyAll(z.group); // (before any of it is drawn: let go as it reaches the GPU)
      this.layer.group.add(z.group);
      // the chunks, two at a time in the worker; each goes into the scene as it comes
      const todo = meta.chunks.slice();
      const next = async () => { for (let c; (c = todo.shift()); ) z.chunks.push(await this.buildChunk(z, clearShells(z, await unpack(base + c.file), meta.gone?.[c.file]))); };
      await Promise.all([next(), next()]);
      if (meta.posts?.length) this.posts(z, meta.posts);
      await this.extras(z, meta);
      gpuOnlyAll(z.group); // (what came since)
      this.layer.view.app?.sending?.unseen(z.group); // (sixty megabytes of ivy among it, that nobody may ever look at)
      z.state = 'ready';
      console.info(`PLATEAU ${z.Z.id}: ${z.chunks.length} chunks, ${z.chunks.reduce((s, c) => s + c.buildings, 0)} buildings`);
    } catch (e) {
      console.warn(`PLATEAU ${z.Z.id} failed to load`, e);
      z.state = 'failed';
    }
  }

  // at the mouth of the expressway's tunnel the ground grid holds the depth of the cut, and the terrain past the edge
  // follows that edge: the street over the tunnel sank into a gully. Its cells there take the street's height
  streetOverTunnel(z) {
    const G = z.ground, S = z.express.lines[0].s, k0 = S.findIndex((q) => q.kind === 'tube');
    // (and the streets either side of the cut: their cells had its floor's depth where it comes within a cell of them)
    for (const q of S) { // (and the street under the deck, where the survey has none just there: its cells had the deck's)
      if (q.kind !== 'air' || Math.abs(q.x) > G.half + 4) continue;
      const v = Math.min(q.g, q.L, q.R);
      for (let a = -2; a <= 2; a += 1) for (let o = -q.h - 3; o <= q.h + 3; o += 1) {
        const i = Math.floor((q.x + q.tx * a + q.nx * o + G.half) / G.cell), j = Math.floor((q.z + q.tz * a + q.nz * o + G.half) / G.cell);
        if (i < 0 || j < 0 || i >= G.n || j >= G.n) continue;
        const k = j * G.n + i;
        if (G.min + G.H[k] / 100 > q.y - 3 && v < q.y - 4) G.H[k] = Math.max(0, Math.round((v - G.min) * 100));
      }
    }
    for (const q of S) {
      if (q.kind !== 'cut' || Math.abs(q.x) > G.half) continue;
      for (let a = -2; a <= 2; a += 1) for (const sd of [-1, 1]) for (let o = q.h + 1.2; o <= q.h + 9; o += 1) {
        const x = q.x + q.tx * a + q.nx * o * sd, s = q.z + q.tz * a + q.nz * o * sd, i = Math.floor((x + G.half) / G.cell), j = Math.floor((s + G.half) / G.cell), v = sd < 0 ? q.L : q.R;
        if (i < 0 || j < 0 || i >= G.n || j >= G.n || z.express.at(x, s, 0.6)) continue;
        const k = j * G.n + i;
        if (G.min + G.H[k] / 100 < v - 1) G.H[k] = Math.max(0, Math.round((v - G.min) * 100));
      }
    }
    if (k0 < 0) return;
    for (let k = Math.max(0, k0 - 2); k < S.length; k++) {
      const q = S[k];
      if (Math.abs(q.x) > G.half + 4) continue;
      for (let a = -2; a <= 2; a += 1) for (let o = -q.h - 3; o <= q.h + 3; o += 1) {
        const x = q.x + q.tx * a + q.nx * o, s = q.z + q.tz * a + q.nz * o, i = Math.floor((x + G.half) / G.cell), j = Math.floor((s + G.half) / G.cell);
        if (i < 0 || j < 0 || i >= G.n || j >= G.n) continue;
        const u = Math.max(0, Math.min(1, (o + q.h) / (2 * q.h)));
        G.H[j * G.n + i] = Math.max(0, Math.round((q.L + (q.R - q.L) * u - G.min) * 100));
      }
    }
  }
  // down in an expressway's cut or tunnel at scene (x, y, z): { y, roof } in the scene, or null (expressway.js below)
  below(x, z, y) {
    for (const Z of this.zones) {
      if (Z.off == null || !Z.express) continue;
      const b = Z.express.below(x - Z.group.position.x, z - Z.group.position.z, y - Z.off);
      if (b) return { y: b.y + Z.off, roof: b.roof == null ? null : b.roof + Z.off };
    }
    return this.layer.cuts.below(x, z, y) || this.layer.roadTunnels.below(x, z, y);
  }
  // the zone whose expressway runs near (lat, lon), and the place in its frame: { E, off, x, s }, or null
  expressNear(lat, lon, reach = 1700) {
    for (const z of this.zones) {
      if (z.off == null || !z.express) continue;
      const [x, s] = this.local(z, lat, lon);
      if (Math.abs(x) < reach && Math.abs(s) < reach) return { E: z.express, off: z.off, x, s };
    }
    return null;
  }
  // is (lat, lon) over an expressway's open cut? (nothing of the map stands or lies there)
  // (nor in the Ginza line's, where the survey's cover has gaps: one of the map's trees stood between its rails)
  openCut(lat, lon) { const e = this.expressNear(lat, lon); return !!e && e.E.openPast(e.x, e.s, 0.4) || this.layer.cuts.bare(lat, lon) || this.inGinza(lat, lon); }
  inGinza(lat, lon) { const Z = this.zones.find((q) => q.Z.id === 'shibuya' && q.B); return !!Z && inGinzaCut(...this.local(Z, lat, lon), 1); }
  // every height the survey has something to stand or drive on at (lat, lon), in the scene: the ground, decks, the
  // expressway; null outside a zone
  // (way: for an expressway's own line; the streets under one never take its deck)
  levelsAt(lat, lon, way = false) {
    for (const Z of this.zones) {
      if (Z.state !== 'ready' || Z.off == null) continue;
      const [x, s] = this.local(Z, lat, lon);
      if (Math.abs(x) > Z.Z.half || Math.abs(s) > Z.Z.half) continue;
      if (!this.coverAt(Z, x, s)) return null;
      const out = [this.field(Z, x, s)], e = way ? Z.express?.deckAt(x, s, 1) : null;
      const put = (y) => { if (!out.some((v) => Math.abs(v - y) < 0.3)) out.push(y); };
      if (e != null) put(e);
      for (const q of Z.levels.get(Math.floor(x / 4) * 4096 + Math.floor(s / 4)) || []) {
        const det = (q[5] - q[8]) * (q[0] - q[6]) + (q[6] - q[3]) * (q[2] - q[8]);
        if (Math.abs(det) < 1e-9) continue;
        const a = ((q[5] - q[8]) * (x - q[6]) + (q[6] - q[3]) * (s - q[8])) / det, b = ((q[8] - q[2]) * (x - q[6]) + (q[0] - q[6]) * (s - q[8])) / det;
        if (a >= -1e-3 && b >= -1e-3 && a + b <= 1.001) put(a * q[1] + b * q[4] + (1 - a - b) * q[7]);
      }
      return out.map((y) => y + Z.off);
    }
    return null;
  }

  // the zones' own detail is in (for the drop's loading screen): the lanes' shop fronts need the street kit
  detailState() {
    let k = 1;
    for (const z of this.zones) if (!z.away && z.state === 'ready' && z.meta?.shops?.length && !z.shopG) k = 0;
    return k;
  }

  // how crowded the street is at world (x, z), for the street life: the shopping lanes (meta.lanes: Udagawa-cho,
  // Center Gai) are Tokyo at its busiest on foot, more people and closer together than any street round them
  crowdAt(x, z) {
    for (const Z of this.zones) {
      const B = Z.meta?.lanes;
      if (!B || Z.state !== 'ready' || !Z.group) continue;
      const lx = x - Z.group.position.x, lz = z - Z.group.position.z;
      if (lx > B.x0 && lx < B.x1 && lz > B.z0 && lz < B.z1) return 1.7;
    }
    return 1;
  }

  // the lanes' shop fronts (scripts/plateau/shopfronts.mjs): the map's own street pieces (signs, banner flags, menu
  // cases, awnings, vending machines, bikes), built once the street kit is in, at the spots the converter found
  // against the real walls. Drawn like the map's: only the cells near you, the detailed models closest
  shopfronts(z, px, pz) {
    const items = z.meta?.shops;
    if (!items?.length) return;
    if (!z.shopG) {
      if (!streetKit() || !this.layer.props) return;
      // (each item's y is the paving under it, in the zone's frame: the builder adds it to a flat 0)
      // (all its steps at once: it is small, and built behind the loading screen)
      const run = this.layer.props.buildKit({ items }, null, null, () => 0.02, { asia: true, lat: z.Z.lat, lon: z.Z.lon });
      let step; do step = run.next(); while (!step.done);
      z.shopG = step.value;
      z.shopG.name = 'plateau-shopfronts';
      z.group.add(z.shopG);
      tierKit(z.shopG);
    }
    const q = this.view.app?.quality;
    const far = q === 'mobile' || q === 'low' ? 160 : 260, hq = q === 'ultra' ? 140 : q === 'high' ? 110 : q === 'mobile' ? 40 : 70;
    for (const cg of z.shopG.children) {
      const c = cg.userData.cell;
      if (!c) continue;
      // (cells are 400 m: by the nearest point of the cell, so a cell you stand in is always near)
      const d = Math.hypot(Math.max(0, Math.abs(px - c.x) - 200), Math.max(0, Math.abs(pz - c.z) - 200));
      cg.visible = d < far;
      if (cg.visible) for (const m of cg.children) if (m.userData.lod) m.visible = (m.userData.lod === 'near') === (d < hq);
    }
  }

  // the open corner where the survey runs out, planted and laid out (bareGround.js): once you are within 500 m of it, when the
  // map's own streets and buildings beside it are in, since it keeps clear of them
  bareGround(z, px, pz) {
    if (z.bare) { z.bare.update?.(px, pz, this.view.app?.quality); return; }
    const E = z.ground?.wasAt?.[0];
    if (!E || !vegKit() || !this.layer.props || Math.hypot(px - E[0], pz - E[1]) > 500) return;
    const cl = Math.cos(z.Z.lat * D2R), at = (x, s) => { const la = z.Z.lat - s / 111195, lo = z.Z.lon + x / (111195 * cl); for (const t of this.layer.tiles.values()) if (la < latOfRow(t.y) && la > latOfRow(t.y + 1) && lo > lonOfCol(t.x) && lo < lonOfCol(t.x + 1)) return !!t.mesh && !!t.roads; return false; };
    if (![-60, 60].every((a) => [-60, 60].every((b) => at(E[0] + a, E[1] + b)))) return;
    z.bare = new BareGround(z, this.layer, (x, s) => this.field(z, x, s), this.mats, this.view.app?.quality);
    z.group.add(z.bare.group);
  }

  // ---------------------------------------------------------------- what the survey leaves out (scripts/plateau/scramble.mjs)
  // the statues (blender/build_scramble.py) on their spots, and the big screens on the buildings' walls
  async extras(z, meta) {
    z.screens = [];
    if (z.Z.id === 'shibuya' && meta.screens) meta.screens = cornerScreens(meta.screens);
    if (z.Z.id === 'shibuya' && this.layer.props) { z.green = new ShibuyaGreen(this.mats, this.layer.props.foliage(), this.view.app?.quality, { ...STREET_GREEN, TREES: STREET_GREEN.TREES.filter((t) => !inFront(t[0], t[2], 0, 7)) }); z.group.add(z.green.group); }
    z.solids = [...(z.express?.solids || []), ...(z.west?.solids || []), ...(z.station?.solids || []), ...(z.ginza?.solids || []), ...(z.Z.id === 'shibuya' ? [...arcadeSolids((x, s) => this.field(z, x, s)), ...cornerSolids()] : [])];
    if (z.Z.id === 'shibuya' && meta.shops) meta.shops = clearFronts(meta.shops);
    z.cols = null;
    await breath();
    if (z.green) z.hero = new HeroStretch(z, (x, s) => this.field(z, x, s), this.layer.props, this.view.app?.quality); // (before the lights: it brings its own lamps)
    await breath();
    if (meta.signs) { z.signs = new Signs(meta.signs, this.mats.prop); z.group.add(z.signs.group); }
    // (the survey's lamps up on the expressway left out: it lights its own deck, and a flat pool on a climbing road was cut across)
    if (meta.lights) { z.pools = new LightPools([...meta.lights.filter(([x, y, s]) => !z.express || !(Math.abs((z.express.deckAt(x, s, 1) ?? 1e9) - y) < 2.5)), ...(z.express?.lights || []), ...(z.passages?.lights || []), ...(z.west?.lights || []), ...(z.station?.lights || []), ...(z.ginza?.lights || [])], meta.crossing); z.group.add(z.pools.group); }
    await breath();
    if (meta.shops?.length) { z.pasteUps = new PasteUps(meta.shops, this.view.app?.quality); z.group.add(z.pasteUps.group); } // (the lanes' posters and stickers)
    await breath();
    if (meta.screens?.length) {
      meta.screens.forEach((S, i) => {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(S.pos, 3));
        // (each screen its own feed, drawn at its own shape: the picture fills it, nothing cut off)
        geo.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(S.uv), 2));
        geo.setIndex(S.idx);
        const feed = new WideFeed(i, S.w / S.h);
        this.feeds.push(feed);
        const m = new THREE.Mesh(geo, feed.mat);
        m.frustumCulled = false;
        m.name = `screen-${S.id}`;
        feed.mesh = m;
        z.group.add(m);
        z.screens.push(m);
      });
    }
    if (meta.statues?.length) {
      loadKitFile('scramble.glb').then((kit) => {
        for (const S of meta.statues) {
          const A = kit[S.id];
          if (!A) continue;
          const g = new THREE.Group();
          g.name = `statue-${S.id}`;
          for (const k of ['base', 'tint', 'glow']) {
            if (!A[k]) continue;
            const m = new THREE.Mesh(A[k], this.mats.prop);
            m.castShadow = m.receiveShadow = true;
            m.frustumCulled = false;
            g.add(m);
          }
          g.position.set(S.x, S.y, S.z);
          g.rotation.y = -S.heading * D2R;
          z.group.add(g);
          // its pedestal or base, to bump into and climb onto
          const bb = new THREE.Box3().setFromObject(g), hx = (S.id === 'hachiko' ? 0.68 : 0.65), hz = (S.id === 'hachiko' ? 0.5 : 0.55);
          const top = S.id === 'hachiko' ? 1.15 : bb.max.y - S.y, c = Math.cos(S.heading * D2R), s = Math.sin(S.heading * D2R);
          const ring = [];
          for (const [a, b] of [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]]) ring.push(S.x + a * c - b * s, S.z + a * s + b * c);
          z.solids.push({ ring, y0: S.y, y1: S.y + top });
        }
        z.cols = null;
      }).catch((e) => console.warn('scramble statues failed to load', e));
    }
  }

  // ---------------------------------------------------------------- meshes
  // EVERY BUILDING MEETS THE GROUND. The survey gives each one a flat foot at one height, measured off the photographs: on
  // a slope, or where it was taken a little high, there was air under it. As the map's buildings do (osmLayer.js
  // buildSteps), each stands on the lowest ground under its outline: the foot of its walls goes down to just under
  // that, and its ground floor follows the street. Returns aGnd: per vertex the ground above the foot, and its rise along
  // the outline. (Where a street or the railway runs through, z.open, it stays open; a span keeps its piers)
  footing(z, M, head, pieces) {
    const { pos, nrm, uv, fac, bid, feet } = M, n = pos.length / 3, nb = head.base.length, gnd = new Float32Array(n * 2);
    const lo = new Float32Array(nb).fill(Infinity), hi = new Float32Array(nb).fill(-Infinity), G = new Float32Array(n);
    const opened = (x, s) => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) if (z.open.has(Math.floor(x + i) * 65536 + Math.floor(s + j))) return true; return false; };
    for (let i = 0; i < n; i++) {
      const b = bid[i];
      if (!feet[i]) continue;
      const x = pos[i * 3], s = pos[i * 3 + 2], g = G[i] = this.field(z, x, s), y = pos[i * 3 + 1];
      // (a wall that ends more than a storey or two up, on a building that stands on others: an upper floor held out over the street)
      if (head.span[b] || (y > head.base[b] + 0.06 && y - g > 6) || (y - g > 2.5 && opened(x, s)) || (z.Z.id === 'shibuya' && inWay(x, s, g, 1))) { feet[i] = 0; continue; }
      if (g < lo[b]) lo[b] = g;
      if (g > hi[b]) hi[b] = g;
    }
    // (and along its walls: the ground can dip between two corners)
    for (let t = 0; t < M.idx.length; t += 3) for (let e = 0; e < 3; e++) {
      const a = M.idx[t + e], c = M.idx[t + (e + 1) % 3], b = bid[a];
      if (!feet[a] || !feet[c]) continue;
      const x = pos[a * 3], s = pos[a * 3 + 2], dx = pos[c * 3] - x, ds = pos[c * 3 + 2] - s, k = Math.ceil(Math.hypot(dx, ds) / 4);
      for (let q = 1; q < k; q++) { const g = this.field(z, x + (dx * q) / k, s + (ds * q) / k); if (g < lo[b]) lo[b] = g; }
    }
    for (let i = 0; i < n; i++) {
      const b = bid[i];
      if (lo[b] === Infinity || Math.abs(nrm[i * 3 + 1]) >= 0.5) continue;
      const g0 = Math.min(head.base[b], lo[b]), d = head.base[b] - g0, rise = Math.min(Math.max(hi[b] - g0, 0), 12);
      uv[i * 2 + 1] += d; fac[i * 4 + 2] += d;
      gnd[i * 2 + 1] = rise;
      gnd[i * 2] = Math.min(Math.max((feet[i] ? G[i] : this.field(z, pos[i * 3], pos[i * 3 + 2])) - g0, 0), rise);
      if (feet[i] && pos[i * 3 + 1] > g0 - 0.5) { const y = g0 - 0.5; uv[i * 2 + 1] += y - pos[i * 3 + 1]; pos[i * 3 + 1] = y; }
    }
    for (const p of pieces || []) if (lo[p.bi] < p.base) p.base = lo[p.bi];
    return gnd;
  }
  // a chunk's furniture as it is drawn from some way off, where nobody could tell (plateauWorker.js): over the same points
  plainer(z, C, geo, idx, mat) {
    const g = new THREE.BufferGeometry();
    for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.boundingSphere = geo.boundingSphere.clone();
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = m.castShadow = true; C.casters.push(m);
    gpuOnly(g); z.group.add(m);
    return m;
  }
  // (a step at a time, a pause between them: a chunk in one go held the page up for four tenths of a second)
  async buildChunk(z, data) {
    const { head, meshes, pieces } = data;
    if (data.car) { // (one bit per half metre of the zone: roadAt)
      const n = Math.ceil(z.Z.half * 4), o = 8192 - n / 2, B = (z.car ||= { n, bits: new Uint8Array((n * n >> 3) + 1) }).bits;
      for (const c of data.car) { const i = (c & 65535) - o, j = (c >>> 16) - o; if (i >= 0 && j >= 0 && i < n && j < n) { const k = j * n + i; B[k >> 3] |= 1 << (k & 7); } }
    }
    const C = { x0: head.x0, z0: head.z0, size: head.size, buildings: head.buildings, pieces, rails: data.rails, cols: null, colOrigin: null, casters: [], cast: true };
    if (z.express) { // (a house by the cutting stood out over its wall by a metre or two: back to its rim, outline and walls)
      const E = z.express, set = (A, k) => { const r = E.rim(A[k], A[k + 2]); if (r) { A[k] = r[0]; A[k + 2] = r[1]; } };
      for (const M of meshes) if (M.kind === 'bldg') for (let k = 0; k < M.pos.length; k += 3) set(M.pos, k);
      for (const p of pieces || []) for (let k = 0; k < (p.ring || []).length; k += 2) { const r = E.rim(p.ring[k], p.ring[k + 1]); if (r) { p.ring[k] = r[0]; p.ring[k + 1] = r[1]; } }
    }
    if (z.station) { // (the stations' halls, cut out of the buildings they lie in)
      const all = [...z.station.plan.clear(), ...z.ginza.plan.clear()], rooms = all.filter((r) => r.ring.some(([x, s]) => x > head.x0 - 60 && x < head.x0 + head.size + 60 && s > head.z0 - 60 && s < head.z0 + head.size + 60));
      if (rooms.length) for (const M of meshes) { if (M.kind === 'bldg' || M.kind === 'struct') clearMesh(M, rooms); else if (M.kind === 'prop' || M.kind === 'mark') dropIn(M, rooms); await breath(); }
    }
    for (const M of meshes) {
      await breath();
      const gnd = M.kind === 'bldg' ? this.footing(z, M, head, pieces) : null;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(M.pos, 3));
      geo.setAttribute('normal', packedNormals(M.nrm));
      geo.setAttribute('color', new THREE.BufferAttribute(M.col, 3));
      if (M.road) {
        geo.setAttribute('uv', new THREE.BufferAttribute(M.road.uv, 2));
        geo.setAttribute('aRd', new THREE.BufferAttribute(M.road.rd, 4));
        geo.setAttribute('aJn', new THREE.BufferAttribute(M.road.jn, 2));
        geo.setAttribute('aKind', new THREE.BufferAttribute(M.road.kind, 1));
        geo.setAttribute('aMg', new THREE.BufferAttribute(M.road.mg, 2));
      }
      if (M.fac) {
        geo.setAttribute('uv', new THREE.BufferAttribute(M.uv, 2));
        geo.setAttribute('aFac', new THREE.BufferAttribute(M.fac, 4));
        geo.setAttribute('aGnd', new THREE.BufferAttribute(gnd || new Float32Array((M.pos.length / 3) * 2), 2));
        geo.setAttribute('aShop', new THREE.BufferAttribute(shopWalls(M), 4));
      }
      if (M.kind === 'road' && z.ground.wasDeck) { // (a ramp of nothing, from the expressway's deck down to the street under it)
        const G = z.ground, P = M.pos, I = M.idx, keep = [];
        const up = (v) => {
          const x = P[v * 3], s = P[v * 3 + 2], i = Math.floor((x + G.half) / G.cell), j = Math.floor((s + G.half) / G.cell);
          return i >= 0 && j >= 0 && i < G.n && j < G.n && G.wasDeck[j * G.n + i] === 1 && P[v * 3 + 1] > this.field(z, x, s) + 1.2;
        };
        for (let t = 0; t < I.length; t += 3) if (!up(I[t]) && !up(I[t + 1]) && !up(I[t + 2])) keep.push(I[t], I[t + 1], I[t + 2]);
        if (keep.length < I.length) M.idx = Uint32Array.from(keep);
      }
      if (z.express && (M.kind === 'road' || M.kind === 'mark')) { // (the expressway draws its own road, edge to edge, and its own lines on it: the survey's stopped short of its barriers)
        const P = M.pos, I = M.idx, keep = [];
        for (let t = 0; t < I.length; t += 3) if (!z.express.lays([0, 1, 2].map((k) => I[t + k] * 3).map((v) => [P[v], P[v + 1], P[v + 2]]), (x, s) => this.field(z, x, s))) keep.push(I[t], I[t + 1], I[t + 2]);
        if (keep.length < I.length) M.idx = Uint32Array.from(keep);
      }
      geo.setIndex(new THREE.BufferAttribute(M.idx, 1));
      bounds(geo);
      if (M.kind === 'struct') this.structure(z, M, geo);
      if (z.express && M.kind === 'prop') { // (the survey's bare sign boards and posts up on the expressway: it has its own)
        const P = M.pos, I = M.idx, keep = [];
        // (and a blank board as tall as the viaduct, stood across the street where the survey runs out of it)
        const blank = (a, b, c) => {
          if (!z.ground.wasAt) return false;
          const q = [a, b, c].map((k) => P[k * 3 + 1]);
          return Math.max(...q) - Math.min(...q) > 5 && Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 2] - P[b * 3 + 2]) + Math.hypot(P[a * 3] - P[c * 3], P[a * 3 + 2] - P[c * 3 + 2]) > 4
            && z.ground.wasAt.some(([x, s]) => (P[a * 3] - x) ** 2 + (P[a * 3 + 2] - s) ** 2 < 120 * 120) && !!(z.boards ||= []).push([a, b, c].flatMap((k) => [0, 1, 2].map((e) => Math.round(P[k * 3 + e]))));
        };
        const clear = (I, keep) => { for (let t = 0; t < I.length; t += 3) { const v = I[t] * 3, y = z.express.deckAt(P[v], P[v + 2], 3.5); if ((y == null || P[v + 1] < y - 0.9) && !blank(I[t], I[t + 1], I[t + 2])) keep.push(I[t], I[t + 1], I[t + 2]); } return Uint32Array.from(keep); };
        geo.setIndex(new THREE.BufferAttribute(clear(I, keep), 1));
        M.idx = geo.index.array;
        if (M.far) { const had = z.boards?.length; M.far = clear(M.far, []); if (had != null) z.boards.length = had; else z.boards = undefined; }
      }
      if (M.kind === 'road') this.addLevels(z, M, () => true); // (tyres and feet rest on the surfaces drawn)
      if (M.kind === 'bldg') boreOut(geo, z.tubes); // (a railway tunnel through its cellars)
      const mat = M.kind === 'bldg' ? this.layer.wallMat : this.mats[M.kind];
      const m = new THREE.Mesh(geo, mat);
      geo.computeBoundingSphere(); geo.boundingSphere.radius += 5; // (bent with the Earth's curve in the shader: a little slack for the culling)
      m.renderOrder = M.kind === 'mark' ? 3 : M.kind === 'road' ? 2 : 0;
      m.receiveShadow = true;
      m.castShadow = M.kind === 'bldg' || M.kind === 'prop' || M.kind === 'struct';
      // (the buildings and the furniture of the chunks round you in nine squares, so that one behind you, or one out of reach
      // of the sun's near shadows, is not drawn with the rest; further off the whole chunk is one draw)
      if (M.kind === 'bldg' || M.kind === 'prop') {
        const cells = cellMeshes(geo, mat, 3, 5), whole = [];
        const one = joinCells(cells); if (!M.far?.length) whole.push(one); // (its index is shared: first, while the arrays are still here)
        for (const q of [...cells, ...whole]) { q.receiveShadow = q.castShadow = true; gpuOnly(q.geometry); z.group.add(q); C.casters.push(q); }
        if (M.far?.length) whole.push(this.plainer(z, C, geo, M.far, mat));
        for (const q of whole) q.visible = false;
        (C.split ||= []).push([cells, whole]);
        continue;
      }
      if (m.castShadow) C.casters.push(m);
      gpuOnly(geo); // (280 MB of Shibuya, on the GPU already)
      z.group.add(m);
    }
    const ivy = await this.ivy(pieces, head.x0 * 7 + head.z0 * 13, z.open, z.Z.id === 'shibuya');
    // (in nine squares: those behind you are not drawn. It was one piece for the whole chunk, drawn wherever you looked)
    if (ivy?.geometry.index) boreOut(ivy.geometry, z.tubes);
    if (ivy) C.ivy = cellMeshes(ivy.geometry, ivy.material, 3, 6).map((m) => { m.name = ivy.name; m.receiveShadow = true; gpuOnly(m.geometry); z.group.add(m); return m; });
    await breath();
    const q = this.view.app?.quality;
    C.roof = roofKit(pieces, (T, x, s) => roofHeight(T, x, s, 0), this.mats.struct, Math.abs(head.x0 * 7 + head.z0 * 13) + 5, q === 'mobile' || q === 'low' ? 0.4 : q === 'medium' ? 0.7 : 1, z.station ? roomsAt([...z.station.plan.clear(), ...z.ginza.plan.clear()]) : null);
    if (C.roof) { z.roofs ||= new KitTiers(z.group, { far: ROOF_NEAR + 80 }); for (const m of C.roof.children.slice()) z.roofs.take(m); C.roof = null; } // (all the zone's together, those in the picture: kitTiers.js)
    if (data.trees?.length) this.trees(z, data.trees);
    return C;
  }
  // the survey's bridges and decks for structMaterial: what each face is and where on it each corner is (along it,
  // up from the ground), the expressway's plain solid left out where its own kit stands (expressway.js), and their
  // tops kept as levels to stand on
  structure(z, M, geo) {
    const { pos: P, nrm: N, code: K } = M, n = P.length / 3;
    if (z.express) {
      const keep = [], T = new Array(9);
      for (let t = 0; t < M.idx.length; t += 3) {
        for (let e = 0; e < 3; e++) for (let k = 0; k < 3; k++) T[e * 3 + k] = P[M.idx[t + e] * 3 + k];
        if (z.express.covers(T)) continue;
        keep.push(M.idx[t], M.idx[t + 1], M.idx[t + 2]);
      }
      M.idx = Uint32Array.from(keep);
      geo.setIndex(new THREE.BufferAttribute(M.idx, 1));
    }
    const st = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const x = P[i * 3], y = P[i * 3 + 1], s = P[i * 3 + 2], nx = N[i * 3], nz = N[i * 3 + 2], l = Math.hypot(nx, nz);
      const c = K[i] === 80 ? 93 : K[i] === 77 || K[i] === 78 ? 79 : K[i]; // (their columns as the expressway's piers; steps and rails plain paint)
      st[i * 4] = c;
      if (Math.abs(N[i * 3 + 1]) > 0.5 || l < 1e-3) { st[i * 4 + 1] = x; st[i * 4 + 2] = s; }
      else { st[i * 4 + 1] = (s * nx - x * nz) / l; st[i * 4 + 2] = y - (this.field(z, x, s) ?? y - 5); }
    }
    geo.setAttribute('aSt', new THREE.BufferAttribute(st, 4));
    this.addLevels(z, M, (y, f, c) => c === 71 || c === 72 || c === 77);
    this.addWalls(z, M);
  }
  // columns under the buildings a street or the railway was opened through (posts-shibuya.mjs: [x, z, soffit] each, clear of
  // the lanes): what is over the opening stood on nothing
  posts(z, list) {
    const pos = [], nrm = [], idx = [], n = 12, R = 0.45;
    for (const [x, s, top] of list) {
      const foot = this.field(z, x, s) - 0.4, ring = (r, y0, y1) => {
        const b = pos.length / 3;
        for (let k = 0; k <= n; k++) { const a = (k / n) * Math.PI * 2, c = Math.cos(a), d = Math.sin(a); pos.push(x + c * r, y0, s + d * r, x + c * r, y1, s + d * r); nrm.push(c, 0, d, c, 0, d); }
        for (let k = 0; k < n; k++) { const a = b + k * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
      };
      ring(R, foot, top + 0.1); ring(R + 0.12, foot, foot + 0.75); ring(R + 0.12, top - 0.35, top + 0.1); // (a collar at the foot and at the head)
    }
    const M = { pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), code: new Uint16Array(pos.length / 3).fill(80), idx: Uint32Array.from(idx) }, geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(M.pos, 3));
    geo.setAttribute('normal', packedNormals(M.nrm));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(pos.length).fill(0.36), 3));
    geo.setIndex(new THREE.BufferAttribute(M.idx, 1));
    this.structure(z, M, geo);
    const m = new THREE.Mesh(geo, this.mats.struct);
    geo.computeBoundingSphere(); geo.boundingSphere.radius += 5;
    m.receiveShadow = m.castShadow = true;
    z.group.add(m);
  }
  // surfaces above (or below) the zone's ground to stand on: triangles facing up, in 4 m bins
  addLevels(z, M, want) {
    const { pos: P, nrm: N, idx: I, code: K } = M;
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      if (N[a + 1] < 0.6) continue;
      if (Math.abs((P[b] - P[a]) * (P[c + 2] - P[a + 2]) - (P[c] - P[a]) * (P[b + 2] - P[a + 2])) < 1e-3) continue; // (on edge: the skirts under the roads)
      const mx = (P[a] + P[b] + P[c]) / 3, mz = (P[a + 2] + P[b + 2] + P[c + 2]) / 3;
      if (!want((P[a + 1] + P[b + 1] + P[c + 1]) / 3, this.field(z, mx, mz), K?.[I[t]])) continue;
      const q = [P[a], P[a + 1], P[a + 2], P[b], P[b + 1], P[b + 2], P[c], P[c + 1], P[c + 2]];
      this.putLevel(z, q);
    }
  }
  // the bridges' upright faces, solid: a viaduct's side walls, piers, parapets (they were only drawn: you walked into the
  // railway's viaduct at the Scramble and out of its other side). In plan each is a line, [x0, z0, x1, z1, foot, top], no
  // longer than 3 m so that a sloping one is no taller than it is there; in 8 m bins
  putWall(z, [x0, z0, x1, z1, lo, hi]) {
    z.walls ||= new Map();
    for (let k = 0, n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 3) || 1; k < n; k++) {
      const p = (f) => [x0 + (x1 - x0) * f, z0 + (z1 - z0) * f], w = [...p(k / n), ...p((k + 1) / n), lo, hi], c = Math.floor((w[0] + w[2]) / 16) * 4096 + Math.floor((w[1] + w[3]) / 16), L = z.walls.get(c);
      if (L) L.push(w); else z.walls.set(c, [w]);
      z.wallCols?.delete(c);
    }
  }
  addWalls(z, M) {
    const { pos: P, idx: I } = M, seen = new Map(); z.walls ||= new Map();
    for (let t = 0; t < I.length; t += 3) {
      const v = [I[t], I[t + 1], I[t + 2]].map((i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]), [a, b, c] = v;
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2], ny = uz * wx - ux * wz, l = Math.hypot(uy * wz - uz * wy, ny, ux * wy - uy * wx);
      if (l < 1e-4 || Math.abs(ny) / l > 0.3 || Math.max(a[1], b[1], c[1]) - Math.min(a[1], b[1], c[1]) < 0.7) continue;
      let far = -1, p = a, q = b;
      for (const [e, f] of [[a, b], [b, c], [c, a]]) { const d = Math.hypot(e[0] - f[0], e[2] - f[2]); if (d > far) { far = d; p = e; q = f; } }
      if (far < 0.12) continue;
      if (p[0] > q[0] || (p[0] === q[0] && p[2] > q[2])) [p, q] = [q, p];
      const dx = (q[0] - p[0]) / far, dz = (q[2] - p[2]) / far, n = Math.ceil(far / 3), at = v.map((e) => [(e[0] - p[0]) * dx + (e[2] - p[2]) * dz, e[1]]);
      const span = (s) => { let lo = Infinity, hi = -Infinity; for (let k = 0; k < 3; k++) { const [s0, y0] = at[k], [s1, y1] = at[(k + 1) % 3]; if (Math.abs(s1 - s0) < 1e-3) { if (Math.abs(s - s0) < 0.02) { lo = Math.min(lo, y0, y1); hi = Math.max(hi, y0, y1); } continue; } const f = (s - s0) / (s1 - s0); if (f < -0.001 || f > 1.001) continue; const y = y0 + (y1 - y0) * f; lo = Math.min(lo, y); hi = Math.max(hi, y); } return [lo, hi]; };
      for (let k = 0; k < n; k++) {
        const s0 = (far * k) / n, s1 = (far * (k + 1)) / n, A = span(s0), B = span(s1), lo = Math.min(A[0], B[0]), hi = Math.max(A[1], B[1]);
        if (!(hi - lo > 0.3)) continue;
        const w = [p[0] + dx * s0, p[2] + dz * s0, p[0] + dx * s1, p[2] + dz * s1, lo, hi], key = w.slice(0, 4).map((e) => Math.round(e * 5)).join(), o = seen.get(key);
        if (o && lo < o[5] + 0.3 && hi > o[4] - 0.3) { o[4] = Math.min(o[4], lo); o[5] = Math.max(o[5], hi); continue; } // (the other half of the same face)
        seen.set(key, w);
        const c2 = Math.floor((w[0] + w[2]) / 16) * 4096 + Math.floor((w[1] + w[3]) / 16), L = z.walls.get(c2); if (L) L.push(w); else z.walls.set(c2, [w]);
        z.wallCols?.delete(c2); // (someone may have looked for walls here before this part of the zone was in)
      }
    }
  }
  wallsNear(Z, lx, lz, r, out) {
    if (!Z.walls) return;
    if (Z.wallOrigin !== this.view.origin) { Z.wallOrigin = this.view.origin; Z.wallCols = new Map(); }
    const ox = Z.group.position.x, oz = Z.group.position.z, oy = Z.off, R = Math.min(r, 24);
    for (let i = Math.floor((lx - R) / 8); i <= Math.floor((lx + R) / 8); i++) for (let j = Math.floor((lz - R) / 8); j <= Math.floor((lz + R) / 8); j++) {
      const k = i * 4096 + j, W = Z.walls.get(k);
      if (!W) continue;
      let C = Z.wallCols.get(k);
      if (!C) Z.wallCols.set(k, (C = W.filter((w) => w[5] - w[4] > 0.7).map(([x0, z0, x1, z1, y0, y1]) => {
        const l = Math.hypot(x1 - x0, z1 - z0) || 1, nx = (-(z1 - z0) / l) * 0.12, nz = ((x1 - x0) / l) * 0.12, poly = new Float32Array([x0 + nx + ox, z0 + nz + oz, x1 + nx + ox, z1 + nz + oz, x1 - nx + ox, z1 - nz + oz, x0 - nx + ox, z0 - nz + oz]);
        return { kind: 'solid', poly, plateau: true, rail: true, roof: () => y1 + oy, min: new THREE.Vector3(Math.min(poly[0], poly[2], poly[4], poly[6]), y0 + oy, Math.min(poly[1], poly[3], poly[5], poly[7])), max: new THREE.Vector3(Math.max(poly[0], poly[2], poly[4], poly[6]), y1 + oy, Math.max(poly[1], poly[3], poly[5], poly[7])) };
      })));
      for (const c of C) out.push(c);
    }
  }
  putLevel(z, q) {
    for (let i = Math.floor(Math.min(q[0], q[3], q[6]) / 4); i <= Math.floor(Math.max(q[0], q[3], q[6]) / 4); i++)
      for (let j = Math.floor(Math.min(q[2], q[5], q[8]) / 4); j <= Math.floor(Math.max(q[2], q[5], q[8]) / 4); j++) { const k = i * 4096 + j; const l = z.levels.get(k); if (l) l.push(q); else z.levels.set(k, [q]); }
  }
  // does a zone draw its own streets at (lat, lon)? (until it is in, the whole of its square counts)
  surveyed(lat, lon) {
    if (!plateauAt(lat, lon)) return false;
    for (const Z of this.zones) {
      if (!Z.ground?.cover) continue;
      const [x, s] = this.local(Z, lat, lon);
      if (Math.abs(x) <= Z.Z.half && Math.abs(s) <= Z.Z.half) return this.coverAt(Z, x, s);
    }
    return true;
  }
  coverAt(Z, x, s) { const G = Z.ground, i = Math.min(G.n - 1, Math.max(0, Math.floor((x + G.half) / G.cell))), j = Math.min(G.n - 1, Math.max(0, Math.floor((s + G.half) / G.cell))); return G.cover[j * G.n + i] === 1; }
  // the same at scene (x, z)
  insideSurvey(x, z) { return this.zones.some((Z) => { if (Z.state !== 'ready' || Z.off == null) return false; const lx = x - Z.group.position.x, lz = z - Z.group.position.z; return Math.abs(lx) < Z.Z.half && Math.abs(lz) < Z.Z.half && this.coverAt(Z, lx, lz); }); }
  // is scene (x, z) before a shop you can go into, where no subway entrance may stand? (data/shops.js)
  beforeShop(x, z) { const Z = this.zones.find((q) => q.Z.id === 'shibuya' && q.state === 'ready'); return !!Z && inFront(x - Z.group.position.x, z - Z.group.position.z, 0.5, CLEAR); }
  // is scene (x, z) in a zone that is in?
  inside(x, z) { return this.zones.some((Z) => Z.state === 'ready' && Z.off != null && Math.abs(x - Z.group.position.x) < Z.Z.half && Math.abs(z - Z.group.position.z) < Z.Z.half); }
  // is scene (x, z) on a surveyed carriageway?
  roadAt(x, z) {
    for (const Z of this.zones) {
      const C = Z.car;
      if (Z.state !== 'ready' || Z.off == null || !C) continue;
      const i = Math.floor((x - Z.group.position.x) * 2 + C.n / 2), j = Math.floor((z - Z.group.position.z) * 2 + C.n / 2);
      if (i >= 0 && j >= 0 && i < C.n && j < C.n) { const k = j * C.n + i; return (C.bits[k >> 3] >> (k & 7) & 1) === 1; }
    }
    return false;
  }
  // the highest deck, step or bridge at scene (x, z) no more than a step above hint (the feet's height), or null
  levelAt(x, z, hint) {
    let best = null;
    for (const Z of this.zones) {
      if (Z.state !== 'ready' || Z.off == null || !Z.levels) continue;
      const lx = x - Z.group.position.x, lz = z - Z.group.position.z, H = hint - Z.off + 0.6;
      if (Math.abs(lx) > Z.Z.half || Math.abs(lz) > Z.Z.half) continue;
      const e = Z.express?.deckAt(lx, lz);
      if (e != null && e <= H) best = e;
      for (const q of Z.levels.get(Math.floor(lx / 4) * 4096 + Math.floor(lz / 4)) || []) {
        const det = (q[5] - q[8]) * (q[0] - q[6]) + (q[6] - q[3]) * (q[2] - q[8]);
        if (Math.abs(det) < 1e-9) continue;
        const a = ((q[5] - q[8]) * (lx - q[6]) + (q[6] - q[3]) * (lz - q[8])) / det, b = ((q[8] - q[2]) * (lx - q[6]) + (q[0] - q[6]) * (lz - q[8])) / det;
        if (a < -1e-3 || b < -1e-3 || a + b > 1.001) continue;
        const y = a * q[1] + b * q[4] + (1 - a - b) * q[7];
        if (y <= H && (best == null || y > best)) best = y;
      }
      return best == null ? null : best + Z.off;
    }
    return null;
  }
  // the expressway's road surface at scene (x, z), for the traffic on it; null off it
  expressAt(x, z, over = 3) {
    for (const Z of this.zones) { if (Z.off == null || !Z.express) continue; const y = Z.express.deckAt(x - Z.group.position.x, z - Z.group.position.z, over); if (y != null) return y + Z.off; }
    return null;
  }
  // the expressway's lane at scene (x, y, z) for a car facing yaw (expressway.js laneAt), in the scene; null off it
  expressLane(x, y, z, yaw) {
    for (const Z of this.zones) {
      if (Z.off == null || !Z.express) continue;
      const g = Z.group.position, l = Z.express.laneAt(x - g.x, z - g.z, y - Z.off, yaw);
      if (l) return { x: l.x + g.x, y: l.y + Z.off, z: l.z + g.z, yaw: l.yaw };
    }
    return null;
  }
  // the surveyed street trees, drawn as the game's own species (vegetation.js): Tokyo's avenue trees (zelkova,
  // ginkgo), cherries and maples, the small ones as clipped shrubs; per species an instanced mesh for near and far
  trees(z, T) {
    loadVeg();
    const K = vegKit();
    if (!K) return null;
    const mat = this.layer.props.foliage(), by = new Map();
    const pick = (i, h) => {
      if (h < 2.6) return 'shrub';
      const r = Math.abs(Math.sin(i * 12.9898 + T[i * 5] * 0.31 + T[i * 5 + 2] * 0.17)) % 1;
      const bloom = (this.layer.U?.uSeason?.value.y || 0) > 0.05;
      return r < 0.42 ? 'zelkova' : r < 0.72 ? 'ginkgo' : r < 0.9 ? (bloom ? 'cherry_bloom' : 'cherry_leaf') : 'maple_jp';
    };
    for (let i = 0; i < T.length / 5; i++) { if (z.Z.id === 'shibuya' && inGinzaCut(T[i * 5], T[i * 5 + 2], 1)) continue; const sp = pick(i, T[i * 5 + 3]); if (K[sp]) (by.get(sp) || by.set(sp, []).get(sp)).push(i); }
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), Sv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), Cc = new THREE.Color();
    for (const [sp, list] of by) {
      const pair = ['geo', 'far'].map((lod) => {
        const m = new THREE.InstancedMesh(K[sp][lod], mat, list.length);
        m.name = `plateau-veg:${sp}:${lod}`; m.frustumCulled = false; m.receiveShadow = true;
        m.castShadow = lod === 'geo' && K[sp].kind === 'tree';
        m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3);
        m.visible = lod === 'geo';
        return m;
      });
      list.forEach((i, k) => {
        const x = T[i * 5], y = T[i * 5 + 1], zz = T[i * 5 + 2], h = Math.max(1, T[i * 5 + 3]), w = T[i * 5 + 4];
        const sh = K[sp].kind === 'tree' ? h * 1.05 : Math.max(0.9, h), sx = K[sp].kind === 'tree' ? sh * Math.min(1.3, Math.max(0.75, w / (sh * 0.7))) : Math.max(w, 0.9);
        Q.setFromAxisAngle(up, (i * 2.399) % 6.28);
        M.compose(P.set(x, y - 0.05, zz), Q, Sv.set(sx, sh, sx));
        const v = 0.86 + 0.24 * Math.abs(Math.sin(i * 7.1));
        Cc.setRGB(v * 0.98, v, v * 0.96);
        for (const m of pair) { m.setMatrixAt(k, M); m.setColorAt(k, Cc); }
      });
      z.trees ||= new KitTiers(z.group, { far: 900 });
      z.trees.takePair(...pair, VEG_FULL[this.view.app?.quality] ?? 80);
    }
  }

  // green walls on the surveyed buildings (src/render/veg/wallGrowth.js): ivy up from the pavement on some of their
  // walls, vines down from the roof edge on others, one mesh per chunk
  async ivy(pieces, seed, open = null, arcades = false) {
    if (!pieces?.length) return null;
    // (none where a wall was opened over a road or the railway: it hung there on nothing)
    const gone = (x, z, base) => { for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) { const y = open?.get(Math.floor(x + a) * 65536 + Math.floor(z + b)); if (y != null && y > base - 2) return true; } return false; };
    const q = this.view.app?.quality || 'ultra', share = q === 'ultra' ? 1 : q === 'high' ? 0.75 : 0.45;
    const B = new Builder(), R = growthRng(seed | 0);
    const o = new THREE.Vector3(), along = new THREE.Vector3(), out = new THREE.Vector3();
    let budget = Math.round(300 * share); // (patches per chunk: a few hundred triangles each)
    // each building's outermost outline only (its upper bands are set back inside the floors below: ivy on them
    // would grow inside the building): the widest pieces first, any piece standing inside one already taken skipped
    const order = pieces.filter((p) => !p.span).sort((a, b) => (b.x1 - b.x0) * (b.z1 - b.z0) - (a.x1 - a.x0) * (a.z1 - a.z0));
    const taken = [];
    let t0 = performance.now();
    for (const p of order) {
      if (performance.now() - t0 > 8) { await breath(); t0 = performance.now(); }
      const H = p.top - p.base, cx = (p.x0 + p.x1) / 2, cz = (p.z0 + p.z1) / 2;
      if (budget <= 0) break;
      if (H < 3.5 || taken.some((q) => cx > q.x0 && cx < q.x1 && cz > q.z0 && cz < q.z1)) continue;
      taken.push(p);
      const roll = R();
      const climb = roll < 0.32, drape = !climb && roll < 0.62 && H > 7 && H < 60; // (towers keep their glass above the ivy)
      if (!climb && !drape) continue;
      const r = p.ring, n = r.length / 2;
      const inside = (x, z) => { let c = false; for (let i = 0, j = n - 1; i < n; j = i++) { const xi = r[i * 2], zi = r[i * 2 + 1], xj = r[j * 2], zj = r[j * 2 + 1]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
      // its two longest walls at most
      const edges = [];
      for (let i = 0; i < n; i++) { const j = (i + 1) % n, L = Math.hypot(r[j * 2] - r[i * 2], r[j * 2 + 1] - r[i * 2 + 1]); if (L > 3) edges.push([L, i, j]); }
      edges.sort((a, b) => b[0] - a[0]);
      for (const [L, i, j] of edges.slice(0, 1 + (R() < 0.6 ? 1 : 0))) {
        const ax = r[i * 2], az = r[i * 2 + 1], dx = (r[j * 2] - ax) / L, dz = (r[j * 2 + 1] - az) / L;
        let nx = dz, nz = -dx;
        if (inside(ax + dx * L / 2 + nx * 0.4, az + dz * L / 2 + nz * 0.4)) { nx = -nx; nz = -nz; }
        const w = Math.min(L - 1, 4 + R() * 9), u = R() * (L - w);
        along.set(dx, 0, dz); out.set(nx, 0, nz);
        o.set(ax + dx * u + nx * 0.12, p.base - 0.05, az + dz * u + nz * 0.12);
        if ([0, 0.25, 0.5, 0.75, 1].some((f) => gone(o.x + dx * w * f, o.z + dz * w * f, p.base) || (arcades && inFront(o.x + dx * w * f, o.z + dz * w * f, 1)))) continue;
        budget--;
        if (climb) ivyClimb(B, R, { o, along, out, w, h: Math.min(H - 0.3, 3 + R() * 9), cover: 1, size: 1.75, dense: 0.32 });
        else ivyDrape(B, R, { o: o.clone(), along, out, w, h: H, reach: 0.2 + R() * 0.3, size: 1.5, dense: 0.4 });
      }
    }
    if (!B.count) return null;
    await breath();
    const m = new THREE.Mesh(B.geometry(), this.layer.props.foliage());
    m.name = 'plateau-ivy'; m.frustumCulled = false; m.receiveShadow = true;
    return m;
  }
  // the ground grid where neither a road surface nor a building covers it (a cell next to a covered one still gets
  // its quad, sunk a little, so no crack shows at a kerb or a wall foot). Drawn as paving, by the road shader as the
  // survey's own pavements are (plateauWorker roadAttrs): in Shibuya what lies between the pavement and a building's
  // front, a forecourt, a lot, is paved, and as bare earth it read as a hole beside the street
  groundMesh(z) {
    // (where the expressway's deck was taken off the street (deckOffGround) the survey's road surface under it went with it,
    // and between the avenue's carriageways, under the viaduct, a ragged dark hole was left: asphalt there)
    const { n, cell, half, min, H, M, wasDeck } = z.ground;
    // (and where the slip road's lane joins: the survey saw only the deck from above, and has no street under it. Its marks
    // for one covered the place, 40 m of nothing with a strip of paving stones beside it)
    const lost = z.express && new Set(), S = z.express?.lines[0].s || [];
    // (and smaller ones all along under it, dark corners in the paving: a bed of asphalt there, a hand lower than the street)
    const bed = z.express && new Set();
    if (z.Z.id === 'shibuya') for (let k = 0; k < S.length; k++) if (S[k].kind === 'air') for (let a = 0; a < 4; a += cell * 0.5) for (let o = -20; o <= 20; o += cell * 0.5) (k >= 118 && k < 135 && Math.abs(o) <= 17 ? lost : bed).add(Math.floor((S[k].z + S[k].tz * a + S[k].nz * o + half) / cell) * n + Math.floor((S[k].x + S[k].tx * a + S[k].nx * o + half) / cell));
    let tar = 0;
    const vid = new Int32Array((n + 1) * (n + 1) * 3).fill(-1), pos = [], idx = [], tarred = [];
    // (as in field(), which feet go by: a cell's height is its middle's, so a corner is between the four round it. It took
    // one cell's, and the ground was drawn a metre along from where you walked: up to 10 cm under your feet on a slope)
    const at = (i, j) => H[Math.max(0, Math.min(n - 1, j)) * n + Math.max(0, Math.min(n - 1, i))];
    const h = (i, j) => min + (at(i - 1, j - 1) + at(i, j - 1) + at(i - 1, j) + at(i, j)) / 400;
    const v = (i, j) => {
      const k = (j * (n + 1) + i) * 3 + tar;
      if (vid[k] < 0) { vid[k] = pos.length / 3; tarred.push(tar); pos.push(-half + i * cell, h(i, j) - (tar > 1 ? 0.12 : SINK), -half + j * cell); }
      return vid[k];
    };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      // (not in the expressway's cut: a cell half on its floor and half on the street hung over the lanes as a ragged sheet)
      if (z.express?.inCut(-half + (i + 0.5) * cell, -half + (j + 0.5) * cell, 1.3)) continue;
      if (z.Z.id === 'shibuya' && inGinzaCut(-half + (i + 0.5) * cell, -half + (j + 0.5) * cell, cell * 0.6)) continue; // (nor in the Ginza line's: ginzaStation.js)
      if (z.Z.id === 'shibuya' && inWay(-half + (i + 0.5) * cell, -half + (j + 0.5) * cell, h(i, j), cell * 0.4)) continue; // (nor across Keio's tracks, where they run into the hill under the houses)
      // (inside a building; its edge cells are drawn, to its walls. Round the railway all of them: the buildings there are
      // opened under the tracks, or stand over the forecourts, and the ground under them was left a dark hole)
      if (M[j * n + i] & 2 && z.ground.rim?.[j * n + i] !== 1 && !(z.Z.id === 'shibuya' && onJr(-half + (i + 0.5) * cell, -half + (j + 0.5) * cell, 45))) continue;
      tar = wasDeck?.[j * n + i] || lost?.has(j * n + i) ? 1 : M[j * n + i] & 1 && bed?.has(j * n + i) ? 2 : 0;
      if (M[j * n + i] & 1 && !tar) { // under a road surface: only along its edge
        let edge = false;
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + a, jj = j + b; if (ii >= 0 && jj >= 0 && ii < n && jj < n && !M[jj * n + ii]) edge = true; }
        if (!edge) continue;
      }
      const a = v(i, j), b = v(i + 1, j), c = v(i + 1, j + 1), d = v(i, j + 1);
      idx.push(a, d, c, a, c, b);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const nv = pos.length / 3, col = new Float32Array(nv * 3), rd = new Float32Array(nv * 4), jn = new Float32Array(nv * 2), kind = new Float32Array(nv), mg = new Float32Array(nv * 2), uv = new Float32Array(nv * 2);
    for (let i = 0; i < nv; i++) {
      col[i * 3] = GROUND.r; col[i * 3 + 1] = GROUND.g; col[i * 3 + 2] = GROUND.b;
      rd.set([3, 30, 1, 13], i * 4); kind[i] = tarred[i] ? 0 : 3;
      if (tarred[i]) col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = 1;
      uv[i * 2] = tarred[i] ? 0.5 : 8; uv[i * 2 + 1] = (pos[i * 3] + pos[i * 3 + 2]) * 0.7071;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('aRd', new THREE.BufferAttribute(rd, 4));
    geo.setAttribute('aJn', new THREE.BufferAttribute(jn, 2));
    geo.setAttribute('aKind', new THREE.BufferAttribute(kind, 1));
    geo.setAttribute('aMg', new THREE.BufferAttribute(mg, 2));
    const G = new THREE.Group();
    G.name = 'plateau-ground';
    for (const m of cellMeshes(geo, this.mats.road, 5, 5)) { m.receiveShadow = true; m.renderOrder = 1; G.add(m); } // (under the survey's own road surfaces, 2, where they overlap)
    return G;
  }

  // under the whole zone, a coarse asphalt sheet a little below the ground: the survey's road polygons meet edge to
  // edge but not vertex to vertex, and the hairline cracks between them would otherwise show the sky (the terrain
  // is off in the zone)
  underlay(z) {
    const { n, cell, half, min, H } = z.ground, K = 2, m = n / K;
    const pos = new Float32Array((m + 1) * (m + 1) * 3), idx = [];
    for (let j = 0; j <= m; j++) for (let i = 0; i <= m; i++) {
      let lo = Infinity; // (the lowest of the cells round the corner, so it stays under the fine ground)
      for (let b = -K; b < K; b++) for (let a = -K; a < K; a++) { const ii = Math.max(0, Math.min(n - 1, i * K + a)), jj = Math.max(0, Math.min(n - 1, j * K + b)); lo = Math.min(lo, H[jj * n + ii]); }
      const k = (j * (m + 1) + i) * 3;
      pos[k] = -half + i * K * cell; pos[k + 1] = min + lo / 100 - 0.25; pos[k + 2] = -half + j * K * cell;
    }
    // (none across the expressway's cut, whose mouth it closed like a wall)
    const cutAt = (k) => z.express?.inCut(pos[k * 3], pos[k * 3 + 2], 2.5) || (z.Z.id === 'shibuya' && (inGinzaCut(pos[k * 3], pos[k * 3 + 2], cell) || inWay(pos[k * 3], pos[k * 3 + 2], pos[k * 3 + 1], cell)));
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const a = j * (m + 1) + i, b = a + 1, c = a + m + 2, d = a + m + 1; if (cutAt(a) || cutAt(b) || cutAt(c) || cutAt(d)) continue; idx.push(a, d, c, a, c, b); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(idx);
    const nrm = new Float32Array(pos.length), col = new Float32Array(pos.length);
    for (let i = 0; i < pos.length; i += 3) { nrm[i + 1] = 1; col[i] = ASPHALT.r; col[i + 1] = ASPHALT.g; col[i + 2] = ASPHALT.b; }
    geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    // (no shadow: it lies under the road, so the road's own shadow would make every crack a dark dot)
    boreOut(geo, z.tubes);
    const G = new THREE.Group();
    G.add(...cellMeshes(geo, this.mats.ground, 3, 5));
    return G;
  }

  // ---------------------------------------------------------------- placement and heights
  // the zone's own ground at local (x, z) (m east, south of the anchor), above the geoid; null outside its grid
  field(z, x, zz) {
    const G = z.ground;
    if (!G) return null;
    const u = (x + G.half) / G.cell - 0.5, v = (zz + G.half) / G.cell - 0.5;
    const i = Math.max(0, Math.min(G.n - 2, Math.floor(u))), j = Math.max(0, Math.min(G.n - 2, Math.floor(v)));
    const a = Math.max(0, Math.min(1, u - i)), b = Math.max(0, Math.min(1, v - j)), H = G.H, n = G.n;
    const h00 = H[j * n + i], h10 = H[j * n + i + 1], h01 = H[(j + 1) * n + i], h11 = H[(j + 1) * n + i + 1];
    return G.min + ((h00 * (1 - a) + h10 * a) * (1 - b) + (h01 * (1 - a) + h11 * a) * b) / 100;
  }
  local(z, lat, lon) { // lat/lon → zone metres (east, south)
    return [(lon - z.Z.lon) * 111195 * (z.cl ??= Math.cos(z.Z.lat * D2R)), -(lat - z.Z.lat) * 111195]; // (asked some million times a tile)
  }
  // the median gap between the terrain and the zone's ground round its edge: the zone's lift
  align(z) {
    const T = (la, lo) => this.view.terrainHeight(la, lo, true);
    let fine = 0;
    const d = [], half = z.Z.half * 0.97, cl = Math.cos(z.Z.lat * D2R);
    for (let k = 0; k < 48; k++) {
      const a = (k / 48) * Math.PI * 2, x = Math.max(-half, Math.min(half, Math.cos(a) * half * 1.4)), s = Math.max(-half, Math.min(half, Math.sin(a) * half * 1.4));
      const la = z.Z.lat - s / 111195, lo = z.Z.lon + x / (111195 * cl), t = T(la, lo);
      if (t == null) continue;
      d.push(t - this.field(z, x, s));
      if (this.view.heightZoom(la, lo) >= 14) fine++;
    }
    if (d.length < 24) return;
    // (once measured on the finest ground all the way round, that's that. Measured again and again on whatever was there, it
    // moved each time you went off and came back, by metres, and the ground round the zone with it at once: the streets
    // there, built again one tile at a time, lay under it for minutes)
    if (z.sure) return;
    z.sure = fine === d.length && fine >= 48;
    d.sort((a, b) => a - b);
    const off = d[d.length >> 1];
    if (z.off != null && Math.abs(off - z.off) < 0.3) return;
    const first = z.off == null;
    z.off = off;
    z.origin = null;
    // the map tiles and the terrain drape again on the zone's ground (and the blend round it)
    // (those it reaches: every other tile was built again for nothing, and these waited for them)
    for (const t of this.layer.tiles.values()) if (t.mesh && this.overlaps({ s: latOfRow(t.y + 1), n: latOfRow(t.y), w: lonOfCol(t.x), e: lonOfCol(t.x + 1) })) t.hz = -1;
    // (and the one being built just now, begun on the old ground: it kept it, Shibuya station's passages standing in the street)
    if (this.layer.building) this.layer.building.stale = true;
    const pad = (MAX_BAND + 100) / 111195;
    this.view.refreshTerrainIn?.({ s: z.B.s - pad, n: z.B.n + pad, w: z.B.w - pad / cl, e: z.B.e + pad / cl });
    void first;
  }
  place(z) {
    const p = new THREE.Vector3();
    this.layer.geo.project(z.Z.lat, z.Z.lon, p);
    z.group.position.set(p.x, z.off, p.z);
    z.origin = this.view.origin;
    z.cols = z.wallOrigin = null; // (walls made for where it stood before)
    for (const c of z.chunks || []) c.cols = null;
  }
  // is every zone within r metres of you in, and lined up with the ground? (or not to be had)
  settled(r) {
    const { lat, lon } = this.view.info;
    return this.zones.every((z) => { if (z.away || z.state === 'failed' || (z.state === 'ready' && z.off != null)) return true; const [x, s] = this.local(z, lat, lon); return Math.max(Math.abs(x), Math.abs(s)) - z.Z.half > r; });
  }
  // does a box (degrees) reach a lined-up zone or its blend? (a terrain tile there takes the zone's ground)
  // (coming: of those still on their way, or not lined up with the ground yet)
  overlaps(T, coming = false) {
    for (const z of this.zones) {
      if (coming ? z.away || z.off != null || (z.state !== 'loading' && z.state !== 'ready') : z.off == null) continue;
      const pad = MAX_BAND / 111195, cl = Math.cos(z.Z.lat * D2R);
      if (T.e > z.B.w - pad / cl && T.w < z.B.e + pad / cl && T.n > z.B.s - pad && T.s < z.B.n + pad) return true;
    }
    return false;
  }
  // how far (lat, lon) lies from the nearest lined-up zone's square (m; under 0 inside it), and how far its blend may reach
  get blend() { return MAX_BAND; }
  toZone(lat, lon) {
    let d = Infinity;
    for (const z of this.zones) {
      if (z.off == null) continue;
      const [x, s] = this.local(z, lat, lon), ox = Math.abs(x) - z.Z.half, oz = Math.abs(s) - z.Z.half;
      d = Math.min(d, ox > 0 || oz > 0 ? Math.hypot(Math.max(0, ox), Math.max(0, oz)) : Math.max(ox, oz));
    }
    return d;
  }
  // the ground height at lat/lon from a zone (inside it; blended into terrain(lat, lon) just outside), or null
  // sink (m, optional, the terrain mesh only): how far under the zone's ground the terrain lies inside it, coming in
  // over its outer 30 m. The terrain is never drawn there (its shader discards it), but passes that don't run that
  // shader still see it: lying on the road it would show as rows of dots along its grid
  // (is there one at all?)
  get live() { for (const z of this.zones) if (z.off != null) return true; return false; }
  heightAt(lat, lon, terrain, sink = 0) {
    for (const z of this.zones) {
      if (z.off == null) continue;
      const B = z.B;
      const [x, s] = this.local(z, lat, lon), half = z.Z.half;
      const ox = Math.max(0, Math.abs(x) - half), oz = Math.max(0, Math.abs(s) - half), out = Math.hypot(ox, oz);
      if (out >= MAX_BAND) continue;
      const ex = Math.max(-half, Math.min(half, x)), es = Math.max(-half, Math.min(half, s));
      let f = this.field(z, ex, es) + z.off;
      // outside, away from the edge the streets' own heights along it carry on, smooth: the grid holds the buildings'
      // foundations too, metres off the street beside them, and drawn out over the band those made ridges across it
      if (out > 0 && z.edge) { const k = z.edge.cut(ex, es) ? 1 : Math.min(1, out / 22); f += (z.edge(ex, es, out) + z.off - f) * k * k * (3 - 2 * k); }
      if (out <= 0) {
        if (!sink) return f;
        const inside = Math.min(half - Math.abs(x), half - Math.abs(s)), k = Math.max(0, Math.min(1, inside / 30));
        return f - sink * k * k * (3 - 2 * k);
      }
      void B;
      let t = terrain(lat, lon);
      if (t == null) return f;
      // (beside and over the expressway where it runs on under the street: the survey's own street)
      const ov = z.express?.street(x, s);
      if (ov) { const y = ov.y + z.off; if (ov.k >= 1) return y; f += (y - f) * ov.k; t += (y - t) * ov.k; }
      // the band this far out: wide enough that closing the gap stays a gentle grade (a smoothstep's steepest
      // slope is 1.5 × gap / band); the terrain itself beyond it
      const band = Math.max(BAND, Math.min(MAX_BAND, (1.5 * Math.abs(t - f)) / GRADE));
      if (out >= band) return t;
      const k = out / band, w = k * k * (3 - 2 * k);
      return f + (t - f) * w;
    }
    return null;
  }

  // ---------------------------------------------------------------- collisions
  // building colliders whose outline comes within r of scene (x, z), appended to out. Per building, its roof
  // surfaces in height bands, each a prism from below the base up to that roof, standing on the roof's own
  // triangles (roof(x, z)): a tower on a podium is a tall prism inside a low one
  collidersNear(x, z, r, out) {
    for (const Z of this.zones) {
      if (Z.state !== 'ready' || Z.off == null || !Z.group.visible) continue;
      const ox = Z.group.position.x, oz = Z.group.position.z, oy = Z.off;
      const lx = x - ox, lz = z - oz;
      if (Z.solids?.length) {
        if (!Z.cols || Z.colOrigin !== this.view.origin) {
          Z.colOrigin = this.view.origin;
          Z.cols = Z.solids.map((S) => {
            const poly = Float32Array.from(S.ring.map((v, k) => v + (k % 2 ? oz : ox)));
            let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
            for (let k = 0; k < poly.length; k += 2) { x0 = Math.min(x0, poly[k]); x1 = Math.max(x1, poly[k]); z0 = Math.min(z0, poly[k + 1]); z1 = Math.max(z1, poly[k + 1]); }
            return { kind: 'solid', of: S, poly, plateau: true, rail: S.rail, thin: S.thin, roof: () => S.y1 + oy, min: new THREE.Vector3(x0, S.y0 + oy - 0.5, z0), max: new THREE.Vector3(x1, S.y1 + oy, z1) };
          });
        }
        for (const b of Z.cols) if (!b.of.open && x > b.min.x - r && x < b.max.x + r && z > b.min.z - r && z < b.max.z + r) out.push(b);
      }
      // (the street green's trunks, beds and seats: found by cell, there are a thousand)
      for (const g of [Z.green, Z.bare]) g?.solidsNear?.(lx, lz, r, (S) => {
        if (S.origin !== this.view.origin || S.oy !== oy) {
          S.origin = this.view.origin; S.oy = oy;
          const poly = Float32Array.from(S.ring.map((v, k) => v + (k % 2 ? oz : ox))), X = poly.filter((_, k) => !(k % 2)), D = poly.filter((_, k) => k % 2);
          S.col = { kind: 'solid', poly, plateau: true, green: true, roof: () => S.y1 + oy, min: new THREE.Vector3(Math.min(...X), S.y0 + oy, Math.min(...D)), max: new THREE.Vector3(Math.max(...X), S.y1 + oy, Math.max(...D)) };
        }
        const b = S.col;
        if (x > b.min.x - r && x < b.max.x + r && z > b.min.z - r && z < b.max.z + r) out.push(b);
      });
      this.wallsNear(Z, lx, lz, r, out);
      for (const C of Z.chunks) {
        const R = r + (C.out ??= Math.max(0, ...(C.pieces || []).map((p) => Math.max(C.x0 - p.x0, C.z0 - p.z0, p.x1 - C.x0 - C.size, p.z1 - C.z0 - C.size)))); // (how far its buildings reach past its square)
        if (lx < C.x0 - R || lx > C.x0 + C.size + R || lz < C.z0 - R || lz > C.z0 + C.size + R) continue;
        if (!C.cols || C.colOrigin !== this.view.origin) { C.cols = this.chunkColliders(C, ox, oy, oz, Z); C.colOrigin = this.view.origin; }
        for (const b of C.cols) if (x > b.min.x - r && x < b.max.x + r && z > b.min.z - r && z < b.max.z + r) out.push(b);
      }
    }
    return out;
  }
  chunkColliders(C, ox, oy, oz, Z) {
    if (!C.pieces) return [];
    // (open over the road: the top of the opening at scene (x, z), or null; walkers, cars and the police pass
    // under it there)
    const O = Z?.open, open = O?.size ? (x, z) => { const y = O.get(Math.floor(x - ox) * 65536 + Math.floor(z - oz)); return y == null ? null : y + oy; } : null;
    return C.pieces.map((p) => {
      const poly = new Float32Array(p.ring.length);
      for (let k = 0; k < p.ring.length; k += 2) { poly[k] = p.ring[k] + ox; poly[k + 1] = p.ring[k + 1] + oz; }
      const tris = p.tris, foot = p.span ? 0 : 4; // (a span over the street: open below its soffit)
      return {
        kind: 'solid', poly, plateau: true, open,
        min: new THREE.Vector3(p.x0 + ox, p.base + oy - foot, p.z0 + oz), max: new THREE.Vector3(p.x1 + ox, p.top + oy, p.z1 + oz),
        // (inside the outline but on none of its triangles: the hole in a parapet's ring, where the roof floor is
        // another piece: nothing here to stand on, so its bottom)
        roof: (x, z) => roofHeight(tris, x - ox, z - oz, oy) ?? p.base + oy - foot,
      };
    });
  }
}

// the roof's height under local (x, z), plus the zone's lift; null where no roof triangle is
function roofHeight(T, x, z, oy) {
  let top = null;
  for (let q = 0; q < T.length; q += 9) {
    const ax = T[q], az = T[q + 2], bx = T[q + 3], bz = T[q + 5], cx = T[q + 6], cz = T[q + 8];
    const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(det) < 1e-9) continue;
    const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / det, l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / det, l3 = 1 - l1 - l2;
    if (l1 < -1e-4 || l2 < -1e-4 || l3 < -1e-4) continue;
    const y = l1 * T[q + 1] + l2 * T[q + 4] + l3 * T[q + 7] + oy;
    if (top == null || y > top) top = y;
  }
  return top;
}
