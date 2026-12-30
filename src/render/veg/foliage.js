import * as THREE from 'three';
import { WIND_DIR } from '../wind.js';
import { foliageAtlas, slotUV, barkUV, SLOT, BARK } from './atlas.js';

// THE PLANTS, BUILT HERE: every species the world grows (vegetation.js SPECIES), made at start-up from tapered bark
// tubes and leaf cards out of the foliage atlas (atlas.js), in the street's anime look. A crown is a handful of round
// puffs of leaves, each on its own branch, with gaps between them where the branches and the sky show: the light falls
// on every puff's top and leaves its underside in shade, so a tree reads as a few big painted shapes (sunlit tops,
// body, cool shade inside) and not as one ball. The cards' normals point out of their puff and their crown, not off
// the flat card. Each plant comes in two levels: the full one near you and a light one (a dozen big cards) for the
// distance. aWind (0 at the root, 1 at the leaf tips) drives the sway in the material.
//
// The vertex colour is not a colour: red is how open the leaf lies (1 outside, low deep in the crown), green what it
// is (LEAF below: how it turns in autumn; 0: wood), blue a random number of its card's.
//
// Every plant is built at its real size, then stood on y = 0 around the origin and scaled to 1 m tall (instances
// scale it to the species' height), so it drops in where the earlier generated models stood.

function rng(s) { return () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// what a card is, for the shader: evergreen leaves, and the ones that turn, each in its own colour
export const LEAF = { wood: 0, ever: 0.1, broad: 0.2, ginkgo: 0.3, maple: 0.4, small: 0.5, plane: 0.6, grass: 0.7, bloom: 0.8 };
const TURN = new Map([[SLOT.broad, LEAF.broad], [SLOT.broad2, LEAF.broad], [SLOT.ginkgo, LEAF.ginkgo], [SLOT.maple, LEAF.maple], [SLOT.small, LEAF.small],
  [SLOT.plane, LEAF.plane], [SLOT.grass, LEAF.grass], [SLOT.weeds, LEAF.grass], [SLOT.moss, LEAF.grass], [SLOT.blossom, LEAF.bloom], [SLOT.flowers, LEAF.bloom]]);

// ---------------------------------------------------------------- a geometry under construction
export class Builder {
  // tone: the shade baked into the vertices written next (1 in the open, darker deep in a crown and under it)
  constructor() { this.p = []; this.n = []; this.uv = []; this.w = []; this.c = []; this.i = []; this.tone = 1; this.kind = 0; this.rnd = 0.5; this.seed = 1; }
  // (each card's own random number, for its tint and its flutter)
  next(slot) { this.kind = TURN.get(slot) ?? LEAF.ever; this.seed = (this.seed * 16807) % 2147483647; this.rnd = this.seed / 2147483647; }
  get count() { return this.p.length / 3; }
  vert(p, n, u, v, w) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.uv.push(u, v); this.w.push(w); this.c.push(Math.min(1, this.tone), this.kind, this.rnd); return this.count - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }

  // a tapered tube along pts [{ p: Vector3, r }], bark strip `strip`, `sides` round; w0, w1: the sway at its ends
  tube(pts, strip, sides = 6, w0 = 0, w1 = 0.2, vScale = 0.25) {
    const rings = [];
    let along = 0;
    this.kind = LEAF.wood;
    for (let k = 0; k < pts.length; k++) {
      const P = pts[k].p, d = (k < pts.length - 1 ? pts[k + 1].p.clone().sub(P) : P.clone().sub(pts[k - 1].p)).normalize();
      if (k) along += P.distanceTo(pts[k - 1].p);
      const a = Math.abs(d.y) < 0.95 ? V3(0, 1, 0) : V3(1, 0, 0);
      const s = a.clone().cross(d).normalize(), t = d.clone().cross(s).normalize();
      const ring = [];
      for (let j = 0; j <= sides; j++) {
        const ang = (j / sides) * Math.PI * 2, nrm = s.clone().multiplyScalar(Math.cos(ang)).add(t.clone().multiplyScalar(Math.sin(ang)));
        const [u, v] = barkUV(strip, j / sides, along * vScale);
        ring.push(this.vert(P.clone().addScaledVector(nrm, pts[k].r), nrm, u, v, w0 + (w1 - w0) * (k / (pts.length - 1))));
      }
      rings.push(ring);
    }
    for (let k = 0; k < rings.length - 1; k++) for (let j = 0; j < sides; j++) {
      const a = rings[k][j], b = rings[k][j + 1], c = rings[k + 1][j], d = rings[k + 1][j + 1];
      this.tri(a, c, b); this.tri(b, c, d);
    }
  }

  // a leaf card: centre c, facing f (unit), size s, rolled by `roll`; its vertex normals bend toward `nrm` (the
  // crown's outward direction at it) by `bend`, w its sway
  card(c, f, s, slot, roll, nrm, bend = 0.8, w = 1, sh = s) {
    this.next(slot);
    const a = Math.abs(f.y) < 0.9 ? V3(0, 1, 0) : V3(1, 0, 0);
    let ux = a.clone().cross(f).normalize(), uy = f.clone().cross(ux).normalize();
    const cr = Math.cos(roll), sr = Math.sin(roll);
    const rx = ux.clone().multiplyScalar(cr).addScaledVector(uy, sr), ry = uy.clone().multiplyScalar(cr).addScaledVector(ux, -sr);
    ux = rx.multiplyScalar(s / 2); uy = ry.multiplyScalar(sh / 2);
    const N = f.clone().lerp(nrm, bend).normalize();
    const q = [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]].map(([x, y, u, v]) => {
      const [U, Vv] = slotUV(slot, u, v);
      return this.vert(c.clone().addScaledVector(ux, x).addScaledVector(uy, y), N, U, Vv, w);
    });
    this.tri(q[0], q[1], q[2]); this.tri(q[0], q[2], q[3]);
  }

  // a card standing up from its foot (grass, a frond hanging off): bottom edge at `foot`, growing along `dir`,
  // across `side`; segs > 1 bends it by `droop` (a frond arching over)
  blade(foot, dir, side, len, wid, slot, nrm, segs = 1, droop = 0, w0 = 0, w1 = 1, bend = 0.7) {
    this.next(slot);
    let prev = null, P = foot.clone(), D = dir.clone().normalize();
    const S = side.clone().normalize().multiplyScalar(wid / 2);
    for (let k = 0; k <= segs; k++) {
      const t = k / segs, [ua, va] = slotUV(slot, 0, t), [ub] = slotUV(slot, 1, t);
      const N = D.clone().cross(S).normalize();
      if (N.dot(nrm) < 0) N.negate();
      N.lerp(nrm, bend).normalize();
      const w = w0 + (w1 - w0) * t;
      const row = [this.vert(P.clone().sub(S), N, ua, va, w), this.vert(P.clone().add(S), N, ub, va, w)];
      if (prev) { this.tri(prev[0], prev[1], row[1]); this.tri(prev[0], row[1], row[0]); }
      prev = row;
      if (k < segs) { P.addScaledVector(D, len / segs); D.y -= droop / segs; D.normalize(); }
    }
  }

  // a straight piece of stalk from a to b, facing n: a strip of bark (four corners in the order of a card's)
  stalk(a, b, r0, r1, strip, n, w = 0) {
    this.kind = LEAF.wood;
    const s = b.clone().sub(a).cross(n).normalize();
    const q = [[a, -r0, 0.1, 0], [a, r0, 0.9, 0], [b, r1, 0.9, 1], [b, -r1, 0.1, 1]].map(([p, r, u, v]) => {
      const [U, V] = barkUV(strip, u, v);
      return this.vert(p.clone().addScaledVector(s, r), n, U, V, w);
    });
    this.tri(q[0], q[1], q[2]); this.tri(q[0], q[2], q[3]);
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aWind', new THREE.Float32BufferAttribute(this.w, 1));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    return g;
  }
}

