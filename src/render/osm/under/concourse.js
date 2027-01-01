import { SIGNS_OF } from '../metroStyle.js';
import { hangSigns, signFace } from './wayfinding.js';
import * as THREE from 'three';
import { planUnder, clearOf, DEPTH, halfOf, OPEN } from './plan.js';
import { Field, CEIL, oneSided, less } from './field.js';
import { Kit, K, N as WIN, surfaceFix, surfaceMaterial, paint, ADS, adUV, AD_GLOW, PANELS, PANEL_GLOW, panelUV } from './surfaces.js';
import { lessRing, inRing, opening, glassMesh, lowDoors, leafMesh, moveDoors, IN, GAP } from './deepLook.js';
import { parted, partedWall, fronts } from './arcadeLook.js';
import { sweptRoof, roofAt, BOX } from './sweptRoof.js';
import { pavilion, boardTexture, backOf, BOARD, TALL } from './pavilion.js';
import { gpuOnly, signTexture as lettering } from '../../lean.js';
import { deepPaint, machineShape, machines } from '../../vend/machine.js';

// THE STATIONS UNDER THE STREET: a tile's concourse (plan.js, field.js), the halls over its platforms, the stairs between
// them and the ways up to the pavement, in glazed tile and steel (surfaces.js). railways.js lays the tracks and the tubes,
// and asks hall() for each platform, then build() for the rest.
//
// A stairwell X: { m: [x, z] its first step, u: which way it runs, run, hw, y0, y1: its height there and at its end, c0 }.
// It always ends at a door of the concourse: one from the street runs down to it, one from a platform up.
const WHITE = [1, 1, 1], STONE = paint('#b9b5ab'), DARK = paint('#4a4c50'), STEEL = [1, 1, 1], BLUE = paint('#1f5fa8');
const SIDE = 5, EDGE = 1.55, PLAT = 1.1, TOP = 5.2, SLOPE = 0.56, STEEP = 0.72, SW = 1.2, DOOR = 2.5;  // m: a platform beside the track; its edge from the track's middle; its height; the hall's; a stair's slope and half-width
const ORDER = -7;                                                           // (drawn before the street, and before the lids of its openings: below)

let MASK = null;
// the opening in the pavement: the stairwell is drawn first of all, then a lid over it that has a depth and no colour, so
// that the pavement, drawn after, is behind the lid and leaves the stairwell as it is. (Seen from below there is no lid.)
function maskMaterial() {
  return (MASK ||= new THREE.ShaderMaterial({
    vertexShader: '#include <common>\nvoid main() { vec4 p = modelViewMatrix * vec4(position, 1.0); p.xyz *= 1.0 - 0.06 / max(0.6, length(p.xyz)); gl_Position = projectionMatrix * p; }',
    fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }', colorWrite: false,
  }));
}

// the part of a - b inside the tile, or null
function within([ax, az], [bx, bz], S) {
  let f = 0, g = 1; const dx = bx - ax, dz = bz - az;
  for (const [a, d] of [[ax, dx], [az, dz]]) {
    if (Math.abs(d) < 1e-9) { if (a < 0 || a > S) return null; continue; }
    const p = -a / d, q = (S - a) / d; f = Math.max(f, Math.min(p, q)); g = Math.min(g, Math.max(p, q));
  }
  return g > f ? [[ax + dx * f, az + dz * f], [ax + dx * g, az + dz * g]] : null;
}
// how far (x, z) is from the line L of [x, z]
const fromLine = (L, x, z) => { let b = Infinity; for (let i = 1; i < L.length; i++) { const [ax, az] = L[i - 1], dx = L[i][0] - ax, dz = L[i][1] - az, k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); b = Math.min(b, Math.hypot(x - ax - dx * k, z - az - dz * k)); } return b; };
// a stair's shaft has a ceiling that slopes with it, a storey over its steps: where along it that comes up through the floor above
const comesUp = (run) => run - (CEIL - 0.15) / SLOPE;
// what holds you beside a platform's stair, on it and round it: its two parapets, as high as the steps beside them and a rail more, and
// the wall at the back of it, where it has gone up through the ceiling. [ax, az, ay, bx, bz, by, how high its top is]
function parapet({ m: [mx, mz], u: [ux, uz], run, hw, y0, y1, c1 }, guards) {
  const at = (s, a) => [mx + ux * s - uz * a, mz + uz * s + ux * a], end = Math.min(run, c1), n = Math.ceil(end / 1.2);
  for (const a of [-hw - 0.05, hw + 0.05]) for (let i = 0; i < n; i++) { const p = at((end * i) / n, a), q = at((end * (i + 1)) / n, a); guards.push([...p, y0, ...q, y0, y0 + ((y1 - y0) * end * (i + 1)) / n / run + 1.05]); }
  guards.push([...at(end, -hw), y0, ...at(end, hw), y0, y0 + Math.min(2.5, ((y1 - y0) * end) / run - 1.55)]); // (lower than whoever is on the steps over it)
}
const NO_WELLS = [];
// (an island between two lines: each side's own. o: which side of it, from the track the hall was laid by)
const lineBy = (L, o) => (Array.isArray(L) ? L[o > 0 ? 1 : 0] : L);
export class Under {
  constructor({ S, gnd, surf, mobile, jp, style = 'box', roads = null, onTrack = () => false, way = null, meet = (x, z) => [x, z], level = null }) {
    this.opts = arguments[0]; this.lower = []; // (lower: the storeys under this one, each a station floor like it: storey())
    this.style = style; // (how the city builds its stations: metroStyle.js)
    this.meet = meet; // (a point of the tile's edge, where the next tile has it: field.js)
    this.onTrack = onTrack; // (would a train come through this stair?)
    this.S = S; this.surf = surf; this.gnd = gnd; this.jp = jp; this.mobile = mobile; this.roads = roads?.T ? roads : null; // (the road tunnels: roads.js)
    this.field = new Field(S, gnd, this.roads && ((x, z) => roads.drop(x, z)), level); this.kit = new Kit(); this.kit.way = way; this.wells = []; this.halls = []; this.paint = new Map(); this.signs = []; this.masks = []; this.exits = [];
    this.at = null;
  }

  // ANOTHER STOREY UNDER THIS ONE, its floor at the height level: what is told of a station at large (its signs, its ways in, its lifts and
  // seats) is this one's; the floor, its walls and what stands on it, its own
  storey(level) {
    const U = new Under({ ...this.opts, roads: null, level });
    for (const k of ['signs', 'masks', 'exits']) U[k] = this[k]; U.seats = this.seats ||= []; U.vends = this.vends ||= []; U.lifts = this.lifts ||= [];
    this.lower.push(U); return U;
  }
  // a stair from the storey L up to this one: its first step at m, heading for `to`; line: whose trains it leads down to. (join: where it
  // comes up, the floor is made wide enough to walk round it)
  between(L, { m, to, line, join }, guards) {
    const l = Math.hypot(to[0] - m[0], to[1] - m[1]) || 1, u = [(to[0] - m[0]) / l, (to[1] - m[1]) / l], y0 = L.field.y(...m), at = (s) => [m[0] + u[0] * s, m[1] + u[1] * s];
    let run = 9, y1 = 0; for (let k = 0; k < 4; k++) { y1 = this.field.y(...at(run)); run = (y1 - y0) / SLOPE; }
    const X = { m, u, run, hw: SW, y0, y1, plat: true, storey: true, tall: CEIL, col: BLUE, line, c0: (CEIL - 2.35) / SLOPE, c1: CEIL / SLOPE + 0.25, sloped: true, cc: comesUp(run) - 0.1 };
    this.wells.push(X); parapet(X, guards); (L.cuts ||= []).push({ m, u, s0: X.c0, s1: X.c1, w: SW + 0.12 }); (L.ups ||= []).push({ X, of: this });
    L.field.put([at(-2.4), at(X.c1 + 0.4)], SW + 0.7); this.field.put([at(join ? 1 : run + 1), at(run + 3.4)], join ? SW + 2.6 : 1.9);
    return X;
  }

