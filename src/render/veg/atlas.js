import * as THREE from 'three';

// THE FOLIAGE ATLAS: every leaf, frond, blossom, blade and bark the plants use, painted once at start-up into one
// 2048 px texture (4 x 4 slots of 512 px), in the street's art direction (docs/EARTH_ART_DIRECTION.md): flat colour
// blocks in three tones per leaf (a shadowed back layer, a mid layer, sunlit front leaves with a hard-edged
// highlight), a thin outline tinted darker than the leaf rather than black, and vivid accents only in the blossoms
// and flowers. The lighting on top comes from the plant's own normals (foliage.js), so these only carry colour and
// silhouette. One texture for every species and the ivy keeps them all in one material.

export const SLOT = {
  broad: 0, ginkgo: 1, maple: 2, blossom: 3, small: 4, needle: 5, frond: 6, bamboo: 7,
  tropical: 8, olive: 9, grass: 10, ivy: 11, strand: 12, flowers: 13, bark: 14, fern: 15,
};
// the bark slot holds 8 strips side by side
export const BARK = { brown: 0, pine: 1, birch: 2, bamboo: 3, palm: 4, cactus: 5, grey: 6, vine: 7 };

const N = 2048, C = 512;

// (lu, lv) in a slot (0..1, lv up) → atlas uv
export function slotUV(slot, lu, lv) {
  const col = slot % 4, row = Math.floor(slot / 4);
  const m = 0.004;
  lu = m + lu * (1 - 2 * m); lv = m + lv * (1 - 2 * m);
  return [(col + lu) / 4, (3 - row + lv) / 4];
}
// a bark strip: u across it (0..1), v along (0..1)
export function barkUV(strip, u, v) { return slotUV(SLOT.bark, (strip + 0.1 + u * 0.8) / 8, v); }

