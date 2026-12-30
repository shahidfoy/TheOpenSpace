// THE GARDEN'S LAY OF THE LAND, in plain numbers and without three.js, so that the tests can walk it. A round sanctuary
// 64 m across under a dome. Four levels: the sunken floor with its lagoon and four rivers (y −4), the promenade the
// ship's corridors open on to (0), the terrace round the foot of the dome (6.2) and the deck round the great trunk (7.7).
// In the middle a massif of rock (1) carries the Tree of Life. Places are given as a distance from the middle and an
// angle in degrees: 0 is starboard (+x), 90 aft (+z), 180 port, 270 toward the bow.

import { UP, keepOff, rootTop } from './rootField.js';

export const C = [-51, -8], RW = 32;
export const Y = { floor: -4, prom: 0, crown: 1, terrace: 6.2, deck: 7.7, water: -4.18, bed: -4.62, low: -4.5, lowBed: -4.82 };
const D = Math.PI / 180;
export const at = (r, a) => [C[0] + r * Math.cos(a * D), C[1] + r * Math.sin(a * D)];
export const polar = (x, z) => { const u = x - C[0], v = z - C[1], a = Math.atan2(v, u) / D; return [Math.hypot(u, v), a < 0 ? a + 360 : a]; };
// the way round from b to a, −180 .. 180
export const turn = (a, b) => ((((a - b) % 360) + 540) % 360) - 180;
const bump = (d, w) => { const k = Math.min(1, Math.abs(d) / w); return (1 - k * k) ** 2; };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k;
// (how far round from a0 toward a1 a is, 0 .. 1; null outside. a1 may be more than a turn on, or less than a0)
const along = (a, a0, a1) => { const w = a1 - a0, d = (((a - a0) * Math.sign(w)) % 360 + 360) % 360; return d <= Math.abs(w) ? d / Math.abs(w) : null; };

// the ways in: from the atrium (along x at z 0) and to the quarters (along z at x −36)
export const DOORS = [{ a: 14.5, w: 6, h: 5 }, { a: 62, w: 6, h: 4.5 }];
export const doorway = (x, z) => (x > C[0] && Math.abs(z) < 3 ? 5 : z > C[1] && Math.abs(x + 36) < 3 && x > -39 ? 4.5 : 0);
export const RIBS = Array.from({ length: 16 }, (_, i) => 3.25 + i * 22.5);

