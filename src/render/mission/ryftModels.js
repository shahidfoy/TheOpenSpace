import * as THREE from 'three';
import { U_TIME, loadRyft, ryftReady, bodyOf } from './ryftMesh.js';
import { MOVES, LOOK } from './ryftPose.js';
import { makeGlass } from './ryftGlass.js';
import { isGoddess, keepGoddess, loadGoddess, takeGoddess } from './goddess.js';

// A RYFT TO PUT IN THE STREET: its sculpted body (public/ryfts, made by scripts/ryft-sculpt; drawn by ryftMesh.js), what it does with it
// (ryftPose.js), and round that the lights it gives off and the shell of its wards.
//
//   const m = makeRyft('shadling', RYFTS.shadling, scale)      m.root into the scene
//   m.pose(f, dt)                              f: the foe as the mission has it (st, t, atk, yaw …)
//   m.flash()                                  it was hit
export const ryftClock = (dt) => { U_TIME.value += dt; };

// a soft light about a core, always turned to whoever looks
const disc = new THREE.PlaneGeometry(2, 2);
function glow(color, r) {
  const m = new THREE.Mesh(disc, new THREE.ShaderMaterial({ uniforms: { uCol: { value: new THREE.Color(color) }, uR: { value: r }, uB: { value: Math.min(0.55, 1.7 / r) }, uK: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'uniform float uR; varying vec2 vP; void main(){ vP = position.xy; vec4 m = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); m.xy += position.xy * uR * length(modelMatrix[0].xyz); gl_Position = projectionMatrix * m; }',
    fragmentShader: 'uniform vec3 uCol; uniform float uK, uB; varying vec2 vP; void main(){ float r = length(vP); if (r > 1.0) discard; float k = pow(1.0 - r, 2.4); gl_FragColor = vec4(uCol * k * uB * uK, 1.0); }' }));
  m.frustumCulled = false; m.renderOrder = 4; m.name = 'ryft-glow'; return m;
}

const shellGeo = new THREE.IcosahedronGeometry(1, 3);
function shellOf(T, to) {
  const m = new THREE.Mesh(shellGeo, new THREE.ShaderMaterial({ uniforms: { uT: U_TIME, uK: { value: 0 }, uCol: { value: new THREE.Color(T.color) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 vN, vV, vP; void main(){ vec4 m = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -m.xyz; vP = position; gl_Position = projectionMatrix * m; }',
    fragmentShader: `uniform float uT, uK; uniform vec3 uCol; varying vec3 vN, vV, vP; void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); vec3 q = vP * 7.0; vec2 h = vec2(atan(vP.x, vP.z) * 5.1, vP.y * 7.0); h.x += step(1.0, mod(h.y, 2.0)) * 0.5; vec2 g = abs(fract(h) - 0.5); float cell = smoothstep(0.43, 0.48, max(g.x, g.y)), w = smoothstep(0.12, 0.0, abs(fract(vP.y * 0.5 - uT * 0.35) - 0.5)); gl_FragColor = vec4(uCol * uK * (pow(f, 3.0) * 1.3 + cell * (0.1 + 0.5 * w) + 0.04), 1.0); }` }));
  const r = Math.max(T.radius * 2.1, T.height * 0.42); m.scale.set(r, T.height * 0.6, r); m.position.y = T.height * 0.5; m.frustumCulled = false; m.renderOrder = 5; m.name = 'ryft-shell'; to.add(m); return m;
}
// what hangs in the air round the great ones: embers, drops, gilt dust or scraps of paper, going up (or coming down) in a column
// about them. One draw, and it moves by itself. o: { n, r, h: how wide and high, size, v: how fast, scrap: turning flat bits instead of sparks, color }
function motesOf(T, o) {
  const n = o.n || 60, g = new THREE.InstancedBufferGeometry(); g.index = disc.index; g.setAttribute('position', disc.attributes.position); const S = new Float32Array(n * 4); for (let i = 0; i < S.length; i++) S[i] = Math.random(); g.setAttribute('aS', new THREE.InstancedBufferAttribute(S, 4)); g.instanceCount = n;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: o.scrap ? THREE.NormalBlending : THREE.AdditiveBlending, uniforms: { uT: U_TIME, uCol: { value: new THREE.Color(o.color ?? T.color) }, uO: { value: new THREE.Vector4(o.r, o.h, o.size || 0.06, o.v || 0.16) }, uK: { value: 1 }, uScrap: { value: o.scrap ? 1 : 0 } },
    vertexShader: `uniform float uT, uK, uScrap; uniform vec4 uO; attribute vec4 aS; varying vec2 vP; varying float vK, vS; void main(){ float t = fract(aS.x + uT * uO.w * (0.6 + 0.8 * aS.y)), y = uO.w > 0.0 ? t : t, a = aS.z * 6.283 + uT * (0.15 + 0.4 * aS.y) + t * 1.5, r = uO.x * (0.35 + 0.65 * sqrt(aS.w)) * (1.0 - 0.25 * t); vec3 p = vec3(cos(a) * r + sin(uT * 1.3 + aS.x * 30.0) * 0.2, y * uO.y, sin(a) * r);
      float s = uO.z * (0.5 + aS.y) ; vK = smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.65, 1.0, t)) * uK; vP = position.xy; vec2 q = position.xy; vS = 0.5; if (uScrap > 0.5) { float b = uT * (1.5 + 2.0 * aS.w) + aS.x * 20.0, c = cos(b), d = sin(b); q.y *= 0.25 + 0.75 * abs(sin(b * 0.7)); q = vec2(q.x * c - q.y * d, q.x * d + q.y * c); vS = 0.35 + 0.65 * abs(sin(b * 0.7)); }
      vec4 mv = modelViewMatrix * vec4(p, 1.0); mv.xy += q * s; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: 'uniform vec3 uCol; uniform float uScrap; varying vec2 vP; varying float vK, vS; void main(){ if (uScrap > 0.5) { gl_FragColor = vec4(mix(uCol, vec3(1.0, 0.95, 0.92), uCol.g < 0.02 ? step(0.85, fract(uCol.r + vS * 7.0)) * 0.6 : 0.55) * vS, vK * 0.9); } else { float r = length(vP); if (r > 1.0) discard; gl_FragColor = vec4(uCol * (pow(1.0 - r, 2.0) * 1.6) * vK, 1.0); } }' }));
  m.frustumCulled = false; m.renderOrder = 4; m.name = 'ryft-motes'; return m;
}
// the water it stands in: dark, with rings going out over it and foam where it is broken
function poolOf(T, r, foam = 0xbff2f2) {
  const m = new THREE.Mesh(disc, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: U_TIME, uCol: { value: new THREE.Color(T.color) }, uFoam: { value: new THREE.Color(foam) }, uK: { value: 1 } }, vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uT, uK; uniform vec3 uCol, uFoam; varying vec2 vP; float h(vec2 p){ return fract(sin(dot(p, vec2(12.98, 78.23))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){ float r = length(vP), a = atan(vP.y, vP.x), e = 0.86 + 0.1 * n(vec2(a * 2.5, uT * 0.4)) * (1.0 - smoothstep(2.6, 3.1, abs(a))); if (r > e) discard; float w = n(vP * 7.0 + uT * 0.35), q = fract(r * 5.0 - uT * 0.55 + w * 0.35), ring = smoothstep(0.86, 0.9, q) * (1.0 - smoothstep(0.95, 0.99, q)), foam = smoothstep(e - 0.06 - 0.05 * w, e - 0.03, r) + (1.0 - smoothstep(0.34, 0.4 + 0.1 * w, r)) * step(0.45, n(vP * 16.0 - uT * 0.8));
        vec3 c = mix(uCol * 0.05 + vec3(0.0, 0.015, 0.035), uCol * 0.3, smoothstep(0.55, 0.6, w) * 0.6); c = mix(c, uCol * 0.9, ring * (1.0 - r)); c = mix(c, uFoam, clamp(foam, 0.0, 1.0) * 0.85); gl_FragColor = vec4(c, (0.93 - 0.2 * r) * uK);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); m.rotation.x = -Math.PI / 2; m.scale.setScalar(r); m.position.y = 0.06; m.frustumCulled = false; m.name = 'ryft-pool'; return m;
}
const ease = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
// how far it went since the last picture, and turned, as it is felt by what hangs on her: in her own metres, and in her own frame
function went(root, dt, big) {
  const w = (root.userData.went ||= { X: root.position.clone(), yaw: root.rotation.y, go: { x: 0, y: 0, z: 0, turn: 0, sx: 0, sz: 0 } }), g = w.go, p = root.position, k = 1 / big, dx = p.x - w.X.x, dz = p.z - w.X.z, far = Math.hypot(dx, dz) > 5, yaw = root.rotation.y, c = Math.cos(yaw), s = Math.sin(yaw);
  g.x = far ? 0 : (dx * c - dz * s) * k; g.z = far ? 0 : (dx * s + dz * c) * k; g.y = far ? 0 : Math.max(-0.05, Math.min(0.05, (p.y - w.X.y) * k)); g.turn = Math.max(-0.2, Math.min(0.2, Math.atan2(Math.sin(yaw - w.yaw), Math.cos(yaw - w.yaw)))); const e = 1 - Math.exp(-dt * 5), v = Math.max(dt, 1e-3), lim = (x) => Math.max(-0.22, Math.min(0.22, x));
  g.sx += (lim(g.x / v * 0.06) - g.sx) * e; g.sz += (lim(g.z / v * 0.03) - g.sz) * e; w.X.copy(p); w.yaw = yaw; return g;
}
// (one whose body is not in yet is made all the same, and is there to see as soon as that has come)
export function makeRyft(type, T, scale = 1) {
  if (T.glass) return makeGlass(type, T, scale);
  const root = new THREE.Group(), tilt = new THREE.Group(), L = LOOK[type], glows = [], P = { mem: {} }; root.add(tilt); tilt.scale.setScalar(scale); root.name = `ryft-${type}`;
  const her = isGoddess(type) && !ryftReady(type); // (not sculpted, this one: one of our own VRoid people, goddess.js. If its file did not come, the sculpted one is there instead: loadRyft)
  let B = null, G = null, rest = null, gone = false, shell = null, shellK = 0, flash = 0, lx = 0, lz = 0, sp = 0, walk = Math.random() * 6, t = Math.random() * 9, daz = 0, reel = 0, fresh = true;
  const great = T.rank === 'boss' || T.rank === 'miniboss'; let calm = 0; // (somebody hits a boss all the time, and a Medium slows it: lit at each of those it would be white from beginning to end)
  const fill = () => { if (gone) return; B = bodyOf(type, T.color, L); rest = Object.values(B.bone); tilt.add(B.root); for (const [r, b, x, y, z, k = 1] of L.glows || []) { const m = glow(T.color, r); m.position.set(x, y, z); m.userData.k = k; B.bone[b].add(m); glows.push(m); } };
  const air = [], breathe = ({ motes = L.motes, pool = L.pool, foam = L.foam } = {}) => { if (motes) { const m = motesOf(T, motes); m.position.y = -(T.hover || 0); air.push(m); } if (pool) air.push(poolOf(T, pool, foam)); for (const m of air) { m.scale.multiplyScalar(scale); root.add(m); } };
  const shine = () => { for (const [r, , x, y, z, k] of G.design.lights || []) { const m = glow(G.design.lightColor ?? 0xff1e2c, r); m.position.set(x, y, z); m.userData.k = k; G.root.add(m); m.scale.setScalar(1 / G.big); glows.push(m); } };
  const meet = (g) => { if (!g) return; G = g; g.root.scale.setScalar(g.big); if (g.design.glow === undefined) g.uniforms.uCol.value.set(T.color); breathe(g.design); shine(); tilt.add(g.root); B = { root: g.root, uniforms: g.uniforms, dispose: () => g.dispose() }; };
  P.glows = glows; let ready = null; if (her) { meet(takeGoddess(type)); if (!G) ready = loadGoddess(type, T.color).then(() => { if (!gone) meet(takeGoddess(type)); }, (e) => { console.warn(e); if (!gone) breathe(); return loadRyft(type, true).then(fill); }); } else breathe();
  if (her) { /* (see above) */ } else if (ryftReady(type)) fill(); else loadRyft(type).then(fill).catch((e) => console.error(e));
  return {
    root, P, ready, get body() { return B; }, // (ready: if it has yet to come, when it has)
    flash() { if (!great) flash = 1; else if (calm <= 0) { flash = 0.28; calm = 0.6; } },
    pose(f, dt) {
      const still = f.frozen > 0, k = still ? 0 : f.slowT > 0 ? 0.4 : 1, a = f.atk, dead = f.st === 'dead'; if (fresh) { fresh = false; lx = f.x; lz = f.z; }
      t += dt * k; calm -= dt; flash = Math.max(0, flash - dt * 9); const v = Math.hypot(f.x - lx, f.z - lz) / Math.max(dt, 1e-3); lx = f.x; lz = f.z; sp += (Math.min(v, 14) - sp) * Math.min(1, dt * 10); walk += dt * k * (3 + sp * 2.6);
      const W = f.st === 'wind' && a ? ease(f.t / a.wind) : 0, A = f.st === 'act' ? Math.min(1, f.t / 0.16) : f.st === 'rest' ? 1 - ease(f.t / 0.5) : 0; daz += ((f.st === 'dazed' ? 1 : 0) - daz) * Math.min(1, dt * 7); reel += ((f.st === 'reel' ? 1 : 0) - reel) * Math.min(1, dt * 14);
      if (f.shield || shell) { shell ||= shellOf(T, tilt); shellK += ((f.shield ? 1 : 0) - shellK) * Math.min(1, dt * 5); shell.material.uniforms.uK.value = shellK; shell.visible = shellK > 0.02; }
      if (!B) return; const U = B.uniforms; U.uFlash.value = flash * 0.55; U.uIce.value = (still ? 1 : f.slowT > 0 ? 0.35 : 0) * (great ? (still ? 0.3 : 0.25) : 1); U.uMark.value = f.mark > 0 ? 1 : 0; U.uHeat.value = W * 1.1 + daz * 0.6 + (f.phase || 0) * 0.14; U.uGone.value = dead ? Math.min(1, f.t / 1.1) : f.st === 'rise' ? Math.max(0, 1 - f.t / 0.7) : 0;
      for (const g of glows) g.material.uniforms.uK.value = (dead ? Math.max(0, 1 - f.t) : f.st === 'rise' ? Math.min(1, f.t) : 1) * g.userData.k * (1 + W * 0.9 + flash * 0.5);
      for (const m of air) m.material.uniforms.uK.value = dead ? Math.max(0, 1 - f.t) : f.st === 'rise' ? Math.min(1, f.t) : 1;
      const go = G && went(root, dt, G.big * scale); if (dead) { tilt.position.y += dt * 0.35; if (G) G.pose({ t, d: dt, v: 0, W: 0, A: 0, daz: 1, reel: 0, kind: '', id: '', st: 'dead', p: 0, ph: 0, shield: 0 }, go); return; }
      if (G) return G.pose({ t, d: dt * k, v: sp, W: f.st === 'wind' && a ? Math.min(1, f.t / a.wind) : 0, A, daz, reel, kind: f.st === 'chase' ? '' : a?.kind, id: f.st === 'chase' ? '' : a?.id, st: f.st, p: f.st === 'act' && a ? Math.min(1, f.t / (a.rush ? a.len / a.rush : a.dur || 0.32)) : f.st === 'rest' ? 1 : 0, ph: f.phase || 0, shield: shellK }, go);
      for (const b of rest) { b.position.copy(b.userData.rest); b.rotation.set(0, 0, 0); b.scale.set(1, 1, 1); } tilt.rotation.set(0, 0, 0); tilt.position.set(0, 0, 0);
      MOVES[type](B.bone, { t, d: dt * k, v: sp, walk, W, A, daz, reel, kind: f.st === 'chase' ? '' : a?.kind, id: f.st === 'chase' ? '' : a?.id, rush: f.st !== 'chase' && !!a?.rush, ph: f.phase || 0, idle: f.st === 'idle' || f.st === 'rise', tilt, breathe: Math.sin(t * 2.2), P });
    },
    dispose(keep = false) { gone = true; root.removeFromParent(); for (const g of glows) if (G && g.parent === G.root) g.removeFromParent(); if (!(keep && G && keepGoddess(type, G))) B?.dispose(); /* (keep: she is wanted again, goddess.js) */ shell?.material.dispose(); for (const g of glows) g.material.dispose(); for (const m of air) { m.material.dispose(); if (m.geometry !== disc) m.geometry.dispose(); } },
  };
}
