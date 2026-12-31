// THE NAVIGATION MAP'S SUMS: places on a globe, the day and night of it, and how far things are. Plain numbers, no page, no three.js.
const D = Math.PI / 180;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
// lat, lon (deg) → a point on a globe of radius r, as three.js wraps a picture round a sphere; and back
export function onGlobe(lat, lon, r = 1) { const a = (90 - lat) * D, b = (lon + 180) * D; return [-Math.cos(b) * Math.sin(a) * r, Math.cos(a) * r, Math.sin(b) * Math.sin(a) * r]; }
export function offGlobe(x, y, z) { const r = Math.hypot(x, y, z) || 1; let lon = Math.atan2(z, -x) / D - 180; if (lon < -180) lon += 360; return { lat: Math.asin(clamp(y / r, -1, 1)) / D, lon }; }
// km between two places along the ground
export function groundKm(a, b) { const h = Math.sin((b.lat - a.lat) * D / 2) ** 2 + Math.cos(a.lat * D) * Math.cos(b.lat * D) * Math.sin((b.lon - a.lon) * D / 2) ** 2; return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h))); }
// where on Earth the Sun stands overhead at time t (ms): good to a degree
export function subSun(t) { const d = new Date(t), n = (t - Date.UTC(d.getUTCFullYear(), 0, 1)) / 864e5, h = (t % 864e5) / 36e5, b = 2 * Math.PI * (n - 81) / 364, eot = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b); return { lat: 23.44 * Math.sin(b), lon: wrapLon((12 - h - eot / 60) * 15) }; }
export const wrapLon = (l) => ((l + 540) % 360 + 360) % 360 - 180;
// how high the Sun stands there (deg), and what one would call it
export function sunHeight(p, t) { const s = subSun(t); return Math.asin(Math.sin(p.lat * D) * Math.sin(s.lat * D) + Math.cos(p.lat * D) * Math.cos(s.lat * D) * Math.cos((p.lon - s.lon) * D)) / D; }
export function dayAt(p, t) { const h = sunHeight(p, t), am = wrapLon(p.lon - subSun(t).lon) < 0; return h > 8 ? 'Day' : h > -1 ? (am ? 'Sunrise' : 'Sunset') : h > -12 ? (am ? 'Dawn' : 'Dusk') : 'Night'; }
// the time by the Sun there, hh:mm
export function sunTime(p, t) { const m = Math.round((((wrapLon(p.lon - subSun(t).lon) / 15 + 12) % 24 + 24) % 24) * 60) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; }
// an arc from a to b (arrays), lifted `up` in the middle away from the origin (or along y): n + 1 points
export function arc(a, b, up, n = 48, flat = false) {
  const L = [], ra = Math.hypot(...a), rb = Math.hypot(...b);
  for (let i = 0; i <= n; i++) {
    const k = i / n, h = Math.sin(k * Math.PI) * up, p = a.map((v, j) => v + (b[j] - v) * k);
    if (flat) p[1] += h; else { const r = Math.hypot(...p) || 1e-6, w = (ra + (rb - ra) * k + h) / r; for (let j = 0; j < 3; j++) p[j] *= w; }
    L.push(p);
  } return L;
}
// names on the map without a crowd: the first wins, the next that would lie on it is left out. L: [{ x, y, w }], best first
export function declutter(L, gapY = 22) { const out = []; for (const a of L) if (!out.some((b) => Math.abs(a.y - b.y) < gapY && Math.abs(a.x - b.x) < (a.w + b.w) / 2 + 8)) out.push(a); return out; }
export const lightTime = (km) => { const s = km / 299792.458; return s < 90 ? `${s < 10 ? s.toFixed(1) : Math.round(s)} s` : s < 5400 ? `${Math.round(s / 60)} min` : `${(s / 3600).toFixed(1)} h`; };
export const farText = (km) => (km < 1e6 ? `${Math.round(km).toLocaleString('en-US')} km` : km < 1e9 ? `${(km / 1e6).toFixed(km < 1e7 ? 1 : 0)} million km` : `${(km / 1e9).toFixed(2)} billion km`);
