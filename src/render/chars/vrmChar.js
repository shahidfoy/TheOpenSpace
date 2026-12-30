import { fitTextures } from '../lean.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils, VRMSpringBoneCollider, VRMSpringBoneColliderShapeCapsule } from '@pixiv/three-vrm';
import { retargetKatanaVrm } from './katana.js';
import { Hand } from './handIK.js';
import { mergeByMaterial } from './npcVrm.js';
import { buildAccessories } from './accessories.js';
import { INK_K } from './charLight.js';
import { CUT_OUT, tint } from './onePerson.js';
import { SoftBone, softTune } from './softBody.js';
import { DronePet } from './dronePet.js';
import { defs, mine } from '../../creator/mine.js';

const WARM = { rt: null }; // (shared by every warm-up)
// how much of the body's speed the hair feels; how much of each frame's turn (at 60 fps); the most turn it feels (rad)
const SPRING_FLOW = 0.055, WIND_EASE = 1.6;
// the wind, of a run or a gust: the most it pushes, the speed that brings it well on its way there (m/s), and how fast the speed it
// follows catches up with the body's (1/s)
const SPRING_WIND = 0.50, SPRING_WIND_EASE = 3.6, SPRING_VEL_EASE = 6;
// the swim: its side-to-side push at a run, how often it beats (Hz), and how far it lags per joint down a chain (rad)
// (in still air there is none of it: hair waves in the wind, or in your own on a run, and nowhere else)
const SWIM_AMP = 0.30, SWIM_HZ = 0.85, SWIM_PHASE = 1.15;
// a braid or a tail that hangs beside the neck lies before the shoulder or behind it, and stays there: how hard it is held to its side, how
// hard the air must push from before or behind to carry it over, and how much of the wave it keeps in that direction
const HANG_KEEP = 0.16, HANG_OVER = 0.22, HANG_SWIM = 0.3;
const _sp = new THREE.Vector3(), _sd = new THREE.Vector3(), _sw = new THREE.Vector3(), _sr = new THREE.Vector3(), _sb = new THREE.Vector3(), _sq = new THREE.Quaternion(), _st = new THREE.Quaternion();
// hand the main thread back for a frame between the heavy steps of a load, so a character loading in the
// background (a squad-mate on Earth) costs a few short stalls rather than one long one
const breathe = () => (globalThis.scheduler?.yield ? globalThis.scheduler.yield() : new Promise((r) => setTimeout(r, 0)));
const SHADOW_SIDE = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide }; // (as three's shadow pass)

// Playable VRM characters (VRoid Hub models, see public/characters/CREDITS.txt) animated with Mixamo clips retargeted
// at load time onto the VRM humanoid. The retarget follows three-vrm's Mixamo example: every Mixamo bone's rotation
// is re-expressed relative to its rest pose and applied to the matching normalized VRM bone, and the hips translation
// is rescaled to the model's leg length. Root motion is stripped (the controller moves the character), keeping only the
// clip's own bob so loops stay seamless.

// Each character has one or more outfits: separate VRM models of the same character published by its creator
// (every outfit's file and licence is listed in public/characters/CREDITS.txt). The first outfit is the default,
// and the first character is who you are until you pick someone in Eden's wardrobe (Kuro).
export const CHARACTERS = [
  { id: 'emo', name: 'Kuro', thumb: 'emo.png', blurb: 'Hoodie runner · steady', by: 'Em0 MFXXX',
    outfits: [{ id: 'hoodie', name: 'Hoodie', file: 'emo.vrm', thumb: 'emo.png' }] },
  { id: 'rachael', name: 'Rachael', thumb: 'rachael.png', blurb: 'Goth vampire · agile', by: 'Banjo Boi',
    outfits: [
      { id: 'goth', name: 'Goth', file: 'rachael.vrm', thumb: 'rachael.png' },
      { id: 'vampire', name: 'Vampire Dress', file: 'outfits/rachael_vampire.vrm', thumb: 'outfits/rachael_vampire.jpg' },
      { id: 'dream', name: 'Dream', file: 'outfits/rachael_dream.vrm', thumb: 'outfits/rachael_dream.jpg' },
      { id: 'xmas', name: 'Christmas', file: 'outfits/rachael_xmas.vrm', thumb: 'outfits/rachael_xmas.jpg' },
    ] },
  { id: 'remi', name: 'Ayame Remi', thumb: 'outfits/remi_hoodie.jpg', blurb: 'Light on her feet', by: 'ゔぁんそこ',
    outfits: [
      { id: 'hoodie', name: 'Hoodie', file: 'outfits/remi_hoodie.vrm', thumb: 'outfits/remi_hoodie.jpg' },
      { id: 'rider', name: 'Rider Suit', file: 'outfits/remi_rider.vrm', thumb: 'outfits/remi_rider.jpg' },
      { id: 'ninja', name: 'Ninja', file: 'outfits/remi_ninja.vrm', thumb: 'outfits/remi_ninja.jpg' },
      { id: 'coat', name: 'Long Coat', file: 'outfits/remi_coat.vrm', thumb: 'outfits/remi_coat.jpg' },
      { id: 'cat', name: 'Black Cat', file: 'outfits/remi_cat.vrm', thumb: 'outfits/remi_cat.jpg' },
      { id: 'dress', name: 'Black Dress', file: 'outfits/remi_dress.vrm', thumb: 'outfits/remi_dress.jpg' },
      { id: 'yukata', name: 'Yukata', file: 'outfits/remi_yukata.vrm', thumb: 'outfits/remi_yukata.jpg' },
      { id: 'swim', name: 'Summer Swimsuit', file: 'remi.vrm', thumb: 'remi.jpg' },
    ] },
  // the game's own two leads (made for it in VRoid Studio and Blender: blender/leads)
  { id: 'toma', name: 'Toma', thumb: 'toma.jpg', blurb: 'Stray Wolf · machine arm', by: 'The Open Space',
    outfits: [{ id: 'wolf', name: 'Stray Wolf', file: 'toma.vrm', thumb: 'toma.jpg' }] },
  { id: 'sena', name: 'Sena', thumb: 'sena.jpg', blurb: 'Shrine Fox · machine leg', by: 'The Open Space',
    outfits: [{ id: 'fox', name: 'Shrine Fox', file: 'sena.vrm', thumb: 'sena.jpg' }] },
  // joined from VRoid Hub in v0.8 (licences in public/characters/CREDITS.txt; portraits rendered in game)
  { id: 'ao', name: 'Ao', thumb: 'ao.jpg', blurb: 'Street style · quick', by: '白い白米',
    outfits: [
      { id: 'stylish', name: 'Stylish', file: 'ao.vrm', thumb: 'ao.jpg' },
      { id: 'gal', name: 'Gal', file: 'outfits/ao_gal.vrm', thumb: 'outfits/ao_gal.jpg' },
    ] },
  { id: 'clara', name: 'Clara Eterna', thumb: 'clara.jpg', blurb: 'Masked streetwear', by: 'Xeno',
    outfits: [{ id: 'street', name: 'Streetwear', file: 'clara.vrm', thumb: 'clara.jpg' }] },
  { id: 'm9', name: 'M9-200', thumb: 'm9.jpg', blurb: 'Android · techwear', by: 'MercuriusAgency',
    outfits: [{ id: 'tech', name: 'Techwear', file: 'm9.vrm', thumb: 'm9.jpg' }] },
  { id: 'akane', name: 'Akane', thumb: 'akane.jpg', blurb: 'Dog ears · hoodie', by: '赤山みんと',
    outfits: [{ id: 'hoodie', name: 'Hoodie', file: 'akane.vrm', thumb: 'akane.jpg' }] },
  { id: 'himari', name: 'Himari', thumb: 'himari.jpg', blurb: 'Sunny · everyday', by: 'ゔぁんそこ',
    outfits: [{ id: 'everyday', name: 'Everyday', file: 'himari.vrm', thumb: 'himari.jpg' }] },
  { id: 'nemesia', name: 'Nemesia', thumb: 'nemesia.jpg', blurb: 'Gothic · night owl', by: 'あわ',
    outfits: [{ id: 'pajamas', name: 'Pajamas', file: 'nemesia.vrm', thumb: 'nemesia.jpg' }] },
  { id: 'tsunoko', name: 'Tsunoko', thumb: 'tsunoko.jpg', blurb: 'Horned · quiet', by: 'ryosios',
    outfits: [{ id: 'coat', name: 'Coat', file: 'tsunoko.vrm', thumb: 'tsunoko.jpg' }] },
  { id: 'jiangshi', name: 'Jiangshi Maid', thumb: 'jiangshi.jpg', blurb: 'Undead · on duty', by: 'ryosios',
    outfits: [{ id: 'maid', name: 'Maid', file: 'jiangshi.vrm', thumb: 'jiangshi.jpg' }] },
  { id: 'tbb', name: 'TBB', thumb: 'tbb.jpg', blurb: 'Student · steady', by: 'GratiaXJuan',
    outfits: [{ id: 'uniform', name: 'Uniform', file: 'tbb.vrm', thumb: 'tbb.jpg' }] },
  { id: 'actor5', name: 'Actor5', thumb: 'actor5.jpg', blurb: 'Vampire coat', by: 'つあ',
    outfits: [{ id: 'coat', name: 'Coat', file: 'actor5.vrm', thumb: 'actor5.jpg' }] },
  { id: 'actor3', name: 'Actor3', thumb: 'actor3.jpg', blurb: 'Butler · composed', by: 'つあ',
    outfits: [{ id: 'butler', name: 'Butler', file: 'actor3.vrm', thumb: 'actor3.jpg' }] },
];
// and those the player made (creator/mine.js), after everybody else
const own = () => { const k = CHARACTERS.findIndex((c) => c.made); if (k >= 0) CHARACTERS.length = k; CHARACTERS.push(...defs()); };
own(); mine.on.add(own);
export const picOf = (thumb) => (thumb.startsWith('data:') ? thumb : BASE + thumb);

