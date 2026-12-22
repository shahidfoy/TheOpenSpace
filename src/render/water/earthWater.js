import * as THREE from 'three';
import { waveNormalMap } from '../worlds/water.js';

// THE WATER ON EARTH: seas, rivers, lakes, docks and pools you can swim in and drive boats on.
//
// Where the water is comes from the OpenStreetMap water areas in each street tile (osmWorker.js waterMask): a
// 256 x 256 raster per tile with how much of each cell is water, how far it is to the shore and what kind of water it
// is. Until a tile's raster arrives (or beyond the tiles round you) the terrain's own sea (below sea level in the
// elevation data) stands in, flat and without waves.
//
// The surface: for each patch of water, its level is the lowest ground under the water near it (the elevation data
// is far coarser than a river, so the river's real level is about the lowest the terrain gets there); toward the
// banks the surface follows the ground up a little, so the coarse terrain never comes up through it. On top of that,
// a few long swells (amplitude from the kind of water, the distance to the shore and the live wind) move the
// surface; the very same sum moves the drawn mesh and floats swimmers and boats, so what you see is what holds you.
// Short ripples are only drawn (a scrolling normal map).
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
// how far the surface sits above the ground under it at most, for each kind (room for the wave troughs)
const LIFT = 0.1, SEA_AMAX = 0.7, INLAND_AMAX = 0.12;
// the swells: wavelength (m), direction (rad, from the wind's), share of the amplitude, phase
const WAVES = [[52, 0, 0.34, 0.0], [33, 0.55, 0.24, 1.7], [24, -0.6, 0.18, 4.1], [18, 1.45, 0.13, 2.3], [14, -1.8, 0.11, 5.2]];
const NW = WAVES.length;

