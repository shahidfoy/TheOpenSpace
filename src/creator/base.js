// WHAT EVERY MADE CHARACTER STARTS FROM: the free bodies, the colours of hair and eyes, prints, and the plain clothes for showing a piece by itself
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { filesOf, mixHair } from './sample.js';
import { doFace } from './face.js';
import { setCup, setShape } from './body.js';
import { Fit } from './fit.js';
import * as W from './garments.js';
import { stamp } from './paints.js';
import { drape } from './drape.js';
// (the free models, cut down to what is used here by scripts/creator-lab/slim.mjs)
export const A = '/characters/creator/', FILE = { M: A + 'man.vrm', F: A + 'woman.vrm' };
const L = new GLTFLoader(); L.register((p) => new VRMLoaderPlugin(p));
const SRC = { hoodie: [FILE.M, /Tops/, 1], slacks: [FILE.M, /Bottoms/, 1], shoeM: [FILE.M, /Shoes/, 1], shoeF: [FILE.F, /Shoes/], skirt: [A + 'skirt.vrm', /Bottoms/] }, got = {};
export const src = async (k) => (got[k] ||= (async () => { const [u, re, male] = SRC[k], g = await L.loadAsync(u); return { vrm: g.userData.vrm, json: g.parser.json, re, male }; })());
export const hue = (root, mid, tip, shade, light, glow, x = {}) => ({ root, mid, tip, shade, light, glow, line: shade, ...x });
export const P = {
  slash: stamp('slash', 'x', 512, 512, (g, w, h) => { g.translate(w / 2, h / 2); g.rotate(-.5); for (const [y, l, t] of [[-90, 210, 26], [-40, 235, 34], [16, 190, 22], [58, 225, 30], [104, 150, 18]]) { g.beginPath(); g.moveTo(-l, y); g.lineTo(l * .3, y - t / 2); g.lineTo(l, y); g.lineTo(l * .2, y + t / 2); g.fill(); } }),
  bolt: stamp('bolt', 'x', 512, 512, (g) => { g.lineWidth = 34; g.strokeStyle = '#fff'; g.beginPath(); g.arc(256, 256, 205, 0, 7); g.stroke(); g.beginPath(); for (const [x, y] of [[300, 60], [150, 285], [245, 285], [205, 455], [370, 215], [268, 215]]) g.lineTo(x, y); g.fill(); }),
  eden: stamp('EDEN'), open: stamp('OPEN//SPACE', '900 105px Arial Black, Arial'), drift: stamp('DRIFT', 'italic 900 170px Arial Black, Arial'), n07: stamp('07', '900 230px Arial Black, Arial', 512, 256),
};
export const HAIR = { black: hue('#17161e', '#26262f', '#4a4a5c', '#08080c', '#8c8ca0', '#6c6c80'), pink: hue('#c8557e', '#f08cae', '#ffd0dc', '#6a2440', '#ffe4ee', '#8a4a60'), blond: hue('#b8843c', '#e8c070', '#fff0c0', '#6a4418', '#fff6d8', '#8a7040'), blue: hue('#1e3a78', '#3a6cc8', '#8cd0ff', '#0c1838', '#b0d8ff', '#4a5a88'), snow: hue('#a8acc0', '#dcdfea', '#ffffff', '#5a6080', '#ffffff', '#4a5060', { shadeMul: '#c4c8e4' }) }, EYE = { black: ['#3a0808', '#d02a1a', '#ffb060'], pink: ['#4a0c2a', '#e0307a', '#ffc0d8'], blond: ['#0c3a20', '#2ab060', '#c0ffb0'], blue: ['#0c2a4a', '#2a7ac0', '#a0e0ff'], snow: ['#1c1450', '#6a58e0', '#c0d8ff'] };
export const shoe = async (f, kind, o) => W.shoes(f, await src(f.male ? 'shoeM' : 'shoeF'), { kind, glow: o.alt, ...o });
export const TOP = '#e6e7ee', LEG = '#4a4d5c', shoesOf = (f, o = {}) => shoe(f, 'sneaker', { col: '#f0f0f4', alt: '#c4c7d2', accent: '#8a8d9c', sole: '#ffffff', glow: undefined, ...o }), tank = (f, o = {}) => W.crop(f, { col: TOP, trim: '#b4b7c4', low: .10, high: 1.0, ...o }), legs = (f, o = {}) => W.leggings(f, { col: LEG, alt: '#5c6072', top: .12, to: 1.06, ...o });
export const paw = (x, y) => Math.max(...[[.5, .66, .22, .18], [.20, .42, .085, .12], [.39, .24, .09, .13], [.61, .24, .09, .13], [.80, .42, .085, .12]].map(([a, b, r, q]) => (Math.hypot((x - a) / r, (y - b) / q) < 1 ? 1 : 0)));
export const GOLD = { col: '#1a151c', alt: '#e2b552', sole: '#e2b552', shaft: .72, buckle: false };
const BARE = ['Short wetsuit, men', 'Swim shorts, men'];
// ALL THE FILES IT WILL TAKE ARE SENT FOR AT ONCE: one after another, each waited for the one before it to come over the network and be read.
// (three.js keeps them, and whoever asks for one on its way waits for the same one. One left out here only comes later, and one that fails is asked for again where it is needed)
const sent = new Set();
function ahead(o) {
  const r = o.recipe || {}, l = [FILE[o.male ? 'M' : 'F'], ...filesOf(o.hair)]; if (/hoodie/i.test(r.top) || /cargo/i.test(r.bottom)) l.push(FILE.M); if (/pleated/i.test(r.bottom)) l.push(SRC.skirt[0]);
  for (const u of l) if (!sent.has(u)) { sent.add(u); new THREE.FileLoader().setResponseType('arraybuffer').load(u, undefined, undefined, () => sent.delete(u)); }
}
// a character: a body, a face, hair, and whatever o.wear puts on it
export async function make(o) { if (THREE.Cache.enabled) ahead(o); const file = FILE[o.male ? 'M' : 'F'], g = await L.loadAsync(file), v = g.userData.vrm; v.scene.updateMatrixWorld(true); v.scene.traverse((m) => { m.frustumCulled = false; if (m.isMesh && /_HAIR|_CLOTH/.test([].concat(m.material)[0].name)) m.visible = false; }); v.hold = o.male ? 0 : o.hold || 0; setCup(v, o.cup); if (!o.male) setShape(v, { hips: o.hips, butt: o.butt }); doFace(v, { male: o.male, eyes: o.eyes, eye: o.eye ?? (o.male ? undefined : .1), bare: o.bare ?? BARE.includes(o.name), skin: o.skin, brow: o.col.root }); const h = await mixHair(L, o.hair, o.col, o.male), f = new Fit(v, { male: o.male, cup: o.cup, hair: h.group, col: o.col }); const t0 = performance.now(); await o.wear(f); drape(f); const tris = f.finish(); h.group.rotation.y = Math.PI; VRMUtils.rotateVRM0(v); v.humanoid.getRawBoneNode('head').add(h.group); return { v, f, h, o, file, tris, ms: Math.round(performance.now() - t0) }; }