// Colourways: a true recolour (not a multiply) of a model's clothing, hair or eyes. VRoid exports name their materials
// *_CLOTH, *_HAIR, *_SKIN and EyeIris; those get a small patch at the end of the MToon shader that maps the shaded
// colour's brightness onto the chosen colour, so even black clothes can turn red and green hair can go silver. Skin
// is scaled instead (shade by shade, against a typical VRoid skin), so its warm shadows and blush survive a new tone.
export const SWATCHES = [
  null, '#1e1e24', '#f2f2f4', '#c41e3a', '#ff7ec4', '#8a5cff', '#3a78ff', '#22c7b8', '#e6b24a', '#b8c0cc',
];
export const EYE_SWATCHES = [null, '#3a78ff', '#22c7b8', '#3fae52', '#e6b24a', '#c41e3a', '#8a5cff', '#7a4a2a', '#b8c0cc'];
export const SKIN_SWATCHES = [null, '#fbe6dc', '#f3cfb6', '#e2b08c', '#c98e66', '#a36a45', '#7a4a2e', '#55321f'];
const SKIN_REF = new THREE.Color('#f6d9c9');
const KINDS = {
  cloth: (m) => /_CLOTH/.test(m.name),
  hair: (m, o) => /_HAIR|hair/i.test(m.name) || (o.userData.part === 'hair' && /hair/i.test(o.name)),
  eyes: (m) => /EyeIris/i.test(m.name),
  skin: (m) => /_SKIN|hada/i.test(m.name),
};
export function applyColours(vrm, look = {}) {
  vrm.scene.traverse((o) => {
    if (!o.isMesh || o.userData.ink) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m?.isShaderMaterial) continue;
      const kind = Object.keys(KINDS).find((k) => KINDS[k](m, o));
      if (!kind) continue;
      if (!m.userData.recolor) patchRecolor(m);
      const hex = look[kind] || null, u = m.userData.recolor;
      u.amt.value = hex ? 1 : 0;
      u.mode.value = kind === 'skin' ? 1 : 0;
      if (hex) u.tint.value.set(hex);
      const line = INK_OF.get(m)?.userData.tint; // (its ink line takes the new colour too)
      if (line) { line.w = hex && kind !== 'skin' ? 1 : 0; if (hex) { _ic.set(hex); line.x = _ic.r; line.y = _ic.g; line.z = _ic.b; } }
    }
  });
}
export function patchRecolor(m) {
  m.userData.recolor = m.userData.tint = { tint: { value: new THREE.Color() }, amt: { value: 0 }, mode: { value: 0 }, ref: { value: SKIN_REF } }; // (mode 1: skin)
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
  m.onBeforeCompile = (sh, r) => { prev?.call(m, sh, r); tint(sh, m); };
  m.customProgramCacheKey = () => (prevKey ? prevKey.call(m) : '') + '|tint';
  m.needsUpdate = true;
}

// ---- the parts of a model: face, hair (and anything worn on the head) and body ----
// Each skinned piece is sorted by the bone that carries most of its vertices: under the head it's the face or the
// hair, elsewhere the body. That's what lets the wardrobe put one character's hair, or whole head, on another's body.
const STYLE = /hair|tsuno|hat|ribbon|ribon|acc|ohuda|_CLOTH/i;
export function tagParts(vrm) {
  const head = vrm.humanoid.getRawBoneNode('head');
  const under = new Set(); head?.traverse((b) => under.add(b));
  vrm.scene.traverse((m) => {
    if (!m.isSkinnedMesh) return;
    const g = m.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, idx = g.index;
    let h = 0, n = 0;
    if (si && sw && head) {
      const seen = new Uint8Array(si.count), cnt = idx ? idx.count : si.count;
      for (let k = 0; k < cnt; k++) {
        const i = idx ? idx.getX(k) : k;
        if (seen[i]) continue;
        seen[i] = 1; n++;
        let bj = 0, bw = -1;
        for (let c = 0; c < 4; c++) { const w = sw.getComponent(i, c); if (w > bw) { bw = w; bj = si.getComponent(i, c); } }
        if (under.has(m.skeleton.bones[bj])) h++;
      }
    }
    const mat = Array.isArray(m.material) ? m.material[0] : m.material;
    m.userData.part = !(n && h / n > 0.5) ? 'body' : STYLE.test(`${m.name} ${mat?.name || ''}`) ? 'hair' : 'face';
  });
}

