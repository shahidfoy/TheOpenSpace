import { isGinza } from '../../data/shibuyaRail.js';
// Which real line a piece of track belongs to, in Japan: public/rail/jp-lines.json (scripts/build-jp-rail.mjs, from
// OpenStreetMap's route relations): each line's name, official colour, operator and train formation, and each
// station with the lines that stop there. A track takes the line most of the stations along it share.
// Where lines run side by side, its stations can't tell: there the real tracks say whose it is (public/rail/jp-tracks.json).
// Outside Japan (or before the file arrives) there's no answer and trains wear a plain livery.

let data = null, grid = null, shinGrid = null, loading = null, canon = null, trackGrid = null;
const CELL = 0.01; // degrees per grid cell (~1 km)

export function loadLines() {
  if (loading) return loading;
  const get = (f) => fetch(`${import.meta.env.BASE_URL}rail/${f}.json`).then((r) => (r.ok ? r.json() : null));
  loading = Promise.all([get('jp-lines'), get('jp-tracks').catch(() => null)]).then(([j, T]) => useLines(j, T)).catch(() => {});
  return loading;
}
export function useLines(j, T) { // (the two files, read)
    if (!j) return;
    data = j;
    trackGrid = new Map();
    for (const [own, ...d] of T?.t || []) for (let i = 2, la = d[0], lo = d[1]; i + 1 < d.length; i += 2) {
      const a = la, b = lo; la += d[i]; lo += d[i + 1]; const n = Math.ceil(Math.max(Math.abs(la - a), Math.abs(lo - b)) / TC) + 1, q = [a, b, la, lo, own], had = new Set();
      for (let k = 0; k <= n; k++) { const c = `${Math.floor((a + ((la - a) * k) / n) / TC)},${Math.floor((b + ((lo - b) * k) / n) / TC)}`; if (had.has(c)) continue; had.add(c); const l = trackGrid.get(c); if (l) l.push(q); else trackGrid.set(c, [q]); }
    }
    // (a line mapped as two routes, one each way, as the Hanzōmon Line is: one line, its votes not split in two)
    const first = new Map();
    canon = j.lines.map((L, i) => { const k = `${L.e || L.n}|${L.k}`; if (!first.has(k)) first.set(k, i); return first.get(k); });
    grid = new Map();
    // the Shinkansen's track: its segments by grid cell
    shinGrid = new Map();
    for (const L of j.shin || []) for (let i = 0; i + 3 < L.length; i += 2) {
      const seg = [L[i] / 1e5, L[i + 1] / 1e5, L[i + 2] / 1e5, L[i + 3] / 1e5];
      for (const [a, b] of [[seg[0], seg[1]], [seg[2], seg[3]]]) {
        const k = `${Math.floor(a / CELL)},${Math.floor(b / CELL)}`;
        if (!shinGrid.has(k)) shinGrid.set(k, []);
        shinGrid.get(k).push(seg);
      }
    }
    for (const s of j.st) {
      const k = `${Math.floor(s[0] / 1e5 / CELL)},${Math.floor(s[1] / 1e5 / CELL)}`;
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(s);
    }
}

// the lines of the real track that lies where these points of a track do: line → how many of the points are on its track; null: none
// of them known. (TOL: two tracks side by side are 3.6 m and more apart, so the nearest is the one)
const TC = 100, TOL = 3.2; // 1e-5 degrees to a cell; m
export function onTracks(points) {
  if (!trackGrid?.size) return null;
  const sum = new Map(); let known = 0;
  for (const [lat, lon] of points) {
    const la = lat * 1e5, lo = lon * 1e5, cl = Math.cos((lat * Math.PI) / 180), ci = Math.floor(la / TC), cj = Math.floor(lo / TC); let bd = TOL / 1.11195, own = null;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const s of trackGrid.get(`${ci + a},${cj + b}`) || []) {
      const ex = (s[3] - s[1]) * cl, ez = s[2] - s[0], x = (lo - s[1]) * cl, z = la - s[0], u = Math.max(0, Math.min(1, (x * ex + z * ez) / (ex * ex + ez * ez || 1))), d = Math.hypot(x - ex * u, z - ez * u);
      if (d < bd) { bd = d; own = s[4]; }
    }
    if (own) { known++; for (const l of own) sum.set(l, (sum.get(l) || 0) + 1); }
  }
  return known >= Math.max(1, points.length * 0.5) ? sum : null;
}

