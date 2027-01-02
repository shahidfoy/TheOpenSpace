import * as THREE from 'three';
import { RACKS, SHELVES, packsIn, vendSheet } from './sheet.js';
import { HIGH, Shape, product } from './products.js';

// THE VENDING MACHINES, one design for the streets, the stations and the arcades: a stout cabinet inked at its corners, neon
// round a lit window, real bottles, cans and bags on its shelves (products.js), a slanted sign on its head, posters and
// stickers, price tags that light up, the panel you pay at and the flap it drops behind. Front to +z, on its foot, about
// 1 m wide, 1.85 m high and its sign over that.
export const WIDE = 1.02, TALL = 1.85, FRONT = 0.37;
export const PAINTS = [0xffd400, 0xf4f1e6, 0xff4a1c, 0x12b9ac, 0x2b2d3a];
// the cabinet round a window x0..x1, y0..y1, and how deep that is
function cabinet(S, [x0, x1, y0, y1], deep, { back = 'backA', neon = 'neonA', top = 'top', side = 'side' } = {}) {
  const W = WIDE / 2, T = { tint: true }, z = FRONT - deep, R = { ...T, r: 0.014 };
  S.box(-W, W, 0.06, TALL - 0.03, -0.35, z, 'white', { ...T, r: 0.02 }); S.box(-W - 0.008, W + 0.008, TALL - 0.045, TALL, -0.36, FRONT + 0.012, 'white', { ...T, r: 0.016, shade: 0.94 });
  S.box(-W, x0, y0, y1, z - 0.02, FRONT, 'white', R); S.box(x1, W, y0, y1, z - 0.02, FRONT, 'white', R); S.box(-W, W, y1, TALL - 0.04, z - 0.02, FRONT, 'white', R); S.box(-W, W, 0.08, y0, z - 0.02, FRONT, 'white', R);
  S.box(-W + 0.03, W - 0.03, 0.0, 0.085, -0.32, FRONT - 0.035, 'dark', { shade: 0.7 }); // (its plinth)
  // the window: white and lit behind, a dark gasket and a bright steel frame round it
  S.plate(x0, x1, y0, y1, z + 0.004, back); const t = 0.03, f = FRONT + 0.008;
  for (const [a, b, c, d] of [[x0 - t, x1 + t, y1 - 0.002, y1 + t], [x0 - t, x1 + t, y0 - t, y0 + 0.002], [x0 - t, x0 + 0.002, y0, y1], [x1 - 0.002, x1 + t, y0, y1]]) S.box(a, b, c, d, FRONT - 0.02, f, 'ink');
  for (const [a, b, c, d] of [[x0 - 0.022, x1 + 0.022, y1 + 0.009, y1 + 0.022], [x0 - 0.022, x1 + 0.022, y0 - 0.022, y0 - 0.009], [x0 - 0.022, x0 - 0.009, y0, y1], [x1 + 0.009, x1 + 0.022, y0, y1]]) S.box(a, b, c, d, FRONT, FRONT + 0.02, neon); // (the neon round it)
  for (const [g, at, turn, tip] of [[[0, y1 - y0], [x0 + 0.002, (y0 + y1) / 2], Math.PI / 2, 0], [[0, y1 - y0], [x1 - 0.002, (y0 + y1) / 2], -Math.PI / 2, 0], [[x1 - x0, 0], [(x0 + x1) / 2, y1 - 0.002], 0, Math.PI / 2], [[x1 - x0, 0], [(x0 + x1) / 2, y0 + 0.002], 0, -Math.PI / 2]]) S.add(new THREE.PlaneGeometry(g[0] || deep, g[1] || deep), 'lining', { at: [at[0], at[1], FRONT - deep / 2], turn, tip }); // (white inside)
  S.box(x0, x1, y1 - 0.022, y1 - 0.004, FRONT - 0.06, FRONT - 0.025, 'lamp'); // (the tube over the front row)
  // inked at its corners, a bumper at its foot; the sides stuck all over; what it breathes by
  for (const s of [-1, 1]) { const q = s * W; S.box(Math.min(q, q - s * 0.022) - (s < 0 ? 0.006 : 0), Math.max(q, q - s * 0.022) + (s > 0 ? 0.006 : 0), 0.085, TALL - 0.045, FRONT - 0.03, FRONT + 0.006, 'ink'); S.add(new THREE.PlaneGeometry(0.58, 1.26), side, { own: true, turn: (s * Math.PI) / 2, at: [s * (W + 0.003), 1.06, -0.03] }); S.add(new THREE.PlaneGeometry(0.34, 0.2), 'vent', { own: true, turn: (s * Math.PI) / 2, at: [s * (W + 0.003), 0.26, -0.06] }); }
  S.box(-W - 0.012, W + 0.012, 0.055, 0.115, -0.3, FRONT + 0.016, 'ink', { r: 0.01 }); S.box(-W - 0.012, W + 0.012, TALL - 0.06, TALL - 0.042, -0.36, FRONT + 0.018, 'ink');
  // the slanted sign on its head: its hard shadow, its box, its lit face and a tube under it
  const Y = TALL + 0.125, lean = { shear: 0.24 }; for (const x of [-0.3, 0.3]) S.box(x - 0.018, x + 0.018, TALL - 0.01, TALL + 0.06, 0.14, 0.18, 'ink');
  S.add(new THREE.BoxGeometry(0.97, 0.215, 0.07), 'ink', { ...lean, at: [0.012, Y - 0.008, 0.17] }); S.add(new THREE.PlaneGeometry(0.93, 0.18), top, { ...lean, own: true, at: [0, Y, 0.207] }); S.add(new THREE.PlaneGeometry(0.93, 0.18), top, { shear: -0.24, turn: Math.PI, own: true, at: [0, Y, 0.133] }); S.add(new THREE.BoxGeometry(0.9, 0.014, 0.014), neon, { at: [-0.03, TALL + 0.012, 0.2] });
}
// where it drops: a steel mouth, the flap leaning in it
function mouth(S, x0, x1, y0, y1) { const z = FRONT; for (const [a, b, c, d] of [[x0 - 0.022, x1 + 0.022, y1, y1 + 0.022], [x0 - 0.022, x1 + 0.022, y0 - 0.022, y0], [x0 - 0.022, x0, y0, y1], [x1, x1 + 0.022, y0, y1]]) S.box(a, b, c, d, z - 0.02, z + 0.022, 'steel'); S.plate(x0, x1, y0, y1, z + 0.008, 'flap', { tip: 0.06 }); }
// the panel you pay at stands out a little, its reader, its slot and the cup for your change more
function pay(S, x0, x1, y0, y1) { const z = FRONT, w = x1 - x0, h = y1 - y0, X = (v) => x0 + (v / 200) * w, Y = (v) => y1 - (v / 300) * h; S.box(x0 - 0.006, x1 + 0.006, y0 - 0.006, y1 + 0.006, z - 0.01, z + 0.012, 'steel'); S.plate(x0, x1, y0, y1, z + 0.0125, 'pay'); S.box(X(118), X(184), Y(238), Y(231), z + 0.012, z + 0.03, 'steel'); S.box(X(18), X(118), Y(293), Y(286), z + 0.012, z + 0.035, 'steel'); S.box(X(18), X(118), Y(184), Y(180), z + 0.012, z + 0.026, 'dark'); }

