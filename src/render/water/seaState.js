// THE STATE OF THE SEA: which waves are running, from the live wave model and the live wind.
//
// Three families of waves, each a handful of single waves (components) round its own height, period and direction:
//   swell    the long waves from far-off storms (the wave model's primary and secondary swell)
//   wind     the sea the wind is raising here (the wave model's wind waves, or worked out from the wind)
//   inland   what the wind raises on a lake or river, short and low: limited by the stretch of open water
//            it blows over (the fetch)
// The same numbers move the drawn surface (waterShaders.js) and float the boats and swimmers (surfaceOf below), so
// what you see is what holds you. Nothing here needs three.js.

export const G = 9.81;
const TAU = Math.PI * 2, D2R = Math.PI / 180;
export const N_SWELL = 7, N_WIND = 5, N_INLAND = 4, NW = N_SWELL + N_WIND + N_INLAND;
export const N_DETAIL = 28;
export const FIELD = 320;   // cells a side of the field worker's grid (waterField.js)
const DEPTH = 18;           // the depth the open waves feel (m): the coasts you see are shelves, not the deep ocean
export const FETCH_MAX = 8000; // m, the longest stretch of open water the field worker measures (waterField.js)
// the beach under the surf (m deep at the water's edge, and per metre out), as the waves feel it
export const BED0 = 0.35, BED = 0.026;

export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const fin = (v) => (Number.isFinite(v) ? v : 0);

// the wave number (rad/m) of a wave of angular frequency w over water h deep: w² = g k tanh(k h)
export function waveNumber(w, h = DEPTH) {
  let k = (w * w) / G;
  if (k * h < 3) k = Math.max(k, w / Math.sqrt(G * h));
  for (let i = 0; i < 12; i++) {
    const t = Math.tanh(k * h), f = G * k * t - w * w, d = G * t + G * k * h * (1 - t * t);
    k = Math.max(1e-4, k - f / d);
  }
  return k;
}
// what a wind U (m/s) raises over a fetch F (m): significant height (m) and peak period (s) (JONSWAP growth curves)
export function windSea(U, F) {
  if (U < 0.5) return { h: 0, t: 1 };
  const x = (G * F) / (U * U);
  return { h: Math.min(0.21, 0.0016 * Math.sqrt(x)) * U * U / G, t: Math.min(7.35, 0.286 * Math.cbrt(x)) * U / G };
}
// the share of the open sea that is white with breaking crests in a wind U (Monahan & O'Muircheartaigh 1980)
export const whitecaps = (U) => Math.min(0.3, 3.84e-6 * Math.pow(Math.max(0, U), 3.41));

// The sea now: { swell: [{ h, t, from }], wind: { h, t, from }, hs, tp, from, U, windFrom, sst, live }
//   marine: the live wave model's numbers (liveWeather.js sampleSea) or null (offline, or no sea there)
export function seaState(marine, U = 5, windFrom = 250) {
  const grown = windSea(U, 80000);
  let swell, wind;
  if (marine) {
    swell = marine.swell.filter((s) => s.h > 0.02 && s.t > 1);
    wind = marine.wind?.h > 0.02 ? marine.wind : { h: 0, t: 2, from: windFrom };
    // (the wave model is hours coarse: a breeze that got up since still ruffles the sea)
    const least = Math.min(0.35, grown.h * 0.35);
    if (wind.h < least) wind = { h: least, t: Math.max(2.2, grown.t * 0.7), from: windFrom };
  } else {
    swell = [{ h: 0.45, t: 8, from: windFrom + 25 }];
    wind = { h: grown.h, t: Math.max(2, grown.t), from: windFrom };
  }
  const hs = marine?.h > 0 ? marine.h : Math.hypot(wind.h, ...swell.map((s) => s.h));
  const top = [wind, ...swell].reduce((a, b) => (b.h > a.h ? b : a));
  return { swell, wind, hs, tp: marine?.t > 0 ? marine.t : top.t, from: marine?.from ?? top.from, U, windFrom, sst: marine?.sst ?? null, live: !!marine };
}

