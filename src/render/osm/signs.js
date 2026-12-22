import * as THREE from 'three';
import { PAL, halftone, speedLines, dashLines, burst, inkText, inkTextV } from '../art/punkArt.js';

// SHIBUYA'S SIGNS, DRAWN: rooftop billboards on steel trusses and the vertical blade signs down the street fronts
// (placed by scripts/plateau/signage.mjs on the real buildings). The artwork is the game's own: the shop words every
// Japanese street carries (karaoke, izakaya, ramen, dentist...) and made-up names, no real brands or adverts. Both
// atlases are drawn once on a canvas; the signs glow at night.
const JP_FONT = "'Hiragino Sans', 'Yu Gothic', 'Meiryo', 'Noto Sans JP', 'Noto Sans CJK JP', sans-serif";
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
const BG = ['#e8312f', '#ffd500', '#1b4fd6', '#ffffff', '#111111', '#13a86b', '#ff7a00', '#7b2cf0', '#ff3d8b', '#00b3d6', '#f2efe6', '#0d2a5c'];
const ink = (bg) => (['#ffd500', '#ffffff', '#f2efe6', '#00b3d6'].includes(bg) ? '#111111' : '#ffffff');

// boards: 4 x 6 cells of 512 x 256; blades: 12 x 2 cells of 128 x 512 (both 2048 x 1536 / 1536 x 1024). Drawn in the
// street's punk comic style (src/render/art/punkArt.js): flat spot colours, an ink frame with a paper keyline, slanted
// outlined lettering, halftone and speed lines, a burst for the small print
function boardAtlas() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 1536;
  const x = c.getContext('2d');
  BOARD_COPY.forEach(([big, small], i) => {
    const cx = (i % 4) * 512, cy = Math.floor(i / 4) * 256, bg = BG[(i * 5) % BG.length], fg = ink(bg), acc = BG[(i * 7 + 3) % BG.length];
    const t = i % 4, jp = /[^\x00-\x7f]/.test(big);
    x.save(); x.beginPath(); x.rect(cx, cy, 512, 256); x.clip();
    x.fillStyle = bg; x.fillRect(cx, cy, 512, 256);
    if (t === 0) { halftone(x, cx, cy, 512, 256, { col: acc, cell: 14, from: 0.05, to: 0.42, dir: 0.3 }); }
    else if (t === 1) { speedLines(x, cx + 40, cy + 128, 60, 600, 46, { col: acc, seed: i + 1, width: 0.025 }); }
    else if (t === 2) { x.fillStyle = acc; x.beginPath(); x.moveTo(cx + 300, cy); x.lineTo(cx + 512, cy); x.lineTo(cx + 512, cy + 256); x.lineTo(cx + 230, cy + 256); x.closePath(); x.fill(); }
    else { dashLines(x, cx, cy, 512, 256, 26, { col: acc, seed: i + 7 }); }
    // the big word, outlined and leaning; the small print in a burst (or on an ink band)
    inkText(x, big, cx + 250, cy + 100, { size: jp ? 104 : 84, fill: fg === '#111111' ? PAL.paper : bg === '#111111' ? acc : PAL.paper, maxW: 440, rot: -0.06, skew: jp ? -0.12 : -0.22 });
    if (t === 1 || t === 2) {
      burst(x, cx + 420, cy + 196, 44, 70, 11, { fill: acc === bg ? PAL.yellow : acc, seed: i + 3, line: 5, squash: 0.7, keyline: 3 });
      inkText(x, '!!', cx + 420, cy + 196, { size: 54, fill: PAL.paper, keyline: false, line: 7 });
      x.fillStyle = fg; x.font = `800 30px ${JP_FONT}`; x.textAlign = 'left'; x.fillText(small, cx + 28, cy + 206, 300);
    } else {
      x.fillStyle = PAL.ink; x.save(); x.translate(cx, cy + 196); x.transform(1, -0.04, 0, 1, 0, 0); x.fillRect(-10, -6, 540, 64); x.restore();
      x.fillStyle = PAL.paper; x.font = `800 36px ${JP_FONT}`; x.textAlign = 'left'; x.textBaseline = 'middle';
      x.fillText(small, cx + 28, cy + 222, 456);
    }
    x.lineWidth = 12; x.strokeStyle = PAL.ink; x.strokeRect(cx + 6, cy + 6, 500, 244);
    x.lineWidth = 4; x.strokeStyle = PAL.paper; x.strokeRect(cx + 15, cy + 15, 482, 226);
    x.restore();
  });
  return c;
}
function bladeAtlas() {
  const c = document.createElement('canvas'); c.width = 1536; c.height = 1024;
  const x = c.getContext('2d');
  BLADE_COPY.forEach((word, i) => {
    const cx = (i % 12) * 128, cy = Math.floor(i / 12) * 512, bg = BG[(i * 7 + 1) % BG.length], acc = BG[(i * 5 + 4) % BG.length];
    x.save(); x.beginPath(); x.rect(cx, cy, 128, 512); x.clip();
    x.fillStyle = bg; x.fillRect(cx, cy, 128, 512);
    halftone(x, cx, cy + 300, 128, 212, { col: acc === bg ? PAL.ink : acc, cell: 10, from: 0.02, to: 0.45, dir: 1.57 });
    // a cap of hazard stripes or a burst at the top
    if (i % 2) { x.save(); x.beginPath(); x.rect(cx, cy, 128, 44); x.clip(); for (let k = -4; k < 8; k++) { x.fillStyle = k % 2 ? acc : PAL.ink; x.beginPath(); x.moveTo(cx + k * 24, cy); x.lineTo(cx + k * 24 + 12, cy); x.lineTo(cx + k * 24 + 56, cy + 44); x.lineTo(cx + k * 24 + 44, cy + 44); x.fill(); } x.restore(); }
    else burst(x, cx + 64, cy + 30, 16, 30, 9, { fill: acc, seed: i + 2, line: 3 });
    const ch = [...word], size = Math.min(86, 400 / ch.length);
    inkTextV(x, word, cx + 64, cy + 270, { size, fill: PAL.paper, line: Math.max(5, size * 0.15) });
    x.lineWidth = 10; x.strokeStyle = PAL.ink; x.strokeRect(cx + 5, cy + 5, 118, 502);
    x.lineWidth = 3; x.strokeStyle = PAL.paper; x.strokeRect(cx + 13, cy + 13, 102, 486);
    x.restore();
  });
  return c;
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
    for (const t of [bt, lt]) { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; }
    this.mats = [bt, lt].map((map) => new THREE.MeshBasicMaterial({ map, toneMapped: false, fog: true }));
    const steel = { p: [], n: [], c: [], i: [] }, faces = [{ p: [], n: [], uv: [], i: [] }, { p: [], n: [], uv: [], i: [] }];
    // a billboard: the panel (its face toward the street: local -z... the sign's heading), a frame round it, and
    // the truss under it: posts at the front and back, a cross brace between each pair
    for (const B of data.boards || []) {
      const cell = (k) => { const u0 = (k % 4) / 4, v1 = 1 - Math.floor(k / 4) / 6; return [u0 + 0.002, v1 - 1 / 6 + 0.003, u0 + 0.25 - 0.002, v1 - 0.003]; };
      const k = (B.seed * 7) % BOARD_COPY.length, uv = cell(k), back = cell((k + 5) % BOARD_COPY.length); // (another on its back: a bare grey board from behind read as unfinished)
      const f0 = faces[0].p.length, s0 = steel.p.length, py = B.lift + B.h / 2;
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
  // lit at night, printed by day (a touch darker than the sky-lit walls round them)
  update(hour) {
    const night = hour < 5.5 || hour > 18.5 ? 1 : hour < 6.5 ? 6.5 - hour : hour > 17.5 ? hour - 17.5 : 0;
    const k = 0.78 - night * 0.08; // (the bloom opens up after dark: any brighter and it washes the lettering out to white)
    for (const m of this.mats) m.color.setScalar(k);
  }
}
