import * as THREE from 'three';
import { MATERIALS, TIERS } from '../../data/loot.js';
import { clockTexture } from '../chars/temporal.js';
import { makeCraft } from '../models.js';
import { shard, arc, merge } from './shards.js';
import { box, post, hull, field, part, join, paint, glass, light, decal, kept, Shine, DARK, SLATE, CREAM, BRASS } from './relic.js';
import { chestShape, LOOK, JEWEL, GEM } from './chests.js';

// THE MISSION'S THINGS on the street: the echoes, the anchors, the boxes, what lies about to be picked up, and the skiff
// that comes for you. Painted gear with an ink line round it (relic.js), and one colour of light each: that colour is what
// it is. Each is two to five draws, and its shapes are made once for good.
const V = (x, y, z) => new THREE.Vector3(x, y, z), two = (f) => [1, -1].map(f), turn = (n, f) => Array.from({ length: n }, (_, i) => f((i / n) * Math.PI * 2, i));
const ECHO = 0x9a5cff, LIVE = 0x59d8ff, HOME = 0xff8a3d;
const ease = (t) => 1 - (1 - t) * (1 - t);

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
  // the post that calls the skiff: a folding lantern on three legs
  lantern: () => join([
    turn(3, (a) => part(hull([[-0.045, 0.9, 0], [0.045, 0.9, 0], [0, 0.9, 0.08], [-0.05, 0, 0.5], [0.05, 0, 0.5], [0, 0, 0.6]]).rotateY(a), SLATE)), part(post(0.075, 0.06, 1.0, 6).translate(0, 0.6, 0), CREAM), part(box(0.44, 0.09, 0.44, 0.03).translate(0, 1.6, 0), DARK), part(box(0.5, 0.08, 0.5, 0.03).translate(0, 2.1, 0), DARK),
    turn(4, (a) => part(box(0.05, 0.44, 0.05, 0.01).translate(0.2, 1.85, 0.2).rotateY(a), DARK, { ink: 0.01 })), part(box(0.26, 0.4, 0.26, 0.08).translate(0, 1.85, 0), 0, { glow: 2.2 }), part(post(0.05, 0.015, 0.3, 5).translate(0, 2.13, 0), DARK),
  ]),
  // ---- what lies about: the jewels are in chests.js
  heal: () => join([part(box(0.34, 0.3, 0.16, 0.05), CREAM, { ink: 0.014 }), two((s) => [part(box(0.2, 0.065, 0.02, 0.005).translate(0, 0, s * 0.085), 0, { glow: 1.7 }), part(box(0.065, 0.2, 0.02, 0.005).translate(0, 0, s * 0.086), 0, { glow: 1.7 })]), part(arc(0.07, 0, 3.1416, 0.018, 0.018, 6).translate(0, 0.15, 0), DARK, { ink: 0 })]),
  relic: () => join([part(new THREE.OctahedronGeometry(0.2).scale(0.8, 1.2, 0.8), 0, { glow: 1.6 }), part(arc(0.27, 0, 6.283, 0.022, 0.022, 16).rotateX(1.2), BRASS, { ink: 0.01 })]),
};
Object.assign(SHAPES, JEWEL);
const shape = (k) => kept(k, () => SHAPES[k]());

