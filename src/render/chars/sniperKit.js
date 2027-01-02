import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { oneMeshEach } from './oneMesh.js';
import { hitsBody } from './bladeKit.js';

// The sniper's two weapons, built in code like the pistol (gun.js) and the katana (katana.js), and the shot that goes
// through people.

const std = (color, metalness, roughness, more = {}) => new THREE.MeshStandardMaterial({ color, metalness, roughness, ...more });

// THE RIFLE, in the pistol's frame: +X out along the barrel, +Y up, the grip down -Y through the fist, the origin in the
// middle of the fist. s: size against a person's. userData as the pistol's, and: scopeY (the scope's line above the fist),
// butt (the shoulder end, behind it), rail: [from, to, y] where the other hand can hold it.
export function makeRifle(s = 1, glow = 0xff4fa8) {
  const g = new THREE.Group();
  const shell = std(0x24262e, 0.75, 0.38, { envMapIntensity: 1.3 }), dark = std(0x121318, 0.4, 0.6), plate = std(0x8d877b, 0.1, 0.7);
  const energy = std(0x080508, 0, 0.5, { emissive: new THREE.Color(glow), emissiveIntensity: 2.2 }), cloth = std(glow, 0, 0.9);
  const add = (geo, mat, x, y, z = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x * s, y * s, z * s); m.rotation.z = rz; g.add(m); return m; };
  const box = (w, h, d) => new THREE.BoxGeometry(w * s, h * s, d * s), tube = (r, l, r2 = r, n = 14) => new THREE.CylinderGeometry(r2 * s, r * s, l * s, n);
  const side = -Math.PI / 2; // (a cylinder laid along +X)
  // the body: receiver, magazine, grip and guard
  add(box(0.3, 0.062, 0.04), shell, 0.06, 0.058); add(box(0.2, 0.012, 0.046), plate, 0.08, 0.084);
  add(box(0.032, 0.105, 0.03), dark, -0.008, -0.022, 0, 0.26);
  add(box(0.062, 0.085, 0.028), dark, 0.125, -0.006, 0, -0.1); add(box(0.066, 0.01, 0.032), energy, 0.129, -0.05, 0, -0.1);
  add(new THREE.TorusGeometry(0.024 * s, 0.0036 * s, 6, 12, Math.PI), dark, 0.045, 0.026, 0, Math.PI);
  // the stock: a skeleton, two bars to the shoulder plate, a cheek rest
  add(box(0.23, 0.02, 0.024), shell, -0.2, 0.066); add(box(0.2, 0.016, 0.02), dark, -0.205, 0.006, 0, -0.16);
  add(box(0.026, 0.125, 0.036), dark, -0.318, 0.032); add(box(0.12, 0.018, 0.034), plate, -0.19, 0.084);
  // the forend round the barrel, and the barrel between two rails that light up
  add(box(0.3, 0.05, 0.044), shell, 0.35, 0.052); add(box(0.24, 0.008, 0.048), plate, 0.35, 0.03);
  for (const z of [0.0235, -0.0235]) add(box(0.26, 0.007, 0.002), energy, 0.35, 0.062, z);
  add(tube(0.0135, 0.5), shell, 0.72, 0.058, 0, side);
  for (const y of [0.081, 0.035]) add(box(0.38, 0.009, 0.012), dark, 0.68, y);
  add(box(0.3, 0.004, 0.005), energy, 0.68, 0.0745); add(box(0.3, 0.004, 0.005), energy, 0.68, 0.0415);
  add(box(0.1, 0.052, 0.034), dark, 1.0, 0.058); for (const x of [0.975, 1.005]) add(box(0.012, 0.03, 0.038), energy, x, 0.058);
  // the scope
  add(box(0.1, 0.024, 0.016), dark, 0.05, 0.1); add(tube(0.0165, 0.17), dark, 0.05, 0.128, 0, side);
  add(tube(0.019, 0.05, 0.026), shell, 0.158, 0.128, 0, side); add(tube(0.022, 0.035, 0.0175), shell, -0.05, 0.128, 0, side);
  add(tube(0.022, 0.004), energy, 0.1835, 0.128, 0, side); add(tube(0.008, 0.03), dark, 0.05, 0.15);
  // a strip of cloth tied round the forend, two ends hanging
  add(box(0.032, 0.058, 0.052), cloth, 0.47, 0.052); add(box(0.02, 0.09, 0.004), cloth, 0.468, -0.012, 0.022, 0.14); add(box(0.018, 0.07, 0.004), cloth, 0.482, -0.004, 0.026, -0.2);
  oneMeshEach(g);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  const flashMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const flash = new THREE.Group();
  for (let i = 0; i < 4; i++) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.42 * s, 0.09 * s), flashMat); p.rotation.x = i * Math.PI / 4; p.position.x = 0.16 * s; flash.add(p); }
  flash.position.set(1.05 * s, 0.058 * s, 0); flash.visible = false; g.add(flash);
  let k = 0, heat = 0;
  Object.assign(g.userData, {
    muzzle: new THREE.Vector3(1.06 * s, 0.058 * s, 0), size: s, scopeY: 0.128 * s, butt: 0.33 * s, rail: [0.2 * s, 0.44 * s, 0.022 * s],
    fire() { k = 1; heat = 1; flash.rotation.x = Math.random() * 3; },
    update(dt) {
      if (heat > 0) { heat = Math.max(0, heat - dt * 1.4); energy.emissiveIntensity = 2.2 + heat * 6; }
      if (k <= 0) return;
      k = Math.max(0, k - dt / 0.09); flash.visible = k > 0; flashMat.opacity = k; flash.scale.setScalar(0.7 + (1 - k) * 0.9);
    },
    setGlow(hex) { energy.emissive.set(hex); flashMat.color.set(hex).lerp(new THREE.Color(0xffffff), 0.5).multiplyScalar(3); },
  });
  g.userData.setGlow(glow);
  return g;
}

