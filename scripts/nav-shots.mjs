// The navigation table's pictures of places that have no loading picture of their own (public/scenes/nav, ui/navPics.js), taken
// in the running game:   node scripts/nav-shots.mjs <port> <id,id> [out folder]     (needs `npm run dev`)
import fs from 'node:fs'; import path from 'node:path'; import sharp from 'sharp'; import { chrome } from './creator-lab/chrome.mjs';
const [port, ids, out = 'public/scenes/nav'] = process.argv.slice(2), zz = (ms) => new Promise((k) => setTimeout(k, ms)); fs.mkdirSync(out, { recursive: true });
const base = (id) => `(() => { const s = __app.state; s.bases['${id}'] ||= JSON.parse(JSON.stringify(s.bases.earth)); __app.teleport('${id}'); return 1; })()`;
const HOW = {
  shibuya: [[`__app.shipView.earthDrop('act', 'tokyo-walk', true); 1`, 38000]],
  waves: [[`(() => { const v = __app.shipView; v.go(v.sim); v.startMech(); return 1; })()`, 9000]],
  track: [[`__app.shipView.testDrive(); 1`, 11000]],
  moon: [[base('moon'), 6000], [`__app.setMode('surface'); 1`, 9000]],
  mars: [[base('mars'), 6000], [`__app.setMode('surface'); 1`, 9000]],
  deep: [[`__app.setMode('map'); document.querySelector('[data-act="mapView"][data-arg="galaxy"]').click(); 1`, 9000]],
  alien: [[`__app.setMode('map'); document.querySelector('[data-act="mapView"][data-arg="galaxy"]').click(); 1`, 9000]], // (a far arm of the same galaxy)
  titan: [[base('titan'), 6000], [`__app.setMode('surface'); 1`, 9000]],
};
const CROP = { deep: [300, 130, 860, 540], alien: [1230, 560, 860, 540] }; // (the middle of it: x, y, w, h)
const c = await chrome({ port: +port });
try {
  for (const id of ids.split(',')) {
    const p = await c.page('http://localhost:5173/?notitle', { w: id === 'alien' ? 2560 : 1280, h: id === 'alien' ? 1600 : 800, before: `localStorage.setItem('openspace_quality','high');` });
    await p.until('!!(window.__app?.shipView?.pets && window.__app.shipView.char?.root && window.__app.shipView.ctrl)', 30000);
    await p.run('for (const b of document.querySelectorAll("button")) if (/ENGAGE|^skip/i.test(b.textContent.trim())) b.click(); 1'); await zz(1200);
    for (const [js, ms] of HOW[id]) { await p.run(js); await zz(ms); }
    await p.run(`document.head.append(Object.assign(document.createElement('style'), { textContent: '#ui, #ui *, #hud *, body *:not(canvas):not(:has(canvas)) { visibility: hidden !important }' })); 1`); await zz(400);
    const raw = path.join(out, `${id}.jpg`); await p.shot(raw, 98); const K = CROP[id], J = K ? await sharp(fs.readFileSync(raw)).extract({ left: K[0], top: K[1], width: K[2], height: K[3] }).toBuffer() : fs.readFileSync(raw); fs.rmSync(raw);
    await sharp(J).resize(960).webp({ quality: 80 }).toFile(path.join(out, `${id}.webp`)); await sharp(J).resize(320).webp({ quality: 74 }).toFile(path.join(out, `${id}-s.webp`)); console.log(id, 'ok', (p.log || []).slice(-1).join('').slice(0, 200)); await p.cdp('Page.close').catch(() => {});
  }
} finally { await c.close(); }
