import * as THREE from 'three';
import { worldBox } from '../chars/simTextures.js';

// Shared pieces for Eden's interior: canvas-painted materials (navy hull plating, white ceramic panels, polished
// deck, walnut, soil, stone), glows, glass, and a room-shell builder that walls a rectangle with doorways and
// windows onto space (the windows use the ship's live view of space, see ShipView.pane).

let seed = 1;
const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
function canvas(n, m = n) { const c = document.createElement('canvas'); c.width = n; c.height = m; return c; }
function tex(c, srgb = true, rep = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
const grain = (g, n, m, amt, s) => {
  seed = s;
  const im = g.getImageData(0, 0, n, m), d = im.data;
  for (let i = 0; i < d.length; i += 4) { const k = 1 + (rand() - 0.5) * amt; d[i] *= k; d[i + 1] *= k; d[i + 2] *= k; }
  g.putImageData(im, 0, 0);
};

// polished deck: 2 m tiles (the texture covers 4 m), bevelled seams, a fine inlay line every other tile
function deckTex(base = '#1b2130', seam = '#0b0e15', inlay = 'rgba(120,220,255,0.35)') {
  const n = 512, c = canvas(n), g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, n, n);
  for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
    const k = 0.92 + ((x + y) % 2) * 0.1;
    const gr = g.createLinearGradient(x * 256, y * 256, x * 256 + 256, y * 256 + 256);
    gr.addColorStop(0, `rgba(255,255,255,${0.05 * k})`); gr.addColorStop(1, 'rgba(0,0,0,0.08)');
    g.fillStyle = gr; g.fillRect(x * 256, y * 256, 256, 256);
  }
  g.fillStyle = seam;
  for (const p of [0, 256]) { g.fillRect(p, 0, 4, n); g.fillRect(0, p, n, 4); }
  g.fillStyle = 'rgba(255,255,255,0.07)';
  for (const p of [4, 260]) { g.fillRect(p, 0, 2, n); g.fillRect(0, p, n, 2); }
  g.fillStyle = inlay; g.fillRect(124, 0, 2, n); g.fillRect(0, 380, n, 2);
  grain(g, n, n, 0.08, 7);
  return tex(c);
}
// wall panelling: tall panels, a belt line at 1.1 m (on a 4 m tile), vents and seams
function panelTex(base, seam, belt, s = 3) {
  const n = 512, c = canvas(n), g = c.getContext('2d');
  seed = s;
  g.fillStyle = base; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 4; i++) {
    const x = i * 128, k = 0.94 + rand() * 0.1;
    const gr = g.createLinearGradient(x, 0, x + 128, 0);
    gr.addColorStop(0, `rgba(255,255,255,${0.06 * k})`); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.1)');
    g.fillStyle = gr; g.fillRect(x, 0, 128, n);
    g.fillStyle = seam; g.fillRect(x, 0, 3, n);
  }
  g.fillStyle = seam; g.fillRect(0, n - 140, n, 3); g.fillRect(0, 60, n, 2);
  g.fillStyle = belt; g.fillRect(0, n - 150, n, 10);
  g.fillStyle = 'rgba(0,0,0,0.25)';
  for (let i = 0; i < 6; i++) { const x = 20 + rand() * 440, y = 90 + rand() * 200; for (let k = 0; k < 5; k++) g.fillRect(x, y + k * 7, 40, 3); }
  grain(g, n, n, 0.06, s + 4);
  return tex(c);
}
function ceilTex() {
  const n = 256, c = canvas(n), g = c.getContext('2d');
  g.fillStyle = '#121722'; g.fillRect(0, 0, n, n);
  g.fillStyle = '#0a0d14'; g.fillRect(0, 0, n, 8); g.fillRect(0, 0, 8, n);
  g.fillStyle = '#1b2230'; g.fillRect(24, 24, n - 40, n - 40);
  return tex(c);
}
function woodTex() {
  const w = 512, h = 512, c = canvas(w, h), g = c.getContext('2d');
  seed = 11;
  g.fillStyle = '#5a3a24'; g.fillRect(0, 0, w, h);
  for (let r = 0; r < 8; r++) {
    const y = r * 64, k = 0.8 + rand() * 0.4;
    g.fillStyle = `rgb(${Math.round(98 * k)},${Math.round(64 * k)},${Math.round(40 * k)})`; g.fillRect(0, y, w, 62);
    g.strokeStyle = 'rgba(30,16,8,0.35)'; g.lineWidth = 1;
    for (let i = 0; i < 9; i++) { g.beginPath(); const yy = y + 4 + rand() * 54; g.moveTo(0, yy); for (let x = 0; x < w; x += 32) g.lineTo(x, yy + Math.sin(x * 0.02 + i) * 3); g.stroke(); }
    g.fillStyle = '#2a170c'; g.fillRect(0, y + 62, w, 2); g.fillRect((rand() * w) | 0, y, 2, 62);
  }
  grain(g, w, h, 0.1, 12);
  return tex(c);
}
function soilTex() {
  const n = 256, c = canvas(n), g = c.getContext('2d');
  seed = 21;
  g.fillStyle = '#2b1f17'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 2600; i++) { const k = rand(); g.fillStyle = k < 0.5 ? 'rgba(20,12,8,0.6)' : k < 0.85 ? 'rgba(70,52,38,0.6)' : 'rgba(90,140,70,0.5)'; g.fillRect(rand() * n, rand() * n, 1 + rand() * 3, 1 + rand() * 3); }
  return tex(c);
}
function mossTex() {
  const n = 256, c = canvas(n), g = c.getContext('2d');
  seed = 31;
  g.fillStyle = '#2f5a2a'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 3000; i++) { const k = rand(); g.fillStyle = k < 0.4 ? 'rgba(30,70,30,0.7)' : k < 0.8 ? 'rgba(90,150,60,0.6)' : 'rgba(150,210,90,0.5)'; g.fillRect(rand() * n, rand() * n, 2 + rand() * 4, 2 + rand() * 4); }
  return tex(c);
}
function stoneTex() {
  const n = 512, c = canvas(n), g = c.getContext('2d');
  seed = 41;
  g.fillStyle = '#6d6a64'; g.fillRect(0, 0, n, n);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    const ox = (y % 2) * 64, k = 0.85 + rand() * 0.3;
    g.fillStyle = `rgb(${Math.round(190 * k)},${Math.round(184 * k)},${Math.round(172 * k)})`;
    g.fillRect(((x * 128 + ox) % n) + 3, y * 128 + 3, 122, 122);
    if (x === 3 && ox) g.fillRect(3 - 64, y * 128 + 3, 122, 122);
  }
  grain(g, n, n, 0.14, 42);
  return tex(c);
}

