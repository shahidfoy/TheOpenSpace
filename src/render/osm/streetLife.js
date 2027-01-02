import * as THREE from 'three';
import { onlyShown } from '../liveMatrices.js';
import { vehicleModel, VEHICLE_SPECS } from '../drive/vehicleModels.js';
import { PeopleRenderer, randomLook, quietLook, umbrella, carry } from './streetPeople.js';
import { Crossing } from './crossing.js';
import { insidePoly, nearestEdge } from './streetParkour.js';
import { stretchTables } from './stretchTables.js';
import { NearCrowd } from '../chars/npcVrm.js';
import { momentOf, seated } from '../chars/pedActs.js';
import { Ragdolls } from '../chars/ragdoll.js';
import { ranInto } from './carBodies.js';
import { haptic } from '../../telegram.js';
import { ROAD_LIFT } from './osmLayer.js';
import { TrafficSignals } from './trafficSignals.js';
import { Pavements } from './pavements.js';
import { Passers } from './shinagawaStation.js';
import { StationPeople } from './stationPeople.js';
import { TrafficFlow } from './trafficFlow.js';
import { changeLane, goRound, makeWay } from './laneChange.js';
import { audio } from '../../audio/audio.js';
import { carGlowNight, updateCarGlow } from '../drive/carGlow.js';

// STREET LIFE: traffic on the real roads and people on the real pavements around you.
//
// Everyone moves along OpenStreetMap centrelines (the same ones the roads are drawn from): cars keep to their
// lane on the correct side for the country, follow one-way streets, turn at real junctions, queue behind each
// other and stop for you; people walk the sidewalks and footpaths, stand about, jump out of the way of a car
// coming at them and get knocked down if you don't brake (they fall as bodies do: chars/ragdoll.js). Only the ones
// near you exist: as you move, those left behind are recycled ahead.
//
// A junction is where two roads share a vertex; a spatial hash of the road vertices around you finds them.

// left-hand traffic, roughly by country (boxes): Japan, UK & Ireland, Australia, New Zealand, South Asia,
// Thailand, Malaysia / Singapore / Indonesia, Hong Kong, southern Africa
const LHT = [
  [24, 46, 122, 146], [49.8, 61, -11, 1.8], [-44, -10, 112, 154], [-48, -34, 166, 179], [5.5, 36.5, 60.5, 92.7],
  [5.5, 20.5, 97.3, 105.7], [-11, 7.5, 95, 141], [22.15, 22.57, 113.83, 114.45], [-35, -22, 16, 33],
];
export const leftHandTraffic = (lat, lon) => LHT.some(([a, b, c, d]) => lat > a && lat < b && lon > c && lon < d);

const CAR_SPEED = { motorway: 27, trunk: 20, primary: 14, secondary: 13, tertiary: 11, minor: 8.5, service: 5, raceway: 12, busway: 9 };
// the roads traffic uses: the through roads. Residential lanes, alleys and service roads (cls minor / service) are
// left to people (and to you): a bus squeezing down a back street looked wrong.
const CAR_ROADS = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'busway']);
export const roadId = (r) => `${r.tk}:${r.ri}`; // (the same road after its tile was re-placed)
const RACE_GAP = 110; // m between cars on a race's course
const drivable = (r) => CAR_ROADS.has(r.cls) && !(r.bridge && r.hw <= 5 && r.cls !== 'motorway' && r.cls !== 'trunk'); // (an expressway's deck is two lanes, its slip roads one)
// how traffic drives (the intelligent driver model): comfortable acceleration and braking (m/s²), the time gap it
// keeps to the car ahead (s), the gap it leaves standing (m), and how hard it takes a bend (lateral m/s²)
const IDM = { a: 1.7, aHeavy: 0.95, b: 2.4, T: 1.35, s0: 2.6 };
const LAT_G = 2.6;
const STEER = [1, 0.4, 0], NO_STEER = [1];
const BENDS = [5, 10, 15, 21, 28, 37, 48, 62]; // m ahead: between these it is asked how sharp the way bends
const CELL = 4; // junction hash cell (m)
const _m = new THREE.Matrix4(), _b = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
const _o = {}, _w = {}, SKIRT_R = [0.4, 0.8, 1.2, 1.6, 2, -0.4, -0.8, -1.2, -1.6, -2], SKIRT_L = SKIRT_R.map((a) => -a);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[(Math.random() * a.length) | 0];

// ---------------------------------------------------------------- a body moving along road polylines
// at vertex v heading to v + dir, t metres past v
function segLen(P, v, dir) { const w = v + dir; return Math.hypot(P[w * 2] - P[v * 2], P[w * 2 + 1] - P[v * 2 + 1]); }

const PAINT = [0xffffff, 0xffffff, 0xd8dade, 0x9aa0a8, 0x3a3d42, 0x24262b, 0x8c1c22, 0x1f3e7a, 0x2f4f3f, 0xc9b99a];

// are two heights the same level of the street? (up on a viaduct or down in a tunnel you pass over and under people
// and cars, not into them)
const LEVEL = 2.6;
const CARS = 1.7; // (between cars: a low deck is 2.4 m over the street, and traffic on it stood waiting for the cars below)
const level = (a, b, tol = LEVEL) => a == null || b == null || Math.abs(a - b) < tol;

