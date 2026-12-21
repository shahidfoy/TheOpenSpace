// THE BRIDGES AND DECKS, DRESSED: PLATEAU's LOD2 bridges are plain solids (decks as slabs, stairs as sloped slabs,
// parapets as low walls), drawn in one colour they read as grey blocks. From photos of the places (Wikimedia
// Commons: the West Exit pedestrian bridge and its stairs, the East Exit deck, Shuto Route 3 over Route 246):
//  - pedestrian decks (low: within DECK_H of the ground): grey tiled walkways, white steel fascias and pale
//    soffit panels; the parapets are white steel railings, posts and vertical bars, that you see through;
//  - their stairs: real steps (treads and risers), open steel flights (a stringer and a railing, no side wall);
//  - the towers from the street up to them (lifts, stair cores): glazed in white frames, mullions every 1.8 m;
//    the enclosed walkways the same over a white spandrel; a slim support is a painted pier (build-shibuya);
//  - the expressway (higher): an asphalt top, weathered concrete sides and piers, a darker underside.
// Where the survey and the photos leave the detail open, it is made up to be plausible. Each face is coloured by
// what it is (codes 71–81, plateauWorker FRN_COL), its corners unshared.

export const DECK_H = 9;   // m over the ground: under this a deck is for people, over it the expressway
const RISE = 0.165;        // a stair step's rise (m)

export const CODE = { pedTop: 71, expTop: 72, pedUnder: 73, expUnder: 74, pedSide: 75, expSide: 76, tread: 77, riser: 78, rail: 79, column: 80, glass: 81 };

