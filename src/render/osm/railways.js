import * as THREE from 'three';
import { Trains } from './trains.js';
import { lineAt, lineOfTrack, loadLines } from './railLines.js';
import { cellSteps, freeArray, joinCells } from './meshCells.js';
import { bounds, gpuOnly } from '../lean.js';
import { LevelCrossings } from './levelCrossing.js';
import { inPoly as inRing } from './bridgeAreas.js';
import { overCuts } from './overCuts.js';
import { boxOf, inStreet, panels, streetsOver, toStreets } from './crossDeck.js';
import { Bin } from './overRoad.js';
import { cutGuards, cutStair, nearCut, nearLine, railAt } from './cutStair.js';
import { Obstacles, UP, drawStair, planStair, railing, stretch } from './stationStairs.js';
import { plateauAt } from '../../data/plateau.js';
import { onJr } from '../../data/shibuyaRail.js';
import { HALL } from './shibuyaStation.js';
import { WELL, along, inTube } from './ginzaStation.js';
import { insidePoly } from './streetParkour.js';
import { latOfRow, lonOfCol } from './osmLayer.js';
import { nightSign } from './signLight.js';
import { TOP, cutHalls, hall as openHall, letGo, moved, reached } from './hallCut.js';

// THE RAILWAY, per map tile (data from railWorker.js and the rail ribbons of osmWorker roads()):
//  · steel rails on concrete sleepers along every surface and elevated track, catenary masts where it's electrified,
//    a concrete beam for a monorail
//  · the subway: tunnels at their mapped depth (layer -1 ≈ 8 m down, each layer below another 5 m), lit, with track
//  · the walkways underground: concourses and passages at their mapped level (each level 5 m), the stairs between
//    them and up to the street, with an entrance canopy where they come up
//  · stations: platforms at the real station (an island between the tracks underground, side platforms with a canopy
//    on the surface), the station's real name on the boards in Japanese and English, and a stair from the platform
//    to the nearest concourse
// What you can stand on underground (floorAt) and where you may walk there (walkable) come from the same pieces.
// Trains run on all of it (trains.js).

const LEVEL = 5;          // m per mapped level of a walkway
const TUN0 = 8, TUN_STEP = 5; // the rail top of a layer -1 tunnel, and each layer below (m under the street)
const CORR_W = 5, STAIR_W = 3.2, CORR_H = 3.3; // passage width, stair width, headroom (m)
const TUN_W = 2.7, TUN_H = 5.4, TUN_NEAR = 9; // a tunnel's half-width and height; tracks nearer than TUN_NEAR share one
const SEG = 8;            // track split (m) so it follows the ground
const PLAT_Y = 1.1;       // platform above the rail top (m)
const GC = 16;            // floor grid cell (m)

// materials (shared): built once
let M = null;
function mats() {
  if (M) return M;
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, side: THREE.DoubleSide, ...o });
  // the track bed: concrete sleepers every 0.6 m on ballast (a small canvas, repeated along the track)
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#5d5952'; g.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 500; i++) { const v = 70 + Math.random() * 60; g.fillStyle = `rgb(${v},${v - 4},${v - 10})`; g.fillRect(Math.random() * 64, Math.random() * 64, 2, 2); }
  g.fillStyle = '#9b9890'; g.fillRect(6, 4, 52, 22); g.fillRect(6, 36, 52, 22); // two sleepers per tile
  const bed = new THREE.CanvasTexture(c); bed.wrapS = bed.wrapT = THREE.RepeatWrapping; bed.colorSpace = THREE.SRGBColorSpace; bed.anisotropy = 4;
  M = {
    bed: std({ map: bed }),
    street: (() => { // a rail laid in the street, across: the sealed joint in the paving, the steel's running face, its groove, the lip
      const c2 = document.createElement('canvas'); c2.width = 32; c2.height = 4;
      const q = c2.getContext('2d');
      for (const [x, w, v] of [[0, 32, '#3b3c40'], [9, 7, '#b4b8be'], [16, 5, '#17181b'], [21, 3, '#8e9298']]) { q.fillStyle = v; q.fillRect(x, 0, w, 4); }
      const tx = new THREE.CanvasTexture(c2); tx.colorSpace = THREE.SRGBColorSpace; tx.wrapT = THREE.RepeatWrapping; tx.anisotropy = 8;
      return std({ map: tx, side: THREE.FrontSide, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12 }); // (over the road's own: osmShaders.js)
    })(),
    rail: std({ color: 0x8a8d92, metalness: 0.85, roughness: 0.35 }),
    concrete: std({ color: 0x9a978f, emissive: 0x262523 }),
    tunnel: std({ color: 0x7d7b76, emissive: 0x1c1b1a }),
    hallWall: std({ color: 0xe7e3da, emissive: 0x5a5852 }),
    floor: std({ color: 0xc9c5bc, roughness: 0.6, emissive: 0x3c3a36 }),
    stair: std({ color: 0xb5b0a6, roughness: 0.7, emissive: 0x34322e }),
    ceil: std({ color: 0xd9d6cf, emissive: 0x6a6862 }),
    roadHall: std({ color: 0x8f8d87, emissive: 0x2c2a26, side: THREE.DoubleSide }), // (a road's tunnel through a building: concrete)
    joint: std({ color: 0x4a4844, emissive: 0x0c0c0b }), // (between two of its panels)
    light: new THREE.MeshBasicMaterial({ color: 0xfff6e0, side: THREE.DoubleSide }),
    tactile: std({ color: 0xf2c200, roughness: 0.6 }),
    steel: std({ color: 0x6e737a, metalness: 0.6, roughness: 0.45 }),
    canopy: std({ color: 0xe8e8e4, metalness: 0.2, roughness: 0.5 }),
    glass: std({ color: 0x9fb8c4, metalness: 0.1, roughness: 0.1, transparent: true, opacity: 0.45 }),
    beam: std({ color: 0xb8b5ae }),
    pit: (() => {
      const c2 = document.createElement('canvas'); c2.width = 32; c2.height = 64;
      const q = c2.getContext('2d');
      for (let i = 0; i < 64; i++) { const v = 150 - i * 1.6; q.fillStyle = `rgb(${v},${v},${v - 4})`; q.fillRect(0, i, 32, 1); }
      for (let i = 0; i < 64; i += 4) { q.fillStyle = 'rgba(20,20,22,0.55)'; q.fillRect(0, i, 32, 1); }
      q.fillStyle = '#e0b400'; q.fillRect(0, 0, 32, 2);
      const tx = new THREE.CanvasTexture(c2); tx.colorSpace = THREE.SRGBColorSpace; tx.wrapT = THREE.ClampToEdgeWrapping; tx.flipY = false; // (the canvas top, the pavement edge, at v = 0)
      return new THREE.MeshBasicMaterial({ map: tx, side: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -2 });
    })(),
  };
  // ALL THE PLAIN COLOURS IN ONE. A dozen paints (steel, concrete, tile, tactile yellow …) in squares of 400 m were a
  // hundred draws round a big station. A tile's pieces go together by what they do (cast a shadow, stop the ride's
  // camera, lie under the street: paintOver), each point carrying the number of its paint, and look just as they did
  M.paints = ['rail', 'concrete', 'tunnel', 'hallWall', 'floor', 'stair', 'ceil', 'tactile', 'steel', 'canopy', 'beam'].map((k) => M[k]);
  M.all = std({});
  const n = M.paints.length, U = { uPaint: { value: M.paints.map((m) => m.color) }, uGlow: { value: M.paints.map((m) => m.emissive) }, uFeel: { value: M.paints.map((m) => new THREE.Vector2(m.roughness, m.metalness)) } };
  M.all.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = `attribute float aPaint;\nuniform vec3 uPaint[${n}];\nuniform vec3 uGlow[${n}];\nuniform vec2 uFeel[${n}];\nvarying vec3 vPaint;\nvarying vec3 vGlow;\nvarying vec2 vFeel;\n${sh.vertexShader}`
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  int pk = int(aPaint + 0.5); vPaint = uPaint[pk]; vGlow = uGlow[pk]; vFeel = uFeel[pk];');
    sh.fragmentShader = `varying vec3 vPaint;\nvarying vec3 vGlow;\nvarying vec2 vFeel;\n${sh.fragmentShader}`
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= vPaint;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFeel.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFeel.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vGlow;');
  };
  M.all.customProgramCacheKey = () => 'rail-paints';
  return M;
}
// → the pieces to cut into squares: those in plain paints put together, the rest as they are
function* paintOver(list, MM) {
  const out = [], sets = new Map();
  for (const o of list) {
    const k = MM.paints.indexOf(o.material);
    if (k < 0) { out.push(o); continue; }
    const key = `${!!o.castShadow}|${!!o.userData.railSolid}|${!!o.userData.down}`;
    let L = sets.get(key); if (!L) sets.set(key, (L = []));
    L.push([o, k]);
  }
  for (const L of sets.values()) {
    if (L.length === 1) { out.push(L[0][0]); continue; }
    yield;
    let nv = 0, ni = 0;
    for (const [o] of L) { nv += o.geometry.attributes.position.count; ni += o.geometry.index.count; }
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), K = new Uint8Array(nv), I = new Uint32Array(ni);
    let v = 0, i = 0;
    for (const [o, k] of L) {
      const G = o.geometry, X = G.index.array, n = G.attributes.position.count;
      P.set(G.attributes.position.array, v * 3); N.set(G.attributes.normal.array, v * 3); K.fill(k, v, v + n);
      for (let j = 0; j < X.length; j++) I[i++] = X[j] + v;
      v += n;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    geo.setAttribute('aPaint', new THREE.BufferAttribute(K, 1));
    geo.setIndex(new THREE.BufferAttribute(I, 1));
    const m = new THREE.Mesh(geo, MM.all);
    m.castShadow = L[0][0].castShadow; m.userData.railSolid = L[0][0].userData.railSolid;
    out.push(m);
  }
  return out;
}

// --------------------------------------------------------------- geometry helpers (into flat arrays)
class Geo {
  constructor() { this.p = []; this.n = []; this.u = []; this.i = []; }
  quad(a, b, c, d, nrm, uv = [0, 0, 1, 0, 1, 1, 0, 1]) { // a b c d counter-clockwise seen from the normal side
    const s = this.p.length / 3;
    for (const q of [a, b, c, d]) this.p.push(q[0], q[1], q[2]);
    for (let k = 0; k < 4; k++) this.n.push(nrm[0], nrm[1], nrm[2]);
    this.u.push(...uv);
    this.i.push(s, s + 1, s + 2, s, s + 2, s + 3);
  }
  box(cx, cy, cz, sx, sy, sz, rot = 0) { // axis box, turned about y
    const c = Math.cos(rot), s = Math.sin(rot);
    const P = (x, y, z) => [cx + x * c + z * s, cy + y, cz - x * s + z * c];
    const hx = sx / 2, hz = sz / 2;
    const v = [P(-hx, 0, -hz), P(hx, 0, -hz), P(hx, 0, hz), P(-hx, 0, hz), P(-hx, sy, -hz), P(hx, sy, -hz), P(hx, sy, hz), P(-hx, sy, hz)];
    const N = (x, z) => [x * c + z * s, 0, -x * s + z * c];
    this.quad(v[4], v[7], v[6], v[5], [0, 1, 0]);
    this.quad(v[3], v[2], v[6], v[7], N(0, 1)); this.quad(v[1], v[0], v[4], v[5], N(0, -1));
    this.quad(v[2], v[1], v[5], v[6], N(1, 0)); this.quad(v[0], v[3], v[7], v[4], N(-1, 0));
  }
  mesh(mat, shadow = false) {
    if (!this.i.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setIndex(this.i);
    const m = new THREE.Mesh(g, mat); // (its cells get their own bounds: buildNow)
    m.receiveShadow = true; m.castShadow = shadow;
    m.userData.track = true; // (buildNow cuts it into cells)
    return m;
  }
}

// a polyline split to ≤ step metres: [{x, z, s (along), i (source segment), f (fraction)}]
function dense(pts, step = SEG) {
  const out = [];
  let s = 0;
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const ax = pts[i], az = pts[i + 1], bx = pts[i + 2], bz = pts[i + 3], L = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.ceil(L / step));
    for (let k = i === 0 ? 0 : 1; k <= n; k++) out.push({ x: ax + ((bx - ax) * k) / n, z: az + ((bz - az) * k) / n, s: s + (L * k) / n, i: i / 2, f: k / n });
    s += L;
  }
  return out;
}
// the corners of a street tramway's mapped line rounded off, as its rails must be (its ends stay: the next piece meets them)
function rounded(P, passes = 5) {
  for (let k = 0; k < passes; k++) {
    let px = P[0].x, pz = P[0].z;
    for (let i = 1; i + 1 < P.length; i++) {
      const q = P[i], n = P[i + 1], x = q.x, z = q.z;
      q.x += ((px + n.x) / 2 - x) * 0.5; q.z += ((pz + n.z) / 2 - z) * 0.5;
      px = x; pz = z;
    }
  }
  for (let i = 1; i < P.length; i++) P[i].s = P[i - 1].s + Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z);
  return P;
}
// left normal at each point of a dense line
function normals(P) {
  return P.map((q, i) => {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1;
    return [-dz / L, dx / L];
  });
}
// a ribbon along P: offsets o0..o1 across (left +), at heights y(i) + dy. From the lower offset to the higher it faces up,
// the other way round down (a ceiling). (Its front must be on the side its normal points to: the materials are double-sided
// and turn the normal round on a back face, which had every track bed and platform lit from below, nearly black)
function ribbon(G, P, N, y, o0, o1, dy, v = 0.6) {
  const up = [0, o1 > o0 ? 1 : -1, 0];
  for (let i = 0; i + 1 < P.length; i++) {
    const a = P[i], b = P[i + 1], na = N[i], nb = N[i + 1];
    G.quad([a.x + na[0] * o0, y[i] + dy, a.z + na[1] * o0], [a.x + na[0] * o1, y[i] + dy, a.z + na[1] * o1],
      [b.x + nb[0] * o1, y[i + 1] + dy, b.z + nb[1] * o1], [b.x + nb[0] * o0, y[i + 1] + dy, b.z + nb[1] * o0],
      up, [0, a.s / v, 1, a.s / v, 1, b.s / v, 0, b.s / v]);
  }
}
// a wall along P at offset o, from y+y0 to y+y1, facing toward `inward` (+1: toward the left side)
function wall(G, P, N, y, o, y0, y1, facing) {
  for (let i = 0; i + 1 < P.length; i++) {
    const a = P[i], b = P[i + 1], na = N[i], nb = N[i + 1];
    const A = [a.x + na[0] * o, a.z + na[1] * o], B = [b.x + nb[0] * o, b.z + nb[1] * o];
    const n = [-na[0] * facing, 0, -na[1] * facing];
    const q = [[A[0], y[i] + y0, A[1]], [B[0], y[i + 1] + y0, B[1]], [B[0], y[i + 1] + y1, B[1]], [A[0], y[i] + y1, A[1]]];
    if (facing > 0) G.quad(q[1], q[0], q[3], q[2], n); else G.quad(q[0], q[1], q[2], q[3], n);
  }
}
// a wall along P at offset o from heights y0[i] up to y1[i] (skipped where it has no height)
function wallTo(G, P, N, y0, y1, o, facing) {
  for (let i = 0; i + 1 < P.length; i++) {
    if (y1[i] - y0[i] < 0.02 && y1[i + 1] - y0[i + 1] < 0.02) continue;
    const a = P[i], b = P[i + 1], na = N[i], nb = N[i + 1];
    const A = [a.x + na[0] * o, a.z + na[1] * o], B = [b.x + nb[0] * o, b.z + nb[1] * o];
    const n = [-na[0] * facing, 0, -na[1] * facing];
    const t0 = Math.max(y0[i], y1[i]), t1 = Math.max(y0[i + 1], y1[i + 1]);
    const q = [[A[0], y0[i], A[1]], [B[0], y0[i + 1], B[1]], [B[0], t1, B[1]], [A[0], t0, A[1]]];
    if (facing > 0) G.quad(q[1], q[0], q[3], q[2], n); else G.quad(q[0], q[1], q[2], q[3], n);
  }
}
// runs of true in a mask: [[first, last], …]
function runs(mask) {
  const out = [];
  for (let i = 0; i < mask.length;) {
    if (!mask[i]) { i++; continue; }
    let j = i;
    while (j + 1 < mask.length && mask[j + 1]) j++;
    out.push([i, j]); i = j + 1;
  }
  return out;
}
// the subway sign over an entrance: 地下鉄 / SUBWAY, lit (a plain box, two faces)
const SIGN_GEO = new THREE.BoxGeometry(0.9, 0.55, 0.12);
const signM = new Map();
function signMat(region) {
  const [big, small] = region.asia && region.lon > 129.6 ? ['地下鉄', 'SUBWAY'] : region.uk ? ['UNDERGROUND', ''] : region.americas ? ['SUBWAY', ''] : ['METRO', ''];
  if (signM.has(big)) return signM.get(big);
  const c = document.createElement('canvas'); c.width = 256; c.height = 160;
  const g = c.getContext('2d');
  g.fillStyle = '#123a6b'; g.fillRect(0, 0, 256, 160);
  g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = 'bold 58px "Hiragino Sans", "Yu Gothic", "Noto Sans JP", sans-serif'; g.fillText(big, 128, small ? 62 : 82, 236);
  g.font = '600 30px "Segoe UI", "Helvetica Neue", sans-serif'; g.fillText(small, 128, 124);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const side = new THREE.MeshBasicMaterial({ color: 0x123a6b });
  const face = nightSign(new THREE.MeshBasicMaterial({ map: t }));
  const m = [side, side, side, side, face, face];
  signM.set(big, m);
  return m;
}
// two steel rails (a top and two sides each) at gauge g, rail top at y + top
function rails(G, P, N, y, gauge, top) {
  for (const side of [-1, 1]) {
    const o = (side * gauge) / 2;
    ribbon(G, P, N, y, o - 0.035, o + 0.035, top, 2);
    wall(G, P, N, y, o - 0.035, top - 0.16, top, -1);
    wall(G, P, N, y, o + 0.035, top - 0.16, top, 1);
  }
}
// a station name board: Japanese large, English under it, a band in the line's colour
const boardTex = new Map();
function boardMat(name, en, colour) {
  const key = `${name}|${en}|${colour}`;
  if (boardTex.has(key)) return boardTex.get(key);
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#f7f7f4'; g.fillRect(0, 0, 512, 128);
  g.fillStyle = colour || '#3a3f46'; g.fillRect(0, 100, 512, 28);
  g.fillStyle = '#1d2026'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = 'bold 54px "Hiragino Sans", "Yu Gothic", "Noto Sans JP", sans-serif'; g.fillText(name || en, 256, 50, 490);
  g.font = '600 22px "Segoe UI", "Helvetica Neue", sans-serif'; g.fillStyle = '#f7f7f4'; g.fillText(en && en !== name ? en : '', 256, 114, 490);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide });
  // (read from behind, a board says the same: the picture turned round, not the letters back to front)
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', 'diffuseColor *= texture2D(map, vec2(gl_FrontFacing ? vMapUv.x : 1.0 - vMapUv.x, vMapUv.y));'); };
  m.customProgramCacheKey = () => 'station-board';
  nightSign(m);
  boardTex.set(key, m);
  return m;
}

