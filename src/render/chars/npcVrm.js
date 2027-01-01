import { closeTextures, fitTextures, gpuOnlySkinned, lean } from '../lean.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { BASE, loadVrmPack, retarget, inkOutline } from './vrmChar.js';
import { loadPack, retargetPack } from './katanaPack.js';
import { vrmRig } from './katana.js';
import { CAST, suits, BakedCrowd, roomyHead, SHADED } from './crowdModels.js';
import { MeshoptSimplifier } from 'meshoptimizer';
import { foldBones } from './foldBones.js';
import { patchCharLight, headMiddle, CK } from './charLight.js';
import { tint, CROWD as EVENED } from './onePerson.js';
import { sink } from '../osm/under/sunk.js';
import { PedRig } from './pedRig.js';
import { ACTS, actOf, beat } from './pedActs.js';

// THE NEAR CROWD: the few pedestrians closest to the camera are drawn with the game's own VRM characters (the
// same models the player picks from, see public/characters/CREDITS.txt), everyone else is a lighter figure of the same
// character, drawn by the dozen (crowdModels.js BakedCrowd). PeopleRenderer asks take(s) for every person it is about to draw; a person this
// tier owns is drawn here instead and skipped there.
//
// Each model file is loaded once and turned into a lean template: its many small primitives merged into one mesh
// per material, morph targets dropped (NPCs keep a neutral face), the ink outline twins added, and the street's
// clips retargeted onto it (idle from the player's Mixamo pack, walk and sprint from the locomotion pack, each with
// its stride speed so feet don't slide). A figure on the street is a SkeletonUtils clone of a template: geometry,
// textures and clips shared; only the clothes, hair and skin materials are cloned, to take the pedestrian's own
// colours. No VRM runtime per figure: no spring bones; the clips play on the clone's normalized rig (kept out of
// the scene graph) and a few quaternion products per bone carry that onto the skinned bones.
//
// Who is drawn here: the K nearest people in view within ~40 m (K from the quality setting), with hysteresis (they
// leave past 46 m, and a newcomer only displaces someone clearly further away) so nobody flickers between the two.
// Street crews (streetFight.js) are drawn here too, ahead of pedestrians and from further off: their weapon in the
// fist (and its tip reported back for the tell's glint), the crew's bandana over the face, the fight's arm poses,
// and the fall when they go down. Whoever a car knocks down is drawn here too, on a figure of their own beyond K (grab),
// its bones driven by the falling body (ragdoll.js).

const POOL = CAST; // the models, and the far look each one sets: chars/crowdModels.js
const DAY_LIGHT = 1.25; // the light measure in a clear afternoon street (see end())
const NEAR_IN = 16, SWAP_MARGIN = 4, HALF = 8; // metres (HALF: posed every other frame past this)
const IN_F = 45, OUT_F = 55, MAX_F = 10;   // fighters: from further off, and up to this many on top of the crowd's K
const HAND = 1.5;                          // a hand-off to the lighter tier waits at most this long (s)
const SKIN_REF = new THREE.Color(0xf6dccb); // the models' own skin, roughly (a look's skin tints relative to it)

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler();
const _c = new THREE.Color(), _c2 = new THREE.Color(), _m = new THREE.Matrix4(), _frus = new THREE.Frustum(), _sph = new THREE.Sphere();
const _qx = new THREE.Quaternion(), _qz = new THREE.Quaternion(), _qy = new THREE.Quaternion();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const smooth = (cur, to, k) => cur + (to - cur) * k;

// ---------------------------------------------------------------- templates
const LEAN_ATTRS = ['position', 'normal', 'uv', 'skinIndex', 'skinWeight'];
// keepShapes: leave meshes with morph targets (the face's expressions) as they are
export function mergeByMaterial(root, keepShapes = false) {
  const groups = new Map();
  root.traverse((o) => {
    if (!o.isSkinnedMesh || o.userData.ink) return;
    if (keepShapes && Object.keys(o.geometry.morphAttributes || {}).length) return;
    let mat = o.material;
    if (Array.isArray(mat)) mat = mat.find((m) => !m.isOutline) || mat[0]; // MToon's own outline: the ink twin replaces it
    const key = `${o.userData.part || ''}|${mat.uuid}|${o.skeleton.uuid}|${o.bindMatrix.elements.map((x) => x.toFixed(4)).join(',')}|${o.matrixWorld.elements.map((x) => x.toFixed(4)).join(',')}`;
    let g = groups.get(key); if (!g) groups.set(key, (g = { mat, meshes: [] }));
    g.meshes.push(o);
  });
  for (const { mat, meshes } of groups.values()) {
    const geos = meshes.map((o) => {
      const g = o.geometry.clone();
      g.morphAttributes = {}; g.morphTargetsRelative = false; g.clearGroups();
      for (const a of Object.keys(g.attributes)) if (!LEAN_ATTRS.includes(a)) g.deleteAttribute(a);
      if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
      return g;
    });
    const sig = (g) => LEAN_ATTRS.filter((a) => g.attributes[a]).map((a) => `${a}${g.attributes[a].itemSize}${g.attributes[a].array.constructor.name}${g.attributes[a].normalized}`).join();
    const ok = geos.every((g) => sig(g) === sig(geos[0]));
    const merged = ok && geos.length > 1 ? mergeGeometries(geos, false) : null;
    const first = meshes[0];
    const geo = merged || (geos.length === 1 ? geos[0] : null);
    if (!geo) continue; // incompatible attribute sets: leave those meshes as they were
    geo.computeBoundingSphere();
    const m = new THREE.SkinnedMesh(geo, mat);
    m.name = first.name + '_npc';
    m.userData.part = first.userData.part;
    m.position.copy(first.position); m.quaternion.copy(first.quaternion); m.scale.copy(first.scale);
    m.bind(first.skeleton, first.bindMatrix);
    m.bindMode = first.bindMode;
    m.frustumCulled = false;
    const decal = /_EYE|_FACE/.test(mat.name);
    m.castShadow = !decal && !mat.transparent; m.receiveShadow = true;
    m.renderOrder = first.renderOrder;
    first.parent.add(m);
    for (const o of meshes) { o.removeFromParent(); if (!geos.includes(o.geometry)) o.geometry.dispose(); }
  }
}

// meshes (one skeleton) folded into one skinned mesh of the given material
const SHAPE_ATTRS = ['position', 'normal', 'skinIndex', 'skinWeight'];
function fold(meshes, mat, name, uvOf = null) {
  if (!meshes.length) return null;
  const first = meshes[0];
  if (meshes.some((o) => o.skeleton !== first.skeleton)) return null;
  const geos = meshes.map((o) => {
    const g = new THREE.BufferGeometry();
    for (const a of SHAPE_ATTRS) if (o.geometry.attributes[a]) g.setAttribute(a, o.geometry.attributes[a]);
    if (uvOf) g.setAttribute('uv', uvOf(o));
    g.setIndex(o.geometry.index);
    return g;
  });
  const sig = (g) => SHAPE_ATTRS.map((a) => g.attributes[a] ? `${g.attributes[a].itemSize}${g.attributes[a].array.constructor.name}${g.attributes[a].normalized}` : '-').join();
  if (geos.some((g) => sig(g) !== sig(geos[0]))) return null;
  const geo = mergeGeometries(geos, false);
  if (!geo) return null;
  const m = new THREE.SkinnedMesh(geo, mat);
  m.name = name;
  m.position.copy(first.position); m.quaternion.copy(first.quaternion); m.scale.copy(first.scale);
  m.bind(first.skeleton, first.bindMatrix); m.bindMode = first.bindMode;
  m.frustumCulled = false;
  first.parent.add(m);
  return m;
}
function mergeInk(root) {
  const ink = [];
  root.traverse((o) => { if (o.isSkinnedMesh && o.userData.ink && !Array.isArray(o.material) && o.material.visible !== false) ink.push(o); });
  if (ink.length < 2) return;
  const m = fold(ink, ink[0].material, 'npc_ink');
  if (!m) return;
  m.userData.ink = true; m.castShadow = false; m.receiveShadow = false;
  for (const o of ink) o.removeFromParent();
}
// the shadow: everything that casts, folded into one mesh that only the shadow pass draws (its draw range is empty
// except between onBeforeShadow and onAfterShadow, so the main pass skips it before any draw)
const SHADOW_MAT = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
function shadowOn(r, s, c, sc, geo) { geo.drawRange.count = Infinity; }
function shadowOff(r, s, c, sc, geo) { geo.drawRange.count = -1; }
// Cut out like the figure itself: its picture is the lighter figure's, which has all the parts in one (returns what gives
// it that). No finer than a shadow is
function shadowProxy(root) {
  const cast = [], sheet = liteParts(root);
  root.traverse((o) => { if (o.isSkinnedMesh && o.castShadow && !o.userData.ink) cast.push(o); });
  const cut = cast.every((o) => sheet.includes(o)) && cast.some((o) => o.material.alphaTest > 0 && !o.material.userData.robe);
  const m = fold(cast, cut ? SHADOW_MAT.clone() : SHADOW_MAT, 'npc_shadow', cut && ((o) => liteUv(o, sheet)));
  if (!m) return null;
  m.castShadow = true; m.receiveShadow = false; m.userData.shadow = true;
  m.geometry.drawRange.count = -1;
  m.onBeforeShadow = shadowOn; m.onAfterShadow = shadowOff;
  for (const o of cast) o.castShadow = false;
  return cut ? (map) => { m.material.map = map; m.material.alphaTest = 0.5; m.material.needsUpdate = true; } : null;
}

