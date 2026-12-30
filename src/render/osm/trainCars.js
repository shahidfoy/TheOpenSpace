import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// THE CARS OF A TRAIN, from outside. A body drawn along the car from its own cross-section (straight sides under a rounded
// roof; London's tube cars round all the way), with single windows, door leaves in their own colour, a cab with a face; the
// long nose of a high-speed train is the same skin drawn in to a point. Colours sit on the skin by height: the skirt, the
// body, the line's stripe, what is over the windows. Windows and lamps are a mesh of their own (lit at night), and the open
// doorways another. The look comes from trains.js lookOf (data/fleets.js; Japan's lines from railLines.js).

const col = (c) => new THREE.Color(c);
const GLASS = '#1a2027', LAMP = '#fff6d8', TAIL = '#b3201a', LED = '#ffb347', DARK = '#2a2c30';
const cache = new Map();

export const isFast = (look) => look.kind === 'shinkansen' || look.kind === 'hsr';
// the doors of a car: their middles along it (car metres, +z the cab end of a head car)
export function carDoors(look, cab = 0) {
  const L = look.len, out = [];
  if (isFast(look)) { for (const e of [1, -1]) if (!(cab && e === cab)) out.push(e * (L / 2 - 1.6)); return out; }
  const n = look.kind === 'tram' ? 2 : look.doors || (L > 18 ? 4 : 3), gap = L / n;
  for (let d = 0; d < n; d++) { const z = -L / 2 + gap * (d + 0.5); if (!(cab && Math.abs(z * cab - L / 2) < 2.2)) out.push(z); }
  return out;
}
export const DOOR_W = 1.3;

// triangles gathered with their colours, flat or smooth as their normals say
class Skin {
  constructor() { this.p = []; this.n = []; this.c = []; }
  quad(a, b, c, d, k, na, nb, nc, nd) {
    for (const [v, m] of [[a, na], [b, nb], [c, nc], [a, na], [c, nc], [d, nd]]) { this.p.push(...v); this.n.push(...m); this.c.push(k.r, k.g, k.b); }
  }
  flat(a, b, c, d, k) { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1, m = n.map((x) => x / l); this.quad(a, b, c, d, k, m, m, m, m); }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); return g; }
}
function box(parts, sx, sy, sz, x, y, z, c, turn = 0) {
  let g = new THREE.BoxGeometry(sx, sy, sz); if (turn) g.rotateX(turn); g.translate(x, y, z); g = g.toNonIndexed(); g.deleteAttribute('uv');
  const k = col(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); parts.push(g);
}
function wheel(parts, r, w, x, y, z, c) {
  let g = new THREE.CylinderGeometry(r, r, w, 14); g.rotateZ(Math.PI / 2); g.translate(x, y, z); g = g.toNonIndexed(); g.deleteAttribute('uv');
  const k = col(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); parts.push(g);
}
// half the car's width at height y (0: the body's bottom, 1: its roof's crown)
function halfAt(look, y, y0) {
  const W = look.w / 2, H = look.h, tube = look.shape === 'tube';
  if (tube) { const r0 = y0 + (H - y0) * 0.42; return y <= r0 ? W * (1 - 0.05 * ((r0 - y) / (r0 - y0)) ** 2) : W * Math.sqrt(Math.max(0, 1 - ((y - r0) / (H - r0 + 0.02)) ** 2.3)); }
  const R = isFast(look) ? 0.9 : look.kind === 'monorail' ? 0.35 : 0.55, t = H - R; // (the roof's shoulder)
  const low = isFast(look) ? 0.1 * Math.max(0, 1 - (y - y0) / 0.8) ** 2 : 0;
  return y <= t ? W - low : (W - R * 1.25) + R * 1.25 * Math.sqrt(Math.max(0, 1 - ((y - t) / R) ** 2));
}

