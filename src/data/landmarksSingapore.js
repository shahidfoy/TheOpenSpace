// Landmarks of Marina Bay, Singapore (the fields are explained in landmarks.js). Marina Bay Sands and the Merlion are in
// landmarksEast.js. Models: blender/build_landmarks_singapore.py → public/models/landmarks_singapore.glb
// Where everything stands is in marinaBay.js, which the models are built from too; here it becomes what you can walk on.
import { MARINA_BAY } from './marinaBay.js';

const kit = 'landmarks_singapore.glb', D2R = Math.PI / 180;
const { flyer, grove, golden, silver, flower, cloud, helix, artscience, esplanade, shoppes } = MARINA_BAY;
const lerp = (a, b, t) => a + (b - a) * t, at = (v, t) => (Array.isArray(v) ? lerp(v[0], v[1], t) : v);
const polar = (x, y, r, a) => [x + r * Math.cos(a), y + r * Math.sin(a)];

// n + 1 points evenly along a line (n round a closed one): the builder's own resample
export function resample(line, n, closed = false) {
  const P = closed ? [...line, line[0]] : line, L = [0], out = [];
  for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  for (let i = 0, j = 0; i < n + (closed ? 0 : 1); i++) {
    const s = (L.at(-1) * i) / n;
    while (j < P.length - 2 && L[j + 1] < s) j++;
    const t = (s - L[j]) / Math.max(1e-6, L[j + 1] - L[j]);
    out.push([lerp(P[j][0], P[j + 1][0], t), lerp(P[j][1], P[j + 1][1], t)]);
  }
  return out;
}
export function inside(P, x, y) {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c;
  return c;
}
// a solid part over the outline [[x, y], …], from lo up to h, turned by the landmark's heading
const block = (pts, lo, h, deg = 0) => { const c = Math.cos(deg * D2R), s = Math.sin(deg * D2R); return { ring: pts.flatMap(([x, y]) => [x * c + y * s, x * s - y * c]), lo, h }; };
// a railing from a to b, its foot at lo and its top at h
const rail = (a, b, lo, h, thick = 0.14) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(b[0] - a[0], b[1] - a[1]) + 0.05, thick, h, lo, (-Math.atan2(b[1] - a[1], b[0] - a[0])) / D2R];