// the rest pose, measured once: the head's pivot and the shapes round it (face, hair, the chest's depth), in the
// character's own frame (+Z forward, +Y up) relative to that pivot. Grafts and accessories are fitted from these.
const _p = new THREE.Vector3();
const _hp = new THREE.Vector3(), _ha = new THREE.Vector3(), _hd = new THREE.Vector3(), _hq = new THREE.Quaternion(), _hr = new THREE.Quaternion(), _hw = new THREE.Quaternion(), _hm = new THREE.Matrix4();
// How far out from the middle a hand must hang to clear the hips: only for a body made with a hip size (it has the
// bones for it) or put together in the creator, 0 for all others. Measured on the model at rest, arms straight out, just
// below the hip joint, with everything worn there, and for a made one down to where the fingers end (pouches, holsters).
function hipRoom(vrm, made) {
  if (!made && !vrm.scene.getObjectByName('J_Sec_L_Butt1')) return 0;
  const y = vrm.humanoid.getRawBoneNode('leftUpperLeg').getWorldPosition(_p).y - 0.03;
  let w = 0;
  vrm.scene.traverse((m) => {
    if (!m.isSkinnedMesh) return;
    const P = m.geometry.attributes.position;
    for (let i = 0; i < P.count; i++) if (P.getY(i) - y < 0.04 && y - P.getY(i) < (made ? 0.1 : 0.04) && Math.abs(P.getX(i)) < 0.3) w = Math.max(w, Math.abs(P.getX(i)));
  });
  return made ? Math.min(w, 0.235) + 0.045 : Math.min(w, 0.21) + 0.03;
}
// and how far forward it must be to clear the chest of a woman made in the creator, whatever is worn there: the clips' arms swing
// close in front. In the chest's own frame: { y, z: with the hand's own thickness, f: which way is forward }, null for all others
function chestRoom(vrm, made) {
  const bust = made && vrm.scene.getObjectByName('J_Sec_L_Bust2'), chest = vrm.humanoid.getNormalizedBoneNode('upperChest');
  if (!bust || !chest) return null;
  const c = bust.getWorldPosition(new THREE.Vector3()), l = chest.worldToLocal(c.clone()), f = Math.sign(l.z) || 1, o = bust.getWorldPosition(new THREE.Vector3());
  let z = 0;
  vrm.scene.traverse((m) => {
    if (!m.isSkinnedMesh || m.userData.part !== 'body') return;
    const P = m.geometry.attributes.position;
    for (let i = 0; i < P.count; i++) if (Math.abs(P.getY(i) - o.y) < 0.05 && Math.abs(P.getX(i)) < 0.12) z = Math.max(z, Math.abs(P.getZ(i)));
  });
  return z ? { y: l.y, z: Math.abs(l.z) + z - Math.abs(o.z) + 0.045, f } : null;
}
function measureRest(vrm) {
  const raw = (n) => vrm.humanoid.getRawBoneNode(n);
  vrm.scene.updateMatrixWorld(true);
  const head = raw('head'), chest = raw('upperChest') || raw('chest') || raw('spine');
  const headM = head.matrixWorld.clone(), hp = new THREE.Vector3().setFromMatrixPosition(headM);
  const chestM = chest.matrixWorld.clone(), cp = new THREE.Vector3().setFromMatrixPosition(chestM);
  const pts = { face: [], hair: [], body: [] };
  vrm.scene.traverse((m) => {
    if (!m.isSkinnedMesh || m.userData.ink || !pts[m.userData.part]) return;
    const g = m.geometry, idx = g.index, n = g.attributes.position.count, list = pts[m.userData.part];
    const used = new Uint8Array(n);
    if (idx) for (let k = 0; k < idx.count; k++) used[idx.getX(k)] = 1; else used.fill(1);
    const step = m.userData.part === 'body' ? 3 : 1;
    for (let i = 0; i < n; i += step) if (used[i]) { m.getVertexPosition(i, _p).applyMatrix4(m.matrixWorld); list.push(_p.x, _p.y, _p.z); }
  });
  const box = (a, o) => { const b = new THREE.Box3(); for (let i = 0; i < a.length; i += 3) b.expandByPoint(_p.set(a[i] - o.x, a[i + 1] - o.y, a[i + 2] - o.z)); return b; };
  const face = box(pts.face, hp), hair = box(pts.hair, hp);
  const eyeB = raw('leftEye');
  let eyeY = eyeB ? new THREE.Vector3().setFromMatrixPosition(eyeB.matrixWorld).y - hp.y : NaN;
  if (!(eyeY > face.min.y && eyeY < face.max.y)) eyeY = face.min.y + (face.max.y - face.min.y) * 0.42;
  // the face at eye height: how wide, how far forward
  let halfW = 0, frontZ = -Infinity;
  const F = pts.face;
  for (let i = 0; i < F.length; i += 3) if (Math.abs(F[i + 1] - hp.y - eyeY) < 0.015) { halfW = Math.max(halfW, Math.abs(F[i] - hp.x)); frontZ = Math.max(frontZ, F[i + 2] - hp.z); }
  if (!halfW) { halfW = (face.max.x - face.min.x) / 2; frontZ = face.max.z; }
  // the top of the head under the hair (long hair's sides and tails left out)
  let hairTop = face.max.y;
  const H = pts.hair;
  for (let i = 0; i < H.length; i += 3) if (Math.abs(H[i] - hp.x) < halfW * 0.7 && H[i + 1] - hp.y > hairTop) hairTop = H[i + 1] - hp.y;
  // the chest's depth and the shoulders' height, for a backpack
  let back = Infinity, front = -Infinity;
  const B = pts.body;
  for (let i = 0; i < B.length; i += 3) if (Math.abs(B[i + 1] - cp.y) < 0.05 && Math.abs(B[i] - cp.x) < 0.08) { back = Math.min(back, B[i + 2] - cp.z); front = Math.max(front, B[i + 2] - cp.z); }
  if (!isFinite(back)) { back = -0.1; front = 0.1; }
  const sh = raw('leftUpperArm');
  const shoulderY = sh ? new THREE.Vector3().setFromMatrixPosition(sh.matrixWorld).y - cp.y : 0.1;
  // the hips with whatever is worn over them: half their width, and how far they go forward and back of the hip bone
  // (the 85th in a hundred, so a flared skirt or a coat's hem does not hold a sword a foot off the body)
  const hb = new THREE.Vector3().setFromMatrixPosition(raw('hips').matrixWorld), hx = [], hf = [], hk = [];
  for (let i = 0; i < B.length; i += 3) {
    const x = B[i] - hb.x, y = B[i + 1] - hb.y, z = B[i + 2] - hb.z;
    if (y < -0.02 || y > 0.07 || Math.abs(x) > 0.3) continue;
    if (Math.abs(z) < 0.05) hx.push(Math.abs(x));
    if (Math.abs(x) < 0.08) (z > 0 ? hf : hk).push(Math.abs(z));
  }
  const most = (a, d, lo, hi) => (a.length < 6 ? d : THREE.MathUtils.clamp(a.sort((p, q) => p - q)[Math.floor(a.length * 0.85)], lo, hi));
  const hip = { w: most(hx, 0.15, 0.1, 0.2), front: most(hf, 0.1, 0.06, 0.16), back: most(hk, 0.1, 0.06, 0.17) };
  const size = ((face.max.x - face.min.x) + (face.max.y - face.min.y)) / 2 || 0.2;
  return { hip, headM, hp, chestM, cp, face, hair, eyeY, halfW, frontZ, hairTop, back, front, shoulderY, size };
}

// a VRM ready to show: turned to face +Z, merged per material and part, inked, its parts tagged and its rest measured
// The hair's springs only collide with what the model's author gave them, which for a VRoid is the head, neck,
// chest and arms, set inside the clothes: a braid or long hair sinks into the coat on the back, the skirt and the
// legs. This adds capsules up the back (hips, spine, chest) and down each thigh and shin, for the hair's joints
// only, sized from the model's own body and clothes at rest: on the torso from what's behind its middle line,
// where long hair falls (so the hair rests on the coat, not in it), on the legs from all round.
const BACK_CHAIN = ['hips', 'spine', 'chest', 'upperChest', 'neck'];
const LEG_SEGS = [ // [owner bone, from, to]
  ['leftUpperLeg', 'leftUpperLeg', 'leftLowerLeg'], ['rightUpperLeg', 'rightUpperLeg', 'rightLowerLeg'],
  ['leftLowerLeg', 'leftLowerLeg', 'leftFoot'], ['rightLowerLeg', 'rightLowerLeg', 'rightFoot'],
  ['leftUpperArm', 'leftUpperArm', 'leftLowerArm'], ['rightUpperArm', 'rightUpperArm', 'rightLowerArm'], // (a long braid swings against the sleeves)
];
const HAIR_TUCKED = 0.05; // (this far inside the body's shape at rest, hair was meant to be there)
const HAIR_MARGIN = 0.015; // (a strand is thicker than its joint's own collision sphere)
function bodyColliders(vrm) {
  const sbm = vrm.springBoneManager, H = vrm.humanoid;
  if (!sbm) return;
  const raw = (b) => H.getRawBoneNode(b);
  const head = raw('head');
  if (!head) return;
  // the segments: [owner, from, to, back only]
  const segs = [];
  if (raw('leftUpperLeg') && raw('rightUpperLeg')) segs.push(['hips', 'leftUpperLeg', 'rightUpperLeg', true]);
  const chain = BACK_CHAIN.filter((b) => raw(b));
  for (let i = 0; i + 1 < chain.length; i++) segs.push([chain[i], chain[i], chain[i + 1], true]);
  for (const s of LEG_SEGS) if (s.every((b) => raw(b))) segs.push([...s, false]);
  // each raw bone → the humanoid bone it hangs from (skirt and coat bones → the hips, the spine or a thigh)
  const human = new Set();
  for (const n of Object.values(H.rawHumanBones || {})) if (n?.node) human.add(n.node);
  const ownerOf = (bone) => { for (let o = bone; o; o = o.parent) if (human.has(o)) return o; return null; };
  const owners = new Map(segs.map(([o]) => [raw(o), []]));
  const v = new THREE.Vector3();
  vrm.scene.updateMatrixWorld(true);
  vrm.scene.traverse((m) => {
    if (!m.isSkinnedMesh || m.userData.part !== 'body') return;
    const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight, n = si.count;
    const step = Math.max(1, Math.round(n / 8000));
    for (let i = 0; i < n; i += step) {
      let best = -1, bw = 0;
      for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; best = si.getComponent(i, k); } }
      const list = owners.get(ownerOf(m.skeleton.bones[best]));
      if (!list) continue;
      m.getVertexPosition(i, v);
      list.push(v.clone().applyMatrix4(m.matrixWorld));
    }
  });
  const group = { colliders: [], name: 'body (added)' }, at = new Map();
  const A = new THREE.Vector3(), B = new THREE.Vector3(), AB = new THREE.Vector3(), q = new THREE.Vector3(), c = new THREE.Vector3();
  for (const [o, a, b, back] of segs) {
    const bone = raw(o);
    raw(a).getWorldPosition(A); raw(b).getWorldPosition(B); AB.subVectors(B, A);
    const L2 = AB.lengthSq() || 1, d = [];
    for (const p of owners.get(bone)) {
      const t = q.subVectors(p, A).dot(AB) / L2;
      if (t < 0 || t > 1) continue;
      c.copy(A).addScaledVector(AB, t);
      // (the model faces +z: its back is -z, its middle line x = the axis's)
      if (back && (p.z > c.z || Math.abs(p.x - c.x) > 0.07)) continue;
      d.push(c.distanceTo(p));
    }
    if (d.length < 12) continue;
    d.sort((x, y) => x - y);
    const radius = Math.min(0.26, Math.max(0.035, d[Math.floor(d.length * (back ? 0.92 : 0.8))] + HAIR_MARGIN));
    const inv = bone.matrixWorld.clone().invert();
    const shape = new VRMSpringBoneColliderShapeCapsule({ radius, offset: A.clone().applyMatrix4(inv), tail: B.clone().applyMatrix4(inv) });
    const col = new VRMSpringBoneCollider(shape);
    col.name = `bodyCollider_${o}`;
    bone.add(col);
    group.colliders.push(col);
    at.set(col, { line: new THREE.Line3(A.clone(), B.clone()), radius });
  }
  if (!group.colliders.length) return;
  const underHead = (bone) => { for (let o = bone; o; o = o.parent) if (o === head) return true; return false; };
  const hairJoints = [...sbm.joints].filter((j) => underHead(j.bone));
  // (a lock modelled deep inside these, such as a bob tucked into a hood, belongs there: none of it is pushed out)
  const bones = new Set(hairJoints.map((j) => j.bone)), rootOf = (b) => { while (bones.has(b.parent)) b = b.parent; return b; }, tucked = new Set();
  for (const j of hairJoints) {
    j.bone.getWorldPosition(v);
    if (group.colliders.some((k) => !/Arm/.test(k.name) && at.get(k).line.closestPointToPoint(v, true, q).distanceTo(v) < at.get(k).radius - HAIR_TUCKED)) tucked.add(rootOf(j.bone));
  }
  for (const j of hairJoints) if (!tucked.has(rootOf(j.bone))) j.colliderGroups = [...(j.colliderGroups || []), group];
  hairThickness(vrm, hairJoints);
}

