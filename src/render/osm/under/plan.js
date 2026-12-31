
// What a mapped entrance's name says: often it is only its number ("4", "２番出口", "Exit 5"), or ends in it
// ("久屋大通4番出入口") → { no, name, en }: the number or letter, and the name without it (none: the station's, on the sign)
const NO = '([A-Z]?\\d{1,3}[A-Za-z]?|[A-Z])', ONLY = new RegExp(`^(?:出入?口|exit|entrance|sortie|ausgang|uscita|salida)?\\s*(?:no\\.?\\s*)?${NO}\\s*(?:番|号)?\\s*(?:出入?口|exit)?$`, 'i'), TAIL = new RegExp(`^(.+?)\\s*(?:${NO}\\s*(?:番|号)?\\s*出入?口|出入?口\\s*${NO})$`);
// (Tenjin's: "西12c", west 12c, one of the underground street's; "天神16(アクロス福岡)", number 16 and the building it is at)
const SIDE = /^([東西南北])-?0*(\d{1,2}[a-z]?)$/, AT = /^([^\d()]*[^\x00-\x7f\d()])0*(\d{1,2}[a-z]?)(?:\((.+)\))?$/;
export function exitLabel(name, en) {
  const s = (name || '').normalize('NFKC').trim().replace(/出入り口/g, '出入口'), only = s.match(ONLY), side = s.match(SIDE), at = s.match(AT);
  if (only) return { no: only[1].toUpperCase() };
  if (side) return { no: side[1] + side[2] };
  if (at) return { no: at[2], name: at[1] };
  const m = s.match(TAIL); if (!m) return { name, en };
  return { no: m[2] || m[3], name: m[1].replace(/^地下鉄/, '').split(/\s+/)[0] };
}
// THE PASSAGES UNDER THE STREET, PLANNED. The map has a station's passages in pieces: round Shibuya 139 of them that do
// not meet, with 170 ends that lead nowhere, each on a level of its own. Built as mapped they were a maze of dead ends.
// Here a tile's pieces become one floor you can walk: a concourse a storey under the street. What is mapped lies where
// it is mapped; pieces near one another are joined, every mapped entrance gets its stair and a way to it, every station
// its hall over the platforms, and an end that leads nowhere gets a stair up to the street or goes.
//
// All in tile metres, plan only: [x, z]. No three.js in here, so it can be tried on its own (test/under.test.js).

export const DEPTH = 5.4;                       // the concourse floor under the street (m)
export const RUN = 10.6;                        // a street stair, from its top step to its foot (m, a landing in it)
export const WELL_HW = 1.75;                    // its half-width, wall to wall
export const halfOf = (X) => X.hw || WELL_HW;   // (one whose real width is known: that)
export const OPEN = 6.4;                        // how much of it lies open to the sky (the rest has the pavement over it)
const HW = 2.6, GEN = 2.5, MARGIN = 7;          // a passage's half-width, one of ours; how far in from the tile's edge ours stay
const SNAP = 1.5, TJOIN = 3.6;
const AHEAD = 3.6, LEAST = 20;                  // the pavement kept clear before a stair's top step; the shortest underpass worth its stairs (m)

const hyp = Math.hypot;
// the point of the line P nearest (x, z): { d, x, z, k, f }
export function nearest(P, x, z) {
  let b = null;
  for (let k = 0; k + 1 < P.length; k++) {
    const [ax, az] = P[k], ex = P[k + 1][0] - ax, ez = P[k + 1][1] - az, f = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)));
    const px = ax + ex * f, pz = az + ez * f, d = hyp(px - x, pz - z);
    if (!b || d < b.d) b = { d, x: px, z: pz, k, f };
  }
  return b;
}
const lengthOf = (P) => { let s = 0; for (let k = 0; k + 1 < P.length; k++) s += hyp(P[k + 1][0] - P[k][0], P[k + 1][1] - P[k][1]); return s; };
const boxOf = (P) => { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const [x, z] of P) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], z); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], z); } return b; };

