import * as THREE from 'three';

// Sword VFX for the surface mech, condensed from the Noir arena's fx.js: slash crescents swept along the move's
// arc, ribbon trails sampled from each blade, stretched HDR sparks, ground shock rings and laser beams.
// One SwordFx serves every mech in the scene (player and arena enemies); everything is pooled.
// In the streets the same swings are PRINTED instead (setPrint(true), osm/streetFight.js): flat paper, orange and ink with
// hard edges, no glow, so they read on a white pavement at noon as well as at night and never bloom over the fighters.

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _m = new THREE.Matrix4();
const _d = new THREE.Object3D();

export class SwordFx {
  constructor(scene) {
    const before = scene.children.length;
    this.scene = scene;
    this.initCrescents();
    this.initSparks();
    this.initRings();
    this.trails = [];
    this.trail = this.makeTrail(0x5fdcff);
    this.visible = true;
    this.print = false; this.clock = 0;
    for (const o of scene.children.slice(before)) o.name ||= 'sword-fx'; // (known by it: patient.js has each of them drawn once while the street loads)
  }
  setPrint(on) {
    if (this.print === on) return;
    this.print = on;
    const b = on ? THREE.NormalBlending : THREE.AdditiveBlending;
    for (const c of this.cres) { c.m.material.blending = b; c.m.material.uniforms.print.value = on ? 1 : 0; }
    for (const t of this.trails) this.inkTrail(t);
  }
  inkTrail(t) { t.mesh.material.blending = this.print ? THREE.NormalBlending : THREE.AdditiveBlending; t.mesh.material.uniforms.print.value = this.print ? 1 : 0; }