// ---- the floor of the garden
export const BALCONY = { a0: -1.5, a1: 30, front: (a) => 21.2 - 1.6 * Math.cos((turn(a, 14.25) / 15.75) * Math.PI / 2) };
export const OBS = { at: at(22, 312), a: 312, r: 4.6 };
// (land: the landing before the first step, level with the promenade; the first stair starts from the overlook)
export const STAIRS = [[-2, -27], [76, 102, 69], [200, 226, 193.4]].map(([top, foot, land]) => ({ top, foot, land, r0: 21.5, r1: 24.5 }));
export const FALLS = [{ a: 345, w: 2.6 }, { a: 45, w: 2.9 }, { a: 150, w: 2.2 }, { a: 222, w: 2.4 }];
export const CLIMB = { a0: 262, a1: 330, r0: 7.6, r1: 9.7 }; // steps up the massif, from the lagoon bridge
export const POND = [-39, 7.3]; // (the koi pond's middle: pond.js)
export const GROVES = [{ a: 156, r: 21.2, w: 2.5 }, { a: 98, r: 15.6, w: 1.5 }, { a: 283, r: 21.6, w: 2.1 }, { a: 224, r: 15.4, w: 1.4 }, { a: 338, r: 20.2, w: 0.1 }, { a: 172, r: 14.9, w: 1.2 }];
export const RIVERS = [{ a: 32.5, name: 'Pishon', bend: 3 }, { a: 128, name: 'Gihon', bend: 7 }, { a: 188, name: 'Tigris', bend: -8 }, { a: 262, name: 'Euphrates', bend: 7 }];
export const riverAt = (q, r) => q.a + q.bend * Math.sin((r - 24.5) * 0.36);
const rimOf = (a) => 7.3 + 0.35 * Math.sin(a * D * 5 + 1) + 0.2 * Math.sin(a * D * 11) + (along(a, 326, 340) != null ? 2.2 : 0);
const footOf = (a) => 9.7 + 0.4 * Math.sin(a * D * 4 + 2) + 0.25 * Math.sin(a * D * 9) + (along(a, 252, 332) != null ? 0.6 : 0);
export const lagoon = (a) => 13.2 + 2.9 * bump(turn(a, 8), 42) + 0.45 * Math.sin(a * D * 3 + 0.5) + 0.25 * Math.sin(a * D * 7) - 1.15 * bump(turn(a, 54), 26) - 2.5 * bump(turn(a, 23.5), 13); // (the last: solid ground for a bridge's end)
export const pathAt = (a) => 18.2 - 4.35 * bump(turn(a, 52), 42);
// how far in from the bank a place is, in metres (less than 0: on land); river: which one it lies in, if any
export function wet(x, z) {
  const [r, a] = polar(x, z);
  if (r > 24.5 || r < 5) return { d: -9, river: -1, r, a };
  let d = lagoon(a) - r, river = -1;
  if (r > 11) RIVERS.forEach((q, i) => {
    const w = 1.35 + 0.75 * Math.max(0, (14.5 - r) / 3) + 0.55 * bump(r - 22.6, 2), e = w - Math.abs(turn(a, riverAt(q, r))) * D * r;
    if (e > d) { d = e; river = i; }
  });
  return { d, river, r, a };
}
const LOWER = 19.9; // where each river goes over its own little step
export const waterLevel = (r, river) => (river >= 0 && r > LOWER ? Y.low : Y.water);
export const RIVER_STEP = LOWER;

// the solid ground: rock, bank, river bed, stairs and promenade, one height for every place
export function ground(x, z) {
  const [r, a] = polar(x, z);
  if (r >= 24.5) return Y.prom;
  if (along(a, BALCONY.a0, BALCONY.a1) != null && r >= BALCONY.front(a)) return Y.prom;
  if (Math.hypot(x - OBS.at[0], z - OBS.at[1]) < OBS.r) return Y.prom;
  for (const s of STAIRS) if (r > s.r0) { if (s.land && along(a, s.land, s.top) != null) return Y.prom; const t = along(a, s.top, s.foot); if (t != null) return -0.2 * Math.ceil(t * 19.99); }
  // the massif
  const rim = rimOf(a), foot = footOf(a);
  if (r < rim) return Y.crown;
  if (r > CLIMB.r0 && r < CLIMB.r1) { const t = along(a, CLIMB.a0, CLIMB.a1); if (t != null) return mix(Y.floor, Y.crown, Math.ceil(t * 25) / 25); if (along(a, 253, CLIMB.a0) != null) return Y.floor; }
  if (r >= CLIMB.r1 && r < 10.8 && along(a, 253, CLIMB.a0) != null) return Y.floor;
  if (r < foot) return mix(Y.crown, Y.bed, ((r - rim) / (foot - rim)) ** 0.7);
  const w = wet(x, z);
  if (w.d > 0) { const low = w.river >= 0 && r > LOWER; return w.d < 0.4 ? (low ? -4.4 : -4.32) : low ? Y.lowBed : Y.bed; }
  for (const g of GROVES) { const [gx, gz] = at(g.r, g.a); if (Math.hypot(x - gx, z - gz) < g.w) return Y.floor + 0.4; }
  return Y.floor;
}

