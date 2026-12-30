// THE RAILWAY UNDERGROUND AND ITS STATIONS, from one map tile (OpenMapTiles via OpenFreeMap: © OpenStreetMap
// contributors). Runs in the map worker (osmWorker.js) beside roads(), which already lays the surface and elevated
// track as ribbons. This adds what roads() leaves out:
//  · tunnels: railway and subway lines underground, with their mapped layer (-1 shallow … -5 deep)
//  · walkways underground: station concourses, passages and the stairs between them, with their mapped level
//  · stations: the real names (Japanese and English) and what kind (railway station, subway, tram stop)
// Everything in tile metres (x east, z south), flat arrays where they're long.

const RAIL_SUB = new Set(['rail', 'subway', 'light_rail', 'monorail', 'narrow_gauge', 'tram', 'funicular']);

// tile-space line → flat [x, z, ...] in metres, cut to the tile's 10% margin
function flat(line, k, S) {
  const pts = [];
  for (const q of line) pts.push(q.x * k, q.y * k);
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < pts.length; i += 2) { x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]); z0 = Math.min(z0, pts[i + 1]); z1 = Math.max(z1, pts[i + 1]); }
  if (x1 < -0.1 * S || z1 < -0.1 * S || x0 > 1.1 * S || z0 > 1.1 * S) return null;
  return pts;
}
const num = (v) => (v == null || v === '' ? null : Number(v));

export function railways(vt, S, k, region, ahead) { // (ahead: tunnelRamps.js mouthsRound)
  // (a station's name as its own country writes it: the Japanese one only in Japan. New York's boards read ハーレム)
  const { lat = 0, lon = 0 } = region || {}, japan = lat > 24 && lat < 46 && lon > 122.5 && lon < 146 && !(lat > 33.9 && lat < 39 && lon < 129.6);
  const T = vt.layers.transportation;
  const tunnels = [], walks = [], stations = [];
  if (T) for (let f = 0; f < T.length; f++) {
    const feat = T.feature(f), p = feat.properties;
    if (feat.type !== 2) continue;
    const isRail = (p.class === 'rail' || p.class === 'transit') && RAIL_SUB.has(p.subclass || 'rail');
    // railway tunnels (surface and elevated track is roads()' business)
    if (isRail && p.brunnel === 'tunnel') {
      for (const [li, line] of feat.loadGeometry().entries()) {
        const pts = flat(line, k, S);
        if (pts && pts.length >= 4) tunnels.push({ on: ahead?.get(f + ':' + li), pts, sub: p.subclass || 'rail', layer: num(p.layer) ?? -1, svc: p.service || '' });
      }
      continue;
    }
    // walkways below the street: tunnelled footways, steps and passages, and indoor ones with a level under 0
    if (p.class === 'path' && (p.subclass === 'footway' || p.subclass === 'steps' || p.subclass === 'path' || p.subclass === 'pedestrian' || p.subclass === 'corridor')) {
      const level = num(p.level), layer = num(p.layer);
      const under = p.brunnel === 'tunnel' || (level != null && level < 0) || (layer != null && layer < 0 && p.indoor);
      if (!under) continue;
      for (const line of feat.loadGeometry()) {
        const pts = flat(line, k, S);
        if (pts && pts.length >= 4) walks.push({ pts, steps: p.subclass === 'steps', level: level ?? layer ?? -1, layer: layer ?? level ?? -1 });
      }
    }
  }
  const P = vt.layers.poi;
  if (P) for (let f = 0; f < P.length; f++) {
    const feat = P.feature(f), p = feat.properties;
    if (p.class !== 'railway' && !(p.subclass === 'subway_entrance' || p.subclass === 'train_station_entrance')) continue;
    const kind = p.subclass === 'subway_entrance' || p.subclass === 'train_station_entrance' ? 'entrance' : p.subclass || 'station';
    if (!['station', 'subway', 'halt', 'tram_stop', 'entrance', 'light_rail', 'monorail'].includes(kind)) continue;
    const g = feat.loadGeometry()[0]?.[0];
    if (!g) continue;
    const x = g.x * k, z = g.y * k;
    if (x < -0.1 * S || z < -0.1 * S || x > 1.1 * S || z > 1.1 * S) continue;
    stations.push({ x, z, kind, name: String((japan && p['name:ja']) || p.name || '').slice(0, japan ? 24 : 32), en: String(p['name:en'] || p.name_en || p['name:latin'] || '').slice(0, 32) });
  }
  if (!tunnels.length && !walks.length && !stations.length) return null;
  return { tunnels, walks, stations };
}
