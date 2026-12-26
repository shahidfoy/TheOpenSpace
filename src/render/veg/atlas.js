import * as THREE from 'three';
import { loadPicture } from '../pictures.js';

// THE FOLIAGE ATLAS: every leaf, frond, blossom, blade and bark the plants use, in one texture, so one material draws
// every species and the ivy. The leaves are modelled one by one and photographed from above by blender/build_foliage.py
// (public/textures/veg): soft painted tints, two tones per leaf, no outline and no light of their own. A second, smaller
// texture holds the leaves' normals (red, green) and how open each lies (blue), which the street's leaf shader
// (osm/shading/props.js) breaks the light up with. Phones read a half-size colour atlas.

const W = 2048, H = 2560;
// each cell: x, y (from the top), width, height in pixels; the same table as CELLS in blender/build_foliage.py
export const SLOT = {
  broad: [0, 0, 512, 512], broad2: [512, 0, 512, 512], ginkgo: [1024, 0, 512, 512], plane: [1536, 0, 512, 512],
  maple: [0, 512, 512, 512], blossom: [512, 512, 512, 512], small: [1024, 512, 512, 512], needle: [1536, 512, 512, 512],
  bamboo: [0, 1024, 512, 512], tropical: [512, 1024, 512, 512], olive: [1024, 1024, 512, 512], ivy: [1536, 1024, 512, 512],
  frond: [0, 1536, 256, 512], strand: [256, 1536, 128, 512], strand2: [384, 1536, 128, 512],
  grass: [512, 1536, 512, 256], weeds: [512, 1792, 256, 256], sprig: [768, 1792, 256, 256], flowers: [1024, 1536, 512, 512],
  fern: [1536, 1536, 256, 256], hedge: [1792, 1536, 256, 256], moss: [1536, 1792, 512, 256],
};
// the bark strips along the bottom of the sheet: x, width
export const BARK = {
  brown: [0, 256], pine: [256, 256], birch: [512, 256], palm: [768, 256], grey: [1024, 256], plane: [1280, 256],
  bamboo: [1536, 128], cactus: [1664, 128], vine: [1792, 128], stem: [1920, 128],
};

// (lu, lv) in a cell (0..1, lv up) → atlas uv
export function slotUV([x, y, w, h], lu, lv) {
  const m = 2; // (px kept clear of the next cell)
  return [(x + m + lu * (w - 2 * m)) / W, 1 - (y + h - m - lv * (h - 2 * m)) / H];
}
// a bark strip: u across it (0..1), v along (any length: it runs up the strip and back down, so it never jumps)
export function barkUV([x, w], u, v) {
  const t = Math.abs(((v % 2) + 2) % 2 - 1);
  return slotUV([x, 2048, w, 512], u, 1 - t);
}

const phone = () => /Android|iPhone|iPad/i.test(navigator.userAgent) || (matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) < 600);
function load(file) {
  const t = loadPicture(`${import.meta.env.BASE_URL}textures/veg/${file}`, null, null, { once: true });
  t.anisotropy = 4;
  return t; // (until it is in, its alpha reads 0: no plants, rather than black cards)
}
let tex = null, nrm = null;
export function foliageAtlas() {
  if (tex) return tex;
  tex = load(phone() ? 'leaves-s.webp' : 'leaves.webp');
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
export function foliageNormals() { return (nrm ||= load('leaves-n.webp')); }
