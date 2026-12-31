import * as THREE from 'three';
import { bootJob } from '../bootJobs.js';
import { DETAIL_FRAG } from './waterShaders.js';
import { N_DETAIL, detailWaves, seaVariance } from './seaState.js';

// THE SMALL WAVES: two squares of water (48 m and 7 m wide) that repeat without a seam, each the sum of a few dozen real
// waves running with the wind at the speed their length gives them, worked out afresh every frame in one small pass
// each. The water reads its fine slopes from them; their mip levels give how rough the water is where it's too far off
// to see the waves themselves (the sun's glitter).
export const TILE_A = 48.3, TILE_B = 7.1;
const TAU = Math.PI * 2;

export class WaterDetail {
  constructor(size = 256) {
    const rt = () => {
      const t = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
      t.texture.anisotropy = 4;
      return t;
    };
    this.a = rt(); this.b = rt();
    this.U = { uN: { value: Array.from({ length: N_DETAIL }, () => new THREE.Vector4()) }, uTile: { value: 1 } };
    this.scene = new THREE.Scene();
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: this.U, fragmentShader: DETAIL_FRAG(N_DETAIL), depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    })));
    this.scene.children[0].frustumCulled = false;
    this.cam = new THREE.Camera();
    this.setWind(5, 250);
  }
  setWind(U, from) {
    const v = seaVariance(U);
    this.wa = detailWaves(TILE_A, 13, 1.7, v * 0.45, from, 4711);
    this.wb = detailWaves(TILE_B, 2.4, 0.13, v * 0.6, from, 1213);
  }
  render(renderer, t) {
    const prev = renderer.getRenderTarget(), auto = renderer.autoClear, xr = renderer.xr.enabled;
    renderer.autoClear = false; renderer.xr.enabled = false;
    for (const [rt, W] of [[this.a, this.wa], [this.b, this.wb]]) {
      W.n.forEach(([nx, nz, w, ph, s], i) => this.U.uN.value[i].set(nx, nz, (ph - w * t) % TAU, s));
      renderer.setRenderTarget(rt);
      renderer.render(this.scene, this.cam);
    }
    renderer.setRenderTarget(prev); renderer.autoClear = auto; renderer.xr.enabled = xr;
  }
}

// the foam (bootMaps.js), none until it has been worked out
export function foamTexture(n = 512) {
  const t = new THREE.DataTexture(null, n, n, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4;
  bootJob({ foam: n }).then(({ foam }) => { t.image.data = foam; t.needsUpdate = true; });
  return t;
}

// THE CITY IN THE WATER: the buildings, bridges and trees round you drawn once more from below the water's surface, small
// and only every few frames, for calm rivers, docks and lakes near you. Where nothing stands the picture is empty, and
// the water shows the sky.
const _c = new THREE.Vector3(), _t = new THREE.Vector3(), _plane = new THREE.Plane(), _clip = new THREE.Vector4(), _q = new THREE.Vector4(), _size = new THREE.Vector2(), _col = new THREE.Color();
export class WaterMirror {
  constructor() {
    this.rt = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, generateMipmaps: false });
    this.cam = new THREE.PerspectiveCamera();
    this.M = new THREE.Matrix4();
  }
  // scene: drawn with only `show` (top-level objects) visible; y: the water's level
  render(renderer, scene, show, camera, y, scale) {
    renderer.getDrawingBufferSize(_size);
    const w = Math.max(16, Math.round(_size.x * scale)), h = Math.max(16, Math.round(_size.y * scale)), cam = this.cam;
    if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);
    camera.updateMatrixWorld();
    _c.setFromMatrixPosition(camera.matrixWorld);
    camera.getWorldDirection(_t).add(_c);
    cam.position.set(_c.x, 2 * y - _c.y, _c.z);
    cam.up.set(0, 1, 0).applyQuaternion(camera.quaternion); cam.up.y *= -1; // (mirrored, the picture hangs upside down)
    cam.up.negate();
    _t.y = 2 * y - _t.y;
    cam.lookAt(_t);
    cam.near = camera.near; cam.far = Math.min(camera.far, 2500);
    cam.fov = camera.fov; cam.aspect = camera.aspect; cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    this.M.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    // the near plane laid along the water: nothing under it is drawn
    _plane.set(new THREE.Vector3(0, 1, 0), -(y + 0.05)).applyMatrix4(cam.matrixWorldInverse);
    _clip.set(_plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant);
    const P = cam.projectionMatrix.elements;
    _q.set((Math.sign(_clip.x) + P[8]) / P[0], (Math.sign(_clip.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]);
    _clip.multiplyScalar(2 / _clip.dot(_q));
    P[2] = _clip.x; P[6] = _clip.y; P[10] = _clip.z + 1; P[14] = _clip.w;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    const was = scene.children.map((o) => o.visible), bg = scene.background;
    scene.children.forEach((o) => { if (!o.isLight && !show.includes(o) && o.name !== 'last') o.visible = false; }); // ('last' sees to it that what patient.js still holds is drawn: without it the last of the city's buildings were not in the water)
    scene.background = null;
    const prev = renderer.getRenderTarget(), shadow = renderer.shadowMap.autoUpdate, a = renderer.getClearAlpha(), auto = renderer.autoClear;
    renderer.getClearColor(_col);
    renderer.shadowMap.autoUpdate = false; renderer.autoClear = true;
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(this.rt);
    // (only what is shown is put in its place: three.js would do the whole scene, and again for the picture proper)
    const placed = scene.matrixWorldAutoUpdate;
    scene.matrixWorldAutoUpdate = false;
    for (const o of show) o.updateMatrixWorld();
    renderer.render(scene, cam);
    scene.matrixWorldAutoUpdate = placed;
    renderer.setRenderTarget(prev); renderer.setClearColor(_col, a);
    renderer.shadowMap.autoUpdate = shadow; renderer.autoClear = auto;
    scene.children.forEach((o, i) => { o.visible = was[i]; });
    scene.background = bg;
  }
}
