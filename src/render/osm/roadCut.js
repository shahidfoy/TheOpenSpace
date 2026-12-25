import * as THREE from 'three';
import { CUTS, toCut, fromCut, cutOfTile, inCut, inBore, covered, onCross, planned, table } from '../../data/cuts.js';
import { Bin, vary } from './overRoad.js';

// A HIGHWAY IN ITS CUT (data/cuts.js): the ground opened between two walls, the lanes laid on its floor, the avenues level
// across it, and what stands on its platforms. The terrain leaves the trench out (earthView.js), and feet, tyres and the
// camera go by its floor down there (stand, below).
const LIFT = 0.12, SKIRT = 0.12; // (= ROAD_LIFT, ROAD_SKIRT)
const PIECES = 18; // (the shader's room for them: earthView.js)
const C = { wall: [0.235, 0.205, 0.165], wall2: [0.205, 0.178, 0.142], base: [0.15, 0.131, 0.106], stain: [0.18, 0.157, 0.125], cope: [0.33, 0.31, 0.27], inner: [0.34, 0.33, 0.305], ceil: [0.20, 0.192, 0.176], beam: [0.15, 0.142, 0.13], brick: [0.115, 0.062, 0.042], steel: [0.10, 0.125, 0.12], floor: [0.20, 0.20, 0.205], pave: [0.27, 0.262, 0.245], pipe: [0.11, 0.105, 0.10], bar: [0.36, 0.35, 0.325], lamp: [1, 0.93, 0.78],
  tower: [0.52, 0.50, 0.455], tower2: [0.47, 0.452, 0.41], rib: [0.60, 0.58, 0.535], slab: [0.55, 0.53, 0.49], rail: [0.37, 0.395, 0.40], glass: [0.035, 0.055, 0.075], glass2: [0.07, 0.10, 0.125], blind: [0.27, 0.262, 0.24], lit: [0.55, 0.42, 0.24], frame: [0.30, 0.30, 0.29], green: [0.008, 0.115, 0.052], white: [0.78, 0.80, 0.78], blue: [0.01, 0.05, 0.22] };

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
    const [K, s, c] = q, f = table(K.floor, s), on = covered(K, s), up = on ? inBore(K, s) ? this.view.groundAtXZ(x, z) : this.top(K, s, c) : null;
    if (on && (hint == null || hint > up - 2.2)) {
      if (inBore(K, s)) return null; // (up on the street, as anywhere)
      const y = this.layer.streetAt(x, z, hint, up + LIFT);
      return y != null && y > up - 0.6 ? Math.max(y, up) : up;
    }
    const y = this.layer.streetAt(x, z, hint, f + LIFT);
    if (y === undefined) return (planned(K, s, c, false)?.[0] ?? f) + LIFT;
    return y != null && y > f ? y : f;
  }
  // down in one, under the street: { y, roof }, or null
  below(x, z, y) {
    const q = this.at(x, z);
    if (!q) return null;
    const [K, s, c] = q, on = covered(K, s), up = inBore(K, s) ? this.view.groundAtXZ(x, z) : this.top(K, s, c);
    if (y > up - (on ? 2.2 : 1.5)) return null;
    return { y: this.stand(x, z, y), roof: on ? this.roof(K, s, c) : null };
  }
  // has the map nothing of its own standing at (lat, lon)? (over the trench and its platforms, but on the avenues)
  bare(lat, lon) {
    for (const K of CUTS) { if (Math.abs(lat - K.lat) > 0.02 || Math.abs(lon - K.lon) > 0.03) continue; const [s, c] = toCut(K, lat, lon); if (inCut(K, s, c, 0.4) && !inBore(K, s) && !onCross(K, s)) return true; }
    return false;
  }
  // is a road's height at the tile's (x, z) this plan's? (nothing else moves it then: osmLayer.js stitch)
  holds(t, S, x, z) { const T = this.of(t, S); if (!T) return false; const [s, c] = T.at(x, z); return !!(planned(T.C, s, c, false) || planned(T.C, s, c, true)); }

  // the tile's roads brought to the plan's heights: the lines (riseY, over the ground's own height) and the drawn road.
  // → what sets the feet of their banks on the floor, once those have been laid on the ground (setAprons)
  lay(t, rd, pos, S) {
    const T = this.of(t, S);
    if (!T) return null;
    const K = T.C, gnd = (x, z) => this.layer.ground(t.x, t.y, x / S, z / S), feet = [], n = pos.length / 3, taken = new Uint8Array(n);
    const lifted = (s, c, g) => (s > K.s0 && s < K.s1 && covered(K, s) && !inBore(K, s) && inCut(K, s, c, 0.5) ? this.top(K, s, c) : g);
    for (const L of rd.lines) {
      if (/rail|transit/.test(L.cls)) continue;
      const P = L.pts, m = P.length / 2;
      if (L.cls !== 'motorway') { // a street over it: level with the ground either side
        for (let i = 0; i < m; i++) {
          const [s, c] = T.at(P[i * 2], P[i * 2 + 1]), flat = onCross(K, s) && Math.abs(c) < 140 && !inBore(K, s);
          if (!flat && !inCut(K, s, c, 0.5)) continue;
          const g = gnd(P[i * 2], P[i * 2 + 1]), y = lifted(s, c, g);
          if (flat ? L.riseY || Math.abs(y - g) > 0.01 : y !== g) (L.riseY ||= new Float32Array(m))[i] = y - g;
        }
        continue;
      }
      const Y = new Float32Array(m), W = new Float32Array(m);
      let any = false;
      for (let i = 0; i < m; i++) {
        const x = P[i * 2], z = P[i * 2 + 1], q = planned(K, ...T.at(x, z), !!L.link), g = gnd(x, z), own = g + (L.riseY?.[i] || 0);
        W[i] = q ? q[1] : 0; Y[i] = q ? own + (q[0] - own) * q[1] : own;
        if (W[i] > 0) { any = true; (L.riseY ||= new Float32Array(m))[i] = Y[i] - g; }
      }
      if (!any) continue;
      for (let v = L.v0, j = 0; v < (L.v1 ?? L.v0); v++) {
        const x = pos[v * 3], z = pos[v * 3 + 2]; let bd = 1e9, h = 0, w = 0;
        for (let i = 0; i + 1 < m; i++) {
          const ax = P[i * 2], az = P[i * 2 + 1], ex = P[i * 2 + 2] - ax, ez = P[i * 2 + 3] - az, u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))), d = (ax + ex * u - x) ** 2 + (az + ez * u - z) ** 2;
          if (d < bd) { bd = d; h = Y[i] + (Y[i + 1] - Y[i]) * u; w = Math.max(W[i], W[i + 1]); j = i; }
        }
        taken[v] = 1;
        if (!w) continue;
        const drop = rd.drop ? rd.drop[v] : 0, foot = drop >= SKIRT && !(rd.rise?.[v] > 0.02);
        if (foot) feet.push([v, h]); else pos[v * 3 + 1] = h + LIFT - drop;
      }
    }
    for (let v = 0; v < n; v++) { // the streets, their pavements and corners; and the corners between the lanes below
      if (taken[v]) continue;
      const x = rd.geo[v * 2] * S, z = rd.geo[v * 2 + 1] * S, [s, c] = T.at(x, z), way = Math.floor(rd.rd[v * 4]) === 0, drop = rd.drop ? rd.drop[v] : 0;
      if (way) { const q = planned(K, s, c, false); if (q && inCut(K, s, c, 2)) pos[v * 3 + 1] = q[0] + LIFT - drop; continue; }
      if (!(onCross(K, s) && Math.abs(c) < 140 && !inBore(K, s)) && !(inCut(K, s, c, 0.5) && covered(K, s) && !inBore(K, s))) continue;
      pos[v * 3 + 1] = lifted(s, c, gnd(x, z)) + LIFT - drop;
    }
    return () => {
      for (const [v, h] of feet) {
        const [s, c] = T.at(pos[v * 3], pos[v * 3 + 2]), base = inCut(K, s, c, 1) ? covered(K, s) && h > this.top(K, s, c) - 1.5 ? this.top(K, s, c) : table(K.floor, s) : gnd(pos[v * 3], pos[v * 3 + 2]);
        pos[v * 3 + 1] = Math.min(h - 0.05, base - 0.15);
      }
    };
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
  const B = new Bin(), G = new Bin(), solid = [], V = (s, c, y) => [s, y, -c];
  const leaf = (a, b, c, d, col, bin = B) => bin.leaf(a, b, c, d, col);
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
  // where it changes: the roofs' ends are cuts of their own
  const ends = K.cover.flat(), marks = [...new Set([K.s0, K.s1, ...ends, ...(K.bore || []), ...K.lo.map((q) => q[0]), ...K.hi.map((q) => q[0])])].sort((a, b) => a - b), S = [];
  for (let i = 1; i < marks.length; i++) { const n = Math.max(1, Math.round((marks[i] - marks[i - 1]) / 6)); for (let k = 0; k < n; k++) S.push([marks[i - 1] + ((marks[i] - marks[i - 1]) * k) / n, marks[i - 1] + ((marks[i] - marks[i - 1]) * (k + 1)) / n]); }
  S.forEach(([a, b], i) => {
    const m = (a + b) / 2, on = covered(K, m), bore = inBore(K, m), fa = floor(a), fb = floor(b), L = [table(K.lo, a), table(K.lo, b)], H = [table(K.hi, a), table(K.hi, b)];
    // the floor beside and between the lanes
    B.quad(V(a, L[0], fa - 0.03), V(b, L[1], fb - 0.03), V(b, H[1], fb - 0.03), V(a, H[0], fa - 0.03), C.floor);
    for (const side of [-1, 1]) {
      const [ca, cb] = side < 0 ? L : H, d = -side, ya = on ? R.roof(K, a, ca) : R.edge(K, a, side) + 0.15, yb = on ? R.roof(K, b, cb) : R.edge(K, b, side) + 0.15;
      if (ya < fa + 0.25 && yb < fb + 0.25) continue; // (the ground has come down to the floor: the cut's end)
      const face = (u0, u1, h0, h1, o, col) => { // a piece of the wall's face: along it 0..1, from h0 to h1 of its height (m from the foot, or from the top under 0)
        const P = (u, h) => { const lo = fa + (fb - fa) * u - 0.3, hi = ya + (yb - ya) * u; return V(a + (b - a) * u, ca + (cb - ca) * u + d * o, h < 0 ? hi + h : Math.min(hi, lo + h)); };
        leaf(P(u0, h0), P(u1, h0), P(u1, h1), P(u0, h1), col);
      };
      const col = on ? C.inner : vary(i, side) < 0.5 ? C.wall : C.wall2;
      face(0, 1, 0, 1.1, 0, on ? C.stain : C.base); face(0, 1, 1.1, -1e-4, 0, col);
      if (!on) { // courses of stone, a pilaster at each joint, streaks where water comes down
        const n = Math.floor((Math.min(ya - fa, yb - fb) - 1.1) / 1.3);
        for (let k = 0; k < n; k++) { const h = 1.35 + k * 1.3; face(0, 1, h, h + 0.05, 0.015, C.base); for (let q = 0; q < 3; q++) if (vary(i * 7 + q, k + side) < 0.18) face(q / 3 + 0.01, (q + 1) / 3 - 0.01, h + 0.08, h + 1.2, 0.012, vary(q, i + k) < 0.5 ? C.stain : C.wall2); }
        for (let q = 0; q < 2; q++) { const u = vary(i * 3 + q, side * 5); if (u < 0.6) face(u, u + 0.03 + 0.05 * vary(q, i), 1.1, -0.2, 0.02, C.stain); }
      }
      run(a - 0.35, ca + d * 0.12, a + 0.35, ca + d * 0.12, 0.3, fa - 0.3, ya, fa - 0.3, ya, on ? C.inner : C.wall);
      if (on || i % 5 < 3) for (const [h, r] of [[3.1, 0.13], [3.42, 0.09]]) run(a, ca + d * 0.33, b, cb + d * 0.33, r, fa + h, fa + h + r, fb + h, fb + h + r, C.pipe);
      if (on && i % 2) { const y = (fa + fb) / 2 + 4.1, c = (ca + cb) / 2 + d * 0.25; G.leaf(V(m - 0.7, c, y), V(m + 0.7, c, y), V(m + 0.7, c, y + 0.22), V(m - 0.7, c, y + 0.22), C.lamp); }
      solid.push([m, (ca + cb) / 2 - d * 0.6, Math.hypot(b - a, cb - ca) + 0.1, 1.2, Math.max(ya, yb), Math.min(fa, fb) - 1, (-Math.atan2(cb - ca, b - a) * 180) / Math.PI]);
      if (!on && !lane(m, (ca + cb) / 2)) rail(a, ca - d * 0.2, b, cb - d * 0.2, ya - 0.15, yb - 0.15, C.cope);
    }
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
  function rail(s0, c0, s1, c1, y0, y1, col) {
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
  // the barriers between the carriageways, and the columns that carry the roofs
  for (const W of K.bars) for (let i = 1; i < W.p.length; i++) {
    const [s0, c0] = W.p[i - 1], [s1, c1] = W.p[i], n = Math.max(1, Math.round((s1 - s0) / 7.5)), c = (u) => c0 + (c1 - c0) * u;
    for (let k = 0; k < n; k++) {
      const u = k / n, v = (k + 1) / n, a = s0 + (s1 - s0) * u, b = s0 + (s1 - s0) * v, fa = floor(a), fb = floor(b);
      run(a, c(u), b, c(v), 0.6, fa - 0.1, fa + 0.3, fb - 0.1, fb + 0.3, C.bar); run(a, c(u), b, c(v), 0.3, fa + 0.3, fa + 0.92, fb + 0.3, fb + 0.92, C.bar, C.bar, true);
      if (W.bare || !covered(K, a + 0.4)) continue;
      const y = R.roof(K, a, c(u));
      box(a, a + 1.05, c(u) - 0.36, c(u) + 0.36, fa - 0.2, fa + 2.5, C.bar, C.bar); box(a + 0.03, a + 1.02, c(u) - 0.33, c(u) + 0.33, fa + 2.5, y, C.inner, C.inner);
      solid.push([a + 0.5, c(u), 1.05, 0.72, y, fa - 0.2, 0]);
    }
  }
  for (const Q of K.signs || []) sign(B, V, box, Q, floor(Q.s));
  for (const T of K.towers || []) tower(B, G, V, box, solid, T, (s, c) => R.top(K, s, c));
  return { base: B.geometry(), glow: G.p.length ? G.geometry() : null, solid };
}

// the green signs over the lanes, their words cut out of the board run by run
function sign(B, V, box, Q, y) {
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
    // (read from the lanes: left to right is from low to high c for one who drives the way s falls)
    const at = (i, j) => V(s, d < 0 ? c1 - ((c1 - c0) * i) / W : c0 + ((c1 - c0) * i) / W, lo + 3.2 * (1 - j / H));
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { if (!on(i, j)) continue; let e = i; while (on(e, j)) e++; B.leaf(at(i, j + 1), at(e, j + 1), at(e, j), at(i, j), C.white); i = e; }
  });
}

