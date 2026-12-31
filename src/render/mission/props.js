import * as THREE from 'three';
import { MATERIALS, TIERS } from '../../data/loot.js';
import { clockTexture } from '../chars/temporal.js';
import { makeCraft } from '../models.js';
import { shard, arc, merge } from './ryftModels.js';
import { box, post, hull, part, join, paint, glass, light, decal, kept, INK, DARK, SLATE, CREAM, BRASS } from './relic.js';

// THE MISSION'S THINGS on the street: the echoes, the anchors, the boxes, what lies about to be picked up, and the skiff
// that comes for you. Painted gear with an ink line round it (relic.js), and one colour of light each: that colour is what
// it is. Each is two to five draws, and its shapes are made once for good.
const V = (x, y, z) => new THREE.Vector3(x, y, z), two = (f) => [1, -1].map(f), turn = (n, f) => Array.from({ length: n }, (_, i) => f((i / n) * Math.PI * 2, i));
const ECHO = 0x9a5cff, LIVE = 0x59d8ff, HOME = 0xff8a3d, CHEST = 0x5fe08a, VAULT = 0xffb840;

// ---------------- the shapes
const SHAPES = {
  // an ornate clock hand, its point down
  hand: () => join([
    part(hull([[0, -0.95, 0], [0.085, -0.3, 0], [-0.085, -0.3, 0], [0, -0.3, 0.035], [0, -0.3, -0.035], [0.03, 0.1, 0], [-0.03, 0.1, 0]]), 0, { glow: 1.5 }),
    part(arc(0.17, 0, 6.283, 0.035, 0.035, 14).translate(0, 0.27, 0), 0, { glow: 1.5 }), part(post(0.028, 0.028, 0.42, 5).translate(0, 0.42, 0), 0, { glow: 1.5 }),
    two((s) => part(arc(0.13, 0.2, 2.6, 0.026, 0.026, 6).rotateZ(s > 0 ? -0.4 : 0.9).translate(s * 0.1, 0.64, 0), 0, { glow: 1.5 })), part(new THREE.OctahedronGeometry(0.075).translate(0, 0.27, 0), 0, { glow: 2.4 }),
  ]),
  // the crystal it is caught in: a tall cut stone with splinters standing off it
  shell: () => merge([
    hull([[0, 1.02, 0], ...turn(6, (a) => [Math.sin(a) * 0.46, 0.38, Math.cos(a) * 0.46]), ...turn(6, (a) => [Math.sin(a + 0.52) * 0.4, -0.42, Math.cos(a + 0.52) * 0.4]), [0, -1.12, 0]]),
    turn(5, (a, i) => shard(V(Math.sin(a) * 0.78, -0.75 + (i % 3) * 0.42, Math.cos(a) * 0.78), V(Math.sin(a) * 0.94, -0.1 + (i % 3) * 0.5, Math.cos(a) * 0.94), 0.07 + (i % 2) * 0.03, i)),
  ]),
  // an anchor: three claws driven into the street, a finned column, a cage at the top with the core in it
  anchor: () => join([
    turn(3, (a) => [
      part(hull([[-0.13, 0.34, 0.25], [0.13, 0.34, 0.25], [-0.13, 0.62, 0.2], [0.13, 0.62, 0.2], [-0.1, 0.3, 0.98], [0.1, 0.3, 0.98], [-0.1, 0.42, 0.98], [0.1, 0.42, 0.98]]).rotateY(a), SLATE), part(hull([[-0.11, 0.46, 0.9], [0.11, 0.46, 0.9], [-0.11, 0.26, 0.86], [0.11, 0.26, 0.86], [0, -0.12, 1.3], [-0.09, 0.3, 1.16], [0.09, 0.3, 1.16]]).rotateY(a), CREAM),
      part(box(0.07, 1.1, 0.36, 0.03).translate(0, 1.32, 0.3).rotateY(a + 1.047), DARK), part(box(0.05, 0.8, 0.05, 0.01).translate(0, 1.34, 0.31).rotateY(a), 0, { glow: 1.5 }),
      part(hull([[-0.06, 2.0, 0.24], [0.06, 2.0, 0.24], [-0.06, 2.06, 0.1], [0.06, 2.06, 0.1], [-0.045, 2.5, 0.52], [0.045, 2.5, 0.52], [0, 2.92, 0.36]]).rotateY(a), CREAM),
    ]),
    part(post(0.42, 0.3, 0.36, 6).translate(0, 0.3, 0), DARK), part(post(0.24, 0.2, 1.3, 6).translate(0, 0.66, 0), SLATE), part(post(0.3, 0.36, 0.16, 6).translate(0, 1.9, 0), BRASS),
    part(new THREE.OctahedronGeometry(0.2).scale(0.85, 1.6, 0.85).translate(0, 2.66, 0), 0, { glow: 2.2 }),
  ]),
  ring: () => join(turn(3, (a) => [part(arc(0.8, a + 0.12, a + 1.95, 0.055, 0.05, 7), CREAM, { ink: 0.016 }), part(arc(0.71, a + 0.3, a + 1.75, 0.018, 0.03, 6), 0, { glow: 1.6 })])),
  // a supply case: a chamfered shell on two skids, cream corners, a handle at each end. (v: the vault, the same with brass and a dial for a lock)
  case: (v) => join([
    part(box(1.3, 0.5, 0.78, 0.07).translate(0, 0.33, 0), v ? 0x2c2740 : 0x2f5d58), two((s) => part(box(1.36, 0.1, 0.14, 0.03).translate(0, 0.05, s * 0.26), INK, { ink: 0 })),
    two((x) => two((z) => part(box(0.17, 0.54, 0.17, 0.04).translate(x * 0.6, 0.33, z * 0.345), v ? BRASS : CREAM))), part(box(1.0, 0.1, 0.8, 0.02).translate(0, 0.22, 0), v ? BRASS : 0xe0763a, { ink: 0.01 }),
    two((s) => part(arc(0.13, 0, 3.1416, 0.028, 0.028, 6).rotateZ(-1.5708 * s).translate(s * 0.65, 0.4, 0), INK, { ink: 0 })), part(box(1.12, 0.03, 0.6, 0.01).translate(0, 0.59, 0), 0, { glow: 2.2 }), // (its light, when the lid is up)
    v ? turn(5, (a, i) => part(hull([[0, 0, 0.12], [0.1, 0, -0.08], [-0.1, 0, -0.08], [Math.sin(a) * 0.1, 0.42 + (i % 2) * 0.26, Math.cos(a) * 0.1]]).translate(Math.sin(a) * 0.86, 0, Math.cos(a) * 0.62), 0x6fc6ee, { ink: 0.014 })) : [],
  ]),
  // (its hinge is the origin: the back edge)
  lid: (v) => join([
    part(hull([1, -1].flatMap((x) => [[x * 0.65, 0, 0], [x * 0.65, 0, 0.8], [x * 0.65, 0.1, 0], [x * 0.65, 0.1, 0.8], [x * 0.58, 0.2, 0.12], [x * 0.58, 0.2, 0.68]])), v ? 0x3a3354 : 0x3b746c),
    two((x) => part(box(0.13, 0.23, 0.84, 0.04).translate(x * 0.4, 0.1, 0.4), v ? BRASS : CREAM)), part(box(0.24, 0.2, 0.08, 0.03).translate(0, 0.02, 0.83), DARK), part(box(0.13, 0.08, 0.04, 0.015).translate(0, 0.03, 0.875), 0, { glow: 2.4 }),
    v ? [part(arc(0.2, 0, 6.283, 0.03, 0.04, 14).rotateX(-1.5708).translate(0, 0.21, 0.4), BRASS, { ink: 0.01 }), part(box(0.03, 0.03, 0.17, 0.008).translate(0, 0.23, 0.34), 0, { glow: 2.2 }), part(box(0.11, 0.03, 0.03, 0.008).translate(0.05, 0.23, 0.4), 0, { glow: 2.2 })] : part(box(0.4, 0.02, 0.09, 0.005).translate(0, 0.205, 0.4), 0, { glow: 1.6 }),
  ]),
  // the post that calls the skiff: a folding lantern on three legs
  lantern: () => join([
    turn(3, (a) => part(hull([[-0.045, 0.9, 0], [0.045, 0.9, 0], [0, 0.9, 0.08], [-0.05, 0, 0.5], [0.05, 0, 0.5], [0, 0, 0.6]]).rotateY(a), SLATE)), part(post(0.075, 0.06, 1.0, 6).translate(0, 0.6, 0), CREAM), part(box(0.44, 0.09, 0.44, 0.03).translate(0, 1.6, 0), DARK), part(box(0.5, 0.08, 0.5, 0.03).translate(0, 2.1, 0), DARK),
    turn(4, (a) => part(box(0.05, 0.44, 0.05, 0.01).translate(0.2, 1.85, 0.2).rotateY(a), DARK, { ink: 0.01 })), part(box(0.26, 0.4, 0.26, 0.08).translate(0, 1.85, 0), 0, { glow: 2.2 }), part(post(0.05, 0.015, 0.3, 5).translate(0, 2.13, 0), DARK),
  ]),
  // ---- what lies about, each a thing of its own, about as big as a fist
  fragment: () => join([part(hull([[0, 0.27, 0], [0.1, 0.02, 0.05], [-0.07, 0.06, 0.08], [0.02, -0.02, -0.09], [-0.03, -0.25, 0]]), 0, { glow: 1.1 }), part(hull([[0.13, 0.1, 0], [0.19, -0.05, 0.03], [0.1, -0.06, 0.03], [0.14, -0.05, -0.05], [0.12, -0.2, 0]]), 0, { glow: 1.6 })]),
  crystal: () => join([[0, 0, 0, 0.5, 0.09], [0.1, 0, 0.5, 0.34, 0.06], [-0.09, 0.04, -0.45, 0.36, 0.065], [0.01, -0.09, 0.15, 0.27, 0.055]].map(([x, z, t, h, r], i) => part(join([part(post(r, r, h * 0.7, 6), 0, { glow: 1 }), part(post(r, 0.004, h * 0.3, 6).translate(0, h * 0.7, 0), 0, { glow: 1 })]).rotateZ(-t).translate(x, -0.22, z), 0, { glow: 0.9 + (i % 2) * 0.5 }))),
  filament: () => join([part(post(0.05, 0.05, 0.42, 6).translate(0, -0.21, 0), DARK, { ink: 0.012 }), two((s) => part(post(0.13, 0.13, 0.05, 8).translate(0, s * 0.2 - 0.025, 0), CREAM, { ink: 0.012 })), [-0.11, -0.04, 0.03, 0.1].map((y, i) => part(arc(0.125, 0, 6.283, 0.022, 0.022, 12).rotateX(1.5708 + (i % 2 ? 0.14 : -0.14)).translate(0, y, 0), 0, { glow: 1.7 }))]),
  plate: () => join([part(post(0.27, 0.23, 0.07, 6).rotateX(1.5708).translate(0, 0, -0.035), 0x3b2a55, { ink: 0.014 }), part(post(0.14, 0.1, 0.05, 6).rotateX(1.5708).translate(0, 0, 0.03), 0, { glow: 1.5 }), turn(3, (a) => part(box(0.03, 0.1, 0.03, 0.005).translate(0, 0.19, 0.035).rotateZ(a), 0, { glow: 1.6 }))]),
  heart: () => join([part(new THREE.IcosahedronGeometry(0.15, 0), 0, { glow: 2.2 }), turn(3, (a, i) => part(arc(0.24, 0.2, 2.5, 0.035, 0.05, 6).rotateX(i * 1.05).rotateY(a), BRASS, { ink: 0.012 }))]),
  hourglass: () => join([two((s) => [part(post(0.17, 0.17, 0.045, 8).translate(0, s * 0.27 - 0.022, 0), BRASS, { ink: 0.012 }), part(s > 0 ? post(0.02, 0.12, 0.23, 8) : post(0.12, 0.02, 0.23, 8).translate(0, -0.23, 0), 0, { glow: 1.6 })]), turn(3, (a) => part(box(0.028, 0.5, 0.028, 0.006).translate(0, 0, 0.155).rotateY(a), BRASS, { ink: 0.008 }))]),
  heal: () => join([part(box(0.34, 0.3, 0.16, 0.05), CREAM, { ink: 0.014 }), two((s) => [part(box(0.2, 0.065, 0.02, 0.005).translate(0, 0, s * 0.085), 0, { glow: 1.7 }), part(box(0.065, 0.2, 0.02, 0.005).translate(0, 0, s * 0.086), 0, { glow: 1.7 })]), part(arc(0.07, 0, 3.1416, 0.018, 0.018, 6).translate(0, 0.15, 0), DARK, { ink: 0 })]),
  relic: () => join([part(new THREE.OctahedronGeometry(0.2).scale(0.8, 1.2, 0.8), 0, { glow: 1.6 }), part(arc(0.27, 0, 6.283, 0.022, 0.022, 16).rotateX(1.2), BRASS, { ink: 0.01 })]),
};
const shape = (k, ...a) => kept(k + (a[0] ? '+' : ''), () => SHAPES[k](...a));

