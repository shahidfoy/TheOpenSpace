import * as THREE from 'three';

// HOW A GREAT ONE HOLDS ITSELF (goddess.js): a handful of poses, each said by where the arms point, and what runs between them.
// Everything is in its own frame: x out to the side the arm is on, y up, z ahead. u: the upper arm, f: the forearm, h: the hand,
// p: which way its palm looks; c: how far the fingers are closed (0.15 open, 0.92 round a stick of 1 cm, 0.8 round a hilt).
// back, neck: [bend forward, turn, lean]. The face: joy, angry, sad, shut (how far the eyes are), wild (wide, and alight).
// rise: up off the ground; legs: knees; hip: the weight, to one side; lean: the whole of it. What is worn reads any other plain number (fans, wings …).
// Only if a design's base() has them: spin: the whole body turned, from the hips up; dx, dz: the hips moved over, in metres (a lunge, with the robes left behind);
// kneel: 0 to 1, down on the right knee (and rise -0.45 or so).
// Every pose must have every key that idle has: make them with base().
export const A = (u, f, h, p, c = 0.75) => ({ u, f, h, p, c });
// a hand closed round something. t: where its thumb is, and so where the thing points; the palm follows from it
export const G = (u, f, t, h = f, c = 0.92) => ({ u, f, h, p: [h[1] * t[2] - h[2] * t[1], h[2] * t[0] - h[0] * t[2], h[0] * t[1] - h[1] * t[0]], c });
// base({ fanL: 1, two: 0, span: 0 }) → N: o => a whole pose, with what o does not say as it is here
// poser gaze: 1, the eyes stay on whoever is before it, however the head is turned (else they go a little way with it).
// poser wrap: 1, closed hands put their thumb round what they hold, over the finger ends (a shaft, a hilt); 0, along it (a fan)
export const base = (own = {}) => (o) => ({ rise: 0, legs: 0.12, joy: 0, angry: 0, sad: 0, shut: 0.36, wild: 0, hip: 0.5, lean: 0, back: [0, 0, 0], neck: [0, 0, 0], ...own, ...o });

const THUMB = { Metacarpal: [0.35, 0.1], Proximal: [0.5, 0.4], Distal: [0.2, 0.6] }; // (wrap: round the shaft, over the fingers' ends)

