import * as THREE from 'three';
import { plateauAt } from '../../data/plateau.js';
import { loadKitFile } from './streetKit.js';
import { glowMaterial } from './osmShaders.js';
import { LANDMARKS } from '../../data/landmarks.js';

// LANDMARKS: the Eiffel Tower, Tokyo Tower, Big Ben... at their real places, in place of the boxes the map's
// building parts make of them (the worker leaves those parts out). Drawn from far away, so they stand on the
// skyline as you come into a city; floodlit at night in their own colours. Models: blender/build_landmarks.py.
const D2R = Math.PI / 180;
const KIT = 'landmarks.glb';

// THE BIG SCREENS: the game's own animated graphics (no real adverts or brands), one canvas shared by every screen,
// redrawn a few times a second: bold title cards, a planet, a clock, sweeping stripes
const SCENES = 4, SCENE_S = 5;
class ScreenFeed {
  constructor() {
    this.c = document.createElement('canvas');
    this.c.width = 384; this.c.height = 528;
    this.x = this.c.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.c);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.mat = new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false, fog: true });
    this.mat.name = 'osm-landmark-screen';
    this.t = 0; this.acc = 1;
  }
  update(dt, hour) {
    this.t += dt; this.acc += dt;
    if (this.acc < 1 / 12) return; // (12 frames a second is plenty for a screen across the street)
    this.acc = 0;
    const { x, c } = this, W = c.width, H = c.height, t = this.t, k = Math.floor(t / SCENE_S) % SCENES, f = (t % SCENE_S) / SCENE_S;
    const bg = [['#0b1630', '#c6ff3d'], ['#2a0b2e', '#ff4f9a'], ['#06222a', '#3de1ff'], ['#2b1405', '#ffb33d']][k];
    x.fillStyle = bg[0]; x.fillRect(0, 0, W, H);
    x.save();
    // diagonal stripes sweeping through, the scene's accent at low strength
    x.globalAlpha = 0.18; x.fillStyle = bg[1];
    for (let i = -6; i < 12; i++) { const o = ((t * 60) % 80) + i * 80; x.beginPath(); x.moveTo(o, 0); x.lineTo(o + 36, 0); x.lineTo(o + 36 - H * 0.5, H); x.lineTo(o - H * 0.5, H); x.fill(); }
    x.globalAlpha = 1;
    x.fillStyle = bg[1]; x.textAlign = 'center'; x.textBaseline = 'middle';
    const ease = Math.min(1, f * 4), slide = (1 - ease) * W;
    if (k === 0) {
      x.font = 'italic 900 78px system-ui, sans-serif';
      ['THE', 'OPEN', 'SPACE'].forEach((s, i) => x.fillText(s, W / 2 + slide * (i % 2 ? -1 : 1), 150 + i * 95));
      x.fillRect(40, 440, (W - 80) * f, 10);
    } else if (k === 1) {
      for (let i = 0; i < 4; i++) { const r = ((f + i / 4) % 1) * 240; x.globalAlpha = 1 - r / 240; x.lineWidth = 10; x.strokeStyle = bg[1]; x.beginPath(); x.arc(W / 2, H / 2, r, 0, 6.283); x.stroke(); }
      x.globalAlpha = 1; x.fillStyle = '#ffffff'; x.font = '900 110px system-ui, sans-serif';
      x.fillText('シブヤ', W / 2 - slide, H / 2);
    } else if (k === 2) {
      const r = 120;
      x.fillStyle = '#1d6fd0'; x.beginPath(); x.arc(W / 2, 220, r, 0, 6.283); x.fill();
      x.fillStyle = '#3fc46a'; for (let i = 0; i < 5; i++) { const a = t * 0.6 + i * 1.3, px = W / 2 + Math.sin(a) * r * 0.7; if (Math.cos(a) > 0) { x.beginPath(); x.ellipse(px, 180 + i * 22, 30 * Math.cos(a), 18, 0, 0, 6.283); x.fill(); } }
      x.strokeStyle = bg[1]; x.lineWidth = 4; x.beginPath(); x.ellipse(W / 2, 220, 170, 40, -0.3, 0, 6.283); x.stroke();
      x.fillStyle = bg[1]; x.font = 'italic 900 56px system-ui, sans-serif'; x.fillText('EDEN ORBIT', W / 2, 440);
    } else {
      const hh = Math.floor(hour), mm = Math.floor((hour % 1) * 60);
      x.font = '900 120px ui-monospace, monospace';
      x.fillText(`${String(hh).padStart(2, '0')}${Math.floor(t * 2) % 2 ? ':' : ' '}${String(mm).padStart(2, '0')}`, W / 2, H / 2 - 20);
      x.font = 'italic 800 40px system-ui, sans-serif'; x.fillStyle = '#ffffff';
      x.fillText('SHIBUYA  LIVE', W / 2 + slide, H / 2 + 90);
    }
    x.restore();
    // scan lines and a soft vignette, so it reads as a screen
    x.fillStyle = 'rgba(0,0,0,0.12)'; for (let y = 0; y < H; y += 4) x.fillRect(0, y, W, 1);
    this.tex.needsUpdate = true;
  }
}

