// Fetches every passenger rail line in Japan (JR, private railways, subways, monorails, trams, the Shinkansen) from
// OpenStreetMap through the Overpass API: each route's tags (name, colour, operator, line code) and the stations it
// stops at, with their positions. No track geometry: the game's map tiles carry that, and a track takes the line
// its stations share (scripts/build-jp-rail.mjs). Regions one at a time, into a raw cache outside the repo.
//
//   node scripts/fetch-jp-rail.mjs [kanto,kansai]      (resumes: regions already cached are skipped)
//
// Data © OpenStreetMap contributors, ODbL 1.0.
import fs from 'node:fs';
import path from 'node:path';

const OUT = process.env.RAIL_CACHE || 'C:/TAMAMO/game-assets/rail/jp/raw';
const SERVERS = ['https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const ROUTES = '^(train|subway|light_rail|monorail|tram)$';
fs.mkdirSync(OUT, { recursive: true });

// [s, w, n, e]: Japan in regions small enough for one answer each (dense ones split finer)
const REGIONS = {
  tokyo: [35.45, 139.45, 35.9, 140.0], kanto: [34.9, 138.8, 37.0, 140.9], kansai: [34.2, 134.9, 35.3, 136.2],
  chubu: [34.5, 135.9, 37.9, 139.0], kinki: [33.4, 134.2, 36.0, 136.9], chugoku: [33.7, 130.8, 35.7, 134.5],
  shikoku: [32.7, 132.0, 34.5, 134.8], kyushu: [30.9, 129.4, 34.0, 132.1], okinawa: [24.0, 122.9, 28.5, 131.5],
  tohoku: [37.0, 139.0, 41.6, 142.2], hokkaido: [41.3, 139.3, 45.7, 145.9],
};
const only = process.argv[2] ? process.argv[2].split(',') : null;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function overpass(q, tries = 8) {
  for (let i = 0; i < tries; i++) {
    const url = SERVERS[i % SERVERS.length];
    try {
      const r = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'User-Agent': 'open-space-game-build/1.0', 'Content-Type': 'application/x-www-form-urlencoded' } });
      const t = await r.text();
      if (r.ok && t.trimStart().startsWith('{')) { const j = JSON.parse(t); if (!j.remark?.includes('error')) return j; console.warn(`  ${url}: ${j.remark}`); }
      else console.warn(`  ${url} → ${r.status} ${t.slice(0, 80).replace(/\s+/g, ' ')}`);
    } catch (e) { console.warn(`  ${url} → ${e.message}`); }
    await sleep(10000 * (i + 1));
  }
  throw new Error('overpass failed');
}

// each region in 0.5° squares (a public server answers those; a whole region is too much at once)
const squares = new Map();
for (const [name, b] of Object.entries(REGIONS)) {
  if (only && !only.includes(name)) continue;
  for (let la = Math.floor(b[0] * 2) / 2; la < b[2]; la += 0.5) for (let lo = Math.floor(b[1] * 2) / 2; lo < b[3]; lo += 0.5) squares.set(`${la.toFixed(1)}_${lo.toFixed(1)}`, [la, lo, la + 0.5, lo + 0.5]);
}
console.log(`${squares.size} squares`);
for (const [name, b] of squares) {
  const file = path.join(OUT, `${name}.json`);
  if (fs.existsSync(file)) continue;
  const t0 = Date.now();
  let j;
  try {
    j = await overpass(`[out:json][timeout:300][bbox:${b.join(',')}];
rel["route"~"${ROUTES}"];
out body;
node(r)["railway"~"^(station|halt|tram_stop|stop)$"];
out;
node(r)["public_transport"="stop_position"];
out;`);
  } catch { console.warn(`${name}: skipped`); continue; }
  fs.writeFileSync(file, JSON.stringify(j));
  const n = (k) => j.elements.filter((e) => e.type === k).length;
  console.log(`${name}: ${n('relation')} routes, ${n('node')} stations · ${Math.round((Date.now() - t0) / 1000)} s`);
  await sleep(2500);
}
console.log('done');
