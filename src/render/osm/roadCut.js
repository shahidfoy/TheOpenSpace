import * as THREE from 'three';
import { CUTS, toCut, fromCut, cutOfTile, inCut, inBore, covered, deckAt, banked, planted, onCross, planned, table, wallLine } from '../../data/cuts.js';
import { Bin, vary } from './overRoad.js';

// A HIGHWAY IN ITS CUT (data/cuts.js): the ground opened between two walls, the lanes laid on its floor, the avenues level
// across it, and what stands on its platforms. The terrain leaves the trench out (earthView.js), and feet, tyres and the
// camera go by its floor down there (stand, below).
const LIFT = 0.12, SKIRT = 0.12; // (= ROAD_LIFT, ROAD_SKIRT)
const PIECES = 40; // (the shader's room for them: earthView.js)
const C = { barrel: [0.5, 0.36, 0.07], wall: [0.235, 0.205, 0.165], wall2: [0.205, 0.178, 0.142], base: [0.15, 0.131, 0.106], stain: [0.18, 0.157, 0.125], cope: [0.33, 0.31, 0.27], inner: [0.34, 0.33, 0.305], ceil: [0.20, 0.192, 0.176], beam: [0.15, 0.142, 0.13], brick: [0.115, 0.062, 0.042], steel: [0.10, 0.125, 0.12], floor: [0.20, 0.20, 0.205], pave: [0.27, 0.262, 0.245], pipe: [0.11, 0.105, 0.10], mast: [0.33, 0.34, 0.34], bar: [0.36, 0.35, 0.325], lamp: [1, 0.93, 0.78],
  tower: [0.52, 0.50, 0.455], tower2: [0.47, 0.452, 0.41], rib: [0.60, 0.58, 0.535], slab: [0.55, 0.53, 0.49], rail: [0.37, 0.395, 0.40], glass: [0.035, 0.055, 0.075], glass2: [0.07, 0.10, 0.125], blind: [0.27, 0.262, 0.24], lit: [0.23, 0.15, 0.07], frame: [0.30, 0.30, 0.29], green: [0.008, 0.115, 0.052], board: [0.002, 0.018, 0.009], glint: [0.62, 0.66, 0.62], white: [0.78, 0.80, 0.78], blue: [0.01, 0.05, 0.22] };
// (the look of California's: poured concrete in panels, a pipe rail on it, banks of ivy and dry grass)
const CONCRETE = { slab: [0.36, 0.35, 0.325], slab2: [0.335, 0.325, 0.30], wall: [0.40, 0.385, 0.35], wall2: [0.365, 0.352, 0.322], base: [0.25, 0.24, 0.22], stain: [0.345, 0.331, 0.30], paint: [0.415, 0.40, 0.37], cope: [0.44, 0.425, 0.39], floor: [0.235, 0.23, 0.222], joint: [0.17, 0.163, 0.15], ivy: [0.042, 0.066, 0.024], ivy2: [0.062, 0.084, 0.03], dry: [0.15, 0.122, 0.068] };
// (its colour at (s, c): ivy, or on the sunny side mostly dry grass)
const wave = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (vary(i, j) * (1 - a) + vary(i + 1, j) * a) * (1 - b) + (vary(i, j + 1) * (1 - a) + vary(i + 1, j + 1) * a) * b; };
const soilOf = (s, c, dry) => { const n = wave(s / 9, c / 5), k = Math.max(0, Math.min(1, (wave(s / 14 + 7, c / 6 + 3) - (dry ? 0.36 : 0.66)) * 4)), f = 0.9 + 0.2 * wave(s * 0.6, c * 0.6); return CONCRETE.ivy.map((v, i) => { const g = v + (CONCRETE.ivy2[i] - v) * n; return (g + (CONCRETE.dry[i] - g) * k) * f; }); };

const PAVED = LIFT - 0.02; // (its floor is asphalt from wall to wall, a hair under the lanes' own)
export class RoadCuts {
  constructor(layer) { this.layer = layer; this.org = null; this.on = null; }
  get view() { return this.layer.view; }
  // a tile's place in a cut's frame, or null
  of(t, S = t.S) { if (t.cutIn === undefined) t.cutIn = cutOfTile(t.x, t.y, S); return t.cutIn; }
  // the ground at the two edges of the cut, and what lies level between them: the street and the platforms
  edge(K, s, side) { const g = this.view.groundHeight(...fromCut(K, s, side < 0 ? table(K.lo, s) - 0.5 : table(K.hi, s) + 0.5)); return g ?? 0; }
  top(K, s, c) {
    const a = table(K.lo, s) - 0.5, b = table(K.hi, s) + 0.5, u = Math.max(0, Math.min(1, (c - a) / (b - a)));
    return this.edge(K, s, -1) * (1 - u) + this.edge(K, s, 1) * u;
  }
  // the floor at (s, c), or the planted bank that rises from it there
  bed(K, s, c) { const f = table(K.floor, s), k = banked(K, s, c); return k ? f + Math.max(0, this.edge(K, s, c - table(K.lo, s) < table(K.hi, s) - c ? -1 : 1) - f) * k : f; }
  // where a plant of its banks and gardens stands in a tile, or null
  soil(t, S, x, z) { const T = this.of(t, S); if (!T || !(T.C.bank || T.C.green)) return null; const [s, c] = T.at(x, z); return inCut(T.C, s, c) && !covered(T.C, s, c) && planted(T.C, s, c) ? this.bed(T.C, s, c) : null; }
  roof(K, s, c) { return inBore(K, s) ? table(K.floor, s) + 5.6 : this.top(K, s, c) - 1; }
  // the cut round scene (x, z): [cut, s, c], or null
  at(x, z) {
    for (const K of CUTS) {
      if (K.org !== this.view.origin) { K.org = this.view.origin; K.p = this.layer.geo.project(K.lat, K.lon, new THREE.Vector3()) || K.p; }
      const dx = x - K.p.x, dz = z - K.p.z, s = dx * K.cos + dz * K.sin, c = dx * K.sin - dz * K.cos;
      if (inCut(K, s, c)) return [K, s, c];
    }
    return null;
  }
  // where feet and tyres rest in a cut (hint: the height they are at now), or null outside one
  stand(x, z, hint) {
    const q = this.at(x, z);
    if (!q) return null;
    const [K, s, c] = q, f = this.bed(K, s, c), on = covered(K, s, c), up = on ? inBore(K, s) ? this.view.groundAtXZ(x, z) : this.top(K, s, c) : null;
    if (on && (hint == null || hint > up - 2.2)) {
      if (inBore(K, s)) return null; // (up on the street, as anywhere)
      const y = this.layer.streetAt(x, z, hint, up + LIFT);
      return y != null && y > up - 0.6 ? Math.max(y, up) : K.decks ? up + LIFT : up;
    }
    const y = this.layer.streetAt(x, z, hint, f + LIFT);
    if (y === undefined) return (planned(K, s, c, false)?.[0] ?? f) + LIFT;
    const lie = planted(K, s, c) ? f : f + PAVED;
    return y != null && y > lie ? y : lie;
  }
  // down in one, under the street: { y, roof }, or null
  below(x, z, y) {
    const q = this.at(x, z);
    if (!q) return null;
    const [K, s, c] = q, on = covered(K, s, c), up = inBore(K, s) ? this.view.groundAtXZ(x, z) : this.top(K, s, c);
    if (y > up - (on ? 2.2 : 1.5)) return null;
    return { y: this.stand(x, z, y), roof: on ? this.roof(K, s, c) : null };
  }
  // on a street's bridge, which has kerbs of its own?
  kerbed(lat, lon) {
    for (const K of CUTS) { if (!K.decks || Math.abs(lat - K.lat) > 0.02 || Math.abs(lon - K.lon) > 0.03) continue; const [s, c] = toCut(K, lat, lon); if (inCut(K, s, c) && deckAt(K, s, c)?.p) return true; }
    return false;
  }
  // has the map nothing of its own standing at (lat, lon)? (over the trench and its platforms, but on the avenues)
  bare(lat, lon) {
    for (const K of CUTS) { if (Math.abs(lat - K.lat) > 0.02 || Math.abs(lon - K.lon) > 0.03) continue; const [s, c] = toCut(K, lat, lon); if (inCut(K, s, c, 0.4) && !inBore(K, s) && !(onCross(K, s, c) && covered(K, s, c)) && !(planted(K, s, c) && !covered(K, s, c))) return true; }
    return false;
  }
  // is a road's height at the tile's (x, z) this plan's? (nothing else moves it then: osmLayer.js stitch)
  holds(t, S, x, z) { const T = this.of(t, S); if (!T) return false; const [s, c] = T.at(x, z); return !!(planned(T.C, s, c, false) || planned(T.C, s, c, true)); }

