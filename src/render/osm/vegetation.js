import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshoptSimplifier } from 'meshoptimizer';

// THE WORLD'S VEGETATION: which plant grows where, and the plants themselves.
//
// Species (generated with Tripo3D, scripts/tripo-generate.mjs --veg; shrunk into public/veg by
// scripts/build-vehicles.mjs --veg) are picked per plant from where it stands: the climate of its latitude and
// longitude (tropics, deserts, the Mediterranean, temperate and boreal forest, Japan and East Asia), its height
// above the sea against the local tree line (firs and pines up the mountains, nothing above the line), and what
// placed it (a street tree, a park, a wood, the wild ground read from the satellite photo: osmWorker.js and
// streetProps.js). Each species is drawn at two levels of detail: the model near you, a cut-down copy (meshopt)
// further out.

// h: the plant's usual height in metres (each one varies ±25 %); kind: tree, shrub or grass
export const SPECIES = {
  oak: { h: 11, kind: 'tree' }, zelkova: { h: 10, kind: 'tree' }, ginkgo: { h: 12, kind: 'tree' },
  birch: { h: 12, kind: 'tree' }, maple_jp: { h: 6, kind: 'tree' }, cherry_bloom: { h: 7, kind: 'tree' },
  cherry_leaf: { h: 7, kind: 'tree' }, pine_jp: { h: 8, kind: 'tree' }, fir: { h: 16, kind: 'tree' },
  cypress: { h: 12, kind: 'tree' }, olive: { h: 6, kind: 'tree' }, palm: { h: 12, kind: 'tree' },
  tropical: { h: 11, kind: 'tree' }, acacia: { h: 8, kind: 'tree' }, bamboo: { h: 9, kind: 'tree' },
  cactus: { h: 6, kind: 'shrub' }, scrub: { h: 1.3, kind: 'shrub' }, shrub: { h: 1.2, kind: 'shrub' },
  grass: { h: 0.7, kind: 'grass' },
};
// the files: the earlier street set's trees live in public/hq under other names
const FILE = { zelkova: 'tree_zelkova', ginkgo: 'tree_ginkgo', shrub: 'shrub' };
const fileOf = (n) => (FILE[n] ? `hq/${FILE[n]}.glb` : `veg/${n}.glb`);

let kit = null, pending = null;
export function vegKit() { return kit; }
export function loadVeg() {
  if (pending) return pending;
  const draco = new DRACOLoader().setDecoderPath(`${import.meta.env.BASE_URL}draco/`).setDecoderConfig({ type: 'wasm' });
  const loader = new GLTFLoader().setDRACOLoader(draco);
  const out = {};
  pending = MeshoptSimplifier.ready.then(() => Promise.all(Object.keys(SPECIES).map((n) =>
    loader.loadAsync(`${import.meta.env.BASE_URL}${fileOf(n)}`)
      .then((g) => { out[n] = plant(g.scene, SPECIES[n]); })
      .catch(() => {}), // not generated (yet): that species is left out of the picks
  ))).then(() => { if (Object.keys(out).length) kit = out; return kit; }).finally(() => draco.dispose());
  return pending;
}

// one model: its meshes in one geometry, standing on y = 0 around the origin, 1 m tall (instances scale it to the
// species' height); and a cut-down copy (about a tenth of the triangles) for the distance
function plant(scene, sp) {
  scene.updateMatrixWorld(true);
  const geos = []; let map = null;
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry.clone();
    for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a);
    if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
    g.applyMatrix4(o.matrixWorld);
    geos.push(g);
    map ||= (Array.isArray(o.material) ? o.material[0] : o.material)?.map || null;
  });
  const g = geos.length > 1 ? mergeGeometries(geos) : geos[0];
  g.computeBoundingBox();
  const b = g.boundingBox, hgt = b.max.y - b.min.y || 1;
  g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
  g.scale(1 / hgt, 1 / hgt, 1 / hgt);
  if (!g.attributes.normal) g.computeVertexNormals();
  g.computeBoundingSphere();
  // near: at most ~4000 triangles (the older street trees were made for a few dozen per street, not thousands);
  // far: a few hundred, by clustering (the leaf clumps are separate pieces, which meshopt's careful simplifier will
  // not merge), enough for a tree's silhouette and colours at 100 m and more
  const pos = new Float32Array(g.attributes.position.array);
  const cut = (idx, tris, sloppy) => {
    if (sloppy) return cluster(idx, pos, tris);
    try {
      const [r] = MeshoptSimplifier.simplify(idx, pos, 3, tris * 3, 0.02, []);
      return r.length >= 9 ? r : idx;
    } catch { return idx; }
  };
  let idx = new Uint32Array(g.index.array);
  if (idx.length / 3 > 4500) { idx = cut(idx, 4000, false); g.setIndex(new THREE.BufferAttribute(idx, 1)); }
  const far = g.clone();
  far.setIndex(new THREE.BufferAttribute(cut(idx, sp.kind === 'tree' ? 320 : 140, true), 1));
  return { geo: g, far, map, h: sp.h, kind: sp.kind };
}

