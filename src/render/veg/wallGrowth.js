import * as THREE from 'three';
import { Builder } from './foliage.js';
import { SLOT } from './atlas.js';

// GREEN WALLS: ivy climbing up from the foot of a wall in fingers of uneven height, and vines spilling down from a
// roof edge or a high planter, built from the foliage atlas's ivy and hanging-strand cards. Shared by Eden (whole
// walls, built straight into one mesh per room) and the street (a few stock patches, instanced onto the real
// building walls near you: facadeKit.js, and PLATEAU's surveyed buildings: plateau.js).
//
// A wall is given by a foot point `o` (the start of the stretch, on the ground), `along` (unit, the stretch's
// direction), `out` (unit, away from the wall), its width w and height h. Cards lie a few cm proud of the wall,
// facing out, their normals tipped up a little so the sun picks out the top of each leaf mass.

function rng(s) { return () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export { rng as growthRng };
const UP = new THREE.Vector3(0, 1, 0);

// climbing ivy: a mat of leaf cards over the wall up to a ragged top edge (fingers of ivy climbing further in
// places, bare wall between them), thickest at the foot. `cover` 0..1: how far up the tallest fingers reach;
// `dense`: cards per 0.5 m cell
export function ivyClimb(B, R, { o, along, out, w, h, cover = 0.8, dense = 1, size = 1, foot = true }) {
  const N = out.clone().addScaledVector(UP, 0.35).normalize();
  const at = (x, y, z) => o.clone().addScaledVector(along, x).addScaledVector(UP, y).addScaledVector(out, z);
  // the top edge: a few sine waves of random phase, sharpened into fingers
  const ph = [R() * 6.28, R() * 6.28, R() * 6.28], fq = [0.7 + R() * 0.5, 1.6 + R(), 3.1 + R() * 1.5];
  const topAt = (x) => {
    const n = 0.5 + 0.28 * Math.sin(x * fq[0] + ph[0]) + 0.16 * Math.sin(x * fq[1] + ph[1]) + 0.08 * Math.sin(x * fq[2] + ph[2]);
    return h * cover * Math.min(1, Math.max(0.2, 0.2 + n * 0.85));
  };
  const cell = 0.5 / Math.sqrt(dense);
  for (let x = cell / 2; x < w; x += cell) {
    const top = topAt(x);
    for (let y = 0.1; y < top + 0.2; y += cell) {
      const t = y / Math.max(0.1, top), edge = Math.max(0, (t - 0.75) / 0.25);
      if (R() < 0.12 + edge * 0.5) continue; // (ragged toward the top)
      const sz = size * (0.95 - 0.25 * t) * (0.85 + R() * 0.35);
      const f = out.clone().addScaledVector(UP, 0.2 + R() * 0.25).add(new THREE.Vector3(R() - 0.5, 0, R() - 0.5).multiplyScalar(0.45)).normalize();
      const z = 0.04 + R() * 0.1 + (1 - t) * 0.1;
      B.tone = 0.7 + 0.3 * R() * (0.6 + 0.4 * t);
      B.card(at(x + (R() - 0.5) * cell, y + (R() - 0.5) * cell * 0.8, z), f, sz, SLOT.ivy, R() * 6.28, N, 0.85, 0.1 + 0.25 * t);
    }
  }
  B.tone = 0.8;
  // a bank of leaves and ferns at the foot, where the ivy started
  if (foot) for (let k = 0; k < Math.round(w * 1.4 * dense); k++) {
    const x = R() * w, f = out.clone().addScaledVector(UP, 0.7).normalize();
    B.card(at(x, 0.2 + R() * 0.3, 0.2 + R() * 0.25), f, size * (0.8 + R() * 0.4), R() < 0.35 ? SLOT.fern : SLOT.ivy, R() * 6.28, N.clone().addScaledVector(UP, 0.4).normalize(), 0.85, 0.15);
  }
  B.tone = 1;
}

// vines spilling down from the top of a wall: a lip of leaves along the edge and strands hanging below it, `reach`
// 0..1 of the wall's height the longest strands fall
export function ivyDrape(B, R, { o, along, out, w, h, reach = 0.45, dense = 1, size = 1, lip = true }) {
  const N = out.clone().addScaledVector(UP, 0.2).normalize();
  const at = (x, y, z) => o.clone().addScaledVector(along, x).addScaledVector(UP, y).addScaledVector(out, z);
  if (lip) for (let k = 0; k < Math.round(w * 1.5 * dense); k++) {
    const x = R() * w, f = out.clone().addScaledVector(UP, 0.7 + R() * 0.4).normalize();
    B.card(at(x, h - 0.1 + R() * 0.3, 0.2 + R() * 0.25), f, size * (0.75 + R() * 0.4), R() < 0.2 ? SLOT.flowers : SLOT.ivy, R() * 6.28, N.clone().addScaledVector(UP, 0.5).normalize(), 0.85, 0.3);
  }
  const strands = Math.max(1, Math.round(w / 0.42 * dense));
  for (let s = 0; s < strands; s++) {
    const x = (s + R()) / strands * w, L = h * reach * (0.25 + 0.75 * Math.pow(R(), 0.8)), z = 0.12 + R() * 0.2;
    // in pieces of at most 1.4 m (each one the strand's whole painted length)
    let y = h + 0.05;
    const pieces = Math.max(1, Math.ceil(L / 1.4)), seg = L / pieces;
    for (let p = 0; p < pieces; p++) {
      const foot = at(x + (R() - 0.5) * 0.1, y, z + p * 0.02);
      const side = along.clone().addScaledVector(out, (R() - 0.5) * 0.6).normalize();
      B.tone = 0.72 + R() * 0.28;
      B.blade(foot, new THREE.Vector3((R() - 0.5) * 0.15, -1, 0).addScaledVector(out, 0.05), side, seg, size * (0.75 + R() * 0.35), SLOT.strand, N, 1, 0, 0.3 + p / pieces * 0.6, 0.3 + (p + 1) / pieces * 0.7, 0.8);
      // (a leaf clump on it now and then, so the strands don't hang like beads)
      if (R() < 0.55) B.card(at(x + (R() - 0.5) * 0.3, y - seg * (0.2 + R() * 0.6), z + 0.08), out.clone().addScaledVector(UP, (R() - 0.3) * 0.6).normalize(), size * (0.45 + R() * 0.3), SLOT.ivy, R() * 6.28, N, 0.85, 0.5);
      y -= seg;
    }
    B.tone = 1;
    // a clump at the strand's root
    if (R() < 0.5) B.card(at(x, h - 0.25, z + 0.1), out.clone().addScaledVector(UP, 0.3).normalize(), size * 0.7, SLOT.ivy, R() * 6.28, N, 0.85, 0.3);
  }
}

// the street's stock patches (model space: x across, centred; y up from 0; z out from the wall): a climb 5 m wide
// and `h` high, and a drape 5 m wide hanging from y = 0 (its top) down
export function ivyProto(kind, h, seed = 1) {
  const B = new Builder(), R = rng(seed * 977 + (kind === 'drape' ? 7 : 3));
  const o = new THREE.Vector3(-2.5, kind === 'drape' ? -h : 0, 0), along = new THREE.Vector3(1, 0, 0), out = new THREE.Vector3(0, 0, 1);
  if (kind === 'drape') ivyDrape(B, R, { o, along, out, w: 5, h, reach: 0.9, size: 1.35, dense: 0.85 });
  else ivyClimb(B, R, { o, along, out, w: 5, h, cover: 1, size: 1.5, dense: 0.5 });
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
