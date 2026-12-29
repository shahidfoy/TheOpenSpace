// A STATION ACROSS TWO MAP TILES (src/render/osm/under/field.js): its floor and walls meet at the edge, with no slit between
import assert from 'node:assert/strict';
import { Field, meeting, oneSided } from '../src/render/osm/under/field.js';

const N = 16384, CIRC = 40075016.686, lat = (y) => Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / N))), size = (y) => (CIRC * Math.cos(lat(y))) / N, turn = (y) => ((2 * Math.PI) / N) * Math.sin(lat(y));
const meet = (y) => meeting(size(y), size(y - 1), size(y + 1), turn(y));
// a tile's point, seen from tile (0, y): the next ones lie against it by the middle of the edge they share
const east = (y, x, z) => { const S = size(y), a = turn(y), u = x, v = z - S / 2; return [S + u * Math.cos(a) + v * Math.sin(a), S / 2 - u * Math.sin(a) + v * Math.cos(a)]; }; // (north of the equator they overlap at the north end: a tile is as wide as its middle)
const south = (y, x, z) => [x + (size(y) - size(y + 1)) / 2, size(y) + z];
for (const y of [6452, 5638, 9833]) { // Shibuya, Paris, Sydney
  const S = size(y), m = meet(y); let apart = 0;
  for (const f of [0.01, 0.25, 0.5, 0.875, 0.98]) {
    const own = m(S, f * S), next = east(y, ...m(0, f * S)); apart = Math.max(apart, Math.abs(east(y, 0, f * S)[0] - S));
    assert.ok(own[0] - next[0] > 0 && own[0] - next[0] < 0.01, `row ${y}, ${f} down the east edge: ${own[0] - next[0]}`); assert.ok(Math.abs(own[1] - next[1]) < 0.005);
    const S2 = size(y + 1), a = m(f * S, S), b = south(y, ...meet(y + 1)(f * S2, 0));
    assert.ok(a[1] - b[1] > 0 && a[1] - b[1] < 0.01 && Math.abs(a[0] - b[0]) < 0.005, `row ${y}, ${f} along the south edge`);
  }
  assert.ok(apart > 0.15, 'they were that far apart');
  assert.deepEqual(m(S / 2, S / 3), [S / 2, S / 3], 'nothing else moves');
}

// a passage over the edge: the next tile's floor is known for the light, but is not built twice
const S = 600, F = new Field(S, () => 20); F.put([[560, 300], [640, 300]], 3);
const g = F.trace((P) => P.forEach(([x]) => assert.ok(x < S + 1e-6, 'no floor beyond the edge'))); let r; while (!(r = g.next()).done);
assert.ok(r.value.length >= 2 && r.value.every(([a, , b]) => Math.max(a, b) < S + 1e-6));
const W = new Float32Array(32 * 32 * 4); F.window(590, 284, 32, W); assert.ok(W[(16 * 32 + 14) * 4 + 3] < -2, 'the reflections go on into the next tile');
// the walls' joints: both are counted from the edge
for (const [ax, , bx, , at] of r.value) { const e = ax > S - 1e-3 ? at : bx > S - 1e-3 ? at + (bx - ax) : null; if (e != null) assert.ok(Math.abs(e) < 0.1, `counted from the edge: ${e}`); }

// a passage the next tile has none of is walled off at the edge; where both have it there is nothing in the way
const A = new Field(S, () => 20), B = new Field(S, () => 20); A.put([[560, 100], [640, 100]], 3); B.put([[-40, 100], [40, 100]], 3); A.put([[560, 401], [599, 401]], 5); A.put([[300, 560], [300, 640]], 2);
const near = (R, W) => { assert.equal(R.length, W.length, JSON.stringify(R)); R.forEach(([a, b], i) => assert.ok(Math.abs(a - W[i][0]) < 0.4 && Math.abs(b - W[i][1]) < 0.4, `${a}-${b}`)); };
near(oneSided(A, B, true, true), [[396, 406]]); near(oneSided(B, A, true, false), []); near(oneSided(A, B, false, true), [[298, 302]]); near(oneSided(A, null, true, true), [[97, 103], [396, 406]]);
console.log('meeting: ok');
