import * as THREE from 'three';

// THE SCRAMBLE'S PEOPLE. Everyone else in the city walks along the map's street lines (streetLife.js), which know
// nothing of a signal, a kerb line or an open square: at the busiest crossing in the world that left a handful of
// people strolling through the traffic. Here the crossing runs its own crowd. People come up to the kerb and gather
// while the cars have the green, all five crossings start at once when the walk light comes on, and on the other side
// they go on to a shop, a meeting or the next kerb.
//
// Where anyone may be is one map of half-metre squares, made from the survey (its pavements and carriageways) and from
// every solid thing standing on them, each with an arm's length kept clear: a walker only ever steps onto a free
// square, so nobody can stand in a wall, a hedge or a sign. The ways over that map are worked out once, a table of
// distances for each place people head for.
//
// Everything is in the zone's own metres (x east, z south of the middle of the crossing), as surveyed: the zebras are
// where scripts/plateau put them, kerb to kerb.
const AREA = { x0: -122, z0: -98, x1: 78, z1: 66 }, CELL = 0.5;
const NX = Math.round((AREA.x1 - AREA.x0) / CELL), NZ = Math.round((AREA.z1 - AREA.z0) / CELL);
// the crossings: kerb to kerb down the middle of the paint, half as wide as it is (w)
// (open: people spread out over the middle of it)
const CROSS = [
  { a: [-23.8, -11.6], b: [-26.5, 5.8], w: 3.0 },   // over the 109's street
  { a: [-3.0, -13.0], b: [14.8, 14.4], w: 4.6, open: true },    // the long diagonal, to Hachiko
  { a: [4.4, -18.9], b: [19.9, -15.9], w: 4.0 },    // over the north street
  { a: [26.9, -2.8], b: [24.6, 13.2], w: 2.8 },     // over the east street
  { a: [-19.8, 14.9], b: [9.3, 20.8], w: 3.2 },     // over the south street
  { a: [-20.8, 8.6], b: [20.4, -8.4], w: 4.2, open: true },  // and the other diagonal, unpainted, which everybody walks all the same
  { a: [-19.2, -16.6], b: [-12.0, -14.4], w: 2.4, mouth: true }, // the mouth of Center Gai, crossed with the rest
];
// places people head for, and how much they like it there: out of the picture along each street, and spots to stand about
const PLACES = [
  [-46, -17, 2.8], [-82, -16, 2.2], [-112, -26, 1], [-49, -43, 1.6], [-67, -40, 1.2], [-55, -53, 1.8], [-65, -61, 1.8], [-76, -70, 1.2],      // the 109's side, Center Gai
  [-36, -39.5, 1.6], [-9, -24, 2.4], [7, -50, 1.4], [14.5, -84, 0.7],                     // the corner block
  [26, -45, 1.2], [32, -78, 0.6], [30, -7.5, 1.6], [45, -5, 1],                            // the east side
  [22, 24, 2.4], [18, 47, 2.6], [36, 30, 2], [40, 52, 1.8], [47, 55, 2.6], [52, 49, 2.6], [62, 52, 2.2], [4, 58, 1],                    // Hachiko's square
  [-31, 10, 2], [-34, 27, 1.8], [-37, 46, 1], [-60, 6, 1.8], [-104, 13, 1],                 // the south-west corner
].map(([x, z, w]) => ({ x, z, w }));
// a line outside a shop on the corner block, each waiting behind the last
const QUEUE = { x: -13.4, z: -25.6, dx: 0.93, dz: -0.1, n: 5, face: [-0.35, -1] };
// where cars must not be while people cross: round all five zebras
const BOX = [[-28.4, -13.4], [4.4, -25.4], [21.6, -23.2], [31.6, -4], [30.4, 15], [8.4, 26.4], [-21.6, 21], [-31.4, 7.4]];
// the lights: one over each road in, on the drivers' side of it (streetKit signal_R: the arm to its right as it faces them)
const POLES = [[21.9, -25.2, Math.PI], [31.4, 14.3, Math.PI / 2], [-26.4, 24.2, 0], [-30.6, -13.6, -Math.PI / 2]];
export const SCRAMBLE = { box: BOX, poles: POLES, yaw0: 0.15 };

const FREE = 1, ROAD = 2, ZEBRA = 3, KERB = 4; // (0: a wall, or off the map; the kerb: only to step up over, from the road)
const rand = (a, b) => a + Math.random() * (b - a);
const D8 = [[1, 0, 10], [-1, 0, 10], [0, 1, 10], [0, -1, 10], [1, 1, 14], [1, -1, 14], [-1, 1, 14], [-1, -1, 14]];
const turnTo = (from, to, k) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;

export class Crossing {
  // life: the street life (its people list, cars and signals)
  constructor(life) {
    this.life = life;
    this.view = life.view;
    this.zone = null; this.map = null; this.next = null;
    this.checkT = 0;
    this.count = 0; // how many are ours
    this.head = new Int32Array(Math.ceil((AREA.x1 - AREA.x0) * (AREA.z1 - AREA.z0))).fill(-1); // (people by square metre)
    this.cars = [];
    this.out = []; // who is on the road just now: the cars let them over (trafficSignals.js)
  }