// A joint collides as a sphere round its bone, but a braid is far thicker than the radius VRoid gives it (a few cm):
// the strand itself sank into the coat while its bone stayed out. Each joint below the neck (long hair, not the
// fringe round the face) takes the thickness of the hair it carries, measured from the mesh at rest.
function hairThickness(vrm, joints) {
  const neck = vrm.humanoid.getRawBoneNode('neck');
  if (!neck) return;
  const neckY = neck.getWorldPosition(new THREE.Vector3()).y;
  const byBone = new Map();
  for (const j of joints) {
    const child = j.child || j.bone.children.find((o) => o.isBone);
    const A = j.bone.getWorldPosition(new THREE.Vector3());
    if (!child || A.y > neckY) continue;
    byBone.set(j.bone, { j, A, B: child.getWorldPosition(new THREE.Vector3()), d: [] });
  }
  if (!byBone.size) return;
  const v = new THREE.Vector3(), q = new THREE.Vector3(), AB = new THREE.Vector3();
  vrm.scene.traverse((m) => {
    if (!m.isSkinnedMesh || m.userData.part !== 'hair') return;
    const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight, n = si.count;
    const step = Math.max(1, Math.round(n / 8000));
    for (let i = 0; i < n; i += step) {
      let best = -1, bw = 0;
      for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; best = si.getComponent(i, k); } }
      const e = byBone.get(m.skeleton.bones[best]);
      if (!e) continue;
      m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld);
      AB.subVectors(e.B, e.A);
      const t = Math.max(0, Math.min(1, q.subVectors(v, e.A).dot(AB) / (AB.lengthSq() || 1)));
      e.d.push(q.copy(e.A).addScaledVector(AB, t).distanceTo(v));
    }
  });
  for (const { j, d } of byBone.values()) {
    if (d.length < 8) continue;
    d.sort((x, y) => x - y);
    j.settings.hitRadius = Math.max(j.settings.hitRadius, Math.min(0.07, d[Math.floor(d.length * 0.75)]));
  }
}

// file: under public/characters, or the outfit of a character made in the creator (built here, or kept from last time)
export async function loadModel(file, onProgress) {
  const loader = new GLTFLoader();
  loader.register((p) => new VRMLoaderPlugin(p));
  const gltf = file.recipe ? await loader.parseAsync(await (await import('../../creator/forge.js')).forge(file.recipe, { keep: file.keep }), '') : await loader.loadAsync(BASE + file, (e) => onProgress?.(e.total ? e.loaded / e.total : 0));
  const vrm = gltf.userData.vrm;
  await breathe();
  VRMUtils.removeUnnecessaryVertices(gltf.scene);
  await breathe();
  VRMUtils.combineSkeletons?.(gltf.scene);
  VRMUtils.rotateVRM0(vrm);             // VRM 0.x faces -Z; face +Z like everything else
  vrm.scene.traverse((o) => { if (o.isMesh) { o.castShadow = [].concat(o.material).some((m) => !/_(EYE|FACE)\b/.test(m?.name || '')); o.frustumCulled = false; } }); // (eyes, brows and mouth lie in the head's own shadow)
  vrm.scene.updateMatrixWorld(true);
  tagParts(vrm);
  await breathe();
  // one draw per material, not one per piece (a VRoid head of hair is ~100 pieces of one material on one
  // skeleton); the face keeps its own meshes for the expressions
  try { mergeByMaterial(vrm.scene, true); } catch (e) { console.warn('vrm merge failed', e); }
  try { inkOutline(vrm, true); } catch (e) { console.warn('vrm outline failed', e); }
  vrm.scene.updateMatrixWorld(true);
  await breathe();
  try { vrm.rest = measureRest(vrm); } catch (e) { console.warn('vrm measure failed', e); }
  await breathe();
  try { bodyColliders(vrm); } catch (e) { console.warn('vrm body colliders failed', e); }
  await fitTextures(vrm.scene);
  return vrm;
}

// ---- looks: what the wardrobe saves per character ----
// look = { outfit, cloth, hair, eyes, skin, height, build, hairFrom, acc: { head, face, ears, back }, accCol }
// outfit is one of the character's own outfit ids, or 'otherCharacter/outfitId' to borrow one (your head on that
// outfit); hairFrom is another character's id to wear their hair.
export function resolveOutfit(def, key) {
  if (key && key.includes('/')) {
    const [cid, oid] = key.split('/');
    const od = CHARACTERS.find((c) => c.id === cid);
    const o = od?.outfits.find((x) => x.id === oid);
    if (o && od !== def) return { outfit: o, from: od };
  }
  return { outfit: def.outfits.find((o) => o.id === key) || def.outfits[0], from: null };
}
export function lookKey(def, look = {}) {
  const { outfit, from } = resolveOutfit(def, look.outfit);
  const hair = look.hairFrom && look.hairFrom !== def.id && CHARACTERS.some((c) => c.id === look.hairFrom) ? look.hairFrom : '';
  return `${def.id}:${from ? from.id + '/' : ''}${outfit.id}:${hair}`;
}

// clip name -> [file, root mode]: 'loop' strips all drift, 'xz' keeps the vertical motion (jumps, landings)
const CLIPS = {
  idle: ['idle', 'loop'], run: ['run', 'loop'], sprint: ['sprint', 'loop'], jump: ['jump', 'xz'], fall: ['fall', 'loop'],
  land: ['land', 'xz'], climb_up: ['climb_up', 'loop'], climb_down: ['climb_down', 'loop'], wallrun: ['wallrun', 'loop'],
  wall_start: ['wall_start', 'curve'],
};
const ONCE = new Set(['jump', 'land', 'wall_start']);

// The clips ship baked (scripts/build-vrm-clips.mjs): rotations already re-expressed relative to the Mixamo rest
// pose and keyed by VRM humanoid bone, so only the per-model part of the retarget happens here.
export const BASE = '/characters/';
let packPromise = null;
export const loadVrmPack = () => (packPromise ||= Promise.all([
  fetch(`${BASE}anims/vrm.json`).then((r) => { if (!r.ok) throw new Error(`vrm.json ${r.status}`); return r.json(); }),
  fetch(`${BASE}anims/vrm.bin`).then((r) => { if (!r.ok) throw new Error(`vrm.bin ${r.status}`); return r.arrayBuffer(); }),
]).then(([meta, bin]) => ({ meta, bin })).catch((e) => { packPromise = null; throw e; }));

const _v = new THREE.Vector3(), _gm = new THREE.Matrix4(), _sm = new THREE.Matrix4();

