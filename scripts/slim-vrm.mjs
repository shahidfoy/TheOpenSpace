// Slims VRM / GLB character files without touching anything the VRM extension points at.
//
//   node scripts/slim-vrm.mjs [--webp] <file.vrm> [...more]      (rewrites each file in place)
//
// VRoid exports every blend shape (blinks, visemes, expressions) as a dense array over the whole mesh, though
// each one moves only a few percent of the vertices. glTF's sparse accessors store just the vertices that move,
// and three.js reads them as usual. Only accessors and the binary chunk change: meshes, materials, nodes, the
// morph target order and the VRM extension's indices all stay the same, so the character loads and emotes as before.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// --webp: the textures go through Blender's WebP encoder (blender/webp.py); set BLENDER to its path
// --max=1024: with --webp, textures bigger than that are scaled down to it (a phone keeps every texture in GPU memory)
const BLENDER = process.env.BLENDER || 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe';
const WEBP_PY = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'blender', 'webp.py');
const WEBP_Q = 90;
const MAX_TEX = +(process.argv.find((a) => a.startsWith('--max='))?.slice(6) || 0);

const ALIGN = (n) => (n + 3) & ~3;

function slim(file, webp) {
  const buf = fs.readFileSync(file);
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB');
  const jl = buf.readUInt32LE(12);
  const J = JSON.parse(buf.subarray(20, 20 + jl).toString('utf8'));
  const binStart = 20 + jl + 8;
  const BIN = buf.subarray(binStart, binStart + buf.readUInt32LE(20 + jl));
  const viewBytes = (v) => BIN.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength);

  // 1. every float VEC3 morph target accessor (dense, or sparse from an earlier run) becomes sparse: an all-zero
  //    base plus the vertices that move. Moves too small to see are dropped first: VRoid nudges the normals of
  //    nearly every vertex for every expression (half the file), invisible under the toon shading.
  const out = []; // new bufferViews' bytes, appended after the kept ones
  const newViews = [];
  const done = new Set(); // shared accessor → already converted
  let before = 0, after = 0;
  const read = (a) => { // the accessor's full values, sparse or not
    const r = new Float32Array(a.count * 3);
    if (a.bufferView != null) {
      const v = J.bufferViews[a.bufferView], stride = v.byteStride || 12, src = viewBytes(v);
      for (let i = 0; i < a.count; i++) for (let c = 0; c < 3; c++) r[i * 3 + c] = src.readFloatLE((a.byteOffset || 0) + i * stride + c * 4);
    }
    if (a.sparse) {
      const S = a.sparse, iv = viewBytes(J.bufferViews[S.indices.bufferView]), vv = viewBytes(J.bufferViews[S.values.bufferView]);
      const wide = { 5121: 1, 5123: 2, 5125: 4 }[S.indices.componentType]; // (Blender writes bytes when they do)
      for (let k = 0; k < S.count; k++) {
        const i = iv.readUIntLE((S.indices.byteOffset || 0) + k * wide, wide);
        for (let c = 0; c < 3; c++) r[i * 3 + c] = vv.readFloatLE((S.values.byteOffset || 0) + (k * 3 + c) * 4);
      }
    }
    return r;
  };
  const size = (a) => (a.bufferView != null ? a.count * 12 : 0) + (a.sparse ? a.sparse.count * (12 + ({ 5121: 1, 5123: 2, 5125: 4 }[a.sparse.indices.componentType])) : 0);
  for (const m of J.meshes || []) for (const p of m.primitives) for (const t of p.targets || []) for (const [attr, ai] of Object.entries(t)) {
    if (done.has(ai)) continue;
    done.add(ai);
    const a = J.accessors[ai];
    if (a.componentType !== 5126 || a.type !== 'VEC3') continue;
    // below this a move can't be seen: 0.02 mm for a vertex, ~1.5° for a normal
    const eps = attr === 'NORMAL' ? 0.026 : attr === 'POSITION' ? 2e-5 : 0;
    const r = read(a);
    const idx = [];
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < a.count; i++) {
      const x = r[i * 3], y = r[i * 3 + 1], z = r[i * 3 + 2];
      if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) > eps) idx.push(i);
      else r[i * 3] = r[i * 3 + 1] = r[i * 3 + 2] = 0;
    }
    for (let i = 0; i < a.count; i++) for (let c = 0; c < 3; c++) { mn[c] = Math.min(mn[c], r[i * 3 + c]); mx[c] = Math.max(mx[c], r[i * 3 + c]); }
    const big = a.count > 65535;
    const isz = big ? 4 : 2;
    const was = size(a);
    if (idx.length * (12 + isz) >= a.count * 12) { // dense is smaller
      if (!a.sparse) continue;
      const vb = Buffer.alloc(a.count * 12);
      for (let i = 0; i < a.count * 3; i++) vb.writeFloatLE(r[i], i * 4);
      a.bufferView = -1 - (newViews.push({ bytes: vb }) - 1); delete a.byteOffset; delete a.sparse;
      before += was; after += vb.length;
      continue;
    }
    before += was;
    const ib = Buffer.alloc(ALIGN(idx.length * isz)), vb = Buffer.alloc(idx.length * 12);
    idx.forEach((i, k) => {
      if (big) ib.writeUInt32LE(i, k * isz); else ib.writeUInt16LE(i, k * isz);
      for (let c = 0; c < 3; c++) vb.writeFloatLE(r[i * 3 + c], k * 12 + c * 4);
    });
    after += ib.length + vb.length;
    const iv = newViews.push({ bytes: ib }) - 1, vv = newViews.push({ bytes: vb }) - 1;
    delete a.bufferView; delete a.byteOffset;
    a.min = mn; a.max = mx;
    a.sparse = idx.length
      ? { count: idx.length, indices: { bufferView: -1 - iv, componentType: big ? 5125 : 5123 }, values: { bufferView: -1 - vv } }
      : undefined;
    if (!a.sparse) delete a.sparse;
  }

  // 1c. smaller vertex data, losslessly as far as the eye goes:
  //    - skin weights as normalized bytes (glTF core), re-rounded so each vertex still sums to exactly 1
  //    - joint indices as bytes when the file has under 256 nodes (combineSkeletons can renumber up to that)
  //    - triangle indices as 16-bit where the vertices fit (glTF core)
  //    - UVs as normalized 16-bit where they lie in 0..1 (KHR_mesh_quantization; 1/65535 of the texture)
  let geoBefore = 0, geoAfter = 0, quantized = false;
  const comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
  const CT = { 5120: [1, 'readInt8'], 5121: [1, 'readUInt8'], 5122: [2, 'readInt16LE'], 5123: [2, 'readUInt16LE'], 5125: [4, 'readUInt32LE'], 5126: [4, 'readFloatLE'] };
  const readAll = (a) => { // dense accessor → plain numbers (normalized ints left raw)
    const n = comps[a.type], [sz, fn] = CT[a.componentType], v = J.bufferViews[a.bufferView], src = viewBytes(v), stride = v.byteStride || sz * n;
    const r = new Float64Array(a.count * n);
    for (let i = 0; i < a.count; i++) for (let c = 0; c < n; c++) r[i * n + c] = src[fn]((a.byteOffset || 0) + i * stride + c * sz);
    return r;
  };
  const replace = (a, bytes, componentType, normalized, target) => {
    geoBefore += a.count * comps[a.type] * CT[a.componentType][0];
    geoAfter += bytes.length;
    a.bufferView = -1 - (newViews.push({ bytes, extra: target ? { target } : {} }) - 1);
    delete a.byteOffset;
    a.componentType = componentType;
    if (normalized) a.normalized = true; else delete a.normalized;
  };
  const did = new Set();
  const byteJoints = (J.nodes || []).length < 256;
  for (const m of J.meshes || []) for (const p of m.primitives) {
    const at = p.attributes;
    const vc = J.accessors[at.POSITION].count;
    const once = (ai) => ai != null && !did.has(ai) && did.add(ai) && J.accessors[ai].bufferView != null && !J.accessors[ai].sparse;
    if (once(at.WEIGHTS_0) && J.accessors[at.WEIGHTS_0].componentType === 5126) {
      const a = J.accessors[at.WEIGHTS_0], w = readAll(a), b = Buffer.alloc(a.count * 4);
      for (let i = 0; i < a.count; i++) {
        const q = [0, 1, 2, 3].map((c) => Math.round(w[i * 4 + c] * 255));
        const sum = q.reduce((x, y) => x + y, 0);
        if (sum > 0) { let big = 0; for (let c = 1; c < 4; c++) if (q[c] > q[big]) big = c; q[big] += 255 - sum; }
        q.forEach((v, c) => b.writeUInt8(Math.max(0, Math.min(255, v)), i * 4 + c));
      }
      replace(a, b, 5121, true, 34962);
    }
    if (byteJoints && once(at.JOINTS_0) && J.accessors[at.JOINTS_0].componentType === 5123) {
      const a = J.accessors[at.JOINTS_0], j = readAll(a);
      if (j.every((v) => v < 256)) { const b = Buffer.alloc(a.count * 4); j.forEach((v, i) => b.writeUInt8(v, i)); replace(a, b, 5121, false, 34962); }
    }
    if (once(at.TEXCOORD_0) && J.accessors[at.TEXCOORD_0].componentType === 5126) {
      const a = J.accessors[at.TEXCOORD_0], u = readAll(a);
      if (u.every((v) => v >= 0 && v <= 1)) {
        const b = Buffer.alloc(a.count * 4);
        u.forEach((v, i) => b.writeUInt16LE(Math.round(v * 65535), i * 2));
        replace(a, b, 5123, true, 34962);
        a.min = a.min?.map((v) => Math.round(v * 65535) / 65535); a.max = a.max?.map((v) => Math.round(v * 65535) / 65535);
        quantized = true;
      }
    }
    if (vc <= 65535 && once(p.indices) && J.accessors[p.indices].componentType === 5125) {
      const a = J.accessors[p.indices], ix = readAll(a), b = Buffer.alloc(ALIGN(a.count * 2));
      ix.forEach((v, i) => b.writeUInt16LE(v, i * 2));
      replace(a, b, 5123, false, 34963);
    }
  }
  if (quantized) for (const k of ['extensionsUsed', 'extensionsRequired']) if (!(J[k] ||= []).includes('KHR_mesh_quantization')) J[k].push('KHR_mesh_quantization');

  // 1b. --webp: textures re-encoded as WebP (EXT_texture_webp), where that's smaller
  let imgBefore = 0, imgAfter = 0;
  if (webp) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slimvrm-'));
    const list = [];
    (J.images || []).forEach((im, i) => {
      if (im.bufferView == null || im.bufferView < 0 || !/png|jpeg/.test(im.mimeType)) return;
      const f = path.join(dir, `${i}.${im.mimeType === 'image/png' ? 'png' : 'jpg'}`);
      fs.writeFileSync(f, viewBytes(J.bufferViews[im.bufferView]));
      list.push([i, f, path.join(dir, `${i}.webp`)]);
    });
    if (list.length) {
      fs.writeFileSync(path.join(dir, 'list.json'), JSON.stringify(list.map(([, a, b]) => [a, b])));
      execFileSync(BLENDER, ['--background', '--factory-startup', '--python', WEBP_PY, '--', path.join(dir, 'list.json'), String(WEBP_Q), String(MAX_TEX)], { stdio: 'ignore' });
    }
    for (const [i, , w] of list) {
      if (!fs.existsSync(w)) continue;
      const im = J.images[i], wb = fs.readFileSync(w), old = J.bufferViews[im.bufferView].byteLength;
      if (wb.length >= old * 0.9 && !MAX_TEX) continue;
      imgBefore += old; imgAfter += wb.length;
      im.bufferView = -1 - (newViews.push({ bytes: wb }) - 1);
      im.mimeType = 'image/webp';
    }
    fs.rmSync(dir, { recursive: true, force: true });
    if (imgAfter) {
      const isWebp = new Set(J.images.map((im, i) => (im.mimeType === 'image/webp' ? i : -1)));
      for (const t of J.textures || []) if (isWebp.has(t.source)) (t.extensions ||= {}).EXT_texture_webp = { source: t.source };
      for (const k of ['extensionsUsed', 'extensionsRequired']) if (!(J[k] ||= []).includes('EXT_texture_webp')) J[k].push('EXT_texture_webp');
    }
  }

  // 1c. accessors nothing points at (exporters can leave whole old copies of a mesh behind) keep their place in
  //     the list, so no index moves, but lose their data: an accessor without a bufferView reads as zeros
  const refd = new Set();
  for (const m of J.meshes || []) for (const p of m.primitives) {
    for (const ai of Object.values(p.attributes)) refd.add(ai);
    if (p.indices != null) refd.add(p.indices);
    for (const t of p.targets || []) for (const ai of Object.values(t)) refd.add(ai);
  }
  for (const s of J.skins || []) if (s.inverseBindMatrices != null) refd.add(s.inverseBindMatrices);
  for (const an of J.animations || []) for (const s of an.samplers) { refd.add(s.input); refd.add(s.output); }
  let orphans = 0;
  J.accessors.forEach((a, i) => {
    if (refd.has(i) || a.bufferView == null) return;
    orphans += J.bufferViews[a.bufferView].byteLength;
    delete a.bufferView; delete a.byteOffset;
  });

  // 2. keep only the bufferViews something still points at, then append the new ones; rebuild the binary chunk
  const used = new Set();
  for (const a of J.accessors) if (a.bufferView != null) used.add(a.bufferView);
  for (const im of J.images || []) if (im.bufferView != null) used.add(im.bufferView);
  const scan = (o) => { // extensions (e.g. draco) may point at bufferViews too
    if (!o || typeof o !== 'object') return;
    for (const [k, x] of Object.entries(o)) { if (k === 'bufferView' && typeof x === 'number' && x >= 0) used.add(x); else scan(x); }
  };
  scan(J.meshes); scan(J.extensions);
  const remap = new Map();
  const views = [];
  let off = 0;
  const chunks = [];
  const put = (bytes, extra) => {
    const pad = ALIGN(off) - off;
    if (pad) { chunks.push(Buffer.alloc(pad)); off += pad; }
    const v = { buffer: 0, byteOffset: off, byteLength: bytes.length, ...extra };
    chunks.push(bytes); off += bytes.length;
    return views.push(v) - 1;
  };
  J.bufferViews.forEach((v, i) => {
    if (!used.has(i)) return;
    const extra = {};
    if (v.byteStride) extra.byteStride = v.byteStride;
    if (v.target) extra.target = v.target;
    if (v.name) extra.name = v.name;
    remap.set(i, put(Buffer.from(viewBytes(v)), extra));
  });
  const nv = newViews.map((n) => put(n.bytes, n.extra || {}));
  const fix = (o) => {
    if (!o || typeof o !== 'object') return;
    for (const [k, x] of Object.entries(o)) {
      if (k === 'bufferView' && typeof x === 'number') o[k] = x < 0 ? nv[-1 - x] : remap.get(x);
      else fix(x);
    }
  };
  fix(J.accessors); fix(J.images); fix(J.meshes); fix(J.extensions);
  J.bufferViews = views;
  const total = ALIGN(off);
  if (total > off) chunks.push(Buffer.alloc(total - off));
  J.buffers = [{ byteLength: total }];

  // 3. write the GLB back
  let js = Buffer.from(JSON.stringify(J), 'utf8');
  js = Buffer.concat([js, Buffer.alloc(ALIGN(js.length) - js.length, 0x20)]);
  const bin = Buffer.concat(chunks);
  const head = Buffer.alloc(12);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4);
  head.writeUInt32LE(12 + 8 + js.length + 8 + bin.length, 8);
  const jh = Buffer.alloc(8); jh.writeUInt32LE(js.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8); bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  const res = Buffer.concat([head, jh, js, bh, bin]);
  fs.writeFileSync(file, res);
  const mb = (n) => (n / 1048576).toFixed(1);
  console.log(`${file}: ${mb(buf.length)} → ${mb(res.length)} MB (morphs ${mb(before)} → ${mb(after)}, vertices ${mb(geoBefore)} → ${mb(geoAfter)}, textures ${mb(imgBefore)} → ${mb(imgAfter)} MB${orphans ? `, ${mb(orphans)} MB of unused data dropped` : ''})`);
}

const args = process.argv.slice(2);
for (const p of args.filter((a) => !a.startsWith('--'))) slim(p, args.includes('--webp'));
