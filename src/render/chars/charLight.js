import * as THREE from 'three';
import { oneForAll } from './onePerson.js';

// THE CHARACTER LIGHT: one light rig for the player and the people near him, so he always reads and they all belong to
// the same place. MToon on its own takes what little light reaches a figure, so after dark a black hoodie went to a
// cut-out with a glow round it, and by day a face away from the sun sank into its own shade. In the streets the shaded
// colour is worked out here instead, the way a cel painter would: a lit colour and a shade colour per part, with
//  - a KEY that stays at the camera's upper left, leaning towards the brightest signs and lamps in front of him, and
//    by day the real sun and its cast shadow on top of it;
//  - a shade that turns the colour (skin to warm rose, cloth to violet-blue) and never falls to black;
//  - a RIM only on the side of the light behind him, on what faces up, in that light's colour;
//  - faces shaded as one smooth form (normals taken from the head's middle), so the nose and cheeks cast no smudges.
// All of it is off (uOn 0) away from the streets, where MToon's own shading is left as it was.

export const CK = {
  uCkOn: { value: 0 },
  uCkKey: { value: new THREE.Color(1, 1, 1) },        // what lit cloth and skin are multiplied by
  uCkShade: { value: new THREE.Color(0.4, 0.42, 0.5) }, // ...shaded cloth and hair
  uCkSkin: { value: new THREE.Color(0.7, 0.6, 0.6) },   // ...shaded skin
  uCkSun: { value: 1 },                                // how much the sun decides what is lit
  uCkForm: { value: 0.5 },                             // how far the key alone brings a surface from shade to lit
  uCkLift: { value: 0 },                               // black cloth is painted as a dark colour, not as nothing
  uCkDir: { value: new THREE.Vector4(0, 1, 0, 0) },    // the street lights in front of him (world), and how far the key leans to them
  uCkRimDir: { value: new THREE.Vector4(0, 1, 0, 0) }, // the light behind him (world), and how far to trust it over the default
  uCkRim: { value: new THREE.Color(0, 0, 0) },
  uCkFar: { value: new THREE.Color(0, 0, 0) },         // the least light on the distant figures (npcVrm.js, personLook.js), so nobody jumps in brightness between the tiers
};
// the ink line's strength of colour (vrmChar.js inkOutline): the part's own colour by day, nearly black at night
export const INK_K = { value: 0.2 };

// what a material is, by VRoid's names: 1 face, 2 other skin, 3 hair, 4 cloth (and anything unnamed), 5 iris and white of the
// eye, 6 lines and mouth, 7 the glint in the eye, 8 lacquer (a mask), which mirrors the street
const kindOf = (n) => /_LACQ/i.test(n) ? 8 : /EyeHighlight/i.test(n) ? 7 : /Eyeline|Eyelash|Brow|Mouth/i.test(n) ? 6 : /_EYE|EyeIris|EyeWhite/i.test(n) ? 5
  : /Face_\d+_SKIN/i.test(n) ? 1 : /_SKIN|hada/i.test(n) ? 2 : /_HAIR|hair/i.test(n) ? 3 : 4;

