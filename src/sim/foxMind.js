import { PetMind } from './petMind.js';

// WHAT EMBER WANTS. It has the run of the whole Garden: it strolls, naps, lies on the bank and watches the koi, and then, when it can
// bear it no longer, goes over into its other form and is off across the water after them. It finds the cats and has them play:
// nose to nose, then one runs and the other follows, and round again. It comes to you, and goes with you a way when you have petted it.
// It gallops when there is something to run for, or for joy (render/eden/petMoves.js).
// form: 0 its body, 1 its sky. It changes when it feels like it: for the water, for the koi's dance, for a hand on its head, for
// no reason at all; and goes back when it has had enough. Never twice in a hurry, and never into a body that would stand in water.
// Plain numbers: render/eden/pets.js draws it.
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const SHORT = { sit: [3, 7], look: [2, 4.5], watch: [4, 8], sleep: [16, 30], wash: [5, 8], play: [8.2, 8.4], stretch: [3.3, 3.3], pet: [4.5, 4.5] };
export class FoxMind extends PetMind {
  // nav: roam.js; koi(): [{ fish, y }] all there are; cats(): the minds of those it may play with; dance(): is there one on, 0 .. 1
  constructor(spots, o) { super(spots, o); Object.assign(this, { nav: o.nav, koi: o.koi || (() => []), cats: o.cats || (() => []), dance: o.dance || (() => 0), form: o.form || 0, since: 0, hold: 20, doing: null, toy: null, route: null, news: [], tired: 0, last: '' }); }
  begin(act) { const [a, b] = SHORT[act]; this.act = act; this.left = a + (b - a) * this.rnd(); this.v = 0; }
  get wet() { return !!this.nav?.isWet(this.x, this.y, this.z); }
  // over into the other form, if it may; own: it was asked to, and will stay so for a while
  turn(form = 1 - this.form, asked = false) { if (form === this.form || (!asked && this.since < this.hold)) return false; if (!form && this.wet) { this.ashore = true; return false; } this.form = form; this.since = 0; this.hold = asked ? 40 : 14 + this.rnd() * 10; this.news.push('turn'); return true; }
  pet() { this.drop(); super.pet(); this.left = 4.5; this.moved = this.rnd() < 0.6 ? 1.6 : 0; } // (and some hands go right to its heart)
  drop() { const g = this.doing; this.doing = null; this.toy = null; this.route = null; if (g?.cat) { g.cat.led = false; if (g.cat.act === 'walk' || g.cat.act === 'play') { g.cat.begin('sit'); g.cat.strayed = true; g.cat.path.length = 0; } } }
  // on its way: true when it is there
  tread(M, dt, k) {
    const R = M.route; if (!R?.length) return true; M.act = 'walk'; const to = R[0], end = R.length === 1, d = far(to, M);
    if (d < (end ? 0.14 : 0.34)) { R.shift(); if (!R.length) { M.v *= 0.5; return true; } }
    const q = R[0], px = M.x, pz = M.z; M.go(q.x, q.z, dt, end ? Math.min(k, 0.45 + d * 1.1) : k);
    // (never over an edge or into the water: along it instead)
    const w = M === this && this.form === 1, H = (x, z) => this.nav.height(x, M.y, z, w); let h = H(M.x, M.z); if (h == null && H(px, pz) != null) { const x = M.x, z = M.z; if ((h = H(x, pz)) != null) M.z = pz; else if ((h = H(px, z)) != null) M.x = px; else { M.x = px; M.z = pz; } } if (h == null) { M.stuck = (M.stuck || 0) + dt; if (M.stuck > 1.5) { M.stuck = 0; const n = this.nav.near(px, M.y, pz, M === this && this.form ? this.nav.all : this.nav.dry); if (n >= 0) { M.x = this.nav.x[n]; M.z = this.nav.z[n]; } M.route = null; return true; } } else { M.stuck = 0; M.y += (h - M.y) * (1 - Math.exp(-dt * 9)); }
    return false;
  }
  to(M, p) { M.route = this.nav.route(M, p, M === this && this.form === 1); return !!M.route; }
  face(M, p, dt) { M.yaw += wrap(Math.atan2(p.x - M.x, p.z - M.z) - M.yaw) * Math.min(1, dt * 4); }
  some(L) { return L[Math.floor(this.rnd() * L.length)]; }
  nearest(L) { let b = null, d = 1e9; for (const q of L) { const e = far(q.fish || q, this); if (e < d) { d = e; b = q; } } return b; }

