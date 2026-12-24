// THE REAL CARS: free, CC BY models from Sketchfab (credited in public/models/CREDITS.txt), turned into the game's
// vehicle-kit layout so the rig drives them like the hand-built kit (src/render/drive/vehicleModels.js convertKit):
//
//   asset_<key>            the vehicle, front at +z, wheels on y = 0, scaled to its real length
//     <meshes>             named by what they are: T_paint (tinted per car), S_glass / S_chrome / S_rubber /
//                          S_trim (the game's glossy surfaces, own colour kept), G_head / G_brake / G_rev / G_indL /
//                          G_indR (lamps the game switches), base_* (plain colour), X_* (textured: kept as is)
//     wheel_<name>         an empty on each axle (the rig spins and steers it), its meshes under it
//     seat_driver          where the driver sits
//
// The originals stay outside the repo (<assets>/vehicles/sketchfab/<folder>/scene.gltf); each is read, flattened,
// turned and scaled, its wheels found (the tyres are the round pieces standing on the ground at the four corners;
// everything inside a tyre goes with it), its materials sorted (by name where the author named them, else by
// colour, shine and where they sit), and written to public/cars/<key>.glb with meshopt geometry and WebP textures.
//
//   node scripts/build-cars.mjs [key ...]          (no keys = all)
//   node scripts/build-cars.mjs --probe [key ...]  print what was found, write nothing

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';

const SRC = path.resolve(process.env.TOS_ASSETS || path.join(process.cwd(), '..', '..', 'game-assets'), 'vehicles', 'sketchfab');
const OUT = path.resolve('public', 'cars');

