import * as THREE from 'three';
import { have } from './chars/meal.js';
import { sortKit } from './osm/kitTiers.js';
import { whenMade } from './drive/vehicleModels.js';
import { guests } from './guestLights.js';
import { StreetShadow, GroundShade } from './streetShadows.js';
import { flatScene } from './flatScene.js';
import { skipHidden } from './liveMatrices.js';
import { lean } from './lean.js';
import { dropTowers, smoothSteps } from './groundClean.js';
import { PLATEAU_CREDIT } from '../data/plateau.js';
import { makeSky } from './sky.js';
import { glowSprite, NOISE } from './shaders.js';
import { SKY_FRAG, placeKey, easeKey } from './streetSky.js';
import { AIR_GLSL, airUniforms } from './osm/shading/common.js';
import { charLight } from './chars/charLight.js';
import { NightLights } from './osm/nightLights.js';
import { AmbientFx } from './ambientFx.js';
import { weather, WEATHER_CREDIT } from './weather.js';
import { makeCraft, poseFrame, setThrust, portraitPullback, updateShipFX } from './models.js';
import { bodyQuat, planetTexture } from './planets.js';
import { BODY, helioAU } from '../sim/orbits.js';
import { simNow, emit } from '../sim/state.js';
import { haptic } from '../telegram.js';
import { audio } from '../audio/audio.js';
import { FutureEarth } from './futureEarth.js';
import { live, pollLocal, pollSea, pollStorms, sampleLocal, LIVE_WEATHER_CREDIT } from './liveWeather.js';
import { OsmLayer, OSM_CREDIT, ROAD_LIFT } from './osm/osmLayer.js';
import { climate, treeLine } from './osm/vegetation.js';
import { EarthWalk } from './earthWalk.js';
import { EarthDrive } from './drive/earthDrive.js';
import { EarthWater } from './water/earthWater.js';
import { WATER_U, WATER_LIT } from './water/waterShaders.js';
import { EarthAir, AIRCRAFT } from './drive/earthAir.js';
import { StreetLife } from './osm/streetLife.js';
import { TrainRide } from './osm/trainRide.js';
import { FlyerRide } from './osm/flyer.js';
import { Police } from './drive/police.js';
import { Gps } from './osm/gps.js';
import { Career } from './drive/career.js';
import { StreetFight } from './osm/streetFight.js';
import { Boosts, GOODS, PACK, draw } from '../data/vending.js';
import { Car, BOATS } from './drive/earthDrive.js';
import { ReentryDebris } from './reentryDebris.js';
import { Arcade } from './arcade/arcade.js';
import { SKIFF_CAP } from '../sim/state.js';
import { setWindFrom } from './wind.js';
import { buried, insideRing, roomAt } from './safeSpot.js';

// Atmospheric flight over the real Earth. Terrain heights stream from AWS Terrain Tiles
// (Terrarium encoding: SRTM, GMTED, ETOPO1) and imagery from Sentinel-2 cloudless 2016 by EOX
// (CC BY 4.0). Tiles are Web-Mercator XYZ, laid out in a local azimuthal-equidistant frame around
// a floating origin (x = east, y = up, -z = north, metres). The vertex shader bends the ground
// away from the camera so the horizon curves like the real planet.

const R = 6371000, D2R = Math.PI / 180;
const IMAGERY = (z, x, y) => `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/${z}/${y}/${x}.jpg`;
const TERRAIN = (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
export const ATTRIBUTION = `Imagery: Sentinel-2 cloudless 2016 by EOX (CC BY 4.0, modified Copernicus data) · Terrain: AWS Terrain Tiles (SRTM, GMTED, ETOPO1) · ${OSM_CREDIT} · ${PLATEAU_CREDIT} · ${WEATHER_CREDIT} · ${LIVE_WEATHER_CREDIT}`;
const SEG = 32; // quads per tile edge (+1 skirt ring)
const KR = 2; // tiles each side of the player per level (5 x 5; 3 x 3 on MOBILE: still ~100 km out)
const RECENTER = 30000;
export const EARTH_VIEWS = ['chase', 'free', 'cockpit', 'flyby', 'overhead'];
const PRECIP_BOX = 160; // metres: the cube of rain / snow kept around the camera
const BOLT_SEG = 26; // segments in a lightning bolt
// soft round snowflake sprite
let flakeTex;
function flakeTexture() {
  if (flakeTex) return flakeTex;
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 32, 32);
  return (flakeTex = new THREE.CanvasTexture(c));
}
const LUSH = { tropical: 1, temperate: 1, boreal: 1, med: 0.5, savanna: 0.35, tundra: 0.7, desert: 0 }; // (how green the climates of vegetation.js are)
const BESIDE = [[0, 0], [0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]];
const DROP_ROOM = 120; // m round a drop's spot that has to stand before anyone is set down there
const _wat = {}; // (scratch for the water under a point)
const CLOUD_BASE = 1900; // cumulus base (m); the deck is ~760 m thick, its middle casts the ground shadows

export const PLACES = [
  { id: 'singapore', name: 'Singapore', lat: 1.2903, lon: 103.8519 },
  { id: 'fuji', name: 'Mount Fuji, Japan', lat: 35.3606, lon: 138.7274 },
  { id: 'tokyo', name: 'Tokyo, Japan', lat: 35.6812, lon: 139.7671 },
  { id: 'everest', name: 'Mount Everest, Nepal', lat: 27.9881, lon: 86.925 },
  { id: 'dubai', name: 'Dubai, UAE', lat: 25.1972, lon: 55.2744 },
  { id: 'paris', name: 'Paris, France', lat: 48.8584, lon: 2.2945 },
  { id: 'matterhorn', name: 'Matterhorn, Alps', lat: 45.9763, lon: 7.6586 },
  { id: 'reykjavik', name: 'Reykjavík, Iceland', lat: 64.1466, lon: -21.9426 },
  { id: 'nyc', name: 'New York, USA', lat: 40.7484, lon: -73.9857 },
  { id: 'canaveral', name: 'Cape Canaveral, USA', lat: 28.5729, lon: -80.649 },
  { id: 'grandcanyon', name: 'Grand Canyon, USA', lat: 36.0544, lon: -112.1401 },
  { id: 'maunakea', name: 'Mauna Kea, Hawaiʻi', lat: 19.8207, lon: -155.4681 },
  { id: 'rio', name: 'Rio de Janeiro, Brazil', lat: -22.9519, lon: -43.2105 },
  { id: 'kilimanjaro', name: 'Kilimanjaro, Tanzania', lat: -3.0674, lon: 37.3556 },
  { id: 'capetown', name: 'Cape Town, South Africa', lat: -33.9628, lon: 18.4098 },
  { id: 'sydney', name: 'Sydney, Australia', lat: -33.8568, lon: 151.2153 },
];
// Active tropical cyclones (live) as destinations: fly into the eye of a real hurricane.
export const stormPlaces = () => live.storms.map((s) => ({ id: `storm-${s.id}`, name: `${s.kind} ${s.name}`, lat: s.lat, lon: s.lon, storm: s }));

// ---------------------------------------------------------------- geodesy
const latOfRow = (y, n) => Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) / D2R;
const lonOfCol = (x, n) => (x / n) * 360 - 180;
function tileXY(lat, lon, z) {
  const n = 2 ** z, l = THREE.MathUtils.clamp(lat, -85, 85) * D2R;
  return [((lon + 180) / 360) * n, ((1 - Math.log(Math.tan(l) + 1 / Math.cos(l)) / Math.PI) / 2) * n];
}
// the tile with the finest heights over a point given in zoom 14's tiles
function finest([fx, fy]) {
  const x = Math.floor(fx) % 16384, y = Math.floor(fy), q = y * 16384 + x;
  let t = FINEST.get(q);
  if (t === undefined) {
    t = null;
    for (let z = 14; z >= 1 && !t; z--) { const c = CACHE.get(`${z}/${x >> (14 - z)}/${y >> (14 - z)}`); if (c?.h) t = c; }
    FINEST.set(q, t);
  }
  return t;
}
// great-circle distance (m) and initial bearing (rad, clockwise from north)
export function gc(lat1, lon1, lat2, lon2) {
  const p1 = lat1 * D2R, p2 = lat2 * D2R, dl = (lon2 - lon1) * D2R;
  const c = Math.acos(THREE.MathUtils.clamp(Math.sin(p1) * Math.sin(p2) + Math.cos(p1) * Math.cos(p2) * Math.cos(dl), -1, 1));
  const b = Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl));
  return { d: c * R, b };
}
// azimuthal-equidistant projection around the origin → scene x (east), z (-north)
function project(o, lat, lon, out) {
  const { d, b } = gc(o.lat, o.lon, lat, lon);
  out.x = d * Math.sin(b);
  out.z = -d * Math.cos(b);
  return out;
}
function unproject(o, x, z) {
  const c = Math.hypot(x, z) / R, th = Math.atan2(x, -z);
  const p0 = o.lat * D2R;
  const p = Math.asin(Math.sin(p0) * Math.cos(c) + Math.cos(p0) * Math.sin(c) * Math.cos(th));
  const l = o.lon * D2R + Math.atan2(Math.sin(th) * Math.sin(c) * Math.cos(p0), Math.cos(c) - Math.sin(p0) * Math.sin(p));
  return { lat: p / D2R, lon: ((l / D2R + 540) % 360) - 180 };
}

// ---------------------------------------------------------------- tile data (cached, shared)
const CACHE = new Map();
// (which tile holds the finest heights over each cell of zoom 14, until any comes or goes: asked some millions of times
// while a city is built, and each time every zoom was looked up by name)
let FINEST = new Map();
const queue = [];
let inflight = 0;
function tileData(z, x, y) {
  const key = `${z}/${x}/${y}`;
  let t = CACHE.get(key);
  if (!t) {
    t = { z, x, y, key, tex: null, h: null, used: 0, wanted: true };
    CACHE.set(key, t);
    queue.push(t);
  }
  t.used = performance.now();
  return t;
}
// Nearest loaded ancestor of tile t that has `key` (tex or h), with where t sits inside it:
// t's [0,1] square maps to off + u * k in the ancestor's [0,1] square.
function ancestor(t, key) {
  for (let dz = 1; dz <= t.z; dz++) {
    const a = CACHE.get(`${t.z - dz}/${t.x >> dz}/${t.y >> dz}`);
    if (a?.[key]) {
      const k = 1 / 2 ** dz;
      return { t: a, k, ox: (t.x - (a.x << dz)) * k, oy: (t.y - (a.y << dz)) * k };
    }
  }
  return null;
}
function heightSource(t) {
  return t.h ? { t, k: 1, ox: 0, oy: 0 } : ancestor(t, 'h');
}
// bilinear height at (u, v) in tile space from a height source
function sampleH(s, u, v) {
  const x = (s.ox + u * s.k) * SEG, y = (s.oy + v * s.k) * SEG;
  const i = Math.min(SEG - 1, Math.floor(x)), j = Math.min(SEG - 1, Math.floor(y)), a = x - i, b = y - j;
  const H = (ii, jj) => s.t.h[jj * (SEG + 1) + ii];
  return (H(i, j) * (1 - a) + H(i + 1, j) * a) * (1 - b) + (H(i, j + 1) * (1 - a) + H(i + 1, j + 1) * a) * b;
}
// how far the ground bends between the points of the part of a height source that is read (m, the most there is)
function bendOf(s) {
  const h = s.t.h, W = SEG + 1, c = (v) => Math.min(SEG - 1, Math.max(1, v));
  const i0 = c(Math.floor(s.ox * SEG)), i1 = c(Math.ceil((s.ox + s.k) * SEG)), j0 = c(Math.floor(s.oy * SEG)), j1 = c(Math.ceil((s.oy + s.k) * SEG));
  let m = 0;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * W + i; m = Math.max(m, Math.abs(h[k - 1] + h[k + 1] - 2 * h[k]), Math.abs(h[k - W] + h[k + W] - 2 * h[k])); }
  return m;
}
// THE SHORE: at a natural coast or a beach the ground goes down to the sea and on under it (osmWorker.js shoreEase), on a
// grid SUB times finer than the elevation's, in the cells the shoreline comes near. t.shore: per point of that grid, the
// share the ground is drawn down (0..255) and how deep it lies (1/80 m); t.shoreCells: 1 for the cells drawn finely
const SUB = 256 / SEG, SN = 257;
const SHORE_Y = 0.2; // how high the ground stands at the shoreline: just over the still water, so the two always meet
function takeShore(t, shore) {
  if (!shore || t.shore === shore) return;
  t.shore = shore;
  shoreCells(t);
  // how far the ground comes down by the sea in a town is each street tile's own reckoning, and along the edge of two they
  // could differ: a step in the ground. Both take the lower
  const n = 2 ** t.z;
  for (const [dx, dy, a0, b0, st] of [[1, 0, SN - 1, 0, SN], [-1, 0, 0, SN - 1, SN], [0, 1, SN * (SN - 1), 0, 1], [0, -1, 0, SN * (SN - 1), 1]]) {
    const o = CACHE.get(`${t.z}/${(t.x + dx + n) % n}/${t.y + dy}`);
    if (!o?.shore) continue;
    let mine = false, its = false;
    for (let q = 0; q < SN; q++) for (let c = 0; c < 2; c++) {
      const a = (a0 + q * st) * 2 + c, b = (b0 + q * st) * 2 + c, m = Math.max(t.shore[a], o.shore[b]);
      if (t.shore[a] !== m) { t.shore[a] = m; mine = true; }
      if (o.shore[b] !== m) { o.shore[b] = m; its = true; }
    }
    if (mine) shoreCells(t);
    if (its) { shoreCells(o); o.version = (o.version || 0) + 1; }
  }
}
function shoreCells(t) {
  const shore = t.shore;
  const C = (t.shoreCells = new Uint8Array(SEG * SEG));
  for (let j = 0; j < SEG; j++) for (let i = 0; i < SEG; i++) {
    // (all dry, or all deep: flat enough for the coarse grid)
    const k0 = (j * SUB * SN + i * SUB) * 2, p0 = shore[k0], s0 = shore[k0 + 1];
    let same = p0 === 0 || (p0 === 255 && s0 === 240);
    for (let b = 0; b <= SUB && same; b++) for (let a = 0; a <= SUB; a++) { const k = k0 + (b * SN + a) * 2; if (shore[k] !== p0 || (p0 && shore[k + 1] !== s0)) { same = false; break; } }
    C[j * SEG + i] = same ? 0 : 1;
  }
}
// the elevation grid's own ground at (u, v) in grid cells, on the triangles it is drawn with (each cell is split along its
// (i+1, j)–(i, j+1) diagonal)
function gridH(h, u, v) {
  const i = Math.min(SEG - 1, Math.floor(u)), j = Math.min(SEG - 1, Math.floor(v)), a = u - i, b = v - j, k = j * (SEG + 1) + i;
  const B = Math.max(0, h[k + 1]), C = Math.max(0, h[k + SEG + 1]);
  if (a + b <= 1) { const A = Math.max(0, h[k]); return A + a * (B - A) + b * (C - A); }
  const D = Math.max(0, h[k + SEG + 2]);
  return D + (1 - a) * (C - D) + (1 - b) * (B - D);
}
// the ground at point (i, j) of the fine grid
function shoreH(t, i, j) {
  const k = (j * SN + i) * 2, p = t.shore[k] / 255, g = p < 1 ? gridH(t.h, i / SUB, j / SUB) : 0;
  return g * (1 - p) + p * (SHORE_Y - t.shore[k + 1] / 80);
}
// a download that failed is tried again, twice, a little later each time
async function again(f) {
  for (let k = 0; ; k++) { try { return await f(); } catch (e) { if (k === 2 || /^40[34]$/.test(e.message)) throw e; await new Promise((r) => setTimeout(r, 700 * 3 ** k)); } }
}
async function fetchBitmap(url) {
  const r = await fetch(url, { mode: 'cors' });
  if (!r.ok) throw new Error(r.status);
  return createImageBitmap(await r.blob());
}
// The elevation data is a surface model in places (SRTM): in a city its ground rises into a smooth hill under every
// tall building (a 55 m mound under a 90 m tower by Shibuya station), and the streets, paving and people climb it
// up to roof height. A grey-scale opening (the lowest height within BUMP_M / 2, then the highest of those) takes out
// any mound narrower than BUMP_M (the data blurs a tower into a mound some 250 m across) and keeps slopes, valleys and broad hills as they are.
const BUMP_M = 300;
// What the opening leaves of a block wider than BUMP_M stands as a step a few metres high and a pixel wide, the roads
// and pavements climbing it square: two passes of a box blur some SMOOTH_M across make each a slope.
const SMOOTH_M = 24;
const tileLat = (z, y) => Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / 2 ** z)));
// (the two passes: groundClean.js)
// Work on a tile's ground as it arrives, a few milliseconds a frame: the tiles of a new stretch of ground come in
// together, and one after another without a break they held up the game
const turns = [];
let turning = false;
function takeTurns() {
  const end = performance.now() + 5;
  while (turns.length && performance.now() < end) { const [f, ok, no] = turns.shift(); try { ok(f()); } catch (e) { no(e); } }
  if (turns.length) setTimeout(takeTurns, 8); else turning = false;
}
function inTurn(f) {
  return new Promise((ok, no) => { turns.push([f, ok, no]); if (!turning) { turning = true; setTimeout(takeTurns, 0); } });
}
// The raw heights of one elevation tile (256 x 256), fetched and decoded once and kept for its neighbours
const DEM = new Map();
function demRaw(z, x, y) {
  const n = 2 ** z;
  if (y < 0 || y >= n) return Promise.resolve(null);
  x = ((x % n) + n) % n;
  const key = `${z}/${x}/${y}`;
  let p = DEM.get(key);
  if (!p) {
    p = again(() => fetchBitmap(TERRAIN(z, x, y))).then((bmp) => inTurn(() => {
      hg.drawImage(bmp, 0, 0);
      const d = hg.getImageData(0, 0, 256, 256).data, H = new Float32Array(256 * 256);
      for (let k = 0; k < H.length; k++) H[k] = d[k * 4] * 256 + d[k * 4 + 1] + d[k * 4 + 2] / 256 - 32768;
      return H;
    })).catch(() => { DEM.delete(key); return null; }); // (asked for afresh the next time)
    DEM.set(key, p);
    if (DEM.size > 160) DEM.delete(DEM.keys().next().value); // (the oldest)
  } else { DEM.delete(key); DEM.set(key, p); }
  return p;
}
// A tile's ground, cleaned as above. The cleaning reaches 2 r + 4 s pixels, so it runs on the tile with that much of
// its eight neighbours round it: done tile by tile with the window cut short at the tile's own edge, the two sides
// of every tile seam came out metres apart, a straight cliff across the streets. The grid's points are then taken at
// the tile's true edges, so neighbours read the same heights there.
async function tileGround(z, x, y) {
  const C = await demRaw(z, x, y);
  if (!C) throw new Error('no dem');
  const mpp = 40075016 * Math.cos(tileLat(z, y)) / 2 ** z / 256; // metres per pixel
  const r = z >= 11 ? Math.round(BUMP_M / 2 / mpp) : 0, s = z >= 13 ? Math.round(SMOOTH_M / 2 / mpp) : 0;
  const nb = await Promise.all([-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => (dx || dy ? demRaw(z, x + dx, y + dy) : C))));
  return inTurn(() => cleanGround(C, nb, r, s));
}
function cleanGround(C, nb, r, s) {
  const P = r || s ? 2 * r + 4 * s + 2 : 1, M = 256 + 2 * P, G = new Float32Array(M * M);
  for (let gy = 0; gy < M; gy++) for (let gx = 0; gx < M; gx++) {
    const px = gx - P, py = gy - P, tx = px < 0 ? -1 : px > 255 ? 1 : 0, ty = py < 0 ? -1 : py > 255 ? 1 : 0;
    const T = nb[(ty + 1) * 3 + tx + 1];
    G[gy * M + gx] = T ? T[(py - ty * 256) * 256 + (px - tx * 256)] : C[Math.min(255, Math.max(0, py)) * 256 + Math.min(255, Math.max(0, px))];
  }
  dropTowers(G, M, r);
  smoothSteps(G, M, s);
  const h = new Float32Array((SEG + 1) * (SEG + 1));
  for (let j = 0; j <= SEG; j++) for (let i = 0; i <= SEG; i++) {
    // (the tile's edge lies between its last pixel and its neighbour's first: pixel centres are at k + 0.5)
    const X = (i / SEG) * 256 - 0.5 + P, Y = (j / SEG) * 256 - 0.5 + P, i0 = Math.floor(X), j0 = Math.floor(Y), a = X - i0, b = Y - j0;
    const g = (ii, jj) => G[Math.min(M - 1, Math.max(0, jj)) * M + Math.min(M - 1, Math.max(0, ii))];
    h[j * (SEG + 1) + i] = (g(i0, j0) * (1 - a) + g(i0 + 1, j0) * a) * (1 - b) + (g(i0, j0 + 1) * (1 - a) + g(i0 + 1, j0 + 1) * a) * b;
  }
  return h;
}
const hc = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(256, 256) : Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
const hg = hc.getContext('2d', { willReadFrequently: true });
const cc = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(64, 64) : Object.assign(document.createElement('canvas'), { width: 64, height: 64 });
const cg = cc.getContext('2d', { willReadFrequently: true }); // (the imagery's colour, for the vegetation: groundColor)
async function loadTile(t) {
  inflight++;
  const tz = Math.min(t.z, 14); // terrain tiles stop at z15; z14 is plenty
  const img = t.tex ? null : fetchBitmap(IMAGERY(t.z, t.x, t.y)).then((bmp) => {
    const tex = new THREE.Texture(bmp);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    if (lean()) tex.onUpdate = () => { tex.onUpdate = null; bmp.close?.(); };
    tex.needsUpdate = true;
    t.tex = tex;
  }).catch(() => {});
  const dem = tileGround(tz, t.x >> (t.z - tz), t.y >> (t.z - tz)).then((h) => { t.h = h; FINEST = new Map(); }).catch(() => {});
  await Promise.all([img, dem]);
  t.loaded = true;
  t.version = (t.version || 0) + 1;
  inflight--;
  // (no heights: the ground there would lie on a far coarser tile's for good, off the streets. Once more in a while)
  if (!t.h && (t.tries = (t.tries || 0) + 1) < 6) setTimeout(() => { if (CACHE.get(t.key) === t && !t.h) queue.push(t); }, 4000 * t.tries);
}
function pump() {
  queue.sort((a, b) => b.prio - a.prio);
  while (inflight < 8 && queue.length) {
    const t = queue.shift();
    if (t.wanted) loadTile(t);
    else CACHE.delete(t.key);
  }
  const most = lean() ? 48 : 420, spare = lean() ? 6 : 40; // (the tiles you have passed over: each its photo and heights)
  if (CACHE.size > most) {
    const old = [...CACHE.values()].filter((t) => !t.wanted && t.loaded).sort((a, b) => a.used - b.used);
    for (const t of old.slice(0, CACHE.size - most + spare)) { t.tex?.dispose(); CACHE.delete(t.key); }
    FINEST = new Map();
  }
}