const stick = (S, i, x, y, roll) => S.add(new THREE.PlaneGeometry(0.17, 0.077), `st${i}`, { own: true, roll, at: [x, y, FRONT + 0.0045 + i * 0.0004] });

// brand: 0 or 1, whose machine it is. n: how round its bottles are
function drinks(S, brand, n) {
  const win = [-0.455, 0.455, 0.84, 1.665]; cabinet(S, win, 0.15, brand ? { neon: 'neonC', top: 'topB', side: 'sideB' } : {}); S.plate(-0.475, 0.475, 1.682, 1.802, FRONT + 0.003, brand ? 'headB' : 'head'); S.box(-0.49, 0.49, 1.674, 1.682, FRONT - 0.01, FRONT + 0.012, 'steel'); S.box(-0.49, 0.49, 1.802, 1.81, FRONT - 0.01, FRONT + 0.012, 'steel');
  SHELVES.forEach((row, j) => {
    const y = 1.41 - j * 0.265, d = 0.9 / row.length; S.box(-0.455, 0.455, y - 0.012, y, FRONT - 0.148, FRONT - 0.03, 'white', { shade: 0.9 }); S.plate(-0.45, 0.45, y - 0.052, y + 0.006, FRONT - 0.018, `shelf${j}`, { tip: -0.16 });
    row.forEach((id, i) => product(S, id, { at: [-0.45 + d * (i + 0.5), y, FRONT - 0.085], n, scale: 1.02 }));
  });
  S.plate(-0.475, 0.185, 0.4, 0.8, FRONT + 0.002, brand ? 'panelB' : 'panel'); pay(S, 0.225, 0.465, 0.42, 0.79); mouth(S, -0.4, 0.4, 0.17, 0.32); stick(S, brand ? 1 : 0, 0.4, 0.375, -0.14); stick(S, brand ? 2 : 3, -0.4, 0.36, 0.12);
}
// the snacks' window goes further down, each on its coil; the keys beside it
function snacks(S, n) {
  const win = [-0.465, 0.235, 0.5, 1.665]; cabinet(S, win, 0.19, { back: 'backSnack', neon: 'neonB', top: 'topSnack', side: 'sideB' }); S.plate(-0.475, 0.475, 1.682, 1.802, FRONT + 0.003, 'headSnack');
  RACKS.forEach((row, j) => {
    const y = 1.405 - j * 0.285, d = 0.68 / row.length; S.box(-0.465, 0.235, y - 0.012, y, FRONT - 0.188, FRONT - 0.03, 'white', { shade: 0.9 }); S.plate(-0.46, 0.23, y - 0.05, y + 0.006, FRONT - 0.02, `rack${j}`, { tip: -0.16 });
    row.forEach((id, i) => { const x = -0.455 + d * (i + 0.5), k = Math.min(1.18, 0.215 / HIGH[id]); product(S, id, { at: [x, y + 0.004, FRONT - 0.115], n, scale: k }); if (!S.low) for (const q of [0, 1]) S.add(new THREE.TorusGeometry(0.056, 0.003, 3, 9, Math.PI).rotateZ(Math.PI), 'steel', { at: [x, y + 0.062, FRONT - 0.072 + q * 0.03] }); });
  });
  S.plate(0.275, 0.475, 1.34, 1.5, FRONT + 0.006, 'keys'); S.box(0.268, 0.482, 1.332, 1.508, FRONT - 0.01, FRONT + 0.005, 'steel'); pay(S, 0.275, 0.475, 0.98, 1.28); S.plate(0.262, 0.488, 0.5, 0.9, FRONT + 0.002, 'orange'); S.plate(0.28, 0.47, 0.6, 0.79, FRONT + 0.004, 'crisps'); mouth(S, -0.42, 0.2, 0.17, 0.36); stick(S, 0, 0.375, 0.42, -0.16); stick(S, 2, 0.36, 0.22, 0.1); stick(S, 1, -0.38, 0.425, 0.1);
}
// the card machine: packs in two lit windows, a dial under each, the tray they fall in
function cards(S, n) {
  const win = [-0.46, 0.46, 0.98, 1.6]; cabinet(S, win, 0.1, { back: 'backCard', neon: 'neonC', top: 'topCard' }); S.plate(-0.475, 0.475, 1.625, 1.79, FRONT + 0.003, 'headCard'); S.box(-0.49, 0.49, 1.613, 1.624, FRONT - 0.01, FRONT + 0.014, 'yellow'); S.box(-0.49, 0.49, 1.791, 1.802, FRONT - 0.01, FRONT + 0.014, 'yellow'); S.box(-0.014, 0.014, 0.98, 1.6, FRONT - 0.06, FRONT + 0.006, 'yellow');
  for (const s of [-1, 1]) {
    for (let j = 0; j < 2; j++) for (let i = 0; i < 3; i++) { const x = s * 0.235 + (i - 1) * 0.142, y = 1.01 + j * 0.295; S.box(x - 0.058, x + 0.058, y, y + 0.16, FRONT - 0.09, FRONT - 0.07, 'silver'); S.plate(x - 0.061, x + 0.061, y - 0.002, y + 0.166, FRONT - 0.056, `pack${(i + j * 2 + (s > 0 ? 3 : 0)) % 6}`, { tip: -0.06 }); S.box(x - 0.066, x + 0.066, y - 0.012, y - 0.002, FRONT - 0.095, FRONT - 0.035, 'steel'); }
    const x = s * 0.235, y = 0.78, at = (z) => [x, y, FRONT + z]; S.add(new THREE.CylinderGeometry(0.135, 0.14, 0.03, n * 2).rotateX(Math.PI / 2), 'steel', { at: at(0.01) }); S.add(new THREE.CylinderGeometry(0.112, 0.118, 0.03, n * 2).rotateX(Math.PI / 2), 'white', { at: at(0.03) }); S.add(new THREE.CircleGeometry(0.108, n * 2), 'dial', { own: true, at: at(0.0455) }); S.box(x - 0.1, x + 0.1, y - 0.021, y + 0.021, FRONT + 0.04, FRONT + 0.078, 'white', { r: 0.012 });
    S.box(x - 0.13, x + 0.13, 0.2, 0.34, FRONT - 0.01, FRONT + 0.006, 'ink'); for (const [a, b, c, d] of [[-0.15, 0.15, 0.34, 0.36], [-0.15, 0.15, 0.17, 0.2], [-0.15, -0.13, 0.2, 0.34], [0.13, 0.15, 0.2, 0.34]]) S.box(x + a, x + b, c, d, FRONT - 0.01, FRONT + (d < 0.25 ? 0.07 : 0.03), 'yellow');
  }
  S.plate(-0.475, 0.475, 0.4, 0.62, FRONT + 0.002, 'navy'); S.plate(-0.2, 0.2, 0.37, 0.66, FRONT + 0.004, 'panelCard'); stick(S, 2, -0.36, 0.56, 0.12); stick(S, 0, 0.36, 0.5, -0.14);
}

