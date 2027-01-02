// THE EARTH DROP'S LOADING SCREEN. From Eden the world streams in under a curtain (the terrain, the street map, the
// streets and buildings round you, a surveyed zone like Shibuya, being set down, then the street furniture, the shop
// fronts and the people), so you step out into a city that's all there instead of watching it pop in.
//
// It opens on the drop itself, for as long as a breath: the region from Eden's orbit (Sentinel-2 cloudless, EOX), the
// plasma round the edges, and down into the white of the cloud. Out of the white comes a picture of where you are
// going, taken in the game (scenes.js), and it stays while the rest comes in, moving slowly; a second one takes over if
// that is long. Along the foot of the screen runs one line, filled as far as the whole load is (it never goes back), and
// under it what is being waited for just now. Once everything is in, the scene's shaders are compiled and it runs a moment under the curtain (textures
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
import { studio } from '../render/art/portrait.js';

const OPEN_S = 2.4; // the drop from orbit, before the picture
const MIN_S = 5;    // the whole screen takes at least this long (even with everything cached)
const SETTLE_S = 0.9; // the world runs this long under the curtain once it's all in
// done, once this long has gone by (ms) and a dozen pictures of the page have gone out with it, however slowly they come
const painted = (ms, done, each) => { const t = performance.now(); let n = 0; const f = () => { each?.(); if (++n < 14 || performance.now() - t < ms) requestAnimationFrame(f); else done(); }; requestAnimationFrame(f); };
// the pieces of the fight's display (fightHud.js), whole but tiny, and all in the ground's own dark, so nothing shows. (Seen
// through a small opening instead, the browser paints them with other shaders than it does in a fight)
const L = 'will-change:transform;', T = 'font-size:5px;-webkit-text-stroke-width:1px;';
const FIGHT = [
  `<div class="fh-chain on" style="left:8px;top:8px;width:14px;height:14px"><i style="-webkit-mask:radial-gradient(circle,transparent 4px,#000 5px);mask:radial-gradient(circle,transparent 4px,#000 5px)"></i><b style="${T}">C</b></div>`,
  '<div class="fh-lock-ret" style="left:2px;top:2px;width:10px;height:10px;transform:rotate(45deg)"></div>',
  `<div class="fh-dmg big" style="${T}transform:translate(2.3px,4.6px)">12</div>`,
  `<div class="fh-call gold" style="left:8px;top:8px"><b style="${T}padding:1px 3px;border-width:1px">B</b></div>`,
  `<div class="fc-gash" style="${L}left:0;right:0;top:3px;height:9px"><i class="a"></i><i class="b"></i><i class="e cast" style="${L}"></i></div>`,
  `<div class="fh-bar dazed" style="transform:translate(8.3px,9.6px);margin:0 0 0 -7px;width:14px"><i class="h"><i style="width:50%"></i></i><i class="d"><i style="width:50%"></i></i><em style="${T}top:-6px">B</em></div>`,
  `<button class="fh-mem on" style="width:14px;height:14px"><i class="pic" style="inset:0 0 4px"></i></button>`,
  `<div class="fh-shout" style="${T}position:absolute;left:0;top:0;padding:1px;border-width:1px">H</div>`,
];
const CALM_S = 6;   // and no longer than this for the graphics chip to catch up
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
  'Awakened, you run up walls and along them. Jump kicks off, a dash shoots you on',
  'Keep the stick or W held after a dash and you sprint on',
  'E talks to people, opens doors and boards trains',
  'Hold Alt to walk with the crowd',
  'M opens the street menu: the map, your phone, photo mode',
  'You can take off at any time and fly over the city',
  'The hour and the weather are the real ones, there and now',
];
// (no keys on a phone)
const TIPS_TOUCH = ['Every wall can be climbed: run at it and keep going', 'Awakened, you run up walls and along them', 'Drag anywhere to look round', 'You can take off at any time and fly over the city', 'The hour and the weather are the real ones, there and now'];

