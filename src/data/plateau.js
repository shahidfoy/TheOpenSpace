// PLATEAU ZONES: squares of the real city drawn from Japan MLIT's open 3D city models (Project PLATEAU) instead of
// being built from OpenStreetMap. Inside one, the map layer leaves out its own buildings, road surfaces and street
// props; the zone's buildings, roads, street furniture, trees, bridges and ground come from
// public/plateau/<id>/ (made by scripts/plateau/build-<id>.mjs) and are drawn by src/render/osm/plateau.js.
// Shared by the map worker and the main thread, so keep it plain data.
export const PLATEAU_ZONES = [
  // Shibuya, round the Scramble: 1.4 km square (PLATEAU Shibuya-ku 2025, spec V5)
  { id: 'shibuya', lat: 35.6595, lon: 139.7005, half: 700 },
];

export const PLATEAU_CREDIT = '3D city model: 「3D都市モデル（Project PLATEAU）渋谷区（2025年度）」（国土交通省）を加工して作成 (PDL1.0)';

const D2R = Math.PI / 180;
// the zone's box in degrees
export function zoneBox(Z) {
  const dLat = Z.half / 111195, dLon = Z.half / (111195 * Math.cos(Z.lat * D2R));
  return { s: Z.lat - dLat, n: Z.lat + dLat, w: Z.lon - dLon, e: Z.lon + dLon };
}
const BOXES = PLATEAU_ZONES.map(zoneBox);
// the zone (if any) a point is in
export function plateauAt(lat, lon) {
  for (let i = 0; i < BOXES.length; i++) { const B = BOXES[i]; if (lat > B.s && lat < B.n && lon > B.w && lon < B.e) return PLATEAU_ZONES[i]; }
  return null;
}
