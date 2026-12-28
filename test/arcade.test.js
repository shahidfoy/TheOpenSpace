import test from 'node:test';
import assert from 'node:assert/strict';
import { frameAt } from '../src/ui/arcadePlay.js';
import { ARCADES, GAMES, MAIN, REGULARS, PLAY, ROOM, REACH, plan, stand, cabinetAt, playUrl } from '../src/data/arcades.js';

const R = 0.3; // how wide you are (parkour.js)
const box = (o, a, b) => { const t = Math.abs(Math.sin(o.yaw)) > 0.5; return { x0: o.x - (t ? b : a), x1: o.x + (t ? b : a), z0: o.z - (t ? a : b), z1: o.z + (t ? a : b) }; };
const things = (P) => [...P.cabs.map((c) => box(c, c.a || 0.4 * c.size, c.b || 0.4 * c.size)), ...P.cranes.map((c) => box(c, 0.64, 0.56))];

test('the three named games stand in every arcade, each in its own cabinet', () => {
  assert.deepEqual(MAIN.map((g) => playUrl(g)), ['notable-fishing-terrains', 'chickensandy', 'little-alchemy-2'].map((s) => `https://tamamogram.com/play/${s}`));
  for (const A of ARCADES) {
    const { cabs } = plan(A);
    for (const g of MAIN) assert.equal(cabs.filter((c) => c.game === g && c.main).length, 1, `${A.id} ${g.slug}`);
    for (const g of REGULARS) assert.equal(cabs.filter((c) => c.game === g).length, 1, `${A.id} ${g.slug}`);
    assert.ok(cabs.filter((c) => !c.game.slug).length >= 6);
  }
});
test('the rest are random play', () => { for (const g of GAMES) assert.equal(playUrl(g), g.slug ? `${PLAY}/${g.slug}` : PLAY); });
test('nothing in a room stands in anything else, or through a wall', () => {
  for (const A of ARCADES) {
    const T = things(plan(A));
    T.forEach((a, i) => {
      assert.ok(a.x0 >= -ROOM.w / 2 && a.x1 <= ROOM.w / 2 && a.z0 >= -ROOM.d && a.z1 <= 0, `${A.id} ${i} in the room`);
      for (const b of T.slice(i + 1)) assert.ok(a.x1 <= b.x0 + 0.01 || b.x1 <= a.x0 + 0.01 || a.z1 <= b.z0 + 0.01 || b.z1 <= a.z0 + 0.01, `${A.id} ${i} overlaps`);
    });
  }
});
test('every cabinet can be walked up to from the door, and is the one you are at there', () => {
  const S = 0.1;
  for (const A of ARCADES) {
    const P = plan(A), T = things(P), nx = Math.round(ROOM.w / S), nz = Math.round(ROOM.d / S), seen = new Uint8Array(nx * nz);
    const ok = (x, z) => Math.abs(x) < ROOM.w / 2 - R && z < -R && z > -ROOM.d + R && T.every((b) => Math.hypot(x - Math.max(b.x0, Math.min(b.x1, x)), z - Math.max(b.z0, Math.min(b.z1, z))) > R);
    const at = (x, z) => [Math.floor((x + ROOM.w / 2) / S), Math.floor(-z / S)], q = [at(0, -1.3)]; seen[q[0][1] * nx + q[0][0]] = 1;
    while (q.length) { const [i, j] = q.pop(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= nx || v >= nz || seen[v * nx + u] || !ok((u + 0.5) * S - ROOM.w / 2, -(v + 0.5) * S)) continue; seen[v * nx + u] = 1; q.push([u, v]); } }
    const spots = [...P.cabs, ...P.cranes]; for (const c of spots) { const s = stand(c), [i, j] = at(s.x, s.z); assert.ok(seen[j * nx + i], `${A.id}: ${c.game.name} at ${c.x},${c.z}`); assert.equal(cabinetAt(spots, s.x, s.z), c); }
  }
  assert.ok(REACH > 0.7);
});
test('the arcades are in Shibuya, apart from each other, and their fronts where the map says they are', () => {
  const kx = 111320 * Math.cos(35.6595 * Math.PI / 180), kz = 110950;
  ARCADES.forEach((A, i) => {
    assert.ok(Math.hypot((A.lon - 139.7005) * kx - A.x, -(A.lat - 35.6595) * kz - A.z) < 40, A.id);
    for (const B of ARCADES.slice(i + 1)) assert.ok(Math.hypot(A.x - B.x, A.z - B.z) > 30);
  });
});
test('a game fills the screen: what Tamamo has round it falls outside', () => {
  // (the page as measured: where its game is, in a frame w x h)
  const stage = (w, h) => (w <= 844 ? [0, 0, w, h - (w > h ? 62 : 57)] : [0, 131, w - (w >= 1200 ? 310 : 10), h - 130]);
  for (const [w, h] of [[390, 844], [844, 390], [768, 1024], [860, 600], [1024, 768], [1280, 720], [1920, 1080], [3840, 2160]]) {
    const f = frameAt(w, h), [x, y, sw, sh] = stage(f.w, f.h);
    assert.ok(f.x + x <= 0 && f.y + y <= 0 && f.x + x + sw >= w && f.y + y + sh >= h, `${w}x${h}`);
  }
});
