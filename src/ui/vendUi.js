import './vend.css';
import { GOODS, HOLO, KINDS, cardText, PACK, RARITY, SHINE, SLOTS, complete, odds } from '../data/vending.js';
import { card, inventory } from './mythics.js';

// THE FRONT OF A VENDING MACHINE: what it sells, side by side behind the glass, each with what it does and its price; the
// chips that say what you drank; the Mythics cards (data/vending.js has the numbers).
export const VEND_ICON = { drinks: 'can', snacks: 'snack', cards: 'cards' };

// each thing as it stands in the machine, taken of the very same shapes (scripts/vend-lab/shoot.mjs)
const PIC = `${import.meta.env.BASE_URL}vend/`;
export const pic = (id) => `<img src="${PIC}${id}.webp" alt="" draggable="false">`;

// the lit sign over the glass, and what you have in the machine's own figures
const sign = (kind, cash) => `<div class="vm-sign"><b>${{ drinks: '<u>つめた〜い</u><u>あったか〜い</u>', snacks: '<u>はらぺこ?</u><q>24H</q>', cards: '<u>ミシックカード</u>' }[kind]}</b><span class="vm-led"><small>YOU HAVE</small>${Math.floor(cash).toLocaleString()} cr</span></div>`;
// where it drops: n: how many buys, so that it falls in anew each time
const slot = (in_, n, txt) => `<div class="vm-slot ${in_ ? 'full' : ''}" data-n="${n}"><div class="vm-tray">${in_ || '<span>とりだし口</span>'}</div><p>${txt}</p></div>`;

// → what the panel shows (hud.js renderSheet). got: what the last buy gave you
export function vendPanel(s, kind, boosts, got, n = 0, aboard = false) {
  kind = KINDS[kind] ? kind : 'drinks'; const K = KINDS[kind], cash = s.wallet.credits;
  if (kind === 'cards') {
    const full = complete(s), C = got?.card, said = C && (got.shone && !got.from ? [`${RARITY[C.tier].name}, new and holographic!`, `${HOLO * 100}% stronger than a plain one.`] : got.from ? [got.shone ? 'Yours is holographic now!' : `Duplicate: ${got.level} stars.`, `${got.from.replace(/ .*/, '')} → ${cardText(C, got.level, got.holo)}`] : got.isNew ? [`New ${RARITY[C.tier].name} card${C.tier > 1 ? '!' : '.'}`, got.slot >= 0 ? 'It is equipped already.' : 'Your slots are full. Pick it to swap one.'] : ['', '']);
    return { title: K.name, kicker: K.kicker, html: `<div class="vm cards">${sign(kind, cash)}<div class="vm-win"><div class="vm-packs">${pic('packs')}<p><b>A surprise card each time.</b> Equip up to ${SLOTS}. A duplicate adds a star and raises what it gives, up to three stars. One in ${Math.round(1 / SHINE)} is holographic, and ${HOLO * 100}% stronger.</p></div><div class="vm-odds" aria-label="The chance of each level">${odds(s).map((o, i) => `<span class="r${i}"><i></i>${RARITY[i].name}<b>${o && o < 0.01 ? '<1' : Math.round(o * 100)}%</b></span>`).join('')}</div></div>
      <div class="vm-low"><button class="vm-dial" data-act="vendBuy" data-arg="card" ${full || cash < PACK ? 'disabled' : ''}><i></i><b>${full ? 'YOU HAVE THEM ALL' : cash < PACK ? `NEEDS ${PACK} CR` : 'TURN THE DIAL'}</b><span>${PACK} cr</span></button>${slot(C && card(C, got.level, 'big', { holo: got.holo }), n, C ? `<b>${said[0]}</b> ${said[1]}` : 'Your card comes out here.')}</div></div>
      ${inventory(s)}` };
  }
  const G = got && GOODS[got.id];
  return { title: K.name, kicker: K.kicker, html: `<div class="vm ${kind}">${sign(kind, cash)}<div class="vm-win">${K.goods.map((id) => { const g = GOODS[id], b = boosts?.on.find((q) => q.id === id), poor = cash < g.price; return `<button class="vm-i ${b ? 'on' : ''}" style="--a:${g.a};--b:${g.b}" data-act="vendBuy" data-arg="${id}" ${poor ? 'disabled' : ''}><i>${pic(id)}</i><em><span>${g.price} cr</span><s></s></em><b>${g.name}</b><small>${b ? '<u>Working now.</u> ' : ''}${g.line}</small></button>`; }).join('')}</div>
    ${slot(G && pic(got.id), n, G ? `<b>${G.name}.</b> ${G.line}` : aboard ? 'Press a button. What lasts a while starts once you are on Earth.' : 'Press a button. What you pick works at once.')}</div>` };
}
export const boostChips = (B) => (B?.on || []).map((b) => `<span style="--a:${GOODS[b.id].a};--p:${Math.round((b.t / b.T) * 20) * 5}%"><i>${pic(b.id)}</i><b>${Math.ceil(b.t)}</b></span>`).join('');