// A BOGIE: two axles in a frame, as wide as the rails it is on are apart. Its own middle, the rails' top at y 0: the wheels'
// treads stand on the rails, their flanges hang inside them. Every car stands on two (trains.js puts each one's axles on the
// track; they were part of the car, stiff, all of one width: off the rails on every bend, hump and narrow line)
export const AXLES = 1.05, pivotOf = (look) => look.len / 2 - Math.min(3.6, look.len * 0.18); // m: an axle from its middle; a bogie from its car's
export function bogieGeo(gauge, tram = false) {
  const key = `bogie ${gauge} ${tram}`; if (cache.has(key)) return cache.get(key);
  const parts = [], g = gauge / 2, r = tram ? 0.33 : 0.42, f = g + 0.24, h = r + 0.13;
  for (const e of [-1, 1]) {
    box(parts, 0.14, 0.24, AXLES * 2 + 0.55, e * f, h, 0, '#1d1f22');
    for (const o of [-AXLES, AXLES]) {
      wheel(parts, r, 0.11, e * (g + 0.02), r, o, '#6a6d72'); wheel(parts, r + 0.03, 0.025, e * (g - 0.05), r, o, '#53565b'); wheel(parts, r * 0.45, 0.13, e * (g + 0.025), r, o, '#2b2d31');
      box(parts, 0.2, 0.22, 0.26, e * f, r, o, '#26282c');
    }
  }
  for (const o of [-AXLES, AXLES]) wheel(parts, 0.08, gauge, 0, r, o, '#3a3c40');
  box(parts, f * 2, 0.2, 0.6, 0, h + 0.03, 0, '#1d1f22');
  const G = mergeGeometries(parts); G.computeBoundingSphere(); cache.set(key, G);
  return G;
}

