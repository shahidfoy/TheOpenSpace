// A CARD AS AN NFT: the whole card, as the game draws it (ui/mythics.js), turning a little in the light with its loop playing in it.
// Square, so that no wallet or market cuts anything off. One copy of a card is one star, and that is what is shown.
import { card } from '/src/ui/mythics.js';
import { CARDS, SCHOOLS, STATS } from '/src/data/vending.js';
const S = document.getElementById('stage'), C = document.getElementById('card'); let img = null;
window.IDS = CARDS.map((c) => c.id);
window.deal = async (id, holo) => {
  const c = CARDS.find((q) => q.id === id), [, , deep, bright] = SCHOOLS[STATS.find((k) => c[k])]; S.className = holo ? 'holo' : ''; S.style.setProperty('--k', deep); S.style.setProperty('--b', bright);
  C.innerHTML = card(c, 1, 'full', { holo }); img = C.querySelector('.mc-art img'); img.loading = 'eager'; await img.decode(); await new Promise((k) => setTimeout(k, 400)); await document.fonts.ready;
  for (const f of ['800 30px Cinzel', '700 20px "EB Garamond"']) if (!document.fonts.check(f)) throw new Error(`no ${f}`);
};
// t: 0 to 1, round again without a seam. frame: the loop's own picture of that moment; mask: where its foil shines (nft-masks.py)
window.moment = async (t, frame, mask) => { const a = Math.sin(t * 2 * Math.PI), b = Math.sin(t * 4 * Math.PI); img.src = frame; await img.decode(); if (mask) { const q = new Image(); q.src = mask; await q.decode(); C.querySelector('.mc-holo').style.setProperty('--m', `url('${mask}')`); } C.style.transform = `rotateY(${a * 9}deg) rotateX(${b * 2.5}deg)`; C.style.setProperty('--x', `${50 + a * 42}%`); C.style.setProperty('--y', `${50 + b * 20}%`); S.style.setProperty('--turn', 210 + a * 30); await new Promise((k) => requestAnimationFrame(() => requestAnimationFrame(k))); };
window.ready = true;
