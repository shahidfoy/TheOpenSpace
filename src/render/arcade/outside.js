// THE STREET THROUGH THE DOORS: not a picture of it but the city itself, going on out there. Whenever the glass front is in view
// the city takes its step (its cars, people, lights and weather) and is drawn from where your eye would be, were the room
// really in that building: so it moves behind the frames as you walk, and what goes by is what you meet when you step out.
//   out.draw(dt, cam, always): cam in the room; out.pane: the opening itself, which shows it. The glass before it: room.js
// Only what is seen through the opening is drawn, and nothing at all while you look the other way.
import * as THREE from 'three';

export const DOOR = { w: 4.8, h: 2.7 };
const CORNERS = [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([x, y]) => new THREE.Vector4(x * DOOR.w / 2, y * DOOR.h, 0, 1));
const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
const _m = new THREE.Matrix4(), _v = new THREE.Vector4(), _s = new THREE.Vector3(), _n = new THREE.Vector3(), _p = new THREE.Vector3(), _plane = new THREE.Plane();

// how much of the picture the opening takes up: [x0, y0, x1, y1] in -1..1, or null when it is out of sight
export function span(viewProjection) {
  let x0 = 1, y0 = 1, x1 = -1, y1 = -1, behind = 0;
  for (const c of CORNERS) { _v.copy(c).applyMatrix4(viewProjection); if (_v.w < 0.05) { behind++; continue; } const x = _v.x / _v.w, y = _v.y / _v.w; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (behind === 4) return null; if (behind) return [-1, -1, 1, 1];
  x0 = Math.max(-1, x0 - 0.02); y0 = Math.max(-1, y0 - 0.02); x1 = Math.min(1, x1 + 0.02); y1 = Math.min(1, y1 + 0.02); return x1 - x0 > 0.01 && y1 - y0 > 0.01 ? [x0, y0, x1, y1] : null;
}
// a camera's projection, with its near plane laid along `plane` (in the camera's own space): nothing on this side of it is drawn
export function clipTo(projection, plane) {
  const e = projection.elements, a = plane.normal, x = (Math.sign(a.x) + e[8]) / e[0], y = (Math.sign(a.y) + e[9]) / e[5], w = (1 + e[10]) / e[14], k = 2 / (a.x * x + a.y * y - a.z + plane.constant * w);
  e[2] = a.x * k; e[6] = a.y * k; e[10] = a.z * k + 1; e[14] = plane.constant * k; return projection;
}

export class Outside {
  // place(): where the opening is in the city, as a Matrix4; every: draw one frame in so many
  constructor(view, place, { w = 1280, h = 720, every = 1 } = {}) {
    this.view = view; this.place = place; this.every = every; this.n = 0; this.owed = 0; this.to = new THREE.Matrix4(); this.gain = { value: 1 };
    this.target = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType });
    this.pane = new THREE.Mesh(new THREE.PlaneGeometry(DOOR.w, DOOR.h), new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uMap: { value: this.target.texture }, uTo: { value: this.to }, uGain: this.gain },
      vertexShader: 'varying vec4 vAt; uniform mat4 uTo; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vAt = uTo * w; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: 'varying vec4 vAt; uniform sampler2D uMap; uniform float uGain; void main() { gl_FragColor = vec4(min(texture2D(uMap, clamp(vAt.xy / vAt.w, 0.0, 1.0)).rgb * uGain, vec3(8.0)), 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
    this.pane.name = 'arcade-street'; this.pane.position.set(0, DOOR.h / 2, 0);
  }
  draw(dt, cam, always = false) {
    this.owed = Math.min(0.1, this.owed + dt); cam.updateMatrixWorld(); const at = span(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); if (!at || (!always && ++this.n % this.every)) return false;
    const V = this.view, R = V.app.renderer, C = V.camera, was = { p: C.position.clone(), q: C.quaternion.clone(), near: C.near, far: C.far, fov: C.fov, aspect: C.aspect }, M = this.place(), eye = cam.matrixWorld.clone(), inv = cam.matrixWorldInverse.clone(), fov = cam.fov, aspect = cam.aspect;
    try {
      // the city's own camera goes out there, and all of the city goes by where it is
      C.fov = fov; C.aspect = aspect; _m.multiplyMatrices(M, eye).decompose(C.position, C.quaternion, _s); C.updateMatrixWorld();
      V.updateWorld(this.owed, C.getWorldDirection(new THREE.Vector3()), V.groundHeight(), false); this.owed = 0;
      C.near = 0.1; C.updateProjectionMatrix(); const [x0, y0, x1, y1] = at, a = 2 / (x1 - x0), b = 2 / (y1 - y0);
      C.projectionMatrix.premultiply(_m.set(a, 0, 0, -(x0 + x1) / 2 * a, 0, b, 0, -(y0 + y1) / 2 * b, 0, 0, 1, 0, 0, 0, 0, 1)); // (only the part of the picture with the opening in it)
      this.to.copy(BIAS).multiply(C.projectionMatrix).multiply(inv);
      C.updateMatrixWorld(); _n.set(0, 0, 1).transformDirection(M); _plane.setFromNormalAndCoplanarPoint(_n, _p.setFromMatrixPosition(M)).applyMatrix4(C.matrixWorldInverse); clipTo(C.projectionMatrix, _plane); C.projectionMatrixInverse.copy(C.projectionMatrix).invert();
      this.gain.value = V.look.exposure || 1; const old = R.getRenderTarget(); R.setRenderTarget(this.target); R.clear(); R.render(V.scene, C); R.setRenderTarget(old);
    } finally { C.position.copy(was.p); C.quaternion.copy(was.q); C.near = was.near; C.far = was.far; C.fov = was.fov; C.aspect = was.aspect; C.updateProjectionMatrix(); C.updateMatrixWorld(); }
    return true;
  }
  dispose() { this.target.dispose(); } // (the pane goes with the room)
}
