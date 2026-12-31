// WHO A NEW PLAYER IS: asked once, on the way from the start menu into the game. One of their own from the character creator,
// or somebody from the wardrobe. Nobody who has played before, or picked before, is asked.
//
//   firstPick.open({ play, make, back })   play(id): the pick is kept; (a promise is waited for)   make(): to the creator   back(): none of it (left out: no way back)
//
// It pulls in nothing heavy: it can be asked while the game is still coming down.
import { CHARACTERS, picOf, decided } from '../render/chars/roster.js';
import './firstPick.css';

const CHAR_KEY = 'openspace_char2', LOOKS = ['neon', 'phantom', 'punk', 'hazard', 'jade'];
class FirstPick {
  active = false;
  open({ play, make, back }) {
    if (this.active) return;
    this.active = true; this.play = play; this.make = make; this.back = back; this.id = null; this.busy = false;
    const el = (this.el = document.createElement('div')), folk = CHARACTERS.filter((c) => !c.made);
    el.className = 'fp'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Choose your character');
    el.innerHTML = `<header><h2>Who will you be?</h2><p>You can change this whenever you like, in the wardrobe aboard Eden.</p></header>
      <button class="fp-make"><span class="fp-folk" style="padding:0;display:flex">${LOOKS.map((n) => `<img src="/characters/creator/tiles/look-${n}.webp" alt="">`).join('')}</span><span><b>Make your own</b><small>Face, hair, clothes and gear</small></span></button>
      <div class="fp-who" role="radiogroup" aria-label="Or play as">${folk.map((c) => `<button role="radio" aria-checked="false" data-id="${c.id}"><img src="${picOf(c.thumb)}" alt=""><b>${c.name}</b></button>`).join('')}</div>
      <footer>${back ? '<button class="fp-back">Back</button>' : ''}<p role="status"></p><button class="fp-go" disabled>Choose somebody</button></footer>`;
    document.body.appendChild(el);
    el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) this.press(b); });
    // (the menu and the game read the same keys: they hear none of them)
    this.keys = (e) => { e.stopImmediatePropagation(); if (e.type === 'keydown') this.key(e); };
    for (const t of ['keydown', 'keyup', 'keypress']) addEventListener(t, this.keys, true);
    this.was = this.pressed(); this.pad();
    this.at(el.querySelector('.fp-make'), false);
  }

  press(b) {
    if (this.busy) return;
    if (b.dataset.id) return this.pick(b);
    if (b.classList.contains('fp-back')) return this.leave();
    if (b.classList.contains('fp-make')) { const go = this.make; this.shut(); go(); return; }
    if (this.id) this.go();
  }
  pick(b) {
    const c = CHARACTERS.find((x) => x.id === b.dataset.id), go = this.el.querySelector('.fp-go');
    this.id = c.id; this.at(b, false);
    for (const x of this.el.querySelectorAll('[role=radio]')) x.setAttribute('aria-checked', x === b);
    this.el.querySelector('footer p').textContent = c.blurb; go.disabled = false; go.textContent = `Play as ${c.name}`;
  }
  async go() {
    const id = this.id, play = this.play; decided(); this.busy = true; this.el.classList.add('busy');
    try { localStorage.setItem(CHAR_KEY, id); } catch { /* (not kept, then) */ }
    try { await play(id); } finally { this.shut(); }
  }
  leave() { if (!this.back || this.busy) return; const go = this.back; this.shut(); go(); }
  shut() {
    if (!this.active) return;
    this.active = false; cancelAnimationFrame(this.raf); this.el.remove(); this.el = null;
    for (const t of ['keydown', 'keyup', 'keypress']) removeEventListener(t, this.keys, true);
  }

  // ---------------- keys and the pad: the nearest button that way; Enter on somebody picks them, and once more plays them
  at(b, see = true) { this.el.querySelector('.at')?.classList.remove('at'); this.cur = b; b.classList.toggle('at', see); if (see) b.scrollIntoView({ block: 'nearest' }); b.focus({ preventScroll: true }); }
  all() { return [...this.el.querySelectorAll('button:not(:disabled)')]; }
  enter() { const b = this.cur; if (b.dataset.id && b.dataset.id === this.id) this.go(); else this.press(b); }
  move(dx, dy) {
    const a = this.cur.getBoundingClientRect(), cx = (q) => q.left + q.width / 2, cy = (q) => q.top + q.height / 2; let best = null, bs = 1e9;
    for (const b of this.all()) {
      if (b === this.cur) continue;
      const q = b.getBoundingClientRect(), far = dx ? (cx(q) - cx(a)) * dx : (cy(q) - cy(a)) * dy;
      // (how far off to the side: nothing, where the two overlap)
      const off = dx ? Math.max(0, q.top - a.bottom, a.top - q.bottom) : Math.max(0, q.left - a.right, a.left - q.right), mid = dx ? Math.abs(cy(q) - cy(a)) : Math.abs(cx(q) - cx(a));
      const s = far + off * 4 + mid * 0.2; if (far > 4 && s < bs) { bs = s; best = b; }
    }
    if (best) this.at(best);
  }
  key(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.code, d = { ArrowDown: [0, 1], KeyS: [0, 1], ArrowUp: [0, -1], KeyW: [0, -1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] }[k];
    if (this.busy) { /* (they are on their way) */ } else if (d) this.move(...d);
    else if (k === 'Tab') { const l = this.all(), i = l.indexOf(this.cur); this.at(l[(i + (e.shiftKey ? -1 : 1) + l.length) % l.length]); }
    else if (k === 'Enter' || k === 'NumpadEnter' || k === 'Space') { if (!e.repeat) this.enter(); }
    else if (k === 'Escape') this.leave();
    else return;
    e.preventDefault();
  }
  pressed() {
    const p = [...(navigator.getGamepads?.() || [])].find((g) => g?.connected); if (!p) return '';
    const d = (i) => !!p.buttons[i]?.pressed, x = p.axes[0] || 0, y = p.axes[1] || 0;
    return d(0) || d(9) ? 'a' : d(1) ? 'b' : d(12) || y < -0.6 ? 'u' : d(13) || y > 0.6 ? 'd' : d(14) || x < -0.6 ? 'l' : d(15) || x > 0.6 ? 'r' : '';
  }
  pad() {
    this.raf = requestAnimationFrame(() => this.pad());
    const now = this.pressed(); if (now === this.was) return; this.was = now;
    if (this.busy || !now) return;
    if (now === 'a') this.enter(); else if (now === 'b') this.leave(); else this.move(...{ u: [0, -1], d: [0, 1], l: [-1, 0], r: [1, 0] }[now]);
  }
}
export const firstPick = new FirstPick();
