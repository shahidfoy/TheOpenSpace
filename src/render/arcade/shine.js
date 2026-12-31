// WHAT THE ARCADE'S ROOM IS MADE OF: gloss (plastic, chrome and lamps, all in one material), glass, and the polished floor.
// All three show what is really round them. A PROBE takes a picture of the room in all directions from one point in it; to know
// what a pane shows, the line you look along is bounced off it and followed to the room's own walls (a room is a box, so that is
// a sum, not a guess), so the lamps and screens in the glass slide past as you walk, as they do in a real one. The floor has a
// better one where there is power for it: the room drawn again, upside down, with you in it.
import * as THREE from 'three';

export const PROBE = { uEnv: { value: null }, uEnvAt: { value: new THREE.Vector3(0, 1.7, -4.4) }, uEnvLo: { value: new THREE.Vector3(-6, 0, -16.5) }, uEnvHi: { value: new THREE.Vector3(6, 3.5, 0) }, uEnvK: { value: 0 } };
// what is seen from p along r; lod: how blurred
export const SEEN = `uniform samplerCube uEnv; uniform vec3 uEnvAt, uEnvLo, uEnvHi; uniform float uEnvK;
  vec3 seen(vec3 p, vec3 r, float lod) { r += vec3(1e-5); vec3 m = max((uEnvHi - p) / r, (uEnvLo - p) / r); return textureLod(uEnv, p + r * max(0.0, min(m.x, min(m.y, m.z))) - uEnvAt, lod).rgb * uEnvK; }\n`;
const END = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

