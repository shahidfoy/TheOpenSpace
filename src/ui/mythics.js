import './mythics.css';
import { copyOf } from '../data/vault.js';
import * as W from './cardWallet.js';
import { CARDS, RARITY, SCHOOLS, SLOTS, STATS, TOP, cardText, deckOf, deckSum, equip, isHolo, starsOf, statText, unequip } from '../data/vending.js';

// THE MYTHICS CARDS, as they are printed (the numbers: data/vending.js): the picture (public/cards/mythics, shot by
// scripts/card-lab) over the details. Everything is measured in hundredths of the card's width, so one card serves as a small
// one in a row, the large one you look at, and the sheet it is printed from. Touch one you have to see it large.
const ART = `${import.meta.env.BASE_URL}cards/mythics/`;
// (their lettering comes with the first card shown, and of the Japanese one only what they say: its whole list alone was 130 KB for everyone)
let inked = false;
function ink() {
  if (inked) return; inked = true; const jp = [...new Set(CARDS.map((c) => c.jp).join('') + Object.values(SCHOOLS).map((q) => q[1]).join('') + 'ミシック')].join(''), at = 'https://fonts.googleapis.com/css2?';
  for (const q of ['family=Cinzel:wght@600;800&family=EB+Garamond:ital,wght@0,500;0,700;1,500', `family=Shippori+Mincho:wght@800&text=${encodeURIComponent(jp)}`]) document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: `${at}${q}&display=swap` }));
}
export const schoolOf = (c) => STATS.find((k) => c[k]);
const no = (c) => String(CARDS.indexOf(c) + 1).padStart(2, '0');
const mark = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 1 39 20 20 39 1 20z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M20 7 33 20 20 33 7 20z" fill="none" stroke="currentColor" stroke-width=".8"/><path d="M10.500 25V15l9.500 9 9.500-9v10" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linejoin="miter"/></svg>';
export const back = () => `<div class="mc-back"><i></i><div>${mark}<b>MYTHICS</b><span lang="ja">ミシック</span></div></div>`;
// how rare it is, in stones and in a word
const rare = (c) => `<span class="mc-rare"><i>${'<s></s>'.repeat(c.tier + 1)}</i>${RARITY[c.tier].name}</span>`;
const front = (c, n, big, film = '', holo = false) => { const k = schoolOf(c), [school, sign] = SCHOOLS[k]; return `<div class="mc-front"><div class="mc-art"><img src="${ART}${c.id}${big ? '' : '-s'}.webp" alt="" draggable="false" loading="lazy" decoding="async">${film}${holo ? `<div class="mc-holo" style="--m:url('${ART}${c.id}-h.webp')"></div><span class="mc-tag">HOLO</span>` : ''}<u lang="ja">${c.jp}</u>${rare(c)}</div>
  <div class="mc-seal" lang="ja">${sign}</div><div class="mc-text"><b>${c.name}</b><em>${c.who}<s></s>${school}</em><p>${cardText(c, n, holo)}</p><q>${c.say}</q><footer><span>No. ${no(c)} / ${CARDS.length}</span><strong aria-label="${n} of ${TOP} stars">${'★'.repeat(n)}<i>${'★'.repeat(TOP - n)}</i></strong><span>${mark} ${holo ? 'Holographic' : 'First edition'}</span></footer></div><div class="mc-foil"></div></div>`; };
