import { lowRise } from './levelBridges.js';
import { insidePoly } from './ledge.js';
import { signFrame } from './signLight.js';
import * as THREE from 'three';
import { ownNames } from './stretchNames.js';
import { toonRamp, streetUniforms, buildingMaterial, roadMaterial, kerbMaterial, propMaterial, shutShare, SHUT } from './osmShaders.js';
import { kitCells, kitCell, CELL as KIT_CELL } from './kerbKit.js';
import { bankWalls, openings, wallPoly } from './bankWalls.js';
import { StreetProps, PROP_FAR } from './streetProps.js';
import { FacadeKit } from './facadeKit.js';
import { tierKit } from './kitTiers.js';
import { streetKit } from './streetKit.js';
import { Landmarks } from './landmarks.js';
import { highwayKit } from './highwayKit.js';
import { RoadCuts } from './roadCut.js';
import { tollGate } from './overRoad.js';
import { overCut } from './overCuts.js';
import { cutDeck } from './deckOpening.js';
import { evenDecks } from './evenDeck.js';
import { fillRamps } from './rampFill.js';
import { railBridges, levelCrossings, streetBridges } from './railBridges.js';
import { RailCuts } from './railCuts.js';
import { RoadTunnels } from './roadTunnels.js';
import { Plateau } from './plateau.js';
import { CityStretches } from './cityStretch.js';
import { onlyShown } from '../liveMatrices.js';
import { cellSteps, freeArray, joinCells } from './meshCells.js';
import { giveBack, letGo, noted } from '../uploads.js';
import { railReach, roofsOf } from './tileKeep.js';
import { wetAt } from './waterMask.js';
import { gpuOnly, gpuOnlyAll, halved, lean, packedNormals, reach } from '../lean.js';
import { Railways } from './railways.js';
import { LANDMARKS } from '../../data/landmarks.js';
import { PLATEAU_ZONES, zoneBox } from '../../data/plateau.js';
import { railAt } from '../../data/shibuyaRail.js';
import { onKeio } from '../../data/shibuyaKeio.js';
import { JrPlan } from './jr/plan.js';

// the season on the ground, from today's date where you are: fallen leaves through autumn (a few all year),
// cherry blossom petals for the fortnight they fall in Japan and Korea. Dev: ?season=autumn|blossom|none
const DEV_SEASON = import.meta.env.DEV ? new URLSearchParams(location.search).get('season') : null;
const SEASON = new THREE.Vector2();
function season(lat) {
  if (DEV_SEASON) return SEASON.set(DEV_SEASON === 'autumn' ? 1 : 0.08, DEV_SEASON === 'blossom' ? 1 : 0);
  const now = new Date();
  let doy = (now - new Date(now.getFullYear(), 0, 1)) / 864e5;
  if (lat < 0) doy = (doy + 182.5) % 365;              // southern hemisphere: seasons turned around
  const bump = (c, w) => Math.max(0, 1 - Math.abs((((doy - c) % 365) + 547.5) % 365 - 182.5) / w);
  const tropics = Math.abs(lat) < 23;
  const leaves = tropics ? 0.06 : 0.08 + 0.92 * Math.min(1, bump(310, 45) * 1.6);  // peaking in early November
  const blossom = Math.abs(lat) > 30 && Math.abs(lat) < 45 ? Math.min(1, bump(95, 12) * 1.5) : 0; // early April
  return SEASON.set(leaves, blossom);
}
import { setVehicleLook, updateCarEnv } from '../drive/vehicleModels.js';

// REAL BUILDINGS AND ROADS from OpenStreetMap (© OpenStreetMap contributors), cut into vector tiles by
// OpenMapTiles and served free by OpenFreeMap. Near the ground the game streams the z14 tiles around
// you (each ~2.4 km at the equator, less toward the poles), a worker extrudes every building to its
// mapped height (or a guess where none is mapped) and lays every road, track and railway as a ribbon.
// Here on the main thread each tile is draped on the terrain (heights from the same AWS tiles the
// ground uses), placed in the floating-origin frame and bent with the same planetary curvature as the
// terrain shader. The look (toon shading, facades, markings, haze) lives in osmShaders.js; lamps, poles,
// wires, trees and the real shops' signs in streetProps.js.

export const OSM_CREDIT = 'Buildings, roads & railways: © OpenStreetMap contributors (ODbL) · OpenMapTiles · OpenFreeMap';
// roads, paths and pavements are drawn this far above the terrain (clear of the coarse height mesh); people and
// wheels standing on them use the same lift (OsmLayer.surfaceLift) so feet and tyres sit on the paint, not in it
export const ROAD_LIFT = 0.12; // (= ROAD_SKIRT in osmWorker.js)
const WALLED = 3.5; // m: a deck lower than this is walled in down to the ground (= SLAB + 2.6 in osmWorker.js bridgeBody)
const KERB = 0.13; // (= KERB in osmWorker.js)
// item type (the worker's street props) → [radius m, height m] of the post a vehicle hits: tree and conifer trunks
// (radius scaled with the tree), lamp, utility pole, vending machine, planter, hydrant, signal posts, bollard
const POST = { 0: [0.2, 3.5], 1: [0.24, 3], 2: [0.12, 7], 3: [0.19, 10], 5: [0.55, 1.9], 11: [0.4, 0.6], 12: [0.2, 0.85], 14: [0.14, 5], 15: [0.14, 5], 18: [0.1, 0.9],
  23: [0.5, 1.5], 24: [0.3, 1.8], 28: [0.5, 1.4], 29: [0.5, 0.9], 31: [0.06, 2.8], // (+ display cases, sign stands, cabinets, bins, signposts)
  36: [0.55, 1.95], 38: [0.26, 1.3], 44: [0.26, 0.5], 46: [0.08, 0.85], 48: [0.17, 0.8] }; // (+ the second machine, post boxes, tall pots, kerb posts, ashtrays)
// how tall the street's tall things are, and how far they reach out from where they stand (m), by item type (streetProps.js
// ITEM): trees, conifers, lamps, poles, signals, signposts, the park's and wood's trees
const TALL = { 0: [11, 3.2], 1: [13, 2.4], 2: [9, 1.2], 3: [10.7, 1], 4: [1.6, 0.8], 14: [6.5, 1], 15: [6.5, 1], 31: [3.4, 0.5], 49: [13, 3.6], 50: [14, 3.6], 51: [14, 2.6], 52: [1.8, 1] };
const Z = 14, N = 2 ** Z;
const UM = 64; // the city mask's cells per tile side (osmWorker.js urbanMask)
const CM = 128; // and the ground cover's (coverMask)
const HOUSE = 10, TALL_FAR = 1400; // down in the streets, what a tile past this (m) shows is its buildings over ten metres
const WHOLE_FAR = 1200; // a tile whose edge is farther than this (m) is drawn whole, not in squares
const SHOW_AGL = 9000; // only near the ground
const NEAR_AGL = 2500; // below this, a 5 x 5 ring instead of 3 x 3
const MAX_INFLIGHT = 6;
const CLOSE = 450, PATIENCE = 25000; // the loading screen waits for the tiles this near (m), and for the others round you only so long (ms)
const CIRC = 2 * Math.PI * 6371000; // (the same Earth as the projection's, earthView.js R: with the WGS84 radius every tile came out 0.11% too big, 2 m over its neighbour at the far edge)

// (or a street through a building: both have something for railways.js to open in the buildings)
const hasRail = (t) => !!(t.data.rail || t.data.rd?.cuts?.length || t.data.rd?.meets || t.data.rd?.lines?.some((L) => L.cls === 'rail' || L.cls === 'transit'));
export const latOfRow = (y) => Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / N))) * (180 / Math.PI);
export const lonOfCol = (x) => (x / N) * 360 - 180;
const colOf = (lon) => ((lon + 180) / 360) * N, rowOf = (lat) => { const s = Math.sin((lat * Math.PI) / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * N; };
// does tile (x, y) reach into a PLATEAU zone? (then its road surfaces and props in the zone are left out there)
const ZBOX = PLATEAU_ZONES.map(zoneBox);
const tileInZone = (x, y) => ZBOX.some((B) => lonOfCol(x + 1) > B.w && lonOfCol(x) < B.e && latOfRow(y) > B.s && latOfRow(y + 1) < B.n);
// a geometry's triangles (or line segments: step 2) that lie in a zone (every corner), by tile-local position
// (metres, through matrix M if given): dropped. keep(i): a triangle to keep whatever (by its first vertex)
const _v = new THREE.Vector3();
// taken(lat, lon): does the zone draw its own there?
function* cutZone(geo, t, S, taken, keep = null, M = null, step = 3) { // (in steps: see runBuild)
  const P = geo.attributes.position, n = P.count, inZ = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if ((i & 4095) === 4095) yield;
    _v.fromBufferAttribute(P, i);
    if (M) _v.applyMatrix4(M);
    inZ[i] = taken(latOfRow(t.y + _v.z / S), lonOfCol(t.x + _v.x / S)) ? 1 : 0;
  }
  const I = geo.index ? geo.index.array : Uint32Array.from({ length: n }, (_, i) => i);
  const out = [], groups = geo.groups.length ? geo.groups : [{ start: 0, count: I.length, materialIndex: 0 }], G = [];
  for (const g of groups) {
    const s0 = out.length;
    for (let k = g.start, w = 0; k < g.start + g.count; k += step) {
      if ((++w & 32767) === 0) yield;
      let all = true;
      for (let q = 0; q < step; q++) if (!inZ[I[k + q]]) all = false;
      if (all && !(keep && keep(I[k]))) continue;
      for (let q = 0; q < step; q++) out.push(I[k + q]);
    }
    G.push({ start: s0, count: out.length - s0, materialIndex: g.materialIndex });
  }
  if (out.length === I.length) return false;
  geo.setIndex(out);
  geo.clearGroups();
  if (geo.groups !== groups) for (const g of G) geo.addGroup(g.start, g.count, g.materialIndex);
  return true;
}

// raise the tops of a tile's buildings by lift[i] metres, walls stretched and roofs carried up with them (instead of
// what an earlier build on coarser ground gave them): in the worker's data, so everything set by a building's height
// (its windows, colliders, signs, roof plant, facade kit) agrees
function liftBuildings(b, rd, lift) {
  const add = b.lift ? lift.map((v, i) => v - b.lift[i]) : lift;
  b.lift = lift;
  for (let i = 0; i < b.bid.length; i++) {
    const d = add[b.bid[i]];
    if (!d) continue;
    b.fac[i * 4 + 2] += d;
    if (!(b.pos[i * 3 + 1] > 0)) continue; // (the foot stays in the ground)
    b.pos[i * 3 + 1] += d;
    if (b.fac[i * 4] < 19.5) b.uv[i * 2 + 1] += d;
  }
  for (let i = 0; i < add.length; i++) if (add[i]) b.fpH[i] += add[i];
  for (let o = 0; o < b.fwall.length; o += 12) b.fwall[o + 9] += add[b.fwall[o + 11]];
  for (const s of b.signs) s.h += add[s.b];
  const I = rd?.items;
  if (I) for (let i = 0; i + 5 < I.length; i += 6) if (I[i] === 16 || I[i] === 17 || I[i] === 35) I[i + 4] += add[I[i + 5]];
}

// THE STREETS CUT AT THE TILE'S OWN EDGE. The map's roads run some 28 m on past it, so that both sides come out alike there,
// and both tiles drew that stretch: on a raised road, each with heights of its own, one deck lay up to two metres over
// the other. Each draws its own side now. (How it is stood on: surfHeights.) → the new count of the sidewalks' indices
function trimEdges(geo, S, walkCount) {
  const E = 0.05, P = geo.attributes.position, I = geo.index.array, A = Object.entries(geo.attributes), X = P.array, n = P.count;
  const lo = -E, hi = S + E, far = new Uint8Array(n); // (which of the four sides each point lies past)
  let any = false;
  for (let i = 0; i < n; i++) { const x = X[i * 3], z = X[i * 3 + 2]; if (x < lo || x > hi || z < lo || z > hi) { far[i] = (x < lo ? 1 : 0) | (x > hi ? 2 : 0) | (z < lo ? 4 : 0) | (z > hi ? 8 : 0); any = true; } }
  if (!any) return walkCount;
  const J = [], more = A.map(() => []);
  let nv = n, walks = walkCount;
  const mixed = [];
  const mix = (a, b, u) => { // a new point on the way from a to b (a number in J, or one of the new ones)
    mixed.push(a, b, u);
    A.forEach(([, at], k) => { const z = at.itemSize, g = (v, q) => (v < n ? at.array[v * z + q] : more[k][(v - n) * z + q]); for (let q = 0; q < z; q++) more[k].push(g(a, q) + (g(b, q) - g(a, q)) * u); });
    return nv++;
  };
  const pos = (v, q) => (v < n ? X[v * 3 + q] : more[pk][(v - n) * 3 + q]), pk = A.findIndex(([k]) => k === 'position');
  let cut = 0; for (let t = 0; t < I.length; t += 3) if (far[I[t]] | far[I[t + 1]] | far[I[t + 2]]) cut++;
  const out = new I.constructor(I.length + cut * 15); // (a triangle cut on four sides: five at most)
  let w = 0;
  const flush = () => { const at = w; w += J.length; const l = J.splice(0); return [at, l]; };
  const late = [];
  for (let t = 0; t < I.length; t += 3) {
    if (t === walkCount) { late.push(flush()); walks = w; }
    const a = I[t], b = I[t + 1], c = I[t + 2], fa = far[a], fb = far[b], fc = far[c];
    if (!(fa | fb | fc)) { out[w++] = a; out[w++] = b; out[w++] = c; continue; }
    if (fa & fb & fc) continue;
    let poly = [a, b, c];
    for (const [q, at, sg] of [[0, lo, 1], [0, hi, -1], [2, lo, 1], [2, hi, -1]]) {
      const next = [];
      for (let i = 0; i < poly.length; i++) {
        const u = poly[i], v = poly[(i + 1) % poly.length], du = (pos(u, q) - at) * sg, dv = (pos(v, q) - at) * sg;
        if (du >= 0) next.push(u);
        if ((du > 0 && dv < 0) || (du < 0 && dv > 0)) next.push(mix(u, v, du / (du - dv)));
      }
      poly = next;
      if (poly.length < 3) break;
    }
    for (let i = 1; i + 1 < poly.length; i++) J.push(poly[0], poly[i], poly[i + 1]);
  }
  late.push(flush()); if (walkCount >= I.length) walks = w;
  const idx = new (nv > 65535 ? Uint32Array : I.constructor)(w);
  let from = 0; // (the whole ones as they were, the cut ones of each part after them)
  for (const [at, l] of late) { idx.set(out.subarray(from, at), from); idx.set(l, at); from = at + l.length; }
  idx.set(out.subarray(from, w), from);
  A.forEach(([name, at], k) => {
    if (nv === n) return;
    const arr = new at.array.constructor(nv * at.itemSize); arr.set(at.array); arr.set(more[k], n * at.itemSize);
    geo.setAttribute(name, new THREE.BufferAttribute(arr, at.itemSize, at.normalized));
  });
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.getAttribute('position').cut = { n, mixed }; // (how its new points were made: meetEdge)
  return walks;
}

// A tile's colliders by 64 m squares: those that may come within r of (x, z), each once. (A tile round Shibuya holds
// thousands, and the people in the street ask for a few metres' worth many times a second)
const SQ = 64, found = [];
let asked = 0;
function near(t, x, z, r) {
  if (t.colsBy?.of !== t.cols) {
    const cells = new Map(), wide = [];
    for (const b of t.cols) {
      const x0 = Math.floor(b.min.x / SQ), x1 = Math.floor(b.max.x / SQ), z0 = Math.floor(b.min.z / SQ), z1 = Math.floor(b.max.z / SQ);
      if (!((x1 - x0 + 1) * (z1 - z0 + 1) <= 16)) { wide.push(b); continue; }
      const e = { b, n: 0 };
      for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const k = i * 65536 + j, l = cells.get(k); if (l) l.push(e); else cells.set(k, [e]); }
    }
    t.colsBy = { of: t.cols, cells, wide };
  }
  const { cells, wide } = t.colsBy, n = ++asked;
  found.length = 0;
  for (const b of wide) found.push(b);
  for (let i = Math.floor((x - r) / SQ); i <= Math.floor((x + r) / SQ); i++) for (let j = Math.floor((z - r) / SQ); j <= Math.floor((z + r) / SQ); j++) {
    const l = cells.get(i * 65536 + j);
    if (l) for (const e of l) if (e.n !== n) { e.n = n; found.push(e.b); }
  }
  return found;
}

// A line's points that were put in for its width only (mid: highway.js smooth) have no say in its height. Left in where the
// heights are eased from point to point they drew it to and fro, and a step grew where one deck goes over into the next
// firm: the others, or null if there are none of those; spread: what goes for the others, over all of them
const firm = (L) => (L.mid ? (L.firm ||= Array.from(L.mid.keys()).filter((i) => !L.mid[i])) : null);
function spread(L, d) {
  const I = firm(L), P = L.pts;
  if (!I) return d;
  const out = new Float32Array(L.mid.length);
  for (let q = 0; q < I.length; q++) {
    out[I[q]] = d[q];
    if (q) for (let i = I[q - 1] + 1, a = I[q - 1], b = I[q], l = Math.hypot(P[b * 2] - P[a * 2], P[b * 2 + 1] - P[a * 2 + 1]) || 1; i < b; i++) out[i] = d[q - 1] + ((d[q] - d[q - 1]) * Math.hypot(P[i * 2] - P[a * 2], P[i * 2 + 1] - P[a * 2 + 1])) / l;
  }
  return out;
}

export class OsmLayer {
  // view: the EarthView; geo.project(lat, lon, out) → scene {x, z}; view.groundHeight(lat, lon)
  constructor(view, geo) {
    this.view = view;
    this.geo = geo;
    this.group = onlyShown(new THREE.Group());
    view.scene.add(this.group);
    this.tiles = new Map();
    this.inflight = 0;
    this.nextId = 1;
    this.jobs = new Map();
    this.U = Object.assign(streetUniforms(), view.airU); // (the air is one with the sky's and the ground's)
    this.uCam = this.U.uCam;
    const ramp = toonRamp();
    this.wallMat = buildingMaterial(this.U, ramp);
    this.roadMat = roadMaterial(this.U, ramp, false);
    this.walkMat = roadMaterial(this.U, ramp, true);
    // the kerb kit (kerb stones, gutters, grates, rails): the gutter lies 8 mm over the road, so it's pulled forward
    this.kitMat = kerbMaterial(this.U, ramp);
    this.props = new StreetProps(this.U, ramp);
    this.group.add(this.props.first);
    this.railCuts = new RailCuts(this);
    this.roadTunnels = new RoadTunnels(this);
    this.cuts = new RoadCuts(this); // the highways that run in a trench under the streets
    this.landmarks = new Landmarks(this, this.U, ramp);
    this.ramp = ramp;
    this.plateau = new Plateau(this);
    this.cities = new CityStretches(this); // the hand-set streets at the other cities' landing places
    this.rail = new Railways(this); // tracks, the subway, its walkways and stations, trains
    setVehicleLook(this.U, ramp); // the hero cars shade like the street
    this.signMats = new Set();
    // where the ground is built up, over the ring of tiles: UM x UM per tile, R a town, G a close-built one (the terrain
    // paves only there); and what the map says covers the ground (parks, beaches, woods, ice), CM x CM per tile
    const raster = (n, ch, fmt) => { const t = new THREE.DataTexture(new Uint8Array(n * n * ch), n, n, fmt, THREE.UnsignedByteType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
    this.urban = { tex: raster(5 * UM, 2, THREE.RGFormat), cover: raster(5 * CM, 4, THREE.RGBAFormat), rect: new THREE.Vector4(2, 2, 1, 0), cx: null, cy: null, k: 0 };
    this.sign = { mesh: null, at: new THREE.Vector3(1e9, 0, 0), origin: null, wait: 0 };
    this.info = { tiles: 0, buildings: 0, loading: 0, error: null };
    this.worker = null;
  }

  // a small pool of decoders (tiles are heavy: buildings, roads, shops, trees), so the ones around you arrive together
  ensureWorker() {
    if (this.workers) return;
    const n = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 1));
    this.workers = [];
    this.rr = 0;
    for (let i = 0; i < n; i++) {
      const w = new Worker(new URL('./osmWorker.js', import.meta.url), { type: 'module' });
      w.onmessage = (e) => this.onTile(e);
      this.workers.push(w);
    }
    this.worker = { postMessage: (m) => this.workers[this.rr++ % this.workers.length].postMessage(m) };
  }
  onTile(e) {
    const job = this.jobs.get(e.data.id);
    this.jobs.delete(e.data.id);
    this.inflight--;
    if (!job) return;
    const t = this.tiles.get(job.key);
    if (!t) return;
    if (e.data.error) { t.state = 'error'; t.retryAt = performance.now() + 15000; this.info.error = e.data.error; return; }
    t.data = e.data;
    this.view.setShore(t.x, t.y, e.data.shore); // (before anything is stood on the ground there)
    t.slim = false;
    t.state = 'ready';
  }

  // home from Earth on a phone: the streets are let go, not kept for a next visit (they are fetched again on the way down,
  // behind the drop's loading screen)
  release() {
    this.view.life?.clear(); this.cities.release();
    this.building = this.propsJob = null;
    this.dropSigns(); this.sign.job = null; this.sign.none = false; this.sign.origin = null;
    for (const t of this.tiles.values()) { if (t.mesh) this.unbuild(t); t.data = null; }
    this.railCuts.tiles.clear(); this.rail.release(); // (they held on to whole tiles of the city you had left, 200 MB of them)
    this.view.life?.letCarsGo();
    this.tiles.clear(); // (one still on its way finds no place here: onTile)
    this.urban.cx = null;
    this.roadVer = (this.roadVer || 0) + 1;
  }

