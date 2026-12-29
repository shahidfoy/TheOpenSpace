// CHARACTERS AT RANDOM, for the lab's pages: recipe.js draws them, spec.js says how they are made
import { draw as lot } from './recipe.js';
import { gearOf, PLACES } from './catalog.js';
import { specOf } from './spec.js';
export function draw(seed) { const r = lot(seed), o = specOf(r, 'x-cast' + seed); o.name = [r.top, r.bottom, r.coat].filter(Boolean).join(' + '); o.gear = PLACES.filter((p) => r.gear[p]).map((p) => `${r.gear[p]} ${gearOf(r.gear[p]).name}`); return o; }
