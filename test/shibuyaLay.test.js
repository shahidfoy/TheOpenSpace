// SHIBUYA'S REAL STATION, LAID (src/render/osm/under/shibuyaLay.js): on level ground, in the two map tiles the square lies across, the people's own
// way-finder (stationNav.js) gets from every street stair to the gates and down to the platform, and nobody gets round the gates
import assert from 'node:assert/strict';
globalThis.document ??= { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => ({ addColorStop() {}, width: 9 }), set: () => true }) }) };
const { Under } = await import('../src/render/osm/under/concourse.js');
const { ShibuyaLay } = await import('../src/render/osm/under/shibuyaLay.js');
const { StationNav } = await import('../src/render/osm/stationNav.js');
const { TRACKS, STREET, RAIL, FLOOR, barriers } = await import('../src/render/osm/under/shibuya.js');
const { TRACKS5, RAIL5, HIGH, LINES5, barriers5, spread, trackOf5 } = await import('../src/render/osm/under/shibuyaEast.js');
const { WAYS } = await import('../src/data/shibuyaUnder.js');
const { parted, partedWall } = await import('../src/render/osm/under/arcadeLook.js');
const run = (g) => { let r; while (!(r = g.next()).done); return r.value; }, S = 1985, OFF = 5, street = STREET + OFF;
const normals = (P) => P.map((_, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z); return [-(b.z - a.z) / l, (b.x - a.x) / l]; });
const box = () => new Proxy({}, { get: () => () => {} });

export function lay(east) {
  const ox = (east ? -149 : S - 149) + 0.137, oz = 1738.173, // (off the way-finder's grid: a step that ends right on a fence's line does not cross it)
     L = new ShibuyaLay({ zone: { off: OFF, group: { position: { x: 0, z: 0 } } }, local: (x, z) => [x + ox, z + oz], scene: (x, z) => ({ x: x - ox, z: z - oz }), S });
  const TN = TRACKS.map((Q, k) => { const P = []; let s = 0; for (let i = 0; i + 1 < Q.length; i++) { const [ax, az] = Q[i], [bx, bz] = Q[i + 1], l = Math.hypot(bx - ax, bz - az), n = Math.ceil(l / 12); for (let j = 0; j < n; j++) P.push({ x: ax + ((bx - ax) * j) / n + ox, z: az + ((bz - az) * j) / n + oz, s: s + (l * j) / n }); s += l; } if (k) { P.reverse(); P.forEach((p) => { p.s = s - p.s; }); } return { P, y: P.map(() => RAIL + OFF - 2) }; });
  const want = new Map(); L.level(TN, want); for (const [T, W] of want) W.forEach((h, i) => { if (h != null) T.y[i] = h; });
  // (the four deep tracks, as the map has them: 5 and 4 too near one another)
  const T5 = TRACKS5.map((Q) => { const P = []; let s = 0; for (let i = 0; i + 1 < Q.length; i++) { const [ax, az] = Q[i], [bx, bz] = Q[i + 1], l = Math.hypot(bx - ax, bz - az), n = Math.ceil(l / 12); for (let j = 0; j < n; j++) P.push({ x: ax + ((bx - ax) * j) / n + ox, z: az + ((bz - az) * j) / n + oz, s: s + (l * j) / n }); s += l; } return { P, y: P.map(() => RAIL5 + OFF - 5) }; });
  L.room(T5); const want5 = new Map(); L.level(T5, want5); for (const [T, W] of want5) W.forEach((h, i) => { if (h != null) T.y[i] = h; });
  const U = new Under({ S, gnd: () => street, surf: () => street, mobile: false, jp: true }), floors = [], guards = [], H = L.platform(TN, normals); assert.ok(H, 'the platform is in this tile');
  const B = L.storey(U), more = L.deeper(U), hall = B.hall({ ...H, downs: more ? L.downs(H.P, more.B4) : [], band: null, name: '渋谷', en: 'Shibuya', floors, guards, line: () => L.lines });
  const I = more && L.islands(T5, normals), deep = [LINES5.west, LINES5.east]; if (more) { assert.ok(I, 'the two islands are in this tile'); more.B4.hall({ ...I, band: LINES5.east.colour, name: '渋谷', en: 'Shibuya', floors, guards, line: (i) => deep[i] }); }
  const gates = WAYS.filter((w) => (east ? /^[BC]/ : /^A/).test(w.no || '')).map((w) => ({ no: w.no, x: w.a[0] + ox, z: w.a[1] + oz, name: '', en: '' })), G = box();
  U.also = () => L.floors(U, B, L.lines, guards, more, deep);
  run(U.build({ walks: L.walks([]), gates: L.gates(gates), road: () => false, solid: () => false, barred: () => false, snug: () => false, street: { frame: G, glass: G, stone: G, blue: G, light: G, pale: G, bronze: G, clear: G }, guards }));
  L.deep(B, () => street); for (const [k, F] of Object.entries({ B2: B, ...more })) { run(F.raise(L.strips(k), [], { frame: G, glass: G, stone: G }, guards)); for (const q of L.barriers()) if ((q.at || 'B2') === k) F.barrier(q, guards); }
  return { L, U, B, H, more, T5, hall, guards, floors, ox, oz };
}
const flood = (q, door) => { const nav = new StationNav({ under: q.U, guards: q.guards, tracks: [], floors: [] }, null, () => 0); nav.doors = [door]; const T = run(nav.grow(0)); return { T, near: (x, z, y, r = 1.6) => !!nav.near(T, x + q.ox, z + q.oz, y + OFF, r) }; };

