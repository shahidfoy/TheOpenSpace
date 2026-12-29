import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';
import { CK } from './charLight.js';

// THE CROWD'S VRoid MODELS, and what each one looks like from a distance.
//
// The nearest few pedestrians, and the street crews, are drawn with these VRoid characters whole (npcVrm.js); everyone
// else is a lighter figure of the same character, drawn by the dozen (BakedCrowd, below). So that nobody changes as they cross that line, a person's
// model is picked when their look is made (fitLook, called at the end of streetPeople's makeLook), and the model's
// cut decides the distant figure's: sex, hairstyle, top, bottom, socks and boots, height. Hats, bags, scarves,
// glasses, face masks, prints, trims and other extras the models don't wear are left off; a dress or bodysuit is
// one colour. Colours need no matching: up close the
// model's clothes, hair and skin are recoloured to the look's own (npcRecolor).
//
// Files and licences: public/characters/CREDITS.txt. arch: how likely the model is for each style of pedestrian
// (streetPeople's ARCH), 0 or missing = never. h: the model's own height in metres (measured), so the far figure
// can be sized to what the near one will be.
// robe: true keeps the long dark robe this model wore in the street while cut-outs were drawn as whole sheets (npcVrm.js);
// take it away and passers-by wear the outfit as its maker drew it, like the playable character does.

