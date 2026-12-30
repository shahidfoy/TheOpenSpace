// The level crossings that OpenStreetMap has on a railway's bridge (a long bridge drawn over a dip, streets at its rails and
// all), through the Overpass API → src/data/levelBridges.js (src/render/osm/levelBridges.js says what they are for)
//
//   node scripts/fetch-level-bridges.mjs
//
// Data © OpenStreetMap contributors, ODbL 1.0.
import fs from 'node:fs';
const SERVERS = ['https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const BOXES = ['30,129,46,146', '-12,65,55,129', '35,-11,60,8', '35,8,71,45', '15,-130,60,-60', '-56,-82,15,-34', '-48,110,-9,180', '-35,-20,35,55'];
const at = new Map();
for (const [i, b] of BOXES.entries()) {
  let j = null;
  for (let k = 0; k < 4 && !j; k++) try {
    const r = await fetch(SERVERS[(i + k) % 3], { method: 'POST', body: 'data=' + encodeURIComponent(`[out:json][timeout:170][bbox:${b}];way["railway"~"^(rail|light_rail|narrow_gauge|subway)$"]["bridge"]["bridge"!="no"]->.w;node(w.w)["railway"="level_crossing"];out;`), headers: { 'User-Agent': 'open-space-game-build/1.0', 'Content-Type': 'application/x-www-form-urlencoded' }, signal: AbortSignal.timeout(180000) }), a = JSON.parse(await r.text());
    if (!/error/.test(a.remark || '')) j = a;
  } catch (e) { console.warn(`  ${b}: ${e.message}`); }
  if (!j) throw new Error(`${b}: no answer`);
  for (const e of j.elements) at.set(e.id, [e.lat, e.lon]); console.log(b, j.elements.length);
}
write([...at.values()]);
function write(P) {
  P.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  fs.writeFileSync('src/data/levelBridges.js', `// Level crossings that the map has on a railway's bridge: [lat, lon, ...] x 1e5 (scripts/fetch-level-bridges.mjs)\n// Data © OpenStreetMap contributors, ODbL 1.0.\nexport const LEVEL_ON_BRIDGE = [\n${P.map(([a, b]) => `${Math.round(a * 1e5)}, ${Math.round(b * 1e5)}`).reduce((L, s, i) => { if (i % 12) L[L.length - 1] += `, ${s}`; else L.push(`  ${s}`); return L; }, []).join(',\n')},\n];\n`);
  console.log(`${P.length} crossings`);
}
