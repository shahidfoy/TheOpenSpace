// node scripts/duel-lab/aimplay.mjs <out folder> [mission]   the Duelist's pistol in a real mission, with real keys and buttons: R, hold right, click left.
// DIST=<a built folder> (see ../mission-lab/play.mjs). Says what the game thinks at each step, and leaves a picture of it
import fs from 'node:fs'; import { play } from '../mission-lab/play.mjs';
const [, , out, mission = 'shibuya-breach'] = process.argv; fs.mkdirSync(out, { recursive: true });
await play(out, mission, async ({ p, run, wait }) => {
  await wait(5000);
  const mouse = (type, button, buttons) => p.cdp('Input.dispatchMouseEvent', { type, x: 640, y: 300, button, buttons, clickCount: 1 });
  const key = async (code, k) => { for (const type of ['keyDown', 'keyUp']) await p.cdp('Input.dispatchKeyEvent', { type, code, key: k, windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0) }); };
  const say = async (n) => { const b = await p.cdp('Page.captureScreenshot', { format: 'jpeg', quality: 88 }); fs.writeFileSync(`${out}/${n}.jpg`, Buffer.from(b.data, 'base64'));
    console.log(n, await run(`(() => { const w = __app.earthView.walk, S = w.sword, K = S.kit; return JSON.stringify({ cls: S.cls.id, held: S.held, ammo: K.ammo, aimed: !!K.scoped, ads: +(w.gunView?.adsK || 0).toFixed(2), on: S.aimOn, act: S.act?.kind || null, fov: +__app.earthView.camera.fov.toFixed(1), hits: K.used?.gunHit, body: w.ch.root.visible, foes: __app.earthView.fight?.targets(w.ctrl, 90).filter((t) => t.alive).length }); })()`)); };
  await say('1-sword'); await key('KeyR', 'r'); await wait(700); await say('2-pistol');
  await mouse('mousePressed', 'right', 2); await wait(900); await say('3-aimed');
  // (the crosshair on the nearest foe)
  await run(`(() => { const w = __app.earthView.walk, P = w.ctrl, T = __app.earthView.fight.targets(P, 90).filter((t) => t.alive).sort((a, b) => a.pos.distanceTo(P.pos) - b.pos.distanceTo(P.pos))[0]; if (!T) return; window.__T = T; window.__tr = setInterval(() => { const t = window.__T, dx = t.pos.x - P.pos.x, dz = t.pos.z - P.pos.z, dy = t.pos.y + (t.height || 1.7) * 0.6 - P.pos.y - P.H * 0.92; w.camYaw = Math.atan2(-dx, -dz); const c = __app.earthView.camera, f = c.getWorldDirection(new c.position.constructor()); w.camPitch += Math.asin(f.y) - Math.atan2(dy, Math.hypot(dx, dz)); }, 16); })()`);
  await wait(900); await say('4-on-target');
  for (let i = 0; i < 4; i++) { await mouse('mousePressed', 'left', 3); await wait(90); if (i === 1) await say('5-firing'); await mouse('mouseReleased', 'left', 2); await wait(220); }
  await say('6-after'); await run('clearInterval(window.__tr);1'); await mouse('mouseReleased', 'right', 0); await wait(700); await say('7-let-go');
  await key('KeyR', 'r'); await wait(500); await mouse('mousePressed', 'right', 2); await wait(500); await say('8-sword-blocks'); await mouse('mouseReleased', 'right', 0);
});
