import { gustAt, DIR } from '../wind.js';
// The air a character stands in: the very gusts that lean the trees over and lift the leaves and paper off the street (wind.js), so hair and cloth stream the way everything round you goes. The live weather says how hard. It never quite drops.
const REST = 1.4, SHARE = 0.42, MOST = 7; // m/s: on a still day; how much of the wind over the roofs gets down here; the most

// out: { x, z } written in place (scene x east, z south). t: the trees' clock (s); at: where they stand
export function breezeAt(out, t, wx = null, shelter = 1, at = null) {
  const wind = Number.isFinite(wx?.wind) ? wx.wind : 3, extra = Math.max(0, (Number.isFinite(wx?.gust) ? wx.gust : wind * 1.5) - wind);
  const g = gustAt(at?.x || 0, at?.z || 0, t), flutter = 0.10 * Math.sin(t * 3.7) + 0.06 * Math.sin(t * 6.1 + 1);
  const v = Math.min(MOST, REST + SHARE * wind * (0.35 + 1.1 * g) + SHARE * (extra + 2) * g * g) * (1 + flutter) * shelter;
  const a = 0.16 * Math.sin(t * 0.31) + 0.10 * Math.sin(t * 1.27 + 0.6), c = Math.cos(a), s = Math.sin(a); // (and it wanders a little)
  out.x = (DIR[0] * c - DIR[1] * s) * v; out.z = (DIR[0] * s + DIR[1] * c) * v;
  return out;
}
