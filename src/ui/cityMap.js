// THE STREET MAP, ALL OF IT: what MAP opens while you are down in a city. The corner map's own print (minimap.js), as large as the
// screen and north up: every street and building there is round you, its water and its railways, the stations, landmarks, arcades
// and your homes by name. Drag and zoom it; pick a place, or any point of a street, and be shown the way there (render/osm/gps.js).
//
//   map.open() / map.close()      over the street menu: the city stands still behind it
//   map.key(e)                    its keys, from hud.menuKeys      map.pad(g, dt, a, back)   the gamepad, from pauseMenu.pad
//
// The ground is drawn on a sheet somewhat larger than the screen, which is slid about under the finger and drawn afresh when it has
// been let go; the pins and names go over it every time.
import { INK, INK2, PAPER, ORANGE } from './motion.js';
import { icon } from './icons.js';
import { leanPin, youMark, stationsRound, landmarksRound } from './minimap.js';
import { declutter } from './navGeo.js';
import { WM } from '../render/osm/waterMask.js';
import { haptic } from '../telegram.js';
import { isTouch } from './tutorial.js';
import './cityMap.css';

const WATER = '#4b5a68', LANE = '#a39d93', NEAR = 2.6, START = 0.62; // (px per m: as close as it goes, and as it opens)
const SPARE = 0.35; // the sheet goes this much of the screen over every edge of it
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const farOf = (d) => (d >= 1000 ? `${(d / 1000).toFixed(1)} km` : `${Math.round(d / 10) * 10} m`);
// a place's name in letters you can read, its own after it
const two = (o) => (o.en && o.en !== o.name ? { name: o.en, jp: o.name } : { name: o.name, jp: '' });

