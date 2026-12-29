// WHERE THE HIGH-SPEED TRAINS RUN, outside Japan: the world's high-speed track (public/rail/fast.json, made by
// scripts/build-hsr.mjs from OpenStreetMap's highspeed=yes). The map tiles draw it as any other railway, so a piece of
// track is one of these when it lies on one (Japan's: railLines.js).
const CELL = 0.02; // degrees
let grid = null, loading = null;
export function loadFast() {
  return (loading ||= fetch(`${import.meta.env?.BASE_URL || '/'}rail/fast.json`).then((r) => (r.ok ? r.json() : null)).then((j) => setFast(j?.lines || [])).catch(() => { grid = new Map(); }));
}
// lines: [[lat, lon, dlat, dlon, …]] in 1e-4 degrees, each point after the first as its step from the one before
export function setFast(lines) {
  grid = new Map();
  for (const L of lines) {
    let a = L[0] / 1e4, b = L[1] / 1e4;
    for (let i = 2; i + 1 < L.length; i += 2) {
      const c = a + L[i] / 1e4, d = b + L[i + 1] / 1e4, seg = [a, b, c, d];
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(c - a), Math.abs(d - b)) / (CELL * 0.7))), seen = new Set();
      for (let k = 0; k <= n; k++) { const q = Math.floor((a + ((c - a) * k) / n) / CELL) + ',' + Math.floor((b + ((d - b) * k) / n) / CELL); if (seen.has(q)) continue; seen.add(q); const l = grid.get(q); if (l) l.push(seg); else grid.set(q, [seg]); }
      a = c; b = d;
    }
  }
}
export const fastReady = () => !!grid;
// is (lat, lon) on one, within r m of its middle?
export function onFastLine(lat, lon, r = 26) {
  if (!grid?.size) return false;
  const cl = Math.cos((lat * Math.PI) / 180) * 111195, ci = Math.floor(lat / CELL), cj = Math.floor(lon / CELL);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const s of grid.get(`${ci + i},${cj + j}`) || []) {
    const ax = (s[1] - lon) * cl, az = (s[0] - lat) * 111195, ex = (s[3] - s[1]) * cl, ez = (s[2] - s[0]) * 111195, u = Math.max(0, Math.min(1, -(ax * ex + az * ez) / (ex * ex + ez * ez || 1)));
    if (Math.hypot(ax + ex * u, az + ez * u) < r) return true;
  }
  return false;
}
