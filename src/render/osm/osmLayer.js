import * as THREE from 'three';

// REAL BUILDINGS AND ROADS from OpenStreetMap (© OpenStreetMap contributors), cut into vector tiles by
// OpenMapTiles and served free by OpenFreeMap. Near the ground the game streams the z14 tiles around
// you (each ~2.4 km at the equator, less toward the poles), a worker extrudes every building to its
// mapped height (or a guess where none is mapped) and lays every road, track and railway as a ribbon.
// Here on the main thread each tile is draped on the terrain (heights from the same AWS tiles the
// ground uses), placed in the floating-origin frame and bent with the same planetary curvature as the
// terrain shader. Walls get a window texture that lights up after dark.

export const OSM_CREDIT = 'Buildings & roads: © OpenStreetMap contributors (ODbL) · OpenMapTiles · OpenFreeMap';
const Z = 14, N = 2 ** Z;
const SHOW_AGL = 9000; // only near the ground
const NEAR_AGL = 2500; // below this, a 5 x 5 ring instead of 3 x 3
const MAX_INFLIGHT = 4;
const CIRC = 40075016.686;

// ---------------------------------------------------------------- shared textures
function facadeTextures() {
  const S = 512, C = 64; // 8 x 8 cells: one bay (3.5 m) by one floor (3.4 m) each
  const wall = document.createElement('canvas'), lit = document.createElement('canvas');
  wall.width = wall.height = lit.width = lit.height = S;
  const g = wall.getContext('2d'), e = lit.getContext('2d');
  g.fillStyle = '#cfcac1'; g.fillRect(0, 0, S, S);
  e.fillStyle = '#000'; e.fillRect(0, 0, S, S);
  let seed = 7;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
    const x = i * C, y = j * C;
    // floor slab line
    g.fillStyle = '#c9c4ba'; g.fillRect(x, y + C - 5, C, 5);
    // window
    const shade = 40 + r() * 40;
    g.fillStyle = `rgb(${shade * 0.8},${shade * 0.95},${shade * 1.15})`;
    g.fillRect(x + 12, y + 12, C - 24, C - 26);
    g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x + 12, y + 12, (C - 24) * 0.45, C - 26);
    if (r() < 0.26) {
      const w = r();
      e.fillStyle = w < 0.6 ? `rgb(255,${200 + r() * 40},${120 + r() * 50})` : w < 0.85 ? '#cfe4ff' : '#ffeacc';
      e.fillRect(x + 12, y + 12, C - 24, C - 26);
    }
  }
  const mk = (c, srgb) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1 / 28, 1 / 27.2); // uv is in metres along / up the facade
    t.anisotropy = 4;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  return { wall: mk(wall, true), lit: mk(lit, true) };
}
function roadTexture() {
  const W = 64, H = 256; // across, along (one 12 m dash period)
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#4a4b4e'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},0.05)`; g.fillRect(Math.random() * W, Math.random() * H, 1, 1); }
  g.fillStyle = '#d8d6cf';
  g.fillRect(2, 0, 2, H); g.fillRect(W - 4, 0, 2, H); // edge lines
  g.fillStyle = '#e2c45a'; g.fillRect(W / 2 - 1, 0, 2, H * 0.5); // centre dash
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, 1 / 12);
  t.anisotropy = 8;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Bend geometry with the planet, relative to the camera, exactly like the terrain shader.
function curve(mat, uCam) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uCam = uCam;
    sh.vertexShader = sh.vertexShader
      .replace('void main() {', 'uniform vec3 uCam;\nvoid main() {')
      .replace('#include <project_vertex>', `
        vec4 wpC = modelMatrix * vec4(transformed, 1.0);
        vec2 dC = wpC.xz - uCam.xz;
        wpC.y -= dot(dC, dC) / (2.0 * 6371000.0);
        vec4 mvPosition = viewMatrix * wpC;
        gl_Position = projectionMatrix * mvPosition;`);
  };
  return mat;
}

const latOfRow = (y) => Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / N))) * (180 / Math.PI);
const lonOfCol = (x) => (x / N) * 360 - 180;

