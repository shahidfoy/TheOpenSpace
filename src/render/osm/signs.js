import * as THREE from 'three';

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

// boards: 4 x 6 cells of 512 x 256; blades: 12 x 2 cells of 128 x 512 (both 2048 x 1536 / 1536 x 1024)
function boardAtlas() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 1536;
  const x = c.getContext('2d');
  BOARD_COPY.forEach(([big, small], i) => {
    const cx = (i % 4) * 512, cy = Math.floor(i / 4) * 256, bg = BG[(i * 5) % BG.length], fg = ink(bg), acc = BG[(i * 7 + 3) % BG.length];
    x.save(); x.beginPath(); x.rect(cx, cy, 512, 256); x.clip();
    x.fillStyle = bg; x.fillRect(cx, cy, 512, 256);
    if (i % 3 === 0) { x.fillStyle = acc; x.fillRect(cx, cy + 196, 512, 60); }            // a band along the foot
    else if (i % 3 === 1) { x.fillStyle = acc; x.beginPath(); x.arc(cx + 430, cy + 128, 96, 0, 6.283); x.fill(); } // a roundel
    x.fillStyle = fg; x.textBaseline = 'middle'; x.textAlign = 'left';
    const jp = /[^\x00-\x7f]/.test(big);
    x.font = `${jp ? '900' : 'italic 900'} ${jp ? 112 : 78}px ${jp ? JP_FONT : 'system-ui, sans-serif'}`;
    x.fillText(big, cx + 28, cy + 92, 440);
    x.font = `700 40px ${JP_FONT}`;
    x.fillStyle = i % 3 === 0 ? ink(acc) : fg;
    x.fillText(small, cx + 30, cy + (i % 3 === 0 ? 226 : 186), 440);
    x.restore();
  });
  return c;
}
function bladeAtlas() {
  const c = document.createElement('canvas'); c.width = 1536; c.height = 1024;
  const x = c.getContext('2d');
  BLADE_COPY.forEach((word, i) => {
    const cx = (i % 12) * 128, cy = Math.floor(i / 12) * 512, bg = BG[(i * 7 + 1) % BG.length], fg = ink(bg);
    x.fillStyle = bg; x.fillRect(cx, cy, 128, 512);
    x.strokeStyle = fg; x.lineWidth = 6; x.strokeRect(cx + 8, cy + 8, 112, 496);
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
    const ch = [...word], size = Math.min(96, 460 / ch.length);
    x.font = `900 ${size}px ${JP_FONT}`;
    ch.forEach((k, j) => x.fillText(k === 'ー' ? '｜' : k, cx + 64, cy + 256 + (j - (ch.length - 1) / 2) * size * 1.02));
  });
  return c;
}

// a box's 6 faces into arrays: centre (local), size, the y-rotation of its group; uvFront: [u0, v0, u1, v1] for the
// face toward local -z (the sign's face), or null; col: its colour (linear)
function box(A, cx, cy, cz, sx, sy, sz, uvFront, col) {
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
    const front = fi === 0 && uvFront, base = A.p.length / 3;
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
      const k = (B.seed * 7) % BOARD_COPY.length, u0 = (k % 4) / 4, v1 = 1 - Math.floor(k / 4) / 6, uv = [u0 + 0.002, v1 - 1 / 6 + 0.003, u0 + 0.25 - 0.002, v1 - 0.003];
      const f0 = faces[0].p.length, s0 = steel.p.length, py = B.lift + B.h / 2;
      box(faces[0], 0, py, 0, B.w, B.h, 0.25, uv, null); // (its -z face, turned to the heading, is the sign)
      box(steel, 0, py, 0.25, B.w + 0.3, B.h + 0.3, 0.2, null, STEEL_DK);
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
      box(faces[1], 0, L.h / 2, 0, L.w, L.h, 0.16, uv, null);
      const f1 = faces[1].p.length;
      box(faces[1], 0, L.h / 2, 0, L.w, L.h, 0.16, uv, null);
      place(faces[1], f1, 0, 0, 0, 180); // (the back face shows it too)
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
    const k = 0.78 + night * 0.7;
    for (const m of this.mats) m.color.setScalar(k);
  }
}
