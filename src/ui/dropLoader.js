// THE EARTH DROP'S LOADING SCREEN: from Eden's Earth Drop console the world streams in under a curtain (the terrain,
// the street map, the streets and buildings round you, a surveyed zone like Shibuya, and being set down), each line
// ticking off as it lands, so you step out into a city that's already there instead of watching it pop in.
// The curtain is the place itself from orbit: the satellite imagery the game draws the ground with (Sentinel-2
// cloudless, EOX), a mosaic centred on the drop point, slowly pushing in under a scan, a targeting reticle locking on
// to where you'll land and an altitude readout falling as the city loads. Once all of it is in, the scene's shaders
// are compiled under the curtain (the first frames would otherwise hitch), then it lifts. A slow line never holds you
// forever: after HOLD_S you can go anyway, and after GIVE_S it lifts by itself.
const MIN_S = 2.2;  // the curtain stays at least this long (the lock-on plays out)
const HOLD_S = 20;  // after this, a PLAY NOW button
const GIVE_S = 60;  // after this, it lifts whatever is still loading
const IMG_Z = 15, IMG_R = 2; // the mosaic: zoom, and tiles each way from the centre one (5 x 5)
const IMAGERY = (z, x, y) => `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/${z}/${y}/${x}.jpg`;
const ORBIT_KM = 412; // where Eden is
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
      <div class="dl-map"><div class="dl-tiles"></div></div>
      <div class="dl-grade"></div><div class="dl-grid"></div><div class="dl-scan"></div><div class="dl-lines"></div><div class="dl-vig"></div>
      <div class="dl-reticle"><i class="r1"></i><i class="r2"></i><i class="r3"></i><b></b><span class="dl-lock">ACQUIRING</span></div>
      <div class="dl-corner tl"></div><div class="dl-corner tr"></div><div class="dl-corner bl"></div><div class="dl-corner br"></div>
      <div class="dl-head">
        <div class="dl-kick"><i></i>EARTH DROP · EDEN → EARTH</div>
        <div class="dl-name"></div>
        <div class="dl-sub"></div>
      </div>
      <div class="dl-side">
        <div class="dl-alt"><small>ALTITUDE</small><b>412.0</b><small>KM</small></div>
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
    // the mosaic, the drop point in the middle of the screen
    const [fx, fy] = tileXY(drop.lat, drop.lon, IMG_Z), cx = Math.floor(fx), cy = Math.floor(fy), N = 2 ** IMG_Z, T = 256;
    const tiles = el.querySelector('.dl-tiles');
    tiles.innerHTML = '';
    for (let dy = -IMG_R; dy <= IMG_R; dy++) for (let dx = -IMG_R; dx <= IMG_R; dx++) {
      const y = cy + dy; if (y < 0 || y >= N) continue;
      const img = new Image();
      img.decoding = 'async'; img.alt = ''; img.crossOrigin = 'anonymous';
      img.onerror = () => img.remove();
      img.onload = () => img.classList.add('in');
      img.src = IMAGERY(IMG_Z, (((cx + dx) % N) + N) % N, y);
      img.style.left = `${(dx - (fx - cx)) * T}px`; img.style.top = `${(dy - (fy - cy)) * T}px`;
      tiles.appendChild(img);
    }
    el.querySelector('.dl-items').innerHTML = '';
    el.querySelector('.dl-go').hidden = true;
    el.querySelector('.dl-bar i').style.width = '0%';
    el.querySelector('.dl-lock').textContent = 'ACQUIRING';
    el.classList.remove('out', 'locked', 'go', 'city');
    el.hidden = false;
    void el.offsetWidth; el.classList.add('go'); // (restart the motion)
    this.active = true;
    this.t = 0; this.shown = 0; this.warm = 0; this.keys = ''; this.tip = Math.floor(Math.random() * TIPS.length); this.tipT = 0;
    this.setTip();
  }

  setTip() {
    const e = this.el.querySelector('.dl-tip');
    e.classList.remove('in'); void e.offsetWidth;
    e.textContent = TIPS[this.tip % TIPS.length];
    e.classList.add('in');
  }

  // per frame, while active (the Earth view runs under it on idle input)
  update(dt, app) {
    if (!this.active) return;
    this.t += dt;
    const el = this.el;
    if ((this.tipT += dt) > 4.5) { this.tipT = 0; this.tip++; this.setTip(); }
    if (this.t > 1.4 && !el.classList.contains('locked')) { el.classList.add('locked'); el.querySelector('.dl-lock').textContent = 'TARGET LOCKED'; }
    const E = app.earthView;
    if (app.mode !== 'earth') { if (this.t > 10) this.lift(); return; } // (the fade into Earth is still running)
    const st = E.loadState();
    const k = st.items.reduce((s, [, v]) => s + Math.min(1, v), 0) / st.items.length;
    this.shown += (k - this.shown) * Math.min(1, dt * 5);
    el.querySelector('.dl-bar i').style.width = `${(this.shown * 100).toFixed(1)}%`;
    el.querySelector('.dl-pct').textContent = `${String(Math.floor(this.shown * 100)).padStart(3, '0')}%`;
    // falling from Eden's orbit as the city comes in (eased: most of the height goes early)
    el.querySelector('.dl-alt b').textContent = (ORBIT_KM * (1 - this.shown) ** 2.2).toFixed(1);
    const keys = st.items.map(([n, v]) => n + (v >= 1 ? 1 : Math.floor(v * 10))).join('|');
    if (keys !== this.keys) {
      this.keys = keys;
      el.querySelector('.dl-items').innerHTML = st.items.map(([n, v]) =>
        `<li class="${v >= 1 ? 'ok' : ''}"><i style="--k:${Math.min(1, v)}"></i><b>${n}</b><span>${v >= 1 ? 'READY' : v > 0 ? Math.floor(v * 100) + '%' : '···'}</span></li>`).join('');
    }
    // the streets and buildings are in and you're down: the satellite view gives way to the city itself
    if (st.items.every(([n, v]) => v >= 1 || n === 'TERRAIN')) el.classList.add('city');
    if (this.t > HOLD_S) el.querySelector('.dl-go').hidden = false;
    if ((st.ready && this.t > MIN_S) || this.t > GIVE_S) {
      // compile what's on screen under the curtain, then lift it a frame later
      if (!this.warm) {
        this.warm = 1;
        el.querySelector('.dl-lock').textContent = 'DROPPING';
        try { app.renderer.compile(E.scene, E.camera); } catch { /* the first frames compile it instead */ }
        return;
      }
      this.lift();
    }
  }

  lift() {
    if (!this.active) return;
    this.active = false;
    const el = this.el;
    el.classList.add('out');
    setTimeout(() => { if (!this.active) el.hidden = true; }, 700);
  }
}

export const dropLoader = new DropLoader();
