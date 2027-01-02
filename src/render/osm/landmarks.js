import * as THREE from 'three';
import { plateauAt } from '../../data/plateau.js';
import { lean } from '../lean.js';
import { loadKitFile } from './streetKit.js';
import { glassMaterial, glowMaterial, groundMarkMaterial, poolMaterial, roadMaterial, structMaterial, wireMaterial } from './osmShaders.js';
import { LANDMARKS } from '../../data/landmarks.js';
import { gateTower } from './overRoad.js';
import { ohashiJunction } from './ohashi.js';
import { shinagawaStation } from './shinagawaStation.js';
import { FlyerWheel } from './flyer.js';
import { ShibuyaGreen } from './shibuyaGreen.js';
import { vegKit, loadVeg } from './vegetation.js';

// LANDMARKS: the Eiffel Tower, Tokyo Tower, Big Ben... at their real places, in place of the boxes the map's
// building parts make of them (the worker leaves those parts out). Drawn from far away, so they stand on the
// skyline as you come into a city; floodlit at night in their own colours. Models: blender/build_landmarks.py.
const D2R = Math.PI / 180;
const KIT = 'landmarks.glb', SIZE = new THREE.Vector2();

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

// the nearest point of a line [x, z, height] to (x, z): how far off it is, and the line's height there
function along(way, x, z) {
  let d = Infinity, y = 0;
  for (let i = 0; i + 1 < way.length; i++) {
    const a = way[i], b = way[i + 1], ex = b[0] - a[0], ez = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1)));
    const q = (a[0] + ex * t - x) ** 2 + (a[1] + ez * t - z) ** 2;
    if (q < d) { d = q; y = a[2] + (b[2] - a[2]) * t; }
  }
  return { d: Math.sqrt(d), y };
}

export class Landmarks {
  constructor(layer, U, ramp) {
    this.layer = layer;
    this.U = U;
    this.ramp = ramp;
    this.kits = {}; // each region's models by file: null while they load, fetched when you first come near one
    this.glow = glowMaterial(U, ramp);
    this.plain = glowMaterial(U, ramp); // (the same, unlit: overRoad.js's toll gates)
    this.plain.emissiveIntensity = 0;
    this.paint = Object.assign(glowMaterial(U, ramp), { emissiveIntensity: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }); // (the same again, lying on a street: stationCross.js)
    // (inside a PLATEAU zone the surveyed buildings stand there instead: their skins would not fit them)
    this.items = LANDMARKS.filter((L) => !plateauAt(L.lat, L.lon)).map((L) => ({ L, g: null, mat: null, origin: null, t: 0 })).concat(layer.cuts.items());
    this.feed = null; // (made when the first landmark with a screen is)
  }

  // one drawn here instead, round the road as its tile has it (overRoad.js): again when the road has come out elsewhere
  drawn(it) {
    if (it.L.id === 'ohashi') { // (once, when its garden's plants are here)
      if (it.g) return null;
      loadVeg();
      return vegKit() && this.layer.props ? ohashiJunction() : null;
    }
    if (it.L.id === 'shinagawa') { // (again when the tracks under it have come out elsewhere)
      loadVeg(); if (!vegKit() || !this.layer.props) return null; // (the trees on its square)
      const A = shinagawaStation(this.layer, this.struct ||= structMaterial(this.U, this.ramp), it.g ? it.road : null);
      if (A) { it.road = A.sum; it.built?.dispose(); it.built = A; it.L.blocks = A.blocks; }
      return A;
    }
    if (it.L.cut) return this.layer.cuts.model(it); // (a highway's trench, and what stands over it: roadCut.js)
    const { L } = it, W = this.layer.roadsAt(L.lat, L.lon), foot = this.layer.view.groundHeight(L.lat, L.lon);
    if (!W || foot == null) return null;
    const sum = W.lines.reduce((s, q) => { if (!q.riseY || !/^(motorway|trunk)$/.test(q.cls)) return s; for (let i = 0; i < q.riseY.length; i++) if (Math.hypot(q.pts[i * 2] - W.x, q.pts[i * 2 + 1] - W.z) < 60) s += q.riseY[i] * (1 + i * 0.01); return s; }, foot);
    if (it.g && Math.abs(sum - it.road) < 0.1) return null;
    it.road = sum;
    return gateTower(W.lines, W.ground, W.S, W.x, W.z, foot);
  }