// (in your wallet: a small diamond on it)
const gem = '<span class="mc-gem" title="In your wallet">◈</span>';
// one card with n stars (0: not found yet, so its back). cls: 'big' the one that comes out of the machine, 'full' the large one.
// holo: it shines. nft: a copy of it is in your wallet. slot: the one it is equipped in, from 0
export function card(c, n, cls = '', { holo = false, slot = -1, nft = false } = {}) {
  ink(); const [, , deep, bright] = SCHOOLS[schoolOf(c)], full = cls === 'full';
  return n ? `<${full ? 'div' : 'button type="button"'} class="mc r${c.tier} l${n} ${cls}${holo ? ' holo' : ''}" data-card="${c.id}" data-n="${n}" style="--k:${deep};--b:${bright}" aria-label="${c.name}, ${RARITY[c.tier].name}, ${n} of ${TOP} stars${holo ? ', holographic' : ''}${nft ? ', in your wallet' : ''}${slot >= 0 ? ', equipped' : ''}">${front(c, n, full, cls === 'big' ? loop(c, true) : '', holo)}${nft ? gem : ''}${slot >= 0 ? `<span class="mc-worn">EQUIPPED</span>` : ''}</${full ? 'div' : 'button'}>` : `<div class="mc none r${c.tier} ${cls}" aria-label="A card not found yet, ${RARITY[c.tier].name}">${back()}<small>No. ${no(c)}</small>${rare(c)}</div>`;
}
const of = (s, c, cls = '', slot = deckOf(s).indexOf(c.id)) => card(c, starsOf(s, c.id), cls, { holo: isHolo(s, c.id), slot, nft: !!s?.vault?.has?.[c.id] });
// YOUR SLOTS: the cards that work, side by side, and what they give together
export const slots = (s) => { const sum = deckSum(s); return `<div class="mc-deck">${deckOf(s).map((id, i) => { const c = id && CARDS.find((q) => q.id === id); return `<div class="mc-slot">${c ? of(s, c, '', -1) : `<div class="mc-empty"><b>${i + 1}</b><span>Empty slot</span></div>`}</div>`; }).join('')}</div><p class="mc-sum">${sum.length ? sum.map(([k, v]) => `<span style="--b:${SCHOOLS[k][3]}">${statText(k, v)}</span>`).join('') : '<em>No card is equipped.</em>'}</p>`; };
// YOUR WALLET, over the inventory: the cards in it are in your deck on any computer, once it is connected there
let note = '';
const purse = () => {
  const P = W.prices(), v = W.wallet(); if (!v || !(P?.on || v.wallet)) return ''; const n = v.nfts.length, sale = v.nfts.filter((q) => q.sale).length;
  return `<div class="mc-purse"><p>${note || (v.wallet ? `<b>◈ ${W.short(v.wallet)}</b> ${n ? `${n} ${n === 1 ? 'card' : 'cards'} in this wallet${sale ? `. Up for sale, and so out of your deck: ${sale}` : ''}.` : 'No cards in this wallet yet. Pick a card of yours to mint it.'}` : 'A card can be an NFT in your own wallet: yours to keep, to sell, and to bring to another computer.')}</p>${v.wallet ? '<button type="button" class="mc-b dim" data-purse="refresh">Look again</button><button type="button" class="mc-b dim" data-purse="leave">Disconnect</button>' : '<button type="button" class="mc-b" data-purse="connect">Connect wallet</button>'}</div>`;
};
async function purseDo(k, b) { b.disabled = true; note = ''; try { if (k === 'connect') await W.connect(); else if (k === 'leave') await W.disconnect(); else await W.refresh(); } catch { note = 'No wallet was connected.'; } b.disabled = false; host?.fresh?.(); }
// the whole INVENTORY: the slots, and every card there is
export function inventory(s) {
  const n = CARDS.filter((c) => starsOf(s, c.id)).length, h = CARDS.filter((c) => isHolo(s, c.id)).length, d = deckOf(s).filter(Boolean).length;
  return `<h3>Equipped <small>${d} of ${SLOTS}</small></h3>${slots(s)}<h3>Inventory <small>${n} of ${CARDS.length} found${h ? ` · ${h} holographic` : ''}</small></h3><p class="mc-help">${n ? 'Pick a card to see it large, and to equip it.' : 'Mythics cards come from the card machines in the arcades.'}</p>${purse()}<p class="mc-levels">${RARITY.map((r, i) => { const L = CARDS.filter((c) => c.tier === i); return `<span class="r${i}"><i></i>${r.name} <b>${L.filter((c) => starsOf(s, c.id)).length}/${L.length}</b></span>`; }).join('')}</p><div class="mcs">${CARDS.map((c) => of(s, c)).join('')}</div>`;
}
// (who holds the save, and is told when the slots change: hud.js. busy(): a reason not to change them now. fresh(): draw the page again)
let host = null; export const cardHost = (h) => { host = h; };