// ---- shapes with a finish: rough 0..1, metal 0..1, glow (how much light it gives). tint: takes a colour of the copy it is on
// (1: its first, 2: its second, 3: a pale one of the second, 4: paler still)
const _c = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _n = new THREE.Matrix3();
export class Parts {
  constructor() { this.pos = []; this.nor = []; this.hue = []; this.pbr = []; this.tint = []; this.at = new THREE.Matrix4(); }
  add(geo, color, [x, y, z] = [0, 0, 0], { r = [0, 0, 0], s = 1, rough = 0.32, metal = 0, glow = 0, tint = 0 } = {}) {
    const ix = geo.index?.array, P = geo.attributes.position.array, N = geo.attributes.normal.array, count = ix ? ix.length : geo.attributes.position.count, k = Array.isArray(s) ? s : [s, s, s];
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(...r)), _s.set(...k)).premultiply(this.at); _n.getNormalMatrix(_m); const flip = _m.determinant() < 0; _c.set(color);
    const a = _m.elements, b = _n.elements; // (plain numbers, as in toon.js)
    for (let i = 0; i < count; i++) { const j = flip ? i - (i % 3) + (2 - (i % 3)) : i, o = (ix ? ix[j] : j) * 3, X = P[o], Y = P[o + 1], Z = P[o + 2], U = N[o], V = N[o + 1], W = N[o + 2];
      this.pos.push(a[0] * X + a[4] * Y + a[8] * Z + a[12], a[1] * X + a[5] * Y + a[9] * Z + a[13], a[2] * X + a[6] * Y + a[10] * Z + a[14]);
      const nx = b[0] * U + b[3] * V + b[6] * W, ny = b[1] * U + b[4] * V + b[7] * W, nz = b[2] * U + b[5] * V + b[8] * W, l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; this.nor.push(nx / l, ny / l, nz / l); this.hue.push(_c.r, _c.g, _c.b); this.pbr.push(rough, metal, glow); this.tint.push(tint); }
    return this;
  }
  pair(geo, color, [x, y, z], o = {}) { const r = o.r || [0, 0, 0]; return this.add(geo, color, [x, y, z], o).add(geo, color, [-x, y, z], { ...o, r: [r[0], -r[1], -r[2]] }); }
  // list: the copies of it, each { m: Matrix4, a, b: its two colours }; none: just the one
  mesh(mat, name, list = null) {
    const g = new THREE.BufferGeometry(); for (const [n, a, k] of [['position', this.pos, 3], ['normal', this.nor, 3], ['hue', this.hue, 3], ['pbr', this.pbr, 3], ['tint', this.tint, 1]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
    if (!list) { const o = new THREE.Mesh(g, mat); o.name = name; return o; }
    const o = new THREE.InstancedMesh(g, mat, list.length); o.name = name; o.frustumCulled = false; list.forEach((c, i) => o.setMatrixAt(i, c.m));
    for (const k of ['a', 'b']) g.setAttribute(`tint${k}`, new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((c) => _c.set(c[k]).toArray())), 3)); return o;
  }
}
export function gloss() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, envMapIntensity: 0.55 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, PROBE);
    sh.vertexShader = `attribute vec3 hue, pbr, tinta, tintb; attribute float tint; varying vec3 vHue, vPbr, vAt;\n${sh.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
      vHue = tint < 0.5 ? hue : hue * (tint < 1.5 ? tinta : tint < 2.5 ? tintb : mix(tintb, vec3(1.0), tint < 3.5 ? 0.5 : 0.86)); vPbr = pbr; vec4 at4 = vec4(position, 1.0);
      #ifdef USE_INSTANCING
        at4 = instanceMatrix * at4;
      #endif
      vAt = (modelMatrix * at4).xyz;`);
    sh.fragmentShader = `varying vec3 vHue, vPbr, vAt;\n${SEEN}${sh.fragmentShader}`
      .replace('#include <color_fragment>', 'diffuseColor.rgb = vHue * (1.0 - min(1.0, vPbr.z)) * mix(0.55, 1.0, smoothstep(0.0, 0.55, vAt.y));')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vPbr.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vPbr.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = vHue * vPbr.z;')
      .replace('#include <opaque_fragment>', `{ vec3 wn = inverseTransformDirection(normal, viewMatrix), wv = normalize(cameraPosition - vAt); float f = 0.045 + 0.6 * pow(1.0 - max(0.0, dot(wn, wv)), 4.0);
        float k = (1.0 - smoothstep(0.1, 0.62, vPbr.x)) * (1.0 - min(1.0, vPbr.z)); if (k > 0.0) outgoingLight += seen(vAt, reflect(-wv, wn), 1.0 + vPbr.x * 7.0) * mix(vec3(f), vHue * 0.6, vPbr.y) * k; }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'arcade-gloss'; return m;
}

// ---- glass: hardly there where you look straight through it, a mirror where you look along it. k: how much it shows head on
export function glassPane(k = 0.1, tint = '#cfeeff') {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { ...PROBE, uK: { value: k }, uTint: { value: new THREE.Color(tint) } },
    vertexShader: 'varying vec3 vN, vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 vN, vW; uniform float uK; uniform vec3 uTint; ${SEEN}
      void main() { vec3 n = normalize(vN), v = normalize(cameraPosition - vW); float c = dot(n, v); if (c < 0.0) { n = -n; c = -c; }
        float f = uK + (0.92 - uK) * pow(1.0 - c, 4.0); vec3 s = seen(vW, reflect(-v, n), 0.6), hot = s * s; // (lamps and screens come through strongest, as they do)
        gl_FragColor = vec4(s * f + hot * f * 0.9 + uTint * 0.018, clamp(f * 0.8 + 0.025, 0.0, 0.9)); ${END} }` });
}

