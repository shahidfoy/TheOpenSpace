import * as THREE from 'three';

// WHAT PEOPLE IN THE STREET DO WITH THEIR HANDS AND HEAD, for both tiers that draw them (npcVrm.js Figure poses it; crowdModels.js
// BakedCrowd plays each through once and keeps it). An act says where the hands go (pedRig.js), what they hold and where the eyes are;
// the legs walk, stand or sit under it. q: { u seconds, S(n) a wave that fits n times in the act's loop, P(a, b) 1 between those parts of
// the loop, going: 0 standing to 1 walking, out: where what is held goes }.
const V = () => new THREE.Vector3(), a = V(), b = V(), c = V(), d = V(), e = V();
const mix = THREE.MathUtils.lerp;
// the head and eyes on something: how far down it is from here
const lookAt = (R, C, k = 1, yaw = 0, roll = 0) => { d.subVectors(C, R.eye); const f = d.dot(R.F); R.look(yaw, Math.atan2(-d.y, Math.max(0.05, f)) * k, roll); };
const lap = (R, side, u = 0) => { R.reach(side, R.hip(side, -0.005, 0.1, 0.27 + u, a), R.dir(side, -0.18, -0.1, 1, b), R.dir(side, -0.1, -1, 0, c), R.dir(side, 0.9, -0.25, -0.6, d)); R.grip(side, 'relax'); };
const pocket = (R, side) => { R.reach(side, R.hip(side, 0.05, 0.035, 0.025, a), R.dir(side, -0.05, -1, 0.12, b), R.dir(side, -1, 0, -0.1, c), R.dir(side, 0.75, 0.1, -1, d)); R.grip(side, 'fist', 0.8); };
// a hand that talks: open, palm half up, out from the waist as far as g
const say = (R, side, g, w) => { R.reach(side, R.at(side, 0.1 + 0.07 * g, -0.31 + 0.15 * g, 0.17 + 0.1 * g, a), R.dir(side, -0.3 + 0.45 * g, 0.12 + 0.2 * w, 1, b), R.dir(side, -0.8, 0.35 + 0.4 * g, 0.1, c), R.dir(side, 0.4, -1, -0.5, d)); R.grip(side, 'open', 1 - 0.4 * w); };
const cup = (R, q, C, tip = 0) => { e.copy(R.U).addScaledVector(R.F, -tip).normalize(); R.upright('right', C, q.out, { ax: e }); };
const text = (R, q, o, u, f, two) => {
  const up = q.P(0.74, 0.92), C = R.at('right', o, u, f), wig = 0.16 * Math.max(0, q.S(9)) * (1 - up);
  R.phone('right', C, R.eye, q.out, { wiggle: wig, lean: two ? 0.6 : 0.85 });
  if (two) R.phone('left', C.addScaledVector(R.F, 0.006), R.eye, null, { lean: 0.6, wiggle: 0.16 * Math.max(0, -q.S(7)) * (1 - up) });
  // (now and then a look round, or where they are going)
  C.addScaledVector(R.U, 0); lookAt(R, C, mix(0.66, 0.1, up), up * 0.3 * (two ? -1 : 1));
};
const sip = (R, q, C) => { // the cup at C, and up to the mouth once in a loop
  const k = q.P(0.55, 0.72), m = R.face('right', 0.012, -0.012, 0.135, a); m.lerpVectors(C, m, k);
  cup(R, q, V().copy(m), 0.5 * k); return k;
};
// eyes: they are on that, whoever passes. loop: seconds; rows: how many poses of it the far tier keeps; hold: what is in the right hand; left: the left hand is needed too
export const ACTS = {
  text: { eyes: true, loop: 11, rows: 14, hold: 'phone', pose: (R, q) => text(R, q, 0.05, -0.07, 0.28) },
  text2: { eyes: true, loop: 13, rows: 14, hold: 'phone', left: true, pose: (R, q) => text(R, q, 0, -0.09, 0.27, true) },
  call: { eyes: true, loop: 9, rows: 12, hold: 'phone', pose: (R, q) => {
    R.look(0.16 * q.S(1), 0.07 + 0.06 * q.S(2), 0); R.rig.updateMatrixWorld(true);
    const C = R.face('right', 0.098, 0.028, 0.03), to = V().copy(C).addScaledVector(R.side.right.O, -1);
    // (it turns with the head it is held to)
    if (R.head) { const h = R.head.matrixWorld; C.sub(R.headAt); d.setFromMatrixPosition(h); b.copy(C).transformDirection(h).multiplyScalar(C.length()); C.copy(d).add(b); to.copy(C).add(b.copy(R.side.right.O).negate().transformDirection(h)); }
    R.phone('right', C, to, q.out, { grip: 'ear', lean: 0.5, long: R.dir('right', 0, 0.85, -0.42), over: R.dir('right', 0, 0, -1), pole: R.dir('right', 0.75, -1, 0.15) });
  } },
  film: { eyes: true, loop: 6, rows: 6, hold: 'phone', left: true, pose: (R, q) => {
    const C = V().copy(R.eye).addScaledVector(R.F, 0.31 * R.k).addScaledVector(R.U, (-0.095 + 0.008 * q.S(1)) * R.k);
    R.phone('right', C, R.eye, q.out, { lean: 0.55 }); R.phone('left', C, R.eye, null, { lean: 0.55 }); lookAt(R, C, 0.8, 0.03 * q.S(1));
  } },
  pocket: { loop: 10, rows: 12, left: true, pose: (R, q) => { pocket(R, 'right'); pocket(R, 'left'); R.look(0.3 * q.S(1) * (1 - q.going * 0.6), 0.03 + 0.03 * q.S(2)); } },
  pocket1: { loop: 10, rows: 12, pose: (R, q) => { pocket(R, 'right'); R.look(-0.25 * q.S(1) * (1 - q.going * 0.6), 0.03); } },
  cross: { loop: 11, rows: 12, left: true, pose: (R, q) => {
    const br = 0.004 * q.S(3);
    R.reach('left', R.at('left', -0.015, -0.225 + br, 0.17, a), R.dir('left', -1, 0.12, 0.02, b), R.dir('left', 0, -0.1, -1, c), R.dir('left', 0.9, -1, 0.05, d)); R.grip('left', 'relax');
    R.reach('right', R.at('right', -0.005, -0.215 + br, 0.215, a), R.dir('right', -1, 0.28, -0.3, b), R.dir('right', -0.15, -0.35, -1, c), R.dir('right', 0.9, -1, 0.1, d)); R.grip('right', 'relax');
    R.look(0.3 * q.S(1), 0.02 + 0.04 * q.S(2));
  } },
  hip: { loop: 9, rows: 10, pose: (R, q) => {
    R.reach('right', R.hip('right', 0.115, 0.135, 0.005, a), R.dir('right', -0.35, -0.35, 1, b), R.dir('right', -1, -0.2, -0.3, c), R.dir('right', 1, 0.05, -0.45, d)); R.grip('right', 'relax');
    R.look(0.35 * q.S(1), 0.02);
  } },
  cup: { loop: 14, rows: 18, hold: 'cup', pose: (R, q) => { const k = sip(R, q, R.at('right', 0.09, -0.2, 0.24)); R.look(0.22 * q.S(1) * (1 - k), 0.04 - 0.1 * k); } },
  watch: { eyes: true, loop: 6, rows: 6, left: true, pose: (R) => {
    const W = R.at('left', -0.03, -0.13, 0.26); R.reach('left', W, R.dir('left', -1, 0.05, 0.12, b), R.dir('left', 0, -0.72, -0.7, c), R.dir('left', 0.8, -1, 0, d)); R.grip('left', 'loose'); lookAt(R, W, 0.85, 0.12);
  } },
  wave: { loop: 1.4, rows: 8, pose: (R, q) => { const s = q.S(2); R.reach('right', R.at('right', 0.2 + 0.035 * s, 0.14, 0.1, a), R.dir('right', 0.12 + 0.32 * s, 1, 0.05, b), R.dir('right', 0, 0, 1, c), R.dir('right', 0.6, -1, 0, d)); R.grip('right', 'open'); R.look(-0.05, -0.04); } },
  talk: { loop: 7, rows: 20, left: true, pose: (R, q) => {
    const g = Math.max(0, 0.6 * q.S(2) + 0.4 * q.S(5)), h = Math.max(0, 0.7 * q.S(3) - 0.35 * q.S(1));
    say(R, 'right', g, q.S(5)); say(R, 'left', h * 0.8, q.S(4)); R.look(0.07 * q.S(1), 0.03 - 0.07 * q.S(4) * g, 0.05 * q.S(2));
  } },
  listen: { loop: 9, rows: 14, left: true, pose: (R, q) => { // one hand over the other, a nod now and then
    R.reach('left', R.at('left', 0.07, -0.4, 0.14, a), R.dir('left', -0.75, -1, 0.3, b), R.dir('left', 0.1, 0.2, -1, c), R.dir('left', 1, -0.6, -0.5, d)); R.grip('left', 'relax');
    R.reach('right', R.at('right', 0.062, -0.395, 0.165, a), R.dir('right', -0.8, -1, 0.15, b), R.dir('right', 0.1, 0.1, -1, c), R.dir('right', 1, -0.6, -0.5, d)); R.grip('right', 'relax');
    R.look(0.05 * q.S(1), 0.03 + 0.11 * Math.max(0, q.S(6)) * q.P(0.3, 0.62), 0.06 * q.S(1));
  } },
  umb: { loop: 8, rows: 8, hold: 'umb', pose: (R, q) => { e.copy(R.U).addScaledVector(R.F, 0.06).addScaledVector(R.side.right.O, 0.1).normalize(); R.upright('right', R.at('right', 0.08, -0.16, 0.19), q.out, { ax: e, r: 0.014, grip: 'fist' }); R.look(0.15 * q.S(1), 0.03); } },
  strap: { loop: 8, rows: 8, pose: (R, q) => { R.reach('right', R.at('right', 0.1, 0.42, 0.14, a), R.dir('right', 0, 1, 0.15, b), R.dir('right', -0.3, 0.1, 1, c), R.dir('right', 1, -0.4, 0.3, d)); R.grip('right', 'fist', 0.85); R.look(0.12 * q.S(1), 0.06); } },
  point: { loop: 4, rows: 4, pose: (R, q) => { R.reach('right', R.at('right', 0.09, 0.02 + 0.012 * q.S(1), 0.47, a), R.dir('right', -0.08, 0.02, 1, b), R.dir('right', -0.35, -1, 0, c), R.dir('right', 0.7, -1, 0, d)); R.grip('right', 'point'); R.look(0, -0.03); } },
  cheer: { loop: 1.26, rows: 10, left: true, pose: (R, q) => { for (const [s, k] of [['right', 1], ['left', -1]]) { const h = k * q.S(2); R.reach(s, R.at(s, 0.17, 0.31 + 0.07 * h, 0.1, a), R.dir(s, -0.1, 1, -0.1, b), R.dir(s, -0.4, 0, 1, c), R.dir(s, 1, -0.3, 0.35, d)); R.grip(s, 'fist'); } R.look(0, -0.14); } },
  cower: { eyes: true, loop: 1, rows: 2, left: true, pose: (R) => { for (const s of ['right', 'left']) { R.reach(s, R.face(s, 0.09, 0.1, 0.05, a), R.dir(s, -0.8, 0.5, -0.5, b), R.dir(s, -0.7, -0.6, -0.2, c), R.dir(s, 0.5, -0.4, 1, d)); R.grip(s, 'open'); } R.look(0, 0.35); } },
  giveUp: { loop: 5, rows: 6, left: true, pose: (R, q) => { for (const s of ['right', 'left']) { R.reach(s, R.at(s, 0.2, 0.17 + 0.01 * q.S(1), 0.09, a), R.dir(s, 0.1, 1, 0.05, b), R.dir(s, 0, 0, 1, c), R.dir(s, 0.8, -1, 0, d)); R.grip(s, 'open'); } R.look(0, 0.12); } },
  // seated
  lap: { loop: 12, rows: 10, sit: true, left: true, pose: (R, q) => { lap(R, 'right'); lap(R, 'left', -0.02); R.look(0.35 * q.S(1), 0.05 + 0.05 * q.S(2)); } },
  sitText: { eyes: true, loop: 12, rows: 12, sit: true, hold: 'phone', left: true, pose: (R, q) => { text(R, q, 0.03, -0.14, 0.26); lap(R, 'left'); } },
  sitCup: { loop: 13, rows: 16, sit: true, hold: 'cup', left: true, pose: (R, q) => { lap(R, 'left'); const k = sip(R, q, R.at('right', 0.07, -0.26, 0.29)); R.look(0.25 * q.S(1) * (1 - k), 0.06 - 0.12 * k); } },
  sitTalk: { loop: 8, rows: 16, sit: true, left: true, pose: (R, q) => { lap(R, 'left'); say(R, 'right', Math.max(0, 0.65 * q.S(2) + 0.35 * q.S(5)), q.S(5)); R.look(0.08 * q.S(1), 0.02 - 0.05 * q.S(3), 0.05 * q.S(2)); } },
  doze: { eyes: true, loop: 7, rows: 6, sit: true, left: true, pose: (R, q) => { lap(R, 'right', -0.06); lap(R, 'left', -0.08); R.look(0.1, 0.5 + 0.05 * q.S(1), 0.16); } },
};
const smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
// the q of an act u seconds in
export function beat(act, u, going, out) {
  const L = act.loop, x = ((u / L) % 1 + 1) % 1;
  return { u, going, out, S: (n) => Math.sin(x * n * Math.PI * 2), P: (lo, hi) => { const w = 0.05; return smooth((x - lo) / w) * (1 - smooth((x - hi) / w)); } };
}