// Cumulus field shared by the cloud layers and the shadows they cast on the ground. m = metres in
// a frame that drifts with the wind; cov = today's real cloud cover there (0..1).
const CLOUD_LIB = /* glsl */ `
${NOISE}
float cloudN(vec2 m){ return fbm(vec3(m / 5200.0, 0.0)) * 0.62 + fbm(vec3(m / 1400.0, 3.1)) * 0.28 + noise(vec3(m / 380.0, 7.7)) * 0.1; }
// lift > 0 keeps only the thickest cores (upper layers: the clouds narrow toward their tops)
float cloudA(float n, float cov, float lift){
  float th = 0.68 - 0.5 * cov + lift;
  return smoothstep(th, th + 0.06, n) * smoothstep(0.03, 0.18, cov);
}
// live weather (src/render/liveWeather.js): a 5 x 5 grid around you, R precip, G snow, B thunder,
// A cloud cover; wind drift integrated on the CPU; up to four tropical cyclones in scene metres
uniform vec2 uWindOff; uniform sampler2D uWx; uniform vec4 uWxBox; uniform float uWxOn;
uniform vec4 uStorms[4]; uniform float uFlash;
vec4 wxAt(float lat, float lon){
  vec2 uv = vec2(((lon - uWxBox.y) / uWxBox.w + 0.5) / 5.0, ((lat - uWxBox.x) / uWxBox.z + 0.5) / 5.0);
  // soft round fade toward the edge of the grid (~100 km from you): no square edges in the sky
  return texture2D(uWx, clamp(uv, 0.0, 1.0)) * uWxOn * (1.0 - smoothstep(0.3, 0.5, length(uv - 0.5)));
}
float wxRain(vec4 wx){ return wx.r * 6.375; } // mm/h
// cloud cover here: the satellite map, firmed up by the live model where it's raining or overcast,
// and swirled into spiral rain bands around any cyclone (with its clear eye)
float coverAt(vec2 p, float sat, vec4 wx){
  float cov = mix(sat, max(sat, wx.a), uWxOn * 0.7);
  cov = max(cov, smoothstep(0.1, 3.0, wxRain(wx)) * 0.95);
  for (int i = 0; i < 4; i++) {
    vec4 s = uStorms[i];
    if (s.w <= 0.0) continue;
    vec2 q = p - s.xy;
    float r = length(q);
    if (r > s.z) continue;
    float th = atan(q.y, q.x);
    float arm = 0.5 + 0.5 * sin(2.0 * th - 2.6 * log(r / 15000.0 + 1.0));
    float band = 1.0 - smoothstep(s.z * 0.3, s.z, r);
    float eye = smoothstep(12000.0, 32000.0, r);
    cov = max(cov, band * mix(0.45, 1.0, arm) * s.w) * mix(1.0, eye, s.w);
  }
  return cov;
}
`;

// ---------------------------------------------------------------- terrain material
const TERRAIN_VERT = /* glsl */ `
attribute vec2 aMerc; attribute vec2 aGeo; attribute float aWater;
uniform vec3 uCam;
varying vec2 vUv; varying vec2 vMerc; varying vec2 vGeo; varying float vWater; varying vec3 vN; varying vec3 vW; varying float vDist;
#include <shadowmap_pars_vertex>
void main(){
  vec3 p = position;
  vec2 d = p.xz - uCam.xz;
  float dd = dot(d, d);
  p.y -= dd / (2.0 * 6371000.0); // planetary curvature, relative to the camera
  vUv = uv; vMerc = aMerc; vGeo = aGeo; vWater = aWater; vN = normal; vW = p;
  vDist = sqrt(dd + (p.y - uCam.y) * (p.y - uCam.y));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    vDirectionalShadowCoord[0] = directionalShadowMatrix[0] * vec4(position + normal * directionalLightShadows[0].shadowNormalBias, 1.0);
  #endif
}`;
const TERRAIN_FRAG = /* glsl */ `
#define PI2 6.283185307179586
#include <packing>
#include <shadowmap_pars_fragment>
uniform sampler2D uCover; uniform vec4 uUrbanXf; uniform vec3 uSunTint; uniform vec2 uClime;
uniform sampler2D uMap; uniform sampler2D uGlobal; uniform sampler2D uLights; uniform float uHasMap; uniform vec3 uMapXf;
uniform sampler2D uRailCut; uniform vec4 uRailCutR; uniform vec4 uHole; uniform vec4 uZoneM; uniform vec4 uCutM; uniform vec4 uTrench; uniform vec4 uTrenchP[80]; uniform int uTrenchN; uniform vec3 uSun; uniform float uDay; uniform vec3 uCam; uniform vec3 uFog; uniform float uFogK; uniform vec3 uSky;
uniform float uTime; uniform sampler2D uClouds; uniform vec2 uOffset; uniform float uStreet;
uniform sampler2D uUrban; uniform vec4 uUrbanRect; uniform sampler2D uWaterM; uniform vec4 uWaterRect; uniform float uWaterCut; uniform vec4 uWaterXf;
${AIR_GLSL}
${WATER_U}
${WATER_LIT}
float erfcish(float z){ return exp(-0.717 * z - 0.416 * z * z); } // the share of a bell curve beyond z (x 2)
float tHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float tNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(tHash(i), tHash(i + vec2(1.0, 0.0)), f.x), mix(tHash(i + vec2(0.0, 1.0)), tHash(i + vec2(1.0, 1.0)), f.x), f.y); }
${CLOUD_LIB}
varying vec2 vUv; varying vec2 vMerc; varying vec2 vGeo; varying float vWater; varying vec3 vN; varying vec3 vW; varying float vDist;
void main(){
  if (vMerc.x > uHole.x && vMerc.x < uHole.z && vMerc.y > uHole.y && vMerc.y < uHole.w) discard; // a finer level draws here
  if (vW.x > uZoneM.x && vW.x < uZoneM.z && vW.z > uZoneM.y && vW.z < uZoneM.w) discard; // a PLATEAU zone's own ground draws here
  if (vW.x > uCutM.x && vW.x < uCutM.z && vW.z > uCutM.y && vW.z < uCutM.w) discard; // and its expressway's open cut
  if (uRailCutR.w > 0.5) { vec2 q = (vW.xz - uRailCutR.xy) / uRailCutR.z; if (q.x > 0.0 && q.y > 0.0 && q.x < 1.0 && q.y < 1.0) { float c = texture2D(uRailCut, q).r; if (c > 0.5 || (c > 0.2 && abs(normalize(cross(dFdx(vW), dFdy(vW))).y) < 0.2)) discard; } } // (over a road's tunnel only what hangs from the ground tiles' edges: it stood right across the tube.) // and a railway's cutting (railCuts.js)
  if (uTrenchN > 0) { // and a highway's trench (roadCut.js): pieces between two walls, in its own frame
    vec2 q = vW.xz - uTrench.xy; vec2 t = vec2(q.x * uTrench.z + q.y * uTrench.w, q.x * uTrench.w - q.y * uTrench.z);
    if (abs(t.x) < 900.0 && abs(t.y) < 160.0) for (int i = 0; i < 40; i++) {
      if (i >= uTrenchN) break;
      vec4 a = uTrenchP[i * 2], b = uTrenchP[i * 2 + 1];
      if (t.x >= a.x && t.x < a.y) { float k = (t.x - a.x) / (a.y - a.x); if (t.y > mix(a.z, a.w, k) && t.y < mix(b.x, b.y, k)) discard; }
    }
  }
  // the OSM water areas round you (rivers, docks and lakes the elevation data is too coarse to show) are water too
  float wat = vWater, osmWat = 0.0, wShore = 90.0, wetSand = 0.0, bed = 0.0;
  // (looked up through the tile's own coordinates: the whole world's in one float is only good to a couple of metres)
  if (uWaterRect.w > 0.5) { vec2 wq = uWaterXf.xy + vUv * uWaterXf.z; if (wq.x > 0.0 && wq.y > 0.0 && wq.x < 1.0 && wq.y < 1.0) {
    vec4 wm = texture2D(uWaterM, wq);
    osmWat = step(0.5, wm.r); wat = wm.a > 0.5 ? osmWat : wat; // (where the map has the ground, it decides)
    if (osmWat > 0.5) {
      wShore = wm.g * 127.5;
      // the water with waves draws here (water/earthWater.js); the ground goes on a little way under the sea's edge
      vec2 off = vW.xz - uCam.xz;
      // (what a wave's trough or the backwash bares there is the bed, not more water: drawn as sea it mirrored the sky, and
      // looked like a gap along the shore)
      if (length(off) < uWaterCut) { if (wm.b > 0.9 && wShore < 5.0 && vW.y + dot(off, off) / 12742000.0 < 0.22) { bed = 1.0; wat = 0.0; wetSand = 1.0; } else discard; }
    } else wetSand = smoothstep(0.03, 0.3, wm.r) * smoothstep(0.75, 0.95, wm.b);
  } }
  vec3 albedo = uHasMap > 0.5 ? texture2D(uMap, uMapXf.xy + vUv * uMapXf.z).rgb : texture2D(uGlobal, vec2(fract(vGeo.y / 360.0 + 0.5), 0.5 + vGeo.x / 180.0)).rgb;
  // down in the streets, the satellite photo under the city is redrawn in the street palette: green stays
  // green (parks, gardens), everything else becomes pale paving, so it sits with the drawn buildings and roads.
  // Only where it is built up (the OSM layer's city mask): open country, mountains and coasts get natural ground
  float kSt = 0.0, slabs = 0.0;
  if (uStreet > 0.0) {
    float k = uStreet * (1.0 - smoothstep(700.0, 2600.0, vDist)) * (1.0 - wat);
    float g = albedo.g - max(albedo.r, albedo.b);
    float lum = dot(albedo, vec3(0.3, 0.59, 0.11));
    vec2 uq = uUrbanXf.xy + vUv * uUrbanXf.z, urb = vec2(0.0); vec4 cov = vec4(0.0);
    if (uUrbanRect.w > 0.5 && uq.x > 0.0 && uq.y > 0.0 && uq.x < 1.0 && uq.y < 1.0) { urb = texture2D(uUrban, uq).rg; urb.r = smoothstep(0.15, 0.6, urb.r); cov = smoothstep(0.3, 0.7, texture2D(uCover, uq)); }
    // natural ground, in the street's flat anime palette: grass where the photo is green, bare earth where it is
    // brown, rock on steep or grey ground, snow where it is white; mottled close up (clumps, patches, stones)
    vec3 Nn = normalize(vN);
    float steep = smoothstep(0.62, 0.86, 1.0 - Nn.y);
    // (winter lawns and dry meadows are barely green in the photo: anything not clearly brown or grey reads as grass)
    float green = smoothstep(-0.035, 0.02, g) * smoothstep(0.09, 0.03, albedo.r - albedo.b);
    // (the photo sees roofs and yards in a town, not its ground: there it's what grows in that climate, uClime.x. Never
    // on sand)
    green = max(mix(green, max(green, uClime.x), urb.r) * (1.0 - cov.g), max(cov.r, cov.b));
    green *= 1.0 - smoothstep(1.15, 1.4, vW.y / uClime.y) * (1.0 - cov.r); // (bare rock above the last alpine meadows)
    // snow is white with no warmth in it, and only high or far north enough (uClime.y): a bright beach and the Sahara
    // aren't snow, though the photo has them as pale
    float warmth = (albedo.r - albedo.b) / max(lum, 0.05), pale = smoothstep(0.42, 0.7, lum) * (1.0 - green);
    float snow = max(pale * smoothstep(0.22, 0.08, warmth) * smoothstep(0.55, 0.85, vW.y / uClime.y) * (1.0 - urb.r), cov.a);
    float m1 = 0.6 * tNoise(vW.xz / 9.0) + 0.4 * tNoise(vW.xz / 3.7), m2 = tNoise(vW.xz / 1.3), m3 = tNoise(vW.xz / 31.0);
    float nFade = 1.0 - smoothstep(60.0, 420.0, vDist), cFade = 1.0 - smoothstep(12.0, 45.0, vDist);
    float tuft = cFade > 0.0 ? tNoise(vW.xz / 0.42) * 0.6 + tNoise(vW.xz / 0.13) * 0.4 - 0.5 : 0.0;
    vec3 grassC = mix(vec3(0.16, 0.265, 0.075), vec3(0.27, 0.38, 0.12), clamp((lum * 3.2 + (m3 - 0.5) * 0.5) * (1.0 - 0.6 * cov.b), 0.0, 1.0));
    grassC = mix(vec3(0.36, 0.33, 0.16) * (0.75 + 0.5 * lum), grassC, clamp(0.35 + 0.65 * uClime.x + 0.6 * cov.r, 0.0, 1.0)); // (dry country's scrub is olive and straw; its watered lawns aren't)
    grassC *= 1.0 + nFade * (0.16 * (m1 - 0.5) + 0.08 * (m2 - 0.5)) + cFade * 0.45 * tuft;
    // bare ground keeps the place's own hue (red Utah, the orange of the Sahara, grey lava), in the palette's lightness
    vec3 hue = clamp(albedo / max(lum, 0.03), vec3(0.35), vec3(1.9));
    float el = mix(0.27, 0.5, clamp(lum * 1.9, 0.0, 1.0));
    vec3 earthC = el * mix(vec3(1.18, 0.97, 0.72), hue, 0.5) * (1.0 + nFade * 0.1 * (m1 - 0.5) + cFade * 0.1 * tuft);
    vec3 rockC = mix(0.26, 0.46, clamp(lum * 2.0 + (m3 - 0.5) * 0.4, 0.0, 1.0)) * mix(vec3(1.03, 1.0, 0.95), hue, 0.55);
    rockC *= 1.0 - nFade * 0.14 * smoothstep(0.66, 0.76, m2); // loose stones
    // (wind ripples on sand, close to)
    vec3 sandC = vec3(0.55, 0.47, 0.34) * (0.94 + 0.1 * m1) * (1.0 + cFade * 0.07 * sin(vW.x * 5.0 + vW.z * 9.0 + 7.0 * tNoise(vW.xz / 2.1)) + cFade * 0.08 * tuft);
    vec3 nat = mix(earthC, grassC, green);
    nat = mix(nat, rockC, max(steep, smoothstep(0.08, 0.0, abs(albedo.r - albedo.b)) * (1.0 - green) * 0.6) * (1.0 - cov.g));
    nat = mix(nat, sandC, cov.g);
    nat = mix(nat, vec3(0.8, 0.84, 0.9) * (0.95 + 0.05 * m1), snow);
    // (as pale as the drawn pavements: the leftover ground between roads must read as more pavement, not holes)
    vec3 pave = vec3(0.33, 0.31, 0.27) * (0.94 + 0.12 * clamp(lum * 3.0, 0.0, 1.0));
    // plaza paving close up: 1.2 m slabs in a running bond, each a touch lighter or darker, with dark joints
    vec2 tq = vW.xz / vec2(1.2, 0.6);
    tq.x += 0.5 * mod(floor(tq.y), 2.0);
    vec2 tc = floor(tq), tf = fract(tq), tw = fwidth(tq);
    float tFade = 1.0 - smoothstep(0.15, 0.5, max(tw.x, tw.y));
    float tj = max(1.0 - smoothstep(0.0, 0.04 + tw.x, min(tf.x, 1.0 - tf.x)), 1.0 - smoothstep(0.0, 0.07 + tw.y, min(tf.y, 1.0 - tf.y)));
    float th = fract(sin(dot(tc, vec2(12.9898, 78.233))) * 43758.5453);
    pave *= 1.0 + tFade * (0.1 * (th - 0.5) - 0.24 * tj);
    // paved only where the houses stand close (urb.g), and not over what the map or the photo has as green, or sand
    float paved = urb.r * smoothstep(0.35, 0.65, urb.g) * (1.0 - max(max(cov.r, cov.b), cov.g)) * (1.0 - smoothstep(0.006, 0.026, g)) * (1.0 - steep);
    nat = mix(nat, pave, paved);
    albedo = mix(albedo, mix(nat, vec3(0.3, 0.27, 0.2), bed * 0.8), k);
    kSt = k; slabs = k * paved;
  }
  albedo *= 1.0 - 0.38 * wetSand; // the beach, where the last wave ran up
  vec3 N = normalize(vN), L = normalize(uSun);
  float ndl = max(dot(N, L), 0.0);
  vec3 col = albedo * (vec3(1.0, 0.96, 0.9) * ndl * 1.25 * uDay + uSky * (0.35 * uDay) + vec3(0.025, 0.03, 0.045));
  // down in the streets lit just as they are (osmShaders.js toonRamp: the same sun, fill and cast shadows), so grass, plaza
  // and pavement are one ground; a slope is lighter or darker than the flat as it leans to the sun or away
  if (kSt > 0.0) {
    float rx = L.y * 0.5 + 0.5, flatL = 0.1 + 0.76 * smoothstep(0.49, 0.57, rx) + 0.14 * smoothstep(0.57, 0.8, rx);
    float s = flatL * smoothstep(0.0, clamp(L.y, 0.02, 0.1), ndl) * clamp(0.45 + 0.55 * ndl / max(L.y, 0.05), 0.0, 1.2);
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
      if (vDist < 420.0) s *= getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, directionalLightShadows[0].shadowIntensity, directionalLightShadows[0].shadowBias, directionalLightShadows[0].shadowRadius, vDirectionalShadowCoord[0]);
    #endif
    col = mix(col, albedo * (s * uSunCol * 0.955 * uSunTint + fillLight(uAmb, vW, vec3(0.0, 1.0, 0.0))), kSt);
  }
  // night side: real city lights (NASA Black Marble via the 2k Earth night map)
  vec3 lights = texture2D(uLights, vec2(fract(vGeo.y / 360.0 + 0.5), 0.5 + vGeo.x / 180.0)).rgb;
  // (down in the streets the real lamps and windows light the ground instead: the 1 km satellite glow would
  // paint whole blocks flat orange)
  col += lights * lights * vec3(1.0, 0.75, 0.45) * (1.0 - uDay) * (1.0 - wat) * (1.0 - smoothstep(0.0, 0.4, kSt));
  if (wat > 0.5) {
    // the sea beyond the drawn water: the same light on the same small waves, the big ones only as roughness. From high
    // up its colour is the satellite's own (reefs, silt, the deep)
    vec3 V = normalize(uCam - vW);
    vec4 det = wDetail(vW.xz, 0.9);
    vec3 body = waterBody(0.12 + wShore * 0.11, 0.0) * wLight();
    body = mix(body, albedo * wLight() * 1.1, 0.75 * smoothstep(3000.0, 15000.0, vDist));
    float caps = 0.5 * erfcish(uCap) * (0.5 + wNoise(vW.xz / 60.0));
    col = waterLit(V, det.xy, det.z + uVarW, body, clamp(caps, 0.0, 0.3), vec4(0.0));
  }
  // cloud shadows: follow the ray toward the Sun up to the middle of the cumulus deck
  if (L.y > 0.04 && uDay > 0.05 && vDist < 90000.0) {
    vec3 sp = vW + L * ((${CLOUD_BASE + 380}.0 - vW.y) / L.y);
    vec2 sg = vec2(fract(vGeo.y / 360.0 + 0.5), 0.5 + vGeo.x / 180.0);
    vec4 wx = wxAt(vGeo.x, vGeo.y);
    float sc = coverAt(sp.xz, texture2D(uClouds, sg).r, wx);
    float sh = cloudA(cloudN(sp.xz + uOffset - uWindOff), sc, 0.02);
    // under rain clouds the whole landscape goes grey, not just the shadow patches
    sh = max(sh, smoothstep(0.3, 6.0, wxRain(wx)) * 0.8);
    col *= 1.0 - 0.38 * sh * uDay * (1.0 - smoothstep(60000.0, 90000.0, vDist)) * mix(1.0, smoothstep(4000.0, 9000.0, vDist), wat); // (the water near you has none: no seam)
  }
  col += albedo * uFlash * 0.9; // lightning lights up the ground
  // seen from high up, today's real cloud cover lies over the distant ground
  // (with any live cyclone spiral, so a hurricane reads from high altitude too)
  float cov = coverAt(vW.xz, texture2D(uClouds, vec2(fract(vGeo.y / 360.0 + 0.5), 0.5 + vGeo.x / 180.0)).r, vec4(0.0));
  float farC = smoothstep(90000.0, 160000.0, vDist);
  col = mix(col, vec3(0.88) * (max(uSun.y, 0.0) * 0.75 * uDay + 0.16 * uDay + 0.02), cov * farC * 0.92);
  gl_FragColor = vec4(haze(col, uFog, uFogK, vW, vDist), slabs > 0.5 ? 2.6 : 1.0); // (alpha over 2: hard ground that mirrors the street when wet, see InkShader)
}`;

