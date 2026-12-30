// LINKS STRAIGHT INTO THE CHARACTER CREATOR: <the game>#create opens it, <the game>#character=OS1... opens it with that character in it.
// (after the #, so a character is never sent to the server and never ends up in its records)
import { toCode, fromCode } from './recipe.js';
const here = () => location.origin + location.pathname;
export const linkToCreator = () => here() + '#create';
export const linkTo = (recipe) => `${here()}#character=${toCode(recipe)}`;
// what an address asks for: { recipe } (null: no character with it, bad: there was one, but it cannot be read), or nothing
export function asked(url) {
  let u; try { u = new URL(url, 'https://x.invalid/'); } catch { return null; }
  for (const part of [u.hash.slice(1), u.search.slice(1)]) { const q = new URLSearchParams(part), c = q.get('character'); if (c) { const recipe = fromCode(c); return { recipe, bad: !recipe }; } if (q.has('create')) return { recipe: null }; }
  return null;
}
// a code, or a link with one in it, as somebody may paste either
export const fromPaste = (t) => { t = String(t || '').trim(); return fromCode(t) || asked(t)?.recipe || null; };
// the address without it, once it has been followed: the game loaded again does not go there again
export function followed() { const h = new URLSearchParams(location.hash.slice(1)), q = new URLSearchParams(location.search); for (const p of [h, q]) { p.delete('create'); p.delete('character'); } const s = (p, c) => (String(p) ? c + String(p).replace(/=(?=&|$)/g, '') : ''); history.replaceState(history.state, '', location.pathname + s(q, '?') + s(h, '#')); }
