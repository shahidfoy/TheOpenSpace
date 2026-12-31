// A RAMP'S SOLID FOOT. A raised road comes down to the street on fill between two walls: osmWorker.js draws its sides down
// to the ground where it stands low, by the heights it has on flat ground. On the real ground, or where a surveyed tunnel
// begins, the road is then laid lower, or higher, than that: east of Shibuya's Roppongi-dori crossing the way up to the
// viaduct was a thin sheet you could drive in under. So once every height is settled: under a deck with less than LOW of
// headroom the edges go down to the ground after all.
const SLAB = 0.9, LOW = 2.6, FOOT = 0.42; // m: the deck's depth (osmWorker.js); how low a deck is a ramp; how far under the ground the foot goes

// rd: a tile's roads, pos: its points, laid. Moves the feet; returns which points (1) are of a deck on such a foot, or null
export function* fillRamps(rd, pos, ground) {
  const drop = rd.drop, lines = (rd.lines || []).filter((L) => L.v0 != null).sort((a, b) => a.v0 - b.v0), n = pos.length / 3;
  if (!drop) return null;
  let out = null, work = 0;
  for (let l = 0; l < lines.length; l++) {
    const L = lines[l]; if (!L.riseY || L.over || /rail|transit|path|track/.test(L.cls)) continue; // (over: a street's bridge across a cutting or a canal)
    let top = 0; for (const v of L.riseY) if (v > top) top = v;
    if (top < 0.5) continue;
    const end = lines[l + 1]?.v0 ?? n;
    for (let i = L.v0; i < end; i++) {
      if ((++work & 1023) === 0) yield;
      const y = i * 3 + 1;
      if (Math.abs(drop[i] - SLAB) < 1e-3) { const g = ground(pos[y - 1], pos[y + 1]), h = pos[y] - g; if (h > -SLAB && h < LOW) pos[y] = Math.min(pos[y], g - FOOT); }
      else if (rd.kind[i] < 3.5 && rd.rise?.[i] > 0.3) { const h = pos[y] - ground(pos[y - 1], pos[y + 1]); if (h > 0.6 && h < LOW + SLAB) (out ||= new Uint8Array(n))[i] = 1; }
    }
  }
  return out;
}
