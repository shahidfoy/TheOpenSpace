import * as THREE from 'three';
import { isGoddess, loadGoddess } from './goddess.js';

// THE SCULPTED RYFTS as the game draws them. Each is one skinned mesh out of public/ryfts (made by scripts/ryft-sculpt),
// with its shading already worked out for every corner, and one more pass of it in ink round the outside.
//   await loadRyft('shadling')        once; then
//   const m = bodyOf('shadling', { color, look })     m.mesh, m.ink (both into the scene), m.bone.<name>, m.set(uniform, value)
// What it is made of, by number (kit.mjs): flesh, shell (the pale masks and plates), metal, glow (its own light), cloth, paint, bone, eye.
export const U_TIME = { value: 0 };
const kept = new Map(), base = () => import.meta.env?.BASE_URL || './';
export const ryftReady = (k) => kept.get(k)?.geo || null;
// (some of the great ones are not sculpted but made from our VRoid people: goddess.js. Their sculptures are there should those not come)
export function loadRyft(k, sculpted = false, color = undefined) { if (isGoddess(k) && !sculpted) return loadGoddess(k, color).then(() => null).catch((e) => { console.warn(e); return loadRyft(k, true); }); if (!kept.has(k)) { const e = {}; kept.set(k, e); e.wait = fetch(`${base()}ryfts/${k}.bin`).then((r) => { if (!r.ok) throw new Error(`ryft ${k}: ${r.status}`); return r.arrayBuffer(); }).then((b) => { Object.assign(e, read(b)); return e; }).catch((x) => { kept.delete(k); throw x; }); } return kept.get(k).wait; }
function read(buf) {
  const L = new DataView(buf).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, L))), n = H.n; let o = 4 + L; const g = new THREE.BufferGeometry();
  const q = new Int16Array(buf, o, n * 3), p = new Float32Array(n * 3); for (let i = 0; i < p.length; i++) p[i] = q[i] / 32767 * H.s; o += n * 6; g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const some = (T, size, norm) => { const a = new T(buf.slice(o, o + n * size)); o += n * size; return new THREE.BufferAttribute(a, size, norm); };
  const four = (norm) => { const a = new Int8Array(buf, o, n * 3), b = new Int8Array(n * 4); o += n * 3; for (let i = 0; i < n; i++) { b[i * 4] = a[i * 3]; b[i * 4 + 1] = a[i * 3 + 1]; b[i * 4 + 2] = a[i * 3 + 2]; } return new THREE.BufferAttribute(b, 4, norm); };
  g.setAttribute('normal', four(true)); g.setAttribute('aSoft', four(true)); g.setAttribute('skinIndex', some(Uint8Array, 4, false)); g.setAttribute('skinWeight', some(Uint8Array, 4, true)); g.setAttribute('aM', some(Uint8Array, 4, false));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf.slice(o, o + H.i * 2)), 1)); g.computeBoundingSphere(); return { geo: g, bones: H.bones };
}
const PALE = { flesh: 0x15111f, shell: 0xd8cbb8, metal: 0xb98a45, cloth: 0x2a2340, paint: 0x6a4ab0, bone: 0xcfc2a8 }, C = (x) => new THREE.Color(x);
const VERT = (ink) => `#include <common>
  #include <skinning_pars_vertex>
  uniform float uT, uIce, uInk; attribute vec3 aSoft; attribute vec4 aM; varying vec3 vN, vV, vP, vW; varying vec3 vB, vS; flat varying float vM;
  void main(){
    #include <skinbase_vertex>
    vec3 transformed = position, objectNormal = ${ink ? 'aSoft' : 'normal'};
    ${ink ? '' : 'objectNormal = (bindMatrixInverse * (skinWeight.x * boneMatX + skinWeight.y * boneMatY + skinWeight.z * boneMatZ + skinWeight.w * boneMatW) * bindMatrix * vec4(objectNormal, 0.0)).xyz;'}
    ${ink ? 'mat4 sm = bindMatrixInverse * (skinWeight.x * boneMatX + skinWeight.y * boneMatY + skinWeight.z * boneMatZ + skinWeight.w * boneMatW) * bindMatrix; objectNormal = mat3(sm) * objectNormal;' : ''}
    #include <skinning_vertex>
    vP = position; vB = vec3(aM.y / 255.0, (aM.z - 128.0) / 127.0, aM.w / 255.0); vM = floor(aM.x + 0.5);
    vec4 mv = modelViewMatrix * vec4(transformed, 1.0); vN = normalize(normalMatrix * objectNormal); ${ink ? 'vS = vN;' : 'vS = normalize(normalMatrix * (bindMatrixInverse * (skinWeight.x * boneMatX + skinWeight.y * boneMatY + skinWeight.z * boneMatZ + skinWeight.w * boneMatW) * bindMatrix * vec4(aSoft, 0.0)).xyz);'} vW = normalize(mat3(modelMatrix) * objectNormal);
    ${ink ? 'mv.xyz += vN * uInk * clamp(-mv.z * 0.0021, 0.008, 0.075);' : ''}
    vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`;
