import { MISSIONS, MISSION, DIFFICULTY, DIFF } from '../../data/missions.js';
import { MATERIALS, TIERS, UNLOCKS, UNLOCK, SLOTS, CORE, RELICS, statsOf } from '../../data/loot.js';
import { RYFTS } from '../../data/ryfts.js';
import { VEH_NAME } from '../../data/vehicles.js';
import { artsOf } from '../../data/temporalArts.js';
import { COLLECTIBLE } from '../../data/collectibles.js';
import { CLASSES, classOf, setClass, whoNow } from '../../render/chars/classes.js';
import { CHARACTERS, picOf } from '../../render/chars/roster.js';
import { locker } from '../../sim/locker.js';
import { onEvent } from '../../sim/state.js';
import { CARDS, starsOf } from '../../data/vending.js';
import { inventory, slots } from '../mythics.js';
import { eden } from '../../sim/eden.js';
import { isTouch } from '../tutorial.js';
import { askHtml, crewAct, joinHtml, nameBox, renamed } from './crewUi.js';
import { esc, setHtml, mats, picture, thing, hero, hex, sourceOf, clock, Overlay } from './parts.js';
import './mission.css';

// THE MISSION BOARD: what there is to do, with whom, and what it has brought you. The same one from the start menu, from
// the mission table on Eden's bridge and from the street's menu.
//   missions   the picture of the one picked behind everything, what it is, who is there and what only falls there; how hard,
//              which class, who of your AI teammates comes along and what each fights with, which vehicle, and off: alone, as a host, or to join somebody; and all of them along the foot
//   crew       who is here, the room code or the invites, ready, go
//   mythics    your trading cards: the three that work, on missions as in the city, and all you have found (ui/mythics.js)
//   locker     weapons, what goes on your vehicles, skins, auras, wraps and the bench · record: what has been done so far
const TABS = [['missions', 'Missions'], ['locker', 'Locker'], ['mythics', 'Mythics'], ['record', 'Record']];

export class MissionBoard extends Overlay {
  constructor(app) {
    super(app, 'xm-board'); this.tab = 'missions'; this.sel = MISSIONS[0].id; this.diff = 'standard'; this.item = UNLOCKS[0].id; this.join = null; this.note = ''; this.slot = UNLOCKS[0].slot; this.cars = null;
    this.el.innerHTML = '<div class="xm-back"></div><div class="xm-hero" aria-hidden="true"></div><div class="xm-frame"><header><h1>Extraction</h1><nav></nav><button class="xm-x" data-x="close" aria-label="Close">Close</button></header><main></main><p class="xm-note" role="status"></p></div>';
    this.main = this.el.querySelector('main'); this.pic = this.el.querySelector('.xm-hero');
    locker.on(() => this.dirty()); onEvent((t) => { if (t === 'changed') this.dirty(); }); // (a card in another slot)
    this.el.addEventListener('change', (e) => { if (renamed(e, this.app)) this.draw(); else if (e.target.dataset.who) this.cast(e.target.dataset.who, { char: e.target.value }); });
  }
  get crew() { return this.app.missions.crew?.role ? this.app.missions.crew : null; }
  open(tab) { this.tab = TABS.some(([k]) => k === tab) ? tab : 'missions'; this.say(''); this.show(true); this.garage(); this.app.shipView?.ui?.closeNav?.(); this.draw(true); if (!isTouch()) this.el.querySelector('[data-first]')?.focus({ preventScroll: true }); }
  dirty() { if (this.shown && !this.queued) { this.queued = true; requestAnimationFrame(() => { this.queued = false; if (this.shown) this.draw(); }); } }
  // (what of yours can come along: known once the vehicles themselves are)
  async garage() { try { const [{ missionCars, missionCar }, { CARS }] = await Promise.all([import('../../render/mission/wheels.js'), import('../../render/drive/earthDrive.js')]); this.cars = { list: missionCars(this.app, CARS), now: missionCar(this.app, CARS) }; this.dirty(); } catch (e) { console.warn('your vehicles could not be listed', e); } }
  // the picture of the one picked, over the last one as it comes in
  behind(M) {
    this.pic.hidden = this.tab !== 'missions'; if (this.pic.dataset.of === M.id) return; this.pic.dataset.of = M.id;
    const i = new Image(); i.alt = ''; i.onload = () => { if (this.pic.dataset.of !== M.id) return; this.pic.append(i); setTimeout(() => { while (this.pic.children.length > 1) this.pic.firstChild.remove(); }, 450); }; i.src = hero(M.id);
  }
  say(t) { this.note = t; this.el.querySelector('.xm-note').textContent = t; }
  back() { if (this.join && !this.crew?.me) this.act('nojoin'); else this.close(); }

