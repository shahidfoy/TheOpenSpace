import { busy } from '../../ui/busy.js';
import { locker } from '../../sim/locker.js';
import { eden } from '../../sim/eden.js';
import { MISSION, DIFF } from '../../data/missions.js';
import { CLASSES, classOf, whoNow } from '../chars/classes.js';
import { CHARACTERS } from '../chars/roster.js';
import { mine } from '../../creator/mine.js';
import { toCode } from '../../creator/recipe.js';
import { dropLoader } from '../../ui/dropLoader.js';

// THE EXTRACTION MISSIONS, from the board to the results: app.missions. It is small and there from the start; the board,
// the mission's street and the network come down when they are asked for.
//
//   open(tab)              the board (start menu, Eden's mission table, the street's menu)
//   go(pick, { seed })     down there: { mission, difficulty }. With a crew, everybody goes
//   frame(dt)              once a frame from main.js, whatever is on the screen
//   over(result) · quit()  the end, by the rules or by you
// state: idle → loading → running → done → idle
const WAIT_S = 40, SNAP_S = 0.1;

export class Missions {
  constructor(app) { this.app = app; this.state = 'idle'; this.run = null; this.crew = null; this.pick = null; this.back = null; this.t = 0; }
  get active() { return this.state !== 'idle'; }
  get coop() { return !!this.crew?.role; }
  // who you are down there
  me() { const char = whoNow(); return { name: locker.s.pilot || 'Pilot', char, made: mine.find(char) ? toCode(mine.find(char).recipe) : '', cls: classOf(char).id, wear: [locker.worn('weapon') || '', locker.worn('aura') || '', ...['close', 'far'].map((k) => locker.worn(`${k}-${classOf(char).id}`) || '')] }; }
  // who an AI teammate is: { char, cls } → their card (they carry what you wear for that class)
  card({ char, cls }) { const d = CHARACTERS.find((c) => c.id === char) || CHARACTERS[0], k = CLASSES.some((c) => c.id === cls) ? cls : classOf(d.id).id; return { name: d.name.split(' ').pop(), char: d.id, made: mine.find(d.id) ? toCode(mine.find(d.id).recipe) : '', cls: k, wear: [locker.worn('weapon') || '', '', ...['close', 'far'].map((w) => locker.worn(`${w}-${k}`) || '')] }; }
  // the three who go down there with you when you go alone: { char, cls }, or null for an empty place. Yours to pick on the board,
  // and kept; until then it is two of the city's squad
  get team() {
    const L = locker.s.team; if (Array.isArray(L)) return [0, 1, 2].map((i) => (CHARACTERS.some((c) => c.id === L[i]?.char) ? { char: L[i].char, cls: this.card(L[i]).cls } : null));
    const me = whoNow(), two = CHARACTERS.filter((c) => c.id !== me).slice(0, 2); return [...two.map((c) => ({ char: c.id, cls: classOf(c.id).id })), null];
  }
  setTeam(i, v) { const T = this.team; T[i] = v; locker.s.team = T; locker.save(); }
  // from where a skiff can take you: Eden over Earth, or Earth itself
  get possible() { const s = this.app.state; return s.presence === 'earth' && !s.aboard; }

  async open(tab = 'missions') {
    if (this.active) return;
    const { MissionBoard } = await busy.during(import('../../ui/mission/missionBoard.js'), 'Missions');
    (this.board ||= new MissionBoard(this.app)).open(tab);
  }

