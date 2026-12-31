// THE START MENU'S SCENE, LIVE: whoever you play stands on the terrace over Eden's Garden with their back to us, the Tree
// of Life before them in full blossom and the Earth beyond the glass, while Ember, all
// stars, potters and gallops on the grass at its foot. It is the very ship you are about to walk about in, so there is nothing more to load for it. It comes up behind the still of the same view (titleScreen.js),
// which stays until this is ready to be seen; whoever presses START meanwhile simply goes.
//
//   live = new LiveTitle(app); live.update(dt)   per frame, after the ship's own update
//   live.hold   nothing to draw yet      live.shown    the picture is up, the still can go      live.end()
import * as THREE from 'three';
import { Stances } from '../render/chars/stances.js';
import { C as TREE } from '../render/eden/grounds.js';
import { reduced } from './motion.js';

const AT = { a: 38, r: 28.2, y: 6.3 }; // (where on the terrace: degrees round the tree, m from it, and how high)
const SPOT = { x: TREE[0] + Math.cos(AT.a * Math.PI / 180) * AT.r, z: TREE[1] + Math.sin(AT.a * Math.PI / 180) * AT.r };
const YAW = Math.atan2(TREE[0] - SPOT.x, TREE[1] - SPOT.z) + 0.04;
// Ember's part of the Garden, for as long as this is up: the grass at the foot of the tree that is to be seen from here (deg
// round it, m from it), and where it sits in the still
const LAWN = { r: [3.8, 7.2], a: [[58, 122], [-42, 4]], sit: [79, 6.4] };
const onLawn = (a, r) => [TREE[0] + Math.cos(a * Math.PI / 180) * r, TREE[1] + Math.sin(a * Math.PI / 180) * r];
const BREEZE = 2.6, GIVE_S = 40; // m/s; and s: still not to be seen after this, the still stays
const F = [Math.sin(YAW), Math.cos(YAW)], R = [-F[1], F[0]];

// The camera, against where the character stands: how far back, how far to the side, how high, and how far up (+) or down
// it looks over 30 m. The stills are taken with the very same (their shape: scenes.js FRAME)
export function framing(aspect) {
  const fit = (fov, shape) => 2 * Math.atan(Math.tan(fov / 2 * Math.PI / 180) * shape / aspect) * 180 / Math.PI;
  if (aspect < 0.8) return { fov: aspect > 9 / 19.5 ? fit(66, 9 / 19.5) : 66, back: 4.4, side: -0.12, up: 1.9, look: -5.4 };
  // (a wider screen than the picture's shows less of its height, as the still does there)
  return { fov: aspect > 16 / 9 ? fit(54, 16 / 9) : 54, back: 4, side: -1.08, up: 1.72, look: 0.7 };
}

export class LiveTitle {
  constructor(app) {
    this.app = app; this.hold = true; this.shown = this.failed = false; this.mx = this.my = this.px = this.py = 0;
    this.t = this.wait = this.frames = 0;
    this.v = app.shipView; this.v.director = () => this.place(this.shown && !this.still && !reduced() ? this.t - this.t0 : 0);
  }

  // they are aboard: up to the terrace with them. (Where they were is where START finds them)
  stand() {
    const v = this.v, P = v.ctrl;
    this.was = { pos: P.pos.clone(), yaw: P.yaw, camYaw: v.camYaw, camPitch: v.camPitch, fov: v.camera.fov };
    P.spawn(new THREE.Vector3(SPOT.x, AT.y, SPOT.z), YAW); v.camYaw = YAW + Math.PI;
    const E = v.pets?.find((p) => p.B?.fox); if (E) { const M = E.mind; this.fox = M; this.foxWas = { x: M.x, y: M.y, z: M.z, yaw: M.yaw, form: M.form }; this.lead(M); }
    this.app.shaders.ready(v.scene, v.camera, this.app.post?.target || null, 15000, { few: 6, until: () => this.over, scene: v.scene }).finally(() => { this.ready = true; });
  }