  // the built-up mask of the tiles around (cx, cy) in one texture (mercator rect: x0, y0, size; see the terrain)
  updateUrban(cx, cy) {
    const U = this.urban, R = 2, W = (2 * R + 1) * UM;
    let fresh = U.cx !== cx || U.cy !== cy;
    for (let dy = -R; dy <= R && !fresh; dy++) for (let dx = -R; dx <= R; dx++) {
      const t = this.tiles.get(`${(((cx + dx) % N) + N) % N}/${cy + dy}`);
      if (t?.data?.urban && !t.urbanIn) { fresh = true; break; }
    }
    if (!fresh) return;
    const D = U.tex.image.data, C = U.cover.image.data, built = new Float32Array(W * W), CW = (2 * R + 1) * CM;
    D.fill(0); C.fill(0);
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const t = this.tiles.get(`${(((cx + dx) % N) + N) % N}/${cy + dy}`), m = t?.data?.urban, bl = t?.data?.built, c = t?.data?.cover;
      if (!m) continue;
      t.urbanIn = true;
      const ox = (dx + R) * UM, oy = (dy + R) * UM;
      for (let j = 0; j < UM; j++) for (let i = 0, k = (oy + j) * W + ox; i < UM; i++, k++) { D[k * 2] = m[j * UM + i]; built[k] = bl[j * UM + i]; }
      if (c) for (let j = 0; j < CM; j++) C.set(c.subarray(j * CM * 4, (j + 1) * CM * 4), (((dy + R) * CM + j) * CW + (dx + R) * CM) * 4);
    }
    // how much of the few kilometres around is built up: the night glow (earthView.js updateWorld)
    let sum = 0;
    for (let j = UM; j < 4 * UM; j += 4) for (let i = UM; i < 4 * UM; i += 4) sum += D[(j * W + i) * 2];
    U.k = Math.min(1, sum / (255 * (3 * UM / 4) ** 2) / 0.6);
    // close-built: the share of the ground under buildings, evened out over some 300 m across the tiles' edges. A city
    // paves the ground its streets leave over (from about a quarter); a village's is its gardens, yards and fields
    const r = Math.max(1, Math.round(75 / (this.tileSize(cy) / UM))), tmp = new Float32Array(W * W);
    const blur = (A, B, along, across) => { // (a running mean along one axis)
      for (let l = 0; l < W; l++) {
        const at = (k) => A[l * across + Math.min(W - 1, Math.max(0, k)) * along];
        let sum = 0;
        for (let k = -r - 1; k < r; k++) sum += at(k);
        for (let k = 0; k < W; k++) { sum += at(k + r) - at(k - r - 1); B[l * across + k * along] = sum / (2 * r + 1); }
      }
    };
    for (let p = 0; p < 2; p++) { blur(built, tmp, 1, W); blur(tmp, built, W, 1); }
    for (let k = 0; k < W * W; k++) D[k * 2 + 1] = THREE.MathUtils.smoothstep(built[k] / 255, 0.13, 0.24) * 255;
    U.tex.needsUpdate = true; U.cover.needsUpdate = true;
    U.cx = cx; U.cy = cy;
    U.rect.set((cx - R) / N, (cy - R) / N, (2 * R + 1) / N, 1);
  }

  // how built-up the ground is (0..1) at tile coordinates (x, y)
  urbanAt(x, y) {
    const m = this.tiles.get(`${((Math.floor(x) % N) + N) % N}/${Math.floor(y)}`)?.data?.urban;
    return m ? m[Math.min(UM - 1, Math.floor((y - Math.floor(y)) * UM)) * UM + Math.min(UM - 1, Math.floor((x - Math.floor(x)) * UM))] / 255 : 0;
  }

  tileSize(y) { return (CIRC * Math.cos(latOfRow(y + 0.5) * (Math.PI / 180))) / N; }

  // ground height (m) at tile-space (x + u, y + v), and how fine the terrain tile it came from is
  ground(x, y, u, v) {
    const V = this.view;
    if (u < 0 || v < 0 || u >= 1 || v >= 1) {
      // over the tile's edge, where the next one's ground isn't there yet, or only from far coarser data (a tile waits for
      // its own ground only, and isn't built again for a neighbour's): this one's edge, which reads the same. A street's
      // end there hung down to sea level, or stood up 140 m on a fjord's side, a wall of asphalt
      const e = 1e-4, c = (q) => Math.min(1 - e, Math.max(e, q)), la = latOfRow(y + c(v)), lo = lonOfCol(x + c(u));
      if (V.heightZoom(latOfRow(y + v), lonOfCol(x + u)) < V.heightZoom(la, lo)) return V.groundHeight(la, lo) ?? 0;
    }
    const zoned = this.plateau.live;
    return V.groundTile(x + u, y + v, zoned ? latOfRow(y + v) : 0, zoned ? lonOfCol(x + u) : 0) ?? 0;
  }

  // ROADS OVER THE GROUND. Each road vertex sits ROAD_LIFT over the ground under it, but the ribbon is flat between its
  // vertices and the terrain isn't: across a slope the terrain's triangles fold along their diagonals, and where a fold
  // runs under a road (a ridge between two of its vertices) the grass came up through the asphalt in a green wedge, up
  // to half a metre on Gotemba's hills. Every surface triangle on the ground (road, pavement, path) is tested at its
  // middle and along its edges; where the ground there stands within CLEAR of it, the surface round that spot is raised
  // (a field over the tile, so the road, its kerb faces and the pavement beside it all rise together and nothing
  // splits). Only up: the road wins, and its skirts reach further down to the ground.
  // (A railway's bed in its cutting is under the ground as it should be: it lifted the streets beside it 1.5 m)
  *clearGround(t, rd, pos, S, K) {
    const CLEAR = 0.06, CELL = 4, n = pos.length / 3, idx = rd.idx, G = Math.ceil(S / CELL) + 2;
    const top = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const r = rd.rise && rd.rise[i] ? rd.rise[i] * (K.get(rd.riseC[i]) || 0) : 0;
      top[i] = Math.abs(r) < 0.05 && (rd.drop ? rd.drop[i] : 0) < ROAD_LIFT - 0.005 ? 1 : 0;
    }
    const need = new Float32Array(G * G);
    const cellOf = (x, z) => (Math.min(G - 1, Math.max(0, Math.floor(z / CELL) + 1))) * G + Math.min(G - 1, Math.max(0, Math.floor(x / CELL) + 1));
    // (the terrain under a point, read between the corners of a 2 m lattice, each looked up once: neighbouring triangles
    // share most of their samples. The nearest corner's own height is up to a metre out on a steep hill, and lifted
    // every path there)
    const D = 2, M = Math.ceil(S / D) + 66, memo = new Float32Array(M * M).fill(NaN);
    // (inside the tile straight from the view, each row's and column's place on the globe worked out once: ground() does it every time)
    const E = Math.floor(S / D), LA = Float64Array.from({ length: E + 1 }, (_, j) => latOfRow(t.y + (j * D) / S)), LO = Float64Array.from({ length: E + 1 }, (_, i) => lonOfCol(t.x + (i * D) / S)), V = this.view;
    const node = (i, j) => {
      const a = i + 32, b = j + 32;
      if (a < 0 || b < 0 || a >= M || b >= M) return this.ground(t.x, t.y, (i * D) / S, (j * D) / S);
      const h = memo[b * M + a];
      return h === h ? h : (memo[b * M + a] = i >= 0 && j >= 0 && i * D < S && j * D < S ? V.groundTile(t.x + (i * D) / S, t.y + (j * D) / S, LA[j], LO[i]) ?? 0 : this.ground(t.x, t.y, (i * D) / S, (j * D) / S));
    };
    const gnd = (x, z) => {
      x /= D; z /= D;
      const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j;
      return (node(i, j) * (1 - u) + node(i + 1, j) * u) * (1 - v) + (node(i, j + 1) * (1 - u) + node(i + 1, j + 1) * u) * v;
    };
    // a path on its own lifts only its own corners, each by its share: the whole field round a ridge lifted a hill path
    // off the slope like a wall
    const own = new Map(), at = (v) => Math.round(pos[v * 3] * 50) * 262144 + Math.round(pos[v * 3 + 2] * 50);
    const W = [[1 / 3, 1 / 3, 1 / 3], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5], [0.75, 0.25, 0], [0.25, 0.75, 0], [0, 0.75, 0.25], [0, 0.25, 0.75], [0.75, 0, 0.25], [0.25, 0, 0.75]];
    let raised = 0, work = 0, t0 = performance.now();
    for (let f = 0; f + 2 < idx.length; f += 3) {
      if ((++work & 63) === 0 && performance.now() - t0 > 2.5) { yield; t0 = performance.now(); } // (by the clock: where the ground is steep, or new, a street takes fifty times as long as one on the flat)
      const a = idx[f], b = idx[f + 1], c = idx[f + 2];
      if (!top[a] || !top[b] || !top[c]) continue;
      const ax = pos[a * 3], az = pos[a * 3 + 2], bx = pos[b * 3], bz = pos[b * 3 + 2], cx = pos[c * 3], cz = pos[c * 3 + 2];
      if ((bx - ax) * (cz - az) - (bz - az) * (cx - ax) === 0) continue; // (a sliver)
      // (over all of the lattice's corners round it, it is over whatever is between them: most of a city's streets, and
      // not one of the ten samples to take)
      const i0 = Math.floor(Math.min(ax, bx, cx) / D), i1 = Math.floor(Math.max(ax, bx, cx) / D) + 1, j0 = Math.floor(Math.min(az, bz, cz) / D), j1 = Math.floor(Math.max(az, bz, cz) / D) + 1;
      if ((i1 - i0 + 1) * (j1 - j0 + 1) <= 20) {
        const low = Math.min(pos[a * 3 + 1], pos[b * 3 + 1], pos[c * 3 + 1]) - CLEAR; let over = true;
        for (let j = j0; over && j <= j1; j++) for (let i = i0; i <= i1; i++) if (node(i, j) > low) { over = false; break; }
        if (over) continue;
      }
      if (rd.kind[a] === 2 && rd.kind[b] === 2 && rd.kind[c] === 2) {
        const V = [a, b, c], K3 = V.map(at), up = K3.map((q) => own.get(q) || 0);
        for (const w of W) {
          let d = CLEAR - w[0] * (pos[a * 3 + 1] + up[0]) - w[1] * (pos[b * 3 + 1] + up[1]) - w[2] * (pos[c * 3 + 1] + up[2]);
          d += gnd(ax * w[0] + bx * w[1] + cx * w[2], az * w[0] + bz * w[1] + cz * w[2]);
          if (d < 0.005) continue;
          d /= w[0] * w[0] + w[1] * w[1] + w[2] * w[2];
          for (let q = 0; q < 3; q++) up[q] = Math.min(1.5, up[q] + d * w[q]);
        }
        for (let q = 0; q < 3; q++) if (up[q] > 0) own.set(K3[q], up[q]);
        continue;
      }
      // (a corner of it down in a hole beside it, a cutting's: steeper than any street goes. The rim is no ridge under the road:
      // the whole of Aoyama-dori's crossing stood a metre and a half up because of one)
      const hi = Math.max(pos[a * 3 + 1], pos[b * 3 + 1], pos[c * 3 + 1]) - Math.min(pos[a * 3 + 1], pos[b * 3 + 1], pos[c * 3 + 1]);
      if (hi > 2.5 && hi > Math.max(Math.hypot(bx - ax, bz - az), Math.hypot(cx - bx, cz - bz), Math.hypot(ax - cx, az - cz)) * 0.7) continue;
      let dm = 0;
      for (const [wa, wb, wc] of W) {
        const x = ax * wa + bx * wb + cx * wc, z = az * wa + bz * wb + cz * wc;
        const y = pos[a * 3 + 1] * wa + pos[b * 3 + 1] * wb + pos[c * 3 + 1] * wc;
        const d = gnd(x, z) + CLEAR - y;
        if (d > dm) dm = d;
      }
      // (the whole triangle up by that: its corners then share it, through the field, with the vertices beside them)
      if (dm > 0.005) for (const v of [a, b, c]) { const q = cellOf(pos[v * 3], pos[v * 3 + 2]); need[q] = Math.max(need[q], Math.min(1.5, dm)); }
    }
    // each vertex rises by the most any cell round it needs (the kerb face and the pavement edge at a road vertex are
    // vertices of their own, and must rise with it)
    for (let i = 0; i < n; i++) {
      if ((i & 8191) === 8191) yield;
      if (!top[i]) continue;
      const q = cellOf(pos[i * 3], pos[i * 3 + 2]);
      let m = 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const v = need[q + dz * G + dx]; if (v > m) m = v; }
      if (own.size) m = Math.max(m, own.get(at(i)) || 0);
      if (m > 0) { pos[i * 3 + 1] += m; raised++; }
    }
    return raised;
  }

  // THE SLOPES behind the pavements and along the paths: each one's foot goes just under the ground where it stands, and
  // never higher than the edge it slopes from. At a fixed depth under the ground they fell steeply at every pavement's
  // back, and on the uphill side of a hill street the pavement dived into a trench before the ground came up again; so
  // there it runs on level until the hill meets it. Where the ground dips between two feet, both go down with it.
  *setAprons(t, rd, pos, S) {
    const A = rd.apron;
    if (!A) return;
    // (what this wrote into the tile's data last time goes back first: on finer ground a drop may be none)
    const was = rd.walled || [], now = (rd.walled = []);
    // (last first: a corner two slopes share was written down twice)
    for (const [i, kind, mg] of was.reverse()) { rd.kind[i] = kind; rd.mg[i * 2 + 1] = mg; }
    const mark = (i) => now.push([i, rd.kind[i], rd.mg[i * 2 + 1]]);
    const gnd = (x, z) => this.ground(t.x, t.y, x / S, z / S);
    const wet = (x, z) => wetAt(t.data.water, x / S, z / S);
    // by a canal, or over a drop, it isn't a slope but a wall, straight down from the edge (sloping, the whole pavement
    // tipped into the water). The feet on either side are walls too, or the wall ends in a wedge with a hole beside it
    const wall = new Uint8Array(rd.kind.length); // (how far under the ground its foot goes, in half metres)
    for (let j = 0; j < A.length; j += 3) {
      if (j % 1536 === 1533) yield;
      const f = A[j] * 3, x = pos[f], z = pos[f + 2];
      const w = wet(x, z) ? 10 : pos[A[j + 1] * 3 + 1] - gnd(x, z) > 1 ? 1 : 0; // (well under the water: the ground's own height is still the quay's there)
      if (w) wall[A[j]] = w;
    }
    const by = wall.slice(), quay = new Set();
    for (let j = 0; j < A.length; j += 3) {
      const f = A[j], p = A[j + 2];
      // (a quay's only next to it: the worker puts points where the water starts)
      const far = (pos[f * 3] - pos[p * 3]) ** 2 + (pos[f * 3 + 2] - pos[p * 3 + 2]) ** 2 > 9, a = far && wall[p] > 1 ? 0 : wall[p], b = far && wall[f] > 1 ? 0 : wall[f];
      by[f] = Math.max(by[f], a); by[p] = Math.max(by[p], b);
    }
    for (let j = 0; j < A.length; j += 3) {
      if (j % 1536 === 1533) yield;
      const f = A[j] * 3, p = A[j + 2] * 3, e = A[j + 1] * 3, g = gnd(pos[f], pos[f + 2]), w = by[A[j]];
      pos[f + 1] = Math.min(pos[e + 1] - 0.01, g - 0.08);
      if (w) {
        const edge = pos[e] + ',' + pos[e + 2];
        pos[f + 1] = Math.min(pos[e + 1] - 1.5, g - w / 2);
        for (const c of [0, 2]) pos[f + c] = pos[e + c] + (pos[f + c] - pos[e + c]) * 0.03;
        // (over water a quay wall of stone, the depth under its top for the coping; over a drop plain concrete)
        mark(A[j]); mark(A[j + 1]);
        rd.kind[A[j]] = rd.kind[A[j + 1]] = w > 1 ? 6 : 4;
        if (w > 1) { rd.mg[A[j] * 2 + 1] = pos[e + 1] - pos[f + 1]; quay.add(edge); }
        continue;
      }
      if (p === f || by[A[j + 2]]) continue;
      let dip = 0;
      for (const u of [0.25, 0.5, 0.75]) dip = Math.max(dip, pos[p + 1] + (pos[f + 1] - pos[p + 1]) * u + 0.03 - gnd(pos[p] + (pos[f] - pos[p]) * u, pos[p + 2] + (pos[f + 2] - pos[p + 2]) * u));
      if (dip > 0) { dip = Math.min(dip, 0.6); pos[f + 1] -= dip; pos[p + 1] -= dip; }
    }
    // the pavement along a quay ends in a row of coping stones: its outer edge says so (mg.y: how wide the pavement is)
    if (quay.size) for (let i = 0; i < rd.kind.length; i++) {
      if (i % 40000 === 39999) yield;
      if (rd.kind[i] === 3 && rd.uv[i * 2] > 1 && quay.has(pos[i * 3] + ',' + pos[i * 3 + 2])) { mark(i); rd.mg[i * 2 + 1] = rd.uv[i * 2]; }
    }
  }

  // info: lat, lon, agl, and the view's aerial perspective (fog colour and density) and sky colours
  update(dt, info, camPos, day) {
    // (a phone's frames leave nothing of a sixtieth of a second, and at 15 a second the least there was, 1.5 ms, came to 25 ms
    // of building in a second: passages by Shibuya station were not there after four minutes. So the least is a share of
    // the frame as long as it really is)
    this.span = (this.span ?? 16) * 0.92 + Math.min(120, dt * 1000) * 0.08;
    this.least = THREE.MathUtils.clamp(this.span * (this.paced ?? 0.15), 1.5, 9);
    this.till = performance.now() + (this.view.loading ? 100 : this.filling ? 14 : THREE.MathUtils.clamp(15 - (this.view.app?.work || 0), this.least, 7)); // (what is built for the city in this frame, all of it together: what the rest of the frame leaves of a sixtieth of a second)
    this.buildMs = 0; // (what that came to)
    this.surfBudget = this.view.loading ? 40 : 5; // milliseconds for the surface indexes this frame (see surfIndex)
    this.U.uSeason.value.copy(season(info.lat)); // (before any tile builds: the trees take their colours from it)
    if (this.leaving?.length) this.seeOff();
    this.uCam.value.copy(camPos);
    const night = 1 - day;
    this.U.uNight.value = signFrame(this.U, night);
    this.U.uTime.value = performance.now() / 1000;
    this.U.uUk.value = info.lon > -8.2 && info.lon < 1.9 && info.lat > 49.9 && info.lat < 58.7 ? 1 : 0;
    if (info.hour != null) this.U.uShut.value = SHUT.v = shutShare(info.hour); // (the shops' hours)
    if (info.wet != null) this.U.uWet.value = info.wet;
    if (this.view.app?.renderer) updateCarEnv(this.view.app.renderer, this.U, performance.now() / 1000); // what car paint and glass reflect
    this.railCuts.update(camPos);
    this.roadTunnels.update(camPos, this.view.walk.active ? this.view.walk.pos : this.view.drive.active ? this.view.drive.car.pos : null);
    this.cuts.update();
    this.landmarks.update(dt, info.lat, info.lon, night, info.hour);
    this.plateau.update(dt, info.lat, info.lon, info.hour);
    this.rail.update(dt, info, camPos);
    this.U.uAmb.value.setRGB(0.03 + 0.37 * day, 0.035 + 0.365 * day, 0.06 + 0.43 * day); // a cool violet-blue fill: shadows read blue, never black
    if (info.fog) this.U.uFog.value.copy(info.fog);
    if (info.fogK != null) this.U.uFogK.value = info.fogK;
    if (info.skyZ) this.U.uSkyZ.value.copy(info.skyZ);
    if (info.skyH) this.U.uSkyH.value.copy(info.skyH);
    this.props.setNight(night);
    for (const m of this.signMats) m.emissiveIntensity = 0.15 + 0.9 * night;
    const on = info.agl < SHOW_AGL;
    this.group.visible = on;
    if (!on) return;
    this.ensureWorker();
    // (a phone in the streets: 3 x 3 tiles, ~6 km of city, the far ones hidden past tileFar)
    const K = info.agl < NEAR_AGL && !(lean() && info.agl < 700) ? 2 : 1;
    const fx = ((info.lon + 180) / 360) * N;
    const l = THREE.MathUtils.clamp(info.lat, -85, 85) * (Math.PI / 180);
    const fy = ((1 - Math.log(Math.tan(l) + 1 / Math.cos(l)) / Math.PI) / 2) * N;
    const cx = Math.floor(fx), cy = Math.floor(fy);
    this.goes(fx, fy, this.tileSize(cy));
    const phoneStreet = lean() && info.agl < 700;
    const want = new Set(), near = new Set();
    const queue = [];
    for (let dy = -K; dy <= K; dy++) for (let dx = -K; dx <= K; dx++) {
      const y = cy + dy, x = (((cx + dx) % N) + N) % N;
      if (y < 0 || y >= N) continue;
      const key = `${x}/${y}`;
      // (a phone in the streets: the ring's tiles past the drawn distance are not kept at all, memory is its limit)
      if (phoneStreet && Math.hypot(Math.max(0, Math.abs(fx - (cx + dx + 0.5)) - 0.5), Math.max(0, Math.abs(fy - (y + 0.5)) - 0.5)) * this.tileSize(y) > reach().keep + (this.tiles.has(key) ? 200 : 0)) continue; // (one that is there stays a little longer: up and down its edge, it was fetched each time)
      want.add(key);
      if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) near.add(key);
      let t = this.tiles.get(key);
      const edge = Math.hypot(Math.max(0, Math.abs(fx - (cx + dx + 0.5)) - 0.5), Math.max(0, Math.abs(fy - (y + 0.5)) - 0.5)) * this.tileSize(y);
      if (!t) { t = { key, x, y, state: 'new', mesh: null, origin: null, hz: -1 }; this.tiles.set(key, t); }
      t.used = performance.now(); t.ring = Math.hypot(dx, dy); t.edge = edge; // (metres from you to the nearest of it)
      if (t.state === 'new' || (t.state === 'error' && performance.now() > t.retryAt)) queue.push({ t, d: edge + t.ring });
    }
    queue.sort((a, b) => a.d - b.d);
    // (one that has come takes eighty megabytes until it is built: those far off are sent for as the ones before them are)
    let stock = 0;
    for (const t of this.tiles.values()) if (t.state === 'ready' && !t.mesh && t.data) stock++;
    for (const { t } of queue) {
      if (this.inflight >= (lean() ? 2 : MAX_INFLIGHT)) break;
      if (t.ring > 1.5 && stock + this.inflight >= 2) continue; // (only those: two from further off, lying ready behind the loading picture, kept the last of the nine from ever being sent for)
      const id = this.nextId++;
      this.jobs.set(id, { key: t.key });
      this.inflight++;
      t.state = 'loading';
      this.worker.postMessage({ id, z: Z, x: t.x, y: t.y, S: this.tileSize(t.y) });
    }
    this.wantNear = near;
    // build (one per frame: they're big) and keep placement current with the floating origin
    // (behind the loading screen, or with no street under you yet, as fast as it goes. Not whenever a tile near you is
    // missing: a phone keeps only the nearest, so every tile it drove toward was built that way, 120 ms a frame)
    const here = this.tiles.get(`${((cx % N) + N) % N}/${cy}`);
    this.hereIn = !!here?.mesh || here?.state === 'empty' || here?.state === 'error'; // (a walking drop waits for this: a neighbour tile in first set you down in a street of its own)
    this.filling = !!this.view.loading || !here?.mesh;
    if (!this.view.loading) this.since = 0; else this.since ||= performance.now();
    // (a tile across the city gives way to what still has to be set out round you)
    const t0 = performance.now();
    this.room = this.view.loading || this.filling || (this.view.app?.work || 0) < 11;
    // (on a phone in every other frame: one step of it is more than the frame has to spare)
    // (and there the station under you comes before the streets of the next square)
    this.rail.first = lean() && !this.room && !!here && this.rail.job?.t === here && this.building?.t !== here;
    if (!this.rail.first && (this.room || !this.rail.job || !this.rail.tick) && (this.room || !lean() || this.least > 4 || (this.phoneTurn = !this.phoneTurn))) this.runBuild(this.share(this.view.app?.shaders.closing ? 12 : this.view.loading ? (this.building?.t.edge > CLOSE && this.propsLeft ? 30 : 90) : this.filling ? 12 : this.unhurried() ? Math.max(2.5, this.least / 2) : Math.max(5, this.least)));
    this.buildMs += performance.now() - t0;
    this.mendEdges(want, near);
    let built = !!this.building, slimmed = false;
    this.turn = (this.turn || 0) + 1;
    for (const key of [...want].sort((a, b) => { const p = this.tiles.get(a), q = this.tiles.get(b); return p.edge - q.edge || p.ring - q.ring; })) {
      const t = this.tiles.get(key);
      if (t.state !== 'ready' && t.state !== 'built' && !t.mesh) continue; // (a slim tile being fetched again keeps its mesh, placed)
      if (lean() && !t.mesh && t !== here && this.survey(t)) continue;
      const canBuild = t.state === 'ready' || t.state === 'built';
      // build when the terrain under it is at full detail; re-drape if it was built on coarser heights. (The coarsest
      // under any of its corners, edges or middle: a street tile can straddle terrain tiles, and draped on a coarser
      // neighbour's heights that strip kept the old ground, the streets standing a metre or more off it)
      // (a tile that stands is asked about a few times a second, in turn: this is most of what a settled city costs)
      // (one to be built again, its ground having changed, at once: waiting its turn, new tiles always came first, and
      // Shibuya station's passages stood in the street for most of a minute)
      // (and so are the ones round you while they lie on coarser ground than there is: the ground changes at once, and the
      // streets stood over it or under it until their turn came)
      // (and behind the loading picture nothing across the city, while what is round you still has to be built)
      const ask = canBuild && !built && (near.has(key) || !this.view.loading) && (t.state === 'ready' || t.hz < 0 || (t.hz < 14 && t.ring < 1.6) || (this.turn + t.x + t.y * 5) % 12 === 0);
      let hz = ask ? Infinity : -1;
      if (ask) for (const v of [0.02, 0.5, 0.98]) for (const u of [0.02, 0.5, 0.98]) hz = Math.min(hz, this.view.heightZoom(latOfRow(t.y + v), lonOfCol(t.x + u)));
      if (ask && this.since && performance.now() - this.since < 24000 && this.plateau.overlaps({ s: latOfRow(t.y + 1), n: latOfRow(t.y), w: lonOfCol(t.x), e: lonOfCol(t.x + 1) }, true)) continue; // (behind the loading picture, and not for ever: built before it came, all of them were built again)
      if (ask && (t.state === 'ready' || hz > t.hz) && hz >= Math.min(13, this.view.zc || 13)) {
        if (t.slim) { t.slim = false; t.state = 'new'; } // (its drawing data was let go: fetched again, the old mesh shown meanwhile)
        else { this.building = { t, data: t.data, run: this.buildSteps(t, hz) }; built = true; }
      }
      if ((t.railLater || t.plain) && t.mesh && t.state === 'built' && this.railNear(t)) { t.railLater = t.plain = false; t.hz = -1; } // (you come near: once more, with its railway and all that is only seen from close by)
      if (t.mesh && t.origin !== this.view.origin) this.place(t);
      if (t.mesh && !t.slim && !t.cutWait && !t.mend && t.state === 'built' && t.hz >= 14 && !slimmed && (!this.view.loading || this.settled(t, near))) { slimmed = true; this.slim(t); } // (one a frame)
    }
    this.updateUrban(cx, cy);
    // drop meshes that left the ring; forget their data a while later
    let nb = 0, nt = 0, loading = 0, propsBuilt = false, tubesBuilt = false, propsWant = 0, propsHave = 0, kitBuilt = 0;
    // how far detail is drawn, by quality (phones default to HIGH): small street furniture (bikes, bins, cones,
    // signs: under 2.5 m) only near you, and at street level the farthest building tiles not at all
    const q = this.view.app?.quality || 'ultra';
    const smallFar = q === 'ultra' ? 330 : q === 'high' ? 250 : lean() ? 120 : 200;
    const propFar = q === 'ultra' ? PROP_FAR + 177 : q === 'high' ? 430 : lean() ? 240 : 330;
    const hqFar = q === 'ultra' ? 380 : q === 'high' ? 300 : q === 'mobile' ? 160 : 0; // (cells are 400 m: the camera's own cell and its neighbours' near halves)
    const roadFar = Math.max(q === 'mobile' || q === 'low' ? 1000 : q === 'ultra' ? 1800 : 1200, info.agl * 40); // (the streets of the squares further off: behind the city)
    const tileFar = info.agl < 700 ? (q === 'ultra' ? Infinity : q === 'high' ? 4000 : lean() ? reach().far : 2800) : Infinity;
    // (which cells of street furniture show hardly changes from one frame to the next: gone through when you have moved
    // a metre or so, and otherwise a few times a second, for what was built meanwhile)
    const moved = !this.cellCam || this.cellCam.distanceToSquared(camPos) > 1.5 || this.cellOrg !== this.view.origin || this.turn % 10 === 0;
    if (moved) { (this.cellCam ||= new THREE.Vector3()).copy(camPos); this.cellOrg = this.view.origin; }
    for (const [key, t] of this.tiles) {
      if (t.state === 'loading') loading++;
      if (t.surf && t.ring > 1.9 && performance.now() - t.surfAt > 20000) t.surf = null; // (nothing stands out there: the railway's stairs asked once)
      if (want.has(key)) {
        if (t.mesh) {
          nt++; nb += t.data.b?.count || 0;
          const c = t.mesh.position, S = t.S || 2000, dx = camPos.x - (c.x + S / 2), dz = camPos.z - (c.z + S / 2), d2 = dx * dx + dz * dz;
          t.mesh.visible = Math.hypot(Math.max(0, Math.abs(dx) - S / 2), Math.max(0, Math.abs(dz) - S / 2)) < tileFar;
          // the roads' and buildings' squares (meshCells.js): down in the streets a road past a couple of kilometres is
          // behind the city, and the sun's shadows reach only the blocks round you
          // (a tile well away from you draws its squares as one: joinCells)
          const edge = Math.hypot(Math.max(0, Math.abs(dx) - S / 2), Math.max(0, Math.abs(dz) - S / 2)), whole = edge > WHOLE_FAR, far = edge > TALL_FAR && info.agl < 60 && q !== 'ultra';
          const all = moved || t.shownOf !== t.mesh || t.shownN !== t.mesh.children.length;
          if (all) { t.shownOf = t.mesh; t.shownN = t.mesh.children.length; }
          if (all) for (const m of t.mesh.children) {
            if (m.userData.tall) { m.visible = whole && far; continue; }
            if (m.userData.whole) { m.visible = whole && !(far && m.userData.short) && (!Array.isArray(m.material) || edge < roadFar); continue; }
            if (m.userData.hallCut) { m.visible = m.material === this.wallMat || edge < 600; continue; } // (the ceilings and sides of the ways through its buildings: nothing to see from across the city)
            const K = m.userData.cell;
            if (!K) continue;
            if (m.userData.joined) { m.visible = !whole; if (whole) continue; }
            const kd = Math.hypot(camPos.x - c.x - K[0], camPos.z - c.z - K[1]) - K[2];
            if (Array.isArray(m.material)) m.visible = kd < roadFar;
            else m.castShadow = kd < 700;
          }
          const near = info.agl < 700 && d2 < (S * 1.2) ** 2;
          // the kerb kit's cells near you (from their nearest edge): built a few a frame, let go of well behind you
          if (t.kit) for (const kc of t.kit.cells) {
            const kd = near ? Math.hypot(Math.max(0, Math.abs(camPos.x - c.x - kc.x) - KIT_CELL / 2), Math.max(0, Math.abs(camPos.z - c.z - kc.z) - KIT_CELL / 2)) : Infinity;
            if (kd < smallFar) {
              propsWant++; // (the loading screen waits for these too: loadState)
              if (kc.mesh === null && kitBuilt < 3) { kitBuilt++; kc.mesh = kitCell(t.data.rd.kit, t.roadY, kc, this.kitMat, t.kit.drop) || false; if (kc.mesh) {
                // (the first of all once its shader is made: EarthView.madeReady)
                const m = kc.mesh, g = t.mesh;
                if (this.kitMade || !this.view.madeReady) g.add(m); else this.view.madeReady(m).then(() => { this.kitMade = true; if (kc.mesh === m && t.mesh === g) g.add(m); });
              } }
              if (kc.mesh !== null) propsHave++;
              if (kc.mesh) kc.mesh.visible = true;
            } else if (kc.mesh && kd > smallFar + 150) { t.mesh.remove(kc.mesh); kc.mesh.geometry.dispose(); kc.mesh = null; }
            else if (kc.mesh) kc.mesh.visible = false;
          }
          if (near && !t.props && !propsBuilt && !t.cutWait) { propsBuilt = true; this.runProps(t, this.share(this.view.loading ? 90 : 5)); }
          if (near && t.edge < CLOSE) { propsWant++; if (t.props) propsHave++; } // (for the drop's loading screen: loadState)
          if (t.props) {
            const cells = near && (moved || !t.props.visible || t.cellsOf !== t.props);
            t.props.visible = near;
            // only the cells of street furniture around you are drawn (millions of triangles otherwise)
            if (cells) t.cellsOf = t.props;
            if (cells) for (const cg of t.props.children) {
              const cc = cg.userData.cell;
              if (!cc) continue;
              // (the vegetation's cells, cc.half: measured from their nearest edge)
              const cd = cc.half ? Math.hypot(Math.max(0, Math.abs(camPos.x - c.x - cc.x) - cc.half), Math.max(0, Math.abs(camPos.z - c.z - cc.z) - cc.half))
                : Math.hypot(camPos.x - c.x - cc.x, camPos.z - c.z - cc.z);
              cg.visible = cd < propFar;
              // its cables' tubes: made as you come near (one cell a frame), let go behind you
              if (cg.userData.wires?.length) {
                const T = cg.userData.tubes;
                if (!T && cd < smallFar && !tubesBuilt) { tubesBuilt = true; this.props.wireTubes(cg); }
                else if (T && cd > smallFar + 100) { cg.remove(T); T.geometry.dispose(); cg.userData.tubes = null; }
              }
              if (cg.visible) for (const m of cg.children) {
                if (m.userData.small == null) { const g = m.geometry; if (!g) { m.userData.small = false; continue; } g.boundingBox || g.computeBoundingBox(); m.userData.small = g.boundingBox.max.y - g.boundingBox.min.y < 2.5; }
                let vis = !m.userData.small || cd < smallFar;
                // detailed props in the cells near you, the light kit pieces farther out
                if (m.userData.lod) vis &&= (m.userData.lod === 'near') === (cd < (m.userData.lodD ?? hqFar));
                m.visible = vis;
              }
            }
            // fire escapes, balconies, AC units and window boxes on the walls around you
            if (near) (this.facade ||= Object.assign(new FacadeKit(this.props.mat, () => this.view.app?.quality, this.props.glowMat, (tt, x, z) => { const S = tt.S || this.tileSize(tt.y); return this.ground(tt.x, tt.y, x / S, z / S); }), { ivyMat: this.props.ivy(), open: (tt, x, z, y) => this.rail.hallIn(tt, x, z, y) })).update(t, camPos.x - c.x, camPos.z - c.z, info.agl);
            else this.facade?.drop(t);
          }
          if (t.props && (d2 > (S * 1.9) ** 2 || info.agl > 3000)) this.dropProps(t);
        }
        continue;
      }
      if (t.mesh) { this.unbuild(t); if (t.state === 'built') t.state = 'ready'; t.hz = -1; this.roadVer = (this.roadVer || 0) + 1; }
      if (t.slim && t.state !== 'loading') { this.tiles.delete(key); t.data = null; continue; } // (its drawing data is gone: fetched afresh if you come back)
      if (t.state !== 'loading' && performance.now() - t.used > (lean() ? 4000 : 60000)) { this.tiles.delete(key); t.data = null; }
    }
    Object.assign(this.info, { tiles: nt, buildings: nb, loading });
    const st = this.cities.update(info, camPos); // (the loading screen waits for these too)
    this.propsLeft = propsWant > propsHave;
    this.propsWant = propsWant + st.want; this.propsHave = propsHave + st.have;
    this.updateSigns(dt, camPos, info.agl);
  }

  // BEHIND THE LOADING PICTURE a tile may be built again as its neighbours come in, and one that had let go of its data was
  // fetched all over. So they all kept it until you landed, 130 MB each, a third of the most a city ever took. Once those
  // round it stand, and their railways with them, nothing asks for it again
  settled(t, near) {
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const k = `${(((t.x + dx) % N) + N) % N}/${t.y + dy}`, n = near.has(k) && this.tiles.get(k);
      if (!n || n.state === 'empty' || n.state === 'error') continue;
      if (!n.mesh || n.hz < 14 || n.cutWait || n.mend || this.building?.t === n || this.survey(n)) return false;
    }
    return !this.plateau.overlaps({ s: latOfRow(t.y + 1), n: latOfRow(t.y), w: lonOfCol(t.x), e: lonOfCol(t.x + 1) }, true); // (a surveyed square on its way changes the ground)
  }
  // Memory. A tile built on the finest terrain is never re-draped, so the per-vertex data only the
  // GPU reads (normals, colours, UVs, facade and road attributes: most of a city's ~1 GB) is let go once it is on the
  // GPU. Positions, indices and everything the game queries (outlines, lines, roof heights) stay.
  slim(t) {
    t.slim = true;
    t.mesh.traverse((o) => {
      if (!o.isMesh || !(o.material === this.wallMat || o.material?.[0] === this.roadMat)) return; // (not a station's name boards, which share one box)
      for (const [k, a] of Object.entries(o.geometry.attributes)) if (k !== 'position' && a.array) letGo(a);
      if (o.geometry.index?.array) letGo(o.geometry.index); // (the streets' own list of them stays in rd.idx)
    });
    const { b, rd } = t.data;
    // (of the buildings' points only the roofs' are asked for again, by whoever stands on one)
    const W = b && t.mesh.children.find((m) => m.material === this.wallMat && !m.userData.cellOf)?.geometry.attributes.position;
    if (W?.array) { b.roof = roofsOf(W.array, b); letGo(W); if (t.surf) t.surf.mesh = null; }
    this.view.app?.sending?.unseen(t.mesh);
    // (and what only a rebuild would want: a tile let go like this is fetched afresh for that)
    const spent = [];
    if (b) for (const k of ['pos', 'nrm', 'uv', 'col', 'fac', 'samples', 'sampleOff']) { spent.push(b[k]); b[k] = null; }
    if (rd?.rise || rd?.drop) { const n = t.roadY ? t.roadY.length / 3 : 0, F = (rd.feet = new Uint8Array(n)); for (let v = 0; v < n; v++) F[v] = rd.rise?.[v] > 0.02 || (rd.drop && rd.drop[v] < 0.4) ? 0 : 1; } // (which points stay on the ground: a neighbour built later still brings the road's edge to its own, meetEdge)
    // (what the feet still ask of them, in as few bytes as it takes; of the buildings only the roofs)
    if (b) {
      if (b.roof) b.bid = b.idx = null;
      else { if (b.count < 65536) b.bid = Uint16Array.from(b.bid); b.idx = b.idx.slice(b.wallCount); }
      b.wallCount = 0;
    }
    if (t.open) rd.idx = rd.kind = null; // (the streets with their stairs cut in stand for them: surfSteps)
    else if (rd?.kind) rd.kind = Uint8Array.from(rd.kind);
    if (rd) for (const k of ['pos', 'geo', 'uv', 'rd', 'jn', 'mg', 'rise', 'riseC', 'drop', 'deck', 'crossings', 'items0']) { spent.push(rd[k]); rd[k] = null; }
    // (what the meshes still hold goes by itself once it is on the card)
    // (and some of what is kept is the same numbers under another name: the plants are, where none was taken out)
    const held = new Set(), keep = (o, d) => { if (ArrayBuffer.isView(o)) held.add(o.buffer); else if (o && typeof o === 'object' && !o.isObject3D && d < 3) for (const v of Object.values(o)) keep(v, d + 1); };
    for (const o of [b, rd, t.roadY, t.open, t.surf, t.bank, t.fill, t.base, t.rise]) keep(o, 0);
    t.mesh.traverse((o) => { if (o.geometry) for (const a of [o.geometry.index, ...Object.values(o.geometry.attributes)]) if (a?.array) held.add(a.array.buffer); });
    for (const a of spent) if (ArrayBuffer.isView(a) && !held.has(a.buffer)) giveBack(a);
  }

  // a tile's mesh, and all that was made from it, gone. (All of it: a train's last stop, a car's road or a station's list
  // of stops may still point at the tile, and through it held everywhere you had been, 80 MB a district)
  unbuild(t) {
    this.facade?.drop(t);
    this.group.remove(t.mesh); this.dispose(t.mesh);
    t.mesh = t.props = t.kit = t.roads = t.paths = t.rail = t.rails = t.cols = t.lift = t.surf = t.surfJob = t.roadY = t.open = t.bank = t.fill = t.base = t.rise = t.halls = t.tun = null;
  }
  dispose(m) {
    const T = []; m.traverse((o) => { if (o.userData.tiers) T.push(o.userData.tiers); });
    for (const k of T) k.dispose();
    m.traverse((o) => {
      if (o.isInstancedMesh) o.dispose(); // instance buffers; the prop geometry itself is shared
      else o.geometry?.dispose();
      if (o.userData.sign) { o.material.map.dispose(); if (o.name === 'highway-signs') { this.signMats.delete(o.material); o.material.dispose(); } } // (its material is kept for the next ones: props.signs)
    });
  }

  place(t) {
    const p0 = this.geo.project(latOfRow(t.y), lonOfCol(t.x), { x: 0, z: 0 });
    const p1 = this.geo.project(latOfRow(t.y), lonOfCol(t.x + 1), { x: 0, z: 0 });
    t.mesh.position.set(p0.x, 0, p0.z);
    t.mesh.rotation.set(0, Math.atan2(-(p1.z - p0.z), p1.x - p0.x), 0); // local +x (east) → projected east edge
    t.origin = this.view.origin;
    { // a loose scene-space box around the tile (for the surface queries)
      const S = t.S || this.tileSize(t.y), th = t.mesh.rotation.y, c = Math.cos(th), sn = Math.sin(th);
      const cx = p0.x + (S / 2) * c + (S / 2) * sn, cz = p0.z - (S / 2) * sn + (S / 2) * c, r = S * 0.75;
      t.box = [cx - r, cx + r, cz - r, cz + r];
    }
    this.makeColliders(t);
  }

  // The drawn ground and roofs of a tile, in the tile's own metres (the scene moves under you as you travel, and an
  // index in its coordinates had to be made afresh each time: a car on a deck fell through it meanwhile): every upward-facing triangle of its road and pavement
  // ribbons and of its buildings, binned in 8 m cells. Feet and tyres then rest on exactly what is drawn (the
  // terrain-plus-a-fixed-lift estimate was up to 0.4 m off: the ribbons only follow the terrain at their own
  // vertices, and pavements sit lower than roads). Built the first time a query lands in the tile, one tile a frame.
  surfIndex(t) {
    const s = t.surf;
    t.surfAt = performance.now();
    if (s && s.mesh === t.mesh) return s;
    let J = t.surfJob;
    if (!J || J.mesh !== t.mesh) J = t.surfJob = { mesh: t.mesh, run: this.surfSteps(t) };
    // (a tile takes 50 ms and more: some milliseconds a frame, shared by the tiles that want one)
    while (this.surfBudget > 0) {
      const t0 = performance.now(), d = J.run.next().done;
      this.surfBudget -= performance.now() - t0;
      if (d) { t.surfJob = null; return t.surf; }
    }
    return s || null; // (built again on finer terrain: the last one until the new one is in)
  }
  *surfSteps(t) {
    const C = 8, mesh = t.mesh;
    const parts = [];
    for (const m of t.mesh.children) {
      if (m.userData.cellOf) continue; // (one square of a mesh already taken whole: meshCells.js)
      if (m.material === this.wallMat && t.data.b) { const b = t.data.b, R = b.roof; if (!R && !m.geometry.attributes.position.array) continue; /* (walls alone, already handed to the card) */ parts.push(R ? [R.pos, R.idx, R.bid] : [m.geometry.attributes.position.array, b.idx.subarray(b.wallCount), b.bid]); } // roofs only (they follow the walls)
      else if (m.material?.[0] === this.roadMat && t.roadY) parts.push(t.open || [t.roadY, t.data.rd.idx, null, t.data.rd.kind]); // (by its own material: a railway's blocks have several too, and each brought the tile's whole road network in once more, 59 times over in one)
    }
    let cap = 0;
    for (const [, I] of parts) cap += I.length / 3;
    const tri = new Uint32Array(cap * 3), own = new Int32Array(cap), at = new Int32Array(cap * 4); // at: the cells each lies in
    let n = 0, ci = Infinity, cj = Infinity, di = -Infinity, dj = -Infinity;
    for (const [P, I, bid, K] of parts) {
      for (let k = 0; k < I.length; k += 3) {
        if (k % 24576 === 24573) yield;
        if (K && t.bank && (t.bank[I[k]] || t.bank[I[k + 1]] || t.bank[I[k + 2]])) continue; // (cutExpress)
        if (K && K[I[k]] > 3.5 && K[I[k]] !== 5) continue; // a bridge's body (parapets, slab, columns) isn't stood on; the grass bank of a road climbing to one is
        const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3;
        const ax = P[a], ay = P[a + 1], az = P[a + 2], bx = P[b], by = P[b + 1], bz = P[b + 2], cx = P[c], cy = P[c + 1], cz = P[c + 2];
        const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
        const ny = uz * vx - ux * vz, nx = uy * vz - uz * vy, nz = ux * vy - uy * vx;
        if (ny * ny < (bid ? 0.01 : 0.09) * (nx * nx + ny * ny + nz * nz) || ny === 0) continue; // walls and steep faces aren't stood on (a mansard's steepest sides are: left out, they were holes in the roof you fell through)
        tri[n * 3] = a; tri[n * 3 + 1] = b; tri[n * 3 + 2] = c; // (where its corners are in the points: a roof's, or a street's)
        own[n] = bid ? bid[I[k]] : -1;
        const i0 = Math.floor(Math.min(ax, bx, cx) / C), i1 = Math.floor(Math.max(ax, bx, cx) / C);
        const j0 = Math.floor(Math.min(az, bz, cz) / C), j1 = Math.floor(Math.max(az, bz, cz) / C);
        at[n * 4] = i0; at[n * 4 + 1] = i1; at[n * 4 + 2] = j0; at[n * 4 + 3] = j1;
        if (i0 < ci) ci = i0; if (i1 > di) di = i1; if (j0 < cj) cj = j0; if (j1 > dj) dj = j1;
        n++;
      }
    }
    // the cells: every triangle of one after another in one list, and where each cell's begin. (An array for each cell of
    // each tile was a million objects, and the browser goes through every one each time it tidies its memory)
    const w = n ? di - ci + 1 : 0, h = n ? dj - cj + 1 : 0, off = new Uint32Array(w * h + 1);
    yield;
    for (let q = 0; q < n; q++) for (let i = at[q * 4]; i <= at[q * 4 + 1]; i++) for (let j = at[q * 4 + 2]; j <= at[q * 4 + 3]; j++) off[(i - ci) * h + j - cj + 1]++;
    for (let c = 0; c < w * h; c++) off[c + 1] += off[c];
    yield;
    const list = new Uint32Array(off[w * h]), fill = off.slice();
    for (let q = 0; q < n; q++) for (let i = at[q * 4]; i <= at[q * 4 + 1]; i++) for (let j = at[q * 4 + 2]; j <= at[q * 4 + 3]; j++) list[fill[(i - ci) * h + j - cj]++] = q;
    yield;
    t.surf = { mesh, ci, cj, w, h, off, list, tri: tri.slice(0, n * 3), own: own.slice(0, n), roofs: parts.find((q) => q[2])?.[0], streets: parts.find((q) => !q[2])?.[0] }; // (sized for every triangle; most are walls and steep faces)
  }
  // the heights of the surfaces drawn at (x, z) in a tile, for one building (bi) or the streets (bi = -1)
  // (false: not known yet)
  surfHeights(t, X, Z, bi, visit) {
    const s = this.surfIndex(t);
    if (!s) return false;
    const m = t.mesh, th = m.rotation.y, co = Math.cos(th), sn = Math.sin(th), dx = X - m.position.x, dz = Z - m.position.z;
    const x = co * dx - sn * dz, z = sn * dx + co * dz; // (in the tile)
    const i = Math.floor(x / 8) - s.ci, j = Math.floor(z / 8) - s.cj;
    if (!(i >= 0 && j >= 0 && i < s.w && j < s.h)) return true;
    if (bi < 0 && (x < -0.06 || z < -0.06 || x > t.S + 0.06 || z > t.S + 0.06)) return true; // (past its edge the street is the next tile's: trimEdges)
    const T = s.tri, V = bi < 0 ? s.streets : s.roofs, c = i * s.h + j;
    for (let q = s.off[c]; q < s.off[c + 1]; q++) {
      const ti = s.list[q];
      if (s.own[ti] !== bi) continue;
      const a = T[ti * 3], b = T[ti * 3 + 1], e = T[ti * 3 + 2], ax = V[a], az = V[a + 2], bx = V[b], bz = V[b + 2], cx = V[e], cz = V[e + 2];
      const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (Math.abs(d) < 1e-9) continue;
      const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d, l3 = 1 - l1 - l2;
      if (l1 < -1e-4 || l2 < -1e-4 || l3 < -1e-4) continue;
      visit(l1 * V[a + 1] + l2 * V[b + 1] + l3 * V[e + 1] + m.position.y, a / 3);
    }
    return true;
  }
  // The street surface drawn at (x, z) (road, pavement, path), or null off the streets. With a height hint (where the
  // feet are now): the highest one no more than a step above it (under a bridge you stay under it). Without: the one
  // nearest ref (the terrain-plus-lift estimate), so traffic and crowds keep to the level they were on.
  // is a deck so low over (x, z) that a car standing at height y would run into its edge? (streetAt goes up a step of
  // 0.6 m: in under one that comes down to that, and you were on it)
  lowDeck(x, z, y) {
    let hit = false;
    for (const t of this.tiles.values()) {
      const B = t.box;
      if (hit || !t.mesh || !t.roadY || !B || x < B[0] || x > B[1] || z < B[2] || z > B[3]) continue;
      this.surfHeights(t, x, z, -1, (h, v) => { if (h > y + 0.62 && (h < y + 1.6 || (h < y + 3.6 && t.fill?.[v]))) hit = true; }); // (fill: a ramp on its solid foot, rampFill.js)
    }
    return hit;
  }
  // is (x, z), at height y, inside a ramp's solid foot (rampFill.js)?
  inRamp(x, z, y) {
    for (const t of this.tiles.values()) {
      const B = t.box; if (!t.fill || !t.mesh || !t.roadY || !B || x < B[0] || x > B[1] || z < B[2] || z > B[3]) continue;
      let hit = false; this.surfHeights(t, x, z, -1, (h, v) => { if (t.fill[v] && h > y + 0.62 && h < y + 3.6) hit = true; });
      if (hit) return true;
    }
    return false;
  }
  streetAt(x, z, hint, ref) {
    let best = null, bd = Infinity, known = false, wait = false;
    for (const t of this.tiles.values()) {
      if (!t.mesh || !t.roadY || !t.box) continue;
      const B = t.box;
      if (x < B[0] || x > B[1] || z < B[2] || z > B[3]) continue;
      const got = this.surfHeights(t, x, z, -1, (y) => {
        if (hint != null) { if (y <= hint + 0.6 && (best == null || y > best)) best = y; }
        else { // the top layer near the estimate (a road over its pavement at a junction), else the nearest level
          const d = Math.abs(y - ref) < 0.6 ? -y : 1e3 + Math.abs(y - ref);
          if (d < bd) { bd = d; best = y; }
        }
      });
      if (got) known = true;
      else if (!wait) { // (the tile it lies in: a neighbour's index knows nothing of the roads here)
        const m = t.mesh, th = m.rotation.y, dx = x - m.position.x, dz = z - m.position.z, u = Math.cos(th) * dx - Math.sin(th) * dz, v = Math.sin(th) * dx + Math.cos(th) * dz;
        wait = u >= 0 && v >= 0 && u <= t.S && v <= t.S;
      }
    }
    return known && !wait ? best : undefined; // undefined: this part of the city isn't indexed yet (use the estimate)
  }
  // the roof drawn over (x, z) on a collider's building: its highest surface there, or null
  roofAt(b, x, z) {
    if (b.crown && insidePoly(b.crown.poly, x, z)) return b.crown.min.y; // (the deck it stands on: the screen is a wall of its own)
    if (b.roof) return b.roof(x, z); // (a PLATEAU building: its own roof triangles)
    if (!b.t?.mesh) return null;
    let top = null;
    this.surfHeights(b.t, x, z, b.bi, (y) => { if (top == null || y > top) top = y; });
    return top;
  }

  // building outlines in scene space for the on-foot controller (rebuilt whenever the tile moves)
  makeColliders(t) {
    const th = t.mesh.rotation.y, c = Math.cos(th), sn = Math.sin(th), ox = t.mesh.position.x, oz = t.mesh.position.z;
    // road centrelines in scene space (driving, races, traffic); footpaths separately (pedestrians).
    // tk/ri find the same road again after the tile moves (street life keeps references across recentres)
    const lines = t.data.rd?.lines || [];
    const toScene = (L, ri) => {
      const pts = new Float32Array(L.pts.length);
      for (let k = 0; k < pts.length; k += 2) { pts[k] = L.pts[k] * c + L.pts[k + 1] * sn + ox; pts[k + 1] = -L.pts[k] * sn + L.pts[k + 1] * c + oz; }
      return { cls: L.cls, link: L.link, hw: L.lane || L.hw, wide: L.hw, oneway: L.oneway, sw: L.sw || 0, bridge: L.bridge, rise: L.riseY || null, wall: L.wall, edge: L.edge, lanes: L.lanes, lw: L.lw, mouth: L.mouth || 0, room: L.room || null, out: L.over ? L.street : null, jx: L.jx, pave: L.bridge && L.street ? L.street.map((q) => (q.open || q.w <= 1 ? 0 : q.w)) : null, pts, tk: t.key, ri, org: this.view.origin };
    };
    t.roads = [];
    t.paths = [];
    for (const L of lines) {
      if (L.cls === 'rail' || L.cls === 'transit' || L.dead || L.shut) continue; // (shut: it ends at a tunnel there is no room for)
      const list = L.cls === 'path' || L.cls === 'track' ? t.paths : t.roads;
      list.push(toScene(L, list.length));
    }
    for (const L of t.tun?.roads || []) t.roads.push(Object.assign(toScene(L, t.roads.length), { tunnel: L.tunnel })); // (roadTunnels.js)
    this.roadVer = (this.roadVer || 0) + 1;
    // solid street furniture for vehicles: trunks, lamp posts, utility poles, signal posts, hydrants, vending machines
    // and planters, as small octagons in the same form as the building colliders (cars hit them; walkers don't)
    // (none in a surveyed zone, where the map's furniture and columns aren't drawn: they'd be invisible walls)
    t.posts = new Map(); // (made a cell at a time where something looks: postCell)
    t.rails = null; // (made when a car comes near: deckRails)
    t.cols = null; // (the buildings' outlines: made when something first looks for one near this tile, buildingCols)
  }
  // the walls a raised railway or road stands between (bankWalls.js), in scene space
  bankCols(t) {
    const m = t.mesh, c = Math.cos(m.rotation.y), sn = Math.sin(m.rotation.y), ox = m.position.x, oz = m.position.z, oy = m.position.y, out = [], S = t.S, Z = this.plateau;
    const to = (x, z) => [x * c + z * sn + ox, -x * sn + z * c + oz], past = (x, z) => x < 0 || z < 0 || x > S || z > S, gnd = (x, z) => this.ground(t.x, t.y, x / S, z / S), W = []; // (past the tile's edge it is the next tile's)
    const F = this.zoneFrame(t, S); // (Shibuya's JR station stands under its tracks: no bank there)
    for (const L of t.data.rd?.lines || []) {
      if (!L.bank || L.dead || L.shut) continue;
      const rail = L.cls === 'rail' || L.cls === 'transit'; // (a surveyed square's streets are the survey's own, its railways the map's)
      W.push(...bankWalls(L, gnd, (x, z) => past(x, z) || (!rail && Z.insideSurvey(...to(x, z))) || (rail && F && JrPlan.onDeck(F.x(x), F.s(z), 3))));
    }
    if (!W.length) return out;
    const ways = t.data.rd.lines.filter((L) => L.cls !== 'rail' && L.cls !== 'transit' && !L.dead && !L.shut).map((L) => ({ pts: L.pts, rise: L.riseY, hw: L.hw }));
    for (const [x0, z0, x1, z1, lo, hi] of openings(W, ways, gnd)) {
      const poly = wallPoly(...to(x0, z0), ...to(x1, z1)), top = hi + oy;
      out.push({ kind: 'solid', bank: true, poly, open: this.hall ||= (x, z, y) => this.rail.hallAt(x, z, y), roof: () => top, min: new THREE.Vector3(Math.min(poly[0], poly[2], poly[4], poly[6]), lo + oy, Math.min(poly[1], poly[3], poly[5], poly[7])), max: new THREE.Vector3(Math.max(poly[0], poly[2], poly[4], poly[6]), top, Math.max(poly[1], poly[3], poly[5], poly[7])), t });
    }
    return out;
  }
  buildingCols(t) {
    const b = t.data.b, banks = this.bankCols(t);
    if (!b?.fpOff || !t.base) return banks;
    const th = t.mesh.rotation.y, c = Math.cos(th), sn = Math.sin(th), ox = t.mesh.position.x, oz = t.mesh.position.z, out = new Array(b.fpH.length);
    for (let i = 0; i < out.length; i++) {
      const o = b.fpOff[i], poly = new Float32Array(b.fpOff[i + 1] - o);
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let k = 0; k < poly.length; k += 2) {
        const rx = b.fpXZ[o + k], rz = b.fpXZ[o + k + 1], x = rx * c + rz * sn + ox, z = -rx * sn + rz * c + oz;
        poly[k] = x; poly[k + 1] = z;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z;
      }
      const base = t.base[i];
      out[i] = { kind: 'solid', poly, open: this.hall ||= (x, z, y) => this.rail.hallAt(x, z, y), min: new THREE.Vector3(x0, base + (b.fpMin[i] || -4), z0), max: new THREE.Vector3(x1, base + b.fpH[i], z1), t, bi: i };
    }
    const crowns = this.crownCols(b.crowns, out, (rx, rz) => [rx * c + rz * sn + ox, -rx * sn + rz * c + oz]);
    return banks.length || crowns.length ? out.concat(crowns, banks) : out;
  }
  // the screen round the plant on a tower's roof (osmWorker.js), set back from its edge: a wall you climb like any other, with
  // a top to stand on. As a part of the tower's own collider it was a step in the roof, far too high to take
  crownCols(C, cols, to) {
    const out = [];
    for (let i = 0; i < (C?.length || 0); i += 4 + C[i + 3] * 2) {
      const T = cols[C[i]], n = C[i + 3], poly = new Float32Array(n * 2), box = new THREE.Box2(), q = new THREE.Vector2(); if (!T || T.max.y - T.min.y < 20) continue; // (taken away since: hallCut.js)
      for (let k = 0; k < n; k++) { const [x, z] = to(C[i + 4 + k * 2], C[i + 5 + k * 2]); poly[k * 2] = x; poly[k * 2 + 1] = z; box.expandByPoint(q.set(x, z)); }
      const y0 = T.max.y + C[i + 1], y1 = T.max.y + C[i + 2];
      out.push(T.crown = { kind: 'solid', poly, roof: () => y1, min: new THREE.Vector3(box.min.x, y0, box.min.y), max: new THREE.Vector3(box.max.x, y1, box.max.y), t: T.t, bi: T.bi });
    }
    return out;
  }

  // does everything within r metres of you stand: the streets and buildings of each tile there, and a surveyed square's? (a drop
  // comes down when it does. Not what a phone leaves out under the survey, nor a tile that could not be had)
  settled(r) {
    if (!this.hereIn || this.building?.t.edge < r) return false;
    for (const t of this.tiles.values()) if (this.wantNear?.has(t.key) && t.edge < r && !t.mesh && t.state !== 'empty' && t.state !== 'error' && !(lean() && this.survey(t))) return false;
    return this.plateau.settled(r);
  }

  // nearest point on a drivable road to (x, z): { x, z, dx, dz (unit, along the line), road, i, d } or null
  // skip(r): roads to leave out
  nearestRoad(x, z, maxD = 400, minHw = 2.4, paths = false, skip = null) {
    let best = null, bd = maxD * maxD;
    for (const t of this.tiles.values()) {
      if (!t.mesh || !t.roads) continue;
      for (const r of paths ? t.paths : t.roads) {
        if (r.hw < minHw || (r.tunnel && !this.roadTunnels.inside) || skip?.(r)) continue; // (the street's own, unless you are down in a tunnel)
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

  // is (x, z) out in the traffic: on any road's carriageway?
  inTraffic(x, z) {
    for (const t of this.tiles.values()) {
      const B = t.box;
      if (!t.mesh || !t.roads || !B || x < B[0] || x > B[1] || z < B[2] || z > B[3]) continue;
      for (const r of t.roads) if (r.tunnel !== 'tube') for (let k = 0, P = r.pts; k + 3 < P.length; k += 2) {
        const ex = P[k + 2] - P[k], ez = P[k + 3] - P[k + 1], u = Math.max(0, Math.min(1, ((x - P[k]) * ex + (z - P[k + 1]) * ez) / (ex * ex + ez * ez || 1)));
        if ((x - P[k] - ex * u) ** 2 + (z - P[k + 1] - ez * u) ** 2 < r.hw * r.hw) return true;
      }
    }
    return false;
  }

  // the deck of a raised road at (x, z) no more than a step above hint, by its line, or null: until the tile is indexed
  // (else whatever stood on a viaduct fell to the street)
  deckGuess(x, z, hint) {
    let y = null;
    const r = this.nearestRoad(x, z, 12, 2.4, false, (q) => !q.rise);
    if (r && r.d < r.road.hw + 0.6 && this.riseOn(r.road, r.i, r.u) > 1) y = this.roadHeightAt(r) - 0.3;
    return y != null && y <= hint + 1 && y > hint - 3 ? y : null;
  }

  // ROAD_LIFT on a road or path at (x, z), a kerb more on a pavement, else 0: about where the street is drawn, until the
  // tile is indexed (streetAt). The candidate lines near the query point are
  // cached and refreshed when the point moves on, so this is cheap enough to call per wheel per frame.
  surfaceLift(x, z) {
    // a uniform grid of road and path segments (24 m cells) for each tile, made the first time something stands in it.
    // (It was a single 40 m cache: a crowd spread over a block missed it on nearly every call and rescanned every
    // road of every tile, 0.7 ms a call, 40 ms a frame in Shibuya. Then one grid of the whole ring, made afresh for
    // every tile that arrived: 75 to 130 ms each.)
    const key = (Math.floor(x / 24) + 32768) * 65536 + (Math.floor(z / 24) + 32768);
    let up = 0;
    for (const t of this.tiles.values()) {
      const B = t.box;
      if (!t.mesh || !t.roads || !B || x < B[0] || x > B[1] || z < B[2] || z > B[3]) continue;
      const c = (t.lift?.roads === t.roads ? t.lift : (t.lift = this.liftGrid(t))).map.get(key);
      if (!c) continue;
      for (let k = 0; k < c.length; k += 6) {
        const ax = c[k], az = c[k + 1], ex = c[k + 2], ez = c[k + 3];
        let u = ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez); u = u < 0 ? 0 : u > 1 ? 1 : u;
        const d2 = (x - ax - ex * u) ** 2 + (z - az - ez * u) ** 2;
        if (d2 < c[k + 5]) return ROAD_LIFT; // (a road wins over the pavements it crosses)
        if (d2 < c[k + 4]) up = ROAD_LIFT + KERB;
      }
    }
    return up;
  }
  liftGrid(t) {
    const S = 24, map = new Map();
    for (const list of [t.roads, t.paths]) for (const r of list || []) {
      if (r.tunnel) continue;
      const P = r.pts, w = r.hw + r.sw + 0.05, own = r.sw ? r.hw ** 2 : w * w;
      for (let k = 0; k + 3 < P.length; k += 2) {
        const ax = P[k], az = P[k + 1], bx = P[k + 2], bz = P[k + 3];
        if ((bx - ax) ** 2 + (bz - az) ** 2 < 1e-4) continue;
        const x0 = Math.floor((Math.min(ax, bx) - w) / S), x1 = Math.floor((Math.max(ax, bx) + w) / S);
        const z0 = Math.floor((Math.min(az, bz) - w) / S), z1 = Math.floor((Math.max(az, bz) + w) / S);
        for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
          const key = (i + 32768) * 65536 + (j + 32768), c = map.get(key);
          if (c) c.push(ax, az, bx - ax, bz - az, w * w, own); else map.set(key, [ax, az, bx - ax, bz - az, w * w, own]);
        }
      }
    }
    return { roads: t.roads, map };
  }

  // how far a road is raised above the draped street at point i + u of its centreline (bridges, the roads up to them)
  riseOn(r, i, u = 0) {
    const R = r?.rise;
    if (!R) return 0;
    const a = R[Math.min(i, R.length - 1)], b = R[Math.min(i + 1, R.length - 1)];
    return a + (b - a) * u;
  }
  // a height hint for standing on the road nearestRoad found (its deck, on a bridge; the street under one, otherwise)
  // for the drop's loading screen: of the street tiles round you (the 3 x 3 nearest), how many have their map data
  // (the worker's done) and how many are built (streets, pavements and buildings in the scene); a tile with nothing
  // on it, or that failed, counts as done
  loadState() {
    let n = 0, data = 0, built = 0;
    const props = this.propsWant ? this.propsHave / this.propsWant : 0;
    for (const key of this.wantNear || []) {
      const t = this.tiles.get(key);
      if (t?.edge > CLOSE && this.since && performance.now() - this.since > PATIENCE) continue; // (it comes in while you play)
      n++;
      if (!t) continue;
      if (t.state === 'error' || t.state === 'empty') { data++; built++; continue; }
      if (t.state === 'ready' || t.state === 'built' || t.mesh) data++;
      // (not one still standing on ground that has changed since, or on coarser ground than has come in)
      // (one further off that only waits to be matched to its neighbour's bridges will do)
      if (t.mend && t.edge <= CLOSE) continue; // (nor one to be built once more for its neighbours: again)
      if (t.mesh && ((t.hz < 0 && t.edge > CLOSE) || t.hz >= Math.min(14, this.view.heightZoom(latOfRow(t.y + 0.5), lonOfCol(t.x + 0.5))))) built++;
    }
    // props: the share of the tiles round you with their street furniture, plants and shop fronts in, and of the
    // kerb kit's cells round you (nothing to build until you're down, below 700 m); kit: the street kit's models are in
    return { n, data, built, props, kit: !!streetKit() };
  }

  roadHeightAt(h) {
    const d = h.road?.cls === 'motorway' ? this.plateau.expressAt(h.x, h.z) : null; // (a surveyed expressway: its own deck)
    if (d != null) return d + 0.3;
    return this.view.groundAtXZ(h.x, h.z) + ROAD_LIFT + this.riseOn(h.road, h.i, h.u) + 0.3;
  }

  // is a car at scene position p up on (or down in) a motorway, not on a street under or beside it?
  onMotorway(p) {
    const d = this.plateau.expressAt(p.x, p.z);
    if (d != null) return Math.abs(d - p.y) < 1.5;
    const r = this.nearestRoad(p.x, p.z, 14, 2.4, false, (q) => q.cls !== 'motorway');
    return !!r && Math.abs(this.roadHeightAt(r) - 0.3 - p.y) < 1.5;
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
      const B = t.box; // (roomy: a quarter of a tile over on every side)
      if (!t.mesh || !B || x < B[0] - r || x > B[1] + r || z < B[2] - r || z > B[3] + r) continue;
      t.cols ||= this.buildingCols(t);
      for (const b of near(t, x, z, r)) if (x > b.min.x - r && x < b.max.x + r && z > b.min.z - r && z < b.max.z + r) out.push(b);
    }
    this.landmarks.collidersNear(x, z, r, out);
    this.plateau.collidersNear(x, z, r, out);
    this.cities.collidersNear(x, z, r, out);
    return out;
  }

  // The street furniture vehicles collide with, in 40 m cells of the tile: the cell's boxes, made the first time
  // something looks there. (All of them, 390,000 in the tiles round Shibuya, took 670 MB.)
  postCell(t, key) {
    const { items, piers } = t.data.rd || {};
    let G = t.postIdx;
    if (!G || G.items !== items || G.piers !== piers) {
      const cells = new Map(), put = (x, z, i) => { const k = (Math.floor(x / 40) + 512) * 4096 + Math.floor(z / 40) + 512, l = cells.get(k); if (l) l.push(i); else cells.set(k, [i]); };
      if (items) for (let i = 0; i + 5 < items.length; i += 6) if (POST[items[i]]) put(items[i + 1], items[i + 2], i);
      if (piers) for (let i = 0; i + 4 < piers.length; i += 5) put(piers[i], piers[i + 1], -1 - i);
      G = t.postIdx = { items, piers, cells };
    }
    const list = G.cells.get(key);
    if (!list) return null;
    let out = t.posts.get(key);
    if (out) return out;
    t.posts.set(key, (out = []));
    const th = t.mesh.rotation.y, c = Math.cos(th), sn = Math.sin(th), ox = t.mesh.position.x, oz = t.mesh.position.z, S = t.S || this.tileSize(t.y);
    // (none in a surveyed zone, where the map's furniture and columns aren't drawn: they'd be invisible walls)
    const zoned = tileInZone(t.x, t.y) || this.cuts.of(t, S) ? (lx, lz) => { const la = latOfRow(t.y + lz / S), lo = lonOfCol(t.x + lx / S); return !!this.plateau.surveyed(la, lo) || this.plateau.openCut(la, lo); } : () => false;
    for (const q of list) {
      const pier = q < 0, i = pier ? -1 - q : q, lx = pier ? piers[i] : items[i + 1], lz = pier ? piers[i + 1] : items[i + 2];
      const up = pier ? t.data.rd.lines[piers[i + 3]]?.riseY?.[piers[i + 4]] || 0 : 0;
      if (pier && up < 4) continue; // a bridge kept low: no room under it, no column
      if (zoned(lx, lz)) continue;
      const x = lx * c + lz * sn + ox, z = -lx * sn + lz * c + oz, y = this.ground(t.x, t.y, lx / S, lz / S);
      if (pier) { // a column under an elevated deck: solid up to the slab
        const r = piers[i + 2];
        out.push({ kind: 'post', poly: new Float32Array([x - r, z - r, x + r, z - r, x + r, z + r, x - r, z + r]), min: new THREE.Vector3(x - r * 1.5, y - 1, z - r * 1.5), max: new THREE.Vector3(x + r * 1.5, y + Math.min(4.2, up - 0.6), z + r * 1.5), t }); // (never up into the lanes)
        continue;
      }
      const spec = POST[items[i]], r = spec[0] * (items[i] <= 1 ? Math.min(1.6, Math.max(0.7, items[i + 4])) : 1), poly = new Float32Array(16);
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; poly[k * 2] = x + Math.cos(a) * r; poly[k * 2 + 1] = z + Math.sin(a) * r; }
      out.push({ kind: 'post', poly, min: new THREE.Vector3(x - r, y - 1, z - r), max: new THREE.Vector3(x + r, y + ROAD_LIFT + spec[1], z + r), t });
    }
    return out;
  }
  // the street furniture near (x, z) that vehicles collide with, appended to out (see makeColliders)
  postsNear(x, z, r, out) {
    for (const t of this.tiles.values()) {
      if (!t.mesh || !t.posts) continue;
      const B = t.box;
      if (!B || x < B[0] - r || x > B[1] + r || z < B[2] - r || z > B[3] + r) continue;
      const m = t.mesh, c = Math.cos(m.rotation.y), sn = Math.sin(m.rotation.y), dx = x - m.position.x, dz = z - m.position.z, lx = dx * c - dz * sn, lz = dx * sn + dz * c, R = r * 1.42 + 4;
      for (let i = Math.floor((lx - R) / 40); i <= Math.floor((lx + R) / 40); i++) for (let j = Math.floor((lz - R) / 40); j <= Math.floor((lz + R) / 40); j++) {
        const l = this.postCell(t, (i + 512) * 4096 + j + 512);
        if (l) for (const b of l) if (x > b.min.x - r && x < b.max.x + r && z > b.min.z - r && z < b.max.z + r) out.push(b);
      }
      if (t.rails && t.rail && !t.rails.cuts) t.rails = null; // (its railway came after)
      const g = (t.rails ||= this.deckRails(t));
      for (let i = Math.floor((x - r) / 80); i <= Math.floor((x + r) / 80); i++) for (let j = Math.floor((z - r) / 80); j <= Math.floor((z + r) / 80); j++) {
        const l = g.get((i + 32768) * 65536 + j + 32768);
        if (l) for (const b of l) if (x > b.min.x - r && x < b.max.x + r && z > b.min.z - r && z < b.max.z + r) out.push(b);
      }
    }
    return out;
  }
  // The parapets of a tile's raised roads, solid to vehicles, exactly where the worker drew them (its wallAt, L.wall;
  // without this you drove clean off a viaduct). One box per stretch of edge, 3 m deep on the outside so nothing fast
  // enough steps over it in a frame; thin where another road runs just past it. In 80 m cells; made the first time a
  // car comes near the tile
  deckRails(t) {
    const cells = new Map();
    const y = (r, i) => this.view.groundAtXZ(r.pts[i * 2], r.pts[i * 2 + 1]) + (r.rise ? r.rise[i] : 0);
    const up = t.roads.filter((r) => r.wall && (r.rise || r.out)); // (out: a street's bridge over a cutting, its railing past the pavement)
    const Z = this.plateau, m = t.mesh, co = Math.cos(m.rotation.y), sn = Math.sin(m.rotation.y);
    // (past the tile's edge the road is the next tile's, walls and all: trimEdges)
    const past = (x, z) => { const dx = x - m.position.x, dz = z - m.position.z, lx = dx * co - dz * sn, lz = dx * sn + dz * co; return lx < 0 || lz < 0 || lx > t.S || lz > t.S; };
    // every highway's stretches in 40 m cells: does another one's lane pass right here, about as high?
    const lanes = new Map(), cell = (x, z) => (Math.floor(x / 40) + 32768) * 65536 + Math.floor(z / 40) + 32768;
    for (const r of t.roads) if (r.edge) for (let i = 0; i + 1 < r.pts.length / 2; i++) {
      const P = r.pts, s = [r, i], k0 = cell(P[i * 2], P[i * 2 + 1]), k1 = cell(P[i * 2 + 2], P[i * 2 + 3]), k2 = cell((P[i * 2] + P[i * 2 + 2]) / 2, (P[i * 2 + 1] + P[i * 2 + 3]) / 2);
      for (const k of new Set([k0, k1, k2])) { const l = lanes.get(k); if (l) l.push(s); else lanes.set(k, [s]); }
    }
    const laneAt = (me, x, z, lo, hi) => {
      for (const kx of [-10, 10]) for (const kz of [-10, 10]) for (const [r, i] of lanes.get(cell(x + kx, z + kz)) || []) {
        if (r === me) continue;
        const P = r.pts, ex = P[i * 2 + 2] - P[i * 2], ez = P[i * 2 + 3] - P[i * 2 + 1], l2 = ex * ex + ez * ez;
        if (l2 < 0.01) continue;
        const u = ((x - P[i * 2]) * ex + (z - P[i * 2 + 1]) * ez) / l2;
        if (u < -0.02 || u > 1.02) continue;
        const c = ((z - P[i * 2 + 1]) * ex - (x - P[i * 2]) * ez) / Math.sqrt(l2), E = (q) => r.edge[i * 2 + q] + (r.edge[i * 2 + 2 + q] - r.edge[i * 2 + q]) * u;
        if (c > E(0) || c < E(1)) continue;
        const h = y(r, i) + (y(r, i + 1) - y(r, i)) * u;
        if (h > lo - 2.9 && h < hi) return true;
      }
      return false;
    };
    for (const r of up) {
      const P = r.pts;
      for (let i = 0; i + 1 < P.length / 2; i++) {
        if (!r.out && r.rise[i] < 0.9 && r.rise[i + 1] < 0.9) continue; // (down on the street: nothing to fall off)
        const AX = P[i * 2], AZ = P[i * 2 + 1], BX = P[i * 2 + 2], BZ = P[i * 2 + 3], L = Math.hypot(BX - AX, BZ - AZ);
        if (L < 0.3 || (past(AX, AZ) && past(BX, BZ))) continue;
        if (Z.insideSurvey((AX + BX) / 2, (AZ + BZ) / 2) || (r.cls === 'motorway' && Z.expressAt((AX + BX) / 2, (AZ + BZ) / 2) != null)) continue; // (the survey has its own)
        const nx = -(BZ - AZ) / L, nz = (BX - AX) / L, h0 = y(r, i), h1 = y(r, i + 1);
        for (const s of [-1, 1]) {
          const k0 = r.wall[i * 2 + (s > 0 ? 0 : 1)], k1 = r.wall[i * 2 + 2 + (s > 0 ? 0 : 1)];
          if (!k0 && !k1) continue;
          // (where the wall ends within the stretch it slopes down to the deck: solid as far as it stands bumper-high)
          const u0 = k0 ? 0 : 0.4, u1 = k1 ? 1 : 0.6, ax = AX + (BX - AX) * u0, az = AZ + (BZ - AZ) * u0, bx = AX + (BX - AX) * u1, bz = AZ + (BZ - AZ) * u1;
          // (a highway's edge isn't the same all along: highway.js)
          const E = r.edge, q = s > 0 ? 0 : 1, eo = (r.wide + (r.out ? Math.max(0, r.out[q].w - 0.3) : 0)) * s, e0 = E ? E[i * 2 + q] : eo, e1 = E ? E[i * 2 + 2 + q] : eo, o = e0 + (e1 - e0) * u0, o2 = e0 + (e1 - e0) * u1, thin = k0 === 2 || k1 === 2 || Array.from({ length: 2 + Math.ceil(L / 3) }, (_, k) => k / (1 + Math.ceil(L / 3))).some((u) => [1.2, 2.8].some((q) => laneAt(r, ax + (bx - ax) * u + nx * (o + (o2 - o) * u + q * s), az + (bz - az) * u + nz * (o + (o2 - o) * u + q * s), Math.min(h0, h1), Math.max(h0, h1) + 1.2))), dp = (thin ? 0.5 : 3) * s;
          const poly = new Float32Array([ax + nx * o, az + nz * o, bx + nx * o2, bz + nz * o2, bx + nx * (o2 + dp), bz + nz * (o2 + dp), ax + nx * (o + dp), az + nz * (o + dp)]);
          const x0 = Math.min(poly[0], poly[2], poly[4], poly[6]), x1 = Math.max(poly[0], poly[2], poly[4], poly[6]), z0 = Math.min(poly[1], poly[3], poly[5], poly[7]), z1 = Math.max(poly[1], poly[3], poly[5], poly[7]);
          const b = { kind: 'post', rail: true, poly, min: new THREE.Vector3(x0, Math.min(h0, h1) - 0.6, z0), max: new THREE.Vector3(x1, Math.max(h0, h1) + 1.2, z1), t };
          const k = (Math.floor((x0 + x1) / 160) + 32768) * 65536 + Math.floor((z0 + z1) / 160) + 32768, l = cells.get(k);
          if (l) l.push(b); else cells.set(k, [b]);
          // (and where it is low the worker walls it in, down to the ground: solid from the street too, or you drove in
          // under the deck and came up through it)
          if (r.rise && Math.min(r.rise[i], r.rise[i + 1]) < WALLED) {
            const d5 = 0.4 * s, low = new Float32Array([poly[0], poly[1], poly[2], poly[3], poly[2] + nx * d5, poly[3] + nz * d5, poly[0] + nx * d5, poly[1] + nz * d5]);
            const f = { kind: 'post', rail: true, poly: low, min: new THREE.Vector3(x0 - 0.4, Math.min(h0 - r.rise[i], h1 - r.rise[i + 1]) - 0.3, z0 - 0.4), max: new THREE.Vector3(x1 + 0.4, Math.min(h0, h1) - 0.6, z1 + 0.4), t };
            if (f.max.y > f.min.y + 0.5) cells.get(k).push(f);
          }
        }
      }
    }
    // (a tunnel's mouth is closed to you some way in: the city has no tunnel behind it)
    for (const q of t.mouths || []) {
      const P = (a, c) => { const x = q.x + q.dx * a - q.dz * c, z = q.z + q.dz * a + q.dx * c; return [x * co + z * sn + m.position.x, -x * sn + z * co + m.position.z]; };
      const poly = new Float32Array([...P(q.a, -q.w), ...P(q.a, q.w), ...P(q.b, q.w), ...P(q.b, -q.w)]), X = [0, 2, 4, 6].map((i) => poly[i]), Y = [1, 3, 5, 7].map((i) => poly[i]);
      const x0 = Math.min(...X), x1 = Math.max(...X), z0 = Math.min(...Y), z1 = Math.max(...Y), b = { kind: 'post', rail: true, poly, min: new THREE.Vector3(x0, q.lo, z0), max: new THREE.Vector3(x1, q.hi, z1), t };
      const k = (Math.floor((x0 + x1) / 160) + 32768) * 65536 + Math.floor((z0 + z1) / 160) + 32768, l = cells.get(k);
      if (l) l.push(b); else cells.set(k, [b]);
    }
    // the walls of a road's cut or tunnel (roadTunnels.js), solid to well behind them
    for (const q of t.tun?.guards || []) {
      const [ax, , az, bx, , bz, ox, oz, lo, hi] = q, w = (x, z) => [x * co + z * sn + m.position.x, -x * sn + z * co + m.position.z], D = 1.3;
      const poly = new Float32Array([...w(ax, az), ...w(bx, bz), ...w(bx + ox * D, bz + oz * D), ...w(ax + ox * D, az + oz * D)]), X = [0, 2, 4, 6].map((i) => poly[i]), Y = [1, 3, 5, 7].map((i) => poly[i]), x0 = Math.min(...X), x1 = Math.max(...X), z0 = Math.min(...Y), z1 = Math.max(...Y);
      const b = { kind: 'post', rail: true, poly, min: new THREE.Vector3(x0, lo + m.position.y, z0), max: new THREE.Vector3(x1, hi + m.position.y, z1), t }, k = (Math.floor((x0 + x1) / 160) + 32768) * 65536 + Math.floor((z0 + z1) / 160) + 32768, l = cells.get(k);
      if (l) l.push(b); else cells.set(k, [b]);
    }
    // and the parapet along a railway's cutting (cutStair.js cutGuards), or you drove down onto the tracks
    cells.cuts = !!t.rail;
    for (const [ax, az, ay, bx, bz, by] of t.rail?.paras || []) {
      const w = (x, z) => [x * co + z * sn + m.position.x, -x * sn + z * co + m.position.z], [AX, AZ] = w(ax, az), [BX, BZ] = w(bx, bz), L = Math.hypot(BX - AX, BZ - AZ); if (L < 0.05) continue;
      const nx = (-(BZ - AZ) / L) * 0.25, nz = ((BX - AX) / L) * 0.25, poly = new Float32Array([AX + nx, AZ + nz, BX + nx, BZ + nz, BX - nx, BZ - nz, AX - nx, AZ - nz]);
      const x0 = Math.min(AX, BX) - 0.25, x1 = Math.max(AX, BX) + 0.25, z0 = Math.min(AZ, BZ) - 0.25, z1 = Math.max(AZ, BZ) + 0.25, y0 = m.position.y;
      const b = { kind: 'post', rail: true, poly, min: new THREE.Vector3(x0, Math.min(ay, by) + y0 - 0.6, z0), max: new THREE.Vector3(x1, Math.max(ay, by) + y0 + 1.4, z1), t };
      const k = (Math.floor((x0 + x1) / 160) + 32768) * 65536 + Math.floor((z0 + z1) / 160) + 32768, l = cells.get(k);
      if (l) l.push(b); else cells.set(k, [b]);
    }
    return cells;
  }

  // The real shops' signs nearest you, in one mesh and one atlas, rebuilt as you move on (or when the floating
  // origin shifts). Each sign carries the shop's real name from OpenStreetMap.
  updateSigns(dt, cam, agl) {
    const S = this.sign;
    if (S.mesh && S.mesh.userData.org !== this.view.origin && S.mesh.visible) { S.mesh.visible = false; S.wait = 0; } // (they lie in the scene as it was before it moved)
    if (S.job) { // (a new set being painted, a few milliseconds a frame: in one go it took 20 to 50; the old one hangs meanwhile)
      if (S.origin !== this.view.origin) { S.job = null; S.at.x = 1e9; } // (the scene moved under it: again, from there)
      else {
        const end = performance.now() + this.share(this.view.loading ? 60 : 3);
        do {
          const n = S.job.next();
          if (!n.done) continue;
          S.job = null;
          this.dropSigns();
          S.mesh = this.props.hangSigns(n.value);
          this.signMats.add(S.mesh.material);
          S.mesh.userData.org = S.origin;
          this.group.add(S.mesh);
          return;
        } while (performance.now() < end);
        return;
      }
    }
    if ((S.wait -= dt) > 0) return;
    S.wait = 0.5;
    const low = agl < 600;
    if (!low) { if (S.mesh) this.dropSigns(); return; }
    // rebuilt after 90 m, an origin shift, or when another tile's signs arrive (a mesh built while the city was
    // still loading would otherwise keep only the first few signs until you moved on)
    let ready = 0;
    for (const t of this.tiles.values()) if (t.mesh && t.base && t.data.b?.signs) ready++;
    if ((S.mesh || S.none) && S.origin === this.view.origin && S.ready === ready && Math.hypot(cam.x - S.at.x, cam.z - S.at.z) < 90 + 6 * Math.max(0, (this.view.drive?.active ? Math.abs(this.view.drive.car.speed) : 0) - 12)) return; // (further apart at speed: each rebuild is a hitch, and nobody reads a shop sign at 150 km/h)
    S.ready = ready;
    const list = [];
    const v = new THREE.Vector3();
    for (const t of this.tiles.values()) {
      const signs = t.mesh && t.base && t.data.b?.signs;
      if (!signs) continue;
      ownNames(t);
      const B = t.box;
      if (B && (cam.x < B[0] - 420 || cam.x > B[1] + 420 || cam.z < B[2] - 420 || cam.z > B[3] + 420)) continue;
      t.mesh.updateWorldMatrix(true, false);
      const M = t.mesh.matrixWorld;
      for (const s of signs) {
        v.set(s.x, 0, s.z).applyMatrix4(M);
        const d = Math.hypot(v.x - cam.x, v.z - cam.z);
        if (d >= 420 || this.rail.hallIn(t, s.x, s.z, t.base[s.b] + 4) != null) continue; // (nor one across a station's platforms)
        // (a sign hangs over its shopfront, which follows the street's own level on a slope)
        const y0 = t.base[s.b] + Math.min(Math.max(this.ground(t.x, t.y, s.x / t.S, s.z / t.S) - t.base[s.b], 0), t.rise?.[s.b] || 0);
        list.push({ s, y0, M, asia: !!t.data.region?.asia, uk: !!t.data.region?.uk, nyc: !!t.data.region?.nyc, d });
      }
    }
    list.sort((a, b) => a.d - b.d);
    S.at.copy(cam); S.origin = this.view.origin;
    S.none = !list.length; // (none in reach: looked for again only once you've moved on, not twice a second)
    if (S.none) { this.dropSigns(); return; }
    S.job = this.props.signs(list);
  }
  dropSigns() {
    const m = this.sign.mesh;
    if (!m) return;
    this.group.remove(m);
    this.dispose(m);
    this.sign.mesh = null;
  }

  // street furniture for one tile
  // (a few milliseconds a frame, like the tile itself: a tile's thousands of pieces in one go took 150 ms)
  runProps(t, ms) {
    let J = this.propsJob;
    if (!J || J.t !== t || J.mesh !== t.mesh) J = this.propsJob = { t, mesh: t.mesh, run: this.buildProps(t) };
    const end = performance.now() + ms;
    do { if (J.run.next().done) { this.propsJob = null; return; } } while (performance.now() < end);
  }
  *buildProps(t) {
    const S = t.S, { b, rd } = t.data;
    this.cities.clear(t); // (the map's own pieces give way to those set by hand)
    // the wild ground for the vegetation: the city mask and the satellite photo's colour (vegetation.js)
    const q = this.view.app?.quality || 'ultra';
    const env = { S, urban: t.data.urban, water: t.data.water, open: t.data.open, density: q === 'ultra' ? 1 : q === 'high' ? 0.7 : q === 'medium' || q === 'mobile' ? 0.4 : 0.25,
      color: (x, z) => this.view.groundColor(latOfRow(t.y + z / S), lonOfCol(t.x + x / S)) };
    this.props.quality ||= () => this.view.app?.quality || 'ultra';
    const soil = (x, z) => this.cuts.soil(t, S, x, z) ?? this.ground(t.x, t.y, x / S, z / S);
    if (rd) yield* this.clearWires(rd, soil);
    const props = yield* this.props.build(rd, b, t.base, soil, t.data.region || {}, env);
    yield;
    if (tileInZone(t.x, t.y) || this.cuts.of(t, S)) yield* this.cutProps(t, props, S);
    props.traverse((o) => { if (o.userData.sign) this.signMats.add(o.material); });
    gpuOnlyAll(props); // (its wires)
    if (streetKit()) tierKit(props);
    t.mesh.add(props);
    t.props = props;
  }
  // the street props inside a PLATEAU zone: left out (the zone's own surveyed furniture and trees stand there)
  *cutProps(t, props, S) {
    const m = new THREE.Matrix4(), p = new THREE.Vector3(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
    props.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(props.matrixWorld).invert();
    const all = [];
    props.traverse((o) => all.push(o));
    let work = 0;
    for (const o of all) {
      if ((++work & 63) === 0) yield;
      if (o.userData.wires) { // (the cables of its cell, not made yet: those inside the zone, end to end, left out)
        const W = o.userData.wires, out = [], on = (x, z) => this.plateau.surveyed(latOfRow(t.y + z / S), lonOfCol(t.x + x / S));
        for (let i = 0; i < W.length; i += 8) if (!(on(W[i], W[i + 2]) && on(W[i + 3], W[i + 5]))) for (let q = 0; q < 8; q++) out.push(W[i + q]);
        o.userData.wires = Float32Array.from(out);
      }
      if (o.isInstancedMesh) {
        let cut = 0;
        for (let i = 0; i < o.count; i++) {
          if ((++work & 1023) === 0) yield;
          o.getMatrixAt(i, m);
          p.setFromMatrixPosition(m).applyMatrix4(o.matrixWorld).applyMatrix4(inv);
          const la = latOfRow(t.y + p.z / S), lo = lonOfCol(t.x + p.x / S);
          if (this.plateau.surveyed(la, lo) || this.plateau.openCut(la, lo)) { o.setMatrixAt(i, zero); cut++; }
        }
        if (cut) o.instanceMatrix.needsUpdate = true;
      } else if ((o.isMesh || o.isLineSegments) && o.geometry?.attributes?.position && o.geometry.attributes.position.count > 64) {
        // (a merged mesh or the wires: cut by triangle or segment)
        yield* cutZone(o.geometry, t, S, (la, lo) => this.plateau.surveyed(la, lo) || this.cuts.bare(la, lo), null, new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), o.isLineSegments ? 2 : 3);
      } else if ((o.isMesh || o.isSprite || o.isLine) && o !== props) {
        p.set(0, 0, 0).applyMatrix4(o.matrixWorld).applyMatrix4(inv);
        if (this.plateau.surveyed(latOfRow(t.y + p.z / S), lonOfCol(t.x + p.x / S))) o.visible = false;
      }
    }
  }

  dropProps(t) {
    this.facade?.drop(t);
    t.mesh.remove(t.props);
    this.dispose(t.props);
    t.props = null;
  }

  // A surveyed zone's expressway runs on past the zone's edge (expressway.js). The map's own line of it is drawn only
  // from where the survey's ends, and set off from that height: up or down to its own at a gentle climb. And the map's
  // raised roads inside the zone, which only the traffic, the GPS and the races read, take the survey's real decks
  // The map's line of an expressway, on the survey's own lanes: it lay up to 7 m off the middle, along the barrier, and
  // four lanes wide, and the traffic, the races and the GPS all follow it. Eased back to the map's own over its last 50 m
  toLanes(L, F, S) {
    const own = (L.pts0 ||= L.pts.slice()), m = own.length / 2, P0 = own.slice(), to = new Array(m).fill(null), kx = F.x(1) - F.x(0), ks = F.s(1) - F.s(0);
    void S;
    let any = false, narrow = Infinity;
    for (let i = 0; i < m; i++) { // (past the survey's end: eased onto its line, as what is drawn of it is)
      const q = F.E.ease(F.x(own[i * 2]), F.s(own[i * 2 + 1]));
      if (q) { P0[i * 2] = (q[0] - F.x(0)) / kx; P0[i * 2 + 1] = (q[1] - F.s(0)) / ks; L.pts[i * 2] = P0[i * 2]; L.pts[i * 2 + 1] = P0[i * 2 + 1]; }
    }
    for (let i = 0; i < m; i++) {
      const x = F.x(P0[i * 2]), s = F.s(P0[i * 2 + 1]), q = (L.link && F.E.at(x, s, 8, true)) || F.E.at(x, s, 4, false);
      if (!q || (L.link && q.h >= 4 && !(L.riseY?.[i] > 5))) continue; // (a slip road down on the street under the expressway isn't in its lanes)
      const a = Math.max(0, i - 1), b = Math.min(m - 1, i + 1), dx = P0[b * 2] - P0[a * 2], dz = P0[b * 2 + 1] - P0[a * 2 + 1], l = Math.hypot(dx, dz) || 1, dot = (dx * q.tx + dz * q.tz) / l;
      if (Math.abs(dot) < 0.96) continue;
      const ramp = q.slip, o = ramp ? 0 : q.c - Math.sign(dot) * (q.h - 0.7 + Math.sign(dot) * q.c) / 2 - Math.sign(dot) * 0.2;
      const al = (x - q.x) * q.tx + (s - q.z) * q.tz;
      to[i] = [(q.x + q.tx * al + q.nx * o - F.x(0)) / kx, (q.z + q.tz * al + q.nz * o - F.s(0)) / ks];
      narrow = Math.min(narrow, ramp ? Math.max(1.6, q.h) : q.h / 2 - 0.4);
      any = true;
    }
    if (!any) return;
    const at = [0];
    for (let i = 1; i < m; i++) at.push(at[i - 1] + Math.hypot(P0[i * 2] - P0[i * 2 - 2], P0[i * 2 + 1] - P0[i * 2 - 1]));
    for (let i = 0; i < m; i++) {
      if (!to[i]) { L.pts[i * 2] = P0[i * 2]; L.pts[i * 2 + 1] = P0[i * 2 + 1]; continue; }
      let d = Infinity;
      for (let j = 0; j < m; j++) if (!to[j]) d = Math.min(d, Math.abs(at[j] - at[i]));
      const k = Math.min(1, d / 50), w = k * k * (3 - 2 * k);
      L.pts[i * 2] = P0[i * 2] + (to[i][0] - P0[i * 2]) * w; L.pts[i * 2 + 1] = P0[i * 2 + 1] + (to[i][1] - P0[i * 2 + 1]) * w;
    }
    L.lane = Math.max(1.6, narrow); // (half the width there is to drive on)
  }
  // a tile's own metres → the frame of the zone whose expressway comes near it: { E, off, x(lx), s(lz) } or null (one
  // linear map for the whole tile: it is far too small to bend, and converting every vertex by lat/lon took seconds)
  zoneFrame(t, S) {
    const a = this.plateau.expressNear(latOfRow(t.y + 0.5), lonOfCol(t.x + 0.5), 3500);
    if (!a) return null;
    const p = this.plateau.expressNear(latOfRow(t.y), lonOfCol(t.x), 9e3), q = this.plateau.expressNear(latOfRow(t.y + 1), lonOfCol(t.x + 1), 9e3);
    const kx = (q.x - p.x) / S, ks = (q.s - p.s) / S;
    return { E: a.E, off: a.off, x: (u) => p.x + u * kx, s: (v) => p.s + v * ks };
  }
  // how high the rails run at (lx, lz) of tile t where the square's railways have a level of their own (shibuyaRail.js):
  // the map's height y eased to it; y itself elsewhere. F: zoneFrame(t, S), or null
  railLevel(F, lx, lz, sub, y) {
    const r = F && railAt(F.x(lx), F.s(lz), sub);
    return r ? y + (r.y + F.off - y) * r.w : y;
  }
  // how much of the road's width the map's own expressway covers where the survey's ends ([from, to] across it, m)
  mapEnds(F, rd) {
    const E = F.E, W = [null, null];
    E.ends ||= [null, null];
    for (const L of rd.lines) {
      if (L.cls !== 'motorway') continue;
      const P = L.pts0 || L.pts;
      for (let i = 0; i + 3 < P.length; i += 2) {
        const a = E.endAt(F.x(P[i]), F.s(P[i + 1])), b = E.endAt(F.x(P[i + 2]), F.s(P[i + 3]));
        if (!a || !b || a.e !== b.e || a.a * b.a > 0 || a.a === b.a) continue;
        const u = a.a / (a.a - b.a), o = a.o + (b.o - a.o) * u;
        if (Math.abs(b.a - a.a) < 0.9 * Math.hypot(b.a - a.a, b.o - a.o)) continue;
        const w = (W[a.e] ||= [Infinity, -Infinity]);
        w[0] = Math.min(w[0], o - L.hw); w[1] = Math.max(w[1], o + L.hw);
      }
    }
    for (const e of [0, 1]) if (W[e]) E.ends[e] = W[e];
  }
  meetZone(t, rd, pos, S) {
    const P = this.plateau, cls = rd.rd, n = pos.length / 3, geo = rd.geo;
    rd.met = null;
    const F = this.zoneFrame(t, S);
    if (!F) return;
    this.mapEnds(F, rd);
    const kx = F.x(1) - F.x(0), ks = F.s(1) - F.s(0);
    for (let i = 0; i < n; i++) {
      if (Math.floor(cls[i * 4]) !== 0) continue;
      const q = F.E.ease(F.x(pos[i * 3]), F.s(pos[i * 3 + 2]));
      if (q) { pos[i * 3] = (q[0] - F.x(0)) / kx; pos[i * 3 + 2] = (q[1] - F.s(0)) / ks; }
    }
    if (rd.piers?.length) {
      const P0 = (rd.piers0 ||= rd.piers.slice()), P = P0.slice();
      for (let i = 0; i + 4 < P.length; i += 5) {
        if (rd.lines[P0[i + 3]]?.cls !== 'motorway') continue;
        const q = F.E.ease(F.x(P0[i]), F.s(P0[i + 1]));
        if (q) { P[i] = (q[0] - F.x(0)) / kx; P[i + 1] = (q[1] - F.s(0)) / ks; }
      }
      rd.piers = P;
    }
    for (let i = 0; i < n; i++) {
      if (Math.floor(cls[i * 4]) !== 0 || !(rd.rise?.[i] > 0 || (rd.drop ? rd.drop[i] : 0) < ROAD_LIFT + 0.05)) continue; // (motorways; not their skirts, down on the ground)
      const dr = (rd.drop ? rd.drop[i] : 0) - ROAD_LIFT, y = pos[i * 3 + 1] + dr - F.off;
      pos[i * 3 + 1] = F.E.meet(F.x(geo[i * 2] * S), F.s(geo[i * 2 + 1] * S), y, ROAD_LIFT) - dr + F.off;
    }
    // the railways: what is drawn of them (their beds, and a bridge's deck and walls; not what stands on the ground)
    const RAIL = 0.34; // (the rails' tops over what they are laid on: railways.js)
    for (let i = 0; i < n; i++) {
      const c = Math.floor(cls[i * 4]), dr = rd.drop ? rd.drop[i] : 0;
      if ((c !== 11 && c !== 12) || dr > 3) continue;
      pos[i * 3 + 1] = this.railLevel(F, geo[i * 2] * S, geo[i * 2 + 1] * S, c === 11 ? 'rail' : 'subway', pos[i * 3 + 1] - ROAD_LIFT + dr + RAIL) - RAIL + ROAD_LIFT - dr;
    }
    const level = (L) => {
      if (L.cls !== 'rail' && L.cls !== 'transit') return;
      const m = L.pts.length / 2;
      for (let i = 0; i < m; i++) {
        const x = L.pts[i * 2], z = L.pts[i * 2 + 1], g = this.ground(t.x, t.y, x / S, z / S), y = g + (L.riseY?.[i] || 0) + RAIL, h = this.railLevel(F, x, z, L.sub, y);
        if (Math.abs(h - y) > 0.02) (L.riseY ||= new Float32Array(m))[i] = h - RAIL - g;
      }
    };
    for (const L of rd.lines) {
      const m = L.pts.length / 2;
      if (L.cls === 'motorway') this.toLanes(L, F, S);
      if (L.cls !== 'motorway' && !L.riseY) continue;
      const g = new Float32Array(m), est = new Float32Array(m), opts = [], sv = new Uint8Array(m); // (sv: the points the survey has the height of)
      let any = false;
      for (let i = 0; i < m; i++) {
        const u = L.pts[i * 2] / S, v = L.pts[i * 2 + 1] / S, la = latOfRow(t.y + v), lo = lonOfCol(t.x + u);
        g[i] = this.ground(t.x, t.y, u, v); est[i] = g[i] + (L.riseY?.[i] || 0);
        const way = L.cls === 'motorway';
        let lv = P.levelsAt(la, lo, way);
        // (a railway's bridge is never the street under it, whatever the survey has there: its own deck, or the map's height)
        if (lv && L.bridge && L.riseY[i] > 3 && (L.cls === 'rail' || L.cls === 'transit')) { lv = lv.filter((y) => y > g[i] + 2.5); if (!lv.length) lv = null; }
        // (a street that has the survey's ground under it lies on that, not on a walkway's deck 7 m over it that the map's own
        // bridge came nearer to)
        if (lv && !way && !/rail|transit|path|track/.test(L.cls) && Math.abs(lv[0] - g[i]) < 1.5) lv = [lv[0]];
        if (lv) {
          any = true; sv[i] = 1;
          // (a slip road's end that lies on the expressway itself is on its deck)
          const on = way && (i === 0 || i === m - 1) && (!L.link || est[i] - g[i] > 5) ? F.E.deckAt(F.x(u * S), F.s(v * S), -1) : null;
          opts.push(on != null ? [on + F.off] : lv);
          continue;
        }
        const y = L.cls === 'motorway' ? F.E.meet(F.x(u * S), F.s(v * S), est[i] - F.off, ROAD_LIFT) + F.off : est[i];
        if (Math.abs(y - est[i]) > 0.01) any = true;
        opts.push([y]);
      }
      if (!any) continue;
      // the levels that make one smooth road of it: near the map's estimate, and no step between one point and the next
      let cost = opts[0].map((y) => 0.15 * Math.abs(y - est[0])); const back = [null];
      for (let i = 1; i < m; i++) {
        const ds = Math.hypot(L.pts[i * 2] - L.pts[i * 2 - 2], L.pts[i * 2 + 1] - L.pts[i * 2 - 1]), prev = opts[i - 1], bk = [];
        cost = opts[i].map((y) => {
          let b = Infinity, bi = 0;
          prev.forEach((p, k) => { const c = cost[k] + 3 * Math.max(0, Math.abs(y - p) - 0.09 * ds - 0.1); if (c < b) { b = c; bi = k; } });
          bk.push(bi);
          return b + 0.15 * Math.abs(y - est[i]);
        });
        back.push(bk);
      }
      let k = cost.indexOf(Math.min(...cost));
      L.riseY ||= new Float32Array(m);
      for (let i = m - 1; i >= 0; i--) { L.riseY[i] = opts[i][k] - g[i]; if (back[i]) k = back[i][k]; }
      // a ramp that runs out of the surveyed square carries on from the height the survey has there, and eases to the
      // map's own (stitch, as at a tile's edge): it jumped up to 3 m where the two meet
      L.sv = null;
      if (L.cls !== 'motorway' && !/rail|transit|path|track/.test(L.cls)) for (let i = 0; i + 1 < m; i++) {
        if (!sv[i] === !sv[i + 1]) continue;
        const a = sv[i] ? i : i + 1, b = sv[i] ? i + 1 : i, d = L.riseY[a] + g[a] - est[a];
        if (Math.abs(d) < 9) (rd.met ||= []).push({ L, x: L.pts[b * 2], z: L.pts[b * 2 + 1], d });
        L.sv = sv;
      }
      // (and what is drawn of it goes to the survey's height with it: Route 246 stayed 7 m up by the station, over a street
      // its own line had back on the ground, and the tile next door made of it what it would)
      if (L.vr && L.cls !== 'motorway' && !/rail|transit|path|track/.test(L.cls) && sv.some((v) => v)) this.shiftRoads(rd, pos, new Map([[L, Float32Array.from(L.riseY, (y, i) => (sv[i] ? y + g[i] - est[i] : 0))]]));
      // (off the survey's deck a railway's bridge comes down as a railway does, not in one step)
      if (L.bridge && (L.cls === 'rail' || L.cls === 'transit')) for (const d of [1, -1]) for (let i = d > 0 ? 1 : m - 2; i >= 0 && i < m; i += d) {
        const j = i - d, y = L.riseY[j] + g[j] - 0.05 * Math.hypot(L.pts[i * 2] - L.pts[j * 2], L.pts[i * 2 + 1] - L.pts[j * 2 + 1]);
        if (L.riseY[i] > 3 && y > L.riseY[i] + g[i]) L.riseY[i] = y - g[i];
      }
      // (a slip road the survey hasn't got, off its decks and into the street below in one step: nothing drives it)
      L.dead = false;
      if (L.cls === 'motorway') { // (or one it has nothing of along most of its way through the square)
        let inn = 0, none = 0;
        for (let i = 0; i < m; i++) { const x = F.x(L.pts[i * 2]), s = F.s(L.pts[i * 2 + 1]); if (Math.abs(x) > F.E.half || Math.abs(s) > F.E.half) continue; inn++; if (F.E.deckAt(x, s, 3) == null) none++; }
        if (inn > 1 && none > inn * 0.4) L.dead = true;
      }
      if (L.cls === 'motorway') for (let i = 1; i < m; i++) if (opts[i].length + opts[i - 1].length > 1 && Math.abs(L.riseY[i] + g[i] - L.riseY[i - 1] - g[i - 1]) > 1.5 + 0.12 * Math.hypot(L.pts[i * 2] - L.pts[i * 2 - 2], L.pts[i * 2 + 1] - L.pts[i * 2 - 1])) L.dead = true;
    }
    for (const L of rd.lines) level(L);
  }
  // What stands in the street under a raised road and is taller than the deck over it: out (a street tree grew up
  // through the viaduct, trunk and all, and lamps and poles stood in its lanes)
  clearDecks(rd) {
    const src = (rd.items0 ||= rd.items);
    if (!src?.length) return;
    const C = 40, segs = new Map();
    for (const L of rd.lines) {
      if (!L.riseY) continue;
      const P = L.pts;
      for (let i = 0; i + 1 < P.length / 2; i++) {
        const h = Math.max(L.riseY[i], L.riseY[i + 1]);
        if (h < 0.4) continue;
        const s = [P[i * 2], P[i * 2 + 1], P[i * 2 + 2] - P[i * 2], P[i * 2 + 3] - P[i * 2 + 1], L.hw, Math.min(L.riseY[i], L.riseY[i + 1]), L.edge ? Math.max(L.edge[i * 2], L.edge[i * 2 + 2]) : 0, L.edge ? Math.min(L.edge[i * 2 + 1], L.edge[i * 2 + 3]) : 0, L.riseY[i], L.riseY[i + 1]], w = Math.max(L.hw, s[6], -s[7]) + 5;
        for (let cx = Math.floor((Math.min(s[0], s[0] + s[2]) - w) / C); cx <= Math.floor((Math.max(s[0], s[0] + s[2]) + w) / C); cx++) for (let cz = Math.floor((Math.min(s[1], s[1] + s[3]) - w) / C); cz <= Math.floor((Math.max(s[1], s[1] + s[3]) + w) / C); cz++) { const k = cx * 4096 + cz, l = segs.get(k); if (l) l.push(s); else segs.set(k, [s]); }
      }
    }
    rd.decks = segs;
    if (!segs.size) return;
    const out = [];
    for (let i = 0; i + 5 < src.length; i += 6) {
      const x = src[i + 1], z = src[i + 2], [H, r] = TALL[src[i]] || [2.4, 0.4];
      const under = (x, z, r) => (segs.get(Math.floor(x / C) * 4096 + Math.floor(z / C)) || []).some(([ax, az, ex, ez, hw, h, hi, lo]) => { if (h > H) return false; const l2 = ex * ex + ez * ez || 1, u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2)); if ((ax + ex * u - x) ** 2 + (az + ez * u - z) ** 2 < (hw + r) ** 2) return true; const o = ((z - az) * ex - (x - ax) * ez) / Math.sqrt(l2); return hi > lo && u > 0 && u < 1 && o < hi + r && o > lo - r; }); // (hi, lo: with the painted wedge where two part, which a street lamp grew up through)
      // (a signal's arm reaches out over the lanes from a kerb beside them)
      const arm = src[i] === 14 ? 1.6 : src[i] === 15 ? -1.6 : 0, ax = Math.cos(src[i + 3]) * arm, az = -Math.sin(src[i + 3]) * arm;
      if (!under(x, z, r) && !(arm && (under(x + ax, z + az, 0.3) || under(x + ax * 2, z + az * 2, 0.3)))) for (let k = 0; k < 6; k++) out.push(src[i + k]);
    }
    rd.items = Float32Array.from(out);
  }
  // Nor does a wire hang across a raised road, or in the room of the cars on it: any that does, anywhere between its two
  // ends, is left out whole, and so is one whose pole isn't there
  *clearWires(rd, soil) {
    const src = (rd.hung ||= [rd.wires, rd.spans]), [W, H] = src;
    if (!W?.length && !H?.length) return;
    const segs = rd.decks || new Map(), C = 40, poles = new Set(), key = (x, z) => Math.round(x * 10) * 65536 + Math.round(z * 10);
    for (let i = 0; i + 5 < rd.items.length; i += 6) if (rd.items[i] === 3) poles.add(key(rd.items[i + 1], rd.items[i + 2]));
    // (lo, hi: the lowest and highest of its cables at each end; sag: how far the lowest hangs down between)
    const meets = (x0, z0, x1, z1, lo0, hi0, lo1, hi1, sag) => {
      const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 1.5)); let g0 = null, g1 = 0;
      for (let k = 0; k <= n; k++) {
        const u = k / n, x = x0 + (x1 - x0) * u, z = z0 + (z1 - z0) * u;
        for (const [ax, az, ex, ez, hw, , hi, lo, ra, rb] of segs.get(Math.floor(x / C) * 4096 + Math.floor(z / C)) || []) {
          const l2 = ex * ex + ez * ez || 1, v = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2)), o = ((z - az) * ex - (x - ax) * ez) / Math.sqrt(l2);
          if ((ax + ex * v - x) ** 2 + (az + ez * v - z) ** 2 > (hw + 1) ** 2 && !(hi > lo && v > 0 && v < 1 && o < hi + 1 && o > lo - 1)) continue;
          if (g0 === null) { g0 = soil(x0, z0); g1 = soil(x1, z1); }
          const g = g0 + (g1 - g0) * u, deck = soil(x, z) + ra + (rb - ra) * v;
          if (g + lo0 + (lo1 - lo0) * u - sag * 4 * u * (1 - u) < deck + 5 && g + hi0 + (hi1 - hi0) * u > deck - 1.5) return true;
        }
      }
      return false;
    };
    const w = [], h = [];
    for (let i = 0; i + 3 < W.length; i += 4) {
      if (i % 256 === 252) yield;
      if (poles.has(key(W[i], W[i + 1])) && poles.has(key(W[i + 2], W[i + 3])) && !meets(W[i], W[i + 1], W[i + 2], W[i + 3], 6.15, 9.7, 6.15, 9.7, 0.85)) w.push(W[i], W[i + 1], W[i + 2], W[i + 3]);
    }
    for (let i = 0; i + 5 < H.length; i += 6) {
      if (i % 384 === 378) yield;
      if (i < rd.poled && !poles.has(key(H[i], H[i + 2]))) continue;
      if (!meets(H[i], H[i + 2], H[i + 3], H[i + 5], H[i + 1], H[i + 1], H[i + 4], H[i + 4], 0.25 + 0.035 * Math.hypot(H[i + 3] - H[i], H[i + 5] - H[i + 2]))) for (let k = 0; k < 6; k++) h.push(H[i + k]);
    }
    rd.wires = Float32Array.from(w); rd.spans = Float32Array.from(h);
  }
  // A raised road that runs on into the next tile. Each tile works its bridges' heights out from its own piece of the
  // map, and where a ramp starts just over the edge the two came out metres apart: a wall across the road. The tile
  // built second brings its deck to its neighbour's height at the edge, easing back to its own over FADE m
  // (that height: the higher of the two each tile works out ALONE (solo), which both can look up, whoever came first. By
  // the neighbour's height as it stood, itself already moved to ITS neighbours', it was another one every time a tile was
  // built again, and roads climbed by metres)
  stitch(t, rd, pos, S) {
    if (rd.met) this.easeTo(rd, pos, rd.met); // (first to the surveyed decks it meets in here: that is part of its own height)
    for (const L of rd.lines) L.solo = L.riseY ? Float32Array.from(L.riseY) : null;
    rd.solo = true;
    const todo = [];
    const deckOf = (T, L, lx, lz) => { // a line's height where it passes (lx, lz), in its tile's metres
      const P = L.pts, m = P.length / 2; let b = null, bd = 9;
      for (let i = 0; i + 1 < m; i++) {
        const ax = P[i * 2], az = P[i * 2 + 1], ex = P[i * 2 + 2] - ax, ez = P[i * 2 + 3] - az, l2 = ex * ex + ez * ez;
        if (l2 < 1e-6) continue;
        const u = Math.max(0, Math.min(1, ((lx - ax) * ex + (lz - az) * ez) / l2)), d = (ax + ex * u - lx) ** 2 + (az + ez * u - lz) ** 2;
        if (d < bd) { bd = d; const l = Math.sqrt(l2), R = L.solo; b = { y: this.ground(T.x, T.y, lx / S, lz / S) + (R ? R[i] + (R[i + 1] - R[i]) * u : 0), dx: ex / l, dz: ez / l, i, u }; }
      }
      return b;
    };
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = this.tiles.get(`${(((t.x + dx) % N) + N) % N}/${t.y + dz}`), NL = n?.mesh && n.data?.rd?.lines;
      // (one whose own heights aren't worked out yet, its map just loaded afresh, has none to give: read as lying on
      // the street, it brought the expressway down to it. It comes to ours when it is built)
      if (!NL || !n.data.rd.placed || !n.data.rd.solo) continue;
      const edge = dx + dz > 0 ? S : 0, ax = dx ? 0 : 1; // (which coordinate crosses the edge)
      const near = NL.filter((L) => { if (/rail|transit|path|track/.test(L.cls)) return false; for (let i = ax; i < L.pts.length; i += 2) if (Math.abs(L.pts[i] + (ax ? dz : dx) * S - edge) < 40) return true; return false; });
      for (const L of rd.lines) {
        if (/rail|transit|path|track/.test(L.cls)) continue;
        const P = L.pts;
        for (let i = 0; i + 3 < P.length; i += 2) {
          const a = P[i + ax] - edge, b = P[i + 2 + ax] - edge;
          // (or it ends just short of the edge, where the way's next piece begins)
          const tip = a * b <= 0 || a === b ? null : !i && Math.abs(a) < 14 && Math.abs(a) < Math.abs(b) ? 0 : i + 4 === P.length && Math.abs(b) < 14 && Math.abs(b) < Math.abs(a) ? 1 : null;
          if (tip == null && (a * b > 0 || a === b)) continue;
          const u = tip ?? a / (a - b), x = P[i] + (P[i + 2] - P[i]) * u, z = P[i + 1] + (P[i + 3] - P[i + 1]) * u, own = deckOf(t, L, x, z);
          if (!own) continue;
          // (of two decks one over the other, the one at its own height)
          const over = near.filter((Q) => Q.cls === L.cls && (Q.solo || L.solo)).map((Q) => [Q, deckOf(n, Q, x - dx * S, z - dz * S)]).filter(([, o]) => o && Math.abs(o.dx * own.dx + o.dz * own.dz) >= 0.9).sort((p, q) => Math.abs(p[1].y - own.y) - Math.abs(q[1].y - own.y));
          for (const [Q, o] of over) {
            if (Math.abs(o.y - own.y) > (/^(motorway|trunk)/.test(L.cls) ? 30 : 12) || this.cuts.holds(t, S, x, z)) break;
            // (the lower of the two comes up to the higher, whichever was built first: one tile knows of a bridge just past
            // the edge, the other only of the road's flat end, and the highway was at times pulled down on to the street.
            // But where one has it lie on the street, the other comes down to it)
            const y = L.solo && Q.solo ? Math.max(own.y, o.y) : L.solo ? o.y : own.y;
            if (L.solo) todo.push({ L, x, z, d: y - own.y });
            // (one that stands otherwise is built once more, now that it can know us: once for each height it should have)
            const v = Q.vr ? Q.vr[o.i] : -1, w = Q.vr ? Q.vr[o.i + 1] : -1;
            if (!Q.solo || !n.roadY || v < Q.v0 || w < Q.v0 || v + 1 >= Q.v1 || w + 1 >= Q.v1) break;
            const h = (q) => (n.roadY[q * 3 + 1] + n.roadY[q * 3 + 4]) / 2, k = `${t.key}:${Math.round(x)}:${Math.round(z)}`, to = Math.round(y * 5);
            if (Math.abs(h(v) + (h(w) - h(v)) * o.u - ROAD_LIFT - y) > 0.6 && (n.asked ||= new Map()).get(k) !== to) { n.asked.set(k, to); this.again(n); }
            break;
          }
        }
      }
    }
    this.easeTo(rd, pos, todo);
  }
  // roads brought up or down by d at given spots [{ L, x, z, d }], easing back to their own height either way
  easeTo(rd, pos, todo) {
    if (!todo.some((q) => Math.abs(q.d) > 0.05)) return;
    const FADE = Math.max(110, ...todo.map((q) => Math.abs(q.d) * 30)); // (never a steep way down to the neighbour's height)
    const ease = (d) => { const k = 1 - Math.min(1, d / FADE); return k * k * (3 - 2 * k); };
    // the pieces of road joined on to one that is eased go with it, as far as the easing reaches: left where they were,
    // a step stood where a highway's next piece began. A slip road can join a motorway where that has no point of its own
    const up = rd.lines.filter((L) => L.riseY), at = new Map(), pk = (P, i) => Math.round(P[i] * 2) + ',' + Math.round(P[i + 1] * 2);
    const join = (k, L) => { const l = at.get(k); if (!l) at.set(k, [L]); else if (!l.includes(L)) l.push(L); };
    const near = (L, x, z) => { // the place on a line nearest (x, z): [distance, point before it, how far on to the next]
      const P = L.pts; let b = null;
      for (let i = 0; i + 3 < P.length; i += 2) { const ex = P[i + 2] - P[i], ez = P[i + 3] - P[i + 1], u = Math.max(0, Math.min(1, ((x - P[i]) * ex + (z - P[i + 1]) * ez) / (ex * ex + ez * ez || 1))), d = Math.hypot(P[i] + ex * u - x, P[i + 1] + ez * u - z); if (!b || d < b[0]) b = [d, i / 2, u]; }
      return b;
    };
    for (const L of up) for (let i = 0; i < L.pts.length; i += 2) join(pk(L.pts, i), L);
    const inReach = (L) => todo.some(({ x, z }) => near(L, x, z)?.[0] < FADE + 20), close = up.filter(inReach);
    const ways = new Map(close.map((L) => [L, new Set()])), tie = (A, B) => { ways.get(A)?.add(B); ways.get(B)?.add(A); };
    for (const l of at.values()) if (l.length > 1) for (const A of l) for (const B of l) if (A !== B && ways.has(A) && ways.has(B)) tie(A, B);
    { const J = rd.seams || []; for (let j = 0; j + 5 < J.length; j += 6) tie(rd.lines[J[j]], rd.lines[J[j + 3]]); } // (and those drawn as one surface with it)
    for (const A of close) for (const i of [0, A.riseY.length - 1]) for (const B of close) { if (A === B) continue; const q = near(B, A.pts[i * 2], A.pts[i * 2 + 1]); if (q && q[0] < 2 && A.rise && B.rise && Math.abs(B.rise[q[1]] + (B.rise[q[1] + 1] - B.rise[q[1]]) * q[2] - A.rise[i]) < 0.6) tie(A, B); }
    const groups = todo.map(({ L, x, z, d }) => { const all = new Set([L]); for (const A of all) for (const B of ways.get(A) || []) if (!all.has(B) && near(B, x, z)[0] < FADE) all.add(B); return { L, x, z, d, all }; });
    const of = new Map();
    for (const L of close) {
      const G = groups.filter((g) => g.all.has(L));
      if (!G.length) continue;
      const P = L.pts, m = L.riseY.length, d = new Float32Array(m);
      for (let i = 0; i < m; i++) { let t = 0, w = 0; for (const g of G) { const l = Math.hypot(P[i * 2] - g.x, P[i * 2 + 1] - g.z), e = (g.L === L ? 1 + 60 * Math.max(0, 1 - l / 45) ** 2 : 1) / (l * l + 0.05); t += g.d * ease(l) * e; w += e; } d[i] = L.sv?.[i] ? 0 : t / w; } // (at each crossing, its own: its nearest points can lie some metres off, where the road beside it, crossing at another height, counted as much)
      of.set(L, d);
    }
    // (a slip road's foot on a street stays down there: lifted along with its other end, it began with a step of 0.9 m)
    let street = null;
    for (const [L, d] of of) {
      const P = L.pts, m = d.length;
      if (!L.link) continue;
      for (const e of [0, m - 1]) {
        if (!(d[e] > 0.05) || L.riseY[e] > 0.2) continue;
        street ||= rd.lines.filter((Q) => !Q.riseY && !Q.dead && !/rail|transit|path|track|motorway|trunk/.test(Q.cls) && Q.pts.length > 3);
        if (!street.some((Q) => near(Q, P[e * 2], P[e * 2 + 1])[0] < 1)) continue; // (the street need have no point of its own there)
        for (let i = e, s = 0; i >= 0 && i < m; i += e ? -1 : 1) { if (i !== e) { const j = i + (e ? 1 : -1); s += Math.hypot(P[i * 2] - P[j * 2], P[i * 2 + 1] - P[j * 2 + 1]); } if (d[i] > s * 0.06) d[i] = s * 0.06; }
      }
    }
    // (pieces that share a point go the same way there. Each eased by its own crossings, two of one ramp came apart by
    // 0.8 m where they meet, and a car drove in under the next one's deck)
    const share = new Map(), put = new Map();
    for (const L of up) for (let i = 0; i < L.riseY.length; i++) { const k = pk(L.pts, i * 2); if (at.get(k).length > 1) { const l = share.get(k); if (l) l.push([L, i]); else share.set(k, [[L, i]]); } }
    for (const l of share.values()) for (const [L, i] of l) {
      const S = l.filter(([Q, j]) => Math.abs(Q.riseY[j] - L.riseY[i]) < 0.35);
      if (S.length < 2) continue;
      const v = S.map(([Q, j]) => of.get(Q)?.[j] || 0), c = v.reduce((a, b) => a + b, 0) / v.length - (of.get(L)?.[i] || 0);
      if (v.some((q) => Math.abs(q - v[0]) > 0.02)) { const q = put.get(L); if (q) q.push([i, c]); else put.set(L, [[i, c]]); }
    }
    for (const [L, A] of put) {
      const P = L.pts, m = L.riseY.length, d = of.get(L) || new Float32Array(m), C = A.map(([i, c]) => [P[i * 2], P[i * 2 + 1], c]);
      for (const g of groups) if (g.L === L) C.push([g.x, g.z, 0]); // (what it has to be at the tile's edge stays)
      for (let i = 0; i < m; i++) { let t = 0, w = 0, k = 0; for (const [x, z, c] of C) { const l = Math.hypot(P[i * 2] - x, P[i * 2 + 1] - z), e = 1 / (l * l + 0.01); t += c * e; w += e; k = Math.max(k, 1 - l / 70); } d[i] += (t / w) * k * k * (3 - 2 * k); }
      of.set(L, d);
    }
    for (const [L, d] of of) for (let i = 0; i < d.length; i++) { d[i] = Math.max(-L.riseY[i], d[i]); L.riseY[i] += d[i]; }
    this.shiftRoads(rd, pos, of);
  }
  // A highway's SURFACE over the tile's edge: the two tiles' halves of it, as drawn, end at one height. (stitch goes by
  // their lines; what each tile did to the drawn road after that, clear of its own grass, level with its own
  // neighbours, left steps of up to two metres across the lanes.) The lower comes up to the higher, a mesh already
  // standing next door too, both its edges by their own share, easing out along the road
  meetEdge(t) { // (as it comes to stand: worked out earlier, a neighbour was at times put right just as its next self was on the way)
    const rd = t.data.rd, pos = t.roadY, S = t.S || this.tileSize(t.y);
    const wide = (L, i) => (L.edge ? [L.edge[i * 2], L.edge[i * 2 + 1]] : [L.hw, -L.hw]);
    const cross = (R, P0, ax, edge) => {
      const out = [];
      for (const L of R.lines) {
        // (a street's bridge too: over a river's bank its two halves ended up to 0.7 m apart, and a car fell in between)
        const fast = L.vr && L.edge && /^(motorway|trunk)/.test(L.cls), P = L.pts, n = P.length / 2;
        if (!fast && !(L.bridge && L.riseY && !L.vr && !(L.jx || []).some((s, j) => j % 3 === 0 && s > 0.01 && s < L.total - 0.01) && L.v1 - L.v0 >= n * 2 && !/rail|transit|path|track|motorway|trunk/.test(L.cls))) continue;
        for (let i = 0; i + 1 < n; i++) {
          const a = P[i * 2 + ax] - edge, b = P[i * 2 + 2 + ax] - edge, v = fast ? L.vr[i] : L.v0 + i * 2, w = fast ? L.vr[i + 1] : v + 2;
          if (a * b > 0 || a === b || v < 0 || w < 0) continue;
          if (i && !a && out.at(-1)?.L === L && out.at(-1).i === i - 1) continue; // (a point right on the edge: once, or it was put right twice over)
          const u = a / (a - b), f = (k) => P0[(v + k) * 3 + 1] * (1 - u) + P0[(w + k) * 3 + 1] * u, l = Math.hypot(P[i * 2 + 2] - P[i * 2], P[i * 2 + 3] - P[i * 2 + 1]);
          out.push({ L, i, q: P[i * 2 + 1 - ax] * (1 - u) + P[i * 2 + 3 - ax] * u, x: P[i * 2] * (1 - u) + P[i * 2 + 2] * u, z: P[i * 2 + 1] * (1 - u) + P[i * 2 + 3] * u, hi: f(0), lo: f(1), e0: wide(L, i)[0], e1: wide(L, i)[1], dx: (P[i * 2 + 2] - P[i * 2]) / l, dz: (P[i * 2 + 3] - P[i * 2 + 1]) / l });
        }
      }
      return out;
    };
    const raise = (R, P0, c, dh, dl, all) => { // (all: the crossings of that edge: a road with one of its own is seen to there)
      // the line's surface up by dh at its one edge and dl at the other, and what stands on it
      const F = Math.max(24, Math.max(Math.abs(dh), Math.abs(dl)) * 18), L = c.L, P = L.pts, m = P.length / 2;
      const k = (x, z) => { const e = 1 - Math.min(1, Math.hypot(x - c.x, z - c.z) / F); return e * e * (3 - 2 * e); };
      const same = R.lines.filter((Q) => Q === L || (L.vr && Q.vr && Q.edge && (/^(motorway|trunk)/.test(Q.cls) && !all.some((o) => o.L === Q) && [0, Q.pts.length - 2].some((j) => [0, P.length - 2].some((i) => Math.hypot(Q.pts[j] - P[i], Q.pts[j + 1] - P[i + 1]) < 0.6 && Math.hypot(P[i] - c.x, P[i + 1] - c.z) < F)))));
      for (const Q of same) {
        for (let v = Q.v0; v < Q.v1; v++) {
          if (R.rise || R.drop ? !(R.rise?.[v] > 0.02) && !(R.drop && R.drop[v] < 0.4) : R.feet?.[v] !== 0) continue;
          const x = P0[v * 3], z = P0[v * 3 + 2], e = k(x, z);
          if (!e) continue;
          const o = (z - c.z) * c.dx - (x - c.x) * c.dz, w = Q === L && Math.hypot(x - c.x, z - c.z) < 30 ? Math.max(0, Math.min(1, (c.e0 - o) / (c.e0 - c.e1 || 1))) : 0.5;
          P0[v * 3 + 1] += (dh * (1 - w) + dl * w) * e;
        }
        if (Q.riseY) for (let i = 0; i < Q.riseY.length; i++) if (Q.riseY[i] > 0.05) { const d = ((dh + dl) / 2) * k(Q.pts[i * 2], Q.pts[i * 2 + 1]); Q.riseY[i] += d; if (Q.selfY) Q.selfY[i] += d; }
      }
    };
    const drawn = (T) => { // its mesh has its own copy of the heights, and points of its own along the cut
      const G = T.roadY, seen = new Set();
      T.rails = null;
      this.meetSeams(T, T.data.rd, G, S);
      T.mesh.traverse((o) => {
        const p = o.name !== 'road-tunnel-road' && o.geometry?.attributes?.aRd && o.geometry.attributes.position; // (a tunnel's road has heights of its own: roadTunnels.js)
        if (!p || seen.has(p)) return;
        seen.add(p);
        const Y = p.array, c = p.cut, m = c ? c.n : G.length / 3;
        if (m * 3 !== G.length) return;
        for (let i = 1; i < G.length; i += 3) Y[i] = G[i];
        if (c) for (let i = 0; i < c.mixed.length; i += 3) Y[(m + i / 3) * 3 + 1] = Y[c.mixed[i] * 3 + 1] + (Y[c.mixed[i + 1] * 3 + 1] - Y[c.mixed[i] * 3 + 1]) * c.mixed[i + 2];
        p.needsUpdate = true;
      });
    };
    let up = false;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = this.tiles.get(`${(((t.x + dx) % N) + N) % N}/${t.y + dz}`), G = n?.mesh && n.data?.rd?.placed && n.roadY;
      if (!G) continue;
      const ax = dx ? 0 : 1, A = cross(rd, pos, ax, dx + dz > 0 ? S : 0), B = cross(n.data.rd, G, ax, dx + dz > 0 ? 0 : S);
      let moved = false, own = false;
      const old = n.hz === -1; // (it is about to be built again, for ours: only it goes along, for now)
      for (const a of A) {
        let b = null, bd = 1e9;
        for (const c of B) {
          if (c.L.cls !== a.L.cls || Math.abs(c.q - a.q) > 1.5 || c.dx * a.dx + c.dz * a.dz < 0.9) continue;
          const d = Math.abs(c.hi + c.lo - a.hi - a.lo) + Math.abs(c.q - a.q);
          if (d < bd) { bd = d; b = c; }
        }
        if (!b) continue;
        if (this.cuts.sets(t, S, a.L, a.i) && this.cuts.sets(n, S, b.L, b.i)) continue; // (at the plan's height on both sides)
        let h = b.hi - a.hi, l = b.lo - a.lo;
        // (two that lie on the ground there stay near it: each going up to the other and then a little over, tile by tile
        // as they were built again, they climbed 8 m)
        const flat = (c) => !c.L.riseY || Math.max(c.L.riseY[c.i], c.L.riseY[c.i + 1]) < 0.3;
        const up = this.ground(t.x, t.y, a.x / S, a.z / S) + ROAD_LIFT + 1.2;
        if (flat(a) && flat(b)) { // (and back down there if they had climbed)
          const m = Math.min(up, Math.max(a.hi, b.hi)), q = Math.min(up, Math.max(a.lo, b.lo));
          if (Math.max(Math.abs(m - a.hi), Math.abs(q - a.lo)) > 0.02) { if (!old) { raise(rd, pos, a, m - a.hi, q - a.lo, A); own = true; } }
          if (Math.max(Math.abs(m - b.hi), Math.abs(q - b.lo)) > 0.02) { raise(n.data.rd, G, b, m - b.hi, q - b.lo, B); moved = true; }
          continue;
        }
        if (Math.max(Math.abs(h), Math.abs(l)) < 0.02 || Math.max(Math.abs(h), Math.abs(l)) > 8) continue;
        if (!old && (h > 0 || l > 0)) { raise(rd, pos, a, Math.max(0, h), Math.max(0, l), A); own = true; }
        if (h < 0 || l < 0) { raise(n.data.rd, G, b, Math.max(0, -h), Math.max(0, -l), B); moved = true; }
      }
      if (moved) drawn(n);
      up ||= own;
    }
    if (up) drawn(t);
  }
  // PAST THE TILE'S EDGE a road's line runs on some way beside the next tile's own: at that tile's heights, for the cars that
  // follow it over (each worked its own out, and they came to three metres apart). Both ways, whichever was built last.
  // (Only what a tile worked out ITSELF is handed on (selfY), and a point right on the edge is its own: handed to and fro, a
  // height from before the survey of Shibuya was in came back into the tile built anew, a street's end 7 m up in the air)
  agree(t) {
    for (const L of t.data.rd.lines) L.selfY = L.riseY ? Float32Array.from(L.riseY) : null;
    const nearest = (A, x, z, L, dx, dz) => {
      let bd = 4, y = null;
      for (const Q of A) {
        if (Q.cls !== L.cls) continue;
        const P = Q.pts;
        for (let i = 0; i + 3 < P.length; i += 2) {
          const ax = P[i], az = P[i + 1], ex = P[i + 2] - ax, ez = P[i + 3] - az, l2 = ex * ex + ez * ez;
          if (l2 < 1e-6) continue;
          const u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2)), d = (ax + ex * u - x) ** 2 + (az + ez * u - z) ** 2;
          if (d + (Q.layer === L.layer ? 0 : 1) < bd && Math.abs(ex * dx + ez * dz) > 0.85 * Math.sqrt(l2)) { bd = d + (Q.layer === L.layer ? 0 : 1); // (of a bridge's two decks, one over the other, its own)
            const R = Q.selfY; y = R ? R[i / 2] + (R[i / 2 + 1] - R[i / 2]) * u : 0; }
        }
      }
      return y;
    };
    const S = t.S, side = (A, T, ox, oz) => {
      const B = T.data.rd.lines.filter((Q) => !Q.dead && !/rail|transit|path|track/.test(Q.cls) && Q.pts.some((v, i) => (i % 2 ? oz : ox) && Math.abs(v - ((i % 2 ? oz : ox) > 0 ? 0 : S)) < 60)); // (those by the edge between the two)
      for (const L of A.data.rd.lines) {
        if (!L.riseY || /rail|transit|path|track/.test(L.cls)) continue;
        const P = L.pts, m = P.length / 2;
        for (let i = 0; i < m; i++) {
          const x = P[i * 2] - ox * S, z = P[i * 2 + 1] - oz * S;
          if (x < 0 || z < 0 || x > S || z > S || (ox ? Math.min(x, S - x) : Math.min(z, S - z)) < 0.01) continue;
          const a = Math.max(0, i - 1), b = Math.min(m - 1, i + 1), dx = P[b * 2] - P[a * 2], dz = P[b * 2 + 1] - P[a * 2 + 1], l = Math.hypot(dx, dz) || 1, y = nearest(B, x, z, L, dx / l, dz / l);
          // (at a cutting's planned height it is the same in both already, and stays. But the plan takes a ramp for its own on
          // one side of the edge and not on the other: the cars came over it 4 m under the deck)
          if (y != null && !(L.cls === 'motorway' && Math.abs(y - L.riseY[i]) < 0.3 && this.cuts.sets(A, S, L, i))) L.riseY[i] = y;
        }
      }
    };
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = this.tiles.get(`${(((t.x + dx) % N) + N) % N}/${t.y + dz}`);
      if (n?.mesh && n.data?.rd?.placed) { side(t, n, dx, dz); side(n, t, -dx, -dz); }
    }
  }
  // the roads of the tile a place is in, and where it lies in them (null until the tile is built)
  roadsAt(lat, lon) {
    const fx = colOf(lon), fy = rowOf(lat), t = this.tiles.get(`${Math.floor(fx)}/${Math.floor(fy)}`);
    if (!t?.mesh || !t.data?.rd?.placed) return null;
    return { lines: t.data.rd.lines, ground: (u, v) => this.ground(t.x, t.y, u, v), S: t.S, x: (fx - t.x) * t.S, z: (fy - t.y) * t.S };
  }
  // raised roads moved up or down by so much at each point of their lines (of: line → d), and the road drawn with them
  shiftRoads(rd, pos, of) {
    for (const [L, d] of of) {
      const P = L.pts, m = d.length;
      let j = 0;
      for (let v = L.v0; v < L.v1; v++) {
        if (!(rd.rise?.[v] > 0.02) && !(L.vr && rd.drop && rd.drop[v] < 0.4)) continue; // (its walls', skirts' and banks' feet stay on the ground; the road itself goes along even where the map has it down on the street, or cars drove a storey above it)
        const x = pos[v * 3], z = pos[v * 3 + 2]; let bd = 1e9, add = 0;
        const look = (i) => {
          const ax = P[i * 2], az = P[i * 2 + 1], ex = P[i * 2 + 2] - ax, ez = P[i * 2 + 3] - az, u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))), q = (ax + ex * u - x) ** 2 + (az + ez * u - z) ** 2;
          if (q < bd) { bd = q; add = d[i] + (d[i + 1] - d[i]) * u; j = i; }
        };
        const j0 = j; for (let i = Math.max(0, j0 - 3); i <= Math.min(m - 2, j0 + 3); i++) look(i); // (they come in order along it)
        if (bd > (L.hw + 1) ** 2) for (let i = 0; i + 1 < m; i++) look(i);
        pos[v * 3 + 1] += add;
      }
    }
  }
  // (a road's deck runs straight between its own points, over uneven ground too: so do those put in between, see firm)
  straighten(t, rd, pos, S) {
    const of = new Map();
    for (const L of rd.lines) {
      if (!L.mid || !L.riseY) continue;
      const P = L.pts, y = Array.from(L.riseY, (r, i) => r + this.ground(t.x, t.y, P[i * 2] / S, P[i * 2 + 1] / S)), to = spread(L, firm(L).map((i) => y[i])), d = Float32Array.from(y, (v, i) => (L.mid[i] ? to[i] - v : 0));
      if (!d.some((v) => Math.abs(v) > 0.005)) continue;
      for (let i = 0; i < d.length; i++) L.riseY[i] += d[i];
      of.set(L, d);
    }
    if (of.size) this.shiftRoads(rd, pos, of);
  }
  // Raised roads hold an even grade of their own: over falling ground (a river's bluff, a valley's side) the deck rode
  // down with it at 1 in 3. It leaves the ground instead, as a viaduct does, and comes down as steeply as its kind of
  // road may. Only ever lifted; where it lands on a street it stays on it, and what passes over it is lifted with it
  *evenGrade(t, rd, pos, S) { // (in steps: see runBuild)
    const X = rd.lines.filter((L) => L.riseY && !/rail|transit|path|track/.test(L.cls) && L.pts.length > 3);
    if (!X.length) return;
    const Y = [], fix = [], at = new Map(), node = new Map(), line = new Map(), E = [];
    let work = 0;
    for (const L of X) {
      if ((++work & 31) === 0) yield;
      const I = firm(L), P = I ? I.flatMap((i) => [L.pts[i * 2], L.pts[i * 2 + 1]]) : L.pts, R = I ? I.map((i) => L.riseY[i]) : L.riseY, m = P.length / 2, ids = new Int32Array(m), y = new Float32Array(m), s = L.along = new Float32Array(m);
      line.set(L, P);
      for (let i = 0; i < m; i++) {
        if (i) s[i] = s[i - 1] + Math.hypot(P[i * 2] - P[i * 2 - 2], P[i * 2 + 1] - P[i * 2 - 1]);
        y[i] = this.ground(t.x, t.y, P[i * 2] / S, P[i * 2 + 1] / S) + R[i];
        const k = Math.round(P[i * 2] * 2) + ',' + Math.round(P[i * 2 + 1] * 2), l = at.get(k) || [];
        let v = l.find((q) => Math.abs(Y[q] - y[i]) < 0.8);
        if (v == null) { v = Y.length; Y.push(y[i]); fix.push(0); l.push(v); at.set(k, l); }
        if (R[i] < 0.3) fix[v] = 1;
        ids[i] = v;
      }
      node.set(L, ids);
      const g = L.link ? 0.09 : /^(motorway|trunk)/.test(L.cls) ? 0.055 : 0.11;
      for (let i = 1; i < m; i++) if (ids[i] !== ids[i - 1]) E.push([ids[i - 1], ids[i], Math.max(0.3, s[i] - s[i - 1]) * g]);
    }
    const J = rd.seams || [];
    if (!E.some(([a, b, h]) => Math.abs(Y[a] - Y[b]) > h * 1.15 + 0.1)) { for (const L of X) L.along = null; return; } // (level enough as it is)
    yield;
    const A = Float64Array.from(Y), top = Float64Array.from(Y, (y, v) => (fix[v] ? y : 1e6));
    for (let it = 0, more = true; more && it < 80; it++) { more = false; for (const [a, b, h] of E) { if (top[a] + h * 1.4 < top[b] - 1e-3) { top[b] = top[a] + h * 1.4; more = true; } if (top[b] + h * 1.4 < top[a] - 1e-3) { top[a] = top[b] + h * 1.4; more = true; } } E.reverse(); }
    for (let v = 0; v < Y.length; v++) top[v] = Math.max(Y[v], Math.min(top[v], Y[v] + 25));
    const seg = (L, d) => { const s = L.along; let i = 1; while (i < s.length - 1 && s[i] < d) i++; return [node.get(L)[i - 1], node.get(L)[i], Math.max(0, Math.min(1, (d - s[i - 1]) / Math.max(1e-3, s[i] - s[i - 1])))]; };
    const mid = ([a, b, u], H) => H[a] + (H[b] - H[a]) * u, ties = [], even = [];
    const Q = rd.pairs || [];
    for (let j = 0; j + 4 < Q.length; j += 5) { // (what passes over what keeps its room; halves of a road, side by side, stay level)
      const U = rd.lines[Q[j]], W = rd.lines[Q[j + 2]];
      if (!node.has(U) || !node.has(W)) continue;
      const a = seg(U, Q[j + 1]), b = seg(W, Q[j + 3]), room = mid(a, Y) - mid(b, Y);
      if (!Q[j + 4]) { if (Math.abs(room) < 1.5) even.push([a, b]); }
      else if (room > 1) ties.push([a, b, Math.min(room, 6.2)]);
    }
    for (const L of X) for (const i of [0, node.get(L).length - 1]) { if ((++work & 7) === 0) yield; for (const M of X) { // (a slip road's end on a road with no point of its own there)
      if (M === L) continue;
      const P = line.get(M), x = line.get(L)[i * 2], z = line.get(L)[i * 2 + 1], v = node.get(L)[i];
      if (node.get(M).includes(v)) continue;
      for (let j = 0; j + 3 < P.length; j += 2) {
        const ex = P[j + 2] - P[j], ez = P[j + 3] - P[j + 1], u = ((x - P[j]) * ex + (z - P[j + 1]) * ez) / (ex * ex + ez * ez || 1);
        if (u < 0 || u > 1 || (P[j] + ex * u - x) ** 2 + (P[j + 1] + ez * u - z) ** 2 > 4) continue;
        const q = [node.get(M)[j / 2], node.get(M)[j / 2 + 1], u];
        if (Math.abs(mid(q, Y) - Y[v]) < 0.8) { ties.push([[v, v, 0], q, 0]); even.push([[v, v, 0], q]); }
        break;
      }
    } }
    // two that are drawn as one surface (a slip road beside its main road) stay one: lifted alike, whatever the ground does
    const joined = [];
    for (let j = 0; j + 5 < J.length; j += 6) {
      const U = rd.lines[J[j]], W = rd.lines[J[j + 3]];
      if (!node.has(U) || !node.has(W) || U.mid?.[J[j + 1]]) continue;
      const y = this.seamLevel(rd, pos, J, j), v = node.get(U)[U.mid ? firm(U).indexOf(J[j + 1]) : J[j + 1]];
      if (y != null) joined.push([[v, v, 0], seg(W, J[j + 4]), Math.max(-1.5, Math.min(1.5, y - pos[J[j + 2] * 3 + 1]))]);
    }
    // (what passes under another road rises only as far as that one can make way for it)
    for (let it = 0, more = true; more && it < 60; it++) {
      if ((it & 7) === 0) yield;
      more = false;
      const cap = (v, y) => { const n = Math.max(Y[v], y); if (n < top[v] - 1e-3) { top[v] = n; more = true; } };
      for (const [a, b, room] of ties) if (room) { const y = mid(a, top) - room; cap(b[0], y); cap(b[1], y); }
      for (const [a, b, h] of E) { cap(b, top[a] + h * 1.4); cap(a, top[b] + h * 1.4); }
      E.reverse();
    }
    const lift = (v, y) => { const n = Math.min(y, top[v]); if (n > A[v] + 1e-3) { A[v] = n; return true; } return false; };
    for (let it = 0, more = true; more && it < 120; it++) {
      if ((it & 7) === 0) yield;
      more = false;
      for (const [a, b, h] of E) more = lift(a, A[b] - h) || lift(b, A[a] - h) || more;
      for (const [a, b, room] of ties) { const e = mid(b, A) + room - mid(a, A); if (e > 0.02) { more = lift(a[0], A[a[0]] + e) || more; if (a[1] !== a[0]) more = lift(a[1], A[a[1]] + e) || more; } }
      E.reverse();
    }
    const clear = A.slice(), extra = tileInZone(t.x, t.y) ? 0.5 : 4; // (here each road has its room over the others)
    const nudge = ([a, b, u], e) => { if (a === b) { A[a] = Math.max(Y[a], Math.min(top[a], A[a] + e)); return; } const w = (1 - u) ** 2 + u * u; for (const [v, k] of [[a, 1 - u], [b, u]]) A[v] = Math.max(Y[v], Math.min(top[v], A[v] + (e * k) / w)); };
    for (let it = 0; it < 24; it++) {
      if ((it & 3) === 0) yield;
      for (const [a, b] of even) { const e = mid(b, A) - mid(a, A); if (Math.abs(e) > 0.02) { nudge(a, e / 2); nudge(b, -e / 2); } } // (side by side they meet halfway: each lifted to the other, they climbed without end)
      for (const [a, b, o] of joined) { const e = mid(b, A) - mid(b, Y) - A[a[0]] + Y[a[0]] + o; if (Math.abs(e) > 0.02) { nudge(a, e / 2); nudge(b, -e / 2); } }
      if (it < 16) for (const L of X) { // (its slope changes gently)
      const N = node.get(L), s = L.along;
      for (let i = 1; i < N.length - 1; i++) { if (A[N[i]] - Y[N[i]] < 0.05) continue; const a = s[i] - s[i - 1], b = s[i + 1] - s[i], y = A[N[i - 1]] + ((A[N[i + 1]] - A[N[i - 1]]) * a) / (a + b || 1); A[N[i]] = Math.max(Y[N[i]], A[N[i]] + (y - A[N[i]]) * 0.3); }
      }
    }
    // (drawn level with a neighbour, a road could be left in a hollow of its own: its steepest is kept to the end)
    for (let it = 0, more = true; more && it < 60; it++) {
      more = false;
      for (const [a, b, h] of E) more = lift(a, A[b] - h) || lift(b, A[a] - h) || more;
      // (back up to that, no further: two that cross and then join, each lifted off the other, climbed 25 m in Shibuya)
      for (const [a, b, room] of ties) if (room) { const e = mid(b, A) + room - mid(a, A); if (e > 0.02) for (const v of a[0] === a[1] ? [a[0]] : [a[0], a[1]]) more = lift(v, Math.min(A[v] + e, clear[v] + extra)) || more; }
      E.reverse();
    }
    const of = new Map();
    for (const L of X) {
      const d = spread(L, Float32Array.from(node.get(L), (v) => A[v] - Y[v]));
      if (d.some((v) => v > 0.05)) { of.set(L, d); for (let i = 0; i < d.length; i++) L.riseY[i] += d[i]; }
      L.along = null;
    }
    if (of.size) this.shiftRoads(rd, pos, of);
  }
  // Roads drawn as one surface (rd.seams) are at one height. Each was fitted to the ground by itself, a bridge and the
  // slip road beside it by different rules, and over a bluff they came out metres apart: a hole where the one goes over
  // into the other. The lower comes up to the higher, and what they are joined on to goes with them, the nearer the more
  *joinRoads(t, rd, pos, S) {
    const J = rd.seams || [], node = new Map(), at = new Map(), V = [], C = [], need = []; let off = false;
    for (let j = 0; j + 5 < J.length; j += 6) { const y = this.seamLevel(rd, pos, J, j); if (y != null) { const o = y - pos[J[j + 2] * 3 + 1]; need.push([j, o]); off ||= Math.abs(o) > 0.15; } }
    // (a point of the map's that several roads share, at one height there, is one: they come to it together)
    yield;
    let work = 0;
    for (const L of rd.lines) {
      if ((++work & 63) === 0) yield;
      if (!L.riseY || /rail|transit|path|track/.test(L.cls)) continue;
      const P = L.pts, m = P.length / 2, ids = new Int32Array(m);
      for (let i = 0; i < m; i++) {
        if (L.mid?.[i]) { ids[i] = -1; continue; }
        const y = L.riseY[i], r = L.rise ? L.rise[i] : 0, k = Math.round(P[i * 2] * 2) + ',' + Math.round(P[i * 2 + 1] * 2), l = at.get(k) || [];
        let v = l.find((q) => Math.abs(V[q].r - r) < 0.35 && Math.abs(V[q].lo - y) < 6);
        if (v == null) { v = V.length; V.push({ r, lo: y, hi: y, fix: 0, e: [] }); l.push(v); at.set(k, l); }
        const q = V[v]; q.lo = Math.min(q.lo, y); q.hi = Math.max(q.hi, y);
        if (y < 0.3 || L.sv?.[i]) q.fix = 1;
        ids[i] = v;
      }
      node.set(L, ids);
    }
    for (const q of V) { q.y = q.fix ? q.lo : (q.lo + q.hi) / 2; off ||= q.hi - q.lo > 0.15; }
    if (!off) return;
    const between = (L, I, d) => { let i = 1; while (i < I.length - 1 && (L.cum[i] < d || I[i] < 0)) i++; let h = i - 1; while (I[h] < 0) h--; return [h, i]; }; // (the points of its own either side of a place along it)
    const own = (L, i) => V[node.get(L)[i]].y - L.riseY[i]; // (what its point is moved by if the shared one stays)
    for (const [L, ids] of node) {
      const P = L.pts;
      for (let i = 1, j = 0; i < ids.length; i++) if (ids[i] >= 0) { if (ids[j] !== ids[i]) { const w = 1 / Math.max(1, Math.hypot(P[i * 2] - P[j * 2], P[i * 2 + 1] - P[j * 2 + 1])), c = own(L, j) - own(L, i); V[ids[i]].e.push(ids[j], w, c); V[ids[j]].e.push(ids[i], w, -c); } j = i; }
    }
    for (const [j, o] of need) {
      const U = rd.lines[J[j]], W = rd.lines[J[j + 3]], A = node.get(U), B = node.get(W);
      if (!A || !B || !W.cum || A[J[j + 1]] < 0) continue;
      const a = A[J[j + 1]], [h, i] = between(W, B, J[j + 4]), u = Math.max(0, Math.min(1, (J[j + 4] - W.cum[h]) / Math.max(1e-3, W.cum[i] - W.cum[h])));
      if (a !== B[h] && a !== B[i]) C.push([a, B[h], B[i], u, o + own(W, h) * (1 - u) + own(W, i) * u - own(U, J[j + 1])]);
    }
    // (what passes over what keeps its room)
    const over = [], Q = rd.pairs || [], spot = (L, d) => {
      const I = node.get(L); if (!I) return null;
      const P = L.pts, m = I.length;
      if (!L.cum) { L.cum = new Float32Array(m); for (let i = 1; i < m; i++) L.cum[i] = L.cum[i - 1] + Math.hypot(P[i * 2] - P[i * 2 - 2], P[i * 2 + 1] - P[i * 2 - 1]); }
      const [h, i] = between(L, I, d), u = Math.max(0, Math.min(1, (d - L.cum[h]) / Math.max(1e-3, L.cum[i] - L.cum[h]))), g = (k) => this.ground(t.x, t.y, P[k * 2] / S, P[k * 2 + 1] / S) + L.riseY[k];
      return { a: I[h], b: I[i], u, y: g(h) * (1 - u) + g(i) * u, o: own(L, h) * (1 - u) + own(L, i) * u };
    };
    for (let j = 0; j + 4 < Q.length; j += 5) {
      if (!Q[j + 4]) continue;
      const a = spot(rd.lines[Q[j]], Q[j + 1]), b = spot(rd.lines[Q[j + 2]], Q[j + 3]), room = a && b ? a.y - b.y : 0;
      if (room > 1) over.push([a, b, Math.min(room, 5.6) - room - a.o + b.o]);
    }
    const most = tileInZone(t.x, t.y) ? 2.5 : 6.2, n = V.length, D = new Float64Array(n), low = Float64Array.from(V, (q) => (q.fix ? 0 : -Math.max(0, Math.min(0.3, q.y - 0.4)))), hi = Float64Array.from(V, (q) => (q.fix ? 0 : 1e9)), put = (v, x) => { D[v] = Math.max(low[v], Math.min(hi[v], x)); };
    for (let it = 0; it < 160; it++) {
      if ((it & 7) === 0) yield;
      for (let q = 0; q < n; q++) { // (as evenly as may be along each road)
        const v = it & 1 ? n - 1 - q : q, e = V[v].e; let t = 0, w = 0.0015;
        for (let i = 0; i < e.length; i += 3) { t += (D[e[i]] + e[i + 2]) * e[i + 1]; w += e[i + 1]; }
        put(v, D[v] + (t / w - D[v]) * 0.8);
      }
      for (const [a, b, c, u, o] of C) { // (o: how much higher the other lay. Halfway each: the lower brought all the way up, they climbed without end)
        const x = D[b] * (1 - u) + D[c] * u + o - D[a], k = 0.45 / (1 - 2 * u * (1 - u));
        put(a, D[a] + x * 0.45); put(b, D[b] - x * k * (1 - u)); put(c, D[c] - x * k * u);
      }
      for (const [a, b, o] of over) {
        const e = o - (D[a.a] * (1 - a.u) + D[a.b] * a.u) + D[b.a] * (1 - b.u) + D[b.b] * b.u;
        if (e <= 0.01) continue;
        const w = Math.max(D[b.a], D[b.b]) > 0.05 ? 0.5 : 0; // (the lower one goes back down first, as far as it was raised)
        for (const v of [b.a, b.b]) put(v, D[v] - Math.min(Math.max(0, D[v]), e * w));
        for (const v of [a.a, a.b]) if (D[v] < most) put(v, Math.min(most, D[v] + e * (1 - w)));
      }
    }
    yield;
    const of = new Map();
    for (const [L, ids] of node) { let d = Float32Array.from(ids, (v, i) => (v < 0 ? 0 : D[v] + own(L, i))); if (L.mid) d = spread(L, d.filter((_, i) => !L.mid[i])); if (d.some((v) => Math.abs(v) > 0.03)) of.set(L, d); }
    for (const [L, d] of of) for (let i = 0; i < d.length; i++) L.riseY[i] += d[i];
    if (of.size) this.shiftRoads(rd, pos, of);
  }
  // the height of the road that seam j's edge (rd.seams) lies against, right there, or null
  seamLevel(rd, pos, J, j) {
    const W = rd.lines[J[j + 3]], v = J[j + 2] * 3, P = W.pts, m = P.length / 2;
    if (!W.vr || !W.edge) return null;
    if (!W.cum) { W.cum = new Float32Array(m); for (let i = 1; i < m; i++) W.cum[i] = W.cum[i - 1] + Math.hypot(P[i * 2] - P[i * 2 - 2], P[i * 2 + 1] - P[i * 2 - 1]); }
    let lo = 0, hi = m - 1; const d = J[j + 4];
    while (hi - lo > 1) { const q = (lo + hi) >> 1; if (W.cum[q] <= d) lo = q; else hi = q; }
    const l = W.cum[hi] - W.cum[lo] || 1, u = Math.max(0, Math.min(1, (d - W.cum[lo]) / l)), ex = (P[hi * 2] - P[lo * 2]) / l, ez = (P[hi * 2 + 1] - P[lo * 2 + 1]) / l;
    const t = (pos[v + 2] - P[lo * 2 + 1]) * ex - (pos[v] - P[lo * 2]) * ez, E = (k) => W.edge[lo * 2 + k] * (1 - u) + W.edge[hi * 2 + k] * u, a = E(0), b = E(1), w = Math.max(0, Math.min(1, (a - t) / (a - b || 1)));
    const y = (k) => pos[(W.vr[lo] + k) * 3 + 1] * (1 - u) + pos[(W.vr[hi] + k) * 3 + 1] * u;
    return y(0) * (1 - w) + y(1) * w;
  }
  // where one highway's surface goes over into another's, its edge lies at that one's height, now that both are placed
  // (not where they stayed further apart, the one held down on the street: drawn over to it, the road was twisted)
  meetSeams(t, rd, pos, S) {
    const J = rd.seams || [], of = new Map();
    const moved = (L) => { // how far each edge has gone from where its road had it (the worker's own part of that, too)
      if (L.eased?.pos === pos) return L.eased.d;
      const d = new Float32Array(L.vr.length * 2);
      if (rd.rise && L.rise) for (let e = 0; e < d.length; e++) { const v = L.vr[e >> 1] + (e & 1); if (v >= L.v0 && v < L.v1) d[e] = Math.max(-0.75, Math.min(0.75, rd.rise[v] - L.rise[e >> 1])); }
      L.eased = { pos, d };
      return d;
    };
    for (let it = 0; it < 3; it++) for (let j = 0; j + 5 < J.length; j += 6) {
      const y = this.seamLevel(rd, pos, J, j), v = J[j + 2] * 3 + 1;
      if (y == null || Math.abs(y - pos[v]) > 2.4) continue;
      // (how far it goes along is worked out from where its own road had that edge, which stays: from what was drawn, gone
      // over again and again, it always went all the way, and the edge jumped where that began. The edge, not the road's
      // middle: a road that leans has them a hand or two apart, and the edge went down by that, a dent across the lane)
      const L = rd.lines[J[j]], i = J[j + 1], own = L.vr ? pos[v] - moved(L)[i * 2 + J[j + 2] - L.vr[i]] : this.ground(t.x, t.y, L.pts[i * 2] / S, L.pts[i * 2 + 1] / S) + (L.riseY?.[i] || 0) + ROAD_LIFT, k = J[j + 5] * Math.max(0, Math.min(1, (1.7 - Math.abs(y - own)) / 0.9));
      if (k < 0.02) continue;
      let d = Math.max(-0.5, Math.min(0.5, (k > 0.97 ? y : own + (y - own) * k) - 0.012 - pos[v]));
      if (d < -0.01) d = Math.min(0, Math.max(d, this.ground(t.x, t.y, pos[v - 1] / S, pos[v + 1] / S) + 0.05 - pos[v])); // (never down into the grass)
      pos[v] += d;
      if (!L.vr) continue;
      const e = i * 2 + J[j + 2] - L.vr[i]; moved(L)[e] += d;
      let q = of.get(L); if (!q) of.set(L, (q = new Set())); q.add(e);
    }
    // and the edge before that, where the two aren't one surface yet, goes over to it little by little
    for (const [L, on] of of) {
      const D = moved(L), P = L.pts, m = L.vr.length;
      for (const k of [0, 1]) {
        const want = new Float32Array(m);
        for (const dir of [1, -1]) for (let i = dir > 0 ? 0 : m - 1, run = 0; i >= 0 && i < m; i += dir) {
          const p = i - dir; if (p >= 0 && p < m) run = Math.sign(run) * Math.max(0, Math.abs(run) - 0.07 * Math.hypot(P[i * 2] - P[p * 2], P[i * 2 + 1] - P[p * 2 + 1]));
          const has = on.has(i * 2 + k) ? Math.max(-0.9, Math.min(0.9, D[i * 2 + k])) : 0; // (one that goes along only a little yet, too)
          if (Math.abs(has) >= Math.abs(run)) run = has;
          if (Math.abs(run) > Math.abs(want[i])) want[i] = run;
        }
        for (let i = 0; i < m; i++) if (!on.has(i * 2 + k) || Math.abs(want[i]) > Math.abs(D[i * 2 + k])) {
          const v = (L.vr[i] + k) * 3 + 1, d = want[i] - D[i * 2 + k];
          if (Math.abs(d) > 0.004) { pos[v] += d; D[i * 2 + k] = want[i]; }
        }
      }
    }
  }
  // of a tile's road mesh, what lies where a zone's expressway is drawn past the zone's edge (the map's own line of it)
  // or across its open cut: dropped. Returns the pavements' new share of the index
  cutExpress(t, geo, cls, S, walkCount) {
    const F = this.zoneFrame(t, S);
    if (!F) return walkCount;
    const R = F.E.beyond;
    const I = geo.index.array, pos = geo.attributes.position.array, out = [];
    let w = 0;
    // (the banks of the map's own line, from the road down in the cut up to the street, are not drawn there, and nothing
    // stands on them either: a metre of one lay unseen across Aoyama-dori, and cars stuck fast on it. By the point, for surfSteps)
    const m = pos.length / 3, bank = (t.bank = new Uint8Array(m));
    for (let i = 0; i < m; i++) {
      if (Math.floor(cls[i * 4]) !== 0) continue;
      const x = F.x(pos[i * 3]), s = F.s(pos[i * 3 + 2]);
      if (!R.some((q) => x > q[0] - 12 && x < q[2] && s > q[1] && s < q[3])) continue;
      const q = F.E.at(x, s, 9);
      if (q && pos[i * 3 + 1] - F.off > q.y + 2) bank[i] = 1;
    }
    // (at the line's two ends the map's road is cut to the survey's: what reaches past its end is drawn back to it.
    // Dropped whole, every piece that touched the survey's left a gap across the road as long as the piece)
    const kx = F.x(1) - F.x(0), ks = F.s(1) - F.s(0), back = new Map();
    for (let k = 0; k < I.length; k += 3) {
      const a = I[k], b = I[k + 1], c = I[k + 2], way = Math.floor(cls[a * 4]) === 0;
      if (way) {
        const e = [a, b, c].map((v) => F.E.endAt(F.x(pos[v * 3]), F.s(pos[v * 3 + 2])));
        if (e[0] && e[1] && e[2]) {
          if (e.every((q) => q.a <= 0.05)) continue;
          e.forEach((q, i) => { if (q.a < 0) back.set([a, b, c][i], q); });
          if (k < walkCount) w += 3;
          out.push(a, b, c);
          continue;
        }
      }
      let gone = way && Math.abs(F.x(pos[a * 3])) < F.E.half && Math.abs(F.s(pos[a * 3 + 2])) < F.E.half; // (in the square the survey has every piece of it)
      for (const v of [a, b, c]) {
        const px = F.x(pos[v * 3]), ps = F.s(pos[v * 3 + 2]);
        if (R.some((q) => px > q[0] - 12 && px < q[2] && ps > q[1] && ps < q[3]) && (way ? F.E.at(px, ps, 9) : F.E.openPast(px, ps, 0.4))) { gone = true; break; }
      }
      if (gone) continue;
      if (k < walkCount) w += 3;
      out.push(a, b, c);
    }
    // (and up or down with it, as the road slopes there: where it climbs out of the tunnel it lay half a metre low)
    for (const [v, q] of back) { pos[v * 3 + 1] -= q.a * q.d * q.E.slope; pos[v * 3] -= (q.a * q.d * q.E.tx) / kx; pos[v * 3 + 2] -= (q.a * q.d * q.E.tz) / ks; }
    if (out.length === I.length) return walkCount;
    geo.setIndex(out);
    return w;
  }

  // Bridges on the real terrain. The worker raised each bridge (and the roads up to it) to clear what it crosses on
  // flat ground; here, per bridge structure, how much of that it needs: all of it in a flat city, none where the
  // ground already falls away under it (a river quay, a road in a valley) or where it crosses no road at all (a
  // stream, a river: it then spans as before). And over a valley or a river the deck doesn't follow the ground
  // down: it keeps to the ground it set off from, sagging at most SAG per metre along the whole bridge (its ways
  // joined end to end), and at least spans straight between a way's own ends. Sets each raised line's riseY (its
  // height above the draped street per point, for traffic) and each bridge's ex (the valley lift); returns the
  // share of the rise each structure keeps.
  bridgeLift(t, rd, S) {
    const K = new Map(), SAG = 0.015, NEED = 6.4; // one layer's clearance and slab (CLEAR + SLAB in the worker)
    const BL = [], nodeG = new Map(), of = new Map();
    for (const L of rd.lines) {
      if (!L.rise || !L.bridge) continue;
      const m = L.pts.length / 2, g = new Float32Array(m), at = new Float32Array(m);
      for (let i = 0; i < m; i++) {
        g[i] = this.ground(t.x, t.y, L.pts[i * 2] / S, L.pts[i * 2 + 1] / S);
        at[i] = i ? at[i - 1] + Math.hypot(L.pts[i * 2] - L.pts[i * 2 - 2], L.pts[i * 2 + 1] - L.pts[i * 2 - 1]) : 0;
      }
      const T = at[m - 1] || 1, R = new Float32Array(m);
      for (let i = 0; i < m; i++) R[i] = Math.max(g[i], g[0] + ((g[m - 1] - g[0]) * at[i]) / T);
      const B = { L, g, at, R, m, T };
      BL.push(B); of.set(L, B);
    }
    for (let pass = 0; pass < 12; pass++) { // the terrain's upper envelope along the bridges, through their joints
      let moved = false;
      for (const { R, at, m, L } of BL) {
        if (L.ends) for (const [e, i] of [[0, 0], [1, m - 1]]) { const v = nodeG.get(L.ends[e]); if (v != null && v > R[i] + 1e-3) { R[i] = v; moved = true; } }
        for (let i = 1; i < m; i++) R[i] = Math.max(R[i], R[i - 1] - SAG * (at[i] - at[i - 1]));
        for (let i = m - 2; i >= 0; i--) R[i] = Math.max(R[i], R[i + 1] - SAG * (at[i + 1] - at[i]));
        if (L.ends) for (const [e, i] of [[0, 0], [1, m - 1]]) { const v = nodeG.get(L.ends[e]); if (v == null || R[i] > v + 1e-3) { nodeG.set(L.ends[e], R[i]); moved = true; } }
      }
      if (!moved) break;
    }
    // what each structure must clear: the street it crosses, CLEAR above that street's own ground, or above the ramp or
    // viaduct it crosses
    const C = rd.crossings || [];
    const lerp = (A, at, d) => { let i = 1; while (i < at.length - 1 && at[i] < d) i++; const u = Math.max(0, Math.min(1, (d - at[i - 1]) / Math.max(1e-3, at[i] - at[i - 1]))); return A[i - 1] + (A[i] - A[i - 1]) * u; };
    for (let j = 0; j + 2 < C.length; j += 3) {
      const L = rd.lines[C[j]], B = of.get(L);
      if (!B) continue;
      const d = C[j + 1], need = lerp(B.g, B.at, d) + C[j + 2] + NEED - lerp(B.R, B.at, d), r = lerp(L.rise, B.at, d);
      K.set(L.comp, Math.max(K.get(L.comp) || 0, Math.min(1, Math.max(0, need / Math.max(1, r)))));
    }
    // expressways (motorway and trunk viaducts, their ramps) are elevated structures wherever they run: always their
    // full clearance, so every tile a viaduct crosses lifts it the same and it never steps at a tile edge
    const high = new Set(); // (these keep their height over the smoothed ground all along: a lift of its own per piece of road left steps where the pieces meet)
    for (const L of rd.lines) if (L.rise && L.bridge && /^(motorway|trunk)/.test(L.cls)) { K.set(L.comp, 1); high.add(L.comp); }
    for (const L of rd.lines) if (L.rise && L.own) { K.set(L.comp, 1); high.add(L.comp); } // (a railway's height is settled for the whole line: railGrade.js)
    // and so are city railways (the Chicago L, elevated subways and light rail), whichever roads happen to cross them in
    // this tile: one tile kept the L at 9 m, the next at 6.4, and a piece that crossed nothing there lay down on the street
    // under it. The main lines' viaducts too, where a piece runs on over the tile's edge in a town
    for (const L of rd.lines) if (L.rise && L.bridge && L.sub !== 'monorail') {
      if (L.cls === 'transit') K.set(L.comp, 1);
      else if (L.cls === 'rail' && t.data.dense && !K.get(L.comp)) { const P = L.pts, e = P.length - 2, out = (i) => P[i] < 0 || P[i + 1] < 0 || P[i] > S || P[i + 1] > S; if (out(0) || out(e)) K.set(L.comp, 1); }
    }
    for (const L of rd.lines) if (L.rise) { const k = K.get(L.comp) || 0; L.riseY = L.rise.map((r) => r * k); } else if (L.riseY && !/rail|transit|path|track/.test(L.cls)) L.riseY = null; // (nothing left of the last time it was built)
    for (const { L, g, R, m, at, T } of BL) {
      // the lift over low ground comes in with the ramp (an end that lands on a street stays on it)
      const ex = (L.ex = new Float32Array(m)), k = K.get(L.comp) || 0, an = L.anch || [];
      if (L.low != null) { const H = lowRise(g, at, L.riseY, L.low); for (let i = 0; i < m; i++) { ex[i] = Math.max(0, H[i] - L.riseY[i]); L.riseY[i] = H[i]; } }
      if (high.has(L.comp)) continue;
      // a city overpass (it crosses streets, so it already stands its clearance above them) follows the ground: held
      // at the ridge it set off from, a viaduct through a valley town (Shibuya) floats tens of metres up. Only over a
      // short dip (under MAXDIP m) does it still span level.
      // Each tile works this out on its own, so the lift also fades out toward the tile's edges: a bridge running on
      // into the next tile meets it at the height both agree on (ground + clearance), never a step in mid-air.
      const MAXDIP = 3, MAXSPAN = 12;
      for (let i = 0; i < m; i++) {
        const f = Math.min(k > 0 ? Math.min(1, L.riseY[i] / 2) : 1, an[0] ? at[i] / 25 : 1, an[1] ? (T - at[i]) / 25 : 1);
        const px = L.pts[i * 2], pz = L.pts[i * 2 + 1], edge = Math.max(0, Math.min(1, (Math.min(px, S - px, pz, S - pz) - 10) / 60));
        ex[i] = Math.min(R[i] - g[i], k > 0 ? MAXDIP : MAXSPAN) * f * edge; L.riseY[i] += ex[i];
      }
    }
    return K;
  }

  // the landmark bridges over a tile: (x, z) in tile metres → [the deck's height there, how much it counts (1 on the
  // bridge, easing to 0 past its ends)], or null off them; null when no such bridge is near. On the long approach of a
  // high one (climb) the height is only the least the road may have there: a fourth value says so
  landmarkDeck(t, S) {
    const D = LANDMARKS.filter((L) => L.deck).map((L) => {
      const s = Math.sin((L.lat * Math.PI) / 180), a = (L.heading * Math.PI) / 180;
      return { ...L.deck, x: (((L.lon + 180) / 360) * N - t.x) * S, z: ((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * N - t.y) * S, s: Math.sin(a), c: Math.cos(a), g: L.foot ?? this.view.groundHeight(L.lat, L.lon) ?? 0 };
    }).filter((d) => Math.abs(d.x - S / 2) < S * 1.5 && Math.abs(d.z - S / 2) < S * 1.5);
    if (!D.length) return null;
    // for one road line (its points P): the way to look up a point of it. Where the bridge says how `wide` its deck is,
    // only the roads that keep to it all the way: not the expressways that pass under its ends. A footway down the
    // middle goes up on the bridge's raised walkway, if it has one
    return ({ pts: P, cls, sub, layer }) => {
      const on = [];
      for (const d of D) {
        let most = 0, sum = 0, n = 0;
        for (let i = 0; i < P.length; i += 2) {
          const dx = P[i] - d.x, dz = P[i + 1] - d.z;
          if (Math.abs(dx * d.s - dz * d.c) > d.half + (d.climb ? 900 : 80)) continue;
          const off = Math.abs(dx * d.c + dz * d.s);
          most = Math.max(most, off); sum += off; n++;
        }
        if (n && (!d.wide || most < d.wide)) on.push([d, d.walk && sum / n < 3 ? d.walk : null]);
      }
      if (!on.length) return null;
      return (x, z) => {
        for (const [d, walk] of on) {
          const dx = x - d.x, dz = z - d.z, y = dx * d.s - dz * d.c;
          const at = Math.max(-d.half, Math.min(d.half, y)), past = Math.abs(y - at), off = Math.abs(dx * d.c + dz * d.s);
          if (d.climb && past > 0) { // (the roads swing out of its line as they go)
            if (cls !== d.cls || past > 900 || off > 30 + past * 0.5) continue;
            return [d.g + d.h(at) - past * d.climb, 1, 0, true];
          }
          if (off > 30 || past > 80) continue;
          return [d.g + d.h(at) - (d.under ? d.under(sub, layer) : 0), 1 - past / 80, walk ? walk(at) : 0];
        }
        return null;
      };
    };
  }

  // A tile's meshes from its data and the terrain under it. In steps, a few milliseconds a frame (runBuild): done in one
  // go, a dense tile froze the game for 0.7 s, five times over each time you drove across a tile's edge. What stood
  // there before stays until the new one is whole
  // a building under a highway's deck, whose guessed height puts its roof just through the road (it stopped every car, 0.4 m
  // above the lanes): how far (m, < 0) to bring the roof at height y down to clear the deck. One that stands well over the road is a real one with the road through it
  underDecks(t, rd, S) {
    const C = 40, cells = new Map(), key = (x, z) => (Math.floor(x / C) + 64) * 4096 + Math.floor(z / C) + 64;
    for (const L of rd?.lines || []) if (L.vr && L.rise) for (let i = 0; i + 1 < L.rise.length; i++) {
      if (L.rise[i] < 3.6 || L.rise[i + 1] < 3.6) continue;
      const P = L.pts, x = P[i * 2], z = P[i * 2 + 1], ex = P[i * 2 + 2] - x, ez = P[i * 2 + 3] - z, n = Math.ceil(Math.hypot(ex, ez) / 4);
      for (let k = 0; k < n; k++) { const u = k / n, q = [x + ex * u, z + ez * u, L.rise[i] + (L.rise[i + 1] - L.rise[i]) * u], c = key(q[0], q[1]); if (cells.has(c)) cells.get(c).push(q); else cells.set(c, [q]); }
    }
    if (!cells.size) return null;
    return (b, i, y) => {
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, down = 0; const a = b.fpOff[i], e = b.fpOff[i + 1], X = b.fpXZ;
      for (let k = a; k < e; k += 2) { x0 = Math.min(x0, X[k]); x1 = Math.max(x1, X[k]); z0 = Math.min(z0, X[k + 1]); z1 = Math.max(z1, X[k + 1]); }
      for (let cx = Math.floor(x0 / C); cx <= Math.floor(x1 / C); cx++) for (let cz = Math.floor(z0 / C); cz <= Math.floor(z1 / C); cz++) for (const q of cells.get((cx + 64) * 4096 + cz + 64) || []) {
        if (q[0] < x0 || q[0] > x1 || q[1] < z0 || q[1] > z1) continue;
        let on = false; for (let k = a, m = e - 2; k < e; m = k, k += 2) if (X[k + 1] > q[1] !== X[m + 1] > q[1] && q[0] < ((X[m] - X[k]) * (q[1] - X[k + 1])) / (X[m + 1] - X[k + 1]) + X[k]) on = !on;
        if (!on) continue;
        const deck = this.ground(t.x, t.y, q[0] / S, q[1] / S) + q[2]; if (y > deck + 3.5) return 0;
        down = Math.min(down, deck - 1.4 - y);
      }
      return down;
    };
  }
  *buildSteps(t, hz) {
    const g = new THREE.Group();
    let base = null, rise = null, kit = null, roadY = null, tun = null, mouths = null, open = null;
    const { b, rd } = t.data;
    const S = this.tileSize(t.y), close = this.railNear(t), rails = hasRail(t) && close;
    // FROM AFAR A TILE IS BUILT PLAIN. Over a kilometre off nobody sees the asphalt lifted a hand's breadth clear of the grass,
    // the feet of the pavements' banks or the inside of a road tunnel, and those were more than half the work: at the Scramble
    // the city was still being built two minutes after you landed, a quarter of every frame. Such a tile is built once more, whole,
    // as you come near, just as it gets its railway (railNear)
    const plain = !close;
    t.S = S;
    if (b && b.count) {
      // each building stands on the lowest ground under its outline
      base = new Float32Array(b.count); rise = new Float32Array(b.count); // rise: how far the ground climbs across each building's outline (its storeys are counted from the top)
      // on a steep hillside the ground climbs more than a low house is high, and it went under with only its roof lying
      // in the street above: such a house gets as many metres more as leave it a storey over its uphill side
      const lift = new Float32Array(b.count);
      let anyLift = false;
      const under = this.underDecks(t, rd, S);
      for (let i = 0; i < b.count; i++) {
        if ((i & 63) === 63) yield;
        const o = b.sampleOff[i], n = b.samples[o];
        let lo = Infinity, hi = -Infinity;
        for (let j = 0; j < n; j++) { const g = this.ground(t.x, t.y, b.samples[o + 1 + j * 2], b.samples[o + 2 + j * 2]); lo = Math.min(lo, g); hi = Math.max(hi, g); }
        base[i] = lo; rise[i] = Math.min(hi - lo, 12);
        if (b.gone?.has(i)) continue; // (it stood in the road: hallCut.js)
        if (!(b.fpMin[i] > 0)) { const l0 = b.lift ? b.lift[i] : 0; lift[i] = Math.max(0, rise[i] + 3.3 - (b.fpH[i] - l0)); }
        else continue;
        if (under) { const v = under(b, i, lo + b.fpH[i] - (b.lift ? b.lift[i] : 0) + lift[i]); if (v && b.fpH[i] - (b.lift ? b.lift[i] : 0) + lift[i] + v > 2) lift[i] += v; }
        if (lift[i]) anyLift = true;
      }
      if (anyLift || b.lift) { liftBuildings(b, rd, lift); yield; }
      yield;
      const pos = b.pos.slice();
      yield;
      for (let i = 0; i < pos.length / 3; i++) pos[i * 3 + 1] += base[b.bid[i]];
      yield;
      // per wall vertex: the ground under it above the building's base, and the building's rise, so on a slope the
      // facade's ground floor (shopfront, door, shutters) follows the street and the storeys above stay level
      const gnd = new Float32Array((pos.length / 3) * 2), gc = new Map();
      for (let i = 0; i < pos.length / 3; i++) {
        if ((i & 4095) === 4095) yield;
        const bi = b.bid[i];
        gnd[i * 2 + 1] = rise[bi];
        if (!(rise[bi] > 0.05) || b.fac[i * 4] > 19.5) continue;
        const x = b.pos[i * 3], z = b.pos[i * 3 + 2], key = Math.round(x * 10) * 1e6 + Math.round(z * 10);
        let g = gc.get(key);
        if (g === undefined) gc.set(key, (g = this.ground(t.x, t.y, x / S, z / S)));
        gnd[i * 2] = Math.min(Math.max(g - base[bi], 0), rise[bi]);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('normal', packedNormals(b.nrm));
      geo.setAttribute('uv', new THREE.BufferAttribute(b.uv, 2));
      geo.setAttribute('color', new THREE.BufferAttribute(b.col, 3));
      geo.setAttribute('aFac', new THREE.BufferAttribute(b.fac, 4));
      geo.setAttribute('aGnd', new THREE.BufferAttribute(gnd, 2));
      geo.setIndex(new THREE.BufferAttribute(b.idx, 1));
      // (with a railway in the tile its indices are kept until the station halls are cut out of them: hallCut.js)
      const cells = yield* cellSteps(geo, this.wallMat, plain ? 1 : 5); // (in squares only near you: a far one is drawn as a whole)
      for (const m of cells) { m.castShadow = m.receiveShadow = true; g.add(m); }
      if (!rails && cells.length) {
        const all = joinCells(cells); g.add(all);
        // (and only what stands taller than a house, for a tile so far off that a house is five pixels behind the city:
        // a fifth of all that was drawn at the Scramble at high quality lay out there. Not where the ground climbs: the
        // houses on a hillside show over the city, however far off)
        let lo = Infinity, hi = -Infinity;
        for (const y of base) { if (y < lo) lo = y; if (y > hi) hi = y; }
        if (!lean() && hi - lo < 45) {
          yield;
          const top = new Float32Array(b.count).fill(-Infinity), low = new Float32Array(b.count).fill(Infinity), I = [];
          for (let i = 0; i < b.bid.length; i++) { const y = pos[i * 3 + 1], k = b.bid[i]; if (y > top[k]) top[k] = y; if (y < low[k]) low[k] = y; }
          yield;
          for (let i = 0; i < b.idx.length; i += 3) { if (i % 98304 === 98301) yield; const k = b.bid[b.idx[i]]; if (top[k] - low[k] > HOUSE) I.push(b.idx[i], b.idx[i + 1], b.idx[i + 2]); }
          yield;
          if (I.length < b.idx.length * 0.8) {
            const tg = new THREE.BufferGeometry(); for (const k in geo.attributes) tg.setAttribute(k, geo.attributes[k]);
            tg.setIndex(new THREE.BufferAttribute(Uint32Array.from(I), 1)); tg.index.onUpload(freeArray); tg.boundingSphere = all.geometry.boundingSphere;
            const m = new THREE.Mesh(tg, this.wallMat); m.receiveShadow = true; m.visible = false;
            m.userData.whole = m.userData.tall = true; m.userData.cellOf = cells[0]; all.userData.short = m;
            g.add(m);
          }
        }
      }
    }
    if (rd && rd.idx.length) {
      const n = rd.pos.length / 3;
      const pos = rd.pos.slice();
      yield;
      const K = this.bridgeLift(t, rd, S);
      yield;
      const RC = rd.riseC;
      // a raised deck rides on the ground smoothed over ~70 m, not on every bump of the height tiles: a viaduct is a
      // smooth line (the same smoothing everywhere, so the deck, its slab and parapets, and the next tile all agree)
      const sm = new Map(), SM = 35 / S;
      const smooth = (u, v) => {
        const kk = Math.round(u * S) * 1e6 + Math.round(v * S);
        let h = sm.get(kk);
        if (h === undefined) {
          h = 0;
          for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) h += this.ground(t.x, t.y, u + a * SM, v + b * SM);
          sm.set(kk, (h /= 9));
        }
        return h;
      };
      for (let i = 0; i < n; i++) {
        if ((i & 2047) === 2047) yield;
        const r = rd.rise && rd.rise[i] ? rd.rise[i] * (K.get(RC[i]) || 0) : 0;
        const u = rd.geo[i * 2], v = rd.geo[i * 2 + 1];
        let g = this.ground(t.x, t.y, u, v);
        if (r > 0.05) g += (smooth(u, v) - g) * Math.min(1, r / 3); // (ramps meet the street on its real ground)
        pos[i * 3 + 1] = g + ROAD_LIFT - (rd.drop ? rd.drop[i] : 0) + r;
      }
      if (!plain) yield* this.clearGround(t, rd, pos, S, K);
      // the same smoothing in each raised line's rise (its height above the raw ground, which traffic, the player's
      // car hint and the columns read), so cars drive on the drawn deck instead of floating over or sinking into it
      const deckAt = this.landmarkDeck(t, S);
      const lift = []; // the ordinary roads between a high bridge and the ground: [first vertex, end, lookup]
      for (let li = 0; li < rd.lines.length; li++) {
        const L = rd.lines[li], at = deckAt?.(L), lineAt = L.ex && at;
        L.set = null; // (its points on a landmark's own deck)
        if (at && !L.ex) {
          let any = false;
          for (let i = 0; i < L.pts.length / 2; i++) {
            const x = L.pts[i * 2], z = L.pts[i * 2 + 1], D = at(x, z);
            if (!D?.[3]) continue;
            const g = this.ground(t.x, t.y, x / S, z / S), up = D[0] - g;
            if (up <= (L.riseY?.[i] || 0)) continue;
            (L.riseY ||= new Float32Array(L.pts.length / 2))[i] = up; (L.set ||= new Uint8Array(L.pts.length / 2))[i] = 1; any = true;
          }
          if (any) lift.push([L.v0, rd.lines[li + 1]?.v0 ?? n, at]);
          if (any) continue;
        }
        if (!L.riseY) continue;
        for (let i = 0; i < L.riseY.length; i++) {
          // (on a landmark's bridge the road lies on that bridge's own deck, whatever it stood at before)
          const D = lineAt?.(L.pts[i * 2], L.pts[i * 2 + 1]);
          if (D) {
            const u = L.pts[i * 2] / S, v = L.pts[i * 2 + 1] / S, g = this.ground(t.x, t.y, u, v), r = L.rise[i] * (K.get(L.comp) || 0);
            const y = g + r + L.ex[i] + (r > 0.05 ? (smooth(u, v) - g) * Math.min(1, r / 3) : 0), d = D[3] ? Math.max(0, D[0] - y) : (D[0] - y) * D[1];
            L.ex[i] += d; L.riseY[i] = y + d - g; (L.set ||= new Uint8Array(L.riseY.length))[i] = 1;
            continue;
          }
          const r = L.riseY[i];
          if (!(r > 0.05)) continue;
          const u = L.pts[i * 2] / S, v = L.pts[i * 2 + 1] / S;
          L.riseY[i] = r + (smooth(u, v) - this.ground(t.x, t.y, u, v)) * Math.min(1, r / 3);
        }
      }
      const D = rd.deck;
      if (D) for (let j = 0; j + 2 < D.length; j += 3) { const ex = rd.lines[D[j + 1]].ex; if (ex) pos[D[j] * 3 + 1] += ex[D[j + 2]]; }
      // (everything of such a road but the feet of its banks, which stay on the ground)
      for (const [a, b, at] of lift) for (let i = a; i < b; i++) {
        const drop = rd.drop ? rd.drop[i] : 0, H = Math.abs(drop - ROAD_LIFT - 0.3) > 0.01 ? at(pos[i * 3], pos[i * 3 + 2]) : null;
        if (H?.[3]) pos[i * 3 + 1] = Math.max(pos[i * 3 + 1], H[0] + ROAD_LIFT - drop);
      }
      yield;
      this.straighten(t, rd, pos, S);
      yield* this.evenGrade(t, rd, pos, S);
      yield* this.joinRoads(t, rd, pos, S);
      yield;
      // (laid anew, as when finer ground has come in, nothing has gone along yet: by what the last time had come to, an
      // edge that should have stayed went down a hand's breadth or two, a dent across the road)
      for (const L of rd.lines) L.eased = null;
      this.meetSeams(t, rd, pos, S);
      yield;
      if (tileInZone(t.x, t.y)) this.meetZone(t, rd, pos, S);
      yield;
      // the highways: one even line, whatever the ground does under them (evenDeck.js)
      {
        const F = this.zoneFrame(t, S);
        rd.S = S;
        yield* evenDecks(rd, pos, (x, z) => this.ground(t.x, t.y, x / S, z / S), (L, i) => L.set?.[i] || L.sv?.[i] || (F && L.cls === 'motorway' && F.E.held(F.x(L.pts[i * 2]), F.s(L.pts[i * 2 + 1]))) || this.cuts.sets(t, S, L, i), ROAD_LIFT);
      }
      yield;
      this.stitch(t, rd, pos, S);
      yield;
      this.meetSeams(t, rd, pos, S);
      yield;
      this.cuts.follow(t, rd, pos, S, [], true);
      yield;
      const inCut = yield* this.cuts.lay(t, rd, pos, S);
      rd.placed = true;
      yield;
      if (!plain) yield* this.setAprons(t, rd, pos, S);
      inCut?.();
      yield;
      this.clearDecks(rd);
      yield;
      t.fill = yield* fillRamps(rd, pos, (x, z) => this.ground(t.x, t.y, x / S, z / S));
      // footbridges (not raised): span straight between their ends unless the ground rises above that
      for (const L of rd.lines) {
        if (!L.bridge || L.rise) continue;
        const cnt = L.pts.length, v0 = L.v0; // 2 vertices per point
        const a = pos[v0 * 3 + 1], z = pos[(v0 + cnt - 1) * 3 + 1];
        for (let i = 0; i < cnt; i++) { const k = Math.floor(i / 2) / Math.max(1, cnt / 2 - 1); pos[(v0 + i) * 3 + 1] = Math.max(pos[(v0 + i) * 3 + 1], a + (z - a) * k); }
        // (over a railway's cutting it lies at the street's own height: its deck and railings are overCuts.js's)
        if (L.cls === 'path' && overCut(rd.lines, L)) for (let i = 0; i < cnt; i++) { const p = (v0 + i) * 3; pos[p + 1] = this.ground(t.x, t.y, pos[p] / S, pos[p + 2] / S) + ROAD_LIFT; }
        const lineAt = deckAt?.(L);
        if (lineAt) for (let i = 0; i < cnt; i++) { const p = (v0 + i) * 3, D = lineAt(pos[p], pos[p + 2]); if (D) pos[p + 1] += (D[0] + D[2] + 0.15 - pos[p + 1]) * D[1]; } // (a footway along a landmark's bridge)
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(rd.uv, 2));
      geo.setAttribute('aRd', new THREE.BufferAttribute(rd.rd, 4));
      geo.setAttribute('aJn', new THREE.BufferAttribute(rd.jn, 2));
      geo.setAttribute('aMg', new THREE.BufferAttribute(rd.mg || new Float32Array(n * 2), 2));
      geo.setAttribute('aKind', new THREE.BufferAttribute(rd.kind, 1));
      geo.setIndex(new THREE.BufferAttribute(rd.idx, 1));
      let walkCount = rd.walkCount;
      if (tileInZone(t.x, t.y)) {
        // in a PLATEAU zone the surveyed road surfaces are drawn instead; railways stay (cls 11 rail, 12 transit)
        const cls = rd.rd;
        geo.addGroup(0, rd.walkCount, 1); geo.addGroup(rd.walkCount, rd.idx.length - rd.walkCount, 0);
        const rail = (i) => { const c = Math.floor(cls[i * 4]); return c === 11 || c === 12; };
        if (yield* cutZone(geo, { x: t.x, y: t.y }, S, (la, lo) => this.plateau.surveyed(la, lo), rail)) walkCount = geo.groups[0].count;
        geo.clearGroups();
        yield;
        walkCount = this.cutExpress(t, geo, cls, S, walkCount);
      }
      yield;
      walkCount = trimEdges(geo, S, walkCount);
      yield;
      open = null;
      let down = null;
      try { down = this.roadTunnels.lay(t, rd, pos, S); } catch (e) { console.warn('tunnels', e); }
      yield;
      const openings = [...(t.openings || []), ...(down?.openings || [])];
      if (openings.length) { // (a stair goes down through the deck of its viaduct: deckOpening.js)
        const C = cutDeck(geo.attributes, geo.index.array, openings, walkCount);
        yield;
        if (C) { const ends = geo.attributes.position.cut; for (const [k, a] of Object.entries(C.attrs)) geo.setAttribute(k, new THREE.BufferAttribute(a, geo.attributes[k].itemSize, geo.attributes[k].normalized)); geo.attributes.position.cut = ends; geo.setIndex(new THREE.BufferAttribute(C.index, 1)); walkCount = C.from; }
        yield;
        const F = cutDeck({ position: { array: pos, itemSize: 3 }, aKind: { array: rd.kind, itemSize: 1 } }, rd.idx, openings); // (and for the feet: surfSteps)
        if (F) open = [F.attrs.position, F.index, null, Uint8Array.from(F.attrs.aKind)];
      }
      yield;
      // lit as flat ground: normals from the draped terrain would make the toon ramp step in triangles across the road
      const nv = geo.attributes.position.count, nrm = new Int8Array(nv * 4);
      for (let i = 0; i < nv; i++) nrm[i * 4 + 1] = 127;
      geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 4, true));
      // sidewalks first (drawn under the roads where they cross a junction), then the carriageways
      geo.addGroup(0, walkCount, 1);
      geo.addGroup(walkCount, geo.index.count - walkCount, 0);
      yield;
      if (lean()) for (const k of ['aRd', 'aJn', 'aMg']) { geo.setAttribute(k, halved(geo.attributes[k])); yield; } // (the last anybody but the chip asks of them)
      const cells = yield* cellSteps(geo, [this.roadMat, this.walkMat], plain ? 1 : 5);
      for (const m of cells) { m.receiveShadow = true; m.renderOrder = 1; g.add(m); }
      yield;
      if (cells.length) g.add(joinCells(cells)); // (lets go of their index: the tile's data has the whole of it)
      yield;
      const F = this.zoneFrame(t, S), indoors = F ? (x, z) => onKeio(F.x(x), F.s(z), 14) : null; // (the street through under Keio's station: no bridge's railings there)
      for (const build of [railBridges, levelCrossings, streetBridges]) { const A = yield* build(rd.lines, (u, v) => this.ground(t.x, t.y, u, v), S, t, t.bridgeGuards = [], indoors); if (A) { const m = new THREE.Mesh(A, this.landmarks.plain); m.castShadow = m.receiveShadow = true; m.name = 'rail-bridges'; gpuOnly(A); g.add(m); } yield; }
      for (const ring of t.data.gates || []) {
        const A = tollGate(ring, rd.lines, (u, v) => this.ground(t.x, t.y, u, v), S);
        for (const k of ['base', 'glow']) if (A?.[k]) { const m = new THREE.Mesh(A[k], k === 'glow' ? this.landmarks.glow : this.landmarks.plain); m.castShadow = m.receiveShadow = true; m.name = 'toll-gate'; gpuOnly(A[k]); g.add(m); }
      }
      { // what stands along its highways
        const out = tileInZone(t.x, t.y) || this.cuts.of(t, S) ? (x, z) => { const la = latOfRow(t.y + z / S), lo = lonOfCol(t.x + x / S); return this.plateau.surveyed(la, lo) || this.plateau.openCut(la, lo) || this.cuts.bare(la, lo) || this.cuts.holds(t, S, x, z); } : null; // (a cut has its own: roadCut.js)
        const A = yield* highwayKit(rd, S, (u, v) => this.ground(t.x, t.y, u, v), t.data.region || {}, t.data.dense, out);
        for (const k of ['base', 'glow']) if (A[k]) { const m = new THREE.Mesh(A[k], k === 'glow' ? this.landmarks.glow : this.landmarks.plain); m.castShadow = k === 'base'; m.receiveShadow = true; m.name = 'highway-kit'; gpuOnly(A[k]); g.add(m); yield; }
        if (A.signs) {
          const m = new THREE.Mesh(A.signs.geo, propMaterial(this.U, this.ramp, { map: A.signs.map, emissiveMap: A.signs.map, emissive: 0xffffff, emissiveIntensity: 0 }, 'osm-sign'));
          m.userData.sign = true; m.name = 'highway-signs'; gpuOnly(A.signs.geo); this.signMats.add(m.material); g.add(m);
        }
        mouths = A.solid;
      }
      if (!plain) try { tun = yield* this.roadTunnels.build(t, down, rd, S, g, base); } catch (e) { console.warn('tunnels', e); }
      roadY = pos;
      yield;
      // the kerb kit: built cell by cell as you come near (see update)
      kit = rd.kit ? { cells: kitCells(rd.kit, pos, S), drop: tileInZone(t.x, t.y) || this.cuts.of(t, S) ? (x, z) => { const la = latOfRow(t.y + z / S), lo = lonOfCol(t.x + x / S); return this.plateau.surveyed(la, lo) || this.plateau.openCut(la, lo) || this.cuts.kerbed(la, lo); } : null } : null;
    }
    yield;
    // (what stood here goes once the new one is all on the GPU: uploads.js)
    // (and its railway only once the new one is laid, some seconds later: tracks, platforms and trains were gone meanwhile)
    const rail = !lean() && rails && t.mesh ? t.rail : null;
    if (t.mesh) { this.facade?.drop(t); (this.leaving ||= []).push({ g: t.mesh, n: 0, origin: this.view.origin, t, rail, by: g }); }
    if (base) { t.base = base; t.rise = rise; }
    if (roadY) { t.roadY = roadY; t.kit = kit; t.mouths = mouths; t.tun = tun; t.open = open; }
    t.rail = rail;
    t.cutWait = rails; t.railLater = !rails && hasRail(t); t.plain = plain;
    t.cutWith = t.halls = null;
    if (t.data?.rd?.placed) this.agree(t);
    if (rails) { try { this.rail.build(t, g); } catch (e) { console.warn('rail', e); } }
    t.props = null; // built when you come near (buildProps)
    g.traverse((o) => { if (o.isMesh) for (const a of Object.values(o.geometry.attributes)) if (a.isBufferAttribute && !Object.hasOwn(a, 'onUploadCallback')) a.onUpload(noted); }); // (for slim)
    t.mesh = g;
    t.hz = this.building?.t === t && this.building.stale ? -1 : hz; // (the ground changed under it meanwhile: once more: plateau.js)
    t.state = 'built';
    this.group.add(g);
    if (roadY && t.data?.rd?.placed) this.meetEdge(t);
    this.place(t);
  }
  // how much of ms is still to be had this frame (never nothing: every job gets on a little)
  // Is a surveyed square still on its way that will change the ground under this tile? (on a phone the tiles next to yours wait
  // for it, a while: built before it came, every one of them was built again)
  survey(t) {
    if (this.view.loading || performance.now() - (this.since || performance.now()) > 60000) return false;
    return !!this.plateau?.overlaps({ s: latOfRow(t.y + 1), n: latOfRow(t.y), w: lonOfCol(t.x), e: lonOfCol(t.x + 1) }, true);
  }
  // A tile that stands but whose streets do not meet the next one's by its edge (stitch) is built once more. On a phone that
  // waits until every tile round you stands, and the surveyed square with them, which has them all built again: done
  // at once, your own tile was built over and over while its neighbours waited for their first
  mendEdges(want, near) {
    if (!lean()) { this.mendAll(this.view.loading ? near : want); return; }
    const now = performance.now(), T = [...want].map((k) => this.tiles.get(k)).filter(Boolean);
    const late = T.some((t) => !t.mesh && t.state !== 'empty' && t.state !== 'error') || T.some((t) => this.survey(t));
    for (const t of T) {
      if (t.hz < 0 || !t.mesh) t.mend = 0; // (it is built again anyway)
      else if (t.mend && (!late || now - t.mend > 120000)) { t.mend = 0; t.hz = -1; }
    }
  }
  // A RAILWAY ONLY WHERE YOU COULD SEE IT. Its tracks are drawn to 1.1 km, but every tile to five kilometres off had its own
  // built, stations, passages and all: minutes of work in what the frames had to spare, and until its turn came each tile
  // kept two hundred megabytes for it. Those further off stand without, and are built with it as you come near: from
  // further away the faster you go, and further still from a train, which wants its line laid ahead of it
  railNear(t) {
    return lean() || (t.edge ?? 0) < railReach(this.pace?.v || 0, this.view.info?.agl || 0, !!this.view.ride?.active);
  }
  // how fast you go over the ground (m/s), on foot, at the wheel, in a train or in the air (fx, fy: where you are, in tiles)
  goes(fx, fy, S) {
    const now = performance.now(), P = (this.pace ||= { x: fx, y: fy, at: now, v: 0 }), dt = (now - P.at) / 1000;
    if (dt < 0.5) return;
    const v = Math.hypot(fx - P.x, fy - P.y) * S / dt;
    if (this.view.loading) P.v = 0; // (on the way down behind the loading picture you are not travelling: tiles a kilometre and more off were built twice for it)
    else if (v < 400) P.v = Math.max(v, P.v * 0.8); // (set down somewhere else is not going fast; and a stop at the lights is not the end of it)
    P.x = fx; P.y = fy; P.at = now;
  }

  // ONCE FOR ALL ITS NEIGHBOURS. Every tile that came in had those beside it built again at once, to meet its bridges and to
  // open their buildings for its railway: behind the loading picture the one you land in was built seven times over, two
  // seconds each. So a tile asked for that waits until all of those round it stand, and is built again once
  again(t) { t.mend ||= performance.now(); }
  mendAll(ring) {
    const now = performance.now();
    for (const key of ring) {
      const t = this.tiles.get(key);
      if (!t?.mend) continue;
      if (t.plain) { t.mend = 0; continue; } // (seen from over a kilometre off, no join in its streets shows: it is built once more anyway as you come near)
      if (t.hz < 0 || !t.mesh) { t.mend = 0; continue; } // (it is built again anyway)
      if (t.cutWait && this.rail.job?.t === t) continue; // (its own railway is just being built)
      if (this.rail.trains.rider?.legs.some((L) => L.t === t)) continue; // (a tile built afresh takes its trains along: not from under you)
      let late = false;
      for (let dx = -1; dx <= 1 && !late; dx++) for (let dy = -1; dy <= 1; dy++) {
        const k = `${(((t.x + dx) % N) + N) % N}/${t.y + dy}`, n = (dx || dy) && ring.has(k) && this.tiles.get(k);
        if (n && ((!n.mesh && n.state !== 'empty' && n.state !== 'error') || this.survey(n))) { late = true; break; }
      }
      if (!late || now - t.mend > (this.view.loading ? 12000 : 60000)) { t.mend = 0; t.hz = -1; }
    }
  }
  // what is being built is across the city, and you are on foot or going slowly: it can take its time, half as much of a frame
  unhurried() { const B = this.building; return !!B && !lean() && (this.pace?.v || 0) < 15 && !this.railNear(B.t); }
  share(ms) { return Math.max(1.5, Math.min(ms, (this.till || 0) - performance.now())); }
  // the meshes that have been replaced, until what replaces them can be drawn
  seeOff() {
    const L = this.leaving, S = this.view.app?.sending;
    for (let i = L.length - 1; i >= 0; i--) {
      const q = L[i];
      if (++q.n < 4 || (S?.left > 0 && q.n < 240 && q.origin === this.view.origin)) continue;
      if (q.rail) {
        if (q.t.cutWait && q.t.mesh === q.by && q.t.rail === q.rail && q.n < 3600 && q.origin === this.view.origin) {
          if (!q.bare) { q.bare = true; for (const m of q.g.children) if (!m.userData.rail) m.visible = false; }
          continue;
        }
        if (q.t.rail === q.rail) q.t.rail = null; // (no new one came of it)
      }
      this.group.remove(q.g); this.dispose(q.g); L.splice(i, 1);
    }
  }
  // carry on with the tile being built, for ms milliseconds
  runBuild(ms) {
    const B = this.building;
    if (!B) return;
    if (this.tiles.get(B.t.key) !== B.t || B.t.data !== B.data || !B.data) { this.building = null; return; } // (dropped, or fetched afresh)
    const end = performance.now() + ms;
    do { if (B.run.next().done) { this.building = null; return; } } while (performance.now() < end);
  }
}
