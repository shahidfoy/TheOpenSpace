import * as THREE from 'three';
import { JP_FONT, DISPLAY, PAL, halftone, speedLines, dashLines, burst } from '../art/punkArt.js';
import { signMaterial } from './signLight.js';

// SHIBUYA'S SIGNS, DRAWN: rooftop billboards on steel trusses and the vertical blade signs down the street fronts
// (placed by scripts/plateau/signage.mjs on the real buildings). The artwork is the game's own: the shop words every
// Japanese street carries (karaoke, izakaya, ramen, dentist...) and made-up names, no real brands or adverts. Both
// atlases are drawn once on a canvas, in inks rather than colours (signLight.js signMaterial): each sign brings its own
// two colours, those of its block, and after dark the tubes round its edge and its letters burn.
const BOARD_COPY = [
  ['EDEN COLA', 'のどが、宇宙だ。'], ['ORBIT MOBILE', '5G どこでも'], ['カラオケ', '朝まで 1,000円'], ['NOVA BANK', 'かんたん口座'],
  ['居酒屋', '全品 299円'], ['MECH LEAGUE', '開幕戦 今夜'], ['英会話', '無料体験レッスン'], ['焼肉', '食べ放題'],
  ['PULSE FM', '81.3MHz'], ['STARLINE', '月面ツアー 予約受付中'], ['歯科', '日曜診療'], ['KAIJU BURGER', 'NEW ダブル'],
  ['LUNA TEA', '新発売'], ['求人', '時給 1,500円〜'], ['GALAXY SODA', 'ZERO'], ['不動産', '駅徒歩3分'],
  ['HYPER DASH', '配達 15分'], ['映画', '大ヒット上映中'], ['SALVAGE CO.', 'LEO 回収'], ['ゲーム', 'ARCADE 3F'],
  ['脱毛', '初回 0円'], ['NEON NOODLE', '24時間'], ['旅行', '沖縄 3日間'], ['EDEN AIR', 'TOKYO ⇄ MARS'],
];
const BLADE_COPY = ['カラオケ', '居酒屋', '焼肉', 'ラーメン', '歯科', '麻雀', 'カフェ', 'ネイル', '英会話', 'マッサージ', 'ゲーム',
  '焼鳥', '寿司', '漫画喫茶', '古着', '薬', 'バー', '美容室', '中華', 'うどん', 'クリニック', '質', '書店', 'ホテル'];
// the atlas's inks: the ground colour, the second colour, the paper of the lettering, the black, and the lit tube
const GROUND = '#ff0000', SECOND = '#00ff00', PAPER = '#0000ff', INK = '#000000', TUBE = '#ffffff';
// OUT OF REGISTER, like cheap street print: the second colour's plate sits a hundredth and a half of the sign off the
// ink, down the game's one falling line (12 degrees off upright)
const SLIP = 0.015, SLIP_X = -Math.sin(12 * Math.PI / 180), SLIP_Y = Math.cos(12 * Math.PI / 180);

