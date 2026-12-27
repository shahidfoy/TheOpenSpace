// A RAISED HIGHWAY RUNS EVENLY. Its deck was worked out point by point from the ground under it: every hump of the height
// data came through, five per cent up and five per cent down every eighty metres, and across the road it leaned with the
// hillside. A real viaduct is one long line that hardly knows what is under it. Here the heights of a tile's highways are
// eased along the roads, all at once (they join, fork and run side by side), and each cross-section laid flat.
// What has to stay stays: where a road lands on the street, lies on a survey's deck or a landmark's bridge. And it keeps
// its room over what passes under it.

// A network of heights, eased. A generator (it is worked out some milliseconds a frame) → Float64Array, the new heights
//   y: height per node; fix: 1 where it stays; low, high: the least and the most it may have
//   grade: the steepest it may come up to a place it can't go lower at (0: as it falls out)
//   mass: how much road each node stands for, m; edges: [a, b, length, reach]: reach, how far along it a hump is evened out, m
//   level: [a, b, c, u, k]: node a at the height of the road b → c at u, k of the way each time
//   over: [a, b, u, c, d, v, room]: the road a → b at u stays `room` over the road c → d at v
export function* evenOut({ y, fix, low, high = null, mass, edges, level = [], over = [], rounds = 90, grade = 0 }) {
  const n = y.length, by = Array.from({ length: n }, () => []);
  let A = Float64Array.from(y);
  for (const [a, b, l, reach] of edges) { if (a === b) continue; const w = (reach * reach) / Math.max(1, l); by[a].push(b, w); by[b].push(a, w); }
  const put = (v, h) => { if (!fix[v]) A[v] = Math.max(low[v], high ? Math.min(high[v], h) : h); };
  // (twice over: once lets a third of a hump through, or takes the hills along with it)
  for (let pass = 0; pass < 2; pass++) {
    const to = A.slice();
    for (let it = 0; it < rounds; it++) {
      if ((it & 7) === 7) yield;
      for (let q = 0; q < n; q++) {
        const v = it & 1 ? n - 1 - q : q, e = by[v];
        if (fix[v] || !e.length) continue;
        let t = to[v] * mass[v], w = mass[v];
        for (let i = 0; i < e.length; i += 2) { t += A[e[i]] * e[i + 1]; w += e[i + 1]; }
        put(v, A[v] + (t / w - A[v]) * (it < rounds - 10 ? 1.5 : 1));
      }
      for (const [a, b, c, u, k] of level) {
        const d = A[b] * (1 - u) + A[c] * u - A[a], s = (k * d) / (fix[a] ? 1 : 2), r = (k * d) / (fix[b] && fix[c] ? 1 : 2) / ((1 - u) ** 2 + u * u);
        put(a, A[a] + (fix[b] && fix[c] ? k * d : s)); put(b, A[b] - r * (1 - u)); put(c, A[c] - r * u);
      }
      for (const [a, b, u, c, d, v, room] of over) {
        const e = room - (A[a] * (1 - u) + A[b] * u) + A[c] * (1 - v) + A[d] * v;
        if (e <= 0.005) continue;
        const f = e / ((1 - u) ** 2 + u * u); put(a, A[a] + f * (1 - u)); put(b, A[b] + f * u); // (the upper one makes way)
      }
    }
  }
  if (!grade) return A;
  // where a road had to make way it did so in a step, a metre or two long: what is beside it comes up with it, no steeper
  // than `grade`, then the corners are taken off (once more after what lies over that has made way in turn)
  // (top: as high as a road may be that has yet to come down to where it stays, at a ramp's own slope: it starts down in time)
  const top = Float64Array.from(A, (h, v) => (fix[v] ? h : 1e9));
  for (let it = 0, on = true; on && it < 60; it++) {
    on = false;
    for (let q = 0; q < edges.length; q++) {
      const [a, b, l, , f = 1] = edges[it & 1 ? edges.length - 1 - q : q], d = grade * 1.2 * f * l;
      if (top[a] > top[b] + d + 1e-3) { top[a] = top[b] + d; on = true; } else if (top[b] > top[a] + d + 1e-3) { top[b] = top[a] + d; on = true; }
    }
    if ((it & 7) === 7) yield;
  }
  if (high) for (let v = 0; v < n; v++) top[v] = Math.min(top[v], high[v]);
  for (let v = 0; v < n; v++) if (!fix[v]) A[v] = Math.max(low[v], Math.min(A[v], top[v]));
  for (let round = 0; round < 3; round++) {
    for (let it = 0, on = true; on && it < 40; it++) {
      on = false;
      for (let q = 0; q < edges.length; q++) {
        const [a, b, l, , f = 1] = edges[it & 1 ? edges.length - 1 - q : q], d = grade * f * l;
        if (!fix[a] && A[a] < Math.min(top[a], A[b] - d) - 1e-3) { A[a] = Math.min(top[a], A[b] - d); on = true; }
        else if (!fix[b] && A[b] < Math.min(top[b], A[a] - d) - 1e-3) { A[b] = Math.min(top[b], A[a] - d); on = true; }
      }
      if ((it & 7) === 7) yield;
    }
    if (round < 2) for (const [a, b, u, c, d, v, room] of over) {
      const e = room - (A[a] * (1 - u) + A[b] * u) + A[c] * (1 - v) + A[d] * v;
      if (e > 0.02) { put(a, A[a] + e); put(b, A[b] + e); }
    }
    yield;
  }
  for (let it = 0; it < 24; it++) for (let q = 0; q < n; q++) {
    const v = it & 1 ? n - 1 - q : q, e = by[v];
    if (fix[v] || !e.length) continue;
    let t = A[v] * mass[v] * 6, w = mass[v] * 6;
    for (let i = 0; i < e.length; i += 2) { t += A[e[i]] * e[i + 1] * 0.03; w += e[i + 1] * 0.03; }
    A[v] = Math.max(low[v] - 0.15, t / w);
  }
  return A;
}

