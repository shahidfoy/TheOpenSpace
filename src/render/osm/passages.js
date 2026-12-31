import * as THREE from 'three';
import { StructMesh } from './structMesh.js';
import { nightSign } from './signLight.js';

// THE TUNNELS THROUGH BUILDINGS. Where a street runs in under a building the converter takes a clean opening out of it
// (scripts/plateau/bore.mjs, tunnels.json) and hands on what was solid beside and over it. This lines and fits it out as
// a street tunnel in Tokyo is: a concrete kerb wall with its drains and reflectors, enamelled panels over it in steel
// frames with one coloured band the whole way, lamps along the top corner, a tray of cables and two pipes, hose cabinets
// and green way-out lamps, a panelled ceiling with lights let into it, and over each way in a steel beam in black and
// yellow with the height limit on it. In the square's frame (metres east, up, south).
const C = { granite: 0x6d6a72, kerb: 0xc9c7bf, panel: 0xe8e4d8, conc: 0xb9b6ae, steel: 0x5d8389, dark: 0x33363c, tray: 0x8b9398, orange: 0xf07a35, teal: 0x2f6d78, pipe: 0xd8d5cb, red: 0xd8332a, green: 0x3ddc84, lamp: 0xffe9c4, soffit: 0xcfd0cc, yellow: 0xf5b916, white: 0xf4f3ee };
// (by country: the two colours of the band, and what the height limit's sign says; tall: in feet and inches)
const JP = { band: [C.orange, C.teal], words: ['高さ制限', 'MAX HEIGHT'] };
export const PLACES = { jp: JP, asia: { band: [C.orange, C.teal], words: ['MAX HEIGHT', 'CLEARANCE'] }, us: { band: [0x2f7f86, 0xe9b52c], words: ['CLEARANCE', 'LOW BRIDGE'], tall: true, plate: '#f6c62b' }, uk: { band: [0x2b5fa8, 0xd8332a], words: ['Low arch', 'MAX HEADROOM'], tall: true }, eu: { band: [0x2f6fb0, 0xe9b52c], words: ['MAX', 'HEIGHT LIMIT'] } };
export const place = (r) => (!r ? PLACES.eu : r.lon > 129 && r.lon < 146 && r.lat > 30 && r.lat < 46 ? PLACES.jp : r.uk ? PLACES.uk : r.lon < -60 && r.lat > 24 ? PLACES.us : r.asia ? PLACES.asia : PLACES.eu);
const signs = new Map(); // (one picture for all that say the same)
// does any of these stretches end (1) or begin (0) within half a metre of (x, z)?
function near(walls) {
  if (walls.near) return walls.near; // (made once, when they are all there)
  const at = new Map();
  for (const w of walls) for (const e of [0, 1]) { const x = w[1 + e * 2], z = w[2 + e * 2], k = `${e},${Math.floor(x)},${Math.floor(z)}`, l = at.get(k); if (l) l.push([x, z]); else at.set(k, [[x, z]]); }
  return (walls.near = (x, z, e) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of at.get(`${e},${Math.floor(x) + i},${Math.floor(z) + j}`) || []) if (Math.hypot(p[0] - x, p[1] - z) < 0.5) return true; return false; });
}
const KERB = 0.85, mix = (a, b, f) => a + (b - a) * f;

const normal = ([ax, ay, az, bx, by, bz, cx, cy, cz]) => [(by - ay) * (cz - az) - (bz - az) * (cy - ay), (bz - az) * (cx - ax) - (bx - ax) * (cz - az), (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)];

