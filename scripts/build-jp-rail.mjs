// Japan's railway lines for the game: the raw Overpass cache (scripts/fetch-jp-rail.mjs) → public/rail/jp-lines.json
//   { lines: [{ n, e, c, r, o, k, cars, len, body }], st: [[lat×1e5, lon×1e5, [line, …], name], …] }
// One entry per line (a route's two directions and its through-services folded together by operator and line code),
// with its official colour where OpenStreetMap has it, and each station with the lines that stop there.
// The train lengths (cars, car length) are the lines' real formations, for the lines listed below; others get a
// typical one for their kind.
//
//   node scripts/build-jp-rail.mjs
//
// Data © OpenStreetMap contributors, ODbL 1.0.
import fs from 'node:fs';
import path from 'node:path';

const RAW = process.env.RAIL_CACHE || 'C:/TAMAMO/game-assets/rail/jp/raw';
const OUT = 'public/rail/jp-lines.json';

// real formations: [match on operator + line code or name, cars, car length (m), body colour (when the whole car is
// painted, not a stripe on steel)]
const FORMATIONS = [
  [/JR山手線|^山手線/, 11, 20], [/\bJK\b|京浜東北/, 10, 20], [/\bJC\b|中央線快速/, 10, 20], [/\bJB\b|中央・総武/, 10, 20],
  [/\bJA\b|埼京/, 10, 20], [/\bJS\b|湘南新宿/, 10, 20], [/\bJT\b|東海道線/, 10, 20], [/\bJU\b|宇都宮|高崎/, 10, 20],
  [/\bJO\b|横須賀|総武快速/, 11, 20], [/\bJH\b|横浜線/, 8, 20], [/\bJN\b|南武/, 6, 20], [/\bJE\b|京葉/, 10, 20],
  [/\bJM\b|武蔵野/, 8, 20], [/\bJL\b|常磐/, 10, 20],
  [/銀座線|\bG\b.*東京地下鉄|東京地下鉄.*\bG\b/, 6, 16, '#ff9500'], [/丸ノ内線/, 6, 18, '#e60012'], [/日比谷線/, 7, 20], [/東西線/, 10, 20],
  [/千代田線/, 10, 20], [/有楽町線/, 10, 20], [/半蔵門線/, 10, 20], [/南北線/, 6, 20], [/副都心線/, 10, 20],
  [/浅草線/, 8, 18], [/三田線/, 8, 20], [/新宿線/, 10, 20], [/大江戸線/, 8, 16.5],
  [/東横線/, 8, 20], [/田園都市線/, 10, 20], [/目黒線/, 8, 20], [/大井町線/, 5, 20], [/池上線|多摩川線/, 3, 18],
  [/井の頭線/, 5, 20], [/京王/, 10, 20], [/小田急/, 10, 20], [/西武/, 10, 20], [/東武/, 10, 20], [/京急/, 8, 18], [/京成/, 8, 18],
  [/相鉄/, 10, 20], [/りんかい/, 10, 20], [/つくばエクスプレス/, 6, 20],
  [/ゆりかもめ/, 6, 9], [/東京モノレール/, 6, 16], [/多摩モノレール|大阪モノレール/, 4, 15], [/日暮里・舎人/, 5, 9],
  [/都電|荒川線|東急世田谷線|世田谷線/, 1, 13],
  [/御堂筋線/, 10, 18.7], [/谷町線|四つ橋線|中央線.*大阪|千日前線|堺筋線/, 6, 18.7], [/大阪環状線/, 8, 20], [/長堀鶴見緑地線|今里筋線/, 4, 15.6],
  [/阪急/, 8, 19], [/阪神/, 6, 19], [/京阪/, 7, 18.7], [/近鉄|近畿日本/, 6, 20], [/南海/, 8, 20],
  [/名古屋市営|東山線|名城線|鶴舞線|桜通線/, 6, 18], [/名鉄|名古屋鉄道/, 6, 18],
  [/福岡市地下鉄|空港線|箱崎線|七隈線/, 6, 20], [/札幌市営|南北線.*札幌|東西線.*札幌|東豊線/, 7, 18], [/仙台市地下鉄/, 4, 20],
  [/新幹線/, 16, 25],
];
const KIND_DEFAULT = { train: [8, 20], subway: [8, 20], light_rail: [4, 16], monorail: [4, 15], tram: [1, 13], shinkansen: [16, 25] };
// the Shinkansen by service (the route relations are named after them): [name, cars, stripe, top colour]: each
// service's trainset (N700S on the Tōkaidō, E5 on the Tōhoku, E6 on the Akita, E7 on the Hokuriku and Jōetsu …)
const SHINKANSEN = [
  [/のぞみ|ひかり|東海道新幹線/, 16, '#1e50a2'], [/こだま/, 16, '#1e50a2'], [/みずほ|さくら|山陽新幹線/, 8, '#1a2c5b'],
  [/つばめ|九州新幹線/, 6, '#c8102e'], [/かもめ|西九州/, 6, '#c8102e'],
  [/はやぶさ|はやて|やまびこ|なすの|東北新幹線|北海道新幹線/, 10, '#e4007f', '#00845a'],
  [/こまち|秋田新幹線/, 7, '#c8c9ca', '#c8102e'], [/つばさ|山形新幹線/, 7, '#f2a900', '#7d4b9f'],
  [/かがやき|はくたか|つるぎ|あさま|北陸新幹線|とき|たにがわ|上越新幹線/, 12, '#0072bc', '#2f4b8f'],
];
// operators whose trains are painted all over (not steel with a band): their body colour
// [operator, body, band (the body colour again where there is none)]
const BODIES = [[/京浜急行|京急/, '#d40000', '#f2f2f2'], [/阪急電鉄/, '#5b1a1f', '#5b1a1f'], [/名古屋鉄道|名鉄/, '#c8102e', '#c8102e']];

