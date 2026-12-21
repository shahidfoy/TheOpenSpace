import * as THREE from 'three';
import { mats, shell, put, doorFrame, liveScreen, glowSprite, at } from './kit.js';
import { ROOM } from './layout.js';
import { label } from '../worlds/area.js';
import { plantModel } from './props.js';
import { eden, MAX_PLOTS } from '../../sim/eden.js';
import { FLORA } from '../../data/flora.js';
import { loadVeg, vegKit } from '../osm/vegetation.js';
import { foliageShared } from '../veg/foliage.js';

// THE GARDEN: Eden's botanical sanctuary under a glass roof. The great tree on its island in the middle (grown from
// the First Seed) dropping petals, reflecting pools either side of the path, a waterfall down the far wall, vertical
// hydroponic towers along the walls, and the hydroponic beds where you plant the seeds you bring back: each bed
// shows what's in it and how far it's grown (render), and E plants or harvests (ui/edenUi.js).

const rngOf = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };

// water: a dark, glossy surface whose ripples drift
function waterMat() {
  const U = { uTime: { value: 0 } };
  const m = new THREE.MeshStandardMaterial({ color: 0x0b3a4a, metalness: 0.3, roughness: 0.06, transparent: true, opacity: 0.82, envMapIntensity: 2 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime; varying vec3 vWp;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float wa = sin(vWp.x * 2.3 + uTime * 1.3) + sin(vWp.z * 3.1 - uTime * 1.1) + sin((vWp.x + vWp.z) * 5.0 + uTime * 2.0) * 0.5;
        float wb = cos(vWp.x * 2.9 - uTime * 1.2) + cos(vWp.z * 2.2 + uTime * 1.6);
        normal = normalize(normal + vec3(wa, 0.0, wb) * 0.06);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vec3(0.02, 0.09, 0.11) * (0.6 + 0.4 * sin(vWp.x * 1.7 + uTime));');
  };
  return { m, U };
}
// the waterfall: streaks of falling light on a dark sheet
function fallMat() {
  const U = { uTime: { value: 0 } };
  const m = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform float uTime; varying vec2 vUv;
      float h(float n){ return fract(sin(n) * 43758.5453); }
      void main(){
        float col = floor(vUv.x * 90.0), sp = 0.6 + h(col) * 0.8;
        float y = fract(vUv.y * 3.0 + uTime * sp + h(col * 1.7));
        float streak = smoothstep(0.0, 0.5, y) * smoothstep(1.0, 0.6, y);
        float edge = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
        vec3 c = mix(vec3(0.15, 0.45, 0.55), vec3(0.75, 0.95, 1.0), streak);
        float foam = smoothstep(0.08, 0.0, vUv.y);
        gl_FragColor = vec4(c + foam, (0.35 + streak * 0.5 + foam) * edge);
      }`,
  });
  return { m, U };
}

// the great tree: a flared trunk splitting into limbs, a canopy of blossom clusters (instanced), hanging lights
function greatTree(S, x, z) {
  const g = new THREE.Group(); g.position.set(x, 0.6, z); S.add(g);
  const bark = new THREE.MeshStandardMaterial({ color: 0x4a3a34, roughness: 0.9 });
  const rnd = rngOf(1234);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.5, 5.5, 14, 6), bark); trunk.position.y = 2.75; trunk.castShadow = true;
  const p = trunk.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + Math.sin(a * 5 + y) * 0.12; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
  trunk.geometry.computeVertexNormals();
  g.add(trunk);
  const tips = [];
  const limb = (from, to, r0) => {
    const mid = from.clone().lerp(to, 0.5).add(new THREE.Vector3((rnd() - 0.5) * 1.2, 0.6, (rnd() - 0.5) * 1.2));
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(from, mid, to), 10, r0, 8, false), bark);
    m.castShadow = true; g.add(m);
    tips.push(to);
  };
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + rnd() * 0.4, len = 4 + rnd() * 2.5;
    const from = new THREE.Vector3(Math.cos(a) * 0.4, 5 + rnd() * 0.5, Math.sin(a) * 0.4);
    const to = new THREE.Vector3(Math.cos(a) * len, 8 + rnd() * 2.5, Math.sin(a) * len);
    limb(from, to, 0.42, 0.15);
    for (let k = 0; k < 2; k++) {
      const b = a + (rnd() - 0.5) * 1.4, l2 = 1.5 + rnd() * 2;
      limb(to, to.clone().add(new THREE.Vector3(Math.cos(b) * l2, 0.8 + rnd() * 1.5, Math.sin(b) * l2)), 0.16, 0.06);
    }
  }
  // blossom: clusters round every limb tip and over the crown
  const n = 260, geo = new THREE.IcosahedronGeometry(1, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) { const k = 0.85 + Math.sin(i * 12.9898) * 0.15; pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k, pos.getZ(i) * k); }
  geo.computeVertexNormals();
  const blossom = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, emissive: 0xff5fc0, emissiveIntensity: 0.28, flatShading: true }), n);
  blossom.castShadow = true;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), c = new THREE.Color(), e = new THREE.Euler();
  for (let i = 0; i < n; i++) {
    const t = tips[i % tips.length], spread = i < tips.length * 3 ? 1.2 : 3.2;
    const pnt = t.clone().add(new THREE.Vector3((rnd() - 0.5) * spread * 2, (rnd() - 0.3) * spread, (rnd() - 0.5) * spread * 2));
    const sc = 0.55 + rnd() * 0.75;
    q.setFromEuler(e.set(rnd() * 3, rnd() * 3, rnd() * 3));
    blossom.setMatrixAt(i, m.compose(pnt, q, s.set(sc, sc * 0.8, sc)));
    blossom.setColorAt(i, c.setHSL(0.88 + rnd() * 0.1, 0.65 + rnd() * 0.2, 0.62 + rnd() * 0.18));
  }
  g.add(blossom);
  // hanging lantern-lights under the canopy
  const lights = [];
  for (let i = 0; i < 18; i++) {
    const t = tips[(i * 5) % tips.length], y = t.y - 1.4 - rnd() * 1.5;
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, t.y - y, 3), bark); cord.position.set(t.x, (t.y + y) / 2, t.z); g.add(cord);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshStandardMaterial({ color: 0x331a2a, emissive: i % 3 ? 0xffc9f0 : 0x9ff3ff, emissiveIntensity: 2.4 }));
    bulb.position.set(t.x, y, t.z); g.add(bulb); lights.push(bulb);
  }
  return { group: g, lights };
}

// falling petals and drifting fireflies: points moved in the vertex shader
function drifters(S, n, box, color, size, fall) {
  const geo = new THREE.BufferGeometry(), p = new Float32Array(n * 3), ph = new Float32Array(n), rnd = rngOf(n * 7 + 3);
  for (let i = 0; i < n; i++) { p.set([box[0] + rnd() * (box[3] - box[0]), box[1] + rnd() * (box[4] - box[1]), box[2] + rnd() * (box[5] - box[2])], i * 3); ph[i] = rnd() * 100; }
  geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); geo.setAttribute('aPh', new THREE.BufferAttribute(ph, 1));
  const U = { uTime: { value: 0 }, uCol: { value: new THREE.Color(color) }, uY0: { value: box[1] }, uYH: { value: box[4] - box[1] } };
  const mat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float aPh; uniform float uTime, uY0, uYH; varying float vA;
      void main(){
        vec3 q = position;
        ${fall ? 'q.y = uY0 + mod(position.y - uY0 - uTime * (0.35 + fract(aPh) * 0.3), uYH); q.x += sin(uTime * 0.9 + aPh) * 0.6; q.z += cos(uTime * 0.7 + aPh) * 0.6;'
    : 'q += vec3(sin(uTime * 0.5 + aPh), sin(uTime * 0.7 + aPh * 1.3) * 0.4, cos(uTime * 0.4 + aPh)) * 0.8;'}
        vec4 mv = modelViewMatrix * vec4(q, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = ${size.toFixed(1)} * 300.0 / -mv.z;
        vA = ${fall ? '1.0' : '0.5 + 0.5 * sin(uTime * 3.0 + aPh * 5.0)'};
      }`,
    fragmentShader: `uniform vec3 uCol; varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; float r = dot(d,d); if (r > 0.25) discard; gl_FragColor = vec4(uCol * (1.0 - r * 4.0) * vA, 1.0); }`,
  });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; S.add(pts);
  return U;
}

