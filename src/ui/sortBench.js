import { FULL, Sorting, SORT_RD, coloursAt, fits, pure, run, top } from '../sim/colourSort.js';
import { eden } from '../sim/eden.js';
import { audio } from '../audio/audio.js';
import { reduced } from './motion.js';
import './sortBench.css';

// THE SORTING BENCH, as you play it (the puzzle itself: sim/colourSort.js). Tap a flask and it lifts, tap another and it
// pours. Each flask is a button; what you see is one canvas over them. The liquids behave: what is in a flask stays level
// however it is held, keeps its volume, and runs out just when it reaches the lip, so a full flask pours at a small tilt and
// the last drop needs it on its side.
//
//   new SortBench(); .mount(box): puts it there, if it isn't there yet

const INKS = [['red', '#ee3348'], ['blue', '#2f6bff'], ['yellow', '#ffd83a'], ['green', '#35b85c'], ['pink', '#ff9ccb'], ['cyan', '#3fe0f2'], ['orange', '#ff8428'], ['violet', '#8d4dff'], ['cream', '#f3efdf'], ['brown', '#8c5a36']];
const MARKS = ['●', '▲', '■', '◆', '★', '✚', '▼', '☾', '○', '✖'];
const GO = 0.3, FALL = 0.1, LAYER = 0.24, LIFT = 0.34; // seconds to the other flask, for the stream to arrive, for a layer to run over; how far a flask in hand lifts
const ease = (k) => k * k * (3 - 2 * k), mix = (a, b, k) => a + (b - a) * k, sat = (k) => Math.max(0, Math.min(1, k));

// ---------------- the flask, one wide and TALL high, its foot at 0,0, y up. IN: the room inside it
const TALL = 3.5, IN = [[-0.44, TALL]], TILT = 1.5;
for (let i = 0; i <= 14; i++) { const a = Math.PI + (i / 14) * Math.PI; IN.push([Math.cos(a) * 0.44, 0.5 + Math.sin(a) * 0.44]); }
IN.push([0.44, TALL]);
const area = (P) => { let s = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; s += p[0] * q[1] - q[0] * p[1]; } return Math.abs(s) / 2; };
// the part of P under a height, where up is [x, y] (or over it: side -1)
function cut(P, [x, y], h, side = 1) {
  const out = [];
  for (let i = 0; i < P.length; i++) {
    const p = P[i], q = P[(i + 1) % P.length], a = (h - p[0] * x - p[1] * y) * side, b = (h - q[0] * x - q[1] * y) * side;
    if (a >= 0) out.push(p); if (a >= 0 !== b >= 0) { const k = a / (a - b); out.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]); }
  }
  return out;
}
// how high so much stands
function levelOf(up, want) {
  const H = IN.map((p) => p[0] * up[0] + p[1] * up[1]); let lo = Math.min(...H), hi = Math.max(...H);
  for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (area(cut(IN, up, m)) < want) lo = m; else hi = m; } return (lo + hi) / 2;
}
const UNIT = area(cut(IN, [0, 1], TALL * 0.84)) / FULL;
// how far over a flask with v layers in it leans when it starts to run out
function leanOf(v) {
  let lo = 0, hi = TILT;
  for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2, up = [-Math.sin(m), Math.cos(m)]; if (area(cut(IN, up, 0.44 * up[0] + TALL * up[1])) > v * UNIT) lo = m; else hi = m; } return (lo + hi) / 2;
}
// [{ c, v }] from the bottom up, neighbours of one colour as one
const layers = (t) => { const out = []; for (const c of t) { if (out.length && out[out.length - 1].c === c) out[out.length - 1].v++; else out.push({ c, v: 1 }); } return out; };