// scene direction (x east, z south) a wave from compass bearing `from` travels toward
export const toward = (from) => { const a = (from + 180) * D2R; return [Math.sin(a), -Math.cos(a)]; };

// the single waves of each family: [period, turn (deg), height share, phase]
const SWELL1 = [[0.86, -9, 0.42, 0.4], [0.95, 5, 0.6, 2.1], [1.05, -3, 0.56, 4.4], [1.17, 12, 0.38, 5.6]];
const SWELL2 = [[0.88, 8, 0.52, 1.3], [1.02, -6, 0.68, 3.7], [1.16, 14, 0.52, 0.2]];
const WINDS = [[0.62, -40, 0.32, 2.9], [0.76, 24, 0.42, 5.1], [0.9, -12, 0.54, 0.9], [1.03, 9, 0.52, 3.3], [1.12, -22, 0.4, 1.9]];
const INLAND = [[0.66, -34, 0.38, 0.7], [0.84, 21, 0.52, 4.2], [1.0, -8, 0.6, 2.4], [1.14, 13, 0.46, 5.9]];

export class Waves {
  constructor() {
    this.k = new Float64Array(NW); this.w = new Float64Array(NW); this.a = new Float64Array(NW); this.p0 = new Float64Array(NW);
    this.dx = new Float64Array(NW); this.dz = new Float64Array(NW); this.qa = new Float64Array(NW);
    this.ph = new Float64Array(NW); // each wave's phase at the scene's origin, this frame
    this.kx = new Float64Array(NW); this.kz = new Float64Array(NW);
    this.surf = { H: 0, w: 0.8, C: 1, ph: 0 };
    // the surf's lines aren't straight: slow bends along the shore, and sets of higher and lower waves
    this.bend = [[0.021, 0.013, 0.5], [-0.034, 0.041, 0.3], [0.083, -0.062, 0.2], [0.012, -0.017, 1]].map(([x, z, s]) => ({ x, z, s, ph: 0 }));
    this.gain = 1;
    this.setState(seaState(null));
  }
  setState(s) {
    this.state = s;
    const put = (i0, list, h, t, from, k0 = 0) => list.forEach(([ft, turn, share, ph], n) => {
      const i = i0 + n, T = Math.max(1.1, (t || 1) * ft), w = TAU / T, k = Math.max(waveNumber(w), k0);
      const [dx, dz] = toward((from || 0) + turn);
      // (the shares' squares add to about 1: together the waves carry the significant height, 4 σ)
      this.a[i] = 0.3535 * (h || 0) * share; this.k[i] = k; this.w[i] = w; this.p0[i] = ph;
      this.dx[i] = dx; this.dz[i] = dz; this.kx[i] = dx * k; this.kz[i] = dz * k;
    });
    const [s1, s2] = [...s.swell].sort((a, b) => b.h - a.h);
    put(0, SWELL1, s1?.h, s1?.t, s1?.from);
    put(4, SWELL2, s2?.h, s2?.t, s2?.from);
    put(N_SWELL, WINDS, s.wind.h, s.wind.t, s.wind.from);
    const lake = windSea(s.U, FETCH_MAX);
    put(N_SWELL + N_WIND, INLAND, lake.h, Math.max(1.4, lake.t), s.windFrom);
    // no wave steeper than water stands (a wave breaks at a height of 1/7 of its length), and the crests sharpened as
    // far as they go without folding over
    for (const [i0, i1] of [[0, N_SWELL + N_WIND], [N_SWELL + N_WIND, NW]]) {
      let st = 0;
      for (let i = i0; i < i1; i++) { this.a[i] = Math.min(this.a[i], 0.2 / this.k[i]); st += this.a[i] * this.k[i]; }
      const q = Math.min(1, 0.8 / Math.max(1e-6, st));
      for (let i = i0; i < i1; i++) this.qa[i] = this.a[i] * q;
    }
    // how the crests' steepness spreads (for the whitecaps), and the slopes' variance (for the glitter far out)
    let sj = 0, vs = 0;
    for (let i = 0; i < N_SWELL + N_WIND; i++) { sj += (this.qa[i] * this.k[i]) ** 2 / 2; vs += (this.a[i] * this.k[i]) ** 2 / 2; }
    this.crestS = Math.sqrt(sj); this.slopeVar = vs;
    // the surf: the whole sea's height, on its main period
    this.surf.H = Math.min(4, s.hs); this.surf.w = TAU / clamp(s.tp || 6, 3.5, 14);
    this.surf.C = (2 * this.surf.w) / (BED * Math.sqrt(G));
  }
  // t seconds, and the scene origin's place in the world (m): the phases, wrapped in double precision
  tick(t, ox, oz) {
    for (let i = 0; i < NW; i++) this.ph[i] = (this.kx[i] * ox + this.kz[i] * oz - this.w[i] * t + this.p0[i]) % TAU;
    this.surf.ph = (this.surf.w * t) % TAU;
    this.bend.forEach((b, n) => { b.ph = (b.x * ox + b.z * oz + (n === 3 ? t * 0.05 : 0)) % TAU; });
  }