// dir: the download's folder · len: real length (m) · turn: quarter turns about y that bring the front to +z after
// the long axis is laid along z (0 or 2) · tex: texture size · keep: share of triangles to keep (heavy originals) ·
// rhd: right-hand drive (the seat) · paint: material names that are the body paint, when the colour test can't tell
// · lights: material name → lamp, for authors who didn't name theirs · drop: material names to leave out (a shadow
// plane, a ground under the car) · zup: the file is modelled z-up
export const CARS = {
  r34: { dir: 'nissan_skyline_r34_gt-r', len: 4.6, turn: 0, rhd: true },
  p930: { dir: 'porsche_911_930_turbo_1975', len: 4.29, turn: 0 },
  prius: { dir: 'toyota_prius_2012', len: 4.48, turn: 2, rhd: true },
  challenger: { dir: 'free__dodge_challenger_srt', len: 5.02, turn: 0, keep: 0.45, err: 0.006 },
  crownvic: { dir: 'free_ford_crown_victoria_2005', len: 5.39, turn: 0 },
  crown: { dir: '2001_toyota_crown_comfort_s10', len: 4.6, turn: 0, rhd: true },
  cast: { dir: '2015_daihastu_cast_sport_saii_la250s', len: 3.4, turn: 0, rhd: true },
  hiace: { dir: 'low_poly_2013_toyota_hiace', len: 4.7, turn: 0, rhd: true },
  erga: { dir: 'isuzu_erga_mio_bus', len: 10.5, turn: 0, rhd: true }, // (comes out front to -z: the game turns it round, BUILT_BACKWARDS in vehicleModels.js; use turn: 2 and drop it from there on a rebuild)
  elf: { dir: 'isuzu_elf_series', len: 6.0, turn: 0, rhd: true, keep: 0.25, err: 0.01, noGuess: true },
  vino: { dir: '2004_yamaha_vino_50_xc50rsa26j5st', len: 1.68, turn: 0, bike: true },
  h2: { dir: 'kawasaki_ninja_h2_free', len: 2.09, turn: 0, bike: true, keep: 0.25, err: 0.008 },
  harley: { dir: 'harley-davidson_flhtp-electra_glide_police_l.a.', len: 2.49, turn: 2, bike: true, keep: 0.3, err: 0.008 },
  ae86: { dir: 'toyota_corolla_ae86_trueno', len: 4.18, turn: 0, rhd: true },
  rx7: { dir: 'mazda_rx-7_fd', len: 4.3, turn: 0, rhd: true },
  mx5: { dir: 'mazda_miata_mx-5_na', len: 3.97, turn: 0, rhd: true },
  nsx: { dir: 'honda_nsx_1990', len: 4.4, turn: 0, rhd: true, keep: 0.35, err: 0.006 },
  cedric: { dir: 'nissan_cedric_brougham_hy33', len: 4.86, turn: 2, rhd: true },
  rav4: { dir: '2021_toyota_rav4_hybrid', len: 4.6, turn: 0, keep: 0.5, err: 0.006, paint: ['Silver_Sky_Metallic'] },
  crv: { dir: '2025_honda_cr-v_1.5_vtec_turbo_cvt', len: 4.7, turn: 0 },
  gclass: { dir: 'mercedes_benz_g-class_w263', len: 4.66, turn: 0, paint: ['Material.001'] },
  f150: { dir: 'ford_f-150', len: 5.9, turn: 0, keep: 0.3, err: 0.006 },
  tx4: { dir: 'lti_tx4_london_taxi', len: 4.57, turn: 0, rhd: true, zup: true, keep: 0.25, err: 0.008 },
  camry: { dir: 'toyota_camry_2020', len: 4.88, turn: 0, keep: 0.5, err: 0.006 },
  civic: { dir: 'honda_civic_type_r_-98_free_asset', len: 4.18, turn: 0, rhd: true, keep: 0.4, err: 0.006 },
  model3: { dir: 'tesla_m3_model', len: 4.69, turn: 0, keep: 0.4, err: 0.006 },
  mini: { dir: 'mini_cooper_s_facelift', len: 3.88, turn: 0 },
  lc200: { dir: 'toyota_land_cruiser_j200_2017', len: 4.95, turn: 0, drop: /^(material_0|edge_color\d+)$/, keep: 0.6, err: 0.006 },
  s14: { dir: 'nissan_200sx_silvia_s14', len: 4.5, turn: 0, rhd: true },
  fc: { dir: 'mazda_rx-7_fc', len: 4.3, turn: 0, rhd: true, drop: /^Material\.010$/ },
  ambo: { dir: 'shvan_92_ambulance_-_low_poly_model', len: 5.6, turn: 2 },
  vellfire: { dir: '2022_toyota_vellfire', len: 4.94, turn: 2, rhd: true, keep: 0.1, err: 0.006 }, // (dark paints only in game: light ones show the simplified panels)
  wrx: { dir: 'subaru_impreza_wrx_sti_gdb', len: 4.47, turn: 2, rhd: true },
  // Japan's ambulance (a Toyota Himedic-style high-roof van): the lamps by material name
  jambo: { dir: 'japanese_ambulance_van', len: 5.65, turn: 0, rhd: true, paint: ['Body'], lights: { Flashlights: 'beaconR', White_Lights: 'head', Rear_Glass: 'brake' } },
};

const PROBE = process.argv.includes('--probe');
const keys = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const sat = (c) => { const mx = Math.max(c[0], c[1], c[2]), mn = Math.min(c[0], c[1], c[2]); return mx > 1e-4 ? (mx - mn) / mx : 0; };

function xform(m, x, y, z) { return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]]; }
function xdir(m, x, y, z) { const v = [m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z]; const l = Math.hypot(...v) || 1; return v.map((a) => a / l); }

