// THE FREE MODELS' FILES, each fetched once and kept. The published game has a packed copy beside each one, a third of the size (`<file>.gz`, made by
// the build: vite.config.js), as the host sends .vrm files as they are. Where that copy cannot be had or unpacked, the plain file does
const PACKED = !!import.meta.env?.PROD, had = new Map();
const is = (b, ...m) => b.byteLength > 4 && new Uint8Array(b, 0, m.length).every((x, i) => x === m[i]), glb = (b) => is(b, 0x67, 0x6c, 0x54, 0x46);
const get = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.arrayBuffer(); };
// (told by what is in it, not by its name: a host may unpack it on the way, or answer with a page where there is no such file)
async function unpacked(url) {
  if (typeof DecompressionStream !== 'function') return null;
  try { let b = await get(url + '.gz'); if (is(b, 0x1f, 0x8b)) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); return glb(b) ? b : null; } catch { return null; }
}
// → its bytes, which are everybody's: not to be written to. (one that could not be had is asked for again the next time)
export function fileOf(url, packed = PACKED) {
  let p = had.get(url); if (!p) { p = (async () => (packed && (await unpacked(url))) || get(url))(); had.set(url, p); p.catch(() => had.delete(url)); } return p;
}
