// CHARACTERS MADE TO ORDER: forge(recipe) gives the finished model's bytes. It is built in the background, so nothing on the screen stops for it,
// and kept: the last few in memory, those you play as on this device's disk, so that the next time takes no building at all.
import { keyOf } from './recipe.js';
export const BUILD = 1; // (one more whenever the builder makes something else of the same recipe: what is on disk is then made anew)
const DB = 'openspace-made', MEM = 6, DISK = 16, mem = new Map(), going = new Map();
export const small = () => matchMedia?.('(pointer: coarse)').matches || (navigator.deviceMemory || 8) <= 4;
// (two hands: one for what is on the screen, and a spare for what may be asked for next)
let seq = 0; const hands = [null, null], waits = new Map();
const canWork = () => { try { return typeof Worker === 'function' && typeof OffscreenCanvas === 'function' && !!new OffscreenCanvas(1, 1).getContext('2d'); } catch { return false; } };
function start(h) {
  const worker = (hands[h] = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }));
  worker.onmessage = ({ data: m }) => { const w = waits.get(m.id); if (!w) return; if (m.step) return w.tell?.(m.step); waits.delete(m.id); m.error ? w.no(new Error(m.error)) : w.ok(m.bytes); };
  worker.onerror = (e) => { worker.terminate(); hands[h] = null; const all = [...waits].filter(([, w]) => w.h === h); for (const [id, w] of all) { waits.delete(id); w.no(new Error('the builder stopped: ' + (e.message || 'unknown'))); } };
}
// the builder holds a good deal of memory: let go of it when nobody is making characters
export function rest() { if (waits.size) return; for (const h of [0, 1]) { hands[h]?.terminate(); hands[h] = null; } }
function build(recipe, tell, h) {
  const how = small() ? { size: 512, keep: 14 } : { size: 1024, keep: 40 };
  if (!canWork()) return import('./build.js').then((m) => m.build(recipe, how, tell)).then((r) => r.bytes);
  if (!hands[h]) start(h); const id = ++seq; return new Promise((ok, no) => { waits.set(id, { ok, no, tell, h }); hands[h].postMessage({ id, recipe, how }); });
}
// ---- on this device ---- (a browser that will not have it simply builds each time)
let db = null; const open = () => (db ||= new Promise((ok, no) => { const q = indexedDB.open(DB, 1); q.onupgradeneeded = () => q.result.createObjectStore('vrm'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }).catch(() => null));
const disk = async (mode, f) => { try { const d = await open(); if (!d) return null; return await new Promise((ok) => { const t = d.transaction('vrm', mode), q = f(t.objectStore('vrm')); let out = null; if (q) q.onsuccess = () => { out = q.result; }; t.oncomplete = () => ok(out); t.onerror = t.onabort = () => ok(null); }); } catch { return null; } };
const read = async (k) => { const x = await disk('readonly', (s) => s.get(k)); if (!x?.bytes) return null; disk('readwrite', (s) => s.put({ bytes: x.bytes, at: Date.now() }, k)); return x.bytes; };
async function write(k, bytes) {
  await disk('readwrite', (s) => s.put({ bytes, at: Date.now() }, k)); const list = []; await disk('readonly', (s) => { const q = s.openCursor(); q.onsuccess = () => { const c = q.result; if (c) { list.push([c.key, c.value.at]); c.continue(); } }; });
  list.sort((a, b) => b[1] - a[1]); const old = list.filter(([n], i) => i >= DISK || !n.startsWith(BUILD + '.')); if (old.length) await disk('readwrite', (s) => { for (const [n] of old) s.delete(n); });
}
// may something be made ahead, before it is asked for? Not where memory is short
export const roomy = () => !small() && canWork();
// keep: put it on disk too. spare: by the spare hand. tell: called with the step it is at
export async function forge(recipe, { keep = false, tell, spare = false } = {}) {
  const k = `${BUILD}.${small() ? 's' : 'l'}.${keyOf(recipe)}`; let b = mem.get(k); if (b) { mem.delete(k); mem.set(k, b); if (keep) write(k, b); return b; }
  if (!going.has(k)) going.set(k, (async () => { const had = await read(k); return had ? [had, true] : [await build(recipe, tell, spare ? 1 : 0), false]; })().finally(() => going.delete(k)));
  const [bytes, had] = await going.get(k); b = bytes; mem.set(k, b); while (mem.size > MEM) mem.delete(mem.keys().next().value); if (keep && !had) write(k, b); return b;
}