let M = null;
// the shared materials (made once)
export function mats() {
  if (M) return M;
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const glowMat = (hex, k = 1.6) => std({ color: 0x05080c, emissive: hex, emissiveIntensity: k });
  M = {
    deck: std({ map: deckTex(), metalness: 0.55, roughness: 0.28, envMapIntensity: 1.4 }),
    deckWarm: std({ map: deckTex('#2a2522', '#120e0c', 'rgba(255,190,120,0.35)'), metalness: 0.4, roughness: 0.32 }),
    hull: std({ map: panelTex('#232a38', '#10141c', '#3a4558', 3), metalness: 0.6, roughness: 0.42 }),
    ceramic: std({ map: panelTex('#b4bdca', '#737d8a', '#dfe6ee', 5), metalness: 0.1, roughness: 0.35 }),
    ceil: std({ map: ceilTex(), metalness: 0.5, roughness: 0.6 }),
    trim: std({ color: 0x161b24, metalness: 0.85, roughness: 0.3 }),
    chrome: std({ color: 0xd8dde4, metalness: 1, roughness: 0.12 }),
    gold: std({ color: 0xc89a4a, metalness: 1, roughness: 0.25 }),
    white: std({ color: 0xe8edf2, metalness: 0.05, roughness: 0.4 }),
    dark: std({ color: 0x0c0f15, metalness: 0.4, roughness: 0.5 }),
    wood: std({ map: woodTex(), roughness: 0.55, metalness: 0.05 }),
    fabric: std({ color: 0xd9d3c8, roughness: 0.95 }),
    fabricDark: std({ color: 0x2c3242, roughness: 0.95 }),
    soil: std({ map: soilTex(), roughness: 1 }),
    moss: std({ map: mossTex(), roughness: 0.95 }),
    stone: std({ map: stoneTex(), color: 0x9c988f, roughness: 0.85 }),
    glass: std({ color: 0xbfe6ff, metalness: 0.1, roughness: 0.05, transparent: true, opacity: 0.14, depthWrite: false, envMapIntensity: 2 }),
    cyan: glowMat(0x58e4ff), amber: glowMat(0xffb040, 2), violet: glowMat(0xa070ff, 1.8), pink: glowMat(0xff6ec7, 1.6),
    green: glowMat(0x6dff8a, 1.4), warm: glowMat(0xffe2b0, 1.6), red: glowMat(0xff4050, 1.6),
    screen: (map) => new THREE.MeshBasicMaterial({ map, toneMapped: false }),
  };
  return M;
}
export const tint = (m, hex) => { const c = m.clone(); c.color.set(hex); return c; };