const latOfRow = (y) => Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / NT))) / D2R;
const lonOfCol = (x) => (x / NT) * 360 - 180;
function tileXY(lat, lon) {
  const l = THREE.MathUtils.clamp(lat, -85, 85) * D2R;
  return [((lon + 180) / 360) * NT, ((1 - Math.log(Math.tan(l) + 1 / Math.cos(l)) / Math.PI) / 2) * NT];
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// what the kind byte (0..1) makes of a cell: sea and inland shares (pools: neither, so no waves)
const seaK = (b) => smooth(0.8, 0.95, b), inlandK = (b) => smooth(0.45, 0.6, b) * (1 - seaK(b));
// depth (m) from the distance to the shore (m): a shelving bank
const ramp = (d) => 0.35 + d * 0.11;

const WATER_VERT = /* glsl */ `
uniform vec3 uCam; uniform vec2 uCenter;
uniform vec2 uA; uniform vec2 uT0; uniform mat2 uJi; uniform vec2 uC0;
uniform sampler2D uMask; uniform sampler2D uSurf; uniform float uRef;
uniform vec4 uWv[${NW}]; uniform vec2 uWa[${NW}]; uniform vec2 uOrg; uniform float uT; uniform vec2 uAmp; uniform float uFade;
varying vec3 vW; varying vec2 vUv; varying vec3 vN; varying float vDist; varying vec2 vWp; varying float vH;
float dec(vec4 t) { return (t.r * 65280.0 + t.g * 255.0 - 32768.0) / 64.0 + uRef; }
float surfAt(vec2 c) {
  vec2 g = clamp(c * ${HG}.0, vec2(0.0), vec2(${HN - 1}.0 - 0.001));
  ivec2 i = ivec2(floor(g)); vec2 f = fract(g);
  float a = dec(texelFetch(uSurf, i, 0)), b = dec(texelFetch(uSurf, i + ivec2(1, 0), 0));
  float d = dec(texelFetch(uSurf, i + ivec2(0, 1), 0)), e = dec(texelFetch(uSurf, i + ivec2(1, 1), 0));
  return mix(mix(a, b, f.x), mix(d, e, f.x), f.y);
}
void main() {
  vec2 p = position.xz + uCenter;
  vec2 c = uT0 + uJi * (p - uA) - uC0;
  vUv = c / ${SIDE}.0;
  vec4 m = textureLod(uMask, vUv, 0.0);
  float base = surfAt(c);
  float sea = smoothstep(0.8, 0.95, m.b), inl = smoothstep(0.45, 0.6, m.b) * (1.0 - sea);
  vec2 dc = p - uCam.xz;
  float dist = length(dc);
  float amp = (sea * uAmp.x + inl * uAmp.y) * smoothstep(2.0, 30.0, m.g * 127.5) * (1.0 - smoothstep(uFade * 0.5, uFade, dist));
  vec2 wp = p + uOrg;
  float h = 0.0; vec2 gr = vec2(0.0);
  for (int i = 0; i < ${NW}; i++) {
    float ph = dot(uWv[i].xy, wp) * uWv[i].z - uWv[i].w * uT + uWa[i].y;
    h += uWa[i].x * sin(ph);
    gr += uWa[i].x * cos(ph) * uWv[i].z * uWv[i].xy;
  }
  vH = h;
  vN = normalize(vec3(-amp * gr.x, 1.0, -amp * gr.y));
  vec3 w = vec3(p.x, base + amp * h, p.y);
  vWp = wp;
  w.y -= dot(dc, dc) / (2.0 * ${R_EARTH}.0); // the planet's curvature, as the terrain does
  vW = w;
  vDist = length(w - uCam);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;

const WATER_FRAG = /* glsl */ `
uniform vec3 uCam; uniform sampler2D uMask; uniform sampler2D uNrm; uniform float uT;
uniform vec3 uSun; uniform vec3 uSunCol; uniform float uDay; uniform float uNight;
uniform vec3 uSkyZ; uniform vec3 uSkyH; uniform vec3 uFog; uniform float uFogK; uniform vec3 uAmb;
varying vec3 vW; varying vec2 vUv; varying vec3 vN; varying float vDist; varying vec2 vWp; varying float vH;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
void main() {
  vec4 m = texture(uMask, vUv);
  if (m.r < 0.5) discard; // dry land
  float shore = m.g * 127.5, sea = smoothstep(0.8, 0.95, m.b), pool = 1.0 - smoothstep(0.25, 0.45, m.b);
  // ripples: two scrolling layers of the wave normal map, calmer far away (where they'd only shimmer)
  vec2 q = vWp;
  vec3 r1 = texture(uNrm, q / 11.0 + uT * vec2(0.021, 0.013)).xyz * 2.0 - 1.0;
  vec3 r2 = texture(uNrm, q / 4.3 - uT * vec2(0.017, -0.029)).xyz * 2.0 - 1.0;
  float rk = (0.22 - 0.12 * pool) * (1.0 - smoothstep(40.0, 700.0, vDist));
  vec3 N = normalize(vN + vec3(r1.x + r2.x * 0.6, 0.0, r1.y + r2.y * 0.6) * rk);
  vec3 V = normalize(uCam - vW), L = normalize(uSun);
  float ndv = max(dot(N, V), 0.0);
  // (a toned-down Fresnel: the anime look keeps the water's colour, with the sky only washing over it far out)
  float fres = 0.02 + 0.7 * pow(1.0 - ndv, 5.0);
  vec3 R = reflect(-V, N);
  vec3 sky = mix(uSkyH, uSkyZ, smoothstep(0.0, 0.4, R.y)) * (0.2 + 0.6 * uDay) + vec3(0.01, 0.015, 0.03);
  // the body of the water: clear turquoise over the shallows, deep blue-green further out (teal in rivers, a
  // painted pale blue in pools), lit by the sun and the sky's fill
  vec3 deepC = mix(vec3(0.03, 0.15, 0.17), vec3(0.02, 0.12, 0.22), sea);
  vec3 shallowC = mix(vec3(0.1, 0.32, 0.3), vec3(0.12, 0.45, 0.48), sea);
  vec3 body = mix(shallowC, deepC, smoothstep(1.0, 22.0, shore));
  body = mix(body, vec3(0.25, 0.68, 0.82), pool);
  body *= uAmb * 1.4 + uSunCol * max(L.y, 0.0) * 0.55;
  vec3 col = mix(body, sky, fres * (1.0 - 0.4 * pool));
  // the sun's glint: sharp, with a softer sheen round it
  float sd = max(dot(R, L), 0.0);
  col += uSunCol * (pow(sd, 380.0) * 5.0 + pow(sd, 40.0) * 0.07) * smoothstep(-0.02, 0.06, L.y);
  // foam: a broken white line where the water meets the shore, and on the sea's crests in a wind
  float fn = vnoise(q * 0.45 + uT * 0.35) * 0.6 + vnoise(q * 1.7 - uT * 0.5) * 0.4;
  float edge = (1.0 - smoothstep(0.5, 0.62, m.r)) + (1.0 - smoothstep(0.4, 2.6, shore)) * (1.0 - pool);
  float crest = sea * smoothstep(0.55, 0.9, vH) * (1.0 - smoothstep(120.0, 600.0, vDist));
  float foam = clamp(edge * smoothstep(0.35, 0.6, fn) + crest * smoothstep(0.55, 0.8, fn) * 0.7, 0.0, 1.0);
  col = mix(col, vec3(0.92, 0.96, 1.0) * (uAmb * 1.2 + uSunCol * max(L.y, 0.0) * 0.8), foam * 0.85);
  float f = 1.0 - exp(-vDist * uFogK);
  gl_FragColor = vec4(mix(col, uFog, clamp(f, 0.0, 1.0)), 1.0);
}`;

// a disc of rings round (0, 0): a dense centre, then rings that widen out to MESH_R
function discGeometry() {
  const SEGS = 160, radii = [0];
  let r = 0.6;
  while (r < 14) { radii.push(r); r += 0.6; }
  while (r < MESH_R) { radii.push(r); r *= 1.042; }
  radii.push(MESH_R);
  const pos = [0, 0, 0], idx = [];
  for (let i = 1; i < radii.length; i++) for (let s = 0; s < SEGS; s++) {
    const a = (s / SEGS) * Math.PI * 2;
    pos.push(Math.cos(a) * radii[i], 0, Math.sin(a) * radii[i]);
  }
  for (let s = 0; s < SEGS; s++) idx.push(0, 1 + ((s + 1) % SEGS), 1 + s);
  for (let i = 1; i < radii.length - 1; i++) for (let s = 0; s < SEGS; s++) {
    const a = 1 + (i - 1) * SEGS + s, b = 1 + (i - 1) * SEGS + ((s + 1) % SEGS), c = a + SEGS, d = b + SEGS;
    idx.push(a, b, c, b, d, c);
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
    this.surf = new Float32Array(HN * HN);
    this.depth = new Float32Array(HN * HN);
    this.known = new Uint8Array(SIDE * SIDE); // which of the 25 tiles have reported (water or none)
    this.rect = new THREE.Vector4(2, 2, 1, 0); // the raster's mercator rect (x0, y0, size, on), for the terrain's shading
    this.cx = null; this.cy = null;
    this.ref = 0;
    this.amp = { sea: 0.3, inland: 0.05 };
    this.wind = 0;
    this.org = new THREE.Vector2();
    this.cam = new THREE.Vector2();
    this.fade = MESH_R * 0.5;
    // scene → tile coordinates (an affine fit round an anchor near you; re-fitted as you move)
    this.A = new THREE.Vector2(1e9, 1e9); this.T0 = new THREE.Vector2();
    this.ji = [1, 0, 0, 1];
    this.anchorOrigin = null;

    const maskTex = new THREE.DataTexture(this.mask, SIDE * WM, SIDE * WM, THREE.RGBAFormat, THREE.UnsignedByteType);
    maskTex.magFilter = maskTex.minFilter = THREE.LinearFilter; maskTex.generateMipmaps = false;
    const surfData = new Uint8Array(HN * HN * 4);
    const surfTex = new THREE.DataTexture(surfData, HN, HN, THREE.RGBAFormat, THREE.UnsignedByteType);
    surfTex.magFilter = surfTex.minFilter = THREE.NearestFilter; surfTex.generateMipmaps = false;
    this.maskTex = maskTex; this.surfTex = surfTex; this.surfData = surfData;
    const nrm = waveNormalMap(256, 11);
    const U = view.osm.U;
    this.U = {
      uCam: { value: new THREE.Vector3() }, uCenter: { value: new THREE.Vector2() },
      uA: { value: new THREE.Vector2() }, uT0: { value: new THREE.Vector2() }, uJi: { value: new THREE.Matrix2() }, uC0: { value: new THREE.Vector2() },
      uMask: { value: maskTex }, uSurf: { value: surfTex }, uRef: { value: 0 }, uNrm: { value: nrm },
      uWv: { value: WAVES.map(() => new THREE.Vector4()) }, uWa: { value: WAVES.map(([, , s, ph]) => new THREE.Vector2(s, ph)) },
      uOrg: { value: this.org }, uT: { value: 0 }, uAmp: { value: new THREE.Vector2() }, uFade: { value: this.fade },
      uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uDay: { value: 1 },
      uNight: U.uNight, uSkyZ: U.uSkyZ, uSkyH: U.uSkyH, uFog: U.uFog, uFogK: U.uFogK, uAmb: U.uAmb,
    };
    const mat = new THREE.ShaderMaterial({ uniforms: this.U, vertexShader: WATER_VERT, fragmentShader: WATER_FRAG, });
    this.mesh = new THREE.Mesh(discGeometry(), mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = -1;
    view.scene.add(this.mesh);
    this.fx = new WaterFx(view.scene);
    this.setWind(5, 250);
  }

  // the live wind (m/s, and where it blows from, degrees): the sea's swell grows with it
  setWind(speed, from) {
    this.wind = speed;
    this.amp.sea = THREE.MathUtils.clamp(0.16 + speed * 0.045, 0.14, SEA_AMAX);
    this.amp.inland = THREE.MathUtils.clamp(0.025 + speed * 0.006, 0.02, INLAND_AMAX);
    const toward = (from + 180) * D2R; // the waves run with the wind
    const bx = Math.sin(toward), bz = -Math.cos(toward);
    this.waves = WAVES.map(([len, dir, share, ph], i) => {
      const c = Math.cos(dir), s = Math.sin(dir), k = (Math.PI * 2) / len;
      const dx = bx * c - bz * s, dz = bx * s + bz * c;
      this.U.uWv.value[i].set(dx, dz, k, Math.sqrt(9.81 * k));
      return [dx, dz, k, Math.sqrt(9.81 * k), share, ph];
    });
    this.U.uAmp.value.set(this.amp.sea, this.amp.inland);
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
    U.uA.value.copy(this.A); U.uT0.value.copy(this.T0);
    U.uJi.value.set(this.ji[0], this.ji[2], this.ji[1], this.ji[3]); // (Matrix2.set is row-major)
  }

  // a street tile's water arrived (or the terrain under it got finer): its surface and depth grids
  tileGrids(T) {
    const m = T.mask, n = HG + 1, view = this.view;
    const surf = new Float32Array(n * n), depth = new Float32Array(n * n), ground = new Float32Array(n * n), wet = new Uint8Array(n * n);
    const kind = new Float32Array(n * n), shore = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i;
      // the raster under this node (nearest cell)
      const ci = Math.min(WM - 1, Math.floor((i / HG) * WM)), cj = Math.min(WM - 1, Math.floor((j / HG) * WM)), c = (cj * WM + ci) * 4;
      // wet if any raster cell round the node is water (so the surface reaches the shoreline)
      let w = 0;
      for (let dj = -3; dj <= 3 && !w; dj += 3) for (let di = -3; di <= 3; di += 3) {
        const a = Math.min(WM - 1, Math.max(0, ci + di)), b = Math.min(WM - 1, Math.max(0, cj + dj));
        if (m[(b * WM + a) * 4] > 64) { w = 1; break; }
      }
      wet[k] = w;
      kind[k] = m[c + 2] / 255; shore[k] = m[c + 1] * 0.5;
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
      let lvl = Infinity;
      if (low[k] !== Infinity) {
        let sum = 0, cnt = 0;
        for (let dj = -B; dj <= B; dj++) for (let di = -B; di <= B; di++) {
          const a = i + di, b = j + dj;
          if (a < 0 || b < 0 || a >= n || b >= n) continue;
          const q = b * n + a;
          if (wet[q] && low[q] !== Infinity) { sum += low[q]; cnt++; }
        }
        lvl = cnt ? Math.min(low[k] + 0.5, sum / cnt) : low[k];
      }
      const g = ground[k];
      // Toward the banks the surface rides up over the coarse ground (a 75 m elevation grid can't see a 40 m river
      // or a canal: its triangles span from bank to bank), so the drawn ground never comes up through the water.
      // The sea stays at sea level: where the elevation data has land under it (a pier, a newer quay), that ground
      // shows through, drawn as water.
      const sk = seaK(kind[k]), ik = inlandK(kind[k]);
      if (sk > 0.5) lvl = 0;
      const base = lvl === Infinity ? g : Math.max(lvl, Math.min(g, lvl + (sk > 0.5 ? 0.5 : 8)));
      surf[k] = base + LIFT + (sk * SEA_AMAX + ik * INLAND_AMAX) * smooth(2, 30, shore[k]);
    }
    T.surf = surf; T.depth = depth;
  }

  // the 25 tiles round (cx, cy) into the textures and the arrays the physics reads
  compose(cx, cy) {
    const W = SIDE * WM, D = this.mask;
    D.fill(0); this.surf.fill(0); this.depth.fill(0); this.known.fill(0);
    // the heights are stored round a reference (16 bits, 1/64 m): the ground where you are
    let ref = null;
    for (let dy = -RR; dy <= RR; dy++) for (let dx = -RR; dx <= RR; dx++) {
      const x = (((cx + dx) % NT) + NT) % NT, y = cy + dy;
      const T = this.tiles.get(`${x}/${y}`);
      if (!T) continue;
      this.known[(dy + RR) * SIDE + dx + RR] = 1;
      if (!T.mask) continue;
      const ox = (dx + RR) * WM, oy = (dy + RR) * WM;
      for (let j = 0; j < WM; j++) D.set(T.mask.subarray(j * WM * 4, (j + 1) * WM * 4), ((oy + j) * W + ox) * 4);
      if (!T.surf) continue;
      const gx = (dx + RR) * HG, gy = (dy + RR) * HG, n = HG + 1;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const k = (gy + j) * HN + gx + i;
        this.surf[k] = T.surf[j * n + i]; this.depth[k] = T.depth[j * n + i];
        if (ref == null) ref = T.surf[j * n + i];
      }
    }
    this.ref = Math.round(ref ?? 0);
    const S = this.surfData;
    for (let k = 0; k < HN * HN; k++) {
      const v = THREE.MathUtils.clamp(Math.round((this.surf[k] - this.ref) * 64 + 32768), 0, 65535);
      S[k * 4] = v >> 8; S[k * 4 + 1] = v & 255; S[k * 4 + 2] = 0; S[k * 4 + 3] = 255;
    }
    this.maskTex.needsUpdate = true; this.surfTex.needsUpdate = true;
    this.U.uRef.value = this.ref;
    this.U.uC0.value.set(cx - RR, cy - RR);
    this.cx = cx; this.cy = cy;
    this.any = false;
    for (let dy = -RR; dy <= RR && !this.any; dy++) for (let dx = -RR; dx <= RR; dx++) if (this.tiles.get(`${(((cx + dx) % NT) + NT) % NT}/${cy + dy}`)?.mask) { this.any = true; break; }
    this.rect.set((cx - RR) / NT, (cy - RR) / NT, SIDE / NT, this.any ? 1 : 0);
  }

  // pick up the street tiles' water (the OSM layer holds the tiles)
  sync(cx, cy) {
    let fresh = cx !== this.cx || cy !== this.cy;
    let budget = 1; // grids built per frame (each reads ~4000 terrain heights)
    for (let dy = -RR; dy <= RR; dy++) for (let dx = -RR; dx <= RR; dx++) {
      const x = (((cx + dx) % NT) + NT) % NT, y = cy + dy, key = `${x}/${y}`;
      const ot = this.view.osm.tiles.get(key);
      if (!ot?.data) continue;
      let T = this.tiles.get(key);
      if (!T || T.id !== ot.data.id) { T = { x, y, id: ot.data.id, mask: ot.data.water || null, surf: null, depth: null, hz: -1 }; this.tiles.set(key, T); fresh = true; }
      if (!T.mask) continue;
      const hz = this.view.heightZoom(latOfRow(y + 0.5), lonOfCol(x + 0.5));
      if (hz > T.hz && budget > 0) { this.tileGrids(T); T.hz = hz; budget--; fresh = true; }
    }
    // forget tiles far away (only their water is kept, never the street tile's own data: that held on to the buildings and
    // roads of up to 35 tiles you had left, over a gigabyte)
    if (this.tiles.size > 40) for (const [k, T] of this.tiles) if (Math.abs(T.y - cy) > RR + 2 || Math.min(Math.abs(T.x - cx), NT - Math.abs(T.x - cx)) > RR + 2) this.tiles.delete(k);
    if (fresh) this.compose(cx, cy);
  }

  // ---------------------------------------------------------------- queries (the physics)
  // bilinear read of the raster at composite tile coords (cu, cv) → [cover, shore m, kind 0..1]
  maskAt(cu, cv, out) {
    const W = SIDE * WM, fx = cu * WM - 0.5, fy = cv * WM - 0.5;
    const i = Math.floor(fx), j = Math.floor(fy), a = fx - i, b = fy - j, D = this.mask;
    const at = (ii, jj, ch) => { ii = Math.min(W - 1, Math.max(0, ii)); jj = Math.min(W - 1, Math.max(0, jj)); return D[(jj * W + ii) * 4 + ch]; };
    for (let ch = 0; ch < 3; ch++) out[ch] = ((at(i, j, ch) * (1 - a) + at(i + 1, j, ch) * a) * (1 - b) + (at(i, j + 1, ch) * (1 - a) + at(i + 1, j + 1, ch) * a) * b) / 255;
    out[1] *= 127.5;
    return out;
  }
  gridAt(A, cu, cv) {
    const g0 = Math.min(HN - 1.001, Math.max(0, cu * HG)), g1 = Math.min(HN - 1.001, Math.max(0, cv * HG));
    const i = Math.floor(g0), j = Math.floor(g1), a = g0 - i, b = g1 - j, k = j * HN + i;
    return (A[k] * (1 - a) + A[k + 1] * a) * (1 - b) + (A[k + HN] * (1 - a) + A[k + HN + 1] * a) * b;
  }
  // the swell's height (before scaling) and slope at a scene point
  swell(x, z, out) {
    const px = x + this.org.x, pz = z + this.org.y;
    let h = 0, gx = 0, gz = 0;
    for (const [dx, dz, k, w, share, ph] of this.waves) {
      const p = (dx * px + dz * pz) * k - w * this.t + ph;
      h += share * Math.sin(p);
      const c = share * Math.cos(p) * k;
      gx += c * dx; gz += c * dz;
    }
    out.h = h; out.gx = gx; out.gz = gz;
    return out;
  }

  // the water at scene point (x, z): null on dry land, else { y: the surface there now (with the swell), base: the
  // still surface, depth (m, from the still surface to the bed), bed, kind ('sea' | 'inland' | 'pool'), shore (m),
  // amp: the swell's amplitude here }. The same numbers move the drawn mesh.
  at(x, z, out = {}) {
    const tc = this.toTile(x, z, _tc);
    const cu = tc[0] - (this.cx - RR), cv = tc[1] - (this.cy - RR);
    const inside = this.cx != null && this.anchorOrigin === this.view.origin && cu >= 0 && cv >= 0 && cu < SIDE && cv < SIDE;
    if (inside && this.known[Math.floor(cv) * SIDE + Math.floor(cu)]) {
      const m = this.maskAt(cu, cv, _m);
      if (m[0] < 0.5) return null;
      const base = this.gridAt(this.surf, cu, cv);
      const kind = m[2] > 0.8 ? 'sea' : m[2] > 0.45 ? 'inland' : 'pool';
      // shelving from the shore; pools 1.7 m, rivers and lakes to 7 m, the sea as deep as its floor in the elevation data
      const cap = kind === 'pool' ? 1.7 : kind === 'inland' ? 7 : Math.max(7, this.gridAt(this.depth, cu, cv));
      const depth = Math.max(0.3, Math.min(cap, ramp(m[1])));
      const fade = 1 - smooth(this.fade * 0.5, this.fade, Math.hypot(x - this.cam.x, z - this.cam.y));
      const amp = (seaK(m[2]) * this.amp.sea + inlandK(m[2]) * this.amp.inland) * smooth(2, 30, m[1]) * fade;
      this.swell(x, z, _sw);
      out.base = base; out.y = base + amp * _sw.h; out.depth = depth; out.bed = base - depth; out.kind = kind; out.shore = m[1]; out.amp = amp;
      out.slopeX = amp * _sw.gx; out.slopeZ = amp * _sw.gz;
      return out;
    }
    // no street tile here yet: the terrain's own sea (below sea level in the elevation data), flat
    const raw = this.view.groundAtXZ(x, z, true);
    if (!(raw < -1)) return null;
    out.base = 0; out.y = 0; out.depth = Math.min(40, -raw); out.bed = -out.depth; out.kind = 'sea'; out.shore = 99; out.amp = 0; out.slopeX = 0; out.slopeZ = 0;
    return out;
  }
  // just the surface height (or null)
  surfaceAt(x, z) { const w = this.at(x, z, _q); return w ? w.y : null; }

  // ---------------------------------------------------------------- per frame
  // focus: where you are (scene); env: { sun (dir), sunCol (Color), day, wind, windFrom, originM }
  update(dt, focus, camera, env) {
    this.t += dt;
    const osm = this.view.osm, on = osm.group.visible;
    this.mesh.visible = on && this.any;
    if (!on) return;
    if (env.wind != null && (Math.abs(env.wind - this.wind) > 0.3 || this.windFrom !== env.windFrom)) { this.windFrom = env.windFrom; this.setWind(env.wind, env.windFrom ?? 250); }
    const g = this.geo.unproject(focus.x, focus.z);
    const [fx, fy] = tileXY(g.lat, g.lon);
    if (this.anchorOrigin !== this.view.origin || Math.hypot(focus.x - this.A.x, focus.z - this.A.y) > 600) this.anchor(focus.x, focus.z);
    this.sync(Math.floor(fx), Math.floor(fy));
    this.org.set(env.originM.x, env.originM.z);
    this.cam.set(camera.position.x, camera.position.z);
    const U = this.U;
    U.uT.value = this.t;
    U.uCam.value.copy(camera.position);
    // the disc follows the camera in 4 m steps (its rings are fixed to the camera, not the water)
    U.uCenter.value.set(Math.round(camera.position.x / 4) * 4, Math.round(camera.position.z / 4) * 4);
    U.uSun.value.copy(env.sun); U.uSunCol.value.copy(env.sunCol); U.uDay.value = env.day;
    this.fx.update(dt, 0.25 + 0.75 * env.day);
  }
  shift(dx, dz) { this.fx.shift(dx, dz); }
}
const _tc = [0, 0], _m = [0, 0, 0], _sw = { h: 0, gx: 0, gz: 0 }, _q = {};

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
