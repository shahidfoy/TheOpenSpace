// The mission board's pictures: the one behind the tear, in its own street, and you before it.
//   node scripts/mission-lab/heroes.mjs <folder> <mission id> [angle …]     angles round it in degrees: a picture from each
// (npm run build first. HIDE=1 leaves you out of it; TALL=1 for an upright one)
import { play } from './play.mjs';
const [, , out, id, ...A] = process.argv, n = (process.env.NAME || id) + (process.env.TALL ? '-p' : ''); process.env.W ||= process.env.TALL ? '830' : '1600'; process.env.H ||= process.env.TALL ? '1794' : '900';
await play(out, id, async ({ run, snap, wait }) => {
  await run(`safe(); (() => { const el = __app.renderer.domElement; el.id = 'hero'; const s = document.createElement('style'); s.textContent = '* { visibility: hidden !important; } #hero { visibility: visible !important; }'; document.head.append(s); window.P0 = S.pressure; S.pressure = () => null; S.foes.forEach((f) => S.foes.delete(f.id)); if (R.squad) { R.squad.step = () => {}; setInterval(() => { for (const B of R.squad.list) if (B.m.ch) B.m.ch.root.visible = false; }, 30); } })(); 1`); // (your AI teammates stay out of it: they would fight)
  await run(`(() => { const c = S.map.core; goTo(c, 2, 16); return 1; })()`); await wait(3000);
  await run(`(() => { for (const f of [...S.foes.values()]) S.foes.delete(f.id); const b = window.B = P0.call(S, S.map.boss || S.map.god, 2, 30); b.x = S.map.core.x; b.z = S.map.core.z; b.st = 'chase'; b.t = 1; b.frozen = b.slowT = b.mark = 0; S.step = S.update = () => {}; return 1; })()`); await wait(6500); // (till its shaders are made)
  for (const a of A.length ? A : ['0', '120', '240']) {
    console.log(await run(`(() => { const a = ${+a} * Math.PI / 180, T = B.T, h = T.height + (T.hover || 0), d = ${process.env.D || 'Math.max(9, h * 1.35)'}, u = { x: Math.sin(a), z: Math.cos(a) }, r = { x: u.z, z: -u.x }; const at = { x: B.x + u.x * d, z: B.z + u.z * d }; R.place(at.x, at.z, Math.atan2(-u.x, -u.z)); R.P.yaw = Math.atan2(-u.x, -u.z);
      B.yaw = Math.atan2(u.x, u.z); const q = R.foes.get(B.id); if (q) { q.yaw = B.yaw; q.model.root.rotation.y = B.yaw; }
      const cam = __app.earthView.camera, g = R.floor(at.x, at.z), tall = innerWidth < innerHeight, back = tall ? 7.5 : 5.2, side = tall ? 0.6 : 2.4, V = cam.position.constructor;
      const pos = new V(at.x + u.x * back + r.x * side + R.off.x, g + 1.15, at.z + u.z * back + r.z * side + R.off.z), look = new V(B.x + R.off.x - r.x * ${process.env.SIDE || '(tall ? 0 : h * 0.42 + 1.5)'}, R.floor(B.x, B.z) + h * (tall ? 0.4 : 0.52), B.z + R.off.z - r.z * ${process.env.SIDE || '(tall ? 0 : h * 0.42 + 1.5)'});
      const G = __app.renderer; G._r ||= G.render; G.render = function (s, c) { if (c === cam) { cam.position.copy(pos); cam.fov = 58; cam.updateProjectionMatrix(); cam.lookAt(look); cam.updateMatrixWorld(true); } return G._r.call(this, s, c); };
      if (${!!process.env.HIDE}) __app.earthView.walk.ch.root.scale.setScalar(0.001); return JSON.stringify({ h, d, at: [at.x | 0, at.z | 0] }); })()`)); await wait(2200); await snap(`${n}-${a}`);
  }
});