  step(dt, you = null) {
    if (!this.nav) return super.step(dt, you);
    dt = Math.min(Math.max(0, dt), 0.1); this.since += dt; this.joy = Math.max(0, this.joy - dt * 0.25); this.tired = Math.max(0, this.tired - dt); this.last2 = you;
    if (this.act === 'pet') { this.v = 0; if (you) this.face(this, you, dt); if (this.moved && (this.moved -= dt) <= 0) { this.moved = 0; this.since = 99; this.turn(); } if ((this.left -= dt) > 0) return; this.begin('sit'); this.left = 1; if (this.follow > 0) this.doing = { is: 'withYou', t: 0 }; return; }
    const g = this.doing; if (g) { g.t += dt; this[g.is](g, dt, you); return; }
    if (this.act === 'walk') { if (this.tread(this, dt, this.pace || 1)) { this.route = null; this.arrive(); } return; }
    // at rest
    this.v = 0; const h = this.nav.height(this.x, this.y, this.z, this.form === 1); if (h != null) this.y += (h - this.y) * (1 - Math.exp(-dt * 6));
    if ((this.left -= dt) > 0) return;
    if (this.act === 'sleep') { this.begin('stretch'); return; }
    this.choose(you);
  }
  arrive() {
    if (this.ashore) { this.ashore = false; this.begin('sit'); this.since = Math.max(this.since, this.hold); this.turn(0); return; }
    this.begin(this.bed ? 'sleep' : this.some(['sit', 'look', 'look', 'watch', 'play', 'stretch'])); this.bed = false;
  }
  // what now?
  choose(you) {
    // a feeling: more of one the longer it has been the way it is
    if (this.since > this.hold && this.rnd() < (this.form ? 0.25 + this.since / 90 : this.since / 160)) { if (this.turn()) { this.begin('look'); return; } }
    const W = { koi: 3, tag: 3, stroll: 3, nap: this.form ? 0 : 0.8, you: you && far(you, this) > 2 && far(you, this) < 14 ? 1.6 : 0 }; if (this.dance() > 0.2) W.koi += 4; if (W[this.last]) W[this.last] *= 0.2; if (this.tired > 0) W.tag = W.koi = 0;
    for (let tries = 0; tries < 4; tries++) {
      let r = this.rnd() * Object.values(W).reduce((a, b) => a + b), is = 'stroll'; for (const k in W) if ((r -= W[k]) < 0) { is = k; break; }
      if (this['start_' + is](you)) { this.last = is; return; } W[is] = 0; W.stroll = 1;
    }
    this.begin('sit');
  }
  start_stroll() { for (let i = 0; i < 12; i++) { const n = this.some(this.nav.land), p = { x: this.nav.x[n], y: this.nav.y[n], z: this.nav.z[n] }, d = far(p, this); if (d > 4 && d < 22 && this.to(this, p)) { this.pace = this.rnd() < 0.35 ? 3 : this.rnd() < 0.5 ? 1.75 : 1; this.act = 'walk'; return true; } } return false; }
  start_nap() { const s = this.some(this.spots.filter((q) => q.acts.includes('sleep'))); if (!s || !this.to(this, { x: s.x, y: s.y, z: s.z })) return false; this.bed = true; this.pace = 1; this.act = 'walk'; return true; }
  start_you(you) { if (!you || !this.to(this, { x: you.x, y: you.y || 0, z: you.z })) return false; this.follow = 7 + this.rnd() * 8; this.doing = { is: 'withYou', t: 0 }; return true; }
  // ---- with you
  follow2(dt, you) { const d = far(you, this); if (d > 1.7) { if (!this.route || (this.re = (this.re || 0) - dt) < 0) { this.re = 0.7; if (!this.to(this, { x: you.x, y: you.y || 0, z: you.z })) return false; } this.tread(this, dt, d > 5 ? 3.3 : d > 3.5 ? 2.4 : 1.6); } else { if (this.act === 'walk') this.begin('sit'); this.route = null; this.v = 0; this.face(this, you, dt); } return true; }