// how much of a path a place on the floor is, 0 .. 1
const spokeOf = (x, z, a, r0, r1, w) => { const c = Math.cos(a * D), s = Math.sin(a * D), u = x - C[0], v = z - C[1], l = u * c + v * s, t = Math.abs(v * c - u * s); return l > r0 && l < r1 ? Math.min(1, Math.max(0, (w - t) / 0.35)) : 0; };
export function pathness(x, z) {
  const [r, a] = polar(x, z);
  let k = Math.min(1, Math.max(0, (1.0 - Math.abs(r - pathAt(a))) / 0.35));
  for (const [q, r0, r1] of [[-29, 18, 24], [104, 18, 24], [228, 18, 24], [257.5, 16.4, 18], [10, 16, 18.4]]) k = Math.max(k, spokeOf(x, z, q, r0, r1, 1.0));
  return k;
}
// the garden's floor as it is drawn (waters.js) and as the feet feel it (slopeAt): the plan's height, softened, with banks that
// slope and ground that is not quite flat
const hum = (x, z) => 0.5 + 0.25 * Math.sin(x * 0.9 + 1) * Math.sin(z * 0.8) + 0.25 * Math.sin(x * 2.3 - z * 1.9);
export function level(x, z, w = wet(x, z)) {
  if (w.r < 10.4) return Math.min(ground(x, z), Y.floor);
  if (w.d > -0.35) { const low = w.river >= 0 && w.r > LOWER, deep = (low ? Y.lowBed : Y.bed) - 0.12, k = Math.min(1, (w.d + 0.35) / 1.0); return Y.floor + (deep - Y.floor) * (k * k * (3 - 2 * k)); }
  let y = Y.floor; for (const q of GROVES) { const [gx, gz] = at(q.r, q.a), d = Math.hypot(x - gx, z - gz); if (d < q.w + 0.5) y = Y.floor + 0.42 * Math.min(1, (q.w + 0.5 - d) / 0.9); }
  return y + 0.07 * hum(x, z) * Math.max(0, 1 - pathness(x, z) * 3) * Math.min(1, (-0.35 - w.d) / 0.4) * (y < Y.floor + 0.05 ? 1 : 0);
}
const lawn = (x, z, r) => r > 10.8 && r < 24.4 && ground(x, z) < -3.5;

// ---- the glass, which keeps you in, and the trough of earth along its foot. how far out the dome is at a height:
export const domeAt = (y) => { const k = clamp((y - Y.terrace + 0.1) / 27.6, 0, 1) ** (1 / 0.87); return 31.75 * Math.sqrt(1 - k * k) ** 0.87; };
export const TROUGH = { r: 30.45, lip: Y.terrace + 0.45, soil: Y.terrace + 0.34 };
// p: where the feet would be, h: how tall, from: where they were. Puts p back inside, and takes the speed that led out of v
export function within(p, v, h, from) {
  if (!onDeck(p.x, p.z, p.y, ...polar(p.x, p.z))) keepOff(p, v, from); // (the roots: rootField.js)
  const u = p.x - C[0], w = p.z - C[1], r = Math.hypot(u, w); if (p.y < Y.terrace - 0.3 || r > RW + 3 || r < 1) return false; // (under the terrace there are walls)
  let to = domeAt(p.y + h * 0.9) - 0.34; const r0 = Math.hypot(from.x - C[0], from.z - C[1]);
  if (r0 < TROUGH.r && p.y < TROUGH.lip - 0.02) to = Math.min(to, Math.max(r0, TROUGH.r - 0.36)); // (the trough's edge: you can hop over it, not walk through it)
  if (r <= to) return false;
  p.x = C[0] + (u / r) * to; p.z = C[1] + (w / r) * to; const out = (v.x * u + v.z * w) / r; if (out > 0) { v.x -= (out * u) / r; v.z -= (out * w) / r; } return true;
}