export function retarget(pack, vrm, name, mode, file = name) {
  let curve = null;
  const src = pack.meta.clips[file];
  const tracks = [];
  const vrmHips = vrm.humanoid.getNormalizedBoneNode('hips').getWorldPosition(_v).y - vrm.scene.getWorldPosition(new THREE.Vector3()).y;
  const scale = Math.abs(vrmHips) / src.hips;
  const v0 = vrm.meta?.metaVersion === '0';
  for (const track of src.tracks) {
    const { bone, prop } = track;
    const node = vrm.humanoid.getNormalizedBoneNode(bone);
    if (!node) continue;
    const n = track.n, times = new Float32Array(pack.bin, track.t, n).slice();
    if (prop === 'quaternion') {
      const vals = new Float32Array(pack.bin, track.v, n * 4).slice();
      if (v0) for (let i = 0; i < vals.length; i += 4) { vals[i] = -vals[i]; vals[i + 2] = -vals[i + 2]; }
      tracks.push(new THREE.QuaternionKeyframeTrack(`${node.name}.${prop}`, times, vals));
    } else if (bone === 'hips' && prop === 'position') {
      const raw = new Float32Array(pack.bin, track.v, n * 3), vals = new Float32Array(raw.length);
      for (let i = 0; i < vals.length; i++) vals[i] = (v0 && i % 3 !== 1 ? -raw[i] : raw[i]) * scale;
      // root motion: the controller owns translation. Remove the clip's drift so it plays in place
      const x0 = vals[0], y0 = vals[1], z0 = vals[2];
      const dx = vals[(n - 1) * 3] - x0, dy = vals[(n - 1) * 3 + 1] - y0, dz = vals[(n - 1) * 3 + 2] - z0;
      // 'curve': keep the clip's rise and forward travel as data (the controller moves the body along it) and play
      // the clip itself fully in place
      if (mode === 'curve') {
        curve = { times: Array.from(times), rise: [], fwd: [] };
        for (let k = 0; k < n; k++) { curve.rise.push(vals[k * 3 + 1] - y0); curve.fwd.push(Math.hypot(vals[k * 3] - x0, vals[k * 3 + 2] - z0)); }
      }
      for (let k = 0; k < n; k++) {
        const f = n > 1 ? k / (n - 1) : 0;
        if (mode === 'curve') { vals[k * 3] = x0; vals[k * 3 + 1] = y0; vals[k * 3 + 2] = z0; continue; }
        if (mode === 'xz') { vals[k * 3] = x0; vals[k * 3 + 2] = z0; }
        else { vals[k * 3] -= dx * f; vals[k * 3 + 2] -= dz * f; }
        if (mode === 'loop') vals[k * 3 + 1] -= dy * f;
      }
      tracks.push(new THREE.VectorKeyframeTrack(`${node.name}.${prop}`, times, vals));
    }
  }
  const clip = new THREE.AnimationClip(name, src.dur, tracks);
  if (curve) clip.rootCurve = curve;
  return clip;
}

// mirror a clip left <-> right on the normalized humanoid (the wall run clip has the wall on one side only)
function mirrorClip(clip, vrm, name) {
  const H = vrm.humanoid, byNode = {};
  for (const b of Object.keys(H.humanBones)) { const n = H.getNormalizedBoneNode(b); if (n) byNode[n.name] = b; }
  const swap = (b) => (b.startsWith('left') ? 'right' + b.slice(4) : b.startsWith('right') ? 'left' + b.slice(5) : b);
  const tracks = [];
  for (const t of clip.tracks) {
    const [node, prop] = t.name.split('.');
    const b = byNode[node];
    const m = b && H.getNormalizedBoneNode(swap(b));
    if (!m) continue;
    const vals = Float32Array.from(t.values);
    if (prop === 'quaternion') for (let i = 0; i < vals.length; i += 4) { vals[i + 1] = -vals[i + 1]; vals[i + 2] = -vals[i + 2]; }
    else if (prop === 'position') for (let i = 0; i < vals.length; i += 3) vals[i] = -vals[i];
    tracks.push(new t.constructor(`${m.name}.${prop}`, t.times, vals));
  }
  return new THREE.AnimationClip(name, clip.duration, tracks);
}

// THE INK LINE. VRoid exports often ship with MToon's own outline switched off (width 0), which left the player
// as the one thing in the street without the cel outline every pedestrian has. So each skinned mesh gets a twin
// that shares its geometry, skeleton and morphs: a back-face shell pushed out along the skinned normals, so many
// pixels wide whatever the distance. The eyes, brows, lashes and mouth get none (they're decals on the face).
// The player's line (own) is the colour of what it goes round, darkened: brown round brown hair, navy round navy cloth,
// and nearly black after dark, when an unlit colour would glow. His garments and hair are double-sided and cut out of
// their pictures, so the shell is cut out the same way. The crowd's is one dark line for the whole figure, one draw.
const NO_INK = /EYE|Eyeline|Eyelash|Brow|Mouth|FaceEye/i;
const INK_OF = new WeakMap(), _ic = new THREE.Color(); // a material -> its line's
function inkMaterial(col, src = null) {
  const m = new THREE.MeshBasicMaterial({ color: col, side: THREE.BackSide });
  m.name = 'vrm-ink';
  const px = src ? 1.9 : 1.2;
  if (src) { m.map = src.map; m.alphaTest = src.alphaTest || 0; m.userData.tint = new THREE.Vector4(); INK_OF.set(src, m); }
  m.onBeforeCompile = (sh) => {
    // (px: pixels on a 1080-line screen; never thicker than a finger, and the crowd's is gone by 40 m)
    sh.vertexShader = sh.vertexShader.replace('#include <skinning_vertex>', `#include <skinning_vertex>
      {
        float dI = length((modelViewMatrix * vec4(transformed, 1.0)).xyz);
        float nl = length(objectNormal);
        float wI = ${px.toFixed(2)} * dI / (540.0 * projectionMatrix[1][1])${src ? '' : ' * (1.0 - smoothstep(24.0, 40.0, dI))'};
        if (nl > 1e-4) transformed += objectNormal / nl * clamp(wI, 0.0006, 0.012);
      }`);
    if (!src) return;
    sh.uniforms.uInkK = INK_K; sh.uniforms.uInkTint = { value: m.userData.tint };
    // (cut where the part itself is, thin strings and all: onePerson.js)
    sh.fragmentShader = `uniform float uInkK;\nuniform vec4 uInkTint;\n${CUT_OUT}` + sh.fragmentShader.replace('#include <alphatest_fragment>', `
      #if defined( USE_ALPHATEST ) && defined( USE_MAP )
        if (cutOut(diffuseColor.a, alphaTest, vMapUv, vec2(textureSize(map, 0))) < 0.5) discard;
      #endif
      diffuseColor.rgb = min(mix(diffuseColor.rgb, uInkTint.rgb, uInkTint.w), vec3(0.7)) * uInkK * vec3(0.95, 0.85, 1.0) + vec3(0.004, 0.003, 0.006);`);
  };
  m.customProgramCacheKey = () => (src ? 'vrm-ink-own' : 'vrm-ink');
  return m;
}
export function inkOutline(vrm, own = false) {
  const meshes = [];
  vrm.scene.traverse((o) => { if (o.isSkinnedMesh && !o.userData.ink) meshes.push(o); });
  const cache = new Map();
  const ink = (src) => {
    if (own) {
      if (!src || src.isOutline || NO_INK.test(src.name || '') || src.transparent) return null;
      return INK_OF.get(src) || inkMaterial(src.color ? src.color.clone() : new THREE.Color(1, 1, 1), src);
    }
    // single-sided, opaque surfaces only: a shell round a double-sided or cut-out card (hair strands, lace) shows as a solid dark sheet
    if (!src || src.isOutline || NO_INK.test(src.name || '') || src.transparent || src.alphaTest > 0 || src.side !== THREE.FrontSide) return null;
    const c = src.outlineColorFactor ? src.outlineColorFactor.clone() : new THREE.Color(0x2a1a22);
    // a very dark, slightly warm line (the model's own colour if it names one)
    c.lerp(new THREE.Color(0x0c080b), 0.7); // (unlit, so kept very dark: it mustn't glow round the figure at night)
    const key = c.getHexString();
    if (!cache.has(key)) cache.set(key, inkMaterial(c));
    return cache.get(key);
  };
  const hidden = new THREE.MeshBasicMaterial({ visible: false });
  for (const o of meshes) {
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const out = mats.map((m) => ink(m) || hidden);
    if (out.every((m) => m === hidden)) continue;
    const l = new THREE.SkinnedMesh(o.geometry, Array.isArray(o.material) ? out : out[0]);
    l.name = `${o.name}_ink`;
    l.userData.ink = true;
    l.userData.part = o.userData.part;
    l.bind(o.skeleton, o.bindMatrix);
    l.bindMode = o.bindMode;
    l.position.copy(o.position); l.quaternion.copy(o.quaternion); l.scale.copy(o.scale);
    if (o.morphTargetInfluences) { l.morphTargetInfluences = o.morphTargetInfluences; l.morphTargetDictionary = o.morphTargetDictionary; }
    l.castShadow = false; l.receiveShadow = false; l.frustumCulled = false;
    l.renderOrder = o.renderOrder;
    o.parent.add(l);
  }
}

