import { build } from './build.js';
onmessage = async ({ data: { id, recipe, how } }) => { try { const r = await build(recipe, how, (step) => postMessage({ id, step })); postMessage({ id, ...r }, [r.bytes]); } catch (e) { postMessage({ id, error: String(e?.stack || e) }); } };