export class SortBench {
  constructor() {
    this.S = new Sorting(eden.s.sort); this.marks = !!eden.s.sort?.marks; this.sel = -1; this.to = -1; this.jobs = []; this.taps = []; this.bits = []; this.W = 0;
    const el = (this.el = document.createElement('div')); el.className = 'sb';
    el.innerHTML = `<small class="evp-kick">RESEARCH LAB · SORTING BENCH</small><h3></h3><div class="evp-sub">Tap a flask, then the one to pour it into. Every colour to a flask of its own. Take all the time you like.</div>
      <div class="sb-table"><div class="sb-flasks"></div><canvas aria-hidden="true"></canvas></div><p class="sb-say" role="status"></p>
      <div class="sb-tools">${[['undo', '↶', 'UNDO'], ['hint', '✦', 'HINT'], ['spare', '+', 'FLASK'], ['again', '↻', 'RESTART'], ['marks', '◆', 'SHAPES']].map(([a, i, n]) => `<button type="button" data-s="${a}"><i>${i}</i>${n}</button>`).join('')}</div>
      <button type="button" class="evp-btn sb-next" data-s="next">NEXT LEVEL</button>`;
    const q = (s) => el.querySelector(s); this.$h = q('h3'); this.$table = q('.sb-table'); this.$flasks = q('.sb-flasks'); this.$say = q('.sb-say'); this.$tools = q('.sb-tools'); this.$next = q('.sb-next'); this.cv = q('canvas'); this.g = this.cv.getContext('2d');
    el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.s) this.tool(b.dataset.s); else if (b.dataset.i) this.tap(+b.dataset.i); });
    el.addEventListener('keydown', (e) => { if (e.code === 'Space' || e.code === 'Enter') e.stopPropagation(); }); // (the ship listens for these too)
    new ResizeObserver(() => this.layout()).observe(el); addEventListener('resize', () => this.layout());
    this.fresh();
  }
  mount(box) { if (this.el.parentNode !== box) box.replaceChildren(this.el); }
  keep() { eden.s.sort = { ...this.S.save(), marks: this.marks }; eden.save(); }

  // ---------------- playing
  // everything as the puzzle has it, at once
  fresh() {
    this.jobs = []; this.taps = []; this.sel = this.to = -1;
    this.F = this.S.T.map((t, i) => ({ lay: layers(t), s: 0, sv: 0, lift: 0, cork: pure(t) ? 1 : 0, x: this.F?.[i]?.x || 0, y: this.F?.[i]?.y || 0 }));
    if (this.$flasks.children.length !== this.F.length) { this.$flasks.innerHTML = this.F.map((_, i) => `<button type="button" data-i="${i}"></button>`).join(''); this.layout(); }
    this.say(''); this.sync(); this.wake();
  }
  say(t) { this.$say.textContent = t; }
  sync() {
    const S = this.S, over = S.done && !this.jobs.length;
    this.$h.textContent = `Level ${S.level}`; this.$tools.hidden = over; this.$next.hidden = !over;
    const set = (a, off) => { this.$tools.querySelector(`[data-s=${a}]`).disabled = off; }; set('undo', !S.past.length); set('again', !S.past.length && !S.spared); set('spare', S.spared);
    this.$tools.querySelector('[data-s=marks]').setAttribute('aria-pressed', this.marks);
    [...this.$flasks.children].forEach((b, i) => {
      const t = S.T[i], what = t.length ? layers(t).reverse().map((l) => `${l.v} ${INKS[l.c][0]}`).join(', ') : 'empty';
      b.setAttribute('aria-label', `Flask ${i + 1}: ${pure(t) ? `finished, ${INKS[t[0]][0]}` : t.length ? `from the top, ${what}` : what}`); b.setAttribute('aria-pressed', i === this.sel); b.classList.toggle('to', i === this.to);
    });
  }
  busy(i) { return this.jobs.some((j) => j.a === i || j.b === i); }
  // (a tap on a flask still pouring waits its turn, so you can play on as fast as you like)
  tap(i) { if (this.S.done) return; this.taps.push(i); this.take(); }
  take() { while (this.taps.length && !this.busy(this.taps[0])) this.touch(this.taps.shift()); }
  touch(i) {
    const S = this.S, a = this.sel, t = S.T[i]; if (!t) return; this.to = -1; this.say('');
    if (a >= 0 && a !== i && fits(S.T, a, i)) this.pour(a, i);
    else if (a === i || !t.length || pure(t)) { if (a >= 0) this.F[a].sv += 1.2; if (a >= 0 && a !== i) this.F[i].sv += 1.6; this.sel = -1; }
    else { this.sel = i; this.F[i].sv += 1.4; audio.garden.plop(0.3); }
    this.sync(); this.wake();
  }
  pour(a, b) {
    const S = this.S, A = this.F[a], B = this.F[b], c = top(S.T[a]), had = run(S.T[a]), all = S.T[a].length, n = S.pour(a, b); this.sel = -1;
    const onto = B.lay[B.lay.length - 1]; if (!onto) B.lay.push({ c, v: 0 });
    // (to the side with more room for a flask lying down)
    const mid = this.$table.clientWidth / 2, side = Math.abs(B.x - mid) < 2 ? (A.x <= B.x ? 1 : -1) : B.x > mid ? 1 : -1;
    this.jobs.push({ a, b, c, n, had, all, was: onto ? onto.v : 0, side, t: 0, lift: A.lift, run: n * LAYER, from: S.T[b].length - n, heard: false });
    if (S.done) { S.past = []; eden.s.rd += SORT_RD; eden.s.sort = { ...S.save(), marks: this.marks }; eden.changed('sort'); } else this.keep();
  }
  landed(j) {
    const S = this.S, A = this.F[j.a], B = this.F[j.b]; A.lay = layers(S.T[j.a]); B.lay = layers(S.T[j.b]); A.lift = 0; A.sv += 2 * j.side;
    if (pure(S.T[j.b])) { audio.garden.glass(j.c); this.burst(B, j.c, 14); }
    if (S.done && !this.jobs.length) { this.F.forEach((f, i) => { if (S.T[i].length) this.burst(f, S.T[i][0], 10); }); audio.chime('next'); this.say(`All sorted · +${SORT_RD} RD`); }
    else if (S.stuck && !this.jobs.length) this.say(S.spared ? 'Nothing more to pour. Undo a little, or start again.' : 'Nothing more to pour. Undo a little, or take another flask.');
    this.sync(); if (S.done && !this.jobs.length && this.$flasks.contains(document.activeElement)) this.$next.focus({ preventScroll: true });
  }
  tool(a) {
    const S = this.S;
    if (a === 'marks') { this.marks = !this.marks; this.keep(); this.sync(); this.wake(); return; }
    if (a !== 'next' && S.done) return;
    if (a === 'next') { if (!S.done) return; S.next(); }
    else if (a === 'undo') { if (!S.undo()) return; }
    else if (a === 'again') S.restart();
    else if (a === 'spare') { if (!S.spare()) return; }
    this.fresh(); audio.garden.plop(0.5);
    if (a === 'hint') {
      const h = S.hint(); if (h) { [this.sel, this.to] = h; this.say('Pour the lifted flask into the lit one.'); } else this.say(S.spared ? 'No way on from here. Undo a little, or start again.' : 'No way on from here. Undo a little, or take another flask.');
      this.sync(); this.wake();
    } else { for (const f of this.F) f.sv = (Math.random() - 0.5) * 2; this.keep(); }
  }
  burst(f, c, n) { if (!reduced()) for (let i = 0; i < n; i++) this.bits.push({ x: f.x + (Math.random() - 0.5) * this.W, y: f.y - TALL * this.W * (0.7 + Math.random() * 0.4), vx: (Math.random() - 0.5) * 50, vy: -20 - Math.random() * 60, t: 0, len: 0.8 + Math.random() * 0.8, c, r: 1 + Math.random() * 2 }); }

  // ---------------- where they stand: as big as the room allows, in as many rows as that takes
  layout() {
    const w = this.$table.clientWidth, n = this.F?.length; if (!w || !n) return;
    const h = Math.max(170, Math.min(520, innerHeight - 330)); let best = null;
    for (let rows = 1; rows <= 4; rows++) { const cols = Math.ceil(n / rows), W = Math.min(50, w / (cols * 1.5), h / (rows * 4.7)); if (!best || W > best.W + 0.5) best = { W, rows, cols }; }
    const { W, rows } = best, tall = W * 4.7, kids = this.$flasks.children; this.W = W; let i = 0;
    for (let r = 0; r < rows; r++) {
      const m = Math.ceil((n - i) / (rows - r)), pitch = Math.min(W * 1.9, w / m);
      for (let k = 0; k < m; k++, i++) { const f = this.F[i]; f.x = w / 2 + (k - (m - 1) / 2) * pitch; f.y = (r + 1) * tall - W * 0.1; kids[i].style.cssText = `left:${f.x - pitch / 2}px;top:${f.y - W * 4.1}px;width:${pitch}px;height:${W * 4.3}px`; }
    }
    const H = rows * tall + W * 0.2, d = Math.min(2, devicePixelRatio || 1), up = (this.up = W * 0.9), by = 16; this.by = by; this.$table.style.height = `${H}px`; this.d = d;
    this.cv.width = (w + by * 2) * d; this.cv.height = (H + up) * d; this.cv.style.cssText = `left:${-by}px;top:${-up}px;width:${w + by * 2}px;height:${H + up}px`; this.wake();
  }

  // ---------------- drawing, only while something moves
  wake() { if (this.raf) return; this.last = performance.now(); this.raf = requestAnimationFrame((t) => this.frame(t)); }
  frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000)); this.last = now; this.raf = 0; const more = this.step(dt); this.draw();
    if (more) this.raf = requestAnimationFrame((t) => this.frame(t));
  }
  step(dt) {
    const calm = reduced(); let more = false;
    for (const j of [...this.jobs]) {
      j.t += dt * (calm ? 3 : 1); const A = this.F[j.a], B = this.F[j.b], k = sat((j.t - GO - FALL) / j.run), out = j.n * sat((j.t - GO) / j.run); // (it leaves the one a moment before it reaches the other)
      if (!j.heard && j.t > GO) { j.heard = true; audio.garden.fill(j.from / FULL, (j.from + j.n) / FULL, j.run); }
      A.lay[A.lay.length - 1].v = j.had - out; B.lay[B.lay.length - 1].v = j.was + j.n * k; if (k > 0 && k < 1 && !calm) B.sv += (Math.random() - 0.5) * dt * 26;
      j.left = j.all - out; if (j.t >= GO * 2 + FALL + j.run) { this.jobs.splice(this.jobs.indexOf(j), 1); this.landed(j); }
    }
    this.take();
    this.F.forEach((f, i) => {
      if (calm) f.s = f.sv = 0; for (let q = 0; q < 2; q++) { f.sv += (-230 * f.s - 5 * f.sv) * (dt / 2); f.s += f.sv * (dt / 2); } f.s = Math.max(-0.3, Math.min(0.3, f.s)); // (it slops to and fro)
      const up = i === this.sel ? LIFT : 0, cork = pure(this.S.T[i]) && !this.busy(i) ? 1 : 0; f.lift = Math.abs(up - f.lift) < 0.003 ? up : mix(f.lift, up, 1 - Math.exp(-dt * 18)); f.cork = cork ? Math.min(1, f.cork + dt * 3.5) : 0;
      if (Math.abs(f.s) < 0.002 && Math.abs(f.sv) < 0.03) f.s = f.sv = 0; else more = true; if (f.lift !== up || f.cork !== cork) more = true;
    });
    for (const b of this.bits) { b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= 1 - dt; } this.bits = this.bits.filter((b) => b.t < b.len);
    return more || this.jobs.length > 0 || this.bits.length > 0;
  }
  // how the flask that pours is held: its lip (the corner it pours over) and its lean
  held(j) {
    const A = this.F[j.a], B = this.F[j.b], W = this.W, s = j.side, rest = [A.x + s * 0.44 * W, A.y - (TALL + j.lift) * W], over = [B.x, B.y - (TALL + 0.5) * W], on = GO + FALL + j.run;
    const k = j.t < GO ? ease(j.t / GO) : j.t > on ? 1 - ease(sat((j.t - on) / GO)) : 1, back = j.t > on, lean = leanOf(Math.max(0.02, j.t < GO ? j.all : j.left)), y = mix(back ? A.y - TALL * W : rest[1], over[1], k);
    return { x: mix(rest[0], over[0], k), y, lean: lean * k * s };
  }
  draw() {
    const { g, d, W } = this; if (!W) return;
    g.setTransform(d, 0, 0, d, this.by * d, this.up * d); g.clearRect(-this.by, -this.up, this.cv.width, this.cv.height);
    const away = new Map(this.jobs.map((j) => [j.a, j]));
    this.F.forEach((f, i) => { if (away.has(i)) return; this.shadow(f); g.save(); g.translate(f.x, f.y - f.lift * W); g.scale(W, -W); this.flask(f, 0); g.restore(); });
    for (const j of this.jobs) {
      const A = this.F[j.a], B = this.F[j.b], p = this.held(j), t = j.t - GO;
      if (t > 0 && t < j.run + FALL) { // the stream: its head falls, then its tail
        let v = 0; for (const l of B.lay) v += l.v; const y1 = B.y - (v > 0.02 ? levelOf([0, 1], v * UNIT) : 0.08) * W, h = y1 - p.y, a = p.y + h * sat((t - j.run) / FALL) ** 2, b = p.y + h * sat(t / FALL) ** 2, w = W * 0.13;
        g.fillStyle = INKS[j.c][1]; g.beginPath(); g.roundRect(p.x - w / 2, a - w * 0.3, w, Math.max(w * 0.3, b - a + w * 0.3), w / 2); g.fill(); g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(p.x - w * 0.22, a, w * 0.2, Math.max(0, b - a - 2));
      }
      g.save(); g.translate(p.x, p.y); g.rotate(p.lean); g.translate(-j.side * 0.44 * W, TALL * W); g.scale(W, -W); this.flask(A, p.lean); g.restore();
    }
    for (const b of this.bits) { const k = 1 - b.t / b.len; g.globalAlpha = k; g.fillStyle = INKS[b.c][1]; g.beginPath(); g.arc(b.x, b.y, b.r * (0.5 + k), 0, 7); g.fill(); } g.globalAlpha = 1;
  }
  shadow(f) { const { g, W } = this; g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(f.x, f.y + W * 0.02, W * (0.42 - f.lift * 0.3), W * 0.07, 0, 0, 7); g.fill(); }
  // one flask in its own measure (see IN), leaning so far
  flask(f, lean) {
    const g = this.g, a = lean + f.s, up = [-Math.sin(a), Math.cos(a)], trace = (P) => { g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); };
    trace(IN); g.fillStyle = 'rgba(150,215,255,0.07)'; g.fill();
    let sum = 0, low = -9, last = null;
    for (const l of f.lay) {
      if (l.v < 0.004) continue; sum += l.v; const h = levelOf(up, sum * UNIT), P = cut(cut(IN, up, h), up, low - 0.012, -1); // (a hair's overlap, so no seam shows)
      if (P.length > 2) { trace(P); g.fillStyle = INKS[l.c][1]; g.fill(); } low = h; last = P;
    }
    if (last?.length > 2) { const P = cut(last, up, low - 0.07, -1); if (P.length > 2) { trace(P); g.fillStyle = 'rgba(255,255,255,0.38)'; g.fill(); } }
    if (this.marks && Math.abs(lean) < 0.05) {
      g.save(); g.scale(1, -1); g.font = '0.36px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; let n = 0;
      for (const l of f.lay) for (let i = 0; i < Math.round(l.v); i++, n++) { g.fillStyle = ['red', 'blue', 'violet', 'brown', 'green'].includes(INKS[l.c][0]) ? 'rgba(255,255,255,0.9)' : 'rgba(10,16,26,0.75)'; g.fillText(MARKS[l.c] + '\uFE0E', 0, -levelOf([0, 1], (n + 0.5) * UNIT)); }
      g.restore();
    }
    // the glass: darker to its edges, a long light down one side, a lip
    const sh = (this.sheen ||= (() => { const q = g.createLinearGradient(-0.45, 0, 0.45, 0); [[0, 'rgba(4,10,24,0.34)'], [0.2, 'rgba(4,10,24,0)'], [0.72, 'rgba(4,10,24,0)'], [1, 'rgba(4,10,24,0.38)']].forEach(([k, c]) => q.addColorStop(k, c)); return q; })());
    trace(IN); g.fillStyle = sh; g.fill(); g.lineWidth = 0.06; g.lineJoin = 'round'; g.strokeStyle = 'rgba(205,238,255,0.72)'; g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.3)'; g.beginPath(); g.roundRect(-0.31, 0.5, 0.09, TALL - 0.85, 0.045); g.fill();
    g.fillStyle = 'rgba(222,244,255,0.92)'; g.beginPath(); g.roundRect(-0.53, TALL - 0.05, 1.06, 0.12, 0.06); g.fill();
    if (f.cork) { const y = TALL + 0.07 + (1 - ease(f.cork)) * 0.7; g.globalAlpha = f.cork; g.fillStyle = '#d9b25c'; g.beginPath(); g.roundRect(-0.36, y - 0.2, 0.72, 0.42, 0.08); g.fill(); g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(-0.28, y - 0.1, 0.1, 0.24); g.globalAlpha = 1; }
  }
}
export const sortText = () => { const q = eden.s.sort; return `Sorting bench · level ${q?.level || 1}, ${coloursAt(q?.level || 1)} colours`; };
