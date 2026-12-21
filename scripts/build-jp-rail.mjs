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
const SHINKANSEN_CARS = [[/東北|北海道|秋田|山形|上越|北陸/, 10], [/九州/, 6], [/東海道|山陽/, 16]];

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
const base = (s) => String(s || '').replace(/\s*[(（].*?[)）]\s*/g, ' ').replace(/\s*[:：].*$/, '').replace(/\s*(上り|下り|inbound|outbound|northbound|southbound|eastbound|westbound)\s*/gi, ' ').trim();
const lines = [], lineOf = new Map();
for (const r of rels.values()) {
  const t = r.tags || {};
  if (t.disused || t['disused:route']) continue;
  if (/直通|乗り入れ/.test(t.name || '') || / - .* - /.test(t.name || '')) continue; // (a through-service: its own line's routes say what it is)
  const name = base(t.name), en = base(t['name:en'] || ''), op = (t.operator || '').split(';')[0];
  const ref = (t.ref || '').split(';')[0];
  const shin = /新幹線|Shinkansen/i.test(t.name + ' ' + (t['name:en'] || ''));
  const key = `${op}|${ref || name}|${shin}`;
  let L = lineOf.get(key);
  if (!L) {
    const kind = shin ? 'shinkansen' : t.route;
    L = { n: name, e: en, c: null, r: ref, o: op, k: kind };
    const hay = `${op} ${ref} ${name}`;
    const F = FORMATIONS.find(([re]) => re.test(hay));
    const D = KIND_DEFAULT[kind] || KIND_DEFAULT.train;
    L.cars = F ? F[1] : D[0]; L.len = F ? F[2] : D[1];
    if (F?.[3]) L.body = F[3];
    if (shin) { const s = SHINKANSEN_CARS.find(([re]) => re.test(name)); L.cars = s ? s[1] : 16; L.len = 25; }
    lineOf.set(key, L); L.i = lines.length; lines.push(L);
  }
  const col = t.colour || t.color;
  if (col && /^#?[0-9a-f]{6}$/i.test(col.trim()) && !L.c) L.c = (col.startsWith('#') ? col : '#' + col).toLowerCase();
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
const out = {
  credit: 'Railway lines and stations © OpenStreetMap contributors (ODbL 1.0)',
  lines: lines.map(({ i, ...L }) => L),
  st: [...st.values()].map((s) => [Math.round(s.lat * 1e5), Math.round(s.lon * 1e5), [...s.lines], s.name]),
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(out));
console.log(`${out.lines.length} lines (${out.lines.filter((l) => l.c).length} with their colour), ${out.st.length} stations → ${OUT} (${Math.round(fs.statSync(OUT).size / 1024)} KB)`);