// vertex clustering: every vertex snaps to the first vertex of its grid cell, triangles that collapse go; the grid
// coarsens until at most `tris` are left (the model is 1 m tall, centred: cells from 1/40 m up)
function cluster(idx, pos, tris) {
  let best = idx;
  for (let n = 40; n >= 4; n = Math.floor(n * 0.8)) {
    const rep = new Map(), map = new Uint32Array(pos.length / 3), out = [], seen = new Set();
    for (let v = 0; v < map.length; v++) {
      const k = `${Math.floor((pos[v * 3] + 1) * n)},${Math.floor(pos[v * 3 + 1] * n)},${Math.floor((pos[v * 3 + 2] + 1) * n)}`;
      let r = rep.get(k);
      if (r === undefined) { r = v; rep.set(k, v); }
      map[v] = r;
    }
    for (let i = 0; i < idx.length; i += 3) {
      const a = map[idx[i]], b = map[idx[i + 1]], c = map[idx[i + 2]];
      if (a === b || b === c || a === c) continue;
      const k = a < b ? (a < c ? `${a},${b},${c}` : `${c},${a},${b}`) : (b < c ? `${b},${c},${a}` : `${c},${a},${b}`);
      if (seen.has(k)) continue;
      seen.add(k); out.push(a, b, c);
    }
    best = new Uint32Array(out);
    if (out.length / 3 <= tris) break;
  }
  return best;
}

// ---------------------------------------------------------------- where what grows
// the tree line (m above the sea) at a latitude, from real ones: ~3800 m in the tropics, ~2600 m at Fuji's 35°,
// ~2000 m in the Alps, ~1000 m in southern Norway, the sea beyond 70°
const LINE = [[0, 3900], [25, 3800], [35, 2600], [46, 2000], [60, 1000], [70, 100], [90, 0]];
export function treeLine(lat) {
  const a = Math.abs(lat);
  for (let i = 1; i < LINE.length; i++) if (a <= LINE[i][0]) {
    const [a0, h0] = LINE[i - 1], [a1, h1] = LINE[i];
    return h0 + (h1 - h0) * (a - a0) / (a1 - a0);
  }
  return 0;
}
// the climate at (lat, lon): one of tropical, savanna, desert, med, temperate, boreal, tundra; and east Asia
export function climate(lat, lon) {
  const a = Math.abs(lat);
  const asia = lon > 95 && lon < 150 && lat > 18 && lat < 50;
  const japan = lon > 128 && lon < 146.5 && lat > 30 && lat < 46;
  let c;
  if (a > 66) c = 'tundra';
  else if (a > 52) c = 'boreal';
  // deserts: the Sahara and Arabia, the US south-west and northern Mexico, inner Australia, the Atacama
  else if ((lat > 15 && lat < 32 && lon > -17 && lon < 60) || (lat > 23 && lat < 37 && lon > -118 && lon < -103) ||
    (lat > -32 && lat < -20 && lon > 118 && lon < 146) || (lat > -27 && lat < -18 && lon > -71 && lon < -68)) c = 'desert';
  // the Mediterranean, California's coast, central Chile, the Cape, south-west Australia
  else if ((lat > 30 && lat < 45 && lon > -10 && lon < 40) || (lat > 32 && lat < 41 && lon > -124 && lon < -117) ||
    (lat > -38 && lat < -30 && lon > -73 && lon < -70) || (lat > -35 && lat < -31 && lon > 17 && lon < 21) ||
    (lat > -36 && lat < -30 && lon > 114 && lon < 119)) c = 'med';
  // the African savanna
  else if (lat > -22 && lat < 15 && lon > -17 && lon < 45 && !(lat > -5 && lat < 5 && lon < 30)) c = 'savanna';
  else if (a < 27) c = 'tropical'; // (with the subtropical coasts: Miami, Hong Kong, Taipei)
  else c = 'temperate';
  return { c, asia, japan, lat, lon };
}

