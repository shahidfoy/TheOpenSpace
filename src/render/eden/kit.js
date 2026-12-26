import * as THREE from 'three';
import { breath } from '../bootJobs.js';
import { worldBox } from '../chars/simTextures.js';
import { roomCurves, roomSurface, arch, tube, archRib, portal, portalGlow, ring, softBox, loopTube, roundRectPts } from './curves.js';

// Shared pieces for Eden's interior: canvas-painted materials (navy hull plating, white ceramic panels, polished
// deck, walnut, soil, stone), glows, glass, and the builders for a room's smooth shell, a corridor and a doorway,
// with windows onto space (the windows use the ship's live view of space, see ShipView.pane).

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
  const n = 512, c = canvas(n), g = c.getContext('2d');
  g.fillStyle = '#0e121b'; g.fillRect(0, 0, n, n);
  const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  for (const [x, y] of [[0, 0], [256, 0], [0, 256], [256, 256]]) {
    const gr = g.createRadialGradient(x + 128, y + 128, 10, x + 128, y + 128, 150);
    gr.addColorStop(0, '#1c2433'); gr.addColorStop(1, '#141a26');
    g.fillStyle = gr; rr(x + 10, y + 10, 236, 236, 48); g.fill();
    g.strokeStyle = 'rgba(140,200,255,0.08)'; g.lineWidth = 2; rr(x + 14, y + 14, 228, 228, 44); g.stroke();
  }
  grain(g, n, n, 0.05, 9);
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

