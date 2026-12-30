import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PetMind, clearWay } from '../../sim/petMind.js';
import { audio } from '../../audio/audio.js';
import { Batch, seg, turned } from './decor.js';
import { glowTex } from './kit.js';

// THE SHIP'S CATS, and the fox in the Garden. Each is a handful of rounded parts on joints (hips, neck, four legs, a tail of
// five), painted in its own coat, and takes up poses: walking, sitting, washing, stretching, curled up asleep. What it does
// and where is petMind.js; walk up to one and pet it.

let FUR = null;
const fur = () => (FUR ||= new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.96, metalness: 0 }));
const V = (x, y, z) => new THREE.Vector3(x, y, z), lerp = (a, b, k) => a + (b - a) * k;
const COATS = {
  black: { fur: () => '#1c1a20', chest: '#26232b', eye: '#ffd23c' },
  white: { fur: () => '#efeae2', chest: '#ffffff', eye: '#6ec6ff', ear: '#f0b7b7' },
  tabby: { fur: (x, y, z) => (Math.sin(z * 62 + Math.abs(x) * 18) > 0.35 && y > -0.02 ? '#b8611f' : '#e0913f'), chest: '#fbe7cd', eye: '#9ade5a' },
  grey: { fur: (x, y, z) => (Math.sin(z * 58 + y * 20) > 0.5 && y > 0 ? '#5a6069' : '#868d97'), chest: '#d7dbe0', eye: '#f2c14a' },
  siam: { fur: (x, y, z) => (z < -0.12 ? '#b89a78' : '#ecdcc4'), chest: '#f5ead8', eye: '#5ab4ff', point: '#4a342a' },
  calico: { fur: (x, y, z) => { const n = Math.sin(z * 19 + x * 27 + 1) + Math.sin(y * 31 + z * 7); return n > 0.7 ? '#dc7f2e' : n < -0.85 ? '#24202a' : '#f3ece1'; }, chest: '#ffffff', eye: '#8fd35c' },
  fox: { fur: (x, y) => (y < -0.045 ? '#f7ecdf' : '#e06a24'), chest: '#fff4e6', eye: '#ffb52e', point: '#2a1c1a', tip: '#fff4e6', fox: true },
};
export function buildBody(coat) {
  const C = COATS[coat], fox = !!C.fox, coatM = fur(), root = new THREE.Group(), point = C.point || C.fur(0, 0.05, 0), paint = (g, x, y, z, o) => (B) => B.add(coatM, g, x, y, z, o);
  const part = (parent, x, y, z, ...ps) => { const g = new THREE.Group(), B = new Batch(); g.position.set(x, y, z); for (const p of ps) p(B); B.flush(g); parent.add(g); return g; };
  const ball = new THREE.SphereGeometry(1, seg(18), 12), along = (P) => { const g = turned(P, 16); g.rotateX(Math.PI / 2); return g; };
  // the torso hangs from the hips (its zero), chest forward at +z
  const hips = part(root, 0, 0.235, -0.13);
  const torso = part(hips, 0, 0, 0,
    paint(along([[0, -0.07], [0.045, -0.062], [0.077, -0.02], [0.083, 0.05], [0.074, 0.13], [0.076, 0.22], [0.066, 0.285], [0.035, 0.325], [0, 0.335]]), 0, 0, 0, { sx: 0.86, sy: 1.02, color: (x, y, z) => C.fur(x, y, z - 0.13) }),
    paint(ball, 0, -0.012, 0.275, { sx: 0.05, sy: 0.062, sz: 0.052, color: C.chest }));
  const neck = part(torso, 0, 0.06, 0.29, paint(along([[0.052, -0.04], [0.045, 0.03], [0.04, 0.07]]), 0, 0.0, 0, { rx: -0.7, color: C.fur(0, 0.05, 0.2) }));
  const face = fox ? '#fff4e6' : C.chest, head = part(neck, 0, 0.075, 0.06,
    paint(ball, 0, 0, 0, { sx: 0.066, sy: 0.057, sz: 0.06, color: (x, y, z) => (fox ? '#e06a24' : C.point && z > 0.03 ? C.point : C.fur(x, y + 0.03, z)) }),
    ...(fox ? [paint(along([[0.034, 0], [0.026, 0.045], [0.013, 0.085], [0, 0.092]]), 0, -0.017, 0.035, { sy: 0.8, color: (x, y) => (y < 0.002 ? '#fff4e6' : '#e06a24') }), paint(ball, 0, -0.012, 0.128, { s: 0.0095, color: '#17110f' }), ...[-1, 1].map((s) => paint(ball, s * 0.036, -0.024, 0.03, { sx: 0.03, sy: 0.026, sz: 0.032, color: face }))]
      : [...[-1, 1].map((s) => paint(ball, s * 0.0145, -0.02, 0.053, { sx: 0.02, sy: 0.0165, sz: 0.018, color: C.point || face })), paint(ball, 0, -0.008, 0.068, { sx: 0.0075, sy: 0.0055, sz: 0.005, color: '#d98a8a' }), paint(ball, 0, -0.035, 0.044, { sx: 0.018, sy: 0.012, sz: 0.018, color: C.point || face })]),
    // whiskers
    ...[-1, 1].flatMap((s) => [-1, 0, 1].map((k) => paint(new THREE.CylinderGeometry(0.0007, 0.0007, 0.06, 3), s * 0.055, -0.018 + k * 0.006, 0.055, { rz: Math.PI / 2 + s * k * 0.16, ry: s * 0.25, color: '#f4f0ea' }))));
  const ears = [-1, 1].map((s) => { const h = fox ? 0.082 : 0.054, r = fox ? 0.031 : 0.027, cone = new THREE.ConeGeometry(1, 1, 4); return part(head, s * (fox ? 0.036 : 0.037), 0.036, -0.006, paint(cone, 0, h * 0.42, 0, { ry: Math.PI / 4, sx: r, sy: h, sz: r * 0.62, color: (x, y) => (C.point && y > h * (fox ? 0.5 : 0) ? C.point : C.fur(0, 0.05, 0)) }), paint(cone, 0, h * 0.36, r * 0.2, { ry: Math.PI / 4, sx: r * 0.68, sy: h * 0.78, sz: r * 0.5, color: C.ear || (fox ? '#fbe3cf' : '#d99a94') })); });
  ears.forEach((e, i) => { e.rotation.z = (i ? -1 : 1) * 0.24; });
  const eyeM = new THREE.MeshStandardMaterial({ color: C.eye, emissive: C.eye, emissiveIntensity: 0.12, roughness: 0.12 }), pupil = new THREE.MeshBasicMaterial({ color: 0x060507 });
  const eyes = [-1, 1].map((s) => { const g = new THREE.Group(), a = new THREE.Mesh(new THREE.SphereGeometry(0.0128, 12, 9), eyeM), b = new THREE.Mesh(new THREE.SphereGeometry(0.0088, 10, 8), pupil); b.scale.set(0.72, 1.12, 0.5); b.position.z = 0.0092; g.add(a, b); g.position.set(s * 0.027, 0.007, 0.0485); g.rotation.y = s * 0.3; head.add(g); return g; });
  // legs: a thigh and a shin each, zero at the shoulder or the hip
  const leg = (parent, x, y, z, back) => {
    const up = part(parent, x, y, z, paint(ball, 0, -0.045, 0, { sx: back ? 0.036 : 0.025, sy: back ? 0.075 : 0.068, sz: back ? 0.05 : 0.031, color: C.fur(0.05, 0.05, back ? -0.15 : 0.15) }));
    const low = part(up, 0, -0.105, 0, paint(new THREE.CylinderGeometry(0.0195, 0.0165, 0.12, 9), 0, -0.05, 0, { color: C.point || C.fur(0.05, 0.05, 0) }), paint(ball, 0, -0.112, 0.012, { sx: 0.021, sy: 0.0135, sz: 0.031, color: C.point || C.chest }));
    return { up, low };
  };
  const front = [-1, 1].map((s) => leg(torso, s * 0.042, -0.005, 0.255, false)), backL = [-1, 1].map((s) => leg(hips, s * 0.045, -0.005, 0.0, true));
  // the tail, ten short joints, each overlapping the last so it bends as one; a fox's is a brush
  const J = 10, tail = [], TL = fox ? 0.042 : 0.035, thick = (i) => { const u = i / (J - 1); return fox ? 0.024 + 0.036 * Math.sin(Math.min(1, u * 1.05) * Math.PI * 0.86) ** 1.1 : 0.0175 - u * 0.0035; }; let at = part(torso, 0, 0.035, -0.055);
  for (let i = 0; i < J; i++) { const r = thick(i), col = fox ? (i > 7 ? C.tip : '#e06a24') : C.point || C.fur(0, 0.05, i * 0.03 - 0.1), P = paint(ball, 0, 0, -TL / 2, { sx: r, sy: r, sz: TL * (fox ? 1.25 : 1.1), color: col }); if (i) at = part(at, 0, 0, -TL, P); else { const q = new Batch(); P(q); q.flush(at); } tail.push(at); }
  root.traverse((o) => { o.castShadow = false; }); // (they have a soft one painted under them: thirty small parts each are too many to draw twice)
  root.scale.setScalar(fox ? 1.55 : 1.3); // (a shade over life size: they are seen from over your shoulder)
  return { root, hips, torso, neck, head, ears, eyes, front, back: backL, tail, fox };
}
// poses: hips' height, the torso's tilt (nose up > 0), front and back legs [thigh, shin] in radians, neck, head's tilt and turn, eyes open, the tail's lift and its curl to one side
const POSE = {
  walk: { y: 0.235, tilt: 0, f: [0, 0], b: [0, 0], neck: 0, head: 0, eye: 1, lift: 0.55, curl: 0 },
  sit: { y: 0.078, tilt: 0.86, f: [0.8, 0.06], b: [-1.35, 1.35], neck: -0.55, head: -0.25, eye: 1, lift: -0.75, curl: 0.62 },
  look: { y: 0.235, tilt: 0.03, f: [0, 0], b: [0, 0], neck: 0.1, head: -0.1, eye: 1, lift: 0.75, curl: 0.05 },
  watch: { y: 0.08, tilt: 0.1, f: [-1.3, 2.7], b: [-1.3, 2.7], neck: -0.15, head: 0.1, eye: 1, lift: -0.1, curl: 0.35 },
  wash: { y: 0.078, tilt: 0.8, f: [0.75, 0.06], b: [-1.35, 1.35], neck: 0.35, head: 0.75, eye: 0.35, lift: -0.7, curl: 0.62 },
  sleep: { y: 0.078, tilt: 0.03, f: [-1.25, 2.75], b: [-1.3, 2.7], neck: 0.95, head: 0.2, eye: 0.02, lift: 0.02, curl: 0.82 },
  stretch: { y: 0.225, tilt: -0.5, f: [-0.75, 0.05], b: [0.15, 0], neck: -0.35, head: -0.3, eye: 0.25, lift: 0.9, curl: 0 },
};
POSE.pet = { ...POSE.sit, neck: -0.75, head: -0.4, eye: 0.06 };
export class Pet {
  constructor(name, coat, spots, o) {
    this.name = name; this.B = buildBody(coat); this.mind = new PetMind(spots, o); this.ph = 0; this.now = { ...POSE[this.mind.act] || POSE.sit, f: [0, 0], b: [0, 0] }; this.blink = 2; this.t = Math.random() * 50; this.turn = 0;
    this.heart = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartTex(), transparent: true, opacity: 0, depthWrite: false })); this.heart.scale.setScalar(0.17); this.B.root.add(this.heart);
    const bl = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.5), new THREE.MeshBasicMaterial({ map: glowTex(), color: 0x000000, transparent: true, opacity: 0.4, depthWrite: false })); bl.rotation.x = -Math.PI / 2; bl.position.y = 0.006; this.B.root.add(bl);
  }
  update(dt, you) {
    const M = this.mind, B = this.B, P = this.now; this.t += dt;
    M.step(dt, you);
    const want = POSE[M.hop ? 'look' : M.act] || POSE.sit, k = 1 - Math.exp(-dt * 5.5), t = this.t;
    for (const q of ['y', 'tilt', 'neck', 'head', 'eye', 'lift', 'curl']) P[q] = lerp(P[q], want[q], q === 'eye' ? k * 1.6 : k);
    for (const q of ['f', 'b']) for (let i = 0; i < 2; i++) P[q][i] = lerp(P[q][i], want[q][i], k);
    B.root.position.set(M.x, M.y, M.z); B.root.rotation.y = M.yaw;
    this.ph += M.v * dt * (B.fox ? 11 : 13.5);
    const go = Math.min(1, M.v / 0.5), air = M.hop ? Math.sin(M.hop.k * Math.PI) : 0, breath = Math.sin(t * (M.act === 'sleep' ? 1.3 : 2.4)) * 0.012;
    B.hips.position.y = P.y + Math.abs(Math.sin(this.ph)) * 0.008 * go; B.torso.rotation.x = -P.tilt - air * 0.25; B.torso.scale.set(1 + breath, 1 + breath, 1);
    [0, 1].forEach((i) => {
      const a = this.ph + i * Math.PI, s = Math.sin(a) * 0.62 * go, l = Math.max(0, Math.cos(a)) * 0.75 * go, a2 = this.ph + (1 - i) * Math.PI + 0.5, s2 = Math.sin(a2) * 0.6 * go, l2 = Math.max(0, Math.cos(a2)) * 0.7 * go;
      // (sitting up, a front leg hangs straight down however the chest tilts)
      B.front[i].up.rotation.x = P.f[0] - s - air * 0.9; B.front[i].low.rotation.x = P.f[1] + l + air * 0.6; B.back[i].up.rotation.x = P.b[0] - s2 + air * 0.8; B.back[i].low.rotation.x = P.b[1] + l2 - air * 0.3;
    });
    if (M.act === 'wash') { const q = Math.sin(t * 7); B.front[1].up.rotation.x = -0.55 + q * 0.12; B.front[1].low.rotation.x = -1.5 + q * 0.15; }
    // the head: to you when you're near and it's awake, else about the room
    let to = 0; if (you && M.act !== 'sleep' && M.act !== 'wash') { const d = Math.hypot(you.x - M.x, you.z - M.z); if (d < 4) { const a = Math.atan2(you.x - M.x, you.z - M.z) - M.yaw; to = Math.max(-1.1, Math.min(1.1, Math.atan2(Math.sin(a), Math.cos(a)))); } else to = Math.sin(t * 0.35) * 0.5 * Math.sin(t * 0.13); }
    this.turn = lerp(this.turn, M.act === 'sleep' ? 0.9 : to, 1 - Math.exp(-dt * 3)); B.neck.rotation.x = P.neck + P.tilt * 0.25; B.neck.rotation.y = this.turn * 0.45; B.head.rotation.set(P.head + (M.act === 'wash' ? Math.sin(t * 7) * 0.12 : 0), this.turn * 0.6, M.act === 'pet' ? Math.sin(t * 2.2) * 0.2 : 0);
    this.blink -= dt; if (this.blink < 0) this.blink = 1.5 + Math.random() * 5; const lid = Math.max(0.05, P.eye * (this.blink < 0.13 ? 0.1 : 1)); for (const e of B.eyes) e.scale.y = lid;
    B.ears.forEach((e, i) => { e.rotation.y = Math.sin(t * 0.7 + i * 2) > 0.96 ? Math.sin(t * 30) * 0.25 : 0; });
    B.tail.forEach((j, i) => { const w = Math.sin(t * (M.act === 'sleep' ? 0.4 : 1.7) - i * 0.7) * (M.act === 'sleep' ? 0.03 : 0.16 + (M.act === 'watch' ? 0.12 : 0)) * (0.3 + i * 0.13); j.rotation.x = i ? P.lift * 0.15 * (P.lift > 0 && i > 5 ? -0.8 : 1) : P.lift + (P.tilt > 0.3 ? P.tilt * 0.9 : 0); j.rotation.y = P.curl * (i ? 0.46 : 0.5) + w * 0.5; });
    const h = this.heart, j = M.joy; h.material.opacity = Math.min(1, j * 1.6); h.position.set(0, 0.42 + (1 - j) * 0.25, 0.12);
  }
}
let HEART = null;
function heartTex() {
  if (HEART) return HEART;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#ff6f9f'; g.beginPath(); g.moveTo(32, 54); g.bezierCurveTo(2, 34, 8, 8, 24, 10); g.bezierCurveTo(30, 11, 32, 18, 32, 20); g.bezierCurveTo(32, 18, 34, 11, 40, 10); g.bezierCurveTo(56, 8, 62, 34, 32, 54); g.fill();
  HEART = new THREE.CanvasTexture(c); HEART.colorSpace = THREE.SRGBColorSpace; return HEART;
}

