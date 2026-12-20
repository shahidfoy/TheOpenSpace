import * as THREE from 'three';
import { propMaterial } from '../osm/osmShaders.js';

// THE BOATS, modelled here in the street's style (chunky bevel-free shapes, flat colour blocks, toon shaded with the
// city's own lighting): a jet ski, a speedboat and a fishing boat. Bow at -z, the waterline at y = 0 (the hull below
// it is hidden by the water). The body colour is its own material ('boat-paint') so the garage can repaint it.

let look = null;
export function setBoatLook(U, ramp) { look = { U, ramp }; }
const mats = new Map();
function mat(color, name = 'boat') {
  const key = `${name}:${color}`;
  if (!mats.has(key)) mats.set(key, look ? propMaterial(look.U, look.ramp, { color }, name) : new THREE.MeshToonMaterial({ color, name }));
  return mats.get(key);
}
export const paintMat = (color) => (look ? propMaterial(look.U, look.ramp, { color }, 'boat-paint') : new THREE.MeshToonMaterial({ color, name: 'boat-paint' }));

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// A planing hull: stations from the transom (t = 0, z = +L/2) to the bow (t = 1, z = -L/2). Each station's section:
// deck edge, chine, keel, chine, deck edge. The beam narrows into the bow, the sheer rises to it and the keel sweeps
// up to meet it (a raked stem). → { top: topsides, bottom: below the chine, deck, transom } geometries
function hull(L, W, D, keel, sheer = 0.2, fine = 0.55) {
  const N = 18, sec = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, z = L / 2 - t * L;
    const w = (W / 2) * (t < fine ? 1 : Math.max(0.015, Math.pow(Math.cos(((t - fine) / (1 - fine)) * Math.PI / 2), 0.75)));
    const deck = D + sheer * t * t;
    const k = -keel * (1 - 0.9 * smooth(fine - 0.1, 1, t)) + deck * 0.55 * smooth(0.82, 1, t);
    const chine = -keel * 0.32 + (deck * 0.35 + keel * 0.3) * smooth(fine, 1, t);
    sec.push({ z, pts: [[w, deck], [w * 0.9, chine], [0, k], [-w * 0.9, chine], [-w, deck]] });
  }
  const top = [], bottom = [], deck = [], tr = [];
  const quad = (A, a, b, c, d) => A.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i < N; i++) {
    const s0 = sec[i], s1 = sec[i + 1];
    const P = (s, j) => [s.pts[j][0], s.pts[j][1], s.z];
    // (wound so the faces look outward: stern-to-bow is -z)
    quad(top, P(s0, 0), P(s1, 0), P(s1, 1), P(s0, 1));
    quad(bottom, P(s0, 1), P(s1, 1), P(s1, 2), P(s0, 2));
    quad(bottom, P(s0, 2), P(s1, 2), P(s1, 3), P(s0, 3));
    quad(top, P(s0, 3), P(s1, 3), P(s1, 4), P(s0, 4));
    quad(deck, P(s0, 4), P(s1, 4), P(s1, 0), P(s0, 0));
  }
  const s0 = sec[0], c = [0, s0.pts.reduce((a, q) => a + q[1], 0) / 5, s0.z];
  for (let j = 0; j < 5; j++) { const a = s0.pts[j], b = s0.pts[(j + 1) % 5]; tr.push(...c, a[0], a[1], s0.z, b[0], b[1], s0.z); }
  const geo = (arr) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); g.computeVertexNormals(); return g; };
  // (double-sided: the winding of a hand-built hull is easy to get backwards, and the inside of a gunwale shows)
  return { top: geo(top), bottom: geo(bottom), deck: geo(deck), transom: geo(tr), sec };
}

function box(g, w, h, d, m, x, y, z, rx = 0, ry = 0, rz = 0) {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  o.position.set(x, y, z); o.rotation.set(rx, ry, rz);
  o.castShadow = true; o.receiveShadow = true;
  g.add(o);
  return o;
}
function cyl(g, r, h, m, x, y, z, rx = 0, ry = 0, rz = 0, seg = 12) {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), m);
  o.position.set(x, y, z); o.rotation.set(rx, ry, rz);
  o.castShadow = true;
  g.add(o);
  return o;
}
function addHull(g, H, paint, bottomM, deckM) {
  for (const [geo, m] of [[H.top, paint], [H.bottom, bottomM], [H.deck, deckM], [H.transom, paint]]) {
    const o = new THREE.Mesh(geo, m);
    o.material.side = THREE.DoubleSide;
    o.castShadow = true; o.receiveShadow = true;
    g.add(o);
  }
}