// a plain mesh at a position (no collider)
export function put(S, geo, mat, x, y, z, { ry = 0, rx = 0, rz = 0, shadow = true, s = 1 } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz); if (s !== 1) m.scale.setScalar(s);
  m.castShadow = shadow; m.receiveShadow = true;
  S.add(m);
  return m;
}

// A room: floor, ceiling and four walls around the rectangle [x0,x1]×[z0,z1], walls 0.5 m thick outside it.
// open: { n|s|e|w: [[a, b, h?], ...] } doorways (a..b along the wall, h tall, default to the ceiling)
// glass: { n|s|e|w: [[a, b, y0, y1], ...] } windows onto space between heights y0 and y1
// roof: false (none), 'solid', or { x0, z0, x1, z1 } a skylight of glass onto space
export function shell(A, view, r, { open = {}, glass = {}, roof = 'solid', floor, wall, ceil, inner, tile = 4 } = {}) {
  const K = mats(), F = floor || K.deck, W = wall || K.hull, C = ceil || K.ceil, t = 0.5, H = r.h;
  A.box(r.x0, -0.5, r.z0, r.x1 - r.x0, 0.5, r.z1 - r.z0, F, { tile, shadow: false });
  const sides = {
    n: { along: 'x', a0: r.x0 - t, a1: r.x1 + t, at: r.z0 - t, n: [0, 0, 1] },
    s: { along: 'x', a0: r.x0 - t, a1: r.x1 + t, at: r.z1, n: [0, 0, -1] },
    w: { along: 'z', a0: r.z0, a1: r.z1, at: r.x0 - t, n: [1, 0, 0] },
    e: { along: 'z', a0: r.z0, a1: r.z1, at: r.x1, n: [-1, 0, 0] },
  };
  const seg = (sd, a, b, y0, y1, mat, collide = true) => {
    if (b - a < 0.01 || y1 - y0 < 0.01) return;
    // (each wall's inner face, for the green walls: index.js)
    (A.walls ||= []).push({ room: r.id, side: sd.along, a: Math.max(a, sd.along === 'x' ? r.x0 : r.z0), b: Math.min(b, sd.along === 'x' ? r.x1 : r.z1), y0, y1, H, at: sd.n[0] + sd.n[2] > 0 ? sd.at + t : sd.at, n: sd.n });
    if (sd.along === 'x') A.box(a, y0, sd.at, b - a, y1 - y0, t, mat, { tile, collide });
    else A.box(sd.at, y0, a, t, y1 - y0, b - a, mat, { tile, collide });
  };
  const col = (sd, a, b, y0, y1) => { if (sd.along === 'x') A.collider(a, y0, sd.at, b - a, y1 - y0, t); else A.collider(sd.at, y0, a, t, y1 - y0, b - a); };
  for (const k of ['n', 's', 'w', 'e']) {
    const sd = sides[k];
    const holes = [...(open[k] || []).map(([a, b, h]) => ({ a, b, door: true, h: h ?? H })), ...(glass[k] || []).map(([a, b, y0, y1]) => ({ a, b, y0, y1 }))].sort((p, q) => p.a - q.a);
    let cur = sd.a0;
    const mat = (inner && inner[k]) || W;
    for (const o of holes) {
      seg(sd, cur, o.a, 0, H, mat);
      if (o.door) seg(sd, o.a, o.b, o.h, H, mat);
      else {
        seg(sd, o.a, o.b, 0, o.y0, mat, false); seg(sd, o.a, o.b, o.y1, H, mat, false);
        col(sd, o.a, o.b, 0, H);
        const c = (o.a + o.b) / 2, my = (o.y0 + o.y1) / 2, off = 0.25;
        const nrm = new THREE.Vector3(...sd.n);
        if (sd.along === 'x') view.pane(A, c, my, sd.at + off, o.b - o.a, o.y1 - o.y0, nrm);
        else view.pane(A, sd.at + off, my, c, o.b - o.a, o.y1 - o.y0, nrm);
        // mullions and a sill
        const K2 = mats();
        for (let u = o.a + 4; u < o.b - 1; u += 4) {
          if (sd.along === 'x') A.box(u - 0.08, o.y0, sd.at + (sd.n[2] > 0 ? t : -0.12), 0.16, o.y1 - o.y0, 0.12, K2.trim, { collide: false, shadow: false });
          else A.box(sd.at + (sd.n[0] > 0 ? t : -0.12), o.y0, u - 0.08, 0.12, o.y1 - o.y0, 0.16, K2.trim, { collide: false, shadow: false });
        }
      }
      cur = o.b;
    }
    seg(sd, cur, sd.a1, 0, H, mat);
  }
  if (roof === 'solid') A.box(r.x0 - t, H, r.z0 - t, r.x1 - r.x0 + 2 * t, 0.4, r.z1 - r.z0 + 2 * t, C, { tile, collide: false, shadow: false });
  else if (roof && roof.x0 !== undefined) {
    const s = roof;
    const box = (x0, z0, x1, z1) => { if (x1 - x0 > 0.01 && z1 - z0 > 0.01) A.box(x0, H, z0, x1 - x0, 0.4, z1 - z0, C, { tile, collide: false, shadow: false }); };
    box(r.x0 - t, r.z0 - t, r.x1 + t, s.z0); box(r.x0 - t, s.z1, r.x1 + t, r.z1 + t);
    box(r.x0 - t, s.z0, s.x0, s.z1); box(s.x1, s.z0, r.x1 + t, s.z1);
    view.pane(A, (s.x0 + s.x1) / 2, H + 0.3, (s.z0 + s.z1) / 2, s.x1 - s.x0, s.z1 - s.z0, new THREE.Vector3(0, -1, 0));
    // ribs across the skylight
    const K2 = mats();
    for (let x = s.x0 + 4; x < s.x1 - 1; x += 4) A.box(x - 0.12, H - 0.1, s.z0, 0.24, 0.35, s.z1 - s.z0, K2.trim, { collide: false, shadow: false });
  }
}

