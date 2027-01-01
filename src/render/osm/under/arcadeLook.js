import { K, paint } from './surfaces.js';
import { lessRing } from './deepLook.js';
import { SHOPS } from './shopSheet.js';

// THE LOOK OF SHIBUCHIKA, the arcade of shops under Shibuya's scramble, after photographs of it since it was done up in 2021: a floor of
// dark planks, metal slats overhead with the lines of light between them, white walls, and shop beside shop. A front is one flat piece: the
// room behind its glass (its back wall, its goods, its floor and lights) is worked out in the surfaces' shader (surfaces.js, look 3) from
// the picture in shopSheet.js. Nobody goes in: the glass is shut. Every shop is made up.
const WHITE = [1, 1, 1];

// ---- where it is
// the convex polygon Q in two: what of it lies outside the convex outline R, and what inside, each in convex pieces
export function parted(Q, R) {
  const out = lessRing(Q, R); if (out.length === 1 && out[0] === Q) return inside(R, ...middle(Q)) ? [[], [Q]] : [[Q], []];
  let P = Q; const w = turn(R);
  R.forEach((a, i) => { const b = R[(i + 1) % R.length], on = [], far = (p) => -w * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])); P.forEach((p, k) => { const q = P[(k + 1) % P.length], u = far(p), v = far(q); if (u <= 0) on.push(p); if (u > 0 !== v > 0) { const f = u / (u - v); on.push([p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]); } }); P = on; });
  return [out, P.length > 2 ? [P] : []];
}
const turn = (R) => Math.sign(R.reduce((s, p, i) => { const q = R[(i + 1) % R.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) || 1, middle = (Q) => [0, 1].map((k) => Q.reduce((s, p) => s + p[k], 0) / Q.length);
export function inside(R, x, z) { const w = turn(R); return R.every((a, i) => { const b = R[(i + 1) % R.length]; return w * ((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0])) >= 0; }); }
// a wall [ax, az, bx, bz, at] cut where it goes in or out of R: [wall, is it inside]
export function partedWall([ax, az, bx, bz, at], R) {
  const w = turn(R), L = Math.hypot(bx - ax, bz - az), cut = [0, 1]; R.forEach((a, i) => { const b = R[(i + 1) % R.length], far = (x, z) => w * ((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0])), u = far(ax, az), v = far(bx, bz); if (u > 0 !== v > 0) cut.push(u / (u - v)); });
  const on = (f) => [ax + (bx - ax) * f, az + (bz - az) * f]; cut.sort((a, b) => a - b); const out = [];
  for (let i = 0; i + 1 < cut.length; i++) { const f = cut[i], g = cut[i + 1]; if ((g - f) * L < 0.01) continue; const now = inside(R, ...on((f + g) / 2)), l = out[out.length - 1]; if (l && l[1] === now) { [l[0][2], l[0][3]] = on(g); continue; } out.push([[...on(f), ...on(g), at + L * f], now]); }
  return out;
}

// ---- its walls
export const FRONT = 2.52; // m: how high the glass goes; the shop's name is over it
// one wall of it, from a to b (n: the way it faces; y(x, z): the floor there): shops side by side, and between them now and then a white wall. plain(x, z): what hangs on that
export function fronts(kit, [ax, az, bx, bz], n, y, top, { glow, plain, seed = (x, z) => Math.abs(Math.sin(x * 3.1 + z * 7.7) * 997) % 1 }) {
  // (along it the way a picture on it reads)
  const t = [n[1], -n[0]], back = (bx - ax) * t[0] + (bz - az) * t[1] < 0, [px, pz, qx, qz] = back ? [bx, bz, ax, az] : [ax, az, bx, bz], L = Math.hypot(qx - px, qz - pz), at = (s, o = 0) => [px + ((qx - px) * s) / L + n[0] * o, pz + ((qz - pz) * s) / L + n[1] * o];
  const wall = (s0, s1) => { const p = at(s0), q = at(s1), a = y(...p), b = y(...q); kit.poly(K.white, [[p[0], a, p[1], s0, 0, 0], [q[0], b, q[1], s1, 0, 0], [q[0], b + top, q[1], s1, top, top], [p[0], a + top, p[1], s0, top, top]], [n[0], 0, n[1]]); };
  if (L < 3.3) { wall(0, L); return 0; }
  const k = Math.max(1, Math.round((L - 0.3) / 4.7)), w = (L - 0.3) / k, r0 = seed(Math.round(px), Math.round(pz)); let made = 0, last = -1; wall(0, 0.15); wall(L - 0.15, L);
  for (let i = 0; i < k; i++) {
    const s = 0.15 + w * i, m = at(s + w / 2), r = seed(m[0], m[1]); if (k > 2 && i > 0 && r < 0.13) { wall(s, s + w); plain(m[0], m[1]); last = -1; continue; }
    let j = Math.floor(r0 * 8 + i * 3 + r * 2) % SHOPS.length; if (j === last) j = (j + 1) % SHOPS.length; last = j; made++;
    const p = at(s), q = at(s + w), a = y(...p), b = y(...q), box = [j, w, 0];
    kit.poly(K.shop, [[p[0], a, p[1], 0, 0, 0, ...box], [q[0], b, q[1], w, 0, 0, ...box], [q[0], b + top, q[1], w, top, top, ...box], [p[0], a + top, p[1], 0, top, top, ...box]], [n[0], 0, n[1]]);
    // (its frame, a hand's breadth out: a post at either end, a beam under its name, and the two leaves of its door)
    const post = (u, h, wide, deep) => { const [x, z] = at(u, deep / 2), f = y(x, z); kit.block(K.paint, x, f, z, t, wide, h, deep, WHITE); }; post(s + 0.06, top, 0.12, 0.1); post(s + w - 0.06, top, 0.12, 0.1);
    const [x, z] = at(s + w / 2, 0.05), f = y(x, z); kit.block(K.paint, x, f + FRONT - 0.05, z, t, w - 0.1, 0.08, 0.1, WHITE, { h0: FRONT - 0.05, under: true }); kit.block(K.steel, x, f, z, t, w - 0.1, 0.1, 0.08);
    for (const u of [-0.9, 0, 0.9]) post2(kit, at(s + w / 2 + u, 0.03), y, t); for (const u of [-0.12, 0.12]) { const [gx, gz] = at(s + w / 2 + u, 0.07); kit.block(K.steel, gx, y(gx, gz) + 0.8, gz, t, 0.03, 0.5, 0.05, WHITE, { h0: 0.8 }); }
    for (let u = 0.3; u < w; u += 0.3) glow(...at(s + u), SHOPS[j].glow);
  }
  return made;
}
const DARK = paint('#5b6065'), post2 = (kit, [x, z], y, t) => kit.block(K.steel, x, y(x, z), z, t, 0.05, FRONT, 0.05, DARK);
