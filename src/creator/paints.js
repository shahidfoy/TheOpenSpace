// CLOTH PAINT: base tone, folds, seams and prints, all placed by where they are on the body
import { smooth, noise, rgb } from './cloth.js';
// shadows go cooler as they go darker
export const tone = (c, b, k) => { k = Math.max(0, k); c.r = b[0] * k; c.g = b[1] * (k < 1 ? k ** 1.04 : k); c.b = b[2] * (k < 1 ? k ** .84 : k); };
export const line = (d, w) => 1 - smooth(w * .55, w, Math.abs(d));
// soft pulled folds: strongest where cloth bunches (elbows, waist, knees)
export function fold(v, amt = 1, hems = []) { if (v.calm) amt *= 1 - .9 * v.calm; let m = .25; if (v.part === 'arm') m += .9 * Math.exp(-(((v.s - .47) / .16) ** 2)) + .5 * Math.exp(-(((v.s - .95) / .14) ** 2)) + .5 * Math.exp(-(((v.s - .04) / .10) ** 2)); else if (v.part === 'leg') m += .8 * Math.exp(-(((v.l - .47) / .10) ** 2)) + .5 * Math.exp(-(((v.l - .02) / .10) ** 2)) + .5 * Math.exp(-(((v.l - .92) / .10) ** 2)); else m += .55 * Math.exp(-(((v.h - .25) / .20) ** 2)) + .4 * smooth(.09, .15, v.ax) * smooth(.6, .8, v.h); for (const h of hems) m += .6 * Math.exp(-((h / .05) ** 2));
  const arm = v.part === 'arm', x = arm ? v.y * 9 : v.x * 9, y = arm ? v.x * 30 : v.y * 30, z = v.z * 9, sk = noise(v.x * 6, v.y * 6, v.z * 6 + 5) * 3, r = 1 - Math.abs(2 * noise(x + sk, y + sk * 1.5, z) - 1), r2 = 1 - Math.abs(2 * noise(x * 1.9 + 7, y * 1.7 + sk, z * 1.9) - 1); return 1 + amt * m * (-.30 * smooth(.80, .97, r) - .14 * smooth(.85, .98, r2) + .10 * smooth(.60, .72, r) * (1 - smooth(.74, .82, r))); }
// a stitched seam: a dark line with a light edge
export const seam = (d, w = .0016) => 1 - .38 * line(d, w) + .10 * line(d - w * 1.6, w);
// a weave too fine to notice until it is missing
export const weave = (v, k = .03) => 1 + k * (noise(v.x * 900, v.y * 900, v.z * 900) - .5) * 2;
// small letters, drawn once and stamped on flat
const cache = new Map();
export function stamp(text, font = '900 120px Arial Black, Arial', w = 1024, h = 256, draw) { const k = text + font; if (cache.has(k)) return cache.get(k); const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; if (draw) draw(g, w, h); else g.fillText(text, w / 2, h / 2); const d = g.getImageData(0, 0, w, h).data, f = (u, v) => { if (u < 0 || v < 0 || u >= 1 || v >= 1) return 0; return d[(Math.floor(v * h) * w + Math.floor(u * w)) * 4 + 3] / 255; }; cache.set(k, f); return f; }
export { rgb, smooth, noise };
