// THE WAYS THROUGH A STATION, for its people (stationPeople.js): from each of its ways in from the street, down (or up) the
// stairs, through the passages and the ticket gates, to its platforms. Found by feeling out from the way in over the same
// floors you walk on (railways.js), 0.7 m at a time, so nobody goes through a wall, a gate or off a platform.
// Everything in the tile's own metres, heights as the floors have them.
const H = 0.7, MOST = 15000, FAR = 240, GC = 8, FLOORS = 16; // (FLOORS: railways.js GC, its own grid of floors)

const hash = (list, boxOf, c = GC) => { const m = new Map(); list.forEach((q, i) => { const [x0, z0, x1, z1] = boxOf(q); for (let a = Math.floor(x0 / c); a <= Math.floor(x1 / c); a++) for (let b = Math.floor(z0 / c); b <= Math.floor(z1 / c); b++) { const k = a * 65536 + b, L = m.get(k); if (L) L.push(i); else m.set(k, [i]); } }); return m; };
const cross = (ax, az, bx, bz, cx, cz, dx, dz) => { const s = (px, pz, qx, qz, rx, rz) => (qx - px) * (rz - pz) - (qz - pz) * (rx - px); return s(ax, az, bx, bz, cx, cz) * s(ax, az, bx, bz, dx, dz) < 0 && s(cx, cz, dx, dz, ax, az) * s(cx, cz, dx, dz, bx, bz) < 0; };

// a station's ways in from the street: { x, z, y, out: [dx, dz] (away from the steps), under }
export function waysIn(rail, surf) {
  const out = [];
  for (const X of rail.under?.exits || []) out.push({ x: X.m[0] + X.u[0] * 0.5, z: X.m[1] + X.u[1] * 0.5, y: X.y0, out: [-X.u[0], -X.u[1]], under: true });
  for (const f of rail.floors || []) {
    if (!f.stair || f.P.length < 2) continue; const n = f.P.length - 1;
    for (const [i, j] of [[0, 1], [n, n - 1]]) { // (the end that stands on the pavement, where the other one doesn't)
      const p = f.P[i], q = f.P[j], o = f.P[n - i]; if (Math.abs(f.y[i] - surf(p.x, p.z)) > 0.45 || Math.abs(f.y[n - i] - surf(o.x, o.z)) < 1.2) continue;
      const l = Math.hypot(p.x - q.x, p.z - q.z) || 1, d = [(p.x - q.x) / l, (p.z - q.z) / l]; out.push({ x: p.x - d[0] * 0.4, z: p.z - d[1] * 0.4, y: f.y[i], out: d, under: false });
    }
  }
  return out;
}

