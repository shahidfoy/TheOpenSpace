import { emit } from '../sim/state.js';
import { inTelegram, tg } from '../telegram.js';
import { CARDS } from '../data/vending.js';
import { ofSku, sku } from '../data/mint.js';
import { begin, drop, friendly, setWallet, settle, sync, vaultOf } from '../data/vault.js';

// YOUR CARDS AS NFTS, the page's half: what minting costs, the wallet, and the mint itself (functions/packages/cards/mint makes the
// payment; data/vault.js keeps the count; ui/mythics.js has the buttons). The wallet's own code is half a megabyte, so it is fetched
// when somebody asks for a wallet, and not before: a deck with NFTs in it starts from what the save remembers.
const API = '/api/cards/mint', SITE = 'https://tamamogram.com';
const ask = async (body) => { const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) }), said = await r.json().catch(() => null); if (!r.ok || !said) throw Object.assign(new Error(`cards ${r.status}`), { status: r.status, code: said?.error }); return said; };
let app = null, shop = null, asked = 0, ui = null, asking = null, seen = 0;
const told = () => { emit('changed'); app?.hud?.renderSheet?.(); };
const keep = () => { app?.save?.(); told(); };

// what minting costs: null until Tamamo has said, { on: false } where it is not set up (and then nothing of this shows)
export function prices() {
  if (app && (!shop || Date.now() - asked > 5 * 60e3) && Date.now() - asked > 30e3) { asked = Date.now(); const was = JSON.stringify(shop); ask({ op: 'shop' }).then((r) => { shop = r; if (JSON.stringify(r) !== was) told(); }).catch(() => {}); }
  return shop;
}
export const priceOf = (id, holo) => shop?.prices?.[sku(id, holo)] || null;
export const canMint = () => !inTelegram; // (Telegram wants digital goods paid in its Stars, and Tamamo's SDK refuses there too)
export const wallet = () => (app ? vaultOf(app.state) : null);
export const short = (raw) => { const a = friendly(raw); return `${a.slice(0, 4)}…${a.slice(-4)}`; };
// where a card is sold: its page on Tamamogram, where its owner names a price
export function sell(address) { const url = `${SITE}/nfts/${encodeURIComponent(address)}`; if (inTelegram && tg.openLink) tg.openLink(url); else window.open(url, '_blank', 'noopener'); }

// what the wallet holds, and how the mints stand that were on their way. Quiet: with no network the save's word stands
export function refresh() {
  if (asking) return asking; const s = app.state, v = vaultOf(s);
  return (asking = (async () => {
    let any = false;
    for (const d of [...v.due]) if (!d.done && d !== now) { if (!d.pay) { drop(s, d.mint); continue; } try { const r = await ask({ op: 'check', id: d.pay }); if (settle(s, d.mint, r.status, r.wallet) === 'done') { any = true; if (!v.wallet && r.wallet) setWallet(s, r.wallet); } } catch { /* (next time) */ } }
    const who = v.wallet; if (who) { const { items } = await ask({ op: 'wallet', owner: who }); if (v.wallet === who) any = sync(s, items.flatMap((n) => { const c = ofSku(n.sku); return c ? [{ ...c, address: n.address, sale: n.sale }] : []; })) || any; }
    seen = Date.now(); if (any) keep();
  })().catch(() => {}).finally(() => { asking = null; }));
}
// (called when the page is up: main.js. Only who has a wallet or a mint on its way has anything to ask; while one is on its way, often)
export function start(a) {
  app = a; const go = () => { const v = app.state.vault; if (!v || document.hidden) return; const t = Date.now(); if (v.due?.length ? t - seen > 20e3 : v.wallet && t - seen > 5 * 60e3) refresh(); };
  go(); setInterval(go, 10e3);
}

async function connectUi() {
  const [{ TonConnectUI }, sdk] = await Promise.all([import('@tonconnect/ui'), import('@tamamo/sdk')]);
  if (!ui) { ui = new TonConnectUI({ manifestUrl: new URL('/tonconnect-manifest.json', location.origin).href, analytics: { mode: 'off' } }); await ui.connectionRestored.catch(() => {}); } return { ui, sdk };
}
export async function connect() {
  const { ui: u, sdk } = await connectUi(), a = await sdk.tonConnectWallet(u).connect(); setWallet(app.state, a.address); await refresh(); keep(); return a.address;
}
export async function disconnect() { setWallet(app.state, null); keep(); try { const { ui: u } = await connectUi(); if (u.connected) await u.disconnect(); } catch { /* (it is forgotten here in any case) */ } }

// ONE COPY OF A CARD INTO THE WALLET. say(text): how it goes. → true when it is there; throws what to tell the player
let busy = false, now = null; export const minting = () => busy;
const STAGES = { creating_payment: 'Getting the card ready…', connecting_wallet: 'Choose your wallet.', awaiting_wallet_confirmation: 'Approve it in your wallet.', processing: 'Minting. It takes about half a minute.', confirmed: 'Minted.' };
export async function mint(id, say = () => {}) {
  if (busy) throw new Error('One card at a time.'); busy = true; const s = app.state; let d = null, sdk = null; // (now: the one the page itself is at, which refresh() leaves to it)
  try {
    say(STAGES.creating_payment); if (vaultOf(s).due.some((q) => !q.done && q.pay)) await refresh();
    d = begin(s, id, crypto.randomUUID()); if (!d) throw new Error(`No copy of ${CARDS.find((c) => c.id === id).name} is left in this save.`);
    now = d; const pay = await ask({ op: 'start', sku: sku(id, d.holo), mint: d.mint }).catch((e) => { throw new Error(e.code === 'off' ? 'Minting is closed just now.' : e.code === 'busy' ? 'Too many at once. Try again in a minute.' : 'Tamamo does not answer. Try again in a minute.'); });
    d.pay = pay.id; keep(); const w = await connectUi(); sdk = w.sdk;
    await new sdk.Tamamo({ publishableKey: shop.key, tonConnectUI: w.ui }).purchase({ payment: pay, onStage: (k) => { if (STAGES[k]) say(STAGES[k]); } });
    const a = w.ui.account?.address; if (a) setWallet(s, a); settle(s, d.mint, 'confirmed', a); keep(); now = null; setTimeout(refresh, 15e3); return true;
  } catch (e) {
    now = null; if (d && !d.pay) drop(s, d.mint); else if (d) { await asking; await refresh(); if (d.done) return true; } // (called off, or still to come: its payment says which)
    throw sdk && e instanceof sdk.TamamoError ? new Error(e.playerMessage) : e;
  } finally { busy = false; now = null; }
}