const DECL = /* glsl */ `
uniform float uCkOn; uniform vec3 uCkKey; uniform vec3 uCkShade; uniform vec3 uCkSkin; uniform float uCkSun; uniform float uCkForm;
uniform float uCkLift; uniform vec4 uCkDir; uniform vec4 uCkRimDir; uniform vec3 uCkRim; uniform vec4 uCkHead; uniform vec3 uCkWho;
uniform int uCkKind; uniform float uCkLock;
float ckSh = 0.0; vec3 ckPt = vec3(0.0);
`;
// (uCkHead: the middle of the head in the world, and 1 when it is known. uCkWho: gain up close, gain at 40 m, rim)
const PROXY = /* glsl */ `
  vec3 ckN = normal, ckH = normal;
  if (uCkOn > 0.0 && uCkHead.w > 0.5) {
    ckH = normalize(-vViewPosition - (viewMatrix * vec4(uCkHead.xyz, 1.0)).xyz);
    // (the skin of a face; a head of hair is one mass with locks on it, not a hundred cards)
    if (uCkKind == 1 || uCkKind == 3) ckN = normalize(mix(normal, ckH, (uCkKind == 1 ? 0.85 : 0.45) * uCkOn));
  }
`;
const SHADE = /* glsl */ `
  if (uCkOn > 0.0) {
    vec3 A = diffuseColor.rgb, V = normalize(vViewPosition), up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, own;
    float who = mix(uCkWho.x, uCkWho.y, smoothstep(5.0, 40.0, length(vViewPosition)));
    if (uCkKind >= 5 && uCkKind < 8) {
      // the eyes and the lines of the face are drawn flat, and the glint is always there: it is what makes a face look back at you
      own = A * uCkKey * (uCkKind == 7 ? 1.25 : uCkKind == 5 ? 1.06 : 0.9);
    } else {
      // many models paint black clothes with a lit colour of pure black and keep the cloth in the shade colour and the
      // picture (its folds, seams and drawstrings): take the lighter of the two, and lift what is still near black
      // (in its own colour where it has one, else a warm black, as in the old light: lifted in blue, a brown hoodie came out violet)
      if (uCkKind >= 3) {
        A = max(A, material.shadeColor);
        float L0 = dot(A, vec3(0.3, 0.59, 0.11)), Lt = 0.5;
        #ifdef USE_MAP
          Lt = sqrt(dot(sampledDiffuseColor.rgb, vec3(0.3, 0.59, 0.11)));
        #endif
        A += uCkLift * (0.35 + Lt) * mix(vec3(1.3, 0.94, 0.78), min(A / max(L0, 0.002), 2.2), 0.6 * smoothstep(0.0008, 0.008, L0)) * (1.0 - smoothstep(0.02, 0.18, L0));
      }
      vec3 K = normalize(mix(vec3(-0.497, 0.5, 0.709), (viewMatrix * vec4(uCkDir.xyz, 0.0)).xyz, uCkDir.w)); // (35 degrees to the left, 30 up)
      float nk = dot(ckN, K);
      // (cloth and hair: well round to the front, so the folds of a sleeve break into light and shade)
      vec3 shd = uCkKind <= 2 ? uCkSkin : uCkShade;
      vec2 edge = uCkKind == 1 ? vec2(0.06, 0.3) : uCkKind == 8 ? vec2(0.0, 0.6) : uCkKind == 2 ? vec2(0.12, 0.34) : vec2(0.4, 0.53);
      float form = smoothstep(edge.x, edge.y, nk);
      float sunlit = smoothstep(0.3, 0.7, ckSh) * uCkSun;
      float t = max(sunlit, form * uCkForm);
      own = A * mix(shd, uCkKey, t);
      if (uCkKind <= 2) own *= 1.0 + vec3(0.09, -0.01, -0.02) * 4.0 * form * (1.0 - form); // a thread of warm red where light turns to shade on skin
      else own *= mix(0.88, 1.08, 0.5 + 0.5 * dot(normal, up)); // shoulders a touch lighter than hems
      if (uCkKind == 3) {
        // the ring of light on the hair, broken up lock by lock
        float ring = dot(ckH, normalize(up + vec3(-0.25, 0.0, 0.15))) - 0.7 + 0.1 * dot(normal, vec3(1.0, 0.0, 0.0));
        ring = (1.0 - smoothstep(0.035, 0.075, abs(ring))) * smoothstep(0.35, 0.7, dot(ckN, V));
        #ifdef USE_MAP
          ring *= 1.0 - uCkLock * step(0.6667, mapUv.x); // (the locks on the back of a made character's head have theirs painted, torn edge and all: creator/sample.js)
        #endif
        own += ring * (A * 0.9 + 0.035) * uCkKey * (0.35 + 0.65 * t);
      }
      own += min(ckPt * 0.3, A * uCkKey * 0.35); // the lamps he walks under still pass over him
      // the rim
      vec3 R = normalize(mix(vec3(0.62, 0.5, -0.6), (viewMatrix * vec4(uCkRimDir.xyz, 0.0)).xyz, uCkRimDir.w));
      float fr = 1.0 - clamp(dot(normal, V), 0.0, 1.0);
      float rimK = smoothstep(0.22, 0.42, fr * fr * fr * fr) * smoothstep(0.05, 0.55, dot(normal, R)) * smoothstep(-0.25, 0.45, dot(normal, up));
      own += rimK * uCkWho.z * uCkRim * (A * 1.2 + 0.3 * step(0.9, uCkWho.z));
      if (uCkKind == 8) {
        // lacquer: a street drawn from where he looks (sky over, ground under, lit windows between), so that it slides over
        // the mask as he turns; then the light itself as one hard-edged spot with a soft one round it
        vec3 r = reflect(-V, normal), w = (vec4(r, 0.0) * viewMatrix).xyz;
        // (few and broad: a mask is small, and fine windows turn to grain on it)
        float az = atan(w.z, w.x) * 1.2732, bay = abs(fract(az) - 0.5), tall = 0.3 + 0.2 * sin(floor(az) * 2.4);
        float town = smoothstep(tall + 0.08, tall - 0.08, w.y) * smoothstep(-0.2, -0.08, w.y), win = town * smoothstep(0.24, 0.16, bay);
        vec3 env = mix(uCkShade * 0.35, uCkKey * vec3(0.84, 0.94, 1.1), smoothstep(-0.15, 0.55, w.y));
        env = mix(env, uCkShade * 0.4, town * 0.7) + win * (uCkRim * 1.1 + uCkKey * 0.7);
        float f1 = 1.0 - clamp(dot(normal, V), 0.0, 1.0), mirror = 0.15 + 0.55 * f1 * f1, hot = dot(r, K);
        own = own * (1.0 - mirror) + env * mirror + uCkKey * (0.7 * smoothstep(0.95, 0.968, hot) + 0.12 * smoothstep(0.7, 0.97, hot));
      }
    }
    col = mix(col, own * who, uCkOn);
  }
`;
// ONE SHADER FOR ALL THE PARTS OF ALL THE PEOPLE. What a part is was built into its shader, and with it what pictures its
// model happens to have: twenty-five of them, each a second or two of the graphics driver's time, and the last of them came
// when a new face walked into the street
const KIND = Array.from({ length: 9 }, (_, value) => ({ value }));
const dot = (r, g, b) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t; };
const FLAT = dot(128, 128, 255), BLACK = dot(0, 0, 0);
BLACK.colorSpace = THREE.SRGBColorSpace; // (as theirs are)
// who: { x gain up close, y gain at 40 m, z rim }
export function patchCharLight(m, who) {
  if (!m?.isMToonMaterial || m.isOutline || CKS.has(m)) return CKS.get(m)?.head;
  const own = { head: { value: new THREE.Vector4() }, who: { value: who } }, kind = kindOf(m.name || '');
  CKS.set(m, own);
  // (what one model has and another hasn't made them different shaders: the same picture of nothing in its place)
  if (!m.normalMap) { m.normalMap = FLAT; m.normalScale?.set(0, 0); }
  if (!m.matcapTexture) m.matcapTexture = BLACK;
  m.alphaToCoverage = m.alphaTest > 0 && !m.transparent; // (cut-out edges cover part of a pixel: onePerson.js)
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    Object.assign(sh.uniforms, CK); sh.uniforms.uCkHead = own.head; sh.uniforms.uCkWho = own.who; sh.uniforms.uCkKind = KIND[kind]; sh.uniforms.uCkLock = KIND[m.name === 'F00_000_Hair_00_HAIR' && m.map?.image?.width === 3 * m.map?.image?.height ? 1 : 0];
    const put = (a, b) => { if (!sh.fragmentShader.includes(a)) console.warn('character light: MToon has changed, no', a); sh.fragmentShader = sh.fragmentShader.replace(a, () => b); };
    put('struct MToonMaterial {', `${DECL}\nstruct MToonMaterial {`);
    put('MToonMaterial material;', `${PROXY}\nMToonMaterial material;`);
    put('vec3 geometryNormal = normal;', 'vec3 geometryNormal = ckN;');
    // (what the sun lights, kept apart from what the lamps add: the directional lights come last in MToon)
    put('float shading = getShading( dotNL, shadow, material.shadingShift );', 'float shading = getShading( dotNL, shadow, material.shadingShift ); ckSh = max(ckSh, shading);');
    if (sh.fragmentShader.includes('DirectionalLight directionalLight;')) put('DirectionalLight directionalLight;', 'ckPt = reflectedLight.directDiffuse; ckSh = 0.0;\nDirectionalLight directionalLight;');
    put('col += rimMix * rim;', `col += rimMix * rim;\n${SHADE}`);
    oneForAll(sh, m, r);
  };
  m.customProgramCacheKey = () => `${(prevKey ? prevKey.call(m) : '').replaceAll('|tint', '')}|ck`;
  m.needsUpdate = true;
  return own.head;
}
const CKS = new WeakMap();

