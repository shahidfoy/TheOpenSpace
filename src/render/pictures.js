import * as THREE from 'three';

// PICTURES READ OFF TO THE SIDE. An <img> is unpacked the moment it is first sent to the graphics chip, on the page's own
// time (0.09 s for a big one, 0.15 s on a phone); this unpacks it before it is handed over. Used as a TextureLoader is.
// once: it will never be sent a second time, so the page's own copy goes as soon as the chip has it.
const HOW = { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }; // (what three asks of an <img>)
export function loadPicture(url, onLoad, onError, { once = false } = {}) {
  const t = new THREE.Texture();
  t.flipY = false;
  (async () => {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${url}: ${r.status}`);
    const blob = await r.blob();
    try { t.image = await createImageBitmap(blob, HOW); } catch { // (an older Safari can't be asked for it that way: read as an <img>, or every picture was missing)
      const img = new Image(), at = URL.createObjectURL(blob);
      img.src = at; await img.decode().finally(() => URL.revokeObjectURL(at));
      t.image = img; t.flipY = true;
    }
    if (once) t.onUpdate = () => { t.onUpdate = null; t.image.close?.(); };
    t.needsUpdate = true;
  })().then(() => onLoad?.(t), (e) => { if (onError) onError(e); else console.warn('picture failed to load', e); });
  return t;
}
