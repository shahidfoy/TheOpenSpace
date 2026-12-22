// THE EARTH DROP'S LOADING SCREEN: from Eden's Earth Drop console the world streams in under a curtain (the terrain,
// the street map, the streets and buildings round you, a surveyed zone like Shibuya, being set down, then the street
// furniture, the shop fronts and the people), each line ticking off as it lands, so you step out into a city that's
// all there instead of watching it pop in. Nothing is playable until every line is in.
//
// The curtain is the drop itself, from Eden's orbit down to the street, and how far down you are is how far the
// city has loaded: re-entry first (the plasma glow round the edges, streaks going by, the whole region below from
// 400 km), then down through the cloud if there really is some there now (Open-Meteo's live cloud cover at the drop
// point, as the game's sky has it: a clear day none, an overcast one two thick decks), then the satellite imagery the
// game draws the ground with
// (Sentinel-2 cloudless, EOX) sharpening layer by layer (zoom 6, 9, 11, 13, 15, each taking over once it fills the
// screen) as the drop point comes up under the reticle. Once everything is in, the scene's shaders are compiled
// and it runs a moment under the curtain (textures up, shadows settled), then a flash and you're on the street.
// A slow line never holds you forever: after HOLD_S you can go anyway, and after GIVE_S it lifts by itself.
import { pollLocal, sampleLocal } from '../render/liveWeather.js';

const MIN_S = 4.5;  // the drop takes at least this long (even with everything cached)
const SETTLE_S = 0.9; // the world runs this long under the curtain once it's all in
const HOLD_S = 25;  // after this, a PLAY NOW button
const GIVE_S = 120; // after this, it lifts whatever is still loading
const LAYERS = [6, 9, 11, 13, 15], R = 3; // the imagery: zooms, and tiles each way from the centre one (7 x 7)
const IMAGERY = (z, x, y) => `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/${z}/${y}/${x}.jpg`;
const ORBIT_KM = 412; // where Eden is
const END_KM = 0.45;  // the view at the end of the drop
const DECKS = [{ h: 11, field: 26000, seed: 3 }, { h: 3.2, field: 14000, seed: 11 }]; // the cloud decks: km up, m across one tile
const TIPS = [
  'Shift to sprint · Space twice to double jump',
  'You can climb any wall: run at it and keep going',
  'C changes the camera · drag to look round',
  'E talks to people and opens doors',
  'Hold Alt to walk: the crowd moves with you',
  'Take off any time to fly over the city',
];

