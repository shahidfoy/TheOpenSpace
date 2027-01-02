import * as THREE from 'three';
import { lean } from '../lean.js';
import { stand } from './surfaces.js';

// WHAT EACH ROOM'S METAL AND FLOORS REFLECT: that room. A moment after you walk in for the first time it is photographed all
// round from one spot, a side a frame, small (a phone smaller still), and kept. The change over is eased: the shine fades,
// the picture is swapped, and it comes back.
const AT = { atrium: [5.5, 2.6, 5.5], bridge: [0, 3.2, -24.4], garden: [-32, 3.4, -4], museum: [34, 3.2, 5.6], lab: [30, 2.4, 29], hangar: [0, 3.5, 25], quarters: [-34, 2.3, 33] };
// a small picture of a room holds less light than the room: how much each is lifted
const LIFT = { atrium: 1.9, bridge: 1.35, garden: 0.75, museum: 2.9, lab: 1.5, hangar: 2.8, quarters: 2.6 };
export class Probes {
  constructor(A, view, mats) {
    this.A = A; this.view = view; this.have = {}; this.mats = mats.map((m) => [m, m.envMapIntensity]); this.k = 1; this.now = null; this.job = null; this.size = lean() ? 128 : 256; this.wait = 0;
  }
  update(dt, id) {
    const S = this.A.scene;
    if (!id || !AT[id]) return;
    if (this.in !== id) { this.in = id; this.wait = 0.7; if (this.job && this.job.id !== id) this.drop(); }
    this.wait -= dt;
    if (!this.have[id] && this.wait <= 0) this.shoot(id);
    const want = this.have[id] ? id : this.now;
    if (want !== this.now) { this.k -= dt * 4; if (this.k <= 0) { this.k = 0; this.now = want; const t = this.have[want].texture; S.environment = t; for (const [m] of this.mats) m.envMap = t; stand(want, _p.set(...AT[want])); } }
    else if (this.k < 1) this.k = Math.min(1, this.k + dt * 2.5);
    const up = this.now ? LIFT[this.now] : 1;
    S.environmentIntensity = this.now ? 0.85 * up * (0.35 + 0.65 * this.k) : 0.35;
    for (const [m, was] of this.mats) m.envMapIntensity = (this.now ? was * 1.1 * Math.sqrt(up) : was) * (0.35 + 0.65 * this.k);
  }
  drop() { this.job?.rt.dispose(); this.job = null; }
  shoot(id) {
    const R = this.view.app.renderer, S = this.A.scene, who = this.view.char?.root;
    if (!R) return;
    if (!this.job) { const rt = new THREE.WebGLCubeRenderTarget(this.size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), c = new THREE.CubeCamera(0.1, 90, rt); c.position.set(...AT[id]); c.coordinateSystem = R.coordinateSystem; c.updateCoordinateSystem(); c.updateMatrixWorld(true); this.job = { id, rt, c, i: 0 }; }
    const J = this.job, keep = { rt: R.getRenderTarget(), tm: R.toneMapping, sh: R.shadowMap.autoUpdate, seen: who?.visible };
    // (nor what stands in the garage: each of its shaders was finished anew by the driver for these small pictures, seconds of standstill)
    const out = this.view.garage?.things.filter((o) => o.visible) || []; for (const o of out) o.visible = false;
    if (who) who.visible = false; R.toneMapping = THREE.NoToneMapping; R.shadowMap.autoUpdate = J.i === 0;
    try {
      if (J.i < 6) { J.rt.texture.generateMipmaps = J.i === 5; R.setRenderTarget(J.rt, J.i); R.clear(); R.render(S, J.c.children[J.i]); J.i++; }
      else { this.pm ||= new THREE.PMREMGenerator(R); this.have[id] = this.pm.fromCubemap(J.rt.texture); this.drop(); }
    } catch (e) { console.warn('no reflection of', id, e); this.have[id] = null; this.wait = 1e9; this.drop(); }
    R.setRenderTarget(keep.rt); R.toneMapping = keep.tm; R.shadowMap.autoUpdate = keep.sh; if (who) who.visible = keep.seen; for (const o of out) o.visible = true;
  }
}
const _p = new THREE.Vector3();
