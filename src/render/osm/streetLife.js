import * as THREE from 'three';
import { onlyShown } from '../liveMatrices.js';
import { vehicleModel, VEHICLE_SPECS } from '../drive/vehicleModels.js';
import { PeopleRenderer, randomLook, quietLook, umbrella, carry } from './streetPeople.js';
import { Crossing } from './crossing.js';
import { insidePoly, nearestEdge } from './streetParkour.js';
import { NearCrowd } from '../chars/npcVrm.js';
import { haptic } from '../../telegram.js';
import { ROAD_LIFT } from './osmLayer.js';
import { TrafficSignals } from './trafficSignals.js';
import { audio } from '../../audio/audio.js';
import { carGlowNight, updateCarGlow } from '../drive/carGlow.js';

// STREET LIFE: traffic on the real roads and people on the real pavements around you.
//
// Everyone moves along OpenStreetMap centrelines (the same ones the roads are drawn from): cars keep to their
// lane on the correct side for the country, follow one-way streets, turn at real junctions, queue behind each
// other and stop for you; people walk the sidewalks and footpaths, stand about, jump out of the way of a car
// coming at them and get knocked flat if you don't brake. Only the ones near you exist: as you move, those left
// behind are recycled ahead.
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
const CELL = 4; // junction hash cell (m)
const _m = new THREE.Matrix4(), _b = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[(Math.random() * a.length) | 0];

// ---------------------------------------------------------------- a body moving along road polylines
// at vertex v heading to v + dir, t metres past v
function segLen(P, v, dir) { const w = v + dir; return Math.hypot(P[w * 2] - P[v * 2], P[w * 2 + 1] - P[v * 2 + 1]); }

const PAINT = [0xffffff, 0xffffff, 0xd8dade, 0x9aa0a8, 0x3a3d42, 0x24262b, 0x8c1c22, 0x1f3e7a, 0x2f4f3f, 0xc9b99a];

