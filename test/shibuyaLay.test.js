// SHIBUYA'S REAL STATION, LAID (src/render/osm/under/shibuyaLay.js): on level ground, in the two map tiles the square lies across, the people's own
// way-finder (stationNav.js) gets from every street stair to the gates and down to the platform, and nobody gets round the gates
import assert from 'node:assert/strict';
globalThis.document ??= { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => ({ addColorStop() {}, width: 9 }), set: () => true }) }) };
const { Under } = await import('../src/render/osm/under/concourse.js');
const { ShibuyaLay } = await import('../src/render/osm/under/shibuyaLay.js');
const { StationNav } = await import('../src/render/osm/stationNav.js');
const { TRACKS, STREET, RAIL, FLOOR, barriers } = await import('../src/render/osm/under/shibuya.js');
const { WAYS } = await import('../src/data/shibuyaUnder.js');
const run = (g) => { let r; while (!(r = g.next()).done); return r.value; }, S = 1985, OFF = 5, street = STREET + OFF;
const normals = (P) => P.map((_, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z); return [-(b.z - a.z) / l, (b.x - a.x) / l]; });
const box = () => new Proxy({}, { get: () => () => {} });

export function lay(east) {
  const ox = (east ? -149 : S - 149) + 0.137, oz = 1738.173, // (off the way-finder's grid: a step that ends right on a fence's line does not cross it)
     L = new ShibuyaLay({ zone: { off: OFF, group: { position: { x: 0, z: 0 } } }, local: (x, z) => [x + ox, z + oz], scene: (x, z) => ({ x: x - ox, z: z - oz }), S });
  const TN = TRACKS.map((Q, k) => { const P = []; let s = 0; for (let i = 0; i + 1 < Q.length; i++) { const [ax, az] = Q[i], [bx, bz] = Q[i + 1], l = Math.hypot(bx - ax, bz - az), n = Math.ceil(l / 12); for (let j = 0; j < n; j++) P.push({ x: ax + ((bx - ax) * j) / n + ox, z: az + ((bz - az) * j) / n + oz, s: s + (l * j) / n }); s += l; } if (k) { P.reverse(); P.forEach((p) => { p.s = s - p.s; }); } return { P, y: P.map(() => RAIL + OFF - 2) }; });
  const want = new Map(); L.level(TN, want); for (const [T, W] of want) W.forEach((h, i) => { if (h != null) T.y[i] = h; });
  const U = new Under({ S, gnd: () => street, surf: () => street, mobile: false, jp: true }), floors = [], guards = [], H = L.platform(TN, normals); assert.ok(H, 'the platform is in this tile');
  const B = L.storey(U), hall = B.hall({ ...H, band: null, name: '渋谷', en: 'Shibuya', floors, guards, line: () => L.lines });
  const gates = east ? [] : WAYS.filter((w) => /^A/.test(w.no || '')).map((w) => ({ no: w.no, x: w.a[0] + ox, z: w.a[1] + oz, name: '', en: '' })), G = box();
  U.also = () => L.floors(U, B, L.lines, guards);
  run(U.build({ walks: L.walks([]), gates: L.gates(gates), road: () => false, solid: () => false, barred: () => false, snug: () => false, street: { frame: G, glass: G, stone: G, blue: G, light: G, pale: G, bronze: G, clear: G }, guards }));
  L.deep(B, () => street); run(B.raise(L.strips(), [], { frame: G, glass: G, stone: G }, guards)); for (const q of L.barriers()) B.barrier(q, guards);
  return { L, U, B, H, hall, guards, floors, ox, oz };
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
  assert.ok(flood(E, { x: 188 + E.ox, z: -2 + E.oz, y: FLOOR.B2 + OFF }).near(192.6, 9, STREET - 5.4), 'up to the passages east of it');
  console.log('shibuyaLay: ok');
}