export class VrmChar {
  // def: a CHARACTERS entry; outfit: one of its outfits (default: the first)
  // only: just these clips and no weapons (the creator's preview)
  static async load(def, outfit, onProgress, only = null) {
    outfit = outfit || def.outfits[0];
    const packP = loadVrmPack();
    const vrm = await loadModel(outfit.recipe ? outfit : outfit.file, onProgress);
    const pack = await packP;
    const c = new VrmChar(def, vrm);
    c.outfit = outfit;
    let t0 = performance.now();
    for (const [name, [file, mode]] of Object.entries(CLIPS)) {
      if (only && !only.includes(name)) continue;
      c.addClip(name, retarget(pack, vrm, name, mode, file));
      if (performance.now() - t0 > 12) { await breathe(); t0 = performance.now(); }
    }
    if (!only) c.addClip('wallrun_m', mirrorClip(c.actions.wallrun.getClip(), vrm, 'wallrun_m'));
    await breathe();
    // hands, measured on the rest pose: finger grips and where a handle sits in the fist
    const nb = (b) => vrm.humanoid.getNormalizedBoneNode(b);
    c.hands = { left: new Hand(nb, vrm.scene, 'left'), right: new Hand(nb, vrm.scene, 'right') };
    // the anime katana pack, retargeted onto this body (needs the rest pose, so before anything plays)
    if (!only) try {
      const kat = await retargetKatanaVrm(vrm);
      if (kat) { c.katana = kat; for (const clip of kat.clips) c.addClip(clip.name, clip); }
      if (kat?.walk) { c.addClip('walk', kat.walk); c.walkSpeed = kat.walk.speed; }
    } catch (e) { console.warn('katana retarget failed', e); }
    c.play('idle', { fade: 0 });
    c.mixer.update(0);
    return c;
  }

  // a character as the wardrobe left it: its outfit (or one borrowed, with this character's own head on it), hair
  // (its own or another's), colours, height and build, and accessories
  static async loadLook(def, look = {}, onProgress) {
    const { outfit, from } = resolveOutfit(def, look.outfit);
    const hairDef = look.hairFrom && look.hairFrom !== def.id ? CHARACTERS.find((c) => c.id === look.hairFrom) : null;
    const hairOnBody = hairDef && from && hairDef.id === from.id;     // the borrowed outfit's own hair
    const [c, head, hair] = await Promise.all([
      VrmChar.load(def, outfit, onProgress),
      from ? loadModel(def.outfits[0].file) : null,
      hairDef && !hairOnBody ? loadModel(hairDef.outfits[0].file) : null,
    ]);
    const hide = new Set();
    if (head) { c.addGraft(head, new Set(hair || hairOnBody ? ['face'] : ['face', 'hair'])); hide.add('face'); if (!hairOnBody) hide.add('hair'); }
    if (hair) { c.addGraft(hair, new Set(['hair'])); hide.add('hair'); }
    c.hideParts(hide);
    c.applyLook(look);
    return c;
  }

  constructor(def, vrm) {
    this.def = def;
    this.vrm = vrm;
    this.root = new THREE.Group();
    this.root.add(vrm.scene);
    this.mixer = new THREE.AnimationMixer(vrm.scene);
    this.actions = {};
    this.current = null; this.currentName = '';
    const box = new THREE.Box3().setFromObject(vrm.scene);
    this.height = box.max.y - box.min.y;
    this.baseHeight = this.height;
    this.grafts = [];
    this.acc = null;
    // the hair and cloth springs work relative to this, not to the model's own root (VRoid's export setting, which
    // cancels every move the character makes, so a braid hangs stiff while you run). It goes along with the body
    // at nearly its speed, so the hair feels a little of each start, stop, jump and turn. The flow on a run is a
    // wind against the body's own (smoothed) velocity, added to each joint's gravity: it turns with you, so a
    // swing of the mouse mid-run doesn't sling the hair round the way it was streaming.
    this.spring = { center: new THREE.Object3D(), last: null, flow: SPRING_FLOW, wind: SPRING_WIND,
      vel: new THREE.Vector3(), joints: [], soft: [] };
    this.springCentre(vrm);
    this.wide = hipRoom(vrm, !!def.made);
    this.fore = chestRoom(vrm, !!def.made && !def.male);
    this.pet = def.made ? DronePet.of(vrm, this.root) : null;
  }

  // hand vrm's spring joints to this character's trailing centre (the joint moves its tails into the new space)
  springCentre(vrm) {
    const m = vrm.springBoneManager;
    if (!m) return;
    this.spring.center.updateMatrixWorld(true);
    const bones = new Set([...m.joints].map((x) => x.bone));
    for (const j of [...m.joints]) {
      j.center = this.spring.center;
      j.g0 = { dir: j.settings.gravityDir.clone(), power: j.settings.gravityPower }; // (its own gravity, before the wind)
      let depth = 0; // (how far down its chain: the swim wave travels down it)
      for (let o = j.bone.parent; o && bones.has(o); o = o.parent) depth++;
      j.depth = depth;
      // (each chain is a little out of step with the next, by where it grows, so a head of hair ripples and does not swing as one board)
      let top = j.bone; while (top.parent && bones.has(top.parent)) top = top.parent;
      j.lag = Math.atan2(top.position.x, top.position.z) * 1.3;
      // (which side of the head it grows on, out from the middle: there the head stands between it and the wind)
      j.side = /hair/i.test(j.bone.name) ? new THREE.Vector3(top.position.x, 0, top.position.z).normalize().applyQuaternion(top.parent.getWorldQuaternion(new THREE.Quaternion()).premultiply(this.root.getWorldQuaternion(new THREE.Quaternion()).invert())) : null;
      j.own = { stiff: j.settings.stiffness, drag: j.settings.dragForce };
      j.body = /Bust|Butt/i.test(j.bone.name);
      if (j.body) { // (these move by a spring of their own: chars/softBody.js)
        m.deleteJoint(j);
        this.spring.soft.push(new SoftBone(j.bone, j.child ? j.child.position : j._initialLocalChildPosition, softTune(j.bone.name, j.settings.stiffness)));
      }
      this.spring.joints.push(j);
    }
    if (this.def.made) this.hangSides(vrm);
  }

  // which chains of hair hang beside the neck, down past the shoulder, and on which side of it each was made to lie (+1 before, -1 behind)
  hangSides(vrm) {
    const arm = vrm.humanoid.getRawBoneNode('leftUpperArm'), J = this.spring.joints.filter((j) => /hair/i.test(j.bone.name)); if (!arm) return;
    this.root.updateMatrixWorld(true);
    const at = (o) => this.root.worldToLocal(o.getWorldPosition(new THREE.Vector3())), a = at(arm), by = new Map(J.map((j) => [j.bone, j]));
    for (const j of J) {
      if (j.depth < 3 || J.some((q) => q.bone.parent === j.bone)) continue; // (from the last of each chain)
      const tip = at(j.child || j.bone); if (Math.abs(tip.x) < 0.05 || tip.y > a.y + 0.10) continue;
      const home = tip.z > a.z + 0.02 ? 1 : -1, hang = { side: home, home, calm: 0, top: null };
      for (let q = j; q; q = by.get(q.bone.parent)) hang.top = q;
      if (home < 0 && Math.abs(at(hang.top.bone).x) < 0.09) continue; // (loose hair down the back lies there by itself)
      for (let q = j; q; q = by.get(q.bone.parent)) q.hang = hang;
    }
  }

