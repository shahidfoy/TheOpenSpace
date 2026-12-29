// The world's high-speed track for the game: the raw Overpass cache (scripts/fetch-hsr.mjs) → public/rail/fast.json
//   { lines: [[lat, lon, dlat, dlon, …], …] } in 1e-4 degrees (about 10 m), the ways joined end to end and thinned out to
// within 8 m of where they lie, the track beside one already there left out.
//
//   node scripts/build-hsr.mjs
//
// Data © OpenStreetMap contributors, ODbL 1.0.
import fs from 'node:fs';
import path from 'node:path';
const RAW = process.env.HSR_CACHE || 'C:/TAMAMO/game-assets/rail/world', seen = new Set(), ways = [];
for (const f of fs.readdirSync(RAW)) if (f.endsWith('.json')) for (const w of JSON.parse(fs.readFileSync(path.join(RAW, f), 'utf8'))) {
  if (!(w.g?.length > 1)) continue; const k = w.g[0] + '|' + w.g[w.g.length - 1] + '|' + w.g.length; if (seen.has(k)) continue; seen.add(k); ways.push(w.g);
}
// end to end
const at = new Map(), key = (p) => p[0].toFixed(6) + ',' + p[1].toFixed(6), put = (w) => { for (const e of [w[0], w[w.length - 1]]) { const k = key(e), l = at.get(k); if (l) l.push(w); else at.set(k, [w]); } };
ways.forEach(put); const used = new Set(), chains = [];
for (const w of ways) {
  if (used.has(w)) continue; used.add(w); let c = w.slice();
  for (const end of [1, 0]) for (;;) { const e = end ? c[c.length - 1] : c[0], n = (at.get(key(e)) || []).find((q) => !used.has(q)); if (!n) break; used.add(n); const fwd = key(n[0]) === key(e), q = fwd ? n : n.slice().reverse(); c = end ? c.concat(q.slice(1)) : q.slice(1).reverse().concat(c); }
  chains.push(c);
}
chains.sort((a, b) => b.length - a.length);
const M = 111195, thin = (P, tol) => { const keep = new Uint8Array(P.length); keep[0] = keep[P.length - 1] = 1; const st = [[0, P.length - 1]], cl = Math.cos((P[0][0] * Math.PI) / 180); while (st.length) { const [a, b] = st.pop(); let m = 0, mi = -1; const ax = P[a][1] * cl * M, az = P[a][0] * M, ex = P[b][1] * cl * M - ax, ez = P[b][0] * M - az, l2 = ex * ex + ez * ez || 1; for (let i = a + 1; i < b; i++) { const x = P[i][1] * cl * M - ax, z = P[i][0] * M - az, u = Math.max(0, Math.min(1, (x * ex + z * ez) / l2)), d = Math.hypot(x - ex * u, z - ez * u); if (d > m) { m = d; mi = i; } } if (m > tol) { keep[mi] = 1; st.push([a, mi], [mi, b]); } } return P.filter((_, i) => keep[i]); };
// (its second track runs 4 to 5 m beside it: found by the 22 m the game looks within)
const cell = 0.0015, cover = new Map(), out = []; let n = 0;
const near = (la, lo) => { const cl = Math.cos((la * Math.PI) / 180); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const s of cover.get(`${Math.floor(la / cell) + i},${Math.floor(lo / cell) + j}`) || []) if (Math.hypot((s[0] - la) * M, (s[1] - lo) * M * cl) < 40) return true; return false; };
for (const c of chains) {
  const P = thin(c, 8); // walked every 60 m: is it covered already?
  const pts = []; for (let i = 1; i < P.length; i++) { const cl = Math.cos((P[i][0] * Math.PI) / 180), l = Math.hypot((P[i][0] - P[i - 1][0]) * M, (P[i][1] - P[i - 1][1]) * M * cl), k = Math.max(1, Math.ceil(l / 60)); for (let j = 0; j <= k; j++) pts.push([P[i - 1][0] + ((P[i][0] - P[i - 1][0]) * j) / k, P[i - 1][1] + ((P[i][1] - P[i - 1][1]) * j) / k]); }
  const run = Math.max(1, pts.length), got = pts.filter((p) => near(...p)).length; if (got > run * 0.9) continue;
  for (const p of pts) { const k = `${Math.floor(p[0] / cell)},${Math.floor(p[1] / cell)}`, l = cover.get(k); if (l) l.push(p); else cover.set(k, [p]); }
  const L = []; let a = 0, b = 0; P.forEach(([la, lo], i) => { const y = Math.round(la * 1e4), x = Math.round(lo * 1e4); if (!i) L.push(y, x); else if (y !== a || x !== b) L.push(y - a, x - b); a = y; b = x; }); if (L.length > 3) { out.push(L); n += L.length / 2; }
}
fs.writeFileSync('public/rail/fast.json', JSON.stringify({ credit: '© OpenStreetMap contributors, ODbL 1.0', lines: out }));
console.log(ways.length, 'ways,', out.length, 'lines,', n, 'points,', (fs.statSync('public/rail/fast.json').size / 1024) | 0, 'KB');
