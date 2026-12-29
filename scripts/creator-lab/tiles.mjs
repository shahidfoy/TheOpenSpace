// The tiles as they ship: art-src/made/t-*.jpg (tiles.js) → public/characters/creator/tiles/*.webp. Needs ffmpeg. node scripts/creator-lab/tiles.mjs [name part]
import fs from 'node:fs'; import { execFile } from 'node:child_process'; import { promisify } from 'node:util';
const run = promisify(execFile), from = 'art-src/made/', to = 'public/characters/creator/tiles/', l = fs.readdirSync(from).filter((f) => /^t-.*\.jpg$/.test(f) && f.includes(process.argv[2] || '')); fs.mkdirSync(to, { recursive: true });
await Promise.all([0, 1, 2, 3, 4, 5].map(async () => { while (l.length) { const f = l.pop(); await run('ffmpeg', ['-y', '-loglevel', 'error', '-i', from + f, '-vf', 'scale=224:224:flags=lanczos', '-c:v', 'libwebp', '-quality', '80', to + f.slice(2, -4) + '.webp']); } }));
const done = fs.readdirSync(to); console.log(done.length, 'tiles,', Math.round(done.reduce((a, f) => a + fs.statSync(to + f).size, 0) / 1024), 'KB');
