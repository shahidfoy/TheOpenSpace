import * as THREE from 'three';
import { loadKitFile } from './streetKit.js';
import { HeroStretch } from './heroStretch.js';
import { lean } from '../lean.js';
import { SETS, bikesOf } from './streetRides.js';

// THE CITY STRETCHES: at the place you land in New York, Paris or London, some fifty metres of street finished by hand
// with the city's own things (src/data/stretch/<city>.js, built in blender/build_<city>_kit.py), as heroStretch.js does
// for Shibuya, and drawn the same way: a cell of the street is one shape, near, far and small apart.
//
// Those cities have no survey. The street here is the map's (osmLayer.js), and it changes while you stand in it, as
// finer ground comes in; so a stretch waits until the tiles under it are built and can be asked how high the pavement
// lies, stands on that, and stands on it again if a tile is built anew. It goes when you leave.
//
// A site, src/data/stretch/<city>.js:
//   { id, lat, lon, kit: '<city>_kit.glb', KIND, PLACES, LINES, LINE_H, CLEAR?, PAINT? }
//   PLACES  [kind, x, z, degrees, up?]   metres east and south of lat, lon; the front looks 0 south, 90 east, 180 north,
//           270 west; up: how far over the pavement it is hung (a wall piece)
//   LINES   [x0, z0, x1, z1, sag, H0?, H1?]   cords of garland_a/b/c, a metre a piece, LINE_H over the street or, end by
//           end, H0 and H1
//   KIND    as in data/heroStretch.js: { box: [half width, half depth, height, how far its middle lies in front] } is solid
//           to you and to people; big: drawn far off and on a phone; wall: hung on a wall, level whatever the street does.
//             posts: [[x, z, half width, half depth, height], ...]   solid only there, measured from its middle (z in
//                                 front): a shed you walk under. Instead of box.
//           And what it gives off (all optional):
//             lamp: h             a street lamp, its light h metres up: one of the few real lights when it is near you
//             light: { h, color, k, r, out? }   a small light of its own colour (nightLights.js): k strength 0.2 to 0.6,
//                                 r reach in metres, out how far in front of it
//             steam: h            lets off steam h metres up, in front of it
//   CLEAR   [x, z, r, all?]   the map's own small things within r metres are left out (all: its trees and lamps too).
//           Those that would stand in one of ours are left out anyway; its trees, lamps and signals never are, so set
//           yours clear of them.
//   PAINT   { kind: [0xhex, ...] }   what the kind's tinted parts (T_ materials) come in, by place
// Look at a site with ?drop=<city>-walk.
const SITES = Object.values(import.meta.glob('../../data/stretch/*.js', { eager: true })).map((m) => m.default).filter(Boolean);
const NEAR = 400, LEAVE = 520, MAX_AGL = 700, M_DEG = 111195; // m
const D2R = Math.PI / 180, N = 2 ** 14;
const colOf = (lon) => ((lon + 180) / 360) * N;
const rowOf = (lat) => ((1 - Math.log(Math.tan(lat * D2R) + 1 / Math.cos(lat * D2R)) / Math.PI) / 2) * N;
// the map's items (streetProps.js ITEM) that stay whatever: trees, lamps, poles, signals; and what hangs on a wall or
// stands on a roof
const TALL = new Set([0, 1, 2, 3, 14, 15, 49, 50, 51]), HUNG = new Set([16, 17, 19, 20, 21, 25, 34, 35]);
// the ground a kind takes up: [half width, half depth, height, middle in front, middle aside], ...
const solidsOf = (K) => (K?.posts ? K.posts.map(([x, z, w, d, h]) => [w, d, h, z, x]) : K?.box ? [K.box] : []);
const LINE = ['garland_a', 'garland_b', 'garland_a', 'garland_c'];