  // ---------------- a crew
  async gather() {
    if (this.crew) return this.crew;
    const { Crew } = await import('../../net/session.js');
    const c = (this.crew = new Crew());
    c.on = {
      roster: () => { this.board?.dirty(); this.app.together.ui?.dirty(); },
      start: (m) => this.go(m, { seed: m.seed }),
      where: (id, w) => this.app.together.hear(id, w),
      call: (id) => this.app.together.called(id),
      act: (id, L) => this.app.together.acted(id, L),
      joined: (id) => { this.app.together.joined(id); if (c.playing) c.send({ t: 'start', ...c.pick, seed: this.seed }, false, id); },
      msg: (id, m) => this.hear(id, m),
      left: (id) => { this.app.together.left(id); this.inside?.delete(id); if (this.run && this.sim) this.sim.removePlayer(id); },
      lost: (why) => { const w = why === 'quiet' || why === 'lost' ? 'The connection to the host is gone' : why; if (this.state === 'running') this.over({ cut: w, how: 'cut', out: false, mission: this.pick.mission, difficulty: this.pick.difficulty, time: Math.round(this.run?.S.t || 0), boss: false, team: this.run?.S.players.size || 1, kept: {}, bonus: {}, lost: this.run?.player?.haul || {}, relics: [], lostRelics: [], unlocks: this.run?.found || [], kills: this.run?.myKills || 0, revives: 0, falls: 0, dmg: 0, all: null }); else if (this.state === 'loading') this.fail(w); else { this.board?.say(w); this.app.hud.toast(w || 'Your friends are gone', ''); this.app.together.ui?.dirty(); } },
    };
    return c;
  }
  // the host sends everybody down
  launch(pick) {
    if (this.crew?.role === 'host') { this.crew.choose(pick); const m = this.crew.start((Math.random() * 1e9) | 0); return this.go(m, { seed: m.seed }); }
    return this.go(pick);
  }

  // ---------------- down
  async go(pick, { seed = (Math.random() * 1e9) | 0 } = {}) {
    const M = MISSION[pick.mission], app = this.app;
    if (this.active || M?.status !== 'live' || !this.possible) { if (!this.possible) app.hud.toast('Missions start from Eden, in orbit round Earth', 'bad'); return false; }
    this.state = 'loading'; this.pick = { mission: M.id, difficulty: DIFF[pick.difficulty] ? pick.difficulty : 'standard' }; this.seed = seed; this.t = 0; this.inside = new Set(); this.box = []; this.sent = false; // (sent: on the way there. Until then the street that is there is the one you were on)
    this.back = app.mode === 'earth' ? { lat: app.earthView.info.lat, lon: app.earthView.info.lon, name: 'Back on the street' } : null;
    this.board?.close(); this.results?.close(); app.together.ui?.close(); app.hud.close?.();
    if (app.hud.pause.active) await new Promise((ok) => app.hud.pause.close(ok, true));
    const drop = { name: M.name, lat: M.lat, lon: M.lon, heading: 90, mode: 'walk' };
    const up = dropLoader.show({ ...drop, sub: `Extraction, ${DIFF[this.pick.difficulty].name.toLowerCase()}` });
    try {
      const [map, run, hud] = await Promise.all([M.load(), import('./missionRun.js'), import('../../ui/mission/missionHud.js')]);
      this.map = map; this.kit = { ...run, ...hud }; this.bodies = run.fetchRyfts(map);
    } catch (e) { console.error(e); return this.fail('The mission could not be loaded'); }
    await up;
    if (this.state !== 'loading') return false;
    // (the hour the mission is at from the start: set when it began, every lamp and window came on in front of you, and the
    // graphics chip held the game up for most of a second)
    const E = app.earthView, evening = () => { this.was = { hour: E.hourOverride }; E.hourOverride = M.hour; E.skyAcc = 99; };
    const leave = () => { if (this.state === 'loading') { this.sent = true; evening(); app.setMode('earth', drop); if (app.mode !== 'earth') this.fail('The skiff could not leave from here'); } };
    if (app.mode === 'ship') app.shipView.fade(leave); else leave();
    return true;
  }
  fail(why) { dropLoader.lift(); this.app.hud.toast(why, 'bad'); this.run?.end(); this.reset(); if (this.app.mode === 'earth' && !this.back) this.app.returnToEden(); return false; }

