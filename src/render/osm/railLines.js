// Which real line a piece of track belongs to, in Japan: public/rail/jp-lines.json (scripts/build-jp-rail.mjs, from
// OpenStreetMap's route relations): each line's name, official colour, operator and train formation, and each
// station with the lines that stop there. A track takes the line most of the stations along it share.
// Outside Japan (or before the file arrives) there's no answer and trains wear a plain livery.

let data = null, grid = null, loading = null;
const CELL = 0.01; // degrees per grid cell (~1 km)

export function loadLines() {
  if (loading) return loading;
  loading = fetch(`${import.meta.env.BASE_URL}rail/jp-lines.json`).then((r) => (r.ok ? r.json() : null)).then((j) => {
    if (!j) return;
    data = j;
    grid = new Map();
    for (const s of j.st) {
      const k = `${Math.floor(s[0] / 1e5 / CELL)},${Math.floor(s[1] / 1e5 / CELL)}`;
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(s);
    }
  }).catch(() => {});
  return loading;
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

const KIND_OK = { subway: ['subway'], rail: ['train', 'shinkansen', 'light_rail'], narrow_gauge: ['train'], light_rail: ['light_rail', 'train', 'tram'], monorail: ['monorail'], tram: ['tram', 'light_rail'] };
function pick(points, sub) {
  if (!data) return null;
  const ok = KIND_OK[sub] || KIND_OK.rail, votes = new Map();
  for (const [lat, lon] of points) for (const s of stationsNear(lat, lon, 220)) for (const li of s[2]) {
    const L = data.lines[li];
    if (!ok.includes(L.k)) continue;
    votes.set(li, (votes.get(li) || 0) + 1 / (1 + s[4] / 60));
  }
  let best = null, bv = 0;
  for (const [li, v] of votes) if (v > bv) { bv = v; best = li; }
  if (best == null) return null;
  const L = data.lines[best];
  return { name: L.n, en: L.e, colour: L.c, ref: L.r, operator: L.o, kind: L.k, cars: L.cars, carLen: L.len, body: L.body || null };
}

// tile (t) local point → lat/lon
const N = 2 ** 14;
export function tileLatLon(t, x, z) {
  const S = t.S, lon = ((t.x + x / S) / N) * 360 - 180, y = t.y + z / S;
  return [Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / N))) * (180 / Math.PI), lon];
}

// the line at a station point of a tile
export function lineAt(rw, t, x, z, underground) {
  return pick([tileLatLon(t, x, z)], underground ? 'subway' : 'rail');
}
// the line a track (tile t, dense points P) belongs to: stations along it vote
export function lineOfTrack(t, P, sub) {
  const pts = [];
  for (let i = 0; i < P.length; i += 12) pts.push(tileLatLon(t, P[i].x, P[i].z));
  pts.push(tileLatLon(t, P[P.length - 1].x, P[P.length - 1].z));
  return pick(pts, sub);
}
export function linesReady() { return !!data; }
