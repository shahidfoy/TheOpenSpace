import * as THREE from 'three';
import { eden, UPGRADES, LIVERIES, THEMES, DISPLAY_SLOTS } from '../sim/eden.js';
import { DESTINATIONS, DEST, destReady, optionLabel } from '../data/destinations.js';
import { FILTERS, anywhere, dots, itemOf, lookUp, spot } from '../data/navIndex.js';
import { REAGENTS, MIX_COUNT, MIX_RD, mixture } from '../data/reagents.js';
import { GLOWS, PAINTS, SUIT_SKINS, VEH_NAME, kindOf } from '../data/vehicles.js';
import { CAR_PRICES } from '../render/drive/career.js';
import { UNLOCKS } from '../data/loot.js';
import { locker } from '../sim/locker.js';
import { audio } from '../audio/audio.js';
import { isTouch } from './tutorial.js';
import { GAME_MODES, MODE } from '../data/gameModes.js';
import { FLORA, EXPEDITION_SEEDS } from '../data/flora.js';
import { COLLECTIBLES, COLLECTIBLE, RARITY, CATEGORY } from '../data/collectibles.js';
import { ROOMS, HALLS, roomAt } from '../render/eden/layout.js';
import './nav.css';
import { picHtml } from './navPics.js';
import { MapUi } from './navMapUi.js';
import { FleetUi } from './navFleet.js';
import { sideScroll } from './sideScroll.js';
import { dayAt, farText, lightTime, sunTime } from './navGeo.js';
import { BODY, distKm } from '../sim/orbits.js';
import { simNow, travelMs } from '../sim/state.js';
import { reckon } from '../render/eden/starLoom.js';
import { percent } from '../sim/progress.js';
import { dropLoader } from './dropLoader.js';
import { SortBench } from './sortBench.js';

// Eden's interface: the navigation table (destinations, game modes, launch), the panels the ship's stations open
// (garden beds, seed vault, museum cases, lab, upgrades, paint, storage, the display shelf, ship status, the log,
// the deck map), the expedition report when you come home, and the jump to a destination.