// ---------------------------------------------------------------- the distant figure
// The same model, simpler, for the people further off (40-100 m): every part merged into one skinned mesh on the
// same skeleton (so it walks the same clips), its textures packed into one small atlas, cut to a few thousand
// triangles, one toon material. One draw a person. Built here in the browser from the model as loaded, like the
// recolour (several models' licences allow sharing the file only as it is).
const PARTS = { hair: 1, top: 2, bottom: 3, shoes: 4, acc: 5, skin: 6 };
const partOf = (name) => /_HAIR/.test(name) ? 'hair' : /_SKIN/.test(name) ? 'skin' : /_CLOTH/.test(name) ? (/Shoes/.test(name) ? 'shoes' : /Bottoms/.test(name) ? 'bottom' : /Accessory/.test(name) ? 'acc' : 'top') : null;
// the body under the clothes: cut down to a few thousand triangles, a thigh comes through its trousers. Skin with cloth
// close over it is left out, and what is left near a hem is drawn in a little
function underCloth(geos) {
  const R = 0.045, H = new Map(), key = (x, y, z) => Math.floor(x / R) + 512 + 1024 * (Math.floor(y / R) + 512 + 1024 * (Math.floor(z / R) + 512));
  // (a shirt shows where its jacket is open: hidden only right behind the cloth)
  const part = (q) => q.attributes.aPart.array[0], hides = (q) => part(q) === PARTS.skin || q.userData.under; // (and a shirt under a jacket)
  for (const q of geos) if (part(q) >= PARTS.top && part(q) <= PARTS.shoes) {
    const P = q.attributes.position;
    for (let i = 0; i < P.count; i++) { const k = key(P.getX(i), P.getY(i), P.getZ(i)); let l = H.get(k); if (!l) H.set(k, (l = [])); l.push(P.getX(i), P.getY(i), P.getZ(i)); }
  }
  if (!H.size) return;
  for (const q of geos) if (hides(q)) {
    const P = q.attributes.position, N = q.attributes.normal, under = new Uint8Array(P.count), near = part(q) === PARTS.skin; let a;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i);
      for (let c = 0; c < 27 && !under[i]; c++) {
        const l = H.get(key(x + ((c % 3) - 1) * R, y + ((Math.floor(c / 3) % 3) - 1) * R, z + (Math.floor(c / 9) - 1) * R));
        if (l) for (let k = 0; k < l.length; k += 3) {
          const dx = l[k] - x, dy = l[k + 1] - y, dz = l[k + 2] - z;
          if (dx * dx + dy * dy + dz * dz < R * R && (a = dx * nx + dy * ny + dz * nz) > 0.0005 && (near || dx * dx + dy * dy + dz * dz - a * a < 2.5e-4)) { under[i] = 1; break; }
        }
      }
    }
    // (a triangle's width of it stays behind the hem: cut off right at the edge, a gap opened there)
    const I = q.index.array, out = [], hem = new Uint8Array(P.count);
    for (let t = 0; t < I.length; t += 3) if (!(under[I[t]] && under[I[t + 1]] && under[I[t + 2]])) hem[I[t]] = hem[I[t + 1]] = hem[I[t + 2]] = 1;
    for (let t = 0; t < I.length; t += 3) if (hem[I[t]] || hem[I[t + 1]] || hem[I[t + 2]]) out.push(I[t], I[t + 1], I[t + 2]);
    q.setIndex(out);
    for (let i = 0; i < P.count; i++) if (under[i]) P.setXYZ(i, P.getX(i) - N.getX(i) * 0.012, P.getY(i) - N.getY(i) * 0.012, P.getZ(i) - N.getZ(i) * 0.012);
  }
}
const LITE_CELL = 128, LITE_TRIS = 5000;
// its parts, and where in the one picture of them all each finds its own (a 1 px inset against bleeding)
function liteParts(scene) {
  const L = [];
  scene.traverse((o) => { if (o.isSkinnedMesh && !o.userData.ink && !o.userData.shadow && o.material && !Array.isArray(o.material) && o.geometry.attributes.uv) L.push(o); });
  return L;
}
function liteUv(o, parts) {
  const i = parts.indexOf(o), cols = Math.ceil(Math.sqrt(parts.length)), rows = Math.ceil(parts.length / cols), ins = 1 / LITE_CELL;
  const uv = o.geometry.attributes.uv, n = uv.count, out = new Float32Array(n * 2);
  for (let k = 0; k < n; k++) {
    const u = THREE.MathUtils.clamp(uv.getX(k), 0, 1), v = THREE.MathUtils.clamp(uv.getY(k), 0, 1);
    out[k * 2] = ((i % cols) + ins + u * (1 - 2 * ins)) / cols;
    out[k * 2 + 1] = (Math.floor(i / cols) + ins + v * (1 - 2 * ins)) / rows;
  }
  return new THREE.BufferAttribute(out, 2);
}
// held: the names of the bones that move at that distance; still: the pose the others are fixed in (bone -> turn)
async function buildLite(scene, held, still, headName) {
  await MeshoptSimplifier.ready;
  const src = cloneSkinned(scene);
  src.updateMatrixWorld(true);
  const meshes = liteParts(src);
  if (!meshes.length) return null;
  const first = meshes[0];
  // (the clone gives each mesh a skeleton object of its own: the same bones is what counts)
  const sameBones = (k) => k.bones.length === first.skeleton.bones.length && k.bones.every((x, i) => x === first.skeleton.bones[i]);
  if (meshes.some((o) => !sameBones(o.skeleton) || !o.bindMatrix.equals(first.bindMatrix) || !o.matrixWorld.equals(first.matrixWorld))) { console.warn('npc lite: parts on different rigs'); return null; }
  // the atlas: each material's texture times its colour, in a cell of its own
  const cols = Math.ceil(Math.sqrt(meshes.length)), rows = Math.ceil(meshes.length / cols);
  const cv = document.createElement('canvas'); cv.width = cols * LITE_CELL; cv.height = rows * LITE_CELL;
  const g = cv.getContext('2d');
  const geos = [];
  let i = -1;
  for (const o of meshes) {
    i++; if (i % 3 === 2) await breath();
    const m = o.material, cx = (i % cols) * LITE_CELL, cy = Math.floor(i / cols) * LITE_CELL, C = LITE_CELL;
    g.save(); g.beginPath(); g.rect(cx, cy, C, C); g.clip();
    // (some outfits are made black where lit and take their colour from the shade colour: that is what shows)
    const lumC = (c) => (c ? 0.299 * c.r + 0.587 * c.g + 0.114 * c.b : 1);
    let base = m.color && lumC(m.color) < 0.05 && m.shadeColorFactor && lumC(m.shadeColorFactor) > 0.1 ? m.shadeColorFactor : m.color || _c.set(1, 1, 1);
    // (and some are black in both, lit only by a matcap: a recoloured part then gets a neutral grey to colour)
    if (lumC(base) < 0.05 && partOf(m.name) && partOf(m.name) !== 'skin') base = _c.setRGB(0.6, 0.6, 0.6);
    const col = '#' + base.getHexString(THREE.SRGBColorSpace);
    if (m.map?.image) {
      g.drawImage(m.map.image, cx, cy, C, C);
      g.globalCompositeOperation = 'multiply'; g.fillStyle = col; g.fillRect(cx, cy, C, C);
      g.globalCompositeOperation = 'destination-in'; g.drawImage(m.map.image, cx, cy, C, C); // (its own alpha back)
      // (cut out, and made this small, its strings and hems would be thinner than what shows: laid over itself, they hold)
      if (m.alphaTest > 0 && !m.transparent && !m.userData.robe) { g.globalCompositeOperation = 'source-over'; g.drawImage(cv, cx, cy, C, C, cx, cy, C, C); }
    } else { g.fillStyle = col; g.fillRect(cx, cy, C, C); }
    g.restore();
    const geo = new THREE.BufferGeometry();
    for (const a of ['position', 'normal', 'skinIndex', 'skinWeight']) geo.setAttribute(a, o.geometry.attributes[a].clone());
    const n = o.geometry.attributes.uv.count;
    geo.setAttribute('uv', liteUv(o, meshes));
    const part = PARTS[partOf(m.name)] || 0;
    geo.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(n).fill(part), 1));
    geo.setAttribute('aGain', new THREE.BufferAttribute(new Float32Array(n).fill(part && part < 6 ? albedoGain({ map: m.map, color: base }) : 1), 1));
    geo.userData.under = /Undyed/.test(m.name);
    geo.setIndex(o.geometry.index ? o.geometry.index.clone() : [...Array(n).keys()]);
    geos.push(geo);
  }
  await breath();
  underCloth(geos);
  const sig = (q) => Object.keys(q.attributes).sort().map((a) => `${a}${q.attributes[a].itemSize}${q.attributes[a].array.constructor.name}${q.attributes[a].normalized}`).join();
  if (geos.some((q) => sig(q) !== sig(geos[0]))) { console.warn('npc lite: parts differ', geos.map(sig)); return null; }
  const geo = mergeGeometries(geos, false);
  if (!geo) return null;
  // cut down (meshopt keeps the UV seams closed: split vertices that share a place collapse together)
  const idx = new Uint32Array(geo.index.array), neckY = src.getObjectByName(headName)?.getWorldPosition(_v).y, pos = roomyHead(geo.attributes.position.array, neckY);
  await breath();
  const [cut] = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, new Float32Array(geo.attributes.normal.array), 3, SHADED, null, Math.min(idx.length, LITE_TRIS * 3), 0.03, []);
  geo.setIndex(new THREE.BufferAttribute(cut, 1));
  geo.computeBoundingSphere();
  const tex = new THREE.CanvasTexture(cv);
  tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 2;
  const mat = new THREE.MeshToonMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide });
  mat.name = 'npc_lite';
  const mesh = new THREE.SkinnedMesh(geo, mat);
  mesh.name = 'npc_lite';
  mesh.position.copy(first.position); mesh.quaternion.copy(first.quaternion); mesh.scale.copy(first.scale);
  mesh.bind(first.skeleton, first.bindMatrix); mesh.bindMode = first.bindMode;
  mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true;
  first.parent.add(mesh);
  const drop = [];
  src.traverse((o) => { if (o.isMesh && o !== mesh) drop.push(o); });
  for (const o of drop) o.removeFromParent();
  for (const [n, q] of still) src.getObjectByName(n)?.quaternion.copy(q);
  src.updateMatrixWorld(true);
  foldBones(src, held, true);
  return { scene: src, mat, tris: cut.length / 3, neckY };
}
// The player's recolour (vrmChar.js) maps the shaded colour's brightness onto the chosen colour with a floor, so
// black clothes can still turn red. For the street the floor follows the light (one shared uniform), or a recoloured
// coat would glow at night.
const FLOOR = { value: 1 };
// the light's white balance: the sky light's hue divided out (its brightness kept). Under a grey rain sky the blue
// sky light does most of the lighting, and on VRoid's pink skin shading that reads as purple
const WB = { value: new THREE.Color(1, 1, 1) };
// (the near figures' own: they stand in the character light, chars/charLight.js, which has no sky tint to take out)
const WB_NEAR = { value: new THREE.Color(1, 1, 1) };
// how brightly the near people stand in the character light up close and at 40 m, against the player's 1, and how much
// of his rim they get: he is always the best-lit person in the picture
const CROWD_LIGHT = new THREE.Vector3(0.86, 0.66, 0.33);
function npcBalance(m) {
  if (m.userData.wb) return; m.userData.wb = true;
  tinted(m).wb = WB_NEAR;
}
// (its colours, worked out in the one shader of all people: onePerson.js)
function tinted(m) {
  if (m.userData.tint) return m.userData.tint;
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
  m.onBeforeCompile = (sh, r) => { prev?.call(m, sh, r); tint(sh, m); };
  m.customProgramCacheKey = () => (prevKey ? prevKey.call(m) : '') + '|tint';
  m.needsUpdate = true;
  return (m.userData.tint = {});
}
// how much to lift a material's brightness so its average reads like a light cloth (0.8): measured on a
// small copy of its texture times its colour, once per texture. Black clothes and hair get up to 25x, white ones ~0.8x, so
// whatever the model was made in, the recolour lands on the look's own colour (what the far figure shows)
const GAINS = new WeakMap();
function albedoGain(m) {
  const img = m.map?.image, base = m.color ? 0.299 * m.color.r + 0.587 * m.color.g + 0.114 * m.color.b : 1;
  let avg = 0.5;
  if (img) {
    if (GAINS.has(img)) avg = GAINS.get(img);
    else try {
      const cv = document.createElement('canvas'); cv.width = cv.height = 32;
      const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, 32, 32);
      const d = g.getImageData(0, 0, 32, 32).data; let sum = 0, n = 0;
      // (sRGB texels to linear, the way the shader sees them; transparent texels are the atlas's empty space)
      const lin = (c) => Math.pow(c / 255, 2.2);
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) { sum += 0.299 * lin(d[i]) + 0.587 * lin(d[i + 1]) + 0.114 * lin(d[i + 2]); n++; }
      avg = n ? sum / n : 0.5; GAINS.set(img, avg);
    } catch { avg = 0.5; }
  }
  return THREE.MathUtils.clamp(0.8 / Math.max(1e-3, avg * base), 0.6, 25);
}
// a pose rotation written for a VRM 0.x rig, for this rig: a 1.0 rig is the 0.x one turned half round (X, Z flip)
const toRig = (q, v1) => (v1 ? q.set(-q.x, q.y, -q.z, q.w) : q);
function npcRecolor(m) {
  m.userData.tint = null; // (a copy's own, not the model's)
  m.userData.recolor = Object.assign(tinted(m), { tint: { value: new THREE.Color() }, amt: { value: 0 }, gain: { value: albedoGain(m) }, mode: EVENED, floor: FLOOR });
}