// what someone is at, for the figure and the far tier alike (null: arms and head as they walk or stand)
export function actOf(s) {
  if (s.weapon || s.rag || s.down > 0 || s.armR != null) return null;
  if (s.cower > 0) return 'cower'; if (s.film > 0) return 'film';
  if (s.act && ACTS[s.act]) return s.sit && !ACTS[s.act].sit ? 'lap' : s.act;
  return s.sit ? 'lap' : null;
}

// ---------------------------------------------------------------- from one thing to the next
// Everyone has ways of their own (habit), and does one thing for a while, then another. p.act is what they do now; p.turn, p.look2 where
// they look while their arms swing; p.stop > 0: they have stopped for it.
const rand = (lo, hi) => lo + Math.random() * (hi - lo), chance = (k) => Math.random() < k;
const of = (L) => { let x = Math.random() * L.reduce((s, q) => s + Math.max(0, q[1]), 0); for (const q of L) if ((x -= Math.max(0, q[1])) <= 0) return q[0]; return L[0][0]; };
export function habit(p) {
  const L = p.look || {}, young = L.arch === 'street' || L.arch === 'y2k' || L.arch === 'school';
  return (p.habit = { phone: rand(0.3, 1) * (young ? 1.5 : 1) * (p.keen || 1), hands: Math.random(), coffee: !p.bag && L.arch !== 'school' && chance(L.arch === 'office' ? 0.16 : 0.09), nosy: chance(0.4), two: chance(0.4), seed: rand(0, 40) });
}
function next(p, H) {
  const free = !p.bag; // (a bag in the left hand: nothing that takes both)
  if (H.coffee && chance(0.8)) return ['cup', rand(20, 50)];
  if (p.idle || p.gait < 0.05) {
    const k = of([['text', 3 * H.phone], ['call', 0.7 * H.phone], [null, 1.4], ['pocket', free ? 1.6 * H.hands : 0], ['pocket1', 0.6], ['cross', free ? 1.2 * (1 - H.hands) : 0], ['hip', 0.55], ['watch', free ? 0.4 : 0]]);
    return [k === 'text' && free && H.two ? 'text2' : k, k === 'watch' ? 3 : k === 'call' ? rand(18, 45) : k === 'text' ? rand(10, 32) : rand(7, 18)];
  }
  const k = of([['text', 1.5 * H.phone], ['call', 0.45 * H.phone], [null, 4.2], ['pocket', free && H.hands > 0.6 ? 2.4 : 0], ['pocket1', H.hands > 0.35 ? 0.7 : 0], ['watch', free ? 0.2 : 0]]);
  return [k, k === 'watch' ? 2.6 : k === 'call' ? rand(15, 45) : k === 'text' ? rand(7, 20) : rand(8, 24)];
}
// p's moment at time t. you: where the player is, or null
export function momentOf(p, t, you = null) {
  p.armR = p.armL = p.elbowR = p.elbowL = undefined; p.phone = false; p.armsUp = 0; p.act = null; p.look2 = 0; p.turn = 0; p.stop = 0;
  if (p.down > 0 || p.flee > 0 || p.cower > 0 || p.film > 0) return;
  const H = p.habit || habit(p), w = t + H.seed;
  if (p.cheer > 0) { p.act = 'cheer'; p.pos.y += Math.max(0, Math.sin(w * 10)) * 0.09; return; }
  if (p.point > 0) { p.act = 'point'; return; }
  if (p.greet > t) { p.act = 'wave'; return; }
  const mates = p.chat ? p.at?.team?.all || (p.buddy ? [p, p.buddy].sort((x, y) => x.phase - y.phase) : null) : null;
  if (p.umb) p.act = 'umb';
  else if (p.text) p.act = p.idle && !p.bag && H.two ? 'text2' : 'text';
  else if (p.call) p.act = 'call';
  else if (!p.chat) {
    if (!(H.till > t)) { const [k, s] = next(p, H); H.till = t + s; H.act = k; H.pause = k === 'text' && !p.idle && chance(0.22) ? t + rand(4, 9) : 0; }
    // (what they began standing still may not go with walking, and the other way about)
    p.act = p.gait > 0.05 && ['cross', 'hip', 'text2'].includes(H.act) ? null : H.act;
    if (H.pause > t && p.act === 'text') p.stop = H.pause - t;
  }
  if (p.chat) {
    // taking turns: one of them talks, the others listen and nod
    const n = mates?.length || 2, i = mates ? Math.max(0, mates.indexOf(p)) : 0, seed = mates?.[0]?.phase ?? p.phase, turn = Math.floor((t + seed * 5) / 4.3), who = (turn * 7 + Math.floor(seed * 10)) % n;
    if (!p.umb) p.act = i === who ? (p.bag ? null : 'talk') : p.bag || (turn + i) % 3 === 0 ? null : 'listen';
    p.look2 = 0.05 * Math.sin(w * 2.3); p.turn = 0.1 * Math.sin(w * 0.4);
  }
  if (p.beside) { p.turn = p.beside * (0.34 + 0.2 * Math.sin(w * 0.6)) * Math.max(0, Math.sin(w * 0.37) + 0.45); if (p.act === 'talk' || p.act === 'listen') p.act = p.act === 'talk' && !p.bag && Math.sin(w * 0.9) > 0.2 ? 'talk' : null; }
  else if (!p.act && !p.chat) { // looking about: ahead mostly, then at something to one side for a moment
    const g = Math.sin(w * 0.31) * Math.sin(w * 0.13 + 2); p.turn = Math.abs(g) > 0.35 ? Math.sign(g) * Math.min(0.75, (Math.abs(g) - 0.35) * 2.2) : 0; p.look2 = 0.04 * Math.sin(w * 0.7);
  }
  // a glance at you as you pass
  if (you && H.nosy && !p.chat && !p.text && !p.call && p.act !== 'text' && p.act !== 'text2' && p.act !== 'call') {
    const x = you.x - p.pos.x, z = you.z - p.pos.z, r = Math.hypot(x, z);
    if (r < 5 && r > 0.5) { const f = Math.atan2(x, -z) - p.yaw, g = Math.atan2(Math.sin(f), Math.cos(f)); if (Math.abs(g) < 1.7) { p.turn = -Math.max(-0.85, Math.min(0.85, g)); p.glance = 1; return; } }
  }
  p.glance = 0;
}
// someone at a café table: k which of the two chairs, seed: the table's own when somebody sits opposite, else null
export function seated(p, t, k, seed) {
  const H = p.habit ||= { seed: Math.random() * 60, two: chance(0.5) }, w = t + H.seed;
  if (seed == null) { p.act = Math.sin(w * 0.05) > -0.2 ? 'sitText' : 'sitCup'; return; }
  const turn = Math.floor((t + seed) / 5.2), talks = (turn * 7 + 3 * Math.floor(turn / 4)) % 2 === k;
  p.act = talks ? 'sitTalk' : (turn + k) % 5 < 2 ? 'sitCup' : 'lap';
  p.turn = 0;
}