  // the street is there: the mission laid over it, still under the loading picture so that all of it is ready when that goes
  async build() {
    const app = this.app, M = MISSION[this.pick.mission], me = this.crew?.me || 'p1', guest = this.crew?.role === 'guest', { MissionRun, MissionHud } = this.kit, opts = { map: this.map, mission: M, difficulty: this.pick.difficulty };
    this.building = true;
    const [{ MissionSim }, { Replica }] = await Promise.all([import('../../sim/mission/sim.js'), import('../../sim/mission/replica.js'), Promise.race([this.bodies, new Promise((ok) => setTimeout(ok, 9000))])]); // (on a bad line it goes on without the Ryfts' bodies; each is there as soon as it has come)
    this.building = false; if (this.state !== 'loading' || this.run) return;
    this.hudUi ||= new MissionHud(app);
    const S = guest ? new Replica(opts) : new MissionSim({ ...opts, seed: this.seed });
    this.sim = guest ? null : S;
    // (the AI teammates: this machine plays them, if the rules are on it)
    let team = []; if (this.sim) { const I = this.me(); this.sim.addPlayer(me, this.coop ? I : { ...I, name: this.card(I).name }); /* (alone you are whoever you play) */ team = this.coop ? this.crew.roster.filter((r) => r.bot) : this.team.filter(Boolean).map((t, i) => ({ id: `b${i + 1}`, ...this.card(t) })); for (const r of team) this.sim.addPlayer(r.id, { ...r, bot: true }); }
    this.run = new MissionRun(app, guest ? this.guestLink(S, me) : Object.assign(this.hostLink(S, me), { team }), opts, this.hudUi);
    this.run.warm();
    if (this.run.squad) { this.building = true; const R = this.run; await Promise.race([R.squad.ready, new Promise((ok) => setTimeout(ok, 15000))]); if (this.run !== R) return; this.building = false; } // (they step out with you)
    if (this.coop) import('../../net/ticker.js').then(({ ticker }) => { if (this.run) this.stopTick = ticker(50, (dt) => this.unseen(dt)); });
    for (const [id, m] of this.box.splice(0)) this.hear(id, m);
  }
  hostLink(S, me) {
    const link = { S, me, coop: this.coop, local: true, claim: (m) => S.claim(me, m), go: !this.coop, wait: 0, acc: 0 };
    const names = () => this.crew.roster.filter((r) => !r.host && !r.bot && !this.inside.has(r.id)).map((r) => r.name);
    link.step = (dt) => {
      this.at = performance.now();
      if (!link.go) { link.wait += dt; const w = names(); if (w.length && link.wait < WAIT_S) this.hudUi.wait(`Waiting for ${w.join(', ')}`); else { link.go = true; this.hudUi.wait(''); } } else S.step(Math.min(0.1, dt));
      if (this.coop && (link.acc += dt) >= SNAP_S) { link.acc = 0; const s = { t: 's', s: S.pack() }; for (const id of this.inside) this.crew.send(s, true, id); }
    };
    link.drain = () => {
      const E = S.drain();
      if (this.coop && E.length) for (const id of this.inside) { const L = E.filter((e) => !e.to || e.to === id); if (L.length) this.crew.send({ t: 'e', E: L }, false, id); }
      return E;
    };
    return link;
  }
  guestLink(S, me) {
    const Q = (this.queue = []);
    return { S, me, coop: true, local: false, claim: (m, fast) => this.crew?.line?.send({ t: 'c', m }, !!fast), step: (dt) => { this.at = performance.now(); S.step(dt); }, drain: () => Q.splice(0) };
  }
  // from the others. (What comes before the street is there waits for it)
  hear(id, m) {
    if (!this.run) { if (this.state === 'loading' && this.box.length < 400 && m.t !== 's') this.box.push([id, m]); return; }
    if (this.sim) {
      if (m.t === 'in') { const r = this.crew.roster.find((q) => q.id === id); if (r && !this.inside.has(id)) { this.sim.addPlayer(id, r); this.inside.add(id); } } else if (m.t === 'c' && this.inside.has(id)) this.sim.claim(id, m.m);
    } else if (m.t === 's') { try { this.run.S.take(m.s); } catch (e) { console.warn('a snapshot that made no sense', e); } } else if (m.t === 'e' && Array.isArray(m.E)) this.queue.push(...m.E.slice(0, 200));
  }