const DARK = 'float h(vec3 p){ return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.5); }';
function skin(color, look) {
  const P = { ...PALE, ...look.pal }, c = C(color);
  return new THREE.ShaderMaterial({
    uniforms: { uT: U_TIME, uCol: { value: c }, uPal: { value: [C(P.flesh), C(P.shell), C(P.metal), c, C(P.cloth), C(P.paint), C(P.bone), c] }, uDeep: { value: C(P.deep ?? 0x2b1f4a) }, uFlash: { value: 0 }, uIce: { value: 0 }, uMark: { value: 0 }, uGone: { value: 0 }, uHeat: { value: 0 }, uFine: { value: 1 / (look.size || 1) }, uGlow: { value: look.glow ?? 1 }, uHide: { value: look.hide || 0 }, uCrack: { value: look.crack ?? 2.6 }, uVein: { value: look.vein ?? 0.5 }, uWet: { value: look.wet ?? 0.8 } },
    vertexShader: VERT(false),
    fragmentShader: `uniform vec3 uCol, uDeep, uPal[8]; uniform float uT, uFlash, uIce, uMark, uGone, uHeat, uFine, uGlow, uHide, uCrack, uVein, uWet; varying vec3 vN, vV, vP, vW; varying vec3 vB, vS; flat varying float vM; ${DARK}
      // cells: how far to the nearest heart (x), how near the seam between two of them (y), and which one it is (z)
      vec3 cells(vec3 p){ vec3 i = floor(p - 0.5), f = p - i; vec2 d = vec2(9.0); float id = 0.0; for (int k = 0; k < 8; k++) { vec3 o = vec3(float(k & 1), float((k >> 1) & 1), float((k >> 2) & 1)), c = i + o, r = o + 0.5 + (vec3(h(c), h(c + 7.3), h(c + 3.1)) - 0.5) * 0.7 - f; float q = dot(r, r); if (q < d.x) { d.y = d.x; d.x = q; id = h(c + 1.7); } else if (q < d.y) d.y = q; } d = sqrt(d); return vec3(d.x, d.y - d.x, id); }
      float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y), mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
      void main(){
        vec3 q = vP * uFine; float dis = n3(q * 9.0) * 0.7 + h(floor(q * 40.0)) * 0.3; if (dis < uGone * 1.02) discard;
        vec3 n = normalize(vN), v = normalize(vV), w = normalize(vW); float ao = vB.x, edge = vB.y, tip = vB.z; int m = int(vM + 0.5);
        if (m == 0 || m == 1 || m == 6) n = normalize(mix(n, normalize(vS), 0.38 * (1.0 - smoothstep(0.1, 0.35, abs(edge))))); // (the large forms as they were meant, not the facets of them)
        vec3 base = uPal[m]; float px = length(fwidth(q)), seam = 0.0, lit = 0.0, hot = clamp(uHeat, 0.0, 1.6);
        // a hide: scales, each with a shaded foot and a shade of its own. Old ivory: a few long cracks, and when it winds up what is inside shows through them
        if (m == 0 && uHide > 0.0) { vec3 c = cells(q * uHide * vec3(1.0, 0.72, 1.0)); float far = 1.0 - smoothstep(0.1, 0.3, px * uHide); seam = (1.0 - smoothstep(0.05, 0.16, c.y)) * far; base *= mix(1.0, 0.78 + 0.5 * c.z, far); lit = smoothstep(0.42, 0.1, c.x) * far * 0.16; }
        if ((m == 1 || m == 6) && uCrack > 0.0) { vec3 c = cells(q * uCrack + n3(q * uCrack * 3.0) * 0.35); float far = 1.0 - smoothstep(0.06, 0.2, px * uCrack); seam = (1.0 - smoothstep(0.012, 0.03 + px * uCrack, c.y)) * smoothstep(0.42, 0.56, n3(q * uCrack * 0.8 + 4.0)) * far; }
        if (m == 5) base *= 0.9 + 0.2 * n3(q * 5.0); float f = 1.0 - max(0.0, dot(n, v));
        // the light: high, over the left shoulder of whoever looks. Three tones with a hard edge between them, and none where it is hemmed in
        float l = dot(n, normalize(vec3(-0.45, 0.72, 0.52))) * 0.62 + w.y * 0.3 + (n3(q * 6.0) - 0.5) * 0.1; l -= (1.0 - ao) * 0.95;
        float aa = fwidth(l) * 0.8 + 0.01, t1 = smoothstep(-0.13 - aa, -0.13 + aa, l), t2 = smoothstep(0.34 - aa, 0.34 + aa, l);
        vec3 dark = base * mix(uDeep, uCol, 0.16) * 1.35 + uDeep * 0.045, c = mix(dark, base * 0.56, t1); c = mix(c, base * 0.84, t2); if (m == 1 || m == 6) c *= mix(vec3(0.66, 0.56, 0.6), vec3(1.0), smoothstep(0.3, 0.62, n3(q * vec3(7.0, 3.0, 7.0)) * 0.55 + ao * 0.45)); // (old ivory: stained where it is sheltered)
        c *= mix(0.42, 1.0, smoothstep(0.12, 0.62, ao));
        c += base * lit * t1; c *= 1.0 - seam * (m == 0 ? 0.55 : 0.7); if (m == 1 || m == 6) c += uCol * seam * (0.12 + 1.5 * hot);
        if (m == 0 || m == 4) { float g = abs(n3(q * 2.6 + vec3(0.0, -uT * 0.18, 0.0)) - 0.5); c += uCol * uVein * (1.0 - smoothstep(0.0, 0.035 + 0.02 * hot, g)) * (0.1 + 0.75 * hot) * (0.5 + 0.5 * sin(uT * 2.3 - q.y * 5.0)) * smoothstep(0.35, 0.65, ao); } // (what runs in it)
        if (m == 2) { // metal: a dark band and a bright one, as they are drawn
          float b = n.y * 0.75 + n.x * 0.35 + 0.1 * sin(q.y * 9.0); c = base * mix(vec3(0.16, 0.12, 0.2), vec3(0.62), smoothstep(-0.28, -0.22, b)); c = mix(c, base * 1.25 + 0.06, smoothstep(0.3, 0.34, b)); c = mix(c, vec3(1.0, 0.94, 0.8), smoothstep(0.62, 0.65, b) * (1.0 - smoothstep(0.78, 0.81, b))); c *= mix(0.35, 1.0, ao); }
        if (m == 0) { float s = smoothstep(0.55, 0.58, pow(max(0.0, dot(n, normalize(v + vec3(-0.3, 0.9, 0.3)))), 14.0)); c += (uDeep * 0.9 + uCol * 0.12) * s * ao * uWet; } // (wet, where the light finds it)
        if (m == 4) c *= 0.9 + 0.1 * step(0.5, fract(q.y * 3.0 + n3(q * 3.0) * 2.0));
        // ink in the creases, chipped light along the edges
        float ink = smoothstep(0.16, 0.5, -edge); c *= 1.0 - 0.72 * ink; c += (base * 0.5 + 0.1) * smoothstep(0.3, 0.62, edge) * (m == 0 || m == 4 ? 0.3 : 0.5) * (0.35 + 0.65 * t1);
        // its own light: it burns toward the points, breathes in the seams, and falls on whatever is round them
        float beat = 0.82 + 0.18 * sin(uT * 3.1 - q.y * 2.0);
        float burn = smoothstep(0.5 - 0.2 * hot, 1.0, tip); c = mix(c, uCol * (0.75 + 0.55 * step(0.8 - 0.2 * hot, tip)) * (1.0 + 0.15 * hot), burn * 0.92);
        c += uCol * (1.0 - ao) * (1.0 - t2) * (0.03 + 0.14 * hot);
        if (m == 3) { float k = pow(1.0 - f, 1.4); c = mix(uCol * 0.85, mix(uCol, vec3(1.0), 0.55) * 1.55, smoothstep(0.25, 0.85, k)) * beat * (1.0 + 0.9 * hot) * uGlow; }
        if (m == 7) c = mix(uCol, vec3(1.0), 0.62) * (1.9 + 1.2 * hot) * uGlow;
        // the edge of it against the night
        float rim = smoothstep(0.66, 0.72, f) * step(0.22, ao) * (0.35 + 0.65 * smoothstep(-0.25, 0.5, n.y)); if (m != 3 && m != 7) c += uCol * rim * (0.45 + 0.3 * hot);
        c = mix(c, vec3(0.3, 0.72, 0.98) * (0.3 + 0.5 * t1 + 0.5 * t2 + 1.1 * step(0.68, f)), uIce * 0.85);
        c = mix(c, vec3(1.3, 0.35, 0.8), uMark * step(0.6, f) * (0.6 + 0.4 * sin(uT * 9.0)));
        c = mix(c, vec3(1.9), uFlash);
        c += uCol * 2.6 * (1.0 - smoothstep(uGone * 1.02, uGone * 1.02 + 0.07, dis)) * step(0.001, uGone);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
}
function inked(color, U) {
  return new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { ...U, uInk: { value: 1 }, uLine: { value: C(0x07050d).lerp(C(color), 0.05) } }, vertexShader: VERT(true),
    fragmentShader: `uniform vec3 uLine; uniform float uGone, uIce, uFine; varying vec3 vP; ${DARK} void main(){ if (uGone > 0.02 && h(floor(vP * uFine * 40.0)) < uGone * 1.6) discard; gl_FragColor = vec4(mix(uLine, vec3(0.05, 0.2, 0.35), uIce), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
}
export function bodyOf(k, color, look = {}) {
  const e = kept.get(k); if (!e?.geo) return null; const bone = {}, all = e.bones.map(([n, p, x, y, z]) => { const b = new THREE.Bone(); b.name = n; bone[n] = b; b.userData.at = new THREE.Vector3(x, y, z); return b; });
  e.bones.forEach(([, p], i) => { const b = all[i], a = b.userData.at; if (p < 0) b.position.copy(a); else { all[p].add(b); b.position.copy(a).sub(all[p].userData.at); } b.userData.rest = b.position.clone(); });
  const mat = skin(color, look), ink = inked(color, mat.uniforms), skel = new THREE.Skeleton(all), root = new THREE.Group(); root.add(...all.filter((b) => !b.parent)); root.updateMatrixWorld(true); skel.calculateInverses();
  const make = (M) => { const m = new THREE.SkinnedMesh(e.geo, M); m.frustumCulled = false; m.bindMode = 'attached'; root.add(m); m.bind(skel, new THREE.Matrix4()); return m; }, mesh = make(mat), line = make(ink); mesh.castShadow = true; line.renderOrder = 1; mesh.name = `ryft-body-${k}`; line.name = 'ryft-ink';
  return { root, mesh, ink: line, bone, mat, uniforms: mat.uniforms, dispose() { mat.dispose(); ink.dispose(); skel.dispose(); } };
}
