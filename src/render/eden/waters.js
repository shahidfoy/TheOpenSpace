import * as THREE from 'three';
import { lean } from '../lean.js';
import { Batch, seg } from './decor.js';
import { SURF } from './surfaces.js';
import { boulder, cascade, mist, rockMat } from './pondDress.js';
import { seeded } from './treeOfLife.js';
import { C, CLIMB, DECKS, FALLS, GROVES, RIVERS, RIVER_STEP, Y, along, at, ground, lagoon, level, pathAt, pathness, polar, riverAt, turn, wet } from './grounds.js';

// THE FOUR RIVERS: a spring rises among the roots of the Tree of Life, falls over the rock on four sides into a lagoon, and
// leaves it as four rivers that wind out under the paths and away through the walls to water the ship. Here are the rock,
// the garden's floor (grass, stone paths, sand and the river bed, all in one shape), the water and the falls.

const D = Math.PI / 180, small = () => lean();
const NOISE = `float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1,0)), f.x), mix(h1(i + vec2(0,1)), h1(i + vec2(1,1)), f.x), f.y); }
  vec2 h2(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
  vec3 cell(vec2 p, float t){ vec2 i = floor(p), f = fract(p); float a = 9.0, b = 9.0, id = 0.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(float(x), float(y)), h = h2(i + o); vec2 r = o + 0.5 + 0.42 * sin(t + 6.283 * h) - f; float d = dot(r, r); if (d < a) { b = a; a = d; id = h.x; } else if (d < b) b = d; } return vec3(sqrt(a), sqrt(b), id); }`;

