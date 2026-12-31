import * as THREE from 'three';
import { lean } from '../lean.js';

// DRIVING FEEDBACK: skid marks laid on the road when the tyres slide, puffs of tyre smoke, sparks when you scrape
// a wall or crash, smoke from a damaged engine, and the car's own lights
// (the Blender-kit cars' lamps light up: headlights, brake, reverse, indicators, police beacons, taxi sign; a
// glow halo sits on each and the headlights throw a pool of light ahead after dark). All of it is cheap: ring
// buffers of quads and sprites, and a few additive cards.

const MARKS = 600;   // skid quads kept (per world; the oldest are reused)
const PUFFS = 120;
const SPARKS = 90;

// LIGHT TRAILS: past 60 km/h after dark a car's tail lamps draw a short red line behind them (where they were over the
// last third of a second), yours and any other going that fast. One mesh for all of them, its ribbons turned to the camera.
const TRAIL_T = 0.35, TRAIL_N = 9, TRAIL_LEN = 4.5; // (seconds, points a ribbon, and the most it reaches, m)
const _p = new THREE.Vector3(), _d = new THREE.Vector3(), _w = new THREE.Vector3(), _c = new THREE.Vector3();
class Trails {
  constructor(scene, max) {
    this.max = max;
    this.on = new Map(); // car → { lines: [[x, y, z, age]…] a lamp, k: how strong }
    const n = max * 2 * TRAIL_N * 2, g = new THREE.BufferGeometry(), idx = [];
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 3);
    for (let r = 0; r < max * 2; r++) for (let i = 0; i < TRAIL_N - 1; i++) { const a = (r * TRAIL_N + i) * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 3;
    scene.add(this.mesh);
  }
  update(dt, cars, night, camera) {
    if (night > 0.3) for (const c of cars) {
      if (this.on.size >= this.max) break;
      if (this.on.has(c) || !c.rig?.anchors?.brake || c.group.visible === false || Math.abs(c.speed) < 16.7 || c.group.position.distanceToSquared(camera.position) > 14400) continue;
      this.on.set(c, { lines: c.rig.anchors.brake.slice(0, 2).map(() => []), k: 0 });
    }
    if (!this.on.size) { this.mesh.visible = false; return; }
    let r = 0;
    for (const [c, T] of this.on) {
      const fast = night > 0.3 && c.speed > 15 && c.group.visible && c.group.parent;
      T.k += ((fast ? THREE.MathUtils.smoothstep(c.speed, 15, 24) : 0) - T.k) * Math.min(1, dt * 6);
      if (!c.group.parent || (!fast && T.k < 0.02)) { this.on.delete(c); continue; }
      c.group.updateMatrixWorld();
      T.lines.forEach((L, i) => {
        _p.copy(c.rig.anchors.brake[i]).applyMatrix4(c.group.matrixWorld);
        for (const q of L) q[3] += dt;
        L.unshift([_p.x, _p.y, _p.z, 0]);
        while (L.length > 2 && L[L.length - 1][3] > TRAIL_T) L.pop();
        this.ribbon(r++, L, T.k, camera);
      });
    }
    for (let i = r * TRAIL_N * 6; i < (this.used || 0) * TRAIL_N * 6; i++) this.pos[i] = 0; // (ribbons no longer used shrink to nothing)
    this.used = r;
    this.mesh.visible = r > 0;
    this.mesh.geometry.attributes.position.needsUpdate = true; this.mesh.geometry.attributes.color.needsUpdate = true;
  }
  ribbon(r, L, k, camera) {
    // the line cut into even steps by time
    let j = 0, len = 0; _c.set(L[0][0], L[0][1], L[0][2]);
    for (let i = 0; i < TRAIL_N; i++) {
      const t = (i / (TRAIL_N - 1)) * Math.min(TRAIL_T, L[L.length - 1][3]);
      while (j < L.length - 2 && L[j + 1][3] < t) j++;
      const a = L[j], b = L[Math.min(j + 1, L.length - 1)], f = b[3] > a[3] ? Math.min(1, Math.max(0, (t - a[3]) / (b[3] - a[3]))) : 0;
      _p.set(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f);
      _d.subVectors(_p, _c); len += _d.length(); _c.copy(_p);
      if (_d.lengthSq() < 1e-6) _d.set(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      _w.subVectors(camera.position, _p); const near = _w.length();
      _w.cross(_d).normalize().multiplyScalar(0.032 * (1 - 0.7 * i / (TRAIL_N - 1)));
      const u = Math.max(0, 1 - len / TRAIL_LEN), s = k * u * u * 0.6 * THREE.MathUtils.smoothstep(near, 2, 4.5), o = (r * TRAIL_N + i) * 6;
      this.pos.set([_p.x - _w.x, _p.y - _w.y, _p.z - _w.z, _p.x + _w.x, _p.y + _w.y, _p.z + _w.z], o);
      this.col.set([s, s * 0.09, s * 0.05, s, s * 0.09, s * 0.05], o);
    }
  }
  shift(dx, dz) { for (const T of this.on.values()) for (const L of T.lines) for (const q of L) { q[0] -= dx; q[2] -= dz; } }
  clear() { this.on.clear(); this.mesh.visible = false; }
}

function glowTexture(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [o, col] of stops) r.addColorStop(o, col);
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// The pool of light lies on the road, whatever the vehicle does: a flat sheet fixed to a bike leaned into the turns with it, and
// went under the road on that side; and over a kerb or a crest any flat sheet does. So it is a cloth, each of its points
// put on the ground there. ground(x, z) → height; ahead: how far before the vehicle's middle its own middle is
const ACROSS = 4, ALONG = 9, LIFT = 0.07;
const _up = new THREE.Vector3(0, 1, 0), _turn = new THREE.Quaternion();
export function poolCloth(w, l) { const g = new THREE.PlaneGeometry(w, l, ACROSS, ALONG).rotateX(-Math.PI / 2); g.attributes.position.setUsage(THREE.DynamicDrawUsage); return g; }
export function layPool(pool, car, ahead, ground) {
  const P = pool.geometry.attributes.position, A = P.array, c = Math.cos(car.yaw), s = Math.sin(car.yaw), N = ACROSS + 1, here = ground(car.pos.x, car.pos.z);
  for (let i = 0; i < N; i++) {
    let was = here;
    for (let j = ALONG; j >= 0; j--) { // (from the vehicle outward; a wall or a drop is not the road: there it goes on as it was)
      const o = (j * N + i) * 3, x = A[o], z = A[o + 2] - ahead, h = ground(car.pos.x + x * c - z * s, car.pos.z + x * s + z * c);
      if (Math.abs(h - was) < 0.8) was = h;
      A[o + 1] = was + LIFT - car.pos.y;
    }
  }
  P.needsUpdate = true;
  pool.quaternion.copy(car.group.quaternion).invert().multiply(_turn.setFromAxisAngle(_up, -car.yaw));
  pool.position.set(0, 0, -ahead).applyQuaternion(pool.quaternion);
}

export class DriveFx {
  constructor(scene) {
    this.scene = scene;
    this.trails = new Trails(scene, lean() ? 6 : 24);
    // skid marks: MARKS quads, each two triangles, written in place; the alpha fades with age in the colour
    const g = new THREE.BufferGeometry();
    this.mPos = new Float32Array(MARKS * 4 * 3);
    this.mCol = new Float32Array(MARKS * 4 * 4);
    const idx = new Uint32Array(MARKS * 6);
    for (let i = 0; i < MARKS; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
    g.setAttribute('position', new THREE.BufferAttribute(this.mPos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.mCol, 4).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.marks = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, fog: true }));
    this.marks.frustumCulled = false;
    this.marks.renderOrder = 1;
    scene.add(this.marks);
    this.mNext = 0;
    this.last = [null, null]; // the last point laid by each rear tyre
    // tyre smoke: a pool of soft sprites
    const smokeTex = glowTexture([[0, 'rgba(235,235,240,0.9)'], [0.5, 'rgba(220,220,228,0.35)'], [1, 'rgba(220,220,228,0)']]);
    this.puffs = [];
    for (let i = 0; i < PUFFS; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, opacity: 0 }));
      s.visible = false; scene.add(s);
      this.puffs.push({ s, life: 0, max: 1, v: new THREE.Vector3() });
    }
    this.pNext = 0;
    // sparks: tiny additive sprites that fly, fall and fade
    const sparkTex = glowTexture([[0, 'rgba(255,255,235,1)'], [0.25, 'rgba(255,210,110,0.9)'], [1, 'rgba(255,120,20,0)']]);
    this.sparks = [];
    for (let i = 0; i < SPARKS; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      sp.visible = false; scene.add(sp);
      this.sparks.push({ s: sp, life: 0, max: 1, v: new THREE.Vector3() });
    }
    this.sNext = 0;
    this.redTex = glowTexture([[0, 'rgba(255,90,70,1)'], [0.35, 'rgba(255,30,20,0.6)'], [1, 'rgba(255,0,0,0)']]);
    this.headTex = glowTexture([[0, 'rgba(255,248,225,1)'], [0.3, 'rgba(255,240,200,0.55)'], [1, 'rgba(255,230,180,0)']]);
    this.poolTex = (() => { // a soft oval pool, brightest near the car
      // (a round gradient fading to nothing well inside the square, stretched long by the plane: no hard edges)
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const x = c.getContext('2d'), r = x.createRadialGradient(64, 96, 2, 64, 72, 58);
      r.addColorStop(0, 'rgba(255,240,205,0.85)'); r.addColorStop(0.45, 'rgba(255,235,195,0.3)'); r.addColorStop(1, 'rgba(255,230,190,0)');
      x.fillStyle = r; x.fillRect(0, 0, 128, 128);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
  }

  // lights on a car: brake glows at the rear corners, headlight glows and a light pool on the road ahead
  rig(car) {
    if (car.fx && (car.fx.kit || !car.rig)) return car.fx;
    if (car.fx) { // the kit model arrived: move the halos onto its lamps
      const A = car.rig.anchors, put = (list, pts, dz) => list.forEach((s, i) => { const p = pts?.[i] || pts?.[0]; if (p) s.position.set(p.x, p.y, p.z + dz); });
      put(car.fx.brake, A.brake, 0.06); put(car.fx.head, A.head, -0.06);
      car.fx.kit = true;
      return car.fx;
    }
    const L = car.len, W = car.wid, bike = car.spec.bike, small = car.spec.board ? 0.5 : 1; // (a board's lamps are a hand above the road)
    const add = (tex, size, x, y, z) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
      s.scale.setScalar(size); s.position.set(x, y, z); car.group.add(s); return s;
    };
    const xs = bike ? [0] : [-W * 0.36, W * 0.36];
    const fx = {
      brake: xs.map((x) => add(this.redTex, bike ? 0.28 * small : 0.34, x, bike ? 0.85 : 0.8, L * 0.5)),
      head: xs.map((x) => add(this.headTex, bike ? 0.5 * small : 0.55, x, bike ? 1.0 : 0.68, -L * 0.5)),
      pool: new THREE.Mesh(poolCloth(bike ? 5 : 8, 18), new THREE.MeshBasicMaterial({ map: this.poolTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, fog: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })),
    };
    fx.pool.renderOrder = 2; fx.pool.frustumCulled = false; fx.pool.visible = false;
    car.group.add(fx.pool);
    return (car.fx = fx);
  }

  // the kit car's lamps: what the driver is doing decides which are lit
  lamps(car, night, dt, time) {
    const r = car.rig;
    if (!r) return;
    const L = r.lights, k = Math.min(1, dt * 18);
    const ease = (key, v) => { if (L[key]) L[key].emissiveIntensity += (v - L[key].emissiveIntensity) * k; };
    const snap = (key, v) => { if (L[key]) L[key].emissiveIntensity = v; };
    const dark = night > 0.3, blink = (time * 1.6) % 1 < 0.5 ? 1 : 0;
    const hazard = car.health < 0.25, slow = Math.abs(car.speed) < 9, st = car.inSteer || 0;
    ease('head', car.wrecked ? 0 : dark ? 2.4 : 0.35);
    ease('brake', car.braking ? 2.8 : dark ? 0.9 : 0.04);
    ease('rev', car.speed < -0.3 && car.inThrottle < 0 ? 2.2 : 0);
    snap('indL', blink * (hazard || (slow && st < -0.3) ? 2.4 : 0));
    snap('indR', blink * (hazard || (slow && st > 0.3) ? 2.4 : 0));
    ease('sign', dark ? 1.8 : 0.6);
    if (car.spec.siren) { // a fast red-blue double flash
      const ph = (time * 2.2) % 1, f = (a) => (ph > a && ph < a + 0.08) || (ph > a + 0.14 && ph < a + 0.22) ? 3.2 : 0.15;
      snap('beaconR', f(0)); snap('beaconB', f(0.5));
    }
    // a battered car loses its shine
    if (r.paint) { r.paintBase = r.paintBase || r.paint.color.clone(); r.paint.color.copy(r.paintBase).multiplyScalar(0.45 + 0.55 * car.health); }
  }

  // a car left behind: lights out
  park(car) {
    if (car.fx) { for (const m of [...car.fx.brake, ...car.fx.head, car.fx.pool]) m.material.opacity = 0; car.fx.pool.visible = false; }
    if (car.rig) for (const [k, m] of Object.entries(car.rig.lights)) m.emissiveIntensity = k === 'sign' ? 0.5 : 0;
    car.braking = false; car.slip = 0;
    this.trails.clear();
  }

  // smoke puffs and sparks drift, fade and go
  age(dt) {
    for (const p of this.puffs) {
      if (p.life <= 0) continue;
      p.life -= dt;
      const a = Math.max(0, p.life / p.max);
      p.s.position.addScaledVector(p.v, dt);
      p.s.scale.setScalar((0.8 + (1 - a) * 3.2) * p.grow);
      p.s.material.opacity = a * (p.wet || (p.dark ? 0.6 : 0.45));
      if (p.life <= 0) p.s.visible = false;
    }
    for (const p of this.sparks) {
      if (p.life <= 0) continue;
      p.life -= dt;
      p.v.y -= 9.8 * dt;
      p.s.position.addScaledVector(p.v, dt);
      const a = Math.max(0, p.life / p.max);
      p.s.scale.setScalar(0.06 + a * 0.16);
      p.s.material.opacity = a;
      if (p.life <= 0) p.s.visible = false;
    }
  }

  // per frame for the player's car: night 0..1, ground(x, z) → height
  update(dt, car, night, ground, camera, time = 0, wet = 0) {
    if (car.spec.boat) return this.age(dt); // (boats: no lamps, no tyres; spray is the water's)
    const fx = this.rig(car);
    this.lamps(car, night, dt, time);
    const braking = car.braking ? 1 : 0, kit = !!car.rig;
    for (const b of fx.brake) b.material.opacity += ((night > 0.3 ? 0.25 : 0) + braking * (kit ? 0.45 : 0.6) - b.material.opacity) * Math.min(1, dt * 14);
    const on = night > 0.3 && !car.wrecked ? 1 : 0;
    for (const h of fx.head) h.material.opacity += (on * (kit ? 0.7 : 0.9) - h.material.opacity) * Math.min(1, dt * 6);
    fx.pool.material.opacity += (on * 0.32 - fx.pool.material.opacity) * Math.min(1, dt * 6);
    fx.pool.visible = fx.pool.material.opacity > 0.01;
    if (fx.pool.visible) layPool(fx.pool, car, car.len * 0.5 + 7, ground);

    const fwx0 = Math.sin(car.yaw), fwz0 = -Math.cos(car.yaw);
    // scraping a wall: a shower of sparks from the contact point
    if (car.scrape) {
      const S = car.scrape;
      for (let i = 0, n = Math.random() < S.k * dt * 90 ? 1 + Math.floor(S.k * 3) : 0; i < n; i++) this.spark(S.x, S.y, S.z, car.vel, 0.5 + S.k);
      car.scrape = null;
    }
    // a damaged engine smokes: grey, then thick and black
    if (car.health < 0.5 && Math.random() < (0.5 - car.health) * dt * 26) {
      const h = car.health, c = 0.62 - (0.5 - h) * 1.0;
      this.puff(car.pos.x + fwx0 * car.len * 0.33, car.pos.y + (car.spec.bike ? 0.7 : 1.0), car.pos.z + fwz0 * car.len * 0.33, 1, c, 1.6 + (0.5 - h) * 3);
    }

    // skid marks and smoke from the rear tyres when they slide (or spin up from a standing start)
    const slip = car.air ? 0 : car.slip;
    const fwx = Math.sin(car.yaw), fwz = -Math.cos(car.yaw), rx = Math.cos(car.yaw), rz = Math.sin(car.yaw);
    const tyres = car.spec.bike ? [0] : [-car.wid * 0.4, car.wid * 0.4];
    tyres.forEach((off, k) => {
      const x = car.pos.x - fwx * car.len * 0.33 + rx * off, z = car.pos.z - fwz * car.len * 0.33 + rz * off;
      const y = ground(x, z) + 0.04;
      if (slip > 0.25) {
        const p = this.last[k];
        if (p && Math.hypot(x - p.x, z - p.z) > 0.25 && Math.hypot(x - p.x, z - p.z) < 3) this.mark(p, { x, y, z }, car.spec.bike ? 0.12 : 0.2, Math.min(0.55, slip * 0.6), rx, rz);
        if (!p || Math.hypot(x - p.x, z - p.z) > 0.25) this.last[k] = { x, y, z };
        if (Math.random() < slip * dt * 30) this.puff(x, y + 0.2, z, slip, 1, 1);
      } else this.last[k] = null;
      // on a wet road the tyres throw up a low haze of spray that hangs behind the car
      const v = Math.abs(car.speed);
      if (wet > 0.35 && v > 6 && !car.air && Math.random() < Math.min(22, v * 0.9) * dt) {
        const p = this.puff(x, y + 0.12, z, 0, 1, 0.28 + v * 0.008);
        p.max = p.life = 0.45 + Math.random() * 0.25; p.wet = 0.1 + Math.min(0.1, v * 0.004);
        p.s.material.color.setRGB(0.78, 0.84, 0.92).multiplyScalar(1 - 0.72 * night);
        p.v.set(car.vel.x * 0.25 + (Math.random() - 0.5), 0.9 + v * 0.03, car.vel.z * 0.25 + (Math.random() - 0.5));
      }
    });
    this.age(dt);
  }

  spark(x, y, z, vel, k) {
    const p = this.sparks[this.sNext]; this.sNext = (this.sNext + 1) % SPARKS;
    p.max = p.life = 0.25 + Math.random() * 0.35;
    p.s.position.set(x, y, z); p.s.visible = true;
    p.v.set(vel.x * 0.5 + (Math.random() - 0.5) * 6 * k, 1 + Math.random() * 3.5 * k, vel.z * 0.5 + (Math.random() - 0.5) * 6 * k);
  }

  // a crash: a burst from where the car hit (or its nose)
  sparkBurst(car, impact) {
    const n = Math.min(40, Math.round(impact * 1.5));
    const S = car.scrape, x = S ? S.x : car.pos.x + Math.sin(car.yaw) * car.len * 0.5, z = S ? S.z : car.pos.z - Math.cos(car.yaw) * car.len * 0.5;
    for (let i = 0; i < n; i++) this.spark(x, car.pos.y + 0.5, z, car.vel, 1.4);
  }

  mark(a, b, w, alpha, rx, rz) {
    const i = this.mNext; this.mNext = (this.mNext + 1) % MARKS;
    const P = this.mPos, C = this.mCol, o = i * 12;
    P.set([a.x - rx * w, a.y, a.z - rz * w, a.x + rx * w, a.y, a.z + rz * w, b.x - rx * w, b.y, b.z - rz * w, b.x + rx * w, b.y, b.z + rz * w], o);
    for (let v = 0; v < 4; v++) C.set([0.03, 0.03, 0.035, alpha], i * 16 + v * 4);
    const g = this.marks.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
  }

  // tone: 1 white tyre smoke … 0.1 black engine smoke; grow: how big it gets
  puff(x, y, z, slip, tone = 1, grow = 1) {
    const p = this.puffs[this.pNext]; this.pNext = (this.pNext + 1) % PUFFS;
    p.max = p.life = (0.9 + Math.random() * 0.8 * slip) * (tone < 1 ? 1.6 : 1);
    p.grow = grow; p.dark = tone < 1; p.wet = 0;
    p.s.material.color.setScalar(tone);
    p.s.position.set(x, y, z); p.s.visible = true;
    p.v.set((Math.random() - 0.5) * 1.2, (0.6 + Math.random() * 0.6) * (tone < 1 ? 2 : 1), (Math.random() - 0.5) * 1.2);
    return p;
  }

  // the floating origin moved the world
  shift(dx, dz) {
    const P = this.mPos;
    for (let i = 0; i < P.length; i += 3) { P[i] -= dx; P[i + 2] -= dz; }
    this.marks.geometry.attributes.position.needsUpdate = true;
    for (const p of [...this.puffs, ...this.sparks]) { p.s.position.x -= dx; p.s.position.z -= dz; }
    this.trails.shift(dx, dz);
    for (const l of this.last) if (l) { l.x -= dx; l.z -= dz; }
  }

  clear() {
    this.mPos.fill(0); this.mCol.fill(0);
    this.marks.geometry.attributes.position.needsUpdate = true; this.marks.geometry.attributes.color.needsUpdate = true;
    this.last = [null, null];
    this.trails.clear();
  }
}