// look: { len, w, h, body, lower, band, top, door, front, roof, kind, shape, doors, double, nose, cab: -1|0|1, panto }
export function carGeo(look) {
  const key = JSON.stringify(look); if (cache.has(key)) return cache.get(key);
  const { len: L, w: W, h: H, body, kind, cab, panto } = look, fast = isFast(look), mono = kind === 'monorail', tram = kind === 'tram';
  const y0 = mono ? -1.3 : tram ? 0.45 : fast ? 0.55 : 0.92, F = 1.12, lit = [], parts = [], S = new Skin(), G = new Skin();
  const stripe = look.band || look.stripe, roof = look.roof || (fast ? look.top || '#dfe2e5' : '#8c9096');
  // the windows' height; two rows of them on two decks
  const wy = tram ? [1.55, 2.75] : fast ? [2.1, 2.72] : look.shape === 'tube' ? [1.72, 2.42] : [1.92, 2.82];
  const rows = look.double ? [[1.05, 1.75], [2.75, 3.5]] : [wy];
  // colours up the side, from the bottom: [up to, colour]
  const paint = [];
  if (look.lower) paint.push([look.double ? 0.98 : fast ? 1.1 : 1.35, look.lower]);
  if (stripe && !tram && look.bandAt !== 'front' && look.bandAt !== 'pole') { const b = look.double ? 2.05 : fast ? 1.6 : 1.55; paint.push([b, body], [b + (fast ? 0.2 : 0.22), stripe]); }
  if (tram && look.stripe) paint.push([0.85, look.stripe]);
  paint.push([fast || look.double ? H - 0.55 : wy[1] + 0.28, body]);
  if (!look.double && !fast && stripe && !look.bandAt && !tram && body !== stripe && look.jp) paint.push([wy[1] + 0.4, stripe]);
  paint.push([H - 0.42, look.top || body], [99, roof]);
  const at = (y) => paint.find((q) => y < q[0])[1];
  // the heights the skin is cut at: the paint's edges, and the roof's curve
  const ys = new Set([y0, H]); for (const q of paint) if (q[0] > y0 && q[0] < H) ys.add(q[0]);
  for (let i = 1; i < 9; i++) ys.add(H - (look.shape === 'tube' ? (H - y0) * 0.6 : 0.9) * Math.sin(((i / 9) * Math.PI) / 2) ** 2);
  if (fast) for (let y = y0 + 0.25; y < H; y += 0.25) ys.add(y);
  const Y = [...ys].sort((a, b) => a - b).filter((y, i, A) => !i || y - A[i - 1] > 0.004);
  const nose = cab ? (fast ? Math.min(look.nose || 9.5, L * 0.6) : tram ? 0.7 : look.shape === 'tube' ? 0.35 : 0.55) : 0, end = L / 2 - (cab ? 0 : 0.18);
  // the stations along it: [z, how far into the nose 0…1]
  const Z = [[-end, 0]]; if (cab) { const n = fast ? 22 : 5; for (let i = 0; i <= n; i++) Z.push([end - nose + (nose * i) / n, i / n]); } else Z.push([end, 0]);
  const flip = cab < 0 ? -1 : 1;
  // a point of the skin: height y, side s, at a station
  const ring = (y, f) => {
    let w = halfAt(look, y, y0), h = y;
    if (f > 0) {
      if (fast) { const e = f ** 1.7, lowTop = y0 + 0.55, k = (y - y0) / (H - y0); h = y0 + 0.05 * f + k * ((H - y0) * (1 - e) + lowTop * 0.75 * e); w *= 1 - 0.62 * f ** 2.6; if (f > 0.86) { const r = Math.sqrt(Math.max(0.03, 1 - ((f - 0.86) / 0.14) ** 2)), m = y0 + 0.42; w *= r; h = m + (h - m) * (0.35 + 0.65 * r); } }
      else { const e = f * f; w *= 1 - 0.06 * e; h = y - Math.max(0, y - H * 0.75) * 0.12 * e; }
    }
    return [w, h];
  };
  const cGlass = col(GLASS), front = col(look.front || body), base = Y.map((y) => col(at(y - 0.002))), noseC = col(look.top || body);
  for (let i = 1; i < Z.length; i++) {
    const [za, fa] = Z[i - 1], [zb, fb] = Z[i];
    for (let j = 1; j < Y.length; j++) for (const s of [1, -1]) {
      const [w0, h0] = ring(Y[j - 1], fa), [w1, h1] = ring(Y[j], fa), [w2, h2] = ring(Y[j], fb), [w3, h3] = ring(Y[j - 1], fb);
      const a = [s * w0, h0, za * flip], b = [s * w1, h1, za * flip], c = [s * w2, h2, zb * flip], d = [s * w3, h3, zb * flip];
      const nrm = (w, h, ww, hh, z) => { const nx = Math.max(0.02, hh - h), ny = w - ww, l = Math.hypot(nx, ny) || 1; return [(s * nx) / l, ny / l, z * flip]; };
      const e = fast && fb > 0 ? 0.35 * fb : 0, na = nrm(w0, h0, w1, h1, e), nc = nrm(w3, h3, w2, h2, e), up = Y[Math.min(Y.length - 1, j + 1)], pu = ring(up, fa), qu = ring(up, fb), nb = j + 1 < Y.length ? nrm(w1, h1, pu[0], pu[1], e) : [0, 1, 0], nd = j + 1 < Y.length ? nrm(w2, h2, qu[0], qu[1], e) : [0, 1, 0];
      let k = base[j];
      if (fast && fa > 0.02) { const f = (fa + fb) / 2, v = (Y[j] - y0) / (H - y0); if (f > 0.3 && f < 0.56 && v > 0.72) k = cGlass; else if (v < 0.24) k = look.lower ? col(look.lower) : base[j]; else if (f > 0.55 && look.front) k = front; else if (v > 0.8) k = noseC; }
      const out = (k === cGlass ? G : S), order = (s > 0) === (flip > 0) ? [a, b, c, d, k, na, nb, nd, nc] : [d, c, b, a, k, nc, nd, nb, na];
      out.quad(...order);
    }
    { // the roof's flat crown between its two sides
      const [w1, h1] = ring(H, fa), [w2, h2] = ring(H, fb), f = (fa + fb) / 2, k = fast && f > 0.3 && f < 0.56 ? cGlass : fast && f > 0.55 && look.front ? front : fast && fa > 0.02 ? noseC : base[Y.length - 1], up = [0, 1, fast ? 0.35 * fb * flip : 0];
      const q = [[w1, h1, za * flip], [-w1, h1, za * flip], [-w2, h2, zb * flip], [w2, h2, zb * flip]]; (k === cGlass ? G : S).quad(...(flip > 0 ? q : q.reverse()), k, up, up, up, up);
    }
  }
  // its ends: closed, dark where the next car's gangway is
  const close = (z, f, dir, k) => { for (let j = 1; j < Y.length; j++) { const [w0, h0] = ring(Y[j - 1], f), [w1, h1] = ring(Y[j], f); const q = [[-w0, h0, z], [w0, h0, z], [w1, h1, z], [-w1, h1, z]]; S.flat(...(dir > 0 ? q : q.reverse()), k); } };
  close(-end * flip, 0, -flip, col('#4a4e55')); close(end * flip, cab ? 1 : 0, flip, cab ? (fast ? front : front) : col('#4a4e55'));
  // floor under it
  S.flat([-W / 2 + 0.05, y0, end * flip - nose * 0.8 * flip], [-W / 2 + 0.05, y0, -end * flip], [W / 2 - 0.05, y0, -end * flip], [W / 2 - 0.05, y0, end * flip - nose * 0.8 * flip], col(DARK));
  // windows: one by one between the doors, each in a dark frame; and the door leaves
  const doors = carDoors(look, cab), z1 = cab > 0 ? end - nose - (fast ? 0.8 : 1.5) : end - 0.35, z0 = cab < 0 ? -end + nose + (fast ? 0.8 : 1.5) : -end + 0.35;
  const pane = (y, h, z, w, c, off = 0.012, to = lit) => { const n = look.shape === 'tube' ? 6 : 1, K = to === lit ? G : S; for (const s of [1, -1]) for (let i = 0; i < n; i++) { const a = y + (h * i) / n, b = y + (h * (i + 1)) / n, lo = halfAt(look, a, y0) + off, hi = halfAt(look, b, y0) + off, A = [s * lo, a, z - w / 2], B = [s * hi, b, z - w / 2], C = [s * hi, b, z + w / 2], D = [s * lo, a, z + w / 2]; K.flat(...(s > 0 ? [A, B, C, D] : [D, C, B, A]), col(c)); } };
  const cuts = fast ? doors.map((z) => [z - 0.6, z + 0.6]) : doors.map((z) => [z - DOOR_W / 2 - 0.12, z + DOOR_W / 2 + 0.12]); cuts.sort((a, b) => a[0] - b[0]);
  const runs = []; let a0 = z0; for (const [p, q] of cuts) { if (p > a0 + 0.3) runs.push([a0, p]); a0 = Math.max(a0, q); } if (z1 > a0 + 0.3) runs.push([a0, z1]);
  for (const [y, yt] of rows) for (const [p, q] of runs) {
    const n = Math.max(1, Math.round((q - p) / (fast ? 1.02 : look.double ? 1.8 : q - p < 2.2 ? 9 : 1.75))), w = (q - p) / n;
    if (!fast) pane(y - 0.05, yt - y + 0.1, (p + q) / 2, q - p - 0.1, '#33373d', 0.008, S);
    for (let i = 0; i < n; i++) pane(y, yt - y, p + w * (i + 0.5), Math.max(0.3, w - (fast ? 0.42 : 0.16)), GLASS, 0.016);
  }
  const doorC = look.door || body, dy = tram ? 0.55 : mono ? -0.2 : 1.05, dh = tram ? 2.2 : Math.min(look.shape === 'tube' ? 1.6 : 1.95, H - 0.55 - dy);
  for (const z of doors) {
    const w = fast ? 0.86 : DOOR_W;
    pane(dy, dh, z, w + 0.1, '#33373d', 0.014, S);
    for (const e of fast ? [0] : [-1, 1]) {
      const lw = fast ? w : w / 2 - 0.015, zc = z + e * (w / 4 + 0.004);
      pane(dy + 0.03, dh - 0.06, zc, lw, doorC, 0.024, S);
      if (stripe && look.jp && !fast) pane(1.55, 0.22, zc, lw, stripe, 0.027, S);
      pane(dy + dh * 0.44, dh * 0.44, zc, lw * (fast ? 0.42 : 0.62), GLASS, 0.03);
    }
  }
  // ---- the cab's face: a dark mask with the windscreen, the destination in lights, the lamps
  if (cab && !fast) {
    const z = cab * (end + 0.012), fy = look.shape === 'tube' ? 1.62 : tram ? 1.45 : 1.85, top = Math.min(H - 0.35, fy + (tram ? 1.4 : look.double ? 1.2 : 1.15)), wAt = (y) => ring(y, 1)[0];
    const plate = (x0, x1, ya, yb, dz, c, to = S) => { const q = [[x0, ya, z + cab * dz], [x1, ya, z + cab * dz], [x1, yb, z + cab * dz], [x0, yb, z + cab * dz]]; to.flat(...(cab > 0 ? q : q.reverse()), col(c)); };
    const w = Math.min(wAt(fy), wAt(top)) - 0.1;
    plate(-w, w, fy - 0.1, top + 0.08, 0.004, '#101317');
    const middle = look.shape === 'tube' || (!look.jp && look.w < 2.9 && !tram); // (a door in the middle of its face)
    if (middle) { plate(-w + 0.06, -0.4, fy, top - 0.02, 0.01, GLASS, G); plate(0.4, w - 0.06, fy, top - 0.02, 0.01, GLASS, G); plate(-0.34, 0.34, y0 + 0.15, top + 0.02, 0.012, look.front || body); plate(-0.24, 0.24, fy + 0.05, top - 0.12, 0.016, GLASS, G); }
    else plate(-w + 0.08, w - 0.08, fy, top - 0.26, 0.01, GLASS, G);
    plate(-0.42, 0.42, top - 0.2, top - 0.04, 0.018, LED, G);
    if (stripe) plate(-wAt(1.4) + 0.05, wAt(1.4) - 0.05, 1.42, 1.6, 0.008, stripe);
    for (const s of [-1, 1]) { const x = s * (wAt(1.3) - 0.42); plate(x - 0.2, x + 0.2, 1.08, 1.3, 0.008, '#101317'); plate(x - 0.17, x + 0.02, 1.11, 1.27, 0.014, LAMP, G); plate(x + 0.05, x + 0.17, 1.11, 1.27, 0.014, TAIL, G); }
    box(parts, W * 0.72, 0.3, 0.3, 0, 0.62, cab * (end - 0.05), DARK); box(parts, 0.3, 0.26, 0.5, 0, 0.75, cab * (end + 0.12), '#1b1d20'); // the valance, the coupler
  } else if (cab) for (const s of [-1, 1]) { const f = 0.7, [w, h] = ring(y0 + (H - y0) * 0.45, f), zz = cab * (end - nose * (1 - f)); box(lit, 0.16, 0.12, 0.7, s * w * 0.93, h + 0.03, zz, LAMP); }
  // ---- under the floor, and on the roof
  if (mono) box(parts, 0.95, 0.3, L - 1.5, 0, -1.3, 0, '#9a9ca0');
  else {
    for (const s of [-1, 1]) { // (its bogies are things of their own, on the rails: bogieGeo)
      if (!cab || s !== cab) box(parts, 1.35, Math.min(2.2, H - 1.5), 0.24, 0, 1.05 + Math.min(2.2, H - 1.5) / 2, s * (L / 2 - 0.1), '#26282c'); // the gangway's bellows
    }
    if (!fast) for (const [z, w, k] of [[-L * 0.14, 2.2, '#33363b'], [0.4, 1.5, '#3d4046'], [L * 0.13, 1.9, '#303338']]) for (const e of [-1, 1]) box(parts, 0.7, 0.46, w, e * (W / 2 - 0.55), 0.68, z, k);
    else box(parts, W - 0.5, 0.35, L - (cab ? nose + 3 : 1), 0, 0.42, cab ? (-cab * nose) / 2 : 0, '#6f757d');
  }
  if (!fast && !look.double && look.shape !== 'tube') for (const s of kind === 'emu' ? [-1, 1] : [0]) { box(parts, 1.75, 0.3, 2.8, 0, H + 0.1, s * L * 0.23, '#b2b6ba'); for (let i = -1; i <= 1; i += 2) box(parts, 0.9, 0.04, 1.0, 0, H + 0.27, s * L * 0.23 + i * 0.68, '#6d7176'); }
  if (panto && !mono) { // a single-arm pantograph
    const py = H + 0.05; box(parts, 1.1, 0.14, 1.1, 0, py + 0.07, 0, '#4a4d52');
    box(parts, 0.09, 0.09, 1.25, 0, py + 0.42, 0.28, '#5a5d62', 0.62); box(parts, 0.07, 0.07, 1.25, 0, py + 0.98, 0.24, '#5a5d62', -0.62); box(parts, 1.75, 0.05, 0.34, 0, py + 1.22, -0.28, '#3a3d42');
  }
  parts.push(S.geo()); lit.push(G.geo());
  // an open doorway: the lit car seen through it (its floor, the far wall with its window, the ceiling's light, a pole)
  const dw = [], dW = fast ? 0.86 : DOOR_W, dx = halfAt(look, dy + dh / 2, y0) + 0.045, bit = (a, b, z, w, c, out) => { const o = new THREE.BoxGeometry(0.05, (b - a) * dh, w), C = new THREE.Color(c), n = o.attributes.position.count, A = new Float32Array(n * 3); for (let i = 0; i < n; i++) C.toArray(A, i * 3); o.setAttribute('color', new THREE.BufferAttribute(A, 3)); o.translate(dx + out, dy + ((a + b) / 2) * dh, z); dw.push(o); };
  for (const z of doors) { bit(0.005, 0.995, z, dW, '#a9a59c', 0); bit(0.005, 0.13, z, dW, '#54575e', 0.003); bit(0.13, 0.17, z, dW, '#77746d', 0.003); bit(0.45, 0.8, z, dW * 0.7, '#1b222c', 0.003); bit(0.93, 0.995, z, dW, '#e4dfd2', 0.003); bit(0.13, 0.93, z + dW * 0.2, 0.035, '#d4d6d9', 0.006); }
  const g = { body: mergeGeometries(parts), lit: mergeGeometries(lit), door: dw.length ? mergeGeometries(dw) : null };
  g.body.computeBoundingSphere(); g.lit.computeBoundingSphere(); cache.set(key, g);
  return g;
}