export class Landmarks {
  constructor(layer, U, ramp) {
    this.layer = layer;
    this.U = U;
    this.ramp = ramp;
    this.kits = {}; // each region's models by file: null while they load, fetched when you first come near one
    this.glow = glowMaterial(U, ramp);
    // (inside a PLATEAU zone the surveyed buildings stand there instead: their skins would not fit them)
    this.items = LANDMARKS.filter((L) => !plateauAt(L.lat, L.lon)).map((L) => ({ L, g: null, mat: null, origin: null, t: 0 }));
    this.feed = null; // (made when the first landmark with a screen is)
  }

  make(it) {
    const A = this.kits[it.L.kit || KIT]?.[it.L.id];
    if (!A) return;
    const g = new THREE.Group();
    g.name = `landmark-${it.L.id}`;
    // (the glow material's emissive follows each part's own colour: lit, the lattice still reads girder by girder)
    it.mat = glowMaterial(this.U, this.ramp);
    it.mat.name = 'osm-landmark';
    it.mat.emissive.set(it.L.flood ?? 0xffffff);
    it.mat.emissiveIntensity = 0;
    if (A.screen && !this.feed) this.feed = new ScreenFeed();
    for (const [k, mat] of [['base', it.mat], ['tint', it.mat], ['glow', this.glow], ['screen', this.feed?.mat]]) {
      if (!A[k]) continue;
      const m = new THREE.Mesh(it.L.drape ? A[k].clone() : A[k], mat);
      m.castShadow = k === 'base' && !it.L.skin; // (a skin's building casts the shadow already)
      m.receiveShadow = true;
      m.frustumCulled = false; // (the shader bends it with the Earth's curve: its own bounds don't know that)
      g.add(m);
    }
    // parts too fine to draw from afar (a suspension bridge's hangers break up into dots): <id>_near is drawn close
    // to, the sparser and stouter <id>_far from further off, neither from miles away
    it.fine = ['near', 'far'].map((k) => {
      const F = this.kits[it.L.kit || KIT][`${it.L.id}_${k}`]?.base;
      if (!F) return null;
      const m = new THREE.Mesh(F, it.mat);
      m.frustumCulled = m.visible = false;
      g.add(m);
      return m;
    });
    g.rotation.y = -it.L.heading * D2R;
    this.layer.group.add(g);
    it.g = g;
  }