const sp = (x, z, ry, acts, y = 0, from = null) => ({ x, z, ry, acts, y, from });
// who lives where: every spot is somewhere they'd choose
export const CREW = [
  { name: 'Biscuit', coat: 'tabby', wing: 'garden', spots: [sp(-29.0, 2.62, 0.5, ['watch', 'sit']), sp(-33.4, 6.3, 1.57, ['watch']), sp(-31.2, -1.3, 0.6, ['sleep', 'wash', 'sit'], 0.52, [-31.4, -0.9]), sp(-23.4, -2.2, 0.3, ['sit', 'wash'])] },
  { name: 'Ember', coat: 'fox', wing: 'garden', loyal: 1, speed: 0.95, spots: [sp(-44.0, 1.6, 1.2, ['look', 'sit']), sp(-33.2, 2.3, -0.8, ['sit', 'watch']), sp(-43.9, -9, 0.4, ['sleep', 'sit']), sp(-43.9, 8.5, 2.2, ['sleep', 'look']), sp(-21, 1.9, 1.5, ['sit', 'look'])] },
  { name: 'Nova', coat: 'black', wing: 'bridge', spots: [sp(5.2, -43.6, 3.14, ['watch', 'sit'], 0.55, [4.0, -39.4]), sp(-6.2, -22.8, 2.6, ['sit', 'wash']), sp(3.4, -20.4, -0.4, ['sleep', 'sit']), sp(-12.4, -31.7, -1.57, ['watch', 'sit'])] },
  { name: 'Pixel', coat: 'grey', wing: 'lab', spots: [sp(30.2, 21.4, 1.9, ['sit', 'wash']), sp(30.2, 36.2, 1.4, ['sleep', 'sit']), sp(44.3, 27.4, 1.57, ['watch']), sp(38.4, 21.8, -1.4, ['look', 'sit'])] },
  { name: 'Luna', coat: 'siam', wing: 'museum', spots: [sp(31.6, 0.6, 0.6, ['sleep', 'wash'], 0.42, [31.4, 3.9]), sp(22.2, 1.4, -1.4, ['sit', 'look']), sp(41.7, 4.8, -2.2, ['sit', 'wash']), sp(36.6, -5.2, 0.4, ['watch', 'sit'])] },
  { name: 'Mochi', coat: 'white', wing: 'quarters', spots: [sp(-28.1, 36.95, 0.2, ['sleep', 'wash'], 0.57, [-26.4, 38.2]), sp(-46.4, 37.2, 1.4, ['sleep'], 0.68, [-44.6, 36.4]), sp(-38.6, 43.6, 0, ['watch', 'sit']), sp(-33.4, 31.6, 0.9, ['sit', 'look'])] },
  { name: 'Dumpling', coat: 'calico', wing: 'atrium', spots: [sp(5.8, 4.6, -2.4, ['sit', 'wash']), sp(-6.2, 5.2, 2.2, ['sleep', 'sit']), sp(-5.6, -6, 0.8, ['look', 'sit']), sp(6.4, -5.4, -0.9, ['sit', 'wash'])] },
];
export function buildPets(A, view, ctx, wings) {
  const pets = CREW.map((c) => {
    const p = new Pet(c.name, c.coat, c.spots, { loyal: c.loyal ?? 0.5, speed: c.speed ?? 0.75, clear: (a, b, x, z) => clearWay(A.boxes, a, b, x, z) });
    p.wing = c.wing; wings[c.wing].add(p.B.root);
    const at = V(0, 0, 0); p.spot = { pos: at, r: 1.15, act: 'pet', arg: p, text: () => `Pet ${c.name}${p.mind.act === 'sleep' ? ' · asleep' : c.coat === 'fox' ? ' the fox' : ''}` };
    A.interact.unshift(p.spot); // (first in the list: a station you stand at comes before a cat at your feet)
    return p;
  });
  let here = null;
  ctx.room = (id) => { here = id; };
  ctx.ticks.push((dt) => {
    const you = view.area === A ? view.ctrl?.pos : null;
    for (const p of pets) { if (!wings[p.wing].visible) continue; p.update(dt, you && here === p.wing ? you : null); p.spot.pos.set(p.mind.x, 0, p.mind.z); }
  });
  view.pets = pets;
  // a hand held out: act 'pet' (ui/edenUi.js)
  view.petOne = (p) => { p.mind.pet(); audio.garden.mrrp(p.B.fox); if (!p.B.fox) setTimeout(() => audio.garden.purr(), 380); };
  return pets;
}
export const mergeParts = (L) => mergeGeometries(L);
