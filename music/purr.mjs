// THE CATS' PURR, cut from one real recording (public/audio/CREDITS.txt), with Node and ffmpeg.
//   node music/purr.mjs <0436.mp3>   writes public/audio/sfx/purr.mp3. The lulls it prints are where BREATHS in src/audio/garden.js come from
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SR = 44100, FROM = 4.5, TO = 10.05, out = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
if (!process.argv[2]) { console.error('node music/purr.mjs <0436.mp3>'); process.exit(1); }
// (rumble and room hiss off; the body of it, under 300 Hz, is lost on small speakers, so its flutter round 1 kHz comes up a little; the hard beats are held back)
const af = `atrim=${FROM}:${TO},asetpts=PTS-STARTPTS,highpass=f=28,afftdn=nr=8:nf=-52,lowpass=f=6500,equalizer=f=1000:t=q:w=0.8:g=5,acompressor=threshold=0.12:ratio=3:attack=2:release=60,loudnorm=I=-19:TP=-2:LRA=9,aresample=${SR},afade=t=in:d=0.04,afade=t=out:st=${(TO - FROM - 0.15).toFixed(2)}:d=0.15`;
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', process.argv[2], '-af', af, '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '80k', out('public/audio/sfx/purr.mp3')]);
// how loud it is, 50 times a second: the lulls between the breaths
const b = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', out('public/audio/sfx/purr.mp3'), '-f', 'f32le', '-'], { maxBuffer: 1e8 }), x = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), H = SR / 50, W = Math.round(SR * 0.1), env = [];
for (let i = 0; i + W < x.length; i += H) env.push(Math.sqrt(x.subarray(i, i + W).reduce((a, v) => a + v * v, 0) / W));
const lulls = []; for (let i = 8; i < env.length - 8; i++) if (env[i] === Math.min(...env.slice(i - 8, i + 9))) lulls.push([+(i / 50 + 0.05).toFixed(2), +env[i].toFixed(3)]);
console.log('seconds', (x.length / SR).toFixed(2), 'loudest', x.reduce((a, v) => Math.max(a, Math.abs(v)), 0).toFixed(2), 'lulls', JSON.stringify(lulls)); console.log(env.filter((_, i) => i % 5 === 0).map((v) => v.toFixed(2)).join(' '));
console.log(fs.statSync(out('public/audio/sfx/purr.mp3')).size, 'bytes');
