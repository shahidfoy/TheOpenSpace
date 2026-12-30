import * as THREE from 'three';
import { lean } from '../lean.js';

// WHERE THE MEADOW HAS BEEN WALKED ON. A small map of the ground round you, ten centimetres to a square, that every plant reads
// (wilds.js): which way the stems there are pushed over, and how flat they lie. A step parts them; when it has gone they spring
// back, swing past and settle, and the track you made fades over some seconds. The map goes with you, wrapping round on itself.

export const SPAN = 12.8, FOOT = { value: new THREE.Vector3(0, -99, 0) }, TREAD = { value: null };
export class Tread {
  constructor() {
    const n = (this.n = lean() ? 64 : 128); this.c = SPAN / n; this.s = new Float32Array(n * n * 5); this.live = 0; this.at = null; // (each square: push x, z, its speed x, z, flatness)
    this.px = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) this.px.set([127, 127, 0, 255], i * 4);
    const t = (this.tex = new THREE.DataTexture(this.px, n, n)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; TREAD.value = t;
  }
  // somebody's foot or flank there, going (vx, vz): r how wide, k how heavy
  press(x, z, r, k, vx = 0, vz = 0, dt = 1 / 60) {
    const { n, c, s } = this, q = 1 - Math.exp(-dt * 16), v = Math.hypot(vx, vz), sp = Math.min(1, v / 5); this.live = 7;
    for (let j = Math.floor((z - r) / c); j <= (z + r) / c; j++) for (let i = Math.floor((x - r) / c); i <= (x + r) / c; i++) {
      const dx = (i + 0.5) * c - x, dz = (j + 0.5) * c - z, d = Math.hypot(dx, dz); if (d > r) continue;
      const w = k * (1 - (d / r) ** 2), o = ((((j % n) + n) % n) * n + (((i % n) + n) % n)) * 5, m = d || 1, tx = w * ((dx / m) * 0.85 + (v ? vx / v : 0) * sp * 0.7), tz = w * ((dz / m) * 0.85 + (v ? vz / v : 0) * sp * 0.7);
      s[o] += (tx - s[o]) * q; s[o + 1] += (tz - s[o + 1]) * q; s[o + 2] = s[o + 3] = 0; s[o + 4] = Math.max(s[o + 4], w * Math.min(1, 1.5 - (d / r) * 1.4));
    }
  }
  // the map's middle moves to (x, z): what comes in at its edge has not been walked on
  follow(x, z) {
    const { n, c, s } = this, a = [Math.floor(x / c), Math.floor(z / c)], b = this.at; this.at = a; if (!b) return;
    for (const ax of [0, 1]) { const go = a[ax] - b[ax]; if (Math.abs(go) >= n) { s.fill(0); return; } for (let q = 0; q < Math.abs(go); q++) { const e = go > 0 ? b[ax] + q + n / 2 : b[ax] - q - 1 - n / 2, i = ((e % n) + n) % n; for (let j = 0; j < n; j++) { const o = (ax ? i * n + j : j * n + i) * 5; s.fill(0, o, o + 5); } } }
  }
  step(dt) {
    if (this.live <= 0) return; this.live -= dt; const { s, px } = this, h = Math.min(dt, 1 / 30), f = Math.exp(-h * 0.42), last = this.live <= 0;
    for (let o = 0, p = 0; o < s.length; o += 5, p += 4) {
      if (last) s.fill(0, o, o + 5); else if (s[o] || s[o + 1] || s[o + 4]) { for (const q of [o, o + 1]) { s[q + 2] += (-26 * s[q] - 3.1 * s[q + 2]) * h; s[q] += s[q + 2] * h; } s[o + 4] = s[o + 4] < 0.01 ? 0 : s[o + 4] * f; }
      px[p] = 127 + Math.max(-1, Math.min(1, s[o])) * 127; px[p + 1] = 127 + Math.max(-1, Math.min(1, s[o + 1])) * 127; px[p + 2] = Math.min(1, s[o + 4]) * 255;
    }
    this.tex.needsUpdate = true;
  }
}

// what a stride throws up: cut blades and petals, turning over as they fall
export class Chaff {
  constructor(S) {
    const n = (this.n = lean() ? 26 : 60); this.p = new Float32Array(n * 3).fill(-99); this.v = new Float32Array(n * 3); this.a = new Float32Array(n * 2); this.i = 0; this.left = 0;
    const g = (this.g = new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('aL', new THREE.BufferAttribute(this.a, 2)); // (life; which one it is)
    const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
      vertexShader: 'attribute vec2 aL; varying vec2 vL; varying float vR; void main(){ vL = aL; vR = aL.y * 40.0 + aL.x * (6.0 + aL.y * 7.0); vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = aL.x <= 0.0 ? 0.0 : min(26.0, (34.0 + 26.0 * aL.y) / -mv.z); }',
      fragmentShader: 'varying vec2 vL; varying float vR; void main(){ vec2 q = (gl_PointCoord - 0.5) * 2.0; q = mat2(cos(vR), sin(vR), -sin(vR), cos(vR)) * q; bool petal = vL.y > 0.72; q.y *= (petal ? 1.7 : 4.2) + 2.0 * abs(sin(vR * 0.7)); if (vL.x <= 0.0 || dot(q, q) > 1.0) discard; vec3 c = petal ? mix(vec3(1.0, 0.62, 0.78), vec3(1.0, 0.86, 0.9), q.x * 0.5 + 0.5) : mix(vec3(0.13, 0.30, 0.08), vec3(0.42, 0.62, 0.18), q.x * 0.5 + 0.5); gl_FragColor = vec4(c, min(1.0, vL.x * 3.0));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
    m.frustumCulled = false; m.name = 'chaff'; S.add(m);
  }
  burst(x, y, z, n, vx, vz) { for (let q = 0; q < n; q++) { const i = (this.i = (this.i + 1) % this.n), a = Math.random() * 6.283, r = 0.06 + Math.random() * 0.16; this.p.set([x + Math.cos(a) * r, y + 0.1 + Math.random() * 0.25, z + Math.sin(a) * r], i * 3); this.v.set([Math.cos(a) * 0.55 + vx * 0.22, 0.7 + Math.random() * 1.1, Math.sin(a) * 0.55 + vz * 0.22], i * 3); this.a.set([1, Math.random()], i * 2); } this.floor = y; this.left = 2; }
  step(dt) {
    if (this.left <= 0) return; this.left -= dt; const d = Math.exp(-dt * 2.4);
    for (let i = 0; i < this.n; i++) if (this.a[i * 2] > 0) { const k = i * 3; this.v[k] *= d; this.v[k + 2] *= d; this.v[k + 1] = Math.max(-0.7, this.v[k + 1] - 3.4 * dt); for (let q = 0; q < 3; q++) this.p[k + q] += this.v[k + q] * dt; this.a[i * 2] = this.left <= 0 ? 0 : this.a[i * 2] - dt * 0.62; if (this.p[k + 1] < this.floor + 0.02) this.p[k + 1] = this.floor + 0.02; }
    this.g.attributes.position.needsUpdate = this.g.attributes.aL.needsUpdate = true;
  }
}