  draw(fresh) {
    setHtml(this.el.querySelector('nav'), TABS.map(([k, n]) => `<button data-x="tab" data-v="${k}" class="${k === this.tab ? 'on' : ''}">${n}</button>`).join(''));
    // (what is being typed stays, and so does where you are)
    const at = document.activeElement, keep = this.main.contains(at) ? (at.dataset.in ? `[data-in="${at.dataset.in}"]` : at.dataset.card ? `button.mc[data-card="${at.dataset.card}"]` : at.dataset.x ? `[data-x="${at.dataset.x}"]${at.dataset.v ? `[data-v="${CSS.escape(at.dataset.v)}"]` : ''}` : null) : null, vals = Object.fromEntries([...this.main.querySelectorAll('[data-in]')].map((i) => [i.dataset.in, i.value])), top = this.main.scrollTop;
    this.main.className = `t-${this.tab}`; this.el.dataset.tab = this.tab; this.behind(MISSION[this.sel]);
    const html = this.tab === 'locker' ? this.pLocker() : this.tab === 'mythics' ? inventory(this.app.state) : this.tab === 'record' ? this.pRecord() : this.pMissions();
    if (this.main._h === html) return;
    setHtml(this.main, html);
    for (const i of this.main.querySelectorAll('[data-in]:not([readonly])')) if (vals[i.dataset.in] != null) i.value = vals[i.dataset.in];
    if (keep) this.main.querySelector(keep)?.focus({ preventScroll: true });
    this.main.scrollTop = fresh ? 0 : top;
  }