// ---------------------------------------------------------------- sky
// Cloud deck ~2.2 km up: where real satellite cover says "cloudy", fractal noise fills in the
// shapes; clear skies stay clear. Noise runs in absolute metres so it doesn't jump on recentring.
const CLOUD_VERT = /* glsl */ `
uniform vec3 uCam;
varying vec3 vW; varying float vDist;
void main(){
  vec4 w = modelMatrix * vec4(position, 1.0);
  vec2 d = w.xz - uCam.xz;
  w.y -= dot(d, d) / (2.0 * 6371000.0);
  vW = w.xyz;
  vDist = distance(w.xyz, uCam);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
// Three stacked sheets (base / middle / tops) give the deck real thickness and parallax.
const CLOUD_FRAG = /* glsl */ `
uniform sampler2D uClouds; uniform vec2 uOrigin; uniform vec2 uOffset; uniform vec3 uSun; uniform float uDay;
uniform vec3 uFog; uniform float uFogK; uniform float uTime; uniform vec3 uCam; uniform float uLayer; uniform float uLowSky;
varying vec3 vW; varying float vDist;
${CLOUD_LIB}
void main(){
  float lat = uOrigin.x + (-vW.z / 6371000.0) * 57.29578;
  float lon = uOrigin.y + (vW.x / (6371000.0 * cos(uOrigin.x * 0.0174533))) * 57.29578;
  vec4 wx = wxAt(lat, lon);
  float cov = coverAt(vW.xz, texture2D(uClouds, vec2(fract(lon / 360.0 + 0.5), 0.5 + lat / 180.0)).r, wx);
  vec2 m = vW.xz + uOffset - uWindOff; // drifting with the real wind
  float n = cloudN(m);
  float lift = uLayer * 0.055 - wx.b * 0.05; // thunderstorms tower: the upper sheets fill in
  float a = cloudA(n, cov, lift);
  a *= 1.0 - smoothstep(110000.0, 160000.0, vDist);
  a *= 1.0 - uLowSky; // street level: the sky dome raymarches these clouds properly
  // a flat sheet seen edge-on (from a mountainside near its height) reads as a solid slab, not a cloud
  a *= smoothstep(0.015, 0.09, abs(normalize(vW - uCam).y));
  if (a < 0.01) discard;
  vec3 L = normalize(uSun);
  // self-shadowing: if the cloud is thicker a little way toward the Sun, this side faces away
  vec2 toSun = normalize(L.xz + vec2(1e-4)) * 900.0;
  float occl = cloudN(m + toSun) - n;
  float lit = clamp(0.7 - occl * 4.5 + uLayer * 0.18 + (n - 0.6) * 1.2, 0.15, 1.0);
  vec3 col = mix(vec3(0.42, 0.47, 0.56), vec3(1.0, 0.985, 0.96), lit);
  // dense cores are brighter on top; seen from underneath, the bases sit in their own shade
  float below = step(uCam.y, vW.y);
  col *= mix(1.0, 0.62 + 0.18 * uLayer, below);
  // rain-laden clouds are dark and heavy; lightning lights a storm up from inside
  col *= 1.0 - 0.55 * smoothstep(0.3, 8.0, wxRain(wx)) * (1.0 - uLayer * 0.25);
  // silver lining: thin edges blaze when you look toward the Sun
  vec3 V = normalize(vW - uCam);
  float fwd = pow(max(dot(V, L), 0.0), 10.0);
  col += vec3(1.0, 0.9, 0.72) * fwd * (1.0 - a) * 1.6;
  // low sun warms the clouds, night darkens them
  col *= mix(vec3(1.0, 0.6, 0.38), vec3(1.0), smoothstep(0.0, 0.3, L.y));
  col *= (smoothstep(-0.05, 0.3, L.y) * 0.95 + 0.1) * uDay + 0.015; // sunlit cloud is the brightest thing in view
  col += vec3(0.85, 0.88, 1.0) * uFlash * (0.4 + 0.6 * wx.b) * (0.6 + 0.6 * n);
  col = mix(col, uFog, clamp(1.0 - exp(-vDist * uFogK), 0.0, 1.0));
  gl_FragColor = vec4(col, a * (uLayer < 0.5 ? 0.85 : 0.92));
}`;
// High, thin cirrus streaks ~9.5 km up, combed out by the jet stream.
const CIRRUS_FRAG = /* glsl */ `
uniform sampler2D uClouds; uniform vec2 uOrigin; uniform vec2 uOffset; uniform vec3 uSun; uniform float uDay;
uniform vec3 uFog; uniform float uFogK; uniform float uTime; uniform vec3 uCam;
varying vec3 vW; varying float vDist;
${NOISE}
void main(){
  float lat = uOrigin.x + (-vW.z / 6371000.0) * 57.29578;
  float lon = uOrigin.y + (vW.x / (6371000.0 * cos(uOrigin.x * 0.0174533))) * 57.29578;
  float cov = texture2D(uClouds, vec2(fract(lon / 360.0 + 0.5), 0.5 + lat / 180.0)).r;
  vec2 m = vW.xz + uOffset + vec2(uTime * 35.0, uTime * 6.0);
  mat2 r = mat2(0.88, 0.47, -0.47, 0.88);
  vec2 q = r * m;
  float n = fbm(vec3(q.x / 16000.0, q.y / 2600.0, 5.0)) * 0.7 + noise(vec3(q.x / 3000.0, q.y / 500.0, 9.0)) * 0.3;
  float a = smoothstep(0.56, 0.82, n) * smoothstep(0.05, 0.5, cov + 0.15) * 0.42;
  a *= 1.0 - smoothstep(100000.0, 160000.0, vDist);
  if (a < 0.01) discard;
  vec3 L = normalize(uSun);
  vec3 V = normalize(vW - uCam);
  vec3 col = vec3(1.0, 0.99, 0.97) * ((max(L.y, 0.0) * 0.8 + 0.25) * uDay + 0.015);
  col *= mix(vec3(1.0, 0.65, 0.45), vec3(1.0), smoothstep(0.0, 0.25, L.y));
  col += vec3(1.0, 0.92, 0.8) * pow(max(dot(V, L), 0.0), 12.0) * 0.8 * uDay;
  col = mix(col, uFog, clamp(1.0 - exp(-vDist * uFogK * 0.4), 0.0, 1.0));
  gl_FragColor = vec4(col, a);
}`;

// forced weather for art review (see updateWeather): the same shape sampleLocal() returns
const WX_FORCE = {
  clear: { code: 0, text: 'Clear sky', mmh: 0, snow: false, thunder: false, temp: 22, cloud: 8, wind: 3, windFrom: 250, gust: 6, vis: 40000 },
  overcast: { code: 3, text: 'Overcast', mmh: 0, snow: false, thunder: false, temp: 14, cloud: 96, wind: 5, windFrom: 250, gust: 9, vis: 14000 },
  storm: { code: 95, text: 'Thunderstorm', mmh: 6, snow: false, thunder: true, temp: 11, cloud: 100, wind: 19, windFrom: 230, gust: 29, vis: 6000 },
  rain: { code: 63, text: 'Moderate rain', mmh: 2.5, snow: false, thunder: false, temp: 12, cloud: 100, wind: 7, windFrom: 230, gust: 14, vis: 5000 },
};

// light colours (street-level look vs the default)
const _SUN_HI = new THREE.Color(0xfff4e6), _SUN_T = new THREE.Color();
const _HEMI_SKY = new THREE.Color(0x8fb6ff);
const _HEMI_GND = new THREE.Color(0x2a2a28), _HEMI_GND_ST = new THREE.Color(0x6a5446);
const _C1 = new THREE.Color(), _C2 = new THREE.Color();

export class EarthView {
  constructor(app) {
    this.app = app;
    this.scene = new THREE.Scene();
    this.scene.matrixAutoUpdate = false; // (it never moves; put together anew each frame, it made all that is in it do the same: liveMatrices.js)
    this.camera = new THREE.PerspectiveCamera(62, 1, 1, 2e6);
    this.stars = makeSky({ mw: 0.16 });
    this.scene.add(this.stars);
    skipHidden(this.scene);
    this.flat = flatScene(app.renderer, this.scene);
    this.scene.onBeforeRender = (r, s, cam) => { sortKit(cam, r, this.app.quality, this.sunCasts, this.app.ease); this.flat.begin(cam); }; // (the street furniture, for the very picture about to be drawn)
    whenMade((o) => this.madeReady(o));
    this.airU = airUniforms(); // one set for the sky, the ground and every street material
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(8500, 48, 24), new THREE.ShaderMaterial({
      uniforms: {
        uSun: { value: new THREE.Vector3(0, 1, 0) }, uAlt: { value: 0 }, uDay: { value: 1 },
        uLow: { value: 0 }, uFlat: { value: 0 }, uCov: { value: 0.35 }, uTime: { value: 0 }, uAgl: { value: 0 }, uUnder: { value: 0 }, uSteps: { value: 20 }, uCloudP: { value: new THREE.Vector2() }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uTwi: { value: 0 }, uCity: { value: 0 },
        uHazeC: { value: new THREE.Color() }, uGlowN: { value: new THREE.Color() }, ...this.airU,
      },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      // drawn in the opaque pass (before terrain) but still alpha-blended over the stars
      fragmentShader: SKY_FRAG, side: THREE.BackSide, transparent: false, depthWrite: false, depthTest: false,
      blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    }));
    this.skyDome.renderOrder = -8;
    this.scene.add(this.skyDome);
    this.sunSprite = glowSprite(0xfff2d8, 420, 3);
    this.scene.add(this.sunSprite);
    this.sun = new THREE.DirectionalLight(0xfff4e6, 3);
    // crisp cel shadows around you when you're down in the streets (buildings, props, people, cars): streetShadows.js
    this.sun.shadow = this.flat.shadow = new StreetShadow(this.app.quality, this.sun, this.app.set?.shadow);
    this.sun.castShadow = true; // (for good: whether it does is part of every shader. Under cloud and at night its shadows weigh nothing and are not drawn)
    this.sunCasts = false;
    this.groundShade = new GroundShade(this.scene);
    this.scene.add(this.sun.target);
    this.hemi = new THREE.HemisphereLight(0x8fb6ff, 0x2a2a28, 0.5);
    this.streetAmb = new THREE.Color(); this.streetRim = 0.8;
    this.look = { exposure: 1.05, bloomT: 0.97, bloomS: 0.5, warm: 1 }; // read by the post passes (main.js)
    this.scene.add(this.sun, this.hemi);

    this.plasma = glowSprite(0xff7a30, 16, 2);
    this.plasma.material.opacity = 0;
    this.plasma.position.set(0, -0.3, 2.6);
    this.setCraft(app.state.craft);

    // cloud layers: base, middle and tops of the cumulus deck, plus high cirrus. They share one set
    // of uniforms (each layer adds its own uLayer); cloudOffset also drives the ground shadows.
    this.cloudOffset = new THREE.Vector2();
    // live weather shared by clouds and terrain (see CLOUD_LIB)
    this.windOff = new THREE.Vector2();
    this.wxU = {
      uWindOff: { value: this.windOff }, uWx: { value: live.tex }, uWxBox: { value: live.box }, uWxOn: { value: 0 },
      uStorms: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uFlash: { value: 0 },
    };
    this.cloudU = {
      uClouds: { value: weather.texture }, uCam: { value: new THREE.Vector3() }, uOrigin: { value: new THREE.Vector2() }, uOffset: { value: this.cloudOffset },
      uSun: { value: new THREE.Vector3(0, 1, 0) }, uDay: { value: 1 }, uFog: { value: new THREE.Color() }, uFogK: { value: 0 }, uTime: { value: 0 },
      uLowSky: { value: 0 },
      ...this.wxU,
    };
    this.buildPrecip();
    // (squares of 8 km: each lies within three metres of the Earth's curve, a deck of 29,000 triangles had it to the decimetre)
    const deckGeo = new THREE.PlaneGeometry(330000, 330000, 40, 40).rotateX(-Math.PI / 2);
    const layer = (h, frag, extra, order) => {
      const m = new THREE.Mesh(deckGeo, new THREE.ShaderMaterial({
        uniforms: { ...this.cloudU, ...extra }, vertexShader: CLOUD_VERT, fragmentShader: frag,
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
      }));
      m.frustumCulled = false;
      m.userData.h = h;
      m.renderOrder = order;
      this.scene.add(m);
      return m;
    };
    this.cloudLayers = [
      layer(9500, CIRRUS_FRAG, {}, 2),
      ...[0, 1, 2].map((i) => layer(CLOUD_BASE + i * 380, CLOUD_FRAG, { uLayer: { value: i } }, 3 + i)),
    ];
    this.terrain = new THREE.Group();
    this.scene.add(this.terrain);
    this.meshes = new Map();
    this.levelMats = [];
    this.clime = { value: new THREE.Vector2(1, 2000) }; // how green this climate's yards and verges are 0..1, and its snow line (m)
    this.terrainUniforms = { uZone: { value: new THREE.Vector4(2, 2, 2, 2) }, uCut: { value: new THREE.Vector4(2, 2, 2, 2) }, uZoneM: { value: new THREE.Vector4(1, 1, 0, 0) }, uCutM: { value: new THREE.Vector4(1, 1, 0, 0) }, uTrench: { value: new THREE.Vector4(0, 0, 1, 0) }, uTrenchP: { value: Array.from({ length: 80 }, () => new THREE.Vector4()) }, uTrenchN: { value: 0 } }; // (shared by every level: plateau.js sets it)
    this.globalTex = planetTexture('earth');
    this.lightsTex = planetTexture('earth_night');
    this.future = new FutureEarth(this);
    // real buildings and roads (OpenStreetMap) near the ground
    this.osm = new OsmLayer(this, { project: (lat, lon, out) => project(this.origin, lat, lon, out) });
    // seas, rivers and lakes to swim in and drive boats on (the OSM water areas, with waves)
    this.water = new EarthWater(this, { project: (lat, lon, out) => project(this.origin, lat, lon, out), unproject: (x, z) => unproject(this.origin, x, z) });
    { const w = this.water.U; Object.assign(this.osm.U, { uQH: w.uSurfH, uQRef: w.uRef, uQA: w.uA, uQT: w.uT0, uQJi: w.uJi }); } // (the water's level, for the quay walls under the pavements)
    this.walk = new EarthWalk(this); // on foot
    this.drive = new EarthDrive(this); // cars and street races
    this.trainRide = this.ride = new TrainRide(this); // riding a train, or (this.ride is the one you are on) the Singapore Flyer
    this.flyerRide = new FlyerRide(this);
    this.near = (x, z, r) => this.osm.collidersNear(x, z, r); this.ground = (x, z) => this.groundAtXZ(x, z); // (for roomAt)
    this.arcade = new Arcade(this); // inside a game centre (its room is a scene of its own)
    this.air = new EarthAir(this); // light aircraft and hang gliders
    this.life = new StreetLife(this); // traffic and people on the real streets
    this.police = new Police(this); // the wanted level and the chase
    this.gps = new Gps(this); // routes along the real streets
    this.career = new Career(this); // jobs, story missions, the garage and safehouses
    this.boosts = new Boosts(() => this.app.state); // what you drank and ate, and the Mythics cards in your slots
    this.fight = new StreetFight(this); // street crews, and the katana against them
    // re-entry debris in the entry corridor, collectable for the fleet
    this.debris = new ReentryDebris(this.scene);
    this.debris.cap = SKIFF_CAP;
    this.info = { alt: 0, agl: 0, speed: 0, lat: 0, lon: 0, mach: 0, target: null, markers: [], autopilot: false, local: '', sun: { x: 0, y: 0, vis: 0 } };
    this.view = 'chase';
    this.time = 0;
  }

  setCraft(type) {
    if (this.craft) this.scene.remove(this.craft);
    this.craft = makeCraft(type);
    this.craft.add(this.plasma);
    this.scene.add(this.craft);
  }

  // Enter the atmosphere above a real point (the ground directly under you in orbit), 100 km up,
  // heading the way you were facing.
  // alt above 40 km: an orbital entry at 7.6 km/s. Lower: a drop to that height above the ground (held
  // until the terrain there has loaded), flying at a cruising 180 m/s.
  enter(lat, lon, alt = 100000, heading = 60, opts = {}) {
    this.arcade.stop();
    this.walk.stop();
    if (this.drive.active) this.drive.exit();
    if (this.ride.active) this.ride.stop();
    this.air.stop();
    this.dropAir = opts.air || null;
    this.craft.visible = true;
    this.dropWalk = !!opts.walk;
    this.dropCar = opts.car ? { type: opts.car, race: !!opts.race, t: 0 } : null;
    this.origin = { lat, lon };
    const orbital = alt >= 40000;
    this.pos = new THREE.Vector3(0, orbital ? alt : alt + 5000, 0);
    this.dropAGL = orbital ? 0 : alt;
    this.originM = { x: 0, z: 0 };
    this.yaw = heading * D2R; this.pitch = orbital ? -0.12 : 0; this.speed = orbital ? 7600 : opts.walk || opts.car || opts.air ? 0 : 180;
    this.flyPt = null;
    this.lookYaw = 0; this.lookPitch = 0;
    this.camOff = null; // snap the chase camera in behind the craft
    this.autopilot = false;
    this.target = this.target || null;
    for (const m of this.meshes.values()) { this.terrain.remove(m); m.geometry.dispose(); }
    this.meshes.clear();
    this.tileAcc = 99;
    this.debris.reset();
    this.updateGeo();
  }

  setTarget(id) {
    this.target = PLACES.find((p) => p.id === id) || stormPlaces().find((p) => p.id === id) || null;
    if (this.target) emit('toast', { text: `Nav target · ${this.target.name}`, kind: '' });
  }

  // ---------------- weather: rain / snow around the camera, lightning
  buildPrecip() {
    const n = 6000;
    this.precipSeeds = Array.from({ length: n }, () => new THREE.Vector3((Math.random() - 0.5) * PRECIP_BOX, (Math.random() - 0.5) * PRECIP_BOX * 0.7, (Math.random() - 0.5) * PRECIP_BOX));
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    this.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xb8c4d6, transparent: true, opacity: 0.4, depthWrite: false }));
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.snow = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.35, map: flakeTexture(), alphaTest: 0.02, transparent: true, opacity: 0.95, depthWrite: false }));
    // a lightning bolt: a jagged line from the cloud base to the ground, shown for a blink
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(BOLT_SEG * 6 * 3), 3));
    this.bolt = new THREE.LineSegments(bg, new THREE.LineBasicMaterial({ color: 0xe8eeff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    // GL lines are one pixel wide: a tall glow along the channel makes the bolt read from far away
    this.boltGlow = glowSprite(0xb8c6ff, 1, 1.6);
    this.boltGlow.material.depthWrite = false;
    for (const o of [this.rain, this.snow, this.bolt, this.boltGlow]) { o.frustumCulled = false; o.visible = false; o.renderOrder = 15; this.scene.add(o); }
    this.flash = 0;
    this.nextStrike = 4;
  }

  makeBolt(at) {
    const p = this.bolt.geometry.attributes.position, pts = [];
    // main channel down from the cloud base, with a couple of forks
    let x = at.x, z = at.z, y = CLOUD_BASE + 200;
    const ground = Math.max(0, this.groundAt(at) ?? 0);
    const step = (y - ground) / BOLT_SEG;
    for (let i = 0; i < BOLT_SEG; i++) {
      const nx = x + (Math.random() - 0.5) * 140, nz = z + (Math.random() - 0.5) * 140, ny = y - step;
      pts.push([x, y, z, nx, ny, nz]);
      if (Math.random() < 0.08 && pts.length < BOLT_SEG * 3) {
        let fx = nx, fy = ny, fz = nz;
        for (let k = 0; k < 4; k++) { const a = [fx, fy, fz]; fx += (Math.random() - 0.5) * 220; fz += (Math.random() - 0.5) * 220; fy -= step * 0.7; pts.push([...a, fx, fy, fz]); }
      }
      x = nx; y = ny; z = nz;
    }
    pts.slice(0, BOLT_SEG * 6).forEach((s, i) => { p.setXYZ(i * 2, s[0], s[1], s[2]); p.setXYZ(i * 2 + 1, s[3], s[4], s[5]); });
    this.bolt.geometry.setDrawRange(0, Math.min(pts.length, BOLT_SEG * 6) * 2);
    const top = CLOUD_BASE + 200;
    this.boltGlow.position.set(at.x, (top + ground) / 2, at.z);
    this.boltGlow.scale.set(700, (top - ground) * 1.25, 1);
    p.needsUpdate = true;
  }

  updateWeather(dt, fwd, day) {
    // keep the live data fresh where you are
    if ((this.wxAcc = (this.wxAcc ?? 99) + dt) > 2) {
      this.wxAcc = 0;
      pollLocal(this.info.lat, this.info.lon);
      pollStorms();
      if (this.info.alt < 30000) pollSea(this.info.lat, this.info.lon);
      this.wx = sampleLocal(this.info.lat, this.info.lon);
      // dev / art review: ?wx=clear|overcast|rain (or earthView.wxOverride from the console) forces the conditions
      const force = this.wxOverride ?? (import.meta.env.DEV ? new URLSearchParams(location.search).get('wx') : null);
      this.sea = live.sea;
      if (force && WX_FORCE[force]) { this.wx = { ...WX_FORCE[force] }; this.sea = this.wx.sea ?? null; }
      // (?sea=<height m>,<period s>,<from deg> forces the swell)
      const fs = this.seaOverride ?? (import.meta.env.DEV ? new URLSearchParams(location.search).get('sea') : null);
      if (fs) { const [h, t, from] = fs.split(',').map(Number); this.sea = { h, t, from, wind: { h: h * 0.4, t: Math.max(3, t * 0.55), from }, swell: [{ h: h * 0.85, t, from }, { h: h * 0.35, t: t * 0.8, from: from + 25 }], sst: live.sea?.sst ?? null }; }
      // cyclones within reach of the cloud deck, in scene metres
      const tmpP = { x: 0, z: 0 };
      const near = live.storms.map((s) => ({ s, d: gc(this.info.lat, this.info.lon, s.lat, s.lon).d })).sort((a, b) => a.d - b.d);
      this.wxU.uStorms.value.forEach((v, i) => {
        const n = near[i];
        if (!n || n.d > 1.2e6) return v.set(0, 0, 1, 0);
        project(this.origin, n.s.lat, n.s.lon, tmpP);
        // radius of the cloud shield grows with strength (~250 km for a storm, ~450 km for a major hurricane)
        v.set(tmpP.x, tmpP.z, THREE.MathUtils.clamp(150000 + n.s.kmh * 1300, 200000, 480000), THREE.MathUtils.clamp((n.s.kmh - 40) / 140, 0.35, 1));
      });
      // say so the first time you come within 1500 km of a cyclone
      for (const n of near) {
        if (n.d > 1.5e6 || (this.warned ||= new Set()).has(n.s.id)) continue;
        this.warned.add(n.s.id);
        emit('toast', { text: `⚠ ${n.s.kind} ${n.s.name} · ${n.s.kmh} km/h winds · ${Math.round(n.d / 1000)} km away (${n.s.src})`, kind: 'bad' });
      }
    }
    this.wxU.uWxOn.value = live.grid ? 1 : 0;
    const w = this.wx;
    // the cloud deck drifts with the real wind (stronger aloft than at the surface)
    const from = (w?.windFrom ?? 250) * D2R, spd = (w ? w.wind : 7) * 1.6;
    const windX = -Math.sin(from) * spd, windZ = Math.cos(from) * spd; // blowing toward (scene x east, z south)
    this.windOff.x += windX * dt; this.windOff.y += windZ * dt;

    // rain / snow: only below and inside the cloud deck
    const cam = this.camera.position;
    const under = 1 - THREE.MathUtils.smoothstep(cam.y, CLOUD_BASE + 300, CLOUD_BASE + 1200);
    const mmh = w ? w.mmh : 0;
    const snowing = w?.snow;
    // snow is reported as melted water: 0.5 mm/h is already a steady snowfall, so flakes are denser
    const count = mmh > 0.02 ? Math.round(Math.min(this.precipSeeds.length, (snowing ? 600 + mmh * 6000 : 500 + mmh * 1100)) * under) : 0;
    this.rain.visible = count > 0 && !snowing;
    this.snow.visible = count > 0 && !!snowing;
    if (count > 0) {
      const vel = fwd.clone().multiplyScalar(this.speed);
      // what a falling drop does relative to the camera: fall + wind - your own motion
      const rel = new THREE.Vector3(windX / 1.6, snowing ? -1.2 : -9, windZ / 1.6).sub(vel);
      const B = snowing ? 70 : PRECIP_BOX, H = B * 0.7; // flakes are small: keep them close
      const wrap = (v, s) => v - s * Math.floor(v / s + 0.5);
      if (snowing) {
        const p = this.snow.geometry.attributes.position;
        for (let i = 0; i < count; i++) {
          const s = this.precipSeeds[i];
          s.addScaledVector(rel, dt);
          s.x += Math.sin(this.time * 1.3 + i) * 0.4 * dt; // flakes flutter
          s.set(wrap(s.x, B), wrap(s.y, H), wrap(s.z, B));
          p.setXYZ(i, cam.x + s.x, cam.y + s.y, cam.z + s.z);
        }
        p.needsUpdate = true;
        this.snow.geometry.setDrawRange(0, count);
        this.snow.material.color.setScalar(0.25 + 0.75 * day);
      } else {
        const p = this.rain.geometry.attributes.position;
        // streak length = how far a drop moves across a ~1/40 s exposure
        const len = THREE.MathUtils.clamp(rel.length() * 0.025, 0.5, 30), dir = rel.clone().normalize().multiplyScalar(len);
        for (let i = 0; i < count; i++) {
          const s = this.precipSeeds[i];
          s.addScaledVector(rel, dt);
          s.set(wrap(s.x, B), wrap(s.y, H), wrap(s.z, B));
          const x = cam.x + s.x, y = cam.y + s.y, z = cam.z + s.z;
          p.setXYZ(i * 2, x, y, z);
          p.setXYZ(i * 2 + 1, x - dir.x, y - dir.y, z - dir.z);
        }
        p.needsUpdate = true;
        this.rain.geometry.setDrawRange(0, count * 2);
        this.rain.material.opacity = (0.15 + 0.3 * Math.min(1, mmh / 8)) * (0.3 + 0.7 * day);
      }
    }

    // lightning: when the live data says thunderstorm here, strikes every few seconds nearby
    this.flash *= Math.exp(-9 * dt);
    if (w?.thunder && cam.y < 15000 && (this.nextStrike -= dt) <= 0) {
      this.nextStrike = 2 + Math.random() * 9;
      const a = Math.random() * Math.PI * 2, r = 1500 + Math.random() * 14000;
      this.makeBolt(new THREE.Vector3(cam.x + Math.cos(a) * r, 0, cam.z + Math.sin(a) * r));
      this.flash = 1 / (1 + r / 6000); // distant strikes light the sky less
      this.boltLife = 0.18;
      haptic('light');
    }
    this.boltLife = (this.boltLife || 0) - dt;
    this.bolt.visible = this.boltGlow.visible = this.boltLife > 0;
    this.boltGlow.material.opacity = Math.max(0, this.boltLife / 0.18) * 0.8;
    this.bolt.material.opacity = Math.max(0, this.boltLife / 0.18) * (Math.random() > 0.3 ? 1 : 0.3); // flicker
    const flicker = this.flash * (0.7 + Math.random() * 0.3);
    this.wxU.uFlash.value = flicker;
    return { under, mmh, flash: flicker };
  }
  setAutopilot(on) {
    this.autopilot = on && !!this.target;
    emit('toast', { text: this.autopilot ? `Autopilot · ${this.target.name}` : 'Manual flight', kind: '' });
  }

  levelMat(i) {
    if (this.levelMats[i]) return this.levelMats[i];
    // (the very same settings in each but for its hole: with a set of its own to every level, all of them were told to the
    // chip again for each of fifty tiles, patient.js, and the ground cost four times what anything else did)
    const same = this.levelMats.find(Boolean);
    if (same) return (this.levelMats[i] = { ...same, uHole: { value: new THREE.Vector4(2, 2, 2, 2) } });
    const u = {
      uCam: { value: new THREE.Vector3() }, uHole: { value: new THREE.Vector4(2, 2, 2, 2) }, uZoneM: this.terrainUniforms.uZoneM, uCutM: this.terrainUniforms.uCutM, uTrench: this.terrainUniforms.uTrench, uTrenchP: this.terrainUniforms.uTrenchP, uTrenchN: this.terrainUniforms.uTrenchN, ...this.osm.railCuts.U, uSun: { value: new THREE.Vector3(0, 1, 0) },
      uDay: { value: 1 }, uFog: { value: new THREE.Color() }, uFogK: { value: 0 }, uSky: { value: new THREE.Color() },
      uGlobal: { value: this.globalTex }, uLights: { value: this.lightsTex }, ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
      uStreet: { value: 0 }, uUrban: { value: this.osm.urban.tex }, uUrbanRect: { value: this.osm.urban.rect }, uCover: { value: this.osm.urban.cover }, uSunTint: this.osm.U.uSunTint, ...this.airU, uClime: this.clime, uWaterM: { value: this.water.maskTex }, uWaterRect: { value: this.water.rect }, uWaterCut: this.water.cut, ...this.water.shared, uTime: { value: 0 }, uClouds: { value: weather.texture }, uOffset: { value: this.cloudOffset }, ...this.wxU,
    };
    return (this.levelMats[i] = u);
  }

  // THE AIR (AIR_GLSL in osm/shading/common.js): the fill's six sides, made out of the one fill colour the rooms and the
  // people read (uAmb), and the haze's light. low: how far down in the streets you are (0: all of it plain)
  setAir(low, { day, night, gold, flat, twi, inHall, key, fog, L }) {
    const A = this.airU, amb = this.osm.U.uAmb.value, clearDay = day * (1 - flat) * (1 - gold), S = THREE.MathUtils;
    A.uFillK.value = low;
    A.uGround.value = this.walk.active ? this.walk.pos.y : this.drive.active ? this.drive.car.pos.y : (this.lastGh || 0);
    const h = Math.hypot(L.x, L.z) || 1; A.uSunH.value.set(L.x / h, L.z / h);
    const set = (c, r, g, b) => c.value.setRGB(amb.r * r, amb.g * g, amb.b * b);
    // (day: sky blue from above, slate in the shade, sand off the sunlit pavement. Night: the glow on the clouds from
    // above, the street's lamps and shops from below. In a hall it is even, from the ceiling)
    const mix3 = (d, g, n) => d.map((v, i) => S.lerp(S.lerp(v, g[i], gold), n[i], night));
    set(A.uFillUp, ...mix3([1.3, 1.34, 1.36], [1.15, 1.17, 1.3], [1.2, 1.06, 0.72])); // (after dark a greyer blue on the ground than on the walls, or the asphalt goes ultramarine)
    set(A.uFillSun, ...mix3([1.28, 1.12, 1.02], [1.25, 1.0, 0.86], [1.06, 1.0, 1.0]));
    set(A.uFillOff, ...mix3([1.0, 1.02, 1.05], [0.82, 0.86, 1.02], [0.92, 0.96, 1.02]));
    set(A.uFillDown, ...mix3([0.86, 0.6, 0.44], [0.85, 0.62, 0.5], [0.8, 0.66, 0.66]));
    A.uFillLow.value.setRGB(0.13, 0.095, 0.055).multiplyScalar(0.35 + 0.65 * clearDay).multiplyScalar(day)
      .add(_C1.setRGB(key.glowN[0], key.glowN[1], key.glowN[2]).multiplyScalar(0.32 * night * this.cityK * (1 - inHall)));
    A.uHz.value.set(40 * low, low * (1 - flat) / 260, 1 - 0.12 * low);
    const k = low * day * (1 - flat);
    A.uHzSun.value.setRGB(1, 1, 1).lerp(_C1.setRGB(1.12, 1.03, 0.93).lerp(_C2.setRGB(1.12, 0.98, 0.82), gold), k);
    A.uHzOff.value.setRGB(1, 1, 1).lerp(_C1.setRGB(0.88, 0.95, 1.0).lerp(_C2.setRGB(0.5, 0.72, 1.12), gold), k);
    A.uHzLow.value.setRGB(key.glowN[0], key.glowN[1], key.glowN[2]).multiplyScalar(0.55 * low * night * this.cityK * (1 - 0.4 * twi) * (1 - inHall));
    const su = this.skyDome.material.uniforms;
    su.uHazeC.value.copy(fog);
    su.uGlowN.value.setRGB(key.hazeN[0], key.hazeN[1], key.hazeN[2]).multiplyScalar(0.85).add(_C1.setRGB(key.glowN[0], key.glowN[1], key.glowN[2]).multiplyScalar(0.35));
  }

  // ---------------- tiles
  // terrain tiles over a box (degrees) build again (a PLATEAU zone's ground changed under them)
  refreshTerrainIn(B) {
    for (const t of CACHE.values()) {
      const n = 2 ** t.z;
      if (lonOfCol(t.x + 1, n) < B.w || lonOfCol(t.x, n) > B.e || latOfRow(t.y, n) < B.s || latOfRow(t.y + 1, n) > B.n) continue;
      t.version = (t.version || 0) + 1;
    }
  }
  buildGeometry(t, ux) {
    const n = 2 ** t.z, N = SEG + 3; // grid incl. a skirt ring
    const pos = new Float32Array(N * N * 3), uv = new Float32Array(N * N * 2), merc = new Float32Array(N * N * 2), geo = new Float32Array(N * N * 2), water = new Float32Array(N * N);
    const tmp = { x: 0, z: 0 };
    const size = (40075016 / n) * Math.cos(latOfRow(t.y + 0.5, n) * D2R);
    // heights from this tile, or (until it arrives) the matching corner of a loaded parent tile,
    // so a tile never pops in flat and wrongly flagged as sea
    const hs = heightSource(t);
    // borrowed heights are a coarse ancestor's grid stretched over this tile: on a mountain (Fuji's concave
    // flanks) its few big flat facets ride hundreds of metres above the real slope, and with the finer level's
    // hole cut out of them they hang in the air as a flat grey slab. Until the tile's own heights arrive it sits
    // lower by about that error (the finer tiles' skirts hide the step)
    // (by no more than that ground bends, though: on a city's gentle slopes the whole share dropped it 9 to 18 m under the
    // streets, which stood in the air until the tile's own heights came)
    const sink = hs && hs.k < 1 ? Math.min(400, (size / hs.k / SEG) * 0.15, bendOf(hs) * 1.5) : 0;
    const plateau = t.z >= 11 && this.osm?.plateau?.overlaps({ s: latOfRow(t.y + 1, n), n: latOfRow(t.y, n), w: lonOfCol(ux, n), e: lonOfCol(ux + 1, n) }) ? this.osm.plateau : null;
    const eased = t.shore && t.h ? t.shoreCells : null;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const ci = THREE.MathUtils.clamp(i - 1, 0, SEG), cj = THREE.MathUtils.clamp(j - 1, 0, SEG);
      const skirt = i === 0 || j === 0 || i === N - 1 || j === N - 1;
      const fx = ux + ci / SEG, fy = t.y + cj / SEG;
      const lat = latOfRow(fy, n), lon = lonOfCol(fx, n);
      project(this.origin, lat, lon, tmp);
      let h = hs ? sampleH(hs, ci / SEG, cj / SEG) : 0;
      const wet = !!hs && h <= 0.5;
      h = eased ? shoreH(t, ci * SUB, cj * SUB) : Math.max(0, h);
      // in and round a PLATEAU zone: its surveyed ground (blended back to the terrain), so the land round the zone
      // meets the zone's own ground without a step
      if (plateau) { const z = plateau.heightAt(lat, lon, () => h, 1.5); if (z != null) h = z; }
      const k = j * N + i;
      pos.set([tmp.x, h - sink - (skirt ? size * 0.03 : 0), tmp.z], k * 3);
      uv.set([ci / SEG, cj / SEG], k * 2);
      merc.set([fx / n, fy / n], k * 2);
      geo.set([lat, lon], k * 2);
      water[k] = wet ? 1 : 0;
    }
    // (round a PLATEAU zone the ground bends from the survey's to the terrain's between the grid's points, 60 m apart: the
    // cells where that shows are drawn finely, or the grass stands over the streets, which follow the bend)
    const bent = plateau && hs?.k === 1 && t.h && !eased ? this.zoneCells(t, n, plateau, pos, N) : null;
    const idx = [], hem = []; // (hem: the skirt's own)
    for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
      if (bent && i > 0 && j > 0 && i <= SEG && j <= SEG && bent.has((j - 1) * SEG + i - 1)) continue;
      // (the cells by the shore are drawn finely, below; no skirt at their edge, which it would stand up over)
      if (eased && eased[THREE.MathUtils.clamp(j - 1, 0, SEG - 1) * SEG + THREE.MathUtils.clamp(i - 1, 0, SEG - 1)]) continue;
      const a = j * N + i, b = a + 1, c = a + N, d = c + 1;
      (i === 0 || j === 0 || i === N - 2 || j === N - 2 ? hem : idx).push(a, c, b, b, c, d);
    }
    // (the skirt first, so that it can be left out: it hung across the stations' passages like a wall. makeMesh)
    idx.unshift(...hem);
    const g = new THREE.BufferGeometry(); g.userData.hem = hem.length;
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('aMerc', new THREE.BufferAttribute(merc, 2));
    g.setAttribute('aGeo', new THREE.BufferAttribute(geo, 2));
    g.setAttribute('aWater', new THREE.BufferAttribute(water, 1));
    g.setIndex(idx);
    // Lighting normals from the height grid alone. computeVertexNormals() would fold in the skirt
    // (dropped tens of km on coarse tiles), darkening every tile border into a visible grid.
    const nrm = new Float32Array(N * N * 3);
    const P = (ci, cj) => (THREE.MathUtils.clamp(cj, 0, SEG) + 1) * N + THREE.MathUtils.clamp(ci, 0, SEG) + 1;
    const vs = new THREE.Vector3(), ve = new THREE.Vector3(), vt = new THREE.Vector3();
    const at = (k, out) => out.set(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const ci = THREE.MathUtils.clamp(i - 1, 0, SEG), cj = THREE.MathUtils.clamp(j - 1, 0, SEG);
      at(P(ci, cj + 1), vs).sub(at(P(ci, cj - 1), vt)); // southward (+z)
      at(P(ci + 1, cj), ve).sub(at(P(ci - 1, cj), vt)); // eastward (+x)
      vs.cross(ve).normalize(); // +z × +x = up
      nrm.set([vs.x, vs.y, vs.z], (j * N + i) * 3);
    }
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    if (bent?.size) this.zonePatches(g, { ux, n, N, cell: size / SEG, bent, t, pos, uv, merc, geo, water, nrm, idx });
    if (eased?.includes(1)) this.shorePatches(g, { t, ux, n, N, size, eased, pos, uv, merc, geo, water, nrm, idx, plateau });
    g.computeBoundingSphere();
    g.boundingSphere.radius += size; // curvature is applied in the shader
    return g;
  }

  // which cells of a tile's grid the ground round a PLATEAU zone bends in by more than 3 cm, and its heights there: a
  // SUB x SUB lattice with one more row all round (for the light)
  zoneCells(t, n, plateau, pos, N) {
    const out = new Map(), H = (i, j) => Math.max(0, t.h[j * (SEG + 1) + i]);
    const tri = (A, B, C, D, a, b) => (a + b <= 1 ? A + a * (B - A) + b * (C - A) : D + (1 - a) * (C - D) + (1 - b) * (B - D)); // (as terrainHeight reads it)
    for (let cj = 0; cj < SEG; cj++) for (let ci = 0; ci < SEG; ci++) {
      const mid = plateau.toZone(latOfRow(t.y + (cj + 0.5) / SEG, n), lonOfCol(t.x + (ci + 0.5) / SEG, n));
      if (!(mid > -45 && mid < plateau.blend + 45)) continue; // (well inside a zone its own ground is drawn, not this)
      const at = (a, b) => {
        const la = latOfRow(t.y + (cj + b) / SEG, n), lo = lonOfCol(t.x + (ci + a) / SEG, n);
        let h = null;
        const land = () => (h ??= this.terrainHeight(la, lo) ?? tri(H(ci, cj), H(ci + 1, cj), H(ci, cj + 1), H(ci + 1, cj + 1), a, b));
        return plateau.heightAt(la, lo, land, 1.5) ?? land();
      };
      const K = (cj + 1) * N + ci + 1, g = (k) => pos[k * 3 + 1], drawn = (a, b) => tri(g(K), g(K + 1), g(K + N), g(K + N + 1), a, b);
      let off = false;
      for (let b = 0; b <= 4 && !off; b++) for (let a = 0; a <= 4 && !off; a++) off = Math.abs(at(a / 4, b / 4) - drawn(a / 4, b / 4)) > 0.03;
      if (!off) continue;
      const Q = SUB + 3, h = new Float32Array(Q * Q);
      for (let b = 0; b < Q; b++) for (let a = 0; a < Q; a++) h[b * Q + a] = at((a - 1) / SUB, (b - 1) / SUB);
      out.set(cj * SEG + ci, h);
    }
    return out;
  }
  // those cells, each SUB x SUB, added to the tile's coarse grid
  zonePatches(g, { ux, n, N, cell, bent, t, pos, uv, merc, geo, water, nrm, idx }) {
    const Q = SUB + 1, W = SUB + 3, V = N * N, T = V + bent.size * Q * Q, d = (2 * cell) / SUB, tmp = { x: 0, z: 0 }, nv = new THREE.Vector3();
    const grow = (A, k) => { const B = new Float32Array(T * k); B.set(A); return B; };
    const p3 = grow(pos, 3), u2 = grow(uv, 2), m2 = grow(merc, 2), g2 = grow(geo, 2), w1 = grow(water, 1), n3 = grow(nrm, 3);
    let o = V;
    for (const [c, h] of bent) {
      const ci = c % SEG, cj = (c - ci) / SEG;
      for (let b = 0; b < Q; b++) for (let a = 0; a < Q; a++) {
        const k = o + b * Q + a, u = (ci + a / SUB) / SEG, v = (cj + b / SUB) / SEG, lat = latOfRow(t.y + v, n), lon = lonOfCol(ux + u, n), q = (b + 1) * W + a + 1;
        project(this.origin, lat, lon, tmp);
        p3.set([tmp.x, h[q], tmp.z], k * 3); u2.set([u, v], k * 2); m2.set([(ux + u) / n, (t.y + v) / n], k * 2); g2.set([lat, lon], k * 2);
        nv.set((h[q - 1] - h[q + 1]) / d, 1, (h[q - W] - h[q + W]) / d).normalize().toArray(n3, k * 3);
      }
      for (let b = 0; b < SUB; b++) for (let a = 0; a < SUB; a++) { const q = o + b * Q + a; idx.push(q, q + Q, q + 1, q + 1, q + Q, q + Q + 1); }
      o += Q * Q;
    }
    for (const [name, A, k] of [['position', p3, 3], ['uv', u2, 2], ['aMerc', m2, 2], ['aGeo', g2, 2], ['aWater', w1, 1], ['normal', n3, 3]]) g.setAttribute(name, new THREE.BufferAttribute(A, k));
    g.setIndex(idx);
  }

  // the cells by the shore, each SUB x SUB, added to a tile's coarse grid. Their light is the coarse grid's, turned by how
  // the way down to the sea leans, so no seam shows where the two meet
  shorePatches(g, { t, ux, n, N, size, eased, pos, uv, merc, geo, water, nrm, idx, plateau }) {
    const cells = [];
    for (let k = 0; k < SEG * SEG; k++) if (eased[k]) cells.push(k);
    const Q = SUB + 1, V = N * N, T = V + cells.length * Q * Q, cell = size / 256, tmp = { x: 0, z: 0 }, nv = new THREE.Vector3();
    const grow = (A, k) => { const B = new Float32Array(T * k); B.set(A); return B; };
    const p3 = grow(pos, 3), u2 = grow(uv, 2), m2 = grow(merc, 2), g2 = grow(geo, 2), w1 = grow(water, 1), n3 = grow(nrm, 3);
    const lean = (i, j) => { i = Math.min(256, Math.max(0, i)); j = Math.min(256, Math.max(0, j)); return shoreH(t, i, j) - gridH(t.h, i / SUB, j / SUB); };
    let o = V;
    for (const c of cells) {
      const ci = c % SEG, cj = (c - ci) / SEG, K = (cj + 1) * N + ci + 1;
      for (let b = 0; b < Q; b++) for (let a = 0; a < Q; a++) {
        const k = o + b * Q + a, i = ci * SUB + a, j = cj * SUB + b, fx = ux + i / 256, fy = t.y + j / 256, lat = latOfRow(fy, n), lon = lonOfCol(fx, n), u = a / SUB, v = b / SUB;
        let h = shoreH(t, i, j);
        if (plateau) { const z = plateau.heightAt(lat, lon, () => h, 1.5); if (z != null) h = z; }
        project(this.origin, lat, lon, tmp);
        p3.set([tmp.x, h, tmp.z], k * 3);
        u2.set([i / 256, j / 256], k * 2);
        m2.set([fx / n, fy / n], k * 2);
        g2.set([lat, lon], k * 2);
        w1[k] = t.shore[(j * SN + i) * 2 + 1] > 0 ? 1 : 0;
        for (let q = 0; q < 3; q++) nv.setComponent(q, (nrm[K * 3 + q] * (1 - u) + nrm[K * 3 + 3 + q] * u) * (1 - v) + (nrm[(K + N) * 3 + q] * (1 - u) + nrm[(K + N) * 3 + 3 + q] * u) * v);
        nv.x -= nv.y * (lean(i + 1, j) - lean(i - 1, j)) / (2 * cell);
        nv.z -= nv.y * (lean(i, j + 1) - lean(i, j - 1)) / (2 * cell);
        nv.normalize().toArray(n3, k * 3);
      }
      for (let b = 0; b < SUB; b++) for (let a = 0; a < SUB; a++) { const q = o + b * Q + a; idx.push(q, q + Q, q + 1, q + 1, q + Q, q + Q + 1); }
      o += Q * Q;
    }
    for (const [name, A, k] of [['position', p3, 3], ['uv', u2, 2], ['aMerc', m2, 2], ['aGeo', g2, 2], ['aWater', w1, 1], ['normal', n3, 3]]) g.setAttribute(name, new THREE.BufferAttribute(A, k));
    g.setIndex(idx);
  }

  makeMesh(t, ux, level) {
    const lu = this.levelMat(level);
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...lu, uMap: { value: null }, uHasMap: { value: 0 }, uMapXf: { value: new THREE.Vector3(0, 0, 1) }, uWaterXf: { value: new THREE.Vector4() }, uUrbanXf: { value: new THREE.Vector4() } },
      vertexShader: TERRAIN_VERT, fragmentShader: TERRAIN_FRAG, lights: true,
    });
    const m = new THREE.Mesh(this.buildGeometry(t, ux), mat);
    m.userData = { t, ux, level, shore: t.shore, version: t.version || 0, hsrc: heightSource(t)?.t.key, origin: this.origin };
    m.frustumCulled = m.receiveShadow = true;
    m.onBeforeRender = (r, s, cam, g) => g.setDrawRange(this.osm?.rail?.down ? g.userData.hem || 0 : 0, Infinity); // (no skirt while you look from under the street)
    return m;
  }

  updateTiles() {
    const agl = Math.max(200, this.pos.y - (this.groundHeight() || 0));
    const latC = Math.cos(this.info.lat * D2R);
    // (the finest one up to where the streets round you go to their wide ring: they lie on its heights)
    const zc = agl < 4000 ? 14 : THREE.MathUtils.clamp(Math.floor(Math.log2((40075016 * latC) / (agl * 2.2))), 5, 14);
    const levels = [zc, zc - 2, zc - 4].map((z) => Math.max(1, z));
    const K = lean() ? 1 : KR;
    const want = new Set();
    for (const t of CACHE.values()) t.wanted = false;
    levels.forEach((z, li) => {
      const n = 2 ** z;
      const [fx, fy] = tileXY(this.info.lat, this.info.lon, z);
      const cx = Math.floor(fx), cy = Math.floor(fy);
      const lu = this.levelMat(li);
      // hole = area the next finer level covers (unwrapped mercator, normalised)
      if (li > 0) {
        const zf = levels[li - 1], nf = 2 ** zf;
        const [ffx, ffy] = tileXY(this.info.lat, this.info.lon, zf);
        lu.uHole.value.set((Math.floor(ffx) - K) / nf, (Math.floor(ffy) - K) / nf, (Math.floor(ffx) + K + 1) / nf, (Math.floor(ffy) + K + 1) / nf);
        if (zf === z) lu.uHole.value.set(2, 2, 2, 2);
      } else lu.uHole.value.set(2, 2, 2, 2);
      for (let dy = -K; dy <= K; dy++) for (let dx = -K; dx <= K; dx++) {
        const y = cy + dy;
        if (y < 0 || y >= n) continue;
        const ux = cx + dx, x = ((ux % n) + n) % n;
        const t = tileData(z, x, y);
        if (z === 14 && !t.shore) takeShore(t, this.osm?.tiles.get(`${x}/${y}`)?.data?.shore);
        t.wanted = true;
        t.prio = 10 - li * 3 - Math.hypot(dx, dy);
        const key = `${li}|${z}/${ux}/${y}`;
        want.add(key);
        let m = this.meshes.get(key);
        if (m && (m.userData.shore !== t.shore || m.userData.version !== (t.version || 0) || m.userData.hsrc !== heightSource(t)?.t.key || m.userData.origin !== this.origin)) {
          this.terrain.remove(m); m.geometry.dispose(); m.material.dispose();
          this.meshes.delete(key);
          m = null;
        }
        if (!m) {
          m = this.makeMesh(t, ux, li);
          this.meshes.set(key, m);
          this.terrain.add(m);
        }
      }
    });
    for (const [key, m] of this.meshes) {
      if (want.has(key)) continue;
      this.terrain.remove(m); m.geometry.dispose(); m.material.dispose();
      this.meshes.delete(key);
    }
    this.zc = zc;
    pump();
  }

  // a street tile's shore has come in (osmLayer.js onTile)
  setShore(x, y, shore) { const t = CACHE.get(`14/${x}/${y}`); if (t) takeShore(t, shore); }

  // what the drop's loading screen waits for, each 0..1: the ground (the finest terrain level's 3 x 3 tiles round you,
  // heights and imagery: the rest streams in behind), the street map and the streets and buildings built from it (the 3 x 3 nearest street tiles), a
  // surveyed zone if you're in one (its chunks), and being set down (a walking or driving drop lands once the streets
  // under it are in). ready: all of it
  loadState() {
    let n = 0, got = 0;
    const [fx, fy] = tileXY(this.info.lat, this.info.lon, this.zc || 14), cx = Math.floor(fx), cy = Math.floor(fy), N = 2 ** (this.zc || 14);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const t = CACHE.get(`${this.zc}/${(((cx + dx) % N) + N) % N}/${cy + dy}`);
      n++; if (t?.loaded && t.h) got++;
    }
    const ground = n ? got / n : 0;
    const o = this.osm?.loadState?.() || { n: 0, data: 0, built: 0 };
    const map = o.n ? o.data / o.n : 0, city = o.n ? o.built / o.n : 0;
    let zone = null;
    for (const z of this.osm?.plateau?.zones || []) {
      if (z.state === 'idle' || z.away) continue;
      const total = z.meta?.chunks?.length || 0;
      zone = { name: z.Z.name || z.Z.id, k: z.state === 'ready' || z.state === 'failed' ? 1 : total ? z.chunks.length / total : 0 };
    }
    const landed = !this.dropAGL && this.walkWait == null && !this.dropCar ? 1 : 0;
    // once you're down: the street furniture, plants and shop fronts round you (the map's tiles and a surveyed zone's),
    // the people's detailed models, and the street filled with people (each a share; nothing counts before touchdown,
    // as none of it is built from the air)
    let life = 0;
    if (landed) {
      // (nor on a glacier or a bare mountain, where no road or path runs near)
      const L = this.life, warm = L?.people?.near, bare = L?.nobody > 2.5, nearK = bare || !warm || warm.enabled === false ? 1 : warm.warmTotal != null ? (warm.warmTotal ? Math.min(1, warm.warmed / Math.min(lean() ? 3 : 5, warm.warmTotal)) : 1) : 0;
      // (set down in the water, there is no street to fill)
      const crowd = bare || this.walk.active && this.walk.ctrl && this.water.at(this.walk.pos.x, this.walk.pos.z, _wat) ? 1 : L?.wantPeds ? Math.min(1, L.peds.length / (L.wantPeds * 0.8)) : 0;
      const parts = [o.kit ? 1 : 0, o.props ?? 1, this.osm?.plateau?.detailState?.() ?? 1, L?.people?.hi ? 1 : 0, nearK, crowd];
      life = parts.reduce((s, v) => s + v, 0) / parts.length;
    }
    const items = [['TERRAIN', ground], ['STREET MAP', map], ['STREETS & BUILDINGS', city]];
    if (zone) items.push([`SURVEY · ${zone.name.toUpperCase()}`, zone.k]);
    items.push(['TOUCHDOWN', landed], ['STREET LIFE & DETAIL', life >= 0.999 ? 1 : life]);
    return { items, ready: items.every(([, k]) => k >= 1) };
  }

  // zoom of the finest terrain tile with heights under (lat, lon), or -1
  heightZoom(lat, lon) {
    return finest(tileXY(lat, lon, 14))?.z ?? -1;
  }

  // Ground height under (lat, lon) from the finest loaded tile.
  // ground height under a scene-space point (x, z)
  groundAtXZ(x, z, raw = false) {
    const g = unproject(this.origin, x, z);
    return this.groundHeight(g.lat, g.lon, raw) ?? 0;
  }

  // where a camera may hang near height y at (x, z): { lo: over the ground there (in a tunnel, over its road), hi: under
  // its ceiling }
  cameraRoom(x, z, y) {
    const dn = this.osm?.plateau?.below(x, z, y);
    const tn = dn ? null : this.osm?.roadTunnels?.below(x, z, y, 6); // (round a bend it hangs in the wall: by the road beside it)
    if (tn) return { lo: tn.y, hi: tn.roof ?? Infinity };
    return dn ? { lo: dn.y, hi: dn.roof ?? Infinity } : { lo: this.groundAtXZ(x, z), hi: Infinity };
  }
  // is there a deck over (x, z) too low for a car on the street there, at height y, to pass under? (on a deck itself: no;
  // where two of them run into each other you go over the seam as ever)
  tooLow(x, z, y) {
    if (y > this.groundAtXZ(x, z) + 0.9) return false;
    const P = this.osm?.plateau;
    if (P?.insideSurvey(x, z)) { const d = P.expressAt(x, z, 0); return d != null && d > y + 0.62 && d < y + 1.6 && P.below(x, z, y) == null; }
    return !!this.osm?.lowDeck(x, z, y);
  }
  // in open water at height y, not below its bed in a station: a canal lies well under its street, and whoever swam in it was
  // taken for somebody down in the passages, and held where they were
  afloat(x, z, y) {
    if (this.osm?.roadTunnels?.inside || !this.water) return false;
    // (and right at its edge, a hand's breadth into the quay: pushing against the wall there, you climb out)
    for (const [a, b] of BESIDE) { const w = this.water.at(x + a, z + b, _wat); if (w) return y > w.bed - 0.6; }
    return false;
  }
  // where feet and tyres rest at (x, z): the road / pavement drawn there, else the terrain. hint: the current height
  // of whatever is standing (picks the level under a bridge or on it); without one, the level nearest the estimate.
  standAtXZ(x, z, hint) {
    // down in an expressway's cut or tunnel, under the street (plateau.js)
    const dn = hint != null ? this.osm?.plateau?.below(x, z, hint) : null;
    if (dn) return dn.y;
    const cut = this.osm?.cuts?.stand(x, z, hint); // (a highway's cut: it goes before a railway's cutting)
    if (cut != null) return cut;
    const tun = this.osm?.roadTunnels?.stand(x, z, hint); // (a road's way down into its tunnel)
    if (tun != null) return tun;
    const g = this.groundAtXZ(x, z);
    // the railway's floors below the street (stairs, passages, platforms) when the feet are on one
    const fl = hint != null ? this.osm?.rail?.floorAt(x, z, hint, true) : null;
    // (down in a station with no floor under that point, a wall is in the way: the height you are at. It was the street's,
    // and threw you up on to it)
    if (fl == null && hint != null && hint < g - 1.8 && !this.afloat(x, z, hint) && this.osm?.rail?.under(x, z, () => true)) return hint;
    // (on the steps down from the pavement: the street is open there, whatever else says there is a surface)
    if (fl != null && fl < g + 0.3 && this.osm.rail.under(x, z, (U, lx, lz) => U.inWell(lx, lz))) return fl;
    // a surveyed zone's own decks, stairs and expressway (plateau.js), in place of the map's estimate of them
    const zoned = this.osm?.plateau?.inside(x, z), lv = zoned ? this.osm.plateau.levelAt(x, z, hint ?? g + 0.4) : null;
    if (fl != null && (fl < g - 0.05 || fl > g + 0.3)) return lv != null && lv > fl ? lv : fl; // (or up on a platform above it)
    // (the survey's own surfaces: the map's streets aren't drawn there, and lie up to a metre off them)
    if (zoned && (lv != null && lv > g + 1 || this.osm.plateau.insideSurvey(x, z))) return lv != null && lv > g - 0.6 ? lv : g;
    const s = this.osm?.streetAt(x, z, hint, g + ROAD_LIFT);
    const rc = this.osm?.railCuts?.floorAt(x, z); // (in a railway's cutting: on its floor, or on the bridge over it)
    if (rc != null && !(s != null && s > rc + 2.5 && (hint ?? s) > s - 1.2)) return fl ?? rc + ROAD_LIFT; // (fl: a footbridge over it)
    // over water: the bed under it, unless a bridge, a quay or a road crosses there (at or above the water)
    const w = this.water?.at(x, z, _wat);
    if (w) return s != null && s > w.base - 0.25 ? s : w.bed;
    if (s === undefined) return (hint > g + 1.5 ? this.osm.deckGuess(x, z, hint) : null) ?? g + (this.osm?.surfaceLift(x, z) || 0); // streets here not indexed yet: the estimate
    // (the street's edges run on into the ground: there you stand on the ground, not in it)
    return s != null && s > g - 0.6 ? Math.max(s, g) : s ?? g;
  }

  // ground height under a scene-space point
  groundAt(p) {
    const g = unproject(this.origin, p.x, p.z);
    return this.groundHeight(g.lat, g.lon);
  }

  // the satellite photo's colour (rgb 0..1) under (lat, lon), from the finest loaded imagery tile at z12 or finer
  // (each tile's pixels read once, at 64 px); null where none has loaded
  groundColor(lat, lon) {
    for (let z = Math.min(16, this.zc || 14); z >= 12; z--) {
      const [fx, fy] = tileXY(lat, lon, z);
      const t = CACHE.get(`${z}/${Math.floor(fx) % 2 ** z}/${Math.floor(fy)}`);
      const img = t?.tex?.image;
      if (!img) continue;
      if (!t.px) {
        try { cg.drawImage(img, 0, 0, 64, 64); t.px = cg.getImageData(0, 0, 64, 64).data; } catch { continue; }
      }
      const i = Math.min(63, Math.floor((fx % 1) * 64)), j = Math.min(63, Math.floor((fy % 1) * 64)), k = (j * 64 + i) * 4;
      return [t.px[k] / 255, t.px[k + 1] / 255, t.px[k + 2] / 255];
    }
    return null;
  }

  // the ground: the terrain, or inside a PLATEAU zone (and blended round it) the zone's surveyed ground
  groundHeight(lat = this.info.lat, lon = this.info.lon, raw = false) {
    const p = this.osm?.plateau?.heightAt(lat, lon, (a, b) => this.terrainHeight(a, b, raw));
    return p ?? this.terrainHeight(lat, lon, raw);
  }
  // the same for a point given in zoom 14's tiles, as the streets have theirs: straight from the heights, not by way of the
  // globe and back (some million times a tile). lat, lon: the same point, for the surveyed squares (needed while one stands)
  groundTile(fx, fy, lat, lon) {
    this.at14x = fx; this.at14y = fy;
    return this.osm?.plateau?.heightAt(lat, lon, (this.at14 ||= () => this.terrainTile(this.at14x, this.at14y))) ?? this.terrainTile(fx, fy);
  }
  terrainHeight(lat = this.info.lat, lon = this.info.lon, raw = false) { const [x, y] = tileXY(lat, lon, 14); return this.terrainTile(x, y, raw); }
  terrainTile(fx, fy, raw = false) {
    // (from the finest there is, as heightZoom counts it, not from the level drawn at your height: a street laid while you
    // were high up took the coarse ground's heights and was marked as laid on the finest, and stayed metres off it)
    const t = finest([fx, fy]);
    if (t) {
      if (t.z !== 14) { const k = 2 ** (t.z - 14); fx *= k; fy *= k; }
      const u = (fx % 1) * SEG, v = (fy % 1) * SEG;
      const i = Math.min(SEG - 1, Math.floor(u)), j = Math.min(SEG - 1, Math.floor(v)), a = u - i, b = v - j;
      if (!raw && t.shore) {
        if (t.shoreCells[j * SEG + i]) { // (by the shore: on the fine grid's triangles)
          const x = u * SUB, y = v * SUB, p = Math.min(255, Math.floor(x)), q = Math.min(255, Math.floor(y)), c = x - p, d = y - q, B = shoreH(t, p + 1, q), C = shoreH(t, p, q + 1);
          if (c + d <= 1) { const A = shoreH(t, p, q); return A + c * (B - A) + d * (C - A); }
          const D = shoreH(t, p + 1, q + 1);
          return D + (1 - c) * (C - D) + (1 - d) * (B - D);
        }
        if (t.shore[(j * SUB * SN + i * SUB) * 2] === 255) return SHORE_Y - 3; // (out at sea)
      }
      const H = (ii, jj) => (raw ? t.h[jj * (SEG + 1) + ii] : Math.max(0, t.h[jj * (SEG + 1) + ii]));
      // on the mesh's own triangles (each cell is split along its (i+1, j)–(i, j+1) diagonal), not bilinear: across a
      // 60 m cell in a valley (Shibuya's Scramble) the two differ by up to a metre, and the drawn ground then comes
      // up through the streets draped on it
      if (a + b <= 1) return H(i, j) + a * (H(i + 1, j) - H(i, j)) + b * (H(i, j + 1) - H(i, j));
      return H(i + 1, j + 1) + (1 - a) * (H(i, j + 1) - H(i + 1, j + 1)) + (1 - b) * (H(i + 1, j) - H(i + 1, j + 1));
    }
    return null;
  }

  updateGeo() {
    const g = unproject(this.origin, this.pos.x, this.pos.z);
    // (the high plateaus of the tropics are bare and dry: La Paz, Lhasa, Cusco)
    const high = Math.abs(g.lat) < 32 ? Math.min(1, Math.max(0, ((this.groundHeight(g.lat, g.lon) ?? 0) - 2400) / 900)) : 0;
    this.clime.value.set(LUSH[climate(g.lat, g.lon).c] * (1 - 0.85 * high), Math.max(150, treeLine(g.lat) * 1.1));
    this.info.lat = g.lat;
    this.info.lon = g.lon;
  }

  // ---------------- real Sun + star field for this place and moment
  updateSky() {
    let t = simNow(this.app.state);
    // dev only: ?hour=13 shows the sky (and light) at that local solar time, for art review at any hour
    // photo mode's TIME OF DAY slider sets hourOverride the same way
    const devHour = Number.isFinite(this.hourOverride) ? this.hourOverride : import.meta.env.DEV ? parseFloat(new URLSearchParams(location.search).get('hour')) : NaN;
    if (Number.isFinite(devHour)) {
      const now = ((t / 3600000 + this.info.lon / 15) % 24 + 24) % 24;
      t += ((((devHour - now) % 24) + 36) % 24 - 12) * 3600000;
    }
    this.localHour = ((t / 3600000 + this.info.lon / 15) % 24 + 24) % 24; // local solar time (the big screens' clock)
    const qE = bodyQuat('earth', t);
    const qInv = qE.clone().invert();
    const sunW = new THREE.Vector3(...(() => { const p = helioAU(BODY.earth, t); return [-p[0], -p[2], p[1]]; })()).normalize();
    const s = sunW.applyQuaternion(qInv); // Earth-fixed: x = lon 0, y = north pole, -z = lon 90°E
    const la = this.info.lat * D2R, lo = this.info.lon * D2R;
    const U = new THREE.Vector3(Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo));
    const E = new THREE.Vector3(-Math.sin(lo), 0, -Math.cos(lo));
    const Nn = new THREE.Vector3().crossVectors(U, E);
    const toLocal = (v, out) => out.set(v.dot(E), v.dot(U), -v.dot(Nn));
    this.sunDir = toLocal(s, new THREE.Vector3()).normalize();
    // stars: ecliptic scene frame → Earth-fixed → local east/up/-north
    const m = new THREE.Matrix4().makeBasis(E, U, Nn.clone().negate()).transpose();
    const q = new THREE.Quaternion().setFromRotationMatrix(m).multiply(qInv);
    this.stars.quaternion.copy(q);
    // local solar time
    const h = ((t / 3600000 + this.info.lon / 15) % 24 + 24) % 24;
    this.info.local = `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')} local solar time`;
  }

  // NIGHT STREET LAMPS: the few lamps nearest you become real lights (warm pools on the pavement, on walls, on
  // people and cars), on top of the painted glow every road has. A fixed number, all switched on or off together
  // (a change in the light count recompiles the street's shaders), only at street level at night, not on LOW.
  // the quality setting changed (Settings): the shadow map's size, the street's traffic and crowd
  applyQuality() {
    this.sun.shadow.setQuality(this.app.quality, this.app.set?.shadow);
    this.life?.setQuality(this.app.quality, this.app.set);
  }

  lampLights(dt, k) {
    const four = this.app.quality !== 'low' && this.app.quality !== 'mobile', want = k > 0.05 && four && this.streetLevel;
    if (!this.lamps) {
      // a modest warm light under each head: enough to model people, cars and the wall behind, not to flood a deck
      this.lamps = [0, 1, 2, 3].map(() => { const l = new THREE.PointLight(0xffa862, 0, 11, 2); l.visible = four; this.scene.add(l); return l; });
      this.lampAcc = 99;
      this.lampNear = [];
    }
    // (all four, day and night, dark when they aren't wanted: their number is part of every shader)
    for (const l of this.lamps) l.visible = four;
    this.standIn(four);
    const pools = this.osm.U.uLamps?.value;
    if (!want) { if (pools) for (const p of pools) p.w = 0; for (const l of this.lamps) { l.userData.want = 0; if (!l.userData.for) l.intensity *= Math.max(0, 1 - dt * 2.5); } return; }
    const focus = this.walk.active ? this.walk.pos : this.drive.active ? this.drive.car.pos : this.ride.active ? this.ride.eye : this.camera.position;
    if ((this.lampAcc += dt) > 0.6) {
      this.lampAcc = 0;
      const near = [];
      for (const t of this.osm.tiles.values()) {
        const it = t.data?.rd?.items, M = t.mesh;
        if (!it || !M || !t.props) continue;
        const th = M.rotation.y, c = Math.cos(th), sn = Math.sin(th), ox = M.position.x, oz = M.position.z;
        for (let i = 0; i + 5 < it.length; i += 6) {
          const ty = it[i];
          if (ty !== 2 && ty !== 3) continue; // street lamps, and the lamp arm on a utility pole (Japan, the Americas)
          const arm = ty === 2 ? 1.5 : 1.05;
          const r = it[i + 3], lx = it[i + 1] + Math.sin(r) * arm, lz = it[i + 2] + Math.cos(r) * arm; // under the head
          const x = lx * c + lz * sn + ox, z = -lx * sn + lz * c + oz;
          const d = (x - focus.x) ** 2 + (z - focus.z) ** 2;
          if (d < 4900) near.push({ x, z, d, h: ty === 2 ? 6.4 : 5.4 });
        }
      }
      this.osm.cities.lampsNear(focus, near); // (and those of a hand-set street)
      this.osm.cuts?.lampsNear(focus, near); // (and those on a junction's ramps)
      near.sort((a, b) => a.d - b.d);
      near.length = Math.min(near.length, 16);
      for (const n of near) n.y ??= this.groundAtXZ(n.x, n.z);
      this.lampNear = near;
      this.lamps.forEach((l, i) => {
        const n = near[i];
        if (l.userData.for) return;
        if (!n) { l.userData.want = 0; return; }
        if (Math.hypot(l.position.x - n.x, l.position.z - n.z) > 0.5) { l.intensity = 0; l.position.set(n.x, n.y + n.h, n.z); }
        l.userData.want = 1;
      });
      if (pools) pools.forEach((p, i) => {
        const n = near[i];
        if (!n) { p.w = 0; return; }
        if (Math.hypot(p.x - n.x, p.z - n.z) > 0.5) p.set(n.x, n.y, n.z, 0); // fades in where it stands
      });
    }
    for (const l of this.lamps) if (!l.userData.for) l.intensity += ((l.userData.want || 0) * 9 * k - l.intensity) * Math.min(1, dt * 2.5);
    if (pools) pools.forEach((p, i) => { p.w += ((this.lampNear[i] ? 0.7 : 0) - p.w) * Math.min(1, dt * 2.5); });
  }

  // the lamps that something carries (a sabre, a lander's flood light: guestLights.js), stood in for by the last of the four
  standIn(four) {
    const G = guests(this.scene, this.camera.position, (this.guestList ||= []));
    G.sort((a, b) => b.intensity - a.intensity);
    for (let i = 0; i < 4; i++) {
      const l = this.lamps[3 - i], g = four && i < 3 ? G[i] : null;
      if (g) { l.userData.for = g; g.getWorldPosition(l.position); l.color.copy(g.color); l.intensity = g.intensity; l.distance = g.distance; l.decay = g.decay; }
      else if (l.userData.for) { l.userData.for = null; l.color.set(0xffa862); l.intensity = 0; l.distance = 11; l.decay = 2; this.lampAcc = 99; }
    }
  }

  // ---------------- flight
  vmax(alt) {
    // dense air near the ground; hypersonic corridor above ~30 km; orbital speed at the edge of space
    const k = THREE.MathUtils.smoothstep(alt, 8000, 90000);
    return 280 + Math.pow(k, 1.3) * 7500;
  }

  // the shaders of something new, made in the background before it joins the street (done when they are, or after three
  // seconds, whichever is first): the first picture of it would wait for them otherwise, and everything with it
  async madeReady(o) {
    await this.app.shaders?.ready(o, this.camera, this.app.post?.target || null, 3000);
  }

  update(dt, input) {
    this.time += dt;
    const I = input.sample(dt);
    if (this.arcade.active) return this.arcade.update(dt, I);
    if (this.air.active) return this.updateAirRide(dt, I);
    if (this.drive.active) return this.updateDriving(dt, I);
    if (this.ride.active) return this.updateRiding(dt, I);
    if (this.walk.active) return this.updateOnFoot(dt, I);
    const alt = this.pos.y;
    const skiff = !this.craft.userData.parts, yaw0 = this.yaw;
    this.bank = this.bank || 0;
    if (this.autopilot && this.target) {
      this.fly(dt);
      // bank into the autopilot's own course corrections: the bank a real turn at this rate needs
      const rate = (this.yaw - yaw0) / Math.max(dt, 1e-3);
      this.bank = THREE.MathUtils.lerp(this.bank, THREE.MathUtils.clamp(Math.atan((rate * Math.max(this.speed, 60)) / 9.81), -1.1, 1.1), 1 - Math.exp(-2 * dt));
    } else if (skiff) {
      // aircraft handling: the stick rolls the skiff into a bank and the lift swings the nose round
      // (coordinated turn, rate = g tan(bank) / v). Let go and it rolls back level. Hypersonic turns
      // are wide arcs, with a little minimum authority so it never feels dead.
      this.bank = THREE.MathUtils.lerp(this.bank, I.move.x * 1.25, 1 - Math.exp(-2.4 * dt));
      let rate = (9.81 * Math.tan(this.bank)) / Math.max(this.speed, 60);
      if (Math.abs(rate) < Math.abs(I.move.x) * 0.06) rate = I.move.x * 0.06;
      this.yaw += THREE.MathUtils.clamp(rate, -0.9, 0.9) * dt;
      this.pitch = THREE.MathUtils.clamp(this.pitch + I.move.y * 0.9 * dt * Math.cos(this.bank * 0.5), -1.2, 1.2);
      const acc = I.boost ? 450 : I.lift > 0 ? 90 : 0;
      this.speed += acc * dt - (I.mine ? 400 * dt : 0);
    } else {
      const turn = THREE.MathUtils.lerp(0.9, 0.08, THREE.MathUtils.smoothstep(this.speed, 300, 6000));
      this.yaw += I.move.x * turn * dt;
      this.pitch = THREE.MathUtils.clamp(this.pitch + I.move.y * 0.9 * dt, -1.2, 1.2);
      const acc = I.boost ? 450 : I.lift > 0 ? 90 : 0;
      this.speed += acc * dt - (I.mine ? 400 * dt : 0);
    }
    this.speed = THREE.MathUtils.clamp(this.speed, 0, this.vmax(alt) * (I.boost ? 1.05 : 1));
    // drag to look; in CHASE the view eases back behind you, FREE stays where you leave it
    const free = this.view !== 'chase';
    this.lookYaw -= I.lookX * 0.004;
    this.lookPitch = THREE.MathUtils.clamp(this.lookPitch + I.lookY * 0.003, free ? -1.45 : -0.6, free ? 1.45 : 1.0);
    if (!free) this.lookYaw *= Math.exp(-0.6 * dt);
    this.camZoom = THREE.MathUtils.clamp((this.camZoom ?? 1) * (I.zoom || 1), 0.35, 40);

    const fwd = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
    this.pos.addScaledVector(fwd, this.speed * dt);
    this.updateGeo();
    const gh = this.groundHeight();
    // a low drop waits for the terrain under it, then settles at the asked height above it
    if (this.dropAGL) {
      // (from that height the finest level loaded is 11, but 10 beyond some 60° north or south, where the map's tiles cover
      // less ground: waiting for 11 there, a drop on Reykjavík never came down)
      if (gh !== null && this.heightZoom(this.info.lat, this.info.lon) >= Math.min(11, Math.max(9, this.zc || 11))) {
        this.pos.y = gh + this.dropAGL; this.dropAGL = 0; this.camOff = null;
        if (this.dropWalk) { this.dropWalk = false; this.walkWait = 0; } // steps out once the streets have streamed in (below)
        if (this.dropAir) { const k = this.dropAir; this.dropAir = null; this.launchAir(k, this.pos.clone()); }
      }
      else { this.pos.addScaledVector(fwd, -this.speed * dt); this.updateGeo(); } // hover until it's there
    }
    // a walking drop waits (hovering) for the streets too, so it can set you down on a pavement, facing down the street
    if (this.walkWait != null && !this.dropAGL) {
      this.walkWait += dt;
      this.speed = 0;
      // (all of it: on its own tile alone you came down by a street that the next one, or the surveyed square, then built over)
      if (this.dropReady() || this.walkWait > 40) { this.walkWait = null; this.land(); }
    }
    // a driving drop waits on the ground until the streets around have streamed in
    if (this.dropCar && !this.dropAGL && gh !== null) {
      const D = this.dropCar;
      D.t += dt;
      this.speed = 0;
      if (this.dropReady() || D.t > 40) {
        this.dropCar = null;
        const at = this.carSpot(this.pos.x, this.pos.z);
        this.drive.spawnNear(at.x, at.z, D.type, this.yaw);
        this.craft.visible = false;
        if (D.race) setTimeout(() => this.drive.startRace(), 600);
      }
    }
    if (gh !== null && this.pos.y < gh + 25) {
      this.pos.y = gh + 25;
      if (this.pitch < 0) { this.pitch = 0.05; haptic('heavy'); emit('toast', { text: 'Terrain! Pull up', kind: 'bad' }); }
    }
    if (this.pos.y > 140000) { this.pos.y = 140000; this.pitch = Math.min(this.pitch, 0); }

    // floating origin keeps float precision near the camera
    if (Math.hypot(this.pos.x, this.pos.z) > RECENTER) this.recenter();

    // skiff + plasma sheath on fast descent through thick air
    this.craft.position.copy(this.pos);
    const suit = !!this.craft.userData.parts; // the suit banks its own body; the skiff rolls the hull
    this.craft.quaternion.setFromEuler(new THREE.Euler(-this.pitch, Math.PI - this.yaw, suit ? 0 : this.bank, 'YXZ'));
    if (suit) {
      // atmospheric flight is always fast: cruise lean, banking on the turn rate
      poseFrame(this.craft, { vel: new THREE.Vector3(0, 0, 60), acc: new THREE.Vector3(), turn: (this.yaw - (this.prevYaw ?? this.yaw)) / Math.max(dt, 1e-3),
        input: { x: I.move.x, y: 1 }, lift: 0, boost: I.boost, aim: false }, dt, this.time);
      this.prevYaw = this.yaw;
    } else { setThrust(this.craft, 0.15 + (I.lift > 0 || I.boost ? 0.7 : 0.1), this.time); updateShipFX(this.craft, this.time); }
    const heat = THREE.MathUtils.smoothstep(this.speed, 2500, 7000) * (1 - THREE.MathUtils.smoothstep(this.pos.y, 70000, 95000)) * THREE.MathUtils.smoothstep(this.pos.y, 15000, 35000);
    this.plasma.material.opacity = heat * (0.75 + Math.random() * 0.25);
    this.plasma.scale.setScalar(10 + heat * 16);

    this.updateCamera(dt, fwd, suit);
    this.camera.updateMatrixWorld();
    this.debrisMarkers = this.debris.update(dt, this.pos, this.speed, fwd, this.camera);
    this.updateWorld(dt, fwd, gh, suit);
  }

  // everything that isn't the craft: sky, weather, terrain, cities, clouds, HUD info
  updateWorld(dt, fwd, gh, suit) {
    if (this.walk.active || this.drive.active) this.drive.street.update(this.pos, this.speed < 9);
    this.lastGh = gh || 0;
    const k = suit ? 0.4 : 1;
    const horizon = Math.sqrt(2 * R * Math.max(50, this.pos.y)) * 1.25 + 20000;
    this.camera.near = this.ride.active ? (this.ride.outside ? 0.2 : 0.04) : this.walk.active ? 0.08 : this.drive.active || this.air.active ? 0.2 : this.view === 'cockpit' ? 0.05 : Math.min((this.pos.y > 20000 ? 4 : 1) * k, this.camera.position.distanceTo(this.pos) * 0.2);
    this.camera.far = horizon;
    this.camera.updateProjectionMatrix();

    if ((this.skyAcc = (this.skyAcc ?? 99) + dt) > 0.5) { this.skyAcc = 0; this.updateSky(); }
    this.stars.position.copy(this.camera.position);
    this.stars.scale.setScalar((this.camera.far * 0.9) / 9000); // stars sit beyond the farthest terrain
    this.skyDome.position.copy(this.camera.position);
    const L = this.sunDir;
    const day = THREE.MathUtils.smoothstep(L.y, -0.12, 0.06);
    const thin = THREE.MathUtils.smoothstep(this.pos.y, 15000, 75000);
    const su = this.skyDome.material.uniforms;
    su.uSun.value.copy(L); su.uAlt.value = this.pos.y; su.uDay.value = day;
    // street level (smoothed like the terrain's): deep blue and raymarched cumulus, fading out as you climb
    const street = this.levelMats.find(Boolean)?.uStreet.value || 0;
    // (on foot or at the wheel, the ground under you; the craft's ground may not have loaded, or be far away)
    const under = this.walk.active ? this.walk.pos.y : this.drive.active ? this.drive.car.pos.y : this.ride.active ? this.ride.eye.y - 1.6 : gh;
    const camAgl = this.camera.position.y - (under ?? this.camera.position.y);
    const low = street * (1 - THREE.MathUtils.smoothstep(camAgl, 500, 1200));
    su.uLow.value = low;
    su.uAgl.value = Math.max(0, camAgl); su.uUnder.value = THREE.MathUtils.smoothstep(this.groundAtXZ(this.camera.position.x, this.camera.position.z) - this.camera.position.y, 2.5, 4.5); // (under the street, whatever you stand on)
    su.uTime.value = this.time;
    su.uSteps.value = { ultra: 24, high: 18, mobile: 10, low: 10 }[this.app.quality] ?? 20;
    su.uCloudP.value.set(this.originM.x + this.camera.position.x, this.originM.z + this.camera.position.z);
    // fair-weather cumulus at least; more as the live report clouds over
    su.uCov.value = THREE.MathUtils.clamp(Math.max(0.34, (this.wx?.cloud ?? 35) / 100), 0, 0.88);
    su.uSunCol.value.setRGB(1, 0.62, 0.38).lerp(new THREE.Color(1, 0.97, 0.92), THREE.MathUtils.smoothstep(L.y, 0.0, 0.35)).multiplyScalar(THREE.MathUtils.smoothstep(L.y, -0.04, 0.05));
    this.cloudU.uLowSky.value = low;
    this.stars.userData.stars.uniforms.uGain.value = 1.3 * (1 - day * (1 - thin) * 0.97);
    // shadows follow whatever you are (car, walker, glider), snapped to whole metres so they don't crawl
    const focus = this.walk.active ? this.walk.pos : this.drive.active ? this.drive.car.pos : this.air.active ? this.air.pos : this.ride.active ? this.ride.eye : this.pos;
    const aglNow = this.pos.y - (gh || 0);
    let casts = L.y > (this.streetLevel ? 0.004 : 0.02) && (this.walk.active || this.drive.active || this.air.active || this.ride.active || aglNow < 400);
    // (their middle a little way ahead of you: the ground behind the camera needs none)
    const eye = this.camera.matrixWorld.elements, ahead = -8 / (Math.hypot(eye[8], eye[10]) || 1);
    this.sun.target.position.set(Math.round(focus.x + eye[8] * ahead * low), Math.round(focus.y), Math.round(focus.z + eye[10] * ahead * low));
    this.sun.position.copy(L).multiplyScalar(700).add(this.sun.target.position);
    // live weather: rain / snow / lightning around you; under a rain deck the light goes flat and grey
    const wxNow = this.updateWeather(dt, fwd, day);
    const gloom = wxNow.under * Math.min(1, (this.wx ? Math.max(this.wx.cloud / 100 - 0.4, 0) * 1.2 + wxNow.mmh / 6 : 0));
    // STREET LIGHT, four looks blended by the sun's height and the weather (see docs/EARTH_ART_DIRECTION.md):
    //  bright day: clean warm-white sun, blue-teal shade, cool haze; golden hour: a low orange sun, violet shade,
    //  peach-orange sky; overcast: no sun to speak of, a bright grey fill, no hard shadows; night: a violet-blue fill you
    //  can see the city by, with its own lights (windows, signs, lamps) as warm islands in it. Each city leans its own
    //  way (streetSky.js KEYS), eased as you travel
    const inHall = this.walk.active && this.streetLevel ? THREE.MathUtils.smoothstep(this.groundAtXZ(this.walk.pos.x, this.walk.pos.z) - this.walk.pos.y, 2.5, 4.5) : 0;
    const key = this.look.key = easeKey(this.look.key, inHall > 0.5 ? ['station', 1] : placeKey(this.info.lat, this.info.lon), dt), rgb = (c, a) => c.setRGB(a[0], a[1], a[2]);
    const cloudy = wxNow.under * THREE.MathUtils.smoothstep((this.wx?.cloud ?? 35) / 100, 0.6, 0.92);
    const flat = Math.max(gloom, cloudy);
    const gold = day * (1 - THREE.MathUtils.smoothstep(L.y, 0.1, 0.3)) * (1 - flat);
    const night = 1 - day;
    this.stars.userData.stars.uniforms.uGain.value *= (1 - flat * low) * (1 - 0.9 * low * (this.cityK || 0)); // (no stars through a full deck, and hardly any over a lit city)
    // the blue hour, from sundown until the sun is some 14 degrees under; and how built-up it is round here, eased as
    // the streets load, for the glow a city puts into its own haze (out in the country the nights stay dark)
    const twi = THREE.MathUtils.smoothstep(L.y, -0.24, -0.07) * (1 - THREE.MathUtils.smoothstep(L.y, -0.02, 0.05));
    this.cityK = (this.cityK || 0) + (this.osm.urban.k - (this.cityK || 0)) * Math.min(1, dt * 0.8);
    su.uTwi.value = twi * low; su.uCity.value = this.cityK;
    // (down in the streets the sun fades out as it touches the horizon, with its shadows: no glowing walls at sunset)
    this.sun.intensity = THREE.MathUtils.lerp(3 * Math.max(0.02, day) * (1 - 0.7 * gloom), 3.3 * Math.max(0.02, day) * (1 - 0.9 * flat) * THREE.MathUtils.smoothstep(L.y, 0.0, 0.035), low);
    this.hemi.intensity = (0.15 + 0.45 * day) * (1 - 0.3 * gloom) + wxNow.flash * 2.5;
    if (low > 0.5 && flat > 0.75) casts = false; // overcast: soft light from everywhere, no cast shadows
    this.sunCasts = casts; this.sun.shadow.intensity = casts ? 1 : 0; this.sun.shadow.autoUpdate = casts && (!lean() || !(this.shadeTurn = !this.shadeTurn)); // (on a phone in every other picture)
    const warm = low * (1 - gloom);
    _SUN_T.setRGB(1, 0.9, 0.78).lerp(_C1.setRGB(1, 0.52, 0.22), gold).lerp(_C1.setRGB(0.86, 0.9, 1), flat).multiply(rgb(_C1, key.sun));
    this.sun.color.setRGB(1, 0.62, 0.38).lerp(_SUN_HI, THREE.MathUtils.smoothstep(L.y, 0.02, 0.4)).lerp(_SUN_T, low);
    // the fill: cyan-blue by day, violet at golden hour, bright grey under cloud, navy at night
    // (cyan-blue rather than lavender: the reference streets' shade reads ~(64, 96, 117) on asphalt)
    const amb = this.streetAmb.setRGB(0.42, 0.54, 0.68).lerp(_C1.setRGB(0.42, 0.355, 0.51), gold).lerp(_C1.setRGB(0.64, 0.66, 0.72), flat).multiply(rgb(_C1, key.shade))
      .lerp(rgb(_C1, key.fillN).lerp(_C2.setRGB(0.21, 0.225, 0.41), twi), THREE.MathUtils.smoothstep(night, 0.2, 1));
    this.hemi.color.copy(_HEMI_SKY).lerp(_C1.copy(amb).multiplyScalar(1.6), warm);
    this.hemi.groundColor.copy(_HEMI_GND).lerp(_HEMI_GND_ST, warm);
    this.hemi.intensity *= 1 + 0.35 * warm * day;
    // the player (MToon, lit by the hemisphere) stays readable at night and under cloud, when the sun does little
    this.hemi.intensity = THREE.MathUtils.lerp(this.hemi.intensity, Math.max(this.hemi.intensity, 1.1 * night + 1.5 * flat * day), low);
    su.uDay.value = day * (1 - 0.45 * gloom); // a grey sky under a storm
    su.uFlat.value = flat * low;
    this.sunSprite.position.copy(L).multiplyScalar(8000).add(this.camera.position);
    this.sunSprite.visible = L.y > -0.05 && flat < 0.8 && !this.osm?.rail?.down; // (not down in a station)
    const skyCol = new THREE.Color().setRGB(0.42, 0.6, 0.92).lerp(new THREE.Color(0.05, 0.08, 0.2), thin).lerp(new THREE.Color(0.32, 0.35, 0.4), gloom * 0.8);
    const fog = new THREE.Color().setRGB(0.62, 0.74, 0.9).lerp(new THREE.Color(0.25, 0.42, 0.8), thin).lerp(new THREE.Color(0.5, 0.53, 0.58), gloom).multiplyScalar(Math.max(0.02, day)).addScalar(wxNow.flash * 0.35);
    // (by day a cool pale blue-cyan, as the reference's distant towers ~(144, 184, 195); warm only at golden hour)
    const haze = new THREE.Color(0.55, 0.73, 0.86).lerp(_C1.setRGB(0.96, 0.66, 0.44), gold).lerp(_C1.setRGB(0.7, 0.72, 0.76), flat).multiply(rgb(_C1, key.haze)).multiplyScalar(Math.max(0.15, day))
      .lerp(_C1.setRGB(0.035, 0.045, 0.095).lerp(rgb(_C2, key.hazeN), this.cityK).lerp(_C2.setRGB(0.3, 0.24, 0.48), twi * (1 - 0.7 * flat)), THREE.MathUtils.smoothstep(night, 0.3, 1));
    fog.lerp(haze, low * 0.9);
    skyCol.lerp(new THREE.Color(0.3, 0.58, 0.84).lerp(_C1.setRGB(0.4, 0.42, 0.46), flat), low); // a clear, slightly cyan anime blue overhead
    // what the post passes and the shaders do with it (main.js reads this.look; the toon materials read U)
    const lk = this.look; lk.night = THREE.MathUtils.smoothstep(night, 0.2, 1);
    lk.exposure = THREE.MathUtils.lerp(1.05, 1.0 + 0.1 * flat + 0.04 * gold + 0.15 * night, low);
    // (white paint in full sun comes to about 1.4: by day only what is brighter than that glows, or the Scramble's
    // stripes and every white table top flood the picture with light)
    lk.bloomT = THREE.MathUtils.lerp(1.5, 0.95, night); lk.bloomS = THREE.MathUtils.lerp(0.32, 0.45, night); lk.peak = low > 0.5 ? THREE.MathUtils.lerp(12, 2.4, night) : 64; // (and after dark only the lights themselves, with a small halo: a shop's vending machine was a white cloud)
    lk.warm = (1 + 0.8 * gold) * (1 - 0.7 * flat) * (1 - 0.5 * night);
    this.streetRim = 0.7 + 0.9 * gold - 0.55 * flat - 0.3 * night;
    let fogK = (1 / 160000) * Math.exp(-this.pos.y / 9000) + 1 / 4e6;
    // reported visibility (rain, snow, fog, haze) closes the view in when you're down in it
    if (this.wx?.vis > 0) fogK = Math.max(fogK, (2.3 / Math.max(300, this.wx.vis)) * wxNow.under);
    // the anime-street look: a cool blue haze that softens the city a few hundred metres out
    // (down in them it starts 40 m off: about 10 % at 150 m, a third at 500, two thirds at 1.2 km, never quite all; see
    // haze() in osm/shading/common.js. From the air it opens out again, to see the city by)
    const hAgl = this.pos.y - (gh || 0), near = 1 - THREE.MathUtils.smoothstep(hAgl, 60, 500);
    fogK = Math.max(fogK, (1 / THREE.MathUtils.lerp(2100 - 800 * flat - 500 * gold, 1080 - 380 * flat - 300 * gold, near)) * (1 - THREE.MathUtils.smoothstep(hAgl, 150, 3000)));
    // the imagined 2087 layer: the space elevator and the orbital ring
    const tmpP = { x: 0, z: 0 };
    this.future.update(dt, {
      day,
      project: (lat, lon, out) => { project(this.origin, lat, lon, tmpP); return out.set(tmpP.x, 0, tmpP.z); },
    });
    // the streets get wet in the rain and dry off slowly; on a city night they keep a light sheen
    const forceWet = import.meta.env.DEV ? parseFloat(new URLSearchParams(location.search).get('wet')) : NaN;
    const rainNow = THREE.MathUtils.clamp((wxNow?.mmh || 0) / 1.5, 0, 1) * (wxNow?.under ?? 1);
    this.wet = Math.max(rainNow, (this.wet || 0) - dt / 600);
    const wet = Number.isFinite(forceWet) ? forceWet : Math.max(this.wet, (1 - day) * (0.2 + 0.2 * this.cityK));
    // what glass and puddles mirror: the haze by day; after dark a cooler blue than the haze, or every window goes maroon
    const skyH = fog.clone().lerp(_C1.setRGB(0.05, 0.065, 0.16).lerp(_C2.setRGB(0.17, 0.2, 0.42), twi), night * low * 0.8);
    const skyZ = skyCol.clone().multiplyScalar(Math.max(0.03, day)).lerp(_C1.setRGB(0.06, 0.12, 0.32), twi * night * low);
    this.osm.update(dt, { lat: this.info.lat, lon: this.info.lon, agl: this.pos.y - (gh || 0), fog, wet, fogK, hour: this.localHour, skyZ, skyH }, this.camera.position, day);
    this.drive.floatParked(dt);
    setWindFrom(this.wx?.windFrom);
    this.water.update(dt, focus, this.camera, { sun: L, sunCol: _C1.copy(this.sun.color).multiplyScalar(this.sun.intensity / 3), day, wind: this.wx?.wind, windFrom: this.wx?.windFrom, marine: this.sea, rain: wxNow.under * (this.wx?.snow ? 0 : wxNow.mmh), originM: this.originM });
    const OU = this.osm.U;
    OU.uAmb.value.lerp(amb, low); // (the layer sets a plain day/night fill; down in the streets ours wins)
    OU.uRim.value = this.streetRim;
    this.setAir(low, { day, night, gold, flat, twi, inHall, key, fog, L });
    OU.uSunTint.value.setRGB(0.84, 0.76, 0.64).lerp(_C1.setRGB(1, 0.96, 0.9), low); // (a touch warm: sunlit asphalt in the references ~(162, 155, 151))
    charLight(this, low, night);
    this.lampLights(dt, night * low);
    if (low > 0.5) (this.nightLights ||= new NightLights(this)).update(dt, night);
    this.life.update(dt * (this.lifeK === 0 ? 1e-4 : 1), this.pos, this.pos.y - (gh || 0), this.info.lat, this.info.lon); // (lifeK 0: a mission in which time has stopped for everyone but you)
    this.groundShade.update(this, focus, low > 0.5); // (once everyone has taken their step)
    if (this.ambientFx || low > 0.5) (this.ambientFx ||= new AmbientFx(this)).update(dt, focus, { on: low > 0.5 && !this.osm.rail?.down, day, night, gold, flat, inHall, rain: this.wx?.snow ? 0 : rainNow }); // (steam, leaves, splashes, dust)
    for (const lu of this.levelMats.filter(Boolean).slice(0, 1)) { // (one set for all the levels: levelMat)
      if (!lu) continue;
      lu.uTime.value = this.time;
      lu.uCam.value.copy(this.camera.position);
      lu.uSun.value.copy(L);
      lu.uDay.value = day;
      lu.uFog.value.copy(fog);
      lu.uFogK.value = fogK;
      lu.uStreet.value += ((this.streetLevel ? 1 : 0) - lu.uStreet.value) * Math.min(1, dt * 2);
      lu.uSky.value.copy(skyCol);
    }

    // cloud layers follow the camera (curvature is applied in their shader); drawn far-to-near so
    // the sheets layer correctly whether you are below, inside or above the deck
    const cu = this.cloudU;
    // fewer cumulus sheets on lighter quality settings (each is a full-screen noise pass)
    const sheets = { ultra: 3, high: 2, mobile: 1, low: 1 }[this.app.quality] ?? 3;
    this.cloudLayers.forEach((c, i) => {
      c.visible = i === 0 || i === 1 || (sheets === 3) || (sheets === 2 && i === 3);
      c.position.set(this.camera.position.x, c.userData.h, this.camera.position.z);
      c.renderOrder = 12 - Math.abs(c.userData.h - this.camera.position.y) / 1e5;
    });
    cu.uCam.value.copy(this.camera.position);
    cu.uOrigin.value.set(this.origin.lat, this.origin.lon);
    cu.uOffset.value.set(this.originM.x, this.originM.z);
    cu.uSun.value.copy(L); cu.uDay.value = day; cu.uFog.value.copy(fog); cu.uFogK.value = fogK; cu.uTime.value = this.time;
    if ((this.tileAcc += dt) > 0.25) { this.tileAcc = 0; this.updateTiles(); }
    // imagery: the tile's own once it arrives; until then the matching corner of the nearest loaded
    // parent (same satellite mosaic, just softer) rather than the 2k global map, which differs in
    // colour and showed up as squares while tiles streamed in
    for (const m of this.meshes.values()) {
      const t = m.userData.t, u = m.material.uniforms, wr = this.water.rect, ur = this.osm.urban.rect, tn = 2 ** t.z;
      u.uWaterXf.value.set((m.userData.ux / tn - wr.x) / wr.z, (t.y / tn - wr.y) / wr.z, 1 / tn / wr.z, 0);
      u.uUrbanXf.value.set((m.userData.ux / tn - ur.x) / ur.z, (t.y / tn - ur.y) / ur.z, 1 / tn / ur.z, 0);
      if (t.tex && u.uMap.value === t.tex && u.uHasMap.value) continue;
      const src = t.tex ? { t, k: 1, ox: 0, oy: 0 } : ancestor(t, 'tex');
      u.uMap.value = src ? src.t.tex : null;
      u.uHasMap.value = src ? 1 : 0;
      if (src) u.uMapXf.value.set(src.ox, src.oy, src.k);
    }

    const agl = this.pos.y - (gh || 0);
    Object.assign(this.info, { alt: this.pos.y, agl, speed: this.speed, mach: this.speed / 340, autopilot: this.autopilot, canOrbit: this.pos.y > 80000, salvage: this.debris.total(), salvageCap: this.debris.cap, onFoot: this.walk.active, driving: this.drive.active, ride: this.ride.active ? this.ride.info : null, seated: this.walk.active && !!this.walk.sat, aboard: this.walk.active && this.walk.aboard ? { type: this.walk.aboard.car.type, slow: this.walk.aboard.slow } : null, nearRide: (() => { const r = this.app.together?.rideNear(); return r && { type: r.car.type, name: r.name }; })(), nearSeat: !!this.walk.seatNear, nearVend: this.walk.vendNear?.kind || null, nearTrain: (!this.walk.held && this.rideNear()) || false, nearLift: (this.walk.active && !this.walk.loading && !this.walk.held && this.osm.rail?.liftNear(this.walk.pos)) || null, arcade: null, nearArcade: this.arcade.near(), air: this.air.active ? this.air.info : null, vehicle: this.drive.car?.type, carHealth: this.drive.car?.health ?? 1, repairCost: this.drive.active ? this.drive.repairCost() : 0, race: this.drive.raceInfo, nearCar: this.walk.active && !this.walk.held && (this.drive.nearestParked(this.walk.pos)?.type || false), nearStreet: this.walk.active && !this.walk.held && !this.walk.loading && !this.mission && (this.drive.street.near(this.walk.pos)?.type || null), nearBoat: this.walk.active && !!this.drive.nearestParked(this.walk.pos)?.spec.boat, boat: !!this.drive.car?.spec.boat, swimming: this.walk.active && this.walk.ctrl?.state === 'swim', nearTraffic: this.walk.active && !this.walk.held && !this.drive.nearestParked(this.walk.pos) && !!this.life.nearestTraffic(this.walk.pos.x, this.walk.pos.z, 4, this.walk.pos.y), wanted: this.police.info, fight: this.walk.active ? this.fight.info : null, job: this.career.info, board: this.career.boardInfo, atHome: this.career.atHome, canLand: !this.walk.active && !this.drive.active && !this.air.active && !this.ride.active && !this.dropCar && !this.dropAir && agl < 400 && !this.walk.loading });
    this.updateNav();
  }

  // move the floating origin to where you are now
  recenter() {
    const dx = this.pos.x, dz = this.pos.z;
    this.origin = { lat: this.info.lat, lon: this.info.lon };
    this.originM.x = (this.originM.x + dx) % 1e6;
    this.originM.z = (this.originM.z + dz) % 1e6;
    if (this.flyPt) { this.flyPt.x -= dx; this.flyPt.z -= dz; } // the fly-by camera shifts with the world
    this.walk.shift(dx, dz);
    this.drive.shift(dx, dz);
    this.air.shift(dx, dz);
    this.life.shift(dx, dz);
    this.police.shift(dx, dz);
    this.gps.shift(dx, dz);
    this.career.shift(dx, dz);
    this.fight.shift(dx, dz);
    this.debris.shift(dx, dz);
    this.water.shift(dx, dz);
    if (this.walk.active || this.drive.active || this.air.active || this.ride.active) { this.camera.position.x -= dx; this.camera.position.z -= dz; }
    if (this.ride.active) { this.ride.eye.x -= dx; this.ride.eye.z -= dz; }
    this.pos.x = 0; this.pos.z = 0;
    this.tileAcc = 99;
  }

  // ---------------- on foot
  // is the place a drop comes down on all there: its ground at the finest level (it rose or fell by ten metres on a cliff when that
  // came in after you), and the city round it?
  dropReady() { return this.heightZoom(this.info.lat, this.info.lon) >= Math.min(14, this.zc || 14) && this.osm.settled(DROP_ROOM); }
  // step out onto the ground below (LAND, or a walking drop)
  land() {
    this.autopilot = false;
    this.speed = 0;
    const at = this.streetSpot(this.pos.x, this.pos.z);
    const x = at ? at.x : this.pos.x, z = at ? at.z : this.pos.z;
    const gh = this.groundAtXZ(x, z);
    // (its street may lie on a bridge or a bank: on that, not under it)
    this.walk.start(new THREE.Vector3(x, Math.max(gh, this.standAtXZ(x, z, gh + 1.2) ?? gh) + 0.5, z), at ? at.yaw : Math.PI - this.yaw).then(() => { this.craft.visible = false; });
  }
  // the pavement (or road edge) of the nearest street within 60 m, clear of buildings, facing along the street:
  // the low look-down-the-street framing of an anime city frame, instead of nose to a wall
  streetSpot(x, z) {
    // a street, else a pedestrian street or footpath (stood on, not beside). Where all of it near you runs through or
    // hard against a building (a gateway, an arcade, a courtyard), the next one, then any open ground
    // (and further and further off: a stadium, a palace and its gardens, a pier. Never a motorway's hard shoulder)
    const fast = (q) => q.cls === 'motorway', free = (at) => at && roomAt(this.near, this.ground, at.x, at.z);
    for (const far of [60, 160, 420]) {
      for (const paths of [false, true]) {
        const r = this.osm.nearestRoad(x, z, far, paths ? 0 : 2.4, paths, fast), at = r && this.spotOn(r, x, z);
        if (free(at)) return at;
      }
      let tries = 0;
      for (let d = far === 60 ? 0 : far * 0.4; d <= Math.min(far * 1.5, 420) && tries < 12; d += Math.max(3, far / 20)) for (let k = 0, n = Math.max(1, Math.min(40, Math.round(d * 1.2))); k < n && tries < 12; k++) {
        const a = (k / n) * Math.PI * 2, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
        if (!this.openAt(px, pz, 2.5) || this.osm.inTraffic(px, pz) || this.water?.at(px, pz, _wat)) continue;
        const at = { x: px, z: pz, yaw: d ? Math.atan2(px - x, pz - z) : Math.PI - this.yaw }; tries++;
        if (free(at)) return at;
      }
    }
    return null;
  }
  // where a car is set down for a drop on (x, z): on the nearest street, at a place along it with no building over it or hard
  // against it; far from any, in the open
  carSpot(x, z) {
    const r = this.osm.nearestRoad(x, z, 600), P = r?.road.pts;
    if (r) for (const d of [0, 8, -8, 16, -16, 28, -28, 45, -45, 70, -70]) {
      let i = r.i, left = Math.abs(d), ax = r.x, az = r.z; const w = Math.sign(d) || 1;
      for (; i >= 0 && i * 2 + 3 < P.length; i += w) { const j = w > 0 ? i + 1 : i, ex = P[j * 2] - ax, ez = P[j * 2 + 1] - az, L = Math.hypot(ex, ez); if (L >= left) { if (L) { ax += (ex / L) * left; az += (ez / L) * left; } left = 0; break; } left -= L; ax = P[j * 2]; az = P[j * 2 + 1]; }
      if (!left && this.openAt(ax, az, 1.4)) return { x: ax, z: az };
    }
    return r || this.streetSpot(x, z) || { x, z };
  }
  // out of a wall, a pit or the ground, on to the nearest street (the pause menu's BACK TO THE STREET, and by itself: updateOnFoot)
  // the lift you stand by: on to its next floor, or up to the street where it has only the one
  useLift() {
    const W = this.walk, R = this.osm.rail, q = R?.liftNear(W.pos); if (!q) return false; if (!q.to) return this.unstick();
    if (this.mission || !W.active || W.loading || !W.ctrl) return false;
    const at = R.liftTo(q), yaw = Math.atan2(-at.out[0], -at.out[1]);
    W.letGo(); W.ctrl.spawn(new THREE.Vector3(at.x, at.y + 0.1, at.z), yaw); W.safe.pos.copy(W.ctrl.pos); W.safe.yaw = yaw; W.camYaw = yaw + Math.PI; W.snap = true; W.colT = 0; return true;
  }
  unstick(say = true) {
    if (this.mission || this.arcade.active || this.ride.active || this.air.active) return false;
    if (this.drive.active) {
      const c = this.drive.car, at = this.carSpot(c.pos.x, c.pos.z), r = this.osm.nearestRoad(at.x, at.z, 30); if (c.spec.boat) return false;
      const hint = r ? this.osm.roadHeightAt(r) : undefined; let yaw = r ? Math.atan2(r.dx, -r.dz) : c.yaw; if (Math.cos(yaw - c.yaw) < 0) yaw += Math.PI;
      c.vel.set(0, 0, 0); c.place(at.x, at.z, yaw, (a, b) => this.standAtXZ(a, b, hint));
    } else {
      const W = this.walk; if (!W.active || W.loading || !W.ctrl) return false;
      const at = this.streetSpot(W.pos.x, W.pos.z); if (!at) return false;
      W.letGo();
      W.ctrl.spawn(new THREE.Vector3(at.x, this.groundAtXZ(at.x, at.z) + 0.3, at.z), at.yaw); W.safe.pos.copy(W.ctrl.pos); W.safe.yaw = at.yaw; W.camYaw = at.yaw + Math.PI; W.snap = true; W.colT = 0;
    }
    if (say) emit('toast', { text: 'Back on the street', kind: '' });
    return true;
  }
  // a place to stand along the road r (osm.nearestRoad): beside its nearest point, else up to 60 m either way along it
  spotOn(r, x, z) {
    const P = r.road.pts, last = P.length / 2 - 2, foot = r.road.cls === 'path' || r.road.cls === 'track';
    const off = foot ? Math.max(0, r.road.hw - 1.2) : r.road.hw + (r.road.sw ? r.road.sw * 0.5 : 1.1);
    // look the longer way down the street
    const dir = r.i + r.u < (P.length / 2 - 1) / 2 ? 1 : -1;
    for (let d = 0; d <= 60; d += 5) for (const w of d ? [dir, -dir] : [dir]) {
      let i = r.i, left = d, at = r;
      if (d) { // (d metres on along its line)
        let ax = r.x, az = r.z;
        for (at = null; ; i += w) {
          const j = w > 0 ? i + 1 : i;
          if (i < 0 || i > last) break;
          const ex = P[j * 2] - ax, ez = P[j * 2 + 1] - az, L = Math.hypot(ex, ez);
          if (L >= left && L > 0) { at = { x: ax + ex / L * left, z: az + ez / L * left, dx: ex / L * w, dz: ez / L * w }; break; }
          left -= L; ax = P[j * 2]; az = P[j * 2 + 1];
        }
        if (!at) continue;
      }
      const nx = -at.dz, nz = at.dx, side = (x - r.x) * nx + (z - r.z) * nz >= 0 ? 1 : -1;
      for (const s of [side, -side]) {
        const px = at.x + nx * off * s, pz = at.z + nz * off * s;
        if (this.openAt(px, pz, 0.7) && !this.osm.inTraffic(px, pz)) return { x: px, z: pz, yaw: Math.atan2(at.dx * dir, at.dz * dir) };
      }
    }
    return null;
  }
  // is (x, z) out in the open: under no building, m metres clear of every wall, and not nose to a tree or a vending machine?
  openAt(x, z, m) {
    if (this.osm.postsNear(x, z, 0.9, []).length) return false;
    return !this.osm.collidersNear(x, z, m).some((b) => {
      const P = b.poly;
      if (insideRing(P, x, z)) return true;
      for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) {
        const ex = P[i] - P[j], ez = P[i + 1] - P[j + 1], u = Math.max(0, Math.min(1, ((x - P[j]) * ex + (z - P[j + 1]) * ez) / (ex * ex + ez * ez || 1)));
        if (Math.hypot(P[j] + ex * u - x, P[j + 1] + ez * u - z) < m) return true;
      }
      return false;
    });
  }
  // call the craft back and fly off from where you stand
  takeOff() {
    if (!this.walk.active || this.mission) return;
    const P = this.walk.pos;
    this.pos.set(P.x, Math.max(P.y, this.groundAtXZ(P.x, P.z)) + 40, P.z);
    this.yaw = Math.PI - this.walk.ctrl.yaw; this.pitch = 0.15; this.speed = 90;
    this.walk.stop();
    this.craft.visible = true;
    this.camOff = null; this.flyPt = null;
  }
  // ---------------- driving
  callCar(type = 'sedan') {
    if (this.mission) return this.mission.wheels?.call(type);
    if (!this.walk.active) return;
    const P = this.walk.pos, yaw = Math.PI - this.walk.ctrl.yaw;
    if (BOATS.has(type)) return this.callBoat(type, P, yaw);
    this.walk.stop();
    this.drive.spawnNear(P.x, P.z, type, yaw, P.y);
  }
  // a boat of yours, brought round on the nearest water (from on foot, swimming, or another vehicle at (P, yaw))
  callBoat(type, P, yaw) {
    const was = this.walk.active;
    if (was) this.walk.stop();
    if (this.drive.spawnBoat(P.x, P.z, type, yaw)) return true;
    if (was) this.walk.start(P.clone(), Math.PI - yaw);
    emit('toast', { text: 'No water near enough for a boat here', kind: 'bad' });
    return false;
  }
  enterParked() {
    const c = this.walk.active && this.drive.nearestParked(this.walk.pos);
    if (!c) return;
    this.walk.stop();
    this.drive.enter(c);
  }
  // a bicycle, a scooter or a car standing parked in the street beside you
  takeStreet() {
    if (!this.walk.active || this.walk.loading || !this.walk.ctrl || !this.drive.street.near(this.walk.pos)) return false;
    const p = this.walk.pos.clone(), yaw = Math.PI - this.walk.ctrl.yaw;
    this.walk.stop();
    return this.drive.takeStreet(p, yaw);
  }
  // lat/lon to scene (x, z) on the current floating origin
  toGlobe(x, z) { return unproject(this.origin, x, z); } // (and back)
  toScene(lat, lon) { const o = { x: 0, z: 0 }; project(this.origin, lat, lon, o); return o; }
  // the jobs, GPS and safehouses run while you're on the street (on foot or driving)
  updateCareer(dt) {
    this.career.update(dt, this.time);
    this.career.safehouse(dt);
  }

  // a traffic car right beside you: pull the driver out and take it
  takeTraffic() {
    const c = this.walk.active && this.life.nearestTraffic(this.walk.pos.x, this.walk.pos.z, 4, this.walk.pos.y);
    if (!c) return false;
    const t = this.life.yank(c);
    const car = new Car(t.type, t.model); // (the very one that stood there)
    if (t.paint != null) car.paint = t.paint;
    this.scene.add(car.group);
    car.place(t.pos.x, t.pos.z, t.yaw, (a, b) => this.standAtXZ(a, b, t.pos.y));
    this.walk.stop();
    this.drive.enter(car);
    this.police.crime('jack', t.pos.x, t.pos.z, t.pos.y);
    return true;
  }
  // straight into another vehicle of yours, right here (on foot or from the one you're in)
  swapVehicle(type) {
    if (this.mission) return this.mission.wheels?.call(type);
    if (this.walk.active) return this.callCar(type);
    if (!this.drive.active) return;
    const c = this.drive.car, x = c.pos.x, y = c.pos.y, z = c.pos.z, yaw = c.yaw;
    if (BOATS.has(type) || c.spec.boat) {
      // to or from a boat: the boat comes round on the nearest water; a car from a boat waits on the nearest road
      if (BOATS.has(type)) { const at = c.pos.clone(); this.drive.exit(); if (!this.drive.spawnBoat(at.x, at.z, type, yaw)) { this.drive.enter(c); emit('toast', { text: 'No water near enough for a boat here', kind: 'bad' }); } return; }
      const r = this.osm.nearestRoad(x, z, 150);
      if (!r) { emit('toast', { text: 'No road near enough for a car here', kind: 'bad' }); return; }
      this.drive.exit();
      this.drive.spawnNear(r.x, r.z, type, yaw);
      return;
    }
    this.drive.exit();
    this.drive.spawnNear(x + Math.cos(yaw) * 3, z + Math.sin(yaw) * 3, type, yaw, y);
  }
  exitCar() {
    const at = this.drive.exit();
    if (at) this.walk.start(at.pos, at.yaw);
  }
  // thrown off your board (drive/earthDrive.js): it stays where it hit, you fall as you stood on it (chars/playerDoll.js)
  wipeOut(push) {
    const c = this.drive.car, ch = this.drive.rider; if (!ch) return this.exitCar();
    ch.root.updateWorldMatrix(true, false); const pos = ch.root.getWorldPosition(new THREE.Vector3()), f = new THREE.Vector3(0, 0, 1).transformDirection(ch.root.matrixWorld), yaw = Math.PI - c.yaw;
    this.drive.exit(); this.walk.start(pos.clone(), yaw).then(() => this.walk.fall(pos, Math.atan2(f.x, -f.z), push));
  }
  // walking, driving, riding, or flying low over a city
  // what is drawn: the city, or the room you are in
  get drawn() { return this.arcade.active ? this.arcade.room.scene : this.scene; }
  get streetLevel() { return this.arcade.active || this.walk.active || this.drive.active || this.air.active || this.ride.active || (this.osm.group.visible && this.pos.y - (this.lastGh || 0) < 400); }

  // ---------------- planes and gliders
  launchAir(kind, at, speed) {
    this.walk.stop();
    this.craft.visible = false;
    this.autopilot = false;
    this.air.start(kind, at, this.yaw, speed ?? AIRCRAFT[kind].vbest);
  }
  // from on foot: a glider off whatever you stand on; a plane called in overhead
  launchFromFoot(kind) {
    if (this.mission) return;
    if (!this.walk.active) return;
    const P = this.walk.pos, yaw = Math.PI - this.walk.ctrl.yaw;
    this.yaw = yaw;
    const at = P.clone(); at.y += kind === 'plane' ? 350 : 3;
    this.launchAir(kind, at);
  }
  // leave the aircraft in your exosuit and fly on
  ejectAir() {
    if (!this.air.active) return;
    const a = this.air;
    this.pos.copy(a.pos); this.yaw = a.yaw; this.pitch = 0.1; this.speed = Math.max(80, a.speed);
    a.stop();
    this.craft.visible = true; this.camOff = null; this.flyPt = null;
  }
  updateAirRide(dt, I) {
    const landed = this.air.update(dt, I, this.camera);
    this.pos.copy(this.air.pos);
    this.updateGeo();
    if (Math.hypot(this.pos.x, this.pos.z) > RECENTER) this.recenter();
    this.speed = this.air.speed;
    this.craft.visible = false;
    if (landed) {
      const p = this.air.pos.clone(), yaw = this.air.yaw;
      this.air.stop();
      this.yaw = yaw;
      const at = this.openAt(p.x, p.z, 0.4) ? null : this.streetSpot(p.x, p.z); // (not in the building you came down on)
      this.walk.start(at ? new THREE.Vector3(at.x, this.groundAtXZ(at.x, at.z) + 0.5, at.z) : new THREE.Vector3(p.x, this.groundAtXZ(p.x, p.z) + 0.5, p.z), at ? at.yaw : Math.PI - yaw);
    }
    const fwd = this.camera.getWorldDirection(new THREE.Vector3());
    this.debrisMarkers = null; // the debris corridor is a flight thing
    this.updateWorld(dt, fwd, this.groundHeight(), false);
  }

  // ---------------- trains: on at a platform beside one with its doors open, off at a station
  // (and the big wheel, at its terminal: flyer.js)
  rideNear() { const P = this.walk.active && !this.walk.loading && this.walk.pos; return !P ? null : this.trainRide.near(P) ? 'train' : this.flyerRide.near(P) ? 'wheel' : null; }
  boardTrain() {
    const kind = this.rideNear();
    if (!kind) return false;
    this.ride = kind === 'wheel' ? this.flyerRide : this.trainRide;
    const hit = this.ride.near(this.walk.pos);
    this.walk.stop();
    this.ride.board(hit);
    return true;
  }
  alightTrain() {
    const at = this.ride.active && this.ride.alightAt();
    if (!at) return false;
    this.ride.stop();
    this.walk.start(at.pos, at.yaw);
    return true;
  }
  updateRiding(dt, I) {
    if (I.dodge && this.alightTrain()) return;
    this.pos.copy(this.ride.eye.lengthSq() ? this.ride.eye : this.camera.position);
    this.updateGeo();
    if (Math.hypot(this.pos.x, this.pos.z) > RECENTER) this.recenter();
    this.speed = this.ride.R?.v || 0;
    this.craft.visible = false;
    const fwd = this.camera.getWorldDirection(new THREE.Vector3());
    this.debrisMarkers = null;
    this.updateWorld(dt, fwd, this.groundHeight(), false); // (the trains move in here)
    if (this.ride.active) this.ride.update(dt, I, this.camera); // then you, with the car you're in
  }

  updateDriving(dt, I) {
    Car.night = this.osm.U.uNight.value;
    const M = this.mission; if (M) { M.update(dt, I); if (!this.drive.active || this.mission !== M) return; } // (it can have you out of the car: a wreck, or the end of it)
    this.drive.update(dt, I, this.camera);
    const dc = this.drive.car;
    if (!M) this.police.update(dt * this.drive.timeScale, { pos: dc.pos, vel: dc.vel, car: dc });
    this.fight.update(dt, dt, null, null, null, dc);
    if (!M) this.updateCareer(dt);
    this.pos.copy(this.drive.car.pos);
    this.updateGeo();
    if (Math.hypot(this.pos.x, this.pos.z) > RECENTER) this.recenter();
    this.speed = Math.abs(this.drive.car.speed);
    this.craft.visible = false;
    const fwd = this.camera.getWorldDirection(new THREE.Vector3());
    this.debrisMarkers = null; // the debris corridor is a flight thing
    this.updateWorld(dt * this.drive.timeScale, fwd, this.groundHeight(), false); // (hit-stop and slow-mo slow the city too)
  }

  // the vending machine at hand, on the street or in an arcade: its front opens as a panel
  openVend() { const k = this.arcade.active ? this.arcade.vend?.kind : this.walk.vendNear?.kind; if (!k) return false; this.app.hud.open('vend:' + k); return true; }
  // a can, a snack or a card out of it. → what the panel says of it, or null
  buyVend(id) {
    const s = this.app.state, W = s.wallet, kit = this.walk.sword?.kit, price = id === 'card' ? PACK : GOODS[id]?.price; if (!price) return null;
    if (W.credits < price) { emit('toast', { text: `Needs ${price} credits`, kind: 'bad' }); return null; }
    let out;
    if (id === 'card') { out = draw(s); if (!out) return null; audio.play(out.level > 1 && !out.shone ? 'perfect' : 'awaken', { vol: 0.7 }); }
    else { this.boosts.take(id, { heal: (n) => this.fight.heal(n), dashes: () => { if (kit) { kit.dashes = kit.K.dashN; kit.dashCd = 0; } }, ult: (n) => { if (kit) kit.ult = Math.min(1, kit.ult + n); } }); out = { id }; have(this.app.mode === 'ship' ? this.app.shipView.char : this.arcade.active ? this.arcade.ch : this.walk.ch, id); audio.play('kerb', { vol: 0.7 }); audio.play('perfect', { vol: 0.5, gap: 0 }); }
    W.credits -= price; haptic('light'); emit('changed'); return out;
  }
  updateOnFoot(real, I) {
    this.boosts.update(real); for (const o of [this.walk.ctrl, this.walk.sword?.kit]) if (o) o.boost = this.boosts;
    // slow motion (a perfect dodge, a chain, the last blow of a fight) slows the whole street
    const dt = real * this.fight.timeScale(), M = this.mission;
    if (M) M.update(real, I); // (an extraction mission: render/mission. It comes first, so that what it says of your controls counts)
    if (M && !this.walk.active) return; // (into your car)
    // E: get into a parked car of yours, or take one out of the traffic (in a fight, E is the dash)
    if (I.dodge && !this.mission && !this.walk.held && !this.walk.loading && !(this.walk.ctrl && this.fight.engaged(this.walk.pos, 14))) { if (this.arcade.enter()) return; if (this.openVend()) return; if (this.boardTrain()) return; if (this.useLift()) return; if (this.app.together.rideWith()) return; if (this.drive.nearestParked(this.walk.pos)) { this.enterParked(); return; } if (this.takeStreet()) return; if (this.takeTraffic()) return; if (this.walk.sitDown()) return; }
    this.arcade.ahead(real);
    this.walk.update(real * this.fight.beat(), I, this.camera, this.fight);
    if (this.walk.ctrl) {
      if (this.walk.aboard) this.fight.update(dt, dt, null, null, null, this.walk.aboard.car); else this.fight.update(dt, real, I, this.walk.ctrl, this.walk.sword);
      if (!this.mission) { this.police.update(dt, { pos: this.walk.pos, vel: this.walk.ctrl.vel, car: null }); this.updateCareer(dt); }
    }
    // (inside a wall or under the ground, twice in a row: the city that came in round you built over the place)
    if (!M && this.walk.ctrl && !this.walk.loading && (this.shutT = (this.shutT || 0) + real) > 0.6) { this.shutT = 0; this.shutN = !this.walk.held && this.walk.ctrl.state !== 'climb' && buried(this, this.walk.pos) ? (this.shutN || 0) + 1 : 0; if (this.shutN > 1) { this.shutN = 0; this.unstick(false); } }
    this.pos.copy(this.walk.pos);
    this.updateGeo();
    if (Math.hypot(this.pos.x, this.pos.z) > RECENTER) this.recenter();
    this.speed = Math.hypot(this.walk.ctrl.vel.x, this.walk.ctrl.vel.z);
    const fwd = this.camera.getWorldDirection(new THREE.Vector3());
    this.debrisMarkers = null; // the debris corridor is a flight thing
    this.updateWorld(dt, fwd, this.groundHeight(), false);
  }

  // ---------------- camera views (VIEW button / C key)
  cycleView() {
    const i = EARTH_VIEWS.indexOf(this.view);
    this.view = EARTH_VIEWS[(i + 1) % EARTH_VIEWS.length];
    this.camOff = null;
    this.flyPt = null;
    this.lookYaw = 0; this.lookPitch = this.view === 'free' ? 0.25 : 0;
    return this.view;
  }

  setFov(f) {
    if (Math.abs(this.camera.fov - f) > 0.01) { this.camera.fov = f; this.camera.updateProjectionMatrix(); }
  }

  updateCamera(dt, fwd, suit) {
    // portrait phones see a narrow slice horizontally: sit further back so the craft doesn't fill it
    const cam = this.camera, k = suit ? 0.4 : 1, z = (this.camZoom ?? 1) * portraitPullback(cam.aspect);
    const camYaw = this.yaw + this.lookYaw;
    cam.up.set(0, 1, 0);
    if (this.view !== 'flyby') this.setFov(62);
    this.craft.visible = !(this.view === 'cockpit' && suit); // inside the helmet you don't see the suit
    if (this.view === 'cockpit') {
      // pilot's eye: just above the canopy (skiff) or behind the visor (suit); drag to look around
      cam.position.copy(this.craft.localToWorld(new THREE.Vector3(0, suit ? 0.6 : 0.74, suit ? 0.35 : 1.45)));
      const dir = new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(-this.lookPitch, -this.lookYaw, 0, 'YXZ'))
        .applyQuaternion(this.craft.quaternion);
      cam.lookAt(cam.position.clone().add(dir));
      return;
    }
    if (this.view === 'flyby') {
      // a fixed camera beside the flight path: you streak past it, then it jumps ahead again
      const lead = Math.max(60, this.speed * 1.5) * k;
      const side = new THREE.Vector3(-fwd.z, 0, fwd.x).normalize();
      const rel = this.flyPt ? this.flyPt.clone().sub(this.pos) : null;
      if (!rel || rel.dot(fwd) < -lead * 0.8 || rel.length() > lead * 3) {
        this.flyPt = this.pos.clone().addScaledVector(fwd, lead).addScaledVector(side, (18 + this.speed * 0.012) * k * z)
          .add(new THREE.Vector3(0, (3 + this.speed * 0.004) * k, 0));
        const gh = this.groundAt(this.flyPt);
        if (gh !== null) this.flyPt.y = Math.max(this.flyPt.y, gh + 20);
      }
      cam.position.copy(this.flyPt);
      cam.lookAt(this.pos);
      // a tracking camera zooms in: keep the craft about the same size on screen however far it is
      this.setFov(THREE.MathUtils.clamp(2 * Math.atan((14 * k) / cam.position.distanceTo(this.pos)) / D2R, 3, 62));
      return;
    }
    if (this.view === 'overhead') {
      // straight down on the craft, nose pointing up the screen
      cam.position.copy(this.pos).add(new THREE.Vector3(0, 60 * k * z, 0)).addScaledVector(fwd, -2 * k);
      cam.up.set(fwd.x, 0, fwd.z).normalize();
      cam.lookAt(this.pos);
      return;
    }
    // CHASE (eases back behind you) and FREE (orbit the craft anywhere, zoom with wheel / pinch).
    // The smoothing runs on the offset from the craft, not on the absolute camera position: at
    // entry speed (7.6 km/s) an absolute lerp trails by over a kilometre, and a floating-origin
    // recenter would make the camera fly 30 km to catch up.
    const back = new THREE.Vector3(-Math.sin(camYaw), 0, Math.cos(camYaw));
    const d = 16 * k * z;
    const want = this.view === 'free'
      ? back.multiplyScalar(d * Math.cos(this.lookPitch)).add(new THREE.Vector3(0, d * Math.sin(this.lookPitch), 0))
      : back.multiplyScalar(d * Math.cos(this.lookPitch)).add(new THREE.Vector3(0, (4 * z + 16 * z * Math.sin(this.lookPitch)) * k, 0));
    if (!this.camOff || this.camOff.distanceTo(want) > 200 * z) this.camOff = want.clone();
    else this.camOff.lerp(want, 1 - Math.exp(-(this.view === 'free' ? 12 : 6) * dt));
    cam.position.copy(this.pos).add(this.camOff);
    // keep the camera out of the ground
    const gh = this.groundAt(cam.position);
    if (gh !== null && cam.position.y < gh + 3) cam.position.y = gh + 3;
    cam.lookAt(this.view === 'free' ? this.pos : this.pos.clone().addScaledVector(fwd, 8 * k));
  }

  // Autopilot: great-circle course, climb into the hypersonic corridor for long legs, descend on approach.
  fly(dt) {
    const { d, b } = gc(this.info.lat, this.info.lon, this.target.lat, this.target.lon);
    // cruise high where the air is thin, then follow a ~1:7 glide slope down to 1.5 km on arrival
    const cruise = d > 2500e3 ? 85000 : 60000;
    const altT = Math.max(Math.min(cruise, 1500 + d * 0.15), (this.groundHeight() || 0) + 600);
    let dy = b - this.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.yaw += THREE.MathUtils.clamp(dy, -0.5 * dt, 0.5 * dt);
    const vs = THREE.MathUtils.clamp((altT - this.pos.y) * 0.04, -this.speed * 0.35, this.speed * 0.35);
    const pitchT = Math.asin(THREE.MathUtils.clamp(vs / Math.max(50, this.speed), -0.9, 0.9));
    this.pitch += THREE.MathUtils.clamp(pitchT - this.pitch, -0.4 * dt, 0.4 * dt);
    const vT = Math.min(this.vmax(this.pos.y), 160 + d / 25);
    this.speed += THREE.MathUtils.clamp(vT - this.speed, -350 * dt, 250 * dt);
    if (d < 3000) {
      this.autopilot = false;
      emit('toast', { text: `Arrived over ${this.target.name}`, kind: 'good' });
      haptic('medium');
    }
  }

  updateNav() {
    const out = [];
    const W = innerWidth, H = innerHeight, v = new THREE.Vector3(), tmp = { x: 0, z: 0 };
    const add = (p, kind) => {
      const { d } = gc(this.info.lat, this.info.lon, p.lat, p.lon);
      project(this.origin, p.lat, p.lon, tmp);
      const dd = (tmp.x - this.camera.position.x) ** 2 + (tmp.z - this.camera.position.z) ** 2;
      v.set(tmp.x, Math.max(0, this.groundHeight(p.lat, p.lon) ?? 0) - dd / (2 * R), tmp.z).project(this.camera);
      const behind = v.z > 1;
      out.push({ x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H, on: !behind && Math.abs(v.x) < 1 && Math.abs(v.y) < 1, behind, label: p.name, km: d / 1000, kind });
    };
    if (this.target) add(this.target, 'dest');
    // live cyclones within 2500 km
    for (const p of stormPlaces()) {
      if (this.target?.id === p.id) continue;
      if (gc(this.info.lat, this.info.lon, p.lat, p.lon).d < 2.5e6) add({ ...p, name: `🌀 ${p.name} · ${p.storm.kmh} km/h` }, 'storm');
    }
    this.info.wx = this.wx;
    for (const p of PLACES) {
      if (p === this.target) continue;
      if (gc(this.info.lat, this.info.lon, p.lat, p.lon).d < 400e3) add(p, 'home');
    }
    this.info.markers = this.debrisMarkers ? out.concat(this.debrisMarkers) : out;
    if (this.target) {
      const { d } = gc(this.info.lat, this.info.lon, this.target.lat, this.target.lon);
      this.info.target = { name: this.target.name, km: d / 1000, eta: d / Math.max(150, this.speed) };
    } else this.info.target = null;
  }

  // Station sub-point → where you enter the atmosphere.
  static subPoint(dirScene, t) {
    const s = dirScene.clone().normalize().applyQuaternion(bodyQuat('earth', t).invert());
    return { lat: Math.asin(THREE.MathUtils.clamp(s.y, -1, 1)) / D2R, lon: Math.atan2(-s.z, s.x) / D2R };
  }
}