// the middle of a head: a hand's breadth up from the bone it turns on
const _h = new THREE.Vector3();
export function headMiddle(bone, out) {
  bone.getWorldPosition(_h);
  const e = bone.matrixWorld.elements, l = Math.hypot(e[4], e[5], e[6]) || 1;
  out.set(_h.x + (e[4] / l) * 0.075, _h.y + (e[5] / l) * 0.075, _h.z + (e[6] / l) * 0.075, 1);
}

const _c1 = new THREE.Color(), _c2 = new THREE.Color(), _v = new THREE.Vector3(), _b = new THREE.Vector3(), _p = new THREE.Vector3();
const lum = (c) => 0.3 * c.r + 0.59 * c.g + 0.11 * c.b;
// a colour's hue at a brightness of 1, part of the way from white
const hue = (out, c, k) => { const l = Math.max(1e-3, lum(c)); return out.setRGB(1 + (c.r / l - 1) * k, 1 + (c.g / l - 1) * k, 1 + (c.b / l - 1) * k); };
const PLAYER = new THREE.Vector3(1, 1, 1), HEADS = new WeakMap();

// put a whole character in this light → its heads' places. Before its shaders are made, or they are made twice
export function lightUp(ch) {
  const heads = [];
  ch?.root.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) { const h = patchCharLight(m, PLAYER); if (h) heads.push(h); } });
  return heads;
}