  // ---------------- missions
  pMissions() {
    const M = MISSION[this.sel], C = this.crew, B = RYFTS[M.boss], can = this.app.missions.possible, cls = classOf(whoNow()), fixed = C && !C.host_;
    const pick = C ? C.pick.difficulty : this.diff, best = locker.s.runs.best[`${M.id}:${pick}`], title = M.name.split(': ')[1] || M.name, dots = (n) => '◆'.repeat(n) + '◇'.repeat(Math.max(0, 6 - n));
    const strip = MISSIONS.map((m) => `<button data-x="pick" data-v="${m.id}" class="xm-m ${m.id === this.sel ? 'on' : ''} ${m.god ? 'god' : ''}" style="--c:${hex(RYFTS[m.boss].color)}" ${fixed ? 'disabled' : ''} ${m.id === this.sel ? 'data-first aria-current="true"' : ''}><img src="${hero(m.id, true)}" alt="" loading="lazy"><span>${m.god ? '<em>God</em>' : ''}<b>${m.name.split(': ')[1]}</b><small>${m.place.split(',')[0]} <i>${'◆'.repeat(m.threat)}</i></small></span></button>`).join('');
    const brief = `<section class="xm-brief" style="--c:${hex(B.color)}">
      <p class="xm-where">${M.god ? '<em>God hunt</em>' : ''}${M.place}</p><h2>${title}</h2><p class="xm-text">${M.text}</p>
      <div class="xm-facts"><span><small>Threat</small><b class="xm-dots">${dots(M.threat)}</b></span><span><small>Players</small><b>${M.best}</b></span><span><small>Minutes</small><b>${M.minutes}</b></span><span><small>Your best</small><b>${best ? clock(best) : 'None yet'}</b></span><span class="${M.drive ? 'yes' : 'no'}"><small>${M.drive ? 'Vehicles' : 'No vehicles'}</small><b>${M.drive ? 'Bring your own' : M.why}</b></span></div>
      <div class="xm-cols"><div><h3>What to do</h3><ol>${M.steps.map((t) => `<li>${t}</li>`).join('')}</ol></div>
      <div><h3>Who is there</h3><div class="xm-boss"><img src="${picture(M.boss)}" alt=""><div><small>${M.god ? 'God' : 'Boss, if you wake it'}</small><b>${B.name}</b><em>${B.title}</em></div></div><div class="xm-foes">${M.foes.map((k) => `<figure><img src="${picture(k)}" alt=""><figcaption>${RYFTS[k].name}</figcaption></figure>`).join('')}</div></div></div>
      <h3>Rare finds <em>yours the moment they drop</em></h3><div class="xm-loot">${M.unlocks.map((k) => { const u = UNLOCK[k], T = TIERS[u.tier]; return `<button data-x="see" data-v="${k}" class="${locker.owns(k) ? 'own' : ''}" style="--t:${T.color}">${thing(u)}<span><small>${T.mark} ${locker.owns(k) ? 'Yours' : T.name}</small><b>${u.name}</b></span></button>`; }).join('')}</div>
      <p class="xm-gets">${M.rewards.map((k) => `<span class="xm-mat" style="--t:${TIERS[MATERIALS[k].tier].color}"><i>${TIERS[MATERIALS[k].tier].mark}</i><em>${MATERIALS[k].name}</em></span>`).join('')}<span class="xm-small">These only if you get out with them.</span></p></section>`;
    const V = this.cars, on = ['engine', 'plating', 'ram', 'mount'].map((k) => UNLOCK[locker.worn(k)]?.name).filter(Boolean);
    const ride = !M.drive ? '' : `<h3>Vehicle</h3>${V?.list.length ? `<div class="xm-rides">${V.list.map((k) => `<button data-x="ride" data-v="${k}" class="${k === V.now ? 'on' : ''}">${VEH_NAME[k] || k}</button>`).join('')}</div>` : `<p class="xm-small">${V ? 'None of yours can come, so a hatchback waits for you there.' : 'Looking in your garage…'}</p>`}${on.length ? `<p class="xm-small">Fitted: ${on.join(', ')}</p>` : ''}`;
    const wear = [UNLOCK[locker.worn(`close-${cls.id}`)]?.name || cls.blade.name.toLowerCase().replace(/^./, (c) => c.toUpperCase()), UNLOCK[locker.worn(`far-${cls.id}`)]?.name || cls.gun.name.toLowerCase().replace(/^./, (c) => c.toUpperCase())];
    const setup = `<section class="xm-set">
      <h3>Difficulty</h3><div class="xm-row">${DIFFICULTY.map((d) => `<button data-x="diff" data-v="${d.id}" class="xm-opt ${d.id === pick ? 'on' : ''}" ${fixed ? 'disabled' : ''}><b>${d.name}</b></button>`).join('')}</div><p class="xm-small">${DIFF[pick].text}</p>
      <h3>Your class</h3><div class="xm-row">${CLASSES.map((c) => `<button data-x="cls" data-v="${c.id}" class="xm-opt ${c.id === cls.id ? 'on' : ''}"><b>${c.name}</b></button>`).join('')}</div><p class="xm-small">${wear.join(' and ')}. ${artsOf(cls.id).map((a) => a.name.toLowerCase().replace(/^./, (x) => x.toUpperCase())).join(', ')}. <button class="xm-link" data-x="tab" data-v="locker">Change weapons</button></p>
      ${can && !C && !this.join ? this.pTeam() : ''}${this.pCards()}${ride}
      ${can ? (C?.me ? this.pCrew(C) : this.join ? joinHtml(this) : `<div class="xm-go"><button class="xm-big" data-x="solo">Deploy</button><button data-x="host">Host a crew</button><button data-x="join">Join a crew</button></div>`) : '<p class="xm-warn">Missions leave from Eden, in orbit round Earth. Come back aboard first.</p>'}
    </section>`;
    return `${brief}${setup}<nav class="xm-strip" aria-label="Missions">${strip}</nav>`;
  }
  // the three cards in your slots: touch one to see it large, or to take it off
  pCards() { const s = this.app.state, any = CARDS.some((c) => starsOf(s, c.id)); return `<h3>Mythics cards</h3>${any ? `<div class="xm-deck">${slots(s)}</div><button class="xm-link" data-x="tab" data-v="mythics">Change cards</button>` : '<p class="xm-small">None yet. They come from the card machines in the arcades. <button class="xm-link" data-x="tab" data-v="mythics">See them all</button></p>'}`; }
  // one AI teammate: who, and what they fight with. at: which place (0, 1, 2), or their id in a crew
  mate(t, at, none) {
    const d = CHARACTERS.find((c) => c.id === t?.char), all = CHARACTERS.map((c) => `<option value="${esc(c.id)}" ${c === d ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
    return `<li class="xm-mate ${d ? '' : 'free'}">${d ? `<img src="${picOf(d.thumb)}" alt="">` : '<i></i>'}<select data-who="${at}" aria-label="Teammate">${none ? `<option value="" ${d ? '' : 'selected'}>Nobody</option>` : ''}${all}</select>${d ? `<div class="xm-cls" role="group" aria-label="Their class">${CLASSES.map((c) => `<button data-x="mcls" data-v="${at}:${c.id}" class="${c.id === t.cls ? 'on' : ''}" aria-pressed="${c.id === t.cls}">${c.name}</button>`).join('')}</div>` : ''}${none ? '' : `<button class="xm-link" data-x="unfill" data-v="${at}">Remove</button>`}</li>`;
  }
  pTeam() { const T = this.app.missions.team, n = T.filter(Boolean).length; return `<h3>AI teammates</h3><ul class="xm-team">${T.map((t, i) => this.mate(t, i, true)).join('')}</ul><p class="xm-small">${n ? 'They fight beside you and help you up. You can be any of them: press their number, or tap their picture.' : 'You go down there by yourself.'}</p>`; }
  // another character, or another class, for one of them
  cast(at, o) {
    const A = this.app.missions, C = this.crew, r = C?.roster.find((q) => q.id === at && q.bot); if (r) return C.recast(at, A.card({ char: r.char, cls: r.cls, ...o, ...(o.char ? { cls: classOf(o.char).id } : {}) }));
    const i = +at, t = A.team[i]; if (!(i >= 0 && i < 3)) return; A.setTeam(i, o.char === '' ? null : { char: t?.char, ...(o.char ? { cls: classOf(o.char).id } : { cls: t?.cls }), ...o }); this.draw();
  }
  // somebody who is not here yet
  spare(C) { const got = new Set([whoNow(), ...C.roster.map((r) => r.char)]), T = this.app.missions.team.find((t) => t && !got.has(t.char)), d = CHARACTERS.find((c) => !got.has(c.id)) || CHARACTERS[0]; return T || { char: d.id, cls: classOf(d.id).id }; }
  pCrew(C) {
    const me = C.mine(), H = C.host_, others = C.roster.filter((r) => !r.host && !r.bot), ai = C.roster.length - C.people, all = others.every((r) => r.ready);
    const seats = Array.from({ length: 4 }, (_, i) => { const r = C.roster[i]; return r?.bot && H && !C.playing ? this.mate(r, r.id, false) : r ? `<li class="${r.id === C.me ? 'me' : ''}"><b>${esc(r.name)}</b><small>${CLASSES.find((c) => c.id === r.cls)?.name}</small><em class="${r.host || r.ready ? 'ok' : ''}">${r.bot ? 'AI' : r.host ? 'Host' : r.ready ? 'Ready' : 'Getting ready'}</em></li>` : `<li class="free"><b>Free place</b>${H && !C.playing && i === C.roster.length ? '<button data-x="fill">Add an AI teammate</button>' : ''}</li>`; }).join('');
    return `<div class="xm-crew"><h3>Crew</h3><ul>${seats}</ul>${nameBox()}${askHtml(this, C)}<div class="xm-go">${H ? `<button class="xm-big" data-x="start" ${all ? '' : 'disabled'}>${others.length ? (all ? 'Deploy the crew' : 'Waiting for the crew') : ai ? 'Deploy' : 'Deploy alone'}</button>` : `<button class="xm-big" data-x="ready">${C.playing ? 'The mission is on its way' : me?.ready ? 'Not ready after all' : 'Ready'}</button>`}<button data-x="leave">${H ? 'Close the room' : 'Leave'}</button></div></div>`;
  }
  // ---------------- the locker and its bench
  pLocker() {
    const u = UNLOCK[this.item], own = locker.owns(u.id), on = locker.worn(u.slot) === u.id, T = TIERS[u.tier], price = locker.corePrice(), stats = statsOf(u), src = sourceOf(u);
    const rail = Object.entries(SLOTS).map(([slot, name]) => { const L = UNLOCKS.filter((x) => x.slot === slot), n = L.filter((x) => locker.owns(x.id)).length; return `<button data-x="slot" data-v="${slot}" class="${slot === this.slot ? 'on' : ''}"><b>${name}</b><small>${n}/${L.length}</small></button>`; }).join('');
    const grid = UNLOCKS.filter((x) => x.slot === this.slot).sort((a, b) => TIERS[a.tier].n - TIERS[b.tier].n).map((x) => `<button data-x="item" data-v="${x.id}" class="xm-it ${x.id === u.id ? 'on' : ''} ${locker.owns(x.id) ? '' : 'no'}" style="--t:${TIERS[x.tier].color}" ${x.id === u.id ? 'data-first' : ''}>${thing(x)}<b>${x.name}</b><small>${TIERS[x.tier].mark} ${locker.worn(x.slot) === x.id ? 'In use' : locker.owns(x.id) ? 'Yours' : TIERS[x.tier].name}</small></button>`).join('');
    const pay = (p) => Object.entries(p).map(([k, n]) => `<span class="xm-mat ${locker.has(k) >= n ? '' : 'short'}" style="--t:${TIERS[MATERIALS[k].tier].color}"><i>${TIERS[MATERIALS[k].tier].mark}</i><b>${locker.has(k)}/${n}</b><em>${MATERIALS[k].name}</em></span>`).join('');
    const how = { weapon: 'Colours the blade, its cuts and your gun, whatever your class and whichever weapon.', aura: 'Worn by whoever you play, on Eden, in the streets and on missions.', wrap: 'Over the paint of every car you own on Earth.', holo: 'The colour of the mission table on Eden\'s bridge.', mount: 'On every vehicle of yours with an engine. It fires on missions only.' }[u.slot] || (u.arm ? `For a ${u.slot.split('-')[1]}, everywhere: missions, streets and the training sim.` : 'On every vehicle of yours with an engine, in the city and on missions.');
    return `<div class="xm-stock">${mats(locker.s.mats) || '<p class="xm-small">No materials yet. They come home with you from missions.</p>'}</div>
      <nav class="xm-slots" aria-label="Kinds">${rail}</nav><div class="xm-items"><div class="xm-grid">${grid}</div></div>
      <aside class="xm-side"><div class="xm-look" style="--t:${T.color}">${thing(u)}<small>${T.mark} ${T.name}</small><h2>${u.name}</h2><p>${u.text}</p>${stats.length ? `<ul class="xm-stats">${stats.map((t) => `<li class="${t[0] === '−' !== /taken/.test(t) ? 'bad' : ''}">${t}</li>`).join('')}</ul>` : ''}<p class="xm-small">${how}</p>
      ${own ? `<button class="xm-big" data-x="wear" data-v="${on ? '' : u.id}">${on ? 'Take off' : 'Use it'}</button>` : `<p class="xm-src">${src.text}</p>${src.mission ? `<button data-x="go" data-v="${src.mission}">Show that mission</button>` : ''}${u.price ? `<div class="xm-pay">${pay(u.price)}</div><button class="xm-big" data-x="craft" ${locker.can(u.price) ? '' : 'disabled'}>Make it</button>` : ''}`}
      </div><div class="xm-core"><h3>Temporal core ${locker.s.core}/${CORE.max}</h3><p class="xm-small">Every step holds ${CORE.per} more temporal energy, for every class, everywhere.</p>${price ? `<div class="xm-pay">${pay(price)}</div><button data-x="core" ${locker.can(price) ? '' : 'disabled'}>Step it up</button>` : '<p>As far as it goes.</p>'}</div></aside>`;
  }
  // ---------------- what has been done
  pRecord() {
    const R = locker.s.runs, own = UNLOCKS.filter((u) => locker.owns(u.id)).length, rel = Object.keys(RELICS);
    const n = (v, t) => `<div class="xm-n"><b>${v}</b><small>${t}</small></div>`;
    return `<div class="xm-nums">${n(R.won, 'Extractions')}${n(R.lost, 'Lost')}${n(R.kills, 'Ryfts put down')}${n(R.bosses, 'Bosses woken and beaten')}${n(R.coop, 'With a crew')}${n(`${own}/${UNLOCKS.length}`, 'Locker')}</div>
      <h3>Best times</h3><div class="xm-times">${MISSIONS.filter((m) => m.status === 'live').map((m) => `<p><b>${m.name}</b>${DIFFICULTY.map((d) => `<span>${d.name} <em>${R.best[`${m.id}:${d.id}`] ? clock(R.best[`${m.id}:${d.id}`]) : 'Not yet'}</em></span>`).join('')}</p>`).join('')}</div>
      <h3>Relics in Eden's museum</h3><div class="xm-gets">${rel.map((id) => { const c = COLLECTIBLE[id], got = !!eden.s.found[id]; return `<span class="xm-get ${got ? '' : 'no'}" style="--t:${TIERS[c.rarity].color}"><i class="xm-sw gem"></i><em>${got ? c.name : 'Not found'}</em></span>`; }).join('')}</div>
      <h3>Lately</h3><div class="xm-log">${locker.s.log.map((l) => `<p><b class="${l.out ? 'ok' : 'bad'}">${l.out ? 'Out' : 'Lost'}</b><span>${MISSION[l.mission]?.name || ''}</span><span>${DIFF[l.difficulty]?.name || ''}</span><span>${clock(l.time)}</span><span>${l.team > 1 ? `Crew of ${l.team}` : 'Alone'}${l.boss ? `, ${RYFTS[MISSION[l.mission]?.boss]?.name || 'boss'} down` : ''}</span></p>`).join('') || '<p class="xm-small">Nothing yet.</p>'}</div>`;
  }

  // ---------------- what the buttons do
  async act(x, v) {
    const A = this.app.missions, C = this.crew;
    this.say(''); if (await crewAct(this, x, v)) return;
    switch (x) {
      case 'close': this.close(); return;
      case 'tab': this.tab = v; this.draw(true); return;
      case 'pick': this.sel = v; if (C?.host_ && MISSION[v].status === 'live') C.choose({ mission: v }); break;
      case 'diff': this.diff = v; if (C?.host_) C.choose({ difficulty: v }); break;
      case 'mcls': { const [at, cls] = v.split(':'); this.cast(at, { cls }); break; }
      case 'fill': C?.fill(A.card(this.spare(C))); break;
      case 'unfill': C?.empty(v); break;
      case 'cls': setClass(whoNow(), v); this.app.shipView?.rearm?.(); this.app.earthView?.walk?.rearm?.(); C?.card(A.me()); break;
      case 'item': this.item = v; break;
      case 'slot': this.slot = v; this.item = (UNLOCKS.find((u) => u.slot === v && locker.worn(v) === u.id) || UNLOCKS.find((u) => u.slot === v)).id; break;
      case 'see': this.item = v; this.slot = UNLOCK[v].slot; this.tab = 'locker'; this.draw(true); return;
      case 'go': this.tab = 'missions'; this.sel = v; if (C?.host_) C.choose({ mission: v }); this.draw(true); return;
      case 'ride': { const E = this.app.state.earth; if (E) E.missionCar = v; if (this.cars) this.cars.now = v; break; }
      case 'wear': locker.wear(UNLOCK[this.item].slot, v || null); C?.card(A.me()); this.app.shipView?.rearm?.(); this.app.earthView?.walk?.rearm?.(); break;
      case 'craft': if (locker.craft(this.item)) this.say(`${UNLOCK[this.item].name} is yours`); break;
      case 'core': if (locker.upgradeCore()) this.say('The core holds more'); break;
      case 'solo': A.go({ mission: this.sel, difficulty: this.diff }); return;
      case 'host': this.inv = null; { const c = await A.gather(); c.host(A.me(), { mission: this.sel, difficulty: this.diff }); } break;
      case 'ready': if (!C.playing) C.ready(!C.mine()?.ready); break;
      case 'start': A.launch({ mission: C.pick.mission, difficulty: C.pick.difficulty }); return;
      case 'leave': this.inv = null; this.join = null; A.leaveCrew(); break;
      default:
    }
    this.draw();
  }
}
