import { rootTop } from './rootField.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FoxMind } from '../../sim/foxMind.js';
import { PetMind, clearWay } from '../../sim/petMind.js';
import { Nav } from '../../sim/roam.js';
import { audio } from '../../audio/audio.js';
import { lean } from '../lean.js';
import { clothe } from './fauna.js';
import { breath } from '../bootJobs.js';
import { Gait, bones } from './petMoves.js';
import { glowTex } from './kit.js';
import { halo } from './spiritForm.js';
import { Fan, foxfire } from './tails.js';
import { eden } from '../../sim/eden.js';

// THE SHIP'S CATS, and the fox in the Garden: who they are, what they wear and where they live. The body is fauna.js, how it
// moves petMoves.js, what it wants sim/petMind.js; walk up to one and pet it.

import { C, RW } from './grounds.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), mix = (a, b, k) => a + (b - a) * k;
// (fur: at a place on the body, 0 the hips' height; chest: the pale underside; point: ears, face, feet and tail; marks: a tabby's M)
// (mark, mark2, kind: the markings, catCoat.js; sheen: the light on it; build: the size of its head and ears)
const COATS = {
  black: { fur: () => '#2d2b3a', chest: '#383548', eye: '#f0b52e', dark: true, ear: '#6d4a58', tuft: '#5a5468', sheen: '#9db4ff', glow: 0.16, bean: '#4a3a44', build: { ear: 1.08 } },
  tuxedo: { fur: () => '#2b2936', chest: '#f7f3ee', eye: '#9ccf4e', dark: true, ear: '#8a5a68', tuft: '#d8d2d8', sheen: '#a9bcff', glow: 0.15, nose: 0x2a1c20 },
  blue: { fur: () => '#74839c', chest: '#8b98ae', eye: '#7fd08a', ear: '#a98a98', sheen: '#e4efff', glow: 0.1, nose: 0x4a4a58, build: { ear: 1.1 } },
  maple: { fur: () => '#94694a', chest: '#f0dcbf', eye: '#e2b23c', kind: 1, mark: '#40281c', tip: '#40281c', fluff: true, sheen: '#ffdcae', glow: 0.1 },
  peach: { fur: () => '#f4cf9f', chest: '#fff6e8', eye: '#5aa6d8', ear: '#ffb7a8', sheen: '#fff0d4', glow: 0.12 },
  white: { fur: () => '#efe9e2', chest: '#f8f4ef', eye: '#58b4ec', ear: '#ffb9b6', fluff: true, sheen: '#ffe9f4', glow: 0.19 },
  tabby: { fur: () => '#e8953f', chest: '#fff1de', eye: '#8fcb4a', kind: 1, mark: '#a94a14', tip: '#a94a14', sheen: '#ffd890' },
  grey: { fur: () => '#8f99a8', chest: '#eaeef4', eye: '#f0a93a', kind: 1, mark: '#3f4653', tip: '#3f4653', sheen: '#dbe8ff' },
  siam: { fur: () => '#ead9c0', chest: '#fbf4e8', eye: '#4aa4ee', point: '#46302a', ear: '#a87a72', sheen: '#fff0d8', bean: '#8a6058', build: { ear: 1.16, head: 0.97 } },
  calico: { fur: () => '#f8f1e6', chest: '#ffffff', eye: '#a8c04a', kind: 2, mark: '#e2852f', mark2: '#2a2530', ears: ['#2a2530', '#e2852f'], sheen: '#fff0dc', glow: 0.1 },
  fox: { fur: () => '#fbf5ea', chest: '#fbf5ea', eye: '#8a1c20', ear: '#dcae9e', earTip: '#fbf5ea', fox: true },
};
// the body on its bones (petMoves.js), dressed (fauna.js)
export function buildBody(coat) {
  const C = COATS[coat], fox = !!C.fox, B = bones(fox), { face, nose, tails, turn } = clothe(B.root, B.J, C, fox), scale = fox ? 1.75 : 1.3;
  B.root.traverse((o) => { o.castShadow = false; }); if (fox) B.root.scale.set(scale * 0.95, scale * 1.09, scale); else B.root.scale.setScalar(scale); // (they have a soft shadow painted under them; and are a shade over life size: they are seen from over your shoulder)
  return { ...B, head: B.J.head, fox, face, nose, tails, turn, scale };
}
// what is on its mind, as its face shows it: how open the eyes, a smile, how big the pupils, the brows, a blush
const CALM = { open: 1, joy: 0, wide: 0.15, brow: -0.12, blush: 0 };
function mood(M, at, met, since) {
  if (M.act === 'pet') return { ...CALM, open: 1, joy: 1, blush: 1 };
  if (M.act === 'sleep') return { ...CALM, blush: 0.35 };
  if (M.act === 'rub' || M.act === 'weave') return { ...CALM, joy: 1, blush: 0.8 }; if (M.act === 'knead') return { ...CALM, joy: 0.75, blush: 0.6 }; if (M.act === 'loaf') return { ...CALM, wide: 0.35 }; if (M.act === 'yawn') return CALM;
  if (M.act === 'roll') { const c = at % 3.4; return c < 2.2 ? { ...CALM, open: 1.12, wide: 1, blush: 0.7, brow: -0.4 } : { ...CALM, joy: 1, blush: 0.9 }; }
  if (M.hop) return M.hop.k < 0 ? { ...CALM, wide: 0.7, brow: 0.7 } : { ...CALM, open: 1.18, wide: 0.8 };
  if (M.act === 'play') { const c = at % 4.2; return c < 1.88 ? { ...CALM, wide: 1, brow: 0.85 } : c < 2.7 ? { ...CALM, open: 1.22, wide: 1 } : { ...CALM, open: 1.1, wide: 0.9, blush: 0.4 }; }
  if (since < 4) return { ...CALM, open: 1.05, wide: 0.95, blush: 0.75, brow: -0.5 }; // (just petted: wants more)
  if (met < 1.1) return { ...CALM, open: 1.24, wide: 0.75 }; if (met < 2.3) return { ...CALM, joy: 1, blush: 0.6 }; if (met < 60) return { ...CALM, wide: 0.6, blush: 0.25, brow: -0.15 }; // (here you are; hello; what now?)
  return M.act === 'watch' ? { ...CALM, open: 0.72 } : CALM;
}
// how deep each cat's purr is: always the same for the same cat, and Mochi, all that fluff, the deepest
const voice = (n) => (n === 'Mochi' ? 0.88 : 0.94 + ([...n].reduce((k, c) => k * 31 + c.charCodeAt(0), 7) % 14) / 100);
export class Pet {
  constructor(name, coat, spots, o) {
    this.name = name; this.B = buildBody(coat); this.mind = new (this.B.fox ? FoxMind : PetMind)(spots, o); this.gait = new Gait(this.B, { fox: this.B.fox, scale: this.B.scale }); this.blink = 2; this.t = Math.random() * 50; this.f = { ...CALM }; this.met = 99; this.since = 99; this.wink = 0;
    const R = this.B.root; this.heart = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartTex(), transparent: true, opacity: 0, depthWrite: false })); this.heart.scale.setScalar(0.17); R.add(this.heart);
    const bl = (this.shade = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.5), new THREE.MeshBasicMaterial({ map: glowTex(), color: 0x000000, transparent: true, opacity: 0.4, depthWrite: false }))); bl.rotation.x = -Math.PI / 2; bl.position.y = 0.006; R.add(bl);
    this.bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: bubbleTex(), transparent: true, depthWrite: false })); this.bubble.position.copy(this.B.nose); this.bubble.center.set(0.2, 0.2); this.bubble.visible = false; this.B.head.add(this.bubble); // (asleep, as anime has it)
    this.moth = moth(R); if (this.B.tails) { this.fan = new Fan(this.B.J); this.fire = foxfire(R); this.halo = halo(R); this.g = this.mind.form; this.root = V(0, 0.27, -0.18); this.B.tails.uP.value = this.fan.P; this.B.tails.uRef.value = this.fan.ref; }
  }
  update(dt, you) {
    const M = this.mind, B = this.B, t = (this.t += dt); M.step(dt, you); B.root.position.set(M.x, M.y, M.z); B.root.rotation.y = M.yaw;
    // what it looks at: the moth it is playing with, or you, when you are near
    const toy = this.moth(t, dt, M.act === 'play' && !M.hop && !M.toy && !M.led, this.gait.at), at = M.toy ? _p.set(M.toy.x, M.toy.y, M.toy.z) : toy ? B.root.localToWorld(_p.copy(toy)) : you && Math.hypot(you.x - M.x, you.z - M.z) < 4 ? _p.set(you.x, (you.y || 0) + 1.45, you.z) : null, { eye, yawn } = this.gait.step(dt, M, at);
    const near = you && Math.hypot(you.x - M.x, you.z - M.z) < 3; this.far = near ? 0 : (this.far ?? 9) + dt; if (near && this.met > 90) this.met = 0; else if (this.far > 6) this.met = 99; else if (near) this.met = Math.min(80, this.met + dt); this.since = M.act === 'pet' ? 0 : this.since + dt;
    const f = this.f, to = mood(M, this.gait.at, near ? this.met : 99, this.since); for (const q in to) f[q] += (to[q] - f[q]) * (1 - Math.exp(-dt * (q === 'blush' ? 3 : q === 'wide' ? 7 : 13)));
    this.blink -= dt; if (this.blink < 0) { this.blink = Math.random() < 0.2 ? 0.3 : 1.5 + Math.random() * 5; if (near && Math.random() < 0.25) this.wink = 0.7; } this.wink = Math.max(0, this.wink - dt); const w1 = this.wink ? Math.min(1, this.wink * 9, (0.7 - this.wink) * 12) : 0, shut = !this.wink && this.blink < 0.14 ? 0.05 : 1, [x, y] = this.gait.gaze;
    const mew = M.act === 'pet' ? 0.45 + 0.35 * Math.max(0, Math.sin(this.gait.at * 3)) : near && this.met > 1.1 && this.met < 1.9 ? 0.7 : this.fan && near && M.act !== 'sleep' ? 0.26 + 0.07 * Math.sin(t * 2.4) : 0; this.mew = (this.mew || 0) + (mew - (this.mew || 0)) * (1 - Math.exp(-dt * 12)); // (hello)
    if (this.fan) { // (its other form: it leaves the floor)
      // (seen when all of it can be: its shaders take a few seconds, patient.js, and eyes with no fox round them are no welcome)
      const can = (L) => this.t0 > 14 || L.every((m) => this.gl?.properties.get(m).currentProgram?.done); this.t0 = (this.t0 || 0) + dt; if (!this.seen) B.root.visible = this.seen = can(this.g > 0.5 ? B.turn.of.sky : B.turn.of.solid);
      const go = M.form === this.g || !can(M.form ? B.turn.of.sky : B.turn.of.solid) ? 0 : dt / 1.9; this.g += Math.max(-go, Math.min(go, M.form - this.g)); const g = mix(0, 1, this.g * this.g * (3 - 2 * this.g)), H = g * (0.13 + 0.035 * Math.sin(t * 1.1)); B.root.position.y += H; B.turn(this.g);
      // (the form it is not in is drawn a few times as well, unseen, every bit of it cut away, so the first change does not wait for the graphics card)
      const warm = this.seen && (this.warm ??= 4) > 0 && can(B.turn.of.sky) && can(B.turn.of.solid); if (warm) { this.warm--; for (const q of B.turn.of.all) q.visible = true; }
      this.lift = g; this.halo(t, dt, this.fan.P[0], H / B.root.scale.y, warm, this.fan.show.ring); this.fan.step(dt, M, g, this.gait); this.fire(t, dt, M); }
    B.face({ ...f, brow: f.brow + (this.fan && f.brow < 0.2 ? 0.34 * (1 - f.wide * 0.6) : 0), open: f.open * (this.fan ? mix(0.9, 1, f.wide) : 1) * (M.act === 'pet' ? 1 : eye) * shut, wink: w1, x, y, maw: Math.max(yawn, this.mew) });
    const z = M.act === 'sleep' && this.gait.at > 3, b = 0.5 + 0.5 * Math.sin(t * 1.5); this.bubble.visible = z; if (z) this.bubble.scale.setScalar(0.012 + 0.04 * b * b);
    const hop = M.hop && M.hop.k >= 0, w = this.gait.w, curl = M.act === 'sleep' ? w : 0; this.shade.material.opacity = (hop ? 0.12 : 0.4) * (1 - 0.75 * (this.lift || 0)); if (this.lift != null) this.shade.position.y = 0.006 - (B.root.position.y - M.y) / B.root.scale.y; this.shade.scale.set(1 + curl * 0.35, 1 - curl * 0.3 - w * 0.12, 1); this.shade.position.x = curl * 0.09; this.shade.position.z = -curl * 0.06;
    const h = this.heart, j = M.joy; h.material.opacity = Math.min(1, j * 1.6); h.position.set(0, 0.46 + (1 - j) * 0.25, 0.12);
  }
}
const _p = V(0, 0, 0);
// a moth of light, for playing with: flits before their nose, and is always just gone when they land
let MOTH = null;
function moth(root) {
  if (!MOTH) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.shadowColor = '#7fe8ff'; g.shadowBlur = 7; for (const [y, r, q] of [[24, 19, '#c8f8ff'], [44, 12, '#8fe4ff']]) { g.fillStyle = q; g.beginPath(); g.ellipse(24, y, r, r * 0.62, y < 30 ? -0.6 : 0.5, 0, 7); g.fill(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const G = new THREE.PlaneGeometry(0.036, 0.04); G.translate(0.018, 0, 0); G.rotateX(-1.1); MOTH = { G, m: new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }) }; }
  const o = new THREE.Group(), W = [1, -1].map((s) => { const p = new THREE.Group(), m = new THREE.Mesh(MOTH.G, MOTH.m); p.scale.x = s; p.add(m); o.add(p); return m; }), at = V(0, 0.5, 0.5); o.visible = false; root.add(o); let on = 0;
  return (t, dt, play, k) => { on = Math.max(0, Math.min(1, on + (play ? dt * 2 : -dt * 1.2))); o.visible = on > 0; if (!on) return null; const c = k % 4.2, gone = c > 2.15 && c < 2.7 ? 1 : 0, x = Math.sin(t * 2.3) * 0.05, y = play ? (gone ? 0.42 : c < 2 ? 0.1 + 0.03 * Math.sin(t * 5) : 0.2 + 0.05 * Math.sin(t * 4)) : 0.9, z = 0.33 + 0.03 * Math.sin(t * 1.7), q = 1 - Math.exp(-dt * (gone ? 14 : 5)); at.x += (x - at.x) * q; at.y += (y - at.y) * q; at.z += (z - at.z) * q; o.position.copy(at); o.rotation.y = t * 0.8; o.scale.setScalar(on); W.forEach((m) => { m.rotation.z = 0.25 + 0.85 * Math.sin(t * 26); }); return play ? at : null; };
}
let BUBBLE = null;
function bubbleTex() { if (BUBBLE) return BUBBLE; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), G = g.createRadialGradient(32, 32, 14, 32, 32, 29); G.addColorStop(0, 'rgba(190,230,255,0.18)'); G.addColorStop(0.85, 'rgba(190,230,255,0.5)'); G.addColorStop(1, 'rgba(240,250,255,0.95)'); g.fillStyle = G; g.beginPath(); g.arc(32, 32, 29, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(22, 21, 7, 4.5, -0.7, 0, 7); g.fill(); BUBBLE = new THREE.CanvasTexture(c); BUBBLE.colorSpace = THREE.SRGBColorSpace; return BUBBLE; }
let HEART = null;
function heartTex() {
  if (HEART) return HEART;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#ff6f9f'; g.beginPath(); g.moveTo(32, 54); g.bezierCurveTo(2, 34, 8, 8, 24, 10); g.bezierCurveTo(30, 11, 32, 18, 32, 20); g.bezierCurveTo(32, 18, 34, 11, 40, 10); g.bezierCurveTo(56, 8, 62, 34, 32, 54); g.fill();
  HEART = new THREE.CanvasTexture(c); HEART.colorSpace = THREE.SRGBColorSpace; return HEART;
}

