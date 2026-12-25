import * as THREE from 'three';
import { groundGlow } from '../post/ink.js';

// TRAFFIC LIGHTS AFTER DARK: the glow of a traffic car's lamps. Warm halos on its headlights and a soft pool of light
// on the road ahead, red halos on its tail lights that flare when it brakes. The lamps themselves (emissive, in the
// model) are lit by the caller; this adds the light they throw. Materials are shared, so one opacity per frame fades
// every car in at dusk; a car far off or seen by day has its glow hidden.
function radial(stops, size = 64) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), r = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [o, col] of stops) r.addColorStop(o, col);
  g.fillStyle = r; g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function poolTexture() { // an oval, brightest near the car, fading well inside the square (no hard edges)
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), r = x.createRadialGradient(64, 104, 2, 64, 70, 60);
  r.addColorStop(0, 'rgba(255,240,205,0.8)'); r.addColorStop(0.45, 'rgba(255,235,195,0.26)'); r.addColorStop(1, 'rgba(255,230,190,0)');
  x.fillStyle = r; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let shared = null;
function materials() {
  if (shared) return shared;
  // the lamps' glow: a soft disc flat on each lamp, facing out of it (one-sided), so it shines at you from behind
  // the car (or ahead of it) and thins away as you come round to its side, like light from the lens, never a halo
  // floating round the car's sides
  const disc = (map) => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, toneMapped: false, side: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  shared = {
    head: disc(radial([[0, 'rgba(255,248,225,1)'], [0.25, 'rgba(255,240,200,0.45)'], [1, 'rgba(255,230,180,0)']])),
    tail: disc(radial([[0, 'rgba(255,110,90,1)'], [0.2, 'rgba(255,40,25,0.6)'], [0.55, 'rgba(255,10,5,0.15)'], [1, 'rgba(255,0,0,0)']])),
    disc: new THREE.PlaneGeometry(1, 1),
    pool: groundGlow(new THREE.MeshBasicMaterial({ map: poolTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, fog: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })),
    plane: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
  };
  return shared;
}

// how lit the glows are (0 by day → 1 at night); once per frame
export function carGlowNight(night) {
  const M = materials(), k = THREE.MathUtils.smoothstep(night, 0.25, 0.6);
  M.head.opacity = 0.9 * k; M.tail.opacity = 0.85 * k; M.pool.opacity = 0.36 * k;
  return k;
}

// c: { group, len, rig? }. Built once the model has arrived (its lamp positions), then reused.
function build(c) {
  const M = materials(), A = c.rig?.anchors || {}, L = c.len || 4.4, wide = L > 7.5;
  const g = new THREE.Group();
  g.name = 'car-glow';
  const pts = (list, z, y) => (list?.length ? list : [new THREE.Vector3(-0.62, y, z), new THREE.Vector3(0.62, y, z)]);
  // (the plane faces +z: the tail discs as they are, the head discs turned to face forward, -z)
  const head = pts(A.head, -L / 2, 0.7).map((p) => { const s = new THREE.Mesh(M.disc, M.head); s.position.set(p.x, p.y, p.z - 0.03); s.rotation.y = Math.PI; s.scale.setScalar(wide ? 0.8 : 0.6); s.renderOrder = 3; g.add(s); return s; });
  const tail = pts(A.brake, L / 2, 0.8).map((p) => { const s = new THREE.Mesh(M.disc, M.tail); s.position.set(p.x, p.y, p.z + 0.03); s.scale.setScalar(0.36); s.renderOrder = 3; g.add(s); return s; });
  const pool = new THREE.Mesh(M.plane, M.pool);
  pool.scale.set(wide ? 7 : 5.4, 1, 11.5);
  const front = head.reduce((m, s) => Math.min(m, s.position.z), 0);
  pool.position.set(0, 0.07, front - 5.4);
  pool.renderOrder = 2;
  g.add(pool);
  c.group.add(g);
  return { g, head, tail, rig: c.rig };
}

// k: carGlowNight's value; braking: the brake lights are on; d: distance from you
export function updateCarGlow(c, k, braking, d) {
  const show = k > 0.01 && d < 260;
  if (!show) { if (c.glow) c.glow.g.visible = false; return; }
  if (!c.glow || c.glow.rig !== c.rig) { // (first time, or the real model arrived after the stand-in)
    if (c.glow) c.group.remove(c.glow.g);
    c.glow = build(c);
  }
  c.glow.g.visible = true;
  const t = braking ? 0.62 : 0.36;
  for (const s of c.glow.tail) s.scale.setScalar(s.scale.x + (t - s.scale.x) * 0.25);
}