  // ---------------------------------------------------------------- the map of free ground
  cell(x, z) {
    const i = Math.floor((x - AREA.x0) / CELL), j = Math.floor((z - AREA.z0) / CELL);
    return i < 0 || j < 0 || i >= NX || j >= NZ ? -1 : j * NX + i;
  }
  kind(x, z) { const c = this.cell(x, z); return c < 0 || !this.map ? 0 : this.map.kind[c]; }
  // is scene (x, z) ours: a pavement of the crossing, or the crossing itself?
  owns(x, z) {
    const g = this.zone?.group?.position;
    if (!this.on || !g) return false;
    const c = this.cell(x - g.x, z - g.z);
    return c >= 0 && (this.map.region[c] > 0 || this.map.kind[c] === ZEBRA || inPoly(BOX, x - g.x, z - g.z));
  }
  // the map, a little each frame: laid out, the solids marked, the pavements found, then a table of ways a frame
  *build() {
    const Z = this.zone, P = this.view.osm.plateau, gx = Z.group.position.x, gz = Z.group.position.z, org = this.view.origin;
    const kind = new Uint8Array(NX * NZ), region = new Uint8Array(NX * NZ);
    for (let j = 0; j < NZ; j++) {
      for (let i = 0; i < NX; i++) {
        const x = AREA.x0 + (i + 0.5) * CELL, z = AREA.z0 + (j + 0.5) * CELL;
        kind[j * NX + i] = !P.coverAt(Z, x, z) ? 0 : P.roadAt(x + gx, z + gz) ? ROAD : FREE;
      }
      if (j % 40 === 39) { yield; if (org !== this.view.origin) return null; }
    }
    // people keep off the very edge of the kerb, but where a crossing starts
    const edge = kind.slice();
    for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) {
      const c = j * NX + i;
      if (edge[c] === FREE && (edge[c - 1] === ROAD || edge[c + 1] === ROAD || edge[c - NX] === ROAD || edge[c + NX] === ROAD)) kind[c] = KERB;
    }
    for (const C of CROSS) {
      const dx = C.b[0] - C.a[0], dz = C.b[1] - C.a[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
      Object.assign(C, { L, ux, uz });
      for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
        const x = AREA.x0 + (i + 0.5) * CELL - C.a[0], z = AREA.z0 + (j + 0.5) * CELL - C.a[1], s = x * ux + z * uz, o = Math.abs(-x * uz + z * ux), c = j * NX + i;
        if (o > C.w + 0.3 || s < -1.6 || s > L + 1.6) continue;
        if (edge[c] === ROAD) kind[c] = ZEBRA; else if (edge[c] === FREE) kind[c] = FREE;
      }
    }
    for (let c = 0; c < kind.length; c++) if (kind[c] === ROAD && inPoly(BOX, AREA.x0 + (c % NX + 0.5) * CELL, AREA.z0 + (Math.floor(c / NX) + 0.5) * CELL)) kind[c] = ZEBRA;
    yield;
    // everything solid that a walker's body would be in, with elbow room
    const cols = this.solids();
    for (let n = 0; n < cols.length; n++) {
      const b = cols[n], cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2;
      const small = b.max.x - b.min.x < 14 && b.max.z - b.min.z < 14, y0 = small ? this.view.groundAtXZ(cx, cz) : null;
      if (small && (y0 + 1.7 < b.min.y || y0 > b.max.y - 0.1)) continue; // (overhead, or under the paving)
      stamp(kind, b.poly, gx, gz, b.green ? 0.3 : 0.42, b.open || !small ? (x, z) => {
        const y = this.view.groundAtXZ(x + gx, z + gz);
        return y + 1.7 < b.min.y || y > b.max.y - 0.1 || (b.open && y + 1.7 <= (b.open(x + gx, z + gz, y) ?? -Infinity));
      } : null);
      if (n % 24 === 23) { yield; if (org !== this.view.origin) return null; }
    }
    // the shops' things on the pavement, the lamp posts, our own signal posts
    const M = Z.meta, dot = (x, z, r) => {
      for (let j = Math.floor((z - r - AREA.z0) / CELL); j <= (z + r - AREA.z0) / CELL; j++) for (let i = Math.floor((x - r - AREA.x0) / CELL); i <= (x + r - AREA.x0) / CELL; i++) {
        if (i < 0 || j < 0 || i >= NX || j >= NZ) continue;
        if (Math.hypot(AREA.x0 + (i + 0.5) * CELL - x, AREA.z0 + (j + 0.5) * CELL - z) < r) kind[j * NX + i] = 0;
      }
    };
    for (let i = 0; i < (M.shops?.length || 0); i += 6) dot(M.shops[i + 1], M.shops[i + 2], 0.75);
    for (const l of M.lights || []) dot(l[0], l[2], 0.6);
    for (const l of M.posts || []) dot(l[0], l[1], 0.6);
    for (const p of POLES) dot(p[0], p[1], 0.65);
    yield;
    // the pavements the crossings join, each a piece of its own, and the tables of ways over them
    const map = { kind, region, ways: [], ends: [], places: [], org, n: cols.length };
    let n = 0;
    const found = (x, z) => {
      const c = this.nearFree(kind, x, z, 5);
      if (c < 0) return null;
      if (!region[c]) flood(kind, region, c, ++n);
      return { c, r: region[c], x: AREA.x0 + (c % NX + 0.5) * CELL, z: AREA.z0 + (Math.floor(c / NX) + 0.5) * CELL };
    };
    for (let i = 0; i < CROSS.length; i++) for (const [e, s] of [['a', -1], ['b', 1]]) {
      const C = CROSS[i], q = found(C[e][0] + C.ux * s * 1.2, C[e][1] + C.uz * s * 1.2);
      if (!q) continue;
      const end = { ...q, i, s, way: map.ways.length, spots: null };
      map.ways.push(ways(kind, end.c)); map.ends.push(end);
      yield;
    }
    // (on the crossings' own pavements only)
    for (const p of PLACES) {
      const c = this.nearFree(kind, p.x, p.z, 5, region);
      if (c < 0) continue;
      map.places.push({ x: AREA.x0 + (c % NX + 0.5) * CELL, z: AREA.z0 + (Math.floor(c / NX) + 0.5) * CELL, w: p.w, r: region[c], way: map.ways.length });
      map.ways.push(ways(kind, c));
      yield;
    }
    // where to wait at each kerb: rows of places, the front one first
    for (const e of map.ends) {
      const C = CROSS[e.i], [kx, kz] = e.s < 0 ? C.a : C.b, out = [];
      for (let back = 0.3; back < 7; back += 0.78) for (let o = -C.w - 1.4 - back * 0.2; o <= C.w + 1.4 + back * 0.2; o += 0.74) {
        const j = o + (Math.round(back / 0.78) % 2) * 0.37 + rand(-0.12, 0.12), b = back + rand(-0.14, 0.14);
        const x = kx + C.ux * e.s * b - C.uz * j, z = kz + C.uz * e.s * b + C.ux * j, c = this.cell(x, z);
        if (c >= 0 && kind[c] === FREE && region[c] === e.r) out.push({ x, z, back: b, side: j, who: null, rank: back + Math.abs(o) * 0.22 + rand(0, 1.1) });
      }
      e.spots = out.sort((a, b) => a.rank - b.rank);
    }
    return map;
  }
  solids() {
    const g = this.zone.group.position, out = [];
    for (const b of this.view.osm.collidersNear((AREA.x0 + AREA.x1) / 2 + g.x, (AREA.z0 + AREA.z1) / 2 + g.z, 100, [])) if (b.kind === 'solid') out.push(b);
    return this.view.osm.rail?.doors((AREA.x0 + AREA.x1) / 2 + g.x, (AREA.z0 + AREA.z1) / 2 + g.z, 100, out) || out; // (and the subway's entrances)
  }
  nearFree(kind, x, z, r, region = null) {
    let best = -1, bd = r * r;
    for (let j = Math.floor((z - r - AREA.z0) / CELL); j <= (z + r - AREA.z0) / CELL; j++) for (let i = Math.floor((x - r - AREA.x0) / CELL); i <= (x + r - AREA.x0) / CELL; i++) {
      if (i < 0 || j < 0 || i >= NX || j >= NZ || kind[j * NX + i] !== FREE || (region && !region[j * NX + i])) continue;
      const d = (AREA.x0 + (i + 0.5) * CELL - x) ** 2 + (AREA.z0 + (j + 0.5) * CELL - z) ** 2;
      if (d < bd) { bd = d; best = j * NX + i; }
    }
    return best;
  }

  // ---------------------------------------------------------------- each frame, before the people move
  // want: how many people it should have; fx, fz: where you are
  update(dt, fx, fz, want) {
    const Z = this.view.osm.plateau?.zones?.find((z) => z.Z.id === 'shibuya' && z.state === 'ready' && z.off != null && z.group);
    const g = Z?.group.position, near = !!g && Math.hypot(fx - g.x, fz - g.z) < 190;
    this.zone = Z || null;
    if (!near) { this.on = false; return; }
    this.gx = g.x; this.gz = g.z; this.fx = fx; this.fz = fz;
    // (its map again when more of the city has come in; a world re-centred on you is the same map, somewhere else)
    if ((this.checkT -= dt) <= 0 && !this.next) {
      this.checkT = 4;
      if (Z.car && (!this.map || this.solids().length !== this.map.n)) this.next = this.build();
    }
    if (this.next) {
      const t0 = performance.now();
      let s;
      do s = this.next.next(); while (!s.done && performance.now() - t0 < (this.map ? 2 : 6));
      if (s.done) {
        this.next = null;
        if (s.value && s.value.ends.length && s.value.places.length) {
          const first = !this.map;
          this.map = s.value; this.on = true;
          for (const p of this.life.peds) if (p.at) { p.at.spot = p.at.over = null; p.at.team.plan = null; this.outOfDoor(p); }
          if (first) this.fill(want);
        }
      }
    }
    this.on = !!this.map;
    if (!this.on) return;
    this.J = this.life.signals.junctions.find((j) => j.box) || null;
    this.walk = this.J ? this.life.signals.walk(this.J) : { go: false, on: false, t: 0 };
    // who stands where, by square metre
    const W = AREA.x1 - AREA.x0, peds = this.life.peds;
    this.head.fill(-1);
    this.count = 0; this.out.length = 0;
    for (let i = 0; i < peds.length; i++) {
      const p = peds[i];
      if (!p.at) continue;
      this.count++;
      if (p.crossing) this.out.push(p);
      const x = p.pos.x - this.gx, z = p.pos.z - this.gz;
      p.at.x = x; p.at.z = z;
      const c = Math.floor(z - AREA.z0) * W + Math.floor(x - AREA.x0);
      if (c >= 0 && c < this.head.length) { p.at.next = this.head[c]; this.head[c] = i; }
    }
    // the cars by the crossing: people give them room
    this.cars.length = 0;
    for (const c of this.life.cars) if (c.live && Math.hypot(c.pos.x - this.gx, c.pos.z - this.gz) < 48) this.cars.push({ x: c.pos.x - this.gx, z: c.pos.z - this.gz, s: Math.sin(c.yaw), c: -Math.cos(c.yaw), l: (c.len || 4.5) / 2, w: (c.wid || 1.85) / 2, v: c.speed });
    // (set down somewhere new: the people there were there all along)
    if (Math.hypot(fx - this.gx - (this.lx ?? fx - this.gx), fz - this.gz - (this.lz ?? fz - this.gz)) > 25) this.freshT = 1.2;
    this.lx = fx - this.gx; this.lz = fz - this.gz; this.freshT = Math.max(0, (this.freshT || 0) - dt);
    const fresh = this.freshT > 0;
    // more of them, or fewer, out of your sight
    if (this.count < want) for (let k = fresh ? 6 : 1; k > 0; k--) this.arrive(fx, fz, fresh);
    if (this.count >= want - 6 && peds.length) for (let k = 0, n = fresh ? 5 : 1; k < 24 && n > 0; k++) {
      // (whoever is far off and out of sight is worth more round here: they turn up from round a corner)
      const i = (Math.random() * peds.length) | 0, p = peds[i];
      if (!p.at || p.at.fixed != null || (p.crossing && !(p.at.off > 5)) || p.down > 0) continue;
      const d = Math.hypot(p.pos.x - fx, p.pos.z - fz);
      if (this.count > want * 1.12 ? d > 45 && !this.seen(p.pos.x, p.pos.z) : p.at.off > 5 && !this.seen(p.pos.x, p.pos.z) ? true : d > 50 && (fresh || d > 95 || !this.seen(p.pos.x, p.pos.z))) { this.leave(p.at); p.at.team.all.splice(p.at.team.all.indexOf(p), 1); p.at = null; peds.splice(i, 1); this.count--; n--; }
    }
  }
  // whoever stood where a subway entrance has come in since: beside it, or they would never get out of it again
  outOfDoor(p) {
    const D = this.view.osm.rail?.doors(p.pos.x, p.pos.z, 1) || [];
    if (!D.some((b) => inPoly([0, 2, 4, 6].map((k) => [b.poly[k], b.poly[k + 1]]), p.pos.x, p.pos.z))) return;
    const c = this.nearFree(this.map.kind, p.pos.x - this.gx, p.pos.z - this.gz, 8, this.map.region); if (c < 0) return;
    const x = AREA.x0 + (c % NX + 0.5) * CELL, z = AREA.z0 + (Math.floor(c / NX) + 0.5) * CELL;
    p.at.x = x; p.at.z = z; p.pos.x = x + this.gx; p.pos.z = z + this.gz; p.gy = p.pos.y = this.view.standAtXZ(p.pos.x, p.pos.z);
  }
  // the street already in full swing when you land
  fill(want) {
    for (const p of [...this.life.peds]) if (!p.at && this.owns(p.pos.x, p.pos.z)) this.life.peds.splice(this.life.peds.indexOf(p), 1);
    this.queue();
    let n = this.life.peds.filter((p) => p.at).length;
    for (let k = 0; k < want * 3 && n < want; k++) {
      // (most of them by the kerbs, the rest anywhere on their way)
      const e = this.map.ends[(Math.random() * this.map.ends.length) | 0], q = this.pick(this.map.places);
      let x, z;
      if (k % 5 < 2 && !CROSS[e.i].mouth) { const s = e.spots[(Math.random() ** 1.4 * e.spots.length) | 0]; if (!s || s.who) continue; x = s.x; z = s.z; } else { const a = rand(0, 6.3), r = rand(0, 16); x = q.x + Math.cos(a) * r; z = q.z + Math.sin(a) * r; }
      n += this.group(x, z);
    }
  }
  arrive(fx, fz, fresh = false) {
    for (let k = 0; k < 6; k++) {
      const q = this.pick(this.map.places), x = q.x + rand(-9, 9), z = q.z + rand(-9, 9);
      const d = Math.hypot(x + this.gx - fx, z + this.gz - fz);
      if (d < (fresh ? 5 : 14) || (!fresh && d < 90 && this.seen(x + this.gx, z + this.gz))) continue;
      if (this.group(x, z)) return;
    }
  }
  seen(x, z) {
    const cam = this.view.camera, e = cam.matrixWorld.elements, dx = x - e[12], dz = z - e[14], l = Math.hypot(dx, dz) || 1, h = Math.hypot(e[8], e[10]) || 1;
    return (-dx * e[8] - dz * e[10]) / (l * h) > 0.55;
  }
  // people out together: alone, in twos most of all, now and then three or four
  group(x, z) {
    const c = this.nearFree(this.map.kind, x, z, 1.5, this.map.region);
    if (c < 0) return 0;
    const r = Math.random(), size = r < 0.5 ? 1 : r < 0.84 ? 2 : r < 0.95 ? 3 : 4, team = { plan: null, all: [], speed: rand(1.1, 1.55) };
    let made = 0;
    for (let k = 0; k < size; k++) {
      const a = rand(0, 6.3), q = k ? this.nearFree(this.map.kind, x + Math.cos(a) * 0.9, z + Math.sin(a) * 0.9, 1.2, this.map.region) : c;
      if (q < 0 || this.map.region[q] !== this.map.region[c]) continue;
      const px = AREA.x0 + (q % NX + 0.5) * CELL + rand(-0.2, 0.2), pz = AREA.z0 + (Math.floor(q / NX) + 0.5) * CELL + rand(-0.2, 0.2);
      if (this.near(px, pz, 0.5)) continue;
      const p = this.life.newPed(px + this.gx, pz + this.gz);
      if (!p) break;
      this.adopt(p, team, px, pz);
      p.keen = 1.7; p.text = size === 1 && Math.random() < 0.1; // (Shibuya is on its phone)
      made++;
    }
    return made;
  }
  // someone becomes ours (a passer-by off the map's streets, a driver thrown out of their car)
  adopt(p, team = { plan: null, all: [], speed: p.speed || rand(1.1, 1.5) }, x = p.pos.x - this.gx, z = p.pos.z - this.gz) {
    team.all.push(p);
    p.at = { team, i: 0, x, z, vx: 0, vz: 0, next: -1, spot: null, side: rand(-1, 1), near: rand(0.8, 5), dir: 0, dirT: rand(0, 0.2), stay: 0, look: p.yaw };
    p.idle = false; p.buddy = p.with = null; p.chat = false; p.beside = 0;
  }
  queue() {
    const c0 = this.nearFree(this.map.kind, QUEUE.x, QUEUE.z, 2, this.map.region);
    if (c0 < 0) return;
    for (let k = 0; k < QUEUE.n; k++) {
      const x = QUEUE.x + QUEUE.dx * k, z = QUEUE.z + QUEUE.dz * k;
      if (this.kind(x, z) !== FREE) continue;
      const p = this.life.newPed(x + this.gx, z + this.gz);
      if (!p) return;
      this.adopt(p, undefined, x, z);
      p.at.fixed = Math.atan2(k ? -QUEUE.dx : QUEUE.face[0], -(k ? -QUEUE.dz : QUEUE.face[1])); p.yaw = p.at.fixed;
      p.text = k % 2 === 1;
    }
  }
  near(x, z, r, but = null) {
    const W = AREA.x1 - AREA.x0, peds = this.life.peds;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = Math.floor(x - AREA.x0) + i, cz = Math.floor(z - AREA.z0) + j;
      if (cx < 0 || cz < 0 || cx >= W) continue;
      for (let k = this.head[cz * W + cx] ?? -1; k >= 0; k = peds[k]?.at?.next ?? -1) { const q = peds[k]; if (q?.at && q !== but && Math.hypot(q.at.x - x, q.at.z - z) < r) return q; }
    }
    return null;
  }

  // ---------------------------------------------------------------- where a group goes next
  plan(at) {
    const M = this.map, c = this.nearFree(M.kind, at.x, at.z, 4, M.region), T = at.team;
    T.plan = []; for (const q of T.all) if (q.at) { q.at.i = 0; q.at.stay = 0; this.leave(q.at); }
    if (c < 0) return;
    let r = M.region[c];
    const place = (reg) => this.pick(M.places.filter((p) => p.r === reg));
    // across, most often; sometimes across twice (two sides of the square is how half of them get where they are going)
    for (let n = Math.random() < 0.88 ? (Math.random() < 0.35 ? 2 : 1) : 0; n > 0; n--) {
      const ends = M.ends.filter((e) => e.r === r && M.ends.some((q) => q.i === e.i && q.s !== e.s));
      // (the long diagonal is what they came for; else a kerb that isn't out of the way)
      const w = ends.map((e) => (e.i === 1 ? 2.2 : CROSS[e.i].mouth ? 0.35 : CROSS[e.i].open ? 1.3 : 1) / (1 + (M.ways[e.way][c] || 0) / 600)), sum = w.reduce((a, b) => a + b, 0);
      let x = Math.random() * sum, e = ends[0];
      for (let k = 0; k < ends.length; k++) if ((x -= w[k]) <= 0) { e = ends[k]; break; }
      if (!e) break;
      T.plan.push({ cross: e, to: M.ends.find((q) => q.i === e.i && q.s !== e.s) });
      r = T.plan[T.plan.length - 1].to.r;
    }
    const p = place(r);
    if (p) T.plan.push({ place: p, stay: Math.random() < 0.45 ? rand(8, 30) : rand(0, 2) });
  }
  // one of those places: the better liked, and those round where you are (nobody is there to see the others)
  pick(l) {
    const w = l.map((p) => p.w * (0.3 + 5 * Math.exp(-(((p.x + this.gx - this.fx) ** 2 + (p.z + this.gz - this.fz) ** 2) / 900))));
    let x = Math.random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < l.length; i++) if ((x -= w[i]) <= 0) return l[i];
    return l[0];
  }
  leave(at) { if (at.spot) { at.spot.who = null; at.spot = null; } }

  // ---------------------------------------------------------------- one person, one step (in place of the street line's)
  // p.pos comes back moved; its height is the caller's
  step(p, dt, walker, me) {
    const at = p.at, M = this.map, T = at.team;
    const run = p.flee > 0, still = !run && (p.cower > 0 || p.film > 0 || p.cheer > 0 || p.point > 0);
    let vx = 0, vz = 0, face = null, max = 1.9, road = at.over || run, firm = 1;
    const here = this.kind(at.x, at.z);
    p.chat = false; at.idle = false;
    if (run) { this.leave(at); vx = p.fleeX * 4.2; vz = p.fleeZ * 4.2; max = 4.4; at.lost = true; }
    else if (still) { firm = 0.3; if (p.cower <= 0) face = Math.atan2(p.srcX - p.pos.x, -(p.srcZ - p.pos.z)); if (here !== FREE) at.lost = true; }
    else if (at.fixed != null) { face = at.fixed; at.idle = true; firm = 0; }
    else if (at.lost || (here !== FREE && !at.over)) {
      // out on the road or knocked off their way: to the nearest pavement, then on with a new plan
      let c = this.nearFree(M.kind, at.x, at.z, 14, M.region);
      if (c < 0) c = this.nearFree(M.kind, at.x, at.z, 34, M.region); // (thrown far out by a car)
      road = true; at.over = null;
      if (c >= 0) {
        const x = AREA.x0 + (c % NX + 0.5) * CELL - at.x, z = AREA.z0 + (Math.floor(c / NX) + 0.5) * CELL - at.z, d = Math.hypot(x, z) || 1;
        vx = (x / d) * 1.9; vz = (z / d) * 1.9;
        if (d < 0.5) { at.lost = false; T.all.splice(T.all.indexOf(p), 1); at.team = { plan: null, all: [p], speed: T.speed }; } // (from here on their own: the others are elsewhere by now)
      }
    } else {
      if (!T.plan) this.plan(at);
      const L = T.plan[at.i], sp = T.speed * (this.life.raining && !p.umb ? 1.2 : 1) * (p.act === 'text' ? 0.88 : 1);
      if (!L) {
        // here, and waiting for the others
        at.idle = true; firm = 0.6;
        const mate = T.all.find((q) => q !== p && q.at);
        if (mate) { face = Math.atan2(mate.at.x - at.x, -(mate.at.z - at.z)); p.chat = true; }
        if (T.all.every((q) => !q.at || q.at.i >= T.plan.length || q.down > 0)) T.plan = null;
      } else if (L.place) {
        const d = Math.hypot(L.place.x - at.x, L.place.z - at.z);
        if (at.stay > 0) {
          at.idle = true; firm = 0.6;
          const mate = T.all.find((q) => q !== p && q.at && q.at.stay > 0);
          if (mate) { face = Math.atan2(mate.at.x - at.x, -(mate.at.z - at.z)); p.chat = true; } else face = at.look;
          if ((at.stay -= dt) <= 0) { at.stay = 0; at.i++; }
        } else if (d < at.near || (d < 7 && (at.slow = (at.slow || 0) + dt) > 5)) { at.stay = L.stay + 0.01; at.look = rand(-3.1, 3.1); at.slow = 0; } // (near enough: a crowd spreads out round its spot)
        else [vx, vz] = this.along(at, M.ways[L.place.way], sp, dt);
      } else if (at.over) {
        // on the zebra: straight over, keeping to their own line, faster once the light flashes
        const C = CROSS[L.cross.i], e = L.to, [bx, bz] = e.s < 0 ? C.a : C.b, dx = C.ux * e.s, dz = C.uz * e.s;
        const s = (at.x - bx) * dx + (at.z - bz) * dz; // (0 at the far kerb, negative before it)
        const o = -(at.x - bx) * dz + (at.z - bz) * dx, want = at.line * (C.w + (C.open ? 5.5 * Math.sin(Math.PI * THREE.MathUtils.clamp(-s / C.L, 0, 1)) : 0));
        const v = this.walk.go ? sp * 1.04 : Math.max(1.75, Math.min(2.5, -s / Math.max(1.5, (this.walk.left ?? 5) - 0.5)));
        max = v * 1.25;
        vx = dx * v - dz * (want - o) * 0.5; vz = dz * v + dx * (want - o) * 0.5;
        // whoever comes the other way: each a step to their left, in good time
        const q = this.oncoming(p, at, dx, dz);
        if (q) { const m = 0.75 * q; vx += dz * m; vz += -dx * m; }
        at.kerb = s > -0.7; // (there, but for the people standing at the kerb: the cars needn't wait for that)
        if (s > 0.9) { at.over = null; at.i++; }
      } else {
        // up to the kerb, to a place in the rows; over when the light says so, the front row first
        const e = L.cross, C = CROSS[e.i], dK = M.ways[e.way][this.cell(at.x, at.z)] || 0;
        if (dK > 130 && !at.spot) [vx, vz] = this.along(at, M.ways[e.way], sp, dt);
        else {
          if (!at.spot) for (const s of e.spots) if (!s.who || !s.who.at || s.who.at.spot !== s) { at.spot = s; s.who = p; break; }
          const S = at.spot;
          if (S) {
            const x = S.x - at.x, z = S.z - at.z, d = Math.hypot(x, z);
            if (d > 0.3) { const v = Math.min(sp, d * 1.6 + 0.2); [vx, vz] = d < 6 && this.clear(at.x, at.z, S.x, S.z) ? [(x / d) * v, (z / d) * v] : this.along(at, M.ways[e.way], v, dt); }
            else { at.idle = true; firm = 0.35; face = Math.atan2(-C.ux * e.s, C.uz * e.s) + at.side * 0.5; const m = T.all.find((q) => q !== p && q.at?.idle); if (m && Math.hypot(m.at.x - at.x, m.at.z - at.z) < 1.8) { p.chat = true; face = turnTo(face, Math.atan2(m.at.x - at.x, -(m.at.z - at.z)), 0.75); } }
            if (d > 0.3) { at.slow = (at.slow || 0) + dt; if (at.slow > 9) { at.slow = 0; this.leave(at); } } else at.slow = 0;
          } else { at.idle = true; face = Math.atan2(-C.ux * e.s, C.uz * e.s); }
          const row = S ? S.back : 3, d0 = S ? Math.hypot(S.x - at.x, S.z - at.z) : 0;
          const enough = C.L / 1.75 < (this.walk.left ?? 0) - 0.5; // (time to get over)
          if ((this.walk.go || (C.mouth && this.walk.on)) && enough && this.walk.t > 0.5 + row * 0.42 + at.side * 0.3 && d0 < 5 && this.kerbClear(at, C, e)) {
            this.leave(at);
            const o = -(at.x - C.a[0]) * C.uz + (at.z - C.a[1]) * C.ux;
            // (keeping a little to the left of the oncoming, as people here do: it sorts the crowd into streams)
            at.line = THREE.MathUtils.clamp((o / C.w) * e.s * -1 * 0.75 - 0.2 + at.side * 0.2, -0.95, 0.95);
            at.over = L; at.slow = 0;
          }
        }
      }
      // keep together
      if (T.all.length > 1 && (vx || vz)) for (const q of T.all) if (q !== p && q.at && q.at.i === at.i) {
        const x = q.at.x - at.x, z = q.at.z - at.z, d = Math.hypot(x, z);
        if (d > 1.3 && d < 9) { const k = Math.min(0.5, (d - 1.3) * 0.25) / d; vx += x * k; vz += z * k; }
      }
    }
    // elbow room
    const W = AREA.x1 - AREA.x0, peds = this.life.peds, R = at.idle ? 0.55 : 0.8;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = Math.floor(at.x - AREA.x0) + i, cz = Math.floor(at.z - AREA.z0) + j;
      if (cx < 0 || cz < 0 || cx >= W) continue;
      for (let k = this.head[cz * W + cx] ?? -1, g = 0; k >= 0 && g < 12; k = peds[k]?.at?.next ?? -1, g++) {
        const q = peds[k];
        if (!q || q === p || !q.at || q.down > 0) continue;
        const x = at.x - q.at.x, z = at.z - q.at.z, d = Math.hypot(x, z);
        if (d >= R || d < 1e-4) continue;
        const f = ((R - d) / R) * 2.4 * firm; vx += (x / d) * f; vz += (z / d) * f;
      }
    }
    [vx, vz] = this.berth(p, at, vx, vz, walker, dt);
    if (at.round) max = Math.max(max, 2.3); // (a brisk step or two, and they are past)
    const cam = this.view.camera.position; const qx = p.pos.x - cam.x, qz = p.pos.z - cam.z, qd = Math.hypot(qx, qz);
    if (qd < 2.4 && qd > 1e-3 && Math.abs(cam.y - p.pos.y) < 3) { const f = (2.4 - qd) * 3; vx += (qx / qd) * f; vz += (qz / qd) * f; } // (and not through where you look from)
    if (walker) { // (you: they step round you)
      const x = p.pos.x - walker.x, z = p.pos.z - walker.z, d = Math.hypot(x, z);
      if (d < 1.15 && d > 1e-3 && Math.abs(p.pos.y - walker.y) < 2) { const f = (1.15 - d) * 5; vx += (x / d) * f; vz += (z / d) * f; }
    }
    const v = Math.hypot(vx, vz); if (v > max) { vx *= max / v; vz *= max / v; }
    const k = 1 - Math.exp(-dt * 7);
    at.vx += (vx - at.vx) * k; at.vz += (vz - at.vz) * k;
    let nx = at.x + at.vx * dt, nz = at.z + at.vz * dt;
    if (road || here !== FREE) [nx, nz] = this.roundCars(nx, nz);
    // only ever onto free ground
    const ok = (x, z) => { const q = this.kind(x, z); return q === FREE || (road && (q === ZEBRA || (q === ROAD && !at.over))) || (q === ZEBRA && here === ZEBRA) || (here !== FREE && (q === ROAD || q === KERB)); };
    if (!ok(nx, nz)) {
      if (ok(nx, at.z)) { nz = at.z; at.vz = 0; } else if (ok(at.x, nz)) { nx = at.x; at.vx = 0; } else { nx = at.x; nz = at.z; at.vx = at.vz = 0; at.dirT = 0; }
    }
    p.pos.x += nx - at.x; p.pos.z += nz - at.z;
    const gone = Math.hypot(nx - at.x, nz - at.z) / Math.max(dt, 1e-3);
    at.x = nx; at.z = nz;
    if (gone > 0.35 && !still) face = Math.atan2(at.vx, -at.vz);
    if (face != null) p.yaw = turnTo(p.yaw, face, 1 - Math.exp(-dt * (gone > 0.35 ? 7 : 3)));
    at.v = (at.v || 0) + (gone - (at.v || 0)) * (1 - Math.exp(-dt * 8));
    p.gait = still || at.v < 0.16 ? 0 : at.v / 1.35;
    // (walking with others: a word to whoever is next to them)
    p.beside = 0;
    if (p.gait && !run && T.all.length > 1) for (const q of T.all) if (q !== p && q.at && !q.gone) {
      const x = q.at.x - at.x, z = q.at.z - at.z, d = Math.hypot(x, z), side = x * Math.cos(p.yaw) + z * Math.sin(p.yaw);
      if (d < 1.9 && Math.abs(side) > d * 0.6) { p.beside = -Math.sign(side); p.chat = true; break; }
    }
    p.crossing = !!at.over && !at.kerb; if (!at.over) at.kerb = false;
    at.off = here !== FREE && at.v < 0.1 ? (at.off || 0) + dt : 0; // (boxed in between a post and the kerb: somebody else takes their place when you look away)
  }
  // Someone whose way leads between the lens and you filled the picture as they passed: what of their step goes toward
  // that line is turned along it instead, round behind the camera or out beyond you, whichever is nearer. Nobody is
  // taken off the crossing for it; they walk a few metres further.
  berth(p, at, vx, vz, walker, dt) {
    at.round = false;
    const cam = this.view.camera.position;
    if (!walker || Math.abs(cam.y - p.pos.y) > 3.2) return [vx, vz];
    let ax = walker.x - cam.x, az = walker.z - cam.z;
    const L = Math.hypot(ax, az);
    if (L < 0.4 || L > 9) return [vx, vz];
    ax /= L; az /= L;
    const rx = p.pos.x - cam.x, rz = p.pos.z - cam.z, s = rx * ax + rz * az, t = Math.max(-0.4, Math.min(L, s));
    let nx = rx - ax * t, nz = rz - az * t;
    const d = Math.hypot(nx, nz), R = 1.9 - 0.7 * (Math.max(0, t) / L); // (wider by the lens, where a body is largest)
    if (d > R + 1.5) { at.way = 0; return [vx, vz]; }
    if (d < 1e-3) { nx = -az; nz = ax; } else { nx /= d; nz /= d; }
    const into = -(vx * nx + vz * nz);
    if (into > 0) {
      const k = Math.min(1, (R + 1.5 - d) / 1.2), m = into * k;
      if (!at.way) at.way = (at.vx * ax + at.vz * az) * 1.2 + s - L * 0.55 > 0 ? 1 : -1; // (chosen once: no dithering in the middle)
      vx += nx * m + ax * at.way * Math.max(m, 0.9 * k); vz += nz * m + az * at.way * Math.max(m, 0.9 * k);
      at.round = true;
    }
    if (d < R) { const f = (R - d) * 2.6; vx += nx * f; vz += nz * f; at.round = true; }
    return [vx, vz];
  }
  // which way from here, by a table of ways (felt out a few times a second)
  along(at, way, sp, dt) {
    if ((at.dirT -= dt) <= 0) {
      at.dirT = 0.18;
      const i = Math.floor((at.x - AREA.x0) / CELL), j = Math.floor((at.z - AREA.z0) / CELL), here = way[j * NX + i];
      let bx = 0, bz = 0;
      // (over a wide enough patch that they don't walk in eighths of a circle)
      for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) {
        const x = i + a, z = j + b, q = x < 0 || z < 0 || x >= NX || z >= NZ ? 65535 : way[z * NX + x], l = Math.hypot(a, b);
        if (!l || l > 3.2 || q === 65535 || q >= here) continue;
        const f = ((here - q) / l) ** 3; bx += (a / l) * f; bz += (b / l) * f;
      }
      const l = Math.hypot(bx, bz);
      if (l > 0) at.dir = Math.atan2(bx, -bz) + at.side * 0.12;
      else if (here === 65535) at.lost = true;
    }
    return [Math.sin(at.dir) * sp, -Math.cos(at.dir) * sp];
  }
  clear(x0, z0, x1, z1) {
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.4);
    for (let i = 1; i <= n; i++) if (this.kind(x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n) !== FREE) return false;
    return true;
  }
  // someone walking at us, close to our line: how much to step aside (0..1)
  oncoming(p, at, dx, dz) {
    const W = AREA.x1 - AREA.x0, peds = this.life.peds;
    for (const r of [1, 2]) {
      const cx = Math.floor(at.x + dx * r * 1.1 - AREA.x0), cz = Math.floor(at.z + dz * r * 1.1 - AREA.z0);
      for (let k = this.head[cz * W + cx] ?? -1, g = 0; k >= 0 && g < 8; k = peds[k]?.at?.next ?? -1, g++) {
        const q = peds[k];
        if (!q?.at || q === p || q.at.vx * dx + q.at.vz * dz > -0.2) continue;
        if (Math.abs(-(q.at.x - at.x) * dz + (q.at.z - at.z) * dx) < 0.75) return 1 / r;
      }
    }
    return 0;
  }
  // no car still coming over the way out
  kerbClear(at, C, e) {
    const x = at.x - C.ux * e.s * 3, z = at.z - C.uz * e.s * 3;
    for (const c of this.cars) {
      const rx = x - c.x, rz = z - c.z, l = rx * c.s + rz * c.c, o = Math.abs(-rx * c.c + rz * c.s);
      if (c.v > 1 && l > -c.l - 1 && l < c.l + 2 + c.v * 1.4 && o < c.w + 3) return false;
    }
    return true;
  }
  // a car left standing on the zebra is walked round, never through
  roundCars(x, z) {
    for (const c of this.cars) {
      const rx = x - c.x, rz = z - c.z, l = rx * c.s + rz * c.c, o = -rx * c.c + rz * c.s, L = c.l + 0.5, W = c.w + 0.5;
      if (Math.abs(l) >= L || Math.abs(o) >= W) continue;
      const dl = L - Math.abs(l), dw = W - Math.abs(o), sl = Math.sign(l) || 1, so = Math.sign(o) || 1;
      if (dl < dw) { x += c.s * dl * sl; z += c.c * dl * sl; } else { x -= c.c * dw * so; z += c.s * dw * so; }
    }
    return [x, z];
  }
  clearAll() { this.on = false; this.map = null; this.next = null; this.count = 0; this.checkT = 0; }
}

