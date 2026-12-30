// THE START MENU'S PICTURES, taken from its own live scene (src/ui/titleLive.js), so the still and the scene that comes up behind
// it are the same view: the view itself with nobody in it, and everybody who can stand there cut out of it (public/scenes).
//   npm run dev, then: node scripts/title-shots.mjs wide|tall [part/parts] [who,who] [out folder]        (who: view for nobody, only the view itself)
import fs from 'node:fs'; import sharp from 'sharp'; import { chrome } from './creator-lab/chrome.mjs';
const [shape = 'wide', part = '1/1', only = '', out = 'public/scenes'] = process.argv.slice(2), tall = shape === 'tall', [pi, pn] = part.split('/').map(Number);
const [W, H, w, h] = tall ? [828, 1794, 414, 897] : [1920, 1080, 1920, 1080], sfx = tall ? '-p' : '';
const AT = 1798676003310; // (the moment of it: Eden over blue sea and white cloud)
const c = await chrome({ port: 9340 + pi + (tall ? 20 : 0) }), zz = (ms) => new Promise((k) => setTimeout(k, ms));
fs.mkdirSync(`${out}/me`, { recursive: true });
try {
  const p = await c.page('http://localhost:5173/', { w, h, dpr: W / w, before: `{ const n = Date.now.bind(Date), o = ${AT} - n(); Date.now = () => n() + o; } ` + "localStorage.setItem('openspace_quality','ultra'); localStorage.setItem('openspace_char2','emo');" });
  const mod = (k) => `import(performance.getEntriesByType('resource').map((r) => r.name).find((n) => n.includes('${k}')))`;
  if (!await p.until('!!document.querySelector("#title.live")', 60000)) throw new Error('the live scene never came up');
  const { ME, me } = await p.run(`(async () => { const T = window.T = (await ${mod('ui/titleScreen.js')}).title, S = await ${mod('ui/scenes.js')}, THREE = window.TH = await ${mod('deps/three.js')}, v = window.v = __app.shipView, L = T.live;
    document.head.append(Object.assign(document.createElement('style'), { textContent: 'body *:not(canvas):not(:has(canvas)) { visibility: hidden !important; } canvas { visibility: visible !important; }' }));
    L.still = true; const up = v.update.bind(v), lu = L.update.bind(L); window.stop = false; v.update = (dt, i) => up(window.stop ? 0 : dt, i); L.update = (dt) => { if (!window.stop) lu(dt); if (v.sword?.stance) v.sword.stance.next = 1e9; };
    // how much of each point of the picture is them: they alone, on nothing
    window.mask = () => { const R = __app.renderer, s = v.scene, q = R.getDrawingBufferSize(new TH.Vector2()), rt = new TH.WebGLRenderTarget(q.x, q.y, { samples: 4 }), was = [], bg = s.background, own = new Set(); v.char.root.traverse((o) => own.add(o));
      s.traverse((o) => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && !own.has(o)) { was.push([o, o.layers.mask]); o.layers.mask = 0; } }); s.background = null; const cc = R.getClearColor(new TH.Color()), ca = R.getClearAlpha(); R.setClearColor(0, 0); R.setRenderTarget(rt); R.clear(); R.render(s, v.camera);
      const px = new Uint8Array(q.x * q.y * 4); R.readRenderTargetPixels(rt, 0, 0, q.x, q.y, px); R.setRenderTarget(null); R.setClearColor(cc, ca); s.background = bg; for (const [o, m] of was) o.layers.mask = m; rt.dispose();
      let t = ''; for (let i = 3; i < px.length; i += 4 * 8192) { const a = []; for (let k = i; k < Math.min(px.length, i + 4 * 8192); k += 4) a.push(px[k]); t += String.fromCharCode(...a); } return [q.x, q.y, btoa(t)]; };
    return { ME: S.ME, me: S.FRAME['${shape}'].me }; })()`);
  const all = Object.entries(ME).flatMap(([id, L]) => L.map((f) => [id, f])).filter(([id], i) => (only ? only.split(',').includes(id) || (only === 'view' && i === 0) : i % pn === pi - 1));
  const box = { left: Math.round(me[0] * W), top: Math.round(me[1] * H), width: Math.round(me[2] * W), height: Math.round(me[3] * H) };
  const grab = async () => Buffer.from((await p.cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64');
  for (const [i, [id, fit]] of all.entries()) {
    await p.run(`(async () => { stop = false; v.look('${id}').outfit = '${fit}'; await v.ensureChar('${id}'); v.char.root.visible = true; return 1; })()`); await zz(2600);
    await p.run('stop = true; 1'); await zz(250); const a = await grab(), [mw, mh, m64] = await p.run('mask()');
    await p.run('v.char.root.traverse((o) => { o.userData.lm = o.layers.mask; o.layers.mask = 0; }); 1'); await zz(250); const b = await grab(); await p.run('v.char.root.traverse((o) => { o.layers.mask = o.userData.lm; }); 1');
    if (i === 0 && (pi === 1 || only)) await sharp(b).resize(W, H).webp({ quality: 84 }).toFile(`${out}/title-eden${sfx}.webp`);
    if (only === 'view') break;
    const M = await sharp(Buffer.from(m64, 'base64'), { raw: { width: mw, height: mh, channels: 1 } }).flip().resize(W, H).extract(box).extractChannel(0).raw().toBuffer();
    const [A, B] = await Promise.all([a, b].map((q) => sharp(q).resize(W, H).extract(box).removeAlpha().raw().toBuffer())), o = Buffer.alloc(box.width * box.height * 4); let edge = 0;
    for (let k = 0; k < M.length; k++) {
      // (and what they change about them: their shadow on the floor, the light round their edges)
      const d = Math.max(Math.abs(A[k * 3] - B[k * 3]), Math.abs(A[k * 3 + 1] - B[k * 3 + 1]), Math.abs(A[k * 3 + 2] - B[k * 3 + 2])), x = k % box.width, y = Math.floor(k / box.width), rim = Math.min(1, x / 24, (box.width - 1 - x) / 24, y / 24, (box.height - 1 - y) / 12), al = Math.max(M[k], Math.min(255, Math.max(0, d - 12) * 14) * rim * (y > box.height * 0.5 ? 1 : 0));
      if ((x === 0 || x === box.width - 1 || y === 0) && M[k] > 40) edge++; o[k * 4] = A[k * 3]; o[k * 4 + 1] = A[k * 3 + 1]; o[k * 4 + 2] = A[k * 3 + 2]; o[k * 4 + 3] = al;
    }
    await sharp(o, { raw: { width: box.width, height: box.height, channels: 4 } }).webp({ quality: 82, alphaQuality: 88 }).toFile(`${out}/me/${id}-${fit}${sfx}.webp`); console.log(id, fit, edge ? `cut off at its frame (${edge})` : 'ok');
  }
} finally { await c.close(); }