class Net {
  constructor(S) { this.S = S; this.N = []; this.E = []; }
  node(x, z, r = SNAP) {
    let b = -1, bd = r;
    this.N.forEach((n, i) => { const d = hyp(n.x - x, n.z - z); if (d < bd) { bd = d; b = i; } });
    if (b < 0) { b = this.N.length; this.N.push({ x, z, edge: x < 0 || z < 0 || x > this.S || z > this.S }); }
    return b;
  }
  add(P, o = {}) {
    const a = this.node(...P[0]), b = this.node(...P[P.length - 1]);
    if (a === b && lengthOf(P) < 6) return null;
    P = P.slice(); P[0] = [this.N[a].x, this.N[a].z]; P[P.length - 1] = [this.N[b].x, this.N[b].z];
    const e = { a, b, P, hw: HW, box: boxOf(P), ...o };
    e.out = P.some(([x, z]) => x < 0 || z < 0 || x > this.S || z > this.S); // (it runs on into the next tile, which has the rest)
    if (e.out && !e.hall) e.hw = HW;
    this.E.push(e); return e;
  }
  // cut edge e at its point q and return the node there
  split(e, q) {
    const n = this.node(q.x, q.z, 1.2);
    if (n === e.a || n === e.b) return n;
    const { a, b, P, box, out, ...rest } = e, i = this.E.indexOf(e), A = [...P.slice(0, q.k + 1), [q.x, q.z]], B = [[q.x, q.z], ...P.slice(q.k + 1)];
    this.E.splice(i, 1); void a; void b; void box; void out;
    this.add(A, rest); this.add(B, rest);
    return n;
  }
  // the nearest place on the net to (x, z), of the edges ok(e) allows
  at(x, z, r, ok = null, E = this.E) {
    let b = null;
    for (const e of E) {
      if (x < e.box[0] - r || z < e.box[1] - r || x > e.box[2] + r || z > e.box[3] + r || (ok && !ok(e))) continue;
      const q = nearest(e.P, x, z);
      if (q.d < r && (!b || q.d < b.d)) { b = q; b.e = e; }
    }
    return b;
  }
  degree() { const d = new Array(this.N.length).fill(0); for (const e of this.E) { d[e.a]++; d[e.b]++; } return d; }
  parts() {
    const p = this.N.map((_, i) => i), f = (i) => { while (p[i] !== i) i = p[i] = p[p[i]]; return i; };
    for (const e of this.E) p[f(e.a)] = f(e.b);
    for (const e of this.E) e.part = f(e.a);
    const m = new Map();
    for (const e of this.E) { let L = m.get(e.part); if (!L) m.set(e.part, (L = [])); L.push(e); }
    return m;
  }
}

// a stairwell's outline in plan, from s0 to s1 along it (o: how much wider)
export const wellRing = (X, s0 = 0, s1 = X.run || RUN, o = 0) => { const [x, z] = X.m, [ux, uz] = X.u, w = halfOf(X) + o; return [[s0, w], [s1, w], [s1, -w], [s0, -w]].map(([s, a]) => [x + ux * s - uz * a, z + uz * s + ux * a]); };
const inWell = (X, x, z, o) => { const dx = x - X.m[0], dz = z - X.m[1], s = dx * X.u[0] + dz * X.u[1], a = Math.abs(-dx * X.u[1] + dz * X.u[0]); return s > -o && s < (X.run || RUN) - 0.2 && a < halfOf(X) + o; };
const crosses = (wells, P, hw) => wells.some((X) => {
  for (let k = 0; k + 1 < P.length; k++) {
    const [ax, az] = P[k], ex = P[k + 1][0] - ax, ez = P[k + 1][1] - az, n = Math.max(1, Math.ceil(hyp(ex, ez) / 0.8));
    for (let i = 0; i <= n; i++) if (inWell(X, ax + (ex * i) / n, az + (ez * i) / n, hw)) return true;
  }
  return false;
});

