import * as THREE from 'three';
import { mats, put, liveScreen, glowSprite, at as put3 } from './kit.js';
import { label } from '../worlds/area.js';
import { plantModel } from './props.js';
import { eden, MAX_PLOTS } from '../../sim/eden.js';
import { FLORA } from '../../data/flora.js';
import { DEST } from '../../data/destinations.js';
import { loadVeg, vegKit } from '../osm/vegetation.js';
import { Builder } from '../veg/foliage.js';
import { SLOT } from '../veg/atlas.js';
import { ivyClimb, ivyDrape } from '../veg/wallGrowth.js';
import { greatTree } from './sakura.js';
import { FALL, GardenWater, T, room as pondRoom } from './pond.js';
import { mergeParts } from './pets.js';
import { lean } from '../lean.js';
import { Batch, armour, bake, decorMats, extrude, hoop, line, readout, rosette, screenMat, seg, shieldShape, turned, workstation } from './decor.js';
import { BALCONY, BEDS, C, DECKS, GROVES, OBS, RIBS, RIVERS, VAULT, Y, at, columns, ground, level, offDeck, pathAt, pathness, polar, slopeAt, turn, wet, within, STAIRS } from './grounds.js';
import { LIFE, seeded, sunlit, treeOfLife } from './treeOfLife.js';
import { pearl, sanctuary } from './sanctuary.js';
import { landscape } from './waters.js';
import { Chaff, FOOT, Tread } from './tread.js';
import { buildBirds } from './birds.js';
import { buildStarLoom } from './starLoom.js';
import { bench } from './timber.js';
import { Wilds } from './wilds.js';

// THE GARDEN: Eden's sanctuary, a round world of its own under a dome of glass and stars. The Tree of Life stands on its
// rock in the middle (treeOfLife.js), four rivers run from under it (waters.js), and round them go the promenade, the
// terrace and the bridges (sanctuary.js; the plan of it all is in grounds.js). Here they are put together and lived in: the
// hydroponic beds where you plant what you bring back (E plants or harvests: ui/edenUi.js), the seed vault, the koi pond,
// the first sakura, the observatory with its own navigation table, the ship's flowers, birds and light; the Tree is a cherry, always in bloom, and its petals come down over all of it. What you do shows:
// each kind you harvest fills its place along the promenade, each world you visit has its tree on the terrace, and
// everything you find opens a light in the crown.

const rngOf = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; }, D2R = Math.PI / 180, V = (x, y, z) => new THREE.Vector3(x, y, z);

// falling petals and drifting fireflies: points moved in the vertex shader
function drifters(S, n, box, color, size, fall) {
  const geo = new THREE.BufferGeometry(), p = new Float32Array(n * 3), ph = new Float32Array(n), rnd = rngOf(n * 7 + 3);
  for (let i = 0; i < n; i++) { p.set([box[0] + rnd() * (box[3] - box[0]), box[1] + rnd() * (box[4] - box[1]), box[2] + rnd() * (box[5] - box[2])], i * 3); ph[i] = rnd() * 100; }
  geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); geo.setAttribute('aPh', new THREE.BufferAttribute(ph, 1));
  const U = { uTime: { value: 0 }, uCol: { value: new THREE.Color(color) }, uY0: { value: box[1] }, uYH: { value: box[4] - box[1] } };
  const mat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: fall ? THREE.NormalBlending : THREE.AdditiveBlending,
    vertexShader: `attribute float aPh; uniform float uTime, uY0, uYH; varying float vA;
      void main(){
        vec3 q = position;
        ${fall ? 'q.y = uY0 + mod(position.y - uY0 - uTime * (0.35 + fract(aPh) * 0.3), uYH); q.x += sin(uTime * 0.9 + aPh) * 0.6; q.z += cos(uTime * 0.7 + aPh) * 0.6;'
    : 'q += vec3(sin(uTime * 0.5 + aPh), sin(uTime * 0.7 + aPh * 1.3) * 0.4, cos(uTime * 0.4 + aPh)) * 0.8;'}
        vec4 mv = modelViewMatrix * vec4(q, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = ${size.toFixed(1)} * 300.0 / -mv.z;
        vA = ${fall ? 'uTime * (1.5 + fract(aPh * 3.1)) + aPh' : '0.5 + 0.5 * sin(uTime * 3.0 + aPh * 5.0)'};
      }`,
    fragmentShader: fall
      // (a petal tumbling as it falls: a notched oval turning and foreshortening, pale at the tip, a rose outline)
      ? `uniform vec3 uCol; varying float vA; void main(){
          vec2 d = gl_PointCoord - 0.5; float c = cos(vA), s = sin(vA); d = mat2(c, -s, s, c) * d; d.x /= max(0.25, abs(sin(vA * 0.7)));
          float r = d.x * d.x / 0.045 + (d.y + 0.05) * (d.y + 0.05) / 0.16; float notch = step(0.3, d.y) * step(abs(d.x), 0.05);
          if (r > 1.0 || notch > 0.5) discard;
          vec3 col = mix(uCol, vec3(1.0, 0.96, 0.98), smoothstep(-0.2, 0.35, d.y)); col = mix(col, vec3(0.75, 0.25, 0.48), smoothstep(0.72, 1.0, r));
          gl_FragColor = vec4(col, 0.95); }`
      : `uniform vec3 uCol; varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; float r = dot(d,d); if (r > 0.25) discard; gl_FragColor = vec4(uCol * (1.0 - r * 4.0) * vA, 1.0); }`,
  });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; S.add(pts);
  return U;
}