// a direction on the unit sphere
const dirOf = (R) => { const z = R() * 2 - 1, a = R() * Math.PI * 2, r = Math.sqrt(1 - z * z); return V3(r * Math.cos(a), z, r * Math.sin(a)); };

// ---------------------------------------------------------------- the crown
// a round puff of leaves at c, radius r (squashed by sq), out of a crown centred on cc with radii rad: n cards over the
// side of it that faces out, each dimmer the lower and deeper it lies
function puff(B, R, { c, r, sq = 0.8, cc, rad, n, slot, slot2 = slot, size, w = 1 }) {
  const D = c.clone().sub(cc); D.x /= rad.x; D.y /= rad.y; D.z /= rad.z;
  const far = Math.min(1, D.length() * 1.3), out = D.lengthSq() > 1e-4 ? D.clone().normalize() : V3(0, 1, 0);
  // (spread evenly round the puff, golden angle by golden angle, or half of it stands bald and half is a knot)
  const a0 = R() * 6.28;
  for (let k = 0; k < n; k++) {
    const y = 1 - (k + 0.5) / n * 1.72, h = Math.sqrt(Math.max(0, 1 - y * y)), a = a0 + k * 2.39996;
    const e = V3(Math.cos(a) * h, y, Math.sin(a) * h).addScaledVector(dirOf(R), 0.22).normalize();
    const facing = e.dot(out);
    if (facing < -0.45 && far > 0.4) e.addScaledVector(out, 1.1).normalize(); // (none on the side hidden in the crown)
    const depth = 0.72 + R() * 0.32;
    const p = c.clone().add(V3(e.x * r * depth, e.y * r * sq * depth, e.z * r * depth));
    const N = e.clone().multiplyScalar(0.75).addScaledVector(out, 0.45).add(V3(0, 0.22, 0)).normalize();
    // (tipped toward the level: you stand on the street, and a card lying flat on a crown's top is a line from there)
    const f = V3(e.x, e.y * 0.55, e.z).addScaledVector(dirOf(R), 0.42).normalize();
    const hi = (p.y - cc.y) / rad.y; // (-1 under the crown .. 1 on top)
    B.tone = 0.22 + 0.36 * (e.y * 0.5 + 0.5) + 0.18 * Math.max(0, facing) + 0.24 * (hi * 0.5 + 0.5);
    const edge = R() < 0.45;
    B.card(p, f, size * (edge ? 0.72 + R() * 0.3 : 0.9 + R() * 0.35), edge ? slot2 : slot, (R() - 0.5) * 1.5 + (R() < 0.5 ? 0 : 3.14 * (f.y > 0.75 ? 1 : 0)), N, 0.92, w * (0.6 + 0.4 * depth));
  }
  // its shaded heart: a couple of big dim cards, so the light side of the puff behind doesn't shine through
  for (let k = 0; k < Math.max(1, Math.round(n * 0.16)); k++) {
    B.tone = 0.26;
    B.card(c.clone().addScaledVector(dirOf(R), r * 0.25), dirOf(R), size * 1.25, slot, R() * 6.28, out.clone().lerp(V3(0, -0.4, 0), 0.4).normalize(), 0.95, w * 0.5);
  }
  B.tone = 1;
}
// where a crown's puffs sit: a big one on top, then round and down the crown, the lower ones further out and smaller
function puffs(R, c, rad, n, { low = -0.5, spread = 0.62, r = 0.5 } = {}) {
  const L = [], a0 = R() * 6.28, m = Math.cbrt(rad.x * rad.y * rad.z);
  for (let k = 0; k < n; k++) {
    const t = n > 1 ? k / (n - 1) : 0, y = 0.98 - t * (0.98 - low), h = Math.sqrt(Math.max(0, 1 - y * y)), a = a0 + k * 2.39996 + (R() - 0.5) * 0.5, s = spread * (0.86 + R() * 0.28);
    L.push({ c: V3(c.x + Math.cos(a) * h * rad.x * s * 1.12, c.y + y * rad.y * s, c.z + Math.sin(a) * h * rad.z * s * 1.12), r: m * r * (1.08 - 0.3 * t) * (0.85 + R() * 0.3) });
  }
  return L;
}
// what grows round a trunk's foot: a low mound of moss and soil, and tufts of grass and weeds standing in it (r: m). A
// mound, highest at the trunk: the pavement is laid up to 0.2 m over the ground the tree stands on, and buried a flat patch
function footing(B, R, r, tufts = 8, hgt = 0.42) {
  B.tone = 0.85;
  for (let k = 0; k < 5; k++) { const a = k * 1.257 + R() * 0.4; B.blade(V3(0, 0.36, 0), V3(Math.cos(a), -0.3, Math.sin(a)), V3(-Math.sin(a), 0, Math.cos(a)), r * (1.15 + R() * 0.3), r * 1.5, SLOT.moss, V3(0, 1, 0), 1, 0, 0, 0, 1); }
  for (let k = 0; k < tufts; k++) {
    const a = (k / tufts) * 6.28 + R() * 0.8, d = r * (0.42 + R() * 0.4), h = hgt * (0.6 + R() * 0.7), weed = R() < 0.35;
    B.tone = 0.75 + R() * 0.25;
    B.blade(V3(Math.cos(a) * d, 0.14, Math.sin(a) * d), V3(Math.cos(a) * 0.25, 1, Math.sin(a) * 0.25), V3(-Math.sin(a + R() - 0.5), 0, Math.cos(a + R() - 0.5)), h, h * (weed ? 1.1 : 1.9), weed ? SLOT.weeds : SLOT.grass, V3(Math.cos(a) * 0.5, 0.9, Math.sin(a) * 0.5).normalize(), 1, 0, 0, 0.35, 0.8);
  }
  B.tone = 1;
}