  // how much of each family runs at a spot: m shore distance, swell exposure, root of the wind's fetch (both 0..1),
  // sea and inland shares. → out.s swell, out.w wind sea, out.i inland, out.H the surf's height, out.W its width
  shares(d, expo, fetch, sea, inland, out) {
    const H = this.surf.H * expo * sea * this.gain, W = surfWidth(H);
    const open = (0.2 + 0.8 * smooth(0.4 * W, 2.2 * W, d)) * smooth(1, 10, d) * this.gain;
    out.s = sea * expo * open; out.w = sea * fetch * open;
    out.i = inland * fetch * smooth(1, 8, d) * this.gain;
    out.H = H; out.W = W;
    return out;
  }

  // the open water at scene point (x, z) for those shares; spc: the drawn mesh's spacing there (waves too short for
  // it are left out, as drawn). → out: h height, gx, gz slope
  open(x, z, sh, spc, out) {
    let px = x, pz = z, h = 0, gx = 0, gz = 0, J = 1;
    const S = sh.s, Wd = sh.w, I = sh.i;
    if (S + Wd + I < 0.003) { out.h = out.gx = out.gz = 0; return out; }
    // (the crests lean together sideways as well as up: find the bit of water that has moved to (x, z))
    for (let it = 0; it < 3; it++) {
      let ox = 0, oz = 0; h = 0; gx = 0; gz = 0; J = 1;
      const last = it === 2;
      for (let i = 0; i < NW; i++) {
        let g = i < N_SWELL ? S : i < N_SWELL + N_WIND ? Wd : I;
        if (g < 0.002 || this.a[i] < 0.001) continue;
        const k = this.k[i];
        g *= 1 - smooth(0.16, 0.4, (spc * k) / TAU);
        if (g <= 0) continue;
        const th = this.kx[i] * px + this.kz[i] * pz + this.ph[i], s = Math.sin(th);
        ox -= this.dx[i] * this.qa[i] * g * s; oz -= this.dz[i] * this.qa[i] * g * s;
        if (last) {
          const c = Math.cos(th);
          h += this.a[i] * g * c; gx -= this.a[i] * g * this.kx[i] * s; gz -= this.a[i] * g * this.kz[i] * s;
          J -= this.qa[i] * g * k * c;
        }
      }
      if (!last) { px = x - ox; pz = z - oz; }
    }
    J = Math.max(0.35, J);
    out.h = h; out.gx = gx / J; out.gz = gz / J;
    return out;
  }

