// Packs a landmark model file small: node scripts/slim-landmarks.mjs <in.glb> <out.glb>
//
// Most faces of the landmarks are flat, and a flat face needs no normals in the file: the game works them out as it
// loads it (streetKit.js convert). Without them, neighbouring faces can share their corners, which Draco packs far
// better. So each part is split in two: its flat faces go without normals, its rounded ones keep theirs. The Blender
// build (blender/build_landmarks_west.py) runs this on its own output, before any compression, so nothing is rounded
// twice.
import fs from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRDracoMeshCompression } from '@gltf-transform/extensions';
import draco3d from 'draco3dgltf';

const [,, src, dst] = process.argv;
if (!src || !dst) { console.error('usage: node scripts/slim-landmarks.mjs <in.glb> <out.glb>'); process.exit(1); }

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'draco3d.decoder': await draco3d.createDecoderModule(),
  'draco3d.encoder': await draco3d.createEncoderModule(),
});
const doc = await io.read(src), root = doc.getRoot(), buffer = root.listBuffers()[0];

const BITS = 15; // corners are rounded to 1 / 2^15 of a part's size

// is triangle a, b, c flat: the same normal at its corners, and the one its winding gives? (A face stored the other way
// round keeps its normals, or it would be lit from the wrong side. So does a sliver: `step`, the rounding of its corners,
// would tip it over)
function isFlat(P, N, a, b, c, step) {
  a *= 3; b *= 3; c *= 3;
  for (const q of [b, c]) if (N[q] * N[a] + N[q + 1] * N[a + 1] + N[q + 2] * N[a + 2] < 0.9998) return false;
  const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
  const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
  const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z);
  const long = Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(ux - vx, uy - vy, uz - vz));
  return l > long * step * 8 && (x * N[a] + y * N[a + 1] + z * N[a + 2]) / l > 0.998;
}

// a part made of the triangles `corners` (three vertices each), its shared corners stored once
function part(material, P, N, corners) {
  const seen = new Map(), pos = [], nor = [], idx = [];
  for (const i of corners) {
    const v = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], n = N ? [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]] : [];
    const key = v.concat(n).join();
    let j = seen.get(key);
    if (j == null) { seen.set(key, (j = pos.length / 3)); pos.push(...v); nor.push(...n); }
    idx.push(j);
  }
  const acc = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  const p = doc.createPrimitive().setMaterial(material).setAttribute('POSITION', acc('VEC3', new Float32Array(pos))).setIndices(acc('SCALAR', new Uint32Array(idx)));
  return N ? p.setAttribute('NORMAL', acc('VEC3', new Float32Array(nor))) : p;
}

let flat = 0, round = 0;
const old = new Set(); // (parts can share these: thrown away once every part is done)
for (const mesh of root.listMeshes()) {
  for (const p of mesh.listPrimitives()) {
    const P = p.getAttribute('POSITION').getArray(), N = p.getAttribute('NORMAL')?.getArray(), I = p.getIndices().getArray();
    const F = [], R = [], lo = p.getAttribute('POSITION').getMin([]), hi = p.getAttribute('POSITION').getMax([]);
    const step = Math.max(...hi.map((v, k) => v - lo[k])) / 2 ** BITS;
    for (let t = 0; t < I.length; t += 3) (!N || isFlat(P, N, I[t], I[t + 1], I[t + 2], step) ? F : R).push(I[t], I[t + 1], I[t + 2]);
    for (const a of [p.getIndices(), ...p.listAttributes()]) old.add(a);
    mesh.removePrimitive(p);
    if (F.length) mesh.addPrimitive(part(p.getMaterial(), P, null, F));
    if (R.length) mesh.addPrimitive(part(p.getMaterial(), P, N, R));
    p.dispose();
    flat += F.length / 3; round += R.length / 3;
  }
}
old.forEach((a) => a.dispose());
doc.createExtension(KHRDracoMeshCompression).setRequired(true).setEncoderOptions({
  method: KHRDracoMeshCompression.EncoderMethod.EDGEBREAKER, encodeSpeed: 0, decodeSpeed: 3, quantizationBits: { POSITION: BITS, NORMAL: 8 },
});
await io.write(dst, doc);
console.log(`${dst}: ${flat} flat and ${round} rounded triangles, ${Math.round(fs.statSync(dst).size / 1024)} KB`);