  // ---------------- each frame
  frame(dt) {
    if (this.state === 'idle') return;
    const app = this.app, E = app.earthView;
    this.t += dt;
    if (this.state === 'loading') {
      if (app.mode !== 'earth' || !this.sent) return;
      if (!this.run && !this.building && E.walk.ctrl && !E.walk.loading && (!dropLoader.active || E.loadState().ready)) this.build().catch((e) => { console.error(e); this.building = false; this.fail('The mission could not be started'); });
      if (this.run && !dropLoader.active) {
        if (this.run.link.local) return this.start();
        if (!this.asked || this.t - this.asked > 2) { this.asked = this.t; this.crew?.line?.send({ t: 'in' }); }
        if (this.run.player) this.start();
      }
    } else if (this.state === 'running' && app.mode !== 'earth' && app.mode !== 'map') this.quit(true); // (gone some other way: into orbit)
    else if (this.state === 'done' && (this.doneT -= dt) <= 0) this.finish();
  }
  start() { this.state = 'running'; this.run.begin(); }
  // the page is behind another, or the street's menu is open: with others in it the mission goes on all the same
  unseen(dt) { if (this.state !== 'running' && this.state !== 'done' || !this.run || performance.now() - (this.at || 0) < 140) return; for (let left = Math.min(1, dt); left > 0; left -= 0.1) this.run?.idle(Math.min(0.1, left)); this.at = 0; } // (at: when a drawn frame last did it. This was none, so the next tick goes on)

  // ---------------- the end
  over(r) {
    if (this.state !== 'running') return;
    this.state = 'done'; this.result = r; this.doneT = r.how === 'won' ? 2.4 : 1.8;
    locker.bank(r); for (const id of r.relics || []) eden.bring(id);
    this.run?.hud.end(r);
  }
  // you go: alone, or as the host, it is lost for everybody; a guest leaves the others to it
  quit(quiet = false) {
    if (this.state === 'loading') { this.leaveCrew(); return this.fail('Mission called off'); }
    if (this.state !== 'running') return;
    if (this.sim) { this.sim.finish('lost'); for (const e of this.run.link.drain()) if (e.e === 'result' && e.to === this.run.me) this.over(e.r); if (quiet) this.doneT = 0; return; }
    const h = this.run.player?.haul || {}; this.leaveCrew();
    this.over({ how: 'left', out: false, mission: this.pick.mission, difficulty: this.pick.difficulty, time: Math.round(this.run.S.t), boss: false, team: this.run.S.players.size, kept: {}, bonus: {}, lost: h, relics: [], lostRelics: [], unlocks: this.run.found, kills: this.run.myKills, revives: 0, falls: 0, dmg: 0, all: null });
  }
  leaveCrew() { const c = this.crew; this.crew = null; c?.quit(); }
  async finish() {
    const r = this.result, back = this.back, pick = this.pick, app = this.app;
    this.state = 'results'; this.stopTick?.(); this.stopTick = null;
    const { Results } = await import('../../ui/mission/results.js');
    (this.results ||= new Results(app)).open(r, { back, pick, coop: this.coop, host: this.crew?.role === 'host' });
    this.run?.end(); if (this.crew?.role === 'host') this.crew.stop(); else if (this.crew) this.crew.playing = false;
    this.reset(); this.back = back;
    if (!back) app.returnToEden();
    app.save();
  }
  reset() { if (this.was) { const E = this.app.earthView; E.hourOverride = this.was.hour; E.skyAcc = 99; this.was = null; } this.stopTick?.(); this.stopTick = null; this.state = 'idle'; this.run = null; this.sim = null; this.queue = null; this.result = null; this.asked = 0; this.building = false; }
}