export function charLight(view, low, night = 0) {
  const ch = view.walk.ch, S = THREE.MathUtils.smoothstep;
  if (ch !== view.rimCh) {
    view.rimCh = ch;
    if (ch) HEADS.set(ch, lightUp(ch));
  }
  const on = S(low, 0.3, 0.7), st = (view.charSt ||= { key: new THREE.Vector4(0, 1, 0, 0), rim: new THREE.Vector4(0, 1, 0, 0), kc: new THREE.Color(1, 1, 1), rc: new THREE.Color(0, 0, 0), t: 0 });
  CK.uCkOn.value = on;
  if (!on) { CK.uCkFar.value.setRGB(0, 0, 0); INK_K.value = 0.2; return; }
  const bone = ch?.vrm?.humanoid?.getRawBoneNode('head');
  if (bone) for (const h of HEADS.get(ch) || []) headMiddle(bone, h.value);

  const now = performance.now(), dt = Math.min(0.1, (now - st.t) / 1000), ease = 1 - Math.exp(-dt / 0.4 * 2.3); st.t = now;
  const nk = S(night, 0.35, 0.85), gold = Math.max(0, Math.min(1, (view.streetRim - 0.75) / 0.8)) * (1 - nk);
  const sunK = Math.min(1, view.sun.intensity / 3), flat = (1 - sunK) * (1 - nk);
  // screen brightness is what has to hold, whatever the street's exposure does
  const ex = 1 / Math.max(0.5, view.look?.exposure || 1);

  // the street's own lights: the two strongest on him, sorted into those in front (they pull the key) and behind (the rim)
  _p.copy(view.walk.ctrl ? view.walk.pos : view.pos); _p.y += 1.4; // (no walker yet while the street loads)
  view.camera.getWorldDirection(_b);
  const key = _keyT.set(0, 0, 0, 0), rim = _rimT.set(0, 0, 0, 0);
  _c1.setRGB(0, 0, 0); _c2.setRGB(0, 0, 0);
  const list = nk > 0 ? view.nightLights?.list : null;
  if (list?.length) {
    let k1 = 0, k2 = 0, a = null, b = null;
    for (const e of list) {
      if (!e || !(e.k > 0) || !Number.isFinite(e.x + e.y + e.z)) continue;
      const d = Math.hypot(e.x - _p.x, e.y - _p.y, e.z - _p.z), r = e.r || 12, s = e.k * Math.max(0, 1 - d / (r * 1.6)) ** 2;
      if (s > k1) { b = a; k2 = k1; a = e; k1 = s; } else if (s > k2) { b = e; k2 = s; }
    }
    for (const [e, k] of [[a, k1], [b, k2]]) {
      if (!e || k <= 0.01) continue;
      _v.set(e.x - _p.x, e.y - _p.y, e.z - _p.z).normalize();
      const behind = _v.dot(_b), w = Math.min(1, k), T = behind > 0.1 ? rim : key, C = behind > 0.1 ? _c2 : _c1;
      T.x += _v.x * w; T.y += _v.y * w; T.z += _v.z * w; T.w += w;
      _col.set(e.color ?? 0xffffff); C.r += _col.r * w; C.g += _col.g * w; C.b += _col.b * w;
    }
  }
  const unit = (T) => { const l = Math.hypot(T.x, T.y, T.z); if (l > 1e-3) { T.x /= l; T.y /= l; T.z /= l; } else { T.x = 0; T.y = 1; T.z = 0; T.w = 0; } };
  unit(key); unit(rim);
  // by day (and at dusk) the light behind him is the sun, when it is behind him
  if (nk < 1) {
    _v.copy(view.sun.position).sub(view.sun.target.position).normalize();
    const w = S(_v.dot(_b), -0.1, 0.4) * sunK * (1 - nk);
    if (w > rim.w) { rim.set(_v.x, _v.y, _v.z, w); }
  }
  key.w = Math.min(0.5, key.w * 0.5); rim.w = Math.min(1, rim.w);
  st.key.lerp(key, ease); st.rim.lerp(rim, ease);
  CK.uCkDir.value.copy(st.key); CK.uCkRimDir.value.copy(st.rim);

  // the lit colour: the sun's by day; after dark a warm street light, tinted by whichever sign he faces
  if (key.w > 0.01) hue(_col, _c1, 0.22); else _col.setRGB(1.07, 0.98, 0.9);
  st.kc.lerp(_col, ease);
  hue(_col, view.sun.color, 0.35 + 0.2 * gold).multiplyScalar(1 - 0.12 * flat).lerp(_k2.copy(st.kc).multiplyScalar(0.82), nk);
  CK.uCkKey.value.copy(_col).multiplyScalar(ex);
  // the shades: they turn the hue as well as darken, or the figure looks dusty
  const cs = 0.42 + 0.2 * flat, ss = 0.66 + 0.1 * flat;
  CK.uCkShade.value.setRGB(0.96, 0.96, 1.16).lerp(_k2.setRGB(1.0, 0.9, 1.25), gold).multiplyScalar(cs)
    .lerp(_k2.setRGB(0.95, 0.89, 1.3).multiplyScalar(0.34), nk).multiplyScalar(ex);
  CK.uCkSkin.value.setRGB(1.08, 0.95, 0.97).multiplyScalar(ss).lerp(_k2.setRGB(1.09, 0.93, 1.04).multiplyScalar(0.56), nk).multiplyScalar(ex);
  CK.uCkSun.value = sunK * (1 - nk);
  CK.uCkForm.value = 0.68 + 0.12 * flat + 0.32 * nk;
  CK.uCkLift.value = 0.05 + 0.012 * nk;

  // the rim: the sun's colour with the sun behind him, a thin sky edge otherwise; at night the light behind him, or the
  // pink-violet the signs throw over the whole street
  if (rim.w > 0.01 && nk > 0.5) hue(_col, _c2, 0.8); else _col.setRGB(1.25, 0.78, 1.5);
  st.rc.lerp(_col, ease);
  hue(_col, view.sun.color, 0.8).multiplyScalar(0.35 + 0.5 * st.rim.w).lerp(_k2.copy(st.rc).multiplyScalar(0.8), nk);
  CK.uCkRim.value.copy(_col).multiplyScalar(ex * (1 - 0.5 * flat));

  CK.uCkFar.value.copy(CK.uCkShade.value).lerp(CK.uCkKey.value, 0.3 * nk).multiplyScalar(0.8);
  INK_K.value = 0.34 - 0.16 * nk;
}
const _keyT = new THREE.Vector4(), _rimT = new THREE.Vector4(), _col = new THREE.Color(), _k2 = new THREE.Color();
