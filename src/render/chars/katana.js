import * as THREE from 'three';
import { audio } from '../../audio/audio.js';
import { loadKatanaPack, loadPack, retargetPack, layerClip, rmAt } from './katanaPack.js';
import { makeWarp, clipTime, clipRate } from '../mech/mechSkin.js';
import { Beam } from '../mech/swordFx.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { setArm, twoBoneIK } from './handIK.js';
import { BladeKit, KIT, RAGE_COLOR, shotgun, wound, woundMul, slow, makeLane, setLane, distToLane, strafeLegs, waistFor } from './bladeKit.js';
import { makePistol, PISTOL_LEN } from './gun.js';
import { oneMeshEach } from './oneMesh.js';
import { mountFps } from './gunView.js';
import { Bullets } from './bullets.js';
import { CLASSES } from './classes.js';
import { makeRifle, makeScythe, rail } from './sniperKit.js';
import { SniperArts } from './sniperArts.js';
import { charmsOf, flight, flyer, makeFan, FLICK, makeGust, makeStars } from './mediumKit.js';
import { fanDances } from './fanMoves.js';
import { MediumArts } from './mediumArts.js';
import { TemporalKit } from './temporal.js';
import { burstWall } from './wallRun.js';
import { UNLOCK } from '../../data/loot.js';
import { easeWaist, OffHand, bladeFps, gunblade } from './gunblade.js';
import { armed, armsKey, makeClose, makeFar, wornBy } from './arsenal.js';

// Sword and pistol combat for the VRM characters, on the anime katana pack (see katanaPack.js) and the Daywalker
// kit (bladeKit.js: Blade's kit from Marvel Rivals).
// What is in the hands, and its numbers, is the class's (classes.js): sword and pistol, scythe and rifle (sniperKit.js), or
// fan and throwing stars (mediumKit.js). The Duelist has both of theirs in hand at once, and its strikes shoot (gunblade.js).
// Footwork: the strikes carry the pack's root motion, so the body travels with the steps and the feet stay planted;
// toward a target the root motion is warped (stretched or shortened) so the cut lands at sword's reach. A foot pass
// keeps the lowest foot on the ground. Moves:
//   J / click (hold)     sword: 5-hit slash chain (sprinting: running slash; in the air: 3-hit air combo)
//                        pistol: single bolts, twelve to a cell, reloads on its own
//   R / middle-click     swap sword and pistol
//   E                    Daywalker Dash, three charges: the sword's cuts and slows what it passes, the pistol's ends in
//                        a fan of shots that wounds; hold jump to dash upward (also in the air, twice; a hit gives one
//                        back). With the stick held it runs straight on into a sprint. On a wall: a burst along it
//   F / right-click hold Scarlet Shroud: block with the sword (you can still walk)
//   B / C                Bloodline Awakening: a sword stance; hits fill a meter that speeds the cuts into a whirlwind
//   Q                    Thousand-Fold Slash: lay a path, confirm with attack, dash down it; the path is cut to ribbons
//   L                    launcher: a rising cut that carries you into the air; in the air: plunge with a shockwave

const UP = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _U = new THREE.Vector3(), _V = new THREE.Vector3();
const _g1 = new THREE.Vector3(), _g2 = new THREE.Vector3(), _g3 = new THREE.Vector3(), _g4 = new THREE.Vector3(), _lq = new THREE.Quaternion();
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = new THREE.Vector3();
const clamp = THREE.MathUtils.clamp;
const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const SWING_K = 1.25;                  // makeWarp's swing speed factor

// the VRM normalized humanoid as a retarget target (VRM 0.x faces -Z inside its scene: a half turn)
export function vrmRig(vrm) {
  return {
    root: vrm.scene,
    node: (b) => vrm.humanoid.getNormalizedBoneNode(b),
    G: new THREE.Quaternion().setFromAxisAngle(UP, vrm.meta?.metaVersion === '0' ? Math.PI : 0),
  };
}

// retarget the pack onto a VRM; clip names get a 'k_' prefix (the Mixamo locomotion uses idle / run / jump)
export async function retargetKatanaVrm(vrm) {
  const pack = await loadKatanaPack();
  const r = retargetPack(pack, vrmRig(vrm));
  const pre = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => ['k_' + k, v]));
  for (const [k, c] of Object.entries(r.clips)) c.name = 'k_' + k;
  // walking behind the block: the Mixamo walk's legs under the held guard
  let walkClip = null;
  try {
    const loco = await loadPack('loco'), lr = retargetPack(loco, vrmRig(vrm), ['walk']);
    const walk = lr.clips.walk;
    // the plain walk too, for walking pace on foot (a part-pushed stick): its stride speed on this body, m/s
    const wj = loco.json.clips.walk;
    if (walk && wj?.travel?.[0] > 0) { walkClip = walk.clone(); walkClip.name = 'walk'; walkClip.speed = (wj.travel[0] * lr.scale) / wj.dur; }
    const lower = ['hips', 'leftUpperLeg', 'leftLowerLeg', 'leftFoot', 'leftToes', 'rightUpperLeg', 'rightLowerLeg', 'rightFoot', 'rightToes']
      .map((b) => vrm.humanoid.getNormalizedBoneNode(b)?.name).filter(Boolean);
    if (walk && r.clips.block) {
      r.clips.block_walk = layerClip('k_block_walk', walk, r.clips.block, 0.6, lower);
      const two = r.meta.clips.block.two?.[18] ?? 1;                     // both hands stay on the handle
      r.meta.clips.block_walk = { dur: walk.duration, swings: [], two: new Float32Array(Math.ceil(walk.duration * 30) + 2).fill(two) };
    }
  } catch (e) { console.warn('guard walk unavailable', e); }
  return { clips: Object.values(r.clips), meta: { ...r.meta, clips: pre(r.meta.clips) }, rm: pre(r.rm), grip: r.grip, height: r.meta.height, walk: walkClip };
}

// ---------------- moves from the swing data ----------------
// a move plays [start, end] of a clip; its hit window [t0, t1] spans swings i0..i1; time follows makeWarp's curve
function span(meta, rm, clip, i0, i1, { lead = 0.22, tail = 0.4, speed = 1, extra = {} } = {}) {
  const info = meta.clips[clip];
  const sw = info.swings.slice(Math.min(i0, info.swings.length - 1), i1 + 1);
  const t0 = sw[0].t0, t1 = sw[sw.length - 1].t1;
  const start = Math.max(0, t0 - lead), end = Math.min(info.dur, t1 + tail);
  const ss = speed * SWING_K;
  const reach = Math.max(...sw.map((s) => s.reach));
  const hang = Math.max(...sw.map((s) => Math.max(Math.abs(s.h0), Math.abs(s.h1))));
  return makeWarp({
    clip, start, speed, seg: [start, t0, t1, end], rm: rm[clip], dmg: 14, hitstop: 0.06,
    arcs: sw.map((p) => ({ ...p, dt: (p.t0 - t0) / ss, dur: Math.max(0.03, (p.t1 - p.t0) / ss) })),
    rangeM: reach + 0.35, cone: clamp(hang + 0.45, 0.8, Math.PI),
    ...extra,
  }, start);
}
// consecutive hits of one clip: swings grouped when closer than `gap`, each group one move whose segment runs
// from midway after the previous group to midway before the next (so chained hits flow through the clip)
function chainOf(meta, rm, clip, { minPeak = 16, gap = 0.12, limit = 9, speed = 1, base = {}, last = {}, lead = 0.2, tail = 0.4 } = {}) {
  const info = meta.clips[clip];
  const sw = info.swings.filter((s) => s.peak >= minPeak);
  const groups = [];
  for (let i = 0; i < sw.length; i++) {
    const g = groups[groups.length - 1];
    if (g && sw[i].t0 - sw[g[1]].t1 < gap) g[1] = i; else groups.push([i, i]);
  }
  const G = groups.slice(0, limit);
  const all = info.swings;
  return G.map(([i0, i1], k) => {
    const a = sw[i0], b = sw[i1];
    const ia = all.indexOf(a), ib = all.indexOf(b);
    const prevEnd = k ? sw[G[k - 1][1]].t1 : null, nextStart = k < G.length - 1 ? sw[G[k + 1][0]].t0 : null;
    const leadK = k ? (a.t0 - prevEnd) / 2 : lead, tailK = nextStart != null ? (nextStart - b.t1) / 2 : tail;
    return span(meta, rm, clip, ia, ib, { lead: leadK, tail: tailK, speed, extra: k === G.length - 1 ? { ...base, ...last } : base });
  });
}

// polished steel throws a lamp back many times brighter than the street, and at night that bloomed into a white bar: what
// it reflects stops short of the glow (its own fire, when the frenzy lights the edge, does not)
const calmSteel = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = min(outgoingLight, vec3(0.6) + totalEmissiveRadiance);\n#include <opaque_fragment>'); };

// A katana, +Y along the blade, +X the cutting edge: wrapped grip, gold tsuba, slightly curved steel blade.
export function makeKatana(L = 0.85) {
  const g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0xdfe6ee, metalness: 1, roughness: 0.16, envMapIntensity: 1.6 });
  const edge = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.06, emissive: 0x9fd8ff, emissiveIntensity: 0.25 });
  for (const m of [steel, edge]) m.onBeforeCompile = calmSteel;
  const wrap = new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.85 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xc9a24a, metalness: 0.9, roughness: 0.3 });
  const grip = L * 0.3;
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, grip, 10), wrap);
  handle.position.y = -grip * 0.5;
  for (let i = 0; i < 6; i++) {
    const d = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.003, 4, 8), gold);
    d.rotation.x = Math.PI / 2; d.position.y = -grip * (0.12 + i * 0.15); g.add(d);
  }
  const kashira = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.02, 10), gold); kashira.position.y = -grip - 0.008;
  const tsuba = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.008, 18), gold); tsuba.position.y = 0.004;
  const bl = new THREE.BoxGeometry(0.03, L, 0.006, 1, 24, 1);
  const pos = bl.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) + L / 2, k = y / L;
    const w = 1 - 0.35 * k - (k > 0.92 ? (k - 0.92) / 0.08 * 0.6 : 0);
    let x = pos.getX(i) * w;
    if (k > 0.92 && pos.getX(i) > 0) x -= (k - 0.92) / 0.08 * 0.02;            // kissaki: the point sweeps back
    pos.setX(i, x - 0.035 * k * k);
    pos.setY(i, y);
  }
  bl.computeVertexNormals();
  const blade = new THREE.Mesh(bl, steel);
  blade.position.y = 0.01;
  const eg = new THREE.BoxGeometry(0.004, L * 0.94, 0.0065, 1, 24, 1);
  const ep = eg.attributes.position;
  for (let i = 0; i < ep.count; i++) { const y = ep.getY(i) + L * 0.47, k = y / L; ep.setX(i, 0.015 * (1 - 0.35 * k) - 0.035 * k * k); ep.setY(i, y); }
  const edgeM = new THREE.Mesh(eg, edge); edgeM.position.y = 0.01;
  g.add(handle, kashira, tsuba, blade, edgeM);
  oneMeshEach(g);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.userData.length = L;
  g.userData.edge = edge;
  g.userData.steel = g.children.filter((o) => o.material === steel || o.material === edge); // (hidden while it is in its scabbard)
  return g;
}

// THE SCABBARD, in the sword's own frame (so the sheathed sword sits in it at the origin): ink lacquer over the blade's own
// curve, a horn mouth, a wrap of orange cord, one paper band cut on the slant, a metal foot, and two short straps toward
// the belt. One mesh: its colours are in its vertices.
const INK = [0.016, 0.014, 0.022], ORANGE = [0.86, 0.1, 0.012], PAPER = [0.82, 0.76, 0.6], HORN = [0.05, 0.035, 0.03], BRASS = [0.42, 0.26, 0.06];
const tinted = (geo, c) => {
  geo = geo.index ? geo.toNonIndexed() : geo;
  const n = geo.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const k = typeof c === 'function' ? c(geo.attributes.position, i - (i % 3)) : c; a.set(k, i * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
};
// (one for all of them, for good: with one of its own, made and thrown away at every change of who you are, its shader went too,
// and the scabbard was missing from your hip for the four seconds a new one is left to rest, patient.js)
const LACQUER = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.1 }), CORD = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
LACQUER.onBeforeCompile = calmSteel;
const SAGEO = 0.15; // (where along it the cord is tied)
export function makeScabbard(L) {
  const len = L * 1.04, bend = (y) => -0.035 * (y / L) * (y / L);
  // a tube of an oval cut, rings along y: [y, half width along the blade, half thickness]
  const tube = (y0, y1, a, b, rings, cap = true) => {
    const c = new THREE.CylinderGeometry(1, 1, 1, 14, rings, !cap), p = c.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const k = p.getY(i) + 0.5, y = y0 + (y1 - y0) * k, t = 1 - 0.22 * (y / len);
      p.setXYZ(i, p.getX(i) * a * t + bend(y), y, p.getZ(i) * b * t);
    }
    c.computeVertexNormals();
    return c;
  };
  const parts = [
    tinted(tube(0.008, len, 0.0235, 0.0155, 60), (p, i) => {
      // (the band is cut 12 degrees off square, like every line of ours; whole triangles, so its edge is clean)
      const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3, s = (y + z * 0.9) / len;
      return s > 0.3 && s < 0.37 ? PAPER : s > 0.385 && s < 0.4 ? ORANGE : INK;
    }),
    tinted(tube(0.006, 0.03, 0.0262, 0.0182, 1), HORN),
    tinted(tube(len - 0.05, len + 0.006, 0.0262, 0.0182, 2), BRASS),
  ];
  for (let i = 0; i < 6; i++) parts.push(tinted(tube(L * SAGEO + i * 0.0095, L * SAGEO + i * 0.0095 + 0.0085, 0.0272, 0.0195, 1), ORANGE));
  for (const y of [L * 0.07, L * 0.27]) {
    parts.push(tinted(tube(y, y + 0.02, 0.0265, 0.0185, 1), HORN));
    parts.push(tinted(new THREE.BoxGeometry(0.018, 0.018, 0.05).translate(bend(y), y + 0.01, 0.036), HORN));
  }
  const m = new THREE.Mesh(mergeGeometries(parts), LACQUER);
  m.castShadow = true; m.frustumCulled = false;
  return m;
}
// the cord's loose end: a loop and two tails hanging from the knot (its origin), straight down. It swings about that point
export function makeCord() {
  const V = (x, y, z) => new THREE.Vector3(x, y, z), rope = (pts, r = 0.0048) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, r, 5);
  const parts = [
    new THREE.IcosahedronGeometry(0.013, 1),
    rope([V(0, 0, 0), V(0.004, -0.06, 0.03), V(0.006, -0.135, 0.018), V(0.004, -0.14, -0.012), V(0.002, -0.07, -0.022), V(0, 0, 0)]),
    rope([V(0, 0, 0), V(0.012, -0.09, 0.008), V(0.01, -0.205, 0.014)]),
    rope([V(0, 0, 0), V(0.01, -0.08, -0.01), V(0.014, -0.17, -0.016)]),
    new THREE.CylinderGeometry(0.006, 0.0105, 0.036, 7).translate(0.01, -0.218, 0.014),
    new THREE.CylinderGeometry(0.006, 0.0105, 0.036, 7).translate(0.014, -0.184, -0.016),
  ].map((g) => tinted(g, ORANGE));
  const m = new THREE.Mesh(mergeGeometries(parts), CORD);
  m.castShadow = true; m.frustumCulled = false;
  return m;
}

