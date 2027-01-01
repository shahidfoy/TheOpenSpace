import test from 'node:test';
import assert from 'node:assert/strict';
import { JrPlan } from '../src/render/osm/jr/plan.js';
import { doorways, GINZA_DOORS } from '../src/render/osm/jr/doors.js';
import { inside } from '../src/render/osm/jr/shapes.js';
import { onSeg } from '../src/render/osm/onSeg.js';
import * as GINZA from '../src/data/shibuyaGinza.js';
import { onKeio, RAIL, railY, TRACKS, ISLES, shell } from '../src/data/shibuyaKeio.js';
import { railAt } from '../src/data/shibuyaRail.js';
import { upInHouse, withRamps } from '../src/render/osm/tunnelRamps.js';

const plan = new JrPlan(() => 16.5, [GINZA]), strips = plan.strips().map((f) => ({ ...f, P: f.P.map(([x, z]) => ({ x, z })), plat: true, part: true })), halls = plan.floors();
const floor = (x, z, y) => { let best = null; const put = (h) => { if (h != null && Math.abs(h - y) < 0.6 && (best == null || Math.abs(h - y) < Math.abs(best - y))) best = h; }; for (const f of strips) put(onSeg(f, 0, x, z)); for (const h of halls) if (inside(x, z, h.ring) && !h.holes.some((K) => inside(x, z, K))) put(h.y(x, z)); return best; };
const cross = (a, b, c, d) => { const s = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return s(a, b, c) * s(a, b, d) < 0 && s(c, d, a) * s(c, d, b) < 0; };
const shut = (a, b, y) => plan.walls.some((w) => (w.ya == null ? w.y0 : Math.min(w.ya, w.yb)) < y + 1.4 && (w.ya == null ? w.y1 : Math.max(w.ya, w.yb)) > y + 0.3 && cross(a, b, w.a, w.b));
const H = 0.5, seen = new Set(), I = plan.isles.g, p0 = I.at(4, 0), Q = [[Math.round(p0[0] / H), Math.round(p0[1] / H), I.y(4)]];
for (let n = 0; n < Q.length; n++) { const [i, j, y] = Q[n]; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const h = floor((i + a) * H, (j + b) * H, y); if (h == null || shut([i * H, j * H], [(i + a) * H, (j + b) * H], y)) continue; const k = `${i + a},${j + b},${Math.round(h / 2.5)}`; if (!seen.has(k)) { seen.add(k); Q.push([i + a, j + b, h]); } } }
const at = (x, z, y, r = 1.6) => Q.some((q) => Math.hypot(q[0] * H - x, q[1] * H - z) < r && Math.abs(q[2] - y) < 0.8);

