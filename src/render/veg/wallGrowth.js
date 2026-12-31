import * as THREE from 'three';
import { Builder } from './foliage.js';
import { SLOT, BARK } from './atlas.js';

// GREEN WALLS: ivy climbing up from the foot of a wall in fingers of uneven height, and vines spilling down from a
// roof edge or a high planter, built from the foliage atlas's ivy and hanging-strand cards. Shared by Eden (whole
// walls, built straight into one mesh per room) and the street (a few stock patches, instanced onto the real
// building walls near you: facadeKit.js, and PLATEAU's surveyed buildings: plateau.js).
// Every piece is one flat card of four corners (the stock patches are sorted by it, see ivyProto).
//
// A wall is given by a foot point `o` (the start of the stretch, on the ground), `along` (unit, the stretch's
// direction), `out` (unit, away from the wall), its width w and height h. Cards lie a few cm proud of the wall,
// facing out, their normals tipped up a little so the sun picks out the top of each leaf mass.

function rng(s) { return () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export { rng as growthRng };
const UP = new THREE.Vector3(0, 1, 0);

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// CLIMBING IVY, grown rather than laid: a few woody stems leave the ground near one another, wander up the wall and
// fork, and leaves gather where the stems are: deep and overlapping low down by the old wood, standing off the wall,
// then a flatter layer, then single sprigs and bare stem at the growing tips. So a patch has no straight side and no
// even leaf size, and the wall shows through at its edges. `cover` 0..1: how far up the tallest stem gets; `dense`:
// how closely it is leaved
export function ivyClimb(B, R, { o, along, out, w, h, cover = 0.8, dense = 1, size = 1, foot = true }) {
  const at = (x, y, z) => o.clone().addScaledVector(along, x).addScaledVector(UP, y).addScaledVector(out, z);
  const top = h * cover, step = 0.42, nodes = [], stalks = [];
  const grow = (x, y, a, len, th, fork) => {
    for (let l = 0; l < len; l += step) {
      const t = l / len, x1 = x + Math.sin(a) * step, y1 = y + Math.cos(a) * step;
      if (x1 < 0.15 || x1 > w - 0.15 || y1 > top || y1 < 0) { a = x1 < 0.15 ? 0.5 : x1 > w - 0.15 ? -0.5 : a * 0.3; if (y1 > top) break; continue; }
      const k = th * (1 - t * 0.85);
      stalks.push([x, y, x1, y1, k]);
      nodes.push([x1, y1, k]);
      x = x1; y = y1;
      a = a * 0.86 + (R() - 0.5) * 0.85;
      if (fork > 0 && R() < 0.24) grow(x, y, a + (R() < 0.5 ? -1 : 1) * (0.6 + R() * 0.7), (len - l) * (0.35 + R() * 0.4), k * 0.8, fork - 1);
    }
  };
  // (two or three plants along a long stretch, not one hedge from end to end)
  const plants = Math.max(1, Math.round(w / 4.2));
  for (let p = 0; p < plants; p++) {
    const px = (p + 0.3 + R() * 0.4) / plants * w, tall = p === 0 ? 1 : 0.45 + R() * 0.55, n = 3 + Math.floor(R() * 2);
    for (let k = 0; k < n; k++) grow(Math.min(w - 0.2, Math.max(0.2, px + (k - n / 2) * 0.45)), 0, (k - (n - 1) / 2) * 0.38, top * tall * (k === (n >> 1) ? 1 : 0.45 + R() * 0.5), 1, 2);
  }
  // how thickly it grows at (x, y)
  // (looked up by where it stands: each square of 0.4 m has a list of the heaps that reach into it, in one flat row. All of
  // them for every leaf took six seconds over Shibuya)
  const Q = 0.4, heaps = new Map();
  for (const [nx, ny, k] of nodes) {
    const r = 0.42 + 0.62 * k, r2 = r / 0.85, j1 = Math.floor((ny + r2) / Q), i1 = Math.floor((nx + r) / Q);
    for (let i = Math.floor((nx - r) / Q); i <= i1; i++) for (let j = Math.floor((ny - r2) / Q); j <= j1; j++) { const q = i * 4096 + j, l = heaps.get(q); if (l) l.push(nx, ny, k, r); else heaps.set(q, [nx, ny, k, r]); }
  }
  const thick = (x, y) => { // (fullest at the foot, where the old wood is)
    const l = heaps.get(Math.floor(x / Q) * 4096 + Math.floor(y / Q)); if (!l) return 0;
    let m = 0; const low = y < 1.3 ? 2.1 : 1.5;
    for (let i = 0; i < l.length; i += 4) { const r = l[i + 3], dx = x - l[i], dy = (y - l[i + 1]) * 0.85, d2 = dx * dx + dy * dy; if (d2 < r * r) { const v = (1 - Math.sqrt(d2) / r) * (0.45 + 0.55 * l[i + 2]) * low; if (v > m) m = v; } }
    return m > 1 ? 1 : m;
  };
  const cell = 0.42 * Math.pow(dense, -0.26) * Math.max(0.8, Math.min(1.35, size));
  for (let row = 0, y = 0.12; y < top + 0.3; row++, y += cell * 0.82) for (let x = (row % 2) * cell / 2; x < w; x += cell) {
    const jx = x + (R() - 0.5) * cell * 0.9, jy = y + (R() - 0.5) * cell * 0.8, d = thick(jx, jy);
    if (d < 0.06 + R() * 0.16) continue;
    // it bulges where it is thick, and its leaves turn out over the bulge
    const gx = thick(jx + 0.25, jy) - thick(jx - 0.25, jy), gy = thick(jx, jy + 0.25) - thick(jx, jy - 0.25);
    const N = out.clone().addScaledVector(along, -gx * 1.5).addScaledVector(UP, 0.32 - gy * 0.8).normalize();
    const thin = d < 0.42, s = Math.min(size, 0.55 + size * 0.35) * (thin ? 0.42 + R() * 0.26 : 0.62 + 0.42 * d * (0.6 + R() * 0.6));
    // (tipped only as far as it stands off the wall: a leaf mat running into the wall is cut off along a straight line)
    const f = out.clone().addScaledVector(UP, 0.18).addScaledVector(V(R() - 0.5, R() - 0.4, R() - 0.5), thin ? 0.2 : 0.36).normalize();
    // (and stood off by as much as its tilt carries its corners back)
    const z = s * 0.62 * Math.sqrt(1 - Math.min(1, f.dot(out)) ** 2) + d * 0.10 * (0.6 + R() * 0.8);
    B.tone = Math.min(1, 0.42 + 0.34 * R() + (thin ? 0.2 : 0.18 * d) + 0.12 * (y / top));
    B.card(at(jx, jy, z), f, s, thin && R() < 0.75 ? SLOT.sprig : SLOT.ivy, (R() - 0.5) * 1.7, N, 0.85, 0.12 + 0.3 * R());
    // behind the thick of it a dim layer, so the bulge is full and not a shell
    if (d > 0.7 && R() < 0.3) { B.tone = 0.24; B.card(at(jx, jy, z * 0.4), out, size * 0.95, SLOT.ivy, R() * 6.28, N, 0.9, 0.08); }
    // a strand let go of the wall
    if (d > 0.35 && y > 1.6 && R() < 0.05) { const L = size * (0.5 + R() * 0.6); B.tone = 0.85; B.blade(at(jx, jy, z + 0.08), V(0, -1, 0).addScaledVector(out, 0.1), along, L, size * 0.24, R() < 0.5 ? SLOT.strand : SLOT.strand2, N, 1, 0, 0.2, 1.0, 0.85); }
  }
  // the wood: what joins the last sprigs to the rest, and a few old stems low down
  B.tone = 0.4;
  for (const [x0, y0, x1, y1, k] of stalks) if (k < 0.55 || R() < 0.2) B.stalk(at(x0, y0 - 0.03, 0.03 + 0.03 * k), at(x1, y1 + 0.03, 0.03 + 0.03 * k), (0.011 + 0.013 * k) * size, (0.010 + 0.012 * k) * size, BARK.stem, out);
  // at its foot: what else took root in the crack along the wall
  if (foot) wallFoot(B, R, { o, along, out, w: Math.max(...nodes.map((n) => (n[1] < 1 ? n[0] : 0)), 0.8), size: Math.min(1, size), dense: Math.min(1, dense * 1.6) });
  B.tone = 1;
}

// grass, weeds and a fern or two along a wall's foot, in clumps with gaps
export function wallFoot(B, R, { o, along, out, w, size = 1, dense = 1 }) {
  const ph = R() * 6.28;
  for (let x = 0.1; x < w; x += 0.26 / dense) {
    const g = 0.5 + 0.5 * Math.sin(x * 2.1 + ph) * Math.sin(x * 0.9 + ph * 2);
    if (R() > 0.25 + g * 0.8) continue;
    const q = R(), h = size * (0.16 + 0.26 * g) * (0.7 + R() * 0.6), p = o.clone().addScaledVector(along, x).addScaledVector(UP, 0.02).addScaledVector(out, 0.06 + R() * 0.16);
    const N = out.clone().addScaledVector(UP, 0.9).normalize();
    B.tone = 0.65 + 0.35 * R();
    if (q < 0.14) B.card(p.addScaledVector(UP, h * 0.45), N, h * 2.2, SLOT.fern, R() * 6.28, N, 0.85, 0.25);
    else B.blade(p, UP.clone().addScaledVector(out, 0.04 + R() * 0.16), along.clone().addScaledVector(out, (R() - 0.5) * 0.8), h, h * (q < 0.45 ? 1.1 : 1.8), q < 0.45 ? SLOT.weeds : SLOT.grass, N, 1, 0, 0, 0.5, 0.85);
  }
  B.tone = 1;
}

// VINES SPILLING over the top of a wall: a bank of leaves along the edge, thicker in places, and under each thick place
// a fall of strands, long in its middle and short at its sides, `reach` 0..1 of the wall's height the longest fall
export function ivyDrape(B, R, { o, along, out, w, h, reach = 0.45, dense = 1, size = 1, lip = true }) {
  const N = out.clone().addScaledVector(UP, 0.25).normalize();
  const at = (x, y, z) => o.clone().addScaledVector(along, x).addScaledVector(UP, y).addScaledVector(out, z);
  const falls = [], nf = Math.max(1, Math.round(w / 2.4));
  for (let k = 0; k < nf; k++) falls.push([(k + 0.2 + R() * 0.6) / nf * w, 0.9 + R() * 0.9, 0.5 + R() * 0.5]);
  const mass = (x) => { let m = 0; for (const [c, r, l] of falls) m = Math.max(m, l * Math.max(0, 1 - ((x - c) / (r * 1.3)) ** 2)); return m; };
  if (lip) for (let x = 0.1; x < w; x += 0.3 * Math.pow(dense, -0.4) * Math.min(1.2, size)) {
    const m = mass(x);
    if (R() > 0.3 + m * 1.2) continue;
    const f = out.clone().addScaledVector(UP, 0.2 + R() * 0.45).add(V(R() - 0.5, 0, R() - 0.5).multiplyScalar(0.5)).normalize();
    B.tone = 0.8 + 0.2 * R();
    B.card(at(x, h + 0.02 + R() * 0.18, 0.08 + 0.16 * m + R() * 0.12), f, size * (0.45 + 0.5 * m * (0.7 + R() * 0.5)), m < 0.35 ? SLOT.sprig : SLOT.ivy, (R() - 0.5) * 2, N.clone().addScaledVector(UP, 0.6).normalize(), 0.85, 0.25);
  }
  // (at most a couple of storeys: longer they read as cables)
  const far = Math.min(h * reach, 5 * Math.max(0.7, size));
  for (let x = 0.05; x < w; x += 0.17 * Math.pow(dense, -0.4) * (0.6 + R() * 0.8) * Math.min(1.3, size)) {
    const m = mass(x);
    if (m < 0.08) continue;
    const L = far * m * (0.35 + 0.65 * Math.pow(R(), 0.7)), z = 0.08 + 0.22 * m + R() * 0.14, slot = R() < 0.55 ? SLOT.strand : SLOT.strand2;
    if (L < 0.25) continue;
    const pieces = Math.max(1, Math.ceil(L / 1.6)), seg = L / pieces;
    let y = h + 0.02;
    for (let p = 0; p < pieces; p++) {
      const t = p / pieces, side = along.clone().addScaledVector(out, (R() - 0.5) * 0.9).normalize();
      B.tone = 0.5 + 0.3 * R() + 0.2 * t;
      B.blade(at(x + (R() - 0.5) * 0.06, y + 0.05, z * (1 - 0.3 * t)), UP.clone().negate().addScaledVector(out, 0.03), side, seg + 0.08, size * (slot === SLOT.strand ? 0.44 : 0.36) * (0.8 + R() * 0.4), slot, N, 1, 0, 0.1 + t * 0.7, 0.1 + (p + 1) / pieces * 0.8, 0.85);
      // (leaves bunch along it, thick near the edge it hangs from and thinner down)
      if (R() < 0.85 - t * 0.7) { B.tone = 0.55 + 0.35 * R(); B.card(at(x + (R() - 0.5) * 0.35, y - seg * R(), z + 0.06), out.clone().add(V(R() - 0.5, R() * 0.6, R() - 0.5).multiplyScalar(0.7)).normalize(), size * (0.36 + 0.34 * m * (1 - t)), t < 0.4 && m > 0.4 ? SLOT.ivy : SLOT.sprig, (R() - 0.5) * 2, N, 0.85, 0.2 + t * 0.5); }
      y -= seg;
    }
  }
  B.tone = 1;
}

// the street's stock patches (model space: x across, centred; y up from 0; z out from the wall): a climb 5 m wide
// and `h` high, and a drape 5 m wide hanging from y = 0 (its top) down
export function ivyProto(kind, h, seed = 1) {
  const B = new Builder(), R = rng(seed * 977 + (kind === 'drape' ? 7 : 3));
  const o = new THREE.Vector3(-2.5, kind === 'drape' ? -h : 0, 0), along = new THREE.Vector3(1, 0, 0), out = new THREE.Vector3(0, 0, 1);
  if (kind === 'drape') ivyDrape(B, R, { o, along, out, w: 5, h, reach: 0.9, size: 1.35, dense: 0.85 });
  else ivyClimb(B, R, { o, along, out, w: 5, h, cover: 1, size: h > 6 ? 1.8 : 1.5, dense: h > 6 ? 0.16 : 0.45 });
  const g = B.geometry(), n = B.count, P = g.attributes.position.array, card = new Float32Array(n * 4);
  // each leaf card's middle (x, y), half its size and whether it is a hanging strand, on all four of its corners: the
  // street's material moves whole cards clear of the windows by them (osmShaders.js, ivyMaterial)
  for (let i = 0; i + 3 < n; i += 4) {
    const cx = (P[i * 3] + P[i * 3 + 6]) / 2, cy = (P[i * 3 + 1] + P[i * 3 + 7]) / 2;
    const side = (a, b) => Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]);
    const w = side(i, i + 1), h = side(i + 1, i + 2);
    for (let k = i; k < i + 4; k++) card.set([cx, cy, Math.max(w, h) / 2, Math.abs(w - h) > 0.02 ? 1 : 0], k * 4);
  }
  g.setAttribute('aCard', new THREE.BufferAttribute(card, 4));
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}