const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const STATUS = { live: ['PLAYABLE', 'ok'], partial: ['PARTIAL', 'part'], planned: ['PLANNED', 'plan'], base: ['OUTPOST', 'part'] };
const dur = (ms) => { const s = Math.ceil(ms / 1000); return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m ${s % 60}s` : s < 172800 ? `${Math.floor(s / 3600)}h ${Math.floor(s / 60) % 60}m` : s < 63072e3 ? `${Math.round(s / 86400).toLocaleString('en-US')} days` : `${(s / 31557600).toFixed(1)} years`; };
const rarityTag = (c) => `<span class="ev-rar" style="--c:${RARITY[c.rarity].color}">${RARITY[c.rarity].name}</span>`;
const originName = (o) => ({ eden: 'Eden', garden: 'The Garden', lab: 'The Lab', rift: 'the breach' }[o] || DEST[o]?.name || o);

export class EdenUi {
  constructor(view, root) {
    this.view = view; this.app = view.app;
    const el = (this.el = document.createElement('div'));
    el.className = 'eden-ui';
    el.innerHTML = `
      <div class="ev-nav" hidden>
        <div class="evn-map"><div class="evn-names"></div><div class="evn-tip" hidden></div></div>
        <div class="evn-find evn-pane">
          <div class="evn-brand"><div class="evn-tabs" role="tablist"><button role="tab" data-e="tab" data-a="places">Places</button><button role="tab" data-e="tab" data-a="fleet">Fleet</button></div><span class="evn-clock"></span></div>
          <div class="evn-bar"><span class="evn-glass"></span><input class="evn-q" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Any city, landmark or 48.86, 2.35" role="combobox" aria-expanded="true" aria-controls="evn-list" aria-label="Search for a destination"><button class="evn-clear" data-e="clear" aria-label="Clear the search" hidden>✕</button></div>
          <div class="evn-kinds" role="tablist"></div>
          <div class="evn-list" id="evn-list" role="listbox" aria-label="Destinations"></div>
        </div>
        <div class="evn-scope"><div class="evn-crumbs" role="group" aria-label="Map"></div><div class="evn-zoom"><button data-e="map" data-a="in" aria-label="Nearer">+</button><button data-e="map" data-a="out" aria-label="Farther">−</button></div><div class="evn-foot"></div></div>
        <div class="evn-modes" role="group" aria-label="Game mode"></div>
        <div class="evn-card evn-pane"></div>
        <button class="evn-x" data-e="closeNav" aria-label="Close navigation">✕</button>
      </div>
      <div class="ev-panel" hidden><div class="evp-box"><button class="evp-x" data-e="close">✕</button><div class="evp-body"></div></div></div>
      <canvas class="ev-warp" hidden></canvas>`;
    root.appendChild(el);
    this.$nav = el.querySelector('.ev-nav'); this.$panel = el.querySelector('.ev-panel'); this.$body = el.querySelector('.evp-body');
    this.$warp = el.querySelector('.ev-warp');
    this.dest = eden.s.nav.last && (DEST[eden.s.nav.last] || itemOf(eden.s.nav.last)) ? eden.s.nav.last : 'shibuya'; this.opt = 0; this.kindShown = 'all'; this.hi = -1; this.rows = [];
    this.$q = el.querySelector('.evn-q'); this.$list = el.querySelector('.evn-list');
    for (const q of ['.evn-list', '.evn-kinds', '.evn-modes']) sideScroll(this.$nav.querySelector(q));
    this.tab = 'places'; this.fleet = new FleetUi(this, dur);
    this.map = new MapUi(this, el.querySelector('.evn-map'), el.querySelector('.evn-crumbs'), el.querySelector('.evn-foot'));
    // typing: the list follows letter by letter. Nothing typed here reaches the game
    this.$q.addEventListener('input', () => { this.hi = this.$q.value.trim() ? 0 : -1; this.renderList(); this.$list.scrollTop = 0; });
    this.$q.addEventListener('keydown', (e) => { e.stopPropagation(); this.typed(e); });
    this.$q.addEventListener('keyup', (e) => e.stopPropagation());
    this.$q.addEventListener('focus', () => this.$nav.classList.add('finding'));
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-e]');
      if (b) { if (!b.disabled) this.click(b.dataset.e, b.dataset.a, b.dataset.b); return; }
      if (e.target === this.$panel) this.close();
    });
    addEventListener('keydown', (e) => this.key(e));
    eden.on((w) => { if (!this.$panel.hidden && this.kind) this.render(); if (!this.$nav.hidden) { this.renderNav(); if (w === 'nav') this.renderList(); } });
  }
  get open() { return !this.$nav.hidden || !this.$panel.hidden || this.launching; }
  get navOpen() { return !this.$nav.hidden; }

  // ---------------- interactions from the ship (E on a station) → handled?
  act(a, it = {}) {
    const v = this.view, arg = it.arg;
    switch (a) {
      case 'nav': this.openNav(); return true;
      case 'modes': this.openNav(true); return true;
      case 'plot': {
        const k = eden.growth(arg), p = eden.s.plots[arg];
        if (arg < eden.plotsOpen() && p.sp && k >= 1) { this.harvest(arg); return true; }
        this.show('plot', arg); return true;
      }
      case 'theme': {
        const ids = Object.keys(THEMES), next = ids[(ids.indexOf(eden.s.theme) + 1) % ids.length];
        eden.setTheme(next); this.toast(`Room lighting · ${THEMES[next].name}`, 'good'); return true;
      }
      case 'bed': v.fade(() => { v.nightLights = !v.nightLights; }); this.toast(v.nightLights ? 'Lights up' : 'Lights down · the Garden keeps growing while you rest', ''); return true;
      case 'sit': v.sitDown(arg); return true;
      case 'note': this.toast(arg, ''); return true;
      case 'koi': { const P = v.ctrl; if (P && !v.water?.feed(P.pos, P.yaw)) this.toast('They have plenty for now', ''); return true; }
      case 'pet': v.petOne?.(arg); eden.s.pets = (eden.s.pets || 0) + 1; eden.save(); return true;
      case 'form': v.turnFox?.(arg); return true;
      case 'map': case 'status': case 'log': case 'seeds': case 'tree': case 'loom': case 'case': case 'lab': case 'upgrades': case 'gene': case 'livery': case 'garage': case 'mix': case 'sort': case 'storage': case 'display':
        this.show(a, arg); return true;
    }
    return false;
  }
  toast(t, k) { this.app.hud?.toast(t, k); }

  // ---------------- the navigation table
  openNav(modes = false) {
    this.$nav.hidden = false; this.$panel.hidden = true;
    this.view.navOpen = true; this.view.navT = 0;
    document.body.classList.add('eden-nav');
    this.focusModes = modes; this.tab = 'places'; this.marktab();
    this.$nav.classList.remove('finding'); this.$q.value = '';
    this.renderNav(); this.renderList();
    this.view.galaxy?.setDots(dots()); this.syncGalaxy(); this.map.open();
    if (!modes && !isTouch() && innerWidth > 980) this.$q.focus({ preventScroll: true }); // (on a phone that would throw the keyboard over everything, and in a narrow window the search's page)
  }
  closeNav() { this.$q.blur(); this.$nav.hidden = true; this.view.navOpen = false; this.view.snapCam = false; document.body.classList.remove('eden-nav'); }
  // the page of what's picked: a destination's own, or one made up for a place found by name
  get page() {
    if (DEST[this.dest]) return DEST[this.dest];
    if (this.made?.id !== this.dest) { const it = itemOf(this.dest); this.made = it ? spot(it) : null; }
    return this.made || DEST.shibuya;
  }
  modeOptions(d) { return d.options.filter((o) => o.modes.includes(eden.s.mode)); }
  // the vehicle an option goes down with: the one you picked in the hangar, else its usual
  rideOf(o) { const t = o.drop?.pick && eden.s.ride?.[o.drop.pick]; return t && this.app.state.earth.cars.includes(t) && !(o.drop.pick === 'bike' && (t === 'bicycle' || t === 'skateboard')) ? t : o.drop?.car; }
  nameOf(o) { const t = o.drop?.pick && this.rideOf(o); return optionLabel(o) + (t && t !== o.drop.car ? ` · your ${VEH_NAME[t].toLowerCase()}` : ''); }

  // the places to go, or your ships
  setTab(t) {
    if (t === this.tab) return; this.tab = t; const F = t === 'fleet'; this.marktab(); this.$list.scrollTop = this.$list.scrollLeft = 0; this.$q.value = ''; this.hi = -1; this.$q.blur(); this.$nav.classList.remove('finding');
    if (F) this.fleet.open(); else { this.renderNav(); this.renderList(); this.syncGalaxy(); this.map.line(); }
  }
  marktab() { this.$nav.classList.toggle('fleet', this.tab === 'fleet'); for (const b of this.$nav.querySelectorAll('[data-e="tab"]')) { b.classList.toggle('on', b.dataset.a === this.tab); b.setAttribute('aria-selected', b.dataset.a === this.tab); } }
  // the list: what you typed finds; with nothing typed, where you've been, what you starred and the destinations
  renderList() {
    if (this.tab === 'fleet') return;
    const q = this.$q.value, F = this.kindShown, L = this.$list, N = eden.s.nav;
    this.$nav.querySelector('.evn-clear').hidden = !q;
    this.$nav.querySelector('.evn-kinds').innerHTML = FILTERS.map(([id, n]) => `<button role="tab" aria-selected="${id === F}" class="${id === F ? 'on' : ''}" data-e="kind" data-a="${id}">${n}</button>`).join('');
    const rows = (this.rows = []), row = (it, mark) => {
      const i = rows.push(it) - 1, st = it.world ? (this.app.state.bases?.[it.world] ? null : 'NO BASE') : it.dest ? destReady(DEST[it.dest], this.app.state).ok ? null : DEST[it.dest].status === 'planned' ? 'PLANNED' : 'LOCKED' : null, on = it.dest ? it.dest === this.dest && (!it.opt || this.modeOptions(this.page)[this.opt]?.id === it.opt) : it.id === this.dest, star = N.saved.includes(it.id);
      const nm = mark ? `${esc(it.name.slice(0, mark[0]))}<mark>${esc(it.name.slice(...mark))}</mark>${esc(it.name.slice(mark[1]))}` : esc(it.name);
      return `<div class="evn-row${on ? ' on' : ''}${i === this.hi ? ' hi' : ''}${st ? ' dim' : ''}" role="option" id="evn-r${i}" aria-selected="${on}" data-e="row" data-a="${i}">${picHtml(it.opt && it.dest === 'holo' ? it : it.opt ? { ...it, id: null } : it)}<span><b>${nm}</b><small>${esc(it.region)}</small></span>${st ? `<em>${st}</em>` : ''}<button class="evn-star${star ? ' on' : ''}" data-e="star" data-a="${it.id}" aria-label="${star ? 'Remove from saved' : 'Save'}">${star ? '★' : '☆'}</button></div>`;
    };
    let h = '';
    if (q.trim() || F !== 'all') {
      const found = lookUp(q, F);
      h = found.length ? found.map((r) => row(r.item, r.mark)).join('') : `<p class="evn-none">Nothing called “${esc(q.trim())}”${F === 'all' ? '' : ' of this kind'}. ${F === 'all' ? 'Any spot on Earth works by its coordinates, like 35.36, 138.73.' : '<button data-e="kind" data-a="all">Look in all of them</button>'}</p>`;
    } else {
      const of = (ids) => ids.map(itemOf).filter(Boolean), rec = of(N.recent).slice(0, 4), sav = of(N.saved);
      h = `<div class="evn-big">${DESTINATIONS.map((d) => { const it = itemOf(d.id), i = rows.push(it) - 1, r = destReady(d, this.app.state); return `<button class="evn-dest${d.id === this.dest ? ' on' : ''}${r.ok ? '' : ' dim'}${i === this.hi ? ' hi' : ''}" id="evn-r${i}" role="option" aria-selected="${d.id === this.dest}" data-e="row" data-a="${i}">${picHtml(d)}<b>${esc(d.name)}</b>${r.ok ? '' : `<span class="evn-dst">${d.status === 'planned' ? 'PLANNED' : 'LOCKED'}</span>`}</button>`; }).join('')}</div>
        <button class="evn-any" data-e="any"><i>⚄</i>Surprise me</button>
        ${sav.length ? `<div class="evn-sec">Saved</div>${sav.map((i) => row(i)).join('')}` : ''}${rec.length ? `<div class="evn-sec">Lately</div>${rec.map((i) => row(i)).join('')}` : ''}`;
    }
    L.innerHTML = h;
    this.$q.setAttribute('aria-activedescendant', this.hi >= 0 ? `evn-r${this.hi}` : '');
  }
  // keys in the search box
  typed(e) {
    const n = this.rows.length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (n) { this.hi = (this.hi + (e.key === 'ArrowDown' ? 1 : n - 1) + (this.hi < 0 && e.key === 'ArrowUp' ? 1 : 0)) % n; this.mark(); } }
    else if (e.key === 'Enter') { const it = this.rows[Math.max(0, this.hi)]; if (this.hi < 0 || this.isPicked(it)) this.launch(); else this.pick(it); }
    else if (e.key === 'Escape') { if (this.$q.value) { this.$q.value = ''; this.hi = -1; this.renderList(); } else this.closeNav(); }
    else return;
    e.preventDefault();
  }
  mark() { this.$list.querySelectorAll('.hi').forEach((x) => x.classList.remove('hi')); const r = this.$list.querySelector(`#evn-r${this.hi}`); r?.classList.add('hi'); r?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); this.$q.setAttribute('aria-activedescendant', `evn-r${this.hi}`); }
  isPicked(it) { return !!it && (it.dest ? it.dest === this.dest && (!it.opt || this.modeOptions(this.page)[this.opt]?.id === it.opt) : it.id === this.dest); }
  // something from the list: its page, and for a ready made drop its own line on that page
  pick(it) {
    if (!it) return;
    this.dest = it.dest || it.id; this.opt = 0;
    if (it.opt) { if (!this.modeOptions(this.page).some((o) => o.id === it.opt)) eden.setMode('open'); this.opt = Math.max(0, this.modeOptions(this.page).findIndex((o) => o.id === it.opt)); }
    else if (!this.modeOptions(this.page).length && this.page.options.length) eden.setMode(this.page.options[0].modes[0]); // (nothing there in this mode: the first it has)
    this.hi = this.rows.indexOf(it);
    if (isTouch()) this.$q.blur(); this.$nav.classList.remove('finding');
    this.renderNav(); this.renderList(); this.syncGalaxy(); this.map.line(); this.view.syncButtons?.();
    this.$nav.querySelector('.evn-card').scrollTop = 0;
  }
  renderNav() {
    if (this.tab === 'fleet') return;
    const s = this.app.state, mode = MODE[eden.s.mode], d = this.page, r = destReady(d, s), opts = this.modeOptions(d);
    this.$nav.querySelector('.evn-modes').innerHTML = GAME_MODES.map((m) => { const n = d.options.some((o) => o.modes.includes(m.id)); return `<button class="evn-mode${m.id === mode.id ? ' on' : ''}${n ? '' : ' none'}" aria-pressed="${m.id === mode.id}" data-e="mode" data-a="${m.id}" title="${esc(m.blurb)}"><i>${m.icon}</i><b>${m.name}</b></button>`; }).join('');
    if (this.opt >= opts.length) this.opt = 0;
    const playable = r.ok && opts.length && mode.status !== 'planned';
    const t = simNow(s), here = s.presence, onEarth = d.world === 'earth' && d.lat != null && !d.more, away = BODY[d.world] && d.world !== here ? distKm(here, d.world, t) : 0;
    const facts = onEarth ? [['Time there', sunTime(d, t)], ['Light', dayAt(d, t)]] : away ? [['Distance', farText(away)], ['By light', lightTime(away)], ['By your ship', dur(travelMs(s, here, d.world, t))]] : [];
    const why = mode.status === 'planned' ? `${mode.name} is planned · not playable yet` : !r.ok ? r.why : !opts.length ? `Nothing here for ${mode.name} yet · try Open World` : '';
    const seeds = (EXPEDITION_SEEDS[d.spot ? 'earth' : d.id] || []).map((sp) => FLORA[sp].name);
    const left = COLLECTIBLES.filter((c) => c.origin === (d.spot ? 'earth' : d.id)), got = left.filter((c) => eden.isFound(c.id)).length;
    const card = this.$nav.querySelector('.evn-card'), star = eden.s.nav.saved.includes(d.id);
    const coord = d.lat != null && !d.more ? `${Math.abs(d.lat).toFixed(2)}° ${d.lat >= 0 ? 'N' : 'S'}, ${Math.abs(d.lon).toFixed(2)}° ${d.lon >= 0 ? 'E' : 'W'}` : '';
    // a new destination slides in; a refresh of the same one (a garden tick, say) doesn't replay it
    if (card.dataset.dest !== d.id) { card.dataset.dest = d.id; card.classList.remove('swap'); void card.offsetWidth; card.classList.add('swap'); }
    card.innerHTML = `
      <div class="evn-hero">${picHtml(d, true)}<button class="evn-star${star ? ' on' : ''}" data-e="star" data-a="${esc(d.id)}" aria-label="${star ? 'Remove from saved' : 'Save this place'}">${star ? '★' : '☆'}</button>
        <div class="evn-title"><small>${esc(d.kicker)}</small><h2>${esc(d.name)}</h2><div class="evn-tag">${esc(d.spot ? d.region : d.tagline)}</div></div></div>
      <div class="evn-facts">${facts.map(([k, v]) => `<span><small>${k}</small><b>${esc(v)}</b></span>`).join('')}${coord && onEarth ? `<span><small>Position</small><b>${esc(coord)}</b></span>` : ''}</div>
      ${opts.length && r.ok ? `<div class="evn-sec">How to arrive</div><div class="evn-opts">${opts.map((o, i) => `<button class="evn-opt${i === this.opt ? ' on' : ''}" aria-pressed="${i === this.opt}" data-e="opt" data-a="${i}"><i>${i + 1}</i>${esc(this.nameOf(o))}</button>`).join('')}</div>` : ''}
      ${why ? `<div class="evn-why">${esc(why)}${d.body && d.body !== 'earth' && !s.bases[d.body] && mode.status !== 'planned' ? `<button data-e="fleetTo" data-a="${d.body}">Open Fleet</button>` : ''}</div>` : ''}
      <p class="evn-desc">${esc(d.desc)}</p>
      <div class="evn-tags">${d.tags.map((t, i) => `<span class="t${i % 3}">${esc(t)}</span>`).join('')}</div>
      ${seeds.length || left.length ? `<div class="evn-rew">${seeds.length ? `<span>❋ Seeds: ${esc([...new Set(seeds)].join(', '))}</span>` : ''}${left.length ? `<span>◆ Discoveries: ${got}/${left.length} found</span>` : ''}</div>` : ''}
      <button class="evn-launch" data-e="launch" ${playable ? '' : 'disabled'}><b>LAUNCH</b></button>`;
    this.$nav.querySelector('.evn-card').classList.toggle('ready', !!playable); this.tickClock();
    this.$nav.classList.toggle('modes', !!this.focusModes);
  }
  tickClock() {
    const c = this.$nav.querySelector('.evn-clock');
    if (c) c.textContent = `${new Date().toISOString().slice(11, 16)} UTC`;
  }
  // the HUD's DROP TO EARTH: straight down to the last Earth place picked at the table (Shibuya at first), in the
  // current game mode if it has a way down there, else in Open World
  dropTarget() {
    let d = this.page;
    if (d?.world !== 'earth' || d.status === 'planned' || !destReady(d, this.app.state).ok) d = DEST.shibuya;
    const mode = MODE[eden.s.mode], opts = this.modeOptions(d);
    const ok = mode.status !== 'planned' && opts.length;
    const o = ok ? opts[d.id === this.dest ? Math.min(this.opt, opts.length - 1) : 0] : d.options.find((x) => x.modes.includes('open'));
    return { d, o, mode: ok ? mode : MODE.open };
  }
  quickDrop() {
    if (this.launching) return;
    const { d, o, mode } = this.dropTarget();
    if (mode.id !== eden.s.mode) eden.setMode(mode.id);
    this.dest = d.id; this.opt = Math.max(0, this.modeOptions(d).indexOf(o));
    this.launch();
  }
  syncGalaxy() {
    const d = this.page, G = this.view.galaxy;
    if (!G) return;
    const p = d.world === 'earth' && !d.more; G.select(d.world, p ? d.lat : null, p ? d.lon : null);
  }
  click(e, a, b) {
    if (e === 'close') return this.close();
    if (e === 'closeNav') { if (this.$nav.classList.contains('finding') && isTouch()) { this.$q.value = ''; this.hi = -1; this.$q.blur(); this.$nav.classList.remove('finding'); this.renderList(); return; } return this.closeNav(); }
    if (e === 'mode') { eden.setMode(a); this.opt = 0; this.focusModes = false; this.renderNav(); this.renderList(); return; }
    if (e === 'tab') return this.setTab(a);
    if (e === 'fleetTo') { const q = this.app.state.ships.find((x) => x.type === 'seed' && x.status === 'docked'); this.fleet.sel = q ? q.id : 'me'; this.fleet.to = a; return this.setTab('fleet'); }
    if (this.fleet.click(e, a)) return;
    if (e === 'map') return this.map.go(a);
    if (e === 'row') return this.pick(this.rows[+a]);
    if (e === 'any') { const it = anywhere(); this.rows.push(it); return this.pick(it); }
    if (e === 'star') { eden.star(a); return; }
    if (e === 'kind') { this.kindShown = a; this.hi = -1; this.renderList(); this.$list.scrollTop = 0; if (a !== 'all') this.$nav.classList.add('finding'); return; }
    if (e === 'clear') { this.$q.value = ''; this.hi = -1; this.renderList(); this.$q.focus(); return; }
    if (e === 'opt') { this.opt = +a; this.renderNav(); this.view.syncButtons?.(); return; }
    if (e === 'launch') return this.launch();
    this.panelClick(e, a, b);
  }
  key(e) {
    if (this.app.mode !== 'ship' || this.launching) return;
    if (!this.$panel.hidden && e.code === 'Escape') { this.close(); e.stopPropagation(); return; }
    if (this.$nav.hidden) {
      if (e.code === 'KeyM' && !e.repeat && !this.view.helm && !this.view.uiBusy?.()) this.show('map');
      return;
    }
    const mi = GAME_MODES.findIndex((m) => m.id === eden.s.mode);
    if (e.code === 'Escape') this.closeNav();
    else if (this.tab === 'fleet') { if (e.code !== 'Enter' || e.target.closest?.('button')) return; this.fleet.send(); }
    else if (e.code === 'ArrowDown' || e.code === 'ArrowUp') { this.$q.focus(); this.typed(e); return; }
    else if (e.code === 'ArrowRight' || e.code === 'ArrowLeft') this.click('mode', GAME_MODES[(mi + (e.code === 'ArrowRight' ? 1 : GAME_MODES.length - 1)) % GAME_MODES.length].id);
    else if (e.code === 'Enter') { if (e.target.closest?.('button')) return; this.launch(); }
    else if (/^Digit[1-9]$/.test(e.code)) { this.opt = +e.code.slice(5) - 1; this.renderNav(); }
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && /\S/.test(e.key)) { this.$q.focus(); return; } // (just start typing: the letter lands in the box)
    else return;
    e.preventDefault();
  }

  // ---------------- launching: the dive into the hologram, the jump, and arriving
  launch() {
    const d = this.page, o = this.modeOptions(d)[this.opt], mode = MODE[eden.s.mode];
    if (!o || !destReady(d, this.app.state).ok || mode.status === 'planned' || this.launching) return;
    const v = this.view, app = this.app;
    this.launching = true;
    eden.went(d.id);
    this.closeNav();
    v.dive = { t: 0 };
    this.warp(1.7, () => {
      this.launching = false; v.dive = null;
      app.expedition = { dest: d.spot ? 'earth' : d.far ? d.body : d.id, ...((d.spot || d.far) && { place: d.name }), mode: mode.id, kind: o.kind, at: Date.now() };
      if (o.kind === 'spot') v.earthDrop('spot', { ...o.drop, car: this.rideOf(o) }, true);
      else if (o.kind === 'act' || o.kind === 'place') v.earthDrop(o.kind, o.id, true);
      else if (o.kind === 'base') app.teleport(o.id);
      else if (o.id === 'sg') v.travel('sg', 0);
      else if (o.id === 'track') v.testDrive();
      else if (o.id === 'waves') v.fade(() => { v.go(v.sim); v.startMech(); setTimeout(() => v.arena?.start(), 900); });
      else v.fade(() => v.go(v.sim));
      this.arrive(mode, o);
    });
  }
  // what a mode does once you're there
  arrive(mode, o) {
    const app = this.app;
    const whenDown = (fn) => { let n = 0; const t = setInterval(() => { if (++n > 240 || (!dropLoader.active && app.mode === 'earth')) { clearInterval(t); if (app.mode === 'earth') fn(); } }, 500); };
    if (o.kind !== 'act' && o.kind !== 'place' && o.kind !== 'spot') { if (mode.id === 'survival') this.toast('Survival · outlast the waves', 'good'); return; }
    if (mode.id === 'story') whenDown(() => { app.hud.open('phone'); app.hud.toast('Story missions · pick one from your phone (P)', 'good'); });
    else if (mode.id === 'creative') whenDown(() => app.hud.toast('Creative · no goals: press O for photo mode, fly anywhere', 'good'));
    else whenDown(() => app.hud.toast('Open world · ⌂ EDEN brings you home with what you found', 'good'));
  }
  // light-speed streaks, then white
  warp(secs, done) {
    const cv = this.$warp, g = cv.getContext('2d');
    cv.width = innerWidth; cv.height = innerHeight; cv.hidden = false;
    const N = 420, st = Array.from({ length: N }, () => ({ a: Math.random() * 6.283, r: Math.random() * 0.9 + 0.02, v: 0.4 + Math.random() * 1.2, c: Math.random() < 0.3 ? '#c9a8ff' : Math.random() < 0.5 ? '#7fe6ff' : '#ffffff' }));
    const t0 = performance.now();
    const tick = (now) => {
      const t = (now - t0) / 1000, k = Math.min(1, t / secs), W = cv.width, H = cv.height, cx = W / 2, cy = H / 2, R = Math.hypot(W, H) / 2;
      g.fillStyle = `rgba(2,4,10,${0.25 + k * 0.5})`; g.fillRect(0, 0, W, H);
      const sp = Math.pow(k, 2.2);
      for (const s of st) {
        s.r += s.v * (0.002 + sp * 0.06);
        if (s.r > 1.2) s.r = 0.02;
        const r0 = s.r * R, r1 = r0 * (1 + sp * 0.5 + 0.02);
        g.strokeStyle = s.c; g.globalAlpha = Math.min(1, s.r * 2) * (0.3 + k * 0.7); g.lineWidth = 1 + sp * 2;
        g.beginPath(); g.moveTo(cx + Math.cos(s.a) * r0, cy + Math.sin(s.a) * r0); g.lineTo(cx + Math.cos(s.a) * r1, cy + Math.sin(s.a) * r1); g.stroke();
      }
      g.globalAlpha = 1;
      if (k > 0.82) { g.fillStyle = `rgba(230,245,255,${(k - 0.82) / 0.18})`; g.fillRect(0, 0, W, H); }
      if (k < 1) requestAnimationFrame(tick);
      else { done(); setTimeout(() => { cv.style.transition = 'opacity 0.5s'; cv.style.opacity = 0; setTimeout(() => { cv.hidden = true; cv.style.opacity = 1; cv.style.transition = ''; }, 520); }, 150); }
    };
    requestAnimationFrame(tick);
  }

  // ---------------- the expedition report (main.js calls this when you come home)
  report(out) {
    const d = DEST[out.dest];
    const seeds = Object.entries(out.seeds);
    this.kind = null;
    this.$body.innerHTML = `<small class="evp-kick">EXPEDITION REPORT</small><h3>${esc(out.place || d?.name || out.dest)}</h3>
      <div class="evp-sub">${Math.max(1, Math.round(out.secs / 60))} min on the ground</div>
      ${out.secs < 45 ? '<p class="evp-note">Too short to bring anything back: stay out at least a minute to collect seeds, and a couple of minutes for a chance at a discovery.</p>' : ''}
      ${seeds.length ? `<div class="evp-sec">SEEDS COLLECTED</div><div class="evp-grid">${seeds.map(([sp, n]) => `<div class="evp-item"><i style="--c:${FLORA[sp].color}">❋</i><b>${esc(FLORA[sp].name)} ×${n}</b><small>plant them in the Garden</small></div>`).join('')}</div>` : ''}
      ${out.found.length ? `<div class="evp-sec">DISCOVERIES · SENT TO THE LAB</div><div class="evp-grid">${out.found.map((id) => `<div class="evp-item"><i style="--c:${RARITY[COLLECTIBLE[id].rarity].color}">◆</i><b>Unidentified sample</b><small>${rarityTag(COLLECTIBLE[id])} · analyse it in the Lab</small></div>`).join('')}</div>` : out.secs >= 90 ? '<p class="evp-note">No new discoveries this time. Upgrade the Expedition Scanner for better odds.</p>' : ''}
      ${out.rd ? `<div class="evp-sec">RESEARCH DATA</div><div class="evp-big">+${out.rd} RD</div>` : ''}
      <button class="evp-btn" data-e="close">BACK TO EDEN</button>`;
    this.$panel.hidden = false;
  }

  // ---------------- panels
  show(kind, arg) { this.kind = kind; this.arg = arg; this.$nav.hidden = true; this.view.navOpen = false; this.render(); this.$panel.hidden = false; this.$panel.className = `ev-panel k-${kind}`; }
  close() { this.$panel.hidden = true; this.kind = null; }
  harvest(i) {
    const h = eden.harvest(i);
    if (!h) return;
    this.toast(`Harvested ${FLORA[h.sp].name} · +${h.seeds} seed${h.seeds > 1 ? 's' : ''} · +${h.rd} RD${h.specimen ? ` · ${COLLECTIBLE[h.specimen].name} added to the Collection` : ''}`, 'good');
  }
  render() {
    const k = this.kind, a = this.arg, S = eden.s;
    let h = '';
    if (k === 'sort') { (this.sorting ||= new SortBench()).mount(this.$body); return; } // (it draws itself, and is not to be built anew in the middle of a pour)
    if (k === 'plot') {
      const p = S.plots[a], open = a < eden.plotsOpen();
      h = `<small class="evp-kick">THE GARDEN · BED ${a + 1}</small>`;
      if (!open) h += `<h3>Locked bed</h3><p class="evp-note">Open more beds with the Garden Expansion upgrade (${UPGRADES.beds.costs[S.upgrades.beds] ?? '—'} RD) at the research terminal or the hangar's upgrade bay.</p>`;
      else if (p.sp) {
        const F = FLORA[p.sp], g = eden.growth(a), left = eden.growTime(p.sp) * (1 - g);
        h += `<h3>${esc(F.name)}</h3><div class="evp-sub">from ${esc(F.origin)}</div><p>${esc(F.desc)}</p>
          <div class="evp-bar"><i style="width:${(g * 100).toFixed(1)}%;--c:${F.color}"></i></div>
          <div class="evp-sub">${g >= 1 ? 'Ready to harvest' : `${Math.floor(g * 100)}% grown · ready in ${dur(left)}`}</div>
          ${g >= 1 ? `<button class="evp-btn" data-e="harvest" data-a="${a}">HARVEST</button>` : '<p class="evp-note">Plants keep growing in real time, also while you are away on an expedition.</p>'}`;
      } else {
        const have = Object.entries(S.seeds).filter(([, n]) => n > 0);
        h += `<h3>Plant a seed</h3>${have.length ? `<div class="evp-grid">${have.map(([sp, n]) => `<button class="evp-item btn" data-e="plant" data-a="${a}" data-b="${sp}"><i style="--c:${FLORA[sp].color}">❋</i><b>${esc(FLORA[sp].name)} ×${n}</b><small>${FLORA[sp].grow * (1 - 0.15 * S.upgrades.hydro) | 0} min · +${FLORA[sp].rd} RD</small></button>`).join('')}</div>` : '<p class="evp-note">No seeds. Go on an expedition from the bridge: you bring seeds back from every place you visit.</p>'}`;
      }
    } else if (k === 'seeds') {
      h = `<small class="evp-kick">THE GARDEN</small><h3>Seed vault</h3><div class="evp-grid">${Object.entries(FLORA).map(([sp, F]) => `<div class="evp-item${S.seeds[sp] ? '' : ' off'}"><i style="--c:${F.color}">❋</i><b>${esc(F.name)} ×${S.seeds[sp] || 0}</b><small>${esc(F.origin)} · ${F.grow} min</small></div>`).join('')}</div>
        <p class="evp-note">Seeds come back from expeditions (each place has its own plants) and from every harvest. Walk up to a bed and press E to plant.</p>`;
    } else if (k === 'tree') {
      h = `<small class="evp-kick">THE GARDEN</small><h3>The Tree of Life</h3><p>A cherry, grown from the First Seed (it's in the Collection) the year Eden launched. Its roots run through every wing of the ship, and nobody planned that. The petals never stop falling, and it is never bare. For everything you find out there, one more light opens in its crown; for every world you visit, a young tree of that world comes up in the Garden.</p>
        <div class="evp-sub">${eden.count()} lights in the crown · ${S.plots.filter((p) => p.sp).length} beds planted · ${Object.values(S.seeds).reduce((x, y) => x + y, 0)} seeds in the vault</div>`;
    } else if (k === 'loom') {
      const p = reckon(this.app), row = (q) => `<div class="ev-strand${q.k >= 1 ? ' full' : ''}" style="--c:${q.c}"><b>${esc(q.name)}</b><span>${q.n} / ${q.all}</span><div class="evp-bar"><i style="width:${(q.k * 100).toFixed(1)}%;--c:${q.c}"></i></div><small>${q.k >= 1 ? 'All of it' : esc(q.hint)}</small></div>`;
      h = `<small class="evp-kick">THE GARDEN · THE STAR LOOM</small><h3>${percent(p.all)}% of everything</h3><div class="ev-loom">${[['found', 'DISCOVERED', p.found, '#7fdcff'], ['done', 'COMPLETED', p.done, '#ffc561']].map(([of, t, n, c]) => `<section><div class="ev-sum" style="--c:${c}"><strong>${percent(n)}%</strong><span>${t}</span></div>${p.strands.filter((q) => q.of === of).map(row).join('')}</section>`).join('')}</div>`;
    } else if (k === 'case') {
      const c = COLLECTIBLE[a], f = eden.isFound(a), an = eden.analyzed(a);
      if (!f) h = `<small class="evp-kick">THE COLLECTION · ${esc(CATEGORY[c.cat].toUpperCase())}</small><h3>Undiscovered</h3><p class="evp-note">${c.origin === 'alien' || c.origin === 'deep' ? 'Its signal comes from beyond the charted destinations. Not reachable yet.' : c.origin === 'rift' ? 'It is on the far side of a tear in time. Extraction missions bring such things back.' : `Something waits to be found on an expedition to ${esc(originName(c.origin))}.`}</p>${rarityTag(c)}`;
      else if (!an) h = `<small class="evp-kick">THE COLLECTION</small><h3>Unidentified sample</h3><div class="evp-sub">found at ${esc(originName(c.origin))} · ${new Date(S.found[a].at).toLocaleDateString()}</div><p class="evp-note">Take it to the Research Lab's analysis chamber to identify it.</p>${rarityTag(c)}`;
      else h = `<small class="evp-kick">THE COLLECTION · ${esc(CATEGORY[c.cat].toUpperCase())}</small><h3>${esc(c.name)}</h3>${rarityTag(c)}
        <dl class="evp-meta"><dt>Origin</dt><dd>${esc(originName(c.origin))}</dd><dt>Category</dt><dd>${esc(CATEGORY[c.cat])}</dd><dt>Catalogued</dt><dd>${new Date(S.found[a].at).toLocaleDateString()}</dd></dl><p>${esc(c.desc)}</p>
        <button class="evp-btn ghost" data-e="toShelf" data-a="${a}">SHOW IN MY QUARTERS</button>`;
    } else if (k === 'lab') {
      const waiting = Object.keys(S.found).filter((id) => !eden.analyzed(id) && id !== S.analysis?.id);
      h = '<small class="evp-kick">RESEARCH LAB</small><h3>Analysis chamber</h3>';
      if (S.analysis) { const c = COLLECTIBLE[S.analysis.id], g = eden.analysisK(); h += `<div class="evp-sub">Analysing ${/^[aeiou]/i.test(RARITY[c.rarity].name) ? 'an' : 'a'} ${RARITY[c.rarity].name.toLowerCase()} sample from ${esc(originName(c.origin))}</div><div class="evp-bar"><i style="width:${(g * 100).toFixed(1)}%;--c:#b98bff"></i></div><div class="evp-sub">${Math.floor(g * 100)}% · ${dur(S.analysis.dur * (1 - g))} left</div>`; }
      h += waiting.length || S.analysis ? (waiting.length ? `<div class="evp-sec">SAMPLES WAITING</div><div class="evp-grid">${waiting.map((id) => { const c = COLLECTIBLE[id]; return `<button class="evp-item btn" data-e="analyze" data-a="${id}" ${S.analysis ? 'disabled' : ''}><i style="--c:${RARITY[c.rarity].color}">◆</i><b>Sample · ${esc(originName(c.origin))}</b><small>${rarityTag(c)} · ${dur(eden.analysisTime(id))}</small></button>`; }).join('')}</div>` : '')
        : '<p class="evp-note">No samples waiting. Discoveries from expeditions come here to be identified.</p>';
      h += '<p class="evp-note">Analysis earns research data (RD). Epic and legendary samples also yield a Void Bloom seed.</p>';
    } else if (k === 'upgrades') {
      h = `<small class="evp-kick">EDEN SYSTEMS</small><h3>Upgrades</h3><div class="evp-sub">${S.rd} RD available · earn RD from harvests, analysis and expeditions</div><div class="evp-list">${Object.entries(UPGRADES).map(([id, U]) => {
        const lv = S.upgrades[id], c = eden.upgradeCost(id);
        return `<div class="evp-up"><i>${U.icon}</i><div><b>${esc(U.name)} <span>${'●'.repeat(lv)}${'○'.repeat(U.costs.length - lv)}</span></b><small>${esc(U.desc)}</small></div><button class="evp-btn sm" data-e="buy" data-a="${id}" ${c == null || S.rd < c ? 'disabled' : ''}>${c == null ? 'MAX' : `${c} RD`}</button></div>`;
      }).join('')}</div>`;
    } else if (k === 'gene') {
      h = `<small class="evp-kick">RESEARCH LAB</small><h3>Gene bench</h3><p>New species are bred here from analysed samples. So far the lab can make one: the <b>Void Bloom</b>, a seed from every epic or legendary sample you analyse.</p>
        <div class="evp-sub">Void Bloom seeds in the vault: ${S.seeds.voidbloom || 0}</div><p class="evp-note">Planned: crossbreeding garden plants, and species from alien worlds.</p>`;
    } else if (k === 'mix') {
      const m = S.lastMix && mixture(...S.lastMix.split('+')), n = Object.keys(S.mixes).length, [p, q] = this.beaker ||= [null, null];
      h = `<small class="evp-kick">RESEARCH LAB · CHEMISTRY BENCH</small><h3>Mix two reagents</h3><div class="evp-sub">${n} of ${MIX_COUNT} mixtures written up · a new one earns ${MIX_RD} RD</div>
        <div class="evp-reag">${Object.entries(REAGENTS).map(([id, r]) => `<button class="${id === p || id === q ? 'on' : ''}" style="--c:${r.color}" data-e="reagent" data-a="${id}" aria-pressed="${id === p || id === q}"><i></i>${esc(r.name)}</button>`).join('')}</div>
        <button class="evp-btn" data-e="pour" ${p && q ? '' : 'disabled'}>${p && q ? 'POUR THEM TOGETHER' : p ? 'PICK ONE MORE' : 'PICK TWO'}</button>
        ${m ? `<div class="evp-brew" style="--c:${m.color}"><i></i><div><small>IN THE FLASK</small><b>${esc(m.name)}</b><p>${esc(m.text)}</p></div></div>` : ''}`;
    } else if (k === 'garage') h = this.garageHtml(a);
    else if (k === 'livery') {
      h = `<small class="evp-kick">HANGAR · CUSTOMISATION</small><h3>Kestrel Mk II</h3><div class="evp-sub">Your ship's paint, in the hangar and out in space</div><div class="evp-sw">${Object.entries(LIVERIES).map(([id, L]) => `<button class="evp-swb${id === S.livery ? ' on' : ''}" data-e="livery" data-a="${id}"><i style="background:linear-gradient(135deg,${L.hull} 60%,${L.accent} 60%)"></i>${esc(L.name)}</button>`).join('')}</div>`;
    } else if (k === 'storage') {
      const seeds = Object.entries(S.seeds).filter(([, n]) => n > 0);
      h = `<small class="evp-kick">QUARTERS</small><h3>Storage</h3><div class="evp-sec">SEEDS</div><div class="evp-grid">${seeds.map(([sp, n]) => `<div class="evp-item"><i style="--c:${FLORA[sp].color}">❋</i><b>${esc(FLORA[sp].name)} ×${n}</b></div>`).join('') || '<p class="evp-note">None</p>'}</div>
        <div class="evp-sec">RESEARCH DATA</div><div class="evp-big">${S.rd} RD</div><div class="evp-sec">COLLECTION</div><div class="evp-sub">${eden.count()} of ${COLLECTIBLES.length} discovered · ${Object.keys(S.found).filter((id) => !eden.analyzed(id)).length} waiting for analysis</div>`;
    } else if (k === 'display') {
      const items = Object.keys(S.found).filter((id) => eden.analyzed(id));
      h = `<small class="evp-kick">QUARTERS</small><h3>Display shelf</h3>${S.display.slice(0, DISPLAY_SLOTS).map((id, i) => `<div class="evp-sec">SLOT ${i + 1}</div><div class="evp-sw">${['', ...items].map((x) => `<button class="evp-chipb${(S.display[i] || '') === x ? ' on' : ''}" data-e="shelf" data-a="${i}" data-b="${x}">${x ? esc(COLLECTIBLE[x].name) : 'empty'}</button>`).join('')}</div>`).join('')}`;
      if (S.display.length < DISPLAY_SLOTS) { S.display.length = DISPLAY_SLOTS; }
    } else if (k === 'status') {
      const ready = S.plots.filter((p, i) => p.sp && eden.growth(i) >= 1).length;
      h = `<small class="evp-kick">COMMAND BRIDGE</small><h3>Eden · ship status</h3><dl class="evp-meta">
        <dt>Game mode</dt><dd>${esc(MODE[S.mode].name)}</dd><dt>Discoveries</dt><dd>${eden.count()} / ${COLLECTIBLES.length}</dd>
        <dt>Garden</dt><dd>${S.plots.filter((p) => p.sp).length} growing · ${ready} ready · ${eden.plotsOpen()} beds open</dd>
        <dt>Lab</dt><dd>${S.analysis ? `analysing (${Math.floor(eden.analysisK() * 100)}%)` : 'idle'}</dd><dt>Research data</dt><dd>${S.rd} RD</dd>
        <dt>Upgrades</dt><dd>${Object.entries(S.upgrades).map(([id, l]) => `${UPGRADES[id].name} ${l}`).join(' · ')}</dd><dt>Expeditions</dt><dd>${Object.values(S.visits).reduce((x, y) => x + y, 0)}</dd></dl>`;
    } else if (k === 'log') {
      h = `<small class="evp-kick">COMMAND BRIDGE</small><h3>Expedition log</h3>${S.log.length ? `<div class="evp-list">${S.log.map((e) => `<div class="evp-up"><i>◈</i><div><b>${esc(e.place || DEST[e.dest]?.name || e.dest)}</b><small>${new Date(e.at).toLocaleString()} · ${Math.max(1, Math.round(e.secs / 60))} min · ${e.found} found</small></div></div>`).join('')}</div>` : '<p class="evp-note">No expeditions yet. Walk up to the navigation table and launch one.</p>'}`;
    } else if (k === 'map') {
      h = `<small class="evp-kick">EDEN · DECK PLAN</small><h3>${esc(roomAt(this.view.ctrl?.pos.x ?? 0, this.view.ctrl?.pos.z ?? 0)?.name || 'Corridor')}</h3><canvas class="evp-map" width="760" height="760"></canvas><div class="evp-sub">M toggles the map · walk anywhere: every wing is open</div>`;
    }
    this.$body.innerHTML = h;
    if (k === 'map') this.drawMap();
  }
  panelClick(e, a, b) {
    const C = this.app.earthView?.career;
    if (e === 'garage') { this.arg = a; this.render(); this.$panel.querySelector('.evp-box').scrollTop = 0; }
    else if (e === 'drive') { this.close(); this.view.testDrive(a); }
    else if (e === 'geton') { this.close(); this.view.getOn(a); }
    else if (e === 'ride') { const k = kindOf(a); eden.setRide(k, eden.s.ride?.[k] === a ? null : a); }
    else if (e === 'paint') { const [what, hex] = b.split(':'); C.customise(a, what, hex === 'off' ? null : parseInt(hex, 16)); eden.changed('garage'); }
    else if (e === 'wrap') { locker.wear('wrap', a || null); eden.changed('garage'); }
    else if (e === 'buycar') { C.buyCar(a); eden.changed('garage'); }
    else if (e === 'suit') { eden.setSuit(a); this.app.repaintShips?.(); }
    else if (e === 'craft') { this.app.setCraft(a); const c = this.app.localView.craft; if (c) c.visible = false; this.render(); this.toast(a === 'skiff' ? 'The Kestrel is ready in the bay' : 'Suited up for the bay', 'good'); }
    else if (e === 'reagent') { const [p, q] = this.beaker; this.beaker = p === a ? [q, null] : q === a ? [p, null] : p && q ? [q, a] : p ? [p, a] : [a, null]; this.render(); }
    else if (e === 'pour') { const m = eden.mix(...this.beaker); this.beaker = [null, null]; audio.garden.pour(); this.render(); if (m) this.toast(m.first ? `${m.name} · new, and written up · +${MIX_RD} RD` : m.name, 'good'); }
    else if (e === 'plant') { if (eden.plant(+a, b)) { this.toast(`Planted ${FLORA[b].name}`, 'good'); this.close(); } }
    else if (e === 'harvest') { this.harvest(+a); this.close(); }
    else if (e === 'analyze') { if (eden.startAnalysis(a)) this.toast('Analysis started', 'good'); }
    else if (e === 'buy') { if (eden.buyUpgrade(a)) this.toast(`${UPGRADES[a].name} upgraded`, 'good'); }
    else if (e === 'livery') { eden.setLivery(a); this.app.repaintShips?.(); }
    else if (e === 'shelf') eden.setDisplay(+a, b || null);
    else if (e === 'toShelf') { const i = eden.s.display.findIndex((x) => !x); eden.setDisplay(i >= 0 ? i : 0, a); this.toast('On your shelf in the Quarters', 'good'); }
  }
  // ---------------- the garage: everything you own, and how it looks
  garageHtml(t) {
    const st = this.app.state, E = st.earth, S = eden.s, cr = st.wallet.credits, tabs = [['ship', 'Ship'], ['suit', 'Suit'], ['car', 'Cars'], ['bike', 'Bikes'], ['boat', 'Boats']], one = VEH_NAME[t] && E.cars.includes(t), tab = one ? kindOf(t) : tabs.some(([x]) => x === t) ? t : 'car';
    let h = `<small class="evp-kick">HANGAR · GARAGE</small><div class="evp-tabs">${tabs.map(([id, n]) => `<button class="${id === tab ? 'on' : ''}" data-e="garage" data-a="${id}">${n}</button>`).join('')}</div>`;
    const sw = (on, e, a, b, col, name) => `<button class="evp-dot${on ? ' on' : ''}" data-e="${e}" data-a="${a}" data-b="${b}" style="--c:${col}" title="${esc(name)}" aria-label="${esc(name)}" aria-pressed="${on}">${col === 'transparent' ? '✕' : ''}</button>`;
    if (tab === 'ship') return `${h}<h3>Kestrel Mk II</h3><div class="evp-sub">Your ship's skin, in the hangar and out in space</div><div class="evp-sw">${Object.entries(LIVERIES).map(([id, L]) => `<button class="evp-swb${id === S.livery ? ' on' : ''}" data-e="livery" data-a="${id}"><i style="background:linear-gradient(135deg,${L.hull} 60%,${L.accent} 60%)"></i>${esc(L.name)}</button>`).join('')}</div>${st.craft === 'skiff' ? '<div class="evp-sub">You fly this one out of the launch bay</div>' : '<button class="evp-btn" data-e="craft" data-a="skiff">FLY THIS OUT OF THE BAY</button>'}`;
    if (tab === 'suit') return `${h}<h3>Nexorion flight suit</h3><div class="evp-sub">The armour's skin, here and out in space</div><div class="evp-sw">${Object.entries(SUIT_SKINS).map(([id, L]) => `<button class="evp-swb${id === (S.suit || 'factory') ? ' on' : ''}" data-e="suit" data-a="${id}"><i style="background:linear-gradient(135deg,${L.tint} 60%,${L.glow || '#7fe6ff'} 60%)"></i>${esc(L.name)}</button>`).join('')}</div>${st.craft === 'skiff' ? '<button class="evp-btn" data-e="craft" data-a="frame">FLY IN THE SUIT</button>' : '<div class="evp-sub">You fly in this from the launch bay</div>'}`;
    if (one) {
      const cu = E.custom?.[t] || {}, worn = locker.worn('wrap'), wraps = UNLOCKS.filter((u) => u.slot === 'wrap'), here = !this.view.onTrack && this.view.garage?.bayOf(t), mine = S.ride?.[tab] === t, hx = (n) => (n == null ? null : n.toString(16).padStart(6, '0'));
      h += `<h3>${esc(VEH_NAME[t])}</h3><div class="evp-two">${here ? `<button class="evp-btn" data-e="geton" data-a="${t}">${tab === 'car' ? 'SIT IN IT' : 'GET ON'}</button>` : ''}<button class="evp-btn ghost" data-e="ride" data-a="${t}" ${tab === 'boat' ? 'hidden' : ''}>${mine ? '✓ GOES DOWN WITH YOU' : 'TAKE IT ON DROPS'}</button></div>
        <button class="evp-btn" data-e="drive" data-a="${t}">TEST DRIVE</button>
        ${here || this.view.onTrack ? '' : '<p class="evp-note">Its bay is taken for now. Pick it for your drops and it gets one.</p>'}
        <div class="evp-sec">PAINT · 150 ₡</div><div class="evp-dots">${PAINTS.map(([c, n]) => sw(hx(cu.paint) === c, 'paint', t, `paint:${c}`, `#${c}`, n)).join('')}</div>
        ${tab === 'car' ? `<div class="evp-sec">UNDERGLOW · 400 ₡</div><div class="evp-dots">${sw(cu.glow == null, 'paint', t, 'glow:off', 'transparent', 'None')}${GLOWS.map(([c, n]) => sw(hx(cu.glow) === c, 'paint', t, `glow:${c}`, `#${c}`, n)).join('')}</div>` : ''}
        <div class="evp-sec">WRAPS · OVER EVERYTHING YOU DRIVE</div><div class="evp-sw"><button class="evp-swb${worn ? '' : ' on'}" data-e="wrap" data-a=""><i style="background:#1a222c"></i>None</button>${wraps.map((u) => { const own = locker.owns(u.id), c = (n) => `#${n.toString(16).padStart(6, '0')}`; return `<button class="evp-swb${worn === u.id ? ' on' : ''}" data-e="wrap" data-a="${u.id}" ${own ? '' : 'disabled'}><i style="background:linear-gradient(135deg,${c(u.look.paint)} 60%,${c(u.look.glow)} 60%)"></i>${esc(u.name)}${own ? '' : '<small>from missions</small>'}</button>`; }).join('')}</div>
        <div class="evp-sub">${Math.floor(cr).toLocaleString()} ₡ to spend</div>`;
      return h;
    }
    const all = Object.entries(CAR_PRICES).filter(([k]) => kindOf(k) === tab);
    return `${h}<h3>${{ car: 'Your cars', bike: 'Your bikes', boat: 'Your boats' }[tab]}</h3><div class="evp-sub">${Math.floor(cr).toLocaleString()} ₡ to spend</div><div class="evp-list">${all.sort((x, y) => E.cars.includes(y[0]) - E.cars.includes(x[0]) || x[1] - y[1]).map(([k, price]) => { const own = E.cars.includes(k); return `<div class="evp-up"><i>${tab === 'bike' ? '◎' : tab === 'boat' ? '≋' : '▰'}</i><div><b>${esc(VEH_NAME[k] || k)}</b><small>${own ? (S.ride?.[tab] === k ? 'yours · goes down with you' : 'yours') : `${price.toLocaleString()} ₡`}</small></div>${own ? `<button class="evp-btn sm" data-e="${this.view.onTrack ? 'drive' : 'garage'}" data-a="${k}">${this.view.onTrack ? 'DRIVE IT' : 'LOOK IT OVER'}</button>` : `<button class="evp-btn sm ghost" data-e="buycar" data-a="${k}" ${cr >= price ? '' : 'disabled'}>BUY</button>`}</div>`; }).join('')}</div>`;
  }
  drawMap() {
    const cv = this.$body.querySelector('.evp-map');
    if (!cv) return;
    const g = cv.getContext('2d'), X0 = -86, Z0 = -59, SPAN = 139, k = cv.width / SPAN;
    const px = (x) => (x - X0) * k, pz = (z) => (z - Z0) * k;
    g.clearRect(0, 0, cv.width, cv.height);
    for (const h of HALLS) { g.fillStyle = 'rgba(127,230,255,0.15)'; g.fillRect(px(h.x0), pz(h.z0), (h.x1 - h.x0) * k, (h.z1 - h.z0) * k); }
    const here = roomAt(this.view.ctrl?.pos.x ?? 0, this.view.ctrl?.pos.z ?? 0);
    for (const r of ROOMS) {
      g.fillStyle = r.id === here?.id ? `${r.color}33` : 'rgba(10,20,30,0.85)'; g.strokeStyle = r.color; g.lineWidth = r.id === here?.id ? 3 : 1.5;
      g.beginPath(); if (r.round) g.arc(px(r.round.x), pz(r.round.z), r.round.r * k, 0, 7); else g.rect(px(r.x0), pz(r.z0), (r.x1 - r.x0) * k, (r.z1 - r.z0) * k); g.fill(); g.stroke();
      g.fillStyle = r.color; g.font = '600 15px "Chakra Petch", sans-serif'; g.textAlign = 'center';
      g.fillText(r.short.toUpperCase(), px((r.x0 + r.x1) / 2), pz((r.z0 + r.z1) / 2) + 5);
    }
    const P = this.view.ctrl?.pos;
    if (P) {
      g.fillStyle = '#fff'; g.shadowColor = '#7fe6ff'; g.shadowBlur = 14;
      g.beginPath(); g.arc(px(P.x), pz(P.z), 6, 0, 7); g.fill(); g.shadowBlur = 0;
      const yaw = this.view.ctrl.yaw ?? 0;
      g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(px(P.x), pz(P.z)); g.lineTo(px(P.x) + Math.sin(yaw) * 16, pz(P.z) + Math.cos(yaw) * 16); g.stroke();
    }
    g.fillStyle = 'rgba(200,240,255,0.6)'; g.font = '500 13px "Share Tech Mono", monospace'; g.textAlign = 'left'; g.fillText('BOW ▲', 10, 20);
  }
  mapFrame(cam) { if (!this.$nav.hidden) this.map.frame(cam); }
  update(dt) {
    if (!this.$nav.hidden) { this.map.tick(dt); this.clk = (this.clk || 0) + dt; if (this.clk > 0.5) { this.clk = 0; this.tickClock(); if (this.tab === 'fleet') this.fleet.tick(); } }
    if (!this.$panel.hidden && (this.kind === 'map' || this.kind === 'lab' || this.kind === 'plot')) {
      this.acc = (this.acc || 0) + dt;
      if (this.acc > (this.kind === 'map' ? 0.1 : 1)) { this.acc = 0; this.kind === 'map' ? this.drawMap() : this.render(); }
    }
    if (eden.tickAnalysis()) this.toast('Analysis complete · the sample is identified and on display in the Collection', 'good');
  }
}
void THREE;
