// A CHARACTER OF YOUR OWN IS A RECIPE: a small piece of data, never a model file. Each machine builds the character from it (forge.js).
// { v, name, male, cup, hips, butt, height, build, skin, hair, hue, eyes, eyeR, top, bottom, coat, shoes, out, belt, gear: { place: number }, dye: { slot: { col, alt } } }
//   hue: a name from HUES, or { mid, tip }. eyes: one colour, eyeR: the other eye's, if it differs. dye: by 'top', 'bottom', 'coat', 'shoes', or a gear's place
// Whatever comes from outside (a save, a code, another player) goes through clean() first: only what is known gets in.
import { TOPS, BOTTOMS, COATS, SHOES, HAIRS, MENS, GEAR, PLACES, HUES, IRIS, SKINS, DYES, gearOf } from './catalog.js';

export const VERSION = 1, CUPS = ['A', 'B', 'C', 'D', 'E'], CLOTHES = ['top', 'bottom', 'coat', 'shoes'];
const HEX = /^#[0-9a-f]{6}$/, hex = (c) => (typeof c === 'string' && HEX.test(c.toLowerCase()) ? c.toLowerCase() : null);
const own = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k), num = (x, a, b, d) => (Number.isFinite(+x) && x !== null && x !== '' ? Math.min(b, Math.max(a, +x)) : d);
const me = (r) => (r.male ? 'M' : 'F'), swims = (r) => !!(TOPS[r.top]?.swim || BOTTOMS[r.bottom]?.swim), hooded = (r) => /oodie/.test(r.top || '');