// a corridor along x or z between two rooms: floor, walls on its long sides, ceiling, a light strip
export function hall(A, h, H, along) {
  const K = mats(), t = 0.5;
  A.box(h.x0, -0.5, h.z0, h.x1 - h.x0, 0.5, h.z1 - h.z0, K.deck, { tile: 4, shadow: false });
  A.box(h.x0 - t, H, h.z0, h.x1 - h.x0 + 2 * t, 0.4, h.z1 - h.z0, K.ceil, { collide: false, shadow: false });
  if (along === 'z') {
    A.box(h.x0 - t, 0, h.z0, t, H, h.z1 - h.z0, K.hull, { tile: 4 }); A.box(h.x1, 0, h.z0, t, H, h.z1 - h.z0, K.hull, { tile: 4 });
    A.box((h.x0 + h.x1) / 2 - 0.4, H - 0.06, h.z0, 0.8, 0.06, h.z1 - h.z0, K.cyan, { collide: false, shadow: false });
    for (const x of [h.x0 + 0.05, h.x1 - 0.13]) A.box(x, 0.05, h.z0, 0.08, 0.06, h.z1 - h.z0, K.cyan, { collide: false, shadow: false });
  } else {
    A.box(h.x0, 0, h.z0 - t, h.x1 - h.x0, H, t, K.hull, { tile: 4 }); A.box(h.x0, 0, h.z1, h.x1 - h.x0, H, t, K.hull, { tile: 4 });
    A.box(h.x0, H - 0.06, (h.z0 + h.z1) / 2 - 0.4, h.x1 - h.x0, 0.06, 0.8, K.cyan, { collide: false, shadow: false });
    for (const z of [h.z0 + 0.05, h.z1 - 0.13]) A.box(h.x0, 0.05, z, h.x1 - h.x0, 0.06, 0.08, K.cyan, { collide: false, shadow: false });
  }
}

