// THE PLAYER'S OWN CHARACTERS, kept in this browser: recipes with a name and a picture. To the rest of the game each is a character
// like any other (render/chars/vrmChar.js CHARACTERS), its outfit a recipe where the others have a file.
import { clean, fromCode, keyOf } from './recipe.js';
const KEY = 'openspace_made'; export const MOST = 10;
const get = () => { try { const l = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(l) ? l.slice(0, MOST).filter((x) => /^my-[a-z0-9]{6}$/.test(x?.id)).map((x) => ({ id: x.id, recipe: clean(x.recipe), pic: /^data:image\/(webp|jpeg|png);base64,/.test(x.pic) ? x.pic : '' })) : []; } catch { return []; } };
export const isMade = (id) => typeof id === 'string' && id.startsWith('my-');
// as the game knows a character. keep: its model is kept on this device's disk
export function defOf(recipe, { id = 'my-x', pic = '', keep = false } = {}) {
  const r = clean(recipe); return { id, name: r.name || 'Unnamed', thumb: pic, blurb: 'Made by you', by: 'you', made: r, height: r.height, build: r.build, outfits: [{ id: 'r' + keyOf(r), name: 'As made', recipe: r, keep, thumb: pic }] };
}
export const mine = {
  list: get(), on: new Set(),
  find: (id) => mine.list.find((x) => x.id === id),
  // kept under its id, or as a new one. → the id, or null if there is no room (or the browser keeps nothing)
  save(recipe, pic, id = null) {
    const old = id && mine.find(id); if (!old && mine.list.length >= MOST) return null;
    const x = { id: old ? id : 'my-' + Math.random().toString(36).slice(2, 8).padEnd(6, '0'), recipe: clean(recipe), pic }, l = old ? mine.list.map((q) => (q.id === id ? x : q)) : [...mine.list, x];
    return put(l) ? x.id : null;
  },
  drop(id) { put(mine.list.filter((x) => x.id !== id)); },
};
function put(l) { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { return false; } mine.list = l; for (const f of mine.on) f(); return true; }
export const defs = () => mine.list.map((x) => defOf(x.recipe, { id: x.id, pic: x.pic, keep: true }));
// another player's, from the code they sent: or nothing, if it is no such thing
export const defOfCode = (code, id) => { const r = fromCode(code); return r && defOf(r, { id, keep: true }); };
