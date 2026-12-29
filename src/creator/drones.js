// THE LITTLE DRONES that keep a character company. Each is built round nought, looking out along +z, about 9 cm across. What moves hangs on bones of its own,
// told apart by their names, and render/chars/dronePet.js moves them: Eye (blinks), Joy (the eyes when it is pleased), Heart, WingL and WingR (up and down),
// Flame (longer the faster it flies), Spin… (rotors), Turn… (slowly round), Sway… (what dangles), Tail (wags). None touches the body, so they go with any clothes
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Kit, V } from './fit.js';
import { box as rounded, cyl as roller, plate } from './headwear.js';
const CHEST = 'J_Bip_C_UpperChest', ROOT = 'J_Sec_Drone', TAU = Math.PI * 2, { sin, cos, max, hypot: hyp } = Math, C = [0, 0, 0], FLAT = [Math.PI / 2, 0, 0], INK = '#1b1626';
// (no part has more sides than can be seen of it: a drone is no bigger than an apple)
const sides = (r, most = 40) => Math.min(most, 2 * Math.round(4 + 62 * Math.sqrt(r))), flat = (g) => g.rotateX(Math.PI / 2), ball = (r, n = sides(r)) => new THREE.SphereGeometry(r, Math.min(n, sides(r, 72) * (n > 40 ? 2 : 1)), Math.round(Math.min(n, sides(r, 72) * (n > 40 ? 2 : 1)) * .6)), box = (x, y, z, r, s = 1) => Math.min(x, y, z) < .0021 ? new THREE.BoxGeometry(x, y, z) : rounded(x, y, z, r, Math.min(s, max(x, y, z) > .02 ? 2 : 1)), cyl = (a, b, h) => roller(a, b, h, sides(max(a, b), 30));
const tor = (r, w) => new THREE.TorusGeometry(r, w, w > .0028 ? 8 : w > .0014 ? 6 : 4, Math.min(48, Math.round(12 + 760 * r))), tube = (pts, r, n = 16) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), Math.min(n, 4 + pts.length * 3), r, r > .0025 ? 8 : 5, false);
const BRASS = { c: '#e0b04a', metal: 1 }, IRON = { c: '#8a8e9c', metal: 1 };
// a turned shape, from its middle at the bottom to its middle at the top; bend: moves each point of it
function turned(pts, bend, n = 40) {
  const l = new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), n); l.deleteAttribute('uv'); l.deleteAttribute('normal'); const g = mergeVertices(l, 1e-5), P = g.attributes.position; if (bend) for (let i = 0; i < P.count; i++) P.setXYZ(i, ...bend(P.getX(i), P.getY(i), P.getZ(i)));
  const I = g.index.array, a = V(), b = V(), c = V(); let v = 0; for (let i = 0; i < I.length; i += 3) v += a.fromBufferAttribute(P, I[i]).dot(b.fromBufferAttribute(P, I[i + 1]).cross(c.fromBufferAttribute(P, I[i + 2]))); if (v < 0) for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]]; g.computeVertexNormals(); return g;
}
const half = (r, tall, k = 9) => Array.from({ length: k + 1 }, (_, i) => [r * cos(i / k * Math.PI / 2), tall * sin(i / k * Math.PI / 2)]);
// a soft-ended cone standing on nought; a guard for a rotor; a limb of any thickness along a line, round at both ends
const cone = (r, h) => turned([[0, -.002], ...Array.from({ length: 7 }, (_, i) => { const t = i / 7; return [r * (1 - t) ** .72 * (1 - .12 * t), h * t * (1.04 - .04 * t)]; }), [0, h]], null, 18);
const pipeRing = (r, h) => turned([[r - .0014, -h / 2], [r + .0014, -h / 2 - .0006], [r + .0030, 0], [r + .0014, h / 2 + .0006], [r - .0014, h / 2], [r - .0014, -h / 2]], null, 26);
function limb(pts, r, n = 14, m = 10) { const c = new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), g = new THREE.TubeGeometry(c, n, 1, m, false), P = g.attributes.position, L = c.getLength(), v = V(), o = V(); for (let i = 0; i <= n; i++) { const t = i / n, R = r(t), e = Math.min(t, 1 - t) * L, k = e < R ? Math.sqrt(max(0, 1 - (1 - e / R) ** 2)) : 1; c.getPointAt(t, o); for (let j = 0; j <= m; j++) { const q = i * (m + 1) + j; v.fromBufferAttribute(P, q).sub(o).multiplyScalar(R * max(k, .02)).add(o); P.setXYZ(q, v.x, v.y, v.z); } } g.deleteAttribute('uv'); g.deleteAttribute('normal'); const h = mergeVertices(g, 1e-6); h.computeVertexNormals(); return h; }

