import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MATERIALS, TIERS } from '../../data/loot.js';
import { clockTexture } from '../chars/temporal.js';
import { makeCraft } from '../models.js';

// THE MISSION'S THINGS on the street: the echoes, the anchors, the boxes, what lies about to be picked up, and the skiff
// that comes for you. Plain shapes in dark metal with one colour of light each: that colour is what it is.
const metal = new THREE.MeshStandardMaterial({ color: 0x2a2732, roughness: 0.5, metalness: 0.6, flatShading: true });
const glow = (c, k = 2, o = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), transparent: o < 1, opacity: o, depthWrite: o >= 1, blending: o < 1 ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide });
const beam = (c, r, h) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.3, h, 14, 1, true).translate(0, h / 2, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color(c) }, uK: { value: 1 } }, vertexShader: 'varying float vY; void main(){ vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying float vY; uniform vec3 uC; uniform float uK; void main(){ gl_FragColor = vec4(uC * pow(1.0 - vY, 2.0) * 0.55 * uK, 1.0); }' })); m.renderOrder = 3; return m; };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export class Props {
  constructor(M) {
    this.M = M; this.group = new THREE.Group(); this.group.name = 'mission-props'; M.scene.add(this.group);
    this.t = 0; this.drops = new Map(); this.dropGeo = new THREE.OctahedronGeometry(0.17, 0).scale(1, 1.5, 1); this.dropMat = {}; this.set = [];
    const at = (o, y = 0) => { const g = new THREE.Group(); g.position.set(o.x + M.off.x, M.floor(o.x, o.z) + y, o.z + M.off.z); this.group.add(g); this.set.push([g, o]); return g; };
    const add = (g, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = !mat.transparent; g.add(m); return m; };
    // an echo: a clock hand caught in a crystal, over a face on the ground
    this.keys = M.map.keys.map((k) => {
      const g = at(k), cr = add(g, new THREE.OctahedronGeometry(0.62, 0).scale(0.7, 1.5, 0.7), glow(0x9a5cff, 1.1, 0.55), 0, 1.9), hand = add(g, mergeGeometries([new THREE.BoxGeometry(0.07, 1.15, 0.05), new THREE.BoxGeometry(0.3, 0.07, 0.05).translate(0, 0.3, 0)]), glow(0xffc46a, 2), 0, 1.9), b = beam(0x9a5cff, 0.5, 38);
      const f = add(g, new THREE.PlaneGeometry(4.6, 4.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: clockTexture(), color: 0xb98cff, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending }), 0, 0.1); f.renderOrder = 2; g.add(b);
      return { g, cr, hand, b, f };
    });
    // an anchor: a pylon on three feet with a ring that closes as it charges
    this.anchors = M.map.anchors.map((a) => {
      const g = at(a), feet = [0, 1, 2].map((i) => new THREE.BoxGeometry(0.22, 0.16, 1.1).translate(0, 0.08, 0.6).rotateY((i * Math.PI * 2) / 3));
      add(g, mergeGeometries([...feet, new THREE.CylinderGeometry(0.2, 0.42, 2.1, 6).translate(0, 1.1, 0), new THREE.CylinderGeometry(0.5, 0.3, 0.3, 6).translate(0, 2.25, 0)]), metal);
      const core = add(g, new THREE.OctahedronGeometry(0.3, 0), glow(0x59d8ff, 1.6), 0, 2.85), ring = add(g, new THREE.TorusGeometry(0.72, 0.045, 6, 40), glow(0x59d8ff, 1.6), 0, 2.85);
      const pad = add(g, new THREE.RingGeometry(8.85, 9, 72).rotateX(-Math.PI / 2), glow(0x59d8ff, 1, 0.55), 0, 0.12), arc = add(g, new THREE.RingGeometry(1.5, 1.85, 64, 1).rotateX(-Math.PI / 2), glow(0x59d8ff, 2, 0.95), 0, 0.13), b = beam(0x59d8ff, 0.4, 30);
      const tether = add(g, new THREE.CylinderGeometry(0.06, 0.06, 1, 6, 1, true).translate(0, 0.5, 0), glow(0x59d8ff, 1.6, 0.8)); g.add(b);
      return { g, core, ring, pad, arc, b, tether };
    });
    this.caches = M.map.caches.map((c) => {
      const g = at(c), v = c.kind === 'vault', s = v ? 1.5 : 1, col = v ? 0xffb840 : 0x5fe08a; g.rotation.y = (c.x * 7 + c.z) % 6.28;
      add(g, mergeGeometries([new THREE.BoxGeometry(1.3 * s, 0.62 * s, 0.8 * s).translate(0, 0.31 * s, 0), new THREE.BoxGeometry(1.42 * s, 0.1, 0.92 * s).translate(0, 0.05, 0), new THREE.BoxGeometry(0.12, 0.7 * s, 0.9 * s).translate(-0.45 * s, 0.35 * s, 0), new THREE.BoxGeometry(0.12, 0.7 * s, 0.9 * s).translate(0.45 * s, 0.35 * s, 0)]), metal);
      const lid = new THREE.Group(); lid.position.set(0, 0.62 * s, -0.4 * s); g.add(lid); const l = add(lid, new THREE.BoxGeometry(1.3 * s, 0.16 * s, 0.8 * s), metal, 0, 0.08 * s, 0.4 * s);
      const strip = add(l, new THREE.BoxGeometry(0.7 * s, 0.05, 0.82 * s), glow(col, 1.8), 0, 0, 0.01), b = beam(col, 0.3 * s, 9); g.add(b);
      const ice = v ? add(g, new THREE.IcosahedronGeometry(1.7, 0).scale(1, 0.8, 0.85), glow(0x7fd8ff, 0.7, 0.35), 0, 0.7) : null;
      return { g, lid, strip, b, ice, open: 0 };
    });
    { // where the skiff comes down
      const g = at(M.map.beacon), r = M.map.beacon.r;
      this.pad = { g, ring: add(g, new THREE.RingGeometry(r - 0.22, r, 72).rotateX(-Math.PI / 2), glow(0xff8a3d, 1.6, 0.85), 0, 0.12), in: add(g, new THREE.RingGeometry(r - 0.7, r - 0.55, 12, 1).rotateX(-Math.PI / 2), glow(0xff8a3d, 1.6, 0.6), 0, 0.12), b: beam(0xff8a3d, 0.9, 60) };
      const post = add(g, mergeGeometries([new THREE.CylinderGeometry(0.1, 0.24, 1.2, 6).translate(0, 0.6, 0), new THREE.BoxGeometry(0.55, 0.36, 0.2).rotateX(-0.5).translate(0, 1.25, 0)]), metal); this.pad.lamp = add(post, new THREE.BoxGeometry(0.42, 0.24, 0.06).rotateX(-0.5), glow(0xff8a3d, 1.8), 0, 1.3, 0.1); g.add(this.pad.b);
      this.skiffY = 90;
    }
  }
  // the ground has moved under them (missionRun.settle)
  lay() {
    const M = this.M; for (const [g, o] of this.set) g.position.y = M.floor(o.x, o.z);
    for (const m of this.drops.values()) m.userData.y = M.floor(m.position.x - M.off.x, m.position.z - M.off.z);
  }
  update(dt) {
    const M = this.M, S = M.S, t = (this.t += dt), ready = (o) => (S.usable ? o.up && !S.guarded(o.id) : o.ready);
    S.keys.forEach((k, i) => {
      const P = this.keys[i]; P.g.visible = !k.got; if (k.got) return;
      const on = ready(k); P.cr.rotation.y = t * 0.6; P.cr.position.y = P.hand.position.y = 1.9 + Math.sin(t * 1.3 + i) * 0.12; P.hand.rotation.set(0, t * 0.6, Math.floor(t * 2) * 0.52 * (on ? 1 : 0.05)); P.b.material.uniforms.uK.value = on ? 1.5 : 0.7; P.f.rotation.y = -t * 0.2;
    });
    S.anchors.forEach((a, i) => {
      const P = this.anchors[i], live = S.phase === 'anchors', full = a.k >= 1, col = a.blocked && a.on && !full ? 0xff3a4a : full ? 0x6dffb0 : 0x59d8ff;
      if (P.col !== col) { P.col = col; for (const m of [P.core, P.ring, P.pad, P.arc, P.tether]) m.material.color.set(col).multiplyScalar(1.6); P.b.material.uniforms.uC.value.set(col); }
      P.core.rotation.y = t * (1 + a.k * 5); P.ring.rotation.set(Math.sin(t) * 0.4, t * (0.5 + a.k * 3), 0); P.pad.visible = live && a.on && !full; P.b.visible = live && !a.on; P.arc.visible = a.on;
      const n = Math.max(1, Math.round(a.k * 64)) * 6; P.arc.geometry.setDrawRange(0, n);
      P.tether.visible = a.on && live;
      if (P.tether.visible) { const B = M.breach.eye.position, d = V(B.x, B.y, B.z).add(M.breach.group.position).sub(P.g.position).sub(V(0, 2.85, 0)), l = d.length(); P.tether.position.set(0, 2.85, 0); P.tether.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); const w = (0.5 + a.k * 2.4) * (0.8 + 0.2 * Math.sin(t * 20)); P.tether.scale.set(w, l, w); }
    });
    S.caches.forEach((c, i) => { const P = this.caches[i], on = ready(c); P.open += ((c.open ? 1 : 0) - P.open) * Math.min(1, dt * 5); P.lid.rotation.x = -P.open * 1.9; P.strip.visible = !c.open; P.b.visible = !c.open; P.b.material.uniforms.uK.value = on ? 1 : 0.4; if (P.ice) P.ice.visible = !on && !c.open; });
    // the pad and the skiff
    const ph = S.phase, coming = ph === 'extract' || ph === 'land', B = this.pad;
    B.g.visible = S.sealed && S.phase !== 'boss' || coming; B.in.rotation.y = t * 0.6; B.b.material.uniforms.uK.value = coming ? 1.6 + Math.sin(t * 6) * 0.4 : 0.9;
    const want = ph === 'land' ? 4.2 : ph === 'extract' && S.extractT < 9 ? 4.2 + S.extractT * 8 : 90;
    if (want < 88 || this.skiffY < 80) {
      if (!this.skiff) { this.skiff = makeCraft('skiff'); this.skiff.scale.multiplyScalar(1.15); this.group.add(this.skiff); }
      this.skiffY += (want - this.skiffY) * Math.min(1, dt * 1.6);
      this.skiff.visible = this.skiffY < 86; this.skiff.position.set(B.g.position.x, B.g.position.y + this.skiffY + Math.sin(t * 1.7) * 0.15, B.g.position.z); this.skiff.rotation.y = 0.8 + this.skiffY * 0.02;
    }
    // what lies about
    for (const d of S.drops.values()) if (!this.drops.has(d.id)) this.drops.set(d.id, this.makeDrop(d));
    for (const [id, m] of this.drops) {
      if (!S.drops.has(id)) { m.removeFromParent(); this.drops.delete(id); continue; }
      m.rotation.y = t * 2 + id; m.position.y = m.userData.y + 0.55 + Math.sin(t * 2.5 + id) * 0.1;
    }
  }
  makeDrop(d) {
    const M = this.M, c = d.item === 'heal' ? '#6dffb0' : TIERS[MATERIALS[d.item]?.tier]?.color || '#ffffff', mat = (this.dropMat[c] ||= glow(c, 1.7)), m = new THREE.Mesh(this.dropGeo, mat), n = TIERS[MATERIALS[d.item]?.tier]?.n || 0;
    m.scale.setScalar(1 + n * 0.14); m.position.set(d.x + M.off.x, 0, d.z + M.off.z); m.userData.y = M.floor(d.x, d.z);
    if (n >= 2) { const b = beam(c, 0.12, 3 + n * 1.6); b.position.y = -0.4; m.add(b); }
    this.group.add(m); return m;
  }
  dispose() { this.group.removeFromParent(); this.group.traverse((o) => { if (o.isMesh && o !== this.skiff && !this.inSkiff(o)) { o.geometry.dispose(); if (o.material !== metal) o.material.dispose(); } }); }
  inSkiff(o) { for (let p = o; p; p = p.parent) if (p === this.skiff) return true; return false; } // (its pieces are shared with the rest of the game)
}
