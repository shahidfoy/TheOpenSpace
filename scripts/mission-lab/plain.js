// A PLAIN DESIGN, to see a new body in and to begin a new great one from (src/render/mission/goddess.js says what each part is): a sash, a collar,
// cuffs, two robes, sleeves, long hair, and a staff held in one hand and in both. Copy it to src/render/mission/goddess/<type>.js and make it yours.
//   /scripts/mission-lab/?show=goddess&of=chronarch&design=/scripts/mission-lab/plain.js&k=scythe-W
import * as THREE from 'three';
import { carving } from '../../src/render/mission/goddess/face.js'; import { A, G, base, poser } from '../../src/render/mission/goddess/pose.js'; import { painter, uvOf } from '../../src/render/mission/goddess/cloth.js';
import { at, claws, collar, cuffs, knot, plate, sash, skull, stage, tube } from '../../src/render/mission/goddess/parts.js'; import { hair, hems, skirt, sleeves } from '../../src/render/mission/goddess/drape.js';
const MEN = ['chronarch'], GOLD = 0xc8923a, INK = 0x0e0c12, { PI, min } = Math;
// (each is [x, y, w, h] of 1024)
const AT = { robe: [0, 0, 512, 512], under: [512, 0, 512, 256], sleeve: [0, 512, 512, 512], obi: [512, 512, 256, 128], hair: [512, 640, 256, 256], lining: [512, 896, 256, 128], plain: [960, 960, 64, 64] };
function paint(size) {
  const { g, box, down, crane, waves, both, R, done } = painter(AT, size), gold = '#c9923a';
  box('robe', (w, h) => { g.fillStyle = down(h, [0, '#14121c'], [0.6, '#232046'], [1, '#0b0a12']); g.fillRect(0, 0, w, h); waves(w, h * 0.86, h, 16, gold); for (const x of [90, 300, 440]) both(w, x, (q) => crane(q, 200 + x % 90, 40, -0.5)); });
  box('under', (w, h) => { g.fillStyle = down(h, [0, '#b8ac98'], [1, '#4a3c58']); g.fillRect(0, 0, w, h); }); box('sleeve', (w, h) => { g.fillStyle = down(h, [0, '#14121c'], [0.7, '#2a2654'], [1, '#0b0a12']); g.fillRect(0, 0, w, h); g.fillStyle = gold; g.fillRect(w - 6, 0, 6, h); });
  box('obi', (w, h) => { g.fillStyle = '#17141c'; g.fillRect(0, 0, w, h); waves(w, 0, h, 12, gold); }); box('lining', (w, h) => { g.fillStyle = '#3a3060'; g.fillRect(0, 0, w, h); });
  box('hair', (w, h) => { g.fillStyle = down(h, [0, '#8d8894'], [1, '#d8d2dc']); g.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { g.fillStyle = i % 2 ? 'rgba(30,24,40,.35)' : 'rgba(255,255,255,.3)'; g.fillRect(R() * w, 0, 1 + R() * 1.5, h); } });
  return done();
}
// one pose for each of his attacks, wind-up (W) and strike (A). two: both hands on the staff; span: where along it the other one is
const N = base({ two: 0, span: -0.3, has: 1 }), rest = { R: G([0.5, -0.84, 0.2], [0.36, -0.2, 0.9], [0.1, 0.99, 0.05], undefined, 1), L: A([0.4, -0.9, 0.05], [0.25, -0.9, 0.35], [0.2, -0.95, 0.2], [-1, 0, 0.1], 0.35) };
const POSES = {
  idle: N({ ...rest, neck: [0.05, 0.1, -0.05], hip: 0.2 }),
  swingW: N({ ...rest, R: G([0.75, -0.1, -0.6], [0.3, 0.7, 0.2], [0.55, 0.8, -0.2], undefined, 1), two: 1, back: [-0.05, -0.5, 0.05], neck: [0, 0.4, 0], hip: 0.3, shut: 0.2 }), swingA: N({ ...rest, R: G([0.4, -0.6, 0.7], [-0.1, -0.15, 0.98], [0.9, 0.2, 0.35], undefined, 1), two: 1, back: [0.1, 0.4, 0], neck: [0, -0.3, 0], shut: 0.05, wild: 1, hip: -0.3 }),
  castW: N({ ...rest, L: A([0.7, -0.3, 0.6], [0.3, 0.8, 0.5], [0.2, 0.9, 0.35], [0, -0.2, 0.9], 0.3), rise: 0.1 }), castA: N({ ...rest, R: G([0.6, 0.5, 0.4], [0.3, 0.9, 0.3], [0.2, 0.95, 0.2], undefined, 1), L: A([0.9, 0.1, 0.4], [0.85, 0.3, 0.4], [0.85, 0.35, 0.35], [0, -0.3, 0.9], 0.15), rise: 0.15, shut: 0.05, wild: 1 }),
  daz: N({ ...rest, R: G([0.35, -0.75, 0.5], [-0.25, 0.1, 0.95], [0.1, 0.99, 0.05], undefined, 1), two: 1, span: -0.2, back: [0.35, 0.1, 0.15], neck: [0.25, 0, 0.1], rise: -0.2, legs: 0.5, shut: 0.5 }), reel: N({ ...rest, back: [-0.25, 0.2, 0.1], neck: [-0.1, 0.2, 0.1], wild: 0.5 }),
};
// (the long one, a beam: from A, where it begins, to B, where it ends)
POSES.turnW = POSES.castW; POSES.turnA = POSES.swingW; POSES.turnB = POSES.swingA;
function dressed(male) { return ({ vrm, body, rest: R, U, map, look }) => {
  const T = stage({ vrm, body, rest: R, U, map, look, uv: uvOf(AT) }), { K, S, B } = T, SK = skull(male ? 0.9 : 0.86), big = male ? 1.06 : 1;
  sash(K, R, { cords: [[0.5, 0.004, GOLD, 3]], gem: 0xffc23a }); knot(K, R); collar(K, R, [[0, 0xd8cfc0, 0.02, 0], [0.006, GOLD, 0.02, 3], [0.008, INK, 0.06, 0]], { wide: male ? 0.06 : 0.05 }); cuffs(K, { line: 0x2a2654, big }); if (!male) claws(K);
  K.bone('staff'); K.add(tube([[0, -1.05, 0], [0, 0, 0], [0, 1.05, 0]], () => 0.011, 8, 8), 'staff', { color: INK, kind: 3 }); for (const y of [-1.05, -0.5, 0.5, 1.05]) K.add(new THREE.TorusGeometry(0.013, 0.003, 6, 12).rotateX(PI / 2), 'staff', { color: GOLD, kind: 3, m: at(0, y, 0) }); K.add(plate([[-0.03, 0], [0, -0.06], [0.03, 0], [0, 0.16]], 0.006), 'staff', { color: GOLD, kind: 3, m: at(0, 1.12, 0) });
  const inner = S.add(61, 12, { of: 'under', closed: true, flip: true }), outer = S.add(81, 18, { of: 'robe', flip: true }), edge = hems(S, [outer], 0xe0b058), arms = sleeves(S), locks = hair(S, SK); locks.long({ len: 0.7, hime: !male }); T.finish();
  return { bones: B, update(s, go, P) {
    T.sync(); const e = { t: s.t, d: min(0.05, s.d), T, go, back: -min(0.5, s.v * 0.045), grow: 1 + s.W * 0.12, lean: P.lean }, w = R.round(R.waist.y - 0.05).x - 0.12; // (w: how much broader than the girl these numbers are for)
    T.hands(); T.hold('staff', 'R');
    skirt(inner, { whole: true, r0: -0.008, hip: 0.13 + w, hem: 0.2, side: 0.2, ahead: 0.165, train: 0.12, folds: 14, deep: 0.011, ph: 1.1, a0: () => -PI, a1: () => PI }, e); skirt(outer, { r0: 0.008, hip: 0.152 + w, hem: 0.18, side: 0.32, ahead: 0.25, train: 0.7, folds: 9, deep: 0.03, ph: 2.2, a0: (v) => -0.1 + 0.6 * v, a1: (v) => PI * 2 - 0.2 * v, lift: 0.2 }, e);
    edge.update(T); arms.update(e); locks.update(e); S.put();
  }, dispose() { T.dispose(); } };
}; }
export default (file) => { const male = MEN.includes(file); return {
  vrm: file, big: male ? 5.6 : 4, glow: 0xffc23a, carve: carving(male ? { narrow: 0.03, low: 0.03, smirk: 0 } : {}), stature: male ? { head: 0.9, shoulder: 1.04, drop: 0.006 } : {}, paint, dress: dressed(male),
  pose: poser({ wrap: 1, poses: POSES, shape: { melee: 'swing', circle: 'cast', ring: 'cast', cross: 'cast', hands: 'cast', donut: 'cast', beam: 'turn', summon: 'cast', collapse: 'cast' } }), lights: [[3, '', 0, 1.75, -0.35, 0.3]], lightColor: 0xffc23a,
}; };