class Site {
  constructor(layer, def) {
    this.layer = layer; this.view = layer.view; this.def = def;
    this.kinds = def.KIND; this.paint = def.PAINT || {};
    this.props = layer.props;
    this.group = new THREE.Group(); this.group.name = `city-stretch-${def.id}`;
    this.cells = []; this.all = null; this.sig = null; this.t = 0; this.origin = null; this.gone = false;
    this.fx = colOf(def.lon); this.fy = rowOf(def.lat);
    // (a phone draws only the big ones: the others must not be there to walk into either)
    this.pieces = def.PLACES.filter(([t]) => !lean() || def.KIND[t].big).map(([t, x, z, a, up = 0]) => ({ t, x, z, a: a * D2R, up }));
    const B = this.box = [Infinity, Infinity, -Infinity, -Infinity];
    for (const p of this.pieces) { B[0] = Math.min(B[0], p.x); B[1] = Math.min(B[1], p.z); B[2] = Math.max(B[2], p.x); B[3] = Math.max(B[3], p.z); }
    layer.group.add(this.group);
    this.place();
    loadKitFile(def.kit, { print: true }).then((kit) => { if (!this.gone) this.kit = kit; }).catch((e) => { this.failed = true; console.warn(`the ${def.id} kit failed to load`, e); });
  }
  get quality() { return this.view.app?.quality; }

  // its own metres in the scene: they move when the world's origin does
  place() {
    const { lat, lon } = this.def, geo = this.layer.geo;
    const p = geo.project(lat, lon, { x: 0, z: 0 }), e = geo.project(lat, lon + 0.001, { x: 0, z: 0 });
    this.group.position.set(p.x, 0, p.z);
    this.group.rotation.y = Math.atan2(-(e.z - p.z), e.x - p.x);
    this.cos = Math.cos(this.group.rotation.y); this.sin = Math.sin(this.group.rotation.y);
    this.origin = this.view.origin;
    this.cols = this.lamps = this.lights = this.puffs = null;
  }
  sx(x, z) { return x * this.cos + z * this.sin + this.group.position.x; }
  sz(x, z) { return -x * this.sin + z * this.cos + this.group.position.z; }
  // the slope things lean with: the land's own, not the drawn street's, whose kerbs are steps
  ground(x, z) { return this.view.groundAtXZ(this.sx(x, z), this.sz(x, z)); }

  // the tiles it stands on, by their meshes: null while one is still to come
  tilesUnder() {
    const S = this.layer.tileSize(Math.floor(this.fy)), B = this.box, out = [];
    for (let y = Math.floor(this.fy + (B[1] - 12) / S); y <= this.fy + (B[3] + 12) / S; y++) for (let x = Math.floor(this.fx + (B[0] - 12) / S); x <= this.fx + (B[2] + 12) / S; x++) {
      const t = this.layer.tiles.get(`${((x % N) + N) % N}/${y}`);
      if (!t?.mesh || !t.roadY) return null;
      out.push(t);
    }
    return out;
  }