// A card that is looked at MOVES: its loop (the same picture, drawn on) comes up over the still one when the pointer or the focus
// is on it, and is not loaded before that. The large one, and the one just out of the machine, play of themselves. One in a row at a time
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || !!navigator.connection?.saveData; // (nor for who asks to save data)
const loop = (c, small) => (calm() ? '' : `<video src="${ART}${c.id}${small ? '-s' : ''}.mp4" muted autoplay loop playsinline disablepictureinpicture tabindex="-1" aria-hidden="true"></video>`);
// The foil keeps off the figure by a mask, and the figure moves: so while a holographic card's loop plays, so does its mask, forty of
// them on one sheet (<id>-hs.webp), eight in a row, each where the loop is just then. (One still mask left the shape of a tail behind)
async function follow(q) {
  const b = q.closest('.mc.holo'), f = b?.querySelector('.mc-holo'); if (!f || q.sheet) return; q.sheet = true; const at = new URL(`${ART}${b.dataset.card}-hs.webp`, location.href).href, i = new Image(); i.src = at; try { await i.decode(); } catch { return; }
  const was = f.getAttribute('style'); let k = -1;
  const go = () => { if (!q.isConnected || !q.classList.contains('on')) return f.setAttribute('style', was); const n = Math.floor((q.currentTime / (q.duration || 4)) * 40) % 40; if (n !== k) { k = n; f.style.setProperty('--m', `url('${at}')`); f.style.maskSize = f.style.webkitMaskSize = '800% 500%'; f.style.maskPosition = f.style.webkitMaskPosition = `${((n % 8) / 7) * 100}% ${(Math.floor(n / 8) / 4) * 100}%`; } requestAnimationFrame(go); }; go();
}
let live = null;
function move(b) { // b: the small card to play, or null
  if (b === live && (!b || b.querySelector('video'))) return; const v = live?.querySelector('video'); live = b; if (v) { v.classList.remove('on'); setTimeout(() => { v.pause(); v.removeAttribute('src'); v.load(); v.remove(); }, 260); }
  const c = b && CARDS.find((q) => q.id === b.dataset.card), at = b?.querySelector('.mc-art img'); if (!at || calm()) return; b.querySelectorAll('video').forEach((q) => q.remove()); at.insertAdjacentHTML('afterend', loop(c, true)); const n = b.querySelector('video'); n.muted = true; n.play().catch(() => {});
}

