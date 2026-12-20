import * as THREE from 'three';
import { glowSprite } from './shaders.js';

// Earth, 2087: the real planet underneath (terrain, satellite imagery and the real cities), with two pieces of
// the future in its sky: a space elevator rising from the sea off Singapore (1.3° from the equator) to an
// equatorial orbital ring that arcs across the sky.

const R = 6371000, D2R = Math.PI / 180;

const ELEVATOR = { lat: 1.17, lon: 103.98, height: 160000 }; // off Singapore, in the strait

// ---------------------------------------------------------------- shaders
const TETHER_FRAG = /* glsl */ `
uniform float uTime; varying vec2 vUv;
void main(){
  float pulse = 0.6 + 0.4 * sin(vUv.y * 900.0 - uTime * 4.0);
  float core = pow(1.0 - abs(vUv.x - 0.5) * 2.0, 2.0);
  vec3 c = mix(vec3(0.0, 0.9, 1.0), vec3(1.0, 0.2, 0.85), smoothstep(0.0, 1.0, vUv.y)) * core * pulse * 3.0;
  gl_FragColor = vec4(c, 1.0);
}`;

export class FutureEarth {
  constructor(view) {
    this.view = view;
    this.group = new THREE.Group();
    view.scene.add(this.group);
    this.uniforms = { uTime: { value: 0 } };
    this.buildElevator();
    this.buildRing();
  }

  // ---------------- space elevator + orbital ring
  buildElevator() {
    const g = new THREE.Group();
    const H = ELEVATOR.height;
    const tether = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      uniforms: this.uniforms, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: TETHER_FRAG, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    }));
    tether.scale.set(60, H, 1);
    tether.position.y = H / 2;
    tether.frustumCulled = false;
    this.tether = tether;
    g.add(tether);
    // anchor platform: a neon ring city on the water
    const base = new THREE.Mesh(new THREE.CylinderGeometry(650, 720, 60, 64), new THREE.MeshStandardMaterial({ color: 0x14171d, metalness: 0.8, roughness: 0.35 }));
    base.position.y = 30;
    g.add(base);
    for (const [r, c] of [[700, 0x00e5ff], [520, 0xff2bd6], [300, 0x00e5ff]]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 6, 6, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(4) }));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 62;
      g.add(ring);
    }
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(40, 160, 1400, 24), new THREE.MeshStandardMaterial({ color: 0x1c2029, metalness: 0.9, roughness: 0.3, emissive: 0x062a3a }));
    spire.position.y = 700;
    g.add(spire);
    // cargo climbers riding the tether
    this.climbers = Array.from({ length: 6 }, (_, i) => {
      const s = glowSprite(i % 2 ? 0xff2bd6 : 0x7fe9ff, 900, 3);
      s.userData.phase = i / 6;
      g.add(s);
      return s;
    });
    this.elevator = g;
    this.group.add(g);
  }

  buildRing() {
    // equatorial orbital ring at 600 km, drawn by direction (it lives beyond the far plane)
    const n = 9000; // dense: only the arc above your horizon is visible
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.ringPts = new THREE.Points(geo, new THREE.PointsMaterial({ color: new THREE.Color(0x9ff4ff).multiplyScalar(2.2), size: 3.5, sizeAttenuation: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.ringPts.frustumCulled = false;
    this.ringPts.renderOrder = -7;
    this.group.add(this.ringPts);
    this.ringN = n;
  }

  updateRing() {
    const v = this.view, la = v.info.lat * D2R, lo = v.info.lon * D2R;
    // Earth-fixed basis: x = lon 0, y = north, -z = lon 90°E
    const U = new THREE.Vector3(Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo));
    const E = new THREE.Vector3(-Math.sin(lo), 0, -Math.cos(lo));
    const N = new THREE.Vector3().crossVectors(U, E);
    const obs = U.clone().multiplyScalar(R + v.pos.y);
    const p = new THREE.Vector3(), out = this.ringPts.geometry.attributes.position, dist = v.camera.far * 0.8;
    for (let i = 0; i < this.ringN; i++) {
      const a = (i / this.ringN) * Math.PI * 2;
      p.set(Math.cos(a), 0, -Math.sin(a)).multiplyScalar(R + 600000).sub(obs);
      // hidden if the line of sight passes through the planet first
      const len = p.length();
      p.normalize();
      const b = obs.dot(p), c = obs.lengthSq() - R * R, disc = b * b - c;
      const below = disc > 0 && -b - Math.sqrt(disc) > 0 && -b - Math.sqrt(disc) < len;
      const x = p.dot(E), y = p.dot(U), z = -p.dot(N);
      out.setXYZ(i, below ? 0 : x * dist, below ? -1e7 : y * dist, below ? 0 : z * dist);
    }
    out.needsUpdate = true;
  }

  // ---------------- per frame
  update(dt, ctx) {
    const v = this.view, u = this.uniforms;
    u.uTime.value += dt;
    if ((this.ringAcc = (this.ringAcc ?? 99) + dt) > 1) { this.ringAcc = 0; this.updateRing(); }
    // elevator anchor + climbers
    ctx.project(ELEVATOR.lat, ELEVATOR.lon, this.elevator.position);
    this.elevator.position.y = 0;
    const d = Math.hypot(this.elevator.position.x - v.camera.position.x, this.elevator.position.z - v.camera.position.z);
    this.elevator.visible = d < v.camera.far * 1.5;
    this.elevator.position.y = -(d * d) / (2 * R);
    this.tether.rotation.set(0, Math.atan2(v.camera.position.x - this.elevator.position.x, v.camera.position.z - this.elevator.position.z), 0);
    for (const s of this.climbers) {
      const k = (s.userData.phase + u.uTime.value * 0.004) % 1;
      s.position.y = 2000 + k * (ELEVATOR.height - 4000);
      s.scale.setScalar(600 + d * 0.01);
    }
    this.ringPts.position.copy(v.camera.position);
    this.ringPts.material.opacity = 0.35 + 0.65 * (1 - ctx.day * 0.6);
  }
}
