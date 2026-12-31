// THE NAVIGATION TABLE, the plain numbers behind it: the globe, day and night, names without a crowd, every world's page, the fleet's orders
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { arc, dayAt, declutter, farText, groundKm, lightTime, offGlobe, onGlobe, subSun, sunHeight, wrapLon } from '../src/ui/navGeo.js';
import { BODIES } from '../src/data/bodies.js';
import { Nav } from '../src/sim/roam.js';
import { partOf, targets, tripOf, whyNot } from '../src/sim/fleetOrders.js';
import * as S from '../src/sim/state.js';

registerHooks({ load: (u, c, next) => u.endsWith('/audio/audio.js') ? { format: 'module', shortCircuit: true, source: 'export const audio = { play() {} };' } : u.endsWith('/render/earthView.js') ? { format: 'module', shortCircuit: true, source: `export ${/const PLACES = \[[^]*?\n\];/.exec(readFileSync(new URL(u), 'utf8'))[0]} export const stormPlaces = () => [];` } : next(u, c) });
const store = {}; globalThis.localStorage ||= { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } };
const { itemOf, spot } = await import('../src/data/navIndex.js');
const { DEST } = await import('../src/data/destinations.js');

for (const [lat, lon] of [[0, 0], [35.7, 139.7], [-33.9, 151.2], [64, -21], [-54, -70]]) { const q = offGlobe(...onGlobe(lat, lon, 2)); assert.ok(Math.abs(q.lat - lat) < 1e-6 && Math.abs(wrapLon(q.lon - lon)) < 1e-6, `${lat} ${lon}`); }
assert.ok(Math.abs(groundKm({ lat: 51.5, lon: -0.1 }, { lat: 48.86, lon: 2.35 }) - 342) < 10); // London to Paris
{ const noon = Date.UTC(2026, 5, 21, 12), s = subSun(noon); assert.ok(Math.abs(s.lat - 23.4) < 0.6 && Math.abs(s.lon) < 2); assert.equal(dayAt({ lat: 10, lon: 0 }, noon), 'Day'); assert.equal(dayAt({ lat: 0, lon: 180 }, noon), 'Night'); assert.ok(sunHeight(s, noon) > 89.9); }
{ const P = arc([0, 0, 1], [1, 0, 0], 0.3, 20); assert.equal(P.length, 21); assert.ok(P.every((p) => Math.hypot(...p) > 0.999)); assert.ok(Math.hypot(...P[10]) > 1.25); }
assert.deepEqual(declutter([{ x: 0, y: 0, w: 40, k: 1 }, { x: 10, y: 5, w: 40, k: 2 }, { x: 10, y: 60, w: 40, k: 3 }]).map((q) => q.k), [1, 3]);
assert.equal(lightTime(299792.458 * 60 * 8), '8 min'); assert.equal(farText(384400), '384,400 km');
for (const b of BODIES) if (b.id !== 'earth') { const it = itemOf(`world:${b.id}`) || itemOf(b.id); assert.ok(it, b.id); const d = it.dest ? DEST[b.id] : spot(it); assert.equal(d.body, b.id); assert.ok(d.options.length && d.desc, b.id); }

{ // a tall root is gone round, a low one stepped over
  const N = (h) => new Nav([[0, -0.2, 0, 10, 0, 10]], { area: [0, 0, 10, 10], start: [1, 0, 1], wood: (x) => (x > 4.5 && x < 5.5 ? h : null) }), low = N(0.15), high = N(1.2), way = [{ x: 1, y: 0, z: 5 }, { x: 9, y: 0, z: 5 }];
  assert.ok(Math.abs(low.height(5, 0, 5) - 0.15) < 0.02); assert.ok(low.route(...way)); assert.equal(high.route(...way), null); assert.ok(high.route(way[0], { x: 3, y: 0, z: 8 }));
}

{ // the fleet's orders
  const s = S.newGame();
  s.ships.push({ id: 71, type: 'seed', status: 'docked', at: 'earth' }, { id: 72, type: 'hauler', status: 'docked', at: 'earth' }); const [seed, haul] = s.ships.slice(-2);
  assert.ok(targets(s, seed).includes('mars') && !targets(s, seed).includes('earth')); assert.deepEqual(targets(s, haul), []); assert.deepEqual(targets(s, null, []), []);
  assert.ok(targets(s, null, [71]).includes('venus')); assert.equal(whyNot(s, seed, 'mars'), ''); assert.ok(whyNot(s, haul, 'mars')); assert.ok(whyNot(s, haul, 'earth')); assert.match(whyNot(s, null, 'moon', []), /the Moon/);
  for (const b of BODIES) for (const [sh, e] of [[seed, []], [haul, []], [null, []], [null, [71]]]) assert.equal(!whyNot(s, sh, b.id, e), targets(s, sh, e).includes(b.id), `${b.id} ${sh?.type}`);
  S.launch(s, 71, 'mars'); assert.equal(tripOf(s, seed).to, 'mars'); assert.equal(whyNot(s, seed, 'venus'), 'Already under way'); assert.equal(partOf({ depart: 0, arrive: 10 }, 5), 0.5); assert.equal(partOf({ depart: 0, arrive: 10 }, 50), 1);
}