// a door frame: a glowing portal surround on a wall opening, centred at (x, z), facing along the axis
export function doorFrame(A, x, z, w, h, along, color = 0x58e4ff) {
  const K = mats(), g = new THREE.MeshStandardMaterial({ color: 0x05080c, emissive: color, emissiveIntensity: 1.8 });
  if (along === 'x') {
    for (const s of [-1, 1]) A.box(x + s * (w / 2) - (s > 0 ? 0 : 0.35), 0, z - 0.45, 0.35, h, 0.9, K.trim, { collide: false });
    A.box(x - w / 2 - 0.35, h, z - 0.45, w + 0.7, 0.4, 0.9, K.trim, { collide: false });
    A.box(x - w / 2, h - 0.08, z - 0.47, w, 0.06, 0.94, g, { collide: false, shadow: false });
    for (const s of [-1, 1]) A.box(x + s * (w / 2) - 0.03, 0, z - 0.47, 0.06, h, 0.94, g, { collide: false, shadow: false });
  } else {
    for (const s of [-1, 1]) A.box(x - 0.45, 0, z + s * (w / 2) - (s > 0 ? 0 : 0.35), 0.9, h, 0.35, K.trim, { collide: false });
    A.box(x - 0.45, h, z - w / 2 - 0.35, 0.9, 0.4, w + 0.7, K.trim, { collide: false });
    A.box(x - 0.47, h - 0.08, z - w / 2, 0.94, 0.06, w, g, { collide: false, shadow: false });
    for (const s of [-1, 1]) A.box(x - 0.47, 0, z + s * (w / 2) - 0.03, 0.94, h, 0.06, g, { collide: false, shadow: false });
  }
}

// a canvas texture for in-world screens and signs, redrawn by `draw(g, w, h)` on demand
export function liveScreen(w, h, draw) {
  const c = canvas(w, h), g = c.getContext('2d');
  const t = tex(c, true, false);
  const redraw = (...a) => { g.clearRect(0, 0, w, h); draw(g, w, h, ...a); t.needsUpdate = true; };
  redraw();
  return { tex: t, redraw, canvas: c };
}
// a soft round glow sprite texture
let GLOW = null;
export function glowTex() {
  if (GLOW) return GLOW;
  const c = canvas(128), g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return (GLOW = tex(c, true, false));
}
export function glowSprite(color, size, opacity = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  s.scale.set(size, size, 1);
  return s;
}
export function at(o, x, y, z) { o.position.set(x, y, z); return o; }
export { worldBox };
