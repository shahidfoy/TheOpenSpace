import * as THREE from 'three';
import { randomLook, quietLook, carry } from './streetPeople.js';
import { StationNav } from './stationNav.js';
import { momentOf } from '../chars/pedActs.js';
import { carDoors } from './trainCars.js';
import { FLOOR } from './trainCabin.js';
import { pavementWays } from './pavementWay.js';

// THE PEOPLE OF THE STATIONS: waiting on the platforms, on their way through the passages and the gates, up the stairs to
// the street and over the crossing there (stationCross.js), and the other way round. When a train opens its doors some
// get out and go home; those who waited get in. Only round you, and only what can be seen: down below while you are, else those
// up on the street and on a stair.
const HERE = 62, GONE = 78, EDGE = 1.75; // m: they turn up within; they are let go past; from the track's middle to its platform's edge
const FOOT = 12.5; // m from a stair's top step: past its foot, out of sight from the street
const rand = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.floor(Math.random() * a.length)];
const _v = new THREE.Vector3(), _w = new THREE.Vector3();

import { zebraOpen, zebraHeld } from './zebra.js';
export class StationPeople {
  constructor(life) { this.life = life; this.osm = life.osm; this.view = life.view; this.list = []; this.t = 0; this.think = 0; this.out = []; }
  get rail() { return this.osm.rail; }
  world(t, x, y, z, v) { this.rail.trains.toScene(t, x, z, v); v.y = y; return v; }
  turned(t, dx, dz) { const a = t.mesh.rotation.y, c = Math.cos(a), s = Math.sin(a), X = dx * c + dz * s, Z = -dx * s + dz * c; return Math.atan2(X, -Z); }
  nav(t) {
    if (t.nav?.rail !== t.rail) { t.nav = t.rail.stations.length || t.rail.under ? new StationNav(t.rail, this.rail.onSeg, (x, z) => this.surf(t, x, z)) : { rail: t.rail, doors: [] }; }
    return t.nav;
  }
  surf(t, x, z) { this.world(t, x, 0, z, _w); return this.view.groundAtXZ(_w.x, _w.z); }
  most() { const L = this.life, k = Math.min(1.3, L.peopleK ?? 1); return Math.round((L.few ? 12 : L.maxPeds < 70 ? 20 : 40) * k); }

