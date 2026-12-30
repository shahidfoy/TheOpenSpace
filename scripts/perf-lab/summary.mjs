// what a run came to: over the whole of it, and for each stretch of so many seconds (a city still filling in is slower at first)
export function summary(frames, stretch = 10) {
  const of = (L) => {
    if (L.length < 2) return { fps: 0 };
    const at = (k, q) => { const v = L.map((f) => f[k]).sort((a, b) => a - b); return +v[Math.min(v.length - 1, Math.floor(v.length * q))].toFixed(1); };
    const gaps = L.slice(1).map((f, i) => ({ gap: f.now - L[i].now }));
    return { fps: +((L.length - 1) / (L.at(-1).now - L[0].now) * 1000).toFixed(1), busy: [at('busy', 0.5), at('busy', 0.95), at('busy', 0.99)], build: at('build', 0.5), late: gaps.filter((g) => g.gap > 25).length, stops: gaps.filter((g) => g.gap > 100).length };
  };
  const out = of(frames), t0 = frames[0]?.now ?? 0, by = [];
  for (const f of frames) (by[Math.floor((f.now - t0) / (stretch * 1000))] ||= []).push(f);
  return { ...out, each: [...by].filter((L) => L?.length > 9).map((L) => { const s = of(L); return `${s.fps}/${s.busy[0]}`; }) };
}
