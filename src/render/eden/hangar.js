import { pearl } from './sanctuary.js';
import * as THREE from 'three';
import { mats, shell, put, doorFrame, liveScreen, glowSprite, at } from './kit.js';
import { ROOM } from './layout.js';
import { label } from '../worlds/area.js';
import { consoleDesk, robotArm } from './props.js';
import { makeSkiff } from '../models.js';
import { paintShip } from './livery.js';
import { eden, LIVERIES } from '../../sim/eden.js';
import { buildGarage } from './garage.js';
import { Batch, decorMats } from './decor.js';

// HANGAR AND ENGINEERING: your Kestrel on a turntable pad in the middle, robot arms working on it, a gantry crane,
// the launch bay door at the far end (a force field onto space: the way out to fly), and the two engineering
// consoles: customisation (paint) and the upgrade bay.

function hazardTex() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 32;
  const g = c.getContext('2d');
  g.fillStyle = '#e8b020'; g.fillRect(0, 0, 512, 32);
  g.fillStyle = '#141414';
  for (let x = -32; x < 544; x += 32) { g.beginPath(); g.moveTo(x, 32); g.lineTo(x + 16, 32); g.lineTo(x + 32, 0); g.lineTo(x + 16, 0); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.x = 24;
  return t;
}

export function buildHangar(A, view, ctx) {
  const K = mats(), S = A.scene, r = ROOM.hangar, H = r.h;
  shell(A, view, r, {
    open: { n: [[-3, 3, 5]] },
    glass: { s: [[-12, 12, 0.6, 12]] },
    roof: { x0: -8, z0: 28, x1: 8, z1: 52 }, floor: decorMats().slate, wall: pearl().shell, ceil: pearl().ceil,
    accent: K.amber,
  });
  doorFrame(A, 0, r.z0 - 0.25, 6, 5, 'x', 0xffb040);
  const hl = label('HANGAR', 'engineering · launch bay', '#ffc46a'); hl.position.set(0, 6.2, r.z0 + 0.6); hl.scale.set(4, 1, 1); S.add(hl);

  // ---- the pad: hazard ring, glowing rims, a turntable
  const P = new THREE.Vector3(0, 0, 40);
  put(S, new THREE.RingGeometry(9.6, 10.2, 112), new THREE.MeshStandardMaterial({ map: hazardTex(), roughness: 0.7 }), P.x, 0.015, P.z, { rx: -Math.PI / 2, shadow: false });
  const table = put(S, new THREE.CylinderGeometry(9, 9.2, 0.25, 72), K.trim, P.x, 0.125, P.z);
  const low = K.amber.clone(); low.emissiveIntensity = 0.7; // (what lies on the floor, close under your eyes, glows less)
  for (const [rad, m] of [[9.05, low], [6.5, K.cyan], [4, K.cyan]]) put(S, new THREE.TorusGeometry(rad, 0.03, 6, 128), m, P.x, 0.27, P.z, { rx: Math.PI / 2, shadow: false });
  A.round(P.x, 0, P.z, 9.1, 0.25);
  const spin = new THREE.Group(); spin.position.set(P.x, 0.25, P.z); S.add(spin);
  // the ship, scaled to the pad, hovering on its landing field
  const ship = makeSkiff();
  ship.traverse((o) => { if (o.isPointLight) o.intensity = 0; });
  const box = new THREE.Box3().setFromObject(ship), size = box.getSize(new THREE.Vector3());
  const k = 16.5 / Math.max(size.x, size.y, size.z);
  ship.scale.setScalar(k);
  const c = box.getCenter(new THREE.Vector3()).multiplyScalar(k);
  const lift = new THREE.Group(); lift.add(ship);
  ship.position.set(-c.x, -box.min.y * k + 1.9, -c.z);
  ship.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  spin.add(lift);
  paintShip(ship);
  eden.on((w) => { if (w === 'livery') paintShip(ship); });
  spin.add(at(glowSprite(0xffc070, 9, 0.35), 0, 0.6, 0));
  const hw = Math.min(5.5, size.x * k / 2 + 0.3), hd = Math.min(6.5, size.z * k / 2 + 0.3);
  A.collider(P.x - Math.max(hw, hd), 0.25, P.z - Math.max(hw, hd), Math.max(hw, hd) * 2, size.y * k + 1.9, Math.max(hw, hd) * 2);
  const sl = label('KESTREL MK II', 'your ship', '#ffc46a'); sl.position.set(P.x, size.y * k + 3.6, P.z); sl.scale.set(3, 0.75, 1); S.add(sl);
  A.interact.push({ pos: new THREE.Vector3(0, 0, P.z - 10.8), r: 2.4, text: () => `Inspect your ship · ${LIVERIES[eden.s.livery].name} livery`, act: 'livery' });

  buildGarage(A, view, ctx); // (what else you own, in bays round it)

  // ---- robot arms round the pad
  const arms = [[-11.5, 31], [11.5, 31], [-11.5, 49], [11.5, 49]].map(([x, z], i) => {
    const a = robotArm(i % 2 ? 0x58e4ff : 0xffb040); a.group.position.set(x, 0, z); a.yaw.rotation.y = x < 0 ? -Math.PI / 2 : Math.PI / 2; S.add(a.group);
    a.group.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    A.collider(x - 0.9, 0, z - 0.9, 1.8, 1.4, 1.8);
    return a;
  });

  // ---- the gantry crane over the pad
  const crane = new THREE.Group(); S.add(crane);
  for (const x of [-15.6, 15.2]) A.box(x, 10.5, r.z0 + 2, 0.4, 0.5, r.z1 - r.z0 - 4, K.trim, { collide: false });
  const beam = put(crane, new THREE.BoxGeometry(31, 0.7, 0.9), K.amber, 0, 11.2, 0);
  beam.material = new THREE.MeshStandardMaterial({ color: 0xd89a28, roughness: 0.5, metalness: 0.4 });
  put(crane, new THREE.BoxGeometry(1.4, 1.2, 1.4), K.trim, 2, 10.3, 0);
  put(crane, new THREE.CylinderGeometry(0.03, 0.03, 1.6, 4), K.chrome, 2, 8.9, 0);
  put(crane, new THREE.BoxGeometry(0.8, 0.3, 0.8), K.trim, 2, 8.0, 0);

  // ---- catwalks along the side walls
  for (const x of [r.x0, r.x1 - 2]) {
    A.box(x, 6, r.z0 + 1, 2, 0.2, r.z1 - r.z0 - 2, K.hull, { collide: false });
    A.box(x === r.x0 ? x + 1.95 : x, 6.2, r.z0 + 1, 0.05, 1.1, r.z1 - r.z0 - 2, K.glass, { collide: false, shadow: false });
    A.box(x === r.x0 ? x + 1.95 : x, 7.25, r.z0 + 1, 0.06, 0.05, r.z1 - r.z0 - 2, K.amber, { collide: false, shadow: false });
  }
  // ---- racks of equipment, crates and gas bottles
  const crateMats = [0x3a4a5a, 0x5a4630, 0x2c3a2e, 0x6a6a70].map((c2) => new THREE.MeshStandardMaterial({ color: c2, roughness: 0.75, metalness: 0.3 }));
  for (const [x, z, w, h, d, m] of [[-15.6, 22, 1.4, 1.2, 2.2, 0], [-15.6, 24.5, 1.4, 2.2, 1.6, 1], [-14.1, 22.2, 1.2, 1.2, 1.2, 2], [14.2, 53, 1.4, 1.4, 2.2, 3], [14.2, 55.6, 1.4, 2.4, 1.8, 0], [12.7, 53.4, 1.2, 1, 1.2, 1], [-15.6, 52, 1.4, 1.4, 2.6, 2], [-15.6, 55, 1.4, 1, 1.4, 3]]) {
    A.box(x, 0, z, w, h, d, crateMats[m], { tile: 1 });
  }
  for (let i = 0; i < 6; i++) { const z = 35 + i * 0.7; put(S, new THREE.CylinderGeometry(0.25, 0.25, 1.6, 14), i % 2 ? K.white : K.red, 15.2, 0.8, z); }
  A.collider(14.9, 0, 34.6, 0.7, 1.6, 4.3);
  const rack = (x, z) => {
    A.box(x, 0, z, 0.8, 3.2, 3, K.trim, { tile: 2 });
    for (let s = 0; s < 3; s++) for (let i = 0; i < 4; i++) put(S, new THREE.BoxGeometry(0.5, 0.4, 0.5), crateMats[(i + s) % 4], x + (x < 0 ? 0.65 : 0.15), 0.4 + s * 1.05, z + 0.4 + i * 0.7);
  };
  rack(-15.8, 45); rack(15, 44);

  // ---- engineering consoles
  const scr = (tint, title) => liveScreen(512, 256, (g) => {
    g.fillStyle = '#100b04'; g.fillRect(0, 0, 512, 256);
    g.strokeStyle = tint; g.lineWidth = 3; g.strokeRect(6, 6, 500, 244);
    g.fillStyle = tint; g.font = '700 40px "Chakra Petch", sans-serif'; g.fillText(title, 24, 60);
    g.font = '500 24px "Share Tech Mono", monospace'; g.fillStyle = '#ffe8c0';
    g.fillText(title === 'CUSTOMISE' ? `livery · ${LIVERIES[eden.s.livery].name}` : `research data · ${eden.s.rd} RD`, 24, 110);
    g.fillText(title === 'CUSTOMISE' ? 'paint your ship' : 'Eden upgrades', 24, 150);
  });
  const cs = scr('#ffc46a', 'CUSTOMISE'), us = scr('#ffc46a', 'UPGRADE BAY');
  eden.on(() => { cs.redraw(); us.redraw(); });
  for (const [x, s, act, txt, lt] of [[-12.5, cs, 'livery', 'Ship customisation · paint your Kestrel', 'CUSTOMISATION'], [12.5, us, 'upgrades', 'Upgrade bay · ship & Eden systems', 'UPGRADE BAY']]) {
    const d = consoleDesk(K.screen(s.tex), 2.6); d.position.set(x, 0, 27); d.rotation.y = x < 0 ? Math.PI * 0.8 : -Math.PI * 0.8; S.add(d);
    A.collider(x - 1.3, 0, 26, 2.6, 0.85, 2);
    A.interact.push({ pos: new THREE.Vector3(x * 0.85, 0, 25.4), r: 1.8, text: txt, act });
    const l = label(lt, '', '#ffc46a'); l.position.set(x, 2.6, 27); l.scale.set(2.6, 0.65, 1); S.add(l);
  }

  // ---- the launch bay: the force field onto space, a heavy frame, warning lights
  for (const x of [-12.6, 12]) A.box(x, 0, r.z1 - 1.2, 0.6, 12.6, 1.2, K.trim);
  A.box(-12.6, 12, r.z1 - 1.2, 25.2, 0.9, 1.2, K.trim, { collide: false });
  put(S, new THREE.BoxGeometry(24, 0.06, 0.4), low, 0, 0.04, r.z1 - 2.2, { shadow: false });
  const field = put(S, new THREE.PlaneGeometry(24, 11.4), new THREE.MeshBasicMaterial({ color: 0x58b8ff, transparent: true, opacity: 0.06, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), 0, 6.3, r.z1 - 0.9, { ry: Math.PI, shadow: false });
  const beacons = [-12.3, 12.3].map((x) => put(S, new THREE.SphereGeometry(0.18, 12, 8), new THREE.MeshStandardMaterial({ color: 0x331100, emissive: 0xff7a20, emissiveIntensity: 3 }), x, 12.9, r.z1 - 0.8, { shadow: false }));
  const bl = label('LAUNCH BAY', 'E · fly out to space', '#ffc46a'); bl.position.set(0, 9.5, r.z1 - 1.6); bl.scale.set(4, 1, 1); S.add(bl);
  A.interact.push({ pos: new THREE.Vector3(0, 0, r.z1 - 3), r: 3.2, text: 'Launch bay · fly out to space', act: 'exit' });

  for (const [x, z] of [[0, 30], [0, 52]]) { const l = new THREE.PointLight(0xffe0b0, 66, 40, 1.4); l.position.set(x, 10.4, z); l.userData.room = 'hangar'; S.add(l); }
  // tubes of light over the bays, and two lamps that reach them
  { const D = decorMats(), B = new Batch(); for (const x of [-12.6, 12.6]) for (const z of [36.4, 43.6]) B.add(D.gun, new THREE.BoxGeometry(5.2, 0.12, 0.5), x, 5.5, z).add(D.warm, new THREE.BoxGeometry(4.8, 0.05, 0.22), x, 5.43, z); for (const x of [-7.8, 7.4]) B.add(D.gun, new THREE.BoxGeometry(4.8, 0.12, 0.5), x, 4.9, 22.4).add(D.warm, new THREE.BoxGeometry(4.4, 0.05, 0.22), x, 4.83, 22.4); B.flush(S); }
  for (const [x, z] of [[-9, 25], [9, 25], [-10.5, 40], [10.5, 40]]) { const l = new THREE.PointLight(0xffe8c8, 34, 24, 1.4); l.position.set(x, 8.8, z); l.userData.room = 'hangar'; S.add(l); }
  ctx.ticks.push((dt, t) => {
    spin.rotation.y = t * 0.06;
    lift.position.y = Math.sin(t * 0.9) * 0.08;
    arms.forEach((a, i) => { const k = t * 0.4 + i * 1.7; a.sh.rotation.z = 0.35 + Math.sin(k) * 0.18; a.el.rotation.z = 0.9 + Math.sin(k * 1.3) * 0.25; a.wr.rotation.y = t * 1.5; a.yaw.rotation.y = (a.group.position.x < 0 ? -Math.PI / 2 : Math.PI / 2) + Math.sin(k * 0.5) * 0.4; });
    crane.position.z = P.z + Math.sin(t * 0.08) * 12;
    field.material.opacity = 0.05 + Math.sin(t * 2) * 0.015;
    for (const b of beacons) b.material.emissiveIntensity = Math.sin(t * 4) > 0 ? 3 : 0.3;
  });
  void table;
}