// M: { P, N, tri } one chunk's share of a bridge feature; ground(x, z): the ground's height there (or null).
// Returns pieces [{ P, N, I, code }]
export function dressBridge(M, ground) {
  const { P, tri } = M;
  const out = new Map();
  const piece = (code) => { let p = out.get(code); if (!p) out.set(code, (p = { P: [], N: [], I: [], code })); return p; };
  const emit = (code, pts, n) => { // a convex polygon, flat
    const p = piece(code), s = p.P.length / 3;
    for (const q of pts) { p.P.push(q[0], q[1], q[2]); p.N.push(n[0], n[1], n[2]); }
    for (let k = 1; k + 1 < pts.length; k++) p.I.push(s, s + k, s + k + 1);
  };
  // (the survey's walls are wound either way round: drawn from both sides)
  const both = (code, pts, n) => { emit(code, pts, n); emit(code, pts.slice().reverse(), [-n[0], -n[1], -n[2]]); };
  const V = (v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];
  const gAt = (x, z, y) => { const g = ground(x, z); return g == null || !isFinite(g) ? y - 6 : g; };
  // the deck tops' heights, for telling a parapet (a low wall standing on a deck) from a deck's own edge
  const tops = new Map(), TK = (x, z) => Math.round(x) * 65536 + Math.round(z);
  for (let t = 0; t < tri.length; t += 3) {
    const a = V(tri[t]), b = V(tri[t + 1]), c = V(tri[t + 2]), n = normal(a, b, c);
    if (n[1] < 0.95) continue;
    for (const q of [a, b, c, mid(a, b, c)]) { const k = TK(q[0], q[2]); const l = tops.get(k) || []; l.push(q[1]); tops.set(k, l); }
  }
  const onDeck = (x, z, y) => { for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const h of tops.get(TK(x + dx, z + dz)) || []) if (Math.abs(h - y) < 0.12) return true; return false; };
  // (the stair flights' corners: a tall wall that shares one is a flight's side, open steel in the photos)
  const stairV = new Set(), SK = (q) => `${Math.round(q[0] * 10)},${Math.round(q[1] * 10)},${Math.round(q[2] * 10)}`;
  for (let t = 0; t < tri.length; t += 3) {
    const a = V(tri[t]), b = V(tri[t + 1]), c = V(tri[t + 2]), ny = Math.abs(normal(a, b, c)[1]);
    if (ny > 0.3 && ny < 0.95) for (const q of [a, b, c]) stairV.add(SK(q));
  }
  // (a feature with a deck over 11.5 m up anywhere is the expressway: where it comes lower over rising ground its
  // sides are still concrete)
  let expressway = false;
  for (let t = 0; t < tri.length && !expressway; t += 3) {
    const a = V(tri[t]), b = V(tri[t + 1]), c = V(tri[t + 2]);
    if (normal(a, b, c)[1] > 0.95) { const m = mid(a, b, c); expressway = m[1] - gAt(m[0], m[2], m[1]) > 11.5; }
  }
  const rails = [];
  const railTops = new Set();
  for (let t = 0; t < tri.length; t += 3) {
    const a = V(tri[t]), b = V(tri[t + 1]), c = V(tri[t + 2]), n = normal(a, b, c);
    if (n[3] < 1e-6) continue;
    const m = mid(a, b, c), lo = Math.min(a[1], b[1], c[1]), hi = Math.max(a[1], b[1], c[1]);
    // (people's or the expressway's: a deck by its height, a wall by its top: a pier reaching up to the
    // expressway is concrete however low its middle)
    const ped = Math.abs(n[1]) <= 0.3 ? hi - gAt(m[0], m[2], m[1]) < (expressway ? 7 : DECK_H + 2) : m[1] - gAt(m[0], m[2], m[1]) < DECK_H;
    if (n[1] > 0.95) { // a deck top (or a parapet's top: dropped with its walls, below)
      if (ped && railTop(a, b, c)) continue;
      emit(ped ? CODE.pedTop : CODE.expTop, [a, b, c], [0, 1, 0]);
    } else if (n[1] < -0.95) emit(ped ? CODE.pedUnder : CODE.expUnder, [a, b, c], n);
    // a wall on a pedestrian deck that comes down to the street: the survey's blade for a support; round
    // columns under the deck in its place
    // a wall from the street up to a deck: a lift or stair tower's, glazed (white frame at the top and foot)
    else if (ped && Math.abs(n[1]) <= 0.3 && lo - gAt(m[0], m[2], m[1]) < 1.0 && hi - lo > 2.5 && !slopedTop([a, b, c])) glazed([a, b, c], n, lo, hi, 0.5, 0.7);
    // a wall 2.2–5 m tall up on a deck: an enclosed walkway's side, glazed over a white spandrel
    else if (ped && Math.abs(n[1]) <= 0.3 && hi - lo > 2.2 && hi - lo < 5.2 && !slopedTop([a, b, c])) glazed([a, b, c], n, lo, hi, 0.9, 0.6);
    else if (n[1] > 0.3 && ped) stairs([a, b, c], n, emit);
    else if (Math.abs(n[1]) <= 0.3 && ped && hi - lo < 1.6 && lo - gAt(m[0], m[2], m[1]) > 2.5 && onDeck(m[0], m[2], lo)) {
      // a parapet's face: a railing along its top instead
      const top = [a, b, c].filter((q) => Math.abs(q[1] - hi) < 0.05);
      if (top.length === 2) { rails.push([top[0], top[1], lo, lo]); railTops.add(Math.round(hi * 20)); }
    } else if (ped && Math.abs(n[1]) <= 0.3 && (slopedTop([a, b, c]) || (hi - lo > 1.6 && [a, b, c].some((q) => stairV.has(SK(q)))))) {
      // a stair flight's side wall: open steel stairs have a stringer and a railing there, no wall
      const st = slopedTop([a, b, c]);
      if (st) {
        const [p, q] = st, L = Math.hypot(q[0] - p[0], q[2] - p[2]), nn = [-(q[2] - p[2]) / L, (q[0] - p[0]) / L];
        rails.push([p, q, p[1], q[1]]);
        bar(emit, [p[0], p[1] - 0.2, p[2]], [q[0], q[1] - 0.2, q[2]], nn, 0.12, 0.4, CODE.column);
      }
    } else both(ped ? CODE.pedSide : CODE.expSide, [a, b, c], n);
  }
  // a wall's triangle as glass between a white foot band (f m) and head band (h m), mullions drawn as white posts
  function glazed(T, n, lo, hi, f, h) {
    const bands = [[lo - 1, lo + f, CODE.pedSide], [lo + f, hi - h, CODE.glass], [hi - h, hi + 1, CODE.pedSide]];
    for (const [y0, y1, code] of bands) {
      let p = clip(T, (q) => q[1] - y0); p = clip(p, (q) => y1 - q[1]);
      if (p.length >= 3) both(code, p, n);
    }
    // mullions: where the triangle's bottom edge runs (its two lowest corners), one every 1.8 m
    const s = T.slice().sort((p, q) => p[1] - q[1]), [p, q] = [s[0], s[1]];
    if (Math.abs(p[1] - q[1]) > 0.05) return;
    const L = Math.hypot(q[0] - p[0], q[2] - p[2]); if (L < 0.5) return;
    const d = [(q[0] - p[0]) / L, (q[2] - p[2]) / L];
    for (let u = 0.9; u < L; u += 1.8) {
      const x = p[0] + d[0] * u, z = p[2] + d[1] * u;
      // (only inside the triangle: its height at this point along the bottom edge)
      const top = Math.min(hi - h, heightOver(T, x, z));
      if (top - (lo + f) < 0.5) continue;
      post(emit, [x + n[0] * 0.04, lo + f, z + n[2] * 0.04], top - lo - f, d, [n[0], n[2]], 0.08);
      post(emit, [x - n[0] * 0.04, lo + f, z - n[2] * 0.04], top - lo - f, d, [n[0], n[2]], 0.08);
    }
  }
  // (a vertical triangle's highest point above (x, z) on its plane)
  function heightOver(T, x, z) {
    let best = -Infinity;
    for (let i = 0; i < 3; i++) {
      const p = T[i], q = T[(i + 1) % 3], dx = q[0] - p[0], dz = q[2] - p[2], L2 = dx * dx + dz * dz;
      if (L2 < 1e-6) { best = Math.max(best, p[1], q[1]); continue; }
      const t = ((x - p[0]) * dx + (z - p[2]) * dz) / L2;
      if (t >= -0.01 && t <= 1.01) best = Math.max(best, p[1] + (q[1] - p[1]) * t);
    }
    return best;
  }
  // (a wall's top edge, if it slopes like a stair's: the two corners of its highest edge)
  function slopedTop(T) {
    let best = null;
    for (let i = 0; i < 3; i++) { const p = T[i], q = T[(i + 1) % 3], h = p[1] + q[1]; if (!best || h > best[2]) best = [p, q, h]; }
    const [p, q] = best, run = Math.hypot(q[0] - p[0], q[2] - p[2]);
    if (!stairV.has(SK(p)) || !stairV.has(SK(q))) return null; // (a rectangle's diagonal is no stair)
    return run > 0.5 && Math.abs(q[1] - p[1]) / run > 0.25 && Math.abs(q[1] - p[1]) > 0.6 ? [p, q] : null;
  }
  // (a parapet's top face: up, at a railing's height, thin)
  function railTop(a, b, c) {
    if (!railTops.size && !tri.length) return false;
    const h = a[1];
    if (Math.abs(b[1] - h) > 0.05 || Math.abs(c[1] - h) > 0.05) return false;
    return thin(a, b, c) && !onDeckBelow(a, b, c);
  }
  function onDeckBelow(a, b, c) { const m = mid(a, b, c); for (const h of tops.get(TK(m[0], m[2])) || []) if (h < m[1] - 0.6 && h > m[1] - 1.7) return false; return true; }
  // (the parapet tops are found in a second pass, once the parapets are known)
  for (const [k, p] of out) if (k === CODE.pedTop) {
    const keep = { P: [], N: [], I: [] };
    for (let i = 0; i < p.I.length; i += 3) {
      const q = [p.I[i], p.I[i + 1], p.I[i + 2]].map((v) => [p.P[v * 3], p.P[v * 3 + 1], p.P[v * 3 + 2]]);
      const h = q[0][1];
      if (thin(...q) && railTops.has(Math.round(h * 20)) && Math.abs(q[1][1] - h) < 0.05 && Math.abs(q[2][1] - h) < 0.05) continue;
      const s = keep.P.length / 3;
      for (const v of q) { keep.P.push(...v); keep.N.push(0, 1, 0); }
      keep.I.push(s, s + 1, s + 2);
    }
    Object.assign(p, keep);
  }
  railings(rails, emit);
  return [...out.values()].filter((p) => p.I.length);
}

