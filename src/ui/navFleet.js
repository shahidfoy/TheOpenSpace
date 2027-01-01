import * as S from '../sim/state.js';
import { RES, SHIPS, SKIFF } from '../data/economy.js';
import { DEST } from '../data/destinations.js';
import { BODY, distKm } from '../sim/orbits.js';
import { partOf, targets, the, tripOf, whyNot } from '../sim/fleetOrders.js';
import { farText, lightTime } from './navGeo.js';
import { picHtml } from './navPics.js';

// THE FLEET ON THE NAVIGATION TABLE: your ships in the list, and an order for the picked one: where to (from the map, or the
// worlds on its card), how long it takes, and go. What ships can do is the game's own (sim/state.js), the same as in FLEET.
//
//   seed     one way, to a world without an outpost: it becomes one
//   hauler   to an outpost and back to Eden with its best cargo
//   you      with your skiff and the ships docked where you are: the convoy flies on autopilot, with you aboard or, if other ships go, without you
const esc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const n0 = (v) => Math.floor(v).toLocaleString('en-US'), WHAT = { seed: 'Seed Ship', hauler: 'Hauler' };

export class FleetUi {
  constructor(ui, dur) { this.ui = ui; this.dur = dur; this.sel = 'me'; this.to = null; this.off = new Set(); S.onEvent((t) => { if ((t === 'changed' || t === 'voyageArrived') && ui.navOpen && ui.tab === 'fleet') this.show(); }); }
  get s() { return this.ui.app.state; }
  get ship() { return this.sel === 'me' ? null : this.s.ships.find((x) => x.id === this.sel) || null; }
  get docked() { return S.dockedAt(this.s, this.s.presence); }
  get escorts() { return this.docked.filter((x) => !this.off.has(x.id)).map((x) => x.id); }
  get from() { return this.ship ? this.ship.at || 'earth' : this.s.presence; }
  open() { if (this.sel !== 'me' && !this.ship) this.sel = 'me'; this.aim(true); this.show(); this.ui.view.galaxy?.go('sol'); }
  // a world it can go to, if the one picked is none
  aim(keep = false) { const L = targets(this.s, this.ship, this.escorts), now = this.s, trip = this.ship && tripOf(now, this.ship); if (trip) this.to = trip.type === 'return' ? trip.from : trip.to; else if (!this.to || (!keep && !L.includes(this.to))) this.to = L.sort((a, b) => distKm(this.from, a, S.simNow(now)) - distKm(this.from, b, S.simNow(now)))[0] || this.to || 'moon'; }
  pick(id) { this.sel = id === 'me' ? 'me' : +id; this.aim(); this.show(); this.ui.$nav.querySelector('.evn-card').scrollTop = 0; this.ui.$list.querySelector('.evf-ship.on')?.scrollIntoView({ block: 'nearest', inline: 'center' }); }
  target(world) { if (this.ship && this.ship.status !== 'docked') this.sel = 'me'; this.to = world; this.show(); }
  show() { this.list(); this.card(); this.sync(); }
  sync() { this.ui.view.galaxy?.select(this.to, null, null, { stay: true, from: this.from }); this.ui.map.trail(); this.ui.map.acc = 9; }
  cost(c) { const s = this.s; return `<span class="evf-cost">${Object.entries(c).map(([r, v]) => { const have = S.available(s, r, 'earth'); return `<span class="${have + 1e-9 < v ? 'no' : ''}">${r === 'credits' ? `₡${n0(v)}` : `${n0(v)} t ${RES[r].name.toLowerCase()}`}</span>`; }).join('')}</span>`; }
  time(ship, to) { const s = this.s, t = S.simNow(s), kms = ship ? S.shipKms(s, ship.type) : S.fleetKms(s, this.escorts.map((id) => s.ships.find((x) => x.id === id).type)); return S.travelMs(s, this.from, to, t, kms); }