  // Ember in its other form, left to its own ways (sim/foxMind.js): walks, trots and gallops, sits, looks about, plays. Only
  // where it goes next is chosen here, to be a place one sees
  lead(M) {
    const [x, z] = onLawn(...LAWN.sit), step = M.step, L = [];
    for (let i = 0; i < M.nav.n; i++) { if (!M.nav.all[i] || Math.abs(M.nav.y[i] - 1) > 0.25) continue; const u = M.nav.x[i] - TREE[0], v = M.nav.z[i] - TREE[1], r = Math.hypot(u, v), a = Math.atan2(v, u) * 180 / Math.PI; if (r > LAWN.r[0] && r < LAWN.r[1] && LAWN.a.some(([p, q]) => a > p && a < q)) L.push(i); }
    M.drop(); Object.assign(M, { x, z, y: M.nav.height(x, 1, z, true) ?? 1, yaw: YAW + Math.PI - 1.15, form: 1, since: 0, follow: 0, hop: null }); M.begin('sit'); M.left = 1.5;
    M.step = (dt) => { if (this.shown && !this.still && !reduced()) step.call(M, dt, null); };
    M.choose = () => {
      M.since = 0; for (let i = 0; i < 14; i++) { const n = M.some(L), p = { x: M.nav.x[n], y: M.nav.y[n], z: M.nav.z[n] }; if (Math.hypot(p.x - M.x, p.z - M.z) < 2.5 || !M.to(M, p)) continue; const k = M.rnd(); M.pace = k < 0.4 ? 3 : k < 0.75 ? 1.75 : 1; M.act = 'walk'; return; }
      M.begin('look');
    };
  }

  update(dt) {
    const v = this.v; this.t += dt; this.wait += dt;
    if (!this.was) { if (v.ctrl && v.char && v.pets && v.area === v.deck) this.stand(); else if (this.wait > GIVE_S) this.failed = true; return; }
    const S = v.sword, P = v.ctrl, br = v.char.spring && (v.char.spring.breeze ||= new THREE.Vector3());
    if (S) { if (!S.stance) this.stance = S.stance = new Stances(v.char); S.stance.P = P; }
    // a breath of air from the left, in slow gusts
    if (br) { const g = BREEZE * (0.5 + 0.3 * Math.sin(this.t * 0.7) + 0.2 * Math.sin(this.t * 1.9 + 1)); br.set(R[0] * g, 0, R[1] * g); }
    if (!this.ready) return;
    this.hold = false;
    if (!this.shown && ++this.frames > 12) { this.shown = true; this.t0 = this.t; }
  }

  // the camera at t s: where the still was taken from, and from there a slow drift; px, py: the pointer, -1..1
  place(t) {
    const cam = this.v.camera, Q = framing(cam.aspect), y0 = this.v.ctrl?.pos.y ?? AT.y;
    this.px += (this.mx - this.px) * 0.04; this.py += (this.my - this.py) * 0.04; // (the pointer, followed at leisure)
    this.y = this.y == null ? y0 : this.y + (y0 - this.y) * 0.05;
    const k = Math.min(1, t / 6), tall = cam.aspect < 0.8 ? 0.4 : 1;
    const dx = k * (0.3 * Math.sin(t * 0.11) + this.px * 0.1) * tall, dy = k * (0.1 * Math.sin(t * 0.083) - this.py * 0.05), dz = k * 0.22 * Math.sin(t * 0.06);
    const s = Q.side + dx, b = Q.back + dz, l = Q.side + dx * 0.4;
    cam.position.set(SPOT.x - F[0] * b + R[0] * s, this.y + Q.up + dy, SPOT.z - F[1] * b + R[1] * s);
    cam.up.set(0, 1, 0);
    // (it turns a little against the drift, so the near things move and the tree hardly does)
    cam.lookAt(SPOT.x + F[0] * 30 + R[0] * l, this.y + Q.up + Q.look, SPOT.z + F[1] * 30 + R[1] * l);
    if (Math.abs(cam.fov - Q.fov) > 0.01) { cam.fov = Q.fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  }

  end() {
    this.over = true;
    const v = this.v, w = this.was; v.director = null;
    if (v.sword && v.sword.stance === this.stance && this.stance) { this.stance.rest(); this.stance.dispose(); v.sword.stance = null; }
    v.char?.spring?.breeze?.set(0, 0, 0);
    if (this.fox) { delete this.fox.step; delete this.fox.choose; this.fox.drop(); this.fox.begin('sit'); Object.assign(this.fox, this.foxWas); this.fox.begin('sit'); }
    if (w) { v.ctrl.spawn(w.pos, w.yaw); v.camYaw = w.camYaw; v.camPitch = w.camPitch; v.camera.fov = w.fov; v.camera.updateProjectionMatrix(); v.snapCam = true; }
  }
}