if (process.argv[1]?.endsWith('shibuyaLay.test.js')) {
  const W = lay(false), E = lay(true);
  assert.equal(W.B.own.length, 3, 'three stairs up from the platform west of the edge'); assert.equal(E.B.own.length, 2, 'two east of it');
  assert.deepEqual([W.hall.doorway.length, W.H.open.length, E.H.open.length], [1, 1, 1], 'one stair leaves by the end wall, and the hall is open where the tiles meet');
  const numbers = W.U.exits.map((X) => X.no).filter(Boolean); for (const no of ['A0', 'A1', 'A2', 'A3', 'A4', 'A5a', 'A5b', 'A6a', 'A6b', 'A6c', 'A7a', 'A7b', 'A8', 'B7']) assert.ok(numbers.includes(no), `there is a way in at ${no}`);
  const foot = (X) => [X.m[0] + X.u[0] * 0.6, X.m[1] + X.u[1] * 0.6];
  for (const X of W.U.exits.filter((e) => /^A|^B7/.test(e.no || ''))) {
    const { T, near } = flood(W, { x: X.m[0] + X.u[0] * 0.5, z: X.m[1] + X.u[1] * 0.5, y: X.y0 }); assert.ok(T.N.length > 500, `${X.no} leads in`);
    if (Math.hypot(X.m[0] - W.ox, X.m[1] - W.oz) < 120) assert.ok(W.B.own.some((s) => near(foot(s)[0] - W.ox, foot(s)[1] - W.oz, RAIL + 1.6, 2)), `from ${X.no} you get to the platform`);
  }
  // from the free side of B2: every stair from the platform is reached through the gates, and with the gates shut none is
  for (const [q, at] of [[W, [100, 4]], [E, [187, -0.8]]]) {
    const door = { x: at[0] + q.ox, z: at[1] + q.oz, y: FLOOR.B2 + OFF }, open = flood(q, door);
    for (const s of q.B.own) assert.ok(open.near(foot(s)[0] - q.ox, foot(s)[1] - q.oz, RAIL + 1.6, 2), `down the stair at ${(s.m[0] - q.ox).toFixed(0)}`);
    const more = barriers.filter((b) => b.name).map((b) => { const [p, r] = b.P; return [p[0] + q.ox, p[1] + q.oz, FLOOR.B2 + OFF, r[0] + q.ox, r[1] + q.oz, FLOOR.B2 + OFF]; }), shut = flood({ ...q, guards: [...q.guards, ...more] }, door);
    for (const s of q.B.own) assert.ok(!shut.near(foot(s)[0] - q.ox, foot(s)[1] - q.oz, RAIL + 1.6, 2), `not round the gates to the stair at ${(s.m[0] - q.ox).toFixed(0)}`);
  }
  for (const [x, z] of [[-62, -3], [-30, -5], [-9, 6], [20, 8.6], [55, 9], [130, 0], [112, 16]]) assert.ok(flood(W, { x: 100 + W.ox, z: 4 + W.oz, y: FLOOR.B2 + OFF }).near(x, z, FLOOR.B2), `B2 at ${x},${z} is joined to the rest`);
  { // (the arcade's own look: its floor is its own within its outline and nowhere else, and shops stand along its walls)
    const R = W.U.arcade, size = (Q) => Math.abs(Q.reduce((s, p, i) => { const q = Q[(i + 1) % Q.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2, sum = (L) => L.reduce((s, q) => s + size(q), 0), at = (x, z, r) => [[x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]].map(([a, b]) => [a + W.ox, b + W.oz]);
    assert.ok(R && !E.U.arcade, 'it lies in the tile west of the edge'); for (const [q, all] of [[at(10, 15, 2), 1], [at(80, 15, 2), 0]]) assert.ok(Math.abs(sum(parted(q, R)[1]) - all * 16) < 1e-6);
    for (const q of [at(42, 10, 4), at(-24, -7, 3), at(0, -5.6, 2)]) { const [out, inn] = parted(q, R); assert.ok(out.length && inn.length && Math.abs(sum(out) + sum(inn) - size(q)) < 1e-6, 'a piece of floor over its edge is parted in two, and nothing is lost'); }
    const cut = partedWall([20 + W.ox, 30 + W.oz, 60 + W.ox, 30 + W.oz, 5], R); assert.deepEqual(cut.map((q) => q[1]), [true, false]); assert.equal(cut[0][0][2], cut[1][0][0], 'and so is a wall');
    assert.ok(W.U.shopFronts > 25, `shops along its walls: ${W.U.shopFronts}`);
  }
  { // (low doors along both edges of the platform: forty doorways each, whichever tile they are in, and none twice where the two meet)
    for (const k of [0, 1]) {
      const X = [W, E].flatMap((q) => q.B.doorSides[k].guards.map((g) => (g[0] + g[3]) / 2 - q.ox)).sort((a, b) => a - b); assert.equal(X.length, 40, 'a doorway for every door');
      X.slice(1).forEach((x, i) => assert.ok(x - X[i] > 4 && x - X[i] < 7.5, 'the doorways are a door apart, over the edge of the tile too'));
      assert.ok([W, E].every((q) => q.B.doorSides[k].guards.every((g) => g.holds && q.guards.includes(g))), 'each of them is shut until a train opens it');
    }
  }
  // ---- the Toyoko and Fukutoshin side
  { // (trains on 5 and 4 clear one another, whatever the map has; and each track is known for the one it is)
    const at = E.T5.map((T) => T.P.map((p) => E.L.of(p.x, p.z)));
    for (const p of at[1]) if (p[1] > -100 && p[1] < 125) assert.ok(Math.min(...at[2].slice(1).map((b, i) => { const a = at[2][i], ex = b[0] - a[0], ez = b[1] - a[1], f = Math.max(0, Math.min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ez) / (ex * ex + ez * ez))); return Math.hypot(a[0] + ex * f - p[0], a[1] + ez * f - p[1]); })) > 3.5, `room between tracks 5 and 4 at ${p.map(Math.round)}`);
    TRACKS5.forEach((T, k) => assert.equal(trackOf5(T), k)); assert.deepEqual(spread(100, 0), [100, 0], 'nothing else is moved'); assert.deepEqual(E.T5.map((T) => T.way), [-1, -1, 1, 1], '6 and 5 north, 4 and 3 south');
  }
  { // (low doors along all four edges, one for each of a ten-car train's forty; and the opening between the two floors, with a rail right round it)
    const D = E.more.B4.doorSides, V = E.more.B4.voids[0], held = E.guards.filter((g) => g.holds); assert.deepEqual(D.map((q) => q.S.length), [40, 40, 40, 40], 'a doorway for every door');
    for (const q of D) { q.S.slice(1).forEach((s, i) => assert.ok(s - q.S[i] > 4.9 && s - q.S[i] < 8.2, 'the doorways are a door apart, or a little more round the outside of the bend')); assert.ok(q.guards.every((g) => held.includes(g)), 'each of them is shut till a train is there'); }
    const c = V.ring.reduce((a, p) => [a[0] + p[0] / V.ring.length, a[1] + p[1] / V.ring.length], [0, 0]); assert.ok(Math.abs(E.more.B4.floor(...c, V.top + 0.2) - V.foot) < 0.01, 'under the opening is the platform'); assert.ok(E.floors.some((f) => f.plat && Math.abs(f.y[0] - V.foot) < 0.01));
    assert.equal(held.filter((g) => Math.abs(g[2] - V.top) < 0.01).length, V.ring.length, 'its rail goes all the way round');
  }
  for (const no of ['B1', 'B2', 'B3', 'B4', 'B6', 'C1', 'C2', 'C3']) {
    const X = E.U.exits.find((q) => q.no === no); assert.ok(X, `there is a way in at ${no}`);
    const { near } = flood(E, { x: X.m[0] + X.u[0] * 0.5, z: X.m[1] + X.u[1] * 0.5, y: X.y0 }); assert.ok(near(222, 97.5, HIGH.H) || near(187.5, -3, FLOOR.B2), `${no} leads to the station`);
    for (const s of E.more.B4.own) if (Math.hypot(s.m[0] - X.m[0], s.m[1] - X.m[1]) < 170 && no !== 'B1') /* (it looks no more than 240 m along the way, and B1 is far up the street) */ assert.ok(near(foot(s)[0] - E.ox, foot(s)[1] - E.oz, RAIL5 + 1.6, 2), `from ${no} you get to the platform at ${(s.m[1] - E.oz).toFixed(0)}`);
  }
  assert.equal(E.more.B4.own.length, 8, 'four stairs up from each island');
  { // (with every gate shut nobody is down there; and from the Hanzomon line's platform you change without one)
    const shutAll = [...barriers.map((b) => ['B2', b]), ...barriers5.map((b) => [b.at, b])].filter(([, b]) => b.name).map(([k, b]) => { const y = (k === 'H' ? HIGH.H : FLOOR.B2) + OFF, [p, r] = b.P; return [p[0] + E.ox, p[1] + E.oz, y, r[0] + E.ox, r[1] + E.oz, y]; }), q = { ...E, guards: [...E.guards, ...shutAll] };
    const out = flood(q, { x: 222 + E.ox, z: 97.5 + E.oz, y: HIGH.H + OFF }), P = E.more.B4.wells.find((X) => X.pit), change = flood(q, { x: P.m[0] + P.u[0] * (P.run - 0.5), z: P.m[1] + P.u[1] * (P.run - 0.5), y: P.y1 }); // (from the top step of the stair in the Hanzomon line's platform)
    for (const s of E.more.B4.own) { const p = [foot(s)[0] - E.ox, foot(s)[1] - E.oz, RAIL5 + 1.6, 2]; assert.ok(!out.near(...p), `not round the gates to the platform at ${p[1].toFixed(0)}`); assert.ok(change.near(...p), `from one line to the other, at ${p[1].toFixed(0)}`); }
  }
  console.log('shibuyaLay: ok');
}
