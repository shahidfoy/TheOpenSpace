// Mythics cards as NFTs, by way of Tamamo (DigitalOcean Function, served at /api/cards/mint). A card's payment is made here, with
// the secret key, because Tamamo sells these items to nobody but the game's server (serverOnly): the page then has the wallet pay
// it, and the payment itself mints the card to that wallet.
//   { op: 'shop' }             what minting costs now, as it is set in Tamamo's dashboard
//       -> { on: true, key, live, prices: { mythic_moon: '12', ... } }   (key: the publishable one), or { on: false }
//   { op: 'start', sku, mint } a payment for one card; mint: the page's own random id, so that asking twice is one payment
//       -> { id, clientSecret }
//   { op: 'check', id }        how a payment stands -> { status, sku, wallet }
//   { op: 'wallet', owner }    the cards a wallet holds -> { items: [{ sku, address, sale }] }   (sale: it is up for sale)
// Which cards somebody has FOUND only their own save knows, so this cannot check it: what keeps a card scarce is its price.
// Off, and no harm done, until TAMAMO_SECRET_KEY and TAMAMO_PUBLISHABLE_KEY are set, both of the same mode (docs/CARD_NFTS.md).
const BASE = process.env.TAMAMO_URL || 'https://tamamogram.com', UA = 'TheOpenSpace-cards/1.0', GAME = process.env.TAMAMO_GAME || 'the-open-space', TTL = 60 * 1000;
const SKU = /^mythic_[a-z]{2,12}(_holo)?$/, MODE = /^tm_(test|live)_/;
let had = null; // { at, prices }

const keys = () => { const secret = process.env.TAMAMO_SECRET_KEY || '', open = process.env.TAMAMO_PUBLISHABLE_KEY || '', a = MODE.exec(secret)?.[1], b = MODE.exec(open)?.[1]; return a && a === b && /^tm_\w+?_sk_/.test(secret) && /^tm_\w+?_pk_/.test(open) ? { secret, open, live: a === 'live' } : null; };
async function call(path, { body, secret, once } = {}) {
  const headers = { 'User-Agent': UA, Accept: 'application/json' }; if (body) headers['Content-Type'] = 'application/json'; if (secret) headers.Authorization = `Bearer ${secret}`; if (once) headers['Idempotency-Key'] = once;
  const r = await fetch(BASE + path, { method: body ? 'POST' : 'GET', headers, body: body && JSON.stringify(body), signal: AbortSignal.timeout(9000) }), said = await r.json().catch(() => null);
  if (!r.ok) throw Object.assign(new Error(`tamamo ${r.status}`), { status: r.status, code: said?.error?.code || said?.code || null }); return said;
}
// (only what really comes out as an NFT, and only what nobody can buy round the game)
async function prices(K) {
  if (had && Date.now() - had.at < TTL) return had.prices;
  const L = (await call('/api/v1/products', { secret: K.secret })).data, P = {};
  for (const p of L) if (SKU.test(p.externalProductId || '') && p.mintAsNft && p.serverOnly && p.priceGram) P[p.externalProductId] = p.priceGram;
  had = { at: Date.now(), prices: P }; return P;
}
const reply = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body });

async function main(q = {}) {
  const K = keys(), { op } = q;
  try {
    if (op === 'shop') { if (!K) return reply(200, { on: false }); const P = await prices(K); return reply(200, Object.keys(P).length ? { on: true, key: K.open, live: K.live, prices: P } : { on: false }); }
    if (op === 'wallet') {
      if (!/^(-?\d:[0-9a-fA-F]{64}|[\w-]{48})$/.test(q.owner || '')) return reply(400, { error: 'owner' });
      const r = await call(`/api/nfts/items?project=${encodeURIComponent(GAME)}&owner=${encodeURIComponent(q.owner)}&limit=100`);
      return reply(200, { items: (r.data || []).filter((n) => SKU.test(n.externalProductId || '')).map((n) => ({ sku: n.externalProductId, address: n.address, sale: !!n.listing })) });
    }
    if (op !== 'start' && op !== 'check') return reply(400, { error: 'op' });
    if (!K) return reply(503, { error: 'off' });
    if (op === 'check') {
      if (!/^pay_\w{8,64}$/.test(q.id || '')) return reply(400, { error: 'id' });
      const p = await call(`/api/v1/payments/${q.id}`, { secret: K.secret }); return reply(200, { status: p.status, sku: p.externalProductId, wallet: p.nft?.buyer || p.transaction?.payer || null });
    }
    if (!SKU.test(q.sku || '') || !/^[\w-]{16,64}$/.test(q.mint || '')) return reply(400, { error: 'card' });
    if (!(await prices(K))[q.sku]) return reply(409, { error: 'off' });
    const p = await call('/api/v1/payments', { secret: K.secret, once: `card-${q.mint}`, body: { externalProductId: q.sku } });
    if (!p.nft) { await call(`/api/v1/payments/${p.id}/cancel`, { secret: K.secret, body: {} }).catch(() => {}); return reply(409, { error: 'off' }); } // (no collection yet: it would be paid for and not minted)
    return reply(200, { id: p.id, clientSecret: p.clientSecret });
  } catch (e) { return reply(e.status === 429 ? 429 : 502, { error: e.status === 429 ? 'busy' : 'tamamo', code: e.code || null }); }
}
module.exports = { main };
