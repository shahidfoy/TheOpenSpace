// Slims VRM / GLB character files without touching anything the VRM extension points at.
//
//   node scripts/slim-vrm.mjs <file.vrm> [...more]      (rewrites each file in place)
//
// VRoid exports every blend shape (blinks, visemes, expressions) as a dense array over the whole mesh, though
// each one moves only a few percent of the vertices. glTF's sparse accessors store just the vertices that move,
// and three.js reads them as usual. Only accessors and the binary chunk change: meshes, materials, nodes, the
// morph target order and the VRM extension's indices all stay the same, so the character loads and emotes as before.
import fs from 'node:fs';

const ALIGN = (n) => (n + 3) & ~3;

function slim(path) {
  const buf = fs.readFileSync(path);
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB');
  const jl = buf.readUInt32LE(12);
  const J = JSON.parse(buf.subarray(20, 20 + jl).toString('utf8'));
  const binStart = 20 + jl + 8;
  const BIN = buf.subarray(binStart, binStart + buf.readUInt32LE(20 + jl));
  const viewBytes = (v) => BIN.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength);

  // 1. every dense float VEC3 morph target accessor becomes sparse (all-zero base + the vertices that move)
  const out = []; // new bufferViews' bytes, appended after the kept ones
  const newViews = [];
  const done = new Map(); // shared accessor → already converted
  let before = 0, after = 0;
  for (const m of J.meshes || []) for (const p of m.primitives) for (const t of p.targets || []) for (const ai of Object.values(t)) {
    if (done.has(ai)) continue;
    done.set(ai, true);
    const a = J.accessors[ai];
    if (a.sparse || a.bufferView == null || a.componentType !== 5126 || a.type !== 'VEC3') continue;
    const v = J.bufferViews[a.bufferView];
    const stride = v.byteStride || 12;
    const src = viewBytes(v);
    const f = (i, c) => src.readFloatLE((a.byteOffset || 0) + i * stride + c * 4);
    const idx = [];
    for (let i = 0; i < a.count; i++) if (f(i, 0) !== 0 || f(i, 1) !== 0 || f(i, 2) !== 0) idx.push(i);
    const big = a.count > 65535;
    const isz = big ? 4 : 2;
    if (idx.length * (12 + isz) >= a.count * 12) continue; // dense is smaller: leave it
    before += a.count * 12;
    const ib = Buffer.alloc(ALIGN(idx.length * isz)), vb = Buffer.alloc(idx.length * 12);
    idx.forEach((i, k) => {
      if (big) ib.writeUInt32LE(i, k * isz); else ib.writeUInt16LE(i, k * isz);
      for (let c = 0; c < 3; c++) vb.writeFloatLE(f(i, c), k * 12 + c * 4);
    });
    after += ib.length + vb.length;
    const iv = newViews.push({ bytes: ib }) - 1, vv = newViews.push({ bytes: vb }) - 1;
    delete a.bufferView; delete a.byteOffset;
    a.sparse = idx.length
      ? { count: idx.length, indices: { bufferView: -1 - iv, componentType: big ? 5125 : 5123 }, values: { bufferView: -1 - vv } }
      : undefined;
    if (!a.sparse) delete a.sparse;
  }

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
  const nv = newViews.map((n) => put(n.bytes, {}));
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
  fs.writeFileSync(path, res);
  console.log(`${path}: ${(buf.length / 1048576).toFixed(1)} → ${(res.length / 1048576).toFixed(1)} MB (morphs ${(before / 1048576).toFixed(1)} → ${(after / 1048576).toFixed(1)} MB)`);
}

for (const p of process.argv.slice(2)) slim(p);
