import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createRequire } from 'node:module';
import { Clock } from '../src/ui/plays.js';
import { GAMES, PICKS } from '../src/data/arcades.js';

// a stand-in for Tamamo's API, as services/tamamo-api PlayAnalyticsController has it
const seen = []; let down = false;
const server = http.createServer(async (req, res) => {
  let s = ''; for await (const c of req) s += c; const body = s ? JSON.parse(s) : null, say = (code, o) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(o ? JSON.stringify(o) : ''); };
  seen.push({ path: req.url, body, visitor: req.headers['x-tamamo-visitor'] }); if (down) return say(503);
  if (req.url.startsWith('/api/discovery/games/')) return say(200, req.url.endsWith('/tab-only') ? { launchMode: 'EXTERNAL', launchUrl: 'https://x.example' } : { launchMode: 'IFRAME', launchUrl: 'https://game.example' });
  if (req.url === '/api/discovery/sessions') return say(200, { id: 'abcdefghjkmnpqrs', heartbeatSeconds: 20 });
  if (req.url === '/api/discovery/events') return say(204);
  return req.url.endsWith('/heartbeat') ? say(200, { open: true }) : say(204);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok)); test.after(() => server.close());
process.env.TAMAMO_URL = `http://127.0.0.1:${server.address().port}`; delete process.env.ARCADE_DRY;
const { main } = createRequire(import.meta.url)('../functions/packages/arcade/play/index.js');
const V = 'a'.repeat(32);

test('a play opens a session on Tamamo and counts one launch', async () => {
  seen.length = 0; const r = await main({ op: 'start', slug: 'chickensandy', visitor: V, device: 'MOBILE' });
  assert.deepEqual(r.body, { url: 'https://game.example', id: 'abcdefghjkmnpqrs', every: 20 });
  const s = seen.filter((q) => q.path.endsWith('/sessions')), e = seen.filter((q) => q.path.endsWith('/events'));
  assert.equal(s.length, 1); assert.equal(s[0].body.slug, 'chickensandy'); assert.equal(s[0].body.context.device, 'MOBILE'); assert.equal(s[0].visitor, V);
  assert.equal(e.length, 1); assert.equal(e[0].body.type, 'game_launch'); assert.equal(e[0].body.sessionId, 'abcdefghjkmnpqrs'); assert.equal(e[0].visitor, V);
});
test('time played is passed on, and the end of it', async () => {
  seen.length = 0; assert.deepEqual((await main({ op: 'beat', id: 'abcdefghjkmnpqrs', seconds: 20 })).body, { open: true }); await main({ op: 'end', id: 'abcdefghjkmnpqrs', seconds: 7 });
  assert.deepEqual(seen.map((q) => [q.path, q.body.activeSeconds]), [['/api/discovery/sessions/abcdefghjkmnpqrs/heartbeat', 20], ['/api/discovery/sessions/abcdefghjkmnpqrs/end', 7]]);
});
test('nothing odd is passed on, and nothing at all is counted in development', async () => {
  seen.length = 0; for (const q of [{}, { op: 'start', slug: '../admin' }, { op: 'beat', id: '../../x', seconds: 1 }, { op: 'end', id: 'abcdefghjkmnpqrs', seconds: -5 }, { op: 'beat', id: 'abcdefghjkmnpqrs' }]) assert.equal((await main(q)).statusCode, 400); assert.equal(seen.length, 0);
  process.env.ARCADE_DRY = '1'; const r = await main({ op: 'start', slug: 'smash-karts', visitor: V }); delete process.env.ARCADE_DRY; assert.equal(r.body.url, 'https://game.example'); assert.equal(r.body.id, null); assert.deepEqual(seen.map((q) => q.path), ['/api/discovery/games/smash-karts']);
});
test('a game that can only open in a tab gives no address, and with Tamamo down the cabinet is told so', async () => {
  assert.equal((await main({ op: 'start', slug: 'tab-only' })).body.url, null); down = true; const r = await main({ op: 'start', slug: 'venge-io' }); down = false; assert.equal(r.statusCode, 200); assert.deepEqual(r.body, { url: null, id: null, every: null });
});
test('only time really played counts', () => {
  const c = new Clock(); c.tick(0, true); for (let t = 1000; t <= 10000; t += 1000) c.tick(t, true); assert.equal(c.take(), 10); assert.equal(c.take(), 0);
  c.tick(11000, false); c.tick(60000, false); c.tick(61000, true); c.tick(62500, true); assert.equal(c.take(), 1); c.tick(63000, true); assert.equal(c.take(), 1); // (what is left of a second is kept)
  c.tick(9e6, true); assert.equal(c.take(), 3); // (asleep for hours)
});
test('every game in a cabinet has its name on Tamamo', () => { for (const g of [...GAMES.filter((x) => x.look !== 'random'), ...PICKS]) assert.match(g.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/, g.name); });