// ---- what goes with what ----
// why these clothes cannot be worn together, or nothing
export function clash({ top, bottom, coat, male }) {
  const T = own(TOPS, top) && TOPS[top], B = own(BOTTOMS, bottom) && BOTTOMS[bottom], C = coat && own(COATS, coat) && COATS[coat], who = male ? 'M' : 'F';
  if (!T || !B) return 'needs a top and a bottom';
  for (const [n, x] of [[top, T], [bottom, B], [coat, C]]) if (x && !x.who.includes(who)) return `${n} is not made for this body`;
  if (C && T.bulk) return `${top} is too thick to go under a coat`; if (C?.fat && T.cut === 'over') return `${top} does not fit under ${coat}`;
  if (C?.long && (B.shape === 'skirt' || B.shape === 'long')) return `${bottom} is too wide to go under a long coat`; return '';
}
// tucked in or not, if the player has not said: into skirts and trousers, out over leggings
export const tucks = (T, B, out) => (T.cut === 'tuck' || T.cut === 'over' ? true : T.cut === 'shirt' ? !(out ?? (B.shape === 'legs' || B.shape === 'shorts' || T.bulk && B.shape === 'wide')) : false);
const UNDER_HOOD = new Set([15, 17, 18, 19, 20, 21, 22, 24, 25, 26, 27, 49, 50, 51, 52, 53, 54]), BARE = /Vest|Sleeveless shirt|Cropped top|vening|Sweetheart|swim|sports|Bare/, MASKED = new Set([75, 76, 77, 78, 79, 87, 88]);
// why a piece of gear cannot be worn with the rest, or nothing
export function gearClash(n, r) {
  const x = gearOf(n); if (!x) return 'is not known'; const T = TOPS[r.top], B = BOTTOMS[r.bottom], hood = hooded(r), shape = B.shape, G = r.gear || {};
  switch (x.place) {
    case 'head': return hood && !UNDER_HOOD.has(n) ? 'does not fit over a hood' : '';
    case 'eyewear': return MASKED.has(G.face) ? 'does not go on a robot face' : '';
    case 'neck': return hood ? 'is hidden by the hood' : n === 65 && r.coat ? 'does not fit under a coat' : '';
    case 'back': return hood || r.coat ? `does not go over a ${hood ? 'hoodie' : 'coat'}` : swims(r) ? 'does not go with swimwear' : '';
    case 'waist': return r.coat ? 'does not go under a coat' : swims(r) ? 'does not go with swimwear' : n === 34 || n === 35 ? '' : T.cut === 'loose' ? 'is hidden by a loose top' : shape === 'long' ? 'does not go with a long skirt' : n === 37 && shape === 'skirt' ? 'does not go with a skirt' : '';
    case 'hands': return n === 39 && (r.coat || !BARE.test(r.top)) ? 'needs bare arms' : '';
    // (robot arms and legs go with anything: clothes go over them as over any arm or leg, limbWay)
    case 'tail': return n === 100 ? (r.coat?.startsWith('Long') || shape === 'long' ? 'does not go with a long coat or skirt' : r.coat ? 'does not go under a coat' : '') : r.coat || (shape !== 'legs' && shape !== 'shorts') ? 'needs shorts or leggings, and no coat' : ''; // (a bunny's is small enough to sit on a skirt or on trousers)
    default: return '';
  }
}
// HOW A ROBOT LIMB IS WORN WITH THESE CLOTHES. arms: 'bare' over everything, 'short' the whole arm but its shoulder cap, under a short sleeve ('wide': one that stands open), 'under' a long
// sleeve, with the hand showing. legs: 'bare' the whole leg, 'short' under shorts, 'skirt' from mid-thigh, any tights ending there, 'under' a trouser leg
export const limbWay = (r) => { const T = TOPS[r.top], B = BOTTOMS[r.bottom]; return { arms: r.coat ? 'under' : BARE.test(r.top) ? 'bare' : r.top === 'Sleeveless hoodie' ? 'wide' : T.short ? 'short' : 'under', legs: B.swim && B.shape === 'legs' ? 'bare' : B.shape === 'shorts' ? 'short' : B.shape === 'skirt' || B.shape === 'long' ? 'skirt' : 'under' }; };
// after `slot` was changed: whatever cannot stay with it is swapped or taken off, and what was done is said. The newest choice always wins
export function settle(r, slot = '') {
  const said = [], fits = (o, n) => o[n]?.who.includes(me(r)), swap = (k, to, why) => { if (r[k] && r[k] !== to) said.push(to ? `${r[k]} swapped for ${to.toLowerCase()}: ${why}` : `${r[k]} taken off: ${why}`); r[k] = to; delete r.dye[k]; };
  if (!fits(TOPS, r.top)) swap('top', 'Sleeveless shirt', 'not made for this body'); if (!fits(BOTTOMS, r.bottom)) swap('bottom', 'Cargo trousers', 'not made for this body'); if (r.coat && !fits(COATS, r.coat)) swap('coat', null, 'not made for this body');
  if (r.coat) { const T = TOPS[r.top], C = COATS[r.coat], S = BOTTOMS[r.bottom].shape; if (T.bulk || C.fat && T.cut === 'over') { if (slot === 'coat') swap('top', 'Sleeveless shirt', 'too thick to go under a coat'); else swap('coat', null, 'the top is too thick to go under it'); } if (C.long && r.coat && (S === 'skirt' || S === 'long')) { if (slot === 'coat') swap('bottom', 'Leggings', 'too wide to go under a long coat'); else swap('coat', null, 'the skirt is too wide to go under it'); } }
  if (slot === 'hands' && r.gear.hands === 39) { if (r.coat) swap('coat', null, 'that needs bare arms'); if (!BARE.test(r.top)) swap('top', 'Sleeveless shirt', 'that needs bare arms'); }
  if (slot === 'eyewear' && r.gear.eyewear && MASKED.has(r.gear.face)) { delete r.gear.face; delete r.dye.face; said.push('Robot face taken off: glasses do not go on it'); }
  if (slot === 'legs' && r.gear.legs && limbWay(r).legs === 'under') said.push('Hidden under these trousers. Choose shorts or a skirt to show it');
  if (r.gear.arms && r.gear.hands) { const k = slot === 'arms' ? 'hands' : 'arms'; said.push(`${gearOf(r.gear[k]).name} taken off: robot arms and gloves do not go together`); delete r.gear[k]; delete r.dye[k]; }
  for (const p of PLACES) if (r.gear[p]) { const why = gearClash(r.gear[p], r); if (why) { said.push(`${gearOf(r.gear[p]).name}: ${why}`); delete r.gear[p]; delete r.dye[p]; } }
  return said;
}

