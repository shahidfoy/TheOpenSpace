import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createRequire } from 'node:module';
import { browserOf, formUrl, gather, pin } from '../src/sim/report.js';

// a stand-in for GitHub's API
let posted = [], list = [], down = false;
const server = http.createServer(async (req, res) => {
  let s = ''; for await (const c of req) s += c;
  const say = (code, o) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (down) return say(500, {});
  if (req.method === 'GET') return say(200, list);
  posted.push({ path: req.url, auth: req.headers.authorization, body: JSON.parse(s) }); return say(201, { number: 7, html_url: 'https://github.com/x/y/issues/7' });
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok)); test.after(() => server.close());
delete process.env.REPORT_DRY; process.env.GITHUB_API_URL = `http://127.0.0.1:${server.address().port}`; process.env.GITHUB_ISSUES_TOKEN = 'test-token';
const { main, issue } = createRequire(import.meta.url)('../functions/packages/reports/send/index.js');
const R = { kind: 'broken', what: 'I fell through the road', place: 'SHIBUYA', lat: 35.6595, lon: 139.7005, facts: [['Doing', 'On foot']] };
const from = (ip, q = R) => main({ ...q, __ow_headers: { 'do-connecting-ip': ip } });

test('a report becomes an issue, with the place pinned', async () => {
  posted = []; const r = await from('1.1.1.1');
  assert.deepEqual(r.body, { ok: true, number: 7, url: 'https://github.com/x/y/issues/7' });
  const { path, auth, body } = posted[0];
  assert.equal(path, '/repos/shahidfoy/TheOpenSpace/issues'); assert.equal(auth, 'Bearer test-token');
  assert.equal(body.title, 'Broken: I fell through the road (SHIBUYA)'); assert.deepEqual(body.labels, ['bug']);
  assert.match(body.body, /mlat=35\.659500&mlon=139\.700500/); assert.match(body.body, /\?drop=35\.659500,139\.700500/); assert.match(body.body, /\| Doing \| On foot \|/);
});
test('what a player writes stays plain text', () => {
  const { title, body } = issue({ ...R, what: '@someone see #12 ![x](https://bad.example/a.png) <img src=x>\n| a | <!-- b', place: 'A\n@b', facts: [['K|', '`x` [y](http://z)']] });
  assert.ok(!/@[a-z]/.test(title + body), 'nobody is notified'); assert.ok(!/#\d/.test(body.split('\n')[0]));
  assert.ok(!/(^|[^\\])<(img|!--(?! sent))/m.test(body)); assert.ok(!body.includes('https://bad')); assert.ok(!body.includes('http://z')); assert.ok(!/[^\\]\]\(\S*(bad|z)/.test(body));
});
test('too little, too much or nonsense is turned away or cut', async () => {
  for (const q of [{}, { ...R, what: '   a ' }, { ...R, kind: 'x' }, { ...R, kind: 'constructor' }, { ...R, what: null }]) assert.equal((await from('2.2.2.2', q)).statusCode, 400);
  const it = issue({ ...R, what: 'x'.repeat(9000), lat: 900, lon: '5', facts: Array.from({ length: 99 }, () => ['k', 'v'.repeat(999)]) });
  assert.ok(it.body.length < 8000); assert.ok(!it.body.includes('Coordinates')); assert.ok(issue({ ...R, facts: 'x' }));
});
test('one address can send only so many, and so can everybody together', async () => {
  const codes = await Promise.all(Array.from({ length: 6 }, () => from('3.3.3.3'))); assert.deepEqual(codes.map((r) => r.statusCode).sort(), [200, 200, 200, 200, 429, 429]);
  posted = []; list = Array.from({ length: 20 }, () => ({ body: 'x <!-- sent from the game -->', created_at: new Date().toISOString() }));
  assert.equal((await from('4.4.4.4')).statusCode, 429); assert.equal(posted.length, 0);
  list = list.map((i) => ({ ...i, created_at: '2020-01-01T00:00:00Z' })); assert.equal((await from('4.4.4.4')).statusCode, 200); list = [];
});
test('with GitHub down, no token, or in development, it says so and files nothing', async () => {
  posted = []; down = true; for (let i = 0; i < 6; i++) assert.equal((await from('5.5.5.5')).statusCode, 502); down = false; // (a try that failed is not held against them)
  for (const t of ['', '${GITHUB_ISSUES_TOKEN}']) { process.env.GITHUB_ISSUES_TOKEN = t; assert.deepEqual((await from('6.6.6.6')).body, { error: 'off' }); } process.env.GITHUB_ISSUES_TOKEN = 'test-token';
  process.env.REPORT_DRY = '1'; assert.equal((await from('7.7.7.7')).body.dry, true); delete process.env.REPORT_DRY; assert.equal(posted.length, 0);
});

const app = (o) => ({ state: { presence: 'earth' }, quality: 'high', auto: true, fps: 58.6, ...o });
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
test('on a street it takes down the place, the pin and what you were doing', () => {
  const r = gather(app({ mode: 'earth', hud: { placeNow: { name: 'SHIBUYA' } }, earthView: { info: { lat: 35.6595, lon: 139.7005, agl: 1.71, onFoot: true, local: '13:05 local solar time' }, walk: { active: true, ctrl: { pos: { x: 1, y: 2, z: 3 } } }, gps: { places: () => [{ name: 'Lawson' }] } } }), { ua: UA, width: 1600, height: 800, version: '1.2.3' }), F = Object.fromEntries(r.facts);
  assert.equal(r.place, 'SHIBUYA'); assert.equal(pin(r), '35.65950°N 139.70050°E'); assert.equal(F.Doing, 'On foot'); assert.equal(F.Near, 'Lawson'); assert.equal(F.Browser, 'Chrome 140, Windows'); assert.equal(F.Graphics, 'high (auto), 59 fps'); assert.equal(F['Game version'], '1.2.3');
});
test('aboard Eden, in the menu, and in a place that is in no state to be asked', () => {
  const r = gather(app({ mode: 'ship', shipView: { ctrl: { pos: { x: 1.23, y: 0, z: -4 } }, area: { zoneTitle: () => 'THE GARDEN' } } })); assert.equal(r.place, 'Eden, THE GARDEN'); assert.equal(pin(r), ''); assert.deepEqual(r.facts[0], ['Position', '1.2, 0, -4']);
  assert.equal(gather(app({ mode: 'ship', title: { active: true } })).place, 'Start menu');
  const w = console.warn; console.warn = () => {}; assert.equal(gather(app({ mode: 'surface' })).place, 'surface'); console.warn = w;
});
test('the way round by GitHub fills in the right form', () => {
  const r = { place: 'SHIBUYA', lat: 1, lon: 2, facts: [['Doing', 'On foot']] }, u = new URL(formUrl({ ...r, kind: 'broken', what: 'It & that' }));
  assert.equal(u.searchParams.get('template'), 'bug_report.yml'); assert.equal(u.searchParams.get('what'), 'It & that'); assert.match(u.searchParams.get('extra'), /1\.000000,2\.000000/);
  assert.equal(new URL(formUrl({ ...r, kind: 'idea', what: 'x' })).searchParams.get('template'), 'feature_request.yml'); assert.equal(browserOf('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1'), 'Safari 18, iOS');
});
