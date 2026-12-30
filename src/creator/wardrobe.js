// THE WARDROBE TO MIX FROM: tops, bottoms, coats and shoes, each a piece of its own, and `dress`, which knows in what order they go on,
// what tucks in, what hangs over, and what cannot be worn together. A pick is { top, bottom, coat, shoes, belt } by name, and colours: { top: { col, alt } ... }
import * as W from './garments.js';
import { src, P, shoe, paw, GOLD } from './base.js';
import { clash, tucks } from './recipe.js';
import { PAINT, painting } from './cloth.js';
import * as WHAT from './catalog.js';
const min = Math.min;
// ---- TOPS ----
// cut: 'short' ends above any waistband. 'shirt' can be tucked in or worn out. 'loose' always hangs over. bulk: too thick to go under a coat
// put(f, h, o). h: { tuck, waist, skirt }, waist being where the bottom's top edge is. o: the player's colours
const low = (h, own) => (h.tuck ? h.waist - .10 : min(own, h.waist - .07)), shirt = (own, k) => (f, h, o) => W.crop(f, { ...k, low: low(h, own), tuck: h.tuck ? 'waist' : false, ...o }), tee = (k) => (f, h, o) => W.tee(f, { ...k, low: low(h, .02), tuck: h.tuck, ...o });
const cropped = async (f, h, o) => { lining(f, o?.col || '#d07a22', .46); await W.hoodie(f, await src('hoodie'), { col: '#e0862a', alt: '#1c1c26', low: .40, arms: .985, print: { f: P.drift, w: .24, t: .06, h: .66, col: '#fff6e6', back: 1 }, ...o }); };
export const TOPS = {
  'Cropped top with print': { put: (f, h, o) => W.crop(f, { col: '#17171f', trim: '#ff4fa0', glow: '#ff4fa0', snug: .2, print: { f: P.bolt, w: .09, t: .09, h: .62, col: '#ff4fa0', glow: 1 }, ...o }) },
  'Sleeveless shirt': { put: shirt(.10, { col: '#3a5a8a', trim: '#22365a', high: 1.0, snug: .2 }) },
  'Vest': { put: shirt(-.02, { col: '#f4f4f0', trim: '#17171f', high: 1.02, strap: 1.0, snug: .2 }) },
  'V-neck shirt': { put: shirt(.10, { col: '#f0eef4', trim: '#c8c6d4', high: .98, vee: .78, snug: .2 }) },
  'Hoodie': { put: async (f, h, o) => { if (!f.male) lining(f, o?.col || '#20212b', .30); await W.hoodie(f, await src('hoodie'), { col: '#20212b', alt: '#0f0f15', arms: f.male ? 9 : .985, wide: .86, low: h.skirt ? -.02 : f.male ? -9 : -.12, print: { f: P.slash, w: .24, t: .24, h: .60, col: '#ff4a2a', glow: 1, back: 1 }, ...o }); } },
  'Cropped hoodie': { put: async (f, h, o) => { W.crop(f, { col: '#e6e7ee', trim: '#b4b7c4', low: h.waist - .10, tuck: 'waist', high: .56 }); await cropped(f, h, o); } },
  'Cropped hoodie, no shirt': { put: (f, h, o) => cropped(f, h, o) },
  'Sleeveless hoodie': { put: async (f, h, o) => { if (!f.male) W.crop(f, { col: o?.alt || '#1c241c', trim: o?.alt || '#1c241c', low: .10, high: .92, strap: .86 }); /* (the armholes are wide: a shirt under it) */ await W.hoodie(f, await src('hoodie'), { col: '#5a6a5a', alt: '#1c241c', vest: .055, ...(h.skirt ? { low: -.02 } : f.male ? {} : { low: -.12 }), ...o }); } },
  'Big hoodie': { put: async (f, h, o) => { lining(f, o?.col || '#a995e0', .30); await W.hoodie(f, await src('hoodie'), { col: '#b9a4f0', alt: '#8f78d0', wide: .92, low: h.skirt ? -.02 : -.12, arms: .985, print: { f: paw, w: .15, t: .15, h: .60, col: '#fff6ff' }, ...o }); } },
  'Off-shoulder knit': { put: (f, h, o) => { W.crop(f, { col: '#17171f', trim: '#17171f', low: .30, high: .46 }); W.offShoulder(f, { col: '#e8c8b0', ...o }); } },
  'Long off-shoulder knit': { put: (f, h, o) => { W.crop(f, { col: '#14141a', trim: '#14141a', low: .30, high: .46 }); W.offShoulder(f, { col: '#0f6a58', low: low(h, -.02), ...o }); } },
  'Corset over a blouse': { put: (f, h, o) => W.suit(f, { col: '#f4eee6', plain: true, legs: 0, to: h.waist - .10, arms: .97 }), over: (f, h, o) => W.corset(f, { low: h.swim ? h.waist + .02 : min(-.02, h.waist - .10), ...o }) },
  'Bodice over a blouse': { put: (f, h, o) => { W.suit(f, { name: 'Blouse', col: '#fffafc', plain: true, legs: 0, to: h.waist - .08, arms: .24, lift: .003 }); W.crop(f, { col: '#ff9cbc', trim: '#ff7aa4', tuck: 'waist', low: h.waist - .10, high: .79, slope: .018, strap: 1.0, ...o }); W.chestBow(f, { col: '#ff6a98', h: .86 }); } },
  'Sailor top': { put: (f, h, o) => { W.sailor(f, { low: h.tuck ? h.waist - .045 : low(h, .02), ...o }); W.chestBow(f, { h: .64 }); } },
  'Evening top': { put: shirt(.06, { col: '#8c1230', trim: '#e2b552', high: 1.0, strap: .80 }) },
  'V-neck evening top': { put: shirt(.06, { col: '#17161f', trim: '#e2b552', high: 1.0, strap: .80, vee: .73 }) },
  'Plain sports top': { put: (f, h, o) => W.crop(f, { col: '#c6cad6', trim: '#9aa0b2', high: 1.0, strap: .92, snug: 0, skin: true, /* (on the skin all over, and no fold in it: it is there to be worked on) */ ...o }) },
  'Gothic corset top': { put: (f, h, o) => W.gothic(f, { low: low(h, .06), tuck: h.tuck ? 'waist' : false, ...o }) },
  'Sweetheart top': { put: shirt(.06, { col: '#5a3cc8', trim: '#d8dcf0', high: .80, strap: 1.1, heart: .022 }) },
  'Rash top': { put: (f, h, o) => W.suit(f, { name: 'Rash', col: '#17171f', alt: '#ff4fa0', glow: '#ffb03a', glowOn: 0, taut: .45, arms: .97, legs: 0, to: h.waist - (f.male ? .045 : .10), lift: .0014, ...o }) },
  'Sporty swim top': { put: (f, h, o) => W.swimsuit(f, { name: 'SwimTop', half: 'top', col: '#12a0b4', alt: '#0c3a5a', mid: [.17, .42], ...o }) },
  'Halter swim top': { put: (f, h, o) => W.swimsuit(f, { name: 'SwimTop', half: 'top', col: '#7a2ad0', alt: '#5a18a8', trim: '#ffd060', mid: [.17, .44], wide: .60, ...o }) },
  'Bare chest': { put: () => {} },
  'T-shirt': { put: tee({ col: '#f4f4f2' }) },
  'T-shirt with print': { put: tee({ col: '#1b1b24', print: { f: P.bolt, w: .13, t: .13, h: .66, col: '#c8ff3a' } }) },
  'Striped T-shirt': { put: tee({ col: '#f2efe6', trim: '#26356a', bands: .030 }) },
  'Ringer T-shirt': { put: tee({ col: '#f4f0e6', trim: '#c8301e' }) },
  'Big T-shirt': { put: (f, h, o) => W.tee(f, { col: '#c9b8f0', big: true, sleeve: .40, low: h.skirt ? .02 : -.10, neck: .066, print: { f: P.drift, w: .20, t: .05, h: .80, col: '#2a2150' }, ...o }) },
  'Cropped T-shirt': { put: (f, h, o) => W.tee(f, { col: '#ffb7cf', trim: '#ffffff', low: .34, sleeve: .24, ...o }) },
};
const lining = (f, col, to) => W.suit(f, { name: 'Lining', col, plain: true, legs: 0, arms: .25, from: .92, to });
// ---- BOTTOMS ----
// waist: where the top edge is (h). shape: 'legs' close, 'wide' trousers (they go over the shoes), 'shorts', 'skirt', 'long'. tight: tights under a skirt
const tights = (f, col, waist) => W.leggings(f, { col, alt: col, top: waist - .03, to: 1.06 });
// short shorts, close to the skin: under a skirt worn with bare legs, and as the plain ones for a woman
const under = (f, col, top, o) => W.swimsuit(f, { name: 'SwimBottom', half: 'bottom', leg: .10, col, alt: col, trim: col, mid: [top, .42], ...o });
const skirt = (waist, tight, put) => ({ put: (f, h, o) => { if (tight && h.bare) under(f, tight, waist - .03); else if (tight) tights(f, o?.tights || tight, waist); return put(f, h, { belted: !!h.belt, ...o }); } });
// (a lining under loose trousers, in their own colour: with a leg well forward they open a little where the leg begins)
const cargo = async (f, o) => { if (!f.male) W.leggings(f, { name: 'TrouserLining', style: 'plain', col: o.col, alt: o.col, top: .04, to: .40, lift: .0012 }); return W.cargo(f, await src('slacks'), o); };
export const BOTTOMS = {
  'Cargo trousers': { put: async (f, h, o) => cargo(f, { col: '#2c2e37', glow: '#ff4a2a', top: .12, ...o }) },
  'Camouflage cargo trousers': { put: async (f, h, o) => cargo(f, { col: '#4a5240', camo: ['#66705a', '#2c3128'], alt: '#1b1d18', glow: '#c8ff3a', top: .12, ...o }) },
  'Loose cargo trousers': { put: async (f, h, o) => cargo(f, { col: '#d8c9a8', alt: '#5a4a34', strap: '#5a4a34', top: .10, fat: .020, ...o }) },
  'Shorts': { put: (f, h, o) => W.shorts(f, { room: h.room, col: '#22222e', glow: '#ff4fa0', ...o }) },
  'Long shorts': { put: (f, h, o) => W.shorts(f, { room: h.room, col: '#3a4a6a', alt: '#8a96b0', to: .40, loose: .022, ...o }) },
  'Beach shorts': { put: (f, h, o) => W.shorts(f, { room: h.room, col: '#ffb03a', alt: '#17171f', top: .14, to: f.male ? .34 : .24, loose: .018, ...o }) },
  'Leggings': { put: (f, h, o) => W.leggings(f, { room: h.room, col: '#17171f', alt: '#c4281e', top: .12, to: 1.06, ...o }) },
  'Mesh leggings and shorts': { put: (f, h, o) => { W.leggings(f, { style: 'mesh', col: '#15151d', alt: '#3a2a3c', top: -.06 }); W.shorts(f, { col: '#4a4d5c', alt: '#5c6072', ...o }); } },
  'Pleated skirt': skirt(.10, '#1a161e', async (f, h, o) => W.pleats(f, await src('skirt'), { col: '#26202a', glow: '#ff7a2a', ...o })),
  'High pleated skirt': skirt(.215, '#1c2238', async (f, h, o) => W.pleats(f, await src('skirt'), { col: '#26356a', alt: '#ffffff', len: 1.12, top: .215, ...o })),
  'Straight skirt': skirt(.12, '#14141a', (f, h, o) => W.mini(f, { col: '#c8301e', long: .33, flare: .018, ripple: 0, slits: true, print: (v) => v.lift > .022 && v.lift < .026, ...o })),
  'High straight skirt': skirt(.215, '#17131a', (f, h, o) => W.mini(f, { col: '#0f6a58', alt: '#0b4a3e', long: .30, flare: .02, ripple: 0, top: .215, ...o })),
  'Flared skirt': skirt(.215, '#17131a', (f, h, o) => W.mini(f, { col: '#5a3cc8', alt: '#d8dcf0', long: .34, flare: .07, top: .215, deep: .016, ...o })),
  'Layered skirt': skirt(.10, '#17131a', (f, h, o) => W.layered(f, { top: .10, ...o })),
  'Frilly skirt': skirt(.215, '#f4eef6', (f, h, o) => W.layered(f, { col: '#ff9cbc', under: '#fff4f8', alt: '#ffffff', long: .37, top: .215, petals: 9, ...o })),
  'Evening skirt': skirt(.215, '#17131a', (f, h, o) => W.gown(f, o)),
  'Full evening skirt': skirt(.215, '#121118', (f, h, o) => W.gown(f, { col: '#17161f', alt: '#e2b552', slit: .36, flare: .13, sheen: .4, ...o })),
  'Swim shorts': { put: (f, h, o) => W.swimsuit(f, { name: 'SwimBottom', half: 'bottom', leg: .080, col: '#12a0b4', alt: '#0c3a5a', mid: [.17, .42], ...o }) },
  'Plain fitted shorts': { put: (f, h, o) => f.male ? W.leggings(f, { name: 'FittedShorts', style: 'plain', room: h.room, col: '#c6cad6', alt: '#9aa0b2', top: .165 /* (his skin has dark trunks painted on it, up to there) */, to: .17, ...o }) : under(f, o?.col || '#c6cad6', .11, { leg: .21, shade: '#cfcfe0', trim: o?.alt || '#9aa0b2' }) },
  'Wrap skirt': { put: (f, h, o) => { W.swimsuit(f, { name: 'SwimBottom', half: 'bottom', leg: .080, col: '#7a2ad0', alt: '#5a18a8', trim: '#ffd060', mid: [.06, .44] }); W.mini(f, { name: 'Sarong', col: '#ffd060', alt: '#7a2ad0', long: .50, flare: .045, wrap: true, top: .08, ripple: .006, waves: 11, print: (v) => Math.sin(v.pa * 14) * Math.sin(v.y * 80) > .75, ...o }); } },
};
// ---- COATS ----
export const COATS = {
  'Puffer jacket': { put: (f, h, o) => W.puffer(f, { col: '#c8ff3a', trim: '#17171f', open: .045, low: .16, print: { f: P.n07, w: .15, t: .075, h: .62, col: '#17171f', back: 1 }, ...o }) },
  'Cropped puffer jacket': { put: (f, h, o) => W.puffer(f, { col: '#ff5fa8', low: .40, lining: '#17171f', open: .052, ...o }) },
  'Racing jacket': { put: (f, h, o) => W.moto(f, { col: '#1c2c5a', alt: '#f0f0f4', accent: '#ff4a2a', glow: '#ff4a2a', open: .035, ...o }) },
  'Biker jacket': { put: (f, h, o) => W.moto(f, { col: '#17171d', alt: '#2a2a35', accent: '#c01838', glow: '#c01838', open: .045, low: f.male ? .24 : .38, ...o }) },
  'Long coat': { put: (f, h, o) => W.coat(f, { glow: '#3cf0ff', ...o }) },
};
// ---- SHOES ----
export const SHOES = {
  'Trainers': (f, o) => shoe(f, 'sneaker', { col: '#ffffff', alt: '#c4c7d2', accent: '#8a8d9c', sole: '#ffffff', glow: undefined, ...o }),
  'Boots': (f, o) => shoe(f, 'boot', { col: '#191a23', alt: '#30323f', sole: '#0c0c11', shaft: .62, ...o }),
  'Tall boots': (f, o) => shoe(f, 'boot', { ...GOLD, ...o }),
  'Barefoot': () => {},
};
// what each is, from the list the screen reads too
for (const [mine, all] of [[TOPS, WHAT.TOPS], [BOTTOMS, WHAT.BOTTOMS], [COATS, WHAT.COATS]]) for (const n in mine) Object.assign(mine[n], all[n]);
// ---- WHAT GOES WITH WHAT ----
export { clash, tucks } from './recipe.js';
export async function dress(f, pick) { const why = clash({ ...pick, male: f.male }); if (why) throw new Error(why); const T = TOPS[pick.top], B = BOTTOMS[pick.bottom], C = pick.coat && COATS[pick.coat], c = pick.colours || {}, h = { ...(pick.bare ? { bare: true } : {}), waist: B.waist, swim: B.swim, room: f.male && T.cut === 'tuck' ? .0045 : 0, skirt: B.shape === 'skirt' || B.shape === 'long', tuck: tucks(T, B, pick.out), belt: pick.belt };
  if (h.belt && T.cut === 'shirt') h.tuck = true; if (T.cut === 'loose' || T.cut === 'over') h.belt = null; /* (a belt needs something to go round) */
  const on = SHOES[pick.shoes || 'Trainers'], first = B.shape === 'wide', under = h.tuck || T.cut === 'short', all = PAINT.on, now = (k) => { if (all) painting(`${all}|${k}|${pick[k]}|${JSON.stringify([h, c[k]])}`); } /* (what is not being changed keeps its picture) */; if (first) { now('shoes'); await on(f, c.shoes); }; const from = f.worn.length; if (under) { now('top'); await T.put(f, h, c.top); }; const to = f.worn.length; const first2 = T.over && !(B.shape === 'legs' || B.shape === 'shorts'); if (first2) { now('top'); painting(PAINT.on && PAINT.on + '+'); await T.over(f, h, c.top); }; /* (skirts and trousers close over a corset; over leggings it shows whole) */ now('bottom'); await B.put(f, h, c.bottom); if (h.skirt) f.tuckIn(f.worn.slice(to, -1), f.worn[f.worn.length - 1], f.y(h.waist), .17); /* (and what is under a skirt: with a leg raised it came through at the hip) */ if (h.tuck && !T.over) f.tuckIn(f.worn.slice(from, to), f.worn[f.worn.length - 1], f.y(h.waist)); if (!first) { now('shoes'); await on(f, c.shoes); }; if (!under) { now('top'); await T.put(f, h, c.top); }; if (T.over && !first2) { now('top'); painting(PAINT.on && PAINT.on + '+'); await T.over(f, h, c.top); }; if (h.belt) W.belt(f, { h: B.waist - .025, w: .024, ...(h.belt === true ? {} : h.belt) }); if (C) { now('coat'); await C.put(f, h, c.coat); }; return h; }