export const CROWD = [
  // the playable characters, in their street-plausible outfits
  { key: 'rachael:goth', file: 'rachael.vrm', h: 1.65, fem: true, robe: true, arch: { street: 2, y2k: 4, casual: 1, smart: 1 },
    shape: { hair: 'long', top: 'shirt', bottom: 'skirt', thighHigh: true, boots: true } },
  { key: 'remi:hoodie', file: 'outfits/remi_hoodie.vrm', h: 1.78, fem: true, arch: { street: 4, casual: 4, y2k: 2 },
    shape: { hair: 'bob', top: 'hoodie', bottom: 'trousers', closed: true } },
  { key: 'remi:dress', file: 'outfits/remi_dress.vrm', h: 1.79, fem: true, arch: { smart: 4, office: 2, casual: 2 },
    shape: { hair: 'bob', top: 'shirt', bottom: 'longSkirt', boots: true, dress: true } },
  { key: 'remi:rider', file: 'outfits/remi_rider.vrm', h: 1.78, fem: true, arch: { y2k: 0.5, street: 0.3 }, // (a rider's leathers: one now and then)
    shape: { hair: 'bob', top: 'jacket', bottom: 'trousers', boots: true, suit: true, closed: true } },
  { key: 'emo:hoodie', file: 'emo.vrm', h: 1.81, fem: false, arch: { street: 3, casual: 3, y2k: 2 }, cleanFace: true, // (without his face paint: a passer-by, not Kuro)
    shape: { hair: 'messy', top: 'hoodie', bottom: 'trousers', closed: true } },
  { key: 'ao:stylish', file: 'ao.vrm', h: 1.55, fem: true, arch: { y2k: 3, street: 2, casual: 2 },
    shape: { hair: 'bob', top: 'hoodie', bottom: 'skirt', thighHigh: true, boots: true, closed: true } },
  { key: 'ao:gal', file: 'outfits/ao_gal.vrm', h: 1.55, fem: true, arch: { y2k: 4, street: 2 },
    shape: { hair: 'bob', top: 'hoodie', bottom: 'skirt', thighHigh: true, boots: true, closed: true } },
  { key: 'clara:street', file: 'clara.vrm', h: 1.61, fem: true, robe: true, arch: { y2k: 3, street: 2 },
    shape: { hair: 'long', top: 'shirt', bottom: 'skirt', thighHigh: true, boots: true, dress: true } },
  { key: 'm9:tech', file: 'm9.vrm', h: 1.81, fem: true, arch: { street: 3, y2k: 3, casual: 1 },
    shape: { hair: 'short', top: 'crop', bottom: 'trousers' } },
  { key: 'akane:hoodie', file: 'akane.vrm', h: 1.66, fem: true, arch: { street: 3, y2k: 2, casual: 2 }, // (h without the ears)
    shape: { hair: 'twin', top: 'jacket', bottom: 'shorts', boots: true } },
  { key: 'himari:everyday', file: 'himari.vrm', h: 1.67, fem: true, arch: { casual: 4, street: 2 },
    shape: { hair: 'bob', top: 'hoodie', bottom: 'shorts', thighHigh: true, closed: true } },
  { key: 'nemesia:pajamas', file: 'nemesia.vrm', h: 1.19, fem: true, arch: { casual: 2, street: 1 },
    shape: { hair: 'long', top: 'hoodie', bottom: 'trousers', closed: true } },
  { key: 'tsunoko:coat', file: 'tsunoko.vrm', h: 1.45, fem: true, arch: { school: 2, casual: 2, smart: 2 }, // (h without the horns)
    shape: { hair: 'long', top: 'coat', bottom: 'skirt' } },
  { key: 'jiangshi:maid', file: 'jiangshi.vrm', h: 1.37, fem: true, arch: { y2k: 2 }, // (a maid-café promoter)
    shape: { hair: 'long', top: 'shirt', bottom: 'skirt', boots: true, dress: true } },
  { key: 'tbb:uniform', file: 'tbb.vrm', h: 2.03, fem: false, arch: { school: 3, office: 3, smart: 2 },
    shape: { hair: 'short', top: 'shirt', bottom: 'trousers' } },
  { key: 'actor5:coat', file: 'actor5.vrm', h: 1.79, fem: false, arch: { y2k: 2, smart: 1 },
    shape: { hair: 'side', top: 'jacket', bottom: 'trousers', boots: true } },
  { key: 'actor3:butler', file: 'actor3.vrm', h: 1.91, fem: false, arch: { smart: 4, office: 3 },
    shape: { hair: 'short', top: 'blazer', bottom: 'trousers' } },
  // the crowd's own (public/characters/crowd/)
  { key: 'crowd:kalgang', file: 'crowd/kalgang.vrm', h: 1.77, fem: false, arch: { street: 4, casual: 3, y2k: 1 },
    shape: { hair: 'messy', top: 'hoodie', bottom: 'shorts', closed: true } },
  { key: 'crowd:blue', file: 'crowd/blue.vrm', h: 1.86, fem: false, arch: { street: 4, casual: 3, y2k: 2 },
    shape: { hair: 'side', top: 'hoodie', bottom: 'trousers', closed: true } },
  { key: 'crowd:yesterday', file: 'crowd/yesterday.vrm', h: 1.64, fem: false, arch: { office: 5, smart: 4, casual: 1 },
    shape: { hair: 'side', top: 'blazer', bottom: 'trousers' } },
  { key: 'crowd:distil', file: 'crowd/distil.vrm', h: 1.79, fem: false, arch: { street: 3, casual: 2, y2k: 2 },
    shape: { hair: 'short', top: 'track', bottom: 'trousers', closed: true } },
  { key: 'crowd:haku', file: 'crowd/haku.vrm', h: 1.77, fem: false, arch: { y2k: 4, street: 2 },
    shape: { hair: 'wolf', top: 'tee', bottom: 'shorts', thighHigh: true, boots: true } },
  { key: 'crowd:clara', file: 'crowd/clara.vrm', h: 1.68, fem: true, arch: { street: 3, casual: 3, y2k: 2 },
    shape: { hair: 'bob', top: 'hoodie', bottom: 'shorts', closed: true } },
  { key: 'crowd:sofia', file: 'crowd/sofia.vrm', h: 1.31, fem: true, arch: { y2k: 3, casual: 2, smart: 1 },
    shape: { hair: 'twin', top: 'shirt', bottom: 'skirt', dress: true } },
  { key: 'crowd:shamu', file: 'crowd/shamu.vrm', h: 1.75, fem: true, arch: { casual: 4, street: 3 },
    shape: { hair: 'bob', top: 'jacket', bottom: 'trousers', closed: true } },
  { key: 'crowd:yumewatari', file: 'crowd/yumewatari.vrm', h: 1.54, fem: true, arch: { school: 4, casual: 3, smart: 2 },
    shape: { hair: 'long', top: 'jacket', bottom: 'skirt', thighHigh: true } },
  { key: 'crowd:misa', file: 'crowd/misa.vrm', h: 1.57, fem: true, arch: { school: 4, office: 2, smart: 2 },
    shape: { hair: 'long', top: 'blazer', bottom: 'skirt', thighHigh: true } },
  { key: 'crowd:school', file: 'crowd/school.vrm', h: 2.27, fem: true, arch: { school: 4, casual: 2, office: 1 },
    shape: { hair: 'bob', top: 'shirt', bottom: 'skirt' } },
];

// the height a model is drawn at: its own, brought into a believable street range (a 2.27 m model is scaled down,
// a 1.31 m one up), then the look's small personal variation on top
const HEIGHT = [1.52, 1.84];
export const drawnHeight = (e) => Math.min(HEIGHT[1], Math.max(HEIGHT[0], e.h || 1.7));