async function build(key) {
  const C = CARS[key];
  const file = path.join(SRC, C.dir, 'scene.gltf');
  const doc = await io.read(file);
  const root = doc.getRoot();

  // ---- every triangle in world space, with its material
  const src = []; // { mat, P: Float32Array(9), N, UV|null }
  for (const scene of root.listScenes()) scene.traverse((node) => {
    const mesh = node.getMesh();
    if (!mesh) return;
    const M = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      if (prim.getMode() !== 4) continue;
      if (C.drop && C.drop.test(prim.getMaterial()?.getName() || '')) continue; // (a shadow plane or a ground under the car)
      const pos = prim.getAttribute('POSITION'), nor = prim.getAttribute('NORMAL'), uv = prim.getAttribute('TEXCOORD_0');
      if (!pos) continue;
      const idx = prim.getIndices(), n = idx ? idx.getCount() : pos.getCount();
      const P = [], N = [], U = [], a = [0, 0, 0], b = [0, 0];
      for (let i = 0; i < n; i++) {
        const v = idx ? idx.getScalar(i) : i;
        pos.getElement(v, a); P.push(...xform(M, a[0], a[1], a[2]));
        if (nor) { nor.getElement(v, a); N.push(...xdir(M, a[0], a[1], a[2])); } else N.push(0, 1, 0);
        if (uv) { uv.getElement(v, b); U.push(b[0], b[1]); }
      }
      if (C.zup) for (const A of [P, N]) for (let i = 0; i < A.length; i += 3) { const y = A[i + 1]; A[i + 1] = A[i + 2]; A[i + 2] = -y; } // (modelled z-up)
      src.push({ mat: prim.getMaterial(), P: Float32Array.from(P), N: Float32Array.from(N), UV: uv ? Float32Array.from(U) : null });
    }
  });

  // ---- lay it along z, front to +z, scale to length, wheels on y = 0, centred
  const bb = (list) => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const s of list) for (let i = 0; i < s.P.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], s.P[i + k]); hi[k] = Math.max(hi[k], s.P[i + k]); } return { lo, hi }; };
  let B = bb(src);
  let quarter = (B.hi[0] - B.lo[0] > B.hi[2] - B.lo[2] ? 1 : 0) + (C.turn || 0);
  const cx0 = (B.lo[0] + B.hi[0]) / 2, cz0 = (B.lo[2] + B.hi[2]) / 2;
  const rot = (x, z, q) => { for (let i = 0; i < (q & 3); i++) [x, z] = [z, -x]; return [x, z]; };
  for (const s of src) for (let i = 0; i < s.P.length; i += 3) {
    let [x, z] = rot(s.P[i] - cx0, s.P[i + 2] - cz0, quarter); s.P[i] = x; s.P[i + 2] = z;
    [x, z] = rot(s.N[i], s.N[i + 2], quarter); s.N[i] = x; s.N[i + 2] = z;
  }
  B = bb(src);
  const k = C.len / (B.hi[2] - B.lo[2]);
  const off = [-(B.lo[0] + B.hi[0]) / 2, -B.lo[1], -(B.lo[2] + B.hi[2]) / 2];
  for (const s of src) for (let i = 0; i < s.P.length; i += 3) for (let a = 0; a < 3; a++) s.P[i + a] = (s.P[i + a] + off[a]) * k;
  B = bb(src);
  const L = B.hi[2] - B.lo[2], W = B.hi[0] - B.lo[0], H = B.hi[1];

  // ---- connected pieces (welded by position) in each primitive
  const parts = [];
  for (const s of src) {
    const nt = s.P.length / 9, q = 1e-3, key3 = (i) => `${Math.round(s.P[i] / q)},${Math.round(s.P[i + 1] / q)},${Math.round(s.P[i + 2] / q)}`;
    const par = new Int32Array(nt).map((_, i) => i), find = (i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
    const seen = new Map();
    for (let t = 0; t < nt; t++) for (let c = 0; c < 3; c++) { const kk = key3(t * 9 + c * 3), o = seen.get(kk); if (o === undefined) seen.set(kk, t); else par[find(t)] = find(o); }
    const groups = new Map();
    for (let t = 0; t < nt; t++) { const r = find(t); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(t); }
    for (const tris of groups.values()) {
      const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (const t of tris) for (let c = 0; c < 9; c += 3) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], s.P[t * 9 + c + a]); hi[a] = Math.max(hi[a], s.P[t * 9 + c + a]); }
      parts.push({ s, tris, lo, hi, c: lo.map((v, a) => (v + hi[a]) / 2), d: lo.map((v, a) => hi[a] - v), wheel: -1 });
    }
  }

  // ---- the tyres: round, standing on the ground, at the corners
  const bike = !!C.bike;
  const tyres = parts.filter((p) => p.lo[1] < 0.05 * H + 0.04 && p.d[1] > 0.3 && p.d[1] < Math.min(1.5, H * 0.7)
    && p.d[2] / p.d[1] > 0.7 && p.d[2] / p.d[1] < 1.4 && p.d[0] < Math.min(0.7, W * 0.45) && Math.abs(p.c[2]) > 0.15 * L
    && (bike || Math.abs(p.c[0]) > 0.18 * W));
  const wheels = [];
  for (const p of tyres.sort((a, b) => b.d[1] - a.d[1])) {
    const w = wheels.find((w) => Math.abs(w.cz - p.c[2]) < w.R * 0.8 && (bike || Math.sign(w.cx) === Math.sign(p.c[0])) && Math.abs(w.cx - p.c[0]) < 0.9);
    if (w) { for (let a = 0; a < 3; a++) { w.lo[a] = Math.min(w.lo[a], p.lo[a]); w.hi[a] = Math.max(w.hi[a], p.hi[a]); } w.cx = (w.lo[0] + w.hi[0]) / 2; w.cz = (w.lo[2] + w.hi[2]) / 2; w.R = Math.max(w.R, p.d[1] / 2); }
    else wheels.push({ lo: p.lo.slice(), hi: p.hi.slice(), cx: p.c[0], cz: p.c[2], R: p.d[1] / 2 });
  }
  for (const w of wheels) w.cy = w.R;
  // everything that sits inside a tyre turns with it
  for (const p of parts) {
    const i = wheels.findIndex((w) => p.lo[0] > w.lo[0] - 0.06 && p.hi[0] < w.hi[0] + 0.06 && p.lo[1] > w.cy - w.R * 1.04 && p.hi[1] < w.cy + w.R * 1.04
      && p.lo[2] > w.cz - w.R * 1.04 && p.hi[2] < w.cz + w.R * 1.04);
    p.wheel = i;
  }
  wheels.forEach((w, i) => { w.name = `${w.cz > 0 ? 'f' : 'r'}${bike ? '' : w.cx < 0 ? 'l' : 'r'}${i}`; });

  // ---- what each material is
  const area = new Map();
  for (const p of parts) if (p.wheel < 0) {
    let a = 0;
    for (const t of p.tris) { const P = p.s.P, o = t * 9; const ux = P[o + 3] - P[o], uy = P[o + 4] - P[o + 1], uz = P[o + 5] - P[o + 2], vx = P[o + 6] - P[o], vy = P[o + 7] - P[o + 1], vz = P[o + 8] - P[o + 2]; a += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2; }
    area.set(p.s.mat, (area.get(p.s.mat) || 0) + a);
  }
  const info = (m) => {
    if (!m) return { name: '', col: [0.5, 0.5, 0.5, 1], tex: false, metal: 0, rough: 1, blend: false, emit: 0 };
    const col = m.getBaseColorFactor(), e = m.getEmissiveFactor();
    return { name: m.getName() || '', col, tex: !!m.getBaseColorTexture(), metal: m.getMetallicFactor(), rough: m.getRoughnessFactor(), blend: m.getAlphaMode() === 'BLEND' || col[3] < 0.98, emit: Math.max(...e) * (m.getEmissiveTexture() ? 0.3 : 1) };
  };
  // the paint: the biggest plain-coloured surface of the body that isn't black, white-ish glass or chrome
  let paintMat = null;
  if (C.paint) paintMat = [...area.keys()].find((m) => C.paint.includes(m?.getName()));
  else {
    let best = 0;
    for (const [m, a] of area) {
      const I = info(m);
      if (I.tex || I.blend || /glass|window|vitre|glace|chrom|mirror|tire|tyre|rubber|light|lamp|interior|black|plate/i.test(I.name)) continue;
      if (lum(I.col) < 0.04 || I.metal > 0.8) continue;
      const score = a * (/paint|carosserie|body|color|colour/i.test(I.name) ? 4 : 1) * (0.5 + sat(I.col));
      if (score > best) { best = score; paintMat = m; }
    }
  }
  const lamp = (I, p) => {
    const n = I.name, cz = p.c[2], cx = p.c[0];
    if (C.lights?.[n]) return C.lights[n];
    if (/rev(erse)?/i.test(n)) return 'rev';
    if (/indic|blink|turn|orange|amber/i.test(n)) return cx < 0 ? 'indL' : 'indR';
    if (/brake|tail|rear.?light|light_?red|lightred|stop/i.test(n)) return 'brake';
    if (/head|f_light|hlight|front.?light/i.test(n)) return 'head';
    if (I.emit > 0.2) return cz > 0 ? 'head' : 'brake';
    // unnamed: a small piece at the very nose that's near white is a headlamp; one at the tail that's red, a brake
    // lamp (a lens is small: a bumper or a grille isn't)
    if (bike || C.noGuess || Math.max(...p.d) > 0.75 || p.c[1] < 0.2 * H || p.c[1] > 0.8 * H) return null;
    const c = I.col;
    if (p.hi[2] > 0.455 * L && lum(c) > 0.55 && sat(c) < 0.35) return 'head';
    if (p.lo[2] < -0.455 * L && c[0] > 0.3 && c[0] > 1.8 * c[1] && c[0] > 1.8 * c[2]) return 'brake';
    return null;
  };
  const kind = (m, p) => {
    const I = info(m);
    if (m && m === paintMat && p.wheel < 0) return 'T_paint';
    const lk = p.wheel < 0 && m !== paintMat ? lamp(I, p) : null;
    if (lk) return `G_${lk}`;
    if (I.tex) return 'X';
    if (I.blend || /glass|window|vitre|glace|windshield|windscreen/i.test(I.name)) return 'S_glass';
    if (/chrom|mirror|miror|plating|silver|reflect|metal/i.test(I.name) || (I.metal > 0.7 && lum(I.col) > 0.3)) return 'S_chrome';
    if (/tire|tyre|rubber|_wh\b|\bwh$/i.test(I.name) || (p.wheel >= 0 && lum(I.col) < 0.06)) return 'S_rubber';
    if (lum(I.col) < 0.05) return 'S_trim';
    return 'base';
  };

  // ---- thin the heavy ones: nothing here; the optimiser's simplifier does it (keep)
  const out = { key, L: +L.toFixed(2), W: +W.toFixed(2), H: +H.toFixed(2), tris: parts.reduce((s, p) => s + p.tris.length, 0), wheels: wheels.map((w) => `${w.name} z${w.cz.toFixed(2)} x${w.cx.toFixed(2)} R${w.R.toFixed(2)}`), paint: paintMat?.getName() };
  const kinds = {};
  for (const p of parts) { const kd = kind(p.s.mat, p); kinds[kd] = (kinds[kd] || 0) + p.tris.length; }
  out.kinds = kinds;
  if (PROBE) return out;

  // ---- write the kit layout into a fresh document that reuses the original materials and textures
  for (const n of root.listNodes()) n.dispose();
  for (const m of root.listMeshes()) m.dispose();
  const buf = root.listBuffers()[0] || doc.createBuffer();
  const asset = doc.createNode(`asset_${key}`);
  const scene = root.listScenes()[0] || doc.createScene();
  for (const s of root.listScenes()) for (const c of s.listChildren()) s.removeChild(c);
  scene.addChild(asset);
  const wheelNodes = wheels.map((w) => { const n = doc.createNode(`wheel_${w.name}`).setTranslation([w.cx, w.cy, w.cz]); asset.addChild(n); return n; });
  const seat = doc.createNode('seat_driver').setTranslation([bike ? 0 : (C.rhd ? 1 : -1) * W * 0.2, bike ? H * 0.55 : H * 0.42, bike ? -L * 0.1 : L * 0.02]);
  asset.addChild(seat);
  // one mesh per (where, what, source material)
  const buckets = new Map();
  for (const p of parts) {
    const kd = kind(p.s.mat, p), bk = `${p.wheel}|${kd}|${root.listMaterials().indexOf(p.s.mat)}`;
    if (!buckets.has(bk)) buckets.set(bk, { wheel: p.wheel, kd, mat: p.s.mat, s: [], });
    buckets.get(bk).s.push(p);
  }
  const matCopies = new Map();
  let n = 0;
  for (const B2 of buckets.values()) {
    const P = [], N = [], U = [];
    const w = B2.wheel >= 0 ? wheels[B2.wheel] : null;
    const hasUV = B2.kd === 'X' && B2.s.every((p) => p.s.UV);
    for (const p of B2.s) for (const t of p.tris) for (let c = 0; c < 3; c++) {
      const i = t * 9 + c * 3;
      P.push(p.s.P[i] - (w ? w.cx : 0), p.s.P[i + 1] - (w ? w.cy : 0), p.s.P[i + 2] - (w ? w.cz : 0));
      N.push(p.s.N[i], p.s.N[i + 1], p.s.N[i + 2]);
      if (hasUV) U.push(p.s.UV[t * 6 + c * 2], p.s.UV[t * 6 + c * 2 + 1]);
    }
    const prim = doc.createPrimitive()
      .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(Float32Array.from(P)).setBuffer(buf))
      .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(Float32Array.from(N)).setBuffer(buf));
    if (hasUV) prim.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(Float32Array.from(U)).setBuffer(buf));
    // the material, renamed for what it is (the loader reads the name); a textured one keeps its maps
    const kd = B2.kd === 'X' && !hasUV ? 'base' : B2.kd;
    const mk = `${kd}|${root.listMaterials().indexOf(B2.mat)}`;
    if (!matCopies.has(mk)) {
      const m = B2.mat ? B2.mat.clone() : doc.createMaterial();
      m.setName(kd === 'X' ? `X_${matCopies.size}` : kd === 'base' ? `base_${matCopies.size}` : kd.startsWith('S_') ? `${kd}_${matCopies.size}` : kd);
      // the game's car glass is dark and reflective (it shows the street, not the inside): a pale see-through tint
      // drawn that way would be a solid pastel window, so glass keeps only a hint of its hue
      // only a textured part keeps its maps (nothing else has UVs); and each copy says what it is in its extras, so the
      // optimiser's de-duplication never folds a lamp or a plain part into a textured twin that differs only by name
      if (kd !== 'X') for (const t of ['BaseColor', 'Emissive', 'Normal', 'Occlusion', 'MetallicRoughness']) m[`set${t}Texture`](null);
      m.setExtras({ kind: m.getName() });
      if (kd === 'S_glass') { const c = m.getBaseColorFactor(); m.setBaseColorFactor([0.05 + c[0] * 0.05, 0.06 + c[1] * 0.05, 0.07 + c[2] * 0.05, 1]); }
      matCopies.set(mk, m);
    }
    prim.setMaterial(matCopies.get(mk));
    const mesh = doc.createMesh(`m${n}`).addPrimitive(prim);
    const node = doc.createNode(`n${n++}`).setMesh(mesh);
    (w ? wheelNodes[B2.wheel] : asset).addChild(node);
  }
  for (const m of root.listMaterials()) if (![...matCopies.values()].includes(m)) m.dispose();
  for (const a of root.listAccessors()) if (!a.listParents().some((p) => p !== root)) a.dispose();
  fs.mkdirSync(OUT, { recursive: true });
  const tmp = path.join(OUT, `${key}.raw.glb`), dst = path.join(OUT, `${key}.glb`);
  await io.write(tmp, doc);
  // meshopt geometry, WebP textures; heavy originals thinned (named nodes kept apart: the wheels stay wheels)
  const thin = C.keep ? ['--simplify', 'true', '--simplify-ratio', String(C.keep), '--simplify-error', String(C.err || 0.002)] : ['--simplify', 'false'];
  execFileSync(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['-y', '@gltf-transform/cli@4', 'optimize', tmp, dst, '--compress', 'meshopt',
    '--texture-compress', 'webp', '--texture-size', String(C.tex || 1024), '--flatten', 'false', '--join', 'false', '--instance', 'false', '--palette', 'false', ...thin],
  { stdio: 'pipe', shell: process.platform === 'win32' });
  fs.unlinkSync(tmp);
  out.kb = Math.round(fs.statSync(dst).size / 1024);
  return out;
}

for (const key of keys.length ? keys : Object.keys(CARS)) {
  try { console.log(JSON.stringify(await build(key))); } catch (e) { console.error(`${key}: ${e.stack || e}`); }
}