export class Props {
  constructor(M) {
    this.M = M; this.group = new THREE.Group(); this.group.name = 'mission-props'; M.scene.add(this.group);
    this.t = 0; this.drops = new Map(); this.dropMat = {}; this.set = []; this.lights = [];
    const at = (o) => { const g = new THREE.Group(); g.position.set(o.x + M.off.x, M.floor(o.x, o.z), o.z + M.off.z); this.group.add(g); this.set.push([g, o]); return g; };
    const add = (g, geo, mat, y = 0, cast = true) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.castShadow = cast; g.add(m); return m; };
    const shine = (g, c, r, h) => { const l = light(c, r, h); this.lights.push(l); g.add(l); return l; };
    // an echo: a clock hand caught in a crystal, over a face on the ground
    this.keys = M.map.keys.map((k) => {
      const g = at(k), hand = add(g, shape('hand'), paint(0xffc46a), 1.75, false), cr = add(g, shape('shell'), glass(ECHO), 1.75, false), b = shine(g, ECHO, 0.75, 34);
      const f = add(g, kept('face', () => new THREE.PlaneGeometry(4.6, 4.6).rotateX(-Math.PI / 2)), new THREE.MeshBasicMaterial({ map: clockTexture(), color: 0xb98cff, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending }), 0.1, false); f.renderOrder = 2;
      return { g, cr, hand, b, f };
    });
    // an anchor: its ring spins up as it charges, and the ground round it shows how far it has got
    this.anchors = M.map.anchors.map((a) => {
      const g = at(a), mat = paint(LIVE), body = add(g, shape('anchor'), mat), ring = add(g, shape('ring'), mat, 2.66), pad = decal(LIVE, 9), b = shine(g, LIVE, 0.6, 28);
      pad.position.y = 0.13; const tether = add(g, kept('tether', () => new THREE.CylinderGeometry(0.06, 0.06, 1, 6, 1, true).translate(0, 0.5, 0)), new THREE.MeshBasicMaterial({ color: LIVE, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), 0, false); g.add(pad);
      return { g, body, mat, ring, pad, b, tether };
    });
    this.caches = M.map.caches.map((c) => {
      const g = at(c), v = c.kind === 'vault', col = v ? VAULT : CHEST, mat = paint(col), s = v ? 1.5 : 1.12; g.rotation.y = (c.x * 7 + c.z) % 6.28;
      const kit = new THREE.Group(); kit.scale.setScalar(s); g.add(kit); add(kit, shape('case', v), mat);
      const lid = add(kit, shape('lid', v), mat, 0.58); lid.position.z = -0.4;
      const b = shine(g, col, v ? 0.75 : 0.5, v ? 14 : 8), ice = v ? add(g, kept('ice', () => merge([turn(7, (a, i) => shard(V(Math.sin(a) * 1.15, -0.2, Math.cos(a) * 0.85), V(Math.sin(a) * 0.35, 1.7 + (i % 3) * 0.35, Math.cos(a) * 0.3), 0.42, i))])), glass(0x7fd8ff, 0.9), 0, false) : null;
      return { g, lid, mat, b, ice, open: 0 };
    });
    { // where the skiff comes down
      const g = at(M.map.beacon), r = M.map.beacon.r, ring = decal(HOME, r, 1); ring.position.y = 0.13; g.add(ring);
      const lamp = add(g, shape('lantern'), paint(HOME)); lamp.position.set(-r * 0.62, 0, -r * 0.62);
      this.pad = { g, ring, lamp, b: shine(g, HOME, 1.3, 55) }; this.skiffY = 90;
    }
  }
  // the ground has moved under them (missionRun.settle)
  lay() {
    const M = this.M; for (const [g, o] of this.set) g.position.y = M.floor(o.x, o.z);
    for (const m of this.drops.values()) m.userData.y = M.floor(m.position.x - M.off.x, m.position.z - M.off.z);
  }
  // (what comes later in the mission, for its loading picture: one of each thing that can lie about, and the skiff)
  samples() { this.craft(); return [...Object.keys(MATERIALS), 'heal'].map((k) => new THREE.Mesh(shape(k), this.tint(this.colour(k)))); }
  craft() { if (!this.skiff) { this.skiff = makeCraft('skiff'); this.skiff.scale.multiplyScalar(1.15); this.skiff.visible = false; this.group.add(this.skiff); } return this.skiff; }
  colour(k) { return k === 'heal' ? '#6dffb0' : TIERS[MATERIALS[k]?.tier]?.color || '#ffffff'; }
  tint(c) { return (this.dropMat[c] ||= paint(c)); }
  update(dt) {
    const M = this.M, S = M.S, t = (this.t += dt), ready = (o) => (S.usable ? o.up && !S.guarded(o.id) : o.ready);
    for (const l of this.lights) l.material.uniforms.uT.value = t;
    S.keys.forEach((k, i) => {
      const P = this.keys[i]; P.g.visible = !k.got; if (k.got) return;
      const on = ready(k); P.cr.rotation.y = -t * 0.35; P.cr.position.y = P.hand.position.y = 1.75 + Math.sin(t * 1.3 + i) * 0.12; P.hand.rotation.set(0, t * 0.6, Math.floor(t * 2) * 0.52 * (on ? 1 : 0.05)); P.b.material.uniforms.uK.value = on ? 1.5 : 0.7; P.cr.material.uniforms.uK.value = on ? 1.25 : 0.75; P.f.rotation.y = -t * 0.2;
    });
    S.anchors.forEach((a, i) => {
      const P = this.anchors[i], live = S.phase === 'anchors', full = a.k >= 1, col = a.blocked && a.on && !full ? 0xff3a4a : full ? 0x6dffb0 : LIVE;
      if (P.col !== col) { P.col = col; for (const m of [P.mat, P.pad.material, P.b.material]) m.uniforms.uC.value.set(col); P.tether.material.color.set(col).multiplyScalar(1.6); }
      P.mat.uniforms.uK.value = a.on || full ? 1.2 : live ? 0.7 + 0.3 * Math.sin(t * 3) : 0.45;
      P.ring.rotation.set(1.2 + Math.sin(t) * 0.3, 0, t * (0.5 + a.k * 5)); P.pad.visible = a.on; P.pad.material.uniforms.uZ.value = live && !full ? 1 : 0; P.pad.material.uniforms.uP.value = a.k; P.b.visible = live && !a.on;
      P.tether.visible = a.on && live;
      if (P.tether.visible) { const B = M.breach.eye.position, d = V(B.x, B.y, B.z).add(M.breach.group.position).sub(P.g.position).sub(V(0, 2.66, 0)), l = d.length(); P.tether.position.set(0, 2.66, 0); P.tether.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); const w = (0.5 + a.k * 2.4) * (0.8 + 0.2 * Math.sin(t * 20)); P.tether.scale.set(w, l, w); }
    });
    S.caches.forEach((c, i) => { const P = this.caches[i], on = ready(c); P.open += ((c.open ? 1 : 0) - P.open) * Math.min(1, dt * 5); P.lid.rotation.x = -P.open * 1.9; P.mat.uniforms.uK.value = c.open ? 1.1 : on ? 0.85 + 0.35 * Math.sin(t * 4) : 0.3; P.b.visible = !c.open; P.b.material.uniforms.uK.value = on ? 1 : 0.4; if (P.ice) P.ice.visible = !on && !c.open; });
    // the pad and the skiff
    const ph = S.phase, coming = ph === 'extract' || ph === 'land', B = this.pad;
    B.g.visible = S.sealed && S.phase !== 'boss' || coming; B.ring.material.uniforms.uT.value = t; B.b.material.uniforms.uK.value = coming ? 1.6 + Math.sin(t * 6) * 0.4 : 0.9; B.lamp.material.uniforms.uK.value = coming ? 1 + 0.4 * Math.sin(t * 6) : 0.8;
    const want = ph === 'land' ? 4.2 : ph === 'extract' && S.extractT < 9 ? 4.2 + S.extractT * 8 : 90;
    if (want < 88 || this.skiffY < 80) {
      this.craft(); this.skiffY += (want - this.skiffY) * Math.min(1, dt * 1.6);
      this.skiff.visible = this.skiffY < 86; this.skiff.position.set(B.g.position.x, B.g.position.y + this.skiffY + Math.sin(t * 1.7) * 0.15, B.g.position.z); this.skiff.rotation.y = 0.8 + this.skiffY * 0.02;
    }
    // what lies about
    for (const d of S.drops.values()) if (!this.drops.has(d.id)) this.drops.set(d.id, this.makeDrop(d));
    for (const [id, m] of this.drops) {
      if (!S.drops.has(id)) { m.removeFromParent(); m.userData.b?.material.dispose(); this.drops.delete(id); continue; }
      m.rotation.y = t * 1.6 + id; m.position.y = m.userData.y + 0.6 + Math.sin(t * 2.5 + id) * 0.1; if (m.userData.b) m.userData.b.material.uniforms.uT.value = t;
    }
  }
  makeDrop(d) {
    const M = this.M, c = this.colour(d.item), m = new THREE.Mesh(shape(SHAPES[d.item] ? d.item : 'relic'), this.tint(c)), n = TIERS[MATERIALS[d.item]?.tier]?.n || 0;
    m.scale.setScalar(1.25 + n * 0.1); m.position.set(d.x + M.off.x, 0, d.z + M.off.z); m.userData.y = M.floor(d.x, d.z);
    if (n >= 2) { const b = (m.userData.b = light(c, 0.13, 2.4 + n * 1.3)); b.position.y = -0.4; m.add(b); }
    this.group.add(m); return m;
  }
  dispose() { this.group.removeFromParent(); this.group.traverse((o) => { if (o.isMesh && !this.inSkiff(o)) o.material.dispose(); }); for (const m of Object.values(this.dropMat)) m.dispose(); }
  inSkiff(o) { for (let p = o; p; p = p.parent) if (p === this.skiff) return true; return false; } // (its pieces are shared with the rest of the game)
}
