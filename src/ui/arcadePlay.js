// PLAYING A CABINET: the game itself (data/arcades.js), over the whole screen, and nothing else but a small tab at the side to
// leave by. The rest of the game stands still behind it (main.js), so the machine is the cabinet's alone. The frame is shut in:
// what runs in it may neither open windows or tabs nor take this one away from here (sandbox: no popups, no top navigation).
// Which game that is, Tamamo says (it is listed there), and each play and its time are counted there: plays.js.
//   arcadePlay.active; .open(game, done); .close(); .shade(on): the dark between the street and the room
import { barred, pick } from '../data/arcades.js';
import { icon } from './icons.js';
import { Play } from './plays.js';

const SLOW = 12000; // ms after which it is said that a game can take a while
const HINT = 6000; // and for how long the tab stands open at first
export const SANDBOX = 'allow-scripts allow-same-origin allow-forms allow-pointer-lock allow-modals allow-orientation-lock';
const touch = () => matchMedia('(pointer: coarse)').matches;

class ArcadePlay {
  constructor() {
    this.active = false; this.el = null; this.done = null; this.full = false;
    if (typeof addEventListener !== 'function') return;
    for (const t of ['keydown', 'keyup']) addEventListener(t, (e) => { // (the street reads the same keys)
      if (!this.active) return; e.stopImmediatePropagation(); if (t === 'keydown' && e.code === 'Escape') { e.preventDefault(); this.close(); } }, true);
  }
  open(game, done) {
    if (this.active) return; this.active = true; this.done = done; this.game = game; const el = (this.el = document.createElement('div'));
    el.className = 'arc-play'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', game.name); el.style.setProperty('--a', game.a); el.style.setProperty('--b', game.b);
    el.innerHTML = `<main><p><b></b><span></span></p></main><nav class="open"><button class="arc-tab" data-a="tab" aria-label="Leave the game or change it" aria-expanded="true">${icon('exit')}</button><div><button class="arc-out" data-a="out">LEAVE</button>${game.slug ? '' : '<button data-a="next">ANOTHER GAME</button>'}</div></nav>`;
    el.querySelector('p b').textContent = game.name; const nav = el.querySelector('nav');
    let since = 0; // (a mouse opens it by coming near: the click that follows is not to shut it again)
    const show = (on) => { clearTimeout(this.hint); if (on && !nav.classList.contains('open')) since = performance.now(); nav.classList.toggle('open', on); nav.firstChild.setAttribute('aria-expanded', on); };
    el.addEventListener('click', (e) => { const a = e.target.closest('[data-a]')?.dataset.a; if (a === 'out') this.close(); else if (a === 'next') { this.load(); show(false); } else if (a === 'tab' && performance.now() - since > 500) show(!nav.classList.contains('open')); });
    nav.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') show(true); }); nav.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') show(false); });
    document.body.appendChild(el); document.exitPointerLock?.(); this.load(); this.hint = setTimeout(() => show(false), HINT);
  }
  // the browser's own full screen, where it has one and isn't in it already; if not, the game still fills the window.
  // (asked for as you press the key at the cabinet, arcade.js: a browser only allows it just after that)
  whole() {
    this.want = true; if (document.fullscreenElement || !document.fullscreenEnabled) return;
    try { document.documentElement.requestFullscreen({ navigationUI: 'hide' })?.then(() => { this.full = true; if (!this.want) this.unwhole(); }).catch(() => {}); } catch { /* (not now, then) */ }
  }
  unwhole() { this.want = false; if (this.full && document.fullscreenElement) document.exitFullscreen().catch(() => {}); this.full = false; }
  async load() {
    this.play?.end(); this.play = null; const G = this.game.url ? this.game : pick(touch()), box = this.el.querySelector('main'), say = box.querySelector('p span'); box.querySelector('iframe')?.remove(); clearTimeout(this.slow); box.classList.remove('in'); box.querySelector('p b').textContent = G.name; say.textContent = 'Loading…'; if (barred(G.url, location.host)) { say.textContent = 'This one is out of order.'; return; } // (never this game inside itself)
    const P = (this.play = new Play(G.slug)), now = await P.url; if (this.play !== P) return; const url = now && !barred(now, location.host) ? now : G.url; // (left, or on to another, meanwhile)
    const f = document.createElement('iframe'); f.title = G.name; f.allow = 'gamepad; autoplay; clipboard-write; accelerometer; gyroscope';
    f.setAttribute('sandbox', SANDBOX);
    f.addEventListener('load', () => { if (!f.isConnected) return; clearTimeout(this.slow); box.classList.add('in'); f.focus(); P.shown(); }); f.src = url; box.appendChild(f);
    this.slow = setTimeout(() => { say.textContent = 'Still loading. Check your connection, or leave and try another.'; }, SLOW);
  }
  close() {
    if (!this.active) { this.unwhole(); return; } this.active = false; this.play?.end(); this.play = null; clearTimeout(this.slow); clearTimeout(this.hint); const el = this.el, done = this.done; this.el = this.done = null; el.querySelector('iframe')?.remove(); el.remove(); this.unwhole(); window.focus(); done?.();
  }
  shade(on) { this.dark ||= Object.assign(document.createElement('div'), { className: 'arc-dark' }); if (on && !this.dark.isConnected) { document.body.appendChild(this.dark); void this.dark.offsetWidth; } this.dark.classList.toggle('on', on); }
}
export const arcadePlay = new ArcadePlay();
