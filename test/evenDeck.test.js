import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evenLine, tidy, Expressway } from '../src/render/osm/expressway.js';

const data = () => JSON.parse(readFileSync(new URL('../public/plateau/shibuya/expressway.json', import.meta.url)));

test('the surveyed expressway runs even: gentle slopes, no kinks, its two ends where they were', () => {
  const D = data(), S = D.lines[0].s, was = S.map((q) => q[1]), y = evenLine(S);
  assert.ok(Math.abs(y[0] - was[0]) < 0.02 && Math.abs(y.at(-1) - was.at(-1)) < 0.02);
  for (let i = 1; i < y.length; i++) {
    const g = Math.abs(y[i] - y[i - 1]) / 4;
    assert.ok(g < (i > 395 ? 0.095 : 0.06), `slope ${g.toFixed(3)} at ${i}`); // (the climb out of the tunnel is short)
    if (i > 1) assert.ok(Math.abs(y[i] - 2 * y[i - 1] + y[i - 2]) / 4 < 0.01, `kink at ${i}`);
    assert.ok(y[i] < was[i] + 0.65, `raised at ${i}`);
    if (S[i][9] > -900 && was[i] - S[i][9] > 5) assert.ok(y[i] > S[i][9] + 4.6, `headroom at ${i}`);
  }
});

test("the map's road leaves the surveyed deck's end without a step or a corner", () => {
  const D = tidy(data()), s = D.lines[0].s, sec = s.map((q, i) => ({ x: q[0], y: q[1], z: q[2], tx: q[3], tz: q[4], nx: -q[4], nz: q[3], w: q[6], s: i * 4, up0: 0, up1: 0 }));
  sec.forEach((q, i) => { const a = sec[Math.max(0, i - 1)], b = sec[Math.min(sec.length - 1, i + 1)]; q.slope = (b.y - a.y) / (b.s - a.s); });
  const X = Object.assign(Object.create(Expressway.prototype), { lines: [{ s: sec }] });
  for (const [E, d] of [[sec[0], -1], [sec.at(-1), 1]]) for (const by of [-5, 0, 6]) {
    let last = E.y, g0 = E.slope * d;
    for (let a = 4; a <= 640; a += 4) {
      const y = X.meet(E.x + E.tx * d * a, E.z + E.tz * d * a, E.y + by, 0.12) + 0.12, g = (y - last) / 4;
      assert.ok(Math.abs(g - g0) < 0.02, `corner ${a} m on, ${by}`); assert.ok(Math.abs(g) < Math.abs(E.slope) + 0.04, `slope ${g} at ${a} m, ${by}`);
      last = y; g0 = g;
    }
  }
});