function trunk(B, R, h, r, strip, lean = 0.06, sides = 8, segs = 5) {
  const pts = [];
  const la = R() * 6.28;
  for (let k = 0; k <= segs; k++) {
    const t = k / segs;
    // (its foot runs on 0.4 m into the ground: planted, not standing on it, where the ground dips under it; and it
    // spreads into the ground, where a trunk is widest)
    pts.push({ p: V3(Math.cos(la) * lean * h * t * t + Math.sin(t * 7 + la) * r * 0.25 * t, k === 0 ? -0.4 : h * t, Math.sin(la) * lean * h * t * t), r: r * (1.2 - 0.5 * t) * (k === 0 ? 1.45 : 1) });
  }
  B.tone = 0.8;
  B.tube(pts, strip, sides, 0, 0.05, 0.42);
  return pts[pts.length - 1].p;
}
// a branch from the trunk out to a puff, arching up and thinning, with a fork short of its end
function bough(B, R, from, to, r0, strip, fork = true) {
  const mid = from.clone().lerp(to, 0.45); mid.y = from.y + (to.y - from.y) * 0.62;
  B.tone = 0.6;
  B.tube([{ p: from, r: r0 }, { p: mid, r: r0 * 0.6 }, { p: to, r: r0 * 0.2 }], strip, 5, 0.05, 0.5, 0.42);
  if (fork) { const e = to.clone().addScaledVector(dirOf(R), from.distanceTo(to) * 0.22); B.tube([{ p: mid, r: r0 * 0.45 }, { p: e, r: r0 * 0.12 }], strip, 3, 0.25, 0.6, 0.42); }
  B.tone = 1;
}

