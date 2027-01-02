import { cardPad } from '../mythics.js';
import { CACHES, TIERS, MATERIALS, UNLOCK, UNLOCKS } from '../../data/loot.js';
import { RYFTS } from '../../data/ryfts.js';
import { MISSIONS } from '../../data/missions.js';
import { COLLECTIBLE } from '../../data/collectibles.js';

// Small pieces the mission's screens share. (Names come from other players: everything of theirs goes through esc)
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const setHtml = (el, html) => { if (el._h !== html) { el._h = html; el.innerHTML = html; } };
export const clock = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
export const hex = (n) => `#${(n >>> 0).toString(16).padStart(6, '0').slice(-6)}`;
const byTier = (a, b) => TIERS[b.tier].n - TIERS[a.tier].n;
// a list of materials, the rarest first: { fragment: 12 }
export const mats = (list, cls = '') => Object.entries(list || {}).filter(([k, n]) => MATERIALS[k] && n > 0).map(([k, n]) => ({ ...MATERIALS[k], n })).sort(byTier).map((m) => `<span class="xm-mat ${cls}" style="--t:${TIERS[m.tier].color}" title="${m.name} · ${TIERS[m.tier].name}"><i>${TIERS[m.tier].mark}</i><b>${m.n}</b><em>${m.name}</em></span>`).join('');
// the pictures (public/missions, made by scripts/mission-lab/cards.mjs and heroes.mjs): one of a thing or a Ryft, and a mission's own
export const picture = (id) => `${import.meta.env.BASE_URL}missions/${id}.webp`;
export const hero = (id, small = false) => `${import.meta.env.BASE_URL}missions/hero/${id}${small ? '-s' : ''}.webp`;
export const thing = (u) => `<i class="xm-pic"><img src="${picture(u.id)}" alt="" loading="lazy"></i>`;
// where one of them comes from, in words, with the chance of it (of a whole mission with the boss beaten and its hoard opened)
export function sourceOf(u) {
  if (!u.from) { const where = Object.entries(CACHES).filter(([, c]) => c.unlock[u.tier]).sort((a, b) => b[1].unlock[u.tier] - a[1].unlock[u.tier]).slice(0, 2).map(([k]) => ({ crate: 'supply caches', coffer: 'Ryft coffers', vault: 'frozen vaults', hoard: 'bosses\' hoards', reliquary: 'gods\' reliquaries', ravager: 'hunted Ryfts', boss: 'bosses', god: 'gods' })[k]); return { text: `${u.price ? 'Make it here, or find it: it falls' : 'Falls'} on any mission, most often from ${where.join(' and ')}.` }; }
  const B = RYFTS[u.from], own = UNLOCKS.filter((x) => x.from === u.from), w = (x) => 1 / (1 + TIERS[x.tier].n), part = w(u) / own.reduce((a, x) => a + w(x), 0), p = 1 - (1 - CACHES[B.god ? 'god' : 'boss'].own * part) * (1 - CACHES[B.god ? 'reliquary' : 'hoard'].own * part), M = MISSIONS.find((m) => m.boss === u.from);
  return { text: `Only ${B.name} carries it. About 1 in ${Math.max(2, Math.round(1 / p))} on Standard, better on Fracture.`, mission: M?.id };
}
export const card = (name, tier, what, pic = '') => `<div class="xm-card" style="--t:${TIERS[tier].color}">${pic || `<i class="xm-sw gem"></i>`}<div><small>${TIERS[tier].mark} ${TIERS[tier].name}</small><b>${name}</b><em>${what}</em></div></div>`;
export const unlockCard = (id, what) => { const u = UNLOCK[id]; return u ? card(u.name, u.tier, what || u.text, thing(u)) : ''; };
export const relicCard = (id, what) => { const c = COLLECTIBLE[id]; return c ? card(c.name, c.rarity, what || 'For Eden\'s museum') : ''; };

// a screen over the game: the keys are its own while it is open (the game reads the same ones to walk), arrows go from
// button to button, a pad does as well
export class Overlay {
  constructor(app, cls) {
    this.app = app; this.shown = false; this.el = document.createElement('div'); this.el.className = `xm ${cls}`; this.el.hidden = true; document.body.appendChild(this.el);
    this.el.addEventListener('click', (e) => { const b = e.target.closest('[data-x]'); if (b && !b.disabled) { e.stopPropagation(); this.act(b.dataset.x, b.dataset.v, b); } });
    this.onKey = (e) => {
      if (!this.shown || document.querySelector('.mc-view')) return; // (a card held up large has the keys: mythics.js)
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
    const d = (i) => !!p.buttons[i]?.pressed, x = p.axes[0] || 0, y = p.axes[1] || 0, now = d(0) ? 'a' : d(1) ? 'b' : d(3) ? 'y' : d(12) || y < -0.6 ? 'u' : d(13) || y > 0.6 ? 'd' : d(14) || x < -0.6 ? 'l' : d(15) || x > 0.6 ? 'r' : '';
    if (now === this.was) return; this.was = now;
    const go = { u: [0, -1], d: [0, 1], l: [-1, 0], r: [1, 0] }[now]; if (cardPad({ a: now === 'a', back: now === 'b', turn: now === 'y', go })) return; // (a card held up large)
    if (now === 'a') document.activeElement?.closest?.('.xm') && document.activeElement.click(); else if (now === 'b') this.back(); else if (go) this.move(...go);
  }
  back() { this.close(); }
  close() { this.show(false); }
}