// the towers among a bridge's triangles: walls standing on the ground over 2.5 m tall, grouped by shared corners
// (each group one shaft). Returns { towers: [[v…]…], rest: [v…] }
export function splitTowers(P, tri, ground) {
  const isT = [], key = (v) => `${Math.round(P[v * 3] * 10)},${Math.round(P[v * 3 + 1] * 10)},${Math.round(P[v * 3 + 2] * 10)}`;
  const rest = [], idx = [];
  for (let t = 0; t < tri.length; t += 3) {
    const T = [tri[t], tri[t + 1], tri[t + 2]], q = T.map((v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]), n = normal(...q);
    const lo = Math.min(...q.map((p) => p[1])), hi = Math.max(...q.map((p) => p[1])), m = mid(...q), g = ground(m[0], m[2]);
    if (Math.abs(n[1]) <= 0.3 && hi - lo > 2.5 && g != null && lo - g < 1.0) idx.push(T); else rest.push(...T);
  }
  // union by shared corner
  const par = idx.map((_, i) => i), find = (i) => (par[i] === i ? i : (par[i] = find(par[i])));
  const owner = new Map();
  idx.forEach((T, i) => { for (const v of T) { const k = key(v); if (owner.has(k)) par[find(i)] = find(owner.get(k)); else owner.set(k, i); } });
  const groups = new Map();
  idx.forEach((T, i) => { const r = find(i); let g = groups.get(r); if (!g) groups.set(r, (g = [])); g.push(...T); });
  return { towers: [...groups.values()], rest };
}