const ROADS = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service', 'busway']);
export class Railways {
  constructor(layer) {
    this.layer = layer;
    this.view = layer.view;
    this.trains = new Trains(this);
    this.crossings = new LevelCrossings(this.layer);
    this.ver = 0;
    this.tmp = new THREE.Vector3();
    // the line names and colours (Japan): loaded once, in the background; the stations already standing then take
    // their line's colour on their boards
    loadLines().then(() => {
      for (const t of this.layer.tiles.values()) for (const st of t.rail?.stations || []) {
        if (st.info) continue;
        st.info = lineAt(this, t, st.lx, st.lz, st.underground);
        if (st.info) for (const b of st.boards) b.material = boardMat(st.name, st.en, st.info.colour);
      }
    });
  }

  // ----------------------------------------------------------------- per tile
  // g: the tile's group (tile metres, y absolute); t.data.rd.lines (surface track) and t.data.rail (railWorker)
  // queued: a tile's railway is built a frame or more after the tile (one tile a frame, the nearest first)
  build(t, g) { (this.queue ||= []).push([t, g]); }

  // (in steps: a dense tile's tunnels and stations take 80 ms, update gives it a few at a time)
  *buildNow(t, g) {
    const R = t.data.rail, lines = t.data.rd?.lines || [];
    const S = t.S, region = t.data.region || {};
    const gnd = (x, z) => this.layer.ground(t.x, t.y, x / S, z / S);
    // the walkable surface as drawn at a tile point (the surveyed pavement in a PLATEAU zone, a road, else the ground)
    const m0 = t.mesh || g, th = m0.rotation.y, cth = Math.cos(th), sth = Math.sin(th);
    const surf = (x, z) => {
      const g0 = gnd(x, z);
      if (!t.mesh) return g0;
      const s = this.view.standAtXZ(m0.position.x + x * cth + z * sth, m0.position.z - x * sth + z * cth, g0 + 3);
      return s != null && Math.abs(s - g0) < 8 ? s : g0;
    };
    // the street surfaces drawn over a tile point, as heights (undefined: not known yet, ask again next frame)
    const street = (x, z) => {
      const all = [];
      const got = this.layer.surfHeights(t, m0.position.x + x * cth + z * sth, m0.position.z - x * sth + z * cth, -1, (w) => all.push(w - m0.position.y));
      return got || t.mesh !== g ? all : undefined;
    };
    // of those, the street a tramway runs on, point by point. Mostly the one near the height worked out for it (e); but a
    // road's bridge and its ramps stand at a height of their own, so from there on it is followed from the last point, and
    // a tramway that is all on a bridge is on the top one. (null: no street there)
    const follow = (S0, e, onBridge) => {
      const n = S0.length, out = new Array(n).fill(null), near = (l, v, d) => { let b = null; for (const h of l) if (Math.abs(h - v) < d && (b == null || (d > 1 ? h > b : Math.abs(h - v) < Math.abs(b - v)))) b = h; return b; };
      if (!onBridge) for (let i = 0; i < n; i++) if (S0[i].length === 1 && Math.abs(S0[i][0] - e[i]) < 0.4) out[i] = S0[i][0];
      if (out.every((v) => v == null)) for (let i = 0; i < n; i++) if (S0[i].length) { out[i] = onBridge ? Math.max(...S0[i]) : near(S0[i], e[i], 1.2); if (out[i] != null) break; }
      for (const [a, b, st] of [[1, n, 1], [n - 2, -1, -1]]) for (let i = a, last = out[a - st]; i !== b; i += st) { if (out[i] == null && last != null) out[i] = near(S0[i], last, 0.9); last = out[i] ?? last; }
      for (let i = 0; i < n; i++) out[i] ??= near(S0[i], e[i], 1.2) ?? near(S0[i], out[i - 1] ?? e[i], 0.9) ?? (S0[i].length ? S0[i].reduce((a, b) => (Math.abs(b - (out[i - 1] ?? e[i])) < Math.abs(a - (out[i - 1] ?? e[i])) ? b : a)) : null); // (at worst the nearest: never in the air)
      return out;
    };
    const zone = this.layer.zoneFrame(t, S); // (the surveyed square, when this tile is by it: its railways have levels of their own)
    const MM = mats(), had = g.children.length;
    if (!this.painted) { // (its shader, before the first squares stand: EarthView.madeReady)
      this.painted = true;
      const q = new THREE.PlaneGeometry(1, 1); q.setAttribute('aPaint', new THREE.BufferAttribute(new Uint8Array(4), 1));
      this.view.madeReady?.(new THREE.Mesh(q, MM.all));
    }
    const tracks = []; // what trains run on: {P (dense), y[], kind, sub, tunnel}
    const floors = []; // what you can stand on below the street: corridors {P, N, y[], hw} and pads {x, z, ux, uz, hl, hw, y}
    const narrow = region.lat > 24 && region.lat < 46 && region.lon > 122.5 && region.lon < 146; // Japan's conventional lines: Cape gauge (1067 mm)
    // ---- surface and elevated track (and the monorail beams)
    const bed = new Geo(), steel = new Geo(), flush = new Geo(), masts = new Geo(), beam = new Geo(), cross = new Bin(); // (cross: the panels at level crossings)
    // the underside of the lowest deck standing over a tile point, at least 3 m above height y (Infinity: open sky)
    const decks = lines.filter((L) => L.bridge && (L.cls !== 'rail' && L.cls !== 'transit' || L.riseY?.some((v) => v > 3)));
    const soffit = (x, z, y) => {
      let low = Infinity;
      for (const { pts: p, riseY: R, hw } of decks) for (let i = 0; i + 3 < p.length; i += 2) {
        const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], u = Math.max(0, Math.min(1, ((x - p[i]) * ex + (z - p[i + 1]) * ez) / (ex * ex + ez * ez || 1)));
        if ((p[i] + ex * u - x) ** 2 + (p[i + 1] + ez * u - z) ** 2 > (hw + 1) ** 2) continue;
        const h = gnd(x, z) + (R ? R[i / 2] + (R[i / 2 + 1] - R[i / 2]) * u : 0) - 0.9;
        if (h > y + 3 && h < low) low = h;
      }
      return low;
    };
    for (const L of lines) { yield;
      if (L.cls !== 'rail' && L.cls !== 'transit') continue;
      const P = L.paved ? rounded(dense(L.pts, 4)) : dense(L.pts), N = normals(P);
      const rise = (q) => { const r = L.riseY; if (!r) return 0; const a = r[q.i] || 0, b = r[Math.min(r.length - 1, q.i + 1)] || 0; return a + (b - a) * q.f; };
      // (a raised deck is drawn straight from point to point: laid on the ground's bumps between them, the track dipped
      // under its own deck and came up again)
      const level = (q) => {
        const p = L.pts, R = L.riseY, j = Math.min(p.length / 2 - 1, q.i + 1), raw = gnd(q.x, q.z) + rise(q);
        if (!L.bridge || !R || L.paved) return raw;
        const a = gnd(p[q.i * 2], p[q.i * 2 + 1]) + (R[q.i] || 0), b = gnd(p[j * 2], p[j * 2 + 1]) + (R[j] || 0);
        return raw + (a + (b - a) * q.f - raw) * Math.min(1, rise(q) / 2);
      };
      const boxes = new Map();
      const over = L.sub === 'monorail' ? [] : streetsOver(L, lines, gnd);
      const y = toStreets(P, P.map((q) => this.layer.railLevel(zone, q.x, q.z, L.sub || 'rail', level(q) + 0.34) - 0.2), over);
      const sub = L.sub || 'rail';
      if (sub === 'monorail') { // a concrete beam on columns, the cars astride it
        for (let i = 0; i < P.length; i++) y[i] += 5.5;
        ribbon(beam, P, N, y, -0.43, 0.43, 0, 4); wall(beam, P, N, y, -0.43, -1.5, 0, -1); wall(beam, P, N, y, 0.43, -1.5, 0, 1);
        for (let i = 0; i < P.length; i += 4) beam.box(P[i].x, y[i] - 1.5 - (y[i] - 1.5 - gnd(P[i].x, P[i].z)), P[i].z, 1.1, y[i] - 1.5 - gnd(P[i].x, P[i].z), 1.1);
        tracks.push({ P, y: y.map((v) => v + 0.0), sub, tunnel: false, svc: L.svc });
        continue;
      }
      const gauge = sub === 'subway' || sub === 'light_rail' || !narrow ? 1.435 : 1.067;
      for (const q of over) panels(cross, q, gnd, gauge);
      // in the street (osmWorker pavedRun): the two rails flush in the road as it is drawn, each on its own height across
      // the camber; elsewhere on its ballast
      const inSt = P.map((q) => (L.paved && L.paved[q.i] && L.paved[Math.min(L.paved.length - 1, q.i + 1)] ? 1 : 0));
      if (L.paved) {
        for (let i = 0; i < P.length; i++) if (!i || inSt[i - 1]) inSt[i] ||= L.paved[P[i].i + (P[i].f > 0.99 ? 1 : 0)] ? 1 : 0; // (a run's last point)
        const h = [[], []], est = y.map((v) => v - 0.02); // (0.12 over the ground: the road's own lift)
        for (const e of [0, 1]) {
          const o = (e ? 0.5 : -0.5) * gauge, all = [];
          for (let i = 0; i < P.length; i++) {
            if ((i & 31) === 31) yield;
            if (!inSt[i]) { all.push([]); continue; }
            let v; while ((v = street(P[i].x + N[i][0] * o, P[i].z + N[i][1] * o)) === undefined) yield;
            all.push(v);
          }
          const on = follow(all, est, L.bridge);
          for (let i = 0, last = null; i < P.length; i++) { if (on[i] != null) last = on[i] - est[i]; h[e].push(!inSt[i] ? y[i] + 0.2 : on[i] ?? est[i] + (last || 0)); }
        }
        for (const [a, b] of runs(inSt)) {
          const p = P.slice(a, b + 1), n = N.slice(a, b + 1);
          for (const e of [0, 1]) { const o = (e ? 0.5 : -0.5) * gauge; ribbon(flush, p, n, h[e].slice(a, b + 1), o - 0.11, o + 0.11, 0.012, 1); if (e) for (let k = flush.u.length - 8 * (b - a); k < flush.u.length; k += 2) flush.u[k] = 1 - flush.u[k]; } // (each rail's groove on the inside)
        }
        for (let i = 0; i < P.length; i++) if (inSt[i]) y[i] = (h[0][i] + h[1][i]) / 2 - 0.2; // (from here on as on its bed: the rail's top 0.2 over y)
      }
      for (const [a, b] of runs(inSt.map((v, i) => !v || (i > 0 && !inSt[i - 1]) || (i + 1 < P.length && !inSt[i + 1])))) {
        if (b === a) continue;
        const p = P.slice(a, b + 1), n = N.slice(a, b + 1), yy = y.slice(a, b + 1);
        ribbon(bed, p, n, yy, -1.35, 1.35, 0.02, 1.2);
        rails(steel, p, n, yy, gauge, 0.2);
      }
      // catenary: a mast every ~50 m beside the track, an arm over it (not on trams' or yards' sidings)
      // (nor on metros outside Asia: New York, Chicago, London and Berlin take their power from a third rail)
      const wired = sub !== 'tram' && !L.svc && !(sub === 'subway' && !region.asia);
      // (a bridge as it is mapped, a paved square over the tracks, is a deck too: overCuts.js)
      const square = (x, z, h) => { const A = t.data.rd.areas; if (!A?.length) return Infinity; const g = gnd(x, z); return h < g - 3 && [[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]].some(([a, b]) => A.some((R) => inRing(x + a, z + b, R))) ? g - 0.8 : Infinity; };
      const roof = wired ? P.map((q, i) => Math.min(square(q.x, q.z, y[i]), decks.length ? soffit(q.x, q.z, y[i]) : Infinity)) : P.map(() => Infinity);
      if (wired) for (let i = 0; i < P.length; i += 6) {
        if (inSt[i]) continue;
        // (on a viaduct it stands on the parapet; beside the track on the ground it hung in the air next to the deck)
        // (and never in a street the tracks cross: a few metres on, clear of it)
        const out = L.bridge ? 0 : [0, 1, -1, 2, -2, 3, -3].find((d) => P[i + d] && !inSt[i + d] && !inStreet(lines, P[i + d].x + N[i + d][0] * 2.6, P[i + d].z + N[i + d][1] * 2.6, 1.6, boxes)); if (out == null) continue;
        const k = i + out, q = P[k], n = N[k], mo = L.bridge && rise(q) > 1 ? 1.78 : 2.6, mx = q.x + n[0] * mo, mz = q.z + n[1] * mo;
        if (roof[k] < y[k] + 7.6 || soffit(mx, mz, y[k]) < y[k] + 7.6 || square(mx, mz, y[k]) < y[k] + 7.6) continue; // (under a road's deck it stood up through the lanes: the wire hangs from the deck there)
        masts.box(mx, y[k], mz, 0.25, 7.2, 0.25);
        const ang = Math.atan2(n[0], n[1]);
        masts.box(q.x + n[0] * mo * 0.5, y[k] + 6.6, q.z + n[1] * mo * 0.5, 0.12, 0.14, mo + 0.2, ang);
      }
      // the contact wire over the track, and the catenary above it
      if (wired && !L.paved) { for (const [o, h] of [[0.025, 5.4], [0.02, 6.5]]) ribbon(masts, P, N, y.map((v, i) => Math.min(v + h, roof[i] - 0.1 - o * 4)), -o, o, 0, 4); }
      else if (sub === 'tram' || L.paved) {
        ribbon(masts, P, N, y, -0.025, 0.025, 5.8, 4);
        // what holds it up: a pole at the kerb (osmWorker wirePoles) and a bracket out over the track
        for (const [x, z, tx, tz] of L.poles || []) {
          const h = surf(x, z), top = gnd(tx, tz) + 6.3, l = Math.hypot(tx - x, tz - z), ang = Math.atan2(tx - x, tz - z);
          if (top - h < 4 || top - h > 9) continue;
          masts.box(x, h, z, 0.16, top - h + 0.35, 0.16, ang);
          masts.box((x + tx) / 2, top, (z + tz) / 2, 0.06, 0.06, l, ang);
          masts.box(tx, top - 0.42, tz, 0.04, 0.42, 0.04, ang);
        }
      }
      tracks.push({ P, y: y.map((v) => v + 0.2), sub, tunnel: false, svc: L.svc, street: L.paved ? inSt : null });
    }
    for (const [G, m, sh] of [[bed, MM.bed, false], [steel, MM.rail, false], [flush, MM.street, false], [masts, MM.steel, true], [beam, MM.beam, true]]) { const o = G.mesh(m, sh); if (o) g.add(o); }
    if (cross.p.length) { const m = new THREE.Mesh(cross.geometry(), this.layer.landmarks.plain); m.receiveShadow = true; m.name = 'cross-panels'; g.add(m); }
    // ---- tunnels (their track now; the tube itself once the stations are known: a station hall opens it up)
    for (const T of R?.tunnels || []) { yield;
      const P = dense(T.pts);
      const depth = TUN0 + TUN_STEP * (Math.min(5, Math.max(1, -T.layer || 1)) - 1);
      tracks.push({ P, y: P.map((q) => gnd(q.x, q.z) - depth), sub: T.sub, tunnel: true, svc: T.svc, open: new Uint8Array(P.length) });
    }
    // where tunnel pieces meet end to end at different depths (the map's layer tags step between a station's piece and
    // the line either side, 10 m and more), the longer piece eases to the shorter one's depth: one line, no step, and
    // a station's platform piece stays level
    {
      const TN = tracks.filter((T) => T.tunnel), ends = [];
      // (first, a tunnel's mouth: where it runs on from track in the open it comes up to just under the ground there,
      // however many levels down the map has it. The Ginza line's went in 29 m under its own viaduct)
      for (const T of TN) for (const e of [0, T.P.length - 1]) {
        const q = T.P[e], O = tracks.find((X) => !X.tunnel && [0, X.P.length - 1].some((i) => Math.abs(X.P[i].x - q.x) < 1.5 && Math.abs(X.P[i].z - q.z) < 1.5));
        if (!O) continue;
        const oy = O.y[Math.hypot(O.P[0].x - q.x, O.P[0].z - q.z) < 2.2 ? 0 : O.P.length - 1], d = Math.min(oy, gnd(q.x, q.z) - 6.5) - T.y[e], len = T.P[T.P.length - 1].s;
        if (d < 1) continue;
        const L = Math.min(Math.max(80, d * 25), len * 0.45);
        T.P.forEach((p, i) => { const f = 1 - Math.abs(p.s - q.s) / L; if (f > 0) T.y[i] += d * f * f * (3 - 2 * f); });
      }
      for (const T of TN) for (const e of [0, T.P.length - 1]) ends.push({ T, e, x: T.P[e].x, z: T.P[e].z, len: T.P[T.P.length - 1].s });
      for (const A of ends) {
        let to = null;
        for (const B of ends) {
          if (B.T === A.T || Math.abs(B.x - A.x) > 1.5 || Math.abs(B.z - A.z) > 1.5) continue;
          if (B.len < A.len && (!to || B.len < to.len)) to = B;
        }
        if (!to) continue;
        const d = A.T.y[A.e] - to.T.y[to.e]; // (how far A's end is above the piece it meets)
        if (Math.abs(d) < 0.05 || Math.abs(d) > 40) continue;
        const L = Math.min(Math.max(80, Math.abs(d) * 25), A.len * 0.45), s0 = A.T.P[A.e].s;
        A.T.P.forEach((q, i) => { const f = 1 - Math.abs(q.s - s0) / L; if (f > 0) A.T.y[i] -= d * f * f * (3 - 2 * f); });
      }
    }
    // ---- walkways underground: heights from their levels; stairs between the levels at their two ends
    const W = (R?.walks || []).map((w) => ({ ...w, P: dense(w.pts, 4) }));
    const key = (x, z) => `${Math.round(x * 2)},${Math.round(z * 2)}`;
    const at = new Map();
    W.forEach((w, wi) => { for (const e of [0, w.P.length - 1]) { const k = key(w.P[e].x, w.P[e].z); if (!at.has(k)) at.set(k, []); at.get(k).push(wi); } });
    const depthOf = (w) => LEVEL * Math.max(1, Math.min(6, -(w.level ?? -1) || 1));
    const entrances = [], laid = []; // (laid: the ground each passage was laid under, at its middle: settled() below)
    const gates = (R?.stations || []).filter((st) => st.kind === 'entrance'); // the mapped station entrances
    // is (x, z) on a carriageway (a stair never opens in the road: the pavement beside it, or not at all)
    const CAR = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service', 'raceway', 'busway', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link']);
    const onCarriage = (x, z) => {
      for (const L of lines) {
        if (!CAR.has(L.cls) || L.bridge) continue;
        const P = L.pts, r = (L.hw || 3) + 0.6;
        for (let k = 0; k + 3 < P.length; k += 2) {
          const ax = P[k], az = P[k + 1], ex = P[k + 2] - ax, ez = P[k + 3] - az, LL = ex * ex + ez * ez || 1;
          if (Math.min(ax, ax + ex) - r > x || Math.max(ax, ax + ex) + r < x || Math.min(az, az + ez) - r > z || Math.max(az, az + ez) + r < z) continue;
          const u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / LL));
          if (Math.hypot(ax + ex * u - x, az + ez * u - z) < r) return true;
        }
      }
      return false;
    };
    for (const w of W) { yield;
      if (w.fixed) continue;
      if (!w.steps) { w.d0 = w.d1 = depthOf(w); continue; }
      // a stair: each end takes the depth of the flat walkway it joins, or comes up to the street
      const end = (e) => { const o = (at.get(key(w.P[e].x, w.P[e].z)) || []).map((i) => W[i]).filter((v) => v !== w && !v.steps); return o.length ? depthOf(o[0]) : null; };
      let a = end(0), b = end(w.P.length - 1);
      // an end joined to nothing: up to the street only where a station entrance is mapped beside it; otherwise a stair
      // within the station, ending in a passage the map leaves out (kept a storey under the street)
      const mouth = (e) => gates.some((G) => Math.hypot(G.x - w.P[e].x, G.z - w.P[e].z) < 20) && !onCarriage(w.P[e].x, w.P[e].z) && !onCarriage(w.P[Math.min(w.P.length - 1, Math.max(0, e ? e - 1 : 1))].x, w.P[Math.min(w.P.length - 1, Math.max(0, e ? e - 1 : 1))].z);
      const own = depthOf(w);
      if (a == null) a = mouth(0) ? 0 : null;
      if (b == null) b = mouth(w.P.length - 1) ? 0 : null;
      if (a == null && b == null) { a = Math.max(3.6, own - LEVEL); b = own; }
      else if (a == null) a = b === 0 ? own : Math.max(3.6, b - 3.5);
      else if (b == null) b = a === 0 ? own : Math.max(3.6, a - 3.5);
      if (a === b) b = a === 0 ? own : a; // (both ends the same: a short stair within one level)
      // from the street, a real flight (rise 0.6 m a metre): a mapped stair steeper than that becomes the flight down
      // from its mouth, its foot joined back to where the map has it end by a level passage. The flight's open top
      // stays on the pavement: it turns to whichever way keeps it off the carriageway (none: no way in here)
      if ((a === 0) !== (b === 0)) {
        const e = a === 0 ? 0 : w.P.length - 1, f = w.P.length - 1 - e, depth = a === 0 ? b : a;
        const M = w.P[e], F = w.P[f], len = F.s === M.s ? Math.abs(w.P[w.P.length - 1].s) : Math.abs(F.s - M.s);
        if (depth / Math.max(0.1, len) > 0.65) {
          const run = depth / 0.6, dx = F.x - M.x, dz = F.z - M.z, dl = Math.hypot(dx, dz) || 1;
          const ux = dx / dl, uz = dz / dl, dirs = [[ux, uz], [-uz, ux], [uz, -ux], [-ux, -uz]];
          const ok = dirs.find(([x, z]) => [1, 3, 5, 7].every((d) => !onCarriage(M.x + x * d, M.z + z * d)));
          if (!ok) { if (a === 0) a = Math.max(3.6, b - 3.5); else b = Math.max(3.6, a - 3.5); }
          else {
            const B = { x: M.x + ok[0] * run, z: M.z + ok[1] * run };
            w.P = dense([M.x, M.z, B.x, B.z], 2); a = 0; b = depth;
            if (Math.hypot(B.x - F.x, B.z - F.z) > 1) {
              const link = { steps: false, fixed: true, level: -1, pts: [B.x, B.z, F.x, F.z], P: dense([B.x, B.z, F.x, F.z], 4), d0: depth, d1: depth };
              W.push(link);
            }
          }
        }
      }
      w.d0 = a; w.d1 = b;
      if (a === 0) entrances.push({ q: w.P[0], n: w.P[1] }); if (b === 0) entrances.push({ q: w.P[w.P.length - 1], n: w.P[w.P.length - 2] });
    }
    const floor = new Geo(), walls = new Geo(), ceil = new Geo(), lamps = new Geo(), stairG = new Geo();
    // where passages meet (a mapped node shared by two of them, or one's end on another): no walls there
    const J = new Map(); // 4 m cells → junction points
    {
      const seen = new Map(), cell = new Map(), ck = (x, z) => `${Math.floor(x / 4)},${Math.floor(z / 4)}`;
      const addJ = (x, z) => { const k = ck(x, z); if (!J.has(k)) J.set(k, []); J.get(k).push(x, z); };
      W.forEach((w, wi) => {
        for (let i = 0; i + 1 < w.pts.length; i += 2) { const k = key(w.pts[i], w.pts[i + 1]); const o = seen.get(k); if (o != null && o !== wi) addJ(w.pts[i], w.pts[i + 1]); else seen.set(k, wi); }
        for (const q of w.P) { const k = ck(q.x, q.z); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(wi, q.x, q.z); }
      });
      W.forEach((w, wi) => {
        for (const e of [w.P[0], w.P[w.P.length - 1]]) {
          let hit = false;
          for (let a = -1; a <= 1 && !hit; a++) for (let b = -1; b <= 1 && !hit; b++) {
            const L = cell.get(`${Math.floor(e.x / 4) + a},${Math.floor(e.z / 4) + b}`) || [];
            for (let j = 0; j < L.length; j += 3) if (L[j] !== wi && Math.hypot(L[j + 1] - e.x, L[j + 2] - e.z) < 3) { hit = true; break; }
          }
          if (hit) addJ(e.x, e.z);
        }
      });
    }
    const nearJ = (x, z, r) => {
      const cx = Math.floor(x / 4), cz = Math.floor(z / 4), n = Math.ceil(r / 4);
      for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) { const L = J.get(`${cx + a},${cz + b}`); if (L) for (let j = 0; j < L.length; j += 2) if (Math.hypot(L[j] - x, L[j + 1] - z) < r) return true; }
      return false;
    };
    const guide = new Geo(), pit = new Geo(), glassG = new Geo(), frame = new Geo();
    for (const w of W) { yield;
      const P = w.P, N = normals(P), L = P[P.length - 1].s || 1;
      // the floor eases between its end depths along a stair; a passage keeps its level (under the street above it)
      const gy = P.map((q) => surf(q.x, q.z)); // (measured from the pavement as drawn: a passage never breaks through it)
      const y = P.map((q, i) => gy[i] - (w.d0 + ((w.d1 - w.d0) * q.s) / L));
      // below the street only: walls up to the pavement, the ceiling only where there's headroom under it
      const top = y.map((v, i) => Math.min(v + CORR_H, gy[i] - 0.02));
      const covered = y.map((v, i) => v + CORR_H <= gy[i] - 0.25);
      const hw = (w.steps ? STAIR_W : CORR_W) / 2;
      ribbon(w.steps ? stairG : floor, P, N, y, -hw, hw, 0, w.steps ? 0.3 : 1.2);
      const open = P.map((q) => nearJ(q.x, q.z, CORR_W * 0.75 + 0.5));
      for (let i0 = 0; i0 < P.length - 1;) {
        if (open[i0] && open[i0 + 1]) { i0++; continue; }
        let i1 = i0 + 1;
        while (i1 + 1 < P.length && !(open[i1] && open[i1 + 1])) i1++;
        const p = P.slice(i0, i1 + 1), n = N.slice(i0, i1 + 1), yy = y.slice(i0, i1 + 1);
        const tt = top.slice(i0, i1 + 1);
        wallTo(walls, p, n, yy, tt, -hw, 1); wallTo(walls, p, n, yy, tt, hw, -1);
        i0 = i1;
      }
      if (!w.steps) ribbon(guide, P, N, y, -0.15, 0.15, 0.012, 0.3); // the yellow guide blocks down the middle
      for (const [a, b] of runs(covered)) ribbon(ceil, P.slice(a, b + 1), N.slice(a, b + 1), y.slice(a, b + 1), hw, -hw, CORR_H, 2);
      if (!w.steps) for (let i = 0; i < P.length; i += 2) if (covered[i]) lamps.box(P[i].x, y[i] + CORR_H - 0.06, P[i].z, 0.5, 0.05, 1.8, Math.atan2(N[i][0], N[i][1]));
      // the stairwell open to the sky: seen from the pavement as steps going down into the dark, a waist-high glass
      // balustrade in a steel frame along its sides and across its far end (the near end is the way in)
      if (w.steps) for (const [a, b] of runs(covered.map((c) => !c))) {
        if (b <= a) continue;
        const p = P.slice(a, b + 1), n = N.slice(a, b + 1), g0 = gy.slice(a, b + 1);
        // which end is the way in (the shallow one)
        const inAtStart = y[a] - gy[a] > y[b] - gy[b];
        const L0 = p[0].s, L1 = p[p.length - 1].s || 1;
        for (let i = 0; i + 1 < p.length; i++) {
          const A = p[i], B = p[i + 1], na = n[i], nb = n[i + 1];
          const va = (A.s - L0) / (L1 - L0 || 1), vb = (B.s - L0) / (L1 - L0 || 1);
          const ua = inAtStart ? va : 1 - va, ub = inAtStart ? vb : 1 - vb;
          // (wound to face up: seen from the pavement only, so from the stair the sky stays open)
          pit.quad([A.x + na[0] * hw, g0[i] + 0.16, A.z + na[1] * hw], [B.x + nb[0] * hw, g0[i + 1] + 0.16, B.z + nb[1] * hw],
            [B.x - nb[0] * hw, g0[i + 1] + 0.16, B.z - nb[1] * hw], [A.x - na[0] * hw, g0[i] + 0.16, A.z - na[1] * hw], [0, 1, 0],
            [1, ua * (L1 - L0) / 3, 1, ub * (L1 - L0) / 3, 0, ub * (L1 - L0) / 3, 0, ua * (L1 - L0) / 3]);
        }
        const rail = g0.map((v) => v + 1.05);
        for (const o of [-hw - 0.05, hw + 0.05]) {
          wallTo(glassG, p, n, g0, rail, o, 1);
          ribbon(frame, p, n, rail, o - 0.04, o + 0.04, 0, 4);
          for (let i = 0; i < p.length; i += 2) frame.box(p[i].x + n[i][0] * o, g0[i], p[i].z + n[i][1] * o, 0.06, 1.05, 0.06);
        }
        const k = inAtStart ? p.length - 1 : 0, q = p[k], nn = n[k];
        frame.box(q.x, g0[k] + 1.0, q.z, 0.08, 0.08, 2 * hw + 0.2, Math.atan2(nn[0], nn[1]));
        frame.box(q.x, g0[k], q.z, 0.05, 1.0, 2 * hw + 0.1, Math.atan2(nn[0], nn[1]));
      }
      floors.push({ P, N, y, hw, under: true });
      { const q = P[P.length >> 1]; laid.push([q.x, q.z, gnd(q.x, q.z)]); }
    }
    // ---- stations: the real names; platforms where the track runs past them
    const near = (x, z, list, maxD) => { // nearest point on any track in list: {T, i, d}
      let best = null;
      for (const T of list) for (let i = 0; i < T.P.length; i++) { const d = Math.hypot(T.P[i].x - x, T.P[i].z - z); if (d < maxD && (!best || d < best.d)) best = { T, i, d }; }
      return best;
    };
    const plat = new Geo(), platEdge = new Geo(), hall = new Geo(), hallCeil = new Geo(), hallLamps = new Geo(), canopy = new Geo(), boards = [];
    const stations = [];
    // the room to one side of a track (sd: +1 its left) at its point i: how far off the nearest other track is
    const roomBeside = (T, N, i, sd, others) => {
      const P = T.P, p = P[i], n = N[i];
      let r = Infinity;
      for (const X of others) {
        if (X === T) continue;
        for (let k = 0; k < X.P.length; k++) { const v = X.P[k], dx = v.x - p.x, dz = v.z - p.z, o = (dx * n[0] + dz * n[1]) * sd; if (o > 0.3 && o < r && Math.abs(dx * n[1] - dz * n[0]) < 5 && Math.abs(X.y[k] - T.y[i]) < 2.5) r = o; }
      }
      return r;
    };
    // a tram stop: a kerb-high platform a tram long on whichever side has the room for one, clear of the other track and
    // of the carriageway, with a glass shelter and the stop's name; where there's none (the tram runs in the street, its
    // track in a lane), only the sign at the roadside, and you board from the street
    const tramStop = (st, hit) => {
      const { T, i: c } = hit, P = T.P, N = normals(P), s0 = P[c].s;
      if (T.plats?.some(([u, v]) => s0 > u - 12 && s0 < v + 12) || stations.some((o) => o.T === T && o.name === st.name && Math.abs(o.s - s0) < 60)) return; // (mapped once for each way: this track has its stop)
      let i0 = c, i1 = c;
      while (i0 > 0 && s0 - P[i0].s < 14) i0--;
      while (i1 < P.length - 1 && P[i1].s - s0 < 14) i1++;
      if (i1 - i0 < 2) return;
      const others = tracks.filter((X) => !X.tunnel && X !== T && near(P[c].x, P[c].z, [X], 60));
      const own = Math.sign((st.x - P[c].x) * N[c][0] + (st.z - P[c].z) * N[c][1]) || 1;
      let side = 0, wide = 0;
      for (const sd of [own, -own]) {
        let w = 2.4;
        for (let i = i0; i <= i1 && w >= 1.5; i++) {
          w = Math.min(w, roomBeside(T, N, i, sd, others) - 3); // (1.4 m from its own track's middle, 1.6 from the next one's)
          if (w >= 1.5 && [1.6, 3.2].some((o) => onCarriage(P[i].x + N[i][0] * sd * o, P[i].z + N[i][1] * sd * o))) w = 0;
        }
        if (w >= 1.5) { side = sd; wide = w; break; }
      }
      (T.plats ||= []).push([P[i0].s, P[i1].s]);
      const sub = P.slice(i0, i1 + 1), sn = N.slice(i0, i1 + 1), y = T.y.slice(i0, i1 + 1), m = c - i0, q = P[c], n = N[c], ang = Math.atan2(n[0], n[1]);
      const mark = (o, h, turn = 0) => { const b = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.425), boardMat(st.name, st.en, null)); b.position.set(q.x + n[0] * o, h, q.z + n[1] * o); b.rotation.y = ang + turn; boards.push(b); return b; };
      let lo, hi, py, mine;
      if (side) {
        const o0 = side * 1.4, o1 = side * (1.4 + wide), ob = o1 - side * 0.25;
        lo = Math.min(o0, o1); hi = Math.max(o0, o1); py = T.street?.[c] ? y.map((v) => v + 0.22) : y; // (a kerb over the street its rails lie in)
        ribbon(plat, sub, sn, py, lo, hi, 0, 1.5);
        wall(plat, sub, sn, py, lo, -0.4, 0, -1); wall(plat, sub, sn, py, hi, -0.4, 0, 1);
        for (const k of [0, sub.length - 1]) { // (its two ends)
          const e = sub[k], en = sn[k], s = k ? 1 : -1, at = (o, h) => [e.x + en[0] * o, py[k] + h, e.z + en[1] * o], f = [en[1] * s, 0, -en[0] * s];
          if (s > 0) plat.quad(at(hi, -0.4), at(lo, -0.4), at(lo, 0), at(hi, 0), f); else plat.quad(at(lo, -0.4), at(hi, -0.4), at(hi, 0), at(lo, 0), f);
        }
        ribbon(platEdge, sub, sn, py, o0 + side * 0.3, o0 + side * 0.6, 0.01, 0.3);
        // the shelter: a glass back, a flat roof on two posts
        const h = py[m], at = (u, o) => [q.x + n[0] * o + n[1] * u, q.z + n[1] * o - n[0] * u], [bx, bz] = at(0, ob), [rx, rz] = at(0, ob - side * 0.6);
        for (const u of [-2, 2]) { const [x, z] = at(u, ob); frame.box(x, h, z, 0.08, 2.4, 0.08, ang); }
        glassG.box(bx, h + 0.25, bz, 3.9, 1.95, 0.03, ang);
        canopy.box(rx, h + 2.4, rz, 4.4, 0.08, 1.4, ang);
        mine = mark(ob - side * 0.12, h + 1.85);
      } else {
        lo = -3.4; hi = 3.4; py = T.street?.[c] ? y : y.map((v) => v - 0.2);
        let o = 0;
        for (let d = 2.4; d < 14 && !o; d += 0.8) for (const sd of [own, -own]) if (!o && !onCarriage(q.x + n[0] * d * sd, q.z + n[1] * d * sd) && roomBeside(T, N, c, sd, others) > d + 1.6) o = d * sd;
        if (o) { const x = q.x + n[0] * o, z = q.z + n[1] * o, h = surf(x, z); frame.box(x, h, z, 0.08, 2.9, 0.08, ang); mine = mark(o, h + 2.6, Math.PI / 2); }
      }
      floors.push({ P: sub, N: sn, y: py, lo, hi, plat: true, under: false, tram: true, road: !side && !!T.street?.[c] });
      const mo = side ? (lo + hi) / 2 : own * 2.4;
      stations.push({ x: q.x + n[0] * mo, z: q.z + n[1] * mo, lx: st.x, lz: st.z, y: py[m], name: st.name, en: st.en, underground: false, T, s: s0, rail: [q.x, q.z], at: [t.x + q.x / S, t.y + q.z / S, S], info: null, boards: mine ? [mine] : [] });
    };
    // the stretches of a track [from, to] (m along it) where a street crosses it at grade, with its pavements: no platform there
    const crossedAt = (T) => {
      if (T.over) return T.over;
      const out = T.over = [], P = T.P;
      // (nearly every street is nowhere near the track: held against the boxes round it and round each 16 pieces of it, a
      // hair wide, so that nothing the sum below would take is left out)
      const box = (a, z) => { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (let i = a; i <= z; i++) { const { x, z: y } = P[i]; if (x < b[0]) b[0] = x; if (x > b[2]) b[2] = x; if (y < b[1]) b[1] = y; if (y > b[3]) b[3] = y; } return [b[0] - 0.05, b[1] - 0.05, b[2] + 0.05, b[3] + 0.05]; };
      const off = (a, b) => a[0] > b[2] || a[2] < b[0] || a[1] > b[3] || a[3] < b[1], all = box(0, P.length - 1), part = [];
      for (let a = 0; a + 1 < P.length; a += 16) part.push(box(a, Math.min(P.length - 1, a + 16)));
      for (const L of lines) {
        if (!CAR.has(L.cls) || L.bridge || L.tunnel || off(boxOf(L.pts), all)) continue;
        const Q = L.pts, pave = Math.max(0, ...(L.street || []).map((q) => (q.open ? 0 : q.w || 0)));
        for (let k = 0; k + 3 < Q.length; k += 2) {
          const ax = Q[k], az = Q[k + 1], ex = Q[k + 2] - ax, ez = Q[k + 3] - az, l = Math.hypot(ex, ez); if (l < 1e-3) continue;
          const seg = [Math.min(ax, ax + ex), Math.min(az, az + ez), Math.max(ax, ax + ex), Math.max(az, az + ez)]; if (off(seg, all)) continue;
          for (let i = 0; i + 1 < P.length; i++) {
            if (!(i & 15) && off(seg, part[i >> 4])) { i += 15; continue; }
            const p = P[i], fx = P[i + 1].x - p.x, fz = P[i + 1].z - p.z, m = Math.hypot(fx, fz), den = ex * fz - ez * fx; if (Math.abs(den) < 1e-6) continue;
            const v = ((p.x - ax) * fz - (p.z - az) * fx) / den, u = ((p.x - ax) * ez - (p.z - az) * ex) / den; if (v < 0 || v > 1 || u < 0 || u > 1) continue;
            const r = L.riseY, y = gnd(p.x + fx * u, p.z + fz * u) + (r ? r[k / 2] + (r[k / 2 + 1] - r[k / 2]) * v : 0);
            if (Math.abs(y - T.y[i]) > 2) continue; // (over it or under it)
            const sin = Math.max(0.3, Math.abs(den) / (l * m)), w = (L.hw + pave + 1 + 5.05 * Math.sqrt(1 - sin * sin)) / sin, s = p.s + m * u;
            out.push([s - w, s + w]);
          }
        }
      }
      return out;
    };
    // a platform's stretch of track round its point c, half long to either side while ok(i): not over a street, and what
    // that takes off one end the other gets. Where the station's point lies by the street: the longer of its two sides
    const platSpan = (T, c, half, ok = () => true) => {
      const P = T.P, over = crossedAt(T), clear = (i) => !over.some(([u, v]) => P[i].s > u && P[i].s < v), from = [];
      if (clear(c)) from.push(c); else for (const d of [-1, 1]) { let i = c; while (P[i] && !clear(i)) i += d; if (P[i] && Math.abs(P[i].s - P[c].s) < 60) from.push(i); }
      let best = null;
      for (const b of from) {
        if (!ok(b)) continue;
        let i0 = b, i1 = b, cut0 = false, cut1 = false;
        const down = (to) => { while (i0 > 0 && P[c].s - P[i0].s < to && ok(i0 - 1)) { if (!clear(i0 - 1)) { cut0 = true; break; } i0--; } }, up = (to) => { while (i1 < P.length - 1 && P[i1].s - P[c].s < to && ok(i1 + 1)) { if (!clear(i1 + 1)) { cut1 = true; break; } i1++; } };
        down(half); up(half);
        if (cut1 && !cut0) down(2 * half - (P[i1].s - P[c].s)); else if (cut0 && !cut1) up(2 * half - (P[c].s - P[i0].s));
        if (!best || P[i1].s - P[i0].s > P[best[1]].s - P[best[0]].s) best = [i0, i1, cut0 || cut1 || b !== c];
      }
      return best;
    };
    // the platforms of a surface station: along each track of the bundle the station's own (hit) lies in, on the side
    // with the room for one: half the space to the next track (the two halves make an island), or out past the last.
    // A track hemmed in on both sides is a through track: none.
    const platforms = (hit, all, info) => {
      const H = hit.T, q0 = H.P[hit.i], n0 = normals(H.P)[hit.i], bundle = [];
      for (const T of all) {
        if (T.sub === 'tram' || T.sub === 'monorail') continue;
        const h = T === H ? hit : near(q0.x, q0.z, [T], 70);
        if (!h) continue;
        const q = T.P[h.i], n = T === H ? n0 : normals(T.P)[h.i], dx = q.x - q0.x, dz = q.z - q0.z;
        if (Math.abs(n[0] * n0[0] + n[1] * n0[1]) < 0.94 || Math.abs(dx * n0[1] - dz * n0[0]) > 9 || Math.abs(T.y[h.i] - H.y[hit.i]) > 2.5) continue;
        bundle.push({ T, i: h.i, o: dx * n0[0] + dz * n0[1] });
      }
      bundle.sort((a, b) => a.o - b.o);
      const me = bundle.findIndex((b) => b.T === H);
      let a = me, b = me; // (the tracks next to one another, no more than 22 m between: not another line's a street away)
      while (a > 0 && bundle[a].o - bundle[a - 1].o < 22) a--;
      while (b < bundle.length - 1 && bundle[b + 1].o - bundle[b].o < 22) b++;
      // (sidings and crossovers too, not only the tracks trains stop on: a platform stood over the one next to it)
      const there = tracks.filter((T) => !T.tunnel && T.sub !== 'monorail' && near(q0.x, q0.z, [T], 170));
      const street = H.sub === 'light_rail' && H.y[hit.i] - gnd(q0.x, q0.z) < 1.2; // (a tramway in all but name: short platforms)
      const out = [], half = Math.min(220, Math.max(60, (info?.cars || (street ? 3 : 8)) * (info?.carLen || 20) + 10)) / 2;
      for (const B of bundle.slice(a, b + 1)) {
        const P = B.T.P, N = normals(P);
        if (B.T.plats?.some(([u, v]) => P[B.i].s > u - 60 && P[B.i].s < v + 60)) continue; // (this one has its platform, from another of the station's points)
        // the room to either side at a point: how far off the nearest other track is
        const room = (i, sd) => roomBeside(B.T, N, i, sd, there);
        // (in the Ginza line's tube its platform ends where the tracks draw together, wide enough till then for its stair)
        const need = zone && inTube(zone.x(P[B.i].x), zone.s(P[B.i].z)) ? 10.2 : 5.4;
        let best = null;
        for (const sd of [1, -1]) {
          const span = platSpan(B.T, B.i, half, (i) => room(i, sd) >= need); if (!span) continue;
          const [i0, i1, cut] = span; let least = Infinity;
          for (let i = i0; i <= i1; i++) least = Math.min(least, room(i, sd));
          const len = P[i1].s - P[i0].s, o1 = Math.min(5.05, least / 2 + 0.1), score = len + o1 * 10 + (least < 30 ? 40 : 0);
          if (len >= (cut ? 40 : 60) && (!best || score > best.score)) best = { T: B.T, c: B.i, i0, i1, side: sd, o1, score };
        }
        if (!best || out.some((J) => Math.abs(J.o - B.o) < 0.6)) continue; // (or drawn twice over in the map)
        best.o = B.o;
        (B.T.plats ||= []).push([P[best.i0].s, P[best.i1].s]);
        out.push(best);
      }
      // (a station mapped twice: its platform is there already. A second one was laid over it)
      return out.length || H.plats?.some(([u, v]) => H.P[hit.i].s > u - 60 && H.P[hit.i].s < v + 60) ? out : [{ T: H, c: hit.i }];
    };
    // the stair up to a raised platform from the street (stationStairs.js), or null: none needed, none fits, or another
    // platform of the same island has it. (None in a surveyed zone: the station's own building stands there)
    const todo = [], placeOf = (J) => { // (where a surface platform lies)
      const P = J.T.P.slice(J.i0, J.i1 + 1), a = J.side * 1.55, b = J.side * J.o1;
      return { P, N: normals(J.T.P).slice(J.i0, J.i1 + 1), y: J.T.y.slice(J.i0, J.i1 + 1).map((v) => v + PLAT_Y), lo: Math.min(a, b), hi: Math.max(a, b) };
    };
    const { tiles, plateau } = this.layer, whole = [], stairs = [], noStair = [], guards = [], water = this.view.water, wat = {}, reachIn = new Map();
    for (const L of lines) if (L.para) guards.push(...cutGuards(L, gnd));
    const paras = guards.slice(); guards.push(...(t.bridgeGuards || []));
    let obs = null;
    const solid = (x, z, y) => {
      const k = Math.floor(x / 40) * 65536 + Math.floor(z / 40);
      for (const { ring: R, y0, y1 } of reachIn.get(k) || []) {
        if (y0 > y + 2.2 || y1 < y - 0.4) continue; // (a roof right under the feet counts: you step on to it, and are held at its edge)
        let c = false;
        for (let a = 0, j = R.length - 2; a < R.length; j = a, a += 2) if ((R[a + 1] > z) !== (R[j + 1] > z) && x < ((R[j] - R[a]) * (z - R[a + 1])) / (R[j + 1] - R[a + 1]) + R[a]) c = !c;
        if (c) return true;
      }
      return false;
    };
    const tube = (q) => !!zone && this.layer.plateau.zones[0]?.state === 'ready' && inTube(zone.x(q.x), zone.s(q.z));
    const jr = (q) => !!zone && this.layer.plateau.zones[0]?.state === 'ready' && !!onJr(zone.x(q.x), zone.s(q.z));
    const stairFor = function* (own, name, sub, sn, py, side, o0, o1) {
      const m = sub.length >> 1, q = sub[m];
      if (py[m] - gnd(q.x, q.z) < UP || (plateauAt(latOfRow(t.y + q.z / S), lonOfCol(t.x + q.x / S)) && !jr(q) && !tube(q))) return null;
      // (Shibuya's own: down into the concourse under the tracks, clear of what stands there)
      let more = {};
      if (jr(q) || tube(q)) {
        const list = plateau.collidersNear(m0.position.x + q.x * cth + q.z * sth, m0.position.z - q.x * sth + q.z * cth, 230, []).slice(), row = (x, z) => { const j = onJr(zone.x(x), zone.s(z)); return j ? j.row : -1; };
        let aim = 0, near = Infinity; sub.forEach((p) => { const d = Math.abs(row(p.x, p.z) - 12); if (d < near) { near = d; aim = p.s - sub[0].s; } });
        // (the Ginza line's: down through its well to the ground beside the street)
        const ginza = tube(q); if (ginza) { near = Infinity; sub.forEach((p) => { const s = along(zone.x(p.x), zone.s(p.z))[0], d = Math.abs(s - 24); if (d < near) { near = d; aim = p.s - sub[0].s; } }); }
        const well = (x, z) => { const [s, o] = along(zone.x(x), zone.s(z)); return s > WELL.s[0] + 1 && s < WELL.s[1] - 1 && o > WELL.o[0] - 0.2 && o < WELL.o[1] + 0.2; };
        more = {
          through: true, from: ginza ? (p) => { const [s] = along(zone.x(p.x), zone.s(p.z)); return s > WELL.s[0] + 2 && s < WELL.s[1] - 2; } : null,          aim, foot: ginza ? (x, z) => (well(x, z) ? 0 : Infinity) : (x, z) => { const r = row(x, z); return r > HALL.a + 3 && r < HALL.b - 1 ? 0 : Infinity; },
          solid: (x, z, y) => { const X = m0.position.x + x * cth + z * sth, Z = m0.position.z - x * sth + z * cth; return list.some((c) => X > c.min.x && X < c.max.x && Z > c.min.z && Z < c.max.z && c.min.y < y + 2.2 && c.max.y > y + 0.3 && !((c.open?.(X, Z, y) ?? -Infinity) > y + 2.2) && insidePoly(c.poly, X, Z)); },
        };
      }
      const ex = q.x + sn[m][0] * o1, ez = q.z + sn[m][1] * o1;
      if (stairs.some((E) => Math.abs(E.y - py[m]) < 0.6 && E.edge.some(([x, z], i) => { const n = E.edge[i + 1]; if (!n) return false; const dx = n[0] - x, dz = n[1] - z, u = Math.max(0, Math.min(1, ((ex - x) * dx + (ez - z) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x + dx * u - ex, z + dz * u - ez) < 0.6; }))) return null; // (the other half of its island has one)
      if (!obs) {
        obs = new Obstacles(lines.filter((L) => CAR.has(L.cls) && !(L.cls === 'service' && zone && L.pts.some((v, i) => !(i & 1) && inTube(zone.x(v), zone.s(L.pts[i + 1]))))).map((L) => ({ pts: L.pts, r: (L.hw || 3) + 0.3, rise: L.riseY })), tracks.filter((T) => !T.tunnel), todo.flatMap((D) => D.jobs.filter((J) => J.side).map((J) => (J.place = placeOf(J)))), gnd);
        yield;
        // (the buildings of the tiles round it too: a stair by the edge came down in one of theirs)
        for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
          const n = dx || dz ? tiles.get(`${t.x + dx}/${t.y + dz}`) : t, B = n?.data?.b;
          if (!B?.fpOff || !n.base) continue;
          for (let i = 0; i < B.fpH.length; i++) {
            if ((i & 511) === 511) yield;
            const ring = B.fpXZ.slice(B.fpOff[i], B.fpOff[i + 1]);
            let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
            for (let k = 0; k < ring.length; k += 2) { const x = (ring[k] += dx * S), z = (ring[k + 1] += dz * S); if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
            if (x1 < 0 || z1 < 0 || x0 > S || z0 > S) continue;
            const e = { ring, y0: n.base[i] + (B.fpMin[i] || 0), y1: n.base[i] + B.fpH[i] };
            for (let a = Math.floor(x0 / 40); a <= Math.floor(x1 / 40); a++) for (let b = Math.floor(z0 / 40); b <= Math.floor(z1 / 40); b++) { const k = a * 65536 + b, l = reachIn.get(k); if (l) l.push(e); else reachIn.set(k, [e]); }
          }
        }
        yield;
      }
      const wet = (x, z) => !!water?.at(m0.position.x + x * cth + z * sth, m0.position.z - x * sth + z * cth, wat);
      const plan = yield* planStair({ own: own.place, P: sub, N: sn, y: py, side, o0, o1, S, obs, gnd, wet, solid, ...more });
      if (!plan) { noStair.push(name); return null; }
      plan.st = name;
      for (const p of plan.pieces) obs.strip({ P: p.P, N: p.N, y: p.y, lo: -p.hw - 0.3, hi: p.hw + 0.3 }); // (the next one's keeps clear of it)
      stairs.push({ plan, y: py[m], edge: sub.map((p, i) => [p.x + sn[i][0] * o1, p.z + sn[i][1] * o1]) });
      drawStair({ rails: guards, stone: stairG, glass: glassG, frame, ribbon, wall, wallTo, gnd, obs }, plan);
      for (const p of plan.pieces) if (p.kind !== 'passage') floors.push({ P: p.P, N: p.N, y: p.y, hw: p.hw, stair: true });
      return plan;
    };
    const halls = []; // the underground halls: where the tunnels stop, and their ends are closed round them
    for (const st of R?.stations || []) { yield;
      if (st.kind === 'entrance') continue;
      if (st.x < 0 || st.z < 0 || st.x >= S || st.z >= S) continue; // (each station in one tile only: the tiles overlap)
      let underground = st.kind === 'subway';
      const down = tracks.filter((T) => T.tunnel && !T.svc), open = tracks.filter((T) => !T.tunnel && !T.svc);
      let list = open;
      if (underground) { // a metro's station where its line runs overhead (the Chicago L, New York's Queens lines, Singapore): up there
        const lines = open.filter((T) => T.sub === 'subway'), over = near(st.x, st.z, lines, 40), under = over && near(st.x, st.z, down, 40);
        // (the Ginza line's at Shibuya is up in its tube, with other lines' tunnels nearer under it)
        if (over && (!(under && under.d <= over.d) || (zone && inTube(zone.x(st.x), zone.s(st.z))))) { underground = false; list = lines; }
      } else if (st.kind !== 'tram_stop') {
        const lines = open.filter((T) => T.sub !== 'tram');
        if (near(st.x, st.z, lines, 120)) list = lines; // (not the tram in front of it)
        else if (near(st.x, st.z, down, 40)) underground = true; // a railway station under the street
      }
      if (underground) list = down;
      const hit = near(st.x, st.z, list, underground ? 160 : st.kind === 'tram_stop' ? 40 : 120);
      if (!hit) continue;
      if (!underground && (st.kind === 'tram_stop' || hit.T.sub === 'tram')) { tramStop(st, hit); continue; }
      const info0 = lineAt(this, t, st.x, st.z, underground);
      // (a hall underground, a monorail's: one platform. A railway station on the surface: one along every track through it)
      const jobs = !underground && hit.T.sub !== 'monorail' ? platforms(hit, list, info0) : [{ T: hit.T, c: hit.i }];
      todo.push({ st, hit, underground, info0, jobs, list });
    }
    // (all of them known before the first is drawn: a stair keeps clear of the others)
    for (const { st, hit, underground, info0, jobs, list } of todo) {
      for (const J of jobs) { yield;
      const T = J.T, P = T.P, N = normals(P), c = J.c;
      const info = (J.o1 && T !== hit.T && lineOfTrack(t, P, T.sub)) || info0;
      let i0 = J.i0, i1 = J.i1, o0, o1, other = null;
      if (i0 == null) {
        const len = Math.min(underground ? 200 : 220, Math.max(60, (info?.cars || 8) * (info?.carLen || 20) + 10));
        // the platform along the track, centred on the point nearest the station
        if (underground) {
          i0 = i1 = c;
          while (i0 > 0 && P[c].s - P[i0].s < len / 2) i0--;
          while (i1 < P.length - 1 && P[i1].s - P[c].s < len / 2) i1++;
        } else { const span = platSpan(T, c, len / 2); if (!span || P[span[1]].s - P[span[0]].s < 30 && span[2]) continue; [i0, i1] = span; }
      }
      const sub = P.slice(i0, i1 + 1), sn = N.slice(i0, i1 + 1), sy = T.y.slice(i0, i1 + 1);
      if (sub.length < 3) continue;
      let side = J.side;
      if (side) { o0 = side * 1.55; o1 = side * J.o1; }
      else {
        // which side: toward a parallel track (an island between them), else the station's side
        other = list.find((o) => o !== T && near(sub[(sub.length / 2) | 0].x, sub[(sub.length / 2) | 0].z, [o], 7));
        side = 1;
        if (other) { const q = sub[(sub.length / 2) | 0], h = near(q.x, q.z, [other], 7); const n = sn[(sn.length / 2) | 0]; side = Math.sign((h.T.P[h.i].x - q.x) * n[0] + (h.T.P[h.i].z - q.z) * n[1]) || 1; }
        else { const q = sub[(sub.length / 2) | 0], n = sn[(sn.length / 2) | 0]; side = Math.sign((st.x - q.x) * n[0] + (st.z - q.z) * n[1]) || 1; }
        const gap = other ? 5.6 : 1.55 + 3.5; // edge 1.55 m from the track centre; an island fills the gap to the next track
        o0 = side * 1.55; o1 = side * (other ? gap - 1.55 : gap);
      }
      if (!underground && paras.length) o1 = side * wallAcross(paras, sub, sn, sy, side, Math.abs(o1), gnd);
      const lo = Math.min(o0, o1), hi = Math.max(o0, o1);
      const py = sy.map((v) => v + PLAT_Y);
      const plan = underground || other ? null : yield* stairFor(J, st.en || st.name, sub, sn, py, side, o0, o1);
      if (!underground && !plan) { // (a platform down in a cutting: up over its wall to the street)
        const D = cutStair({ P: sub, N: sn, y: py, side, o0, o1, S, gnd, inCut: (x, z) => lines.some((L) => L.own && L.riseY && nearCut(L, x, z)), solid, road: (x, z) => lines.some((L) => CAR.has(L.cls) && nearLine(L, x, z, (L.hw || 3) + 1)), rail: (x, z) => railAt(lines, x, z, gnd), square: (x, z) => (t.data.rd.areas || []).some((R) => inRing(x, z, R)) });
        if (py[sub.length >> 1] < gnd(sub[sub.length >> 1].x, sub[sub.length >> 1].z) - 0.9) (t.cutStairs ||= []).push([st.name, !!D]);
        if (D) { drawStair({ rails: guards, stone: stairG, glass: glassG, frame, ribbon, wall, wallTo, gnd, obs: { clear: () => false } }, D); for (const p of D.pieces) floors.push({ P: p.P, N: p.N, y: p.y, hw: p.hw, stair: true }); }
      }
      const hole = plan?.hole;
      if (hole) { // (the platform round the opening its stair goes down by, and the balustrade round that)
        const L = sub[sub.length - 1].s - sub[0].s, inner = o1 - side * 1.6;
        for (const [a, b, p, q] of [[0, hole[0], lo, hi], [hole[0], hole[1], Math.min(o0, inner), Math.max(o0, inner)], [hole[1], L, lo, hi]]) {
          const Q = stretch(sub, sn, py, a, b);
          ribbon(plat, Q.P, Q.N, Q.y, p, q, 0, 1.5);
          floors.push({ P: Q.P, N: Q.N, y: Q.y, lo: p, hi: q, plat: true, under: false, part: true });
        }
        const Q = stretch(sub, sn, py, hole[0], hole[1]), up = Q.y.map((v) => v + 1.05), far = plan.dir > 0 ? Q.P.length - 1 : 0, e = Q.P[far], n = Q.N[far], c = o1 - side * 0.8;
        for (const o of [inner, o1 - side * 0.02]) { railing(guards, Q.P, Q.N, Q.y, o); wallTo(glassG, Q.P, Q.N, Q.y, up, o, 1); ribbon(frame, Q.P, Q.N, up, o - 0.03, o + 0.03, 0, 4); for (let i = 0; i < Q.P.length; i++) frame.box(Q.P[i].x + Q.N[i][0] * o, Q.y[i], Q.P[i].z + Q.N[i][1] * o, 0.05, 1.05, 0.05); }
        guards.push([e.x + n[0] * inner, e.z + n[1] * inner, Q.y[far], e.x + n[0] * o1, e.z + n[1] * o1, Q.y[far]]);
        frame.box(e.x + n[0] * c, Q.y[far] + 1, e.z + n[1] * c, 0.06, 0.06, 1.6, Math.atan2(n[0], n[1]));
        frame.box(e.x + n[0] * c, Q.y[far] + 0.5, e.z + n[1] * c, 0.04, 0.04, 1.6, Math.atan2(n[0], n[1]));
      } else ribbon(underground ? floor : plat, sub, sn, py, lo, hi, 0, 1.5);
      wall(plat, sub, sn, py, side > 0 ? lo : hi, -PLAT_Y, 0, side > 0 ? -1 : 1);
      if (other || J.side) wall(plat, sub, sn, py, side > 0 ? hi : lo, -PLAT_Y, 0, side > 0 ? 1 : -1);
      // (Shibuya: the islands between its tracks are far wider than two platforms' edges: floored across to the middle,
      // where the other side's meets it)
      if (J.side && (jr(sub[sub.length >> 1]) || tube(sub[sub.length >> 1]))) {
        const beside = tracks.filter((X) => !X.tunnel && X !== T && near(sub[sub.length >> 1].x, sub[sub.length >> 1].z, [X], 60));
        const far = sub.map((q, i) => { const r = roomBeside(T, N, i0 + i, side, beside); return r < 26 ? side * (r / 2 + 0.06) : o1; });
        for (let i = 0; i + 1 < sub.length; i++) {
          const wide = Math.max(Math.abs(far[i]), Math.abs(far[i + 1]));
          if (wide < Math.abs(o1) + 0.1) continue;
          const at = (k, o, dy) => [sub[k].x + sn[k][0] * o, py[k] + dy, sub[k].z + sn[k][1] * o], a = side * Math.max(Math.abs(o1), Math.abs(far[i])), b = side * Math.max(Math.abs(o1), Math.abs(far[i + 1])), q = [at(i, o1, 0), at(i + 1, o1, 0), at(i + 1, b, 0), at(i, a, 0)], uv = [0, sub[i].s / 1.5, 0, sub[i + 1].s / 1.5, Math.abs(b - o1), sub[i + 1].s / 1.5, Math.abs(a - o1), sub[i].s / 1.5];
          plat.quad(...(side > 0 ? q : [q[3], q[2], q[1], q[0]]), [0, 1, 0], uv);
          plat.quad(at(i, a, -PLAT_Y), at(i + 1, b, -PLAT_Y), at(i + 1, b, 0), at(i, a, 0), [sn[i][0] * side, 0, sn[i][1] * side]);
          floors.push({ P: [sub[i], sub[i + 1]], N: [sn[i], sn[i + 1]], y: [py[i], py[i + 1]], lo: Math.min(o1, side * wide), hi: Math.max(o1, side * wide), plat: true, under: false, part: true });
        }
      }
      // the yellow tactile strip 0.8 m in from each edge
      ribbon(platEdge, sub, sn, py, o0 + side * 0.75, o0 + side * 1.05, 0.01, 0.3);
      if (other) ribbon(platEdge, sub, sn, py, o1 - side * 1.05, o1 - side * 0.75, 0.01, 0.3);
      const mid = (sub.length / 2) | 0, mq = sub[mid], mn = sn[mid], mo = (o0 + o1) / 2;
      const cx = mq.x + mn[0] * mo, cz = mq.z + mn[1] * mo, ang = Math.atan2(mn[0], mn[1]);
      if (underground) { // the hall round the platform and its tracks: walls, a ceiling, lights
        const hwH = Math.abs(o1 - o0) / 2 + 4.6, top = 5.2;
        // (the tubes stop at the hall: see the tunnels below)
        const hb = [Infinity, -Infinity, Infinity, -Infinity];
        for (const q of sub) { hb[0] = Math.min(hb[0], q.x); hb[1] = Math.max(hb[1], q.x); hb[2] = Math.min(hb[2], q.z); hb[3] = Math.max(hb[3], q.z); }
        const pad = hwH + 2;
        halls.push({ sub, sn, sy, mo, hwH, top, len: sub[sub.length - 1].s - sub[0].s, bb: [hb[0] - pad, hb[1] + pad, hb[2] - pad, hb[3] + pad], cuts: [] });
        wall(hall, sub, sn, sy, mo - hwH, -0.5, top, 1); wall(hall, sub, sn, sy, mo + hwH, -0.5, top, -1);
        ribbon(hallCeil, sub, sn, sy, mo + hwH, mo - hwH, top, 3);
        for (let i = 0; i < sub.length; i += 2) hallLamps.box(sub[i].x + sn[i][0] * mo, sy[i] + top - 0.08, sub[i].z + sn[i][1] * mo, 0.4, 0.06, 4, ang);
        for (let i = 2; i < sub.length - 1; i += 3) plat.box(sub[i].x + sn[i][0] * mo, py[i], sub[i].z + sn[i][1] * mo, 0.5, top - PLAT_Y, 0.5); // columns
      } else { // a canopy over the platform
        for (let i = 0; i < sub.length; i += 3) canopy.box(sub[i].x + sn[i][0] * mo, py[i], sub[i].z + sn[i][1] * mo, 0.25, 3.4, 0.25);
        ribbon(canopy, sub, sn, py.map((v) => v + 3.4), lo - 0.3, hi + 0.3, 0, 3);
      }
      // name boards along it
      const colour = info?.colour || null;
      const myBoards = [];
      for (const f of [0.25, 0.5, 0.75]) {
        let k = Math.round((sub.length - 1) * f); if (k % 3 === 2) k = Math.min(sub.length - 1, k + 1); // (between the columns)
        const q = sub[k], n = sn[k];
        const bx = q.x + n[0] * mo, bz = q.z + n[1] * mo, by = py[k] + 2.4;
        const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.8), boardMat(st.name, st.en, colour));
        m.position.set(bx, by, bz); m.rotation.y = Math.atan2(n[0], n[1]);
        boards.push(m); myBoards.push(m);
      }
      if (!hole) floors.push({ P: sub, N: sn, y: py, lo, hi, plat: true, under: underground });
      if (!underground) whole.push({ P: sub, N: sn, y: py, lo, hi });
      if (plan) { // (its foot: the station's name over the way in)
        const p = plan.pieces[plan.pieces.length - 1], k = p.P.length - 1, e = p.P[k], n = p.N[k], y0 = p.y[k], a = Math.atan2(n[0], n[1]);
        for (const u of [-1, 1]) frame.box(e.x + n[0] * u * (p.hw + 0.1), y0, e.z + n[1] * u * (p.hw + 0.1), 0.1, 2.95, 0.1, a);
        const b = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.55), boardMat(st.name, st.en, colour));
        b.position.set(e.x, y0 + 2.65, e.z); b.rotation.y = a + Math.PI / 2; boards.push(b); myBoards.push(b);
      }
      stations.push({ x: cx, z: cz, lx: st.x, lz: st.z, y: py[mid], name: st.name, en: st.en, underground, T, s: mq.s, info, boards: myBoards });
      // underground: a stair from the platform up to the nearest concourse (the mapped walkways rarely reach the
      // platforms themselves)
      if (underground) {
        let best = null;
        for (const f of floors) if (!f.plat && !f.stair) for (let i = 0; i < f.P.length; i++) { const d = Math.hypot(f.P[i].x - cx, f.P[i].z - cz); if (!best || d < best.d) best = { f, i, d }; }
        const top = best && best.d < 260 ? { x: best.f.P[best.i].x, z: best.f.P[best.i].z, y: best.f.y[best.i] } : null;
        if (top && top.y > py[mid] + 1) {
          // straight up from the platform's middle toward it at 30°, then a level passage the rest of the way
          const rise = top.y - py[mid], run = rise / 0.55, dx = top.x - cx, dz = top.z - cz, dl = Math.hypot(dx, dz) || 1;
          const ux = dx / dl, uz = dz / dl, sx = cx + ux * Math.min(run, dl), sz = cz + uz * Math.min(run, dl);
          const SP = dense([cx, cz, sx, sz, top.x, top.z], 3).filter((q, i, a) => i === 0 || Math.hypot(q.x - a[i - 1].x, q.z - a[i - 1].z) > 0.1);
          const sy2 = SP.map((q) => py[mid] + Math.min(rise, (q.s / Math.max(1, Math.min(run, dl))) * rise));
          const SN = normals(SP);
          ribbon(stairG, SP, SN, sy2, -STAIR_W / 2, STAIR_W / 2, 0, 0.3);
          wall(walls, SP, SN, sy2, -STAIR_W / 2, 0, CORR_H, 1); wall(walls, SP, SN, sy2, STAIR_W / 2, 0, CORR_H, -1);
          ribbon(ceil, SP, SN, sy2, STAIR_W / 2, -STAIR_W / 2, CORR_H, 2);
          floors.push({ P: SP, N: SN, y: sy2, hw: STAIR_W / 2, under: true });
        }
      }
      }
    }
    // ---- the tunnel tubes: a box seen from inside (floor, walls, roof), lights along one wall; none in a station hall.
    // Tracks side by side underground (a double track is two ways ~4 m apart) share one box: no wall on the side
    // toward the other, the floor and roof running to the midline between them (else each one's wall would cut
    // through the train on the other)
    const tun = new Geo(), tunSteel = new Geo(), tunLight = new Geo(), tunBed = new Geo();
    const TT = tracks.filter((T) => T.tunnel);
    for (const T of TT) { yield;
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const q of T.P) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z); }
      T.bb = [x0, x1, z0, z1];
    }
  // is (x, z, y) inside a station hall (a tube stops exactly where a hall begins, so there's no gap between)
    const inHall = (x, z, y) => {
      for (const H of halls) {
        if (x < H.bb[0] || x > H.bb[1] || z < H.bb[2] || z > H.bb[3]) continue;
        let k = 0, bd = Infinity;
        H.sub.forEach((q, j) => { const d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d < bd) { bd = d; k = j; } });
        const q = H.sub[k], n = H.sn[k], dx = x - q.x, dz = z - q.z;
        const along = q.s - H.sub[0].s + dx * n[1] - dz * n[0], o = dx * n[0] + dz * n[1];
        if (along >= 0 && along <= H.len && Math.abs(o - H.mo) < H.hwH + 0.5 && Math.abs(y - H.sy[k]) < 3) return H;
      }
      return null;
    };
    for (const T of TT) { yield;
      const N = normals(T.P);
      ribbon(tunBed, T.P, N, T.y, -1.3, 1.3, -0.35, 1.2);
      rails(tunSteel, T.P, N, T.y, T.sub === 'rail' && narrow ? 1.067 : 1.435, 0);
      // each point's half-width to either side, and whether that side opens onto a neighbour
      const wl = T.P.map(() => TUN_W), wr = T.P.map(() => TUN_W), ol = T.P.map(() => 0), or = T.P.map(() => 0);
      const hl = T.P.map(() => 0), hr = T.P.map(() => 0), hw = T.P.map(() => 0); // (how much higher the neighbour's box stands, at the midline)
      for (const O of TT) {
        if (O === T || O.bb[0] > T.bb[1] + TUN_NEAR || O.bb[1] < T.bb[0] - TUN_NEAR || O.bb[2] > T.bb[3] + TUN_NEAR || O.bb[3] < T.bb[2] - TUN_NEAR) continue;
        T.P.forEach((p, i) => {
          if (p.x < O.bb[0] - TUN_NEAR || p.x > O.bb[1] + TUN_NEAR || p.z < O.bb[2] - TUN_NEAR || p.z > O.bb[3] + TUN_NEAR) return;
          let best = null;
          for (let k = 0; k + 1 < O.P.length; k++) {
            const a = O.P[k], b = O.P[k + 1], dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1;
            const f = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / L2));
            const cx = a.x + dx * f, cz = a.z + dz * f, d = Math.hypot(cx - p.x, cz - p.z);
            if (!best || d < best.d) best = { d, cx, cz, y: O.y[k] + (O.y[k + 1] - O.y[k]) * f };
          }
          if (!best || best.d > TUN_NEAR || best.d < 1 || Math.abs(best.y - T.y[i]) > 2.5) return;
          const o = (best.cx - p.x) * N[i][0] + (best.cz - p.z) * N[i][1];
          if (Math.abs(o) < best.d * 0.8) return; // (ahead or behind, not beside: a junction)
          if (inHall(best.cx, best.cz, best.y)) { // (the neighbour's in a hall there, not a tube beside this one: wall it, to its height)
            // (and the wall stands at the midline, as if shared: this side's roof reaches out to it over the hall)
            if (o > 0 && !ol[i] && (!(hw[i] & 1) || o / 2 < wl[i])) { hl[i] = best.y - T.y[i]; wl[i] = Math.max(TUN_W, o / 2); hw[i] |= 1; }
            if (o < 0 && !or[i] && (!(hw[i] & 2) || -o / 2 < wr[i])) { hr[i] = best.y - T.y[i]; wr[i] = Math.max(TUN_W, -o / 2); hw[i] |= 2; }
            return;
          }
          if (o > 0 && (!ol[i] || o / 2 < wl[i])) { wl[i] = o / 2; ol[i] = 1; hl[i] = best.y - T.y[i]; }
          if (o < 0 && (!or[i] || -o / 2 < wr[i])) { wr[i] = -o / 2; or[i] = 1; hr[i] = best.y - T.y[i]; }
        });
      }
      const lerpP = (i, f) => { const a = T.P[i], b = T.P[i + 1]; return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, s: a.s + (b.s - a.s) * f }; };
      const lerp = (A, i, f) => A[i] + (A[i + 1] - A[i]) * f;
      const inside = T.P.map((q, i) => inHall(q.x, q.z, T.y[i]));
      const at = (q, n, o, y) => [q.x + n[0] * o, y, q.z + n[1] * o];
      for (let i = 0; i + 1 < T.P.length; i++) {
        const A = inside[i], B = inside[i + 1];
        let f0 = 0, f1 = 1;
        if (A && !B || B && !A) { // (crossing a hall's end: find where)
          let lo = 0, hi = 1;
          for (let it = 0; it < 12; it++) { const m = (lo + hi) / 2, q = lerpP(i, m); if (!!inHall(q.x, q.z, lerp(T.y, i, m)) === !!A) lo = m; else hi = m; }
          const f = (lo + hi) / 2, q = lerpP(i, f), H = A || B;
          if (A) f0 = f; else f1 = f;
          const nf = [lerp(N.map((v) => v[0]), i, f), lerp(N.map((v) => v[1]), i, f)], wL = lerp(wl, i, f), wR = lerp(wr, i, f);
          H.cuts.push({ L: [q.x + nf[0] * wL, q.z + nf[1] * wL], R: [q.x - nf[0] * wR, q.z - nf[1] * wR] }); // (the tube's two edges there)
        }
        // over a hall, a shared side's box still runs on beside it, where the box is wider than the hall: roof and
        // floor that strip, from the hall's edge out to the midline (else it's open to the sky beside the hall)
        if (A || B) {
          const g0 = A ? 0 : f1, g1 = A && B ? 1 : A ? f0 : 1;
          const a = lerpP(i, g0), b = lerpP(i, g1), na = N[i], nb = N[i + 1], ya = lerp(T.y, i, g0), yb = lerp(T.y, i, g1);
          const edge = (q, n, y, sg, w) => { // (how far out the hall goes, this way: no further than w)
            let lo = 0, hi = w;
            if (inHall(q.x + n[0] * w * sg, q.z + n[1] * w * sg, y)) return w;
            for (let it = 0; it < 10; it++) { const m = (lo + hi) / 2; if (inHall(q.x + n[0] * m * sg, q.z + n[1] * m * sg, y)) lo = m; else hi = m; }
            return Math.max(0, lo - 0.6); // (the hall's wall stands 0.5 inside where inHall stops)
          };
          for (const [sg, O, W] of [[1, ol, wl], [-1, or, wr]]) {
            if (!O[i] && !O[i + 1]) continue;
            const wa = lerp(W, i, g0), wb = lerp(W, i, g1), ea = edge(a, na, ya, sg, wa), eb = edge(b, nb, yb, sg, wb);
            if (ea >= wa - 0.05 && eb >= wb - 0.05) continue;
            for (const [dy, up] of [[TUN_H, -1], [-0.4, 1]]) {
              const q = [at(a, na, ea * sg, ya + dy), at(b, nb, eb * sg, yb + dy), at(b, nb, wb * sg, yb + dy), at(a, na, wa * sg, ya + dy)];
              if (sg * up > 0) tun.quad(q[0], q[1], q[2], q[3], [0, 1, 0]); else tun.quad(q[3], q[2], q[1], q[0], [0, 1, 0]);
            }
          }
        }
        if (A && B) continue;
        const a = lerpP(i, f0), b = lerpP(i, f1), na = N[i], nb = N[i + 1], ya = lerp(T.y, i, f0), yb = lerp(T.y, i, f1);
        const wla = lerp(wl, i, f0), wlb = lerp(wl, i, f1), wra = lerp(wr, i, f0), wrb = lerp(wr, i, f1);
        const v0 = a.s / 4, v1 = b.s / 4;
        // floor and roof, right edge to left edge
        // (on a shared side each half runs a little past the midline: the two tracks' midlines don't quite meet on
        // a curve, or where the tracks aren't parallel, and the slit between would show the sky)
        const xl = (k, f) => lerp(wl, i, f) + (ol[k] ? 0.35 : 0), xr = (k, f) => lerp(wr, i, f) + (or[k] ? 0.35 : 0);
        const Wla = xl(i, f0), Wlb = xl(i + 1, f1), Wra = xr(i, f0), Wrb = xr(i + 1, f1);
        tun.quad(at(a, na, Wla, ya - 0.4), at(b, nb, Wlb, yb - 0.4), at(b, nb, -Wrb, yb - 0.4), at(a, na, -Wra, ya - 0.4), [0, 1, 0], [0, v0, 0, v1, 1, v1, 1, v0]);
        tun.quad(at(a, na, -Wra, ya + TUN_H), at(b, nb, -Wrb, yb + TUN_H), at(b, nb, Wlb, yb + TUN_H), at(a, na, Wla, ya + TUN_H), [0, 1, 0], [0, v0, 0, v1, 1, v1, 1, v0]);
        // walls where nothing runs beside (either end of the segment open → no wall there)
        // (beside a neighbour a little higher or lower, as where sharing begins or ends, the wall reaches up to its
        // roof and down to its floor: no slit between the two boxes)
        const up = (h) => TUN_H + Math.max(0, h[i], h[i + 1]), dn = (h) => -0.4 + Math.min(0, h[i], h[i + 1]); // (the whole step along the segment: what stands above the roof is out of sight)
        if (!(ol[i] && ol[i + 1])) { const P0 = at(a, na, wla, 0), P1 = at(b, nb, wlb, 0); tun.quad([P0[0], ya + dn(hl), P0[2]], [P1[0], yb + dn(hl), P1[2]], [P1[0], yb + up(hl), P1[2]], [P0[0], ya + up(hl), P0[2]], [na[0], 0, na[1]]); }
        if (!(or[i] && or[i + 1])) { const P0 = at(a, na, -wra, 0), P1 = at(b, nb, -wrb, 0); tun.quad([P1[0], yb + dn(hr), P1[2]], [P0[0], ya + dn(hr), P0[2]], [P0[0], ya + up(hr), P0[2]], [P1[0], yb + up(hr), P1[2]], [-na[0], 0, -na[1]]); }
        // where the box is shared with a track a little higher or lower, the roofs (and floors) meet at the midline
        // at two heights: close the step between them (each side closes the part above its roof, below its floor)
        for (const [sg, O, h, wa, wb] of [[1, ol, hl, wla, wlb], [-1, or, hr, -wra, -wrb]]) {
          if (!(O[i] && O[i + 1])) continue;
          const P0 = at(a, na, wa, 0), P1 = at(b, nb, wb, 0);
          const panel = (y0a, y1a, y0b, y1b) => { // (seen from both sides)
            const q = [[P0[0], ya + y0a, P0[2]], [P1[0], yb + y0b, P1[2]], [P1[0], yb + y1b, P1[2]], [P0[0], ya + y1a, P0[2]]];
            tun.quad(q[0], q[1], q[2], q[3], [na[0] * sg, 0, na[1] * sg]); tun.quad(q[1], q[0], q[3], q[2], [-na[0] * sg, 0, -na[1] * sg]);
          };
          const hi = Math.max(0, h[i], h[i + 1]), lo = Math.min(0, h[i], h[i + 1]);
          if (hi > 0.02) panel(TUN_H, TUN_H + hi, TUN_H, TUN_H + hi);
          if (lo < -0.02) panel(-0.4 + lo, -0.4, -0.4 + lo, -0.4);
        }
      }
      // lights along a wall (the left one, else the right; none between three tracks)
      for (let i = 0; i < T.P.length; i += 2) {
        if (inside[i]) continue;
        const side = !ol[i] ? 1 : !or[i] ? -1 : 0, q = T.P[i], n = N[i];
        if (side) tunLight.box(q.x + n[0] * side * ((side > 0 ? wl[i] : wr[i]) - 0.1), T.y[i] + 3.6, q.z + n[1] * side * ((side > 0 ? wl[i] : wr[i]) - 0.1), 0.08, 0.1, 1.6, Math.atan2(n[0], n[1]) + Math.PI / 2);
      }
    }
    // each hall's two ends: a wall across, open only where the tunnels come in (and over them, up to the tunnel's
    // roof, which stands a little higher than the hall's ceiling)
    for (const H of halls) { yield;
      for (const k of [0, H.sub.length - 1]) {
        const E = H.sub[k], n = H.sn[k], y0 = H.sy[k], t = [n[1], -n[0]];
        const gaps = [];
        for (const c of H.cuts) {
          // (the opening is just the tube's width there: a tube shared on one side is wider on that side only)
          const cx = (c.L[0] + c.R[0]) / 2, cz = (c.L[1] + c.R[1]) / 2;
          if (Math.hypot(cx - E.x, cz - E.z) > H.hwH + 6) continue;
          const oL = (c.L[0] - E.x) * n[0] + (c.L[1] - E.z) * n[1], oR = (c.R[0] - E.x) * n[0] + (c.R[1] - E.z) * n[1];
          gaps.push([Math.min(oL, oR), Math.max(oL, oR)]);
        }
        gaps.sort((p, q) => p[0] - q[0]);
        const lo = H.mo - H.hwH, hi = H.mo + H.hwH, open = [];
        for (const [a, b] of gaps) { const A = Math.max(lo, a), B = Math.min(hi, b); if (B <= A) continue; if (open.length && A <= open[open.length - 1][1]) open[open.length - 1][1] = Math.max(open[open.length - 1][1], B); else open.push([A, B]); }
        const P = (u, h) => [E.x + n[0] * u, y0 + h, E.z + n[1] * u];
        const panel = (u0, u1, h0, h1) => { // (seen from both sides)
          hall.quad(P(u0, h0), P(u1, h0), P(u1, h1), P(u0, h1), [-t[0], 0, -t[1]]);
          hall.quad(P(u1, h0), P(u0, h0), P(u0, h1), P(u1, h1), [t[0], 0, t[1]]);
        };
        let u = lo;
        for (const [a, b] of open) { if (a > u) panel(u, a, -0.5, TUN_H + 0.05); panel(a, b, H.top, TUN_H + 0.05); u = b; }
        if (hi > u) panel(u, hi, -0.5, TUN_H + 0.05);
      }
    }
    for (const [G, m] of [[tun, MM.tunnel], [tunBed, MM.bed], [tunSteel, MM.rail], [tunLight, MM.light]]) { const o = G.mesh(m); if (o) { if (G === tun) o.userData.railSolid = true; o.userData.down = true; g.add(o); } }
    // ---- entrances: a lit sign on a post beside each stair mouth (the street stays open round it)
    const signs = [];
    for (const E of entrances) { yield;
      const y0 = surf(E.q.x, E.q.z), dx = E.n.x - E.q.x, dz = E.n.z - E.q.z, dl = Math.hypot(dx, dz) || 1;
      const sx = E.q.x - (dz / dl) * (STAIR_W / 2 + 0.45), sz = E.q.z + (dx / dl) * (STAIR_W / 2 + 0.45);
      frame.box(sx, y0, sz, 0.09, 2.3, 0.09);
      const m = new THREE.Mesh(SIGN_GEO, signMat(region));
      m.position.set(sx, y0 + 2.55, sz); m.rotation.y = Math.atan2(dx, dz);
      signs.push(m);
    }
    for (const [G, m, sh] of [[floor, MM.floor], [guide, MM.tactile], [stairG, MM.stair], [walls, MM.hallWall], [ceil, MM.ceil], [lamps, MM.light], [plat, MM.concrete, true], [platEdge, MM.tactile], [hall, MM.hallWall], [hallCeil, MM.ceil], [hallLamps, MM.light], [canopy, MM.canopy, true], [pit, MM.pit], [glassG, MM.glass], [frame, MM.steel]]) { yield;
      const o = G.mesh(m, sh);
      if (!o) continue;
      if (G === walls || G === ceil || G === plat || G === hall || G === hallCeil) o.userData.railSolid = true; // (what a camera down there can't see through: the ride's outside view checks its sight of the train against these)
      o.userData.down = G === floor || G === guide || G === stairG || G === walls || G === ceil || G === hall || G === hallCeil; // (its squares are let go when they are all under the street: update)
      g.add(o);
    }
    for (const b of boards) g.add(b);
    for (const m of signs) g.add(m);
    // (each board and sign is a draw of its own, with its own texture: drawn only near you, see update)
    (this.small ||= []).push(...boards.map((o) => [o, g]), ...signs.map((o) => [o, g]));
    // a grid over the floors (16 m cells → [floor, segment] pairs): what's under a point, found in a few tests
    { const A = yield* overCuts({ lines, areas: t.data.rd.areas, paras, B: t.data.b, base: t.base, gnd, S, floors, guards }); if (A) { const m = new THREE.Mesh(A, this.layer.landmarks.plain); m.castShadow = m.receiveShadow = true; m.name = 'over-cuts'; gpuOnly(A); g.add(m); } }
    const grid = new Map();
    floors.forEach((f, fi) => {
      const w = f.plat ? Math.max(Math.abs(f.lo), Math.abs(f.hi)) : f.hw;
      for (let i = 0; i + 1 < f.P.length; i++) {
        const a = f.P[i], b = f.P[i + 1];
        const x0 = Math.floor((Math.min(a.x, b.x) - w) / GC), x1 = Math.floor((Math.max(a.x, b.x) + w) / GC);
        const z0 = Math.floor((Math.min(a.z, b.z) - w) / GC), z1 = Math.floor((Math.max(a.z, b.z) + w) / GC);
        for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) { const k = cx * 65536 + cz; let L = grid.get(k); if (!L) grid.set(k, (L = [])); L.push(fi, i); }
      }
    });
    // the tile's railway in 400 m squares, each drawn only near you (update): the whole ring's track and tunnels, two or
    // three million triangles, went to the GPU every frame
    const track = g.children.slice(had).filter((o) => o.userData.track), whole1 = yield* paintOver(track, MM);
    for (const o of whole1) {
      // (drawn whole for the frames this took: the renderer kept it, and its points, for good. The squares send them again)
      if (track.includes(o)) { g.remove(o); o.geometry.dispose(); }
      // (only the GPU reads these, but for what the ride's outside camera casts rays at: a ray's hit reads both)
      if (!o.userData.railSolid) for (const k of ['normal', 'uv', 'aPaint']) o.geometry.attributes[k]?.onUpload(freeArray);
      const squares = yield* cellSteps(o.geometry, o.material, 5, 5), moved = this.moved(t, laid);
      for (const m of squares) {
        const [x, z, r] = m.userData.cell, A = m.geometry.attributes.position.array, I = m.geometry.index.array;
        // (the ground changed since: it all stands off it, and goes away as one)
        // (under: all of it is below the street; low: some of it is, as where a stair comes up)
        let under = true, low = moved;
        for (let k = moved ? Infinity : 0; (under || !low) && k < I.length; k += Math.max(1, Math.floor(I.length / 60))) { const v = I[k] * 3; if (A[v + 1] > gnd(A[v], A[v + 2]) - 1.5) under = false; else low = true; }
        m.userData = { railSolid: o.userData.railSolid, rail: { x, z, r, under, low } };
        m.castShadow = o.castShadow; m.receiveShadow = true;
        if (!o.userData.railSolid) { bounds(m.geometry); m.geometry.attributes.position.onUpload(freeArray); }
        g.add(m);
        (this.cells ||= []).push([m, g]);
      }
      if (squares.length > 1) joinCells(squares, o.userData.railSolid); // (one index for them all: drawn in one go)
    }
    for (const o of track) if (o.parent === g) { g.remove(o); o.geometry.dispose(); } // (the ones put together: not before their squares stand)
    t.rail = { paras, tracks, floors, stations, grid, stairs: stairs.map((E) => E.plan), noStair, guards, halls: [...this.roadHalls(t, gnd), ...(yield* this.trackHalls(t, [...tracks, ...this.raisedRoads(t, gnd)])), ...this.hallsOf(tracks, whole), ...stairs.flatMap((E) => E.plan.pieces.filter((p) => p.inside || p.P.some((q) => Math.min(q.x, q.z, S - q.x, S - q.z) < 40)).map((p) => openHall(p.P, p.N, p.y, -p.hw - 0.2, p.hw + 0.2)))] };
    yield* this.openHalls(t, g);
    t.rail.laid = laid; g.userData.adrift = this.moved(t, laid);
    if (g.userData.adrift && this.layer.building?.t !== t) t.hz = -1;
    this.ver++;
  }

  // the streets through the tile's buildings (osmWorker roadCuts), each open to a lorry's height, kerbs and all
  roadHalls(t, gnd) {
    return (t.data.rd?.cuts || []).map(([hw, ...p]) => { const P = dense(p, 6); return Object.assign(openHall(P, normals(P), P.map((q) => gnd(q.x, q.z) + 0.12), -hw - 0.9, hw + 0.9), { road: true }); });
  }
  // the raised roads, as lines for trackHalls: a highway up on its deck goes through a building as a railway does
  raisedRoads(t, gnd) {
    const out = [];
    for (const L of t.data.rd?.lines || []) {
      const R = L.riseY || L.rise; // (riseY: as it was settled in the end, osmLayer.js)
      if (!R || !ROADS.has(L.cls)) continue;
      const P = [], y = [];
      for (let i = 0; i * 2 + 1 < L.pts.length; i++) { const x = L.pts[i * 2], z = L.pts[i * 2 + 1]; P.push({ x, z }); y.push(gnd(x, z) + (R[i] || 0)); }
      if (P.length > 1) out.push({ P, y, w: (L.hw || 3) + 0.9, up: 0.12 });
    }
    return out;
  }
  // TRACKS FIRST, as roads are: where a line in the open, on the ground or up on its viaduct, runs into a building, the
  // building gives way along it as a tunnel (often it is one in truth: a train shed, a block built over the cutting)
  *trackHalls(t, tracks) {
    const B = t.data.b, out = [], G = 40, grid = new Map();
    if (!B?.fpOff || !t.base) return out;
    for (let i = 0; i < B.fpH.length; i++) {
      if ((i & 511) === 511) yield;
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let k = B.fpOff[i]; k < B.fpOff[i + 1]; k += 2) { const x = B.fpXZ[k], z = B.fpXZ[k + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
      for (let a = Math.floor(x0 / G); a <= Math.floor(x1 / G); a++) for (let b = Math.floor(z0 / G); b <= Math.floor(z1 / G); b++) { const k = a * 65536 + b, l = grid.get(k); if (l) l.push(i); else grid.set(k, [i]); }
    }
    // (in a building's walls, from the rails up to a train's roof)
    const blocked = (x, z, y) => (grid.get(Math.floor(x / G) * 65536 + Math.floor(z / G)) || []).some((i) => {
      if (y + 0.4 > t.base[i] + B.fpH[i] || y + 4 < t.base[i] + (B.fpMin[i] || 0)) return false;
      let c = false; const o = B.fpOff[i], e = B.fpOff[i + 1], F = B.fpXZ;
      for (let a = o, b = e - 2; a < e; b = a, a += 2) if ((F[a + 1] > z) !== (F[b + 1] > z) && x < ((F[b] - F[a]) * (z - F[a + 1])) / (F[b + 1] - F[a + 1]) + F[a]) c = !c;
      return c;
    });
    const lines = [], C = 16, pts = new Map(); // (every line's points, for who runs beside whom)
    for (const T of tracks) {
      if (T.tunnel) continue;
      yield;
      const Q = [], w = T.w || (T.sub === 'tram' ? 1.9 : T.sub === 'monorail' ? 2.6 : 2.3); // (a point every 2 m along it)
      for (let i = 0; i + 1 < T.P.length; i++) {
        const p = T.P[i], q = T.P[i + 1], n = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 2));
        for (let k = i ? 1 : 0; k <= n; k++) { const f = k / n; Q.push({ x: p.x + (q.x - p.x) * f, z: p.z + (q.z - p.z) * f, y: T.y[i] + (T.y[i + 1] - T.y[i]) * f }); }
      }
      lines.push({ Q, w, up: T.up ?? 1, road: T.up != null });
      for (const q of Q) { q.of = Q; const k = Math.floor(q.x / C) * 65536 + Math.floor(q.z / C), l = pts.get(k); if (l) l.push(q); else pts.set(k, [q]); }
    }
    // how far it is open to one side at q (n: across the line): to a line that runs beside it, halfway over and a little
    // more, so that side by side they share one hall. Each in a slot of its own, a terminus was a row of thin walls
    const reach = (q, n, w) => {
      let L = w, H = w;
      const a = Math.floor(q.x / C), b = Math.floor(q.z / C);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of pts.get((a + i) * 65536 + b + j) || []) {
        if (p.of === q.of || Math.abs(p.y - q.y) > 1.6) continue;
        const dx = p.x - q.x, dz = p.z - q.z, o = dx * n[0] + dz * n[1], along = Math.abs(dx * n[1] - dz * n[0]);
        if (along > 1.5 || Math.abs(o) > 15) continue;
        if (o > 0) H = Math.max(H, o / 2 + 0.4); else L = Math.max(L, -o / 2 + 0.4);
      }
      return [L, H];
    };
    for (const { Q, w, up, road } of lines) {
      yield;
      // (a road: a building's corner in one of its lanes is in the way too)
      const hit = Q.map((q, i) => blocked(q.x, q.z, q.y) || (road && (() => { const a = Q[Math.max(0, i - 1)], b = Q[Math.min(Q.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l; return [-1, -0.5, 0.5, 1].some((k) => blocked(q.x + nx * k * (w - 1.3), q.z + nz * k * (w - 1.3), q.y)); })()));
      for (let a = 0; a < Q.length; a++) {
        if (!hit[a]) continue;
        let b = a, gap = 0; // (two buildings with a yard between them: one tunnel)
        for (let j = a; j < Q.length && gap < 5; j++) if (hit[j]) { b = j; gap = 0; } else gap++;
        const R = Q.slice(Math.max(0, a - 2), b + 3);
        // (a piece of track that begins or ends at the very wall: on through it)
        const on = (p, q) => { const l = Math.hypot(p.x - q.x, p.z - q.z) || 1; return { x: p.x + ((p.x - q.x) / l) * 4, z: p.z + ((p.z - q.z) / l) * 4, y: p.y }; };
        if (R.length > 1) {
          if (a < 2) R.unshift(on(R[0], R[1]));
          if (b + 2 >= Q.length) R.push(on(R[R.length - 1], R[R.length - 2]));
          const P = R.filter((_, i) => i % 3 === 0 || i === R.length - 1), N = normals(P), W = P.map((q, i) => reach(q, N[i], w)); // (every 6 m does)
          // (in stretches as wide as they need to be)
          for (let i = 0; i + 1 < P.length;) {
            let j = i + 1, lo = Math.max(W[i][0], W[j][0]), hi = Math.max(W[i][1], W[j][1]);
            while (j + 1 < P.length && Math.abs(W[j + 1][0] - lo) < 0.8 && Math.abs(W[j + 1][1] - hi) < 0.8) { j++; lo = Math.max(lo, W[j][0]); hi = Math.max(hi, W[j][1]); }
            out.push(Object.assign(openHall(P.slice(i, j + 1), N.slice(i, j + 1), P.slice(i, j + 1).map((q) => q.y + up), -lo, hi), { road }));
            i = j;
          }
        }
        a = b;
      }
    }
    return out;
  }
  // what is open in a surface station (hallCut.js): over each platform and the tracks beside it, and along those tracks
  // for as far again as a station building may reach past the platform's end
  hallsOf(tracks, floors) {
    // (4.2 m past the platform's edge on its track's side, over the track; on its far side only a step, so a building
    // that lines the platform keeps its own shopfronts)
    const EDGE = 0.6, wide = (f) => Math.abs(f.lo) < Math.abs(f.hi) ? [f.lo - 4.2, f.hi + EDGE] : [f.lo - EDGE, f.hi + 4.2];
    const out = floors.map((f) => openHall(f.P, f.N, f.y, ...wide(f))), n = out.length, PAST = 60;
    if (!n) return out;
    for (const T of tracks) {
      if (T.tunnel || T.sub === 'monorail' || T.sub === 'tram') continue;
      const P = T.P, by = P.map((q, i) => out.some((H, k) => k < n && q.x > H.b[0] && q.x < H.b[1] && q.z > H.b[2] && q.z < H.b[3] && H.y.some((y, m) => Math.abs(y - T.y[i] - 1) < 1 && Math.hypot(H.P[m].x - q.x, H.P[m].z - q.z) < 14)));
      if (!by.includes(true)) continue;
      const N = normals(P);
      let a = -1;
      const near = P.map((q) => P.some((p, k) => by[k] && Math.abs(p.s - q.s) < PAST));
      for (let i = 0; i <= P.length; i++) {
        if (i < P.length && near[i]) { if (a < 0) a = i; continue; }
        if (a >= 0 && i - a > 1) out.push(openHall(P.slice(a, i), N.slice(a, i), T.y.slice(a, i).map((y) => y + 1), -2.2, 2.2));
        a = -1;
      }
    }
    return out;
  }
  // the tile's buildings cut open along its halls, and along those of the tiles round it (a station by a tile's edge:
  // its building may lie in the next one)
  *openHalls(t, g) {
    const L = this.layer, S = t.S, b = t.data?.b, round = [];
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const n = (dx || dz) && L.tiles.get(`${t.x + dx}/${t.y + dz}`); if (n?.mesh) round.push([n, dx, dz]); }
    const within = (H) => H.b[0] < S && H.b[1] > 0 && H.b[2] < S && H.b[3] > 0;
    if (t.cutWait) {
      const halls = (t.halls = t.rail.halls.slice());
      t.cutWith = new Set();
      for (const [n, dx, dz] of round) if (n.rail) { t.cutWith.add(n.key); for (const H of n.rail.halls) { const m = moved(H, dx * S, dz * S); if (within(m)) halls.push(m); } }
      const MM = mats();
      if (b) yield* cutHalls(g, b, t.base, halls, { wall: L.wallMat, ceil: MM.ceil, side: MM.hallWall, road: MM.roadHall, trim: MM.concrete, light: MM.light, joint: MM.joint });
      letGo(g, L.wallMat);
      if (t.facade) t.facade.at = null;
      // what stood on a roof that was opened, or in the way on the ground (items: type, x, z, turn, scale, seed; on a
      // roof its height and building in the last two)
      const I = t.data.rd?.items;
      if (halls.length && I) {
        const out = [];
        for (let i = 0; i + 5 < I.length; i += 6) {
          if ((i & 4095) === 0) yield;
          const up = I[i] === 16 || I[i] === 17 || I[i] === 35, x = I[i + 1], z = I[i + 2];
          if (halls.some((H) => x > H.b[0] - 1 && x < H.b[1] + 1 && z > H.b[2] - 1 && z < H.b[3] + 1)) {
            const y = up ? (t.base?.[I[i + 5]] ?? 0) + I[i + 4] : L.ground(t.x, t.y, x / S, z / S) + 1, h = this.hallIn(t, x, z, y);
            if (h != null && y < h) continue;
          }
          for (let k = 0; k < 6; k++) out.push(I[i + k]);
        }
        if (out.length < I.length) { t.data.rd.items = Float32Array.from(out); t.posts = new Map(); }
      }
    }
    t.cutWait = false;
    // (and one of those built before this: once more, if ours reach into its buildings)
    if (t.rail.halls.length) for (const [n, dx, dz] of round) {
      if (n.cutWait || !n.base || n.cutWith?.has(t.key)) continue;
      const own = t.rail.halls.map((H) => moved(H, -dx * S, -dz * S)).filter(within);
      if (own.length && reached(n.data?.b, n.base, own).size) { (n.cutWith ||= new Set()).add(t.key); n.hz = -1; }
    }
  }

  // ----------------------------------------------------------------- queries (scene space)
  // scene (x, z) → tile local, for a tile
  local(t, x, z) {
    const m = t.mesh, th = m.rotation.y, c = Math.cos(th), s = Math.sin(th), dx = x - m.position.x, dz = z - m.position.z;
    return [dx * c - dz * s, dx * s + dz * c];
  }
  // the floor under (x, z) nearest to `hint` (a walker's feet now) among the stairs, passages and platforms, if one is
  // within reach of it (a step down or up); null if none. feet: to stand on, so not a tram stop in the street itself,
  // which has no platform: its floor is the track's own even line, up to a metre over or under a steep street
  floorAt(x, z, hint, feet = false) {
    if (hint == null) return null;
    let best = null;
    for (const t of this.layer.tiles.values()) {
      if (!t.mesh || !t.rail?.grid.size || !t.box) continue;
      if (x < t.box[0] || x > t.box[1] || z < t.box[2] || z > t.box[3]) continue;
      const [lx, lz] = this.local(t, x, z);
      const L = t.rail.grid.get(Math.floor(lx / GC) * 65536 + Math.floor(lz / GC));
      if (!L) continue;
      for (let j = 0; j < L.length; j += 2) {
        const f = t.rail.floors[L[j]];
        if ((feet && f.road) || (f.ring && !inRing(lx, lz, f.ring))) continue; // (ring: a paved square's own outline)
        const y = onSeg(f, L[j + 1], lx, lz);
        if (y == null || y > hint + 0.55 || y < hint - 1.6) continue;
        if (f.under && t.mesh.userData.adrift && y > this.view.groundAtXZ(x, z) - 1.8) continue;
        if (best == null || Math.abs(y - hint) < Math.abs(best - hint)) best = y;
      }
    }
    return best;
  }
  // a surface station's platforms and the tracks beside them, at (x, z): how high it is open there (4.6 m over the
  // platform), or null. A building mapped over them is a roof, not a block: it pushed whoever stood inside out onto the line
  // (y: whose feet, wheels or eyes: under a raised station the street's walls stand)
  hallAt(x, z, y = Infinity) {
    for (const t of this.layer.tiles.values()) {
      if (!t.mesh || !t.rail?.halls?.length || !t.box || x < t.box[0] || x > t.box[1] || z < t.box[2] || z > t.box[3]) continue;
      const [lx, lz] = this.local(t, x, z), h = this.hallIn(t, lx, lz, y);
      if (h != null) return h;
    }
    return null;
  }
  // the same at a point in a tile's own metres, for its halls and those that reach in from the tiles round it
  // (one over the other: the one whose floor is nearest below, or a car on the upper ramp met the lower one's roof)
  hallIn(t, lx, lz, y = Infinity) {
    let best = null;
    for (const H of t.halls || t.rail?.halls || []) {
      if (lx < H.b[0] - 1 || lx > H.b[1] + 1 || lz < H.b[2] - 1 || lz > H.b[3] + 1) continue;
      for (let i = 0; i + 1 < H.P.length; i++) {
        const p = H.P[i], q = H.P[i + 1], ex = q.x - p.x, ez = q.z - p.z, u = ((lx - p.x) * ex + (lz - p.z) * ez) / (ex * ex + ez * ez || 1);
        if (u < -0.12 || u > 1.12) continue;
        const o = (lx - p.x - ex * u) * H.N[i][0] + (lz - p.z - ez * u) * H.N[i][1];
        if (o < H.lo || o > H.hi) continue;
        const h = H.y[i] + (H.y[i + 1] - H.y[i]) * Math.max(0, Math.min(1, u));
        if (y > h - 3) { if (y === Infinity) return h + TOP; if (best == null || h + TOP > best) best = h + TOP; }
      }
    }
    return best;
  }
  // the balustrades of the stations' stairs within r of (x, z), as thin walls for someone on foot
  railsNear(x, z, r, out) {
    for (const t of this.layer.tiles.values()) {
      if (!t.mesh || !t.rail?.guards.length || t.mesh.userData.adrift || !t.box || x < t.box[0] - r || x > t.box[1] + r || z < t.box[2] - r || z > t.box[3] + r) continue;
      const [lx, lz] = this.local(t, x, z);
      for (const [ax, az, ay, bx, bz, by] of t.rail.guards) {
        if (Math.abs(ax - lx) > r || Math.abs(az - lz) > r) continue;
        const l = Math.hypot(bx - ax, bz - az) || 1, nx = (-(bz - az) / l) * 0.03, nz = ((bx - ax) / l) * 0.03, poly = new Float32Array(8), v = this.tmp;
        [[ax + nx, az + nz], [bx + nx, bz + nz], [bx - nx, bz - nz], [ax - nx, az - nz]].forEach(([u, w], i) => { this.trains.toScene(t, u, w, v); poly[i * 2] = v.x; poly[i * 2 + 1] = v.z; });
        out.push({ kind: 'rail', roof: () => null, poly, min: new THREE.Vector3(Math.min(poly[0], poly[2], poly[4], poly[6]), Math.min(ay, by), Math.min(poly[1], poly[3], poly[5], poly[7])), max: new THREE.Vector3(Math.max(poly[0], poly[2], poly[4], poly[6]), Math.max(ay, by) + 1.05, Math.max(poly[1], poly[3], poly[5], poly[7])), t });
      }
    }
    return out;
  }
  // THE GROUND MOVES WHILE A CITY COMES IN: first the coarse heights, then the finest, then a surveyed square's own. The
  // passages stood where the old ground had them, metres up in the street (Shibuya, on a phone, till its tile's turn came
  // to be built again). While the ground is not the one they were laid under they are put away, and the tile is built anew
  moved(t, laid) {
    const n = Math.max(1, Math.floor(laid.length / 24));
    return laid.some(([x, z, h], i) => i % n === 0 && Math.abs(this.layer.ground(t.x, t.y, x / t.S, z / t.S) - h) > 0.8);
  }
  settled() {
    for (const t of this.layer.tiles.values()) {
      const R = t.mesh && t.rail; if (!R?.laid?.length) continue;
      const off = this.moved(t, R.laid);
      if (off === !!t.mesh.userData.adrift) continue;
      t.mesh.userData.adrift = off;
      if (off && t.edge < 400 && this.layer.building?.t !== t) t.hz = -1;
    }
  }
  // is someone at (x, y, z) below the street, and if so on a floor? (keeps walkers inside the passages)
  below(x, z, y) {
    const g = this.view.groundAtXZ(x, z);
    return y < g - 1.8;
  }

  // carry on with the tile in hand for ms milliseconds; true once it's done
  runJob(ms) {
    const end = performance.now() + this.layer.share(this.layer.view.loading ? 50 : ms);
    try { do { if (this.job.run.next().done) { this.job = null; return true; } } while (performance.now() < end); } catch (e) { console.warn('rail', e); this.job.t.cutWait = false; this.job = null; return true; }
    return false;
  }
  update(dt, info, camPos) {
    if (this.job && this.job.t.mesh !== this.job.g) this.job = null; // (its tile was rebuilt or dropped)
    // (with nothing to spare in a frame, the tracks and the streets are built in turn)
    if (this.job && (this.layer.room || !this.layer.building || (this.tick = !this.tick))) this.runJob(4);
    if (!this.job && this.queue?.length) {
      this.queue = this.queue.filter(([t, g]) => t.mesh === g); // (rebuilt or dropped since)
      let bi = -1, bd = Infinity;
      this.queue.forEach(([t], i) => { if (!t.box) return; const d = Math.hypot((t.box[0] + t.box[1]) / 2 - camPos.x, (t.box[2] + t.box[3]) / 2 - camPos.z); if (d < bd) { bd = d; bi = i; } });
      if (bi >= 0) { const [t, g] = this.queue.splice(bi, 1)[0]; this.job = { t, g, run: this.buildNow(t, g) }; }
    }
    // the station boards and entrance signs only within reach of reading them (they'd be hundreds of draws)
    if ((this.smallT = (this.smallT || 0) - dt) <= 0 && this.small?.length) {
      this.smallT = 0.4;
      const far = this.view.app?.quality === 'mobile' ? 90 : 160, p = new THREE.Vector3();
      this.small = this.small.filter(([o, g]) => g.parent);
      for (const [o, g] of this.small) { o.getWorldPosition(p); o.visible = !g.userData.adrift && Math.hypot(p.x - camPos.x, p.z - camPos.z) < far; }
    }
    if ((this.cellT = (this.cellT || 0) - dt) <= 0 && this.cells?.length) {
      this.cellT = 0.25;
      const q = this.view.app?.quality, far = info.agl > 700 ? 2500 : q === 'mobile' || q === 'low' ? 500 : q === 'high' ? 800 : 1100;
      const down = camPos.y < this.view.groundAtXZ(camPos.x, camPos.z) - 1; // (what's under the street is seen from the street only down a stair)
      this.settled();
      this.cells = this.cells.filter(([, g]) => g.parent);
      for (const [m, g] of this.cells) { const K = m.userData.rail; m.visible = !(K.low && !down && g.userData.adrift) && Math.hypot(camPos.x - g.position.x - K.x, camPos.z - g.position.z - K.z) - K.r < (K.under && !down ? 120 : far); }
    }
    this.trains.update(dt, info, camPos);
    this.crossings.update(Math.min(dt, 0.1), camPos, this.trains);
  }

}