function jetski(color) {
  const g = new THREE.Group(), L = 3.1, W = 1.15;
  const paint = paintMat(color), white = mat(0xf2f3f5), dark = mat(0x22252b), grey = mat(0x5a6068), chrome = mat(0xc8ccd2);
  addHull(g, hull(L, W, 0.3, 0.28, 0.12, 0.5), white, grey, dark); // white hull, dark footwells
  // the body over the engine: a narrower raised shell, in the paint colour, its nose swept down to the bow
  const top = hull(2.1, 0.8, 0.2, 0.02, 0.06, 0.45);
  const tg = new THREE.Group(); tg.position.set(0, 0.28, -0.42);
  addHull(tg, top, paint, paint, paint);
  g.add(tg);
  // the seat: a long saddle, and the handlebars on their column
  box(g, 0.42, 0.18, 1.25, dark, 0, 0.6, 0.45);
  box(g, 0.38, 0.06, 1.15, grey, 0, 0.7, 0.45);
  cyl(g, 0.035, 0.42, grey, 0, 0.72, -0.28, -0.5);
  cyl(g, 0.025, 0.72, chrome, 0, 0.92, -0.18, 0, 0, Math.PI / 2);
  box(g, 0.12, 0.08, 0.08, dark, 0.36, 0.92, -0.18); box(g, 0.12, 0.08, 0.08, dark, -0.36, 0.92, -0.18); // grips
  box(g, 0.5, 0.16, 0.22, mat(0x1a1d22, 'boat-glass'), 0, 0.72, -0.48, -0.6); // the little screen
  // a stripe down each side and the jet nozzle at the stern
  box(g, 0.02, 0.07, 1.9, paint, W / 2 - 0.005, 0.2, 0.15); box(g, 0.02, 0.07, 1.9, paint, -W / 2 + 0.005, 0.2, 0.15);
  cyl(g, 0.1, 0.25, grey, 0, 0.0, L / 2 + 0.05, Math.PI / 2);
  g.userData.size = new THREE.Vector3(W, 1.0, L);
  return g;
}

function speedboat(color) {
  const g = new THREE.Group(), L = 6.4, W = 2.3;
  const paint = paintMat(color), white = mat(0xf4f4f2), grey = mat(0x9aa0a8), dark = mat(0x23262c), deckC = mat(0xe8e2d4), glass = mat(0x2a3c4c, 'boat-glass'), seat = mat(0xf0ece2);
  const H = hull(L, W, 0.62, 0.5, 0.28, 0.5);
  addHull(g, H, paint, white, deckC);
  // a white band at the waterline and a dark rubbing strake along the gunwale
  for (const sd of [1, -1]) box(g, 0.03, 0.06, L * 0.72, dark, sd * (W / 2 + 0.005), 0.6, 0.5);
  // the forward deck: a low white wedge over the bow
  const fd = hull(2.4, 1.9, 0.12, 0.0, 0.12, 0.2);
  const fg = new THREE.Group(); fg.position.set(0, 0.62, -1.9); addHull(fg, fd, white, white, white); g.add(fg);
  // windscreen across the cockpit, the helm console with its wheel, seats behind
  box(g, 2.0, 0.42, 0.05, glass, 0, 0.98, -0.55, -0.55);
  box(g, 2.05, 0.05, 0.05, grey, 0, 1.17, -0.66, 0);
  box(g, 0.7, 0.62, 0.55, white, 0, 0.93, -0.05);
  box(g, 0.6, 0.08, 0.4, dark, 0, 1.24, -0.08, 0.4);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.025, 6, 16), dark);
  wheel.position.set(0, 1.3, 0.24); wheel.rotation.set(-0.5, 0, 0); g.add(wheel);
  box(g, 0.55, 0.42, 0.5, seat, -0.65, 0.83, 0.7); box(g, 0.55, 0.5, 0.12, seat, -0.65, 1.05, 0.95);
  box(g, 2.0, 0.38, 0.6, seat, 0, 0.82, 2.25); box(g, 2.0, 0.42, 0.14, seat, 0, 1.08, 2.58);
  // the outboard on the transom
  box(g, 0.5, 0.75, 0.55, dark, 0, 1.0, L / 2 + 0.25);
  box(g, 0.46, 0.06, 0.5, paint, 0, 1.25, L / 2 + 0.25);
  box(g, 0.16, 1.1, 0.2, dark, 0, 0.15, L / 2 + 0.32);
  // bow rail
  for (const sd of [1, -1]) { box(g, 0.03, 0.03, 1.5, grey, sd * 0.75, 0.98, -2.0, 0, sd * 0.25); }
  g.userData.size = new THREE.Vector3(W, 1.4, L);
  return g;
}