// a sloped slab's top as steps: cut into bands RISE high (on absolute levels, so the triangles of one flight
// agree), each band flat at its top, a riser up its lower edge facing down the flight
function stairs(T, n, emit) {
  const lo = Math.min(...T.map((q) => q[1])), hi = Math.max(...T.map((q) => q[1]));
  const k0 = Math.floor(lo / RISE), k1 = Math.ceil(hi / RISE);
  const dn = norm2([n[0], n[2]]); // downhill, in plan
  for (let k = k0; k < k1; k++) {
    const y0 = k * RISE, y1 = (k + 1) * RISE;
    let poly = clip(T, (p) => p[1] - y0);
    poly = clip(poly, (p) => y1 - p[1]);
    if (poly.length < 3) continue;
    emit(CODE.tread, poly.map((p) => [p[0], Math.min(y1, hi), p[2]]), [0, 1, 0]);
    // the riser: along the band's bottom contour (the points at y0)
    if (y0 <= lo + 1e-3) continue;
    const e = poly.filter((p) => Math.abs(p[1] - y0) < 1e-4);
    if (e.length < 2) continue;
    const [p, q] = [e[0], e[e.length - 1]], top = Math.min(y1, hi);
    emit(CODE.riser, [[p[0], y0, p[2]], [q[0], y0, q[2]], [q[0], top, q[2]], [p[0], top, p[2]]], [dn[0], 0, dn[1]]);
    emit(CODE.riser, [[p[0], top, p[2]], [q[0], top, q[2]], [q[0], y0, q[2]], [p[0], y0, p[2]]], [dn[0], 0, dn[1]]);
  }
}

