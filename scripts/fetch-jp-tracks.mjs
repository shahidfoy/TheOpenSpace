// Fetches the track of every passenger rail line in Japan from OpenStreetMap through the Overpass API: the ways its routes
// run over, with their shape. The routes themselves are in the raw cache already (scripts/fetch-jp-rail.mjs); this asks
// for the squares of that cache one at a time, into the same folder. Then: node scripts/build-jp-rail.mjs
//
//   node scripts/fetch-jp-tracks.mjs            (resumes: squares already cached are skipped)
//
// Data © OpenStreetMap contributors, ODbL 1.0.
import fs from 'node:fs';
import path from 'node:path';

const RAW = process.env.RAIL_CACHE || 'C:/TAMAMO/game-assets/rail/jp/raw', OUT = path.join(RAW, 'tracks');
const SERVERS = ['https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });

// the half-degree squares that have stations, by the built file
const st = JSON.parse(fs.readFileSync('public/rail/jp-lines.json', 'utf8')).st, count = new Map();
for (const [la, lo] of st) { const k = `${(Math.floor((la / 1e5) * 2) / 2).toFixed(1)}_${(Math.floor((lo / 1e5) * 2) / 2).toFixed(1)}`; count.set(k, (count.get(k) || 0) + 1); }
const squares = [...count].sort((a, b) => b[1] - a[1]).map(([k]) => k);
console.log(`${squares.length} squares`);
for (const name of squares) {
  const file = path.join(OUT, `${name}.json`); if (fs.existsSync(file)) continue;
  const [la, lo] = name.split('_').map(Number), box = [la, lo, la + 0.5, lo + 0.5].join(','), t0 = Date.now();
  const q = `[out:json][timeout:180][bbox:${box}];rel["route"~"^(train|subway|light_rail|monorail|tram)$"];way(r)["railway"~"^(rail|subway|light_rail|monorail|tram|narrow_gauge)$"];out ids geom;`;
  let j = null;
  for (let i = 0; i < 6 && !j; i++) {
    try {
      const r = await fetch(SERVERS[i % SERVERS.length], { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'User-Agent': 'open-space-game-build/1.0', 'Content-Type': 'application/x-www-form-urlencoded' }, signal: AbortSignal.timeout(200000) }), t = await r.text();
      if (r.ok && t.trimStart().startsWith('{')) { const a = JSON.parse(t); if (!/error/.test(a.remark || '')) j = a; }
      if (!j) console.warn(`  ${name}: ${r.status}`);
    } catch (e) { console.warn(`  ${name}: ${e.message}`); }
    if (!j) await sleep(8000 * (i + 1));
  }
  if (!j) { console.warn(`${name}: skipped`); continue; }
  fs.writeFileSync(file, JSON.stringify(j.elements.map((e) => [e.id, (e.geometry || []).filter(Boolean).flatMap((g) => [Math.round(g.lat * 1e6), Math.round(g.lon * 1e6)])])));
  console.log(`${name}: ${j.elements.length} ways · ${Math.round((Date.now() - t0) / 1000)} s`);
  await sleep(2500);
}
console.log('done');
