import * as THREE from 'three';
import { NW, FETCH_MAX, FIELD, Waves, seaState, toward, smooth, whitecaps } from './seaState.js';
import { waterVert, waterFrag, bankVert, BANK_FRAG } from './waterShaders.js';
import { WaterDetail, WaterMirror, foamTexture, TILE_A, TILE_B } from './waterDetail.js';
import { lean } from '../lean.js';

// THE WATER ON EARTH: seas, rivers, lakes, docks and pools you can swim in and drive boats on.
//
// Where the water is comes from the OpenStreetMap water areas in each street tile (osmWorker.js waterMask): a
// 256 x 256 raster per tile with how much of each cell is water, how far it is to the shore and what kind of water it
// is. Until a tile's raster arrives (or beyond the tiles round you) the terrain's own sea (below sea level in the
// elevation data) stands in, flat.
//
// The level: for each patch of water, the lowest ground under the water near it (the elevation data is far coarser than
// a river, so the river's real level is about the lowest the terrain gets there), and a little under that. The sea is at
// sea level. The terrain isn't drawn where this water is (earthView.js uWaterCut); walls go down to it from the ground's
// edge (Banks).
//
// The waves: the real sea there now (seaState.js), from the live wave model and wind (liveWeather.js). A worker
// (waterField.js) works out how sheltered each spot is, so an ocean swell stops at the harbour wall and a lake's waves
// grow down the wind. Near a beach the waves slow, bunch up, rise and break as surf. The very same sums move the drawn
// mesh and float swimmers and boats, so what you see is what holds you. Ripples too small for that are only drawn
// (waterDetail.js).
//
// Depth: shallow at the shore, deeper out; the open sea goes as deep as the elevation data's sea floor.
//
// The mesh is a disc of rings round the camera (fine near you, coarse far out) that follows you; its vertex shader
// reads the surface heights and the raster, so nothing is rebuilt as you move. Dry land is cut away per pixel.

const WM = 256;        // raster cells per tile side (osmWorker.js waterMask)
const HG = 64;         // surface-height grid cells per tile side (~37 m)
const Z = 14, NT = 2 ** Z, RR = 2, SIDE = 2 * RR + 1; // the 5 x 5 street tiles round you (as the OSM layer streams them)
const HN = SIDE * HG + 1;
const R_EARTH = 6371000, D2R = Math.PI / 180;
const MESH_R = 4200;   // how far out the drawn water reaches (m)
const FREE = 0.6;      // how far inland water lies below its lowest bank (m)
const LIFT = 0.1;      // how far the surface sits above the ground under it (m)

const latOfRow = (y) => Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / NT))) / D2R;
const lonOfCol = (x) => (x / NT) * 360 - 180;
function tileXY(lat, lon) {
  const l = THREE.MathUtils.clamp(lat, -85, 85) * D2R;
  return [((lon + 180) / 360) * NT, ((1 - Math.log(Math.tan(l) + 1 / Math.cos(l)) / Math.PI) / 2) * NT];
}
// what the kind byte (0..1) makes of a cell: sea and inland shares (pools: neither, so no waves)
const seaK = (b) => smooth(0.8, 0.95, b), inlandK = (b) => smooth(0.45, 0.6, b) * (1 - seaK(b));
// depth (m) from the distance to the shore (m): a shelving bank
const ramp = (d) => 0.35 + d * 0.11;

