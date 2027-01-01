import './vend.css';
import { CARDS, GOODS, KINDS, PACK, STATS, TOP, cardText } from '../data/vending.js';
import { icon } from './icons.js';

// THE FRONT OF A VENDING MACHINE: what it sells, side by side behind the glass, each with what it does and its price; the
// chips that say what you drank; the training cards (data/vending.js has the numbers).
export const VEND_ICON = { drinks: 'can', snacks: 'snack', cards: 'cards' };

// each thing as you would know it: a can, a bottle, a glass, a triangle of rice …
const svg = (b) => `<svg viewBox="0 0 48 64" aria-hidden="true">${b}</svg>`;
const CAN = (a, b, in_) => svg(`<path d="M13 9h22l3 6v36l-3 6H13l-3-6V15z" fill="${a}"/><path d="M13 9h22l1 3H12z" fill="#dfe4ea"/><path d="M12 54h24l-1 3H13z" fill="#b8bfc9"/><path d="M14 15h4v36h-4z" fill="#fff" opacity=".28"/>${in_}`);
const BOTTLE = (liq, cap, in_) => svg(`<path d="M20 4h8v6h-8z" fill="${cap}"/><path d="M20 11h8v5c0 3 6 5 6 11v30c0 2-1 3-3 3H17c-2 0-3-1-3-3V27c0-6 6-8 6-11z" fill="${liq}"/><path d="M17 27h3v30h-3z" fill="#fff" opacity=".4"/>${in_}`);
const ART = {
  apple: ({ a, b }) => CAN(a, b, `<circle cx="24" cy="34" r="9" fill="${b}"/><path d="M24 29c-4-3-8 0-7 5 1 5 4 7 7 5 3 2 6 0 7-5 1-5-3-8-7-5z" fill="${a}"/><path d="M24 29c0-3 2-4 4-5" stroke="#4f8f3a" stroke-width="2" fill="none"/>`),
  water: () => BOTTLE('#bfe6fb', '#2a8fd6', '<path d="M14 32h20v14H14z" fill="#2a8fd6"/><path d="M24 34c3 4 4 5 4 7a4 4 0 0 1-8 0c0-2 1-3 4-7z" fill="#fff"/>'),
  soda: () => BOTTLE('#7fe3cf', '#e2483a', '<path d="M14 32h20v13H14z" fill="#fff"/><path d="M16 42l6-8 4 5 6-5" stroke="#19b59b" stroke-width="3" fill="none"/><circle cx="21" cy="52" r="1.6" fill="#fff"/><circle cx="27" cy="55" r="1.2" fill="#fff"/>'),
  beer: () => svg('<path d="M33 24h6c3 0 4 2 4 5v13c0 3-1 5-4 5h-6v-5h5V29h-5z" fill="#cfd6de"/><path d="M9 20h25v34c0 3-1 4-3 4H12c-2 0-3-1-3-4z" fill="#f2b632"/><path d="M14 26h3v26h-3zM21 26h3v26h-3zM28 26h3v26h-3z" fill="#fff" opacity=".35"/><path d="M8 24c-3-5 1-9 5-8 1-5 9-6 11-2 4-3 9 0 9 4 4 1 3 7-1 7-3 0-4 3-7 1-3 3-6 2-8 0-3 2-7 1-9-2z" fill="#fff"/>'),
  coffee: ({ a, b }) => CAN(a, b, `<path d="M16 29h13v8c0 4-3 6-6 6s-7-2-7-6z" fill="${b}"/><path d="M29 31c5-1 5 7-1 7" stroke="${b}" stroke-width="2.4" fill="none"/><path d="M20 26c-2-3 2-3 0-6M25 26c-2-3 2-3 0-6" stroke="${b}" stroke-width="1.8" fill="none"/>`),
  tea: () => BOTTLE('#a9cf62', '#f4f1e2', '<path d="M14 31h20v17H14z" fill="#3f7d31"/><path d="M19 44c0-7 4-10 10-10 0 7-4 10-10 10z" fill="#e4f3c4"/>'),
  onigiri: () => svg('<path d="M24 12c3 0 5 2 7 5l11 24c2 5 0 9-6 9H12c-6 0-8-4-6-9l11-24c2-3 4-5 7-5z" fill="#fff"/><path d="M15 33h18v17H15z" fill="#22272b"/><circle cx="24" cy="25" r="3" fill="#e2483a"/>'),
  melonpan: () => svg('<path d="M4 40c0-13 9-21 20-21s20 8 20 21c0 5-5 8-20 8S4 45 4 40z" fill="#e6c869"/><path d="M12 24l24 20M20 20l22 18M6 33l17 14M36 24L12 44M28 20L6 38M42 33L26 47" stroke="#b98d33" stroke-width="2" fill="none"/>'),
  choco: () => svg('<path d="M10 12h28v24H10z" fill="#6a3b2a"/><path d="M19 12v24M29 12v24M10 24h28" stroke="#4a271b" stroke-width="2"/><path d="M8 34l5 3 5-3 5 3 5-3 5 3 7-3v22H8z" fill="#d23b3b"/><path d="M8 44h32v5H8z" fill="#f3c34b"/>'),
  crisps: () => svg('<path d="M9 8l3 2 3-2 3 2 3-2 3 2 3-2 3 2 3-2 3 2 3-2-2 24 2 24-3-2-3 2-3-2-3 2-3-2-3 2-3-2-3 2-3-2-3 2 2-24z" fill="#f08a2c"/><ellipse cx="24" cy="33" rx="11" ry="9" fill="#fff0a8"/><path d="M17 34c4-6 9-6 14-2-3 5-10 7-14 2z" fill="#e8b53a"/>'),
};
export const pic = (id) => ART[id](GOODS[id]);
const LINE = { run: ['#2fd08a', 'shoe'], armor: ['#5aa9ff', 'tower'], power: ['#ff5a4a', 'fist'], haste: ['#c07bff', 'up'], charge: ['#ffc23a', 'storm'], regen: ['#ff7fb0', 'gem'] };
const statOf = (c) => STATS.find((k) => c[k]);
const face = (c, n, cls = '') => { const [k, i] = LINE[statOf(c)]; return `<div class="tc ${n ? '' : 'no'} ${cls}" style="--k:${k}"><i>${n ? icon(i) : '?'}</i><b>${n ? c.name : '? ? ?'}</b><span>${n ? c.jp : ''}</span><small>${n ? cardText(c, n) : 'not found yet'}</small><em>${'★'.repeat(n)}${'☆'.repeat(TOP - n)}</em></div>`; };
export const cardGrid = (own) => `<div class="tcs">${CARDS.map((c) => face(c, own?.[c.id] || 0)).join('')}</div>`;