// paint out dark marks (face paint, the knuckle tattoos) on the skin textures: the near-black pixels and a rim round
// them are filled in from the skin around them, a ring at a time. The body texture only in its top band (the hands:
// below it are the underwear and the soles, which stay)
const CLEAN = [[/Face_00_SKIN/, 1], [/Body_00_SKIN/, 0.22]];
function cleanFace(scene) {
  const mats = new Set();
  scene.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) mats.add(m); });
  for (const m of mats) {
    const rule = CLEAN.find(([re]) => re.test(m?.name || ''));
    if (!rule || !m.map?.image || m.userData.cleaned || m.isOutline) continue;
    const img = m.map.image, w = img.width, h = img.height, yMax = Math.floor(h * rule[1]) - 1;
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    const D = g.getImageData(0, 0, w, h), px = D.data, mask = new Uint8Array(w * h);
    for (let i = 0; i < w * Math.min(h, yMax + 1); i++) if (0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2] < 110) mask[i] = 1;
    for (let pass = 0; pass < 3; pass++) { // grow the mask over the marks' soft edges
      const grow = mask.slice();
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (!mask[i] && (mask[i - 1] || mask[i + 1] || mask[i - w] || mask[i + w])) grow[i] = 1; }
      mask.set(grow);
    }
    let left = mask.reduce((a, b) => a + b, 0);
    for (let it = 0; it < 60 && left; it++) {
      const fill = [];
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
        const i = y * w + x; if (!mask[i]) continue;
        let r = 0, gg = 0, b = 0, n = 0;
        for (const j of [i - 1, i + 1, i - w, i + w, i - w - 1, i - w + 1, i + w - 1, i + w + 1]) if (!mask[j]) { r += px[j * 4]; gg += px[j * 4 + 1]; b += px[j * 4 + 2]; n++; }
        if (n >= 2) fill.push(i, r / n, gg / n, b / n);
      }
      for (let k = 0; k < fill.length; k += 4) { const i = fill[k]; px[i * 4] = fill[k + 1]; px[i * 4 + 1] = fill[k + 2]; px[i * 4 + 2] = fill[k + 3]; mask[i] = 0; left--; }
      if (!fill.length) break;
    }
    g.putImageData(D, 0, 0);
    const t = m.map.clone(); t.source = new THREE.Source(cv); t.needsUpdate = true;
    if (m.shadeMultiplyTexture && m.shadeMultiplyTexture.image === img) { const s2 = m.shadeMultiplyTexture.clone(); s2.source = t.source; s2.needsUpdate = true; m.shadeMultiplyTexture = s2; }
    m.map = t; m.userData.cleaned = true;
  }
}

// THE SMALL PARTS OF A FACE IN TWO DRAWS. Mouth, eye whites and irises are one mesh, and what lies over them (brows, lines,
// lashes, the lights in the eyes) another, each with a picture that holds its parts' own side by side, their colours
// worked in. They were eight of a figure's fifteen draws. Whatever doesn't fit (a part on another rig, a picture that
// repeats) stays as it was.
// ONE FACE, ONE PICTURE. Most of the cast came out of the same creator: twenty-four of them carry the same few eyes, brows and
// mouths, and each had its own four pictures of them, 80 MB a model. What a picture is made from (the files' own bytes,
// told by their digest, never read back from the card) says whether it is there already. A phone's are cut small instead, one
// model at a time (fitTextures), and stay apart
const SAME = new Map(), BYTES = new WeakMap(); // what it is made from → the texture; a loaded picture → its digest
async function digests(gltf) {
  const P = gltf.parser, J = P?.json;
  if (lean() || !J || !globalThis.crypto?.subtle) return; // (no digests on a page without https: each keeps its own)
  const wanted = new Set();
  for (const m of J.materials || []) if (FACE.test(m.name)) { wanted.add(m.pbrMetallicRoughness?.baseColorTexture?.index); wanted.add(m.extensions?.VRMC_materials_mtoon?.shadeMultiplyTexture?.index); }
  (J.extensions?.VRM?.materialProperties || []).forEach((m) => { if (FACE.test(m.name)) { wanted.add(m.textureProperties?._MainTex); wanted.add(m.textureProperties?._ShadeTexture); } });
  await Promise.all([...P.associations].map(async ([t, a]) => {
    if (!t?.isTexture || !wanted.has(a?.textures) || !t.image || BYTES.has(t.image)) return;
    const d = J.textures[a.textures], im = J.images[d.source ?? d.extensions?.EXT_texture_webp?.source];
    if (im?.bufferView == null) return;
    const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', await P.getDependency('bufferView', im.bufferView)));
    BYTES.set(t.image, Array.from(sum, (x) => x.toString(16).padStart(2, '0')).join(''));
  }));
}
const FACE = /_(EYE|FACE)\b/;
const FACE_SETS = [/EyeWhite|FaceMouth|EyeIris/, /FaceBrow|EyeHighlight|FaceEyeline|EyeExtra|FaceEyelash/];
// what a picture of a face's parts is made from, in words: the same words, the same picture. None if a part's own isn't known
export const faceKey = (parts, C) => (parts.every((p) => p.from) ? C + '|' + parts.map((p) => [p.from, p.w, p.h, p.box.map((v) => v.toFixed(5)), p.col, +p.solid].join()).join('|') : null);
const WHITE = new THREE.Color(1, 1, 1), gainOf = (n) => (/EyeHighlight/i.test(n) ? 1.25 : /Eyeline|Eyelash|Brow|Mouth/i.test(n) ? 0.9 : 1.06);
function mergeFace(scene) {
  const all = [];
  scene.traverse((o) => { if (o.isSkinnedMesh && !o.userData.ink && !o.userData.shadow && o.material?.isMToonMaterial && FACE.test(o.material.name)) all.push(o); });
  const plain = (t) => !t || (t.offset.x === 0 && t.offset.y === 0 && t.repeat.x === 1 && t.repeat.y === 1 && !t.rotation);
  FACE_SETS.forEach((re, over) => {
    let L = all.filter((o) => re.test(o.material.name) && !!o.material.transparent === !!over && o.material.map?.image && plain(o.material.map) && plain(o.material.shadeMultiplyTexture));
    const first = L[0];
    if (!first) return;
    const same = (a, b) => a.skeleton.bones.length === b.skeleton.bones.length && a.skeleton.bones.every((x, i) => x === b.skeleton.bones[i]) && a.skeleton.boneInverses.every((x, i) => x.equals(b.skeleton.boneInverses[i]));
    const sig = (g) => Object.keys(g.attributes).sort().map((a) => `${a}${g.attributes[a].itemSize}${g.attributes[a].array.constructor.name}${g.attributes[a].normalized}`).join();
    const boxes = new Map();
    L = L.filter((o) => {
      if (o.parent !== first.parent || !same(o, first) || !o.bindMatrix.equals(first.bindMatrix) || !o.matrix.equals(first.matrix) || sig(o.geometry) !== sig(first.geometry)) return false;
      const uv = o.geometry.attributes.uv, B = [1, 1, 0, 0];
      for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), v = uv.getY(i); if (u < B[0]) B[0] = u; if (v < B[1]) B[1] = v; if (u > B[2]) B[2] = u; if (v > B[3]) B[3] = v; }
      boxes.set(o, B);
      return B[0] > -0.001 && B[1] > -0.001 && B[2] < 1.001 && B[3] < 1.001 && B[2] > B[0] && B[3] > B[1];
    });
    if (L.length < 2) return;
    // (over one another in the order they were drawn in)
    L.sort((a, b) => a.renderOrder - b.renderOrder || a.material.id - b.material.id);
    const PAD = 6, cols = L.length > 4 ? 3 : 2, rows = Math.ceil(L.length / cols);
    let C = 64;
    for (const o of L) { const B = boxes.get(o), im = o.material.map.image; C = Math.max(C, (B[2] - B[0]) * im.width + PAD * 2, (B[3] - B[1]) * im.height + PAD * 2); }
    C = Math.min(1024, 2 ** Math.ceil(Math.log2(C)));
    // (the character light has a gain for each of these kinds, charLight.js: the brightest is the material's, the rest in the picture)
    const top = Math.max(...L.map((o) => gainOf(o.material.name))), lead = L.find((o) => gainOf(o.material.name) === top);
    const shade = (m, tint) => '#' + _c.copy(m[tint] || WHITE).multiplyScalar(gainOf(m.name) / top).getHexString(THREE.SRGBColorSpace);
    const atlas = (tex, tint) => {
      const key = faceKey(L.map((o) => { const m = o.material, im = m[tex]?.image; return { from: im ? BYTES.get(im) : 'none', w: im?.width, h: im?.height, box: boxes.get(o), col: shade(m, tint), solid: !over && !(m.alphaTest > 0) }; }), C);
      if (key && SAME.has(key)) return SAME.get(key);
      const cv = document.createElement('canvas'); cv.width = cols * C; cv.height = rows * C;
      const g = cv.getContext('2d');
      L.forEach((o, i) => {
        const m = o.material, im = m[tex]?.image, B = boxes.get(o), x = (i % cols) * C, y = Math.floor(i / cols) * C, col = shade(m, tint);
        const cell = document.createElement('canvas'); cell.width = cell.height = C;
        const q = cell.getContext('2d');
        if (im) {
          // (the stretch of the picture this part uses, and a little round it)
          const kx = (C - PAD * 2) / ((B[2] - B[0]) * im.width), ky = (C - PAD * 2) / ((B[3] - B[1]) * im.height);
          q.imageSmoothingQuality = 'high';
          q.setTransform(kx, 0, 0, ky, PAD - B[0] * im.width * kx, PAD - B[1] * im.height * ky);
          q.drawImage(im, 0, 0); q.setTransform(1, 0, 0, 1, 0, 0);
          q.globalCompositeOperation = 'multiply'; q.fillStyle = col; q.fillRect(0, 0, C, C);
          q.globalCompositeOperation = 'destination-in'; q.setTransform(kx, 0, 0, ky, PAD - B[0] * im.width * kx, PAD - B[1] * im.height * ky); q.drawImage(im, 0, 0); q.setTransform(1, 0, 0, 1, 0, 0);
          if (!over && !(m.alphaTest > 0)) { q.globalCompositeOperation = 'destination-over'; q.fillRect(0, 0, C, C); }
        } else { q.fillStyle = col; q.fillRect(0, 0, C, C); }
        g.drawImage(cell, x, y);
        cell.width = cell.height = 0;
      });
      cv.spare = true; // (nothing draws from it again: let go once it is on the card, closeTextures)
      const t = first.material.map.clone();
      t.source = new THREE.Source(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true;
      if (key) SAME.set(key, t);
      return t;
    };
    const geos = L.map((o, i) => {
      const g = o.geometry.clone(), uv = g.attributes.uv, B = boxes.get(o), out = new Float32Array(uv.count * 2), k = (C - PAD * 2) / C;
      for (let j = 0; j < uv.count; j++) {
        out[j * 2] = ((i % cols) + PAD / C + ((uv.getX(j) - B[0]) / (B[2] - B[0])) * k) / cols;
        out[j * 2 + 1] = (Math.floor(i / cols) + PAD / C + ((uv.getY(j) - B[1]) / (B[3] - B[1])) * k) / rows;
      }
      g.setAttribute('uv', new THREE.BufferAttribute(out, 2));
      return g;
    });
    const geo = mergeGeometries(geos, false);
    if (!geo) return;
    geo.computeBoundingSphere();
    const mat = lead.material.clone();
    mat.name = lead.material.name; mat.alphaTest = Math.max(...L.map((o) => o.material.alphaTest || 0));
    mat.map = atlas('map', 'color'); mat.shadeMultiplyTexture = atlas('shadeMultiplyTexture', 'shadeColorFactor');
    mat.color.set(1, 1, 1); mat.shadeColorFactor.set(1, 1, 1);
    mat.normalMap = null; // (flat, in all of these)
    if (over) mat.side = THREE.DoubleSide;
    mat.needsUpdate = true;
    const M = new THREE.SkinnedMesh(geo, mat);
    M.name = over ? 'face-over' : 'face-in';
    M.position.copy(first.position); M.quaternion.copy(first.quaternion); M.scale.copy(first.scale);
    M.bind(first.skeleton, first.bindMatrix); M.bindMode = first.bindMode;
    M.frustumCulled = false; M.castShadow = false; M.receiveShadow = true; M.renderOrder = first.renderOrder;
    first.parent.add(M);
    const gone = new Set();
    for (const o of L) { o.removeFromParent(); for (const k of ['map', 'shadeMultiplyTexture', 'normalMap']) if (o.material[k]) gone.add(o.material[k]); }
    // (their pictures, unless another part shows them too: the flat normal map of a face is often the clothes' as well)
    const kept = new Set();
    scene.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) { for (const k in m) if (m?.[k]?.isTexture) kept.add(m[k].source); for (const k in m?.uniforms) if (m.uniforms[k].value?.isTexture) kept.add(m.uniforms[k].value.source); } });
    for (const t of gone) if (!kept.has(t.source)) t.source.data?.close?.();
  });
}

