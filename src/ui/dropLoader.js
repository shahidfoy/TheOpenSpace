// THE EARTH DROP'S LOADING SCREEN. From Eden the world streams in under a curtain (the terrain, the street map, the
// streets and buildings round you, a surveyed zone like Shibuya, being set down, then the street furniture, the shop
// fronts and the people), so you step out into a city that's all there instead of watching it pop in.
//
// It opens on the drop itself, for as long as a breath: the region from Eden's orbit (Sentinel-2 cloudless, EOX), the
// plasma round the edges, and down into the white of the cloud. Out of the white comes a picture of where you are
// going, taken in the game (scenes.js), and it stays while the rest comes in, moving slowly; a second one takes over if
// that is long. Along the foot of the screen every part of the load has its own length of line, filled as far as it
// really is. Once everything is in, the scene's shaders are compiled and it runs a moment under the curtain (textures
// up, shadows settled), then the picture tears in two and you're on the street.
// A slow line never holds you forever: after HOLD_S you can go anyway, and after GIVE_S it lifts by itself.
//
// All that moves here runs on the compositor (CSS and element.animate), on real time, set going before the load begins:
// building a city can hold the page for seconds at a time, and the screen must not stand still with it.
//
//   dropLoader.show({ name, sub, lat, lon }) (a promise: the picture is in, the load may begin)
//   dropLoader.update(dt, app) per frame   dropLoader.active
// The pictures are one or two a load, 150 KB each (a phone's are smaller), and the second is only asked for once the city
// itself has nearly stopped asking.
import { isTouch } from './tutorial.js';
import { TAN, reduced } from './motion.js';
import { lean } from '../render/lean.js';
import { scenesFor, sceneUrl } from './scenes.js';
import './drop.css';

const OPEN_S = 2.4; // the drop from orbit, before the picture
const MIN_S = 5;    // the whole screen takes at least this long (even with everything cached)
const SETTLE_S = 0.9; // the world runs this long under the curtain once it's all in
const HOLD_S = 25;  // after this, a PLAY NOW button
const GIVE_S = 120; // after this, it lifts whatever is still loading
const SKY_S = 0.7;   // the longest the opening waits for its ground
const AHEAD_S = 1.2; // the longest the load waits for its picture
const NEXT_S = 13, TIP_S = 7;
const LAYERS = [6, 9], R = 2; // the imagery: zooms, and tiles each way from the centre one (5 x 5)
const IMAGERY = (z, x, y) => `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/${z}/${y}/${x}.jpg`;
const ORBIT_KM = 412, CLOUD_KM = 26; // where Eden is, and how low the opening goes
const TIPS = [
  'Shift sprints. Space, and Space again in the air, jumps twice',
  'Every wall can be climbed: run at it and keep going',
  'E talks to people, opens doors and boards trains',
  'Hold Alt to walk with the crowd',
  'M opens the street menu: the map, your phone, photo mode',
  'You can take off at any time and fly over the city',
  'The hour and the weather are the real ones, there and now',
];
// (no keys on a phone)
const TIPS_TOUCH = ['Every wall can be climbed: run at it and keep going', 'Drag anywhere to look round', 'You can take off at any time and fly over the city', 'The hour and the weather are the real ones, there and now'];

function tileXY(lat, lon, z) {
  const n = 2 ** z, l = (Math.max(-85, Math.min(85, lat)) * Math.PI) / 180;
  return [((lon + 180) / 360) * n, ((1 - Math.log(Math.tan(l) + 1 / Math.cos(l)) / Math.PI) / 2) * n];
}
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const words = (n) => n.charAt(0) + n.slice(1).toLowerCase().replace(/ · (.)/g, (m, c) => `: ${c.toUpperCase()}`);

class DropLoader {
  constructor() {
    this.active = false;
    this.el = null;
  }