// ONE CARD, LARGE: it leans with the pointer and turns over at a touch. Under it, what you can do with it: equip it, or take it
// off; with no slot free, first the three it could take the place of. Anywhere else, or Escape, puts it away
let view = null;
function look(c, n, holo) {
  const v = document.createElement('div'); v.className = 'mc-view'; v.setAttribute('role', 'dialog'); v.setAttribute('aria-modal', 'true'); v.setAttribute('aria-label', c.name); v.tabIndex = -1;
  v.innerHTML = `<div class="mc-turn">${card(c, n, 'full', { holo })}<div class="mc full mc-rear l${n}">${back()}</div></div><div class="mc-do"></div><button type="button" class="mc-close" aria-label="Close">✕</button>`; v.querySelector('.mc-art img').insertAdjacentHTML('afterend', loop(c)); move(null); { const q = v.querySelector('video'); if (q) { q.muted = true; q.play().catch(() => {}); } }
  const t = v.firstElementChild, box = v.querySelector('.mc-do'), was = document.activeElement, s = host?.state(); let over = 0;
  const lean = (x, y) => { t.style.transform = `rotateY(${over * 180 + x * 16}deg) rotateX(${-y * 12 * (over % 2 ? -1 : 1)}deg)`; t.style.setProperty('--x', `${50 + x * 60}%`); t.style.setProperty('--y', `${50 + y * 60}%`); }, turn = () => { over++; lean(0, 0); };
  const shut = () => { removeEventListener('keydown', key, true); view = null; v.querySelector('video')?.pause(); v.remove(); const at = was?.isConnected && was !== document.body ? was : [...document.querySelectorAll(`button.mc[data-card="${c.id}"]`)].filter((b) => b.offsetParent && getComputedStyle(b).visibility !== 'hidden').pop(); at?.focus?.({ preventScroll: true }); };
  const btn = (act, txt, cls = '', more = '') => `<button type="button" class="mc-b ${cls}" data-do="${act}" ${more}>${txt}</button>`;
  // MINTING it: what it costs and what it means, then how it goes. text: a stage of it; end: it is over, well or not
  const mintPage = (text = '', end = false) => {
    const q = copyOf(s, c.id), price = q && W.priceOf(c.id, q.holo); v.classList.remove('swap'); v.classList.add('nft');
    box.innerHTML = text ? `<p class="mc-say${end ? '' : ' on'}" role="status">${text}</p>${end ? btn('back', 'Back') : ''}`
      : !price ? `<p>Minting is closed just now.</p>${btn('back', 'Back')}` : `<p>Mint <b>${c.name}</b> as an NFT: <b>${RARITY[c.tier].name}${q.holo ? ', holographic' : ''}</b>, one star.</p><p class="mc-fine">One copy moves from this save to your wallet, and works in your deck while that wallet is connected. Sell the NFT and its star goes with it. The network takes a small fee on top.</p>${btn('mint', `Mint · ${price} GRAM`, 'on')}${btn('back', 'Cancel', 'dim')}`;
    (box.querySelector('button') || v).focus({ preventScroll: true });
  };
  const mintNow = async () => { try { await W.mint(c.id, (t) => v.isConnected && mintPage(t)); if (v.isConnected) mintPage(`${c.name} is in your wallet.`, true); } catch (e) { if (v.isConnected) mintPage(e.message, true); } };
  // (the buttons for it: to mint a copy that is in the save; to sell one that is in the wallet)
  const nftBtns = () => { const q = copyOf(s, c.id), own = W.wallet()?.nfts.find((z) => z.id === c.id && !z.sale); return `${W.canMint() && q && W.prices()?.on && W.priceOf(c.id, q.holo) ? btn('nft', '◈ Mint as NFT') : ''}${own ? btn('sell', '◈ Sell', '', `data-at="${own.address}"`) : ''}`; };
  const say = (full) => {
    const no = host?.busy?.(), D = s && deckOf(s), on = D?.includes(c.id);
    box.innerHTML = !s || !starsOf(s, c.id) ? btn('turn', 'Turn over') : full ? `<p>Your slots are full. Which card should ${c.name} replace?</p><div class="mc-swap">${D.map((id, i) => { const q = CARDS.find((z) => z.id === id); return `<button type="button" class="mc-b" data-do="slot" data-n="${i}"><img src="${ART}${id}-s.webp" alt=""><b>${q.name}</b><small>${cardText(q, starsOf(s, id), isHolo(s, id))}</small></button>`; }).join('')}</div>${btn('back', 'Cancel', 'dim')}`
      : `${no ? `<p>${no}</p>` : n < TOP ? `<p>The next copy makes it <b>${cardText(c, n + 1, holo)}</b></p>` : !holo ? `<p>The next copy makes it holographic: <b>${cardText(c, n, true)}</b></p>` : ''}${on ? btn('off', 'Take off', '', no ? 'disabled' : '') : btn('equip', 'Equip', 'on', no ? 'disabled' : '')}${btn('turn', 'Turn over')}${nftBtns()}`;
    v.classList.remove('nft'); v.classList.toggle('swap', !!full); (box.querySelector('button:not(:disabled)') || v).focus({ preventScroll: true });
  };
  const act = (b) => { const k = b.dataset.do; if (k === 'turn') return turn(); if (k === 'back') return say(); if (k === 'nft') return mintPage(); if (k === 'mint') return mintNow(); if (k === 'sell') return W.sell(b.dataset.at); if (host?.busy?.()) return say(); if (k === 'equip' && !deckOf(s).includes(null)) return say(true);
    if (k === 'off') unequip(s, c.id); else equip(s, c.id, k === 'slot' ? +b.dataset.n : -1); host.changed(k !== 'off'); shut(); };
  const step = (d) => { const L = [...box.querySelectorAll('button:not(:disabled)')]; if (L.length) L[(L.indexOf(document.activeElement) + d + L.length) % L.length].focus(); };
  const key = (e) => { if (e.target.closest?.('[id^="tc-"]') || (W.minting() && document.querySelector('#tc-widget-root')?.textContent.trim())) return; /* (the wallet's own window) */ e.stopImmediatePropagation(); const d = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1, Tab: e.shiftKey ? -1 : 1 }[e.key]; if (e.key === 'Escape') { e.preventDefault(); v.classList.contains('swap') ? say() : shut(); } else if (d) { e.preventDefault(); step(d); } else if ((e.key === 'Enter' || e.key === ' ') && !v.contains(document.activeElement?.closest('button'))) { e.preventDefault(); turn(); } };
  v.addEventListener('pointermove', (e) => { const r = v.getBoundingClientRect(); lean((e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5); });
  v.addEventListener('click', (e) => { e.stopPropagation(); const b = e.target.closest('[data-do]'); if (b) act(b); else if (e.target.closest('.mc-turn')) turn(); else if (!e.target.closest('.mc-do')) shut(); });
  addEventListener('keydown', key, true); document.body.append(v); v.focus({ preventScroll: true }); say(); view = { step, turn, shut: () => (v.classList.contains('swap') ? say() : shut()), press: () => { const b = document.activeElement; if (b && v.contains(b) && b !== v) b.click(); else turn(); } };
}
// a gamepad, while a card is held up (pauseMenu.js). → true: it is ours
export function cardPad({ a, back: b, turn, go }) { if (!view) return false; if (go) view.step(go[0] + go[1] > 0 ? 1 : -1); else if (a) view.press(); else if (turn) view.turn(); else if (b) view.shut(); return true; }
const small = (e) => e.target.closest?.('button.mc[data-card]:not(.big)') || null;
if (typeof document !== 'undefined') {
  document.addEventListener('playing', (e) => { if (e.target.matches?.('.mc-art video')) { e.target.classList.add('on'); follow(e.target); } }, true);
  document.addEventListener('pointerover', (e) => { if (e.pointerType !== 'touch') { const b = small(e); if (b) move(b); else if (live && !live.matches(':focus-visible')) move(small({ target: document.activeElement || document.body })); } });
  document.addEventListener('focusin', (e) => { if (e.target.matches?.(':focus-visible')) move(small(e)); }); // (not for a finger: what it touches opens large, with the large loop)
  document.addEventListener('focusout', (e) => { if (live === e.target && !live.matches(':hover')) move(null); });
  document.addEventListener('click', (e) => { const w = e.target.closest?.('[data-purse]'); if (w) return purseDo(w.dataset.purse, w); const b = e.target.closest?.('button.mc[data-card]'), c = b && CARDS.find((q) => q.id === b.dataset.card); if (c) look(c, +b.dataset.n, b.classList.contains('holo')); });
}
