import * as THREE from 'three';
import { punkAtlas, rng } from '../art/punkArt.js';
import { NEON_GLSL, NEON_U } from './shading/neon.js';

// SHIBUYA'S PASTE-UPS: layered gig bills, manga sheets, wanted posters and die-cut stickers on the lanes' walls at
// eye level (docs/SHIBUYA_PUNK_PLAN.md, A2). They go where the survey hung things flat on the real walls
// (scripts/plateau/shopfronts.mjs: awnings, noren, lanterns, cloth valances), beside the shop and clear of its door:
// a cluster of posters pasted over each other, stickers on top. One instanced quad from the punk atlas
// (src/render/art/punkArt.js), lit like the street, so it is a printed thing: dark at night, never glowing,
// but it takes the colour of the signs near it. Printed cheaply too: its red plate sits a little off the others, down the
// game's one falling line (as the signs', signs.js).

// the wall-hung shop items: type → how far out of the wall it was placed, and the height offset it was stored with
const ON_WALL = { 19: [0.05, -0.25], 20: [0.05, -0.25], 21: [0.04, 0], 25: [0.04, 0], 34: [0.02, -0.25] };

export class PasteUps {
  constructor(items, quality = 'medium') {
    this.group = new THREE.Group();
    this.group.name = 'plateau-pasteups';
    const A = punkAtlas(quality), posters = A.pieces.filter((p) => p.kind === 'poster'), stickers = A.pieces.filter((p) => p.kind === 'sticker');
    const tex = new THREE.CanvasTexture(A.canvas);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const mat = new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5, side: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    mat.name = 'pasteups';
    // each instance's corner of the atlas (u0, v0, du, dv) in its own attribute
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, NEON_U);
      sh.vertexShader = 'attribute vec4 aRect; varying vec4 vRect; varying vec3 vPw; varying vec3 vNw; varying float vDist;\n' + sh.vertexShader
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = aRect.xy + uv * aRect.zw; vRect = aRect;')
        .replace('#include <project_vertex>', `#include <project_vertex>
          vec4 wpP = modelMatrix * instanceMatrix * vec4(transformed, 1.0); vPw = wpP.xyz; vDist = -mvPosition.z;
          vNw = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);`);
      sh.fragmentShader = sh.fragmentShader
        .replace('void main() {', `varying vec4 vRect; varying vec3 vPw; varying vec3 vNw; varying float vDist;\n${NEON_GLSL.replace(/vec3 signGlow[\s\S]*$/, '')}\nvoid main() {`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          { vec2 q = clamp(vMapUv + vec2(-0.0035, 0.0165) * vRect.zw, vRect.xy + 0.004 * vRect.zw, vRect.xy + 0.996 * vRect.zw);
            vec4 off = texture2D(map, q); if (off.a > 0.9) diffuseColor.r = off.r; }`)
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n  reflectedLight.indirectDiffuse += diffuseColor.rgb * neonLight(vPw, vNw) * 0.4; // (white paper right under a lit awning: held back, or it glares)');
    };
    mat.customProgramCacheKey = () => 'pasteups2';
    const keep = quality === 'mobile' || quality === 'low' ? 0.3 : 0.65;
    const out = []; // [x, y, z, rotY, roll, w, h, piece]
    const taken = new Set(), cell = (x, z) => `${Math.round(x / 1.6)},${Math.round(z / 1.6)}`;
    for (let i = 0; i + 5 < items.length; i += 6) {
      const type = items[i], spec = ON_WALL[type];
      if (!spec) continue;
      const R = rng(Math.floor(items[i + 5] * 1e6) + i);
      if (R() > keep) continue;
      const rot = items[i + 3], nx = Math.sin(rot), nz = Math.cos(rot), tx = nz, tz = -nx; // (out of the wall, and along it)
      const wx = items[i + 1] - nx * spec[0], wz = items[i + 2] - nz * spec[0], ground = items[i + 4] - spec[1];
      // to one side of the shop's middle (its door and glass), up to a couple of metres along
      const side = R() < 0.5 ? -1 : 1, along = side * (1.3 + R() * 1.1);
      const cx = wx + tx * along, cz = wz + tz * along, key = cell(cx, cz);
      if (taken.has(key)) continue;
      taken.add(key);
      // a few posters overlapping, each a little turned, then stickers over them
      const n = 1 + Math.floor(R() * 3);
      for (let k = 0; k < n; k++) {
        const P = posters[Math.floor(R() * posters.length)], h = 0.95 + R() * 0.35;
        out.push([cx + tx * (k - (n - 1) / 2) * 0.42, ground + 1.05 + h / 2 + (R() - 0.5) * 0.2, cz + tz * (k - (n - 1) / 2) * 0.42, rot, (R() - 0.5) * 0.12, h * P.aspect, h, P, 0.012 + k * 0.004]);
      }
      const s = Math.floor(R() * 4);
      for (let k = 0; k < s; k++) {
        const S = stickers[Math.floor(R() * stickers.length)], sz = 0.2 + R() * 0.22;
        out.push([cx + tx * (R() - 0.5) * (n * 0.5 + 0.6), ground + 0.8 + R() * 1.4, cz + tz * (R() - 0.5) * (n * 0.5 + 0.6), rot, (R() - 0.5) * 0.9, sz, sz, S, 0.03]);
      }
    }
    this.count = out.length;
    if (!out.length) return;
    const geo = new THREE.PlaneGeometry(1, 1);
    const rect = new Float32Array(out.length * 4);
    const mesh = new THREE.InstancedMesh(geo, mat, out.length);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), s = new THREE.Vector3();
    out.forEach(([x, y, z, ry, roll, w, h, P, lift], j) => {
      q.setFromEuler(e.set(0, ry, roll));
      M.compose(p.set(x + Math.sin(ry) * lift, y, z + Math.cos(ry) * lift), q, s.set(w, h, 1));
      mesh.setMatrixAt(j, M);
      rect.set([P.u0, P.v0, P.u1 - P.u0, P.v1 - P.v0], j * 4);
    });
    geo.setAttribute('aRect', new THREE.InstancedBufferAttribute(rect, 4));
    mesh.frustumCulled = false; // (spread over the whole zone: one draw)
    mesh.receiveShadow = true;
    this.group.add(mesh);
    this.mesh = mesh;
  }
}
