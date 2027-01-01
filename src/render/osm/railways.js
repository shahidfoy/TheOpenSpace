import { SHINAGAWA, soffit as shinagawaSoffit } from '../../data/shinagawa.js';
import { easeBends } from './easeBends.js';
import { bound, faced } from './under/wayfinding.js';
import { leftHandTraffic } from './streetLife.js';
import { stationCrossings, paintCrossings } from './stationCross.js';
import { numberAt, surveyed } from './under/realExits.js';
import { ShibuyaLay } from './under/shibuyaLay.js';
import { LINES5 } from './under/shibuyaEast.js';
import { BOX } from './under/sweptRoof.js';
import { backOf } from './under/pavilion.js';
import { waysIn } from './stationNav.js';
import { metroStyle, lining, invert } from './metroStyle.js';
import * as THREE from 'three';
import { Trains, abroad } from './trains.js';
import { endOf, lineAt, lineOfTrack, loadLines, onShinkansen, tileLatLon } from './railLines.js';
import { cellSteps, freeArray, joinCells } from './meshCells.js';
import { bounds, gpuOnly, lean, packedNormals, rayBare, signTexture } from '../lean.js';
import { LevelCrossings } from './levelCrossing.js';
import { inPoly as inRing } from './bridgeAreas.js';
import { overCuts } from './overCuts.js';
import { boxOf, inStreet, streetsOver, surfaces, toStreets } from './crossDeck.js';
import { TrackDeck, portal, stripes } from './trackDeck.js';
import { deckOf } from '../../data/trackDecks.js';
import { gravel } from './railYard.js';
import { Bin } from './overRoad.js';
import { cutGuards, cutStair, nearCut, nearLine, railAt } from './cutStair.js';
import { Obstacles, UP, drawStair, planStair, railing, stretch } from './stationStairs.js';
import { plateauAt } from '../../data/plateau.js';
import { onJr, railAt as levelAt } from '../../data/shibuyaRail.js';
import { jrStation } from './jr/rails.js';
import { along, inTube } from '../../data/shibuyaGinza.js';
import { onKeio } from '../../data/shibuyaKeio.js';
import { insidePoly } from './streetParkour.js';
import { latOfRow, lonOfCol } from './osmLayer.js';
import { nightSign } from './signLight.js';
import { Under } from './under/concourse.js';
import { ledFace, between } from './under/deepLook.js';
import { RoadsBelow } from './under/roads.js';
import { apart, evenGround, evenOut } from './evenTrack.js';
import { onSeg } from './onSeg.js';
import { follow as followOver, tie } from './under/tieTracks.js';
import { CEIL, meeting } from './under/field.js';
import { drawCrossing, joinPlatforms } from './under/crossing.js';
import { OPEN } from './under/plan.js';
import { openingOf, sameOpenings } from './deckOpening.js';
import { surfaceFrame } from './under/surfaces.js';
import { canopyOver, hallCeilingMaterial, sideWallMaterial, tiledFloor, tileMaterial } from './under/platform.js';
import { Passages, place } from './passages.js';
import { TOP, cutHalls, hall as openHall, letGo, liftFeet, moved, reached } from './hallCut.js';

// THE RAILWAY, per map tile (data from railWorker.js and the rail ribbons of osmWorker roads()):
//  · steel rails on concrete sleepers along every surface and elevated track, catenary masts where it's electrified,
//    a concrete beam for a monorail
//  · the subway: tunnels at their mapped depth (layer -1 ≈ 12 m down, under the stations' concourse: under/concourse.js, each layer below another 6 m), lit, with track
//  · the stations under the street: concourses, platform halls, stairs and entrances (under/concourse.js, planned by under/plan.js)
//  · stations on the surface: platforms along the tracks (under/platform.js), the station's real name on the boards
// What you can stand on underground (floorAt) and where you may walk there (walkable) come from the same pieces.
// Trains run on all of it (trains.js).