// ---- what hangs over it: bridges, ramps, the terrace, the deck. top(x, z, r, a) → height or null; t: how thick
const radial = (a0, r0, r1, half, y) => ({ a: a0, r0, r1, half, y, top: (x, z) => { const c = Math.cos(a0 * D), s = Math.sin(a0 * D), u = x - C[0], v = z - C[1], l = u * c + v * s; return l >= r0 && l <= r1 && Math.abs(v * c - u * s) <= half ? y((l - r0) / (r1 - r0)) : null; } });
const sector = (a0, a1, r0, r1, y) => ({ a0, a1, r0, r1, y, top: (x, z, r, a) => { if (r < r0 || r > r1) return null; const t = along(a, a0, a1); return t == null ? null : y(t); } });
export const DECKS = {
  crownBridge: { ...radial(110, 6.9, 25, 1.2, (t) => mix(Y.crown, Y.prom, t)), t: 0.35 },
  helix: { ...sector(-50, 200, 3.4, 5.3, (t) => mix(Y.crown, Y.deck, t)), t: 0.3 },
  deck: { ...sector(200, 410, 3.0, 7.2, () => Y.deck), t: 0.35 },
  terrace: { ...sector(0, 360, 27, RW, () => Y.terrace), t: 0.55 },
  rampA: { ...sector(128, 164, 24.6, 27, (t) => Y.terrace * Math.min(1, t * 36 / 32)), t: 0.4 },
  rampB: { ...sector(285, 249, 24.6, 27, (t) => Y.terrace * Math.min(1, t * 36 / 32)), t: 0.4 },
  lagoonBridge: { ...radial(257.5, 9.0, 17.2, 0.95, () => Y.floor + 0.07), t: 0.2 },
};
// (over the rivers: great flat stones, all but one, which is arched so that there is one to stand on and look down from)
export const ARCHED = 2;
RIVERS.forEach((q, i) => {
  const r = pathAt(q.a), a = riverAt(q, r), h = (2.3 / r) / D; // (over each river, where the path crosses it)
  DECKS['river' + i] = { ...sector(a - h, a + h, r - 0.95, r + 0.95, i === ARCHED ? (t) => Y.floor + 0.05 + 0.55 * Math.sin(t * Math.PI) : () => Y.floor + 0.06), t: 0.2 };
});
const DK = Object.values(DECKS), LEVEL = [DECKS.deck, DECKS.terrace], SLOPING = DK.filter((d) => !LEVEL.includes(d));

// is this place on the floor clear of the low bridges, by k metres?
export const offDeck = (x, z, k) => { const [r, a] = polar(x, z); return LOW.every((d) => { if (d.half) { const c = Math.cos(d.a * D), s = Math.sin(d.a * D), u = x - C[0], v = z - C[1], l = u * c + v * s; return l < d.r0 - k || l > d.r1 + k || Math.abs(v * c - u * s) > d.half + k; } const m = (d.a0 + d.a1) / 2; return r < d.r0 - k || r > d.r1 + k || Math.abs(turn(a, m)) * D * r > ((d.a1 - d.a0) / 2) * D * r + k; }); };
const LOW = Object.entries(DECKS).filter(([n]) => /^river|^lagoon/.test(n)).map(([, d]) => d);

// the slopes as the feet feel them: how high the ramp, bridge or stair within a step of height y is at a place, or null.
// (columns() has them in blocks, for whatever knows nothing but boxes; a walker given this glides over those: parkour.js)
const onStep = (r, a) => { for (const s of STAIRS) if (r > s.r0 && r < s.r1) { const t = along(a, s.top, s.foot); if (t != null) return -Math.min(4, 4 * t + 0.1 * Math.min(1, t * 20)); }
  if (r > CLIMB.r0 && r < CLIMB.r1) { const t = along(a, CLIMB.a0, CLIMB.a1); if (t != null) return mix(Y.floor, Y.crown, Math.min(1, t + 0.02 * Math.min(1, t * 25))); if (along(a, 253, CLIMB.a0) != null) return Y.floor; } if (r >= CLIMB.r1 && r < 10.8 && along(a, 253, CLIMB.a0) != null) return Y.floor; return null; };
const onDeck = (x, z, y, r, a) => SLOPING.some((d) => { const h = d.top(x, z, r, a); return h != null && Math.abs(h - y) < 0.5; });
export function slopeAt(x, z, y) {
  const wood = rootTop(x, z), up = wood != null && wood <= y + UP ? wood : null; if (Math.abs(x - C[0]) > RW || Math.abs(z - C[1]) > RW) return up;
  const [r, a] = polar(x, z); let best = onStep(r, a); if (best != null && best > y + 0.4) best = null;
  if (best == null && lawn(x, z, r)) { const h = level(x, z); if (h <= y + 0.5) best = h; }
  if (r > TROUGH.r && y > Y.terrace - 0.1) best = TROUGH.soil;
  for (const d of SLOPING) { const h = d.top(x, z, r, a); if (h != null && h <= y + 0.4 && (best == null || h > best)) best = h; }
  return up != null && (best == null || up > best) && !onDeck(x, z, y, r, a) ? up : best;
}

