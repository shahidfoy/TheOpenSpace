import * as THREE from 'three';
import { nightSign } from './signLight.js';

// THE 109: what is on the silver cylinder at the top of the Scramble's west street. The survey has its shape; its name
// round the crown, the poster hung down its front, the slot windows and the pink sign over the door are put on here, in
// the square's frame. The poster is changed every day: seven art prints of the game's own characters, one for each day of
// the week (scripts/posters/shoot.js).
const C = [-134.9, -7.3], R = 5.95, FRONT = Math.atan2(7.3, 134.9); // its middle, a little over its radius, and the way it faces: the crossing
const BASE = 16.2;
// what its door sign throws on the street (nightLights.js), in the square's metres
export const LIGHTS_109 = [{ x: C[0] + Math.cos(FRONT) * 9, y: BASE + 4, z: C[1] + Math.sin(FRONT) * 9, color: new THREE.Color('#ff3f9e'), k: 0.9, r: 17 }];

function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
// a panel bent round the cylinder: from angle a0 to a1 (as you face it, left to right), y0 to y1
function band(a0, a1, y0, y1, r = R, n = 24) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++) { const u = i / n, a = FRONT - (a0 + (a1 - a0) * u); for (const v of [0, 1]) { pos.push(C[0] + Math.cos(a) * r, y0 + (y1 - y0) * v, C[1] + Math.sin(a) * r); uv.push(u, v); } if (i) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); } }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}
const mesh = (g, map, opts = {}, keep = 0.5, tube = 0) => { const m = new THREE.Mesh(g, nightSign(new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide, ...opts }), keep, tube)); m.frustumCulled = false; return m; };

export function tower109(U) {
  const G = new THREE.Group(); G.name = 'tower-109';
  const red = '#e02b20';
  // the crown: SHIBUYA small over the figures, on a pale ring, red and edged so they stand off it
  const crown = canvas(1024, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.font = '900 74px "Arial Black", "Segoe UI", sans-serif'; g.lineWidth = 12; g.strokeStyle = '#ffffff'; g.fillStyle = red;
    [...'SHIBUYA'].forEach((c, i) => { const x = w / 2 + (i - 3) * 92, y = 74 + (i - 3) ** 2 * 3.2; g.strokeText(c, x, y); g.fillText(c, x, y); });
    g.font = 'italic 900 350px "Arial Black", "Segoe UI", sans-serif'; g.lineWidth = 26; g.strokeStyle = '#ffffff'; g.strokeText('109', w / 2 - 14, 326, 900); g.fillStyle = '#8f1712'; g.fillText('109', w / 2 - 6, 334, 900); g.fillStyle = red; g.fillText('109', w / 2 - 14, 326, 900);
  });
  const top = mesh(band(-0.92, 0.92, 58.6, 65.4, R + 0.12), crown, { transparent: true }, 0.5, 1.5); // (its white outline is the tube)
  G.add(top);
  // the ring lines of its panels are the survey's; the poster, two thirds of the way up
  const bill = mesh(band(-0.66, 0.66, 42.5, 57, R + 0.08), null, { color: 0xd9dbdd }), M = bill.material;
  let up = -1;
  const hang = () => { // (a new day while you play: a new one)
    const day = new Date().getDay();
    if (day === up) return;
    up = day;
    new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}plateau/shibuya/posters/${day}.webp`, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; M.map?.dispose(); M.map = t; M.needsUpdate = true; });
  };
  // (lit from below at night, not a lamp itself: at full white the bloom swallowed it. signLight.js holds it back)
  let seen = 0; bill.onBeforeRender = () => {
    if (performance.now() > seen) { seen = performance.now() + 60000; hang(); }
  };
  G.add(bill);
  // slot windows down its front, every floor, each with a small hood
  const slot = new THREE.MeshBasicMaterial({ color: 0x23282e, side: THREE.DoubleSide }), hood = new THREE.MeshLambertMaterial({ color: 0xb9bcc0, side: THREE.DoubleSide });
  for (let i = 0; i < 4; i++) { const y = 26 + i * 4; for (const [g, m] of [[band(-0.24, 0.24, y, y + 0.85, R + 0.03, 8), slot], [band(-0.27, 0.27, y + 0.85, y + 1.1, R + 0.3, 8), hood]]) { const o = new THREE.Mesh(g, m); o.frustumCulled = false; G.add(o); } }
  // the pink sign over the door
  const door = canvas(1024, 256, (g, w, h) => {
    const l = g.createLinearGradient(0, 0, w, 0); l.addColorStop(0, '#ff4f9a'); l.addColorStop(1, '#c03bd0'); g.fillStyle = l; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.18)'; for (let x = 0; x < w; x += 48) g.fillRect(x, 0, 20, h);
    g.strokeStyle = '#ffffff'; g.lineWidth = 7; g.strokeRect(14, 14, w - 28, h - 28); // (the tube round it)
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f4efe2'; g.font = 'italic 900 170px "Arial Black", sans-serif'; g.fillText('109', w / 2, 112); g.font = '800 40px "Segoe UI", sans-serif'; g.fillText('SHIBUYA', w / 2, 220);
  });
  const over = mesh(band(-0.85, 0.85, BASE + 4.2, BASE + 7, R + 0.25), door, {}, 0.5, 1.7);
  G.add(over);
  return G;
}
