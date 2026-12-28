// THE RECORDED SOUNDS: two strips of real recordings (public/audio/sfx/, made by music/sfx.py), cut up here into buffers.
//   const bank = await loadBank(ctx);   bank.engines.car.on[i] / bank.loops.skid / bank.shots.crash[i] → { buf, at?, len, rpm? }
import MAP from './bank.json';
import { lateBy } from './click.js';

const files = {};
// ask for the strips ahead of time (before there is sound to decode them with)
export const fetchStrips = () => { for (const f of ['engine', 'sfx']) files[f] ||= fetch(`/audio/sfx/${f}.mp3`).then((r) => { if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.arrayBuffer(); }).catch((e) => { delete files[f]; throw e; }); return files; };

export async function loadBank(ctx) {
  const F = fetchStrips(), [E, S] = await Promise.all([F.engine, F.sfx].map((p) => p.then((b) => ctx.decodeAudioData(b.slice(0)))));
  const cutter = (B) => {
    const d = B.getChannelData(0), r = B.sampleRate, late = lateBy(d, r);
    return (s) => {
      const a = Math.round((s.at + late) * r), n = Math.round(s.len * r), buf = ctx.createBuffer(1, n, r);
      buf.getChannelData(0).set(d.subarray(a, a + n)); return { ...s, buf };
    };
  };
  const e = cutter(E), s = cutter(S), each = (o, f) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(v)]));
  return { engines: each(MAP.engines, (v) => each(v, (L) => L.map(e))), loops: each(MAP.loops, s), shots: each(MAP.shots, (L) => L.map(s)) };
}
