import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// WHAT THE RYFTS LOOK LIKE: splinters of the dark that hang together round a lit core. No faces, no hands. Each is a few
// merged pieces, so that a street full of them stays cheap: a body, one or two sets of limbs that move against each
// other, a core. All of it one shader (skin): near black with a hard rim of light in their own colour, cut into flat
// facets like the rest of the street's cel shading, never quite holding still.
//
//   const m = makeRyft('shadling', scale)      m.root into the scene
//   m.pose(f, dt, t)                           f: the foe as the mission has it (st, t, atk, yaw …)
//   m.flash()                                  it was hit
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const U_TIME = { value: 0 };
export const ryftClock = (dt) => { U_TIME.value += dt; };

function skin(color, core = false) {
  return new THREE.ShaderMaterial({
    uniforms: { uT: U_TIME, uCol: { value: new THREE.Color(color) }, uFlash: { value: 0 }, uIce: { value: 0 }, uMark: { value: 0 }, uGone: { value: 0 }, uHeat: { value: 0 }, uAmp: { value: 0.02 }, uCore: { value: core ? 1 : 0 } },
    vertexShader: `uniform float uT, uAmp, uIce; varying vec3 vN, vV; varying vec3 vP; varying float vJ;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.5); }
      void main(){
        vec3 p = position; float s = h(floor(position * 5.0));
        float j = step(0.965, fract(sin(floor(uT * 11.0) * 7.1 + s * 40.0) * 91.7)) * (1.0 - uIce);
        p += normal * sin(uT * 6.0 + s * 30.0) * uAmp * (1.0 - uIce); p.x += j * (s - 0.5) * uAmp * 14.0;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; vP = position; vJ = j; gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform vec3 uCol; uniform float uT, uFlash, uIce, uMark, uGone, uHeat, uCore; varying vec3 vN, vV, vP; varying float vJ;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.5); }
      void main(){
        vec3 n = normalize(cross(dFdx(vV), dFdy(vV))); n *= sign(dot(n, vV)); vec3 v = normalize(vV);
        float g = h(floor(vP * 14.0)); if (g < uGone) discard;
        float f = 1.0 - abs(dot(n, v)), top = smoothstep(0.2, 0.7, n.y);
        vec3 col = uCol;
        // three flat tones: ink, a step of violet where the light falls from above, the hard rim
        vec3 c = mix(vec3(0.012, 0.009, 0.022), vec3(0.055, 0.04, 0.095), step(0.45, top)) + col * 0.05 * step(0.35, f);
        c = mix(c, col * 1.35, step(0.72, f) * 0.85);
        // veins, brighter as it winds up
        float ve = smoothstep(0.93, 1.0, sin(vP.y * 9.0 + sin(vP.x * 7.0 + uT * 1.5) * 2.0 + vP.z * 5.0));
        c += col * ve * (0.55 + 2.2 * uHeat);
        if (uCore > 0.5) { float b = 0.75 + 0.25 * sin(uT * 7.0); c = mix(col * 2.4, vec3(2.6), smoothstep(0.25, 0.95, 1.0 - f)) * b * (1.0 + uHeat); }
        c = mix(c, vec3(0.35, 0.8, 1.05) * (0.25 + 1.5 * step(0.6, f) + 0.35 * top), uIce * 0.85);
        c = mix(c, vec3(1.3, 0.35, 0.8), uMark * step(0.6, f) * (0.6 + 0.4 * sin(uT * 9.0)));
        c = mix(c, vec3(2.2), uFlash);
        c += col * 2.5 * step(g, uGone + 0.08) * step(0.001, uGone);
        gl_FragColor = vec4(c + col * vJ * 0.6, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// a splinter from a to b: a stretched, twisted octahedron, w wide in the middle
function shard(a, b, w, seed = 0, wide = 1) {
  const g = new THREE.OctahedronGeometry(1, 0), l = a.distanceTo(b), m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
  q.multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), seed * 2.4));
  m.compose(a.clone().lerp(b, 0.5), q, V(w * wide, l / 2, w));
  return g.applyMatrix4(m);
}
// a limb of two bones, down to a point
const limb = (a, k, b, w, s) => [shard(a, k, w, s), shard(k.clone().lerp(a, 0.08), b, w * 0.85, s + 1)];
const merge = (list) => { const g = mergeGeometries(list.flat().map((x) => (x.index ? x.toNonIndexed() : x))); g.computeVertexNormals(); return g; };
const ico = (r, x, y, z, d = 0) => new THREE.IcosahedronGeometry(r, d).translate(x, y, z);
const cache = new Map();
const geo = (k, make) => { if (!cache.has(k)) cache.set(k, make()); return cache.get(k); };

const BUILD = {
  shadling(P) {
    // low and wide: six legs, a crest of splinters, the core between them
    P.body = P.mesh(geo('sh-b', () => merge([shard(V(0, 0.62, -0.55), V(0, 0.6, 0.62), 0.3, 1, 1.25), ...[...Array(7)].map((_, i) => shard(V((i % 2 ? 0.12 : -0.12), 0.68, -0.45 + i * 0.13), V((i % 2 ? 0.3 : -0.3) + Math.sin(i) * 0.1, 1.15 - Math.abs(i - 3) * 0.08, -0.75 + i * 0.12), 0.09, i)),
      shard(V(0.1, 0.6, 0.45), V(0.3, 0.42, 1.0), 0.09, 2), shard(V(-0.1, 0.6, 0.45), V(-0.3, 0.42, 1.0), 0.09, 3)])));
    for (const s of [0, 1]) P[`legs${s}`] = P.mesh(geo(`sh-l${s}`, () => merge([0, 1, 2].map((i) => { const side = (i + s) % 2 ? 1 : -1, z = 0.32 - i * 0.34; return limb(V(side * 0.16, 0.6, z), V(side * 0.62, 0.86, z * 1.35), V(side * 0.88, 0, z * 1.75), 0.085, i); }))));
    P.core = P.mesh(geo('sh-c', () => ico(0.17, 0, 0.62, 0.3, 1)), true);
  },
  stalker(P) {
    P.body = P.mesh(geo('st-b', () => merge([shard(V(0, 0.75, 0), V(0, 2.05, 0.05), 0.27, 0, 1.35), shard(V(0, 1.95, 0), V(0, 2.62, -0.22), 0.13, 1), shard(V(0.1, 2.0, 0), V(0.42, 2.5, -0.35), 0.07, 2), shard(V(-0.1, 2.0, 0), V(-0.42, 2.5, -0.35), 0.07, 3),
      shard(V(0.18, 1.75, 0), V(0.62, 1.95, -0.12), 0.14, 4), shard(V(-0.18, 1.75, 0), V(-0.62, 1.95, -0.12), 0.14, 5)])));
    P.tail = P.mesh(geo('st-t', () => merge([...Array(6)].map((_, i) => shard(V(Math.sin(i * 1.05) * 0.16, 0.95, Math.cos(i * 1.05) * 0.16), V(Math.sin(i * 1.05) * 0.34, 0.02 + (i % 3) * 0.16, Math.cos(i * 1.05) * 0.34 - 0.25), 0.075, i)))));
    for (const s of [1, -1]) { const g = (P[s > 0 ? 'armL' : 'armR'] = P.pivot(s * 0.6, 1.88, -0.05)); P.mesh(geo(`st-a${s}`, () => merge([...limb(V(0, 0, 0), V(s * 0.32, -0.5, 0.05), V(s * 0.12, -0.72, 0.62), 0.09, 1), shard(V(s * 0.14, -0.72, 0.4), V(s * -0.05, -0.62, 1.85), 0.12, 0, 0.35)])), false, g); }
    P.core = P.mesh(geo('st-c', () => ico(0.2, 0, 1.5, 0.2, 1)), true);
  },
  ravager(P) {
    P.body = P.mesh(geo('ra-b', () => merge([ico(1.05, 0, 1.95, -0.1).scale(1.12, 0.92, 0.95).translate(0, 0.16, 0), shard(V(0, 2.4, 0.2), V(0, 2.75, 1.2), 0.34, 0, 1.2), shard(V(0.3, 2.6, 0.2), V(0.85, 3.4, 0.5), 0.16, 1), shard(V(-0.3, 2.6, 0.2), V(-0.85, 3.4, 0.5), 0.16, 2),
      ...[...Array(5)].map((_, i) => shard(V((i - 2) * 0.32, 2.6, -0.6), V((i - 2) * 0.5, 3.5 - Math.abs(i - 2) * 0.28, -1.25), 0.2, i))])));
    // the plates over its core: they swing open when it is dazed
    for (const s of [1, -1]) { const g = (P[s > 0 ? 'plateL' : 'plateR'] = P.pivot(s * 0.75, 1.9, 0.75)); P.mesh(geo(`ra-p${s}`, () => merge([shard(V(s * 0.05, -0.75, 0), V(s * -0.36, 0.75, 0.2), 0.5, 0.3, 0.8), shard(V(s * 0.2, 0.5, -0.1), V(s * -0.5, 0.75, 0.25), 0.24, 1)])), false, g); }
    for (const s of [1, -1]) {
      const g = (P[s > 0 ? 'armL' : 'armR'] = P.pivot(s * 1.25, 2.45, 0)); P.mesh(geo(`ra-a${s}`, () => merge([ico(0.52, s * 0.12, 0.02, 0), ...limb(V(0, 0, 0), V(s * 0.45, -0.95, 0.1), V(s * 0.3, -1.6, 0.4), 0.3, 1), ico(0.68, s * 0.28, -1.72, 0.45).scale(1, 1, 1), shard(V(s * 0.28, -1.7, 0.9), V(s * 0.28, -1.8, 1.55), 0.24, 2)])), false, g);
      const l = (P[s > 0 ? 'legL' : 'legR'] = P.pivot(s * 0.55, 1.35, -0.1)); P.mesh(geo(`ra-l${s}`, () => merge([...limb(V(0, 0, 0), V(s * 0.28, -0.6, 0.25), V(s * 0.2, -1.33, 0), 0.3, 1), ico(0.3, s * 0.2, -1.16, 0.06)])), false, l);
    }
    P.core = P.mesh(geo('ra-c', () => ico(0.46, 0, 1.95, 0.72, 1)), true);
  },
  riftborn(P) {
    // a clock that was torn off its wall: a broken ring, an eye in the middle, two hands that are blades
    P.ring = P.pivot(0, 3.7, 0);
    P.mesh(geo('rb-r', () => merge([...Array(12)].map((_, i) => { const a = (i / 12) * 6.283, b = a + 0.4, r = 2.3 + (i % 3) * 0.12; return [shard(V(Math.cos(a) * r, Math.sin(a) * r, 0), V(Math.cos(b) * r, Math.sin(b) * r, (i % 2) * 0.12), 0.3, i, 0.7), shard(V(Math.cos(a) * (r - 0.35), Math.sin(a) * (r - 0.35), 0.05), V(Math.cos(a) * (r + (i % 3 ? 0.55 : 1.1)), Math.sin(a) * (r + (i % 3 ? 0.55 : 1.1)), 0), 0.1, i)]; }))), false, P.ring);
    P.body = P.mesh(geo('rb-b', () => merge([shard(V(0, 1.1, -0.1), V(0, 3.5, 0), 0.5, 0, 1.2), shard(V(0, 3.4, -0.2), V(0, 6.1, -0.55), 0.24, 1), ...[...Array(9)].map((_, i) => { const a = (i / 9) * 6.283; return shard(V(Math.sin(a) * 0.35, 2.3, Math.cos(a) * 0.35), V(Math.sin(a) * 0.95, 0.1 + (i % 3) * 0.45, Math.cos(a) * 0.95 - 0.2), 0.17, i); })])));
    P.hand1 = P.pivot(0, 3.7, 0.35); P.mesh(geo('rb-h1', () => merge([shard(V(0, -0.5, 0), V(0, 3.4, 0.1), 0.24, 0, 0.35), shard(V(-0.35, 2.3, 0), V(0.35, 2.3, 0), 0.14, 1)])), false, P.hand1);
    P.hand2 = P.pivot(0, 3.7, 0.5); P.mesh(geo('rb-h2', () => merge([shard(V(0, -0.4, 0), V(0, 2.3, 0.1), 0.32, 0, 0.35)])), false, P.hand2);
    P.orbit = P.pivot(0, 3.2, 0); P.mesh(geo('rb-o', () => merge([...Array(8)].map((_, i) => { const a = (i / 8) * 6.283, r = 3.5; return shard(V(Math.sin(a) * r, -0.7 + Math.sin(i * 2) * 0.8, Math.cos(a) * r), V(Math.sin(a + 0.12) * r, 0.7 + Math.sin(i * 2) * 0.8, Math.cos(a + 0.12) * r), 0.28, i); }))), false, P.orbit);
    P.core = P.mesh(geo('rb-c', () => ico(0.68, 0, 3.7, 0.1, 2)), true);
  },
};

const ease = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
export function makeRyft(type, T, scale = 1) {
  const root = new THREE.Group(), tilt = new THREE.Group(); root.add(tilt); tilt.scale.setScalar(scale);
  const dark = skin(T.color), lit = skin(T.color, true), P = {
    mesh(g, core = false, to = tilt) { const m = new THREE.Mesh(g, core ? lit : dark); m.castShadow = !core; m.frustumCulled = false; to.add(m); return m; },
    pivot(x, y, z) { const g = new THREE.Group(); g.position.set(x, y, z); tilt.add(g); return g; },
  };
  dark.uniforms.uAmp.value = type === 'ravager' ? 0.008 : 0.016; lit.uniforms.uAmp.value = 0.01;
  BUILD[type](P);
  root.name = `ryft-${type}`;
  let flash = 0, lx = 0, lz = 0, sp = 0, walk = Math.random() * 6, open = 0, t = Math.random() * 9;
  const set = (k, v) => { dark.uniforms[k].value = v; lit.uniforms[k].value = v; };
  return {
    root, P, dark,
    flash() { flash = 1; },
    pose(f, dt) {
      const still = f.frozen > 0, k = still ? 0 : f.slowT > 0 ? 0.4 : 1;
      t += dt * k; flash = Math.max(0, flash - dt * 9);
      const v = Math.hypot(f.x - lx, f.z - lz) / Math.max(dt, 1e-3); lx = f.x; lz = f.z; sp += (Math.min(v, 9) - sp) * Math.min(1, dt * 10); walk += dt * k * (3 + sp * 2.6);
      const a = f.atk, W = f.st === 'wind' && a ? ease(f.t / a.wind) : 0, A = f.st === 'act' ? Math.min(1, f.t / 0.16) : f.st === 'rest' ? 1 - ease(f.t / 0.5) : 0, daz = f.st === 'dazed', dead = f.st === 'dead';
      set('uFlash', flash * 0.8); set('uIce', still ? 1 : f.slowT > 0 ? 0.35 : 0); set('uMark', f.mark > 0 ? 1 : 0); set('uHeat', W * 1.2 + (daz ? 1 : 0)); set('uGone', dead ? Math.min(1, f.t / 0.9) : f.st === 'rise' ? Math.max(0, 1 - f.t / 0.7) : 0);
      tilt.rotation.set(0, 0, 0); tilt.position.set(0, 0, 0);
      if (dead) { tilt.position.y = f.t * 0.5; tilt.scale.setScalar(scale * (1 + f.t * 0.12)); return; }
      const breathe = Math.sin(t * 2.2);
      if (type === 'shadling') {
        const st = Math.min(1, sp / 3);
        P.legs0.rotation.y = Math.sin(walk) * 0.35 * st; P.legs1.rotation.y = -Math.sin(walk) * 0.35 * st; P.legs0.position.y = Math.max(0, Math.cos(walk)) * 0.14 * st; P.legs1.position.y = Math.max(0, -Math.cos(walk)) * 0.14 * st;
        tilt.position.y = breathe * 0.03 - W * 0.16 + A * 0.15; tilt.rotation.x = -W * 0.42 + A * 0.4 + (daz ? 0.5 : 0) + (f.st === 'reel' ? -0.4 : 0); tilt.position.z = -W * 0.25 + A * 0.35;
      } else if (type === 'stalker') {
        tilt.position.y = breathe * 0.09 - (daz ? 0.5 : 0); tilt.rotation.x = Math.min(0.35, sp * 0.05) - W * 0.2 + A * 0.25 + (daz ? 0.5 : 0) + (f.st === 'reel' ? -0.35 : 0);
        const lance = a?.kind === 'line'; P.tail.rotation.set(-Math.min(0.5, sp * 0.08), Math.sin(t * 1.4) * 0.2, 0);
        P.armR.rotation.set(-0.25 - W * (lance ? 1.35 : 2.3) + A * (lance ? 0.3 : 2.6), 0, lance ? 0 : W * 0.6); P.armL.rotation.set(-0.25 - W * (lance ? 1.35 : 0.5) + A * (lance ? 0.3 : 1.2) + breathe * 0.05, 0, lance ? 0 : -W * 0.4);
      } else if (type === 'ravager') {
        open += ((daz ? 1 : 0) - open) * Math.min(1, dt * 8);
        const st = Math.min(1, sp / 2.5), w = walk * 0.55;
        P.legL.rotation.x = Math.sin(w) * 0.5 * st; P.legR.rotation.x = -Math.sin(w) * 0.5 * st; tilt.position.y = Math.abs(Math.cos(w)) * 0.12 * st + breathe * 0.04 - open * 0.45; tilt.rotation.z = Math.sin(w) * 0.05 * st;
        tilt.rotation.x = (a?.rush && f.st !== 'chase' ? 0.38 * Math.max(W, A) : -W * 0.14 + A * 0.24) + open * 0.3;
        const up = a?.kind === 'ring' || a?.kind === 'circle' || a?.kind === 'melee';
        P.armR.rotation.x = Math.sin(w) * 0.4 * st - (up ? W * 2.7 : W * 0.6) + A * (up ? 2.5 : 0.3); P.armL.rotation.x = -Math.sin(w) * 0.4 * st - (up && a?.kind !== 'melee' ? W * 2.7 : W * 0.7) + A * (up && a?.kind !== 'melee' ? 2.5 : 0.5);
        P.plateL.rotation.y = open * 1.5; P.plateR.rotation.y = -open * 1.5;
      } else {
        const ph = f.phase || 0;
        tilt.position.y = breathe * 0.22 + (daz ? -1.1 : 0); tilt.rotation.x = daz ? 0.3 : -W * 0.08 + A * 0.14;
        P.ring.rotation.z += dt * k * (0.15 + ph * 0.3) * (daz ? 0 : 1); P.orbit.rotation.y += dt * k * (0.5 + ph * 0.5); P.orbit.scale.setScalar(1 + W * 0.25 - (daz ? 0.35 : 0));
        const swing = a?.kind === 'melee' || a?.kind === 'hands';
        P.hand1.rotation.z = swing ? 0.9 + W * 1.7 - A * 4.2 : daz ? 3 : P.hand1.rotation.z + dt * k * (0.4 + ph * 0.9 + W * 9); P.hand2.rotation.z = daz ? 3.3 : P.hand2.rotation.z - dt * k * (0.12 + ph * 0.3 + W * 5);
        P.core.scale.setScalar(1 + W * 0.3 + (daz ? 0.5 : 0) + breathe * 0.04);
        P.core.position.set(0, 3.7 * (1 - P.core.scale.x), 0.1 * (1 - P.core.scale.x));
      }
    },
    dispose() { root.removeFromParent(); dark.dispose(); lit.dispose(); },
  };
}