  dom() {
    if (this.el) return this.el;
    const el = document.createElement('div');
    el.className = 'drop-load';
    el.hidden = true;
    el.innerHTML = `
      <div class="dl-map"></div><div class="dl-plasma"></div><div class="dl-streaks"></div>
      <div class="dl-scene"></div><div class="dl-fog"></div>
      <div class="dl-shade"></div>
      <div class="dl-head"><div class="dl-name"></div><div class="dl-sub"></div></div>
      <div class="dl-foot">
        <div class="dl-row"><b class="dl-pct">0%</b><div class="dl-tip"></div><button class="dl-go" hidden>Play now</button></div>
        <ul class="dl-items"></ul>
        <div class="dl-credit"></div>
      </div>`;
    el.querySelector('.dl-go').addEventListener('click', () => this.lift());
    document.body.appendChild(el);
    return (this.el = el);
  }

  // drop: { name, sub, lat, lon }
  show(drop) {
    const el = this.dom();
    el.querySelector('.dl-name').textContent = (drop.name || 'Earth').replace(' · ', ': ');
    el.querySelector('.dl-sub').textContent = drop.sub ? drop.sub.charAt(0).toUpperCase() + drop.sub.slice(1) : '';
    el.querySelector('.dl-items').innerHTML = '';
    el.querySelector('.dl-go').hidden = true;
    this.mend();
    this.open = lean() || reduced() ? 0 : OPEN_S; // (a phone has better things to fetch)
    this.active = true;
    this.t = 0; this.last = this.began = performance.now(); this.shown = 0; this.warm = 0; this.settle = 0; this.keys = '';
    this.moves?.forEach((m) => m.cancel()); this.moves = [];
    // the picture, asked for now so that it is there when the cloud parts
    this.pics = scenesFor(drop.lat, drop.lon); this.pi = 0;
    el.querySelector('.dl-scene').innerHTML = '';
    this.on = null; this.sceneAt = null; this.sceneT = 0;
    el.classList.remove('out', 'go', 'quick', 'in-scene');
    el.hidden = false;
    void el.offsetWidth; el.classList.add('go'); // (restart the motion)
    // the opening only with the ground to show: where that is slow to come, straight to the picture
    const id = (this.load = (this.load || 0) + 1), wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const sky = Promise.race([this.orbit(drop), wait(SKY_S * 1000)]).then((ok) => {
      if (id !== this.load) return;
      if (ok) { this.began = performance.now(); this.credit('Imagery: Sentinel-2 cloudless by EOX (CC BY 4.0)'); this.fall(); } else { this.open = 0; el.querySelector('.dl-map').innerHTML = ''; }
    });
    const seen = this.layer(0, sky);
    this.tip = Math.floor(Math.random() * TIPS.length); this.tipT = 0;
    this.setTip();
    this.credit('');
    // (a few frames on, what was just set going has reached the compositor)
    return Promise.race([seen, wait(AHEAD_S * 1000)]).then(() => wait(50));
  }

  credit(t) { this.el.querySelector('.dl-credit').textContent = t; }
  setTip() {
    const e = this.el.querySelector('.dl-tip');
    e.classList.remove('in'); void e.offsetWidth;
    const T = isTouch() ? TIPS_TOUCH : TIPS;
    e.textContent = T[this.tip % T.length];
    e.classList.add('in');
  }

