import { MISSIONS, MISSION, DIFFICULTY, DIFF } from '../../data/missions.js';
import { MATERIALS, TIERS, UNLOCKS, UNLOCK, SLOTS, CORE, RELICS } from '../../data/loot.js';
import { artsOf } from '../../data/temporalArts.js';
import { COLLECTIBLE } from '../../data/collectibles.js';
import { CLASSES, classOf, setClass, whoNow } from '../../render/chars/classes.js';
import { locker } from '../../sim/locker.js';
import { eden } from '../../sim/eden.js';
import { sceneUrl } from '../scenes.js';
import { isTouch } from '../tutorial.js';
import { signal } from '../../net/signal.js';
import { esc, setHtml, mats, swatch, clock, Overlay } from './parts.js';
import './mission.css';

// THE MISSION BOARD: what there is to do, with whom, and what it has brought you. The same one from the start menu, from
// the mission table on Eden's bridge and from the street's menu.
//   missions   the list, one mission's page, how hard, which class, and off: alone, as a host, or to join somebody
//   crew       who is here, the room code or the invites, ready, go
//   locker     skins, auras, wraps and the bench · record: what has been done so far
const TABS = [['missions', 'Missions'], ['locker', 'Locker'], ['record', 'Record']];

export class MissionBoard extends Overlay {
  constructor(app) {
    super(app, 'xm-board'); this.tab = 'missions'; this.sel = MISSIONS[0].id; this.diff = 'standard'; this.item = UNLOCKS[0].id; this.join = null; this.note = '';
    this.el.innerHTML = '<div class="xm-back"></div><div class="xm-frame"><header><h1>Extraction</h1><nav></nav><button class="xm-x" data-x="close" aria-label="Close">Close</button></header><main></main><p class="xm-note" role="status"></p></div>';
    this.main = this.el.querySelector('main');
    locker.on(() => this.dirty());
    this.el.addEventListener('change', (e) => { if (e.target.dataset.in === 'name') { locker.s.pilot = e.target.value.replace(/[^\p{L}\p{N} _.\-']/gu, '').trim().slice(0, 16); locker.save(); this.app.missions.crew?.role && this.app.missions.crew.card(this.app.missions.me()); this.draw(); } });
  }
  get crew() { return this.app.missions.crew?.role ? this.app.missions.crew : null; }
  open(tab) { this.tab = TABS.some(([k]) => k === tab) ? tab : 'missions'; this.say(''); this.show(true); this.app.shipView?.ui?.closeNav?.(); this.draw(true); if (!isTouch()) this.el.querySelector('[data-first]')?.focus({ preventScroll: true }); }
  dirty() { if (this.shown && !this.queued) { this.queued = true; requestAnimationFrame(() => { this.queued = false; if (this.shown) this.draw(); }); } }
  say(t) { this.note = t; this.el.querySelector('.xm-note').textContent = t; }
  back() { if (this.join) { this.join = null; this.draw(); } else this.close(); }

  draw(fresh) {
    setHtml(this.el.querySelector('nav'), TABS.map(([k, n]) => `<button data-x="tab" data-v="${k}" class="${k === this.tab ? 'on' : ''}">${n}</button>`).join(''));
    // (what is being typed stays, and so does where you are)
    const at = document.activeElement, keep = this.main.contains(at) ? (at.dataset.in ? `[data-in="${at.dataset.in}"]` : at.dataset.x ? `[data-x="${at.dataset.x}"]${at.dataset.v ? `[data-v="${CSS.escape(at.dataset.v)}"]` : ''}` : null) : null, vals = Object.fromEntries([...this.main.querySelectorAll('[data-in]')].map((i) => [i.dataset.in, i.value])), top = this.main.scrollTop;
    this.main.className = `t-${this.tab}`;
    const html = this.tab === 'locker' ? this.pLocker() : this.tab === 'record' ? this.pRecord() : this.pMissions();
    if (this.main._h === html) return;
    setHtml(this.main, html);
    for (const i of this.main.querySelectorAll('[data-in]:not([readonly])')) if (vals[i.dataset.in] != null) i.value = vals[i.dataset.in];
    if (keep) this.main.querySelector(keep)?.focus({ preventScroll: true });
    this.main.scrollTop = fresh ? 0 : top;
  }

  // ---------------- missions
  pMissions() {
    const M = MISSION[this.sel], C = this.crew, live = M.status === 'live', can = this.app.missions.possible, cls = classOf(whoNow());
    const list = MISSIONS.map((m) => `<button data-x="pick" data-v="${m.id}" class="xm-m ${m.id === this.sel ? 'on' : ''} ${m.status}" ${C && !C.host_ ? 'disabled' : ''} ${m.id === this.sel ? 'data-first' : ''}><b>${m.name}</b><small>${m.place}${m.status === 'live' ? '' : ' · not open yet'}</small></button>`).join('');
    const pick = C ? C.pick.difficulty : this.diff, best = locker.s.runs.best[`${M.id}:${pick}`];
    const page = `<section class="xm-page"><div class="xm-pic"><img src="${sceneUrl(M.pic, false)}" alt=""><div><h2>${M.name}</h2><p><span>${M.place}</span><span>Threat ${'◆'.repeat(M.threat)}${'◇'.repeat(5 - M.threat)}</span><span>${M.best} players</span><span>${M.minutes} min</span>${best ? `<span>Best ${clock(best)}</span>` : ''}</p></div></div>
      <p class="xm-text">${M.text}</p>
      ${live ? `<div class="xm-two"><div><h3>What to do</h3><ol>${M.steps.map((s) => `<li>${s}</li>`).join('')}</ol></div>
      <div><h3>What it can bring</h3><div class="xm-gets">${M.rewards.map((k) => `<span class="xm-mat" style="--t:${TIERS[MATERIALS[k].tier].color}"><i>${TIERS[MATERIALS[k].tier].mark}</i><em>${MATERIALS[k].name}</em></span>`).join('')}</div><div class="xm-gets">${M.unlocks.map((k) => `<span class="xm-get" style="--t:${TIERS[UNLOCK[k].tier].color}">${swatch(UNLOCK[k])}<em>${UNLOCK[k].name}</em></span>`).join('')}</div><p class="xm-small">Materials and relics are yours only if you get out. Skins, auras and wraps are kept the moment you find them.</p></div></div>` : '<p class="xm-small">This one is still being charted. It will open in a later version.</p>'}</section>`;
    if (!live) return `<div class="xm-list">${list}</div>${page}`;
    const setup = `<section class="xm-set">
      <h3>Difficulty</h3><div class="xm-row">${DIFFICULTY.map((d) => `<button data-x="diff" data-v="${d.id}" class="xm-opt ${d.id === pick ? 'on' : ''}" ${C && !C.host_ ? 'disabled' : ''}><b>${d.name}</b><small>${d.text}</small></button>`).join('')}</div>
      <h3>Class</h3><div class="xm-row">${CLASSES.map((c) => `<button data-x="cls" data-v="${c.id}" class="xm-opt ${c.id === cls.id ? 'on' : ''}"><b>${c.name}</b><small>${artsOf(c.id).map((a) => a.name.toLowerCase().replace(/^./, (x) => x.toUpperCase())).join(', ')}</small></button>`).join('')}</div>
      <div class="xm-kit"><span>Weapon: <b>${UNLOCK[locker.worn('weapon')]?.name || 'Standard issue'}</b></span><span>Aura: <b>${UNLOCK[locker.worn('aura')]?.name || 'None'}</b></span><span>Core: <b>${locker.s.core}/${CORE.max}</b></span><button class="xm-link" data-x="tab" data-v="locker">Change in the locker</button></div>
      ${can ? (C ? this.pCrew(C) : this.join ? this.pJoin() : `<div class="xm-go"><button class="xm-big" data-x="solo">Deploy alone</button><button data-x="host">Host a crew</button><button data-x="join">Join a crew</button></div>`) : '<p class="xm-warn">Missions leave from Eden, in orbit round Earth. Come back aboard first.</p>'}
    </section>`;
    return `<div class="xm-list">${list}</div>${page}${setup}`;
  }
  name() { return `<label class="xm-name">Your name <input data-in="name" maxlength="16" placeholder="Pilot" value="${esc(locker.s.pilot)}" autocomplete="off" spellcheck="false"></label>`; }
  pCrew(C) {
    const me = C.mine(), H = C.host_, others = C.roster.filter((r) => !r.host), all = others.every((r) => r.ready);
    const seats = Array.from({ length: 4 }, (_, i) => { const r = C.roster[i]; return r ? `<li class="${r.id === C.me ? 'me' : ''}"><b>${esc(r.name)}</b><small>${CLASSES.find((c) => c.id === r.cls)?.name}</small><em class="${r.host || r.ready ? 'ok' : ''}">${r.host ? 'Host' : r.ready ? 'Ready' : 'Getting ready'}</em></li>` : '<li class="free"><b>Free place</b></li>'; }).join('');
    const ask = H ? `${C.room ? `<div class="xm-code"><small>Room code</small><b>${C.room.room}</b><button data-x="copy" data-v="${C.room.room}">Copy</button></div>` : ''}
      <details class="xm-inv" ${!C.room || this.inv ? 'open' : ''}><summary>${C.room ? 'Or invite somebody by hand' : 'Invite somebody'}</summary>
      <p class="xm-small">One invite for each player. Send it to them, and paste the reply they send you.</p>
      ${this.inv ? `<div class="xm-paste"><textarea readonly data-in="inv">${this.inv}</textarea><button data-x="copyInv">Copy invite</button></div><div class="xm-paste" data-enter><textarea data-in="reply" placeholder="Paste their reply here"></textarea><button data-x="accept">Connect</button></div>` : `<button data-x="invite" ${C.roster.length >= 4 || this.busy ? 'disabled' : ''}>${this.busy ? 'Making it…' : 'Make an invite'}</button>`}</details>` : '';
    return `<div class="xm-crew"><h3>Crew</h3><ul>${seats}</ul>${this.name()}${ask}<div class="xm-go">${H ? `<button class="xm-big" data-x="start" ${all ? '' : 'disabled'}>${others.length ? (all ? 'Deploy the crew' : 'Waiting for the crew') : 'Deploy alone'}</button>` : `<button class="xm-big" data-x="ready">${C.playing ? 'The mission is on its way' : me?.ready ? 'Not ready after all' : 'Ready'}</button>`}<button data-x="leave">${H ? 'Close the room' : 'Leave'}</button></div></div>`;
  }
  pJoin() {
    const J = this.join;
    return `<div class="xm-crew"><h3>Join a crew</h3>${this.name()}
      ${J.rooms ? `<div class="xm-paste" data-enter><input data-in="room" maxlength="5" placeholder="Room code" autocomplete="off" autocapitalize="characters" spellcheck="false"><button data-x="joinRoom" ${this.busy ? 'disabled' : ''}>${this.busy ? 'Knocking…' : 'Join'}</button></div>` : ''}
      <details class="xm-inv" ${J.rooms && !J.reply ? '' : 'open'}><summary>${J.rooms ? 'Or use an invite' : 'Use an invite'}</summary>
      ${J.reply ? `<p class="xm-small">Send this reply back to the host. You are in as soon as they have pasted it.</p><div class="xm-paste"><textarea readonly data-in="rep">${J.reply}</textarea><button data-x="copyRep">Copy reply</button></div>` : `<div class="xm-paste" data-enter><textarea data-in="invite" placeholder="Paste the host's invite here"></textarea><button data-x="answer" ${this.busy ? 'disabled' : ''}>Make a reply</button></div>`}</details>
      <p class="xm-small">You connect straight to each other, so the players in a crew can see each other's internet address, as in any direct call.</p>
      <div class="xm-go"><button data-x="nojoin">Back</button></div></div>`;
  }

  // ---------------- the locker and its bench
  pLocker() {
    const u = UNLOCK[this.item], own = locker.owns(u.id), on = locker.worn(u.slot) === u.id, T = TIERS[u.tier], price = locker.corePrice();
    const grid = Object.entries(SLOTS).map(([slot, name]) => `<h3>${name}</h3><div class="xm-grid">${UNLOCKS.filter((x) => x.slot === slot).map((x) => `<button data-x="item" data-v="${x.id}" class="xm-it ${x.id === u.id ? 'on' : ''} ${locker.owns(x.id) ? '' : 'no'}" style="--t:${TIERS[x.tier].color}" ${x.id === u.id ? 'data-first' : ''}>${swatch(x)}<b>${x.name}</b><small>${TIERS[x.tier].mark} ${locker.worn(slot) === x.id ? 'In use' : locker.owns(x.id) ? 'Yours' : TIERS[x.tier].name}</small></button>`).join('')}</div>`).join('');
    const pay = (p) => Object.entries(p).map(([k, n]) => `<span class="xm-mat ${locker.has(k) >= n ? '' : 'short'}" style="--t:${TIERS[MATERIALS[k].tier].color}"><i>${TIERS[MATERIALS[k].tier].mark}</i><b>${locker.has(k)}/${n}</b><em>${MATERIALS[k].name}</em></span>`).join('');
    const how = { weapon: 'Colours the blade, its cuts and your gun, whatever your class.', aura: 'Worn by whoever you play, on Eden, in the streets and on missions.', wrap: 'Over the paint of every car you own on Earth.', holo: 'The colour of the mission table on Eden\'s bridge.' }[u.slot];
    return `<div class="xm-stock"><h3>Materials</h3><div>${mats(locker.s.mats) || '<p class="xm-small">None yet. They come home with you from missions.</p>'}</div></div>
      <div class="xm-items">${grid}</div>
      <aside class="xm-side"><div class="xm-look" style="--t:${T.color}">${swatch(u)}<small>${T.mark} ${T.name} · ${SLOTS[u.slot]}</small><h2>${u.name}</h2><p>${u.text}</p><p class="xm-small">${how}</p>
      ${own ? `<button class="xm-big" data-x="wear" data-v="${on ? '' : u.id}">${on ? 'Take off' : 'Use it'}</button>` : u.price ? `<div class="xm-pay">${pay(u.price)}</div><button class="xm-big" data-x="craft" ${locker.can(u.price) ? '' : 'disabled'}>Make it</button>` : '<p class="xm-warn">Only the Riftborn carries this. It cannot be made.</p>'}
      </div><div class="xm-core"><h3>Temporal core ${locker.s.core}/${CORE.max}</h3><p class="xm-small">Every step holds ${CORE.per} more temporal energy, for both classes, everywhere.</p>${price ? `<div class="xm-pay">${pay(price)}</div><button data-x="core" ${locker.can(price) ? '' : 'disabled'}>Step it up</button>` : '<p>As far as it goes.</p>'}</div></aside>`;
  }
  // ---------------- what has been done
  pRecord() {
    const R = locker.s.runs, own = UNLOCKS.filter((u) => locker.owns(u.id)).length, rel = Object.keys(RELICS);
    const n = (v, t) => `<div class="xm-n"><b>${v}</b><small>${t}</small></div>`;
    return `<div class="xm-nums">${n(R.won, 'Extractions')}${n(R.lost, 'Lost')}${n(R.kills, 'Ryfts put down')}${n(R.bosses, 'Riftborn missions')}${n(R.coop, 'With a crew')}${n(`${own}/${UNLOCKS.length}`, 'Locker')}</div>
      <h3>Best times</h3><div class="xm-times">${MISSIONS.filter((m) => m.status === 'live').map((m) => `<p><b>${m.name}</b>${DIFFICULTY.map((d) => `<span>${d.name} <em>${R.best[`${m.id}:${d.id}`] ? clock(R.best[`${m.id}:${d.id}`]) : 'Not yet'}</em></span>`).join('')}</p>`).join('')}</div>
      <h3>Relics in Eden's museum</h3><div class="xm-gets">${rel.map((id) => { const c = COLLECTIBLE[id], got = !!eden.s.found[id]; return `<span class="xm-get ${got ? '' : 'no'}" style="--t:${TIERS[c.rarity].color}"><i class="xm-sw gem"></i><em>${got ? c.name : 'Not found'}</em></span>`; }).join('')}</div>
      <h3>Lately</h3><div class="xm-log">${locker.s.log.map((l) => `<p><b class="${l.out ? 'ok' : 'bad'}">${l.out ? 'Out' : 'Lost'}</b><span>${MISSION[l.mission]?.name || ''}</span><span>${DIFF[l.difficulty]?.name || ''}</span><span>${clock(l.time)}</span><span>${l.team > 1 ? `Crew of ${l.team}` : 'Alone'}${l.boss ? ', Riftborn down' : ''}</span></p>`).join('') || '<p class="xm-small">Nothing yet.</p>'}</div>`;
  }

  // ---------------- what the buttons do
  async act(x, v) {
    const A = this.app.missions, C = this.crew, val = (k) => this.main.querySelector(`[data-in="${k}"]`)?.value.trim() || '';
    this.say('');
    const doing = async (f) => { this.busy = true; this.draw(); try { await f(); } catch (e) { this.say(e.message); } this.busy = false; this.dirty(); };
    switch (x) {
      case 'close': this.close(); return;
      case 'tab': this.tab = v; this.draw(true); return;
      case 'pick': this.sel = v; if (C?.host_ && MISSION[v].status === 'live') C.choose({ mission: v }); break;
      case 'diff': this.diff = v; if (C?.host_) C.choose({ difficulty: v }); break;
      case 'cls': setClass(whoNow(), v); this.app.shipView?.rearm?.(); this.app.earthView?.walk?.rearm?.(); C?.card(A.me()); break;
      case 'item': this.item = v; break;
      case 'wear': locker.wear(UNLOCK[this.item].slot, v || null); this.app.shipView?.rearm?.(); this.app.earthView?.walk?.rearm?.(); break;
      case 'craft': if (locker.craft(this.item)) this.say(`${UNLOCK[this.item].name} is yours`); break;
      case 'core': if (locker.upgradeCore()) this.say('The core holds more'); break;
      case 'solo': A.go({ mission: this.sel, difficulty: this.diff }); return;
      case 'host': this.inv = null; { const c = await A.gather(); c.host(A.me(), { mission: this.sel, difficulty: this.diff }); } break;
      case 'join': this.join = { rooms: await signal.probe() }; break;
      case 'nojoin': this.join = null; if (C && !C.me) A.leaveCrew(); break;
      case 'invite': await doing(async () => { this.inv = await C.invite(); }); return;
      case 'accept': if (val('reply')) await doing(async () => { await C.accept(val('reply')); this.inv = null; this.say('Connected'); }); return;
      case 'joinRoom': if (val('room')) await doing(async () => { const c = await A.gather(); await c.join(val('room'), A.me()); this.join = null; }); return;
      case 'answer': if (val('invite')) await doing(async () => { const c = await A.gather(); this.join.reply = await c.answer(val('invite'), A.me()); }); return;
      case 'ready': if (!C.playing) C.ready(!C.mine()?.ready); break;
      case 'start': A.launch({ mission: C.pick.mission, difficulty: C.pick.difficulty }); return;
      case 'leave': this.inv = null; this.join = null; A.leaveCrew(); break;
      case 'copy': this.copy(v); return;
      case 'copyInv': this.copy(this.inv); return;
      case 'copyRep': this.copy(this.join?.reply); return;
      default:
    }
    this.draw();
  }
  async copy(t) { try { await navigator.clipboard.writeText(t); this.say('Copied'); } catch { this.main.querySelector('textarea[readonly]')?.select(); this.say('Select it and copy it by hand'); } }
}