export class StationNav {
  // rail: a tile's t.rail; onSeg(f, i, x, z): railways.js; surf(x, z): the pavement
  constructor(rail, onSeg, surf) {
    this.rail = rail; this.onSeg = onSeg; this.trees = new Map(); this.doors = rail.ways?.doors || waysIn(rail, surf); this.streets = rail.ways?.ways || []; this.walks = new Map(); // (walks: by door, the ways on over a surveyed square's pavement: pavementWay.js)
    this.list = [...(rail.guards || []), ...(rail.jr?.walls || [])]; // (and the JR station's: solid in the square's own frame, shibuyaStation.js)
    this.guards = hash(this.list, ([ax, az, , bx, bz]) => [Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz)]);
    const pts = []; for (const T of rail.tracks || []) T.P.forEach((p, i) => pts.push([p, T, i])); this.pts = pts; this.track = hash(pts, ([p]) => [p.x, p.z, p.x, p.z]);
  }
  floor(x, z, y) {
    const up = this.rail.under?.step(x, z, y); if (up != null && Math.abs(up - y) < 0.6) return up;
    let best = this.rail.under ? this.rail.under.floor(x, z, y) : null; const L = this.rail.grid?.get(Math.floor(x / FLOORS) * 65536 + Math.floor(z / FLOORS));
    if (L) for (let j = 0; j < L.length; j += 2) { const f = this.rail.floors[L[j]]; if (f.road || (f.ring && !f.at)) continue; const h = f.at ? f.at(x, z) : this.onSeg(f, L[j + 1], x, z); if (h == null || h > y + 0.6 || h < y - 0.6) continue; if (best == null || Math.abs(h - y) < Math.abs(best - y)) best = h; }
    return best != null && Math.abs(best - y) < 0.6 ? best : null;
  }
  shut(ax, az, bx, bz, y) { // is a railing, a gate or a glass wall between two points?
    for (const [x, z] of [[ax, az], [bx, bz]]) for (const i of this.guards.get(Math.floor(x / GC) * 65536 + Math.floor(z / GC)) || []) { const g = this.list[i]; if (Math.min(g[2], g[5]) < y + 1.4 && (g[6] ?? Math.max(g[2], g[5])) > y - 1.4 && cross(ax, az, bx, bz, g[0], g[1], g[3], g[4])) return true; }
    return false;
  }
  key(x, z, y) { return (Math.round(x / H) * 4096 + Math.round(z / H)) * 64 + ((Math.round(y / 2.5) + 32) & 63); }
  // the way on from door e over the street, or null: [[x, z, crossing], …]
  street(e) { const W = this.walks.get(e); return W?.length ? W[Math.floor(Math.random() * W.length)] : this.streets[e]; }
  // everything within reach of way in e: a tree of steps back to it. A generator (a big station takes a while)
  * grow(e) {
    const D = this.doors[e], T = { N: [], at: new Map() }, heap = [], push = (n) => { let i = heap.push(n) - 1; while (i && heap[(i - 1) >> 1].d > n.d) { heap[i] = heap[(i - 1) >> 1]; i = (i - 1) >> 1; } heap[i] = n; };
    const pop = () => { const top = heap[0], n = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1].d < heap[c].d) c++; if (heap[c].d >= n.d) break; heap[i] = heap[c]; i = c; } heap[i] = n; } return top; };
    let s0 = null; for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) { // (the first spot of the grid that is on the steps)
      const x = (Math.round(D.x / H) + a) * H, z = (Math.round(D.z / H) + b) * H, y = this.floor(x, z, D.y), d = Math.hypot(x - D.x, z - D.z); if (y != null && (!s0 || d < s0.d)) s0 = { x, z, y, d }; }
    if (!s0) return T; push({ ...s0, d: 0, up: null });
    let c = 0;
    while (heap.length && T.N.length < MOST) {
      if ((++c & 127) === 0) yield;
      const n = pop(), k = this.key(n.x, n.z, n.y); if (T.at.has(k)) continue;
      T.at.set(k, n); T.N.push(n); if (n.d > (this.rail.under?.far || FAR)) continue; // (a real station may be a longer walk: shibuyaLay.js)
      let open = 0; const next = [];
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) {
        if (!a && !b) continue; const x = n.x + a * H, z = n.z + b * H, y = this.floor(x, z, n.y); if (y == null) continue; open++;
        if (T.at.has(this.key(x, z, y)) || this.shut(n.x, n.z, x, z, n.y)) continue; next.push([x, z, y, a && b ? 1.414 : 1]);
      }
      const by = open < 8 ? 2.6 : 1; // (away from the walls and the platforms' edges, where there is room)
      for (const [x, z, y, l] of next) push({ x, z, y, d: n.d + l * H * by, up: n });
    }
    return T;
  }
  // a floor no way in near here leads to (deep down, at the far end of a change of lines): its people come and go by the
  // spot furthest off along it
  * growHere(e) { const T = yield* this.grow(e); if (!T.N.length) return T; let far = T.N[0]; for (const n of T.N) if (n.d < 130) far = n; this.doors[e] = { ...this.doors[e], x: far.x, y: far.y, z: far.z }; return yield* this.grow(e); }
  // the way from a point in tree T back to its way in: [[x, y, z], …], its corners taken off
  way(T, n) {
    const P = []; for (let q = n; q; q = q.up) P.push([q.x, q.y, q.z]);
    const Q = [P[0]]; let i = 0;
    while (i < P.length - 1) { // (as far as one sees in a straight line, up to 8 m)
      let j = Math.min(P.length - 1, i + 11); for (; j > i + 1; j--) if (this.clear(P[i], P[j])) break; Q.push(P[j]); i = j;
    }
    return Q;
  }
  clear(a, b) {
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.ceil(l / 0.35); let y = a[1], px = a[0], pz = a[2]; const ox = (-(b[2] - a[2]) / (l || 1)) * 0.3, oz = ((b[0] - a[0]) / (l || 1)) * 0.3;
    for (let i = 1; i <= n; i++) { const x = a[0] + ((b[0] - a[0]) * i) / n, z = a[2] + ((b[2] - a[2]) * i) / n, h = this.floor(x, z, y); if (h == null || this.floor(x + ox, z + oz, h) == null || this.floor(x - ox, z - oz, h) == null || this.shut(px, pz, x, z, h)) return false; y = h; px = x; pz = z; }
    return Math.abs(y - b[1]) < 0.7;
  }
  // the node of T nearest to (x, z) at about y
  near(T, x, z, y, r = 2) { let b = null, bd = r * r; const R = Math.ceil(r / H), X = Math.round(x / H), Z = Math.round(z / H); for (let a = -R; a <= R; a++) for (let c = -R; c <= R; c++) for (const h of [0, 1.3, -1.3]) { const n = T.at.get(this.key((X + a) * H, (Z + c) * H, y + h)); if (!n || Math.abs(n.y - y) > 1) continue; const d = (n.x - x) ** 2 + (n.z - z) ** 2; if (d < bd) { bd = d; b = n; } } return b; }
  // the track beside a platform's floor at node n, if one runs within reach of its edge: { T, i, dx, dz (towards it), d }
  beside(n) {
    let b = null; const X = Math.floor(n.x / GC), Z = Math.floor(n.z / GC);
    for (let a = -1; a < 2; a++) for (let c = -1; c < 2; c++) for (const i of this.track.get((X + a) * 65536 + Z + c) || []) { const [p, T, k] = this.pts[i], up = n.y - T.y[k]; if (up < 0.6 || up > 1.6) continue; const d = Math.hypot(p.x - n.x, p.z - n.z); if (d < 5.5 && (!b || d < b.d)) b = { T, i: k, d }; }
    if (!b) return null;
    const P = b.T.P, i = Math.min(b.i, P.length - 2), l = Math.hypot(P[i + 1].x - P[i].x, P[i + 1].z - P[i].z) || 1, tx = (P[i + 1].x - P[i].x) / l, tz = (P[i + 1].z - P[i].z) / l, o = (P[i].x - n.x) * -tz + (P[i].z - n.z) * tx;
    return { T: b.T, dx: -tz * Math.sign(o), dz: tx * Math.sign(o), d: Math.abs(o) };
  }
}
