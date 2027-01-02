// The Mythics cards as NFTs, with the dev server up: nft/mythics/<id>.mp4 and .jpg, plain, and <id>_holo.*, holographic. They are not
// part of the game's build: scripts/card-nfts.mjs gives them to Tamamo, once.
// With them, for the game: public/cards/mythics/<id>-hs.webp, where a card's foil shines while it moves.
// (ffmpeg, and python3 with opencv-python-headless.)
//   node scripts/card-lab/nft.mjs [id,id] [http://localhost:5173] [port]
import sharp from 'sharp'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync, spawn } from 'node:child_process'; import { chrome } from '../creator-lab/chrome.mjs';
const [, , only = '', at = 'http://localhost:5173', port = 9711] = process.argv, OUT = 'nft/mythics/', F = 120, N = 720; fs.mkdirSync(OUT, { recursive: true });
const c = await chrome({ port: +port });
try {
  const p = await c.page(`${at}/scripts/card-lab/nft.html`, { w: N, h: N }); await p.until('window.ready'); const ids = only ? only.split(',') : await p.run('IDS');
  for (const id of ids) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'card-')); execFileSync('ffmpeg', ['-loglevel', 'error', '-i', `public/cards/mythics/${id}.mp4`, '-q:v', '2', `${tmp}/%03d.jpg`]); execFileSync('python3', ['scripts/card-lab/nft-masks.py', `public/cards/mythics/${id}-h.webp`, `public/cards/mythics/${id}.mp4`, tmp, ...(id === 'moon' ? ['light'] : [])]); await sharp(`${tmp}/sheet.png`).webp({ quality: 50, alphaQuality: 45, effort: 6 }).toFile(`public/cards/mythics/${id}-hs.webp`);
    const pic = (i, as) => `data:image/${as === 'jpg' ? 'jpeg' : as};base64,${fs.readFileSync(`${tmp}/${String(i + 1).padStart(3, '0')}.${as}`, 'base64')}`;
    for (const holo of [false, true]) {
      const to = `${OUT}${id}${holo ? '_holo' : ''}`; await p.run(`deal('${id}', ${holo})`);
      const f = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', '30', '-i', '-', '-vf', 'scale=in_range=pc:out_range=tv:out_color_matrix=bt709', '-c:v', 'libx264', '-preset', 'slow', '-crf', '23', '-maxrate', '3M', '-bufsize', '6M', '-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-movflags', '+faststart', '-an', `${to}.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] }), done = new Promise((ok, no) => f.on('close', (n) => (n ? no(new Error(`ffmpeg ${n}`)) : ok())));
      for (let i = 0; i < F; i++) {
        await p.run(`moment(${i / F}, '${pic(i, 'jpg')}', '${holo ? pic(i, 'png') : ''}')`);
        const b = Buffer.from((await p.cdp('Page.captureScreenshot', { format: 'jpeg', quality: 94 })).data, 'base64'); if (!i) fs.writeFileSync(`${to}.jpg`, b); if (!f.stdin.write(b)) await new Promise((r) => f.stdin.once('drain', r));
      }
      f.stdin.end(); await done; console.log(to, Math.round(fs.statSync(`${to}.mp4`).size / 1024), 'KB');
    }
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  if (p.log.length) console.log(p.log.slice(0, 4).join('\n'));
} finally { await c.close(); }
