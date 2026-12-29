// Fetches the world's high-speed railways outside Japan (track tagged highspeed=yes) from OpenStreetMap through the
// Overpass API, a region at a time, into a raw cache outside the repo. scripts/build-hsr.mjs makes the game's file of it.
//
//   node scripts/fetch-hsr.mjs [france,china-e]      (resumes: regions already cached are skipped)
//
// Data © OpenStreetMap contributors, ODbL 1.0.
import fs from 'node:fs';
import path from 'node:path';

const OUT = process.env.HSR_CACHE || 'C:/TAMAMO/game-assets/rail/world';
const SERVERS = ['https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
// [s, w, n, e]
const REGIONS = {
  uk: [49.9, -8, 59, 1.8], france: [42.3, -5, 51.2, 8.3], spain: [36, -9.6, 43.8, 3.4], benelux: [49.4, 2.5, 53.6, 7.2], germany: [47.2, 5.8, 55, 15.1],
  italy: [37.9, 6.6, 47.1, 18.6], easteurope: [45, 12, 61, 45], turkey: [36, 26, 42, 45], arabia: [20, 38, 26, 47], morocco: [33, -8, 36, -5],
  korea: [34, 126, 38.7, 130], taiwan: [22, 120, 25.4, 122.1], usa: [36, -80, 43.5, -70], california: [32, -123, 39, -115], indonesia: [-7.6, 106, -6, 108.2], hongkong: [22.1, 113.8, 22.7, 114.5],
  india: [18, 72, 24, 73.5], asean: [13, 99, 23, 108],
};
for (let la = 18; la < 48; la += 6) for (let lo = 98; lo < 134; lo += 6) REGIONS[`china-${la}-${lo}`] = [la, lo, la + 6, lo + 6];
fs.mkdirSync(OUT, { recursive: true });
const only = process.argv[2]?.split(','), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (const [name, b] of Object.entries(REGIONS)) {
  const file = path.join(OUT, `${name}.json`);
  if ((only && !only.includes(name)) || fs.existsSync(file)) continue;
  const q = `[out:json][timeout:280][bbox:${b.join(',')}];way["railway"="rail"]["highspeed"="yes"][!"service"];out geom qt;`;
  let ok = false;
  for (let i = 0; i < 9 && !ok; i++) {
    const url = SERVERS[i % SERVERS.length];
    try {
      const r = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'User-Agent': 'map-data-build/1.0', 'Content-Type': 'application/x-www-form-urlencoded' }, signal: AbortSignal.timeout(300000) }), t = await r.text();
      if (!r.ok || !t.trimStart().startsWith('{')) throw new Error(`${r.status} ${t.slice(0, 60).replace(/\s+/g, ' ')}`);
      const j = JSON.parse(t); if (/error/.test(j.remark || '')) throw new Error(j.remark);
      fs.writeFileSync(file, JSON.stringify(j.elements.map((e) => ({ n: e.tags?.name, o: e.tags?.operator, v: e.tags?.maxspeed, g: e.geometry?.map((p) => [p.lat, p.lon]) }))));
      console.log(name, j.elements.length); ok = true;
    } catch (e) { console.warn(`  ${name} ${url} → ${e.message}`); await sleep(5000 * (i + 1)); }
  }
  await sleep(1500);
}