  // ---- the koi. First from the bank, all eyes, with a pounce at one that comes close; then over the water after them
  start_koi() {
    const L = this.koi().filter((q) => far(q.fish, this) < 26); for (let i = 0; i < 6 && L.length; i++) {
      const q = this.some(L), n = this.nav.near(q.fish.x, q.y, q.fish.z, this.nav.dry, 4); if (n < 0) continue;
      const p = { x: this.nav.x[n], y: this.nav.y[n], z: this.nav.z[n] }; if (!this.to(this, p)) continue; this.act = 'walk'; this.doing = { is: 'bank', t: 0, stay: 6 + this.rnd() * 5 }; return true;
    } return false;
  }
  bank(g, dt) {
    if (!g.there) { if (this.tread(this, dt, 1.7)) { g.there = true; g.t = 0; this.route = null; this.begin('watch'); } return; }
    const q = this.nearest(this.koi()); this.v = 0; if (!q || far(q.fish, this) > 7) { this.drop(); this.begin('look'); return; }
    this.toy = { x: q.fish.x, y: q.y, z: q.fish.z }; this.face(this, q.fish, dt);
    if (!g.dab && g.t > 2.2 && far(q.fish, this) < 2.6) { g.dab = g.t; this.begin('play'); } if (g.dab && this.act === 'play' && g.t - g.dab > 4.1) this.begin('watch');
    if (g.dab && !g.wet && g.t - g.dab > 2.3) { g.wet = true; if (far(q.fish, this) < 1.8) { this.leapt(q); } }
    if (g.t < g.stay || this.act === 'play') return;
    if (this.form || this.turn(1)) { this.begin('look'); this.doing = { is: 'chase', t: this.since < 1 ? -2.1 : 0, stay: 13 + this.rnd() * 9 }; } else { this.drop(); this.tired = 12; this.begin('sit'); }
  }
  leapt(q) { const f = q.fish; if (!f.leap) { f.leap = { t: 0, top: 0.6 + this.rnd() * 0.4 }; f.v = Math.max(f.v, 1.7); this.news.push({ splash: [f.x, f.z] }); } }
  chase(g, dt) {
    if (g.t < 0) { this.v = 0; return; } const L = this.koi();
    if (g.t > g.stay || !L.length) { this.drop(); const n = this.nav.near(this.x, this.y, this.z, this.nav.dry, 9); this.tired = 25; if (n >= 0 && this.to(this, { x: this.nav.x[n], y: this.nav.y[n], z: this.nav.z[n] })) { this.act = 'walk'; this.pace = 1.4; this.ashore = true; } else this.start_stroll(); return; }
    if (!g.of || g.t > g.till) { const N = L.filter((q) => q !== g.was && far(q.fish, this) < 7); g.of = N.length ? (this.rnd() < 0.6 ? this.nearest(N) : this.some(N)) : this.nearest(L); g.till = g.t + 3.2; g.re = 0; }
    const f = g.of.fish, d = far(f, this); this.toy = { x: f.x, y: g.of.y, z: f.z };
    if ((g.re -= dt) <= 0) { g.re = 0.35; if (!this.to(this, { x: f.x, y: g.of.y, z: f.z })) { g.of = null; return; } }
    if (d < 0.7) { this.leapt(g.of); g.was = g.of; g.of = null; g.got = (g.got || 0) + 1; }
    if (this.tread(this, dt, d > 1.6 ? 3.5 : 2.5)) this.act = 'walk';
  }

