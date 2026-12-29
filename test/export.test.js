import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileName, named, readGlb, sized, tidy, writeGlb } from '../src/creator/export.js';
const base = () => { const f = readGlb(new Uint8Array(fs.readFileSync('public/characters/creator/woman.vrm'))); return { j: f.j, views: f.j.bufferViews.map((v) => f.bin.slice(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength)) }; };
// every number in the file that points at something points at something there is
function sound(j) {
  const V = j.extensions.VRM, ok = (i, l, what) => assert.ok(i >= 0 && i < l.length, `${what} ${i} of ${l.length}`); assert.equal(V.materialProperties.length, j.materials.length); V.materialProperties.forEach((m, i) => { assert.equal(m.name, j.materials[i].name); for (const t of Object.values(m.textureProperties)) ok(t, j.textures, 'texture'); });
  for (const a of j.accessors) ok(a.bufferView, j.bufferViews, 'view'); for (const t of j.textures) ok(t.source, j.images, 'image'); for (const n of j.nodes) { if (n.mesh !== undefined) ok(n.mesh, j.meshes, 'mesh'); if (n.skin !== undefined) ok(n.skin, j.skins, 'skin'); }
  for (const s of j.skins) assert.equal(j.accessors[s.inverseBindMatrices].count, s.joints.length); for (const m of j.meshes) for (const p of m.primitives) { ok(p.material, j.materials, 'material'); ok(p.indices, j.accessors, 'indices'); for (const a of Object.values(p.attributes)) ok(a, j.accessors, 'attribute'); for (const t of p.targets || []) for (const a of Object.values(t)) ok(a, j.accessors, 'target'); }
  for (const g of V.blendShapeMaster.blendShapeGroups) for (const b of g.binds) { ok(b.mesh, j.meshes, 'expression'); ok(b.index, j.meshes[b.mesh].primitives[0].targets, 'shape'); }
}
test('a downloaded character is a sound file, with nothing left over that is not worn', () => {
  const { j, views } = base(), hair = j.nodes.find((n) => n.mesh !== undefined && /^Hair/.test(j.meshes[n.mesh].name)), faces = j.extensions.VRM.blendShapeMaster.blendShapeGroups.map((g) => g.binds.length), n = j.meshes.length; delete hair.mesh; delete hair.skin;
  named(j, 'Mika'); tidy(j); const f = readGlb(writeGlb(j, views)); sound(f.j); assert.ok(f.j.meshes.length < n); assert.ok(!f.j.meshes.some((m) => /^Hair/.test(m.name))); assert.deepEqual(f.j.extensions.VRM.blendShapeMaster.blendShapeGroups.map((g) => g.binds.length), faces); assert.equal(f.j.extensions.VRM.meta.title, 'Mika'); assert.equal(f.j.extensions.VRM.meta.author, 'Made in The Open Space');
});
test('its height and shoulders are part of it', () => {
  const at = (j, name) => { const p = [0, 0, 0], up = {}; j.nodes.forEach((n, i) => (n.children || []).forEach((c) => { up[c] = i; })); for (let i = j.nodes.findIndex((n) => n.name === name); i !== undefined; i = up[i]) (j.nodes[i].translation || [0, 0, 0]).forEach((x, k) => { p[k] += x; }); return p; };
  const a = base(), b = base(), c = base(); sized(b.j, b.views, 1.1, 1); sized(c.j, c.views, 1, 1.14); at(b.j, 'J_Bip_C_Head').forEach((x, k) => assert.ok(Math.abs(x - at(a.j, 'J_Bip_C_Head')[k] * 1.1) < 1e-4)); assert.ok(Math.abs(at(c.j, 'J_Bip_L_UpperArm')[0]) > Math.abs(at(a.j, 'J_Bip_L_UpperArm')[0])); assert.ok(Math.abs(at(c.j, 'J_Bip_L_UpperLeg')[0] - at(a.j, 'J_Bip_L_UpperLeg')[0]) < 1e-6);
  tidy(b.j); sound(readGlb(writeGlb(b.j, b.views)).j);
});
test('its file has a name any computer takes', () => { assert.equal(fileName('Áine  Ō'), 'Áine-Ō.vrm'); assert.equal(fileName('../a:b*"c'), 'abc.vrm'); assert.equal(fileName(''), 'my-character.vrm'); assert.equal(fileName('???'), 'my-character.vrm'); });
