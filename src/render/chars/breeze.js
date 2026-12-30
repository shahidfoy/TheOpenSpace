// The air a character stands in: the live weather's wind, brought down to the street and made of gusts, so hair and cloth
// stir when nobody moves. It never quite drops: even on a still day there is a breath of air between the buildings.
const D2R = Math.PI / 180;
const REST = 1.5, SHARE = 0.42, MOST = 6.5; // m/s: on a still day; how much of the wind over the roofs gets down here; the most

// out: { x, z } written in place (scene x east, z south). wx: the weather here ({ wind, windFrom, gust }) or null. t in s
export function breezeAt(out, t, wx = null, shelter = 1) {
  const wind = Number.isFinite(wx?.wind) ? wx.wind : 3, from = (Number.isFinite(wx?.windFrom) ? wx.windFrom : 250) * D2R;
  const extra = Math.max(0, (Number.isFinite(wx?.gust) ? wx.gust : wind * 1.5) - wind);
  // two slow swells that seldom meet, and a quick flutter on top: a gust gathers, passes and leaves a lull
  const swell = 0.5 + 0.5 * Math.sin(t * 0.43 + 1.3 * Math.sin(t * 0.17)), puff = Math.max(0, Math.sin(t * 0.91 + 2) * Math.sin(t * 0.23)) ** 2;
  const flutter = 0.12 * Math.sin(t * 3.7) + 0.08 * Math.sin(t * 6.1 + 1);
  const v = Math.min(MOST, REST + SHARE * wind * (0.45 + 0.75 * swell) + SHARE * (extra + 2) * puff) * (1 + flutter) * shelter;
  const a = from + 0.38 * Math.sin(t * 0.31) + 0.16 * Math.sin(t * 1.27 + 0.6); // (and it wanders about its quarter)
  out.x = -Math.sin(a) * v; out.z = Math.cos(a) * v;
  return out;
}
