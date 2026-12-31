import { TIERS, MATERIALS, UNLOCK } from '../../data/loot.js';
import { COLLECTIBLE } from '../../data/collectibles.js';

// Small pieces the mission's screens share. (Names come from other players: everything of theirs goes through esc)
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const setHtml = (el, html) => { if (el._h !== html) { el._h = html; el.innerHTML = html; } };
export const clock = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
export const hex = (n) => `#${(n >>> 0).toString(16).padStart(6, '0').slice(-6)}`;
const byTier = (a, b) => TIERS[b.tier].n - TIERS[a.tier].n;
// a list of materials, the rarest first: { fragment: 12 }
export const mats = (list, cls = '') => Object.entries(list || {}).filter(([k, n]) => MATERIALS[k] && n > 0).map(([k, n]) => ({ ...MATERIALS[k], n })).sort(byTier).map((m) => `<span class="xm-mat ${cls}" style="--t:${TIERS[m.tier].color}" title="${m.name} · ${TIERS[m.tier].name}"><i>${TIERS[m.tier].mark}</i><b>${m.n}</b><em>${m.name}</em></span>`).join('');
// what a skin, an aura, a wrap looks like, as a chip of colour
export const swatch = (u) => {
  const L = u.look;
  if (u.slot === 'weapon') return `<i class="xm-sw blade" style="--a:${hex(L.edge)};--b:${hex(L.trail)}"></i>`;
  if (u.slot === 'aura') return `<i class="xm-sw aura ${L.kind}" style="--a:${hex(L.color)}"></i>`;
  if (u.slot === 'wrap') return `<i class="xm-sw wrap" style="--a:${hex(L.paint)};--b:${hex(L.glow)}"></i>`;
  return `<i class="xm-sw holo" style="--a:${L.color}"></i>`;
};
export const card = (name, tier, what, pic = '') => `<div class="xm-card" style="--t:${TIERS[tier].color}">${pic || `<i class="xm-sw gem"></i>`}<div><small>${TIERS[tier].mark} ${TIERS[tier].name}</small><b>${name}</b><em>${what}</em></div></div>`;
export const unlockCard = (id, what) => { const u = UNLOCK[id]; return u ? card(u.name, u.tier, what || u.text, swatch(u)) : ''; };
export const relicCard = (id, what) => { const c = COLLECTIBLE[id]; return c ? card(c.name, c.rarity, what || 'For Eden\'s museum') : ''; };

// a screen over the game: the keys are its own while it is open (the game reads the same ones to walk), arrows go from
// button to button, a pad does as well
export class Overlay {
  constructor(app, cls) {
    this.app = app; this.shown = false; this.el = document.createElement('div'); this.el.className = `xm ${cls}`; this.el.hidden = true; document.body.appendChild(this.el);
    this.el.addEventListener('click', (e) => { const b = e.target.closest('[data-x]'); if (b && !b.disabled) { e.stopPropagation(); this.act(b.dataset.x, b.dataset.v, b); } });
    this.onKey = (e) => {
      if (!this.shown) return;
      const typing = e.target.closest?.('input,textarea');
      e.stopImmediatePropagation();
      if (e.code === 'Escape') { e.preventDefault(); if (typing) typing.blur(); else this.back(); return; }
      if (typing) { if (e.code === 'Enter' && !('lines' in typing.dataset)) { e.preventDefault(); typing.closest('[data-enter]')?.querySelector('[data-x]')?.click(); } return; }
      const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0] }[e.code];
      if (d) { e.preventDefault(); this.move(...d); }
    };
  }
  show(on) {
    if (this.shown === on) return; this.shown = on; this.el.hidden = !on;
    document.body.classList.toggle('xm-open', !!document.querySelector('.xm:not([hidden])'));
    if (on) { document.exitPointerLock?.(); addEventListener('keydown', this.onKey, true); this.pad(); } else { removeEventListener('keydown', this.onKey, true); cancelAnimationFrame(this.raf); }
  }
  move(dx, dy) {
    const all = [...this.el.querySelectorAll('button:not(:disabled),input,textarea:not(:disabled),a[href]')].filter((b) => b.offsetParent), at = document.activeElement, a = at?.getBoundingClientRect?.();
    if (!all.includes(at)) { (this.el.querySelector('[data-first]') || all[0])?.focus(); return; }
    let best = null, bs = 1e9;
    for (const b of all) { const q = b.getBoundingClientRect(), x = q.left + q.width / 2 - a.left - a.width / 2, y = q.top + q.height / 2 - a.top - a.height / 2, along = x * dx + y * dy, off = Math.abs(dx ? y : x); if (b !== at && along > 4 && along + off * 2 < bs) { bs = along + off * 2; best = b; } }
    best?.focus(); best?.scrollIntoView({ block: 'nearest' });
  }
  pad() {
    this.raf = requestAnimationFrame(() => this.pad());
    const p = [...(navigator.getGamepads?.() || [])].find((g) => g?.connected); if (!p) return;
    const d = (i) => !!p.buttons[i]?.pressed, x = p.axes[0] || 0, y = p.axes[1] || 0, now = d(0) ? 'a' : d(1) ? 'b' : d(12) || y < -0.6 ? 'u' : d(13) || y > 0.6 ? 'd' : d(14) || x < -0.6 ? 'l' : d(15) || x > 0.6 ? 'r' : '';
    if (now === this.was) return; this.was = now;
    if (now === 'a') document.activeElement?.closest?.('.xm') && document.activeElement.click(); else if (now === 'b') this.back(); else if (now) this.move(...{ u: [0, -1], d: [0, 1], l: [-1, 0], r: [1, 0] }[now]);
  }
  back() { this.close(); }
  close() { this.show(false); }
}