// A room: a floor, and walls and ceiling as one smooth skin round the rectangle [x0,x1]×[z0,z1]: rounded corners,
// a cove at the floor, a vault sweeping over into the ceiling, glowing lines along the vault (curves.js). The
// colliders stay boxes 0.5 m thick outside it (and fill the rounded corners).
// open: { n|s|e|w: [[a, b, h?], ...] } doorways (a..b along the wall, h tall, default 5)
// glass: { n|s|e|w: [[a, b, y0, y1], ...] } windows onto space between heights y0 and y1 (kept clear of the
//   corners and the vault)
// roof: 'solid', { x0, z0, x1, z1 } a skylight onto space, or { x, z, r } a round oculus
export function shell(A, view, r, { open = {}, glass = {}, roof = 'solid', floor, wall, ceil, tile = 4, accent } = {}) {
  const K = mats(), F = floor || K.deck, W = wall || K.hull, C = ceil || K.ceil, G = accent || K.cyan, t = 0.5, H = r.h, S = A.scene;
  A.box(r.x0, -0.5, r.z0, r.x1 - r.x0, 0.5, r.z1 - r.z0, F, { tile, shadow: false });
  let top = 0;
  for (const k in glass) for (const g of glass[k]) top = Math.max(top, g[3]);
  const { R, rc } = roomCurves(H, r.x1 - r.x0, r.z1 - r.z0, top), wallTop = H - R;
  const sides = {
    n: { along: 'x', lo: r.x0, hi: r.x1, at: r.z0, n: [0, 0, 1] },
    s: { along: 'x', lo: r.x0, hi: r.x1, at: r.z1, n: [0, 0, -1] },
    w: { along: 'z', lo: r.z0, hi: r.z1, at: r.x0, n: [1, 0, 0] },
    e: { along: 'z', lo: r.z0, hi: r.z1, at: r.x1, n: [-1, 0, 0] },
  };
  const holes = {};
  // (a collider t thick outside the wall line, and a wall piece for the green walls: index.js)
  const col = (sd, a, b, y0, y1) => {
    if (b - a < 0.01 || y1 - y0 < 0.01) return;
    const o = sd.n[0] + sd.n[2] > 0 ? sd.at - t : sd.at;
    if (sd.along === 'x') A.collider(a, y0, o, b - a, y1 - y0, t); else A.collider(o, y0, a, t, y1 - y0, b - a);
  };
  const piece = (sd, a, b, y0, y1) => {
    a = Math.max(a, sd.lo + rc); b = Math.min(b, sd.hi - rc); y1 = Math.min(y1, wallTop);
    if (b - a > 0.5 && y1 - y0 > 0.3) (A.walls ||= []).push({ room: r.id, side: sd.along, a, b, y0, y1, H: wallTop, at: sd.at, n: sd.n });
  };
  for (const k of ['n', 's', 'w', 'e']) {
    const sd = sides[k], L = (holes[k] = []);
    for (const [a, b, h = 5] of open[k] || []) L.push({ a, b, y0: 0, y1: h, door: true });
    for (const [a0, b0, y0, y1] of glass[k] || []) {
      const a = Math.max(a0, sd.lo + rc + 0.3), b = Math.min(b0, sd.hi - rc - 0.3);
      if (b - a > 1) L.push({ a, b, y0, y1: Math.min(y1, wallTop - 0.12) });
    }
    L.sort((p, q) => p.a - q.a);
    let cur = sd.lo - t, wcur = sd.lo;
    for (const o of L) {
      if (o.door) { col(sd, cur, o.a, 0, H + 1); col(sd, o.a, o.b, o.y1, H + 1); cur = o.b; }
      piece(sd, wcur, o.a, 0, H);
      if (o.door) piece(sd, o.a, o.b, o.y1, H);
      else {
        piece(sd, o.a, o.b, 0, o.y0); piece(sd, o.a, o.b, o.y1, H);
        // the window: space beyond, a rounded frame, slim mullions
        const c = (o.a + o.b) / 2, my = (o.y0 + o.y1) / 2, w = o.b - o.a, h = o.y1 - o.y0, nrm = new THREE.Vector3(...sd.n);
        const out = -0.06;
        if (sd.along === 'x') view.pane(A, c, my, sd.at + sd.n[2] * out, w + 0.6, h + 0.6, nrm);
        else view.pane(A, sd.at + sd.n[0] * out, my, c, w + 0.6, h + 0.6, nrm);
        const fr = put(S, ring(w, h, 0.28, 0.4, Math.min(1.2, h * 0.2)), K.trim, sd.along === 'x' ? c : sd.at, my, sd.along === 'x' ? sd.at : c, { ry: sd.along === 'x' ? 0 : Math.PI / 2, shadow: false });
        fr.userData.mergeable = true;
        const nm = Math.round(w / 4);
        for (let i = 1; i < nm; i++) {
          const u = o.a + (w * i) / nm, m = put(S, softBox(0.14, h, 0.14), K.trim, sd.along === 'x' ? u : sd.at, my, sd.along === 'x' ? sd.at : u, { shadow: false });
          m.userData.mergeable = true;
        }
      }
      wcur = o.b;
    }
    col(sd, cur, sd.hi + t, 0, H + 1);
    piece(sd, wcur, sd.hi, 0, H);
  }
  // (the rounded corners: colliders stepping round each arc, so you can't walk into the space behind it)
  for (const [cx, cz, sx, sz] of [[r.x0 + rc, r.z0 + rc, -1, -1], [r.x1 - rc, r.z0 + rc, 1, -1], [r.x0 + rc, r.z1 - rc, -1, 1], [r.x1 - rc, r.z1 - rc, 1, 1]]) {
    for (let i = 0; i < 6; i++) {
      const th = ((i + 0.5) / 6) * Math.PI / 2, px = cx + sx * rc * Math.cos(th), pz = cz + sz * rc * Math.sin(th);
      const ex = sx < 0 ? r.x0 : r.x1, ez = sz < 0 ? r.z0 : r.z1;
      A.collider(Math.min(px, ex), 0, Math.min(pz, ez), Math.abs(px - ex), H, Math.abs(pz - ez));
    }
  }
  // the skin
  const sky = roof && roof !== 'solid' ? roof : null;
  const { walls, ceil: cg } = roomSurface(r, holes, { tile, skylight: sky, top });
  const wm = new THREE.Mesh(walls, W); wm.castShadow = true; wm.receiveShadow = true; S.add(wm); A.meshes.push(wm);
  const cm = new THREE.Mesh(cg, C); cm.receiveShadow = true; S.add(cm);
  // light: a line where the wall turns into the vault, and a softer one where the vault meets the ceiling
  put(S, loopTube(roundRectPts(r.x0 + 0.05, r.z0 + 0.05, r.x1 - 0.05, r.z1 - 0.05, rc - 0.05, 160), wallTop + 0.02, 0.035), G, 0, 0, 0, { shadow: false });
  put(S, loopTube(roundRectPts(r.x0 + R + 0.02, r.z0 + R + 0.02, r.x1 - R - 0.02, r.z1 - R - 0.02, rc - R - 0.02, 160), H - 0.05, 0.05), K.warm, 0, 0, 0, { shadow: false });
  if (sky) {
    // the skylight: space above it, a glowing rim, slim ribs across a rectangular one
    if (sky.r) {
      view.pane(A, sky.x || 0, H + 0.3, sky.z || 0, sky.r * 2 + 0.4, sky.r * 2 + 0.4, new THREE.Vector3(0, -1, 0));
      put(S, new THREE.TorusGeometry(sky.r + 0.05, 0.09, 12, 128), K.trim, sky.x || 0, H - 0.02, sky.z || 0, { rx: Math.PI / 2, shadow: false });
      put(S, new THREE.TorusGeometry(sky.r + 0.22, 0.03, 8, 128), G, sky.x || 0, H - 0.04, sky.z || 0, { rx: Math.PI / 2, shadow: false });
    } else {
      view.pane(A, (sky.x0 + sky.x1) / 2, H + 0.3, (sky.z0 + sky.z1) / 2, sky.x1 - sky.x0 + 0.4, sky.z1 - sky.z0 + 0.4, new THREE.Vector3(0, -1, 0));
      const rr = Math.min(2, (sky.x1 - sky.x0) * 0.15);
      put(S, loopTube(roundRectPts(sky.x0 - 0.2, sky.z0 - 0.2, sky.x1 + 0.2, sky.z1 + 0.2, rr + 0.2, 128), H - 0.04, 0.03), G, 0, 0, 0, { shadow: false });
      for (let x = sky.x0 + 4; x < sky.x1 - 1; x += 4) { const m = put(S, softBox(0.2, 0.22, sky.z1 - sky.z0 + 0.2), K.trim, x, H + 0.05, (sky.z0 + sky.z1) / 2, { shadow: false }); m.userData.mergeable = true; }
    }
  }
  return { R, rc, wallTop };
}

