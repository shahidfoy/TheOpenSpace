import * as THREE from 'three';
import { foliageAtlas, slotUV, barkUV, SLOT, BARK } from './atlas.js';

// THE PLANTS, BUILT HERE: every species the world grows (vegetation.js SPECIES), made at start-up from tapered bark
// tubes and leaf cards painted in the foliage atlas (atlas.js), in the street's anime look: a crown is a cloud of
// leaf clumps whose normals point out from the crown's centre (not from each flat card), so the toon light shades
// the whole crown as one soft rounded mass (lit side, a hard terminator, shadow side), the way hand-painted trees
// read in the references; the cards' own painted tones give the leaf detail inside it. Each plant comes in two
// levels: the full one near you and a light one (a dozen big cards) for the distance. aWind (0 at the root, 1 at
// the leaf tips) drives the sway in the material.
//
// Every plant is built at its real size, then stood on y = 0 around the origin and scaled to 1 m tall (instances
// scale it to the species' height), so it drops in where the earlier generated models stood.

function rng(s) { return () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------- a geometry under construction
export class Builder {
  // tone: the shade baked into the vertices written next (1 in the open, darker deep in a crown and under it)
  constructor() { this.p = []; this.n = []; this.uv = []; this.w = []; this.c = []; this.i = []; this.tone = 1; }
  get count() { return this.p.length / 3; }
  vert(p, n, u, v, w) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.uv.push(u, v); this.w.push(w); this.c.push(this.tone, this.tone, this.tone); return this.count - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }

  // a tapered tube along pts [{ p: Vector3, r }], bark strip `strip`, `sides` round; w0, w1: the sway at its ends
  tube(pts, strip, sides = 6, w0 = 0, w1 = 0.2, vScale = 0.25) {
    const rings = [];
    let along = 0;
    for (let k = 0; k < pts.length; k++) {
      const P = pts[k].p, d = (k < pts.length - 1 ? pts[k + 1].p.clone().sub(P) : P.clone().sub(pts[k - 1].p)).normalize();
      if (k) along += P.distanceTo(pts[k - 1].p);
      const a = Math.abs(d.y) < 0.95 ? V3(0, 1, 0) : V3(1, 0, 0);
      const s = a.clone().cross(d).normalize(), t = d.clone().cross(s).normalize();
      const ring = [];
      for (let j = 0; j <= sides; j++) {
        const ang = (j / sides) * Math.PI * 2, nrm = s.clone().multiplyScalar(Math.cos(ang)).add(t.clone().multiplyScalar(Math.sin(ang)));
        const [u, v] = barkUV(strip, j / sides, (along * vScale) % 1);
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

// ---------------------------------------------------------------- the crown: leaf clumps over an ellipsoid
// c: centre, rad: radii (x, y, z), n: clumps, slot, size: clump card size; tips: branch ends the clumps also gather on
function crown(B, R, o) {
  const { c, rad, n, slot, size, flat = 0 } = o;
  const out = (p) => { const d = p.clone().sub(c); d.x /= rad.x; d.y /= rad.y; d.z /= rad.z; d.y += 0.25 + flat; return d.normalize(); };
  for (let k = 0; k < n; k++) {
    const d = dirOf(R);
    if (!o.full && d.y < -0.55 + flat) d.y = -d.y * 0.4; // (thin underneath: you see up into the crown)
    const depth = 0.62 + Math.pow(R(), 0.6) * 0.38;
    const p = V3(c.x + d.x * rad.x * depth, c.y + d.y * rad.y * depth, c.z + d.z * rad.z * depth);
    const N = out(p);
    // a clump: two cards, one facing out, one crossing it
    const f = N.clone().add(dirOf(R).multiplyScalar(0.55)).normalize();
    const s = size * (0.75 + R() * 0.5), dt = (depth - 0.62) / 0.38;
    B.tone = (0.62 + 0.38 * dt) * (0.8 + 0.2 * Math.max(0, d.y + 0.2));
    B.card(p, f, s, slot, R() * 6.28, N, 0.85, 0.6 + 0.4 * depth);
    if (o.cross !== false) {
      const f2 = f.clone().cross(dirOf(R)).normalize();
      B.tone *= 0.88;
      B.card(p.clone().addScaledVector(N, -s * 0.12), f2, s * 0.9, slot, R() * 6.28, N, 0.9, 0.6 + 0.4 * depth);
    }
  }
  // a dark core, so you never see daylight straight through the middle of a crown
  if (o.core !== false) for (let k = 0; k < Math.round(n * 0.22); k++) {
    const d = dirOf(R), depth = 0.3 + R() * 0.3;
    const p = V3(c.x + d.x * rad.x * depth, c.y + d.y * rad.y * depth, c.z + d.z * rad.z * depth);
    B.tone = 0.5;
    B.card(p, dirOf(R), size * 1.15, slot, R() * 6.28, out(p), 0.95, 0.5);
  }
  B.tone = 1;
}

// branches from the trunk top out to points in the crown: [{ p, r }] paths
function branches(B, R, base, c, rad, n, r0, strip, rise = 0.2) {
  const tips = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + R() * 0.6, up = 0.15 + R() * 0.55;
    const end = V3(c.x + Math.cos(a) * rad.x * 0.72, c.y + (up - 0.2) * rad.y * 0.8, c.z + Math.sin(a) * rad.z * 0.72);
    const start = base.clone().add(V3(0, R() * rise, 0));
    const mid = start.clone().lerp(end, 0.5).add(V3(0, rad.y * 0.12, 0));
    B.tube([{ p: start, r: r0 }, { p: mid, r: r0 * 0.55 }, { p: end, r: r0 * 0.18 }], strip, 5, 0.05, 0.45);
    tips.push(end);
  }
  return tips;
}

function trunk(B, R, h, r, strip, lean = 0.06, sides = 8, segs = 5) {
  const pts = [];
  const la = R() * 6.28;
  for (let k = 0; k <= segs; k++) {
    const t = k / segs;
    // (its foot runs on 0.4 m into the ground: planted, not standing on it, where the ground dips under it)
    pts.push({ p: V3(Math.cos(la) * lean * h * t * t + Math.sin(t * 7 + la) * r * 0.25 * t, k === 0 ? -0.4 : h * t, Math.sin(la) * lean * h * t * t), r: r * (1.25 - 0.55 * t) * (k === 0 ? 1.25 : 1) });
  }
  B.tube(pts, strip, sides, 0, 0.05, 0.4 / r * 0.12);
  return pts[pts.length - 1].p;
}

// ---------------------------------------------------------------- the species
// each: (B, R, far) builds the plant at real size (m)
function broadleaf(o) {
  return (B, R, far) => {
    const H = o.h, tr = o.trunk ?? 0.38, top = trunk(B, R, H * tr, o.r ?? 0.22, o.bark ?? BARK.brown, o.lean ?? 0.05, far ? 4 : 8, far ? 1 : 5);
    const rad = V3(H * (o.w ?? 0.36), H * (o.cy ?? 0.32), H * (o.w ?? 0.36));
    const c = V3(top.x, H - rad.y, top.z);
    if (!far) branches(B, R, top.clone().add(V3(0, -H * 0.05, 0)), c, rad, o.branches ?? 6, (o.r ?? 0.22) * 0.55, o.bark ?? BARK.brown);
    crown(B, R, { c, rad, n: far ? 7 : o.clumps ?? 80, slot: o.slot, size: H * (far ? 0.5 : o.size ?? 0.22), flat: o.flat ?? 0, cross: !far || undefined, core: !far });
    // a few smaller sub-crowns lower down break the outline
    if (!far) for (let k = 0; k < (o.lobes ?? 3); k++) {
      const a = R() * 6.28, lc = c.clone().add(V3(Math.cos(a) * rad.x * 0.6, -rad.y * (0.35 + R() * 0.3), Math.sin(a) * rad.z * 0.6));
      crown(B, R, { c: lc, rad: rad.clone().multiplyScalar(0.45), n: Math.round((o.clumps ?? 80) * 0.14), slot: o.slot, size: H * (o.size ?? 0.22) * 0.8 });
    }
  };
}
function conifer(o) {
  return (B, R, far) => {
    const H = o.h;
    trunk(B, R, H * 0.96, o.r ?? 0.2, o.bark ?? BARK.pine, 0.01, far ? 4 : 7, far ? 1 : 4);
    const tiers = far ? 4 : o.tiers ?? 9;
    for (let k = 0; k < tiers; k++) {
      const t = k / (tiers - 1), y = H * ((o.low ?? 0.2) + t * (0.98 - (o.low ?? 0.2))), w = H * (o.w ?? 0.26) * Math.pow(1 - t, 0.85) + 0.25;
      const c = V3(0, y, 0), n = far ? 3 : Math.max(5, Math.round(o.per ?? 12 * (1 - t * 0.6)));
      for (let q = 0; q < n; q++) {
        const a = (q / n) * 6.28 + R() * 0.7, d = V3(Math.cos(a), -0.25 - R() * 0.2, Math.sin(a)).normalize();
        const p = c.clone().addScaledVector(V3(Math.cos(a), 0, Math.sin(a)), w * (0.5 + R() * 0.45));
        const N = V3(Math.cos(a), 0.55, Math.sin(a)).normalize();
        const s = (w * 0.9 + 0.6) * (far ? 1.6 : 1);
        B.card(p, N.clone().add(V3(0, 0.6, 0)).normalize(), s, SLOT.needle, R() * 6.28, N, 0.85, 0.3 + 0.7 * t);
        if (!far) B.card(p.clone().add(V3(0, 0.1, 0)), d.clone().cross(V3(0, 1, 0)).normalize(), s * 0.8, SLOT.needle, R() * 6.28, N, 0.9, 0.3 + 0.7 * t);
      }
    }
    B.card(V3(0, H * 0.99, 0), V3(1, 0.2, 0).normalize(), H * 0.12, SLOT.needle, 0, V3(0, 1, 0), 0.8, 1);
  };
}
// Japanese black pine: a trunk leaning as it climbs (up straight out of the ground, then over: it was 30° off the
// ground from its very foot, and with its pads off to one side it read as a broken trunk tipping over) with flat
// cloud-pruned pads
function pineJp(B, R, far) {
  const H = 8;
  const pts = [], la = R() * 6.28;
  for (let k = 0; k <= 5; k++) { const t = k / 5, o = t * t * 1.1; pts.push({ p: V3(Math.cos(la) * o, k === 0 ? -0.4 : H * 0.75 * t, Math.sin(la) * o), r: 0.3 * (1.2 - 0.6 * t) }); }
  B.tube(pts, BARK.pine, far ? 4 : 7, 0, 0.05, 0.3);
  const pads = far ? 4 : 7;
  for (let k = 0; k < pads; k++) {
    const t = k / (pads - 1), base = pts[Math.min(5, 2 + Math.round(t * 3))].p;
    const a = la + (k % 2 ? 1 : -1) * (0.8 + R() * 1.4) + (k === pads - 1 ? 3.14 : 0);
    const reach = k === pads - 1 ? 0 : 1.2 + R() * 1.6;
    const c = base.clone().add(V3(Math.cos(a) * reach, 0.4 + R() * 0.8 + t * 1.2, Math.sin(a) * reach));
    if (!far && reach) B.tube([{ p: base, r: 0.12 }, { p: c, r: 0.05 }], BARK.pine, 4, 0.05, 0.4);
    crown(B, R, { c, rad: V3(1.5 + R() * 0.6, 0.55, 1.5 + R() * 0.6), n: far ? 3 : 14, slot: SLOT.needle, size: 1.4, flat: 0.5, cross: !far || undefined });
  }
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
// a bush: a ground-hugging crown on no trunk; box: the clipped hedge in a planter
function bush(o) {
  return (B, R, far) => {
    const H = o.h, rad = V3(H * (o.w ?? 0.8), H * 0.5, H * (o.w ?? 0.8));
    if (o.box) {
      const n = far ? 6 : o.clumps ?? 34;
      for (let k = 0; k < n; k++) {
        const side = Math.floor(R() * 5), u = R() * 2 - 1, v = R() * 2 - 1;
        const N = side === 4 ? V3(0, 1, 0) : [V3(1, 0, 0), V3(-1, 0, 0), V3(0, 0, 1), V3(0, 0, -1)][side];
        const p = side === 4 ? V3(u * rad.x * 0.85, H * 0.95, v * rad.z * 0.85) : N.clone().multiplyScalar(rad.x * 0.92).add(V3(N.z * u * rad.x * 0.85, H * (0.3 + 0.32 * (v + 1)), N.x * u * rad.z * 0.85));
        const Nn = N.clone().add(V3(0, 0.6, 0)).add(p.clone().multiplyScalar(0.25 / rad.x)).normalize();
        B.card(p, N.clone().add(dirOf(R).multiplyScalar(0.5)).normalize(), H * 0.75, o.slot, R() * 6.28, Nn, 0.9, 0.4);
      }
      return;
    }
    crown(B, R, { c: V3(0, H * 0.48, 0), rad, n: far ? 5 : o.clumps ?? 26, slot: o.slot, size: H * (far ? 1.2 : 0.75), cross: !far || undefined, full: true, core: !far });
    if (o.flowers && !far) crown(B, R, { c: V3(0, H * 0.6, 0), rad: rad.clone().multiplyScalar(0.95), n: 8, slot: SLOT.flowers, size: H * 0.6, cross: false });
  };
}
function grass(B, R, far) {
  const n = far ? 3 : 9;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * 3.14 + R() * 0.4, r = R() * 0.25;
    const foot = V3(Math.cos(a * 2) * r, 0, Math.sin(a * 2) * r), side = V3(Math.cos(a), 0, Math.sin(a));
    const dir = V3((R() - 0.5) * 0.3, 1, (R() - 0.5) * 0.3);
    B.blade(foot, dir, side, 0.7 * (0.7 + R() * 0.4), 0.9, k % 4 === 3 ? SLOT.fern : SLOT.grass, V3(Math.cos(a * 2), 0.8, Math.sin(a * 2)).normalize(), 1, 0, 0, 1, 0.5);
  }
}
function tropical(B, R, far) {
  const H = 11;
  const top = trunk(B, R, H * 0.55, 0.28, BARK.grey, 0.04, far ? 4 : 8, far ? 1 : 5);
  const c = V3(top.x, H * 0.75, top.z), rad = V3(H * 0.38, H * 0.25, H * 0.38);
  if (!far) branches(B, R, top, c, rad, 5, 0.14, BARK.grey);
  crown(B, R, { c, rad, n: far ? 7 : 52, slot: SLOT.tropical, size: H * (far ? 0.42 : 0.24), cross: !far || undefined });
  if (!far) crown(B, R, { c: c.clone().add(V3(0, rad.y * 0.4, 0)), rad: rad.clone().multiplyScalar(0.7), n: 22, slot: SLOT.broad, size: H * 0.2 });
}

const RECIPES = {
  oak: broadleaf({ h: 11, slot: SLOT.broad, w: 0.42, cy: 0.33, clumps: 90, size: 0.21, r: 0.32, lobes: 4 }),
  zelkova: broadleaf({ h: 10, slot: SLOT.broad, w: 0.4, cy: 0.36, trunk: 0.3, clumps: 85, size: 0.21, branches: 7, flat: 0.15 }),
  ginkgo: broadleaf({ h: 12, slot: SLOT.ginkgo, w: 0.22, cy: 0.4, trunk: 0.25, clumps: 75, size: 0.17, lobes: 4 }),
  birch: broadleaf({ h: 12, slot: SLOT.small, w: 0.22, cy: 0.38, trunk: 0.35, clumps: 70, size: 0.15, r: 0.15, bark: BARK.birch, lean: 0.1 }),
  maple_jp: broadleaf({ h: 6, slot: SLOT.maple, w: 0.55, cy: 0.3, trunk: 0.35, clumps: 70, size: 0.26, r: 0.13, flat: 0.25, lean: 0.12, branches: 7 }),
  cherry_bloom: broadleaf({ h: 7, slot: SLOT.blossom, w: 0.6, cy: 0.3, trunk: 0.32, clumps: 85, size: 0.26, r: 0.18, flat: 0.2, branches: 8, lean: 0.1 }),
  cherry_leaf: broadleaf({ h: 7, slot: SLOT.small, w: 0.58, cy: 0.3, trunk: 0.32, clumps: 80, size: 0.25, r: 0.18, flat: 0.2, branches: 8, lean: 0.1 }),
  olive: broadleaf({ h: 6, slot: SLOT.olive, w: 0.5, cy: 0.3, trunk: 0.36, clumps: 70, size: 0.26, r: 0.22, bark: BARK.grey, lean: 0.16, flat: 0.1 }),
  acacia: broadleaf({ h: 8, slot: SLOT.small, w: 0.75, cy: 0.12, trunk: 0.68, clumps: 70, size: 0.24, r: 0.18, flat: 0.55, branches: 6, lobes: 2 }),
  fir: conifer({ h: 16, w: 0.24, tiers: 10, per: 12 }),
  cypress: conifer({ h: 12, w: 0.11, tiers: 11, per: 8, low: 0.05 }),
  pine_jp: pineJp,
  palm,
  tropical,
  bamboo,
  cactus,
  scrub: bush({ h: 1.3, slot: SLOT.fern, w: 0.75, clumps: 22 }),
  shrub: bush({ h: 1.2, slot: SLOT.small, w: 0.62, box: true, clumps: 38 }),
  grass,
  // the garden's own (Eden): a flowering bush
  flowering: bush({ h: 1.1, slot: SLOT.small, w: 0.8, clumps: 24, flowers: true }),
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
// shared shader edits: sway by aWind, and the crown's normals kept on both faces
export function patchFoliage(sh) {
  sh.vertexShader = sh.vertexShader
    .replace('void main() {', 'attribute float aWind;\nuniform float uTime;\nvoid main() {')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
  {
    vec3 wo = vec3(0.0);
    #ifdef USE_INSTANCING
      wo = instanceMatrix[3].xyz;
    #endif
    wo += modelMatrix[3].xyz;
    float ph = dot(wo.xz, vec2(0.13, 0.17));
    float sw = sin(uTime * 1.3 + ph) * 0.6 + sin(uTime * 2.9 + ph * 1.7 + position.y * 3.0) * 0.4;
    transformed.x += sw * 0.022 * aWind;
    transformed.z += cos(uTime * 1.1 + ph * 1.3) * 0.016 * aWind;
    transformed.y += sin(uTime * 3.7 + position.x * 9.0 + ph) * 0.006 * aWind;
  }`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize(vNormal); nonPerturbedNormal = normal;')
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
