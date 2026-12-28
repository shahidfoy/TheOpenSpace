import * as THREE from 'three';
import { NEON_MAX, NEON_U } from './shading/neon.js';
import { blockColours } from './signs.js';
import { LIGHTS_109 } from './tower109.js';
import { arcadeLights } from '../arcade/front.js';

// THE LIGHTS NEAR YOU AFTER DARK, for shading/neon.js (the street) and the character light (chars/charLight.js): a short
// list, each { x, y, z (scene), color, k (strength), r (reach, m) }. They come from what really stands there: the lit
// signs, the shops' fronts (their awnings, lanterns, menu cases, standing signs and drinks machines), the lamps, the big
// screens (in the colour of the picture they are showing) and the nearest cars' headlights. Chosen again every 0.6 s; a
// light that joins or leaves is eased, so nothing jumps as you walk. By day the whole of it is one comparison.
const SHOP = '#ffb05e', LANTERN = '#ff7a42', COOL = '#cfe4ff', LAMP = '#ffc98f', HEAD = '#fff0d2', ARCADE = '#ff6fb0';
// the shop pieces that give light: type (osmWorker.js IT) → colour ('lead': the block's own), strength, height, and how
// far out of the wall the light hangs
const GIVES = {
  19: [SHOP, 0.5, 2.3, 1.1], 20: [SHOP, 0.45, 2.3, 1], 21: [SHOP, 0.45, 2, 0.8], 34: [SHOP, 0.4, 2.4, 0.8], 23: [SHOP, 0.3, 1.3, 0.5],
  25: [LANTERN, 0.5, 2.2, 0.6], 24: ['lead', 0.3, 1.2, 0.3], 5: [COOL, 0.5, 1.3, 0.9], 36: [COOL, 0.5, 1.3, 0.9],
};
const CELL = 10, NEAR = 42; // (m: pieces nearer one another than this are one light; how far off a light still counts)
const _c = new THREE.Color(), _v = new THREE.Vector3(), _f = new THREE.Vector3();

// a shop row's pieces gathered into one light every ten metres, reaching less than that: islands of light with the blue
// night between them (closer together they ran into one brown wash the whole length of the street). items: [type, x, z, rot, y, seed]…
// fronts: points before every lit shopfront of a map tile, x, z… (osmWorker.js), whose goods are the light: warm mostly, now and
// then an arcade's pink or a chemist's blue-white
function shopLights(items, lead, fronts = []) {
  const cells = new Map(), out = [];
  for (let i = 0; i + 1 < fronts.length; i += 2) {
    const x = fronts[i], z = fronts[i + 1], a = Math.floor(x / CELL), b = Math.floor(z / CELL), key = `${a},${b}`;
    let C = cells.get(key);
    if (!C) cells.set(key, (C = { x: 0, y: 0, z: 0, r: 0, g: 0, b: 0, w: 0 }));
    const h = Math.abs(Math.sin(a * 12.9898 + b * 78.233) * 43758.5453) % 1;
    _c.set(h < 0.7 ? SHOP : h < 0.86 ? ARCADE : COOL);
    C.x += x; C.z += z; C.y += 1.8; C.r += _c.r; C.g += _c.g; C.b += _c.b; C.w += 1;
  }
  for (let i = 0; i + 5 < items.length; i += 6) {
    const G = GIVES[items[i]];
    if (!G) continue;
    const x = items[i + 1] + Math.sin(items[i + 3]) * G[3], z = items[i + 2] + Math.cos(items[i + 3]) * G[3];
    const key = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
    let C = cells.get(key);
    if (!C) cells.set(key, (C = { x: 0, y: 0, z: 0, r: 0, g: 0, b: 0, w: 0 }));
    _c.set(G[0] === 'lead' ? (lead ? lead(x, z, items[i + 5]) : SHOP) : G[0]);
    const w = G[1];
    C.x += x * w; C.z += z * w; C.y += (items[i + 4] + G[2]) * w; C.r += _c.r * w; C.g += _c.g * w; C.b += _c.b * w; C.w += w;
  }
  for (const C of cells.values()) out.push({ x: C.x / C.w, y: C.y / C.w, z: C.z / C.w, color: new THREE.Color(C.r / C.w, C.g / C.w, C.b / C.w), k: Math.min(0.55, 0.16 + C.w * (fronts.length ? 0.32 : 0.18)), r: fronts.length ? 9 : 7.5 });
  return out;
}

