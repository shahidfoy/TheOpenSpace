// The logo's files in the game (public/logo): node docs/tamamo-page/src/game.mjs
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import sharp from 'sharp'; import { icon, logoSvg } from './logo.mjs';
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../../public/logo'); fs.mkdirSync(out, { recursive: true });
const svg = logoSvg('orbitO', 1600), [, , vw, vh] = svg.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number), { info } = await sharp(Buffer.from(svg)).trim().toBuffer({ resolveWithObject: true }), k = vw / 1600; // (no empty border)
const box = [-info.trimOffsetLeft * k, -info.trimOffsetTop * k, info.width * k, info.height * k].map((x) => +x.toFixed(1)), slim = (s) => s.replace(/<defs>[\s\S]*?<\/defs>/, '').replace(/\n\s*/g, '');
fs.writeFileSync(path.join(out, 'title.svg'), slim(svg).replace(/ width="\d+" height="\d+" viewBox="[^"]+"/, ` viewBox="${box.join(' ')}" width="${Math.round(box[2] * 4)}" height="${Math.round(box[3] * 4)}"`));
const big = Buffer.from(icon('orbitO', 1024)); for (const [n, s] of [['icon-48', 48], ['icon-192', 192]]) await sharp(big).resize(s).png({ compressionLevel: 9, palette: s > 100 }).toFile(path.join(out, `${n}.png`));
console.log(box, vh, fs.readdirSync(out).map((f) => `${f} ${fs.statSync(path.join(out, f)).size}`));