// (a model is a second's work on a phone, and they come in while you walk: done a step at a time, a frame between)
const breath = () => new Promise((r) => setTimeout(r, 12));
// how low and how high a figure stands, by every fifth point of it (all of them, each moved by its bones, took 60 ms)
function standing(scene) {
  let lo = Infinity, hi = -Infinity;
  scene.traverse((o) => {
    const p = o.isMesh && !o.userData.ink && !o.userData.shadow && o.geometry.attributes.position;
    if (p) for (let i = 0; i < p.count; i += 5) { _v.fromBufferAttribute(p, i); if (o.isSkinnedMesh) o.applyBoneTransform(i, _v); _v.applyMatrix4(o.matrixWorld); if (_v.y < lo) lo = _v.y; if (_v.y > hi) hi = _v.y; }
  });
  return { min: { y: lo }, max: { y: hi } };
}

const templates = new Map(); // key -> Promise<template>
async function buildTemplate(entry) {
  const loader = new GLTFLoader();
  loader.register((p) => new VRMLoaderPlugin(p));
  const [gltf, pack, loco] = await Promise.all([loader.loadAsync(BASE + entry.file), loadVrmPack(), loadPack('loco')]);
  const vrm = gltf.userData.vrm;
  try { await digests(gltf); } catch (e) { console.warn('npc pictures not told apart', e); }
  await breath();
  // VRM 0.x rigs face -Z, VRM 1.0 ones +Z: the hand-made poses below are written for 0.x, and turned round for 1.0
  const v1 = vrm.meta?.metaVersion !== '0';
  VRMUtils.removeUnnecessaryVertices(gltf.scene);
  VRMUtils.combineSkeletons?.(gltf.scene);
  VRMUtils.rotateVRM0(vrm);
  vrm.scene.updateMatrixWorld(true);
  await breath();
  // the clips, on the normalized rig (needs the rest pose: before anything moves)
  const clips = { idle: retarget(pack, vrm, 'idle', 'loop') };
  const lr = retargetPack(loco, vrmRig(vrm), ['walk', 'sprint']);
  const speed = {}, cyc = {};
  const lThigh = vrm.humanoid.getNormalizedBoneNode('leftUpperLeg')?.name;
  for (const n of ['walk', 'sprint']) {
    const c = lr.clips[n], j = loco.json.clips[n];
    if (!c) continue;
    clips[n] = c; speed[n] = (j.travel[0] * lr.scale) / j.dur; // m/s of this body's stride at timeScale 1
    // where in the loop the left thigh swings furthest forward (+X on the normalized thigh), so walk and sprint
    // stay in step when they blend, and a figure takes over an instanced walker's stride where it was
    const tr = c.tracks.find((t) => t.name === `${lThigh}.quaternion`);
    let best = -9, at = 0;
    if (tr) for (let i = 0; i < tr.times.length; i++) { const qx = tr.values[i * 4], qw = tr.values[i * 4 + 3]; const ang = 2 * Math.atan2(v1 ? -qx : qx, qw); if (ang > best) { best = ang; at = tr.times[i] / c.duration; } }
    cyc[n] = { dur: c.duration, stride: speed[n] * c.duration, peak: at };
  }
  await breath();
  // the lean figure: merged meshes, ink outline twins
  vrm.scene.updateMatrixWorld(true);
  if (entry.cleanFace) try { cleanFace(vrm.scene); } catch (e) { console.warn('npc face clean failed', e); }
  mergeByMaterial(vrm.scene);
  await breath();
  try { inkOutline(vrm); } catch (e) { console.warn('npc outline failed', e); }
  // one draw for the whole ink line, and one for the whole shadow (instead of one per material for each)
  await breath();
  mergeInk(vrm.scene);
  const robe = () => { if (entry.robe) vrm.scene.traverse((o) => { if (o.isSkinnedMesh && !o.userData.ink && !o.userData.shadow) for (const m of [o.material].flat()) m.userData.robe = true; }); };
  robe();
  const cutShadow = shadowProxy(vrm.scene);
  for (const o of [...vrm.scene.children]) if (o._binds) vrm.scene.remove(o); // (its expressions, each holding the face's shapes as they were: 7 MB a model, and the crowd keeps a neutral face)
  // normalized -> raw: raw.q = A · n.q · B (three-vrm's VRMHumanoidRig.update, with its rest rotations folded)
  const rig = vrm.humanoid._normalizedHumanBones;
  const animated = new Set();
  for (const c of Object.values(clips)) for (const t of c.tracks) animated.add(t.name.split('.')[0]);
  const bones = [];
  for (const name of Object.keys(vrm.humanoid.humanBones)) {
    const raw = vrm.humanoid.getRawBoneNode(name), norm = vrm.humanoid.getNormalizedBoneNode(name);
    if (!raw || !norm) continue;
    const PW = rig._parentWorldRotations[name], BR = rig._boneRotations[name];
    if (!PW || !BR) continue;
    bones.push({ name, raw: raw.name, norm: norm.name, A: PW.clone().invert(), B: PW.clone().multiply(BR), anim: animated.has(norm.name) });
  }
  // hips: the normalized hips position (in the normalized root's frame) seen from the raw hips' parent
  const nRoot = vrm.humanoid.normalizedHumanBonesRoot, rawHips = vrm.humanoid.getRawBoneNode('hips');
  const hipsXf = new THREE.Matrix4().copy(rawHips.parent.matrixWorld).invert().multiply(nRoot.matrixWorld);
  const rigW = nRoot.matrixWorld.clone(); // (from the normalized rig to where the figure stands)
  const hipsY = vrm.humanoid.getNormalizedBoneNode('hips').position.y;
  // the figure's height (rest pose)
  await breath();
  const box = standing(vrm.scene);
  await breath();
  // how far each loop sinks the feet below the ground (the clips' hips are scaled by hip height, and these anime
  // legs aren't the Mixamo ones): sample it once, and lift the hips by that much while the loop plays
  const lift = {};
  {
    const mx = new THREE.AnimationMixer(nRoot), lF = vrm.humanoid.getRawBoneNode('leftFoot'), rF = vrm.humanoid.getRawBoneNode('rightFoot');
    const saved = bones.map((b) => vrm.humanoid.getRawBoneNode(b.name).quaternion.clone()), hipP = rawHips.position.clone();
    const nHips = vrm.humanoid.getNormalizedBoneNode('hips'), nHipP = nHips.position.clone();
    const rest = Math.min(lF.getWorldPosition(_v).y, rF.getWorldPosition(_v2).y);
    for (const n of ['walk', 'sprint']) {
      if (!clips[n]) continue;
      const a = mx.clipAction(clips[n]); a.play();
      let lo = 9;
      for (let i = 0; i < 24; i++) {
        a.time = (i / 24) * clips[n].duration; mx.update(0);
        for (const b of bones) vrm.humanoid.getRawBoneNode(b.name).quaternion.copy(b.A).multiply(vrm.humanoid.getNormalizedBoneNode(b.name).quaternion).multiply(b.B);
        rawHips.position.copy(nHips.position).applyMatrix4(hipsXf);
        vrm.scene.updateMatrixWorld(true);
        lo = Math.min(lo, lF.getWorldPosition(_v).y, rF.getWorldPosition(_v2).y);
      }
      a.stop(); mx.uncacheAction(clips[n]);
      lift[n] = Math.max(0, rest - lo);
    }
    bones.forEach((b, i) => vrm.humanoid.getRawBoneNode(b.name).quaternion.copy(saved[i])); rawHips.position.copy(hipP); nHips.position.copy(nHipP);
    for (const b of bones) vrm.humanoid.getNormalizedBoneNode(b.name).quaternion.identity();
    vrm.scene.updateMatrixWorld(true);
  }
  let tplBones = null;
  const ankle = vrm.humanoid.getRawBoneNode('leftFoot')?.getWorldPosition(_v).y ?? 0.08, toes = vrm.humanoid.getRawBoneNode('leftToes')?.getWorldPosition(_v).y ?? 0.02;
  // (only the bones the clips turn, and the hand, forearm and head that things are held to or worn on; the normalized rig
  // is lifted out of each figure whole: see Figure)
  const held = new Set(), still = new Map(), FINGER = /Thumb|Index|Middle|Ring|Little/;
  try {
    const R = (n) => vrm.humanoid.getRawBoneNode(n)?.name;
    for (const n of [...bones.filter((b) => b.anim).map((b) => b.raw), rawHips.name, R('rightHand'), R('rightLowerArm'), R('head')]) held.add(n);
    nRoot.traverse((o) => held.add(o.name));
    tplBones = foldBones(vrm.scene, held);
  } catch (e) { console.warn('npc bones', e); }
  // (the distant figures' fingers, a pixel or two there, stay curled as the idle clip starts)
  const fingers = bones.filter((b) => FINGER.test(b.name)), fNorm = new Set(fingers.map((b) => b.norm));
  for (const b of fingers) {
    held.delete(b.raw);
    const t = clips.idle?.tracks.find((k) => k.name === `${b.norm}.quaternion`);
    if (t) still.set(b.raw, b.A.clone().multiply(_q.fromArray(t.values)).multiply(b.B));
  }
  let lite = null;
  await breath();
  try { lite = await buildLite(vrm.scene, held, still, vrm.humanoid.getRawBoneNode('head')?.name); } catch (e) { console.warn('npc lite build failed', e); }
  if (lite) cutShadow?.(lite.mat.map);
  if (lean()) { // (folds pressed into the cloth, too fine for a phone's screen)
    const gone = new Set();
    vrm.scene.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (m?.normalMap) { gone.add(m.normalMap.source.data); m.normalMap = null; m.needsUpdate = true; } });
    for (const im of gone) im?.close?.();
  }
  await breath();
  try { mergeFace(vrm.scene); } catch (e) { console.warn('npc face merge failed', e); }
  await fitTextures(vrm.scene, 384);
  const tpl = { entry, folded: tplBones, v1, rigW, lift, ankle, toes, box: box.min.y, scene: vrm.scene, nRootName: nRoot.name, clips, speed, cyc, bones, hipsXf, hipsY, height: box.max.y - box.min.y, rawHipsName: rawHips.name, rHand: vrm.humanoid.getRawBoneNode('rightHand')?.name,
    rFore: vrm.humanoid.getRawBoneNode('rightLowerArm')?.name, head: vrm.humanoid.getRawBoneNode('head')?.name };
  const without = (c) => { const k = c.clone(); k.tracks = k.tracks.filter((t) => !fNorm.has(t.name.split('.')[0])); return k; };
  if (lite) tpl.lite = { ...tpl, neckY: lite.neckY, clips: Object.fromEntries(Object.entries(clips).map(([n, c]) => [n, without(c)])), scene: lite.scene, liteMat: lite.mat, tris: lite.tris, isLite: true };
  return tpl;
}
// (on a phone the crowd's pictures are cut to 384 pixels: at 1024 the whole cast took 2 GB, and as much again on the
// graphics chip, for people a few centimetres tall)
// And only some of the cast walks the streets there: ten of them, others each time you play
let few = null;
const FEW = 5; // of each sex
const HEAVY = /^crowd\/(misa|sofia|blue|yumewatari|haku|clara)\.vrm$/; // (fifteen megabytes and more to fetch, each: not for a phone)
function someOf(pool) {
  if (!few) { few = new Set(); for (const fem of [true, false]) pool.filter((e) => !!e.fem === fem && !HEAVY.test(e.file)).map((e) => [Math.random() * (e.key.startsWith('made:') ? 0.6 : 1), e]).sort((a, b) => a[0] - b[0]).slice(0, FEW).forEach(([, e]) => few.add(e)); }
  return pool.filter((e) => few.has(e));
}
export const __template = (e) => template(e); // (QA hooks: build a template, make a figure)
function template(entry) {
  if (!templates.has(entry.key)) templates.set(entry.key, buildTemplate(entry).then((t) => { t.ready = true; entry.tpl = t; return t; }).catch((e) => { console.warn('npc vrm', entry.file, e); entry.failed = true; return null; }));
  return templates.get(entry.key);
}