export class NightLights {
  constructor(view) {
    this.view = view;
    this.list = [];                 // what burns now, for others to read
    this.slots = Array.from({ length: NEON_MAX }, () => ({ src: null, want: 0, on: 0, x: 0, y: 0, z: 0, color: new THREE.Color(), k: 0, r: 1 }));
    this.t = 0;
    this.byTile = new WeakMap();    // (each map tile's shop lights, in the tile's own metres)
  }

  // the lights of the surveyed square, in its own metres
  square(z) {
    if (z.neon && z.neonOf === z.signs) return z.neon;
    const L = [...(z.signs?.lights || [])], M = z.meta;
    if (M?.shops?.length) L.push(...shopLights(M.shops, (x, s, seed) => { const b = blockColours(x, s); return seed < 0.65 ? b[0] : b[2]; }));
    for (const [x, y, s] of M?.lights || []) L.push({ x, y: y + 4.4, z: s, color: new THREE.Color(LAMP), k: 0.42, r: 10 });
    if (z.hero?.lights) L.push(...z.hero.lights); // (what the dressed streets' own pieces give: heroStretch.js)
    if (z.Z.id === 'shibuya') L.push(...LIGHTS_109, ...arcadeLights((x, s) => this.view.osm.plateau.field(z, x, s)));
    z.neonOf = z.signs;
    return (z.neon = L);
  }

  gather(focus, ahead, phone) {
    const near = [], push = (src, x, y, z, zone = null) => {
      const d = Math.hypot(x - ahead.x, z - ahead.z);
      if (d < NEAR + src.r) near.push({ src, x, y, z, zone, d: Math.max(0, d - (src.r - 10)) / (0.5 + src.k) }); // (a far-reaching light is as near as its reach makes it)
    };
    const P = this.view.osm.plateau;
    for (const z of P?.zones || []) {
      if (z.state !== 'ready' || !z.group?.visible) continue;
      const g = z.group.position;
      for (const s of this.square(z)) push(s, s.x + g.x, s.y + g.y, s.z + g.z, z);
      // the big screens: hung high, so their light is let down to where it falls. (The nearest three: all five at
      // once mix to a brown nobody is showing)
      const shown = (z.meta?.screens || []).map((S, i) => ({ S, i, d: Math.hypot(S.pos[0] + g.x - ahead.x, S.pos[2] + g.z - ahead.z) })).sort((a, b) => a.d - b.d).slice(0, 3);
      shown.forEach(({ S, i }) => {
        const feed = P.feeds.find((f) => f.mesh === z.screens?.[i]);
        if (!feed) return;
        const sp = feed.mesh.geometry.boundingSphere || (feed.mesh.geometry.computeBoundingSphere(), feed.mesh.geometry.boundingSphere);
        feed.light ||= { color: feed.glow, k: 0.8, r: 38 };
        push(feed.light, sp.center.x + S.n[0] * 9 + g.x, Math.min(sp.center.y, z.meta.crossing[1] + 10) + g.y, sp.center.z + S.n[2] * 9 + g.z, z);
      });
    }
    // the map's own shops, in every city, and the lamps past the four that are real lights (earthView.lampLights)
    for (const t of this.view.osm.tiles?.values() || []) {
      const it = t.data?.rd?.items, M = t.mesh;
      if (!it || !M || !t.props) continue;
      const F = t.data.b?.fronts || null;
      let L = this.byTile.get(it);
      if (!L || L.of !== F) { this.byTile.set(it, (L = shopLights(it, null, F || []))); L.of = F; }
      const c = Math.cos(M.rotation.y), s = Math.sin(M.rotation.y);
      for (const q of L) {
        const x = q.x * c + q.z * s + M.position.x, z = -q.x * s + q.z * c + M.position.z;
        if (Math.abs(x - ahead.x) + Math.abs(z - ahead.z) < NEAR * 1.6) push(q, x, NaN, z);
      }
    }
    this.view.osm.cities?.lightsNear(ahead, NEAR * 1.3, push); // (what is lit in a hand-set street: cityStretch.js)
    (this.view.lampNear || []).forEach((n, i) => { if (i > 3) push((n.src ||= { color: new THREE.Color(LAMP), k: 0.6, r: 11, id: n }), n.x, n.y + n.h - 1.5, n.z); });
    // two cars' headlights at most: a faint light ahead of each, for the people and walls it passes (the pool on
    // the road is drive/carGlow.js)
    const cars = (this.view.life?.cars || []).filter((c) => c.live && c.group?.visible).map((c) => ({ c, d: Math.hypot(c.group.position.x - focus.x, c.group.position.z - focus.z) })).filter((q) => q.d < 30).sort((a, b) => a.d - b.d).slice(0, phone ? 0 : 2);
    for (const { c } of cars) { c.neon ||= { color: new THREE.Color(HEAD), k: 0.18, r: 8, car: c }; push(c.neon, c.group.position.x, c.group.position.y + 0.8, c.group.position.z); }
    near.sort((a, b) => a.d - b.d);
    return near;
  }