// ---------------------------------------------------------------- the map's tools
export function inPoly(P, x, z) {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < ((P[j][0] - P[i][0]) * (z - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c;
  return c;
}
// mark the squares in an outline, or within r of it (free: whether a spot under it is open after all)
function stamp(kind, poly, gx, gz, r, free) {
  const n = poly.length / 2;
  let z0 = Infinity, z1 = -Infinity;
  for (let k = 0; k < n; k++) { z0 = Math.min(z0, poly[k * 2 + 1] - gz); z1 = Math.max(z1, poly[k * 2 + 1] - gz); }
  const put = (i, j) => {
    if (i < 0 || j < 0 || i >= NX || j >= NZ || !kind[j * NX + i]) return;
    if (free?.(AREA.x0 + (i + 0.5) * CELL, AREA.z0 + (j + 0.5) * CELL)) return;
    kind[j * NX + i] = 0;
  };
  for (let j = Math.max(0, Math.floor((z0 - AREA.z0) / CELL)); j <= Math.min(NZ - 1, (z1 - AREA.z0) / CELL); j++) {
    const z = AREA.z0 + (j + 0.5) * CELL, X = [];
    for (let k = 0, q = n - 1; k < n; q = k++) {
      const az = poly[k * 2 + 1] - gz, bz = poly[q * 2 + 1] - gz;
      if ((az > z) !== (bz > z)) X.push(poly[k * 2] - gx + ((z - az) / (bz - az)) * (poly[q * 2] - poly[k * 2]));
    }
    X.sort((a, b) => a - b);
    for (let k = 0; k + 1 < X.length; k += 2) for (let i = Math.max(0, Math.ceil((X[k] - AREA.x0) / CELL - 0.5)); i <= Math.min(NX - 1, (X[k + 1] - AREA.x0) / CELL - 0.5); i++) put(i, j);
  }
  for (let k = 0, q = n - 1; k < n; q = k++) {
    const ax = poly[q * 2] - gx, az = poly[q * 2 + 1] - gz, dx = poly[k * 2] - gx - ax, dz = poly[k * 2 + 1] - gz - az, L = dx * dx + dz * dz || 1e-9;
    if (Math.max(ax, ax + dx) < AREA.x0 - 1 || Math.min(ax, ax + dx) > AREA.x1 + 1 || Math.max(az, az + dz) < AREA.z0 - 1 || Math.min(az, az + dz) > AREA.z1 + 1) continue;
    for (let j = Math.floor((Math.min(az, az + dz) - r - AREA.z0) / CELL); j <= (Math.max(az, az + dz) + r - AREA.z0) / CELL; j++) for (let i = Math.floor((Math.min(ax, ax + dx) - r - AREA.x0) / CELL); i <= (Math.max(ax, ax + dx) + r - AREA.x0) / CELL; i++) {
      const x = AREA.x0 + (i + 0.5) * CELL - ax, z = AREA.z0 + (j + 0.5) * CELL - az, t = Math.min(1, Math.max(0, (x * dx + z * dz) / L));
      if (Math.hypot(x - dx * t, z - dz * t) < r + 0.2) put(i, j); // (0.2: most of the way to a square's corner)
    }
  }
}
function flood(kind, region, c, n) {
  const Q = [c]; region[c] = n;
  while (Q.length) {
    const k = Q.pop(), i = k % NX;
    for (const d of [i ? -1 : 0, i < NX - 1 ? 1 : 0, -NX, NX]) { const q = k + d; if (d && q >= 0 && q < kind.length && kind[q] === FREE && !region[q]) { region[q] = n; Q.push(q); } }
  }
}
// how far every free square is from c on foot (tenths of a square; 65535: no way), a little further along walls
function ways(kind, c) {
  const D = new Uint16Array(kind.length).fill(65535), B = Array.from({ length: 32 }, () => []);
  D[c] = 0; B[0].push(c);
  let left = 1;
  for (let d = 0; left && d < 65000; d++) {
    const b = B[d & 31];
    for (let n = 0; n < b.length; n++) {
      const k = b[n]; left--;
      if (D[k] !== d) continue;
      const i = k % NX, j = (k - i) / NX;
      for (const [dx, dz, w] of D8) {
        const x = i + dx, z = j + dz;
        if (x < 1 || z < 1 || x >= NX - 1 || z >= NZ - 1) continue;
        const q = z * NX + x;
        if (kind[q] !== FREE || (dx && dz && (kind[j * NX + x] !== FREE || kind[z * NX + i] !== FREE))) continue;
        const v = d + w + (kind[q - 1] !== FREE || kind[q + 1] !== FREE || kind[q - NX] !== FREE || kind[q + NX] !== FREE ? 7 : 0);
        if (v < D[q]) { D[q] = v; B[v & 31].push(q); left++; }
      }
    }
    b.length = 0;
  }
  return D;
}
