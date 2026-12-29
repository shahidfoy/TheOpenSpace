import * as THREE from 'three';
import { carDoors, isFast, DOOR_W } from './trainCars.js';

// THE INSIDE OF A TRAIN, after the trains of the place (data/fleets.js): the long benches, straps and hanging adverts of a
// Tokyo commuter train; New York's plastic benches and steel poles; London's low round car with its patterned cloth and
// coloured poles; Paris' seats in fours; rows of reclining seats under luggage bins in a high-speed train. Walls, seats and
// ceiling are drawn along the car from their own curved cross-sections. The adverts are the game's own posters and travel
// pictures (never drawn here).

export const FLOOR = 1.12; // the car's floor above the rail (a platform is 1.1)
const col = (c) => new THREE.Color(c);
const base = import.meta.env?.BASE_URL || '/';

class Part { // triangles with colour and uv (in metres, or in the picture)
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; }
  tri(v, n, k, u) { for (let i = 0; i < 3; i++) { this.p.push(...v[i]); this.n.push(...n[i]); this.c.push(k.r, k.g, k.b); this.u.push(...u[i]); } }
  quad(a, b, c, d, k, n = null, uv = [[0, 0], [1, 0], [1, 1], [0, 1]]) {
    const N = n || (() => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...m) || 1, q = m.map((x) => x / l); return [q, q, q, q]; })();
    this.tri([a, b, c], [N[0], N[1], N[2]], k, [uv[0], uv[1], uv[2]]); this.tri([a, c, d], [N[0], N[2], N[3]], k, [uv[0], uv[2], uv[3]]);
  }
  box(sx, sy, sz, x, y, z, c, turn = null) { // (y: its foot)
    const g = new THREE.BoxGeometry(sx, sy, sz); g.translate(0, sy / 2, 0); if (turn) g.rotateZ(turn[0]).rotateX(turn[1] || 0); g.translate(x, y, z); this.geo(g, c);
  }
  geo(g, c) { const h = g.index ? g.toNonIndexed() : g, k = col(c), P = h.attributes.position, n = P.count; this.p.push(...P.array); this.n.push(...h.attributes.normal.array); for (let i = 0; i < n; i++) { this.c.push(k.r, k.g, k.b); this.u.push(P.getZ(i) + P.getX(i), P.getY(i)); } }
  tube(r, x0, y0, z0, x1, y1, z1, c, seg = 8) { const a = new THREE.Vector3(x0, y0, z0), b = new THREE.Vector3(x1, y1, z1), d = b.clone().sub(a), g = new THREE.CylinderGeometry(r, r, d.length(), seg, 1, true); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); this.geo(g, c); }
  // a cross-section [[x, y], …] drawn along z from z0 to z1, smooth round its bends; its ends closed when it is a shape
  along(P, z0, z1, c, { smooth = true, caps = false, colours = null } = {}) {
    const n = P.length, seg = [], len = [0], k = col(c);
    for (let i = 1; i < n; i++) { const dx = P[i][0] - P[i - 1][0], dy = P[i][1] - P[i - 1][1], l = Math.hypot(dx, dy) || 1; seg.push([-dy / l, dx / l]); len.push(len[i - 1] + l); }
    const at = (i, s) => { const a = seg[Math.max(0, i - 1)], b = seg[Math.min(n - 2, i)], m = seg[s]; if (!smooth || a[0] * b[0] + a[1] * b[1] < 0.5) return [m[0], m[1], 0]; const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l, 0]; };
    for (let i = 1; i < n; i++) { const a = [...P[i - 1], z0], b = [...P[i], z0], d = [...P[i], z1], e = [...P[i - 1], z1], na = at(i - 1, i - 1), nb = at(i, i - 1); this.quad(a, e, d, b, colours?.[i - 1] ? col(colours[i - 1]) : k, [na, na, nb, nb], [[z0, len[i - 1]], [z1, len[i - 1]], [z1, len[i]], [z0, len[i]]]); }
    if (caps) { const s = THREE.ShapeUtils.triangulateShape(P.map((q) => new THREE.Vector2(...q)), []); for (const [z, m] of [[z0, -1], [z1, 1]]) for (const t of s) this.tri(t.map((i) => [...P[i], z]), [[0, 0, m], [0, 0, m], [0, 0, m]], k, t.map((i) => P[i])); }
  }
  mesh() { if (!this.p.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); return g; }
}

// ---- materials: a car is lit by its own lamps, so everything glows a little with its own colour (Cabin.light)
const glow = (m) => { m.side = THREE.DoubleSide; m.emissive = new THREE.Color(1, 1, 1); m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = emissive * diffuseColor.rgb;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance = emissive * diffuseColor.rgb;'); }; return m; };
const shellMat = glow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.02 }));
const steelMat = glow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.7 }));
const lightMat = new THREE.MeshBasicMaterial({ color: 0xfffbf2, side: THREE.DoubleSide });
const glassMat = new THREE.MeshStandardMaterial({ color: 0x9fb8c8, roughness: 0.05, metalness: 0.4, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide });
export function lightCabin(k) { shellMat.emissiveIntensity = k; steelMat.emissiveIntensity = k * 0.5; for (const m of cloths.values()) m.emissiveIntensity = k; if (adMat) adMat.emissiveIntensity = k * 1.3; }

