import * as THREE from 'three';
import { PAL, burst, inkText, speedLines } from './punkArt.js';

// COMIC HITS: the fight told the way a comic page tells it (docs/SHIBUYA_PUNK_PLAN.md, A5). Where a blow lands, a
// jagged burst pops and a katakana sound effect slams out beside it, leaning, then drifts up and fades; a heavy blow
// gets a ring of speed lines; a knockout a big burst and a bigger word. Sprites from one small atlas, pooled, drawn
// over the scene (no depth test) so the lettering always reads.
//
//   const fx = new ComicFx(group); fx.hit(pos, { big, col }); fx.ko(pos); fx.update(dt)

// atlas cells (256 x 256, 4 x 4): 0-9 the words, 10-12 bursts, 13 speed-line ring
const WORDS = [['ドン', PAL.yellow], ['バン', PAL.pink], ['ガッ', PAL.cyan], ['ズバッ', PAL.yellow], ['バキッ', PAL.orange], ['ゴッ', PAL.paper],
  ['ドドド', PAL.pink], ['ザシュ', PAL.cyan], ['KO!', PAL.yellow], ['ドカーン', PAL.orange]];
const HEAVY = [3, 4, 6, 9], LIGHT = [0, 1, 2, 5, 7], KO = [8, 9];
function atlas() {
  const c = document.createElement('canvas'); c.width = c.height = 1024;
  const g = c.getContext('2d');
  const cell = (i) => [(i % 4) * 256 + 128, Math.floor(i / 4) * 256 + 128];
  WORDS.forEach(([w, col], i) => {
    const [x, y] = cell(i), n = [...w].length;
    inkText(g, w, x, y, { size: Math.min(130, 230 / Math.max(1.6, n * 0.85)), fill: col, maxW: 236, rot: -0.12, skew: -0.18 });
  });
  [PAL.paper, PAL.yellow, PAL.pink].forEach((col, k) => { const [x, y] = cell(10 + k); burst(g, x, y, 58, 120, 13, { fill: col, seed: 7 + k * 5, line: 10, keyline: 0 }); });
  const [x, y] = cell(13);
  speedLines(g, x, y, 70, 126, 46, { col: PAL.paper, seed: 21, width: 0.03 });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const UV = (i) => [(i % 4) / 4, 1 - (Math.floor(i / 4) + 1) / 4];

export class ComicFx {
  constructor(parent, n = 14) {
    const tex = atlas();
    this.pool = Array.from({ length: n }, () => {
      const map = tex.clone(); // (its own offset; the image is shared)
      map.repeat.set(0.25, 0.25);
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false }));
      m.visible = false; m.renderOrder = 30;
      parent.add(m);
      return { m, t: 0, life: 0, size: 1, rise: 0, spin: 0, pop: 0.08, p0: new THREE.Vector3() };
    });
    this.k = 0;
  }
  spawn(cellI, pos, size, life, { rise = 0, spin = 0, rot = 0, pop = 0.08, col = null } = {}) {
    const s = this.pool[this.k++ % this.pool.length];
    const [u, v] = UV(cellI);
    s.m.material.map.offset.set(u, v);
    s.m.material.rotation = rot; s.m.material.color.set(col ?? 0xffffff); s.m.material.opacity = 1;
    s.p0.copy(pos); s.m.position.copy(pos);
    Object.assign(s, { t: 0, life, size, rise, spin, pop });
    s.m.scale.setScalar(0.01); s.m.visible = true;
    return s;
  }
  // a blow lands at pos (world): big for heavies, finishers, counters
  hit(pos, { big = false, col = null, side = Math.random() < 0.5 ? -1 : 1 } = {}) {
    const R = Math.random;
    this.spawn(10 + (big ? 1 : R() < 0.5 ? 0 : 2), pos, big ? 1.5 : 0.95, big ? 0.22 : 0.16, { rot: R() * 6, pop: 0.05, col });
    if (big) this.spawn(13, pos, 2.4, 0.3, { spin: 1.5, pop: 0.06 });
    // the word beside the hit, toward the camera's side, leaning against the swing
    const w = (big ? HEAVY : LIGHT)[Math.floor(R() * (big ? HEAVY : LIGHT).length)];
    const at = _v.copy(pos); at.y += 0.35 + R() * 0.3;
    this.spawn(w, at, big ? 1.5 : 1.0, big ? 0.75 : 0.55, { rise: 0.6, rot: side * (0.15 + R() * 0.2), pop: 0.07 });
  }
  ko(pos, col = null) {
    this.spawn(11, pos, 3.2, 0.4, { rot: Math.random() * 6, pop: 0.06, col });
    this.spawn(13, pos, 4.2, 0.45, { spin: 2, pop: 0.05 });
    this.spawn(KO[Math.floor(Math.random() * KO.length)], _v.copy(pos).setY(pos.y + 0.6), 2.4, 1.1, { rise: 0.4, rot: -0.12, pop: 0.09 });
  }
  update(dt) {
    for (const s of this.pool) {
      if (s.life <= 0) continue;
      s.t += dt;
      if (s.t >= s.life) { s.life = 0; s.m.visible = false; continue; }
      const k = s.t / s.life;
      // pop: overshoot to 1.25 then settle; the last third fades
      const p = Math.min(1, s.t / s.pop), sc = p < 1 ? p * 1.25 : 1.25 - 0.25 * Math.min(1, (s.t - s.pop) / 0.08);
      s.m.scale.setScalar(s.size * sc);
      s.m.position.copy(s.p0); s.m.position.y += s.rise * k;
      s.m.material.rotation += s.spin * dt;
      s.m.material.opacity = k < 0.66 ? 1 : 1 - (k - 0.66) / 0.34;
    }
  }
}
const _v = new THREE.Vector3();

