import { VEH_NAME } from '../data/vehicles.js';
import { lapTime } from '../sim/lap.js';
import { audio } from '../audio/audio.js';

// THE PROVING GROUND'S READOUT: how fast, the lap, and what this one can do; and on a phone its own pedals.
export class TrackHud {
  constructor(parent, act) {
    const el = (this.el = document.createElement('div')); el.className = 'trk'; el.hidden = true;
    el.innerHTML = `<div class="trk-top"><div class="trk-name"><small>PROVING GROUND</small><b></b></div><div class="trk-lap"><b>0:00.00</b><small></small></div></div>
      <div class="trk-btns"><button data-t="next">CHANGE</button><button data-t="reset">RESET</button><button data-t="out">HANGAR</button></div>
      <div class="trk-speed"><b>0</b><small>KM/H</small><div class="trk-facts"><span>0–100<b>–</b></span><span>100–0<b>–</b></span><span>TOP<b>–</b></span></div></div>
      <div class="trk-pads"><button data-h="mine">BRAKE</button><button data-h="up">DRIFT</button><button data-h="boost">BOOST</button></div>
      <div class="trk-big" hidden></div><div class="trk-help">W A S D drive · Space handbrake · Shift boost · R back to the line · drag to look</div>`;
    parent.appendChild(el);
    this.q = (s) => el.querySelector(s); this.$f = [...el.querySelectorAll('.trk-facts b')]; this.was = {};
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (b) { audio.start(); act[b.dataset.t](); } });
    addEventListener('keydown', (e) => { if (!el.hidden && e.code === 'KeyR' && !e.repeat && !e.target.closest?.('input,textarea')) act.reset(); });
    this.bound = false;
  }
  show(type) { this.el.hidden = false; this.boat = null; this.q('.trk-name b').textContent = VEH_NAME[type] || type; const board = type === 'skateboard'; this.q('[data-h=up]').textContent = board ? 'OLLIE' : 'DRIFT'; this.q('[data-h=boost]').textContent = board ? 'SPRINT' : 'BOOST'; }
  hide() { this.el.hidden = true; }
  bind(input) { if (this.bound) return; this.bound = true; this.el.querySelectorAll('[data-h]').forEach((b) => input.bindHold(b, b.dataset.h)); }
  set(k, el, v) { if (this.was[k] !== v) { this.was[k] = v; el.textContent = v; } }
  flash(lap) { const b = this.q('.trk-big'); b.innerHTML = `<b>${lapTime(lap.last)}</b><small>${lap.record ? 'BEST LAP YET' : `best ${lapTime(lap.best)}`}</small>`; b.hidden = false; b.classList.toggle('rec', !!lap.record); clearTimeout(this.t); this.t = setTimeout(() => { b.hidden = true; }, 3200); audio.blip(true); }
  update(c, lap) {
    this.set('v', this.q('.trk-speed > b'), String(Math.round(Math.abs(c.speed) * 3.6)));
    this.set('l', this.q('.trk-lap b'), c.spec.boat ? 'LAGOON' : lap.on ? lapTime(lap.t) : 'OUT LAP'); this.set('b', this.q('.trk-lap small'), c.spec.boat ? 'round the buoys' : lap.best == null ? (lap.on ? 'first lap' : 'cross the line to start') : `best ${lapTime(lap.best)}`);
    this.set('a', this.$f[0], lap.to100 == null ? '–' : `${lap.to100.toFixed(1)} s`); this.set('s', this.$f[1], lap.stop == null ? '–' : `${lap.stop.toFixed(0)} m`); this.set('t', this.$f[2], lap.top < 1 ? '–' : `${Math.round(lap.top * 3.6)}`);
  }
}