  // how high each piece stands, asked of the drawn street. false: not all of it can be asked yet
  settle() {
    const V = this.view, L = this.layer, heights = [];
    for (const p of this.pieces) {
      const x = this.sx(p.x, p.z), z = this.sz(p.x, p.z);
      if (L.streetAt(x, z, null, V.groundAtXZ(x, z) + 0.12) === undefined) return false;
      heights.push(V.standAtXZ(x, z) + p.up);
    }
    const all = this.pieces.map((p, i) => ({ ...p, y: heights[i] }));
    // cords from wall to wall or lamp to lamp, a metre at a time, each tilted along the sag
    for (const [x0, z0, x1, z1, sag, H0 = this.def.LINE_H, H1 = this.def.LINE_H] of this.def.LINES || []) {
      const l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(l)), y0 = this.ground(x0, z0) + H0, y1 = this.ground(x1, z1) + H1;
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        all.push({ t: LINE[i % 4], x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t, a: Math.atan2(z0 - z1, x1 - x0), y: y0 + (y1 - y0) * t - sag * 4 * t * (1 - t), tilt: (y1 - y0 - sag * 4 * (1 - 2 * t)) / l, dir: [(x1 - x0) / l, (z1 - z0) / l] });
      }
    }
    this.all = all;
    this.shine();
    this.cols = this.lamps = this.lights = this.puffs = null;
    return true;
  }

  // a soft halo at each lamp's head and a pool of its light on the paving, as in Shibuya (HeroStretch.shed), gone by day
  shine() {
    this.unshine();
    const pools = [], heads = [];
    for (const p of this.all) {
      const K = this.kinds[p.t], q = K?.light, lantern = K?.lamp || /lamp|globe|lantern|sconce/.test(p.t);
      if (!K || !(K.lamp || q)) continue;
      const out = (K.lamp ? K.out : q.out) || 0, x = p.x + Math.sin(p.a) * out, z = p.z + Math.cos(p.a) * out;
      if (lantern) heads.push([x, p.y + (K.lamp || q.h), z, K.lamp || K.box ? 1.8 : 1.1]);
      pools.push([x, z, K.lamp ? 6 : q.r * 0.6, q?.color ?? 0xffa955, p.y - p.up]);
    }
    if (pools.length) this.shed(pools, heads);
  }
  unshine() {
    for (const m of [this.pools, this.halos]) if (m) { this.group.remove(m); m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose(); m.dispose?.(); }
    this.pools = this.halos = null;
  }

  update(px, pz) {
    if (this.origin !== this.view.origin) this.place();
    if (--this.t <= 0) { // (its tiles: asked about a few times a second)
      this.t = 15;
      const T = this.tilesUnder(), sig = T?.map((t) => t.mesh.id).join();
      if (T && sig !== this.sig && this.settle()) { this.sig = sig; this.stale = true; }
    }
    if (this.stale && this.kit && this.all) {
      this.stale = false;
      if (this.glow) { this.empty(); this.fill(this.kit, this.all); } else this.build(this.kit, this.all);
    }
    const dx = px - this.group.position.x, dz = pz - this.group.position.z;
    this.show(dx * this.cos - dz * this.sin, dx * this.sin + dz * this.cos);
  }
  get ready() { return this.failed || (this.cells.length > 0 && !this.stale); }

  empty() {
    for (const c of this.cells) for (const m of [...c.near, ...c.far, ...c.few]) { this.group.remove(m); m.geometry.dispose(); }
    this.cells = [];
  }
  dispose() {
    this.gone = true;
    this.empty(); this.unshine();
    this.mat?.map?.dispose(); this.mat?.dispose(); this.glow?.dispose();
    this.layer.group.remove(this.group);
    this.kit = null;
  }

  // what gives light or steam, in the scene
  gather() {
    this.lamps = []; this.lights = []; this.puffs = [];
    for (const p of this.all || []) {
      const K = this.kinds[p.t];
      if (!K || !(K.lamp || K.light || K.steam)) continue;
      const at = (out) => [p.x + Math.sin(p.a) * out, p.z + Math.cos(p.a) * out];
      if (K.lamp) { const [x, z] = at(K.out || 0); this.lamps.push({ x: this.sx(x, z), z: this.sz(x, z), h: K.lamp }); }
      if (K.light) { const q = K.light, [x, z] = at(q.out ?? 0.5); this.lights.push({ color: (q.c ||= new THREE.Color(q.color)), k: q.k, r: q.r, x: this.sx(x, z), y: p.y + q.h, z: this.sz(x, z) }); }
      if (K.steam) { const [x, z] = at(0.15); this.puffs.push({ x: this.sx(x, z), y: p.y + K.steam, z: this.sz(x, z), kind: 1, face: p.a + this.group.rotation.y, seed: Math.abs(Math.sin(p.x * 12.9 + p.z * 78.2)) }); }
    }
  }

  collidersNear(x, z, r, out) {
    if (!this.all) return;
    this.cols ||= this.all.flatMap((p) => solidsOf(this.kinds[p.t]).map((B) => {
      const c = Math.cos(p.a), s = Math.sin(p.a), poly = new Float32Array(8), y1 = p.y + B[2];
      let k = 0;
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const a = u * B[0] + (B[4] || 0), b = v * B[1] + (B[3] || 0), lx = p.x + c * a + s * b, lz = p.z - s * a + c * b;
        poly[k++] = this.sx(lx, lz); poly[k++] = this.sz(lx, lz);
      }
      return { kind: 'solid', poly, stretch: true, thin: this.kinds[p.t].thin, roof: () => y1, min: new THREE.Vector3(Math.min(poly[0], poly[2], poly[4], poly[6]), p.y - (p.up ? 0 : 0.5), Math.min(poly[1], poly[3], poly[5], poly[7])), max: new THREE.Vector3(Math.max(poly[0], poly[2], poly[4], poly[6]), y1, Math.max(poly[1], poly[3], poly[5], poly[7])) };
    }));
    for (const b of this.cols) if (x > b.min.x - r && x < b.max.x + r && z > b.min.z - r && z < b.max.z + r) out.push(b);
  }

  // does one of the map's own pieces of this type stand in one of ours, or where the site wants nothing?
  takes(type, x, z) {
    if (HUNG.has(type)) return false;
    for (const [cx, cz, r, all] of this.def.CLEAR || []) if ((all || !TALL.has(type)) && Math.hypot(x - cx, z - cz) < r) return true;
    if (TALL.has(type)) return false;
    for (const p of this.pieces) {
      if (p.up) continue;
      const dx = x - p.x, dz = z - p.z, c = Math.cos(p.a), s = Math.sin(p.a), u = dx * c - dz * s, v = dx * s + dz * c;
      for (const B of solidsOf(this.kinds[p.t])) if (Math.abs(u - (B[4] || 0)) < B[0] + 0.45 && Math.abs(v - (B[3] || 0)) < B[1] + 0.45) return true;
    }
    return false;
  }
}
// (the drawing is the Shibuya stretch's: its cells, its two materials, its three tiers)
for (const [k, from] of [['build', 'build'], ['fill', 'fill'], ['meshes', 'meshes'], ['shed', 'shed'], ['show', 'update']]) Site.prototype[k] = HeroStretch.prototype[from];