  // ---- once in a while: which ways in are near, their trees grown a little at a time, someone new
  plan(P, down, dt) {
    const near = this.near = [];
    for (const t of this.osm.tiles.values()) {
      if (!t.mesh || !t.rail?.laid || t.mesh.userData.adrift || !t.box || P.x < t.box[0] - HERE || P.x > t.box[1] + HERE || P.z < t.box[2] - HERE || P.z > t.box[3] + HERE) continue;
      const N = this.nav(t); if (!N.doors.length) continue; const [x, z] = this.rail.local(t, P.x, P.z);
      // (down in the station: its ways in may be a good way off, but its tree reaches here)
      N.doors.forEach((D, e) => { if (D.here) return; const d = Math.hypot(D.x - x, D.z - z); if (d < (down || !D.under ? 190 : HERE)) near.push({ t, N, D, e, d }); });
    }
    near.sort((a, b) => a.d - b.d); near.length = Math.min(near.length, 5);
    if (this.job && !near.some((q) => q.N === this.job.N)) this.job = null;
    if (!this.job) { const q = near.find((n) => !n.N.trees.has(n.e)); if (q) this.job = { N: q.N, e: q.e, run: q.N.grow(q.e) }; }
    if (!this.job) { const q = near.find((n) => n.d < 120 && !n.D.here && !n.N.streets[n.e] && !n.N.walks.has(n.e)); if (q) this.job = { N: q.N, e: q.e, walks: true, run: this.onward(q.t, q.D) }; }
    for (const q of near) if (q.N.trees.size > 8) for (const k of q.N.trees.keys()) if (!near.some((n) => n.N === q.N && n.e === k)) { q.N.trees.delete(k); break; }
    this.ready = near.filter((q) => q.N.trees.has(q.e));
    if (down) this.here(P, near);
    if (down !== this.was) { this.was = down; this.new = 0; }
    this.new = this.ready.length ? (this.new || 0) + dt : 0;
    // (a station you have just come to is full of people already; later they only turn up where you don't see it)
    const fresh = this.new < 1.2 || this.list.length < 4, want = this.most();
    // (you have gone down to the platforms: those left on the floor above, out of sight, make room for some on yours)
    if (down && this.list.length >= want && this.list.filter((p) => Math.abs(p.pos.y - P.y) < 2.5).length < want * 0.55) for (let k = 0, n = 0; k < this.list.length && n < 3; k++) { const p = this.list[k]; if (Math.abs(p.pos.y - P.y) > 2.5 && !p.board && !this.life.seen(p.pos.x, p.pos.y, p.pos.z)) { this.list.splice(k--, 1); n++; } }
    for (let k = 0; k < (fresh ? 16 : 3) && this.list.length < want && this.ready.length; k++) this.add(P, down, fresh);
  }
  // from door D on over a surveyed pavement: off its carriageway, round its buildings and the entrances themselves
  onward(t, D) {
    const P = this.osm.plateau, L = this.life; if (!P) return pavementWays(D, () => false);
    return pavementWays(D, (x, z) => { this.world(t, x, 0, z, _v); return P.insideSurvey(_v.x, _v.z) && !P.roadAt(_v.x, _v.z) && !L.wallIn(_v.x, _v.z, this.view.groundAtXZ(_v.x, _v.z) + 0.2, 0.45); }, (x, z) => this.surf(t, x, z));
  }
  // down on a floor none of those ways in reaches: one grown from here
  here(P, near) {
    if (this.job || near.some((q) => !q.N.trees.has(q.e))) return;
    for (const N of new Set(near.map((q) => q.N))) {
      const t = near.find((q) => q.N === N).t, [x, z] = this.rail.local(t, P.x, P.z); if (N.floor(x, z, P.y) == null) continue;
      if (this.ready.some((q) => q.N === N && N.near(q.N.trees.get(q.e), x, z, P.y))) return;
      let e = N.doors.findIndex((D) => D.here); if (e < 0) e = N.doors.push({ here: true }) - 1;
      const T = N.trees.get(e); if (T && N.near(T, x, z, P.y)) { this.ready = [{ t, N, D: N.doors[e], e, d: 0 }]; if (this.at !== N.from) { this.at = N.from; this.new = 0; this.list.length = 0; } return; } // (and nobody elsewhere: none of it can be seen from here)
      if (T && Math.hypot(N.from.x - x, N.from.z - z) < 25 && Math.abs(N.from.y - P.y) < 2) return;
      N.trees.delete(e); N.from = { x, y: P.y, z }; N.doors[e] = { here: true, under: true, x, y: P.y, z }; this.job = { N, e, run: N.growHere(e) }; this.new = 0; return;
    }
  }
  person() { const p = { look: quietLook(randomLook(this.life.wardrobe)), scale: rand(0.92, 1.06), phase: rand(0, 6.3), pos: new THREE.Vector3(), yaw: rand(-3, 3), gait: 0, pace: 0, speed: rand(1.05, 1.5), push: new THREE.Vector3(), fly: new THREE.Vector3(), down: 0, spin: 0, flee: 0, idle: false }; if (Math.random() < 0.4) p.bag = carry(p.look); return p; }
  shows(t, x, y, z, fresh) { this.world(t, x, y, z, _v); return !fresh && _v.distanceTo(this.view.camera.position) < 46 && this.life.seen(_v.x, _v.y, _v.z); }
  add(P, down, fresh) {
    const q = pick(this.ready), T = q.N.trees.get(q.e), [px, pz] = this.rail.local(q.t, P.x, P.z), r = Math.random(); if (!T?.N.length) return;
    // most of them on the floor you are on, picked from its own spots (a platform is one in a hundred of a big station's)
    let n = null; const mine = down && Math.random() < 0.8 ? this.around(T, px, P.y, pz) : null; if (mine?.length) n = pick(mine);
    for (let k = 0; !n && k < 60; k++) { const c = pick(T.N); if (Math.hypot(c.x - px, c.z - pz) > HERE || (q.D.under && !down && c.y < q.D.y - 3)) continue; n = c; break; }
    const p = this.person(); p.t = q.t; p.N = q.N;
    if (!n || (q.D.under && !down) || (!down && r < 0.25)) { // by the street: in or out, over the crossing
      const S = q.N.street(q.e); if (!S || q.d > HERE * 1.6 ) return;
      const way = S.map(([x, z, k]) => [x, null, z, k]), end = T.N.length > 60 ? this.deep(T) : null, inn = end ? this.last(q.N.way(T, end), q.D, down) : [[q.D.x, q.D.y, q.D.z]], all = [...inn, ...way];
      p.way = Math.random() < 0.5 ? all : all.slice().reverse(); p.i = fresh ? Math.floor(rand(0, p.way.length - 1)) : 0; p.end = 'gone';
    } else {
      const b = q.N.beside(n);
      if (b && r < 0.72) { // waiting for a train, a step or two back from the edge
        const o = b.d - EDGE - rand(0.75, 2.1), x = n.x + b.dx * o, z = n.z + b.dz * o, y = q.N.floor(x, z, n.y); if (y == null || this.list.some((e) => e.t === q.t && Math.hypot(e.x - x, e.z - z) < 0.75)) return;
        const m = q.N.near(T, x, z, y); if (!m) return;
        if (fresh || !this.shows(q.t, x, y, z)) { p.x = x; p.z = z; p.y = y; this.settle(p, b); } else return;
        this.list.push(p); return;
      }
      p.way = q.N.way(T, n); p.end = 'gone'; const S = q.N.street(q.e); if (S) p.way.push(...S.map(([x, z, k]) => [x, null, z, k]));
      if (Math.random() < 0.5) { p.way.reverse(); p.end = b ? 'wait' : 'gone'; if (!fresh && p.way.length > 3) p.i = this.back(p, px, pz); } else if (!b && Math.random() < 0.4) { p.rest = rand(6, 25); }
      if (fresh && !(p.i > 0)) p.i = Math.floor(rand(0, p.way.length - 1));
    }
    p.i ||= 0; const a = p.way[p.i], y = a[1] ?? this.surf(p.t, a[0], a[2]); if (p.way.length < 2 || Math.hypot(a[0] - px, a[2] - pz) > GONE || this.shows(p.t, a[0], y, a[2], fresh)) return;
    p.x = a[0]; p.z = a[2]; p.y = y; p.side = rand(0.12, 0.42); this.list.push(p);
  }
  around(T, x, y, z) {
    const A = T.around; if (A && Math.hypot(A.x - x, A.z - z) < 8 && Math.abs(A.y - y) < 1) return A.L;
    const L = T.N.filter((c) => Math.abs(c.y - y) < 2.5 && Math.hypot(c.x - x, c.z - z) < HERE); T.around = { x, y, z, L }; return L;
  }
  // of a way in from the depths, only the end that can be seen from up here
  last(W, D, down) { if (down) return W; let i = W.length - 1; while (i > 0 && Math.hypot(W[i][0] - D.x, W[i][2] - D.z) < FOOT + 0.5) i--; return W.slice(i); }
  deep(T) { let b = null; for (let k = 0; k < 8; k++) { const c = pick(T.N); if (c.d > 14 && c.d < 60 && (!b || c.d < b.d)) b = c; } return b; }
  // where on its way someone coming in from afar is first within reach
  back(p, px, pz) { for (let i = 0; i < p.way.length - 1; i++) if (Math.hypot(p.way[i][0] - px, p.way[i][2] - pz) < HERE) return i; return 0; }
  settle(p, b) { p.way = null; p.wait = true; p.track = b.T; p.face = [b.dx, b.dz]; p.skew = rand(-0.35, 0.35); p.text = Math.random() < 0.3; p.keen = 1.6; p.idle = true; p.gait = 0; }