export class CityMap {
  constructor(hud, { esc }) {
    Object.assign(this, { hud, app: hud.app, esc, active: false, held: new Map(), cols: [] });
    const el = (this.el = document.createElement('div')); el.className = 'cm'; el.hidden = true;
    el.innerHTML = `<canvas class="cm-map"></canvas>
      <header class="cm-head"><h2></h2><p></p></header>
      <nav class="cm-list" aria-label="Places"></nav>
      <div class="cm-tools"><button data-m="in" aria-label="Closer">+</button><button data-m="out" aria-label="Further out">−</button><button data-m="me" aria-label="Back to where you are">${icon('chev')}</button></div>
      <section class="cm-card" hidden></section>
      <button class="cm-x" data-m="back" aria-label="Back to the menu">${icon('x')}</button>
      <div class="cm-keys"></div><small class="cm-by">© OpenStreetMap contributors</small>`;
    hud.root.appendChild(el);
    this.$ = (q) => el.querySelector(q);
    this.cv = this.$('canvas'); this.g = this.cv.getContext('2d'); this.sheet = document.createElement('canvas');
    el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; e.stopPropagation(); haptic('light'); this.press(b); });
    const C = this.cv;
    C.addEventListener('pointerdown', (e) => { C.setPointerCapture(e.pointerId); this.held.set(e.pointerId, [e.clientX, e.clientY]); this.moved = this.held.size > 1 ? 99 : 0; });
    C.addEventListener('pointermove', (e) => this.drag(e));
    const up = (e) => { if (!this.held.delete(e.pointerId)) return; if (!this.held.size) { if (this.moved < 7 && e.type === 'pointerup') this.tap(...this.at(e.clientX, e.clientY)); else this.fresh(); } };
    C.addEventListener('pointerup', up); C.addEventListener('pointercancel', up);
    C.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom(Math.exp(-clamp(e.deltaY, -240, 240) * 0.0022), ...this.at(e.clientX, e.clientY)); }, { passive: false });
    addEventListener('resize', () => this.active && this.size());
  }

  // ---------------- open and close
  open() {
    if (this.active) return;
    const ev = (this.ev = this.app.earthView), W = ev.info;
    this.active = true; this.pick = null; this.held.clear(); this.el.hidden = false;
    this.me = ev.drive.active ? ev.drive.car.pos : ev.walk.active ? ev.walk.pos : ev.air.active ? ev.air.pos : ev.pos;
    const d = ev.camera.getWorldDirection(ev.camera.position.clone()); this.head = Math.atan2(d.x, -d.z);
    this.gather(ev);
    this.box = null;
    for (const t of ev.osm.tiles.values()) if (t.mesh && t.box) { const q = (t.box[1] - t.box[0]) / 6, B = this.box ||= [1e9, -1e9, 1e9, -1e9]; B[0] = Math.min(B[0], t.box[0] + q); B[1] = Math.max(B[1], t.box[1] - q); B[2] = Math.min(B[2], t.box[2] + q); B[3] = Math.max(B[3], t.box[3] - q); }
    this.box ||= [this.me.x - 500, this.me.x + 500, this.me.z - 500, this.me.z + 500];
    const D = this.hud.placeNow || this.hud.cityOf(W); this.$('h2').textContent = D?.name || 'STREET MAP';
    this.$('.cm-head p').textContent = [D?.jp, ev.gps?.target ? `Route to ${ev.gps.target.name}` : ''].filter(Boolean).join(' · ');
    this.$('.cm-keys').innerHTML = isTouch() ? '' : '<span><kbd>drag</kbd>move</span><span><kbd>wheel</kbd>zoom</span><span><kbd>click</kbd>pick a place</span><span><kbd>ESC</kbd>back</span>';
    this.lines(); this.card();
    this.x = this.me.x; this.z = this.me.z; this.k = START; this.size();
    if (!isTouch()) this.$('.cm-list button')?.focus({ preventScroll: true });
  }
  close() { if (!this.active) return; this.active = false; this.el.hidden = true; clearTimeout(this.later); this.sheet.width = this.sheet.height = this.cv.width = this.cv.height = 1; this.spots = this.shops = []; }

  // everything with a name, nearest first
  gather(ev) {
    const me = this.me, far = (x, z) => Math.hypot(x - me.x, z - me.z), L = [], add = (o) => L.push({ ...o, d: far(o.x, o.z) });
    for (const o of stationsRound(ev, me)) add({ ...two(o), x: o.x, z: o.z, g: 'train', kind: 'Station', rank: 2 });
    for (const o of landmarksRound(ev, me, 1e9)) add({ name: o.name, x: o.x, z: o.z, g: o.g, kind: o.g === 'pad' ? 'Arcade' : 'Landmark', rank: 1 });
    for (const h of ev.career?.homes() || []) if (h.d < 6000) add({ name: 'Safehouse', jp: h.name, x: h.x, z: h.z, g: 'home', kind: 'Home', rank: 0 });
    for (const c of ev.fight?.markers() || []) if (!c.job) add({ name: 'Street crew', x: c.x, z: c.z, g: 'fist', kind: 'Trouble', rank: 4, dark: true });
    this.spots = L.sort((a, b) => a.d - b.d);
    this.shops = (ev.gps?.places(me.x, me.z, 4000) || []).map((p) => ({ name: p.name, x: p.x, z: p.z, d: p.d, kind: (p.cls || 'shop').replace(/_/g, ' '), shop: true }));
  }
  // the list at the side: what one would go to
  lines() {
    const near = this.spots.filter((s) => s.kind !== 'Trouble'), L = (this.rows = [...near.filter((s) => s.rank < 2).slice(0, 9), ...near.filter((s) => s.rank === 2).slice(0, 7)].sort((a, b) => a.d - b.d));
    this.$('.cm-list').innerHTML = L.map((s, i) => `<button data-i="${i}">${icon(s.g)}<span><b>${this.esc(s.name)}</b><small>${farOf(s.d)}</small></span></button>`).join('');
  }

  // ---------------- the sheet: water, buildings, railways, streets
  size() {
    const dpr = (this.dpr = Math.min(2, devicePixelRatio || 1)), w = this.el.clientWidth, h = this.el.clientHeight; if (!w || !h) return;
    this.w = w; this.h = h; this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
    const B = this.box; this.far = clamp(Math.min(w / (B[1] - B[0]), h / (B[3] - B[2])), 0.06, START); // (as far out as there is a city to see)
    this.keep(); this.ground(); this.draw();
  }
  keep() { const B = this.box; this.k = clamp(this.k, this.far, NEAR); this.x = clamp(this.x, B[0], B[1]); this.z = clamp(this.z, B[2], B[3]); }
  fresh() { clearTimeout(this.later); this.later = setTimeout(() => { if (this.active) { this.ground(); this.draw(); } }, 60); }

  ground() {
    const { ev, dpr } = this, M = this.sheet, k = this.k * dpr, W = Math.round(this.w * dpr * (1 + 2 * SPARE)), H = Math.round(this.h * dpr * (1 + 2 * SPARE));
    if (M.width !== W || M.height !== H) { M.width = W; M.height = H; }
    this.on = { x: this.x, z: this.z, k: this.k };
    const g = M.getContext('2d'), X = (x) => W / 2 + (x - this.x) * k, Y = (z) => H / 2 + (z - this.z) * k, hx = W / 2 / k, hz = H / 2 / k;
    const trace = (P) => { for (let i = 0; i < P.length; i += 2) i ? g.lineTo(X(P[i]), Y(P[i + 1])) : g.moveTo(X(P[i]), Y(P[i + 1])); };
    const inIt = (P) => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let i = 0; i < P.length; i += 2) { a = Math.min(a, P[i]); b = Math.max(b, P[i]); c = Math.min(c, P[i + 1]); d = Math.max(d, P[i + 1]); } return b > this.x - hx && a < this.x + hx && d > this.z - hz && c < this.z + hz; };
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = INK2; g.fillRect(0, 0, W, H);
    const tiles = [...ev.osm.tiles.values()].filter((t) => t.mesh && t.box && t.box[1] > this.x - hx && t.box[0] < this.x + hx && t.box[3] > this.z - hz && t.box[2] < this.z + hz);
    // the water, from each tile's own mask of it
    for (const t of tiles) {
      const w = this.wet(t); if (!w) continue;
      const m = t.mesh, c = Math.cos(m.rotation.y), s = Math.sin(m.rotation.y), q = (t.S || ev.osm.tileSize(t.y)) / WM * k;
      g.setTransform(c * q, -s * q, s * q, c * q, X(m.position.x), Y(m.position.z)); g.imageSmoothingEnabled = true; g.drawImage(w, 0, 0);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    // buildings: flat ink blocks, a few hundred to a path (all of them in one took the canvas four seconds in Shibuya: it
    // sorts every edge against every other). From far out they would be a haze: the streets alone say more
    if (this.k > 0.16) {
      g.fillStyle = INK; g.beginPath(); let n = 0;
      for (const b of ev.osm.collidersNear(this.x, this.z, Math.hypot(hx, hz), this.cols)) if (!b.green && b.max.x > this.x - hx && b.min.x < this.x + hx && b.max.z > this.z - hz && b.min.z < this.z + hz) { trace(b.poly); g.closePath(); if (++n % 200 === 0) { g.fill(); g.beginPath(); } }
      g.fill();
    }
    g.lineCap = 'round'; g.lineJoin = 'round';
    // footpaths, once one is close; the streets at their real widths, back lanes a step greyer; the railways over them
    if (this.k > 0.9) { g.strokeStyle = '#6d6771'; g.lineWidth = Math.max(dpr, 1.6 * k); g.beginPath(); for (const t of tiles) for (const p of t.paths || []) if (inIt(p.pts)) trace(p.pts); g.stroke(); }
    const roads = ev.osm.roads(1.5).filter((q) => !q.tunnel && inIt(q.pts));
    for (const big of [false, true]) {
      g.strokeStyle = big ? PAPER : LANE; const byW = new Map();
      for (const q of roads) if (q.hw >= 2.5 === big) { const w = Math.max((big ? 1.1 : 0.6) * dpr, q.hw * (big ? 1.7 : 1.5) * k).toFixed(1); (byW.get(w) || byW.set(w, []).get(w)).push(q.pts); }
      for (const [w, L] of byW) { g.lineWidth = +w; g.beginPath(); for (const P of L) trace(P); g.stroke(); }
    }
    g.beginPath();
    for (const t of tiles) {
      const m = t.mesh, c = Math.cos(m.rotation.y), s = Math.sin(m.rotation.y);
      for (const L of t.data?.rd?.lines || []) if (L.cls === 'rail' && !L.dead) { const P = new Float32Array(L.pts.length); for (let i = 0; i < P.length; i += 2) { P[i] = L.pts[i] * c + L.pts[i + 1] * s + m.position.x; P[i + 1] = -L.pts[i] * s + L.pts[i + 1] * c + m.position.z; } if (inIt(P)) trace(P); }
    }
    g.lineCap = 'butt'; g.strokeStyle = INK; g.lineWidth = clamp(3 * k, 2.6 * dpr, 5 * dpr); g.stroke();
    g.strokeStyle = PAPER; g.lineWidth = clamp(1.4 * k, 1.1 * dpr, 2.6 * dpr); g.setLineDash([7 * dpr, 6 * dpr]); g.stroke(); g.setLineDash([]);
  }
  // a tile's water as a picture, one dot a cell
  wet(t) {
    const M = t.data?.water; if (!M) return null; const K = (this.wets ||= new WeakMap()); if (K.has(M)) return K.get(M);
    let any = false; const c = document.createElement('canvas'); c.width = c.height = WM; const g = c.getContext('2d'), I = g.createImageData(WM, WM), n = [1, 3, 5].map((i) => parseInt(WATER.slice(i, i + 2), 16));
    for (let i = 0; i < WM * WM; i++) if (M[i * 4] > 90) { any = true; I.data.set([...n, Math.min(255, (M[i * 4] - 90) * 4)], i * 4); }
    if (any) g.putImageData(I, 0, 0); const r = any ? c : null; K.set(M, r); return r;
  }

  // ---------------- and what goes over it
  xy(x, z) { return [this.w / 2 + (x - this.x) * this.k, this.h / 2 + (z - this.z) * this.k]; }
  draw() {
    if (!this.active || !this.w) return;
    const { g, dpr, ev, sheet: M, on } = this, r = this.k / on.k; this.hits = [];
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = INK2; g.fillRect(0, 0, this.cv.width, this.cv.height);
    const [ox, oy] = this.xy(on.x, on.z); g.drawImage(M, ox * dpr - M.width * r / 2, oy * dpr - M.height * r / 2, M.width * r, M.height * r);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    // the way you are sent
    const P = ev.gps?.path; if (P) { g.lineJoin = g.lineCap = 'round'; g.beginPath(); for (let i = 0; i < P.length; i += 2) { const [x, y] = this.xy(P[i], P[i + 1]); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.strokeStyle = INK; g.lineWidth = 9; g.stroke(); g.strokeStyle = ORANGE; g.lineWidth = 5; g.stroke(); }
    // the pins: the picked one last and in orange, those that would lie on another left out
    const seen = (x, y) => x > -40 && y > -40 && x < this.w + 40 && y < this.h + 40, names = [];
    const close = this.k > 1.15, all = close ? [...this.spots, ...this.shops] : this.spots, put = [];
    for (const s of [...all].sort((a, b) => (a.shop ? 9 : a.rank) - (b.shop ? 9 : b.rank) || a.d - b.d)) {
      if (s === this.pick) continue; const [x, y] = this.xy(s.x, s.z); if (!seen(x, y) || put.some((q) => Math.abs(q.x - x) < (s.shop ? 60 : 19) && Math.abs(q.y - y) < (s.shop ? 20 : 19))) continue;
      put.push({ s, x, y }); if (put.length > 220) break;
    }
    for (const { s, x, y } of [...put].reverse()) {
      if (s.shop) { g.beginPath(); g.arc(x, y, 3.4, 0, 7); g.fillStyle = ORANGE; g.fill(); g.lineWidth = 1.6; g.strokeStyle = INK; g.stroke(); } else leanPin(g, x, y, s.g, s.dark ? INK : PAPER, s.dark ? PAPER : INK, 10, 1);
      this.hits.push({ s, x, y });
    }
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    const font = (s) => `700 ${s.shop ? 11.5 : 13.5}px 'Chakra Petch', 'Hiragino Sans', 'Yu Gothic UI', 'Noto Sans JP', sans-serif`;
    const word = (s, x, y, col = PAPER) => { g.font = font(s); g.lineWidth = 4; g.lineJoin = 'round'; g.strokeStyle = INK; g.strokeText(s.name, x, y); g.fillStyle = col; g.fillText(s.name, x, y); };
    for (const { s, x, y } of put) if (s.shop || this.k > 0.3 || s.rank < 3) { g.font = font(s); names.push({ s, x, y: y + (s.shop ? 16 : 26), w: g.measureText(s.name).width }); }
    for (const n of declutter(names, 17)) word(n.s, n.x, n.y);
    const T = ev.gps?.target; if (T) { const [x, y] = this.xy(T.x, T.z); leanPin(g, x, y, 'flag', ORANGE, INK, 13, 1); if (T !== this.pick && !this.spots.some((s) => s.name === T.name)) word({ name: T.name }, x, y + 30, '#ffb48f'); }
    if (this.pick) { const [x, y] = this.xy(this.pick.x, this.pick.z); leanPin(g, x, y, this.pick.g || 'gps', ORANGE, INK, 14, 1); word(this.pick, x, y + 32); }
    // you, and the way you look
    const [x, y] = this.xy(this.me.x, this.me.z), h = this.head;
    g.save(); g.translate(x, y); g.rotate(h); g.beginPath(); g.moveTo(0, 0); g.lineTo(-30, -72); g.lineTo(30, -72); g.closePath(); g.fillStyle = 'rgba(255,90,31,0.4)'; g.fill();
    if (ev.drive.active) g.rotate(ev.drive.car.yaw - h); youMark(g, 1.35); g.restore();
    // (gone from the middle of the screen: which way back)
    if (!seen(x - 60 * Math.sign(x), y)) this.$('[data-m=me]').classList.add('off'); else this.$('[data-m=me]').classList.toggle('off', x < 0 || y < 0 || x > this.w || y > this.h);
    // how long a stretch of it is
    const m = [2000, 1000, 500, 200, 100, 50, 20].find((v) => v * this.k < 130) || 20, w = m * this.k, bx = this.w - 26 - w, by = this.h - 26;
    g.strokeStyle = INK; g.lineWidth = 6; g.lineCap = 'butt'; g.beginPath(); g.moveTo(bx - 1.500, by); g.lineTo(bx + w + 1.5, by); g.stroke(); g.strokeStyle = PAPER; g.lineWidth = 3; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + w, by); g.stroke();
    word({ name: m >= 1000 ? `${m / 1000} km` : `${m} m`, shop: true }, bx + w / 2, by - 8);
  }

  // ---------------- moving about on it
  at(cx, cy) { const r = this.cv.getBoundingClientRect(); return [(cx - r.left) * this.w / r.width, (cy - r.top) * this.h / r.height]; }
  drag(e) {
    const p = this.held.get(e.pointerId); if (!p) return;
    const [x0, y0] = this.at(...p), [x1, y1] = this.at(e.clientX, e.clientY); this.moved += Math.hypot(x1 - x0, y1 - y0);
    if (this.held.size === 2) {
      const o = [...this.held].find(([id]) => id !== e.pointerId)[1], [ox, oy] = this.at(...o);
      this.held.set(e.pointerId, [e.clientX, e.clientY]); this.zoom(Math.hypot(x1 - ox, y1 - oy) / Math.max(20, Math.hypot(x0 - ox, y0 - oy)), (x1 + ox) / 2, (y1 + oy) / 2, false); this.pan((x1 - x0) / 2, (y1 - y0) / 2); return;
    }
    this.held.set(e.pointerId, [e.clientX, e.clientY]); if (this.moved >= 7) this.pan(x1 - x0, y1 - y0);
  }
  pan(dx, dy) { this.x -= dx / this.k; this.z -= dy / this.k; this.keep(); this.draw(); if (Math.max(Math.abs(this.x - this.on.x) * this.k / this.w, Math.abs(this.z - this.on.z) * this.k / this.h) > SPARE) { this.ground(); this.draw(); } }
  zoom(f, x = this.w / 2, y = this.h / 2, again = true) {
    const u = this.x + (x - this.w / 2) / this.k, v = this.z + (y - this.h / 2) / this.k; this.k = clamp(this.k * f, this.far, NEAR);
    this.x = u - (x - this.w / 2) / this.k; this.z = v - (y - this.h / 2) / this.k; this.keep(); this.draw(); if (again) this.fresh();
  }
  show(s) { this.x = s.x; this.z = s.z; this.k = Math.max(this.k, START); this.keep(); this.ground(); this.choose(s); }

  // ---------------- picking, and the way there
  tap(x, y) {
    let best = null, bd = 24; for (const h of this.hits || []) { const d = Math.hypot(h.x - x, h.y - y) + (h.s.shop ? 6 : 0); if (d < bd) { bd = d; best = h.s; } }
    if (!best) { const X = this.x + (x - this.w / 2) / this.k, Z = this.z + (y - this.h / 2) / this.k; best = { name: 'This spot', kind: 'On the map', x: X, z: Z, d: Math.hypot(X - this.me.x, Z - this.me.z) }; }
    this.choose(best);
  }
  choose(s) { this.pick = s; this.card(); this.draw(); }
  card() {
    const c = this.$('.cm-card'), s = this.pick, G = this.ev.gps, T = G?.target, job = !!this.ev.info.job; c.hidden = !s && !T; if (c.hidden) return;
    const o = s || { name: T.name, kind: job ? 'Your job' : 'Your route', x: T.x, z: T.z, d: Math.hypot(T.x - this.me.x, T.z - this.me.z) }, here = T && Math.hypot(T.x - o.x, T.z - o.z) < 2;
    c.innerHTML = `<h3>${this.esc(o.name)}</h3><p>${[o.jp && this.esc(o.jp), this.esc(o.kind), here && G.path ? `${farOf(G.left)} by the streets` : `${farOf(o.d)} away`].filter(Boolean).join(' · ')}</p>
      <div>${here ? (job ? '' : '<button data-m="clear">Clear the route</button>') : `<button class="cm-go" data-m="go"${job ? ' disabled' : ''}>${job ? 'You are on a job' : 'Show me the way'}</button>`}${s ? '<button data-m="none">Close</button>' : ''}</div>`;
  }
  way() {
    const s = this.pick, G = this.ev.gps; if (!s || !G) return;
    G.set({ x: s.x, z: s.z, name: s.name === 'This spot' ? 'Your mark' : s.name });
    G.path = G.route(this.me.x, this.me.z, s.x, s.z); if (G.path) { G.path[0] = this.me.x; G.path[1] = this.me.z; } // (the street stands still: worked out here, or it would be seen only on the way out)
    this.card(); this.draw(); this.$('.cm-card button')?.focus({ preventScroll: true }); haptic('medium');
  }
  press(b) {
    const m = b.dataset.m;
    if (b.dataset.i) { this.show(this.rows[+b.dataset.i]); return; }
    if (m === 'in' || m === 'out') this.zoom(m === 'in' ? 1.5 : 1 / 1.5);
    else if (m === 'me') { this.x = this.me.x; this.z = this.me.z; this.k = Math.max(this.k, START); this.keep(); this.ground(); this.draw(); }
    else if (m === 'back') this.hud.open('menu');
    else if (m === 'go') this.way();
    else if (m === 'clear') { this.ev.gps.set(null); this.card(); this.draw(); }
    else if (m === 'none') { this.pick = null; this.card(); this.draw(); }
  }
  key(e) {
    const own = () => { e.preventDefault(); e.stopImmediatePropagation(); }; if (e.ctrlKey || e.metaKey || e.altKey || /^F\d/.test(e.code)) return;
    if (['Enter', 'Space', 'Tab'].includes(e.code)) { e.stopImmediatePropagation(); return; }
    own();
    const d = { KeyW: [0, 1], KeyS: [0, -1], KeyA: [1, 0], KeyD: [-1, 0] }[e.code], f = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.code];
    if (e.code === 'Escape') { if (e.repeat) return; if (this.pick) { this.pick = null; this.card(); this.draw(); } else this.hud.open('menu'); }
    else if (e.code === 'KeyM') { if (!e.repeat) this.hud.close(); }
    else if (d) this.pan(d[0] * 70, d[1] * 70); else if (f) this.hud.step(...f, this.el);
    else if (e.code === 'Equal' || e.code === 'NumpadAdd') this.zoom(1.3); else if (e.code === 'Minus' || e.code === 'NumpadSubtract') this.zoom(1 / 1.3);
  }
  // the stick moves the map under the middle of the screen, the triggers zoom; A picks what is there, and then goes; B is back
  pad(g, dt, a, back, go) {
    const x = g.axes[0] || 0, y = g.axes[1] || 0, z = (g.buttons[7]?.value || 0) - (g.buttons[6]?.value || 0), cross = go && [12, 13, 14, 15].some((i) => g.buttons[i]?.pressed);
    if (Math.hypot(x, y) > 0.2) { this.pan(-x * 700 * dt, -y * 700 * dt); this.aim = true; } if (Math.abs(z) > 0.1) this.zoom(1 + z * dt * 1.8);
    if (cross) { this.aim = false; this.hud.step(...go, this.el); }
    if (back) { if (this.pick) { this.pick = null; this.card(); this.draw(); } else this.hud.open('menu'); }
    else if (a) { if (this.aim) { this.aim = false; this.tap(this.w / 2, this.h / 2); this.$('.cm-card button:not(:disabled)')?.focus({ preventScroll: true }); } else { const f = document.activeElement; if (f && this.el.contains(f)) f.click(); } }
  }
}
