import { Peer } from './peer.js';
import { signal } from './signal.js';
import { PROTOCOL, MISSION, DIFF } from '../data/missions.js';
import { UNLOCK } from '../data/loot.js';
import { fromCode, toCode } from '../creator/recipe.js';
import { isMade } from '../creator/mine.js';
import { clean, cleanActs } from '../sim/together.js';
import { ticker } from './ticker.js';

// A CREW: up to four players, one of them the host, everybody else connected to the host and to nobody else. Who is in it,
// what they are about to play, and the mission's own messages on their way (sim/mission): requests from the guests up to
// the host, what happened and where everything is back down. A guest speaks only for itself: the host puts the name on
// each message by the line it came in on.
//
//   crew.host(me) · crew.invite() -> text · crew.accept(reply)
//   crew.join(room, me) · crew.answer(invite, me) -> reply
//   crew.where(w) · crew.call()      out of a mission: where you are, told to everybody (sim/together.js); come to me
//   crew.fill(card) · crew.recast(id, card) · crew.empty(id)   the host: an AI teammate in a free place (bot; whoever joins may have it)
//   crew.act(L)                      what your weapon does, for the eyes of the others (render/chars/bodyNet.js)
//   crew.on = { roster(), start(m), msg(id, m), left(id, why), lost(why), where(id, w), call(id), act(id, L) }
export const MAX = 4;
// (how long nothing may be heard of somebody. While you are only about together that is long: a city loading holds a slow
// machine up for many seconds. A line that is really cut says so itself: peer.js)
const QUIET_MS = { playing: 15000, about: 45000 }, BEAT_MS = 2000;
const str = (v, n) => String(v ?? '').replace(/[^\p{L}\p{N} _.\-']/gu, '').trim().slice(0, n);
// (a character they made themselves goes along as its code: read, cleaned and written anew, so nothing else can be in it)
const madeOf = (m) => { const r = isMade(m.char) && fromCode(m.made); return r ? toCode({ ...r, name: '' }) : ''; };
const clsOf = (m) => (['duelist', 'sniper', 'medium'].includes(m.cls) ? m.cls : 'duelist');
const card = (m) => ({ name: str(m.name, 16) || 'Pilot', cls: clsOf(m), char: str(m.char, 24) || 'emo', made: madeOf(m), wear: ['weapon', 'aura', `close-${clsOf(m)}`, `far-${clsOf(m)}`].map((slot, i) => { const id = Array.isArray(m.wear) ? m.wear[i] : ''; return typeof id === 'string' && Object.hasOwn(UNLOCK, id) && UNLOCK[id].slot === slot ? id : ''; }) }); // (wear: what is seen of their locker)

export class Crew {
  constructor() { this.role = null; this.me = null; this.roster = []; this.peers = new Map(); this.pending = []; this.pick = { mission: null, difficulty: 'standard' }; this.room = null; this.on = {}; this.playing = false; this.gone = new Map(); }
  get host_() { return this.role === 'host'; }
  mine() { return this.roster.find((r) => r.id === this.me); }

  // ---------------- the host
  host(me, pick) {
    this.role = 'host'; this.me = 'p1'; this.n = 1; this.pick = { ...pick }; this.roster = [{ id: 'p1', host: true, ready: true, ...card(me) }];
    this.beat = ticker(BEAT_MS, () => this.pulse());
    this.roomReady = signal.probe().then(async (yes) => { if (!yes || this.role !== 'host') return null; const r = await signal.open(); if (this.role !== 'host') { signal.shut(r.room, r.key); return null; } this.room = r; this.poll(); this.on.roster?.(); return r.room; }).catch(() => null);
  }
  async poll() {
    if (this.role !== 'host' || !this.room) return;
    try {
      const { list } = await signal.offers(this.room.room, this.room.key);
      for (const { ticket, offer } of list) {
        const p = this.seat();
        try { await signal.reply(this.room.room, this.room.key, ticket, await p.answer(offer)); } catch (e) { p.close('bad'); console.warn('a knock at the room that was no invite', e.message); await signal.reply(this.room.room, this.room.key, ticket, 'no').catch(() => {}); }
      }
    } catch (e) { if (/No such room/.test(e.message)) { this.room = null; this.on.roster?.(); return; } }
    this.pollT = setTimeout(() => this.poll(), 1200);
  }
  // a line for somebody who is not here yet
  seat() {
    const p = new Peer();
    p.onMessage = (m) => { if (!p.id) { if (m.t === 'hello') this.welcome(p, m); } else this.up(p, m); };
    p.onClose = (why) => this.drop(p, why);
    return p;
  }
  async invite() { const p = this.seat(); this.pending.push(p); if (this.pending.length > 4) this.pending.shift().close('old'); p.code = await p.offer(); return p.code; }
  async accept(reply) {
    const p = this.pending[this.pending.length - 1]; if (!p) throw new Error('Make an invite first');
    await p.finish(reply); this.pending = this.pending.filter((q) => q !== p);
    await new Promise((ok, no) => { const t = setTimeout(() => no(new Error('No connection. A strict router may be in the way')), 20000); const w = setInterval(() => { if (p.open || p.closed) { clearInterval(w); clearTimeout(t); p.open ? ok() : no(new Error('The connection was refused')); } }, 100); });
  }
  welcome(p, m) {
    const no = (why) => { p.send({ t: 'no', why }); setTimeout(() => p.close('no'), 400); };
    if (m.v !== PROTOCOL) return no('You have another version of the game than the host. Reload the page');
    // (somebody who dropped out and is back gets their own place again)
    const key = str(m.key, 40), was = key && this.gone.get(key);
    if (this.people >= MAX) return no('The crew is full');
    if (this.roster.length >= MAX) this.empty(this.roster.findLast((r) => r.bot).id); // (an AI teammate makes room)
    p.id = was || `p${++this.n}`; p.key = key; this.gone.delete(key);
    this.peers.set(p.id, p); this.roster.push(this.own({ id: p.id, ready: false, ...card(m) }));
    p.send({ t: 'hi', id: p.id, pick: this.pick, playing: this.playing });
    this.tell(); this.on.joined?.(p.id);
  }
  get people() { return this.roster.filter((r) => !r.bot).length; }
  fill(c) { if (this.role !== 'host' || this.roster.length >= MAX) return null; const r = this.own({ id: `b${(this.ai = (this.ai || 0) + 1)}`, bot: true, ready: true, ...card(c) }); this.roster.push(r); this.tell(); return r; }
  recast(id, c) { const r = this.roster.find((q) => q.id === id && q.bot); if (this.role !== 'host' || !r) return; Object.assign(r, card(c)); this.own(r); this.tell(); }
  empty(id) { const r = this.roster.find((q) => q.id === id && q.bot); if (this.role !== 'host' || !r) return; this.roster = this.roster.filter((q) => q !== r); this.tell(); this.on.left?.(id, 'room'); }
  // (two of the same name: the later one gets a number)
  own(r) { const base = r.name.slice(0, 14); for (let n = 2; this.roster.some((q) => q !== r && q.name === r.name); n++) r.name = `${base} ${n}`; return r; }
  // a guest's message
  up(p, m) {
    const r = this.roster.find((q) => q.id === p.id); if (!r) return;
    if (m.t === 'card') { Object.assign(r, card(m)); this.own(r); this.tell(); } else if (m.t === 'ready') { r.ready = !!m.on; this.tell(); } else if (m.t === 'bye') p.close('left'); else if (m.t === 'beat') { /* heard */ } else if (m.t === 'w') this.pass(p.id, m.w); else if (m.t === 'x') this.passAct(p.id, m.L); else if (m.t === 'call') this.shout(p.id); else if (m.t === 'in' || m.t === 'c') this.on.msg?.(p.id, m);
  }
  // (the host hands on what one says of where they are, or that they call, to all the others)
  pass(id, w) { const c = clean(w); if (!c) return; for (const [q, p] of this.peers) if (q !== id) p.send({ t: 'w', id, w: c }, true); if (id !== this.me) this.on.where?.(id, c); }
  passAct(id, L) { const c = cleanActs(L); if (!c.length) return; for (const [q, p] of this.peers) if (q !== id) p.send({ t: 'x', id, L: c }); if (id !== this.me) this.on.act?.(id, c); }
  act(L) { if (this.role === 'host') this.passAct(this.me, L); else this.line?.send({ t: 'x', L }); }
  shout(id) { const now = performance.now(), T = (this.shouts ||= {}); if (now - (T[id] || -1e9) < 3000) return; T[id] = now; for (const [q, p] of this.peers) if (q !== id) p.send({ t: 'call', id }); if (id !== this.me) this.on.call?.(id); }
  where(w) { if (this.role === 'host') this.pass(this.me, w); else this.line?.send({ t: 'w', w }, true); }
  call() { if (this.role === 'host') this.shout(this.me); else this.line?.send({ t: 'call' }); }
  drop(p, why) {
    if (!p.id || this.peers.get(p.id) !== p) return;
    this.peers.delete(p.id); this.roster = this.roster.filter((r) => r.id !== p.id); if (p.key) this.gone.set(p.key, p.id);
    this.tell(); this.on.left?.(p.id, why);
  }
  choose(pick) { this.pick = { ...this.pick, ...pick }; for (const r of this.roster) if (!r.host && !r.bot) r.ready = false; this.tell(); }
  tell() { this.send({ t: 'roster', list: this.roster, pick: this.pick, playing: this.playing }); this.on.roster?.(); }
  start(seed) { this.playing = true; const m = { t: 'start', ...this.pick, seed }; this.send(m); return m; }
  stop() { if (!this.playing) return; this.playing = false; for (const r of this.roster) if (!r.host && !r.bot) r.ready = false; this.tell(); }
  send(m, fast = false, to = null) { if (to) this.peers.get(to)?.send(m, fast); else for (const p of this.peers.values()) p.send(m, fast); }
  pulse(now = performance.now()) {
    // (a wait of our own is not their silence: what they sent meanwhile is still to be read, so one beat never counts for more than one and a half)
    const step = Math.min(now - (this.pulsed ?? now), BEAT_MS * 1.5); this.pulsed = now;
    for (const p of this.role === 'host' ? this.peers.values() : [this.line]) if (p?.open) { p.send({ t: 'beat' }); p.quiet = p.lastAt === p.heard ? (p.quiet || 0) + step : 0; p.heard = p.lastAt; if (p.quiet > QUIET_MS[this.playing ? 'playing' : 'about']) p.close('quiet'); }
  }

  // ---------------- a guest
  guest() {
    this.role = 'guest'; this.why = null; const p = (this.line = new Peer());
    p.onMessage = (m) => this.down(m); p.onClose = (why) => { if (this.line === p && this.role) { const w = this.why || why; this.quit(); this.on.lost?.(w); } };
    return p;
  }
  hello(p, me) {
    let key = null; try { key = sessionStorage.getItem('openspace_crew'); if (!key) sessionStorage.setItem('openspace_crew', (key = crypto.randomUUID?.() || String(Math.random()).slice(2))); } catch { /* a new place, then, after a break */ }
    p.send({ t: 'hello', v: PROTOCOL, key, ...card(me) }); this.beat = ticker(BEAT_MS, () => this.pulse());
  }
  async join(room, me) {
    const p = this.guest(); p.onOpen = () => this.hello(p, me);
    try {
      const id = str(room, 8).toUpperCase(), { ticket } = await signal.join(id, await p.offer());
      for (let i = 0; i < 40 && this.line === p; i++) {
        await new Promise((ok) => setTimeout(ok, 800));
        const { answer } = await signal.answer(id, ticket);
        if (answer) { await p.finish(answer); return await this.until(p); }
      }
      throw new Error('The host does not answer');
    } catch (e) { this.quit(); throw e; }
  }
  async answer(invite, me) {
    if (this.role) this.quit();
    const p = this.guest(); p.onOpen = () => this.hello(p, me);
    try { return await p.answer(invite); } catch (e) { this.quit(); throw e; }
  }
  until(p) { return new Promise((ok, no) => { const at = performance.now(), w = setInterval(() => { if (this.me) { clearInterval(w); ok(); } else if (p.closed || performance.now() - at > 20000) { clearInterval(w); no(new Error(this.why || 'No connection. A strict router may be in the way')); } }, 100); }); }
  // what the host says
  down(m) {
    if (m.t === 'hi') { this.me = str(m.id, 6); this.take(m); this.on.roster?.(); } else if (m.t === 'roster') {
      this.roster = (Array.isArray(m.list) ? m.list : []).slice(0, MAX).map((r) => ({ id: str(r.id, 6), host: !!r.host, ready: !!r.ready, ...(r.bot ? { bot: true } : {}), ...card(r) })); this.take(m); this.on.roster?.();
    } else if (m.t === 'no') { this.why = str(m.why, 120); } else if (m.t === 'start') { this.take({ pick: m }); this.playing = true; this.on.start?.({ ...this.pick, seed: +m.seed || 1 }); } else if (m.t === 'bye') { this.why = 'The host has left'; this.line?.close('left'); } else if (m.t === 'w' || m.t === 'call' || m.t === 'x') { const id = str(m.id, 6); if (id !== this.me && this.roster.some((r) => r.id === id)) { if (m.t === 'call') this.on.call?.(id); else if (m.t === 'x') { const L = cleanActs(m.L); if (L.length) this.on.act?.(id, L); } else { const w = clean(m.w); if (w) this.on.where?.(id, w); } } } else if (['s', 'e'].includes(m.t)) this.on.msg?.(null, m);
  }
  take(m) { const q = m.pick || {}; if (MISSION[q.mission]?.status === 'live' && DIFF[q.difficulty]) this.pick = { mission: q.mission, difficulty: q.difficulty }; if ('playing' in m) this.playing = !!m.playing; }
  ready(on) { this.line?.send({ t: 'ready', on }); }

  // your own card changed (another class, another character)
  card(me) { if (this.role === 'host') { Object.assign(this.roster[0], card(me)); this.tell(); } else this.line?.send({ t: 'card', ...card(me) }); }
  quit() {
    const role = this.role; if (!role) return;
    this.role = null; this.beat?.(); this.beat = null; clearTimeout(this.pollT);
    if (role === 'host') { this.send({ t: 'bye' }); if (this.room) signal.shut(this.room.room, this.room.key); const all = [...this.peers.values(), ...this.pending]; setTimeout(() => all.forEach((p) => p.close()), 300); } else { this.line?.send({ t: 'bye' }); const p = this.line; this.line = null; setTimeout(() => p?.close(), 200); }
    this.peers.clear(); this.pending = []; this.roster = []; this.me = null; this.room = null; this.playing = false; this.gone.clear();
  }
}