  // ---------------------------------------------------------------- a platform and the hall round it
  // P, N, y: the track's points along it (their normals, the rail's height); side: ±1, where the other track lies or the platform
  // goes; lanes: how far off each of the tracks in this hall is at each point, this one's (0) with them, or null; back: { floors, guards }, for the feet
  // rises: its stairs, where they are known: [{ s: how far along its foot is, way: ±1, to: [x, z] where it heads, if not straight on }]
  // (on: which of the hall's islands it stands on, if there are more); downs: stairs from the platform down to a storey under it, X.to: [{ s, way, to }]
  hall({ P, N, y, side, lanes, band, name, en, floors, guards = [], line = null, rises = null, downs = [], doors: doorways = null, rails = null, voids = [], sides = null, open = [] }) {
    const n = P.length, kit = this.kit, s0 = P[0].s, len = P[n - 1].s - s0, col = band ? paint(band) : BLUE;
    // (the tracks from one side to the other; a platform goes wherever two are far enough apart, else outside them all)
    const Q = [...(lanes || [P.map(() => 0)])].sort((a, b) => a[n >> 1] - b[n >> 1]), one = Q.length === 1, F = Q[0], E = Q[Q.length - 1], lo0 = Math.min(...F), hi0 = Math.max(...E);
    const isles = []; for (let k = 0; k + 1 < Q.length; k++) if (Q[k].every((v, i) => Q[k + 1][i] - v >= (rises ? 5 : 8.1))) isles.push([(i) => Q[k][i] + EDGE, (i) => Q[k + 1][i] - EDGE]);
    const island = isles.length > 0;
    const plats = one ? [[() => EDGE, () => EDGE + SIDE]] : island ? isles : [[() => lo0 - EDGE - SIDE, (i) => F[i] - EDGE], [(i) => E[i] + EDGE, () => hi0 + EDGE + SIDE]];
    const o0 = one || island ? lo0 - 2.6 : lo0 - EDGE - SIDE, o1 = one || !island ? hi0 + EDGE + SIDE : hi0 + 2.6;
    // (its two walls: straight, or, a real station's, along the tracks beside them)
    const w0 = rises ? (i) => F[i] - 2.6 : () => o0, w1 = rises ? (i) => E[i] + 2.6 : () => o1;
    const loc = (s) => { let i = 0; while (i < n - 2 && P[i + 1].s - s0 < s) i++; const f = Math.max(0, Math.min(1, (s - P[i].s + s0) / (P[i + 1].s - P[i].s || 1))), a = P[i], b = P[i + 1], l = (u, v) => u + (v - u) * f; let nx = l(N[i][0], N[i + 1][0]), nz = l(N[i][1], N[i + 1][1]); const m = Math.hypot(nx, nz) || 1; nx /= m; nz /= m; return { x: l(a.x, b.x), z: l(a.z, b.z), nx: nx * side, nz: nz * side, y: l(y[i], y[i + 1]), i, f }; };
    const val = (fn, q) => fn(q.i) + (fn(Math.min(n - 1, q.i + 1)) - fn(q.i)) * q.f;
    // the stairs up: two to a platform, away from its ends, where the concourse over them stays in the tile
    const M = 11, inTile = (x, z, m = M) => x > m && z > m && x < this.S - m && z < this.S - m, mine = [];
    // (each way along, at the places that suit it best; a platform that got none that way, deep down or crossed by other lines, is gone
    // over again closely, its stair as long as it takes: past the ceiling it is in a shaft of its own, and may run on beyond the platform's end)
    const WAYS = [[-1, [0.3, 0.38, 0.22, 0.46, 0.54]], [1, [0.7, 0.62, 0.78, 0.54, 0.46]]], LAST = [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74, 0.18, 0.82, 0.12, 0.88].flatMap((f) => [[-1, [f]], [1, [f]]]);
    // (each island in its own line's colour, and the wall across from it: Shibuya's, brown and red)
    const tint = (k) => { if (sides) return paint(sides[k]); const c = rises && line && line(k)?.colour; return c ? paint(c) : col; };
    if (rises) for (const R of rises) {
      const [a, b] = plats[R.on || 0], s = Math.max(0, Math.min(len, R.s)), q = loc(s), o = (val(a, q) + val(b, q)) / 2, x = q.x + q.nx * o, z = q.z + q.nz * o, py = q.y + PLAT, out = s < 0.5 || s > len - 0.5;
      let ux = q.nz * side * R.way, uz = -q.nx * side * R.way; if (R.to) { const l = Math.hypot(R.to[0] - x, R.to[1] - z); ux = (R.to[0] - x) / l; uz = (R.to[1] - z) / l; }
      let run = 11, top = 0; for (let k = 0; k < 4; k++) { top = this.field.y(x + ux * run, z + uz * run); run = (top - py) / SLOPE; }
      const X = { m: [x, z], u: [ux, uz], run, hw: SW, y0: py, y1: top, plat: true, fenced: true, on: a, col: tint(R.on || 0), exits: R.exits, wall: 0, s0: s, sloped: true, cc: comesUp(run) - 0.1, line: line && line(R.on || 0, [q.nz * side, -q.nx * side]) }, k = (d) => s + R.way * d;
      // (from the platform's very end: out through a door in the hall's end wall)
      if (out) { X.shaft = true; X.at = 0; X.c0 = Math.max(0.7, run - (CEIL + 0.6) / SLOPE); X.c1 = run; X.hole = [s, s, o - SW - 0.12, o + SW + 0.12]; X.foot = s < 1 ? [0, 5] : [len - 5, len]; X.end = [o * side - SW - 0.06, o * side + SW + 0.06]; }
      else { X.c0 = (TOP - PLAT - 2.35) / SLOPE; X.c1 = (TOP - PLAT) / SLOPE + 0.25; X.hole = [Math.min(k(X.c0), k(X.c1)), Math.max(k(X.c0), k(X.c1)), o - SW - 0.12, o + SW + 0.12]; X.foot = [Math.min(k(0), k(run)), Math.max(k(0), k(run))]; mine.push(X); }
      this.wells.push(X); (this.own ||= []).push(X); this.band = col;
    }
    // (and down through the platform's floor: open over its last steps, with a parapet round that)
    const pits = downs.map(({ s, way, to, says }) => {
      const [a, b] = plats[0], q = loc(s), o = (val(a, q) + val(b, q)) / 2, u = [q.nz * side * way, -q.nx * side * way], y1 = q.y + PLAT, y0 = to.field.level, run = (y1 - y0) / SLOPE, m = [q.x + q.nx * o - u[0] * run, q.z + q.nz * o - u[1] * run], open = comesUp(run), at = (d, e) => [m[0] + u[0] * d - u[1] * e, m[1] + u[1] * d + u[0] * e], w = SW + 0.05;
      const X = { m, u, run, hw: SW, y0, y1, plat: true, storey: true, pit: true, sloped: true, open, tall: CEIL, col, on: a, line: line && line(0, u), c0: (CEIL - 2.35) / SLOPE, c1: CEIL / SLOPE + 0.25, hole: [Math.min(s, s - way * (run - open)), Math.max(s, s - way * (run - open)), o - SW - 0.1, o + SW + 0.1], foot: [Math.min(s, s - way * (run - open)), Math.max(s, s - way * (run - open))] };
      parapet(X, guards); guards.push([...at(open, -w), y1, ...at(run, -w), y1], [...at(open, w), y1, ...at(run, w), y1], [...at(open - 0.05, -w), y1, ...at(open - 0.05, w), y1]);
      if (says) { const g = at(open - 0.4, 0); (this.platSigns ||= []).push({ x: g[0], y: y1 + 2.55, z: g[1], t: u, s, w: 4.2, top: q.y + TOP, mine: [], says }); }
      to.wells.push(X); (to.cuts ||= []).push({ m, u, s0: X.c0, s1: X.c1, w: SW + 0.12 }); to.field.put([at(-2.4, 0), at(X.c1 + 0.4, 0)], SW + 0.7); return X;
    });
    if (!rises) for (const [a, b] of plats) for (const [slope, ways, m] of [[SLOPE, WAYS, M], [SLOPE, LAST, M], [STEEP, LAST, M], [STEEP, LAST, 4.5]]) { const had = mine.length; if (ways === LAST && mine.some((X) => X.on === a)) break;
     for (const [way, F] of ways) { if (ways === LAST && mine.length > had) break; for (const f of F) {
      const s = len * f, q = loc(s), A = val(a, q), B = val(b, q), o = island ? (A + B) / 2 : !one && a === plats[0][0] ? A + SW + 0.12 : B - SW - 0.12;
      const ux = q.nz * side * way, uz = -q.nx * side * way, // (along the track, the way s grows: railways.js normals)
         x = q.x + q.nx * o, z = q.z + q.nz * o, py = q.y + PLAT;
      let run = 11, top = 0; for (let k = 0; k < 4; k++) { top = this.field.y(x + ux * run, z + uz * run); run = (top - py) / slope; }
      const c1 = (TOP - PLAT) / slope + 0.25;
      if (!(run > 6) || (ways === LAST ? s + way * (c1 + 1) < 0 || s + way * (c1 + 1) > len : run > len * 0.45) || !inTile(x + ux * (run + 4), z + uz * (run + 4), m) || !inTile(x, z, m)) continue;
      const X = { m: [x, z], u: [ux, uz], run, hw: SW, y0: py, y1: top, plat: true, on: a, col, wall: island ? 0 : 1, s0: s, line: line && line(island || one ? 0 : Math.sign((o - (o0 + o1) / 2) * side) * -1, [q.nz * side, -q.nx * side]) };
      X.c0 = Math.max(1, (TOP - PLAT - 2.35) / slope); // (from here on it goes up through the hall's ceiling)
      X.brink = m < M; X.c1 = c1; // (and here it is through it: the ceiling goes on underneath)
      const k = (d) => s + way * d; X.hole = [Math.min(k(X.c0), k(X.c1)), Math.max(k(X.c0), k(X.c1)), o - SW - 0.12, o + SW + 0.12]; X.foot = [Math.min(k(0), k(run)), Math.max(k(0), k(run))];
      if (this.crosses(X) || this.roads?.stair(X) || this.onTrack(X)) continue; // (another line's stair is in the way: a little further along, then)
      mine.push(X); this.wells.push(X); break;
     } }
    }
    for (const X of mine) parapet(X, guards);
    // (none all along it: another line runs right over the platform (Sangen-jaya), or it lies on the map tile's edge, where no concourse
    // can. Out through a door in the wall at its back, then, and up away from the tracks into a hall of its own)
    const doors = [];
    if (rises) doors.push(...this.own.filter((X) => X.end)); else if (!island) for (const [a, b] of plats) {
      if (mine.some((X) => X.on === a)) continue;
      const d = !one && a === plats[0][0] ? -1 : 1, o = d > 0 ? o1 : o0;
      find: for (const slope of [SLOPE, STEEP]) for (const f of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8, 0.12, 0.88]) {
        const s = len * f, q = loc(s), ux = q.nx * d, uz = q.nz * d, x = q.x + q.nx * o, z = q.z + q.nz * o, py = q.y + PLAT;
        let run = 8, top = 0; for (let k = 0; k < 4; k++) { top = this.field.y(x + ux * run, z + uz * run); run = Math.max(2.4, Math.abs(top - py) / slope); }
        const e = [x + ux * (run + 5), z + uz * (run + 5)]; if (Math.abs(top - py) > run * slope + 0.05 || !inTile(...e) || !inTile(e[0] - uz * 9, e[1] + ux * 9) || !inTile(e[0] + uz * 9, e[1] - ux * 9)) continue;
        const X = { m: [x, z], u: [ux, uz], run, hw: SW, y0: py, y1: top, plat: true, shaft: true, on: a, col, wall: 1, s0: s, line: line && line(0, [q.nz * side, -q.nx * side]) };
        X.c0 = Math.max(0.7, run - (CEIL + 0.6) / slope); X.c1 = run; X.hole = [s - SW - 0.06, s + SW + 0.06, val(a, q), val(b, q)]; X.foot = [s - SW - 0.4, s + SW + 0.4];
        if (this.crosses(X) || this.roads?.stair(X) || this.onTrack(X)) continue;
        if (this.roads && [-8, 0, 8].some((t) => { const h = [e[0] - uz * t, e[1] + ux * t], y = this.field.y(...h); return this.roads.blocks(...h, y - 0.3, y + CEIL + 0.3, 5); })) continue;
        doors.push(X); this.wells.push(X); X.at = d;
        this.halls.push({ P: [[e[0] - uz * 9, e[1] + ux * 9], [e[0] + uz * 9, e[1] - ux * 9]], hw: 5, holes: [], name, en });
        break find;
      }
    }
    if (!rises) for (const [p] of plats) if (![...mine, ...doors].some((X) => X.on === p)) {
      (this.noStair ||= []).push(name); // (told by scripts/rail-lab/exits.mjs)
      // (right under another line's platforms, as New York's Chambers Street: no stair gets up through that. A lift does, to the street:
      // earthView.js takes you)
      const [a, b] = plats.find((q) => q[0] === p), s = Math.min(len - 3, 8 + 6 * Math.max(0, Math.round((len / 2 - 8) / 6))), q = loc(s), A = val(a, q), B = val(b, q), o = island ? (A + B) / 2 : Math.abs(A - o0) < 0.3 ? A + 1.2 : B - 1.2, t = [-q.nz, q.nx];
      const x = q.x + q.nx * o, z = q.z + q.nz * o, y0 = q.y + PLAT; kit.room([0, -9, 9, TOP - PLAT], [0, 0]);
      this.lift(x, y0, z, t, col, guards, name);
    }
    if (rises) this.halls.push({ P: [[P[0].x, P[0].z], [P[n - 1].x, P[n - 1].z]], hw: 5, holes: [], name, en });
    else if (mine.length) { // the concourse over it, as wide as its stairs need
      const lo = Math.min(...mine.map((X) => X.hole[2])) - 2.6, hi = Math.max(...mine.map((X) => X.hole[3])) + 2.6, m = (lo + hi) / 2, a = Math.min(...mine.map((X) => X.foot[0])) - 5, b = Math.max(...mine.map((X) => X.foot[1])) + 5, L = [];
      for (let s = a; ; s = Math.min(b, s + 8)) { const q = loc(Math.max(0, Math.min(len, s))), over = s < 0 ? s : Math.max(0, s - len), // (a long stair comes up past the platform's end, either one)
        x = q.x + q.nx * m + q.nz * side * over, z = q.z + q.nz * m - q.nx * side * over; 
        // (by the tile's edge it keeps just inside: the stairs there still come up into it)
        const cx = Math.max(M + 0.1, Math.min(this.S - M - 0.1, x)), cz = Math.max(M + 0.1, Math.min(this.S - M - 0.1, z)); if (Math.hypot(cx - x, cz - z) < 14) L.push([cx, cz]); if (s >= b) break; }
      // (a stair runs straight where the platform bends, so the hall is made wide enough to reach the top of each)
      const reach = (X) => Math.max(...[1.2, 3].map((d) => fromLine(L, X.m[0] + X.u[0] * (X.run + d), X.m[1] + X.u[1] * (X.run + d))));
      for (let i = mine.length - 1; i >= 0; i--) if (!(reach(mine[i]) < 20)) { this.wells.splice(this.wells.indexOf(mine[i]), 1); mine.splice(i, 1); } // (a platform on a hairpin: no hall gets there)
      const off = Math.max(0, ...mine.map(reach));
      const hw = Math.max(5, Math.min(11, (hi - lo) / 2), off + 2);
      // (where the tile's edge keeps it up in a road tunnel's way, it stops short of that: under/roads.js)
      const inRoad = (x, z) => { const y = this.field.y(x, z); return this.roads.blocks(x, z, y - 0.3, y + CEIL + 0.3, Math.min(8, hw + 0.4)); };
      if (L.length > 1 && mine.length) for (const Q of this.roads ? clearOf(L, inRoad) : [L]) this.halls.push({ P: Q, hw, holes: mine.map((X) => [X.m[0] + X.u[0] * X.c0, X.m[1] + X.u[1] * X.c0, X.m[0] + X.u[0] * X.run, X.m[1] + X.u[1] * X.run, SW + 0.5]), name, en });
    }
    // (one on the brink of the tile, where no passage of ours can join on: its hall has an arm in from there)
    for (const X of mine) if (X.brink) {
      const c = [X.m[0] + X.u[0] * (X.run + 2), X.m[1] + X.u[1] * (X.run + 2)], i = [[c[0], 1, 0], [c[1], 0, 1], [this.S - c[0], -1, 0], [this.S - c[1], 0, -1]].sort((a, b) => a[0] - b[0])[0];
      this.halls.push({ P: [c, [c[0] + i[1] * 11, c[1] + i[2] * 11]], hw: 2.6, holes: [], name, en });
    }
    // ---- drawn stretch by stretch
    const cuts = new Set([0, len]); for (let i = 1; i < n - 1; i++) cuts.add(P[i].s - s0); for (const X of [...mine, ...doors, ...pits]) { cuts.add(Math.max(0, X.hole[0])); cuts.add(Math.min(len, X.hole[1])); }
    // (openings in the floor over it, as outlines in metres along the hall and across: this floor's own are cut as they lie, in raise())
    const along = (x, z) => { let a = 0, b = len; for (let k = 0; k < 40; k++) { const m = (a + b) / 2, q = loc(m); if ((x - q.x) * q.nz * side - (z - q.z) * q.nx * side > 0) a = m; else b = m; } const q = loc(a); if (a < 0.01 || a > len - 0.01) a += (x - q.x) * q.nz * side - (z - q.z) * q.nx * side; return [a, (x - q.x) * q.nx + (z - q.z) * q.nz]; };
    const holes = voids.map((R) => { const V = { ring: R, top: this.field.y(...R[0]), under: y[n >> 1] + TOP, foot: y[n >> 1] + PLAT, so: R.map((p) => along(...p)) }; (this.voids ||= []).push(V); return V; }), holed = (s, o) => holes.some((V) => inRing(V.so, s, o));
    const C = [...cuts].sort((a, b) => a - b).filter((s, i, A) => !i || s - A[i - 1] > 0.02), mid = (o0 + o1) / 2;
    for (let c = 0; c + 1 < C.length; c++) {
      const p = loc(C[c]), q = loc(C[c + 1]), l = Math.hypot(q.x - p.x, q.z - p.z) || 1, dir = [(q.x - p.x) / l, (q.z - p.z) / l];
      // (surfaces.js counts across a hall along [-dir.z, dir.x])
      const sg = Math.sign(p.nx * -dir[1] + p.nz * dir[0]) || 1, B = [0, Math.min(o0 * sg, o1 * sg), Math.max(o0 * sg, o1 * sg)];
      const side0 = (r) => { const a = val(w0, r) * sg, b = val(w1, r) * sg; return a < b ? [a, b] : [b, a]; }, Wp = side0(p), Wq = side0(q), at = (r, s, o, h, u, v, over = h) => [r.x + r.nx * o, r.y + h, r.z + r.nz * o, u ?? s, v ?? o, over, o * sg, ...(r === p ? Wp : Wq)], p0 = val(w0, p), p1 = val(w1, p), q0 = val(w0, q), q1 = val(w1, q);
      const flat = (kind, a0, b0, a1, b1, h, up, color, over = 0) => kit.poly(kind, [at(p, C[c], a0, h, null, null, over), at(p, C[c], b0, h, null, null, over), at(q, C[c + 1], b1, h, null, null, over), at(q, C[c + 1], a1, h, null, null, over)], [0, up, 0], color);
      const up = (kind, a, b, h0, h1, face, color, base = 0) => kit.poly(kind, [at(p, C[c], a, h0, C[c], h0, h0 - base), at(q, C[c + 1], b, h0, C[c + 1], h0, h0 - base), at(q, C[c + 1], b, h1, C[c + 1], h1, h1 - base), at(p, C[c], a, h1, C[c], h1, h1 - base)], [p.nx * face, 0, p.nz * face], color);
      kit.room([0, B[1], B[2], TOP + 0.4], dir); flat(K.rough, p0, p1, q0, q1, -0.42, 1, DARK);
      kit.room([0, B[1], B[2], TOP - PLAT], dir);
      for (const [a, b] of plats) {
        const a0 = val(a, p), a1 = val(a, q), b0 = val(b, p), b1 = val(b, q);
        const pit = pits.find((X) => X.on === a && (C[c] + C[c + 1]) / 2 > X.hole[0] && (C[c] + C[c + 1]) / 2 < X.hole[1]);
        if (pit) { flat(K.floor, a0, pit.hole[2], a1, pit.hole[2], PLAT, 1, WHITE, 0); flat(K.floor, pit.hole[3], b0, pit.hole[3], b1, PLAT, 1, WHITE, 0); }
        else flat(K.floor, a0, b0, a1, b1, PLAT, 1, WHITE, 0);
        for (const [e0, e1, s] of [[a0, a1, 1], [b0, b1, -1]]) {
          if (Math.min(Math.abs(e0 - o0), Math.abs(e0 - o1)) < 0.3 || Math.abs(e1 - o1) < 0.3) continue; // (against the wall)
          up(K.rough, e0, e1, -0.42, PLAT, -s, STONE);
          flat(K.paint, e0, e0 + s * 0.14, e1, e1 + s * 0.14, PLAT + 0.006, 1, WHITE, 0.02); flat(K.guide, e0 + s * 0.8, e0 + s * 1.1, e1 + s * 0.8, e1 + s * 1.1, PLAT + 0.008, 1, WHITE, 0);
        }
      }
      kit.room([0, B[1], B[2], TOP - PLAT], dir);
      for (const [o, e, d] of [[p0, q0, -1], [p1, q1, 1]]) {
        if (!doors.some((X) => X.at === d && (C[c] + C[c + 1]) / 2 > X.hole[0] && (C[c] + C[c + 1]) / 2 < X.hole[1])) { up(K.wall, o, e, -0.42, TOP, -d, tint(d < 0 ? 0 : sides ? 1 : plats.length - 1), PLAT); continue; }
        up(K.wall, o, e, -0.42, PLAT, -d, col, PLAT); up(K.wall, o, e, PLAT + DOOR, TOP, -d, col, PLAT);
      }
      // London's and Paris' round vault: tiled, in from each wall and over the tracks, but where a stair goes up through it
      const sm0 = (C[c] + C[c + 1]) / 2; if ((this.style === 'ring' || this.style === 'vault') && !mine.some((X) => sm0 > X.hole[0] - 0.05 && sm0 < X.hole[1] + 0.05)) {
        const half = (o1 - o0) / 2, foot = 2.35, V = (i) => { const a = (Math.PI * i) / 12; return [mid - Math.cos(a) * half, foot + Math.sin(a) * (TOP - 0.03 - foot)]; };
        for (let i = 0; i < 12; i++) { const [oa, ha] = V(i), [ob, hb] = V(i + 1), w = (oa + ob) / 2 - mid, pt = (r, s, o, h, v) => [r.x + r.nx * o, r.y + h, r.z + r.nz * o, s, v, h - PLAT], l = Math.hypot(w / half, 1) || 1;
          kit.poly(K.wall, [pt(p, C[c], oa, ha, 2.9 + i * 0.6), pt(q, C[c + 1], oa, ha, 2.9 + i * 0.6), pt(q, C[c + 1], ob, hb, 3.5 + i * 0.6), pt(p, C[c], ob, hb, 3.5 + i * 0.6)], [(-p.nx * w) / half / l, -1 / l, (-p.nz * w) / half / l], WHITE); }
      }
      const sm = (C[c] + C[c + 1]) / 2, H = mine.filter((X) => sm > X.hole[0] && sm < X.hole[1]).sort((a, b) => a.hole[2] - b.hole[2]); let o = p0, e = q0;
      const lid = (a0, b0, a1, b1) => { if (!holes.length) { flat(K.ceil, a0, b0, a1, b1, TOP, -1, WHITE, TOP - PLAT); return; }
        let L = [[[C[c], a0], [C[c], b0], [C[c + 1], b1], [C[c + 1], a1]]]; for (const V of holes) L = L.flatMap((q) => lessRing(q, V.so));
        for (const q of L) kit.poly(K.ceil, q.map(([s, v]) => { const f = (s - C[c]) / (C[c + 1] - C[c]), A = at(p, s, v, TOP, null, null, TOP - PLAT), B = at(q1r, s, v, TOP, null, null, TOP - PLAT); return A.map((k, i) => k + (B[i] - k) * f); }), [0, -1, 0]); }, q1r = q;
      for (const X of H) { if (X.hole[2] > o + 0.01) lid(o, X.hole[2], e, X.hole[2]); o = Math.max(o, X.hole[3]); e = Math.max(e, X.hole[3]); }
      if (o < p1 - 0.01) lid(o, p1, e, q1);
      for (const [a, b] of plats) { const lo = Math.min(val(a, p), val(a, q)), hi = Math.max(val(b, p), val(b, q)), pit = pits.find((X) => X.on === a && sm > X.hole[0] && sm < X.hole[1]);
        for (const [u, v] of pit ? [[lo, pit.hole[2]], [pit.hole[3], hi]] : [[lo, hi]]) floors.push({ P: [{ x: p.x, z: p.z, s: 0 }, { x: q.x, z: q.z, s: l }], N: [[p.nx, p.nz], [q.nx, q.nz]], y: [p.y + PLAT, q.y + PLAT], lo: u, hi: v, plat: true, under: true, part: true }); }
    }
    // columns down an island's middle; posters on the walls across the tracks; benches against the wall
    const free = (s) => ![...mine, ...doors, ...pits].some((X) => s > X.foot[0] - 1.2 && s < X.foot[1] + 1.2);
    // New York's steel: columns along the platforms' edges and between the tracks, every 15 feet, a beam across over each row
    if (this.style === 'steel') for (let s = 3; s < len - 2; s += 4.57) {
      const q = loc(s), t = [-q.nz, q.nx], ink = paint('#24523f'); kit.room([0, -9, 9, TOP - PLAT], [0, 0]);
      const post = (o, h) => { const x = q.x + q.nx * o, z = q.z + q.nz * o; kit.block(K.paint, x, q.y + h, z, t, 0.3, TOP - h, 0.05, ink); for (const e of [-0.14, 0.14]) kit.block(K.paint, x + t[0] * e, q.y + h, z + t[1] * e, t, 0.04, TOP - h, 0.26, ink); };
      for (const [a, b] of plats) for (const [e, d] of [[val(a, q), 1], [val(b, q), -1]]) if (Math.min(Math.abs(e - o0), Math.abs(e - o1)) > 0.5 && free(s)) post(e + d * 0.95, PLAT);
      for (let k = 0; k + 1 < Q.length; k++) { const a = Q[k][q.i], b = Q[k + 1][q.i]; if (b - a > 3.5 && b - a < 8) post((a + b) / 2, -0.42); }
      if (free(s)) kit.block(K.paint, q.x + q.nx * mid, q.y + TOP - 0.32, q.z + q.nz * mid, t, 0.26, 0.3, o1 - o0, ink);
    }
    for (let s = 5; s < len - 4; s += 6) {
      const q = loc(s), t = [-q.nz, q.nx], put = (o, h) => [q.x + q.nx * o, q.y + h, q.z + q.nz * o]; kit.room([0, -9, 9, TOP - PLAT], [0, 0]);
      if (island) { // (none right in front of a stair)
        for (const [a, b] of plats) { if ([...mine, ...pits].some((X) => (X.on === a || !rises) && s > X.foot[0] - 5 && s < X.foot[1] + 5)) continue; const mo = (val(a, q) + val(b, q)) / 2, [x, h, z] = put(mo, PLAT); if (this.deepLook || this.tiledLook) { if (![-0.9, 0, 0.9].some((e) => holed(s, mo + e) || holed(s + e, mo))) kit.round(K.column, x, h, z, 0.42, TOP - PLAT, tint(plats.findIndex((q) => q[0] === a))); continue; } kit.block(K.wall, x, h, z, t, 0.6, TOP - PLAT, 0.6, tint(plats.findIndex((q) => q[0] === a))); kit.block(K.steel, x, h, z, t, 0.64, 0.16, 0.64, STEEL); } }
      if (!island) for (const o of one ? [o1] : [o0, o1]) if (free(s) && Math.round(s / 6) % 3 === 1) { const e = o + (o === o0 ? 0.42 : -0.42), [x, h, z] = put(e, PLAT + 0.4), f = o === o0 ? 1 : -1; (this.seats ||= []).push([x, h - 0.4, z, Math.atan2(q.nx * f, q.nz * f), 0.47, 0.75]); kit.block(K.paint, x, h, z, t, 2, 0.07, 0.46, paint('#2f4f6f')); for (const d of [-0.8, 0.8]) kit.block(K.steel, x + t[0] * d, h - 0.4, z + t[1] * d, t, 0.06, 0.4, 0.4, STEEL); }
      const w = !one && !island ? null : o0; if (w != null && Math.round(s / 6) % 2) this.poster(q.x + q.nx * (w + 0.03), q.y + PLAT + 0.45, q.z + q.nz * (w + 0.03), [q.nx, q.nz], 2.6, 1.9, false);
    }
    // (where the signs to the stairs hang over the platforms: wayfinding.js)
    { const ways = [...mine, ...doors]; if (ways.length) for (const [a, b] of plats) for (let s = 14; s < len - 8; s += 27) { if (!free(s)) continue; const q = loc(s), A = val(a, q), B = val(b, q), wide = B - A > 6; /* (an island's columns stand down its middle: a sign either side of them) */ for (const o of wide ? [-1, 1] : [0]) { const m = (A + B) / 2 + o * ((B - A) / 4 - 0.1); if ([-1.4, 0, 1.4].some((e) => holed(s, m + e))) continue; (this.platSigns ||= []).push({ x: q.x + q.nx * m, y: q.y + PLAT + 2.72, z: q.z + q.nz * m, t: [q.nz * side, -q.nx * side], s, line: lineBy(ways.find((X) => Math.abs(X.hole[2] + X.hole[3] - A - B) < 7)?.line, o), mine: ways.filter((X) => Math.abs(X.hole[2] + X.hole[3] - A - B) < 7), w: wide ? Math.min(2.8, (B - A) / 2 - 1.4) : Math.min(2.8, B - A - 1.2), top: q.y + TOP }); } } }
    // the low doors along its edges, a pair wherever a train's doors stop (doorways: for each track, where; rails: the tracks)
    if (doorways) plats.forEach(([a, b], k) => [[a, 1], [b, -1]].forEach(([e, d], i) => { const t = k * 2 + i;
      // (open: at an end where the hall goes on in the next tile, 0 and n - 1. A doorway that lies across that edge is the tile's its middle is in, the
      // whole of it, and the other's doors stop before it)
      const on = [open.includes(0), open.includes(n - 1)], all = doorways[t].map((p) => along(...p)[0]).sort((a, b) => a - b), S = all.filter((s) => (on[0] ? s > 0 : s > 1.3) && (on[1] ? s <= len : s < len - 1.3));
      const over = (e) => on[e ? 1 : 0] && all.find((s) => Math.abs(s - e) < GAP), a0 = over(0), a1 = over(len), from = a0 ? a0 + (a0 > 0 ? -GAP : GAP) : on[0] ? 0 : 0.15, to = a1 ? a1 + (a1 <= len ? GAP : -GAP) : on[1] ? len : len - 0.15;
      (this.doorSides ||= []).push(lowDoors(kit, { at: (s) => { const q = loc(s), o = val(e, q) + d * IN, m = s - Math.max(0, Math.min(len, s)); return [q.x + q.nx * o + q.nz * side * m, q.z + q.nz * o - q.nx * side * m]; }, y: y[n >> 1] + PLAT, S, from, to, open: on, line: tint(sides ? t : k), rail: rails[t] }, guards)); }));
    (this.rooms ||= []).push({ P, N, y, side, o0, o1, w1: rises && E.map((v) => v + 2.6) });
    return { doorway: doors.filter((X) => X.end).map((X) => ({ k: X.s0 < len / 2 ? 0 : n - 1, at: X.end })), mo: ((o0 + o1) / 2) * side, hwH: (o1 - o0) / 2, top: TOP, col, mid: mid * side, over: (s, o) => { const q = loc(Math.max(0, Math.min(len, s))); return plats.some(([a, b]) => o * side > val(a, q) - 1.3 && o * side < val(b, q) + 1.3); }, boards: plats.map(([a, b]) => { const q = loc(len / 2); return ((val(a, q) + val(b, q)) / 2) * side; }), island };
  }
  // a lift up to the street, its doors at both ends along t; it keeps you out of itself (earthView.js takes you up)
  lift(x, y, z, t, col, guards, name) {
    const kit = this.kit, at = (u, v) => [x + t[0] * u - t[1] * v, z + t[1] * u + t[0] * v];
    kit.block(K.steel, x, y, z, t, 2.3, 2.7, 2.2, STEEL);
    for (const e of [-1, 1]) { const [cx, cz] = at(e * 1.16, 0), [tx, tz] = at(e * 1.17, 0); kit.block(K.paint, cx, y + 0.02, cz, t, 0.05, 2.15, 1.5, col); kit.block(K.steel, tx, y + 0.02, tz, t, 0.06, 2.15, 0.05, DARK); kit.block(K.light, tx, y + 2.27, tz, t, 0.06, 0.22, 1.5, WHITE); }
    const C = [[-1.2, -1.15], [1.2, -1.15], [1.2, 1.15], [-1.2, 1.15]].map((c) => at(...c)); C.forEach((c, i) => { const d = C[(i + 1) % 4]; guards.push([...c, y, ...d, y, y + 2.7]); });
    (this.lifts ||= []).push({ x, z, y, name });
  }
  // does stair X run through one of the others?
  crosses(X) {
    const lie = (W, s) => W.y0 + (W.y1 - W.y0) * Math.max(0, Math.min(1, s / W.run));
    return this.wells.some((W) => {
      if (Math.hypot(W.m[0] - X.m[0], W.m[1] - X.m[1]) > W.run + X.run + 6) return false;
      for (let s = -0.5; s < X.run + 2; s += 0.5) for (const a of [-X.hw, 0, X.hw]) {
        const dx = X.m[0] + X.u[0] * s - X.u[1] * a - W.m[0], dz = X.m[1] + X.u[1] * s + X.u[0] * a - W.m[1], t = dx * W.u[0] + dz * W.u[1], o = dz * W.u[0] - dx * W.u[1];
        if (t > -1 && t < W.run + 2 && Math.abs(o) < W.hw + 0.4 && Math.abs(lie(X, s) - lie(W, t)) < 3.4) return true;
      }
      return false;
    });
  }
  // a wall across a hall's end: corners [x, y, z]
  panel(q, face, y0) { this.kit.room([0, -4, 4, TOP - PLAT], [0, 0]); const L = Math.hypot(q[1][0] - q[0][0], q[1][2] - q[0][2]); for (const s of [1, -1]) this.kit.poly(K.wall, q.map((p, i) => [...p, i === 1 || i === 2 ? L : 0, p[1] - y0, p[1] - y0 - PLAT]), [face[0] * s, 0, face[1] * s], this.band || BLUE); }
  // a lit poster facing n, its foot's middle at (x, y, z); glow: seen in the floor and walls about it
  poster(x, y, z, n, w = 1.2, h = 1.6, glow = true) {
    const i = Math.floor(Math.abs(Math.sin(x * 12.9 + z * 78.2) * 43758.5)) % ADS, [u0, v0, u1, v1] = adUV(i), t = [n[1], -n[0]], kit = this.kit, at = (a, b, o = 0.05) => [x + t[0] * a + n[0] * o, y + b, z + t[1] * a + n[1] * o], k = w > h ? 1 : 0;
    if (k) { const m = w / 2; for (const s of [-1, 1]) this.poster(x + t[0] * m * 0.52 * s, y, z + t[1] * m * 0.52 * s, n, m * 0.96, h, glow); return; }
    kit.poly(K.poster, [[...at(-w / 2, 0), u0, v0, 1], [...at(w / 2, 0), u1, v0, 1], [...at(w / 2, h), u1, v1, 1], [...at(-w / 2, h), u0, v1, 1]], [n[0], 0, n[1]]);
    const f = 0.05, B = [[-w / 2 - f, -f, w / 2 + f, 0], [-w / 2 - f, h, w / 2 + f, h + f], [-w / 2 - f, 0, -w / 2, h], [w / 2, 0, w / 2 + f, h]];
    for (const [a, b, c, d] of B) kit.poly(K.steel, [[...at(a, b, 0.07), a, b, 1 + b], [...at(c, b, 0.07), c, b, 1 + b], [...at(c, d, 0.07), c, d, 1 + d], [...at(a, d, 0.07), a, d, 1 + d]], [n[0], 0, n[1]], DARK);
    if (glow) { const F = this.field; for (const s of [-0.5, 0, 0.5]) { const X = Math.round((x + t[0] * w * s) / F.h), Z = Math.round((z + t[1] * w * s) / F.h); for (const [a, b] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]]) if (F.d((X + a) * F.h, (Z + b) * F.h) > -0.55) this.paint.set((X + a) * 65536 + Z + b, AD_GLOW[i]); } }
  }

  // a panel of coloured light, let into the wall (n: the way it faces) from the floor to over your head: line i's
  glow(x, y, z, n, i, w = 2.7, h = 2.36) {
    const [u0, v0, u1, v1] = panelUV(i), t = [n[1], -n[0]], kit = this.kit, at = (a, b, o = 0.035) => [x + t[0] * a + n[0] * o, y + b, z + t[1] * a + n[1] * o], F = this.field;
    kit.poly(K.panel, [[...at(-w / 2, 0.14), u0, v0, 0.14], [...at(w / 2, 0.14), u1, v0, 0.14], [...at(w / 2, h), u1, v1, h], [...at(-w / 2, h), u0, v1, h]], [n[0], 0, n[1]]);
    for (const [a, b, c, d] of [[-w / 2 - 0.05, h, w / 2 + 0.05, h + 0.05], [-w / 2 - 0.05, 0.14, -w / 2, h], [w / 2, 0.14, w / 2 + 0.05, h]]) kit.poly(K.steel, [[...at(a, b, 0.05), a, b, b], [...at(c, b, 0.05), c, b, b], [...at(c, d, 0.05), c, d, d], [...at(a, d, 0.05), a, d, d]], [n[0], 0, n[1]], DARK);
    for (let s = -1.2; s < 1.3; s += 0.3) { const X = Math.round((x + t[0] * s) / F.h), Z = Math.round((z + t[1] * s) / F.h); for (const [a, b] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]]) if (F.d((X + a) * F.h, (Z + b) * F.h) > -0.55) this.paint.set((X + a) * 65536 + Z + b, PANEL_GLOW[i]); }
  }
  // light of the colour c on the wall at (x, z), as the floor and the glass about it show it
  tint(x, z, c) { const F = this.field, X = Math.round(x / F.h), Z = Math.round(z / F.h); for (const [a, b] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]]) if (F.d((X + a) * F.h, (Z + b) * F.h) > -0.55) this.paint.set((X + a) * 65536 + Z + b, c); }
  // is (x, z) over an opening in this floor?
  inVoid(x, z) { return !!this.voids?.some((V) => inRing(V.ring, x, z)); }
  // its platform doors, as the trains beside them have theirs. local: from the scene to the tile (deepLook.js)
  doors(trains, local) { if (this.doorSides?.[0].mesh) moveDoors(this.doorSides, trains, local); for (const L of this.lower) L.doors(trains, local); }

  // ---------------------------------------------------------------- a flight of stairs in its well
  stairs(X) {
    const { m: [mx, mz], u: [ux, uz], run, hw, y0, y1 } = X, kit = this.kit, rise = y1 - y0, n = Math.max(2, Math.round(Math.abs(rise) / 0.165)), d = run / n, r = rise / n, col = X.col || BLUE;
    const at = (s, a, h, u = s, v = a, over = 0) => [mx + ux * s - uz * a, h, mz + uz * s + ux * a, u, v, over, a], line = (s) => y0 + rise * Math.max(0, Math.min(1, s / run));
    kit.room([0, -hw, hw, 3], [ux, uz]);
    for (let k = 0; k < n; k++) { // (down: a tread, then the drop at its end; up: the rise first)
      const s = k * d, h = rise < 0 ? y0 + r * k : y0 + r * (k + 1), nose = rise < 0 ? 1 : 0;
      kit.poly(K.step, [at(s, -hw, h, 0, 1 - nose), at(s, hw, h, 2 * hw, 1 - nose), at(s + d, hw, h, 2 * hw, nose), at(s + d, -hw, h, 0, nose)], [0, 1, 0], STONE);
      const e = rise < 0 ? s + d : s; kit.poly(K.step, [at(e, -hw, Math.min(h, h + r * (rise < 0 ? 1 : -1)), 0, 0), at(e, hw, Math.min(h, h + r * (rise < 0 ? 1 : -1)), 2 * hw, 0), at(e, hw, h, 2 * hw, 0.5), at(e, -hw, h, 0, 0.5)], [ux * Math.sign(rise) * -1, 0, uz * Math.sign(rise) * -1], STONE);
    }
    const end = run + 0.4; kit.poly(K.floor, [at(run - 0.01, -hw, y1 + 0.006), at(run - 0.01, hw, y1 + 0.006), at(end, hw, y1 + 0.006), at(end, -hw, y1 + 0.006)], [0, 1, 0]);
    for (const a of [-hw, hw]) { const f = -Math.sign(a), q = a + f * 0.1; // the handrails, on brackets
      kit.bar(K.steel, at(0, q, y0 + 0.86).slice(0, 3), at(run, q, y1 + 0.86).slice(0, 3), 0.045, STEEL); kit.bar(K.steel, at(0, q, y0 + 0.62).slice(0, 3), at(run, q, y1 + 0.62).slice(0, 3), 0.04, STEEL); }
    const side = (a, s, e, lo, hi, face, kind = K.wall, c = col) => kit.poly(kind, [at(s, a, lo(s), s, lo(s) - line(s), lo(s) - line(s)), at(e, a, lo(e), e, lo(e) - line(e), lo(e) - line(e)), at(e, a, hi(e), e, hi(e) - line(e), hi(e) - line(e)), at(s, a, hi(s), s, hi(s) - line(s), hi(s) - line(s))], [-uz * face, 0, ux * face], c);
    const under = (s, e, h, up = -1) => kit.poly(K.ceil, [at(s, -hw, h(s), s, -hw, 3), at(e, -hw, h(e), e, -hw, 3), at(e, hw, h(e), e, hw, 3), at(s, hw, h(s), s, hw, 3)], [0, up, 0]);
    const lintel = (s, lo, hi, way) => kit.poly(K.wall, [at(s, -hw, lo, 0, 2.5, 2.6), at(s, hw, lo, 2 * hw, 2.5, 2.6), at(s, hw, hi, 2 * hw, 2.5 + hi - lo, 2.6 + hi - lo), at(s, -hw, hi, 0, 2.5 + hi - lo, 2.6 + hi - lo)], [ux * way, 0, uz * way], col);
    const low = (s) => line(s) - 0.35;
    if (X.shaft) { // (from a door in a platform's wall: a shaft of its own from the first step)
      const cv = (s) => (s > run ? y1 : line(s)) + CEIL;
      for (const a of [-hw, hw]) { const f = -Math.sign(a); side(a, 0, run, low, cv, f); side(a, run, end, low, cv, f); }
      under(0, run, cv); under(run, end, cv); lintel(0, y0 + DOOR, y0 + CEIL, 1);
      for (const a of [-hw - 0.06, hw + 0.06]) { const p = at(-0.06, a, y0); kit.block(K.steel, p[0], p[1], p[2], [ux, uz], 0.2, DOOR, 0.14, STEEL); }
    } else if (X.plat) {
      const c0 = X.c0, ceil = y0 + (X.tall || TOP - PLAT), top = y1 + CEIL, cv = X.sloped ? (s) => Math.min(top, line(s) + CEIL) : () => top, last = X.pit ? X.open : run;
      for (const a of [-hw, hw]) { const f = -Math.sign(a);
        side(a, 0, c0, () => y0, (s) => Math.min(ceil, line(s) + 1.02), f); side(a + -f * 0.1, 0, X.c1, () => y0, (s) => Math.min(ceil, line(s) + 1.02), -f); // a parapet, either face
        side(a, c0, last, low, cv, f); if (X.pit) { const rim = () => y1 + 1.02; side(a, last, run, low, rim, f); side(a - f * 0.1, last - 0.1, run, () => y1, rim, -f); kit.poly(K.steel, [at(last - 0.1, a, y1 + 1.02), at(last - 0.1, a - f * 0.1, y1 + 1.02), at(run, a - f * 0.1, y1 + 1.02), at(run, a, y1 + 1.02)], [0, 1, 0], STEEL); } else side(a, run, end, low, () => top, f);
        kit.poly(K.steel, [at(0, a, y0 + 1.02), at(0, a - f * 0.1, y0 + 1.02), at(c0, a - f * 0.1, line(c0) + 1.02), at(c0, a, line(c0) + 1.02)], [0, 1, 0], STEEL); }
      under(c0, last, cv); if (X.pit) { lintel(last, cv(last), y1 + 1.02, 1); lintel(last - 0.1, y1, y1 + 1.02, -1); kit.poly(K.steel, [at(last - 0.1, -hw, y1 + 1.02), at(last - 0.1, hw, y1 + 1.02), at(last, hw, y1 + 1.02), at(last, -hw, y1 + 1.02)], [0, 1, 0], STEEL); } else under(run, end, () => top); lintel(c0, ceil, cv(c0), 1); kit.poly(K.wall, [at(X.c1, -hw - 0.1, y0, 0, 0, 0), at(X.c1, hw + 0.1, y0, 2 * hw, 0, 0), at(X.c1, hw + 0.1, ceil, 2 * hw, 3, 3), at(X.c1, -hw - 0.1, ceil, 0, 3, 3)], [ux, 0, uz], col);
    } else {
      // (rim: the lid's own height along either side, and over it, so that no gap is left between it and the walls)
      const g = X.g, rim = (s, a) => Math.max(g[0] + (g[1] - g[0]) * Math.min(1, Math.max(0, s / OPEN)), this.surf(mx + ux * s - uz * a, mz + uz * s + ux * a)) + 0.09, cv = (s) => { const f = (s - OPEN) / (run - OPEN); return (g[1] - 0.5) * (1 - f) + (y1 + CEIL) * f; }, lip = (s) => g[0] + (g[1] - g[0]) * Math.min(1, Math.max(0, s / OPEN)) + 0.02;
      for (const a of [-hw, hw]) { const f = -Math.sign(a); side(a + f * 0.012, 0, OPEN, low, (s) => rim(s, a), f); side(a, OPEN, run, low, cv, f); side(a, run, end, low, () => y1 + CEIL, f); }
      under(OPEN, run, cv); under(run, end, () => y1 + CEIL); lintel(OPEN - 0.012, cv(OPEN), Math.max(rim(OPEN, -hw), rim(OPEN, hw)), -1);
      // and a strip of stone just under the pavement before the first step: what shows there, should a sliver of it be missing
      const lay = (s, a) => at(s, a, (s < 0 ? this.surf(mx + ux * s - uz * a, mz + uz * s + ux * a) : y0) - 0.04 * (s < 0), a + hw, 0.2);
      kit.poly(K.step, [lay(-0.7, -hw), lay(-0.7, hw), lay(0, hw), lay(0, -hw)], [0, 1, 0], STONE);
      // (and up to the pavement where it lies higher than the first step: from down the stair you saw in under it)
      const edge = (a) => Math.max(y0 + 0.01, this.surf(mx - uz * a, mz + ux * a));
      for (const [a, b] of [[-hw, 0], [0, hw]]) kit.poly(K.step, [at(-0.01, a, y0 - 0.05, a + hw, 0), at(-0.01, b, y0 - 0.05, b + hw, 0), at(-0.01, b, edge(b), b + hw, 0.3), at(-0.01, a, edge(a), a + hw, 0.3)], [ux, 0, uz], STONE);
    }
    // the door's steel frame on the concourse's side
    if (X.pit) return;
    for (const a of [-hw - 0.06, hw + 0.06]) { const p = at(end - 0.08, a, y1); kit.block(K.steel, p[0], p[1], p[2], [ux, uz], 0.3, 2.62, 0.14, STEEL); }
  }

  // ---------------------------------------------------------------- all the rest, once every platform is known
  // walks, gates: as mapped; road(x, z, m), solid(x, z), barred(x, z): see plan.js; street: { frame, glass, stone } to build the entrances with
  * build({ walks, gates, road, solid, barred, snug, street, guards }) {
    const F = this.field, kit = this.kit, wells = this.wells;
    if (!walks.length && !gates.length && !this.halls.length && !this.also) return false;
    const R = this.roads, dugAt = new Map(), dug = (x, z) => { const k = Math.floor(x) * 65536 + Math.floor(z); let v = dugAt.get(k); if (v === undefined) { const y = F.y(x, z); dugAt.set(k, (v = R.blocks(x, z, y - 0.3, y + CEIL + 0.3, 3.3))); } return v; };
    const plan = yield* planUnder({ S: this.S, walks, gates, halls: this.halls, road, solid, snug, barred: R ? (x, z) => barred(x, z) || dug(x, z) : barred, ...(R ? { dug, reachOf: (x, z) => R.run(x, z) } : {}), blocked: (X) => R?.well(X, (x, z) => F.y(x, z), this.surf) || this.onTrack({ ...X, hw: halfOf(X), y0: this.surf(...X.m), y1: F.y(X.m[0] + X.u[0] * X.run, X.m[1] + X.u[1] * X.run) }) }); this.stats = plan.stats;
    for (const s of plan.strips) { F.put(s.P, s.hw); yield; }
    for (const E of plan.exits) {
      const [x, z] = E.m, [ux, uz] = E.u, y1 = F.y(x + ux * E.run, z + uz * E.run), g = [this.surf(x, z), this.surf(x + ux * OPEN, z + uz * OPEN)];
      wells.push({ ...E, hw: halfOf(E), c0: -0.4, y0: g[0], y1, g }); yield;
    }
    this.also?.(); // (a real station's floors: shibuyaLay.js)
    yield* this.raise(plan.strips, plan.shut, street, guards);
    for (const s of plan.strips) { const q = s.P[s.P.length >> 1], p = s.P[(s.P.length >> 1) - 1] || q; this.at ||= []; this.at.push([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]); }
    return true;
  }
  // the storey itself, its floor and its stairs being known (F.put, this.wells). strips: its passages, for the guide blocks and the signs; shut: halls no stair gets up from
  * raise(strips, shut, street, guards) {
    const F = this.field, kit = this.kit, wells = this.wells, R = this.roads, cuts = this.cuts || [], voids = this.voids || [], shops = this.arcade; // (shops: the outline of the arcade in it, if it has one: arcadeLook.js)
    for (const X of wells) if (!X.pit) F.carve(X);
    if (R) { F.keepOut((x, z) => R.inside(x, z, F.y(x, z))); yield; } // (and none of it in a road tunnel)
    // floor and ceiling, then the walls
    kit.room([0, 0, 0, CEIL]);
    const fit = (Math.round(this.S / 1.2) * 1.2) / this.S; // (a whole number of the pattern's tiles to a map tile: it goes on into the next)
    const walls = yield* F.trace((Q) => {
      const flat = (Q, kind, h, up) => { const y = Q.map(([x, z]) => F.y(x, z)), M = Q.map(([x, z]) => this.meet(x, z)); kit.poly(kind, Q.map(([x, z], i) => [M[i][0], y[i] + h, M[i][1], x * fit, z * fit, h]), [0, up, 0]); };
      let D = [Q]; for (const V of voids) D = D.flatMap((q) => lessRing(q, V.ring)); const kinds = (q, a, b, h, up) => { if (!shops) { flat(q, a, h, up); return; } const [out, inn] = parted(q, shops); for (const p of out) flat(p, a, h, up); for (const p of inn) flat(p, b, h, up); };
      for (const q of D) kinds(q, K.floor, K.plank, 0, 1); let C = [Q]; for (const c of cuts) if (Q.some(([x, z]) => Math.hypot(x - c.m[0], z - c.m[1]) < c.s1 + 14)) C = C.flatMap((q) => less(q, c)); for (const q of C) kinds(q, K.ceil, K.slat, CEIL, -1);
    });
    for (const V of voids) opening(kit, V, (this.panes ||= []), guards);
    yield;
    // (no machines beside a door between two storeys, or a ticket gate: they stood in the way past)
    const doorsAt = wells.filter((X) => X.storey || X.fenced).map((X) => [X.m[0] + X.u[0] * X.run, X.m[1] + X.u[1] * X.run]).concat((this.ups || []).map(({ X }) => X.m), this.keep || []), busy = (x, z) => doorsAt.some(([a, b]) => Math.hypot(a - x, b - z) < 5.5);
    let w = 0;
    for (const [[ax, az, bx, bz, at], shop] of shops ? walls.flatMap((q) => partedWall(q, shops)) : walls.map((q) => [q, false])) {
      if ((++w & 63) === 0) yield;
      const L = Math.hypot(bx - ax, bz - az), n = [-(bz - az) / L, (bx - ax) / L], mx = (ax + bx) / 2, mz = (az + bz) / 2; if (F.d(mx + n[0] * 0.4, mz + n[1] * 0.4) > F.d(mx - n[0] * 0.4, mz - n[1] * 0.4)) { n[0] = -n[0]; n[1] = -n[1]; }
      kit.room([0, 0, 0, CEIL]);
      if (shop) { this.shopFronts = (this.shopFronts || 0) + fronts(kit, [ax, az, bx, bz], n, (x, z) => F.y(x, z), CEIL, { glow: (x, z, c) => this.tint(x, z, c), plain: (x, z) => this.poster(x, F.y(x, z) + 0.85, z, n) }); continue; }
      const k = Math.max(1, Math.ceil(L / 8));
      for (let i = 0; i < k; i++) { const p = [ax + ((bx - ax) * i) / k, az + ((bz - az) * i) / k], q = [ax + ((bx - ax) * (i + 1)) / k, az + ((bz - az) * (i + 1)) / k], u = at + (L * i) / k, v = at + (L * (i + 1)) / k, yp = F.y(...p), yq = F.y(...q), [px, pz] = this.meet(...p), [qx, qz] = this.meet(...q); kit.poly(K.wall, [[px, yp, pz, u, 0, 0], [qx, yq, qz, v, 0, 0], [qx, yq + CEIL, qz, v, CEIL, CEIL], [px, yp + CEIL, pz, u, CEIL, CEIL]], [n[0], 0, n[1]], BLUE); }
      // (at the tile's edge its end goes a hand's breadth back into the ground: the next tile has the wall a centimetre or two to one side)
      for (const [x, z, o] of [[ax, az, -1], [bx, bz, 1]]) if (F.edge(x, z)) {
        const y = F.y(x, z), [p, q] = this.meet(x, z), b = [p - n[0] * 0.08, q - n[1] * 0.08];
        kit.poly(K.wall, [[p, y, q, 0, 0, 0], [b[0], y, b[1], 0.08, 0, 0], [b[0], y + CEIL, b[1], 0.08, CEIL, CEIL], [p, y + CEIL, q, 0, CEIL, CEIL]], [((bx - ax) / L) * o, 0, ((bz - az) / L) * o], BLUE);
      }
      // posters, and now and then a pair of vending machines
      for (let s = 3; s < L - 2.4; s += 7) {
        const x = ax + ((bx - ax) * s) / L, z = az + ((bz - az) * s) / L; if (x < 2 || z < 2 || x > this.S - 2 || z > this.S - 2) continue;
        const r = Math.abs(Math.sin(x * 3.1 + z * 7.7) * 997) % 1, y = F.y(x, z);
        if (r < 0.14 && F.d(x + n[0] * 2.4, z + n[1] * 2.4) < -2 && !busy(x, z)) { for (const [e, c] of [[-0.55, '#f4f1e6'], [0.55, r < 0.07 ? '#ff4a1c' : '#ffd400']]) this.vending(x + n[0] * 0.42 - n[1] * e, y, z + n[1] * 0.42 + n[0] * e, n, c, guards); }
        else if (this.deepLook && s > 2.9 && r < 0.72) this.glow(x, y, z, n, Math.floor(r * 97) % PANELS.length);
        else if (r < 0.8) this.poster(x, y + 0.85, z, n);
      }
    }
    yield;
    // the guide blocks down the middle of each passage
    // (as far as the tile's edge, where the next one's go on: they stopped up to 4 m short of it)
    for (const s of strips) for (let i = 0; i + 1 < s.P.length; i++) {
      const C = within(s.P[i], s.P[i + 1], this.S); if (!C) continue;
      const [[ax, az], [bx, bz]] = C, L = Math.hypot(bx - ax, bz - az); if (L < 0.2) continue;
      const nx = (-(bz - az) / L) * 0.15, nz = ((bx - ax) / L) * 0.15, k = Math.max(1, Math.ceil(L / 4));
      for (let j = 0; j < k; j++) {
        const p = [ax + ((bx - ax) * j) / k, az + ((bz - az) * j) / k], q = [ax + ((bx - ax) * (j + 1)) / k, az + ((bz - az) * (j + 1)) / k]; if (F.d(...p) > -0.5 || F.d(...q) > -0.5 || (voids.length && [0, 0.25, 0.5, 0.75, 1].some((f) => this.inVoid(p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f)))) continue;
        const yp = F.y(...p) + 0.012, yq = F.y(...q) + 0.012, u = (L * j) / k, v = (L * (j + 1)) / k, P = this.meet(...p), Q = this.meet(...q);
        kit.poly(K.guide, [[P[0] - nx, yp, P[1] - nz, u, 0, 0], [Q[0] - nx, yq, Q[1] - nz, v, 0, 0], [Q[0] + nx, yq, Q[1] + nz, v, 0.3, 0], [P[0] + nx, yp, P[1] + nz, u, 0.3, 0]], [0, 1, 0]);
      }
    }
    for (const X of wells) { this.stairs(X); yield; }
    for (const X of wells) { if (X.pit) continue; if (X.plat) this.gates(X, guards); else this.entrance(X, street, guards); yield; }
    // (a hall from which no stair gets up, built over all round, as Kowloon's under its mall: a lift, where there is room to walk round it)
    for (const H of shut) {
      let best = null, bd = 3.1; for (const [p, q] of H.P.slice(1).map((q, i) => [H.P[i], q])) { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, t = [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
        for (let s = 0; s <= l; s += 2) for (let o = -H.hw; o <= H.hw; o += 1) { const x = p[0] + t[0] * s - t[1] * o, z = p[1] + t[1] * s + t[0] * o, d = Math.min(-F.d(x, z), 5, ...wells.map((X) => { const u = Math.max(-2, Math.min(X.run + 4, (x - X.m[0]) * X.u[0] + (z - X.m[1]) * X.u[1])); return Math.hypot(x - X.m[0] - X.u[0] * u, z - X.m[1] - X.u[1] * u) - X.hw; })); if (d > bd + 0.01) { bd = d; best = [x, z, t]; } } }
      if (best) { kit.room([0, 0, 0, CEIL]); this.lift(best[0], F.y(best[0], best[1]), best[1], best[2], BLUE, guards, H.name); }
    }
    yield* hangSigns(this, strips, ORDER);
  }
  // A LINE OF TICKET GATES, or a fence, along P: [[x, z], …]. name: over the gates. Whoever stands on one side goes through a lane to the other
  barrier({ P, name, en }, guards) {
    const kit = this.kit, F = this.field, grey = paint('#c9cdd0'); kit.room([0, 0, 0, CEIL]);
    for (let i = 0; i + 1 < P.length; i++) {
      const a = P[i], b = P[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], u = [-t[1], t[0]], on = (s, o = 0) => [a[0] + t[0] * s + u[0] * o, a[1] + t[1] * s + u[1] * o];
      if (!name) { // (steel and pale panels, a man's waist high)
        const n = Math.max(1, Math.round(l / 1.6));
        for (let k = 0; k < n; k++) { const s = (l * (k + 0.5)) / n, [x, z] = on(s); if (F.d(x, z) > 0.1) continue; const y = F.y(x, z); kit.block(K.paint, x, y + 0.12, z, t, l / n - 0.06, 0.82, 0.04, grey, { h0: 0.12 }); kit.block(K.steel, x, y + 0.98, z, t, l / n, 0.07, 0.09, STEEL, { h0: 0.98 }); const [p, q] = on((l * k) / n); kit.block(K.steel, p, y, q, t, 0.07, 1, 0.07, STEEL); }
        guards.push([...a, F.y(...a), ...b, F.y(...b)]); continue;
      }
      const n = Math.max(1, Math.floor((l - 0.2) / 1.1)), w = l / n, L = 1.7;
      for (let k = 0; k <= n; k++) { const [x, z] = on(w * k), y = F.y(x, z); if (F.d(x, z) > 0.3) continue;
        kit.block(K.paint, x, y, z, u, L, 0.96, 0.2, grey); kit.block(K.steel, x, y + 0.96, z, u, L + 0.04, 0.05, 0.24, STEEL);
        for (const [o, c] of [[-L / 2 + 0.2, '#38c36a'], [L / 2 - 0.2, '#2f8fe0']]) { const [p, q] = on(w * k, o); kit.block(K.light, p, y + 1.01, q, u, 0.26, 0.02, 0.16, paint(c)); }
        guards.push([...on(w * k, -L / 2), y, ...on(w * k, L / 2), y]); }
      const [x, z] = on(l / 2), y = F.y(x, z) + 2.72, wide = Math.min(4.2, l - 0.6), map = signFace([{ arrow: null, line: { colour: '#0b7a4b', ref: '', name, en, to: [] } }], this.style, wide / 0.52, this.jp);
      for (const f of [1, -1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(wide, 0.52), new THREE.MeshBasicMaterial({ map })); m.position.set(x + u[0] * f * 0.05, y, z + u[1] * f * 0.05); m.rotation.y = Math.atan2(u[0] * f, u[1] * f); m.renderOrder = ORDER; m.name = 'gate-sign'; this.signs.push(m); }
      this.hanger(x, y, z, t, wide, F.y(x, z) + CEIL);
    }
  }
  // the way down to a platform, in the concourse: its name in light over the door, and the ticket gates before it where
  // there is room for them (a lane runs straight down the middle)
  gates(X, guards) {
    const { m: [mx, mz], u: [ux, uz], run, y1 } = X, kit = this.kit, at = (s, a) => [mx + ux * s - uz * a, mz + uz * s + ux * a], H = this.near(mx, mz);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.4), new THREE.MeshBasicMaterial({ map: X.line ? signFace([X.line].flat().map((line) => ({ arrow: 2, line })), this.style, 6, this.jp) : signTexture('', H?.name || '', H?.en || '', this.jp, this.style) })), [x, z] = at(run + 0.48, 0);
    m.position.set(x, y1 + 2.84, z); m.rotation.y = Math.atan2(ux, uz); m.renderOrder = ORDER; this.signs.push(m);
    if (X.storey || X.fenced) return; // (no gates between two storeys, or they stand further off: barrier())
    const s0 = run + 2.4, L = 1.7, room = (s, a) => this.field.d(...at(s, a)) < -0.2;
    if (![s0 - 0.8, s0 + L / 2, s0 + L + 1].every((s) => [-1.8, 0, 1.8].every((a) => room(s, a)))) return;
    kit.room([0, 0, 0, CEIL]);
    for (const a of [-1.65, -0.55, 0.55, 1.65]) {
      const [p, q] = at(s0 + L / 2, a), y = this.field.y(p, q); kit.block(K.paint, p, y, q, [ux, uz], L, 0.96, 0.2, paint('#c9cdd0')); kit.block(K.steel, p, y + 0.96, q, [ux, uz], L + 0.04, 0.05, 0.24, STEEL);
      for (const [s, c] of [[s0 + 0.2, '#38c36a'], [s0 + L - 0.2, '#2f8fe0']]) { const [u, v] = at(s, a); kit.block(K.light, u, y + 1.01, v, [ux, uz], 0.26, 0.02, 0.16, paint(c)); }
      const [b, c] = at(s0, a), [d, e] = at(s0 + L, a); guards.push([b, c, y, d, e, y]);
    }
  }
  // the box of a sign w wide across t, and its two rods up to the ceiling
  hanger(x, y, z, t, w, top) { const kit = this.kit; kit.room([0, 0, 0, CEIL]); kit.block(K.steel, x, y - 0.29, z, t, w + 0.08, 0.58, 0.07, DARK, { under: true }); for (const s of [-1, 1]) kit.block(K.steel, x + t[0] * s * w * 0.36, y + 0.29, z + t[1] * s * w * 0.36, t, 0.035, Math.max(0.02, top - y - 0.29), 0.035, STEEL); }
  board(x, y, z, t, w, h, top) { const kit = this.kit; kit.room([0, -9, 9, TOP - PLAT], [0, 0]); kit.block(K.steel, x, y - h / 2 - 0.05, z, t, w + 0.12, h + 0.1, 0.11, DARK, { under: true }); for (const s of [-1, 1]) kit.block(K.steel, x + t[0] * s * w * 0.36, y + h / 2, z + t[1] * s * w * 0.36, t, 0.04, Math.max(0.02, top - y - h / 2), 0.04, STEEL); }
  vending(x, y, z, n, c, guards) {
    (this.vends ||= []).push([x, y, z, Math.atan2(n[0], n[1]), c]); // (to buy at: vendSpots.js; drawn by machines() below)
    const t = [n[1], -n[0]];
    const e = [[-0.5, -0.36], [0.5, -0.36], [0.5, 0.36], [-0.5, 0.36]].map(([a, o]) => [x + t[0] * a + n[0] * o, z + t[1] * a + n[1] * o]); e.forEach((p, i) => { const q = e[(i + 1) % 4]; guards.push([p[0], p[1], y, q[0], q[1], y]); });
  }

  // ---------------------------------------------------------------- the way in from the street
  // stone kerb, glass and steel on three sides, a glass roof, its name in light over the steps
  entrance(X, { frame, glass, stone, blue, light, pale, bronze, clear }, guards) {
    const { m: [mx, mz], u: [ux, uz], hw, g } = X, ang = Math.atan2(ux, uz), at = (s, a) => [mx + ux * s - uz * a, mz + uz * s + ux * a], h = (s) => g[0] + ((g[1] - g[0]) * s) / OPEN, w = hw + 0.14, L = OPEN + 0.28, base = Math.min(...g), swept = X.roof?.kind === 'swept' && blue, hall = X.roof?.kind === 'pavilion' && pale, top = Math.max(...g) + (swept ? roofAt(-0.62) - 0.02 : 2.75);
    const box = (G, s, a, y, along, tall, across) => { const [x, z] = at(s, a); G.box(x, y, z, across, tall, along, ang); };
    if (swept) sweptRoof({ stone, glass, steel: frame, blue, light }, { at, u: X.u, y: Math.max(...g), ang, w, base });
    else if (hall) pavilion({ stone, glass: clear, steel: frame, pale, bronze, light }, { at, u: X.u, y: Math.max(...g), ang, w, base, len: X.roof.len, vent: X.roof.vent });
    else {
    for (const a of [-w, w]) {
      box(stone, L / 2, a, base - 0.3, L, Math.max(...g) - base + 0.72, 0.28); box(glass, L / 2, a, Math.max(...g) + 0.42, L, 0.72, 0.03); box(frame, L / 2, a, Math.max(...g) + 1.12, L, 0.06, 0.07);
      for (const s of [0.05, L / 2, L - 0.05]) box(frame, s, a, Math.max(...g) + 0.42, 0.1, top - Math.max(...g) - 0.42, 0.1);
      box(frame, L / 2 - 0.35, a, top - 0.06, L + 1.1, 0.16, 0.1);
    }
    box(stone, L, 0, base - 0.3, 0.28, Math.max(...g) - base + 0.72, 2 * w + 0.28); box(glass, L, 0, Math.max(...g) + 0.42, 0.03, 0.72, 2 * w); box(frame, L, 0, Math.max(...g) + 1.12, 0.07, 0.06, 2 * w);
    for (let s = -0.7; s <= L + 0.05; s += (L + 0.7) / 5) box(frame, s, 0, top - 0.02, 0.07, 0.1, 2 * w);
    box(glass, L / 2 - 0.35, 0, top + 0.1, L + 1.3, 0.03, 2 * w + 0.5);
    }
    const far = swept ? L + BOX : hall ? backOf(X.roof.len) : L, tall = hall ? Math.max(...g) + TALL : undefined; if (swept) { const q = [at(L, -w), at(L, w)]; guards.push([...q[0], h(0), ...q[1], h(0)]); }
    const p = [at(0, -w), at(far, -w), at(far, w), at(0, w)]; for (let i = 0; i < 3; i++) guards.push([...p[i], h(0), ...p[i + 1], h(0), ...(hall ? [tall] : [])]);
    // the lit name: over the steps, and over the door at their foot
    const H = this.near(mx, mz), own = X.name && X.name.replace(/駅$/, '') !== H?.name, name = (own ? X.name : H?.name) || '', en = (own ? X.en !== X.name && X.en : H?.en) || '', tex = signTexture(X.no, name, en, this.jp, this.style), mat = new THREE.MeshBasicMaterial({ map: tex }), sign = (s, y, size, turn, down) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size / 6), mat); const [x, z] = at(s, 0); m.position.set(x, y, z); m.rotation.y = ang + turn; if (down) m.renderOrder = ORDER; this.signs.push(m); };
    if (hall) { const m = new THREE.Mesh(new THREE.PlaneGeometry(...BOARD), new THREE.MeshBasicMaterial({ map: boardTexture(X.no) })), [x, z] = at(-0.645, 0); m.position.set(x, Math.max(...g) + 2.84, z); m.rotation.y = ang + Math.PI; this.signs.push(m); }
    else {
    box(frame, -0.62, 0, top - 0.6, 0.1, 0.62, 2 * w + 0.1); const wide = Math.min(3.1, 2 * w); sign(-0.68, top - 0.3, wide, Math.PI, false); sign(-0.56, top - 0.3, wide, 0, false);
    }
    sign(X.run + 0.48, X.y1 + 2.86, Math.min(3, 2 * w), 0, true);
    // the opening itself
    // (a little over the pavement, but down to it at the first step, by a long slope: from the stair you saw under that edge, on to pavement
    // that was not drawn, and a line of sky shone there)
    const o = new THREE.BufferGeometry(), y = (s, a) => { const [x, z] = at(s, a); return Math.max(h(s), this.surf(x, z)); };
    const V = [[0, -hw, 0], [0, hw, 0], [2.4, -hw, 0.05], [2.4, hw, 0.05], [OPEN, -hw, 0.05], [OPEN, hw, 0.05]].flatMap(([s, a, up]) => { const [x, z] = at(s, a); return [x, y(s, a) + up, z]; });
    o.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); o.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4]); o.computeBoundingSphere();
    const k = new THREE.Mesh(o, maskMaterial()); k.renderOrder = ORDER + 1; k.name = 'way-down'; this.masks.push([k, mx, mz]); this.exits.push(X);
  }
  // walls across its passages where the next tile has none to go on with (field.js: oneSided), or null: [mesh]
  shut(next, east, far) {
    const F = this.field, kit = new Kit(), I = far ? this.S : 0, d = far ? -1 : 1; kit.room([0, 0, 0, CEIL]);
    for (const [a, b] of oneSided(F, next?.field, east, far)) {
      // (a hand's breadth on into the ground at either side, where it is ground)
      const at = (s) => (east ? [I, s] : [s, I]), solid = (s) => F.d(...at(s).map((v) => Math.min(this.S - 1e-4, Math.max(1e-4, v)))) >= 0, a1 = solid(a - 0.12) ? a - 0.12 : a - 0.05, b1 = solid(b + 0.12) ? b + 0.12 : b + 0.05, n = Math.max(1, Math.ceil((b1 - a1) / 8));
      for (let i = 0; i < n; i++) {
        const s0 = a1 + ((b1 - a1) * i) / n, s1 = a1 + ((b1 - a1) * (i + 1)) / n, p = at(s0), q = at(s1), y0 = F.y(...p), y1 = F.y(...q), P = this.meet(...p), Q = this.meet(...q); for (const v of [P, Q]) v[east ? 0 : 1] += d * 0.012;
        kit.poly(K.wall, [[P[0], y0, P[1], s0, 0, 0], [Q[0], y1, Q[1], s1, 0, 0], [Q[0], y1 + CEIL, Q[1], s1, CEIL, CEIL], [P[0], y0 + CEIL, P[1], s0, CEIL, CEIL]], east ? [d, 0, 0] : [0, 0, d], BLUE);
      }
    }
    const more = this.lower.flatMap((L) => L.shut(next?.lower?.find((o) => Math.abs(o.field.level - L.field.level) < 1), east, far));
    if (!kit.i.length) return more;
    const g = kit.squares(90); let r; while (!(r = g.next()).done); return more.concat(r.value.map((q) => this.piece(q)));
  }
  near(x, z) { let b = null, d = 260; for (const H of this.halls) for (const [a, c] of H.P) { const e = Math.hypot(a - x, c - z); if (e < d) { d = e; b = H; } } return b; }

  piece(q) {
    const m = new THREE.Mesh(q.geometry, this.mat); m.renderOrder = ORDER; m.name = 'station-under'; m.userData.rail = { x: q.x, z: q.z, r: q.r, under: true, low: true };
    gpuOnly(q.geometry); return m;
  }
  // its meshes, added to g; cells: railways.js's list of what is shown when
  * mesh(g, cells) {
    this.nearN = -1; // (its stairs are as they will be)
    this.mat = surfaceMaterial(this.mobile, this.deepLook ? 1 : this.tiledLook ? 2 : this.arcade ? 3 : 0);
    for (const q of yield* this.kit.squares(90)) { const m = this.piece(q); g.add(m); cells.push([m, g]); }
    for (const [m, x, z] of this.masks) { m.userData.rail = { x, z, r: -10, under: true, low: true }; g.add(m); cells.push([m, g]); }
    for (const D of this.doorSides || []) { const m = yield* leafMesh(D, this.mat); m.renderOrder = ORDER; g.add(m); cells.push([m, g]); }
    if (this.panes) { const m = glassMesh(this.panes), c = m.geometry.boundingSphere; this.panes = null; m.renderOrder = ORDER + 1; m.name = 'station-glass'; m.userData.rail = { x: c.center.x, z: c.center.z, r: c.radius, under: true, low: true }; gpuOnly(m.geometry); g.add(m); cells.push([m, g]); }
    this.kit = null;
    for (const L of this.lower) { L.masks = []; yield* L.mesh(g, cells); }
    this.machines(g, cells);
  }
  // the vending machines of every storey, by squares of 90 m (../../vend/machine.js)
  machines(g, cells) {
    const L = this.vends; if (!L?.length || L.drawn) return; L.drawn = true; const by = new Map();
    for (const [x, y, z, ry, paint] of L) { const k = Math.floor(x / 90) * 4096 + Math.floor(z / 90); if (!by.has(k)) by.set(k, []); by.get(k).push({ x, y, z, ry, kind: 'drinks', paint }); }
    const mat = deepPaint(surfaceFix); for (const Q of by.values()) for (const m of machines(Q, mat, { n: this.mobile ? 8 : 12 })) { const c = m.boundingSphere; m.renderOrder = ORDER; m.castShadow = m.receiveShadow = false; m.userData.rail = { x: c.center.x, z: c.center.z, r: c.radius, under: true, low: true }; g.add(m); cells.push([m, g]); (this.sellers ||= []).push({ m, at: Q, full: m.geometry, low: machineShape('drinks' + (/B$/.test(m.name) ? 'B' : ''), 0) }); }
  }

  // ---------------------------------------------------------------- while you are about
  // the field's window round you (x, z: tile metres), and you in it
  look(x, y, z) {
    for (const L of this.lower) L.look(x, y, z);
    for (const q of this.sellers || []) { const near = (d) => q.at.some((v) => Math.hypot(v.x - x, v.z - z) < d), G = near(q.m.geometry === q.low ? 20 : 24) ? q.full : q.low; if (q.m.geometry !== G) q.m.geometry = G; } // (all its bottles only from near by)
    if (!this.mat) return; const u = this.mat.userData.u, F = this.field, h = F.h; u.uMe.value.set(x, y, z);
    if (x < -120 || z < -120 || x > this.S + 120 || z > this.S + 120) { u.uWin.value.w = 0; this.win = null; return; } // (and afresh when you come back: it stayed dark)
    const i = Math.round(x / h / 16) * 16 - WIN / 2, j = Math.round(z / h / 16) * 16 - WIN / 2; if (this.win && this.win[0] === i && this.win[1] === j) return;
    this.win = [i, j]; const f = (this.buf ||= new Float32Array(WIN * WIN * 4)); F.window(i, j, WIN, f, this.paint);
    if (!this.tex) { this.tex = new THREE.DataTexture(new Uint16Array(f.length), WIN, WIN, THREE.RGBAFormat, THREE.HalfFloatType); this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter; u.uField.value = this.tex; }
    const d = this.tex.image.data; for (let k = 0; k < f.length; k++) d[k] = THREE.DataUtils.toHalfFloat(f[k]); this.tex.needsUpdate = true;
    u.uWin.value.set((i - 0.5) * h, (j - 0.5) * h, 1 / (WIN * h), 1);
  }
  // the stairs that reach the square of 8 m (x, z) is in. (Asked for everybody's feet in every frame: a big station's eighty, one by
  // one, twice over for each of the crowd)
  wellsAt(x, z) {
    if (this.nearN !== this.wells.length) {
      this.nearN = this.wells.length; this.near8 = new Map();
      for (const X of this.wells) {
        const e = X.run + 1, dx = Math.abs(X.u[1]) * X.hw, dz = Math.abs(X.u[0]) * X.hw, ex = X.m[0] + X.u[0] * e, ez = X.m[1] + X.u[1] * e;
        for (let i = Math.floor((Math.min(X.m[0], ex) - dx) / 8); i <= Math.floor((Math.max(X.m[0], ex) + dx) / 8); i++) for (let j = Math.floor((Math.min(X.m[1], ez) - dz) / 8); j <= Math.floor((Math.max(X.m[1], ez) + dz) / 8); j++) { const k = i * 65536 + j, L = this.near8.get(k); if (L) L.push(X); else this.near8.set(k, [X]); }
      }
    }
    return this.near8.get(Math.floor(x / 8) * 65536 + Math.floor(z / 8)) || NO_WELLS;
  }
  // the floor under a tile point for feet at height `hint`, or null
  floor(x, z, hint) {
    let best = null; const take = (y, drop) => { if (y <= hint + 0.55 && y >= hint - drop && (best == null || Math.abs(y - hint) < Math.abs(best - hint))) best = y; };
    for (const X of this.wellsAt(x, z)) { const dx = x - X.m[0], dz = z - X.m[1], s = dx * X.u[0] + dz * X.u[1], a = dz * X.u[0] - dx * X.u[1]; if (s < 0 || s > X.run + 0.9 || Math.abs(a) > X.hw - (X.plat ? 0.22 : edgeAt(s))) continue; const y = X.y0 + (X.y1 - X.y0) * Math.min(1, s / X.run); take(y, !X.plat && s < OPEN ? 9 : 1.6); }
    const V = this.voids?.find((q) => inRing(q.ring, x, z)); if (V) take(V.foot, 9); /* (over the rail: down to the platform under it) */ else if (this.field.stand(x, z)) take(this.field.y(x, z), 1.6);
    for (const L of this.lower) { const y = L.floor(x, z, hint); if (y != null) take(y, 9); }
    return best;
  }
  // the step of a platform's stair under (x, z), for feet at height `hint`: it goes before the platform, which runs on underneath
  // it (that was always the nearer of the two, and nobody could walk up)
  step(x, z, hint) {
    let best = null;
    for (const X of this.wellsAt(x, z)) { if (!X.plat) continue; const dx = x - X.m[0], dz = z - X.m[1], s = dx * X.u[0] + dz * X.u[1], a = dz * X.u[0] - dx * X.u[1]; if (s < 0 || s > X.run + 0.9 || Math.abs(a) > X.hw - 0.22) continue; const y = X.y0 + (X.y1 - X.y0) * Math.min(1, s / X.run); if (y <= hint + 0.55 && y >= hint - 0.9 && (best == null || Math.abs(y - hint) < Math.abs(best - hint))) best = y; }
    for (const L of this.lower) { const y = L.step(x, z, hint); if (y != null && (best == null || Math.abs(y - hint) < Math.abs(best - hint))) best = y; }
    return best;
  }
  // may a camera hang at (x, y, z)?
  open(x, y, z) {
    if (this.field.d(x, z) < -0.22) { const f = this.field.y(x, z); if (y > f - 0.2 && y < f + CEIL - 0.12) return true; }
    for (const V of this.voids || []) if (y > V.foot && y < V.top + 1 && inRing(V.ring, x, z)) return true;
    for (const X of this.wells) { const dx = x - X.m[0], dz = z - X.m[1], s = dx * X.u[0] + dz * X.u[1], a = dz * X.u[0] - dx * X.u[1]; if (s < (X.plat ? 0 : -1) || s > X.run + 0.9 || Math.abs(a) > X.hw - 0.2) continue; const l = X.y0 + (X.y1 - X.y0) * Math.max(0, Math.min(1, s / X.run)); if (y > l && y < l + 2.7) return true; }
    for (const R of this.rooms || []) for (let i = 0; i + 1 < R.P.length; i++) { const p = R.P[i], q = R.P[i + 1], ex = q.x - p.x, ez = q.z - p.z, f = ((x - p.x) * ex + (z - p.z) * ez) / (ex * ex + ez * ez || 1); if (f < 0 || f > 1) continue; const o = ((x - p.x) * R.N[i][0] + (z - p.z) * R.N[i][1]) * R.side; if (o > R.o0 + 0.25 && o < (R.w1 ? Math.min(R.w1[i], R.w1[i + 1]) : R.o1) - 0.25 && y > R.y[i] - 0.3 && y < R.y[i] + TOP - 0.15) return true; }
    return this.lower.some((L) => L.open(x, y, z));
  }
  // in the street's opening, going down?
  // (from a stride before the first step: a foot is over it already)
  inWell(x, z, before = 0.3) { return this.exits.some((X) => { const dx = x - X.m[0], dz = z - X.m[1], s = dx * X.u[0] + dz * X.u[1], a = dz * X.u[0] - dx * X.u[1]; return s > -before && s < X.run && Math.abs(a) < X.hw; }); }
  // or in the opening itself, and the pavement before its first step?
  inOpening(x, z) { return this.exits.some((X) => { const dx = x - X.m[0], dz = z - X.m[1], s = dx * X.u[0] + dz * X.u[1], a = dz * X.u[0] - dx * X.u[1]; return s > -1.8 && s < OPEN + 0.4 && Math.abs(a) < X.hw + 0.4; }); }
}