// the floor height of segment i of piece f at local (x, z), or null when (x, z) isn't on it
// how wide a platform (to w from its track) can be in a cutting: as far as the cutting's wall
function wallAcross(paras, P, N, y, side, w, gnd) {
  let best = w;
  for (let i = 0; i < P.length; i++) {
    const p = P[i]; if (gnd(p.x, p.z) - y[i] < 0.9) continue;
    const nx = N[i][0] * side, nz = N[i][1] * side;
    for (const [ax, az,, bx, bz] of paras) {
      const ex = bx - ax, ez = bz - az, d = nx * ez - nz * ex; if (Math.abs(d) < 1e-6) continue;
      const s = ((ax - p.x) * ez - (az - p.z) * ex) / d, u = ((ax - p.x) * nz - (az - p.z) * nx) / d;
      if (s > 1.8 && s < best + 0.3 && u >= 0 && u <= 1) best = Math.min(best, Math.max(2.6, s - 0.3));
    }
  }
  return best;
}

function onSeg(f, i, x, z) {
  const P = f.P, a = P[i], b = P[i + 1], ex = b.x - a.x, ez = b.z - a.z, L2 = ex * ex + ez * ez || 1;
  const t = ((x - a.x) * ex + (z - a.z) * ez) / L2;
  if (f.part && ((i === 0 && t * Math.sqrt(L2) < -0.05) || (i + 2 === P.length && (t - 1) * Math.sqrt(L2) > 0.05))) return null; // (a stretch of platform beside a stair's opening: no further than it goes)
  if ((t < -0.12 && i > 0) || (t > 1.12 && i + 2 < P.length)) return null; // (the neighbouring segment's; overlapping a little: on the outside of a bend there was a sliver between the two with no floor, and no train stopped at Shibuya, whose middle is on one)
  const u = Math.max(0, Math.min(1, t)), px = a.x + ex * u, pz = a.z + ez * u;
  if (f.plat) { // across: between the platform's two edge offsets (signed, left +)
    const n = f.N[i], o = (x - px) * n[0] + (z - pz) * n[1];
    if (o < f.lo - 0.05 || o > f.hi + 0.05) return null;
  } else if (Math.hypot(x - px, z - pz) > f.hw + 0.05) return null;
  return f.y[i] + (f.y[i + 1] - f.y[i]) * u;
}
