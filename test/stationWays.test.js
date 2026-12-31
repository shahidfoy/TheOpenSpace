// Down in the stations, and flying in to a place: what a bend, a short platform and a tower's middle did to you
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.document ??= { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }) }) };
const { onSeg } = await import('../src/render/osm/onSeg.js');
const { Under } = await import('../src/render/osm/under/concourse.js');
const { before } = await import('../src/render/safeSpot.js');

test('a platform round a bend has a floor all the way', () => {
  // three points on a bend of 30 degrees, the platform from 2 to 9 m on its outside
  const A = [{ x: 0, z: 0 }, { x: 20, z: 0 }, { x: 37.3, z: 10 }], turn = (d) => [Math.sin(d), -Math.cos(d)], N = [turn(0), turn(Math.PI / 12), turn(Math.PI / 6)];
  const F = [0, 1].map((i) => ({ part: true, P: [A[i], A[i + 1]], N: [N[i], N[i + 1]], y: [0, 0], lo: 2, hi: 9 }));
  for (let o = 2.2; o < 8.9; o += 0.4) for (let a = -0.5; a <= 0.5; a += 0.05) {
    const q = turn(Math.PI / 12 + a * 0.05), x = A[1].x + q[0] * o + a * Math.cos(Math.PI / 12), z = A[1].z + q[1] * o + a * Math.sin(Math.PI / 12);
    assert.ok(F.some((f) => onSeg(f, 0, x, z) != null), `no floor ${o.toFixed(1)} m out, ${a.toFixed(2)} along`);
  }
});
test('a platform between its walls, too short for a stair up over it, still has a way out', () => {
  for (const len of [30, 60, 120]) {
    const U = new Under({ S: 600, gnd: () => 20, surf: () => 20, mobile: false, jp: true }), n = len / 6 + 1, P = Array.from({ length: n }, (_, i) => ({ x: 260 + i * 6, z: 300, s: 40 + i * 6 })), guards = [];
    U.hall({ P, N: P.map(() => [0, 1]), y: P.map(() => 2), side: 1, lanes: null, band: null, name: 'A', en: 'A', floors: [], guards });
    assert.ok(U.wells.length > 0, `${len} m`);
    assert.equal(U.noStair, undefined, `${len} m`);
  }
});
test('a low flight starts short of the place and beside it', () => {
  const p = { lat: 35.71, lon: 139.81 }, q = before(p), n = (q.lat - p.lat) * 111195, e = (q.lon - p.lon) * 111195 * Math.cos((p.lat * Math.PI) / 180);
  assert.ok(Math.abs(Math.hypot(n, e) - Math.hypot(900, 260)) < 5);
  const h = (q.heading * Math.PI) / 180; assert.ok(-(e * Math.sin(h) + n * Math.cos(h)) > 890, 'ahead of you');
});
