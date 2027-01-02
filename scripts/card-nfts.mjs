// The twenty-four Mythics NFTs, set up as items of the game on Tamamo (src/data/mint.js, nft/mythics): made where they are missing,
// put right where they differ, and left alone where they are as they should be, so it can be run again at any time.
//   node scripts/card-nfts.mjs              says what it would do, and changes nothing
//   node scripts/card-nfts.mjs --go         does it
//   --prices   puts the prices back to those of mint.js too (else a price set in the dashboard stays)
//   --art      sends the pictures and the videos again (else only to an item that has none)
// It needs TAMAMO_SESSION, in the environment or .env.local: your own dashboard session, since minting is for a game's owner to decide and no API
// key may. docs/CARD_NFTS.md says where to find it. It is as good as your password while it lasts: never commit it or paste it
// anywhere. TAMAMO_URL and TAMAMO_GAME: another Tamamo, another game.
import fs from 'node:fs';
import { SKUS, nft } from '../src/data/mint.js';
const has = (f) => process.argv.includes(f), GO = has('--go');
if (!process.env.TAMAMO_SESSION) try { process.loadEnvFile('.env.local'); } catch { /* (none) */ }
const { TAMAMO_SESSION: KEY, TAMAMO_URL: BASE = 'https://tamamogram.com', TAMAMO_GAME: GAME = 'the-open-space' } = process.env, AT = `${BASE}/api/v1/dashboard/projects/${GAME}/products`;
if (!KEY) { console.error('Set TAMAMO_SESSION first (docs/CARD_NFTS.md).'); process.exit(1); }
async function call(path, body) {
  const form = body instanceof FormData, r = await fetch(AT + path, { method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${KEY}`, 'User-Agent': 'TheOpenSpace-cards/1.0', ...(body && !form ? { 'Content-Type': 'application/json' } : {}) }, body: form ? body : body && JSON.stringify(body) });
  if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 300)}${r.status === 401 ? '\nThe session has run out: sign in on Tamamo and take the new one.' : ''}`); return r.json();
}
const send = (path, part, file, type) => { const f = new FormData(); f.append(part, new Blob([fs.readFileSync(file)], { type }), file.split('/').pop()); return call(path, f); };
const flat = (o) => JSON.stringify(o && typeof o === 'object' ? Object.keys(o).sort().map((k) => [k, flat(o[k])]) : o ?? null);
try {
  const had = new Map((await call('')).map((p) => [p.externalProductId, p])); let n = 0;
  for (const k of SKUS) {
    const { files, priceGram, ...want } = nft(k); let p = had.get(k); const todo = [];
    const body = { ...want, mintAsNft: true, serverOnly: true };
    if (!p) { todo.push(`new, ${priceGram} GRAM`); if (GO) p = await call('', { ...body, priceGram }); }
    else {
      const price = has('--prices') && Number(p.priceGram) !== Number(priceGram), off = Object.keys(body).filter((q) => flat(p[q]) !== flat(body[q])); if (price) off.push('price');
      if (off.length) { todo.push(`changes ${off.join(', ')}`); if (GO) p = await call(`/${p.id}`, { ...body, ...(price ? { priceGram } : {}) }); }
    }
    if (has('--art') || !p?.imageUrl) { todo.push('picture'); if (GO) await send(`/${p.id}/image`, 'image', files.image, 'image/jpeg'); }
    if (has('--art') || p?.nft?.animationType !== 'video') { todo.push('video'); if (GO) await send(`/${p.id}/nft/animation`, 'animation', files.animation, 'video/mp4'); }
    if (todo.length) n++; console.log(k.padEnd(22), todo.join(' · ') || 'as it should be', p && !todo[0]?.startsWith('new') ? `(${p.priceGram} GRAM)` : '');
  }
  console.log(GO ? `${n} of ${SKUS.length} set up.` : n ? `${n} of ${SKUS.length} to do. Nothing is changed yet: --go does it.` : 'Nothing to do.');
} catch (e) { console.error(e.message); process.exitCode = 1; }
