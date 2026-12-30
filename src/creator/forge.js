// CHARACTERS MADE TO ORDER: forge(recipe) gives the finished model's bytes. It is built in the background, so nothing on the screen stops for it,
// and kept: the last few in memory, those you play as on this device's disk, so that the next time takes no building at all.
import { keyOf } from './recipe.js';
export const BUILD = 147; // (one more whenever the builder makes something else of the same recipe: what is on disk is then made anew)
const DB = 'openspace-made', MEM = 4, DISK = 16, mem = new Map(), going = new Map();
export const small = () => matchMedia?.('(pointer: coarse)').matches || (navigator.deviceMemory || 8) <= 4;
// (two hands: one for what is on the screen, and a spare for what may be asked for next)
let seq = 0; const hands = [null, null], waits = new Map();
const canWork = () => { try { return typeof Worker === 'function' && typeof OffscreenCanvas === 'function' && !!new OffscreenCanvas(1, 1).getContext('2d'); } catch { return false; } };
// A phone short of memory stops a worker without a word to the page, and whoever waits for it would wait for ever. So the worker holds
// a lock for as long as it lives (worker.js) and the page asks for the same one: it is given the lock the moment the worker is gone
const QUIET = { small: 45000, large: 25000 }, TURNS = { small: 10, large: 40 }; // (ms without a sign of life before it is given up. Characters made before a fresh worker takes over: an old one has gathered memory)
function start(h) {
  const worker = (hands[h] = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })), lock = `openspace-builder-${Math.random().toString(36).slice(2)}`; worker.turns = 0;
  worker.onmessage = ({ data: m }) => {
    if (m.here) { worker.here = true; worker.arrived?.(); return; }
    if (m.held) { navigator.locks.request(lock, () => stop(h, worker, 'it was stopped by the device')).catch(() => {}); return; }
    const w = waits.get(m.id); if (!w) return; if (m.step) { listen(m.id, w); return w.tell?.(m.step); } done(m.id, w); m.error ? w.no(new Error(m.error)) : w.ok(m.bytes);
  };
  worker.onerror = (e) => stop(h, worker, e.message || 'unknown'); worker.postMessage({ lock }); return worker;
}
// AN OLD ONE IS ONLY SENT HOME WHEN THE NEW ONE HAS ANSWERED. If the game was updated since this page was opened, its old files are gone from the
// server and no new builder can be had: every choice after that failed, for good. The old one simply carries on then
const ready = [null, null], busy = (w) => [...waits.values()].some((x) => x.worker === w);
function renew(h) {
  const old = hands[h], w = start(h); hands[h] = old; old.turns = 0;
  w.arrived = () => { if (hands[h] !== old) return w.terminate(); /* (let go of meanwhile) */ ready[h] = w; relieve(h); };
}
// (not while the old one is at work: it finishes that first)
function relieve(h) { const w = ready[h], old = hands[h]; if (!w || !old || busy(old)) return; ready[h] = null; hands[h] = w; old.terminate(); }
const done = (id, w) => { clearTimeout(w.late); waits.delete(id); };
const listen = (id, w) => { clearTimeout(w.late); w.late = setTimeout(() => stop(w.h, w.worker, 'no answer'), QUIET[small() ? 'small' : 'large']); };
// this worker is finished with: whoever waits for it is told
function stop(h, worker, why) { worker.terminate(); const gone = !worker.here; if (ready[h] === worker) ready[h] = null; if (hands[h] === worker) { hands[h] = null; ready[h]?.terminate(); ready[h] = null; } for (const [id, w] of [...waits]) if (w.worker === worker) { done(id, w); w.no(Object.assign(new Error('the builder stopped: ' + why), { gone })); } }
// the builder holds a good deal of memory: let go of it when nobody is making characters
export function rest() { if (waits.size) return; for (const h of [0, 1]) if (hands[h]) stop(h, hands[h], 'rest'); }
const ask = (recipe, how, tell, h) => new Promise((ok, no) => { if (!hands[h]) start(h); const id = ++seq, w = { ok, no, tell, h, worker: hands[h] }; w.worker.turns++; waits.set(id, w); listen(id, w); w.worker.postMessage({ id, recipe, how }); });
async function build(recipe, tell, h) {
  const how = small() ? { size: 512, keep: 14 } : { size: 1024, keep: 40 };
  if (!canWork()) return import('./build.js').then((m) => m.build(recipe, how, tell)).then((r) => r.bytes);
  const tired = () => { relieve(h); const w = hands[h]; if (w && w.turns >= TURNS[small() ? 'small' : 'large'] && !busy(w)) renew(h); };
  try { const b = await ask(recipe, how, tell, h); tired(); return b; } catch (e) {
    // once more, with a fresh worker that remembers next to nothing
    console.warn('the builder is started again:', e.message); if (hands[h]) stop(h, hands[h], 'it went wrong'); const b = await ask(recipe, { ...how, keep: 2 }, tell, h); return b;
  }
}
// ---- on this device ---- (a browser that will not have it simply builds each time)
let db = null; const open = () => (db ||= new Promise((ok, no) => { const q = indexedDB.open(DB, 1); q.onupgradeneeded = () => q.result.createObjectStore('vrm'); q.onsuccess = () => { q.result.onclose = () => { db = null; }; ok(q.result); }; q.onerror = () => no(q.error); }).catch(() => null));
// (a phone's browser sometimes never answers about its disk: it is not waited for)
const disk = (mode, f) => { let late; return Promise.race([ondisk(mode, f), new Promise((ok) => { late = setTimeout(ok, 4000, null); })]).finally(() => clearTimeout(late)); };
const ondisk = async (mode, f) => { try { const d = await open(); if (!d) return null; return await new Promise((ok) => { const t = d.transaction('vrm', mode), q = f(t.objectStore('vrm')); let out = null; if (q) q.onsuccess = () => { out = q.result; }; t.oncomplete = () => ok(out); t.onerror = t.onabort = () => ok(null); }); } catch { return null; } };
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