export class StreetLife {
  constructor(view) {
    this.view = view;
    this.osm = view.osm;
    this.group = onlyShown(new THREE.Group());
    this.group.visible = false;
    view.scene.add(this.group);
    this.cars = [];
    this.peds = [];
    this.on = false;
    this.idx = null; // { map, ver, x, z, car: [], ped: [] }
    this.idxT = 0;
    this.lht = false;
    const low = (navigator.hardwareConcurrency || 4) <= 4;
    this.maxCars = low ? 22 : 52; // (a Tokyo avenue is never empty: a steady stream in every lane)
    this.maxPeds = low ? 60 : 130;
    this.lodFar = 45;
    this.setQuality(view.app?.quality, view.app?.set || {});
    this.people = new PeopleRenderer(this.osm.U, this.osm.props.ramp, this.group, 260); // (130 walkers, up to 1.7x in the shopping lanes, and the café sitters)
    this.people.near = new NearCrowd(view, this.group); // the nearest few, drawn with the game's own VRM characters
    this.dolls = new Ragdolls(view);
    this.cafes = [];
    this.lightMat = { head: new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.6, 3.8) }), tail: new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.25, 0.2) }) };
    this.lightGeo = new THREE.BoxGeometry(0.32, 0.12, 0.05);
    this.signals = new TrafficSignals(this.group); // junction phases, lit lamps, stop lines
    this.crossing = new Crossing(this); // the Scramble's own crowd
    this.signals.walkers = this.crossing.out;
    this.signals.cars = this.cars;
    this.initFlow();
  }

  initFlow() { this.flow = new TrafficFlow(this, level); } // who goes first, and who waits

  // ---------------- the junction index: road vertices around (x, z), hashed
  // the tiles whose streets reach the index round (x, z), as they stand: a block built two kilometres off changes nothing here
  roadsBy(x, z, R = 560) {
    let s = '';
    for (const t of this.osm.tiles.values()) {
      if (!t.mesh || !t.roads) continue;
      const c = t.mesh.position, S = t.S || 2500;
      if (x < c.x - S - R || x > c.x + 2 * S + R || z < c.z - 2 * S - R || z > c.z + S + R) continue;
      s += `${t.mesh.id}:${t.roads.length}:${t.hz} `;
    }
    return s;
  }
  // (at once: there is none yet, or everything has moved. Otherwise a stretch of it a frame, the old one in use meanwhile)
  buildIndex(x, z) { this.indexing = null; for (const _ of this.indexSteps(x, z)); }
  keepIndexing(ms = 1) {
    const J = this.indexing; if (!J) return;
    if (J.org !== this.view.origin) { this.indexing = null; return; }
    const end = performance.now() + ms;
    do { if (J.run.next().done) { this.indexing = null; return; } } while (performance.now() < end);
  }
  *indexSteps(x, z) {
    const of = this.roadsBy(x, z), ver = this.osm.roadVer, org = this.view.origin;
    let n = 0;
    const R = 560, map = new Map(), car = [], ped = [];
    const lanes = new Pavements(); // (where people may walk, and where the lanes are)
    const drives = new Map(); // the stretches cars drive on, by 32 m squares (and the next ones: sides())
    const add = (r, kind) => {
      const P = r.pts, n = P.length / 2;
      if (kind & 1) for (let i = 0; i < n - 1; i++) {
        const ax = P[i * 2], az = P[i * 2 + 1], bx = P[i * 2 + 2], bz = P[i * 2 + 3], e = { r, i };
        if (Math.min(Math.abs(ax - x), Math.abs(bx - x)) > R + 100 || Math.min(Math.abs(az - z), Math.abs(bz - z)) > R + 100) continue;
        for (let a = Math.floor((Math.min(ax, bx) - 13) / 32); a <= Math.floor((Math.max(ax, bx) + 13) / 32); a++) for (let b = Math.floor((Math.min(az, bz) - 13) / 32); b <= Math.floor((Math.max(az, bz) + 13) / 32); b++) {
          const k = `${a},${b}`, l = drives.get(k); if (l) l.push(e); else drives.set(k, [e]);
        }
      }
      for (let v = 0; v < n; v++) {
        const px = P[v * 2], pz = P[v * 2 + 1];
        if (Math.abs(px - x) > R || Math.abs(pz - z) > R) continue;
        const k = `${Math.floor(px / CELL)},${Math.floor(pz / CELL)}`;
        let a = map.get(k); if (!a) map.set(k, (a = []));
        const e = { r, v, x: px, z: pz };
        a.push(e);
        if (kind & 1) car.push(e);
        if (kind & 2) ped.push(e);
      }
    };
    for (const t of this.osm.tiles.values()) {
      if (!t.mesh || !t.roads) continue;
      const c = t.mesh.position, S = t.S || 2500;
      if (x < c.x - S - R || x > c.x + 2 * S + R || z < c.z - 2 * S - R || z > c.z + S + R) continue; // loose: tiles are rotated slightly
      for (const r of t.roads) {
        if (++n % 24 === 0) yield;
        lanes.add(r, x, z, R + 100);
        if (r.bridge) { const k = (CAR_ROADS.has(r.cls) && drivable(r) ? 1 : 0) | (Pavements.walks(r) ? 2 : 0); if (k || CAR_ROADS.has(r.cls)) add(r, k); continue; } // (on a deck people keep to its pavements, where it has any)
        const drive = drivable(r) ? 1 : 0;
        const walk = r.cls !== 'motorway' && r.cls !== 'trunk' ? 2 : 0;
        if (drive | walk) add(r, drive | walk);
      }
      for (const r of t.paths || []) { if (++n % 24 === 0) yield; add(r, 2); }
    }
    this.drives = drives; this.pavements = lanes;
    this.idx = { map, of, ver, org, x, z, car, ped };
    this.walls = new Map();
    yield;
    yield* this.findCafes(x, z);
  }

  *findCafes(x, z) {
    const old = new Map(this.cafes.map((c) => [c.key, c]));
    const list = [], v = new THREE.Vector3(), n = new THREE.Vector3();
    for (const t of this.osm.tiles.values()) {
      const signs = t.mesh && t.data.b?.signs;
      if (!signs) continue;
      const g = t.mesh; g.updateWorldMatrix(true, false);
      for (let i = 0; i < signs.length; i++) {
        const sg = signs[i];
        if (i % 200 === 199) yield;
        if (!sg.awning || sg.table === false) continue; // (no room between the wall and the road)
        v.set(sg.x + sg.nx * 1.75, 0, sg.z + sg.nz * 1.75).applyMatrix4(g.matrixWorld);
        const d = Math.hypot(v.x - x, v.z - z);
        if (d > 220) continue;
        n.set(sg.nx, 0, sg.nz).transformDirection(g.matrixWorld);
        const key = t.key + ':' + i;
        const prev = old.get(key);
        list.push({
          key, d, x: v.x, z: v.z, y: this.view.standAtXZ(v.x, v.z),
          yaw: Math.atan2(n.x, -n.z) + Math.PI / 2, // chairs either side, along the shopfront
          diners: prev ? prev.diners : [0, 1].map(() => (Math.random() < 0.55 ? { look: randomLook(this.wardrobe), phase: rand(0, 6.3) } : null)),
        });
        yield;
      }
    }
    list.sort((a, b) => a.d - b.d);
    this.cafes = list.slice(0, 18);
  }

  // roads meeting road r at vertex v (excluding r itself)
  junction(r, v) {
    const P = r.pts, x = P[v * 2], z = P[v * 2 + 1];
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), out = [];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const a = this.idx.map.get(`${cx + i},${cz + j}`);
      if (!a) continue;
      for (const e of a) if (e.r !== r && (e.x - x) ** 2 + (e.z - z) ** 2 < 2.5 && Math.abs((e.r.rise ? e.r.rise[e.v] : 0) - (r.rise ? r.rise[v] : 0)) < LEVEL) out.push(e); // (not a street under a bridge: a taxi turned off it on to the slip road 14 m overhead)
    }
    return out;
  }

  // The way on past a tile's edge: tiles carry their roads a little beyond it, so a road's last vertex lies on the
  // middle of a segment of the same road in the next tile, sharing no vertex with it (cars stood there for good, on
  // the expressway, in the way of a race). { r, v, dir, t } t metres past its vertex v, or null.
  onward(r, v, dir) {
    const kept = (r.onward ||= {})[dir];
    if (kept && kept.ver === this.osm.roadVer && kept.org === this.view.origin) return kept.to;
    const P = r.pts, x = P[v * 2], z = P[v * 2 + 1], hx = x - P[(v - dir) * 2], hz = z - P[(v - dir) * 2 + 1], hl = Math.hypot(hx, hz) || 1;
    let to = null, best = 1.5;
    // (a slip road that ends on a street, between two of its points: on to that street, to the side it can turn to. Its
    // cars stood there for good, and the queue behind them grew back on to the highway)
    for (const any of r.oneway ? [false, true] : [false]) if (!to) for (const t of this.osm.tiles.values()) {
      if (!t.mesh || !t.roads) continue;
      const near = any ? 3 : 1; if (any && !to) best = 3.5;
      for (const q of t.roads) {
        if (q === r || (!any && (q.tk === r.tk || q.cls !== r.cls)) || !(drivable(q) || (r.oneway && CAR_ROADS.has(q.cls)) || (any && q.cls === 'minor'))) continue;
        const Q = q.pts;
        for (let i = 0; i < Q.length / 2 - 1; i++) {
          const ax = Q[i * 2], az = Q[i * 2 + 1], dx = Q[i * 2 + 2] - ax, dz = Q[i * 2 + 3] - az, l = Math.hypot(dx, dz);
          if (l < 0.01) continue;
          const u = ((x - ax) * dx + (z - az) * dz) / l; // (metres along it)
          if (u < -near || u > l + near) continue;
          const c = (dx * hx + dz * hz) / (l * hl), d = c > 0 || (any && q.oneway) ? 1 : -1;
          if ((any ? c * d < -0.55 : Math.abs(c) < 0.75) || (q.oneway && d < 0)) continue;
          if (any && Math.abs((q.rise?.[i] || 0) - (r.rise?.[v] || 0)) > 2.5) continue; // (on another level)
          const at = Math.max(0, Math.min(l, u)), off = Math.hypot(ax + (dx / l) * at - x, az + (dz / l) * at - z);
          const w = d > 0 ? i : i + 1, s = d > 0 ? at : l - at;
          if (off >= best || (s > l - 0.05 && (w + 2 * d < 0 || w + 2 * d > Q.length / 2 - 1))) continue; // (not onto its very end)
          best = off; to = { r: q, v: w, dir: d, t: s };
        }
      }
    }
    r.onward[dir] = { ver: this.osm.roadVer, org: this.view.origin, to };
    return to;
  }

  // the same road after its tile was re-placed (floating origin moved)
  resolve(a) {
    if (a.r.org === this.view.origin) return true;
    const t = this.osm.tiles.get(a.r.tk);
    const list = t?.mesh && (a.r.cls === 'path' || a.r.cls === 'track' ? t.paths : t.roads);
    const r = list?.[a.r.ri];
    if (!r || r.org !== this.view.origin) return false;
    a.r = r;
    return true;
  }

  // move a along its road by ds; at vertices maybe turn (cars obey one-way); returns false if stuck
  advance(a, ds, isCar) {
    for (let guard = 0; guard < 8 && ds > 0; guard++) {
      const P = a.r.pts, n = P.length / 2;
      const L = segLen(P, a.v, a.dir);
      if (a.t + ds < L) { a.t += ds; return true; }
      ds -= L - a.t;
      a.v += a.dir; a.t = 0;
      const end = a.v + a.dir < 0 || a.v + a.dir > n - 1;
      // options at this vertex
      const hx = P[a.v * 2] - P[(a.v - a.dir) * 2], hz = P[a.v * 2 + 1] - P[(a.v - a.dir) * 2 + 1], hl = Math.hypot(hx, hz) || 1;
      const opts = [];
      if (end || Math.random() < (isCar ? 0.3 : 0.25)) {
        for (const e of this.junction(a.r, a.v)) {
          const Q = e.r.pts, m = Q.length / 2;
          if (isCar && !drivable(e.r)) continue;
          if (!isCar && (!Pavements.walks(e.r) || e.r.cls === 'motorway' || e.r.cls === 'trunk')) continue;
          for (const d of [1, -1]) {
            if (e.v + d < 0 || e.v + d > m - 1) continue;
            if (isCar && e.r.oneway && d < 0) continue;
            const ox = Q[(e.v + d) * 2] - Q[e.v * 2], oz = Q[(e.v + d) * 2 + 1] - Q[e.v * 2 + 1];
            const c = (ox * hx + oz * hz) / ((Math.hypot(ox, oz) || 1) * hl);
            if (c < -0.6) continue; // no U-turns
            opts.push({ e, d, c });
          }
        }
      }
      if (opts.length) {
        // prefer going roughly straight on, but take turns
        const o = Math.random() < 0.5 ? opts.reduce((b, q) => (q.c > b.c ? q : b)) : pick(opts);
        a.r = o.e.r; a.v = o.e.v; a.dir = o.d;
        if (isCar) this.pickLane(a);
        else this.pickSide(a, true);
      } else if (end) {
        if (isCar && a.r.oneway) return false; // a one-way dead end: recycle
        a.dir = -a.dir; // turn round
        if (!isCar) a.side = -a.side;
      }
    }
    return true;
  }

  // centreline point and heading of a
  where(a, out) {
    const P = a.r.pts, w = a.v + a.dir;
    const x0 = P[a.v * 2], z0 = P[a.v * 2 + 1];
    let dx = P[w * 2] - x0, dz = P[w * 2 + 1] - z0;
    const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    out.x = x0 + dx * a.t; out.z = z0 + dz * a.t; out.dx = dx; out.dz = dz;
    // how far the road is raised here (a bridge deck, a road climbing to one), and how steeply along the way we go
    const R = a.r.rise;
    if (R) { out.rise = R[a.v] + ((R[w] - R[a.v]) * a.t) / L; out.climb = (R[w] - R[a.v]) / L; } else out.rise = out.climb = 0;
    out.x0 = x0; out.z0 = z0; out.len = L; out.r0 = R ? R[a.v] : 0;
    return out;
  }
  // → the height of the raised road car c is on, as a function of the spot: straight from one of the road's points to
  // the next, as it is drawn. (By the ground under the car and the road's rise over it, a car on the approach to a bridge
  // was taken for one on the deck below or above wherever the river bank fell away between two points: it jumped 7 m)
  deckNear(c, W) {
    const R = c.r.rise, w = c.v + c.dir;
    if (!R || !(R[c.v] > 1.5 && R[w] > 1.5)) return null;
    const P = c.r.pts, y0 = this.view.groundAtXZ(P[c.v * 2], P[c.v * 2 + 1]) + R[c.v] + ROAD_LIFT, k = (this.view.groundAtXZ(P[w * 2], P[w * 2 + 1]) + R[w] + ROAD_LIFT - y0) / W.len;
    const { x0, z0, dx, dz, len } = W;
    return (x, z) => y0 + k * Math.max(-Math.min(6, len), Math.min(len, (x - x0) * dx + (z - z0) * dz));
  }
  // the rise of the road under (x, z), near the spot where() last gave (a car eases toward its spot, a little behind it)
  riseNear(W, x, z) {
    if (!W.climb && !W.rise) return 0;
    const t = Math.max(-W.len, Math.min(W.len, (x - W.x0) * W.dx + (z - W.z0) * W.dz)); // (behind the segment: on the slope it came up)
    // (never under the ground, but for a road that lies in a cut: taken for one up in the street, its cars came up on to every
    // bridge over the cut, and stood in each other there)
    return Math.max(Math.min(0, W.r0, W.r0 + W.climb * W.len), W.r0 + W.climb * t);
  }

  // lanes on road r (each way on a two-way road), and the offset of lane k from the centreline, to the right of
  // travel (left where they drive on the left); a higher k is further out, toward the kerb
  lanes(r) { return r.lanes ? (r.oneway ? r.lanes : Math.max(1, r.lanes >> 1)) : r.oneway ? Math.max(1, Math.floor((2 * r.hw) / 3.1)) : Math.max(1, Math.floor(r.hw / 3.1)); }
  // (a: how far along the stretch from vertex v0 to v1, 0..1)
  laneOff(r, k, v0, v1, a) {
    const n = this.lanes(r); k = Math.min(k, n - 1);
    if (r.oneway) {
      const S = this.sides(r), lo = S[v0 * 2] + (S[v1 * 2] - S[v0 * 2]) * a, hi = S[v0 * 2 + 1] + (S[v1 * 2 + 1] - S[v0 * 2 + 1]) * a, u = ((k + 0.5) * (hi - lo)) / n;
      if (r.lanes) { // (a highway's lanes as painted, where nothing stands in for half of it: ground.js highway)
        const w = n > 1 ? Math.min(r.lw, (2 * r.hw - 1) / n) : r.lw, o = (k + 0.5 - n / 2) * w;
        if (o - 1.2 >= lo && o + 1.2 <= hi && -o - 1.2 >= lo && -o + 1.2 <= hi) return this.lht ? -o : o;
      }
      return this.lht ? hi - u : lo + u;
    }
    const off = r.lanes ? (k + 0.5) * Math.min(r.lw, (r.hw - 0.5) / n) : ((k + 0.5) * r.hw) / n;
    return this.lht ? -off : off;
  }
  // How far a one-way street's traffic may keep to its left and right (m from its middle line), at each vertex. The two
  // halves of an avenue lie closer together on the map than they are wide, and run into one point where it stops being
  // divided: each kept to its full width, the inner lanes of the two met head on and stood there for good. Halfway
  // between them is the middle of the street, for both.
  sides(r) {
    if (r.keep?.ver === this.osm.roadVer && r.keep.org === this.view.origin) return r.keep.S;
    const P = r.pts, n = P.length / 2, S = new Float32Array(n * 2);
    for (let v = 0; v < n; v++) {
      const a = Math.max(0, v - 1), b = Math.min(n - 1, v + 1), x = P[v * 2], z = P[v * 2 + 1];
      let dx = P[b * 2] - P[a * 2], dz = P[b * 2 + 1] - P[a * 2 + 1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      let lo = -r.hw, hi = r.hw;
      for (const e of this.drives?.get(`${Math.floor(x / 32)},${Math.floor(z / 32)}`) || []) {
        const q = e.r, Q = q.pts;
        if (q === r || Math.abs((q.rise ? q.rise[e.i] : 0) - (r.rise ? r.rise[v] : 0)) > 2.5) continue;
        const ex = Q[e.i * 2 + 2] - Q[e.i * 2], ez = Q[e.i * 2 + 3] - Q[e.i * 2 + 1], L = Math.hypot(ex, ez);
        if (L < 0.01) continue;
        const c = (ex * dx + ez * dz) / L;
        if (q.oneway ? c > -0.7 : Math.abs(c) < 0.7) continue;
        const u = ((x - Q[e.i * 2]) * ex + (z - Q[e.i * 2 + 1]) * ez) / L;
        if (u < -1 || u > L + 1) continue;
        const f = Math.max(0, Math.min(1, u / L)), rx = Q[e.i * 2] + ex * f - x, rz = Q[e.i * 2 + 1] + ez * f - z, d = rz * dx - rx * dz; // (to our right: +)
        if (Math.abs(d) > 2 * r.hw || (!q.oneway && Math.abs(d) > 1.5)) continue;
        const right = Math.abs(d) < 1 ? this.lht : d > 0; // (in one point: they are where oncoming traffic belongs)
        if (right) hi = Math.min(hi, Math.max(0, d / 2)); else lo = Math.max(lo, Math.min(0, d / 2));
      }
      S[v * 2] = lo; S[v * 2 + 1] = hi;
    }
    // (and inside the walls of a raised road as they are drawn: a slip road's lane beside a highway at another height is
    // laid to the far side of its line, and its cars went along that line with their side in the wall. Over there by degrees)
    if (r.edge && r.wall) {
      for (let v = 0; v < n; v++) {
        const hi = r.edge[v * 2], lo = r.edge[v * 2 + 1]; if (hi - lo < 2) continue;
        if (r.wall[v * 2]) S[v * 2 + 1] = Math.min(S[v * 2 + 1], Math.max(hi, lo + 1.5));
        if (r.wall[v * 2 + 1]) S[v * 2] = Math.max(S[v * 2], Math.min(lo, hi - 1.5));
      }
      const own = S.slice();
      for (const d of [1, -1]) for (let v = d > 0 ? 1 : n - 2; v >= 0 && v < n; v += d) {
        const l = Math.hypot(P[v * 2] - P[(v - d) * 2], P[v * 2 + 1] - P[(v - d) * 2 + 1]) * 0.12;
        S[v * 2 + 1] = Math.min(S[v * 2 + 1], S[(v - d) * 2 + 1] + l); S[v * 2] = Math.max(S[v * 2], S[(v - d) * 2] - l);
      }
      for (let v = 0; v < n; v++) if (S[v * 2 + 1] - S[v * 2] < 2.6) { S[v * 2] = own[v * 2]; S[v * 2 + 1] = own[v * 2 + 1]; } // (the walls go over from one side to the other too fast for that: by those that stand here)
    }
    for (let v = 0; v < n; v++) { const lo = S[v * 2], hi = S[v * 2 + 1]; S[v * 2] = Math.min(lo, hi - 3); S[v * 2 + 1] = Math.max(hi, lo + 3); }
    r.keep = { ver: this.osm.roadVer, org: this.view.origin, S };
    return S;
  }
  // does road r go on underground from its vertex v? (highway.js mouths)
  under(r, v) { return !!r.mouth && ((v <= 0 && !!(r.mouth & 1)) || (v >= r.pts.length / 2 - 1 && !!(r.mouth & 2))); }
  pickLane(c) {
    c.k = (Math.random() * this.lanes(c.r)) | 0;
    c.vmax = (CAR_SPEED[c.r.cls] || 9) * c.temper * (c.heavy ? 0.8 : 1);
  }

  // ---------------- where a car goes next
  // At the vertex v of road r, reached heading dir: the road it takes on (r, v, dir) and its lane there; null at a
  // dead end. Decided once and remembered (route() looks ahead through the same choices the car will make), most
  // often straight on, sometimes a turn, onto the through roads only, never back the way it came.
  choose(c, r, v, dir) {
    const key = `${r.tk}:${r.ri}:${v}:${dir}`;
    if (c.plans.has(key)) return c.plans.get(key);
    const P = r.pts, n = P.length / 2;
    const end = v + dir < 0 || v + dir > n - 1;
    const hx = P[v * 2] - P[(v - dir) * 2], hz = P[v * 2 + 1] - P[(v - dir) * 2 + 1], hl = Math.hypot(hx, hz) || 1;
    const opts = [];
    const cosTo = (Q, a, d) => { const ox = Q[(a + d) * 2] - Q[a * 2], oz = Q[(a + d) * 2 + 1] - Q[a * 2 + 1]; return { c: (ox * hx + oz * hz) / ((Math.hypot(ox, oz) || 1) * hl), s: Math.sign(hx * oz - hz * ox) }; };
    if (!end) { const { c: cc } = cosTo(P, v, dir); opts.push({ r, v, dir, c: cc, side: 0, w: cc > 0.5 ? 5 : 1.5 }); }
    const near = this.junction(r, v), nl = this.lanes(r);
    // (narrow bridges are left to themselves, but for a one-way road that leads nowhere else: a slip road's traffic
    // stood at its top for good)
    const go = end && r.oneway && !near.some((e) => drivable(e.r)) ? (q) => CAR_ROADS.has(q.cls) || q.cls === 'minor' : drivable; // (or a side street, where it is all there is)
    for (const e of near) {
      if (!go(e.r)) continue;
      const Q = e.r.pts, m = Q.length / 2;
      for (const d of [1, -1]) {
        if (e.v + d < 0 || e.v + d > m - 1 || (e.r.oneway && d < 0)) continue;
        const { c: cc, s: side } = cosTo(Q, e.v, d);
        if (cc < -0.55) continue; // no U-turns, no doubling back into a side road
        // straight on through the junction most of all, turns now and then; bigger roads draw more traffic
        // (and from the lane on that side: from the others only where there is no other way on)
        const wrong = cc < 0.75 && nl > 1 && c.k !== ((this.lht ? side < 0 : side > 0) ? nl - 1 : 0);
        opts.push({ r: e.r, v: e.v, dir: d, c: cc, side, w: (wrong ? 0.06 : 1) * (cc > 0.75 ? 2.2 : cc > -0.2 ? 0.8 : 0.3) * (0.6 + e.r.hw / 8) * (c.heavy && cc < 0.75 ? 0.03 : 1) }); // (a bus or a lorry turns off only where it must: round a street corner its side swept over the pavement)
      }
    }
    let o = null;
    if (opts.length) {
      let sum = 0; for (const q of opts) sum += q.w;
      let x = Math.random() * sum; o = opts[opts.length - 1];
      for (const q of opts) if ((x -= q.w) <= 0) { o = q; break; }
    }
    let out = null;
    if (o) {
      // the lane on the new road: keep yours going straight on; turning toward the kerb, the outside lane; across
      // the traffic, the inside one (side > 0 is a right turn)
      const n2 = this.lanes(o.r), kerbTurn = this.lht ? o.side < 0 : o.side > 0;
      const k = o.c > 0.75 ? Math.min(c.k, n2 - 1) : kerbTurn && !c.heavy ? n2 - 1 : 0; // (the long ones swing wide)
      out = { r: o.r, v: o.v, dir: o.dir, k, turn: o.c > 0.75 ? 0 : o.side || 1 };
    } else if (this.onward(r, v, dir)) out = { ...this.onward(r, v, dir), k: c.k, turn: 0 };
    else if (!r.oneway) out = { r, v, dir: -dir, k: c.k, turn: 2 }; // a dead end: round in the turning space
    if (!out) return null; // (not remembered: the next tile may still be loading)
    c.plans.set(key, out);
    if (c.plans.size > 40) c.plans.delete(c.plans.keys().next().value);
    return out;
  }
  // a point s metres along the car's way from where it is now (through its planned turns), lane offset applied;
  // o.end: the way stops there (a dead end); o.turn: the next turn and how far off it is
  route(c, s, o) {
    const s0 = s;
    let r = c.r, v = c.v, dir = c.dir, t = c.t, k = c.k, gone = 0, cut = c.cut;
    o.end = false; o.turnAt = -1; o.turn = 0;
    for (let guard = 0; guard < 40; guard++) {
      const P = r.pts, L = segLen(P, v, dir);
      if (t + s < L || guard === 39) {
        const w = v + dir, x0 = P[v * 2], z0 = P[v * 2 + 1];
        let dx = P[w * 2] - x0, dz = P[w * 2 + 1] - z0; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        const u = Math.min(t + s, L), sd = this.aside(c, s0), off = this.laneOff(r, k, v, w, u / l) + sd;
        o.x = x0 + dx * u - dz * off; o.z = z0 + dz * u + dx * off; o.dx = dx; o.dz = dz;
        const q = this.inCorner(c, r, k, w, dir, u, L, cut);
        if (q) { o.x = q.x - dz * sd; o.z = q.z + dx * sd; }
        return o;
      }
      s -= L - t; gone += L - t; v += dir; t = 0;
      const nx = this.choose(c, r, v, dir);
      if (!nx) { // the way ends at this vertex
        const P2 = r.pts, off = this.laneOff(r, k, v, v, 0);
        const dx = (P2[v * 2] - P2[(v - dir) * 2]) / (segLen(P2, v - dir, dir) || 1), dz = (P2[v * 2 + 1] - P2[(v - dir) * 2 + 1]) / (segLen(P2, v - dir, dir) || 1);
        o.x = P2[v * 2] - dz * off; o.z = P2[v * 2 + 1] + dx * off; o.dx = dx; o.dz = dz; o.end = true; o.endAt = gone;
        return o;
      }
      if (nx.turn && o.turnAt < 0) { o.turnAt = gone; o.turn = nx.turn; }
      cut = this.corner(r, k, v, dir, nx); r = nx.r; v = nx.v; dir = nx.dir; k = nx.k; t = nx.t || 0;
    }
    return o;
  }
  // Where the lane it leaves and the lane it turns into cross: { x, z, a: m before the junction's point, b: m after it }.
  // The two lines each ran as far as that point, so a turn toward the near side went out past the lane it was meant for
  // and came round into it from the oncoming one. null: they cross further on (a wide turn: from the one to the other)
  corner(r, k, v, dir, nx) {
    if (nx.cut !== undefined) return nx.cut;
    nx.cut = null;
    if (!nx.turn || nx.turn === 2) return null;
    const P = r.pts, Q = nx.r.pts, n = nx.v + nx.dir, la = segLen(P, v - dir, dir), lb = segLen(Q, nx.v, nx.dir);
    if (la < 0.1 || lb < 0.1) return null;
    const ax = (P[v * 2] - P[(v - dir) * 2]) / la, az = (P[v * 2 + 1] - P[(v - dir) * 2 + 1]) / la, bx = (Q[n * 2] - Q[nx.v * 2]) / lb, bz = (Q[n * 2 + 1] - Q[nx.v * 2 + 1]) / lb;
    const cr = ax * bz - az * bx;
    if (Math.abs(cr) < 0.4) return null;
    const p = this.laneOff(r, k, v - dir, v, 1), q = this.laneOff(nx.r, nx.k, nx.v, n, 0), dx = -bz * q + az * p, dz = bx * q - ax * p;
    const s = (dx * bz - dz * bx) / cr, t = (dx * az - dz * ax) / cr;
    if (s > 0 || t < 0) return null;
    return (nx.cut = { x: P[v * 2] - az * p + ax * s, z: P[v * 2 + 1] + ax * p + az * s, a: Math.min(-s, la * 0.8), b: Math.min(t, lb * 0.8), r: nx.r, v: nx.v });
  }
  // u m along the stretch of r that ends at vertex w (L long): in the corner before it, or in the one it began with (cut)?
  inCorner(c, r, k, w, dir, u, L, cut) {
    if (cut && cut.r === r && cut.v === w - dir && u < cut.b) return cut;
    if (L - u > 14) return null;
    const nx = this.choose(c, r, w, dir), q = nx && this.corner(r, k, w, dir, nx);
    return q && L - u < q.a ? q : null;
  }
  // how far off its line the car keeps just now, going past something (TrafficFlow.aside), s metres on (+: to its right)
  aside(c, s) { const a = c.side || 0, b = c.sideTo || 0; return a === b ? a : a + (b - a) * Math.min(1, s / (c.sideL || 4)); }
  // the car's way as points every ds metres from where it is now, n of them at most: out.x, out.z, the way it runs
  // there out.dx, out.dz, how many out.n; out.end, how far off a dead end is; out.turnAt, out.turn, as route() has it
  // (one walk along the roads for all of them: route() from the start for each cost more than the driving)
  trace(c, ds, n, out) {
    let r = c.r, v = c.v, dir = c.dir, t = c.t, k = c.k, gone = -c.t, i = 0, cut = c.cut;
    out.end = Infinity; out.turnAt = -1; out.turn = 0; out.dx ||= new Float32Array(out.x.length); out.dz ||= new Float32Array(out.x.length);
    for (let guard = 0; guard < 60 && i < n; guard++) {
      const P = r.pts, w = v + dir, x0 = P[v * 2], z0 = P[v * 2 + 1];
      let dx = P[w * 2] - x0, dz = P[w * 2 + 1] - z0; const L = Math.hypot(dx, dz), l = L || 1; dx /= l; dz /= l;
      for (; i < n && i * ds < gone + L; i++) {
        const u = i * ds - gone, sd = this.aside(c, i * ds), off = this.laneOff(r, k, v, w, u / l) + sd, q = this.inCorner(c, r, k, w, dir, u, L, cut);
        out.x[i] = q ? q.x - dz * sd : x0 + dx * u - dz * off; out.z[i] = q ? q.z + dx * sd : z0 + dz * u + dx * off; out.dx[i] = dx; out.dz[i] = dz;
      }
      if (i >= n) break;
      gone += L; v += dir;
      const nx = this.choose(c, r, v, dir);
      if (!nx) { out.end = gone; out.under = this.under(r, v); break; } // (into a tunnel's mouth: it drives on)
      if (nx.turn && out.turnAt < 0) { out.turnAt = gone; out.turn = nx.turn; }
      cut = this.corner(r, k, v, dir, nx); r = nx.r; v = nx.v; dir = nx.dir; k = nx.k; t = nx.t || 0; gone -= t;
    }
    out.n = Math.max(1, i);
    if (!i) { this.route(c, 0, _o); out.x[0] = _o.x; out.z[0] = _o.z; out.dx[0] = _o.dx; out.dz[0] = _o.dz; }
    return out;
  }
  // how hard the driver brakes or pulls away for a gap of `gap` m to something doing `lead` m/s (the intelligent
  // driver model, without the open road's half)
  pedal(c, gap, lead) {
    const v = c.speed, a = c.heavy ? IDM.aHeavy : IDM.a;
    const sStar = IDM.s0 + Math.max(0, v * IDM.T * c.temper + (v * (v - lead)) / (2 * Math.sqrt(a * IDM.b)));
    return -a * (sStar / Math.max(0.3, gap)) ** 2;
  }
  // can you see (x, y, z) in the picture? (nothing leaves the street before your eyes)
  seen(x, y, z) {
    const cam = this.view.camera;
    _p.set(x, y + 1, z);
    if (_p.distanceToSquared(cam.position) < 900) return true;
    _p.project(cam);
    return _p.z < 1 && Math.abs(_p.x) < 1.08 && Math.abs(_p.y) < 1.15;
  }
  // move the car's place on its way on by ds (taking the planned turns); false at a dead end it can't leave
  step(c, ds) {
    for (let guard = 0; guard < 12 && ds > 0; guard++) {
      const L = segLen(c.r.pts, c.v, c.dir);
      if (c.t + ds < L) { c.t += ds; return true; }
      ds -= L - c.t; c.v += c.dir; c.t = 0;
      const key = `${c.r.tk}:${c.r.ri}:${c.v}:${c.dir}`;
      const nx = this.choose(c, c.r, c.v, c.dir);
      c.plans.delete(key);
      if (!nx) { c.v -= c.dir; c.t = segLen(c.r.pts, c.v, c.dir); return false; }
      const road = nx.r !== c.r;
      c.cut = this.corner(c.r, c.k, c.v, c.dir, nx);
      c.r = nx.r; c.v = nx.v; c.dir = nx.dir; c.k = nx.k; c.t = nx.t || 0;
      if (road) c.vmax = (CAR_SPEED[c.r.cls] || 9) * c.temper * (c.heavy ? 0.8 : 1);
    }
    return true;
  }
  // ---------------- where people may walk
  // the walls round (x, z), by 24 m squares, each looked up once (buildIndex starts them afresh)
  wallsAt(x, z) {
    const C = 24, i = Math.floor(x / C), j = Math.floor(z / C), k = i * 65536 + j;
    let l = this.walls.get(k);
    if (!l) this.walls.set(k, (l = this.osm.collidersNear((i + 0.5) * C, (j + 0.5) * C, C / 2 + 2, []).filter((b) => b.kind === 'solid')));
    return l;
  }
  // the building someone with feet at y would stand in at (x, z), or come within r of, or null
  wallIn(x, z, y, r = 0) {
    for (const b of this.wallsAt(x, z)) {
      if (y + 1.6 < b.min.y || y > b.max.y - 0.5 || x < b.min.x - r || x > b.max.x + r || z < b.min.z - r || z > b.max.z + r) continue;
      if (!insidePoly(b.poly, x, z) && !(r && nearestEdge(b.poly, x, z).d < r)) continue;
      if (b.open && y + 1.6 <= (b.open(x, z, y) ?? -Infinity)) continue; // (a street or a station runs through it here)
      return b;
    }
    // (nor through the glass of a subway entrance, and over its steps)
    for (const b of this.osm.rail?.doorsNear || []) {
      if (y + 1.6 < b.min.y || y > b.max.y || x < b.min.x - r || x > b.max.x + r || z < b.min.z - r || z > b.max.z + r) continue;
      if (insidePoly(b.poly, x, z) || (r && nearestEdge(b.poly, x, z).d < r)) return b;
    }
    return null;
  }
  // how far off the middle of its road p should walk at (x, z), the road's line there running (dx, dz): where it wants
  // to if that is free, else the nearest free strip, off the carriageway if there is one, over the road if it must be.
  // null: walls on both sides
  freeOff(p, x, z, dx, dz) {
    const r = p.r, path = r.cls === 'path' || r.cls === 'track', want = p.off * p.side, y = this.view.standAtXZ(x, z, p.fresh ? undefined : p.pos.y);
    // never in a street's lanes but at a crossing, whichever street it is; and to the other side of its own only there
    const rise = p.fresh ? this.where(p, _w).rise : p.up ?? this.where(p, _w).rise, lane = this.laneAt(p.pos.x, p.pos.z, rise) > 1 && !p.fresh, here = Pavements.laned(r) && this.laneAt(x, z, rise) === 2;
    const deck = r.bridge ? r.pave?.[p.side * p.dir > 0 ? 0 : 1] || 0 : 0, LANE = 100;
    const edge = path ? 0.4 : r.hw + 0.4, out = path ? (this.laneAt(x - dz * want, z + dx * want, rise) > 1 ? 14 : 1.6) : r.bridge ? r.wide + deck - 0.4 : r.hw + Math.max(r.sw || 0, 1.4) + (this.osm.plateau?.inside(x, z) ? 6 : 1.6);
    // (over a side street's mouth it keeps straight on; on the road for more than some 10 s, it goes over to the other side)
    const onRoad = 12 + Math.min(30, Math.max(0, (p.roadN || 0) - 25) * 2);
    let best = null, bc = Infinity;
    const tryAt = (o) => {
      const X = x - dz * o, Z = z + dx * o;
      let c = Math.abs(o - want) + (o * p.side < 0 ? 4 : 0);
      if (o * p.side < 0 && (here || r.bridge) && !path) return;
      if (this.laneAt(X, Z, rise) > 1) c += LANE;
      if (!path && Math.abs(o) < r.hw) c += onRoad;
      if (r.room && Math.abs(o) > r.hw + this.roomAt(p, o * p.dir > 0 ? 0 : 1) - 0.3) c += LANE; // (a railway's cutting there)
      if (c >= bc) return;
      if (!path && Math.abs(o) >= r.hw && this.osm.plateau?.roadAt(X, Z)) c += onRoad; // (a surveyed street is wider than the map's)
      if (c >= bc || this.wallIn(X, Z, y, 0.35)) return;
      best = o; bc = c;
    };
    tryAt(want);
    if (bc > 0.01) for (let o = edge; o <= out; o += 0.5) { tryAt(o * p.side); tryAt(-o * p.side); }
    if (bc >= onRoad && !path) for (const o of [r.hw - 0.5, 0.5 - r.hw]) tryAt(o); // (no pavement at all here: along the edge of the road)
    if (bc >= LANE && !lane) return null; // (only lanes here: not this way)
    p.roadN = !path && bc >= onRoad ? (p.roadN || 0) + 1 : 0;
    return best;
  }
  // how wide the pavement is where p walks, on the road's one side (0) or the other (1): it ends at a railway's cutting (cutEdge.js)
  roomAt(p, c) { const R = p.r.room, a = p.v * 2 + c, b = (p.v + p.dir) * 2 + c; return R ? Math.min(R[a] ?? 99, R[b] ?? 99) : 99; }
  // lanes at (x, z)? (pavements.js; in a surveyed square the survey's own roads count: roadAt)
  laneAt(x, z, rise) { return this.osm.plateau?.inside(x, z) ? 0 : this.pavements.at(x, z, rise); }
  pickSide(p, keep) {
    const r = p.r;
    if (!keep || p.side === 0) p.side = Math.random() < 0.5 ? -1 : 1;
    if (r.cls === 'path' || r.cls === 'track') { p.off = rand(-0.5, 0.5); return; }
    // sidewalk centre, or the verge of a road without one
    const u = rand(0.3, 0.75), verge = rand(0.8, 1.4), W = r.bridge && r.pave, at = () => (W ? (W[p.side * p.dir > 0 ? 0 : 1] ? r.wide + W[p.side * p.dir > 0 ? 0 : 1] * u : 0) : r.hw + (r.sw > 0 ? r.sw * u : verge));
    p.off = at();
    // (the inner side of an avenue's half lies in the other half's lanes: then the outer one)
    if (!Pavements.laned(r) && !r.bridge) return;
    const Q = r.pts, w = p.v + p.dir; if (w < 0 || w * 2 >= Q.length) return;
    const ax = Q[p.v * 2], az = Q[p.v * 2 + 1], ex = Q[w * 2] - ax, ez = Q[w * 2 + 1] - az, l = Math.hypot(ex, ez) || 1, bad = () => !p.off || (r.room && p.off > r.hw + this.roomAt(p, p.side * p.dir > 0 ? 0 : 1) - 0.3) || this.laneAt(ax + ex / 2 - (ez / l) * p.off * p.side, az + ez / 2 + (ex / l) * p.off * p.side, r.rise ? (r.rise[p.v] + r.rise[w]) / 2 : 0) > 1;
    // (nor over the lanes to get there: somebody walking takes the side they can reach)
    const cut = () => { if (!keep) return false; const f = Math.min(l, 4), X = ax + (ex / l) * f - (ez / l) * p.off * p.side, Z = az + (ez / l) * f + (ex / l) * p.off * p.side; for (const t of [0.2, 0.4, 0.6, 0.8, 1]) if (this.laneAt(p.pos.x + (X - p.pos.x) * t, p.pos.z + (Z - p.pos.z) * t, r.rise ? r.rise[p.v] : 0) > 1) return true; return false; };
    if (!bad() && !cut()) return;
    p.side = -p.side; p.off = at(); if (!bad() && !cut()) return;
    if (!bad()) { p.side = -p.side; p.off = at(); if (!bad()) return; p.side = -p.side; p.off = at(); return; }
    p.side = -p.side; p.off = at() || r.wide + 1;
  }

  // ---------------- a street race
  // Traffic on its course is kept thin, a car every RACE_GAP metres at most, so that one lane is always open; the
  // rest of the city, and the other side of the highway, stay as busy as ever.
  onCourse(r) { return !!this.view.drive.race?.roads.has(roadId(r)); }
  crowded(x, z, skip) { return this.cars.some((o) => o.live && o !== skip && this.onCourse(o.r) && Math.hypot(o.pos.x - x, o.pos.z - z) < RACE_GAP); }
  // as a race starts, the cars too many leave at once; later only those far off, where nobody sees them go
  thinCourse(fx, fz) {
    const R = this.view.drive.race, start = R !== this.thinned;
    this.thinned = R;
    if (!R) return;
    for (const c of this.cars) {
      if (!c.live || c.fresh || !this.onCourse(c.r)) continue;
      const d = Math.hypot(c.pos.x - fx, c.pos.z - fz);
      if ((start || d > 180) && this.crowded(c.pos.x, c.pos.z, c)) this.park(c);
    }
  }

  // ---------------- spawning
  spawnSpot(list, fx, fz, r0, r1, want) {
    if (!list?.length) return null; // (no streets near: a drop in the middle of a park or the countryside)
    for (let i = 0; i < 30; i++) {
      const e = pick(list);
      if (!e) continue; // (a slot emptied while a tile unloads)
      const d = Math.hypot(e.x - fx, e.z - fz);
      if (d < r0 || d > r1) continue;
      if (want && !want(e)) continue;
      return e;
    }
    return null;
  }
  // hid: not in the picture either, unless far down the road (once the street has its traffic: cars came out of the air ahead)
  spawnCar(fx, fz, r0, r1, hid = false) {
    const e = this.spawnSpot(this.idx.car, fx, fz, r0, r1, (q) => drivable(q.r) && (q.r.tunnel !== 'tube' || this.osm.roadTunnels.inside) && !(hid && Math.hypot(q.x - fx, q.z - fz) < 220 && this.seen(q.x, this.view.groundAtXZ(q.x, q.z) + (q.r.rise ? q.r.rise[q.v] : 0), q.z)) && !(this.onCourse(q.r) && this.crowded(q.x, q.z)) && !this.cars.some((o) => o.live && Math.abs(o.pos.x - q.x) < 14 && Math.abs(o.pos.z - q.z) < 14));
    if (!e) return null;
    const n = e.r.pts.length / 2;
    let dir = e.r.oneway ? 1 : Math.random() < 0.5 ? 1 : -1;
    if (e.v + dir < 0 || e.v + dir > n - 1) { if (e.r.oneway) return null; dir = -dir; }
    // reuse a parked body if there is one, else make one
    // (a body from another part of the world, a New York cab parked in the pool after you fly to Tokyo, is
    // dropped instead: the local fleet replaces it)
    const rk = `${this.asia}${this.sg}${this.lht}${this.americas}`;
    for (let i = this.cars.length - 1; i >= 0; i--) { const q = this.cars[i]; q.rk ??= rk; if (!q.live && q.rk !== rk) { this.group.remove(q.group); this.cars.splice(i, 1); } }
    let c = this.cars.find((q) => !q.live);
    if (!c) {
      if (this.cars.length >= this.maxCars) return null;
      c = this.makeCar();
    }
    Object.assign(c, { live: true, r: e.r, v: e.v, dir, t: 0, speed: 0, acc: 0, stun: 0, temper: rand(0.85, 1.1), cut: null, back: 0, wait: 0, slim: 0, knots: 0, stood: 0, hl: 0, hw: 0, side: 0, sideTo: 0, sideL: 4, blink: 0, line: Infinity, shy: 0, knot: 0, fresh: true, plans: new Map(), steer: 0, ind: 0 });
    c.pos.x = e.x; c.pos.z = e.z; // (a reused body lay where it was parked: the next to appear keeps clear of this spot)
    c.shove.set(0, 0, 0);
    this.pickLane(c);
    c.speed = c.vmax * 0.6;
    c.group.visible = true;
    return c;
  }
  makeCar() {
    const busy = this.taxiCity;
    // the fleet: mostly cars (taxis where taxis are), then vans, buses and trucks, now and then a police car
    const r = Math.random();
    let type = r < (busy ? 0.32 : 0.1) ? 'taxi' : r < 0.42 ? 'sedan' : r < 0.5 ? 'sports' : r < 0.62 ? 'van' : r < 0.68 ? 'bus' : r < 0.73 ? 'truck' : r < 0.76 ? 'police' : r < 0.775 ? 'ambulance' : r < 0.783 ? 'firetruck' : 'sedan';
    // the local fleet: Tokyo's indigo cabs and kei boxes, London's black cabs, American muscle; a rare supercar
    const r2 = Math.random();
    if (type === 'taxi') type = this.asia || this.sg ? 'tokyotaxi' : // (Singapore's were Toyota Crowns too: blue ones and yellow ones)
       this.lht ? 'londoncab' : 'taxi';
    else if (type === 'ambulance' && this.asia) type = 'jpambulance'; // (Japan's high-roof ambulance van)
    else if (type === 'sedan' && this.asia && r2 < 0.45) type = r2 < 0.12 ? 'minivan' : 'kei'; // (Tokyo's Vellfires and Alphards)
    else if (type === 'sedan' && r2 > (this.americas ? 0.45 : 0.7)) type = this.americas && r2 > 0.8 ? 'pickup' : 'suv'; // (SUVs everywhere, more of them and pickups in the Americas)
    else if (type === 'sports') type = r2 < 0.2 ? 'supercar' : this.americas && r2 < 0.6 ? 'muscle' : 'sports';
    const group = new THREE.Group();
    this.group.add(group);
    const c = { group, type, live: false, pos: new THREE.Vector3(), yaw: 0, shove: new THREE.Vector3(), len: VEHICLE_SPECS[type]?.len || 4.2, lights: [], heavy: type === 'bus' || type === 'truck' || type === 'firetruck', blues: type === 'ambulance' || type === 'jpambulance' || type === 'firetruck' };
    vehicleModel(type).then((m) => {
      const rig = m.userData.rig; c.model = m.userData.real;
      if (rig) {
        // the Blender-kit cars: paint per car (taxis in the local livery), their own lamps, rolling wheels
        if ((type === 'sedan' || type === 'suv' || type === 'pickup') && rig.paint) rig.paint.color.set(pick(PAINT));
        if (type === 'londoncab' && rig.paint && Math.random() < 0.25) rig.paint.color.set(pick([0x2c5a3e, 0x6b1420, 0x1e2f5c])); // a few liveried cabs
        if (type === 'tokyotaxi' && this.sg && rig.paint) rig.paint.color.set(Math.random() < 0.65 ? 0x1f6fc4 : 0xf2c230);
        if (type === 'kei' && rig.paint) rig.paint.color.set(pick([0xf2e6d0, 0xf4f4f0, 0x9ec9d8, 0xe9b8c4, 0xb9c98a, 0x2a2c33]));
        c.rig = rig;
        group.add(m);
        if (m.userData.size) { c.len = m.userData.size.z; c.width = Math.min(c.len > 6 ? 2.5 : 1.9, m.userData.size.x); } // (mirrors don't count)
        return;
      }
      if (type === 'sedan') {
        // a paint colour per car
        const tint = new THREE.Color(pick(PAINT));
        m.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.multiply(tint); } });
      }
      group.add(m);
      if (m.userData.size) c.len = m.userData.size.z;
      const L = c.len / 2;
      for (const [x, z, mat] of [[-0.6, -L + 0.12, 'head'], [0.6, -L + 0.12, 'head'], [-0.62, L - 0.1, 'tail'], [0.62, L - 0.1, 'tail']]) {
        const b = new THREE.Mesh(this.lightGeo, this.lightMat[mat]);
        b.position.set(x, 0.72, z);
        b.visible = false;
        group.add(b); c.lights.push(b);
      }
    });
    c.id4 = this.cars.length & 3; c.uid = this.cars.length;
    this.cars.push(c);
    return c;
  }
  // someone new at scene (x, z), dressed for the street and the weather
  newPed(x, z) {
    if (this.peds.length >= this.maxPeds * 2) return null;
    const p = {
      r: null, v: 0, dir: 1, t: 0, side: 0, off: 0, speed: rand(1.05, 1.6), scale: rand(0.92, 1.06), phase: rand(0, 6.3), idle: false,
      pos: new THREE.Vector3(x, this.view.standAtXZ(x, z), z), yaw: rand(-Math.PI, Math.PI), fresh: false, push: new THREE.Vector3(), down: 0, fly: new THREE.Vector3(), spin: 0, flee: 0,
      look: quietLook(randomLook(this.wardrobe)),
    };
    this.kitOut(p);
    this.peds.push(p);
    return p;
  }
  // what they have with them: the shopping or a case, and whether they took an umbrella
  kitOut(p) {
    p.bag = Math.random() < 0.34 ? carry(p.look) : null;
    p.brolly = Math.random() < 0.7 ? umbrella() : null;
  }
  spawnPed(fx, fz, r0, r1) {
    // (on pavements and footpaths; along a road without either only where there is nothing else)
    const e = this.spawnSpot(this.idx.ped, fx, fz, r0, r1, (q) => q.r.sw > 0 || q.r.pave || q.r.cls === 'path' || Math.random() < 0.06);
    if (!e) return null;
    const n = e.r.pts.length / 2;
    let dir = Math.random() < 0.5 ? 1 : -1;
    if (e.v + dir < 0 || e.v + dir > n - 1) dir = -dir;
    if (this.peds.length >= (this.pedCap ?? this.maxPeds)) return null;
    const idle = Math.random() < 0.18;
    const p = {
      r: e.r, v: e.v, dir, t: idle ? 0 : rand(0, 4), side: 0, off: 0,
      speed: idle ? 0 : rand(1.05, 1.6), scale: rand(0.92, 1.06), phase: rand(0, 6.3), idle,
      pos: new THREE.Vector3(), yaw: rand(-Math.PI, Math.PI), fresh: true, push: new THREE.Vector3(), down: 0, fly: new THREE.Vector3(), spin: 0, flee: 0,
      look: quietLook(randomLook(this.wardrobe)),
    };
    this.kitOut(p);
    this.pickSide(p, false);
    // someone standing about: well along the block, not at the vertex where the streets meet
    const L = segLen(e.r.pts, e.v, dir);
    if (idle) { if (L < 7) return null; p.t = Math.min(L - 3, rand(4, 14)); } else p.t = Math.min(p.t, L * 0.9);
    const W = this.where(p, {}), o = this.freeOff(p, W.x, W.z, W.dx, W.dz);
    if (o == null || (e.r.cls !== 'path' && e.r.cls !== 'track' && Math.abs(o) < e.r.hw)) return null; // (nowhere to stand here but in a wall or the road)
    if (this.crossing.owns(W.x - W.dz * o, W.z + W.dx * o)) return null; // (the Scramble has its own)
    if (Math.random() < 0.8 && this.osm.plateau?.roadAt(W.x - W.dz * o, W.z + W.dx * o)) return null; // (a surveyed street with no pavement: few)
    p.side = Math.sign(o) || 1; p.off = Math.abs(o); p.free = o;
    this.peds.push(p);
    p.keen = this.asia ? 1.35 : 0.85; // (Tokyo is on its phone most of all)
    // people out together walk side by side, talking (pedActs.js beside: which way their friend is)
    if (!idle && Math.random() < 0.3 && this.peds.length < (this.pedCap ?? this.maxPeds)) {
      const q = { ...p, look: quietLook(randomLook(this.wardrobe)), pos: new THREE.Vector3(), push: new THREE.Vector3(), fly: new THREE.Vector3(), scale: rand(0.92, 1.06), phase: rand(0, 6.3), habit: null, with: p, wing: 0 };
      this.kitOut(q); p.friend = q; q.friend = p;
      p.speed = q.speed = Math.min(p.speed, rand(1.0, 1.25)); p.chat = q.chat = true; p.buddy = q; q.buddy = p;
      this.peds.push(q);
    }
    // people standing about often stand in twos, facing each other
    if (idle && Math.random() < 0.65 && this.peds.length < (this.pedCap ?? this.maxPeds)) {
      const q = { ...p, look: quietLook(randomLook(this.wardrobe)), pos: new THREE.Vector3(), push: new THREE.Vector3(), fly: new THREE.Vector3(), scale: rand(0.92, 1.06), phase: rand(0, 6.3) };
      q.off = p.off + (p.off > 1 && p.off - 0.85 > e.r.hw ? -0.85 : 0.85); q.free = q.off * q.side;
      if (this.laneAt(W.x - W.dz * q.free, W.z + W.dx * q.free, W.rise) > 1 || this.wallIn(W.x - W.dz * q.free, W.z + W.dx * q.free, this.view.standAtXZ(W.x, W.z), 0.3)) return p;
      q.habit = null; this.kitOut(q);
      p.buddy = q; q.buddy = p;
      p.chat = q.chat = true; // chatting: hands going, nods
      this.peds.push(q);
    } else if (idle && Math.random() < 0.5) p.call = true;
    return p;
  }

  // ---------------- per frame
  // focus: where you are (walker, car, aircraft or camera); agl: height above ground
  // fewer cars and people on a phone, and its far cars nearer
  setQuality(q, { people = 1, cars = 1 } = {}) {
    const low = (navigator.hardwareConcurrency || 4) <= 4;
    this.maxCars = q === 'mobile' || q === 'low' ? 12 : low ? 22 : 52;
    this.few = q === 'mobile' || q === 'low'; // (the weakest phones run on low: they had twice the cars and people of the better ones)
    this.maxPeds = q === 'mobile' || q === 'low' ? 34 : low ? 60 : 130;
    this.maxCross = q === 'mobile' || q === 'low' ? 36 : low ? 60 : q === 'ultra' ? 190 : 165; // (the Scramble's own)
    this.maxCars = Math.round(this.maxCars * cars); this.maxPeds = Math.round(this.maxPeds * people); this.maxCross = Math.round(this.maxCross * people);
    this.lodFar = q === 'mobile' || q === 'low' ? 20 : q === 'high' ? 38 : 44;
  }

  update(dt, focus, agl, lat, lon) {
    this.clock = (this.clock || 0) + dt;
    const on = agl < 260 && this.osm.group.visible;
    if (!on) {
      if (this.on) { this.clear(); this.view.police?.clear(); }
      this.on = false;
      return;
    }
    this.on = true;
    this.group.visible = true;
    dt = Math.min(dt, 0.05);
    this.t = (this.t || 0) + dt;
    const fx = focus.x, fz = focus.z;
    // the region decides the side of the road, the people and the taxis
    this.lht = leftHandTraffic(lat, lon);
    this.sg = lat > 1.15 && lat < 1.48 && lon > 103.6 && lon < 104.1; // (its own fleet and its own crowd, not Tokyo's)
    this.asia = !this.sg && lat > -11 && lat < 46 && lon > 95 && lon < 146;
    this.americas = lon < -30;
    // who's on the street: the city's wardrobe, wrapped up to the live temperature
    const near = (la, lo, r) => Math.hypot(lat - la, (lon - lo) * Math.cos(lat * Math.PI / 180)) < r;
    const city = this.asia ? 'tokyo' : this.americas ? 'nyc' : near(51.5, -0.12, 1.2) || (lat > 49.9 && lat < 59 && lon > -8 && lon < 2) ? 'london' : near(48.86, 2.35, 1.5) || (lat > 42 && lat < 51 && lon > -5 && lon < 8) ? 'paris' : 'other';
    const temp = this.view.info?.wx?.temp;
    if (!this.wardrobe || this.wardrobe.region !== city || (temp != null && Math.abs(temp - this.wardrobe.temp) > 2)) this.wardrobe = { region: city, temp: temp ?? 15 };
    this.taxiCity = Math.hypot(lat - 40.75, lon + 73.98) < 0.3 || Math.hypot(lat - 35.68, lon - 139.75) < 0.5 || this.sg;
    // keep the index current: you moved, tiles came or went, or the origin shifted
    this.idxT -= dt;
    const I = this.idx;
    if (!I || I.org !== this.view.origin || !I.car.length && this.idxT <= 0) { this.buildIndex(fx, fz); this.idxT = 1.5; }
    else if (this.indexing) this.keepIndexing();
    else if (this.idxT <= 0 && ((I.ver !== this.osm.roadVer && (I.ver = this.osm.roadVer, I.of !== this.roadsBy(I.x, I.z))) || Math.hypot(fx - I.x, fz - I.z) > 150)) {
      this.indexing = { org: this.view.origin, run: this.indexSteps(fx, fz) };
      this.idxT = 1.5;
    }
    if ((this.wallT = (this.wallT || 0) - dt) <= 0) { this.wallT = 5; this.walls.clear(); } // (buildings come in after the streets do)
    if (!this.idx.car.length && !this.idx.ped.length) { this.nobody = (this.nobody || 0) + dt; return; }
    const night = this.osm.U.uNight.value;
    const dense = this.denseAt(fx, fz);
    const wantCars = Math.round(this.maxCars * (dense ? 1 : 0.55) * (1 - 0.25 * night));
    // (in the shopping lanes, more people, nearer you: plateau.js crowdAt)
    const crowd = this.osm.plateau?.crowdAt?.(fx, fz) ?? 1;
    this.pedCap = Math.round(this.maxPeds * crowd);
    // (at the Scramble most of them are the crossing's: how many by day, a third fewer at night; the rest, the streets round it)
    const X = this.crossing, own = X.on ? Math.round(this.maxCross * (1 - 0.3 * night)) : 0;
    X.update(dt, fx, fz, Math.round(this.maxCross * (1 - 0.3 * night)));
    if (own) this.pedCap = Math.round(this.pedCap * 0.45) + own;
    const wantPeds = own ? own + Math.round((this.pedCap - own) * (1 - 0.6 * night)) : Math.round(this.pedCap * (dense ? 1 : 0.3) * (1 - 0.6 * night));
    const wx = this.view.info?.wx; this.raining = (wx?.mmh || 0) > 0.15;
    this.wantPeds = wantPeds; // (the drop's loading screen waits for the street to fill: EarthView.loadState)
    // fill up: close by while the street is empty, then further out (where they appear less obviously)
    const live = this.cars.filter((c) => c.live).length, np = this.peds.length;
    for (let i = 0, k = live; i < 4 && k < wantCars; i++, k++) this.spawnCar(fx, fz, live < wantCars * 0.5 ? 15 : 70, 330, live >= wantCars * 0.5);
    for (let i = 0, k = np; i < 8 && k < wantPeds; i++, k++) this.spawnPed(fx, fz, np < wantPeds * 0.5 ? 4 : 45, crowd > 1 ? 100 : 150);
    // (how long there has been nowhere to put anyone, on a glacier or a mountain: the loading screen doesn't wait for them)
    this.nobody = this.peds.length > np || np >= wantPeds * 0.8 ? 0 : (this.nobody || 0) + dt;
    this.signals.me = this.view.walk?.active && this.view.walk.ctrl ? this.view.walk.ctrl.pos : null;
    this.signals.update(dt, this.osm, this.view.origin, true, fx, fz);
    this.thinCourse(fx, fz);
    this.updateCars(dt, fx, fz, night);
    this.updatePeds(dt, fx, fz);
  }

  denseAt(x, z) {
    for (const t of this.osm.tiles.values()) {
      if (!t.mesh) continue;
      const c = t.mesh.position, S = t.S || 2500;
      if (x >= c.x - 50 && x <= c.x + S + 50 && z >= c.z - 50 && z <= c.z + S + 50) return !!t.data.dense; // tiles run east (+x) and south (+z) from their NW corner
    }
    return true;
  }

  updateCars(dt, fx, fz, night) {
    const W = {}, A = {}, drive = this.view.drive, walk = this.view.walk;
    const me = drive.active ? drive.car : null;
    const walker = walk.active && walk.ctrl ? walk.ctrl.pos : null;
    let live = this.cars.filter((c) => c.live);
    this.carTurn = (this.carTurn || 0) + 1;
    const glowK = carGlowNight(night), F = this.flow;
    // what else stands or drives in the road: you, the cars you left in it, the police (as TrafficFlow takes a car)
    const box = (q) => ({ solid: true, live: true, pos: q.pos, yaw: q.yaw, len: q.len || 4.5, hl: (q.len || 4.5) / 2, hw: (q.wid || 1.9) / 2, speed: Math.hypot(q.vel.x, q.vel.z), P: [q.pos.x, q.pos.z, Math.sin(q.yaw), -Math.cos(q.yaw)], vel: q.vel });
    const near = (q) => Math.hypot(q.pos.x - fx, q.pos.z - fz) < 420, cops = (this.view.police?.cops || []).filter(near);
    const left = (drive.parked || []).filter((q) => !q.spec.boat && near(q)).map(box), solid = [...(me ? [box(me)] : []), ...cops.map(box), ...left];
    const sirens = me?.spec.siren && Math.abs(me.speed) > 6 ? [...cops, me] : cops;
    const someone = (c, p, r) => {
      if (Math.abs(p.x - c.pos.x) > 45 || Math.abs(p.z - c.pos.z) > 45) return;
      const g = F.reach(c, p.x, p.z, 1, 0, 0.3, 0.3, r);
      if (g < Infinity && level(p.y, c.pos.y + c.tp * g, LEVEL)) F.hold(c, g, 0, 'you');
    };
    for (const c of live) {
      if (!this.resolve(c)) { this.park(c); continue; } // (its road's tile was rebuilt under it: it would stand frozen)
      if (!c.fresh) continue;
      // on the road, facing along it (or not at all, where another stands)
      this.route(c, 0, W);
      c.pos.set(W.x, this.view.groundAtXZ(W.x, W.z) + (this.where(c, A).rise || 0), W.z); c.yaw = Math.atan2(W.dx, -W.dz);
      if (F.blocked(c, W.x, W.z, c.yaw, live.concat(solid)) || this.osm.rail?.crossings?.by(W.x, W.z, 6)) this.park(c);
      else { c.fresh = false; c.placed = true; }
    }
    F.update(dt, live = live.filter((c) => c.live));
    const bodies = live.concat(left), all = live.concat(solid); // (no car drives into one left in the road; you and the police are knocked about: bump)
    const inWay = this.peds.filter((p) => p.flee > 0 || p.down > 0), zebras = this.stationPeople?.busy || [];
    for (const c of live) {
      const dist = Math.hypot(c.pos.x - fx, c.pos.z - fz);
      // too far: recycle
      if (dist > 420) { this.park(c); continue; }
      // ---- what is in our way: the other cars (flow), you, people on the road, a red light. The one that asks for the
      // hardest braking has it
      for (const o of solid) { const g = F.reach(c, o.pos.x, o.pos.z, o.P[2], o.P[3], o.hl, o.hw, 0.3); if (g < Infinity && level(o.pos.y, c.pos.y + c.tp * g, CARS + g * 0.02)) F.hold(c, g, Math.max(0, o.vel.x * c.P[2] + o.vel.z * c.P[3]), o); }
      if (walker) someone(c, walker, 0.7);
      for (const p of inWay) someone(c, p.pos, 0.5);
      // a station's crossing with people on it, or about to be: it waits before it, if it still can (stationPeople.js)
      for (const Z of zebras) {
        const g = F.reach(c, Z.x, Z.z, Math.sin(Z.yaw), -Math.cos(Z.yaw), Z.hl, 2.4, 0.1); if (g < Infinity && g > 0.4 && c.speed * c.speed < 9 * g) F.hold(c, g - 1, 0, 'light');
      }
      // a red light ahead: the stop line is a car standing still
      // (none on an expressway or up on a deck: those are the street's, under it)
      const sd = c.r.cls === 'motorway' || !level(c.pos.y, this.view.groundAtXZ(c.pos.x, c.pos.z), 1.5) ? Infinity : this.signals.stopAhead(c.pos.x, c.pos.z, c.yaw, c.speed, c.queue - c.len, c.stood, c.len);
      c.line = sd;
      // (a level crossing, shut or with no room behind it; on the rails no light stops it, and one that can't get off them
      // is gone once out of sight)
      const LC = this.osm.rail?.crossings, xd = LC?.near.length ? LC.gate(c, live, sd, F) : ((c.onX = null), Infinity);
      if (xd < 80) F.hold(c, xd, 0, 'light');
      c.railT = c.onX ? (c.railT || 0) + (c.speed < 0.5 ? dt : 0) : 0;
      if (c.railT > (c.onX?.on ? 3 : 10) && !this.seen(c.pos.x, c.pos.y, c.pos.z)) { this.park(c); continue; }
      if (sd < 80 && !(c.onX && sd - 1.2 < c.outX)) F.hold(c, sd - 1.2, 0, 'light');
      // ---- the way ahead: how fast the bends let us go, and the end of a dead end
      c.stood = c.speed < 0.3 ? (c.stood || 0) + dt : c.speed > 2 ? 0 : c.stood || 0;
      const T = c.T, turnAt = T.turnAt, turn = T.turn;
      if (T.end < Infinity && !T.under) F.hold(c, T.end - 1, 0, 'end');
      // (a one-way road that ends on the map: gone, once out of sight. It never came to the very end: it stopped short of
      // it for good, and the queue behind it grew back on to the highway)
      if (T.end < 9 && !T.under && c.stood > 1.5 && dist > 60 && !this.seen(c.pos.x, c.pos.y, c.pos.z)) { this.park(c); continue; }
      // ---- a lane that goes better, a way round what stands there, room for a siren (each car asks a few times a second)
      const way = sirens.length ? makeWay(this, c, sirens, level) : Infinity;
      if (((this.carTurn + c.uid) & 7) === 0) { if (way === Infinity) changeLane(this, F, c, all, level); goRound(this, F, c, all, level); }
      let vCap = Math.min(c.vmax, way), px = T.dx[0], pz = T.dz[0], ps = 0;
      for (const s of BENDS) {
        const q = Math.round(s / c.ds);
        if (q >= T.n) break;
        const da = Math.acos(THREE.MathUtils.clamp(px * T.dx[q] + pz * T.dz[q], -1, 1));
        if (da > 0.04) {
          // the bend's radius over that stretch → the speed it can be taken at (sideways LAT_G), and how fast we may
          // still be going this far before it, braking comfortably
          const R = Math.max(3, (s - ps) / da), vc = Math.max(3, Math.sqrt(LAT_G * R));
          vCap = Math.min(vCap, Math.sqrt(vc * vc + 2 * IDM.b * Math.max(0, ps - 2)));
        }
        px = T.dx[q]; pz = T.dz[q]; ps = s;
      }
      c.turning = turnAt >= 0 && turnAt < 30;
      // ---- free road, bends and whatever is ahead → acceleration
      const v = c.speed, a = c.heavy ? IDM.aHeavy : IDM.a, v0 = Math.max(1, Math.min(c.vmax, vCap));
      const acc = c.stun > 0 ? -6 : Math.max(-8, Math.max(a * (1 - (v / v0) ** 4), -3.5) + (c.press < Infinity ? c.press : 0));
      c.stun -= dt;
      if (c.side !== c.sideTo) { const d = c.sideTo - c.side; c.side += Math.sign(d) * Math.min(Math.abs(d), (c.speed * dt * Math.max(1, Math.abs(d))) / (c.sideL || 4)); if (Math.abs(c.sideTo - c.side) < 0.02) c.side = c.sideTo; } else { c.blink = 0; if (!c.sideTo) c.sideL = 4; }
      c.acc += (acc - c.acc) * Math.min(1, dt * 4); // (no jerk: pedals are pressed, not flicked)
      c.speed = Math.max(0, v + c.acc * dt);
      if (c.speed === 0 && c.acc < 0) c.acc = 0;
      // ---- steer: pure pursuit of a point on the way a little ahead (corners are driven round, not snapped to)
      const Ld = Math.max(5, 3 + c.speed * 1.1); // (further ahead at speed: lane shifts are eased over a longer way)
      this.route(c, Ld, W);
      const tx = W.x - c.pos.x, tz = W.z - c.pos.z, td = Math.hypot(tx, tz) || 1;
      const alpha = Math.atan2(Math.sin(Math.atan2(tx, -tz) - c.yaw), Math.cos(Math.atan2(tx, -tz) - c.yaw));
      // its tightest turn: the lock, and at speed no more than a firm sideways pull (if the way bends harder than
      // that, the car brakes for it below)
      const kMax = Math.min(1 / Math.max(4.2, c.len * 1.05), 4 / Math.max(1, c.speed * c.speed));
      const want = (2 * Math.sin(alpha)) / td, curv = THREE.MathUtils.clamp(want, -kMax, kMax);
      if (Math.abs(want) * c.speed * c.speed > LAT_G * 1.3) c.acc = Math.min(c.acc, -2.5);
      // (whatever the pedals came to: never into another car. Where its tail would swing into one beside it, straight on)
      let jam = c.jam;
      if (c.speed > 0 || c.shove.lengthSq() > 1e-4) for (const turn of curv ? STEER : NO_STEER) {
        const yaw = c.yaw + c.speed * curv * dt * turn, x = c.pos.x + Math.sin(yaw) * c.speed * dt + c.shove.x * dt * 2, z = c.pos.z - Math.cos(yaw) * c.speed * dt + c.shove.z * dt * 2;
        if ((jam = F.blocked(c, x, z, yaw, bodies))) continue;
        c.yaw = yaw; c.pos.x = x; c.pos.z = z;
        break;
      }
      if (c.back > 0) { // (a step back, to have the room to go round: TrafficFlow)
        const d = Math.min(c.back, 0.9 * dt), x = c.pos.x - Math.sin(c.yaw) * d, z = c.pos.z + Math.cos(c.yaw) * d;
        if (F.blocked(c, x, z, c.yaw, bodies)) c.back = 0; else { c.back -= d; c.pos.x = x; c.pos.z = z; }
        c.speed = 0; jam = null;
      }
      if ((c.jam = jam)) { c.speed = 0; c.acc = 0; c.shove.set(0, 0, 0); }
      c.shove.multiplyScalar(Math.exp(-dt * 2));
      c.steer += (curv - c.steer) * Math.min(1, dt * 6);
      // keep its place on the way level with the car (a bend driven inside the line is shorter than the line)
      this.route(c, 0, W);
      const ex = c.pos.x - W.x, ez = c.pos.z - W.z, along = ex * W.dx + ez * W.dz;
      // (always on by a little: with the point it steers for standing inside its tightest circle, a car drove round and round it)
      if (!this.step(c, Math.max(jam ? 0 : c.speed * dt * 0.35, c.speed * dt + along * Math.min(1, dt * 3)))) {
        if (this.under(c.r, c.v + c.dir) || this.under(c.r, c.v)) { this.park(c); continue; } // gone, in the dark of a tunnel's mouth
        if (dist > 90 && !this.seen(c.pos.x, c.pos.y, c.pos.z)) { this.park(c); continue; } // a one-way dead end: gone, once out of sight
        c.speed = 0;
      }
      if (Math.hypot(ex, ez) > 6 && !F.blocked(c, c.pos.x - ex * dt, c.pos.z - ez * dt, c.yaw, bodies)) { c.pos.x -= ex * dt; c.pos.z -= ez * dt; } // (knocked off its line: back to it)
      const placed = c.placed;
      c.placed = false;
      // on the road as it is drawn (the ribbon is draped on its own vertices, up to a metre off the terrain between
      // them, and a deck rides on smoothed ground): the estimate picks the level, the drawn surface the height
      this.where(c, W);
      const rise = this.riseNear(W, c.pos.x, c.pos.z), deck = this.deckNear(c, W);
      const mway = c.r.cls === 'motorway' && this.osm.plateau;
      const zoned = this.osm.plateau?.inside(c.pos.x, c.pos.z);
      const y0 = c.pos.y, surf = (x, z) => {
        if (c.r.tunnel) { const y = this.osm.roadTunnels.on(x, z, this.view.groundAtXZ(x, z) + ROAD_LIFT + rise + 1, 1.5); if (y) return y.y; }
        const d = mway ? mway.expressAt(x, z) : null; // (a surveyed expressway: its own deck)
        const e = deck ? deck(x, z) : this.view.groundAtXZ(x, z) + ROAD_LIFT + rise;
        if (d != null && (!c.r.link || Math.abs(d - e) < 4 || (!placed && Math.abs(d - y0) < 1.5))) return d + 0.02; // (a slip road's foot lies under that deck: its cars jumped 9 m up, and down again)
        if (zoned) return this.osm.plateau.levelAt(x, z, e + 0.9) ?? this.view.groundAtXZ(x, z) + 0.02; // (the survey's own deck or street)
        const y = this.osm.streetAt(x, z, e + 1.2, e);
        return y == null ? e : y;
      };
      c.pos.y = surf(c.pos.x, c.pos.z);
      // sit on the slope: nose up or down a hill and leaning with the camber, like the player's car (level, the
      // wheels sank into the road going uphill and floated off it going down)
      // (a car further off feels it out every fourth frame, in turn: four more looks at the ground each)
      if (dist < 60 || placed || ((this.carTurn + c.id4) & 3) === 0) {
        const ax = Math.sin(c.yaw), az = -Math.cos(c.yaw), hl = (c.len || 4.4) * 0.38, hw = 0.8;
        const near = dist < 140; // (close by: the drawn surface; far off, the terrain will do)
        const gh = near ? surf : (x, z) => this.view.groundAtXZ(x, z);
        const pT = Math.atan2(gh(c.pos.x + ax * hl, c.pos.z + az * hl) - gh(c.pos.x - ax * hl, c.pos.z - az * hl) + (near ? 0 : W.climb * 2 * hl * Math.sign(W.dx * ax + W.dz * az || 1)), 2 * hl);
        const rT = Math.atan2(gh(c.pos.x - az * hw, c.pos.z + ax * hw) - gh(c.pos.x + az * hw, c.pos.z - ax * hw), 2 * hw) * 0.7;
        const kt = placed ? 1 : 1 - Math.exp(-dt * (dist < 60 ? 10 : 40)), most = (v, m) => Math.max(-m, Math.min(m, v));
        // (no road is steeper than the steepest street there is, or leans like a roof: where one wheel felt another level,
        // a deck beside the street, a bus stood on its nose)
        c.pitch = (c.pitch || 0) + (most(pT, 0.33) - (c.pitch || 0)) * kt; c.roll = (c.roll || 0) + (most(rT, 0.1) - (c.roll || 0)) * kt;
      }
      c.group.position.copy(c.pos);
      c.group.rotation.set(c.pitch, -c.yaw, c.roll, 'YXZ');
      const braking = c.acc < -0.7 || (c.speed < 0.3 && c.stopNow < 12);
      if (c.rig) {
        if (c.rig.lod) c.rig.lod(dist > (c.rig.isFar ? 0.85 : 1) * this.lodFar); // (the far car past this)
        // the body: dips its nose braking, squats pulling away, leans out of a bend
        const B = c.rig.body;
        if (B) {
          B.rotation.x += (THREE.MathUtils.clamp(c.acc * 0.0065, -0.035, 0.02) - B.rotation.x) * Math.min(1, dt * 5);
          B.rotation.z += (THREE.MathUtils.clamp(c.steer * c.speed * c.speed * 0.0016, -0.035, 0.035) - B.rotation.z) * Math.min(1, dt * 5);
        }
        const wb = c.len * 0.6, R0 = c.rig.wheels[0]?.R || 0.33;
        c.rig.spin -= (c.speed / R0) * dt;
        for (const w of c.rig.wheels) {
          w.node.rotation.x = c.rig.spin;
          if (w.front) w.node.rotation.y = THREE.MathUtils.clamp(-Math.atan(c.steer * wb), -0.6, 0.6);
          if (w.hold) w.hold.rotation.y = w.node.rotation.y; // (calipers, forks: steered, not spun)
        }
      }
      // ---- lamps: headlights after dark, brake lights, the indicator before a turn
      const lit = night > 0.35;
      for (const b of c.lights) b.visible = lit || (braking && b.material === this.lightMat.tail);
      const blinkOn = (this.t * 1.5 + c.temper * 3) % 1 < 0.5;
      const signal = turnAt >= 0 && turnAt < 38 && turn !== 2 ? turn : c.blink || 0;
      if (c.rig) {
        const L = c.rig.lights;
        const own = c.rig.synth; // (lamps the game added: dark by day, over the model's painted ones)
        if (L.head) L.head.emissiveIntensity = lit ? 2.4 : own?.has('head') ? 0 : 0.3;
        if (L.brake) L.brake.emissiveIntensity = braking ? 2.6 : lit ? 0.9 : own?.has('brake') ? 0 : 0.04;
        if (L.indL) L.indL.emissiveIntensity = signal < 0 && blinkOn ? 2.4 : 0;
        if (L.indR) L.indR.emissiveIntensity = signal > 0 && blinkOn ? 2.4 : 0;
        if (L.sign) L.sign.emissiveIntensity = lit ? 1.6 : 0.5;
        if (c.blues) { const ph = (this.t * 2.2 + c.temper * 7) % 1; if (L.beaconR) L.beaconR.emissiveIntensity = ph < 0.1 ? 4 : 0.2; if (L.beaconB) L.beaconB.emissiveIntensity = ph > 0.5 && ph < 0.6 ? 4 : 0.2; }
        c.rig.shine?.();
      }
      updateCarGlow(c, glowK, braking, dist);
      if (me) this.bump(me, c);
    }
  }

  // the bodies kept for the next car to appear, and the walls people had felt out (the city is being left)
  letCarsGo() { for (const c of this.cars) this.group.remove(c.group); this.cars.length = 0; this.walls.clear(); }
  park(c) { c.live = false; c.group.visible = false; c.fresh = true; }

  // something frightening at (x, z): the people around run away, scream, cower, or get their phones out
  panic(x, z, r = 20, skip = null, y = null) {
    let n = 0;
    for (const p of this.peds) {
      if (p === skip || p.down > 0 || (p.scared || 0) > 0) continue;
      const rx = p.pos.x - x, rz = p.pos.z - z, d = Math.hypot(rx, rz);
      if (d > r || !level(y, p.pos.y)) continue;
      const k = Math.random();
      p.srcX = x; p.srcZ = z;
      if (k < 0.55 || d < 4) {
        p.flee = 2.5 + Math.random() * 2.5; p.fleeX = rx / (d || 1); p.fleeZ = rz / (d || 1);
        p.scared = p.flee + 2;
      } else if (k < 0.75) { p.cower = 2.5 + Math.random() * 2.5; p.scared = p.cower + 2; }
      else if (k < 0.88) { p.film = 4 + Math.random() * 4; p.scared = p.film + 3; }
      else { p.point = 3 + Math.random() * 3; p.scared = p.point + 2; } // pointing it out to everyone
      if (n++ < 3 && Math.random() < 0.6) setTimeout(() => audio.scream(0.5 + Math.random() * 0.5), Math.random() * 500);
    }
  }
  // something worth cheering (a crew cleared, a race won): people near (x, z) stop, face it and cheer
  cheer(x, z, r = 40) {
    for (const p of this.peds) {
      if (p.down > 0 || p.flee > 0) continue;
      const d = Math.hypot(p.pos.x - x, p.pos.z - z);
      if (d > r || Math.random() < 0.25) continue;
      p.cheer = 2.5 + Math.random() * 2.5; p.cower = p.film = 0; p.scared = 0;
      p.srcX = x; p.srcZ = z;
    }
  }
  // someone tearing past, or with a blade out: a few of those close by get their phones up for it, or point
  notice(p, walker, dt) {
    if (!walker || p.scared > 0 || p.at?.fixed != null || p.crossing) return;
    const W = this.view.walk, v = W.ctrl?.vel, fast = v ? Math.hypot(v.x, v.z) > 6.5 || v.y < -9 : false, armed = W.sword?.drawnT > 0;
    if (!fast && !armed) return;
    const x = walker.x - p.pos.x, z = walker.z - p.pos.z, d = Math.hypot(x, z);
    if (d > 11 || d < 1.5 || Math.random() > dt * (fast ? 0.5 : 0.12)) return;
    p.srcX = walker.x; p.srcZ = walker.z;
    if (Math.random() < 0.6) { p.film = 3 + Math.random() * 3; p.scared = p.film + 8; } else { p.point = 1.6 + Math.random(); p.scared = p.point + 8; }
  }
  // someone walking with a friend: beside them, on whichever side there is room for it; behind them where there is none
  keepUp(p, dt) {
    const o = p.with, W = p.wW ||= {};
    if (o?.at) { p.with = o.with = null; p.beside = o.beside = 0; p.chat = false; p.free = undefined; return false; } // (gone ahead on to the square: found again there)
    if (!o || o.down > 0 || o.flee > 0 || p.flee > 0 || p.down > 0 || o.gone || (o.pos.x - p.pos.x) ** 2 + (o.pos.z - p.pos.z) ** 2 > 64) { if (o) this.part(p); return false; }
    p.r = o.r; p.v = o.v; p.dir = o.dir; p.t = o.t; p.side = o.side; p.off = o.off; p.speed = o.speed; p.up = o.up;
    if ((p.wingT = (p.wingT ?? 0) - dt) <= 0) {
      p.wingT = 0.5; this.where(o, W); const f = o.free ?? o.off * o.side, y = this.view.standAtXZ(o.pos.x, o.pos.z, o.pos.y);
      const room = (w) => { for (const a of [0, 1.4]) { const x = W.x + W.dx * a - W.dz * (f + w), z = W.z + W.dz * a + W.dx * (f + w); if (this.laneAt(x, z, p.up ?? W.rise) > 1 || this.wallIn(x, z, y, 0.32)) return false; } return true; };
      const w = p.wing || (f > 0 ? 0.72 : -0.72); p.wing = room(w) ? w : room(-w) ? -w : 0;
    }
    p.free = (o.free ?? o.off * o.side) + p.wing;
    const s = Math.sign(p.wing); p.beside = s; o.beside = -s; // (p on the right of o: o turns right, which is minus)
    return true;
  }
  // nobody walks through anybody: a step aside for whoever is in the way (the wall and kerb checks still have the last word)
  giveWay(p, i, W, dt) {
    if ((this.pedTurn + i) % 3 === 0 || p.near?.gone) { p.near = null; let b = 0.8 * 0.8; for (const q of this.peds) { if (q === p || q.fresh || q.down > 0) continue; const x = q.pos.x - p.pos.x, z = q.pos.z - p.pos.z, d = x * x + z * z; if (d < b && Math.abs(q.pos.y - p.pos.y) < 1.5) { b = d; p.near = q; } } }
    const q = p.near; if (!q) return;
    const x = p.pos.x - q.pos.x, z = p.pos.z - q.pos.z, d = Math.hypot(x, z), least = q === p.with || q.with === p ? 0.5 : 0.62; if (d >= least) return;
    const side = x * -W.dz + z * W.dx, s = Math.abs(side) > 0.03 ? Math.sign(side) : p.phase % 2 < 1 ? 1 : -1, f = (least - d) * Math.min(1, dt * 7);
    p.push.x -= W.dz * s * f; p.push.z += W.dx * s * f; // (sideways to the way they walk)
  }
  lose(i) { const p = this.peds[i]; p.gone = true; this.peds.splice(i, 1); } // (gone: whoever walked with them walks on alone)
  part(p) { const o = p.with || p.friend; for (const q of [p, o]) if (q) { q.with = q.friend = q.buddy = null; q.chat = false; q.beside = 0; q.free = undefined; } }
  // the arms, head and phone for whatever moment someone is in (chars/pedActs.js; fighters and job people pose their own)
  moment(p, t) { momentOf(p, t, this.you); }
  // standing people within r of (x, z): who would see a crime there
  witnesses(x, z, y = null, r = 30) {
    let n = 0;
    for (const p of this.peds) if (p.down <= 0 && level(y, p.pos.y) && Math.hypot(p.pos.x - x, p.pos.z - z) < r) n++;
    return n;
  }
  // the nearest moving traffic car within r of (x, z)
  nearestTraffic(x, z, r = 4, y = null) {
    let best = null, bd = r;
    for (const c of this.cars) {
      if (!c.live || !level(y, c.pos.y)) continue;
      const d = Math.hypot(c.pos.x - x, c.pos.z - z) - c.len * 0.25;
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }
  // a carjacking: the traffic car leaves the traffic (you take it over) and its driver runs off screaming
  yank(c) {
    const paint = c.rig?.paint?.color.getHex();
    this.park(c);
    const lx = -Math.cos(c.yaw), lz = -Math.sin(c.yaw), side = this.lht ? -1 : 1;
    const e = this.spawnSpot(this.idx.ped, c.pos.x, c.pos.z, 0, 40, () => true);
    if (e && this.peds.length < this.maxPeds) {
      const p = {
        r: e.r, v: e.v, dir: 1, t: 0, side: 0, off: 0, speed: 1.4, scale: rand(0.92, 1.06), phase: 0, idle: false,
        pos: new THREE.Vector3(c.pos.x + lx * side * 1.4, c.pos.y, c.pos.z + lz * side * 1.4), yaw: c.yaw, fresh: false,
        push: new THREE.Vector3(), down: 0, fly: new THREE.Vector3(), spin: 0, look: randomLook(this.wardrobe),
      };
      this.pickSide(p, false);
      this.peds.push(p);
      // where the road puts them, the push carries them from the door: they run off from there
      const W = {}; this.resolve(p); this.where(p, W);
      p.push.set(p.pos.x - W.x, 0, p.pos.z - W.z);
      p.flee = 5; p.fleeX = lx * side; p.fleeZ = lz * side; p.scared = 9;
    }
    audio.scream(1);
    this.panic(c.pos.x, c.pos.z, 16, null, c.pos.y);
    return { type: c.type, model: c.model, paint, pos: c.pos.clone(), yaw: c.yaw };
  }

  // your car against a traffic car: three circles each
  bump(me, c, npc = false) {
    if (!level(me.pos.y, c.pos.y, CARS)) return;
    const R = me.spec?.board ? 1.3 : 2; // (how near their middles come: a car's half width each, a board's is next to nothing)
    const mf = [Math.sin(me.yaw), -Math.cos(me.yaw)], cf = [Math.sin(c.yaw), -Math.cos(c.yaw)];
    for (const a of [-0.3, 0, 0.3]) for (const b of [-0.3, 0, 0.3]) {
      const ax = me.pos.x + mf[0] * me.len * a, az = me.pos.z + mf[1] * me.len * a;
      const bx = c.pos.x + cf[0] * c.len * b, bz = c.pos.z + cf[1] * c.len * b;
      let nx = ax - bx, nz = az - bz;
      const d = Math.hypot(nx, nz);
      if (d >= R || d < 1e-4) continue;
      nx /= d; nz /= d;
      const push = R - d;
      me.pos.x += nx * push * 0.7; me.pos.z += nz * push * 0.7;
      c.shove.x -= nx * push * 0.3; c.shove.z -= nz * push * 0.3;
      const vn = me.vel.x * nx + me.vel.z * nz;
      if (vn < 0) {
        me.vel.x -= 1.4 * vn * nx; me.vel.z -= 1.4 * vn * nz; me.vel.multiplyScalar(0.8);
        if (-vn > 4 && !npc) {
          me.crash = Math.min(1, -vn / 20); haptic(-vn > 12 ? 'heavy' : 'medium'); c.shove.x -= nx * -vn * 0.15; c.shove.z -= nz * -vn * 0.15;
          if (c.type === 'police' && Math.abs(me.inThrottle || 0) > 0.1) this.view.police?.crime('cop', c.pos.x, c.pos.z, c.pos.y); // (not when shoved into one)
          if (-vn > 9) this.panic(c.pos.x, c.pos.z, 22, null, c.pos.y);
        }
        c.stun = Math.max(c.stun, npc ? 1.2 : 3 + Math.min(5, -vn * 0.3)); // (one the police brush past drives on sooner)
        c.speed = 0;
      }
      me.sync();
    }
  }

  // so near the lens that they would be nothing but a shoulder over the whole picture
  inLens(p) { const C = this.view.camera.position; return (C.x - p.pos.x) ** 2 + (C.z - p.pos.z) ** 2 < 1.5 && C.y < p.pos.y + 2.6; }

  updatePeds(dt0, fx, fz) {
    const W = {}, drive = this.view.drive, walk = this.view.walk;
    const me = drive.active ? drive.car : null;
    const walker = walk.active && walk.ctrl ? walk.ctrl.pos : null;
    this.you = walker || me?.pos || null; // (whom they may glance at)
    const R = this.people;
    this.pedTurn = (this.pedTurn || 0) + 1;
    this.dolls.begin();
    R.begin();
    for (let i = this.peds.length - 1; i >= 0; i--) {
      const p = this.peds[i];
      p.umb = this.raining ? p.brolly : null;
      if (!p.at && this.crossing.on && !p.fresh && this.crossing.owns(p.pos.x, p.pos.z)) { // (walked in from a street round it: the crossing's now, if it has room)
        if (this.crossing.count < this.maxCross * 1.1) { const f = p.friend?.at; this.crossing.adopt(p, f && !p.friend.gone && !f.i ? f.team : undefined); this.crossing.count++; } else if (p.down <= 0 && !p.turned) { p.turned = 6; p.dir = -p.dir; p.v -= p.dir; p.t = Math.max(0, segLen(p.r.pts, p.v, p.dir) - p.t); p.side = -p.side; p.free = undefined; }
      }
      if (p.turned) p.turned = Math.max(0, p.turned - dt0);
      if (p.at && !this.crossing.on) { this.lose(i); continue; }
      if (!p.at && !this.resolve(p)) continue;
      if (Math.hypot(p.pos.x - fx, p.pos.z - fz) > 190 && !p.fresh) { this.lose(i); continue; }
      // (people further off take their steps every other frame, two at a time, half of them in each: at that distance a
      // step is less than a pixel)
      let dt = dt0;
      if (!p.fresh && !(p.down > 0) && !(p.flee > 0) && (p.pos.x - fx) ** 2 + (p.pos.z - fz) ** 2 > 625) {
        p.half ??= this.halfN = ((this.halfN || 0) + 1) % 6;
        const every = this.few || (p.pos.x - fx) ** 2 + (p.pos.z - fz) ** 2 > 3600 ? 3 : 2; // (a third of them past sixty metres, and on a phone)
        if ((this.pedTurn + p.half) % every && (p.owed || 0) < 0.12) { p.owed = (p.owed || 0) + dt0; if (!this.inLens(p)) R.draw(p); continue; }
      }
      if (p.owed) { dt += p.owed; p.owed = 0; }
      if (p.down > 0) {
        // knocked down: they fall, land, lie there and get up
        if (p.rag) {
          if (me && Math.abs(me.speed) > 3 && p.rag.state === 'rise' && level(me.pos.y, p.pos.y) && ranInto(me, p.pos, 0.3)) this.dolls.start(p, me); // (hit again, half up)
          const on = p.rag.step(dt);
          if (p.rag.gone) { this.dolls.end(p.rag); this.lose(i); continue; }
          if (on && R.near.slots.get(p.look)?.fig === p.rag.fig) { if (!this.osm.plateau?.below(p.pos.x, p.pos.z, p.pos.y)) { R.draw(p); continue; } } else p.down = 0;
        } else {
          // (too many at once, or their figure not in yet: a plain fall, tipped over the way they were pushed)
          p.down -= dt;
          p.fly.y -= 9.81 * dt;
          p.pos.addScaledVector(p.fly, dt);
          if (this.wallIn(p.pos.x, p.pos.z, p.pos.y, 0.2)) { p.pos.x -= p.fly.x * dt; p.pos.z -= p.fly.z * dt; p.fly.x = p.fly.z = 0; }
          const g = this.view.standAtXZ(p.pos.x, p.pos.z, p.pos.y), flat = (Math.PI / 2) * (p.tip || 1);
          if (p.pos.y <= g) { p.pos.y = g; p.fly.multiplyScalar(0.4); p.fly.y = 0; }
          p.spin = p.down < 0.7 ? flat * Math.max(0, p.down / 0.7) : flat * Math.min(1, Math.abs(p.spin / flat) + dt * 3.5);
        }
        if (p.down <= 0) { if (p.rag) this.dolls.end(p.rag); p.down = 0; p.push.set(p.pos.x, 0, p.pos.z); p.spin = 0; p.back = true; if (p.at) { p.at.lost = true; p.at.fixed = null; } }
      } else {
        // a car bearing down: jump clear; your car arriving at speed: knocked over
        if (me && Math.abs(me.speed) > 3 && level(me.pos.y, p.pos.y)) {
          const rx = p.pos.x - me.pos.x, rz = p.pos.z - me.pos.z, d = Math.hypot(rx, rz);
          const sp = Math.abs(me.speed);
          if (ranInto(me, p.pos, 0.3)) {
            p.down = 4; p.fly.set(me.vel.x * 0.7 + (rx / (d || 1)) * 2, 2 + sp * 0.12, me.vel.z * 0.7 + (rz / (d || 1)) * 2);
            p.spin = 0; p.tip = Math.sin(p.yaw) * p.fly.x - Math.cos(p.yaw) * p.fly.z < 0 ? -1 : 1; haptic('medium');
            p.cower = p.film = p.cheer = p.point = p.flee = 0;
            audio.scream(1);
            this.panic(p.pos.x, p.pos.z, 26, p, p.pos.y);
            this.view.police?.crime('ped', p.pos.x, p.pos.z, p.pos.y);
            this.dolls.start(p, me);
          } else if (d < 9 + sp * 0.4 && p.flee <= 0) {
            const vx = me.vel.x / sp, vz = me.vel.z / sp, along = rx * vx + rz * vz;
            const lat = rx * -vz + rz * vx;
            if (along > 0 && Math.abs(lat) < 2.5) { p.flee = 1.6; p.fleeX = -vz * Math.sign(lat || 1); p.fleeZ = vx * Math.sign(lat || 1); }
          }
        }
        this.notice(p, walker, dt);
        const run = p.flee > 0;
        p.flee -= dt; p.scared = (p.scared || 0) - dt;
        if (p.cower > 0) p.cower -= dt;
        if (p.film > 0) p.film -= dt;
        if (p.cheer > 0) p.cheer -= dt;
        if (p.point > 0) p.point -= dt;
        if (p.at) {
          this.crossing.step(p, dt, walker, me);
          // (its height: every frame close by, every third further off)
          if ((this.pedTurn + i) % 3 === 0 || (p.pos.x - fx) ** 2 + (p.pos.z - fz) ** 2 < 400) p.gy = this.view.standAtXZ(p.pos.x, p.pos.z, p.pos.y);
          if (p.gy != null) p.pos.y += (p.gy - p.pos.y) * (1 - Math.exp(-dt * 14));
          p.phase += dt * p.gait * 5.8;
          this.moment(p, this.clock);
          if (!this.inLens(p)) R.draw(p); // (nobody's hair over the whole picture)
          continue;
        }
        if (p.idle && this.osm.rail?.crossings?.onRails(p.pos.x, p.pos.z)) { p.idle = p.chat = p.call = false; p.speed = 1.3; p.buddy = null; } // (nobody stands about on a level crossing)
        const still = !run && (p.stop > 0 || p.with?.stop > 0 || p.cower > 0 || p.film > 0 || p.cheer > 0 || p.point > 0 || this.osm.rail?.crossings?.shut(p.pos.x, p.pos.z, Math.sin(p.yaw), -Math.cos(p.yaw)));
        const speed = run ? 4.2 : p.speed * (p.act === 'text' ? 0.82 : 1) * (p.look?.old ? 0.8 : 1); // (slower with their eyes on a phone)
        // (not while it is still on its way over to its line, over a crossing or round a wall)
        const along = p.with ? this.keepUp(p, dt) : false;
        if (((!p.idle && !still) || run) && !(p.lag > 1.2) && !along) { const r0 = p.r, d0 = p.dir; this.advance(p, (run ? p.speed : speed) * dt, false); if (p.r !== r0 || p.dir !== d0) { p.free = undefined; p.lookT = 0; } }
        this.where(p, W);
        // the strip that is free here and just ahead, looked for a few times a second
        if ((p.lookT = (p.lookT ?? Math.random() * 0.4) - dt) <= 0 && !p.idle && !along) {
          p.lookT = 0.4;
          if (!p.fresh) p.up = p.pos.y - this.view.groundAtXZ(p.pos.x, p.pos.z); // (how high over the ground they really are: beside a ramp, not on it)
          const o = this.freeOff(p, W.x + W.dx * 1.2, W.z + W.dz * 1.2, W.dx, W.dz);
          if (o == null) { p.dir = -p.dir; p.v -= p.dir; p.t = Math.max(0, W.len - p.t); p.side = -p.side; p.free = undefined; this.where(p, W); } // (walled in: back the way it came)
          else p.free = o;
        }
        const off = p.idle ? p.off * p.side : p.free ?? p.off * p.side;
        let tx = W.x - W.dz * off, tz = W.z + W.dx * off;
        // (no room beside their friend: a step behind them)
        if (along && !p.wing) { const o = p.with; tx = o.pos.x - Math.sin(o.yaw) * 0.95; tz = o.pos.z + Math.cos(o.yaw) * 0.95; }
        if (!p.idle && !run && !p.fresh) this.giveWay(p, i, W, dt);
        if (run) { p.push.x += p.fleeX * 4.2 * dt; p.push.z += p.fleeZ * 4.2 * dt; }
        // step round you
        if (walker) {
          const rx = p.pos.x - walker.x, rz = p.pos.z - walker.z, d = Math.hypot(rx, rz);
          if (d < 0.9 && d > 1e-3) { p.push.x += (rx / d) * (0.9 - d); p.push.z += (rz / d) * (0.9 - d); }
          // and out of the line from the camera to you
          const C = this.view.camera.position, lx = walker.x - C.x, lz = walker.z - C.z, L = Math.hypot(lx, lz);
          if (d < 9 && L > 0.5 && L < 9 && Math.abs(C.y - p.pos.y) < 3) {
            const t = Math.max(0, ((p.pos.x - C.x) * lx + (p.pos.z - C.z) * lz) / (L * L));
            if (t < 1) { const qx = p.pos.x - C.x - lx * t, qz = p.pos.z - C.z - lz * t, q = Math.hypot(qx, qz); if (q < 1 && q > 1e-3) { const f = (1 - q) * Math.min(1, dt * 6); p.push.x += (qx / q) * f; p.push.z += (qz / q) * f; } }
          }
        }
        if (p.back) { p.push.set(0, 0, 0); p.back = false; p.home = true; } // getting back to the pavement after a fall: on foot, however far they were thrown
        p.push.multiplyScalar(Math.exp(-dt * (run ? 0.3 : 0.8)));
        tx += p.push.x; tz += p.push.z;
        const yawT = run ? Math.atan2(p.fleeX, -p.fleeZ) : p.film > 0 || p.cheer > 0 || p.point > 0 ? Math.atan2(p.srcX - p.pos.x, -(p.srcZ - p.pos.z)) : still ? p.yaw : p.idle ? (p.buddy && !p.buddy.gone && p.buddy.down <= 0 ? Math.atan2(p.buddy.pos.x - p.pos.x, -(p.buddy.pos.z - p.pos.z)) : p.yaw) : Math.atan2(W.dx, -W.dz);
        if (p.fresh && this.wallIn(tx, tz, this.view.groundAtXZ(tx, tz) + 0.3, 0.25)) { this.lose(i); continue; }
        if (p.fresh) { p.pos.set(tx, this.view.groundAtXZ(tx, tz) + 0.3, tz); p.yaw = yawT; p.fresh = false; }
        else {
          // at a walk, or a run: eased straight to its line it slid across the junctions
          const k = 1 - Math.exp(-dt * 8), ox = tx - p.pos.x, oz = tz - p.pos.z, d = Math.hypot(ox, oz);
          const st = Math.min(d * k, Math.max(run ? 6 : p.speed * 1.5, 1.6) * dt + Math.hypot(p.push.x, p.push.z) * 0.1);
          let nx = p.pos.x + (d ? (ox / d) * st : 0), nz = p.pos.z + (d ? (oz / d) * st : 0);
          // off the kerb only at a crossing: on the way to a new line, along the lanes till there is one
          const up = p.up ?? W.rise, kerb = !run && !p.home && st > 0 && this.laneAt(p.pos.x, p.pos.z, up) < 2;
          if (kerb && this.laneAt(nx + (ox / d) * 0.3, nz + (oz / d) * 0.3, up) === 2) {
            const a0 = Math.atan2(oz, ox); let to = null;
            for (const a of p.skirt < 0 ? SKIRT_L : SKIRT_R) { const c = Math.cos(a0 + a), s = Math.sin(a0 + a); if (this.laneAt(p.pos.x + c * (st + 0.3), p.pos.z + s * (st + 0.3), up) < 2) { to = [c, s]; p.skirt = Math.sign(a); break; } }
            nx = p.pos.x + (to ? to[0] * st : 0); nz = p.pos.z + (to ? to[1] * st : 0);
          }
          // a wall stops everybody: along it, never into it
          for (let g = 0; g < 2; g++) {
            const b = this.wallIn(nx, nz, p.pos.y, 0.28);
            if (!b) break;
            const e = nearestEdge(b.poly, nx, nz), s = (insidePoly(b.poly, nx, nz) ? -1 : 1) / (e.d || 1);
            if (e.d < 1e-4) { nx = p.pos.x; nz = p.pos.z; break; }
            nx = e.cx + (nx - e.cx) * s * 0.3; nz = e.cz + (nz - e.cz) * s * 0.3;
          }
          // in the corner of two buildings each pushed them into the other: they stop where they were, and soon turn back
          if (this.wallIn(nx, nz, p.pos.y, 0.05) || (kerb && this.laneAt(nx, nz, up) === 2)) {
            nx = p.pos.x; nz = p.pos.z;
            if ((p.wedge = (p.wedge || 0) + dt) > 0.8 && !p.idle) { p.wedge = 0; p.dir = -p.dir; p.v -= p.dir; p.t = Math.max(0, W.len - p.t); p.side = -p.side; p.free = undefined; p.lookT = 0; }
          } else p.wedge = 0;
          const gone = Math.hypot(nx - p.pos.x, nz - p.pos.z);
          p.pos.x = nx; p.pos.z = nz;
          p.lag = p.idle ? 0 : Math.hypot(tx - nx, tz - nz);
          // held up behind a wall for a while: gone, once you can't see it happen
          if (p.home && p.lag < 1.2) p.home = false;
          p.stuck = p.lag > 1.2 && st > 0 && !(p.home && gone > st * 0.5) ? (p.stuck || 0) + dt : 0;
          if (p.stuck > 14 || (p.stuck > 3 && Math.hypot(nx - fx, nz - fz) > 40)) { this.lose(i); continue; }
          const face = p.lag > 0.8 && !run && !still ? Math.atan2(ox, -oz) : yawT; // (crossing over: the way it goes)
          p.yaw += Math.atan2(Math.sin(face - p.yaw), Math.cos(face - p.yaw)) * (1 - Math.exp(-dt * 6));
        }
        p.pos.y = this.view.standAtXZ(p.pos.x, p.pos.z, p.pos.y); // (the level it is on: under a bridge or up a raised approach)
        p.phase += dt * (p.idle && !run ? 0 : speed * 4.3);
      }
      p.gait = p.down > 0 || p.cower > 0 || p.film > 0 || p.cheer > 0 || p.point > 0 || p.stop > 0 || p.with?.stop > 0 ? 0 : p.flee > 0 ? 2 : p.idle ? 0 : p.speed / 1.35;
      this.moment(p, this.clock);
      if (this.osm.plateau?.below(p.pos.x, p.pos.z, p.pos.y)) { this.lose(i); continue; } // (nobody walks in the expressway's cut or tunnel)
      if (!this.inLens(p)) R.draw(p);
    }
    // people the jobs put on the street (a fare waving at the kerb, a crew, a passenger walking off)
    for (const p of this.view.career?.people || []) if (Math.hypot(p.pos.x - fx, p.pos.z - fz) < 200) R.draw(p);
    for (const c of this.view.fight?.crews || []) for (const p of c.thugs) if (Math.hypot(p.pos.x - fx, p.pos.z - fz) < 200) R.draw(p); // street crews
    for (const p of (this.stationPeople ||= new StationPeople(this)).update(dt0)) R.draw(p); // on the platforms, in the passages, over the crossings
    for (const p of (this.passers ||= new Passers(this)).update(dt0, this.osm.landmarks.items.find((i) => i.L.id === 'shinagawa'))) R.draw(p); // through Shinagawa station
    for (const p of this.view.ride?.crowd() || []) R.draw(p); // the passengers in the train you're riding
    // café tables at real cafés, with people sitting at them
    for (const c of [...this.cafes, ...stretchTables(this.osm, this.wardrobe, this.guests ||= [])]) {
      if (Math.hypot(c.x - fx, c.z - fz) > 160) continue;
      if (!c.own) R.table(c.x, c.y, c.z, c.yaw); // (a hand-set street has its own)
      const ax = Math.cos(c.yaw), az = Math.sin(c.yaw);
      c.diners.forEach((d, k) => {
        if (!d) return;
        const side = k ? 1 : -1;
        d.phase += dt0;
        const sitter = (d.s ||= { pos: new THREE.Vector3(), yaw: 0, scale: 1, gait: 0, sit: 1, phase: 0 });
        sitter.pos.set(c.x + side * 0.62 * ax, c.y, c.z + side * 0.62 * az);
        sitter.yaw = Math.atan2(-side * ax, side * az);
        sitter.look = d.look; sitter.phase = d.phase;
        seated(sitter, this.clock, k, c.diners[1 - k] ? (c.seed ??= Math.random() * 20) : null); // (talking by turns, drinking, or on their phone)
        R.draw(sitter);
      });
    }
    R.end();
  }

  // floating origin moved: everything we placed in scene space moves with it
  shift(dx, dz) {
    this.dolls.shift(dx, dz);
    for (const c of this.cars) { c.pos.x -= dx; c.pos.z -= dz; c.group.position.copy(c.pos); }
    for (const p of this.peds) { p.pos.x -= dx; p.pos.z -= dz; }
    for (const c of this.cafes) { c.x -= dx; c.z -= dz; }
  }

  clear() {
    for (const c of this.cars) this.park(c);
    this.peds.length = 0;
    this.cafes = [];
    this.signals.clear();
    this.crossing.clearAll();
    this.dolls.clear();
    this.people.begin(); this.people.end();
    this.people.near.clear();
    this.group.visible = false;
    this.idx = this.indexing = null;
  }
}
