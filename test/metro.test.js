// THE METRO'S OWN PARTS: which city builds how, whose trains run where, bends eased, signs that point the right way
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { metroStyle, lining } from '../src/render/osm/metroStyle.js';
import { easeBends } from '../src/render/osm/easeBends.js';
import { bound, arrowFor } from '../src/render/osm/under/wayfinding.js';
import { fleetAt, inJapan, FLEETS } from '../src/data/fleets.js';
import { setFast, onFastLine } from '../src/render/osm/fastLines.js';
import { isFast, carDoors } from '../src/render/osm/trainCars.js';

for (const [lat, lon, want] of [[51.515, -0.14, 'ring'], [48.867, 2.363, 'vault'], [40.752, -73.977, 'steel'], [35.665, 139.712, 'box'], [undefined, undefined, 'box']]) assert.equal(metroStyle({ lat, lon }), want);
for (const style of ['ring', 'vault']) { const P = lining(style, 2.7, 0, 5.15); assert.ok(P.length > 4 && P.flat().every(Number.isFinite), style); }

{ // a corner of 36 degrees: rounded, both ends where they were, no point far from the map's line
  const P = [], a = (36 * Math.PI) / 180; let s = 0;
  for (let i = -20; i <= 20; i++) { P.push({ x: 500 + (i < 0 ? i * 6 : i * 6 * Math.cos(a)), z: 500 + (i < 0 ? 0 : i * 6 * Math.sin(a)), s }); s += 6; }
  const Q = easeBends(P, 2000), turn = (L) => { let m = 0; for (let i = 1; i < L.length - 1; i++) { const u = Math.atan2(L[i].z - L[i - 1].z, L[i].x - L[i - 1].x), v = Math.atan2(L[i + 1].z - L[i].z, L[i + 1].x - L[i].x); m = Math.max(m, Math.abs(v - u) * 57.3); } return m; };
  assert.ok(turn(P) > 35 && turn(Q) < 12, `eased to ${turn(Q)}`);
  assert.deepEqual([Q[0].x, Q[40].x, Q[40].z], [P[0].x, P[40].x, P[40].z]);
  assert.ok(Q.every((q, i) => Math.hypot(q.x - P[i].x, q.z - P[i].z) < 2.41 && (!i || q.s > Q[i - 1].s)));
  const L = P.map((p, i) => ({ x: i * 6, z: 9, s: i * 6 })); assert.equal(easeBends(L, 2000), L, 'a straight line is left as it is');
}
// x east, z south: a train going up the map is northbound; what lies to the right of the way you face is to the right
assert.equal(bound('ring', 0, -1), 'Northbound'); assert.equal(bound('steel', 0, 1), 'Downtown'); assert.equal(bound('ring', 1, 0), 'Eastbound');
assert.equal(arrowFor(0, -1, 0, -1), 0); assert.equal(Math.sign(arrowFor(0, -1, 1, 0)), 1); assert.equal(Math.sign(arrowFor(0, -1, -1, 0)), -1);

assert.ok(inJapan(35.68, 139.76) && !inJapan(37.55, 126.97) && !inJapan(48.86, 2.35));
const names = [[51.515, -0.14], [48.867, 2.363], [40.752, -73.977], [52.52, 13.4]].map(([a, b]) => fleetAt(a, b, 'metro')?.name); assert.ok(names.every(Boolean) && new Set(names).size === 4, `${names}`);
assert.ok(FLEETS.length > 10); assert.ok(isFast({ kind: 'hsr' }) && !isFast({ kind: 'emu' }));

const F = JSON.parse(readFileSync(new URL('../public/rail/fast.json', import.meta.url))); setFast(F.lines || F);
assert.ok(!onFastLine(51.515, -0.14), 'no bullet train under Oxford Circus'); assert.ok(!onFastLine(40.752, -73.977), 'nor under Grand Central');
{ let on = 0; for (let a = 46.3; a < 46.9; a += 0.1) for (let b = 4.2; b < 5; b += 0.0003) if (onFastLine(a, b)) { on++; break; } assert.ok(on >= 5, 'the line from Paris to Lyon runs through Burgundy'); }
assert.equal(fleetAt(35.68, 139.76, 'fast'), null);
console.log('metro: ok');
