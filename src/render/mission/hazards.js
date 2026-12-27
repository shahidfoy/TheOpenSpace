import * as THREE from 'three';

// WHAT IS ABOUT TO HIT YOU, on the ground, for as long as it is wound up: a shape that fills until the blow lands.
// Yellow can be blocked and parried, red only got out of. The rules laid it down (sim/mission/foes.js) and everybody
// sees the same one; whether it hits you is settled here, on your own machine, against where you really are. So a dodge
// that looked right is right, however far away the host is.
const COL = { yellow: new THREE.Color(1.0, 0.72, 0.08), red: new THREE.Color(1.0, 0.1, 0.16) };
const quad = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function material() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    uniforms: { uK: { value: 0 }, uCol: { value: new THREE.Color() }, uShape: { value: 0 }, uArc: { value: 1 }, uSize: { value: new THREE.Vector2(1, 1) }, uHit: { value: 0 }, uR: { value: 0 } },
    vertexShader: 'varying vec2 vP; uniform vec2 uSize; void main(){ vP = vec2(position.x, position.z) * uSize; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    // shape 0: a circle · 1: a cone, ahead (+z) · 2: a line, ahead · 3: a ring that runs outward (uR, m)
    fragmentShader: `varying vec2 vP; uniform float uK, uShape, uArc, uHit, uR; uniform vec3 uCol; uniform vec2 uSize;
      void main(){
        float r = length(vP), e, fill, line;
        if (uShape < 0.5) { e = uSize.x - r; fill = step(r, uSize.x * uK); }
        else if (uShape < 1.5) { float a = abs(atan(vP.x, vP.y)); e = min(uSize.x - r, (uArc - a) * max(r, 0.4)); fill = step(r, uSize.x * uK); }
        else if (uShape < 2.5) { e = min(uSize.x - abs(vP.x), uSize.y - abs(vP.y)); fill = step(vP.y, uSize.y * (uK * 2.0 - 1.0)); }
        else { if (uHit < 0.5) { e = 1.6 - abs(r - 1.7); fill = uK; } else { e = 0.75 - abs(r - uR); fill = 1.0; } }
        if (e < 0.0) discard;
        line = 1.0 - smoothstep(0.05, 0.12, e);
        float hatch = step(0.62, fract((vP.x + vP.y * 0.7) * 1.3)) * 0.12, a = max(line * 0.95, 0.16 + hatch + fill * 0.3);
        if (uHit > 0.5) a = uShape > 2.5 ? 0.9 * smoothstep(0.0, 0.6, e) : a * (1.0 - uK) + 0.5 * (1.0 - uK);
        gl_FragColor = vec4(uCol * (0.9 + line * 0.8 + uHit * 1.2), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export class Hazards {
  // M: the mission on this machine (missionRun.js)
  constructor(M, group) { this.M = M; this.group = group; this.list = []; this.pool = []; }
  add(h) {
    const m = this.pool.pop() || new THREE.Mesh(quad, material()), U = m.material.uniforms;
    m.frustumCulled = false; m.renderOrder = 3; m.visible = true; m.name = 'hazard'; this.group.add(m);
    const shape = { circle: 0, melee: 1, line: 2, ring: 3 }[h.k];
    U.uShape.value = shape; U.uCol.value.copy(COL[h.tell] || COL.red); U.uHit.value = 0; U.uK.value = 0; U.uArc.value = h.arc || 1;
    const w = h.k === 'line' ? h.w / 2 : h.r, l = h.k === 'line' ? h.len / 2 : h.r;
    U.uSize.value.set(w, l); m.scale.set(w, 1, l);
    this.list.push(Object.assign(h, { m, t: 0, done: false, hitMe: false, shown: false }));
  }
  cancel(f) { for (const h of this.list) if (h.f === f && !h.done) h.off = true; }
  put(h) {
    const M = this.M, m = h.m; let x = h.x, z = h.z;
    if (h.k === 'line') { x += Math.sin(h.yaw) * h.len / 2; z += Math.cos(h.yaw) * h.len / 2; }
    m.position.set(x + M.off.x, M.floor(x, z) + 0.12, z + M.off.z); m.rotation.y = h.yaw || 0;
  }
  // is a point (zone metres, h: over the ground) in it?
  in(h, x, z, up, pad = 0.35) {
    const dx = x - h.x, dz = z - h.z, d = Math.hypot(dx, dz);
    if (h.k === 'circle') return d < h.r + pad && up < 2.6;
    if (h.k === 'melee') return d < h.r + pad && up < 3.6 && (d < 1 || Math.abs(wrap(Math.atan2(dx, dz) - h.yaw)) < h.arc + 0.15);
    const a = dx * Math.sin(h.yaw) + dz * Math.cos(h.yaw), b = dx * Math.cos(h.yaw) - dz * Math.sin(h.yaw);
    return a > -0.6 && a < h.len + pad && Math.abs(b) < h.w / 2 + pad && up < 3;
  }
  update(dt) {
    const M = this.M, me = M.mine(), keep = [];
    for (const h of this.list) {
      const f = M.S.foes.get(h.f), U = h.m.material.uniforms, stopped = f?.frozen > 0;
      if (h.off || (!f && !h.done)) { this.free(h); continue; }
      h.t += stopped && !h.done ? 0 : dt * (h.done ? 1 : f?.timeK ?? 1);
      if (h.k === 'melee' && f && !h.done) { h.x = f.x; h.z = f.z; h.yaw = f.yaw; }
      this.put(h);
      if (!h.done) {
        const k = Math.min(1, h.t / h.T); U.uK.value = k;
        if (!h.shown && h.t > h.T - 0.3) { h.shown = true; M.glint(h); }
        if (k < 1) { keep.push(h); continue; }
        h.done = true; h.t = 0; U.uHit.value = 1; U.uK.value = 0;
        M.landed(h);
        if (h.k !== 'ring' && !h.rush && me) this.settle(h, me);
      }
      // afterwards: the ring running out, a charge going by, or a flash that fades
      if (h.k === 'ring') {
        const r = h.v * h.t; U.uR.value = r;
        if (me && !h.hitMe && Math.abs(Math.hypot(me.x - h.x, me.z - h.z) - r) < 0.8 && me.up < 0.7) { h.hitMe = true; M.struck(h, me); }
        if (r < h.r) keep.push(h); else this.free(h);
      } else if (h.rush) {
        U.uK.value = Math.min(1, h.t * h.rush / h.len);
        if (me && f && !h.hitMe && Math.hypot(me.x - f.x, me.z - f.z) < h.w * 0.75 + 0.4 && me.up < 3) { h.hitMe = true; M.struck(h, me); }
        if (h.t * h.rush < h.len) keep.push(h); else this.free(h);
      } else { U.uK.value = Math.min(1, h.t / 0.28); if (h.t < 0.28) keep.push(h); else this.free(h); }
    }
    this.list = keep;
  }
  settle(h, me) {
    // in it; or dashing out of it just now, which is the perfect dodge
    if (this.in(h, me.x, me.z, me.up) || (me.from && this.in(h, me.from.x, me.from.z, 0))) this.M.struck(h, me);
  }
  // would standing at (x, z) be a bad idea? (for the tests' own player)
  danger(x, z) { return this.list.some((h) => !h.done && this.in(h, x, z, 0, 0.8)); }
  free(h) { h.m.visible = false; h.m.removeFromParent(); this.pool.push(h.m); }
  clear() { for (const h of this.list) this.free(h); this.list = []; }
  dispose() { this.clear(); for (const m of this.pool) m.material.dispose(); this.pool = []; }
}
