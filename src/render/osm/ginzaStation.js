import * as THREE from 'three';
import { StructMesh } from './structMesh.js';
import { nightSign } from './signLight.js';
import { railAt, CUTTING, cutLine, ginzaRail } from '../../data/shibuyaRail.js';

// THE GINZA LINE'S STATION: a tube laid across Meiji-dori on piers, the street running under it. The survey has it as one
// block from the street up, so the converter leaves it out (scripts/plateau/passages-shibuya.mjs) and it is built here, on
// the block's own plan: a pale panelled girder with a dark belly, a band of glass, and a roof of bronze-grey metal
// bands over white ribs shaped like a flattened M. Trains, tracks and platforms inside it are the railway's own
// (railways.js). In the square's frame (metres east, up, south).
const O = [123, 62], D = [0.9477, -0.3192], N = [0.3192, 0.9477]; // the north side's line: a point on it, along it (east), across it (south)
const S0 = -8, S1 = 97, W = 21.4;       // its ends along that line, its width
export const at = (s, o) => [O[0] + D[0] * s + N[0] * o, O[1] + D[1] * s + N[1] * o];
export const along = (x, z) => [(x - O[0]) * D[0] + (z - O[1]) * D[1], (x - O[0]) * N[0] + (z - O[1]) * N[1]];
export const inTube = (x, z) => { const [s, o] = along(x, z); return s > S0 && s < S1 && o > 0 && o < W; };
const rail = (s) => { const [x, z] = at(s, 9); return railAt(x, z, 'subway')?.y ?? 28.8; };
const UNDER = 0.42, THICK = 1.7;         // the deck's top under the rails' heads, and its depth
const SILL = 2.0, HEAD = 4.6;            // the girder's top and the glass's, over the rails
export const WELL = { s: [2, 46], o: [6.2, 16.7] }; // where the platforms' stairs come through the deck
const C = { girder: 0xe4e2da, seam: 0xa9a79f, belly: 0x34373b, roof: [0x8d8379, 0x7d756d, 0x968b7f, 0x857c73], rib: 0xf1f1ee, inner: 0x4a4b4e, glass: 0x8fb0b6, pier: 0xb7b2a6, lamp: 0xfff1d2, cool: 0xdfe8ff, ballast: 0x8c857a, paving: 0xa3a5a8 };
// the roof across, t from one side to the other (0..1): how high over the glass's head
const vault = (t) => 4.6 * Math.pow(Math.sin(Math.PI * t), 0.62) - 0.9 * Math.exp(-(((t - 0.5) / 0.13) ** 2));

