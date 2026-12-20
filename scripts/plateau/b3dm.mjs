// Reading PLATEAU's 3D Tiles 1.0 (b3dm, Draco-compressed glTF, CESIUM_RTC) in Node: the tile's glTF document, its
// batch table (each feature's attributes, by _BATCHID) and the vertices in Earth-centred coordinates (ECEF, metres).
import fs from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import draco3d from 'draco3dgltf';

let io = null;
export async function getIO() {
  if (io) return io;
  io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule() });
  return io;
}

// the b3dm container: feature table (RTC_CENTER), batch table, glb. (A plain .glb tile, 3D Tiles 1.1, comes back
// with no batch table and its coordinates in its own nodes.)
export async function readB3dm(file) {
  const b = fs.readFileSync(file);
  if (b.toString('latin1', 0, 4) === 'glTF') {
    const IO = await getIO();
    const jd = await IO.binaryToJSON(new Uint8Array(b.buffer, b.byteOffset, b.length));
    const rtc = jd.json.extensions?.CESIUM_RTC?.center || [0, 0, 0];
    const strip = (a) => a && a.filter((e) => e !== 'CESIUM_RTC' && e !== 'EXT_structural_metadata' && e !== 'EXT_mesh_features');
    jd.json.extensionsRequired = strip(jd.json.extensionsRequired);
    return { doc: await IO.readJSON(jd), bt: {}, rtc, batchLength: 0 };
  }
  if (b.toString('latin1', 0, 4) !== 'b3dm') throw new Error(`${file}: not b3dm`);
  const ftj = b.readUInt32LE(12), ftb = b.readUInt32LE(16), btj = b.readUInt32LE(20), btb = b.readUInt32LE(24);
  let o = 28;
  const ft = JSON.parse(b.toString('utf8', o, o + ftj).trim() || '{}'); o += ftj + ftb;
  const bt = btj ? JSON.parse(b.toString('utf8', o, o + btj).trim() || '{}') : {}; o += btj + btb;
  // the RTC centre: in the feature table, or in the glTF's CESIUM_RTC extension (which glTF-Transform doesn't know:
  // taken out of the JSON here, and applied by primitives())
  const IO = await getIO();
  const jd = await IO.binaryToJSON(new Uint8Array(b.buffer, b.byteOffset + o, b.length - o));
  let rtc = ft.RTC_CENTER || jd.json.extensions?.CESIUM_RTC?.center || [0, 0, 0];
  const strip = (a) => a && a.filter((e) => e !== 'CESIUM_RTC');
  jd.json.extensionsRequired = strip(jd.json.extensionsRequired);
  jd.json.extensionsUsed = strip(jd.json.extensionsUsed);
  if (jd.json.extensions) delete jd.json.extensions.CESIUM_RTC;
  const doc = await IO.readJSON(jd);
  return { doc, bt, rtc, batchLength: ft.BATCH_LENGTH || 0 };
}

// every primitive's triangles, vertices in ECEF: { pos: Float64Array (x, y, z per vertex), nrm: Float32Array (ECEF
// directions) or null, idx: Uint32Array, batch: Uint32Array|null }
// (3D Tiles 1.0 glTF is y-up: (x, y, z) in the file is (x, -z, y) in the tile's frame, then the RTC centre is added)
export function primitives(doc, rtc) {
  const out = [];
  const scene = doc.getRoot().listScenes()[0];
  const visit = (node, parent) => {
    const m = node.getMatrix(); // (column-major 4x4)
    const M = mul(parent, m);
    const mesh = node.getMesh();
    if (mesh) for (const p of mesh.listPrimitives()) {
      const P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), B = p.getAttribute('_BATCHID') || p.getAttribute('_FEATURE_ID_0'), I = p.getIndices();
      if (!P) continue;
      const n = P.getCount(), pos = new Float64Array(n * 3), v = [0, 0, 0];
      for (let i = 0; i < n; i++) {
        P.getElement(i, v);
        const x = M[0] * v[0] + M[4] * v[1] + M[8] * v[2] + M[12], y = M[1] * v[0] + M[5] * v[1] + M[9] * v[2] + M[13], z = M[2] * v[0] + M[6] * v[1] + M[10] * v[2] + M[14];
        pos[i * 3] = x + rtc[0]; pos[i * 3 + 1] = -z + rtc[1]; pos[i * 3 + 2] = y + rtc[2];
      }
      let nrm = null;
      if (N) {
        nrm = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) {
          N.getElement(i, v);
          const x = M[0] * v[0] + M[4] * v[1] + M[8] * v[2], y = M[1] * v[0] + M[5] * v[1] + M[9] * v[2], z = M[2] * v[0] + M[6] * v[1] + M[10] * v[2];
          const l = Math.hypot(x, y, z) || 1;
          nrm[i * 3] = x / l; nrm[i * 3 + 1] = -z / l; nrm[i * 3 + 2] = y / l;
        }
      }
      const idx = I ? Uint32Array.from(I.getArray()) : Uint32Array.from({ length: n }, (_, i) => i);
      let batch = null;
      if (B) { batch = new Uint32Array(n); const w = [0]; for (let i = 0; i < n; i++) { B.getElement(i, w); batch[i] = w[0]; } }
      // (textured tiles: the photo texture's coordinates, and its image, for sampling the real colours)
      const T = p.getAttribute('TEXCOORD_0'), tex = p.getMaterial()?.getBaseColorTexture();
      let uv = null;
      if (T && tex) { uv = new Float32Array(n * 2); const w = [0, 0]; for (let i = 0; i < n; i++) { T.getElement(i, w); uv[i * 2] = w[0]; uv[i * 2 + 1] = w[1]; } }
      out.push({ pos, nrm, idx, batch, uv, texture: uv ? tex : null, material: p.getMaterial() });
    }
    for (const c of node.listChildren()) visit(c, M);
  };
  for (const n of scene.listChildren()) visit(n, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  return out;
}
function mul(a, b) {
  const o = new Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
}

// ECEF → geodetic (WGS84 / GRS80: the same to well under a millimetre here)
const A = 6378137, F = 1 / 298.257222101, E2 = F * (2 - F);
export function geodetic(x, y, z) {
  const lon = Math.atan2(y, x), p = Math.hypot(x, y);
  let lat = Math.atan2(z, p * (1 - E2)), h = 0;
  for (let i = 0; i < 5; i++) {
    const s = Math.sin(lat), N = A / Math.sqrt(1 - E2 * s * s);
    h = p / Math.cos(lat) - N;
    lat = Math.atan2(z, p * (1 - E2 * N / (N + h)));
  }
  return { lat: lat * 180 / Math.PI, lon: lon * 180 / Math.PI, h };
}

// the leaf tiles of a tileset whose region (radians) overlaps a lat/lon box (degrees)
export function leaves(tilesetFile, box) {
  const j = JSON.parse(fs.readFileSync(tilesetFile, 'utf8'));
  const D = Math.PI / 180, out = [];
  const walk = (t) => {
    const r = t.boundingVolume?.region;
    if (r && (r[2] < box.w * D || r[0] > box.e * D || r[3] < box.s * D || r[1] > box.n * D)) return;
    const kids = t.children || [];
    if (!kids.length && t.content?.uri) out.push({ uri: t.content.uri, region: r });
    for (const c of kids) walk(c);
  };
  walk(j.root);
  return out;
}
