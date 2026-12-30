// THE RECORDED SOUNDS: three strips of real recordings (public/audio/sfx/, made by music/sfx.py and music/more.mjs), cut up here into buffers.
//   const bank = await loadBank(ctx);   bank.engines.car.on[i] / bank.loops.skid / bank.shots.crash[i] → { buf, at?, len, rpm? }
import MAP from './bank.json';
import MORE from './more.json';
import { lateBy } from './click.js';

const files = {};
// ask for the strips ahead of time (before there is sound to decode them with)
export const fetchStrips = () => { for (const f of ['engine', 'sfx', 'more']) files[f] ||= fetch(`/audio/sfx/${f}.mp3`).then((r) => { if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.arrayBuffer(); }).catch((e) => { delete files[f]; throw e; }); return files; };

export async function loadBank(ctx) {
  // (one strip after the other, and nothing of either kept but the pieces: both at once took 60 MB for a moment, on a phone in the middle of loading a city)
  const F = fetchStrips(), wait = [F.engine, F.sfx, F.more]; for (const p of wait) p.catch(() => {});
  const strip = async (f, p) => { const b = await p; delete files[f]; return cutter(await ctx.decodeAudioData(b)); };
  const cutter = (B) => {
    const d = B.getChannelData(0), r = B.sampleRate, late = lateBy(d, r);
    return (s) => {
      const a = Math.round((s.at + late) * r), n = Math.round(s.len * r), buf = ctx.createBuffer(1, n, r);
      buf.getChannelData(0).set(d.subarray(a, a + n)); return { ...s, buf };
    };
  };
  const each = (o, f) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(v)]));
  const engines = await strip('engine', wait[0]).then((e) => each(MAP.engines, (v) => each(v, (L) => L.map(e)))), s = await strip('sfx', wait[1]);
  const m = await strip('more', wait[2]).catch((e) => { console.warn('bells and helicopter not loaded:', e); return null; }), of = (M, c) => (c ? { loops: each(M.loops, c), shots: each(M.shots, (L) => L.map(c)) } : {}), a = of(MAP, s), b = of(MORE, m);
  return { engines, loops: { ...a.loops, ...b.loops }, shots: { ...a.shots, ...b.shots } };
}
