import * as THREE from 'three';
import { lean } from '../../lean.js';

// THE DETAIL LIBRARY: what a street's surfaces are like up close, and what the years have left on them. The pictures
// are painted by scripts/build-detail.mjs (which says what each one holds); here they are stacked into two array
// textures that any street material can read. Until they have arrived uDetOn is 0 and a surface draws as it did
// without them: nothing waits for a texture.
//  uDet   512 px, one layer a material (SURF_*), tileable: rgba = slope x, slope y (0.5 flat), roughness, height
//  uWear  1024 px, one layer a mark (WEAR_*): r = tone (0.5 changes nothing), g = that mark's own mask
// A phone takes the wear at half the size and no surfaces: their grain is finer than its pixels, and each one read
// costs it more than it shows.
const SURFACES = ['asphalt', 'concrete', 'tile', 'brick', 'metal', 'paving'];
const WEAR = ['blotch', 'chips', 'cracks', 'tar', 'trench', 'patch', 'oil', 'rubber', 'cover', 'spray', 'tomare'];

// (a neutral texel each: a sampler must have something bound)
const blank = (px, fmt) => { const t = new THREE.DataArrayTexture(new Uint8Array(px), 1, 1, 1); t.format = fmt; t.needsUpdate = true; return t; };
let U = null;

// the uniforms, one set for every material that reads them; the first to ask starts the download
export function detailUniforms() {
  if (U) return U;
  U = {
    uDet: { value: blank([128, 128, 230, 180], THREE.RGBAFormat) }, uWear: { value: blank([128, 0], THREE.RGFormat) },
    uDetOn: { value: new THREE.Vector2(0, 0) }, // (the wear is here, the surfaces are)
  };
  load().catch((e) => console.warn('ground detail failed to load', e)); // (the streets go without)
  return U;
}

// one picture holding cols x rows grey ones: read back and handed over byte by byte
async function planes(name, size, cols, rows) {
  const r = await fetch(`${import.meta.env.BASE_URL}textures/detail/${name}.webp`);
  if (!r.ok) throw new Error(`${name}: ${r.status}`);
  const bmp = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' });
  const c = document.createElement('canvas');
  c.width = size * cols; c.height = size * rows;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return g.getImageData(0, 0, c.width, c.height).data;
}
async function stack(names, prefix, size, cols, rows) {
  const ch = cols * rows, out = new Uint8Array(size * size * ch * names.length);
  await Promise.all(names.map(async (n, l) => {
    const px = await planes(prefix + n, size, cols, rows), W = size * cols;
    let o = size * size * ch * l;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) for (let k = 0; k < ch; k++) out[o++] = px[((y + size * Math.floor(k / cols)) * W + x + size * (k % cols)) * 4];
  }));
  const t = new THREE.DataArrayTexture(out, size, size, names.length);
  t.format = ch === 2 ? THREE.RGFormat : THREE.RGBAFormat;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.unpackAlignment = 1;
  t.anisotropy = lean() ? 2 : 8; // (the ground is nearly always seen at a slant)
  t.onUpdate = () => { t.image.data = null; t.onUpdate = null; }; // (on the graphics chip now: 24 MB let go)
  t.needsUpdate = true;
  return t;
}
async function load() {
  const small = lean();
  U.uWear.value = await stack(WEAR.map((n, i) => i + '-' + n), 'w', small ? 512 : 1024, 2, 1);
  U.uDetOn.value.x = 1;
  if (small) return;
  U.uDet.value = await stack(SURFACES, 's-', 512, 2, 2);
  U.uDetOn.value.y = 1;
}

export const DETAIL_GLSL = /* glsl */ `
uniform highp sampler2DArray uDet; uniform highp sampler2DArray uWear; uniform vec2 uDetOn;
${SURFACES.map((n, i) => `#define SURF_${n.toUpperCase()} ${i}.0`).join('\n')}
${WEAR.map((n, i) => `#define WEAR_${n.toUpperCase()} ${i}.0`).join('\n')}
// a surface at p (metres), its picture m metres wide, k: how much of it shows (0: flat). Returns the two slopes about 0,
// the roughness and the height, all easing to plain as k goes
vec4 surfAt(float layer, vec2 p, float m, float k) {
  return mix(vec4(0.0, 0.0, 0.9, 0.7), texture(uDet, vec3(p / m, layer)) - vec4(0.5, 0.5, 0.0, 0.0), k);
}
// how much of a surface's grain to draw at this distance: gone by the time it is finer than a pixel
float surfNear(float dist, float far) { return uDetOn.y * (1.0 - smoothstep(far * 0.4, far, dist)); }
// one of a street's marks: its picture m metres wide, centred on c, turned by a (radians)
vec2 markAt(vec2 p, vec2 dx, vec2 dy, float layer, vec2 c, float a, vec2 m) {
  mat2 R = mat2(cos(a), -sin(a), sin(a), cos(a));
  vec2 q = R * (p - c) / m;
  if (abs(q.x) > 0.5 || abs(q.y) > 0.5) return vec2(0.5, 0.0);
  return textureGrad(uWear, vec3(q + 0.5, layer), R * dx / m, R * dy / m).rg;
}
`;
