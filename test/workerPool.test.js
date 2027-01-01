import test from 'node:test';
import assert from 'node:assert/strict';
import { workerPool } from '../src/render/osm/workerPool.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function setup(most, idle = 20) {
  const made = [], heard = [];
  const P = workerPool({ most, idle, answer: (e) => heard.push(e.data), make: () => { const w = { n: made.length, got: [], ended: false, postMessage(j) { this.got.push(j); }, terminate() { this.ended = true; }, say(d) { this.onmessage({ data: d }); } }; made.push(w); return w; } });
  return { P, made, heard };
}

test('jobs that come together are shared out, one that comes alone goes to the first', () => {
  const { P, made } = setup(3, 30);
  P.postMessage('a'); P.postMessage('b'); P.postMessage('c'); P.postMessage('d');
  assert.deepEqual(made.map((w) => w.got), [['a', 'd'], ['b'], ['c']]);
  made[0].say(1); made[0].say(1); made[1].say(1);
  P.postMessage('e');
  assert.deepEqual(made[0].got, ['a', 'd', 'e']);
  for (const w of made.slice(0, 1)) w.say(1);
  made[2].say(1); // (so no timer is left but theirs)
});
test('one with nothing to do is closed, one at work is not, and work starts a new one', async () => {
  const { P, made, heard } = setup(2);
  P.postMessage('a'); P.postMessage('b');
  made[0].say('done a');
  await wait(60);
  assert.equal(made[0].ended, true);
  assert.equal(made[1].ended, false);
  assert.equal(P.running, 1);
  made[1].say('done b'); P.postMessage('c'); // (asked again before it went: it stays)
  await wait(60);
  assert.equal(made[1].ended, false);
  assert.deepEqual(made[1].got, ['b', 'c']);
  made[1].say('done c');
  await wait(60);
  assert.equal(P.running, 0);
  P.postMessage('d');
  assert.equal(made.length, 3);
  made[2].say('done d');
  await wait(60);
  assert.deepEqual(heard, ['done a', 'done b', 'done c', 'done d']);
});