  // the tile's roads brought to the plan's heights: the lines (riseY, over the ground's own height) and the drawn road.
  // is a highway's height at its point i wholly that of a way of the plan's? (not a ramp that passes high over one)
  sets(t, S, L, i) {
    const T = this.of(t, S);
    if (!T) return false;
    const x = L.pts[i * 2], z = L.pts[i * 2 + 1];
    const q = planned(T.C, ...T.at(x, z), !!L.link, this.layer.ground(t.x, t.y, x / S, z / S) + (L.riseY?.[i] || 0));
    return !!q?.[2] && !q[2].low && q[1] > 0.99;
  }
  // → what sets the feet of their banks on the floor, once those have been laid on the ground (setAprons)
  *lay(t, rd, pos, S) {
    const T = this.of(t, S);
    if (!T) return null;
    const K = T.C, gnd = (x, z) => this.layer.ground(t.x, t.y, x / S, z / S), feet = [], n = pos.length / 3, taken = new Uint8Array(n), laid = [];
    const lifted = (s, c, g) => (s > K.s0 && s < K.s1 && covered(K, s, c) && !inBore(K, s) && inCut(K, s, c, 0.5) ? this.top(K, s, c) : g);
    let work = 0;
    for (const L of rd.lines) {
      if ((++work & 63) === 0) yield;
      if (/rail|transit/.test(L.cls)) continue;
      const P = L.pts, m = P.length / 2;
      if (L.cls !== 'motorway') { // a street over it: level with the ground either side
        for (let i = 0; i < m; i++) {
          const [s, c] = T.at(P[i * 2], P[i * 2 + 1]), flat = onCross(K, s, c) && Math.abs(c) < 140 && !inBore(K, s);
          if (!flat && !inCut(K, s, c, 0.5)) continue;
          const g = gnd(P[i * 2], P[i * 2 + 1]), y = lifted(s, c, g);
          if (flat ? L.riseY || Math.abs(y - g) > 0.01 : y !== g) (L.riseY ||= new Float32Array(m))[i] = y - g;
        }
        continue;
      }
      const Y = new Float32Array(m), W = new Float32Array(m), O = new Float32Array(m);
      let any = false;
      for (let i = 0; i < m; i++) {
        const x = P[i * 2], z = P[i * 2 + 1], g = gnd(x, z), own = g + (L.riseY?.[i] || 0), [s, c] = T.at(x, z), p = planned(K, s, c, !!L.link, own), q = p && !p[2] && L.link && (p[1] < 0.999 && own > p[0] + 5 || !inCut(K, s, c) && own > p[0] + 0.3) ? null : p; // (a ramp up over the cut's way in stays up)
        O[i] = own; W[i] = q ? q[1] : 0; Y[i] = q ? own + (q[0] - own) * q[1] : own;
        if (W[i] > 0) { any = true; (L.riseY ||= new Float32Array(m))[i] = Y[i] - g; }
      }
      if (any && L.link) { // (where it leaves the lane it lay beside for its own way down, or the plan ends: never a step, no steeper than 12 % between any two of its points)
        const lo = Y.slice(), hi = Y.slice(), far = new Float32Array(m), end = Y[m - 1];
        for (const d of [1, -1]) for (let i = d > 0 ? 1 : m - 2; i >= 0 && i < m; i += d) { const j = i - d, r = 0.12 * Math.hypot(P[i * 2] - P[j * 2], P[i * 2 + 1] - P[j * 2 + 1]); if (d > 0) far[i] = far[j] + r; lo[i] = Math.min(lo[i], lo[j] + r); hi[i] = Math.max(hi[i], hi[j] - r); }
        // (its two ends stay as they are, where the next piece begins: moved, each by its own piece, they came apart)
        const all = far[m - 1], Y0 = Y[0], steep = Math.abs(end - Y0) > all;
        for (let i = 1; i < m - 1; i++) {
          if (hi[i] - lo[i] < 0.02) continue;
          const x = P[i * 2], z = P[i * 2 + 1], k = Math.min(1, Math.min(Math.abs(x), Math.abs(z), Math.abs(S - x), Math.abs(S - z)) / 30); // (at the tile's edge as it was: the next tile has other ends for it)
          const y = Y[i] + k * ((steep ? Y0 + ((end - Y0) * far[i]) / (all || 1) : Math.max(Y0 - far[i], end - all + far[i], Math.min(Y0 + far[i], end + all - far[i], (lo[i] + hi[i]) / 2))) - Y[i]);
          L.riseY[i] += y - Y[i]; Y[i] = y; if (!W[i]) W[i] = 1e-6;
        }
      }
      laid.push([P, m, Y, W, O, L]);
      if (!any) continue;
      for (let v = L.v0, j = 0; v < (L.v1 ?? L.v0); v++) {
        if ((++work & 511) === 0) yield;
        const x = pos[v * 3], z = pos[v * 3 + 2]; let bd = 1e9, h = 0, w = 0, f = 0, o = 0;
        for (let i = 0; i + 1 < m; i++) {
          const ax = P[i * 2], az = P[i * 2 + 1], ex = P[i * 2 + 2] - ax, ez = P[i * 2 + 3] - az, u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))), d = (ax + ex * u - x) ** 2 + (az + ez * u - z) ** 2;
          if (d < bd) { bd = d; h = Y[i] + (Y[i + 1] - Y[i]) * u; w = Math.max(W[i], W[i + 1]); f = W[i] + (W[i + 1] - W[i]) * u; o = O[i] + (O[i + 1] - O[i]) * u; j = i; }
        }
        taken[v] = 1;
        if (!w) continue;
        const drop = rd.drop ? rd.drop[v] : 0, foot = drop >= SKIRT && !(rd.rise?.[v] > 0.02);
        if (foot && w < 0.001) continue; // (outside the plan: its bank's feet stay on the ground)
        if (foot) feet.push([v, h]); else pos[v * 3 + 1] = (h + LIFT - drop) * f + (pos[v * 3 + 1] + h - o) * (1 - f); // (its slope to the side goes over into the plan's as its height does)
      }
    }
    if (K.decks || K.bars) for (let v = 0; v < n; v++) if (rd.kind[v] === 5 && inCut(K, ...T.at(pos[v * 3], pos[v * 3 + 2]))) { rd.kind[v] = 4; rd.uv[v * 2] = 0; } // (a slip road stands on walls of concrete in there, not on a bank of grass)
    for (let v = 0; v < n; v++) { // the streets, their pavements and corners; and the corners between the lanes below
      if ((v & 2047) === 2047) yield;
      if (taken[v]) continue;
      const x = rd.geo[v * 2] * S, z = rd.geo[v * 2 + 1] * S, [s, c] = T.at(x, z), way = Math.floor(rd.rd[v * 4]) === 0, drop = rd.drop ? rd.drop[v] : 0;
      if (!way && K.decks && inCut(K, s, c) && !covered(K, s, c)) { // (a pavement goes no further than the bridge it is on, or the wall)
        const D = deckAt(K, s, c, 9, 0), a = table(K.lo, s) - 0.2, b = table(K.hi, s) + 0.2;
        let to = [s, c - a < b - c ? a : b];
        if (D?.p) { const [p, q] = D.p, nx = (q[1] - p[1]) / D.l, ny = -(q[0] - p[0]) / D.l, w = (s - p[0]) * nx + (c - p[1]) * ny, k = Math.sign(w) * (D.w - 0.3) - w; if (Math.abs(k) < Math.abs(to[1] - c)) to = [s + nx * k, c + ny * k]; }
        const [X, Z] = T.back(...to);
        pos[v * 3] = X; pos[v * 3 + 2] = Z; pos[v * 3 + 1] = lifted(...to, gnd(X, Z)) + LIFT - drop;
        continue;
      }
      if (way) { // (level with the lane it lies at, be that the floor or a slip road still up at the street, not with one far under it)
        if (!inCut(K, s, c, 2)) continue;
        let bd = 81, h = null, on = 0;
        const at = pos[v * 3 + 1] - LIFT + Math.min(drop, 1.5);
        for (const [P, m, Y, W, O] of laid) for (let i = 0; i + 1 < m; i++) {
          const ax = P[i * 2], az = P[i * 2 + 1], ex = P[i * 2 + 2] - ax, ez = P[i * 2 + 3] - az, u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))), d = (ax + ex * u - x) ** 2 + (az + ez * u - z) ** 2;
          if (d < bd && Math.abs(O[i] + (O[i + 1] - O[i]) * u - at) < 3) { bd = d; h = Y[i] + (Y[i + 1] - Y[i]) * u; on = Math.max(W[i], W[i + 1]); }
        }
        if (h == null && at < gnd(x, z) + 3) { h = planned(K, s, c, false)?.[0]; on = h != null; }
        if (on) pos[v * 3 + 1] = h + LIFT - drop;
        continue;
      }
      if (!(onCross(K, s, c) && Math.abs(c) < 140 && !inBore(K, s)) && !(inCut(K, s, c, 0.5) && covered(K, s, c) && !inBore(K, s))) continue;
      // (on a bridge of its own the pavement is that bridge's: build)
      pos[v * 3 + 1] = lifted(s, c, gnd(x, z)) + LIFT - drop - (K.decks && rd.kind?.[v] === 3 && inCut(K, s, c) && deckAt(K, s, c)?.p ? 0.45 : 0);
    }
    yield;
    this.follow(t, rd, pos, S, laid);
    return () => {
      for (const [v, h] of feet) {
        const [s, c] = T.at(pos[v * 3], pos[v * 3 + 2]), base = inCut(K, s, c, 1) ? covered(K, s, c) && h > this.top(K, s, c) - 1.5 ? this.top(K, s, c) : this.bed(K, s, c) : gnd(pos[v * 3], pos[v * 3 + 2]);
        pos[v * 3 + 1] = Math.min(h - 0.05, base - 0.15);
      }
    };
  }

  // A slip road that lies level on a road of the plan's goes with it, and eases back to its own height along its way.
  // (Left where it was, one beside the cutting's west end lay 4 m over the highway it had joined, with no surface of
  // its own there: a hole, and cars fell through)
  // (all: the same anywhere, for one whose own lane has not begun yet and which had already climbed up to 2 m off the
  // highway that carries it: cars stayed down on that one and never came on to it)
  follow(t, rd, pos, S, laid, all = false) {
    const Yg = (L) => Float32Array.from(L.riseY, (r, i) => r + this.layer.ground(t.x, t.y, L.pts[i * 2] / S, L.pts[i * 2 + 1] / S));
    const set = all ? rd.lines.filter((L) => !L.dead && /^(motorway|trunk)/.test(L.cls) && L.riseY && !L.link && L.edge && L.riseY.some((r) => r > 1)).map((L) => { const Y = Yg(L); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < L.pts.length; i += 2) { x0 = Math.min(x0, L.pts[i]); x1 = Math.max(x1, L.pts[i]); z0 = Math.min(z0, L.pts[i + 1]); z1 = Math.max(z1, L.pts[i + 1]); } return [L.pts, L.pts.length / 2, Y, null, Y, L, [x0 - 9, x1 + 9, z0 - 9, z1 + 9]]; }) : laid.filter(([, m, Y, W, O]) => { for (let i = 0; i < m; i++) if (W[i] > 0.3 && Math.abs(Y[i] - O[i]) > 0.3) return true; return false; });
    if (!set.length) return;
    const X = [], key = (x, z) => Math.round(x * 2) + ',' + Math.round(z * 2), at = new Map(), D = [], cap = [], E = [];
    const node = (x, z, y) => { const k = key(x, z), l = at.get(k) || []; let v = l.find((q) => Math.abs(q[1] - y) < 0.8)?.[0]; if (v == null) { v = D.length; D.push(0); cap.push(1e6); l.push([v, y]); at.set(k, l); } return v; };
    const own = new Map(laid.map((q) => [q[5], q]));
    for (const L of rd.lines) {
      if (L.dead || !/^(motorway|trunk)/.test(L.cls) || !L.riseY) continue;
      const P = L.pts, m = P.length / 2, q = own.get(L), ids = new Int32Array(m);
      for (let i = 0; i < m; i++) ids[i] = node(P[i * 2], P[i * 2 + 1], q ? q[4][i] : this.layer.ground(t.x, t.y, P[i * 2] / S, P[i * 2 + 1] / S) + L.riseY[i]);
      // (the plan's own, the highways themselves, what is down on the street and what goes on into the next tile stay)
      if (!L.link) { for (const v of ids) cap[v] = 0; continue; }
      for (let i = 0; i < m; i++) { const x = P[i * 2], z = P[i * 2 + 1]; if (L.riseY[i] < 0.2 || q?.[3][i] > 1e-3 || x < 2 || z < 2 || x > S - 2 || z > S - 2) cap[ids[i]] = 0; }
      for (let i = 1; i < m; i++) if (ids[i] !== ids[i - 1]) E.push([ids[i - 1], ids[i], Math.hypot(P[i * 2] - P[i * 2 - 2], P[i * 2 + 1] - P[i * 2 - 1])]);
      X.push([L, ids, m, q]);
    }
    const seed = new Map();
    for (const [L, ids, m, q] of X) for (let i = 0; i < m; i++) {
      if (!L.edge || (all ? L.edge[i * 2] > -0.3 && L.edge[i * 2 + 1] < 0.3 && L.edge[i * 2] - L.edge[i * 2 + 1] > 1.2 : L.edge[i * 2] - L.edge[i * 2 + 1] > 1.2)) continue; // (it has lanes of its own there)
      const x = L.pts[i * 2], z = L.pts[i * 2 + 1], y = q ? q[4][i] : this.layer.ground(t.x, t.y, x / S, z / S) + L.riseY[i];
      let bd = 1e9, d = 0;
      for (const [P, n, Y, W, O, U, B] of set) if (U !== L && (!B || (x > B[0] && x < B[1] && z > B[2] && z < B[3]))) for (let k = 0; k + 1 < n; k++) {
        const ax = P[k * 2], az = P[k * 2 + 1], ex = P[k * 2 + 2] - ax, ez = P[k * 2 + 3] - az, u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))), g = Math.hypot(ax + ex * u - x, az + ez * u - z);
        if (g > U.hw + L.hw * 0.6 || g >= bd || Math.abs(O[k] + (O[k + 1] - O[k]) * u - y) > (all ? 2.4 : 1.6)) continue;
        if (all) { const l = Math.hypot(ex, ez) || 1, c = ((z - az) * ex - (x - ax) * ez) / l, e = Math.max(U.edge[k * 2 + 1], U.edge[k * 2 + 3]), h = Math.min(U.edge[k * 2], U.edge[k * 2 + 2]); if (c < e || c > h) continue; bd = g; d = Y[k] + (Y[k + 1] - Y[k]) * u - y; continue; }
        bd = g; d = Y[k] - O[k] + (Y[k + 1] - O[k + 1] - Y[k] + O[k]) * u;
      }
      if (Math.abs(d) > 0.3 && cap[ids[i]]) seed.set(ids[i], d);
    }
    if (!seed.size) return;
    for (let it = 0, more = true; more && it < 200; it++) { more = false; for (const [a, b, l] of E) { if (cap[a] + 0.12 * l < cap[b] - 1e-3) { cap[b] = cap[a] + 0.12 * l; more = true; } if (cap[b] + 0.12 * l < cap[a] - 1e-3) { cap[a] = cap[b] + 0.12 * l; more = true; } } E.reverse(); }
    for (const [v, d] of seed) D[v] = d;
    for (let it = 0, more = true; more && it < 200; it++) { more = false; for (const [p, q, l] of E) for (const [a, b] of [[p, q], [q, p]]) { const d = Math.sign(D[a]) * Math.max(0, Math.abs(D[a]) - 0.06 * l); if (!seed.has(b) && Math.abs(d) > Math.abs(D[b]) + 1e-3) { D[b] = d; more = true; } } E.reverse(); }
    const of = new Map();
    for (const [L, ids, m] of X) {
      const d = Float32Array.from(ids, (v, i) => Math.max(Math.min(0, 0.02 - L.riseY[i]), Math.sign(D[v]) * Math.min(Math.abs(D[v]), cap[v])));
      if (!d.some((v) => Math.abs(v) > 0.05)) continue;
      of.set(L, d); for (let i = 0; i < m; i++) L.riseY[i] += d[i];
    }
    if (of.size) { this.layer.shiftRoads(rd, pos, of); this.layer.meetSeams(t, rd, pos, S); }
  }

  // the lamps on a junction's raised ramps among those near you (earthView.lampLights)
  lampsNear(focus, near) {
    for (const K of CUTS) {
      if (!K.land || !K.p || K.org !== this.view.origin) continue;
      for (const [s0, c0, y, t] of K.land.lamps) {
        const s = s0 + 2.6 * Math.cos((t * Math.PI) / 180), c = c0 + 2.6 * Math.sin((t * Math.PI) / 180), x = K.p.x + s * K.cos + c * K.sin, z = K.p.z + s * K.sin - c * K.cos, d = (x - focus.x) ** 2 + (z - focus.z) ** 2;
        if (d < 4900) near.push({ x, z, d, h: 7.6, y: y + LIFT });
      }
    }
  }
  // the terrain steps aside over the trenches: the nearest one's pieces, in the scene's metres
  update() {
    const U = this.view.terrainUniforms, at = this.view.info;
    if (!U?.uTrench) return;
    const K = CUTS.find((q) => Math.hypot((q.lat - at.lat) * 111195, (q.lon - at.lon) * q.kx) < q.far * 1.6) || null;
    if (K === this.on && (!K || this.org === this.view.origin)) return;
    this.on = K; this.org = this.view.origin;
    U.uTrenchN.value = 0;
    if (!K) return;
    const p = new THREE.Vector3();
    this.layer.geo.project(K.lat, K.lon, p);
    U.uTrench.value.set(p.x, p.z, K.cos, K.sin);
    const A = pieces(K);
    A.forEach(([a, b], i) => { U.uTrenchP.value[i * 2].set(a, b, table(K.lo, a), table(K.lo, b)); U.uTrenchP.value[i * 2 + 1].set(table(K.hi, a), table(K.hi, b), 0, 0); });
    U.uTrenchN.value = A.length;
  }
  items() { return CUTS.map((K) => ({ L: { id: K.id, lat: K.lat, lon: K.lon, heading: K.turn, far: K.far, foot: 0, drawn: true, cut: K, flood: 0xffe2b8, lit: 0.1 }, g: null, mat: null, origin: null, t: 0 })); }
  // the drawn cut for landmarks.js: again when the ground round it has come in finer
  model(it) {
    const K = it.L.cut;
    let sum = 1;
    for (let s = K.s0; s <= K.s1; s += 40) sum += this.edge(K, s, -1) + this.edge(K, s, 1) * 1.1;
    for (const Y of K.land?.yards || []) sum += this.view.groundHeight(...fromCut(K, Y.at[0], Y.at[1])) ?? 0;
    if (it.g && Math.abs(sum - it.road) < 0.1) return null;
    it.road = sum;
    return build(this, K);
  }
}