// how far short of its walls a stair's floor ends, s along it. Under the street a little, to keep you off them; in the opening not at
// all: you went along the wall there on the pavement that was no longer there, over the steps, to the wall across their far end
export const edgeAt = (s) => 0.22 * Math.max(0, Math.min(1, (s - 3.5) / (OPEN - 3.5)));

const SIGNS = new Map();
function signTexture(no, name, en, jp, style = 'box') {
  const own = SIGNS_OF[style]; if (own) en = ''; // (one language on the signs there)
  const k = `${no}|${name}|${en}|${jp}|${style}`; let t = SIGNS.get(k); if (t) return t;
  const c = document.createElement('canvas'); c.width = 768; c.height = 128; const g = c.getContext('2d'), F = '"Hiragino Sans", "Yu Gothic", "Noto Sans JP", "Segoe UI", sans-serif';
  g.fillStyle = own ? own[2] : '#10305c'; g.fillRect(0, 0, 768, 128); g.fillStyle = own ? own[3] : '#ffd23c'; g.fillRect(0, 0, 128, 128); if (style === 'steel') { g.fillStyle = '#fff'; g.fillRect(0, 10, 768, 5); } g.fillStyle = own ? own[4] : '#14161a'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `600 26px ${F}`; if (no === '') { g.font = `800 84px ${F}`; g.fillText('↓', 64, 66); } else { g.fillText(jp ? '出口' : own ? own[1] : 'EXIT', 64, 30, 116); g.font = `800 62px ${F}`; g.fillText(String(no), 64, 84, 112); }
  g.fillStyle = '#ffffff'; g.textAlign = 'left'; const a = name || (jp ? '地下鉄' : own ? own[0] : 'SUBWAY'), b = en && en !== name ? en : jp ? 'Subway' : own && name ? own[0] : ''; g.font = `700 ${b ? 54 : 64}px ${F}`; g.fillText(a, 156, b ? 48 : 66, 590); if (b) { g.font = `600 28px ${F}`; g.fillText(b, 158, 98, 590); }
  t = lettering(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; SIGNS.set(k, t); if (SIGNS.size > 400) { const [k0, t0] = SIGNS.entries().next().value; SIGNS.delete(k0); t0.dispose(); } return t;
}
export { DEPTH };
