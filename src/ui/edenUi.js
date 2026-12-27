import * as THREE from 'three';
import { eden, UPGRADES, LIVERIES, THEMES, DISPLAY_SLOTS } from '../sim/eden.js';
import { DESTINATIONS, DEST, destReady, optionLabel } from '../data/destinations.js';
import { GAME_MODES, MODE } from '../data/gameModes.js';
import { FLORA, EXPEDITION_SEEDS } from '../data/flora.js';
import { COLLECTIBLES, COLLECTIBLE, RARITY, CATEGORY } from '../data/collectibles.js';
import { ROOMS, HALLS, roomAt } from '../render/eden/layout.js';
import { drawArt } from './edenArt.js';
import { dropLoader } from './dropLoader.js';

// Eden's interface: the navigation table (destinations, game modes, launch), the panels the ship's stations open
// (garden beds, seed vault, museum cases, lab, upgrades, paint, storage, the display shelf, ship status, the log,
// the deck map), the expedition report when you come home, and the jump to a destination.

const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const STATUS = { live: ['PLAYABLE', 'ok'], partial: ['PARTIAL', 'part'], planned: ['PLANNED', 'plan'], base: ['OUTPOST', 'part'] };
const dur = (ms) => { const s = Math.ceil(ms / 1000); return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`; };
const rarityTag = (c) => `<span class="ev-rar" style="--c:${RARITY[c.rarity].color}">${RARITY[c.rarity].name}</span>`;
const originName = (o) => ({ eden: 'Eden', garden: 'The Garden', lab: 'The Lab', rift: 'the breach' }[o] || DEST[o]?.name || o);

export class EdenUi {
  constructor(view, root) {
    this.view = view; this.app = view.app;
    const el = (this.el = document.createElement('div'));
    el.className = 'eden-ui';
    el.innerHTML = `
      <div class="ev-nav" hidden>
        <div class="evn-left evn-pane">
          <div class="evn-brand"><i></i><div><b>NAVIGATION</b><small>EDEN · COMMAND BRIDGE</small></div></div>
          <div class="evn-sys"><span><i class="evn-led"></i>NAV ONLINE</span><span class="evn-clock"></span></div>
          <div class="evn-sec"><em>01</em>GAME MODE</div><div class="evn-modes"></div><div class="evn-mode-info"></div>
        </div>
        <div class="evn-scope">
          <i class="c tl"></i><i class="c tr"></i><i class="c bl"></i><i class="c br"></i><i class="evn-sweep"></i>
          <div class="evn-scope-top"><span>ASTROGATION</span><b>TARGET LOCK</b><span class="evn-blink">● TRACKING</span></div>
          <div class="evn-ticks l"></div><div class="evn-ticks r"></div>
          <div class="evn-scope-bot"></div>
        </div>
        <div class="evn-card evn-pane"></div>
        <div class="evn-list evn-pane"><div class="evn-sec"><em>03</em>TARGETS</div><div class="evn-dests"></div></div>
        <div class="evn-foot"><span><kbd>↑</kbd><kbd>↓</kbd> destination</span><span><kbd>←</kbd><kbd>→</kbd> mode</span><span><kbd>Enter</kbd> launch</span><span><kbd>Esc</kbd> close</span></div>
        <button class="evn-x" data-e="closeNav">✕</button>
      </div>
      <div class="ev-panel" hidden><div class="evp-box"><button class="evp-x" data-e="close">✕</button><div class="evp-body"></div></div></div>
      <canvas class="ev-warp" hidden></canvas>`;
    root.appendChild(el);
    this.$nav = el.querySelector('.ev-nav'); this.$panel = el.querySelector('.ev-panel'); this.$body = el.querySelector('.evp-body');
    this.$warp = el.querySelector('.ev-warp');
    this.dest = 'shibuya'; this.opt = 0;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-e]');
      if (b) { if (!b.disabled) this.click(b.dataset.e, b.dataset.a, b.dataset.b); return; }
      if (e.target === this.$panel) this.close();
    });
    addEventListener('keydown', (e) => this.key(e));
    eden.on(() => { if (!this.$panel.hidden && this.kind) this.render(); if (!this.$nav.hidden) this.renderNav(); });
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
      case 'sofa': v.setHelm(true, v.sofaSeat, Math.PI); return true;
      case 'note': this.toast(arg, ''); return true;
      case 'map': case 'status': case 'log': case 'seeds': case 'tree': case 'case': case 'lab': case 'upgrades': case 'gene': case 'livery': case 'storage': case 'display':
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
    this.focusModes = modes;
    this.renderNav();
    this.syncGalaxy();
  }
  closeNav() { this.$nav.hidden = true; this.view.navOpen = false; this.view.snapCam = false; document.body.classList.remove('eden-nav'); }
  modeOptions(d) { return d.options.filter((o) => o.modes.includes(eden.s.mode)); }
  renderNav() {
    const s = this.app.state, mode = MODE[eden.s.mode];
    this.$nav.querySelector('.evn-modes').innerHTML = GAME_MODES.map((m) => `<button class="evn-mode${m.id === mode.id ? ' on' : ''} st-${m.status}" data-e="mode" data-a="${m.id}"><i>${m.icon}</i><b>${m.name}</b><span class="ev-chip ${STATUS[m.status][1]}">${STATUS[m.status][0]}</span></button>`).join('');
    this.$nav.querySelector('.evn-mode-info').innerHTML = `<p>${esc(mode.blurb)}</p>${mode.has.length ? `<div class="evn-has"><small>IN THE GAME NOW</small>${mode.has.map((x) => `<span>✓ ${esc(x)}</span>`).join('')}</div>` : ''}${mode.planned.length ? `<div class="evn-plan"><small>PLANNED</small>${mode.planned.map((x) => `<span>◌ ${esc(x)}</span>`).join('')}</div>` : ''}`;
    // the destination list
    const list = this.$nav.querySelector('.evn-dests');
    if (!list.dataset.built) {
      list.dataset.built = '1';
      list.innerHTML = DESTINATIONS.map((d, i) => `<button class="evn-dest" data-e="dest" data-a="${d.id}"><canvas width="240" height="135"></canvas><em>${String(i + 1).padStart(2, '0')}</em><b>${esc(d.name)}</b><span class="evn-dst"></span></button>`).join('');
      list.querySelectorAll('canvas').forEach((cv, i) => drawArt(cv, DESTINATIONS[i].art, i + 3));
    }
    list.querySelectorAll('.evn-dest').forEach((b) => {
      const d = DEST[b.dataset.a], r = destReady(d, s), n = this.modeOptions(d).length;
      b.classList.toggle('on', d.id === this.dest);
      b.classList.toggle('dim', !r.ok || !n);
      const st = d.status === 'planned' ? STATUS.planned : !r.ok ? ['LOCKED', 'plan'] : !n ? ['NOT IN MODE', 'plan'] : STATUS.live;
      b.querySelector('.evn-dst').className = `evn-dst ev-chip ${st[1]}`;
      b.querySelector('.evn-dst').textContent = st[0];
    });
    // the card for the selected destination
    const d = DEST[this.dest], r = destReady(d, s), opts = this.modeOptions(d);
    if (this.opt >= opts.length) this.opt = 0;
    const playable = r.ok && opts.length && mode.status !== 'planned';
    const why = mode.status === 'planned' ? `${mode.name} is planned · not playable yet` : !r.ok ? r.why : !opts.length ? `Nothing here for ${mode.name} yet · try Open World` : '';
    const seeds = (EXPEDITION_SEEDS[d.id] || []).map((sp) => FLORA[sp].name);
    const left = COLLECTIBLES.filter((c) => c.origin === d.id), got = left.filter((c) => eden.isFound(c.id)).length;
    const card = this.$nav.querySelector('.evn-card');
    const coord = d.lat != null ? `${Math.abs(d.lat).toFixed(4)}°${d.lat >= 0 ? 'N' : 'S'} · ${Math.abs(d.lon).toFixed(4)}°${d.lon >= 0 ? 'E' : 'W'}` : (d.region || d.world || '').toUpperCase();
    // a new destination slides in; a refresh of the same one (a garden tick, say) doesn't replay it
    if (card.dataset.dest !== d.id) { card.dataset.dest = d.id; card.classList.remove('swap'); void card.offsetWidth; card.classList.add('swap'); }
    card.innerHTML = `
      <div class="evn-sec"><em>02</em>TARGET</div>
      <small class="evn-kick"><i class="evn-led"></i>${esc(d.kicker)}</small>
      <h2>${esc(d.headline)}</h2><div class="evn-tag">${esc(d.tagline)}</div>
      <div class="evn-artw"><canvas class="evn-art" width="640" height="300"></canvas><i class="c tl"></i><i class="c tr"></i><i class="c bl"></i><i class="c br"></i><i class="evn-scan"></i>
        <span class="evn-art-tl">${esc((d.region || d.name).toUpperCase())}</span><span class="evn-art-br">${esc(coord)}</span><span class="evn-reticle"></span></div>
      <div class="evn-tags">${d.tags.map((t, i) => `<span class="t${i % 3}">${esc(t)}</span>`).join('')}<span class="tm">${mode.icon} ${esc(mode.name)}</span></div>
      <p class="evn-desc">${esc(d.desc)}</p>
      ${seeds.length || left.length ? `<div class="evn-rew">${seeds.length ? `<span>❋ Seeds: ${esc([...new Set(seeds)].join(', '))}</span>` : ''}${left.length ? `<span>◆ Discoveries: ${got}/${left.length} found</span>` : ''}</div>` : ''}
      ${opts.length && r.ok ? `<div class="evn-sec"><em>04</em>HOW TO ARRIVE · ${esc(mode.name.toUpperCase())}</div><div class="evn-opts">${opts.map((o, i) => `<button class="evn-opt${i === this.opt ? ' on' : ''}" data-e="opt" data-a="${i}"><i>${i + 1}</i>${esc(optionLabel(o))}</button>`).join('')}</div>` : ''}
      ${why ? `<div class="evn-why">${esc(why)}</div>` : ''}
      <button class="evn-launch" data-e="launch" ${playable ? '' : 'disabled'}><span class="evn-chev">›››</span><b>LAUNCH</b><span class="evn-chev">‹‹‹</span></button>`;
    drawArt(card.querySelector('.evn-art'), d.art, 2);
    // the readout under the hologram
    const st = d.status === 'planned' ? 'PLANNED' : !r.ok ? 'LOCKED' : !opts.length ? 'NOT IN MODE' : 'CLEAR TO LAUNCH';
    this.$nav.querySelector('.evn-scope-bot').innerHTML = `<span><small>TGT</small>${esc(d.name.toUpperCase())}</span><span><small>WORLD</small>${esc((d.world || '').toUpperCase())}</span><span><small>POS</small>${esc(coord)}</span><span class="${playable ? 'ok' : 'no'}"><small>STATUS</small>${st}</span>`;
    this.tickClock();
    this.$nav.classList.toggle('modes', !!this.focusModes);
  }
  tickClock() {
    const c = this.$nav.querySelector('.evn-clock');
    if (c) c.textContent = `UTC ${new Date().toISOString().slice(11, 19)}`;
  }
  // the HUD's DROP TO EARTH: straight down to the last Earth place picked at the table (Shibuya at first), in the
  // current game mode if it has a way down there, else in Open World
  dropTarget() {
    let d = DEST[this.dest];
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
    const d = DEST[this.dest], G = this.view.galaxy;
    if (!G) return;
    const w = d.world === 'eden' ? 'eden' : d.world;
    G.select(w, d.world === 'earth' && !d.more ? d.lat : null, d.world === 'earth' && !d.more ? d.lon : null);
  }
  pickDest(id) { this.dest = id; this.opt = 0; this.renderNav(); this.syncGalaxy(); this.view.syncButtons?.(); }
  click(e, a, b) {
    if (e === 'close') return this.close();
    if (e === 'closeNav') return this.closeNav();
    if (e === 'mode') { eden.setMode(a); this.opt = 0; this.focusModes = false; return; }
    if (e === 'dest') return this.pickDest(a);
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
    const ids = DESTINATIONS.map((d) => d.id), mi = GAME_MODES.findIndex((m) => m.id === eden.s.mode);
    if (e.code === 'Escape') this.closeNav();
    else if (e.code === 'ArrowDown' || e.code === 'ArrowUp') { this.pickDest(ids[(ids.indexOf(this.dest) + (e.code === 'ArrowDown' ? 1 : ids.length - 1)) % ids.length]); }
    else if (e.code === 'ArrowRight' || e.code === 'ArrowLeft') eden.setMode(GAME_MODES[(mi + (e.code === 'ArrowRight' ? 1 : GAME_MODES.length - 1)) % GAME_MODES.length].id);
    else if (e.code === 'Enter') this.launch();
    else if (/^Digit[1-9]$/.test(e.code)) { this.opt = +e.code.slice(5) - 1; this.renderNav(); }
    else return;
    e.preventDefault();
  }

  // ---------------- launching: the dive into the hologram, the jump, and arriving
  launch() {
    const d = DEST[this.dest], o = this.modeOptions(d)[this.opt], mode = MODE[eden.s.mode];
    if (!o || !destReady(d, this.app.state).ok || mode.status === 'planned' || this.launching) return;
    const v = this.view, app = this.app;
    this.launching = true;
    this.closeNav();
    v.dive = { t: 0 };
    this.warp(1.7, () => {
      this.launching = false; v.dive = null;
      app.expedition = { dest: d.id, mode: mode.id, kind: o.kind, at: Date.now() };
      if (o.kind === 'act' || o.kind === 'place') v.earthDrop(o.kind, o.id, true);
      else if (o.kind === 'base') app.teleport(o.id);
      else if (o.id === 'sg') v.travel('sg', 0);
      else if (o.id === 'waves') v.fade(() => { v.go(v.sim); v.startMech(); setTimeout(() => v.arena?.start(), 900); });
      else v.fade(() => v.go(v.sim));
      this.arrive(mode, o);
    });
  }
  // what a mode does once you're there
  arrive(mode, o) {
    const app = this.app;
    const whenDown = (fn) => { let n = 0; const t = setInterval(() => { if (++n > 240 || (!dropLoader.active && app.mode === 'earth')) { clearInterval(t); if (app.mode === 'earth') fn(); } }, 500); };
    if (o.kind !== 'act' && o.kind !== 'place') { if (mode.id === 'survival') this.toast('Survival · outlast the waves', 'good'); return; }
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
    this.$body.innerHTML = `<small class="evp-kick">EXPEDITION REPORT</small><h3>${esc(d?.name || out.dest)}</h3>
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
      h = `<small class="evp-kick">THE GARDEN</small><h3>The great tree</h3><p>Grown from the First Seed (it's in the Collection) the year Eden launched. Its blossom never falls for long: the petals are caught by the air recyclers and returned to the beds as soil.</p>
        <div class="evp-sub">${S.plots.filter((p) => p.sp).length} beds planted · ${Object.values(S.seeds).reduce((x, y) => x + y, 0)} seeds in the vault</div>`;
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
    } else if (k === 'livery') {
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
      h = `<small class="evp-kick">COMMAND BRIDGE</small><h3>Expedition log</h3>${S.log.length ? `<div class="evp-list">${S.log.map((e) => `<div class="evp-up"><i>◈</i><div><b>${esc(DEST[e.dest]?.name || e.dest)}</b><small>${new Date(e.at).toLocaleString()} · ${Math.max(1, Math.round(e.secs / 60))} min · ${e.found} found</small></div></div>`).join('')}</div>` : '<p class="evp-note">No expeditions yet. Walk up to the navigation table and launch one.</p>'}`;
    } else if (k === 'map') {
      h = `<small class="evp-kick">EDEN · DECK PLAN</small><h3>${esc(roomAt(this.view.ctrl?.pos.x ?? 0, this.view.ctrl?.pos.z ?? 0)?.name || 'Corridor')}</h3><canvas class="evp-map" width="760" height="760"></canvas><div class="evp-sub">M toggles the map · walk anywhere: every wing is open</div>`;
    }
    this.$body.innerHTML = h;
    if (k === 'map') this.drawMap();
  }
  panelClick(e, a, b) {
    if (e === 'plant') { if (eden.plant(+a, b)) { this.toast(`Planted ${FLORA[b].name}`, 'good'); this.close(); } }
    else if (e === 'harvest') { this.harvest(+a); this.close(); }
    else if (e === 'analyze') { if (eden.startAnalysis(a)) this.toast('Analysis started', 'good'); }
    else if (e === 'buy') { if (eden.buyUpgrade(a)) this.toast(`${UPGRADES[a].name} upgraded`, 'good'); }
    else if (e === 'livery') { eden.setLivery(a); this.app.repaintShips?.(); }
    else if (e === 'shelf') eden.setDisplay(+a, b || null);
    else if (e === 'toShelf') { const i = eden.s.display.findIndex((x) => !x); eden.setDisplay(i >= 0 ? i : 0, a); this.toast('On your shelf in the Quarters', 'good'); }
  }
  drawMap() {
    const cv = this.$body.querySelector('.evp-map');
    if (!cv) return;
    const g = cv.getContext('2d'), X0 = -62, Z0 = -50, SPAN = 128, k = cv.width / SPAN;
    const px = (x) => (x - X0) * k, pz = (z) => (z - Z0) * k;
    g.clearRect(0, 0, cv.width, cv.height);
    for (const h of HALLS) { g.fillStyle = 'rgba(127,230,255,0.15)'; g.fillRect(px(h.x0), pz(h.z0), (h.x1 - h.x0) * k, (h.z1 - h.z0) * k); }
    const here = roomAt(this.view.ctrl?.pos.x ?? 0, this.view.ctrl?.pos.z ?? 0);
    for (const r of ROOMS) {
      g.fillStyle = r.id === here?.id ? `${r.color}33` : 'rgba(10,20,30,0.85)'; g.strokeStyle = r.color; g.lineWidth = r.id === here?.id ? 3 : 1.5;
      g.fillRect(px(r.x0), pz(r.z0), (r.x1 - r.x0) * k, (r.z1 - r.z0) * k); g.strokeRect(px(r.x0), pz(r.z0), (r.x1 - r.x0) * k, (r.z1 - r.z0) * k);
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
  update(dt) {
    if (!this.$nav.hidden) { this.clk = (this.clk || 0) + dt; if (this.clk > 0.5) { this.clk = 0; this.tickClock(); } }
    if (!this.$panel.hidden && (this.kind === 'map' || this.kind === 'lab' || this.kind === 'plot')) {
      this.acc = (this.acc || 0) + dt;
      if (this.acc > (this.kind === 'map' ? 0.1 : 1)) { this.acc = 0; this.kind === 'map' ? this.drawMap() : this.render(); }
    }
    if (eden.tickAnalysis()) this.toast('Analysis complete · the sample is identified and on display in the Collection', 'good');
  }
}
void THREE;