  make(it) {
    const A = it.L.drawn ? this.drawn(it) : this.kits[it.L.kit || KIT]?.[it.L.id];
    if (!A) return;
    if (A.solid) it.L.solid = A.solid;
    const g = new THREE.Group();
    g.name = `landmark-${it.L.id}`;
    // (the glow material's emissive follows each part's own colour: lit, the lattice still reads girder by girder)
    it.mat = glowMaterial(this.U, this.ramp);
    it.mat.name = 'osm-landmark';
    it.mat.emissive.set(it.L.flood ?? 0xffffff);
    it.mat.emissiveIntensity = 0;
    if (A.screen && !this.feed) this.feed = new ScreenFeed();
    for (const [k, mat] of [['base', it.mat], ['tint', it.mat], ['glow', this.glow], ['night', this.glow], ['road', A.road && (this.floor ||= roadMaterial(this.U, this.ramp, true))], ['mark', A.mark && (this.paint ||= groundMarkMaterial(this.U, this.ramp, { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, emissive: 0xffe2bc, emissiveIntensity: 0 }, 'plt-mark'))], ['pool', this.pool ||= poolMaterial(this.U)], ['screen', this.feed?.mat], ['glass', A.glass && (this.glass ||= glassMaterial(this.U, this.ramp))]]) {
      if (!A[k]) continue;
      const m = new THREE.Mesh(it.L.drape ? A[k].clone() : A[k], mat);
      m.castShadow = k === 'base' && !it.L.skin; // (a skin's building casts the shadow already)
      m.receiveShadow = k !== 'pool' && k !== 'glass';
      m.frustumCulled = false; // (the shader bends it with the Earth's curve: its own bounds don't know that)
      g.add(m);
      if (k === 'night') it.night = m; // (light that is off by day: roadCut.js)
      if (k === 'road') { m.name = 'cut-floor'; m.renderOrder = 1; }
      if (k === 'mark') { m.name = 'cut-mark'; m.renderOrder = 2; }
      if (k === 'pool') { it.pool = m; m.renderOrder = 4; }
      if (k === 'glass') m.renderOrder = 5;
    }
    for (const m of A.meshes || []) g.add(m); // (made with its own materials: shinagawaStation.js)
    // parts too fine to draw from afar (a suspension bridge's hangers break up into dots): <id>_near is drawn close
    // to, the sparser and stouter <id>_far from further off, neither from miles away
    it.fine = ['near', 'far'].map((k) => {
      const F = !it.L.drawn && this.kits[it.L.kit || KIT][`${it.L.id}_${k}`]?.base;
      if (!F) return null;
      if (!it.wire) { it.wire = wireMaterial(this.U, this.ramp); it.wire.emissive.copy(it.mat.emissive); }
      const m = new THREE.Mesh(F, it.wire);
      m.onBeforeRender = (r) => { it.wire.px.value = 1 / r.getDrawingBufferSize(SIZE).y; };
      m.frustumCulled = m.visible = false;
      g.add(m);
      return m;
    });
    if (it.L.wheel) g.add((it.wheel = this.wheel = new FlyerWheel(this, it, this.kits[it.L.kit])).group);
    if (A.plants) { it.green = new ShibuyaGreen({ prop: this.plain }, this.layer.props.foliage(), this.layer.view.app?.quality, A.plants); g.add(it.green.group); }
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
    const { path } = it.L, p0 = it.g.children[0].geometry.attributes.position;
    let sum = 0;
    if (path) { it.way = this.ridge(it.L, at); it.way.forEach((q, k) => { sum += q[2] * (1 + (k % 7) * 0.1); }); }
    else for (let k = 0; k < 40; k++) { const i = Math.floor((k * p0.count) / 40); sum += at(p0.getX(i), p0.getZ(i)) * (1 + k * 0.1); }
    if (Math.abs(sum - (it.sum ?? Infinity)) < 0.05) return;
    it.sum = sum;
    const seen = new Map(); // (corners shared by many triangles: the ground looked up once each)
    for (const m of it.g.children) {
      const p = m.geometry.attributes.position, flat = (it.flat ||= new Map()).get(m) || p.array.slice();
      it.flat.set(m, flat);
      for (let i = 0; i < p.count; i++) {
        const x = flat[i * 3], z = flat[i * 3 + 2], key = `${x.toFixed(1)},${z.toFixed(1)}`;
        let y = seen.get(key);
        if (y == null) seen.set(key, (y = path ? along(it.way, x, z).y : at(x, z)));
        p.array[i * 3 + 1] = flat[i * 3 + 1] + y;
      }
      p.needsUpdate = true;
    }
  }