// a corridor along x or z between two rooms: an arched tube with ribs, a light line along its crown and along
// both sides of the floor
export function hall(A, h, H, along) {
  const K = mats(), t = 0.5, S = A.scene;
  A.box(h.x0, -0.5, h.z0, h.x1 - h.x0, 0.5, h.z1 - h.z0, K.deck, { tile: 4, shadow: false });
  const w = along === 'z' ? h.x1 - h.x0 : h.z1 - h.z0, c = along === 'z' ? (h.x0 + h.x1) / 2 : (h.z0 + h.z1) / 2;
  const a = along === 'z' ? h.z0 : h.x0, b = along === 'z' ? h.z1 : h.x1, sec = arch(w, H);
  const m = new THREE.Mesh(tube(sec, along, a, b, c), K.hull); m.receiveShadow = true; S.add(m); A.meshes.push(m);
  if (along === 'z') { A.collider(h.x0 - t, 0, h.z0, t, H, h.z1 - h.z0); A.collider(h.x1, 0, h.z0, t, H, h.z1 - h.z0); }
  else { A.collider(h.x0, 0, h.z0 - t, h.x1 - h.x0, H, t); A.collider(h.x0, 0, h.z1, h.x1 - h.x0, H, t); }
  const L = b - a, n = Math.max(1, Math.round(L / 1.6));
  for (let i = 0; i <= n; i++) put(S, archRib(sec, along, a + 0.5 + ((L - 1) * i) / n, c, 0.05, 0.06), i % 2 ? K.trim : K.chrome, 0, 0, 0, { shadow: false });
  const at = (x, y, len, wd, ht, mat) => put(S, softBox(along === 'z' ? wd : len, ht, along === 'z' ? len : wd), mat, along === 'z' ? c + x : (a + b) / 2, y, along === 'z' ? (a + b) / 2 : c + x, { shadow: false });
  const crown = put(S, new THREE.CylinderGeometry(0.06, 0.06, L - 1.4, 12), K.cyan, along === 'z' ? c : (a + b) / 2, H - 0.06, along === 'z' ? (a + b) / 2 : c, { rx: along === 'z' ? Math.PI / 2 : 0, rz: along === 'z' ? 0 : Math.PI / 2, shadow: false });
  void crown;
  for (const s of [-1, 1]) at(s * (w / 2 - 0.35), 0.03, L, 0.08, 0.05, K.cyan);
}

