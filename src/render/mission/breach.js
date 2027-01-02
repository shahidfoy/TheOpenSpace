import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clockTexture } from '../chars/temporal.js';
import { arc } from './shards.js';
import { hull, part, join, paint, field } from './relic.js';

// THE TEAR over the Scramble and what it does to the place: a clock's broken ring hanging over the crossing with
// somewhere else inside it, rubble that has forgotten to fall, crystal pushing up out of the pavements (thicker toward
// the middle), and the patches where time runs wrong. Closed, it folds up to a scar and the rubble comes down.
const _o = new THREE.Object3D();
const toned = '#include <tonemapping_fragment>\n#include <colorspace_fragment>';

export class Breach {
  // off: where the zone's (0, 0) is in the scene; floor(x, z): the street there; grid: the walk grid; few: a phone
  constructor(scene, map, { off, floor, grid, few = false, color = null }) {
    // (the tear has the colour of whoever is behind it: the first one's violet and pink, or theirs)
    const C = (h, k) => new THREE.Color(h).multiplyScalar(k), hue = color == null ? { deep: new THREE.Vector3(0.36, 0.09, 0.75), hot: new THREE.Vector3(1.5, 0.35, 0.95), rim: new THREE.Vector3(1.7, 0.75, 1.5) } : Object.fromEntries([['deep', 0.42], ['hot', 1.35], ['rim', 1.6]].map(([n, k]) => { const c = C(color, k); return [n, new THREE.Vector3(c.r + 0.02, c.g + 0.02, c.b + (n === 'deep' ? 0.16 : 0.08))]; }));
    const tint = { uDeep: { value: hue.deep }, uHot: { value: hue.hot }, uRim: { value: hue.rim } };
    this.map = map; this.group = new THREE.Group(); this.group.name = 'breach'; this.group.position.set(off.x, 0, off.z); scene.add(this.group);
    this.k = 1; this.want = 1; this.t = 0; this.floor = floor;
    const B = map.breach, y0 = floor(B.x, B.z);
    // the disc: a hole with a swirl in it, seen from any side
    const eye = (this.eye = new THREE.Group()); eye.position.set(B.x, y0 + B.y, B.z); this.group.add(eye);
    this.disc = new THREE.Mesh(new THREE.CircleGeometry(1, 72), new THREE.ShaderMaterial({
      transparent: true, side: THREE.DoubleSide, depthWrite: false, uniforms: { uT: { value: 0 }, uK: { value: 1 }, ...tint },
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vP; uniform float uT, uK; uniform vec3 uDeep, uHot, uRim;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        void main(){
          float r = length(vP), a = atan(vP.y, vP.x), rag = 0.86 + 0.09 * n(vec2(a * 3.0, uT * 0.4)) + 0.05 * n(vec2(a * 11.0, uT));
          if (r > rag) discard;
          float s = a + 2.6 * log(r + 0.12) + uT * 0.35, q = n(vec2(s * 2.0, r * 5.0 - uT * 0.6)) * 0.6 + n(vec2(s * 5.0, r * 11.0 - uT)) * 0.4;
          vec3 c = mix(vec3(0.012, 0.004, 0.035), uDeep, smoothstep(0.42, 0.75, q) * r);
          c = mix(c, uHot, smoothstep(0.66, 0.86, q) * (0.3 + r));
          c += uRim * smoothstep(rag - 0.055, rag - 0.01, r);
          c += vec3(0.4, 0.9, 1.3) * smoothstep(0.985, 1.0, h(floor(vP * 46.0) + floor(uT * 2.0))) * 1.6;
          gl_FragColor = vec4(c, 0.96 * uK);
          ${toned}
        }`,
    }));
    this.disc.scale.setScalar(13); eye.add(this.disc);
    // the clock round it: ink-dark pieces with twelve marks, and two hands that cannot agree
    const gold = paint(new THREE.Color(1.6, 0.95, 0.35)), seg = []; this.gold = gold; // (one material, and the whole ring is one draw)
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, tear = ((i * 7) % 5) * 0.35;
      const z = (i % 3) * 0.5 - 0.5, l = i % 3 ? 1.3 : 2.4, w = i % 3 ? 0.16 : 0.32;
      seg.push(part(arc(14.2 + tear, a + 0.05, a + 0.47, 0.75, 0.5, 6).translate(0, 0, z), 0x231d38, { ink: 0.09 }), part(arc(13.55 + tear, a + 0.09, a + 0.43, 0.07, 0.62, 5).translate(0, 0, z), 0, { glow: 0.7 }));
      seg.push(part(hull([[0, l * 0.6, 0], [w, 0.1, 0], [-w, 0.1, 0], [0, 0, 0.2], [0, 0, -0.2], [0, -l * 0.4, 0]]).translate(0, 16.4 + tear, 0).rotateZ(a), 0, { glow: 1 }));
    }
    this.ring = new THREE.Group(); eye.add(this.ring); this.ring.add(new THREE.Mesh(join(seg), gold));
    // (blades: a long point, a waist, and a counterweight behind the pivot)
    const hand = (l, w) => new THREE.Mesh(join([part(hull([[0, l - 1, 0], [w, l * 0.34, 0], [-w, l * 0.34, 0], [0, l * 0.34, 0.2], [0, l * 0.34, -0.2], [w * 0.3, 0, 0], [-w * 0.3, 0, 0]]).translate(0, 0, 0.9), 0, { glow: 1 }), part(hull([[0, 0, 0], [w * 0.9, -1.2, 0], [-w * 0.9, -1.2, 0], [0, -2.1, 0], [0, -1.2, 0.2], [0, -1.2, -0.2]]).translate(0, 0, 0.9), 0, { glow: 1 })]), gold);
    this.h1 = hand(12.5, 0.55); this.h2 = hand(8, 0.8); eye.add(this.h1, this.h2);
    // light down to the street, and a face on the ground under it
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 9.5, B.y, 28, 1, true).translate(0, -B.y / 2, 0), new THREE.ShaderMaterial({
      transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uK: { value: 1 }, ...tint },
      vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vU; uniform float uT, uK; uniform vec3 uHot; void main(){ float s = step(0.55, fract(vU.x * 26.0 + sin(vU.y * 5.0 + uT) * 0.3)) * step(0.35, fract(vU.y * 5.0 + uT * 0.35 + floor(vU.x * 26.0) * 0.37)); gl_FragColor = vec4((uHot * 0.5 + vec3(0.1, 0.08, 0.18)) * (0.09 + 0.2 * s) * vU.y * uK, 1.0); }`,
    }));
    eye.add(this.beam);
    this.face = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: clockTexture(), color: color == null ? new THREE.Color(1.1, 0.45, 1.6) : C(color, 1.3), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.face.position.set(B.x, y0 + 0.14, B.z); this.face.scale.setScalar(15); this.face.renderOrder = 2; this.group.add(this.face);

    // rubble in the air
    const N = (this.N = few ? 40 : 110), R = (s) => { const v = Math.sin(s * 127.1) * 43758.5; return v - Math.floor(v); };
    // (broken slabs of the street: a flat side, a torn one)
    const slab = hull(Array.from({ length: 13 }, (_, i) => { const a = i * 2.4, r = 0.62 + R(i + 400) * 0.5; return i < 7 ? [Math.sin(a) * r, 0.34, Math.cos(a) * r] : [Math.sin(a) * r * 0.8, -0.2 - R(i + 420) * 0.6, Math.cos(a) * r * 0.75]; }));
    this.rub = new THREE.InstancedMesh(slab, new THREE.MeshLambertMaterial({ color: 0x6a6478, flatShading: true }), N);
    this.rub.frustumCulled = false; this.rub.castShadow = !few;
    this.bits = Array.from({ length: N }, (_, i) => { const a = R(i) * 6.28, r = 5 + R(i + 9) * 34; const x = B.x + Math.sin(a) * r, z = B.z + Math.cos(a) * r; return { x, z, g: floor(x, z), y: 3.5 + R(i + 5) * (30 - r * 0.45), s: 0.12 + R(i + 3) ** 3 * 1.5, sx: 0.6 + R(i + 1), a, v: 0, w: R(i + 2) * 2 - 1 }; });
    this.group.add(this.rub);

    // crystal out of the ground, along the walls and thicker toward the middle
    const spots = [], M = few ? 70 : 190;
    for (let i = 0; i < 4000 && spots.length < M; i++) {
      const x = (R(i + 50) - 0.5) * 260, z = (R(i + 9050) - 0.5) * 260, d = Math.hypot(x - B.x, z - B.z);
      if (!grid.open(x, z) || R(i + 700) > Math.exp(-d / 62)) continue;
      const edge = !grid.open(x + 3, z) || !grid.open(x - 3, z) || !grid.open(x, z + 3) || !grid.open(x, z - 3);
      if (!edge && (R(i + 31) > 0.12 || d < 9)) continue;
      if ([map.start, map.beacon, map.core, ...map.keys, ...map.anchors, ...map.caches].some((o) => Math.hypot(o.x - x, o.z - z) < 3)) continue;
      spots.push({ x, z, s: (edge ? 0.5 : 0.28) + R(i + 77) * (1.25 - Math.min(0.9, d / 130)) });
    }
    const cg = mergeGeometries([[0, 0, 0, 1], [0.32, 0.4, 0.1, 0.62], [-0.3, -0.35, 0.22, 0.5], [0.1, 0.55, -0.32, 0.42]].map(([x, l, z, s]) => new THREE.ConeGeometry(0.24 * s + 0.05, 2 * s, 5).translate(0, s * 0.85, 0).rotateZ(-l * 0.9).rotateX(z).translate(x, -0.08, z))).toNonIndexed(); cg.computeVertexNormals();
    this.cry = new THREE.InstancedMesh(cg, new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 }, uK: { value: 1 }, ...tint },
      vertexShader: 'varying vec3 vV, vN; varying float vY, vS; uniform float uK; void main(){ vN = normalMatrix * mat3(instanceMatrix) * normal; vec4 w = instanceMatrix * vec4(position * vec3(1.0, max(0.02, uK), 1.0), 1.0); vS = instanceMatrix[3].x + instanceMatrix[3].z; vY = position.y; vec4 mv = modelViewMatrix * w; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
      fragmentShader: `varying vec3 vV, vN; varying float vY, vS; uniform float uT; uniform vec3 uDeep, uHot, uRim; void main(){ vec3 n = normalize(vN), v = normalize(vV); float f = 1.0 - abs(dot(n, v)); vec3 c = mix(vec3(0.03, 0.02, 0.06) + uDeep * 0.1, uDeep * 0.85, step(0.4, f)); c += uHot * smoothstep(0.6, 1.8, vY) * (0.5 + 0.25 * sin(uT * 2.0 + vS));
        // (cut glass: a facet here and there throws the light back)
        vec3 q = floor(reflect(-v, n) * 2.7) + 0.5; c += uHot * 0.55 * pow(abs(sin(dot(q, vec3(7.1, 11.3, 5.7)))), 7.0); c += uRim * step(0.8, f) * 0.45; gl_FragColor = vec4(c, 1.0);\n${toned} }`,
    }), Math.max(1, spots.length));
    this.cry.frustumCulled = false;
    spots.forEach((p, i) => { _o.position.set(p.x, floor(p.x, p.z), p.z); _o.rotation.set(0, i * 2.4, 0); _o.scale.set(p.s, p.s * (0.8 + R(i) * 0.8), p.s); _o.updateMatrix(); this.cry.setMatrixAt(i, _o.matrix); });
    this.group.add(this.cry); this.spots = spots;

    // where time runs wrong (relic.js field). It was a striped wall as high as a room, and looked as if it would stop you
    this.zones = map.zones.map((q) => {
      const m = q.kind === 'still' ? field([0.25, 0.75, 1.1], q.r, -0.12) : field([1.2, 0.5, 0.12], q.r, 0.9);
      m.position.set(q.x, floor(q.x, q.z) + 0.05, q.z); this.group.add(m);
      return { q, m };
    });
    this.sway(0);
  }
  // the ground has moved under all of it (missionRun.settle)
  lay() {
    const B = this.map.breach, f = this.floor, A = this.cry.instanceMatrix;
    this.face.position.y = f(B.x, B.z) + 0.14; for (const b of this.bits) b.g = f(b.x, b.z); for (const z of this.zones) z.m.position.y = f(z.q.x, z.q.z) + 0.05;
    this.spots.forEach((p, i) => { A.array[i * 16 + 13] = f(p.x, p.z); }); A.needsUpdate = true;
  }
  close() { this.want = 0; }
  reopen() { this.want = 0.75; }
  sway(dt, come = false) { // come: who was behind it is out here
    this.t += dt; const T = this.t;
    this.k += (this.want - this.k) * Math.min(1, dt * 0.9);
    const k = this.k, low = this.want < 0.1;
    for (const m of [this.disc, this.beam, this.cry]) m.material.uniforms.uT.value = T;
    this.disc.material.uniforms.uK.value = Math.min(1, k * 1.5); this.beam.material.uniforms.uK.value = k * (this.met = (this.met ?? 1) + ((come ? 0.12 : 1) - (this.met ?? 1)) * Math.min(1, dt * 2)); // (its light goes down when somebody has come through it: a boss stood in there washed out)
    this.disc.scale.set(13 * Math.max(0.12, k), 13 * (0.35 + 0.65 * k), 1); this.beam.visible = k > 0.08;
    this.eye.rotation.y = Math.sin(T * 0.11) * 0.5 + 0.35; this.eye.position.y = this.floor(this.map.breach.x, this.map.breach.z) + this.map.breach.y + Math.sin(T * 0.5) * 0.4;
    this.ring.rotation.z = -T * 0.03; this.ring.scale.setScalar(0.55 + 0.45 * k);
    // (one hand trembles where it stopped, the other runs backwards)
    this.h1.rotation.z = -2.15 + Math.sin(T * 9) * 0.02 * k; this.h2.rotation.z = T * (0.9 * k + 0.05); this.h1.scale.setScalar(0.5 + 0.5 * k); this.h2.scale.setScalar(0.5 + 0.5 * k);
    this.face.material.opacity = 0.55 * k; this.face.rotation.y = T * 0.08;
    this.cry.material.uniforms.uK.value = 0.25 + 0.75 * k;
    for (const z of this.zones) { z.m.uniforms.uT.value = T; z.m.uniforms.uK.value = low && z.q.kind === 'still' ? k : 1; }
    this.bits.forEach((b, i) => {
      if (low) { b.v -= dt * 9.8; b.y = Math.max(b.s * 0.5, b.y + b.v * dt); if (b.y <= b.s * 0.5) b.v *= -0.25; } else if (b.y < 3) b.y += dt * 2;
      const lift = low ? 0 : Math.sin(T * 0.6 + b.a * 3) * 0.35;
      _o.position.set(b.x, b.g + b.y + lift, b.z); if (!low) _o.rotation.set(T * 0.12 * b.w + b.a, T * 0.17 * b.w, b.a * 2); else _o.rotation.set(b.a, b.a * 2, b.a * 2); _o.scale.set(b.s * b.sx, b.s, b.s * 0.8); _o.updateMatrix(); this.rub.setMatrixAt(i, _o.matrix);
    });
    this.rub.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.group.removeFromParent(); this.group.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); }
}

