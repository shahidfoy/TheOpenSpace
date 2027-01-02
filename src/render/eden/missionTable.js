import * as THREE from 'three';
import { glowSprite, at } from './kit.js';
import { armour, decorMats, extrude, hoop, line, rosette, seg, turned } from './decor.js';
import { label } from '../worlds/area.js';
import { lean } from '../lean.js';
import { MISSIONS } from '../../data/missions.js';
import { locker } from '../../sim/locker.js';
import { arc } from '../mission/shards.js';
import { hull, join, paint, part } from '../mission/relic.js';

// THE MISSION TABLE, the middle of the bridge: the tear you are sent down to (mission/breach.js), held in an armoured cradle.
// Earth hangs over it with a beacon for every extraction mission, the stopped clock's broken ring stands round it, crystal
// has grown through the rim, and rubble that has forgotten to fall goes round. All of it has the colour picked for it in the
// locker (slot: holo). E at the table opens the mission board (ui/mission/missionBoard.js), the start menu's own.
const D2R = Math.PI / 180, R = 1.3, Y = 3.35; // the globe, and how high it hangs
const toned = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>';
const rnd = (s) => { const v = Math.sin(s * 127.1) * 43758.5; return v - Math.floor(v); };
// (three.js' sphere has longitude 0 of a map at +x, and runs west to -z: the same as here)
const onEarth = (m) => { const la = m.lat * D2R, lo = m.lon * D2R; return new THREE.Vector3(Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo)); };