function tileXY(lat, lon, z) {
  const n = 2 ** z, l = (Math.max(-85, Math.min(85, lat)) * Math.PI) / 180;
  return [((lon + 180) / 360) * n, ((1 - Math.log(Math.tan(l) + 1 / Math.cos(l)) / Math.PI) / 2) * n];
}
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// what each part of the load (earthView.js loadState) is called on the screen
const WORDS = { TERRAIN: 'The ground', 'STREET MAP': 'The street map', 'STREETS & BUILDINGS': 'Streets and buildings', TOUCHDOWN: 'Setting you down', 'STREET LIFE & DETAIL': 'Shops, trees and people' };
const words = (n) => WORDS[n] || (n.startsWith('SURVEY · ') ? `${n.slice(9).replace(/\S+/g, (w) => w[0] + w.slice(1).toLowerCase())}, building by building` : n);
const ORDER = ['TERRAIN', 'STREET MAP', 'STREETS & BUILDINGS', 'SURVEY', 'TOUCHDOWN', 'STREET LIFE & DETAIL'], WHAT_S = 1.2;
const LONG = [2, 1, 3, 3, 0.5, 3], rank = (n) => ORDER.findIndex((o) => n.startsWith(o)); // (how long each takes, about: its length of the line)
// the whole load, 0..1 (what is quick to come of the street's life comes first: the rest of it counts for more)
function whole(items) {
  let got = 0, all = 0;
  for (const [n, v] of items) { const w = LONG[rank(n)] || 1, k = Math.min(1, v); all += w; got += w * (n === 'STREET LIFE & DETAIL' ? k * k : k); }
  return got / all;
}
// the part really waited for: each needs the one before it (nothing is built without its map, you are set down on what is
// built, and the street fills once you are down), so it is the first that isn't done, the ground and its map side by side
function waited(items) {
  const left = items.filter(([, v]) => v < 1).sort((a, b) => rank(a[0]) - rank(b[0]));
  if (left.length > 1 && left[0][0] === 'TERRAIN' && left[1][0] === 'STREET MAP' && left[1][1] < left[0][1]) return left[1];
  return left[0] || null;
}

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
        <div class="dl-line"><i></i></div><div class="dl-what"></div>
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
    el.querySelector('.dl-line i').style.transform = 'scaleX(0)'; el.querySelector('.dl-what').textContent = '';
    el.querySelector('.dl-go').hidden = true;
    this.mend();
    this.open = lean() || reduced() ? 0 : OPEN_S; // (a phone has better things to fetch)
    this.active = true;
    this.t = 0; this.last = this.began = performance.now(); this.shown = 0; this.warm = 0; this.settle = 0; this.calmT = 0; this.shown2 = false; this.what = ''; this.partIs = null; this.whatT = 9;
    this.moves?.forEach((m) => m.cancel()); this.moves = [];
    // the picture, asked for now so that it is there when the cloud parts
    this.pics = scenesFor(drop.lat, drop.lon); this.pi = 0;
    el.querySelector('.dl-scene').innerHTML = '';
    this.on = null; this.sceneAt = null; this.sceneT = 0;
    this.sides(this.pics[0]);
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
  // where the name of the place stands: on the side of the picture where nobody is, over the line along the foot, or on an
  // upright screen up in the sky if that is empty
  sides(p) { if (p) { this.el.classList.toggle('at-r', p.side[0] === 'r'); this.el.classList.toggle('at-t', p.side[1] === 't'); } }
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
    d.className = `dl-pic m${(p.n + i) % 3}`; d.dataset.place = p.place; d.pic = p;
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
    // (the name goes to the other side while the two are one over the other)
    const h = this.el.querySelector('.dl-head');
    this.moves.push(h.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: 'forwards' }));
    setTimeout(() => { if (this.on !== d) return; this.sides(d.pic); this.moves.push(h.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 350, fill: 'forwards' })); }, 700);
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

  // is a picture over all of the screen, and will be for a while yet?
  get covers() { return this.active && !!this.on && performance.now() > this.sceneAt + 1600 && !this.closing; }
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
    if (this.on && now > this.sceneAt + 1600) this.rehearse();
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
    const k = whole(st.items);
    this.shown = Math.max(this.shown, this.shown + (k - this.shown) * Math.min(1, real * 5)); // (never back)
    const ready = st.ready; this.closing = ready;
    const first = waited(st.items), was = st.items.find(([n]) => n === this.partIs);
    // (a finer tile that comes in late doesn't take it back a step: it goes on naming the later part)
    const part = first && was && rank(first[0]) < rank(was[0]) ? was : first, at = Math.min(this.shown, ready ? 1 : 0.99);
    el.querySelector('.dl-pct').textContent = `${Math.floor(at * 100 + 0.4)}%`;
    el.querySelector('.dl-line i').style.transform = `scaleX(${at.toFixed(3)})`;
    // (each long enough to be read)
    const what = part ? words(part[0]) : 'Last touches';
    this.whatT += real;
    if (what !== this.what && this.whatT > WHAT_S) { this.what = what; this.whatT = 0; this.partIs = part?.[0]; el.querySelector('.dl-what').textContent = what; }
    if (this.t > HOLD_S) el.querySelector('.dl-go').hidden = false;
    if ((ready && this.t > MIN_S && this.shown > 0.985) || this.t > GIVE_S) {
      // compile what's on screen under the curtain, let it run a moment (textures up, shadows and the crowd
      // settled), then lift it
      // (nothing in view still waiting for its shader: patient.js. The curtain is never held for long by one that won't come)
      // (and the game's own display painted once over the picture, too faint to be seen: rehearse)
      this.under(true);
      if (app.missions?.building) { this.settle = 0; return; } // (a mission still being laid over the street: nine seconds at the most, missions.js)
      // (a shape still on its way, most often a street across the city, is waited for only so long)
      if ((app.shaders.need > 0 || (app.shaders.missing > 0 && this.warm < 1.5)) && (this.warm += real) < 25) { this.settle = 0; return; }
      // THE CHIP HAS TO HAVE CAUGHT UP. All shaders made and all shapes in, its driver can still be seconds behind with them,
      // and the street stood still for that as soon as it was there to be seen. So the time counts only while frames come and
      // go as they should; and what else there is to send (uploads.js) goes now, not a second and a half after you land
      (this.shaders = app.shaders).closing = true;
      if (!this.shown2) { this.shown2 = true; this.specks(); this.peep(); }
      const calm = real < 0.12 && app.sending.calm() && !app.shaders.unused && this.specked && !studio.sitting;
      this.settle = calm ? this.settle + real : 0;
      if (this.settle >= SETTLE_S || (this.calmT += real) > CALM_S) this.lift();
    }
  }

  lift() {
    if (!this.active) return;
    this.active = false; if (this.shaders) this.shaders.closing = false;
    this.under(false);
    const el = this.el;
    el.classList.add('out');
    if (reduced()) { el.classList.add('quick'); setTimeout(() => { if (!this.active) el.hidden = true; }, 130); return; }
    try { this.tear(); } catch (e) { console.warn('drop tear', e); el.hidden = true; }
  }

  // the picture torn in two along the line, in 14 frames: it slips a little along the tear, then the halves go apart
  tear() {
    this.el.querySelector('.dl-pct').textContent = '100%';
    const el = this.el, W = innerWidth, H = innerHeight, halves = this.halves(W, H);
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
  // the two halves of the picture, each { element, side }
  halves(W, H) {
    const el = this.el, cv = this.picture(W, H);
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
    return halves;
  }
  // The browser's own painter makes shaders too, the first time it paints a new kind of thing, and everything sent to
  // the GPU waits behind it: a second or two, on a first visit, just as the picture tore and the street stood there. So the
  // tear and the card with the place's name are painted once while the picture is still coming, too faint to be seen
  under(on) {
    const ui = document.getElementById('ui');
    if (!ui || on === !!this.faint || (on && this.shownUi)) return;
    this.faint = on; if (!on) this.shownUi = true; // (once is enough)
    for (const [k, v] of [['z-index', '9001'], ['opacity', '0.004'], ['pointer-events', 'none']]) if (on) ui.style.setProperty(k, v); else ui.style.removeProperty(k);
  }
  // And once as the page opens, before the driver has a city's shaders to make: a new kind of thing asked of it after that
  // waits behind all of them, up to three seconds. Under the start menu's picture as it will be (seen through, the browser
  // uses other shaders for it), and over it, tilted, too faint to be seen, for the shaders that put the page together
  firstPaint() {
    this.dom();
    const box = document.createElement('div');
    box.setAttribute('aria-hidden', 'true'); box.style.cssText = 'position:fixed;inset:0;z-index:1;pointer-events:none;overflow:hidden';
    const torn = (to) => { if (!reduced()) for (const [h, s] of this.halves(innerWidth, innerHeight)) { h.style.transform = `translate(${s * 13}px, ${-s * 34}px) rotate(${s * 0.5}deg)`; to.appendChild(h); } };
    torn(box);
    this.specks(true);
    const faint = document.createElement('div'); faint.style.cssText = 'position:fixed;inset:0;z-index:9001;opacity:0.004;pointer-events:none;overflow:hidden'; torn(faint);
    document.body.prepend(box); document.body.append(faint);
    painted(1500, () => { box.remove(); faint.remove(); });
  }
  // (What is wholly covered the browser may not paint at all, so two specks lie on top in the corner, dark on dark: a small
  // sharp letter on a solid ground beside a slanted shape, and a picture drawn by the graphics chip as the game's own is.
  // As the page opens, and again just before the loading picture goes: made already, they cost nothing, and if not, the wait
  // is over before there is anything to see)
  specks(page = false) {
    const word = document.createElement('div'); word.innerHTML = 'a<i style="position:absolute;right:0;top:0;width:3px;height:3px;background:#131117;clip-path:polygon(0 0,100% 30%,40% 100%)"></i>';
    word.style.cssText = 'position:fixed;left:0;bottom:0;z-index:9002;width:9px;height:9px;overflow:hidden;background:#121016;color:#131117;font:9px/9px sans-serif;pointer-events:none';
    const cv = document.createElement('canvas'); cv.width = cv.height = 4; cv.style.cssText = 'position:fixed;left:9px;bottom:0;z-index:9002;width:4px;height:4px;background:#121016;pointer-events:none';
    const gl = cv.getContext('webgl2', { alpha: true, antialias: false, depth: false }); // (see-through and on a ground of its own: only then is it put on the screen the way the game's is)
    // (and a letter and a slant that change: what is painted over again is done by yet other shaders than what is new, and the
    // first word of the game's own display to change stopped it for two seconds)
    const more = document.createElement('div'); more.innerHTML = '<span>a</span><i style="position:absolute;right:0;top:0;width:5px;height:5px;background:#131117;clip-path:polygon(0 0,100% 30%,60% 60%,40% 100%)"></i>';
    more.style.cssText = 'position:fixed;left:13px;bottom:0;z-index:9002;width:24px;height:12px;overflow:hidden;background:#121016;color:#131117;font:9px/9px sans-serif;pointer-events:none';
    // (and what a street fight puts on the screen, piece by piece: the ring of the CHAIN prompt is a sweep of colour cut by a
    // round mask, and making the shaders for it stopped a fight for six seconds.
    // Only as the page opens, while the graphics chip has nothing else to do: just before the picture goes, it held that up)
    const fight = document.createElement('div'); fight.setAttribute('aria-hidden', 'true');
    fight.style.cssText = 'position:fixed;left:40px;bottom:2px;z-index:9002;width:144px;height:16px;pointer-events:none;' + ['orange', 'paper', 'ink', 'ink2', 'energy', 'health', 'c'].map((c) => `--${c}:#121016`).join(';');
    fight.innerHTML = FIGHT.map((html, i) => `<div class="fight-hud on fighting" style="position:absolute;inset:auto;left:${i * 18}px;top:0;width:16px;height:16px">${html}</div>`).join('');
    let n = 0;
    const paint = () => {
      if (++n % 4 === 0) { more.firstChild.textContent = 'abcd'[(n / 4) % 4]; more.lastChild.style.width = `${4 + (n / 4) % 2}px`; }
      if (gl) { gl.clearColor(0.07, 0.063, 0.086, 1); gl.clear(gl.COLOR_BUFFER_BIT); } };
    paint(); document.body.append(word, cv, more); if (page) document.body.append(fight);
    this.specked = false;
    painted(500, () => { this.specked = true; word.remove(); cv.remove(); more.remove(); fight.remove(); gl?.getExtension('WEBGL_lose_context')?.loseContext(); }, paint);
  }
  rehearse() {
    if (this.rehearsed || reduced()) return;
    this.rehearsed = true;
    const box = document.createElement('div');
    box.style.cssText = 'position:absolute;inset:0;opacity:0.004;pointer-events:none;z-index:9';
    for (const [h] of this.halves(innerWidth, innerHeight)) box.appendChild(h);
    for (const jp of ['', ' jp']) { const c = document.createElement('div'); c.className = `arrive${jp}`; c.innerHTML = '<div class="ar-n" data-t="A"><b>A</b><b>A</b></div><div class="ar-s"><b>A</b><span>12:00</span></div>'; box.appendChild(c); }
    this.el.appendChild(box);
    setTimeout(() => box.remove(), 900);
    this.peep();
  }
  // THE TEAR ITSELF, through two openings of four pixels on its line: anything seen through is painted by other shaders than
  // what is not, so the faint one above has only half of them made
  peep() {
    if (reduced() || !this.on) return;
    const W = innerWidth, H = innerHeight, all = [];
    for (const y of [H - 4, Math.round(H * 0.3)]) {
      const w = document.createElement('div'), x = Math.round(W / 2 - (y - H / 2) * TAN) - 2, inn = document.createElement('div');
      w.setAttribute('aria-hidden', 'true');
      w.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:4px;height:4px;overflow:hidden;pointer-events:none;z-index:8`;
      inn.style.cssText = `position:absolute;left:${-x}px;top:${-y}px;width:${W}px;height:${H}px`;
      for (const [h] of this.halves(W, H)) { h.style.zIndex = 1; inn.appendChild(h); }
      w.appendChild(inn); this.el.appendChild(w); all.push(w);
    }
    painted(300, () => all.forEach((w) => w.remove()));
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
