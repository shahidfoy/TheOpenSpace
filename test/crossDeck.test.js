// The surface of a level crossing: one over all its tracks, as high as the road, and none shared with the next street
import assert from 'node:assert';
import { streetsOver, surfaces, toStreets, together } from '../src/render/osm/crossDeck.js';
import { Bin } from '../src/render/osm/overRoad.js';

const street = (pts) => ({ cls: 'minor', hw: 3, pts }), track = (z) => ({ own: true, pts: [-200, z, 200, z + 40] });
// a street north to south, cut in two between the tracks (the second half drawn the other way round), and one 60 m off
const lines = [street([0, -50, 0, 2]), street([0, 50, 0, 2]), street([60, -50, 60, 50])], gnd = () => 10;
const X = [-20, -16].flatMap((z) => streetsOver(track(z), lines, gnd)).map((q) => ({ ...q, g: 1.067 }));
assert.equal(X.length, 4);
const G = together(X);
assert.equal(G.length, 2); assert.ok(G.every((g) => g.length === 2 && Math.abs(g[0].x - g[1].x) < 1e-6 && g[0].rx === g[1].rx && g[0].rz === g[1].rz));

const quads = [], B = new Bin(), leaf = B.leaf.bind(B); B.leaf = (...a) => { quads.push(a); leaf(...a); };
const high = (x, z) => 10.3 + z * 0.02;
const railY = (q, x, z) => high(x, z) + 0.1;
for (const _ of surfaces(B, X, high, null, () => false, railY)) void _;
assert.ok(quads.length > 0);
for (const q of quads) for (const p of q.slice(0, 4)) { assert.ok(p.every(Number.isFinite)); const d = p[1] - high(p[0], p[2]); assert.ok(d > 0 && d < 0.13, 'on the road: ' + d); assert.ok(Math.min(Math.abs(p[0]), Math.abs(p[0] - 60)) < 3.01, 'on its street'); }
// no gap from the first track to the last: along the middle of the street something is drawn all the way
const over = (x, z) => quads.some((q) => { const P = q.slice(0, 4); let c = false; for (let i = 0, j = 3; i < 4; j = i++) if ((P[i][2] > z) !== (P[j][2] > z) && x < ((P[j][0] - P[i][0]) * (z - P[i][2])) / (P[j][2] - P[i][2]) + P[i][0]) c = !c; return c; });
for (let z = -1.2; z < 5; z += 0.23) assert.ok(over(0.31, z), 'closed at ' + z);
// over the pavements beside it as well, as far as they go
const wide = [], C = new Bin(), l2 = C.leaf.bind(C); C.leaf = (...a) => { wide.push(a); l2(...a); };
for (const _ of surfaces(C, X, high, null, (x) => Math.abs(x) < 5 || Math.abs(x - 60) < 3, railY)) void _;
const far = Math.max(...wide.flatMap((q) => q.slice(0, 4).map((p) => p[0])).filter((x) => x < 20)), east = Math.max(...wide.flatMap((q) => q.slice(0, 4).map((p) => p[0])));
assert.ok(far > 4 && far <= 5, 'to the pavement\'s edge: ' + far); assert.ok(east < 63.01, 'none there: ' + east);
// the surface is as high as the rails where they lie over the road, and never under it where they do not
for (const up of [0.3, -0.2]) {
  const D = new Bin(), qs = [], l = D.leaf.bind(D); D.leaf = (...a) => { qs.push(a); l(...a); };
  for (const _ of surfaces(D, X, high, null, () => false, (q, x, z) => high(x, z) + up)) void _;
  const d = qs.flatMap((q) => q.slice(0, 4).map((p) => p[1] - high(p[0], p[2])));
  assert.ok(Math.min(...d) > 0 && Math.abs(Math.max(...d) - (up > 0 ? up + 0.004 : 0.034)) < 0.04, up + ': ' + Math.max(...d));
}
// it waits for the road wherever it asks how high that is
{
  const seen = new Set(), key = (x, z) => Math.floor(x / 4) + ',' + Math.floor(z / 4); let asked = 0;
  for (const _ of surfaces(new Bin(), X, (x, z) => { assert.ok(seen.has(key(x, z)), 'known at ' + x + ', ' + z); return high(x, z); }, null, () => false, railY, (x, z) => { asked++; const k = key(x, z), had = seen.has(k); seen.add(k); return had; })) void _;
  assert.ok(asked > 100);
}
// a track over a street on a slope lies in it from side to side
{
  const P = Array.from({ length: 41 }, (_, i) => ({ x: i * 4 - 80, z: 0, s: i * 4 })), road = (x) => 5 + x * 0.03;
  for (const tx of [1, -1]) { const y = toStreets(P, P.map(() => 4.9), [{ x: 1, z: 0, top: road(1) + 0.115, hw: 5, sin: 1, tx, tz: 0, tilt: 0.03 * tx }]); P.forEach((p, i) => { if (Math.abs(p.x) <= 5) assert.ok(Math.abs(y[i] + 0.2 - road(p.x) - 0.115) < 1e-6, 'in the road at ' + p.x); if (Math.abs(p.x) > 40) assert.equal(y[i], 4.9); }); }
}
console.log('crossDeck: ok');
