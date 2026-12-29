// The pictures of a model that is finished with. A browser frees a decoded picture (ImageBitmap) when it gets round to it, which with one
// model after another is too late for a phone: they are closed here. Only for a model that shares none of its pictures
export function letGo(root) {
  const seen = new Set(), look = (t) => { const i = t?.isTexture && t.image; if (i && typeof i.close === 'function') seen.add(i); };
  root.traverse((o) => { for (const m of [].concat(o.material || [])) { for (const k in m) look(m[k]); for (const k in m.uniforms || {}) look(m.uniforms[k]?.value); } });
  for (const i of seen) i.close(); return seen.size;
}
