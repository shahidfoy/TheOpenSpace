// REAL COLOURS FROM PLATEAU'S PHOTO TEXTURES. The textured LOD2 buildings carry oblique aerial photos of every wall
// and roof. The game doesn't draw the photos (they show real shop signs and brand marks, and they'd clash with the
// toon look); it takes from them what each face is made of: its colour, and how much of it is window. That's what
// makes Shibuya's blocks read as themselves: the white tile, the brown brick, the black glass, the silver towers.
import sharp from 'sharp';

const cache = new Map(); // texture → decoded RGB
export async function decode(texture) {
  let p = cache.get(texture);
  if (!p) {
    p = sharp(Buffer.from(texture.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true })
      .then(({ data, info }) => ({ data, w: info.width, h: info.height }));
    cache.set(texture, p);
  }
  return p;
}
export function forget() { cache.clear(); }

const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

// a triangle's material, from points spread over it in the photo: { rgb (sRGB 0..1), glass (0..1) }, or null.
// The colour is that of the lighter part of the face (its wall, its frames), not the mean: windows and shadow
// would make every wall dark grey. The glass share is how much of the face is clearly darker than that.
export function sampleTri(img, uv, a, b, c, area) {
  const n = Math.min(96, 10 + Math.floor(area * 0.6));
  const S = [];
  const ua = uv[a * 2], va = uv[a * 2 + 1], ub = uv[b * 2], vb = uv[b * 2 + 1], uc = uv[c * 2], vc = uv[c * 2 + 1];
  // (a fixed low-discrepancy spread of barycentric points, a little inside the edges: edges bleed in the atlas)
  for (let k = 0; k < n; k++) {
    let s = ((k * 0.618034) % 1), t = ((k * 0.754878 + 0.5) % 1);
    if (s + t > 1) { s = 1 - s; t = 1 - t; }
    s = 0.06 + s * 0.88; t = 0.06 + t * 0.88;
    const w = 1 - s - t;
    if (w < 0.03) continue;
    const u = ua * w + ub * s + uc * t, v = va * w + vb * s + vc * t;
    const x = Math.min(img.w - 1, Math.max(0, Math.floor((u - Math.floor(u)) * img.w)));
    const y = Math.min(img.h - 1, Math.max(0, Math.floor((v - Math.floor(v)) * img.h)));
    const o = (y * img.w + x) * 3;
    const r = img.data[o] / 255, g = img.data[o + 1] / 255, bl = img.data[o + 2] / 255;
    if (r + g + bl < 0.02) continue; // (the atlas' black padding)
    S.push([r, g, bl, lum(r, g, bl)]);
  }
  if (S.length < 4) return null;
  S.sort((p, q) => p[3] - q[3]);
  const lo = Math.floor(S.length * 0.45), hi = Math.max(lo + 1, Math.floor(S.length * 0.92));
  let r = 0, g = 0, bl = 0;
  for (let k = lo; k < hi; k++) { r += S[k][0]; g += S[k][1]; bl += S[k][2]; }
  const m = hi - lo;
  r /= m; g /= m; bl /= m;
  const L = lum(r, g, bl);
  let dark = 0;
  for (const p of S) if (p[3] < L * 0.55) dark++;
  return { rgb: [r, g, bl], glass: dark / S.length, w: area };
}

// a building's faces' samples made consistent: the photos' own sun and shade lifted (the game lights the faces
// itself), each face kept near the building's own colour unless it is clearly a different material
export function settle(faces) {
  const walls = faces.filter((f) => f.s && !f.roof);
  if (!walls.length) return;
  const Ls = walls.map((f) => [lum(...f.s.rgb), f.s.w]).sort((p, q) => p[0] - q[0]);
  let tot = 0;
  for (const [, w] of Ls) tot += w;
  let acc = 0, Lref = Ls[Ls.length - 1][0];
  for (const [l, w] of Ls) { acc += w; if (acc >= tot * 0.7) { Lref = l; break; } }
  for (const f of walls) {
    const l = lum(...f.s.rgb);
    const k = l > 1e-3 ? Math.min(2.2, Math.max(1, (Lref * 0.92) / l)) : 1; // (shaded faces up toward the sunlit ones)
    f.s.rgb = f.s.rgb.map((v) => Math.min(1, v * k));
  }
}