const _to = new THREE.Vector3();
export class Props {
  constructor(M) {
    this.M = M; this.group = new THREE.Group(); this.group.name = 'mission-props'; M.scene.add(this.group);
    this.t = 0; this.drops = new Map(); this.going = []; this.dropMat = {}; this.set = []; this.lights = []; this.shine = new Shine(this.group);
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
      const g = at(c), L = LOOK[c.kind], v = c.kind === 'vault', mat = paint(L.col), Q = chestShape(c.kind); g.rotation.y = (c.x * 7 + c.z) % 6.28;
      const kit = new THREE.Group(); kit.scale.setScalar(L.size); g.add(kit); add(kit, Q.base, mat);
      const lid = add(kit, Q.lid, mat, Q.y); lid.position.z = Q.z;
      const b = shine(g, L.col, ...L.beam), glow = shine(g, L.col, 0.55 * L.size, 3.4 * L.size), ice = v ? add(g, kept('ice', () => merge([turn(7, (a, i) => shard(V(Math.sin(a) * 1.15, -0.2, Math.cos(a) * 0.85), V(Math.sin(a) * 0.35, 1.7 + (i % 3) * 0.35, Math.cos(a) * 0.3), 0.42, i))])), glass(0x7fd8ff, 0.9), 0, false) : null;
      glow.visible = false; glow.position.y = 0.5 * L.size;
      return { g, kit, lid, mat, b, glow, ice, L, open: 0, v: 0, popT: 0 };
    });
    // the rifts to get through, one at a time: a broken ring across the street with a skin of light in it
    this.gates = (M.map.gates || []).map((q, i, L) => {
      const g = at(q), n = L[i + 1] || L[i - 1] || M.map.core, mat = paint(LIVE), ring = add(g, kept('gate', () => join([turn(10, (a, k) => [part(arc(5.2, a + 0.03, a + 0.58, k % 2 ? 0.34 : 0.46, 0.3, 4), 0x2b2448, { ink: 0.05 }), part(arc(4.72, a + 0.06, a + 0.55, 0.06, 0.34, 4), 0, { glow: 1.1 })]), turn(5, (a) => part(hull([[-0.28, 5.5, 0], [0.28, 5.5, 0], [0, 5.5, 0.28], [0, 5.5, -0.28], [0, 6.9, 0]]).rotateZ(a), 0, { gem: 1 }))])), mat, 4.1);
      const skin = add(g, kept('gate-skin', () => new THREE.CircleGeometry(4.75, 40)), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uK: { value: 1 }, uC: { value: new THREE.Color(LIVE) } },
        vertexShader: 'varying vec2 vP; void main(){ vP = position.xy / 4.75; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'varying vec2 vP; uniform float uT, uK; uniform vec3 uC; void main(){ float r = length(vP), a = atan(vP.y, vP.x), s = sin(a * 5.0 + log(r + 0.08) * 7.0 + uT * 3.0), w = smoothstep(0.55, 1.0, s) * r; float left = step(a / 6.2832 + 0.5, uK) * smoothstep(0.05, 0.0, abs(r - 0.93)); gl_FragColor = vec4(uC * (0.05 + w * 0.5 + pow(r, 5.0) * 0.6) + vec3(0.9, 1.0, 1.0) * left, 1.0); }' }), 4.1, false); skin.renderOrder = 4;
      g.rotation.y = Math.atan2(n.x - q.x, n.z - q.z); return { g, ring, skin, mat, b: shine(g, LIVE, 1.6, 48) };
    });
    // the place that has to be held
    if (M.map.siege) { const q = M.map.siege, g = at(q), f = field([1.1, 0.6, 0.2], q.r, 0.9); g.add(f); this.held = { g, f, b: shine(g, 0xffb35c, 1, 46) }; }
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
  samples() { this.craft(); this.shine.start(); const s = this.M.map.start, p = this.M.at(s.x, s.z, 1); this.shine.add(p.x, p.y, p.z, p.y, 1, 0xffffff, 0); this.shine.done(0); return [...Object.keys(MATERIALS), 'heal'].map((k) => new THREE.Mesh(shape(k), this.tint(this.colour(k)))); }
  craft() { if (!this.skiff) { this.skiff = makeCraft('skiff'); this.skiff.scale.multiplyScalar(1.15); this.skiff.visible = false; this.group.add(this.skiff); } return this.skiff; }
  colour(k) { return GEM[k] ?? GEM.relic; }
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
    const using = [...S.players.values()].map((p) => p.using);
    S.caches.forEach((c, i) => {
      const P = this.caches[i], on = ready(c); P.g.visible = !c.hid; if (c.hid) return;
      // (what a boss sat on comes up out of the ground once it is down)
      if (c.after && P.popT < 1) { P.popT = Math.min(1, P.popT + dt * 0.8); const q = P.popT, b = 1 + 2.2 * (q - 1) ** 3 + 1.2 * (q - 1) ** 2; P.kit.scale.setScalar(P.L.size * Math.max(0.01, b)); P.kit.position.y = (1 - q) * 1.5; P.kit.rotation.y = (1 - q) * 9; }
      // the lid is thrown up, and swings; while somebody works at it, the whole box shakes
      P.v += ((c.open ? 1 : 0) - P.open) * dt * 190 - P.v * Math.min(1, dt * 9); P.open = Math.max(0, Math.min(1.25, P.open + P.v * dt)); P.lid.rotation.x = -P.open * 1.85;
      const busy = !c.open && using.includes(c.id); P.kit.rotation.z = busy ? Math.sin(t * 46) * 0.018 : 0; if (!c.open) P.lid.rotation.x = busy ? -0.05 - 0.05 * Math.abs(Math.sin(t * 23)) : 0;
      P.mat.uniforms.uK.value = c.open ? 0.8 : busy ? 1.5 : on ? 0.9 + 0.3 * Math.sin(t * 4) : 0.3; P.b.visible = !c.open; P.b.material.uniforms.uK.value = on ? 1 : 0.4; if (P.ice) P.ice.visible = !on && !c.open;
      if (c.open) { P.openT = (P.openT || 0) + dt; P.glow.visible = true; P.glow.material.uniforms.uK.value = 1.6 * Math.exp(-P.openT * 1.2) + 0.25; }
    });
    this.gates.forEach((P, i) => {
      const on = S.phase === 'gates', now = on && i === S.gate.n, next = on && i === S.gate.n + 1; P.g.visible = now || next; if (!P.g.visible) return;
      const k = S.gate.T ? Math.max(0, S.gate.t / S.gate.T) : 1, hot = now && S.gate.t < 6, c = hot ? 0xff4a5a : LIVE; if (P.c !== c) { P.c = c; P.mat.uniforms.uC.value.set(c); P.skin.material.uniforms.uC.value.set(c); P.b.material.uniforms.uC.value.set(c); }
      P.ring.rotation.z = t * (now ? 0.6 : 0.15); P.mat.uniforms.uK.value = now ? (hot ? 1 + 0.5 * Math.sin(t * 14) : 1.2) : 0.25; P.skin.visible = now; P.skin.material.uniforms.uT.value = t; P.skin.material.uniforms.uK.value = k; P.b.material.uniforms.uK.value = now ? 1.4 : 0.35; P.ring.scale.setScalar(now ? 1 : 0.7);
    });
    if (this.held) { const on = S.phase === 'siege'; this.held.g.visible = on; this.held.f.uniforms.uT.value = t; this.held.f.uniforms.uK.value = on ? 1 + 0.25 * Math.sin(t * 3) : 0; this.held.b.visible = on && !S.siege.n; }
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
    this.shine.start();
    for (const [id, m] of this.drops) {
      const u = m.userData;
      if (!S.drops.has(id)) { this.drops.delete(id); u.b?.removeFromParent(); u.b?.material.dispose(); u.to = this.taker(u.x, u.z); u.goT = 0; u.from = m.position.clone(); this.going.push(m); continue; }
      // thrown out of whatever held it, twice off the ground, and then it floats there and turns
      u.t += dt; const a = Math.min(1, u.t / 0.55), b = Math.max(0, Math.min(1, (u.t - 0.55) / 0.28)), rest = Math.max(0, Math.min(1, (u.t - 0.7) * 2.2));
      m.position.x = u.x0 + (u.x - u.x0) * ease(a); m.position.z = u.z0 + (u.z - u.z0) * ease(a);
      m.position.y = u.y + u.lift + (u.y0 - u.y) * (1 - a) + Math.sin(a * 3.1416) * u.up + Math.sin(b * 3.1416) * 0.35 + rest * (0.42 + Math.sin(t * 2.2 + id) * 0.09);
      m.rotation.y = t * 1.5 + id * 2 + (1 - a) * 14; m.rotation.z = (1 - rest) * Math.sin(u.t * 11) * 0.7;
      this.shine.add(m.position.x, m.position.y, m.position.z, u.y, u.r, u.c, id * 0.37, 0.55 + 0.45 * a);
      if (u.b) { u.b.visible = a >= 1; u.b.material.uniforms.uT.value = t; u.b.position.set(u.x, u.y + 0.05, u.z); }
    }
    // (taken: it flies to whoever took it)
    this.going = this.going.filter((m) => {
      const u = m.userData, k = Math.min(1, (u.goT += dt) / 0.24), to = u.to?.() || u.from; m.position.lerpVectors(u.from, to, k * k); m.position.y += Math.sin(k * 3.1416) * 0.4; m.scale.setScalar(u.s * (1 - k * 0.75)); m.rotation.y += dt * 20;
      this.shine.add(m.position.x, m.position.y, m.position.z, u.y, u.r * (1 + k), u.c, 0.3, 1.2 * (1 - k)); if (k < 1) return true; m.removeFromParent(); return false;
    });
    this.shine.done(t);
  }
  // who is nearest to what was taken: where they are, as they go on moving
  taker(x, z) {
    const M = this.M; let best = null, bd = 30; for (const p of M.S.players.values()) { const d = Math.hypot(p.x + M.off.x - x, p.z + M.off.z - z); if (!p.down && !p.gone && d < bd) { bd = d; best = p; } }
    return best && (() => (best.id === M.me && M.P ? _to.copy(M.P.pos).setY(M.P.pos.y + 1) : _to.set(best.x + M.off.x, M.floor(best.x, best.z) + 1, best.z + M.off.z)));
  }
  makeDrop(d) {
    const M = this.M, c = this.colour(d.item), m = new THREE.Mesh(shape(SHAPES[d.item] ? d.item : 'relic'), this.tint(c)), n = TIERS[MATERIALS[d.item]?.tier]?.n || 0;
    // (out of the box that was just opened, or up from where a Ryft fell)
    const box = M.S.caches.findIndex((q) => q.open && Math.hypot(q.x - d.x, q.z - d.z) < 3), from = box >= 0 && (this.caches[box].openT || 0) < 2 ? M.S.caches[box] : d, y = M.floor(d.x, d.z), x = d.x + M.off.x, z = d.z + M.off.z, s = 1.5 + n * 0.16 + Math.min(0.3, (d.n || 1) * 0.02);
    Object.assign(m.userData, { x, z, y, x0: from.x + M.off.x, z0: from.z + M.off.z, y0: y + (from === d ? 0.9 : 0.8), t: -((d.id * 7) % 5) * 0.05, up: 1.3 + ((d.id * 3) % 4) * 0.3, lift: 0.34 * s * 0.5, s, c, r: 0.75 + n * 0.17 });
    m.scale.setScalar(s); m.position.set(m.userData.x0, m.userData.y0, m.userData.z0);
    // (a good many of them: two more by it)
    if (d.n >= 4) for (let i = 0; i < (d.n >= 9 ? 3 : 2); i++) { const o = new THREE.Mesh(m.geometry, m.material), a = i * 2.3 + 1; o.scale.setScalar(0.52); o.position.set(Math.sin(a) * 0.27, -0.13 + i * 0.05, Math.cos(a) * 0.27); o.rotation.set(0.3, i * 2, 0.4 - i * 0.5); m.add(o); }
    if (n >= 2) { const b = (m.userData.b = light(c, 0.16 + n * 0.03, 2.6 + n * 1.9)); b.visible = false; this.group.add(b); }
    this.group.add(m); return m;
  }
  dispose() { this.shine.dispose(); this.group.removeFromParent(); this.group.traverse((o) => { if (o.isMesh && !this.inSkiff(o)) o.material.dispose(); }); for (const m of Object.values(this.dropMat)) m.dispose(); }
  inSkiff(o) { for (let p = o; p; p = p.parent) if (p === this.skiff) return true; return false; } // (its pieces are shared with the rest of the game)
}
