import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CHARACTERS, undecided, decided } from '../src/render/chars/roster.js';
import { MISSIONS } from '../src/data/missions.js';

const kept = (o) => ({ getItem: (k) => o[k] ?? null });
test('only a new player is asked who they are', () => {
  assert.equal(undecided(kept({})), true);
  assert.equal(undecided(kept({ openspace_save_v1: '{"seenIntro":false}' })), true, 'opened the page once and left');
  assert.equal(undecided(kept({ openspace_save_v1: '{"seenIntro":true}' })), false, 'has played, as who they were');
  assert.equal(undecided(kept({ openspace_char2: 'rachael' })), false, 'has picked');
  assert.equal(undecided({ getItem() { throw new Error('no storage'); } }), false);
  decided();
  assert.equal(undecided(kept({})), false, 'asked once, even where nothing is kept');
});
test('everybody on offer has a picture and a model', () => {
  for (const c of CHARACTERS.filter((x) => !x.made)) for (const f of [c.thumb, ...c.outfits.map((o) => o.file)]) assert.ok(fs.existsSync('public/characters/' + f), f);
});
test('every mission has its picture', () => {
  for (const m of Object.values(MISSIONS)) if (m.pic) assert.ok(fs.existsSync(`public/scenes/${m.pic}.webp`), m.pic);
});