// how far out a ball of radius R, stretched by s and with its middle at height cy, comes at (x, y)
const surf = (R, s, cy = 0) => (x, y) => s[2] * Math.sqrt(max(0, R * R - (x / s[0]) ** 2 - ((y - cy) / s[1]) ** 2));
// a thin sheet laid on that, between two lines from left to right; an oval one (n: over 2, squarer)
function patch(on, top, low, lift, rows = 4) { const P = [], I = [], w = top.length; for (let j = 0; j <= rows; j++) for (let i = 0; i < w; i++) { const t = j / rows, x = top[i][0] + (low[i][0] - top[i][0]) * t, y = top[i][1] + (low[i][1] - top[i][1]) * t; P.push(x, y, on(x, y) + lift); } for (let j = 0; j < rows; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i, b = a + w; I.push(a, b, a + 1, b, b + 1, a + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g; }
const oval = (on, x, y, a, b, lift, n = 2) => { const l = (k) => Array.from({ length: 25 }, (_, i) => { const t = Math.PI * i / 24, c = cos(t), s = sin(t); return [x - a * Math.sign(c) * Math.abs(c) ** (2 / n), y + k * b * s ** (2 / n)]; }); return patch(on, l(1), l(-1), lift); };

const KINDS = {
  // one big eye and two wings
  winged(d, { col, alt, G }) {
    const { add, own } = d, S = { c: col, gloss: 1 }, EYE = own('Eye', 0, 0, .0430), JOY = own('Joy', 0, 0, .0455); add(ball(.044, 40), S); add(tor(.0442, .0022), alt, ROOT, C, [Math.PI / 2 + .12, 0, 0]); add(flat(cyl(.0300, .0330, .012, 36)), alt, ROOT, [0, 0, .0350]); add(flat(cyl(.0240, .0260, .005, 36)), { c: '#090a10', gloss: 1 }, ROOT, [0, 0, .0420]);
    add(tor(.0165, .0024), G, EYE, [0, 0, .0020]); add(ball(.0072, 18), G, EYE); add(plate([[-.003, 0], [.003, 0], [.003, .003], [-.003, .003]], .001, 0), '#ffffff', EYE, [.008, .010, .0030]); add(tube([[-.0165, -.006, 0], [-.009, .006, 0], [0, .0105, 0], [.009, .006, 0], [.0165, -.006, 0]], .0027, 24, 10), G, JOY);
    for (const q of [1, -1]) { const W = own(q > 0 ? 'WingL' : 'WingR', q * .046, 0, -.004), sh = (l) => l.map(([x, y]) => [q * x, y]); add(flat(cyl(.013, .013, .010, 24)).rotateY(Math.PI / 2), alt, ROOT, [q * .044, 0, 0]); add(tor(.0085, .0016), G, ROOT, [q * .0500, 0, 0], [0, Math.PI / 2, 0]); add(plate(sh([[0, .010], [.046, .034], [.056, .030], [.044, -.004], [.026, -.016], [0, -.010]]), .005, .0012), S, W, C, [0, q * .45, 0]); add(plate(sh([[.040, .0335], [.0565, .0325], [.0455, -.004], [.042, -.003], [.0520, .0290]]), .0065, 0), G, W, C, [0, q * .45, 0]); }
    add(tube([[0, .040, -.008], [.002, .066, -.016], [.004, .086, -.030]], .0014, 16, 6), alt); add(ball(.0034, 12), G, ROOT, [.004, .087, -.031]); add(cyl(.012, .007, .010, 20), alt, ROOT, [0, -.044, 0]); d.flame(.007, .016, [0, -.055, 0]);
    d.vent(0, .0425);
  },
  // a round kitten with a bell
  cat(d, { col, alt, G }) {
    const { add, own } = d, S = { c: col, gloss: 1 }, B = [1.10, .92, .96], R = .042; add(ball(R), S, ROOT, C, C, B); d.face({ R, s: B, x: .0170, y: .0010, r: .0100, joy: G, mouth: 0 });
    add(ball(.0085, 18), alt, ROOT, [-.0050, -.0125, .0365], C, [1, .78, .62]); add(ball(.0085, 18), alt, ROOT, [.0050, -.0125, .0365], C, [1, .78, .62]); add(ball(.0026, 12), '#ff7f9f', ROOT, [0, -.0085, .0412], C, [1.3, .85, .8]);
    for (const q of [1, -1]) { add(cone(.0165, .0300), S, ROOT, [q * .0265, .0265, 0], [-.05, 0, q * -.40], [1, 1, .55]); add(cone(.0105, .0205), '#ffa9c0', ROOT, [q * .0270, .0285, .0062], [-.05, 0, q * -.40], [1, 1, .35]); add(ball(.0088, 18), alt, ROOT, [q * .0175, -.0345, .0165], C, [1, .82, 1.15]); for (const s of [1, -1]) add(tube([[q * .034, -.0095 + s * .0022, .0255], [q * .048, -.0095 + s * .0048, .0250], [q * .058, -.0105 + s * .0078, .0215]], .0006, 10, 5), alt); }
    add(tor(.0325, .0030), G, ROOT, [0, -.0215, 0], FLAT, [1.10, .96, 1]); add(ball(.0062, 18), BRASS, ROOT, [0, -.0275, .0345]); add(box(.0062, .0010, .0020, .0004), '#4a2a18', ROOT, [0, -.0285, .0400]);
    const T = own('Tail', 0, -.012, -.038); add(tube([[0, 0, .004], [0, -.004, -.020], [0, .010, -.038], [0, .034, -.042], [0, .046, -.030]], .0050, 30, 12), S, T); add(ball(.0066, 16), alt, T, [0, .0465, -.0285]);
  },
  // four rotors in their guards, and a face
  quad(d, { col, alt, G }) {
    const { add, own } = d, S = { c: col, gloss: 1 }, B = [1.12, .84, 1.05]; add(ball(.0360, 40), S, ROOT, C, C, B); d.screen(surf(.0360, B), .0020, .0265, .0145, .0130, .0060);
    add(tor(.0368, .0018), alt, ROOT, [0, -.0125, 0], FLAT, [1.06, .99, 1]); add(ball(.0120, 24), alt, ROOT, [0, .0260, -.0040], C, [1.15, .55, 1.15]); add(ball(.0048, 16), G, ROOT, [0, .0325, -.0040], C, [1, .7, 1]);
    let n = 0; for (const x of [1, -1]) for (const z of [1, -1]) { const p = [x * .0540, .0130, z * .0330 - .004], T = z > 0 ? alt : S; add(tube([[x * .026, .004, z * .016], [x * .040, .009, z * .025], [p[0], .0095, p[2]]], .0050, 12, 10), S); add(ball(.0068, 18), alt, ROOT, [p[0], .0100, p[2]], C, [1, 1.1, 1]); add(pipeRing(.0215, .0060), T, ROOT, p); add(tor(.0212, .0009), G, ROOT, [p[0], .0165, p[2]], FLAT);
      const W = own('Spin' + n++, p[0], .0160, p[2]); add(ball(.0036, 12), alt, W, C, C, [1, .8, 1]); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; add(box(.0165, .0012, .0060, .0005), alt, W, [cos(a) * .0095, 0, sin(a) * .0095], [.28, -a, 0]); } }
    for (const x of [1, -1]) { add(cyl(.0034, .0040, .008, 14), alt, ROOT, [x * .0165, -.0310, .002]); add(ball(.0070, 18), alt, ROOT, [x * .0165, -.0355, .004], C, [1, .62, 1.35]); }
    d.vent(.0020, .0365);
  },
  ghost(d, { col, alt, G }) {
    const { add } = d, r = .040, prof = [[0, -.026], [r * .55, -.030], [r * .92, -.046], [r * 1.06, -.046], [r * 1.05, -.030], [r * 1.02, -.012], ...half(r, r * 1.08).map(([x, y]) => [x, y + .004])];
    add(turned(prof, (x, y, z) => { const a = Math.atan2(x, z), k = max(0, (-.012 - y) / .034); return [x, y + .0085 * cos(a * 6) * k * k, z - .016 * k * k]; }, 48), { c: col, gloss: 1 }); d.eyes(.0140, .008, .0385, .0062, 1.55, '#15131f'); add(ball(.0040, 16), '#15131f', ROOT, [0, -.0085, .0395], C, [1.25, 1, .5]); for (const q of [1, -1]) { add(ball(.0062, 16), G, ROOT, [q * .0245, -.004, .0320], [0, q * .6, 0], [1.2, .62, .35]); add(ball(.0110, 20), { c: col, gloss: 1 }, ROOT, [q * .042, -.010, .010], [0, 0, q * .6], [1.35, .85, .85]); }
    add(tor(.0200, .0020), G, ROOT, [0, .0585, -.004], [Math.PI / 2 - .22, 0, 0]); add(tor(.0205, .0010), alt, ROOT, [0, .0560, -.004], [Math.PI / 2 - .22, 0, 0]);
  },
  saucer(d, { col, alt, G }) {
    const { add, own } = d; add(turned([[0, -.018], [.020, -.017], [.050, -.006], [.060, 0], [.050, .006], [.026, .012], [0, .013]], null, 40), { c: col, gloss: 1, metal: .6 }); add(tor(.0585, .0024), alt, ROOT, C, FLAT); add(turned([[0, .008], ...half(.0275, .0290).map(([x, y]) => [x, y + .010])]), { c: '#10121c', gloss: 1 }); add(tor(.0282, .0020), alt, ROOT, [0, .0110, 0], FLAT); d.eyes(.0092, .0215, .0262, .0042, 1.5);
    const R = own('Turn0', 0, -.0085, 0); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; add(ball(.0042, 14), i % 2 ? '#ffffff' : G, R, [sin(a) * .0445, 0, cos(a) * .0445]); } add(cyl(.013, .017, .006, 28), alt, ROOT, [0, -.020, 0]); add(cyl(.0105, .0105, .003, 24), G, ROOT, [0, -.0235, 0]); add(tube([[0, .037, 0], [.001, .048, -.002], [.003, .056, -.006]], .0011, 10, 6), alt); add(ball(.0032, 12), G, ROOT, [.003, .058, -.007]);
    d.vent(.0225, .0245, .75);
  },
  // THE DARK ONES, each after one of those above. the eye, with a bat's wings, ears and fangs
  bat(d, { col, alt, G }) {
    const { add, own } = d, S = { c: col, gloss: 1 }, EYE = own('Eye', 0, 0, .0425), JOY = own('Joy', 0, -.0015, .0450); add(ball(.0400, 40), S); add(flat(cyl(.0268, .0300, .012, 40)), { c: alt, metal: 1 }, ROOT, [0, 0, .0330]); add(flat(cyl(.0222, .0236, .004, 40)), { c: '#08070c', gloss: 1 }, ROOT, [0, 0, .0385]);
    add(ball(.0180, 34), G, EYE, C, C, [1, 1, .22]); add(ball(.0128, 28), INK, EYE, [0, 0, .0022], C, [.36, 1.14, .22]); add(ball(.0036, 14), '#ffffff', EYE, [.0075, .0085, .0036], C, [1, 1, .4]); d.smile(.0110, G, JOY, 0);
    for (const q of [1, -1]) { add(cone(.0135, .0270), S, ROOT, [q * .0225, .0280, -.0010], [-.05, 0, q * -.42], [1, 1, .55]); add(cone(.0082, .0175), G, ROOT, [q * .0230, .0300, .0052], [-.05, 0, q * -.42], [1, 1, .35]); add(cone(.0036, .0110), '#fff6e4', ROOT, [q * .0095, -.0300, .0315], [Math.PI - .12, 0, 0]); add(flat(cyl(.0105, .0105, .009, 26)).rotateY(Math.PI / 2), { c: alt, metal: 1 }, ROOT, [q * .0395, .0020, -.0030]);
      const W = own(q > 0 ? 'WingL' : 'WingR', q * .0430, .0020, -.0040), at = (l) => l.map(([x, y]) => [q * x, y]), K = [.022, .031], skin = at([[0, .007], [.010, .021], K, [.044, .037], [.066, .036], [.055, .022], [.054, .010], [.060, -.002], [.047, -.001], [.039, -.006], [.036, -.017], [.026, -.007], [.013, -.006], [0, -.010]]); add(plate(q < 0 ? skin.reverse() : skin, .0022, .0007), { c: alt, metal: 1 }, W);
      for (const l of [[[0, 0], [.010, .021], K], [K, [.044, .037], [.066, .036]], [K, [.044, .018], [.060, -.002]], [K, [.032, .010], [.036, -.017]]]) add(tube(at(l).map(([x, y]) => [x, y, .0014]), .0019, 16, 8), S, W); add(ball(.0040, 14), G, W, [q * K[0], K[1], .0016]); }
    add(cyl(.0115, .0070, .009, 24), { c: alt, metal: 1 }, ROOT, [0, -.0405, -.0040]); d.flame(.0066, .015, [0, -.0520, -.0040]);
    d.vent(0, .0385);
  },
  // a pumpkin for a head, its lid afloat over the light in it, on a rocket
  pumpkin(d, { col, alt, G }) {
    const { add, own } = d, S = { c: col, gloss: 1 }, M = { c: alt, metal: 1 }, R = .0385, sy = .84, CUT = .74, rib = (a) => .925 + .075 * Math.abs(cos(a * 5)) ** .7, ribbed = (x, y, z) => { const f = Math.min(1, hyp(x, z) / R), k = 1 - (1 - rib(Math.atan2(x, z))) * f ** .6; return [x * k * 1.06, y * (y > 0 ? 1 - .12 * (1 - f) ** 2 : 1), z * k * 1.02]; }, ring = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => { const e = a + (b - a) * i / n; return [Math.max(0, R * cos(e)), R * sy * sin(e)]; });
    const [cr, cy] = ring(CUT, CUT, 1)[0]; add(turned([...ring(-Math.PI / 2, CUT, 14), [cr * .84, cy - .0006], [cr * .80, cy - .0050], [0, cy - .0050]], ribbed, 60), S); add(cyl(cr * .80, cr * .80, .0030, 40), G, ROOT, [0, cy - .0036, 0]);
    const L = own('Sway0', 0, cy + .0052, 0); add(turned([[0, cy], [cr * .92, cy - .0004], ...ring(CUT, Math.PI / 2, 6)].map(([x, y]) => [x, y]), ribbed, 60), S, L, [0, -cy, 0]); add(limb([[0, .0050, 0], [.001, .0130, 0], [.005, .0200, .001], [.012, .0240, .002]], (t) => .0062 - .0026 * t), '#4d6b35', L); add(tube([[.002, .0130, .002], [-.008, .0170, .006], [-.014, .0130, .009], [-.010, .0095, .010], [-.007, .0130, .011]], .0010, 26, 6), '#6f9448', L);
    const on = (x, y) => Math.sqrt(max(0, R * R - x * x - (y / sy) ** 2)) * 1.01, N = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n)), E = own('Eye', 0, .0070, .0340), J = own('Joy', 0, .0060, .0375), back = [0, -.0070, -.0340];
    for (const q of [1, -1]) { const x0 = q * .0135, w = .0076, tri = (s, lift) => patch(on, N(12, (t) => [x0 + (t * 2 - 1) * w * s, .0035 + (.0110 * (1 - Math.abs(t * 2 - 1 + q * .30) / 1.3) - .0014) * s]), N(12, (t) => [x0 + (t * 2 - 1) * w * s, .0025 - .0014 * s - .0010 * s * sin(Math.PI * t)]), lift); add(tri(1.30, .0010), INK, E, back); add(tri(1, .0020), G, E, back); d.smile(.0070, G, J, q * .0135); }
    const jaw = (s, lift) => patch(on, N(40, (t) => { const u = t * 2 - 1; return [u * .0205 * s, -.0060 + .0065 * u * u + (s - 1) * .006 - (Math.abs(Math.abs(u) - .36) < .11 ? .0036 : 0)]; }), N(40, (t) => { const u = t * 2 - 1; return [u * .0205 * s, -.0060 + .0065 * u * u - .0092 * (1 - u * u) ** .6 - (s - 1) * .006 * (1 - u * u) + (Math.abs(u) < .13 ? .0034 : 0)]; }), lift); add(jaw(1.10, .0010), INK); add(jaw(1, .0020), G);
    add(tor(.0375, .0022), M, ROOT, [0, -.0200, 0], FLAT, [.90, .86, 1]); add(cyl(.0165, .0130, .0070, 30), M, ROOT, [0, -.0325, 0]); add(tor(.0132, .0020), { c: '#221d2b', gloss: 1 }, ROOT, [0, -.0370, 0], FLAT); d.flame(.0115, .0210, [0, -.0480, 0]);
  },
  // the ghost by night, in a witch's hat
  witch(d, { col, alt, G }) {
    const { add } = d, r = .040, S = { c: col, gloss: 1 }, A = { c: alt, gloss: 1 }, prof = [[0, -.026], [r * .55, -.030], [r * .92, -.046], [r * 1.06, -.046], [r * 1.05, -.030], [r * 1.02, -.012], ...half(r, r * 1.08).map(([x, y]) => [x, y + .004])], on = surf(r, [1, 1.08, 1], .004);
    add(turned(prof, (x, y, z) => { const a = Math.atan2(x, z), k = max(0, (-.012 - y) / .034); return [x, y + .0085 * cos(a * 6) * k * k, z - .016 * k * k]; }, 48), S); d.eyes(.0145, .0030, on(.0145, .003) + .0006, .0078, 1.30); for (const q of [1, -1]) add(ball(.0110, 20), S, ROOT, [q * .042, -.012, .010], [0, 0, q * .6], [1.35, .85, .85]);
    { const y = (u) => -.0125 + .0050 * u * u, p = (u, v = 0) => { const x = u * .0115; return [x, y(u) + v, Math.sqrt(.0416 ** 2 - x * x)]; }; add(tube([-1, -.6, -.2, .2, .6, 1].map((u) => p(u)), .0011, 24, 7), G); for (const u of [-.72, -.24, .24, .72]) add(tube([p(u, .0026), p(u), p(u, -.0026)], .0008, 6, 6), G); }
    add(turned([[0, .0265], [.0300, .0262], [.0500, .0225], [.0530, .0235], [.0500, .0262], [.0330, .0310], [0, .0320]], (x, y, z) => [x, y + .0045 * sin(Math.atan2(x, z) * 2 + .6) * (hyp(x, z) / .053) ** 2, z], 40), A); add(limb([[0, .0200, -.001], [.000, .0400, -.003], [.003, .0560, -.007], [.012, .0680, -.010], [.024, .0700, -.007]], (t) => .0310 * (1 - max(0, t - .10) / .90) ** .85 + .0022, 20, 20), A); add(tor(.0290, .0036), G, ROOT, [0, .0345, -.0020], FLAT, [1, 1, 1.2]);
    add(box(.0120, .0105, .0040, .0016, 3), BRASS, ROOT, [0, .0345, .0300], [-.15, 0, 0]); add(box(.0070, .0055, .0046, .0010), A, ROOT, [0, .0345, .0302], [-.15, 0, 0]); add(ball(.0034, 14), G, ROOT, [.0255, .0690, -.0065]); add(cyl(.0150, .0110, .010, 26), IRON, ROOT, [0, -.0330, -.0060]); d.flame(.0095, .017, [0, -.0470, -.0060]);
  },
  // FOUR CLEAN LITTLE MACHINES. a smooth egg with a screen, its hands beside it on nothing
  egg(d, { col, alt, G }) {
    const { add, own } = d, S = { c: col, gloss: 1 }, g = ball(.0360, 40), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i), k = 1 - .16 * max(0, -y / .036); P.setXYZ(i, P.getX(i) * k, y * 1.20, P.getZ(i) * k); } g.computeVertexNormals(); add(g, S);
    d.screen(surf(.0360, [1, 1.20, 1]), .0090, .0260, .0165, .0125, .0062); add(tor(.0334, .0016), alt, ROOT, [0, -.0135, 0], FLAT); add(tor(.0145, .0026), G, own('Flame', 0, -.0500, 0), C, FLAT); d.vent(.0050, .0352); add(ball(.0085, 20), alt, ROOT, [0, .0405, 0], C, [1.2, .5, 1.2]);
    for (const q of [1, -1]) { const W = own('Sway' + (q > 0 ? 0 : 1), q * .0430, .0060, 0); add(ball(.0125, 24), S, W, [q * .0040, -.0140, .0020], [0, 0, q * .28], [.48, 1.45, .80]); add(ball(.0050, 14), G, W, [q * .0068, -.0270, .0020], C, [.7, .8, 1]); }
  },
  // a ball inside a ring that tumbles round it
  orbit(d, { col, alt, G }) {
    const { add, own } = d; add(ball(.0300, 38), { c: col, gloss: 1 }); d.screen(surf(.0300, [1, 1, 1]), .0050, .0225, .0145, .0108, .0055); add(ball(.0080, 18), alt, ROOT, [0, .0285, 0], C, [1.2, .5, 1.2]); add(ball(.0036, 12), G, ROOT, [0, .0330, 0]); add(ball(.0080, 18), alt, ROOT, [0, -.0285, 0], C, [1.2, .5, 1.2]);
    const R = own('Turn0', 0, -.0150, 0), tilt = Math.PI / 2 - .17; add(tor(.0500, .0032), alt, R, C, [tilt, 0, 0]); add(tor(.0500, .0012), G, R, [0, .0030, .0012], [tilt, 0, 0]); for (const [a, r, c] of [[.5, .0078, { c: col, gloss: 1 }], [3.4, .0052, G]]) add(ball(r, 20), c, R, [cos(a) * .0500, sin(a) * .0500 * cos(tilt), sin(a) * .0500 * sin(tilt)]);
    d.vent(.0040, .0285, .85);
  },
  // long ears that listen
  hopper(d, { col, alt, G }) {
    const { add, own } = d, S = { c: col, gloss: 1 }, B = [1.10, .92, 1]; add(ball(.0350, 40), S, ROOT, C, C, B); d.screen(surf(.0350, B), .0020, .0270, .0145, .0130, .0058); add(tor(.0352, .0016), alt, ROOT, [0, -.0150, 0], FLAT, [1, .92, 1]);
    for (const q of [1, -1]) { const E = own('Sway' + (q > 0 ? 0 : 1), q * .0160, .0260, -.0030); add(ball(.0070, 18), alt, E, [0, .0010, 0], C, [1, .8, 1]); const l = [[0, .003, 0], [q * .003, .020, 0], [q * .008, .038, .001], [q * .015, .050, .004]]; add(limb(l, (t) => .0042 + .0044 * sin(Math.PI * (.10 + .80 * t))), S, E); add(limb(l.map(([x, y, z]) => [x * 1.02, .007 + y * .80, z + .0056]), (t) => .0008 + .0034 * sin(Math.PI * (.08 + .84 * t))), G, E); add(ball(.0074, 18), alt, ROOT, [q * .0145, -.0325, .0060], C, [1, .70, 1.25]); }
    add(ball(.0090, 20), alt, ROOT, [0, -.0060, -.0370]); add(ball(.0050, 14), G, ROOT, [0, -.0060, -.0440]);
  },
  // a pod under one big rotor
  copter(d, { col, alt, G }) {
    const { add, own } = d, S = { c: col, gloss: 1 }; add(ball(.0340, 40), S, ROOT, C, C, [1.02, .96, 1.08]); d.screen(surf(.0340, [1.02, .96, 1.08]), .0010, .0260, .0175, .0125, .0064); add(cyl(.0070, .0100, .008, 22), alt, ROOT, [0, .0335, 0]); add(cyl(.0020, .0020, .012, 12), IRON, ROOT, [0, .0420, 0]);
    const W = own('Spin0', 0, .0480, 0); add(ball(.0052, 16), G, W, C, C, [1, .75, 1]); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; add(box(.0400, .0018, .0100, .0008, 3), alt, W, [cos(a) * .0235, 0, sin(a) * .0235], [.16, -a, 0]); add(ball(.0050, 14), G, W, [cos(a) * .0430, 0, sin(a) * .0430], [.16, -a, 0], [1, .3, 1]); }
    add(limb([[0, .004, -.030], [0, .006, -.046], [0, .012, -.060]], (t) => .0072 - .0034 * t), S); add(ball(.0100, 20), alt, ROOT, [0, .0170, -.0605], [.35, 0, 0], [.32, 1.25, .8]); for (const q of [1, -1]) { add(limb([[q * .018, -.0400, .026], [q * .020, -.0425, .016], [q * .020, -.0425, -.016], [q * .018, -.0410, -.022]], () => .0027), alt); for (const z of [.010, -.010]) add(cyl(.0017, .0017, .013, 10), IRON, ROOT, [q * .0180, -.0360, z], [0, 0, q * .25]); add(tor(.0072, .0014), G, ROOT, [q * .0345, .0020, -.0040], [0, Math.PI / 2, 0]); }
  },
};
export const DRONE_KINDS = Object.keys(KINDS);

