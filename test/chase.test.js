import test from 'node:test';
import assert from 'node:assert/strict';
import { HEAT, starsAfter, gapOf, paceOf, Trail } from '../src/render/drive/chase.js';
import { zebraOpen, zebraHeld } from '../src/render/osm/zebra.js';
import { laneTaken, makeWay } from '../src/render/osm/laneChange.js';

test('the more stars, the more cars, the closer, the faster, the longer', () => {
  for (let s = 2; s <= 5; s++) {
    const a = HEAT[s - 1], b = HEAT[s];
    assert.ok(b.cars >= a.cars && b.gap < a.gap && b.top > a.top && b.lose > a.lose && b.bust < a.bust && b.see >= a.see);
  }
});

test('red lights alone never bring more than one star, people in the street two, the police three; ramming them five', () => {
  const most = (kind, cop) => { let s = 0; for (let i = 0; i < 9; i++) s = starsAfter(s, kind, cop); return s; };
  assert.equal(most('red', true), 1); assert.equal(most('ped', false), 2); assert.equal(most('jack', true), 3); assert.equal(most('cop', true), 5);
  assert.equal(starsAfter(4, 'red', true), 4, 'a small crime takes no stars away');
});

// one car behind you on a straight road: how near it comes
const chase = (stars, v, secs = 60) => { let d = 60, near = d, u = v; for (let t = 0; t < secs; t += 0.05) { const w = paceOf({ stars, d, v, gap: gapOf(stars, 0, 0) }); u += Math.max(-11, Math.min(8, (w - u) * 3)) * 0.05; d += (v - u) * 0.05; near = Math.min(near, d); } return { d, near }; };
test('behind a moving car they keep their distance, and a fast one leaves the low levels behind', () => {
  for (let s = 1; s <= 5; s++) { const { d, near } = chase(s, 15); assert.ok(Math.abs(d - HEAT[s].gap) < 3 && near > HEAT[s].gap - 5, `${s} stars: ${d} m, nearest ${near} m`); }
  assert.ok(chase(1, 26).d > 300); assert.ok(chase(2, 30).d > 200); assert.ok(chase(5, 30).d < 20);
});

test('only from four stars do they come in for a nudge, one at a time, and drop back', () => {
  for (let t = 0; t < 120; t++) { assert.equal(gapOf(1, 0, t), HEAT[1].gap); assert.ok(gapOf(3, 0, t) >= HEAT[3].gap); }
  let close = 0; for (let t = 0; t < 120; t += 0.5) { const n = [0, 1, 2, 3].filter((i) => gapOf(5, i, t) < HEAT[5].gap).length; assert.ok(n <= 1); close += n / 240; }
  assert.ok(close > 0.1 && close < 0.35, `${close}`);
});

test('stopped, one pulls up near enough to arrest you, not into you', () => {
  assert.equal(paceOf({ stars: 1, d: 6, v: 0, gap: 26, stopped: true }), 0); assert.ok(paceOf({ stars: 1, d: 7.4, v: 0, gap: 26, stopped: true }) > 0.5);
  assert.ok(paceOf({ stars: 1, d: 4.9, v: 0, gap: 26, stopped: true, foot: true }) > 0.3);
});

test('the way you came leads round the corner', () => {
  const T = new Trail();
  for (let i = 0; i <= 10; i++) T.add(0, 0, -i * 5); for (let i = 1; i <= 10; i++) T.add(i * 5, 0, -50);
  const q = T.ahead(1, 0, -40, 15); assert.equal(q.z, -50); assert.equal(q.x, 5);
  assert.equal(T.ahead(40, 0, 0, 10), null, 'nowhere near it'); assert.equal(T.ahead(0, 9, -20, 10), null, 'on the deck over it');
  T.shift(10, 0); assert.equal(T.p[0].x, -10); T.add(500, 0, 0); assert.equal(T.p.length, 1, 'put down somewhere else');
});

const level = (a, b, t) => Math.abs(a - b) < t, car = (x, z, speed = 10, yaw = 0) => ({ pos: { x, y: 0, z }, yaw, speed, hl: 2.2, hw: 0.9, P: [x, z, Math.sin(yaw), -Math.cos(yaw)] });
test('no change of lane into a car beside, or in front of one coming up fast', () => {
  const c = car(0, 0);
  assert.ok(laneTaken(c, 3, [car(3, 1)], level)); assert.ok(laneTaken(c, 3, [car(3, 15, 18)], level));
  assert.ok(!laneTaken(c, 3, [car(3, 15, 10)], level)); assert.ok(!laneTaken(c, 3, [car(-3, 1)], level)); assert.ok(!laneTaken(c, 3, [car(3, -30)], level));
});

test('a siren behind sends a car to the kerb, on the side they drive on; one going away or crossing does not', () => {
  const go = (lht, siren) => { const c = { ...car(0, 0), r: { hw: 5 }, k: 0, v: 0, dir: 1, side: 0, sideTo: 0, sideT: 0, vmax: 14 }; return [makeWay({ lht, lanes: () => 1, laneOff: () => (lht ? -2.5 : 2.5) }, c, [siren], level), c.sideTo]; };
  const [v, to] = go(false, car(0, 30)); assert.ok(v < 8 && to > 0.8); assert.ok(go(true, car(0, 30))[1] < -0.8);
  assert.deepEqual(go(false, car(0, -30)), [Infinity, 0]); assert.equal(go(false, car(-20, 0, 10, Math.PI / 2))[1], 0);
});

test('a wide crossing leaves the cars their turn, and only the part people walk into is kept clear', () => {
  for (const l of [6, 12, 28]) {
    let free = 0, n = 0; const walk = l / 1.1;
    for (let t = 0; t < 600; t += 0.1, n++) { let any = false; for (let b = 0; b <= walk; b += 0.5) if (zebraOpen(t - b, l)) any = true; if (!any) free++; }
    assert.ok(free / n > 0.24, `${l} m: free ${free / n}`);
    for (let f = 0; f <= l; f += 0.5) { const [m, h] = zebraHeld(f, l); assert.ok(h > 0 && m - h <= Math.max(0.8, f) + 0.6 && m + h >= Math.min(f, l - 0.8) - 0.6 && h < 4); }
  }
});