const TUN0 = 12.4, TUN_STEP = 6; // the rail top of a layer -1 tunnel, and each layer below (m under the street; a tube is 5.8 m high, so one line passes clear over another line's hall)
const CROWN = 5.15; // m: a round or vaulted tunnel's crown over its rails
const TUN_W = 2.7, TUN_H = 5.4, TUN_NEAR = 9, LEVEL = 1; // a tunnel's half-width and height; tracks nearer than TUN_NEAR share one
const COVER = 6.5; // a tunnel's rails are at least this far under the street (m)
const BANK = 0.9; // the most a track is raised on its ballast to lie even (m)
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
  const c3 = document.createElement('canvas'); c3.width = c3.height = 128; const g3 = c3.getContext('2d'); g3.fillStyle = '#5d5952'; g3.fillRect(0, 0, 128, 128); // (and the gravel between: railYard.js)
  for (let i = 0; i < 2600; i++) { const v = 62 + Math.random() * 66; g3.fillStyle = `rgb(${v},${v - 4},${v - 10})`; g3.fillRect(Math.random() * 128, Math.random() * 128, 2, 2); }
  const stones = new THREE.CanvasTexture(c3); stones.wrapS = stones.wrapT = THREE.RepeatWrapping; stones.colorSpace = THREE.SRGBColorSpace; stones.anisotropy = 4;
  M = {
    bed: std({ map: bed }),
    gravel: std({ map: stones, side: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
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
    stair: std({ color: 0xb5b0a6, roughness: 0.7, emissive: 0x34322e }),
    joint: std({ color: 0x4a4844, emissive: 0x0c0c0b }), // (between two of its panels)
    light: new THREE.MeshBasicMaterial({ color: 0xfff6e0, side: THREE.DoubleSide }),
    tactile: std({ color: 0xf2c200, roughness: 0.6 }),
    steel: std({ color: 0x6e737a, metalness: 0.6, roughness: 0.45 }),
    seat: std({ color: 0x2f5a8c, roughness: 0.5 }),
    blue: std({ color: 0x2f5596, metalness: 0.25, roughness: 0.45, side: THREE.DoubleSide }), // (the swept roofs: under/sweptRoof.js)
    bronze: std({ color: 0x5b463c, metalness: 0.5, roughness: 0.4 }), // (a pavilion's columns: under/pavilion.js)
    canopy: std({ color: 0xe8e8e4, metalness: 0.2, roughness: 0.5 }),
    glass: std({ color: 0x9fb8c4, metalness: 0.1, roughness: 0.1, transparent: true, opacity: 0.45 }),
    clear: std({ color: 0xa9c4c8, metalness: 0.1, roughness: 0.08, transparent: true, opacity: 0.2, depthWrite: false }), // (a pavilion's panes)
    beam: std({ color: 0xb8b5ae }),
  };
  // ALL THE PLAIN COLOURS IN ONE. A dozen paints (steel, concrete, tile, tactile yellow …) in squares of 400 m were a
  // hundred draws round a big station. A tile's pieces go together by what they do (cast a shadow, stop the ride's
  // camera, lie under the street: paintOver), each point carrying the number of its paint, and look just as they did
  M.paints = ['rail', 'concrete', 'tunnel', 'stair', 'tactile', 'steel', 'canopy', 'seat', 'beam', 'bronze'].map((k) => M[k]);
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
  constructor() { this.p = []; this.n = []; this.u = []; this.i = []; this.cut = null; } // (cut(x, y, z): nothing is drawn there, the way of another train)
  quad(a, b, c, d, nrm, uv = [0, 0, 1, 0, 1, 1, 0, 1]) { // a b c d counter-clockwise seen from the normal side
    if (this.cut && this.open(a, b, c, d, nrm, uv)) return;
    const s = this.p.length / 3;
    for (const q of [a, b, c, d]) this.p.push(q[0], q[1], q[2]);
    for (let k = 0; k < 4; k++) this.n.push(nrm[0], nrm[1], nrm[2]);
    this.u.push(...uv);
    this.i.push(s, s + 1, s + 2, s, s + 2, s + 3);
  }
  // the same less what is cut out of it, in pieces of some 0.6 m; false if there is nothing to cut
  open(a, b, c, d, nrm, uv) {
    const cut = this.cut, l = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), nu = Math.max(1, Math.ceil(Math.max(l(a, b), l(d, c)) / 0.6)), nv = Math.max(1, Math.ceil(Math.max(l(a, d), l(b, c)) / 0.6));
    const at = (u, v) => [0, 1, 2].map((k) => (a[k] * (1 - u) + b[k] * u) * (1 - v) + (d[k] * (1 - u) + c[k] * u) * v), tx = (u, v) => [0, 1].map((k) => (uv[k] * (1 - u) + uv[2 + k] * u) * (1 - v) + (uv[6 + k] * (1 - u) + uv[4 + k] * u) * v);
    const gone = []; let any = false; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const g = cut(...at((i + 0.5) / nu, (j + 0.5) / nv)); gone.push(g); any ||= g; }
    if (!any) return false;
    this.cut = null;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { if (gone[j * nu + i]) continue; let k = i; while (k + 1 < nu && !gone[j * nu + k + 1]) k++; const u0 = i / nu, u1 = (k + 1) / nu, v0 = j / nv, v1 = (j + 1) / nv; this.quad(at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1), nrm, [...tx(u0, v0), ...tx(u1, v0), ...tx(u1, v1), ...tx(u0, v1)]); i = k; }
    this.cut = cut; return true;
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
    this.p = []; this.n = []; this.u = []; this.i = []; // (what a tile keeps still reaches back to here: these lists alone were 100 MB)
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
// a mapped line cut where it turns back on itself, as through a crossover and home again: each way a track of its own
// (as one, the tunnel's wall went right across it at the turn)
function oneWay(pts) {
  const out = []; let a = 0;
  for (let i = 2; i + 3 < pts.length; i += 2) {
    const ux = pts[i] - pts[i - 2], uz = pts[i + 1] - pts[i - 1], vx = pts[i + 2] - pts[i], vz = pts[i + 3] - pts[i + 1];
    if (ux * vx + uz * vz < -0.5 * Math.hypot(ux, uz) * Math.hypot(vx, vz)) { out.push(pts.slice(a, i + 2)); a = i; }
  }
  return out.length ? [...out, pts.slice(a)] : [pts];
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
// a line's rise over the ground without the points of it that lie metres under the straight way from the one before to
// the one after: the map's heights have some, and a train went down into a hole and up again
function mended(pts, R, gnd) {
  let out = R; const n = R.length, h = (i) => gnd(pts[i * 2], pts[i * 2 + 1]) + out[i];
  for (let i = 1; i + 1 < n; i++) {
    const a = Math.hypot(pts[i * 2] - pts[i * 2 - 2], pts[i * 2 + 1] - pts[i * 2 - 1]), b = Math.hypot(pts[i * 2 + 2] - pts[i * 2], pts[i * 2 + 3] - pts[i * 2 + 1]); if (a + b > 80 || a + b < 0.1) continue;
    const y = h(i), p = h(i - 1), q = h(i + 1), to = p + ((q - p) * a) / (a + b); if (to - y < 1.2 || p - y < 0.06 * a || q - y < 0.06 * b || Math.min(R[i - 1], R[i + 1]) < 1.5) continue;
    if (out === R) out = Float32Array.from(R); out[i] += to - y;
  }
  return out;
}
// the ballast's slopes at both sides of a track that lies higher (y) than what it is laid on (y0)
function bankTo(G, P, N, y, y0, w) {
  for (let i = 0; i + 1 < P.length; i++) {
    const h = y[i] - y0[i], k = y[i + 1] - y0[i + 1]; if (h < 0.03 && k < 0.03) continue;
    for (const s of [1, -1]) {
      const at = (j, o, v) => [P[j].x + N[j][0] * o * s, v, P[j].z + N[j][1] * o * s], n = [N[i][0] * s * 0.6, 0.8, N[i][1] * s * 0.6], a = P[i].s / 1.2, b = P[i + 1].s / 1.2;
      const q = [at(i, w, y[i] + 0.02), at(i, w + h * 1.3 + 0.1, y0[i] - 0.1), at(i + 1, w + k * 1.3 + 0.1, y0[i + 1] - 0.1), at(i + 1, w, y[i + 1] + 0.02)];
      if (s > 0) G.quad(q[0], q[1], q[2], q[3], n, [0, a, 0.5, a, 0.5, b, 0, b]); else G.quad(q[1], q[0], q[3], q[2], n, [0.5, a, 0, a, 0, b, 0.5, b]);
    }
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
  const t = signTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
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
  // the city is being left: nothing more to build there, nor to look after
  release() { this.job = null; this.queue = []; this.small = []; this.cells = []; }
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
      // (without the stations' floors: laid anew, a tile still has its old stairs in it, and took the steps in an opening for the
      // pavement, 3 m down. A wall was built to there, right across the new stair)
      this.blind = true; const s = this.view.standAtXZ(m0.position.x + x * cth + z * sth, m0.position.z - x * sth + z * cth, g0 + 3); this.blind = false;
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
    // how far apart a track's rails lie (the trains' wheels are set by it: trainCars.js bogieGeo). The Shinkansen's are wide
    const gaugeOf = (sub, P) => { if (!narrow || sub === 'subway' || sub === 'light_rail') return 1.435; if (sub !== 'rail') return 1.067; const q = [0.1, 0.3, 0.5, 0.7, 0.9].map((k) => P[Math.floor((P.length - 1) * k)]); return q.filter((o) => onShinkansen(...tileLatLon(t, o.x, o.z))).length > 2 ? 1.435 : 1.067; };
    const narrow = region.lat > 24 && region.lat < 46 && region.lon > 122.5 && region.lon < 146; // Japan's conventional lines: Cape gauge (1067 mm)
    // ---- surface and elevated track (and the monorail beams)
    const bed = new Geo(), steel = new Geo(), flush = new Geo(), masts = new Geo(), beam = new Geo(), cross = new Bin(), stony = new Geo(), levels = []; // (cross: the surface of level crossings)
    // (the road as it is drawn at (x, z), or as it should be: crossDeck.js)
    const asDrawn = (x, z) => { const e = gnd(x, z) + 0.12; let h = null; for (const v of street(x, z) || []) if (Math.abs(v - e) < 0.8 && (h == null || v > h)) h = v; return h ?? e; };
    const known = (x, z) => street(x, z) !== undefined;
    const paved = (x, z) => { const e = gnd(x, z); return (street(x, z) || []).some((v) => Math.abs(v - e) < 0.8); };
    // (a deck over the tracks by this tile's crossing: trackDeck.js)
    const site = deckOf(t.x, t.y), deck = site && new TrackDeck(site, gnd, gnd(...site.at) + 0.25);
    // the underside of the lowest deck standing over a tile point, at least 3 m above height y (Infinity: open sky)
    const sg = [((SHINAGAWA.lon + 180) / 360) * 16384 - t.x, (0.5 - Math.asinh(Math.tan((SHINAGAWA.lat * Math.PI) / 180)) / (2 * Math.PI)) * 16384 - t.y], hallway = sg.every((v) => v > -1 && v < 2) ? (x, z) => shinagawaSoffit(x - sg[0] * S, sg[1] * S - z) : null;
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
    // (a few metres in the open between two tunnels, a shaft or a gap in what was mapped: tunnel right through)
    const inner = [], lid = (L) => {
      const p = L.pts, n = p.length, end = (x, z) => (R?.tunnels || []).find((T) => T.pts !== p && [0, T.pts.length - 2].some((e) => Math.hypot(T.pts[e] - x, T.pts[e + 1] - z) < 1.5));
      if (L.bridge || (L.paved && L.sub === 'tram') || n < 4) return false; let l = 0; for (let i = 0; i + 3 < n; i += 2) l += Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]); if (l > 45) return false;
      const a = end(p[0], p[1]), b = a && end(p[n - 2], p[n - 1]); if (!b || a === b) return false; inner.push({ pts: p, layer: Math.max(a.layer || -1, b.layer || -1), sub: L.sub || 'rail', svc: L.svc }); return true;
    };
    const laidOut = [];
    for (const L of lines) { yield;
      if ((L.cls !== 'rail' && L.cls !== 'transit') || lid(L)) continue;
      const P = L.paved ? rounded(dense(L.pts, 4)) : dense(L.pts), N = normals(P);
      const own = L.riseY, up = own ? mended(L.pts, own, gnd) : own;
      const rise = (q, r = up) => { if (!r) return 0; const a = r[q.i] || 0, b = r[Math.min(r.length - 1, q.i + 1)] || 0; return a + (b - a) * q.f; };
      // (a raised deck is drawn straight from point to point: laid on the ground's bumps between them, the track dipped
      // under its own deck and came up again)
      const level = (q, R = up) => {
        const p = L.pts, j = Math.min(p.length / 2 - 1, q.i + 1), raw = gnd(q.x, q.z) + rise(q, R);
        if (!L.bridge || !R || L.paved) return raw;
        const a = gnd(p[q.i * 2], p[q.i * 2 + 1]) + (R[q.i] || 0), b = gnd(p[j * 2], p[j * 2 + 1]) + (R[j] || 0);
        return raw + (a + (b - a) * q.f - raw) * Math.min(1, rise(q, R) / 2);
      };
      const boxes = new Map();
      const over = L.sub === 'monorail' ? [] : streetsOver(L, lines, gnd);
      for (const q of over) { while (street(q.x, q.z) === undefined) yield; q.top += asDrawn(q.x, q.z) - gnd(q.x, q.z) - 0.12; const w = Math.min(9, (q.hw * 0.9) / Math.abs(q.sin)); q.tilt = Math.max(-0.05, Math.min(0.05, (asDrawn(q.x + q.tx * w, q.z + q.tz * w) - asDrawn(q.x - q.tx * w, q.z - q.tz * w)) / (2 * w))); }
      const lay = (R) => toStreets(P, P.map((q) => this.layer.railLevel(zone, q.x, q.z, L.sub || 'rail', level(q, R) + 0.34) - 0.2), over), y = lay(up);
      laidOut.push({ L, P, N, rise, boxes, over, y, y0: up !== own && !L.bridge ? lay(own) : y.slice(), // (its bed was drawn with the dip; a deck goes straight over it)
         sub: L.sub || 'rail', tunnel: false });
    }
    // it lies even (evenTrack.js): on a low bank over the hollows, on its deck, and down at the streets it crosses and runs in
    // (as high over the ground as the tiles round this one have it)
    {
      const OT = laidOut.filter((T) => T.sub !== 'monorail'), near = OT.map((T) => T.P.map((q) => T.over.reduce((d, o) => Math.min(d, Math.hypot(o.x - q.x, o.z - q.z) - o.hw / Math.max(0.3, Math.abs(o.sin)) - 4), 1e9))), id = new Map(OT.map((T, i) => [T, i]));
      const deepEnd = (T, i) => (!i || i === T.P.length - 1) && T.rise(T.P[i]) < -1 && !!R?.tunnels?.some((X) => [0, X.pts.length - 2].some((e) => Math.hypot(X.pts[e] - T.P[i].x, X.pts[e + 1] - T.P[i].z) < 1.5)); // (down at a tunnel's mouth: as low as that)
      const inRoad = (T, i) => !!T.L.paved && !!(T.L.paved[T.P[i].i] || T.L.paved[Math.min(T.L.paved.length - 1, T.P[i].i + 1)]), had = yield* this.heightsRound(t, m0, OT);
      for (const [T, W] of had) W.forEach((h, i) => { if (h != null) T.y[i] = T.y0[i] + h; });
      yield* evenOut(OT, (T, i) => { const u = near[id.get(T)][i]; return [0, u < 0 ? 0 : Math.min(T.L.bridge ? 0.35 : BANK, u / 20)]; }, (T, i) => had.get(T)?.[i] != null || inRoad(T, i) || deepEnd(T, i));
    }
    for (const { L, P, N, y, y0, rise, boxes, over } of laidOut) { yield;
      const sub = L.sub || 'rail';
      if (sub === 'monorail') { // a concrete beam on columns, the cars astride it
        for (let i = 0; i < P.length; i++) y[i] += 5.5;
        ribbon(beam, P, N, y, -0.43, 0.43, 0, 4); wall(beam, P, N, y, -0.43, -1.5, 0, -1); wall(beam, P, N, y, 0.43, -1.5, 0, 1);
        for (let i = 0; i < P.length; i += 4) beam.box(P[i].x, y[i] - 1.5 - (y[i] - 1.5 - gnd(P[i].x, P[i].z)), P[i].z, 1.1, y[i] - 1.5 - gnd(P[i].x, P[i].z), 1.1);
        tracks.push({ P, y: y.map((v) => v + 0.0), sub, tunnel: false, svc: L.svc });
        continue;
      }
      const gauge = gaugeOf(sub, P);
      for (const q of over) { q.g = gauge; q.P = P; q.y = y; levels.push(q); }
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
        ribbon(bed, p, n, yy, -1.35, 1.35, 0.02, 1.2); bankTo(bed, p, n, yy, y0.slice(a, b + 1), 1.35);
        rails(steel, p, n, yy, gauge, 0.2);
      }
      // catenary: a mast every ~50 m beside the track, an arm over it (not on trams' or yards' sidings)
      // (nor on metros outside Asia: New York, Chicago, London and Berlin take their power from a third rail)
      // (and the Ginza line, up in the open at Shibuya)
      const mid = P[P.length >> 1], third = sub === 'subway' && (!region.asia || (!!zone && !!levelAt(zone.x(mid.x), zone.s(mid.z), sub))), wired = sub !== 'tram' && !L.svc && !third;
      // (a bridge as it is mapped, a paved square over the tracks, is a deck too: overCuts.js)
      const square = (x, z, h) => { const A = t.data.rd.areas; if (!A?.length) return Infinity; const g = gnd(x, z); return h < g - 3 && [[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]].some(([a, b]) => A.some((R) => inRing(x + a, z + b, R))) ? g - 0.8 : Infinity; };
      const roof = wired ? P.map((q, i) => Math.min(square(q.x, q.z, y[i]), decks.length ? soffit(q.x, q.z, y[i]) : Infinity, deck ? deck.soffit(q.x, q.z) : Infinity, hallway ? hallway(q.x, q.z) : Infinity)) : P.map(() => Infinity);
      if (wired) for (let i = 0; i < P.length; i += 6) {
        if (inSt[i]) continue;
        // (on a viaduct it stands on the parapet; beside the track on the ground it hung in the air next to the deck)
        // (and never in a street the tracks cross: a few metres on, clear of it)
        const out = L.bridge ? 0 : [0, 1, -1, 2, -2, 3, -3].find((d) => P[i + d] && !inSt[i + d] && !inStreet(lines, P[i + d].x + N[i + d][0] * 2.6, P[i + d].z + N[i + d][1] * 2.6, 1.6, boxes)); if (out == null) continue;
        const k = i + out, q = P[k], n = N[k], mo = L.bridge && rise(q) > 1 ? 1.78 : 2.6, mx = q.x + n[0] * mo, mz = q.z + n[1] * mo;
        if (zone && onKeio(zone.x(mx), zone.s(mz), 1)) continue; // (indoors, in Mark City: the wire hangs from the ceiling)
        if (roof[k] < y[k] + 7.6 || soffit(mx, mz, y[k]) < y[k] + 7.6 || square(mx, mz, y[k]) < y[k] + 7.6 || (site && Math.hypot(q.x - site.at[0], q.z - site.at[1]) < site.portals.at(-1) + 12 && q.z > site.at[1] - 40)) continue; // (under a road's deck it stood up through the lanes: the wire hangs from the deck there)
        masts.box(mx, y0[k], mz, 0.25, 7.2 + y[k] - y0[k], 0.25);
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
      tracks.push({ P, gauge, y: y.map((v) => v + 0.2), sub, tunnel: false, svc: L.svc, street: L.paved ? inSt : null, bank: y.map((v, i) => (inSt[i] ? 0 : v - y0[i])), g: P.map((q) => gnd(q.x, q.z)), layer: L.bridge ? 1 : 0 });
    }
    // (the top of a track's rails by (x, z), near the street it crosses)
    const railY = (q, x, z) => { q.i ??= q.P.reduce((b, p, i) => (Math.hypot(p.x - q.x, p.z - q.z) < Math.hypot(q.P[b].x - q.x, q.P[b].z - q.z) ? i : b), 0); let h = q.top - 0.015, bd = Infinity; for (let i = Math.max(0, q.i - 8); i < Math.min(q.P.length - 1, q.i + 8); i++) { const a = q.P[i], b = q.P[i + 1], ex = b.x - a.x, ez = b.z - a.z, u = Math.max(0, Math.min(1, ((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez || 1))), d = Math.hypot(a.x + ex * u - x, a.z + ez * u - z); if (d < bd) { bd = d; h = q.y[i] + (q.y[i + 1] - q.y[i]) * u + 0.2; } } return h; };
    { const at = levels.filter((q) => site && Math.hypot(q.x - site.at[0], q.z - site.at[1]) < 26); yield* surfaces(cross, levels.filter((q) => !at.includes(q)), asDrawn, null, paved, railY, known); if (at.length) yield* surfaces(cross, at, asDrawn, site, paved, railY, known); }
    yield* gravel(stony, [...(t.data.rd?.yards || []), ...(site ? [site.ring.flat()] : [])], tracks, gnd, S);
    for (const [G, m, sh] of [[stony, MM.gravel, false], [bed, MM.bed, false], [steel, MM.rail, false], [flush, MM.street, false], [masts, MM.steel, true], [beam, MM.beam, true]]) { const o = G.mesh(m, sh); if (o) g.add(o); }
    // (paint: drawn over the road, which is pulled towards the eye itself: seen at a slant it came through the surface)
    if (cross.p.length) { const m = new THREE.Mesh(cross.geometry(), this.layer.landmarks.paint); m.receiveShadow = true; m.name = 'cross-panels'; g.add(m); }
    // ---- tunnels (their track now; the tube itself once the stations are known: a station hall opens it up)
    const tubes = [...(R?.tunnels || []), ...inner].flatMap((T) => oneWay(T.pts).map((pts) => [T, pts])).map(([T, pts]) => ({ T, P: easeBends(dense(pts), S), depth: TUN0 + TUN_STEP * (Math.min(5, Math.max(1, -T.layer || 1)) - 1) }));
    // (and under the road tunnels there: under/roads.js)
    const roads = new RoadsBelow(t.tun, S, tubes, t.tun ? (R?.stations || []).filter((s) => s.kind !== 'entrance' && s.kind !== 'tram_stop' && s.x >= 0 && s.z >= 0 && s.x < S && s.z < S) : [], (...q) => this.layer.roadTunnels.list(...q),
      t.tun ? tubes.flatMap(({ P }) => [P[0], P[P.length - 1]]).filter((q) => tracks.some((X) => [X.P[0], X.P[X.P.length - 1]].some((e) => Math.hypot(e.x - q.x, e.z - q.z) < 2.2))) : []);
    // (as deep under the ground without its bumps, and never up through the street in a hollow of it)
    // (nor out of the side of a slope: the lowest of the ground over its whole width)
    const evenG = tubes.length ? yield* evenGround(gnd, S) : gnd, least = (q) => Math.min(gnd(q.x, q.z), gnd(q.x - 5, q.z), gnd(q.x + 5, q.z), gnd(q.x, q.z - 5), gnd(q.x, q.z + 5)), below = (q, d) => Math.min(evenG(q.x, q.z) - d, least(q) - COVER);
    const ahead = ({ on, pts }, P) => [P[0], P[P.length - 1]].map((q) => [0, 1].reduce((d, e) => { const i = e ? pts.length - 2 : 0; return on[e] && Math.hypot(pts[i] - q.x, pts[i + 1] - q.z) < 1 ? on[e] : d; }, 0)); // (how far past its ends it comes up, in the next tile: tunnelRamps.js mouthsRound)
    for (const { T, P, depth } of tubes) { yield;
      tracks.push({ P, y: P.map((q) => below(q, depth) - roads.drop(q.x, q.z)), sub: T.sub, gauge: T.sub === 'rail' ? gaugeOf('rail', P) : 1.435, tunnel: true, svc: T.svc, open: new Uint8Array(P.length), layer: T.layer, on: T.on && ahead(T, P), g: P.map((q) => gnd(q.x, q.z)), low: P.map(least) }); // (g: the ground it was laid under)
    }
    const shibuya = this.shibuya(t); // (the real station under Shibuya, where this tile has some of it: under/shibuyaLay.js)
    shibuya?.room(tracks.filter((T) => T.tunnel));
    const portals = []; // the tunnels' mouths: [track, its first or last point]
    // where tunnel pieces meet end to end at different depths (the map's layer tags step between a station's piece and
    // the line either side, 10 m and more), the longer piece eases to the shorter one's depth: one line, no step, and
    // a station's platform piece stays level
    {
      const TN = tracks.filter((T) => T.tunnel), ends = [], mouths = [], near = [], free = new Map(); // (free: how far a mouth's end may still come up)
      // (first, a tunnel's mouth: where it runs on from track in the open it comes up to just under the ground there,
      // however many levels down the map has it. The Ginza line's went in 29 m under its own viaduct)
      for (const T of TN) for (const e of [0, T.P.length - 1]) {
        const q = T.P[e], O = tracks.find((X) => !X.tunnel && [0, X.P.length - 1].some((i) => Math.abs(X.P[i].x - q.x) < 1.5 && Math.abs(X.P[i].z - q.z) < 1.5));
        if (!O) { // (or a little way on, past the tile's edge: it is on its way up to there)
          const on = T.on?.[e ? 1 : 0], up = on && gnd(q.x, q.z) - 6.5 - T.y[e]; if (!on) continue; if (on < 20) near.push(q); if (Math.abs(up) < 0.03) continue; // (near: that close, it stays where the tile next door has its mouth)
          const L = Math.max(80, Math.abs(up) * 25); T.P.forEach((p, i) => { const f = 1 - (on + Math.abs(p.s - q.s)) / L; if (f > 0) T.y[i] += up * f * f * (3 - 2 * f); }); continue;
        }
        mouths.push([T, e]); portals.push([T, e]);
        const oy = O.y[Math.hypot(O.P[0].x - q.x, O.P[0].z - q.z) < 2.2 ? 0 : O.P.length - 1], d = Math.min(oy, gnd(q.x, q.z) - 6.5) - T.y[e], len = T.P[T.P.length - 1].s;
        if (!free.has(T)) free.set(T, [0, 0]); free.get(T)[e ? 1 : 0] = Math.max(0, Math.min(oy, gnd(q.x, q.z) - 5.8) - T.y[e] - Math.max(0, d));
        if (Math.abs(d) < 0.03) continue; // (a step of a metre was let be here: seen from a train, a wall)
        const L = Math.min(Math.max(80, Math.abs(d) * 25), len * 0.45);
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
      // (as high as the tiles that stand round this one have them, where a line goes over the edge: under/tieTracks.js)
      const want = yield* this.heightsRound(t, m0, TN); shibuya?.level(TN, want); const up = new Set(mouths.map(([T, e]) => T.P[e]).concat(near)); tie(TN, want, mouths);
      // (level, or on one long slope: evenTrack.js)
      for (const T of TN) { yield; T.cap = T.P.map((p, i) => Math.min(T.low[i] - COVER, roads.roof(p.x, p.z, T.y[i]))); } // (under the ground, and under a road tunnel it was laid under)
      const top = (T, i) => Math.max(0, T.cap[i] - T.y[i]), held = (T, i) => want.get(T)?.[i] != null || up.has(T.P[i]);
      // (twice: laid even, a line has moved, and what goes over or under it has to make way once more)
      for (let go = 0; go < 2; go++) { const clear = yield* apart(TN, TUN_H + 0.5, 2 * TUN_W, held, (T, i) => T.cap[i]); if (go && !clear.size) break;
        yield* evenOut(TN, (T, i) => [0.6, Math.min(0.6, top(T, i))], held, (T, i) => [14, top(T, i)], (T, i) => { const c = clear.get(T)?.[i]; return T.y[i] > T.cap[i] + 0.05 ? [Math.min(c?.[0] ?? -1e8, T.cap[i]), Math.min(c?.[1] ?? 1e8, T.cap[i])] : c; }, (T, U) => T.layer === U.layer); }
      // (and clear of the road tunnels still, now that all that is done)
      let by = false; for (const T of TN) { yield; if (T.P.length > 1 && roads.clear(T, gnd, free.get(T))) by = true; }
      if (by) tie(TN, want, mouths);
    }
    const TT = tracks.filter((T) => T.tunnel);
    const ways = new Map(); // (every stretch of track down here, by where it is)
    for (const O of TT) for (let k = 0; k + 1 < O.P.length; k++) {
      const a = O.P[k], b = O.P[k + 1], w = { T: O, k, w: [a.x, a.z, b.x - a.x, b.z - a.z, O.y[k], O.y[k + 1] - O.y[k]], x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), z0: Math.min(a.z, b.z), z1: Math.max(a.z, b.z) };
      for (let c = Math.floor(w.x0 / 16); c <= Math.floor(w.x1 / 16); c++) for (let d = Math.floor(w.z0 / 16); d <= Math.floor(w.z1 / 16); d++) { const n = c * 65536 + d, l = ways.get(n); if (l) l.push(w); else ways.set(n, [w]); }
    }
    // is (x, y, z) in the way of a train (from lo over its rails to its roof)?
    const way = (x, y, z, lo = -0.2, w = 1.45, along = null, hi = 4.4) => {
      for (let c = Math.floor((x - 2) / 16); c <= Math.floor((x + 2) / 16); c++) for (let d = Math.floor((z - 2) / 16); d <= Math.floor((z + 2) / 16); d++) for (const { w: [ax, az, dx, dz, h, dh] } of ways.get(c * 65536 + d) || []) {
        if (along && Math.abs(along[0] * dx + along[1] * dz) > 0.9 * Math.hypot(dx, dz)) continue; // (one that runs along a wall, not across it)
        const f = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1e-6))); // (round the outside of a bend too)
        const v = y - h - dh * f; if (v > lo && v < hi && Math.hypot(ax + dx * f - x, az + dz * f - z) < w) return true;
      }
      return false;
    };
    // could any be, in this box?
    const ways1 = (x0, x1, y0, y1, z0, z1) => {
      for (let c = Math.floor((x0 - 2) / 16); c <= Math.floor((x1 + 2) / 16); c++) for (let d = Math.floor((z0 - 2) / 16); d <= Math.floor((z1 + 2) / 16); d++) for (const q of ways.get(c * 65536 + d) || []) {
        if (q.x0 < x1 + 2 && q.x1 > x0 - 2 && q.z0 < z1 + 2 && q.z1 > z0 - 2 && Math.min(q.w[4], q.w[4] + q.w[5]) < y1 && Math.max(q.w[4], q.w[4] + q.w[5]) + 4.4 > y0) return true;
      }
      return false;
    };
    const crossed = (T, i) => { const p = T.P[i], q = T.P[i + 1], y0 = Math.min(T.y[i], T.y[i + 1]) - 0.9, y1 = Math.max(T.y[i], T.y[i + 1]) - 0.9; return ways1(Math.min(p.x, q.x), Math.max(p.x, q.x), y0, y1, Math.min(p.z, q.z), Math.max(p.z, q.z)); };
    // does a train come through a stair { m, u, run, hw, y0, y1 }, up or down it?
    const onTrack = (X) => {
      for (let s = 0; s <= X.run + 1; s += 1.5) { const y = X.y0 + (X.y1 - X.y0) * Math.min(1, s / X.run); for (const o of [0, -X.hw, X.hw]) {
        const x = X.m[0] + X.u[0] * s - X.u[1] * o, z = X.m[1] + X.u[1] * s + X.u[0] * o;
        for (let c = Math.floor((x - 2) / 16); c <= Math.floor((x + 2) / 16); c++) for (let d = Math.floor((z - 2) / 16); d <= Math.floor((z + 2) / 16); d++) for (const { w: [ax, az, dx, dz, h, dh] } of ways.get(c * 65536 + d) || []) {
          const f = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1e-6))), v = h + dh * f; if (v + 4.4 > y - 0.4 && v < y + CEIL && Math.hypot(ax + dx * f - x, az + dz * f - z) < 1.5) return true;
        }
      } }
      return false;
    };
    // ---- the stations under the street: concourse, platform halls, stairs, entrances (under/concourse.js)
    const gates = (R?.stations || []).filter((st) => st.kind === 'entrance'), laid = []; // (laid: the ground each passage was laid under, at its middle: settled() below)
    const jpn = !!region.asia && region.lon > 129.6, style = metroStyle(region); // (how this city built its metro: metroStyle.js)
    const U = new Under({ S, gnd, surf, mobile: ['mobile', 'low'].includes(this.view.app?.quality), jp: !!region.asia && region.lon > 129.6, style, roads, onTrack, way: { at: way, near: ways1 },
      meet: meeting(S, this.layer.tileSize(t.y - 1), this.layer.tileSize(t.y + 1), ((lonOfCol(1) - lonOfCol(0)) * Math.PI / 180) * Math.sin((latOfRow(t.y + 0.5) * Math.PI) / 180)) });
    // is (x, z) on a carriageway (a stair never opens in the road: the pavement beside it, or not at all)
    const CAR = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service', 'raceway', 'busway', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link']);
    // (asked some hundred thousand times by the planner of the stations: the streets' pieces by 24 m squares)
    const RC = 24, roadAt = new Map();
    for (const L of lines) {
      if (!CAR.has(L.cls) || L.bridge) continue;
      const P = L.pts, r = (L.hw || 3) + 3;
      for (let k = 0; k + 3 < P.length; k += 2) {
        const seg = [P[k], P[k + 1], P[k + 2] - P[k], P[k + 3] - P[k + 1], L.hw || 3, L.cls.startsWith('motorway')];
        for (let a = Math.floor((Math.min(P[k], P[k + 2]) - r) / RC); a <= Math.floor((Math.max(P[k], P[k + 2]) + r) / RC); a++) for (let b = Math.floor((Math.min(P[k + 1], P[k + 3]) - r) / RC); b <= Math.floor((Math.max(P[k + 1], P[k + 3]) + r) / RC); b++) { const c = a * 65536 + b; let l = roadAt.get(c); if (!l) roadAt.set(c, (l = [])); l.push(seg); }
      }
    }
    // (more: no further than 3 m; big: only the expressways and their slip roads)
    const onCarriage = (x, z, more = 0.6, big = false) => {
      const l = roadAt.get(Math.floor(x / RC) * 65536 + Math.floor(z / RC)); if (!l) return false;
      for (const [ax, az, ex, ez, hw, mw] of l) { if (big && !mw) continue; const u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))), dx = ax + ex * u - x, dz = az + ez * u - z, r = hw + more; if (dx * dx + dz * dz < r * r) return true; }
      return false;
    };
    // (a surveyed square draws its own streets, wider than the map's lines and not quite where they are: Shibuya's scramble
    // is one sheet of asphalt, and two of its entrances stood out in it. There the survey says what is road)
    const survey = this.layer.plateau, surveyed = survey.zones.some((Z) => Z.state === 'ready' && Z.off != null), spot = new THREE.Vector3();
    const inSurvey = (x, z) => { const { x: X, z: Z } = this.trains.toScene(t, x, z, spot); return survey.insideSurvey(X, Z); };
    const onStreet = (x, z, more) => {
      if (!inSurvey(x, z)) return onCarriage(x, z, more);
      const { x: X, z: Z } = spot;
      return [[0, 0], [more, 0], [-more, 0], [0, more], [0, -more]].some(([a, b]) => survey.roadAt(X + a, Z + b)) || onCarriage(x, z, more, true);
    };
    const stairG = new Geo(), glassG = new Geo(), frame = new Geo(), blueG = new Geo(), bronzeG = new Geo(), clearG = new Geo();
    // ---- stations: the real names; platforms where the track runs past them
    const near = (x, z, list, maxD) => { // nearest point on any track in list: {T, i, d}
      let best = null;
      for (const T of list) for (let i = 0; i < T.P.length; i++) { const d = Math.hypot(T.P[i].x - x, T.P[i].z - z); if (d < maxD && (!best || d < best.d)) best = { T, i, d }; }
      return best;
    };
    const plat = new Geo(), platEdge = new Geo(), canopy = new Geo(), tile = new Geo(), lampG = new Geo(), seat = new Geo(), boards = [], benches = [];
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
        // (in the Ginza line's tube its platform ends where the tracks draw together)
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
    const jr = (q) => !!zone && this.layer.plateau.zones[0]?.state === 'ready' && (!!onJr(zone.x(q.x), zone.s(q.z)) || onKeio(zone.x(q.x), zone.s(q.z)));
    // is there a stair already on the platform whose edge (an island's middle) runs through (ex, ez)?
    const shared = (ex, ez, y) => stairs.some((E) => Math.abs(E.y - y) < 0.6 && E.edge.some(([x, z], i) => { const n = E.edge[i + 1]; if (!n) return false; const dx = n[0] - x, dz = n[1] - z, u = Math.max(0, Math.min(1, ((ex - x) * dx + (ez - z) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x + dx * u - ex, z + dz * u - ez) < 0.6; }));
    const wet = (x, z) => !!water?.at(m0.position.x + x * cth + z * sth, m0.position.z - x * sth + z * cth, wat);
    const stairFor = function* (own, name, sub, sn, py, side, o0, o1) {
      const m = sub.length >> 1, q = sub[m];
      if (py[m] - gnd(q.x, q.z) < UP || plateauAt(latOfRow(t.y + q.z / S), lonOfCol(t.x + q.x / S))) return null;
      const ex = q.x + sn[m][0] * o1, ez = q.z + sn[m][1] * o1;
      if (shared(ex, ez, py[m])) return null; // (the other half of its island has one)
      if (!obs) {
        obs = new Obstacles(lines.filter((L) => CAR.has(L.cls)).map((L) => ({ pts: L.pts, r: (L.hw || 3) + 0.3, rise: L.riseY })), tracks.filter((T) => !T.tunnel), todo.flatMap((D) => D.jobs.filter((J) => J.side).map((J) => (J.place = placeOf(J)))), gnd);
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
      const plan = yield* planStair({ own: own.place, P: sub, N: sn, y: py, side, o0, o1, S, obs, gnd, wet, solid });
      if (!plan) { noStair.push(name); return null; }
      add(plan, name, sub, sn, py, o1);
      return plan;
    };
    const add = (plan, name, sub, sn, py, o1) => {
      plan.st = name;
      for (const p of plan.pieces) obs.strip({ P: p.P, N: p.N, y: p.y, lo: -p.hw - 0.3, hi: p.hw + 0.3 }); // (the next one's keeps clear of it)
      stairs.push({ plan, y: py[sub.length >> 1], edge: sub.map((p, i) => [p.x + sn[i][0] * o1, p.z + sn[i][1] * o1]) });
      drawStair({ rails: guards, stone: stairG, glass: glassG, frame, ribbon, wall, wallTo, gnd, obs }, plan);
      for (const p of plan.pieces) if (p.kind !== 'passage') floors.push({ P: p.P, N: p.N, y: p.y, hw: p.hw, stair: true });
    };
    // a stair's foot: the station's name over the way in
    const footSign = (plan, st, colour) => {
      const p = plan.pieces[plan.pieces.length - 1], k = p.P.length - 1, e = p.P[k], n = p.N[k], y0 = p.y[k], a = Math.atan2(n[0], n[1]);
      for (const u of [-1, 1]) frame.box(e.x + n[0] * u * (p.hw + 0.1), y0, e.z + n[1] * u * (p.hw + 0.1), 0.1, 2.95, 0.1, a);
      const b = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.55), boardMat(st.name, st.en, colour));
      b.position.set(e.x, y0 + 2.65, e.z); b.rotation.y = a + Math.PI / 2; boards.push(b); return b;
    };
    let jrHere = null;
    const halls = []; // the underground halls: where the tunnels stop, and their ends are closed round them
    const whole0 = shibuya && this.shibuyaPlatform(t, shibuya, { U, TT, normals, floors, guards, halls, stations, boards, boardMat, plat: PLAT_Y }); yield;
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
      const real = J.side && (jr(P[c]) ? 'west' : tube(P[c]) ? 'ginza' : null);
      const info = (J.o1 && (T !== hit.T || real === 'ginza') && lineOfTrack(t, P, T.sub)) || info0;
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
      if (real) { // (Shibuya's own stations, on their real plans: jr/plan.js)
        if (jrHere && jrHere.of !== real) continue;
        jrHere ||= jrStation(real, zone, gnd, { tile, plat, edge: platEdge, canopy, frame, lampG, seat }, { floors, benches });
        const p = sub[sub.length >> 1], B = jrHere.boards(p.x, p.z), py = sy.map((v) => v + PLAT_Y), a = J.side * 1.55, b = J.side * J.o1, colour = info?.colour || null;
        const mine = B.list.map((q) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.7), boardMat(st.name, st.en, colour)); m.position.set(...q.at); m.rotation.y = q.turn; boards.push(m); return m; });
        whole.push({ T, P: sub, N: sn, y: py, lo: Math.min(a, b), hi: Math.max(a, b), shut: false, o1: b, own: J.place, isle: true, st, colour });
        stations.push({ x: B.stand[0], z: B.stand[2], lx: st.x, lz: st.z, y: B.stand[1], name: st.name, en: st.en, underground, T, s: p.s, info, boards: mine });
        continue;
      }
      if (underground) {
        // the track beside it, as far along as it keeps by it: an island between the two, or a platform on either side of them
        const m0 = sub[sub.length >> 1], beside = list.filter((o) => o !== T && near(m0.x, m0.z, [o], 32)).sort((a, b) => near(m0.x, m0.z, [a], 32).d - near(m0.x, m0.z, [b], 32).d);
        const gapAt = (X, k) => { const q = sub[k], n = sn[k]; let b = null; for (let v = 0; v + 1 < X.P.length; v++) { const a = X.P[v], e = X.P[v + 1], dx = e.x - a.x, dz = e.z - a.z, f = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.z - a.z) * dz) / (dx * dx + dz * dz || 1))), ox = a.x + dx * f - q.x, oz = a.z + dz * f - q.z, d = Math.hypot(ox, oz); if (!b || d < b.d) b = { d, o: ox * n[0] + oz * n[1], dy: X.y[v] + (X.y[v + 1] - X.y[v]) * f - sy[k] }; } return b; };
        let a = 0, b = sub.length - 1, side = Math.sign((st.x - m0.x) * sn[sub.length >> 1][0] + (st.z - m0.z) * sn[sub.length >> 1][1]) || 1;
        // (as many as run side by side: the express tracks of a New York station stand in the same hall)
        const with_ = [], k0 = sub.length >> 1;
        for (const X of beside) {
          const G = sub.map((_, k) => gapAt(X, k)), c = G[k0], at0 = [0, ...with_.map((w) => w.G[k0].o)].map((o) => Math.abs(o - c.o));
          if (Math.min(...at0) < 2.8 || Math.min(...at0) > 14) continue;
          const ok = (g) => Math.sign(g.o) === Math.sign(c.o) && Math.abs(g.o) > g.d * 0.9 && Math.abs(g.dy) < 1.2 && Math.abs(g.d - c.d) < 2.5;
          if (!ok(c)) continue;
          let u = k0, v = k0; while (u > a && ok(G[u - 1])) u--; while (v < b && ok(G[v + 1])) v++;
          if (sub[v].s - sub[u].s > 55) { a = u; b = v; with_.push({ X, G }); }
        }
        if (with_.length) side = Math.sign(with_[0].G[k0].o);
        const lanes = with_.length ? [sub.slice(a, b + 1).map(() => 0), ...with_.map((w) => w.G.slice(a, b + 1).map((g) => Math.sign(g.o) * side * g.d))] : null, own = [T, ...with_.map((w) => w.X)];
        const HP = sub.slice(a, b + 1), HN = sn.slice(a, b + 1), HY = sy.slice(a, b + 1), c0 = HP[HP.length >> 1];
        // (a station the map has twice over, once for each of its lines: one hall)
        if (own.some((q) => q.hallsAt?.some(([x, z]) => Math.hypot(x - c0.x, z - c0.z) < 90))) continue;
        for (const q of own) (q.hallsAt ||= []).push([c0.x, c0.z]);
        const colour = info?.colour || (jpn ? null : abroad(t, T)?.colour) || null, H = U.hall({ P: HP, N: HN, y: HY, side, lanes, band: colour, name: st.name, en: st.en, floors, guards, line: this.lineSign(t, T, info, style) }), k = HP.length >> 1, q = HP[k], n = HN[k], pad = H.hwH + Math.abs(H.mo) + 2;
        halls.push({ own, over: H.over, sub: HP, sn: HN, sy: HY, mo: H.mo, hwH: H.hwH, top: H.top, len: HP[HP.length - 1].s - HP[0].s, cuts: [], bb: [Math.min(...HP.map((p) => p.x)) - pad, Math.max(...HP.map((p) => p.x)) + pad, Math.min(...HP.map((p) => p.z)) - pad, Math.max(...HP.map((p) => p.z)) + pad] });
        const myBoards = [];
        for (const o of H.boards) for (const f of [0.12, 0.5, 0.88]) { const i = Math.round((HP.length - 1) * f), p = HP[i], v = HN[i], m = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.7), boardMat(st.name, st.en, colour)); m.position.set(p.x + v[0] * o, HY[i] + PLAT_Y + 2.75, p.z + v[1] * o); m.rotation.y = Math.atan2(v[0], v[1]) + Math.PI / 2; m.renderOrder = 7; boards.push(m); myBoards.push(m); }
        stations.push({ x: q.x + n[0] * H.boards[0], z: q.z + n[1] * H.boards[0], lx: st.x, lz: st.z, y: HY[k] + PLAT_Y, name: st.name, en: st.en, underground, T, s: q.s, info, boards: myBoards });
        continue;
      }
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
      if (paras.length) o1 = side * wallAcross(paras, sub, sn, sy, side, Math.abs(o1), gnd);
      const lo = Math.min(o0, o1), hi = Math.max(o0, o1);
      const py = sy.map((v) => v + PLAT_Y);
      const none0 = noStair.length, plan = other ? null : yield* stairFor(J, st.en || st.name, sub, sn, py, side, o0, o1);
      if (!plan) { // (a platform down in a cutting: up over its wall to the street)
        const D = cutStair({ P: sub, N: sn, y: py, side, o0, o1, S, gnd, inCut: (x, z) => lines.some((L) => L.own && L.riseY && nearCut(L, x, z)), solid, road: (x, z) => lines.some((L) => CAR.has(L.cls) && nearLine(L, x, z, (L.hw || 3) + 1)), rail: (x, z) => railAt(lines, x, z, gnd), square: (x, z) => (t.data.rd.areas || []).some((R) => inRing(x, z, R)) });
        if (py[sub.length >> 1] < gnd(sub[sub.length >> 1].x, sub[sub.length >> 1].z) - 0.9) (t.cutStairs ||= []).push([st.name, !!D]);
        if (D) { drawStair({ rails: guards, stone: stairG, glass: glassG, frame, ribbon, wall, wallTo, gnd, obs: { clear: () => false } }, D); for (const p of D.pieces) floors.push({ P: p.P, N: p.N, y: p.y, hw: p.hw, stair: true }); }
      }
      const hole = plan?.hole;
      if (hole) { // (the platform round the opening its stair goes down by, and the balustrade round that)
        const L = sub[sub.length - 1].s - sub[0].s, inner = o1 - side * 1.6;
        for (const [a, b, p, q] of [[0, hole[0], lo, hi], [hole[0], hole[1], Math.min(o0, inner), Math.max(o0, inner)], [hole[1], L, lo, hi]]) {
          const Q = stretch(sub, sn, py, a, b);
          tiledFloor(tile, Q.P, Q.N, Q.y, p, q, (lo + hi) / 2);
          floors.push({ P: Q.P, N: Q.N, y: Q.y, lo: p, hi: q, plat: true, under: false, part: true });
        }
        const Q = stretch(sub, sn, py, hole[0], hole[1]), up = Q.y.map((v) => v + 1.05), far = plan.dir > 0 ? Q.P.length - 1 : 0, e = Q.P[far], n = Q.N[far], c = o1 - side * 0.8;
        for (const o of [inner, o1 - side * 0.02]) { railing(guards, Q.P, Q.N, Q.y, o); wallTo(glassG, Q.P, Q.N, Q.y, up, o, 1); ribbon(frame, Q.P, Q.N, up, o - 0.03, o + 0.03, 0, 4); for (let i = 0; i < Q.P.length; i++) frame.box(Q.P[i].x + Q.N[i][0] * o, Q.y[i], Q.P[i].z + Q.N[i][1] * o, 0.05, 1.05, 0.05); }
        guards.push([e.x + n[0] * inner, e.z + n[1] * inner, Q.y[far], e.x + n[0] * o1, e.z + n[1] * o1, Q.y[far]]);
        frame.box(e.x + n[0] * c, Q.y[far] + 1, e.z + n[1] * c, 0.06, 0.06, 1.6, Math.atan2(n[0], n[1]));
        frame.box(e.x + n[0] * c, Q.y[far] + 0.5, e.z + n[1] * c, 0.04, 0.04, 1.6, Math.atan2(n[0], n[1]));
      } else tiledFloor(tile, sub, sn, py, lo, hi, (lo + hi) / 2);
      wall(plat, sub, sn, py, side > 0 ? lo : hi, -PLAT_Y, 0, side > 0 ? -1 : 1);
      if (other || J.side) wall(plat, sub, sn, py, side > 0 ? hi : lo, -PLAT_Y, 0, side > 0 ? 1 : -1);
      // (Shibuya: the islands between its tracks are far wider than two platforms' edges: floored across to the middle,
      // where the other side's meets it)
      if (J.side && tube(sub[sub.length >> 1])) {
        const beside = tracks.filter((X) => !X.tunnel && X !== T && near(sub[sub.length >> 1].x, sub[sub.length >> 1].z, [X], 60));
        const far = sub.map((q, i) => { const r = roomBeside(T, N, i0 + i, side, beside); return r < 26 ? side * (r / 2 + 0.06) : o1; });
        for (let i = 0; i + 1 < sub.length; i++) {
          const wide = Math.max(Math.abs(far[i]), Math.abs(far[i + 1]));
          if (wide < Math.abs(o1) + 0.1) continue;
          const at = (k, o, dy) => [sub[k].x + sn[k][0] * o, py[k] + dy, sub[k].z + sn[k][1] * o], a = side * Math.max(Math.abs(o1), Math.abs(far[i])), b = side * Math.max(Math.abs(o1), Math.abs(far[i + 1])), q = [at(i, o1, 0), at(i + 1, o1, 0), at(i + 1, b, 0), at(i, a, 0)], c0 = (o0 + o1) / 2, uv = [o1 - c0, sub[i].s, o1 - c0, sub[i + 1].s, b - c0, sub[i + 1].s, a - c0, sub[i].s];
          tile.quad(...(side > 0 ? q : [q[3], q[2], q[1], q[0]]), [0, 1, 0], side > 0 ? uv : [6, 7, 4, 5, 2, 3, 0, 1].map((k) => uv[k]));
          plat.quad(at(i, a, -PLAT_Y), at(i + 1, b, -PLAT_Y), at(i + 1, b, 0), at(i, a, 0), [sn[i][0] * side, 0, sn[i][1] * side]);
          floors.push({ P: [sub[i], sub[i + 1]], N: [sn[i], sn[i + 1]], y: [py[i], py[i + 1]], lo: Math.min(o1, side * wide), hi: Math.max(o1, side * wide), plat: true, under: false, part: true });
        }
      }
      // the yellow tactile strip 0.8 m in from each edge
      ribbon(platEdge, sub, sn, py, o0 + side * 0.75, o0 + side * 1.05, 0.01, 0.3);
      if (other) ribbon(platEdge, sub, sn, py, o1 - side * 1.05, o1 - side * 0.75, 0.01, 0.3);
      const mid = (sub.length / 2) | 0, mq = sub[mid], mn = sn[mid], mo = (o0 + o1) / 2;
      const cx = mq.x + mn[0] * mo, cz = mq.z + mn[1] * mo, ang = Math.atan2(mn[0], mn[1]);
      const roof = canopyOver({ steel: frame, roof: canopy, light: lampG, seat }, sub, sn, py, lo, hi, hole);
      benches.push(...roof.seats);
      // name boards along it
      const colour = info?.colour || null;
      const myBoards = [];
      for (const f of [0.2, 0.5, 0.8]) { // hung from the roof, midway between two columns
        const L = roof.mids; if (!L.length) break; const at = L[Math.min(L.length - 1, Math.floor(L.length * f))], a = roof.turn(at), [bx, by, bz] = roof.at(at, 0, 2.62);
        if (myBoards.some((o) => Math.hypot(o.position.x - bx, o.position.z - bz) < 1)) continue;
        for (const [d, h, w, tall] of [[0, -0.41, 2.9, 0.05], [0, 0.36, 2.9, 0.05], [-1.42, -0.41, 0.05, 0.82], [1.42, -0.41, 0.05, 0.82], [-1.1, 0.36, 0.04, 0.5], [1.1, 0.36, 0.04, 0.5]]) { const p = roof.at(at + d, 0, 2.62 + h); frame.box(p[0], p[1], p[2], w, tall, 0.1, a); }
        const m = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.7), boardMat(st.name, st.en, colour));
        m.position.set(bx, by, bz); m.rotation.y = a;
        boards.push(m); myBoards.push(m);
      }
      if (!hole) floors.push({ P: sub, N: sn, y: py, lo, hi, plat: true, under: false });
      whole.push({ T, P: sub, N: sn, y: py, lo, hi, shut: noStair.length > none0, o1, own: J.place, isle: !!J.side, st, colour });
      if (plan) myBoards.push(footSign(plan, st, colour));
      stations.push({ x: cx, z: cz, lx: st.x, lz: st.z, y: py[mid], name: st.name, en: st.en, underground, T, s: mq.s, info, boards: myBoards });
      }
    }
    // (a platform with no stair of its own: over the tracks from its end to one that has)
    yield;
    const join = joinPlatforms(whole, normals, PLAT_Y, S);
    // (and where not one of them has: from the end of the platform down between the tracks, through the viaduct's deck)
    const openings = [];
    for (const X of join.left.filter((X) => X.isle && obs)) {
      const m = X.P.length >> 1; if (shared(X.P[m].x + X.N[m][0] * X.o1, X.P[m].z + X.N[m][1] * X.o1, X.y[m])) continue;
      const on = (x, z, y) => floors.some((f) => f.plat && f.P.some((_, i) => { const h = i + 1 < f.P.length ? onSeg(f, i, x, z) : null; return h != null && Math.abs(h - y) < 1; }));
      const plan = yield* planStair({ own: X.own, isle: true, on, P: X.P, N: X.N, y: X.y, o1: X.o1, S, obs, gnd, wet, solid }); if (!plan) continue;
      add(plan, X.st.en || X.st.name, X.P, X.N, X.y, X.o1); footSign(plan, X.st, X.colour); openings.push(openingOf(plan.pieces[0], PLAT_Y));
    }
    if (openings.length) join.left = join.left.filter((X) => { const m = X.P.length >> 1; return !shared(X.P[m].x + X.N[m][0] * X.o1, X.P[m].z + X.N[m][1] * X.o1, X.y[m]); });
    if (!sameOpenings(t.openings, openings)) { t.openings = openings; t.hz = -1; } // (the tile once more, its deck open there: deckOpening.js)
    for (const C of join.crossings) { drawCrossing({ stone: stairG, edge: platEdge, ribbon, wall }, C); for (const p of C.pieces) floors.push({ P: p.P, N: p.N, y: p.y, hw: p.hw, stair: true }); }
    // ---- the tunnel tubes: a box seen from inside (floor, walls, roof), lights along one wall; none in a station hall.
    // Tracks side by side underground (a double track is two ways ~4 m apart) share one box: no wall on the side
    // toward the other, the floor and roof running to the midline between them (else each one's wall would cut
    // through the train on the other)
    const curved = style === 'ring' || style === 'vault';
    const tun = new Geo(), tunSteel = new Geo(), tunLight = new Geo(), tunWalk = new Geo(), tunSteelwork = new Geo(), tunPipe = new Geo(), tunMark = new Geo(), tunBed = new Geo();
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
        if (along >= (H.open?.includes(0) ? -30 : 0) && along <= H.len + (H.open?.some(Boolean) ? 30 : 0) && /* (open to the next tile: it goes on there, and no tube in it) */ Math.abs(o - H.mo) < H.hwH + 0.5 && Math.abs(y - H.sy[k]) < 3) return H;
      }
      return shibuya?.hallOver(x, z, y) || null;
    };
    // does track T run through a hall it doesn't belong to at (x, z, y): across its platforms, or through its walls and ceiling?
    // (the map has some lines crossing a station at its own level: nothing of theirs is drawn in there)
    const strays = (T, x, z, y) => halls.some((H) => {
      if (H.own.includes(T) || x < H.bb[0] || x > H.bb[1] || z < H.bb[2] || z > H.bb[3]) return false;
      for (let k = 0; k + 1 < H.sub.length; k++) {
        const a = H.sub[k], b = H.sub[k + 1], dx = b.x - a.x, dz = b.z - a.z, f = ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1); if (f < 0 || f > 1) continue;
        const o = (x - a.x - dx * f) * H.sn[k][0] + (z - a.z - dz * f) * H.sn[k][1], dy = y - H.sy[k] - (H.sy[k + 1] - H.sy[k]) * f;
        if (Math.abs(o - H.mo) < H.hwH + 1.5 && dy > -TUN_H && dy < H.top + 0.4) return Math.abs(dy) > 1.2 || H.over(a.s - H.sub[0].s + (b.s - a.s) * f, o);
      }
      return false;
    });
    for (const T of TT) { yield;
      const N = normals(T.P), gone = T.P.map((q, i) => strays(T, q.x, q.z, T.y[i]));
      for (let i = 0; i < T.P.length; i++) { // (the stretches that are drawn)
        if (gone[i]) continue; let j = i; while (j + 1 < T.P.length && !gone[j + 1]) j++;
        for (let a = i; a < j;) { // (its bed and rails, less where they lie across the way of a train lower down)
          let b = a + 1; const over = crossed(T, a); while (b < j && crossed(T, b) === over) b++;
          const p = T.P.slice(a, b + 1), n = N.slice(a, b + 1), y = T.y.slice(a, b + 1); if (over) tunBed.cut = tunSteel.cut = (u, v, w) => way(u, v, w, 0.5, 1.45, null, 3.75);
          ribbon(tunBed, p, n, y, -1.3, 1.3, -0.35, 1.2); rails(tunSteel, p, n, y, T.gauge, 0);
          tunBed.cut = tunSteel.cut = null; a = b;
        }
        i = j;
      }
      // (where another line, or this one on its way back, comes through at its height all the same, as at a switch, its way is left open: a train's width and height)
      const through = T.P.map(() => null), fitted = [tun, tunLight, tunWalk, tunSteelwork, tunPipe, tunMark];
      for (let i = 0; i + 1 < T.P.length; i++) {
        const p = T.P[i], q = T.P[i + 1], x0 = Math.min(p.x, q.x) - 8, x1 = Math.max(p.x, q.x) + 8, z0 = Math.min(p.z, q.z) - 8, z1 = Math.max(p.z, q.z) + 8, seen = new Set();
        for (let c = Math.floor(x0 / 16); c <= Math.floor(x1 / 16); c++) for (let d = Math.floor(z0 / 16); d <= Math.floor(z1 / 16); d++) for (const w of ways.get(c * 65536 + d) || []) {
          if (seen.has(w) || (w.T === T && Math.abs(w.T.P[w.k].s - p.s) < 30) || Math.abs(w.w[4] - T.y[i]) > TUN_H + 3 || w.x0 > x1 || w.x1 < x0 || w.z0 > z1 || w.z1 < z0) continue; seen.add(w); (through[i] ||= []).push(w.w);
        }
      }
      const letBy = (i) => { const W = i >= 0 && [...(through[i - 1] || []), ...(through[i] || [])], f = W && W.length ? (x, y, z) => W.some(([ax, az, dx, dz, y0, dy]) => { const l2 = dx * dx + dz * dz || 1e-6, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), h = y - y0 - dy * u; const p = T.P[i], q = T.P[i + 1] || p, ex = q.x - p.x, ez = q.z - p.z, own = T.y[i] + ((T.y[i + 1] ?? T.y[i]) - T.y[i]) * Math.max(-1, Math.min(2, ((x - p.x) * ex + (z - p.z) * ez) / (ex * ex + ez * ez || 1e-6))), gap = y0 + dy * u - own, over = gap > 4.2; /* (a tube right over this one: its floor is the ceiling here, and this one's roof does not stand in it) */ const top = gap < -4.1 && gap > -5.6 ? -gap - 0.5 : 4.4; /* (a tube right under it: this one keeps its floor) */ return h > (over ? -0.38 : -0.25) && h < top && Math.hypot(ax + dx * u - x, az + dz * u - z) < (over ? TUN_W : 1.95); }) : null; for (const G of fitted) G.cut = f; };
      // each point's half-width to either side, and whether that side opens onto a neighbour
      const leaf = (G, q, n) => { const [a, b, c] = q, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; if ((u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2] < 0) q = [q[3], q[2], q[1], q[0]]; G.quad(...q, n); };
      const wl = T.wl = T.P.map(() => TUN_W), wr = T.wr = T.P.map(() => TUN_W), ol = T.P.map(() => 0), or = T.P.map(() => 0);
      const bl = T.P.map(() => Infinity), br = T.P.map(() => Infinity); // (how far out a neighbour's tube at another height leaves it room: a wall between the two)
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
          if (!best || best.d > TUN_NEAR || best.d < 1) return; const off = Math.abs(best.y - T.y[i]); if (off > TUN_H + 0.4) return;
          const o = (best.cx - p.x) * N[i][0] + (best.cz - p.z) * N[i][1];
          if (Math.abs(o) < best.d * 0.8) return; // (ahead or behind, not beside: a junction)
          if (off > LEVEL && !(off < 2.5 && inHall(best.cx, best.cz, best.y))) { // (not one floor with it: each its own tube, and where they'd run into each other one wall between them)
            const w = Math.abs(o) / 2 - 0.05; if (w > 1.5 && w < TUN_W) { if (o > 0) bl[i] = Math.min(bl[i], w); else br[i] = Math.min(br[i], w); }
            return;
          }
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
      T.P.forEach((p, i) => { if (bl[i] < wl[i]) { wl[i] = bl[i]; ol[i] = hl[i] = 0; } if (br[i] < wr[i]) { wr[i] = br[i]; or[i] = hr[i] = 0; } });
      const lerpP = (i, f) => { const a = T.P[i], b = T.P[i + 1]; return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, s: a.s + (b.s - a.s) * f }; };
      const lerp = (A, i, f) => A[i] + (A[i + 1] - A[i]) * f;
      const inside = T.P.map((q, i) => inHall(q.x, q.z, T.y[i]));
      const at = (q, n, o, y) => [q.x + n[0] * o, y, q.z + n[1] * o];
      for (let i = 0; i + 1 < T.P.length; i++) {
        if (gone[i] || gone[i + 1]) continue;
        if ((i & 7) === 7) yield;
        letBy(i);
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
        // (at the end of a piece it runs on a little: the next piece's wall, a hair out of line, left a slit of daylight)
        const on = (p, q) => { const l = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1, x = ((q[0] - p[0]) / l) * 0.5, z = ((q[2] - p[2]) / l) * 0.5; return [i || f0 ? p : [p[0] - x, 0, p[2] - z], i + 2 < T.P.length || f1 < 1 ? q : [q[0] + x, 0, q[2] + z]]; };
        if (!(ol[i] && ol[i + 1])) { const [P0, P1] = on(at(a, na, wla, 0), at(b, nb, wlb, 0)); tun.quad([P0[0], ya + dn(hl), P0[2]], [P1[0], yb + dn(hl), P1[2]], [P1[0], yb + up(hl), P1[2]], [P0[0], ya + up(hl), P0[2]], [na[0], 0, na[1]]); }
        if (!(or[i] && or[i + 1])) { const [P0, P1] = on(at(a, na, -wra, 0), at(b, nb, -wrb, 0)); tun.quad([P1[0], yb + dn(hr), P1[2]], [P0[0], ya + dn(hr), P0[2]], [P0[0], ya + up(hr), P0[2]], [P1[0], yb + up(hr), P1[2]], [-na[0], 0, -na[1]]); }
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
        // London's round bore, Paris' vault: the lining curved in from each wall to the crown, over the train
        if (curved) for (const [sg, O, W, V, X] of [[1, ol, wl, wr, or], [-1, or, wr, wl, ol]]) {
          if (O[i] || O[i + 1]) continue;
          const span = (k) => (X[k] ? V[k] : 0), Pa = lining(style, W[i], span(i), CROWN), Pb = lining(style, W[i + 1], span(i + 1), CROWN), sheets = [[Pa, Pb]];
          if (style === 'ring' && !X[i] && !X[i + 1]) sheets.push([invert(W[i]), invert(W[i + 1])]);
          for (const [A2, B2] of sheets) for (let j = 1; j < A2.length; j++) {
            const f = (P, k) => (g) => P[k][g], a0 = f(A2, j - 1), a1 = f(A2, j), b0 = f(B2, j - 1), b1 = f(B2, j), cut = (u, v, g) => u + (v - u) * g;
            const q = [at(a, na, sg * cut(a0(0), b0(0), f0), ya + a0(1)), at(b, nb, sg * cut(a0(0), b0(0), f1), yb + b0(1)), at(b, nb, sg * cut(a1(0), b1(0), f1), yb + b1(1)), at(a, na, sg * cut(a1(0), b1(0), f0), ya + a1(1))], h = a0(1) - a1(1), o = a0(0) - a1(0), l = Math.hypot(h, o) || 1, up = A2 === Pa ? -1 : 1, m = [-na[0] * sg * (Math.abs(h) / l), up * (o / l), -na[1] * sg * (Math.abs(h) / l)];
            leaf(tun, q, m);
          }
        }
      }
      // WHAT A TUBE IS FITTED WITH: rings of concrete ribs, a ledge to walk along on the side with the lamps, cables on
      // their brackets and a water main along the walls, a yellow distance plate now and then
      const fine = !['mobile', 'low'].includes(this.view.app?.quality), lit = (i) => (!ol[i] && wl[i] > 2.2 ? 1 : !or[i] && wr[i] > 2.2 ? -1 : 0); // (no ledge where there is only just room for the train)
      for (let i = 0; i + 1 < T.P.length; i++) {
        if (gone[i] || gone[i + 1] || inside[i] || inside[i + 1]) continue;
        if ((i & 15) === 15) yield;
        letBy(i);
        const a = T.P[i], b = T.P[i + 1], na = N[i], nb = N[i + 1], ya = T.y[i], yb = T.y[i + 1];
        for (const sg of [1, -1]) {
          const O = sg > 0 ? ol : or, W = sg > 0 ? wl : wr; if (O[i] || O[i + 1]) continue; // (no wall there)
          // (a strip o out from the wall between two heights, and one lying flat)
          const face = (G, o, h0, h1) => leaf(G, [at(a, na, sg * (W[i] - o), ya + h0), at(b, nb, sg * (W[i + 1] - o), yb + h0), at(b, nb, sg * (W[i + 1] - o), yb + h1), at(a, na, sg * (W[i] - o), ya + h1)], [-na[0] * sg, 0, -na[1] * sg]);
          const flat = (G, o0, o1, h, up) => leaf(G, [at(a, na, sg * (W[i] - o0), ya + h), at(b, nb, sg * (W[i + 1] - o0), yb + h), at(b, nb, sg * (W[i + 1] - o1), yb + h), at(a, na, sg * (W[i] - o1), ya + h)], [0, up, 0]);
          const walk = lit(i) === sg;
          if (walk) { face(tunWalk, 0.62, -0.4, 0.7); flat(tunWalk, 0, 0.62, 0.7, 1); face(tunMark, 0.625, 0.6, 0.66); if (fine) { face(tunSteelwork, 0.05, 1.68, 1.73); flat(tunSteelwork, 0, 0.05, 1.73, 1); } }
          if (fine) for (const h of walk ? [2.5, 2.72, 2.94] : [1.9, 2.2, 2.5, 2.8]) { face(tunSteelwork, 0.16, h, h + 0.09); flat(tunSteelwork, 0.04, 0.16, h, -1); flat(tunSteelwork, 0.04, 0.16, h + 0.09, 1); }
          if (fine && !(curved && walk) && style !== 'ring') { const h = walk ? 4.35 : 0.5; face(tunPipe, 0.26, h, h + 0.2); flat(tunPipe, 0.02, 0.26, h, -1); flat(tunPipe, 0.02, 0.26, h + 0.2, 1); }
        }
      }
      if (style === 'ring' || style === 'steel') for (let i = 0; i + 1 < T.P.length; i++) { // the rings' flanges; the columns between two tracks
        if ((i & 63) === 63) yield; if (gone[i] || gone[i + 1] || inside[i] || inside[i + 1]) continue; letBy(i);
        const a = T.P[i], b = T.P[i + 1], l = b.s - a.s, k = Math.max(1, Math.round(l / (style === 'ring' ? (fine ? 2.4 : 7) : fine ? 3.05 : 6.1)));
        for (let j = 0; j < k; j++) {
          const f = (j + 0.5) / k, q = lerpP(i, f), y = lerp(T.y, i, f), n = [N[i][0] + (N[i + 1][0] - N[i][0]) * f, N[i][1] + (N[i + 1][1] - N[i][1]) * f], u = [n[1], -n[0]], turn = Math.atan2(n[0], n[1]) + Math.PI / 2;
          if (style === 'steel') { if (ol[i] && ol[i + 1]) { const w = lerp(wl, i, f); if (w > 1.78 && w < 2.6) for (const [c, d] of [[0.05, 0.26], [0.22, 0.05]]) tunSteelwork.box(q.x + n[0] * w, y - 0.4, q.z + n[1] * w, c, TUN_H + 0.4, d, turn); } continue; }
          if (ol[i] || or[i] || ol[i + 1] || or[i + 1]) continue;
          for (const sg of [1, -1]) { const P = lining(style, lerp(sg > 0 ? wl : wr, i, f), 0, CROWN); for (let m = 1; m < P.length; m++) { const c = 0.94, C = ([o, h]) => [o * c, 2.3 + (h - 2.3) * c], [o0, h0] = C(P[m - 1]), [o1, h1] = C(P[m]), p = (o, h, d) => [q.x + n[0] * sg * o + u[0] * d, y + h, q.z + n[1] * sg * o + u[1] * d]; leaf(tunWalk, [p(o0, h0, -0.07), p(o0, h0, 0.07), p(o1, h1, 0.07), p(o1, h1, -0.07)], [-n[0] * sg * o0, 2.3 - h0 - 0.01, -n[1] * sg * o0]); } }
        }
      }
      if (style !== 'ring') for (let i = 1, s = 0; i + 1 < T.P.length; i++) { // (a rib every 6 m or so)
        if (T.P[i].s - s < 5.5) continue; s = T.P[i].s;
        if (gone[i] || inside[i] || inside[i - 1] || inside[i + 1]) continue;
        letBy(i);
        const q = T.P[i], n = N[i], y = T.y[i], turn = Math.atan2(n[0], n[1]) + Math.PI / 2, L = wl[i], R = wr[i];
        for (const sg of [1, -1]) { if ((sg > 0 ? ol : or)[i]) continue; const w = (sg > 0 ? L : R) - 0.05, walk = lit(i) === sg; if (w < 1.8) continue; tunWalk.box(q.x + n[0] * sg * w, y + (walk ? 0.7 : -0.4), q.z + n[1] * sg * w, 0.34, TUN_H + (walk ? -0.7 : 0.4), 0.14, Math.atan2(n[0], n[1]));
          if (walk && Math.round(q.s / 6) % 8 === 0) tunMark.box(q.x + n[0] * sg * (w - 0.1), y + 1.95, q.z + n[1] * sg * (w - 0.1), 0.42, 0.3, 0.03, Math.atan2(n[0], n[1])); }
        const m = (L - R) / 2; if (!curved) (style === 'steel' ? tunSteelwork : tunWalk).box(q.x + n[0] * m, y + TUN_H - (style === 'steel' ? 0.3 : 0.16), q.z + n[1] * m, L + R, style === 'steel' ? 0.3 : 0.16, 0.34, turn);
      }
      // lights along a wall (the left one, else the right; none between three tracks)
      for (let i = 0; i < T.P.length; i += 2) {
        if (inside[i] || gone[i]) continue;
        letBy(i); const side = !ol[i] ? 1 : !or[i] ? -1 : 0, q = T.P[i], n = N[i];
        const o = curved ? 0.36 : 0.1, lh = curved ? 3.35 : 3.6; if (side) tunLight.box(q.x + n[0] * side * ((side > 0 ? wl[i] : wr[i]) - o), T.y[i] + lh, q.z + n[1] * side * ((side > 0 ? wl[i] : wr[i]) - o), 0.08, 0.1, 1.6, Math.atan2(n[0], n[1]) + Math.PI / 2);
      }
    }
    for (const G of [tun, tunLight, tunWalk, tunSteelwork, tunPipe, tunMark]) G.cut = null;
    // THE PORTAL: where the open ramp (railGrade.js MOUTH) goes in, a face of concrete from the tunnel's roof up over the
    // street, its two sides out to the ramp's walls, a coping along the top
    for (const [T, e] of portals) {
      const q = T.P[e], n = normals(T.P)[e], y = T.y[e], h = gnd(q.x, q.z) + 0.95, inn = T.P[e ? e - 1 : 1], l = Math.hypot(inn.x - q.x, inn.z - q.z) || 1, u = [(q.x - inn.x) / l, (q.z - inn.z) / l];
      if (h - y < TUN_H + 0.3 || h - y > TUN_H + 5 || !T.wl) continue; // (it comes out of a hillside, or into a hall)
      const turn = Math.atan2(n[0], n[1]) + Math.PI / 2, side = (sg) => portals.some(([X, i]) => { if (X === T) return false; const dx = X.P[i].x - q.x, dz = X.P[i].z - q.z, o = (dx * n[0] + dz * n[1]) * sg; return o > 0.5 && o < TUN_NEAR + 1 && Math.abs(dx * u[0] + dz * u[1]) < 6 && Math.abs(X.y[i] - y) < 2; });
      const L = T.wl[e], K = T.wr[e], wing = 1.1, a = L + (side(1) ? 0 : wing), b = K + (side(-1) ? 0 : wing), slab = (o0, o1, y0, y1, d, t) => { const m = (o0 + o1) / 2; tunWalk.box(q.x + n[0] * m + u[0] * d, y0, q.z + n[1] * m + u[1] * d, o1 - o0, y1 - y0, t, turn); };
      slab(-b, a, y + TUN_H, h, 0.2, 0.4); slab(-b, a, h, h + 0.12, 0.24, 0.62); slab(-b, a, y + TUN_H, y + TUN_H + 0.35, 0.3, 0.5);
      if (a > L) slab(L - 0.02, a, y - 0.5, y + TUN_H, 0.2, 0.4); if (b > K) slab(-b, -K + 0.02, y - 0.5, y + TUN_H, 0.2, 0.4);
      guards.push([q.x + n[0] * a, q.z + n[1] * a, h, q.x - n[0] * b, q.z - n[1] * b, h]);
    }
    // each hall's two ends: a wall across, open only where the tunnels come in (and over them, up to the tunnel's
    // roof, which stands a little higher than the hall's ceiling)
    for (const H of halls) { yield;
      for (const k of [0, H.sub.length - 1]) {
        if (H.open?.includes(k)) continue; // (it goes on in the next tile)
        const E = H.sub[k], n = H.sn[k], y0 = H.sy[k], t = [n[1], -n[0]];
        const gaps = [];
        for (const c of H.cuts) {
          // (the opening is just the tube's width there: a tube shared on one side is wider on that side only)
          const cx = (c.L[0] + c.R[0]) / 2, cz = (c.L[1] + c.R[1]) / 2;
          if (Math.hypot(cx - E.x, cz - E.z) > H.hwH + 6) continue;
          const oL = (c.L[0] - E.x) * n[0] + (c.L[1] - E.z) * n[1], oR = (c.R[0] - E.x) * n[0] + (c.R[1] - E.z) * n[1];
          gaps.push([Math.min(oL, oR), Math.max(oL, oR)]);
        }
        const door = H.doorway?.find((D) => D.k === k); if (door) gaps.push([...door.at, true]);
        gaps.sort((p, q) => p[0] - q[0]);
        const lo = H.mo - H.hwH, hi = H.mo + H.hwH, open = [];
        for (const [a, b] of gaps) { const A = Math.max(lo, a), B = Math.min(hi, b); if (B <= A) continue; if (door && a === door.at[0]) { open.push([A, B, 1.1 + 2.5]); continue; } if (open.length && A <= open[open.length - 1][1]) open[open.length - 1][1] = Math.max(open[open.length - 1][1], B); else open.push([A, B]); }
        const P = (u, h) => [E.x + n[0] * u, y0 + h, E.z + n[1] * u];
        const panel = (u0, u1, h0, h1) => { // (seen from both sides)
          (H.storey || U).panel([P(u0, h0), P(u1, h0), P(u1, h1), P(u0, h1)], t, y0);
        };
        let u = lo;
        for (const [a, b, h] of open) { if (a > u) panel(u, a, -0.5, TUN_H + 0.05); panel(a, b, h || H.top, TUN_H + 0.05); if (h) panel(a, b, -0.5, 1.1); u = b; }
        if (hi > u) panel(u, hi, -0.5, TUN_H + 0.05);
      }
    }
    for (const [G, m] of [[tun, MM.tunnel], [tunBed, MM.bed], [tunSteel, MM.rail], [tunLight, MM.light], [tunWalk, MM.concrete], [tunSteelwork, MM.steel], [tunPipe, MM.seat], [tunMark, MM.tactile]]) { const o = G.mesh(m); if (o) { if (G === tun) o.userData.railSolid = true; o.userData.down = true; g.add(o); } }
    // ---- the concourse over them all, and the ways in
    const cutLines = lines.filter((L) => L.own && L.riseY).map((L) => { const b = [Infinity, -Infinity, Infinity, -Infinity], p = L.pts; for (let i = 0; i < p.length; i += 2) { b[0] = Math.min(b[0], p[i] - 9); b[1] = Math.max(b[1], p[i] + 9); b[2] = Math.min(b[2], p[i + 1] - 9); b[3] = Math.max(b[3], p[i + 1] + 9); } return [L, b]; }), wetAt = new Map();
    const barred = (x, z) => { const i = Math.round(x / 2), j = Math.round(z / 2), k = i * 65536 + j; let v = wetAt.get(k); if (v === undefined) { x = i * 2; z = j * 2; wetAt.set(k, (v = !!water?.at(m0.position.x + x * cth + z * sth, m0.position.z - x * sth + z * cth, wat) || cutLines.some(([L, b]) => x > b[0] && x < b[1] && z > b[2] && z < b[3] && nearCut(L, x, z)))); } return v; };
    const ways0 = this.realExits(t, gates), stands = this.standing(t, gnd), atShop = (x, z) => { const v = this.trains.toScene(t, x, z, spot); return survey.beforeShop(v.x, v.z); };
    if (whole0) U.also = () => shibuya.floors(U, whole0.L, whole0.line, guards, whole0.more, whole0.deep);
    const wayIn = { frame, glass: glassG, stone: plat, blue: blueG, light: lampG, pale: canopy, bronze: bronzeG, clear: clearG };
    const under = yield* U.build({ walks: whole0 ? shibuya.walks(R?.walks || []) : R?.walks || [], gates: whole0 ? shibuya.gates(ways0) : ways0, road: onStreet, solid: (x, z) => atShop(x, z) || stands(x, z), barred, snug: inSurvey, street: wayIn, guards });
    if (whole0) { const L = whole0.L; shibuya.deep(L, surf); const at = { B2: L, ...whole0.more }; for (const [k, F] of Object.entries(at)) { const bars = shibuya.barriers().filter((B) => (B.at || 'B2') === k); F.keep = bars.flatMap((B) => B.P); yield* F.raise(shibuya.strips(k), [], wayIn, guards); for (const B of bars) F.barrier(B, guards); } for (const q of shibuya.lifts()) { L.kit.room([0, 0, 0, CEIL]); L.lift(q.x, L.field.y(q.x, q.z), q.z, q.t, [0.02, 0.12, 0.3], guards, q.no); } }
    for (const [x, z] of U.at || []) laid.push([x, z, gnd(x, z)]);
    for (const [G, m, sh] of [[stairG, MM.stair], [plat, MM.concrete, true], [platEdge, MM.tactile], [canopy, MM.canopy, true], [tile, (this.tileMat ||= tileMaterial(this.layer.U)), false], [lampG, MM.light], [seat, MM.seat], [glassG, MM.glass], [frame, MM.steel], [blueG, MM.blue, true], [bronzeG, MM.bronze], [clearG, MM.clear]]) { yield;
      const o = G.mesh(m, sh);
      if (!o) continue;
      if (G === plat) o.userData.railSolid = true; // (what a camera down there can't see through: the ride's outside view checks its sight of the train against these)
      o.userData.down = G === stairG; // (its squares are let go when they are all under the street: update)
      g.add(o);
    }
    for (const b of boards) g.add(b);
    for (const m of U.signs) g.add(m);
    // (each board and sign is a draw of its own, with its own texture: drawn only near you, see update)
    (this.small ||= []).push(...boards.map((o) => [o, g]), ...U.signs.map((o) => [o, g]));
    // the streets by the ways in: a crossing there, and the way each goes on to it (stationCross.js, stationPeople.js)
    const comeOut = [...waysIn({ under: U, floors }, surf), ...(jrHere?.doors || [])]; yield;
    const over = stationCrossings(t.data.rd.lines, comeOut.map((D) => (inSurvey(D.x, D.z) ? null : D)), S);
    if (over.zebras.length) { const B = new Bin(); paintCrossings(B, over.zebras, gnd, { left: leftHandTraffic(region.lat, region.lon), beacons: style === 'ring' }); const m = new THREE.Mesh(B.geometry(), this.layer.landmarks.paint); m.receiveShadow = true; m.name = 'station-crossings'; m.renderOrder = 2; g.add(m); }
    yield;
    if (deck) yield* this.overTracks(t, g, deck, { tracks, floors, guards, gnd });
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
      if (lean()) o.geometry.setAttribute('normal', packedNormals(o.geometry.attributes.normal.array));
      const bare = lean() && o.userData.railSolid;
      if (!o.userData.railSolid || bare) for (const k of ['normal', 'uv', 'aPaint']) o.geometry.attributes[k]?.onUpload(freeArray);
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
        if (bare) rayBare(m);
        g.add(m);
        (this.cells ||= []).push([m, g]);
      }
      if (squares.length > 1) joinCells(squares, o.userData.railSolid); // (one index for them all: drawn in one go)
    }
    for (const o of track) if (o.parent === g) { g.remove(o); o.geometry.dispose(); } // (the ones put together: not before their squares stand)
    t.rail = { jr: jrHere, ways: { doors: comeOut, ways: over.ways, zebras: over.zebras }, paras, tracks, floors, seats: benches, stations, grid, stairs: stairs.map((E) => E.plan), noStair, join, guards, halls: [...this.roadHalls(t, gnd), ...(yield* this.trackHalls(t, [...tracks, ...this.raisedRoads(t, gnd)])), ...this.hallsOf(tracks, whole), ...join.crossings.flatMap((C) => C.pieces.map((p) => openHall(p.P, p.N, p.y, -p.hw - 0.6, p.hw + 0.6))), ...stairs.flatMap((E) => E.plan.pieces.filter((p) => p.inside || p.P.some((q) => Math.min(q.x, q.z, S - q.x, S - q.z) < 40)).map((p) => openHall(p.P, p.N, p.y, -p.hw - 0.2, p.hw + 0.2)))] };
    yield* this.openHalls(t, g, U.field);
    if (under || halls.length) { yield* U.mesh(g, (this.cells ||= [])); t.rail.under = U; }
    t.rail.laid = laid; t.rail.surveyed = surveyed; g.userData.adrift = this.moved(t, laid);
    if (g.userData.adrift && this.layer.building?.t !== t) t.hz = -1;
    this.view.app?.sending?.unseen(g); // (its halls and tracks came after the tile was slimmed: osmLayer.js)
    this.ver++;
  }

  // the streets through the tile's buildings (osmWorker roadCuts), each open to a lorry's height, kerbs and all
  roadHalls(t, gnd) {
    // (edge: a front that only stood in a lane goes back as far as the kerb)
    const of = (list, more, o) => (list || []).map(([hw, ...p]) => { const P = dense(p, 6); return Object.assign(openHall(P, normals(P), P.map((q) => gnd(q.x, q.z) + 0.12), -hw - more, hw + more), { road: true }, o); });
    return [...of(t.data.rd?.cuts, 0.9), ...of(t.data.rd?.edge, 0.1, { edge: true })];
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
      // (its whole width, not only its middle: a building's corner in one lane is in the way too, and a front that stood
      // 0.8 m from the middle of a track cut off the wheels on that side. 1.5 m is a train's half width)
      const ks = road ? [-1, -0.5, 0.5, 1].map((k) => k * (w - 1.3)) : [-1.5, -0.75, 0.75, 1.5];
      const hit = Q.map((q, i) => blocked(q.x, q.z, q.y) || (() => { const a = Q[Math.max(0, i - 1)], b = Q[Math.min(Q.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l; return ks.some((k) => blocked(q.x + nx * k, q.z + nz * k, q.y)); })());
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
    const out = floors.map((f) => Object.assign(openHall(f.P, f.N, f.y, ...wide(f)), { plat: true })), n = out.length, PAST = 60;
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
  *openHalls(t, g, F) {
    const L = this.layer, S = t.S, b = t.data?.b, round = [];
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const n = (dx || dz) && L.tiles.get(`${t.x + dx}/${t.y + dz}`); if (n?.mesh) round.push([n, dx, dz]); }
    const within = (H) => H.b[0] < S && H.b[1] > 0 && H.b[2] < S && H.b[3] > 0;
    if (t.cutWait) {
      const halls = (t.halls = t.rail.halls.slice());
      t.cutWith = new Set();
      for (const [n, dx, dz] of round) if (n.rail) { t.cutWith.add(n.key); for (const H of n.rail.halls) { const m = moved(H, dx * S, dz * S); if (within(m)) halls.push(m); } }
      const MM = mats();
      // (nor down through the roof of a tunnel: the highest there is)
      const roofs = new Map(), C = 8, down = (t.rail.tracks || []).filter((T) => T.tunnel);
      for (const T of down) for (let i = 0; i + 1 < T.P.length; i++) { const p = T.P[i], q = T.P[i + 1], w = Math.max(T.wl?.[i] || 0, T.wr?.[i] || 0, TUN_W) + 0.4; for (let a = Math.floor((Math.min(p.x, q.x) - w) / C); a <= Math.floor((Math.max(p.x, q.x) + w) / C); a++) for (let c = Math.floor((Math.min(p.z, q.z) - w) / C); c <= Math.floor((Math.max(p.z, q.z) + w) / C); c++) { const k = a * 65536 + c, l = roofs.get(k), s = [p.x, p.z, q.x - p.x, q.z - p.z, T.y[i], T.y[i + 1] - T.y[i], w]; if (l) l.push(s); else roofs.set(k, [s]); } }
      const over = (x, z) => { let y = F && F.d(x, z) < 0.6 ? F.y(x, z) + CEIL : null; for (const [ax, az, dx, dz, y0, dy, w] of roofs.get(Math.floor(x / C) * 65536 + Math.floor(z / C)) || []) { const f = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1e-6))); if (Math.hypot(ax + dx * f - x, az + dz * f - z) < w) y = Math.max(y ?? -Infinity, y0 + dy * f + TUN_H + 0.1); } return y; };
      const some = (x0, x1, z0, z1) => { for (let a = Math.floor(x0 / C); a <= Math.floor(x1 / C); a++) for (let c = Math.floor(z0 / C); c <= Math.floor(z1 / C); c++) if (roofs.has(a * 65536 + c)) return true; return !!F; };
      if (b && (F || roofs.size)) yield* liftFeet(g, b, t.base, over, L.wallMat, some);
      const T = b && (yield* cutHalls(g, b, t.base, halls, { wall: L.wallMat, ceil: (this.ceilMat ||= hallCeilingMaterial()), side: (this.sideMat ||= sideWallMaterial(L.U)), trim: MM.concrete, joint: MM.joint }));
      // (the streets' tunnels lined and fitted out as Shibuya's are, in the signs of the country they are in)
      if (T?.walls.length) { yield; const G = new Passages(T, L.plateau.mats, this.view.app?.quality, place(t.data.region), true); yield* G.steps(T, L.plateau.mats); for (const o of [...G.group.children]) { gpuOnly(o.geometry); g.add(o); if (o.name !== 'passage-lining' && (o.userData.reach = true)) (this.small ||= []).push([o, g]); } }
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
            if (up && b?.gone?.has(I[i + 5])) continue;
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
      if (n.cutWait || n.railLater || !n.base || n.cutWith?.has(t.key)) continue;
      const own = t.rail.halls.map((H) => moved(H, -dx * S, -dz * S)).filter(within);
      if (own.length && reached(n.data?.b, n.base, own).size) { (n.cutWith ||= new Set()).add(t.key); L.again(n); }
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
    if (hint == null || this.blind) return null; // (blind: only the street itself is asked after: surf in buildNow)
    let best = null;
    for (const t of this.layer.tiles.values()) {
      if (!t.mesh || !t.rail || !t.box) continue;
      if (x < t.box[0] || x > t.box[1] || z < t.box[2] || z > t.box[3]) continue;
      const [lx, lz] = this.local(t, x, z);
      if (t.rail.under && !t.mesh.userData.adrift) { const up = t.rail.under.step(lx, lz, hint); if (up != null) return up; const y = t.rail.under.floor(lx, lz, hint); if (y != null && (best == null || Math.abs(y - hint) < Math.abs(best - hint))) best = y; }
      const L = t.rail.grid.get(Math.floor(lx / GC) * 65536 + Math.floor(lz / GC));
      if (!L) continue;
      for (let j = 0; j < L.length; j += 2) {
        const f = t.rail.floors[L[j]];
        if ((feet && f.road) || (f.ring && !f.at && !inRing(lx, lz, f.ring))) continue; // (ring: a paved square's own outline)
        const y = f.at ? f.at(lx, lz) : onSeg(f, L[j + 1], lx, lz);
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
  // a deck over the tracks, and past its street the portals over them and the railings by its gates (trackDeck.js)
  *overTracks(t, g, deck, { tracks, floors, guards, gnd }) {
    const D = deck.D, near = tracks.filter((T) => T.sub !== 'tram' && T.y.some((y, i) => { const q = T.P[i]; return Math.hypot(q.x - D.at[0], q.z - D.at[1]) < 160 && y > gnd(q.x, q.z) - 9; }));
    const rail = (x, z) => { let b = [1e9, 0]; for (const T of near) for (let i = 0; i + 1 < T.P.length; i++) { const p = T.P[i], q = T.P[i + 1], ex = q.x - p.x, ez = q.z - p.z, u = Math.max(0, Math.min(1, ((x - p.x) * ex + (z - p.z) * ez) / (ex * ex + ez * ez || 1))), d = Math.hypot(p.x + ex * u - x, p.z + ez * u - z); if (d < b[0]) b = [d, T.y[i] + (T.y[i + 1] - T.y[i]) * u]; } return b; };
    yield* deck.build({ rail, floors, guards });
    const B = deck.bin, open = near.filter((T) => !T.tunnel && T.P.some((q) => q.z > D.at[1] + 8 && Math.hypot(q.x - D.at[0], q.z - D.at[1]) < 30));
    // (all the tracks abreast of a point of the longest, that far out)
    const main = open.reduce((a, T) => (!a || T.P.at(-1).s > a.P.at(-1).s ? T : a), null);
    if (main) for (const far of D.portals) {
      const i = main.P.reduce((b, q, k) => (q.z > D.at[1] && Math.abs(Math.hypot(q.x - D.at[0], q.z - D.at[1]) - far) < Math.abs(b < 0 ? 1e9 : Math.hypot(main.P[b].x - D.at[0], main.P[b].z - D.at[1]) - far) ? k : b), -1); if (i < 1) continue;
      const p = main.P[i], q = main.P[i - 1], l = Math.hypot(p.x - q.x, p.z - q.z) || 1, n = [-(p.z - q.z) / l, (p.x - q.x) / l], O = [];
      for (const T of open) for (let k = 0; k + 1 < T.P.length; k++) { const a = T.P[k], b = T.P[k + 1], da = ((a.x - p.x) * n[1] - (a.z - p.z) * n[0]), db = ((b.x - p.x) * n[1] - (b.z - p.z) * n[0]); if ((da < 0) === (db < 0)) continue; const u = da / (da - db), o = (a.x + (b.x - a.x) * u - p.x) * n[0] + (a.z + (b.z - a.z) * u - p.z) * n[1]; if (Math.abs(o) < 30) O.push(o); }
      if (O.length) portal(B, [p.x, p.z], n, Math.min(...O) - 2.7, Math.max(...O) + 2.7, main.y[i], gnd); yield;
    }
    for (const [ax, az, bx, bz] of D.rails || []) stripes(B, [ax, az], [bx, bz], gnd);
    const m = new THREE.Mesh(B.geometry(), this.layer.landmarks.plain); m.castShadow = m.receiveShadow = true; m.name = 'track-deck'; g.add(m); deck.bin = null; deck.g = g; (this.trackDecks ||= []).push(deck);
  }
  // the balustrades of the stations' stairs within r of (x, z), as thin walls for someone on foot
  railsNear(x, z, r, out) {
    for (const t of this.layer.tiles.values()) {
      if (!t.mesh || !t.rail?.guards.length || t.mesh.userData.adrift || !t.box || x < t.box[0] - r || x > t.box[1] + r || z < t.box[2] - r || z > t.box[3] + r) continue;
      const [lx, lz] = this.local(t, x, z);
      for (const G of t.rail.guards) {
        if (G.open) continue; const [ax, az, ay, bx, bz, by, top] = G; // (a platform's doors, standing open)
        if (Math.min(ax, bx) > lx + r || Math.max(ax, bx) < lx - r || Math.min(az, bz) > lz + r || Math.max(az, bz) < lz - r) continue; // (all of it, not where it begins: you walked through the far end of a long fence)
        const l = Math.hypot(bx - ax, bz - az) || 1, nx = (-(bz - az) / l) * 0.03, nz = ((bx - ax) / l) * 0.03, poly = new Float32Array(8), v = this.tmp;
        [[ax + nx, az + nz], [bx + nx, bz + nz], [bx - nx, bz - nz], [ax - nx, az - nz]].forEach(([u, w], i) => { this.trains.toScene(t, u, w, v); poly[i * 2] = v.x; poly[i * 2 + 1] = v.z; });
        out.push({ kind: 'rail', rail: G.holds, roof: () => null, poly, min: new THREE.Vector3(Math.min(poly[0], poly[2], poly[4], poly[6]), Math.min(ay, by), Math.min(poly[1], poly[3], poly[5], poly[7])), max: new THREE.Vector3(Math.max(poly[0], poly[2], poly[4], poly[6]), top ?? Math.max(ay, by) + 1.05, Math.max(poly[1], poly[3], poly[5], poly[7])), t });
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
  // how high the tiles round t that are built have its tracks TN (tunnels: their height; in the open: how far over what they are laid on), where they have them too: Map track -> [height or null]
  * heightsRound(t, m0, TN) {
    const T = this.layer.tiles, S = t.S, COLS = Math.round(360 / (lonOfCol(1) - lonOfCol(0))), want = new Map(), c = Math.cos(m0.rotation.y), s = Math.sin(m0.rotation.y);
    for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) {
      const u = (dx || dy) && T.get(`${(t.x + dx + COLS) % COLS}/${t.y + dy}`); if (!u?.mesh || !u.rail) continue;
      const deep = !!TN[0]?.tunnel, O = u.rail.tracks.filter((X) => !!X.tunnel === deep && X.g).map((X) => (deep ? X : { ...X, y: X.bank })), up = deep ? u.mesh.position.y - m0.position.y : 0; if (!O.length) continue;
      for (const X of TN) {
        yield; const W = want.get(X) || X.P.map(() => null), mine = O.filter((Y) => Y.sub === X.sub && Y.layer === (deep ? X.layer : X.L.bridge ? 1 : 0)); if (!mine.length) continue;
        const Q = X.P.map((p, i) => {
          if (W[i] != null || (dx < 0 && p.x > S * 0.1) || (dx > 0 && p.x < S * 0.9) || (dy < 0 && p.z > S * 0.1) || (dy > 0 && p.z < S * 0.9)) return null;
          const q = X.P[i + 1] || p, o = X.P[i + 1] ? p : X.P[i - 1], l = Math.hypot(q.x - o.x, q.z - o.z) || 1, at = (x, z) => this.local(u, m0.position.x + x * c + z * s, m0.position.z - x * s + z * c), [x, z] = at(p.x, p.z), [x1, z1] = at(p.x + (q.x - o.x) / l, p.z + (q.z - o.z) / l);
          return [x, z, x1 - x, z1 - z];
        });
        // (not where the ground has changed since that one was laid: it is built anew, and by this one then)
        if (Q.some(Boolean)) followOver(Q, mine).forEach((b, i) => { if (b && Math.abs(b.g - this.layer.ground(u.x, u.y, Q[i][0] / u.S, Q[i][1] / u.S)) < 0.8) W[i] = b.y + up; });
        if (W.some((h) => h != null)) want.set(X, W);
      }
    }
    return want;
  }
  // a passage that comes up to its tile's edge where the next tile has none to go on with is walled off there, once both
  // are built, and again when either is built anew (a few sides a call)
  shutEdges() {
    const T = this.layer.tiles, end = performance.now() + 2, COLS = Math.round(360 / (lonOfCol(1) - lonOfCol(0))); // (COLS: how many tiles there are round the world)
    for (const t of T.values()) {
      const U = t.mesh && t.rail?.under; if (!U) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const u = T.get(`${(t.x + dx + COLS) % COLS}/${t.y + dy}`), k = `${dx},${dy}`, was = (U.shuts ||= {})[k];
        if (!u?.mesh || !u.rail || was?.by === u.rail) continue;
        for (const m of was?.M || []) { m.removeFromParent(); m.geometry.dispose(); }
        if (was?.M.length) only(this.cells, ([m]) => !was.M.includes(m));
        const M = U.shut(u.rail.under, dx !== 0, dx + dy > 0); U.shuts[k] = { by: u.rail, M };
        for (const m of M) { t.mesh.add(m); this.cells.push([m, t.mesh]); }
        if (performance.now() > end) return;
      }
    }
  }
  // the same for a stair planned by the map's streets before the survey was in, that stands in one of the survey's
  strayed(t) {
    const P = this.layer.plateau, v = this.tmp;
    // (nor was it known then where the real entrances stand, nor what shops there are)
    const Z = P.zones.find((q) => q.Z.id === 'shibuya' && q.state === 'ready' && q.off != null), g = Z?.group.position;
    if (g && t.rail.under?.exits.some((X) => { this.trains.toScene(t, ...X.m, v); return P.insideSurvey(v.x, v.z) && (P.beforeShop(v.x, v.z) || numberAt(v.x - g.x, v.z - g.z, 14)); })) return true;
    return !!t.rail.under?.exits.some((X) => [0, OPEN / 2, OPEN].some((s) => [-X.hw, 0, X.hw].some((a) => { this.trains.toScene(t, X.m[0] + X.u[0] * s - X.u[1] * a, X.m[1] + X.u[1] * s + X.u[0] * a, v); return P.roadAt(v.x, v.z); })));
  }
  settled() {
    for (const t of this.layer.tiles.values()) {
      const R = t.mesh && t.rail; if (!R?.laid?.length) continue;
      const off = this.moved(t, R.laid) || (!R.surveyed && this.strayed(t));
      if (off === !!t.mesh.userData.adrift) continue;
      t.mesh.userData.adrift = off;
      if (off && t.edge < 400 && this.layer.building?.t !== t) t.hz = -1;
    }
  }
  // the entrances the map has in tile t, with what is known of the real ones: their numbers, and where the surveyed ones stand (under/realExits.js)
  realExits(t, gates) {
    const Z = this.layer.plateau.zones.find((q) => q.Z.id === 'shibuya' && q.state === 'ready' && q.off != null); if (!Z) return gates;
    const g = Z.group.position, a = t.mesh?.rotation.y || 0, c = Math.cos(a), s = Math.sin(a), v = new THREE.Vector3(), out = gates.map((q) => { this.trains.toScene(t, q.x, q.z, v); const no = numberAt(v.x - g.x, v.z - g.z); return no ? { ...q, no } : q; });
    for (const X of surveyed) {
      const [x, z] = this.local(t, X.m[0] + g.x, X.m[1] + g.z); if (x < 0 || z < 0 || x > t.S || z > t.S) continue;
      const i = out.findIndex((q) => q.no === X.no), q = i < 0 ? { kind: 'entrance', name: '', en: '' } : out.splice(i, 1)[0];
      out.push({ ...q, no: X.no, x, z, fixed: { m: [x, z], slide: X.slide, hw: X.hw, roof: X.roof, u: [X.u[0] * c - X.u[1] * s, X.u[0] * s + X.u[1] * c] } });
    }
    return out;
  }
  // Shibuya's real station, if tile t has some of it and the square stands: what of it is laid here (under/shibuyaLay.js), or null
  shibuya(t) {
    const Z = this.layer.plateau.zones.find((q) => q.Z.id === 'shibuya' && q.state === 'ready' && q.off != null); if (!Z) return null;
    const v = new THREE.Vector3(), L = new ShibuyaLay({ zone: Z, local: (x, z) => this.local(t, x, z), scene: (x, z) => this.trains.toScene(t, x, z, v), S: t.S }); return L.here ? L : null;
  }
  // the hall of its deep platform, under the storey of the long passage: { L: that storey, line: whose trains run there }
  shibuyaPlatform(t, lay, { U, TT, normals, floors, guards, halls, stations, boards, boardMat, plat }) {
    const H = lay.platform(TT, normals); if (!H) return null;
    const L = lay.storey(U), more = lay.deeper(U), { own, P, N, y, side, lanes } = H, info = lineOfTrack(t, P, own[0].sub), colour = lay.lines[1].colour, name = '渋谷', en = 'Shibuya';
    const h = L.hall({ P, N, y, side, lanes, band: colour, name, en, floors, guards, line: () => lay.lines, rises: H.rises, doors: H.doors, rails: H.rails, sides: H.sides, open: H.open, downs: more ? lay.downs(P, more.B4) : [] }), k = P.length >> 1, pad = h.hwH + Math.abs(h.mo) + 2;
    for (const q of own) (q.hallsAt ||= []).push([P[k].x, P[k].z]);
    halls.push({ own, over: h.over, sub: P, sn: N, sy: y, mo: h.mo, hwH: h.hwH, top: h.top, len: P[P.length - 1].s - P[0].s, cuts: [], open: H.open, doorway: h.doorway, storey: L, bb: [Math.min(...P.map((p) => p.x)) - pad, Math.max(...P.map((p) => p.x)) + pad, Math.min(...P.map((p) => p.z)) - pad, Math.max(...P.map((p) => p.z)) + pad].map((v, i) => (H.open.length ? v + (i % 2 ? 30 : -30) : v)) });
    const mine = []; const at = (i) => { const o = (side * (lanes[0][i] + lanes[1][i])) / 2; return [P[i].x + N[i][0] * o, P[i].z + N[i][1] * o]; }, long = P[P.length - 1].s - P[0].s; for (const f of long > 90 ? [0.12, 0.4, 0.62, 0.88] : [0.3]) { const { i, x, z } = between(P, at, f), v = N[i], m = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.7), boardMat(name, en, colour)); m.position.set(x, y[i] + plat + 2.75, z); m.rotation.y = Math.atan2(v[0], v[1]) + Math.PI / 2; m.renderOrder = 7; boards.push(m); mine.push(m); }
    // (and which train goes from which side; none over a stair)
    for (const f of long > 90 ? [0.06, 0.34, 0.56, 0.8] : [0.62]) {
      const q = between(P, at, f); if (H.rises.some((r) => (q.s - r.s) * r.way > -3 && (q.s - r.s) * r.way < 13)) continue;
      const half = (no, head, rows, k) => ({ no, head, line: { colour: lay.lines[k].colour }, rows }), two = [half('2', '半蔵門線 押上 方面', [['各停', '押上', '13:03'], ['急行', '久喜', '13:07']], 0), half('1', '田園都市線 中央林間 方面', [['急行', '中央林間', '13:04'], ['各停', '長津田', '13:06']], 1)];
      this.trainBoard(L, q, two, N[q.i], side, y[q.i] + plat + 3.1, y[q.i] + h.top);
    }
    if (H.mid) { let i = 0, b = Infinity; P.forEach((p, j) => { const d = Math.abs(lay.of(p.x, p.z)[0] - 87); if (d < b) { b = d; i = j; } }); let T = own[0], s = 0, c = Infinity; for (const O of own) for (const p of O.P) { const d = Math.hypot(p.x - P[i].x, p.z - P[i].z); if (d < c) { c = d; T = O; s = p.s; } } const x = P[i].x + N[i][0] * h.boards[0], z = P[i].z + N[i][1] * h.boards[0]; stations.push({ x, z, lx: x, lz: z, y: y[i] + plat, name, en, underground: true, T, s, info, boards: mine }); }
    const deep = more && this.shibuyaIslands(t, lay, more.B4, { TT, normals, floors, guards, halls, stations, boards, boardMat, plat });
    return { L, line: lay.lines, more: more || undefined, deep: deep || [] };
  }
  // a board for the next trains across an island of storey L, hung from top: at q (between(), deepLook.js), with both its tracks' halves on both its faces, each on
  // the side its track is for whoever reads it. v, side: which way the second track lies from the first
  trainBoard(L, { x, z, t }, two, v, side, Y, top) {
    const across = Math.sign((v[0] * -t[1] + v[1] * t[0]) * side) || 1; // (1 where the second track is on the right of whoever walks along it)
    for (const d of [1, -1]) { const w = across * d > 0 ? two : [two[1], two[0]], m = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.74), new THREE.MeshBasicMaterial()); m.visible = false; m.userData.face = () => ledFace(w, true); m.userData.far = 60; m.position.set(x - t[0] * d * 0.07, Y, z - t[1] * d * 0.07); m.rotation.y = Math.atan2(-t[0] * d, -t[1] * d); m.renderOrder = -7; m.name = 'way-sign'; L.signs.push(m); }
    L.board(x, Y, z, [-t[1], t[0]], 3.4, 0.74, top);
  }
  // and the hall of the Toyoko and Fukutoshin lines' two islands, under B4 (under/shibuyaEast.js): whose trains run there
  shibuyaIslands(t, lay, B4, { TT, normals, floors, guards, halls, stations, boards, boardMat, plat }) {
    const H = lay.islands(TT, normals); if (!H) return null;
    const { P, N, y, side, lanes, tracks } = H, own = tracks.flat(), lines = [LINES5.west, LINES5.east], name = '渋谷', en = 'Shibuya', mid = P.length >> 1;
    const h = B4.hall({ P, N, y, side, lanes, band: LINES5.east.colour, name, en, floors, guards, line: (i) => lines[i], rises: H.rises, doors: H.doors, rails: H.rails, voids: H.voids }), pad = h.hwH + Math.abs(h.mo) + 2;
    // (the map has the stop of either line somewhere else: no second hall there)
    const [mx, mz] = lay.to(243, 150); for (const q of own) (q.hallsAt ||= []).push([P[mid].x, P[mid].z], [mx, mz]);
    halls.push({ own, over: h.over, sub: P, sn: N, sy: y, mo: h.mo, hwH: h.hwH, top: h.top, len: P[P.length - 1].s - P[0].s, cuts: [], open: [], doorway: h.doorway, storey: B4, bb: [Math.min(...P.map((p) => p.x)) - pad, Math.max(...P.map((p) => p.x)) + pad, Math.min(...P.map((p) => p.z)) - pad, Math.max(...P.map((p) => p.z)) + pad] });
    // (the trains stop with their middles at the middle of the platform's doors: shibuyaEast.js)
    const stop = (e) => [0, 1].map((c) => [0, 1].reduce((s, k) => s + H.doors[e * 2 + k][19][c] + H.doors[e * 2 + k][20][c], 0) / 4);
    lines.forEach((L, e) => {
      const o = (i) => (side * (lanes[e * 2][i] + lanes[e * 2 + 1][i])) / 2, at = (i) => [P[i].x + N[i][0] * o(i), P[i].z + N[i][1] * o(i)], mine = [];
      const spot = (f) => between(P, at, f);
      for (const f of [0.1, 0.36, 0.64, 0.9]) { const { i, x, z } = spot(f), m = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.7), boardMat(name, en, L.colour)); m.position.set(x, y[i] + plat + 2.75, z); m.rotation.y = Math.atan2(N[i][0], N[i][1]) + Math.PI / 2; m.renderOrder = 7; boards.push(m); mine.push(m); }
      // (which train goes from which side, on a board over either end)
      const no = [['6', '5'], ['4', '3']][e], F = L.ref === 'F', rows = [[['各停', '和光市', '13:04'], ['急行', '川越市', '13:09']], [['各停', '池袋', '13:12'], ['急行', '小手指', '13:17']], [['特急', '元町・中華街', '13:05'], ['各停', '元町・中華街', '13:08']], [['急行', '元町・中華街', '13:13'], ['各停', '武蔵小杉', '13:16']]], half = (k) => ({ no: no[k], line: { colour: L.colour }, head: F ? '副都心線 池袋 方面' : '東横線 横浜 方面', rows: rows[e * 2 + k] });
      for (const f of [0.22, 0.61, 0.78]) { const q = spot(f); this.trainBoard(B4, q, [half(0), half(1)], N[q.i], side, y[q.i] + plat + 3.1, y[q.i] + h.top); }
      const [x, z] = stop(e), beside = (T) => { let b = null; for (let i = 1; i < T.length; i++) { const a = T[i - 1], q = T[i], ex = q.x - a.x, ez = q.z - a.z, f = Math.max(0, Math.min(1, ((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez || 1))), p = [a.x + ex * f, a.z + ez * f], d = Math.hypot(p[0] - x, p[1] - z); if (!b || d < b.d) b = { d, p }; } return b.p; }; let T = null, s = 0, c = Infinity; for (const O of tracks[e * 2]) for (const p of O.P) { const d = Math.hypot(p.x - x, p.z - z); if (d < c) { c = d; T = O; s = p.s; } }
      stations.push({ x, z, lx: x, lz: z, y: y[mid] + plat, name, en, underground: true, T, s, info: { name: L.name, en: L.en, colour: L.colour, ref: L.ref, kind: 'subway' }, rails: [0, 1].map((k) => beside(H.rails[e * 2 + k])), boards: mine });
    });
    return lines;
  }
  // does something stand at (x, z) of the tile: a building by the map's outline, or whatever you would walk into there (a
  // surveyed city's walls are not where the map has them). Street furniture doesn't count: it makes way (clearWays). A
  // surveyed wall does, however short its pieces, and to half a metre off it: thin as it is, it fell between the points asked. So does
  // a street tree's trunk (its bed and the seats don't)
  standing(t, gnd) {
    const mapped = this.footprints(t), seen = new Map(), out = [], v = new THREE.Vector3();
    return (x, z) => {
      if (mapped(x, z)) return true;
      const k = Math.round(x * 2) * 65536 + Math.round(z * 2); let q = seen.get(k); if (q !== undefined) return q;
      this.trains.toScene(t, x, z, v); const y = gnd(x, z); q = false;
      for (const b of this.layer.collidersNear(v.x, v.z, 1, out)) {
        const wall = b.plateau && b.poly && (b.rail || (b.green && b.max.y - b.min.y > 2.5)), m = wall ? 0.5 : 0;
        if (!wall && b.max.x - b.min.x < 4 && b.max.z - b.min.z < 4 || b.min.y > y + 3 || b.max.y < y + 0.5) continue;
        if (v.x < b.min.x - m || v.x > b.max.x + m || v.z < b.min.z - m || v.z > b.max.z + m) continue;
        if (!b.poly || inRing(v.x, v.z, b.poly) || (wall && nearRing(v.x, v.z, b.poly, m))) { q = true; break; }
      }
      seen.set(k, q); return q;
    };
  }
  // is (x, z) in one of the tile's buildings, from its footprints
  footprints(t) {
    const b = t.data.b, G = new Map(); if (!b?.fpOff) return () => false;
    for (let i = 0; i + 1 < b.fpOff.length; i++) { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (let k = b.fpOff[i]; k < b.fpOff[i + 1]; k += 2) { const x = b.fpXZ[k], z = b.fpXZ[k + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; } for (let u = Math.floor(x0 / 24); u <= Math.floor(x1 / 24); u++) for (let v = Math.floor(z0 / 24); v <= Math.floor(z1 / 24); v++) { const k = u * 65536 + v; let L = G.get(k); if (!L) G.set(k, (L = [])); L.push(i); } }
    return (x, z) => (G.get(Math.floor(x / 24) * 65536 + Math.floor(z / 24)) || []).some((i) => { let c = false; const a = b.fpOff[i], e = b.fpOff[i + 1]; for (let k = a, j = e - 2; k < e; j = k, k += 2) if ((b.fpXZ[k + 1] > z) !== (b.fpXZ[j + 1] > z) && x < ((b.fpXZ[j] - b.fpXZ[k]) * (z - b.fpXZ[k + 1])) / (b.fpXZ[j + 1] - b.fpXZ[k + 1]) + b.fpXZ[k]) c = !c; return c; });
  }
  // THE ENTRANCES AS THINGS IN THE WAY of the people in the street, who walked in through the glass and over the steps: each a
  // block like a building's (streetLife.js wallIn), the pavement before its first step free. Within r of scene (x, z)
  doors(x, z, r, out = []) {
    for (const t of this.layer.tiles.values()) {
      if (!t.mesh || !t.rail?.under || t.mesh.userData.adrift) continue; const p = t.mesh.position, v = this.tmp;
      for (const X of t.rail.under.exits) {
        let D = X.door;
        if (!D || D.px !== p.x || D.py !== p.y || D.pz !== p.z) {
          const w = X.hw + 0.3, poly = [], end = OPEN + 0.45 + (X.roof?.kind === 'swept' ? BOX : X.roof ? backOf(X.roof.len) - OPEN : 0);
          for (const [s, a] of [[-0.3, -w], [end, -w], [end, w], [-0.3, w]]) { this.trains.toScene(t, X.m[0] + X.u[0] * s - X.u[1] * a, X.m[1] + X.u[1] * s + X.u[0] * a, v); poly.push(v.x, v.z); }
          const xs = [0, 2, 4, 6].map((k) => poly[k]), zs = [1, 3, 5, 7].map((k) => poly[k]), y = p.y + X.y0;
          D = X.door = { kind: 'solid', door: true, px: p.x, py: p.y, pz: p.z, poly, min: new THREE.Vector3(Math.min(...xs), y - 0.8, Math.min(...zs)), max: new THREE.Vector3(Math.max(...xs), y + 2.9, Math.max(...zs)) };
        }
        if (D.max.x > x - r && D.min.x < x + r && D.max.z > z - r && D.min.z < z + r) out.push(D);
      }
    }
    return out;
  }
  // the lift you stand by (concourse.js: on a platform no stair gets up from), or null
  liftNear(P) {
    for (const t of this.layer.tiles.values()) for (const q of t.mesh && t.rail ? [...(t.rail.under?.lifts || []), ...(t.rail.jr?.lifts || [])] : []) { const [x, z] = this.local(t, P.x, P.z); if (Math.hypot(x - q.x, z - q.z) < 3.4 && Math.abs(P.y - q.y - t.mesh.position.y) < 1.5) return q.to ? { ...q, t } : q; }
    return null;
  }
  // where the lift q (liftNear) lets you out, in the scene
  liftTo(q) { const p = this.trains.toScene(q.t, q.to.x, q.to.z, new THREE.Vector3()) || this.tmp, r = q.t.mesh.rotation.y, [a, b] = q.to.out; return { x: p.x, y: q.to.y + q.t.mesh.position.y, z: p.z, out: [a * Math.cos(r) + b * Math.sin(r), b * Math.cos(r) - a * Math.sin(r)] }; }
  // is someone at (x, y, z) down in a station: in its passages, on its stairs or its platforms, or in the air over one of them? What
  // stands and drives up in the street is not in their way there
  inStation(x, y, z) {
    if (!this.under(x, z, () => true) || y > this.view.groundAtXZ(x, z) - 1.2) return false;
    for (const h of [y + 0.3, y - 1.2, y - 2.4]) if (this.floorAt(x, z, h, true) != null) return true;
    return false;
  }
  // is someone at (x, y, z) on the steps down from the street, or further in? (they are drawn before the lid: under/sunk.js)
  sunk(x, y, z) { return !!this.under(x, z, (U, lx, lz, h) => U.inWell(lx, lz, 0.7) || U.floor(lx, lz, y - h + 0.3) != null && this.below(x, z, y)); }

  // the openings nearest you, told to the street's furniture, which leaves them clear (shading/common.js clearWays)
  ways(cam) {
    const U = this.layer.U, N = U.uWays.value, near = [];
    this.doors(cam.x, cam.z, 240, ((this.doorsNear ||= []).length = 0, this.doorsNear));
    for (const t of this.layer.tiles.values()) {
      if (!t.mesh || !t.rail?.under || t.mesh.userData.adrift) continue; const p = t.mesh.position;
      for (const X of t.rail.under.exits) { const d = Math.hypot(p.x + X.m[0] - cam.x, p.z + X.m[1] - cam.z); if (d < 160) near.push([d, p, X]); }
    }
    // (and the ends of the stations' crossings: no railing nor planter where people step off the kerb)
    for (const t of this.layer.tiles.values()) for (const Z of (t.mesh && t.rail?.ways?.zebras) || []) for (const [e, q] of [[Z.near, Z.parts[0]], [Z.far, Z.parts[Z.parts.length - 1]]]) {
      const w = this.trains.toScene(t, e[0] - q.tx * 2.5, e[1] - q.tz * 2.5, this.tmp), d = Math.hypot(w.x - cam.x, w.z - cam.z); if (d > 110) continue;
      const a = t.mesh.rotation.y, c = Math.cos(a), s = Math.sin(a); near.push([d + 8, { x: w.x, y: 0, z: w.z }, { m: [0, 0], u: [q.tx * c + q.tz * s, -q.tx * s + q.tz * c], y0: this.view.groundAtXZ(w.x, w.z) }]);
    }
    near.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < N.length; i++) { const q = near[i]; if (q) { const [, p, X] = q; N[i].set(p.x + X.m[0], p.z + X.m[1], X.u[0], X.u[1]); U.uWayY.value[i] = p.y + X.y0; } else U.uWayY.value[i] = -1e5; }
  }
  // the stations under the street round scene point (x, z): fn(under, lx, lz, height of the tile), till one answers
  under(x, z, fn) {
    for (const t of this.layer.tiles.values()) { const U = t.mesh && t.rail?.under; if (!U || t.mesh.userData.adrift || !t.box || x < t.box[0] || x > t.box[1] || z < t.box[2] || z > t.box[3]) continue; const [lx, lz] = this.local(t, x, z), q = fn(U, lx, lz, t.mesh.position.y); if (q != null && q !== false) return q; }
    return null;
  }
  onSeg(f, i, x, z) { return onSeg(f, i, x, z); }
  // what the signs say of a hall's trains (under/wayfinding.js): line(side, [tx, tz]) → { colour, ref, name, en, to }. t: along the
  // track; side: 1, a platform on the track's left, -1 on its right, 0 between the two (then both ways). Its trains keep to the
  // side of the road's traffic, London's, Tokyo's, New York's and Paris' metros all alike
  lineSign(t, T, info, style) {
    const own = info || abroad(t, T); if (own === undefined && !info) return () => ({ colour: null, to: [] });
    return (side, [tx, tz]) => {
      const m = T.P[T.P.length >> 1], [lat, lon] = tileLatLon(t, m.x, m.z), left = leftHandTraffic(lat, lon), ways = side ? [(side > 0) === left ? 1 : -1] : [1, -1];
      const named = info && ways.map((w) => endOf(info, lat, lon, tx * w, tz * w)), to = named?.every(Boolean) ? named : ways.map((w) => bound(style, tx * w, tz * w));
      return { colour: own?.colour || null, ref: info?.ref || '', name: info?.name || '', en: info?.en || '', to, named: !!named?.every(Boolean) };
    };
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
    if (this.job && (this.layer.room || this.first || !this.layer.building || (this.tick = !this.tick))) this.runJob(!this.layer.room && !lean() && this.job.t.edge > 900 ? 1.5 : Math.max(4, this.layer.least || 0)); // (the tracks and stations of the squares further off, which nobody sees yet, in what little a full frame can spare)
    if (!this.job && this.queue?.length) {
      this.queue = this.queue.filter(([t, g]) => t.mesh === g); // (rebuilt or dropped since)
      let bi = -1, bd = Infinity;
      this.queue.forEach(([t], i) => { if (!t.box) return; const d = Math.hypot((t.box[0] + t.box[1]) / 2 - camPos.x, (t.box[2] + t.box[3]) / 2 - camPos.z); if (d < bd) { bd = d; bi = i; } });
      if (bi >= 0) { const [t, g] = this.queue.splice(bi, 1)[0]; this.job = { t, g, run: this.buildNow(t, g) }; }
    }
    // the station boards and entrance signs only within reach of reading them (they'd be hundreds of draws)
    if ((this.smallT = (this.smallT || 0) - dt) <= 0 && this.small?.length) {
      this.smallT = 0.4;
      const far = lean() ? 90 : 160, p = new THREE.Vector3();
      only(this.small, ([o, g]) => g.parent);
      for (const [o, g] of this.small) { if (o.userData.far && !this.down) { o.visible = false; faced(o); continue; } const s = o.userData.reach && o.geometry.boundingSphere; if (s) { o.localToWorld(p.copy(s.center)); o.visible = Math.hypot(p.x - camPos.x, p.z - camPos.z) - s.radius < far; continue; } o.getWorldPosition(p); o.visible = !g.userData.adrift && Math.hypot(p.x - camPos.x, p.z - camPos.z) < (o.userData.far || far); if (o.userData.far) faced(o); }
    }
    if ((this.cellT = (this.cellT || 0) - dt) <= 0 && this.cells?.length) {
      this.cellT = 0.25;
      const q = this.view.app?.quality, far = info.agl > 700 ? 2500 : q === 'mobile' || q === 'low' ? 500 : q === 'high' ? 800 : 1100;
      const down = this.down = camPos.y < this.view.groundAtXZ(camPos.x, camPos.z) - 1; // (what's under the street is seen from the street only down a stair)
      this.settled();
      if (this.trackDecks?.length) only(this.trackDecks, (D) => { if (!D.g.parent) { D.dispose(); return false; } D.grow({ prop: this.layer.landmarks.plain }, this.layer.props.foliage(), q, D.g); return true; });
      this.shutEdges();
      only(this.cells, ([, g]) => g.parent);
      for (const [m, g] of this.cells) { const K = m.userData.rail; m.visible = !(K.low && !down && g.userData.adrift) && Math.hypot(camPos.x - g.position.x - K.x, camPos.z - g.position.z - K.z) - K.r < (K.under && !down ? 120 : far); }
    }
    { const W = this.view.walk?.active ? this.view.walk.ctrl.pos : camPos; for (const t of this.layer.tiles.values()) if (t.mesh && t.rail?.under) { const [x, z] = this.local(t, W.x, W.z); t.rail.under.look(x, W.y - t.mesh.position.y, z); } surfaceFrame(this.view.app?.renderer?.toneMappingExposure); }
    this.ways(camPos);
    this.trains.update(dt, info, camPos);
    for (const t of this.layer.tiles.values()) if (t.mesh && t.rail?.under?.win) t.rail.under.doors(this.trains.list, (p) => [...this.local(t, p.x, p.z), p.y - t.mesh.position.y]);
    this.crossings.update(Math.min(dt, 0.1), camPos, this.trains);
  }

}

// keeps those of the list for which f holds, in the same list: a station still being put together goes on adding to it, and
// with a new one in its place, whatever came after was never hidden again and drawn from across the city
function only(L, f) { let n = 0; for (const e of L) if (f(e)) L[n++] = e; L.length = n; }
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

// is (x, z) within r of the outline P (x0, z0, x1, z1, …)
function nearRing(x, z, P, r) {
  for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) {
    const ex = P[i] - P[j], ez = P[i + 1] - P[j + 1], u = Math.max(0, Math.min(1, ((x - P[j]) * ex + (z - P[j + 1]) * ez) / (ex * ex + ez * ez || 1)));
    if (Math.hypot(P[j] + ex * u - x, P[j + 1] + ez * u - z) < r) return true;
  }
  return false;
}