let tex = null;
export function foliageAtlas() {
  if (tex) return tex;
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const g = cv.getContext('2d');
  g.clearRect(0, 0, N, N);
  for (const [name, slot] of Object.entries(SLOT)) {
    const col = slot % 4, row = Math.floor(slot / 4);
    g.save();
    g.translate(col * C, row * C);
    g.beginPath(); g.rect(0, 0, C, C); g.clip();
    PAINT[name]?.(g, rng(slot * 977 + 13));
    g.restore();
  }
  tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

// ---------------------------------------------------------------- painting helpers
function rng(s) { return () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const css = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

// leaf outlines, drawn along +y from the origin, length 1
const SHAPES = {
  // a pointed oval
  oval(g, w) { g.moveTo(0, 0); g.bezierCurveTo(w, 0.25, w * 0.9, 0.75, 0, 1); g.bezierCurveTo(-w * 0.9, 0.75, -w, 0.25, 0, 0); },
  // a long narrow blade (bamboo, olive)
  lance(g, w) { g.moveTo(0, 0); g.quadraticCurveTo(w, 0.35, 0, 1); g.quadraticCurveTo(-w, 0.35, 0, 0); },
  // ginkgo's fan
  fan(g, w) { g.moveTo(0, 0); g.lineTo(-w, 0.85); g.quadraticCurveTo(-w * 0.5, 1.05, -0.04, 0.88); g.lineTo(0, 0.95); g.lineTo(0.04, 0.88); g.quadraticCurveTo(w * 0.5, 1.05, w, 0.85); g.closePath(); },
  // a five-pointed maple leaf
  maple(g, w) {
    const P = [[0, 0], [0.12, 0.3], [0.48 * w * 2, 0.36], [0.24, 0.5], [0.4 * w * 2, 0.8], [0.1, 0.62], [0, 1], [-0.1, 0.62], [-0.4 * w * 2, 0.8], [-0.24, 0.5], [-0.48 * w * 2, 0.36], [-0.12, 0.3]];
    g.moveTo(...P[0]); for (const p of P.slice(1)) g.lineTo(...p); g.closePath();
  },
  // ivy: a broad three-lobed heart
  ivy(g, w) {
    g.moveTo(0, 0); g.bezierCurveTo(w * 1.1, -0.05, w * 1.3, 0.45, w * 0.55, 0.55);
    g.quadraticCurveTo(w * 0.5, 0.85, 0, 1); g.quadraticCurveTo(-w * 0.5, 0.85, -w * 0.55, 0.55);
    g.bezierCurveTo(-w * 1.3, 0.45, -w * 1.1, -0.05, 0, 0);
  },
  // a needle bundle: drawn as a thin fan of strokes elsewhere; here a slim spike
  needle(g, w) { g.moveTo(-w * 0.2, 0); g.lineTo(0, 1); g.lineTo(w * 0.2, 0); g.closePath(); },
  // a grass blade
  blade(g, w) { g.moveTo(-w, 0); g.quadraticCurveTo(-w * 0.6, 0.6, 0.15, 1); g.quadraticCurveTo(w * 0.2, 0.5, w, 0); g.closePath(); },
  // a big split tropical leaf (monstera-like): a heart with slots cut by the painter after
  tropical(g, w) { g.moveTo(0, 0); g.bezierCurveTo(w * 1.4, 0.05, w * 1.2, 0.85, 0, 1); g.bezierCurveTo(-w * 1.2, 0.85, -w * 1.4, 0.05, 0, 0); },
};

// one leaf at (x, y) of length L, pointing at angle a (0: up the canvas), in colour col with outline ol, and a
// hard-edged highlight down one side when hi is given
function leaf(g, shape, x, y, L, w, a, col, ol, hi = null, vein = null) {
  g.save();
  g.translate(x, y); g.rotate(Math.PI + a); g.scale(L, L);
  g.beginPath(); SHAPES[shape](g, w);
  g.fillStyle = col; g.fill();
  if (hi) {
    g.save(); g.clip();
    g.beginPath(); g.moveTo(0, 0.05); g.quadraticCurveTo(w * 0.9, 0.4, 0.02, 0.98); g.lineTo(w * 1.5, 1); g.lineTo(w * 1.5, 0); g.closePath();
    g.fillStyle = hi; g.fill();
    g.restore();
  }
  if (vein) { g.beginPath(); g.moveTo(0, 0.04); g.lineTo(0, 0.9); g.strokeStyle = vein; g.lineWidth = 1.4 / L; g.stroke(); }
  if (ol) { g.beginPath(); SHAPES[shape](g, w); g.strokeStyle = ol; g.lineWidth = 1.6 / L; g.stroke(); }
  g.restore();
}

// a clump: leaves bursting out of a centre, in three layers (shadow, mid, lit), the outer ones longest
// pal: { dark, mid, light, hi, ol }; o: { shape, n, L, w, r (spread 0..0.5 of the slot), stem }
function clump(g, R, pal, o) {
  const cx = C / 2, cy = C / 2, rad = (o.r ?? 0.42) * C;
  const D = hex(pal.dark), M = hex(pal.mid), Lc = hex(pal.light), H = hex(pal.hi), O = hex(pal.ol);
  const layers = [[0.45, D, 1.0], [0.35, M, 0.85], [0.2, Lc, 0.7]];
  for (const [share, base, reach] of layers) {
    const n = Math.round(o.n * share);
    for (let i = 0; i < n; i++) {
      const ang = R() * Math.PI * 2, d = Math.sqrt(R()) * rad * reach * 0.62;
      const x = cx + Math.sin(ang) * d, y = cy - Math.cos(ang) * d;
      const L = o.L * C * (0.7 + R() * 0.5) * (0.75 + 0.5 * d / rad);
      const a = ang + (R() - 0.5) * 0.9;
      const col = mix(base, base === Lc ? H : M, R() * 0.25);
      const lit = base === Lc ? css(mix(H, [255, 255, 240], 0.15)) : base === M && R() < 0.4 ? css(mix(M, Lc, 0.6)) : null;
      leaf(g, o.shape, x, y, L, o.w, a, css(col), css(O, 0.75), lit, o.vein ? css(mix(col, O, 0.45), 0.7) : null);
    }
  }
}

// ---------------------------------------------------------------- each slot
const PAINT = {
  // zelkova and oak: rich mid greens
  broad: (g, R) => clump(g, R, { dark: '#1f4a2c', mid: '#3d7a3a', light: '#6aa847', hi: '#a9d667', ol: '#163a24' }, { shape: 'oval', n: 110, L: 0.15, w: 0.42, vein: true }),
  ginkgo: (g, R) => clump(g, R, { dark: '#2c5422', mid: '#558a32', light: '#86b844', hi: '#c8e27e', ol: '#21401a' }, { shape: 'fan', n: 100, L: 0.13, w: 0.5 }),
  // Japanese maple: crimson to orange (the green maple uses broad)
  maple: (g, R) => clump(g, R, { dark: '#6a1626', mid: '#b02a2f', light: '#e0523a', hi: '#ffa070', ol: '#4c0f1c' }, { shape: 'maple', n: 95, L: 0.15, w: 0.5 }),
  // cherry blossom: pink clusters with a few fresh leaves, five-petal flowers
  blossom: (g, R) => {
    clump(g, R, { dark: '#c56a8e', mid: '#f0a0bd', light: '#ffd0df', hi: '#fff3f7', ol: '#a24e74' }, { shape: 'oval', n: 70, L: 0.09, w: 0.7 });
    for (let i = 0; i < 70; i++) {
      const a = R() * 6.28, d = Math.sqrt(R()) * C * 0.36, x = C / 2 + Math.sin(a) * d, y = C / 2 - Math.cos(a) * d, s = C * (0.025 + R() * 0.02);
      g.fillStyle = R() < 0.5 ? '#ffe4ee' : '#ffc2d6';
      for (let p = 0; p < 5; p++) { const pa = p * 1.2566 + a; g.beginPath(); g.ellipse(x + Math.sin(pa) * s * 0.6, y - Math.cos(pa) * s * 0.6, s * 0.55, s * 0.38, pa, 0, 6.28); g.fill(); }
      g.fillStyle = '#d8507a'; g.beginPath(); g.arc(x, y, s * 0.22, 0, 6.28); g.fill();
    }
  },
  // small round leaves: birch, cherry in leaf, scrub
  small: (g, R) => clump(g, R, { dark: '#2f5a26', mid: '#5c943a', light: '#8fc251', hi: '#cde98a', ol: '#244a20' }, { shape: 'oval', n: 150, L: 0.1, w: 0.55 }),
  // pine and fir: dark blue-green needle tufts
  needle: (g, R) => {
    const pal = [hex('#123528'), hex('#1f4d36'), hex('#2f6a45'), hex('#5c9460')];
    for (let i = 0; i < 46; i++) {
      const a = R() * 6.28, d = Math.sqrt(R()) * C * 0.27, x = C / 2 + Math.sin(a) * d, y = C / 2 - Math.cos(a) * d;
      const layer = Math.min(3, Math.floor(i / 12)), col = pal[layer];
      const n = 16 + Math.floor(R() * 10), L = C * (0.09 + R() * 0.06);
      for (let k = 0; k < n; k++) {
        const na = a + (k / n - 0.5) * 2.4 + (R() - 0.5) * 0.3;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(na) * L, y - Math.cos(na) * L);
        g.strokeStyle = css(mix(col, pal[Math.min(3, layer + 1)], R() * 0.5)); g.lineWidth = 3 + R() * 2.5; g.lineCap = 'round'; g.stroke();
      }
    }
  },
  // one palm frond along the slot's height: a curved rachis with leaflets drooping off both sides
  frond: (g, R) => {
    const D = hex('#2c5a2a'), M = hex('#4f8a36'), Lc = hex('#7fb54a'), O = hex('#1f4222');
    for (let i = 0; i < 46; i++) {
      const t = 0.06 + (i / 46) * 0.9, y = C * (1 - t), x = C / 2 + Math.sin(t * 3) * 6;
      const len = C * 0.46 * Math.sin(Math.min(1, t * 1.15) * Math.PI) ** 0.6;
      for (const s of [-1, 1]) {
        const col = i % 3 === 0 ? D : i % 3 === 1 ? M : Lc;
        leaf(g, 'lance', x, y, len, 0.09, s * (1.2 - t * 0.55), css(col), css(O, 0.7), i % 3 === 2 ? css(mix(Lc, [230, 250, 170], 0.5)) : null);
      }
    }
    g.beginPath(); g.moveTo(C / 2, C); g.quadraticCurveTo(C / 2 + 10, C / 2, C / 2, C * 0.03);
    g.strokeStyle = '#6b7a3a'; g.lineWidth = 7; g.stroke();
  },
  bamboo: (g, R) => clump(g, R, { dark: '#2d5e2c', mid: '#53923b', light: '#8bc456', hi: '#d1ef94', ol: '#1f4620' }, { shape: 'lance', n: 90, L: 0.21, w: 0.17, vein: true }),
  tropical: (g, R) => {
    clump(g, R, { dark: '#0f4a2e', mid: '#1f7a45', light: '#3fa85a', hi: '#8fe08a', ol: '#0b3a23' }, { shape: 'tropical', n: 26, L: 0.3, w: 0.42, vein: true, r: 0.45 });
    // monstera slits: cut back to transparent
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 60; i++) { const x = R() * C, y = R() * C; g.beginPath(); g.ellipse(x, y, 3, 16, R() * 3, 0, 6.28); g.fill(); }
    g.globalCompositeOperation = 'source-over';
  },
  olive: (g, R) => clump(g, R, { dark: '#3d4f3a', mid: '#6f8064', light: '#a3b192', hi: '#d9e2c6', ol: '#2c3a2a' }, { shape: 'lance', n: 140, L: 0.12, w: 0.2 }),
  // grass: a tuft of blades from the bottom edge
  grass: (g, R) => {
    const pal = [hex('#1f4420'), hex('#33682a'), hex('#4f8f36'), hex('#7cb04a')];
    for (let i = 0; i < 90; i++) {
      const x = C * (0.12 + R() * 0.76), L = C * (0.45 + R() * 0.5), lay = Math.min(3, Math.floor(i / 23));
      g.save(); g.translate(x, C); g.rotate((R() - 0.5) * 0.6); g.scale(L, -L);
      g.beginPath(); SHAPES.blade(g, 0.025 + R() * 0.02); g.fillStyle = css(pal[lay]); g.fill(); g.restore();
    }
  },
  // ivy: a mat of glossy dark hearts filling the slot (thinning to its edges), so neighbouring cards on a wall
  // overlap into one continuous mass, with a little bright new growth on top
  ivy: (g, R) => {
    const pal = [hex('#123826'), hex('#1d4f31'), hex('#2d6a3a'), hex('#4a8a44')], O = hex('#0c2a1b'), H = hex('#8cc060');
    for (let layer = 0; layer < 4; layer++) {
      const n = [70, 60, 45, 22][layer];
      for (let i = 0; i < n; i++) {
        const a = R() * 6.28, d = Math.sqrt(R()) * C * 0.47, x = C / 2 + Math.cos(a) * d, y = C / 2 + Math.sin(a) * d;
        const L = C * (0.12 + R() * 0.07) * (1 - 0.35 * d / (C * 0.47));
        const col = pal[layer], lit = layer >= 2 && R() < 0.55 ? css(mix(pal[layer], H, 0.55)) : null;
        leaf(g, 'ivy', x, y, L, 0.55, (R() - 0.5) * 2.2, css(mix(col, pal[Math.min(3, layer + 1)], R() * 0.3)), css(O, 0.8), lit, css(mix(col, O, 0.5), 0.7));
      }
    }
  },
  // a hanging strand: a vine down the slot, leaves overlapping all along it
  strand: (g, R) => {
    const pal = [hex('#163f29'), hex('#245a34'), hex('#3a7a40'), hex('#6aa652')], O = hex('#0e2c1c');
    const x0 = C / 2;
    g.beginPath(); g.moveTo(x0, 0);
    for (let y = 0; y <= C; y += 16) g.lineTo(x0 + Math.sin(y * 0.03) * 10, y);
    g.strokeStyle = '#3d4d26'; g.lineWidth = 5; g.stroke();
    for (let pass = 0; pass < 2; pass++) for (let y = 6; y < C - 8; y += 9 + R() * 6) {
      const x = x0 + Math.sin(y * 0.03) * 10, s = R() < 0.5 ? -1 : 1, col = pal[pass * 2 + Math.floor(R() * 2)];
      const L = C * (0.13 + R() * 0.08) * (1 - 0.4 * y / C);
      leaf(g, 'ivy', x + s * 4, y, L, 0.55, s * (2.0 + R() * 0.9), css(col), css(O, 0.75), pass && R() < 0.35 ? css(mix(pal[3], [200, 230, 150], 0.3)) : null);
    }
  },
  // flowering shrub: leaves under bright little flowers in a few colours
  flowers: (g, R) => {
    clump(g, R, { dark: '#24502c', mid: '#3f7c3c', light: '#68a84c', hi: '#b2dc7a', ol: '#1a3c22' }, { shape: 'oval', n: 80, L: 0.11, w: 0.5 });
    const FL = [['#ff6fa8', '#ffd1e3'], ['#ffd24a', '#fff2b0'], ['#b98bff', '#e8d8ff'], ['#ffffff', '#fff6d8'], ['#ff8a4a', '#ffd2b0']];
    for (let i = 0; i < 55; i++) {
      const a = R() * 6.28, d = Math.sqrt(R()) * C * 0.38, x = C / 2 + Math.sin(a) * d, y = C / 2 - Math.cos(a) * d, s = C * (0.02 + R() * 0.018);
      const [c1, c2] = FL[Math.floor(R() * FL.length)];
      for (let p = 0; p < 5; p++) { const pa = p * 1.2566 + a; g.fillStyle = p % 2 ? c1 : c2; g.beginPath(); g.ellipse(x + Math.sin(pa) * s * 0.6, y - Math.cos(pa) * s * 0.6, s * 0.55, s * 0.35, pa, 0, 6.28); g.fill(); }
      g.fillStyle = '#ffcf3a'; g.beginPath(); g.arc(x, y, s * 0.25, 0, 6.28); g.fill();
    }
  },
  // 8 bark strips
  bark: (g, R) => {
    const W = C / 8;
    const strip = (i, base, dark, light, fn) => {
      const x = i * W;
      const gr = g.createLinearGradient(x, 0, x + W, 0);
      gr.addColorStop(0, dark); gr.addColorStop(0.35, base); gr.addColorStop(0.7, light); gr.addColorStop(1, dark);
      g.fillStyle = gr; g.fillRect(x, 0, W, C);
      fn?.(x);
    };
    strip(BARK.brown, '#6a4a34', '#3e2a1f', '#8c6a4a', (x) => { g.strokeStyle = 'rgba(40,24,16,0.55)'; g.lineWidth = 2; for (let k = 0; k < 14; k++) { const u = x + R() * W; g.beginPath(); g.moveTo(u, 0); g.bezierCurveTo(u + 6, C * 0.3, u - 6, C * 0.6, u + 3, C); g.stroke(); } });
    strip(BARK.pine, '#7a4632', '#452218', '#9c6146', (x) => { g.fillStyle = 'rgba(50,22,14,0.5)'; for (let k = 0; k < 40; k++) g.fillRect(x + R() * W, R() * C, 10 + R() * 14, 3); });
    strip(BARK.birch, '#e8e4da', '#b9b3a6', '#fbf9f2', (x) => { g.fillStyle = '#2b2a28'; for (let k = 0; k < 28; k++) g.fillRect(x + R() * W * 0.8, R() * C, 6 + R() * 18, 2 + R() * 3); });
    strip(BARK.bamboo, '#6fa046', '#3f6e2c', '#a8d06a', (x) => { g.fillStyle = '#3c5e2a'; for (let y = 0; y < C; y += 64) g.fillRect(x, y, W, 4); g.fillStyle = 'rgba(255,255,220,0.35)'; for (let y = 6; y < C; y += 64) g.fillRect(x, y, W, 2); });
    strip(BARK.palm, '#8a7a5c', '#5a4c38', '#b1a07a', (x) => { g.strokeStyle = 'rgba(50,40,28,0.7)'; g.lineWidth = 3; for (let y = 0; y < C; y += 14) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + W, y + 5); g.stroke(); } });
    strip(BARK.cactus, '#4f8a4a', '#2f5c30', '#7cb46a', (x) => { g.fillStyle = 'rgba(30,60,30,0.6)'; for (let k = 0; k < 4; k++) g.fillRect(x + (k + 0.5) * W / 4 - 1, 0, 2, C); g.fillStyle = '#e8e2c0'; for (let k = 0; k < 50; k++) g.fillRect(x + R() * W, R() * C, 2, 2); });
    strip(BARK.grey, '#7c7a76', '#4c4a48', '#a2a09a', (x) => { g.strokeStyle = 'rgba(40,40,40,0.35)'; g.lineWidth = 1.5; for (let y = 0; y < C; y += 22 + R() * 20) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + W, y + (R() - 0.5) * 6); g.stroke(); } });
    strip(BARK.vine, '#5a6a34', '#38461f', '#7d8e4a');
  },
  // fern / scrub: fronds radiating
  fern: (g, R) => {
    const D = hex('#24502a'), M = hex('#3f7c36'), Lc = hex('#6aab4a'), O = hex('#173820');
    for (let f = 0; f < 11; f++) {
      const a = (f / 11) * 6.28 + R() * 0.3, len = C * (0.32 + R() * 0.12);
      for (let i = 0; i < 18; i++) {
        const t = i / 18, x = C / 2 + Math.sin(a) * len * t, y = C / 2 - Math.cos(a) * len * t, L = C * 0.07 * Math.sin((1 - t) * 2.6 + 0.3);
        for (const s of [-1, 1]) leaf(g, 'lance', x, y, Math.max(4, L), 0.22, a + s * 1.15, css(i % 3 ? M : D), css(O, 0.6), i % 4 === 0 ? css(Lc) : null);
      }
    }
  },
};
