// MORE SOUND EFFECTS, cut from real recordings like those of sfx.py, but with nothing except Node and ffmpeg.
//   node music/more.mjs <folder with the downloads, each named by its number>   writes public/audio/sfx/more.mp3 and src/audio/more.json
// The strip is laid out as sfx.py's are: a click at 0.05 s, and a loop has some of itself repeated on both sides.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SR = 44100, PAD = 0.06, GAP = 0.03, from = process.argv[2], S = (s) => Math.round(s * SR), kept = {};
if (!from) { console.error('node music/more.mjs <folder with the downloads>'); process.exit(1); }
const out = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const load = (id) => { if (kept[id]) return kept[id]; const b = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', `${from}/${id}.mp3`, '-ac', '1', '-ar', `${SR}`, '-f', 'f32le', '-'], { maxBuffer: 1e9 }); return (kept[id] = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))); };
const rms = (x) => Math.sqrt(x.reduce((a, v) => a + v * v, 0) / x.length), peak = (x) => x.reduce((a, v) => Math.max(a, Math.abs(v)), 0);

// a piece of a recording, its ends faded; as loud as `to` over its first `over` s, its peaks rounded off
function shot(id, at, len, { rise = 0.003, fall = 0.03, to = 0.22, over = 0.15, curve = 1 } = {}) {
  const x = load(id).slice(S(at), S(at + len)), n = x.length, g = to / rms(x.subarray(0, S(over)));
  return x.map((v, i) => { const y = v * g * Math.min(1, i / S(rise)) * Math.min(1, (n - i) / S(fall)) ** curve; return Math.tanh(y / 0.9) * 0.9; });
}
// a loop: its end melts into what came before its start
function loop(id, at, len, melt, to = 0.16) {
  const d = load(id), a = S(at), n = S(len), m = S(melt), x = d.slice(a, a + n);
  for (let i = 0; i < m; i++) { const k = (i / m) * Math.PI / 2; x[n - m + i] = d[a + n - m + i] * Math.cos(k) + d[a - m + i] * Math.sin(k); }
  const g = to / rms(x); return x.map((v) => Math.tanh((v * g) / 0.9) * 0.9);
}

const loops = { heli: loop(385926, 1.2, 10, 1) };
const shots = {
  // two tones in turn, as at a Japanese crossing; a bell struck by a hammer, for everywhere else (one stroke a piece: audio.js keeps the beat)
  crossJp: [0.01, 0.511].map((t) => shot(650317, t, 0.5)),
  crossBell: [5.436, 5.819, 6.204, 7.347, 8.112, 8.497].map((t) => shot(457125, t - 0.003, 0.405)),
  doors: [shot(434085, 0.04, 2, { fall: 0.5 })],
  // (the recording stops in the middle of its last note: that dies away here)
  notice: [shot(720565, 0, 1.16, { fall: 0.46, curve: 2, to: 0.2, over: 1 })],
};

const y = [new Float32Array(S(0.05)), new Float32Array([0.9, -0.9, 0.9, -0.9]), new Float32Array(S(0.2) - 4)], r = (v, k) => +v.toFixed(k); let n = y.reduce((a, p) => a + p.length, 0);
const add = (x, round) => {
  const p = round ? S(PAD) : 0, at = (n + p) / SR, w = round ? [x.slice(-p), x, x.slice(0, p)] : [x];
  for (const q of [...w, new Float32Array(S(GAP))]) { y.push(q); n += q.length; } return { len: r(x.length / SR, 6), at: r(at, 6) };
};
const map = { loops: {}, shots: {} };
for (const [k, x] of Object.entries(loops)) map.loops[k] = add(x, true);
for (const [k, L] of Object.entries(shots)) map.shots[k] = L.map((x) => add(x));
const all = new Float32Array(n); let at = 0; for (const p of y) { all.set(p, at); at += p.length; }
execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'f32le', '-ar', `${SR}`, '-ac', '1', '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '112k', out('public/audio/sfx/more.mp3')], { input: Buffer.from(all.buffer) });
fs.writeFileSync(out('src/audio/more.json'), JSON.stringify(map));
console.log(`${(n / SR).toFixed(1)} s, peak ${peak(all).toFixed(2)}, ${(fs.statSync(out('public/audio/sfx/more.mp3')).size / 1e3).toFixed(0)} KB`);
