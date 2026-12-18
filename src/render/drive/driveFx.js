import * as THREE from 'three';

// DRIVING FEEDBACK: skid marks laid on the road when the tyres slide, puffs of tyre smoke, brake lights that flare
// when you brake, and headlights that throw a pool of light ahead after dark. All of it is cheap: one ring buffer
// of quads for the marks, one of sprites for the smoke, and a few additive cards on the car.

const MARKS = 600;   // skid quads kept (per world; the oldest are reused)
const PUFFS = 90;

function glowTexture(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [o, col] of stops) r.addColorStop(o, col);
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class DriveFx {
  constructor(scene) {
    this.scene = scene;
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
    if (car.fx) return car.fx;
    const L = car.len, W = car.wid, bike = car.spec.bike;
    const add = (tex, size, x, y, z) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
      s.scale.setScalar(size); s.position.set(x, y, z); car.group.add(s); return s;
    };
    const xs = bike ? [0] : [-W * 0.36, W * 0.36];
    const fx = {
      brake: xs.map((x) => add(this.redTex, bike ? 0.28 : 0.34, x, bike ? 0.85 : 0.8, L * 0.5)),
      head: xs.map((x) => add(this.headTex, bike ? 0.5 : 0.55, x, bike ? 1.0 : 0.68, -L * 0.5)),
      pool: new THREE.Mesh(new THREE.PlaneGeometry(bike ? 5 : 8, 18), new THREE.MeshBasicMaterial({ map: this.poolTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, fog: true })),
    };
    fx.pool.rotation.x = -Math.PI / 2;
    fx.pool.position.set(0, 0.06, -L * 0.5 - 7);
    car.group.add(fx.pool);
    return (car.fx = fx);
  }

  // per frame for the player's car: night 0..1, ground(x, z) → height
  update(dt, car, night, ground) {
    const fx = this.rig(car);
    const braking = car.braking ? 1 : 0;
    for (const b of fx.brake) b.material.opacity += ((night > 0.3 ? 0.25 : 0) + braking * 0.6 - b.material.opacity) * Math.min(1, dt * 14);
    const on = night > 0.3 ? 1 : 0;
    for (const h of fx.head) h.material.opacity += (on * 0.9 - h.material.opacity) * Math.min(1, dt * 6);
    fx.pool.material.opacity += (on * 0.32 - fx.pool.material.opacity) * Math.min(1, dt * 6);
    fx.pool.visible = fx.pool.material.opacity > 0.01;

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
        if (Math.random() < slip * dt * 30) this.puff(x, y + 0.2, z, slip);
      } else this.last[k] = null;
    });
    for (const p of this.puffs) {
      if (p.life <= 0) continue;
      p.life -= dt;
      const a = Math.max(0, p.life / p.max);
      p.s.position.addScaledVector(p.v, dt);
      p.s.scale.setScalar(0.8 + (1 - a) * 3.2);
      p.s.material.opacity = a * 0.45;
      if (p.life <= 0) p.s.visible = false;
    }
  }

  mark(a, b, w, alpha, rx, rz) {
    const i = this.mNext; this.mNext = (this.mNext + 1) % MARKS;
    const P = this.mPos, C = this.mCol, o = i * 12;
    P.set([a.x - rx * w, a.y, a.z - rz * w, a.x + rx * w, a.y, a.z + rz * w, b.x - rx * w, b.y, b.z - rz * w, b.x + rx * w, b.y, b.z + rz * w], o);
    for (let v = 0; v < 4; v++) C.set([0.03, 0.03, 0.035, alpha], i * 16 + v * 4);
    const g = this.marks.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
  }

  puff(x, y, z, slip) {
    const p = this.puffs[this.pNext]; this.pNext = (this.pNext + 1) % PUFFS;
    p.max = p.life = 0.9 + Math.random() * 0.8 * slip;
    p.s.position.set(x, y, z); p.s.visible = true;
    p.v.set((Math.random() - 0.5) * 1.2, 0.6 + Math.random() * 0.6, (Math.random() - 0.5) * 1.2);
  }

  // the floating origin moved the world
  shift(dx, dz) {
    const P = this.mPos;
    for (let i = 0; i < P.length; i += 3) { P[i] -= dx; P[i + 2] -= dz; }
    this.marks.geometry.attributes.position.needsUpdate = true;
    for (const p of this.puffs) { p.s.position.x -= dx; p.s.position.z -= dz; }
    for (const l of this.last) if (l) { l.x -= dx; l.z -= dz; }
  }

  clear() {
    this.mPos.fill(0); this.mCol.fill(0);
    this.marks.geometry.attributes.position.needsUpdate = true; this.marks.geometry.attributes.color.needsUpdate = true;
    this.last = [null, null];
  }
}