// ---------------- the fighter ----------------
const DASH_DIST = 8.5, DASH_DUR = 0.3, AIR_DASH_DUR = 0.26, AIR_DASHES = 2;
const ULT_LEN = 16, ULT_W = 3.8;             // the Thousand-Fold Slash's path: length and width, metres
const GUN_RANGE = 30, GUN_REACH = 220;      // metres: full-damage range, and how far a bolt flies
const SHOT_DMG = 15, FAN_DMG = 6, FAN = { range: 14, spread: 0.2, pellets: 8 };      // a pistol shot; the dash's fan of shots
// Rush clip phases (seconds): crouch, held iai stance, the dash, the finish
const RUSH = { crouch: 0.6, holdA: 0.85, holdB: 2.2, dash0: 2.45, dash1: 4.15, end: 4.9 };
const STEEL = 0x9fd8ff;
const TOSS = 15, GUST = { t: 0.8, len: 7.5, dmg: 12 };  // what the thrown fan does, each way; the gust: how long, how far, what it does
const STAR = { dmg: 11, range: 46, n: 3, fan: 7, apart: 0.14, wide: 0.6, cone: 0.5, aimed: 0.12, most: 6, burst: 46 }; // what one does, how far; a throw of three, or the dash's seven; the angle from one to the next, and how far the seven reach; the cone they look for a foe in; so many in one foe go off together, and what that does
const FT = [0, 0.05, 0.12, 0.23, 0.33, 0.42]; // (a throw: gone by the second, wide by the third)
const RIFLE = { reach: 130, near: 60, hip: 34, scoped: 48, steady: 36, head: 1.75, still: 0.7, back: 6.5 }; // metres; damage from the hip, through the scope, and what holding still adds; s to be still; the leap back

export class HumanSword {
  // ch: VrmChar with ch.katana from retargetKatanaVrm; fx: SwordFx in the same scene
  // cls: the class (chars/classes.js)
  // wear: what they have from the locker (arsenal.js); your own, unless it is somebody else
  constructor(ch, fx, scene, cls = CLASSES[0], wear = wornBy(cls.id)) {
    this.key = armsKey(cls, wear); cls = armed(cls, wear);
    this.ch = ch; this.fx = fx; this.cls = cls;
    this.kit = new BladeKit(cls);
    const B = cls.blade, sniper = cls.gun.scope, fan = !!cls.fan, person = ch.baseHeight / 1.65; // (the sniper's two and the fan are as big as who holds them)
    this.rage = cls.rage ?? RAGE_COLOR; this.stars = []; // (thrown, and not there yet)
    const k = ch.katana, meta = k.meta, rm = k.rm;
    const last = (c) => meta.clips[c].swings.length - 1;
    this.moves = {
      ground: chainOf(meta, rm, 'k_combo1', { speed: 1.12 * B.speed, minPeak: 25, gap: 0.09, limit: 5, base: { dmg: 14 }, last: { dmg: 26, finisher: true, hitstop: 0.1 } }),
      run: span(meta, rm, 'k_run_attack', 0, last('k_run_attack'), { lead: 0.08, tail: 0.25, speed: B.speed, extra: { dmg: 18, run: true, cone: 1.2 } }),
      launch: span(meta, rm, 'k_jump_attack', 0, 0, { lead: 0.2, tail: 0.18, speed: 1.05 * B.speed, extra: { dmg: 18, launch: true, hitstop: 0.08 } }),
      air: chainOf(meta, rm, 'k_aerial', { speed: 1.25 * B.speed, minPeak: 40, gap: 0.09, limit: 3, base: { dmg: 12, air: true }, last: { dmg: 20, heavy: true, hitstop: 0.1 } }),
      // Bloodline Awakening's whirlwind: the spinning cuts of the circle clip, repeated while the attack is held
      whirl: span(meta, rm, 'k_circle', 1, 1, { lead: 0.06, tail: 0.1, speed: 1.35 * B.speed, extra: { dmg: 11, cone: Math.PI, rangeM: 2.5, whirl: true, hitstop: 0.02 } }),
      plunge: span(meta, rm, 'k_combo_down', 1, 1, { lead: 0.3, tail: 0.35, speed: 1.15 * B.speed, extra: { dmg: 30, plunge: true, heavy: true, hitstop: 0.1 } }),
    };
    if (cls.twin) { const G = gunblade(meta, rm, B, span, chainOf), M = this.moves; M.ground = G.ground; M.pause = G.pause; M.run.shots = G.run; M.launch.shots = G.launch; M.air.forEach((m, i) => { m.shots = G.air[Math.min(i, 2)]; m.dmg += 3; }); M.run.dmg += 3; M.whirl.shots = []; M.whirl.dmg += 3; }
    // (the fan's own: fanMoves.js)
    const dance = fan ? fanDances(ch, new THREE.Vector3(0.14, 0.45, 0).multiplyScalar(person)) : null; this.rush = dance ? 'k_fan_rush' : 'k_rush';
    if (dance) {
      const M = this.moves, one = (clip, i0, i1, o, extra) => span(dance.meta, dance.rm, clip, i0, i1, { ...o, extra }), v = B.speed;
      M.ground = chainOf(dance.meta, dance.rm, 'k_fan', { speed: 1.0 * v, gap: 0.2, lead: 0.22, tail: 0.6, base: { dmg: 14 }, last: { dmg: 26, finisher: true, hitstop: 0.1 } });
      M.air = chainOf(dance.meta, dance.rm, 'k_fan_air', { speed: 1.1 * v, gap: 0.1, lead: 0.18, tail: 0.3, base: { dmg: 12, air: true }, last: { dmg: 20, heavy: true, hitstop: 0.1 } });
      M.run = one('k_fan_leap', 0, 0, { lead: 0.14, tail: 0.3, speed: v }, { dmg: 18, run: true, cone: Math.PI }); M.launch = one('k_fan_rise', 0, 0, { lead: 0.24, tail: 0.2, speed: v }, { dmg: 18, launch: true, hitstop: 0.08 });
      M.whirl = one('k_fan_turn', 0, 0, { lead: 0.08, tail: 0.08, speed: 1.3 * v }, { dmg: 11, cone: Math.PI, rangeM: 2.5, whirl: true, hitstop: 0.02 }); M.plunge = one('k_fan_drop', 0, 0, { lead: 0.3, tail: 0.4, speed: 1.1 * v }, { dmg: 30, plunge: true, heavy: true, hitstop: 0.1 });
    }
    // a longer weapon reaches further, and its arcs are as wide
    for (const mv of Object.values(this.moves).flat()) { mv.rangeM += B.reach; mv.dmg *= B.dmg; mv.arcs = mv.arcs.map((a) => ({ ...a, r: a.r + B.reach })); }
    // the fan: the third cut mends, the last of the chain sends it out flat and back, the last one in the air upright, and what
    // lifts you sends a gust ahead
    if (fan) { const G = this.moves.ground, A = this.moves.air; if (G[2]) G[2].mend = true; G[G.length - 1].toss = 'flat'; A[A.length - 1].toss = 'up'; this.moves.launch.gust = true; }
    this.fx0 = fx; this.cast = null; this.wind = null; this.toss = null; this.gust = null; this.poise = 0;
    this.act = null;                     // current action: { kind: 'move' | 'dash' | 'guard', ... }
    this.combo = 0; this.comboGap = 9; this.buf = null; this.bufT = 0;
    this.drawnT = 0; this.hitstop = 0; this.shake = 0; this.now = 0;
    this.airDashes = AIR_DASHES; this.zone = null;
    const rare = UNLOCK[wear[2]] ? makeClose(wear[2], sniper || fan ? person : k.grip.length * 0.95) : null, rareGun = UNLOCK[wear[3]] ? makeFar(wear[3], sniper ? person : PISTOL_LEN * Math.max(0.9, ch.hands?.right?.size || 1)) : null;
    this.glow = rareGun?.userData.glow ?? cls.glow; // (what comes out of the gun)
    this.edgeCol = rare?.userData.glow ?? null;
    this.pale = rare ? new THREE.Color(rare.userData.glow).lerp(new THREE.Color(0xffffff), 0.55).getHex() : sniper ? 0xffc4e2 : fan ? 0xc8ffe6 : 0xcfe9ff;
    this.trail = fx.makeTrail(this.pale);
    this.hits = new Set();
    const size = person;
    this.katana = rare || (sniper ? makeScythe(size, cls.glow) : fan ? makeFan(size, cls.glow) : makeKatana(k.grip.length * 0.95));
    this.foldK = 1; this.katana.userData.fold?.(1);
    this.edgeOf = [this.katana.userData.edge.emissive.getHex(), this.katana.userData.edge.emissiveIntensity];
    this.edgeMat = this.katana.userData.edge;
    // the scabbard at the left hip, always there; the sword sits in it until it is drawn. mount: the point on the belt;
    // scab swings a little about it, the cord a lot
    this.mount = new THREE.Group();
    this.scab = new THREE.Group();
    this.mount.add(this.scab);
    const inScabbard = !sniper && !fan && (!rare || rare.userData.scabbard); // (the rare ones hang there as they are, but for the long sword)
    this.cord = inScabbard ? makeCord() : new THREE.Group();
    if (inScabbard) this.scab.add(makeScabbard(this.katana.userData.length)); // (the scythe and the fan hang there folded, in nothing)
    this.mount.add(this.cord);
    this.swing = { was: null, at: new THREE.Vector3(), vel: new THREE.Vector3(), x: 0, z: 0, vx: 0, vz: 0 };
    const H = ch.vrm.humanoid;
    this.handNode = H.getNormalizedBoneNode('rightHand');
    this.hipNode = H.getNormalizedBoneNode('hips');
    this.feet = ['leftFoot', 'rightFoot', 'leftToes', 'rightToes'].map((b) => H.getNormalizedBoneNode(b)).filter(Boolean);
    this.handL = H.getNormalizedBoneNode('leftHand'); this.footRest = this.footHeight();
    this.sheathPose();
    this.hipNode.add(this.mount);
    const nb = (b) => H.getNormalizedBoneNode(b);
    this.hands = ch.hands;                                                   // measured on the rest pose (vrmChar)
    this.spineNodes = ['spine', 'chest', 'upperChest'].map(nb).filter(Boolean);
    this.headNode = nb('head');
    this.armL = ['leftUpperArm', 'leftLowerArm', 'leftHand'].map(nb);
    this.armR = ['rightUpperArm', 'rightLowerArm', 'rightHand'].map(nb); this.hipLegs = ['leftUpperLeg', 'rightUpperLeg'].map(nb); this.faceZ = this.hipLegs[0]?.position.x < 0 ? -1 : 1; this.keepL = {}; this.keepR = {}; // (setArm)
    this.twoK = 0;
    this.off = cls.twin && this.hands?.left?.ok ? new OffHand(this) : null; // (the hand with the pistol)
    // the pistol: in the right hand when it is the weapon, holstered on the right thigh otherwise
    // (the rifle: slung across the back)
    this.gun = rareGun || (sniper ? makeRifle(size, cls.glow) : fan ? makeStars(Math.max(0.9, this.hands?.right?.size || 1), cls.glow) : makePistol(PISTOL_LEN * Math.max(0.9, this.hands?.right?.size || 1)));
    this.twist = 0;
    this.aimK = 0; this.recoil = 0; this.aimDir = new THREE.Vector3(0, 0, 1);
    this.bullets = new Bullets(scene, fx);
    this.world = null;                       // the level's ray (set by the view): bolts stop at walls and floors
    this.held = null; this.slingK = this.slingT = this.slowT = 0; this.lift = 0; this.sway = 0; // (the rifle on the back: slingStep)
    this.beam = new Beam(scene, sniper || fan ? cls.glow : 0xbfe6ff);
    this.beamT = 0;
    // the Thousand-Fold Slash's path on the floor
    this.lane = makeLane();
    scene.add(this.lane);
    this.arts = cls.breath ? new SniperArts(this, scene) : fan ? new MediumArts(this, scene) : null; // (the sniper's own awakening and ultimate; the medium's ultimate)
    if (fan) { this.air = charmsOf(scene); this.air.users++; }
    this.temporal = new TemporalKit(this, scene);  // (three arts more, out of temporal energy: chars/temporal.js)
    this.skin = UNLOCK[wear[0]]?.look || null;
    this.hold('');
    this.stance = null;                      // how they stand while nothing happens (chars/stances.js), set by the street
    ch.onPose = (dt) => this.pose(dt);
  }

  get busy() { return !!this.act; }

  // the lowest foot's height in the VRM scene frame (feet / toes)
  footHeight() {
    const scene = this.ch.vrm.scene;
    scene.updateMatrixWorld(true);
    const inv = _m.copy(scene.matrixWorld).invert();
    let y = Infinity;
    for (const n of this.feet) { _p.setFromMatrixPosition(n.matrixWorld).applyMatrix4(inv); y = Math.min(y, _p.y); }
    return y;
  }