  // lay a landmark over the ground: each vertex up by what the terrain under it is above the landmark's own point.
  // (Again only where the ground has changed, by a few points of it: finer terrain comes in as you get near.)
  drape(it) {
    const { x: ox, y: oy, z: oz } = it.g.position, th = it.g.rotation.y, c = Math.cos(th), s = Math.sin(th);
    const at = (x, z) => this.layer.view.groundAtXZ(ox + x * c + z * s, oz - x * s + z * c) - oy;
    it.g.updateMatrixWorld();
    let sum = 0;
    const p0 = it.g.children[0].geometry.attributes.position;
    for (let k = 0; k < 40; k++) { const i = Math.floor((k * p0.count) / 40); sum += at(p0.getX(i), p0.getZ(i)) * (1 + k * 0.1); }
    if (Math.abs(sum - (it.sum ?? Infinity)) < 0.05) return;
    it.sum = sum;
    const seen = new Map(); // (corners shared by many triangles: the ground looked up once each)
    for (const m of it.g.children) {
      const p = m.geometry.attributes.position, flat = (it.flat ||= new Map()).get(m) || p.array.slice();
      it.flat.set(m, flat);
      for (let i = 0; i < p.count; i++) {
        const x = flat[i * 3], z = flat[i * 3 + 2], key = `${x.toFixed(1)},${z.toFixed(1)}`;
        let y = seen.get(key);
        if (y == null) seen.set(key, (y = at(x, z)));
        p.array[i * 3 + 1] = flat[i * 3 + 1] + y;
      }
      p.needsUpdate = true;
    }
  }

  // the landmarks' solid parts within r of scene (x, z), appended to out, in the form of the map's building colliders
  collidersNear(x, z, r, out) {
    for (const it of this.items) {
      if (!it.g?.visible || !it.L.solid) continue;
      if (!it.cols) {
        const { x: ox, y: oy, z: oz } = it.g.position, th = it.g.rotation.y, c = Math.cos(th), s = Math.sin(th);
        it.cols = it.L.solid.map(([px, py, w, dp, h, lo = -6]) => {
          const ring = dp ? [[-w / 2, -dp / 2], [w / 2, -dp / 2], [w / 2, dp / 2], [-w / 2, dp / 2]]
            : Array.from({ length: 12 }, (_, i) => [w * Math.cos(i * Math.PI / 6), w * Math.sin(i * Math.PI / 6)]);
          const poly = Float32Array.from(ring.flatMap(([a, b]) => { const X = px + a, Z = -(py + b); return [ox + X * c + Z * s, oz - X * s + Z * c]; }));
          let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
          for (let k = 0; k < poly.length; k += 2) { x0 = Math.min(x0, poly[k]); x1 = Math.max(x1, poly[k]); z0 = Math.min(z0, poly[k + 1]); z1 = Math.max(z1, poly[k + 1]); }
          return { kind: 'solid', poly, roof: () => oy + h, min: new THREE.Vector3(x0, oy + lo, z0), max: new THREE.Vector3(x1, oy + h, z1) };
        });
      }
      for (const b of it.cols) if (x > b.min.x - r && x < b.max.x + r && z > b.min.z - r && z < b.max.z + r) out.push(b);
    }
    return out;
  }

  // lat, lon: where you are; night 0..1
  update(dt, lat, lon, night, hour = 12) {
    let screens = false;
    const cl = Math.cos(lat * D2R);
    for (const it of this.items) {
      const { L } = it;
      const d = Math.hypot((L.lat - lat) * 111195, (L.lon - lon) * 111195 * cl);
      const want = d < L.far;
      const file = L.kit || KIT;
      if (want && !this.kits[file]) {
        if (!(file in this.kits)) {
          this.kits[file] = null;
          loadKitFile(file).then((k) => { this.kits[file] = k; }).catch((e) => console.warn('landmarks failed to load', file, e));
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
        it.cols = null;
        if (L.drape) this.drape(it);
      }
      it.mat.emissiveIntensity = (L.lit ?? 1) * night;
      if (it.fine[0]) { // (from the nearest point of a long bridge, not from its middle)
        const e = (lon - L.lon) * 111195 * cl, n = (lat - L.lat) * 111195, s = Math.sin(L.heading * D2R), c = Math.cos(L.heading * D2R);
        const half = L.deck?.half ?? 0, along = e * s + n * c, off = Math.hypot(e * c - n * s, Math.max(0, Math.abs(along) - half));
        it.fine[0].visible = off < 220;
        if (it.fine[1]) it.fine[1].visible = off >= 220 && off < 3000;
      }
      screens ||= !!this.kits[file][L.id]?.screen && d < 1500;
    }
    if (screens && this.feed) this.feed.update(dt, hour);
    this.glow.emissiveIntensity = 0.25 + 2.2 * night;
  }
}