// (no root in the way that a cat would have to go through)
const noWood = (a, b, x, z) => { const n = Math.ceil(Math.hypot(x - a, z - b) / 0.15); for (let i = 0; i <= n; i++) { const h = rootTop(a + ((x - a) * i) / n, b + ((z - b) * i) / n); if (h != null && h > 0.12) return false; } return true; };
const sp = (x, z, ry, acts, y = 0, from = null) => ({ x, z, ry, acts, y, from });
// who lives where: every spot is somewhere they'd choose
export const CREW = [
  { name: 'Biscuit', coat: 'tabby', wing: 'garden', spots: [sp(-28.6, 1.6, -1.6, ['watch', 'sit']), sp(-27.4, -5.4, 0.8, ['sleep', 'wash', 'sit']), sp(-24.2, -3.0, 0.3, ['sit', 'wash']), sp(-25.0, 4.6, 2.2, ['watch', 'sleep'])] },
  { name: 'Ember', coat: 'fox', wing: 'garden', loyal: 1, speed: 0.95, spots: [sp(-30.2, -2.4, -1.4, ['look', 'sit']), sp(-26.2, 1.0, -0.8, ['sit', 'watch']), sp(-23.4, -9.0, 0.4, ['sleep', 'sit']), sp(-26.6, 8.2, 2.2, ['sleep', 'look']), sp(-22.6, 2.2, 1.5, ['sit', 'look'])] },
  { name: 'Nova', coat: 'black', wing: 'bridge', spots: [sp(5.2, -43.6, 3.14, ['watch', 'sit'], 0.55, [4.0, -39.4]), sp(-6.2, -22.8, 2.6, ['sit', 'wash']), sp(3.4, -20.4, -0.4, ['sleep', 'sit']), sp(-12.4, -31.7, -1.57, ['watch', 'sit'])] },
  { name: 'Pixel', coat: 'grey', wing: 'lab', spots: [sp(30.2, 21.4, 1.9, ['sit', 'wash']), sp(30.2, 36.2, 1.4, ['sleep', 'sit']), sp(44.3, 27.4, 1.57, ['watch']), sp(38.4, 21.8, -1.4, ['look', 'sit'])] },
  { name: 'Luna', coat: 'siam', wing: 'museum', spots: [sp(31.6, 0.6, 0.6, ['sleep', 'wash'], 0.42, [31.4, 3.9]), sp(22.2, 1.4, -1.4, ['sit', 'look']), sp(41.7, 4.8, -2.2, ['sit', 'wash']), sp(36.6, -5.2, 0.4, ['watch', 'sit'])] },
  { name: 'Mochi', coat: 'white', wing: 'quarters', spots: [sp(-28.1, 36.95, 0.2, ['sleep', 'wash'], 0.57, [-26.4, 38.2]), sp(-46.4, 37.2, 1.4, ['sleep'], 0.68, [-44.6, 36.4]), sp(-38.6, 43.6, 0, ['watch', 'sit']), sp(-33.4, 31.6, 0.9, ['sit', 'look'])] },
  { name: 'Maple', coat: 'maple', wing: 'atrium', spots: [sp(4.05, 3.42, -2.3, ['sleep', 'wash'], 0.47, [3.1, 3.05]), sp(5.6, -1.4, -1.3, ['watch', 'sit']), sp(1.5, 7.4, 3.0, ['sit', 'look']), sp(5.4, 0.9, -1.7, ['wash', 'sit'])] },
  { name: 'Peach', coat: 'peach', wing: 'atrium', extra: true, spots: [sp(-4.05, -3.42, 0.85, ['sleep', 'sit'], 0.47, [-3.1, -3.05]), sp(-5.5, 1.5, 1.4, ['watch', 'wash']), sp(-1.4, -7.4, 0.2, ['sit', 'look']), sp(-5.6, -0.8, 1.7, ['look', 'sit'])] },
  { name: 'Domino', coat: 'tuxedo', wing: 'hangar', spots: [sp(5.6, 23.6, -0.6, ['sit', 'wash']), sp(4.4, 29.6, 0.2, ['watch', 'look']), sp(8.6, 29.2, -0.3, ['sit', 'sleep']), sp(8.2, 22.4, -1.2, ['look', 'sit'])] },
  { name: 'Cobalt', coat: 'blue', wing: 'hangar', extra: true, spots: [sp(-13.5, 22.8, 1.2, ['sleep', 'watch'], 1.2, [-12.4, 22.8]), sp(-4.6, 24.4, 0.5, ['sit', 'wash']), sp(-7.2, 29.4, 0.4, ['watch', 'sit']), sp(-9.4, 24.0, 0.7, ['look', 'sit'])] },
  { name: 'Dumpling', coat: 'calico', wing: 'garden', spots: [sp(-24.4, 7.4, 2.6, ['sit', 'wash']), sp(-22.8, 3.8, -1.4, ['sleep', 'sit']), sp(-27.6, -2.6, -1.2, ['look', 'watch'])] },
];
export async function buildPets(A, view, ctx, wings) {
  // (the Garden as the fox knows it: made of the boxes you walk on)
  const W = view.water, G = CREW.find((c) => c.coat === 'fox'), nav = new Nav(A.boxes.filter((b) => b.min.x < C[0] + RW + 1 && b.max.x > C[0] - RW - 1 && b.min.z < C[1] + RW + 1 && b.max.z > C[1] - RW - 1).map((b) => [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z]), { area: [C[0] - RW - 1, C[1] - RW - 1, C[0] + RW + 1, C[1] + RW + 1], water: (x, z) => W?.levelAt(x, z) ?? null, wood: rootTop, start: [G.spots[1].x, 0, G.spots[1].z] });
  const friends = () => pets.filter((p) => p.wing === 'garden' && !p.B.fox).map((p) => p.mind);
  const pets = []; for (const c of CREW.filter((q) => !(q.extra && lean()))) { // (a phone has one cat fewer in the big rooms; one at a time, the page alive between them)
    await breath();
    const p = new Pet(c.name, c.coat, c.spots, { loyal: c.loyal ?? 0.5, speed: c.speed ?? 0.75, clear: (a, b, x, z) => clearWay(A.boxes, a, b, x, z) && noWood(a, b, x, z), friends: () => pets.filter((q) => q !== p && q.wing === c.wing && !q.B.fox).map((q) => q.mind), ...(c.coat === 'fox' && { nav, koi: () => W?.shoal() || [], cats: friends, dance: () => W?.school?.dancing || 0, form: eden.s?.ember ? 1 : 0 }) });
    p.gl = view.app?.renderer; p.wing = c.wing; wings[c.wing].add(p.B.root);
    const at = V(0, 0, 0); p.spot = { pos: at, r: 1.15, act: 'pet', arg: p, text: () => `Pet ${c.name}${p.mind.act === 'sleep' ? ' · asleep' : c.coat === 'fox' ? ' the nine-tailed fox' : ''}` };
    if (p.fan) p.spot.also = { act: 'form', arg: p, text: () => (p.mind.form ? 'Physical form' : 'Galaxy form') };
    A.interact.unshift(p.spot); // (first in the list: a station you stand at comes before a cat at your feet)
    pets.push(p);
  }
  let here = null; const last = V(0, -99, 0); view.idle = 0; // (how long you have stood still: a cat comes to your legs, petMind.js)
  ctx.room = (id) => { here = id; };
  ctx.ticks.push((dt) => {
    const at = view.area === A ? view.ctrl?.pos : null; if (at && at.distanceTo(last) < 0.03) view.idle += dt; else { view.idle = 0; if (at) last.copy(at); }
    const you = at && { x: at.x, y: at.y, z: at.z, yaw: view.ctrl.yaw, idle: view.idle };
    for (const p of pets) { if (!wings[p.wing].visible || ctx.asleep?.(p.wing)) continue; const M = p.mind, was = M.act; p.update(dt, you && here === p.wing ? you : null); if (M.act === 'weave' && was !== 'weave') { audio.garden.mrrp(false); setTimeout(() => audio.garden.purr(voice(p.name)), 600); } p.spot.pos.set(M.x, p.fan ? M.y : 0, M.z);
      if (p.fan && W) { { const h = M.y < -3.4 && M.y > -4.6 && !M.hop && !M.wet ? A.slope?.(M.x, M.z, M.y + 0.2) : null; if (h != null && Math.abs(h - M.y) < 0.6) p.B.root.position.y += h - M.y; } if (p.fan && W) W.tread(M.form && M.wet ? { x: M.x, z: M.z, v: M.v } : null, dt); const near = you && Math.hypot(you.x - M.x, you.z - M.z) < 14; for (const n of M.news.splice(0)) { if (n.splash) W.splash(...n.splash); else if (near) { audio.garden.mrrp(true); } } } }
  });
  view.pets = pets;
  // a hand held out: act 'pet' (ui/edenUi.js)
  view.petOne = (p) => { p.mind.pet(); audio.garden.mrrp(p.B.fox); if (!p.B.fox) setTimeout(() => audio.garden.purr(voice(p.name)), 380); };
  // the fox, from one of its forms to the other: act 'form'
  view.turnFox = (p) => { if (!p.mind.turn(undefined, true)) return; eden.s.ember = p.mind.form; eden.save(); audio.garden.mrrp(true); };
  return pets;
}
export const mergeParts = (L) => mergeGeometries(L);