// ---- railings: lines of [x, y, z] along their foot
const arc = (r, a0, a1, y = () => 0, n = Math.max(2, Math.ceil(Math.abs(a1 - a0) * D * (typeof r === 'number' ? r : 21) / 0.6))) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, a = mix(a0, a1, t), [x, z] = at(typeof r === 'number' ? r : r(a), a); return [x, y(t), z]; });
const spoke = (a, r0, r1, y, side = 0) => { const n = Math.max(2, Math.ceil((r1 - r0) / 0.6)), nx = -Math.sin(a * D), nz = Math.cos(a * D); return Array.from({ length: n + 1 }, (_, i) => { const t = i / n, [x, z] = at(mix(r0, r1, t), a); return [x + nx * side, y(t), z + nz * side]; }); };
const flat = (y) => () => y;
export const RAILS = (() => {
  const L = [], add = (pts, kind = 'gold') => L.push({ pts, kind });
  for (const [a, b] of [[30, 69], [76, 107], [113, 193.4], [200, 302.5], [321.5, 354]]) add(arc(24.6, a, b));
  add([...arc((a) => BALCONY.front(a) + 0.08, BALCONY.a0 + 0.6, BALCONY.a1 - 0.2), ...spoke(BALCONY.a1 - 0.2, 21.4, 24.5, flat(0))]);
  { const pts = []; for (let i = 0; i <= 40; i++) { const t = (312 + 180 - 118 + i * 5.9) * D, x = OBS.at[0] + Math.cos(t) * (OBS.r - 0.1), z = OBS.at[1] + Math.sin(t) * (OBS.r - 0.1); if (polar(x, z)[0] < 24.6) pts.push([x, 0, z]); } add(pts); }
  for (const s of STAIRS) { const down = arc(s.r0 + 0.05, s.top, s.foot, (t) => -4 * t); add(s.land ? [...spoke(s.land + 0.15, s.r0 + 0.05, 24.6, flat(0)).reverse(), ...arc(s.r0 + 0.05, s.land + 0.15, s.top, flat(0)).slice(1), ...down.slice(1)] : down); }
  for (const [a, b] of [[164.5, 248.5], [253.5, 519.5]]) add(arc(27.1, a, b, flat(Y.terrace)));
  for (const k of ['rampA', 'rampB']) { const q = DECKS[k], e = q.a1; for (const r of [24.7, 26.9]) add(arc(r, q.a0, r > 26 ? mix(q.a0, e, 31 / 36) : e, (t) => q.y(r > 26 ? t * 31 / 36 : t))); add(spoke(e, 24.7, 26.95, flat(Y.terrace))); }
  { const q = DECKS.crownBridge, r0 = 7.6, r1 = 24.6; for (const s of [-1, 1]) add(spoke(q.a, r0, r1, (t) => q.y((mix(r0, r1, t) - q.r0) / (q.r1 - q.r0)), s * (q.half - 0.06))); }
  { const q = DECKS['river' + ARCHED]; for (const r of [q.r0 + 0.05, q.r1 - 0.05]) add(arc(r, q.a0, q.a1, q.y), 'wood'); }
  const d = DECKS.deck;
  add([...arc(d.r1 - 0.08, 200, 410, flat(Y.deck)), ...spoke(409.6, 3.2, 7.1, flat(Y.deck)).reverse()]); add(spoke(200.4, 5.4, 7.1, flat(Y.deck)));
  add(arc(5.22, -50, 200, DECKS.helix.y));
  return L;
})();

