// HOW THE CHEST MOVES, in numbers, by the game's own code: how far its tip travels against the ribs (mm, up-down and sideways),
// how far the bone turns (degrees), how fast it swings (Hz) and how long it takes to settle after a stop (s). On any page:
// await (await import('/scripts/creator-lab/bounce.js')).bounce('himari', { fps: 60, size: 2.2 }) (size: the file's stiffness, 3.4 = A, 3 = B, 2.7 = C, 2.4 = D, 2.2 = E)
import { join } from './swing.js';
import { softTune } from '/src/render/chars/softBody.js';
export async function bounce(id, { fps = 60, size, part = 'Bust', acts = [['run', 5], ['sprint', 8]] } = {}) {
  const { VrmChar, CHARACTERS } = await join(), c = await VrmChar.load(CHARACTERS.find((x) => x.id === id || x.id === 'mk-' + id)), J = c.spring.joints.filter((j) => j.bone.name.includes(part)), out = {};
  if (!J.length) { c.dispose(); return 'none'; }
  const soft = c.spring.soft.filter((b) => b.bone.name.includes(part)); if (size !== undefined) for (const b of soft) b.tune = softTune(b.bone.name, size);
  const b1 = J.find((j) => /_L_\w+1$/.test(j.bone.name)).bone, b2 = J.find((j) => /_L_\w+2$/.test(j.bone.name))?.bone || b1.children[0], ribs = b1.parent, V = b1.position.constructor, q0 = b1.quaternion.clone(), at = () => { c.root.updateMatrixWorld(true); return ribs.worldToLocal(b2.getWorldPosition(new V())); }, r0 = at(), dt = 1 / fps;
  const go = (clip, v, secs, skip = 1.5) => { c.play(clip, { fade: .2 }); const y = [], x = []; let hi = 0; for (let t = 0; t < secs; t += dt) { c.root.position.z += v * dt; c.update(dt); if (t < skip) continue; const p = at(); y.push((p.y - r0.y) * 1000); x.push((p.x - r0.x) * 1000); hi = Math.max(hi, b1.quaternion.angleTo(q0) * 57.3); } return { y, x, hi }; };
  const span = (a) => +(Math.max(...a) - Math.min(...a)).toFixed(1), hz = (a) => { const m = a.reduce((s, q) => s + q, 0) / a.length; let n = 0; for (let i = 1; i < a.length; i++) if ((a[i] - m) * (a[i - 1] - m) < 0) n++; return +(n / 2 / (a.length * dt)).toFixed(1); };
  const say = (g) => `up ${span(g.y)} side ${span(g.x)} mm, ${g.hi.toFixed(0)} deg, ${hz(g.y)} Hz`; go('idle', 0, 2); out.stand = say(go('idle', 0, 3, 0));
  for (const [k, v] of acts) out[k] = say(go(k, v, 5));
  // the stop, by itself: knocked aside standing still, and timed until it stays within 5% of the knock
  go('idle', 0, 3); const base = at().y; for (const b of soft) b.p[1] -= .02; let last = 0, top = 0; const w = []; for (let t = 0; t < 3; t += dt) { c.update(dt); const e = Math.abs(at().y - base) * 1000; top = Math.max(top, e); w.push(e); } w.forEach((e, i) => { if (e > top * .05 + .15) last = (i + 1) * dt; }); out.settles = last.toFixed(2) + ' s'; c.dispose(); return out;
}