  // ---------------- the list: you, your ships, the yard
  list() {
    const s = this.s, t = S.simNow(s), v = s.voyage, st = s.bases.earth.store, yard = S.level(s, 'earth', 'shipyard'), bar = (T) => `<i class="evf-bar"><i data-bar="${T.depart},${T.arrive}" style="width:${(partOf(T, t) * 100).toFixed(1)}%"></i></i>`, eta = (T) => `<span data-eta="${T.arrive}">${this.dur(Math.max(0, T.arrive - t))}</span> left`;
    const row = (id, icon, name, sub, T = null) => `<button class="evf-ship${this.sel === id ? ' on' : ''}" aria-pressed="${this.sel === id}" data-e="ship" data-a="${id}">${icon}<span><b>${esc(name)}</b><small>${sub}</small>${T ? bar(T) : ''}</span></button>`;
    const ships = s.ships.map((sh) => { const T = tripOf(s, sh); return row(sh.id, this.icon(sh.type), `${WHAT[sh.type]} ${sh.id}`, T ? `${T.type === 'return' ? `Home from ${the(T.from)}` : `To ${the(T.to)}`} · ${eta(T)}` : sh.status === 'fleet' ? 'Flying with you' : `Docked at ${esc(BODY[sh.at || 'earth'].base)}`, T); }).join('');
    const make = yard ? Object.entries(SHIPS).map(([k, q]) => { const ok = S.canAfford(s, q.cost, 'earth'); return `<div class="evf-yard">${this.icon(k)}<div><b>${esc(q.name)}</b><small>${k === 'seed' ? 'Founds an outpost on another world' : 'Fetches 150 t from an outpost'}</small>${this.cost(q.cost)}</div><button data-e="makeShip" data-a="${k}" ${ok ? '' : 'disabled'}>Build</button></div>`; }).join('')
      : `<div class="evf-yard">${this.icon('yard')}<div><b>Orbital Shipyard</b><small>Ships are built here. Eden has none yet</small>${this.cost(S.buildCost('shipyard', 0))}</div><button data-e="makeYard" ${S.canBuild(s, 'earth', 'shipyard').ok ? '' : 'disabled'}>Build</button></div>`;
    const L = this.ui.$list, top = L.scrollTop, left = L.scrollLeft;
    L.innerHTML = `<p class="evf-sum"><b>${esc(S.drive(s).name)}</b> ${n0(S.drive(s).kms)} km/s</p>
      <div class="evn-sec">Ships</div><div class="evf-ships">${row('me', this.icon('skiff'), 'You and your convoy', v ? `To ${the(v.to)} · ${eta(v)}` : `${SKIFF.name}, at ${esc(BODY[s.presence].base)}`, v)}${ships}</div>
      <div class="evn-sec">Shipyard</div><div class="evf-ships">${make}</div>
      <p class="evf-store">In Eden's stores: ₡${n0(s.wallet.credits)} · ${['metal', 'silicon', 'ice'].map((r) => `${n0(st[r])} t ${RES[r].name.toLowerCase()}`).join(' · ')}</p>`;
    L.scrollTop = top; L.scrollLeft = left;
  }
  icon(k) {
    const P = { seed: '<path d="M12 2c4 3 5 7 5 11l-2 4H9l-2-4c0-4 1-8 5-11z"/><path d="M7 13l-4 5h5M17 13l4 5h-5M12 17v5"/>', hauler: '<path d="M2 9h13v7H2zM15 11h4l3 3v2h-7M6 9v7M10 9v7"/>', skiff: '<path d="M12 2l3 9 7 6-7-1-3 5-3-5-7 1 7-6z"/>', yard: '<path d="M3 20V7l9-4 9 4v13M3 11h18M8 20v-6h8v6"/>' };
    return `<svg class="evf-i ${k}" viewBox="0 0 24 24" aria-hidden="true">${P[k]}</svg>`;
  }