// a disc of rings round (0, 0): a dense centre, then rings that widen out to MESH_R by a constant share
function discGeometry(SEGS, grow) {
  const radii = [0];
  let r = 0.6;
  while (r < 0.6 / (grow - 1)) { radii.push(r); r += 0.6; }
  while (r < MESH_R) { radii.push(r); r *= grow; }
  radii.push(MESH_R);
  const pos = [0, 0, 0], idx = [];
  for (let i = 1; i < radii.length; i++) for (let s = 0; s < SEGS; s++) {
    const a = ((s + (i % 2) * 0.5) / SEGS) * Math.PI * 2;
    pos.push(Math.cos(a) * radii[i], 0, Math.sin(a) * radii[i]);
  }
  for (let s = 0; s < SEGS; s++) idx.push(0, 1 + ((s + 1) % SEGS), 1 + s);
  for (let i = 1; i < radii.length - 1; i++) for (let s = 0; s < SEGS; s++) {
    const n = (s + 1) % SEGS, a = 1 + (i - 1) * SEGS + s, b = 1 + (i - 1) * SEGS + n, c = 1 + i * SEGS + s, d = 1 + i * SEGS + n;
    if (i % 2) idx.push(a, b, c === d ? c : d, a, d, c); else idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  return g;
}

export class EarthWater {
  // geo: { project(lat, lon, out) → scene {x, z}, unproject(x, z) → { lat, lon } }
  constructor(view, geo) {
    this.view = view;
    this.geo = geo;
    this.t = 0;
    this.tiles = new Map(); // key → { x, y, mask (Uint8Array | null), surf, depth (Float32Array HG+1 squared), hz }
    this.mask = new Uint8Array(SIDE * WM * SIDE * WM * 4);
    this.field = new Uint8Array(FIELD * FIELD * 4).fill(128);
    this.surf = new Float32Array(HN * HN);
    this.depth = new Float32Array(HN * HN);
    this.known = new Uint8Array(SIDE * SIDE); // which of the 25 tiles have reported (water or none)
    this.rect = new THREE.Vector4(2, 2, 1, 0); // the raster's mercator rect (x0, y0, size, on), for the terrain's shading
    this.cx = null; this.cy = null;
    this.ref = 0;
    this.waves = new Waves();
    this.wind = 5; this.windFrom = 250;
    this.org = new THREE.Vector2();
    this.cam = new THREE.Vector2();
    // scene → tile coordinates (an affine fit round an anchor near you; re-fitted as you move)
    this.A = new THREE.Vector2(1e9, 1e9); this.T0 = new THREE.Vector2();
    this.ji = [1, 0, 0, 1];
    this.anchorOrigin = null;

    const tex = (data, n, filter) => {
      const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.UnsignedByteType);
      t.magFilter = t.minFilter = filter; t.generateMipmaps = false; t.needsUpdate = true;
      return t;
    };
    this.maskTex = tex(this.mask, SIDE * WM, THREE.LinearFilter);
    this.fieldTex = tex(this.field, FIELD, THREE.LinearFilter);
    this.surfData = new Uint8Array(HN * HN * 4);
    this.surfTex = tex(this.surfData, HN, THREE.NearestFilter);
    const small = lean(), grow = small ? 1.042 : 1.03;
    this.spc = grow - 1;
    this.detail = new WaterDetail(small ? 128 : 256);
    this.mirror = null;
    const U = view.osm.U, W = this.waves, V4 = (n) => Array.from({ length: n }, () => new THREE.Vector4());
    this.U = {
      uCam: { value: new THREE.Vector3() }, uCenter: { value: new THREE.Vector2() },
      uA: { value: new THREE.Vector2() }, uT0: { value: new THREE.Vector2() }, uJi: { value: new THREE.Matrix2() },
      uMask: { value: this.maskTex }, uField: { value: this.fieldTex }, uSurfH: { value: this.surfTex }, uRef: { value: 0 },
      uWk: { value: V4(NW) }, uWq: { value: Array.from({ length: NW }, () => new THREE.Vector3()) },
      uSurf: { value: new THREE.Vector4() }, uBend: { value: V4(W.bend.length) }, uGain: { value: 1 }, uSpc: { value: this.spc }, uCrest: { value: 0.1 },
      uFog: U.uFog, uFogK: U.uFogK, uNight: U.uNight,
      uMirror: { value: null }, uMirrorM: { value: new THREE.Matrix4() }, uMirrorK: { value: 0 }, uMirrorY: { value: 0 },
    };
    // what the far sea in the terrain's shader reads too (waterShaders.js WATER_U)
    this.shared = {
      uDetA: { value: this.detail.a.texture }, uDetB: { value: this.detail.b.texture }, uFoamT: { value: foamTexture(small ? 256 : 512) },
      uDetO: { value: new THREE.Vector4() }, uDetT: { value: new THREE.Vector2(TILE_A, TILE_B) }, uFoamO: { value: new THREE.Vector4() },
      uWSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uWDay: { value: 1 },
      uSkyZ: U.uSkyZ, uSkyH: U.uSkyH, uAmb: U.uAmb,
      uDeepC: { value: new THREE.Color(0.02, 0.12, 0.2) }, uShoalC: { value: new THREE.Color(0.1, 0.42, 0.44) }, uSandC: { value: new THREE.Color(0.62, 0.55, 0.4) },
      uClear: { value: 5 }, uCap: { value: 3 }, uVarW: { value: 0 }, uRainK: { value: 0 }, uWT: { value: 0 }, uGust: { value: new THREE.Vector2() },
    };
    this.cut = { value: 0 }; // how far round you the terrain leaves the water to this mesh (m)
    Object.assign(this.U, this.shared);
    const mat = new THREE.ShaderMaterial({ uniforms: this.U, vertexShader: waterVert({ SIDE, HG, HN, R: R_EARTH }), fragmentShader: waterFrag(), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -40 }); // (over sand at its own height, the water wins)
    this.mesh = new THREE.Mesh(discGeometry(small ? 160 : 224, grow), mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = -1;
    view.scene.add(this.mesh);
    this.banks = new Banks(this);
    this.fx = new WaterFx(view.scene);
    this.near = { sea: 0, calm: 0, y: 0 }; // the water about you (for the sound of it, and the reflections)
    this.applySea(seaState(null, 5, 250));
  }

  // ---------------------------------------------------------------- the sea state
  // the live sea and wind. A change too big to slide into (a new swell, the wind gone round) waits for the waves to die
  // down, a couple of seconds, and gets up as the new ones: turned while running, every crest would jump
  setSea(marine, wind, from) {
    const s = seaState(marine, wind, from), o = (this.nextSea || this.waves.state);
    const turn = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
    const far = Math.abs(s.hs - o.hs) > 0.1 * o.hs + 0.05 || Math.abs(s.tp - o.tp) > 0.8 || (turn(s.from, o.from) > 12) || Math.abs(s.U - o.U) > 1 || (s.U > 1.5 && turn(s.windFrom, o.windFrom) > 20) || s.live !== o.live;
    if (far) { this.nextSea = s; if (!this.settled) { this.applySea(s); this.nextSea = null; } }
  }
  applySea(s) {
    this.waves.setState(s);
    this.detail.setWind(s.U, s.windFrom);
    this.wind = s.U; this.windFrom = s.windFrom;
    const W = this.waves, S = this.shared;
    this.U.uCrest.value = Math.max(0.02, W.crestS);
    S.uVarW.value = W.slopeVar;
    // how steep a crest has to be to break, so that as much of the sea turns white as really does in this wind
    // (the tail of a bell curve, and more than its share: foam lingers behind the crest)
    const c = Math.min(0.4, whitecaps(s.U) * 3 + 1e-5);
    let z = 4.2; for (let q = 0; q <= 4.2; q += 0.05) if (0.5 * Math.exp(-0.717 * q - 0.416 * q * q) < c) { z = q; break; }
    S.uCap.value = z;
    this.restale = true; // (the shelter depends on where the waves come from)
  }
  // the water's colour: turquoise in warm clear seas, grey-green in cold rich ones; a river's own, from the satellite photo
  tint(lat, lon, photo) {
    const S = this.shared, sst = this.waves.state.sst, a = Math.abs(lat);
    const warm = smooth(15, 27, sst ?? 29 - 0.0095 * a * a), D = S.uDeepC.value, H = S.uShoalC.value;
    this.tintD ||= new THREE.Color(); this.tintH ||= new THREE.Color();
    this.tintD.setRGB(0.022, 0.08, 0.105).lerp(_c1.setRGB(0.006, 0.085, 0.19), warm);
    this.tintH.setRGB(0.12, 0.3, 0.29).lerp(_c1.setRGB(0.07, 0.5, 0.52), warm);
    let clear = 2.6 + 4.2 * warm;
    if (photo) {
      // (the photo is dark: only its hue counts. Brown or green water is silt or algae, and murky)
      const m = Math.max(0.02, ...photo), r = photo[0] / m, g = photo[1] / m, b = photo[2] / m, silt = smooth(0.45, 0.95, r) * 0.8 + smooth(0.0, 0.35, g - b) * 0.4;
      const k = Math.min(0.85, silt);
      this.tintD.lerp(_c1.setRGB(0.16 * r, 0.16 * g, 0.16 * b), k); this.tintH.lerp(_c1.setRGB(0.32 * r, 0.32 * g, 0.32 * b), k);
      clear *= 1 - 0.7 * k;
    }
    if (!this.tinted) { D.copy(this.tintD); H.copy(this.tintH); this.tinted = true; }
    this.clear = clear;
  }

  // ---------------------------------------------------------------- data
  // the tile coordinates (z14, fractional) of a scene point, through the fit round the anchor
  toTile(x, z, out) {
    const dx = x - this.A.x, dz = z - this.A.y, j = this.ji;
    out[0] = this.T0.x + j[0] * dx + j[2] * dz;
    out[1] = this.T0.y + j[1] * dx + j[3] * dz;
    return out;
  }
  // re-fit the scene → tile mapping round (x, z)
  anchor(x, z) {
    const g = this.geo.unproject(x, z);
    const [tx, ty] = tileXY(g.lat, g.lon), e = 0.04;
    const P = (u, v) => this.geo.project(latOfRow(v), lonOfCol(u), { x: 0, z: 0 });
    const p0 = P(tx, ty), px = P(tx + e, ty), py = P(tx, ty + e);
    // J: d(scene)/d(tile), columns; invert
    const a = (px.x - p0.x) / e, b = (px.z - p0.z) / e, c = (py.x - p0.x) / e, d = (py.z - p0.z) / e;
    const det = a * d - b * c;
    this.ji = [d / det, -b / det, -c / det, a / det];
    this.A.set(p0.x, p0.z); this.T0.set(tx, ty);
    this.anchorOrigin = this.view.origin;
    const U = this.U;
    U.uA.value.copy(this.A);
    U.uJi.value.set(this.ji[0], this.ji[2], this.ji[1], this.ji[3]); // (Matrix2.set is row-major)
    this.banks.U.uJ.value.set(a, c, b, d);
  }

  // a street tile's water arrived (or the terrain under it got finer): its surface and depth grids
  tileGrids(T) {
    const m = T.mask, n = HG + 1, view = this.view;
    const surf = new Float32Array(n * n), depth = new Float32Array(n * n), ground = new Float32Array(n * n), wet = new Uint8Array(n * n);
    const kind = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i;
      // the raster under this node (nearest cell)
      const ci = Math.min(WM - 1, Math.floor((i / HG) * WM)), cj = Math.min(WM - 1, Math.floor((j / HG) * WM)), c = (cj * WM + ci) * 4;
      // wet if any raster cell round the node is water (so the surface reaches the shoreline)
      // (and of that water's kind: a node on the quay beside a canal is still the canal's)
      let w = 0, best = -1, kd = m[c + 2];
      for (let dj = -3; dj <= 3; dj += 3) for (let di = -3; di <= 3; di += 3) {
        const a = Math.min(WM - 1, Math.max(0, ci + di)), b = Math.min(WM - 1, Math.max(0, cj + dj)), q = (b * WM + a) * 4;
        if (m[q] > 64) w = 1;
        if (m[q] > Math.max(64, best)) { best = m[q]; kd = m[q + 2]; }
      }
      wet[k] = w;
      kind[k] = kd / 255;
      const lat = latOfRow(T.y + j / HG), lon = lonOfCol(T.x + i / HG);
      ground[k] = view.groundHeight(lat, lon) ?? 0;
      if (w) {
        const raw = view.terrainHeight(lat, lon, true) ?? 0;
        depth[k] = seaK(kind[k]) > 0.5 ? Math.min(40, Math.max(0, -raw)) : 0; // (the sea floor in the elevation data)
      }
    }
    // the level: the lowest ground under water within ~110 m, then smoothed along the water over ~330 m (a river's
    // level falls gently; the elevation data's own bumps along it don't)
    const R = 3, low = new Float32Array(n * n).fill(Infinity);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      let lvl = Infinity;
      for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) {
        const a = i + di, b = j + dj;
        if (a < 0 || b < 0 || a >= n || b >= n) continue;
        const q = b * n + a;
        if (wet[q] && ground[q] < lvl) lvl = ground[q];
      }
      low[j * n + i] = lvl;
    }
    const B = 4;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i;
      let lvl = Infinity, about = -Infinity; // (about: the ground's mean height along the water here)
      if (low[k] !== Infinity) {
        let sum = 0, cnt = 0, gs = 0;
        for (let dj = -B; dj <= B; dj++) for (let di = -B; di <= B; di++) {
          const a = i + di, b = j + dj;
          if (a < 0 || b < 0 || a >= n || b >= n) continue;
          const q = b * n + a;
          if (wet[q] && low[q] !== Infinity) { sum += low[q]; gs += ground[q]; cnt++; }
        }
        lvl = cnt ? Math.min(low[k] + 0.5, sum / cnt) : low[k];
        if (cnt) about = gs / cnt;
      }
      const g = ground[k];
      // The sea stays at sea level, whatever land the elevation data has under it (a pier, a newer quay). A river, canal or
      // lake lies a little below its lowest bank (nothing of the ground is drawn over it: the banks go down to it), but
      // never in a trench where the land falls steeply or the elevation data has a pit. A pool is level with the ground round it.
      const sk = seaK(kind[k]), ik = inlandK(kind[k]);
      if (sk > 0.5) lvl = 0;
      const base = lvl === Infinity ? g : sk > 0.5 ? 0 : ik > 0.5 ? Math.max(lvl, about - 2) - FREE : Math.max(lvl, Math.min(g, lvl + 8));
      surf[k] = base + LIFT;
    }
    T.surf = surf; T.depth = depth;
  }

  // the 25 tiles round (cx, cy) put together, and off to the worker for the shore and the shelter; what comes back goes
  // into the textures and the arrays the physics reads in one go (commit)
  compose(cx, cy) {
    const W = SIDE * WM, D = this.spare || new Uint8Array(W * W * 4), surf = new Float32Array(HN * HN), depth = new Float32Array(HN * HN), known = new Uint8Array(SIDE * SIDE);
    this.spare = null;
    D.fill(0);
    // the heights are stored round a reference (24 bits, 1/64 m). (In 16, a lake more than 512 m below the
    // reference, a mountain's corner of the first tile, was drawn far too high, with a hole along its shore)
    let ref = null, any = false;
    for (let dy = -RR; dy <= RR; dy++) for (let dx = -RR; dx <= RR; dx++) {
      const x = (((cx + dx) % NT) + NT) % NT, y = cy + dy;
      const T = this.tiles.get(`${x}/${y}`);
      if (!T) continue;
      known[(dy + RR) * SIDE + dx + RR] = 1;
      const ox = (dx + RR) * WM, oy = (dy + RR) * WM;
      // (alpha: the map has spoken here. Below sea level but no water on the map: a polder, not the sea)
      if (!T.mask) { for (let j = 0; j < WM; j++) for (let i = 0, k = ((oy + j) * W + ox) * 4 + 3; i < WM; i++, k += 4) D[k] = 255; continue; }
      any = true;
      for (let j = 0; j < WM; j++) D.set(T.mask.subarray(j * WM * 4, (j + 1) * WM * 4), ((oy + j) * W + ox) * 4);
      if (!T.surf) continue;
      const gx = (dx + RR) * HG, gy = (dy + RR) * HG, n = HG + 1;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const k = (gy + j) * HN + gx + i;
        surf[k] = T.surf[j * n + i]; depth[k] = T.depth[j * n + i];
        if (ref == null) ref = T.surf[j * n + i];
      }
    }
    const out = { cx, cy, surf, depth, known, any, ref: Math.round(ref ?? 0) };
    if (!any) { out.mask = D; this.commit(out); return; }
    if (!this.worker) {
      this.worker = new Worker(new URL('./waterField.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = ({ data }) => { const j = this.job; this.job = null; j.mask = data.mask; j.field = data.field; j.shore = data.shore; this.commit(j); };
      this.worker.onerror = (e) => { console.warn('the water field worker failed', e.message || e); this.job = null; };
    }
    this.job = out;
    const s = this.waves.state, big = [...s.swell].sort((a, b) => b.h - a.h)[0], cell = (40075016 / NT) * Math.cos(latOfRow(cy + 0.5) * D2R) / WM;
    this.worker.postMessage({ W, mask: D, known, side: SIDE, cell, swell: toward(big ? big.from : s.wind.from), wind: toward(s.windFrom), fmax: FETCH_MAX }, [D.buffer]);
  }
  commit(j) {
    const { cx, cy } = j;
    this.spare = this.mask; this.mask = j.mask;
    this.surf = j.surf; this.depth = j.depth; this.known = j.known; this.ref = j.ref; this.any = j.any;
    if (j.field) { this.field = j.field; this.fieldTex.image.data = j.field; this.fieldTex.needsUpdate = true; }
    const S = this.surfData;
    for (let k = 0; k < HN * HN; k++) {
      const v = THREE.MathUtils.clamp(Math.round((this.surf[k] - this.ref) * 64 + 8388608), 0, 16777215);
      S[k * 4] = v >> 16; S[k * 4 + 1] = (v >> 8) & 255; S[k * 4 + 2] = v & 255; S[k * 4 + 3] = 255;
    }
    this.maskTex.image.data = this.mask;
    this.maskTex.needsUpdate = true; this.surfTex.needsUpdate = true;
    this.U.uRef.value = this.ref;
    this.cx = cx; this.cy = cy;
    this.rect.set((cx - RR) / NT, (cy - RR) / NT, SIDE / NT, this.any ? 1 : 0);
    this.banks.start(j.shore);
  }

  // pick up the street tiles' water (the OSM layer holds the tiles)
  sync(cx, cy) {
    if (cx !== this.wantX || cy !== this.wantY) { this.wantX = cx; this.wantY = cy; this.restale = true; }
    let budget = 1; // grids built per frame (each reads ~4000 terrain heights)
    for (let dy = -RR; dy <= RR; dy++) for (let dx = -RR; dx <= RR; dx++) {
      const x = (((cx + dx) % NT) + NT) % NT, y = cy + dy, key = `${x}/${y}`;
      const ot = this.view.osm.tiles.get(key);
      if (!ot?.data) continue;
      let T = this.tiles.get(key);
      if (!T || T.id !== ot.data.id) { T = { x, y, id: ot.data.id, mask: ot.data.water || null, surf: null, depth: null, hz: -1 }; this.tiles.set(key, T); this.restale = true; }
      if (!T.mask) continue;
      const hz = this.view.heightZoom(latOfRow(y + 0.5), lonOfCol(x + 0.5));
      if (hz > T.hz && budget > 0) { this.tileGrids(T); T.hz = hz; budget--; this.restale = true; }
    }
    // forget tiles far away (only their water is kept, never the street tile's own data: that held on to the buildings and
    // roads of up to 35 tiles you had left, over a gigabyte)
    if (this.tiles.size > 40) for (const [k, T] of this.tiles) if (Math.abs(T.y - cy) > RR + 2 || Math.min(Math.abs(T.x - cx), NT - Math.abs(T.x - cx)) > RR + 2) this.tiles.delete(k);
    if (this.restale && !this.job) { this.restale = false; this.compose(cx, cy); }
  }

  // ---------------------------------------------------------------- queries (the physics)
  // bilinear read of an n x n RGBA raster over the 5 x 5 tiles at tile coords (cu, cv) → out (0..1 each)
  read(D, n, cu, cv, out) {
    const fx = (cu / SIDE) * n - 0.5, fy = (cv / SIDE) * n - 0.5, i = Math.floor(fx), j = Math.floor(fy), a = fx - i, b = fy - j;
    const i0 = Math.min(n - 1, Math.max(0, i)), i1 = Math.min(n - 1, Math.max(0, i + 1)), j0 = Math.min(n - 1, Math.max(0, j)) * n, j1 = Math.min(n - 1, Math.max(0, j + 1)) * n;
    const w00 = (1 - a) * (1 - b) / 255, w10 = a * (1 - b) / 255, w01 = (1 - a) * b / 255, w11 = a * b / 255;
    for (let c = 0; c < 4; c++) out[c] = D[(j0 + i0) * 4 + c] * w00 + D[(j0 + i1) * 4 + c] * w10 + D[(j1 + i0) * 4 + c] * w01 + D[(j1 + i1) * 4 + c] * w11;
    return out;
  }
  gridAt(A, cu, cv) {
    const g0 = Math.min(HN - 1.001, Math.max(0, cu * HG)), g1 = Math.min(HN - 1.001, Math.max(0, cv * HG));
    const i = Math.floor(g0), j = Math.floor(g1), a = g0 - i, b = g1 - j, k = j * HN + i;
    return (A[k] * (1 - a) + A[k + 1] * a) * (1 - b) + (A[k + HN] * (1 - a) + A[k + HN + 1] * a) * b;
  }

  // the water at scene point (x, z): null on dry land, else { y: the surface there now (with the waves), base: the
  // still surface, depth (m, from the still surface to the bed), bed, kind ('sea' | 'inland' | 'pool'), shore (m),
  // slopeX, slopeZ, foam: how white the surf is there, front: on a breaking wave's face }. The same numbers move the
  // drawn mesh.
  at(x, z, out = {}) {
    const tc = this.toTile(x, z, _tc);
    const cu = tc[0] - (this.cx - RR), cv = tc[1] - (this.cy - RR);
    const inside = this.cx != null && this.anchorOrigin === this.view.origin && cu >= 0 && cv >= 0 && cu < SIDE && cv < SIDE;
    out.foam = out.front = 0;
    if (inside && this.known[Math.floor(cv) * SIDE + Math.floor(cu)]) {
      const m = this.read(this.mask, SIDE * WM, cu, cv, _m);
      if (m[0] < 0.5) return null;
      const d = m[1] * 127.5, base = this.gridAt(this.surf, cu, cv);
      const kind = m[2] > 0.8 ? 'sea' : m[2] > 0.45 ? 'inland' : 'pool';
      // shelving from the shore; pools 1.7 m, rivers and lakes to 7 m, the sea as deep as its floor in the elevation data
      const cap = kind === 'pool' ? 1.7 : kind === 'inland' ? 7 : Math.max(7, this.gridAt(this.depth, cu, cv));
      const depth = Math.max(0.3, Math.min(cap, ramp(d)));
      out.base = base; out.y = base; out.depth = depth; out.bed = base - depth; out.kind = kind; out.shore = d; out.slopeX = 0; out.slopeZ = 0; out.expo = 0;
      if (kind === 'pool') return out;
      const f = this.read(this.field, FIELD, cu, cv, _f), W = this.waves;
      const sh = W.shares(d, f[3], f[2], seaK(m[2]), inlandK(m[2]), _sh);
      W.open(x, z, sh, Math.max(0.6, Math.hypot(x - this.cam.x, z - this.cam.y) * this.spc), _sw);
      out.y += _sw.h; out.slopeX = _sw.gx; out.slopeZ = _sw.gz; out.expo = f[3];
      if (sh.H > 0.04 && d < 125) {
        const nx = f[0] * 2 - 1, nz = f[1] * 2 - 1, l = Math.hypot(nx, nz), k = smooth(0.1, 0.4, l);
        const h1 = W.breaker(x, z, d + 0.5, sh.H, sh.W, _b), h0 = W.breaker(x, z, d, sh.H, sh.W, _b), s = THREE.MathUtils.clamp((h1 - h0) * 2, -1.2, 1.2) * k / Math.max(l, 0.01);
        out.y += h0 * k; out.slopeX -= nx * s; out.slopeZ -= nz * s;
        out.foam = _b.foam * k; out.front = _b.front * k; out.toX = nx; out.toZ = nz;
      }
      // (a trough never bares the bed)
      out.y = Math.max(out.y, out.bed + 0.15);
      return out;
    }
    // no street tile here yet: the terrain's own sea (below sea level in the elevation data), flat
    const raw = this.view.groundAtXZ(x, z, true);
    if (!(raw < -1)) return null;
    out.base = 0; out.y = 0; out.depth = Math.min(40, -raw); out.bed = -out.depth; out.kind = 'sea'; out.shore = 99; out.slopeX = 0; out.slopeZ = 0; out.expo = 0;
    return out;
  }
  // just the surface height (or null)
  surfaceAt(x, z) { const w = this.at(x, z, _q); return w ? w.y : null; }

  // ---------------------------------------------------------------- per frame
  // focus: where you are (scene); env: { sun (dir), sunCol (Color), day, wind, windFrom, marine (the live waves), rain
  // (mm/h), originM }
  update(dt, focus, camera, env) {
    this.t += dt;
    const osm = this.view.osm, on = osm.group.visible, W = this.waves, U = this.U, S = this.shared;
    // the sea dies down before a new one gets up (setSea); the first takes over at once
    if (env.wind != null) { this.setSea(env.marine, env.wind, env.windFrom ?? 250); this.settled = true; }
    if (this.nextSea) { W.gain = Math.max(0, W.gain - dt / 2.5); if (W.gain === 0) { this.applySea(this.nextSea); this.nextSea = null; } } else W.gain = Math.min(1, W.gain + dt / 3);
    this.org.set(env.originM.x, env.originM.z);
    const ox = this.org.x, oz = this.org.y;
    W.tick(this.t, ox, oz);
    // the small waves and the light on them, for the sea far out too
    const m1 = (v, t) => ((v % t) + t) % t / t;
    S.uDetO.value.set(m1(ox, TILE_A), m1(oz, TILE_A), m1(ox, TILE_B), m1(oz, TILE_B));
    S.uFoamO.value.set(m1(ox, 9), m1(oz, 9), m1(ox, 2.7), m1(oz, 2.7));
    const [wx, wz] = toward(this.windFrom);
    S.uGust.value.set((ox / 140 - wx * this.t * this.wind / 140) % 1000, (oz / 140 - wz * this.t * this.wind / 140) % 1000);
    S.uWSun.value.copy(env.sun); S.uSunCol.value.copy(env.sunCol); S.uWDay.value = env.day;
    S.uRainK.value = THREE.MathUtils.clamp((env.rain || 0) / 4, 0, 0.9); S.uWT.value = this.t % 1000;
    // (at once the first time: a first frame that takes no time at all left it with no colour to go to)
    if ((this.tintT = (this.tintT ?? 0) - dt) < 0 || !this.tintD) { this.tintT = 2; this.retint(focus); }
    const ez = 1 - Math.exp(-dt * 0.7);
    S.uDeepC.value.lerp(this.tintD, ez); S.uShoalC.value.lerp(this.tintH, ez); S.uClear.value += (this.clear - S.uClear.value) * ez;
    if (camera.position.y < 60000) this.detail.render(this.view.app.renderer, this.t);
    this.mesh.visible = on && this.any;
    this.cut.value = this.mesh.visible ? MESH_R * 0.95 : 0;
    this.banks.mesh.visible = this.mesh.visible;
    if (!on) { U.uMirrorK.value = 0; this.near.sea = 0; return; }
    const g = this.geo.unproject(focus.x, focus.z);
    const [fx, fy] = tileXY(g.lat, g.lon);
    if (this.anchorOrigin !== this.view.origin || Math.hypot(focus.x - this.A.x, focus.z - this.A.y) > 600) this.anchor(focus.x, focus.z);
    this.sync(Math.floor(fx), Math.floor(fy));
    // (taken from the raster's corner here, in double precision: a z14 tile number in the shader's floats is only good to
    // a metre or two, which cut the shoreline into steps and set it off from the ground's own edge)
    U.uT0.value.set(this.T0.x - (this.cx - RR), this.T0.y - (this.cy - RR));
    const B0 = this.banks.C0; if (B0) this.banks.U.uT0.value.set(this.T0.x - B0[0], this.T0.y - B0[1]);
    this.cam.set(camera.position.x, camera.position.z);
    for (let i = 0; i < NW; i++) { U.uWk.value[i].set(W.kx[i], W.kz[i], W.a[i], W.ph[i]); U.uWq.value[i].set(W.qa[i], W.k[i], 0); }
    U.uSurf.value.set(W.surf.H, W.surf.ph, W.surf.C, 0);
    W.bend.forEach((b, i) => U.uBend.value[i].set(b.x, b.z, b.ph, 0));
    U.uGain.value = W.gain;
    U.uCam.value.copy(camera.position);
    // the disc follows the camera in 4 m steps (its rings are fixed to the camera, not the water)
    U.uCenter.value.set(Math.round(camera.position.x / 4) * 4, Math.round(camera.position.z / 4) * 4);
    this.banks.step();
    this.look(dt, camera);
    this.reflect(camera);
    this.spray(dt, focus);
    this.fx.update(dt, 0.25 + 0.75 * env.day);
  }

  retint(focus) {
    const g = this.geo.unproject(focus.x, focus.z);
    let n = 0; const c = [0, 0, 0];
    if (this.any) for (let i = 0; i < 48 && n < 12; i++) {
      const a = i * 2.4, r = 30 + i * 22, x = focus.x + Math.cos(a) * r, z = focus.z + Math.sin(a) * r, w = this.at(x, z, _q);
      if (!w || w.shore < 12 || w.kind === 'pool') continue;
      const p = this.geo.unproject(x, z), k = this.view.groundColor(p.lat, p.lon);
      if (k) { c[0] += k[0]; c[1] += k[1]; c[2] += k[2]; n++; }
    }
    this.tint(g.lat, g.lon, n > 3 ? c.map((v) => v / n) : null);
  }

  // what water is about you, a few times a second: how near and how rough the sea is (the sound), and whether there's
  // calm water near to mirror the city
  look(dt, camera) {
    if ((this.lookT = (this.lookT || 0) - dt) > 0) return;
    this.lookT = 0.4;
    const N = this.near; let sea = 0, calm = 0, y = 0, cy = 0;
    const up = Math.max(0, camera.position.y - (this.at(camera.position.x, camera.position.z, _q)?.y ?? this.lastY ?? camera.position.y));
    for (const r of [0, 12, 30, 70, 140]) for (let k = 0; k < (r ? 8 : 1); k++) {
      const w = this.at(camera.position.x + Math.cos(k * 0.785) * r, camera.position.z + Math.sin(k * 0.785) * r, _q);
      if (!w || w.kind === 'pool') continue;
      sea = Math.max(sea, (1 - r / 220) * (w.expo * Math.min(1, this.waves.surf.H * 0.6) + 0.06));
      if (w.expo * this.waves.surf.H < 0.35) { calm += 1; y += w.base; cy++; }
    }
    if (cy) this.lastY = y / cy;
    N.sea = sea * (1 - smooth(60, 400, up)); N.calm = Math.min(1, calm / 3) * (1 - smooth(90, 200, up)); N.y = cy ? y / cy : N.y;
  }

  // the city in calm water near you (not on phones): drawn small, every other frame or third
  reflect(camera) {
    const q = this.view.app.quality, every = { ultra: 2, high: 3 }[q], U = this.U;
    const rough = smooth(5, 12, this.wind);
    if (!every || this.near.calm <= 0 || rough >= 1 || camera.position.y < this.near.y + 0.1) { U.uMirrorK.value = Math.max(0, U.uMirrorK.value - 0.05); return; }
    if ((this.frame = (this.frame || 0) + 1) % every === 0) {
      this.mirror ||= new WaterMirror();
      this.mirror.render(this.view.app.renderer, this.view.scene, [this.view.osm.group, this.banks.mesh], camera, this.near.y, q === 'ultra' ? 0.4 : 0.3);
      U.uMirror.value = this.mirror.rt.texture; U.uMirrorM.value.copy(this.mirror.M); U.uMirrorY.value = this.near.y;
    }
    if (U.uMirror.value) U.uMirrorK.value += (this.near.calm * (1 - rough) * 0.95 - U.uMirrorK.value) * 0.06;
  }

  // spray thrown off the breaking crests near you, and off a steep sea in a gale
  spray(dt, focus) {
    const H = this.waves.surf.H * this.waves.gain;
    if (H < 0.35 || this.near.sea < 0.05) return;
    const n = Math.min(24, Math.round(dt * 60 * 14)), [wx, wz] = toward(this.windFrom);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, r = 6 + Math.random() * 65, x = focus.x + Math.cos(a) * r, z = focus.z + Math.sin(a) * r, w = this.at(x, z, _q);
      if (!w || w.kind !== 'sea') continue;
      const crest = w.front > 0.8 || (w.foam > 0.85 && w.expo > 0.3);
      if (!crest || Math.random() > 0.3 + H * 0.3) continue;
      const v = 0.8 + H * 0.9;
      for (let k = 0; k < 4; k++) this.fx.drop(x + Math.random() * 1.5, w.y + 0.05, z + Math.random() * 1.5, (w.toX || 0) * v * 1.6 + wx * this.wind * 0.12 + Math.random() - 0.5, v * (0.5 + Math.random()), (w.toZ || 0) * v * 1.6 + wz * this.wind * 0.12 + Math.random() - 0.5, 0.5 + Math.random() * 0.7);
    }
  }
  shift(dx, dz) { this.fx.shift(dx, dz); }
}