// stations within r metres of (lat, lon): [[lat, lon, lines, name, d], …]
function stationsNear(lat, lon, r) {
  if (!grid) return [];
  const out = [], cl = Math.cos((lat * Math.PI) / 180), n = Math.ceil(r / 1000) + 1;
  const ci = Math.floor(lat / CELL), cj = Math.floor(lon / CELL);
  for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) for (const s of grid.get(`${ci + a},${cj + b}`) || []) {
    const d = Math.hypot((s[0] / 1e5 - lat) * 111195, (s[1] / 1e5 - lon) * 111195 * cl);
    if (d < r) out.push([...s, d]);
  }
  return out;
}

// is (lat, lon) on the Shinkansen's track (within 18 m of it)?
export function onShinkansen(lat, lon) {
  if (!shinGrid?.size) return null; // (not known: no track data)
  const cl = Math.cos((lat * Math.PI) / 180), ci = Math.floor(lat / CELL), cj = Math.floor(lon / CELL);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const s of shinGrid.get(`${ci + a},${cj + b}`) || []) {
    const ax = s[1] * cl * 111195, az = s[0] * 111195, ex = (s[3] - s[1]) * cl * 111195, ez = (s[2] - s[0]) * 111195;
    const px = lon * cl * 111195, pz = lat * 111195, L2 = ex * ex + ez * ez || 1;
    const u = Math.max(0, Math.min(1, ((px - ax) * ex + (pz - az) * ez) / L2));
    if (Math.hypot(ax + ex * u - px, az + ez * u - pz) < 18) return true;
  }
  return false;
}
const KIND_OK = { subway: ['subway'], rail: ['train', 'shinkansen', 'light_rail'], narrow_gauge: ['train'], light_rail: ['light_rail', 'train', 'tram'], monorail: ['monorail'], tram: ['tram', 'light_rail'] };
// each line's votes from the stations along points (a nearer station counts for more), and the kinds of line that
// can run there
function votesFor(points, sub) {
  if (!data) return null;
  let ok = KIND_OK[sub] || KIND_OK.rail;
  // the Shinkansen only on its own track, and nothing else there
  if (sub === 'rail' || sub === 'narrow_gauge') {
    const on = points.map(([la, lo]) => onShinkansen(la, lo));
    if (on[0] !== null) ok = on.filter(Boolean).length >= Math.max(1, points.length * 0.6) ? ['shinkansen'] : ok.filter((k) => k !== 'shinkansen');
  }
  const votes = new Map();
  for (const [lat, lon] of points) for (const s of stationsNear(lat, lon, 220)) for (const li of new Set(s[2].map((l) => canon[l]))) {
    const L = data.lines[li];
    if (!ok.includes(L.k)) continue;
    votes.set(li, (votes.get(li) || 0) + 1 / (1 + s[4] / 60));
  }
  // (whose track it is, where that is known, before all else; its stations only choose among the lines that share it)
  const T = onTracks(points), real = T && [...T].filter(([l]) => ok.includes(data.lines[l].k));
  if (real?.length) {
    // (several run on it: the one with a colour of its own that stops the most round here, the everyday train, before an express)
    const top = Math.max(...real.map(([, n]) => n)), [la, lo] = points[(points.length / 2) | 0], stops = new Map();
    if (real.length > 1) for (const s of stationsNear(la, lo, 4000)) for (const l of new Set(s[2].map((v) => canon[v]))) stops.set(l, (stops.get(l) || 0) + 1);
    return { votes: new Map(real.filter(([, n]) => n > top * 0.6).map(([l]) => [l, 1000 + (data.lines[l].c ? 500 : 0) + (stops.get(l) || 0) + Math.min(0.9, (votes.get(l) || 0) / 100)])), ok, real: true };
  }
  return { votes, ok };
}
function pick(points, sub) {
  const V = votesFor(points, sub);
  if (!V) return null;
  const { votes, ok } = V;
  let best = null, bv = 0;
  for (const [li, v] of votes) if (v > bv) { bv = v; best = li; }
  // out on the Shinkansen's own track, far from a station: the service of the nearest station it serves
  if (best == null && ok.length === 1 && ok[0] === 'shinkansen') {
    let bd = Infinity;
    const [la, lo] = points[(points.length / 2) | 0];
    for (const s of stationsNear(la, lo, 20000)) for (const li of s[2]) if (data.lines[li].k === 'shinkansen' && s[4] < bd) { bd = s[4]; best = li; }
  }
  return infoOf(best);
}
function infoOf(best) {
  if (best == null) return null;
  const L = data.lines[best];
  return { name: L.n, en: L.e, colour: L.c, ref: L.r, operator: L.o, kind: L.k, cars: L.cars, carLen: L.len, body: L.body || null, band: L.band || null };
}