// ---------------------------------------------------------------- the species
// each: (B, R, far) builds the plant at real size (m)
function broadleaf(o) {
  return (B, R, far) => {
    const H = o.h, tr = o.trunk ?? 0.38, r = o.r ?? 0.22, bark = o.bark ?? BARK.brown;
    const top = trunk(B, R, H * tr, r, bark, o.lean ?? 0.05, far ? 4 : 9, far ? 1 : 5);
    const rad = V3(H * (o.w ?? 0.36), H * (o.cy ?? 0.32), H * (o.w ?? 0.36));
    const c = V3(top.x, H - rad.y, top.z), size = H * (o.size ?? 0.2);
    const L = puffs(R, c, rad, far ? 6 : o.puffs ?? 12, { low: o.low ?? -0.55, spread: o.spread ?? 0.66, r: o.pr ?? 0.5 });
    if (far) { // (one big card a puff, and three through the middle)
      for (const P of L) { const N = P.c.clone().sub(c); N.x /= rad.x; N.y /= rad.y; N.z /= rad.z; N.y += 0.3; N.normalize(); B.tone = 0.62 + 0.3 * N.y; B.card(P.c, N.clone().addScaledVector(dirOf(R), 0.3).normalize(), P.r * 3.1, o.slot, R() * 6.28, N, 0.95, 0.9); }
      for (let k = 0; k < 3; k++) { const a = k * 1.05; B.tone = 0.5; B.card(c, V3(Math.cos(a), 0, Math.sin(a)), rad.x * 2.1, o.slot, R() * 6.28, V3(0, 0.6, 0.2).normalize(), 0.7, 0.8, rad.y * 2.1); }
      B.tone = 1;
      return;
    }
    const fork = top.clone().add(V3(0, -H * 0.03, 0));
    // the leader runs on up into the crown, the boughs leave it at different heights
    B.tone = 0.6;
    const head = V3(c.x, c.y + rad.y * 0.35, c.z);
    B.tube([{ p: fork, r: r * 0.72 }, { p: fork.clone().lerp(head, 0.5).add(V3(rad.x * 0.06, 0, 0)), r: r * 0.45 }, { p: head, r: r * 0.12 }], bark, 5, 0.04, 0.4, 0.42);
    L.forEach((P, k) => {
      if (k > 0 && k <= (o.boughs ?? 8)) bough(B, R, fork.clone().lerp(head, Math.max(0, 0.55 - k * 0.07)), P.c, r * 0.42, bark, k % 2 === 0);
      puff(B, R, { c: P.c, r: P.r, sq: o.sq ?? 0.78, cc: c, rad, n: o.per ?? 15, slot: o.slot, slot2: o.slot2 ?? o.slot, size });
    });
    footing(B, R, o.foot ?? 0.75);
  };
}
function conifer(o) {
  return (B, R, far) => {
    const H = o.h;
    trunk(B, R, H * (far ? 0.4 : 0.9), o.r ?? 0.2, o.bark ?? BARK.pine, far ? 0 : 0.01, far ? 4 : 7, far ? 1 : 4);
    const tiers = far ? 6 : o.tiers ?? 9;
    for (let k = 0; k < tiers; k++) {
      // (closer together toward the top, where they are small: evenly spaced they left the tip a bare pole)
      const t = 1 - Math.pow(1 - k / (tiers - 1), 1.35), y = H * ((o.low ?? 0.2) + t * (0.98 - (o.low ?? 0.2))), w = H * (o.w ?? 0.26) * Math.pow(1 - t, 0.8) + 0.3;
      const n = far ? 0 : Math.max(5, Math.round((o.per ?? 12) * (1 - t * 0.6)));
      // (and a dim card upright through the middle, or the trunk shows bare between the tiers)
      // (far off that is all there is: three of them a tier, the same from every side)
      for (let q = 0; q < (far ? 3 : 1); q++) { const a = k * 2.4 + q * 1.047; B.tone = (far ? 0.6 : 0.34) + 0.2 * t; B.card(V3(0, y - w * 0.1, 0), V3(Math.cos(a), 0.1, Math.sin(a)).normalize(), w * (far ? 2.3 : 1.7) + 0.5, SLOT.needle, k * 1.7, V3(Math.cos(a), 0.4, Math.sin(a)).normalize(), 0.9, 0.3 + 0.6 * t, Math.max(w * (far ? 1.7 : 1.3), H / tiers * (far ? 2 : 1.7))); }
      for (let q = 0; q < n; q++) {
        // a bough of needles: out and a little down, the tier's top in the light, its underside in shade
        const a = (q / n) * 6.28 + R() * 0.7, O = V3(Math.cos(a), 0, Math.sin(a)), s = (w * 0.95 + 0.6) * (far ? 1.7 : 1) * (0.85 + R() * 0.3);
        const p = V3(0, y - w * 0.12, 0).addScaledVector(O, w * (0.5 + R() * 0.45)), N = O.clone().add(V3(0, 0.75, 0)).normalize();
        B.tone = 0.72 + 0.28 * t;
        B.card(p, O.clone().multiplyScalar(o.steep ?? 0.45).add(V3((R() - 0.5) * 0.3, 1, (R() - 0.5) * 0.3)).normalize(), s, SLOT.needle, R() * 6.28, N, 0.9, 0.3 + 0.7 * t);
        if (!far) { B.tone = 0.42 + 0.2 * t; B.card(p.clone().addScaledVector(O, -s * 0.1).add(V3(0, -s * 0.12, 0)), O.clone().add(V3(0, 0.2, 0)).normalize(), s * 0.85, SLOT.needle, R() * 6.28, O.clone().add(V3(0, 0.1, 0)).normalize(), 0.9, 0.3 + 0.7 * t); }
      }
    }
    B.tone = 1;
    for (const f of [V3(1, 0.2, 0), V3(0, 0.2, 1)]) B.card(V3(0, H * 0.955, 0), f.normalize(), H * 0.1, SLOT.needle, 0, V3(0, 1, 0), 0.8, 1);
    if (!far) footing(B, R, 0.8, 5);
  };
}
// Japanese black pine: a trunk leaning as it climbs (up straight out of the ground, then over: it was 30° off the
// ground from its very foot, and with its pads off to one side it read as a broken trunk tipping over) with flat
// cloud-pruned pads
function pineJp(B, R, far) {
  const H = 8;
  const pts = [], la = R() * 6.28;
  for (let k = 0; k <= 5; k++) { const t = k / 5, o = t * t * 1.1; pts.push({ p: V3(Math.cos(la) * o, k === 0 ? -0.4 : H * 0.75 * t, Math.sin(la) * o), r: 0.3 * (1.2 - 0.6 * t) }); }
  B.tone = 0.85;
  B.tube(pts, BARK.pine, far ? 4 : 8, 0, 0.05, 0.3);
  const pads = far ? 4 : 7;
  for (let k = 0; k < pads; k++) {
    const t = k / (pads - 1), base = pts[Math.min(5, 2 + Math.round(t * 3))].p;
    const a = la + (k % 2 ? 1 : -1) * (0.8 + R() * 1.4) + (k === pads - 1 ? 3.14 : 0);
    const reach = k === pads - 1 ? 0 : 1.2 + R() * 1.6;
    const c = base.clone().add(V3(Math.cos(a) * reach, 0.4 + R() * 0.8 + t * 1.2, Math.sin(a) * reach));
    if (!far && reach) B.tube([{ p: base, r: 0.12 }, { p: c, r: 0.05 }], BARK.pine, 4, 0.05, 0.4);
    const pr = 1.45 + R() * 0.5;
    puff(B, R, { c, r: pr, sq: 0.36, cc: V3(0, H * 0.55, 0), rad: V3(3, H * 0.45, 3), n: far ? 3 : 17, slot: SLOT.needle, size: far ? 2.6 : 1.35, w: 0.7 });
  }
  if (!far) footing(B, R, 0.8, 5);
}
function palm(B, R, far) {
  const H = 12, la = R() * 6.28, pts = [];
  for (let k = 0; k <= 6; k++) { const t = k / 6; pts.push({ p: V3(Math.cos(la) * t * t * 1.4, k === 0 ? -0.4 : H * t, Math.sin(la) * t * t * 1.4), r: 0.24 - t * 0.07 }); }
  B.tube(pts, BARK.palm, far ? 4 : 7, 0, 0.1, 0.5);
  const top = pts[6].p, n = far ? 7 : 18;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * 6.28 + R() * 0.3, up = 0.75 - (k % 3) * 0.35;
    const dir = V3(Math.cos(a), up, Math.sin(a)), side = V3(-Math.sin(a), 0, Math.cos(a));
    B.tone = 0.75 + 0.25 * (k % 3) / 2;
    B.blade(top, dir, side, 5 + R() * 1.2, 2.3, SLOT.frond, V3(Math.cos(a) * 0.6, 1, Math.sin(a) * 0.6).normalize(), far ? 2 : 5, 2.1 + R() * 0.6, 0.15, 1, 0.75);
  }
}
function bamboo(B, R, far) {
  const H = 9, n = far ? 3 : 9;
  for (let k = 0; k < n; k++) {
    const a = R() * 6.28, r = R() * 0.9, lean = (R() - 0.5) * 0.12;
    const base = V3(Math.cos(a) * r, -0.3, Math.sin(a) * r), h = H * (0.75 + R() * 0.25);
    const top = base.clone().add(V3(Math.cos(a) * h * 0.18 + lean, h, Math.sin(a) * h * 0.18));
    const mid = base.clone().lerp(top, 0.5);
    B.tube([{ p: base, r: 0.06 }, { p: mid, r: 0.05 }, { p: top, r: 0.025 }], BARK.bamboo, far ? 3 : 5, 0, 0.6, 0.5);
    const leaves = far ? 2 : 9;
    for (let q = 0; q < leaves; q++) {
      const t = 0.45 + (q / leaves) * 0.55, p = base.clone().lerp(top, t);
      const N = V3(Math.cos(a + q), 0.5, Math.sin(a + q)).normalize();
      B.card(p.clone().addScaledVector(N, 0.5), N.clone().add(dirOf(R).multiplyScalar(0.6)).normalize(), 1.6 + R() * 0.6, SLOT.bamboo, R() * 6.28, N, 0.8, t);
    }
  }
}
function cactus(B, R, far) {
  const H = 6, s = far ? 4 : 8;
  B.tube([{ p: V3(0, 0, 0), r: 0.34 }, { p: V3(0, H * 0.5, 0), r: 0.34 }, { p: V3(0, H * 0.96, 0), r: 0.3 }, { p: V3(0, H, 0), r: 0.12 }], BARK.cactus, s, 0, 0, 0.3);
  for (let k = 0; k < (far ? 1 : 2 + Math.floor(R() * 2)); k++) {
    const a = R() * 6.28, y = H * (0.3 + R() * 0.25), o = V3(Math.cos(a), 0, Math.sin(a));
    const p0 = V3(0, y, 0), p1 = o.clone().multiplyScalar(0.9).add(V3(0, y + 0.2, 0)), p2 = p1.clone().add(V3(0, 1.6 + R() * 1.4, 0));
    B.tube([{ p: p0, r: 0.2 }, { p: p1, r: 0.22 }, { p: p2, r: 0.2 }, { p: p2.clone().add(V3(0, 0.18, 0)), r: 0.07 }], BARK.cactus, s, 0, 0, 0.3);
  }
}
// a bush: puffs on the ground, on no trunk, with grass coming up through its skirt; box: the clipped hedge in a planter
function bush(o) {
  return (B, R, far) => {
    const H = o.h, rad = V3(H * (o.w ?? 0.8), H * 0.5, H * (o.w ?? 0.8)), c = V3(0, H * 0.46, 0);
    if (o.box) {
      const n = far ? 7 : o.clumps ?? 58;
      for (let k = 0; k < n; k++) {
        // (clipped, but growing out again: the sides bulge and the top is a little uneven)
        const side = k % 7 < 3 ? 4 : k % 4, u = R() * 2 - 1, v = R() * 2 - 1;
        const N = side === 4 ? V3(0, 1, 0) : [V3(1, 0, 0), V3(-1, 0, 0), V3(0, 0, 1), V3(0, 0, -1)][side];
        const p = side === 4 ? V3(u * rad.x * 0.86, H * (0.78 + 0.08 * Math.sin(u * 5 + v * 4)), v * rad.z * 0.86) : N.clone().multiplyScalar(rad.x * 0.88).add(V3(N.z * u * rad.x * 0.86, H * (0.16 + 0.32 * (v + 1)), N.x * u * rad.z * 0.86));
        const Nn = N.clone().add(V3(0, 0.45, 0)).add(V3(p.x, 0, p.z).multiplyScalar(0.4 / rad.x)).normalize();
        B.tone = side === 4 ? 0.95 : 0.4 + 0.45 * (p.y / H);
        const stray = R() < 0.18;
        B.card(p.addScaledVector(N, stray ? H * 0.07 : 0), (side === 4 ? V3(u, 0.75, v) : N.clone().add(V3(0, 0.15, 0))).addScaledVector(dirOf(R), 0.35).normalize(), H * (far ? 0.95 : stray ? 0.34 : 0.5) * (0.85 + R() * 0.3), k % 3 === 0 ? SLOT.small : o.slot, R() * 6.28, Nn, 0.92, 0.35);
      }
      B.tone = 0.3; // (its dim inside)
      for (const [f, y] of [[V3(1, 0, 0), 0.45], [V3(0, 0, 1), 0.45], [V3(0, 1, 0), 0.7]]) B.card(V3(0, H * y, 0), f, rad.x * 1.75, SLOT.hedge, 0, V3(0, 0.3, 1).normalize(), 1, 0.2, f.y ? rad.x * 1.75 : H * 0.95);
      B.tone = 1;
      if (!far) footing(B, R, rad.x * 1.15, 7, 0.3);
      return;
    }
    if (far) for (let k = 0; k < 5; k++) { const a = k * 1.257, N = V3(Math.cos(a), 0.7, Math.sin(a)).normalize(); B.tone = 0.8; B.card(V3(Math.cos(a) * rad.x * 0.4, H * 0.5, Math.sin(a) * rad.z * 0.4), N, H * 1.15, o.slot, R() * 6.28, N, 0.9, 0.6); }
    else {
      const L = [{ c: V3(0, H * 0.56, 0), r: H * 0.44 }];
      for (let k = 0; k < (o.puffs ?? 4); k++) { const a = k / (o.puffs ?? 4) * 6.28 + R(), q = 0.3 + R() * 0.12; L.push({ c: V3(Math.cos(a) * rad.x * 0.58, H * q, Math.sin(a) * rad.z * 0.58), r: H * (q + 0.02) }); }
      for (const P of L) puff(B, R, { c: P.c, r: P.r, sq: 0.95, cc: c, rad, n: o.per ?? 11, slot: o.slot, slot2: o.slot2 ?? o.slot, size: H * (o.size ?? 0.56), w: 0.6 });
      if (o.flowers) for (let k = 0; k < 9; k++) { const e = dirOf(R); e.y = Math.abs(e.y) * 0.8 + 0.25; e.normalize(); B.tone = 0.95; B.card(V3(e.x * rad.x * 0.86, H * 0.45 + e.y * H * 0.5, e.z * rad.z * 0.86), V3(e.x, e.y * 0.6, e.z).addScaledVector(dirOf(R), 0.3).normalize(), H * 0.4, SLOT.flowers, R() * 6.28, e, 0.8, 0.6); }
      footing(B, R, rad.x * 1.05, 6, H * 0.4);
    }
    B.tone = 1;
  };
}
// a piece of clipped kerbside hedge, 1.2 m along x and 0.6 m deep, set end to end down a bed (shibuyaGreen.js): flat
// leafy faces with a soft top edge, a few shoots grown out since it was cut, its foot in shade; flowers: winter pansies
// planted along both its sides
function hedgeRun(flowers) {
  return (B, R, far) => {
    const L = 0.6, W = 0.27, H = 0.68, n = far ? 14 : 108, set = [0, 0, 0];
    // its body: a solid block of shaded leaves (the thick middle of the ivy's picture, all leaf and no gaps), so that no
    // daylight shows through it however thin the leaves lie over it
    for (const [o, a, b, N, na] of [[[-L, 0, W], [2 * L, 0, 0], [0, H, 0], [0, 0.3, 1], 4], [[L, 0, -W], [-2 * L, 0, 0], [0, H, 0], [0, 0.3, -1], 4], [[-L, H, W], [2 * L, 0, 0], [0, 0, -2 * W], [0, 1, 0], 4], [[L, 0, W], [0, 0, -2 * W], [0, H, 0], [1, 0.3, 0], 2], [[-L, 0, -W], [0, 0, 2 * W], [0, H, 0], [-1, 0.3, 0], 2]]) for (let k = 0; k < na; k++) {
      B.next(SLOT.ivy);
      const q = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([s, t]) => {
        const f = (k + s) / na, p = V3(o[0] + a[0] * f + b[0] * t, o[1] + a[1] * f + b[1] * t, o[2] + a[2] * f + b[2] * t).multiplyScalar(0.94);
        B.tone = 0.16 + 0.34 * (p.y / H);
        const [u, v] = slotUV(SLOT.ivy, 0.26 + 0.48 * s, 0.24 + 0.5 * t);
        return B.vert(p, V3(...N).normalize(), u, v, 0.05);
      });
      B.tri(q[0], q[1], q[2]); B.tri(q[0], q[2], q[3]);
    }
    for (let k = 0; k < n; k++) {
      const side = [0, 1, -1][k % 3], i = set[k % 3]++, u = ((i + 0.2 + 0.6 * R()) / Math.ceil(n / 3)) * 2 - 1, v = (i * 0.618034 + R() * 0.15) % 1; // (evenly over each face)
      const y = side ? H * (0.1 + 0.84 * v) : H * (0.97 + 0.03 * Math.sin(u * 5)), p = V3(u * L * 0.97, y, side ? side * W : (v * 2 - 1) * W * 0.85);
      const N = V3(0, side ? 0.3 + 0.7 * (y / H) ** 3 : 1, side || (v * 2 - 1) * 0.5).normalize(), shoot = !far && !side && R() < 0.2;
      B.tone = side ? 0.36 + 0.5 * (y / H) : 0.92 + 0.08 * R();
      B.card(p.add(V3(0, shoot ? 0.05 : 0, 0)), N.clone().addScaledVector(dirOf(R), shoot ? 0.7 : 0.32).normalize(), (far ? 0.42 : 0.24) * (0.8 + R() * 0.4), k % 4 === 0 ? SLOT.hedge : SLOT.small, R() * 6.28, N, 0.92, 0.25);
    }
    if (flowers && !far) for (let k = 0; k < 10; k++) { const s = k % 2 ? 1 : -1, N = V3(0, 0.8, s * 0.6).normalize(); B.tone = 0.95; B.card(V3((k / 9 * 2 - 1) * L * 0.92, 0.15 + R() * 0.06, s * (W + 0.03)), N.clone().addScaledVector(dirOf(R), 0.25).normalize(), 0.2 + R() * 0.07, SLOT.flowers, R() * 6.28, N, 0.8, 0.2); }
    B.tone = 1;
  };
}
function grass(B, R, far) {
  const n = far ? 3 : 10;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * 3.14 + R() * 0.4, r = 0.08 + R() * 0.34, weed = k % 5 === 4;
    const foot = V3(Math.cos(a * 2) * r, -0.05, Math.sin(a * 2) * r), side = V3(Math.cos(a), 0, Math.sin(a));
    const dir = V3(Math.cos(a * 2) * 0.28 + (R() - 0.5) * 0.3, 1, Math.sin(a * 2) * 0.28 + (R() - 0.5) * 0.3), h = (weed ? 0.42 : 0.7) * (0.6 + R() * 0.5);
    B.tone = 0.7 + R() * 0.3;
    B.blade(foot, dir, side, h, h * (weed ? 1.1 : 1.8), weed ? SLOT.weeds : SLOT.grass, V3(Math.cos(a * 2) * 0.4, 1, Math.sin(a * 2) * 0.4).normalize(), 1, 0, 0, 0.8, 0.85);
  }
  B.tone = 1;
}
// the plants standing in the street kit's own boxes and pots (streetProps.js): only what grows out of them, at the
// height of the soil, over the kit's round clumps (which stay as the dim inside). list: [x, y, z, r]
function potted(list, { flowers = 0.2, trail = 0.4 } = {}) {
  return (B, R, far) => {
    list.forEach(([x, y, z, r], i) => {
      const c = V3(x, y, z), slot = [SLOT.hedge, SLOT.small, SLOT.fern][i % 3];
      puff(B, R, { c, r, sq: 0.95, cc: V3(0, y, 0), rad: V3(1, 1, 1), n: far ? 4 : 11, slot, slot2: SLOT.hedge, size: r * (far ? 2 : 1.25), w: 0.3 });
      if (far) return;
      if (R() < flowers * 2) { B.tone = 1; B.card(V3(x + (R() - 0.5) * r, y + r * 0.8, z + r * 0.45), V3(R() - 0.5, 1, 0.8).normalize(), r * 1.1, SLOT.flowers, R() * 6.28, V3(0, 0.8, 0.5).normalize(), 0.7, 0.3); }
      for (let k = 0; k < 2; k++) { const a = R() * 6.28, h = r * (1.7 + R() * 0.7); B.tone = 0.95; B.blade(V3(x + Math.cos(a) * r * 0.4, y - r * 0.2, z + Math.sin(a) * r * 0.4), V3(Math.cos(a) * 0.35, 1, Math.sin(a) * 0.35), V3(-Math.sin(a), 0, Math.cos(a)), h, h * 1.1, SLOT.grass, V3(0, 1, 0.3).normalize(), 1, 0, 0, 0.6, 0.7); }
      if (R() < trail) { const s = R() < 0.5 ? 1 : -1; B.tone = 0.85; B.blade(V3(x + (R() - 0.5) * r, y - r * 0.1, z + s * r * 0.95), V3(0, -1, s * 0.2), V3(1, 0, 0), r * 1.5, r * 0.55, SLOT.strand2, V3(0, 0.4, s).normalize(), 1, 0, 0.1, 0.5, 0.85); }
    });
    B.tone = 1;
  };
}
function tropical(B, R, far) {
  broadleaf({ h: 11, slot: SLOT.tropical, slot2: SLOT.broad2, w: 0.4, cy: 0.26, trunk: 0.5, r: 0.28, bark: BARK.grey, lean: 0.04, size: 0.23, puffs: 11, per: 12, low: -0.4 })(B, R, far);
}