export function buildGarden(A, view, ctx) {
  const K = mats(), S = A.scene, r = ROOM.garden, H = r.h;
  shell(A, view, r, {
    open: { e: [[-3, 3, 5]], s: [[-39, -33, 4.5]] },
    glass: { w: [[-14, 14, 2.5, 14]] },
    roof: { x0: -54, z0: -16, x1: -22, z1: 16 },
    floor: K.stone, wall: K.hull,
    accent: K.green,
  });
  doorFrame(A, r.x1 + 0.25, 0, 6, 5, 'z', 0x7dff9a);
  doorFrame(A, -36, r.z1 + 0.25, 6, 4.5, 'x', 0xff9edb);
  const gl = label('THE GARDEN', 'botanical sanctuary', '#9dffb0'); gl.position.set(r.x1 - 0.6, 6.4, 0); gl.scale.set(4, 1, 1); S.add(gl);
  const ql = label('QUARTERS', 'your rooms', '#ff9edb'); ql.position.set(-36, 5.6, r.z1 - 0.6); ql.scale.set(3, 0.75, 1); S.add(ql);

  // lawns either side of the stone path, with the paths left as stone
  for (const [x0, z0, x1, z1] of [[-58, -20, -18, -3], [-58, 3, -18, 20]]) A.box(x0, 0, z0, x1 - x0, 0.04, z1 - z0, K.moss, { collide: false, shadow: false, tile: 3 });
  for (const [x0, z0, x1, z1] of [[-27, -20, -25, -3], [-45, -20, -43, -3], [-27, 3, -25, 20], [-45, 3, -43, 20]]) A.box(x0, 0, z0, x1 - x0, 0.05, z1 - z0, K.stone, { collide: false, shadow: false, tile: 2 });

  // ---- the island and the great tree
  const TX = -38, TZ = 0;
  put(S, new THREE.CylinderGeometry(4.6, 4.9, 0.6, 48), K.stone, TX, 0.3, TZ);
  put(S, new THREE.CylinderGeometry(4.4, 4.4, 0.06, 48), K.moss, TX, 0.62, TZ, { shadow: false });
  put(S, new THREE.TorusGeometry(4.75, 0.04, 6, 96), K.green, TX, 0.6, TZ, { rx: Math.PI / 2, shadow: false });
  A.collider(TX - 3.4, 0, TZ - 3.4, 6.8, 0.6, 6.8); A.collider(TX - 4.6, 0, TZ - 1.9, 9.2, 0.6, 3.8); A.collider(TX - 1.9, 0, TZ - 4.6, 3.8, 0.6, 9.2);
  A.collider(TX - 1.3, 0.6, TZ - 1.3, 2.6, 6, 2.6);
  const tree = greatTree(S, TX, TZ);
  A.interact.push({ pos: new THREE.Vector3(TX + 4.2, 0.6, TZ), r: 2.2, text: 'The great tree · grown from the First Seed', act: 'tree' });
  const tl = label('THE GREAT TREE', '', '#ffc0ea'); tl.position.set(TX, 13.2, TZ); tl.scale.set(3.2, 0.8, 1); S.add(tl);
  const petals = drifters(S, 380, [TX - 7, 0.2, TZ - 7, TX + 7, 12, TZ + 7], 0xffa6dc, 0.09, true);
  const flies = drifters(S, 140, [-56, 0.5, -18, -20, 6, 18], 0xc8ff7a, 0.07, false);

  // ---- reflecting pools either side of the path, rimmed in stone (stand in them: they're ankle deep)
  const W = waterMat();
  const pool = (x0, z0, x1, z1) => {
    for (const [a, b, c, d] of [[x0, z0, x1 - x0, 0.35], [x0, z1 - 0.35, x1 - x0, 0.35], [x0, z0, 0.35, z1 - z0], [x1 - 0.35, z0, 0.35, z1 - z0]]) A.box(a, 0, b, c, 0.4, d, K.stone, { tile: 2 });
    put(S, new THREE.PlaneGeometry(x1 - x0 - 0.7, z1 - z0 - 0.7), W.m, (x0 + x1) / 2, 0.26, (z0 + z1) / 2, { rx: -Math.PI / 2, shadow: false });
    put(S, new THREE.PlaneGeometry(x1 - x0 - 0.7, z1 - z0 - 0.7), K.dark, (x0 + x1) / 2, 0.06, (z0 + z1) / 2, { rx: -Math.PI / 2, shadow: false });
  };
  pool(-32, -8, -22, -3.2); pool(-32, 3.2, -22, 8);
  // stepping stones across the far pool to the waterfall basin
  // ---- the waterfall down the west glass's frame into a basin
  const F = fallMat();
  put(S, new THREE.PlaneGeometry(7, 12.5), F.m, r.x0 + 0.6, 6.5, 0, { ry: Math.PI / 2, shadow: false });
  A.box(r.x0, 12.5, -4, 1.2, 0.6, 8, K.trim, { collide: false });
  pool(-58, -5, -52.5, 5);
  for (const z of [-3, 0, 3]) S.add(at(glowSprite(0xbff4ff, 3, 0.35), r.x0 + 1.4, 0.8, z));
  A.interact.push({ pos: new THREE.Vector3(-51.5, 0, 0), r: 2, text: 'The waterfall · recycled ship water, 12 m drop', act: 'note', arg: 'Eden recycles every drop: this water has fallen down this wall for twenty years.' });

  // ---- hydroponic towers along the north and south walls: tiers of seedlings under pink grow lights
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f9a4a, roughness: 0.7 });
  const towers = [];
  for (const z of [-19.2, 19.2]) for (let x = -55; x <= -21; x += 5) {
    if (z > 0 && x > -41 && x < -31) continue;          // the quarters door
    towers.push([x, z]);
    A.box(x - 0.6, 0, z - 0.4, 1.2, 6.5, 0.8, K.trim, { tile: 2 });
  }
  loadVeg();
  const seedling = vegKit()?.flowering;
  const sprout = new THREE.InstancedMesh(seedling ? seedling.geo : new THREE.IcosahedronGeometry(0.16, 0), seedling ? foliageShared() : leafMat, towers.length * 5 * 4);
  const growLight = new THREE.InstancedMesh(new THREE.BoxGeometry(1.1, 0.04, 0.12), K.pink, towers.length * 5);
  const mm = new THREE.Matrix4(), rnd = rngOf(77);
  let si = 0, li = 0;
  for (const [x, z] of towers) {
    const front = z < 0 ? 0.45 : -0.45;
    for (let t = 0; t < 5; t++) {
      const y = 0.9 + t * 1.2;
      for (let k = 0; k < 4; k++) { const sc = seedling ? 0.38 + rnd() * 0.18 : 1; sprout.setMatrixAt(si++, mm.makeScale(sc, sc * (seedling ? 1 : 0.6 + rnd() * 0.8), sc).setPosition(x - 0.42 + k * 0.28, y + (seedling ? -0.02 : 0.1), z + front)); }
      growLight.setMatrixAt(li++, mm.makeTranslation(x, y + 0.75, z + front * 0.9));
    }
  }
  S.add(sprout, growLight);

  // ---- the hydroponic beds (MAX_PLOTS of them; those beyond the open count stay locked until upgraded)
  const plots = [];
  const N = [-24, -30, -36, -42, -48], Sx = [-24, -29.5, -44, -49.5, -55];
  for (let i = 0; i < MAX_PLOTS; i++) {
    const north = i < 5, x = north ? N[i] : Sx[i - 5], z = north ? -15 : 15, front = north ? 1 : -1;
    A.box(x - 2, 0, z - 1.2, 4, 0.75, 2.4, K.hull, { tile: 2 });
    put(S, new THREE.BoxGeometry(3.7, 0.06, 2.1), K.soil, x, 0.76, z, { shadow: false });
    const edge = new THREE.MeshStandardMaterial({ color: 0x05080c, emissive: 0x58e4ff, emissiveIntensity: 1.2 });
    A.box(x - 2, 0.72, z + front * 1.2 - (front > 0 ? 0.05 : 0), 4, 0.05, 0.05, edge, { collide: false, shadow: false });
    // the grow-light bar over the bed on two posts
    for (const s of [-1, 1]) A.box(x + s * 1.9 - 0.05, 0.75, z - front * 1.1, 0.1, 2.6, 0.1, K.trim, { collide: false });
    A.box(x - 2, 3.3, z - front * 1.1 - 0.2, 4, 0.12, 0.4, K.trim, { collide: false });
    const lamp = new THREE.MeshStandardMaterial({ color: 0x05080c, emissive: 0xff80d0, emissiveIntensity: 1.4 });
    A.box(x - 1.9, 3.26, z - front * 1.1 - 0.15, 3.8, 0.04, 0.3, lamp, { collide: false, shadow: false });
    const tag = liveScreen(512, 160, () => {});
    const tagMesh = put(S, new THREE.PlaneGeometry(2.2, 0.68), new THREE.MeshBasicMaterial({ map: tag.tex, transparent: true, toneMapped: false, depthWrite: false }), x, 2.5, z - front * 0.9, { ry: north ? 0 : Math.PI, shadow: false });
    const holder = new THREE.Group(); holder.position.set(x, 0.79, z); S.add(holder);
    const pl = { i, x, z, edge, lamp, tag, tagMesh, holder, sp: null, key: '' };
    plots.push(pl);
    A.interact.push({ pos: new THREE.Vector3(x, 0, z + front * 2.2), r: 1.9, text: () => plotText(i), act: 'plot', arg: i });
  }
  const bl = label('HYDROPONIC BEDS', 'plant seeds from your expeditions', '#9dffb0'); bl.position.set(-36, 4.4, -15); bl.scale.set(4.4, 1.1, 1); S.add(bl);

  // the seed vault by the entrance
  A.box(-21.5, 0, 4.2, 2.6, 1.2, 1.2, K.trim, { tile: 2 });
  put(S, new THREE.BoxGeometry(2.4, 0.5, 1), K.glass, -20.2, 1.45, 4.8, { shadow: false });
  for (let k = 0; k < 6; k++) put(S, new THREE.SphereGeometry(0.06, 8, 6), [K.green, K.pink, K.amber][k % 3], -21.1 + k * 0.32, 1.32, 4.8, { shadow: false });
  A.interact.push({ pos: new THREE.Vector3(-20.2, 0, 2.9), r: 1.6, text: 'Seed vault · your seeds', act: 'seeds' });
  const vl = label('SEED VAULT', '', '#9dffb0'); vl.position.set(-20.2, 2.4, 4.8); vl.scale.set(2, 0.5, 1); S.add(vl);

  // benches facing the tree
  for (const [x, z, ry] of [[-30.5, -1.9, 0], [-30.5, 1.9, Math.PI]]) {
    put(S, new THREE.BoxGeometry(2.4, 0.1, 0.6), K.wood, x, 0.45, z, { ry });
    for (const s of [-1, 1]) put(S, new THREE.BoxGeometry(0.1, 0.45, 0.5), K.trim, x + s * 1.05, 0.22, z, { ry });
  }
  // the garden's own trees and ferns round the edges (real models, see index.js)
  ctx.trees.push(
    [-55, 0, -16, 10, 'bamboo'], [-55, 0, -11, 9, 'bamboo'], [-52, 0, 16, 8, 'tropical'], [-21, 0, -16.5, 7, 'palm'], [-21, 0, 16.5, 7.5, 'palm'],
    [-34, 0, -11, 5.5, 'maple_jp'], [-42, 0, 11, 5, 'maple_jp'], [-48, 0, -10, 6, 'cherry_bloom'], [-48, 0, 10, 6.5, 'cherry_bloom'],
    [-33, 0, 11.5, 1.2, 'scrub'], [-45, 0, -11.5, 1.2, 'scrub'], [-50, 0, 6, 1, 'grass'], [-26, 0, 10.5, 1, 'grass'], [-26, 0, -10.5, 1, 'grass'],
  );
  // the lawns grown in: tufts of grass, ferns and flowering bushes everywhere off the paths, pools and beds
  const R2 = rngOf(4242);
  const bedAt = (x, z) => Math.abs(z) > 11.8 && Math.abs(z) < 18 && (z < 0 ? N : Sx).some((bx) => Math.abs(x - bx) < 2.7);
  const free = (x, z) => !(Math.abs(z) < 3.4 || (x > -27.4 && x < -24.6) || (x > -45.4 && x < -42.6) || Math.hypot(x - TX, z - TZ) < 5.5 ||
    (x > -32.6 && x < -21.4 && Math.abs(z) > 2.6 && Math.abs(z) < 8.6) || (x < -51.8 && Math.abs(z) < 5.6) || Math.abs(z) > 18.2 || x > -20.2 || x < -57.4 || bedAt(x, z) ||
    (x > -32 && x < -29 && Math.abs(z) < 2.6));
  for (let k = 0; k < 420; k++) {
    const x = -57.4 + R2() * 37, z = -18.2 + R2() * 36.4;
    if (!free(x, z)) continue;
    const q = R2();
    ctx.trees.push(q < 0.55 ? [x, 0.02, z, 0.6 + R2() * 0.5, 'grass'] : q < 0.8 ? [x, 0.02, z, 0.7 + R2() * 0.5, 'flowering'] : [x, 0.02, z, 0.8 + R2() * 0.6, 'scrub']);
  }
  // ---- light: a warm artificial sun (the roof lamp) and two fills
  const sun = new THREE.Mesh(new THREE.CircleGeometry(2.2, 40), new THREE.MeshBasicMaterial({ color: 0xfff1cc, toneMapped: false }));
  sun.position.set(-26, H - 0.2, -10); sun.rotation.x = Math.PI / 2; S.add(sun);
  S.add(at(glowSprite(0xffe3a0, 9, 0.5), -26, H - 0.8, -10));
  for (const [x, y, z, c, i] of [[-38, 11, 0, 0xffd9b0, 28], [-26, 7, 8, 0xc8ffd8, 12]]) { const l = new THREE.PointLight(c, i, 30, 1.4); l.position.set(x, y, z); S.add(l); }

  // ---- per frame: water, petals, lights, beds
  let acc = 1;
  eden.on(() => { acc = 1; });
  ctx.ticks.push((dt, t) => {
    W.U.uTime.value = t; F.U.uTime.value = t; petals.uTime.value = t; flies.uTime.value = t;
    tree.lights.forEach((b, i) => { b.material.emissiveIntensity = 2 + Math.sin(t * 1.5 + i) * 0.6; });
    acc += dt;
    if (acc > 0.5) { acc = 0; for (const p of plots) syncPlot(p, t); }
    for (const p of plots) if (p.ready) p.edge.emissiveIntensity = 1.4 + Math.sin(t * 4) * 0.8;
  });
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
