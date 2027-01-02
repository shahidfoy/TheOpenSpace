import * as THREE from 'three';
import { PedRig } from './pedRig.js';
import { HIGH, Shape, product } from '../vend/products.js';
import { roomPaint } from '../vend/machine.js';

// WHAT YOU BOUGHT, DRUNK OR EATEN: laid over whatever the legs are doing (VrmChar.update calls ch.meal), so you may walk on with
// it. A bottle or a can goes up to the lips and tips back in a few gulps; a snack is bitten down to nothing; crisps come out of
// the bag in the left hand. The hands are placed by the street people's rig (pedRig.js), the mouth is found from the face of
// whoever it is (VrmChar.headFit). A blow, a fall, a swim or a climb ends it at once.
const V = () => new THREE.Vector3(), a = V(), b = V(), c = V(), d = V(), ax = V(), M = V(), C = V(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const sm = (x, p, q) => { const k = Math.min(1, Math.max(0, (x - p) / (q - p))); return k * k * (3 - 2 * k); };
const CALM = /^(idle|walk|run|sprint|sit)/i, BITES = 3;
const DRINK = { raise: 0.5, lips: 0.95, off: 3.05, end: 3.9 }, EAT = { raise: 0.5, first: 0.95, each: 0.85, end: 3.9 };

const SHAPES = new Map();
function shapeOf(id) {
  if (!SHAPES.has(id)) { const S = new Shape(); if (id === 'chip') S.add(new THREE.CylinderGeometry(0.021, 0.021, 0.0025, 14).rotateX(Math.PI / 2), 'gold'); else product(S, id, { n: 24, half: false }); SHAPES.set(id, S.geometry()); } return SHAPES.get(id);
}
// (the sheet's own paint, cut off above uCut in three round bites)
function paint() {
  const m = roomPaint(), cut = { value: 9 }, was = m.onBeforeCompile; m.side = THREE.DoubleSide; m.emissiveIntensity = 0.34;
  m.onBeforeCompile = (sh, r) => {
    was(sh, r); sh.uniforms.uCut = cut; sh.vertexShader = `varying vec3 vBit;\n${sh.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vBit = position;');
    sh.fragmentShader = `uniform float uCut; varying vec3 vBit;\n${sh.fragmentShader}`.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n  if (vBit.y > uCut + 0.007 * abs(sin(vBit.x * 150.0))) discard;');
  };
  m.customProgramCacheKey = () => 'vend-meal'; m.cut = cut; return m;
}
let MAT = null;

export class Meal {
  constructor(ch, id) {
    Object.assign(this, { ch, id, t: 0, w: 0, out: false }); const H = (this.H = ch.vrm.humanoid); this.root = H.normalizedHumanBonesRoot; this.node = (n) => H.getNormalizedBoneNode(n);
    this.R = new PedRig(this.node, this.root, ch.vrm.meta?.metaVersion !== '0'); this.drink = /^(water|tea|soda|apple|beer|coffee)$/.test(id); this.h = HIGH[id];
    const mesh = (k) => { const m = new THREE.Mesh(shapeOf(k), (MAT ||= paint())); m.matrixAutoUpdate = false; m.frustumCulled = false; m.castShadow = true; m.visible = false; m.name = 'meal'; this.root.add(m); return m; };
    this.thing = mesh(id); this.chip = id === 'crisps' ? mesh('chip') : null; MAT.cut.value = 9;
    this.arms = (id === 'crisps' ? ['right', 'left'] : ['right']).flatMap((s) => { const A = this.R.side[s]; return A ? [A.up, A.lo, A.ha, ...A.joints.map((j) => j.b)] : []; }); for (const n of ['neck', 'head']) { const o = this.node(n); if (o) this.arms.push(o); }
    this.was = this.arms.map(() => new THREE.Quaternion());
  }
  // where the lips are, in the rig's frame, as the head is held now
  lips(out) {
    const R = this.R, F = (this.face ||= this.ch.headFit()), H = R.head.matrixWorld; a.copy(R.U).transformDirection(H); b.copy(R.F).transformDirection(H);
    out.setFromMatrixPosition(H).addScaledVector(a, F.eyeY + (F.face.min.y - F.eyeY) * 0.62).addScaledVector(b, F.frontZ - 0.004);
    return out;
  }
  mouth(v) { this.ch.vrm.expressionManager?.setValue('aa', v); }
  stop() { this.out = true; }
  done() { for (const m of [this.thing, this.chip]) m?.removeFromParent(); this.mouth(0); if (this.ch.meal === this) this.ch.meal = null; }
  // the thing upright in a hand with its middle at C, leaning along ax
  hold(side, mesh, C, ax, { up = 0.5, r = 0.034, grip = 'cup', h = this.h } = {}) {
    this.R.upright(side, C, mesh.matrix, { ax, r, grip }); mesh.matrix.setPosition(d.copy(C).addScaledVector(ax, -h * up)); mesh.matrixWorldNeedsUpdate = true; mesh.visible = this.w > 0.35;
  }
  update(dt) {
    const { ch, R } = this, P = this.drink ? DRINK : EAT;
    if (!R.ok || !R.head) { this.done(); return; }
    if (ch.mixer.timeScale === 0) { this.thing.visible = false; if (this.chip) this.chip.visible = false; return; } // (held still for its picture)
    this.t += dt; if (!CALM.test(ch.currentName || '') || this.t > P.end) this.out = true;
    this.w = Math.max(0, Math.min(1, this.w + (this.out ? -dt / 0.3 : dt / 0.35))); if (this.out && this.w <= 0) { this.done(); return; }
    this.arms.forEach((o, i) => this.was[i].copy(o.quaternion));
    // (the rig by itself, standing at the origin: the hands are placed in its own frame)
    const root = this.root, home = root.parent; root.parent = null; R.measure();
    if (this.drink) this.sip(P); else if (this.chip) this.crisps(P); else this.bite(P);
    root.parent = home; const k = this.w * this.w * (3 - 2 * this.w); if (k < 1) this.arms.forEach((o, i) => o.quaternion.copy(_q.copy(this.was[i]).slerp(o.quaternion, k)));
    root.updateMatrixWorld(true);
  }
  sip(P) {
    const { R, t } = this, k = sm(t, P.raise, P.lips) * (1 - sm(t, P.off, P.off + 0.5)), gulp = k * Math.max(0, Math.sin((t - P.lips) * 8.5)), tip = k * (1.05 + 0.5 * sm(t, P.lips, P.off));
    R.look(0, -0.3 * k * sm(t, P.raise, P.off) + 0.03 * gulp, 0); R.rig.updateMatrixWorld(true); this.lips(M);
    ax.copy(R.U).multiplyScalar(Math.cos(tip)).addScaledVector(R.F, -Math.sin(tip)); M.addScaledVector(ax, -this.h * 0.55);
    C.copy(R.at('right', 0.05, -0.16, 0.27, a)).lerp(M, k); this.hold('right', this.thing, C, ax, { up: 0.45 }); this.mouth(0.25 * k);
  }
  bite(P) {
    const { R, t, h } = this; let near = 0, n = 0; for (let i = 0; i < BITES; i++) { const at = P.first + i * P.each; near = Math.max(near, sm(t, at - 0.3, at) * (1 - sm(t, at + 0.1, at + 0.38))); if (t > at + 0.05) n++; }
    const left = h * (1 - n / BITES), chew = t > P.first && near < 0.5 ? Math.max(0, Math.sin(t * 15)) : 0; MAT.cut.value = n ? left : 9;
    R.look(0, 0.1 * near + 0.02 * chew, 0); R.rig.updateMatrixWorld(true); this.lips(M); ax.copy(R.U).multiplyScalar(0.8).addScaledVector(R.F, -0.6).normalize();
    const up = Math.min(0.42, (0.55 * left) / h); M.addScaledVector(ax, h * up - left); C.copy(R.at('right', 0.03, -0.06, 0.24, a)).lerp(M, near);
    this.hold('right', this.thing, C, ax, { up, r: this.id === 'choco' ? 0.014 : 0.03 }); if (n >= BITES) this.thing.visible = false; this.mouth(0.75 * near * (n < BITES || near > 0.5 ? 1 : 0) + 0.2 * chew);
  }
  crisps(P) {
    const { R, t } = this, bag = V().copy(R.at('left', 0, -0.2, 0.22, a)); let near = 0, n = 0; for (let i = 0; i < BITES; i++) { const at = P.first + 0.2 + i * P.each; near = Math.max(near, sm(t, at - 0.35, at) * (1 - sm(t, at + 0.12, at + 0.42))); if (t > at + 0.08) n++; }
    const fed = P.first + 0.28 + (n - 1) * P.each, chew = n && near < 0.5 ? Math.max(0, Math.sin(t * 15)) : 0;
    R.look(0, 0.16 * (1 - near) + 0.02 * chew, 0); R.rig.updateMatrixWorld(true); this.lips(M);
    ax.copy(R.U).addScaledVector(R.F, 0.12).normalize(); this.hold('left', this.thing, bag, ax, { up: 0.4, r: 0.03 });
    M.addScaledVector(R.F, 0.02 * R.k); C.copy(bag).addScaledVector(R.U, 0.12 * R.k).lerp(M, near); // (the chip, between the fingers)
    const f = R.dir('right', -0.6, 0.35, -0.55, b).normalize(), wrist = V().copy(C).addScaledVector(f, -0.15 * R.side.right.h); R.reach('right', wrist, V().copy(f), R.dir('right', -0.5, -0.5, -0.7, c), R.dir('right', 0.7, -1, 0, d)); R.grip('right', 'cup', 1);
    const m = this.chip; m.matrix.makeRotationFromEuler(_e.set(-0.5, 0.4, 0)).setPosition(C); m.visible = this.w > 0.8 && n < BITES && near > 0.05 && !(t - fed > -0.2 && t - fed < 0.3); this.mouth(0.6 * near + 0.2 * chew);
  }
}
// let them have it, in place of what they were having
export function have(ch, id) { if (!ch?.vrm || !HIGH[id]) return null; ch.meal?.done(); return (ch.meal = new Meal(ch, id)); }