// one of the Bridge Apartments: thirty-two floors of pale panels on a platform, a grid of thin ribs with narrow windows on
// its long faces, balconies one over the other at its corners, and the lift house on its roof
function tower(B, G, V, box, solid, T, top) {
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
      out(lit ? G : B, P(a, 0.09, y0), P(b, 0.09, y0), P(b, 0.09, y1), P(a, 0.09, y1), lit ? C.lit : C.glass2);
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
    const m = (a + b) / 2, g = lit ? C.lit : vary(seed, b) < 0.5 ? C.glass : C.glass2;
    for (const [p, q] of [[a + 0.07, m - 0.04], [m + 0.04, b - 0.07]]) {
      const cut = hi - 0.07 - (hi - lo) * blind;
      out(lit ? G : B, P(p, 0.06, lo + 0.07), P(q, 0.06, lo + 0.07), P(q, 0.06, cut), P(p, 0.06, cut), g);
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
    const P = (u, o, v) => V(s + d * (X + 0.03), c + e * (Z - u), v), Q = (u, o, v) => V(s + d * (X - u), c + e * (Z + 0.03), v), lit = vary(f, d * 3 + e) < 0.16, g = lit ? G : B, col = lit ? C.lit : C.glass;
    out(g, P(0.6, 0, y + 0.1), P(3.4, 0, y + 0.1), P(3.4, 0, y + h - 0.35), P(0.6, 0, y + h - 0.35), col);
    out(B, Q(0.6, 0, y + 0.1), Q(3.4, 0, y + 0.1), Q(3.4, 0, y + h - 0.35), Q(0.6, 0, y + h - 0.35), C.glass2);
  }
  box(s - 5, s + 5, c - 7, c + 7, y1, y1 + 4.6, C.tower2, C.pave); box(s - 2.6, s + 2.6, c + 8.5, c + 12, y1, y1 + 2.8, C.tower, C.pave);
}
