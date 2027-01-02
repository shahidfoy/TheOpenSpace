import test from 'node:test';
import assert from 'node:assert/strict';
import { EMPTIES, FULL, MOST, Sorting, board, coloursAt, fits, pure, solve, sorted } from '../src/sim/colourSort.js';

test('every level is whole, the same each time, and the way to its end leads there', () => {
  for (let level = 1; level <= 60; level++) {
    const T = board(level), n = coloursAt(level), count = Array(n).fill(0); for (const c of T.flat()) count[c]++;
    assert.ok(n >= 3 && n <= MOST); assert.equal(T.length, n + EMPTIES); assert.ok(count.every((x) => x === FULL)); assert.ok(!T.some(pure)); assert.deepEqual(board(level), T);
    const S = new Sorting({ level }); for (const [a, b] of solve(S.T)) assert.ok(S.pour(a, b) > 0, `level ${level}`); assert.ok(S.done, `level ${level}`);
  }
});
test('only onto its own colour or into an empty flask, and only as much as fits', () => {
  const T = [[0, 1, 1], [1, 1, 1], [0], [], [2, 2, 2, 2]];
  assert.equal(fits(T, 0, 1), 1); assert.equal(fits(T, 0, 2), 0); assert.equal(fits(T, 0, 3), 2); assert.equal(fits(T, 0, 0), 0); assert.equal(fits(T, 3, 0), 0);
  assert.equal(fits(T, 4, 3), 0, 'a finished flask stays'); assert.equal(fits(T, 0, 9), 0);
});
test('undo, start again and the spare flask', () => {
  const S = new Sorting({ level: 4 }), first = S.T, [a, b] = S.hint(); S.pour(a, b); assert.ok(S.spare()); assert.ok(!S.spare(), 'once a level');
  assert.ok(S.undo()); assert.deepEqual(S.T, [...first, []], 'the spare one stays'); assert.ok(!S.undo()); S.restart(); assert.deepEqual(S.T, first); assert.ok(!S.spared);
});
test('hints followed one by one reach the end, from a board already played on', () => {
  for (const level of [3, 9, 15, 22]) { const S = new Sorting({ level }); let n = 0; for (let h; (h = S.hint()) && n < 200; n++) S.pour(...h); assert.ok(S.done, `level ${level} after ${n}`); S.next(); assert.equal(S.level, level + 1); }
});
test('a dead end is known for one', () => {
  const S = new Sorting(); S.T = [[0, 1, 0, 1], [1, 0, 1, 0], [2, 2, 2, 2]]; assert.ok(S.stuck); assert.equal(S.hint(), null); assert.ok(!sorted(S.T));
});
test('what was kept comes back; what is broken does not', () => {
  const S = new Sorting({ level: 5 }); S.pour(...S.hint()); const K = JSON.parse(JSON.stringify(S.save())); assert.deepEqual(new Sorting(K).T, S.T);
  for (const bad of [null, {}, { level: -2 }, { level: 5, T: [[0]] }, { level: 5, T: 'x' }, { level: 5, T: K.T.map((t) => t.map(() => 0)) }]) { const B = new Sorting(bad); assert.deepEqual(B.T, board(B.level)); }
});
test('finding a way is quick enough to do on a tap', () => { const t = performance.now(); for (let l = 1; l <= 40; l++) board(l); assert.ok((performance.now() - t) / 40 < 150); });
