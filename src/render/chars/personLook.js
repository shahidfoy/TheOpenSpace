import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { propMaterial } from '../osm/osmShaders.js';
import { CK } from './charLight.js';

// THE PEDESTRIANS' LOOK: the shading, the faces and the sculpted parts for the instanced street people
// (osm/streetPeople.js). The parts come from public/models/people.glb (blender/build_people.py): each carries
// per-vertex data saying which of the person's colours a zone takes (a jacket's cuffs and hem, a sneaker's sole,
// a tee's print), a baked fold/crease shade and what it is made of (cloth, skin, hair, metal). The shader mixes
// those with three colours per instance, then lights it the anime way: a soft two-tone ramp, warm shade on skin,
// a sliding highlight band across the hair, a rim of light round the silhouette, and big eyes from a face atlas.

// a soft two-tone ramp: a clear lit/shade split, but a feathered edge rather than a hard step
export function personRamp() {
  const n = 64, d = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const x = i / (n - 1);
    const t = THREE.MathUtils.smoothstep(x, 0.43, 0.55);
    const v = Math.round(255 * (0.6 + 0.4 * t - 0.04 * Math.exp(-(((x - 0.5) / 0.05) ** 2)) * 0)); // shade 0.6, lit 1.0
    d.set([v, v, v, 255], i * 4);
  }
  const t = new THREE.DataTexture(d, n, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

// ---- the face atlas: four faces in a 2x2 grid (0 soft, big-eyed; 1 sharper, narrower eyes and heavier brows;
// 2 half-lidded and cool; 3 eyes closed in a smile). Channels: R dark lines (lashes, brows, mouth; drawn in a dark
// tint of the hair colour), G the iris (its value is the iris brightness: a dark pupil, a lighter lower half; the
// colour is the person's eye colour), B the whites of the eyes, A a catch-light above 0.5, a cheek blush below.
const TILE = 256, SIZE = TILE * 2, SPAN = 0.26, CY = -0.02;
function drawFace(cv, v) {
  const [L, I, W, A] = cv.map((c) => c.getContext('2d'));
  const tx = (v % 2) * TILE, ty = Math.floor(v / 2) * TILE;
  for (const g of [L, I, W, A]) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    // rows of the data texture run up the face (v = 0 is the chin side), so canvas y here points up the face
    g.translate(tx + TILE / 2, ty + TILE / 2 - (CY / SPAN) * TILE);
    g.scale(TILE / SPAN, TILE / SPAN);
    g.lineCap = 'round'; g.lineJoin = 'round';
  }
  const fem = v === 0, sharp = v === 1, cool = v === 2, closed = v === 3;
  for (const s of [-1, 1]) {
    const cx = s * 0.046, cy = -0.026;
    const X = (x) => cx + s * x; // x measured outward from the eye's centre
    if (closed) {
      // a happy closed eye: an arch with a little lash flick
      L.fillStyle = L.strokeStyle = '#fff'; L.lineWidth = 0.0042;
      L.beginPath(); L.moveTo(X(-0.02), cy - 0.006); L.quadraticCurveTo(X(0.0), cy + 0.014, X(0.021), cy - 0.005); L.stroke();
      L.lineWidth = 0.0025; L.beginPath(); L.moveTo(X(0.019), cy - 0.004); L.lineTo(X(0.027), cy - 0.002); L.stroke();
    } else {
      const top = fem ? 0.031 : sharp ? 0.02 : 0.016, bot = fem ? -0.028 : sharp ? -0.022 : -0.024, inner = -0.023, outer = 0.025;
      const eye = new Path2D();
      eye.moveTo(X(inner), cy - 0.002);
      eye.bezierCurveTo(X(inner + 0.006), cy + top, X(outer - 0.012), cy + top + 0.001, X(outer), cy + (sharp ? 0.006 : 0.003));
      eye.bezierCurveTo(X(outer - 0.003), cy + bot * 0.6, X(inner + 0.012), cy + bot, X(inner), cy - 0.002);
      W.fillStyle = '#fff'; W.fill(eye);
      // the iris and pupil (clipped to the eye), darker towards the top, a dark rim
      I.save(); I.clip(eye);
      const ir = fem ? 0.0168 : 0.0145, iry = fem ? 0.027 : 0.021, icx = X(0.002), icy = cy - (cool ? 0.005 : 0.001);
      const gr = I.createLinearGradient(0, icy + iry, 0, icy - iry);
      gr.addColorStop(0, 'rgb(95,95,95)'); gr.addColorStop(0.45, 'rgb(150,150,150)'); gr.addColorStop(1, 'rgb(255,255,255)');
      I.fillStyle = gr; I.beginPath(); I.ellipse(icx, icy, ir, iry, 0, 0, Math.PI * 2); I.fill();
      I.strokeStyle = 'rgb(70,70,70)'; I.lineWidth = 0.0018; I.stroke();
      I.fillStyle = 'rgb(48,48,48)'; I.beginPath(); I.ellipse(icx, icy + 0.001, ir * 0.42, iry * 0.45, 0, 0, Math.PI * 2); I.fill();
      I.restore();
      // catch-lights: a big one up and to the side, a small one low
      A.fillStyle = '#fff';
      A.beginPath(); A.ellipse(icx - s * 0.005, icy + iry * 0.42, fem ? 0.0048 : 0.0038, fem ? 0.0058 : 0.0045, 0.3 * s, 0, Math.PI * 2); A.fill();
      A.beginPath(); A.arc(icx + s * 0.006, icy - iry * 0.45, 0.0019, 0, Math.PI * 2); A.fill();
      // the upper lash line: thick, heavier at the outer corner, a flick past it; a short lower line
      L.fillStyle = L.strokeStyle = '#fff';
      const lid = cool ? 0.007 : 0;
      L.lineWidth = fem ? 0.0048 : sharp ? 0.0036 : 0.0042;
      L.beginPath(); L.moveTo(X(inner), cy - 0.001); L.bezierCurveTo(X(inner + 0.006), cy + top - lid, X(outer - 0.012), cy + top + 0.001 - lid, X(outer), cy + (sharp ? 0.006 : 0.003) - lid * 0.4); L.stroke();
      if (cool) for (const g of [W, I]) { g.save(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#fff'; g.fillRect(cx - 0.035, cy + top - lid, 0.07, 0.03); g.restore(); }
      L.lineWidth = fem ? 0.0032 : 0.0024;
      L.beginPath(); L.moveTo(X(outer - 0.003), cy + (sharp ? 0.006 : 0.003) - lid * 0.4); L.lineTo(X(outer + (fem ? 0.007 : 0.004)), cy + (fem ? 0.011 : 0.008) - lid * 0.4); L.stroke();
      L.lineWidth = 0.0013;
      L.beginPath(); L.moveTo(X(outer - 0.002), cy + 0.0); L.quadraticCurveTo(X(0.008), cy + bot * 0.98, X(-0.004), cy + bot * 0.95); L.stroke();
    }
    // the brow
    L.lineWidth = fem ? 0.0024 : sharp ? 0.0046 : 0.0034;
    L.globalAlpha = 0.85;
    L.beginPath();
    const by = cy + (fem ? 0.047 : sharp ? 0.037 : 0.04);
    L.moveTo(X(-0.02), by - (sharp ? 0.002 : 0.001)); L.quadraticCurveTo(X(0.002), by + (fem ? 0.006 : sharp ? 0.002 : 0.004), X(0.024), by - (fem ? 0.002 : 0.006)); L.stroke();
    L.globalAlpha = 1;
    // a blush on the cheeks (A below 0.5)
    if (fem || closed) {
      const g = A.createRadialGradient(s * 0.058, -0.064, 0, s * 0.058, -0.064, 0.022);
      g.addColorStop(0, 'rgba(90,90,90,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      A.fillStyle = g; A.beginPath(); A.arc(s * 0.058, -0.064, 0.022, 0, Math.PI * 2); A.fill();
    }
  }
  // a hint of a nose, and the mouth
  L.fillStyle = L.strokeStyle = 'rgb(110,110,110)'; L.lineWidth = 0.0022;
  L.beginPath(); L.moveTo(0.002, -0.054); L.lineTo(-0.001, -0.059); L.stroke();
  L.strokeStyle = 'rgb(220,220,220)'; L.lineWidth = fem ? 0.0024 : 0.0028;
  L.beginPath();
  if (closed) { L.moveTo(-0.01, -0.081); L.quadraticCurveTo(0, -0.089, 0.01, -0.081); }
  else if (fem) { L.moveTo(-0.008, -0.083); L.quadraticCurveTo(0, -0.086, 0.008, -0.083); }
  else { L.moveTo(-0.009, -0.083); L.lineTo(0.009, -0.083); }
  L.stroke();
}
let ATLAS = null;
export function faceAtlas() {
  if (ATLAS) return ATLAS;
  if (typeof document === 'undefined') return null;
  const cv = [0, 1, 2, 3].map(() => { const c = document.createElement('canvas'); c.width = c.height = SIZE; return c; });
  // (read back below: painted by the graphics chip, the page waited two to four seconds for it while the chip made shaders)
  for (const c of cv) { const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#000'; g.fillRect(0, 0, SIZE, SIZE); }
  for (let v = 0; v < 4; v++) drawFace(cv, v);
  const px = cv.map((c) => c.getContext('2d').getImageData(0, 0, SIZE, SIZE).data);
  const d = new Uint8Array(SIZE * SIZE * 4);
  for (let i = 0; i < SIZE * SIZE; i++) for (let k = 0; k < 4; k++) d[i * 4 + k] = px[k][i * 4];
  const t = new THREE.DataTexture(d, SIZE, SIZE, THREE.RGBAFormat);
  t.colorSpace = THREE.NoColorSpace;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4;
  t.needsUpdate = true;
  return (ATLAS = t);
}

// ---- under a hat: the hair's vertices above the hat's band are pulled in under its crown, so spikes and crowns of
// hair never poke through it (the hair part carries the hat in its instance's iMisc.x: 1 cap, 2 beanie, 3 bucket,
// 4 beret). Hair is kind 2 (pPk.y); the head frame is the hat's frame. Used by the lit shader and the outline.
const HAT_SQUASH = /* glsl */ `
  if (abs(pPk.y - 2.0) < 0.5 && iMisc.x > 0.5) {
    float hat = floor(iMisc.x + 0.5);
    vec3 hp = transformed;
    float hr = length(hp.xz);
    float c = hr > 1e-4 ? -hp.z / hr : 0.0; // 1 at the front, -1 at the back
    vec3 lo = hat < 1.5 ? vec3(0.046, 0.018, -0.012) : hat < 2.5 ? vec3(0.034, -0.012, -0.052) : hat < 3.5 ? vec3(0.042, 0.016, 0.0) : vec3(0.085, 0.07, 0.06);
    float edge = c > 0.0 ? mix(lo.y, lo.x, c) : mix(lo.y, lo.z, -c);
    float k = smoothstep(edge - 0.004, edge + 0.012, hp.y);
    float r = length(hp);
    float lim = 0.128;
    if (r > lim) hp = mix(hp, hp * (lim / r), k);
    transformed = hp;
  }
`;
// ---- the shader patch over the street's prop material (fog, planet bend, near fade, the street's light)
const VERT_DECL = /* glsl */ `
attribute vec3 pFx; attribute vec3 pPz; attribute vec2 pPk; attribute vec2 pPh;
attribute vec3 iCol2; attribute vec3 iCol3; attribute vec2 iMisc;
varying vec3 vFx; varying vec3 vPz; varying vec2 vPk; varying vec2 vPh; varying vec3 vC2; varying vec3 vC3;
varying vec3 vObj; varying vec3 vObjN; varying float vVar; varying vec2 vFaceUv;
`;
const VERT_MAIN = /* glsl */ `
  vFx = pFx; vPz = pPz; vPk = pPk; vPh = pPh; vC2 = iCol2; vC3 = iCol3; vObj = position; vObjN = normal; vVar = iMisc.x;
  #ifdef PERSON_FACE
    vFaceUv = uv;
  #endif
`;
const FRAG_DECL = /* glsl */ `
uniform vec3 uCkFar;
varying vec3 vFx; varying vec3 vPz; varying vec2 vPk; varying vec2 vPh; varying vec3 vC2; varying vec3 vC3;
varying vec3 vObj; varying vec3 vObjN; varying float vVar; varying vec2 vFaceUv;
#ifdef PERSON_FACE
uniform sampler2D uFace;
#endif
float pKind(float k) { return 1.0 - step(0.5, abs(vPk.y - k)); }
`;
const FRAG_ALBEDO = /* glsl */ `
  #include <color_fragment>
  vec3 pc = diffuseColor.rgb;
  // zones: signed distances (+ inside), drawn with a crisp antialiased edge wherever it crosses a face
  vec3 pSd = vPz * 2.0 - 1.0;
  vec3 pW = clamp(pSd / max(fwidth(pSd), vec3(1e-4)) * 0.75 + 0.5, 0.0, 1.0);
  pc = mix(pc, vC2, pW.x); pc = mix(pc, vC3, pW.y); pc = mix(pc, vFx, pW.z);
  pc *= 1.0 - vPk.x;
  float pSkin = pKind(1.0), pHair = pKind(2.0), pMetal = pKind(3.0);
  // a soft sky light in the part's own frame, so a garment is never one flat block of colour across the street:
  // shoulders and the tops of folds a touch lighter, undersides, sleeves' insides and hems a touch darker
  pc *= mix(1.0, mix(0.82, 1.06, 0.5 + 0.5 * normalize(vObjN).y), 1.0 - 0.6 * pSkin - pHair);
  // hair: lighter towards the tips, a touch darker at the roots
  pc *= mix(1.0, mix(0.9, 1.1, vPh.y), pHair);
  float pGlow = 0.0;
  #ifdef PERSON_FACE
  {
    vec2 fu = clamp(vec2(vFaceUv.x, 1.0 - vFaceUv.y), 0.0, 1.0); // glTF stores v downwards
    float var = floor(vVar + 0.5);
    vec2 tile = vec2(mod(var, 2.0), floor(var / 2.0)) * 0.5;
    // across the street the face is a few pixels: draw its features a little larger and sharper, and let the eyes
    // read as dark shapes (their whites would only grey out the face), so a face still reads at 10-30 m
    float pFar = smoothstep(0.012, 0.05, max(fwidth(vFaceUv.x), fwidth(vFaceUv.y)));
    fu = vec2(0.5, 0.49) + (fu - vec2(0.5, 0.49)) / (1.0 + 0.16 * pFar);
    vec4 fa = texture2D(uFace, tile + clamp(fu, 0.002, 0.998) * 0.5, -1.2 * pFar);
    fa.r = min(1.0, fa.r * (1.0 + 0.9 * pFar));
    fa.b *= 1.0 - 0.55 * pFar;
    float front = smoothstep(-0.25, -0.6, normalize(vObjN).z) * step(abs(vFaceUv.x - 0.5), 0.49);
    fa *= front;
    vec3 lineC = mix(vC3 * 0.3, vec3(0.05, 0.035, 0.05), 0.55);
    float blush = fa.a < 0.5 ? fa.a / 0.4 : 0.0;
    pc = mix(pc, pc * vec3(1.0, 0.72, 0.72), clamp(blush, 0.0, 1.0) * 0.45);
    pc = mix(pc, vec3(0.96, 0.95, 0.97), fa.b);
    float iris = smoothstep(0.12, 0.2, fa.g);
    pc = mix(pc, vC2 * mix(0.25 + 1.05 * fa.g, 0.35 + 0.5 * fa.g, pFar), iris);
    pc = mix(pc, lineC, fa.r);
    float cl = smoothstep(0.6, 0.85, fa.a);
    pc = mix(pc, vec3(1.0), cl);
    pGlow = max(fa.b * 0.25, cl * 0.8) + iris * 0.2;
  }
  #endif
  diffuseColor.rgb = pc;
`;
const FRAG_LIGHT = /* glsl */ `
  #include <lights_fragment_end>
  // skin: a warm shade, not the blue fill
  reflectedLight.indirectDiffuse *= mix(vec3(1.0), vec3(1.2, 0.98, 0.95), pSkin);
`;
const FRAG_OUT = /* glsl */ `
  {
    vec3 pN = normalize(normal), pV = normalize(vViewPosition);
    float ndv = clamp(dot(pN, pV), 0.0, 1.0);
    vec3 sunC = vec3(0.0), sunD = vec3(0.0, 1.0, 0.0);
    #if NUM_DIR_LIGHTS > 0
      sunC = directionalLights[0].color; sunD = directionalLights[0].direction;
    #endif
    float sunL = dot(sunC, vec3(0.3, 0.5, 0.2));
    // the rim: a thin bright edge round the silhouette, strongest on the side the sun is on
    float rim = smoothstep(0.6, 0.95, 1.0 - ndv);
    float rimSide = 0.3 + 0.7 * clamp(dot(pN, sunD) + 0.35, 0.0, 1.0);
    outgoingLight += rim * rimSide * (sunC * 0.16 + uAmb * 0.35) * (0.45 + diffuseColor.rgb);
    // hair: an anime highlight band round the head, jagged per lock, sliding with the view
    if (pHair > 0.5) {
      float el = vObj.y / max(length(vObj), 1e-3);
      vec3 vw = normalize(cameraPosition - vPw);
      float c = 0.5 + 0.18 * vw.y + (vPh.x - 0.5) * 0.14;
      float hFar = smoothstep(6.0, 26.0, length(vViewPosition));
      float band = (1.0 - smoothstep(mix(0.015, 0.04, hFar), mix(0.06, 0.11, hFar), abs(el - c))) * (0.75 + 0.25 * sin(vPh.x * 40.0 + vObj.x * 90.0));
      band *= 1.0 + 0.5 * hFar;
      band *= smoothstep(0.15, 0.55, ndv) * step(-0.12, vObj.y);
      vec3 hl = mix(diffuseColor.rgb * 1.6, vec3(1.0), 0.3);
      outgoingLight += band * hl * (0.12 * sunL + 0.3 * dot(uAmb, vec3(0.33)) + 0.03);
    }
    // metal and plastic bits: a small sharp highlight
    if (pMetal > 0.5) {
      float sp = pow(max(dot(pN, normalize(sunD + pV)), 0.0), 40.0);
      outgoingLight += sp * sunC * 0.5;
    }
    outgoingLight += diffuseColor.rgb * pGlow * (0.15 + uAmb * 0.6);
    outgoingLight = max(outgoingLight, diffuseColor.rgb * uCkFar); // (the same least light as the VRoid figures, chars/charLight.js)
  }
  #include <opaque_fragment>
`;

export function personMaterial(U, ramp, { face = false, side = THREE.FrontSide } = {}) {
  const name = `street-person-v3${face ? '-face' : ''}${side === THREE.DoubleSide ? '-ds' : ''}`;
  const m = propMaterial(U, ramp, { side }, name);
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    base(sh, r);
    sh.uniforms.uCkFar = CK.uCkFar;
    if (face) { sh.uniforms.uFace = { value: faceAtlas() }; sh.defines = { ...(sh.defines || {}), PERSON_FACE: 1 }; }
    sh.vertexShader = sh.vertexShader
      .replace('void main() {', `${VERT_DECL}\nvoid main() {${VERT_MAIN}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${HAT_SQUASH}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `${FRAG_DECL}\nvoid main() {`)
      .replace('#include <color_fragment>', FRAG_ALBEDO)
      .replace('#include <lights_fragment_end>', FRAG_LIGHT)
      .replace('#include <opaque_fragment>', FRAG_OUT);
  };
  return m;
}

// the cel outline: a back-face shell pushed out along the normals, thicker further away so it reads, tinted with
// the part's own colour (dark navy round a navy jacket, dark brown round brown hair), never thicker than 4 cm
export function personOutline(U) {
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide });
  m.name = 'street-person-outline-v2';
  m.onBeforeCompile = (sh) => {
    if (U) sh.uniforms.uAmb = U.uAmb;
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'attribute vec2 pPk; attribute vec2 iMisc;\nvoid main() {').replace('#include <begin_vertex>', `
      vec4 vpO = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      vec3 transformed = position;
      ${HAT_SQUASH}
      transformed += normal * clamp(0.0045 + 0.0009 * length(vpO.xyz), 0.0, 0.04);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      diffuseColor.rgb = mix(vec3(0.055, 0.045, 0.07), diffuseColor.rgb * 0.28, 0.45);
      #ifdef PERSON_DIM
        diffuseColor.rgb *= clamp(dot(uAmb, vec3(0.33)) * 2.6, 0.2, 1.0); // unlit lines would glow round dark figures at night
      #endif`);
    if (U) { sh.defines = { ...(sh.defines || {}), PERSON_DIM: 1 }; sh.fragmentShader = 'uniform vec3 uAmb;\n' + sh.fragmentShader; }
  };
  m.customProgramCacheKey = () => m.name;
  return m;
}

// ---- the sculpted parts (people.glb): name -> geometry, with the per-vertex data renamed for the shader
let KIT = null;
export function loadPeopleKit() {
  if (KIT) return KIT;
  const draco = new DRACOLoader().setDecoderPath(`${import.meta.env.BASE_URL}draco/`).setDecoderConfig({ type: 'wasm' });
  const loader = new GLTFLoader().setDRACOLoader(draco);
  KIT = loader.loadAsync(`${import.meta.env.BASE_URL}models/people.glb`).then((g) => {
    const out = {};
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      const geo = o.geometry;
      for (const [a, b] of [['_fx', 'pFx'], ['_pz', 'pPz'], ['_pk', 'pPk'], ['_ph', 'pPh']]) {
        const at = geo.getAttribute(a);
        if (at) { geo.setAttribute(b, at); geo.deleteAttribute(a); }
      }
      out[o.name.replace(/[._]\d+$/, '')] = geo;
    });
    return out;
  }).catch((e) => { console.warn('people kit failed, keeping the simple pedestrians', e); return null; })
    .finally(() => draco.dispose());
  return KIT;
}