// ---------------------------------------------------------------- one figure (a pooled clone of a template)
// the crews' kit, along +y from the grip (the fist at the origin): length, and the geometry
const WEAPONS = {
  bat: [0.8, () => new THREE.CylinderGeometry(0.034, 0.02, 0.8, 10).translate(0, 0.32, 0)],
  pipe: [0.95, () => new THREE.CylinderGeometry(0.026, 0.026, 0.95, 8).translate(0, 0.4, 0)],
  knife: [0.26, () => mergeGeometries([new THREE.BoxGeometry(0.03, 0.18, 0.006).translate(0, 0.13, 0), new THREE.BoxGeometry(0.032, 0.1, 0.034).translate(0, -0.01, 0)])],
  pistol: [0.2, () => mergeGeometries([new THREE.BoxGeometry(0.034, 0.2, 0.05).translate(0, 0.08, 0.0), new THREE.BoxGeometry(0.03, 0.05, 0.11).translate(0, 0.0, -0.04)])],
};
const WEAPON_GEO = {};
const weaponGeo = (k) => (WEAPON_GEO[k] ||= WEAPONS[k][1]());
// the bandana: the lower half of the face, around the head's centre (the face is +z in the figure's frame)
const MASK_GEO = new THREE.SphereGeometry(0.135, 16, 6, Math.PI * 0.1, Math.PI * 0.8, Math.PI * 0.52, Math.PI * 0.3);
const _hw = new THREE.Vector3(), _ew = new THREE.Vector3(), _fw = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);

// A model's pictures go to the graphics card one a frame, before its first figure is seen: half a dozen of 2048 x 2048
// went at once when someone new walked up, 50 ms and more. True once they are all there.
function sendTextures(tpl, renderer, now = false) {
  if (!renderer?.initTexture) return true;
  if (!tpl.unsent) {
    const seen = new Set();
    const of = (m) => {
      for (const k in m) if (m[k]?.isTexture) seen.add(m[k]);
      for (const k in m.uniforms || {}) if (m.uniforms[k]?.value?.isTexture) seen.add(m.uniforms[k].value);
    };
    tpl.scene.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (m) of(m); });
    if (tpl.liteMat) of(tpl.liteMat);
    tpl.maps = new Set();
    tpl.scene.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (m?.map && /_(HAIR|CLOTH)/.test(m.name)) tpl.maps.add(m.map); }); // (only hair and clothes are recoloured. A face is painted on the graphics card, and to ask it for that picture back held the page for up to half a second a head)
    tpl.unsent = [...seen].filter((t) => t.image && !t.isRenderTargetTexture);
  }
  if (tpl.unsent.length) {
    if (!now && renderer.sending && !renderer.sending.clear()) return false; // (uploads.js: it would wait for whatever the card is at. now: the caller can't)
    const t = tpl.unsent.pop();
    if (tpl.maps.has(t)) albedoGain({ map: t }); // (how bright it is, which the recolour asks of its picture: while the page still has it)
    renderer.initTexture(t);
    // (all there: the page's own copies go)
    if (!tpl.unsent.length && !tpl.isLite) { closeTextures(tpl.scene); gpuOnlySkinned(tpl.scene); }
  }
  return !tpl.unsent.length;
}