// the open and roofed trench (not the bore under the ground) in pieces with straight edges
function pieces(K) {
  const cuts = [...new Set([K.s0, K.s1, ...(K.bore || []), ...K.lo.map((q) => q[0]), ...K.hi.map((q) => q[0])])].sort((a, b) => a - b), out = [];
  for (let i = 1; i < cuts.length; i++) {
    const a = cuts[i - 1], b = cuts[i], prev = out[out.length - 1];
    if (inBore(K, (a + b) / 2)) continue;
    // (two pieces in one line are one)
    if (prev && prev[1] === a && [K.lo, K.hi].every((T) => Math.abs(table(T, a) - (table(T, prev[0]) + ((table(T, b) - table(T, prev[0])) * (a - prev[0])) / (b - prev[0]))) < 0.12)) prev[1] = b; else out.push([a, b]);
  }
  if (out.length > PIECES) console.warn('cut: too many pieces', K.id, out.length);
  return out.slice(0, PIECES);
}

function build(R, K) {
  const B = new Bin(), G = new Bin(), N = new Bin(), solid = [], lamps = [], cal = K.look === 'concrete', road = new Bin(), mark = new Bin(), Q = cal ? { ...C, ...CONCRETE } : C, V = (s, c, y) => [s, y, -c];
  const leaf = (a, b, c, d, col, bin = B) => bin.leaf(a, b, c, d, col);
  // planted ground: each corner its own colour, so the ivy goes over into dry grass without an edge
  const sow = (dry, a, b, c, d) => { const v = B.p.length; B.leaf(a, b, c, d, Q.base); for (let i = v; i < B.p.length; i += 3) { const q = soilOf(B.p[i], -B.p[i + 2], dry); B.c[i] = q[0]; B.c[i + 1] = q[1]; B.c[i + 2] = q[2]; } };
  // a box between two points in plan, w thick; ya, yb: its foot and top at either end
  const run = (s0, c0, s1, c1, w, lo0, hi0, lo1, hi1, col, top = col, hard = false) => {
    const l = Math.hypot(s1 - s0, c1 - c0) || 1, ns = (-(c1 - c0) / l) * w / 2, nc = ((s1 - s0) / l) * w / 2;
    const p = [[s0 + ns, c0 + nc], [s0 - ns, c0 - nc], [s1 - ns, c1 - nc], [s1 + ns, c1 + nc]], lo = [lo0, lo0, lo1, lo1], hi = [hi0, hi0, hi1, hi1];
    const q = (i, h) => V(p[i][0], p[i][1], h[i]);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; B.quad(q(i, lo), q(j, lo), q(j, hi), q(i, hi), col); }
    B.quad(q(0, hi), q(1, hi), q(2, hi), q(3, hi), top); B.quad(q(3, lo), q(2, lo), q(1, lo), q(0, lo), col);
    if (hard) solid.push([(s0 + s1) / 2, (c0 + c1) / 2, l, w, Math.max(hi0, hi1), Math.min(lo0, lo1), (-Math.atan2(c1 - c0, s1 - s0) * 180) / Math.PI]);
  };
  const box = (s0, s1, c0, c1, lo, hi, col, top = col, hard = false) => run(s0, (c0 + c1) / 2, s1, (c0 + c1) / 2, Math.abs(c1 - c0), lo, hi, lo, hi, col, top, hard);
  const floor = (s) => table(K.floor, s), lane = (s, c) => K.ways.some((W) => W.link && W.p.some((p, i) => { if (!i) return false; const a = W.p[i - 1], u = Math.max(0, Math.min(1, ((s - a[0]) * (p[0] - a[0]) + (c - a[1]) * (p[1] - a[1])) / ((p[0] - a[0]) ** 2 + (p[1] - a[1]) ** 2))); return Math.hypot(a[0] + (p[0] - a[0]) * u - s, a[1] + (p[1] - a[1]) * u - c) < 7.5 && a[2] + (p[2] - a[2]) * u > R.top(K, s, c) - 1.2; }));
  const [m0, m1, m2, m3] = K.main, ease = (k) => k * k * (3 - 2 * k), bottom = (s, c, lanes) => { const k = m0 !== m1 && s < m1 ? (s - m0) / (m1 - m0) : m2 < K.s1 && s > m2 ? (m3 - s) / (m3 - m2) : 1, f = floor(s); return k >= 1 ? f : (lanes ? 0 : -0.1 * Math.min(1, (1 - k) * 8)) + Math.min(f, R.view.groundHeight(...fromCut(K, s, c)) ?? f) * (1 - ease(Math.max(0, k))) + f * ease(Math.max(0, k)); };
  const wall = [-1, 1].map((side) => wallLine(K, side)), wallAt = (side, s) => table(wall[side < 0 ? 0 : 1], s);
  // where it changes: the roofs' ends are cuts of their own
  const ends = K.cover.flat(), marks = [...new Set([K.s0, K.s1, ...ends, ...(K.bore || []), ...[K.lo, K.hi, K.bank?.lo || [], K.bank?.hi || []].flatMap((t) => t.map((q) => q[0]))])].filter((v) => v >= K.s0 && v <= K.s1).sort((a, b) => a - b), S = [];
  for (let i = 1; i < marks.length; i++) { const n = Math.max(1, Math.round((marks[i] - marks[i - 1]) / 6)); for (let k = 0; k < n; k++) S.push([marks[i - 1] + ((marks[i] - marks[i - 1]) * k) / n, marks[i - 1] + ((marks[i] - marks[i - 1]) * (k + 1)) / n]); }
  S.forEach(([a, b], i) => {
    const m = (a + b) / 2, on = covered(K, m), bore = inBore(K, m), fa = floor(a), fb = floor(b), L = [table(K.lo, a), table(K.lo, b)], H = [table(K.hi, a), table(K.hi, b)];
    // the floor beside and between the lanes
    // (asphalt all of a piece, the lanes' own: no edge shows where a slip road parts from them. At the cut's two ends it
    // goes over into the ground as the lanes do)
    for (let k = 0; k < 8; k++) {
      const P = [[a, k / 8, 0], [b, k / 8, 1], [b, (k + 1) / 8, 1], [a, (k + 1) / 8, 0]].map(([s, u, e]) => { const c = L[e] + (H[e] - L[e]) * u; return V(s, c, bottom(s, c) + PAVED - 0.04); }); // (- 0.04: between their own points the lanes hang a little below its line, and it came up through them in strips)
      road.quad(...P, Q.floor);
    }
    for (const side of [-1, 1]) (() => {
      const E = side < 0 ? L : H, sq = Math.abs(E[1] - E[0]) > 2.5 * (b - a), [ca, cb] = sq ? E : [wallAt(side, a), wallAt(side, b)], d = -side, ya = on ? R.roof(K, a, ca) : R.edge(K, a, side) + 0.15, yb = on ? R.roof(K, b, cb) : R.edge(K, b, side) + 0.15;
      if (ya < fa + 0.25 && yb < fb + 0.25) return; // (the ground has come down to the floor: the cut's end)
      if (!sq && !on && (Math.abs(ca - E[0]) > 0.04 || Math.abs(cb - E[1]) > 0.04)) leaf(V(a, E[0] - d * 0.3, ya - 0.06), V(b, E[1] - d * 0.3, yb - 0.06), V(b, cb, yb - 0.06), V(a, ca, ya - 0.06), Q.cope); // (the wall's round corner stands a little inside the cut's own)
      const kept = (s, c) => !lane(s, c) && !(K.decks && deckAt(K, s, c - side * 0.6)), M = K.decks ? 3 : 1;
      const edge = () => { for (let k = 0; k < M; k++) { const u = k / M, v = (k + 1) / M, s0 = a + (b - a) * u, s1 = a + (b - a) * v, c0 = ca + (cb - ca) * u, c1 = ca + (cb - ca) * v; if (kept((s0 + s1) / 2, (c0 + c1) / 2)) rail(s0, c0 - d * 0.2, s1, c1 - d * 0.2, ya + (yb - ya) * u - 0.15, ya + (yb - ya) * v - 0.15, Q.cope); } };
      const wa = K.bank ? table(side < 0 ? K.bank.lo : K.bank.hi, a) : 0, wb = K.bank ? table(side < 0 ? K.bank.lo : K.bank.hi, b) : 0;
      if (wa > 0.5 || wb > 0.5) { // a planted bank: ivy, and dry grass in patches
        const n = 5, m = Math.max(1, Math.round(Math.hypot(b - a, cb - ca) / 2)), P = (u, v) => { const w = Math.max(0.05, wa + (wb - wa) * u) * v, lo = fa + (fb - fa) * u - 0.02, hi = ya + (yb - ya) * u - 0.15; return V(a + (b - a) * u, ca + (cb - ca) * u + d * w, hi + (lo - hi) * v); };
        for (let j = 0; j < m; j++) for (let k = 0; k < n; k++) { sow(side > 0, P(j / m, k / n), P((j + 1) / m, k / n), P((j + 1) / m, (k + 1) / n), P(j / m, (k + 1) / n)); }
        edge();
        return;
      }
      const face = (u0, u1, h0, h1, o, col) => { // a piece of the wall's face: along it 0..1, from h0 to h1 of its height (m from the foot, or from the top under 0)
        const P = (u, h) => { const lo = fa + (fb - fa) * u - 0.3, hi = ya + (yb - ya) * u; return V(a + (b - a) * u, ca + (cb - ca) * u + d * o, h < 0 ? hi + h : Math.min(hi, lo + h)); };
        leaf(P(u0, h0), P(u1, h0), P(u1, h1), P(u0, h1), col);
      };
      const col = on ? C.inner : vary(i, side) < 0.5 ? Q.wall : Q.wall2;
      face(0, 1, 0, 1.1, 0, on ? C.stain : Q.base); face(0, 1, 1.1, -1e-4, 0, col);
      if (cal) { // panels with a joint between them, rust and rain down from the coping, and squares painted over
        face(0, 0.012, 0, -1e-4, 0.015, Q.joint); face(0, 1, -0.45, -1e-4, 0.05, Q.cope);
        for (let q = 0; q < 3; q++) { const u = vary(i * 3 + q, side * 5), h = 1.4 + 3 * vary(q, i * 2 + side); if (u < 0.75) face(u, u + 0.008 + 0.02 * vary(q, i), h, -0.45, 0.02, Q.stain); }
        if (vary(i, side + 9) < 0.3) { const u = 0.5 * vary(i, 4); face(u, u + 0.25 + 0.25 * vary(i, 6), 0.1, 1.5 + vary(i, 8), 0.025, Q.paint); }
      } else if (!on) { // courses of stone, a pilaster at each joint, streaks where water comes down
        const n = Math.floor((Math.min(ya - fa, yb - fb) - 1.1) / 1.3);
        for (let k = 0; k < n; k++) { const h = 1.35 + k * 1.3; face(0, 1, h, h + 0.05, 0.015, C.base); for (let q = 0; q < 3; q++) if (vary(i * 7 + q, k + side) < 0.18) face(q / 3 + 0.01, (q + 1) / 3 - 0.01, h + 0.08, h + 1.2, 0.012, vary(q, i + k) < 0.5 ? C.stain : C.wall2); }
        for (let q = 0; q < 2; q++) { const u = vary(i * 3 + q, side * 5); if (u < 0.6) face(u, u + 0.03 + 0.05 * vary(q, i), 1.1, -0.2, 0.02, C.stain); }
      }
      if (!cal) run(a - 0.35, ca + d * 0.12, a + 0.35, ca + d * 0.12, 0.3, fa - 0.3, ya, fa - 0.3, ya, on ? C.inner : C.wall);
      if (!cal && (on || i % 5 < 3)) for (const [h, r] of [[3.1, 0.13], [3.42, 0.09]]) run(a, ca + d * 0.33, b, cb + d * 0.33, r, fa + h, fa + h + r, fb + h, fb + h + r, C.pipe);
      if (on && i % 2) { const y = (fa + fb) / 2 + 4.1, c = (ca + cb) / 2 + d * 0.25; G.leaf(V(m - 0.7, c, y), V(m + 0.7, c, y), V(m + 0.7, c, y + 0.22), V(m - 0.7, c, y + 0.22), C.lamp); lamps.push([m, y, c + d * 0.4, 3.4, 15]); }
      if (!lane(m, (ca + cb) / 2)) { // the kerb at its foot, a gutter dark with dirt, a drain now and then
        run(a, ca + d * 0.35, b, cb + d * 0.35, 0.7, fa - 0.1, fa + 0.34, fb - 0.1, fb + 0.34, C.bar, Q.cope);
        leaf(V(a, ca + d * 0.7, fa + PAVED + 0.02), V(b, cb + d * 0.7, fb + PAVED + 0.02), V(b, cb + d * 1.1, fb + PAVED + 0.02), V(a, ca + d * 1.1, fa + PAVED + 0.02), Q.base);
        if (i % 4 === 1) leaf(V(m - 0.5, (ca + cb) / 2 + d * 0.75, (fa + fb) / 2 + PAVED + 0.03), V(m + 0.5, (ca + cb) / 2 + d * 0.75, (fa + fb) / 2 + PAVED + 0.03), V(m + 0.5, (ca + cb) / 2 + d * 1.25, (fa + fb) / 2 + PAVED + 0.03), V(m - 0.5, (ca + cb) / 2 + d * 1.25, (fa + fb) / 2 + PAVED + 0.03), C.pipe);
      }
      solid.push([m, (ca + cb) / 2 - d * (lane(m, (ca + cb) / 2) ? 0.6 : 0.25), Math.hypot(b - a, cb - ca) + 0.1, lane(m, (ca + cb) / 2) ? 1.2 : 1.9, K.decks ? Math.min(ya, yb) - (lane(m, (ca + cb) / 2) ? 2 : 0.4) : Math.max(ya, yb) - (lane(m, (ca + cb) / 2) ? 2 : 0), Math.min(fa, fb) - 1, (-Math.atan2(cb - ca, b - a) * 180) / Math.PI]);
      if (!on) edge();
    })();
    if (!on) return;
    // its roof: the slab's underside, a beam across every stretch, and (not under the ground) its top
    const N = 5, at = (k, s, e, f) => { const [p, q] = e ? [L[1], H[1]] : [L[0], H[0]], c = p + ((q - p) * k) / N; return V(s, c, f(K, s, c)); }, ro = (k, s, c) => R.roof(k, s, c), up = (k, s, c) => R.top(k, s, c) - (onCross(K, m) ? 0.1 : 0);
    for (let k = 0; k < N; k++) {
      leaf(at(k, a, 0, ro), at(k, b, 1, ro), at(k + 1, b, 1, ro), at(k + 1, a, 0, ro), C.ceil);
      if (!bore) B.quad(at(k, a, 0, up), at(k, b, 1, up), at(k + 1, b, 1, up), at(k + 1, a, 0, up), C.pave);
    }
    run(m, L[0], m, H[0], 0.55, R.roof(K, m, L[0]) - 0.42, R.roof(K, m, L[0]), R.roof(K, m, H[0]) - 0.42, R.roof(K, m, H[0]), C.beam);
    for (const u of [0.13, 0.38, 0.62, 0.87]) { const c = L[0] + (H[0] - L[0]) * u, y = R.roof(K, m, c) - 0.44; if (i % 2 === 0) G.leaf(V(m - 0.28, c - 0.9, y), V(m + 0.28, c - 0.9, y), V(m + 0.28, c + 0.9, y), V(m - 0.28, c + 0.9, y), C.lamp); }
  });
  // a parapet along an edge over the drop, with a fence on it
  function rail(s0, c0, s1, c1, y0, y1, col, mesh = !cal) {
    if (!mesh) { // (two pipes on the coping)
      const l = Math.hypot(s1 - s0, c1 - c0);
      run(s0, c0, s1, c1, 0.4, y0 - 0.6, y0 + 0.55, y1 - 0.6, y1 + 0.55, col, Q.cope); run(s0, c0, s0 + (s1 - s0) * 0.05, c0 + (c1 - c0) * 0.05, 0.1, y0 + 0.5, y0 + 1.2, y0 + 0.5, y0 + 1.2, C.bar);
      for (const h of [0.82, 1.12]) run(s0, c0, s1, c1, 0.09, y0 + h, y0 + h + 0.09, y1 + h, y1 + h + 0.09, C.bar);
      solid.push([(s0 + s1) / 2, (c0 + c1) / 2, l, 0.4, Math.max(y0, y1) + 1.3, Math.min(y0, y1) - 0.6, (-Math.atan2(c1 - c0, s1 - s0) * 180) / Math.PI]);
      return;
    }
    run(s0, c0, s1, c1, 0.36, y0 - 0.6, y0 + 1, y1 - 0.6, y1 + 1, col, C.cope);
    const l = Math.hypot(s1 - s0, c1 - c0), n = Math.max(1, Math.round(l / 2.4));
    for (let k = 0; k < n; k++) { const u = (k + 0.5) / n, s = s0 + (s1 - s0) * u, c = c0 + (c1 - c0) * u, y = y0 + (y1 - y0) * u; run(s - 0.035, c, s + 0.035, c, 0.07, y + 1, y + 2.25, y + 1, y + 2.25, C.steel); }
    for (const h of [1.18, 1.42, 1.66, 1.9, 2.2]) run(s0, c0, s1, c1, h > 2 ? 0.06 : 0.025, y0 + h, y0 + h + (h > 2 ? 0.06 : 0.025), y1 + h, y1 + h + (h > 2 ? 0.06 : 0.025), C.steel);
    solid.push([(s0 + s1) / 2, (c0 + c1) / 2, l, 0.36, Math.max(y0, y1) + 2.2, Math.min(y0, y1) - 0.6, (-Math.atan2(c1 - c0, s1 - s0) * 180) / Math.PI]);
  }
  // the roofs' ends: a girder of steel under an avenue, a brick-faced beam under a platform, and the parapet over it
  for (const [a, b] of K.cover) for (const [s, d] of [[a, -1], [b, 1]]) {
    const street = onCross(K, s), lo = table(K.lo, s), hi = table(K.hi, s), n = Math.round((hi - lo) / 5), e = s + d * 0.2;
    for (let k = 0; k < n; k++) {
      const p = lo + ((hi - lo) * k) / n, q = lo + ((hi - lo) * (k + 1)) / n, tp = R.top(K, s, p), tq = R.top(K, s, q);
      run(e, p, e, q, 0.4, tp - 1.45, tp + 0.12, tq - 1.45, tq + 0.12, street ? C.steel : C.brick);
      if (street) { for (let j = 0; j < 3; j++) { const c = p + ((q - p) * (j + 0.5)) / 3; box(s + d * 0.38 - 0.06, s + d * 0.38 + 0.06, c - 0.05, c + 0.05, tp - 1.4, tp + 0.05, C.beam); } run(s + d * 0.42, p, s + d * 0.42, q, 0.3, tp - 1.5, tp - 1.4, tq - 1.5, tq - 1.4, C.beam); }
      if (!lane(s, (p + q) / 2)) rail(s - d * 0.1, p, s - d * 0.1, q, tp, tq, street ? C.cope : C.brick);
    }
  }
  // the streets that cross on bridges of their own: a slab from bank to bank, a beam and a parapet along either side
  const tp = (s, c) => (inCut(K, s, c) ? R.top(K, s, c) : R.view.groundHeight(...fromCut(K, s, c)) ?? R.top(K, s, c)), D2 = K.decks || [];
  for (const D of D2) {
    let P = D.q;
    if (D.p) { const [a, b] = D.p, x = (-(b[1] - a[1]) / D.l) * D.w, y = ((b[0] - a[0]) / D.l) * D.w; P = [[a[0] + x, a[1] + y], [b[0] + x, b[1] + y], [b[0] - x, b[1] - y], [a[0] - x, a[1] - y]]; }
    const len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]), nu = Math.max(1, Math.round(len(P[0], P[1]) / 5)), nv = Math.max(1, Math.round(len(P[1], P[2]) / 6)), mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], at = (u, v) => mix(mix(P[0], P[1], u), mix(P[3], P[2], u), v);
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const E = [at(i / nu, j / nv), at((i + 1) / nu, j / nv), at((i + 1) / nu, (j + 1) / nv), at(i / nu, (j + 1) / nv)];
      if (!E.some(([s, c]) => inCut(K, s, c, 0.5))) continue;
      leaf(...E.map(([s, c]) => V(s, c, tp(s, c) - 0.24)), C.pave); leaf(...E.map(([s, c]) => V(s, c, tp(s, c) - 1)), C.ceil);
      const [mu, mv] = [(i + 0.5) / nu, (j + 0.5) / nv], [ls, lc] = at(mu, mv), ly = tp(ls, lc) - 1.03;
      if (i % 2 === j % 2 && inCut(K, ls, lc, -1) && ly - Math.max(floor(ls), planned(K, ls, lc, true)?.[0] ?? -1e9) > 3.2) { G.leaf(V(ls - 0.7, lc - 0.11, ly), V(ls + 0.7, lc - 0.11, ly), V(ls + 0.7, lc + 0.11, ly), V(ls - 0.7, lc + 0.11, ly), C.lamp); lamps.push([ls, ly, lc, 4.2, 17]); } // (a strip of light on its underside)
      if (D.p && i % 2) { const [p, q] = [at(i / nu, j / nv), at(i / nu, (j + 1) / nv)]; run(p[0], p[1], q[0], q[1], 0.5, tp(...p) - 1.4, tp(...p) - 1, tp(...q) - 1.4, tp(...q) - 1, C.beam); }
    }
    for (let e = 0; e < 4; e++) {
      if (D.p && e % 2) continue;
      const a = P[e], b = P[(e + 1) % 4], l = len(a, b), n = Math.max(1, Math.round(l / 3)), m = at(0.5, 0.5), nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l, w = Math.sign((m[0] - a[0]) * nx + (m[1] - a[1]) * ny);
      for (let k = 0; k < n; k++) {
        const p = mix(a, b, k / n), q = mix(a, b, (k + 1) / n), [s, c] = mix(p, q, 0.5), os = s - nx * w * 0.7, oc = c - ny * w * 0.7;
        const on = inCut(K, os, oc);
        if (deckAt(K, os, oc) || !(on || [p, q].some((v) => inCut(K, v[0] - nx * w * 0.7, v[1] - ny * w * 0.7, 0.8)))) continue;
        const yp = tp(...p), yq = tp(...q);
        if (!on) { run(p[0], p[1], q[0], q[1], 0.45, yp - 1.45, yp + 0.02, yq - 1.45, yq + 0.02, Q.wall, Q.cope); continue; } // (its last length goes on into the wall)
        run(p[0], p[1], q[0], q[1], 0.45, yp - 1.45, yp + 0.12, yq - 1.45, yq + 0.12, Q.wall, Q.cope);
        if (D.p && !lane(s, c)) { // its pavement, in slabs
          const o = D.w - D.road - 0.1, I = (e, t) => [e[0] + nx * w * t, e[1] + ny * w * t], [a0, b0, a1, b1] = [I(p, 0), I(q, 0), I(p, o), I(q, o)], h = LIFT + 0.02;
          leaf(V(...a0, tp(...a0) + h), V(...b0, tp(...b0) + h), V(...b1, tp(...b1) + h), V(...a1, tp(...a1) + h), k % 2 ? Q.slab : Q.slab2);
          run(...a1, ...b1, 0.18, tp(...a1) - 0.2, tp(...a1) + h + 0.03, tp(...b1) - 0.2, tp(...b1) + h + 0.03, Q.cope);
        }
        if (!lane(s, c)) rail(p[0] + nx * w * 0.1, p[1] + ny * w * 0.1, q[0] + nx * w * 0.1, q[1] + ny * w * 0.1, yp, yq, Q.cope, !!D.p);
      }
    }
  }
  for (const [s0, s1, c0, c1] of K.green || []) for (let s = s0; s < s1; s += 3) for (let c = c0; c < c1; c += 3) {
    if (![[0, 0], [3, 0], [0, 3], [3, 3]].every(([p, q]) => inCut(K, s + p, c + q)) || deckAt(K, s + 1.5, c + 1.5)) continue;
    sow(false, V(s, c, floor(s) + 0.14), V(s + 3, c, floor(s + 3) + 0.14), V(s + 3, c + 3, floor(s + 3) + 0.14), V(s, c + 3, floor(s) + 0.14));
  }
  for (const W of K.walls || []) for (let i = 1; i < W.length; i++) {
    const a = W[i - 1], b = W[i], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6));
    for (let k = 0; k < n; k++) { const p = [0, 1].map((j) => a[j] + ((b[j] - a[j]) * k) / n), q = [0, 1].map((j) => a[j] + ((b[j] - a[j]) * (k + 1)) / n), lo = Math.min(floor(p[0]), floor(q[0])) - 0.3; run(p[0], p[1], q[0], q[1], 0.5, lo, tp(...p) - 0.9, lo, tp(...q) - 0.9, k % 2 ? Q.wall : Q.wall2, Q.wall, true); }
  }
  // the barriers between the carriageways, and the columns that carry the roofs
  for (const W of K.bars) for (let i = 1; i < W.p.length; i++) {
    const [s0, c0] = W.p[i - 1], [s1, c1] = W.p[i], n = Math.max(1, Math.round((s1 - s0) / 7.5)), c = (u) => c0 + (c1 - c0) * u;
    for (let k = 0; k < n; k++) {
      const u = k / n, v = (k + 1) / n, a = s0 + (s1 - s0) * u, b = s0 + (s1 - s0) * v, [fa, fb] = [[a, u], [b, v]].map(([s, t]) => { if (!W.up) return floor(s); const y = [-5.5, 5.5].map((o) => planned(K, s, c(t) + o, false)?.[0]).filter((q) => q != null); return y.length ? Math.max(...y) : floor(s); });
      run(a, c(u), b, c(v), 0.6, fa - 0.1, fa + 0.3, fb - 0.1, fb + 0.3, C.bar); run(a, c(u), b, c(v), 0.3, fa + 0.3, fa + 0.92, fb + 0.3, fb + 0.92, C.bar, C.bar, true);
      if (W.masts && Math.floor(a / W.masts) !== Math.floor((a - (s1 - s0) / n) / W.masts) && !covered(K, a, c(u)) && !covered(K, a - 6, c(u)) && !covered(K, a + 6, c(u)) && !K.ways.some((O) => O.link && O.p.some((q, i) => { if (!i) return false; const e = O.p[i - 1], x = q[0] - e[0], z = q[1] - e[1], t = Math.max(0, Math.min(1, ((a - e[0]) * x + (c(u) - e[1]) * z) / (x * x + z * z))); return Math.hypot(e[0] + x * t - a, e[1] + z * t - c(u)) < 4.6; }))) { // (nor up through a slip road over it)
        // a mast with two arms
        const q = c(u), top = fa + 10.5;
        box(a - 0.2, a + 0.2, q - 0.2, q + 0.2, fa + 0.3, fa + 1.5, C.bar); box(a - 0.1, a + 0.1, q - 0.1, q + 0.1, fa + 1.5, top, C.mast);
        for (const e of [-1, 1]) { run(a, q, a, q + e * 2.6, 0.1, top - 0.1, top, top + 0.35, top + 0.45, C.mast); box(a - 0.16, a + 0.16, Math.min(q + e * 2.4, q + e * 3.2), Math.max(q + e * 2.4, q + e * 3.2), top + 0.3, top + 0.44, C.mast);
          // (its glass: a shallow bowl, so it is seen lit from along the road)
          const P = [[a - 0.14, q + e * 2.45], [a + 0.14, q + e * 2.45], [a + 0.14, q + e * 3.15], [a - 0.14, q + e * 3.15]];
          N.leaf(...P.map((p) => V(...p, top + 0.18)), C.lamp);
          for (let j = 0; j < 4; j++) { const p = P[j], r = P[(j + 1) % 4]; N.leaf(V(...p, top + 0.18), V(...r, top + 0.18), V(...r, top + 0.3), V(...p, top + 0.3), C.lamp); }
          lamps.push([a, top + 0.2, q + e * 2.8, 10.5, 40]);
        }
      }
      if (W.bare || !covered(K, a + 0.4, c(u))) continue;
      const y = R.roof(K, a, c(u));
      box(a, a + 1.05, c(u) - 0.36, c(u) + 0.36, fa - 0.2, fa + 2.5, C.bar, C.bar); box(a + 0.03, a + 1.02, c(u) - 0.33, c(u) + 0.33, fa + 2.5, y, C.inner, C.inner);
      solid.push([a + 0.5, c(u), 1.05, 0.72, y, fa - 0.2, 0]);
    }
  }
  gores(R, K, mark, V, box, B, floor);
  if (K.land) { // the paved yards inside a junction's loops, their beds, and the lamps on its ramps
    const g = (s, c) => R.view.groundHeight(...fromCut(K, s, c)) ?? 0, disc = ([s, c, r], up, put) => { const N = 36, M = Math.ceil(r / 5), P = (i, k) => { const a = (i * 2 * Math.PI) / N, x = s + (r * k * Math.cos(a)) / M, z = c + (r * k * Math.sin(a)) / M; return V(x, z, g(x, z) + up); }; for (let i = 0; i < N; i++) { for (let k = 0; k < M; k++) put(P(i, k), P(i + 1, k), P(i + 1, k + 1), P(i, k + 1)); const a = P(i, M), b = P(i + 1, M); run(a[0], -a[2], b[0], -b[2], 0.3, a[1] - 0.5, a[1] + 0.12, b[1] - 0.5, b[1] + 0.12, C.bar); } };
    for (const Y of K.land.yards) { disc(Y.at, 0.12, (a, b, c, d) => road.quad(d, c, b, a, Q.floor)); for (const b of Y.beds) disc(b, 0.24, (a, e, c, d) => sow(false, d, c, e, a)); }
    for (const [s, c, y, t] of K.land.lamps) {
      const x = Math.cos(t * Math.PI / 180), z = Math.sin(t * Math.PI / 180), top = y + 8.6, q = [[1.7, -0.13], [2.4, -0.13], [2.4, 0.13], [1.7, 0.13]].map(([a, b]) => [s + x * a - z * b, c + z * a + x * b]);
      box(s - 0.08, s + 0.08, c - 0.08, c + 0.08, y - 0.6, top, C.mast); run(s, c, s + x * 2.4, c + z * 2.4, 0.1, top - 0.1, top, top + 0.15, top + 0.25, C.mast);
      N.leaf(...q.map((p) => V(...p, top + 0.02)), C.lamp);
    }
  }
  for (const q of K.signs || []) sign(B, N, V, box, q, floor(q.s));
  for (const T of K.towers || []) tower(B, N, V, box, solid, T, (s, c) => R.top(K, s, c));
  return { base: B.geometry(), road: asphalt(road), mark: mark.p.length ? mark.geometry() : null, glow: G.p.length ? G.geometry() : null, night: N.p.length ? N.geometry() : null, pool: pools(R, K, lamps, lane, wallAt, bottom), solid };
}