// ---- safe to build ----
// has it tights under it, which may be left off?
export const stockinged = (B) => (B.shape === 'skirt' || B.shape === 'long') && !B.swim;
export function clean(q) {
  q = q && typeof q === 'object' ? q : {}; const male = !!q.male, pick = (o, k, d) => (own(o, k) ? k : d);
  const r = { v: VERSION, name: String(q.name ?? '').replace(/[^\p{L}\p{N} _.\-']/gu, '').trim().slice(0, 16), male, cup: male ? 'B' : CUPS.includes(q.cup) ? q.cup : 'C', hips: Math.round(num(q.hips, 1, 5, 3)), butt: Math.round(num(q.butt, 1, 5, 3)), height: Math.round(num(q.height, .9, 1.1, 1) * 100) / 100, build: Math.round(num(q.build, .88, 1.14, 1) * 100) / 100, skin: hex(q.skin), hair: pick(HAIRS, q.hair, male ? 'short' : 'long') };
  r.hue = own(HUES, q.hue) ? q.hue : hex(q.hue?.mid) ? { mid: hex(q.hue.mid), tip: hex(q.hue.tip) || hex(q.hue.mid) } : 'black'; r.eyes = hex(q.eyes) || IRIS[3][1]; r.eyeR = hex(q.eyeR); if (r.eyeR === r.eyes) r.eyeR = null;
  r.top = pick(TOPS, q.top, 'Sleeveless shirt'); r.bottom = pick(BOTTOMS, q.bottom, 'Cargo trousers'); r.coat = pick(COATS, q.coat, null); r.shoes = SHOES.includes(q.shoes) ? q.shoes : 'Trainers'; r.out = typeof q.out === 'boolean' ? q.out : null; if (q.bare === true && stockinged(BOTTOMS[r.bottom])) r.bare = true; /* (a skirt with no tights under it) */
  if (q.gear?.back === 68) { const { back, ...on } = q.gear, { back: ink, ...dyes } = q.dye || {}; q = { ...q, gear: { drone: back, ...on }, dye: { ...(ink ? { drone: ink } : {}), ...dyes } }; } // (the drone used to be worn on the back: characters made then keep theirs)
  r.gear = {}; for (const p of PLACES) { const n = q.gear?.[p]; if (GEAR[p][1].some((x) => x.n === n)) r.gear[p] = n; }
  r.dye = {}; for (const k of [...CLOTHES, ...PLACES]) { const d = q.dye?.[k]; if (!d || typeof d !== 'object' || !(CLOTHES.includes(k) ? r[k] : r.gear[k])) continue; const o = {}, may = CLOTHES.includes(k) ? ['col', 'alt'] : gearOf(r.gear[k]).dye; for (const n of may) if (hex(d[n])) o[n] = hex(d[n]); if (Object.keys(o).length) r.dye[k] = o; }
  settle(r); return r;
}
// the same look always has the same key. (the name, height and build are not built in)
export function keyOf(r) { const { name, height, build, ...q } = clean(r); let a = 2166136261, b = 5381; for (const c of JSON.stringify(q)) { const x = c.charCodeAt(0); a = Math.imul(a ^ x, 16777619); b = (Math.imul(b, 33) + x) | 0; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); }
// ---- share codes ----
const HEAD = 'OS1.'; // (what is as it would be anyway is left out)
export function toCode(r) { const q = clean(r), d = clean({ male: q.male }), o = {}; for (const k in q) if (k !== 'v' && JSON.stringify(q[k]) !== JSON.stringify(d[k])) o[k] = q[k]; if (q.male) o.male = true; return HEAD + btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
export function fromCode(t) { t = String(t || '').trim(); if (!t.startsWith(HEAD) || t.length > 4000) return null; try { const o = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(t.slice(HEAD.length).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)))); return o && typeof o === 'object' && !Array.isArray(o) ? clean(o) : null; } catch { return null; } }

// ---- colours ----
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
export function hueOf(h) { if (typeof h === 'string') return HUES[h]; const { mid, tip } = h, l = rgb(mid).reduce((a, x) => a + x, 0) / 765, shade = mix(mid, '#0a0614', .72); return { root: mix(mid, '#0a0614', .34), mid, tip, shade, light: mix(tip, '#ffffff', .6), glow: mix(mix(mid, tip, .4), '#5a5a6c', .5), line: shade, ...(l > .75 ? { shadeMul: '#c4c8e4' } : {}) }; }
export const irisOf = (c) => IRIS.find((x) => x[1] === c) || [mix(c, '#08040c', .72), c, mix(c, '#ffffff', .62)];

// ---- by lot ---- the same number always gives the same one
const n = (...x) => x, HEADS = [26, 27, 28, 29, 55], EARS = [17, 18, 19, 20, 21], HORNS = [22, 49, 50, 51, 52, 53], HEAD_ALL = [...HEADS, ...EARS, ...HORNS, 15, 16, 23, 24, 25, 54, 62];
const MASKS = n(1, 2, 3, 4, 5, 6, 7, 57), SPECS = n(8, 9, 10, 11, 12, 13, 14, 43, 44, 45, 46, 47, 48, 56, 63, 64), ROBOT = n(75, 76, 77, 78, 79, 80, 87, 88), NECK = n(30, 31, 65), BACK = n(61, 69), SIDE = n(32, 59, 67, 68), HIPS = n(33, 36, 37, 38, 60), SLING = n(34, 35), HANDS = n(39, 40, 41), ARMS = n(66, 70, 71, 81, 82), LEGS = n(72, 74, 85, 86), TAILS = n(42, 100, 101, 102);
const EYE_LOT = IRIS.map((x) => x[1]), SKIN_LOT = [null, null, null, ...SKINS.slice(1)], WOMENS = Object.keys(HAIRS).filter((h) => !['messy', 'ronin', 'mohawk', 'topknot', 'swept'].includes(h));
export function draw(seed) {
  let s = seed * 7919 + 11; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, of = (a) => a[Math.floor(rnd() * a.length)], odds = (k) => rnd() < k; for (let i = 0; i < 5; i++) rnd();
  const male = seed % 5 === 1 || seed % 5 === 3, fits = (o) => Object.keys(o).filter((k) => o[k].who.includes(male ? 'M' : 'F')); let top, bottom, coat; do { top = of(fits(TOPS)); bottom = of(fits(BOTTOMS)); coat = odds(.3) ? of(fits(COATS)) : null; } while (clash({ top, bottom, coat, male }) || (!!TOPS[top].swim !== !!BOTTOMS[bottom].swim && !(TOPS[top].swim && coat)) || (top === 'Bare chest' && !coat));
  const T = TOPS[top], B = BOTTOMS[bottom], swim = T.swim && !coat, hood = /oodie/.test(top), open = !coat && !hood, dye = (k) => { if (!odds(k)) return undefined; const [col, alt] = of(DYES); return { col, alt }; }, hair = of(male ? MENS : WOMENS), g = [], add = (a) => g.push(of(a)); let slung = false, shoes = swim ? 'Barefoot' : of(B.shape === 'long' || male ? (male ? ['Trainers', 'Boots'] : ['Tall boots', 'Boots']) : ['Trainers', 'Boots', 'Tall boots']);
  const bare = /Vest|Sleeveless shirt|Cropped top|Evening|evening|Sweetheart|swim|sports/.test(top) && open; if (odds(.68)) add(hood ? [...EARS, ...HORNS, 15, 24, 25, 26, 54] : HEAD_ALL); const f = rnd(); if (f < .3) add(MASKS); else if (f < .62) add(SPECS); else if (f < .78) add(ROBOT); if (open && odds(.4)) add(NECK); if (bare && odds(.4)) add(ARMS); else if (odds(.35)) add(coat || !bare ? [40, 41] : HANDS);
  if (open && !swim && odds(.42)) add(odds(.5) ? BACK : SIDE); else if (!swim && !coat && odds(.4)) { add(SLING); slung = true; } if (!slung && !coat && T.cut !== 'loose' && B.shape !== 'long' && !swim && odds(.55)) add(HIPS); if (B.shape === 'shorts' && odds(.5)) add(LEGS); if (!coat && !male && B.shape === 'legs' && odds(.4)) add(TAILS);
  if (g.some((i) => LEGS.includes(i)) && shoes !== 'Barefoot') shoes = 'Trainers'; const gear = {}, D = {}, d1 = dye(.55), d2 = dye(.35), size = 2 + Math.floor(rnd() * 3); if (d1) D.top = d1; if (d2) D.bottom = d2;
  for (let i of new Set(g)) { if (i === 37 && (B.shape === 'skirt' || B.shape === 'long')) continue; if (i === 3) { i = 2; D.face = { col: '#ece6da', trim: '#c8301e' }; } if (i === 7) { i = 6; D.face = { col: '#1b1b24', alt: '#f4eef2' }; } gear[gearOf(i).place] = i; } // (3 and 7 are 2 and 6 in other colours)
  const cup = male ? 'B' : of(['B', 'C', 'D']), skin = of(SKIN_LOT), eyes = of(EYE_LOT), hue = of(Object.keys(HUES)); if (gear.drone || odds(.12)) gear.drone = of(GEAR.drone[1]).n;
  return clean({ v: VERSION, name: '', male, cup, hips: size, butt: size, height: 1, build: 1, skin, hair, hue, eyes, eyeR: null, top, bottom, coat, shoes, out: null, gear, dye: D });
}