// ---- the floor. light: the light and the shade that stands on it, painted once (room.js); shine: how polished it is
export function floorShine(map, light, repeat, shine, mirror) {
  return new THREE.ShaderMaterial({ uniforms: { ...PROBE, uMap: { value: map }, uLight: { value: light }, uRep: { value: repeat }, uShine: { value: shine }, uLow: { value: mirror?.target.texture || null }, uTo: { value: mirror?.to || new THREE.Matrix4() } }, defines: mirror ? { MIRROR: '' } : {},
    vertexShader: 'varying vec3 vW; varying vec2 vUv; varying vec4 vLow; uniform mat4 uTo; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vLow = uTo * w; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 vW; varying vec2 vUv; varying vec4 vLow; uniform sampler2D uMap, uLight, uLow; uniform vec2 uRep; uniform float uShine; ${SEEN}
      void main() { vec3 t = texture2D(uMap, vUv * uRep).rgb, l = texture2D(uLight, vUv).rgb * 2.0, v = normalize(cameraPosition - vW), s; float f = uShine + (0.8 - uShine) * pow(1.0 - max(0.0, v.y), 4.0);
      #ifdef MIRROR
        vec2 q = vLow.xy / vLow.w; float o = 0.0016; s = textureLod(uLow, q, 0.6).rgb * 0.4; for (int i = 0; i < 4; i++) s += textureLod(uLow, q + vec2(i < 2 ? -o : o, (i & 1) == 0 ? -o * 2.0 : o * 2.0), 1.4).rgb * 0.15;
      #else
        s = seen(vW, reflect(-v, vec3(0.0, 1.0, 0.0)), 2.0);
      #endif
        f *= mix(0.45, 1.0, smoothstep(0.05, 0.3, dot(t, vec3(0.33)))); gl_FragColor = vec4(t * l * (1.0 - f * 0.55) + s * f, 1.0); ${END} }` });
}
// the room as the floor has it: drawn from under it
export class Mirror {
  constructor(scale = 0.5) { this.scale = scale; this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.to = new THREE.Matrix4(); this.cam = new THREE.PerspectiveCamera(); this.cam.matrixAutoUpdate = false; this.size = new THREE.Vector2(); }
  draw(renderer, scene, cam, hide) {
    renderer.getDrawingBufferSize(this.size).multiplyScalar(this.scale).floor(); if (this.size.x < 2) return; if (this.target.width !== this.size.x || this.target.height !== this.size.y) this.target.setSize(this.size.x, this.size.y);
    cam.updateMatrixWorld(); const V = this.cam, up = _v.set(0, 1, 0).applyQuaternion(cam.quaternion), at = _p.set(0, 0, -1).applyQuaternion(cam.quaternion).add(cam.position); V.position.set(cam.position.x, -cam.position.y, cam.position.z); V.up.set(up.x, -up.y, up.z); at.y = -at.y;
    V.lookAt(at); V.updateMatrix(); V.updateMatrixWorld(true); V.near = cam.near; V.far = cam.far; V.projectionMatrix.copy(cam.projectionMatrix); V.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
    this.to.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(V.projectionMatrix).multiply(V.matrixWorldInverse);
    const was = renderer.getRenderTarget(), seen = hide.map((o) => o.visible); for (const o of hide) o.visible = false; renderer.setRenderTarget(this.target); renderer.clear(); renderer.render(scene, V); renderer.setRenderTarget(was); hide.forEach((o, i) => { o.visible = seen[i]; });
  }
  dispose() { this.target.dispose(); }
}
// the picture of the room all round, and the light it gives things (scene.environment)
export class Probe {
  constructor(size = 256) { this.size = size; this.target = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.cam = new THREE.CubeCamera(0.1, 60, this.target); this.face = 0; }
  // (a stand-in at first, of the same kind, so that nothing is compiled twice)
  stand(renderer, scene, color) { const s = new THREE.Scene(); s.background = new THREE.Color(color); this.pm = new THREE.PMREMGenerator(renderer); this.env = this.pm.fromScene(s, 0, 0.1, 10, { size: 256 }); scene.environment = this.env.texture; }
  take(renderer, scene, hide) {
    const seen = hide.map((o) => o.visible); for (const o of hide) o.visible = false; PROBE.uEnvK.value = 0; PROBE.uEnv.value = null; this.cam.position.copy(PROBE.uEnvAt.value); this.cam.update(renderer, scene);
    const old = this.env; this.env = this.pm.fromScene(scene, 0, 0.1, 60, { size: 256, position: PROBE.uEnvAt.value }); scene.environment = this.env.texture; old?.dispose(); hide.forEach((o, i) => { o.visible = seen[i]; });
    PROBE.uEnv.value = this.target.texture; PROBE.uEnvK.value = 1;
  }
  dispose() { if (PROBE.uEnv.value === this.target.texture) { PROBE.uEnv.value = null; PROBE.uEnvK.value = 0; } this.target.dispose(); this.env?.dispose(); this.pm?.dispose(); }
}
