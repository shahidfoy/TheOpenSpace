import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import { CARDS, RARITY, deckOf, draw, equip, isHolo, localOf, starsOf } from '../src/data/vending.js';
import { PRICES, SKUS, nft, ofSku, sku } from '../src/data/mint.js';
import { begin, copyOf, drop, friendly, raw, setWallet, settle, sync, vaultOf } from '../src/data/vault.js';

const A = '0:' + 'ab'.repeat(32), B = '0:' + 'cd'.repeat(32);
// ---- the twenty-four
test('every card has its two NFTs, each with its own rarity, price, picture and video', () => {
  assert.equal(SKUS.length, CARDS.length * 2); const names = new Set();
  for (const c of CARDS) for (const holo of [false, true]) {
    const k = sku(c.id, holo), n = nft(k), T = n.metadata.nftAttributes; assert.deepEqual(ofSku(k), { id: c.id, holo }); names.add(n.name);
    assert.equal(T.Rarity, RARITY[c.tier].name); assert.equal(T.Card, c.name); assert.equal(T.Finish, holo ? 'Holographic' : 'First edition'); assert.equal(+n.priceGram, PRICES[c.tier] * (holo ? 2 : 1));
    assert.ok(Object.values(T).every((v) => v.length <= 64)); assert.ok(n.description.length <= 500, k); assert.ok(n.files.image.endsWith(`/${c.id}${holo ? '_holo' : ''}.jpg`));
    const v = fs.readFileSync(n.files.animation); assert.equal(v.toString('latin1', 4, 8), 'ftyp'); assert.ok(v.includes('avc1')); assert.ok(v.length < 5 * 1024 * 1024); assert.ok(fs.statSync(n.files.image).size > 10000); assert.ok(fs.statSync(`public/cards/mythics/${c.id}-hs.webp`).size < 250e3);
  }
  assert.equal(names.size, 24); assert.equal(ofSku('mythic_nobody'), null); assert.equal(ofSku('constructor'), null);
});
// ---- the save and the wallet
test('a mint moves one copy from the save to the wallet, and no star goes out while Tamamo finds it', () => {
  const s = { cards: { moon: 2 }, holo: { moon: 1 } }; setWallet(s, A); equip(s, 'moon'); const d = begin(s, 'moon', 'm1', 0); assert.equal(d.holo, true); assert.equal(starsOf(s, 'moon'), 2);
  assert.equal(settle(s, 'm1', 'confirmed', A, 1000), 'done'); assert.equal(settle(s, 'm1', 'confirmed', A, 1000), 'gone'); // (once)
  assert.equal(localOf(s, 'moon'), 1); assert.equal(s.holo.moon, undefined); assert.equal(starsOf(s, 'moon'), 2); assert.ok(isHolo(s, 'moon')); assert.ok(deckOf(s).includes('moon'));
  sync(s, [], 2000); assert.equal(starsOf(s, 'moon'), 2); // (not in its index yet)
  sync(s, [{ id: 'moon', holo: true, address: 'N1' }], 3000); assert.equal(starsOf(s, 'moon'), 2); assert.equal(vaultOf(s).due.length, 0);
  assert.deepEqual(copyOf(s, 'moon'), { id: 'moon', holo: false }); // (the next one is plain)
  sync(s, [], 4000); assert.equal(starsOf(s, 'moon'), 1); assert.equal(isHolo(s, 'moon'), false); // (sold)
});
test('a card sold, or up for sale, leaves the deck; taken back, it counts again', () => {
  const s = { cards: {} }; setWallet(s, A); sync(s, [{ id: 'bath', holo: false, address: 'N1' }]); equip(s, 'bath'); assert.equal(starsOf(s, 'bath'), 1); assert.ok(deckOf(s).includes('bath'));
  sync(s, [{ id: 'bath', holo: false, address: 'N1', sale: true }]); assert.equal(starsOf(s, 'bath'), 0); assert.ok(!deckOf(s).includes('bath')); sync(s, [{ id: 'bath', holo: false, address: 'N1' }]); assert.equal(starsOf(s, 'bath'), 1);
});
test('another computer: an empty save has the cards of the wallet that is connected, and only while it is', () => {
  const s = JSON.parse(JSON.stringify({ cards: {} })); setWallet(s, A); sync(s, [{ id: 'sprint', holo: true, address: 'N1' }, { id: 'sprint', holo: false, address: 'N2' }, { id: 'nobody', holo: false, address: 'N3' }]);
  assert.equal(starsOf(s, 'sprint'), 2); assert.ok(isHolo(s, 'sprint')); assert.equal(copyOf(s, 'sprint'), null); assert.equal(begin(s, 'sprint', 'x'), null); // (what is in the wallet is not minted again)
  setWallet(s, null); assert.equal(starsOf(s, 'sprint'), 0); setWallet(s, B); assert.equal(starsOf(s, 'sprint'), 0);
});
test('the same wallet, however its address is written', () => {
  const b = Buffer.concat([Buffer.from([0x51, 0]), Buffer.from('ab'.repeat(32), 'hex'), Buffer.from([0, 0])]).toString('base64url'); assert.equal(raw(b), A); assert.equal(raw(A.toUpperCase()), A); assert.equal(raw('junk'), null);
  assert.equal(friendly('0:' + '00'.repeat(32)), 'UQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAJKZ'); assert.equal(raw(friendly(B)), B);
  const s = { cards: { moon: 1 } }; setWallet(s, A); begin(s, 'moon', 'm'); settle(s, 'm', 'confirmed', b); assert.equal(starsOf(s, 'moon'), 1); assert.equal(setWallet(s, b), false);
});
test('a mint called off takes nothing; one that ran out is asked after for a while, and a new one can begin', () => {
  const s = { cards: { moon: 1 } }; begin(s, 'moon', 'm1', 0); assert.equal(begin(s, 'moon', 'm2', 0).mint, 'm1'); // (the one begun, not two)
  assert.equal(settle(s, 'm1', 'cancelled', null, 0), 'gone'); assert.equal(localOf(s, 'moon'), 1); begin(s, 'moon', 'm3', 0); assert.equal(settle(s, 'm3', 'expired', null, 6e5), 'open'); assert.equal(begin(s, 'moon', 'm4', 6e5).mint, 'm4');
  assert.equal(settle(s, 'm3', 'confirmed', A, 7e5), 'done'); assert.equal(localOf(s, 'moon'), 0); drop(s, 'm4'); assert.equal(vaultOf(s).due.length, 1);
});
test('the machine counts the cards in the wallet, and puts what it gives in the save', () => {
  const s = { cards: {} }; setWallet(s, A); sync(s, CARDS.flatMap((c) => [0, 1, 2].map((i) => ({ id: c.id, holo: false, address: c.id + i })))); const r = draw(s, () => 0.5); assert.ok(r.shone); assert.equal(localOf(s, r.card.id), 1); assert.equal(r.level, 3); assert.ok(isHolo(s, r.card.id));
  const t = { cards: { moon: 3 } }; for (let i = 0; i < 400; i++) draw(t); for (const c of CARDS) assert.ok(localOf(t, c.id) <= 3);
  const u = { cards: {} }; setWallet(u, A); sync(u, [{ id: 'moon', holo: false, address: 'N' }]); for (let i = 0; i < 400; i++) draw(u); assert.equal(starsOf(u, 'moon'), 3); assert.equal(localOf(u, 'moon'), 2);
});
// ---- the function, and a stand-in for Tamamo
const seen = []; let products = [], nftOn = true, down = false; const pays = new Map();
const server = http.createServer(async (req, res) => {
  let t = ''; for await (const c of req) t += c; const body = t ? JSON.parse(t) : null, say = (code, o) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); }; seen.push({ path: req.url, method: req.method, body, auth: req.headers.authorization, once: req.headers['idempotency-key'] });
  if (down) return say(503, {}); if (req.url === '/api/v1/products') return say(200, { data: products });
  if (req.url === '/api/v1/payments') { const k = req.headers['idempotency-key']; if (!pays.has(k)) pays.set(k, { id: `pay_${String(pays.size).padStart(12, 'a')}`, clientSecret: 'cs', externalProductId: body.externalProductId, status: 'awaiting_wallet', nft: nftOn ? { collection: 'C', buyer: null } : null }); return say(201, pays.get(k)); }
  if (req.url.startsWith('/api/v1/payments/')) return say(200, { status: 'confirmed', externalProductId: 'mythic_moon', clientSecret: null, nft: { buyer: 'UQ' } });
  return say(200, { data: [{ externalProductId: 'mythic_moon_holo', address: 'EQ1', listing: null }, { externalProductId: 'mythic_bath', address: 'EQ2', listing: { price: '1' } }, { externalProductId: 'sword', address: 'EQ3' }] });
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok)); test.after(() => server.close()); process.env.TAMAMO_URL = `http://127.0.0.1:${server.address().port}`;
const SK = 'tm_test_sk_abc', PK = 'tm_test_pk_abc', fresh = () => { const r = createRequire(import.meta.url), p = r.resolve('../functions/packages/cards/mint/index.js'); delete r.cache[p]; seen.length = 0; return r(p).main; };
const keys = (a, b) => { for (const [k, v] of [['TAMAMO_SECRET_KEY', a], ['TAMAMO_PUBLISHABLE_KEY', b]]) if (v) process.env[k] = v; else delete process.env[k]; };
const P = (k, o = {}) => ({ externalProductId: k, priceGram: '12', mintAsNft: true, serverOnly: true, ...o }), M = 'abcdefgh-ijkl-mnop';

