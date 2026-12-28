// PLAYING A CABINET: the game itself, on Tamamo's own player (tamamogram.com/play), over the whole screen, and nothing else but
// a small tab at the side to leave by. The rest of the game stands still behind it (main.js), so the machine is the cabinet's
// alone. The page in the frame can't take you away from here: it may open a new tab, but not go off with this one (sandbox).
//   arcadePlay.active; .open(game, done); .close(); .shade(on): the dark between the street and the room
import { playUrl } from '../data/arcades.js';
import { icon } from './icons.js';

const SLOW = 12000; // ms after which it is said that a game can take a while
const HINT = 6000; // and for how long the tab stands open at first
// WHERE THE GAME IS IN TAMAMO'S PAGE. Round it the page has its header and its bar (on top; under it on a small screen) and a
// panel at the right. The frame is made that much larger than the screen, so they fall outside it and the game fills it.
// Measured on 27 December 2026 from 390 x 844 to 4152 x 2291; if the page is laid out anew, these are what to change.
const PAGE = { small: 844, bar: 62, top: 131, side: 310, wide: 1200 }; // px (side: the panel, 300, and a scroll bar; wide: from here on it has the panel)
export function frameAt(w, h) {
  if (w <= PAGE.small) return { x: 0, y: 0, w, h: h + PAGE.bar };
  const W = Math.max(w + PAGE.side, PAGE.wide); return { x: -(W - PAGE.side - w) / 2, y: -PAGE.top, w: W, h: h + PAGE.top }; // (a little wider than the screen: its middle is what shows)
}

class ArcadePlay {
  constructor() {
    this.active = false; this.el = null; this.done = null; this.full = false;
    if (typeof addEventListener !== 'function') return;
    for (const t of ['keydown', 'keyup']) addEventListener(t, (e) => { // (the street reads the same keys)
      if (!this.active) return; e.stopImmediatePropagation(); if (t === 'keydown' && e.code === 'Escape') { e.preventDefault(); this.close(); } }, true);
    addEventListener('resize', () => this.fit());
  }
  open(game, done) {
    if (this.active) return; this.active = true; this.done = done; this.game = game; const el = (this.el = document.createElement('div'));
    el.className = 'arc-play'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', game.name); el.style.setProperty('--a', game.a); el.style.setProperty('--b', game.b);
    el.innerHTML = `<main><p><b></b><span></span></p></main><nav class="open"><button class="arc-tab" data-a="tab" aria-label="Leave the game or change it" aria-expanded="true">${icon('exit')}</button><div><button class="arc-out" data-a="out">LEAVE</button>${game.slug ? '' : '<button data-a="next">ANOTHER GAME</button>'}<a target="_blank" rel="noopener">NEW TAB</a></div></nav>`;
    el.querySelector('p b').textContent = game.name; el.querySelector('a').href = playUrl(game); const nav = el.querySelector('nav');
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
  fit() { const f = this.el?.querySelector('iframe'); if (!f) return; const r = frameAt(this.el.clientWidth, this.el.clientHeight); f.style.cssText = `left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px`; }
  load() {
    const box = this.el.querySelector('main'), say = box.querySelector('p span'); box.querySelector('iframe')?.remove(); clearTimeout(this.slow); box.classList.remove('in'); say.textContent = 'Loading from tamamogram.com';
    const f = document.createElement('iframe'); f.title = this.game.name; f.allow = 'fullscreen; gamepad; autoplay; clipboard-write; accelerometer; gyroscope'; f.setAttribute('allowfullscreen', '');
    f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-pointer-lock allow-modals allow-orientation-lock allow-popups allow-popups-to-escape-sandbox');
    f.addEventListener('load', () => { if (!f.isConnected) return; clearTimeout(this.slow); box.classList.add('in'); f.focus(); }); f.src = playUrl(this.game); box.appendChild(f); this.fit();
    this.slow = setTimeout(() => { say.textContent = 'Still loading. Check your connection, or open it in a new tab.'; }, SLOW);
  }
  close() {
    if (!this.active) { this.unwhole(); return; } this.active = false; clearTimeout(this.slow); clearTimeout(this.hint); const el = this.el, done = this.done; this.el = this.done = null; el.querySelector('iframe')?.remove(); el.remove(); this.unwhole(); window.focus(); done?.();
  }
  shade(on) { this.dark ||= Object.assign(document.createElement('div'), { className: 'arc-dark' }); if (on && !this.dark.isConnected) { document.body.appendChild(this.dark); void this.dark.offsetWidth; } this.dark.classList.toggle('on', on); }
}
export const arcadePlay = new ArcadePlay();
