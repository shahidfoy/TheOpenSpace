import * as THREE from 'three';

// ONE SHADER FOR EVERY PART OF EVERYBODY. A part cut out, seen from behind or see-through, one that takes the wardrobe's
// colours, one of the people in the street: each used to be built into a shader of its own, some twenty of them, and the
// graphics driver makes those one after another while you wait. Here all of that is numbers handed to the same one, and the
// sums it does are the ones each had before.
//   tint(sh, m)     the colours of a material (m.userData.tint), put into its shader. Twice does no harm
//   oneForAll(sh, m) the rest of it (charLight.js, for the figures of the street)
const WHITE = { value: new THREE.Color(1, 1, 1) }, NONE = { value: 0 }, ONE = { value: 1 }, PAINT = { value: new THREE.Color() }, REF = { value: new THREE.Color(1, 1, 1) };
const MODES = [0, 1, 2].map((value) => ({ value }));
// how a part takes its colour: DYE by its own light and dark, SKIN by the hue it was painted in, CROWD as DYE, but evened out first
export const DYE = MODES[0], SKIN = MODES[1], CROWD = MODES[2];

const HEAD = 'uniform vec3 uTintWB; uniform vec3 uTint; uniform float uTintAmt; uniform float uTintMode; uniform vec3 uTintRef; uniform float uTintFloor; uniform float uTintGain;\n';
const BODY = /* glsl */ `
      gl_FragColor.rgb *= uTintWB;
      if (uTintAmt > 0.0) {
        vec3 rc;
        float lum = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
        if (uTintMode > 1.5) {
          // (the texture's brightness evened out first: a black hoodie takes a white tint as white, folds and all)
          // (with a ceiling: the gain lifts a black cloth up to 25x, and its rim and highlights with it, so a pale tint
          // on a dark suit came out as a white glow that bloom spread round the whole figure)
          lum = min(lum * uTintGain, 0.95);
          rc = min(uTint * (0.12 * uTintFloor + lum * 1.15) + max(vec3(0.0), vec3(lum - 0.85)) * 0.6, vec3(0.92));
        } else if (uTintMode > 0.5) rc = gl_FragColor.rgb * (uTint / max(uTintRef, vec3(0.05)));
        else rc = uTint * (0.12 + lum * 1.15) + max(vec3(0.0), vec3(lum - 0.85)) * 0.6;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, rc, uTintAmt);
      }
      #include <tonemapping_fragment>`;
export function tint(sh, m) {
  const t = m.userData.tint || {}, U = sh.uniforms;
  U.uTintWB = t.wb || WHITE; U.uTint = t.tint || PAINT; U.uTintAmt = t.amt || NONE; U.uTintMode = t.mode || DYE; U.uTintRef = t.ref || REF; U.uTintFloor = t.floor || ONE; U.uTintGain = t.gain || ONE;
  if (!sh.fragmentShader.includes('uTintAmt')) sh.fragmentShader = HEAD + sh.fragmentShader.replace('#include <tonemapping_fragment>', () => BODY);
}