// chunky slanted lettering: the tube outline, the ink, the second colour slipped out from under it, then the paper
function letters(x, text, px, py, { size, skew = -0.2, rot = 0, maxW = 0, line = Math.max(5, size * 0.15), slip = 7, under = true, over = true }) {
  const jp = /[^\x00-\x7f]/.test(text);
  x.save();
  x.translate(px, py); x.rotate(rot); x.transform(1, 0, skew, 1, 0, 0);
  x.font = `${jp ? '' : 'italic '}900 ${size}px ${jp ? JP_FONT : DISPLAY}`;
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  if (maxW) { const m = x.measureText(text).width; if (m > maxW) x.scale(maxW / m, 1); }
  if (under) {
    x.strokeStyle = TUBE; x.lineWidth = line * 2 + Math.max(5, size * 0.07); x.strokeText(text, 0, 0);
    x.strokeStyle = INK; x.lineWidth = line * 2; x.strokeText(text, 0, 0);
  }
  if (over) {
    x.fillStyle = SECOND; x.fillText(text, SLIP_X * slip, SLIP_Y * slip);
    x.fillStyle = PAPER; x.fillText(text, 0, 0);
  }
  x.restore();
}
// boards: 4 x 6 cells of 512 x 256; blades: 12 x 2 cells of 128 x 512 (both 2048 x 1536 / 1536 x 1024). Drawn in the
// street's punk comic style (src/render/art/punkArt.js): flat spot colours, slanted outlined lettering, halftone and
// speed lines, a burst for the small print. (The ink frame and its tube are the material's: in metres, not in pixels.)
function boardAtlas() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 1536;
  const x = c.getContext('2d');
  BOARD_COPY.forEach(([big, small], i) => {
    const cx = (i % 4) * 512, cy = Math.floor(i / 4) * 256, t = i % 4, jp = /[^\x00-\x7f]/.test(big), s = 512 * SLIP;
    x.save(); x.beginPath(); x.rect(cx, cy, 512, 256); x.clip();
    x.fillStyle = GROUND; x.fillRect(cx, cy, 512, 256);
    if (t === 0) { halftone(x, cx, cy, 512, 256, { col: SECOND, cell: 14, from: 0.05, to: 0.42, dir: 0.3 }); }
    else if (t === 1) { speedLines(x, cx + 40, cy + 128, 60, 600, 46, { col: SECOND, seed: i + 1, width: 0.025 }); }
    else if (t === 2) { // (a slab cut along the falling line, its ink edge a hair away from its colour)
      const slab = (o) => { x.beginPath(); x.moveTo(cx + 322 + o, cy); x.lineTo(cx + 512, cy); x.lineTo(cx + 512, cy + 256); x.lineTo(cx + 268 + o, cy + 256); x.closePath(); };
      x.fillStyle = SECOND; slab(s); x.fill(); x.strokeStyle = INK; x.lineWidth = 5; slab(0); x.stroke();
    } else { dashLines(x, cx, cy, 512, 256, 26, { col: SECOND, seed: i + 7 }); }
    // the small print on an ink band, then the big word, outlined and leaning, and a burst that shouts
    x.fillStyle = INK; x.save(); x.translate(cx, cy + 190); x.transform(1, -0.04, 0, 1, 0, 0); x.fillRect(-10, -4, 540, 80); x.restore();
    x.fillStyle = PAPER; x.font = `800 36px ${JP_FONT}`; x.textAlign = 'left'; x.textBaseline = 'middle';
    x.fillText(small, cx + 34, cy + 214, t === 1 || t === 2 ? 320 : 440);
    letters(x, big, cx + 254, cy + 100, { size: jp ? 104 : 84, maxW: 430, rot: -0.06, skew: jp ? -0.12 : -0.22, slip: s });
    if (t === 1 || t === 2) {
      burst(x, cx + 424, cy + 192, 40, 62, 11, { fill: SECOND, ink: INK, seed: i + 3, line: 6, squash: 0.72 });
      letters(x, '!!', cx + 424, cy + 192, { size: 46, slip: 4 });
    }
    x.restore();
  });
  return c;
}
function bladeAtlas() {
  const c = document.createElement('canvas'); c.width = 1536; c.height = 1024;
  const x = c.getContext('2d');
  BLADE_COPY.forEach((word, i) => {
    const cx = (i % 12) * 128, cy = Math.floor(i / 12) * 512;
    x.save(); x.beginPath(); x.rect(cx, cy, 128, 512); x.clip();
    x.fillStyle = GROUND; x.fillRect(cx, cy, 128, 512);
    halftone(x, cx, cy + 300, 128, 212, { col: SECOND, cell: 10, from: 0.02, to: 0.45, dir: 1.57 });
    // a cap of hazard stripes or a burst at the top
    if (i % 2) { x.save(); x.beginPath(); x.rect(cx, cy, 128, 44); x.clip(); for (let k = -4; k < 8; k++) { x.fillStyle = k % 2 ? SECOND : INK; x.beginPath(); x.moveTo(cx + k * 24, cy); x.lineTo(cx + k * 24 + 12, cy); x.lineTo(cx + k * 24 + 56, cy + 44); x.lineTo(cx + k * 24 + 44, cy + 44); x.fill(); } x.restore(); }
    else burst(x, cx + 64, cy + 32, 14, 24, 9, { fill: SECOND, ink: INK, seed: i + 2, line: 3 });
    const ch = [...word], size = Math.min(80, 390 / ch.length);
    // (the long-vowel bar stands upright in a column. One letter's tube must not run over the letter above: all the outlines first, then all the faces)
    for (const over of [false, true]) ch.forEach((g, k) => letters(x, g, cx + 64, cy + 272 + (k - (ch.length - 1) / 2) * size * 1.08, { size, skew: 0, rot: g === 'ー' ? Math.PI / 2 : 0, line: Math.max(4, size * 0.12), slip: 128 * SLIP * 1.8, under: !over, over }));
    x.restore();
  });
  return c;
}