export class CityStretches {
  constructor(layer) { this.layer = layer; this.live = new Map(); this.state = { want: 0, have: 0 }; }

  // every frame, from osmLayer.update. Returns what the loading screen waits for
  update(info, cam) {
    const S = this.state; S.want = S.have = 0;
    for (const def of SITES) {
      const d = Math.hypot((info.lat - def.lat) * M_DEG, (info.lon - def.lon) * M_DEG * Math.cos(def.lat * D2R));
      let s = this.live.get(def);
      if (d > (s ? LEAVE : NEAR) || info.agl > MAX_AGL) { if (s) { s.dispose(); this.live.delete(def); } continue; }
      if (!s) this.live.set(def, (s = new Site(this.layer, def)));
      s.update(cam.x, cam.z);
      S.want++; if (s.ready) S.have++;
    }
    return S;
  }
  release() { for (const s of this.live.values()) s.dispose(); this.live.clear(); }

  collidersNear(x, z, r, out) { for (const s of this.live.values()) s.collidersNear(x, z, r, out); }

  // a tile's street furniture is about to be made: the map's pieces that would stand in ours are taken off its list (by
  // which the lamps, the posts cars hit and the steam go too)
  clear(t) {
    const rd = t.data.rd, I = rd?.items;
    if (!I?.length) return;
    for (const def of SITES) {
      const fx = colOf(def.lon), fy = rowOf(def.lat), S = t.S;
      if (fx < t.x - 0.1 || fx > t.x + 1.1 || fy < t.y - 0.1 || fy > t.y + 1.1) continue;
      const s = this.live.get(def) || { def, kinds: def.KIND, pieces: def.PLACES.map(([k, x, z, a, up]) => ({ t: k, x, z, a: a * D2R, up })) };
      const keep = [], ox = (fx - t.x) * S, oz = (fy - t.y) * S, J = rd.items;
      for (let i = 0; i + 5 < J.length; i += 6) if (!Site.prototype.takes.call(s, J[i], J[i + 1] - ox, J[i + 2] - oz)) for (let q = 0; q < 6; q++) keep.push(J[i + q]);
      const n = keep.length;
      for (const p of s.pieces) if (SETS[p.t]) keep.push(...bikesOf({ ...p, x: p.x + ox, z: p.z + oz }, 0.15)); // (the bikes in its racks are the street's own kind)
      if (keep.length !== J.length || n < J.length) rd.items = J.constructor.from(keep);
    }
  }

  // its lamps among those near you (earthView.lampLights): { x, z, d: distance squared, h }
  lampsNear(focus, near) {
    for (const s of this.live.values()) {
      if (!s.lamps) s.gather();
      for (const l of s.lamps) { const d = (l.x - focus.x) ** 2 + (l.z - focus.z) ** 2; if (d < 4900) near.push({ x: l.x, z: l.z, d, h: l.h }); }
    }
  }
  // and the small lights, for nightLights.gather
  lightsNear(at, r, push) {
    for (const s of this.live.values()) {
      if (!s.lights) s.gather();
      for (const l of s.lights) if (Math.abs(l.x - at.x) + Math.abs(l.z - at.z) < r * 1.4) push(l, l.x, l.y, l.z);
    }
  }
  steam() {
    const out = [];
    for (const s of this.live.values()) { if (!s.puffs) s.gather(); out.push(...s.puffs); }
    return out;
  }
}