// THE SCYTHE, in the katana's frame: +Y up the shaft out of the thumb side of the fist, +X where the edge goes, the origin
// at the top of the right fist. fold(k): 1 folds it small enough to hang at the hip, the blade along the shaft.
// userData as the katana's (length, edge, steel), and: tip and root of the blade for the trail, gap between the two hands.
// o: what another one of them has different (arsenal.js): len and wide of the blade, its colours, and more on it
export function makeScythe(s = 1, glow = 0xff4fa8, o = {}) {
  const g = new THREE.Group(), UP = 0.86, DOWN = 0.6;
  const dark = std(0x17181e, 0.6, 0.45), plate = std(o.metal ?? 0x8d877b, o.metal ? 0.5 : 0.1, o.metal ? 0.45 : 0.7), wrap = std(0x2a1220, 0, 0.9);
  const steel = std(o.steel ?? 0x3a3d48, 0.85, 0.3, { envMapIntensity: 1.4 }), edge = std(0x1a0a12, 0.3, 0.3, { emissive: new THREE.Color(glow), emissiveIntensity: 1.6 });
  const cyl = (r, y0, y1, n = 10, r2 = r) => new THREE.CylinderGeometry(r2 * s, r * s, (y1 - y0) * s, n).translate(0, (y0 + y1) / 2 * s, 0);
  const put = (to, geos, mat) => { const m = new THREE.Mesh(geos.length > 1 ? mergeGeometries(geos.map((q) => (q.index ? q.toNonIndexed() : q))) : geos[0], mat); m.castShadow = true; to.add(m); return m; };
  const shaft = new THREE.Group(), head = new THREE.Group();
  put(shaft, [cyl(0.0135, -DOWN, UP)], dark);
  put(shaft, [cyl(0.0165, -0.13, 0), cyl(0.0165, -0.42, -0.27)], wrap);
  put(shaft, [cyl(0.019, 0.02, 0.05), cyl(0.019, -0.24, -0.215), cyl(0.012, -DOWN - 0.05, -DOWN, 10, 0.02)], plate);
  put(shaft, [cyl(0.0148, 0.3, 0.62)], edge);
  // the blade: a crescent out along +X from the head and down to its point. in: its cutting edge, the underside
  const L = o.len ?? 0.8, N = 26, top = (t) => 0.075 + 0.05 * Math.sin(t * Math.PI * 0.8) - 0.3 * t * t, wide = (t) => 0.17 * (o.wide ?? 1) * (1 - t) ** 0.65 + 0.045 * Math.sin(t * Math.PI);
  const crescent = (a, b, thick) => {
    const sh = new THREE.Shape();
    for (let i = 0; i <= N; i++) { const t = i / N, y = top(t) - wide(t) * a; if (i) sh.lineTo((0.015 + L * t) * s, y * s); else sh.moveTo(0.015 * s, y * s); }
    for (let i = N; i >= 0; i--) { const t = i / N; sh.lineTo((0.015 + L * t) * s, (top(t) - wide(t) * b) * s); }
    return new THREE.ExtrudeGeometry(sh, { depth: thick * s, bevelEnabled: false }).translate(0, 0, -thick * s / 2);
  };
  put(head, [crescent(0, 0.8, 0.009)], steel); put(head, [crescent(0.78, 1, 0.006)], edge); put(head, [crescent(0.1, 0.28, 0.0125)], plate);
  // the head itself, and a short spike behind it
  put(head, [new THREE.BoxGeometry(0.075 * s, 0.13 * s, 0.036 * s).translate(0, 0.02 * s, 0), new THREE.ConeGeometry(0.03 * s, 0.17 * s, 4).rotateZ(Math.PI / 2).translate(-0.115 * s, 0.045 * s, 0)], dark);
  o.more?.({ put, head, shaft, edge, steel, plate, dark, crescent, s });
  head.position.y = UP * s;
  g.add(shaft, head); g.userData.glow = glow;
  Object.assign(g.userData, {
    length: UP * s, edge, steel: [], gap: 0.3 * s, root: new THREE.Vector3(0.12 * s, (UP + 0.03) * s, 0), tip: new THREE.Vector3((0.015 + L) * s, (UP + top(1)) * s, 0),
    fold(k) {
      const y = 1 - 0.6 * k; shaft.scale.y = y; head.position.y = UP * s * y; head.rotation.z = -1.42 * k; head.scale.setScalar(1 - 0.32 * k);
      shaft.position.y = head.position.x = 0;
    },
  });
  return g;
}