function tileXY(lat, lon, z) {
  const n = 2 ** z, l = (Math.max(-85, Math.min(85, lat)) * Math.PI) / 180;
  return [((lon + 180) / 360) * n, ((1 - Math.log(Math.tan(l) + 1 / Math.cos(l)) / Math.PI) / 2) * n];
}
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// a deck of cumulus as a tileable texture: soft white puffs in clumps, gaps between (the ground shows through);
// clumps: how many (from the real cloud cover)
function cloudDeck(seed, clumps) {
  const S = 512, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  let s = seed * 9301 + 49297;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < clumps; k++) {
    const cx = r() * S, cy = r() * S, n = 6 + Math.floor(r() * 10), rad = 22 + r() * 46;
    for (let i = 0; i < n; i++) {
      const x = cx + (r() - 0.5) * rad * 2.6, y = cy + (r() - 0.5) * rad * 1.6, pr = rad * (0.45 + r() * 0.7);
      for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { // (drawn wrapped: the texture tiles)
        const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, pr);
        gr.addColorStop(0, 'rgba(255,255,255,0.75)'); gr.addColorStop(0.55, 'rgba(240,245,250,0.35)'); gr.addColorStop(1, 'rgba(230,238,246,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(x + ox, y + oy, pr, 0, Math.PI * 2); g.fill();
      }
    }
  }
  return c.toDataURL('image/png');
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
      <div class="dl-sky"></div>
      <div class="dl-map"></div>
      <div class="dl-deck d0"></div><div class="dl-deck d1"></div><div class="dl-fog"></div>
      <div class="dl-plasma"></div><div class="dl-streaks"></div>
      <div class="dl-grade"></div><div class="dl-grid"></div><div class="dl-lines"></div><div class="dl-vig"></div><div class="dl-flash"></div>
      <div class="dl-reticle"><i class="r1"></i><i class="r2"></i><i class="r3"></i><b></b><span class="dl-lock">ACQUIRING</span></div>
      <div class="dl-corner tl"></div><div class="dl-corner tr"></div><div class="dl-corner bl"></div><div class="dl-corner br"></div>
      <div class="dl-head">
        <div class="dl-kick"><i></i>EARTH DROP · EDEN → EARTH</div>
        <div class="dl-name"></div>
        <div class="dl-sub"></div>
      </div>
      <div class="dl-side">
        <div class="dl-alt"><small>ALTITUDE</small><b>412.0</b><small class="dl-unit">KM</small></div>
        <div class="dl-phase">DE-ORBIT BURN</div>
        <ul class="dl-items"></ul>
      </div>
      <div class="dl-bottom">
        <div class="dl-tip"></div>
        <div class="dl-bar"><i></i></div>
        <div class="dl-foot"><span class="dl-pct">0%</span><span class="dl-credit">Imagery: Sentinel-2 cloudless by EOX (CC BY 4.0)</span><button class="dl-go" hidden>PLAY NOW</button></div>
      </div>`;
    el.querySelector('.dl-go').addEventListener('click', () => this.lift());
    document.body.appendChild(el);
    return (this.el = el);
  }

  // drop: { name, sub, lat, lon }
  show(drop) {
    const el = this.dom();
    el.querySelector('.dl-name').textContent = drop.name || 'Earth';
    const ns = drop.lat >= 0 ? 'N' : 'S', ew = drop.lon >= 0 ? 'E' : 'W';
    const at = `${Math.abs(drop.lat).toFixed(4)}°${ns}  ${Math.abs(drop.lon).toFixed(4)}°${ew}`;
    el.querySelector('.dl-sub').textContent = drop.sub ? `${drop.sub.toUpperCase()}  ·  ${at}` : at;
    el.querySelector('.dl-reticle b').textContent = at;
    // the imagery, a layer per zoom, each centred on the drop point (their sizes are set per frame: update)
    const map = el.querySelector('.dl-map'), T = 256;
    map.innerHTML = '';
    this.layers = LAYERS.map((z) => {
      const [fx, fy] = tileXY(drop.lat, drop.lon, z), cx = Math.floor(fx), cy = Math.floor(fy), N = 2 ** z;
      const L = document.createElement('div');
      L.className = 'dl-layer';
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
        const y = cy + dy; if (y < 0 || y >= N) continue;
        const img = new Image();
        img.decoding = 'async'; img.alt = ''; img.crossOrigin = 'anonymous';
        img.onerror = () => img.remove();
        img.onload = () => img.classList.add('in');
        img.src = IMAGERY(z, (((cx + dx) % N) + N) % N, y);
        img.style.left = `${(dx - (fx - cx)) * T}px`; img.style.top = `${(dy - (fy - cy)) * T}px`;
        L.appendChild(img);
      }
      map.appendChild(L);
      // metres of ground per tile pixel at this zoom
      return { z, el: L, m: (156543.03 * Math.cos((drop.lat * Math.PI) / 180)) / 2 ** z };
    });
    // screen pixels per metre of ground = K / (km between you and it): the last layer at 1.8x at the end of the drop
    this.K = (1.8 * END_KM) / this.layers[this.layers.length - 1].m;
    this.decks = [...el.querySelectorAll('.dl-deck')];
    // the clouds come from the live weather at the drop point: none until it's known (and none if it never is)
    this.drop = drop; this.cover = null; this.deckK = null;
    for (const e of this.decks) { e.style.backgroundImage = 'none'; e.style.opacity = '0'; }
    pollLocal(drop.lat, drop.lon);
    el.querySelector('.dl-items').innerHTML = '';
    el.querySelector('.dl-go').hidden = true;
    el.querySelector('.dl-bar i').style.width = '0%';
    el.querySelector('.dl-lock').textContent = 'ACQUIRING';
    el.classList.remove('out', 'locked', 'go');
    el.hidden = false;
    void el.offsetWidth; el.classList.add('go'); // (restart the motion)
    this.active = true;
    this.t = 0; this.shown = 0; this.f = 0; this.warm = 0; this.settle = 0; this.keys = ''; this.phase = '';
    this.tip = Math.floor(Math.random() * TIPS.length); this.tipT = 0;
    this.setTip();
    this.descend(0);
  }

  setTip() {
    const e = this.el.querySelector('.dl-tip');
    e.classList.remove('in'); void e.offsetWidth;
    e.textContent = TIPS[this.tip % TIPS.length];
    e.classList.add('in');
  }

  // the drop's picture at descent f (0 in orbit .. 1 over the street)
  descend(f) {
    const el = this.el, A = Math.exp(Math.log(ORBIT_KM) + (Math.log(END_KM) - Math.log(ORBIT_KM)) * f), K = this.K;
    this.A = A;
    const W = Math.max(innerWidth, innerHeight), cover = (W * 0.6) / (R * 256 + 128);
    // the imagery: each layer at its true size for the height; a sharper one takes over once it fills the screen
    const spin = -2.5 + 4 * f;
    for (let i = 0; i < this.layers.length; i++) {
      const L = this.layers[i], s = (L.m * K) / A;
      const o = i === 0 ? 1 : smooth(cover, cover * 1.35, s);
      L.el.style.opacity = o.toFixed(3);
      L.el.style.visibility = o > 0.001 && s < 60 ? 'visible' : 'hidden';
      if (o > 0.001) L.el.style.transform = `scale(${s.toFixed(4)})`;
    }
    el.querySelector('.dl-map').style.transform = `rotate(${spin.toFixed(2)}deg)`;
    // the cloud decks (only as much as the live weather has), coming up and passed through; a white-out as each
    // goes by. Decided once, high up: clouds don't appear out of nowhere when the forecast arrives late
    if (this.cover == null) {
      const w = sampleLocal(this.drop.lat, this.drop.lon);
      if (w || A < 60) {
        const c = w ? Math.max(0, Math.min(100, w.cloud)) : 0;
        this.cover = c;
        // the high deck from 15% cover, the low one from 50%: an overcast day is cloud all the way down
        this.deckK = [Math.max(0, (c - 15) / 85), Math.max(0, (c - 50) / 50)];
        DECKS.forEach((d, i) => { if (this.deckK[i] > 0.02) this.decks[i].style.backgroundImage = `url(${cloudDeck(d.seed, Math.round(6 + 26 * this.deckK[i]))})`; });
      }
    }
    let fog = 0;
    DECKS.forEach((d, i) => {
      const dist = A - d.h, e = this.decks[i], dk = this.deckK?.[i] ?? 0;
      if (dist <= 0.02 || dk <= 0.02) { e.style.opacity = '0'; return; }
      const px = (d.field * K) / dist;
      const o = smooth(40, 14, dist) * smooth(0.05, 1.6, dist);
      e.style.opacity = (o * (0.45 + 0.4 * dk)).toFixed(3);
      e.style.backgroundSize = `${px.toFixed(1)}px ${px.toFixed(1)}px`;
      e.style.transform = `rotate(${(spin * 1.4 + i * 37).toFixed(2)}deg)`;
      fog = Math.max(fog, dk * smooth(1.4, 0.15, dist) * smooth(-0.05, 0.12, dist));
    });
    el.querySelector('.dl-fog').style.opacity = (fog * 0.85).toFixed(3);
    // re-entry: the plasma round the edges and the streaks, strongest about 80 km up
    const heat = Math.exp(-(Math.log(A / 85) ** 2) / 0.55) * smooth(400, 300, A) + smooth(330, 412, A) * 0.12;
    el.style.setProperty('--heat', heat.toFixed(3));
    el.querySelector('.dl-streaks').style.opacity = clamp(heat * 1.1 + fog * 0.6).toFixed(3);
    // the sky: black space, then the blue of the air as you come down
    el.style.setProperty('--air', smooth(160, 25, A).toFixed(3));
  }

  // per frame, while active (the Earth view runs under it on idle input)
  update(dt, app) {
    if (!this.active) return;
    this.t += dt;
    const el = this.el;
    if ((this.tipT += dt) > 4.5) { this.tipT = 0; this.tip++; this.setTip(); }
    if (this.t > 1.4 && !el.classList.contains('locked')) { el.classList.add('locked'); el.querySelector('.dl-lock').textContent = 'TARGET LOCKED'; }
    const E = app.earthView;
    if (app.mode !== 'earth') { this.fall(dt, Math.min(0.15, this.t / 20)); if (this.t > 10) this.lift(); return; } // (the fade into Earth is still running)
    const st = E.loadState();
    const k = st.items.reduce((s, [, v]) => s + Math.min(1, v), 0) / st.items.length;
    this.shown += (k - this.shown) * Math.min(1, dt * 5);
    el.querySelector('.dl-bar i').style.width = `${(this.shown * 100).toFixed(1)}%`;
    el.querySelector('.dl-pct').textContent = `${String(Math.floor(this.shown * 100)).padStart(3, '0')}%`;
    // how far down: as far as the city has loaded (never faster than MIN_S allows, never back up), and a slow creep
    // so it never quite stops while a line is still coming in
    const ready = st.ready;
    this.fall(dt, ready ? Math.min(1, this.t / MIN_S) : Math.min(0.97, this.shown * 0.97, this.t / MIN_S));
    const A = this.A;
    el.querySelector('.dl-alt b').textContent = A >= 1 ? A.toFixed(1) : String(Math.round(A * 1000));
    el.querySelector('.dl-unit').textContent = A >= 1 ? 'KM' : 'M';
    const cloudy = (this.deckK?.[0] ?? 0) > 0.02;
    const phase = A > 120 ? 'DE-ORBIT BURN' : A > 30 ? 'RE-ENTRY' : A > 2.5 ? (cloudy ? 'THROUGH THE CLOUD' : 'DESCENT') : ready ? 'TOUCHDOWN' : 'FINAL APPROACH';
    if (phase !== this.phase) { this.phase = phase; el.querySelector('.dl-phase').textContent = phase; }
    const keys = st.items.map(([n, v]) => n + (v >= 1 ? 1 : Math.floor(v * 10))).join('|');
    if (keys !== this.keys) {
      this.keys = keys;
      el.querySelector('.dl-items').innerHTML = st.items.map(([n, v]) =>
        `<li class="${v >= 1 ? 'ok' : ''}"><i style="--k:${Math.min(1, v)}"></i><b>${n}</b><span>${v >= 1 ? 'READY' : v > 0 ? Math.floor(v * 100) + '%' : '···'}</span></li>`).join('');
    }
    if (this.t > HOLD_S) el.querySelector('.dl-go').hidden = false;
    if ((ready && this.f > 0.985) || this.t > GIVE_S) {
      // compile what's on screen under the curtain, let it run a moment (textures up, shadows and the crowd
      // settled), then lift it
      if (!this.warm) {
        this.warm = 1;
        el.querySelector('.dl-lock').textContent = 'DROPPING';
        try { app.renderer.compile(E.scene, E.camera); } catch { /* the first frames compile it instead */ }
        return;
      }
      if ((this.settle += dt) >= SETTLE_S) this.lift();
    }
  }

  fall(dt, target) {
    // (eased toward the target, a touch of creep, never back up)
    const goal = Math.max(this.f, target + 0.02 * Math.min(1, this.t / 30));
    this.f = Math.min(1, this.f + (goal - this.f) * Math.min(1, dt * 2.2));
    this.descend(this.f);
  }

  lift() {
    if (!this.active) return;
    this.active = false;
    const el = this.el;
    el.classList.add('out');
    setTimeout(() => { if (!this.active) el.hidden = true; }, 900);
  }
}

export const dropLoader = new DropLoader();