  // ---------------- the order
  card() {
    const s = this.s, t = S.simNow(s), sh = this.ship, T = sh ? tripOf(s, sh) : s.voyage, to = T ? (T.type === 'return' ? T.from : T.to) : this.to, b = BODY[to], card = this.ui.$nav.querySelector('.evn-card'), key = `fleet:${this.sel}:${to}`;
    const page = Object.values(DEST).find((d) => d.body === to) || { id: `world:${to}`, world: to }, km = distKm(this.from, to, t), who = sh ? `${WHAT[sh.type]} ${sh.id}` : 'You and your convoy', why = T ? '' : whyNot(s, sh, to, this.escorts), ms = T ? 0 : why && to === this.from ? 0 : this.time(sh, to);
    const facts = T ? [['Arrives in', `<span data-eta="${T.arrive}">${this.dur(Math.max(0, T.arrive - t))}</span>`], ['Speed', `${n0(T.kms || S.shipKms(s, sh.type))} km/s`]] : [[sh?.type === 'hauler' ? 'There and back' : 'Flight time', ms ? this.dur(ms * (sh?.type === 'hauler' ? 2 : 1)) : '–'], ['Distance', km ? farText(km) : '–'], ['By light', km ? lightTime(km) : '–']];
    const cargo = T?.cargo ? Object.entries(T.cargo).filter(([, q]) => q >= 1) : [], kids = this.docked;
    const pickable = T ? [] : targets(s, sh, this.escorts).sort((p, q) => distKm(this.from, p, t) - distKm(this.from, q, t));
    if (card.dataset.dest !== key) { card.dataset.dest = key; card.classList.remove('swap'); void card.offsetWidth; card.classList.add('swap'); }
    card.innerHTML = `
      <div class="evn-hero">${picHtml(to === 'earth' ? { id: 'earth' } : page, true)}<div class="evn-title"><small>${esc(who.toUpperCase())}</small><h2>${T?.type === 'return' ? `Home from ${esc(the(to))}` : `To ${esc(the(to))}`}</h2><div class="evn-tag">${s.bases[to] ? `Your outpost: ${esc(b.base)}` : 'No outpost yet'}</div></div></div>
      <div class="evn-facts">${facts.map(([k, v]) => `<span><small>${k}</small><b>${v}</b></span>`).join('')}</div>
      ${T ? `<i class="evf-bar big"><i data-bar="${T.depart},${T.arrive}" style="width:${(partOf(T, t) * 100).toFixed(1)}%"></i></i><p class="evn-desc">${!sh ? 'The convoy is on autopilot and keeps flying, also while you are away.' : T.type === 'return' ? 'On its way back to Eden.' : sh.type === 'seed' ? `It becomes your outpost ${esc(b.base)} when it lands.` : `It loads up at ${esc(b.base)}, then comes home by itself.`}${cargo.length ? ` In the hold: ${cargo.map(([r, q]) => `${n0(q)} t ${RES[r].name.toLowerCase()}`).join(', ')}.` : ''}</p>` : ''}
      ${!T && !sh ? `<div class="evn-sec">Ships in the convoy</div>${kids.length ? `<div class="evn-opts">${kids.map((x) => { const on = !this.off.has(x.id); return `<button class="evn-opt tick${on ? ' on' : ''}" aria-pressed="${on}" data-e="escort" data-a="${x.id}"><i></i><span>${WHAT[x.type]} ${x.id}<small>${x.type === 'seed' ? 'founds an outpost where you land' : `+${SHIPS.hauler.cargo} t of hold`}</small></span></button>`; }).join('')}</div>` : `<p class="evn-desc">None are docked at ${esc(BODY[s.presence].base)}, so you would fly alone.</p>`}` : ''}
      ${why ? `<div class="evn-why">${esc(why)}</div>` : ''}
      ${pickable.length ? `<div class="evn-sec">Where to</div><div class="evf-worlds">${pickable.map((id) => `<button class="${id === to ? 'on' : ''}" aria-pressed="${id === to}" data-e="world" data-a="${id}">${picHtml({ id: `at-${id}`, world: id })}<span><b>${esc(BODY[id].name)}</b><small>${this.dur(this.time(sh, id))}</small></span></button>`).join('')}</div>` : ''}
      ${!T && sh ? `<p class="evn-desc">${esc(SHIPS[sh.type].desc)}</p>` : ''}
      ${!T && !sh && this.escorts.length ? `<button class="evn-opt evf-along" data-e="along" ${why ? 'disabled' : ''}><span>Fly along<small>leave here and travel with the convoy</small></span></button>` : ''}
      ${T ? (s.aboard && (s.riding || null) === (sh ? T.id : null) ? '' : `<button class="evn-launch" data-e="rejoin" data-a="${sh ? T.id : ''}"><b>JOIN</b></button>`) : `<button class="evn-launch" data-e="send" ${why ? 'disabled' : ''}><b>${sh || this.escorts.length ? 'SEND' : 'FLY THERE'}</b></button>`}`;
  }
  // clocks and bars run on without the page being made anew
  tick() { const t = S.simNow(this.s); for (const e of this.ui.$nav.querySelectorAll('[data-eta]')) { const x = this.dur(Math.max(0, +e.dataset.eta - t)); if (e.textContent !== x) e.textContent = x; } for (const e of this.ui.$nav.querySelectorAll('[data-bar]')) { const [a, b] = e.dataset.bar.split(',').map(Number); e.style.width = `${(partOf({ depart: a, arrive: b }, t) * 100).toFixed(1)}%`; } }
  // the ships under way, for the map
  trips() { const s = this.s, t = S.simNow(s), L = s.trips.map((T) => ({ id: T.shipId, name: `${WHAT[s.ships.find((x) => x.id === T.shipId)?.type] || 'Ship'} ${T.shipId}`, from: T.from, to: T.to, k: partOf(T, t), on: T.shipId === this.sel })); if (s.voyage) L.unshift({ id: 'me', name: 'Your convoy', from: s.voyage.from, to: s.voyage.to, k: partOf(s.voyage, t), on: this.sel === 'me' }); return L; }
  // the line under the map
  line() { const s = this.s, T = this.ship ? tripOf(s, this.ship) : s.voyage, a = BODY[T ? T.from : this.from], b = BODY[T ? T.to : this.to], out = s.trips.length + (s.voyage ? 1 : 0); return `<span class="evn-leg"><b>${esc(a.id === 'earth' ? 'Eden' : a.name)}</b><i></i><b>${esc(b.id === 'earth' ? 'Eden' : b.name)}</b></span><span>${out ? `${out} under way` : 'no ships under way'}</span>`; }
  click(e, a) {
    const s = this.s, app = this.ui.app;
    if (e === 'ship') this.pick(a);
    else if (e === 'world') this.target(a);
    else if (e === 'escort') { const id = +a; this.off.has(id) ? this.off.delete(id) : this.off.add(id); this.show(); }
    else if (e === 'makeShip') { const n = s.nextId; S.buildShip(s, a); if (s.ships.some((x) => x.id === n)) this.pick(n); app.save(); }
    else if (e === 'makeYard') { S.build(s, 'earth', 'shipyard'); app.save(); }
    else if (e === 'rejoin') { this.ui.closeNav(); app.rejoinFleet(+a || null); }
    else if (e === 'send') this.send();
    else if (e === 'along') this.send(true);
    else return false;
    return true;
  }
  // a convoy goes without you unless you say so; with no other ship in it, it is you who flies
  send(along = false) {
    const s = this.s, sh = this.ship; if ((sh ? tripOf(s, sh) : s.voyage) || whyNot(s, sh, this.to, this.escorts)) return;
    if (sh) { S.launch(s, sh.id, this.to); this.ui.app.save(); this.show(); } else { const L = this.escorts, ride = along || !L.length; if (ride) this.ui.closeNav(); this.ui.app.startVoyage(this.to, L, ride); if (!ride) this.show(); }
  }
}
