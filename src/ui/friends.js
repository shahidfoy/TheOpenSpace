import { CLASSES } from '../render/chars/classes.js';
import { signal } from '../net/signal.js';
import { askHtml, crewAct, joinHtml, nameBox, renamed } from './mission/crewUi.js';
import { esc, Overlay, setHtml } from './mission/parts.js';
import { isTouch } from './tutorial.js';
import './mission/mission.css';

// THE FRIENDS' SCREEN: who you explore with (render/together.js), where each of them is and the way there; invites, by link or by
// room code. From Eden's buttons, the street's menu, or a friend's link.
export class Friends extends Overlay {
  constructor(app) {
    super(app, 'xm-friends'); this.join = null; this.inv = null;
    this.el.innerHTML = '<div class="xm-back"></div><div class="xm-frame"><header><h1>Friends</h1><button class="xm-x" data-x="close" aria-label="Close">Close</button></header><main></main><p class="xm-note" role="status"></p></div>';
    this.main = this.el.querySelector('main'); this.el.addEventListener('change', (e) => { if (renamed(e, app)) this.draw(); });
  }
  get crew() { return this.app.missions.crew?.role ? this.app.missions.crew : null; }
  // given: { room } or { invite }, from a link
  async open(given = null) {
    this.say(''); if (given && this.crew?.me) { this.say('You are with friends already. Leave them first to join others'); given = null; }
    if (given) { this.join = { rooms: await signal.probe(), title: 'Join a friend', room: given.room }; if (given.room && !this.join.rooms) this.say('Room codes do not work here. Ask for an invite link'); }
    this.show(true); this.app.shipView?.ui?.closeNav?.(); this.draw(); if (given?.invite) { const t = this.main.querySelector('[data-in="invite"]'); if (t) t.value = given.invite; }
    if (!isTouch()) this.el.querySelector('[data-first]')?.focus({ preventScroll: true });
  }
  dirty() { if (this.shown && !this.queued) { this.queued = true; requestAnimationFrame(() => { this.queued = false; if (this.shown) this.draw(); }); } }
  say(t) { this.el.querySelector('.xm-note').textContent = t; }
  back() { if (this.join) this.act('nojoin'); else this.close(); }
  draw() {
    const C = this.crew; if (C?.me) this.join = null;
    const at = document.activeElement, keep = this.main.contains(at) ? (at.dataset.in ? `[data-in="${at.dataset.in}"]` : at.dataset.x ? `[data-x="${at.dataset.x}"]${at.dataset.v ? `[data-v="${at.dataset.v}"]` : ''}` : null) : null, vals = Object.fromEntries([...this.main.querySelectorAll('[data-in]')].map((i) => [i.dataset.in, i.value])), html = this.join ? joinHtml(this) : C?.me ? this.pCrew(C) : this.pAlone();
    if (this.main._h === html) return; setHtml(this.main, html); for (const i of this.main.querySelectorAll('[data-in]:not([readonly])')) if (vals[i.dataset.in]) i.value = vals[i.dataset.in]; if (keep) this.main.querySelector(keep)?.focus({ preventScroll: true });
  }
  pAlone() {
    return `<div class="xm-crew"><p class="xm-text">Up to four of you can walk about Eden, train in the sim and go through the streets of Earth together, on foot or driving, and set off on an extraction from there.</p>${nameBox()}
      <div class="xm-go"><button class="xm-big" data-x="host" data-first>Invite friends</button><button data-x="join">Join a friend</button></div>
      <p class="xm-small">Each of you keeps their own ship, story and money. You connect straight to each other, so your friends can see your internet address, as in any direct call.</p></div>`;
  }
  pCrew(C) {
    const T = this.app.together, me = T.at;
    const rows = C.roster.map((r) => { const mine = r.id === C.me, w = mine ? me : T.where(r.id); return `<li class="${mine ? 'me' : ''}"><b>${esc(r.name)}</b><small>${CLASSES.find((c) => c.id === r.cls)?.name}</small><em>${r.bot ? 'AI, for missions' : mine ? 'You' : w ? esc(w.n) : 'On their way'}</em>${mine || r.bot ? '' : `<button data-x="goto" data-v="${esc(r.id)}" ${w && w.k !== 'off' ? '' : 'disabled'}>Go there</button>`}</li>`; }).join(''), free = C.roster.length < 4 ? '<li class="free"><b>Free place</b></li>' : '';
    return `<div class="xm-crew"><ul>${rows}${free}</ul>${nameBox()}${askHtml(this, C)}
      <div class="xm-go">${C.people > 1 ? '<button class="xm-big" data-x="call" data-first>Call everybody to you</button>' : ''}<button data-x="missions">Extraction missions</button><button data-x="leave">${C.host_ ? 'Stop, and say goodbye to all' : 'Leave them'}</button></div></div>`;
  }
  async act(x, v) {
    const A = this.app.missions; this.say(''); if (await crewAct(this, x, v)) return;
    if (x === 'close') { this.close(); return; }
    if (x === 'host') { this.inv = null; const c = await A.gather(); if (!c.role) c.host(A.me(), { mission: 'shibuya-breach', difficulty: 'standard' }); } else if (x === 'goto') { this.app.together.goTo(v); return; } else if (x === 'call') { this.app.together.call(); this.say('Asked'); return; } else if (x === 'missions') { this.close(); A.open(); return; } else if (x === 'leave') { this.inv = null; A.leaveCrew(); }
    this.draw();
  }
}
