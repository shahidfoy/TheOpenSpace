import * as THREE from 'three';
import { loadKitFile } from './streetKit.js';
import { glowMaterial } from './osmShaders.js';
import { LANDMARKS } from '../../data/landmarks.js';

// LANDMARKS: the Eiffel Tower, Tokyo Tower, Big Ben... at their real places, in place of the boxes the map's
// building parts make of them (the worker leaves those parts out). Drawn from far away, so they stand on the
// skyline as you come into a city; floodlit at night in their own colours. Models: blender/build_landmarks.py.
const D2R = Math.PI / 180;

export class Landmarks {
  constructor(layer, U, ramp) {
    this.layer = layer;
    this.U = U;
    this.ramp = ramp;
    this.kit = null;
    this.loading = false;
    this.glow = glowMaterial(U, ramp);
    this.items = LANDMARKS.map((L) => ({ L, g: null, mat: null, origin: null, t: 0 }));
  }

  make(it) {
    const A = this.kit?.[it.L.id];
    if (!A) return;
    const g = new THREE.Group();
    g.name = `landmark-${it.L.id}`;
    // (the glow material's emissive follows each part's own colour: lit, the lattice still reads girder by girder)
    it.mat = glowMaterial(this.U, this.ramp);
    it.mat.name = 'osm-landmark';
    it.mat.emissive.set(it.L.flood ?? 0xffffff);
    it.mat.emissiveIntensity = 0;
    for (const [k, mat] of [['base', it.mat], ['tint', it.mat], ['glow', this.glow]]) {
      if (!A[k]) continue;
      const m = new THREE.Mesh(A[k], mat);
      m.castShadow = k === 'base';
      m.receiveShadow = true;
      m.frustumCulled = false; // (the shader bends it with the Earth's curve: its own bounds don't know that)
      g.add(m);
    }
    g.rotation.y = -it.L.heading * D2R;
    this.layer.group.add(g);
    it.g = g;
  }

  // lat, lon: where you are; night 0..1
  update(dt, lat, lon, night) {
    const cl = Math.cos(lat * D2R);
    for (const it of this.items) {
      const { L } = it;
      const d = Math.hypot((L.lat - lat) * 111195, (L.lon - lon) * 111195 * cl);
      const want = d < L.far;
      if (want && !this.kit) {
        if (!this.loading) {
          this.loading = true;
          loadKitFile('landmarks.glb').then((k) => { this.kit = k; }).catch((e) => console.warn('landmarks failed to load', e));
        }
        continue;
      }
      if (want && !it.g) this.make(it);
      if (!it.g) continue;
      it.g.visible = want;
      if (!want) continue;
      // placed on the ground; again now and then, as finer terrain arrives and when the scene's origin moves
      it.t -= dt;
      if (it.origin !== this.layer.view.origin || it.t <= 0) {
        const p = new THREE.Vector3();
        this.layer.geo.project(L.lat, L.lon, p);
        it.g.position.set(p.x, this.layer.view.groundHeight(L.lat, L.lon) ?? 0, p.z);
        it.origin = this.layer.view.origin;
        it.t = 2;
      }
      it.mat.emissiveIntensity = (L.lit ?? 1) * night;
    }
    this.glow.emissiveIntensity = 0.25 + 2.2 * night;
  }
}
