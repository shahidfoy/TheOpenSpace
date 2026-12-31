// RIDERS ON WHAT THEY RIDE, as the game seats them (render/eden/garage.js seat). Pictures are taken by shoot.mjs.
// shot({ who, outfit, on, views: [[yaw, pitch, dist, up, ahead]], speed, steer, t }): a row of pictures of one rider on one vehicle
import * as THREE from 'three';
import { Car } from '../../src/render/drive/earthDrive.js';
import { seat } from '../../src/render/eden/garage.js';
import { VrmChar, CHARACTERS } from '../../src/render/chars/vrmChar.js';

const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.outputColorSpace = THREE.SRGBColorSpace; r.shadowMap.enabled = true; document.body.append(r.domElement);
const S = new THREE.Scene(); S.background = new THREE.Color('#c9ccd2');
const sun = new THREE.DirectionalLight(0xfff4e4, 2.6); sun.position.set(-3, 6, -3); sun.castShadow = true; sun.shadow.mapSize.setScalar(2048); Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 });
S.add(new THREE.HemisphereLight(0xffffff, 0x9a94a8, 1.7), sun);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x9a9ca4 })); floor.receiveShadow = true; S.add(floor);
const cam = new THREE.PerspectiveCamera(24, 1, 0.05, 100), cars = new Map(), chars = new Map();
const wait = (ms) => new Promise((k) => setTimeout(k, ms));
const carOf = async (t) => { if (!cars.has(t)) { const c = new Car(t); cars.set(t, c); for (let i = 0; i < 400 && !c.loaded; i++) await wait(50); } return cars.get(t); };
const charOf = async (id, outfit) => { const k = id + outfit; if (!chars.has(k)) { const d = CHARACTERS.find((c) => c.id === id); chars.set(k, await VrmChar.load(d, d.outfits.find((o) => o.id === outfit), null, ['idle'])); } return chars.get(k); };
export const VIEWS = { side: [Math.PI / 2, 0.06, 5.2], front: [0.55, 0.12, 5.2], back: [Math.PI - 0.6, 0.2, 5.2], left: [-Math.PI / 2, 0.06, 5.2], ahead: [0.0001, 0.05, 5.2], top: [0.4, 1.0, 5] };
export async function shot({ who = 'ao', outfit, on, views = ['side', 'front', 'back'], speed = 0, steer = 0, throttle = 1, t = 0.6, w = 640, h = 640, tall = null, look = null, bare = false }) {
  const car = await carOf(on), ch = bare ? null : await charOf(who, outfit), row = document.createElement('canvas'), g = row.getContext('2d'); row.width = w * views.length; row.height = h;
  S.add(car.group); floor.position.y = car.spec.boat ? -0.02 : 0;
  car.vel.set(0, 0, -speed); car.yaw = 0; car.steer = steer; car.inSteer = steer; car.inThrottle = throttle; car.braking = false;
  if (ch) { ch.applyLook?.({}); ch.root.traverse((o) => { o.frustumCulled = false; }); }
  const off = ch ? seat(car, ch, S) : null;
  for (let i = 0; i < Math.round(t * 60) + 40; i++) { car.animate(1 / 60); ch?.update(1 / 60); }
  S.updateMatrixWorld(true); r.setSize(w, h); cam.aspect = w / h;
  views.forEach((v, i) => {
    const [y, p, d, ty = 0.85, tz = 0, tx = 0] = typeof v === 'string' ? VIEWS[v] : v; cam.position.set(tx + Math.sin(y) * Math.cos(p) * d, ty + Math.sin(p) * d, tz - Math.cos(y) * Math.cos(p) * d); cam.lookAt(tx, ty, tz); cam.updateProjectionMatrix(); r.render(S, cam); g.drawImage(r.domElement, w * i, 0); });
  g.font = '22px sans-serif'; g.fillStyle = '#222'; g.fillText(`${on}${bare ? '' : ` · ${who}`}`, 10, 28);
  if (ch) (window.said ||= []).push(`${on} ${who}: lean ${ch.leant?.toFixed(2)} short ${(ch.short * 100)?.toFixed(1)} cm`);
  off?.(); if (ch) S.remove(ch.root); S.remove(car.group);
  return row.toDataURL('image/jpeg', 0.92);
}
// the bare vehicle square on, with a 10 cm grid: where its seat, grips and pegs are. from: 'side' | 'top' | 'back'
export async function plan(on, from = 'side', { x = 0, y = 0.7, z = 0, half = 0.8, near = 0.01, px = 1100 } = {}) {
  const car = await carOf(on), o = new THREE.OrthographicCamera(-half, half, half, -half, near, 20), g = document.createElement('canvas').getContext('2d'); g.canvas.width = g.canvas.height = px; S.add(car.group); car.group.position.set(0, 0, 0); car.group.rotation.set(0, 0, 0); floor.visible = false;
  if (from === 'side') { o.position.set(x + 10, y, z); } else if (from === 'back') o.position.set(x, y, z + 10); else { o.position.set(x, y + 10, z); o.up.set(0, 0, -1); } o.near = near; o.lookAt(x, y, z); o.updateProjectionMatrix();
  r.setSize(px, px); r.render(S, o); g.drawImage(r.domElement, 0, 0); floor.visible = true; S.remove(car.group);
  const [cu, cv, su, sv] = from === 'side' ? [z, y, -1, 1] : from === 'back' ? [x, y, 1, 1] : [x, z, 1, -1]; g.font = '15px sans-serif'; // (side, from the right: ahead (-z) is to the right)
  for (let k = -40; k <= 40; k++) { const v = k / 10, X = px / 2 + ((v - cu) * su * px) / 2 / half, Y = px / 2 - ((v - cv) * sv * px) / 2 / half; g.fillStyle = k % 5 ? 'rgba(255,0,80,.35)' : 'rgba(255,0,80,.9)'; g.fillRect(X, 0, 1, px); g.fillRect(0, Y, px, 1); g.fillStyle = '#d00040'; g.fillText(v.toFixed(1), X + 2, 14); g.fillText(v.toFixed(1), 2, Y - 2); }
  g.font = '22px sans-serif'; g.fillText(`${on} ${from}`, 60, 40); return g.canvas.toDataURL('image/jpeg', 0.92);
}
// what is under a point: the heights of everything straight below [x, z] on a vehicle
export async function probe(on, pts) { const car = await carOf(on), R = new THREE.Raycaster(); S.add(car.group); S.updateMatrixWorld(true); const out = pts.map(([x, z]) => { R.set(new THREE.Vector3(x, 3, z), new THREE.Vector3(0, -1, 0)); return `${on} ${x},${z}: ` + [...new Set(R.intersectObject(car.group, true).filter((h) => h.object.isMesh && h.object.visible).map((h) => h.point.y.toFixed(3)))].slice(0, 7).join(' '); }); S.remove(car.group); (window.said ||= []).push(...out); const c = document.createElement('canvas'); c.width = c.height = 8; return c.toDataURL('image/jpeg'); }
window.LAB = { probe, plan, shot, carOf, charOf, S, THREE }; document.title = 'ready';