const FAST = /^(motorway|trunk)/;
const REACH = 46, SLIP = 24, LEAN = 0.04; // m, m; how far a road on the ground may lean

// the highways of a tile (L: osmWorker.js's lines, with riseY and vr) brought to that. ground(x, z): in the tile's metres;
// stays(L, i): is its point i held where it is?; lift: how far a road lies over its line's height
export function* evenDecks(rd, pos, ground, stays, lift) {
  const X = rd.lines.filter((L) => L.vr && FAST.test(L.cls) && !L.dead && L.pts.length > 3);
  if (!X.some((L) => L.riseY)) return;
  const y = [], fix = [], low = [], mass = [], edges = [], at = new Map(), of = new Map();
  let work = 0;
  for (const L of X) {
    if ((++work & 15) === 0) yield;
    if (!L.riseY) continue;
    const P = L.pts, m = P.length / 2, ids = new Int32Array(m), s = new Float32Array(m), link = L.link || /_link$/.test(L.cls);
    for (let i = 0; i < m; i++) {
      if (i) s[i] = s[i - 1] + Math.hypot(P[i * 2] - P[i * 2 - 2], P[i * 2 + 1] - P[i * 2 - 1]);
      const g = ground(P[i * 2], P[i * 2 + 1]), r = L.riseY[i], h = g + r, k = Math.round(P[i * 2] * 2) + ',' + Math.round(P[i * 2 + 1] * 2), l = at.get(k) || [];
      let v = l.find((q) => Math.abs(y[q] - h) < 0.5);
      if (v == null) { v = y.length; y.push(h); fix.push(0); low.push(-1e6); mass.push(0); l.push(v); at.set(k, l); }
      // (its edges' own ground too: laid flat, the uphill side would go under)
      const e = L.vr[i], c = e < 0 ? g : Math.max(g, ground(pos[e * 3], pos[e * 3 + 2]), ground(pos[e * 3 + 3], pos[e * 3 + 5]));
      // (a high one keeps a street's room under it, a low one may come down to the ground, and no step between the two: held at
      // 4.5 m and let go at 3.9 it made one. What does pass under it has its own say: crossings, pairs)
      low[v] = Math.max(low[v], Math.min(h, Math.max(c + 0.05, g + Math.min(5.4, (r - 3) * 1.8))));
      if (r < 0.3 || stays(L, i)) fix[v] = 1;
      ids[i] = v;
    }
    for (const i of [0, m - 1]) { const x = P[i * 2], z = P[i * 2 + 1]; if (x < 0 || z < 0 || x > rd.S || z > rd.S) fix[ids[i]] = 1; } // (it goes on in the next tile)
    for (let i = 1; i < m; i++) { const l = s[i] - s[i - 1]; mass[ids[i]] += l / 2; mass[ids[i - 1]] += l / 2; edges.push([ids[i - 1], ids[i], l, link ? SLIP : REACH, link ? 1.6 : 1]); }
    of.set(L, { ids, s });
  }
  for (let v = 0; v < mass.length; v++) mass[v] = Math.max(mass[v], 0.5);
  const spot = (L, d) => { const o = of.get(L); if (!o) return null; let a = 0, b = o.s.length - 1; while (b - a > 1) { const q = (a + b) >> 1; if (o.s[q] <= d) a = q; else b = q; } return [o.ids[a], o.ids[b], Math.max(0, Math.min(1, (d - o.s[a]) / Math.max(1e-3, o.s[b] - o.s[a])))]; };
  const h = ([a, b, u]) => y[a] * (1 - u) + y[b] * u, level = [], over = [], J = rd.seams || [], Q = rd.pairs || [], C = rd.crossings || [];
  for (let j = 0; j + 5 < J.length; j += 6) { // (drawn as one surface)
    const a = of.get(rd.lines[J[j]])?.ids[J[j + 1]], b = spot(rd.lines[J[j + 3]], J[j + 4]);
    if (a != null && b && a !== b[0] && a !== b[1] && Math.abs(y[a] - h(b)) < 1.2) level.push([a, ...b, 0.9]);
  }
  for (let j = 0; j + 4 < Q.length; j += 5) {
    const a = spot(rd.lines[Q[j]], Q[j + 1]), b = spot(rd.lines[Q[j + 2]], Q[j + 3]);
    if (!a || !b) continue;
    const room = h(a) - h(b);
    if (Q[j + 4]) { if (room > 1) over.push([...a, ...b, Math.min(room, 5.7)]); }
    else if (Math.abs(room) < 0.8) level.push([a[2] < 0.5 ? a[0] : a[1], ...b, 0.3]); // (the two halves of one road, side by side)
  }
  for (let j = 0; j + 2 < C.length; j += 3) { // (over a street, or a ramp that isn't a highway's)
    const L = rd.lines[C[j]], a = spot(L, C[j + 1]);
    if (!a) continue;
    for (const v of a.slice(0, 2)) if (!fix[v]) { const o = of.get(L), i = o.ids.indexOf(v), g = y[v] - L.riseY[i]; low[v] = Math.max(low[v], Math.min(y[v], g + C[j + 2] + 5.6)); }
  }
  yield;
  const A = yield* evenOut({ y, fix, low, mass, edges, level, over, grade: 0.045 });
  // the road goes there, and lies flat. dh, dl: how far its two edges move
  for (const L of X) {
    if ((++work & 7) === 0) yield;
    const o = of.get(L), P = L.pts, m = P.length / 2, dh = new Float32Array(m), dl = new Float32Array(m);
    let any = false;
    for (let i = 0; i < m; i++) {
      const v = L.vr[i], d = o ? A[o.ids[i]] - y[o.ids[i]] : 0;
      if (v < 0) { dh[i] = dl[i] = d; } else if (stays(L, i)) { /* (as it is) */ } else {
        const hi = pos[v * 3 + 1], lo = pos[v * 3 + 4], w = Math.hypot(pos[v * 3] - pos[v * 3 + 3], pos[v * 3 + 2] - pos[v * 3 + 5]);
        if (o && !(fix[o.ids[i]] && L.riseY[i] < 0.3)) { const to = A[o.ids[i]] + lift; dh[i] = to - hi; dl[i] = to - lo; }
        else { const t = Math.max(hi, lo) - LEAN * w; dh[i] = Math.max(0, Math.min(1.2, t - hi)); dl[i] = Math.max(0, Math.min(1.2, t - lo)); } // (on the ground: its low side comes up, on a bank)
      }
      if (Math.abs(dh[i]) > 0.004 || Math.abs(dl[i]) > 0.004) any = true;
    }
    if (!any) continue;
    moveEdges(rd, pos, L, dh, dl);
    // (and its line with it, on the ground too: the traffic goes by that)
    if (!L.riseY && dh.some((v, i) => v + dl[i] > 0.05)) L.riseY = new Float32Array(m);
    if (L.riseY) for (let i = 0; i < m; i++) L.riseY[i] += o && !(fix[o.ids[i]] && L.riseY[i] < 0.3) ? A[o.ids[i]] - y[o.ids[i]] : (dh[i] + dl[i]) / 2;
    L.eased = { pos, d: new Float32Array(m * 2) }; // (where its edges are now is where it has them: meetSeams)
  }
}

