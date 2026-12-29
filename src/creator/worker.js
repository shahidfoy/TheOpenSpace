import { build } from './build.js';
// (the lock is let go of only when this worker is no more: forge.js)
onmessage = async ({ data: { id, recipe, how, lock } }) => { if (lock) { postMessage({ here: true }); navigator.locks?.request(lock, () => { postMessage({ held: true }); return new Promise(() => {}); }).catch(() => {}); return; } try { const r = await build(recipe, how, (step) => postMessage({ id, step })); postMessage({ id, ...r }, [r.bytes]); } catch (e) { postMessage({ id, error: String(e?.stack || e) }); } };