// a doorway: a rounded plate round an arched opening the shape of the corridor beyond, a glowing line round the
// arch on both faces and across the threshold; centred at (x, z) on the wall, facing along the axis
export function doorFrame(A, x, z, w, h, along, color = 0x58e4ff) {
  const K = mats(), S = A.scene, g = new THREE.MeshStandardMaterial({ color: 0x05080c, emissive: color, emissiveIntensity: 1.8 });
  const deep = 1.3, ry = along === 'x' ? 0 : Math.PI / 2;
  put(S, portal(w, h, deep, 0.55, Math.max(h + 0.55, 5.5)), K.trim, x, 0, z, { ry });
  for (const s of [-1, 1]) put(S, portalGlow(w + 0.2, h + 0.1, s * (deep / 2 + 0.03)), g, x, 0, z, { ry, shadow: false });
  put(S, softBox(w - 0.4, 0.03, 0.12), g, x, 0.015, z, { ry, shadow: false });
}

// Smooth everything a wing built from boxes and coarse cylinders: boxes get rounded edges (a big textured slab, a
// floor, keeps its tiled box), and cylinders and cones get enough sides to read round. Run once over the deck.
export async function smoothen(root) {
  const all = [];
  root.traverse((m) => { if (m.isMesh && !m.isInstancedMesh) all.push(m); });
  let t = performance.now();
  for (const m of all) {
    if (performance.now() - t > 20) { await breath(); t = performance.now(); }
    round(m);
  }
}
function round(m) {
  const g = m.geometry, p = g.parameters;
  if (!p) return;
  if (g.constructor === THREE.BoxGeometry) { // (a RoundedBoxGeometry calls itself a 1 m BoxGeometry too: leave those)
    const big = Math.max(p.width, p.height, p.depth), mat = Array.isArray(m.material) ? m.material[0] : m.material;
    if (Math.min(p.width, p.height, p.depth) < 0.015) return;
    const tile = m.userData.tile || (mat?.map && big > 3 ? 4 : 0); // (a box from A.box keeps its tiled texture)
    m.geometry = softBox(p.width, p.height, p.depth, mat?.map ? tile : 0);
  } else if (g.type === 'CylinderGeometry' && p.radialSegments < 28) {
    m.geometry = new THREE.CylinderGeometry(p.radiusTop, p.radiusBottom, p.height, Math.max(40, p.radialSegments), p.heightSegments, p.openEnded, p.thetaStart, p.thetaLength);
  } else if (g.type === 'ConeGeometry' && p.radialSegments < 28) {
    m.geometry = new THREE.ConeGeometry(p.radius, p.height, 40, p.heightSegments, p.openEnded, p.thetaStart, p.thetaLength);
  } else if (g.type === 'TorusGeometry' && p.tubularSegments < 48) {
    m.geometry = new THREE.TorusGeometry(p.radius, p.tube, Math.max(12, p.radialSegments), 64, p.arc);
  } else if (g.type === 'SphereGeometry' && p.widthSegments < 20) {
    m.geometry = new THREE.SphereGeometry(p.radius, 32, 20, p.phiStart, p.phiLength, p.thetaStart, p.thetaLength);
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