  // move the spring centre after the body (before the springs are stepped)
  trailSprings(dt) {
    const S = this.spring, C = S.center;
    this.root.updateWorldMatrix(true, false);
    const p = _sp.setFromMatrixPosition(this.root.matrixWorld);
    _sq.setFromRotationMatrix(this.root.matrixWorld);
    if (!S.last) { C.position.copy(p); C.quaternion.copy(_sq); S.last = p.clone(); }
    else {
      const move = _sd.subVectors(p, S.last);
      // a jump of metres in one frame is a teleport (a respawn, a swap, the street's floating origin): the centre
      // goes all the way with it, so the hair doesn't whip
      const tp = move.lengthSq() > 4;
      C.position.addScaledVector(move, tp ? 1 : 1 - S.flow);
      if (!tp && dt > 0) S.vel.lerp(_sw.set(move.x / dt, 0, move.z / dt), 1 - Math.exp(-SPRING_VEL_EASE * Math.min(dt, 0.05)));
      // turns: the hair goes all the way round with the body, so the mouse never whips it. The centre has fallen metres
      // behind on a run, so it is carried round the body too: turned where it stood, it swung the hair by as many metres
      _sr.subVectors(C.position, p).applyQuaternion(_st.copy(C.quaternion).invert());
      C.quaternion.copy(_sq); C.position.copy(p).add(_sr.applyQuaternion(_sq));
      S.last.copy(p);
    }
    C.updateMatrixWorld(true);
    // the wind: each joint's own gravity, plus a push against the body's speed (capped at a sprint's), plus a wave
    // that runs from the roots to the tips, side to side across the way you're going: the hair swims, like a fish
    // through water, more the faster you go (and only a breath of it standing)
    // (breeze: air that moves by itself, m/s, for somebody standing in it: the same as running the other way)
    // (felt against the body, and slow to come round: a turn is not a gust from the side)
    _sb.copy(S.vel); if (S.breeze) _sb.sub(S.breeze);
    _sb.applyQuaternion(_st.copy(_sq).invert());
    if (S.felt) S.felt.lerp(_sb, 1 - Math.exp(-WIND_EASE * Math.min(dt, 0.05))); else S.felt = _sb.clone();
    const V = _sb.copy(S.felt).applyQuaternion(_sq);
    const sp = V.length(), k = S.wind * (1 - Math.exp(-sp / SPRING_WIND_EASE)) / (sp || 1); // (a breeze already leans it well over; a sprint no more than it can bear)
    S.t = (S.t || 0) + Math.min(dt, 0.05) * SWIM_HZ * 2 * Math.PI * (0.7 + 0.6 * Math.min(1, sp / 6));
    const swim = SWIM_AMP * THREE.MathUtils.smoothstep(sp, 0.1, 3.5);
    if (sp > 0.3) _sr.set(V.z, 0, -V.x).multiplyScalar(1 / sp); // (across the way you're going)
    else _sr.set(1, 0, 0).applyQuaternion(C.quaternion);
    // VRM steps a spring once a drawn frame, so on a fast screen hair would hang and on a slow one fly: as if it were 60 a second
    const f = Math.min(3, Math.max(0.2, dt * 60));
    for (const j of S.joints) {
      if (j.body) continue; // (hair and cloth stream in the wind of a run; the chest and hips only follow the body)
      const g = j.g0;
      _sw.copy(V).multiplyScalar(-k);
      if (j.side) { const n = _sd.copy(j.side).applyQuaternion(_sq), into = _sw.dot(n); if (into < 0) _sw.addScaledVector(n, -into * 0.85); } // (it goes round the head, not through the neck)
      _sw.addScaledVector(g.dir, g.power);
      const grow = swim * (0.55 + 0.32 * j.depth), ph = S.t - j.depth * SWIM_PHASE - j.lag;
      _sw.addScaledVector(_sr, grow * (Math.sin(ph) + 0.25 * Math.sin(ph * 2.3 + j.lag)));
      _sw.y += grow * 0.45 * Math.sin(ph + 1.2) + k * sp * 0.12; // (up and over as well as from side to side, and lifted a little)
      if (j.hang) {
        const h = j.hang, wz = -k * S.felt.z, z = _sw.dot(_sd.set(0, 0, 1).applyQuaternion(_sq)); // (+z: the way the body faces)
        if (j === h.top) {
          if (Math.abs(wz) > HANG_OVER) { h.side = Math.sign(wz); h.calm = 0; }
          else if (Math.abs(wz) < HANG_OVER / 2 && (h.calm += dt) > 6) h.side = h.home; // (the run is over: back to where it was made to lie, once)
        }
        _sw.addScaledVector(_sd, h.side * Math.max(h.side * (wz + (z - wz) * HANG_SWIM), h.side === h.home ? HANG_KEEP : HANG_KEEP * 2.2) - z);
      }
      const len = _sw.length();
      j.settings.gravityPower = len * f;
      j.settings.stiffness = j.own.stiff * f;
      j.settings.dragForce = 1 - Math.pow(1 - j.own.drag, f);
      if (len > 1e-6) j.settings.gravityDir.copy(_sw).multiplyScalar(1 / len);
    }
  }

