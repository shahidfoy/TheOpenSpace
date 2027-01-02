import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U_TIME } from './ryftMesh.js';

// THE BLACK GLASS: the first Ryfts that ever came through, and they still do: splinters of the dark that hang together round a
// lit core. No faces, no hands. (The others are sculpted: ryftMesh.js.) Each is a few merged pieces, so that a street full of them
// stays cheap: a body, one or two sets of limbs that move against each other, a core. All of it one shader (skin): near black with
// a hard rim of light in their own colour, cut into flat facets, never quite holding still.
//
//   const m = makeGlass('shade', RYFTS.shade, scale)      the same to use as makeRyft (ryftModels.js), which hands these on to here
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function skin(color, core = false) {
  return new THREE.ShaderMaterial({
    uniforms: { uT: U_TIME, uCol: { value: new THREE.Color(color) }, uFlash: { value: 0 }, uIce: { value: 0 }, uMark: { value: 0 }, uGone: { value: 0 }, uHeat: { value: 0 }, uAmp: { value: 0.02 }, uCore: { value: core ? 1 : 0 } },
    vertexShader: `uniform float uT, uAmp, uIce; attribute vec4 aB; varying vec3 vN, vV, vP; varying vec4 vB; varying float vJ, vF;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.5); }
      void main(){
        vec3 p = position; float s = h(floor(position * 5.0));
        float j = step(0.965, fract(sin(floor(uT * 11.0) * 7.1 + s * 40.0) * 91.7)) * (1.0 - uIce);
        p += normal * sin(uT * 6.0 + s * 30.0) * uAmp * (1.0 - uIce); p.x += j * (s - 0.5) * uAmp * 14.0;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; vP = position; vB = aB; vJ = j; vF = h(floor(normal * 9.0) + 0.5); gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform vec3 uCol; uniform float uT, uFlash, uIce, uMark, uGone, uHeat, uCore; varying vec3 vN, vV, vP; varying vec4 vB; varying float vJ, vF;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.5); }
      void main(){
        // (every corner of a facet has the facet's own normal: worked out from the picture instead, the edges came out speckled)
        vec3 n = normalize(vN), v = normalize(vV); n *= dot(n, v) < 0.0 ? -1.0 : 1.0;
        float g = h(floor(vP * 14.0)); if (g < uGone) discard;
        float f = 1.0 - abs(dot(n, v)), lit = n.y * 0.62 + n.x * 0.3 + n.z * 0.18 + (vF - 0.5) * 0.22;
        vec3 col = uCol;
        // cut black glass in three flat tones, the light from above: ink, their own colour very deep, a cold plane on top
        vec3 c = mix(vec3(0.011, 0.008, 0.02), col * 0.022 + vec3(0.02, 0.015, 0.038), step(0.16, lit));
        c = mix(c, col * 0.065 + vec3(0.05, 0.042, 0.085), step(0.5, lit));
        c = mix(c, col * 1.15, step(0.86, f) * 0.8);
        // it burns through toward the points
        float tip = clamp(vB.w, 0.0, 1.0); c = mix(c, col * (0.75 + 0.5 * step(0.12, lit)), step(0.72 - 0.16 * uHeat, tip) * 0.5 + step(0.87 - 0.2 * uHeat, tip) * 0.4);
        // the cut edges catch the light (not from afar, where there would be nothing else)
        float e = min(vB.x, min(vB.y, vB.z)), w = max(fwidth(e), 1e-5);
        c += col * (1.0 - smoothstep(0.5, 1.7, e / w)) * (1.0 - smoothstep(0.03, 0.14, w)) * (0.07 + 0.3 * step(0.16, lit) + 0.7 * tip + 0.7 * uHeat);
        // cracks with the light of the core in them, brighter as it winds up
        float ve = smoothstep(0.955, 1.0, sin(vP.y * 7.0 + sin(vP.x * 7.0 + uT * 1.5) * 2.0 + vP.z * 5.0));
        c += col * ve * (0.3 + 2.2 * uHeat) * (1.0 - tip);
        if (uCore > 0.5) { float b = 0.85 + 0.15 * sin(uT * 7.0), q = 1.0 - f; c = mix(col * 0.9, col * 2.1, step(0.5, q)); c = mix(c, vec3(2.3) + col * 0.5, smoothstep(0.74, 0.92, q)); c *= b * (1.0 + uHeat); }
        c = mix(c, vec3(0.35, 0.8, 1.05) * (0.25 + 1.5 * step(0.6, f) + 0.35 * step(0.3, lit)), uIce * 0.85);
        c = mix(c, vec3(1.3, 0.35, 0.8), uMark * step(0.6, f) * (0.6 + 0.4 * sin(uT * 9.0)));
        c = mix(c, vec3(2.2), uFlash);
        c += col * 2.5 * step(g, uGone + 0.08) * step(0.001, uGone);
        gl_FragColor = vec4(c + col * vJ * 0.6, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// a splinter from a to b, w wide a third of the way along and drawn out from there to its point. glow: how much its point burns
function shard(a, b, w, seed = 0, wide = 1, glow = 1) {
  const g = new THREE.OctahedronGeometry(1, 0), l = a.distanceTo(b), m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
  const p = g.attributes.position, tip = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); tip[i] = y > 0.5 ? glow : 0; if (Math.abs(y) < 0.5) p.setY(i, -0.34); }
  g.setAttribute('tip', new THREE.BufferAttribute(tip, 1));
  q.multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), seed * 2.4));
  m.compose(a.clone().lerp(b, 0.5), q, V(w * wide, l / 2, w));
  return g.applyMatrix4(m);
}
// a limb of two bones, down to a point
const limb = (a, k, b, w, s) => [shard(a, k.clone().lerp(a, -0.12), w, s, 1, 0), shard(k.clone().lerp(b, -0.14), b, w * 0.9, s + 1)];
// a bent bar of a ring, from angle a to angle b, its two ends cut to a bevel
function arc(r, a, b, w, d, steps = 4) {
  const at = [], out = [], P4 = (i) => { const t = i === 0 ? 0 : i === steps ? 1 : 0.06 + 0.88 * (i - 1) / (steps - 2), k = a + (b - a) * t, s = t === 0 || t === 1 ? 0.45 : 1, c = Math.cos(k), n = Math.sin(k); return [[r + w * s, 0], [r, d * s], [r - w * s, 0], [r, -d * s]].map(([q, z]) => [c * q, n * q, z]); };
  for (let i = 0; i <= steps; i++) at.push(P4(i));
  for (let i = 0; i < steps; i++) for (let j = 0; j < 4; j++) { const A = at[i][j], B = at[i][(j + 1) % 4], C = at[i + 1][j], D = at[i + 1][(j + 1) % 4]; out.push(...A, ...C, ...B, ...B, ...C, ...D); }
  for (const [Q, f] of [[at[0], 0], [at[steps], 1]]) for (const [x, y, z] of f ? [[0, 1, 2], [0, 2, 3]] : [[0, 2, 1], [0, 3, 2]]) out.push(...Q[x], ...Q[y], ...Q[z]);
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
}
// (aB: which corner of its facet, for the lit edges, and how near a burning point)
const merge = (list) => {
  const g = mergeGeometries(list.flat(9).map((x) => { x = x.index ? x.toNonIndexed() : x; x.deleteAttribute('uv'); x.deleteAttribute('normal'); if (!x.attributes.tip) x.setAttribute('tip', new THREE.BufferAttribute(new Float32Array(x.attributes.position.count), 1)); return x; }));
  g.computeVertexNormals();
  const T = g.attributes.tip, B = new Float32Array(T.count * 4);
  for (let i = 0; i < T.count; i++) { B[i * 4 + (i % 3)] = 1; B[i * 4 + 3] = T.getX(i); }
  g.deleteAttribute('tip'); g.setAttribute('aB', new THREE.BufferAttribute(B, 4)); return g;
};
const ico = (r, x, y, z, d = 0) => new THREE.IcosahedronGeometry(r, d).translate(x, y, z);
const cache = new Map();
const geo = (k, make) => { if (!cache.has(k)) cache.set(k, make()); return cache.get(k); };

const two = (make) => [1, -1].map(make); // (left and right)
const BUILD = {
  shadling(P) {
    // a hound of black glass: a low wedge of a head with two mandibles, a hunched back with a mane of blades swept behind
    P.body = P.mesh(geo('sh-b', () => merge([
      shard(V(0, 0.5, 0.42), V(0, 0.92, -0.62), 0.34, 0, 1.15, 0), shard(V(0, 0.8, -0.3), V(0, 0.72, -1.25), 0.2, 1, 1, 1),
      shard(V(0, 0.78, 0.22), V(0, 0.44, 1.02), 0.23, 0, 1.25, 0.5),
      two((s) => [shard(V(s * 0.12, 0.5, 0.52), V(s * 0.1, 0.2, 1.16), 0.085, 1), shard(V(s * 0.14, 0.74, 0.3), V(s * 0.44, 1.12, -0.12), 0.09, 2), shard(V(s * 0.1, 0.66, 0.34), V(s * 0.36, 0.5, -0.32), 0.17, 3, 0.7, 0)]),
      [0, 1, 2, 3].map((i) => shard(V(0, 0.82, 0.2 - i * 0.24), V(0, 1.42 - i * 0.1, -0.22 - i * 0.34), 0.13 - i * 0.012, 0.33, 0.55)),
    ])));
    for (const s of [0, 1]) P[`legs${s}`] = P.mesh(geo(`sh-l${s}`, () => merge([0, 1, 2].map((i) => {
      const side = (i + s) % 2 ? 1 : -1, z = 0.3 - i * 0.36, reach = [0.34, 0, -0.38][i];
      return limb(V(side * 0.14, 0.62, z), V(side * 0.56, 0.92 - i * 0.05, z + reach * 0.5), V(side * 0.8, 0, z + reach), 0.105, i);
    }))));
    P.core = P.mesh(geo('sh-c', () => merge([ico(0.13, 0, 0.5, 0.5, 1)])), true);
  },
  stalker(P) {
    // a reaper: a hood of horns, a breast split open round the core, wide shoulders, and a mantle down to where feet would be
    P.body = P.mesh(geo('st-b', () => merge([
      shard(V(0, 1.98, -0.1), V(0, 0.72, -0.06), 0.24, 0, 1.3, 0), // (the spine, with the core before it)
      shard(V(0, 1.94, -0.04), V(0, 2.42, 0.26), 0.15, 0, 1.1, 0), shard(V(0, 2.12, 0.02), V(0, 2.95, -0.5), 0.15, 0.33, 0.8), // (the hood, and its crest)
      two((s) => [
        shard(V(s * 0.3, 1.98, 0.02), V(s * 0.06, 1.0, 0.2), 0.17, s * 0.4, 0.8, 0.3), // (the ribs, either side of the core)
        shard(V(s * 0.08, 2.18, 0.04), V(s * 0.46, 2.72, -0.3), 0.085, 2),
        shard(V(s * 0.1, 1.9, -0.06), V(s * 0.95, 2.14, -0.26), 0.19, 4, 1, 0.8), shard(V(s * 0.24, 1.84, -0.12), V(s * 0.82, 1.62, -0.42), 0.14, 5, 1, 0.6),
      ]),
    ])));
    P.tail = P.mesh(geo('st-t', () => merge([
      [...Array(7)].map((_, i) => { const a = 0.55 + (i / 6) * 5.18; return shard(V(Math.sin(a) * 0.13, 1.32, Math.cos(a) * 0.12 - 0.04), V(Math.sin(a) * 0.42, 0.04 + (i % 2) * 0.24, Math.cos(a) * 0.36 - 0.24), 0.15, 0, 1, 0.9); }),
      shard(V(0, 1.2, 0), V(0, 0.12, 0.05), 0.14, 1, 1, 0.9),
    ])));
    for (const s of [1, -1]) {
      const g = (P[s > 0 ? 'armL' : 'armR'] = P.pivot(s * 0.6, 1.88, -0.05));
      P.mesh(geo(`st-a${s}`, () => merge([
        ico(0.15, 0, 0, 0), shard(V(s * -0.08, 0.06, 0), V(s * 0.3, -0.62, 0.02), 0.125, 1, 1, 0), shard(V(s * 0.31, -0.62, -0.16), V(s * 0.12, -0.7, 0.62), 0.12, 2, 1, 0),
        shard(V(s * 0.15, -0.72, 0.3), V(s * -0.12, -0.56, 2.0), 0.17, 0, 0.3), shard(V(s * 0.2, -0.66, 0.35), V(s * 0.3, -0.36, -0.42), 0.09, 0, 0.5), // (the scythe, and the spur at the elbow)
      ])), false, g);
    }
    P.core = P.mesh(geo('st-c', () => merge([ico(0.15, 0, 1.56, 0.2, 1)])), true);
  },
  ravager(P) {
    P.body = P.mesh(geo('ra-b', () => merge([
      ico(1.05, 0, 1.95, -0.1).scale(1.12, 0.92, 0.95).translate(0, 0.16, 0), ico(0.62, 0, 1.28, -0.08).scale(1.1, 0.8, 0.9).translate(0, 0.25, 0),
      shard(V(0, 2.4, 0.2), V(0, 2.62, 1.36), 0.36, 0, 1.2, 0.4), // (the brow)
      two((s) => [
        shard(V(s * 0.24, 2.5, 0.55), V(s * 0.95, 3.0, 1.2), 0.18, 1), shard(V(s * 0.3, 2.6, 0.2), V(s * 0.8, 3.55, 0.3), 0.19, 2), // (horns forward, horns up)
        shard(V(s * 0.2, 2.25, 0.85), V(s * 0.22, 1.98, 1.42), 0.11, 3), shard(V(s * 0.55, 1.5, 0.3), V(s * 0.95, 0.75, 0.35), 0.3, 0, 0.6, 0.3), // (tusks, and a plate on each hip)
      ]),
      [...Array(5)].map((_, i) => shard(V((i - 2) * 0.32, 2.5, -0.5), V((i - 2) * 0.62, 3.75 - Math.abs(i - 2) * 0.36, -1.35), 0.24, i, 1)),
      [0, 1].map((i) => shard(V(0, 2.0 - i * 0.55, -0.8), V(0, 2.2 - i * 0.6, -1.7 + i * 0.25), 0.26, i)),
    ])));
    // the plates over its core: they swing open when it is dazed
    for (const s of [1, -1]) { const g = (P[s > 0 ? 'plateL' : 'plateR'] = P.pivot(s * 0.75, 1.9, 0.75)); P.mesh(geo(`ra-p${s}`, () => merge([shard(V(s * 0.05, 0.8, 0), V(s * -0.34, -0.85, 0.2), 0.5, 0.3, 0.8, 0.5), shard(V(s * 0.2, 0.5, -0.1), V(s * -0.5, 0.78, 0.28), 0.24, 1), shard(V(s * 0.24, 0.1, 0), V(s * -0.42, -0.12, 0.36), 0.18, 2)])), false, g); }
    for (const s of [1, -1]) {
      const g = (P[s > 0 ? 'armL' : 'armR'] = P.pivot(s * 1.25, 2.45, 0)); P.mesh(geo(`ra-a${s}`, () => merge([
        ico(0.55, s * 0.12, 0.02, 0), limb(V(0, 0, 0), V(s * 0.45, -0.95, 0.1), V(s * 0.3, -1.6, 0.4), 0.34, 1), ico(0.7, s * 0.28, -1.72, 0.45),
        shard(V(s * 0.1, 0.2, 0), V(s * 0.85, 0.95, -0.2), 0.24, 1), shard(V(s * 0.3, 0.1, -0.1), V(s * 1.15, 0.3, -0.35), 0.2, 2), // (spikes at the shoulder)
        [-1, 0, 1].map((i) => shard(V(s * 0.28 + i * 0.32, -1.68, 0.75), V(s * 0.28 + i * 0.4, -1.8, 1.55 - Math.abs(i) * 0.16), 0.17, i + 1)), // (and on the knuckles)
      ])), false, g);
      const l = (P[s > 0 ? 'legL' : 'legR'] = P.pivot(s * 0.55, 1.35, -0.1)); P.mesh(geo(`ra-l${s}`, () => merge([
        limb(V(0, 0.1, 0), V(s * 0.28, -0.6, 0.25), V(s * 0.2, -1.33, 0), 0.36, 1), ico(0.34, s * 0.2, -1.14, 0.06), shard(V(s * 0.2, -1.1, 0.1), V(s * 0.24, -1.28, 0.72), 0.2, 1), shard(V(s * 0.24, -0.75, 0.3), V(s * 0.3, -0.15, 0.62), 0.17, 2),
      ])), false, l);
    }
    P.core = P.mesh(geo('ra-c', () => merge([ico(0.44, 0, 1.95, 0.72, 1)])), true);
  },
  riftborn(P) {
    // a clock torn off its wall, and what stands before it: a crowned figure in a long robe, the core for a heart, the dial
    // behind it like a halo, broken where the hours are gone, and two hands that are blades
    P.ring = P.pivot(0, 3.7, -0.25);
    const HOUR = Math.PI / 6;
    P.mesh(geo('rb-r', () => merge([
      [...Array(12)].map((_, i) => (i === 4 || i === 9 ? [] : arc(2.45, i * HOUR + 0.02, (i + 1) * HOUR - 0.02, 0.2, 0.17))), // (two of the hours are missing)
      [...Array(24)].map((_, i) => (i % 5 === 3 ? [] : arc(1.92, i * HOUR / 2 + 0.03, (i + 1) * HOUR / 2 - 0.03, 0.06, 0.06, 3))),
      [...Array(12)].map((_, i) => { const a = i * HOUR, big = i % 3 === 0, c = Math.cos(a), n = Math.sin(a); return [shard(V(c * 2.6, n * 2.6, 0), V(c * (big ? 3.75 : 3.05), n * (big ? 3.75 : 3.05), 0), big ? 0.26 : 0.13, 0, 1), shard(V(c * 2.3, n * 2.3, 0.05), V(c * (big ? 1.5 : 1.78), n * (big ? 1.5 : 1.78), 0.05), big ? 0.12 : 0.06, 0, 1)]; }),
    ])), false, P.ring);
    P.body = P.mesh(geo('rb-b', () => merge([
      shard(V(0, 4.75, -0.05), V(0, 1.5, 0), 0.5, 0, 1.25, 0), shard(V(0, 4.45, 0.1), V(0, 5.3, 0.42), 0.27, 0, 1.05, 0), // (breast, and a bowed head)
      [-2, -1, 0, 1, 2].map((i) => shard(V(i * 0.12, 4.95, 0), V(i * 0.42, 6.35 - Math.abs(i) * 0.36, -0.35), 0.13, i)), // (the crown)
      two((s) => [
        shard(V(s * 0.1, 4.4, -0.05), V(s * 1.65, 4.85, -0.3), 0.36, 1, 1, 0.8), shard(V(s * 0.3, 4.3, -0.1), V(s * 1.45, 4.05, -0.45), 0.28, 2, 1, 0.6), // (the shoulders)
        shard(V(s * 0.62, 4.5, 0.1), V(s * 0.3, 2.7, 0.42), 0.3, 0.4 * s, 0.8, 0.3), // (a rib each side of the heart)
        shard(V(s * 1.0, 4.3, 0), V(s * 1.25, 3.0, 0.45), 0.2, 1, 1, 0), shard(V(s * 1.28, 3.15, 0.25), V(s * 0.85, 2.1, 1.25), 0.17, 2),
      ]),
      [...Array(11)].map((_, i) => { const a = 0.3 + (i / 10) * 5.68; return shard(V(Math.sin(a) * 0.3, 3.05, Math.cos(a) * 0.26), V(Math.sin(a) * 1.12, 0.08 + (i % 3) * 0.42, Math.cos(a) * 0.95 - 0.3), 0.33, 0, 1, 0.9); }), // (the robe)
      shard(V(0, 2.9, 0.1), V(0, 0.4, 0.3), 0.3, 1, 1, 0.9),
    ])));
    P.hand1 = P.pivot(0, 3.7, 0.62); P.mesh(geo('rb-h1', () => merge([shard(V(0, -0.8, 0), V(0, 3.5, 0.1), 0.25, 0, 0.3), shard(V(0, 2.2, 0.05), V(0.62, 2.75, 0.05), 0.14, 0, 0.5), shard(V(0, 2.2, 0.05), V(-0.62, 2.75, 0.05), 0.14, 0, 0.5)])), false, P.hand1);
    P.hand2 = P.pivot(0, 3.7, 0.74); P.mesh(geo('rb-h2', () => merge([shard(V(0, -0.6, 0), V(0, 2.35, 0.1), 0.34, 0, 0.3), arc(0.62, 0.2, 6.08, 0.07, 0.06, 10)])), false, P.hand2);
    P.orbit = P.pivot(0, 3.2, 0); P.mesh(geo('rb-o', () => merge([...Array(8)].map((_, i) => { const a = (i / 8) * 6.283, r = 3.5, y = Math.sin(i * 2) * 0.8; return [shard(V(Math.sin(a) * r, y, Math.cos(a) * r), V(Math.sin(a + 0.1) * r, y + 0.95, Math.cos(a + 0.1) * r), 0.2, i), shard(V(Math.sin(a) * r, y + 0.2, Math.cos(a) * r), V(Math.sin(a - 0.05) * r, y - 0.55, Math.cos(a - 0.05) * r), 0.2, i)]; }))), false, P.orbit);
    P.core = P.mesh(geo('rb-c', () => merge([ico(0.42, 0, 3.7, 0.42, 1)])), true);
  },
};

const ease = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const WAS = { shade: 'shadling', reaper: 'stalker', colossus: 'ravager', firstborn: 'riftborn' };
export function makeGlass(kind, T, scale = 1) {
  const type = WAS[kind];
  const root = new THREE.Group(), tilt = new THREE.Group(); root.add(tilt); tilt.scale.setScalar(scale);
  const dark = skin(T.color), lit = skin(T.color, true), P = {
    mesh(g, core = false, to = tilt) { const m = new THREE.Mesh(g, core ? lit : dark); m.castShadow = !core; m.frustumCulled = false; to.add(m); return m; },
    pivot(x, y, z) { const g = new THREE.Group(); g.position.set(x, y, z); tilt.add(g); return g; },
  };
  dark.uniforms.uAmp.value = type === 'ravager' ? 0.008 : 0.016; lit.uniforms.uAmp.value = 0.01;
  BUILD[type](P);
  root.name = `ryft-${kind}`;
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
        P.core.position.set(0, 3.7 * (1 - P.core.scale.x), 0.42 * (1 - P.core.scale.x));
      }
    },
    dispose() { root.removeFromParent(); dark.dispose(); lit.dispose(); },
  };
}