// (what three writes at the top of a shader for these is taken out again on its way to the driver: patient.js)
export const SAME = '#define ONE_FOR_ALL';
export const sameText = (t) => (t.includes(SAME) ? t.replace(/^#define (OPAQUE|DOUBLE_SIDED|USE_ALPHATEST|ALPHA_TO_COVERAGE) *\n/gm, '') : t);
// CUT OUT OF THEIR PICTURES: a coat's edge, lace, a hoodie's strings are drawn on larger sheets, and what lies under the
// part's own number (its alphaTest) is not there. Two things kept thin ones from showing. A picture's smaller copies are
// averages, so a string among nothing fades below the number a few metres off: it is given back a quarter for each copy
// down. And a pixel is there or not, which crawls in motion: where the picture is multisampled, an edge covers a part of it
//   cutOut(a, cut, uv, size) how much of this pixel is there, 0 to 1 (size: of the picture, in texels)
export const CUT_OUT = /* glsl */ `
float cutOut(float a, float cut, vec2 uv, vec2 size) {
  vec2 dx = dFdx(uv) * size, dy = dFdy(uv) * size;
  a *= 1.0 + 0.125 * max(0.0, log2(max(max(dot(dx, dx), dot(dy, dy)), 1e-6)));
  return clamp((a - cut) / max(fwidth(a), 1e-3) + 0.5, 0.0, 1.0);
}
`;
export function oneForAll(sh, m, R) {
  tint(sh, m);
  const own = (m.userData.form ||= {});
  // (the material's number, not MToon's own copy of it: MToon passes that on only when it is updated, which the people of the
  // street never are, and for long their cut-outs were drawn as solid sheets)
  Object.defineProperty((own.cut ||= {}), 'value', { configurable: true, enumerable: true, get: () => (m.userData.robe ? 0 : m.alphaTest || 0) }); // (robe: crowdModels.js)
  Object.defineProperty((own.soft ||= {}), 'value', { configurable: true, enumerable: true, get: () => (R?.getRenderTarget()?.samples > 0 ? 1 : 0) });
  Object.defineProperty((own.full ||= {}), 'value', { configurable: true, enumerable: true, get: () => (m.transparent || m.blending !== THREE.NormalBlending ? 0 : 1) });
  sh.uniforms.uCut = own.cut; sh.uniforms.uFull = own.full; sh.uniforms.uSoft = own.soft;
  const put = (a, b) => { const was = sh.fragmentShader; sh.fragmentShader = was.replace(a, () => b); if (sh.fragmentShader === was) console.warn('one for all: MToon has changed, no', String(a)); };
  put('#include <alphatest_fragment>', `if (uCut > 0.0) {
    #ifdef USE_MAP
      diffuseColor.a = cutOut(diffuseColor.a, uCut, mapUv, vec2(textureSize(map, 0)));
    #endif
    if (diffuseColor.a < (uSoft > 0.5 ? 0.05 : 0.5)) discard;
  }`);
  // (struck: the whole figure in two colours for an instant, A where it is light and B where it is dark: twoColours)
  const duo = (own.duo ||= { a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, cut: { value: -1 } });
  sh.uniforms.uDuoA = duo.a; sh.uniforms.uDuoB = duo.b; sh.uniforms.uDuoCut = duo.cut;
  put(/postCorrection\(\);\s*\}\s*$/, `postCorrection();
  if (uDuoCut >= 0.0) {
    vec4 duoT = vec4(1.0);
    #ifdef USE_MAP
      duoT = sampledDiffuseColor;
    #endif
    if (uCut <= 0.0 && duoT.a < uDuoCut) discard; // (one that is cut out has been, above)
    float duoK = dot(normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0), normalize(vec3(-0.6, 0.45, 0.6))), duoL = sqrt(dot(duoT.rgb * litFactor, vec3(0.3, 0.59, 0.11)));
    gl_FragColor = linearToOutputTexel(vec4(mix(uDuoB, uDuoA, step(0.42, duoK * 0.62 + duoL * 0.4)), uCut > 0.0 ? diffuseColor.a : 1.0));
  }
}
`);
  put(/#ifdef OPAQUE\s+diffuseColor\.a = 1\.0;\s+#endif/, 'if (uFull > 0.5 && (uCut <= 0.0 || uSoft < 0.5)) diffuseColor.a = 1.0;');
  // (a part seen from the front only has no back to turn: the sums for both sides change nothing on it)
  sh.fragmentShader = `${SAME}\n#ifndef DOUBLE_SIDED\n#define DOUBLE_SIDED\n#endif\nuniform float uCut; uniform float uSoft; uniform float uFull; uniform vec3 uDuoA; uniform vec3 uDuoB; uniform float uDuoCut;\n${CUT_OUT}${sh.fragmentShader}`;
  sh.vertexShader = `${SAME}\n${sh.vertexShader}`;
}

// a body in two colours; returns what puts it back, or null for one whose shader is not this one. Some materials are shared
// with others of the same model in the street: the number is there only while this figure's own meshes are drawn
export function twoColours(root, a, b) {
  const off = [];
  root?.traverse((o) => {
    if (!o.isSkinnedMesh || o.userData.ink || o.userData.shadow || ![].concat(o.material).some((m) => m.userData.form?.duo)) return;
    const before = o.onBeforeRender, after = o.onAfterRender; // (R, scene, camera, geometry, material: a mesh can have several)
    o.onBeforeRender = function (...q) { before.apply(this, q); const m = q[4], duo = m.userData.form?.duo; if (duo) { duo.a.value.copy(a); duo.b.value.copy(b); duo.cut.value = Math.max(m.alphaTest || 0, 0.3); m.uniformsNeedUpdate = true; } };
    o.onAfterRender = function (...q) { const m = q[4], duo = m.userData.form?.duo; if (duo) { duo.cut.value = -1; m.uniformsNeedUpdate = true; } after.apply(this, q); };
    off.push(() => { o.onBeforeRender = before; o.onAfterRender = after; });
  });
  return off.length ? () => { for (const f of off) f(); } : null;
}
