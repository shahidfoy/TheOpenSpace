import { RES, RES_KEYS, BUILDINGS, TECHS, SHIPS, SKIFF, DRIVES, GOALS, MARKET } from '../data/economy.js';
import { BODIES, C_KMS, AU_KM, FIELDS } from '../data/bodies.js';
import { BODY, distKm, orbitTilt } from '../sim/orbits.js';
import { whereabouts } from '../sim/fleetOrders.js';
import * as S from '../sim/state.js';
import { backButton, haptic, notify } from '../telegram.js';
import { PLACES, ATTRIBUTION, gc, stormPlaces } from '../render/earthView.js';
import { live as liveWx, compass } from '../render/liveWeather.js';
import { TUTORIAL, isTouch } from './tutorial.js';
import { cyber, placeOf, CYBER_LAYERS, SOURCE_STYLE, describe, placeName } from '../render/cyberView.js';
import { US_STATES } from '../data/usStates.js';
import { groupOrigin } from '../data/ransomwareGroups.js';
import { COUNTRIES } from '../data/countries.js';
import { ArenaHud } from './arenaHud.js';
import { KitHud } from './kitHud.js';
import { CRAFTS } from '../render/models.js';
import { LIVERIES, FINISHES, ZONES, loadLivery, saveLivery } from '../render/mech/livery.js';
import { Minimap } from './minimap.js';
import { CityMap } from './cityMap.js';
import { PerfOverlay } from './perf.js';
import { audio } from '../audio/audio.js';
import { radio, STATIONS } from '../audio/radio.js';
import { photo } from './photoMode.js';
import { FightHud } from './fightHud.js';
import { KIND_COL } from '../render/drive/career.js';
import { CAR_PRICES } from '../render/drive/career.js';
import { PAINTS, GLOWS, VEH_NAME } from '../data/vehicles.js';
import { CONTACTS } from '../data/earthStory.js';
import { applyTokens, CARD, reduced } from './motion.js';
import { KINDS } from '../data/vending.js';
import { VEND_ICON, boostChips, vendPanel } from './vendUi.js';
import { cardHost, inventory } from './mythics.js';
import { icon, vehicleIcon, vehicleShot, CONTACT_ICON } from './icons.js';
import { PauseMenu } from './pauseMenu.js';
import { report } from './report.js';

const VIEW_NAMES = { chase: 'CHASE', free: 'FREE LOOK', cockpit: 'COCKPIT', flyby: 'FLY-BY', overhead: 'OVERHEAD', wide: 'WIDE' };

// Only touch the DOM when the markup actually changed.
function setHtml(el, html) {
  if (el._html !== html) { el._html = html; el.innerHTML = html; }
}