// THE BANKS: the drawn land stops at the map's shoreline, and stands above the water there on a quay or a steep coast. A
// wall goes down along the shoreline from the ground's edge to under the water. (On a beach the two meet: no wall.)
class Banks {
  constructor(W) {
    this.W = W;
    const U = W.U;
    this.U = { uA: U.uA, uT0: { value: new THREE.Vector2() }, uJ: { value: new THREE.Matrix2() }, uCam: U.uCam, uFog: U.uFog, uFogK: U.uFogK, uWSun: U.uWSun, uSunCol: U.uSunCol, uAmb: U.uAmb, uWaterCut: W.cut };
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ uniforms: this.U, vertexShader: bankVert(R_EARTH), fragmentShader: BANK_FRAG, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false; this.mesh.visible = false;
    W.view.scene.add(this.mesh);
  }
  start(shore) { this.job = shore ? { S: shore, i: 0, pos: [], at: [], cx: this.W.cx, cy: this.W.cy } : null; if (!shore) this.mesh.geometry.setDrawRange(0, 0); }
  // a few hundred pieces a frame (each reads the ground at both ends)
  step() {
    const J = this.job;
    if (!J) return;
    const { W } = this, S = J.S, v = W.view, X = J.cx - RR, Y = J.cy - RR, end = Math.min(S.length, J.i + 400 * 8);
    const ground = (u, w) => v.groundHeight(latOfRow(Y + w), lonOfCol(X + u)) ?? 0, m = 1 / v.osm.tileSize(J.cy);
    for (; J.i < end; J.i += 8) {
      // (its top reaches a step in under the ground, so no gap shows along the edge)
      const [x0, z0, x1, z1, nx0, nz0, nx1, nz1] = S.subarray(J.i, J.i + 8), X0 = x0 - nx0 * m, Z0 = z0 - nz0 * m, X1 = x1 - nx1 * m, Z1 = z1 - nz1 * m, g0 = ground(X0, Z0), g1 = ground(X1, Z1);
      const b0 = W.gridAt(W.surf, x0, z0), b1 = W.gridAt(W.surf, x1, z1);
      // (even a lawn's edge a hand above the water: from eye height the sky showed through under it)
      // where the ground by a lake or river lies lower than the water, a low bank rises to its edge from the land side: else
      // you looked in under the water there
      if (g0 < b0 - 0.05 || g1 < b1 - 0.05) {
        const w0 = 1 + Math.min(6, Math.max(0, b0 - g0) * 1.5), w1 = 1 + Math.min(6, Math.max(0, b1 - g1) * 1.5);
        const A = [x0 + nx0 * m, b0 + 0.06, z0 + nz0 * m, nx0, nz0], B = [x1 + nx1 * m, b1 + 0.06, z1 + nz1 * m, nx1, nz1], a = [x0 - nx0 * m * w0, Math.min(g0, b0) - 0.4, z0 - nz0 * m * w0, nx0, nz0], c = [x1 - nx1 * m * w1, Math.min(g1, b1) - 0.4, z1 - nz1 * m * w1, nx1, nz1];
        for (const p of [A, B, a, B, c, a]) { J.pos.push(p[0], p[1], p[2]); J.at.push(1, 0, -p[3], -p[4]); }
      }
      if (g0 < b0 + 0.02 && g1 < b1 + 0.02) continue;
      const u0 = v.osm.urbanAt(X + x0, Y + z0), u1 = v.osm.urbanAt(X + x1, Y + z1), l0 = b0 - 2.5, l1 = b1 - 2.5;
      // upright in town; elsewhere a bank that slopes out under the water
      const o0 = (1 - u0) * Math.min(6, (g0 - l0) * 0.9) * m, o1 = (1 - u1) * Math.min(6, (g1 - l1) * 0.9) * m;
      const A = [X0, g0, Z0, b0, u0, nx0, nz0], B = [X1, g1, Z1, b1, u1, nx1, nz1], a = [x0 + nx0 * o0, l0, z0 + nz0 * o0, b0, u0, nx0, nz0], c = [x1 + nx1 * o1, l1, z1 + nz1 * o1, b1, u1, nx1, nz1];
      for (const p of [A, B, a, B, c, a]) { J.pos.push(p[0], p[1], p[2]); J.at.push(p[1] - p[3], p[4], p[5], p[6]); }
    }
    if (J.i < S.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(J.pos, 3));
    g.setAttribute('aBank', new THREE.Float32BufferAttribute(J.at, 4));
    this.mesh.geometry.dispose(); this.mesh.geometry = g;
    this.C0 = [X, Y];
    this.job = null;
  }
}
const _tc = [0, 0], _m = [0, 0, 0, 0], _f = [0, 0, 0, 0], _sw = { h: 0, gx: 0, gz: 0 }, _sh = {}, _b = {}, _q = {}, _c1 = new THREE.Color();