  initCrescents() {
    this.cres = [];
    const geo = new THREE.RingGeometry(0, 1, 96, 1);
    for (let i = 0; i < 16; i++) {
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
        uniforms: { a0: { value: 0 }, head: { value: 0 }, sgn: { value: 1 }, tail: { value: 2 }, inner: { value: 0.4 }, alpha: { value: 1 }, color: { value: new THREE.Color() }, print: { value: 0 } },
        vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: `varying vec2 vP; uniform float a0, head, sgn, tail, inner, alpha; uniform vec3 color; uniform float print;
          void main(){
            float r = length(vP);
            if (r < inner) discard;
            float ang = atan(vP.y, vP.x);
            float rel = mod((ang - a0) * sgn, 6.2831853);
            float h = (head - a0) * sgn;
            if (rel > h) discard;
            float along = smoothstep(h - tail, h, rel);
            float rt = (r - inner) / (1.0 - inner);
            if (print > 0.5) {
              // the outer third of the arc only (the fighter shows through the rest), thin at the tail, its inner side
              // combed out; at the end it is eaten from the inside, not faded
              float comb = 0.5 + 0.5 * sin(rt * 47.0 + a0) * sin(rt * 19.0), from = 1.0 - 0.42 * along * alpha * (0.62 + 0.38 * comb), w = fwidth(rt) * 1.5;
              float in_ = smoothstep(from - w, from + w, rt);
              if (in_ < 0.02) discard;
              float ink = 1.0 - smoothstep(from + 0.05, from + 0.05 + w, rt) * (1.0 - smoothstep(0.95 - w, 0.95, rt));
              float core = smoothstep(0.8, 0.8 + w, rt) * (1.0 - smoothstep(0.92, 0.92 + w, rt)) * smoothstep(0.55, 0.6, along * alpha);
              gl_FragColor = vec4(mix(mix(color, vec3(0.86, 0.82, 0.73), core), vec3(0.006, 0.005, 0.008), ink), in_);
              #include <colorspace_fragment>
              return;
            }
            float radial = pow(rt, 2.2) * smoothstep(1.0, 0.9, rt);
            float edge = smoothstep(0.86, 0.97, rt) * smoothstep(1.0, 0.97, rt);
            float a = (radial * 0.9 + edge * 1.6) * along * alpha;
            gl_FragColor = vec4(color * a * 2.2, a);
          }`,
      });
      const m = new THREE.Mesh(geo, mat);
      m.visible = false; m.frustumCulled = false;
      this.scene.add(m);
      this.cres.push({ m, life: 0, max: 0.25, a0: 0, a1: 0, dur: 0.1, t: 0 });
    }
    this.crI = 0;
  }
  // center: world point; U, V: world unit vectors of the arc plane; radius outer, innerFrac: inner/outer
  crescent(center, U, V, a0, a1, dur, { radius = 2, innerFrac = 0.45, color = 0x9fefff, life = 0.22, tail = 2.6 } = {}) {
    const c = this.cres[this.crI]; this.crI = (this.crI + 1) % this.cres.length;
    const W = _v.crossVectors(U, V).normalize();
    _m.makeBasis(U, V, W);
    c.m.quaternion.setFromRotationMatrix(_m);
    c.m.position.copy(center);
    c.m.scale.setScalar(radius);
    const u = c.m.material.uniforms;
    u.a0.value = a0; u.sgn.value = Math.sign(a1 - a0) || 1; u.inner.value = innerFrac; u.tail.value = tail; u.alpha.value = 1;
    u.color.value.set(color);
    if (this.print) { if (u.color.value.b > u.color.value.r * 0.9) u.color.value.set(0xff5a1f); u.color.value.multiplyScalar(0.95); } // (the pale blue of a plain cut is our orange in print; the frenzy keeps its red)
    u.head.value = a0;
    c.a0 = a0; c.a1 = a1; c.dur = Math.max(0.01, dur); c.t = 0; c.life = c.max = dur + life;
    c.m.visible = true;
  }

  initSparks() {
    const N = this.NS = 520;
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0, -0.5);
    this.sparks = new THREE.InstancedMesh(geo, mat, N);
    this.sparks.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
    this.sparks.frustumCulled = false;
    this.sp = Array.from({ length: N }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, max: 1, c: new THREE.Color(), w: 0.05, g: 2, floor: 0 }));
    this.spI = 0;
    _d.scale.setScalar(0); _d.updateMatrix();
    for (let i = 0; i < N; i++) this.sparks.setMatrixAt(i, _d.matrix);
    this.scene.add(this.sparks);
  }
  sparksAt(pos, n, { color = 0xbff4ff, speed = 14, dir = null, spread = 1, life = 0.5, width = 0.07, grav = 3, intensity = 4, floor = -1e9 } = {}) {
    if (this.print) { n = Math.ceil(n * 0.3); intensity = 1; } // (a few flat chips among the shards: they start apart, so a held frame never shows a ball of light over the one who is hit)
    const col = new THREE.Color(color).multiplyScalar(intensity);
    for (let k = 0; k < n; k++) {
      const s = this.sp[this.spI]; this.spI = (this.spI + 1) % this.NS;
      s.p.copy(pos);
      _v.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize();
      if (dir) _v.multiplyScalar(spread).add(dir).normalize();
      s.v.copy(_v).multiplyScalar(speed * (0.35 + Math.random() * 0.9));
      if (this.print) s.p.addScaledVector(s.v, 0.35 / Math.max(1, s.v.length()));
      s.life = s.max = life * (0.5 + Math.random() * 0.8);
      s.c.copy(col); s.w = width; s.g = grav; s.floor = floor;
    }
  }

  initRings() {
    this.rings = [];
    const geo = new THREE.RingGeometry(0.85, 1, 64); geo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 10; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
      const m = new THREE.Mesh(geo, mat); m.visible = false; this.scene.add(m);
      this.rings.push({ m, life: 0, max: 0.4, r: 3 });
    }
    this.riI = 0;
  }
  ring(pos, r, { life = 0.45, color = 0x9fe8ff, k = 2 } = {}) {
    const R = this.rings[this.riI]; this.riI = (this.riI + 1) % this.rings.length;
    R.m.position.copy(pos);
    R.m.material.color.set(color).multiplyScalar(this.print ? 0.6 : k);
    R.life = R.max = this.print ? Math.min(life, 0.3) : life; R.r = this.print ? Math.min(1.4, r * 0.35) : r; // (in print it stays round their feet: a hoop across the street says nothing)
    R.m.visible = true;
  }

  makeTrail(color, n = 16) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    geo.setAttribute('alpha', new THREE.BufferAttribute(new Float32Array(n * 2), 1));
    const idx = [];
    for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setIndex(idx);
    const side = new Float32Array(n * 2); for (let i = 0; i < n; i++) side[i * 2 + 1] = 1; // (0 at the guard, 1 at the point)
    geo.setAttribute('side', new THREE.BufferAttribute(side, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
      uniforms: { color: { value: new THREE.Color(color).multiplyScalar(2) }, print: { value: 0 } },
      vertexShader: 'attribute float alpha; attribute float side; varying float vA, vS; void main(){ vA = alpha; vS = side; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 color; uniform float print; varying float vA, vS;
        void main(){
          if (print < 0.5) { gl_FragColor = vec4(color * vA, vA); return; }
          // a ribbon as long as the blade where it is now, narrowing to the point's own path behind it
          float from = 1.0 - 0.8 * vA, w = fwidth(vS) * 1.5 + 0.001;
          if (vA < 0.03 || vS < from) discard;
          float ink = max(1.0 - smoothstep(from + 0.07, from + 0.07 + w, vS), smoothstep(0.94 - w, 0.94, vS)), core = smoothstep(0.72, 0.72 + w, vS) * step(0.35, vA);
          gl_FragColor = vec4(mix(mix(vec3(0.95, 0.1, 0.013), vec3(0.86, 0.82, 0.73), core), vec3(0.006, 0.005, 0.008), ink), 1.0);
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    const tr = { mesh, n, base: [], tip: [], at: new Float64Array(n).fill(-9), fade: 0, on: true };
    for (let i = 0; i < n; i++) { tr.base.push(new THREE.Vector3()); tr.tip.push(new THREE.Vector3()); }
    this.trails.push(tr);
    if (this.print) this.inkTrail(tr);
    return tr;
  }
  pushTrail(base, tip, on, tr = this.trail) {
    // (in print the ribbon is 0.18 s of the swing whatever the frame rate: a quick screen moves the newest sample along)
    if (this.print && this.clock - tr.at[1] < 0.012) { tr.base[0].copy(base); tr.tip[0].copy(tip); tr.at[0] = this.clock; }
    else {
      tr.base.unshift(tr.base.pop().copy(base));
      tr.tip.unshift(tr.tip.pop().copy(tip));
      tr.at.copyWithin(1, 0); tr.at[0] = this.clock;
    }
    if (on) tr.fade = 1;
  }

  setVisible(v) {
    this.visible = v;
    for (const c of this.cres) if (!v) c.m.visible = false;
    for (const r of this.rings) if (!v) r.m.visible = false;
    this.sparks.visible = v;
    for (const tr of this.trails) tr.mesh.visible = v && tr.on && tr.fade > 0.01;
  }

  // the printed ribbon: the last 0.18 s of the swing, drawn as a curve through what was sampled (a fast blade turns a
  // quarter circle between two frames, and straight pieces would show as a bent ruler)
  ribbon(tr, pos, al) {
    let m = 1;
    while (m < tr.n - 1 && this.clock - tr.at[m] < 0.18 && tr.tip[m].distanceToSquared(tr.tip[m - 1]) < 30) m++;
    const k = Math.min(1, tr.fade * 2.5), last = tr.n - 1;
    for (let i = 0; i <= last; i++) {
      const u = (i / last) * (m - 1), a = Math.min(Math.floor(u), Math.max(0, m - 2)), f = u - a, b = Math.min(a + 1, m - 1), p = Math.max(0, a - 1), q = Math.min(b + 1, m - 1);
      const age = this.clock - (tr.at[a] + (tr.at[b] - tr.at[a]) * f), w = m < 3 ? 0 : Math.max(0, 1 - age / 0.18) * (1 - (i / last) ** 3) * k;
      for (const [arr, j] of [[tr.base, 0], [tr.tip, 1]]) {
        const A = arr[p], B = arr[a], C = arr[b], D = arr[q];
        const cr = (x0, x1, x2, x3) => x1 + 0.5 * f * (x2 - x0 + f * (2 * x0 - 5 * x1 + 4 * x2 - x3 + f * (3 * (x1 - x2) + x3 - x0)));
        pos.setXYZ(i * 2 + j, cr(A.x, B.x, C.x, D.x), cr(A.y, B.y, C.y, D.y), cr(A.z, B.z, C.z, D.z));
        al.setX(i * 2 + j, w);
      }
    }
    pos.needsUpdate = true; al.needsUpdate = true;
  }

  update(dt) {
    this.clock += dt;
    for (let i = 0; i < this.NS; i++) {
      const s = this.sp[i];
      if (s.life <= 0) continue;
      s.life -= dt;
      if (s.life <= 0) { _d.position.set(0, -1e4, 0); _d.scale.setScalar(0); _d.updateMatrix(); this.sparks.setMatrixAt(i, _d.matrix); continue; }
      s.v.y -= s.g * dt;
      s.v.multiplyScalar(1 - 2 * dt);
      s.p.addScaledVector(s.v, dt);
      if (s.p.y < s.floor) { s.p.y = s.floor; s.v.y *= -0.35; }
      const k = s.life / s.max;
      _d.position.copy(s.p);
      _d.lookAt(_v.copy(s.p).add(s.v));
      _d.scale.set(s.w * k + 0.01, s.w * k + 0.01, Math.max(0.08, s.v.length() * 0.04));
      _d.updateMatrix();
      this.sparks.setMatrixAt(i, _d.matrix);
      this.sparks.instanceColor.setXYZ(i, s.c.r * k, s.c.g * k, s.c.b * k);
    }
    this.sparks.instanceMatrix.needsUpdate = true;
    this.sparks.instanceColor.needsUpdate = true;
    for (const c of this.cres) {
      if (!c.m.visible) continue;
      c.t += dt; c.life -= dt;
      const p = Math.min(1, c.t / c.dur);
      const e = 1 - Math.pow(1 - p, 3);
      const u = c.m.material.uniforms;
      u.head.value = c.a0 + (c.a1 - c.a0) * e;
      u.alpha.value = c.t < c.dur ? 1 : Math.max(0, c.life / (c.max - c.dur));
      if (c.life <= 0) c.m.visible = false;
    }
    for (const r of this.rings) {
      if (!r.m.visible) continue;
      r.life -= dt;
      const k = 1 - r.life / r.max;
      r.m.scale.setScalar(0.3 + r.r * (1 - Math.pow(1 - k, 3)));
      r.m.material.opacity = Math.max(0, 1 - k);
      if (r.life <= 0) r.m.visible = false;
    }
    for (const tr of this.trails) {
      const was = tr.fade > 0.01;
      tr.fade = Math.max(0, tr.fade - dt * 5);
      tr.mesh.visible = this.visible && tr.on && tr.fade > 0.01;
      if (!was && !tr.mesh.visible) continue;     // idle trails cost nothing
      const pos = tr.mesh.geometry.attributes.position, al = tr.mesh.geometry.attributes.alpha;
      if (this.print) { this.ribbon(tr, pos, al); continue; }
      let broken = false;
      for (let i = 0; i < tr.n; i++) {
        pos.setXYZ(i * 2, tr.base[i].x, tr.base[i].y, tr.base[i].z);
        pos.setXYZ(i * 2 + 1, tr.tip[i].x, tr.tip[i].y, tr.tip[i].z);
        if (i > 0 && tr.tip[i].distanceToSquared(tr.tip[i - 1]) > 30) broken = true;   // cut where the blade jumped
        const a = broken ? 0 : (1 - i / (tr.n - 1)) * tr.fade;
        al.setX(i * 2, a * 0.05); al.setX(i * 2 + 1, a * 0.6);
      }
      pos.needsUpdate = true; al.needsUpdate = true;
    }
  }
}

// Laser beam / aim line: an open cylinder stretched between two points, brightest where it faces the camera.
// telegraph = thin flickering aim line; fire = thick hot core. The owner drives it every frame.
const BEAM_GEO = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true).translate(0, 0.5, 0);
const _up = new THREE.Vector3(0, 1, 0), _bd = new THREE.Vector3();
export class Beam {
  constructor(scene, color = 0xff3020) {
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide,
      uniforms: { color: { value: new THREE.Color(color) }, alpha: { value: 1 }, core: { value: 0 }, uTime: { value: 0 } },
      vertexShader: `varying vec3 vN; varying vec3 vV; varying float vY;
        void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = -mv.xyz; vY = position.y; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 color; uniform float alpha, core, uTime; varying vec3 vN; varying vec3 vV; varying float vY;
        void main(){
          float f = abs(dot(normalize(vN), normalize(vV)));
          float body = pow(f, 2.5);
          float hot = pow(f, 10.0) * core;
          float pulse = 0.85 + 0.15 * sin(vY * 60.0 - uTime * 40.0);
          float a = (body * 0.8 + hot * 2.0) * alpha * pulse;
          gl_FragColor = vec4(mix(color, vec3(1.0), hot * 0.6) * a * 2.5, a);
        }`,
    });
    this.mesh = new THREE.Mesh(BEAM_GEO, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 3;
    scene.add(this.mesh);
  }
  set(from, to, width, alpha = 1, core = 0, t = 0) {
    _bd.subVectors(to, from);
    const len = _bd.length();
    this.mesh.position.copy(from);
    this.mesh.quaternion.setFromUnitVectors(_up, _bd.divideScalar(len || 1));
    this.mesh.scale.set(width, len, width);
    this.mat.uniforms.alpha.value = alpha;
    this.mat.uniforms.core.value = core;
    this.mat.uniforms.uTime.value = t;
    this.mesh.visible = alpha > 0.01;
  }
  hide() { this.mesh.visible = false; }
}