  // picture i of this load, waiting unseen until it is decoded (the promise); the first then comes out of the cloud by itself
  layer(i, after = null) {
    const p = this.pics[i], id = this.load;
    if (!p) return Promise.resolve();
    const d = document.createElement('div'), img = new Image();
    d.className = `dl-pic m${(p.n + i) % 3}`; d.dataset.place = p.place;
    img.alt = ''; img.decoding = 'async'; img.src = sceneUrl(p.id);
    d.appendChild(img);
    this.el.querySelector('.dl-scene').appendChild(d);
    this.next = d;
    return Promise.all([img.decode(), after]).then(() => { d.ok = true; if (i === 0 && id === this.load && this.active) this.part(); }, () => { d.dead = true; });
  }
  move(q, frames, opts) { const m = this.el.querySelector(q).animate(frames, { fill: 'forwards', easing: 'linear', ...opts }); this.moves.push(m); return m; }
  // the cloud parts on the first picture, when the opening is over (now, if it is already)
  part() {
    const d = this.next, wait = Math.max(0, this.open * 1000 - (performance.now() - this.began));
    this.next = null; this.on = d;
    d.classList.add('on');
    if (this.open) { this.moves.push(d.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 80, delay: wait, fill: 'both' })); this.move('.dl-fog', [{ opacity: 1 }, { opacity: 0 }], { delay: wait + 120, duration: 750, easing: 'ease-in-out' }); }
    this.sceneAt = this.began + (wait ? this.open * 1000 : performance.now() - this.began);
  }
  // one picture into the next
  turn() {
    const d = this.next, was = this.on;
    this.next = null; this.on = d; this.sceneT = 0;
    d.classList.add('on');
    if (was) setTimeout(() => was.remove(), 1600);
    this.credit(`Picture: ${d.dataset.place}`);
  }

  // ---------------- the opening: the ground from orbit, coming up (a promise: the first layer of it is in)
  orbit(drop) {
    const map = this.el.querySelector('.dl-map'), T = 256;
    map.innerHTML = ''; this.layers = [];
    if (!this.open) return Promise.resolve(false);
    const first = [];
    this.layers = LAYERS.map((z, i) => {
      const [fx, fy] = tileXY(drop.lat, drop.lon, z), cx = Math.floor(fx), cy = Math.floor(fy), N = 2 ** z;
      const L = document.createElement('div');
      L.className = 'dl-layer';
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
        const y = cy + dy; if (y < 0 || y >= N) continue;
        const img = new Image();
        img.decoding = 'async'; img.alt = '';
        if (i === 0) first.push(new Promise((ok) => { img.addEventListener('load', ok); img.addEventListener('error', () => ok(null)); }));
        img.onerror = () => img.remove();
        img.onload = () => img.classList.add('in');
        img.src = IMAGERY(z, (((cx + dx) % N) + N) % N, y);
        img.style.left = `${(dx - (fx - cx)) * T}px`; img.style.top = `${(dy - (fy - cy)) * T}px`;
        L.appendChild(img);
      }
      map.appendChild(L);
      return { el: L, m: (156543.03 * Math.cos((drop.lat * Math.PI) / 180)) / 2 ** z }; // (m: metres of ground per pixel)
    });
    // screen pixels per metre of ground = K / (km up): the first layer fills the screen from orbit
    const W = Math.max(innerWidth, innerHeight);
    this.cover = (W * 0.6) / (R * T);
    this.K = (this.cover * 1.05 * ORBIT_KM) / this.layers[0].m;
    return Promise.all(first).then((l) => l.filter(Boolean).length > l.length / 2);
  }
  // the whole way down, worked out ahead
  fall() {
    const N = 24, duration = this.open * 1000, at = (f) => Array.from({ length: N + 1 }, (_, i) => f(i / N));
    const up = (u) => Math.exp(Math.log(ORBIT_KM) + (Math.log(CLOUD_KM) - Math.log(ORBIT_KM)) * u * u * (0.4 + 0.6 * u));
    this.layers.forEach((L, i) => {
      const go = L.el.animate(at((u) => { const s = (L.m * this.K) / up(u); return { opacity: i === 0 ? 1 : smooth(this.cover, this.cover * 1.35, s), transform: `scale(${s.toFixed(4)})` }; }), { duration, fill: 'both' });
      this.moves.push(go);
    });
    this.move('.dl-map', [{ transform: 'rotate(-3deg)' }, { transform: 'rotate(2deg)' }], { duration });
    const heat = (k) => at((u) => ({ opacity: k * Math.sin(Math.PI * clamp(u * 1.15)) }));
    this.move('.dl-plasma', heat(1), { duration }); this.move('.dl-streaks', heat(0.9), { duration });
    // into the cloud, which holds until there is a picture behind it (part)
    this.move('.dl-fog', at((u) => ({ opacity: smooth(0.72, 1, u) })), { duration });
  }

  // per frame, while active (the Earth view runs under it on idle input)
  update(dt, app) {
    if (!this.active) return;
    // (real time, but a page that was held or hidden for long gets no more than a few seconds of it at once)
    const now = performance.now(), real = Math.min(3, (now - this.last) / 1000);
    this.last = now; this.t += real;
    const el = this.el;
    if ((this.tipT += real) > TIP_S) { this.tipT = 0; this.tip++; this.setTip(); }
    // no picture at all: out of the cloud all the same
    if (this.next?.dead) { this.next.remove(); this.next = null; if (!this.on && this.open) this.move('.dl-fog', [{ opacity: 1 }, { opacity: 0 }], { delay: 300, duration: 750 }); }
    if (this.on && !el.classList.contains('in-scene') && now > this.sceneAt + 1000) { el.classList.add('in-scene'); this.credit(`Picture: ${this.on.dataset.place}`); }
    // the next picture, once the first has had its time
    if (this.on) {
      this.sceneT += real;
      if (this.next?.ok && this.sceneT > NEXT_S) this.turn();
      else if (this.sceneT > NEXT_S - 4 && !this.next && this.pi === 0 && this.shown > 0.45) { this.pi = 1; this.layer(1); }
    }

    const E = app.earthView;
    if (app.mode !== 'earth') { if (this.t > 10) this.lift(); return; } // (the fade into Earth is still running)
    const st = E.loadState();
    const k = st.items.reduce((s, [, v]) => s + Math.min(1, v), 0) / st.items.length;
    this.shown += (k - this.shown) * Math.min(1, dt * 5);
    const ready = st.ready;
    el.querySelector('.dl-pct').textContent = `${Math.floor(Math.min(this.shown, ready ? 1 : 0.99) * 100 + 0.4)}%`;
    const keys = st.items.map(([n, v]) => n + (v >= 1 ? 1 : Math.floor(v * 20))).join('|');
    if (keys !== this.keys) {
      this.keys = keys;
      const nowAt = st.items.findIndex(([, v]) => v < 1);
      el.querySelector('.dl-items').innerHTML = st.items.map(([n, v], i) => `<li class="${v >= 1 ? 'full' : i === nowAt ? 'now' : ''}" style="--k:${Math.min(1, v).toFixed(3)}"><i></i><span>${words(n)}</span></li>`).join('');
    }
    if (this.t > HOLD_S) el.querySelector('.dl-go').hidden = false;
    if ((ready && this.t > MIN_S && this.shown > 0.985) || this.t > GIVE_S) {
      // compile what's on screen under the curtain, let it run a moment (textures up, shadows and the crowd
      // settled), then lift it
      if (!this.warm) {
        this.warm = 1;
        // (for the target the scene is drawn into: its colour space is part of every shader. Made for the screen, they
        // were all the wrong ones, twice the shaders, and the right ones were waited for one by one)
        const G = app.renderer, was = G.getRenderTarget();
        try { G.setRenderTarget(app.post?.target || null); G.compile(E.scene, E.camera); } catch { /* the first frames compile it instead */ } finally { G.setRenderTarget(was); }
        return;
      }
      if ((this.settle += dt) >= SETTLE_S) this.lift();
    }
  }

  lift() {
    if (!this.active) return;
    this.active = false;
    const el = this.el;
    el.classList.add('out');
    if (reduced()) { el.classList.add('quick'); setTimeout(() => { if (!this.active) el.hidden = true; }, 130); return; }
    try { this.tear(); } catch (e) { console.warn('drop tear', e); el.hidden = true; }
  }

  // the picture torn in two along the line, in 14 frames: it slips a little along the tear, then the halves go apart
  tear() {
    this.el.querySelector('.dl-pct').textContent = '100%';
    const el = this.el, W = innerWidth, H = innerHeight, cv = this.picture(W, H);
    // the tear: down the line, ragged. The paper's white shows a little past the print, with a raggedness of its own
    const cut = (seed, amp, off) => { const P = []; let r = seed; for (let y = -30; y <= H + 30; y += 11) { r = (r * 16807) % 2147483647; P.push([W / 2 - (y - H / 2) * TAN + off + (r / 2147483647 - 0.5) * amp, y]); } return P; };
    const poly = (P, left) => `polygon(${[...P, [left ? -W : 2 * W, H + 30], [left ? -W : 2 * W, -30]].map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(',')})`;
    const edge = cut(7331, 9, 0), halves = [];
    for (const left of [true, false]) {
      const h = document.createElement('div'), sg = left ? -1 : 1;
      h.className = 'dl-half'; h.innerHTML = '<div class="rim"></div><div class="face"></div>';
      h.children[0].style.clipPath = poly(cut(left ? 911 : 4177, 15, left ? 9 : -9), left);
      const face = h.children[1]; face.style.clipPath = poly(edge, left);
      const c = left ? cv : document.createElement('canvas');
      if (!left) { c.width = cv.width; c.height = cv.height; c.getContext('2d').drawImage(cv, 0, 0); }
      face.appendChild(c);
      for (const q of ['.dl-shade', '.dl-head', '.dl-foot']) face.appendChild(el.querySelector(`:scope > ${q}`).cloneNode(true));
      halves.push([h, sg]);
    }
    // (the paper of one side lies under the print of the other until they part)
    halves.forEach(([h]) => { h.style.zIndex = 1; el.appendChild(h); });
    el.classList.add('tear');
    const run = halves.map(([h, s]) => h.animate([
      { transform: 'none', easing: 'cubic-bezier(.2,.8,.4,1)' },
      { transform: `translate(${s * 13 + s * 34 * TAN}px, ${-s * 34}px) rotate(${s * 0.5}deg)`, offset: 0.24, easing: 'cubic-bezier(.6,0,.9,.6)' },
      { transform: `translate(${s * (W * 0.62 + H * TAN)}px, ${-s * H * 0.2}px) rotate(${s * 7}deg)` },
    ], { duration: 14 * 1000 / 60, fill: 'forwards' }));
    run[1].onfinish = () => { if (!this.active) { el.hidden = true; this.mend(); el.querySelector('.dl-scene').innerHTML = ''; el.querySelector('.dl-map').innerHTML = ''; } };
  }
  mend() { this.el?.classList.remove('tear'); this.el?.querySelectorAll('.dl-half').forEach((h) => h.remove()); }

  // the picture as it stands on the screen, in one canvas
  picture(W, H) {
    const c = document.createElement('canvas'), k = Math.min(1.5, devicePixelRatio || 1), g = c.getContext('2d'), img = this.on?.querySelector('img');
    c.width = Math.round(W * k); c.height = Math.round(H * k);
    g.fillStyle = '#121016'; g.fillRect(0, 0, c.width, c.height);
    if (!img?.naturalWidth) return c;
    // (its box as it has drifted to by now, and in that the picture filling it as object-fit: cover does)
    const b = img.getBoundingClientRect(), s = Math.max(b.width / img.naturalWidth, b.height / img.naturalHeight), w = img.naturalWidth * s, h = img.naturalHeight * s;
    g.drawImage(img, (b.left + (b.width - w) / 2) * k, (b.top + (b.height - h) / 2) * k, w * k, h * k);
    return c;
  }
}

export const dropLoader = new DropLoader();