// ONE LEAD COLOUR A BLOCK, and one that answers it, so you know by its light which street you are in: Center-gai pink
// with yellow, Dogenzaka orange with cyan, Miyashita cyan with yellow, the station's side white-cyan with orange.
// x, z: the square's own metres (east, south). → [lead, its deep shade, the answer]
const BLOCKS = {
  center: ['#ff2e88', '#c9176c', '#ffd21f'], dogen: ['#ff6a1f', '#c43f08', '#19c8f0'],
  miya: ['#12b8e6', '#0b5f8f', '#ffd21f'], east: ['#bfeef5', '#1c6f86', '#ff6a1f'],
};
export function blockColours(x, z) {
  if (x > 95) return z < -40 ? BLOCKS.miya : BLOCKS.east;
  if (x > 0) return z < -55 ? BLOCKS.miya : BLOCKS.east;
  return z < -14 ? BLOCKS.center : BLOCKS.dogen; // (the Dogenzaka street itself runs west along z -7)
}
const lin = (hex) => new THREE.Color(hex).toArray(); // (linear)
const NIGHT_INK = '#17131c', CREAM = PAL.paper;
// a sign's two colours, by its number: the lead most often, sometimes the other way round, a few black or cream
function scheme(x, z, seed) {
  const [lead, deep, ans] = blockColours(x, z), r = (seed * 0.61803) % 1;
  return r < 0.32 ? [lead, lead === BLOCKS.east[0] ? deep : ans] : r < 0.47 ? [deep, ans] : r < 0.67 ? [NIGHT_INK, lead] : r < 0.88 ? [ans, lead === BLOCKS.east[0] ? deep : lead] : [CREAM, lead === BLOCKS.east[0] ? deep : lead];
}
// how lit: one in eight at full, three at half, the rest printed boards under lamps; one in twelve of the lit flickers
const STILL = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
function litOf(seed) {
  const q = (seed * 5 + 1) % 8, lit = q === 0 ? 1 : q < 4 ? 0.5 : 0;
  return [lit, lit && seed % 12 === 0 && !STILL ? (seed * 0.317) % 1 : -1];
}