// the floor's mesh in the roads' own material (osmWorker.js: no paint on it, aRd's third number)
function asphalt(b) {
  const g = b.geometry(), n = b.p.length / 3, of = (k, f) => { const a = new Float32Array(n * k); for (let i = 0; i < n; i++) a.set(f(i), i * k); return new THREE.BufferAttribute(a, k); };
  g.setAttribute('uv', of(2, (i) => [0.5, (b.p[i * 3] + b.p[i * 3 + 2]) * 0.7071])); g.setAttribute('aRd', of(4, () => [0, 8, 4, 13])); g.setAttribute('aJn', of(2, () => [0, 0])); g.setAttribute('aKind', of(1, () => [0])); g.setAttribute('aMg', of(2, () => [0, 0]));
  return g;
}

// WHERE A SLIP ROAD PARTS from the lanes: the wedge between the two hatched from where their edges part, and a row of
// sand barrels where a wall or the ramp's own rise begins
function gores(R, K, mark, V, box, B, floor) {
  const hm = K.half, hl = K.half * 0.55, W3 = [1, 1, 1];
  const near = (P, s, c) => { let b = null; for (let i = 1; i < P.length; i++) { const p = P[i - 1], q = P[i], ex = q[0] - p[0], ez = q[1] - p[1], l = Math.hypot(ex, ez), u = Math.max(0, Math.min(1, ((s - p[0]) * ex + (c - p[1]) * ez) / (l * l))), d = Math.hypot(p[0] + ex * u - s, p[1] + ez * u - c); if (!b || d < b.d) b = { d, s: p[0] + ex * u, c: p[1] + ez * u, end: (i === 1 && u === 0) || (i === P.length - 1 && u === 1) }; } return b; };
  for (const W of K.ways) {
    if (!W.link) continue;
    const len = W.at[W.at.length - 1], at = (d) => { let k = 1; while (k < W.at.length - 1 && W.at[k] < d) k++; const u = (d - W.at[k - 1]) / (W.at[k] - W.at[k - 1] || 1), a = W.p[k - 1], b = W.p[k]; return [0, 1, 2].map((j) => a[j] + (b[j] - a[j]) * u); };
    for (const M of K.mains || []) for (const dir of [1, -1]) { // (from its start, and from its end back)
      let row = null, nose = null, was = null;
      for (let d = 0; d <= Math.min(len, 160); d += 1) {
        const q = at(dir > 0 ? d : len - d), n = near(M, q[0], q[1]);
        if (n.end || !inCut(K, q[0], q[1]) || q[2] > floor(q[0]) + 0.45) { if (was) nose = was; break; }
        const gap = n.d - hm - hl, x = (q[0] - n.s) / n.d, y = (q[1] - n.c) / n.d;
        if (gap < 0.25) { if (d > 60 && !row) break; continue; }
        const A = [n.s + x * (hm - 0.15), n.c + y * (hm - 0.15)], Z = [q[0] - x * (hl - 0.15), q[1] - y * (hl - 0.15)];
        row ||= []; row.push([A, Z, gap]); was = [A, Z, gap];
        if (gap > 4.2) { nose = was; break; }
        // (nothing of it under a wall between them)
        if ((K.walls || []).some((T) => near(T, (A[0] + Z[0]) / 2, (A[1] + Z[1]) / 2).d < 3)) { nose = was; break; }
      }
      if (!row || row.length < 3) continue;
      const y = (p) => floor(p[0]) + LIFT + 0.02, put = (P) => mark.quad(...P.map((p) => V(p[0], p[1], y(p))), W3), mix = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
      const line = (e) => { for (let i = 1; i < row.length; i++) { const p = row[i - 1], q = row[i], w = [0.18 / (p[2] + 0.3), 0.18 / (q[2] + 0.3)], f = e ? [mix(p[1], p[0], 0), mix(q[1], q[0], 0), mix(q[1], q[0], w[1]), mix(p[1], p[0], w[0])] : [mix(p[0], p[1], 0), mix(q[0], q[1], 0), mix(q[0], q[1], w[1]), mix(p[0], p[1], w[0])]; put(f); } };
      line(0); line(1);
      for (let i = 3; i < row.length - 1; i += 4) { const k = Math.min(row.length - 1, i + 2), m = Math.max(0, i - 1); put([row[m][0], row[i][0], row[k][1], row[Math.max(0, k - 1)][1]]); }
      // the edge line on its far side, whole (the road's own is dashed where two part), and the taper to it from the lanes'
      const out = [], sgn = (d, q) => { const e = at(Math.max(0, Math.min(len, d + 1))), b = at(Math.max(0, Math.min(len, d - 1))), h = Math.hypot(e[0] - b[0], e[1] - b[1]) || 1, n = near(M, q[0], q[1]), nx = -(e[1] - b[1]) / h, ny = (e[0] - b[0]) / h; return (q[0] - n.s) * nx + (q[1] - n.c) * ny > 0 ? [nx, ny] : [-nx, -ny]; };
      let N = null;
      for (let d = 0; d <= Math.min(len, 70); d += 2) { const g = dir > 0 ? d : len - d, q = at(g), v = sgn(g, q); if (N && v[0] * N[0] + v[1] * N[1] < 0) { v[0] = -v[0]; v[1] = -v[1]; } N = v; if (!inCut(K, q[0], q[1]) || q[2] > floor(q[0]) + 0.45) break; out.push([q[0] + v[0] * (hl - 0.3), q[1] + v[1] * (hl - 0.3)]); }
      if (out.length > 4) {
        const o = out[0], n = near(M, o[0], o[1]), w = Math.hypot(o[0] - n.s, o[1] - n.c), lead = [];
        if (w > hm + 0.5) { const t = [(o[0] - out[3][0]) / 6, (o[1] - out[3][1]) / 6]; for (let i = 1; i <= 15; i++) { const u = i / 15, p = [o[0] + t[0] * i * 2.4, o[1] + t[1] * i * 2.4], m = near(M, p[0], p[1]), r = w + (hm - 0.3 - w) * u * u * (3 - 2 * u), f = Math.hypot(p[0] - m.s, p[1] - m.c) || 1; lead.unshift([m.s + ((p[0] - m.s) / f) * r, m.c + ((p[1] - m.c) / f) * r]); } }
        const all = [...lead, ...out], clear = (p) => inCut(K, p[0], p[1], -0.6) && !K.ways.some((O) => O !== W && O.link && near(O.p, p[0], p[1]).d < hl - 0.6) && !(K.mains || []).some((O) => near(O, p[0], p[1]).d < hm - 0.6);
        for (let i = 1; i < all.length; i++) { const p = all[i - 1], q = all[i], h = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, x = (-(q[1] - p[1]) / h) * 0.09, z = ((q[0] - p[0]) / h) * 0.09; if (clear(p) && clear(q)) put([[p[0] - x, p[1] - z], [q[0] - x, q[1] - z], [q[0] + x, q[1] + z], [p[0] + x, p[1] + z]]); }
      }
      if (!nose || nose[2] < 1.2) continue;
      const [A, Z, g] = nose, c = mix(A, Z, 0.5), l = row.length > 3 ? row[row.length - 3] : row[0], b0 = mix(l[0], l[1], 0.5), h = Math.hypot(c[0] - b0[0], c[1] - b0[1]) || 1, t = [(c[0] - b0[0]) / h, (c[1] - b0[1]) / h];
      for (let r = 0; r < 4; r++) for (const o of r < 2 || g < 2.4 ? [0] : [-0.55, 0.55]) barrel(B, V, c[0] - t[0] * (3 - r) - t[1] * o, c[1] - t[1] * (3 - r) + t[0] * o, y(c) - 0.03);
    }
  }
}
function barrel(B, V, s, c, y) {
  const N = 10, P = (i, r, h) => V(s + r * Math.cos((i * 2 * Math.PI) / N), c + r * Math.sin((i * 2 * Math.PI) / N), y + h);
  for (let i = 0; i < N; i++) { B.leaf(P(i, 0.42, 0), P(i + 1, 0.42, 0), P(i + 1, 0.46, 0.85), P(i, 0.46, 0.85), C.barrel); B.leaf(P(i, 0.48, 0.85), P(i + 1, 0.48, 0.85), P(i + 1, 0.44, 0.97), P(i, 0.44, 0.97), C.bar); B.leaf(P(i, 0.44, 0.97), P(i + 1, 0.44, 0.97), P(0, 0, 1), P(0, 0, 1), C.bar); }
}