const RECIPES = {
  oak: broadleaf({ h: 11, slot: SLOT.broad, slot2: SLOT.broad2, w: 0.4, cy: 0.36, r: 0.26, puffs: 13, per: 15, size: 0.19, pr: 0.5 }),
  // zelkova: a vase, its boughs leaving low and fanning up to a wide flat-topped crown
  zelkova: broadleaf({ h: 10, slot: SLOT.broad, slot2: SLOT.broad2, w: 0.42, cy: 0.34, trunk: 0.26, r: 0.24, bark: BARK.grey, puffs: 13, per: 15, size: 0.19, low: -0.35, boughs: 10 }),
  // ginkgo: tall and narrow, its puffs climbing the leader
  ginkgo: broadleaf({ h: 12, slot: SLOT.ginkgo, w: 0.21, cy: 0.42, trunk: 0.2, r: 0.2, bark: BARK.grey, puffs: 13, per: 14, size: 0.145, low: -0.72, pr: 0.56, spread: 0.66 }),
  // London plane: a clean mottled trunk, a big high crown of broad lobed leaves
  plane: broadleaf({ h: 14, slot: SLOT.plane, w: 0.32, cy: 0.33, trunk: 0.36, r: 0.25, bark: BARK.plane, puffs: 14, per: 13, size: 0.15, low: -0.6, boughs: 10 }),
  birch: broadleaf({ h: 12, slot: SLOT.small, w: 0.22, cy: 0.38, trunk: 0.32, r: 0.14, bark: BARK.birch, lean: 0.08, puffs: 12, per: 12, size: 0.13, low: -0.8, spread: 0.74, pr: 0.42, sq: 1 }),
  maple_jp: broadleaf({ h: 6, slot: SLOT.maple, w: 0.55, cy: 0.3, trunk: 0.32, r: 0.12, lean: 0.12, puffs: 11, per: 13, size: 0.22, low: -0.3, sq: 0.55, boughs: 9 }),
  cherry_bloom: broadleaf({ h: 7, slot: SLOT.blossom, w: 0.6, cy: 0.3, trunk: 0.28, r: 0.2, lean: 0.1, puffs: 13, per: 14, size: 0.21, low: -0.3, sq: 0.68, boughs: 10 }),
  cherry_leaf: broadleaf({ h: 7, slot: SLOT.small, slot2: SLOT.broad2, w: 0.58, cy: 0.3, trunk: 0.28, r: 0.2, lean: 0.1, puffs: 13, per: 14, size: 0.2, low: -0.3, sq: 0.68, boughs: 10 }),
  olive: broadleaf({ h: 6, slot: SLOT.olive, w: 0.48, cy: 0.32, trunk: 0.3, r: 0.22, bark: BARK.grey, lean: 0.14, puffs: 11, per: 14, size: 0.2 }),
  acacia: broadleaf({ h: 8, slot: SLOT.small, w: 0.75, cy: 0.13, trunk: 0.6, r: 0.18, puffs: 12, per: 11, size: 0.19, low: 0.1, sq: 0.4, spread: 0.8, boughs: 10 }),
  fir: conifer({ h: 16, w: 0.24, tiers: 10, per: 12 }),
  cypress: conifer({ h: 12, w: 0.1, tiers: 13, per: 7, low: 0.07, steep: 1.6 }),
  pine_jp: pineJp,
  palm,
  tropical,
  bamboo,
  cactus,
  scrub: bush({ h: 1.3, slot: SLOT.hedge, slot2: SLOT.fern, w: 0.75 }),
  shrub: bush({ h: 1.2, slot: SLOT.hedge, w: 0.62, box: true }),
  hedge_run: hedgeRun(false),
  hedge_bloom: hedgeRun(true),
  grass,
  // (blender/build_street.py planter, planter_long, plants, plant_tall, styro_garden: the same places)
  pot_box: potted([[-0.26, 0.60, 0, 0.23], [0.04, 0.68, 0, 0.27], [0.3, 0.60, 0, 0.21]], { flowers: 0.35, trail: 0.6 }),
  pot_long: potted([[-0.68, 0.64, 0, 0.23], [-0.34, 0.70, 0, 0.25], [0.02, 0.66, 0, 0.24], [0.36, 0.71, 0, 0.25], [0.7, 0.64, 0, 0.22]], { flowers: 0.2, trail: 0.6 }),
  pot_door: potted([[-0.3, 0.70, 0.05, 0.30], [0.12, 0.58, 0.1, 0.23], [0.42, 0.45, 0, 0.18]], { flowers: 0.3, trail: 0.2 }),
  pot_tall: potted([[0.02, 1.52, -0.02, 0.27], [-0.13, 1.33, 0.06, 0.20], [0.17, 1.28, -0.06, 0.19]], { flowers: 0, trail: 0 }),
  pot_styro: potted([[-0.55, 0.36, 0, 0.14], [-0.34, 0.37, 0, 0.13], [0, 0.38, 0, 0.15], [0.22, 0.36, 0, 0.14], [0.6, 0.36, 0, 0.15]], { flowers: 0.3, trail: 0.2 }),
  // the garden's own (Eden): a flowering bush
  flowering: bush({ h: 1.1, slot: SLOT.small, slot2: SLOT.hedge, w: 0.8, flowers: true }),
};