// are two heights the same level of the street? (up on a viaduct or down in a tunnel you pass over and under people
// and cars, not into them)
const PATH = [0, 5, 10, 15, 21, 28]; // m ahead of a car: where its way is kept for the others to see (updateCars)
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
    this.setQuality(view.app?.quality);
    this.people = new PeopleRenderer(this.osm.U, this.osm.props.ramp, this.group, 260); // (130 walkers, up to 1.7x in the shopping lanes, and the café sitters)
    this.people.near = new NearCrowd(view, this.group); // the nearest few, drawn with the game's own VRM characters
    this.cafes = [];
    this.lightMat = { head: new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.6, 3.8) }), tail: new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.25, 0.2) }) };
    this.lightGeo = new THREE.BoxGeometry(0.32, 0.12, 0.05);
    this.signals = new TrafficSignals(this.group); // junction phases, lit lamps, stop lines
    this.crossing = new Crossing(this); // the Scramble's own crowd
    this.signals.walkers = this.crossing.out;
    this.signals.cars = this.cars;
  }

  // ---------------- the junction index: road vertices around (x, z), hashed
  buildIndex(x, z) {
    const R = 560, map = new Map(), car = [], ped = [];
    const add = (r, kind) => {
      const P = r.pts, n = P.length / 2;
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
        if (r.bridge) { if (CAR_ROADS.has(r.cls)) add(r, drivable(r) ? 1 : 0); continue; } // up on a deck: traffic only, no one walks the verge
        const drive = drivable(r) ? 1 : 0;
        const walk = r.cls !== 'motorway' && r.cls !== 'trunk' ? 2 : 0;
        if (drive | walk) add(r, drive | walk);
      }
      for (const r of t.paths || []) add(r, 2);
    }
    this.idx = { map, ver: this.osm.roadVer, org: this.view.origin, x, z, car, ped };
    this.walls = new Map();
    this.findCafes(x, z);
  }

  findCafes(x, z) {
    const old = new Map(this.cafes.map((c) => [c.key, c]));
    const list = [], v = new THREE.Vector3(), n = new THREE.Vector3();
    for (const t of this.osm.tiles.values()) {
      const signs = t.mesh && t.data.b?.signs;
      if (!signs) continue;
      t.mesh.updateMatrixWorld(true);
      signs.forEach((sg, i) => {
        if (!sg.awning || sg.table === false) return; // (no room between the wall and the road)
        v.set(sg.x + sg.nx * 1.75, 0, sg.z + sg.nz * 1.75).applyMatrix4(t.mesh.matrixWorld);
        const d = Math.hypot(v.x - x, v.z - z);
        if (d > 220) return;
        n.set(sg.nx, 0, sg.nz).transformDirection(t.mesh.matrixWorld);
        const key = t.key + ':' + i;
        const prev = old.get(key);
        list.push({
          key, d, x: v.x, z: v.z, y: this.view.standAtXZ(v.x, v.z),
          yaw: Math.atan2(n.x, -n.z) + Math.PI / 2, // chairs either side, along the shopfront
          diners: prev ? prev.diners : [0, 1].map(() => (Math.random() < 0.55 ? { look: randomLook(this.wardrobe), phase: rand(0, 6.3) } : null)),
        });
      });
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
      for (const e of a) if (e.r !== r && (e.x - x) ** 2 + (e.z - z) ** 2 < 2.5) out.push(e);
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
    for (const t of this.osm.tiles.values()) {
      if (!t.mesh || !t.roads) continue;
      for (const q of t.roads) {
        if (q.tk === r.tk || q.cls !== r.cls || !(drivable(q) || (r.oneway && CAR_ROADS.has(q.cls)))) continue;
        const Q = q.pts;
        for (let i = 0; i < Q.length / 2 - 1; i++) {
          const ax = Q[i * 2], az = Q[i * 2 + 1], dx = Q[i * 2 + 2] - ax, dz = Q[i * 2 + 3] - az, l = Math.hypot(dx, dz);
          if (l < 0.01) continue;
          const u = ((x - ax) * dx + (z - az) * dz) / l; // (metres along it)
          if (u < -1 || u > l + 1) continue;
          const c = (dx * hx + dz * hz) / (l * hl), d = c > 0 ? 1 : -1;
          if (Math.abs(c) < 0.75 || (q.oneway && d < 0)) continue;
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
          if (!isCar && (e.r.bridge || e.r.cls === 'motorway' || e.r.cls === 'trunk')) continue;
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
  // the rise of the road under (x, z), near the spot where() last gave (a car eases toward its spot, a little behind it)
  riseNear(W, x, z) {
    if (!W.climb && !W.rise) return 0;
    const t = Math.max(-W.len, Math.min(W.len, (x - W.x0) * W.dx + (z - W.z0) * W.dz)); // (behind the segment: on the slope it came up)
    return Math.max(0, W.r0 + W.climb * t);
  }

  // lanes on road r (each way on a two-way road), and the offset of lane k from the centreline, to the right of
  // travel (left where they drive on the left); a higher k is further out, toward the kerb
  lanes(r) { return r.oneway ? Math.max(1, Math.floor((2 * r.hw) / 3.1)) : Math.max(1, Math.floor(r.hw / 3.1)); }
  laneOff(r, k) {
    const n = this.lanes(r); k = Math.min(k, n - 1);
    const off = r.oneway ? -r.hw + ((k + 0.5) * 2 * r.hw) / n : ((k + 0.5) * r.hw) / n;
    return this.lht ? -off : off;
  }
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
    const near = this.junction(r, v);
    // (narrow bridges are left to themselves, but for a one-way road that leads nowhere else: a slip road's traffic
    // stood at its top for good)
    const go = end && r.oneway && !near.some((e) => drivable(e.r)) ? (q) => CAR_ROADS.has(q.cls) : drivable;
    for (const e of near) {
      if (!go(e.r)) continue;
      const Q = e.r.pts, m = Q.length / 2;
      for (const d of [1, -1]) {
        if (e.v + d < 0 || e.v + d > m - 1 || (e.r.oneway && d < 0)) continue;
        const { c: cc, s: side } = cosTo(Q, e.v, d);
        if (cc < -0.55) continue; // no U-turns, no doubling back into a side road
        // straight on through the junction most of all, turns now and then; bigger roads draw more traffic
        opts.push({ r: e.r, v: e.v, dir: d, c: cc, side, w: (cc > 0.75 ? 2.2 : cc > -0.2 ? 0.8 : 0.3) * (0.6 + e.r.hw / 8) * (c.heavy && cc < 0.75 ? 0.03 : 1) }); // (a bus or a lorry turns off only where it must: round a street corner its side swept over the pavement)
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
    let r = c.r, v = c.v, dir = c.dir, t = c.t, k = c.k, gone = 0;
    o.end = false; o.turnAt = -1; o.turn = 0;
    for (let guard = 0; guard < 40; guard++) {
      const P = r.pts, L = segLen(P, v, dir);
      if (t + s < L || guard === 39) {
        const w = v + dir, x0 = P[v * 2], z0 = P[v * 2 + 1];
        let dx = P[w * 2] - x0, dz = P[w * 2 + 1] - z0; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        const off = this.laneOff(r, k), u = Math.min(t + s, L);
        o.x = x0 + dx * u - dz * off; o.z = z0 + dz * u + dx * off; o.dx = dx; o.dz = dz;
        return o;
      }
      s -= L - t; gone += L - t; v += dir; t = 0;
      const nx = this.choose(c, r, v, dir);
      if (!nx) { // the way ends at this vertex
        const P2 = r.pts, off = this.laneOff(r, k);
        const dx = (P2[v * 2] - P2[(v - dir) * 2]) / (segLen(P2, v - dir, dir) || 1), dz = (P2[v * 2 + 1] - P2[(v - dir) * 2 + 1]) / (segLen(P2, v - dir, dir) || 1);
        o.x = P2[v * 2] - dz * off; o.z = P2[v * 2 + 1] + dx * off; o.dx = dx; o.dz = dz; o.end = true; o.endAt = gone;
        return o;
      }
      if (nx.turn && o.turnAt < 0) { o.turnAt = gone; o.turn = nx.turn; }
      r = nx.r; v = nx.v; dir = nx.dir; k = nx.k; t = nx.t || 0;
    }
    return o;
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
    return null;
  }
  // how far off the middle of its road p should walk at (x, z), the road's line there running (dx, dz): where it wants
  // to if that is free, else the nearest free strip, off the carriageway if there is one, over the road if it must be.
  // null: walls on both sides
  freeOff(p, x, z, dx, dz) {
    const r = p.r, path = r.cls === 'path' || r.cls === 'track', want = p.off * p.side, y = this.view.standAtXZ(x, z, p.fresh ? undefined : p.pos.y);
    const edge = path ? 0.4 : r.hw + 0.4, out = path ? 1.6 : r.hw + Math.max(r.sw || 0, 1.4) + (this.osm.plateau?.inside(x, z) ? 6 : 1.6);
    // (over a side street's mouth it keeps straight on; on the road for more than some 10 s, it goes over to the other side)
    const onRoad = 12 + Math.min(30, Math.max(0, (p.roadN || 0) - 25) * 2);
    let best = null, bc = Infinity;
    const tryAt = (o) => {
      const X = x - dz * o, Z = z + dx * o;
      let c = Math.abs(o - want) + (o * p.side < 0 ? 4 : 0);
      if (!path && Math.abs(o) < r.hw) c += onRoad;
      if (c >= bc) return;
      if (!path && Math.abs(o) >= r.hw && this.osm.plateau?.roadAt(X, Z)) c += onRoad; // (a surveyed street is wider than the map's)
      if (c >= bc || this.wallIn(X, Z, y, 0.35)) return;
      best = o; bc = c;
    };
    tryAt(want);
    if (bc > 0.01) for (let o = edge; o <= out; o += 0.5) { tryAt(o * p.side); tryAt(-o * p.side); }
    if (bc >= onRoad && !path) for (const o of [r.hw - 0.5, 0.5 - r.hw]) tryAt(o); // (no pavement at all here: along the edge of the road)
    p.roadN = !path && bc >= onRoad ? (p.roadN || 0) + 1 : 0;
    return best;
  }
  pickSide(p, keep) {
    const r = p.r;
    if (!keep || p.side === 0) p.side = Math.random() < 0.5 ? -1 : 1;
    if (r.cls === 'path' || r.cls === 'track') { p.off = rand(-0.5, 0.5); return; }
    // sidewalk centre, or the verge of a road without one
    p.off = r.sw > 0 ? r.hw + r.sw * rand(0.3, 0.75) : r.hw + rand(0.8, 1.4);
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
  spawnCar(fx, fz, r0, r1) {
    const e = this.spawnSpot(this.idx.car, fx, fz, r0, r1, (q) => drivable(q.r) && !(this.onCourse(q.r) && this.crowded(q.x, q.z)) && !this.cars.some((o) => o.live && Math.abs(o.pos.x - q.x) < 14 && Math.abs(o.pos.z - q.z) < 14));
    if (!e) return null;
    const n = e.r.pts.length / 2;
    let dir = e.r.oneway ? 1 : Math.random() < 0.5 ? 1 : -1;
    if (e.v + dir < 0 || e.v + dir > n - 1) { if (e.r.oneway) return null; dir = -dir; }
    // reuse a parked body if there is one, else make one
    // (a body from another part of the world, a New York cab parked in the pool after you fly to Tokyo, is
    // dropped instead: the local fleet replaces it)
    const rk = `${this.asia}${this.lht}${this.americas}`;
    for (let i = this.cars.length - 1; i >= 0; i--) { const q = this.cars[i]; q.rk ??= rk; if (!q.live && q.rk !== rk) { this.group.remove(q.group); this.cars.splice(i, 1); } }
    let c = this.cars.find((q) => !q.live);
    if (!c) {
      if (this.cars.length >= this.maxCars) return null;
      c = this.makeCar();
    }
    Object.assign(c, { live: true, r: e.r, v: e.v, dir, t: 0, speed: 0, acc: 0, stun: 0, temper: rand(0.85, 1.1), fresh: true, plans: new Map(), steer: 0, ind: 0 });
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
    if (type === 'taxi') type = this.asia ? 'tokyotaxi' : this.lht ? 'londoncab' : 'taxi';
    else if (type === 'ambulance' && this.asia) type = 'jpambulance'; // (Japan's high-roof ambulance van)
    else if (type === 'sedan' && this.asia && r2 < 0.45) type = r2 < 0.12 ? 'minivan' : 'kei'; // (Tokyo's Vellfires and Alphards)
    else if (type === 'sedan' && r2 > (this.americas ? 0.45 : 0.7)) type = this.americas && r2 > 0.8 ? 'pickup' : 'suv'; // (SUVs everywhere, more of them and pickups in the Americas)
    else if (type === 'sports') type = r2 < 0.2 ? 'supercar' : this.americas && r2 < 0.6 ? 'muscle' : 'sports';
    const group = new THREE.Group();
    this.group.add(group);
    const c = { group, type, live: false, pos: new THREE.Vector3(), yaw: 0, shove: new THREE.Vector3(), len: VEHICLE_SPECS[type]?.len || 4.2, lights: [], heavy: type === 'bus' || type === 'truck' || type === 'firetruck', blues: type === 'ambulance' || type === 'jpambulance' || type === 'firetruck' };
    vehicleModel(type).then((m) => {
      const rig = m.userData.rig;
      if (rig) {
        // the Blender-kit cars: paint per car (taxis in the local livery), their own lamps, rolling wheels
        if ((type === 'sedan' || type === 'suv' || type === 'pickup') && rig.paint) rig.paint.color.set(pick(PAINT));
        if (type === 'londoncab' && rig.paint && Math.random() < 0.25) rig.paint.color.set(pick([0x2c5a3e, 0x6b1420, 0x1e2f5c])); // a few liveried cabs
        if (type === 'kei' && rig.paint) rig.paint.color.set(pick([0xf2e6d0, 0xf4f4f0, 0x9ec9d8, 0xe9b8c4, 0xb9c98a, 0x2a2c33]));
        c.rig = rig;
        group.add(m);
        if (m.userData.size) c.len = m.userData.size.z;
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
    const e = this.spawnSpot(this.idx.ped, fx, fz, r0, r1, (q) => q.r.sw > 0 || q.r.cls === 'path' || Math.random() < 0.06);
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
    // everyday moments: walkers texting as they go (Tokyo most of all), people on their own taking a call
    if (!idle && Math.random() < (this.asia ? 0.3 : 0.15)) { p.text = true; p.speed *= 0.85; }
    // people standing about often stand in twos, facing each other
    if (idle && Math.random() < 0.65 && this.peds.length < (this.pedCap ?? this.maxPeds)) {
      const q = { ...p, look: quietLook(randomLook(this.wardrobe)), pos: new THREE.Vector3(), push: new THREE.Vector3(), fly: new THREE.Vector3(), scale: rand(0.92, 1.06), phase: rand(0, 6.3) };
      q.off = p.off + (p.off > 1 && p.off - 0.85 > e.r.hw ? -0.85 : 0.85); q.free = q.off * q.side;
      if (this.wallIn(W.x - W.dz * q.free, W.z + W.dx * q.free, this.view.standAtXZ(W.x, W.z), 0.3)) return p;
      this.kitOut(q);
      p.buddy = q; q.buddy = p;
      p.chat = q.chat = true; // chatting: hands going, nods
      this.peds.push(q);
    } else if (idle && Math.random() < 0.5) p.call = true;
    return p;
  }

  // ---------------- per frame
  // focus: where you are (walker, car, aircraft or camera); agl: height above ground
  // fewer cars and people on a phone, and its far cars nearer
  setQuality(q) {
    const low = (navigator.hardwareConcurrency || 4) <= 4;
    this.maxCars = q === 'mobile' ? 16 : q === 'low' || low ? 22 : 52;
    this.maxPeds = q === 'mobile' ? 45 : q === 'low' || low ? 60 : 130;
    this.maxCross = q === 'mobile' ? 46 : q === 'low' || low ? 60 : q === 'ultra' ? 190 : 165; // (the Scramble's own)
    this.lodFar = q === 'mobile' ? 20 : q === 'low' ? 30 : q === 'high' ? 40 : 55;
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
    this.asia = lat > -11 && lat < 46 && lon > 95 && lon < 146;
    this.americas = lon < -30;
    // who's on the street: the city's wardrobe, wrapped up to the live temperature
    const near = (la, lo, r) => Math.hypot(lat - la, (lon - lo) * Math.cos(lat * Math.PI / 180)) < r;
    const city = this.asia ? 'tokyo' : this.americas ? 'nyc' : near(51.5, -0.12, 1.2) || (lat > 49.9 && lat < 59 && lon > -8 && lon < 2) ? 'london' : near(48.86, 2.35, 1.5) || (lat > 42 && lat < 51 && lon > -5 && lon < 8) ? 'paris' : 'other';
    const temp = this.view.info?.wx?.temp;
    if (!this.wardrobe || this.wardrobe.region !== city || (temp != null && Math.abs(temp - this.wardrobe.temp) > 2)) this.wardrobe = { region: city, temp: temp ?? 15 };
    this.taxiCity = Math.hypot(lat - 40.75, lon + 73.98) < 0.3 || Math.hypot(lat - 35.68, lon - 139.75) < 0.5;
    // keep the index current: you moved, tiles came or went, or the origin shifted
    this.idxT -= dt;
    const I = this.idx;
    if (!I || I.org !== this.view.origin || (this.idxT <= 0 && (I.ver !== this.osm.roadVer || !I.car.length || Math.hypot(fx - I.x, fz - I.z) > 150))) {
      this.buildIndex(fx, fz);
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
    for (let i = 0, k = live; i < 4 && k < wantCars; i++, k++) this.spawnCar(fx, fz, live < wantCars * 0.5 ? 15 : 70, 330);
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
    const live = this.cars.filter((c) => c.live);
    this.carTurn = (this.carTurn || 0) + 1;
    const glowK = carGlowNight(night);
    for (const c of live) {
      if (!this.resolve(c)) { this.park(c); continue; } // (its road's tile was rebuilt under it: it would stand frozen)
      const dist = Math.hypot(c.pos.x - fx, c.pos.z - fz);
      // too far: recycle
      if (dist > 420 && !c.fresh) { this.park(c); continue; }
      if (c.fresh) { // on the road, facing along it
        this.route(c, 0, W);
        c.pos.set(W.x, 0, W.z); c.yaw = Math.atan2(W.dx, -W.dz);
      }
      // ---- the car ahead in our lane (other cars, you, people on the road): its gap and speed
      const fwx = Math.sin(c.yaw), fwz = -Math.cos(c.yaw);
      let gap = 1e9, lead = 0;
      const look = (x, y, z, r, len, vx = 0, vz = 0) => {
        const rx = x - c.pos.x, rz = z - c.pos.z, along = rx * fwx + rz * fwz;
        if (along <= 0 || along > 70) return;
        if (Math.abs(rx * -fwz + rz * fwx) > r) return;
        if (!level(y, c.pos.y + Math.tan(c.pitch || 0) * along, Math.min(LEVEL, CARS + along * 0.02))) return; // (on another level: a deck over this road, a street under it)
        const g = along - c.len / 2 - len / 2;
        if (g < gap) { gap = g; lead = Math.max(0, vx * fwx + vz * fwz); }
      };
      // (two that touch all the same: the first of them pulls clear while the other stands, or they'd both brake for ever)
      for (const o of live) if (o !== c && !(o.uid > c.uid && Math.hypot(o.pos.x - c.pos.x, o.pos.z - c.pos.z) < (c.len + o.len) * 0.42 && Math.abs(Math.sin(o.yaw - c.yaw)) > 0.2)) look(o.pos.x, o.pos.y, o.pos.z, 1.7, o.len, Math.sin(o.yaw) * o.speed, -Math.cos(o.yaw) * o.speed);
      // cars crossing our way: whoever is nearer the crossing point goes first, and nobody drives into the side of one
      // that is already in it (look() only knows what stands in our own lane). A knot of cars all giving way to each
      // other comes undone when one has waited long enough
      let held = false;
      if (!(c.crossT > 7)) for (const o of live) {
        if (o === c || o.fresh) continue;
        const rx = o.pos.x - c.pos.x, rz = o.pos.z - c.pos.z;
        if (Math.abs(rx) > 40 || Math.abs(rz) > 40) continue;
        const ox = Math.sin(o.yaw), oz = -Math.cos(o.yaw), side = ox * -fwz + oz * fwx;
        if (Math.abs(side) < 0.35) continue;
        // how far each still has to the point: along the ways they will really drive (a turn, two roads into one), else straight on
        let so = -(rx * -fwz + rz * fwx) / side, sc = rx * fwx + rz * fwz + so * (ox * fwx + oz * fwz);
        if (c.path && o.path && !o.fresh) {
          let m = 1e9;
          for (let i = 1; i < 6; i++) for (let j = 0; j < 6; j++) {
            if (PATH[i] + PATH[j] < m && Math.hypot(c.path[i * 2] - o.path[j * 2], c.path[i * 2 + 1] - o.path[j * 2 + 1]) < 3) { m = PATH[i] + PATH[j]; sc = PATH[i]; so = PATH[j]; }
          }
        }
        const room = sc - c.len / 2 - 1.6, half = o.len / 2 + 1.3;
        if (room < 0 || sc > 34 || so < -half) continue; // (we are in it already: clear it; or it has gone by)
        if (so > half && !(o.speed > 1 && so / o.speed < 4 && (so < sc || (so === sc && o.uid < c.uid)))) continue;
        if (!level(o.pos.y, c.pos.y + Math.tan(c.pitch || 0) * sc, CARS + 0.4)) continue;
        if (room < gap) { gap = room; lead = 0; held = true; }
      }
      c.crossT = c.crossT > 7 ? (c.crossT > 10 ? 0 : c.crossT + dt) : held && c.speed < 0.5 ? (c.crossT || 0) + dt : 0;
      if (me) look(me.pos.x, me.pos.y, me.pos.z, 2.0, me.len || 4.5, me.vel.x, me.vel.z);
      if (walker) look(walker.x, walker.y, walker.z, 1.6, 0.6);
      for (const p of this.peds) if (p.flee > 0 || p.down > 0) look(p.pos.x, p.pos.y, p.pos.z, 1.4, 0.6);
      // a red light ahead: the stop line is a car standing still
      // (none on an expressway or up on a deck: those are the street's, under it)
      const sd = c.r.cls === 'motorway' || !level(c.pos.y, this.view.groundAtXZ(c.pos.x, c.pos.z), 1.5) ? Infinity : this.signals.stopAhead(c.pos.x, c.pos.z, c.yaw, c.speed);
      if (sd < 80 && sd - 1.2 < gap) { gap = sd - 1.2; lead = 0; }
      // ---- the way ahead: how fast the bends let us go, and the end of a dead end
      let vCap = c.vmax, turnAt = -1, turn = 0;
      let px, pz, ps = 0, np = 1; this.route(c, 0, A); px = A.dx; pz = A.dz;
      const path = (c.path ||= new Float32Array(12)); path.fill(1e7); path[0] = c.pos.x; path[1] = c.pos.z;
      for (const s of [5, 10, 15, 21, 28, 37, 48, 62]) {
        this.route(c, s, W);
        if (W.turnAt >= 0 && turnAt < 0) { turnAt = W.turnAt; turn = W.turn; }
        if (np < 6 && !W.end) { path[np * 2] = W.x; path[np * 2 + 1] = W.z; np++; }
        if (W.end) { if (W.endAt - 1 < gap) { gap = W.endAt - 1; lead = 0; } break; }
        const da = Math.acos(THREE.MathUtils.clamp(px * W.dx + pz * W.dz, -1, 1));
        if (da > 0.04) {
          // the bend's radius over that stretch → the speed it can be taken at (sideways LAT_G), and how fast we may
          // still be going this far before it, braking comfortably
          const R = Math.max(3, (s - ps) / da), vc = Math.max(3, Math.sqrt(LAT_G * R));
          vCap = Math.min(vCap, Math.sqrt(vc * vc + 2 * IDM.b * Math.max(0, ps - 2)));
        }
        px = W.dx; pz = W.dz; ps = s;
      }
      // ---- the intelligent driver model: free road, bends and the gap ahead → acceleration
      const v = c.speed, a = c.heavy ? IDM.aHeavy : IDM.a, v0 = Math.max(1, Math.min(c.vmax, vCap));
      let acc;
      if (c.stun > 0) acc = -6;
      else {
        const free = a * (1 - (v / v0) ** 4);
        const sStar = IDM.s0 + Math.max(0, v * IDM.T * c.temper + (v * (v - lead)) / (2 * Math.sqrt(a * IDM.b)));
        const inter = gap < 1e8 ? -a * (sStar / Math.max(0.3, gap)) ** 2 : 0;
        acc = Math.max(-8, Math.max(free, -3.5) + inter);
      }
      c.stun -= dt;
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
      c.yaw += c.speed * curv * dt;
      c.pos.x += Math.sin(c.yaw) * c.speed * dt + c.shove.x * dt * 2; c.pos.z += -Math.cos(c.yaw) * c.speed * dt + c.shove.z * dt * 2;
      c.shove.multiplyScalar(Math.exp(-dt * 2));
      c.steer += (curv - c.steer) * Math.min(1, dt * 6);
      // keep its place on the way level with the car (a bend driven inside the line is shorter than the line)
      this.route(c, 0, W);
      const ex = c.pos.x - W.x, ez = c.pos.z - W.z, along = ex * W.dx + ez * W.dz;
      if (!this.step(c, Math.max(0, c.speed * dt + along * Math.min(1, dt * 3)))) {
        if (dist > 90) { this.park(c); continue; } // a one-way dead end: gone, once out of sight
        c.speed = 0;
      }
      if (Math.hypot(ex, ez) > 6) { c.pos.x -= ex * dt; c.pos.z -= ez * dt; } // (knocked off its line: back to it)
      const placed = c.fresh;
      c.fresh = false;
      // on the road as it is drawn (the ribbon is draped on its own vertices, up to a metre off the terrain between
      // them, and a deck rides on smoothed ground): the estimate picks the level, the drawn surface the height
      this.where(c, W);
      const rise = this.riseNear(W, c.pos.x, c.pos.z);
      const mway = c.r.cls === 'motorway' && this.osm.plateau;
      const zoned = this.osm.plateau?.inside(c.pos.x, c.pos.z);
      const surf = (x, z) => {
        const d = mway ? mway.expressAt(x, z) : null; // (a surveyed expressway: its own deck)
        if (d != null) return d + 0.02;
        const e = this.view.groundAtXZ(x, z) + ROAD_LIFT + rise;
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
        const kt = placed ? 1 : 1 - Math.exp(-dt * (dist < 60 ? 10 : 40));
        c.pitch = (c.pitch || 0) + (pT - (c.pitch || 0)) * kt; c.roll = (c.roll || 0) + (rT - (c.roll || 0)) * kt;
      }
      c.group.position.copy(c.pos);
      c.group.rotation.set(c.pitch, -c.yaw, c.roll, 'YXZ');
      const braking = c.acc < -0.7 || (c.speed < 0.3 && gap < 12);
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
      const signal = turnAt >= 0 && turnAt < 38 && turn !== 2 ? turn : 0;
      if (c.rig) {
        const L = c.rig.lights;
        const own = c.rig.synth; // (lamps the game added: dark by day, over the model's painted ones)
        if (L.head) L.head.emissiveIntensity = lit ? 2.4 : own?.has('head') ? 0 : 0.3;
        if (L.brake) L.brake.emissiveIntensity = braking ? 2.6 : lit ? 0.9 : own?.has('brake') ? 0 : 0.04;
        if (L.indL) L.indL.emissiveIntensity = signal < 0 && blinkOn ? 2.4 : 0;
        if (L.indR) L.indR.emissiveIntensity = signal > 0 && blinkOn ? 2.4 : 0;
        if (L.sign) L.sign.emissiveIntensity = lit ? 1.6 : 0.5;
        if (c.blues) { const ph = (this.t * 2.2 + c.temper * 7) % 1; if (L.beaconR) L.beaconR.emissiveIntensity = ph < 0.1 ? 4 : 0.2; if (L.beaconB) L.beaconB.emissiveIntensity = ph > 0.5 && ph < 0.6 ? 4 : 0.2; }
      }
      updateCarGlow(c, glowK, braking, dist);
      if (me) this.bump(me, c);
    }
  }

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
  // the arms, head and phone for whatever moment someone is in (fighters and job people pose their own)
  moment(p, t) {
    p.armR = p.armL = p.elbowR = p.elbowL = undefined; p.phone = false; p.armsUp = 0;
    if (p.down > 0 || p.flee > 0 || p.cower > 0 || p.film > 0) return;
    const w = t * 1.0 + p.phase;
    if (p.cheer > 0) {
      const b = Math.sin(t * 10 + p.phase * 3);
      p.armR = 2.75 + 0.2 * b; p.armL = 2.75 - 0.2 * b; p.elbowR = p.elbowL = 0.3 + 0.2 * b;
      p.pos.y += Math.max(0, b) * 0.09; p.look2 = -0.15;
    } else if (p.point > 0) {
      p.armR = 1.5; p.elbowR = 0.05; p.look2 = -0.05;
    } else if (p.umb) {
      p.armR = 0.32; p.elbowR = 2.2; // (the handle in front of the shoulder)
    } else if (p.text) {
      p.armR = 0.7; p.elbowR = 1.6; p.armL = 0.55; p.elbowL = 1.45; p.phone = true; p.look2 = 0.4;
    } else if (p.call) {
      p.armR = 0.3; p.elbowR = 2.65; p.phone = true; p.look2 = 0.05 * Math.sin(w * 0.5); p.turn = 0.25 * Math.sin(w * 0.23);
    } else if (p.chat) {
      const g = Math.max(0, Math.sin(w * 1.7)) * Math.max(0, Math.sin(w * 0.37 + 1));
      p.armR = 0.3 + 0.75 * g; p.elbowR = 0.6 + 0.9 * g; p.look2 = 0.06 * Math.sin(w * 2.3); p.turn = 0.12 * Math.sin(w * 0.4);
    }
  }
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
    return { type: c.type, paint, pos: c.pos.clone(), yaw: c.yaw };
  }

  // your car against a traffic car: three circles each
  bump(me, c, npc = false) {
    if (!level(me.pos.y, c.pos.y, CARS)) return;
    const r = 1.0;
    const mf = [Math.sin(me.yaw), -Math.cos(me.yaw)], cf = [Math.sin(c.yaw), -Math.cos(c.yaw)];
    for (const a of [-0.3, 0, 0.3]) for (const b of [-0.3, 0, 0.3]) {
      const ax = me.pos.x + mf[0] * me.len * a, az = me.pos.z + mf[1] * me.len * a;
      const bx = c.pos.x + cf[0] * c.len * b, bz = c.pos.z + cf[1] * c.len * b;
      let nx = ax - bx, nz = az - bz;
      const d = Math.hypot(nx, nz);
      if (d >= 2 * r || d < 1e-4) continue;
      nx /= d; nz /= d;
      const push = 2 * r - d;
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
        c.stun = Math.max(c.stun, 3 + Math.min(5, -vn * 0.3));
        c.speed = 0;
      }
      me.sync();
    }
  }

  updatePeds(dt, fx, fz) {
    const W = {}, drive = this.view.drive, walk = this.view.walk;
    const me = drive.active ? drive.car : null;
    const walker = walk.active && walk.ctrl ? walk.ctrl.pos : null;
    const R = this.people;
    this.pedTurn = (this.pedTurn || 0) + 1;
    R.begin();
    for (let i = this.peds.length - 1; i >= 0; i--) {
      const p = this.peds[i];
      p.umb = this.raining ? p.brolly : null;
      if (!p.at && this.crossing.on && !p.fresh && this.crossing.owns(p.pos.x, p.pos.z)) { // (walked in from a street round it: the crossing's now, if it has room)
        if (this.crossing.count < this.maxCross * 1.1) { this.crossing.adopt(p); this.crossing.count++; } else if (p.down <= 0 && !p.turned) { p.turned = 6; p.dir = -p.dir; p.v -= p.dir; p.t = Math.max(0, segLen(p.r.pts, p.v, p.dir) - p.t); p.side = -p.side; p.free = undefined; }
      }
      if (p.turned) p.turned = Math.max(0, p.turned - dt);
      if (p.at && !this.crossing.on) { this.peds.splice(i, 1); continue; }
      if (!p.at && !this.resolve(p)) continue;
      if (Math.hypot(p.pos.x - fx, p.pos.z - fz) > 190 && !p.fresh) { this.peds.splice(i, 1); continue; }
      if (p.down > 0) {
        // knocked flat: fly, land, lie there, get up
        p.down -= dt;
        p.fly.y -= 9.81 * dt;
        p.pos.addScaledVector(p.fly, dt);
        if (this.wallIn(p.pos.x, p.pos.z, p.pos.y, 0.2)) { p.pos.x -= p.fly.x * dt; p.pos.z -= p.fly.z * dt; p.fly.x = p.fly.z = 0; }
        const g = this.view.standAtXZ(p.pos.x, p.pos.z);
        if (p.pos.y <= g) { p.pos.y = g; p.fly.multiplyScalar(0.4); p.fly.y = 0; }
        p.spin = Math.min(Math.PI / 2, p.spin + dt * 9);
        if (p.down <= 0) { p.push.set(p.pos.x, 0, p.pos.z); p.spin = 0; p.back = true; if (p.at) p.at.lost = true; }
      } else {
        // a car bearing down: jump clear; your car arriving at speed: knocked over
        if (me && Math.abs(me.speed) > 3 && level(me.pos.y, p.pos.y)) {
          const rx = p.pos.x - me.pos.x, rz = p.pos.z - me.pos.z, d = Math.hypot(rx, rz);
          const sp = Math.abs(me.speed);
          if (d < me.len * 0.5 + 0.5) {
            p.down = 4; p.fly.set(me.vel.x * 0.7 + (rx / (d || 1)) * 2, 2 + sp * 0.12, me.vel.z * 0.7 + (rz / (d || 1)) * 2);
            p.spin = 0; haptic('medium');
            p.cower = p.film = 0;
            audio.scream(1);
            this.panic(p.pos.x, p.pos.z, 26, p, p.pos.y);
            this.view.police?.crime('ped', p.pos.x, p.pos.z, p.pos.y);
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
          const C = this.view.camera.position;
          if ((C.x - p.pos.x) ** 2 + (C.z - p.pos.z) ** 2 > 0.8 || C.y > p.pos.y + 2.6) R.draw(p); // (nobody's hair over the whole picture)
          continue;
        }
        const still = !run && (p.cower > 0 || p.film > 0 || p.cheer > 0 || p.point > 0);
        const speed = run ? 4.2 : p.speed;
        // (not while it is still on its way over to its line, over a crossing or round a wall)
        if (((!p.idle && !still) || run) && !(p.lag > 1.2)) { const r0 = p.r, d0 = p.dir; this.advance(p, (run ? p.speed : speed) * dt, false); if (p.r !== r0 || p.dir !== d0) { p.free = undefined; p.lookT = 0; } }
        this.where(p, W);
        // the strip that is free here and just ahead, looked for a few times a second
        if ((p.lookT = (p.lookT ?? Math.random() * 0.4) - dt) <= 0 && !p.idle) {
          p.lookT = 0.4;
          const o = this.freeOff(p, W.x + W.dx * 1.2, W.z + W.dz * 1.2, W.dx, W.dz);
          if (o == null) { p.dir = -p.dir; p.v -= p.dir; p.t = Math.max(0, W.len - p.t); p.side = -p.side; p.free = undefined; this.where(p, W); } // (walled in: back the way it came)
          else p.free = o;
        }
        const off = p.idle ? p.off * p.side : p.free ?? p.off * p.side;
        let tx = W.x - W.dz * off, tz = W.z + W.dx * off;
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
        if (p.back) { // getting back to the pavement after a fall
          p.push.set(p.pos.x - tx, 0, p.pos.z - tz);
          p.back = false;
        }
        p.push.multiplyScalar(Math.exp(-dt * (run ? 0.3 : 0.8)));
        tx += p.push.x; tz += p.push.z;
        const yawT = run ? Math.atan2(p.fleeX, -p.fleeZ) : p.film > 0 || p.cheer > 0 || p.point > 0 ? Math.atan2(p.srcX - p.pos.x, -(p.srcZ - p.pos.z)) : still ? p.yaw : p.idle ? (p.buddy && p.buddy.down <= 0 ? Math.atan2(p.buddy.pos.x - p.pos.x, -(p.buddy.pos.z - p.pos.z)) : p.yaw) : Math.atan2(W.dx, -W.dz);
        if (p.fresh && this.wallIn(tx, tz, this.view.groundAtXZ(tx, tz) + 0.3, 0.25)) { this.peds.splice(i, 1); continue; }
        if (p.fresh) { p.pos.set(tx, this.view.groundAtXZ(tx, tz) + 0.3, tz); p.yaw = yawT; p.fresh = false; }
        else {
          // at a walk, or a run: eased straight to its line it slid across the junctions
          const k = 1 - Math.exp(-dt * 8), ox = tx - p.pos.x, oz = tz - p.pos.z, d = Math.hypot(ox, oz);
          const st = Math.min(d * k, Math.max(run ? 6 : p.speed * 1.5, 1.6) * dt + Math.hypot(p.push.x, p.push.z) * 0.1);
          let nx = p.pos.x + (d ? (ox / d) * st : 0), nz = p.pos.z + (d ? (oz / d) * st : 0);
          // a wall stops everybody: along it, never into it
          for (let g = 0; g < 2; g++) {
            const b = this.wallIn(nx, nz, p.pos.y, 0.28);
            if (!b) break;
            const e = nearestEdge(b.poly, nx, nz), s = (insidePoly(b.poly, nx, nz) ? -1 : 1) / (e.d || 1);
            if (e.d < 1e-4) { nx = p.pos.x; nz = p.pos.z; break; }
            nx = e.cx + (nx - e.cx) * s * 0.3; nz = e.cz + (nz - e.cz) * s * 0.3;
          }
          // in the corner of two buildings each pushed them into the other: they stop where they were, and soon turn back
          if (this.wallIn(nx, nz, p.pos.y, 0.05)) {
            nx = p.pos.x; nz = p.pos.z;
            if ((p.wedge = (p.wedge || 0) + dt) > 0.8 && !p.idle) { p.wedge = 0; p.dir = -p.dir; p.v -= p.dir; p.t = Math.max(0, W.len - p.t); p.side = -p.side; p.free = undefined; p.lookT = 0; }
          } else p.wedge = 0;
          p.pos.x = nx; p.pos.z = nz;
          p.lag = p.idle ? 0 : Math.hypot(tx - nx, tz - nz);
          // held up behind a wall for a while: gone, once you can't see it happen
          p.stuck = p.lag > 1.2 && st > 0 ? (p.stuck || 0) + dt : 0;
          if (p.stuck > 14 || (p.stuck > 3 && Math.hypot(nx - fx, nz - fz) > 40)) { this.peds.splice(i, 1); continue; }
          const face = p.lag > 0.8 && !run && !still ? Math.atan2(ox, -oz) : yawT; // (crossing over: the way it goes)
          p.yaw += Math.atan2(Math.sin(face - p.yaw), Math.cos(face - p.yaw)) * (1 - Math.exp(-dt * 6));
        }
        p.pos.y = this.view.standAtXZ(p.pos.x, p.pos.z, p.pos.y); // (the level it is on: under a bridge or up a raised approach)
        p.phase += dt * (p.idle && !run ? 0 : speed * 4.3);
      }
      p.gait = p.down > 0 || p.cower > 0 || p.film > 0 || p.cheer > 0 || p.point > 0 ? 0 : p.flee > 0 ? 2 : p.idle ? 0 : p.speed / 1.35;
      this.moment(p, this.clock);
      if (this.osm.plateau?.below(p.pos.x, p.pos.z, p.pos.y)) { this.peds.splice(i, 1); continue; } // (nobody walks in the expressway's cut or tunnel)
      R.draw(p);
    }
    // people the jobs put on the street (a fare waving at the kerb, a crew, a passenger walking off)
    for (const p of this.view.career?.people || []) if (Math.hypot(p.pos.x - fx, p.pos.z - fz) < 200) R.draw(p);
    for (const c of this.view.fight?.crews || []) for (const p of c.thugs) if (Math.hypot(p.pos.x - fx, p.pos.z - fz) < 200) R.draw(p); // street crews
    for (const p of this.view.ride?.crowd() || []) R.draw(p); // the passengers in the train you're riding
    // café tables at real cafés, with people sitting at them
    const sitter = { pos: new THREE.Vector3(), yaw: 0, scale: 1, gait: 0, sit: 1, phase: 0 };
    for (const c of this.cafes) {
      if (Math.hypot(c.x - fx, c.z - fz) > 160) continue;
      R.table(c.x, c.y, c.z, c.yaw);
      const ax = Math.cos(c.yaw), az = Math.sin(c.yaw);
      c.diners.forEach((d, k) => {
        if (!d) return;
        const side = k ? 1 : -1;
        d.phase += dt;
        sitter.pos.set(c.x + side * 0.62 * ax, c.y, c.z + side * 0.62 * az);
        sitter.yaw = Math.atan2(-side * ax, side * az);
        sitter.look = d.look; sitter.phase = d.phase;
        sitter.look2 = 0.12 + Math.sin(d.phase * 0.7) * 0.08; // glancing down at the table, up again
        sitter.turn = Math.sin(d.phase * 0.31) * 0.3;
        R.draw(sitter);
      });
    }
    R.end();
  }

  // floating origin moved: everything we placed in scene space moves with it
  shift(dx, dz) {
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
    this.people.begin(); this.people.end();
    this.people.near.clear();
    this.group.visible = false;
    this.idx = null;
  }
}
