// WALKING THE GARDEN'S RAMPS, STAIRS AND BRIDGES with the real controller: up and down each, walking and sprinting, straight and
// leaning on the rail, at 60 and at 30 frames a second. Never in the air, never a jolt, never over the rail.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { registerHooks } from 'node:module';
import * as G from '../src/render/eden/grounds.js';

// (the controller makes sounds; there are none here)
registerHooks({ load: (u, c, next) => u.endsWith('/audio/audio.js') ? { format: 'module', shortCircuit: true, source: 'export const audio = { play() {} };' } : next(u, c) });
const { Parkour } = await import('../src/render/chars/parkour.js');

const boxes = G.columns().map((b) => ({ min: new THREE.Vector3(...b.slice(0, 3)), max: new THREE.Vector3(...b.slice(3)), kind: 'solid', slope: b.slope, rail: b.rail }));
const ch = () => ({ height: 1.7, root: new THREE.Group(), actions: {}, mixer: {}, play() {}, scrub() {}, update() {} });
const ring = (r, a0, a1) => (t) => [r, a0 + (a1 - a0) * t], spoke = (a, r0, r1) => (t) => [r0 + (r1 - r0) * t, a];
// (the ramps end at a railing: the way off is to the side, on to the terrace)
const off = (a0, a1) => (t) => (t < 0.85 ? [25.8, a0 + (a1 - a0) * t / 0.85] : [25.8 + (t - 0.85) / 0.15 * 2.6, a1]);
const S = G.STAIRS, W = [
  ['ramp to the terrace, port', off(127, 161.6), 0, 6.2], ['ramp to the terrace, bow', off(286, 251.4), 0, 6.2], ['the way up the trunk', ring(4.35, -49, 199), 1, 7.7],
  ...S.map((s, i) => [`stairs ${i}`, i ? (t) => (t < 0.25 ? [26.4 - t * 13.6, s.top - 2.5] : [23, s.top - 2.5 + (s.foot - s.top + 1.5) * (t - 0.25) / 0.75]) : ring(23, s.top + 3, s.foot - 1), 0, -4]), ['steps up the rock', ring(8.65, G.CLIMB.a0 - 3, G.CLIMB.a1 - 2), -4, 1],
  ['bridge to the tree', spoke(110, 7.2, 25), 1, 0], ['over the lagoon', spoke(257.5, 17, 9.4), -4, -4], ...G.RIVERS.map((q, i) => { const d = G.DECKS['river' + i]; return [`over the ${q.name}`, ring((d.r0 + d.r1) / 2, d.a0 - 2, d.a1 + 2), -4, -4]; }),
];
let bad = [];
for (const [name, way, ya, yb] of W) for (const back of [false, true]) for (const fps of [60, 30]) for (const boost of [false, true]) for (const lean of [0, 0.35]) {
  const P = new Parkour(ch()); P.animate = () => {}; const f = (t) => way(back ? 1 - t : t), start = G.at(...f(0.02)); let t = 0.02, air = 0, jolt = 0, vault = 0, n = 0, still = 0, worst = 0;
  P.spawn(new THREE.Vector3(start[0], (back ? yb : ya) + 0.3, start[1]), 0); const ctx = { boxes, camYaw: 0, killY: -20, spawn: { pos: P.pos.clone(), yaw: 0 }, slope: G.slopeAt };
  for (let i = 0; i < 20; i++) P.update(1 / fps, { move: { x: 0, y: 0 } }, ctx);
  for (; t < 0.97 && n < fps * 25; n++) {
    // (make for a place a metre on; lean: also into the rail)
    let to = G.at(...f(Math.min(1, t + 0.05))); for (let k = 0; k < 40; k++) { const h = G.at(...f(t)); if (Math.hypot(h[0] - P.pos.x, h[1] - P.pos.z) > 1.1) break; t += 0.004; if (t >= 1) break; } to = G.at(...f(Math.min(1, t)));
    let x = to[0] - P.pos.x, z = to[1] - P.pos.z; const l = Math.hypot(x, z) || 1; x /= l; z /= l; if (lean && n % fps < fps * 0.4) [x, z] = [x + z * lean * 2, z - x * lean * 2];
    const y0 = P.pos.y, X = P.pos.x, Z = P.pos.z; P.update(1 / fps, { move: { x, y: -z }, boost }, ctx); const go = Math.hypot(P.pos.x - X, P.pos.z - Z);
    if (!P.grounded) air++; if (P.state === 'mantle' || P.state === 'climb') vault++; const j = Math.abs(P.pos.y - y0) - go * 0.75; if (j > 0.045) { jolt++; if (process.env.WHERE) console.log(name, back, fps, boost, lean, 'jolt', j.toFixed(2), 'y', y0.toFixed(2), P.pos.y.toFixed(2), G.polar(P.pos.x, P.pos.z).map((q) => q.toFixed(1)).join()); } worst = Math.max(worst, j); if (go * fps < 2.5) still++;
  }
  const side = name.startsWith('stairs'); // (on to and off a stair from the side is a step or two at once)
  if (air > (side ? fps * 0.25 : 0) || jolt > (side ? 3 : 0) || worst > 0.3 || vault || still > fps * 0.4 || t < 0.97) bad.push(`${name}${back ? ' (back)' : ''} ${fps}fps${boost ? ' sprint' : ''}${lean ? ' leaning' : ''}: air ${air} jolts ${jolt} (${worst.toFixed(2)}) vaults ${vault} slow ${still} of ${n} frames, got ${(t * 100).toFixed(0)}%`);
}
assert.ok(!bad.length, `${bad.length} walks went wrong:\n` + bad.slice(0, 24).join('\n'));
console.log('edenRamps: ok');