// pick a species for a plant at (ctx: climate(), elev m, wet 0..1 how green the ground is) placed as habitat
// ('street', 'park', 'conifer', 'shrub', 'wood', 'wild', 'grass'), r a random number 0..1; null: nothing grows here.
// season: the blossom fortnight 0..1 (osmLayer.js season) for Japan's cherries
export function speciesFor(ctx, elev, habitat, r, season = 0) {
  const K = kit;
  if (!K) return null;
  const has = (n) => !!K[n];
  const one = (list) => { // weighted [[name, w], ...], only the generated ones
    const L = list.filter(([n, w]) => w > 0 && has(n));
    let s = L.reduce((a, [, w]) => a + w, 0) * r;
    for (const [n, w] of L) if ((s -= w) <= 0) return n;
    return L.length ? L[L.length - 1][0] : null;
  };
  const line = treeLine(ctx.lat), up = elev / Math.max(1, line); // 1 at the tree line
  if (habitat === 'grass') return up > 1.25 ? null : has('grass') ? 'grass' : null;
  // (shrub: the clipped hedge in its planter box, for streets only; everywhere else the loose scrub)
  if (habitat === 'planter') return one([['shrub', 1]]);
  if (habitat === 'shrub') {
    if (ctx.c === 'desert' && up < 0.6) return one([['scrub', 3], ['cactus', ctx.lon < -100 && ctx.lon > -118 ? 1.5 : 0]]);
    return one([['scrub', 1]]);
  }
  // trees: none above the line; near it, only the hardy mountain conifers, stunted
  if (up > 1.0) return null;
  const cherry = season > 0.05 ? 'cherry_bloom' : 'cherry_leaf';
  const mountain = up > 0.4 || (habitat === 'conifer' && up > 0.25);
  if (ctx.japan) {
    if (mountain) return one([['fir', 4], ['pine_jp', 2], ['birch', up > 0.7 ? 1 : 0]]);
    if (habitat === 'street') return one([['zelkova', 3], ['ginkgo', 3], [cherry, 2.5], ['maple_jp', 0.6]]);
    if (habitat === 'park') return one([[cherry, 4], ['pine_jp', 2], ['maple_jp', 2], ['zelkova', 1.5], ['ginkgo', 1]]);
    if (habitat === 'conifer') return one([['pine_jp', 3], ['fir', 2]]);
    // woods and the wild: mixed broadleaf and pine in the lowlands, bamboo groves in the south
    return one([['zelkova', 2], ['oak', 2], ['pine_jp', 2.5], ['fir', 1 + up * 3], ['maple_jp', 0.4], ['bamboo', ctx.lat < 38 && up < 0.2 ? 1.2 : 0], [cherry, 0.5]]);
  }
  if (mountain) return one([['fir', 5], ['birch', ctx.c === 'boreal' || ctx.c === 'temperate' ? 1 : 0], ['pine_jp', ctx.asia ? 1 : 0]]);
  switch (ctx.c) {
    case 'tundra': return one([['birch', 1], ['fir', 1]]);
    case 'boreal': return one([['fir', 4], ['birch', 3]]);
    case 'desert': return habitat === 'street' || habitat === 'park' ? one([['palm', 4], ['olive', 1]]) : one([['acacia', 1], ['palm', 0.4]]);
    case 'med': return habitat === 'street' ? one([['oak', 1], ['palm', 1.5], ['olive', 1], ['cypress', 0.6]]) : one([['olive', 3], ['cypress', 2], ['oak', 1.5], ['pine_jp', 0.8], ['palm', habitat === 'park' ? 1 : 0]]);
    case 'savanna': return one([['acacia', 5], ['tropical', 1], ['palm', habitat === 'street' ? 2 : 0.3]]);
    case 'tropical': return one([['palm', habitat === 'street' ? 4 : 2], ['tropical', 4], ['bamboo', ctx.asia ? 1 : 0]]);
    default: // temperate
      if (habitat === 'conifer') return one([['fir', 3], ['pine_jp', ctx.asia ? 1 : 0]]);
      if (ctx.asia) return one([['zelkova', 2], ['ginkgo', habitat === 'street' ? 3 : 1], ['oak', 1], ['maple_jp', 1], ['bamboo', habitat === 'wild' && ctx.lat < 33 ? 1 : 0]]);
      return one([['oak', 4], ['zelkova', 2], ['birch', Math.abs(ctx.lat) > 45 ? 2 : 0.6], ['ginkgo', habitat === 'street' ? 0.6 : 0], ['fir', habitat === 'wild' && Math.abs(ctx.lat) > 42 ? 1.5 : 0]]);
  }
}

// how thickly the wild ground grows, from the satellite photo's colour there (rgb 0..1) and the city mask:
// { trees: per 100 m², shrubs, grass } (deep green: forest; pale green: meadow with a few trees; brown: dry scrub;
// grey or white: rock and snow, nothing)
export function wildDensity(rgb, urban, elev, ctx, steep) {
  const [r, g, b] = rgb;
  const lum = 0.3 * r + 0.59 * g + 0.11 * b, green = g - Math.max(r, b);
  if (urban > 0.3 || lum > 0.55 || steep > 0.85) return null;
  const up = elev / Math.max(1, treeLine(ctx.lat));
  let trees = 0, shrubs = 0, grass = 0;
  if (green > 0.015) {
    // dark green is forest (canopy), lighter green open grassland
    const forest = THREE.MathUtils.clamp((0.3 - lum) / 0.15, 0, 1);
    trees = forest * 0.9 + 0.06;
    shrubs = 0.15 + forest * 0.2;
    grass = (1 - forest) * 2.5;
  } else if (r > b + 0.02) { // brown: dry ground
    trees = ctx.c === 'savanna' ? 0.06 : 0.015;
    shrubs = 0.3; grass = ctx.c === 'desert' ? 0.2 : 0.8;
  } else return null; // grey: rock, concrete, water's edge
  if (up > 0.85) { trees *= Math.max(0, (1.0 - up) / 0.15); grass *= 0.6; }
  if (up > 1.0) { shrubs *= 0.4; }
  trees *= 1 - steep * 0.6;
  return { trees, shrubs, grass };
}
