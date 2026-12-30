import { pearl } from './sanctuary.js';
import * as THREE from 'three';
import { mats, shell, put, doorFrame, glowSprite } from './kit.js';
import { ROOM } from './layout.js';
import { roundRectShape, roundRectPts, ribbon, loopTube } from './curves.js';
import { label } from '../worlds/area.js';
import { Batch } from './decor.js';
import { bench } from './timber.js';

// THE GRAND ATRIUM: the hub. A tall white hall under a skylight, a mezzanine ring, the Eden sculpture on its dais in
// the middle, planters, and a sign over each doorway saying where it goes.
export function buildAtrium(A, view, ctx) {
  const P = pearl(), K = { ...mats(), ceramic: P.shell }, S = A.scene, r = ROOM.atrium, H = r.h;
  const SH = shell(A, view, r, {
    open: { n: [[-3, 3, 5]], s: [[-3, 3, 5]], w: [[-3, 3, 5]], e: [[-3, 3, 5]] },
    roof: { x: 0, z: 0, r: 6.2 },
    wall: P.shell, ceil: P.ceil, floor: P.floor, accent: K.warm,
  });
  doorFrame(A, 0, r.z0 - 0.25, 6, 5, 'x'); doorFrame(A, 0, r.z1 + 0.25, 6, 5, 'x', 0xffb040);
  doorFrame(A, r.x0 - 0.25, 0, 6, 5, 'z', 0x7dff9a); doorFrame(A, r.x1 + 0.25, 0, 6, 5, 'z', 0xffc46a);
  // wayfinding over each doorway
  for (const [text, sub, col, x, z] of [
    ['COMMAND BRIDGE', 'navigation · launch', '#7fe6ff', 0, r.z0 + 0.5], ['HANGAR', 'engineering · launch bay', '#ffc46a', 0, r.z1 - 0.5],
    ['THE GARDEN', 'botanical sanctuary · quarters', '#9dffb0', r.x0 + 0.5, 0], ['THE COLLECTION', 'museum · research lab', '#ffd38a', r.x1 - 0.5, 0],
  ]) { const l = label(text, sub, col); l.position.set(x, 6.2, z); l.scale.set(4.4, 1.1, 1); S.add(l); }

  // the mezzanine: a ledge round the hall at 5.5 m following the rounded walls, a glass balustrade with a glowing
  // handrail along its curved inner edge
  const M = 5.5, D = 1.6, rc = SH.rc, ri = rc - D;
  const ledge = roundRectShape(r.x0, r.z0, r.x1, r.z1, rc);
  ledge.holes.push(roundRectShape(r.x0 + D, r.z0 + D, r.x1 - D, r.z1 - D, ri, true));
  const lg = new THREE.ExtrudeGeometry(ledge, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 3, curveSegments: 24 });
  put(S, lg, P.ceil, 0, M + 0.35, 0, { rx: Math.PI / 2 });
  const inner = roundRectPts(r.x0 + D - 0.06, r.z0 + D - 0.06, r.x1 - D + 0.06, r.z1 - D + 0.06, ri + 0.06, 192);
  put(S, ribbon(inner, M + 0.4, M + 1.3), K.glass, 0, 0, 0, { shadow: false });
  put(S, loopTube(inner, M + 1.32, 0.045), K.chrome, 0, 0, 0, { shadow: false });
  put(S, loopTube(roundRectPts(r.x0 + D + 0.02, r.z0 + D + 0.02, r.x1 - D - 0.02, r.z1 - D - 0.02, ri - 0.02, 192), M - 0.02, 0.03), K.cyan, 0, 0, 0, { shadow: false });
  // columns at the corners of the skylight
  for (const x of [-6.5, 6.5]) for (const z of [-6.5, 6.5]) {
    const c = put(S, new THREE.CylinderGeometry(0.55, 0.6, H, 8), K.ceramic, x, H / 2, z);
    A.meshes.push(c); A.collider(x - 0.5, 0, z - 0.5, 1, H, 1);
    put(S, new THREE.CylinderGeometry(0.62, 0.62, 0.08, 8), K.cyan, x, 3, z, { shadow: false });
    put(S, new THREE.CylinderGeometry(0.7, 0.7, 0.3, 8), K.trim, x, 0.15, z);
    ctx.vines.push({ kind: 'column', x, z, r: 0.6, h: H * 0.85 });
  }
  // vines trailing over the mezzanine's edge from planters along its rail
  for (const [x0, z0, x1, z1, nx, nz] of [[r.x0 + 1.6, r.z0 + 1.6, r.x1 - 1.6, r.z0 + 1.6, 0, 1], [r.x0 + 1.6, r.z1 - 1.6, r.x1 - 1.6, r.z1 - 1.6, 0, -1], [r.x0 + 1.6, r.z0 + 1.6, r.x0 + 1.6, r.z1 - 1.6, 1, 0], [r.x1 - 1.6, r.z0 + 1.6, r.x1 - 1.6, r.z1 - 1.6, -1, 0]]) {
    const L = Math.hypot(x1 - x0, z1 - z0), ax = (x1 - x0) / L, az = (z1 - z0) / L;
    for (const [u0, u1] of [[3.4, 8.2], [L - 8.2, L - 3.4]]) ctx.vines.push({ kind: 'drape', o: [x0 + ax * u0 + nx * 0.05, 0, z0 + az * u0 + nz * 0.05], along: [ax, 0, az], out: [nx, 0, nz], w: u1 - u0, h: M + 0.4, reach: 0.5 });
  }
  // floor inlay rings
  for (const [ri, ro, m] of [[6.9, 6.96, K.warm], [4.2, 4.27, K.gold]]) put(S, new THREE.RingGeometry(ri, ro, 96), m, 0, 0.012, 0, { rx: -Math.PI / 2, shadow: false });

  // the dais and the Eden sculpture: three gimballed rings round a floating heartstone
  put(S, new THREE.CylinderGeometry(3.4, 3.6, 0.3, 48), K.ceramic, 0, 0.15, 0);
  put(S, new THREE.RingGeometry(3.25, 3.4, 64), K.cyan, 0, 0.305, 0, { rx: -Math.PI / 2, shadow: false });
  A.round(0, 0, 0, 3.5, 0.3);
  put(S, new THREE.CylinderGeometry(0.9, 1.2, 0.8, 24), K.trim, 0, 0.7, 0);
  A.round(0, 0, 0, 1.1, 1.1);
  const sculpt = new THREE.Group(); sculpt.position.set(0, 3.4, 0); S.add(sculpt);
  const rings = [[2.0, K.gold], [1.6, K.chrome], [1.2, K.gold]].map(([rad, m], i) => {
    const t = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.05 + i * 0.01, 10, 96), m); t.castShadow = true;
    sculpt.add(t); return t;
  });
  const stone = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), new THREE.MeshStandardMaterial({ color: 0x0a3040, emissive: 0x58e4ff, emissiveIntensity: 2.2, roughness: 0.1, metalness: 0.3 }));
  stone.scale.y = 1.5; sculpt.add(stone);
  sculpt.add(glowSprite(0x58e4ff, 2.4, 0.45));
  const sl = label('EDEN', 'your home in the universe', '#7fe6ff'); sl.position.set(0, 6.4, 0); sl.scale.set(4, 1, 1); S.add(sl);
  A.interact.push({ pos: new THREE.Vector3(0, 0, 3.4), r: 1.8, text: 'Eden directory · deck map & status', act: 'map' });

  // planters with trees at the four quarters between the doors
  ctx.trees.push([-9, 0.7, -9, 7, 'tropical'], [9, 0.7, -9, 7, 'palm'], [-9, 0.7, 9, 6.5, 'maple_jp'], [9, 0.7, 9, 7, 'tropical']);
  // and a skirt of flowering shrubs, ferns and grass round each tree
  for (const x of [-9, 9]) for (const z of [-9, 9]) for (let k = 0; k < 7; k++) {
    const a = k * 0.9 + x * 0.1 + z * 0.07, d = 0.9 + (k % 2) * 0.35;
    ctx.trees.push([x + Math.cos(a) * d, 0.7, z + Math.sin(a) * d, k % 3 ? 0.55 + (k % 2) * 0.2 : 0.8, ['flowering', 'grass', 'scrub'][k % 3]]);
  }
  for (const x of [-9, 9]) for (const z of [-9, 9]) {
    put(S, new THREE.CylinderGeometry(1.7, 1.5, 0.7, 24), K.ceramic, x, 0.35, z);
    put(S, new THREE.CylinderGeometry(1.6, 1.6, 0.05, 24), K.moss, x, 0.69, z, { shadow: false });
    A.round(x, 0, z, 1.66, 0.7);
  }
  // benches facing the sculpture
  const B = new Batch();
  for (const a of [0.78, 2.36, 3.93, 5.5]) {
    const x = Math.cos(a) * 5.3, z = Math.sin(a) * 5.3;
    bench(A, B, ctx, { x, z, ry: Math.atan2(-x, -z), r: 5.3, w: 2.4 });
  }
  B.flush(S);
  const l = new THREE.PointLight(0xfff0d8, 26, 30, 1.4); l.position.set(0, 8.2, 0); l.userData.room = 'atrium'; S.add(l);
  for (const x of [-9, 9]) for (const z of [-9, 9]) { const w = new THREE.PointLight(0xffd6a0, 14, 14, 1.5); w.position.set(x * 0.92, 3.8, z * 0.92); w.userData.room = 'atrium'; S.add(w); }
  ctx.ticks.push((dt, t) => {
    rings[0].rotation.set(t * 0.3, t * 0.2, 0); rings[1].rotation.set(0, t * 0.45, t * 0.25); rings[2].rotation.set(t * 0.6, 0, t * 0.4);
    stone.rotation.y = t * 0.8; stone.position.y = Math.sin(t * 1.3) * 0.12;
  });
}