  addClip(name, clip) {
    const a = this.mixer.clipAction(clip);
    if (ONCE.has(name)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
    this.actions[name] = a;
  }

  // crossfade to a clip; restart replays a one-shot from `time`
  play(name, { fade = 0.2, speed = 1, time = 0, restart = false } = {}) {
    const a = this.actions[name];
    if (!a) return;
    if (this.current === a && !restart) { a.timeScale = speed; return; }
    a.reset(); a.time = time; a.timeScale = speed; a.setEffectiveWeight(1); a.play();
    if (this.current && this.current !== a) this.current.crossFadeTo(a, fade, false);
    else if (fade > 0 && this.current !== a) a.fadeIn(fade);
    this.current = a; this.currentName = name;
  }
  // drive the playing clip by time (sword moves follow a time-warp curve)
  scrub(t) { const a = this.current; if (!a) return; a.timeScale = 0; a.paused = false; a.time = t; }
  done() { const a = this.current; return !a || (a.loop === THREE.LoopOnce && a.time >= a.getClip().duration - 1e-3); }

  update(dt) {
    this.trailSprings(dt);
    this.mixer.update(dt);
    if (this.wide) this.clearHips();
    this.onPose?.(dt);                // overrides on the normalized bones (sword grip) before they reach the mesh
    this.overlay?.();                 // and what is laid over those for a moment (a hand on a ledge: ledgePose.js)
    this.vrm.update(dt);              // humanoid -> raw bones, spring-bone hair and cloth, expressions
    for (const b of this.spring.soft) b.update(dt, this.spring.center); // (from the ribs outward: a chain's first bone comes first)
    this.pet?.update(dt, { speed: this.spring.vel.length(), calm: !/^(idle|walk|run|sprint)$/.test(this.currentName) });
    if (this.grafts.length) this.syncGrafts(dt);
  }

  // the clips are made for narrow hips: an arm that would hang inside wider ones is swung out just enough to clear them
  clearHips() {
    const H = this.vrm.humanoid, hips = H.getNormalizedBoneNode('hips');
    hips.updateWorldMatrix(true, false);
    for (const side of ['left', 'right']) {
      _hq.setFromRotationMatrix(_hm.copy(hips.matrixWorld));
      const arm = H.getNormalizedBoneNode(side + 'UpperArm'), hand = H.getNormalizedBoneNode(side + 'Hand'), k = (this.armOut ||= {})[side] ||= { was: new THREE.Quaternion(), put: null };
      if (k.put && arm.quaternion.equals(k.put)) arm.quaternion.copy(k.was); // (the mixer leaves a bone alone while its clip holds still)
      k.was.copy(arm.quaternion);
      hips.worldToLocal(hand.getWorldPosition(_hp)); hips.worldToLocal(arm.getWorldPosition(_ha));
      const s = Math.sign(_ha.x), near = THREE.MathUtils.smoothstep(0.26 - _hp.y, 0, 0.14) * THREE.MathUtils.smoothstep(0.24 - Math.abs(_hp.z), 0, 0.1), short = this.wide - s * _hp.x;
      if (near > 0 && short > 0) {
        _hd.set(0, 0, 1).applyQuaternion(_hq); // (turned about the way the hips face)
        _hr.setFromAxisAngle(_hd, s * near * Math.min(0.5, short / Math.max(0.2, _ha.distanceTo(_hp))));
        arm.parent.getWorldQuaternion(_hw);
        arm.quaternion.premultiply(_hw).premultiply(_hr).premultiply(_hw.invert());
      }
      if (this.fore) this.clearChest(side, arm);
      (k.put ||= new THREE.Quaternion()).copy(arm.quaternion);
    }
  }

  // and one that would pass through the chest goes round in front of it
  clearChest(side, arm) {
    const H = this.vrm.humanoid, chest = H.getNormalizedBoneNode('upperChest'), hand = H.getNormalizedBoneNode(side + 'MiddleProximal') || H.getNormalizedBoneNode(side + 'Hand'), { y, z, f } = this.fore, ss = THREE.MathUtils.smoothstep;
    chest.updateWorldMatrix(true, false);
    chest.worldToLocal(hand.getWorldPosition(_hp)); chest.worldToLocal(arm.getWorldPosition(_ha));
    const near = ss(0.22 - Math.abs(_hp.x), 0, 0.08) * ss(0.19 - Math.abs(_hp.y - y), 0, 0.09) * ss(f * _hp.z, 0, 0.05), short = z - f * _hp.z;
    if (near <= 0 || short <= 0) return;
    _hd.copy(_hp).sub(_ha); const far = Math.max(0.15, Math.hypot(_hd.x, _hd.y));
    _hd.cross(_ha.set(0, 0, f)).normalize().applyQuaternion(_hq.setFromRotationMatrix(_hm.copy(chest.matrixWorld)));
    _hr.setFromAxisAngle(_hd, near * Math.min(0.6, short / far));
    arm.parent.getWorldQuaternion(_hw);
    arm.quaternion.premultiply(_hw).premultiply(_hr).premultiply(_hw.invert());
  }

  // Compile its shaders and upload its textures before it's first drawn, so it doesn't freeze the frame that shows it
  // (a phone takes the better part of a second). Call before it's added to the scene. target: the render target the
  // game draws the scene into (its colour space and tone mapping are part of each shader), null for the screen.
  async warm(renderer, scene, camera, target = null) {
    if (!renderer?.compileAsync) return;
    const vis = this.root.visible;
    this.root.visible = true;
    const culled = [];
    this.root.traverse((o) => { if (o.isMesh && o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
    const prev = renderer.getRenderTarget();
    try {
      // (the shaders are made in the call itself, for the target set now; the wait is for the driver to finish them)
      renderer.setRenderTarget(target);
      let done = renderer.compileAsync(this.root, camera, scene);
      renderer.setRenderTarget(prev);
      await done;
      // the shadow shaders: three makes them the first time a shadow is drawn, and waits for them there. Depth
      // materials set up the way its shadow pass sets up its own compile to the very same programs, here in the
      // background (into a render target, as a shadow map is). They're kept until the character goes, so the
      // programs stay alive until the real shadow pass takes them up.
      if (renderer.shadowMap.enabled) {
        const own = [];
        this.warmMats ||= [];
        this.root.traverse((o) => {
          if (!o.isMesh || !o.castShadow || o.customDepthMaterial) return;
          own.push([o, o.material]);
          const depth = (m) => {
            const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
            for (const k of ['visible', 'wireframe', 'alphaMap', 'alphaTest', 'map', 'displacementMap', 'displacementScale', 'displacementBias']) d[k] = m[k];
            d.side = m.shadowSide != null ? m.shadowSide : SHADOW_SIDE[m.side];
            this.warmMats.push(d);
            return d;
          };
          o.material = Array.isArray(o.material) ? o.material.map(depth) : depth(o.material);
        });
        renderer.setRenderTarget(target || (WARM.rt ||= new THREE.WebGLRenderTarget(1, 1)));
        try { done = renderer.compileAsync(this.root, camera, scene); } finally {
          renderer.setRenderTarget(prev);
          for (const [o, m] of own) o.material = m;
        }
        await done;
      }
    } catch (e) { renderer.setRenderTarget(prev); console.warn('character warm-up failed', e); }
    for (const o of culled) o.frustumCulled = true;
    this.root.visible = vis;
    const seen = new Set();
    this.root.traverse((o) => {
      if (!o.isMesh) return;
      for (const m of [].concat(o.material)) {
        for (const k in m) if (m[k]?.isTexture) seen.add(m[k]);
        for (const k in m.uniforms || {}) if (m.uniforms[k]?.value?.isTexture) seen.add(m.uniforms[k].value);
      }
    });
    let t0 = performance.now();
    for (const t of seen) {
      renderer.initTexture(t);
      if (performance.now() - t0 > 6) { await new Promise((r) => setTimeout(r, 0)); t0 = performance.now(); } // (a few a frame)
    }
  }

  // ---- grafts: another model's head parts riding this body's head ----
  // The donor stays in its rest pose; a holder carries it so its head pivot sits on this head's pivot (scaled to this
  // face's size) and turns with it. Its own spring bones still swing its hair, against this body's colliders.
  addGraft(vrm, show) {
    const R = this.vrm.rest, D = vrm.rest;
    if (!R || !D) return;
    const s = R.size / D.size;
    vrm.scene.traverse((o) => { if (o.isMesh && o.userData.part) o.visible = show.has(o.userData.part); });
    const G = new THREE.Group();
    G.matrixAutoUpdate = false;
    G.add(vrm.scene);
    this.root.add(G);
    const A = new THREE.Matrix4().makeTranslation(R.hp.x, R.hp.y, R.hp.z)
      .multiply(new THREE.Matrix4().makeScale(s, s, s)).multiply(new THREE.Matrix4().makeTranslation(-D.hp.x, -D.hp.y, -D.hp.z));
    const K = R.headM.clone().invert().multiply(A);
    const own = this.vrm.springBoneManager;
    if (vrm.springBoneManager && own) for (const j of vrm.springBoneManager.joints) j.colliderGroups = own.colliderGroups;
    this.springCentre(vrm);
    this.grafts.push({ vrm, G, K, s, show, fresh: true });
  }
  hideParts(parts) {
    this.vrm.scene.traverse((o) => { if (o.isMesh && o.userData.part) o.visible = !parts.has(o.userData.part); });
  }
  syncGrafts(dt) {
    const head = (this.headRaw ||= this.vrm.humanoid.getRawBoneNode('head'));
    head.updateWorldMatrix(true, false);
    _gm.copy(this.root.matrixWorld).invert().multiply(head.matrixWorld);
    const em = this.vrm.expressionManager;
    for (const g of this.grafts) {
      g.G.matrix.multiplyMatrices(_gm, g.K); g.G.matrixWorldNeedsUpdate = true;
      g.G.updateMatrixWorld(true);
      const gem = g.vrm.expressionManager;
      if (em && gem && g.show.has('face')) for (const e of em.expressions) if (gem.getExpression(e.expressionName)) gem.setValue(e.expressionName, em.getValue(e.expressionName) || 0);
      g.vrm.update(g.fresh ? 0 : dt);
      if (g.fresh) { g.vrm.springBoneManager?.reset(); g.fresh = false; }
    }
  }
  // the head that shows: its face and hair boxes (round the head pivot) and its fit, whichever model they come from
  headFit() {
    const R = this.vrm.rest;
    const fit = { face: R.face, hair: R.hair, eyeY: R.eyeY, halfW: R.halfW, frontZ: R.frontZ, hairTop: R.hairTop };
    for (const g of this.grafts) {
      const D = g.vrm.rest, s = g.s;
      if (g.show.has('face')) Object.assign(fit, { face: D.face.clone().applyMatrix4(_sm.makeScale(s, s, s)), eyeY: D.eyeY * s, halfW: D.halfW * s, frontZ: D.frontZ * s });
      if (g.show.has('hair')) Object.assign(fit, { hair: D.hair.clone().applyMatrix4(_sm.makeScale(s, s, s)), hairTop: D.hairTop * s });
    }
    return fit;
  }

  // ---- the rest of a look: colours, height and build, accessories ----
  // which colour rows mean anything for what's shown (models not exported from VRoid don't name their materials)
  colourable() {
    const k = new Set();
    for (const v of [this.vrm, ...this.grafts.map((g) => g.vrm)]) v.scene.traverse((o) => {
      if (!o.isMesh || o.userData.ink || !o.visible) return;
      for (const m of [].concat(o.material)) if (m?.isShaderMaterial) for (const kind in KINDS) if (KINDS[kind](m, o)) k.add(kind);
    });
    return k;
  }
  applyLook(look = {}) {
    for (const v of [this.vrm, ...this.grafts.map((g) => g.vrm)]) applyColours(v, look);
    this.setShape(look.height || this.def.height || 1, look.build || this.def.build || 1);
    this.setAccessories(look.acc || {}, look.accCol || null);
  }
  // height scales the whole figure; build widens the chest and shoulders (the chest grows, the neck and shoulders
  // shrink back by as much, so the head and arms keep their size: uniform scales, so nothing shears as it moves)
  setShape(height = 1, build = 1) {
    this.vrm.scene.scale.setScalar(height);
    this.height = this.baseHeight * height;
    const raw = (n) => this.vrm.humanoid.getRawBoneNode(n);
    const chest = raw('chest') || raw('spine');
    if (!chest) return;
    chest.scale.setScalar(build);
    const inv = 1 / build;
    raw('neck')?.scale.setScalar(inv);
    for (const side of ['left', 'right']) (raw(side + 'Shoulder') || raw(side + 'UpperArm'))?.scale.setScalar(inv);
  }
  setAccessories(acc = {}, col = null) {
    const sig = JSON.stringify([acc, col]);
    if (this.acc?.sig === sig) return;
    this.acc?.dispose();
    this.acc = null;
    if (!this.vrm.rest || !Object.values(acc).some(Boolean)) return;
    const raw = (n) => this.vrm.humanoid.getRawBoneNode(n);
    const R = this.vrm.rest;
    // anchors on the head and chest whose axes are the character's own (+Z forward, +Y up), at each bone's pivot
    const anchor = (bone, M, p) => {
      const a = new THREE.Group();
      a.matrixAutoUpdate = false;
      a.matrix.copy(M).invert().multiply(_sm.makeTranslation(p.x, p.y, p.z)); a.matrixWorldNeedsUpdate = true;
      bone.add(a);
      return a;
    };
    const head = anchor(raw('head'), R.headM, R.hp);
    const chest = anchor(raw('upperChest') || raw('chest') || raw('spine'), R.chestM, R.cp);
    const built = buildAccessories(acc, col, { head: this.headFit(), chest: R });
    for (const o of built.head) head.add(o);
    for (const o of built.chest) chest.add(o);
    this.acc = { sig, dispose: () => { for (const a of [head, chest]) { a.removeFromParent(); a.traverse((o) => { o.geometry?.dispose(); }); } built.dispose(); } };
  }

  dispose() {
    this.root.removeFromParent();
    this.acc?.dispose();
    for (const m of this.warmMats || []) m.dispose();
    for (const g of this.grafts) VRMUtils.deepDispose(g.vrm.scene);
    VRMUtils.deepDispose(this.vrm.scene);
  }
}