// the end of line `info` that trains going (dx east, dz south) from (lat, lon) are for: its stations' two ends, or null (a
// loop, or nothing to tell them apart by)
const ENDS = new Map();
export function endOf(info, lat, lon, dx, dz) {
  if (!data) return null; const li = data.lines.findIndex((L) => L.e === info.en && L.c === info.colour); if (li < 0) return null;
  let E = ENDS.get(li);
  if (E === undefined) {
    const S = data.st.filter((s) => s[2].some((l) => canon[l] === canon[li])), far = (a, b) => Math.hypot(a[0] - b[0], (a[1] - b[1]) * 0.81) / 1e5, top = (p) => S.reduce((m, s) => (far(s, p) > far(m, p) ? s : m), S[0]);
    if (S.length > 3) { const a = top(S[0]), b = top(a), l = far(a, b); E = l > 0.02 && !/Yamanote|Oedo|Loop|Osaka Loop/i.test(info.en || '') ? [a, b] : null; } else E = null; ENDS.set(li, E);
  }
  if (!E) return null; const on = (s) => { const x = (s[1] / 1e5 - lon) * 0.81, z = lat - s[0] / 1e5, l = Math.hypot(x, z); return l < 0.004 ? -2 : (x * dx + z * dz) / l; }, [p, q] = E.map(on); if (Math.abs(p - q) < 0.25) return null;
  const s = p > q ? E[0] : E[1]; return s[3] || null;
}

// tile (t) local point → lat/lon
const N = 2 ** 14;
// does the Shinkansen call here (a station on one of its lines, within r m)
export const shinkansenAt = (lat, lon, r = 450) => !!data && stationsNear(lat, lon, r).some((s) => s[2].some((li) => data.lines[li].k === 'shinkansen'));
export function tileLatLon(t, x, z) {
  const S = t.S, lon = ((t.x + x / S) / N) * 360 - 180, y = t.y + z / S;
  return [Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / N))) * (180 / Math.PI), lon];
}

// the line at a station point of a tile
export function lineAt(rw, t, x, z, underground) {
  return pick([tileLatLon(t, x, z)], underground ? 'subway' : 'rail');
}
// the line a track (tile t, dense points P) belongs to: stations along it vote
function trackPoints(t, P) {
  const pts = [];
  for (let i = 0; i < P.length; i += 12) pts.push(tileLatLon(t, P[i].x, P[i].z));
  pts.push(tileLatLon(t, P[P.length - 1].x, P[P.length - 1].z));
  return pts;
}
const ginza = (P, sub) => (sub === 'subway' && data && isGinza(P) ? infoOf(data.lines.findIndex((L) => L.r === 'G' && /Ginza/.test(L.e))) : null);
export function lineOfTrack(t, P, sub) {
  const G = ginza(trackPoints(t, P), sub); if (G) return G;
  return pick(trackPoints(t, P), sub);
}
// the line its stations make plain (the one they vote for, well ahead of any other: [line, votes]), or null
function sure(V) {
  let a = null, va = 0, vb = 0;
  for (const [li, v] of V.votes) if (v > va) { vb = va; va = v; a = li; } else if (v > vb) vb = v;
  return a != null && va >= vb * 1.4 ? [a, va] : null;
}
// the line of a track, from its own stations and the track it runs on to. At an interchange, where lines' platforms
// lie side by side or one above another, the stations near it can't tell a short piece's line (Omote-sando's Ginza
// Line platform came out Chiyoda Line, and the Fukutoshin Line's track under Meiji-dori out of Shibuya, Ginza Line:
// the Ginza's Shibuya station stands right over it). A line's track runs on to its own next stations, where the lines
// part: so the pieces it runs on to, either way (chain(dir) → [[t, P, sub], …] in order), vote too, each that's
// plainly one line's, for that line, less the further on it is. (A piece well clear of the interchange keeps its own
// stations' line: they outvote what it runs on to.)
export function lineOfTrackAlong(t, P, sub, chain) {
  const G = ginza(trackPoints(t, P), sub); if (G) return G;
  const V = votesFor(trackPoints(t, P), sub);
  if (!V || V.real || (V.ok.length === 1 && V.ok[0] === 'shinkansen')) return lineOfTrack(t, P, sub);
  const sum = new Map(V.votes);
  for (const dir of [1, -1]) chain(dir).forEach(([nt, NP, nsub], i) => {
    const N = votesFor(trackPoints(nt, NP), nsub), S = N && sure(N);
    if (S && V.ok.includes(data.lines[S[0]].k)) sum.set(S[0], (sum.get(S[0]) || 0) + S[1] * 0.8 ** (i + 1));
  });
  let best = null, bv = 0;
  for (const [li, v] of sum) if (v > bv) { bv = v; best = li; }
  return infoOf(best) || lineOfTrack(t, P, sub);
}
export function linesReady() { return !!data; }
