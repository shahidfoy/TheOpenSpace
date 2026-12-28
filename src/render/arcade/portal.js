// A ROOM BEHIND AN OPEN FRONT, on one flat pane: what you see of it is worked out for each point from where you stand, so the
// machines inside slide past one another as you walk by. A box W wide, H high and D deep, its floor at the bottom of the
// pane, all of it from one sheet (shopArt.js portalSheet); two rows stand in the middle, and maybe a glass wall in front.
import * as THREE from 'three';
import { nightSign, NIGHT } from '../osm/signLight.js';
import { SHEET, portalSheet } from './shopArt.js';

const cell = ([x, y, w, h]) => new THREE.Vector4((x + 1.5) / SHEET.w, 1 - (y + h - 1.5) / SHEET.h, (w - 3) / SHEET.w, (h - 3) / SHEET.h);
// w, h: the pane; opts: { W, H, D } the room; near: how far in its glass wall is (0: none); glass: how much the pane itself shines
export function portal(A, w, h, { W = w + 2.2, H = h + 0.35, D = 12, near = 0, glass = 0.35 } = {}) {
  const mat = new THREE.MeshBasicMaterial({ map: portalSheet(A, W, H, D) }), U = { arcBox: { value: new THREE.Vector3(W, H, D) }, arcRow: { value: new THREE.Vector4(near || -1, near + 3.6, near + 7.4, glass) }, arcDay: NIGHT };
  for (const k of ['side', 'back', 'mid', 'floor', 'ceil', 'near']) U[`arc_${k}`] = { value: cell(SHEET[k]) };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = `varying vec3 vArcP; varying vec3 vArcC;\n${sh.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
      vArcP = position + vec3(0.0, ${(h / 2).toFixed(4)}, 0.0); vArcC = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz + vec3(0.0, ${(h / 2).toFixed(4)}, 0.0);`);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', `
      varying vec3 vArcP; varying vec3 vArcC; uniform vec3 arcBox; uniform vec4 arcRow, arc_side, arc_back, arc_mid, arc_floor, arc_ceil, arc_near; uniform float arcDay;
      vec4 arcTex(vec4 c, vec2 uv, float far) { return textureLod(map, c.xy + clamp(uv, 0.0, 1.0) * c.zw, clamp(log2(max(far, 1.0) / 9.0), 0.0, 5.0)); }
      vec3 arcSee(vec3 o, vec3 d, float gone, out vec3 P, out float low) {
        vec3 far = vec3((d.x > 0.0 ? 0.5 : -0.5) * arcBox.x - o.x, (d.y > 0.0 ? arcBox.y : 0.0) - o.y, -arcBox.z - o.z) / (d + vec3(1e-6)); if (d.z > -1e-4) far.z = 1e5;
        float t = min(far.x, min(far.y, far.z)); P = o + d * t; low = 0.0; vec3 c; float y = P.y / arcBox.y, x = P.x / arcBox.x + 0.5, z = -P.z / arcBox.z, L = gone + t;
        if (t == far.x) c = arcTex(arc_side, vec2(z, y), L).rgb; else if (t == far.z) c = arcTex(arc_back, vec2(x, y), L).rgb;
        else if (d.y > 0.0) c = arcTex(arc_ceil, vec2(x, z), L).rgb; else { c = arcTex(arc_floor, vec2(x, z), L).rgb; low = 1.0; }
        c *= (0.72 + 0.28 * smoothstep(0.0, 0.5, min(y + 0.12, 1.12 - y) + low + step(1.0, y))) * (1.0 - 0.22 * z);
        for (int i = 2; i >= 0; i--) { float row = i == 2 ? arcRow.z : i == 1 ? arcRow.y : arcRow.x; if (row < 0.0 || d.z > -1e-4) continue; float k = (-row - o.z) / d.z; if (k <= 0.0 || k >= t) continue;
          vec3 q = o + d * k; vec2 uv = vec2(q.x / arcBox.x + 0.5, q.y / arcBox.y); if (abs(uv.x - 0.5) > 0.5 || uv.y > 1.0 || uv.y < 0.0) continue;
          vec4 s = arcTex(i == 0 ? arc_near : arc_mid, uv, gone + k); c = mix(c, s.rgb * (i == 2 ? 0.82 : 1.0), i == 2 ? step(0.5, s.a) : s.a); if (s.a > 0.5) low = 0.0; }
        return c;
      }
      void main() {`)
      .replace('#include <map_fragment>', `{ vec3 d = normalize(vArcP - vArcC), P, Q; float low, l2, gone = distance(vArcP, vArcC); vec3 c = arcSee(vArcP, d, gone, P, low);
        if (low > 0.5) { vec3 m = arcSee(P + vec3(0.0, 0.002, 0.0), vec3(d.x, -d.y, d.z), gone + distance(P, vArcP), Q, l2); c = mix(c, m, 0.2 + 0.45 * pow(1.0 - abs(d.y), 4.0)); } // (the floor is polished)
        float g = arcRow.w * (0.1 + 0.9 * pow(1.0 - abs(d.z), 3.0)); c = mix(c, vec3(0.62, 0.74, 0.86), g * (1.0 - arcDay)); diffuseColor.rgb = c; }`);
  };
  mat.customProgramCacheKey = () => `arcade-portal${h.toFixed(4)}`;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), nightSign(mat, 0.6)); m.name = 'arcade-portal'; return m;
}