const MADE = new Map();
// the shape of one, made once: kind 'drinks', 'drinksB', 'snacks', 'cards'
export function machineShape(kind, n = 12) { // (n: 0 for the distance)
  const k = `${kind}${n}`; if (!MADE.has(k)) { const S = new Shape(!n); n ||= 6; if (kind === 'snacks') snacks(S, n); else if (kind === 'cards') { cards(S, n); packsIn(); } else drinks(S, kind === 'drinksB' ? 1 : 0, n); MADE.set(k, S.geometry()); } return MADE.get(k);
}
// the sheet as a material's own: lit from inside, its paint the machine's (aBase 0) or the sheet's own (1)
export const sheetOpts = (more) => { const { map, glow } = vendSheet(); return { map, emissiveMap: glow, emissive: 0xffffff, emissiveIntensity: 0.3, vertexColors: true, ...more }; };
const TINT = (sh) => { sh.vertexShader = `attribute float aBase;\n${sh.vertexShader}`.replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\n  vColor.xyz = mix(vColor.xyz, color.xyz, aBase);\n#endif'); };
// in a lit room (the arcades)
export function roomPaint() { const m = new THREE.MeshStandardMaterial(sheetOpts({ roughness: 0.4, emissiveIntensity: 0.26, color: 0xc9c9c9 })); m.onBeforeCompile = TINT; m.customProgramCacheKey = () => 'vend-room'; return m; }
// under the ground, where nothing has a light of its own (under/surfaces.js): shaded by which way it faces. fix: what the exposure is undone by
export function deepPaint(fix) {
  const { map, glow } = vendSheet(), m = new THREE.MeshBasicMaterial({ map, vertexColors: true });
  m.onBeforeCompile = (sh) => {
    TINT(sh); sh.uniforms.uGlow = { value: glow }; sh.uniforms.uFix = fix; sh.vertexShader = `varying float vLit;\n${sh.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vLit = 0.62 + 0.24 * normal.y + 0.16 * max(0.0, normal.z) + 0.06 * normal.x - 0.2 * (1.0 - smoothstep(0.0, 0.5, position.y));');
    sh.fragmentShader = `uniform sampler2D uGlow; uniform float uFix; varying float vLit;\n${sh.fragmentShader}`.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = (diffuseColor.rgb * vLit + texture2D(uGlow, vMapUv).rgb * 0.45) * uFix;');
  };
  m.customProgramCacheKey = () => 'vend-deep'; return m;
}

// a few in one draw: list of { x, y, z, ry, kind, paint }. → meshes, one for each kind there is
export function machines(list, mat, { n = 12 } = {}) {
  const K = new Map(), M = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), c = new THREE.Color();
  list.forEach((o, i) => { const k = o.kind === 'drinks' && i % 2 ? 'drinksB' : o.kind; o.paint ??= k === 'snacks' ? 0xff5a14 : k === 'cards' ? 0x4a25c8 : PAINTS[i % 5]; if (!K.has(k)) K.set(k, []); K.get(k).push(o); });
  return [...K].map(([k, L]) => { const m = new THREE.InstancedMesh(machineShape(k, n), mat, L.length); m.name = `vending-${k}`; L.forEach((o, i) => { m.setMatrixAt(i, M.compose(p.set(o.x, o.y, o.z), q.setFromAxisAngle(up, o.ry), one)); m.setColorAt(i, c.set(o.paint)); }); m.computeBoundingSphere(); m.castShadow = m.receiveShadow = true; return m; });
}
