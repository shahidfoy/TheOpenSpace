// FROM A RECIPE TO WHAT base.js MAKES: which piece goes on when, and in what colours
import { BOTTOMS, TOPS } from './catalog.js';
import { clean, hueOf, irisOf, keyOf } from './recipe.js';
import { PIECES } from './pieces.js';
import { dress } from './wardrobe.js';
import { painting } from './cloth.js';
const FIRST = ['hands', 'arms', 'legs'], LATER = ['head', 'face', 'eyewear', 'neck', 'arms', 'hands', 'back', 'waist', 'legs', 'tail']; // (gloves and robot legs go under sleeves and trousers)
export function specOf(raw, id) {
  const r = clean(raw), swim = !!(TOPS[r.top].swim || BOTTOMS[r.bottom].swim), body = JSON.stringify([r.male, r.cup, r.hips, r.butt]), colours = {}; for (const k of ['top', 'bottom', 'coat', 'shoes']) if (r.dye[k]) colours[k] = { ...r.dye[k], ...(r.dye[k].alt ? { trim: r.dye[k].alt } : {}) };
  const first = FIRST.filter((p) => p === 'legs' ? r.gear.legs : p === 'hands' ? r.gear.hands > 39 : false), put = async (p) => { painting(`${body}|${JSON.stringify(r.hue)}|${r.gear[p]}|${JSON.stringify(r.dye[p] || 0)}`); await PIECES[r.gear[p] - 1].put(f_, r.dye[p] || {}); }; let f_;
  return { id: id || 'my-' + keyOf(r), recipe: r, male: r.male, cup: r.male ? undefined : r.cup, hips: r.hips, butt: r.butt, hair: r.hair, skin: r.skin || undefined, eyes: { l: irisOf(r.eyes), ...(r.eyeR ? { r: irisOf(r.eyeR) } : {}) }, col: hueOf(r.hue), bare: r.top === 'Bare chest' || swim || r.shoes === 'Barefoot',
    wear: async (f) => { f_ = f; for (const p of first) await put(p); painting(body); await dress(f, { top: r.top, bottom: r.bottom, coat: r.coat, shoes: r.shoes, out: r.out ?? undefined, colours }); for (const p of LATER) if (r.gear[p] && !first.includes(p)) await put(p); painting(''); } };
}