// white steel railings: [top a, top b, deck height]. Deduplicated (a parapet's two faces give two tops ~0.2 m apart):
// posts every 1.5 m, a handrail, a bottom rail and vertical bars every 0.15 m
function railings(list, emit) {
  const seen = new Set();
  for (const [a, b, ya, yb] of list) {
    const L = Math.hypot(b[0] - a[0], b[2] - a[2]);
    if (L < 0.3) continue;
    const mx = (a[0] + b[0]) / 2, mz = (a[2] + b[2]) / 2, key = `${Math.round(mx / 0.6)},${Math.round(mz / 0.6)},${Math.round(Math.atan2(b[2] - a[2], b[0] - a[0]) * 4 / Math.PI) & 3}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const H = 1.1, d = [(b[0] - a[0]) / L, (b[2] - a[2]) / L], nn = [-d[1], d[0]];
    const at = (s, y) => [a[0] + d[0] * s, y, a[2] + d[1] * s], base = (s) => ya + (yb - ya) * (s / L);
    bar(emit, at(0, ya + H - 0.05), at(L, yb + H - 0.05), nn, 0.06, 0.05); // handrail
    bar(emit, at(0, ya + 0.12), at(L, yb + 0.12), nn, 0.04, 0.04);         // bottom rail
    for (let s = 0; s <= L + 1e-3; s += 1.5) post(emit, at(Math.min(s, L), base(Math.min(s, L))), H, d, nn, 0.07);
    for (let s = 0.15; s < L - 0.05; s += 0.15) { // the bars: flat strips, seen face on from either side
      const p = at(s, 0), w = 0.018, deck = base(s);
      for (const sd of [1, -1]) emit(CODE.rail, [[p[0] - d[0] * w, deck + 0.12, p[2] - d[1] * w], [p[0] + d[0] * w, deck + 0.12, p[2] + d[1] * w], [p[0] + d[0] * w, deck + H - 0.08, p[2] + d[1] * w], [p[0] - d[0] * w, deck + H - 0.08, p[2] - d[1] * w]].map((q, i, A) => (sd > 0 ? q : A[3 - i])), [nn[0] * sd, 0, nn[1] * sd]);
    }
  }
}
function bar(emit, a, b, nn, w, h, code = CODE.rail) { // a box from a to b, square to nn
  const c = (p, s, t) => [p[0] + nn[0] * s * w / 2, p[1] + t * h / 2, p[2] + nn[1] * s * w / 2];
  emit(code, [c(a, -1, 1), c(b, -1, 1), c(b, 1, 1), c(a, 1, 1)], [0, 1, 0]);
  emit(code, [c(a, 1, -1), c(b, 1, -1), c(b, -1, -1), c(a, -1, -1)], [0, -1, 0]);
  emit(code, [c(a, 1, 1), c(b, 1, 1), c(b, 1, -1), c(a, 1, -1)], [nn[0], 0, nn[1]]);
  emit(code, [c(a, -1, -1), c(b, -1, -1), c(b, -1, 1), c(a, -1, 1)], [-nn[0], 0, -nn[1]]);
}
function post(emit, p, H, d, nn, w) {
  const q = (s, t, y) => [p[0] + d[0] * s * w / 2 + nn[0] * t * w / 2, y, p[2] + d[1] * s * w / 2 + nn[1] * t * w / 2];
  const sides = [[[1, -1], [1, 1], [d[0], d[1]]], [[1, 1], [-1, 1], [nn[0], nn[1]]], [[-1, 1], [-1, -1], [-d[0], -d[1]]], [[-1, -1], [1, -1], [-nn[0], -nn[1]]]];
  for (const [u, v, n] of sides) emit(CODE.rail, [q(u[0], u[1], p[1]), q(v[0], v[1], p[1]), q(v[0], v[1], p[1] + H), q(u[0], u[1], p[1] + H)], [n[0], 0, n[1]]);
}

const mid = (a, b, c) => [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
const norm2 = (v) => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
function normal(a, b, c) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1;
  return [nx / l, ny / l, nz / l, l / 2];
}
// (a triangle whose shortest altitude is under 0.6 m: a strip, like a parapet's top)
function thin(a, b, c) {
  const A = normal(a, b, c)[3] * 2;
  const L = Math.max(Math.hypot(b[0] - a[0], b[2] - a[2]), Math.hypot(c[0] - b[0], c[2] - b[2]), Math.hypot(a[0] - c[0], a[2] - c[2]));
  return L > 0 && A / L < 0.6;
}
function clip(poly, f) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], fp = f(p), fq = f(q);
    if (fp >= 0) out.push(p);
    if ((fp >= 0) !== (fq >= 0)) { const t = fp / (fp - fq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]); }
  }
  return out;
}