// one built plant, 1 m tall, centred: { geo, far }
export function buildPlant(name, seed = 1) {
  const make = (far) => {
    const B = new Builder();
    RECIPES[name](B, rng(seed * 7919 + name.length * 131 + name.charCodeAt(0)), far);
    const g = B.geometry();
    g.computeBoundingBox();
    // (unit height above its root, which stays where it's planted: not the box's middle, which for a leaning pine
    // or a one-sided crown is a metre or two off the trunk, nor lifted by the foot that runs into the ground)
    const h = g.boundingBox.max.y || 1;
    g.scale(1 / h, 1 / h, 1 / h);
    g.computeBoundingSphere();
    g.userData.height = h; // (as built, m)
    return g;
  };
  return { geo: make(false), far: make(true) };
}
export const RECIPE_NAMES = Object.keys(RECIPES);

// ---------------------------------------------------------------- materials outside the street (Eden)
// the street draws the plants with its own toon material (osmShaders foliageMaterial); elsewhere this one: lit by
// the scene's own lights, with the same crown-shaped normals (not flipped on the cards' back faces) and the sway
export function foliageStd(opts = {}) {
  const m = new THREE.MeshStandardMaterial({ map: foliageAtlas(), roughness: 0.78, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.5, vertexColors: true, ...opts });
  m.name = 'foliage-std';
  const uTime = { value: 0 };
  m.userData.uTime = uTime;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    patchFoliage(sh);
    // leaves let light through: the shadow side of a crown keeps some of the colour it would have lit
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n  reflectedLight.indirectDiffuse += diffuseColor.rgb * 0.14;');
  };
  m.customProgramCacheKey = () => 'foliage-std';
  return m;
}
// shared shader edits: the wind, the crown's normals kept on both faces, and what the vertex colour means (see the top)
export function patchFoliage(sh, street = false) {
  sh.uniforms.uWindDir = WIND_DIR;
  sh.vertexShader = sh.vertexShader
    .replace('void main() {', `attribute float aWind;\nuniform float uTime; uniform vec2 uWindDir;\nvarying vec3 vLeaf; varying float vPlant;
// THE WIND, in three layers, as a push in metres on something s metres tall: gusts, broad waves that cross the street at
// 6 m/s (about 25 m from one to the next) and lean whole crowns over in turn; the boughs, each swinging in its own
// time; and the leaves' own quick flutter, which a gust stirs up. Between gusts it dies almost away.
vec3 leafWind(vec3 w, float a, float s, float rnd) {
  vec2 dir = uWindDir;
  float d = dot(w.xz, dir), c = dot(w.xz, vec2(-dir.y, dir.x)), t = uTime;
  float g = 0.5 + 0.5 * sin((d - 6.0 * t) * 0.2513 + 0.9 * sin(c * 0.09 + t * 0.21));
  g = 0.22 + 0.78 * g * g * (0.62 + 0.38 * sin(t * 0.37 + c * 0.03));
  float amp = a * (0.018 + 0.012 * s), sw = sin(t * (1.1 + rnd * 0.7) + rnd * 6.28 + d * 0.3);
  vec2 lean = dir * (g * 1.25 + sw * 0.45 * (0.4 + g)) + vec2(-dir.y, dir.x) * sin(t * 0.9 + rnd * 9.0) * 0.35;
  vec3 o = vec3(lean.x, -0.25 * g + 0.2 * sw, lean.y) * amp;
  float f = t * (5.0 + rnd * 3.0) + dot(w, vec3(3.1, 4.3, 2.7));
  return o + vec3(sin(f), cos(f * 1.13), sin(f * 0.87 + 1.0)) * 0.012 * a * (0.25 + g);
}
void main() {`)
    .replace('#include <color_vertex>', `#include <color_vertex>
  vLeaf = color.rgb;
  vColor.rgb = vec3(${street ? '1.0' : '0.45 + 0.55 * color.r'});
  #ifdef USE_INSTANCING_COLOR
    vColor.rgb *= instanceColor.rgb;
  #endif
  vPlant = 0.0;
  #ifdef USE_INSTANCING
    vPlant = fract(sin(dot(floor(instanceMatrix[0].xz * 97.0), vec2(12.9898, 78.233))) * 43758.5453);
  #endif`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
  if (aWind > 0.0) {
    #ifdef USE_INSTANCING
      // (the push is the world's: turned back into the plant's own frame)
      mat3 im = mat3(instanceMatrix); vec3 s2 = vec3(dot(im[0], im[0]), dot(im[1], im[1]), dot(im[2], im[2]));
      vec3 wo = leafWind((modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz, aWind, sqrt(s2.y), color.b);
      transformed += (wo * im) / s2;
    #else
      transformed += leafWind((modelMatrix * vec4(position, 1.0)).xyz, aWind, 1.5, color.b);
    #endif
  }`);
  sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'varying vec3 vLeaf; varying float vPlant;\nvoid main() {')
    .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize(vNormal); nonPerturbedNormal = normal;')
    // the leaves hold their shape with distance: each smaller mip averages a leaf's edge with the gaps round it, so
    // its alpha sinks under the 0.5 cut and a crown 300 m off thinned to a few scraps on a bare trunk. Alpha is raised
    // by the mip level the pixel reads from (the coverage the full-size leaves had)
    .replace('#include <map_fragment>', `#include <map_fragment>
  #ifdef USE_MAP
  {
    vec2 tq = vMapUv * vec2(textureSize(map, 0));
    vec2 qx = dFdx(tq), qy = dFdy(tq);
    float lod = 0.5 * log2(max(max(dot(qx, qx), dot(qy, qy)), 1e-8));
    diffuseColor.a *= 1.0 + max(0.0, lod) * 0.25;
  }
  #endif`);
}

// one shared Eden material (its sway clock: tickFoliage)
let shared = null;
export function foliageShared() { return (shared ||= foliageStd()); }
export function tickFoliage(t) { if (shared) shared.userData.uTime.value = t; }