test('without keys, or with two that do not go together, minting is off', async () => {
  for (const [a, b] of [[], [SK], [SK, 'tm_live_pk_x'], [PK, SK]]) { keys(a, b); const main = fresh(); assert.deepEqual((await main({ op: 'shop' })).body, { on: false }); assert.equal((await main({ op: 'start', sku: 'mythic_moon', mint: M })).statusCode, 503); assert.equal(seen.length, 0); }
});
test('the prices are Tamamo\'s, of what mints and only the game can sell; the secret key stays here', async () => {
  keys(SK, PK); products = [P('mythic_moon'), P('mythic_bath', { mintAsNft: false }), P('mythic_cuts', { serverOnly: false }), P('sword')]; const main = fresh(), r = await main({ op: 'shop' });
  assert.deepEqual(r.body, { on: true, key: PK, live: false, prices: { mythic_moon: '12' } }); assert.equal(seen[0].auth, `Bearer ${SK}`); assert.ok(!JSON.stringify(r).includes(SK)); products = []; assert.deepEqual((await fresh()({ op: 'shop' })).body, { on: false });
});
test('a mint is one payment however often it is asked for, and none where nothing would be minted', async () => {
  keys(SK, PK); products = [P('mythic_moon')]; const main = fresh(), q = { op: 'start', sku: 'mythic_moon', mint: M }, a = await main(q), b = await main(q); assert.equal(a.statusCode, 200); assert.deepEqual(a.body, b.body); assert.deepEqual(Object.keys(a.body), ['id', 'clientSecret']); assert.equal(seen.find((z) => z.once).once, `card-${M}`);
  assert.equal((await main({ ...q, sku: 'mythic_bath' })).statusCode, 409); nftOn = false; const c = await main({ ...q, mint: M + '2' }); nftOn = true; assert.equal(c.statusCode, 409); assert.ok(seen.at(-1).path.endsWith('/cancel'));
  for (const bad of [{ ...q, sku: 'sword' }, { ...q, sku: '../x' }, { ...q, mint: 'a' }, { op: 'check', id: '../admin' }, { op: 'wallet', owner: 'x&project=y' }, { op: 'nope' }, {}]) assert.equal((await main(bad)).statusCode, 400);
});
test('what a wallet holds, and how a payment stands', async () => {
  keys(); const main = fresh(), r = await main({ op: 'wallet', owner: A }); assert.deepEqual(r.body.items, [{ sku: 'mythic_moon_holo', address: 'EQ1', sale: false }, { sku: 'mythic_bath', address: 'EQ2', sale: true }]); assert.ok(seen[0].path.includes('project=the-open-space')); assert.equal(seen[0].auth, undefined);
  keys(SK, PK); assert.deepEqual((await main({ op: 'check', id: 'pay_abcdefgh12' })).body, { status: 'confirmed', sku: 'mythic_moon', wallet: 'UQ' }); down = true; assert.equal((await main({ op: 'wallet', owner: A })).statusCode, 502); down = false;
});