// One rifle shot: a line from `o` along `d` (unit) to the first wall. It stops in the first body it meets, or goes through
// them all (pierce). Returns { hits: [{ t, at, head }] nearest first, end, kind, n }.
export function rail(o, d, targets, { range = 130, world = null, pierce = false } = {}) {
  const w = world?.(o, d, range), max = w ? w.t : range, hits = [];
  for (const t of targets) {
    if (!t.alive) continue;
    const at = hitsBody(o, d, t);
    if (at == null || at >= max) continue;
    const h = t.height || 1.9 * (t.scale || 1);
    hits.push({ t, at, head: o.y + d.y * at > t.pos.y + h * 0.82 });
  }
  hits.sort((a, b) => a.at - b.at);
  if (!pierce) hits.length = Math.min(1, hits.length);
  const stopped = !pierce && hits.length, len = stopped ? hits[0].at : max;
  return { hits, end: new THREE.Vector3().copy(o).addScaledVector(d, len), kind: stopped ? 'target' : w ? 'world' : 'air', n: !stopped && w ? w.n.clone() : null };
}

// The street's walls to a bullet: the ground (a height field's ray, bullets.js) and every building near, given as
// { poly: [x0, z0, x1, z1, ..], min, max } (osm/streetParkour.js). cols(): the list as it is now.
export function worldOfStreet(ground, cols) {
  const n = new THREE.Vector3();
  return (o, d, max) => {
    const g = ground(o, d, max); let best = g ? g.t : max, hit = !!g;
    if (g) n.copy(g.n);
    const flat = Math.hypot(d.x, d.z);
    for (const b of cols()) {
      if (!b.poly || b.kind === 'rail') continue;
      // the slab of its box first
      let t0 = 0, t1 = best;
      for (const k of ['x', 'y', 'z']) {
        if (Math.abs(d[k]) < 1e-9) { if (o[k] < b.min[k] || o[k] > b.max[k]) { t1 = -1; break; } continue; }
        const a = (b.min[k] - o[k]) / d[k], c = (b.max[k] - o[k]) / d[k];
        t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c));
      }
      if (t0 > t1) continue;
      // where the line crosses its outline, and whether it starts over or in it (an odd number of crossings ahead)
      let first = Infinity, ex = 0, ez = 0, odd = false;
      const P = b.poly;
      for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) {
        const ax = P[j], az = P[j + 1], sx = P[i] - ax, sz = P[i + 1] - az;
        if ((az > o.z) !== (P[i + 1] > o.z) && o.x < ax + (o.z - az) / sz * sx) odd = !odd;
        const den = d.x * sz - d.z * sx;
        if (flat < 1e-6 || Math.abs(den) < 1e-9) continue;
        const t = ((ax - o.x) * sz - (az - o.z) * sx) / den, u = ((ax - o.x) * d.z - (az - o.z) * d.x) / den;
        if (t > 1e-3 && u >= 0 && u <= 1 && t < first) { const y = o.y + d.y * t; if (y >= b.min.y && y <= b.max.y) { first = t; ex = sz; ez = -sx; } }
      }
      if (odd && o.y > b.min.y && o.y < b.max.y) continue;      // (inside it already: a hall, a doorway)
      // down onto its roof
      let roof = Infinity;
      if (d.y < -1e-6 && o.y >= b.max.y) { const t = (b.max.y - o.y) / d.y; if (inPoly(P, o.x + d.x * t, o.z + d.z * t)) roof = t; }
      const t = Math.min(first, roof);
      if (t >= best) continue;
      best = t; hit = true;
      if (roof < first) n.set(0, 1, 0); else { n.set(ex, 0, ez).normalize(); if (n.dot(d) > 0) n.negate(); }
    }
    return hit ? { t: best, n } : null;
  };
}
function inPoly(P, x, z) {
  let c = false;
  for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) if ((P[i + 1] > z) !== (P[j + 1] > z) && x < (P[j] - P[i]) * (z - P[i + 1]) / (P[j + 1] - P[i + 1]) + P[i]) c = !c;
  return c;
}
