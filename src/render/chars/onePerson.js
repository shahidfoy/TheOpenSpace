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
export const sameText = (t) => (t.includes(SAME) ? t.replace(/^#define (OPAQUE|DOUBLE_SIDED|USE_ALPHATEST) *\n/gm, '') : t);
export function oneForAll(sh, m) {
  tint(sh, m);
  const own = (m.userData.form ||= {});
  // (MToon's own copy of the number, not the material's: MToon passes it on only when it is updated, which the people of
  // the street never are. Their cut-outs have always been drawn solid; cut for real, some of them lose a coat)
  Object.defineProperty((own.cut ||= {}), 'value', { configurable: true, enumerable: true, get: () => (m.alphaTest > 0 ? m.uniforms.alphaTest.value : 0) });
  Object.defineProperty((own.full ||= {}), 'value', { configurable: true, enumerable: true, get: () => (m.transparent || m.blending !== THREE.NormalBlending ? 0 : 1) });
  sh.uniforms.uCut = own.cut; sh.uniforms.uFull = own.full;
  const put = (a, b) => { const was = sh.fragmentShader; sh.fragmentShader = was.replace(a, () => b); if (sh.fragmentShader === was) console.warn('one for all: MToon has changed, no', String(a)); };
  put('#include <alphatest_fragment>', 'if (uCut > 0.0 && diffuseColor.a < uCut) discard;');
  put(/#ifdef OPAQUE\s+diffuseColor\.a = 1\.0;\s+#endif/, 'if (uFull > 0.5) diffuseColor.a = 1.0;');
  // (a part seen from the front only has no back to turn: the sums for both sides change nothing on it)
  sh.fragmentShader = `${SAME}\n#ifndef DOUBLE_SIDED\n#define DOUBLE_SIDED\n#endif\nuniform float uCut; uniform float uFull;\n${sh.fragmentShader}`;
  sh.vertexShader = `${SAME}\n${sh.vertexShader}`;
}