// ---------------- both hands on one shaft (two: 0 to 1, span: how far along it the other hand is, in metres, towards the thumb of the first).
// The first hand's arm is as its pose says, and the other is bent to where the shaft then is; if that is out of reach it slides along to where it is not.
// way: 1, both thumbs point the same way along it; -1, they meet. Kept in the frame of her upper chest
export const FIST = { reach: 0.064, palm: 0.023 }; // (from the wrist to the middle of a closed hand, and out from it; for a hand of HAND metres)
export const HAND = 0.0776, fistOf = (rest, c) => { const k = rest[`mid${c}`].distanceTo(rest[`hand${c}`]) / HAND; return { reach: FIST.reach * k, palm: FIST.palm * k }; };
const V = THREE.Vector3, Q = THREE.Quaternion, _x = new V(), _y = new V(), _z = new V(), _m = new THREE.Matrix4(), _e = new THREE.Euler(), _q = new Q();
const armAt = (rest, c, k, lift, o) => o.copy(rest[`arm${c}`]).sub(rest[`sh${c}`]).applyQuaternion(_q.setFromEuler(_e.set(0, 0, k * lift))).add(rest[`sh${c}`]).sub(rest.chest);
function shaftOf(rest, c, k, lift, up, T1, T2, T3) {
  const F = fistOf(rest, c), at = armAt(rest, c, k, lift, new V()), q = up.clone().invert(), go = (T, v) => v.applyQuaternion(T).applyQuaternion(q);
  at.add(go(T1, rest[`fore${c}`].clone().sub(rest[`arm${c}`]))).add(go(T2, rest[`hand${c}`].clone().sub(rest[`fore${c}`]))).add(go(T3, new V(k * F.reach, -F.palm, 0))); return { at, dir: go(T3, new V(0, 0, 1)).normalize() };
}
function onShaft(rest, c, k, U, F, Hn, Pm, { at, dir }, span, way, amt) {
  const t = dir.clone().multiplyScalar(way), R = fistOf(rest, c), a = rest[`arm${c}`].distanceTo(rest[`fore${c}`]), b = rest[`fore${c}`].distanceTo(rest[`hand${c}`]), pole = U.clone(), u = U.clone(), f = F.clone(), h = new V(), pal = new V(), w = new V(), s = new V(), x = new V(), near = new V(); let d = 0, off = 0;
  const wrist = (sp) => { h.copy(f).addScaledVector(t, -f.dot(t)); if (h.lengthSq() < 0.02) h.copy(pole).addScaledVector(t, -pole.dot(t)); h.normalize(); pal.crossVectors(h, t).multiplyScalar(k); return w.copy(at).addScaledVector(dir, sp).addScaledVector(h, -R.reach).addScaledVector(pal, -R.palm); };
  for (let i = 0; i < 5; i++) {
    armAt(rest, c, k, Math.max(0, u.y) * 0.4 - 0.13, s); wrist(span); d = w.distanceTo(s); let sp = span; if (d > (a + b) * 0.985) { near.copy(s).sub(at); const to = near.dot(dir); for (let j = 1; j <= 12 && d > (a + b) * 0.985; j++) { sp = span + (to - span) * j / 12; d = wrist(sp).distanceTo(s); } } off = Math.max(0, d - (a + b) * 0.999);
    d = Math.min(Math.max(d, Math.abs(a - b) + 0.02), (a + b) * 0.999); x.copy(w).sub(s).normalize(); const q = (a * a + d * d - b * b) / (2 * a * d), r = Math.sqrt(Math.max(0, 1 - q * q)); near.copy(pole).addScaledVector(x, -pole.dot(x)); if (near.lengthSq() < 1e-4) near.set(0, -1, 0).addScaledVector(x, x.y); near.normalize(); u.copy(x).multiplyScalar(q).addScaledVector(near, r).normalize(); f.copy(x).multiplyScalar(d).addScaledVector(u, -a).normalize();
  }
  U.lerp(u, amt).normalize(); F.lerp(f, amt).normalize(); Hn.lerp(h, amt).normalize(); Pm.lerp(pal, amt).normalize(); return { off };
}

const basis = (q, x, y) => { _x.copy(x).normalize(); _y.copy(y).addScaledVector(_x, -y.dot(_x)); if (_y.lengthSq() < 1e-4) _y.set(0, 1, 0).addScaledVector(_x, -_x.y); _y.normalize(); return q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z.crossVectors(_x, _y))); };
const ease = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