  // ---- the cats
  start_tag() {
    const L = this.cats().filter((c) => !c.led && !c.hop && c.act !== 'sleep' && c.act !== 'pet' && c.act !== 'weave' && !c.legs && far(c, this) < 24 && this.nav.near(c.x, c.y, c.z, this.nav.dry, 0.8) >= 0); if (!L.length) return false;
    const cat = this.nearest(L); if (!this.to(this, cat)) return false; this.act = 'walk'; this.doing = { is: 'tag', t: 0, cat, at: 'come', rounds: 2 + Math.floor(this.rnd() * 3) }; return true;
  }
  tag(g, dt) {
    const c = g.cat, d = far(c, this); if (c.act === 'pet' || c.hop || g.t > 70 || (g.at === 'come' && c.act === 'sleep')) { this.drop(); this.begin('sit'); return; }
    if (g.at === 'come') { if ((g.re = (g.re || 0) - dt) < 0) { g.re = 0.8; if (!this.to(this, c)) { this.drop(); this.begin('sit'); return; } } this.tread(this, dt, d > 2.5 ? 2 : 1.2); if (d < 0.95) { g.at = 'meet'; g.s = 0; c.led = true; c.path.length = 0; c.follow = 0; c.route = this.route = null; this.begin('look'); c.begin('sit'); } return; }
    this.toy = { x: c.x, y: c.y + 0.35, z: c.z }; g.s += dt;
    if (g.at === 'meet') { this.v = c.v = 0; this.face(this, c, dt); this.face(c, this, dt); if (g.s > 1.4 && this.act !== 'play') { this.begin('play'); c.begin('play'); this.news.push('chirp'); } if (g.s > 5.4) { g.at = 'run'; g.s = 0; g.it = this.rnd() < 0.5 ? this : c; } return; }
    // one runs, the other after it
    const a = g.it, b = a === this ? c : this;
    if (!a.route?.length) { let ok = false; for (let i = 0; i < 60 && !ok; i++) { const n = this.some(this.nav.land), p = { x: this.nav.x[n], y: this.nav.y[n], z: this.nav.z[n] }; const e = far(p, a); if (e > 4 && e < 13 && Math.abs(p.y - a.y) < 0.5 && far(p, b) > e * 0.75) { a.route = this.nav.route(a, p); ok = !!a.route && a.route.length < 9; if (!ok) a.route = null; } } if (!ok) { this.end(g); return; } }
    const there = this.tread(a, dt, a === this ? 3.1 : 3.5); if ((g.rb = (g.rb || 0) - dt) < 0) { g.rb = 0.4; b.route = this.nav.route(b, a); }
    if (d > 0.8 && g.s > 0.7) this.tread(b, dt, b === this ? 3.2 : 3.6); else { b.v *= 0.9; }
    if (there || (d < 0.7 && g.s > 2.6) || g.s > 8) { a.route = b.route = null; if (--g.rounds <= 0) this.end(g); else { g.it = b; g.at = 'meet'; g.s = 1.3 - this.rnd() * 0.5; a.begin('look'); b.begin('look'); } }
  }
  end(g) { const c = g.cat; this.drop(); c.led = false; c.route = null; c.begin('sit'); c.strayed = true; this.tired = 20; this.begin('sit'); }
}
// (kept apart from the timer of the same name that every pet has: how long it means to go with you)
FoxMind.prototype.withYou = function (g, dt, you) { this.follow -= dt; if (this.follow <= 0 || !you || !this.follow2(dt, you)) { this.follow = 0; this.drop(); this.begin('sit'); } };