// the model for a look: by its style (arch), a stable pick from its signature
export function pickModel(L, pool = CROWD) {
  const ws = pool.map((e) => e.arch?.[L.arch] || 0);
  let tot = ws.reduce((a, b) => a + b, 0);
  if (!tot) { ws.fill(1); tot = ws.length; }
  let h = 0; for (const ch of String(L.sig || L.arch + Math.random())) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  let r = (h % 1000) / 1000 * tot;
  for (let i = 0; i < pool.length; i++) { r -= ws[i]; if (r <= 0) return pool[i]; }
  return pool[pool.length - 1];
}

// make the distant look match the model it will be up close
export function fitLook(L, e = pickModel(L)) {
  const S = e.shape;
  L._vrm = e;
  L.fem = e.fem;
  L.hair = S.hair; L.top = S.top; L.bottom = S.bottom;
  L.thighHigh = !!S.thighHigh; L.boots = !!S.boots;
  L.hat = null; L.headAcc = null; L.bag = null; L.scarf = false; L.glasses = false; L.faceMask = null;
  L.tie = false; L.belt = false; L.phones = false; L.neckPhones = false; L.chain = false; L.strap = false;
  L.old = false;
  // what the models can't show: prints, contrast trims; and what they show as one piece
  L.printC = null; L.trim = null;
  if (S.closed) L.shirt = L.jacket.clone();               // zipped up: no shirt showing at the front
  if (S.dress) L.skirt = (L.top === 'tee' || L.top === 'shirt' ? L.shirt : L.jacket).clone(); // a one-piece dress
  if (S.suit) L.legs = L.jacket.clone();                  // a one-piece bodysuit
  // the far figure stands as tall as the near one will (the instanced person is ~1.69 m at size 1)
  L.size = drawnHeight(e) / 1.69 * (0.97 + Math.random() * 0.06);
  L.build = (e.fem ? 0.9 : 0.98) + Math.random() * 0.12;
  return L;
}

// ---------------------------------------------------------------- everyone past the nearest few
// A SQUARE FULL OF PEOPLE costs one skeleton, one clip mixer and one draw a person if each is a figure of its own: thirty
// was all the street could carry. Here a model's walk, its waiting, texting, chatting and the rest are played through
// once when it arrives and every pose written into a small picture (one row a pose, three texels a bone); after that a
// person is a place, a pose number and six colours, and everybody who is the same model is one draw however many they
// are. The shape is the distant figure's (npcVrm.js buildLite), with a simpler cut of it for those further off.
//
// [name, poses, what the person is doing (npcVrm.js pose), seconds a loop (0: paced by their stride)]
const SWAY = (k, n) => Math.sin((k / n) * Math.PI * 2);
const UP = { armR: 0.32, elbowR: 2.2 }; // (an umbrella's handle in front of the shoulder)
const CLIPS = [
  ['walk', 32, () => ({ gait: 1 })],
  ['walkText', 32, () => ({ gait: 0.9, armR: 0.7, elbowR: 1.6, armL: 0.55, elbowL: 1.45, look2: 0.4 })],
  ['walkUp', 32, () => ({ gait: 1, ...UP })],
  ['run', 24, () => ({ gait: 3 })],
  ['idle', 24, () => ({}), 0],
  ['up', 16, () => ({ ...UP })],
  ['text', 16, (k, n) => ({ armR: 0.7, elbowR: 1.6 + 0.04 * SWAY(k, n), armL: 0.55, elbowL: 1.45, look2: 0.42 })],
  ['call', 16, (k, n) => ({ armR: 0.3, elbowR: 2.65, look2: 0.05 * SWAY(k, n), turn: 0.22 * SWAY(k, n) })],
  ['chat', 24, (k, n) => { const g = Math.max(0, SWAY(k * 2, n)) * (k < n * 0.7 ? 1 : 0.2); return { armR: 0.3 + 0.75 * g, elbowR: 0.6 + 0.9 * g, look2: 0.07 * SWAY(k * 3, n), turn: 0.12 * SWAY(k, n) }; }],
  ['film', 8, (k, n) => ({ film: 1, turn: 0.05 * SWAY(k, n) })],
  ['sit', 12, (k, n) => ({ sit: 1, look2: 0.12 + 0.08 * SWAY(k, n), turn: 0.3 * SWAY(k, n) })],
  ['cheer', 10, (k, n) => { const b = SWAY(k, n); return { armR: 2.75 + 0.2 * b, armL: 2.75 - 0.2 * b, elbowR: 0.3 + 0.2 * b, elbowL: 0.3 + 0.2 * b, look2: -0.15 }; }],
  ['cower', 2, () => ({ cower: 1 })],
  ['point', 2, () => ({ armR: 1.5, elbowR: 0.05, look2: -0.05 })],
];
const LOOP = { idle: 0, up: 5, text: 5, call: 6, chat: 5, film: 4, sit: 7, cheer: 0.63, cower: 1, point: 1 }; // (idle: as long as the clip itself)
const FAR_TRIS = 1500, NEAR_TRIS = 4200;
const OUT_B = 150, FADE_B = 25; // m: how far off anyone is drawn, and over how many they thin out
const _bm = new THREE.Matrix4(), _bi = new THREE.Matrix4(), _bv = new THREE.Vector3(), _bq = new THREE.Quaternion(), _be = new THREE.Euler(), _bs = new THREE.Vector3(), _fr = new THREE.Frustum(), _sp = new THREE.Sphere();