// B: the room's batch, for all that stands still
export function buildMissionTable(A, ctx, B, x, z) {
  const S = A.scene, D = decorMats(), T = B.at(x, 0, z), few = lean(), col = new THREE.Color(), U = { uT: { value: 0 }, uC: { value: col } };
  const lit = D.amber.clone(); lit.userData = { lit: true }; // (its lines of light: the amber lamps' shader, its own colour)

  // ---- the cradle: blades of armour that lean out from a dark foot and close again over the rim, twelve talons for the hours
  T.add(D.dark, turned([[3.0, 0], [2.7, 0.3], [2.45, 0.62], [2.9, 0.98], [2.42, 1.02], [2.3, 0.9]], 56));
  T.add(D.gun, armour([[2.7, 0.03], [3.72, 0.03], [3.6, 0.2], [2.95, 0.42], [2.78, 0.68], [3.3, 1.02], [3.12, 1.12], [2.6, 1.04]], 12, { gap: 0.09, taper: (k) => 0.66 + 0.34 * Math.abs(k * 2 - 1) }));
  T.add(D.gold, hoop(3.22, 0.032, 96), 0, 1.1, 0).add(lit, hoop(2.5, 0.035, 96), 0, 1.06, 0).add(lit, hoop(2.84, 0.022, 96), 0, 0.5, 0);
  // (talons that hold it: up from the floor, over the rim and in, the four great ones at the quarters; x is away from the middle)
  const talon = (h, tip) => { const c = new THREE.Shape(); c.moveTo(4.02, 0); c.lineTo(3.5, 0); c.quadraticCurveTo(3.02, 0.42, 3.2, 0.94); c.quadraticCurveTo(3.22, h * 0.72, tip, h); c.quadraticCurveTo(3.5, h * 0.86, 3.56, 0.98); c.quadraticCurveTo(3.5, 0.5, 4.02, 0); return c; };
  const vein = (h, tip) => { const P = []; for (let k = 0; k <= 10; k++) { const q = k / 10; P.push(new THREE.Vector3(q < 0.45 ? 3.78 - Math.sin(q / 0.45 * Math.PI / 2) * 0.4 : 3.38 - ((q - 0.45) / 0.55) ** 2 * (3.38 - tip - 0.06), 0.14 + q * (h - 0.26), 0)); } return line(P, 0.016); };
  const great = [extrude(talon(2.0, 2.72), 0.26, 0.05, 14), vein(2.0, 2.72)], small = [extrude(talon(1.42, 2.95), 0.15, 0.035, 12), vein(1.42, 2.95)];
  for (let i = 0; i < 12; i++) {
    const big = i % 3 === 0, [body, v] = big ? great : small, F = T.at(0, 0, 0, (i / 12) * Math.PI * 2 + Math.PI / 4), w = big ? 0.135 : 0.08;
    F.add(big ? D.gun : D.dark, body); for (const q of [-w, w]) F.add(big ? lit : D.gold, v, 0, 0, q);
  }
  rosette(B, D.gold, x, z, 4.5, 6.4, 24);
  B.add(lit, new THREE.RingGeometry(4.28, 4.33, seg(96)), x, 0.012, z, { rx: -Math.PI / 2 });
  A.round(x, 0, z, 3.55, 1.05);

  // ---- the tear, lying in the cradle like water in a well
  const lay = (geo, mat, y) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); S.add(m); return m; };
  lay(new THREE.CircleGeometry(2.44, seg(64)).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xz / 2.44; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vP; uniform float uT; uniform vec3 uC;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){
        // (round the turn in step with itself: no seam where the angle starts again)
        float r = length(vP), a = atan(vP.y, vP.x) + 2.4 * log(r + 0.1) + uT * 0.3; vec2 d = vec2(cos(a), sin(a));
        float q = n(d * 2.6 + r * 3.0 - uT * 0.25) * 0.6 + n(d * 6.0 - r * 7.0 + uT * 0.4) * 0.4;
        vec3 c = mix(vec3(0.008, 0.006, 0.02), uC * 0.3 + vec3(0.03, 0.0, 0.07), smoothstep(0.36, 0.7, q) * (0.3 + 0.7 * r));
        c += uC * 1.5 * smoothstep(0.6, 0.82, q) * (0.25 + r) + uC * 1.3 * smoothstep(0.9, 1.0, r) + uC * 0.9 * smoothstep(0.22, 0.0, r);
        gl_FragColor = vec4(c, 1.0); ${toned} }`,
  }), 1.0);
  // light standing up out of it, as far as the globe
  const beam = lay(new THREE.CylinderGeometry(0.95, 2.1, 1.9, seg(40), 1, true), new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: U,
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vU; uniform float uT; uniform vec3 uC; void main(){ float l = floor(vU.x * 44.0), s = step(0.5, fract(vU.x * 44.0)) * step(0.5, fract(vU.y * 2.0 - uT * 0.3 + l * 0.37)); gl_FragColor = vec4(uC * (0.05 + 0.16 * s) * (1.0 - vU.y) * smoothstep(0.0, 0.06, vU.y), 1.0); }',
  }), 1.97);
  beam.renderOrder = 1;

  // ---- what stands and turns over it is drawn as the missions' own things are: inked, lit in steps, its marks burning
  const ink = paint(0xffffff); ink.uniforms.uC.value = new THREE.Color();
  // crystal through the rim, in three clumps, and smaller all the way round
  const cry = [];
  for (let i = 0; i < (few ? 22 : 40); i++) {
    const clump = i % 3, tight = i < (few ? 15 : 27), a = tight ? 0.62 + clump * 2.1 + (rnd(i) - 0.5) * 0.62 : rnd(i + 60) * 6.283, k = tight ? 0.5 + rnd(i + 9) * 0.85 : 0.2 + rnd(i + 9) * 0.25, w = 0.085 + k * 0.1;
    const g = hull([[w, 0, 0], [w * 0.3, 0, w], [-w * 0.8, 0, w * 0.6], [-w * 0.8, 0, -w * 0.6], [w * 0.3, 0, -w], [w * 0.8, k * 0.7, 0], [w * 0.2, k * 0.74, w * 0.75], [-w * 0.65, k * 0.66, w * 0.4], [-w * 0.65, k * 0.7, -w * 0.5], [w * 0.2, k * 0.66, -w * 0.8], [w * 0.1, k, 0]]);
    g.rotateY(i * 2.4).rotateX(0.15 + rnd(i + 30) * 0.6).rotateZ((rnd(i + 40) - 0.5) * 0.7).rotateY(a).translate(Math.sin(a) * 2.58, 0.96, Math.cos(a) * 2.58);
    cry.push(part(g, null, { glow: 1 }));
  }
  // (the tear's own crystal, as it comes up through the streets: dark at the root, lit along its edges, burning at the tip)
  const gem = new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: 'varying vec3 vV, vN, vP; void main(){ vN = normalMatrix * normal; vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
    fragmentShader: `varying vec3 vV, vN, vP; uniform float uT; uniform vec3 uC;
      void main(){ vec3 n = normalize(vN), v = normalize(vV); float f = 1.0 - abs(dot(n, v)), y = clamp((vP.y - 0.95) / 1.0, 0.0, 1.0); vec3 deep = uC * uC * 0.3 + vec3(0.05, 0.0, 0.09);
        vec3 c = mix(vec3(0.02, 0.012, 0.035) + deep * 0.25, deep, step(0.4, f)) + uC * smoothstep(0.15, 1.0, y) * (0.75 + 0.2 * sin(uT * 1.6 + vP.x * 2.0 + vP.z * 3.0));
        vec3 q = floor(reflect(-v, n) * 2.7) + 0.5; c += uC * 0.7 * pow(abs(sin(dot(q, vec3(7.1, 11.3, 5.7)))), 7.0) + uC * step(0.8, f) * 0.45;
        gl_FragColor = vec4(c, 1.0); ${toned} }`,
  });
  lay(join(cry), gem, 0);

  const G = new THREE.Group(); G.position.set(x, Y, z); S.add(G);
  // the stopped clock: twelve broken pieces of a ring, a line of light in each, and the hours on it
  const bits = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, out = ((i * 7) % 5) * 0.05, big = i % 3 === 0, l = big ? 0.46 : 0.24, w = big ? 0.07 : 0.035, zz = ((i % 3) - 1) * 0.06;
    bits.push(part(arc(2.18 + out, a + 0.05, a + 0.47, 0.1, 0.13, 6).translate(0, 0, zz), 0x14131f, { ink: 0.016 }), part(arc(2.075 + out, a + 0.09, a + 0.43, 0.014, 0.15, 6).translate(0, 0, zz), 0, { glow: 1.1 }));
    bits.push(part(hull([[0, l * 0.6, 0], [w, 0.02, 0], [-w, 0.02, 0], [0, 0, w * 0.7], [0, 0, -w * 0.7], [0, -l * 0.4, 0]]).translate(0, 2.56 + out, 0).rotateZ(a), 0, { glow: 1.3 }));
  }
  const clock = new THREE.Group(), ring = new THREE.Mesh(join(bits), ink); clock.add(ring); G.add(clock);
  // (its hands run from the globe out to the ring: one trembles where it stopped, the other goes backwards)
  const hand = (r1, w) => { const m = new THREE.Mesh(join([part(hull([[0, r1, 0], [w, R + 0.22, 0], [-w, R + 0.22, 0], [0, R + 0.22, 0.03], [0, R + 0.22, -0.03], [0, R + 0.1, 0]]), 0, { glow: 1.5 })]), ink); clock.add(m); return m; };
  const h1 = hand(1.98, 0.05), h2 = hand(1.8, 0.075);
  // a second, thin ring lying across it, graduated like an instrument
  const fine = [part(new THREE.TorusGeometry(1.72, 0.012, 4, 96), 0, { glow: 0.9 })];
  for (let i = 0; i < 60; i++) fine.push(part(new THREE.BoxGeometry(0.014, i % 5 ? 0.05 : 0.13, 0.014).translate(0, 1.72, 0).rotateZ(i / 60 * Math.PI * 2), 0, { glow: i % 5 ? 0.7 : 1.3 }));
  const dial = new THREE.Mesh(join(fine), ink); G.add(dial);

  // Earth by night, dark and solid, its cities and its edge in the table's light
  const E = new THREE.Group(), UE = { ...U, uMap: { value: null }, uOn: { value: 0 }, uDay: { value: null }, uLand: { value: 0 } }; G.add(E);
  new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}planets/earth_night.jpg`, (t) => { UE.uMap.value = t; UE.uOn.value = 1; }, undefined, () => {});
  new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}planets/earth_s.jpg`, (t) => { UE.uDay.value = t; UE.uLand.value = 1; }, undefined, () => {}); // (by night land and sea are as dark as each other: the day's picture says which is which)
  E.add(new THREE.Mesh(new THREE.SphereGeometry(R, seg(64), seg(40)), new THREE.ShaderMaterial({
    uniforms: UE,
    vertexShader: 'varying vec2 vU; varying vec3 vN, vV; void main(){ vU = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
    fragmentShader: `varying vec2 vU; varying vec3 vN, vV; uniform sampler2D uMap, uDay; uniform vec3 uC; uniform float uOn, uLand, uT;
      void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); vec2 g = abs(fract(vU * vec2(24.0, 12.0)) - 0.5), w = fwidth(vU * vec2(24.0, 12.0)); float line = max(smoothstep(0.5 - w.x * 1.4, 0.5, g.x), smoothstep(0.5 - w.y * 1.4, 0.5, g.y));
        vec3 m = texture2D(uMap, vU).rgb; float l = uOn * dot(m, vec3(0.34)), city = smoothstep(0.22, 0.75, l), sweep = pow(fract(vU.x - uT * 0.05), 14.0);
        vec3 d = texture2D(uDay, vU).rgb; float land = uLand * smoothstep(-0.01, 0.03, d.r - d.b * 0.72), rows = 0.75 + 0.25 * step(0.5, fract(vU.y * 150.0));
        vec3 c = vec3(0.006, 0.009, 0.02) + uC * (land * rows * 0.42 + line * 0.1 + sweep * 0.16) + mix(uC, vec3(1.0), 0.45) * city * 1.5 + uC * pow(f, 2.6) * 1.5;
        gl_FragColor = vec4(c, 1.0); ${toned} }`,
  })));
  // a beacon at every mission: one place, one beacon, taller for each more there is to do there
  const places = []; for (const m of MISSIONS) { const n = onEarth(m), p = places.find((q) => q.n.angleTo(n) < 0.02); if (p) { p.k++; p.live ||= m.status === 'live'; } else places.push({ n, k: 1, live: m.status === 'live' }); }
  const ringMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false }), up = new THREE.Vector3(0, 1, 0), spikes = [];
  for (const p of places) {
    const q = new THREE.Quaternion().setFromUnitVectors(up, p.n), h = p.live ? 0.3 + Math.min(4, p.k) * 0.07 : 0.1, w = p.live ? 0.03 : 0.018;
    spikes.push(part(hull([[0, h, 0], [w, h * 0.72, 0], [-w, h * 0.72, 0], [0, h * 0.72, w], [0, h * 0.72, -w], [0, 0, 0]]).applyQuaternion(q).translate(...p.n.clone().multiplyScalar(R).toArray()), 0, { glow: p.live ? 2 : 0.5 }));
    if (!p.live) continue;
    p.ring = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.075, 28).rotateX(-Math.PI / 2), ringMat.clone()); p.ring.quaternion.copy(q); p.ring.position.copy(p.n).multiplyScalar(R + 0.012); E.add(p.ring);
  }
  E.add(new THREE.Mesh(join(spikes), ink));

  // rubble in the air: slabs of street, a flat side and a torn one
  const N = few ? 12 : 26, slab = hull(Array.from({ length: 13 }, (_, i) => { const a = i * 2.4, r = 0.62 + rnd(i + 400) * 0.5; return i < 7 ? [Math.sin(a) * r, 0.3, Math.cos(a) * r] : [Math.sin(a) * r * 0.8, -0.2 - rnd(i + 420) * 0.6, Math.cos(a) * r * 0.75]; }));
  const rub = new THREE.InstancedMesh(slab, D.gun, N), o = new THREE.Object3D(); rub.frustumCulled = false; rub.castShadow = !few; S.add(rub);
  const fly = Array.from({ length: N }, (_, i) => ({ a: rnd(i + 5) * 6.283, r: 2.35 + rnd(i + 15) * 0.95, y: 1.75 + rnd(i + 25) * 2.9, s: 0.035 + rnd(i + 35) ** 2 * 0.15, w: 0.05 + rnd(i + 45) * 0.06 }));

  S.add(at(glowSprite(0xff8a3d, 5.5, 0.09), x, 1.6, z));
  const l = label('EXTRACTION MISSIONS', 'mission table · E', '#ff9a5c'); l.position.set(x, 7.0, z); l.scale.set(4.4, 1.1, 1); S.add(l);
  for (const [dx, dz] of [[0, 4.1], [-4.3, 0], [4.3, 0], [0, -4.2]]) A.interact.push({ pos: new THREE.Vector3(x + dx, 0, z + dz), r: 1.7, text: 'Mission table · extraction missions', act: 'missions' });
  let t = 0;
  ctx.ticks.push((dt) => {
    t += dt; U.uT.value = t; col.set(locker.look('holo')?.color || '#ff7a35'); ink.uniforms.uC.value.copy(col).multiplyScalar(1.25); lit.emissive.copy(col);
    G.position.y = Y + Math.sin(t * 0.5) * 0.05; E.rotation.y = -2.2 + Math.sin(t * 0.1) * 0.8;
    clock.rotation.y = Math.sin(t * 0.11) * 0.45; ring.rotation.z = -t * 0.04; h1.rotation.z = -2.15 + Math.sin(t * 9) * 0.02; h2.rotation.z = t * 0.5;
    dial.rotation.set(Math.PI / 2 + 0.38, Math.sin(t * 0.17) * 0.2, t * 0.09);
    for (const p of places) if (p.ring) { const k = (t * 0.6 + p.n.x) % 1, j = k < 0 ? k + 1 : k; p.ring.scale.setScalar(1 + j * 2.6); p.ring.material.opacity = 1 - j; p.ring.material.color.copy(col); }
    fly.forEach((b, i) => { const a = b.a + t * b.w; o.position.set(x + Math.sin(a) * b.r, b.y + Math.sin(t * 0.6 + b.a * 3) * 0.08, z + Math.cos(a) * b.r); o.rotation.set(t * b.w * 2 + b.a, t * b.w * 3, b.a * 2); o.scale.set(b.s * 1.3, b.s, b.s); o.updateMatrix(); rub.setMatrixAt(i, o.matrix); }); rub.instanceMatrix.needsUpdate = true;
  });
}