  // ---- trains: out of the doors, and in
  doorsOf(R, P) {
    const out = [], n = R.g.children.length;
    R.g.children.forEach((m, k) => {
      if (Math.hypot(m.position.x - P.x, m.position.z - P.z) > 55) return; m.updateWorldMatrix(true, false);
      for (const z of carDoors(R.look, 0)) { if ((k === 0 || k === n - 1) && Math.abs(z) > R.look.len / 2 - 3.2) continue; out.push([m, z]); }
    });
    return out;
  }
  trains(P) {
    for (const R of this.rail.trains.list) {
      const open = R.dwell > 0 && R.doors > 0.92;
      if (!open) { if (R.dwell <= 0) R.met = false; continue; }
      if (Math.hypot(R.g.children[0].position.x - P.x, R.g.children[0].position.z - P.z) > 260) continue;
      const doors = this.doorsOf(R, P); if (!doors.length) continue;
      const hw = (R.look.w || 2.8) / 2, at = (m, x, z, v) => m.localToWorld(v.set(x, FLOOR, z));
      if (R.dwell > 6) for (const p of this.list) {
        if (!p.wait || p.board || p.track !== R.T || p.t !== R.t || Math.random() > 0.7) continue;
        this.world(p.t, p.x, p.y, p.z, _w); let b = null; for (const [m, z] of doors) for (const s of [1, -1]) { const d = at(m, s * hw, z, _v).distanceTo(_w); if (d < 13 && (!b || d < b.d)) b = { d, m, z, s }; }
        if (!b) continue; const pt = (o) => { at(b.m, b.s * (hw + o), b.z, _v); const [x, z] = this.rail.local(p.t, _v.x, _v.z); return [x, p.y, z]; };
        p.board = R; p.wait = false; p.text = p.idle = false; p.way = [[p.x, p.y, p.z], pt(0.9), pt(-0.9)]; p.i = 0; p.side = 0; p.end = 'gone'; p.late = rand(0.5, 3); p.speed = 1.5;
      }
      if (R.met) continue; R.met = true; const q = this.ready.filter((n) => n.t === R.t); if (!q.length) continue;
      for (const [m, z] of doors) for (const s of [1, -1]) {
        if (this.list.length > this.most() * 1.4 || Math.random() < 0.35) continue; const n = pick(q), T = n.N.trees.get(n.e); at(m, s * (hw + 1.1), z, _v); const y = _v.y, [x, w] = this.rail.local(n.t, _v.x, _v.z), e = n.N.near(T, x, w, y); if (!e) continue;
        for (let k = Math.random() < 0.4 ? 2 : 1; k > 0; k--) {
          at(m, s * (hw - 0.8), z, _v); const [ix, iz] = this.rail.local(n.t, _v.x, _v.z), p = this.person(); Object.assign(p, { t: n.t, N: n.N, x: ix, z: iz, y: e.y, i: 0, side: rand(0.12, 0.42), end: 'gone', late: 0.3 + k * 0.9 + Math.random() });
          p.way = [[ix, e.y, iz], ...n.N.way(T, e)]; const S = n.N.street(n.e); if (S) p.way.push(...S.map(([X, Z, c]) => [X, null, Z, c])); this.list.push(p);
        }
      }
    }
  }