// ---- everything you can stand on or walk into, as boxes [x0, y0, z0, x1, y1, z1] ; .slope: a block of a slope (slopeAt; 'over': one with other ground
// under it), .rail: the
// line a railing really runs along, [x0, z0, x1, z1]
export function columns(step = 0.5) {
  const n = Math.ceil((RW * 2 + 3) / step), x0 = C[0] - (n * step) / 2, z0 = C[1] - (n * step) / 2, out = [];
  const layer = (f, slope) => {
    const key = new Array(n * n).fill(null), val = new Map();
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = f(x0 + (i + 0.5) * step, z0 + (j + 0.5) * step); if (q) { const k = `${q[0].toFixed(2)}|${q[1].toFixed(2)}|${q[2] ? 1 : 0}`; key[j * n + i] = k; val.set(k, q); } }
    // (as few of them as may be: each grown as far as it goes along x, then along z)
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = key[j * n + i]; if (k == null) continue;
      let w = 1, h = 1; while (i + w < n && key[j * n + i + w] === k) w++;
      grow: while (j + h < n) { for (let q = 0; q < w; q++) if (key[(j + h) * n + i + q] !== k) break grow; h++; }
      for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) key[(j + b) * n + i + a] = null;
      const [lo, hi, sl] = val.get(k), b = [x0 + i * step, lo, z0 + j * step, x0 + (i + w) * step, hi, z0 + (j + h) * step]; if (slope || sl) b.slope = slope ? 'over' : 'ground'; out.push(b);
    }
  };
  const dec = (y) => Math.round(y * 10) / 10;
  layer((x, z) => (Math.hypot(x - C[0], z - C[1]) < RW + 1.2 ? [-6, dec(ground(x, z) * 1.0001), onStep(...polar(x, z)) != null || lawn(x, z, polar(x, z)[0])] : null));
  layer((x, z) => { const r = Math.hypot(x - C[0], z - C[1]); if (r < RW - 0.1 || r > RW + 1.2) return null; return [doorway(x, z), 40]; });
  for (const d of DK) layer((x, z) => { const [r, a] = polar(x, z), y = d.top(x, z, r, a); return y == null ? null : [dec(y) - d.t, dec(y)]; }, !LEVEL.includes(d));
  // the trunk, its roots' shoulders, and the pillars under the terrace
  for (const [w, h, y] of [[3.0, 1.5, 0.9], [2.1, 2.7, 0.9], [2.4, 2.4, 0.9]]) out.push([C[0] - w, y, C[1] - h, C[0] + w, 26, C[1] + h]);
  for (const a of RIBS) { const [x, z] = at(27.75, a); out.push([x - 0.35, 0, z - 0.35, x + 0.35, 5.7, z + 0.35]); }
  for (const { pts } of RAILS) for (let i = 1; i < pts.length; i++) {
    const [ax, ay, az] = pts[i - 1], [bx, by, bz] = pts[i], w = 0.07;
    const b = [Math.min(ax, bx) - w, Math.min(ay, by) - 0.1, Math.min(az, bz) - w, Math.max(ax, bx) + w, Math.max(ay, by) + 0.95, Math.max(az, bz) + w]; b.rail = [ax, az, bx, bz]; out.push(b);
  }
  return out;
}

// ---- where things stand
export const BEDS = [356.6, 347.4, 334.1, 324.9, 291, 280, 77.4, 86.6, 99.9, 109.1].map((a) => ({ a, r: 30.1 }));
export const VAULT = { a: 28.5, r: 30.4 };
export const WALKS = [ // (places the tests must be able to reach on foot, from the atrium's door)
  ['door', 30.5, 14.5, 0], ['quarters', 30, 62, 0], ['vault', 28.7, 28.5, 0], ['floor', 20, 60, -4], ['pond', 14, 52, -4], ['lagoon', 11.5, 10, -4.6], ['path', 18.2, 330, -4], ['sakura', 18.4, 156, -4], ['crown', 6.2, 110, 1], ['crown west', 6.2, 200, 1],
  ['tree deck', 6.2, 14.5, 7.7], ['tree deck back', 6.2, 260, 7.7], ['terrace', 29, 14, 6.2], ['terrace west', 29, 190, 6.2], ['observatory', 22, 318, 0], ...BEDS.map((b, i) => ['bed ' + i, 28.2, b.a, 0]),
];
export { clamp, mix, along, bump, D as RAD };