// small wings: birds that wheel round the crown, butterflies over the flowers. where: [x, y, z, how far round it goes, speed, size, colour]
function flyers(S, list, bird) {
  const g = new THREE.InstancedBufferGeometry(), w = bird ? [[0, 0, 0.22], [0, 0, -0.3], [0.62, 0, -0.06], [0.34, 0, 0.14]] : [[0, 0, 0.12], [0, 0, -0.16], [0.3, 0, -0.2], [0.34, 0, 0.2]], P = []; if (bird) { const N = [0, 0.3], SH = [0.08, 0.17], WR = [0.36, 0.2], TP = [0.82, -0.14], IN = [0.36, 0.0], RT = [0.07, -0.08], FK = [0.1, -0.5], TM = [0, -0.34]; for (const s of [-1, 1]) for (const [q, h] of [[N, 0.02], [SH, 0], [TM, 0.02], [SH, 0], [RT, 0], [TM, 0.02], [SH, 0], [WR, 0], [IN, 0], [SH, 0], [IN, 0], [RT, 0], [WR, 0], [TP, 0], [IN, 0], [RT, 0], [FK, 0], [TM, 0.02]]) P.push(q[0] * s, h, q[1]); } else for (const s of [-1, 1]) for (const i of [0, 1, 2, 0, 2, 3]) P.push(w[i][0] * s, 0, w[i][2]);
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((q) => q.slice(0, 4))), 4)); g.setAttribute('aDo', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((q, i) => [q[4], q[5], i * 2.399])), 3)); const c = new THREE.Color(); g.setAttribute('aCo', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((q) => c.set(q[6]).toArray())), 3)); g.instanceCount = list.length;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uT: T },
    vertexShader: `attribute vec4 aAt; attribute vec3 aDo, aCo; uniform float uT; varying vec3 vC; varying float vL;
      vec3 way(float t){ return ${bird ? 'vec3(cos(t) * aAt.w, sin(t * 0.7 + aDo.z) * 1.6, sin(t) * aAt.w)' : 'vec3(cos(t) + 0.5 * sin(t * 2.3 + aDo.z), 0.35 * sin(t * 3.1 + aDo.z), sin(t * 1.3) + 0.4 * cos(t * 2.9)) * aAt.w'}; }
      void main(){ float t = uT * aDo.x + aDo.z; vec3 a = way(t), f = normalize(way(t + 0.03) - a), r = normalize(cross(vec3(0.0, 1.0, 0.0), f)), u = cross(f, r);
        float beat = ${bird ? 'sin(uT * 9.0 + aDo.z * 3.0) * (0.35 + 0.65 * smoothstep(-0.2, 0.5, sin(uT * 0.5 + aDo.z * 5.0)))' : 'sin(uT * 17.0 + aDo.z * 3.0)'}; vec3 p = position * aDo.y; float lift = abs(p.x) * beat * ${bird ? '0.75' : '1.5'};
        vec3 w = aAt.xyz + a + r * p.x + u * lift + f * p.z; vC = aCo * (0.75 + 0.25 * beat); vL = abs(position.x); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
    fragmentShader: 'varying vec3 vC; varying float vL; void main(){ gl_FragColor = vec4(mix(vC, vC * vec3(0.4, 0.42, 0.5), smoothstep(0.22, 0.6, vL)), 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }' }));
  m.frustumCulled = false; S.add(m); return m;
}
// sunlight standing in the air where it comes down between the boughs
function shafts(S, list) {
  const d = LIFE.uSun.value, q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d), mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT: T },
    vertexShader: 'varying vec3 vN, vV; varying vec2 vU; varying float vD; void main(){ vU = uv; vN = normalMatrix * normal; vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz; vD = -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform float uT; varying vec3 vN, vV; varying vec2 vU; varying float vD; void main(){ float f = abs(dot(normalize(vN), normalize(vV))); float s = 0.7 + 0.3 * sin(vU.x * 25.0 + uT * 0.15) * sin(vU.x * 11.0 - uT * 0.1); gl_FragColor = vec4(vec3(1.0, 0.86, 0.6) * f * f * s * smoothstep(0.0, 0.35, vU.y) * smoothstep(1.0, 0.8, vU.y) * smoothstep(2.0, 9.0, vD) * 0.055, 1.0); }' });
  for (const [r, a, y, w, l] of list) { const [x, z] = at(r, a), m = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.7, w, l, 20, 1, true), mat); m.quaternion.copy(q); m.position.set(x, y, z).addScaledVector(d, l / 2); m.renderOrder = 7; S.add(m); }
}
// the ship's own banner: a fox's face made of leaves
function banner() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 704; const g = c.getContext('2d'); g.fillStyle = '#16214a'; g.fillRect(0, 0, 256, 704); const sh = g.createLinearGradient(0, 0, 256, 0); sh.addColorStop(0, 'rgba(255,255,255,0.06)'); sh.addColorStop(0.5, 'rgba(0,0,0,0.12)'); sh.addColorStop(1, 'rgba(255,255,255,0.05)'); g.fillStyle = sh; g.fillRect(0, 0, 256, 704);
  g.strokeStyle = '#e3bd77'; g.lineWidth = 5; g.strokeRect(14, 14, 228, 676); g.lineWidth = 1.5; g.strokeRect(23, 23, 210, 658); g.fillStyle = '#f0d49a'; g.textAlign = 'center'; g.font = '600 58px "Chakra Petch", serif'; g.fillText('EDEN', 128, 110);
  const leaf = (x, y, a, l, w, col) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = col; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(w, -l * 0.45, 0, -l); g.quadraticCurveTo(-w, -l * 0.45, 0, 0); g.fill(); g.strokeStyle = 'rgba(22,33,74,0.7)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -4); g.lineTo(0, -l * 0.86); g.stroke(); g.restore(); };
  for (const s of [-1, 1]) { leaf(128 + s * 26, 318, s * 0.2, 140, 46, '#f0d49a'); leaf(128 + s * 27, 316, s * 0.2, 96, 24, '#8a6a34'); leaf(128 + s * 40, 372, s * 1.15, 82, 30, '#cfa65a'); leaf(128 + s * 34, 392, s * 1.6, 66, 24, '#a98342'); } g.fillStyle = '#f0d49a'; g.beginPath(); g.moveTo(74, 322); g.quadraticCurveTo(128, 300, 182, 322); g.quadraticCurveTo(170, 372, 136, 420); g.quadraticCurveTo(128, 428, 120, 420); g.quadraticCurveTo(86, 372, 74, 322); g.fill();
  g.fillStyle = '#fff6e0'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(128 + s * 50, 330); g.quadraticCurveTo(128 + s * 40, 372, 128 + s * 6, 414); g.quadraticCurveTo(128 + s * 12, 372, 128 + s * 50, 330); g.fill(); } g.fillStyle = '#16214a'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(128 + s * 16, 358); g.quadraticCurveTo(128 + s * 26, 344, 128 + s * 38, 346); g.quadraticCurveTo(128 + s * 29, 358, 128 + s * 16, 358); g.fill(); } g.beginPath(); g.ellipse(128, 418, 6, 4.5, 0, 0, 7); g.fill();
  g.strokeStyle = '#e3bd77'; g.lineWidth = 3; for (let i = 0; i < 4; i++) { g.beginPath(); for (let x = 50; x <= 206; x += 4) g.lineTo(x, 510 + i * 18 + Math.sin(x * 0.06 + i) * 6); g.stroke(); } g.font = '500 19px "Share Tech Mono", monospace'; g.fillStyle = '#e3bd77'; g.fillText('A GARDEN', 128, 622); g.fillText('AMONG THE STARS', 128, 648);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// the petals that have come down: scattered over whatever they fell on, thicker in the lee of things, and on the lagoon
// going slowly round the rock with the water
function fallen(S, spots) {
  const s = new THREE.Shape(); s.moveTo(0, -0.05); s.bezierCurveTo(0.05, -0.03, 0.05, 0.035, 0.014, 0.05); s.lineTo(0, 0.036); s.lineTo(-0.014, 0.05); s.bezierCurveTo(-0.05, 0.035, -0.05, -0.03, 0, -0.05); const g = new THREE.ShapeGeometry(s, 3).rotateX(-Math.PI / 2), mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, emissive: 0xff9cc4, emissiveIntensity: 0.08 });
  mat.onBeforeCompile = (q) => { q.uniforms.uT = T; q.vertexShader = 'uniform float uT; attribute float aFloat;\n' + q.vertexShader.replace('#include <project_vertex>', `vec4 pw = instanceMatrix * vec4(transformed, 1.0); if (aFloat > 0.0) { float a = uT * aFloat; vec2 c = vec2(${C[0].toFixed(1)}, ${C[1].toFixed(1)}), d = pw.xz - c; pw.xz = c + mat2(cos(a), sin(a), -sin(a), cos(a)) * d; pw.y += sin(uT * 1.3 + d.x * 2.0) * 0.012; } vec4 mvPosition = modelViewMatrix * pw; gl_Position = projectionMatrix * mvPosition;`); };
  const m = new THREE.InstancedMesh(g, mat, spots.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), R = rngOf(515), c = new THREE.Color(); spots.forEach(([x, y, z], i) => { const k = 0.8 + R() * 0.9; m.setMatrixAt(i, M.compose(V(x, y + 0.012 + R() * 0.01, z), Q.setFromEuler(E.set((R() - 0.5) * 0.35, R() * 6.28, (R() - 0.5) * 0.35)), V(k, k, k))); m.setColorAt(i, c.setHSL(0.93 + R() * 0.03, 0.75, 0.72 + R() * 0.16)); });
  g.setAttribute('aFloat', new THREE.InstancedBufferAttribute(new Float32Array(spots.map((q) => q[3] || 0)), 1)); m.receiveShadow = true; m.name = 'fallen-petals'; m.frustumCulled = false; S.add(m); return m;
}

export function buildGarden(A, view, ctx) {
  const K = mats(), S = A.scene, D = decorMats(), M = pearl(view.app.env), B = new Batch(), small = lean(), R2 = rngOf(4242);
  for (const b of columns()) { const [x0, y0, z0, x1, y1, z1] = b; A.collider(x0, y0, z0, x1 - x0, y1 - y0, z1 - z0); Object.assign(A.boxes[A.boxes.length - 1], { slope: b.slope, rail: b.rail, smooth: b[4] > 30 }); }
  A.slope = slopeAt; A.within = within;
  sanctuary(A, view, S, LIFE.uSun); const land = landscape(S, T, LIFE.uSun), tree = treeOfLife(S);
  const sign = (t, sub, col, x, y, z, w) => { const l = label(t, sub, col); l.position.set(x, y, z); l.scale.set(w, w / 4, 1); S.add(l); return l; };
  sign('THE GARDEN', 'a garden among the stars', '#c8ffd4', -22.2, 5.9, 0, 3.4); sign('QUARTERS', 'your rooms', '#ffb8e6', -36, 5.45, 16.9, 2.6);

  // ---- the water you wade in: the lagoon and the rivers, and the koi pond with its lanterns and little fall
  const W = new GardenWater(A, S, mergeParts), run = { y: Y.water, bed: Y.bed, R: { push: (x, z, k) => land.wade(x, z, k) } }, tread = new Tread(), chaff = new Chaff(S); let stride = 0;
  W.wild = (x, z) => { const q = wet(x, z); if (q.d < 0.12) return null; const low = q.river >= 0 && q.r > 19.9; run.y = low ? Y.low : Y.water; run.bed = level(x, z, q); return run.bed > run.y ? null : run; };
  W.koiPond(ctx); W.wildKoi((x, z) => land.wade(x, z)); view.water = W;

  // ---- the tree, from its foot and from the deck
  for (const [r, a, y] of [[6.0, 100, Y.crown], [5.9, 15, Y.crown], [5.9, 240, Y.crown], [5.6, 14, Y.deck], [5.6, 262, Y.deck]]) { const [x, z] = at(r, a); A.interact.push({ pos: V(x, y, z), r: 2.1, text: 'The Tree of Life · grown from the First Seed', act: 'tree' }); }
  { const [x, z] = at(21.6, 14); A.interact.push({ pos: V(x, 0, z), r: 2.0, text: 'The four rivers · Pishon, Gihon, Tigris, Euphrates', act: 'note', arg: 'One spring under the Tree feeds four rivers, and the rivers feed the ship: every drop comes back here clean.' }); }

  // ---- the first sakura, which stood alone here for twenty years, now in a grove of its own by the south wall
  const [gx, gz] = at(GROVES[0].r, GROVES[0].a), sak = greatTree(S, gx, gz); sak.group.scale.setScalar(0.62); sak.group.position.y = Y.floor + 0.35;
  const petals = drifters(S, small ? 260 : 700, [gx - 6, Y.floor + 0.1, gz - 6, gx + 6, 3.2, gz + 6], 0xffb8de, 0.12, true), fall = drifters(S, small ? 420 : 1500, [C[0] - 25, Y.floor + 0.2, C[1] - 25, C[0] + 25, 19, C[1] + 25], 0xffb3d2, 0.15, true);
  const flies = drifters(S, small ? 90 : 240, [C[0] - 24, Y.floor + 0.4, C[1] - 24, C[0] + 24, 9, C[1] + 24], 0xd8ff8a, 0.055, false), spores = drifters(S, small ? 50 : 130, [C[0] - 8, Y.crown, C[1] - 8, C[0] + 8, 14, C[1] + 8], 0x7fe8ff, 0.05, false);
  { const [x, z] = at(17.4, 158); A.interact.push({ pos: V(x, Y.floor, z), r: 1.8, text: 'The first sakura', act: 'note', arg: 'Planted the week Eden launched. Its petals are never swept up: the rivers take them.' }); }

  // ---- hydroponic towers in three bays of the promenade: tiers of seedlings under grow lights
  loadVeg();
  const towers = []; for (const a of [37, 127, 307.5]) for (const s of a === 307.5 ? [-1.8, 1.8] : [-4.4, 0, 4.4]) { const q = at(31.1, a + s); towers.push([...q, a + s]); }
  const post = extrude(shieldShape(1.15, 5.2), 0.34, 0.06), shelf = new THREE.BoxGeometry(1.2, 0.05, 0.42), mm = new THREE.Matrix4(), rnd = rngOf(77);
  const seedling = vegKit()?.flowering, sprout = new THREE.InstancedMesh(seedling ? seedling.geo : new THREE.IcosahedronGeometry(0.16, 0), seedling ? sunlit() : new THREE.MeshStandardMaterial({ color: 0x3f9a4a, roughness: 0.7 }), towers.length * 20); let si = 0;
  for (const [x, z, a] of towers) {
    const ry = -a * D2R - Math.PI / 2, b = B.at(x, 0, z, ry); b.add(M.shell, post, 0, 2.6, 0).add(M.gold, line(shieldShape(0.86, 4.7).getSpacedPoints(40).slice(0, -1).map((p) => V(p.x, p.y, 0.19)), 0.014, true), 0, 2.6, 0); A.collider(x - 0.5, 0, z - 0.5, 1, 4.6, 1);
    for (let t = 0; t < 5; t++) { const y = 0.62 + t * 0.86; b.add(M.shell, shelf, 0, y, 0.34).add(K.pink, new THREE.BoxGeometry(1.0, 0.025, 0.05), 0, y + 0.72, 0.42).add(K.soil, new THREE.BoxGeometry(1.08, 0.02, 0.34), 0, y + 0.035, 0.34); for (let k = 0; k < 4; k++) { const sc = 0.3 + rnd() * 0.16, u = -0.42 + k * 0.28; sprout.setMatrixAt(si++, mm.makeScale(sc, sc, sc).setPosition(x + Math.cos(ry) * u + Math.sin(ry) * 0.36, y + 0.03, z - Math.sin(ry) * u + Math.cos(ry) * 0.36)); } }
  }
  S.add(sprout);

  // ---- the hydroponic beds (MAX_PLOTS of them; those beyond the open count stay locked until upgraded)
  const plots = [], basin = new THREE.Shape(); { const w = 1.95, d = 0.95, c = 0.35; basin.moveTo(-w + c, -d); basin.lineTo(w - c, -d); basin.quadraticCurveTo(w, -d, w, -d + c); basin.lineTo(w, d - c); basin.quadraticCurveTo(w, d, w - c, d); basin.lineTo(-w + c, d); basin.quadraticCurveTo(-w, d, -w, d - c); basin.lineTo(-w, -d + c); basin.quadraticCurveTo(-w, -d, -w + c, -d); }
  const tub = extrude(basin, 0.72, 0.07), rimL = line(basin.getSpacedPoints(60).slice(0, -1).map((p) => V(p.x, 0.74, p.y)), 0.035, true), soilG = new THREE.ShapeGeometry(basin, 10);
  for (let i = 0; i < MAX_PLOTS; i++) {
    const { a, r } = BEDS[i], [x, z] = at(r, a), ry = -a * D2R - Math.PI / 2, b = B.at(x, 0, z, ry), inn = V(-Math.cos(a * D2R), 0, -Math.sin(a * D2R)), tan = V(Math.cos(ry), 0, -Math.sin(ry));
    b.add(M.shell, tub, 0, 0.36, 0, { rx: -Math.PI / 2 }).add(M.gold, rimL).add(K.soil, soilG, 0, 0.73, 0, { rx: -Math.PI / 2, s: 0.95 });
    for (let k = -2; k < 2; k++) { const cx = x + tan.x * (k + 0.5) * 0.96, cz = z + tan.z * (k + 0.5) * 0.96; A.collider(cx - 0.85, 0, cz - 0.85, 1.7, 0.75, 1.7); }
    const edge = new THREE.MeshStandardMaterial({ color: 0x05080c, emissive: 0x58e4ff, emissiveIntensity: 1.2 }), lamp = new THREE.MeshStandardMaterial({ color: 0x05080c, emissive: 0xff80d0, emissiveIntensity: 1.4 });
    put(S, new THREE.BoxGeometry(3.1, 0.05, 0.03), edge, x + inn.x * 0.965, 0.5, z + inn.z * 0.965, { ry, shadow: false });
    // (the grow light over it, on an arm that bends out of the wall like a stem)
    for (const s of [-1, 1]) b.add(M.gold, line([V(s * 1.55, 0.6, -0.95), V(s * 1.72, 1.9, -1.0), V(s * 1.6, 2.95, -0.7), V(s * 1.3, 3.2, -0.1)], 0.035)); b.add(M.shell, extrude(shieldShape(0.42, 3.4), 0.09, 0.03), 0, 3.24, -0.1, { rx: Math.PI / 2, rz: Math.PI / 2 });
    put(S, new THREE.BoxGeometry(2.7, 0.03, 0.2), lamp, x - inn.x * 0.1, 3.18, z - inn.z * 0.1, { ry, shadow: false });
    const tag = liveScreen(512, 160, () => {}), tagMesh = put(S, new THREE.PlaneGeometry(2.0, 0.62), new THREE.MeshBasicMaterial({ map: tag.tex, transparent: true, toneMapped: false, depthWrite: false }), x - inn.x * 0.85, 2.45, z - inn.z * 0.85, { ry, shadow: false });
    const holder = new THREE.Group(); holder.position.set(x, 0.75, z); holder.rotation.y = ry; S.add(holder);
    plots.push({ i, x, z, edge, lamp, tag, tagMesh, holder, sp: null, key: '' });
    A.interact.push({ pos: V(x + inn.x * 1.9, 0, z + inn.z * 1.9), r: 1.8, text: () => plotText(i), act: 'plot', arg: i });
  }
  for (const a of [329.5, 93.2]) { const [x, z] = at(29.4, a); sign('HYDROPONIC BEDS', 'plant seeds from your expeditions', '#9dffb0', x, 4.3, z, 3.6); }

  // ---- the seed vault by the entrance: six lit phials under glass
  { const { a, r } = VAULT, [x, z] = at(r, a), ry = -a * D2R - Math.PI / 2, b = B.at(x, 0, z, ry), hues = ['#8dff9e', '#ff9ed0', '#ffc46a', '#8fdcff', '#ff8a5a', '#b98bff'];
    b.add(M.shell, turned([[0.95, 0], [0.8, 0.12], [0.55, 0.4], [0.6, 0.75], [1.0, 1.02], [0.98, 1.1], [0, 1.1]], 48)).add(M.gold, hoop(0.99, 0.022, 64), 0, 1.09, 0).add(M.gold, hoop(0.57, 0.02, 48), 0, 0.42, 0).add(D.clear, new THREE.SphereGeometry(0.86, 32, 14, 0, 6.2832, 0, Math.PI / 2), 0, 1.1, 0);
    hues.forEach((h, i) => { const t = (i / 6) * 6.283; b.add(D.gun, turned([[0.13, 0], [0.1, 0.05], [0.07, 0.08]], 12), Math.cos(t) * 0.52, 1.1, Math.sin(t) * 0.52).add(D.clear, new THREE.CylinderGeometry(0.07, 0.07, 0.34, 10), Math.cos(t) * 0.52, 1.34, Math.sin(t) * 0.52).add(D.liquid, new THREE.SphereGeometry(0.05, 10, 8), Math.cos(t) * 0.52, 1.3, Math.sin(t) * 0.52, { sy: 1.4, color: h }); });
    A.collider(x - 0.75, 0, z - 0.75, 1.5, 1.6, 1.5); const [ix, iz] = at(r - 1.7, a); A.interact.push({ pos: V(ix, 0, iz), r: 1.7, text: 'Seed vault · your seeds', act: 'seeds' }); sign('SEED VAULT', '', '#9dffb0', x, 2.55, z, 2); }

  // ---- the ship's own flowers: one bay of the promenade for each kind, filling as you harvest it
  const kinds = Object.keys(FLORA), PLACES_ = [149.5, 172, 194.5, 217, 239.5, 262], shows = kinds.slice(0, 6).map((sp, i) => {
    const a = PLACES_[i], [x, z] = at(30.7, a), ry = -a * D2R - Math.PI / 2, b = B.at(x, 0, z, ry), F = FLORA[sp];
    b.add(M.shell, tub, 0, 0.12, 0, { rx: -Math.PI / 2, sx: 1.35, sy: 0.72, sz: 0.62 }).add(M.gold, rimL, 0, -0.2, 0, { sx: 1.35, sz: 0.72 }).add(K.soil, soilG, 0, 0.36, 0, { rx: -Math.PI / 2, sx: 1.28, sy: 0.68 }); A.collider(x - 1.1, 0, z - 1.1, 2.2, 0.45, 2.2);
    const G = new THREE.Group(); G.position.set(x, 0.37, z); G.rotation.y = ry; S.add(G); const [ix, iz] = at(28.9, a), n = () => eden.s.grown?.[sp] || 0;
    A.interact.push({ pos: V(ix, 0, iz), r: 1.9, text: () => (n() ? F.name + ' · ' + n() + ' harvested' : 'An empty bay · waiting for its first ' + F.name), act: 'note', arg: F.name + ': every one you harvest in the beds, up to seven, leaves a plant growing here.' });
    return { sp, G, n, was: -1 };
  });
  const syncShows = () => { for (const q of shows) { const n = Math.min(7, q.n()); if (n === q.was) continue; q.was = n; q.G.traverse((o) => o.geometry?.dispose()); q.G.clear(); const F = FLORA[q.sp], all = new THREE.Group(); for (let j = 0; j < n; j++) { const m = plantModel(F.look, F.color, j * 5 + 2); m.position.set([0, -1.1, 1.1, -2.0, 2.0, -0.55, 0.6][j], 0, [-0.15, 0.1, 0.12, -0.1, -0.12, 0.4, 0.42][j]); m.rotation.y = j * 2.4; m.scale.setScalar(1.5 - j * 0.07); all.add(m); } if (n) q.G.add(bake(all)); } };
  syncShows();

  // ---- the observatory: a second navigation table, out over the water, with the crown on one side and the stars on the other
  const [ox, oz] = OBS.at, nav = V(ox, 0, oz), nt = B.at(ox, 0, oz);
  nt.add(M.shell, turned([[1.75, 0], [1.6, 0.1], [1.05, 0.4], [1.1, 0.62], [1.95, 0.92], [1.98, 0.99], [1.8, 1.02], [0, 1.02]], 64)).add(D.gun, armour([[1.7, 0.05], [2.2, 0.03], [2.1, 0.16], [1.62, 0.42], [1.68, 0.7], [2.06, 0.95], [1.96, 0.99]], 8, { gap: 0.3, taper: (k) => 0.5 + 0.5 * Math.abs(k * 2 - 1) })).add(M.gold, hoop(1.96, 0.026, 96), 0, 1.0, 0).add(M.cyan, hoop(1.62, 0.022, 96), 0, 1.03, 0).add(M.gold, hoop(0.8, 0.016, 64), 0, 1.03, 0);
  rosette(nt, M.gold, 0, 0, 0.85, 1.55, 12, 1.03); rosette(nt, M.gold, 0, 0, 2.5, 3.6, 16, 0.02);
  A.collider(ox - 1.75, 0, oz - 0.9, 3.5, 1.02, 1.8); A.collider(ox - 0.9, 0, oz - 1.75, 1.8, 1.02, 3.5);
  for (const t of [35, 145, 215, 325]) A.interact.push({ pos: V(ox + Math.cos(t * D2R) * 2.7, 0, oz + Math.sin(t * D2R) * 2.7), r: 1.5, text: 'Observatory · choose a destination', act: 'nav' });
  const WS = { body: M.shell, top: D.gun, trim: M.gold, glow: M.cyan }; [[228, 0, '#8fe4ff', 'LONG RANGE'], [262, 1, '#ffd9a0', 'CANOPY'], [196, 2, '#9dffb0', 'RIVERS']].forEach(([t, i, c, n]) => { const x = ox + Math.cos(t * D2R) * 3.55, z = oz + Math.sin(t * D2R) * 3.55; workstation(B.at(x, 0, z, -t * D2R - Math.PI / 2 + Math.PI), screenMat(readout(i + 11, c, n)), { ...WS, w: 0.85 }); A.collider(x - 0.5, 0, z - 0.5, 1, 0.95, 1); });
  const obs = sign('OBSERVATORY', 'navigation · E', '#8fe4ff', ox, 4.9, oz, 2.8); S.add(put3(glowSprite(0x58e4ff, 4.5, 0.12), ox, 1.4, oz));

  // ---- seats: curved benches at the overlook, along the promenade, on the terrace and by the water
  for (const [r, a, y] of [[26.0, 40, 0], [26.0, 120, 0], [26.2, 330, 0], [28.9, 20, Y.terrace], [28.9, 100, Y.terrace], [28.9, 300, Y.terrace], [28.9, 200, Y.terrace], [19.9, 350, Y.floor + 0.02], [16.2, 296, Y.floor + 0.02], [20.2, 112, Y.floor + 0.02]]) { const [x, z] = at(r, a); bench(A, B, ctx, { x, y, z, ry: -a * D2R - Math.PI / 2 }); }

  // ---- a lit arch in every bay of the promenade that has no door in it
  { const arc = (w, h) => { const P = [V(-w, 0.25, 0)]; for (let i = 0; i <= 24; i++) { const t = Math.PI * (1 - i / 24); P.push(V(Math.cos(t) * w, h - w * 0.75 + Math.sin(t) * w * 0.75, 0)); } P.push(V(w, 0.25, 0)); return P; }, warm = line(arc(4.3, 5.35), 0.035), gilt = line(arc(4.5, 5.55), 0.05);
    for (const r of RIBS) { const a = r + 11.25; if ([14.5, 59.5, 62].some((q) => Math.abs(turn(a, q)) < 7)) continue; const [x, z] = at(31.0, a), b = B.at(x, 0, z, -a * D2R - Math.PI / 2); b.add(M.warm, warm, 0, 0, 0.0).add(M.gold, gilt, 0, 0, -0.06); } }

  // ---- banners from the terrace's edge
  const bm = new THREE.MeshStandardMaterial({ map: banner(), roughness: 0.85, side: THREE.DoubleSide }); bm.onBeforeCompile = (s) => { s.uniforms.uT = T; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\n { float k = 1.0 - uv.y; transformed.z += sin(uT * 1.1 + position.y * 1.6 + position.x) * 0.07 * k; }'); };
  const cloth = new THREE.PlaneGeometry(0.98, 2.6, 6, 12); for (const a of [-3.6, 32.2, 183.25, 205.75, 340.75, 93.25]) { const [x, z] = at(27.0, a), m = new THREE.Mesh(cloth, bm); m.position.set(x, 4.3, z); m.rotation.y = -a * D2R - Math.PI / 2; m.castShadow = !small; S.add(m); B.at(x, 5.62, z, m.rotation.y).add(M.gold, new THREE.CylinderGeometry(0.03, 0.03, 1.16, 8), 0, 0, 0, { rz: Math.PI / 2 }); }

  // ---- what grows here: painted trees first, then drifts of one flower each, then ferns and great leaves in the shade, reeds
  // by the water, and meadow grass over all the rest (wilds.js)
  const wild = new Wilds(S, 'garden'), busy = (ctx.seats || []).filter((q) => q.y < -3).map((q) => [q.x, q.z, 1.5]), free = (x, z, k) => busy.every(([a, b, q]) => Math.hypot(x - a, z - b) > q + k), tall = { cloud: 6, lime: 5, teal: 7, amber: 4.6, rose: 5, bloomtree: 5.4, willow: 6.4, treefern: 3.6 }, tree_ = (k, x, y, z, h) => wild.add(k, x, y, z, h / tall[k]);
  { const KEEP = { grass: 0.28, reeds: 0.5, fern: 0.75, great: 0.95, bush: 0.7, mophead: 0.6 }, add = wild.add.bind(wild); wild.add = (k, x, y, z, ...q) => { if (y > -4.5 && y < -3 && !offDeck(x, z, KEEP[k] ?? 0.4)) return; add(k, x, y, z, ...q); }; } // (nothing grows up through a bridge)
  const HU = ['rose', 'blue', 'white', 'violet', 'gold', 'coral', 'sky'], FL = ['star', 'daisy', 'mophead', 'spire', 'bell', 'star', 'daisy'];
  // (the terrace: bushes and flowers against the glass, small trees standing up out of them)
  for (let a = 0, i = 0; a < 360; a += small ? 3.4 : 2.1, i++) { const [x, z] = at(31.1 + R2() * 0.3, a + R2()), q = R2(), run = Math.floor(a / 11.25); wild.add(q < 0.42 ? 'bush' : q < 0.7 ? 'mophead' : q < 0.85 ? 'fern' : 'grass', x, Y.terrace + 0.3, z, 0.75 + R2() * 0.4, HU[run % 7]); }
  RIBS.forEach((r, k) => { const [x, z] = at(31.0, r + 5.6); tree_(['amber', 'lime', 'rose', 'treefern'][k % 4], x, Y.terrace + 0.28, z, [3.4, 3.6, 3.6, 3.0][k % 4] + R2() * 0.6); });
  for (const g of GROVES.slice(1)) if (g.w > 1) { const [x, z] = at(g.r, g.a); tree_(['amber', 'cloud', 'rose', 'willow', 'bloomtree'][Math.round(g.a) % 5], x, Y.floor + 0.36, z, 3.6 + g.w); busy.push([x, z, 1.3]); }
  busy.push([gx, gz, 2.6]);
  const clear = (x, z, k) => { const [r] = polar(x, z); return r > 10.6 && r < 23.8 && wet(x, z).d < -k && pathness(x, z) < 0.05 && ground(x, z) < -3.4 && pondRoom(x, z) < -0.18 && Math.hypot(x - FALL[0], z - FALL[1] - 1.45) > 2.6; }, F0 = Y.floor - 0.02;
  // (no tree over a stair or its landing, nor between the path and the koi pond's falls)
  const byStair = (r, a) => r > 18.2 && STAIRS.some((s) => s.land && Math.abs(turn(a, (s.land + s.foot) / 2)) < (s.foot - s.land) / 2 + 4);
  const wood = ['cloud', 'rose', 'treefern', 'lime', 'amber', 'cloud', 'teal', 'bloomtree', 'treefern', 'rose'];
  for (let k = 0, n = 0; k < 1400 && n < (small ? 14 : 26); k++) { const [x, z] = at(12.4 + R2() * 11, R2() * 360), [r, a] = polar(x, z); if (!clear(x, z, 0.6) || !free(x, z, 1.9) || (r > 20 && Math.abs(turn(a, 14)) < 20) || Math.abs(turn(a, 312)) < 24 || byStair(r, a) || Math.hypot(x + 38, z - 1) < 4) continue; const nearW = wet(x, z).d > -2.2, kind = nearW && n % 5 === 1 ? 'willow' : wood[n % wood.length]; tree_(kind, x, F0, z, { willow: 5.6, treefern: 3.6, teal: 6.2, cloud: 5.2, lime: 4.4, amber: 4.2, rose: 4.6, bloomtree: 4.8 }[kind] * (0.88 + R2() * 0.25)); busy.push([x, z, 0.7]); A.collider(x - 0.18, Y.floor, z - 0.18, 0.36, 3, 0.36); n++; }
  // (drifts: every flower keeps to its own kind and colour, thick in the middle and scattering at the edge)
  const drifts = []; for (let k = 0; k < 700 && drifts.length < (small ? 18 : 34); k++) { const [x, z] = at(11 + R2() * 12.4, R2() * 360); if (!clear(x, z, 0.25) || drifts.some((d) => Math.hypot(d[0] - x, d[1] - z) < 2.5)) continue; const i = drifts.length, kind = FL[i % 7], hue = HU[(i * 3) % 7], w = 1.0 + R2() * 0.7, n = kind === 'mophead' ? 4 : small ? 9 : 16; drifts.push([x, z, w]); for (let j = 0; j < n; j++) { const t = j * 2.4, q = w * Math.sqrt(j / n), X = x + Math.cos(t) * q * 1.25, Z = z + Math.sin(t) * q; if (clear(X, Z, 0.12) && free(X, Z, -0.3)) wild.add(kind, X, F0, Z, 0.85 + R2() * 0.4, hue); } }
  const shade = (n, kind, k, s0, s1, fits = () => true) => { for (let i = 0, m = 0; i < n * 14 && m < n; i++) { const [x, z] = at(10.7 + R2() * 13, R2() * 360); if (!clear(x, z, k) || !fits(x, z) || drifts.some((d) => Math.hypot(d[0] - x, d[1] - z) < d[2] * 0.8)) continue; wild.add(kind, x, F0, z, s0 + R2() * (s1 - s0)); m++; } };
  shade(small ? 45 : 110, 'fern', 0.15, 0.7, 1.25); shade(small ? 18 : 42, 'great', 0.1, 0.7, 1.35, (x, z) => wet(x, z).d > -1.6 || polar(x, z)[0] > 22); shade(small ? 24 : 60, 'reeds', 0.02, 0.6, 1.0, (x, z) => wet(x, z).d > -0.45); shade(small ? 22 : 44, 'bush', 0.3, 0.7, 1.2, (x, z) => polar(x, z)[0] > 20 || !free(x, z, 0.8));
  { const st = small ? 0.74 : 0.47; for (let x = C[0] - 24; x < C[0] + 24; x += st) for (let z = C[1] - 24; z < C[1] + 24; z += st) { const X = x + (R2() - 0.5) * st, Z = z + (R2() - 0.5) * st; if (clear(X, Z, 0.08)) wild.add('grass', X, F0, Z, 0.75 + 0.45 * (0.5 + 0.5 * Math.sin(X * 0.7) * Math.cos(Z * 0.6)) + R2() * 0.25); } }
  // (the rock's crown; the pillars' feet)
  for (let k = 0; k < (small ? 60 : 150); k++) { const a = R2() * 360, r = 3.2 + R2() * 4.2; if (Math.abs(turn(a, 110)) < 12 && r > 5) continue; const [x, z] = at(r, a); wild.add(k % 6 ? 'grass' : k % 12 ? 'fern' : 'daisy', x, Y.crown - 0.03, z, k % 6 ? 0.45 + R2() * 0.35 : 0.5 + R2() * 0.2, 'white'); }
  RIBS.forEach((a, i) => { for (let k = 0; k < 3; k++) { const t = k * 2.1 + a, [x, z] = at(27.75, a); wild.add(k ? 'fern' : 'mophead', x + Math.cos(t) * 0.5, 0, z + Math.sin(t) * 0.5, 0.5 + R2() * 0.2, HU[i % 7]); } });
  // (what the koi pond asked for, in the same hand)
  const AS = { cherry_bloom: ['rose', 5], cherry_leaf: ['cloud', 6], maple_jp: ['amber', 4.6], pine_jp: ['teal', 7], bamboo: ['treefern', 3.6], olive: ['lime', 5], grass: ['grass', 0.6], flowering: ['mophead', 1.0], scrub: ['bush', 0.95] };
  for (const [x, y, z, h, sp] of ctx.trees) { if (Math.hypot(x - C[0], z - C[1]) > 32 || !AS[sp]) continue; wild.add(AS[sp][0], x, y, z, h / AS[sp][1], HU[Math.floor(Math.abs(x + z)) % 7]); }
  wild.flush();
  { const L = [], n = small ? 1600 : 6500, put_ = (x, y, z, w) => L.push([x, y, z, w]); for (let i = 0; i < n; i++) { const [x, z] = at(2.8 + Math.sqrt(R2()) * 28.5, R2() * 360), [r, a] = polar(x, z), heap = 0.5 + 0.5 * Math.sin(x * 1.7 + Math.sin(z * 1.3) * 2) * Math.cos(z * 1.1); if (R2() > 0.25 + heap * 0.75) continue; const q = wet(x, z);
      if (r > 27.3 && R2() < 0.5) put_(x, Y.terrace, z); else if (r > 24.7) put_(x, 0, z); else if (r > 10.7 && r < 12.6 && q.d > 0.3 && q.river < 0) put_(x, Y.water + 0.01, z, 0.018); else if (r < 7.0 && r > 3.4) put_(x, Y.crown, z); else if (r > 10.6 && q.d < -0.1 && ground(x, z) > -4.2 && pondRoom(x, z) < -0.1) put_(x, ground(x, z), z); }
    for (let i = 0; i < (small ? 120 : 420); i++) { const [x, z] = at(10.6 + R2() ** 1.6 * 2.0, R2() * 360); put_(x, Y.water + 0.01, z, 0.018); } fallen(S, L); }

  // vines over the terrace's edge and the promenade's, ivy on the walls: all one mesh
  const IB = new Builder(), IR = seeded(9), dens = small ? 0.5 : 1;
  const wallAt = (a, r, y, into) => { const [x, z] = at(r, a), c = Math.cos(a * D2R), s = Math.sin(a * D2R); return { o: V(x, y, z), along: V(-s, 0, c), out: V(-c * into, 0, -s * into) }; };
  for (let a = 0; a < 360; a += 1.0 / dens) { if (IR() < 0.34 + 0.3 * Math.sin(a * 0.11)) continue; const q = wallAt(a, 26.98, Y.terrace - 0.08, 1), L = (0.5 + IR() ** 2 * 2.6) * (Math.abs(turn(a, 14.5)) < 7 || Math.abs(turn(a, 62)) < 7 ? 0.35 : 1); IB.tone = 0.6 + IR() * 0.4; IB.blade(q.o.addScaledVector(q.out, 0.05 + IR() * 0.1), V(0, -1, 0).addScaledVector(q.out, 0.08), q.along, L, 0.22 + IR() * 0.16, IR() < 0.5 ? SLOT.strand : SLOT.strand2, q.out.clone().add(V(0, 0.3, 0)).normalize(), L > 1.4 ? 3 : 2, -0.05, 0.05, 0.8, 0.8); if (IR() < 0.3) { IB.tone = 0.9; IB.card(q.o.clone().add(V(0, -0.02, 0)), q.out.clone().add(V(0, 0.6, 0)).normalize(), 0.5, IR() < 0.35 ? SLOT.flowers : SLOT.sprig, IR() * 6, V(0, 1, 0), 0.8, 0.3); } }
  for (let a = 0; a < 360; a += 7.2) { if (RIVERS.some((q) => Math.abs(turn(a + 3.6, q.a)) < 8) || Math.abs(turn(a, 14)) < 18 || Math.abs(turn(a, 312)) < 13 || STAIRS.some((s) => s.land && a > s.land - 7.5 && a < s.top + 1)) continue; const q = wallAt(a, 24.58, Y.floor, 1); if (IR() < 0.8) ivyClimb(IB, IR, { ...q, w: 3.0, h: 3.9, cover: 0.55 + IR() * 0.5, size: 0.75, dense: small ? 0.5 : 0.85 }); ivyDrape(IB, IR, { ...q, w: 3.0, h: 3.5, reach: 0.55, size: 0.8, dense: small ? 0.5 : 0.8 }); }
  for (const s of STAIRS) if (s.land) ivyClimb(IB, IR, { ...wallAt(s.land, s.r0 - 0.03, Y.floor, 1), w: (s.top - s.land) * D2R * s.r0, h: 3.7, cover: 1, size: 0.75, dense: small ? 0.5 : 0.85 });
  for (const a of [48.25, 70.75, 138.25, 160.75, 183.25, 205.75, 228.25, 250.75, 273.25, 295.75, 318.25, 340.75]) { const q = wallAt(a - 3.2, 31.86, 0, 1); ivyClimb(IB, IR, { ...q, w: 3.4, h: 5.4, cover: 0.95, size: 0.8, dense: small ? 0.45 : 0.8 }); }
  const ivy = new THREE.Mesh(IB.geometry(), sunlit()); ivy.receiveShadow = true; ivy.name = 'garden-ivy'; S.add(ivy);
  B.flush(S);

  // ---- a tree on the terrace for every world you have set foot on (none at 38: whoever you play stands there on the start menu, ui/titleLive.js)
  const lots = Array.from({ length: 16 }, (_, i) => at(28.6, RIBS[(i * 5 + 12) % 16] + 11.25 + 1.5)).filter(([x, z]) => { const a = polar(x, z)[1]; return ![164, 249, 235, 38].some((q) => Math.abs(turn(a, q)) < 8); }), dests = () => Object.keys(eden.s.visits || {}).filter((d) => DEST[d] || d);
  const pot = turned([[0.42, 0], [0.5, 0.1], [0.62, 0.42], [0.58, 0.46], [0.5, 0.4], [0, 0.4]], 20), potM = new THREE.InstancedMesh(pot, M.shell, lots.length); potM.castShadow = true; potM.count = 0; S.add(potM); let mem = null;
  const names = {}, syncTrees = () => { const L = dests().slice(0, lots.length); potM.count = L.length; L.forEach((d, i) => { const [x, z] = lots[i]; potM.setMatrixAt(i, mm.makeTranslation(x, Y.terrace, z)); if (!names[d]) { names[d] = 1; A.interact.push({ pos: V(x, Y.terrace, z), r: 1.5, text: (DEST[d]?.name || d) + ' · its tree', act: 'note', arg: 'Planted when you first came back from ' + (DEST[d]?.name || d) + ', in soil from there.' }); } }); potM.instanceMatrix.needsUpdate = true; potM.computeBoundingSphere(); if (mem) { mem.count = L.length; L.forEach((d, i) => { const h = Math.min(3.4, 2.1 + 0.25 * eden.s.visits[d]); mem.setMatrixAt(i, mm.makeScale(h, h, h).setPosition(lots[i][0], Y.terrace + 0.36, lots[i][1])); }); mem.instanceMatrix.needsUpdate = true; mem.computeBoundingSphere(); } };
  const G0 = new THREE.Group(); G0.name = 'memory'; S.add(G0); loadVeg().then((k) => { if (!k?.cherry_bloom) return; mem = new THREE.InstancedMesh(k.cherry_bloom.geo, sunlit(), lots.length); mem.castShadow = mem.receiveShadow = true; G0.add(mem); syncTrees(); }); syncTrees();

  // ---- light and life in the air
  shafts(S, [[9.5, 40, -4, 1.0, 15], [13, 20, -4, 0.8, 14], [12, 350, -4, 1.1, 15], [11, 310, -4, 0.8, 16], [16, 75, -4, 0.9, 13], [12, 125, -4, 1.0, 14]].slice(0, small ? 3 : 6));
  flyers(S, Array.from({ length: small ? 7 : 16 }, (_, i) => [C[0] + (i % 3) * 2 - 2, 16 + (i % 5) * 2.6, C[1] + (i % 4) - 2, 14 + (i % 4) * 3.2, (0.16 + (i % 3) * 0.03) * (i % 4 ? 1 : -1), 0.95, i % 5 ? 0xf4f1ea : 0x7fc4ff]), true);
  flyers(S, Array.from({ length: small ? 10 : 30 }, (_, i) => { const [x, z] = at(12 + ((i * 7.3) % 11), i * 47); return [x, i % 6 === 5 ? Y.terrace + 1.3 : Y.floor + 1.1 + (i % 3) * 0.4, z, 0.9 + (i % 4) * 0.35, 0.35 + (i % 5) * 0.06, 0.34, [0xffb347, 0x6fd8ff, 0xff8ac4, 0xfff0b0, 0x9a8cff][i % 5]]; }), false);
  for (const [r, a, y, c, i] of [[26, 14, 4.4, 0xffdcae, 14], [29, 338, 3.6, 0xffc8e6, 16], [29, 93, 3.6, 0xffc8e6, 16], [22, 312, 3.6, 0x8fdcff, 6], [5, 14, 4.2, 0x7fd8ff, 22], [5, 200, 4.2, 0x7fd8ff, 22], [5.5, 300, 10.5, 0xffd9a0, 18], [29, 195, 3.8, 0xffdcae, 16], [29, 62, 3.6, 0xffd0e6, 12]]) { const l = new THREE.PointLight(c, i * 0.5, 20, 1.5), [x, z] = at(r, a); l.position.set(x, y, z); l.userData.room = 'garden'; S.add(l); }

  // ---- per frame: water, petals, lights, beds, and the navigation hologram, which stands at whichever table you are near
  let acc = 1, home = null; const show = () => { acc = 1; tree.show(eden.count()); syncShows(); syncTrees(); }; eden.on(show); show();
  const loom = buildStarLoom(A, ctx, S, view.app), birds = buildBirds(S), folk = []; view.birds = birds;
  ctx.ticks.push((dt, t) => {
    loom(dt, t, view.ctrl?.pos);
    const p = view.ctrl?.pos, here = !!p && Math.hypot(p.x - C[0], p.z - C[1]) < 33; W.update(dt, here ? view.ctrl : null, view.area === A && (here || !p || (p.x < 14 && p.z < 30)));
    for (const u of [petals, fall, flies, spores]) u.uTime.value = t; sak.U.uTime.value = t; LIFE.uT.value = t; if (p) FOOT.value.copy(p);
    land.stand(here ? W.wader : null, dt);
    if (here && p.y < -3) { // (through the meadow: it parts, stays trodden a while, and throws up a few blades when you run. The fox leaves a track too)
      const v = view.ctrl.vel, sp = Math.hypot(v.x, v.z); tread.follow(p.x, p.z); if (view.ctrl.grounded) { tread.press(p.x, p.z, 0.52, 1, v.x, v.z, dt); if (sp > 2 && !W.wader) { stride += sp * dt; if (stride > 0.95) { stride = 0; if (wet(p.x, p.z).d < -0.4 && pathness(p.x, p.z) < 0.1 && pondRoom(p.x, p.z) < -0.1) chaff.burst(p.x, p.y, p.z, sp > 5 ? 6 : 3, v.x, v.z); } } }
      const E = view.pets?.find((q) => q.fan)?.mind; if (E && E.y < -3 && !E.form && Math.hypot(E.x - p.x, E.z - p.z) < 5.5) tread.press(E.x, E.z, 0.34, 0.8, Math.sin(E.yaw) * E.v, Math.cos(E.yaw) * E.v, dt);
    }
    tread.step(dt); chaff.step(dt);
    if (p && Math.hypot(p.x - C[0], p.z - C[1]) < 48) { // (the birds let you come nearer if you come slowly; the cats, less so)
      folk.length = 0; const sp = Math.hypot(view.ctrl.vel.x, view.ctrl.vel.z); folk.push({ x: p.x, y: p.y, z: p.z, r: sp < 0.3 ? 0.7 : sp < 2.5 ? 1.5 : 2.6 }); for (const q of view.pets || []) if (q.mind) folk.push({ x: q.mind.x, y: q.mind.y, z: q.mind.z, r: q.mind.v > 0.2 ? 1.3 : 0.6 }); birds.step(dt, folk);
    }
    sak.lights.forEach((b, i) => { b.material.emissiveIntensity = 2 + Math.sin(t * 1.5 + i) * 0.6; });
    acc += dt; if (acc > 0.5) { acc = 0; for (const q of plots) syncPlot(q, t); } for (const q of plots) if (q.ready) q.edge.emissiveIntensity = 1.4 + Math.sin(t * 4) * 0.8;
    obs.visible = !view.navOpen;
    const G = view.galaxy?.group; if (G) { home ||= { at: G.position.clone(), of: G.parent, T: view.navTable }; if (here !== (view.navTable === nav)) { if (view.navOpen || view.dive) return; if (here) { nt_.add(G); G.position.set(ox, 2.25, oz); view.navTable = nav; } else { home.of.add(G); G.position.copy(home.at); G.scale.setScalar(1); view.navTable = home.T; } } else if (here) G.scale.setScalar(G.scale.x + ((view.navOpen ? 1 : 0.6) - G.scale.x) * Math.min(1, dt * 3)); }
  });
  const nt_ = new THREE.Group(); nt_.name = 'observatory'; S.add(nt_);
  view.plots = plots;
}

function plotText(i) {
  if (i >= eden.plotsOpen()) return 'Locked bed · open it with Garden Expansion (lab or hangar)';
  const p = eden.s.plots[i];
  if (!p.sp) return 'Empty bed · plant a seed';
  const k = eden.growth(i);
  return k >= 1 ? `Harvest the ${FLORA[p.sp].name}` : `${FLORA[p.sp].name} · ${Math.floor(k * 100)}% grown`;
}

// keep a bed's plants, edge light and holo tag in step with the Eden state
function syncPlot(pl) {
  const i = pl.i, P = eden.s.plots[i], open = i < eden.plotsOpen(), k = eden.growth(i), sp = P.sp;
  if (pl.sp !== sp) {
    pl.holder.clear();
    if (sp) for (let j = 0; j < 3; j++) { const m = plantModel(FLORA[sp].look, FLORA[sp].color, i * 3 + j + 1); m.position.set(-1.1 + j * 1.1, 0, (j % 2) * 0.3 - 0.15); m.rotation.y = j * 2.1; pl.holder.add(m); }
    pl.sp = sp;
  }
  const s = 0.12 + 0.88 * Math.pow(k, 0.7);
  for (const m of pl.holder.children) m.scale.setScalar(s * 1.25);
  pl.ready = !!sp && k >= 1;
  pl.edge.emissive.set(!open ? 0x303844 : pl.ready ? 0xffc040 : sp ? 0x6dff8a : 0x58e4ff);
  if (!pl.ready) pl.edge.emissiveIntensity = open ? 1.2 : 0.4;
  pl.lamp.emissiveIntensity = sp && open ? 1.6 : 0.15;
  const key = `${open}|${sp}|${Math.floor(k * 100)}`;
  if (key === pl.key) return;
  pl.key = key;
  const g = pl.tag.canvas.getContext('2d');
  g.clearRect(0, 0, 512, 160);
  g.fillStyle = 'rgba(3,12,18,0.72)'; g.fillRect(0, 0, 512, 160);
  const col = !open ? '#6a7684' : pl.ready ? '#ffc040' : sp ? '#7dff9a' : '#7fe6ff';
  g.strokeStyle = col; g.lineWidth = 3; g.strokeRect(3, 3, 506, 154);
  g.fillStyle = col; g.font = '700 40px "Chakra Petch", sans-serif';
  g.fillText(!open ? 'LOCKED' : sp ? FLORA[sp].name.toUpperCase() : 'EMPTY BED', 22, 58);
  g.font = '500 28px "Share Tech Mono", monospace'; g.fillStyle = '#d8f4ff';
  g.fillText(!open ? 'needs Garden Expansion' : pl.ready ? 'READY TO HARVEST' : sp ? `growing · ${Math.floor(k * 100)}%` : 'E · plant a seed', 22, 104);
  if (sp && open) { g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(22, 124, 468, 12); g.fillStyle = col; g.fillRect(22, 124, 468 * k, 12); }
  pl.tag.tex.needsUpdate = true;
}