// what a design has: poser({ poses: POSES, shape: { <attack id or kind>: 'name' }, way }) → its pose(vrm, P, s, mem, rest).
// P: the pose as it is now (kept from picture to picture), and for what is worn: every plain number of it; s: what she is at
export function poser({ poses, shape = {}, way = 1, main = 'R', wrap = 0, gaze = 0 }) {
  const KEYS = []; (function walk(o, path) { for (const k in o) if (typeof o[k] === 'number') KEYS.push([...path, k]); else walk(o[k], [...path, k]); })(poses.idle, []);
  const get = (o, p) => (p.length === 1 ? o[p[0]] : p.length === 2 ? o[p[0]][p[1]] : o[p[0]][p[1]][p[2]]), flat = new Map(Object.entries(poses).map(([k, o]) => [k, KEYS.map((p) => { const x = get(o, p); if (typeof x !== 'number') throw new Error(`pose ${k}: no ${p.join('.')}`); return x; })])), plain = KEYS.filter((p) => p.length === 1).map((p) => p[0]);
  for (const n of Object.values(shape)) if (!flat.has(`${n}W`) || !flat.has(`${n}A`)) throw new Error(`pose: no ${n}W or ${n}A`);
  return function pose(vrm, P, s, mem, rest) {
  const H = vrm.humanoid, t = s.t, d = Math.min(0.06, s.d), v = (mem.v ||= flat.get('idle').slice()), name = s.kind && (shape[s.id] ?? shape[s.kind]), id = flat.get('idle'), w = name && flat.get(`${name}W`), a = name && flat.get(`${name}A`), a2 = name && flat.get(`${name}B`), far = a2 ? ease(s.p ?? 0) : 0, D = flat.get('daz'), Z = flat.get('reel'), W = ease(s.W * 1.35), B = s.A;
  const rate = s.W > 0 ? 9 : B > 0.5 ? 22 : 6; for (let i = 0; i < v.length; i++) { let x = id[i]; if (w) x = s.W > 0 ? x + (w[i] - x) * W : x + ((a2 ? a[i] + (a2[i] - a[i]) * far : a[i]) - x) * B; x += (D[i] - x) * s.daz; x += (Z[i] - x) * s.reel; v[i] += (x - v[i]) * (1 - Math.exp(-d * rate)); }
  const n = {}; KEYS.forEach((p, i) => { let o = n; for (let k = 0; k < p.length - 1; k++) o = o[p[k]] ||= {}; o[p[p.length - 1]] = v[i]; }); for (const k of plain) P[k] = n[k];
  const still = 1 - s.daz, br = Math.sin(t * 1.5), q0 = H.getNormalizedBoneNode.bind(H), flip = vrm.meta?.metaVersion !== '1';
  // each bone: turned so far from how it stands at rest (T, in her own frame), and from that what it is in its parent's
  const world = mem.world ||= {}, set = (bone, from, T) => { const o = q0(bone); if (!o) return; const q = (world[bone] ||= new Q()).copy(T), l = _q.copy(from).invert().multiply(q); if (flip) { l.x = -l.x; l.z = -l.z; } o.quaternion.copy(l); }, E = (x, y, z) => new Q().setFromEuler(_e.set(x, y, z, 'YXZ')), I = new Q();
  const v2 = Math.min(0.22, s.v * 0.03), bk = n.back, hips = E(v2 * 0.6 + n.back[0] * 0.25, n.back[1] * 0.35 + (n.spin || 0), n.back[2] * 0.2 - n.hip * 0.1 - n.lean * 0.05 + Math.sin(t * 0.7) * 0.02); const hb = q0('hips'); mem.hy ??= hb.position.y; hb.position.y = mem.hy + (n.rise * 0.9 + 0.022 * Math.sin(t * 1.3) * still); hb.position.x = (flip ? -1 : 1) * (n.hip * 0.045 + n.lean * 0.05 + 0.014 * Math.sin(t * 0.65)); hb.position.z = 0; if (n.dx || n.dz) { hb.position.x += (flip ? -1 : 1) * n.dx; hb.position.z += (flip ? -1 : 1) * (n.dz || 0); }
  set('hips', I, hips); let up = hips; for (const [b, k] of [['spine', 0.3], ['chest', 0.25], ['upperChest', 0.2]]) { const T = up.clone().multiply(E(bk[0] * k + br * 0.008, bk[1] * (k + 0.02), bk[2] * k + n.hip * 0.1 * (k + 0.05) * 2 + Math.sin(t * 0.7 + 1) * 0.012)); set(b, up, T); up = T; }
  const look = E(n.neck[0] * 0.5 - v2 * 0.3, n.neck[1] * 0.5 + Math.sin(t * 0.45) * 0.05 * still, n.neck[2] * 0.5), nk = up.clone().multiply(look); set('neck', up, nk); set('head', nk, nk.clone().multiply(look).multiply(E(Math.sin(t * 0.8) * 0.015, 0, Math.sin(t * 0.5) * 0.02)));
  const two = (n.two || 0) > 0.01 ? n.two : 0, SIDES = [['left', 1, 'L'], ['right', -1, 'R']]; let shaft = null; if (two && main === 'R') SIDES.reverse();
  for (const [side, k, c] of SIDES) {
    const m = n[c], dir = (o, lag, amt) => new V(o[0] * k, o[1] + Math.sin(t * 1.3 + lag + k * 0.5) * amt * still, o[2] + Math.cos(t * 1.1 + lag) * amt * 0.6).normalize(), U = dir(m.u, 0, 0.03), F = dir(m.f, -0.6, 0.05), Hn = dir(m.h, -1.1, 0.06), Pm = new V(m.p[0] * k, m.p[1], m.p[2]).normalize(), X = new V(k, 0, 0), held = two && c !== main && shaft ? onShaft(rest, c, k, U, F, Hn, Pm, shaft, n.span, way, two) : 0, bend = new V().crossVectors(U, F); if (bend.lengthSq() < 0.003) bend.set(0, -k, 0).applyQuaternion(new Q().setFromUnitVectors(X, U));
    const lift = Math.max(0, U.y) * 0.4 - 0.13, sh = up.clone().multiply(E(0, 0, k * lift)); set(`${side}Shoulder`, up, sh); const r1 = basis(new Q(), X, new V(0, -k, 0)).invert(), T1 = up.clone().multiply(basis(new Q(), U, bend)).multiply(r1); set(`${side}UpperArm`, sh, T1); const T2 = up.clone().multiply(basis(new Q(), F, bend)).multiply(r1);
    const r2 = basis(new Q(), X, new V(0, -1, 0)).invert(), T3 = up.clone().multiply(basis(new Q(), Hn, Pm)).multiply(r2); T2.slerp(T3.clone().premultiply(new Q().setFromUnitVectors(Hn.clone().applyQuaternion(up), F.clone().applyQuaternion(up))), 0.45); set(`${side}LowerArm`, T1, T2); set(`${side}Hand`, T2, T3); if (two && c === main) shaft = shaftOf(rest, c, k, lift, up, T1, T2, T3); if (held) { mem.off = two > 0.9 ? held.off : 0; m.c += (n[main].c - m.c) * two; }
    let i = 0; for (const f of ['Index', 'Middle', 'Ring', 'Little']) { let was = T3; const e = m.c * (1 + (i - 1) * 0.08); i++; for (const [j, b] of [['Proximal', 0.95], ['Intermediate', 1.15], ['Distal', 0.7]]) { const T = was.clone().multiply(E(0, 0, -k * (b * e + 0.05) * (j === 'Proximal' && e > 0.8 ? 1.12 : 1))); set(`${side}${f}${j}`, was, T); was = T; } }
    const near = wrap * Math.min(1, Math.max(0, m.c - 0.5) * 3); let was = T3; for (const [j, y, z] of [['Metacarpal', -0.25, 0.1], ['Proximal', -0.3, 0.15], ['Distal', -0.25, 0.2]]) { const T = was.clone().multiply(near ? E(near * THUMB[j][0], k * (y * m.c * -1 * (1 - near) + near * THUMB[j][1]), -k * z * m.c * (1 - near)) : E(0, k * y * m.c * -1, -k * z * m.c)); set(`${side}Thumb${j}`, was, T); was = T; }
    const kn_ = n.kneel || 0, lg = hips.clone().multiply(E((-n.legs - 0.06 * k + v2 * 1.2) * (1 - kn_) - (k > 0 ? 1.45 : 0.05) * kn_, 0, k * -0.015)); set(`${side}UpperLeg`, hips, lg); const kn = lg.clone().multiply(E((n.legs * 1.6 + 0.12 + 0.1 * k) * (1 - kn_) + (k > 0 ? 1.45 : 1.5) * kn_, 0, 0)); set(`${side}LowerLeg`, lg, kn); set(`${side}Foot`, kn, kn.clone().multiply(E(0.75, 0, 0))); }
  // her face
  const X = vrm.expressionManager; if (X) { mem.blink -= d; if (mem.blink < -0.16) mem.blink = 2 + Math.random() * 3.5; const b = mem.blink < 0 ? Math.sin(Math.min(1, -mem.blink / 0.16) * Math.PI) : 0; X.setValue('blink', Math.max(b, n.shut)); X.setValue('relaxed', n.joy * 0.35 * (1 - n.shut)); X.setValue('angry', n.angry * (1 - n.shut) * 0.5); X.setValue('sad', n.sad * 0.5); }
  if (gaze) { const l = new V(0, -0.1, 1).applyQuaternion(_q.copy(world.head).invert()), cl = (x, a, b) => Math.min(b, Math.max(a, x)), yaw = cl(Math.atan2(l.x, l.z), -0.3, 0.3), dip = cl(Math.atan2(-l.y, Math.hypot(l.x, l.z)), -0.14, 0.12); for (const e of ['leftEye', 'rightEye']) q0(e)?.quaternion.setFromEuler(_e.set((flip ? -1 : 1) * dip * gaze, yaw * gaze, 0, 'YXZ')); } else for (const e of ['leftEye', 'rightEye']) q0(e)?.quaternion.setFromEuler(_e.set((flip ? -1 : 1) * 0.1 * (1 - n.wild * 0.6), (flip ? 1 : 1) * -n.neck[1] * 0.25, 0));
  };
}