function fishingboat(color) {
  const g = new THREE.Group(), L = 9.2, W = 3.1;
  const paint = paintMat(color), anti = mat(0x8a2a22), deckC = mat(0x7c8a78), white = mat(0xf0efe9), dark = mat(0x22262c), glass = mat(0x1e2e3c, 'boat-glass'), orange = mat(0xf26b10), rust = mat(0x6b5a4a);
  const H = hull(L, W, 1.2, 1.0, 0.55, 0.45);
  addHull(g, H, paint, anti, deckC);
  // a white sheer stripe, bulwark caps
  for (const sd of [1, -1]) { box(g, 0.04, 0.12, L * 0.8, white, sd * (W / 2 + 0.01), 1.12, 0.6); box(g, 0.12, 0.06, L * 0.62, rust, sd * (W / 2 - 0.05), 1.27, 0.9); }
  // the wheelhouse: white, a dark roof, windows all round
  box(g, 2.3, 1.9, 2.4, white, 0, 2.15, -0.9);
  box(g, 2.55, 0.12, 2.75, dark, 0, 3.16, -0.9);
  box(g, 2.0, 0.6, 0.05, glass, 0, 2.55, -2.12, 0.12);
  for (const sd of [1, -1]) { box(g, 0.05, 0.55, 0.8, glass, sd * 1.16, 2.55, -1.5); box(g, 0.05, 0.55, 0.6, glass, sd * 1.16, 2.55, -0.4); }
  box(g, 0.8, 1.3, 0.05, dark, 0.5, 1.9, 0.31); // the door
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.07, 6, 14), orange);
  ring.position.set(1.17, 2.3, 0.0); ring.rotation.y = Math.PI / 2; g.add(ring);
  // mast with its yard and lamp, an A-frame gantry and a net drum aft, buoys
  cyl(g, 0.06, 3.4, white, 0, 4.8, -0.9);
  cyl(g, 0.035, 1.4, white, 0, 5.6, -0.9, 0, 0, Math.PI / 2);
  box(g, 0.14, 0.14, 0.14, mat(0xfff1c0, 'boat-lamp'), 0, 6.55, -0.9);
  for (const sd of [1, -1]) cyl(g, 0.07, 2.6, orange, sd * 1.1, 2.45, 3.6, 0.18, 0, 0);
  cyl(g, 0.07, 2.3, orange, 0, 3.65, 3.85, 0, 0, Math.PI / 2);
  cyl(g, 0.42, 1.7, mat(0x2f6b3a), 0, 1.75, 2.4, 0, 0, Math.PI / 2, 14);
  for (const [x, z] of [[0.9, 1.0], [-0.95, 1.3], [0.8, -2.9]]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), orange); b.position.set(x, 1.45, z); g.add(b); }
  // the bow's rail
  for (const sd of [1, -1]) for (const z of [-2.4, -3.0, -3.5]) cyl(g, 0.025, 0.6, white, sd * (W / 2 - 0.1) * (1 - (Math.abs(z) - 2.2) * 0.35), 1.65 + (Math.abs(z) - 2.2) * 0.2, z);
  g.userData.size = new THREE.Vector3(W, 6.6, L);
  return g;
}

const BUILDERS = { jetski, speedboat, fishingboat };
export function boatModel(type, spec) {
  return (BUILDERS[type] || speedboat)(spec.color);
}
