import { here, itemOf } from '../data/navIndex.js';
import { DEST } from '../data/destinations.js';
import { BODY, distKm } from '../sim/orbits.js';
import { simNow } from '../sim/state.js';
import { declutter, farText, groundKm, lightTime } from './navGeo.js';
import { LEVELS } from '../render/eden/navMap.js';

// THE MAP'S PAGE SIDE (the map itself: render/eden/navMap.js): turning it by hand, nearer and farther, what is under the
// pointer, the names on it, the trail GALAXY › SOLAR SYSTEM › EARTH, and the line under it: from where to where, how far.
const esc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export class MapUi {
  // ui: EdenUi; el: .evn-map (all of the screen, behind the panes)
  constructor(ui, el, crumbs, foot) {
    this.ui = ui; this.el = el; this.crumbs = crumbs; this.foot = foot; this.P = new Map(); this.names = new Map(); this.acc = 9;
    this.$names = el.querySelector('.evn-names'); this.$tip = el.querySelector('.evn-tip');
    const at = (e) => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    el.addEventListener('pointerdown', (e) => { if (e.button > 0) return; if (document.activeElement === ui.$q) ui.$q.blur(); this.P.set(e.pointerId, at(e)); this.down = { on: e.target.closest?.('[data-n]')?.dataset.n, moved: this.P.size > 1 ? 99 : 0, at: at(e) }; try { el.setPointerCapture(e.pointerId); } catch { /* gone already */ } });
    el.addEventListener('pointermove', (e) => {
      const p = at(e), was = this.P.get(e.pointerId); if (!was) { if (e.pointerType === 'mouse') this.over = p; return; }
      if (this.P.size === 2) { const o = [...this.P].find(([id]) => id !== e.pointerId)[1], a = Math.hypot(was[0] - o[0], was[1] - o[1]), b = Math.hypot(p[0] - o[0], p[1] - o[1]); if (a > 20 && b > 20 && !this.stepped) this.stepped = this.map?.zoom(b / a); }
      else { if (this.down) this.down.moved += Math.hypot(p[0] - was[0], p[1] - was[1]); if (!this.down || this.down.moved > 6) { this.map?.drag(p[0] - was[0], p[1] - was[1]); el.classList.add('held'); this.over = null; } }
      this.P.set(e.pointerId, p);
    });
    const up = (e) => { if (!this.P.delete(e.pointerId)) return; if (!this.P.size) { this.stepped = false; el.classList.remove('held'); } const d = this.down; if (e.type === 'pointerup' && d && d.moved <= 6 && !this.P.size) this.tap(d.at, d.on, e.pointerType !== 'mouse'); if (!this.P.size) this.down = null; };
    for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, up);
    el.addEventListener('pointerleave', () => { this.over = null; });
    el.addEventListener('wheel', (e) => { e.preventDefault(); const now = performance.now(); if (now < (this.rest || 0)) return; if (this.map?.zoom(Math.exp(-Math.max(-60, Math.min(60, e.deltaMode ? e.deltaY * 30 : e.deltaY)) * 0.0028))) this.rest = now + 450; }, { passive: false });
  }
  get map() { return this.ui.view.galaxy; }
  // where you are: Eden over the ground below it, or on its way
  home() {
    const app = this.ui.app, s = app.state, v = s.voyage, t = simNow(s), g = s.presence === 'earth' ? app.localView.groundBelow?.() : null, r = (x) => Math.round(x * 4) / 4;
    return { world: s.presence, bases: Object.keys(s.bases), lat: g ? r(g.lat) : 0, lon: g ? r(g.lon) : 0, trip: v && s.aboard ? { from: v.from, to: v.to, k: Math.round((t - v.depart) / Math.max(1, v.arrive - v.depart) * 48) / 48 } : null };
  }
  tick(dt) { if ((this.acc += dt) < 1) return; this.acc = 0; const M = this.map; if (!M) return; const t = simNow(this.ui.app.state); M.setHome(this.home()); if (Math.abs(t - (M.t || 0)) > 20000) M.setTime(t); M.setTrips(this.ui.fleet.trips()); this.line(); }
  open() { this.acc = 9; this.big = null; for (const [, q] of this.names) q.el.remove(); this.names.clear(); this.tick(0); this.trail(); }
  // names wanted on the Earth: the destinations first, then the great cities and sights
  get places() {
    if (this.big) return this.big; const D = Object.values(DEST).filter((d) => d.world === 'earth' && d.lat != null && !d.more).map((d) => itemOf(d.id)), L = (this.map.items || []).filter((i) => !i.dest);
    const W = ['Paris', 'London', 'Sydney', 'Cairo', 'Rio de Janeiro', 'Cape Town', 'Mumbai', 'Los Angeles', 'Mount Everest', 'Reykjavik', 'Dubai', 'Buenos Aires', 'Moscow', 'Hawaii', 'Nairobi', 'Beijing', 'Mexico City', 'Istanbul', 'Rome', 'San Francisco', 'Jakarta', 'Lagos', 'Santiago', 'Vancouver', 'Auckland'], rank = new Map(W.map((n, i) => [n, i]));
    L.sort((a, b) => (rank.get(a.name) ?? 99) - (rank.get(b.name) ?? 99) || (a.kind === 'city' ? 0 : 1) - (b.kind === 'city' ? 0 : 1)); return (this.big = [...D, ...L]);
  }
  // per frame, after the camera has moved
  frame(cam) {
    const M = this.map, el = this.el, w = innerWidth, h = innerHeight; if (!M) return; if (M.level !== this.was || M.body !== this.wasBody) { this.was = M.level; this.wasBody = M.body; this.trail(); }
    if (this.over && !this.P.size) { const q = M.pick(...this.over, cam, w, h); M.hover(q); this.tip(q); el.classList.toggle('hot', !!(q && !q.ground)); } else { if (!this.P.size) M.hover(null); this.tip(null); el.classList.remove('hot'); }
    const small = w < 700, most = M.level === 'world' ? (small ? 5 : 9) * Math.max(1, M.zs) : 20, L = declutter(M.names(cam, w, h, this.places.slice(0, M.zs > 1.4 ? 400 : 30)).map((n) => ({ ...n, w: (n.text.length + (n.sub ? 2 : 0)) * 7.4 + 14 })), small ? 20 : 22).slice(0, most), seen = new Set();
    for (const n of L) { const key = `${M.level}:${n.key}`; seen.add(key); let q = this.names.get(key); if (!q) { const e = document.createElement('span'); if (n.key !== 'to') e.dataset.n = n.key; e.innerHTML = `<b>${esc(n.text)}</b>${n.sub ? `<small>${esc(n.sub)}</small>` : ''}`; this.$names.append(e); this.names.set(key, (q = { el: e })); } const c = `evn-name${n.on ? ' on' : ''}${n.you ? ' you' : ''}${n.base ? ' base' : ''}${n.ship ? ' ship' : ''}${n.key === 'to' ? ' to' : ''}`; if (q.c !== c) q.el.className = q.c = c; q.n = n; q.el.style.transform = `translate(${n.x.toFixed(1)}px,${(n.y + (n.off || 0)).toFixed(1)}px)`; }
    for (const [k, q] of this.names) if (!seen.has(k)) { q.el.remove(); this.names.delete(k); }
  }
  tip(q) {
    const T = this.$tip, m = q?.item || null, name = m?.name || (q?.world && !q.ground ? BODY[q.world].name : null); if (!name) { T.hidden = true; return; }
    T.hidden = false; if (T.dataset.k !== name) { T.dataset.k = name; T.innerHTML = `<b>${esc(name)}</b><small>${esc(m ? m.region : this.ui.app.state.bases?.[q.world] ? BODY[q.world].base : BODY[q.world].kind)}</small>`; } T.style.transform = `translate(${this.over[0] + 16}px,${this.over[1] + 14}px)`;
  }
  tap([x, y], on, touch) {
    const M = this.map, cam = this.ui.view.camera, q = on ? [...this.names.values()].find((v) => v.n.key === on)?.n : M?.pick(x, y, cam, innerWidth, innerHeight, touch); if (!q) return;
    if (q.ship) { this.ui.setTab('fleet'); this.ui.fleet.pick(q.ship); return; }
    if (this.ui.tab === 'fleet' && q.world && !q.ground) { this.ui.fleet.target(q.world); return; }
    if (this.ui.tab === 'fleet' && (q.item || q.ground || (q.region && q.region !== 'sol'))) this.ui.setTab('places');
    if (q.region) { if (q.region === 'sol') M.go('sol'); else this.ui.pick(itemOf(q.region)); }
    else if (q.item) this.ui.pick(q.item);
    else if (q.key === 'eden') return;
    else if (q.world && !q.ground) { if (q.world === 'earth' || (M.to.world === q.world)) M.go('world', q.world); else this.ui.pick(this.worldItem(q.world)); }
    else if (q.ground && q.world === 'earth') this.ui.pick(here(q));
  }
  worldItem(id) { return itemOf(Object.values(DEST).find((d) => d.body === id)?.id || `world:${id}`); }
  go(level) { const M = this.map; if (level === 'in' || level === 'out') M.zoom(level === 'in' ? 1.35 : 1 / 1.35); else M.go(level); this.trail(); }
  trail() {
    const M = this.map; if (!M) return; const n = LEVELS.indexOf(M.level), T = ['Galaxy', 'Solar system', BODY[M.level === 'world' ? M.body : BODY[M.to.world] ? M.to.world : 'earth'].name];
    this.crumbs.innerHTML = T.map((t, i) => `<button data-e="map" data-a="${LEVELS[i]}" class="${i === n ? 'on' : ''}" aria-pressed="${i === n}">${t}</button>`).join('<i></i>');
  }
  // the line under the map
  line() {
    const s = this.ui.app.state, d = this.ui.page, t = simNow(s), H = this.home(), from = s.presence === 'earth' ? 'Eden' : BODY[s.presence].base, f = (a, b) => `<span class="evn-leg"><b>${esc(from)}</b><i></i><b>${esc(d.name)}</b></span><span>${a}</span>${b ? `<span>${b}</span>` : ''}`; let h;
    if (this.ui.tab === 'fleet') h = this.ui.fleet.line();
    else if (d.world === 'eden') h = `<span class="evn-leg"><b>${esc(d.name)}</b></span><span>aboard Eden</span>`;
    else if (!BODY[d.world]) h = `<span class="evn-leg"><b>${esc(d.name)}</b></span><span>beyond the solar system</span>`;
    else if (d.world === s.presence) h = d.lat != null && !d.more && s.presence === 'earth' ? f(`${farText(groundKm(H, d))} along the ground`) : f('right below you');
    else { const km = distKm(s.presence, d.world, t); h = f(farText(km), `light takes ${lightTime(km)}`); }
    if (h !== this.lineWas) { this.lineWas = h; this.foot.innerHTML = h; }
  }
}