// ---------- formatting ----------
export function fmt(n) {
  n = +n || 0;
  const a = Math.abs(n);
  if (a >= 1e9) return (n / 1e9).toFixed(2) + 'B';
  if (a >= 1e6) return (n / 1e6).toFixed(2) + 'M';
  if (a >= 1e4) return (n / 1e3).toFixed(1) + 'k';
  if (a >= 100) return Math.floor(n).toString();
  if (a >= 10) return n.toFixed(1);
  return n.toFixed(2).replace(/\.?0+$/, '') || '0';
}
export function fmtDur(ms) {
  const s = Math.max(0, ms / 1000);
  if (s < 60) return `${s.toFixed(0)}s`;
  if (s < 3600) return `${(s / 60) | 0}m ${(s % 60) | 0}s`;
  if (s < 86400) return `${(s / 3600) | 0}h ${((s % 3600) / 60) | 0}m`;
  return `${(s / 86400) | 0}d ${((s % 86400) / 3600) | 0}h`;
}
// feed text (pulse names, hostnames, group names) goes into innerHTML
const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmtKm = (km) => (km < 1e6 ? `${fmt(km)} km` : `${(km / 1e6).toFixed(1)}M km`) + (km > AU_KM * 0.05 ? ` · ${(km / AU_KM).toFixed(2)} AU` : '');
const fmtDist = (m) => (m < 1000 ? `${m.toFixed(0)} m` : `${(m / 1000).toFixed(1)} km`);
const resIcon = (r) => (r === 'credits' ? '<b class="ic cr">₡</b>' : r === 'rp' ? '<b class="ic rp">◆</b>' : `<b class="ic" style="--c:${RES[r].color}">${RES[r].short}</b>`);
const kindName = { star: 'Star', planet: 'Planet', moon: 'Moon', dwarf: 'Dwarf planet' };
const TARGET_KIND = { junk: 'DERELICT HARDWARE', rocks: 'ASTEROID', ice: 'ICE BODY' };
const ago = (t) => {
  const m = Math.max(0, (Date.now() - Date.parse(t)) / 60000);
  return m < 1 ? `${Math.round(m * 60)} s ago` : m < 60 ? `${Math.round(m)} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
};
const pct = (k) => `${Math.max(0, Math.min(100, k * 100)).toFixed(1)}%`;

// The street teaches its controls one line at a time, where the action prompt stands: each goes away once you have done
// it, and for good after three visits (kept in the save). [the keys, what they do, id]
const TEACH = {
  foot: [[['W', 'A', 'S', 'D'], 'MOVE', 'move'], [['SHIFT'], 'SPRINT', 'sprint'], [['SPACE'], 'JUMP', 'jump'], [['W'], 'RUN AT A WALL TO CLIMB · AWAKENED, RUN UP IT', 'climb'], [['M'], 'MENU', 'menu']],
  car: [[['W', 'S'], 'DRIVE · BRAKE', 'gas'], [['A', 'D'], 'STEER', 'steer'], [['SPACE'], 'HANDBRAKE', 'hand'], [['SHIFT'], 'BOOST', 'boost'], [['.'], 'RADIO', 'radio']],
  board: [[['W', 'S'], 'PUSH · BRAKE', 'gas'], [['A', 'D'], 'STEER', 'steer'], [['SPACE'], 'OLLIE · LAND ON A RAIL TO GRIND', 'hand'], [['SHIFT'], 'SPRINT', 'boost']],
};
const DID = { foot: { KeyW: 'move', KeyA: 'move', KeyS: 'move', KeyD: 'move', ShiftLeft: 'sprint', ShiftRight: 'sprint', Space: 'jump', KeyM: 'menu' }, car: { KeyW: 'gas', KeyS: 'gas', KeyA: 'steer', KeyD: 'steer', ArrowUp: 'gas', ArrowDown: 'gas', ArrowLeft: 'steer', ArrowRight: 'steer', Space: 'hand', ShiftLeft: 'boost', ShiftRight: 'boost', Period: 'radio', Comma: 'radio' } };
// every street control, for the menu's CONTROLS page: [title, icon, [keys, what] for a keyboard, [button, what] for a thumb]
const CONTROLS = [
  ['ON FOOT', 'shoe', [['W A S D', 'Move'], ['Drag', 'Look round'], ['Shift', 'Sprint'], ['Alt', 'Walk'], ['Space', 'Jump · twice for a double jump'], ['W at a wall', 'Climb it, or run along it'], ['E', 'Take a car, board a train'], ['C', 'Camera'], ['O', 'Photo mode'], ['P', 'Phone'], ['M', 'Menu']],
    [['Stick', 'Move'], ['Drag', 'Look round'], ['SPRINT', 'Sprint'], ['▲', 'Jump · twice for a double jump'], ['Stick at a wall', 'Climb it, or run along it'], ['The orange prompt', 'Take a car, board a train'], ['MENU', 'Everything else']]],
  ['FIGHTING', 'crew', [['Click · J', 'Attack'], ['R', 'Close or far weapon'], ['E', 'Dash'], ['F · right click', 'Block: just before the hit, a parry'], ['Right click with a pistol', 'Aim'], ['Right click with a rifle', 'Scope · wheel to zoom'], ['B', 'Awakening'], ['Q', 'Ultimate'], ['L', 'Launcher'], ['Tab', 'Lock on'], ['1 2 3', 'Swap to a squad member']],
    [['Stick past its ring', 'Sprint'], ['ATTACK', 'Attack'], ['SWAP', 'Close or far weapon'], ['DASH', 'Dash'], ['BLOCK', 'Block: just before the hit, a parry. With a pistol: aim. With a rifle: scope'], ['AWAKEN', 'Awakening, when you can'], ['ULT', 'Ultimate, when it is ready']]],
  ['DRIVING', 'car', [['W S · ↑ ↓', 'Drive, brake and reverse'], ['A D · ← →', 'Steer'], ['Space', 'Handbrake: drift'], ['Shift', 'Boost'], [', .', 'Radio station'], ['E', 'Leave the car (once you have slowed)']],
    [['Stick', 'Push it the way you want to go · back to brake'], ['BRAKE', 'Brake, then reverse'], ['DRIFT', 'Handbrake'], ['BOOST', 'Boost'], ['GET OUT', 'Leave the car (once you have slowed)']]],
  ['IN THE AIR', 'plane', [['A D', 'Bank'], ['W S', 'Glider: bar · plane: throttle'], ['R F', 'Plane: pitch']], [['Stick', 'Bank and pitch'], ['EJECT', 'Leave it in your suit']]],
  ['ON THE FLYER', 'wheel', [['W A S D', 'Walk the capsule'], ['Space', 'Sit or stand'], ['Wheel', 'Look from outside'], ['E', 'Back to the ground']], [['Stick', 'Walk the capsule'], ['SIT · OUTSIDE', 'On the panel'], ['TO THE GROUND', 'At any height']]],
  ['ON A TRAIN', 'train', [['W A S D', 'Walk the car'], ['Space', 'Sit or stand'], ['Wheel', 'Look from outside'], ['E', 'Get off at a station']], [['Stick', 'Walk the car'], ['SIT · OUTSIDE', 'On the panel'], ['GET OFF', 'At a station, doors open']]],
];
// the credits, one line each: the string is one run of "Label: who · who" (earthView.js)
const CREDITS = () => ATTRIBUTION.split(/ · (?=[A-Z0-9][^·:]*:)/).map((l) => { const i = l.indexOf(':'); return `<p><b>${esc(l.slice(0, i))}</b>${esc(l.slice(i + 1))}</p>`; }).join('');
// what happens out in the street, or takes you off it: the menu gets out of the way first (at once, where the street itself goes)
const RIDDEN = new Set(['bicycle', 'moped', 'motorbike', 'policebike', 'skateboard']);
const LEAVE = { takeoff: 0, exitCar: 0, eject: 0, alight: 0, camView: 0, startRace: 0, endRace: 0, repairCar: 0, jobCancel: 0, deliverCar: 0, launchAir: 0, jobTake: 0, storyTake: 0, gpsTo: 0, gpsHome: 0, photo: 1, help: 1, toEden: 1, toOrbit: 1 };
const wide = (name) => (name.length > 12 ? ' long' : '');

const ICONS = {
  pilot: '<svg viewBox="0 0 24 24"><path d="M12 3 5 19l7-3.5 7 3.5z"/><path d="M12 3v12.5" fill="none"/></svg>',
  map: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="2.2"/><ellipse cx="12" cy="12" rx="9.5" ry="4" fill="none" transform="rotate(-14 12 12)"/><circle cx="20.5" cy="9.6" r="1.3"/></svg>',
  base: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" fill="none"/><rect x="10.5" y="3.5" width="3" height="17"/><path d="M3.5 12h17" fill="none"/></svg>',
  tech: '<svg viewBox="0 0 24 24"><path d="M9 3h6M10 3v6L4.5 19.5h15L14 9V3" fill="none"/><path d="M7.5 15h9" fill="none"/></svg>',
  fleet: '<svg viewBox="0 0 24 24"><path d="M3 9h10l3-3v12l-3-3H3z" fill="none"/><path d="M16 12h5" fill="none"/></svg>',
  market: '<svg viewBox="0 0 24 24"><path d="M4 18 9 12l4 3 7-9" fill="none"/><path d="M15 6h5v5" fill="none"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2" fill="none"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" fill="none"/></svg>',
};

// Map legend: a title, a one-line summary (shown collapsed on phones) and the full detail.
const legend = (title, sum, body) => `<button class="lg-head" data-act="mapInfo" aria-label="Toggle map details"><b>${title}</b><span class="lg-sum">${sum}</span><i class="chev"></i></button><div class="lg-body">${body}</div>`;

const TEMPLATE = `
<div class="top">
  <div class="top-row">
    <button class="loc" id="loc" data-open="base"></button>
    <div class="wallet"><span class="pill">${resIcon('credits')}<b id="w-cr">0</b></span><span class="pill">${resIcon('rp')}<b id="w-rp">0</b></span>
      <button class="icon-btn help" data-act="help" aria-label="How to play">?</button>
      <button class="icon-btn" data-open="settings" aria-label="Settings">${ICONS.gear}</button></div>
  </div>
  <div class="res-row" id="res-row"></div>
  <div class="voyage" id="voyage"></div>
  <button class="goal" id="goal" data-open="goals"></button>
  <div class="mapbar" id="mapbar">
    <div class="seg"><button data-act="mapView" data-arg="system">SYSTEM</button><button data-act="mapView" data-arg="drift">DRIFT</button><button data-act="mapView" data-arg="galaxy">GALAXY</button><button data-act="mapView" data-arg="cosmos">COSMOS</button><button data-act="mapView" data-arg="cyber">CYBER</button></div>
    <div class="seg opt" id="line-seg"><button data-act="mapLines" data-arg="constellations">CONSTELLATIONS</button><button data-act="mapLines" data-arg="orbits">ORBITS</button></div>
    <div class="seg opt" id="scale-seg"><button data-act="mapScale" data-arg="visible">ILLUSTRATIVE</button><button data-act="mapScale" data-arg="true">TRUE SCALE</button></div>
    <div class="seg cy-seg opt" id="cy-preset"><button data-act="cyPreset" data-arg="all">ALL</button><button data-act="cyPreset" data-arg="clear">NO CLOUDS</button><button data-act="cyPreset" data-arg="cables">CABLES ONLY</button><button data-act="cyPreset" data-arg="threats">THREATS ONLY</button></div>
    <div class="seg cy-seg opt" id="cy-layers">${CYBER_LAYERS.map((k) => `<button data-act="cyLayer" data-arg="${k}">${k.toUpperCase()}</button>`).join('')}</div>
    <div class="seg cy-seg opt" id="cy-sources"></div>
    <div class="maships" id="maships"></div>
    <div class="legend" id="legend"></div>
  </div>
</div>
<div class="pilot-hud" id="pilot-hud">
  <svg class="reticle" viewBox="0 0 100 100"><circle cx="50" cy="50" r="30"/><path d="M50 14v8M50 78v8M14 50h8M78 50h8"/><circle cx="50" cy="50" r="1.6" class="dot"/></svg>
  <div class="bracket" id="bracket"><i></i><i></i><i></i><i></i><div class="b-lab" id="b-lab"></div></div>
  <div class="markers" id="markers"></div>
  <div class="gauge cargo-g"><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="27" class="trk"/><circle cx="32" cy="32" r="27" class="val" id="cargo-arc"/></svg>
    <div class="g-txt"><b id="cargo-n">0</b><small id="cargo-l">/30 t</small></div><span class="g-cap" id="cargo-cap">HOLD</span></div>
  <div class="readout" id="spd"></div>
  <div class="dockline" id="dock"></div>
  <div class="zone" id="zone"></div>
  <button class="menu-btn" id="menu-btn" data-open="menu" aria-label="Menu">${icon('menu')}<b>MENU</b><kbd>M</kbd></button>
  <div class="mapw" id="mapw"><div class="mapc"><canvas class="radar" id="radar"></canvas></div><div class="mapn" id="mapn"></div></div>
  <div class="edges" id="edges"></div>
  <div class="teach" id="teach"></div>
  <div class="boosts" id="boosts" aria-live="polite"></div>
  <div class="drv" id="drv"><svg viewBox="0 0 220 120" aria-hidden="true"><path class="trk" d="M22 108A92 92 0 0 1 206 60"/><path class="rev" id="drv-rev" pathLength="100" d="M22 108A92 92 0 0 1 206 60"/><path class="red" pathLength="100" d="M22 108A92 92 0 0 1 206 60"/></svg><b id="drv-n">0</b><small>KM/H</small><i id="drv-g">N</i><div class="drv-hp" id="drv-hp"><i></i></div></div>
  <div class="fuel" id="fuel"><span id="grav"></span><div class="bar"><i id="fuel-b"></i></div></div>
  <button class="land" id="land" data-act="land"></button>
  <button class="craft-swap" id="craft-swap" data-act="craft"></button>
  <button class="enter-ship" id="enter-ship" data-act="enterShip" hidden></button>
  <button class="eden-home" id="eden-home" data-act="toEden" hidden title="Back aboard Eden"><small>RETURN</small>⌂ EDEN</button>
  <button class="cam-view" id="cam-view" data-act="camView"></button>
  <button class="hangar-btn" id="hangar-btn" data-open="hangar"><small>FRAME</small>HANGAR</button>
  <div class="earthnav" id="earthnav"></div>
  <div class="attrib" id="attrib" data-act="attrib" title="Data credits (tap to expand)"></div>
</div>
<div class="controls" id="controls">
  <div class="joy" id="joy"><div class="knob" id="knob"></div></div>
  <div class="btns">
    <button class="hold up" data-hold="up"><svg viewBox="0 0 24 24"><path d="M5 15l7-7 7 7" fill="none"/></svg></button>
    <button class="hold heavy" data-hold="down" hidden>AWAKEN</button>
    <button class="hold arc" data-hold="arc" hidden>ULT</button>
    <button class="hold guard" data-hold="guard" hidden>BLOCK</button>
    <button class="hold dodge" data-hold="dodge" hidden>DASH</button>
    <button class="hold launch" data-hold="launch" hidden>SWAP</button>
    <button class="hold boost" data-hold="boost">BOOST</button>
    <button class="hold mine" data-hold="mine"><span>MINE</span></button>
  </div>
  <div class="lens"><button data-lens="1.35" aria-label="Zoom out">−</button><button data-lens="0.74" aria-label="Zoom in">+</button></div>
  <div class="hint" id="hint"></div>
</div>
<nav class="nav" id="nav">
  <button data-mode="local">${ICONS.pilot}<span>PILOT</span></button>
  <button data-mode="map">${ICONS.map}<span>MAP</span></button>
  <button data-open="base">${ICONS.base}<span>BASE</span></button>
  <button data-open="tech">${ICONS.tech}<span>TECH</span></button>
  <button data-open="fleet">${ICONS.fleet}<span>FLEET</span></button>
  <button data-open="market">${ICONS.market}<span>MARKET</span></button>
</nav>
<section class="sheet" id="sheet">
  <div class="grip"></div>
  <header><button class="to-menu" data-open="menu" aria-label="Back to the menu">${icon('back')}</button><div><small id="sheet-kicker"></small><h2 id="sheet-title"></h2></div><button class="x" data-close>✕</button></header>
  <div class="sheet-body" id="sheet-body"></div>
</section>
<div class="toasts" id="toasts"></div>
<div class="overlay" id="overlay"></div>
<div class="fade" id="fade"></div>
`;

export class Hud {
  constructor(app) {
    this.app = app;
    const root = (this.root = document.getElementById('ui'));
    root.innerHTML = TEMPLATE;
    applyTokens();
    this.$ = (id) => document.getElementById(id);
    this.panel = null;
    this.acc = 1;
    this.sheetAcc = 0;
    this.escortSel = null;
    this.markerEls = [];

    app.input.bindJoystick(this.$('joy'), this.$('knob'));
    root.querySelectorAll('[data-hold]').forEach((el) => app.input.bindHold(el, el.dataset.hold));
    root.querySelectorAll('[data-lens]').forEach((el) => el.addEventListener('pointerdown', (e) => { e.preventDefault(); app.input.zoomBy(+el.dataset.lens); }));
    this.arenaHud = new ArenaHud(root);
    this.kitHud = new KitHud(root, app.input, root.querySelector('.controls .btns'));
    this.radar = new Minimap(this.$('radar'));
    this.perf = new URLSearchParams(location.search).has('perf') ? new PerfOverlay(root, app) : null;
    this.keyboard = matchMedia('(hover: hover) and (pointer: fine)').matches;
    this.pause = new PauseMenu(this, { names: VEH_NAME, esc, fmt });
    this.cityMap = new CityMap(this, { esc });
    cardHost({ fresh: () => { S.emit('changed'); this.renderSheet(); }, state: () => this.app.state, busy: () => (this.app.earthView.info?.fight?.fighting ? 'Not in the middle of a fight.' : ''), changed: (on) => { audio.play(on ? 'perfect' : 'kerb', { vol: 0.5 }); haptic('light'); S.emit('changed'); this.renderSheet(); } });

    root.addEventListener('click', (e) => {
      const t = e.target.closest('[data-open],[data-mode],[data-close],[data-act],[data-mate],[data-cls]');
      if (!t) return;
      haptic('light');
      if (this.pause.leaving) return;
      if (t.dataset.act in LEAVE && this.pause.active) { const { act, arg, arg2 } = t.dataset; this.leave(() => this.act(act, arg, arg2), LEAVE[act]); return; }
      if (t.dataset.act === 'report') { report(this.app); return; } // (over whatever is open, which stays as it is)
      if (t.dataset.act && this.panel?.startsWith('menu')) this.close();
      if (t.dataset.cls) this.pause.arm(t.dataset.cls);
      else if (t.dataset.mate !== undefined) this.pause.swap(+t.dataset.mate);
      else if (t.dataset.mode) this.go(t.dataset.mode);
      else if (t.dataset.open) this.panel === t.dataset.open ? this.close() : this.open(t.dataset.open);
      else if (t.dataset.close !== undefined) this.close();
      else this.act(t.dataset.act, t.dataset.arg, t.dataset.arg2);
    });

    // hangar colour pickers recolour the frame live
    root.addEventListener('input', (e) => {
      const z = e.target.dataset?.livery;
      if (!z) return;
      this.setLivery({ ...this.livery(), [z]: e.target.value, preset: null });
    });

    // B: board your ship / step out on EVA (in flight; in a fight it awakens, ui/input.js) · C: cycle camera views
    addEventListener('keydown', (e) => this.menuKeys(e), true);
    addEventListener('keydown', (e) => {
      if (!e.repeat && !this.panel && this.street()) this.did(e.code);
      if (e.repeat || this.panel || photo.active || document.body.classList.contains('title-on') || e.target.closest?.('input,textarea')) return;
      if (e.code === 'KeyB') this.act('craft');
      // out of a car on the key that takes one. (A moment later: the same press is also read as "take a car" on foot, and
      // would put you straight back in)
      else if (e.code === 'KeyE' && this.app.mode === 'earth' && this.app.earthView.drive.active && this.slow()) setTimeout(() => this.app.earthView.drive.active && this.act('exitCar'), 90);
      else if (e.code === 'KeyG' && this.app.canEnterShip()) this.act('enterShip');
      else if (e.code === 'KeyC') this.act('camView');
      else if (e.code === 'KeyO' && this.app.mode === 'earth') this.act('photo');
      else if (e.code === 'KeyP' && this.app.mode === 'earth' && !this.app.earthView.mission && (this.app.earthView.walk.active || this.app.earthView.drive.active)) this.open('phone');
      // the car radio: . next station, , previous (GTA's keys)
      else if ((e.code === 'Period' || e.code === 'Comma') && this.app.mode === 'earth' && this.app.earthView.drive.active) (e.code === 'Period' ? radio.next() : radio.prev());
    });
    // the station banner, top centre, as you tune in or a new song starts
    radio.onChange = (now) => this.radioBanner(now);

    S.onEvent((type, d) => {
      if (type === 'toast') this.toast(d.text, d.kind);
      else if (type === 'changed') this.dirty = true;
      else if (type === 'win') this.showWin();
    });
  }

  // ---------- actions from panels ----------
  act(a, arg, arg2) {
    const s = this.app.state;
    switch (a) {
      case 'build': S.build(s, s.presence, arg); break;
      case 'research': S.research(s, arg); break;
      case 'ship': S.buildShip(s, arg); break;
      case 'pickLaunch': this.open(`launch:${arg}`); return;
      case 'launch': S.launch(s, +arg, arg2); notify('success'); this.open('fleet'); return;
      case 'sell': S.sell(s, arg, arg2 === 'all' ? 1e9 : +arg2); break;
      case 'buy': S.buy(s, arg, +arg2); break;
      case 'teleport': this.close(); this.app.teleport(arg); return;
      case 'rejoin': this.close(); this.app.rejoinFleet(+arg || null); return;
      case 'leaveFleet': this.close(); this.app.leaveFleet(); return;
      case 'world': this.app.selectBody(arg); return;
      case 'locate': this.app.mapView.locate(arg === 'fleet' ? arg : +arg); this.syncNav(); return;
      case 'findFleet': this.close(); this.app.mapView.locate('fleet'); this.syncNav(); return;
      case 'launchTo': {
        const ship = S.dockedAt(s, s.presence).find((x) => x.type === arg2) || s.ships.find((x) => x.status === 'docked' && x.type === arg2);
        if (ship) { S.launch(s, ship.id, arg); notify('success'); }
        break;
      }
      case 'escort': {
        const id = +arg;
        this.escortSel.has(id) ? this.escortSel.delete(id) : this.escortSel.add(id);
        break;
      }
      case 'voyage': this.close(); notify('success'); this.app.startVoyage(arg, [...this.escortSel], arg2 !== 'stay'); return;
      case 'mapView': this.close(); this.app.mapView.setView(arg); this.syncNav(); return;
      case 'cyberPlace': this.open(`cyber:${arg}`); return;
      case 'mapScale': this.app.mapView.setScale(arg); this.syncNav(); return;
      case 'cyPreset': this.app.mapView.cyber.setPreset(arg); this.syncNav(); return;
      case 'cySource': {
        const c = this.app.mapView.cyber, src = cyber.sources.find((x) => x.id === arg);
        if (!src?.on) { this.open('cyber:sources'); return; }
        c.setSource(arg, !c.sourceOn(arg)); this.syncNav(); return;
      }
      case 'cyLayer': { const c = this.app.mapView.cyber; c.setLayer(arg, !c.layers[arg]); this.syncNav(); return; }
      case 'mapInfo': this.mapInfoOpen = !this.mapInfoOpen; this.$('mapbar').classList.toggle('open', this.mapInfoOpen); return;
      case 'mapLines': this.app.mapView.toggleLines(arg); this.syncNav(); return;
      case 'land': this.app.setMode(this.app.mode === 'surface' ? 'local' : 'surface'); return;
      case 'arena': { const sv = this.app.surfaceView; if (sv.arena.info.inside && sv.pilot.alive) sv.arena.start(); return; }
      case 'descend': this.app.setMode('earth'); return;
      case 'callCar': this.app.earthView.callCar(arg || 'sedan'); return;
      // (its own name: as 'launch' the fleet's launch above took it, and the glider never flew)
      case 'launchAir': this.app.earthView.launchFromFoot(arg); return;
      case 'eject': this.app.earthView.ejectAir(); return;
      case 'enterCar': this.app.earthView.enterParked(); return;
      case 'rideWith': this.app.together.rideWith(); return;
      case 'rideOff': this.app.earthView.walk.aboard?.out(); return;
      case 'takeStreet': this.app.earthView.takeStreet(); return;
      case 'takeCar': this.app.earthView.takeTraffic(); return;
      case 'jobTake': { const C = this.app.earthView.career, o = C.offerList[+arg]; if (o) { this.close(); C.start(o); } return; }
      case 'storyTake': { const C = this.app.earthView.career, m = C.story(), j = m && C.storyJob(m); if (j) { this.close(); C.start(j); } else S.emit('toast', { text: 'No places loaded around you yet · try again in a moment', kind: 'bad' }); return; }
      case 'jobCancel': this.app.earthView.career.cancel(); return;
      case 'jobsRefresh': this.app.earthView.career.offers(true); this.renderSheet(); return;
      case 'gpsTo': { const e = this.app.earthView, p = this.gpsList?.[+arg]; if (p) { e.gps.set({ x: p.x, z: p.z, name: p.name }); this.close(); S.emit('toast', { text: `GPS · ${p.name}`, kind: 'good' }); } return; }
      case 'gpsHome': { const e = this.app.earthView, h = e.career.homes()[+arg]; if (h) { e.gps.set({ x: h.x, z: h.z, name: 'Safehouse' }); this.close(); } return; }
      case 'gpsClear': this.app.earthView.gps.set(null); this.renderSheet(); return;
      case 'buyCar': this.app.earthView.career.buyCar(arg); this.renderSheet(); return;
      case 'custom': { const [type, what, hex] = arg.split(':'); this.app.earthView.career.customise(type, what, hex === 'off' ? null : parseInt(hex, 16)); this.renderSheet(); return; }
      case 'garageCar': this.open('phone:garage:' + arg); return;
      case 'radio': if (arg === 'next') radio.next(); else radio.tune(+arg); if (this.panel) this.renderSheet(); return;
      case 'deliverCar': this.close(); this.app.earthView.swapVehicle(arg); return;
      case 'buyHome': this.app.earthView.career.buyHome(); this.renderSheet(); return;
      case 'photo': this.close(); if (this.app.mode === 'earth') photo.open(this.app); return;
      case 'exitCar': this.app.earthView.exitCar(); return;
      case 'vend': this.app.earthView.openVend(); return;
      case 'vendBuy': { const r = this.app.earthView.buyVend(arg); if (r) { this.bought = r; this.boughtN = (this.boughtN || 0) + 1; } this.renderSheet(); return; }
      case 'sitDown': this.app.earthView.walk.sitDown(); return;
      case 'standUp': this.app.earthView.walk.standUp(); return;
      case 'board': this.app.earthView.boardTrain(); return;
      case 'lift': audio.play('kerb', { vol: 0.6 }); this.app.earthView.useLift(); return;
      case 'alight': this.app.earthView.alightTrain(); return;
      case 'arcadeIn': this.app.earthView.arcade.enter(); return;
      case 'arcadeUse': this.app.earthView.arcade.use(); return;
      case 'arcadeQuit': this.app.earthView.arcade.quit(); return;
      case 'arcadeOut': this.close(); this.app.earthView.arcade.leave(); return;
      case 'rideSit': this.app.earthView.ride.toggleSeat(); return;
      case 'rideView': this.app.earthView.ride.toggleOutside(); return;
      case 'startRace': this.app.earthView.drive.startRace(); return;
      case 'endRace': this.app.earthView.drive.endRace(false); return;
      case 'repairCar': this.app.earthView.drive.repair(); return;
      case 'landWalk': this.app.earthView.land(); return;
      case 'takeoff': this.app.earthView.takeOff(); return;
      case 'unstick': this.app.earthView.unstick(); return;
      case 'missions': this.close(); this.app.missions.open(); return;
      case 'friends': this.close(); this.app.together.open(); return;
      case 'missionQuit': this.close(); this.app.missions.quit(); return;
      case 'toEden': this.close(); this.app.returnToEden(); return;
      case 'toOrbit': this.app.hud.flash(); this.app.setMode('local'); this.toast('Back in orbit · Eden', 'good'); return;
      case 'earthTarget': this.app.earthView.setTarget(arg); this.close(); return;
      case 'autopilot': this.app.earthView.setAutopilot(!this.app.earthView.autopilot); return;
      case 'quality': this.app.setQuality(arg); break;
      case 'sound': audio.setMuted(arg === 'off'); audio.start(); this.dirty = true; break;
      case 'level': audio.setLevel(arg, +arg2); audio.start(); this.dirty = true; break;
      case 'attrib': this.$('attrib').classList.toggle('open'); return;
      case 'camView': {
        const v = this.app.mode === 'earth' ? this.app.earthView : this.app.mode === 'local' ? this.app.localView : null;
        if (!v) return;
        const name = v.cycleView();
        const voyage = this.app.mode === 'local' && this.app.localView.mode === 'voyage';
        const tips = {
          chase: 'Chase camera', free: 'Free look · drag to orbit, scroll or pinch to zoom',
          cockpit: this.app.mode === 'earth' ? "Pilot's eye · drag to look around" : "Pilot's eye",
          flyby: 'Fly-by camera · watch yourself streak past', overhead: 'Overhead · scroll or pinch to zoom',
          wide: voyage ? 'Wide shot · the whole convoy' : 'Wide shot · the station and you',
        };
        this.toast(`${VIEW_NAMES[name]} · ${tips[name]}`, '');
        this.syncView();
        return;
      }
      case 'enterShip': if (this.app.canEnterShip()) { this.close(); this.app.setMode('ship'); } return;
      case 'craft': {
        const lv = this.app.localView, st = lv.swapState();
        if (!st || this.app.mode !== 'local') return;
        if (!st.ok) {
          this.toast(st.board ? `Fly to your ship to board · ${fmtDist(st.dist)} to go (follow the YOUR SHIP marker)` : `Come within docking range of the station to step out · ${fmtDist(st.dist)}`, '');
          return;
        }
        const k = s.craft === 'skiff' ? 'frame' : 'skiff';
        this.app.setCraft(k);
        this.swapReady = true; // you step out right beside the ship: no "in reach" toast for that
        this.syncCraft();
        haptic('medium');
        const voyage = lv.mode === 'voyage';
        this.toast(k === 'skiff' ? `Aboard the ${CRAFTS.skiff}${voyage ? ' · flying with the convoy' : ' · cleared to depart'}`
          : `EVA in the ${CRAFTS.frame} · your ship is holding ${voyage ? 'formation' : 'at the berth'} · fly back and tap BOARD (B)`, 'good');
        return;
      }
      case 'scale': S.setTimeScale(s, +arg); this.toast(`Time warp ×${arg}`); break;
      case 'reset':
        if (confirm('Erase your save and start over?')) this.app.resetGame();
        return;
      case 'start': s.seenIntro = true; this.app.save(); this.showTutorial(0); return;
      case 'help': this.close(); this.showTutorial(0); return;
      case 'report': report(this.app); return;
      case 'tutNext': this.tutStep < TUTORIAL.length - 1 ? this.showTutorial(this.tutStep + 1) : this.endTutorial(); return;
      case 'tutBack': this.showTutorial(Math.max(0, this.tutStep - 1)); return;
      case 'tutGo': this.showTutorial(+arg); return;
      case 'tutDevice': this.tutDevice = arg; this.showTutorial(this.tutStep); return;
      case 'tutEnd': this.endTutorial(); return;
      case 'closeWin': this.$('overlay').classList.remove('show'); return;
      case 'livery': this.setLivery({ ...LIVERIES[arg], preset: arg }); break;
      case 'liveryFinish': this.setLivery({ ...this.livery(), finish: arg, preset: null }); break;
      case 'liveryMetal': { const l = this.livery(), m = l.metals || ''; this.setLivery({ ...l, metals: m.includes(arg) ? m.replace(arg, '') : m + arg, preset: null }); break; }
    }
    this.renderSheet();
  }

  // the space tabs and the menu's own. (PILOT down in the street: up into your craft. It is Earth flight that is going on
  // here, so going back to the flight you were on went nowhere at all)
  go(mode) {
    const street = this.street();
    this.leave(() => { this.close(); if (mode !== 'local') this.app.setMode(mode); else if (street) this.act('toOrbit'); else this.app.resumePilot(); }, true);
  }
  // out of the menu, and then: once he has jumped back into the street, or at once
  leave(then, instant) {
    if (!this.pause.active) { then(); return; }
    this.close(); this.pause.close(then);
    if (instant) this.pause.finish();
  }

  open(panel) {
    if (panel.startsWith('vend')) this.bought = null;
    if (panel.startsWith('body:') && this.panel !== panel) this.escortSel = null;
    if (panel === 'hangar' && this.app.mode === 'surface') {
      // swing the camera round to look the frame in the face while you paint it
      const sv = this.app.surfaceView;
      sv.camYaw = sv.pilot.yaw + 0.45; sv.camDist = 12; sv.camPitch = 0.1;
    }
    this.panel = panel;
    this.cityMap.close();
    if (panel === 'citymap') { // (all of the streets round you, over the whole screen: cityMap.js)
      this.$('sheet').classList.remove('open'); this.root.classList.add('sheet-open');
      backButton(true, () => this.open('menu'));
      this.pause.sub(panel); this.cityMap.open(); this.syncNav();
      return;
    }
    if (panel === 'menu') { // (drawn over the whole screen: pauseMenu.js)
      this.done('menu');
      this.$('sheet').classList.remove('open'); this.root.classList.add('sheet-open');
      document.exitPointerLock?.();
      backButton(true, () => this.close());
      this.pause.open();
      this.syncNav();
      return;
    }
    if (this.pause.active) this.pause.sub(panel);
    this.$('sheet').classList.add('open');
    this.renderSheet(true);
    backButton(true, () => this.close());
    this.root.classList.add('sheet-open');
    document.exitPointerLock?.(); // (aiming holds the mouse: a panel needs it back)
    if (this.pause.active && !isTouch()) (this.$('sheet-body').querySelector('button:not(:disabled)') || this.$('sheet').querySelector('.to-menu'))?.focus({ preventScroll: true });
    this.syncNav();
  }
  close() {
    if (this.$('sheet').contains(document.activeElement)) document.activeElement.blur(); // (or Space presses it again)
    this.panel = null; this.cityMap.close();
    this.$('sheet').classList.remove('open');
    this.root.classList.remove('sheet-open');
    this.pause.close();
    backButton(false);
    if (this.app.mapView) this.app.mapView.select(null);
    this.syncNav();
  }
  // Camera view chip: which view you're in, tap (or C) for the next one.
  syncView() {
    const el = this.$('cam-view'), m = this.app.mode;
    const v = m === 'earth' ? this.app.earthView : m === 'local' ? this.app.localView : null;
    el.hidden = !v;
    if (v) setHtml(el, `<small>CAMERA</small>◎<span class="cv-name"> ${VIEW_NAMES[v.view]}</span>${isTouch() ? '' : ' <kbd>C</kbd>'}`);
    if (v) el.setAttribute('aria-label', `Camera view: ${VIEW_NAMES[v.view]}`);
  }

  // Always visible while flying: it says whether you can get in or out right now, and if not, how
  // far you have to go. Bright and pulsing when the swap is available.
  syncCraft() {
    const el = this.$('craft-swap'), lv = this.app.localView, st = lv.swapState();
    const show = this.app.mode === 'local' && !!st;
    el.hidden = !show;
    if (!show) { this.swapReady = false; return; }
    const voyage = lv.mode === 'voyage', key = isTouch() ? '' : '<kbd>B</kbd>';
    const html = st.board
      ? (st.ok ? `<small>YOUR SHIP · IN REACH</small>▲ BOARD SHIP ${key}` : `<small>YOUR SHIP · ${fmtDist(st.dist)}</small>FLY TO SHIP TO BOARD`)
      : (st.ok ? `<small>${voyage ? 'SHIP HOLDS FORMATION' : 'DOCKING RANGE'}</small>⬢ EXIT SHIP · EVA ${key}` : `<small>STATION · ${fmtDist(st.dist)}</small>EVA AT THE STATION`);
    setHtml(el, html);
    el.classList.toggle('ready', st.ok);
    // in the ship, away from the station: nothing to do yet (phones hide it to save room)
    el.classList.toggle('idle', !st.ok && !st.board);
    // say so once when the ship comes within reach
    if (st.board && st.ok && !this.swapReady) this.toast(`Your ship is in reach · tap BOARD SHIP${key ? ' or press B' : ''}`, 'good');
    this.swapReady = st.ok;
  }
  syncNav() {
    this.syncCraft();
    const mode = this.app.mode === 'map' ? 'map' : 'local'; // PILOT covers orbit, surface and Earth flight
    this.root.querySelectorAll('#nav button').forEach((b) => {
      b.classList.toggle('active', b.dataset.mode ? b.dataset.mode === mode && !this.panel : b.dataset.open === this.panel);
    });
    const voyage = this.app.mode === 'local' && this.app.localView.mode === 'voyage';
    this.root.classList.toggle('mode-pilot', this.app.mode !== 'map');
    this.root.classList.toggle('mode-surface', this.app.mode === 'surface');
    this.root.classList.toggle('mode-ship', this.app.mode === 'ship');
    this.root.classList.toggle('mode-map', this.app.mode === 'map');
    this.root.classList.toggle('mode-voyage', voyage);
    const earth = this.app.mode === 'earth';
    this.root.classList.toggle('mode-earth', earth);
    if (!earth) { this.root.classList.toggle('earth-foot', this.sim()); this.root.classList.remove('earth-ride', 'mode-drive'); } // (going home from the street left its fighting pad on in space)
    const surf = this.app.mode === 'surface';
    this.$('eden-home').hidden = !(earth || surf || voyage);
    this.root.querySelector('.hold.mine span').textContent = earth ? (this.app.earthView.walk.active ? 'ATTACK' : 'BRAKE') : surf || this.sim() ? 'ATTACK' : voyage ? 'SALVAGE' : 'MINE';
    this.root.querySelector('.hold.boost').textContent = surf || this.sim() || (earth && this.app.earthView.walk.active) ? 'SPRINT' : 'BOOST';
    const at = this.$('attrib'); at.textContent = earth ? ATTRIBUTION : ''; at._html = null;
    this.$('hint').textContent = earth
      ? 'Stick: turn and climb · ▲ throttle · BOOST burn · BRAKE · drag to look'
      : surf
      ? 'Stick to run · ▲ jump / double jump / hold to fly · SPRINT in the air = rocket boost · SLASH deposits · on the Moon, walk onto the arena grid to fight'
      : voyage ? 'Fleet on autopilot · fly around your convoy · real space is empty between worlds'
        : 'Drag to steer · stick to fly · hold MINE on salvage and rock';
    const v = this.app.mapView?.view || 'system';
    const sm = this.app.mapView?.scaleMode || 'visible';
    this.root.querySelectorAll('.mapbar .seg button').forEach((b) => b.classList.toggle('on', b.dataset.act === 'mapScale' ? b.dataset.arg === sm : b.dataset.arg === v));
    this.$('scale-seg').style.display = v === 'system' ? '' : 'none';
    this.$('line-seg').style.display = v === 'system' || v === 'drift' ? '' : 'none';
    const sh = this.app.mapView?.show || {};
    this.root.querySelectorAll('#line-seg button').forEach((b) => b.classList.toggle('on', !!sh[b.dataset.arg]));
    const cy = this.app.mapView?.cyber;
    this.$('cy-preset').style.display = this.$('cy-layers').style.display = this.$('cy-sources').style.display = v === 'cyber' ? '' : 'none';
    if (cy) {
      const p = cy.preset();
      this.root.querySelectorAll('#cy-preset button').forEach((b) => b.classList.toggle('on', b.dataset.arg === p));
      this.root.querySelectorAll('#cy-layers button').forEach((b) => b.classList.toggle('on', !!cy.layers[b.dataset.arg]));
      // one toggle per source; sources waiting for an API key show dimmed and open the sources panel
      const html = cyber.sources.map((x) => `<button data-act="cySource" data-arg="${x.id}" class="${x.on ? '' : 'nokey'}" style="--sc:${SOURCE_STYLE[x.id]?.css || '#fff'}" title="${x.name}: ${x.what}${x.on ? '' : ` (needs ${x.key})`}">${SOURCE_STYLE[x.id]?.short || x.id.toUpperCase()}</button>`).join('');
      if (this.cySrcHtml !== html) this.$('cy-sources').innerHTML = this.cySrcHtml = html;
      this.root.querySelectorAll('#cy-sources button:not(.nokey)').forEach((b) => b.classList.toggle('on', cy.sourceOn(b.dataset.arg)));
    }
    this.$('mapbar').classList.toggle('open', !!this.mapInfoOpen);
    this.$('legend').innerHTML = v === 'drift'
      ? legend('THE SUN LEADS · REAL TIME', 'Every world where it is right now', 'Every world is where it is right now. The trails are the real corkscrews they carved over recent years as the Sun hauls everything toward Cygnus at 230 km/s (helix pitch ~8x compressed). <span id="drift-km"></span>')
      : v === 'galaxy' ? legend('THE MILKY WAY AS MAPPED TODAY', 'Disc, bulge and halo · drag to tilt', 'Thin but not flat: a ~1,000 ly thin disc inside a thicker one, a warped and flaring edge, a peanut-shaped bulge 10,000 ly tall and a halo of globular clusters. The Sun bobs through the disc every ~65 million years (bob drawn 5x taller). Drag to tilt.')
        : v === 'cyber' ? this.cyberLegend()
        : v === 'cosmos' ? legend('THE OBSERVABLE UNIVERSE', 'Real directions · log-scale distances', 'Real directions and distances (log scale): the Local Group, Virgo Cluster, the Great Attractor, Shapley Supercluster, out to the cosmic microwave background 46.5 billion ly away. Faint filaments are illustrative.')
          : sm === 'true' ? legend('TRUE SCALE · REAL SIZES, REAL DISTANCES', 'Nothing exaggerated · 1 AU = 40 units', 'Nothing exaggerated: 1 AU = 40 units. The Sun is 1.39 million km across, yet Earth is a speck 0.0017 wide 40 units away. Tap a world to zoom down to it; pinch out to feel the emptiness.')
          : legend('REAL ORBITS, REAL SKY', 'Real orbits · 25,700 real stars', 'Planets on their real inclined orbits (drop lines to the ecliptic). The background is the real sky: 25,700 catalogue stars at true positions and colours, constellations and the Milky Way.');
  }

  radioBanner(now) {
    if (!this.radioEl) { this.radioEl = document.createElement('div'); this.radioEl.className = 'radio-banner'; document.body.appendChild(this.radioEl); }
    const el = this.radioEl;
    el.style.setProperty('--tone', now ? now.station.tone : '#888');
    el.innerHTML = now ? `<b>${now.station.name}</b><i>${now.station.freq}</i><span>${esc(now.track.artist)} · ${esc(now.track.title)}</span>` : '<b>RADIO OFF</b>';
    el.classList.remove('out'); void el.offsetWidth; el.classList.add('in');
    clearTimeout(this.radioT); this.radioT = setTimeout(() => el.classList.add('out'), 3600);
  }

  toast(text, kind = '') {
    const box = this.$('toasts');
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.textContent = this.street() ? String(text).replace(/\p{Extended_Pictographic}\uFE0F?\s*|⌂\s*/gu, '') : text; // (no emoji in the street's print)
    box.appendChild(el);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => el.classList.add('out'), 3200);
    setTimeout(() => el.remove(), 3700);
  }

  flash() {
    const f = this.$('fade');
    f.classList.remove('go');
    void f.offsetWidth;
    f.classList.add('go');
  }

  // ---------- per-frame ----------
  frame(dt) {
    const s = this.app.state;
    (this.fightHud ||= new FightHud(this.app)).frame();
    this.pause.pad();
    this.acc += dt;
    this.sheetAcc += dt;
    if (this.acc > 0.25) {
      this.acc = 0;
      this.updateTop();
      if (this.app.mode === 'map') this.updateDriftCounter();
      const voyage = this.app.mode === 'local' && this.app.localView.mode === 'voyage';
      if (voyage !== this.root.classList.contains('mode-voyage')) this.syncNav();
      // down on the street the space HUD (cargo, the orbital objective) gives way to a radar
      this.setSim(this.sim()); this.setStreet(this.street() || this.sim());
    }
    if (this.street()) this.streetFrame(dt);
    else this.kitOn = this.sim() ? this.simKit() : null;
    this.perf?.frame(dt);
    // (the hangar holds live colour pickers: re-rendering it would close them mid-drag)
    if (this.panel && ((this.sheetAcc > 1 && this.panel !== 'hangar' && !this.panel.startsWith('menu')) || this.dirty)) this.renderSheet();
    if (this.app.mode === 'map' && this.app.mapView.view === 'cyber' && (this.cyAcc = (this.cyAcc || 0) + dt) > 2) { this.cyAcc = 0; this.$('legend').innerHTML = this.cyberLegend(); }
    this.syncView();
    if (this.app.mode !== 'earth' && this.wantedEl) this.wantedEl.style.display = 'none';
    if (this.app.mode === 'earth') this.updateEarth();
    else if (this.app.mode !== 'map' && this.app.mode !== 'ship') this.updatePilot();
    // inside the station's docking range: offer to go aboard the mothership
    const es = this.$('enter-ship'), canEnter = this.app.canEnterShip();
    if (es.hidden === canEnter) {
      es.hidden = !canEnter;
      if (canEnter) setHtml(es, `<small>DOCKING RANGE</small>⬢ ENTER ${BODY[s.presence].base.toUpperCase()}${isTouch() ? '' : ' <kbd>G</kbd>'}`);
    }
    this.kitHud.update(this.app.mode === 'surface' ? this.app.surfaceView.pilot?.kit : this.kitOn, !this.kitOn ? null : this.sim() ? (this.app.shipView.mechActive ? null : this.app.shipView.sword?.temporal) : this.app.earthView.walk.sword?.temporal);
    if (this.app.mode === 'surface') this.arenaHud.update(this.app.surfaceView, this.keyboard);
    else if (this.app.mode === 'ship' && this.app.shipView.mechActive && this.app.shipView.arenaView) this.arenaHud.update(this.app.shipView.arenaView, this.keyboard);
    else this.arenaHud.hide();
    if (s.won && !this.winShown) this.showWin();
  }

  updateDriftCounter() {
    const el = document.getElementById('drift-km'), mv = this.app.mapView;
    if (!el || mv.view !== 'drift') return;
    const sec = (S.simNow(this.app.state) - mv.driftT0) / 1000;
    el.innerHTML = `<br><em class="live">Since you opened this view the Sun has carried you ${fmt(sec * 230)} km.</em>`;
  }

  updateTop() {
    const s = this.app.state, base = s.bases[s.presence], body = BODY[s.presence];
    const aboard = this.app.localView.mode === 'voyage' && this.app.mode !== 'map' && S.rideOf(s);
    this.$('w-cr').textContent = fmt(s.wallet.credits);
    this.$('w-rp').textContent = fmt(s.wallet.rp);
    const cap = S.capOf(base), rates = base._rates || {};
    this.$('res-row').innerHTML = RES_KEYS.filter((r) => base.store[r] >= 0.5 || rates[r] || ['ore', 'metal', 'silicon', 'ice'].includes(r))
      .map((r) => `<span class="chip ${base.store[r] >= cap - 0.5 ? 'full' : ''}" style="--c:${RES[r].color}"><i></i><em>${RES[r].short}</em><b>${fmt(base.store[r])}</b>${rates[r] ? `<small class="${rates[r] < 0 ? 'neg' : ''}">${rates[r] > 0 ? '+' : ''}${fmt(rates[r])}</small>` : ''}</span>`)
      .join('');
    const p = base._power || { f: 1, prod: 0, use: 0 };
    const pk = p.use ? Math.min(1, p.prod / p.use) : 1;
    this.$('loc').innerHTML = aboard
      ? `<span class="loc-k">IN TRANSIT</span><span class="loc-n">${BODY[aboard.from].name} → ${BODY[aboard.to].name}</span><span class="loc-s">uplink base · ${body.base}</span>`
      : `<span class="loc-k">${kindName[body.kind].toUpperCase()} · ${body.name.toUpperCase()}</span><span class="loc-n">${body.base}</span><span class="loc-s ${p.f < 1 ? 'low' : ''}"><span class="pbar"><i style="width:${pct(pk)}"></i></span>${fmt(p.prod)}/${fmt(p.use)} MW${p.f < 1 ? ' · BROWNOUT' : ''}</span>`;
    const g = GOALS[s.goalIdx];
    this.$('goal').innerHTML = g ? `<span class="g-k">OBJECTIVE ${s.goalIdx + 1}/${GOALS.length}</span><span class="g-t">${g.title}</span><span class="g-x">${g.text}</span>` : '<span class="g-k">ALL OBJECTIVES COMPLETE</span><span class="g-t">The solar system is yours</span>';
    this.updateVoyageBanner(); this.updateMapShips();
  }

  // the map's list of everywhere your ships are, each with a way straight there
  updateMapShips() {
    const el = this.$('maships'), on = this.app.mode === 'map' && this.app.mapView.view === 'system', L = on ? whereabouts(this.app.state) : [], t = S.simNow(this.app.state);
    el.hidden = !L.length; if (!L.length) return;
    setHtml(el, `<b>YOUR SHIPS</b>${L.map((x) => {
      const say = `<span>${x.name}</span><small>${x.kind === 'dock' ? (x.n ? `${x.n} docked` : 'home') : `→ ${BODY[x.to].name} · <i></i>`}</small>`;
      return `<div class="ms">${x.kind === 'dock' ? `<button class="ms-n" data-act="world" data-arg="${x.id}">${say}</button>` : `<button class="ms-n" data-act="locate" data-arg="${x.id}">${say}</button>`}${x.here ? '<em>YOU ARE HERE</em>' : this.jumpBtn(x, 'btn sm')}</div>`;
    }).join('')}`);
    const T = L.filter((x) => x.arrive); el.querySelectorAll('small i').forEach((e, i) => { e.textContent = fmtDur(T[i].arrive - t); });
  }
  jumpBtn(x, cls, text = 'JUMP') {
    const [act, arg] = x.kind === 'fleet' ? ['rejoin', ''] : x.kind === 'trip' ? ['rejoin', x.id] : x.id === 'earth' && this.app.state.aboard ? ['toEden', ''] : ['teleport', x.id];
    return `<button class="${cls}" data-act="${act}" data-arg="${arg}">${text}</button>`;
  }
  // a ship picked on the map
  pFlight(id) {
    const s = this.app.state, t = S.simNow(s), x = whereabouts(s).find((q) => String(q.id) === id);
    if (!x) return { title: 'Landed', kicker: 'Your ships', html: '<p class="note">This ship has reached its world.</p>' };
    const k = Math.min(1, (t - x.depart) / Math.max(1, x.arrive - x.depart));
    return { title: x.name, kicker: `${BODY[x.from].name} → ${BODY[x.to].name}`, html: `<div class="vcard"><div class="v-bar"><i style="width:${pct(k)}"></i></div><div class="v-f"><span>ETA ${fmtDur(x.arrive - t)}</span><span>${fmtKm(distKm(x.from, x.to, t) * (1 - k))} to go</span></div>
      ${x.here ? '<button class="btn big ghost" data-act="leaveFleet">LEAVE · IT FLIES ON</button>' : this.jumpBtn(x, 'btn big', 'JUMP THERE')}</div><p class="note">It flies on by itself whether you are there or not. Come and go as you like.</p>` };
  }

  updateVoyageBanner() {
    const s = this.app.state, v = S.rideOf(s) || s.voyage, el = this.$('voyage');
    if (!v) { el.classList.remove('show'); return; }
    const t = S.simNow(s), k = (t - v.depart) / (v.arrive - v.depart);
    const aboard = s.aboard;
    const lv = this.app.localView;
    el.classList.add('show');
    // the skeleton (with its buttons) is only rebuilt when it changes; rebuilding a button
    // between pointer-down and pointer-up swallows the click. Live numbers are patched in.
    const map = this.app.mode === 'map';
    setHtml(el, `<div class="v-h"><span class="v-k">◆ AUTOPILOT</span><span class="v-r">${BODY[v.from].name} → <b>${BODY[v.to].name}</b></span><span class="v-eta"></span></div>
      <div class="v-bar"><i></i></div>
      <div class="v-f"><span>${fmt(v.kms)} km/s</span><span>${v.trip ? v.name : v.escorts.length ? `${v.escorts.length + 1} ships` : 'solo'}</span>
      ${map ? '<button class="btn sm ghost" data-act="findFleet">◆ LOCATE</button>' : ''}${aboard ? '<span class="v-z"></span><button class="btn sm ghost" data-act="leaveFleet">LEAVE FLEET</button>' : '<button class="btn sm" data-act="rejoin">JOIN FLEET</button>'}</div>`);
    el.querySelector('.v-eta').textContent = fmtDur(v.arrive - t);
    el.querySelector('.v-bar i').style.width = pct(k);
    const z = el.querySelector('.v-z');
    if (z) z.textContent = lv.mode === 'voyage' && !map ? lv.info.zone : ''; // (on the map its buttons need the room)
  }

  updatePilot() {
    const surf = this.app.mode === 'surface';
    const lv = this.app.localView;
    const info = (surf ? this.app.surfaceView : lv).info;
    this.syncCraft();
    const tgt = info.target;
    const br = this.$('bracket');
    if (tgt && !surf && tgt.on) {
      br.style.display = 'block';
      br.style.transform = `translate(${tgt.x}px, ${tgt.y}px)`;
      br.style.setProperty('--sz', `${tgt.size}px`);
      this.$('b-lab').innerHTML = `<span style="color:${RES[tgt.res].color}">${RES[tgt.res].name.toUpperCase()}</span><em>${tgt.item || TARGET_KIND[tgt.kind] || ''} · ${tgt.dist.toFixed(0)} m</em><div class="bar"><i style="width:${pct(tgt.hp)}"></i></div>`;
    } else if (tgt && surf) {
      br.style.display = 'block';
      br.style.transform = `translate(${innerWidth / 2}px, ${innerHeight * 0.46}px)`;
      br.style.setProperty('--sz', '70px');
      this.$('b-lab').innerHTML = `<span style="color:${RES[tgt.res].color}">${RES[tgt.res].name.toUpperCase()} DEPOSIT</span><em>${tgt.dist.toFixed(0)} m</em><div class="bar"><i style="width:${pct(tgt.hp)}"></i></div>`;
    } else br.style.display = 'none';

    this.updateMarkers(surf ? [] : info.markers || []);

    const capK = info.cargo / info.cap;
    const arc = this.$('cargo-arc');
    arc.style.strokeDasharray = `${(capK * 169.6).toFixed(1)} 170`;
    arc.classList.toggle('full', capK >= 1);
    this.$('cargo-n').textContent = info.cargo;
    this.$('cargo-l').textContent = `/${info.cap} t`;
    this.$('cargo-cap').textContent = surf ? 'HOPPER' : info.voyage ? 'FLEET HOLD' : 'HOLD';
    const range = info.dockRange || 18;
    this.$('dock').textContent = info.voyage ? (info.tether > 0.85 ? 'AUTOPILOT TETHER · RETURNING' : '') : info.cargo ? (info.dock < range ? 'UNLOADING…' : `${surf ? 'PAD' : 'DOCK'} ${fmtDist(info.dock)}`) : '';
    this.$('spd').innerHTML = surf
      ? `<b>${(info.speed * 3.6).toFixed(0)}</b><small>KM/H</small><span>ALT ${info.alt.toFixed(1)} m</span>`
      : `<b>${(info.speed * 3.6).toFixed(0)}</b><small>KM/H REL</small>${info.voyage ? `<span>${fmt(this.app.state.voyage?.kms || 0)} km/s cruise</span>` : ''}`;
    this.$('zone').textContent = !surf && !info.voyage ? info.zone : '';
    if (surf) {
      this.$('grav').textContent = `JET ${info.fuel.toFixed(0)}% · g ${info.g} m/s²`;
      this.$('fuel-b').style.width = `${info.fuel}%`;
    }
    const land = this.$('land');
    const can = this.app.canLand(), desc = this.app.canDescend();
    land.style.display = can || surf || desc ? '' : 'none';
    land.dataset.act = desc && !surf ? 'descend' : 'land';
    land.disabled = false;
    if (desc && !surf) { const g = this.app.localView.info.descent; setHtml(land, g ? `⬇ DESCEND HERE<small> · ${Math.abs(g.lat).toFixed(1)}°${g.lat >= 0 ? 'N' : 'S'} ${Math.abs(g.lon).toFixed(1)}°${g.lon >= 0 ? 'E' : 'W'}</small>` : '⬇ DESCEND TO EARTH'); }
    else if (can || surf) setHtml(land, surf ? '⬆ RETURN TO ORBIT' : `⬇ DEPLOY MECH · ${BODY[this.app.state.presence].name.toUpperCase()}`);
  }

  // Atmospheric flight over Earth
  updateEarth() {
    const e = this.app.earthView, info = e.info;
    this.$('bracket').style.display = 'none';
    const street = this.street();
    this.updateMarkers(street ? [] : info.markers); // (the street has its own two, streetEdges; none inside a train car)
    this.root.classList.toggle('earth-ride', !!(info.ride || info.arcade)); // (indoors: no map, no fighting pad)
    if (street) return this.updateStreet(e, info);
    const altTxt = info.alt >= 10000 ? `${(info.alt / 1000).toFixed(1)} km` : `${Math.round(info.alt).toLocaleString()} m`;
    this.$('spd').innerHTML = `<b>${Math.round(info.speed * 3.6).toLocaleString()}</b><small>KM/H · MACH ${info.mach.toFixed(1)}</small><span>ALT ${altTxt} · AGL ${Math.max(0, info.agl / 1000).toFixed(1)} km</span>${info.salvage || info.alt > 70000 ? `<span>SALVAGE ${info.salvage || 0}/${info.salvageCap} t${info.salvage ? ' · delivered to Eden on return to orbit' : ' · fly close to debris'}</span>` : ''}`;
    const la = info.lat, lo = info.lon;
    // live weather where you are (Open-Meteo, a few minutes old at most)
    const w = info.wx;
    const wxTxt = w ? ` · ${w.text} ${Math.round(w.temp)}°C · wind ${Math.round(w.wind)} m/s ${compass(w.windFrom)}${w.vis && w.vis < 10000 ? ` · vis ${(w.vis / 1000).toFixed(1)} km` : ''}` : liveWx.error ? ' · weather offline' : '';
    // the live sea, when you're by it: height, period and where the waves come from
    const sea = e.sea, seaTxt = sea && e.water.near.sea > 0 ? ` · waves ${sea.h.toFixed(1)} m ${Math.round(sea.t)} s ${compass(sea.from)}${sea.sst != null ? ` · sea ${Math.round(sea.sst)}°C` : ''}` : '';
    this.$('zone').textContent = `${Math.abs(la).toFixed(3)}°${la >= 0 ? 'N' : 'S'} ${Math.abs(lo).toFixed(3)}°${lo >= 0 ? 'E' : 'W'} · ${info.local}${wxTxt}${seaTxt}`;
    const t = info.target;
    // text and buttons are separate boxes, each only rewritten when it changes (this runs every
    // frame; rebuilding a button between pointer-down and pointer-up swallows the click)
    const nav = this.$('earthnav');
    if (!nav.firstChild) nav.innerHTML = '<div class="en-t"></div><div class="en-b"></div>';
    setHtml(nav.firstChild, t ? `<span>NAV</span><b>${t.name}</b><em>${fmt(t.km)} km · ETA ${fmtDur(t.eta * 1000)}</em>` : '<span>NAV</span><b>No destination</b><em>pick one under DESTINATIONS</em>');
    setHtml(nav.lastChild, `<button class="btn sm ${t ? 'ghost' : ''}" data-open="earthnav">DESTINATIONS</button>${t ? `<button class="btn sm ${info.autopilot ? '' : 'ghost'}" data-act="autopilot">${info.autopilot ? 'AUTOPILOT ON' : 'AUTOPILOT'}</button>` : ''}`);
    nav.classList.remove('job');
    this.padLabels(info);
    this.updateWanted(info);
    const land = this.$('land');
    land.style.display = ''; land.classList.remove('off');
    land.dataset.act = info.canLand ? 'landWalk' : info.canOrbit ? 'toOrbit' : '';
    land.disabled = !info.canLand && !info.canOrbit;
    setHtml(land, info.canLand ? '⬇ LAND · ON FOOT' : info.canOrbit ? '⬆ RETURN TO ORBIT' : '▲ CLIMB ABOVE 80 KM TO REACH ORBIT');
  }

  // with a scoped rifle out, the BLOCK button is the scope; with the Duelist's pistol out, it aims
  scopeLabel(k) {
    const scope = !(k?.scope || k?.sights) || !k.gun ? 'BLOCK' : k.scoped ? 'CLOSE' : k.scope ? 'SCOPE' : 'AIM';
    if (scope !== this.scopeKey) { this.scopeKey = scope; this.root.querySelector('.hold.guard').textContent = scope; }
  }
  // on foot the touch pad turns into the fighting pad: ATTACK, BLOCK, DASH, SWAP, AWAKEN, ULT
  padLabels(info) {
    this.scopeLabel(info.onFoot ? this.app.earthView.walk.sword?.kit : null);
    const board = !!info.driving && info.vehicle === 'skateboard'; if (this.root.classList.contains('earth-foot') === !!info.onFoot && this.root.classList.contains('on-board') === board) return;
    this.root.classList.toggle('on-board', board); // (its DRIFT button is the ollie: style.css)
    this.root.classList.toggle('earth-foot', !!info.onFoot);
    this.root.querySelector('.hold.mine span').textContent = info.onFoot ? 'ATTACK' : 'BRAKE';
    this.root.querySelector('.hold.boost').textContent = info.onFoot || board ? 'SPRINT' : 'BOOST';
  }

  // the wanted level: falling chevrons at the top, one per level; they blink while the police have lost sight of you
  updateWanted(info) {
    if (!this.wantedEl) { this.wantedEl = document.createElement('div'); this.wantedEl.className = 'wanted'; document.body.appendChild(this.wantedEl); }
    const Wn = info.wanted, wv = Wn && Wn.stars && (info.driving || info.onFoot);
    this.wantedEl.style.display = wv ? '' : 'none';
    if (!wv) return;
    this.wantedEl.classList.toggle('lost', !Wn.seen);
    setHtml(this.wantedEl, `<b>${icon('chev').repeat(Wn.stars)}<i>${icon('chev').repeat(5 - Wn.stars)}</i></b>${Wn.bust > 0.05 ? `<span class="bust"><i style="width:${Math.round(Wn.bust * 100)}%"></i></span><em>BUSTED IN ${Math.ceil(3 - Wn.bust * 3)}</em>` : `<em>${Wn.seen ? 'WANTED · LOSE THEM' : 'OUT OF SIGHT · KEEP HIDDEN'}</em>`}`);
  }

  // ================= THE STREET (on foot, driving, in the air, on a train)
  // Walking and calm there is only the map, one prompt, MENU and the credit line. A panel comes for a job, a race, a
  // flight or a train ride; the car has its cluster; health and weapon show in a fight and a few seconds after a change.
  setStreet(on) {
    if (this.root.classList.contains('mode-street') === on) return;
    this.root.classList.toggle('mode-street', on);
    document.body.classList.toggle('street', on); // (the fight HUD, the wanted level and the radio live outside #ui)
    this.syncNav();
    if (!on) { document.body.classList.remove('vitals'); if (this.panel?.startsWith('menu')) this.close(); } // (the menu is the street's: up in the air the tabs are back)
  }
  // the training sim aboard Eden: the street's pad, weapon and arts over it, and none of the station's own panels
  sim() { const S = this.app.shipView; return this.app.mode === 'ship' && !!S?.sim && S.area === S.sim; }
  setSim(on) {
    if (this.root.classList.contains('mode-sim') === on) return;
    this.root.classList.toggle('mode-sim', on); document.body.classList.toggle('sim', on);
    this.syncNav();
  }
  simKit() {
    const S = this.app.shipView, k = S.uiOpen ? null : S.mechActive ? S.mech.kit : S.sword?.kit || null;
    this.scopeLabel(k); return k;
  }
  slow() { return Math.abs(this.app.earthView.drive.car?.speed || 0) < (isTouch() ? 8 : 4); }

  streetFrame(dt) {
    const e = this.app.earthView, now = performance.now(), info = e.info;
    if (!info.ride && !info.arcade) this.radar.draw(dt, e);
    // the name of the part of town: on the map, and on a card the first time you come to it (a name must hold for two
    // seconds: between two stations it would flicker from one to the other)
    if ((this.placeAcc = (this.placeAcc || 0) + dt) > 1) {
      this.placeAcc = 0;
      const D = this.radar.district(e) || this.cityOf(info), key = D?.name || '';
      this.placeN = key === this.placeKey ? (this.placeN || 0) + 1 : 0; this.placeKey = key;
      if (D && (this.placeN >= 2 || !this.placeNow)) {
        this.placeNow = D;
        setHtml(this.$('mapn'), `${D.jp ? `<i>${esc(D.jp)}</i>` : ''}<b>${esc(D.name)}</b>`);
      }
    }
    const covered = e.loading || this.panel || photo.active || document.body.classList.contains('title-on') || this.$('overlay').classList.contains('show');
    if (this.placeNow && !covered && !info.ride && !info.arcade && !(this.seenPlaces ||= new Set()).has(this.placeNow.name)) { this.seenPlaces.add(this.placeNow.name); this.arrive(this.placeNow, info); }
    // health, weapon and squad: in a fight, while a sniper marks foes or holds their breath, for four seconds after they change, and while you are badly hurt
    const F = info.fight, W = e.walk, kit = W.active ? W.sword?.kit : null;
    const sig = `${F ? Math.round(F.hp * 20) : 20}|${kit?.weapon}|${W.cur}`;
    if (sig !== this.vitSig) { if (this.vitSig) this.vitT = now; this.vitSig = sig; }
    const vit = !!e.mission || !!F && (F.fighting || F.hp < 0.3) || !!(kit?.breathes && (kit.aiming || kit.stance)) || now - (this.vitT || -1e9) < 4000;
    if (vit !== this.vit) { this.vit = vit; document.body.classList.toggle('vitals', vit); }
    this.kitOn = vit ? kit : null;
    this.streetEdges(e);
  }
  // no station near: the city, if this is one we know
  cityOf(info) {
    let best = null, bd = 60e3;
    for (const p of PLACES) { const { d } = gc(info.lat, info.lon, p.lat, p.lon); if (d < bd) { bd = d; best = p; } }
    return best && { name: best.name.split(',')[0].toUpperCase(), jp: '' };
  }

  // the arrival card: the place's name cut along the falling line, its halves sliding to, the hour and the weather
  arrive(D, info) {
    const el = document.createElement('div'), w = info.wx, big = D.jp || D.name;
    el.className = `arrive${D.jp ? ' jp' : wide(D.name)}`;
    el.innerHTML = `<div class="ar-n" data-t="${esc(big)}"><b>${esc(big)}</b><b>${esc(big)}</b></div><div class="ar-s">${D.jp ? `<b>${esc(D.name)}</b>` : ''}<span>${esc((info.local || '').slice(0, 5))}</span>${w ? `<span>${esc(w.text.toUpperCase())} ${Math.round(w.temp)}°</span>` : ''}</div>`;
    this.root.appendChild(el);
    setTimeout(() => el.classList.add('out'), CARD + (reduced() ? 0 : 250));
    setTimeout(() => el.remove(), CARD + 700);
  }

  // at most two things to head for, held at the screen's edge when they're out of view: the job or GPS target, and the
  // place you set from orbit
  streetEdges(e) {
    const box = this.$('edges'), T = [], W = innerWidth, H = innerHeight, cam = e.camera, me = cam.position;
    const add = (x, y, z, name, ic) => {
      const v = (this._e ||= me.clone()).set(x, y, z), d = Math.hypot(x - me.x, z - me.z);
      v.applyMatrix4(cam.matrixWorldInverse); const behind = v.z > 0; v.applyMatrix4(cam.projectionMatrix);
      T.push({ sx: (behind ? -v.x : v.x) * W / 2, sy: (behind ? 1 : -1) * v.y * H / 2, behind, d, name, ic });
    };
    const R = e.drive.race, gt = R?.gates[R.next], g = e.gps.target, M = e.mission;
    if (M) for (const o of M.goals()) { add(o.x + M.off.x, M.floor(o.x, o.z) + 2.6, o.z + M.off.z, o.name, { key: 'gem', fight: 'fist', anchor: 'tower', out: 'pilot', boss: 'storm', help: 'crew' }[o.kind] || 'flag'); T[T.length - 1].col = o.col; T[T.length - 1].say = o.name; T[T.length - 1].must = o.kind === 'help' || o.name.endsWith('%'); }
    if (M) { /* (nothing else is on) */ } else if (e.info.ride || e.info.arcade) { /* the line takes you, or you are indoors */ } else if (gt) add(gt.x, me.y, gt.z, 'gate', 'flag');
    else if (g) add(g.x, me.y, g.z, g.name, e.info.job ? 'jobs' : 'gps');
    const far = e.info.markers.find((m) => m.kind === 'dest');
    if (far) T.push({ sx: far.x - W / 2, sy: far.y - H / 2, behind: far.behind, d: far.km * 1000, name: far.label, ic: 'map' });
    while (box.children.length < T.length) box.appendChild(document.createElement('div')).className = 'edge';
    // (clear of the map, the pad and the car's cluster; on a mission also of the abilities over the pad and what can be done here)
    const low = H <= 520, thumb = W < 900 || isTouch(), small = M && (W < 600 || low && thumb), mx = W / 2 - (low ? 270 : small ? 32 : 46), up = Math.max(30, H / 2 - (M && low ? 110 : M && W < 600 ? (M.link.coop ? 300 : 200) : 210)), dn = Math.max(30, H / 2 - (low ? (M ? 155 : 110) : M && thumb ? 330 : W < 900 ? 280 : 170));
    // (a phone has no room for every name: how far each one is, and the name of the one you are looking at. A mate who is down
    // and an anchor's progress are always said)
    let look = null; if (small) for (const t of T) if (!t.behind && Math.abs(t.sx) < mx * 0.6 && (!look || Math.abs(t.sx) < Math.abs(look.sx))) look = t;
    const gap = small ? 34 : 50;
    const shelf = { l: [], r: [] }; // (at the side of the screen one tag goes under the other)
    [...box.children].forEach((el, i) => {
      const t = T[i];
      el.style.display = t && t.d > 12 ? '' : 'none';
      if (!t) return;
      // (behind you: at the side to turn to, not on top of your own back)
      if (t.behind) { t.sx = t.sx < 0 ? -mx : mx; t.sy = dn * 0.3; }
      const q = Math.max(Math.abs(t.sx) / mx, t.sy < 0 ? -t.sy / up : t.sy / dn, t.behind ? 1.0001 : 0), out = q > 1;
      const x = out ? t.sx / q : t.sx; let y = out ? t.sy / q : t.sy;
      const side = t.say && x < -mx + 70 ? 'l' : t.say && x > mx - 70 ? 'r' : '';
      if (side) { const y0 = y, taken = (q) => shelf[side].some((v) => Math.abs(v - q) < gap); while (taken(y)) y += 12; if (thumb && y > dn) { y = Math.min(y0, dn); while (taken(y)) y -= 12; } shelf[side].push(y); } // (no room left below: over it)
      el.classList.toggle('sl', side === 'l'); el.classList.toggle('sr', side === 'r');
      el.style.transform = `translate(${(W / 2 + x).toFixed(1)}px, ${Math.min(H / 2 + y, out ? H : H * 0.4).toFixed(1)}px)`; // (straight ahead it hangs over the street, not on your own back)
      el.classList.toggle('out', out);
      el.style.setProperty('--rot', `${Math.atan2(y, x).toFixed(2)}rad`);
      el.classList.toggle('tag', !!t.col); if (t.col) el.style.setProperty('--e', t.col);
      setHtml(el, `${icon(t.ic)}<b>${t.say && (!small || t === look || t.must || T.length === 1) ? `${esc(t.say)} · ` : ''}${fmtDist(t.d)}</b><i></i>`);
    });
  }

  // a control has been used: the lesson for it is over for now, and for good the third time
  did(code) { const k = DID[this.app.earthView.drive.active ? 'car' : 'foot'][code]; if (k) this.done(k); }
  done(k) {
    const n = (this.app.state.taught ||= {});
    if ((this.taughtNow ||= new Set()).has(k)) return;
    this.taughtNow.add(k); n[k] = (n[k] || 0) + 1;
  }

  updateStreet(e, info) {
    if (e.mission) { this.padLabels(info); return; } // (a mission has a display of its own: ui/mission/missionHud.js)
    const root = this.root, touch = isTouch(), R = info.race, RD = info.ride, AR = info.arcade, J = info.job, B = !J && info.board;
    this.padLabels(info);
    this.updateWanted(info);
    // (the short line names who asks to be named on screen; a press opens every source in full)
    setHtml(this.$('attrib'), `<span>© OpenStreetMap contributors · PLATEAU · Sentinel-2 by EOX</span><b>CREDITS</b><div>${CREDITS()}</div>`);
    // ---- the panel
    const nav = this.$('earthnav');
    if (!nav.firstChild) nav.innerHTML = '<div class="en-t"></div><div class="en-b"></div>';
    const time = (t) => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, '0')}`;
    const m = (d) => (d > 1000 ? `${(d / 1000).toFixed(1)} km` : `${Math.round(d)} m`);
    let html = '', btns = '';
    if (R) {
      html = `<span class="job-k">${icon('flag')}RACE</span><b>${R.t < 0 ? `START IN ${Math.ceil(-R.t)}` : `${R.t.toFixed(1)} s`}</b><em>gate ${Math.min(R.gate + 1, R.gates)}/${R.gates} · ${R.km.toFixed(1)} km${R.best ? ` · best ${R.best.toFixed(1)} s` : ''}</em>`;
      btns = '<button class="btn sm ghost" data-act="endRace">END RACE</button>';
    } else if (info.air) {
      const A = info.air;
      html = `<span class="job-k">${icon(A.kind === 'glider' ? 'glider' : 'plane')}${A.kind === 'glider' ? 'GLIDER' : 'PLANE'}</span><b>${Math.round(A.speed * 3.6)} km/h</b><em>${A.vy >= 0 ? 'climbing' : 'sinking'} ${Math.abs(A.vy).toFixed(1)} m/s · ${m(Math.max(0, info.agl))} up</em><em>${A.throttle != null ? `throttle ${Math.round(A.throttle * 100)}%${touch ? '' : ' · W S throttle · R F pitch · A D bank'}` : `lift ${A.lift.toFixed(1)} m/s${touch ? '' : ' · A D bank · W S bar'} · find ridges and thermals`}</em>`;
    } else if (RD?.wheel) {
      html = `<span class="job-k">${icon('wheel')}${esc(RD.line)}</span><b>${Math.round(RD.up)} m up</b><em>${RD.doors ? 'at the platform' : `${time(RD.left)} to the platform`}</em><i class="ring-k"><i style="width:${Math.round((RD.up / RD.top) * 100)}%"></i></i>`;
      btns = `<button class="btn sm" data-act="rideSit">${icon(RD.seated ? 'stand' : 'seat')}${RD.seated ? 'STAND' : 'SIT'}</button><button class="btn sm" data-act="rideView">${icon(RD.outside ? 'wheel' : 'eye')}${RD.outside ? 'BACK IN' : 'OUTSIDE'}</button>${RD.doors ? '' : `<button class="btn sm ghost" data-act="alight">${touch ? '' : '<kbd>E</kbd> '}TO THE GROUND</button>`}`;
    } else if (RD) {
      html = `<span class="job-k">${icon('train')}${esc(RD.line)}</span><b>${RD.at ? `${esc(RD.at)} · doors ${RD.doors ? 'open' : 'closed'}` : RD.next ? `Next · ${esc(RD.next)}` : 'Running'}</b><em>${Math.round(RD.speed * 3.6)} km/h${!RD.at && RD.togo != null && RD.togo < 20000 ? ` · ${m(RD.togo)}` : ''}</em>`;
      btns = `<button class="btn sm" data-act="rideSit">${icon(RD.seated ? 'stand' : 'seat')}${RD.seated ? 'STAND' : 'SIT'}</button><button class="btn sm" data-act="rideView">${icon(RD.outside ? 'train' : 'eye')}${RD.outside ? 'BACK IN' : 'OUTSIDE'}</button>`;
    } else if (AR?.claw?.on) {
      const C = AR.claw, hint = touch ? 'stick moves the claw' : 'WASD moves the claw · mouse looks round';
      html = `<span class="job-k">${icon('pad')}CRANE GAME</span><b>${C.t != null ? `<i class="${C.t < 6 ? 'hot' : ''}">${C.t} s</i>` : esc(C.said || 'Here it goes…')}</b><em>${C.t != null ? hint : `${C.found} of ${C.all} plushies found`}</em>`;
      btns = `<button class="btn sm ghost" data-act="arcadeQuit">${touch ? '' : '<kbd>Q</kbd> '}STOP</button>`;
    } else if (AR) {
      html = `<span class="job-k">${icon('pad')}${esc(AR.name)}</span><b>${AR.game ? esc(AR.game) : 'Pick a cabinet'}</b><em>${AR.claw ? `${esc(AR.line)} · ${AR.claw.found} of ${AR.claw.all} found` : AR.game ? esc(AR.line) : 'walk up to one to play it'}</em>`;
    } else if (B) {
      // a street pickup close by: what it is, what it pays, and the ring filling while you stand in it
      const j = B.job;
      html = `<span class="job-k">${icon(CONTACT_ICON[j.contact] || 'jobs')}${esc(B.name)}</span><b>${esc(j.title)}</b><em>${B.k > 0 ? 'hold still…' : B.d < 12 ? 'step into the ring' : `${Math.round(B.d)} m`} · ${j.pay} cr</em><i class="ring-k"><i style="width:${Math.round(B.k * 100)}%"></i></i>`;
    } else if (J) {
      html = `<span class="job-k">${icon(J.story ? 'phone' : 'jobs')}${J.story ? 'STORY' : J.kind.toUpperCase()} · ${J.n}</span><b>${esc(J.step)}</b><em>${m(J.dist)}${J.t != null ? ` · <i class="${J.t < 20 ? 'hot' : ''}">${time(J.t)}</i>` : ''} · ${J.pay} cr${J.hint ? ` · <i class="hot">${esc(J.hint.toUpperCase())}</i>` : ''}</em>`;
    }
    nav.classList.toggle('calm', !html);
    // what you drank, and how long it lasts; and a machine's panel shuts as you walk off
    setHtml(this.$('boosts'), info.onFoot || AR ? boostChips(e.boosts) : '');
    if (this.panel?.startsWith('vend') && !(AR ? AR.vend : info.nearVend)) this.close();
    setHtml(nav.firstChild, html); setHtml(nav.lastChild, btns);
    // ---- the one prompt: what you can do right here. (Getting out of a car waits until you've slowed; it is always in
    // the menu too, as TAKE OFF and the way back to Eden are)
    const land = this.$('land'), bike = info.vehicle === 'jetski' || RIDDEN.has(info.vehicle);
    const P = AR ? (AR.claw?.on ? (AR.claw.phase === 'aim' ? ['arcadeUse', 'pad', 'DROP', 'E'] : AR.claw.phase === 'rest' && !AR.claw.busy ? ['arcadeUse', 'pad', 'PLAY AGAIN', 'E'] : null) : AR.sat ? ['arcadeUse', 'seat', 'STAND UP', 'E'] : AR.moving ? null : AR.game ? ['arcadeUse', 'pad', 'PLAY', 'E'] : AR.door ? ['arcadeUse', 'exit', 'LEAVE', 'E'] : AR.vend ? ['vend', VEND_ICON[AR.vend], KINDS[AR.vend].act, 'E'] : AR.stool ? ['arcadeUse', 'seat', 'SIT DOWN', 'E'] : null) : RD ? (RD.doors ? ['alight', 'exit', 'GET OFF', 'E'] : null)
      : info.air ? ['eject', 'exit', 'EJECT']
        : info.driving ? (this.slow() ? ['exitCar', 'exit', bike ? 'GET OFF' : info.boat ? 'LEAVE BOAT' : 'GET OUT', 'E'] : null)
          : info.aboard ? (info.aboard.slow ? ['rideOff', 'exit', RIDDEN.has(info.aboard.type) || info.aboard.type === 'jetski' ? 'GET OFF' : 'GET OUT', 'E'] : null)
          : info.seated ? ['standUp', 'seat', 'STAND UP', 'E'] : info.nearArcade ? ['arcadeIn', 'pad', `ENTER ${esc(info.nearArcade.name.toUpperCase())}`, 'E']
          : info.nearVend ? ['vend', VEND_ICON[info.nearVend], KINDS[info.nearVend].act, 'E']
          : info.nearTrain ? ['board', info.nearTrain, info.nearTrain === 'wheel' ? 'RIDE THE FLYER' : 'BOARD', 'E']
          : info.nearLift ? ['lift', 'exit', info.nearLift.to ? 'LIFT' : 'LIFT TO THE STREET', 'E']
            : info.nearRide ? ['rideWith', vehicleIcon(info.nearRide.type), `RIDE WITH ${esc(info.nearRide.name.toUpperCase())}`, 'E']
            : info.nearCar ? ['enterCar', vehicleIcon(info.nearCar), info.nearBoat ? 'BOARD' : RIDDEN.has(info.nearCar) ? 'RIDE' : 'DRIVE', 'E']
            : info.nearStreet ? ['takeStreet', vehicleIcon(info.nearStreet), `${RIDDEN.has(info.nearStreet) ? 'RIDE' : 'DRIVE'} ${esc((VEH_NAME[info.nearStreet] || '').toUpperCase())}`, 'E']
              : info.nearTraffic ? ['takeCar', 'fist', 'TAKE CAR', 'E'] : info.nearSeat ? ['sitDown', 'seat', 'SIT DOWN', 'E'] : null;
    const fix = info.driving && info.repairCost > 0 && info.speed < 1.5;
    land.style.display = P ? '' : 'none'; land.disabled = false;
    if (P) { land.dataset.act = P[0]; setHtml(land, `${touch || !P[3] ? icon(P[1]) : `<kbd>${P[3]}</kbd>`}<b>${P[2]}</b>`); }
    // ---- the lesson, in the prompt's place while there is none (a thumb has its buttons labelled already)
    const set = info.driving ? (info.vehicle === 'skateboard' ? 'board' : 'car') : info.onFoot && !info.aboard ? 'foot' : null, n = this.app.state.taught || {};
    if (info.onFoot && ['climb', 'wallrun', 'mantle'].includes(e.walk.ctrl?.state)) this.done('climb');
    const L = !touch && !P && !html && set && !info.fight?.fighting ? TEACH[set].find(([, , id]) => (n[id] || 0) < 3 && !this.taughtNow?.has(id)) : null;
    const T = this.$('teach');
    setHtml(T, fix ? `<button class="fix" data-act="repairCar">${icon('fix')}<b>REPAIR</b><span>${info.repairCost} cr</span></button>` : L ? `<span>${L[0].map((k) => `<kbd>${k}</kbd>`).join('')}<b>${L[1]}</b></span>` : '');
    T.classList.toggle('up', !!(fix && P));
    // ---- the car's cluster
    root.classList.toggle('mode-drive', !!info.driving);
    if (info.driving) this.cluster(e.drive.car, info);
  }

  // speed, gear and revs (the same simple gearbox the engine's sound uses), and the damage for six seconds after a knock
  cluster(c, info) {
    const kmh = Math.abs(c.speed) * 3.6, x = Math.min(0.999, kmh / (c.spec.vmax * 3.6)) * 5, geared = !c.spec.pedal && !c.spec.boat && !c.spec.bike, gear = Math.min(4, Math.floor(x));
    const rev = geared ? Math.min(1, (x - gear) * 0.75 + 0.12 + gear * 0.04) : x / 5;
    this.revK = (this.revK ?? 0) + (rev - (this.revK ?? 0)) * 0.35;
    const r = Math.round(this.revK * 100), n = Math.round(kmh);
    if (r !== this.revN) { this.revN = r; this.$('drv-rev').style.strokeDasharray = `${r} 200`; }
    if (n !== this.spdN) { this.spdN = n; this.$('drv-n').textContent = n; }
    const g = c.speed < -0.3 ? 'R' : n < 1 ? 'N' : geared ? gear + 1 : '';
    if (g !== this.gearN) { this.gearN = g; this.$('drv-g').textContent = g; }
    const h = Math.round(info.carHealth * 100), now = performance.now(), hp = this.$('drv-hp');
    if (h !== this.hpN) { if (h < this.hpN && c === this.hpCar) this.hpT = now; this.hpN = h; this.hpCar = c; hp.firstChild.style.transform = `scaleX(${h / 100})`; }
    hp.classList.toggle('on', h < 100 && (h < 35 || now - (this.hpT || -1e9) < 6000)); hp.classList.toggle('low', h < 35);
  }

  // ---------- the menu: every feature that is not on the street's screen
  // M, the button or START on a gamepad. Arrows move, Enter picks, M or Esc closes. While it is open those keys are the menu's alone (the
  // game reads the same keys to walk and turn, so they are caught before it).
  menuKeys(e) {
    if (e.target.closest?.('input,textarea') || photo.active || document.body.classList.contains('title-on') || document.body.classList.contains('xm-open') || !this.street() || this.$('overlay').classList.contains('show')) return;
    const own = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (this.app.earthView.loading || this.app.earthView.arcade.going) return;
    if (this.pause.active && this.panel === 'menu') { this.pause.key(e); return; }
    if (this.panel === 'citymap') { this.cityMap.key(e); return; }
    if (!this.panel) { if (e.code === 'KeyM' && !e.repeat && !e.ctrlKey && !e.metaKey) { own(); this.open('menu'); } return; }
    if (e.code === 'Escape' || (e.code === 'KeyM' && !e.repeat)) { own(); if (e.code === 'Escape' && this.panel !== 'menu') this.open('menu'); else this.close(); return; }
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'Enter', 'Space'].includes(e.code)) return;
    e.stopImmediatePropagation();
    if (e.code === 'Enter' || e.code === 'Space' || e.code === 'Tab') return; // (the browser's own: press the button, or go to the next)
    e.preventDefault();
    this.step(...{ ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.code], this.$('sheet'));
  }
  // the focus to the nearest button that way in a panel, sideways steps counting double. True if there was one
  step(dx, dy, box) {
    const all = [...box.querySelectorAll('button:not(:disabled)')].filter((b) => b.offsetParent), at = document.activeElement, a = at?.getBoundingClientRect?.();
    if (!all.includes(at)) { (all.find((b) => b.closest('.sheet-body')) || all[0])?.focus(); return true; }
    let best = null, bs = 1e9;
    for (const b of all) {
      const q = b.getBoundingClientRect(), x = (dx ? q.left - a.left : Math.max(0, q.left - a.right, a.left - q.right)), y = q.top + q.height / 2 - a.top - a.height / 2;
      const along = dx ? x * dx : y * dy, off = dx ? Math.abs(y) : Math.abs(x);
      if (b !== at && along > 4 && along + off * 2 < bs) { bs = along + off * 2; best = b; }
    }
    best?.focus(); if (!document.hasFocus()) best?.dispatchEvent(new FocusEvent('focusin', { bubbles: true })); // (a page without the window's focus tells nobody: a gamepad works there too)
    return !!best;
  }

  // two pages of it are plain panels (the menu itself is pauseMenu.js)
  pMenu(tab) {
    const back = { title: 'Menu', kicker: 'Street' };
    if (tab === 'credits') return { ...back, title: 'Data credits', html: `<div class="mn-cred">${CREDITS()}<p><b>Font</b> Chakra Petch, Share Tech Mono (SIL OFL 1.1)</p></div>` };
    {
      const k = isTouch() ? 3 : 2;
      return { ...back, title: 'Controls', html: CONTROLS.map((c) => `<h3>${icon(c[1])}${c[0]}</h3><div class="mn-keys">${c[k].map(([a, b]) => `<p><kbd>${a}</kbd><span>${b}</span></p>`).join('')}</div>`).join('') };
    }
  }

  // THE PHONE: contacts with jobs and the city's story, the GPS, your garage, safehouses and the camera
  // a vending machine's front (vendUi.js)
  pVend(kind) { return vendPanel(this.app.state, kind, this.app.earthView.boosts, this.bought, this.boughtN, this.app.mode === 'ship'); }
  // your Mythics cards: the three that work, and all you have found
  pCards() { return { title: 'Mythics', kicker: 'Cards', html: inventory(this.app.state) }; }
  pPhone(tab = 'jobs', sub) {
    const e = this.app.earthView, C = e.career, s = this.app.state, E = s.earth;
    const tabs = [['jobs', 'jobs', 'JOBS'], ['gps', 'gps', 'GPS'], ['garage', 'car', 'GARAGE'], ['home', 'home', 'HOME'], ['radio', 'radio', 'RADIO'], ['camera', 'camera', 'CAMERA']]
      .map(([k, ic, l]) => `<button class="btn sm ${k === tab ? '' : 'ghost'}" data-open="phone:${k}">${icon(ic)}${l}</button>`).join('');
    let html = '';
    const face = (K) => icon(CONTACT_ICON[Object.keys(CONTACTS).find((k) => CONTACTS[k] === K)] || 'jobs');
    // the vehicles you own by their picture, the rest of the price list by their kind's icon
    const pic = (k) => { const shot = E.cars.includes(k) ? vehicleShot(this.app, k, () => { if (this.panel) this.dirty = true; }) : null; return `<i class="ph-veh">${shot ? `<img src="${shot}" alt="">` : icon(vehicleIcon(k))}</i>`; };
    if (tab === 'jobs') {
      const J = C.job, m = C.story();
      html += J ? `<div class="ph-card on"><b>On a job · ${esc(J.title)}</b><small>${esc(C.info?.step || '')}</small><button class="btn sm ghost" data-act="jobCancel">CANCEL</button></div>` : '';
      if (m) { const K = CONTACTS[m.contact]; html += `<div class="ph-card story" style="--tone:${K.tone}"><span class="ph-face">${face(K)}</span><div><small>STORY · ${esc(K.name)}</small><b>${esc(m.title)}</b><em>${m.pay} credits</em></div><button class="btn sm" data-act="storyTake">PLAY</button></div>`; }
      const offers = C.offers();
      html += offers.map((o, i) => { const K = CONTACTS[o.contact]; return `<div class="ph-card" style="--tone:${K.tone}"><span class="ph-face">${face(K)}</span><div><small>${esc(K.name)}</small><b>${esc(o.title)}</b><em>${(o.d / 1000).toFixed(1)} km · ${o.pay} credits${o.time ? ` · ${Math.round(o.time / 60 * 10) / 10} min` : ''}${o.bike ? ' · two wheels' : ''}${o.fragile ? ' · fragile' : ''}</em></div><button class="btn sm" data-act="jobTake" data-arg="${i}" ${J ? 'disabled' : ''}>TAKE</button></div>`; }).join('')
        || '<p class="note">No work around here: the city around you is still loading, or there are no named shops nearby. Head somewhere busier.</p>';
      html += `<p class="note">Jobs done ${E.jobs} · earned ${E.earned.toLocaleString()} credits. Earth money is the same credits that buy ships and tech in space. <button class="btn sm ghost" data-act="jobsRefresh">NEW OFFERS</button></p>`;
    } else if (tab === 'gps') {
      const P = C.me();
      this.gpsList = [...e.gps.arcades(P.x, P.z), ...e.gps.places(P.x, P.z, 2500).slice(0, 30)];
      html += e.gps.target ? `<div class="ph-card on"><b>Route to ${esc(e.gps.target.name)}</b><small>${Math.round(e.gps.left || 0)} m</small><button class="btn sm ghost" data-act="gpsClear">CLEAR</button></div>` : '';
      html += C.homes().map((h, i) => `<div class="row"><span>${icon('home')} Safehouse<small>${esc(h.name)}</small></span><span>${(h.d / 1000).toFixed(1)} km</span><button class="btn sm" data-act="gpsHome" data-arg="${i}">GO</button></div>`).join('');
      html += `<div class="table">${this.gpsList.map((p, i) => `<div class="row"><span>${esc(p.name)}<small>${esc((p.cls || '').replace(/_/g, ' '))}</small></span><span>${p.d > 1000 ? (p.d / 1000).toFixed(1) + ' km' : Math.round(p.d) + ' m'}</span><button class="btn sm" data-act="gpsTo" data-arg="${i}">GO</button></div>`).join('') || '<p class="note">No named places loaded around you yet.</p>'}</div>`;
    } else if (tab === 'garage' && sub && E.cars.includes(sub)) {
      // one car: paint and underglow
      const cu = E.custom?.[sub] || {}, bike = ['skateboard', 'bicycle', 'moped', 'motorbike', 'policebike', 'jetski', 'speedboat', 'fishingboat'].includes(sub);
      const sw = (what, hex, label) => { const on = (cu[what] ?? null) === (hex === 'off' ? null : parseInt(hex, 16)); return `<button class="swatch ${on ? 'on' : ''}" style="--c:${hex === 'off' ? 'transparent' : '#' + hex}" data-act="custom" data-arg="${sub}:${what}:${hex}" title="${label}">${hex === 'off' ? '✕' : ''}</button>`; };
      html += `<button class="btn sm ghost" data-open="phone:garage">${icon('back')}GARAGE</button><h3 class="ph-h">${pic(sub)}${VEH_NAME[sub] || sub}</h3>`;
      html += `<p class="note">PAINT · 150 cr</p><div class="swatches">${PAINTS.map(([h, n]) => sw('paint', h, n)).join('')}</div>`;
      if (!bike) html += `<p class="note">NEON UNDERGLOW · 400 cr · brightest after dark</p><div class="swatches">${sw('glow', 'off', 'off')}${GLOWS.map(([h, n]) => sw('glow', h, n)).join('')}</div>`;
      html += `<button class="btn" data-act="deliverCar" data-arg="${sub}">DELIVER IT HERE</button>`;
    } else if (tab === 'garage') {
      html += `<p class="note">Cars you own can be delivered wherever you are. Anything else, take off the street (E beside a car).</p><div class="table garage-list">` + Object.entries(CAR_PRICES).map(([k, price]) => {
        const own = E.cars.includes(k);
        return `<div class="row"><span>${pic(k)}${VEH_NAME[k] || k}</span><span>${own ? 'owned' : `${price.toLocaleString()} cr`}</span>${own ? `<button class="btn sm ghost" data-act="garageCar" data-arg="${k}" title="Paint and underglow">${icon('paint')}</button><button class="btn sm" data-act="deliverCar" data-arg="${k}">DELIVER</button>` : `<button class="btn sm ${s.wallet.credits >= price ? '' : 'ghost'}" data-act="buyCar" data-arg="${k}">BUY</button>`}</div>`;
      }).join('') + '</div>';
    } else if (tab === 'home') {
      html += `<p class="note">A safehouse is yours in that city: lie low there and the police lose you, and your car is repaired for free. Buy one where you're standing for 5,000 credits.</p>`;
      html += C.homes().map((h) => `<div class="row"><span>${icon('home')} ${esc(h.name)}<small>${esc(h.city || '')}</small></span><span>${(h.d / 1000).toFixed(1)} km</span></div>`).join('');
      html += `<button class="btn" data-act="buyHome">BUY A SAFEHOUSE HERE · 5,000</button>`;
    } else if (tab === 'radio') {
      const cur = radio.want;
      html += STATIONS.map((st, i) => `<div class="ph-card${cur === i ? ' on' : ''}" style="--tone:${st.tone}"><span class="ph-face">${icon('radio')}</span><div><small>${st.freq} FM</small><b>${st.name}</b><em>${esc(st.tag)}${cur === i && radio.now ? ` · now: ${esc(radio.now.track.artist)} – ${esc(radio.now.track.title)}` : ''}</em></div><button class="btn sm ${cur === i ? '' : 'ghost'}" data-act="radio" data-arg="${i}">${cur === i ? 'ON' : 'TUNE'}</button></div>`).join('')
        + `<div class="ph-card${cur < 0 ? ' on' : ''}"><span class="ph-face">${icon('mute')}</span><div><b>Radio off</b></div><button class="btn sm ghost" data-act="radio" data-arg="-1">OFF</button></div>`
        + '<p class="note">The radio plays in any car or motorbike. Change station with , and . on a keyboard, or here. All the music is our own; the DJ reads the time and the real weather where you are.</p>';
    } else if (tab === 'camera') {
      html += `<p class="note">The world freezes. Orbit the camera freely and set the lens, the time of day, a filter and a frame, then press the shutter (or Space) to save a PNG. O opens it from the street; ✕ or Esc leaves.</p><button class="btn" data-act="photo">${icon('camera')}PHOTO MODE</button>`;
    }
    return { title: 'Phone', kicker: `${s.wallet.credits.toLocaleString()} credits`, html: `<div class="ph-tabs">${tabs}</div>${html}` };
  }

  pEarthNav() {
    const e = this.app.earthView, { lat, lon } = e.info;
    const rows = [...stormPlaces(), ...PLACES].map((p) => {
      const { d } = gc(lat, lon, p.lat, p.lon);
      // hypersonic leg at ~7 km/s plus ~12 min climbing out and descending
      const eta = d > 300e3 ? d / 7000 + 720 : d / 250;
      return { p, d, eta };
    }).sort((a, b) => (b.p.storm ? 1 : 0) - (a.p.storm ? 1 : 0) || a.d - b.d).map(({ p, d, eta }) => `<div class="row"><span>${p.storm ? '🌀 ' : ''}${p.name}<small>${p.storm ? `<em class="storm">LIVE · ${p.storm.category} · ${p.storm.kmh} km/h · ${p.storm.src}</em> · ` : ''}${Math.abs(p.lat).toFixed(2)}°${p.lat >= 0 ? 'N' : 'S'} ${Math.abs(p.lon).toFixed(2)}°${p.lon >= 0 ? 'E' : 'W'}</small></span><span>${fmt(d / 1000)} km</span><b>${fmtDur(eta * 1000)}</b>
      <button class="btn sm" data-act="earthTarget" data-arg="${p.id}">SET</button></div>`).join('');
    return { title: 'Destinations', kicker: 'Real places · real distances', html: `<p class="note">Set a target, then fly there yourself or tap AUTOPILOT. Long legs climb into the hypersonic corridor (~7 km/s at 60–90 km) and descend on approach, so Singapore → Mount Fuji (5,200 km) takes about 25 minutes in real time. Live tropical cyclones are listed too: fly into the eye of a real storm.</p><div class="table launch">${rows}</div>` };
  }

  // ---------- live cyber threats ----------
  // live satellites on the globe: total, with the biggest constellations named
  satLegend() {
    const sats = this.app.mapView.cyber?.sats;
    if (!sats) return '';
    if (!sats.total()) return `<span class="cy-k"><i class="sat"></i>${sats.error ? 'satellite feed offline' : 'loading live satellites…'}</span>`;
    const c = sats.counts, top = ['Starlink', 'OneWeb', 'Geostationary', 'GPS'].filter((k) => c[k]).map((k) => `${k} ${fmt(c[k])}`).join(' · ');
    return `<span class="cy-k"><i class="sat"></i>${sats.total().toLocaleString()} satellites live (CelesTrak) · ${top}</span>`;
  }

  cyberLegend() {
    const d = cyber.data;
    if (!d) return cyber.error
      ? legend('CYBER THREAT FEED OFFLINE', 'Feed unreachable', `Couldn't reach the threat feed (${cyber.error}). It runs as the "api" function of the deployed app.`)
      : legend('CONNECTING TO THREAT FEEDS…', 'Loading live data', 'Ransomware leak sites, botnet trackers and sensor networks.');
    const keys = Object.keys(cyber.byCountry);
    const countries = new Set(keys.map((k) => k.slice(0, 2))).size, states = keys.filter((k) => k.startsWith('US-')).length;
    const online = d.botnets.filter((b) => b.status === 'online').length;
    const on = cyber.sources.filter((s) => s.on), cy = this.app.mapView.cyber;
    const ev = cyber.events.filter((e) => cy.sourceOn(e.src)).slice(0, 6);
    const tick = (e) => `<span class="cy-ev"><i style="--sc:${SOURCE_STYLE[e.src].css}">${SOURCE_STYLE[e.src].tag}</i>${esc(describe(e.src, e.it))}<small>${ago(e.it.t && !/^\d{4}-\d{2}-\d{2}$/.test(e.it.t) ? e.it.t : new Date(e.at).toISOString())}</small></span>`;
    const live = (d.bruteforce || []).filter((v) => Date.now() - Date.parse(v.t) < 10 * 60000).length;
    // where attacking machines are right now (IP location, not who operates them)
    const orig = {};
    for (const src of ['bruteforce', 'attackers', 'malware', 'abuseipdb']) if (cy.sourceOn(src)) for (const v of d[src] || []) if (v.country) orig[v.country] = (orig[v.country] || 0) + 1;
    const topOrig = Object.entries(orig).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([c, n]) => `${esc(COUNTRIES[c]?.[2] || c)} ${n}`).join(' · ');
    return legend(`LIVE · ${on.length} SOURCES · ${ago(d.updated)}`, ev[0] ? `<span class="cy-ev one">${tick(ev[0])}</span>` : `<span class="cy-k"><i class="m"></i>${d.ransomware.length} ransomware · ${countries} countries</span>`,
      `<div class="cy-ticker">${ev.map(tick).join('') || '<span class="cy-ev">Waiting for the next report…</span>'}</div><span class="cy-k"><i class="l"></i>${live} attacks reported in the last 10 min</span>${topOrig ? `<span class="cy-k">top attack origins (machines): ${topOrig}</span>` : ''}<span class="cy-k"><i class="m"></i>${d.ransomware.length} ransomware incidents (72 h) · victims known by country: outlined</span><span class="cy-k"><i class="o"></i>${d.ransomware.filter((v) => groupOrigin(v.group)).length} with a reported origin (cable routes)</span><span class="cy-k"><i class="c"></i>submarine cables (TeleGeography)</span><span class="cy-k"><i class="lc"></i>land fiber backbones (major corridors, representative)</span>${this.satLegend()}<span class="cy-k"><i class="ol"></i>outline = country known, exact source unknown</span><span class="cy-k"><i class="a"></i>${d.attackers.length} top attack sources</span><span class="cy-k"><i class="r"></i>${online} botnet servers online</span><span class="cy-k">${countries} countries · ${states} US states · tap a marker</span><button class="btn sm" data-open="cyber">INCIDENT LOG</button> <button class="btn sm ghost" data-open="cyber:sources">SOURCES</button>`);
  }

  // every feed, whether it's on, how fresh it is, and the API key that would switch it on
  pCyberSources() {
    const why = {
      malware: 'Free key from auth.abuse.ch (sign in with GitHub/Google/X). Brings back URLhaus malware-download URLs and ThreatFox C2 indicators, both updated every few minutes: the richest live feed missing today.',
      ddos: 'Free Cloudflare API token with Account · Radar · Read. Adds real DDoS origin → target country pairs from Cloudflare\'s network, drawn as arcs.',
      otx: 'Free AlienVault OTX account key (Settings → API key). Adds named campaigns, malware families and the countries and industries they target.',
      abuseipdb: 'Free AbuseIPDB key. Adds its most-reported IPs (100% confidence). The free tier allows 5 downloads a day, so it refreshes every 8 hours.',
    };
    const rows = cyber.sources.map((s) => `<div class="row"><span><i class="cy-dot" style="--sc:${SOURCE_STYLE[s.id]?.css || '#fff'}"></i>${esc(s.name)}<small>${esc(s.what)} · ${s.on ? `${s.count} now · refreshed every ${s.every >= 3600 ? `${s.every / 3600} h` : `${Math.round(s.every / 60)} min`}${s.at ? ` · changed ${ago(s.at)}` : ''}${s.error ? ` · <span class="bad">last try failed: ${esc(s.error)}</span>` : ''}` : `off · set <b>${s.key}</b>`}</small>${!s.on && why[s.id] ? `<small>${why[s.id]}</small>` : ''}</span><b class="${s.on ? '' : 'bad'}">${s.on ? 'LIVE' : 'NEEDS KEY'}</b></div>`).join('');
    return {
      title: 'Threat sources', kicker: `${cyber.sources.filter((s) => s.on).length} of ${cyber.sources.length} live`,
      html: `<div class="table">${rows}</div><p class="note">Keys live only on the server: set them as encrypted environment variables on the DigitalOcean "api" component (or in an untracked .env.local for the dev server). Once a key is set there and listed in functions/project.yml, its source switches on by itself. Tap a source's button on the map bar to show or hide it.</p>`,
    };
  }

  pCyber(cc) {
    const d = cyber.data;
    if (!d) return { title: 'Cyber threats', kicker: 'Live feed', html: `<p class="note">${cyber.error ? `Feed unavailable: ${cyber.error}` : 'Loading…'}</p>` };
    if (cc === 'sources') return this.pCyberSources();
    const flag = (c) => (c && COUNTRIES[c] ? COUNTRIES[c][2] : 'Unknown');
    // reports from the other live sources, newest first, one line each with the source's tag
    const liveRows = (src, list, n = 15) => list.slice().sort((a, b) => String(b.t).localeCompare(String(a.t))).slice(0, n).map((it) => `<div class="row"><span><i class="cy-dot" style="--sc:${SOURCE_STYLE[src].css}"></i>${esc(describe(src, it))}<small>${SOURCE_STYLE[src].tag}</small></span><b>${ago(it.t)}</b></div>`).join('');
    const LIVE_SECTIONS = [['bruteforce', 'Live attacks', 'reported in the last hour'], ['phishing', 'Phishing sites hosted here', 'OpenPhish'], ['malware', 'Malware URLs and C2', 'URLhaus · ThreatFox'], ['abuseipdb', 'Most-reported IPs', 'AbuseIPDB'], ['ddos', 'DDoS', 'Cloudflare Radar, last 24 h'], ['otx', 'Campaigns targeting here', 'AlienVault OTX']];
    // where an item is: "Texas, USA" for located US incidents, else the country
    const where = (x) => (x.country === 'US' && x.region && US_STATES[x.region] ? `${US_STATES[x.region][2]}, USA` : flag(x.country));
    const from = (g) => { const o = groupOrigin(g); return o ? ` · from ${flag(o.cc)} (reported)` : ''; };
    const rRow = (v) => `<div class="row"><span>${v.sector}<small>${v.group}${from(v.group)} → ${where(v)}</small></span><b>${ago(v.t)}</b></div>`;
    const aRow = (a) => `<div class="row"><span>${a.as || a.ip}<small>${a.ip}${a.city ? ` · ${a.city}` : ''}</small></span><b>${fmt(a.attacks)} targets</b></div>`;
    if (cc === 'US') {
      // the whole US, broken down by state
      const states = Object.entries(cyber.byCountry).filter(([k]) => k.startsWith('US-'));
      const all = (f) => Object.entries(cyber.byCountry).filter(([k]) => k === 'US' || k.startsWith('US-')).flatMap(([, c]) => c[f]);
      const rows = states.map(([k, c]) => ({ k, name: US_STATES[k.slice(3)][2], r: c.ransomware.length, a: c.attackers.length, b: c.botnets.length }))
        .sort((x, y) => y.r - x.r || y.a - x.a)
        .map((x) => `<div class="row tap" data-act="cyberPlace" data-arg="${x.k}"><span>${x.name}<small>${[x.r && `${x.r} ransomware`, x.a && `${x.a} attack sources`, x.b && `${x.b} botnet`].filter(Boolean).join(' · ')}</small></span><b>›</b></div>`).join('');
      const unknown = (cyber.byCountry.US || { ransomware: [] }).ransomware;
      return {
        title: 'United States', kicker: `Cyber activity by state · ${all('ransomware').length} ransomware in 72 h`,
        html: `<h3>By state <small>tap for details</small></h3><div class="table">${rows || '<p class="note">No located incidents yet.</p>'}</div>
          ${unknown.length ? `<h3>State unknown <small>${unknown.length} posts give no location</small></h3><div class="table">${unknown.slice(0, 25).map(rRow).join('')}</div>` : ''}
          <p class="note">Ransomware states are read from each leak-site post's own text (city/state names, "City, ST", ZIP codes); posts without one stay unassigned. Attack sources and botnet servers are placed by IP location.</p>`,
      };
    }
    if (cc) {
      const c = cyber.byCountry[cc] || { ransomware: [], attackers: [], botnets: [] };
      const state = cc.startsWith('US-');
      return {
        title: state ? US_STATES[cc.slice(3)][2] : flag(cc), kicker: state ? 'United States · cyber activity · live' : 'Cyber activity · live feed',
        html: `${state ? '<button class="btn sm ghost" data-act="cyberPlace" data-arg="US">‹ ALL US STATES</button>' : ''}${c.ransomware.length ? `<h3>Ransomware incidents <small>last 72 h</small></h3><div class="table">${c.ransomware.slice(0, 25).map(rRow).join('')}</div>` : ''}
          ${c.attackers.length ? `<h3>Attack sources <small>machines here hitting sensors</small></h3><div class="table">${c.attackers.map(aRow).join('')}</div>` : ''}
          ${c.botnets.length ? `<h3>Botnet command servers</h3><div class="table">${c.botnets.map((b) => `<div class="row"><span>${b.malware}<small>${b.as || ''}${b.city ? ` · ${b.city}` : ''}</small></span><b class="${b.status === 'online' ? 'bad' : ''}">${b.status}</b></div>`).join('')}</div>` : ''}
          ${LIVE_SECTIONS.map(([src, h, sub]) => ((c[src] || []).length ? `<h3>${h} <small>${(c[src] || []).length} · ${sub}</small></h3><div class="table">${liveRows(src, c[src])}</div>` : '')).join('')}
          <p class="note">Reported by public trackers; victims are shown by sector only. Phishing sites are named by host only and are not links.</p>`,
      };
    }
    // global log
    const groups = {}, sectors = {}, places = {}, states = {};
    for (const v of d.ransomware) {
      groups[v.group] = (groups[v.group] || 0) + 1; sectors[v.sector] = (sectors[v.sector] || 0) + 1;
      if (v.country) places[v.country] = (places[v.country] || 0) + 1;
      if (v.country === 'US' && v.region && US_STATES[v.region]) states[v.region] = (states[v.region] || 0) + 1;
    }
    const top = (o, n, f = (k) => k) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, c]) => `<span class="cost">${f(k)} <b>${c}</b></span>`).join('');
    return {
      title: 'Cyber threat log', kicker: `Live · updated ${ago(d.updated)}`,
      html: `<div class="cy-stats"><div><b>${d.ransomware.length}</b><span>ransomware posts · 72 h</span></div><div><b>${d.attackers.length}</b><span>top attack sources</span></div><div><b>${d.botnets.filter((b) => b.status === 'online').length}</b><span>botnet C2 online</span></div><div><b>${d.exploits.length}</b><span>new exploited CVEs</span></div><div><b>${(d.bruteforce || []).length}</b><span>attacks reported · 1 h</span></div><div><b>${(d.phishing || []).length}</b><span>live phishing sites</span></div></div>
        <h3>Live feed <small>newest first · <button class="btn sm ghost" data-open="cyber:sources">${cyber.sources.filter((x) => x.on).length} SOURCES</button></small></h3><div class="table">${cyber.events.slice(0, 30).map((e) => `<div class="row"><span><i class="cy-dot" style="--sc:${SOURCE_STYLE[e.src].css}"></i>${esc(describe(e.src, e.it))}<small>${SOURCE_STYLE[e.src].tag}</small></span><b>${ago(new Date(e.at).toISOString())}</b></div>`).join('') || '<p class="note">Waiting for the first reports…</p>'}</div>
        <h3>Most active ransomware groups</h3><div class="costs">${top(groups, 8)}</div>
        <h3>Most targeted</h3><div class="costs">${top(places, 8, flag)}</div>${Object.keys(states).length ? `<h3>Most targeted US states <small><button class="btn sm ghost" data-act="cyberPlace" data-arg="US">ALL STATES</button></small></h3><div class="costs">${top(states, 10, (k) => US_STATES[k][2])}</div>` : ''}<div class="costs" style="margin-top:4px">${top(sectors, 6)}</div>
        <h3>Reported origins <small>routed on the globe</small></h3><div class="costs">${(() => { const o = {}; let unk = 0; for (const v of d.ransomware) { const g = groupOrigin(v.group); if (g) o[g.cc] = (o[g.cc] || 0) + 1; else unk++; } return top(o, 6, flag) + `<span class="cost">origin unknown <b>${unk}</b></span>`; })()}</div>
        ${(cyber.routes || []).length ? `<h3>Paths through the cables <small>shortest route over the real network</small></h3><div class="table">${cyber.routes.slice(0, 8).map((r) => `<div class="row"><span>${flag(r.from)} → ${r.to}<small>${r.cables.slice(0, 4).join(' · ')}${r.cables.length > 4 ? ` +${r.cables.length - 4} more` : ''}</small></span><b>${fmt(r.km)} km</b></div>`).join('')}</div>` : ''}
        ${(cyber.ddosRoutes || []).length ? `<h3>DDoS paths <small>Cloudflare Radar · shortest route over the cables</small></h3><div class="table">${cyber.ddosRoutes.slice().sort((x, y) => y.share - x.share).slice(0, 8).map((r) => `<div class="row"><span>${flag(r.from)} → ${flag(r.to)}<small>${r.share.toFixed(1)}% of ${r.layer} attacks · ${esc(r.cables.slice(0, 3).join(' · '))}${r.cables.length > 3 ? ` +${r.cables.length - 3} more` : ''}</small></span><b>${fmt(r.km)} km</b></div>`).join('')}</div>` : ''}
        <p class="note">Why most arcs start in Russia: arcs only exist for ransomware groups with solid public attribution, and most attributed groups are Russian-speaking. Where attacking machines actually sit (cyan, amber and green dots) is far more spread out; see "top attack origins" in the legend. Cloudflare Radar, once its key is set, adds measured DDoS origin → target arcs.</p>
        <p class="note">Pulses run from a group's publicly reported base to its victims, only for groups with solid public attribution (government actions or major research). That reporting is about where operators are believed to be, not proof or state sponsorship; most groups stay "origin unknown". Each path follows real submarine cables (TeleGeography's Submarine Cable Map) from the origin's main internet hub, with straight links standing in for land fibre between landing stations. It is the shortest plausible path over the network, not a traced one: actual routes aren't public and attackers usually relay through VPNs and proxies elsewhere.</p>
        <h3>Latest ransomware incidents</h3><div class="table">${d.ransomware.slice(0, 30).map(rRow).join('')}</div>
        <h3>Newly exploited vulnerabilities <small>CISA KEV</small></h3><div class="table">${d.exploits.map((x) => `<div class="row"><span>${x.vendor} ${x.product}<small>${x.cve}${x.ransomware ? ' · used by ransomware' : ''}</small></span><b>${x.t}</b></div>`).join('')}</div>
        <h3>Top attack sources <small>SANS ISC sensors</small></h3><div class="table">${d.attackers.slice(0, 15).map((a) => `<div class="row"><span>${where(a)}<small>${a.as || ''} · ${a.ip}${a.city ? ` · ${a.city}` : ''}</small></span><b>${fmt(a.attacks)} targets</b></div>`).join('')}</div>
        ${(d.cves || []).length ? `<h3>Just-published CVEs <small>NVD · last 12 h</small></h3><div class="table">${d.cves.slice(0, 12).map((x) => `<div class="row"><span>${x.cve}${x.score != null ? ` · ${x.severity} ${x.score}` : ''}<small>${esc(x.summary)}</small></span><b>${ago(x.t)}</b></div>`).join('')}</div>` : ''}
        ${(d.c2certs || []).length ? `<h3>New malware C&amp;C certificates <small>abuse.ch SSLBL · 48 h</small></h3><div class="costs">${(() => { const m = {}; for (const c of d.c2certs) m[c.malware] = (m[c.malware] || 0) + 1; return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, n]) => `<span class="cost">${esc(k)} <b>${n}</b></span>`).join(''); })()}</div>` : ''}
        <p class="note">Sources: ${cyber.sources.filter((x) => x.on).map((x) => x.name).join(' · ')} · ip-api.com (IP locations). Victim organisations are not named; only sector and country are shown. Everything here is a public report, not live packet traffic.</p>`,
    };
  }

  updateMarkers(list) {
    const box = this.$('markers');
    while (this.markerEls.length < list.length) {
      const el = document.createElement('div');
      el.className = 'mk';
      el.innerHTML = '<i></i><span></span>';
      box.appendChild(el);
      this.markerEls.push(el);
    }
    const W = innerWidth, H = innerHeight, pad = 34;
    this.markerEls.forEach((el, i) => {
      const m = list[i];
      if (!m) { el.style.display = 'none'; return; }
      el.style.display = '';
      let x = m.x, y = m.y, edge = !m.on;
      if (edge) {
        // clamp off-screen markers to the screen edge, pointing toward the object
        let dx = x - W / 2, dy = y - H / 2;
        if (m.behind) { dx = -dx; dy = -dy; }
        const k = Math.min((W / 2 - pad) / Math.abs(dx || 1e-3), (H / 2 - pad * 3) / Math.abs(dy || 1e-3));
        x = W / 2 + dx * k; y = H / 2 + dy * k;
        el.style.setProperty('--rot', `${Math.atan2(dy, dx)}rad`);
      }
      el.className = `mk ${m.kind}${edge ? ' edge' : ''}`;
      el.style.transform = `translate(${x}px, ${y}px)`;
      el.querySelector('span').textContent = `${m.label.toUpperCase()} · ${m.km ? fmtKm(m.km) : fmtDist(m.dist)}`;
    });
  }

  // ---------- sheets ----------
  renderSheet(scrollTop) {
    this.sheetAcc = 0;
    this.dirty = false;
    if (!this.panel) return;
    if (this.panel === 'menu') { this.pause.stale = true; return; }
    if (this.panel === 'citymap') return;
    const [name, arg, sub] = this.panel.split(':');
    const body = this.$('sheet-body');
    const keep = body.scrollTop;
    const fn = { base: this.pBase, tech: this.pTech, fleet: this.pFleet, market: this.pMarket, body: this.pBody, flight: this.pFlight, launch: this.pLaunch, goals: this.pGoals, settings: this.pSettings, hangar: this.pHangar, earthnav: this.pEarthNav, cyber: this.pCyber, phone: this.pPhone, vend: this.pVend, cards: this.pCards, menu: this.pMenu }[name];
    const { title, kicker = '', html } = fn.call(this, arg, sub);
    this.$('sheet-title').textContent = title;
    this.$('sheet-kicker').textContent = kicker;
    // (an unchanged panel is left alone: rewriting it dropped the key focus, and any press in progress. Its colour
    // pickers and the like only ever change through a new panel)
    const at = body.contains(document.activeElement) ? [...body.querySelectorAll('button')].indexOf(document.activeElement) : -1;
    if (scrollTop) body._html = null;
    this.$('sheet').dataset.panel = name; this.$('sheet').dataset.sub = arg || '';
    this.$('sheet').classList.toggle('again', !scrollTop); // (a redraw, say once a vehicle's picture is ready, must not slide everything in anew)
    setHtml(body, html);
    if (at >= 0) body.querySelectorAll('button')[at]?.focus({ preventScroll: true });
    body.scrollTop = scrollTop ? 0 : keep;
  }

  costHtml(cost, baseId) {
    const s = this.app.state;
    return Object.entries(cost).map(([r, v]) => `<span class="cost ${S.available(s, r, baseId) + 1e-9 >= v ? '' : 'bad'}">${resIcon(r)}${fmt(v)}</span>`).join('');
  }

  pBase() {
    const s = this.app.state, id = s.presence, base = s.bases[id], body = BODY[id];
    const p = base._power || { prod: 0, use: 0, f: 1, solarF: 1, au: 1 };
    const cap = S.capOf(base), rates = base._rates || {};
    const store = RES_KEYS.map((r) => `<div class="cell ${base.store[r] >= cap - 0.5 ? 'full' : ''}" style="--c:${RES[r].color}"><span>${RES[r].name}</span><b>${fmt(base.store[r])}</b><div class="mini"><i style="width:${pct(base.store[r] / cap)}"></i></div>${rates[r] ? `<em class="${rates[r] < 0 ? 'neg' : ''}">${rates[r] > 0 ? '+' : ''}${fmt(rates[r])}/min</em>` : '<em>idle</em>'}</div>`).join('');
    const cards = Object.keys(BUILDINGS).filter((k) => S.buildingAllowed(k, id)).map((k) => {
      const B = BUILDINGS[k], lvl = base.buildings[k] || 0, c = S.canBuild(s, id, k);
      let extra = '';
      if (k === 'solar') extra = `${fmt(B.power * p.solarF)} MW per array here (${(p.solarF * 100).toFixed(0)}% of Earth sunlight)`;
      if (k === 'drones') extra = Object.entries(body.drones).map(([r, v]) => `${RES[r].short} ${fmt(v)}/min`).join(' · ') + ' per level';
      const cost = c.cost || S.buildCost(k, lvl);
      return `<div class="card ${lvl ? 'owned' : ''}">
        <div class="card-h"><span class="tag">${B.tag}</span><b>${B.name}</b><span class="lv">${lvl ? `LV ${lvl}` : ''}</span></div>
        <p>${B.desc}${extra ? `<br><small>${extra}</small>` : ''}${B.power ? `<br><small>${B.power > 0 ? '+' : ''}${B.power} MW per level</small>` : ''}</p>
        <div class="card-f">${c.why === 'Max level' ? '' : `<div class="costs">${this.costHtml(cost, id)}</div>`}
          <button class="btn" data-act="build" data-arg="${k}" ${c.ok ? '' : 'disabled'}>${c.ok ? (lvl ? 'UPGRADE' : 'BUILD') : c.why}</button></div>
      </div>`;
    }).join('');
    const f = FIELDS[id];
    return {
      title: body.base, kicker: `${kindName[body.kind]} ${body.name} · ${p.au.toFixed(2)} AU`,
      html: `<div class="power ${p.f < 1 ? 'low' : ''}"><div class="pw-h"><span>POWER GRID</span><b>${fmt(p.prod)} / ${fmt(p.use)} MW</b></div><div class="bar"><i style="width:${pct(p.use ? p.prod / p.use : 1)}"></i></div>${p.f < 1 ? `<small>Brownout · production at ${(p.f * 100).toFixed(0)}%</small>` : ''}</div>
        <div class="field"><span>ORBITAL FIELD</span><b>${f.name}</b><div class="costs">${Object.keys(f.res).map((r) => `<span class="cost">${resIcon(r)}</span>`).join('')}</div></div>
        <h3>Stores <small>cap ${fmt(cap)} t each</small></h3><div class="store-grid">${store}</div>
        ${id !== 'earth' ? '<p class="note">Builds here use local stores first, then draw the rest from Eden.</p>' : ''}
        <h3>Modules</h3>${cards}`,
    };
  }

  pTech() {
    const s = this.app.state, d = S.drive(s), t = S.simNow(s);
    const samples = ['moon', 'mars', 'ceres', 'jupiter', 'neptune', 'sun'].map((id) => {
      const km = distKm('earth', id, t);
      return `<div class="row"><span>${BODY[id].name}</span><span>${fmtKm(km)}</span><b>${fmtDur(S.travelMs(s, 'earth', id, t))}</b></div>`;
    }).join('');
    const cards = Object.entries(TECHS).map(([k, T]) => {
      const c = S.canResearch(s, k), done = !!s.techs[k];
      const drv = T.drive ? `<br><small>Drive tier ${T.drive}: ${fmt(DRIVES[T.drive - 1].kms)} km/s · ${((DRIVES[T.drive - 1].kms / C_KMS) * 100).toPrecision(2)}% c</small>` : '';
      return `<div class="card ${done ? 'owned' : c.locked ? 'locked' : ''}">
        <div class="card-h"><span class="tag ${T.drive ? 'drv' : ''}">${T.drive ? 'DRV' : 'SCI'}</span><b>${T.name}</b><span class="lv">${done ? '✓' : ''}</span></div>
        <p>${T.desc}${drv}</p>
        ${done ? '' : `<div class="card-f"><div class="costs">${this.costHtml({ rp: T.rp, ...T.cost }, 'earth')}</div>
        <button class="btn" data-act="research" data-arg="${k}" ${c.ok ? '' : 'disabled'}>${c.ok ? 'RESEARCH' : c.why}</button></div>`}
      </div>`;
    }).join('');
    const ladder = DRIVES.map((x) => `<i class="${x.tier <= d.tier ? 'on' : ''}" title="${x.name}"></i>`).join('');
    return {
      title: 'Research', kicker: 'Propulsion & science',
      html: `<div class="drive"><div class="dl">CURRENT DRIVE · TIER ${d.tier}/6</div><div class="dn">${d.name}</div>
        <div class="dv"><b>${fmt(d.kms)}</b> km/s · ${((d.kms / C_KMS) * 100).toPrecision(2)}% of light speed</div>
        <div class="ladder">${ladder}</div>
        <div class="lightbar"><i style="width:${Math.max(1, (d.kms / C_KMS) * 100)}%"></i><span>c</span></div></div>
        <h3>Travel times from Earth, right now</h3><div class="table">${samples}</div>
        <p class="note">Planets move on their real inclined orbits, so distances change day to day. Ships fly real intercept courses in real time and keep flying while you're offline.</p>
        <h3>Technologies</h3>${cards}`,
    };
  }

  pFleet() {
    const s = this.app.state, t = S.simNow(s), yard = S.level(s, 'earth', 'shipyard');
    const v = s.voyage;
    const voyage = v ? `<div class="vcard"><div class="v-h"><span class="v-k">◆ YOUR FLEET</span><span class="v-r">${BODY[v.from].name} → <b>${BODY[v.to].name}</b></span></div>
        <div class="v-bar"><i style="width:${pct((t - v.depart) / (v.arrive - v.depart))}"></i></div>
        <div class="v-f"><span>ETA ${fmtDur(v.arrive - t)}</span><span>${fmt(v.kms)} km/s</span><span>hold ${fmt(Object.values(v.cargo).reduce((a, b) => a + b, 0))}/${S.fleetCap(s, v.escorts)} t</span></div>
        ${s.aboard && !s.riding ? '<button class="btn big ghost" data-act="leaveFleet">LEAVE FLEET · IT FLIES ON</button>' : '<button class="btn big" data-act="rejoin">JOIN FLEET · UPLINK TO SKIFF</button>'}</div>` : '';
    const build = Object.entries(SHIPS).map(([k, sh]) => `<div class="card">
      <div class="card-h"><span class="tag">${k === 'seed' ? 'SED' : 'HAU'}</span><b>${sh.name}</b><span class="lv">${Math.round(sh.speed * 100)}% SPD</span></div><p>${sh.desc}</p>
      <div class="card-f"><div class="costs">${this.costHtml(sh.cost, 'earth')}</div>
      <button class="btn" data-act="ship" data-arg="${k}" ${yard && S.canAfford(s, sh.cost, 'earth') ? '' : 'disabled'}>${yard ? 'BUILD' : 'NEED SHIPYARD'}</button></div></div>`).join('');
    const ships = s.ships.map((sh) => {
      const tr = s.trips.find((x) => x.shipId === sh.id);
      if (tr) {
        const k = Math.min(1, (t - tr.depart) / (tr.arrive - tr.depart));
        return `<div class="ship"><b>${SHIPS[sh.type].name} #${sh.id}</b><span>${tr.type === 'return' ? 'Returning from' : 'En route to'} ${BODY[tr.type === 'return' ? tr.from : tr.to].name}</span>
          <div class="bar"><i style="width:${pct(k)}"></i></div><small>ETA ${fmtDur(tr.arrive - t)}</small>
          ${s.aboard && s.riding === tr.id ? '<button class="btn sm ghost" data-act="leaveFleet">LEAVE</button>' : `<button class="btn sm" data-act="rejoin" data-arg="${tr.id}">JOIN</button>`}</div>`;
      }
      if (sh.status === 'fleet') return `<div class="ship fleet"><b>${SHIPS[sh.type].name} #${sh.id}</b><span>Flying in your convoy</span></div>`;
      return `<div class="ship"><b>${SHIPS[sh.type].name} #${sh.id}</b><span>Docked at ${BODY[sh.at || 'earth'].base}</span>
        <button class="btn sm" data-act="pickLaunch" data-arg="${sh.id}">SEND</button></div>`;
    }).join('') || '<p class="note">No ships yet. Build an Orbital Shipyard at Eden, then build ships here.</p>';
    return {
      title: 'Fleet', kicker: `${S.drive(s).name} · ${fmt(S.drive(s).kms)} km/s`,
      html: `${voyage}<p class="note">To send your ships together, open MAP, pick a world and look under AUTOPILOT FLEET: stay where you are, or fly along. The convoy cruises at the speed of its slowest hull.</p>
        <h3>Ships</h3>${ships}<h3>Shipyard</h3>${build}`,
    };
  }

  pLaunch(shipId) {
    const s = this.app.state, ship = s.ships.find((x) => x.id === +shipId), t = S.simNow(s);
    if (!ship) return { title: 'Send', html: '' };
    const from = ship.at || 'earth';
    const targets = BODIES.filter((b) => b.id !== from && (ship.type === 'seed' ? !s.bases[b.id] : !!s.bases[b.id] && b.id !== 'earth'));
    const rows = targets.map((b) => {
      const km = distKm(from, b.id, t);
      return `<div class="row"><span>${b.name}<small>${b.base}</small></span><span>${fmtKm(km)}</span><b>${fmtDur(S.travelMs(s, from, b.id, t, S.shipKms(s, ship.type)))}</b>
        <button class="btn sm" data-act="launch" data-arg="${ship.id}" data-arg2="${b.id}">GO</button></div>`;
    }).join('') || '<p class="note">No valid destinations.</p>';
    return { title: `Send ${SHIPS[ship.type].name}`, kicker: `Unmanned · from ${BODY[from].base}`, html: `<p class="note">${ship.type === 'seed' ? 'Pick a world without a base. The ship is consumed to found the outpost.' : 'Pick an outpost to collect cargo from. The hauler returns to Eden automatically.'}</p><div class="table launch">${rows}</div>` };
  }

  pMarket() {
    const s = this.app.state, st = s.bases.earth.store;
    const rows = RES_KEYS.map((r) => `<div class="mrow" style="--c:${RES[r].color}"><i class="sw"></i><span class="nm">${RES[r].name}<small>have ${fmt(st[r])} t · sells ₡${RES[r].value}/t</small></span>
      <button class="btn sm ghost" data-act="sell" data-arg="${r}" data-arg2="10" ${st[r] >= 1 ? '' : 'disabled'}>SELL 10</button>
      <button class="btn sm" data-act="sell" data-arg="${r}" data-arg2="all" ${st[r] >= 1 ? '' : 'disabled'}>ALL</button>
      ${MARKET.buy[r] ? `<button class="btn sm buy" data-act="buy" data-arg="${r}" data-arg2="10">BUY 10 · ₡${MARKET.buy[r] * 10}</button>` : ''}</div>`).join('');
    return { title: 'Earth Market', kicker: 'Eden exchange', html: `<p class="note">Earth sells only what it can launch: metal, silicon and water, at a steep price per tonne. Everything else has to come from space.</p>${rows}` };
  }

  pBody(id) {
    const s = this.app.state, b = BODY[id], t = S.simNow(s), base = s.bases[id];
    const here = s.presence;
    const km = id === here ? 0 : distKm(here, id, t);
    const docked = S.dockedAt(s, here);
    if (!this.escortSel) this.escortSel = new Set(docked.map((x) => x.id));
    for (const sid of [...this.escortSel]) if (!docked.some((x) => x.id === sid)) this.escortSel.delete(sid);
    const escorts = [...this.escortSel];
    const types = escorts.map((sid) => s.ships.find((x) => x.id === sid).type);
    const kms = S.fleetKms(s, types);
    const inbound = s.trips.filter((tr) => tr.to === id);
    let actions = '';
    if (base && here !== id) actions += `<button class="btn big ghost" data-act="teleport" data-arg="${id}">NEURAL UPLINK · INSTANT</button>`;
    if (id !== here) {
      const cv = S.canVoyage(s, id, escorts);
      const picks = docked.map((x) => `<button class="esc ${this.escortSel.has(x.id) ? 'on' : ''}" data-act="escort" data-arg="${x.id}">${x.type === 'seed' ? 'SEED' : 'HAULER'} #${x.id}<small>${Math.round(SHIPS[x.type].speed * 100)}% · ${SHIPS[x.type].cargo ? `+${SHIPS[x.type].cargo} t` : 'founds base'}</small></button>`).join('');
      // nothing docked here to bring along: say so, and where the ships are
      let solo = '';
      if (!docked.length) {
        const where = s.ships.map((x) => {
          const name = `${x.type === 'seed' ? 'Seed ship' : 'Hauler'} #${x.id}`;
          if (x.status === 'transit') {
            const tr = s.trips.find((r) => r.shipId === x.id);
            return tr ? `${name} · en route to ${BODY[tr.to].name}, ${fmtDur(tr.arrive - t)}` : `${name} · in transit`;
          }
          if (x.status === 'docked') return `${name} · docked at ${BODY[x.at || 'earth'].base}`;
          return null;
        }).filter(Boolean);
        solo = `<p class="note esc-none">No ships are docked at ${BODY[here].base}, so this would be a <b>solo</b> flight. Any ship docked here when you engage joins the convoy and flies in formation with you.${where.length ? `<br>Your ships: ${where.join(' · ')}.` : ' Build haulers or seed ships in <b>FLEET</b> to fly with a convoy.'}</p>`;
      }
      actions += `<div class="plan"><div class="plan-h"><span>AUTOPILOT FLEET</span><b>${fmtDur(S.travelMs(s, here, id, t, kms))}</b></div>
        <div class="escorts"><span class="esc lead">KESTREL SKIFF<small>you · ${SKIFF.cargo} t</small></span>${picks}</div>${solo}
        <div class="plan-f">${fmt(kms)} km/s convoy · hold ${S.fleetCap(s, escorts)} t · from ${BODY[here].name}</div>
        ${!cv.ok ? `<button class="btn big" disabled>${cv.why}</button>` : `${escorts.length ? `<button class="btn big" data-act="voyage" data-arg="${id}" data-arg2="stay">SEND FLEET · STAY HERE</button>` : ''}
        <button class="btn big${escorts.length ? ' ghost' : ''}" data-act="voyage" data-arg="${id}" data-arg2="ride">FLY ALONG → ${b.name.toUpperCase()}</button>`}</div>`;
    } else actions += `<div class="note">${s.aboard ? 'Your fleet is bound here.' : 'You are here.'}</div>`;
    const seedEarth = s.ships.find((x) => x.type === 'seed' && x.status === 'docked');
    const haul = s.ships.find((x) => x.type === 'hauler' && x.status === 'docked' && (x.at || 'earth') !== id);
    if (!base && id !== 'earth' && seedEarth) actions += `<button class="btn big alt" data-act="launchTo" data-arg="${id}" data-arg2="seed">SEND SEED SHIP UNMANNED · ${fmtDur(S.travelMs(s, seedEarth.at || 'earth', id, t, S.shipKms(s, 'seed')))}</button>`;
    if (base && id !== 'earth' && haul) actions += `<button class="btn big alt" data-act="launchTo" data-arg="${id}" data-arg2="hauler">SEND HAULER · ${fmtDur(S.travelMs(s, 'earth', id, t, S.shipKms(s, 'hauler')) * 2)} round trip</button>`;
    const res = Object.entries(b.drones).map(([r, v]) => `<span class="cost">${resIcon(r)}${fmt(v)}/min</span>`).join('') || '<span class="note">Unmineable · but the power is immense.</span>';
    const f = FIELDS[id], tilt = orbitTilt(id, t);
    return {
      title: b.name, kicker: `${kindName[b.kind]} · radius ${fmt(b.radiusKm)} km${tilt >= 0.05 ? ` · orbit tilted ${tilt.toFixed(1)}°` : ''}`,
      html: `${base ? `<div class="sub ok">◉ ${b.base}</div>` : ''}<p>${b.desc}</p>
        ${id !== here ? `<div class="table"><div class="row"><span>Distance from ${BODY[here].name}</span><b>${fmtKm(km)}</b></div>
        <div class="row"><span>Light-time</span><b>${fmtDur((km / C_KMS) * 1000)}</b></div></div>` : ''}
        <h3>Orbital field</h3><div class="field"><b>${f.name}</b><div class="costs">${Object.keys(f.res).map((r) => `<span class="cost">${resIcon(r)}</span>`).join('') || '<span class="note">nothing to collect</span>'}</div></div>
        <h3>Drone yield per level</h3><div class="costs">${res}</div>
        ${inbound.map((tr) => `<div class="note">Inbound ${tr.type === 'found' ? 'Seed Ship' : 'Hauler'} · ETA ${fmtDur(tr.arrive - t)}${s.riding === tr.id ? '' : ` <button class="btn sm" data-act="rejoin" data-arg="${tr.id}">JOIN</button>`}</div>`).join('')}
        <div class="actions">${actions}</div>`,
    };
  }

  pGoals() {
    const s = this.app.state;
    return {
      title: 'Objectives', kicker: `${s.goalIdx}/${GOALS.length} complete`,
      html: GOALS.map((g, i) => `<div class="goal-row ${i < s.goalIdx ? 'done' : i === s.goalIdx ? 'cur' : ''}"><b>${i < s.goalIdx ? '✓' : i + 1}</b><div><strong>${g.title}</strong><p>${g.text}</p></div>${g.reward ? `<span>₡${fmt(g.reward)}</span>` : ''}</div>`).join(''),
    };
  }

  street() { return this.app.mode === 'earth' && !!this.app.earthView && (this.app.earthView.walk.active || this.app.earthView.drive.active || this.app.earthView.air.active || this.app.earthView.ride.active || this.app.earthView.arcade.active); }

  pSettings() {
    const q = this.app.quality, c = this.app.state.craft;
    const dev = this.app.dev ? `<h3>Dev time warp</h3><div class="costs">${[1, 60, 600, 3600].map((k) => `<button class="btn sm" data-act="scale" data-arg="${k}">×${k}</button>`).join('')}</div>` : '';
    return {
      title: 'Settings', kicker: 'System',
      html: `<h3>Craft</h3><p class="note">Now flying the <b>${CRAFTS[c] || CRAFTS.frame}</b>. On EVA, fly the exosuit to your ship (follow the amber YOUR SHIP marker) and tap BOARD SHIP or press B when it lights up. In the ${CRAFTS.skiff}, tap EXIT SHIP (B) to step out: at a station within docking range, and anywhere during a fleet voyage, where the ship holds formation until you return. Both share the same hold and drive. On the surface you always pilot the mech frame.</p>
        <h3>Graphics</h3><div class="seg wide">${['auto', 'ultra', 'high', 'mobile', 'low'].map((k) => `<button class="${(this.app.auto ? 'auto' : q) === k ? 'on' : ''}" data-act="quality" data-arg="${k}">${k.toUpperCase()}</button>`).join('')}</div>
        <p class="note"><b>Auto</b> (recognised: ${esc(this.app.hardware)}${this.app.auto ? `, now ${q.toUpperCase()}` : ''}) picks what suits this computer and keeps adjusting it. Nothing about your hardware leaves it. ULTRA: 4x MSAA, high-DPI, lens effects, sharp shadows. HIGH: bloom and lens effects. MOBILE: the same look tuned for phones (a smaller city around you, fewer cars and people, held at 30 fps). LOW: no post-processing, for older phones. Resolution adapts automatically to hold a smooth frame rate${this.app.fps ? ` (now ${this.app.fps.toFixed(0)} fps)` : ''}.</p>${dev}
        <h3>Sound</h3><div class="seg wide">${['on', 'off'].map((k) => `<button class="${(audio.muted ? 'off' : 'on') === k ? 'on' : ''}" data-act="sound" data-arg="${k}">${k.toUpperCase()}</button>`).join('')}</div>
        ${[['music', 'Music'], ['sounds', 'Sounds']].map(([id, name]) => `<p class="note">${name}</p><div class="seg wide">${[['OFF', 0], ['LOW', 0.35], ['MEDIUM', 0.8], ['FULL', 1]].map(([n, v]) => `<button class="${audio.levels[id] === v ? 'on' : ''}" data-act="level" data-arg="${id}" data-arg2="${v}">${n}</button>`).join('')}</div>`).join('')}
        <h3>How to play</h3><button class="btn big ghost" data-act="help">OPEN THE TUTORIAL</button>
        <h3>Something wrong?</h3><button class="btn big ghost" data-act="report">REPORT A PROBLEM</button>
        <h3>Save</h3><p class="note">Progress saves automatically, and to Telegram Cloud when played inside Telegram.</p>
        <button class="btn danger" data-act="reset">RESET GAME</button>
        <h3>About</h3><p class="note">Planet positions use real inclined orbital elements, so every distance and travel time is computed from where the planets really are right now. Planet maps: Solar System Scope (CC BY 4.0) and NASA/USGS/JPL. Star catalogue: Hipparcos/BSC via d3-celestial. Prototype v0.3.</p>`,
    };
  }

  // ---------- hangar: mech livery ----------
  livery() { return (this._livery ||= loadLivery()); }
  setLivery(l) {
    this._livery = l;
    saveLivery(l);
    this.app.surfaceView?.pilot?.skin?.setLivery(l);
  }
  pHangar() {
    const l = this.livery();
    const sw = (v) => `<i class="sw" style="background:${v.a}"></i><i class="sw" style="background:${v.b}"></i><i class="sw" style="background:${v.c}"></i>`;
    const presets = Object.entries(LIVERIES).map(([k, v]) => `<button class="livery ${l.preset === k ? 'on' : ''}" data-act="livery" data-arg="${k}"><span class="sws">${sw(v)}</span>${v.name}</button>`).join('');
    const pick = ZONES.map(([z, name]) => `<label class="pick"><input type="color" data-livery="${z}" value="${l[z]}"><span>${name}</span></label>`).join('');
    const plate = [['a', 'Main'], ['b', 'Second'], ['c', 'Trim']].map(([z, n]) => `<button class="${(l.metals || '').includes(z) ? 'on' : ''}" data-act="liveryMetal" data-arg="${z}">${n.toUpperCase()}</button>`).join('');
    const skinned = !!this.app.surfaceView?.pilot?.skin;
    return {
      title: 'Hangar', kicker: 'Frame livery',
      html: `${skinned ? '' : '<p class="note">The frame model has not loaded, so the procedural mech is in use; liveries apply once it loads.</p>'}
        <h3>Liveries</h3><div class="liveries">${presets}</div>
        <h3>Custom paint</h3><div class="picks">${pick}</div>
        <h3>Finish</h3><div class="seg wide">${Object.keys(FINISHES).map((k) => `<button class="${l.finish === k ? 'on' : ''}" data-act="liveryFinish" data-arg="${k}">${k.toUpperCase()}</button>`).join('')}</div>
        <h3>Bare metal plating</h3><div class="seg wide">${plate}</div>
        <p class="note">Plated zones turn polished metal in their colour (gold, chrome, gunmetal). Your livery is saved on this device.</p>`,
    };
  }

  showIntro() {
    const o = this.$('overlay');
    o.innerHTML = `<div class="card-lg"><div class="kicker">YEAR 2087 · LOW EARTH ORBIT · 400 KM</div><h1 class="logo"><img src="${import.meta.env.BASE_URL}logo/title.svg" alt="The Open Space"></h1>
      <p>You run a one-skiff salvage outfit out of <b>Eden</b>. Low orbit is a junkyard of dead satellites and spent rocket stages. That scrap is your first fortune.</p>
      <p>Build robot swarms, found outposts, and fly your fleet across the real solar system in <b>real time</b>. Push your drives from 15 km/s to the <b>speed of light</b>: at c, the Sun is 8.3 minutes away.</p>
      <button class="btn big" data-act="start">ENGAGE</button></div>`;
    o.classList.add('show');
  }

  // ---------- tutorial: one card per system, controls for touch or keyboard + mouse ----------
  showTutorial(step) {
    this.tutStep = step;
    this.tutDevice = this.tutDevice || (isTouch() ? 'mobile' : 'desktop');
    const T = TUTORIAL[step], dev = this.tutDevice;
    const rows = T[dev].map(([inp, what]) => {
      const keyboard = inp.startsWith('k:'), label = inp.slice(2);
      const chips = keyboard ? label.replace(/\[([^\]]+)\]/g, '<kbd>$1</kbd>') : `<span class="gest">${label}</span>`;
      return `<div class="tut-row"><div class="tut-in">${chips}</div><div class="tut-do">${what}</div></div>`;
    }).join('');
    const dots = TUTORIAL.map((_, i) => `<button class="tut-dot ${i === step ? 'on' : i < step ? 'done' : ''}" data-act="tutGo" data-arg="${i}" aria-label="Step ${i + 1}"></button>`).join('');
    const o = this.$('overlay');
    o.innerHTML = `<div class="card-lg tut">
      <div class="tut-top"><div class="kicker">HOW TO PLAY · ${step + 1}/${TUTORIAL.length} · ${T.kicker}</div><button class="tut-skip" data-act="tutEnd">SKIP</button></div>
      <h1>${T.title}</h1>
      <p>${T.body}</p>
      <div class="seg wide tut-dev"><button class="${dev === 'mobile' ? 'on' : ''}" data-act="tutDevice" data-arg="mobile">MOBILE · TOUCH</button><button class="${dev === 'desktop' ? 'on' : ''}" data-act="tutDevice" data-arg="desktop">DESKTOP · KEYBOARD</button></div>
      <div class="tut-rows">${rows}</div>
      <div class="tut-dots">${dots}</div>
      <div class="tut-nav">${step ? '<button class="btn ghost" data-act="tutBack">BACK</button>' : '<span></span>'}<button class="btn" data-act="tutNext">${step === TUTORIAL.length - 1 ? "LET'S GO" : 'NEXT'}</button></div>
    </div>`;
    o.classList.add('show');
    if (!this.tutKeys) {
      // desktop: ← / → or Enter to page through, Esc to close
      this.tutKeys = (e) => {
        if (this.tutStep == null || !this.$('overlay').classList.contains('show')) return;
        if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); this.act('tutNext'); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); this.act('tutBack'); }
        else if (e.key === 'Escape') this.act('tutEnd');
      };
      addEventListener('keydown', this.tutKeys);
    }
  }
  endTutorial() {
    this.tutStep = null;
    this.$('overlay').classList.remove('show');
    this.app.state.seenTutorial = true;
    this.app.save();
  }

  showWin() {
    this.winShown = true;
    const s = this.app.state;
    const o = this.$('overlay');
    o.innerHTML = `<div class="card-lg win"><div class="kicker">c = 299,792 km/s</div><h1>LIGHT<br>SPEED</h1>
      <p>Your economy spans ${Object.keys(s.bases).length} worlds. The Sun is now 8 minutes away, Neptune 4 hours.</p>
      <p>Next: interstellar ambitions, rival syndicates and sky pirates. Keep building.</p>
      <button class="btn big" data-act="closeWin">CONTINUE</button></div>`;
    o.classList.add('show');
  }
}