// a box's 6 faces into arrays: centre (local), size, the y-rotation of its group; uvFront: [u0, v0, u1, v1] for the
// face toward local -z (the sign's face), or null; col: its colour (linear)
function box(A, cx, cy, cz, sx, sy, sz, uvFront, col, uvBack = null) {
  const h = [sx / 2, sy / 2, sz / 2];
  const F = [ // normal, then 4 corners (ccw seen from outside)
    [[0, 0, -1], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]],
    [[0, 0, 1], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]],
    [[1, 0, 0], [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]]],
    [[-1, 0, 0], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]]],
    [[0, 1, 0], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]]],
    [[0, -1, 0], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]],
  ];
  F.forEach(([n, q], fi) => {
    const front = fi === 0 ? uvFront : fi === 1 ? uvBack : null, base = A.p.length / 3; // (the +z face's corners run the same way seen from its side: the picture reads right)
    q.forEach(([a, b, c], k) => {
      A.p.push(cx + a * h[0], cy + b * h[1], cz + c * h[2]); A.n.push(...n);
      if (A.uv) A.uv.push(...(front ? [[uvFront[0], uvFront[1]], [uvFront[2], uvFront[1]], [uvFront[2], uvFront[3]], [uvFront[0], uvFront[3]]][k] : [0.0005, 0.0005]));
      if (A.c) A.c.push(...col);
      if (A.face) { const on = fi < 2 ? 1 : 0; A.face.push(on ? [0, 1, 1, 0][k] : -1, on ? [0, 0, 1, 1][k] : -1, sx, sy); A.g.push(...A.now[0]); A.s.push(...A.now[1]); A.lit.push(...A.now[2]); }
    });
    A.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  });
}
function geo(A) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(A.p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(A.n, 3));
  if (A.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(A.uv, 2));
  if (A.c) g.setAttribute('color', new THREE.Float32BufferAttribute(A.c, 3));
  if (A.face) for (const [n, a, k] of [['aFace', A.face, 4], ['aGround', A.g, 3], ['aSecond', A.s, 3], ['aLit', A.lit, 2]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
  g.setIndex(A.i);
  return g;
}
// (A's vertices from `from` on, turned by the sign's heading and moved to its place)
function place(A, from, x, y, z, headingDeg) {
  const r = -headingDeg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
  for (let k = from; k < A.p.length; k += 3) {
    const px = A.p[k], pz = A.p[k + 2]; A.p[k] = x + px * c + pz * s; A.p[k + 1] += y; A.p[k + 2] = z - px * s + pz * c;
    const nx = A.n[k], nz = A.n[k + 2]; A.n[k] = nx * c + nz * s; A.n[k + 2] = -nx * s + nz * c;
  }
}

const STEEL = [0.32, 0.33, 0.35], STEEL_DK = [0.12, 0.12, 0.13];
export class Signs {
  constructor(data, propMat) {
    this.group = new THREE.Group();
    this.group.name = 'plateau-signs';
    const bt = new THREE.CanvasTexture(boardAtlas()), lt = new THREE.CanvasTexture(bladeAtlas());
    for (const t of [bt, lt]) { t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; } // (inks, not colours)
    this.mats = [bt, lt].map(signMaterial);
    this.lights = []; // what the lit ones throw on the street (nightLights.js): { x, y, z, color, k, r } in the square's metres
    const steel = { p: [], n: [], c: [], i: [] }, sheet = () => ({ p: [], n: [], uv: [], i: [], face: [], g: [], s: [], lit: [], now: null }), faces = [sheet(), sheet()];
    const dress = (A, S) => { const c = scheme(S.x, S.z, S.seed), l = litOf(S.seed); A.now = [lin(c[0]), lin(c[1]), l]; return { c, lit: l[0] }; };
    // a billboard: the panel (its face toward the street: local -z... the sign's heading), a frame round it, and
    // the truss under it: posts at the front and back, a cross brace between each pair
    for (const B of data.boards || []) {
      const cell = (k) => { const u0 = (k % 4) / 4, v1 = 1 - Math.floor(k / 4) / 6; return [u0 + 0.002, v1 - 1 / 6 + 0.003, u0 + 0.25 - 0.002, v1 - 0.003]; };
      const k = (B.seed * 7) % BOARD_COPY.length, uv = cell(k), back = cell((k + 5) % BOARD_COPY.length); // (another on its back: a bare grey board from behind read as unfinished)
      const f0 = faces[0].p.length, s0 = steel.p.length, py = B.lift + B.h / 2;
      dress(faces[0], B);
      box(faces[0], 0, py, 0.12, B.w, B.h, 0.5, uv, null, back); // (its -z face, turned to the heading, is the sign)
      box(steel, 0, py, 0.12, B.w + 0.3, B.h + 0.3, 0.3, null, STEEL_DK);
      const n = Math.max(2, Math.round(B.w / 4) + 1);
      for (let j = 0; j < n; j++) {
        const px = -B.w / 2 + 0.3 + (j / (n - 1)) * (B.w - 0.6);
        for (const pz of [0.4, 2.0]) box(steel, px, (B.lift + 0.4) / 2, pz, 0.18, B.lift + 0.4, 0.18, null, STEEL);
        box(steel, px, B.lift * 0.5, 1.2, 0.08, 0.08, 1.7, null, STEEL);
      }
      for (const yy of [0.3, B.lift * 0.55]) for (const pz of [0.4, 2.0]) box(steel, 0, yy, pz, B.w - 0.4, 0.12, 0.12, null, STEEL);
      place(faces[0], f0, B.x, B.y, B.z, B.heading); place(steel, s0, B.x, B.y, B.z, B.heading);
    }
    // a blade sign: a thin tall panel, its two faces along the street, on two brackets back to the wall
    for (const L of data.blades || []) {
      const k = (L.seed * 5) % BLADE_COPY.length, u0 = (k % 12) / 12, v1 = 1 - Math.floor(k / 12) / 2;
      const uv = [u0 + 0.001, v1 - 0.5 + 0.004, u0 + 1 / 12 - 0.001, v1 - 0.004];
      const f0 = faces[1].p.length, s0 = steel.p.length;
      const D = dress(faces[1], L);
      if (D.lit) { const g = D.c[0]; this.lights.push({ x: L.x, y: L.y + 0.4, z: L.z, color: new THREE.Color(g === NIGHT_INK || g === CREAM ? D.c[1] : g).lerp(new THREE.Color(1, 0.9, 0.85), 0.3), k: 0.32 + 0.28 * D.lit, r: 12 }); } // (a tint on the paving, not paint: part white, as its letters are)
      // (one box printed on both faces: it used to be two boxes in the same place, one turned round, and the plain back
      // of each fought the other's print, so from some angles a blade showed as one flat colour)
      box(faces[1], 0, L.h / 2, 0, L.w, L.h, 0.16, uv, null, uv);
      for (const yy of [0.4, L.h - 0.4]) box(steel, L.w / 2 + 0.45, yy, 0, 0.9, 0.08, 0.08, null, STEEL); // (local +x: back toward the wall)
      place(faces[1], f0, L.x, L.y, L.z, L.heading); place(steel, s0, L.x, L.y, L.z, L.heading);
    }
    const sm = new THREE.Mesh(geo(steel), propMat);
    sm.castShadow = sm.receiveShadow = true;
    this.group.add(sm);
    faces.forEach((A, i) => { if (A.p.length) this.group.add(new THREE.Mesh(geo(A), this.mats[i])); });
    for (const m of this.group.children) { m.frustumCulled = false; }
  }
  update() {} // (its light by the hour is the material's: signLight.js)
}