// THE LAMPS' LIGHT, AT NIGHT: one sheet that lies on the floor, the banks, the walls and the barriers, as bright at each
// corner as the lamps make it there (by the distance and the angle; as the expressway's glow in Shibuya: expressway.js).
// It costs one draw and no light. lamps: [s, y, c, how high it hangs, how far it reaches]
function pools(R, K, lamps, lane, face, bottom) {
  const pos = [], col = [], idx = [], G = 40, near = new Map(), floor = (s) => table(K.floor, s);
  for (const l of lamps) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = (Math.floor(l[0] / G) + a) * 4096 + Math.floor(l[2] / G) + b; (near.get(k) || near.set(k, []).get(k)).push(l); }
  const lit = (s, y, c, ns, ny, nc) => { let t = 0; for (const l of near.get(Math.floor(s / G) * 4096 + Math.floor(c / G)) || []) { const a = l[0] - s, h = l[1] - y, b = l[2] - c, r = Math.hypot(a, h, b); if (r > l[4] || h < 0) continue; const f = (a * ns + h * ny + b * nc) / r; if (f > 0) t += f * Math.min(1, l[3] / r) ** 2 * (1 - (r / l[4]) ** 4); } return t; };
  // P: rows of corners [s, y, c] or null, n: the way they face, k: how strongly it shows
  const sheet = (P, n, k, flat) => {
    const m = P[0].length, at = P.map((row, i) => row.map((p, j) => { if (!p) return null; const t = P[i - 1]?.[j] === 0 || P[i + 1]?.[j] === 0 || row[j - 1] === 0 || row[j + 1] === 0 ? 0 : (flat ? Math.max(0, Math.min(1, (p[1] - floor(p[0]) - 5) / -2)) : 1) * Math.min(1, lit(...p, ...n) ** 1.15 * k); return [p, t, -1]; }));
    const put = (q) => { if (q[2] < 0) { q[2] = pos.length / 3; pos.push(q[0][0], q[0][1], -q[0][2]); col.push(1, 1, 1, q[1]); } return q[2]; };
    for (let i = 0; i + 1 < at.length; i++) for (let j = 0; j + 1 < m; j++) {
      const Q = [at[i][j], at[i][j + 1], at[i + 1][j + 1], at[i + 1][j]];
      if (Q.some((q) => !q) || Q[0][1] + Q[1][1] + Q[2][1] + Q[3][1] < 0.02 || (flat && Math.max(...Q.map((q) => q[0][1])) - Math.min(...Q.map((q) => q[0][1])) > flat)) continue;
      const [a, b, c, d] = Q.map(put); idx.push(a, b, c, a, c, d);
    }
  };
  const DS = 4, n = Math.ceil((K.s1 - K.s0) / DS), rows = [];
  for (let i = 0; i <= n; i++) {
    const s = Math.max(K.s0 + 0.1, Math.min(K.s1 - 0.1, K.s0 + i * DS)), a = table(K.lo, s) + 0.05, b = table(K.hi, s) - 0.05, row = [];
    // (on a grid of its own across, so a wall that opens out doesn't shear it; its two ends at the walls)
    for (let c = Math.floor(-130 / 2.2) * 2.2; c < 140; c += 2.2) {
      const q = Math.max(a, Math.min(b, c));
      if (Math.abs(q - c) > 2.2) { row.push(null); continue; }
      const w = planned(K, s, q, true, undefined);
      if (w?.[2] && w[1] > 0.02 && w[1] < 0.98) { row.push(0); continue; } // (0: it fades out towards there)
      const bed = banked(K, s, q) > 0.01 ? R.bed(K, s, q) + 0.03 : bottom(s, q, true) + LIFT; let y = w?.[2] && w[1] > 0.5 ? w[0] + LIFT : bed;
      for (const e of [-2.2, 2.2]) { const o = planned(K, s, q + e, true, undefined); if (o?.[2] && o[1] > 0.5 && o[0] + LIFT > y && o[0] + LIFT - y < 1.5) y = o[0] + LIFT; } // (over a slip road's edge as well, which cut through it in dark triangles)
      row.push([s, (bed - y > 0 && bed - y < 1.5 ? bed : y) + 0.05, q]); // (a slip road beside the lanes, a little lower: the lanes' own height)
    }
    rows.push(row);
  }
  sheet(rows, [0, 1, 0], 1, 2);
  for (const side of [-1, 1]) for (let i = 0; i < n; i++) {
    const P = [i, i + 1].map((k) => { const s = Math.max(K.s0 + 0.1, Math.min(K.s1 - 0.1, K.s0 + k * DS)), c = face(side, s), y = covered(K, s, c) ? R.roof(K, s, c) : R.edge(K, s, side) - 0.3; return { s, c, y }; }), m = (P[0].s + P[1].s) / 2, c = (P[0].c + P[1].c) / 2;
    if (Math.abs(P[0].c - P[1].c) > 12 || lane(m, c) || (K.bank && table(side < 0 ? K.bank.lo : K.bank.hi, m) > 0.5) || P.some((p) => p.y < floor(p.s) + 0.8)) continue;
    const l = Math.hypot(P[1].s - P[0].s, P[1].c - P[0].c), ns = (side * (P[1].c - P[0].c)) / l, nc = (-side * (P[1].s - P[0].s)) / l;
    sheet(P.map((p) => [0, 0.2, 0.4, 0.7, 1].map((u) => { const f = floor(p.s) + 0.3; return [p.s + ns * 0.08, f + (p.y - f) * u, p.c + nc * 0.08]; })), [ns, 0, nc], 1.8);
  }
  for (const W of K.bars) if (!W.up) for (let i = 1; i < W.p.length; i++) {
    const [s0, c0] = W.p[i - 1], [s1, c1] = W.p[i], l = Math.hypot(s1 - s0, c1 - c0), k = Math.max(1, Math.round(l / DS));
    for (const e of [-1, 1]) { const ns = (-e * (c1 - c0)) / l, nc = (e * (s1 - s0)) / l; sheet(Array.from({ length: k + 1 }, (_, j) => { const s = s0 + ((s1 - s0) * j) / k, c = c0 + ((c1 - c0) * j) / k; return [0.31, 0.9].map((h) => [s + ns * 0.17, floor(s) + h, c + nc * 0.17]); }), [ns, 0, nc], 1.8); }
  }
  if (!idx.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx);
  return g;
}