const VERT_DECL = /* glsl */ `
attribute vec4 skinIndex; attribute vec4 skinWeight;
attribute float aPart; attribute float aGain;
attribute vec4 iA; attribute vec4 iB; attribute vec4 iC; // (hair, top, bottom, shoes) (extras, skin, pose, next pose) (how far to the next, fade, seed, how near)
uniform highp sampler2D uPose;
mat4 bcBone(int row, float b) {
  int c = int(b + 0.5) * 3;
  vec4 x = texelFetch(uPose, ivec2(c, row), 0), y = texelFetch(uPose, ivec2(c + 1, row), 0), z = texelFetch(uPose, ivec2(c + 2, row), 0);
  return mat4(x.x, y.x, z.x, 0.0, x.y, y.y, z.y, 0.0, x.z, y.z, z.z, 0.0, x.w, y.w, z.w, 1.0);
}
mat4 bcSkin(int row) {
  mat4 m = bcBone(row, skinIndex.x) * skinWeight.x;
  if (skinWeight.y > 0.0) m += bcBone(row, skinIndex.y) * skinWeight.y;
  if (skinWeight.z > 0.0) m += bcBone(row, skinIndex.z) * skinWeight.z;
  if (skinWeight.w > 0.0) m += bcBone(row, skinIndex.w) * skinWeight.w;
  return m;
}
`;
const SKIN = 'mat4 bcM = bcSkin(int(iB.z + 0.5));\nif (iC.x > 0.01) bcM = bcM * (1.0 - iC.x) + bcSkin(int(iB.w + 0.5)) * iC.x;\n';
// one toon material for them all: the near figures' recolour part by part, the same least light and white balance, and
// the ink line as a dark edge where the body turns away
function bakedMaterial(map, pose, FLOOR, WB) {
  const m = new THREE.MeshToonMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide });
  m.name = 'npc_baked';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uPose: { value: pose }, uFloor: FLOOR, uWB: WB, uCkFar: CK.uCkFar, uCkOn: CK.uCkOn, uCkKey: CK.uCkKey, uCkShade: CK.uCkShade, uCkSkin: CK.uCkSkin, uCkSun: CK.uCkSun, uCkForm: CK.uCkForm });
    sh.vertexShader = VERT_DECL + `flat varying vec4 vTint; varying float vPart; varying float vGain; flat varying vec3 vWho;
vec3 bcCol(float f) { vec3 c = vec3(mod(f, 256.0), mod(floor(f / 256.0), 256.0), floor(f / 65536.0)) / 255.0; return c * c; }
` + sh.vertexShader
      .replace('#include <beginnormal_vertex>', SKIN + 'vec3 objectNormal = normalize(mat3(bcM) * normal);')
      .replace('#include <begin_vertex>', `vec3 transformed = (bcM * vec4(position, 1.0)).xyz;
int bcP = int(aPart + 0.5);
vTint = vec4(bcCol(bcP == 1 ? iA.x : bcP == 2 ? iA.y : bcP == 3 ? iA.z : bcP == 4 ? iA.w : bcP == 5 ? iB.x : iB.y), bcP >= 1 && bcP <= 5 ? 1.0 : 0.0);
vPart = aPart; vGain = aGain; vWho = vec3(iC.y, iC.w, iC.z);`);
    sh.fragmentShader = `uniform float uFloor, uCkOn, uCkSun, uCkForm; uniform vec3 uWB, uCkFar, uCkKey, uCkShade, uCkSkin;
flat varying vec4 vTint; varying float vPart; varying float vGain; flat varying vec3 vWho;
` + sh.fragmentShader
      .replace('void main() {', `void main() {
  if (vWho.x < 0.99 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= vWho.x) discard;`)
      .replace('#include <map_fragment>', '#include <map_fragment>\nif (vPart > 5.5) diffuseColor.rgb *= vTint.rgb;')
      .replace('#include <tonemapping_fragment>', `
        vec3 bcA = diffuseColor.rgb, bcN = normalize(normal), bcV = normalize(vViewPosition);
        gl_FragColor.rgb = max(gl_FragColor.rgb * uWB, bcA * uCkFar);
        if (uCkOn > 0.0) {
          // the near figures' own light (charLight.js), in short: lit from the front left, shade in its own hue
          float nk = dot(bcN, normalize(vec3(-0.497, 0.5, 0.709)));
          float sun = clamp(dot(reflectedLight.directDiffuse, vec3(0.333)) / max(dot(bcA, vec3(0.333)), 0.01) * 0.9, 0.0, 1.0) * uCkSun;
          float t = max(smoothstep(0.3, 0.7, sun), (vPart > 5.5 ? smoothstep(0.12, 0.34, nk) : smoothstep(0.4, 0.53, nk)) * uCkForm);
          vec3 own = bcA * mix(vPart > 5.5 ? uCkSkin : uCkShade, uCkKey, t);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, own * mix(0.74, 0.86, vWho.y), uCkOn);
        }
        if (vTint.a > 0.5) {
          float lum = min(dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114)) * vGain, 0.95);
          gl_FragColor.rgb = min(vTint.rgb * (0.12 * uFloor + lum * 1.15) + max(vec3(0.0), vec3(lum - 0.85)) * 0.6, vec3(0.92));
        }
        gl_FragColor.rgb *= mix(1.0, smoothstep(0.08, 0.34, abs(dot(bcN, bcV))) * 0.72 + 0.28, 0.35 + 0.55 * vWho.y);
        #include <tonemapping_fragment>`);
  };
  m.customProgramCacheKey = () => 'npc-baked';
  return m;
}
// the same poses for the shadow
function bakedDepth(map, pose) {
  const m = new THREE.MeshDepthMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uPose = { value: pose };
    sh.vertexShader = VERT_DECL + sh.vertexShader.replace('#include <begin_vertex>', SKIN + 'vec3 transformed = (bcM * vec4(position, 1.0)).xyz;');
  };
  m.customProgramCacheKey = () => 'npc-baked-depth';
  return m;
}
const enc = (c) => { const q = (v) => Math.round(Math.sqrt(Math.min(1, Math.max(0, v))) * 255); return q(c.r) + q(c.g) * 256 + q(c.b) * 65536; };