// ---------------------------------------------------------------- splashes, spray and wakes
// Spray: a pool of droplets thrown up and falling back (white, added on top, dimmer at night). Rings: foam rings that
// spread and fade on the surface (a swimmer's strokes, a splash, a boat's wake: a run of them along its track).
const NP = 700, NR = 96, TRAIL = 64;
export class WaterFx {
  constructor(scene) {
    this.p = new Float32Array(NP * 3); this.v = new Float32Array(NP * 3); this.life = new Float32Array(NP); this.max = new Float32Array(NP);
    this.col = new Float32Array(NP * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const x = c.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.1, map: new THREE.CanvasTexture(c), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.next = 0;
    const rg = new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2);
    this.rings = new THREE.InstancedMesh(rg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), NR);
    this.rings.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.rings.frustumCulled = false;
    this.ring = Array.from({ length: NR }, () => ({ x: 0, y: -1e5, z: 0, r: 0, grow: 0, t: 0, life: 0, k: 0 }));
    for (let i = 0; i < NR; i++) this.rings.setColorAt(i, new THREE.Color(0, 0, 0));
    this.nextR = 0;
    scene.add(this.rings);
    this.light = 1;
    this.trail = [];
    const tg = new THREE.BufferGeometry();
    this.tPos = new Float32Array(TRAIL * 2 * 3); this.tCol = new Float32Array(TRAIL * 2 * 3);
    tg.setAttribute('position', new THREE.BufferAttribute(this.tPos, 3).setUsage(THREE.DynamicDrawUsage));
    tg.setAttribute('color', new THREE.BufferAttribute(this.tCol, 3).setUsage(THREE.DynamicDrawUsage));
    const ti = [];
    for (let i = 0; i < TRAIL - 1; i++) { const a = i * 2; ti.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    tg.setIndex(ti);
    tg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    this.wake = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
    this.wake.frustumCulled = false;
    scene.add(this.wake);
  }
  // a droplet from (x, y, z) at velocity (vx, vy, vz), living up to `life` s
  drop(x, y, z, vx, vy, vz, life = 1.2) {
    const i = this.next; this.next = (this.next + 1) % NP;
    this.p.set([x, y, z], i * 3); this.v.set([vx, vy, vz], i * 3); this.life[i] = life; this.max[i] = life;
  }
  // a burst of n droplets thrown up round (x, y, z): speed up to `up`, spread sideways `side`
  burst(x, y, z, n, up, side) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, s = Math.random() * side;
      this.drop(x + Math.cos(a) * 0.2, y, z + Math.sin(a) * 0.2, Math.cos(a) * s, up * (0.45 + Math.random() * 0.55), Math.sin(a) * s, 0.6 + Math.random() * 0.8);
    }
  }
  // a foam ring on the surface at (x, y, z): starting radius, how fast it spreads (m/s), how long it lasts, how bright
  addRing(x, y, z, r0 = 0.3, grow = 1.2, life = 1.6, k = 0.6) {
    const R = this.ring[this.nextR]; this.nextR = (this.nextR + 1) % NR;
    Object.assign(R, { x, y, z, r: r0, grow, t: 0, life, k });
  }
  // a boat's wake: a foam ribbon off the stern that spreads and fades behind it. Points every few metres along the
  // track (x, y, z, half width); null breaks it (the boat stopped or left the water)
  wakePoint(x, y, z, w) {
    const T = this.trail;
    if (x == null) return; // (what's there fades on)
    const last = T[T.length - 1];
    if (last && (Math.hypot(x - last.x, z - last.z) > 8 || last.t > 0.5)) T.length = 0; // (a fresh start somewhere else)
    if (last && Math.hypot(x - last.x, z - last.z) < 1.6) { last.x = x; last.y = y; last.z = z; last.w = w; last.t = 0; return; }
    T.push({ x, y, z, w, t: 0 });
    if (T.length > TRAIL) T.shift();
  }
  // something falling in: strength 0..1 (a jump from a quay is ~0.5, a car ~1)
  splash(x, y, z, k = 0.5) {
    this.burst(x, y + 0.05, z, Math.round(18 + 60 * k), 2.5 + 5 * k, 0.8 + 1.8 * k);
    this.addRing(x, y, z, 0.4, 1.6 + 2 * k, 1.8, 0.8);
    this.addRing(x, y, z, 0.2, 0.9 + k, 2.4, 0.5);
  }
  shift(dx, dz) {
    for (let i = 0; i < NP; i++) { this.p[i * 3] -= dx; this.p[i * 3 + 2] -= dz; }
    for (const R of this.ring) { R.x -= dx; R.z -= dz; }
    for (const p of this.trail) { p.x -= dx; p.z -= dz; }
  }
  update(dt, light = 1) {
    // (nothing in the air, on the water or behind a boat, and all of that drawn as gone: nothing to do)
    const busy = this.trail.length > 0 || this.life.some((l) => l > 0) || this.ring.some((R) => R.t < R.life);
    if (!busy && this.idle) return;
    this.idle = !busy;
    const P = this.p, V = this.v, C = this.col;
    for (let i = 0; i < NP; i++) {
      if (this.life[i] <= 0) { C[i * 3] = C[i * 3 + 1] = C[i * 3 + 2] = 0; continue; }
      this.life[i] -= dt;
      V[i * 3 + 1] -= 9.81 * dt;
      const drag = Math.exp(-0.8 * dt);
      V[i * 3] *= drag; V[i * 3 + 2] *= drag;
      P[i * 3] += V[i * 3] * dt; P[i * 3 + 1] += V[i * 3 + 1] * dt; P[i * 3 + 2] += V[i * 3 + 2] * dt;
      const a = Math.max(0, this.life[i] / this.max[i]) * 0.45 * light;
      C[i * 3] = a; C[i * 3 + 1] = a; C[i * 3 + 2] = a * 1.04;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
    const m = new THREE.Matrix4(), col = new THREE.Color();
    for (let i = 0; i < NR; i++) {
      const R = this.ring[i];
      if (R.t < R.life) { R.t += dt; R.r += R.grow * dt * (1 - R.t / R.life * 0.6); }
      const f = R.t < R.life ? (1 - R.t / R.life) : 0;
      m.makeScale(R.r, 1, R.r).setPosition(R.x, R.y + 0.1, R.z);
      this.rings.setMatrixAt(i, m);
      this.rings.setColorAt(i, col.setScalar(f * f * R.k * 0.32 * light));
    }
    this.rings.instanceMatrix.needsUpdate = true;
    this.rings.instanceColor.needsUpdate = true;
    // the wake ribbon: each point ages, widens and fades; the ribbon's sides run square to the track
    const T = this.trail, TP = this.tPos, TC = this.tCol;
    TP.fill(0); TC.fill(0);
    for (let i = 0; i < T.length; i++) {
      const p = T[i]; p.t += dt;
      const a = T[Math.max(0, i - 1)], b = T[Math.min(T.length - 1, i + 1)];
      let dx = b.x - a.x, dz = b.z - a.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const w = p.w * (1 + p.t * 0.9), f = Math.max(0, 1 - p.t / 7) * Math.min(1, i / 2) * 0.55 * light;
      TP.set([p.x - dz * w, p.y + 0.09, p.z + dx * w, p.x + dz * w, p.y + 0.09, p.z - dx * w], i * 6);
      TC.set([f, f, f * 1.03, f, f, f * 1.03], i * 6);
    }
    while (T.length && T[0].t > 7) T.shift();
    this.wake.geometry.setDrawRange(0, Math.max(0, T.length - 1) * 6);
    this.wake.geometry.attributes.position.needsUpdate = true;
    this.wake.geometry.attributes.color.needsUpdate = true;
  }
}