test('from the Ginza line you walk to Meiji-dori, to Hikarie and over the deck', () => {
  for (const F of plan.flights) { const m = (F.lo + F.hi) / 2; assert.ok(at(...F.I.at(F.s0 - F.dir * 1.2, m), F.y0), `${F.id}: platform`); assert.ok(at(...F.I.at(F.s1 + F.dir * 2.6, m), F.y1), `${F.id}: hall`); assert.ok(Math.abs(F.y1 - F.y0) / Math.abs(F.s1 - F.s0) < 0.62, F.id); assert.ok(F.I.under(F.s1) - F.y(F.open[1]) > 2.3, F.id); }
  for (const M of plan.mouths()) assert.ok(at(M.c[0] - M.out[0], M.c[1] - M.out[1], M.y), M.id);
  for (const D of plan.down) { assert.ok(at(...D.at(1, 0), D.y(1)), `${D.id}: top`); assert.ok(at(...D.at(D.L - 0.5, 0), D.y1), `${D.id}: foot`); }
});
test('its platform is whole on both sides of every stair, clear of the trains, and inside the tube', () => {
  for (let s = 2; s < I.to - 1; s += 4) for (const g of [-1, 1]) assert.ok(at(...I.at(s, g * (I.half(s) - 0.7)), I.y(s), 1), `${g} at ${s}`);
  const [s0] = GINZA.along(...I.at(1, 0)); assert.ok(s0 > 10 && s0 < 13); assert.ok(GINZA.inTube(...I.at(40, 0)));
});
test('Keio runs in level on the second floor, its tracks clear of both platforms', () => {
  for (const T of TRACKS) for (const [x, z] of T.slice(0, -1)) { assert.ok(onKeio(x, z), `${x}`); assert.deepEqual(railAt(x, z, 'rail'), { y: railY(x), w: 1 }); if (x > -222) assert.equal(railY(x), RAIL); }
  assert.ok((railY(-345) - RAIL) / 123 < 0.035); // (no steeper than a train can climb)
  assert.equal(railAt(-360, 195, 'rail'), null);
  const off = (x, z, P) => Math.min(...P.slice(1).map((b, i) => { const a = P[i], ex = b[0] - a[0], ez = b[1] - a[1], u = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez))); return Math.hypot(a[0] + ex * u - x, a[1] + ez * u - z); }));
  const J = new JrPlan(() => 15.05); for (const k of ['k', 'c']) { const I = J.isles[k]; for (let s = 2; s < I.to; s += 2) for (const g of [-1, 1]) for (const T of TRACKS) assert.ok(off(...I.at(s, g * I.half(s)), T) > 1.4, `${k} at ${s}`); }
  assert.equal(Object.keys(ISLES).length, 2); for (const q of shell()) assert.ok(Math.hypot(q.n[0] - q.s[0], q.n[1] - q.s[1]) > 5);
});
test('on the map its tunnel is a bridge as far as the hill, and a tunnel from there', () => {
  // (tile metres are the square's, moved by 400)
  const P = [[-109.8, 112.2], [-245, 155.8], [-420, 214]], F = [{ class: 'rail', subclass: 'rail', brunnel: 'tunnel', layer: -1 }, { class: 'transit', subclass: 'subway', brunnel: 'tunnel', layer: -2 }];
  const raw = { length: 2, extent: 1000, feature: (i) => ({ type: 2, extent: 1000, properties: F[i], loadGeometry: () => [P.map(([x, y]) => ({ x: x + 500, y: y + 400 }))] }) }, sq = (x, z) => [x - 500, z - 400];
  const L = upInHouse(raw, 1, sq), out = Array.from({ length: L.length }, (_, i) => L.feature(i)), of = (b) => out.filter((e) => e.properties.brunnel === b && e.properties.subclass === 'rail').flatMap((e) => e.loadGeometry());
  assert.equal(of('bridge').length, 1); assert.equal(of('tunnel').length, 1); assert.ok(Math.abs(of('tunnel')[0][0].x - 500 + 345) < 1.5); assert.deepEqual(of('bridge')[0].at(-1), of('tunnel')[0][0]);
  assert.equal(out.filter((e) => e.properties.subclass === 'subway').flatMap((e) => e.loadGeometry())[0].length, 3); // (a subway under it stays where it is)
  assert.equal(upInHouse(raw, 1, () => null), raw); assert.ok(withRamps(raw, 1).length >= 2);
});

test('Keio: a pair of platform doors wherever a train has one, none of them in the way of a stair', () => {
  const J = new JrPlan(() => 15), I = J.isles.k;
  for (const sg of [-1, 1]) {
    const D = doorways(I, sg); assert.equal(D.length, 20); // (five cars of four)
    D.forEach((s, i) => { assert.ok(s > I.from + 1.3 && s < I.to - 1); if (i) assert.ok(Math.abs(s - D[i - 1] - 5) < 0.35, `${s - D[i - 1]} m apart`); });
    for (const F of J.flights.filter((q) => q.isle === 'k')) for (let s = Math.min(F.s0, F.s1); s <= Math.max(F.s0, F.s1); s++) assert.ok(I.half(s) - 0.36 - Math.max(-F.lo, F.hi) > 0.9); // (room to walk past)
  }
});

test('the Ginza Line: platform doors along both edges, and a train stands with its doors at them', () => {
  const I = plan.isles.g;
  assert.ok(Math.abs(GINZA.along(...I.at(I.stop))[0] - 53.5) < 0.3); // (the doorways are reckoned from where its middle stops)
  for (const sg of [-1, 1]) {
    const D = doorways(I, sg, GINZA_DOORS); assert.equal(D.length, 16); // (of eighteen: the first and the last are past its ends)
    D.forEach((s, i) => { if (i) assert.ok(s - D[i - 1] > 4.8 && s - D[i - 1] < 6.8, `${s - D[i - 1]} m apart`); });
    for (const F of plan.flights) for (let s = Math.min(F.s0, F.s1); s <= Math.min(I.to, Math.max(F.s0, F.s1)); s++) assert.ok(I.half(s) - 0.36 - Math.max(-F.lo, F.hi) > 0.9, `room to walk past ${F.id}`);
  }
});