// a stair or a ramp of low steps round (x, y), as the builder draws it: its steps, and the railings along it
function spiral(S, rise, { inner = true } = {}) {
  const n = Math.round((S.z1 - S.z0) / rise), a = (t) => (S.a0 + S.sweep * t) * D2R, blocks = [], rails = [];
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n, z = lerp(S.z0, S.z1, t1);
    blocks.push(block([[S.r0, t0], [S.r1, t0], [S.r1, t1], [S.r0, t1]].map(([r, t]) => polar(S.x, S.y, at(r, t), a(t))), z - 0.32, z));
  }
  const m = Math.ceil(Math.abs(S.sweep) / 15);
  for (let i = 0; i < m; i++) {
    const t0 = i / m, t1 = (i + 1) / m, lo = lerp(S.z0, S.z1, t0) - 0.2, h = lerp(S.z0, S.z1, t1) + 1;
    for (const r of inner ? [S.r0, S.r1] : [S.r1]) rails.push(rail(polar(S.x, S.y, at(r, t0), a(t0)), polar(S.x, S.y, at(r, t1), a(t1)), lo, h));
  }
  return { blocks, rails };
}
// a walkway along [[x, y, z], …], w wide, and its railings (but where open(x, y, side) says so)
function deck(P, w, open = () => false, closed = false, thick = 0.5) {
  const n = P.length, N = P.map((p, i) => { const a = P[closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = P[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
  const off = (i, o) => [P[i][0] + N[i][0] * o, P[i][1] + N[i][1] * o], blocks = [], rails = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const j = (i + 1) % n, z = Math.max(P[i][2], P[j][2]);
    blocks.push(block([off(i, -w / 2), off(j, -w / 2), off(j, w / 2), off(i, w / 2)], z - thick, z));
    for (const s of [-1, 1]) {
      const a = off(i, s * (w / 2 - 0.06)), b = off(j, s * (w / 2 - 0.06));
      if (!open((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, s)) rails.push(rail(a, b, z - 0.2, z + 1.1));
    }
  }
  return { blocks, rails };
}
// a floor over any outline, in strips 6 m deep and no longer than 60
function floor(P, h, lo = -6) {
  const ys = P.map((p) => p[1]), xs = P.map((p) => p[0]), y0 = Math.min(...ys), y1 = Math.max(...ys), x0 = Math.min(...xs), x1 = Math.max(...xs), out = [];
  for (let y = y0; y < y1; y += 3) {
    let a = null;
    for (let x = x0; x <= x1 + 3; x += 3) {
      const on = x <= x1 && inside(P, x + 1.5, y + 1.5);
      if (on && a == null) a = x;
      if (a != null && (!on || x - a >= 60)) { out.push(block([[a, y], [x, y], [x, y + 3], [a, y + 3]], lo, h)); a = on ? x : null; }
    }
  }
  return out;
}
// the glass wall of a conservatory: all round its outline but at its door
function shell({ outline, door, floor: z }) {
  const dx = (door[0][0] + door[1][0]) / 2, dy = (door[0][1] + door[1][1]) / 2, out = [];
  const P = resample(outline, 64, true);
  P.forEach((a, i) => { const b = P[(i + 1) % P.length]; if (Math.hypot((a[0] + b[0]) / 2 - dx, (a[1] + b[1]) / 2 - dy) > 7) out.push(rail(a, b, -4, z + 14, 0.5)); });
  const deg = Math.atan2(door[1][1] - door[0][1], door[1][0] - door[0][0]) / D2R, c = Math.cos(deg * D2R), s = Math.sin(deg * D2R);
  for (const e of [-5.6, 5.6]) out.push([dx + e * c, dy + e * s, 0.6, 9, z + 5, -4, -deg]);
  // (the step outside it)
  let out_ = [s, -c]; if (inside(outline, dx + out_[0] * 4, dy + out_[1] * 4)) out_ = [-s, c];
  return { walls: out, step: [[6.5, 4, z], [9, 1.3, z - 0.3]].map(([o, w, h]) => [dx + out_[0] * o, dy + out_[1] * o, 12, w, h, -4, -deg]) };
}
const site = (D, id, name, more) => ({ id, name, lat: D.at[0], lon: D.at[1], clear: 0, heading: 0, kit, ...more });
const trunks = (D) => D.trees.map(([x, y, h, , r]) => [x, y, r + 0.5, 0, h * 0.7]);
const near = (P, x, y, r) => P.some((p) => Math.hypot(p[0] - x, p[1] - y) < r);

// ---- the Flyer: its terminal is a ring of shops round a court, with four ways through; the wheel over it is flyer.js
const H = flyer.heading, FLOOR = 0.4, CORE = [9, 2];
function terminal() {
  const P = resample(flyer.terminal, 84, true), blocks = [];
  const court = ([x, y]) => { const a = Math.atan2((y - CORE[1]) / 17, (x - CORE[0]) / 25); return [CORE[0] + 25.5 * Math.cos(a), CORE[1] + 17.5 * Math.sin(a)]; };
  P.forEach((a, i) => {
    const b = P[(i + 1) % P.length], x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2;
    blocks.push(block([CORE, a, b], -9, FLOOR, H));
    blocks.push(block([court(a), a, b, court(b)], Math.abs(y) < 5.2 || Math.abs(x - 9) < 4.5 ? 4 : FLOOR, 13.7, H));
  });
  return blocks;
}

// ---- the Skyway, and the stairs up to it round two of the trees
const SK = grove.skyway, line = SK.line.map(([x, y]) => [x, y, SK.z]);
const ringGap = (x, y) => SK.rings.some(([a, b, r]) => Math.abs(Math.hypot(x - a, y - b) - r) < SK.width / 2);
const walk = deck(line, SK.width, ringGap, false, 0.45);
const rings = SK.rings.map(([x, y, r], i) => {
  const S = grove.stairs[i], top = polar(x, y, S.r1, (S.a0 + S.sweep) * D2R);
  return deck(Array.from({ length: 28 }, (_, k) => [...polar(x, y, r, (k / 28) * 2 * Math.PI), SK.z]), SK.width - 0.2, (a, b) => (Math.hypot(a - x, b - y) < r ? Math.hypot(a - top[0], b - top[1]) < 1.5 : near(SK.line, a, b, SK.width * 0.75)), true, 0.45);
});
const stairs = grove.stairs.map((S) => spiral(S, 0.26));
const sky = [walk, ...rings, ...stairs];

// ---- the Helix Bridge
const HX = resample(helix.line, 96).map(([x, y], i) => [x, y, lerp(helix.ends[0], helix.ends[1], i / 96) + (helix.crown - 4.1) * Math.sin((Math.PI * i) / 96) ** 0.7]);
const pods = helix.pods.map((t) => {
  const i = Math.round(t * 96), a = HX[i - 1], b = HX[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), s = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l], k = (helix.width / 2 + 3) * (s[0] > 0 ? -1 : 1);
  return [HX[i][0] + s[0] * k, HX[i][1] + s[1] * k, HX[i][2]];
});
const span = deck(HX, helix.width, (x, y) => near(pods, x, y, 4.6));
const podRails = pods.flatMap(([x, y, z]) => Array.from({ length: 24 }, (_, k) => [polar(x, y, 5.15, (k / 12) * Math.PI), polar(x, y, 5.15, ((k + 1) / 12) * Math.PI)]).filter(([a, b]) => !HX.some((p) => Math.hypot(p[0] - (a[0] + b[0]) / 2, p[1] - (a[1] + b[1]) / 2) < helix.width / 2 + 0.3)).map(([a, b]) => rail(a, b, z - 0.2, z + 1.1)));
const quays = [0, 96].map((i) => { const p = HX[i], q = HX[i ? 95 : 1], a = Math.atan2(p[1] - q[1], p[0] - q[0]); return [p[0] + 4 * Math.cos(a), p[1] + 4 * Math.sin(a), 9, helix.width + 1.5, p[2], -8, -a / D2R]; });

// ---- the conservatories
const FD = shell(flower), CF = shell(cloud), HILL = cloud.hill, ramp = spiral(cloud.walk, 0.14, { inner: false });
const tiers = Array.from({ length: 8 }, (_, i) => { const t = (i + 1) / 8; return [HILL.x, HILL.y, lerp(HILL.r, HILL.r1, t) - 0.7, 0, lerp(cloud.floor, HILL.top, t) - (i === 7 ? 0.4 : 0), lerp(cloud.floor, HILL.top, i / 8)]; });
const end = (cloud.walk.a0 + cloud.walk.sweep) * D2R;
const brim = Array.from({ length: 24 }, (_, k) => [(k / 12) * Math.PI, ((k + 1) / 12) * Math.PI]).filter(([a, b]) => Math.cos((a + b) / 2 - end) < 0.97).map(([a, b]) => rail(polar(HILL.x, HILL.y, 10.5, a), polar(HILL.x, HILL.y, 10.5, b), HILL.top - 0.2, HILL.top + 1.1));

// ---- the ArtScience Museum: you can walk in under it, between its columns, over the lily pond
function museum() {
  const [x, y] = artscience.middle, on = (deg, r, o = 0) => [x + r * Math.cos(deg * D2R) - o * Math.sin(deg * D2R), y + r * Math.sin(deg * D2R) + o * Math.cos(deg * D2R)];
  return [[x, y, 9.9, 0, 11], [x, y, 20, 0, 12, 11], [x, y, 30, 0, 24, 19],
    ...artscience.petals.map(([deg]) => [...on(deg, 15.5), 2.6, 2.3, 11, -4, -deg]), ...artscience.stairs.map((deg) => [...on(deg, 22.5), 4.6, 4.4, 14, -4, -deg]), [...on(artscience.door, 26), 19, 18, 8.5, -4, -artscience.door]];
}

// ---- The Shoppes: the arcade by the water, which you can walk through from end to end, and the halls behind it (their roofs
// can be stood on). The curves are the builder's own: vault() and step_z() in build_landmarks_singapore.py
const vault = (t) => { const a = 125 * D2R * t; return [0.622 - 0.572 * Math.cos(a), 5.5 + 13.5 * Math.sin(a)]; };
const stepZ = (h, t) => h - (h - 22.4) * t ** 1.9;
const ccw = (P) => (P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) > 0 ? P : [...P].reverse());
// a mass over an outline: its walls, 2 m thick, and a floor over the rest
function mass(outline, top) {
  const P = ccw(outline), out = [];
  P.forEach((a, i) => {
    const b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(l / 50), o = [-(b[1] - a[1]) / l * 2, (b[0] - a[0]) / l * 2];
    for (let k = 0; k < n; k++) { const p = [lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)], q = [lerp(a[0], b[0], (k + 1) / n), lerp(a[1], b[1], (k + 1) / n)]; out.push(block([p, q, [q[0] + o[0], q[1] + o[1]], [p[0] + o[0], p[1] + o[1]]], -6, top)); }
  });
  return [...out, ...floor(P, top).filter(({ ring }) => [0, 2, 4, 6].every((i) => inside(P, ring[i], -ring[i + 1])))];
}
export function arcade(A) {
  const n = A.bays, W = resample(A.water, n), I = resample(A.land, n), blocks = [], rails = [], fl = (i) => lerp(A.floor[0], A.floor[1], i / n);
  const p = (i, u) => [lerp(W[i][0], I[i][0], u), lerp(W[i][1], I[i][1], u)], quad = (i, u0, u1) => [p(i, u0), p(i + 1, u0), p(i + 1, u1), p(i, u1)];
  for (let i = 0; i < n; i++) {
    const F = Math.max(fl(i), fl(i + 1));
    blocks.push(block(quad(i, 0, 1), -6, F), block(quad(i, 0.02, 0.06), F - 1, F + 6), block(quad(i, 0.86, 1), F - 1, F + 4.7), block(quad(i, 0.78, 1), F + 4.1, F + 4.7), block(quad(i, 0.78, 1), F + 8.8, F + 9.4), block(quad(i, 0.93, 1), F + 4.7, F + 16));
    for (const t of [0.12, 0.3, 0.5, 0.75]) { const [u, z] = vault(t), [v, y] = vault(t + 0.25); blocks.push(block(quad(i, u, Math.max(v, u + 0.05)), F + Math.min(z, y) - 0.3, F + Math.max(z, y))); }
    if (i % 2 === 0 && i > 0 && i < n - 1) { const [x, y] = p(i, 0.42); blocks.push(block(Array.from({ length: 8 }, (_, k) => polar(x, y, 1.7, (k * Math.PI) / 4)), F - 1, F + 0.7)); }
  }
  for (const i of [0, n]) {
    const F = fl(i), a = p(i, 0.5), b = [(p(i ? n - 1 : 1, 0.5))[0], (p(i ? n - 1 : 1, 0.5))[1]], l = Math.hypot(a[0] - b[0], a[1] - b[1]), o = [(a[0] - b[0]) / l, (a[1] - b[1]) / l];
    for (const [u, v, lo] of [[0.03, 0.34, -6], [0.66, 0.97, -6], [0.03, 0.97, F + 4.8]]) rails.push(rail(p(i, u), p(i, v), lo, F + (lo > 0 ? 19 : 6), 0.7));
    for (let q = 0; q < 6; q++) blocks.push(block([p(i, 0.3), p(i, 0.7), ...[0.7, 0.3].map((u) => { const c = p(i, u); return [c[0] + o[0] * (q + 1) * 0.5, c[1] + o[1] * (q + 1) * 0.5]; })], -6, F - q * 0.28));
  }
  return { blocks, rails };
}
const arcades = shoppes.arcades.map(arcade);
const hallRoofs = shoppes.halls.flatMap(({ steps }) => steps.flatMap(({ h, a, b }) => Array.from({ length: 6 }, (_, i) => block([a[i], a[i + 1], b[i + 1], b[i]], shoppes.deck - 1, stepZ(h, (i + 0.5) / 6) + 0.3))));
const [ox, oy, or] = shoppes.oculus, [bx, by, br] = shoppes.dome;
// (what the map has here: the arcade's outline, out to the avenue)
const mall = [[-184, -168], [-150, -140], [-98, -80], [-88, -67], [-50, -1], [-8, 77], [1, 72], [38, 148], [46, 170], [65, 225], [97, 261], [133, 292], [170, 290], [205, 271], [203, 200], [173, 66], [107, -33], [58, -109], [-9, -200], [-61, -260], [-156, -200]];

export const LANDMARKS_SINGAPORE = [
  site(flyer, 'flyer', 'Singapore Flyer', { heading: H, foot: flyer.foot, wheel: true, within: flyer.terminal.map(([x, y]) => { const c = Math.cos(H * D2R), s = Math.sin(H * D2R); return [x * c + y * s, -x * s + y * c]; }),
    also: Array.from({ length: 13 }, (_, i) => [(i - 6) * 12 * Math.sin(H * D2R), (i - 6) * 12 * Math.cos(H * D2R), 10]), plain: 110, far: 30000, flood: 0xe8f0ff, lit: 0.35,
    solid: [[-13.5, 0, 1.6, 0, 92], [13.5, 0, 1.6, 0, 92], ...[-1, 1].flatMap((s) => [-1, 1].map((e) => [s * 62, e * 42, 2.4, 0, 1.6]))], blocks: terminal() }),
  site(grove, 'grove', 'Supertree Grove', { also: grove.trees.map(([x, y]) => [x, y, 8]), plain: 420, far: 12000, flood: 0xffb4ec, lit: 0.7,
    solid: trunks(grove), rails: sky.flatMap((s) => s.rails), blocks: sky.flatMap((s) => s.blocks) }),
  site(golden, 'golden', 'Golden Garden Supertrees', { also: golden.trees.map(([x, y]) => [x, y, 8]), plain: 40, far: 12000, flood: 0xffd0a0, lit: 0.7, solid: trunks(golden) }),
  site(silver, 'silver', 'Silver Garden Supertrees', { also: silver.trees.map(([x, y]) => [x, y, 8]), plain: 40, far: 12000, flood: 0xc4c8ff, lit: 0.7, solid: trunks(silver) }),
  site(flower, 'flower', 'Flower Dome', { within: flower.outline, paved: flower.outline, plain: 190, far: 20000, flood: 0xfff0d8, lit: 0.3,
    solid: [...FD.walls, ...FD.step, ...flower.baobabs.map(([x, y, h, r]) => [x, y, r, 0, h * 0.7])], blocks: floor(flower.outline, flower.floor) }),
  site(cloud, 'cloud', 'Cloud Forest', { within: cloud.outline, paved: cloud.outline, plain: 70, far: 20000, flood: 0xe4f4ff, lit: 0.3,
    solid: [...CF.walls, ...CF.step, ...tiers, [HILL.x, HILL.y, 10.6, 0, HILL.top, HILL.top - 0.4]], rails: [...ramp.rails, ...brim], blocks: [...floor(cloud.outline, cloud.floor), ...ramp.blocks] }),
  site(helix, 'helix', 'Helix Bridge', { foot: helix.foot, far: 8000, flood: 0xe0d0ff, lit: 0.5,
    solid: [...quays, ...pods.map(([x, y, z]) => [x, y, 5.2, 0, z, z - 0.6])], rails: [...span.rails, ...podRails], blocks: span.blocks }),
  site(artscience, 'artscience', 'ArtScience Museum', { clear: 52, also: artscience.canopies.map((P) => [P.reduce((a, p) => a + p[0], 0) / P.length, P.reduce((a, p) => a + p[1], 0) / P.length, 9]), plain: 130, far: 20000, flood: 0x9484ff, lit: 0.42, solid: museum() }),
  site(esplanade, 'esplanade', 'Esplanade, Theatres on the Bay', { clear: 40, also: [[-61, -44, 26], [-19, 57, 26]], foot: esplanade.foot, plain: 110, far: 20000, flood: 0xffe2b0, lit: 0.45,
    solid: [[-61, -38, 40, 0, 26], [-20, 56, 40, 0, 26], [0, 0, 1, 0, 10]], blocks: floor(esplanade.base, 10, -10) }),
  site(shoppes, 'shoppes', 'The Shoppes at Marina Bay Sands', { within: mall, paved: mall, foot: shoppes.foot, also: [[-25, 172, 24], [bx, by, 17]], plain: 330, far: 20000, flood: 0xfff0dc, lit: 0.4,
    solid: [[ox, oy, or + 0.9, 0, 0.75], [bx, by, br + 2.6, 0, -0.5], [bx, by, br - 1, 0, 15], [bx, by, br - 7, 0, 19.5], [-25.5, 171.5, 17, 0, 17]],
    rails: [...arcades.flatMap((a) => a.rails), ...Array.from({ length: 16 }, (_, k) => rail(polar(ox, oy, or + 0.6, (k / 8) * Math.PI), polar(ox, oy, or + 0.6, ((k + 1) / 8) * Math.PI), 0, 1.75))],
    blocks: [...shoppes.halls.flatMap((h) => mass(h.outline, shoppes.deck)), ...shoppes.links.flatMap((l) => mass(l.outline, l.top)), ...hallRoofs, ...arcades.flatMap((a) => a.blocks)] }),
  // (the sheets of its roofs by the water, which are lit blue at night)
  site(shoppes, 'shoppes_sails', 'The Shoppes, roof sheets', { foot: shoppes.foot, far: 20000, flood: 0x2b4dff, lit: 1.3 }),
];