const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const rnd = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const cloths = new Map();
// the seats' cloth, woven 24 cm to the repeat; or the floor's speckle
function clothOf(kind, a, b) {
  const key = kind + a + b; if (cloths.has(key)) return cloths.get(key);
  const A = col(a), B = col(b || a), hex = (c, k = 1) => '#' + c.clone().multiplyScalar(k).getHexString(), R = rnd(77), size = kind === 'floor' ? 1.2 : 0.24;
  const map = canvas(256, 256, (g) => {
    g.fillStyle = hex(A); g.fillRect(0, 0, 256, 256);
    if (kind === 'floor') for (let i = 0; i < 2600; i++) { g.fillStyle = hex(A, 0.72 + R() * 0.62); g.fillRect(R() * 256, R() * 256, 1 + R() * 1.6, 1 + R() * 1.6); }
    if (kind === 'blocks') for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const q = (x + y * 3) % 4; g.fillStyle = q === 0 ? hex(B) : q === 1 ? hex(A, 1.5) : q === 2 ? hex(A, 0.6) : hex(A); g.fillRect(x * 64 + 5, y * 64 + 5, 54, 54); g.fillStyle = q === 0 ? hex(A, 0.7) : hex(B, 0.85); g.fillRect(x * 64 + 24, y * 64 + 24, 16, 16); }
    if (kind === 'dots') for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x * 5 + y * 3) % 7 < 2 ? hex(B) : hex(A, (x + y) % 2 ? 1.45 : 0.68); g.beginPath(); g.arc(x * 32 + (y % 2) * 16, y * 32 + 16, 6.5, 0, 7); g.fill(); }
    if (kind === 'plain' || kind === 'blocks' || kind === 'dots') { g.globalAlpha = 0.16; for (let i = 0; i < 256; i += 3) { g.fillStyle = i % 2 ? '#000' : '#fff'; g.fillRect(i, 0, 1, 256); g.fillRect(0, i, 256, 1); } }
  });
  map.repeat.set(1 / size, 1 / size);
  const m = glow(new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: kind === 'steel' ? 0.3 : kind === 'shell' ? 0.38 : kind === 'floor' ? 0.7 : 0.95, metalness: kind === 'steel' ? 0.75 : 0 }));
  cloths.set(key, m); return m;
}
// the adverts: seven tall posters and twelve wide pictures in one sheet
let adMat = null;
const WIDE = ['asakusa', 'golden-gate', 'london-covent', 'miyajima', 'nyc-dumbo', 'osaka', 'paris-eiffel', 'paris-seine', 'shinjuku', 'singapore', 'sydney', 'tokyo-tower'], SHEET = 1376; // (4 across, 3 down, under the posters)
function adsMat() {
  if (adMat) return adMat;
  const c = document.createElement('canvas'); c.width = 2048; c.height = SHEET; const g = c.getContext('2d'); g.fillStyle = '#d9d6cf'; g.fillRect(0, 0, 2048, SHEET);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const put = (url, x, y, w, h) => { const im = new Image(); im.onload = () => { const k = Math.max(w / im.width, h / im.height), W = w / k, H = h / k; g.drawImage(im, (im.width - W) / 2, (im.height - H) / 2, W, H, x, y, w, h); map.needsUpdate = true; }; im.src = base + url; };
  for (let i = 0; i < 7; i++) put(`plateau/shibuya/posters/${i}.webp`, i * 292 + 1, 1, 290, 510);
  WIDE.forEach((n, i) => put(`scenes/${n}.webp`, (i % 4) * 512 + 1, 513 + (i >> 2) * 288, 510, 286));
  return (adMat = glow(new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.4 })));
}
const tall = (i) => { const x = (((i % 7) + 7) % 7) * 292 + 2; return [x / 2048, 1 - 510 / SHEET, (x + 288) / 2048, 1 - 2 / SHEET]; };
const wide = (i, a) => { const n = ((i % WIDE.length) + WIDE.length) % WIDE.length, h = Math.min(284, 508 / a), w = Math.min(508, 284 * a), x = (n % 4) * 512 + 2 + (508 - w) / 2, y = 514 + (n >> 2) * 288 + (284 - h) / 2; return [x / 2048, 1 - (y + h) / SHEET, (x + w) / 2048, 1 - y / SHEET]; };