  update(dt, night) { // called every frame from earthView, in the streets
    const U = NEON_U, on = THREE.MathUtils.smoothstep(night, 0.35, 0.9);
    if (on <= 0) { if (U.uNeonN.value) { U.uNeonN.value = 0; this.list.length = 0; for (const s of this.slots) { s.src = null; s.on = 0; } } this.t = 0; return; }
    const q = this.view.app?.quality, phone = q === 'mobile' || q === 'low', max = phone ? 4 : q === 'ultra' ? NEON_MAX : 8;
    if ((this.t -= dt) <= 0) {
      this.t = 0.6;
      const V = this.view, focus = V.walk?.active ? V.walk.pos : V.drive?.active ? V.drive.car.pos : V.ride?.active ? V.ride.eye : V.camera.position;
      V.camera.getWorldDirection(_f); _f.y = 0; _f.normalize();
      const near = this.gather(focus, _v.copy(focus).addScaledVector(_f, 7), phone).slice(0, max); // (what is ahead of you is what you see lit)
      const keep = new Map(near.map((n) => [n.src, n]));
      for (const s of this.slots) { const n = keep.get(s.src); s.want = n ? 1 : 0; if (n) { this.put(s, n); keep.delete(s.src); } }
      this.wait = [...keep.values()];
    }
    // a slot whose light has faded out takes the next one waiting
    const ease = Math.min(1, dt * 3.5);
    this.list.length = 0;
    for (const s of this.slots) {
      s.on += (s.want - s.on) * ease;
      if (!s.want && s.on < 0.02) { s.src = null; s.on = 0; if (this.wait?.length) { const n = this.wait.shift(); s.src = n.src; s.want = 1; this.put(s, n); } }
      if (!s.src || s.on < 0.01) continue;
      const car = s.src.car;
      if (car) { const p = car.group.position, a = car.yaw || 0, f = (car.len || 4.4) / 2 + 2.4; s.x = p.x + Math.sin(a) * f; s.y = p.y + 0.8; s.z = p.z - Math.cos(a) * f; if (!car.live) s.want = 0; }
      else if (s.zone) { const g = s.zone.group.position; s.x = s.lx + g.x; s.y = s.ly + g.y; s.z = s.lz + g.z; } // (the world's origin moves under you)
      s.color.copy(s.src.color); s.r = s.src.r; s.k = s.src.k * s.on * on;
      const i = this.list.length;
      this.list.push(s);
      U.uNeonP.value[i].set(s.x, s.y, s.z, 1 / (s.r * s.r));
      U.uNeonC.value[i].set(s.color.r, s.color.g, s.color.b).multiplyScalar(s.k * GAIN);
    }
    U.uNeonN.value = this.list.length;
    U.uNeonG.value = phone ? 1 : 0;
  }
  put(s, n) {
    s.zone = n.zone;
    s.x = n.x; s.z = n.z; s.y = Number.isNaN(n.y) ? this.view.groundAtXZ(n.x, n.z) + 2 : n.y;
    if (n.zone) { const g = n.zone.group.position; s.lx = s.x - g.x; s.ly = s.y - g.y; s.lz = s.z - g.z; }
  }
}
// (how much of it the street takes: the character light reads k as it is)
const GAIN = 0.9;