class Figure {
  constructor(tpl) {
    this.tpl = tpl;
    this.root = new THREE.Group();
    this.root.name = 'npc-vrm';
    const scene = cloneSkinned(tpl.scene);
    // the normalized rig leaves the drawn graph: the mixer animates it, transfer() reads it
    const nRoot = scene.getObjectByName(tpl.nRootName);
    this.rig = new THREE.Group();
    if (nRoot) { nRoot.removeFromParent(); this.rig.add(nRoot); }
    this.scene = scene;
    this.root.add(scene);
    // one skeleton per figure (the clone gives every mesh its own: as many bone textures to fill each frame)
    const skels = [];
    scene.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      const same = skels.find((k) => k.bones.length === o.skeleton.bones.length && k.bones.every((b, i) => b === o.skeleton.bones[i] && k.boneInverses[i].equals(o.skeleton.boneInverses[i]))); // (and bound alike: a hat and an ear both hang from the head)
      if (same) { if (same !== o.skeleton) o.bind(same, o.bindMatrix); } else skels.push(o.skeleton);
    });
    this.skeletons = skels.length;
    scene.traverse((o) => { if (o.userData.shadow) { o.onBeforeShadow = shadowOn; o.onAfterShadow = shadowOff; } }); // (clone() drops callbacks)
    // the bones the clips move (fingers and the rest keep their rest pose)
    this.bones = tpl.bones.map((b) => ({ ...b, rawN: scene.getObjectByName(b.raw), normN: this.rig.getObjectByName(b.norm) })).filter((b) => b.rawN && b.normN && b.anim);
    this.byName = Object.fromEntries(this.bones.map((b) => [b.name, b]));
    this.rawHips = scene.getObjectByName(tpl.rawHipsName);
    // per-figure materials: clothes, hair, skin (recoloured per pedestrian); the rest stay shared with the template
    this.mats = [];
    const cache = new Map();
    scene.traverse((o) => {
      if (!o.isMesh || o.userData.ink) return;
      const m = o.material;
      const kind = /_HAIR/.test(m.name) ? 'hair' : /_SKIN/.test(m.name) ? 'skin' : /_CLOTH/.test(m.name) ? 'cloth' : null;
      if (!kind || !m.isShaderMaterial) return;
      let c = cache.get(m);
      if (!c) {
        c = m.clone(); c.name = m.name;
        if (kind !== 'skin') npcRecolor(c);
        c.userData.kind = kind;
        c.userData.part = /Shoes/.test(m.name) ? 'shoes' : /Bottoms/.test(m.name) ? 'bottom' : /Accessory/.test(m.name) ? 'acc' : 'top';
        if (kind === 'skin') { c.userData.c0 = m.color.clone(); c.userData.s0 = m.shadeColorFactor?.clone(); }
        cache.set(m, c); this.mats.push(c);
      }
      o.material = c;
    });
    this.allMats = [];
    scene.traverse((o) => { if (o.isMesh && !o.userData.ink && o.material?.isMToonMaterial && !this.allMats.includes(o.material)) this.allMats.push(o.material); });
    this.heads = []; // (where the head is, for the shading of the face and hair: only on materials that are this figure's own)
    for (const m of this.allMats) { npcBalance(m); const h = patchCharLight(m, CROWD_LIGHT); if (h && this.mats.includes(m)) this.heads.push(h); }
    const hand = tpl.rHand && scene.getObjectByName(tpl.rHand);
    this.handN = hand || null;
    this.foreN = tpl.rFore && scene.getObjectByName(tpl.rFore);
    this.headN = tpl.head && scene.getObjectByName(tpl.head);
    this.weapon = null; this.weaponKind = null; this.mask = null;
    // (a skeleton draws nothing itself: hidden, its sixty bones are not looked through in every pass. liveMatrices.js
    // places bones all the same)
    scene.traverse((o) => { if (o.isBone && !o.parent?.isBone) o.visible = false; });
    this.hands(nRoot);
    this.mixer = new THREE.AnimationMixer(this.rig);
    this.act = {};
    for (const [n, c] of Object.entries(tpl.clips)) { const a = this.mixer.clipAction(c); a.play(); a.setEffectiveWeight(n === 'idle' ? 1 : 0); this.act[n] = a; }
    this.w = { sit: 0, cower: 0, armR: 0, armL: 0, film: 0 };
    this.root.visible = false;
    // a fixed size for the renderer to sort by: it worked out each new figure's own by posing every vertex on the CPU,
    // 15 to 50 ms the frame someone first came into view (the figures are culled by their own sphere, in update)
    scene.traverse((o) => { if (o.isSkinnedMesh) o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.2); });
  }
  // take on a pedestrian: colours, size, a phase of its own
  dress(s) {
    const L = s.look;
    for (const m of this.mats) {
      const k = m.userData.kind, part = m.userData.part;
      if (k === 'hair') { m.userData.recolor.amt.value = 1; m.userData.recolor.tint.value.copy(L.hairC); }
      else if (k === 'cloth') {
        const top = L.top === 'tee' || L.top === 'shirt' || L.top === 'sailor' ? L.shirt : L.jacket;
        const skirt = L.bottom === 'skirt' || L.bottom === 'longSkirt';
        const c = part === 'shoes' ? L.shoes : part === 'bottom' ? (skirt ? L.skirt : L.legs) : part === 'acc' ? (L.headC || L.accC || top) : top;
        m.userData.recolor.amt.value = 1; m.userData.recolor.tint.value.copy(c);
      } else if (k === 'skin' && L.skin) {
        const cl = (x) => THREE.MathUtils.clamp(x, 0.2, 1.06);
        _c.setRGB(cl(L.skin.r / SKIN_REF.r), cl(L.skin.g / SKIN_REF.g), cl(L.skin.b / SKIN_REF.b));
        m.color.copy(m.userData.c0).multiply(_c);
        if (m.userData.s0) m.shadeColorFactor.copy(m.userData.s0).multiply(_c);
      }
    }
    // height: the instanced person's (≈1.69 m at size 1), within what keeps the anime proportions believable
    const want = 1.69 * (s.scale || 1) * (L.size || 1);
    this.k = THREE.MathUtils.clamp(want / this.tpl.height, 0.55, 1.35); // (the far figure was sized to match: crowdModels.js)
    // its own place in the loops, so neighbours don't move in step
    const ph = ((s.phase || 0) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
    // the instanced walker's left thigh is furthest forward at phase 3π/2: carry its stride over
    this.phi = ph / (Math.PI * 2) - 0.75;
    this.act.idle.time = Math.random() * this.act.idle.getClip().duration;
    this.speed = null; this.last = null; this.run = 0; this.running = false;
    this.w.sit = s.sit ? 1 : 0; this.w.cower = s.cower > 0 ? 1 : 0; this.w.armR = this.w.armL = 0; this.w.film = 0;
    this.doing = undefined; this.turned = this.w.turn = this.w.look = 0;
  }

  // carry on from another figure of the same person (the near/far hand-off): stride, speed, moment, idle
  inherit(o) {
    this.phi = o.phi; this.speed = o.speed; this.run = o.run; this.running = o.running;
    this.last = o.last ? o.last.clone() : null; Object.assign(this.w, o.w);
    if (o.act.idle && this.act.idle) this.act.idle.time = o.act.idle.time;
    this.doing = undefined;
  }
  // the small things of a face (the light in the eye, the lashes, the mouth) are left out where they are a pixel or two
  fine(d) {
    this.small ||= (() => { const L = []; this.root.traverse((o) => { if (o.isSkinnedMesh) { const n = /^face-/.test(o.name) ? '' : [].concat(o.material)[0]?.name || ''; const k = /EyeHighlight|FaceEyelash/.test(n) ? 9 : /FaceMouth|FaceBrow/.test(n) ? 15 : 0; if (k) L.push([o, k]); } }); return L; })();
    for (const [o, k] of this.small) if (o.visible ? d > k + 1 : d < k) o.visible = !o.visible;
  }
  // drive the figure from the pedestrian state s over dt
  pose(s, dt) {
    const T = this.tpl, R = this.root;
    // moving speed: from its travel (what the feet must match), or the gait when it walks on the spot
    let sp = (s.gait || 0) * 1.35;
    if (s.pace != null) sp = s.pace; // (aboard a train: the steps they take in the car, not how fast it goes)
    else if (this.last && dt > 1e-3) {
      const d = Math.hypot(s.pos.x - this.last.x, s.pos.z - this.last.z) / dt;
      if (d < 12 && (d > 0.08 || (s.gait || 0) < 0.05)) sp = d;
    }
    this.last ||= new THREE.Vector3();
    this.last.set(s.pos.x, s.pos.y, s.pos.z);
    this.speed = this.speed == null ? sp : smooth(this.speed, sp, 1 - Math.exp(-dt * 6));
    const v = s.sit || s.cower > 0 || s.film > 0 ? 0 : this.speed, k = this.k;
    // gait: idle -> walk -> sprint. One stride phase drives both loops (kept in step by their thigh peaks), and it
    // advances by the ground covered over the stride length of the gait, so planted feet stay planted
    const A = this.act, C = T.cyc;
    this.running = v > (this.running ? 2.5 : 3.0);
    this.run = smooth(this.run, this.running && A.sprint ? 1 : 0, 1 - Math.exp(-dt * 7));
    const wLoco = THREE.MathUtils.clamp((v - 0.1) / 0.3, 0, 1), wRun = this.run;
    const stride = ((C.walk?.stride || 1.7) * (1 - wRun) + (C.sprint?.stride || 3) * wRun) * k;
    this.phi = (this.phi + (v * dt) / stride) % 1;
    A.idle.setEffectiveWeight(1 - wLoco);
    for (let i = 0; i < 2; i++) {
      const n = i ? 'sprint' : 'walk', w = i ? wLoco * wRun : wLoco * (1 - wRun), a = A[n];
      if (!a) continue;
      a.setEffectiveWeight(w); a.timeScale = 0;
      a.time = (((this.phi + C[n].peak) % 1) + 1) % 1 * C[n].dur;
    }
    this.mixer.update(dt);
    const hp0 = this.byName.hips?.normN;
    if (hp0) hp0.position.y += wLoco * ((T.lift.walk || 0) * (1 - wRun) + (T.lift.sprint || 0) * wRun);
    // the moment's own pose on top: seated, cowering, arms (filming, texting, on a call, cheering, pointing,
    // chatting), head turns
    const ease = 1 - Math.exp(-dt * 8), W = this.w;
    W.sit = smooth(W.sit, s.sit ? 1 : 0, ease); W.cower = smooth(W.cower, s.cower > 0 ? 1 : 0, ease);
    const doing = this.ped ? actOf(s) : null; // (what the hands do: pedActs.js. A fighter's arms are posed by the move)
    let aR = s.armR, eR = s.elbowR, aL = s.armL, eL = s.elbowL;
    W.armR = smooth(W.armR, aR != null ? 1 : 0, ease); W.armL = smooth(W.armL, aL != null ? 1 : 0, ease);
    if (aR != null) { W.aR = aR; W.eR = eR ?? 0.3; }
    if (aL != null) { W.aL = aL; W.eL = eL ?? 0.3; }
    const B = this.byName, n = (b) => B[b]?.normN;
    if (W.sit > 0.01 || W.cower > 0.01) {
      // seated: thighs level, shins down, the hips on the seat (0.5 m); cowering: a deep crouch
      const sit = W.sit, cw = W.cower;
      for (const [b, sx, cx, cz] of SEAT_LEGS) {
        const nn = n(b); if (!nn) continue;
        _e.set(sit * sx + cw * cx, 0, cw * cz); toRig(_q.setFromEuler(_e), T.v1);
        nn.quaternion.slerp(_q, Math.min(1, sit + cw));
      }
      const hp = n('hips');
      if (hp) hp.position.y += (0.5 / k - T.hipsY) * sit + (-0.55 * T.hipsY) * cw;
      const sp2 = n('spine'); if (sp2) sp2.quaternion.multiply(toRig(_q.setFromAxisAngle(X, -0.35 * cw - 0.04 * sit), T.v1));
    }
    if (s.lean) { const sp2 = n('spine'); if (sp2) sp2.quaternion.multiply(toRig(_q.setFromAxisAngle(X, -s.lean), T.v1)); }
    for (let i = 0; i < 2; i++) {
      const side = i ? 'left' : 'right', w = i ? W.armL : W.armR, a = i ? W.aL : W.aR, e = i ? W.eL : W.eR;
      if (w < 0.01) continue;
      const up = n(i ? 'leftUpperArm' : 'rightUpperArm'), lo = n(i ? 'leftLowerArm' : 'rightLowerArm');
      const sg = side === 'left' ? 1 : -1;
      // hanging (a = 0) and raised forward by a, the forearm bent up by e
      if (up) { _qz.setFromAxisAngle(Z, sg * 1.32); _qx.setFromAxisAngle(X, a); toRig(_q.multiplyQuaternions(_qx, _qz), T.v1); up.quaternion.slerp(_q, w); }
      if (lo) { toRig(_q.setFromAxisAngle(Y, -sg * e), T.v1); lo.quaternion.slerp(_q, w); }
    }
    const head = n('head');
    W.turn = smooth(W.turn || 0, s.turn || 0, dt > 1e-4 ? 1 - Math.exp(-dt * 5) : 1); W.look = smooth(W.look || 0, s.look2 || 0, dt > 1e-4 ? 1 - Math.exp(-dt * 6) : 1);
    if (head && !doing && (W.look || W.turn)) for (const [b, k] of [[n('neck'), 0.4], [head, n('neck') ? 0.6 : 1]]) if (b) { _e.set(-W.look * k, W.turn * k, 0); b.quaternion.multiply(toRig(_q.setFromEuler(_e), T.v1)); }
    if (this.ped && !s.rag) this.gesture(s, doing, dt, wLoco, wRun);
    if (s.rag) { this.speed = 0; this.held = null; s.rag.apply(this, s); }
    this.transfer();
    // place it; a fighter going down falls over (the instanced kit's spin, the same way round)
    R.position.set(s.pos.x, s.pos.y + (s.spin ? 0.1 : 0), s.pos.z);
    R.rotation.set(s.spin || 0, Math.PI - s.yaw, 0, 'YXZ'); // the pedestrians' yaw (0 = facing -z) vs the VRM's +z forward
    R.scale.set(k * (s.look?.wide || 1), k, k * (s.look?.wide || 1));
    this.gear(s);
  }
  // THE HANDS (pedRig.js, pedActs.js): the rig they are placed on, and what is needed to go from one thing to the next
  hands(nRoot) {
    if (!nRoot) return;
    const by = Object.fromEntries(this.tpl.bones.map((b) => [b.name, this.rig.getObjectByName(b.norm)]));
    try { this.ped = new PedRig((n) => by[n], this.rig, this.tpl.v1); } catch (e) { console.warn('npc hands', e); }
    if (!this.ped?.ok) { this.ped = null; return; }
    nRoot.updateMatrix();
    this.out = this.tpl.rigW.clone().multiply(new THREE.Matrix4().copy(nRoot.matrix).invert()); // (from the rig's frame to the figure's)
    const P = this.ped, L = [P.head, P.neck];
    for (const s of ['left', 'right']) { const A = P.side[s]; L.push(A.up, A.lo, A.ha, ...A.joints.map((j) => j.b)); }
    this.moved = [...new Set(L.filter(Boolean))].map((b) => ({ b, q: new THREE.Quaternion() }));
    this.clock = 0; this.heldAt = new THREE.Matrix4(); this.heldIn = new THREE.Matrix4(); this.grips = { right: new THREE.Vector3(), left: new THREE.Vector3() };
  }
  gesture(s, doing, dt, going, run) {
    const P = this.ped, act = ACTS[doing];
    if (doing !== this.doing) {
      // (from where the arms are now to the new pose in half a second)
      if (this.doing !== undefined && s.actU == null) { this.since = 0; for (const m of this.moved) m.q.copy(m.last || m.b.quaternion); } else this.since = 9;
      this.doing = doing; this.clock = s.actU ?? Math.random() * (act?.loop || 1) * 0.5;
    }
    this.clock += dt; this.since += dt;
    // hands at rest are never flat; a bag's handles lie in the fingers; whoever runs makes loose fists
    const wide = (this.tpl.entry.key.startsWith('made:') ? (this.tpl.entry.fem ? 0.13 : 0.07) : 0.03) * (1 - run) * (1 - 0.6 * going);
    for (const side of ['left', 'right']) {
      const A = P.side[side], bag = side === 'left' && s.bag && !s.sit;
      if (s.armR == null) P.hang(side, 0.65 * (1 - run));
      P.grip(side, bag ? 'fist' : 'loose', bag ? 0.85 : run);
      if (s.armR == null) A.up.quaternion.premultiply(toRig(_q.setFromAxisAngle(Z, (side === 'left' ? -1 : 1) * (wide + (bag ? 0.05 : 0))), this.tpl.v1)); // (clear of hips and skirts)
    }
    P.measure();
    let holds = null;
    P.turn = act?.eyes ? 0 : this.w.turn || 0;
    if (act) { act.pose(P, beat(act, s.actU ?? this.clock, going, _held)); holds = act.hold; }
    if (holds) { P.rig.updateMatrixWorld(true); this.heldIn.copy(P.side.right.ha.matrixWorld).invert().multiply(_held); this.holds = holds; }
    const k = this.since < BLEND ? (this.since / BLEND) ** 2 * (3 - 2 * (this.since / BLEND)) : 1;
    if (k < 1) for (const m of this.moved) m.b.quaternion.copy(_q.copy(m.q).slerp(m.b.quaternion, k));
    if (!holds && k > 0.4) this.holds = null; // (put away on the way down)
    for (const m of this.moved) (m.last ||= new THREE.Quaternion()).copy(m.b.quaternion);
    P.rig.updateMatrixWorld(true);
    for (const side of ['left', 'right']) P.fist(side, this.grips[side]).applyMatrix4(this.out);
    this.held = this.holds && (k > 0.3 || !holds) ? this.holds : null;
    if (this.held) this.heldAt.copy(P.side.right.ha.matrixWorld).multiply(this.heldIn).premultiply(this.out);
  }
  // a fighter's weapon and bandana (children of the root, placed from the posed bones each frame)
  gear(s) {
    const R = this.root;
    if (s.weapon !== this.weaponKind) {
      if (this.weapon) { this.weapon.removeFromParent(); this.weapon.material.dispose(); this.weapon = null; }
      this.weaponKind = s.weapon || null;
      if (this.weaponKind && WEAPONS[this.weaponKind]) {
        this.weapon = new THREE.Mesh(weaponGeo(this.weaponKind), new THREE.MeshLambertMaterial({ color: 0x2b2c31 }));
        this.weapon.castShadow = true; R.add(this.weapon);
      }
    }
    if (s.mask && !this.mask) { this.mask = new THREE.Mesh(MASK_GEO, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })); R.add(this.mask); }
    if (this.mask) this.mask.visible = !!s.mask;
    if (!this.weapon && !this.mask?.visible) return;
    R.updateMatrixWorld(true);
    if (this.weapon && this.handN && this.foreN) {
      // in the fist, carrying on from the forearm and tipped forward (as the instanced kit holds it)
      this.handN.getWorldPosition(_hw); this.foreN.getWorldPosition(_ew);
      R.worldToLocal(_hw); R.worldToLocal(_ew);
      _fw.subVectors(_hw, _ew).normalize();
      _fw.z += s.weapon === 'pistol' ? 0.9 : 0.45; _fw.normalize();
      const W = this.weapon;
      W.position.copy(_hw).addScaledVector(_fw, 0.03);
      W.quaternion.setFromUnitVectors(_up, _fw);
      W.material.color.copy(s.weaponC || _c.set(s.weapon === 'bat' ? 0x6b4a2c : 0x2b2c31));
      // the business end, back in the world: the tell's glint and the gunner's laser start there
      if (s.src?.tip) s.src.tip.copy(_hw).addScaledVector(_fw, WEAPONS[s.weapon][0]).applyMatrix4(R.matrixWorld);
    }
    if (this.mask?.visible && this.headN) {
      this.headN.getWorldPosition(_hw); R.worldToLocal(_hw);
      this.mask.position.set(_hw.x, _hw.y + 0.085, _hw.z + 0.005); this.mask.quaternion.identity();
      if (s.rag) { // (the head may lie any way: the cloth stays on the face)
        const h = this.byName.head; _q.set(0, 0, 0, 1);
        for (let o = h?.normN; o && o !== this.rig; o = o.parent) _q.premultiply(o.quaternion);
        if (!this.tpl.v1) _q.set(-_q.x, _q.y, -_q.z, _q.w);
        this.mask.quaternion.copy(_q); this.mask.position.copy(_hw).add(_fw.set(0, 0.085, 0.005).applyQuaternion(_q));
      }
      this.mask.scale.set(1.08, 1.05, 1.12);
      this.mask.material.color.copy(s.mask);
    }
  }
  transfer() {
    for (const b of this.bones) b.rawN.quaternion.copy(b.A).multiply(b.normN.quaternion).multiply(b.B);
    const h = this.byName.hips;
    if (h && this.rawHips) this.rawHips.position.copy(h.normN.position).applyMatrix4(this.tpl.hipsXf);
  }
  dispose() { this.root.removeFromParent(); for (const m of this.mats) m.dispose(); this.mixer.stopAllAction(); }
}