  // the surf at (x, z), d metres off the shore: height, and out.foam how white it is there. As waterShaders.js surfAt
  breaker(x, z, d, H, W, out) {
    out.foam = 0; out.front = 0;
    if (H < 0.04 || d > 125) return 0;
    const B = this.bend, s = (b) => Math.sin(b.x * x + b.z * z + b.ph);
    const bend = s(B[0]) * 0.5 + s(B[1]) * 0.3 + s(B[2]) * 0.2, set = 0.66 + 0.34 * s(B[3]) * s(B[1]);
    W *= 0.7 + 0.45 * set; // (a bigger wave breaks further out: the line is never one ribbon)
    let q = (this.surf.C * Math.sqrt(BED0 + BED * d) + this.surf.ph + 1.3 * bend) / TAU;
    q -= Math.floor(q);
    const br = 1 - smooth(0.75 * W, 1.25 * W, d), r = 0.42 + (0.14 - 0.42) * br;
    const P = q < r ? smooth(0, r, q) : Math.pow(1 - (q - r) / (1 - r), 1.6);
    const env = (1 - smooth(1.05 * W, 1.5 * W, d)) * Math.sqrt(smooth(0, 0.75 * W, d));
    const b = Math.max(0, q - r);
    out.foam = br * (q > r * 0.45 ? 0.62 * Math.exp(-b * 11) + 0.5 * Math.exp(-b * 1.9) : 0) * smooth(0.1, 0.35, H * set);
    out.front = br * (q < r ? P : 0);
    return H * set * env * (P - 0.25);
  }
}
export const surfWidth = (H) => clamp(8 + 34 * H, 9, 84);

// ---------------------------------------------------------------- the small waves, drawn only
// A square of water `tile` metres wide that repeats without a seam: N_DETAIL waves whose lengths divide the square, spread
// round the wind, together as rough as a sea is in it (the slopes' variance: Cox & Munk 1954, from the sun's glitter).
// → { n: [[nx, nz, w, phase, slope]], tile }
export function detailWaves(tile, long, short, variance, windFrom, seed) {
  let s = seed;
  const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const [bx, bz] = toward(windFrom), out = [];
  for (let i = 0; i < N_DETAIL; i++) {
    const len = long * Math.pow(short / long, (i + R() * 0.8) / N_DETAIL), m = tile / len;
    // round the wind, more loosely the shorter the wave
    const a = (R() + R() + R() - 1.5) * (1.1 + 1.0 * (i / N_DETAIL)), c = Math.cos(a), n = Math.sin(a);
    let nx = Math.round((bx * c - bz * n) * m), nz = Math.round((bx * n + bz * c) * m);
    if (!nx && !nz) nx = 1;
    const k = (Math.hypot(nx, nz) * TAU) / tile;
    // (surface tension quickens the shortest ripples)
    out.push([nx, nz, Math.sqrt(G * k + 7.4e-5 * k * k * k), R() * TAU, 0.6 + 0.8 * R()]);
  }
  const e = out.reduce((a, o) => a + o[4] * o[4] / 2, 0), f = Math.sqrt(variance / e);
  for (const o of out) o[4] *= f;
  return { n: out, tile };
}
export const seaVariance = (U) => 0.003 + 0.00512 * clamp(U, 0.6, 18);

// how deep it is d metres from the shore, before its floor (earthWater.js at): a beach you wade out from; but a canal, a
// river in town, a dock or a pool has an upright side, and you float from its very edge. (All of them went down like the
// beach, 11 cm a metre: nothing under some 18 m across was ever deep enough to swim in, and off a quay you stood stuck at
// the foot of its wall.) 1.6 m: enough for the tallest of you to float
export const shelf = (kind, d) => (kind === 'pool' ? 1.6 + d * 0.1 : kind === 'inland' ? 1.6 + d * 0.4 : 0.35 + d * 0.19);