export function drone(f, { kind = 'winged', side = -1, col = '#f0f0f6', alt = '#1c1d28', glow = '#3cf0ff' } = {}) {
  const kit = new Kit(f, 'Drone'), o = V(side * (f.L.sh + .115), f.L.neck + .125, .010), G = { c: glow, glow: 1.2 }; f.extra.push({ name: ROOT, parent: CHEST, pos: o });
  // (small: folded away until dronePet.js wants it, in a file for other apps too)
  const own = (n, x, y, z) => { f.extra.push({ name: ROOT + n, parent: ROOT, pos: o.clone().add(V(x, y, z)), small: n === 'Joy' || n === 'Heart' }); return ROOT + n; }, add = (g, c, b = ROOT, p = C, r = C, s = 1) => kit.add(g, c, b, p, r, s);
  const smile = (r, c, b, x) => add(tube([[-1.25, -.45, 0], [-.7, .45, 0], [0, .80, 0], [.7, .45, 0], [1.25, -.45, 0]].map(([a, e]) => [a * r, e * r, 0]), r * .30, 16, 8), c, b, [x, 0, .0012]);
  const d = { add, own, smile,
    // A FACE on a ball of radius R stretched by s, its middle at height cy: big eyes with light in them, cheeks and a small mouth
    face({ R, s = C.map(() => 1), x, y, cy = 0, r, mouth = 1, joy = INK }) {
      const on = (a, b) => s[2] * Math.sqrt(max(0, R * R - (a / s[0]) ** 2 - ((b - cy) / s[1]) ** 2)), z = on(x, y), yaw = Math.atan2(x, z) * .8, E = own('Eye', 0, y, z), J = own('Joy', 0, y, z);
      for (const q of [1, -1]) { const at = (a, b, c) => [q * x + a * cos(yaw) + c * q * sin(yaw), b, c * cos(yaw) - a * q * sin(yaw)], put = (g, c, a, b, e, k) => add(g, c, E, at(a, b, e), [0, q * yaw, 0], k); put(ball(r, 24), INK, 0, 0, 0, [.84, 1.18, .30]); put(ball(r * .70, 20), G, 0, -r * .34, r * .075, [.86, .92, .34]); put(ball(r * .40, 16), INK, 0, -r * .16, r * .19, [.86, 1.1, .34]); put(ball(r * .30, 14), '#ffffff', r * .26, r * .52, r * .20, [1, 1.1, .5]); put(ball(r * .14, 10), '#ffffff', -r * .30, -r * .48, r * .26, [1, 1, .5]);
        smile(r * .72, joy, J, q * x); { const a = x + r * .92, b = y - r * 1.12; add(ball(r * .52, 16), '#ff9ab8', ROOT, [q * a, b, on(a, b)], [0, q * Math.atan2(a, on(a, b)), 0], [1.25, .72, .22]); } }
      if (mouth) { const b = y - r * .98, w = r * .42; add(tube([[-w, b, on(w, b) + .0004], [-w * .5, b - w * .55, on(w * .5, b - w * .55) + .0006], [0, b - w * .72, on(0, b - w * .72) + .0006], [w * .5, b - w * .55, on(w * .5, b - w * .55) + .0006], [w, b, on(w, b) + .0004]], r * .085, 16, 7), INK); }
    },
    // a rocket's flame, hanging from its wide end; a small lit vent for the back, as far out as z
    flame(w, h, [x, y, z]) { add(cyl(w, .0010, h).translate(0, -h / 2, 0), G, own('Flame', x, y + h / 2, z)); }, vent(y, z, k = 1) { add(flat(cyl(.0105 * k, .0095 * k, .006)), alt, ROOT, [0, y, -z]); add(tor(.0062 * k, .0015), G, ROOT, [0, y, -z - .0030]); },
    // a rounded dark screen lying in the front at height y, a by b, with lit eyes at x to either side
    screen(on, y, a, b, x, r) { add(oval(on, 0, y, a, b, .0014, 2.7), { c: '#0c0d14', gloss: 1 }); add(oval(on, a * .42, y + b * .58, a * .30, b * .13, .0019, 2.2), { c: '#4a5268', gloss: 1 }); d.eyes(x, y, on(x, y) + .0022, r, 1.35); },
    // two eyes, `x` to either side, and their smiles
    eyes(x, y, z, r, tall = 1.3, c = G, mid = 0) { const E = own('Eye', mid, y, z), J = own('Joy', mid, y, z); for (const q of [1, -1]) { add(ball(r, 20), c, E, [q * x, 0, 0], C, [1, tall, .45]); add(ball(r * .30, 10), '#ffffff', E, [q * x + r * .30, r * tall * .42, r * .42], C, [1, 1, .5]); smile(r, c, J, q * x); } },
    eye(x, y, z, r) { const E = own('Eye', x, y, z), J = own('Joy', x, y, z); add(tor(r, r * .17), G, E); add(ball(r * .46, 14), G, E); smile(r * .85, G, J, 0); } };
  KINDS[kind](d, { col, alt, G });
  const HEART = own('Heart', 0, kind === 'saucer' || kind === 'quad' ? .085 : kind === 'witch' ? .130 : .115, 0), P = []; for (let i = 0; i < 28; i++) { const t = i / 28 * TAU; P.push([.00135 * 16 * sin(t) ** 3, .00135 * (13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t))]); } add(plate(P.reverse(), .007, .0015), { c: '#ff5a8c', glow: 1.1 }, HEART); return kit.done();
}