// the green signs over the lanes, their words cut out of the board run by run
function sign(B, N, V, box, Q, y) {
  const lo = y + 5.6, d = -Q.way, n = Q.text.length, w = (Q.c[1] - Q.c[0]) / n, W = 200, H = 100, cv = document.createElement('canvas'), x = cv.getContext('2d', { willReadFrequently: true });
  for (const c of Q.c) box(Q.s - 0.2, Q.s + 0.2, c - 0.2, c + 0.2, y - 0.2, lo + 2.6, C.steel);
  for (const h of [0.5, 2.2]) box(Q.s - 0.12, Q.s + 0.12, Q.c[0], Q.c[1], lo + h, lo + h + 0.2, C.steel);
  cv.width = W; cv.height = H;
  Q.text.forEach(([shield, big, small], k) => {
    const c0 = Q.c[0] + w * k + w * 0.12, c1 = Q.c[0] + w * (k + 1) - w * 0.12, s = Q.s + d * 0.25;
    box(Q.s + d * 0.13 - 0.06, Q.s + d * 0.13 + 0.06, c0, c1, lo, lo + 3.2, C.green);
    x.fillStyle = '#000'; x.fillRect(0, 0, W, H); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.strokeStyle = '#fff'; x.lineWidth = 2; x.strokeRect(3, 3, W - 6, H - 6);
    const fit = (t, px, cx, cy, wd) => { x.font = `700 ${px}px "Arial Narrow", Arial, sans-serif`; x.fillText(t, cx, cy, wd); };
    fit(shield, shield.length > 3 ? 26 : 34, W / 2, 24, 90); fit(big, 30, W / 2, 55, W - 20); fit(small, 19, W / 2, 82, W - 24);
    const px = x.getImageData(0, 0, W, H).data, on = (i, j) => i < W && px[(j * W + i) * 4] > 120;
    N.leaf(V(s - d * 0.02, c0, lo), V(s - d * 0.02, c1, lo), V(s - d * 0.02, c1, lo + 3.2), V(s - d * 0.02, c0, lo + 3.2), C.board); // (lit from below at night)
    // (read from the lanes: left to right is from low to high c for one who drives the way s falls)
    const at = (i, j) => V(s, d < 0 ? c1 - ((c1 - c0) * i) / W : c0 + ((c1 - c0) * i) / W, lo + 3.2 * (1 - j / H));
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { if (!on(i, j)) continue; let e = i; while (on(e, j)) e++; B.leaf(at(i, j + 1), at(e, j + 1), at(e, j), at(i, j), C.white); N.leaf(at(i, j + 1), at(e, j + 1), at(e, j), at(i, j), C.glint); i = e; }
  });
}

