import { CARD_IDS, localOf } from './vending.js';

// THE CARDS IN YOUR WALLET (data/mint.js: as NFTs), as the save keeps them, for the deck to work with no network: vault = {
//   wallet: whose, or null    nfts: [{ id, holo, address, sale }] what it held when last asked, at: when
//   due: [{ mint, id, holo, pay, at, over, done, wallet }] the mints on their way
//   has: { id: [plain, holographic] } the sum of it, which is what starsOf() reads (data/vending.js) }
// A MINT moves one copy out of the save and into the wallet. It is written down before the wallet is asked (so a page that closes in
// the middle knows of it afterwards), and the copy only leaves the save once the payment is confirmed. From then until Tamamo's
// index knows the new NFT (half a minute), the entry itself stands for it, so that no star goes out in between.
const SOON = 60 * 60e3, LATE = 30 * 60e3; // (an NFT never seen by then is not in that wallet; an expired payment is asked after for so long, in case the transfer came at the last moment)
export const vaultOf = (s) => { const v = (s.vault ||= {}); v.wallet ??= null; v.nfts ||= []; v.due ||= []; v.has ||= {}; return v; };
function count(v) {
  const H = {}, add = ({ id, holo }) => { (H[id] ||= [0, 0])[holo ? 1 : 0]++; }; for (const n of v.nfts) if (!n.sale) add(n); // (one up for sale is the market's, until it is sold or taken back)
  for (const d of v.due) if (d.done && v.wallet && same(d.wallet, v.wallet)) add(d); v.has = H;
}
const same = (a, b) => !a || a === b; // (a payment may not say who paid it: then it was the wallet at hand)
// (an address is written in several ways: a wallet says 0:<hex>, Tamamo UQ…, and only the first is kept)
export const raw = (a) => { if (!a || a.includes(':')) return a ? a.toLowerCase() : null; try { const b = Uint8Array.from(atob(a.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)); return b.length === 36 ? `${(b[1] << 24) >> 24}:${[...b.slice(2, 34)].map((x) => x.toString(16).padStart(2, '0')).join('')}` : null; } catch { return null; } };
// (and as its owner knows it: UQ…)
export function friendly(a) {
  const [wc, hex] = a.split(':'), b = [0x51, +wc & 255, ...hex.match(/../g).map((x) => parseInt(x, 16))]; let c = 0; for (const x of b) { c ^= x << 8; for (let i = 0; i < 8; i++) c = (c & 0x8000 ? (c << 1) ^ 0x1021 : c << 1) & 0xffff; }
  return btoa(String.fromCharCode(...b, c >> 8, c & 255)).replace(/\+/g, '-').replace(/\//g, '_');
}
export function setWallet(s, address) { const wallet = raw(address), v = vaultOf(s); if (v.wallet === wallet) return false; v.wallet = wallet; v.nfts = []; v.at = 0; count(v); return true; }
// what the wallet holds now. → whether anything is different
export function sync(s, items, now = Date.now()) {
  const v = vaultOf(s), was = JSON.stringify(v.has), old = new Set(v.nfts.map((n) => n.address)), list = items.filter((n) => CARD_IDS.has(n.id));
  for (const n of list) if (!old.has(n.address)) { const i = v.due.findIndex((d) => d.done && same(d.wallet, v.wallet) && d.id === n.id && d.holo === n.holo && !d.old?.includes(n.address)); if (i >= 0) v.due.splice(i, 1); }
  v.due = v.due.filter((d) => !d.done || now - d.done < SOON); v.nfts = list.map(({ id, holo, address, sale }) => ({ id, holo: !!holo, address, sale: !!sale })); v.at = now; count(v); return JSON.stringify(v.has) !== was;
}
// the copy of a card that would be minted now: { id, holo }, the holographic one first, or null when none of yours is in the save
export const copyOf = (s, id) => (localOf(s, id) ? { id, holo: !!s.holo?.[id] } : null);
// a mint of it: the one begun already, where it can still be paid, or a new one. null: no copy to mint
export function begin(s, id, mint, now = Date.now()) {
  const v = vaultOf(s), c = copyOf(s, id); if (!c) return null; const on = v.due.find((d) => d.id === id && d.holo === c.holo && !d.done && !d.over); if (on) return on;
  const d = { mint, ...c, pay: null, at: now }; v.due.push(d); return d;
}
export function drop(s, mint) { const v = vaultOf(s); v.due = v.due.filter((d) => d.mint !== mint); }
// how its payment stands: the copy leaves the save when it is paid. → 'done' (only the once), 'open', or 'gone'
export function settle(s, mint, status, wallet, now = Date.now()) {
  const v = vaultOf(s), d = v.due.find((q) => q.mint === mint); if (!d || d.done) return 'gone';
  if (status === 'confirmed') {
    const n = localOf(s, d.id); if (n > 1) s.cards[d.id] = n - 1; else if (s.cards) delete s.cards[d.id]; if (d.holo && s.holo) delete s.holo[d.id];
    d.done = now; d.wallet = raw(wallet) || v.wallet; d.old = v.nfts.filter((q) => q.id === d.id).map((q) => q.address); d.pay = null; count(v); return 'done';
  }
  if (status === 'failed' || status === 'cancelled' || (status === 'expired' && now - d.at > LATE)) { drop(s, mint); return 'gone'; }
  if (status === 'expired') d.over = true; return 'open';
}