  // a wall's line over the hills: [x, z, height], eased from one rise to the next, and level through each of its towers
  ridge(L, at) {
    let h = L.path.map(([e, n]) => at(e, -n));
    for (let k = 0; k < 2; k++) h = h.map((v, i) => (h[Math.max(0, i - 1)] + 2 * v + h[Math.min(h.length - 1, i + 1)]) / 4);
    const way = L.path.map(([e, n], i) => [e, -n, h[i]]);
    for (const [e, n, r] of L.level || []) {
      const { y } = along(way, e, -n);
      for (const q of way) { const t = (Math.hypot(q[0] - e, q[1] + n) - r) / 12; if (t < 1) q[2] = y + (q[2] - y) * Math.max(0, t); }
    }
    return way;
  }

  // the wall as one long collider down both its sides: its top is its walkway, under your feet wherever you are on it
  wayCollider(it, x, z) {
    const { x: ox, y: oy, z: oz } = it.g.position, { width: w, height: h } = it.L.wall;
    if (!it.long) {
      const L = [], R = [];
      it.way.forEach((q, i) => {
        const a = it.way[Math.max(0, i - 1)], b = it.way[Math.min(it.way.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const nx = (-(b[1] - a[1]) / l) * w / 2, nz = ((b[0] - a[0]) / l) * w / 2;
        L.push([q[0] + nx + ox, q[1] + nz + oz]); R.push([q[0] - nx + ox, q[1] - nz + oz]);
      });
      const poly = Float32Array.from(L.concat(R.reverse()).flat()), box = new THREE.Box3();
      for (let i = 0; i < poly.length; i += 2) box.expandByPoint(new THREE.Vector3(poly[i], 0, poly[i + 1]));
      it.long = { kind: 'solid', poly, roof: (px, pz) => oy + along(it.way, px - ox, pz - oz).y + h, min: box.min, max: box.max };
    }
    // (up and down hills it has no one top: the one beside you)
    const y = oy + along(it.way, x - ox, z - oz).y;
    it.long.min.y = y - 40; it.long.max.y = y + h;
    return it.long;
  }

  // the landmarks' solid parts within r of scene (x, z), appended to out, in the form of the map's building colliders
  collidersNear(x, z, r, out) {
    for (const it of this.items) {
      if (!it.g?.visible) continue;
      if (it.way && along(it.way, x - it.g.position.x, z - it.g.position.z).d < r + 10) out.push(this.wayCollider(it, x, z));
      if (it.L.blocks && it.d < 1200) this.blocksNear(it, x, z, r, out);
      if (!it.L.solid) continue;
      if (it.reach && Math.hypot(x - it.g.position.x, z - it.g.position.z) > it.reach + r) continue;
      if (!it.cols) {
        it.reach = Math.max(...it.L.solid.map(([a, b, w, dp]) => Math.hypot(a, b) + w + dp));
        const { x: ox, y: oy, z: oz } = it.g.position, th = it.g.rotation.y, c = Math.cos(th), s = Math.sin(th);
        const solid = it.L.solid.length;
        it.cols = it.L.solid.concat(it.L.rails || []).map(([px, py, w, dp, h, lo = -6, turn = 0], i) => {
          const rail = i >= solid;
          const ct = Math.cos(turn * D2R), st = Math.sin(turn * D2R);
          const ring = dp ? [[-w / 2, -dp / 2], [w / 2, -dp / 2], [w / 2, dp / 2], [-w / 2, dp / 2]]
            : Array.from({ length: 12 }, (_, i) => [w * Math.cos(i * Math.PI / 6), w * Math.sin(i * Math.PI / 6)]);
          const poly = Float32Array.from(ring.flatMap(([a, b]) => { const X = px + a * ct + b * st, Z = -(py - a * st + b * ct); return [ox + X * c + Z * s, oz - X * s + Z * c]; }));
          let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
          for (let k = 0; k < poly.length; k += 2) { x0 = Math.min(x0, poly[k]); x1 = Math.max(x1, poly[k]); z0 = Math.min(z0, poly[k + 1]); z1 = Math.max(z1, poly[k + 1]); }
          return { kind: rail ? 'rail' : 'solid', fence: rail, poly, roof: () => (rail ? null : oy + h), min: new THREE.Vector3(x0, oy + lo, z0), max: new THREE.Vector3(x1, oy + h, z1) };
        });
      }
      for (const b of it.cols) if (x > b.min.x - r && x < b.max.x + r && z > b.min.z - r && z < b.max.z + r) out.push(b);
    }
    return out;
  }

  // a building's many small solid parts (its floor in strips, every step: { ring [x, z, …], lo, h }), by 16 m squares
  blocksNear(it, x, z, r, out) {
    const { x: ox, y: oy, z: oz } = it.g.position, C = 16;
    if (!it.grid) {
      it.grid = new Map();
      for (const { ring, lo, h } of it.L.blocks) {
        const poly = Float32Array.from(ring, (v, i) => v + (i % 2 ? oz : ox)); let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
        for (let k = 0; k < poly.length; k += 2) { x0 = Math.min(x0, poly[k]); x1 = Math.max(x1, poly[k]); z0 = Math.min(z0, poly[k + 1]); z1 = Math.max(z1, poly[k + 1]); }
        const b = { kind: 'solid', poly, roof: () => oy + h, min: new THREE.Vector3(x0, oy + lo, z0), max: new THREE.Vector3(x1, oy + h, z1) }, k = `${Math.floor(((x0 + x1) / 2 - ox) / C)},${Math.floor(((z0 + z1) / 2 - oz) / C)}`;
        it.grid.has(k) ? it.grid.get(k).push(b) : it.grid.set(k, [b]);
      }
    }
    const R = r + 40, f = (v, o) => Math.floor((v - o) / C); // (40 m: half of the longest part)
    for (let i = f(x - R, ox); i <= f(x + R, ox); i++) for (let j = f(z - R, oz); j <= f(z + R, oz); j++) for (const b of it.grid.get(`${i},${j}`) || []) if (x > b.min.x - r && x < b.max.x + r && z > b.min.z - r && z < b.max.z + r) out.push(b);
  }

  // ON A PHONE only what is near: a file holds the landmarks of half the world, 40 MB of them. What has been left out of one
  // (this.short) is fetched again if you ever get there
  trim(file) {
    const K = this.kits[file];
    if (!K || !lean()) return;
    for (const it of this.items) {
      const { L } = it;
      if (L.drawn || (L.kit || KIT) !== file || !(it.d > L.far + 50000) || !K[L.id]) continue;
      if (it.g) { this.layer.group.remove(it.g); it.g.traverse((o) => o.geometry?.dispose()); it.mat.dispose(); it.wire?.dispose(); it.g = it.wheel = it.wire = it.night = it.pool = it.flat = it.cols = it.long = it.origin = it.sum = null; it.fine = []; }
      for (const k of ['', '_near', '_far']) delete K[L.id + k];
      ((this.short ||= {})[file] ||= new Set()).add(L.id);
    }
  }

  // lat, lon: where you are; night 0..1
  update(dt, lat, lon, night, hour = 12) {
    let screens = false;
    if ((this.trimT = (this.trimT || 0) - dt) < 0) { this.trimT = 10; for (const f in this.kits) this.trim(f); }
    const cl = Math.cos(lat * D2R);
    for (const it of this.items) {
      const { L } = it;
      const d = Math.hypot((L.lat - lat) * 111195, (L.lon - lon) * 111195 * cl);
      const want = d < L.far;
      const file = L.kit || KIT;
      it.d = d;
      if (want && this.short?.[file]?.has(L.id) && this.kits[file]) { delete this.kits[file]; delete this.short[file]; }
      if (want && !L.drawn && !this.kits[file]) {
        if (!(file in this.kits)) {
          this.kits[file] = null;
          loadKitFile(file).then((k) => { this.kits[file] = k; this.trim(file); }).catch((e) => console.warn('landmarks failed to load', file, e));
        }
        continue;
      }
      if (want && !it.g) this.make(it);
      if (!it.g) continue;
      it.g.visible = want;
      if (!want) continue;
      // placed on the ground; again now and then, as finer terrain arrives and when the scene's origin moves
      it.t -= dt;
      if (L.drawn && it.t <= 0) { // (its road settled again meanwhile: drawn afresh round it)
        const old = it.g, mat = it.mat; this.make(it);
        if (it.g !== old) { this.layer.group.remove(old); old.traverse((o) => o.geometry?.dispose()); mat.dispose(); it.origin = null; it.g.visible = true; }
      }
      if (it.origin !== this.layer.view.origin || it.t <= 0) {
        const p = new THREE.Vector3();
        this.layer.geo.project(L.lat, L.lon, p);
        it.g.position.set(p.x, L.foot ?? this.layer.view.groundHeight(L.lat, L.lon) ?? 0, p.z);
        it.origin = this.layer.view.origin;
        it.t = 2;
        it.cols = null; it.long = null;
        if (L.blocks && !(it.gridAt?.equals(it.g.position) && it.gridOf === L.blocks)) { it.grid = null; it.gridOf = L.blocks; (it.gridAt ||= new THREE.Vector3()).copy(it.g.position); }
        if (L.drape) this.drape(it);
      }
      it.built?.live.update(hour);
      it.wheel?.update(dt, night, d);
      it.green?.update((lon - L.lon) * 111195 * cl, (L.lat - lat) * 111195);
      it.mat.emissiveIntensity = (L.lit ?? 1) * night;
      if (it.night) it.night.visible = night > 0.25;
      if (it.pool) it.pool.visible = night > 0.05;
      if (it.wire) it.wire.emissiveIntensity = it.mat.emissiveIntensity;
      if (it.fine[0]) { // (from the nearest point of a long bridge, not from its middle)
        const e = (lon - L.lon) * 111195 * cl, n = (lat - L.lat) * 111195, s = Math.sin(L.heading * D2R), c = Math.cos(L.heading * D2R);
        const half = L.deck?.half ?? 0, along = e * s + n * c, off = Math.hypot(e * c - n * s, Math.max(0, Math.abs(along) - half));
        it.fine[0].visible = off < 220;
        if (it.fine[1]) it.fine[1].visible = off >= 220 && off < 3000;
      }
      screens ||= !L.drawn && !!this.kits[file][L.id]?.screen && d < 1500;
    }
    if (screens && this.feed) this.feed.update(dt, hour);
    this.glow.emissiveIntensity = 0.25 + 2.2 * night;
    if (this.pool) this.pool.opacity = 0.15 * night;
    if (this.paint) this.paint.emissiveIntensity = 0.16 * night;
  }
}
