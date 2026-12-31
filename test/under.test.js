// THE STATIONS UNDER THE STREET (src/render/osm/under): every passage goes somewhere, and every way in leads to all of them
import assert from 'node:assert/strict';
import { planUnder, RUN, WELL_HW } from '../src/render/osm/under/plan.js';
import { Field } from '../src/render/osm/under/field.js';

const run = (g) => { let r; while (!(r = g.next()).done); return r.value; };
const S = 600, road = (x, z, m) => Math.abs(z - 300) < 8 + m, none = () => false;
// a street with a passage along it in three pieces that do not meet, a stub that leads nowhere, and a station's hall
const plan = run(planUnder({
  S, road, solid: none, barred: none,
  walks: [[100, 300, 180, 300], [200, 304, 330, 302], [340, 290, 420, 290], [250, 303, 250, 340]].map((pts) => ({ pts, level: -1, layer: -1 })),
  gates: [{ x: 120, z: 322, name: 'A' }, { x: 400, z: 270, name: 'B' }],
  halls: [{ P: [[260, 296], [320, 296]], hw: 7, holes: [] }],
}));
assert.equal(plan.stats.parts, 1, 'the pieces are joined into one');
assert.equal(plan.stats.ends, 0, 'nothing leads nowhere');
assert.ok(plan.exits.length >= 2, 'both mapped entrances have a stair');
for (const X of plan.exits) for (const s of [0, 3, 6]) assert.ok(!road(X.m[0] + X.u[0] * s, X.m[1] + X.u[1] * s, 0), 'no stair opens in the carriageway');

const F = new Field(S, () => 20);
for (const s of plan.strips) F.put(s.P, s.hw);
for (const X of plan.exits) F.carve({ ...X, run: RUN, hw: WELL_HW, c0: -0.4 });
let floors = 0; const walls = run(F.trace((P) => { floors++; assert.ok(P.length > 2); }));
assert.ok(floors > 50 && walls.length > 20);
// on foot, half a metre at a time, from the first stair's door: every other door and the station's hall can be reached
const at = (X) => [X.m[0] + X.u[0] * (RUN + 0.9), X.m[1] + X.u[1] * (RUN + 0.9)], key = (x, z) => `${Math.round(x * 2)},${Math.round(z * 2)}`, seen = new Set(), todo = [at(plan.exits[0]).map((v) => Math.round(v * 2) / 2)];
while (todo.length) { const [x, z] = todo.pop(), k = key(x, z); if (seen.has(k) || F.d(x, z) > -0.3) continue; seen.add(k); todo.push([x + 0.5, z], [x - 0.5, z], [x, z + 0.5], [x, z - 0.5]); }
for (const X of plan.exits) { const [x, z] = at(X); assert.ok([0, 0.5, -0.5].some((a) => [0, 0.5, -0.5].some((b) => seen.has(key(x + a, z + b)))), `way ${X.no} is joined to the rest`); }
assert.ok(seen.has(key(290, 296)), 'the hall is reached');
console.log('under: ok');

// a short, deep platform: its stairs come up past both its ends, and the hall over them must be there all the way
globalThis.document ??= { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }) }) };
const { Under } = await import('../src/render/osm/under/concourse.js');
for (const side of [1, -1]) {
  const U = new Under({ S: 600, gnd: () => 20, surf: () => 20, mobile: false, jp: true }), P = Array.from({ length: 13 }, (_, i) => ({ x: 260 + i * 6, z: 300, s: 40 + i * 6 }));
  U.hall({ P, N: P.map(() => [0, 1]), y: P.map(() => -4), side, lanes: null, band: null, name: 'A', en: 'A', floors: [] });
  const G = new Field(600, () => 20); for (const h of U.halls) G.put(h.P, h.hw);
  assert.ok(U.wells.length > 0, 'the platform has a stair');
  // (it runs under the opening made for it in the ceiling)
  for (const X of U.wells) { const s = X.m[0] + X.u[0] * (X.c0 + X.c1) / 2 - 260; assert.ok(s > X.hole[0] && s < X.hole[1], 'the ceiling is open where the stair goes through it'); }
  for (const X of U.wells) assert.ok(G.d(X.m[0] + X.u[0] * (X.run + 1.2), X.m[1] + X.u[1] * (X.run + 1.2)) < -0.5, 'the stair comes up into the hall');
}

// two side platforms far apart on a bend: the hall still reaches the top of every stair
{
  const U = new Under({ S: 600, gnd: () => 20, surf: () => 20, mobile: false, jp: false }), R = 120, P = Array.from({ length: 21 }, (_, i) => { const a = i * 0.05; return { x: 200 + Math.sin(a) * R, z: 300 + (1 - Math.cos(a)) * R, s: i * 6 }; });
  const N = P.map((_, i) => [-Math.sin(i * 0.05), Math.cos(i * 0.05)]);
  U.hall({ P, N, y: P.map(() => 6), side: 1, lanes: [P.map(() => 0), P.map(() => 7.5)], band: null, name: 'B', en: 'B', floors: [] });
  const G = new Field(600, () => 20); for (const h of U.halls) G.put(h.P, h.hw);
  assert.ok(U.wells.length > 1, 'both platforms have a stair');
  for (const X of U.wells) assert.ok(G.d(X.m[0] + X.u[0] * (X.run + 1.2), X.m[1] + X.u[1] * (X.run + 1.2)) < -0.5, 'on a bend the stair comes up into the hall');
}