// the pieces of the line P that no road tunnel is in the way of
export function clearOf(P, dug) {
  const all = [[...P[0], 1]], out = [[]];
  for (let k = 1; k < P.length; k++) { const [ax, az] = P[k - 1], [bx, bz] = P[k], n = Math.max(1, Math.ceil(hyp(bx - ax, bz - az) / 2)); for (let i = 1; i <= n; i++) all.push([ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n, i === n ? 1 : 0]); }
  let any = false;
  for (const q of all) { if (dug(q[0], q[1])) { any = true; if (out[out.length - 1].length) out.push([]); } else out[out.length - 1].push(q); }
  if (!any) return [P];
  return out.map((Q) => Q.filter((q, i) => q[2] || i === 0 || i === Q.length - 1).map(([x, z]) => [x, z])).filter((Q) => Q.length > 1 && lengthOf(Q) > 4);
}

// I: { S, walks: [{pts, steps, level, layer}], gates: [{x, z, name, en}], halls: [{P, hw, holes, st}], road(x, z, m), solid(x, z), barred(x, z) }
//   dug(x, z): a road tunnel is in a passage's way there; reachOf(x, z): how long a stair from the street has to be; blocked(X): a road tunnel in a stair's way
//   snug(x, z): the pavements are known as they are drawn there: a mapped entrance with no room at first is looked at again, closely
//   road: is a carriageway within m of the point; solid: a building there; barred: a cutting or water: nothing of ours under it
// → { strips: [{P, hw, hall}], exits: [{m, u, name, en, no}], stats }
export function* planUnder(I) {
  const { S, road, solid, barred, dug = () => false, reachOf = () => RUN, blocked = () => false, snug = () => false } = I, net = new Net(S), wells = [], rnd = [0, 1.6, 3.2, 5, 7, 9.5, 12.5], fineRnd = [0, 1.2, 2.4, 3.6, 5, 6.4, 8, 9.6, 11.2, 13, 15, 17];
  const inside = (x, z, m = MARGIN) => x > m && z > m && x < S - m && z < S - m;
  const clearLine = (P) => { for (let k = 0; k + 1 < P.length; k++) { const n = Math.max(1, Math.ceil(hyp(P[k + 1][0] - P[k][0], P[k + 1][1] - P[k][1]) / 3)); for (let i = 0; i <= n; i++) { const f = i / n, x = P[k][0] + (P[k + 1][0] - P[k][0]) * f, z = P[k][1] + (P[k + 1][1] - P[k][1]) * f; if (!inside(x, z) || barred(x, z)) return false; } } return true; };
  const holes = I.halls.flatMap((h) => h.holes || []); // (the openings in the halls' floors: [ax, az, bx, bz, half-width])
  const overHole = (P, hw) => holes.some(([ax, az, bx, bz, w]) => P.some((q, k) => { if (!k) return false; const p = P[k - 1], n = Math.max(1, Math.ceil(hyp(q[0] - p[0], q[1] - p[1]))); for (let i = 0; i <= n; i++) if (nearest([[ax, az], [bx, bz]], p[0] + ((q[0] - p[0]) * i) / n, p[1] + ((q[1] - p[1]) * i) / n).d < w + hw * 0.5) return true; return false; }));

  // ---- the halls over the platforms, then what is mapped (below the street: a tunnel through a building is not)
  for (const H of I.halls) net.add(H.P, { hw: H.hw, hall: H, keep: true });
  for (const w of I.walks) {
    const lv = w.level ?? w.layer ?? -1;
    if (lv > 0 || (lv === 0 && !(w.layer < 0))) continue;
    const P = []; for (let i = 0; i + 1 < w.pts.length; i += 2) { const q = [w.pts[i], w.pts[i + 1]], l = P[P.length - 1]; if (!l || hyp(l[0] - q[0], l[1] - q[1]) > 0.4) P.push(q); }
    if (P.length < 2) continue;
    // (and not through a road tunnel: up to it from either side)
    for (const Q of clearOf(P, dug)) net.add(Q, { mapped: true, steps: w.steps, ...(w.landing ? { landing: true } : {}) }); // (landing: a stair of its own goes on down from there, to a real station's floors: no dead end, and nothing to be joined to)
    yield;
  }
  // where one runs into another's side they meet
  for (let round = 0; round < 2; round++) {
    const n0 = net.N.length;
    for (let i = 0; i < n0; i++) {
      const n = net.N[i];
      for (let guard = 0; guard < 6; guard++) {
        const q = net.at(n.x, n.z, TJOIN, (e) => e.a !== i && e.b !== i);
        if (!q) break;
        const m = net.split(q.e, q);
        if (m === i) continue;
        if (net.E.some((e) => (e.a === i && e.b === m) || (e.a === m && e.b === i))) break;
        net.E.push({ a: i, b: m, P: [[n.x, n.z], [net.N[m].x, net.N[m].z]], hw: HW, box: boxOf([[n.x, n.z], [net.N[m].x, net.N[m].z]]), mapped: true });
      }
      if ((i & 31) === 31) yield;
    }
  }
  const stats = { pieces: net.parts().size, joined: 0, exits: 0, pruned: 0, dropped: 0 };

  // ---- pieces near one another, joined by the shortest passage between them (a piece with a station reaches further)
  const link = function* (A, B0, max) {
    let best = null, work = 0;
    for (const e of A) {
     // (only what is near this one at all)
     const B = B0.filter((f) => !(e.box[2] < f.box[0] - max || e.box[3] < f.box[1] - max || e.box[0] > f.box[2] + max || e.box[1] > f.box[3] + max)); if (!B.length) continue;
     if ((++work & 7) === 0) yield;
     for (let k = 0; k + 1 < e.P.length; k++) {
      const [ax, az] = e.P[k], [bx, bz] = e.P[k + 1], n = Math.max(1, Math.ceil(hyp(bx - ax, bz - az) / 6));
      for (let i = 0; i <= n; i++) {
        const x = ax + ((bx - ax) * i) / n, z = az + ((bz - az) * i) / n; if (!inside(x, z)) continue;
        for (const f of B) {
          const r = best ? best.d : max; if (x < f.box[0] - r || z < f.box[1] - r || x > f.box[2] + r || z > f.box[3] + r) continue;
          const q = nearest(f.P, x, z); if (q.d < r && inside(q.x, q.z) && clearLine([[x, z], [q.x, q.z]]) && !overHole([[x, z], [q.x, q.z]], GEN)) best = { d: q.d, a: { x, z, k, f: i / n }, b: q, e, f };
        }
      }
     }
    }
    return best;
  };
  // (known: what was found for a pair of pieces, and how far it was looked for. Every pair was searched again after every join, most of the time a city took to load)
  const known = new Map();
  for (let guard = 0; guard < 400; guard++) {
    const parts = [...net.parts().values()].map((L) => { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const e of L) { b[0] = Math.min(b[0], e.box[0]); b[1] = Math.min(b[1], e.box[1]); b[2] = Math.max(b[2], e.box[2]); b[3] = Math.max(b[3], e.box[3]); } return { L, b, hall: L.some((e) => e.hall), landing: L.some((e) => e.landing), id: L.length + '|' + b.map((v) => v.toFixed(1)).join() }; });
    let best = null;
    for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
      const p = parts[i], q = parts[j]; if (p.landing || q.landing) continue; const max = p.hall && q.hall ? 130 : p.hall || q.hall ? 80 : 45, k = p.id + '~' + q.id;
      if (p.b[0] - max > q.b[2] || q.b[0] - max > p.b[2] || p.b[1] - max > q.b[3] || q.b[1] - max > p.b[3]) continue;
      const far = best ? Math.min(max, best.d) : max; if (Math.hypot(Math.max(0, p.b[0] - q.b[2], q.b[0] - p.b[2]), Math.max(0, p.b[1] - q.b[3], q.b[1] - p.b[3])) >= far) continue;
      let l = known.get(k); if (!l || (!l.on && l.far < far)) known.set(k, (l = { far, on: yield* link(p.L, q.L, far) }));
      if (l.on && l.on.d < far) best = l.on;
    }
    yield;
    if (!best) break;
    const a = net.split(best.e, best.a), b = net.split(best.f, best.b);
    if (a === b) { if (guard > 380) break; continue; }
    net.add([[net.N[a].x, net.N[a].z], [net.N[b].x, net.N[b].z]], { hw: GEN }); stats.joined++;
  }

  // ---- the ways up to the street
  const wells4 = (X, W) => crosses(W, wellRing(X, -0.5, X.run, 0.6).concat([wellRing(X, -0.5, X.run, 0.6)[0]]), 0.5) || W.some((Y) => hyp(X.m[0] - Y.m[0], X.m[1] - Y.m[1]) < 9);
  const paved = (X) => { for (let s = -AHEAD; s <= OPEN + 0.4; s += 1) for (const a of [-WELL_HW - 0.45, 0, WELL_HW + 0.45]) { const x = X.m[0] + X.u[0] * s - X.u[1] * a, z = X.m[1] + X.u[1] * s + X.u[0] * a; if (!inside(x, z, 3) || road(x, z, 0.3) || solid(x, z) || barred(x, z)) return false; } return true; };
  // a stair with its top near (x, z), and the passage from its foot to the net. from: a node it must start at (an end that leads nowhere)
  const stairAt = function* (x, z, reach, { spread = 6, ok = null, fine = false } = {}) {
    let best = null, n = 0;
    // (only the passages and stairs in reach of here: every one of some hundred places round it was held against the whole tile's, half of all the time its stations took)
    const wide = 13 + Math.max(reach, 14) + reachOf(x, z) + 20, E = net.E.filter((e) => x > e.box[0] - wide && x < e.box[2] + wide && z > e.box[1] - wide && z < e.box[3] + wide), W = wells.filter((X) => hyp(X.m[0] - x, X.m[1] - z) < wide + (X.run || RUN));
    // (fine: twice the headings and places, for a pavement hardly wider than the stair that runs at a slant to all sixteen)
    const turnsAt = fine ? 24 : 10, ways = fine ? 32 : 16;
    for (const r of fine ? fineRnd : rnd.slice(0, spread + 1)) {
      if (best && r > best.r + 4) break;
      const turns = r ? turnsAt : 1;
      for (let t = 0; t < turns; t++) {
        const mx = x + Math.cos((t / turns) * 6.2832) * r, mz = z + Math.sin((t / turns) * 6.2832) * r;
        if (!inside(mx, mz, 5) || road(mx, mz, 0.6) || solid(mx, mz)) continue;
        const run = reachOf(mx, mz);
        for (let a = 0; a < ways; a++) {
          if ((++n & 7) === 0) yield;
          const u = [Math.cos((a / ways) * 6.2832), Math.sin((a / ways) * 6.2832)], X = { m: [mx, mz], u, run }, far = run + 3.4;
          const fx = mx + u[0] * run, fz = mz + u[1] * run, tx = fx + u[0] * 1.8, tz = fz + u[1] * 1.8;
          if (!inside(tx, tz) || barred(fx, fz)) continue;
          const q = net.at(tx, tz, best ? Math.min(reach, best.cost - r * 2.2) : reach, ok, E); if (!q || !inside(q.x, q.z)) continue;
          const cost = q.d + r * 2.2; if (best && cost >= best.cost) continue;
          if (wells4(X, W)) continue;
          // (clear of the passages there are: the stair's side walls would stand across them)
          if (E.some((e) => !(X.m[0] + far < e.box[0] - e.hw || X.m[0] - far > e.box[2] + e.hw || X.m[1] + far < e.box[1] - e.hw || X.m[1] - far > e.box[3] + e.hw) && [0, 0.25, 0.5, 0.75, 0.93].some((f) => nearest(e.P, mx + u[0] * run * f, mz + u[1] * run * f).d < e.hw + WELL_HW + 0.5))) continue;
          const P = [[fx, fz], [tx, tz], [q.x, q.z]], own = [...W, X];
          if (!clearLine(P.slice(1)) || crosses(own, [[tx, tz], [q.x, q.z]], GEN + 0.2) || overHole([[tx, tz], [q.x, q.z]], GEN)) continue;
          if (blocked(X) || !paved(X)) continue; // (last: it asks after every wall round the opening, by far the dearest of these)
          best = { X, q, P, cost, r };
        }
      }
    }
    return best;
  };
  const place = (B, info) => {
    const n = net.split(B.q.e, B.q); B.P[2] = [net.N[n].x, net.N[n].z];
    if (hyp(B.P[2][0] - B.P[1][0], B.P[2][1] - B.P[1][1]) < 0.3) B.P.splice(1, 1);
    const e = net.add(B.P, { hw: GEN, foot: true }); if (!e) return false;
    net.N[e.a].exit = true; const X = { ...B.X, ...info }; wells.push(X); stats.exits++;
    return true;
  };
  // (those mapped first, nearest a station first)
  const gates = [], served = new Set();
  for (const g of [...I.gates].sort((a, b) => !!b.fixed - !!a.fixed)) if (inside(g.x, g.z, 4) && !gates.some((o) => hyp(o.x - g.x, o.z - g.z) < 9)) gates.push(g);
  for (const g of gates) { const p = net.at(g.x, g.z, 95); g.d = p ? p.d : Infinity; }
  gates.sort((a, b) => a.d - b.d);
  const serve = function* (fine) {
    for (const g of gates) { if (served.has(g) || !(g.d < 95) || (fine && !snug(g.x, g.z))) continue; yield; const B = yield* stairAt(g.x, g.z, 95, { fine }); if (B && place(B, { ...exitLabel(g.name, g.en), ...(g.no ? { no: g.no } : {}), gate: true })) served.add(g); }
  };
  // (first those whose very place and direction are known, g.fixed: only how far along it the stair starts, up to slide m on, and
  // its passage are looked for. Clear of the passages there are, if it can be: its side walls would stand across them)
  const over = (X, e) => [0, 0.25, 0.5, 0.75, 1].some((f) => nearest(e.P, X.m[0] + X.u[0] * X.run * f, X.m[1] + X.u[1] * X.run * f).d < e.hw + halfOf(X) + 0.5), astride = (X) => net.E.some((e) => over(X, e));
  // (a passage mapped right under it goes, if every other one is still joined to all it was)
  const makeWay = (X) => { for (const e of net.E.filter((o) => !o.hall && !o.out && !o.landing && over(X, o))) { const n = net.parts().size, i = net.E.indexOf(e); net.E.splice(i, 1); if (net.parts().size > n) net.E.splice(i, 0, e); } };
  const fix = function* (g, o, strict) {
    const { u } = g.fixed, m = [g.fixed.m[0] + u[0] * o, g.fixed.m[1] + u[1] * o], run = reachOf(...m), X = { m, u, run, hw: g.fixed.hw }, f = [m[0] + u[0] * run, m[1] + u[1] * run], t = [f[0] + u[0] * 1.8, f[1] + u[1] * 1.8], no = new Set();
    if (blocked(X) || !inside(...t) || (strict && astride(X))) return false;
    // (to the passages that go to a station, if any are in reach: a stub near by may go yet, and the stair with it)
    const main = new Set([...net.parts().values()].filter((L) => L.some((e) => e.hall)).flat());
    for (let k = 0; k < 40; k++) {
      yield; const q = net.at(...t, 95, (e) => !no.has(e) && main.has(e)) || net.at(...t, 95, (e) => !no.has(e)); if (!q) return false; const P = [f, t, [q.x, q.z]];
      if (hyp(q.x - f[0], q.z - f[1]) > SNAP + 0.2 && inside(q.x, q.z) && clearLine(P.slice(1)) && !crosses([...wells, X], [t, P[2]], GEN + 0.2) && !overHole([t, P[2]], GEN) && place({ X, q, P }, { ...exitLabel(g.name, g.en), ...(g.no ? { no: g.no } : {}), gate: true, roof: g.fixed.roof })) return true;
      no.add(q.e);
    }
    return false;
  };
  for (const g of gates) if (g.fixed) makeWay({ ...g.fixed, run: reachOf(...g.fixed.m) });
  for (const g of gates) if (g.fixed) for (const strict of [true, false]) for (let o = 0; o <= (g.fixed.slide || 0) + 1e-6 && !served.has(g); o += 0.5) if (yield* fix(g, o, strict)) served.add(g);
  yield* serve(false); yield* serve(true);

  // ---- ends that lead nowhere: a stair up, a passage on to the next one near it, or away with them
  const freeEnds = () => { const d = net.degree(); return net.N.map((n, i) => i).filter((i) => d[i] === 1 && !net.N[i].exit && !net.N[i].edge && !net.N[i].end); };
  for (let guard = 0; guard < 900; guard++) {
    const ends = freeEnds(); if (!ends.length) break;
    const i = ends[0], n = net.N[i], e = net.E.find((q) => q.a === i || q.b === i), L = lengthOf(e.P);
    yield;
    if (!e.landing && !wells.some((X) => hyp(X.m[0] - n.x, X.m[1] - n.z) < 38) && (L > 9 || e.hall)) {
      const B = yield* stairAt(n.x, n.z, 26, { spread: 5 });
      if (B && place(B, { name: '', en: '' })) continue; // (the net has changed: what is left of this end is looked at afresh)
    }
    if (e.hall || e.out || e.landing) { n.end = true; continue; }
    const q = net.at(n.x, n.z, 30, (o) => o !== e && !o.foot && !(o.a === e.a || o.b === e.a || o.a === e.b || o.b === e.b));
    if (q && L > 12 && inside(n.x, n.z) && inside(q.x, q.z) && clearLine([[n.x, n.z], [q.x, q.z]]) && !crosses(wells, [[n.x, n.z], [q.x, q.z]], GEN + 0.2) && !overHole([[n.x, n.z], [q.x, q.z]], GEN)) {
      const m = net.split(q.e, q), o = net.add([[n.x, n.z], [net.N[m].x, net.N[m].z]], { hw: GEN }); if (o) continue;
    }
    net.E.splice(net.E.indexOf(e), 1); stats.pruned++;
  }
  yield* serve(true); // (once more: often the ends just gone lay under the pavement of one that found no room)
  // (a stair whose passage went with an end like that goes too)
  const joined = (X) => net.E.some((e) => [e.a, e.b].some((i) => net.N[i].exit && hyp(net.N[i].x - X.m[0] - X.u[0] * X.run, net.N[i].z - X.m[1] - X.u[1] * X.run) < 1.6)); // (as near as two points become one: SNAP)
  const loose = () => { for (let i = wells.length - 1; i >= 0; i--) if (!joined(wells[i])) { wells.splice(i, 1); stats.exits--; } };
  loose();
  // ---- a piece with no way in is no use to anyone; a station always has one
  const shut = [];
  for (const L of net.parts().values()) {
    if (L.some((e) => e.landing)) continue;
    // (two stairs down to one small room, and nothing else there: Place Diaghilev in Paris, far from its station's hall)
    if (!L.some((e) => e.out || e.hall) && L.reduce((s, e) => s + lengthOf(e.P), 0) < LEAST) { for (const e of L) net.E.splice(net.E.indexOf(e), 1); stats.dropped++; continue; }
    const has = () => wells.filter((X) => L.some((e) => net.N[e.a].exit && hyp(net.N[e.a].x - X.m[0] - X.u[0] * X.run, net.N[e.a].z - X.m[1] - X.u[1] * X.run) < 1.6)).length;
    let k = has(); const on = L.some((e) => e.out), want = L.some((e) => e.hall) || !on ? 2 : 1; // (on: it goes on in the next tile, which has the rest of it)
    for (const f of [0.5, 0.15, 0.85]) {
      if (k >= want) break;
      for (const e of L.slice().sort((a, b) => (b.hall ? 1 : 0) - (a.hall ? 1 : 0)).slice(0, 5)) {
        if (k >= want) break;
        const p = e.P[Math.min(e.P.length - 2, Math.floor((e.P.length - 1) * f))], r = e.P[Math.min(e.P.length - 1, Math.floor((e.P.length - 1) * f) + 1)], c = [(p[0] + r[0]) / 2, (p[1] + r[1]) / 2], l = hyp(r[0] - p[0], r[1] - p[1]) || 1, nx = -(r[1] - p[1]) / l, nz = (r[0] - p[0]) / l;
        for (const o of [14, -14, 24, -24, 36, -36]) { yield; const B = yield* stairAt(c[0] + nx * o, c[1] + nz * o, 60, { spread: 6 }); if (B && place(B, { name: '', en: '' })) { k++; break; } }
      }
    }
    // (a station still shut in, its street all carriageway and shop fronts (Ikejiri-ohashi, under a motorway on legs): every heading and
    // every few metres along it, near and far. Nobody is to be left down there)
    if (!k && !on) for (const e of L.filter((e) => e.hall)) for (const f of [0.5, 0.25, 0.75, 0.05, 0.95]) for (const o of [16, -16, 30, -30, 48, -48]) {
      if (k >= 2) break;
      const i = Math.min(e.P.length - 2, Math.floor((e.P.length - 1) * f)), p = e.P[i], r = e.P[i + 1], l = hyp(r[0] - p[0], r[1] - p[1]) || 1, B = yield* stairAt((p[0] + r[0]) / 2 - ((r[1] - p[1]) / l) * o, (p[1] + r[1]) / 2 + ((r[0] - p[0]) / l) * o, 80, { fine: true });
      if (B && place(B, { name: '', en: '' })) k++;
    }
    // (and if there is none even so: concourse.js puts a lift in its hall)
    if (!k) { const H = L.filter((e) => e.hall).sort((a, b) => lengthOf(b.P) * b.hw - lengthOf(a.P) * a.hw)[0]; if (H) shut.push({ P: H.P, hw: H.hw, name: H.hall.name || '' }); }
    if (k < 2 && !on && !L.some((e) => e.hall)) { // (one way in and no other out: a dead end)
      const n = L[0].a, now = [...net.parts().values()].find((M) => M.some((e) => e.a === n || e.b === n)) || []; // (a stair put in since has cut its passages anew)
      for (const e of now) net.E.splice(net.E.indexOf(e), 1);
      stats.dropped++;
    }
  }
  loose();
  const taken = new Set(wells.map((X) => X.no)); let no = 0;
  for (const X of wells) if (!X.no && snug(...X.m)) X.no = ''; else if (!X.no) { do no++; while (taken.has(String(no))); X.no = String(no); } // (one with no number on the map: the next that is free)
  stats.parts = net.parts().size; stats.ends = freeEnds().length;
  return { strips: net.E.map((e) => ({ P: e.P, hw: e.hw, hall: e.hall || null, foot: !!e.foot })), exits: wells, shut, stats };
}
