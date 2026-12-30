// THE TRAINING SIM'S OWN READOUT: where you are, and what your blows are worth. The buttons under your thumbs, the weapon and the
// arts are the street's (hud.js setSim), so what is learnt here is played the same way in the cities.

const REST = 3;        // s without a blow: that round of practice is over, and the next starts from nothing
const KEEP = 6;        // s its numbers stay up after the last one

// A round of practice: hit(dmg, now) · struck() · read(now) → { on, total, hits, dps, best } (now in s)
export class Practice {
  constructor() { this.total = 0; this.hits = 0; this.t0 = 0; this.t1 = -1e9; this.best = 0; }
  hit(dmg, now) {
    if (now - this.t1 > REST) { this.total = 0; this.hits = 0; this.t0 = now; }
    this.total += dmg; this.hits++; this.t1 = now;
    const d = this.dps(); if (this.hits > 2 && d > this.best) this.best = d;
  }
  struck() { this.t1 = Math.min(this.t1, this.t1 - REST); }
  // (over a second at least: one heavy blow is not a thousand a second)
  dps() { return this.total / Math.max(1, this.t1 - this.t0); }
  read(now) { return { on: this.hits > 0 && now - this.t1 < KEEP, total: Math.round(this.total), hits: this.hits, dps: Math.round(this.dps()), best: Math.round(this.best) }; }
}

export class SimHud {
  constructor(parent) {
    const el = (this.el = document.createElement('div')); el.className = 'sim-hud';
    el.innerHTML = '<div class="sim-name"><small></small><b></b></div><div class="sim-num"><span><b></b>DAMAGE</span><span><b></b>PER SEC</span><span><b></b>HITS</span><span><b></b>BEST</span></div>';
    parent.appendChild(el);
    this.$where = el.querySelector('.sim-name small'); this.$place = el.querySelector('.sim-name b');
    this.$num = el.querySelector('.sim-num'); this.$n = [...this.$num.querySelectorAll('b')];
    this.practice = new Practice(); this.last = {};
  }
  set(k, v, fn) { if (this.last[k] !== v) { this.last[k] = v; fn(v); } }
  update(where, place) {
    this.set('w', where, (v) => { this.$where.textContent = v; }); this.set('p', place, (v) => { this.$place.textContent = v; });
    const R = this.practice.read(performance.now() / 1000);
    this.set('on', R.on, (v) => this.$num.classList.toggle('on', v));
    if (R.on) [R.total, R.dps, R.hits, R.best].forEach((n, i) => this.set('n' + i, n, (v) => { this.$n[i].textContent = v; }));
  }
}
