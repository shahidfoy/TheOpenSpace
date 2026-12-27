// Turns a lead's GLB from Blender into a VRM 0.0 file.
//   node blender/leads/vrm.mjs <name> <base.vrm> <title> <out.vrm>
// Straightens the skeleton (VRM 0.0 wants bones without a turn of their own), then writes the VRM block: the
// humanoid map and the expressions follow the base, the toon materials and the swinging joints are set here.
import fs from 'node:fs';
const [name, baseFile, title, out] = process.argv.slice(2);
const DIR = process.env.LEADS_OUT || 'D:/TAMAMO/game-assets/characters/leads';
const load = (f) => { const b = fs.readFileSync(f), l = b.readUInt32LE(12); return { J: JSON.parse(b.subarray(20, 20 + l)), B: Buffer.from(b.subarray(28 + l, 28 + l + b.readUInt32LE(20 + l))) }; };
const { J, B } = load(`${DIR}/${name}.glb`), base = load(baseFile).J, V0 = base.extensions.VRM;
const side = JSON.parse(fs.readFileSync(`${DIR}/${name}.json`)), N = J.nodes, id = (n) => { const i = N.findIndex((x) => x.name === n); if (i < 0) throw new Error('no node ' + n); return i; };

// ---- straight bones
const mul = (a, b) => { const r = Array(16).fill(0); for (let c = 0; c < 4; c++) for (let q = 0; q < 4; q++) for (let k = 0; k < 4; k++) r[c * 4 + q] += a[k * 4 + q] * b[c * 4 + k]; return r; };
const local = ({ translation: t = [0, 0, 0], rotation: [x, y, z, w] = [0, 0, 0, 1], scale: s = [1, 1, 1] }) => [(1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0, 2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0, 2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, ...t, 1];
const W = [], I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
(function walk(l, m) { for (const i of l) { W[i] = mul(m, local(N[i])); walk(N[i].children || [], W[i]); } })(J.scenes[0].nodes, I);
(function walk(l, p) { for (const i of l) { const w = W[i].slice(12, 15); N[i].translation = w.map((x, k) => x - p[k]); delete N[i].rotation; delete N[i].scale; walk(N[i].children || [], w); } })(J.scenes[0].nodes, [0, 0, 0]);
for (const s of J.skins) { // the matching inverse bind matrices
  const a = J.accessors[s.inverseBindMatrices], o = (J.bufferViews[a.bufferView].byteOffset || 0) + (a.byteOffset || 0);
  s.joints.forEach((n, k) => I.forEach((x, e) => B.writeFloatLE(e > 11 && e < 15 ? -W[n][e] : x, o + (k * 16 + e) * 4)));
}
for (const n of N) if (n.mesh !== undefined && n.translation?.some((x) => Math.abs(x) > 1e-5)) throw new Error('a mesh is off its place: ' + n.name);
delete J.animations;

// ---- materials
const F = { _Cutoff: 0.5, _BumpScale: 1, _ReceiveShadowRate: 1, _ShadingGradeRate: 1, _ShadeShift: -0.6, _ShadeToony: 0, _LightColorAttenuation: 0, _IndirectLightIntensity: 0.1, _OutlineWidth: 0.075, _OutlineScaledMaxDistance: 1, _OutlineLightingMix: 1, _DebugMode: 0, _BlendMode: 0, _OutlineWidthMode: 1, _OutlineColorMode: 0, _CullMode: 2, _OutlineCullMode: 1, _SrcBlend: 1, _DstBlend: 0, _ZWrite: 1 };
const st = [0, 0, 1, 1];
let gloss; const extra = []; // the picture of what lacquer mirrors, carried along once
if (J.materials.some((m) => /_LACQ$/.test(m.name))) {
  const p = fs.readFileSync(`${DIR}/tex/lacquer.png`), at = B.length + ((4 - (B.length % 4)) % 4); extra.push(Buffer.alloc(at - B.length), p);
  J.images.push({ name: 'lacquer', mimeType: 'image/png', bufferView: J.bufferViews.push({ buffer: 0, byteOffset: at, byteLength: p.length }) - 1 }); gloss = J.textures.push({ source: J.images.length - 1, sampler: J.textures[0].sampler }) - 1; J.buffers[0].byteLength = at + p.length;
}
const props = J.materials.map((m) => {
  const n = m.name, f = { ...F }, tex = m.pbrMetallicRoughness.baseColorTexture?.index, em = m.emissiveTexture?.index, eye = /_EYE$|_FACE$/.test(n), like = V0.materialProperties.find((q) => q.name.replace(" (Instance)", "") === n);
  let shade = [0.64, 0.62, 0.74, 1], queue = 2000, tag = 'Opaque'; const key = {};
  if (/SKIN$/.test(n)) { shade = [0.97, 0.81, 0.86, 1]; f._ShadeShift = -0.8886; }
  if (/HAIR$/.test(n)) { shade = [0.7, 0.68, 0.8, 1]; f._ShadeShift = -0.3; }
  if (eye) { shade = [1, 1, 1, 1]; f._OutlineWidth = 0; f._OutlineWidthMode = 0; }
  if (like && eye) { f._BlendMode = like.floatProperties._BlendMode; f._CullMode = like.floatProperties._CullMode; f._SrcBlend = like.floatProperties._SrcBlend; f._DstBlend = like.floatProperties._DstBlend; f._ZWrite = like.floatProperties._ZWrite; queue = like.renderQueue; Object.assign(key, like.keywordMap); delete key._NORMALMAP; tag = like.tagMap.RenderType; }
  if (f._OutlineWidthMode) { key.MTOON_OUTLINE_COLOR_FIXED = true; key.MTOON_OUTLINE_WIDTH_WORLD = true; }
  const t = { _MainTex: tex, _ShadeTexture: tex }; if (em !== undefined) t._EmissionMap = em; if (/_LACQ$/.test(n)) t._SphereAdd = gloss;
  J.materials[J.materials.indexOf(m)] = { name: n, pbrMetallicRoughness: { baseColorTexture: { index: tex }, metallicFactor: 0, roughnessFactor: 0.9 }, ...(em !== undefined ? { emissiveTexture: { index: em }, emissiveFactor: [1, 1, 1] } : {}), doubleSided: f._CullMode === 0, alphaMode: ['OPAQUE', 'MASK', 'BLEND', 'BLEND'][f._BlendMode], extensions: { KHR_materials_unlit: {} } };
  return { name: n, renderQueue: queue, shader: 'VRM/MToon', floatProperties: f, vectorProperties: { _Color: [1, 1, 1, 1], _ShadeColor: shade, _MainTex: st, _ShadeTexture: st, _BumpMap: st, _ReceiveShadowTexture: st, _ShadingGradeTexture: st, _SphereAdd: st, _EmissionColor: em !== undefined ? [1, 1, 1, 1] : [0, 0, 0, 1], _EmissionMap: st, _OutlineWidthTexture: st, _OutlineColor: /SKIN$/.test(n) ? [0.42, 0.18, 0.16, 1] : [0.07, 0.06, 0.09, 1] }, textureProperties: t, keywordMap: key, tagMap: { RenderType: tag } };
});

// ---- expressions
const fm = J.meshes.findIndex((m) => N.some((n) => n.name === 'Face' && J.meshes[n.mesh] === m)), names = (base.meshes[0].extras || base.meshes[0].primitives[0].extras).targetNames;
if (J.meshes[fm].primitives[0].targets.length !== names.length) throw new Error('expressions lost');
J.meshes[fm].extras = { targetNames: names };
const groups = V0.blendShapeMaster.blendShapeGroups.filter((g) => !/^Extra$/i.test(g.name)).map((g) => ({ ...g, binds: g.binds.map((b) => ({ ...b, mesh: fm })), materialValues: [] }));

// ---- what swings, and what it must not go through. Offsets: Unity's axes (x and z turned)
const col = (n, ...s) => ({ node: id(n), colliders: s.map(([x, y, z, radius]) => ({ offset: { x, y, z }, radius })) });
const d = (a, b, t) => { const p = W[id(a)], q = W[id(b)]; return [12, 13, 14].map((k) => (q[k] - p[k]) * t * (k === 14 ? -1 : 1)); };
const limb = (a, b, r, ts) => col(a, ...ts.map((t, i) => [...d(a, b, t), r[i]]));
const K = /^sena/.test(name) ? 0.78 : 1; // she is slighter
const colliderGroups = [col('J_Bip_C_Hips', [0, -0.02, 0, 0.115]), col('J_Bip_C_Spine', [0, 0.03, 0, 0.1 * K]), col('J_Bip_C_UpperChest', [0, 0, 0.01, 0.1 * K], [-0.05, 0.064, -0.0145, 0.07 * K], [0.05, 0.064, -0.0145, 0.07 * K]), col('J_Bip_C_Neck', [0, 0.0275, 0.0176, 0.05 * K]), col('J_Bip_C_Head', [0, 0.1, -0.005, 0.1]),
  ...['L', 'R'].flatMap((s) => [limb(`J_Bip_${s}_UpperLeg`, `J_Bip_${s}_LowerLeg`, [0.085, 0.082, 0.076, 0.07], [0.1, 0.4, 0.7, 1]), limb(`J_Bip_${s}_LowerLeg`, `J_Bip_${s}_Foot`, [0.066, 0.062], [0.25, 0.55])]),
  ...['L', 'R'].map((s) => limb(`J_Bip_${s}_LowerArm`, `J_Bip_${s}_Hand`, [0.05, 0.05, 0.05, 0.045], [0.4, 0.75, 1.05, 1.4]))]; // (9, 10: a hand that hangs beside a coat pushes the cloth in, not itself through it)
const KIND = { // stiffness, gravity, drag, hit radius, colliders
  Coat: [1.1, 0.14, 0.45, 0.012, [0, 5, 6, 7, 8, 9, 10]], Hood: [1.6, 0.05, 0.5, 0.01, [2]], Hair: [1.6, 0.02, 0.45, 0.01, []], Ear: [3, 0, 0.5, 0.01, []], Keys: [0.25, 0.35, 0.3, 0.012, [1, 2]],
  Braid: [0.45, 0.28, 0.4, 0.016, [1, 2, 3]], Tail: [0.75, 0.03, 0.32, 0.03, [0, 5, 6, 7, 8]], Strap: [1.5, 0.35, 0.65, 0.012, [1, 2]],
};
const kinds = {}; for (const [n] of side.chains) (kinds[n.match(/J_Sec_([A-Z][a-z]+)/)[1]] ||= []).push(id(n + '_1'));
const boneGroups = Object.entries(kinds).map(([k, bones]) => { const [stiffiness, gravityPower, dragForce, hitRadius, colliderGroups] = KIND[k]; return { comment: k, stiffiness, gravityPower, gravityDir: { x: 0, y: -1, z: 0 }, dragForce, center: -1, hitRadius, bones, colliderGroups }; });

J.extensions = { VRM: {
  exporterVersion: 'The Open Space leads 1', specVersion: '0.0',
  meta: { title, version: '1', author: 'The Open Space', contactInformation: '', reference: '', allowedUserName: 'OnlyAuthor', violentUssageName: 'Allow', sexualUssageName: 'Disallow', commercialUssageName: 'Allow', otherPermissionUrl: '', licenseName: 'Redistribution_Prohibited', otherLicenseUrl: '' },
  humanoid: { ...V0.humanoid, humanBones: V0.humanoid.humanBones.map((b) => ({ ...b, node: id(base.nodes[b.node].name) })) },
  firstPerson: { ...V0.firstPerson, firstPersonBone: id('J_Bip_C_Head'), meshAnnotations: [] },
  blendShapeMaster: { blendShapeGroups: groups }, secondaryAnimation: { boneGroups, colliderGroups }, materialProperties: props } };
J.extensionsUsed = ['KHR_materials_unlit', 'VRM']; delete J.extensionsRequired; J.asset.generator = 'The Open Space';
const BB = Buffer.concat([B, ...extra]), js = Buffer.from(JSON.stringify(J)), pj = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 32)]), pb = Buffer.concat([BB, Buffer.alloc((4 - (BB.length % 4)) % 4)]);
const h = Buffer.alloc(20); h.write('glTF'); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + pj.length + pb.length, 8); h.writeUInt32LE(pj.length, 12); h.write('JSON', 16); const h2 = Buffer.alloc(8); h2.writeUInt32LE(pb.length); h2.write('BIN\0', 4);
fs.writeFileSync(out, Buffer.concat([h, pj, h2, pb]));
const tris = J.meshes.reduce((s, m) => s + m.primitives.reduce((q, p) => q + J.accessors[p.indices].count / 3, 0), 0);
console.log(out, 'tris', tris, 'materials', J.materials.length, 'joints', J.skins.map((s) => s.joints.length), 'springs', boneGroups.map((g) => g.comment + ':' + g.bones.length).join(' '));