export class OsmLayer {
  // view: the EarthView; geo.project(lat, lon, out) → scene {x, z}; view.groundHeight(lat, lon)
  constructor(view, geo) {
    this.view = view;
    this.geo = geo;
    this.group = new THREE.Group();
    view.scene.add(this.group);
    this.tiles = new Map();
    this.inflight = 0;
    this.nextId = 1;
    this.jobs = new Map();
    this.uCam = { value: new THREE.Vector3() };
    const tex = facadeTextures();
    this.wallMat = curve(new THREE.MeshStandardMaterial({ map: tex.wall, emissiveMap: tex.lit, emissive: 0xffffff, emissiveIntensity: 0, vertexColors: true, roughness: 0.82, metalness: 0.08 }), this.uCam);
    this.roofMat = curve(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0.02 }), this.uCam);
    this.roadMat = curve(new THREE.MeshStandardMaterial({ map: roadTexture(), vertexColors: true, roughness: 0.9, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), this.uCam);
    this.info = { tiles: 0, buildings: 0, loading: 0, error: null };
    this.worker = null;
  }

  ensureWorker() {
    if (this.worker) return;
    this.worker = new Worker(new URL('./osmWorker.js', import.meta.url), { type: 'module' });
    this.worker.onmessage = (e) => {
      const job = this.jobs.get(e.data.id);
      this.jobs.delete(e.data.id);
      this.inflight--;
      if (!job) return;
      const t = this.tiles.get(job.key);
      if (!t) return;
      if (e.data.error) { t.state = 'error'; t.retryAt = performance.now() + 15000; this.info.error = e.data.error; return; }
      t.data = e.data;
      t.state = 'ready';
    };
  }

  tileSize(y) { return (CIRC * Math.cos(latOfRow(y + 0.5) * (Math.PI / 180))) / N; }

  // ground height (m) at tile-space (x + u, y + v), and how fine the terrain tile it came from is
  ground(x, y, u, v) {
    const h = this.view.groundHeight(latOfRow(y + v), lonOfCol(x + u));
    return h ?? 0;
  }

  update(dt, info, camPos, day) {
    this.uCam.value.copy(camPos);
    this.wallMat.emissiveIntensity = (1 - day) * 0.75;
    const on = info.agl < SHOW_AGL;
    this.group.visible = on;
    if (!on) return;
    this.ensureWorker();
    const K = info.agl < NEAR_AGL ? 2 : 1;
    const fx = ((info.lon + 180) / 360) * N;
    const l = THREE.MathUtils.clamp(info.lat, -85, 85) * (Math.PI / 180);
    const fy = ((1 - Math.log(Math.tan(l) + 1 / Math.cos(l)) / Math.PI) / 2) * N;
    const cx = Math.floor(fx), cy = Math.floor(fy);
    const want = new Set();
    const queue = [];
    for (let dy = -K; dy <= K; dy++) for (let dx = -K; dx <= K; dx++) {
      const y = cy + dy, x = (((cx + dx) % N) + N) % N;
      if (y < 0 || y >= N) continue;
      const key = `${x}/${y}`;
      want.add(key);
      let t = this.tiles.get(key);
      if (!t) { t = { key, x, y, state: 'new', mesh: null, origin: null, hz: -1 }; this.tiles.set(key, t); }
      t.used = performance.now();
      if (t.state === 'new' || (t.state === 'error' && performance.now() > t.retryAt)) queue.push({ t, d: Math.hypot(dx, dy) });
    }
    queue.sort((a, b) => a.d - b.d);
    for (const { t } of queue) {
      if (this.inflight >= MAX_INFLIGHT) break;
      const id = this.nextId++;
      this.jobs.set(id, { key: t.key });
      this.inflight++;
      t.state = 'loading';
      this.worker.postMessage({ id, z: Z, x: t.x, y: t.y, S: this.tileSize(t.y) });
    }
    // build (one per frame: they're big) and keep placement current with the floating origin
    let built = false;
    for (const key of want) {
      const t = this.tiles.get(key);
      if (t.state !== 'ready' && t.state !== 'built') continue;
      // build when the terrain under it is at full detail; re-drape if it was built on coarser heights
      const hz = this.view.heightZoom(latOfRow(t.y + 0.5), lonOfCol(t.x + 0.5));
      if ((t.state === 'ready' || hz > t.hz) && !built && hz >= Math.min(13, this.view.zc || 13)) {
        this.build(t, hz);
        built = true;
      }
      if (t.mesh && t.origin !== this.view.origin) this.place(t);
    }
    // drop meshes that left the ring; forget their data a while later
    let nb = 0, nt = 0, loading = 0;
    for (const [key, t] of this.tiles) {
      if (t.state === 'loading') loading++;
      if (want.has(key)) { if (t.mesh) { nt++; nb += t.data.b?.count || 0; t.mesh.visible = true; } continue; }
      if (t.mesh) { this.group.remove(t.mesh); this.dispose(t.mesh); t.mesh = null; if (t.state === 'built') t.state = 'ready'; t.hz = -1; }
      if (t.state !== 'loading' && performance.now() - t.used > 60000) this.tiles.delete(key);
    }
    Object.assign(this.info, { tiles: nt, buildings: nb, loading });
  }

  dispose(m) { m.traverse((o) => o.geometry?.dispose()); }

  place(t) {
    const p0 = this.geo.project(latOfRow(t.y), lonOfCol(t.x), { x: 0, z: 0 });
    const p1 = this.geo.project(latOfRow(t.y), lonOfCol(t.x + 1), { x: 0, z: 0 });
    t.mesh.position.set(p0.x, 0, p0.z);
    t.mesh.rotation.set(0, Math.atan2(-(p1.z - p0.z), p1.x - p0.x), 0); // local +x (east) → projected east edge
    t.origin = this.view.origin;
    this.makeColliders(t);
  }

  // building outlines in scene space for the on-foot controller (rebuilt whenever the tile moves)
  makeColliders(t) {
    const th = t.mesh.rotation.y, c = Math.cos(th), sn = Math.sin(th), ox = t.mesh.position.x, oz = t.mesh.position.z;
    // road centrelines in scene space (driving, races, traffic)
    t.roads = (t.data.rd?.lines || []).filter((L) => L.cls !== 'path' && L.cls !== 'rail' && L.cls !== 'transit').map((L) => {
      const pts = new Float32Array(L.pts.length);
      for (let k = 0; k < pts.length; k += 2) { pts[k] = L.pts[k] * c + L.pts[k + 1] * sn + ox; pts[k + 1] = -L.pts[k] * sn + L.pts[k + 1] * c + oz; }
      return { cls: L.cls, hw: L.hw, oneway: L.oneway, pts };
    });
    const fp = t.data.b?.footprints;
    if (!fp || !t.base) { t.cols = []; return; }
    t.cols = fp.map((f, i) => {
      const r = f.ring, poly = new Float32Array(r.length);
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let k = 0; k < r.length; k += 2) {
        const x = r[k] * c + r[k + 1] * sn + ox, z = -r[k] * sn + r[k + 1] * c + oz;
        poly[k] = x; poly[k + 1] = z;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z;
      }
      const base = t.base[i];
      return { kind: 'solid', poly, min: new THREE.Vector3(x0, base + (f.minH || -4), z0), max: new THREE.Vector3(x1, base + f.h, z1) };
    });
  }

  // nearest point on a drivable road to (x, z): { x, z, dx, dz (unit, along the line), road, i, d } or null
  nearestRoad(x, z, maxD = 400, minHw = 2.4) {
    let best = null, bd = maxD * maxD;
    for (const t of this.tiles.values()) {
      if (!t.mesh || !t.roads) continue;
      for (const r of t.roads) {
        if (r.hw < minHw) continue;
        const P = r.pts;
        for (let k = 0; k + 3 < P.length; k += 2) {
          const ax = P[k], az = P[k + 1], ex = P[k + 2] - ax, ez = P[k + 3] - az, L = ex * ex + ez * ez;
          if (L < 1e-4) continue;
          let u = ((x - ax) * ex + (z - az) * ez) / L; u = u < 0 ? 0 : u > 1 ? 1 : u;
          const px = ax + ex * u, pz = az + ez * u, d = (x - px) ** 2 + (z - pz) ** 2;
          if (d < bd) { bd = d; const l = Math.sqrt(L); best = { x: px, z: pz, dx: ex / l, dz: ez / l, road: r, i: k / 2, u, d: Math.sqrt(d) }; }
        }
      }
    }
    return best;
  }

  // every loaded drivable road (for route finding)
  roads(minHw = 2.4) {
    const out = [];
    for (const t of this.tiles.values()) if (t.mesh && t.roads) for (const r of t.roads) if (r.hw >= minHw) out.push(r);
    return out;
  }

  // colliders whose outline comes within r of (x, z)
  collidersNear(x, z, r, out = []) {
    out.length = 0;
    for (const t of this.tiles.values()) {
      if (!t.mesh || !t.cols) continue;
      for (const b of t.cols) if (x > b.min.x - r && x < b.max.x + r && z > b.min.z - r && z < b.max.z + r) out.push(b);
    }
    return out;
  }

  build(t, hz) {
    if (t.mesh) { this.group.remove(t.mesh); this.dispose(t.mesh); }
    const g = new THREE.Group();
    const { b, rd } = t.data;
    if (b && b.count) {
      // each building stands on the lowest ground under its outline
      const base = new Float32Array(b.count);
      for (let i = 0; i < b.count; i++) {
        const o = b.sampleOff[i], n = b.samples[o];
        let lo = Infinity;
        for (let j = 0; j < n; j++) lo = Math.min(lo, this.ground(t.x, t.y, b.samples[o + 1 + j * 2], b.samples[o + 2 + j * 2]));
        base[i] = lo;
      }
      t.base = base;
      const pos = b.pos.slice();
      for (let i = 0; i < pos.length / 3; i++) pos[i * 3 + 1] += base[b.bid[i]];
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(b.nrm, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(b.uv, 2));
      geo.setAttribute('color', new THREE.BufferAttribute(b.col, 3));
      geo.setIndex(new THREE.BufferAttribute(b.idx, 1));
      geo.addGroup(0, b.wallCount, 0);
      geo.addGroup(b.wallCount, b.idx.length - b.wallCount, 1);
      geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, [this.wallMat, this.roofMat]);
      m.frustumCulled = false; // the curvature bend moves it off its bounding sphere
      g.add(m);
    }
    if (rd && rd.idx.length) {
      const n = rd.pos.length / 3;
      const pos = rd.pos.slice(), uv = rd.uv.slice(), col = new Float32Array(n * 3);
      const S = this.tileSize(t.y);
      for (let i = 0; i < n; i++) pos[i * 3 + 1] = this.ground(t.x, t.y, rd.geo[i * 2], rd.geo[i * 2 + 1]) + 0.35;
      // bridges: span straight between their ends unless the ground rises above that
      let v0 = 0;
      for (const L of rd.lines) {
        const cnt = (L.pts.length / 2) * 2;
        if (L.bridge) {
          const a = pos[v0 * 3 + 1], z = pos[(v0 + cnt - 1) * 3 + 1];
          for (let i = 0; i < cnt; i++) { const k = Math.floor(i / 2) / Math.max(1, cnt / 2 - 1); pos[(v0 + i) * 3 + 1] = Math.max(pos[(v0 + i) * 3 + 1], a + (z - a) * k); }
        }
        v0 += cnt;
      }
      for (let i = 0; i < n; i++) {
        const k = rd.kind[i];
        if (k === 1) { col.set([0.62, 0.55, 0.5], i * 3); uv[i * 2] = 0.25; } // rail: ballast, no markings
        else if (k === 2) { col.set([1.55, 1.5, 1.42], i * 3); uv[i * 2] = 0.25; } // path / footway: pale concrete
        else col.set([1, 1, 1], i * 3);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.setIndex(new THREE.BufferAttribute(rd.idx, 1));
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, this.roadMat);
      m.frustumCulled = false;
      m.renderOrder = 1;
      g.add(m);
      t.roadY = pos; // draped centre data for driving later
      t.S = S;
    }
    t.mesh = g;
    t.hz = hz;
    t.state = 'built';
    this.group.add(g);
    this.place(t);
  }
}