  // may someone step on to the crossing? Only once what comes is slow or a good way off
  free(p, a, b) {
    this.world(p.t, a[0], 0, a[2], _v); const X = (this.world(p.t, b[0], 0, b[2], _w).x + _v.x) / 2, Z = (_w.z + _v.z) / 2;
    if (a[3] === -2 || b[3] === -2) { const S = this.life.signals; if (S && !S.mayCross(X, Z, Math.atan2(_w.x - _v.x, -(_w.z - _v.z)))) return false; }
    return !this.life.cars.some((c) => c.live && !c.fresh && c.speed > 1.2 && Math.hypot(c.pos.x - X, c.pos.z - Z) < 8 + c.speed * 1.6 && (X - c.pos.x) * Math.sin(c.yaw) - (Z - c.pos.z) * Math.cos(c.yaw) > -3);
  }
  // how far someone is from the nearest way down to where they are: near it they are seen down the steps, and up them
  fromDoor(p) { let d = Infinity; for (const q of this.near || []) if (q.N === p.N && q.D.under && !q.D.here) d = Math.min(d, Math.hypot(q.D.x - p.x, q.D.z - p.z)); return d; }
  // would you see someone go? (not on the other side of the pavement from you, past the foot of the stair)
  watched(p, down) { const low = p.pos.y < this.view.groundAtXZ(p.pos.x, p.pos.z) - 1.8; return this.life.seen(p.pos.x, p.pos.y, p.pos.z) && !(low !== down && this.fromDoor(p) > FOOT); }
  update(dt) {
    this.out.length = 0; this.busy = []; if (!this.rail?.trains || !this.life.wardrobe) return this.out;
    const cam = this.view.camera.position, w = this.view.walk?.active ? this.view.walk.ctrl.pos : cam, ride = this.view.ride?.active, down = w.y < this.view.groundAtXZ(w.x, w.z) - 1.8; dt = Math.min(dt, 0.1); this.t += dt;
    if (cam.y > this.view.groundAtXZ(cam.x, cam.z) + 160) { this.list.length = 0; return this.out; }
    if (this.job) { const end = performance.now() + (this.ready?.length > 1 ? 1 : 3); let r; do { r = this.job.run.next(); } while (!r.done && performance.now() < end); if (r.done) { (this.job.walks ? this.job.N.walks : this.job.N.trees).set(this.job.e, r.value); this.job = null; } }
    if ((this.think -= dt) <= 0) { this.think = 0.3; this.plan(w, down, 0.3); this.trains(w); }
    for (let k = this.list.length - 1; k >= 0; k--) {
      const p = this.list[k], drop = () => this.list.splice(k, 1);
      if (!p.t.mesh || p.t.rail !== p.N.rail) { drop(); continue; }
      if (p.late > 0) { p.late -= dt; p.gait = 0; p.pace = 0; if (!p.board) continue; }
      if (p.way) {
        const a = p.way[p.i], b = p.way[p.i + 1]; let go = !(p.late > 0);
        if (!b) { if (p.end === 'wait') { const s = p.N.beside(p); if (s) { this.settle(p, s); continue; } }
          // (nobody is gone before your eyes: a look round, and back the way they came)
          if (p.board || p.way.length < 2 || !this.watched(p, down)) { drop(); continue; }
          p.stay = (p.stay ?? rand(2, 9)) - dt; p.idle = true; p.gait = p.pace = 0; if (p.stay <= 0) { p.stay = undefined; p.idle = false; p.end = 'gone'; p.way.reverse(); p.i = 0; p.f = 0; p.over = false; }
        } else {
        if (p.rest > 0 && p.i > 1 && b[1] != null) { p.rest -= dt; p.idle = true; if (p.text == null) p.text = Math.random() < 0.6; go = false; } else if (p.rest <= 0) { p.text = p.idle = false; p.rest = undefined; }
        const over = a[3] != null && a[3] !== -1 && b[3] === a[3] || (a[3] === -1 && b[3] === -2) || (a[3] === -2 && b[3] === -1 && p.over);
        const zebra = a[3] >= 0 && b[3] === a[3];
        const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, u = [(b[0] - a[0]) / l, (b[2] - a[2]) / l]; p.f ??= 0;
        const open = zebraOpen(this.t + a[3] * 7, l); // (they cross in bunches, and the cars have their turn between two)
        if (zebra && (p.over || open)) { const [m, hl] = zebraHeld(p.over ? p.f : null, l); this.world(p.t, a[0] + u[0] * m, 0, a[2] + u[1] * m, _v); this.busy.push({ x: _v.x, z: _v.z, yaw: this.turned(p.t, ...u), hl }); }
        if (over && p.f < 0.2 && !p.over) { if ((!zebra || open) && this.free(p, a, b)) p.over = true; else go = false; }
        if (go) p.f += dt * p.speed * (b[1] != null && a[1] != null && Math.abs(b[1] - a[1]) > l * 0.2 ? 0.72 : 1);
        if (p.f >= l) { p.f -= l; p.i++; p.over = false; }
        if (p.way[p.i + 1]) {
        const A = p.way[p.i], B = p.way[p.i + 1], L = Math.hypot(B[0] - A[0], B[2] - A[2]) || 1, f = Math.min(1, p.f / L), U = [(B[0] - A[0]) / L, (B[2] - A[2]) / L], tx = A[0] + U[0] * p.f - U[1] * p.side, tz = A[2] + U[1] * p.f + U[0] * p.side;
        const e = 1 - Math.exp(-dt * 5); p.x += (tx - p.x) * e; p.z += (tz - p.z) * e; // (round the corners, not at them)
        if (A[1] == null || B[1] == null) p.y = null; else { const h = p.board || p.i === 0 ? null : p.N.floor(p.x, p.z, p.y ?? A[1]); p.y = h ?? A[1] + (B[1] - A[1]) * f; }
        const yaw = this.turned(p.t, ...U); p.yaw += Math.atan2(Math.sin(yaw - p.yaw), Math.cos(yaw - p.yaw)) * (1 - Math.exp(-dt * 7));
        p.gait = go ? p.speed / 1.35 : 0; p.pace = go ? p.speed : 0; p.phase += dt * p.pace * 4.3;
        } }
      } else { const yaw = this.turned(p.t, ...p.face) + p.skew; p.yaw += Math.atan2(Math.sin(yaw - p.yaw), Math.cos(yaw - p.yaw)) * (1 - Math.exp(-dt * 4)); p.pace = 0; }
      this.world(p.t, p.x, 0, p.z, p.pos); const g = this.view.groundAtXZ(p.pos.x, p.pos.z); p.pos.y = p.y ?? this.view.standAtXZ(p.pos.x, p.pos.z, g + 0.2);
      const d = Math.hypot(p.pos.x - w.x, p.pos.z - w.z); if (d > GONE || (p.board && !p.board.g.parent)) { drop(); continue; }
      momentOf(p, this.t, w);
      const low = p.pos.y < g - 1.8; if (low !== down && this.fromDoor(p) > 17 && !this.rail.sunk(p.pos.x, p.pos.y, p.pos.z)) { if ((p.out = (p.out || 0) + dt) > 12) drop(); continue; } p.out = 0; if (ride && d < 1) continue;
      if (Math.hypot(p.pos.x - cam.x, p.pos.z - cam.z) < 0.5 && Math.abs(cam.y - p.pos.y - 1) < 1.4) continue; // (not through your eyes)
      this.out.push(p);
    }
    return this.out;
  }
}