// one of the Bridge Apartments: thirty-two floors of pale panels on a platform, a grid of thin ribs with narrow windows on
// its long faces, balconies one over the other at its corners, and the lift house on its roof
function tower(B, dim, V, box, solid, T, top) {
  const [p0, p1] = T.s, [q0, q1] = T.c, foot = top(T.at[0], T.at[1]), POD = 4.6;
  // (one side of each face is enough, the one away from the tower's middle)
  const mid = V(T.at[0], T.at[1], 0), out = (bin, p, q, r, u, col) => {
    const ax = q[0] - p[0], ay = q[1] - p[1], az = q[2] - p[2], bx = r[0] - p[0], by = r[1] - p[1], bz = r[2] - p[2];
    if ((ay * bz - az * by) * (p[0] - mid[0]) + (ax * by - ay * bx) * (p[2] - mid[2]) > 0) bin.quad(p, q, r, u, col); else bin.quad(u, r, q, p, col);
  };
  // the platform's low front, with doors and a few shop windows to the streets either side
  const pod = [p0 + 1.6, p1 - 1.6, q0 + 2.4, q1 - 2.4], base = Math.min(top(p0, q0), top(p1, q0), top(p0, q1), top(p1, q1)) - 0.4, roof = foot + POD;
  box(pod[0], pod[1], pod[2], pod[3], base, roof, C.brick, C.pave, true);
  box(pod[0] - 0.15, pod[1] + 0.15, pod[2] - 0.15, pod[3] + 0.15, roof - 0.5, roof + 0.35, C.cope);
  for (const [axis, at, d] of [[0, pod[2], -1], [0, pod[3], 1], [1, pod[0], -1], [1, pod[1], 1]]) {
    const u0 = axis ? pod[2] : pod[0], u1 = axis ? pod[3] : pod[1], n = Math.floor((u1 - u0 - 2) / 3.4), P = (u, o, y) => (axis ? V(at + d * o, u, y) : V(u, at + d * o, y));
    for (let k = 0; k < n; k++) {
      const a = u0 + 1 + ((u1 - u0 - 2) * k) / n + 0.3, b = u0 + 1 + ((u1 - u0 - 2) * (k + 1)) / n - 0.3, g = axis ? top(at, (a + b) / 2) : top((a + b) / 2, at), door = k % 4 === 1, y0 = g + (door ? 0.1 : 0.8), y1 = roof - 0.95, lit = vary(k, at) < 0.35;
      out(B, P(a - 0.1, 0.05, y0 - 0.1), P(b + 0.1, 0.05, y0 - 0.1), P(b + 0.1, 0.05, y1 + 0.1), P(a - 0.1, 0.05, y1 + 0.1), C.frame);
      for (const [bin, o, col] of lit ? [[B, 0.09, C.glass2], [dim, 0.105, C.lit]] : [[B, 0.09, C.glass2]]) out(bin, P(a, o, y0), P(b, o, y0), P(b, o, y1), P(a, o, y1), col);
      out(B, P((a + b) / 2 - 0.05, 0.12, y0), P((a + b) / 2 + 0.05, 0.12, y0), P((a + b) / 2 + 0.05, 0.12, y1), P((a + b) / 2 - 0.05, 0.12, y1), C.frame);
    }
  }
  const [s, c] = T.at, X = 10.5, Z = 22, N = 32, y0 = roof, h = (foot + T.h - 4.5 - y0) / N, y1 = y0 + N * h;
  box(s - X, s + X, c - Z, c + Z, y0 - 0.5, y1, C.tower, C.pave);
  solid.push([s, c, X * 2 + 0.7, Z * 2 + 0.7, y1, y0 - 0.5, 0]);
  box(s - X - 0.3, s + X + 0.3, c - Z - 0.3, c + Z + 0.3, y1 - 0.25, y1 + 1.1, C.rib, C.pave);
  const BAL = 4.6, bays = 10, bw = (Z * 2 - BAL * 2) / bays;
  const pane = (P, a, b, lo, hi, seed) => { // a window: its frame, two panes, some with the blind half down, some lit
    const r = vary(seed, a * 3 + 7), lit = r < 0.13, blind = r > 0.6 ? 0.25 + 0.5 * vary(seed + 3, b) : 0;
    out(B, P(a, 0.03, lo), P(b, 0.03, lo), P(b, 0.03, hi), P(a, 0.03, hi), C.frame);
    const m = (a + b) / 2, g = vary(seed, b) < 0.5 ? C.glass : C.glass2;
    for (const [p, q] of [[a + 0.07, m - 0.04], [m + 0.04, b - 0.07]]) {
      const cut = hi - 0.07 - (hi - lo) * blind;
      for (const [bin, o, col] of lit ? [[B, 0.06, g], [dim, 0.075, C.lit]] : [[B, 0.06, g]]) out(bin, P(p, o, lo + 0.07), P(q, o, lo + 0.07), P(q, o, cut), P(p, o, cut), col);
      if (blind) out(B, P(p, 0.06, cut), P(q, 0.06, cut), P(q, 0.06, hi - 0.07), P(p, 0.06, hi - 0.07), C.blind);
    }
  };
  for (const d of [-1, 1]) { // the long faces
    const P = (u, o, y) => V(s + d * (X + o), c + u, y);
    for (let k = 0; k <= bays; k++) for (const e of k < bays ? [0, 0.5] : [0]) { const u = -Z + BAL + (k + e) * bw, w = e ? 0.1 : 0.2; box(s + d * X - (d < 0 ? 0.42 : 0), s + d * X + (d < 0 ? 0 : 0.42), c + u - w, c + u + w, y0, y1 + 0.4, C.rib); }
    for (let f = 0; f < N; f++) {
      const y = y0 + f * h;
      out(B, P(-Z + BAL, 0.16, y - 0.18), P(Z - BAL, 0.16, y - 0.18), P(Z - BAL, 0.16, y + 0.2), P(-Z + BAL, 0.16, y + 0.2), C.slab);
      out(B, P(-Z + BAL, 0.02, y + 0.2), P(Z - BAL, 0.02, y + 0.2), P(Z - BAL, 0.02, y + 0.92), P(-Z + BAL, 0.02, y + 0.92), f % 2 ? C.tower : C.tower2);
      for (let k = 0; k < bays * 2; k++) { const u = -Z + BAL + (k * bw) / 2; pane(P, u + 0.27, u + bw / 2 - 0.22, y + 0.95, y + h - 0.32, f * 41 + k + d * 5); }
    }
  }
  for (const e of [-1, 1]) { // the short faces: windows in the middle
    const P = (u, o, y) => V(s + u, c + e * (Z + o), y);
    for (let f = 0; f < N; f++) {
      const y = y0 + f * h;
      out(B, P(-X, 0.05, y - 0.12), P(X, 0.05, y - 0.12), P(X, 0.05, y + 0.12), P(-X, 0.05, y + 0.12), C.slab);
      for (const u of [-3.4, 0.6]) pane(P, u, u + 2.8, y + 0.95, y + h - 0.35, f * 17 + u + e);
    }
    for (const u of [-5.2, 0, 5.2]) box(s + u - 0.18, s + u + 0.18, c + e * Z - (e < 0 ? 0.3 : 0), c + e * Z + (e < 0 ? 0 : 0.3), y0, y1 + 0.4, C.rib);
  }
  for (const d of [-1, 1]) for (const e of [-1, 1]) for (let f = 0; f < N; f++) { // the balconies, round each corner
    const y = y0 + f * h, far = 1.35, sa = s + d * (X - 4.6), sb = s + d * (X + far), ca = c + e * (Z - BAL + 0.35), cb = c + e * (Z + far), O = (p, q) => [Math.min(p, q), Math.max(p, q)];
    const [a0, a1] = O(sa, sb), [b0, b1] = O(ca, cb), [w0, w1] = O(s + d * X, sb), [z0, z1] = O(c + e * Z, cb);
    box(w0, w1, b0, b1, y - 0.14, y + 0.06, C.slab); box(a0, a1, z0, z1, y - 0.14, y + 0.06, C.slab);
    const [r0, r1] = O(sb - d * 0.08, sb), [t0, t1] = O(cb - e * 0.08, cb);
    box(r0, r1, b0, b1, y + 0.06, y + 1.08, C.rail, C.frame); box(a0, a1, t0, t1, y + 0.06, y + 1.08, C.rail, C.frame);
    // (the dark doors behind them)
    const P = (u, o, v) => V(s + d * (X + 0.03 + o), c + e * (Z - u), v), Q = (u, o, v) => V(s + d * (X - u), c + e * (Z + 0.03), v), lit = vary(f, d * 3 + e) < 0.16;
    for (const [bin, o, col] of lit ? [[B, 0, C.glass], [dim, 0.015, C.lit]] : [[B, 0, C.glass]]) out(bin, P(0.6, o, y + 0.1), P(3.4, o, y + 0.1), P(3.4, o, y + h - 0.35), P(0.6, o, y + h - 0.35), col);
    out(B, Q(0.6, 0, y + 0.1), Q(3.4, 0, y + 0.1), Q(3.4, 0, y + h - 0.35), Q(0.6, 0, y + h - 0.35), C.glass2);
  }
  box(s - 5, s + 5, c - 7, c + 7, y1, y1 + 4.6, C.tower2, C.pave); box(s - 2.6, s + 2.6, c + 8.5, c + 12, y1, y1 + 2.8, C.tower, C.pave);
}
