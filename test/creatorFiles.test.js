// The creator's models come packed where they can, and as they are where they cannot (src/creator/files.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { fileOf } from '../src/creator/files.js';

const model = Buffer.from('glTF and whatever a model is made of'), page = Buffer.from('<!doctype html><title>The Open Space</title>');
// what the host has, by name → what is asked of it
function host(t, has) { const asked = []; t.mock.method(globalThis, 'fetch', async (u) => { asked.push(u); return has[u] ? new Response(has[u]) : new Response('', { status: 404 }); }); return asked; }
const text = async (u, packed = true) => Buffer.from(await fileOf(u, packed)).toString();

test('the packed copy is unpacked, and fetched once for everybody', async (t) => {
  const asked = host(t, { 'a.vrm.gz': gzipSync(model) });
  assert.deepEqual(await Promise.all([text('a.vrm'), text('a.vrm')]), [String(model), String(model)]); await text('a.vrm'); assert.deepEqual(asked, ['a.vrm.gz']);
});
test('a copy the host has unpacked already is taken as it is', async (t) => { const asked = host(t, { 'b.vrm.gz': model }); assert.equal(await text('b.vrm'), String(model)); assert.deepEqual(asked, ['b.vrm.gz']); });
test('without a good copy the plain file does', async (t) => {
  host(t, { 'c.vrm': model, 'd.vrm.gz': page, 'd.vrm': model, 'e.vrm.gz': gzipSync(model).subarray(0, 20), 'e.vrm': model });
  for (const u of ['c.vrm', 'd.vrm', 'e.vrm']) assert.equal(await text(u), String(model), u);
});
test('a browser that cannot unpack never asks for the copy', async (t) => { const asked = host(t, { 'f.vrm.gz': gzipSync(model), 'f.vrm': model }), D = globalThis.DecompressionStream; t.after(() => { globalThis.DecompressionStream = D; }); globalThis.DecompressionStream = undefined; assert.equal(await text('f.vrm'), String(model)); assert.deepEqual(asked, ['f.vrm']); });
test('one that failed is asked for again', async (t) => { host(t, {}); await assert.rejects(text('g.vrm')); t.mock.restoreAll(); host(t, { 'g.vrm': model }); assert.equal(await text('g.vrm'), String(model)); });