const cache = new Map();
// the inside of one car (car metres: +z the way its cab end points)
export function cabin(look, cab) {
  const I = look.inside || {}, key = JSON.stringify([look.kind, look.len, look.w, look.h, look.doors, look.shape, look.double, I, cab]);
  if (cache.has(key)) return cache.get(key);
  const L = look.len, W = look.w, H = look.double ? 3.6 : look.h, F = FLOOR, fast = isFast(look), tube = look.shape === 'tube', tram = look.kind === 'tram', C = Math.min(H - (tube ? 0.16 : 0.24), F + 2.3), hw = W / 2 - 0.1;
  const shell = new Part(), steel = new Part(), lamps = new Part(), glass = new Part(), ads = new Part(), floor = new Part(), cloth = new Part(), leaves = { '1a': new Part(), '1b': new Part(), '-1a': new Part(), '-1b': new Part() }, seats = [], screens = [];
  const wall = I.wall || '#ece8df', grey = '#c9cdd3', pole = I.pole || grey, white = '#ffffff', lay = fast ? 'rows' : I.seats || 'bench', dim = '#' + col(wall).multiplyScalar(0.72).getHexString();
  const z0 = -L / 2 + 0.2, z1 = L / 2 - 0.2, deep = fast ? Math.min(look.nose || 9.5, L * 0.6) : 1.6, end0 = cab < 0 ? z0 + deep : z0, end1 = cab > 0 ? z1 - deep : z1, mid = (end0 + end1) / 2, len = end1 - end0;
  const doors = carDoors(look, cab).filter((z) => z > end0 + 0.7 && z < end1 - 0.7), DW = fast ? 0.86 : DOOR_W;
  const wy0 = F + (tube ? 0.78 : fast ? 0.86 : 0.84), wy1 = tube ? F + 1.36 : fast ? F + 1.5 : Math.min(C - 0.42, F + 1.78);
  // ---- floor
  const plate = (x0, x1, a, b, y, k, P = floor) => P.quad([x0, y, a], [x0, y, b], [x1, y, b], [x1, y, a], col(k), [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]], [[a, x0], [b, x0], [b, x1], [a, x1]]);
  plate(-hw, hw, end0, end1, F, white); for (const s of [-1, 1]) shell.along([[s * (hw - 0.005), F + 0.1], [s * (hw - 0.03), F + 0.03], [s * (hw - 0.09), F + 0.002]], end0, end1, '#4b5058'); // (coved into the walls)
  // ---- the ceiling: from over the windows round to a flat middle, the lamps let into it, the air's grille along it
  const cove = tube ? [[hw, wy1], [hw - 0.07, C - 0.3], [hw - 0.28, C - 0.13], [hw - 0.55, C - 0.04], [0.3, C]] : fast ? [[hw, wy1], [hw - 0.02, C - 0.2], [hw - 0.2, C - 0.05], [0.42, C]] : [[hw, wy1], [hw - 0.03, C - 0.3], [hw - 0.13, C - 0.12], [hw - 0.34, C - 0.03], [0.62, C]];
  for (const s of [-1, 1]) {
    shell.along(cove.map(([x, y]) => [s * x, y]), end0, end1, '#f3f2ee');
    const lx = cove[cove.length - 1][0]; // the lamp's trough
    shell.along([[s * lx, C], [s * (lx - 0.02), C + 0.03]], end0, end1, dim); lamps.along([[s * (lx - 0.02), C + 0.012], [s * (lx - 0.16), C + 0.012]], end0 + 0.3, end1 - 0.3, white); shell.along([[s * (lx - 0.16), C + 0.03], [s * (lx - 0.18), C - 0.035], [0, C - 0.05]], end0, end1, '#e9e8e3');
  }
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) shell.along([[s * (0.06 + i * 0.05), C - 0.056], [s * (0.072 + i * 0.05), C - 0.056]], end0 + 0.5, end1 - 0.5, '#a9acb0');
  // ---- the walls: panel to the sill, windows with rounded frames, the panel over them; doors let in
  const cuts = doors.map((z) => [z - DW / 2 - 0.07, z + DW / 2 + 0.07]).sort((a, b) => a[0] - b[0]), segs = []; let a0 = end0;
  for (const [p, q] of cuts) { if (p > a0 + 0.05) segs.push([a0, p]); a0 = q; } if (end1 > a0 + 0.05) segs.push([a0, end1]);
  const X = (s, x) => s * x;
  for (const s of [-1, 1]) {
    for (const [p, q] of segs) {
      const n = q - p, m = (p + q) / 2;
      shell.along([[X(s, hw), F], [X(s, hw), wy0 - 0.03], [X(s, hw - 0.03), wy0]], p, q, wall);
      shell.box(0.05, 0.03, n, X(s, hw - 0.012), wy0 - 0.015, m, dim); // the sill
      const k = Math.max(1, Math.round(n / (fast ? 1.02 : 1.75))), w = n / k;
      for (let i = 0; i < k; i++) {
        const za = p + w * i, fr = fast ? 0.18 : 0.07, r = 0.09, x = X(s, hw);
        for (const [y0, y1, a, b] of [[wy0, wy1, za, za + fr], [wy0, wy1, za + w - fr, za + w], [wy1 - 0.05, wy1, za + fr, za + w - fr], [wy0, wy0 + 0.03, za + fr, za + w - fr]]) shell.quad([x, y0, a], [x, y0, b], [x, y1, b], [x, y1, a], col(wall));
        for (const [cy, sy] of [[wy0 + 0.03, 1], [wy1 - 0.05, -1]]) for (const [cz, sz] of [[za + fr, 1], [za + w - fr, -1]]) for (let j = 0; j < 4; j++) { const f = (t) => [x, cy + sy * r * (1 - Math.sin((t * Math.PI) / 8)), cz + sz * r * (1 - Math.cos((t * Math.PI) / 8))]; shell.tri([[x, cy, cz], f(j), f(j + 1)], [[-s, 0, 0], [-s, 0, 0], [-s, 0, 0]], col(wall), [[0, 0], [0, 0], [0, 0]]); } // (its round corners)
        shell.box(0.018, wy1 - wy0, 0.018, X(s, hw - 0.008), wy0, za + fr + 0.0, '#3a3e45'); shell.box(0.018, wy1 - wy0, 0.018, X(s, hw - 0.008), wy0, za + w - fr, '#3a3e45');
        if (!fast && w > 1.2 && !tube) steel.box(0.02, 0.022, w - fr * 2, X(s, hw - 0.006), wy1 - 0.3, za + w / 2, '#8d929a'); // (the upper part opens)
        if (fast) shell.box(0.012, 0.2, w - fr * 2, X(s, hw - 0.004), wy1 - 0.22, za + w / 2, '#ddd6c8'); // (its blind, a little way down)
      }
      glass.quad([X(s, hw + 0.015), wy0, p], [X(s, hw + 0.015), wy0, q], [X(s, hw + 0.015), wy1, q], [X(s, hw + 0.015), wy1, p], col(white));
      if (fast || look.double) continue;
      // the row of adverts over the windows, tilted down to you
      const ay = wy1 + 0.045, ah = Math.min(0.3, C - 0.12 - ay), aw = ah * 1.72, y2 = ay + ah;
      if (ah > 0.12) for (let i = 0, c = Math.floor((n - 0.1) / (aw + 0.05)); i < c; i++) { const za = m + (i - c / 2) * (aw + 0.05) + 0.025, [u0, v0, u1, v1] = wide(Math.round(m * 3) + i * 3 + (s > 0 ? 1 : 0), 1.72), xa = X(s, hw - 0.03), xb = X(s, hw - 0.075), e = s > 0 ? [za, za + aw] : [za + aw, za]; ads.quad([xa, ay, e[1]], [xa, ay, e[0]], [xb, y2, e[0]], [xb, y2, e[1]], col(white), null, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map((v) => v)); shell.box(0.02, 0.018, aw + 0.02, X(s, hw - 0.028), ay - 0.018, za + aw / 2, '#8d929a'); }
    }
    for (const z of doors) {
      const x = X(s, hw), dt = Math.min(F + (tube ? 1.72 : 1.88), C - 0.18);
      shell.quad([x, dt, z - DW / 2 - 0.07], [x, dt, z + DW / 2 + 0.07], [x, wy1 + 0.02 > dt ? wy1 + 0.02 : dt, z + DW / 2 + 0.07], [x, wy1 + 0.02 > dt ? wy1 + 0.02 : dt, z - DW / 2 - 0.07], col(wall));
      shell.box(0.1, 0.2, DW + 0.16, X(s, hw - 0.05), dt, z, '#e2e4e6'); // the housing the screens sit in
      if (!fast) { screens.push([X(s, hw - 0.105), dt + 0.1, z - s * 0.32, -s, 0]); screens.push([X(s, hw - 0.105), dt + 0.1, z + s * 0.32, -s, 1]); }
      for (const e of [-1, 1]) { steel.box(0.07, dt - F, 0.05, X(s, hw - 0.02), F, z + e * (DW / 2 + 0.045), grey); steel.tube(0.016, X(s, hw - 0.07), F + 0.75, z + e * (DW / 2 + 0.1), X(s, hw - 0.07), F + 1.55, z + e * (DW / 2 + 0.1), pole); }
      // the leaves: a steel panel with a tall window in a black rubber frame, a bright edge where they meet
      for (const [h, e] of fast ? [['a', 0]] : [['a', -1], ['b', 1]]) {
        const P = leaves[`${s}${h}`], lw = fast ? DW : DW / 2, zc = z + e * (DW / 4), xo = X(s, hw + 0.05), ww = lw * 0.62, gy = F + 0.75, gt = dt - 0.16, c = '#d4d8dc';
        P.box(0.045, gy - F, lw, xo, F, zc, c); P.box(0.045, dt - gt, lw, xo, gt, zc, c); for (const o of [-1, 1]) P.box(0.045, gt - gy, (lw - ww) / 2, xo, gy, zc + (o * (lw + ww)) / 4, c);
        for (const o of [-1, 1]) P.box(0.055, gt - gy, 0.018, xo, gy, zc + (o * ww) / 2, '#22252a'); P.box(0.055, 0.018, ww, xo, gy, zc, '#22252a'); P.box(0.055, 0.018, ww, xo, gt - 0.018, zc, '#22252a');
        if (e) P.box(0.052, dt - F, 0.022, xo, F, z + e * 0.012, '#e3b92a');
        P.box(0.052, 0.07, lw * 0.5, xo, F + 0.62, zc, '#c23a2e');
      }
      for (let i = 0; i < 2; i++) plate(X(s, hw - 0.02 - i * 0.09), X(s, hw - 0.08 - i * 0.09), z - DW / 2, z + DW / 2, F + 0.004, '#e8c638', shell); // yellow at the step
    }
  }
  // ---- the ends: a partition with the way through to the next car (or the driver's cab)
  for (const [z, d, isCab] of [[end0, 1, cab < 0], [end1, -1, cab > 0]]) {
    const ow = I.open && !isCab ? Math.min(0.62, hw - 0.35) : 0.42, oh = Math.min(F + 1.95, C - 0.12), face = (x0, x1, y0, y1, k = wall, o = 0) => shell.quad([x0, y0, z + d * o], [x1, y0, z + d * o], [x1, y1, z + d * o], [x0, y1, z + d * o], col(k));
    for (const s of [-1, 1]) { face(s * ow, s * hw, F, C); steel.box(0.05, oh - F, 0.08, s * (ow + 0.02), F, z + d * 0.02, isCab ? grey : I.open ? pole : grey); }
    face(-ow, ow, oh, C + 0.02); steel.box(ow * 2 + 0.1, 0.05, 0.08, 0, oh, z + d * 0.02, grey);
    if (isCab || !I.open) { // a door with its window
      const gy = F + 0.95, gt = oh - 0.12, dc = isCab ? '#b8bdc3' : '#cfd3d7';
      steel.box(ow * 2, gy - F, 0.03, 0, F, z, dc); steel.box(ow * 2, oh - gt, 0.03, 0, gt, z, dc); for (const s of [-1, 1]) steel.box(0.1, gt - gy, 0.03, s * (ow - 0.05), gy, z, dc); steel.box(0.03, 0.22, 0.06, ow - 0.14, F + 0.98, z + d * 0.04, '#5a5e65');
      if (isCab) shell.box(ow * 2 - 0.2, gt - gy, 0.02, 0, gy, z - d * 0.02, '#15181c'); else glass.quad([-ow + 0.1, gy, z], [ow - 0.1, gy, z], [ow - 0.1, gt, z], [-ow + 0.1, gt, z], col(white));
    }
    if (!isCab) { // the bellows between the cars
      const out = z - d * 0.32; for (const s of [-1, 1]) for (let i = 0; i < 4; i++) shell.quad([s * (ow + (i % 2) * 0.05), F, z - d * 0.08 * i], [s * (ow + ((i + 1) % 2) * 0.05), F, z - d * 0.08 * (i + 1)], [s * (ow + ((i + 1) % 2) * 0.05), oh, z - d * 0.08 * (i + 1)], [s * (ow + (i % 2) * 0.05), oh, z - d * 0.08 * i], col('#3a3e45'));
      shell.quad([-ow, oh, z], [ow, oh, z], [ow, oh, out], [-ow, oh, out], col('#3a3e45')); shell.quad([-ow, F + 0.006, z], [ow, F + 0.006, z], [ow, F + 0.006, out], [-ow, F + 0.006, out], col('#8f949b'));
    }
    shell.box(0.16, 0.42, 0.1, hw - 0.22, F + 0.28, z + d * 0.07, '#c8281e'); shell.box(0.2, 0.26, 0.03, -(hw - 0.24), F + 1.25, z + d * 0.02, '#e9e9e6'); shell.box(0.06, 0.06, 0.02, -(hw - 0.24), F + 1.3, z + d * 0.04, '#c8281e'); // an extinguisher, the emergency call
    if (hw - ow > 0.5 && !fast) for (const s of [-1, 1]) { const w = Math.min(0.42, hw - ow - 0.12), [u0, v0, u1, v1] = tall(Math.round(z + 20) * 2 + s), xc = s * (ow + (hw - ow) / 2), h = w * 1.75, y = Math.min(F + 1.0, C - 0.25 - h), e = d > 0 ? [xc - w / 2, xc + w / 2] : [xc + w / 2, xc - w / 2]; if (s > 0 && y < F + 0.75) continue; ads.quad([e[0], y, z + d * 0.012], [e[1], y, z + d * 0.012], [e[1], y + h, z + d * 0.012], [e[0], y + h, z + d * 0.012], col(white), null, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]); }
  }
  // ---- seats
  const c1 = white, hard = I.cloth === 'shell' || I.cloth === 'steel', prio = I.prio || I.seat2 || I.seat || '#7a3f6f', plain = col(I.seat || '#2f5d9e'), tint = (hex) => { const a = col(hex); return '#' + new THREE.Color(Math.min(1, a.r / Math.max(0.02, plain.r)), Math.min(1, a.g / Math.max(0.02, plain.g)), Math.min(1, a.b / Math.max(0.02, plain.b))).getHexString(); };
  const bench = (s, p, q) => { // along the side: a place every 47 cm, hollowed a little, its back leaning on the wall
    const n = Math.max(1, Math.floor((q - p) / 0.47)), w = (q - p) / n, x = (o) => X(s, hw - o), low = F + 0.43, back = tube ? F + 0.86 : F + 0.88, edge = p < end0 + 2 || q > end1 - 2;
    shell.along([[x(0.46), F + 0.1], [x(0.42), F + 0.34], [x(0.02), F + 0.34]], p, q, '#3b3f47'); shell.quad([x(0.46), F + 0.1, p], [x(0.46), F + 0.1, q], [x(0.02), F + 0.1, q], [x(0.02), F + 0.1, p], col('#2b2e33'));
    for (let i = 0; i < n; i++) {
      const a = p + w * i + 0.006, b = a + w - 0.012, k = edge && I.prio ? tint(prio) : I.seat2 && hard && i % 3 === 1 ? tint(I.seat2) : c1;
      cloth.along([[x(0.5), low - 0.09], [x(0.525), low - 0.04], [x(0.5), low + 0.005], [x(0.4), low + 0.012], [x(0.25), low - 0.012], [x(0.13), low - 0.005], [x(0.1), low + 0.05], [x(0.085), low + 0.25], [x(0.05), back - 0.02], [x(0.01), back]], a, b, k);
      for (const z of [a, b]) cloth.quad([x(0.51), low - 0.08, z], [x(0.51), low, z], [x(0.1), low - 0.01, z], [x(0.1), low - 0.09, z], col(k));
      seats.push({ x: x(0.33), z: p + w * (i + 0.5), fx: -s, fz: 0 });
      if (tube && i) { shell.box(0.36, 0.035, 0.05, x(0.3), low + 0.2, p + w * i, '#2b2e33'); shell.box(0.04, 0.2, 0.04, x(0.16), low, p + w * i, '#2b2e33'); }
    }
    for (const z of [p - 0.03, q + 0.03]) { // the screens at its ends: glass in a steel hoop
      steel.tube(0.017, x(0.03), F + 1.42, z, x(0.46), F + 1.42, z, pole); steel.tube(0.017, x(0.46), F + 1.42, z, x(0.54), F + 1.3, z, pole); steel.tube(0.017, x(0.54), F + 1.3, z, x(0.54), F + 0.34, z, pole); steel.tube(0.017, x(0.54), F + 0.34, z, x(0.42), F + 0.2, z, pole);
      glass.quad([x(0.03), F + 0.9, z], [x(0.52), F + 0.9, z], [x(0.52), F + 1.4, z], [x(0.03), F + 1.4, z], col(white)); shell.box(0.5, 0.58, 0.022, x(0.28), F + 0.3, z, dim);
    }
    // the rail over it, with its straps
    const ry = Math.min(F + 1.88, C - 0.14), rx = x(0.5); steel.tube(0.017, rx, ry, p, rx, ry, q, pole); for (const z of [p + 0.05, q - 0.05]) steel.tube(0.013, rx, ry, z, rx, C + 0.01, z, pole);
    if (I.straps !== false && !tube) for (let z = p + 0.22; z < q - 0.1; z += I.straps ? 0.42 : 0.7) { shell.box(0.008, 0.17, 0.03, rx, ry - 0.18, z, '#eceae4'); const g = new THREE.TorusGeometry(0.052, 0.011, 5, 12); g.rotateY(Math.PI / 2); g.translate(rx, ry - 0.23, z); shell.geo(g, edge && I.prio ? '#f08a24' : '#f4f3ee'); }
    if (I.rack && q - p > 1.5) { const y = F + 1.72; for (let i = 0; i < 4; i++) steel.tube(0.009, x(0.1 + i * 0.08), y, p + 0.05, x(0.1 + i * 0.08), y, q - 0.05, grey); for (let z = p + 0.1; z < q; z += (q - p - 0.2) / 3) steel.box(0.36, 0.02, 0.025, x(0.2), y - 0.02, z, grey); }
  };
  // one seat facing dz (±1) at (x, z): cushion, back, headrest; high: a reclining one with arms and a table behind
  const chair = (x, z, dz, w, k, high) => {
    const S = (o, y) => [z + dz * o, y], low = F + 0.44, top = high ? F + 1.2 : F + 0.98, P = high ? [S(0.27, low - 0.1), S(0.3, low - 0.03), S(0.25, low + 0.02), S(0.0, low - 0.01), S(-0.16, low + 0.02), S(-0.2, low + 0.2), S(-0.25, low + 0.5), S(-0.31, top - 0.04), S(-0.35, top)] : [S(0.24, low - 0.08), S(0.26, low - 0.03), S(0.22, low + 0.012), S(0, low - 0.01), S(-0.15, low + 0.01), S(-0.19, low + 0.2), S(-0.23, top - 0.03), S(-0.26, top)];
    const side = (Q, a, b, col2, T) => { for (let i = 1; i < Q.length; i++) { const [za, ya] = Q[i - 1], [zb, yb] = Q[i], l = Math.hypot(zb - za, yb - ya) || 1, n = [0, Math.abs(zb - za) / l, (dz * (yb - ya)) / l]; T.quad([a, ya, za], [b, ya, za], [b, yb, zb], [a, yb, zb], col(col2), [n, n, n, n], [[a, ya + za], [b, ya + za], [b, yb + zb], [a, yb + zb]]); } };
    side(P, x - w / 2, x + w / 2, k, cloth);
    const B = [[z - dz * 0.27, low - 0.1], [z - dz * 0.3, low + 0.2], [z - dz * (high ? 0.4 : 0.31), top]]; side(B, x - w / 2, x + w / 2, '#5b6069', shell); // its shell, behind
    for (const e of [-1, 1]) { const ex = x + (e * w) / 2; for (let i = 3; i < P.length; i++) { const [za, ya] = P[i - 1], [zb, yb] = P[i], u = Math.min(1, (ya - low) / (top - low)), v = Math.min(1, (yb - low) / (top - low)), bk = (t) => z - dz * (0.27 + (high ? 0.13 : 0.04) * Math.max(0, t)); if (i > 4) shell.quad([ex, ya, za], [ex, yb, zb], [ex, yb, bk(v)], [ex, ya, bk(u)], col('#4d525b')); } shell.quad([ex, low - 0.1, z + dz * 0.27], [ex, low, z + dz * 0.27], [ex, low, z - dz * 0.27], [ex, low - 0.1, z - dz * 0.27], col('#4d525b')); }
    shell.box(w * 0.7, 0.3, 0.34, x, F, z - dz * 0.02, '#3b3f47');
    if (high) {
      const hz = z - dz * 0.325, h = [[hz + dz * 0.055, top - 0.23], [hz + dz * 0.035, top - 0.03]]; shell.quad([x - w * 0.36, h[0][1], h[0][0]], [x + w * 0.36, h[0][1], h[0][0]], [x + w * 0.36, h[1][1], h[1][0]], [x - w * 0.36, h[1][1], h[1][0]], col('#b9b7b1')); // (the white cloth: lit like the walls, it glowed)
      for (const e of [-1, 1]) shell.box(0.05, 0.05, 0.42, x + e * (w / 2 + 0.012), low + 0.18, z - dz * 0.02, '#2f333a'); shell.box(w * 0.8, 0.26, 0.025, x, low + 0.18, z - dz * 0.375, '#d5d7da'); shell.box(w * 0.66, 0.16, 0.03, x, low + 0.0, z - dz * 0.33, '#2b2e34');
    }
    seats.push({ x, z: z + dz * 0.02, fx: 0, fz: dz });
  };
  const bays = (s, p, q) => { // fours, facing
    const n = Math.floor((q - p) / 1.62), two = W > 2.55, w = 0.45; if (n < 1) return bench(s, p, q);
    const u = (q - p) / n; for (let i = 0; i < n; i++) for (const o of two || s < 0 ? [0.27, 0.73] : [0.27]) for (const dz of [1, -1]) chair(X(s, hw - o), p + u * i + (dz > 0 ? 0.34 : u - 0.34), dz, w, I.seat2 && (i + (dz > 0 ? 1 : 0)) % 2 ? tint(I.seat2) : c1, false);
    for (const z of [p - 0.02, q + 0.02]) { steel.tube(0.017, X(s, hw - 0.98), F, z, X(s, hw - 0.98), C, z, pole); shell.box(0.9, 1.0, 0.02, X(s, hw - 0.48), F + 0.1, z, dim); }
  };
  if (lay === 'rows') {
    const five = W > 3.2, xs = five ? [-1.33, -0.87, 0.42, 0.88, 1.34] : [-1.12, -0.64, 0.64, 1.12], pitch = fast ? 1.02 : 0.88, from = doors.length && Math.min(...doors) < end0 + 2.2 ? end0 + 2.5 : end0 + 0.9, to = doors.length && Math.max(...doors) > end1 - 2.2 ? end1 - 2.5 : end1 - 0.9;
    for (let z = from + 0.4, r = 0; z < to; z += pitch, r++) { if (!fast && doors.some((d) => Math.abs(d - z) < 1.05)) continue; for (const x of xs) if (Math.abs(x) < hw - 0.2) chair(x * (five ? (hw - 0.26) / 1.34 : (hw - 0.25) / 1.12), z, 1, 0.43, I.seat2 && r % 2 ? tint(I.seat2) : c1, fast); }
    if (fast) {
      for (const s of [-1, 1]) { // the luggage bins, the light under them
        const y = wy1 + 0.17, d = 0.5; shell.along([[X(s, hw), y], [X(s, hw - d), y + 0.04], [X(s, hw - d - 0.03), y + 0.09], [X(s, hw - d + 0.02), y + 0.13], [X(s, hw), y + 0.1]], from, to, '#e9e5dc'); lamps.along([[X(s, hw - 0.1), y - 0.004], [X(s, hw - 0.16), y - 0.002]], from + 0.2, to - 0.2, white); steel.tube(0.012, X(s, hw - d - 0.02), y + 0.17, from, X(s, hw - d - 0.02), y + 0.17, to, grey);
        for (let z = from + 1.2; z < to; z += 2.04) shell.box(d - 0.04, 0.2, 0.02, X(s, hw - d / 2), y + 0.04, z, '#dcd7cc');
        for (const z of [from - 0.05, to + 0.05]) { const o = 0.4; shell.quad([X(s, o), F, z], [X(s, hw), F, z], [X(s, hw), C, z], [X(s, o), C, z], col('#d9cfbd')); steel.box(0.04, C - F, 0.06, X(s, o), F, z, grey); const w = 0.62; screens.push([X(s, 0.4 + 0.42), F + 1.75, z + (z < mid ? 0.02 : -0.02), 0, s > 0 ? 0 : 1, z < mid ? 1 : -1]); void w; }
      }
      plate(-0.36, 0.36, from, to, F + 0.005, '#9fb0d8'); // the runner
    }
  } else for (const s of [-1, 1]) for (const [p0, q0] of segs) {
    const p = p0 + (p0 === end0 ? 0.08 : 0.16), q = q0 - (q0 === end1 ? 0.08 : 0.16), n = q - p; if (n < 0.9) continue;
    if (lay === 'bay' && n > 1.5) bays(s, p, q); else if (lay === 'mixed' && n > 1.5 && (s > 0) === (Math.round(p0) % 2 === 0)) bays(s, p, q); else bench(s, p, q);
  }
  // ---- poles by the doors, and down the middle where people stand; hanging adverts in Japan
  if (!fast) {
    for (const z of doors) { if (W > 2.7 && !I.straps) { steel.tube(0.019, 0, F, z, 0, C - 0.04, z, pole); } if (tube) for (const s of [-1, 1]) steel.tube(0.018, X(s, hw - 0.56), F, z + 0.95 * s, X(s, hw - 0.56), C - 0.02, z + 0.95 * s, pole); for (const s of [-1, 1]) if (!tube) steel.tube(0.014, X(s, hw - 0.55), C - 0.16, z - 0.8, X(s, hw - 0.55), C - 0.16, z + 0.8, pole); }
    if (tube) for (const s of [-1, 1]) steel.tube(0.017, s * 0.42, C - 0.13, end0 + 0.4, s * 0.42, C - 0.13, end1 - 0.4, pole);
    if (I.straps) for (let z = end0 + 1.7, i = 0; z < end1 - 1.2; z += 1.45, i++) for (const s of [-1, 1]) for (const d of [1, -1]) { // (one sheet either way)
      const w = 0.5, h = 0.32, y = C - 0.44, [u0, v0, u1, v1] = wide(i * 2 + (s > 0 ? 1 : 0) + (d > 0 ? 0 : 1), w / h), xc = s * 0.33, e = d > 0 ? [xc - w / 2, xc + w / 2] : [xc + w / 2, xc - w / 2]; ads.quad([e[0], y, z + d * 0.004], [e[1], y, z + d * 0.004], [e[1], y + h, z + d * 0.004], [e[0], y + h, z + d * 0.004], col(white), null, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]); if (d > 0) steel.box(w + 0.02, 0.014, 0.014, xc, y + h, z, grey); if (d > 0) steel.box(0.01, C - y - h - 0.02, 0.01, xc, y + h, z, grey);
    }
  }
  const out = {
    parts: [[shell.mesh(), shellMat], [steel.mesh(), steelMat], [lamps.mesh(), lightMat], [glass.mesh(), glassMat], [floor.mesh(), clothOf('floor', I.floor || '#80858f')], [cloth.mesh(), clothOf(I.cloth || 'plain', I.seat || '#2f5d9e', I.seat2)], [ads.mesh(), adsMat()]].filter((q) => q[0]),
    leaves: Object.fromEntries(Object.entries(leaves).map(([k, v]) => [k, v.mesh()])), steelMat, seats, screens, doors, hw, C, end0, end1, rows: lay === 'rows',
  };
  cache.set(key, out);
  return out;
}
// a car's insides as a group (seats: whose places people take come with the parts, .seats)
export function cabinGroup(I) {
  const g = new THREE.Group();
  for (const [geo, mat] of I.parts) { const o = new THREE.Mesh(geo, mat); o.receiveShadow = true; o.castShadow = mat === shellMat; if (mat === glassMat) o.renderOrder = 2; g.add(o); }
  g.leaves = {}; for (const [k, geo] of Object.entries(I.leaves)) if (geo) g.add((g.leaves[k] = new THREE.Mesh(geo, steelMat)));
  return g;
}