const rels = new Map(), nodes = new Map();
for (const f of fs.readdirSync(RAW)) {
  if (!f.endsWith('.json') || f === '_prefectures.json') continue; // (the squares, and _japan_all.json: the whole country at once)
  const j = JSON.parse(fs.readFileSync(path.join(RAW, f), 'utf8'));
  for (const e of j.elements) {
    if (e.type === 'relation') rels.set(e.id, e);
    else if (e.type === 'node' && e.tags) nodes.set(e.id, e);
  }
}
console.log(`${rels.size} routes, ${nodes.size} stations`);

// a route → its line: names without their direction ("(渋谷 -> 中央林間)", ": 新宿→京王八王子")
// (brackets inside brackets too: "天神大牟田線 (西鉄福岡(天神) => 大牟田)": innermost pairs first, then anything left open)
const unbracket = (s) => { let t = String(s || ''), u; do { u = t; t = t.replace(/[(（][^()（）]*[)）]/g, ' '); } while (t !== u); return t.replace(/\s*[(（].*$/, '').replace(/[)）]/g, ''); };
const base = (s) => unbracket(s).replace(/\s*[:：].*$/, '').replace(/\s*(上り|下り|inbound|outbound|northbound|southbound|eastbound|westbound)\s*/gi, ' ').trim();
const lines = [], lineOf = new Map();
for (const r of rels.values()) {
  const t = r.tags || {};
  if (t.disused || t['disused:route']) continue;
  if (/直通|乗り入れ/.test(t.name || '') || / - .* - /.test(t.name || '')) continue; // (a through-service: its own line's routes say what it is)
  const name = base(t.name), en = base(t['name:en'] || ''), op = (t.operator || '').split(';')[0];
  const ref = (t.ref || '').split(';')[0];
  const shin = /新幹線|Shinkansen/i.test(t.name + ' ' + (t['name:en'] || '')) || t.service === 'high_speed' || SHINKANSEN.some(([re]) => re.test(t.name || ''));
  const key = `${op}|${name}|${shin}`; // (by name: a line letter is shared by the services running over it)
  let L = lineOf.get(key);
  if (!L) {
    const kind = shin ? 'shinkansen' : t.route;
    L = { n: name, e: en, c: null, r: ref, o: op, k: kind };
    const hay = `${op} ${ref} ${name}`;
    const F = FORMATIONS.find(([re]) => re.test(hay));
    const D = KIND_DEFAULT[kind] || KIND_DEFAULT.train;
    L.cars = F ? F[1] : D[0]; L.len = F ? F[2] : D[1];
    if (F?.[3]) L.body = F[3];
    const B = BODIES.find(([re]) => re.test(`${op} ${name}`)); if (B && !shin) { L.body = B[1]; L.band = B[2]; }
    if (shin) { const s = SHINKANSEN.find(([re]) => re.test(name)); L.cars = s ? s[1] : 16; L.len = 25; if (s) { L.c = s[2]; L.body = s[3] || null; L.fixed = true; } }
    lineOf.set(key, L); L.i = lines.length; lines.push(L);
  }
  const col = t.colour || t.color;
  if (L.fixed) { /* (a Shinkansen: its trainset's livery) */ } else if (col && /^#?[0-9a-f]{6}$/i.test(col.trim()) && !L.c) L.c = (col.startsWith('#') ? col : '#' + col).toLowerCase();
  else if (col && !L.c && /^[a-z]+$/i.test(col)) L.c = col.toLowerCase();
  if (!L.e && en) L.e = en;
  r._line = L.i;
}
// stations: each with the lines whose routes list it
const st = new Map();
for (const r of rels.values()) {
  if (r._line == null) continue;
  for (const m of r.members || []) {
    if (m.type !== 'node') continue;
    const n = nodes.get(m.ref);
    if (!n) continue;
    let s = st.get(n.id);
    if (!s) st.set(n.id, (s = { lat: n.lat, lon: n.lon, name: n.tags.name || '', lines: new Set() }));
    s.lines.add(r._line);
  }
}
// the Shinkansen's own track (OpenStreetMap ways tagged highspeed=yes, raw/_shinkansen.json): polylines simplified to
// a point every ~40 m, so a track in the game knows whether it is one
const shin = [];
{
  const f = path.join(RAW, '_shinkansen.json');
  const seen = new Set();
  if (fs.existsSync(f)) for (const w of JSON.parse(fs.readFileSync(f, 'utf8')).elements) {
    if (!w.geometry || seen.has(w.id)) continue; // (the regions overlap)
    seen.add(w.id);
    const tg = w.tags || {};
    // standard gauge only (not the maglev test line, not the depots' sidings)
    if (!/1435/.test(tg.gauge || '1435') || /リニア|車両所|車両基地/.test(tg.name || '') || tg.service) continue;
    const pts = [];
    let last = null;
    for (const g of w.geometry) {
      if (last && Math.hypot((g.lat - last.lat) * 111195, (g.lon - last.lon) * 90000) < 40 && g !== w.geometry[w.geometry.length - 1]) continue;
      pts.push(Math.round(g.lat * 1e5), Math.round(g.lon * 1e5)); last = g;
    }
    if (pts.length >= 4) shin.push(pts);
  }
}
const out = {
  credit: 'Railway lines and stations © OpenStreetMap contributors (ODbL 1.0)',
  lines: lines.map(({ i, fixed, ...L }) => L),
  st: [...st.values()].map((s) => [Math.round(s.lat * 1e5), Math.round(s.lon * 1e5), [...s.lines], s.name]),
  shin,
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(out));
console.log(`${shin.length} Shinkansen track pieces`);
console.log(`${out.lines.length} lines (${out.lines.filter((l) => l.c).length} with their colour), ${out.st.length} stations → ${OUT} (${Math.round(fs.statSync(OUT).size / 1024)} KB)`);

// THE TRACKS THEMSELVES (scripts/fetch-jp-tracks.mjs) → public/rail/jp-tracks.json { credit, t: [[line, …], lat, lon, dlat, dlon, …] },
// ×1e5: whose track is whose where the stations near it can't tell (Shinjuku's thirty tracks side by side), so only those within
// 230 m of a station that some other line stops at too
{
  const dir = path.join(RAW, 'tracks'), OUT2 = 'public/rail/jp-tracks.json', of = new Map(), first = new Map();
  const canon = out.lines.map((L, i) => { const k = `${L.e || L.n}|${L.k}`; if (!first.has(k)) first.set(k, i); return first.get(k); });
  for (const r of rels.values()) if (r._line != null) for (const m of r.members || []) if (m.type === 'way') { let s = of.get(m.ref); if (!s) of.set(m.ref, (s = new Set())); s.add(canon[r._line]); }
  const grid = new Map(), key = (a, b) => `${Math.floor(a / 300)},${Math.floor(b / 300)}`;
  for (const s of out.st) { const k = key(s[0], s[1]), e = [s[0], s[1], new Set(s[2].map((l) => canon[l]))]; if (grid.has(k)) grid.get(k).push(e); else grid.set(k, [e]); }
  const mixed = (la, lo, own) => { const c = Math.cos((la / 1e5) * Math.PI / 180); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const s of grid.get(key(la + a * 300, lo + b * 300)) || []) if (Math.hypot(s[0] - la, (s[1] - lo) * c) * 1.112 < 230 && [...s[2]].some((l) => !own.has(l))) return true; return false; };
  const thin = (P) => { // no point further than 0.8 m off
    if (P.length < 3) return P; const c = Math.cos((P[0][0] / 1e6) * Math.PI / 180), [a, b] = [P[0], P.at(-1)], ex = (b[1] - a[1]) * c, ey = b[0] - a[0], L2 = ex * ex + ey * ey || 1; let w = 0, at = 0;
    for (let i = 1; i < P.length - 1; i++) { const x = (P[i][1] - a[1]) * c, y = P[i][0] - a[0], u = Math.max(0, Math.min(1, (x * ex + y * ey) / L2)), d = Math.hypot(x - ex * u, y - ey * u) * 0.1112; if (d > w) { w = d; at = i; } }
    return w > 0.8 ? [...thin(P.slice(0, at + 1)).slice(0, -1), ...thin(P.slice(at))] : [a, b];
  };
  const seen = new Set(), t = []; let all = 0;
  if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir).sort()) for (const [id, G] of JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))) {
    if (seen.has(id) || !of.has(id) || G.length < 4) continue; seen.add(id); all++;
    const own = of.get(id), P = []; for (let i = 0; i < G.length; i += 2) P.push([G[i], G[i + 1]]);
    // (every 50 m along it)
    let near = false; for (let i = 0; i < P.length && !near; i++) { const q = P[Math.min(i + 1, P.length - 1)], n = Math.max(1, Math.ceil(Math.hypot(q[0] - P[i][0], q[1] - P[i][1]) / 450)); for (let j = 0; j < n && !near; j++) near = mixed((P[i][0] + ((q[0] - P[i][0]) * j) / n) / 10, (P[i][1] + ((q[1] - P[i][1]) * j) / n) / 10, own); }
    if (!near) continue;
    const R = thin(P).map(([a, b]) => [Math.round(a / 10), Math.round(b / 10)]); t.push([[...own], ...R.flatMap((q, i) => (i ? [q[0] - R[i - 1][0], q[1] - R[i - 1][1]] : q))]);
  }
  if (t.length) { fs.writeFileSync(OUT2, JSON.stringify({ credit: 'Railway tracks © OpenStreetMap contributors (ODbL 1.0)', t })); console.log(`${t.length} of ${all} tracks → ${OUT2} (${Math.round(fs.statSync(OUT2).size / 1024)} KB)`); }
}