export class Passages {
  // (wait: whoever makes it goes through its steps himself, a few at a time)
  constructor(T, mats, quality, at = PLACES.jp, wait = false) {
    this.at = at;
    this.group = new THREE.Group(); this.group.name = 'passages';
    this.walls = []; this.lights = []; // (what stops you; where the lamps' light lies on the road)
    this.fine = quality !== 'mobile' && quality !== 'low';
    if (!wait) for (const _ of this.steps(T, mats));
  }
  *steps(T, mats) {
    const B = new StructMesh(), F = new StructMesh(); // (the lining; its fittings)
    // (all: every stretch there is, where it is laid in parts; one that goes on into another's, whoever it belongs to, has no end there)
    const all = T.all && near(T.all), ends = new Set(T.walls.map((w) => this.key(w[0], w[3], w[4]))), starts = new Set(T.walls.map((w) => this.key(w[0], w[1], w[2])));
    let work = 0;
    for (const w of T.walls) { if ((++work & 15) === 0) yield; this.wall(B, F, w, T.regions[w[0]], all ? !all(w[1], w[2], 1) : !ends.has(this.key(w[0], w[1], w[2])), all ? !all(w[3], w[4], 0) : !starts.has(this.key(w[0], w[3], w[4]))); }
    yield;
    this.ceiling(B, T);
    yield;
    for (const [r, ...c] of T.rest || []) { const [ax, , az, bx, , bz, cx, , cz] = c, l = [[ax, az, bx, bz], [bx, bz, cx, cz], [cx, cz, ax, az]].map((e) => [e[2] - e[0], e[3] - e[1]]).sort((p, q) => Math.hypot(...q) - Math.hypot(...p))[0], m = Math.hypot(...l) || 1; B.poly(75, T.regions[r].kind === 'road' ? C.conc : C.panel, [0, 1, 2].map((k) => [c[k * 3], c[k * 3 + 1], c[k * 3 + 2], (c[k * 3] * l[0] + c[k * 3 + 2] * l[1]) / m, c[k * 3 + 1]]), normal(c)); }
    const boards = [];
    for (const m of T.mouths) this.mouth(B, m, T.regions[m[0]], boards);
    yield;
    if (B.P.length) this.group.add(B.mesh(mats.struct, 'passage-lining'));
    yield;
    if (F.P.length) this.group.add(F.mesh(mats.struct, 'passage-fittings', false));
    if (boards.length) this.group.add(this.boards(boards));
  }
  key(r, x, z) { return `${r},${Math.round(x * 5)},${Math.round(z * 5)}`; }
  // one stretch of a side: from (ax, az) to (bx, bz), the road on its left; l: where it starts, h: where it ends, g: the road
  wall(B, F, [, ax, az, bx, bz, l0, l1, h0, h1, g0, g1, s0, , slim], { kind, clear }, first, last) {
    const L = Math.hypot(bx - ax, bz - az); if (L < 0.02) return;
    const tx = (bx - ax) / L, tz = (bz - az) / L, nx = -tz, nz = tx, at = (t, o, y) => [ax + tx * t * L + nx * o, y, az + tz * t * L + nz * o];
    this.walls.push([ax, az, bx, bz, Math.min(l0, l1), Math.max(h0, h1)]);
    // (a strip of it between two heights over the road, o out from the wall)
    const strip = (M, k, col, y0, y1, o0 = 0, o1 = o0, up = 0, sd = 0) => {
      const a0 = Math.max(l0, g0 + y0), a1 = Math.min(h0, g0 + y1), b0 = Math.max(l1, g1 + y0), b1 = Math.min(h1, g1 + y1);
      if (up ? a1 < g0 + y1 - 1e-3 || b1 < g1 + y1 - 1e-3 : a1 - a0 < 0.02 && b1 - b0 < 0.02) return;
      M.poly(k, col, [[...at(0, o0, up ? g0 + y0 : a0), s0, a0 - g0], [...at(1, o0, up ? g1 + y0 : b0), s0 + L, b0 - g1], [...at(1, o1, up ? g1 + y1 : Math.max(b0, b1)), s0 + L, up ? b0 - g1 + Math.abs(o1 - o0) : b1 - g1], [...at(0, o1, up ? g0 + y1 : Math.max(a0, a1)), s0, up ? a0 - g0 + Math.abs(o1 - o0) : a1 - g0]], up ? [0, up, 0] : [nx, 0, nz], sd);
    };
    const at2 = this.at, top = Math.min(h0 - g0, h1 - g1), low = Math.max(l0 - g0, l1 - g1);
    if (slim || (kind === 'road' && Math.min(h0 - g0, h1 - g1) < clear - 0.3)) { strip(B, 75, C.granite, -20, 30, 0, 0, 0, 9); strip(B, 91, C.kerb, -1, 0.35, 0.06); return; } // (a ground floor set back, or a low house cut through with the sky over it)
    if (kind !== 'road' || top < 2.6 || low > 1) { strip(B, kind === 'rail' ? 98 : 75, kind === 'road' ? C.conc : C.panel, -20, 30, 0, 0, 0, 3); return; } // (beside the railway, in the station; a low wall, or the edge of a floor)
    strip(B, 79, C.conc, -20, -1); strip(B, 91, C.kerb, -1, KERB, 0.14, 0.14); strip(B, 91, C.kerb, KERB, KERB, 0, 0.14, 1);
    strip(B, 75, C.panel, KERB, 30, 0, 0, 0, 6);
    strip(F, 79, at2.band[0], 1.5, 1.72, 0.02); strip(F, 79, at2.band[1], 1.72, 1.82, 0.02);
    if (first) this.jamb(B, at(0, 0, 0), [tx, tz], [nx, nz], g0, h0); if (last) this.jamb(B, at(1, 0, 0), [-tx, -tz], [nx, nz], g1, h1);
    if (top < 3.4) return;
    // the tray of cables and the pipes under the ceiling, the lamps over them
    strip(F, 90, C.tray, top - 0.62, top - 0.5, 0.26); strip(F, 79, C.dark, top - 0.62, top - 0.62, 0, 0.26, -1); strip(F, 79, C.dark, top - 0.5, top - 0.5, 0, 0.26, 1);
    if (this.fine) for (const [y, r, col] of [[top - 0.8, 0.05, C.pipe], [top - 0.95, 0.035, C.red]]) F.tube(79, col, at(0, 0.09, g0 + y), at(1, 0.09, g1 + y), r, 6);
    const each = (step, off, fn) => { for (let s = Math.ceil((s0 - off) / step) * step + off; s < s0 + L; s += step) { const t = (s - s0) / L; fn(at(t, 0, mix(g0, g1, t)), t); } };
    const box = (k, col, p, y, o, hl, hw, h) => F.box(k, col, [p[0] + nx * o, p[1] + y, p[2] + nz * o], [tx, tz], hl, hw, h, { bottom: true });
    each(3, 1.5, (p, t) => { // a lamp in its housing, tipped towards the road
      box(79, C.dark, p, top - 0.3, 0.16, 0.7, 0.15, 0.2);
      const q = (a, o, y) => { const e = at(t + a / L, o, 0); return [e[0], p[1] + top + y, e[2], 0, 0]; };
      F.poly(96, C.lamp, [q(-0.62, 0.06, -0.32), q(0.62, 0.06, -0.32), q(0.62, 0.33, -0.2), q(-0.62, 0.33, -0.2)], [nx, -1, nz]);
    });
    each(3.6, 0, (p) => { if (top > 1.9) F.box(90, C.steel, [p[0] + nx * 0.03, p[1] + KERB, p[2] + nz * 0.03], [tx, tz], 0.07, 0.04, top - 0.62 - KERB); }); // (the panels' frames)
    each(9, 4.5, (p) => { this.lights.push([p[0] + nx * 1.6, p[1], p[2] + nz * 1.6]); });
    each(21.6, 7.2, (p) => { box(79, C.red, p, 0.95, 0.12, 0.42, 0.12, 0.95); box(79, C.white, p, 1.3, 0.245, 0.3, 0.006, 0.28); box(96, 0xff3a2a, p, 2.0, 0.1, 0.07, 0.07, 0.12); }); // (a hose cabinet, its red lamp)
    each(21.6, 18, (p) => { box(79, C.dark, p, 2.1, 0.08, 0.5, 0.05, 0.36); box(96, C.green, p, 2.13, 0.125, 0.46, 0.01, 0.3); }); // (the way out)
  }
  // the end of a side at the open air: a post in black and yellow
  jamb(B, [x, , z], [tx, tz], [nx, nz], g, h) {
    if (h - g < 2.6) return;
    B.box(93, C.kerb, [x + tx * 0.2 + nx * 0.12, g - 0.3, z + tz * 0.2 + nz * 0.12], [tx, tz], 0.24, 0.16, 0.3 + h - g, { v0: -0.3 });
  }
  // the ceilings: panels with lights let into them, laid along the way the opening runs
  ceiling(B, T) {
    const by = new Map();
    for (const c of T.ceil) { let a = by.get(c[0]); if (!a) by.set(c[0], (a = [])); a.push(c); }
    for (const [r, L] of by) {
      let c2 = 0, s2 = 0; for (const w of T.walls) if (w[0] === r) { const x = w[3] - w[1], z = w[4] - w[2], a = 2 * Math.atan2(z, x), l = Math.hypot(x, z); c2 += Math.cos(a) * l; s2 += Math.sin(a) * l; }
      const a = Math.atan2(s2, c2) / 2, cx = Math.cos(a), cz = Math.sin(a), road = T.regions[r].kind === 'road';
      for (const c of L) B.poly(c[11] ? 79 : road ? 73 : 75, road ? C.soffit : C.panel, [0, 1, 2].map((k) => { const [x, y, z] = c.slice(1 + k * 3, 4 + k * 3); return [x, y, z, -x * cz + z * cx, x * cx + z * cz]; }), [0, -1, 0]);
    }
  }
  // over the way in: a steel beam along the edge, the height limit in the middle of it
  mouth(B, [, ax, az, bx, bz, y0, y1, nx, nz], { kind, clear }, boards) {
    const L = Math.hypot(bx - ax, bz - az); if (kind !== 'road' || L < 2.4) return;
    const tx = (bx - ax) / L, tz = (bz - az) / L, at = (t, o, y) => [ax + tx * t * L + nx * o, y, az + tz * t * L + nz * o];
    const strip = (k, col, d0, o0, d1, o1, out, v0, v1) => B.poly(k, col, [[...at(0, o0, y0 + d0), 0, v0], [...at(1, o0, y1 + d0), L, v0], [...at(1, o1, y1 + d1), L, v1], [...at(0, o1, y0 + d1), 0, v1]], out);
    const O = 0.14, n = [nx, 0, nz];
    strip(93, C.yellow, -0.12, O, 0.22, O, n, 0.1, 0.44); strip(90, this.at.band[1], 0.22, O - 0.03, 0.62, O - 0.03, n, 0, 0.4);
    strip(79, C.dark, -0.12, -0.2, -0.12, O, [0, -1, 0], 0, 0.3); strip(79, C.dark, -0.12, -0.2, 0.02, -0.2, [-nx, 0, -nz], 0, 0.14); strip(79, C.dark, 0.62, O - 0.03, 0.62, -0.02, [0, 1, 0], 0, 0.2); strip(79, C.dark, 0.22, O, 0.22, O - 0.03, [0, 1, 0], 0, 0.03);
    for (const t of [0, 1]) { const s = t ? 1 : -1, q = [at(t, -0.02, 0), at(t, O - 0.02, 0)], y = t ? y1 : y0; B.poly(79, C.dark, [[q[0][0], y - 0.12, q[0][2]], [q[1][0], y - 0.12, q[1][2]], [q[1][0], y + 0.62, q[1][2]], [q[0][0], y + 0.62, q[0][2]]], [tx * s, 0, tz * s]); }
    if (L > 4.4) boards.push({ at: at(0.5, O + 0.05, (y0 + y1) / 2 + 0.62), n: [nx, nz], clear });
  }
  // the height limit's sign (its lettering drawn here): the red ring, and what it says beside it
  boards(list) {
    const P = this.at, room = list[0].clear - 0.2, inch = Math.floor((room / 0.3048) * 12), text = P.tall ? `${Math.floor(inch / 12)}'-${inch % 12}"` : `${(Math.floor(room * 10) / 10).toFixed(1)}m`, key = P.words[0] + text;
    let mat = signs.get(key); if (!mat) signs.set(key, (mat = this.sign(text)));
    const pos = [], uv = [], idx = [];
    for (const { at: [x, y, z], n: [nx, nz] } of list) { const s = pos.length / 3; for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const k = (a - 0.5) * 2.4; pos.push(x + nz * k, y + (b - 0.5) * 0.75, z - nx * k); uv.push(a, b); } idx.push(s, s + 1, s + 2, s, s + 2, s + 3); for (let e = 0; e < 4; e++) { pos.push(...pos.slice((s + e) * 3, (s + e) * 3 + 3)); uv.push(5 / 512, 0.5); } idx.push(s + 4, s + 6, s + 5, s + 4, s + 7, s + 6); } // (its back: a bare dark plate, not the lettering mirrored)
    const G = new THREE.BufferGeometry();
    G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G.setIndex(idx);
    const M = new THREE.Mesh(G, mat);
    G.computeBoundingSphere(); G.boundingSphere.radius += 5; M.name = 'passage-signs';
    return M;
  }
  sign(text) {
    const P = this.at, cv = document.createElement('canvas'); cv.width = 512; cv.height = 160;
    const g = cv.getContext('2d');
    g.fillStyle = P.plate || '#f7f7f4'; g.fillRect(0, 0, 512, 160); g.strokeStyle = '#1d2026'; g.lineWidth = 6; g.strokeRect(5, 5, 502, 150);
    g.beginPath(); g.arc(82, 80, 58, 0, Math.PI * 2); g.lineWidth = 15; g.strokeStyle = '#d8232a'; g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#1b3f9c'; g.font = 'bold 40px "Segoe UI", "Helvetica Neue", sans-serif'; g.fillText(text, 82, 83);
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(82, 80 + s * 28); g.lineTo(70, 80 + s * 44); g.lineTo(94, 80 + s * 44); g.fill(); }
    g.fillStyle = '#1d2026'; g.textAlign = 'left'; g.font = 'bold 62px "Hiragino Sans", "Yu Gothic", "Noto Sans JP", sans-serif'; g.fillText(P.words[0], 168, 58, 320); g.font = '600 38px "Segoe UI", "Helvetica Neue", sans-serif'; g.fillText(`${P.words[1]} ${text}`, 170, 118, 320);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    return nightSign(new THREE.MeshBasicMaterial({ map: tex, color: 0xf0f0f0 }));
  }
}