// ---------------------------------------------------------------- the tier
// THE SHADERS OF PEOPLE STILL TO COME. All figures share a handful, which differ in whether a part is see-through, cut
// out or seen from behind; but each used to be made when the first model that has such a part came in, some while you walk,
// and the graphics driver stops everything for a second or two over one. So the first figure's parts are passed through
// every form there is, while the street still loads (a material keeps all the shaders it has had)
const FORMS = [[0, 0, 0], [0, 0.5, 0], [0, 0.5, 2], [1, 0, 0], [1, 0, 2], [1, 0.5, 0]]; // (see-through, cut out, side)
function primeFigure(f, R, view) {
  const done = new Set();
  f.root.traverse((o) => {
    const m = o.material, key = o.isSkinnedMesh && m?.isMToonMaterial && !m.isOutline && !o.userData.ink && !o.morphTargetInfluences?.length && m.customProgramCacheKey();
    if (!key || done.has(key)) return;
    done.add(key);
    const was = [m.transparent, m.alphaTest, m.side, m.alphaToCoverage], shown = o.visible;
    o.visible = true;
    for (const [see, cut, side] of FORMS) {
      m.transparent = !!see; m.alphaTest = cut; m.side = side; m.alphaToCoverage = cut > 0 && !see; m.needsUpdate = true;
      R.compile(o, view.camera, view.scene);
    }
    [m.transparent, m.alphaTest, m.side, m.alphaToCoverage] = was; m.needsUpdate = true;
    o.visible = shown;
  });
}

export class NearCrowd {
  // view: the earth view (camera, app.quality, walk.ch); group: where the figures go
  // far: the lighter tier, everyone these few aren't
  constructor(view, group) {
    this.view = view;
    this.group = group;
    this.far = new BakedCrowd(view, group, { FLOOR, WB, skinRef: SKIN_REF });
    this.slots = new Map(); // look -> { fig, fed, state, stale, leaving, t }
    this.free = [];         // idle figures, kept for reuse
    this.cands = [];        // this pass's candidates (pooled objects)
    this.sorted = [];
    this.nc = 0;
    this.enabled = true;
    this.stats = { figures: 0, ms: 0 };
  }
  get K() {
    const q = this.view.app?.quality;
    return q === 'ultra' ? 12 : q === 'high' ? 10 : q === 'mobile' || q === 'low' ? 4 - (this.view.app.ease || 0) : 9;
  }
  // (past some sixteen metres nobody can tell the crowd's own figure from the full one, which takes fifteen draws)
  get IN() { return NEAR_IN; }
  get OUT() { return NEAR_IN + 4; }
  get KF() { const q = this.view.app?.quality; return q === 'low' || q === 'mobile' ? 5 : MAX_F; }

  begin() {
    this.nc = 0; this.created = 0; this.sent = false; this.now = performance.now() / 1000;
    for (const sl of this.slots.values()) sl.fedNow = false;
    if (!this.preloaded && this.enabled) {
      // fetch the models one after another in the background (a parse is a few hundred ms of main thread each)
      this.preloaded = true;
      const pool = this.pool();
      this.warmTotal = pool.length; this.warmed = 0; // (how far along: the drop's loading screen waits on the first two)
      let primed = false;
      (async () => {
        for (const [i, e] of pool.entries()) {
          const t = await template(e).catch(() => null);
          if (this.view.loading && pool[i + 1]) template(pool[i + 1]); // (behind the loading picture the next is fetched meanwhile)
          this.warmed++;
          if (!this.view.loading) await new Promise((r) => setTimeout(r, e.key.startsWith('made:') ? 150 : 400)); // (the small ones are quickly done)
          // one figure of each ready and waiting, its shaders compiled ahead (no hitch when the first one walks up)
          if (t && this.enabled) try {
            // (the light one first: it is what fills the street)
            if (t.lite) await this.far.bake(e, t.lite, Figure);
            const f = new Figure(t); this.free.push(f); this.group.add(f.root);
            f.root.visible = true; f.root.position.set(0, -1000, 0);
            const R = this.view.app?.renderer;
            // (for the target the scene is drawn into: streetFight.js prime)
            const was = R?.getRenderTarget?.(); R?.setRenderTarget?.(this.view.app?.post?.target || null);
            try {
              if (!primed) { primed = true; primeFigure(f, R, this.view); }
              if (R?.extensions?.has?.('KHR_parallel_shader_compile')) R.compileAsync(f.root, this.view.camera, this.view.scene).catch(() => {});
              else R?.compile?.(f.root, this.view.camera, this.view.scene);
            } finally { R?.setRenderTarget?.(was); }
            f.root.visible = false;
            while (!sendTextures(t, R, this.view.loading)) await new Promise((r) => setTimeout(r, 16));
          } catch (err) { console.warn('npc warm-up', err); }
        }
      })();
    }
    const cam = this.view.camera;
    cam.updateMatrixWorld();
    _m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    _frus.setFromProjectionMatrix(_m);
    this.cam = cam.position;
    this.far.enabled = this.enabled; this.far.begin(this.now);
  }
  // the models in use, without the outfit the player is wearing right now
  // (not the one you're playing: its look key is the crowd key and then its hair, 'ao:gal:')
  isMe(e) { const me = this.view.walk?.ch?.key; return !!me && (me === e.key || me.startsWith(e.key + ':')); }
  // (women and men in turn: the first few in are who the street is filled with until the rest arrive)
  pool() {
    const all = POOL.filter((e) => !this.isMe(e) && !e.failed && suits(e, this.view.life?.wardrobe?.temp)), use = this.phone ? someOf(all) : all, f = use.filter((e) => e.fem), m = use.filter((e) => !e.fem), out = [];
    for (let i = 0; i < Math.max(f.length, m.length); i++) { if (m[i]) out.push(m[i]); if (f[i]) out.push(f[i]); }
    return out;
  }
  get phone() { return lean(); }
  eligible(s) { return !!s.look && (!(s.down > 0) || !!s.rag) && this.enabled; }
  // someone a car has just hit: their figure, in the pose they are in, whatever tier they were on. null: none to be had now
  grab(s) {
    const L = s.look;
    let sl = this.slots.get(L);
    if (!sl) {
      const e = this.enabled && L ? L._tmp || L._vrm || this.entryFor(L) : null; // (also whoever happens to wear your own outfit)
      if (!e?.tpl) return null;
      while (!sendTextures(e.tpl, this.view.app?.renderer, true)); // (a model not seen close by yet: its pictures all at once, the one time a short halt goes unnoticed)
      const c = { look: L, d: 0, F: !!s.weapon, s: { ...s, src: s }, donor: this.far.stride(L) };
      this.created = 0;
      if (!this.assign(c, e)) return null;
      sl = this.slots.get(L);
    }
    for (const k of STATE_KEYS) sl.state[k] = s[k];
    sl.state.src = s; sl.state.pos.x = s.pos.x; sl.state.pos.y = s.pos.y; sl.state.pos.z = s.pos.z;
    if (!sl.dressed) { sl.fig.dress(sl.state); sl.dressed = true; if (sl.donor) { try { sl.fig.inherit(sl.donor); } catch {} sl.donor = null; } }
    if (!s.rag) sl.fig.pose(sl.state, 0);
    sl.R = true; sl.leaving = false; sl.outT = 0; sl.t = performance.now() / 1000;
    return sl.fig;
  }