export class BakedCrowd {
  // skinRef: the models' own skin; FLOOR, WB: the crowd's light (npcVrm.js)
  constructor(view, group, { FLOOR, WB, skinRef }) {
    Object.assign(this, { view, group, FLOOR, WB, skinRef });
    this.models = new Map(); // crowd entry -> what draws it
    this.enabled = true;
    this.stats = { figures: 0, ms: 0 };
    // the dark under everybody's feet, sun or no sun: without it a crowd floats
    const g = new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2);
    this.feet = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vP; void main() { float d = 1.0 - dot(vP, vP); gl_FragColor = vec4(0.035, 0.03, 0.09, 0.62 * d * d); }' }), 320);
    this.feet.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.feet.frustumCulled = false; this.feet.count = 0; this.feet.visible = false; this.feet.name = 'crowd-feet';
    group.add(this.feet);
  }
  foot(p, k, yaw) {
    const m = this.feet;
    if (m.count >= 320) return;
    const e = m.instanceMatrix.array, o = m.count++ * 16, a = 0.33 * k, b = 0.44 * k, c = Math.cos(yaw), s = Math.sin(yaw);
    e[o] = c * a; e[o + 1] = 0; e[o + 2] = s * a; e[o + 3] = 0; e[o + 4] = 0; e[o + 5] = 1; e[o + 6] = 0; e[o + 7] = 0; e[o + 8] = -s * b; e[o + 9] = 0; e[o + 10] = c * b; e[o + 11] = 0; e[o + 12] = p.x; e[o + 13] = p.y + 0.035; e[o + 14] = p.z; e[o + 15] = 1;
  }
  // every pose of a model written down. A few milliseconds at a time
  async bake(entry, tpl, Figure) {
    const fig = new Figure(tpl), root = fig.root, n = CLIPS.reduce((s, c) => s + c[1], 0);
    let mesh = null;
    root.traverse((o) => { if (o.name === 'npc_lite') mesh = o; });
    if (!mesh) return null;
    const bones = mesh.skeleton.bones, inv = mesh.skeleton.boneInverses, W = bones.length * 3;
    const px = new Uint16Array(W * n * 4), H = THREE.DataUtils.toHalfFloat, hands = new Float32Array(n * 6), rows = {};
    const left = fig.byName.leftHand?.rawN, right = fig.handN;
    let row = 0, t0 = performance.now();
    for (const [name, count, at] of CLIPS) {
      rows[name] = { o: row, n: count };
      fig.k = 1; fig.last = null; fig.speed = null; fig.run = 0; fig.running = false;
      const s = { pos: { x: 0, y: 0, z: 0 }, yaw: 0, scale: 1, gait: 0 };
      Object.assign(s, at(0, count));
      Object.assign(fig.w, { sit: s.sit ? 1 : 0, cower: s.cower ? 1 : 0, armR: s.armR != null || s.film || s.cower ? 1 : 0, armL: s.armL != null || s.film || s.cower ? 1 : 0 });
      fig.pose(s, 0.001); if (s.gait > 2) { fig.run = 1; fig.running = true; }
      const idle = fig.act.idle, dur = idle.getClip().duration;
      for (let k = 0; k < count; k++, row++) {
        if (k) for (const q of ['armR', 'elbowR', 'armL', 'elbowL', 'look2', 'turn']) delete s[q];
        Object.assign(s, at(k, count));
        fig.phi = k / count - 1e-4; if (s.gait > 2) fig.run = 1; fig.last = null;
        idle.time = (name === 'idle' ? k / count : ((k / count) * 0.5 + 0.1)) * dur;
        fig.pose(s, 1e-5);
        root.updateMatrixWorld(true); _bi.copy(root.matrixWorld).invert();
        for (let b = 0; b < bones.length; b++) {
          const e = _bm.multiplyMatrices(_bi, bones[b].matrixWorld).multiply(inv[b]).multiply(mesh.bindMatrix).elements, o = (row * W + b * 3) * 4;
          for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) px[o + r * 4 + c] = H(e[c * 4 + r]);
        }
        for (const [q, o] of [[right, 0], [left, 3]]) if (q) { _bv.setFromMatrixPosition(q.matrixWorld).applyMatrix4(_bi); hands.set([_bv.x, _bv.y, _bv.z], row * 6 + o); }
        if (performance.now() - t0 > 5) { await new Promise((r) => setTimeout(r, 12)); t0 = performance.now(); }
      }
      if (name === 'idle') this.idleDur = dur;
    }
    const pose = new THREE.DataTexture(px, W, n, THREE.RGBAFormat, THREE.HalfFloatType);
    pose.needsUpdate = true;
    // two cuts of the shape
    await MeshoptSimplifier.ready;
    const G = mesh.geometry, pos = new Float32Array(G.attributes.position.array), idx = new Uint32Array(G.index.array);
    const cut = (tris, err) => { try { return MeshoptSimplifier.simplify(idx, pos, 3, Math.min(idx.length, tris * 3), err, [])[0]; } catch { return idx; } };
    const map = tpl.liteMat.map, mat = bakedMaterial(map, pose, this.FLOOR, this.WB), depth = bakedDepth(map, pose);
    const part = (index, name) => {
      const g = new THREE.BufferGeometry();
      for (const a of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight', 'aPart', 'aGain']) g.setAttribute(a, G.attributes[a]);
      g.setIndex(new THREE.BufferAttribute(index, 1));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
      const m = this.sized(new THREE.InstancedMesh(g, mat, 1), 8);
      m.name = name; m.customDepthMaterial = depth; m.frustumCulled = false; m.visible = false; m.count = 0; m.receiveShadow = true;
      this.group.add(m);
      return m;
    };
    const near = part(cut(NEAR_TRIS, 0.02), 'crowd-near');
    await new Promise((r) => setTimeout(r, 12));
    const far = part(cut(FAR_TRIS, 0.06), 'crowd-far');
    fig.dispose();
    const M = { entry, near, far, rows, hands, stride: { walk: tpl.cyc.walk?.stride || 1.7, run: tpl.cyc.sprint?.stride || 3 }, height: tpl.height, idle: this.idleDur || 8 };
    try { this.view.app?.renderer?.initTexture(map); this.view.app?.renderer?.initTexture(pose); } catch {}
    near.castShadow = !!this.shadows; far.castShadow = !!this.farShadows;
    this.models.set(entry, M);
    return M;
  }
  // room for n of them
  sized(m, n) {
    const keep = (o, size) => { const a = new Float32Array(n * size); if (o) a.set(o.array.subarray(0, Math.min(o.array.length, a.length))); return a; };
    m.instanceMatrix = new THREE.InstancedBufferAttribute(keep(m.instanceMatrix, 16), 16).setUsage(THREE.DynamicDrawUsage);
    for (const k of ['iA', 'iB', 'iC']) m.geometry.setAttribute(k, new THREE.InstancedBufferAttribute(keep(m.geometry.attributes[k], 4), 4).setUsage(THREE.DynamicDrawUsage));
    m.userData.room = n;
    return m;
  }

  begin(now) {
    const q = this.view.app?.quality;
    this.now = now; this.n = 0; this.feet.count = 0;
    this.lod = q === 'ultra' ? 26 : q === 'mobile' || q === 'low' ? 7 : 12; // m: the fuller shape within this
    this.max = q === 'mobile' ? 26 - 6 * (this.view.app.ease || 0) : q === 'low' ? 60 : 400;
    for (const M of this.models.values()) { M.near.count = 0; M.far.count = 0; }
    const cam = this.view.camera;
    _bm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); _fr.setFromProjectionMatrix(_bm);
    this.cam = cam.position;
    const S = q !== 'mobile' && q !== 'low';
    this.farShadows = q === 'ultra'; // (elsewhere the dark under their feet does for those further off)
    if (S !== this.shadows) { this.shadows = S; for (const M of this.models.values()) M.near.castShadow = S; }
    for (const M of this.models.values()) M.far.castShadow = this.farShadows;
  }
  // the model this person is drawn as: their own, or while that is still on its way another one that is here
  modelFor(L) {
    const own = L._vrm && !L._vrm.failed ? this.models.get(L._vrm) : null;
    if (own && (!L._tmp || L._tmp === L._vrm)) return own;
    if (L._tmp && this.models.has(L._tmp)) return this.models.get(L._tmp);
    if (own) return own;
    const all = [...this.models.values()], same = all.filter((m) => m.entry.fem === !!L.fem), l = (same.length ? same : all).filter((m, i, a) => !m.entry.shape?.suit || a.length === 1);
    if (!l.length) return null;
    const M = l[(Math.random() * l.length) | 0];
    L._tmp = M.entry;
    return M;
  }
  // draw s (streetPeople.js draw). from: the near figure giving them up: its stride carries on
  take(s, from = null) {
    const L = s.look;
    if (!L || s.weapon || s.mask || !this.enabled || !this.models.size) return false;
    const p = s.pos, d = Math.hypot(p.x - this.cam.x, p.y + 1 - this.cam.y, p.z - this.cam.z);
    if (d > OUT_B) return false;
    _sp.center.set(p.x, p.y + 0.9, p.z); _sp.radius = 1.3;
    const seen = _fr.intersectsSphere(_sp);
    // (their own model has come in: they change into it while you aren't looking)
    if (L._tmp && (!seen || d > 70) && L._vrm && this.models.has(L._vrm)) L._tmp = null;
    const M = this.modelFor(L), t = this.now;
    if (!M) return false;
    const a = (L._an ||= { phi: ((s.phase || 0) / 6.2832 - 0.75) % 1, x: p.x, z: p.z, t, v: (s.gait || 0) * 1.35, clip: null, row: 0, was: 0, turn: -9, seed: Math.random(), act: {}, w: {} });
    const dt = Math.min(0.1, Math.max(0, t - a.t)), k = THREE.MathUtils.clamp((1.69 * (s.scale || 1) * (L.size || 1)) / M.height, 0.55, 1.35);
    if (from) { a.phi = from.phi; a.v = from.speed || 0; } else if (dt > 1e-3) {
      const u = Math.hypot(p.x - a.x, p.z - a.z) / dt;
      a.v += ((s.pace != null ? s.pace : u < 12 && (u > 0.08 || (s.gait || 0) < 0.05) ? u : (s.gait || 0) * 1.35) - a.v) * (1 - Math.exp(-dt * 7));
    }
    a.x = p.x; a.z = p.z; a.t = t;
    const still = s.sit || s.cower > 0 || s.film > 0 || s.cheer > 0 || s.point > 0 || s.down > 0, v = still ? 0 : a.v, go = v > (a.go ? 0.2 : 0.32), run = v > (a.run ? 2.4 : 2.9);
    a.go = go; a.run = run;
    a.phi = (((a.phi + (v * dt) / ((run ? M.stride.run : M.stride.walk) * k)) % 1) + 1) % 1;
    if (!seen || this.n >= this.max) return true;
    const up = s.umb && !still && !run;
    const clip = s.sit ? 'sit' : s.cower > 0 ? 'cower' : s.down > 0 ? 'idle' : s.film > 0 ? 'film' : s.cheer > 0 || s.armR > 2 ? 'cheer' : s.point > 0 ? 'point' : run ? 'run' : go ? (up ? 'walkUp' : s.text ? 'walkText' : 'walk')
      : up ? 'up' : s.text ? 'text' : s.call ? 'call' : s.chat ? 'chat' : 'idle';
    const R = M.rows[clip];
    let r0, r1, mix = 0;
    if (go && !still) { r0 = r1 = R.o + (Math.floor(a.phi * R.n + 0.5) % R.n); } else {
      const u = ((t / (LOOP[clip] || M.idle) + a.seed) % 1) * R.n; r0 = R.o + Math.floor(u); r1 = R.o + ((Math.floor(u) + 1) % R.n); mix = u % 1;
    }
    if (clip !== a.clip) { a.was = a.clip ? a.row : r0; a.turn = a.clip ? t : -9; a.clip = clip; a.M = M; }
    a.row = r0; // (from one thing to the next in a quarter of a second)
    if (t - a.turn < 0.25 && a.M === M) { mix = (t - a.turn) / 0.25; r1 = r0; r0 = a.was; }
    if (mix < 0.02) mix = 0;
    const m = d < this.lod ? M.near : M.far;
    if (m.count >= m.userData.room) this.sized(m, m.userData.room * 2);
    const i = m.count++, o = i * 16, e = m.instanceMatrix.array, c = -Math.cos(s.yaw) * k, n = Math.sin(s.yaw) * k;
    if (s.spin) _bm.compose(_bv.set(p.x, p.y + 0.1, p.z), _bq.setFromEuler(_be.set(s.spin, Math.PI - s.yaw, 0, 'YXZ')), _bs.set(k, k, k)).toArray(e, o);
    else { e[o] = c; e[o + 1] = 0; e[o + 2] = -n; e[o + 3] = 0; e[o + 4] = 0; e[o + 5] = k; e[o + 6] = 0; e[o + 7] = 0; e[o + 8] = n; e[o + 9] = 0; e[o + 10] = c; e[o + 11] = 0; e[o + 12] = p.x; e[o + 13] = p.y; e[o + 14] = p.z; e[o + 15] = 1; }
    const K = (L._pk ||= this.colours(L)), A = m.geometry.attributes, q = i * 4;
    const iA = A.iA.array, iB = A.iB.array, iC = A.iC.array;
    iA[q] = K[0]; iA[q + 1] = K[1]; iA[q + 2] = K[2]; iA[q + 3] = K[3];
    iB[q] = K[4]; iB[q + 1] = K[5]; iB[q + 2] = r0; iB[q + 3] = r1;
    a.in = Math.min(1, (a.in ?? (d < 40 && !from ? 0 : 1)) + dt * 3.4);
    iC[q] = mix; iC[q + 1] = Math.min(a.in, (OUT_B - d) / FADE_B); iC[q + 2] = a.seed; iC[q + 3] = Math.max(0, 1 - d / 40);
    this.n++;
    if (d < 70 && !s.sit) this.foot(p, k, s.yaw);
    // where the hands are, for what they carry (osm/streetPeople.js Carried)
    if (s.umb || s.bag || s.phone || s.film > 0) {
      const h = M.hands, w = r0 * 6, H = (a.hand ||= { r: new THREE.Vector3(), l: new THREE.Vector3(), k: 1, t: 0 });
      H.r.set(p.x + h[w] * c + h[w + 2] * n, p.y + h[w + 1] * k, p.z - h[w] * n + h[w + 2] * c);
      H.l.set(p.x + h[w + 3] * c + h[w + 5] * n, p.y + h[w + 4] * k, p.z - h[w + 3] * n + h[w + 5] * c);
      H.k = k; H.t = t;
    }
    return true;
  }
  colours(L) {
    const top = L.top === 'tee' || L.top === 'shirt' || L.top === 'sailor' ? L.shirt : L.jacket, cl = (x) => Math.min(1, Math.max(0.2, x)), S = this.skinRef, sk = L.skin || S;
    return [enc(L.hairC), enc(top), enc(L.bottom === 'skirt' || L.bottom === 'longSkirt' ? L.skirt : L.legs), enc(L.shoes), enc(L.headC || L.accC || top), enc({ r: cl(sk.r / S.r), g: cl(sk.g / S.g), b: cl(sk.b / S.b) })];
  }
  // how this person was moving, for the near figure that takes over
  stride(L) { const a = L._an; return a ? { phi: a.phi, speed: a.v, run: a.run ? 1 : 0, running: !!a.run, last: null, w: {}, act: {} } : null; }
  end() {
    for (const M of this.models.values()) for (const m of [M.near, M.far]) {
      m.visible = m.count > 0;
      if (!m.count) continue;
      const A = m.geometry.attributes;
      for (const [b, n] of [[m.instanceMatrix, 16], [A.iA, 4], [A.iB, 4], [A.iC, 4]]) { b.clearUpdateRanges(); b.addUpdateRange(0, m.count * n); b.needsUpdate = true; }
    }
    const F = this.feet; F.visible = F.count > 0; F.instanceMatrix.clearUpdateRanges(); F.instanceMatrix.addUpdateRange(0, F.count * 16); F.instanceMatrix.needsUpdate = true;
    this.stats.figures = this.n;
  }
  clear() { for (const M of this.models.values()) for (const m of [M.near, M.far]) { m.count = 0; m.visible = false; } }
}