export function landscape(S, T, sun) {
  const R = seeded(31), B = new Batch(), lite = small();
  // ---------------------------------------------------------------- the floor
  const NA = lite ? 200 : 360, rs = []; for (let r = 8.8; r < 24.7; r += lite ? 0.5 : 0.32) rs.push(r); rs.push(24.7);
  const p = [], mix_ = [], uv = [], ix = [];
  rs.forEach((r, j) => { for (let i = 0; i <= NA; i++) { const a = (i / NA) * 360, [x, z] = at(r, a), w = wet(x, z); p.push(x, level(x, z, w), z); uv.push(x / 3, z / 3); mix_.push(pathness(x, z), Math.min(1, Math.max(-1, w.d)), 0); if (j && i) { const k = j * (NA + 1) + i, q = k - NA - 1; ix.push(q - 1, q, k - 1, q, k, k - 1); } } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aMix', new THREE.Float32BufferAttribute(mix_, 3)); g.setIndex(ix); g.computeVertexNormals();
  const lawn = SURF.lawn(), flags = SURF.flags(), fm = new THREE.MeshStandardMaterial({ map: lawn.map, normalMap: lawn.normalMap, roughness: 0.95 });
  fm.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uT: T, tFlag: { value: flags.map }, tFlagN: { value: flags.normalMap } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aMix; varying vec3 vMix, vAt;').replace('#include <project_vertex>', '#include <project_vertex>\nvMix = aMix; vAt = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vMix, vAt; uniform float uT; uniform sampler2D tFlag, tFlagN; float gPath, gWet, gSand; ${NOISE}`)
      .replace('#include <map_fragment>', `
        vec2 q = vAt.xz; float nz = n2(q * 1.1) * 0.6 + n2(q * 4.3) * 0.4; gPath = smoothstep(0.35, 0.6, vMix.x + (nz - 0.5) * 0.5); gWet = smoothstep(-0.02, 0.16, vMix.y); gSand = smoothstep(-0.55, -0.12, vMix.y + (nz - 0.5) * 0.45);
        vec3 grass = texture2D(map, vMapUv).rgb * mix(vec3(0.8, 0.95, 0.5), vec3(1.2, 1.2, 0.55), n2(q * 0.35 + 5.0)); grass = mix(grass, vec3(0.13, 0.085, 0.045), smoothstep(0.62, 0.8, n2(q * 0.8 + 20.0)) * 0.55);
        vec3 stone = texture2D(tFlag, q / 2.6).rgb * vec3(1.5, 1.42, 1.3); stone = mix(stone, grass, smoothstep(0.62, 0.9, nz) * 0.6);
        vec3 pb = cell(q * 5.5, 1.0); vec3 sand = mix(vec3(0.34, 0.27, 0.18), vec3(0.46, 0.40, 0.31), n2(q * 9.0)); vec3 bed = mix(sand * 0.55, mix(vec3(0.30, 0.33, 0.33), vec3(0.42, 0.36, 0.28), step(0.6, pb.z)) * (0.5 + pb.z * 0.7), smoothstep(0.46, 0.34, pb.x));
        vec3 co = mix(grass, stone, gPath); co = mix(co, sand, gSand * (1.0 - gPath * 0.8)); co = mix(co, bed, gWet);
        vec3 ca = cell(q * 0.75 + uT * 0.05, uT * 0.8), cb = cell(q * 1.2 - uT * 0.04 + 5.0, uT); float li = pow(1.0 - smoothstep(0.0, 0.25, ca.y - ca.x), 3.0) + 0.6 * pow(1.0 - smoothstep(0.0, 0.22, cb.y - cb.x), 3.0); co += vec3(0.5, 0.85, 0.75) * li * 0.32 * smoothstep(0.1, 0.5, vMix.y);
        diffuseColor.rgb *= co;`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n { vec3 n3 = texture2D(tFlagN, vAt.xz / 2.6).xyz * 2.0 - 1.0; vec3 fl = normalize(nonPerturbedNormal + (viewMatrix * vec4(n3.x, 0.0, -n3.y, 0.0)).xyz * 0.7); normal = normalize(mix(normal, mix(fl, nonPerturbedNormal, max(gSand, gWet)), max(gPath, max(gSand, gWet)))); }')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.7, gPath);');
  };
  fm.customProgramCacheKey = () => 'eden-floor';
  const floor = new THREE.Mesh(g, fm); floor.receiveShadow = true; floor.name = 'garden-floor'; S.add(floor);

  // ---------------------------------------------------------------- the rock
  const rock = rockMat(Y.water + 0.05, [0, 0, 0.001]), TONE = ['#8d8b8a', '#9a948c', '#7d8187', '#a19a8f'], N = lite ? 120 : 220, M = lite ? 18 : 30, mp = [], mc = [], mi = [], col = new THREE.Color();
  const cut = (a, y) => Math.sin(a * D * 7 + y * 0.7) * 0.22 + Math.sin(a * D * 13 - y * 1.9) * 0.16 + Math.sin(a * D * 23 + y * 3) * 0.08 + Math.sin(y * 2.4 + Math.sin(a * D * 5) * 2) * 0.16;
  const nearFall = (a) => Math.max(0, ...FALLS.map((f) => 1 - Math.abs(turn(a, f.a)) * D * 8 / (f.w * 0.62)));
  for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) {
    const a = (i / N) * 360, t = j / M, edge = 7.45 + 0.35 * Math.sin(a * D * 5 + 1), st = along(a, CLIMB.a0 - 9, CLIMB.a1 + 4), fall = Math.min(1, nearFall(a) * 2.5); let r, y;
    if (t < 0.36) { const k = t / 0.36; r = 0.2 + k * (edge - 0.2); y = Y.crown - 0.02 + 0.05 * Math.sin(r * 2 + a * D * 4) * k - 0.12 * k ** 8 - (fall > 0.3 ? 0.1 * k : 0); }
    else { const k = (t - 0.36) / 0.64; y = Y.crown - 0.14 - k * 5.6; r = edge + (2.3 + 0.35 * Math.sin(a * D * 4 + 2)) * k ** 0.75 * (1 - fall * 0.55) + cut(a, y) * 1.7 * Math.min(1, k * 5) * (1 - fall * 0.5) + 0.25 * Math.max(0, Math.sin(k * 9.5 + a * D * 3)) * (1 - fall); if (st != null) r = Math.min(r, 7.75 + 0.3 * k); }
    const [x, z] = at(r, a); mp.push(x, y, z); col.set(TONE[(Math.floor(a / 11 + j / 4) * 7) % 4]).multiplyScalar(0.92 + 0.16 * Math.sin(a * 3.1 + j)); mc.push(col.r, col.g, col.b); if (i && j) { const k = j * (N + 1) + i, q = k - N - 1; mi.push(q - 1, q, k - 1, q, k, k - 1); }
  }
  const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.Float32BufferAttribute(mp, 3)); mg.setAttribute('color', new THREE.Float32BufferAttribute(mc, 3)); mg.setIndex(mi); mg.computeVertexNormals();
  const mass = new THREE.Mesh(mg, rock); mass.castShadow = mass.receiveShadow = true; S.add(mass);
  const stones = Array.from({ length: 5 }, () => boulder(R, lite ? 2 : 3)), lay = (x, y, z, sx, sy, sz, ry = R() * 6.28) => B.add(rock, stones[(R() * 5) | 0], x, y, z, { ry, rx: (R() - 0.5) * 0.4, rz: (R() - 0.5) * 0.4, sx, sy, sz, color: TONE[(R() * 4) | 0] });
  // (shoulders of it standing out of the massif, a fringe at its foot, others along the water, round the groves and by the walls)
  for (let k = 0; k < (lite ? 34 : 62); k++) { const a = k * 137.5, y = Y.bed + 0.3 + R() * 4.4, f = nearFall(a), t = along(a % 360, CLIMB.a0 - 10, CLIMB.a1 + 6); if (f > 0.15 || t != null) continue; const s = 0.7 + R() * 1.1, [x, z] = at(9.35 - (y + 4.6) * 0.44, a); lay(x, y, z, s * 1.35, s * (0.55 + R() * 0.35), s * 1.05); }
  for (const f of FALLS) for (const s of [-1, 1]) for (const [r, y, k] of [[7.7, 0.75, 0.62], [8.5, -1.2, 0.8], [9.6, -3.7, 0.85], [8.9, -2.6, 0.7]]) { const [x, z] = at(r, f.a + s * ((f.w * 0.5 + k * 0.62) / r) / D); lay(x, y, z, k, k * 1.1, k * 0.9); }
  for (let i = 0; i < 25; i++) { const t = (i + 0.5) / 25, [x, z] = at((CLIMB.r0 + CLIMB.r1) / 2 + 0.1, CLIMB.a0 + t * (CLIMB.a1 - CLIMB.a0)), y = Y.floor + (Y.crown - Y.floor) * Math.ceil(t * 25 - 0.01) / 25; B.add(rock, stones[i % 5], x, y - 0.34, z, { ry: -(CLIMB.a0 + t * 68) * D, sx: 1.25, sy: 0.4, sz: 0.52, color: '#a8a29a' }); B.add(rock, stones[(i + 2) % 5], x, (y - 5) / 2, z, { ry: i, sx: 1.15, sy: (y + 5) / 2 * 0.92, sz: 0.62, color: TONE[i % 4] }); }
  for (let k = 0; k < (lite ? 70 : 150); k++) { const a = R() * 360, [x, z] = at(lagoon(a) + 0.15 + R() * 0.35, a), w = wet(x, z); if (w.river >= 0 && w.d > -0.4) continue; if (pathness(x, z) > 0.05 || Math.abs(turn(a, 257.5)) < 6) continue; const s = 0.16 + R() * R() * 0.6; lay(x, Y.floor - 0.12, z, s * 1.3, s * 0.8, s); }
  for (const q of RIVERS) for (let r = 14; r < 24.3; r += lite ? 0.95 : 0.5) for (const s of [-1, 1]) { if (R() < 0.3) continue; const a = riverAt(q, r) + s * ((1.55 + 0.35 * (r > 21 ? 1 : 0) + R() * 0.3) / r) / D, [x, z] = at(r, a), w = wet(x, z); if (Math.abs(r - pathAt(a)) < 1.3 || w.d > 0.25 || ground(x, z) > -3) continue; const k = 0.14 + R() * R() * 0.5; lay(x, Y.floor - 0.1, z, k * 1.3, k * 0.85, k); }
  for (const q of GROVES) if (q.w > 1) for (let k = 0; k < q.w * 9; k++) { const t = (k / (q.w * 9)) * 6.283, [gx, gz] = at(q.r, q.a), s = 0.2 + R() * 0.2; lay(gx + Math.cos(t) * (q.w + 0.05), Y.floor + 0.08, gz + Math.sin(t) * (q.w + 0.05), s * 1.35, s * 1.2, s); }
  for (let k = 0; k < (lite ? 26 : 60); k++) { const a = R() * 360, [x, z] = at(23.9 + R() * 0.4, a); if (ground(x, z) > -3.5 || wet(x, z).d > -0.6) continue; const s = 0.3 + R() * 0.6; lay(x, Y.floor + 0.05, z, s * 1.2, s * (0.8 + R() * 0.8), s * 0.8); }
  B.flush(S);

  // ---------------------------------------------------------------- the water: where it lies, which way it runs, how deep it is
  const w = { p: [], f: [], d: [], i: [] }, step = lite ? 0.5 : 0.34, sheet = (r0, r1, y, only) => {
    const n = Math.ceil((r1 - r0) / step), base = w.p.length / 3, use = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= NA; i++) {
      const r = r0 + ((r1 - r0) * j) / n, a = (i / NA) * 360, [x, z] = at(r, a), q = wet(x, z); let fx, fz, v; const c = Math.cos(a * D), s = Math.sin(a * D);
      if (q.river >= 0 && r > 12.5) { const Q = RIVERS[q.river], da = (riverAt(Q, r + 0.2) - riverAt(Q, r - 0.2)) * D * r / 0.4, l = Math.hypot(1, da); fx = (c - s * da) / l; fz = (s + c * da) / l; v = 1; } else { fx = c * 0.4 - s * 0.5; fz = s * 0.4 + c * 0.5; v = 0.35; }
      w.p.push(x, y, z); w.f.push(fx * v, fz * v); w.d.push(q.d); use.push(q.d > -0.7 && (!only || q.river >= 0));
      if (i && j) { const k = j * (NA + 1) + i, b = k - NA - 1; if (use[k] || use[k - 1] || use[b] || use[b - 1]) w.i.push(base + b - 1, base + b, base + k - 1, base + b, base + k, base + k - 1); }
    }
  };
  sheet(8.6, RIVER_STEP + 0.25, Y.water, false); sheet(RIVER_STEP + 0.1, 24.7, Y.low, true);
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(w.p, 3)); wg.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(w.p.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); wg.setAttribute('aFlow', new THREE.Float32BufferAttribute(w.f, 2)); wg.setAttribute('aDeep', new THREE.Float32BufferAttribute(w.d, 1)); wg.setIndex(w.i);
  // (each fall's foot, for the white water and the rings that leave it; and where you stand in it)
  const feet = FALLS.map((f) => { const [x, z] = at(9.35, f.a); return new THREE.Vector4(x, z, f.w * 0.62, 0); }), steps = Array.from({ length: 10 }, () => new THREE.Vector4(0, 0, -99, 0)), who = { value: new THREE.Vector4(0, 0, 0, 0) }, how = { value: 0 };
  const wm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.05, metalness: 0, transparent: true, depthWrite: false, envMapIntensity: 1.25 });
  wm.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uT: T, uFeet: { value: feet }, uStep: { value: steps }, uWho: who, uHow: how, uSun: sun });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aFlow; attribute float aDeep; varying vec2 vFlow; varying float vDeep; varying vec3 vAt;').replace('#include <project_vertex>', '#include <project_vertex>\nvFlow = aFlow; vDeep = aDeep; vAt = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vFlow; varying float vDeep; varying vec3 vAt; uniform float uT; uniform vec4 uFeet[4], uStep[10], uWho; uniform float uHow; uniform vec3 uSun; ${NOISE}
      float waves(vec2 p){ return n2(p * 1.5) * 0.5 + n2(p * 3.7 + 7.0) * 0.3 + n2(p * 8.3 + 3.0) * 0.2; }
      vec2 slope(vec2 p){ float e = 0.045, h = waves(p); return vec2(waves(p + vec2(e, 0.0)) - h, waves(p + vec2(0.0, e)) - h) / e; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec2 q = vAt.xz, F = vFlow; float fast = length(F), lapse = 2.4, k0 = fract(uT / lapse), k1 = fract(uT / lapse + 0.5);
      // (two copies of the ripples carried along with the stream, each let go before it is stretched)
      vec2 g = mix(slope(q - F * k0 * lapse * 0.9), slope(q - F * k1 * lapse * 0.9 + 3.7), abs(k0 * 2.0 - 1.0)) * (0.10 + 0.20 * fast);
      float white = 0.0; for (int i = 0; i < 4; i++) { vec2 d = q - uFeet[i].xy; float l = length(d), n = n2(q * 4.0 - d / max(l, 0.1) * uT * 1.7); white += smoothstep(uFeet[i].z * 1.25, 0.0, l + (n - 0.5) * 1.1) * (0.5 + 0.8 * n); g += d / max(l, 0.2) * sin(l * 6.5 - uT * 5.0) * 0.16 * exp(-l * 0.42); }
      float foam = 0.0, fine = n2(q * 9.0 - F * uT * 1.4);
      // (each step: a crown of white where the foot went in, and rings that run out from it, lit along the crest)
      for (int i = 0; i < 10; i++) { vec2 d = q - uStep[i].xy; float l = length(d), t = uT - uStep[i].z; if (t > 4.0 || l > 5.0) continue; float o = l - t * 1.15, e = uStep[i].w * exp(-t * 1.05) * smoothstep(0.7, 0.0, abs(o)); g += d / max(l, 0.1) * sin(o * 15.0) * e * 0.5; foam += e * smoothstep(0.55, 1.0, cos(o * 15.0)) * smoothstep(0.25, 0.75, fine) * 0.5 + uStep[i].w * smoothstep(0.34 + t * 0.3, 0.0, l + (fine - 0.5) * 0.3) * exp(-t * 2.4) * 0.8; }
      // (and round your legs: a collar of white, piled up before you, with a wake opening out behind)
      if (uHow > 0.0) { vec2 d = q - uWho.xy; float l = length(d); if (l < 4.5) { float sp = length(uWho.zw); vec2 dir = uWho.zw / max(sp, 0.01); float k = min(1.0, sp / 4.0), s = -dot(d, dir), t = abs(dot(d, vec2(-dir.y, dir.x))), arm = 0.13 + s * 0.42;
        foam += uHow * smoothstep(0.13, 0.0, abs(l - 0.2 - 0.05 * sin(uT * 5.0 + atan(d.y, d.x) * 3.0))) * (0.3 + 0.7 * fine) * (0.55 + k * 0.6 * smoothstep(0.1, -0.2, s)); g += d / max(l, 0.1) * sin(l * 17.0 - uT * 6.0) * exp(-l * 2.6) * 0.22 * uHow;
        if (s > 0.0) { float e = uHow * k * exp(-s * 0.95) * smoothstep(0.0, 0.2, s), a = t - arm; g += vec2(-dir.y, dir.x) * sign(dot(d, vec2(-dir.y, dir.x))) * sin(a * 18.0) * smoothstep(0.35, 0.0, abs(a)) * e * 0.75; foam += e * (smoothstep(0.13, 0.0, abs(a)) * (0.25 + 0.9 * fine) + smoothstep(arm, 0.0, t) * smoothstep(0.5, 0.85, fine) * 0.55); } } }
      vec3 E = normalize(cameraPosition - vAt), Nw = normalize(vec3(-g.x, 1.0, -g.y)); float Fr = 0.02 + 0.98 * pow(1.0 - max(0.0, dot(Nw, E)), 4.0);
      float dep = smoothstep(0.0, 1.1, vDeep), bank = smoothstep(0.22, 0.0, vDeep + (n2(q * 5.0 + uT * 0.3) - 0.5) * 0.2) * step(-0.25, vDeep), str = smoothstep(0.58, 0.9, waves(q * 1.6 - F * uT * 1.5)) * fast;
      white = clamp(white + str * 0.55 + bank * 0.3 + min(foam, 0.85), 0.0, 1.0);
      diffuseColor.rgb = mix(mix(vec3(0.05, 0.24, 0.22), vec3(0.008, 0.10, 0.125), dep), vec3(0.86, 0.96, 0.98), white); diffuseColor.a = clamp(mix(0.12, 0.55, dep) + Fr * 0.6 + white * 0.7, 0.0, 0.97);`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(Nw, 0.0)).xyz);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.8, white);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vec3(0.004, 0.05, 0.055) * dep * (0.5 + 0.5 * n2(q * 0.5 + uT * 0.1)) + vec3(1.0, 0.9, 0.7) * pow(max(0.0, dot(reflect(-E, Nw), uSun)), 500.0) * 6.0;');
  };
  wm.customProgramCacheKey = () => 'eden-water';
  const water = new THREE.Mesh(wg, wm); water.receiveShadow = true; water.renderOrder = 2; water.name = 'garden-water'; S.add(water);

  // ---------------------------------------------------------------- the falls
  const falls = [], mk = (a, r, wd, y0, y1, out) => { const [x, z] = at(r, a), m = cascade(S, T, x, z, wd, y0, y1, out, 0.85); m.rotation.y = Math.atan2(-Math.cos(a * D), -Math.sin(a * D)); m.updateMatrix(); falls.push(m); return m; };
  for (const f of FALLS) { mk(f.a, 7.35, f.w, Y.water - 0.02, Y.crown + 0.06, 1.9); mk(f.a, 7.45, f.w * 0.62, Y.water - 0.02, Y.crown + 0.02, 1.4); const [x, z] = at(9.3, f.a), n = lite ? 6 : 14; mist(S, T, Array.from({ length: n }, () => [x + (R() - 0.5) * f.w, Y.water + 0.1, z + (R() - 0.5) * f.w]), { size: 1.9, k: 0.12, rise: 2.0, color: [0.8, 0.9, 0.95] }); }
  for (const q of RIVERS) mk(riverAt(q, RIVER_STEP), RIVER_STEP + 0.12, 2.9, Y.low - 0.02, Y.water + 0.015, 0.34);
  mist(S, T, Array.from({ length: lite ? 10 : 26 }, (_, i) => { const [x, z] = at(10.5 + R() * 4, i * 137.5); return [x, Y.water + 0.35 + R() * 0.3, z]; }), { size: 4.2, k: 0.045, color: [0.75, 0.88, 0.95] });
  // (the spring's four little streams, from between the roots to each lip)
  const stream = new THREE.MeshStandardMaterial({ color: 0x3a8f92, roughness: 0.05, transparent: true, opacity: 0.72, depthWrite: false }), sb = new Batch(); stream.onBeforeCompile = (s) => { s.uniforms.uT = T; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ = uv;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vQ; uniform float uT; ${NOISE}`).replace('#include <color_fragment>', '#include <color_fragment>\n float st = n2(vec2(vQ.x * 7.0, vQ.y * 5.0 - uT * 2.6)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.85, 0.96, 1.0), smoothstep(0.55, 0.95, st) * 0.7); diffuseColor.a *= smoothstep(0.0, 0.16, vQ.x + (st - 0.5) * 0.12) * smoothstep(1.0, 0.84, vQ.x + (st - 0.5) * 0.12);'); };
  for (const f of FALLS) { const gq = new THREE.PlaneGeometry(1, 1, 6, 10), P = gq.attributes.position; for (let i = 0; i < P.count; i++) { const v = 0.5 - P.getY(i), u = P.getX(i), r = 3.0 + v * 4.5, a = f.a + Math.sin(v * 4 + f.a) * 5 * (1 - v), wd = f.w * (0.5 + 0.5 * v), [x, z] = at(r, a); const c = Math.cos(a * D), s = Math.sin(a * D); P.setXYZ(i, x - s * u * wd, Y.crown + 0.075 - 0.02 * Math.cos(u * 3), z + c * u * wd); } const I = gq.index.array; for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]]; gq.computeVertexNormals(); sb.add(stream, gq); }
  for (const m of sb.flush(S)) m.renderOrder = 2;
  let last = 0, n = 0;
  return { water, feet, falls, floor, mass,
    // someone wading: rings from every step (k: how hard), and the water round them (w: { x, z, vx, vz } or null)
    wade(x, z, k = 1) { if (k < 0.12 || T.value - last < 0.07) return; last = T.value; steps[n = (n + 1) % 10].set(x, z, T.value, Math.min(1, 0.3 + k)); },
    stand(w, dt) { how.value += ((w ? 1 : 0) - how.value) * Math.min(1, dt * (w ? 9 : 5)); if (how.value < 0.01) how.value = 0; if (w) { const q = Math.min(1, dt * 8), h = who.value; h.set(w.x, w.z, h.z + (w.vx - h.z) * q, h.w + (w.vz - h.w) * q); } } };
}
export { DECKS, seg };
