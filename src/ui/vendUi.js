import './vend.css';
import { CARDS, GOODS, KINDS, PACK, STATS, TOP, cardText } from '../data/vending.js';
import { icon } from './icons.js';

// THE FRONT OF A VENDING MACHINE: what it sells, side by side behind the glass, each with what it does and its price; the
// chips that say what you drank; the training cards (data/vending.js has the numbers).
export const VEND_ICON = { drinks: 'can', snacks: 'snack', cards: 'cards' };

// each thing as it stands in the machine, taken of the very same shapes (scripts/vend-lab/shoot.mjs)
const PIC = `${import.meta.env.BASE_URL}vend/`;
export const pic = (id) => `<img src="${PIC}${id}.webp" alt="" draggable="false">`;
const LINE = { run: ['#2fd08a', 'shoe'], armor: ['#5aa9ff', 'tower'], power: ['#ff5a4a', 'fist'], haste: ['#c07bff', 'up'], charge: ['#ffc23a', 'storm'], regen: ['#ff7fb0', 'gem'] };
const statOf = (c) => STATS.find((k) => c[k]);
const face = (c, n, cls = '') => { const [k, i] = LINE[statOf(c)]; return `<div class="tc ${n ? '' : 'no'} ${cls}" style="--k:${k}"><i>${n ? icon(i) : '?'}</i><b>${n ? c.name : '? ? ?'}</b><span>${n ? c.jp : ''}</span><small>${n ? cardText(c, n) : 'not found yet'}</small><em>${'★'.repeat(n)}${'☆'.repeat(TOP - n)}</em></div>`; };
export const cardGrid = (own) => `<div class="tcs">${CARDS.map((c) => face(c, own?.[c.id] || 0)).join('')}</div>`;

// the lit sign over the glass, and what you have in the machine's own figures
const sign = (kind, cash) => `<div class="vm-sign"><b>${{ drinks: '<u>つめた〜い</u><u>あったか〜い</u>', snacks: '<u>はらぺこ?</u><q>24H</q>', cards: '<u>トレーニングカード</u>' }[kind]}</b><span class="vm-led"><small>YOU HAVE</small>${Math.floor(cash).toLocaleString()} cr</span></div>`;
// where it drops: n: how many buys, so that it falls in anew each time
const slot = (in_, n, txt) => `<div class="vm-slot ${in_ ? 'full' : ''}" data-n="${n}"><div class="vm-tray">${in_ || '<span>とりだし口</span>'}</div><p>${txt}</p></div>`;

// → what the panel shows (hud.js renderSheet). got: what the last buy gave you
export function vendPanel(s, kind, boosts, got, n = 0) {
  kind = KINDS[kind] ? kind : 'drinks'; const K = KINDS[kind], cash = s.wallet.credits;
  if (kind === 'cards') {
    const own = CARDS.filter((c) => s.cards?.[c.id]).length, full = CARDS.every((c) => (s.cards?.[c.id] || 0) >= TOP), C = got?.card;
    return { title: K.name, kicker: K.kicker, html: `<div class="vm cards">${sign(kind, cash)}<div class="vm-win"><div class="vm-packs">${pic('packs')}<p><b>A surprise card each time.</b> Each one trains you a little, for good. The same one again makes it stronger, up to three stars.</p></div></div>
      <div class="vm-low"><button class="vm-dial" data-act="vendBuy" data-arg="card" ${full || cash < PACK ? 'disabled' : ''}><i></i><b>${full ? 'YOU HAVE THEM ALL' : cash < PACK ? `NEEDS ${PACK} CR` : 'TURN THE DIAL'}</b><span>${PACK} cr</span></button>${slot(C && face(C, got.level, 'big'), n, C ? `<b>${got.level > 1 ? `Level ${got.level}` : 'New card'}.</b> It works from now on, for good.` : 'Your card comes out here.')}</div></div>
      <h3>Your cards <small>${own} of ${CARDS.length}</small></h3>${cardGrid(s.cards)}` };
  }
  const G = got && GOODS[got.id];
  return { title: K.name, kicker: K.kicker, html: `<div class="vm ${kind}">${sign(kind, cash)}<div class="vm-win">${K.goods.map((id) => { const g = GOODS[id], b = boosts?.on.find((q) => q.id === id), poor = cash < g.price; return `<button class="vm-i ${b ? 'on' : ''}" style="--a:${g.a};--b:${g.b}" data-act="vendBuy" data-arg="${id}" ${poor ? 'disabled' : ''}><i>${pic(id)}</i><em><span>${g.price} cr</span><s></s></em><b>${g.name}</b><small>${b ? '<u>Working now.</u> ' : ''}${g.line}</small></button>`; }).join('')}</div>
    ${slot(G && pic(got.id), n, G ? `<b>${G.name}.</b> ${G.line}` : 'Press a button. What you pick works at once.')}</div>` };
}
export const boostChips = (B) => (B?.on || []).map((b) => `<span style="--a:${GOODS[b.id].a};--p:${Math.round((b.t / b.T) * 20) * 5}%"><i>${pic(b.id)}</i><b>${Math.ceil(b.t)}</b></span>`).join('');
