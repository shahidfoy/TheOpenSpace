// node scripts/duel-lab/film.mjs <out.mp4> <cls>:<who>:<play>:<cam>:<from>-<to>:<speed>:<what it says> …      a film of plays (lab.js), 1280x720, 60 a second. PORT
// cam: three, side, front, back or x,y,z from the chest; speed: 1, or 0.25 for slow
import { spawn } from 'node:child_process'; import { chrome } from '../creator-lab/chrome.mjs';
const [, , out, ...L] = process.argv, c = await chrome({ port: +(process.env.PORT || 9690) }), FPS = 60, ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', FPS, '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-crf', '19', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
try {
  for (const s of L) {
    const [cls, who, play, cam, span, speed, ...say] = s.split(':'), [a, b] = span.split('-').map(Number), v = +speed, text = say.join(':');
    const p = await c.page(`http://localhost:5173/scripts/duel-lab/?cls=${cls}&who=${who}&play=${play}&cam=${cam}&film=1&w=1280&h=720`, { w: 1280, h: 720 }); await p.until('window.done', 60000);
    await p.run(`(() => { const o = document.createElement('canvas'); o.width = 1280; o.height = 720; const g = o.getContext('2d'), R = document.querySelector('canvas'); window.pic = (t) => { frame(t * 1000, 1000); g.drawImage(R, 0, 0, 1280, 720); g.fillStyle = 'rgba(14,13,26,.72)'; g.fillRect(0, 634, 1280, 58); g.fillStyle = '#ff6a2b'; g.fillRect(0, 634, 8, 58); g.font = '600 25px sans-serif'; g.fillStyle = '#fff'; g.fillText(${JSON.stringify(text)}, 34, 672); return o.toDataURL('image/jpeg', .93).slice(23); }; })()`);
    const n = Math.round((b - a) / v * FPS); for (let i = 0; i < n; i += 10) { const T = []; for (let k = i; k < Math.min(n, i + 10); k++) T.push(a + k / FPS * v); for (const d of await p.run(`${JSON.stringify(T)}.map(pic)`)) if (!ff.stdin.write(Buffer.from(d, 'base64'))) await new Promise((k) => ff.stdin.once('drain', k)); }
    console.log(cls, play, n, p.log.slice(0, 2).join(' ')); await p.cdp('Page.navigate', { url: 'about:blank' });
  }
} catch (e) { console.log('FAILED', String(e).slice(0, 600)); }
ff.stdin.end(); await new Promise((k) => ff.on('close', k)); await c.close(); process.exit(0);