// a road's surface, and all that goes with it (its walls and the slab under it, not what stands on the ground), moved by dh
// at the one edge and dl at the other, point by point along its line
export function moveEdges(rd, pos, L, dh, dl) {
  const P = L.pts, m = dh.length;
  let j = 0;
  for (let v = L.v0; v < L.v1; v++) {
    if (!(rd.rise?.[v] > 0.02) && !(rd.drop && rd.drop[v] < 0.4)) continue;
    const x = pos[v * 3], z = pos[v * 3 + 2]; let bd = 1e9, k = 0, u = 0;
    const look = (i) => {
      const ax = P[i * 2], az = P[i * 2 + 1], ex = P[i * 2 + 2] - ax, ez = P[i * 2 + 3] - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))), q = (ax + ex * t - x) ** 2 + (az + ez * t - z) ** 2;
      if (q < bd) { bd = q; k = i; u = t; }
    };
    for (let i = Math.max(0, j - 3); i <= Math.min(m - 2, j + 3); i++) look(i);
    if (bd > (L.hw + 1) ** 2) for (let i = 0; i + 1 < m; i++) look(i);
    j = k;
    const s = u < 0.5 ? k : k + 1, e = L.vr[s];
    let w = 0.5; // (how far across, from the edge the first of its two points is on)
    if (e >= 0) { const hx = pos[e * 3], hz = pos[e * 3 + 2], ex = pos[e * 3 + 3] - hx, ez = pos[e * 3 + 5] - hz; w = Math.max(0, Math.min(1, ((x - hx) * ex + (z - hz) * ez) / (ex * ex + ez * ez || 1))); }
    pos[v * 3 + 1] += (dh[k] * (1 - u) + dh[k + 1] * u) * (1 - w) + (dl[k] * (1 - u) + dl[k + 1] * u) * w;
  }
}