export class GinzaStation {
  constructor(ground, mats) {
    this.group = new THREE.Group(); this.group.name = 'ginza-station';
    this.solids = []; this.lights = []; this.decks = [];
    this.ground = ground;
    const B = new StructMesh();
    this.deck(B); this.sides(B); this.roof(B); this.piers(B); this.cutting(B);
    this.group.add(B.mesh(mats.struct, 'ginza-station'), this.sign());
  }
  p(s, o, y) { const [x, z] = at(s, o); return [x, y, z]; }
  deck(B) {
    const cut = [S0, WELL.s[0], ...[8, 14, 20, 26, 32, 38], WELL.s[1], 55, 64, 73, 82, 90, S1];
    for (let i = 0; i + 1 < cut.length; i++) {
      const [a, b] = [cut[i], cut[i + 1]], y0 = rail(a) - UNDER, y1 = rail(b) - UNDER, open = a >= WELL.s[0] && b <= WELL.s[1];
      for (const [o0, o1] of open ? [[0, WELL.o[0]], [WELL.o[1], W]] : [[0, W]]) {
        const q = [this.p(a, o0, y0), this.p(b, o0, y1), this.p(b, o1, y1), this.p(a, o1, y0)];
        B.poly(79, C.ballast, q, [0, 1, 0]);
        this.decks.push([...q[0], ...q[1], ...q[2]], [...q[0], ...q[2], ...q[3]]);
        B.poly(79, C.belly, q.map(([x, y, z], k) => [x, y - THICK, z, k === 1 || k === 2 ? b : a, k > 1 ? o1 : o0]), [0, -1, 0]);
      }
      if (open) for (const o of WELL.o) B.poly(79, C.belly, [this.p(a, o, y0), this.p(b, o, y1), this.p(b, o, y1 - THICK), this.p(a, o, y0 - THICK)], [N[0] * (o < W / 2 ? 1 : -1), 0, N[1] * (o < W / 2 ? 1 : -1)]);
    }
    for (const s of WELL.s) { const y = rail(s) - UNDER; B.poly(79, C.belly, [this.p(s, WELL.o[0], y), this.p(s, WELL.o[1], y), this.p(s, WELL.o[1], y - THICK), this.p(s, WELL.o[0], y - THICK)], [D[0] * (s < 20 ? 1 : -1), 0, D[1] * (s < 20 ? 1 : -1)]); }
    // lamps in the belly, over the street
    for (let s = S0 + 5; s < S1 - 3; s += 8) for (const o of [3, W - 3]) { const [x, z] = at(s, o); B.box(96, C.lamp, [x, rail(s) - UNDER - THICK - 0.05, z], D, 0.9, 0.1, 0.05, { bottom: true }); this.lights.push([x, this.ground(x, z), z]); }
  }
  // the girder and the glass over it, both long sides, seen from outside and in
  sides(B) {
    const step = 1.75, n = Math.round((S1 - S0) / step);
    for (const [o, sg] of [[0, -1], [W, 1]]) {
      const out = [N[0] * sg, 0, N[1] * sg], back = [-out[0], 0, -out[2]];
      for (let i = 0; i < n; i++) {
        const a = S0 + ((S1 - S0) * i) / n, b = S0 + ((S1 - S0) * (i + 1)) / n, r0 = rail(a), r1 = rail(b), e = o + sg * 0.22;
        const face = (kind, col, oo, y0, y1, y2, y3, dir, u = 0) => B.poly(kind, col, [[...this.p(a, oo, y0), a, 0], [...this.p(b, oo, y1), b, 0], [...this.p(b, oo, y2), b, y2 - y1], [...this.p(a, oo, y3), a, y3 - y0]], dir, u);
        const g0 = r0 - UNDER - THICK - 0.35, g1 = r1 - UNDER - THICK - 0.35;
        face(79, C.girder, e, g0, g1, r1 + SILL, r0 + SILL, out);
        B.poly(79, C.seam, [this.p(a, e + sg * 0.012, g0), this.p(a + 0.06, e + sg * 0.012, g0), this.p(a + 0.06, e + sg * 0.012, r0 + SILL), this.p(a, e + sg * 0.012, r0 + SILL)], out);
        face(79, C.girder, o - sg * 0.1, r0 - UNDER, r1 - UNDER, r1 + SILL, r0 + SILL, back);
        B.poly(79, C.belly, [this.p(a, o - sg * 0.1, g0), this.p(b, o - sg * 0.1, g1), this.p(b, e, g1), this.p(a, e, g0)], [0, -1, 0]);
        // the glass, leaning in a little, a rail across it and a mullion every other panel
        const lean = o - sg * 0.35, gl = (dir, d) => B.poly(81, C.glass, [[...this.p(a, o + sg * d, r0 + SILL), a, 0], [...this.p(b, o + sg * d, r1 + SILL), b, 0], [...this.p(b, lean + sg * d, r1 + HEAD), b, HEAD - SILL], [...this.p(a, lean + sg * d, r0 + HEAD), a, HEAD - SILL]], dir);
        gl(out, 0.1); gl(back, -0.05);
        if (i % 2 === 0) for (const d of [0.16, -0.1]) B.poly(79, C.inner, [this.p(a - 0.05, o + sg * d, r0 + SILL), this.p(a + 0.05, o + sg * d, r0 + SILL), this.p(a + 0.05, lean + sg * d, r0 + HEAD), this.p(a - 0.05, lean + sg * d, r0 + HEAD)], d > 0 ? out : back);
        B.poly(79, C.inner, [this.p(a, o + sg * 0.16, r0 + 3.1), this.p(b, o + sg * 0.16, r1 + 3.1), this.p(b, o + sg * 0.16, r1 + 3.2), this.p(a, o + sg * 0.16, r0 + 3.2)], out);
      }
      // solid to whoever is inside
      for (let s = S0; s < S1 - 1; s += 21) { const e = Math.min(S1, s + 21), ring = [at(s, o - 0.2), at(e, o - 0.2), at(e, o + 0.2), at(s, o + 0.2)].flat(); this.solids.push({ ring, y0: Math.min(rail(s), rail(e)) - 2.4, y1: Math.max(rail(s), rail(e)) + 9 }); }
    }
  }
  roof(B) {
    const M = 18, bay = 5.25, bays = Math.round((S1 - S0) / bay), top = (s, t, d = 0) => { const y = rail(s) + HEAD + vault(t) - d; return this.p(s, 0.35 + t * (W - 0.7), y); };
    for (let i = 0; i < bays; i++) {
      const a = S0 + i * bay, b = i === bays - 1 ? S1 : a + bay;
      for (let k = 0; k < M; k++) {
        const t0 = k / M, t1 = (k + 1) / M, lip = 0.1; // (each band a little proud of the one above it)
        const q = [top(a, t0, -(t0 < 0.5 ? 0 : lip)), top(b, t0, -(t0 < 0.5 ? 0 : lip)), top(b, t1, -(t0 < 0.5 ? lip : 0)), top(a, t1, -(t0 < 0.5 ? lip : 0))];
        B.poly(79, C.roof[(k + (i >> 2)) % 4], q.map(([x, y, z], j) => [x, y, z, j === 1 || j === 2 ? b : a, j > 1 ? 1 : 0]), [0, 1, 0]);
        B.poly(79, k % 3 === 1 ? C.belly : C.inner, [top(a, t0, 0.15), top(b, t0, 0.15), top(b, t1, 0.15), top(a, t1, 0.15)], [0, -1, 0]);
        if (k % 4 === 2) B.poly(96, C.cool, [top(a + 0.7, t0, 0.18), top(b - 0.7, t0, 0.18), top(b - 0.7, t0 + 0.012, 0.18), top(a + 0.7, t0 + 0.012, 0.18)], [0, -1, 0]);
      }
    }
    // the ribs: white, one to a bay, and one framing each open end
    for (let i = 0; i <= bays; i++) {
      const s = i === bays ? S1 - 0.2 : S0 + i * bay + 0.2, R = 14;
      for (let k = 0; k < R; k++) {
        const w = 0.2, dp = 0.55, t0 = k / R, t1 = (k + 1) / R, a0 = top(s - w, t0, 0.17), b0 = top(s + w, t0, 0.17), a1 = top(s - w, t1, 0.17), b1 = top(s + w, t1, 0.17), dn = ([x, y, z]) => [x, y - dp, z];
        B.poly(79, C.rib, [dn(a0), dn(b0), dn(b1), dn(a1)], [0, -1, 0]);
        B.poly(79, C.rib, [a0, a1, dn(a1), dn(a0)], [-D[0], 0, -D[1]]); B.poly(79, C.rib, [b0, b1, dn(b1), dn(b0)], [D[0], 0, D[1]]);
      }
      for (const [o, sg] of [[0.3, 1], [W - 0.3, -1]]) { const [x, z] = at(s, o + sg * 0.12); B.box(79, C.rib, [x, rail(s) - UNDER, z], D, 0.2, 0.2, HEAD + UNDER + 0.2); }
    }
  }
  // pairs of piers, all clear of the street, which passes between the last two in one span
  piers(B) {
    for (const s of [-4, 16, 36, 53.5, 86.5]) for (const o of [3.4, W - 3.4]) {
      const [x, z] = at(s, o), g = this.ground(x, z) - 0.4, y = rail(s) - UNDER - THICK;
      const w = 1.1;
      B.box(93, C.pier, [x, g, z], N, 1.3, w, y - g);
      B.box(76, C.pier, [x, y - 1.1, z], N, 2.2, w + 0.35, 1.1, { bottom: true });
      this.solids.push({ ring: [[1, 1], [1, -1], [-1, -1], [-1, 1]].flatMap(([a, b]) => [x + N[0] * a * 1.3 + D[0] * b * w, z + N[1] * a * 1.3 + D[1] * b * w]), y0: g, y1: y });
    }
  }
  // east of it all, where the line goes down into the hill: the cutting's floor and its two walls, a paved edge along the top
  // (over the ground's own ragged one, plateau.js groundMesh), and a railing on them
  cutting(B) {
    const step = 4, n = Math.ceil((CUTTING.to - CUTTING.from) / step), at = (x) => { const z0 = cutLine(x - 1), z1 = cutLine(x + 1), l = Math.hypot(2, z1 - z0); return [x, cutLine(x), 2 / l, (z1 - z0) / l]; };
    for (let i = 0; i < n; i++) {
      const xa = CUTTING.from + ((CUTTING.to - CUTTING.from) * i) / n, xb = CUTTING.from + ((CUTTING.to - CUTTING.from) * (i + 1)) / n, a = at(xa), b = at(xb), off = (q, o) => [q[0] - q[3] * o, q[1] + q[2] * o];
      const fa = ginzaRail(xa) - CUTTING.bed - 0.12, fb = ginzaRail(xb) - CUTTING.bed - 0.12, on = ([x, z], y) => [x, y, z];
      B.poly(79, C.ballast, [on(off(a, -CUTTING.n), fa), on(off(b, -CUTTING.n), fb), on(off(b, CUTTING.s), fb), on(off(a, CUTTING.s), fa)], [0, 1, 0]);
      for (const [o, sg] of [[-CUTTING.n, -1], [CUTTING.s, 1]]) {
        const p = off(a, o), q = off(b, o), far = sg < 0 ? 3.4 : 1.6, p1 = off(a, o + sg * far), q1 = off(b, o + sg * far), y = (v, lift) => this.ground(v[0], v[1]) + lift, inn = [a[3] * sg, 0, -a[2] * sg], out = inn.map((v) => -v), W = 0.3, pw = off(a, o + sg * W), qw = off(b, o + sg * W);
        const ta = Math.max(fa + 0.9, y(p1, 0.95)), tb = Math.max(fb + 0.9, y(q1, 0.95)); // (the wall's top: a parapet over the street)
        B.poly(79, C.pier, [[...on(p, fa), 0, 0], [...on(q, fb), step, 0], [...on(q, tb), step, tb - fb], [...on(p, ta), 0, ta - fa]], inn);
        B.poly(79, C.pier, [[...on(pw, fa), 0, 0], [...on(qw, fb), step, 0], [...on(qw, tb), step, tb - fb], [...on(pw, ta), 0, ta - fa]], out);
        B.poly(79, C.girder, [on(p, ta), on(q, tb), on(qw, tb), on(pw, ta)], [0, 1, 0]);
        B.poly(79, C.paving, [on(pw, y(p1, 0.05)), on(qw, y(q1, 0.05)), on(q1, y(q1, 0.05)), on(p1, y(p1, 0.05))], [0, 1, 0]);
        this.solids.push({ ring: [...p, ...q, ...qw, ...pw], y0: Math.min(fa, fb), y1: Math.max(ta, tb) });
      }
    }
  }
  // its name on the girder, both sides, over the street
  sign() {
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 128;
    const g = cv.getContext('2d');
    g.clearRect(0, 0, 1024, 128); g.textBaseline = 'middle'; g.fillStyle = '#23262b';
    g.lineWidth = 14; g.strokeStyle = '#f39700'; g.beginPath(); g.arc(64, 64, 44, 0, 7); g.stroke();
    g.font = 'bold 62px "Hiragino Sans", "Yu Gothic", "Noto Sans JP", sans-serif'; g.fillText('銀座線  渋谷駅', 134, 64, 470);
    g.font = '600 38px "Segoe UI", "Helvetica Neue", sans-serif'; g.fillText('Ginza Line  Shibuya Sta.', 610, 66, 400);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const pos = [], uv = [], idx = [];
    for (const [s, o, sg] of [[86, -0.3, -1], [47, -0.3, -1], [62, W + 0.3, 1]]) {
      const y = rail(s) + 0.35, w = 5, h = 0.625, k = pos.length / 3; // (read from outside: along the wall to the reader's right)
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(...this.p(s + a * w * sg, o, y + b * h)); uv.push((a + 1) / 2, (b + 1) / 2); }
      idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
    const G = new THREE.BufferGeometry();
    G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G.setIndex(idx);
    const m = new THREE.Mesh(G, nightSign(new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 })));
    m.frustumCulled = false; m.name = 'ginza-station-sign';
    return m;
  }
}