// → what the panel shows (hud.js renderSheet). got: what the last buy gave you; n: how many buys, so that it pops each time
export function vendPanel(s, kind, boosts, got, n = 0) {
  const K = KINDS[kind] || KINDS.drinks, cash = s.wallet.credits, head = `<div class="vm-cash"><span>YOU HAVE</span><b>${Math.floor(cash).toLocaleString()} cr</b></div>`;
  if (kind === 'cards') {
    const full = CARDS.every((c) => (s.cards?.[c.id] || 0) >= TOP), C = got?.card;
    return { title: K.name, kicker: K.kicker, html: `<div class="vm cards">${head}${C ? `<div class="vm-got" data-n="${n}">${face(C, got.level, 'big')}<p>${got.level > 1 ? `Level ${got.level}` : 'New card'}. It works from now on, for good.</p></div>` : '<p>A surprise card each time. Each one trains you a little for good, and the same one again makes it stronger, up to three stars.</p>'}<button class="btn big" data-act="vendBuy" data-arg="card" ${full || cash < PACK ? 'disabled' : ''}>${full ? 'YOU HAVE THEM ALL' : cash < PACK ? `NEEDS ${PACK} CR` : `TURN THE DIAL · ${PACK} CR`}</button>${cardGrid(s.cards)}</div>` };
  }
  const G = got && GOODS[got.id];
  return { title: K.name, kicker: K.kicker, html: `<div class="vm">${head}<div class="vm-row">${K.goods.map((id) => { const g = GOODS[id], b = boosts?.on.find((q) => q.id === id); return `<button class="vm-i ${b ? 'on' : ''}" style="--a:${g.a};--b:${g.b}" data-act="vendBuy" data-arg="${id}" ${cash < g.price ? 'disabled' : ''}><i>${ART[id](g)}</i><b>${g.name}</b><span>${g.jp}</span><small>${g.line}</small><em>${g.price} cr</em></button>`; }).join('')}</div>${G ? `<p class="vm-say" data-n="${n}"><b>${G.name}.</b> ${G.line}</p>` : ''}</div>` };
}
export const boostChips = (B) => (B?.on || []).map((b) => `<span style="--a:${GOODS[b.id].a};--p:${Math.round((b.t / b.T) * 20) * 5}%"><i>${ART[b.id](GOODS[b.id])}</i><b>${Math.ceil(b.t)}</b></span>`).join('');
