import { MISSION, DIFF } from '../../data/missions.js';
import { RYFTS } from '../../data/ryfts.js';
import { MissionSim } from '../../sim/mission/sim.js';
import { audio } from '../../audio/audio.js';
import { mats, hero, unlockCard, relicCard, clock, esc, Overlay } from './parts.js';
import './mission.css';

// HOW IT WENT: out or not, what came with you, what stayed there, and what is yours whatever happened.
export class Results extends Overlay {
  constructor(app) { super(app, 'xm-results'); }
  open(r, { back, pick, coop }) {
    this.r = r; this.toStreet = back; this.pick = pick; this.coop = coop;
    const M = MISSION[r.mission], all = { ...r.kept }; for (const [k, n] of Object.entries(r.bonus || {})) all[k] = (all[k] || 0) + n;
    const n = (v, t) => `<div class="xm-n"><b>${v}</b><small>${t}</small></div>`, head = r.out ? 'Extracted' : r.how === 'won' ? 'Left behind' : r.how === 'cut' ? 'Connection lost' : r.how === 'left' ? 'Called off' : 'Lost in the breach';
    const why = r.out ? (r.boss ? `Time runs again in ${M.place.split(',')[0]}, and ${RYFTS[M.boss].name.replace(/^The /, 'the ')} is gone.` : `Time runs again in ${M.place.split(',')[0]}. What is behind the tear is still there.`) : r.how === 'won' ? 'The skiff left without you. What you carried is still out there.' : r.how === 'cut' ? `${esc(r.cut)}. What you had not carried out is gone.` : 'What you carried stayed there.';
    this.el.innerHTML = `<div class="xm-back"></div><div class="xm-hero"><img src="${hero(M.id)}" alt=""></div><div class="xm-frame ${r.out ? 'won' : 'lost'}"><header><h1>${head}</h1><p>${M.name}, ${DIFF[r.difficulty].name}</p></header><main>
      <p class="xm-text">${why}</p>
      <div class="xm-nums">${n(clock(r.time), 'Time')}${n(r.kills, 'Ryfts you put down')}${r.all ? n(r.all.elites, 'Elites, all of you') : ''}${n(r.all?.bosses?.length ? r.all.bosses.join(', ') : 'None', 'Bosses')}${r.team > 1 ? n(r.revives, 'Picked up') : ''}${n(r.falls, 'Falls')}</div>
      ${Object.keys(all).length ? `<h3>Carried out <em>worth ${MissionSim.worth(all)}</em></h3><div class="xm-haul">${mats(all)}</div>` : ''}
      ${r.unlocks?.length || r.relics?.length ? `<h3>Found and kept</h3><div class="xm-cards">${(r.unlocks || []).map((u) => unlockCard(u)).join('')}${(r.relics || []).map((c) => relicCard(c, 'Now in Eden\'s museum')).join('')}</div>` : ''}
      ${Object.keys(r.lost || {}).length || r.lostRelics?.length ? `<h3>Left behind</h3><div class="xm-haul gone">${mats(r.lost)}</div><div class="xm-cards gone">${(r.lostRelics || []).map((c) => relicCard(c, 'Not carried out')).join('')}</div>` : ''}
      </main><div class="xm-go">${coop ? `<button class="xm-big" data-x="crew" data-first>Back to the crew</button>` : `<button class="xm-big" data-x="home" data-first>${back ? 'Back to the street' : 'Back aboard Eden'}</button><button data-x="again">Go again</button>`}<button data-x="locker">Open the locker</button>${back ? '<button data-x="eden">Go to Eden</button>' : ''}</div></div>`;
    this.show(true); audio.play(r.out ? 'ultEnd' : 'ko', { rate: r.out ? 1 : 0.6 });
    this.el.querySelector('[data-first]').focus({ preventScroll: true });
  }
  back() { this.act(this.coop ? 'crew' : 'home'); }
  act(x) {
    const A = this.app;
    if (x === 'again') { A.missions.go(this.pick); return; }
    const street = () => { const b = this.toStreet; if (b && A.mode === 'earth') { A.setMode('earth', { ...b, mode: 'walk' }); } };
    this.close();
    if (x === 'home') street(); else { if (this.toStreet && A.mode === 'earth') A.returnToEden(); if (x === 'crew') A.missions.open('missions'); if (x === 'locker') A.missions.open('locker'); }
  }
}