  sheathPose() {
    const H = this.ch.vrm.humanoid, scene = this.ch.vrm.scene;
    scene.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(scene.matrixWorld).invert();
    const p = (b) => new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().multiplyMatrices(inv, H.getNormalizedBoneNode(b).matrixWorld));
    const hips = p('hips'), lleg = p('leftUpperLeg'), rleg = p('rightUpperLeg'), head = p('head');
    const left = lleg.clone().sub(rleg).normalize();
    const fwd = new THREE.Vector3().crossVectors(left, head.clone().sub(hips).normalize()).normalize();
    // the sword: its guard just ahead of the left hip, outside whatever is worn there (measured on this body), the grip
    // rising forward, the scabbard falling away behind and out, so from the back it is a slant beside the legs. Worn edge up
    const w = this.ch.vrm.rest?.hip?.w || lleg.distanceTo(rleg) * 0.85, u = this.ch.baseHeight / 1.65;
    const dir = fwd.clone().multiplyScalar(-0.72).addScaledVector(UP, -0.62).addScaledVector(left, 0.26).normalize();
    const edge = UP.clone().addScaledVector(dir, -UP.dot(dir)).normalize();
    this.sheath = {
      p: left.clone().multiplyScalar(w + 0.024).addScaledVector(fwd, 0.085 * u).addScaledVector(UP, 0.025 * u),
      q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(edge, dir, new THREE.Vector3().crossVectors(edge, dir))),
      left, fwd,
      // (against a wall, or a car: turned in behind the leg)
      in: new THREE.Quaternion(),
    };
    const dir2 = fwd.clone().multiplyScalar(-0.42).addScaledVector(UP, -0.9).addScaledVector(left, -0.05).normalize(), edge2 = UP.clone().addScaledVector(dir2, -UP.dot(dir2)).normalize();
    this.sheath.in.setFromRotationMatrix(new THREE.Matrix4().makeBasis(edge2, dir2, new THREE.Vector3().crossVectors(edge2, dir2)));
    this.mount.position.copy(this.sheath.p);
    this.scab.quaternion.copy(this.sheath.q);
    this.cord.position.set(-0.02, this.katana.userData.length * (SAGEO + 0.03), -0.012).applyQuaternion(this.sheath.q);
    // the rifle's sling: flat on the back, the barrel up over the right shoulder
    const R = this.ch.vrm.rest, bone = ['upperChest', 'chest', 'spine'].map((b) => H.getNormalizedBoneNode(b)).find(Boolean);
    const along = UP.clone().multiplyScalar(0.8).addScaledVector(left, -0.6).normalize(), out = fwd.clone().negate(), up = new THREE.Vector3().crossVectors(out, along);
    this.sling = {
      bone, p: out.clone().multiplyScalar(Math.abs(R?.back ?? 0.1) + 0.055 * u).addScaledVector(along, -0.3 * u).addScaledVector(UP, -0.02 * u),
      q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(along, up, out)),
      // (on its way there: held up beside the right shoulder, the barrel to the sky)
      midP: fwd.clone().multiplyScalar(0.1 * u).addScaledVector(left, -0.27 * u).addScaledVector(UP, 0.02 * u),
      midQ: (() => { const x = UP.clone().multiplyScalar(0.9).addScaledVector(fwd, 0.44).normalize(), y = UP.clone().multiplyScalar(0.44).addScaledVector(fwd, -0.9).addScaledVector(left, -0.3).normalize(), z = new THREE.Vector3().crossVectors(x, y).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y.crossVectors(z, x), z)); })(),
    };
    // holster: on the right thigh, barrels down, the grip to the rear
    const down = new THREE.Vector3(0, -1, 0);
    this.holster = {
      p: rleg.clone().sub(hips).multiplyScalar(1.75).addScaledVector(fwd, -0.02).add(new THREE.Vector3(0, -0.02, 0)),
      q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(down, fwd, new THREE.Vector3().crossVectors(down, fwd))),
    };
  }

  // what the right hand holds: 'sword', 'gun' or '' (both stowed)
  hold(what) {
    if (this.held === what) return;
    this.held = what;
    const k = this.katana, gun = this.gun, g = this.ch.katana.grip, R = this.hands?.right;
    const both = this.off && what !== ''; this.drawn = what === 'sword' || both;
    if ((what === 'sword' || both) && R?.ok) {
      // in the fist: the handle through the finger loops, the tsuba just above the index finger
      this.handNode.add(k); k.quaternion.copy(R.q); k.scale.set(1, 1, 1);
      k.position.copy(R.centre).addScaledVector(R.axis, R.width * 0.5 + 0.026 * R.size);
      // (a fan: its rivet under the thumb, the ribs out between it and the fingers)
      if (this.cls.fan) k.position.copy(R.centre).addScaledVector(R.axis, R.width * 0.24).addScaledVector(R.dir, 0.004 * R.size).addScaledVector(R.palm, 0.006 * R.size);
    } else if (what === 'sword') { this.handNode.add(k); k.position.copy(g.p); k.quaternion.copy(g.q); k.scale.set(1, 1, 1).divide(g.handScale); }
    else { this.scab.add(k); k.position.set(0, this.cls.fan ? -0.12 : 0, 0); k.quaternion.identity(); k.scale.set(1, 1, 1); }
    // (on the street the stowed pistol is out of sight: it sat half inside the thigh, where a hand goes now)
    const slung = this.cls.gun.scope;
    gun.visible = what.startsWith('gun') || slung || (!this.stance && !this.cls.fan); // (stars not in the hand are up a sleeve)
    // (in the scabbard only its guard and grip show: the bare blade stuck out behind the legs)
    for (const m of k.userData.steel) m.visible = this.drawn;
    if (this.off) this.off.put = false;
    if (this.off && what !== 'gunfps' && what !== '') { const L = this.hands.left; gun.visible = true; this.handL.add(gun); gun.quaternion.copy(L.q); gun.position.copy(L.centre); gun.scale.set(1, 1, 1); }
    else if (what === 'gunfps') { /* on the camera: mounted each frame in update */ }
    else if (what === 'gun' && R?.ok) { this.handNode.add(gun); gun.quaternion.copy(R.q); gun.position.copy(R.centre); gun.scale.set(1, 1, 1); gun.rotation.order = 'XYZ'; }
    else if (slung) { this.sling.bone.add(gun); gun.position.copy(this.sling.p); gun.quaternion.copy(this.sling.q); gun.scale.set(1, 1, 1); }
    else this.holsterGun();
  }
  holsterGun() { const gun = this.gun; this.hipNode.add(gun); gun.position.copy(this.holster.p); gun.quaternion.copy(this.holster.q); gun.scale.set(1, 1, 1); }

  // after the clip is applied, before the humanoid drives the mesh: the grip, the gun arm, the feet on the ground
  pose(dt = 0) {
    // (a clip writes the hips only when its own value changes: with time stopped, what is added below would add up)
    const hp = this.hipNode.position, W = (this.hipWas ||= { base: hp.clone(), end: new THREE.Vector3(NaN) });
    if (hp.equals(W.end)) hp.copy(W.base); else W.base.copy(hp);
    this.stance?.pose(dt, this);
    // hips turned into a strafe: the spine twists back so the chest stays on the aim
    const leg = this.legs?.leg || 0;
    if (Math.abs(leg) > 0.01 && this.spineNodes.length) {
      _q.setFromAxisAngle(UP, -waistFor(leg) / this.spineNodes.length);
      for (const n of this.spineNodes) n.quaternion.premultiply(_q);
    }
    if (!this.off && this.held) easeWaist(this);
    if (this.cls.fan) {
      const n = this.ch.currentName, block = n === 'k_block' || n === 'k_block_walk', on = this.held === 'sword' && !this.cast && (n === 'k_idle' || block); this.poise += ((on ? 1 : 0) - this.poise) * Math.min(1, dt * (on ? 9 : 22)); this.shield = (this.shield || 0) + ((block ? 1 : 0) - (this.shield || 0)) * Math.min(1, dt * 16);
      // (a thing is left out of the picture until its shader is made, patient.js: so the gust is there from the start, too small to see)
      if ((this.warm ??= 12) > 0) { this.warm -= dt; const g = (this.gust ||= makeGust()), on = this.fx0.scene || this.ch.root.parent; if (g.parent !== on) on?.add(g); if (!this.blow) { g.visible = this.warm > 0; g.position.copy(this.ch.root.position); g.scale.setScalar(0.001); } }
      if (this.cast || this.blow) this.fanFx(dt);
    }
    if (this.off && this.held && this.held !== 'gunfps') { this.hands.right.curl(1); this.off.pose(dt); }
    else if (this.held === 'sword') this.seatKatana();
    else if (this.slingK >= 0.5 && this.slingK < 1) this.slinging();
    else if (this.held === 'gun') { if (this.cls.gun.scope) this.holdRifle(dt); else if (this.cls.fan) this.holdStars(dt); else this.aimGun(); }
    if (this.ground) {
      const y = this.footHeight();
      let off = this.footRest - y;
      // standing / striking: plant the lowest foot exactly; running: only keep feet out of the floor
      // (and that by a height kept from step to step: lifted at each footfall, the whole body gave a jolt)
      if (this.ground === 'full') { off = clamp(off, -0.35, 0.3); this.lift = Math.max(0, off); }
      else { off = clamp(off, 0, 0.3); this.lift += (off - this.lift) * (1 - Math.exp(-dt * (off > this.lift ? 14 : 0.8))); off = this.lift; }
      if (Math.abs(off) > 1e-4) hp.y += off;
      // (the recorded run has corners at the bottom of each step: rounded off)
      if (this.ground === 'floor' && this.hipY != null) { this.hipY += (hp.y - this.hipY) * (1 - Math.exp(-dt * 26)); hp.y = this.hipY; } else this.hipY = hp.y;
    } else this.hipY = null;
    W.end.copy(hp);
    this.swingCord(dt);
  }

  // Is the scabbard's end (as it hangs when nothing is in its way) in something? Then it folds in. solid(x, y, z): a wall there
  foldScabbard(dt, solid) {
    let hit = false;
    for (const k of [0.55, 1]) {
      _a.set(-0.035 * k * k, this.katana.userData.length * k + 0.06, 0).applyQuaternion(this.sheath.q).applyMatrix4(this.mount.matrixWorld);
      if (solid(_a.x, _a.y, _a.z)) hit = true;
    }
    this.fold = clamp((this.fold || 0) + (hit ? dt : -dt) * 4, 0, 1);
  }

  // SITTING (k: 0 on your feet .. 1 sat down): a scabbard at the belt would go through the seat, so it lies level behind you over a
  // bench or a stool; where there is a back to lean on, it is taken from the belt and laid across the lap
  sitWith(k, lap, thigh = 0.36) {
    const S = this.sheath; if (!S || !this.katana) return; this.sitK = k; this.cord.visible = k < 0.4;
    if (!this.level) { const q = (d) => { d.normalize(); const e = UP.clone().addScaledVector(d, -UP.dot(d)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(e, d, new THREE.Vector3().crossVectors(e, d))); }; this.level = [q(S.fwd.clone().multiplyScalar(-1).addScaledVector(UP, -0.05).addScaledVector(S.left, 0.1)), q(S.left.clone().addScaledVector(S.fwd, 0.12))]; }
    this.sitQ = this.level[lap ? 1 : 0]; const L = this.katana.userData.length;
    this.mount.position.copy(S.p); if (lap) this.mount.position.lerp(_a.copy(S.fwd).multiplyScalar(thigh * 0.66).addScaledVector(UP, 0.088).addScaledVector(S.left, -L * 0.32), k); else this.mount.position.addScaledVector(S.fwd, -0.1 * k).addScaledVector(S.left, 0.02 * k).addScaledVector(UP, 0.03 * k);
  }

  // the cord and the scabbard hang from the hip by a spring each start, stop and step pulls at: they trail the way
  // you go and settle
  swingCord(dt) {
    const S = this.swing;
    if (!(dt > 0)) return;
    this.mount.updateWorldMatrix(true, false);
    const p = _p.setFromMatrixPosition(this.mount.matrixWorld);
    if (!S.was || S.was.distanceToSquared(p) > 4) { (S.was ||= new THREE.Vector3()).copy(p); return; } // (a teleport is no jerk)
    const k = Math.min(dt, 0.033);
    S.at.lerp(_a.subVectors(p, S.was).divideScalar(dt), 1 - Math.exp(-k * 18)); S.was.copy(p);
    _a.copy(S.at).applyQuaternion(this.mount.getWorldQuaternion(_q).invert());        // the hip's speed, in the hip's own frame
    const f = clamp(_a.dot(this.sheath.fwd) * 0.13, -0.9, 0.9), l = clamp(_a.dot(this.sheath.left) * -0.13, -0.6, 0.6);
    const side = _b.copy(this.sheath.left);
    for (let i = 0; i < 2; i++) {
      const h = k / 2;
      S.vx += ((f - S.x) * 95 - S.vx * 6.5) * h; S.x += S.vx * h;
      S.vz += ((l - S.z) * 95 - S.vz * 6.5) * h; S.z += S.vz * h;
    }
    S.x = clamp(S.x, -1.2, 1.2); S.z = clamp(S.z, -0.2, 0.7); // (toward the leg it soon lies on it)
    this.cord.quaternion.setFromAxisAngle(side, S.x).multiply(_q2.setFromAxisAngle(_c.copy(this.sheath.fwd), S.z));
    this.scab.quaternion.setFromAxisAngle(side, clamp(S.x * 0.16 + S.vx * 0.006, -0.16, 0.16)).multiply(_q2.copy(this.sheath.q).slerp(this.sheath.in, (this.fold || 0) * (this.fold || 0) * (3 - 2 * (this.fold || 0))));
    if (this.sitK > 0) this.scab.quaternion.slerp(this.sitQ, this.sitK);
  }

  // The right hand closes around the handle; in the pack's two-handed frames the left hand is brought onto the
  // handle below it and closes too, otherwise it hangs relaxed.
  seatKatana() {
    const k = this.katana, R = this.hands?.right, L = this.hands?.left;
    if (!R?.ok) return;
    if (this.cls.fan) R.pinch(); else R.curl(1);
    const a = this.ch.current, name = this.ch.currentName;
    const two = a && name.startsWith('k_') ? this.ch.katana.meta.clips[name]?.two : null;
    let tw = 0;
    if (two) {
      const f = a.time * 30, i = Math.max(0, Math.min(two.length - 1, Math.floor(f))), j = Math.min(two.length - 1, i + 1);
      tw = two[i] + (two[j] - two[i]) * (f - i);
    }
    this.twoK += (tw - this.twoK) * 0.35;
    if (!L?.ok) return;
    L.curl(name.startsWith('k_') ? Math.max(0.25, this.twoK) : 0.25);
    if (this.cls.fan) { this.showFan(this.poise); return this.sign(this.twoK * 0.85 * (1 - this.poise)); }
    if (this.twoK <= 0.02 || !this.armL[0]) return;
    const [up, lo, hd] = this.armL;
    hd.updateWorldMatrix(true, false); k.updateWorldMatrix(true, false);
    // the left fist's place on the handle, then the wrist that puts it there
    _c.set(0, -(R.width * 0.5 + 0.026 * R.size) - (k.userData.gap || R.width * 0.5 + L.width * 0.5 + 0.012 * R.size), 0).applyMatrix4(k.matrixWorld);
    _b.copy(L.centre).applyMatrix4(hd.matrixWorld).sub(_p.setFromMatrixPosition(hd.matrixWorld));
    twoBoneIK(up, lo, hd, _c.sub(_b), this.twoK);
  }

  // At rest, and to block: the fan open before the chest, its rim up to the chin, its face to whoever is there; the other hand
  // behind the back. The hand is thumb up, the palm to the body, as one holds a fan
  showFan(w) {
    const R = this.hands?.right, L = this.hands?.left; if (w < 0.01 || !R?.ok || !this.armR[0]) return;
    const e = w * w * (3 - 2 * w), b = this.shield || 0, bone = this.sling.bone, u = this.ch.baseHeight / 1.65; bone.updateWorldMatrix(true, false); bone.matrixWorld.decompose(_p, _q2, _s);
    const F = new THREE.Vector3().copy(this.sheath.fwd).applyQuaternion(_q2), S = new THREE.Vector3().copy(this.sheath.left).applyQuaternion(_q2); F.y = 0; F.normalize(); S.y = 0; S.addScaledVector(F, -S.dot(F)).normalize();
    for (const q of [...this.armR, ...this.armL]) q?.updateWorldMatrix(true, false);
    const X = new THREE.Vector3().copy(S).addScaledVector(F, 0.3).addScaledVector(UP, 0.05 + 0.1 * b).normalize(), Y = new THREE.Vector3().copy(UP).addScaledVector(S, -0.1).addScaledVector(F, 0.22); Y.addScaledVector(X, -Y.dot(X)).normalize();
    _q.setFromRotationMatrix(_m.makeBasis(X, Y, _g4.crossVectors(X, Y))).multiply(_lq.copy(R.q).invert());
    const at = new THREE.Vector3().copy(_p).addScaledVector(F, (0.27 + 0.1 * b) * u).addScaledVector(S, -(0.1 - 0.03 * b) * u).addScaledVector(UP, (-0.1 + 0.12 * b) * u).sub(_b.copy(R.centre).applyQuaternion(_q));
    setArm(...this.armR, at, _q, _b.set(0, -1, 0).addScaledVector(S, -0.55), this.faceZ, e, this.keepR);
    if (!L?.ok || !this.armL[0]) return;
    // (the small of the back, the palm out)
    const pl = _a.copy(L.palm).addScaledVector(L.dir, -L.palm.dot(L.dir)).normalize(); _lq.setFromRotationMatrix(_m.makeBasis(L.dir, pl, _g4.crossVectors(L.dir, pl))).invert();
    const fing = new THREE.Vector3().copy(S).negate().addScaledVector(UP, 0.35).normalize(), out = new THREE.Vector3().copy(F).negate(); out.addScaledVector(fing, -out.dot(fing)).normalize();
    _q.setFromRotationMatrix(_m.makeBasis(fing, out, _g4.crossVectors(fing, out))).multiply(_lq);
    setArm(...this.armL, at.copy(_p).addScaledVector(F, -0.16 * u).addScaledVector(S, 0.1 * u).addScaledVector(UP, -0.24 * u), _q, new THREE.Vector3().copy(S).addScaledVector(F, -0.5).addScaledVector(UP, -0.3), this.faceZ, e, this.keepL); L.curl(0.35);
  }

  // ---- the fan, let go of: out from one place to another, spinning, and back into the hand. What there is to see of it (a friend's
  // too: bodyNet.js); what it hits is cutWith's business
  spin(from, to, up = false) {
    this.catchFan(); const g = (this.toss ||= flyer(this.katana)); (this.fx0.scene || this.ch.root.parent)?.add(g); if (!g.parent) return;
    const d = new THREE.Vector3().subVectors(to, from), l = Math.max(0.5, d.length()); this.katana.userData.fold(0); this.foldK = 0; this.katana.visible = false; g.visible = true;
    this.cast = { from: from.clone(), to: to.clone(), up, d: d.divideScalar(l), side: new THREE.Vector3().crossVectors(d, UP).normalize(), t: 0, out: 0.2 + l * 0.024, back: 0.24 + l * 0.02, at: from.clone(), cut: 0 };
    audio.play('scythe', { vol: 0.55, rate: 1.5, gap: 0.05 });
  }
  catchFan() { if (!this.cast) return; this.cast = null; this.toss.visible = false; this.toss.removeFromParent(); this.katana.visible = true; }
  blowGust(from, dir) { const g = (this.gust ||= makeGust()), on = this.fx0.scene || this.ch.root.parent; if (g.parent !== on) on?.add(g); this.blow = { at: from.clone(), d: dir.clone(), t: 0 }; audio.play('dash', { vol: 0.7, rate: 0.7, gap: 0.05 }); }
  fanFx(dt) {
    const C = this.cast, B = this.blow;
    if (C) {
      C.t += dt; const g = this.toss, k = C.t / C.out;
      if (k < 1) C.at.lerpVectors(C.from, C.to, 1 - (1 - k) ** 2).addScaledVector(C.side, C.up ? 0 : Math.sin(k * Math.PI) * 0.7);
      else { const q = Math.min(1, (C.t - C.out) / C.back), h = this.handNode.getWorldPosition(_g1), e = q * q; C.at.lerpVectors(C.to, h, e).addScaledVector(C.side, C.up ? 0 : -Math.sin(q * Math.PI) * 0.7); if (q >= 1) { this.catchFan(); audio.play('slash', { vol: 0.3, rate: 1.9, gap: 0.05 }); } }
      if (this.cast) {
        g.position.copy(C.at); g.scale.setScalar(1.6); _q.setFromAxisAngle(_g4.set(0, 0, 1), -C.t * 30);
        // (flat: its face to the sky; upright: its face to the side, edge on to where it goes)
        if (C.up) _q2.setFromRotationMatrix(_m.makeBasis(C.d, _g2.crossVectors(C.side, C.d).normalize(), C.side)); else _q2.setFromAxisAngle(_g4.set(1, 0, 0), -Math.PI / 2 + 0.38);
        g.quaternion.copy(_q2).multiply(_q);
        if ((C.cut -= dt) <= 0) { C.cut = 0.07; const U = C.up ? C.d : C.side, V = C.up ? UP : _g3.copy(C.d).setY(0).normalize(); this.fx0.crescent(C.at, U, V, C.t * -22, C.t * -22 - 4.2, 0.06, { radius: 0.95, innerFrac: 0.62, life: 0.16, color: this.slashColor(false) }); }
      }
    }
    if (B) { B.t += dt; const k = B.t / GUST.t; this.gust.position.copy(B.at).addScaledVector(B.d, GUST.len * (1 - (1 - Math.min(1, k)) ** 1.6)); this.gust.userData.set(k); if (k >= 1) { this.blow = null; this.gust.removeFromParent(); } }
  }
  // what the two of them cut on their way (only your own): each foe once on the way out and once on the way back
  cutWith(dt, P, targets) {
    const C = this.cast, W = this.wind, M = this.cls.blade.dmg;
    if (C?.mine) { const back = C.t > C.out; if (back !== C.turned) { C.turned = back; C.hit.clear(); } for (const t of targets) { if (!t.alive || C.hit.has(t) || Math.hypot(t.pos.x - C.at.x, t.pos.z - C.at.z) > 1 + t.radius || C.at.y < t.pos.y - 0.8 || C.at.y > t.pos.y + (t.height || 1.7) + 0.8) continue; C.hit.add(t); this.hit(t, { dmg: TOSS * M, hitstop: 0.02, slow: true, light: back }, P, C.d); slow(t, this.now); } }
    if (W) { W.t += dt; const k = W.t / GUST.t, at = _g1.copy(W.at).addScaledVector(W.d, GUST.len * (1 - (1 - Math.min(1, k)) ** 1.6)); for (const t of targets) { if (!t.alive || W.hit.has(t) || Math.hypot(t.pos.x - at.x, t.pos.z - at.z) > 1.15 + t.radius || Math.abs(t.pos.y - at.y) > 2.6) continue; W.hit.add(t); this.hit(t, { dmg: GUST.dmg * M, launch: true, hitstop: 0.03, slow: true }, P, W.d); } if (k >= 0.9) this.wind = null; }
  }
  // the moment in a cut when the hand opens
  letGo(a, P, targets) {
    const mv = a.mv, t = a.target?.alive ? a.target : this.nearestTarget(P, targets, 11), d = new THREE.Vector3(Math.sin(P.yaw), 0, Math.cos(P.yaw)); a.gone = true;
    if (t) { d.set(t.pos.x - P.pos.x, 0, t.pos.z - P.pos.z); if (d.lengthSq() < 0.04) d.set(Math.sin(P.yaw), 0, Math.cos(P.yaw)); d.normalize(); }
    if (mv.gust) { const from = P.pos.clone().addScaledVector(d, 0.7); this.wind = { at: from, d, t: 0, hit: new Set() }; this.bullets.fire(from, from.clone().add(d), { gust: this }); return; }
    const from = P.pos.clone().setY(P.pos.y + this.ch.height * 0.6).addScaledVector(d, 0.6), far = t ? clamp(Math.hypot(t.pos.x - P.pos.x, t.pos.z - P.pos.z) + 1.6, 4, 11) : 7.5, to = P.pos.clone().addScaledVector(d, far);
    to.y = mv.toss === 'up' ? (t ? t.pos.y + 0.7 : P.pos.y - Math.min(2, P.pos.y * 0.5)) : t ? t.pos.y + (t.height || 1.7) * 0.55 : from.y; const v = _g1.subVectors(to, from), l = v.length(), w = this.world?.(from, v.divideScalar(l), l); if (w) to.copy(from).addScaledVector(v, Math.max(0.5, w.t - 0.4));
    this.bullets.fire(from, to, { fan: this, up: mv.toss === 'up' }); if (this.cast) Object.assign(this.cast, { mine: true, turned: false, hit: new Set() });
  }

  // A fan is held in one hand. The other, where a sword would want it on the handle, is up before the chest with two fingers
  // raised (w: how much of it)
  sign(w) {
    const L = this.hands?.left; if (!L?.ok || !this.armL[0] || w < 0.02) return;
    const bone = this.sling.bone, u = this.ch.baseHeight / 1.65; bone.updateWorldMatrix(true, false); bone.matrixWorld.decompose(_p, _q2, _s);
    const F = _g1.copy(this.sheath.fwd).applyQuaternion(_q2).normalize(), S = _g2.copy(this.sheath.left).applyQuaternion(_q2).normalize(), up = _g3.crossVectors(F, S).normalize();
    // (the palm to the middle, the fingers up and a little forward)
    const pl = _a.copy(L.palm).addScaledVector(L.dir, -L.palm.dot(L.dir)).normalize(); _lq.setFromRotationMatrix(_m.makeBasis(L.dir, pl, _g4.crossVectors(L.dir, pl))).invert();
    const fing = _V.copy(up).addScaledVector(F, 0.28).normalize(), in_ = _c.copy(S).multiplyScalar(-1).addScaledVector(F, -0.25); in_.addScaledVector(fing, -in_.dot(fing)).normalize();
    _q.setFromRotationMatrix(_m.makeBasis(fing, in_, _g4.crossVectors(fing, in_))).multiply(_lq);
    const at = _c.copy(_p).addScaledVector(F, 0.25 * u).addScaledVector(S, 0.07 * u).addScaledVector(up, 0.02 * u);
    setArm(...this.armL, at, _q, _b.set(0, -1, 0).addScaledVector(S, 0.5), this.faceZ, w, this.keepL);
    L.sign(w);
  }

  // The stars, thrown with the back of the hand: it waits across the chest at the other shoulder, thumb up, the stars flat between the
  // fingers; the elbow opens, the wrist snaps round after it, level, and they are gone as it points ahead; it ends wide out at
  // the side with the fingers open, and comes back low. The chest turns with it, the eyes do not. flick: seconds since it began
  holdStars(dt) {
    const R = this.hands?.right; if (!R?.ok) return; if (this.flick != null && (this.flick += dt) > 0.42) this.flick = null;
    const t = this.flick, at = (K) => { if (t == null) return K[0]; for (let i = 1; i < 6; i++) if (t < FT[i]) { const x = (t - FT[i - 1]) / (FT[i] - FT[i - 1]), e = i < 3 ? x : x * x * (3 - 2 * x); return K[i - 1] + (K[i] - K[i - 1]) * e; } return K[5]; };
    const open = at([0, 0.3, 1, 1, 0.5, 0]); R.curl(0.42 - 0.36 * open); if (this.hands.left?.ok) this.hands.left.curl(0.3);
    if (this.aimK < 0.01) return;
    const w = this.aimK, twist = at([0.5, 0.12, -0.5, -0.6, -0.05, 0.5]) * w, bow = at([0.06, 0.16, 0.2, 0.16, 0.06, 0.06]) * w; if (this.spineNodes.length) { _q.setFromAxisAngle(UP, twist / this.spineNodes.length).multiply(_q2.setFromAxisAngle(this.sheath.left, bow / this.spineNodes.length)); for (const b of this.spineNodes) b.quaternion.premultiply(_q); this.headNode.quaternion.premultiply(_q.setFromAxisAngle(UP, -twist * 0.9)).premultiply(_q2.setFromAxisAngle(this.sheath.left, -bow * 0.7)); }
    const [up, lo, hd] = this.armR; for (const b of this.armR) b.updateWorldMatrix(true, false);
    const sh = _a.setFromMatrixPosition(up.matrixWorld), len = sh.distanceTo(_b.setFromMatrixPosition(lo.matrixWorld)) + _b.distanceTo(_c.setFromMatrixPosition(hd.matrixWorld));
    const F = _g2.copy(this.aimDir), S = _V.crossVectors(F, UP).normalize(), U = _s.crossVectors(S, F);
    // (round the shoulder, seen from above: 0 ahead, minus across the chest, plus out to the side)
    const a = at([-0.98, -0.12, 0.95, 1.2, 0.3, -0.98]), r = at([0.6, 1.06, 1.1, 1.08, 0.62, 0.6]), h = at([0.0, -0.02, 0.06, 0.1, -0.2, 0.0]), f = at([-1.8, -0.3, 1.35, 1.65, 0.3, -1.8]);
    const X = _U.copy(F).multiplyScalar(Math.cos(f)).addScaledVector(S, Math.sin(f)), Z = new THREE.Vector3().crossVectors(X, U).normalize();
    _q.setFromRotationMatrix(_m.makeBasis(X, U, Z)).multiply(_q2.copy(R.q).invert());
    const grip = _g1.copy(sh).addScaledVector(F, len * r * Math.cos(a)).addScaledVector(S, len * r * Math.sin(a)).addScaledVector(U, len * h);
    setArm(up, lo, hd, _c.copy(grip).sub(_b.copy(R.centre).applyQuaternion(_q)), _q, _g2.set(0, -0.7, 0).addScaledVector(S, 0.75), this.faceZ, w, this.keepR);
  }

  // The pistol in a two-handed hold: both arms out in front, the sights at eye level on the aim line, the left hand
  // wrapped around the right. It kicks with each shot; out of the aim the gun swings with the arm.
  aimGun() {
    const R = this.hands?.right, L = this.hands?.left;
    if (!R?.ok) return;
    R.curl(0.95); if (L?.ok) L.curl(0.25 + 0.65 * this.aimK);
    if (this.aimK < 0.01) return;
    const [up, lo, hd] = this.armR;
    up.updateWorldMatrix(true, false); lo.updateWorldMatrix(true, false); hd.updateWorldMatrix(true, false);
    const sh = _a.setFromMatrixPosition(up.matrixWorld);
    const len = sh.distanceTo(_b.setFromMatrixPosition(lo.matrixWorld)) + _b.distanceTo(_c.setFromMatrixPosition(hd.matrixWorld));
    // barrel along the aim (kicked up by the recoil), the gun upright
    const X = _U.copy(this.aimDir).addScaledVector(UP, this.recoil * 0.3).normalize();
    const Z = _V.crossVectors(X, UP).normalize(), Y = _s.crossVectors(Z, X);                     // Z: the shooter's right
    _q.setFromRotationMatrix(_m.makeBasis(X, Y, Z)).multiply(_q2.copy(R.q).invert());            // hand = gun * grip^-1
    // aiming down the sights: the sights sit on the eye's line, and the gun goes out along it until the arm is
    // all but straight
    this.headNode.updateWorldMatrix(true, false);
    const eye = _g1.setFromMatrixPosition(this.headNode.matrixWorld).addScaledVector(UP, this.ch.height * 0.045).addScaledVector(Z, 0.015);
    const sights = 0.085 * (this.gun.userData.size / PISTOL_LEN);
    const v = _g2.copy(eye).addScaledVector(Y, -sights).sub(_b.copy(R.centre).applyQuaternion(_q)).sub(sh);       // wrist - shoulder, at no distance
    const reach = len * (0.965 - this.recoil * 0.07), vx = v.dot(X), disc = vx * vx - v.lengthSq() + reach * reach;
    const grip = eye.addScaledVector(Y, -sights).addScaledVector(X, Math.max(len * 0.5, -vx + Math.sqrt(Math.max(0, disc))));
    const wrist = _c.copy(grip).sub(_b.copy(R.centre).applyQuaternion(_q));
    twoBoneIK(up, lo, hd, wrist, this.aimK, { handQ: _q, pole: _b.set(0, -1, 0) });
    if (!L?.ok || !this.armL[0]) return;
    // the support hand: palm against the grip from the left, index uppermost, its fingers over the right hand's
    const [lu, ll, lh] = this.armL;
    const lp = _g2.copy(L.palm).addScaledVector(L.axis, -L.palm.dot(L.axis)).normalize();
    _m.makeBasis(L.axis, lp, _g3.crossVectors(L.axis, lp));                                      // the hand's own frame
    _q2.setFromRotationMatrix(_m).invert();
    const Yt = _g3.copy(Y).addScaledVector(X, 0.35).normalize(), Zt = _g2.crossVectors(Yt, Z).normalize();
    _lq.setFromRotationMatrix(_m.makeBasis(Yt, _g4.crossVectors(Zt, Yt), Zt)).multiply(_q2);     // axis up, palm to the right
    const lw = _c.copy(grip).addScaledVector(Z, -R.width * 0.55).addScaledVector(Y, -R.width * 0.35).addScaledVector(X, R.width * 0.15).sub(_b.copy(L.centre).applyQuaternion(_lq));
    twoBoneIK(lu, ll, lh, lw, this.aimK, { handQ: _lq, pole: _b.set(0, -1, 0) });
  }

  // the second half of slinging the rifle (or the first of taking it back): over the shoulder onto the back, the hand letting go of it
  slinging() {
    const s = this.sling, x = (this.slingK - 0.5) * 2, e = x * x * (3 - 2 * x), R = this.hands?.right, w = clamp(1 - x * 1.5, 0, 1), gun = this.gun;
    gun.position.copy(s.midP).lerp(s.p, e).addScaledVector(UP, Math.sin(Math.PI * e) * 0.14 * this.gun.userData.size); gun.quaternion.copy(s.midQ).slerp(s.q, e);
    if (!R?.ok || !this.armR[0] || w <= 0) return;
    R.curl(0.95 * w); s.bone.updateWorldMatrix(true, false); s.bone.matrixWorld.decompose(_p, _q2, _s);
    const at = _g3.copy(gun.position).applyMatrix4(s.bone.matrixWorld), hq = _q.copy(_q2).multiply(s.midQ).multiply(_lq.copy(R.q).invert());
    twoBoneIK(...this.armR, _c.copy(at).sub(_b.copy(R.centre).applyQuaternion(hq)), w * w * (3 - 2 * w), { handQ: hq, pole: _b.set(0, -1, 0) });
  }
  // On the run for a few seconds it goes onto the back; it comes off again when you stop, aim, shoot or reload
  slingStep(dt, P) {
    const K = this.kit, quiet = K.gun && K.scope && !this.act && !(K.aimT > 0) && !this.ads && !(K.reload > 0) && !this.arts?.marks;
    if (!quiet) { this.slingT = 0; this.slowT = 1; } else if (Math.hypot(P.vel.x, P.vel.z) > 3) { this.slingT += dt; this.slowT = 0; } else if ((this.slowT += dt) > 0.3) this.slingT = 0;
    const on = this.slingT > 2.5; this.slingK = clamp(this.slingK + dt * (on ? 1.7 : quiet ? -2.6 : -8), 0, 1); if (!K.gun) this.slingK = 0;
  }

  // The rifle, both hands on it: low across the body while you go about, up to the shoulder and the eye for a shot. The
  // gun is placed first and the arms follow it; the chest turns side on, so the left hand reaches along the forend.
  steadyChest(dt, w) {
    const b = this.sling.bone, N = this.spineNodes, run = !this.act && this.ground === 'floor' ? 1 : 0; this.swayK = (this.swayK || 0) + (run - (this.swayK || 0)) * Math.min(1, dt * 6); if (!N.length) return;
    b.updateWorldMatrix(true, false); _g1.copy(this.sheath.fwd).applyQuaternion(b.getWorldQuaternion(_q2)); const r = this.ch.root.rotation.y, a = angDiff(r, Math.atan2(_g1.x, _g1.z));
    this.sway += (a - this.sway) * Math.min(1, dt * 2.5); const d = (this.sway - a) * 0.7 * this.swayK * w; _q.setFromAxisAngle(UP, d / N.length); for (const n of N) n.quaternion.premultiply(_q);
    this.headNode.quaternion.premultiply(_q.setFromAxisAngle(UP, -d)); // (the eyes stay where they were)
  }
  holdRifle(dt = 0) {
    const R = this.hands?.right, L = this.hands?.left, g = this.gun.userData, k = this.aimK * this.aimK * (3 - 2 * this.aimK), u = g.size;
    if (!R?.ok || !this.armR[0]) return;
    R.curl(0.95); if (L?.ok) L.curl(0.8);
    const turn = -0.62 * k;
    if (this.spineNodes.length) { _q.setFromAxisAngle(UP, turn / this.spineNodes.length); for (const n of this.spineNodes) n.quaternion.premultiply(_q); }
    if (k > 0.01) this.headNode.quaternion.premultiply(_q.setFromAxisAngle(UP, -turn * 0.9)).multiply(_q2.setFromAxisAngle(this.sheath.fwd, 0.16 * k));
    // on the run the weight of it keeps the chest from swinging with each stride
    this.steadyChest(dt, 1 - k);
    easeWaist(this);
    const bone = this.sling.bone; bone.updateWorldMatrix(true, false);
    // carried: from the chest, the way the body faces
    bone.matrixWorld.decompose(_p, _q2, _s);
    const F = _g1.copy(this.sheath.fwd).applyQuaternion(_q2), S = _g2.copy(this.sheath.left).applyQuaternion(_q2);
    const at = _g3.copy(_p).addScaledVector(F, 0.2 * u).addScaledVector(S, -0.13 * u).addScaledVector(UP, -0.2 * u);
    const X = _U.copy(F).multiplyScalar(0.62).addScaledVector(S, 0.7).addScaledVector(UP, -0.36).normalize();
    const Z = _V.crossVectors(X, UP).normalize();
    const gunQ = _lq.setFromRotationMatrix(_m.makeBasis(X, _s.crossVectors(Z, X), Z));
    if (k > 0) {
      // aimed: the scope on the eye's line, the butt in the shoulder; it kicks back and up
      X.copy(this.aimDir).addScaledVector(UP, this.recoil * 0.12).normalize(); Z.crossVectors(X, UP).normalize();
      const Y = _s.crossVectors(Z, X);
      this.headNode.updateWorldMatrix(true, false); this.armR[0].updateWorldMatrix(true, false);
      const eye = _a.setFromMatrixPosition(this.headNode.matrixWorld).addScaledVector(UP, this.ch.height * 0.035).addScaledVector(Z, 0.03 * u);
      const sh = _b.setFromMatrixPosition(this.armR[0].matrixWorld).sub(eye).dot(X);
      eye.addScaledVector(Y, -g.scopeY).addScaledVector(X, sh + g.butt + (0.05 - this.recoil * 0.07) * u);
      at.lerp(eye, k); gunQ.slerp(_q2.setFromRotationMatrix(_m.makeBasis(X, Y, Z)), k);
    }
    // (its weight again: it does not take every jolt of the chest)
    const rt = this.ch.root, rq = rt.getWorldQuaternion(_q), ri = _a.copy(at).sub(rt.getWorldPosition(_b)).applyQuaternion(_q2.copy(rq).invert()); this.gunAt ||= ri.clone();
    if (this.ground === 'floor' && k < 0.01) { this.gunAt.lerp(ri, 1 - Math.exp(-dt * 18)); at.copy(this.gunAt).applyQuaternion(rq).add(_b); } else this.gunAt.copy(ri);
    // on its way to the back: up beside the shoulder first
    const sl = clamp(this.slingK * 2, 0, 1), se = sl * sl * (3 - 2 * sl); if (se > 0) { at.lerp(_a.copy(this.sling.midP).applyMatrix4(bone.matrixWorld), se); bone.getWorldQuaternion(_q2); gunQ.slerp(_q2.multiply(this.sling.midQ), se); }
    const grip = _g3.copy(at); X.set(1, 0, 0).applyQuaternion(gunQ); const Y = _g1.set(0, 1, 0).applyQuaternion(gunQ);
    const w = this.act?.kind === 'hit' ? 0.4 : 1;
    const hq = _q.copy(gunQ).multiply(_q2.copy(R.q).invert());
    // (the gun goes where this hand does: so it is turned exactly as the gun asks, and the other hand comes to it)
    twoBoneIK(...this.armR, _c.copy(grip).sub(_b.copy(R.centre).applyQuaternion(hq)), w, { handQ: hq, pole: _b.set(0, -1, 0) });
    const lw = w * clamp(1 - sl * 2.2, 0, 1); if (!L?.ok || !this.armL[0] || lw <= 0) return; if (lw < 1) L.curl(0.8 * lw);
    // the left hand under the forend, palm up (the elbow down and drawn back: so it can be turned up), as far along it as the arm goes
    const lp = _g2.copy(L.palm).addScaledVector(L.axis, -L.palm.dot(L.axis)).normalize();
    _q2.setFromRotationMatrix(_m.makeBasis(L.axis, lp, _g4.crossVectors(L.axis, lp))).invert();
    const lh = _q.setFromRotationMatrix(_m.makeBasis(X, Y, _g4.crossVectors(X, Y))).multiply(_q2);
    const [lu, ll, ld] = this.armL; lu.updateWorldMatrix(true, false); ll.updateWorldMatrix(false, false); ld.updateWorldMatrix(false, false);
    const from = _a.setFromMatrixPosition(lu.matrixWorld), reach = (from.distanceTo(_b.setFromMatrixPosition(ll.matrixWorld)) + _b.distanceTo(_g4.setFromMatrixPosition(ld.matrixWorld))) * 0.97;
    const wrist = _c.copy(grip).addScaledVector(Y, g.rail[2] - 0.012 * u).sub(_b.copy(L.centre).applyQuaternion(lh));
    const v = _g4.copy(wrist).sub(from), vx = v.dot(X), disc = vx * vx - v.lengthSq() + reach * reach;
    wrist.addScaledVector(X, clamp(disc > 0 ? -vx + Math.sqrt(disc) : -vx, g.rail[0], g.rail[1]));
    const hold = _U.copy(L.centre).applyQuaternion(lh).add(wrist), pole = _V.copy(this.sheath.fwd).multiplyScalar(-0.95).addScaledVector(this.sheath.left, 0.3).applyQuaternion(bone.getWorldQuaternion(_lq)).addScaledVector(UP, -1); setArm(lu, ll, ld, wrist, lh, pole, this.faceZ, lw, this.keepL);
    // (a wrist that could not turn that far: the hand is brought to the gun as it is)
    if (lw === 1) setArm(lu, ll, ld, hold.sub(_b.copy(L.centre).applyQuaternion(ld.getWorldQuaternion(_lq))), lh, pole, this.faceZ, 1, this.keepL);
  }

  // targets: [{ pos, radius, alive, hit(dmg, dir, mv) }]. Returns the body's time step (hitstop slows it).
  update(dt, I, P, targets, enabled) {
    if (this.hitstop > 0) { this.hitstop -= dt; dt *= 0.05; }
    this.now += dt;
    this.shake = Math.max(0, this.shake - dt * 3);
    this.updateBeam(dt);
    this.gun.userData.update(dt);
    this.bullets.update(dt);
    if (this.cls.fan) { this.land(dt, P); if (this.cast || this.wind) this.cutWith(dt, P, targets); }
    const K = this.kit;
    this.temporal.update(dt, I, P, targets, enabled);
    if (!enabled) {
      if (this.act) this.end(P);
      this.hold(''); this.trail.on = false; this.ground = null; this.zone = null; this.lane.visible = false; K.aiming = false; this.arts?.stop();
      this.aimK = 0; P.faceYaw = null; P.legs = null; if (this.legs) this.legs.leg = 0;
      P.awake = false; P.flow = false;
      P.idleClip = 'idle'; P.runClip = 'run';
      return dt;
    }
    K.update(dt);
    // the scythe unfolds as it is drawn
    if (this.katana.userData.fold) { const f = clamp(this.foldK + (this.drawn ? -dt : dt) * 7, 0, 1); if (f !== this.foldK) this.katana.userData.fold(this.foldK = f); }
    // through the scope, standing still: the next shot is worth more
    if (K.scope) K.steady = (K.scoped = K.gun && !!this.aim?.fps) && Math.hypot(P.vel.x, P.vel.z) < 0.8 && K.canFire() ? Math.min(1, K.steady + dt / RIFLE.still) : Math.max(0, K.steady - dt * 4);
    else if (K.sights) K.scoped = K.gun && !!this.aim?.fps;
    this.trail.on = true;
    P.awake = K.stance;                                                  // (faster, and any tall wall can be run on: chars/wallRun.js)
    this.stick = I.move ? Math.hypot(I.move.x, I.move.y) : 0;
    if (P.grounded || P.state === 'climb' || P.state === 'wallrun') this.airDashes = AIR_DASHES;
    // (awakened, on a wall: it sparks under your feet, and now and then your outline stays behind on it)
    if (P.wr && (this.wallT = (this.wallT || 0) - dt) <= 0) {
      this.wallT = 0.07; this.wallN = ((this.wallN || 0) + 1) % 4; const col = K.raging ? this.rage : this.cls.glow;
      this.fx.sparksAt(_a.copy(P.pos).addScaledVector(P.wr.n, -P.R + 0.04), 2, { speed: 4, dir: _b.copy(P.wr.dir).multiplyScalar(-0.6).add(P.wr.n), spread: 0.5, life: 0.35, width: 0.028, grav: 9, color: col });
      if (!this.wallN) this.temporal.image(P, 0.34);
    }
    const parkourBusy = P.state === 'climb' || P.state === 'mantle' || P.state === 'wallrun';
    const free = !this.act || this.cancellable(this.act);

    // ---- inputs ----
    // marking foes for the sniper's ultimate: attack (or the ultimate again) fires, dash or block calls it off
    const marking = !!this.arts?.marks;
    if (marking) {
      if (I.dodge || I.guard || I.swap || !K.gun) this.arts.cancel();
      else if ((I.attack || I.spin) && this.arts.t > 0.15) { this.arts.fire(P); this.buf = null; }
    }
    if (I.swap && free) this.swap(P);
    if (K.gun) {
      if (!marking && (I.attack || I.attackHold) && K.canFire() && !this.act && !parkourBusy) this.fireGun(P, targets);
    } else if (I.attack || (I.attackHold && !this.buf && free)) this.bufIn('attack');
    if (I.launch) this.bufIn(P.grounded ? 'launch' : 'plunge');
    if (I.dodge) this.bufIn('dash');
    // (the Duelist, with the sword out in a fight: a jump away from somebody is a spring backward)
    const jump = !!I.jump && !this.jumpWas; this.jumpWas = !!I.jump;
    if (jump && this.off && !K.gun && !I.dodge && free && !parkourBusy && P.grounded && this.drawnT > 0) { const foe = this.off.backFrom(P, I, this.dirFrom(P, I), targets); if (foe) { this.buf = null; this.startDash(P, I, { back: foe, hop: true }); } }
    if (I.spin && !marking) this.bufIn('ult');
    // laying the ultimate's path: attack (or the ultimate again) confirms, dash or block calls it off
    if (this.act?.kind === 'aim') {
      if (I.dodge || I.guard) { this.buf = null; this.end(P); }
      else if ((I.attack || I.spin) && this.t > 0.15) { this.buf = null; this.confirmUlt(P); }
    }
    if ((I.heavy || I.rage) && K.canRage() && free) this.toggleRage(P);
    if (this.bufT > 0) this.bufT -= dt; else this.buf = null;
    this.comboGap += dt;

    // Scarlet Shroud: block with the sword while held
    if (I.guard && P.grounded && !parkourBusy && (!this.act || this.act.kind === 'guard')) { if (!this.act) this.startGuard(P); else this.guardWalk(P); }
    else if (this.act?.kind === 'guard') this.end(P);
    // buffered actions
    if (this.buf === 'dash' && P.state === 'wallrun' && P.wr && K.canDash()) this.wallDash(P);
    if (this.buf && !parkourBusy && (!this.act || this.cancellable(this.act))) {
      const b = this.buf;
      if (b === 'dash') { if (K.canDash() && (P.grounded || this.airDashes > 0)) { this.startDash(P, I, { back: this.off && !I.jump ? this.off.backFrom(P, I, this.dirFrom(P, I), targets) : null }); this.buf = null; } }
      else if (b === 'ult' && this.arts) { if (K.canUlt()) this.arts.begin(P); this.buf = null; }
      else if (b === 'ult') { if (K.canUlt() && P.grounded) this.startAim(P); this.buf = null; }
      else { if (K.gun) this.swap(P, 'sword'); this.startMove(b, P, targets); this.buf = null; }
    }
    if (this.act) this.step(dt, P, targets);
    this.updateZone(dt, P, targets);
    this.arts?.update(dt, I, P, targets);

    // what is in the hand: the gun whenever it is the weapon; the katana while fighting, sheathed after a few
    // quiet seconds. Sword-stance idle and run while it is drawn
    this.drawnT = this.act || this.zone ? 3 : Math.max(0, this.drawnT - dt);
    const sword = !K.gun && this.drawnT > 0;
    // first person (aim held): the gun rides the camera as a view model
    // (not the rifle: there is the scope's own picture)
    const fps = K.gun && !K.scope && this.aim?.fps && this.cam;
    this.slingStep(dt, P);
    this.hold(K.gun ? (fps ? 'gunfps' : this.slingK >= 0.5 ? '' : 'gun') : sword ? 'sword' : '');
    if (fps) { mountFps(this.gun, this.cam, this.ch.root.parent, this.recoil, this.vm, this.off ? -1 : 1, K.sights); if (this.off) bladeFps(this.katana, this.cam, this.vm); }
    // is the crosshair on something?
    this.aimOn = K.gun && !!this.aim && K.scope ? rail(this.aim.o, this.aim.d, targets, { range: RIFLE.reach, world: this.world }).hits.length > 0 : !!(K.gun && this.aim) && shotgun(this.aim.o, this.aim.d, targets, { range: GUN_REACH, spread: 0, pellets: 1, world: this.world }).hits.size > 0;
    // (waiting for a blow, the blade is up: chars/temporal.js raise)
    const brace = sword && this.temporal.window > 0 && this.ch.actions.k_block;
    P.idleClip = brace ? 'k_block' : sword ? 'k_idle' : 'idle';
    P.runClip = brace && this.ch.actions.k_block_walk ? 'k_block_walk' : sword ? 'k_run' : 'run';
    // the gun arm: up while a shot is fresh, the body turned onto the aim
    // the pistol comes up into the two-handed aim only for a shot (and a moment after) or while aim is held;
    // otherwise it stays in one hand at the side and you run as usual
    if (K.gun && this.aim && !this.act) { this.aimDir.copy(this.aim.d); if (this.ads) K.aimT = Math.max(K.aimT, 0.35); }
    const aiming = K.gun && K.aimT > 0 && !this.act && !parkourBusy;
    this.aimK += ((aiming ? 1 : 0) - this.aimK) * Math.min(1, dt * (aiming ? 22 : 7));
    this.recoil = Math.max(0, this.recoil - dt * 7);
    P.faceYaw = aiming && K.aimT > 0.3 ? Math.atan2(this.aimDir.x, this.aimDir.z) : null;
    // the body stays on the aim, so the legs follow the ground: strafing and backpedalling
    P.legs = strafeLegs(this.legs ||= { leg: 0, back: false, speed: 1 }, P.vel.x, P.vel.z, P.yaw, P.faceYaw != null && P.grounded && P.state !== 'climb' && P.state !== 'wallrun' && P.state !== 'mantle', dt);
    // feet on the ground: planted while standing or striking, kept out of the floor while running
    const st = P.state;
    this.ground = !P.grounded || st === 'mantle' || st === 'climb' || st === 'wallrun' || this.act?.kind === 'dash' ? null
      : this.act || Math.hypot(P.vel.x, P.vel.z) < 0.6 ? 'full' : 'floor';
    this.updateLook(dt, P);
    this.updateTrail(this.act?.kind === 'move' ? this.act.mv.phase === 'swing' : this.act?.kind === 'dash' && !this.act.gun && !this.act.back);
    return dt;
  }

  bufIn(b) { this.buf = b; this.bufT = 0.35; }
  // a move can be cut into by the next action once its hit window is over (the dash any time after the windup);
  // the guard is always interruptible
  cancellable(a) {
    if (a.kind === 'guard') return true;
    if (a.kind === 'aim') return false;
    if (a.kind === 'move') return this.t > Math.max(a.mv.t[0] + a.mv.t[1] + 0.04, this.off?.over(a) || 0) || (this.buf === 'dash' && this.t > a.mv.t[0]);
    return false;
  }

  nearestTarget(P, targets, maxD = 6, yaw = P.yaw) {
    let best = null, bs = Infinity;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    for (const t of targets) {
      if (!t.alive) continue;
      const dx = t.pos.x - P.pos.x, dz = t.pos.z - P.pos.z, d = Math.hypot(dx, dz);
      if (d > maxD || Math.abs(t.pos.y - P.pos.y) > 2.5) continue;
      const s = d * (1.6 - (dx * fx + dz * fz) / Math.max(d, 1e-3));
      if (s < bs) { bs = s; best = t; }
    }
    return best;
  }
  // camera forward on the ground plane, as a yaw
  camForward() { return (this.camYaw ?? 0) + Math.PI; }

  // ---------------- weapons ----------------
  swap(P, to = null) {
    const w = this.kit.swap(to);
    if (this.act?.kind === 'guard') this.end(P);
    this.drawnT = 3; this.combo = 0;
    this.fx.sparksAt(_a.copy(P.pos).setY(P.pos.y + 1.0), 6, { speed: 3, life: 0.25, width: 0.02, grav: 0, color: w === 'gun' && !this.cls.fan ? 0xffb080 : this.pale });
  }

  // the rifle: one shot, along the crosshair; at the foe you are locked on to; or (free: the leap back's) at the nearest
  // ahead. Through the scope it hits harder, more so held still, and then it goes through everyone in line
  fireRifle(P, targets, free = false) {
    const K = this.kit, A = free ? null : this.aim, yaw = this.camForward(), scoped = !!A?.fps, full = scoped && K.steady >= 1;
    const o = _a.copy(P.pos); o.y += this.ch.height * 0.8;
    const d = this.aimDir.set(Math.sin(yaw), 0, Math.cos(yaw)), at = !scoped && this.locked?.alive ? this.locked : A ? null : this.nearestTarget(P, targets, RIFLE.near, yaw);
    if (at) d.set(at.pos.x, at.pos.y + (at.height || 1.7) * 0.62, at.pos.z).sub(o).normalize();
    else if (A) { d.copy(rail(A.o, A.d, targets, { range: RIFLE.reach, world: this.world }).end).sub(o).normalize(); if (scoped) { o.copy(A.o); d.copy(A.d); } this.onFire?.(); }
    if (A && at) this.onFire?.();
    const from = o.clone(), res = rail(from, d, targets, { range: RIFLE.reach, world: this.world, pierce: full });
    const base = (scoped ? RIFLE.scoped + RIFLE.steady * K.steady : RIFLE.hip) * (this.cls.gun.dmg ?? 1);
    const found = scoped && K.stance ? res.hits.filter((h) => this.arts.finds(h.t, from, d)).map((h) => h.t) : [];
    for (const { t, head } of res.hits) {
      if (free) { wound(t, this.now); slow(t, this.now); }
      const weak = found.includes(t), crit = (head || weak) && scoped;
      this.hit(t, { dmg: base * (weak ? 2 : crit ? RIFLE.head : 1), gun: true, head: crit, heavy: free || crit || full, wound: free, dazeAdd: free || weak ? 0.3 : 0, hitstop: crit || full ? 0.09 : 0.05 }, P, d);
    }
    this.gun.updateWorldMatrix(true, false);
    const muzzle = scoped ? from.clone().addScaledVector(d, 1).addScaledVector(UP, -0.12) : this.aimK > 0.8 ? this.gun.localToWorld(_b.copy(this.gun.userData.muzzle)).clone() : from.clone().addScaledVector(d, 0.9);
    const col = K.raging ? RAGE_COLOR : this.skin?.gun ?? this.glow;
    this.bullets.fire(muzzle, res.end, { kind: res.kind, n: res.n, color: col, speed: 420 });
    this.beam.set(muzzle, res.end, 0.035, 1, 1); this.beamT = 0.35;
    audio.play('rifle', { vol: scoped ? 1 : 0.85 });
    if (!scoped) this.fx.sparksAt(muzzle, 10, { dir: d, spread: 0.6, speed: 9, life: 0.14, width: 0.03, grav: 0, color: col });
    this.gun.userData.fire();
    this.recoil = 1; if (!scoped) this.aimK = Math.max(this.aimK, 0.6);
    this.shake = Math.max(this.shake, scoped ? 0.12 : 0.3);
    K.fire(free);
    if (scoped) this.arts?.shot(found, res.hits.length > 0);
  }

  // one blast: toward the nearest target in front of the camera, else straight along the camera
  fireGun(P, targets, { free = false, wide = false } = {}) {
    if (this.cls.gun.scope) return this.fireRifle(P, targets, free);
    if (this.cls.fan) return this.throwStars(P, targets, free, wide);
    const K = this.kit, yaw = free ? P.yaw : this.camForward(), A = free ? null : this.aim;
    // (on the street a shot from the hip finds the nearest in front by itself, unless the crosshair is already on somebody)
    const t = A && (!this.assist || A.fps || this.aimOn) ? null : this.nearestTarget(P, targets, GUN_RANGE, yaw);
    const o = _a.copy(P.pos); o.y += this.ch.height * 0.78;
    const d = this.aimDir.set(Math.sin(yaw), 0, Math.cos(yaw));
    if (A) {
      // through the crosshair: whatever the camera's line meets first is the point the shot converges on
      const far = shotgun(A.o, A.d, targets, { range: GUN_REACH, spread: 0, pellets: 1, world: this.world }).ends[0];
      if (A.fps) o.copy(A.o).addScaledVector(A.d, 0.1).addScaledVector(UP, -0.1);
      d.copy(far).sub(o).normalize();
      this.onFire?.();
    }
    if (t) {
      _b.copy(t.pos); _b.y += (t.height || 1.7) * 0.6;
      _b.sub(o).normalize();
      if (_b.dot(d) > (wide ? 0.3 : 0.86)) d.copy(_b);              // aim assist inside a narrow cone
    }
    o.addScaledVector(d, A?.fps ? 0.5 : 0.45);
    const origin = o.clone();
    // down the sights the pattern is tighter
    const res = shotgun(origin, d, targets, wide ? { ...FAN, world: this.world } : { range: GUN_REACH, spread: A?.fps ? 0.002 : A ? 0.011 : KIT.spread, world: this.world });
    for (const [tg, n] of res.hits) {
      const dist = Math.hypot(tg.pos.x - P.pos.x, tg.pos.z - P.pos.z);
      const fall = wide ? 1 : clamp(1.25 - dist / GUN_RANGE * 1.1, 0.4, 1);
      if (wide) wound(tg, this.now);                                 // the dash's blast leaves them wounded
      this.hit(tg, { dmg: n * (wide ? FAN_DMG : SHOT_DMG) * (this.cls.gun.dmg ?? 1) * fall, gun: true, heavy: wide, light: !wide, hitstop: wide ? 0.07 : 0.02, wound: wide }, P, d);
    }
    // every pellet is a bolt you can watch fly, out of the muzzle
    const muzzle = this.held === 'gunfps' || this.aimK > 0.8 ? this.gun.localToWorld(_b.copy(this.gun.userData.muzzle)).clone() : origin;
    for (const sh of res.shots) this.bullets.fire(muzzle, sh.to, { kind: sh.kind, n: sh.n, color: K.raging ? RAGE_COLOR : this.skin?.gun ?? this.glow });
    this.fx.sparksAt(muzzle, wide ? 14 : 4, { dir: d, spread: 0.5, speed: 7, life: 0.1, width: 0.025, grav: 0, color: 0x7fdcff });
    audio.play(wide ? 'fan' : 'pistol', { vol: wide ? 1 : 0.75 });
    this.gun.userData.fire();
    this.recoil = wide ? 1 : 0.7; this.aimK = Math.max(this.aimK, 0.55);
    this.shake = Math.max(this.shake, wide ? 0.4 : 0.12);
    if (wide) this.punchCb?.(0.45);
    K.fire(free);
    if (free) K.aimT = 0.5;
  }

  // the stars: one flick of the wrist sends three, flat, a few degrees apart like the ribs of a fan; close by all three find the same
  // foe. Down the sights they go one after another instead, each where the crosshair is. Each slows who it sticks in, and six in one go
  // off together. wide: the dash's seven, in a wide fan
  throwStars(P, targets, free, wide) {
    const K = this.kit, yaw = free ? P.yaw : this.camForward(), A = free ? null : this.aim, line = !!A?.fps && !wide, n = wide ? STAR.fan : STAR.n, o = _a.copy(P.pos).setY(P.pos.y + this.ch.height * 0.78).clone();
    const d = this.aimDir.set(Math.sin(yaw), 0, Math.cos(yaw)), cone = wide ? 1 : A ? STAR.aimed : STAR.cone;
    if (A) { d.copy(shotgun(A.o, A.d, targets, { range: STAR.range, spread: 0, pellets: 1, world: this.world }).ends[0]).sub(o).normalize(); this.onFire?.(); }
    const L = [];
    for (const t of targets) {
      if (!t.alive) continue;
      const v = new THREE.Vector3().copy(t.pos).setY(t.pos.y + (t.height || 1.7) * 0.6).sub(o), l = v.length(); if (l > STAR.range || l < 0.01) continue; v.divideScalar(l);
      const off = Math.acos(clamp(v.dot(d), -1, 1)) - t.radius / Math.max(2, l); if (t !== this.locked && off > cone + STAR.apart) continue;
      if (this.world?.(o, v, l - t.radius - 0.2)) continue;
      L.push({ t, v, l, off, k: t === this.locked ? -9 : off + l * 0.006 });
    }
    L.sort((p, q) => p.k - q.k);
    // (the middle one is for whoever is nearest to the crosshair)
    if (L[0] && !line && (L[0].t === this.locked || L[0].off < cone)) d.copy(L[0].v);
    const R = _V.crossVectors(d, UP).normalize(), from = o.clone().addScaledVector(d, 0.45), col = this.skin?.gun ?? this.glow;
    for (let i = 0; i < n; i++) {
      const s = (i / (n - 1)) * 2 - 1, v = _g1.copy(d).addScaledVector(R, line ? 0 : Math.tan(s * (wide ? STAR.wide : STAR.apart))).normalize(), wait = FLICK + (line ? i * 0.07 : 0);
      let q = null; for (const c of L) { const near = Math.acos(clamp(c.v.dot(v), -1, 1)); if (near < (wide ? 0.12 : line ? 0.015 : 0.045) + (c.t.radius + 0.12) / Math.max(1, c.l) && (!q || c.l < q.l)) q = c; }
      const r = wide ? 16 : STAR.range, w = q ? null : this.world?.(o, v, r), l = q ? q.l : w ? w.t : r, to = q ? _c.copy(o).addScaledVector(v, l).lerp(_b.copy(q.t.pos).setY(q.t.pos.y + (q.t.height || 1.7) * 0.6), 0.6) : _c.copy(o).addScaledVector(v, l);
      this.bullets.fire(from, to.clone(), { star: true, color: col, of: q?.t.pos || null, h: q ? to.y - q.t.pos.y : 1, wait });
      if (q) this.stars.push({ t: q.t, left: wait + flight(l, true), d: v.clone(), wide });
    }
    audio.play('slash', { vol: 0.42, rate: 1.9, gap: 0.03 }); if (wide) audio.play('dash', { vol: 0.5, rate: 1.4 });
    this.gun.userData.fire(FLICK); this.recoil = 1; this.flick = 0; this.aimK = Math.max(this.aimK, 0.9); this.shake = Math.max(this.shake, wide ? 0.25 : 0.05);
    if (wide) this.punchCb?.(0.35);
    K.fire(free); if (free) K.aimT = 0.5;
  }
  // those that have arrived
  land(dt, P) {
    if (!this.stars.length) return;
    for (const c of this.stars) {
      if ((c.left -= dt) > 0) continue; c.over = true; const t = c.t; if (!t.alive) continue;
      const m = (t.pinned = t.pinned && this.now - t.pinned.at < 6 ? t.pinned : { n: 0, at: 0 }); m.at = this.now; m.n++; slow(t, this.now); if (c.wide) wound(t, this.now);
      this.hit(t, { dmg: STAR.dmg * (this.cls.gun.dmg ?? 1), gun: true, light: true, hitstop: 0.012, slow: true, wound: c.wide }, P, c.d);
      if (m.n < STAR.most || !t.alive) continue;
      // (six of them: they go off as one)
      m.n = 0; const at = _b.copy(t.pos).setY(t.pos.y + (t.height || 1.7) * 0.55).clone();
      this.fx.ring(at, 2.2 + t.radius, { life: 0.35, color: this.glow }); this.fx.sparksAt(at, 26, { color: this.glow, speed: 10, life: 0.4, width: 0.035, grav: 0 });
      this.hit(t, { dmg: STAR.burst * (this.cls.gun.dmg ?? 1), gun: true, heavy: true, hitstop: 0.05, dazeAdd: 0.12, slow: true }, P, c.d); this.kit.mark('charmBurst');
    }
    this.stars = this.stars.filter((c) => !c.over);
  }

  // life, to you and to whoever fights beside you (n): the street's fight and the mission say what it is worth there
  give(n) { this.onHeal?.(n); this.onGive?.(n, false); }

  // ---------------- Bloodline Awakening ----------------
  toggleRage(P) {
    if (this.cls.breath) return this.arts.breath(P);
    const on = this.kit.toggleStance();
    if (on) audio.play('awaken');
    this.fx.ring(_a.copy(P.pos).setY(P.pos.y + 0.05), on ? 3.2 : 1.6, { life: on ? 0.5 : 0.35, color: this.rage });
    if (!on) return;
    this.fx.sparksAt(_a.copy(P.pos).setY(P.pos.y + 0.9), 30, { speed: 7, dir: UP, spread: 1.6, life: 0.6, width: 0.03, grav: -2, color: this.rage });
    this.flashCb?.(this.cls.rage ? '#a6ff5a' : '#ff2a3a', 0.2);
    this.punchCb?.(0.5);
    this.drawnT = 3;
  }
  // blade, trail and aura follow the frenzy
  updateLook(dt, P) {
    const R = this.kit.reload > 0; if (R && !this.reloading && this.kit.gun) audio.play('reload', { vol: 0.8 }); this.reloading = R;
    const rage = this.kit.raging, W = this.skin; // (a skin from the locker: other light on the same weapon)
    if (W?.pulse && !rage) this.edgeMat.emissiveIntensity = 2.6 + 1.4 * Math.sin(this.now * 5);
    if (rage !== this.rageLook || this.skin !== this.skinLook) {
      this.rageLook = rage; this.skinLook = this.skin;
      this.edgeMat.emissive.setHex(rage ? this.rage : W?.edge ?? this.edgeOf[0]);
      this.edgeMat.emissiveIntensity = rage ? 3.2 : W ? 2.6 : this.edgeOf[1];
      this.gun.userData.setGlow(rage ? this.rage : W?.gun ?? this.glow);
      this.trail.mesh.material.uniforms.color.value.set(rage ? this.rage : W?.trail ?? this.pale).multiplyScalar(2);
    }
    if (rage && Math.random() < dt * 14) {
      const a = Math.random() * Math.PI * 2;
      this.fx.sparksAt(_a.set(P.pos.x + Math.cos(a) * 0.4, P.pos.y + 0.1 + Math.random() * 1.2, P.pos.z + Math.sin(a) * 0.4), 1, { speed: 2.2, dir: UP, spread: 0.3, life: 0.45, width: 0.02, grav: -1.5, color: this.rage });
    }
  }
  slashColor(big) { if (this.edgeCol != null && !this.skin && !this.kit.raging) return big ? this.pale : this.edgeCol; return this.skin && !this.kit.raging ? (big ? this.skin.trail : this.skin.edge) : this.kit.raging ? (this.cls.rage ? (big ? 0xe8ffc8 : 0xb8ff7a) : big ? 0xff9a8a : 0xff5a5a) : this.cls.fan ? (big ? 0xd8fff0 : 0x8affd0) : this.kit.scope ? (big ? 0xffd0e8 : 0xff8cc6) : (big ? 0xd8f0ff : 0xbfe6ff); }

  // ---------------- clip moves ----------------
  startMove(kind, P, targets) {
    const prev = this.act?.kind === 'move' ? this.act : null;
    let mv;
    if (kind === 'plunge') { if (P.grounded) return; mv = this.moves.plunge; }
    else if (!P.grounded) {
      if (kind !== 'attack') return;
      const n = prev?.mv.air || (this.airLine && this.comboGap < 0.45) ? this.combo : 0; this.airLine = true; mv = this.moves.air[n % this.moves.air.length]; this.combo = n + 1;
    } else if (kind === 'launch') { mv = this.moves.launch; this.combo = 0; }
    // the dash attack: running fast, or attacking out of the dash's follow-through
    else if ((Math.hypot(P.vel.x, P.vel.z) > P.run * P.fast + 1 && !prev) || (prev?.mv.clip === this.rush && !prev.mv.arcs.length)) { mv = { ...this.moves.run, dashAtk: true, hitstop: 0.09 }; this.combo = 0; }
    else if (this.kit.whirl && (prev?.mv.whirl || this.combo >= this.moves.ground.length)) { mv = this.moves.whirl; this.kit.mark('whirlCut'); }
    // (sword and pistol: a pause after the second cut or the third, and it goes on another way. A cut in the air or a launcher in between counts anew)
    else if (this.off && this.line === 'pause' && this.combo >= 2 && this.combo < 5 && (prev || this.comboGap < 0.45)) mv = this.moves.pause[this.combo++ - 2];
    else if (this.off && !prev && (this.combo === 2 || this.combo === 3) && this.comboGap > 0.1 && this.comboGap < 0.8) { this.line = 'pause'; this.combo = 3; mv = this.moves.pause[0]; this.kit.mark('pauseLine'); }
    else {
      this.line = null; if (!(prev || this.comboGap < 0.45) || this.combo >= this.moves.ground.length) this.combo = 0;
      mv = this.moves.ground[this.combo++];
    }
    if (!mv.air) this.airLine = false;
    if (kind === 'launch') this.kit.mark('launch');
    // the frenzy speeds every cut up
    const sp = this.kit.speed; if (this.cast) this.cast.back *= 0.55; // (the hand wants it again)
    mv = { ...mv, t: mv.t.slice(), speed: mv.speed * sp, arcs: sp === 1 ? mv.arcs : mv.arcs.map((a) => ({ ...a, dt: a.dt / sp, dur: a.dur / sp })) };
    const a = { kind: 'move', mv }; this.off?.begin(a);
    this.hits.clear(); this.arcI = 0; this.comboGap = 0; this.slammed = false; this.rehitT = 0;
    const t = this.nearestTarget(P, targets, mv.run ? 9 : 6);
    a.target = t;
    if (t) P.yaw = Math.atan2(t.pos.x - P.pos.x, t.pos.z - P.pos.z);
    const c = this.ch;
    let c0 = mv.seg[0], v0 = null;
    if (prev && prev.mv.clip === mv.clip && c.currentName === mv.clip) {
      const ct = clipTime(prev.mv, this.t);
      if (ct > mv.seg[0] - 0.45 && ct < mv.seg[1] - 0.04) { c0 = ct; v0 = clipRate(prev.mv, this.t); }
    }
    makeWarp(mv, c0, v0);
    if (v0 == null) { c.play(mv.clip, { fade: 0.08, time: c0, restart: true }); c.scrub(c0); }
    // motion warping: stretch or shorten the clip's travel so the cut lands at reach (no target: travel as recorded)
    a.warp = 1;
    if (t && mv.rm && !mv.air) {
      const need = Math.hypot(t.pos.x - P.pos.x, t.pos.z - P.pos.z) - t.radius - mv.rangeM * 0.55;
      const avail = rmAt(mv.rm, 'fwd', mv.seg[2]) - rmAt(mv.rm, 'fwd', c0);
      a.warp = avail > 0.2 ? clamp(need / avail, 0, 2.2) : 1;
      a.home = avail <= 0.2 ? Math.max(0, need) : 0;
    }
    if (mv.air) P.vel.y = Math.max(P.vel.y, 2.5);
    this.act = a; this.t = 0;
    this.drawnT = 3;
    P.action = this;
  }

  // ---------------- Daywalker Dash ----------------
  dirFrom(P, I) {
    const cy = this.camYaw ?? P.yaw;
    const f = _a.set(-Math.sin(cy), 0, -Math.cos(cy)), r = _b.set(Math.cos(cy), 0, -Math.sin(cy));
    const d = _c.set(0, 0, 0).addScaledVector(f, I.move.y).addScaledVector(r, I.move.x);
    if (d.lengthSq() < 0.05) d.set(Math.sin(P.yaw), 0, Math.cos(P.yaw));          // no stick: straight ahead
    return d.normalize().clone();
  }
  // up the wall, or along it: a burst the way you are going
  wallDash(P) {
    this.buf = null; if (!burstWall(P)) return;
    this.kit.useDash(); this.kit.mark('dashWall');
    const col = this.kit.raging ? this.rage : this.pale;
    this.temporal.image(P, 0.4);
    this.fx.sparksAt(_a.copy(P.pos).addScaledVector(P.wr.n, -P.R), 16, { speed: 8, dir: _b.copy(P.wr.dir).negate(), spread: 0.7, color: col, width: 0.03, grav: 2 });
    audio.play('dash'); this.punchCb?.(0.4);
  }
  // a dash along the stick (or straight ahead). opts.ult: the Thousand-Fold Slash's entry, to opts.to
  startDash(P, I, opts = {}) {
    const K = this.kit, air = !P.grounded;
    let dist = DASH_DIST, d;
    if (opts.ult) { d = opts.to.clone().sub(P.pos).setY(0); dist = d.length(); d.normalize(); }
    else { d = this.dirFrom(P, I); if (!opts.hop) { K.useDash(); if (air) this.airDashes--; } }
    const back = opts.back || null; if (back) dist = opts.hop ? 4 : 5.5;
    const up = !opts.ult && !back && !!I?.jump;                                   // jump held: the dash carries you upward
    const gun = K.gun && !opts.ult;
    // the rifle's: a leap away from what is ahead (or along the stick), eyes on it all the while
    const leap = gun && K.scope;
    if (leap) { dist = RIFLE.back; if (Math.hypot(I.move.x, I.move.y) < 0.25) d.set(-Math.sin(this.camForward()), 0, -Math.cos(this.camForward())); P.yaw = this.camForward(); }
    else if (back) P.yaw = Math.atan2(back.pos.x - P.pos.x, back.pos.z - P.pos.z); // (and the Duelist's: away, facing them)
    else P.yaw = Math.atan2(d.x, d.z);
    const dur = opts.ult ? 0.4 : back ? 0.42 : air ? AIR_DASH_DUR : DASH_DUR;
    this.act = { kind: 'dash', dir: d, dist, dur, from: P.pos.clone(), gun, ult: !!opts.ult, air: air || up, up, zone: opts.to || null, back: gun ? null : back, hop: !!opts.hop, lift: back && !air ? (opts.hop ? 4.6 : 2.4) : 0, flow: !opts.ult && !leap && !back && !up && this.stick > 0.7, shed: 0 };
    if (back && !air) { P.grounded = false; P.state = 'air'; P.pos.y += 0.05; }
    if (up) { P.grounded = false; P.state = 'air'; P.pos.y += 0.05; K.mark('dashUp'); }
    this.t = 0; this.hits.clear();
    if ((leap || back) && d.x * Math.sin(P.yaw) + d.z * Math.cos(P.yaw) < 0.3) this.ch.play('jump', { fade: 0.05, time: 0.1, speed: 1.3, restart: true });
    else if (gun) this.ch.play('k_dash', { fade: 0.05, time: 0.05, speed: 1.7, restart: true });
    else { this.ch.play(this.rush, { fade: 0.04, time: RUSH.dash0, restart: true }); this.ch.scrub(RUSH.dash0); }
    const col = opts.ult || K.raging ? this.rage : this.pale;
    this.fx.ring(_a.copy(P.pos).setY(P.pos.y + 0.05), opts.ult ? 3.4 : 2.2, { life: 0.35, color: col });
    this.fx.sparksAt(_a.copy(P.pos).setY(P.pos.y + 0.6), opts.ult ? 30 : 14, { speed: 7, dir: d.clone().negate(), spread: 0.8, floor: P.pos.y, color: col, width: 0.03, grav: 0 });
    if (opts.ult) this.flashCb?.('#ff2a3a', 0.22);
    audio.play(opts.ult ? 'ult' : 'dash');
    this.punchCb?.(opts.ult ? 0.9 : 0.4);
    this.drawnT = 3;
    P.action = this;
  }

  // ---------------- Thousand-Fold Slash ----------------
  // lay the path: an iai crouch, the strip on the floor following the camera
  startAim(P) {
    const K = this.kit;
    if (K.gun) this.swap(P, 'sword');
    K.aiming = true;
    this.act = { kind: 'aim' }; this.t = 0;
    this.ch.play('k_rush', { fade: 0.12, time: 0, restart: true }); this.ch.scrub(0);
    this.drawnT = 3;
    P.action = this;
  }
  confirmUlt(P) {
    const to = P.pos.clone().addScaledVector(_a.set(Math.sin(P.yaw), 0, Math.cos(P.yaw)), ULT_LEN);
    this.kit.useUlt();
    this.startDash(P, null, { ult: true, to });
  }
  openZone(from, to) {
    this.zone = { a: from.clone(), b: to.clone(), t: 0, tick: 0 };
    this.zone.a.y = this.zone.b.y = from.y;
    setLane(this.lane, from, Math.atan2(to.x - from.x, to.z - from.z), from.distanceTo(to), ULT_W);
  }
  // the path cuts everything on it, over and over, then bursts
  updateZone(dt, P, targets) {
    const Z = this.zone;
    if (!Z) return;
    Z.t += dt; Z.tick -= dt;
    const done = Z.t >= KIT.ultT;
    if (Z.tick <= 0 || done) {
      Z.tick = KIT.ultTick;
      // slashes criss-crossing the path
      for (let i = 0; i < (done ? 8 : 3); i++) {
        _c.copy(Z.a).lerp(Z.b, Math.random());
        _c.x += (Math.random() - 0.5) * ULT_W * 0.5; _c.z += (Math.random() - 0.5) * ULT_W * 0.5; _c.y += 0.6 + Math.random() * 1.4;
        audio.play('slash', { vol: 0.55, gap: 0.07 });
        const b = Math.random() * Math.PI * 2, tilt = (Math.random() - 0.5) * 2.2;
        _U.set(Math.cos(b), 0, Math.sin(b));
        _V.set(-Math.sin(b) * Math.sin(tilt), Math.cos(tilt), Math.cos(b) * Math.sin(tilt));
        const a0 = Math.random() * 6.28, sw = (1.6 + Math.random() * 1.6) * (Math.random() < 0.5 ? -1 : 1);
        this.fx.crescent(_c, _U, _V, a0, a0 + sw, 0.07, { radius: (done ? 2.4 : 1.4) + Math.random() * 1.2, innerFrac: 0.62, life: 0.2, color: i % 2 ? 0xffffff : 0xff4a55 });
      }
      for (const t of targets) {
        if (!t.alive || distToLane(t.pos, Z.a, Z.b) > ULT_W * 0.5 + t.radius || Math.abs(t.pos.y - Z.a.y) > 3) continue;
        wound(t, this.now);
        _V.set(Z.b.x - Z.a.x, 0, Z.b.z - Z.a.z).normalize();
        this.hit(t, done ? { dmg: 42, heavy: true, finisher: true, hitstop: 0.12, zone: true } : { dmg: 9, hitstop: 0.012, zone: true, light: true }, P, _V);
      }
    }
    if (done) {
      this.fx.sparksAt(_a.copy(Z.a).lerp(Z.b, 0.5).setY(Z.a.y + 0.6), 40, { speed: 12, dir: UP, spread: 1.6, color: RAGE_COLOR, width: 0.035, floor: Z.a.y });
      this.flashCb?.('#ffffff', 0.25); this.punchCb?.(1); audio.play('ultEnd');
      this.shake = Math.max(this.shake, 0.6);
      this.zone = null; this.lane.visible = false;
    }
  }

  // A foe's blow reaches you, from a point on the ground. Returns 'dodge' (mid-dash), 'block' (the Shroud took it:
  // the dash comes back sooner) or 'hit' (a stagger).
  takeHit(from, P) {
    if ((this.act?.kind === 'dash' && !this.act.hop) || this.act?.kind === 'art') { if (this.act.kind === 'dash') this.temporal.spared(P); return 'dodge'; }
    const dx = from.x - P.pos.x, dz = from.z - P.pos.z, d = Math.hypot(dx, dz) || 1;
    const facing = (dx * Math.sin(P.yaw) + dz * Math.cos(P.yaw)) / d;
    if (this.act?.kind === 'guard' && facing > 0.1) {
      this.kit.blocked(); this.blockedAt = this.now;
      audio.play(this.t < 0.28 ? 'parry' : 'block', { gap: 0.1 });
      P.vel.x -= dx / d * 2.5; P.vel.z -= dz / d * 2.5;
      this.shake = Math.max(this.shake, 0.18);
      return 'block';
    }
    this.arts?.lose();                                                   // (it knocks the breath out of you)
    if (this.act) this.end(P);
    this.act = { kind: 'hit' }; this.t = 0;
    this.kit.mark('struck');
    this.ch.play(Math.random() < 0.5 ? 'k_hit' : 'k_hit2', { fade: 0.05, time: 0.05, speed: 1.5, restart: true });
    P.vel.x = -dx / d * 5.5; P.vel.z = -dz / d * 5.5;
    audio.play('hurt', { gap: 0.2 });
    this.flashCb?.('#ff3a2a', 0.22);
    this.shake = Math.max(this.shake, 0.32);
    this.drawnT = 3;
    P.action = this;
    return 'hit';
  }

  // ---------------- Scarlet Shroud ----------------
  startGuard(P) {
    if (this.kit.gun) this.swap(P, 'sword');
    this.act = { kind: 'guard' }; this.t = 0;
    this.kit.mark('block');
    this.ch.play('k_block', { fade: 0.12, time: 0.6, speed: 0, restart: true });
    this.drawnT = 3;
    P.action = this;
  }

  // behind the Shroud you can still walk: the legs step under the held block
  guardWalk(P) {
    const sp = Math.hypot(P.vel.x, P.vel.z), c = this.ch, walk = c.actions.k_block_walk;
    if (walk && sp > 0.35) c.play('k_block_walk', { fade: 0.18, speed: clamp(sp / 1.6, 0.5, 1.3) });
    else if (c.currentName !== 'k_block') c.play('k_block', { fade: 0.18, time: 0.6, speed: 0, restart: true });
  }

  // called by the Parkour controller while an action owns the body
  drive(dt, P, wish) {
    const a = this.act, v = P.vel;
    if (!a) return;
    if (a.kind === 'move') {
      const mv = a.mv;
      if (mv.plunge) {
        v.x *= Math.exp(-dt * 6); v.z *= Math.exp(-dt * 6);
        v.y = this.t > mv.t[0] ? -24 : Math.max(v.y - 10 * dt, 0);
        return;
      }
      // root motion: the clip's own travel (warped toward the target), along the facing
      const tc = clipTime(mv, this.t), rate = clipRate(mv, this.t);
      let f = 0, l = 0;
      if (mv.rm) {
        f = (rmAt(mv.rm, 'fwd', tc + 0.01) - rmAt(mv.rm, 'fwd', tc - 0.01)) / 0.02 * rate * a.warp;
        l = (rmAt(mv.rm, 'left', tc + 0.01) - rmAt(mv.rm, 'left', tc - 0.01)) / 0.02 * rate * Math.min(1, a.warp);
      }
      if (a.home && this.t < mv.t[0] + mv.t[1] * 0.6) f += Math.min(9, a.home * 6);
      const t = a.target;
      if (t && t.alive && this.t < mv.t[0] + mv.t[1] * 0.6) P.yaw += angDiff(P.yaw, Math.atan2(t.pos.x - P.pos.x, t.pos.z - P.pos.z)) * Math.min(1, dt * 16);
      const sy = Math.sin(P.yaw), cy = Math.cos(P.yaw);
      const k = 1 - Math.exp(-30 * dt);
      v.x += (sy * f + cy * l - v.x) * k;
      v.z += (cy * f - sy * l - v.z) * k;
      if (mv.launch) {
        // ride the clip's leap up, then hand over to the air with the jump's speed
        const up = (rmAt(mv.rm, 'up', tc + 0.01) - rmAt(mv.rm, 'up', tc - 0.01)) / 0.02 * rate;
        v.y = this.t > mv.t[0] * 0.6 ? Math.max(up * 1.25, -2) : v.y - 24 * dt;
      } else if (mv.air) v.y = Math.max(v.y - 24 * 0.22 * dt, -2.5);
      else v.y -= 24 * dt;
      return;
    }
    if (a.kind === 'dash') {
      // a fast start easing out; the whole distance in the dash's time
      // (with the stick held it comes down to a sprint and no further: you run on out of it)
      const k = Math.min(1, this.t / a.dur), on = a.flow ? P.sprint * P.fast : 0, sp = on + (a.dist / a.dur - on) * 2 * (1 - k);
      v.x = a.dir.x * sp * (a.up ? 0.6 : 1); v.z = a.dir.z * sp * (a.up ? 0.6 : 1);
      v.y = a.up ? sp * 0.62 : a.lift ? a.lift * (1 - 2 * k) : P.grounded || a.air ? 0 : v.y - 24 * dt;
      return;
    }
    if (a.kind === 'hit') { v.x *= Math.exp(-dt * 8); v.z *= Math.exp(-dt * 8); v.y -= 24 * dt; return; }
    if (a.kind === 'aim') {
      // stand in the stance, turning with the camera
      P.yaw += angDiff(P.yaw, this.camForward()) * Math.min(1, dt * 12);
      v.x *= Math.exp(-dt * 14); v.z *= Math.exp(-dt * 14); v.y -= 24 * dt;
      return;
    }
    if (a.kind === 'guard') {
      const k = 1 - Math.exp(-10 * dt);
      v.x += (wish.x * 1.8 - v.x) * k; v.z += (wish.z * 1.8 - v.z) * k; v.y -= 24 * dt;
    }
  }

  step(dt, P, targets) {
    const a = this.act;
    this.t += dt;
    if (a.kind === 'move') return this.stepMove(dt, P, targets);
    if (a.kind === 'hit') { if (this.t >= 0.42) this.end(P); return; }
    if (a.kind === 'aim') {
      const tc = this.t < RUSH.crouch ? this.t : RUSH.holdA + (Math.sin((this.t - RUSH.crouch) * 1.4) * 0.5 + 0.5) * (RUSH.holdB - RUSH.holdA) * 0.6;
      this.ch.scrub(tc);
      setLane(this.lane, P.pos, P.yaw, ULT_LEN, ULT_W);
      return;
    }
    if (a.kind === 'art') { if (a.mv) this.temporal.playOut(dt, P, a); return; }
    if (a.kind === 'dash') {
      const k = Math.min(1, this.t / a.dur);
      if (!a.hop) this.temporal.shed(P, a, k);
      if (a.back) {
        if (!a.fired && this.t > 0.2) { a.fired = true; this.off.parting(P, targets, a.back, this.now); }
        if (k >= 1) { P.vel.multiplyScalar(0.3); this.end(P); }
        return;
      }
      if (!a.gun) {
        this.ch.scrub(RUSH.dash0 + (RUSH.dash1 - RUSH.dash0) * k);
        // the cleaving strike: everything along the path gets cut, and slowed
        for (const t of targets) {
          if (!t.alive || this.hits.has(t)) continue;
          if (distToSeg(t.pos, a.from, P.pos) < t.radius + 1.0 && Math.abs(t.pos.y - P.pos.y) < 2.2) {
            this.hits.add(t);
            slow(t, this.now);
            this.hit(t, { dmg: a.ult ? 30 : 24, heavy: true, hitstop: 0.09, wound: true }, P);
          }
        }
      }
      if (k < 1) return;
      if (a.gun) {
        // out of the dash with a wide blast at whatever is in front
        this.fireGun(P, targets, { free: true, wide: true });
        this.runOn(P, a);
        return this.end(P);
      }
      if (a.flow && this.stick > 0.5) {
        if (this.hits.size) this.flashLine(P, a);
        this.runOn(P, a); this.drawnT = 3;
        return this.end(P);
      }
      this.flashLine(P, a);
      if (a.ult) this.openZone(a.from, P.pos);
      P.vel.multiplyScalar(0.2);
      this.act = { kind: 'move', mv: this.finishMove(), warp: 0 };
      this.t = 0;
    }
  }

  // straight on out of a dash, at a sprint
  runOn(P, a) {
    if (!a.flow || this.stick < 0.5) { P.vel.multiplyScalar(0.3); return; }
    const s = P.sprint * P.fast; P.vel.x = a.dir.x * s; P.vel.z = a.dir.z * s; P.flow = true; P.flowT = 0;
  }
  // the flash line along the cut, and the finish
  flashLine(P, a) {
    this.beam.set(_a.copy(a.from).setY(a.from.y + 1.1), _b.copy(P.pos).setY(P.pos.y + 1.1), a.ult ? 0.16 : 0.09, 1, 1);
    this.beamT = 0.35;
    this.fx.crescent(_c.copy(P.pos).setY(P.pos.y + 1.1), _U.set(Math.cos(P.yaw), 0, -Math.sin(P.yaw)), _V.set(Math.sin(P.yaw), 0, Math.cos(P.yaw)), -1.2, 1.2, 0.08, { radius: a.ult ? 3 : 2.3, innerFrac: 0.6, life: 0.3, color: this.slashColor(true) });
  }

  // the end of the rush: the follow-through after the dash, quickly back to stance
  finishMove() {
    const mv = { clip: this.rush, start: RUSH.dash1, speed: 1.6, seg: [RUSH.dash1, RUSH.dash1 + 0.01, RUSH.dash1 + 0.02, RUSH.end], arcs: [], rangeM: 0, cone: 0, dmg: 0, rm: null };
    return makeWarp(mv, RUSH.dash1);
  }

  stepMove(dt, P, targets) {
    const a = this.act, mv = a.mv;
    const [tw, ts, tr] = mv.t;
    mv.phase = this.t < tw ? 'wind' : this.t < tw + ts ? 'swing' : 'recover';
    this.ch.scrub(clipTime(mv, this.t));
    if (this.off) { this.off.step(dt, P, targets, this.t); }
    if (mv.phase !== 'wind') this.slashes(P);
    if ((mv.toss || mv.gust) && !a.gone && this.cls.fan && this.t > tw + ts * (mv.gust ? 0.3 : 0.6)) this.letGo(a, P, targets);
    // the whirlwind cuts again and again as it turns
    if (mv.whirl && mv.phase === 'swing' && (this.rehitT += dt) > 0.2 / this.kit.speed) { this.rehitT = 0; this.hits.clear(); }
    if (mv.phase === 'swing' || (mv.phase === 'recover' && this.t < tw + ts + 0.04)) this.sweep(P, targets);
    if (mv.plunge && P.grounded && this.t > tw && !this.slammed) {
      this.slammed = true;
      this.fx.ring(_a.copy(P.pos).setY(P.pos.y + 0.1), 3.4, { life: 0.45, color: 0xcfe9ff });
      this.fx.sparksAt(_a.copy(P.pos).setY(P.pos.y + 0.2), 26, { speed: 9, dir: UP, spread: 1.4, floor: P.pos.y, color: 0xcfe9ff, width: 0.03 });
      for (const t of targets) if (t.alive && t.pos.distanceTo(P.pos) < 3.4 + t.radius && !this.hits.has(t)) { this.hits.add(t); this.hit(t, mv, P); }
      this.shake = Math.max(this.shake, 0.5);
      this.punchCb?.(0.6); audio.play('hitBig', { gap: 0.05, rate: 0.85 });
      this.t = Math.max(this.t, tw + ts);
    }
    if (mv.launch && this.t >= tw + ts) { this.end(P); P.grounded = false; P.state = 'air'; return; }
    if (mv.air && P.grounded && this.t > tw) return this.end(P);
    if (this.t >= tw + ts + tr) this.end(P);
  }

  end(P) {
    if (this.act?.kind === 'aim') { this.kit.aiming = false; if (!this.zone) this.lane.visible = false; }
    this.act = null; P.action = null; this.comboGap = 0;
  }

  sweep(P, targets) {
    const mv = this.act.mv;
    const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
    for (const t of targets) {
      if (!t.alive || this.hits.has(t)) continue;
      const dx = t.pos.x - P.pos.x, dz = t.pos.z - P.pos.z, d = Math.hypot(dx, dz);
      if (d > mv.rangeM + t.radius || Math.abs(t.pos.y - P.pos.y) > 2.2) continue;
      const cos = d > 0.01 ? (dx * fx + dz * fz) / d : 1;
      if (Math.acos(clamp(cos, -1, 1)) > mv.cone && d > 0.9) continue;
      this.hits.add(t);
      this.hit(t, mv, P);
    }
  }

  // every hit goes through here: the frenzy and a wound scale it, and it charges the ultimate
  hit(t, mv, P, dir = null) {
    const K = this.kit;
    const dmg = mv.dmg * K.dmg * woundMul(t, this.now) * this.temporal.mul(t);
    this.temporal.onHit(t, mv, dmg);
    const p = _p.copy(t.pos); p.y += 1.2;
    t.hit?.(dmg, dir ? _s.copy(dir) : _s.set(Math.sin(P.yaw), 0, Math.cos(P.yaw)), { ...mv, dmg });
    if (!mv.zone) K.dealt(dmg);
    if (!mv.zone && !mv.gun) { K.swordHit(); this.airDashes = Math.min(AIR_DASHES, this.airDashes + 1); }
    if (mv.gun && !mv.off) { K.mark('gunHit'); this.onGunHit?.(!t.alive); }
    if (mv.finisher && !mv.zone) K.mark('finisher');
    const big = mv.heavy || mv.finisher;
    audio.play(big ? 'hitBig' : 'hit', { vol: mv.light ? 0.45 : big ? 0.95 : 0.8, gap: 0.045 });
    const col = this.cls.fan ? (K.raging ? this.rage : this.cls.glow) : K.raging || mv.zone || mv.wound ? 0xff6a5a : 0xffe2a8;
    if (K.raging && this.cls.fan && !mv.zone && !mv.gun) this.give(Math.min(4, 1 + dmg * 0.04)); // (the medium's dance: each cut gives something back)
    if (mv.mend && this.act && !this.act.mended) { this.act.mended = true; this.give(6); this.fx.sparksAt(_a.copy(P.pos).setY(P.pos.y + 0.5), 14, { color: 0x6dffb0, speed: 3, life: 0.7, width: 0.03, grav: -3, dir: UP, spread: 0.9 }); }
    if (mv.light) this.fx.sparksAt(p, 6, { color: col, speed: 7, life: 0.3, width: 0.03, grav: 6, floor: t.pos.y });
    else {
      this.fx.sparksAt(p, big ? 34 : 18, { color: col, speed: 9, life: 0.45, width: 0.035, grav: 6, floor: t.pos.y });
      this.fx.sparksAt(p, 8, { color: 0xffffff, speed: 14, life: 0.18, width: 0.025 });
    }
    // hit-stop scaled by the blow's weight: the street fight stops the whole world (stopCb), elsewhere only you
    const stop = mv.hitstop ?? (mv.light ? 0.045 : mv.gun ? 0.03 : 0.065);
    if (this.stopCb) this.stopCb(stop); else this.hitstop = Math.max(this.hitstop, stop);
    this.shake = Math.max(this.shake, big ? 0.5 : mv.light || mv.gun ? 0.14 : 0.26);
    this.shakeDir = _s.set(Math.sin(P.yaw), 0, Math.cos(P.yaw)).clone();
    if (big) this.punchCb?.(0.5);
  }

  // slash crescents along the swing arcs (in the character's frame, facing +Z)
  slashes(P) {
    const mv = this.act.mv, tw = mv.t[0];
    if (!mv.arcs.length) return;
    const m = this.ch.root.matrixWorld;
    while (this.arcI < mv.arcs.length && this.t >= tw + mv.arcs[this.arcI].dt) {
      const a = mv.arcs[this.arcI++];
      _c.set(a.c[0], a.c[1], a.c[2]).applyMatrix4(m);
      _U.set(a.u[0], a.u[1], a.u[2]).transformDirection(m);
      _V.set(a.v[0], a.v[1], a.v[2]).transformDirection(m);
      const big = mv.heavy || mv.finisher;
      audio.play(this.kit.scope ? 'scythe' : big ? 'slashBig' : 'slash', { vol: big ? 1 : 0.8, rate: (this.kit.raging ? 1.12 : 1) * (this.cls.fan ? 1.22 : 1), gap: 0.05 });
      if (this.cls.fan) this.temporal.sheets.burst(_p.copy(_c).addScaledVector(_V, a.r * 0.8), big ? 4 : 1, { r: 0.4, speed: 2, dir: _V, floor: P.pos.y, life: 1.4 }); // (paper, in the wind of it)
      const ang = clamp(a.a1, -Math.PI * 2 + 0.01, Math.PI * 2 - 0.01);
      this.fx.crescent(_c, _U, _V, 0, ang, Math.max(0.05, a.dur), { radius: (a.r + 0.2) * (big ? 1.15 : 1.05), innerFrac: 0.55, life: big ? 0.3 : 0.2, color: this.slashColor(big) });
    }
  }

  updateTrail(swinging) {
    const k = this.katana;
    if (!this.drawn) { this.fx.pushTrail(_a.set(0, -99, 0), _b.set(0, -99, 0), false, this.trail); return; }
    k.updateMatrixWorld(true);
    const L = k.userData.length;
    const U = k.userData, base = (U.root ? _a.copy(U.root) : _a.set(0, L * 0.25, 0)).applyMatrix4(k.matrixWorld);
    const tip = (U.tip ? _b.copy(U.tip) : _b.set(-0.035, L, 0)).applyMatrix4(k.matrixWorld);
    this.fx.pushTrail(base, tip, swinging, this.trail);
  }

  updateBeam(dt) {
    if (this.beamT <= 0) return;
    this.beamT -= dt;
    const k = Math.max(0, this.beamT / 0.35);
    this.beam.mat.uniforms.alpha.value = k;
    this.beam.mesh.visible = k > 0.01;
  }

  dispose() {
    this.mount.removeFromParent(); this.mount.traverse((o) => { if (o.isMesh && o.parent !== this.katana) o.geometry.dispose(); });
    this.stance?.dispose(); this.arts?.dispose(); this.temporal.dispose(); this.air?.release();
    this.catchFan(); if (this.gust) { this.gust.removeFromParent(); this.gust.geometry.dispose(); this.gust.material.dispose(); }
    this.katana.removeFromParent(); this.gun.removeFromParent(); this.lane.removeFromParent();
    this.trail.on = false; this.trail.mesh.visible = false;
    this.beam.hide();
  }
}

function distToSeg(p, a, b) {
  const abx = b.x - a.x, abz = b.z - a.z, l2 = abx * abx + abz * abz;
  const t = l2 > 1e-6 ? clamp(((p.x - a.x) * abx + (p.z - a.z) * abz) / l2, 0, 1) : 0;
  return Math.hypot(p.x - (a.x + abx * t), p.z - (a.z + abz * t));
}