// four tracks side by side (New York): an island between each pair that is far enough apart, all in one hall
{
  const U = new Under({ S: 600, gnd: () => 20, surf: () => 20, mobile: false, jp: false }), P = Array.from({ length: 26 }, (_, i) => ({ x: 220 + i * 6, z: 300, s: i * 6 })), floors = [];
  const H = U.hall({ P, N: P.map(() => [0, 1]), y: P.map(() => 4), side: 1, lanes: [0, 9, 13, 22].map((o) => P.map(() => o)), band: null, name: 'C', en: 'C', floors });
  assert.equal(H.boards.length, 2, 'two islands');
  assert.ok(H.hwH * 2 > 26 && Math.abs(H.mo - 11) < 0.01, 'the hall takes in all four tracks');
  assert.ok(floors.every((f) => (f.lo > 0 && f.hi < 9) || (f.lo > 13 && f.hi < 22)), 'no platform over a track');
}

// two entrances over one short passage, nothing else there: no use to anyone, so not built. A long one is an underpass
for (const [len, ways] of [[6, 0], [60, 2]]) {
  const p = run(planUnder({ S: 600, road: none, solid: none, barred: none, halls: [], walks: [{ pts: [300, 300, 300 + len, 300], level: -1, layer: -1 }], gates: [{ x: 288, z: 300, name: 'D' }, { x: 312 + len, z: 300, name: 'D' }] }));
  assert.equal(p.exits.length > 0, ways > 0, `a passage of ${len} m`);
  assert.equal(p.strips.length > 0, ways > 0);
}

// a wall across the way 3 m before the first step: the stair goes somewhere else, or runs the other way
{
  const wall = (x) => Math.abs(x - 285) < 0.6, p = run(planUnder({ S: 600, road: none, solid: wall, barred: none, halls: [], walks: [{ pts: [300, 300, 400, 300], level: -1, layer: -1 }], gates: [{ x: 288.2, z: 300, name: 'E' }] }));
  assert.ok(p.exits.length > 0);
  for (const X of p.exits) for (let s = 0; s <= 3.4; s += 0.2) assert.ok(!wall(X.m[0] - X.u[0] * s), 'no wall right before the stair');
}

// a passage with one mapped entrance and no station gets a second way out; where there is no room for one it goes
for (const tight of [false, true]) {
  const solid = (x) => tight && x > 296, p = run(planUnder({ S: 600, road: none, solid, barred: none, halls: [], walks: [{ pts: [300, 300, 400, 300], level: -1, layer: -1 }], gates: [{ x: 286, z: 300, name: 'F' }] }));
  assert.ok(p.exits.length !== 1, 'never a single way in');
  assert.equal(p.strips.length > 0, p.exits.length > 0, 'nor a passage left without one');
  if (!tight) assert.ok(p.exits.length >= 2);
}

// a pavement hardly wider than the stair, at a slant to every heading of the first look, with a stub of passage under it that leads
// nowhere: the mapped entrance on it still gets its stair, all of it on the pavement (Shibuya's scramble)
{
  const c = Math.cos(0.19), s = Math.sin(0.19), at = (u, v) => [300 + u * c - v * s, 300 + u * s + v * c], road = (x, z, m) => Math.abs(-(x - 300) * s + (z - 300) * c) > 2.95 - m;
  const make = (snug) => run(planUnder({ S: 600, road, solid: none, barred: none, snug: () => snug, halls: [{ P: [at(-60, 14), at(60, 14)], hw: 7, holes: [] }], walks: [{ pts: [...at(4, 1), ...at(-4, 1)], level: -1, layer: -1 }], gates: [{ x: 300, z: 300, name: 'G' }] }));
  const X = make(true).exits.find((e) => e.gate);
  assert.ok(X, 'the entrance has its stair');
  for (let q = 0; q <= 6.4; q += 0.4) for (const a of [-WELL_HW, WELL_HW]) assert.ok(!road(X.m[0] + X.u[0] * q - X.u[1] * a, X.m[1] + X.u[1] * q + X.u[0] * a, 0), 'none of it in the road');
  assert.ok(!make(false).exits.some((e) => e.gate), 'which the first look does not find');
}

// a station built over all round, no room for a stair anywhere: its hall is told of, and gets a lift
{
  const shut = run(planUnder({ S, road, solid: () => true, barred: none, walks: [], gates: [], halls: [{ P: [[260, 296], [320, 296]], hw: 7, holes: [], name: 'K' }] })).shut;
  assert.equal(shut.length, 1); assert.equal(plan.shut.length, 0);
  const U = new Under({ S: 600, gnd: () => 20, surf: () => 20, mobile: false, jp: true }), guards = []; U.lift(300, 14, 300, [1, 0], [1, 1, 1], guards, 'K');
  assert.equal(U.lifts.length, 1); assert.equal(guards.length, 4);
}

// the stairs looked up by the square they reach are the very ones a look through all of them finds
{
  const U = new Under({ S: 600, gnd: () => 20, surf: () => 20, mobile: false, jp: true }); let n = 11, hits = 0; const r = () => (n = n * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 60; i++) { const a = r() * 6.28; U.wells.push({ m: [r() * 600, r() * 600], u: [Math.cos(a), Math.sin(a)], run: 8 + r() * 30, hw: 1.6, y0: 10, y1: 10, plat: i % 2 === 0 }); }
  const slow = (x, z) => U.wells.some((X) => { const dx = x - X.m[0], dz = z - X.m[1], s = dx * X.u[0] + dz * X.u[1], a = dz * X.u[0] - dx * X.u[1]; return X.plat && s >= 0 && s <= X.run + 0.9 && Math.abs(a) <= X.hw - 0.22; });
  for (let i = 0; i < 40000; i++) { const x = r() * 600, z = r() * 600, w = slow(x, z); if (w) hits++; assert.equal(U.step(x, z, 10) != null, w); }
  assert.ok(hits > 100);
}