  // PeopleRenderer.draw asks first: true means this tier (or the lighter one) draws s
  take(s) {
    const L = s.look;
    if (!L) return false;
    const sl = this.slots.get(L);
    const d = Math.hypot(s.pos.x - this.cam.x, s.pos.y + 1 - this.cam.y, s.pos.z - this.cam.z);
    if (sl) {
      sl.R = !!s.rag;
      if (sl.leaving || !this.eligible(s)) {
        sl.leaving = true;
        // going back out: drawn here until the distant tier has a figure up for them (no frame of the old crowd)
        sl.outT ||= this.now;
        if (this.far.take(s, sl.fig)) return true;
        if (!this.eligible(s) || this.now - sl.outT > HAND) return false;
      }
      sl.fedNow = true; sl.d = d;
      const st = sl.state; st.src = s;
      st.pos.x = s.pos.x; st.pos.y = s.pos.y; st.pos.z = s.pos.z;
      for (const k of STATE_KEYS) st[k] = s[k];
      return true;
    }
    const F = !!s.weapon;
    if (d < (F ? IN_F : this.IN) && this.eligible(s)) {
      _sph.center.set(s.pos.x, s.pos.y + 0.9, s.pos.z); _sph.radius = 1.1;
      if (_frus.intersectsSphere(_sph)) {
        const c = (this.cands[this.nc] ||= { look: null, d: 0, s: { pos: { x: 0, y: 0, z: 0 } } });
        c.look = L; c.d = d; c.F = F; c.s.src = s;
        c.donor = this.far.stride(L); // (coming in: the lighter figure's stride carries on)
        c.s.pos.x = s.pos.x; c.s.pos.y = s.pos.y; c.s.pos.z = s.pos.z;
        for (const k of STATE_KEYS) c.s[k] = s[k];
        this.nc++;
      }
    }
    return this.far.take(s);
  }

  end() {
    const t0 = performance.now(), now = t0 / 1000;
    this.tick = (this.tick || 0) + 1;
    // pose everyone fed this pass; the others are hidden, and let go once they've been missing a moment
    for (const [L, sl] of this.slots) {
      if (sl.fedNow) {
        sl.stale = 0;
        _sph.center.set(sl.state.pos.x, sl.R ? sl.state.rag.x[7] : sl.state.pos.y + 0.9, sl.state.pos.z); _sph.radius = 1.2;
        const seen = _frus.intersectsSphere(_sph);
        // (out of view nobody poses, but a fighter, whose weapon's end others ask for: back in view, the stride goes on)
        if (!seen && sl.dressed && !sl.F) { sl.fig.root.visible = false; sl.fig.last = null; sl.t = now; if (sl.d > this.OUT && !sl.R) sl.leaving = true; continue; }
        // (some steps off, every other frame each: they go on with every frame, their limbs with every second one)
        if (seen && sl.dressed && !sl.F && !sl.R && !sl.state.spin && sl.d > HALF && sl.fig.last && sl.fig.root.visible && (sl.odd ^= 1)) {
          sl.fig.root.position.set(sl.state.pos.x, sl.state.pos.y, sl.state.pos.z); sl.fig.root.rotation.y = Math.PI - sl.state.yaw;
          if (!sl.state.sit) this.far.foot(sl.state.pos, sl.fig.k, sl.state.yaw || 0);
          if (sl.d > this.OUT) sl.leaving = true;
          continue;
        }
        const dt = Math.min(0.1, Math.max(0, now - (sl.t || now)));
        sl.t = now;
        if (!sl.dressed) { sl.fig.dress(sl.state); sl.dressed = true; if (sl.donor) { try { sl.fig.inherit(sl.donor); } catch {} sl.donor = null; } }
        sl.fig.pose(sl.state, dt);
        sl.fig.root.visible = seen;
        if (seen) { const q = sl.state.pos; sink(sl.fig.root, !!this.view.osm?.rail?.sunk?.(q.x, q.y, q.z)); } // (on a station's steps)
        sl.fig.fine(sl.d);
        if (seen && !sl.state.sit && !(sl.R && sl.state.rag.x[7] > sl.state.pos.y + 1.2)) this.far.foot(sl.state.pos, sl.fig.k, sl.state.yaw || 0);
        if (sl.d > (sl.F ? OUT_F : this.OUT) && !sl.R) sl.leaving = true;
      } else {
        sl.fig.root.visible = false;
        // (missing since it was last fed: a renderer pass can come without it, e.g. a second pass in a frame)
        if (sl.leaving || (sl.stale = (sl.stale || 0) + 1) > 2) this.release(L);
      }
    }
    // who joins next frame: the nearest candidates, while there's room; when full, a newcomer clearly nearer than
    // the furthest figure takes its place
    // (fewer allowed now, e.g. the quality went down: the furthest go back to the crowd)
    while (this.live() > this.K) {
      let far = null;
      for (const sl of this.slots.values()) if (!sl.leaving && !sl.F && !sl.R && (!far || sl.d > far.d)) far = sl;
      far.leaving = true;
    }
    if (this.nc) {
      const C = this.sorted; C.length = 0;
      for (let i = 0; i < this.nc; i++) C.push(this.cands[i]);
      C.sort(byD);
      let added = 0;
      // fighters first, on slots of their own (up to KF); then the crowd
      for (let i = 0; i < C.length; i++) {
        const c = C[i];
        if (!c.F || this.live(true) >= this.KF) continue;
        if (this.assign(c)) added++;
      }
      for (let i = 0; i < C.length; i++) {
        const c = C[i];
        if (c.F) continue;
        if (added >= 2) break;
        if (this.live() >= this.K) {
          let far = null;
          for (const sl of this.slots.values()) if (!sl.leaving && !sl.F && !sl.R && sl.fedNow && (!far || sl.d > far.d)) far = sl;
          if (!far || c.d > far.d - SWAP_MARGIN) break;
          far.leaving = true;
        }
        if (this.assign(c)) added++;
      }
    }
    {
      CROWD_LIGHT.z = this.view.app?.quality === 'mobile' || this.view.app?.quality === 'low' ? 0 : 0.33;
      for (const sl of this.slots.values()) if (sl.fig.headN && sl.fig.root.visible) for (const h of sl.fig.heads) headMiddle(sl.fig.headN, h.value);
    }
    // the recolour's floor, by how much light there is (1 in daylight, low at night)
    const sun = this.view.sun, hemi = this.view.hemi;
    if (sun && hemi) {
      const lum = (c) => 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
      const l = (sun.visible !== false ? sun.intensity * lum(sun.color) * 0.35 : 0) + hemi.intensity * (lum(hemi.color) + lum(hemi.groundColor)) * 0.5;
      this.stats.light = l;
      FLOOR.value = THREE.MathUtils.clamp(l / DAY_LIGHT, 0.08, 1);
      // the light's colour (sun and sky together), normalised; three quarters of its tint taken back out
      _c.copy(sun.color).multiplyScalar(sun.visible !== false ? sun.intensity * 0.35 : 0).add(_c2.copy(hemi.color).multiplyScalar(hemi.intensity));
      const L = lum(_c) || 1;
      WB.value.setRGB(...[_c.r, _c.g, _c.b].map((x) => THREE.MathUtils.clamp(1 / Math.max(0.05, x / L), 0.7, 1.45) ** 0.75));
      const wl = lum(WB.value) || 1; WB.value.multiplyScalar(1 / wl);
      const on = CK.uCkOn.value; // (in the character light the floor is that light's shade)
      WB_NEAR.value.copy(WB.value).lerp(_c.setRGB(1, 1, 1), on);
      FLOOR.value = Math.max(FLOOR.value, on * Math.min(1, lum(CK.uCkShade.value)));
    }
    let n = 0; for (const sl of this.slots.values()) if (sl.fig.root.visible) n++;
    this.stats.figures = n;
    this.stats.last = performance.now() - t0;
    this.stats.ms = smooth(this.stats.ms, this.stats.last, 0.1);
    this.far.end(); this.stats.far = this.far.stats.figures;
  }

  // the figures in use: the crowd's (F false) or the fighters' (those knocked down count for neither)
  live(F = false) { let n = 0; for (const sl of this.slots.values()) if (!sl.leaving && !sl.R && !!sl.F === F) n++; return n; }
  // a figure for this look: the model its look calls for, from the pool if one is free
  assign(c, entry = this.entryFor(c.look)) {
    const L = c.look;
    if (!entry) return false;
    if (!entry.tpl) { if (!this.view.loading) template(entry); return false; } // still loading: stays instanced for now
    const tpl = entry.tpl;
    if (!tpl.unsent || tpl.unsent.length) { // (drawn as one of the crowd meanwhile)
      if (!this.sent) { this.sent = true; sendTextures(tpl, this.view.app?.renderer); }
      return false;
    }
    let fig = null;
    const i = this.free.findIndex((f) => f.tpl === tpl);
    if (i >= 0) fig = this.free.splice(i, 1)[0];
    else {
      if (this.created >= 1) return false; // one new clone per frame
      while (this.slots.size + this.free.length >= this.K + this.KF + 3 && this.free.length) this.free.shift().dispose();
      fig = new Figure(tpl);
      this.created = (this.created || 0) + 1;
      this.group.add(fig.root);
    }
    const state = { pos: { x: c.s.pos.x, y: c.s.pos.y, z: c.s.pos.z } };
    for (const k of STATE_KEYS) state[k] = c.s[k];
    state.src = c.s.src;
    this.slots.set(L, { fig, state, F: c.F, fedNow: false, stale: 0, leaving: false, dressed: false, d: c.d, t: 0, donor: c.donor || null, outT: 0 });
    return true;
  }
  release(L) {
    const sl = this.slots.get(L);
    if (!sl) return;
    sl.fig.root.visible = false;
    this.slots.delete(L);
    this.free.push(sl.fig);
  }
  // the model a look gets: its sex, then its style, then a stable pick from its signature
  entryFor(L) {
    if (L._tmp) return L._tmp.failed || this.isMe(L._tmp) ? null : L._tmp; // (whoever the lighter tier shows them as while their own model loads)
    // fitted when the look was made (its far figure is cut to match); the player's own outfit stays instanced
    if (L._vrm) return !L._vrm.failed && !this.isMe(L._vrm) ? L._vrm : null;
    if (L._vrm === null) return null;
    const pool = this.pool().filter((e) => e.fem === !!L.fem);
    if (!pool.length) { L._vrm = null; return null; }
    const ws = pool.map((e) => (e.arch ? e.arch[L.arch] || 0.3 : 1));
    let h = 0; for (const ch of String(L.sig || Math.random())) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    let r = (h % 1000) / 1000 * ws.reduce((a, b) => a + b, 0);
    let pick = pool[0];
    for (let i = 0; i < pool.length; i++) { r -= ws[i]; if (r <= 0) { pick = pool[i]; break; } }
    return (L._vrm = pick);
  }
  clear() { for (const L of [...this.slots.keys()]) this.release(L); this.far.clear(); }
}
const byD = (a, b) => a.d - b.d;
const SEAT_LEGS = [['leftUpperLeg', 1.52, 1.7, -0.3], ['rightUpperLeg', 1.52, 1.55, 0.3], ['leftLowerLeg', -1.5, -2.3, 0], ['rightLowerLeg', -1.5, -2.2, 0], ['leftFoot', 0.05, 0.6, 0], ['rightFoot', 0.05, 0.6, 0]];
const BLEND = 0.5, _held = new THREE.Matrix4();
const STATE_KEYS = ['act', 'bag', 'pace', 'yaw', 'scale', 'look', 'gait', 'phase', 'sit', 'cower', 'film', 'phone', 'lean', 'armR', 'armL', 'elbowR', 'elbowL', 'look2', 'turn', 'spin', 'weapon', 'weaponC', 'mask', 'down', 'rag'];
export { Figure as __Figure };
