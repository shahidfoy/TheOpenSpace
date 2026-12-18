import { VectorTile } from '@mapbox/vector-tile';
import Pbf from 'pbf';
import earcut from 'earcut';

// Decodes one OpenStreetMap vector tile (OpenMapTiles schema, served by OpenFreeMap) into flat geometry
// buffers, off the main thread. Everything is in tile-local metres: x east, z south from the tile's NW
// corner, y up from the ground. Ground heights aren't known here, so each vertex also carries the
// tile-space point the main thread samples the terrain at:
//   buildings: one ground sample per building (the lowest point of its outline), vertices tagged with it
//   roads:     every vertex drapes on its own (u, v)

const EXT = 4096;
// road class → [half width m, kind]: 0 asphalt, 1 rail, 2 path / track
const ROAD = {
  motorway: [7.5, 0], trunk: [6.5, 0], primary: [5.5, 0], secondary: [4.8, 0], tertiary: [4.2, 0],
  minor: [3.4, 0], service: [2.4, 0], raceway: [5, 0], busway: [3.4, 0], track: [1.8, 2], path: [0.9, 2],
  rail: [1.6, 1], transit: [1.4, 1],
};
const PALETTE = [[0.78, 0.76, 0.72], [0.7, 0.68, 0.64], [0.62, 0.6, 0.58], [0.82, 0.8, 0.76], [0.55, 0.58, 0.62], [0.74, 0.66, 0.58], [0.66, 0.7, 0.74], [0.86, 0.84, 0.8]];

function hexRGB(c) {
  const m = /^#?([0-9a-f]{6})$/i.exec(c || '');
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
const ringArea = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j].x - r[i].x) * (r[j].y + r[i].y); return a; };

class Buf {
  constructor() { this.a = []; }
  push(...v) { for (const x of v) this.a.push(x); }
  get length() { return this.a.length; }
  f32() { return new Float32Array(this.a); }
  u32() { return new Uint32Array(this.a); }
}

function buildings(layer, S) {
  const pos = new Buf(), nrm = new Buf(), uv = new Buf(), col = new Buf(), bid = new Buf(), idx = new Buf();
  const roofStart = { v: 0 };
  const samples = new Buf(); // per building: u, v of every outline point, as [count, u0, v0, u1, v1, ...]
  const sampleOff = new Buf();
  const footprints = []; // for collision later: [{ ring: [x, z, ...], h, minH }]
  const walls = { idx: new Buf() }, roofs = { idx: new Buf() };
  let nb = 0;
  const k = S / EXT;
  for (let f = 0; f < layer.length; f++) {
    const feat = layer.feature(f);
    const p = feat.properties;
    if (p.hide_3d) continue;
    const rings = feat.loadGeometry();
    // group rings into polygons (outer + holes); MVT outer rings have positive area here
    // the first ring's winding marks outer rings (same rule as @mapbox/vector-tile's classifyRings)
    const polys = [];
    let outerNeg;
    for (const r of rings) {
      if (r.length < 4) continue;
      const a = ringArea(r);
      if (a === 0) continue;
      if (outerNeg === undefined) outerNeg = a < 0;
      if (outerNeg === a < 0 || !polys.length) polys.push([r]); else polys[polys.length - 1].push(r);
    }
    for (const poly of polys) {
      const outer = poly[0];
      // only the tile that owns the centroid draws it (tiles overlap in their buffers)
      let cx = 0, cy = 0;
      for (const q of outer) { cx += q.x; cy += q.y; }
      cx /= outer.length; cy /= outer.length;
      if (cx < 0 || cx >= EXT || cy < 0 || cy >= EXT) continue;
      const h = Math.max(3, +p.render_height || (8 + ((f * 2654435761) >>> 0) % 7)), minH = +p.render_min_height || 0;
      if (h - minH < 0.5) continue;
      const hash = ((f * 2654435761) ^ (cx * 73856093) ^ (cy * 19349663)) >>> 0;
      const c = hexRGB(p.colour) || PALETTE[hash % PALETTE.length];
      const b = nb++;
      sampleOff.push(samples.length);
      samples.push(outer.length - 1);
      for (let i = 0; i < outer.length - 1; i++) samples.push(outer[i].x / EXT, outer[i].y / EXT);
      const fp = [];
      for (let i = 0; i < outer.length - 1; i++) fp.push(outer[i].x * k, outer[i].y * k);
      footprints.push({ ring: fp, h, minH });
      const bottom = minH > 0 ? minH : -4; // ground floors sink into slopes
      // walls: every edge of every ring, flat-shaded, u along the facade in metres, v up in metres
      for (let ri = 0; ri < poly.length; ri++) {
        const r = poly[ri];
        // shoelace in (x, z): A > 0 → interior on the left of travel, so outward is (dz, -dx); holes face inward
        let A = 0;
        for (let i = 0; i < r.length - 1; i++) A += r[i].x * r[i + 1].y - r[i + 1].x * r[i].y;
        const sg = (A > 0 ? 1 : -1) * (ri ? -1 : 1);
        let run = 0;
        for (let i = 0; i < r.length - 1; i++) {
          const x0 = r[i].x * k, z0 = r[i].y * k, x1 = r[i + 1].x * k, z1 = r[i + 1].y * k;
          const L = Math.hypot(x1 - x0, z1 - z0);
          if (L < 0.05) continue;
          const nx = (sg * (z1 - z0)) / L, nz = (-sg * (x1 - x0)) / L;
          const s = pos.length / 3;
          pos.push(x0, bottom, z0, x1, bottom, z1, x1, h, z1, x0, h, z0);
          for (let j = 0; j < 4; j++) { nrm.push(nx, 0, nz); col.push(c[0], c[1], c[2]); bid.push(b); }
          uv.push(run, bottom, run + L, bottom, run + L, h, run, h);
          // triangle (0, 1, 2) faces (-dz, dx): keep it when that is outward, else flip
          if (sg < 0) walls.idx.push(s, s + 1, s + 2, s, s + 2, s + 3); else walls.idx.push(s, s + 2, s + 1, s, s + 3, s + 2);
          run += L;
        }
      }
      // roof
      const flat = [], holes = [];
      for (let ri = 0; ri < poly.length; ri++) {
        if (ri) holes.push(flat.length / 2);
        const r = poly[ri];
        for (let i = 0; i < r.length - 1; i++) flat.push(r[i].x * k, r[i].y * k);
      }
      const tri = earcut(flat, holes, 2);
      const s = pos.length / 3;
      const rc = [c[0] * 0.62, c[1] * 0.62, c[2] * 0.64];
      for (let i = 0; i < flat.length; i += 2) {
        pos.push(flat[i], h, flat[i + 1]); nrm.push(0, 1, 0); col.push(rc[0], rc[1], rc[2]); bid.push(b);
        uv.push(-1, -1); // roofs have no windows
      }
      for (let i = 0; i < tri.length; i += 3) {
        const a = tri[i], b = tri[i + 1], c = tri[i + 2];
        const ux = flat[b * 2] - flat[a * 2], uz = flat[b * 2 + 1] - flat[a * 2 + 1], vx = flat[c * 2] - flat[a * 2], vz = flat[c * 2 + 1] - flat[a * 2 + 1];
        if (uz * vx - ux * vz > 0) roofs.idx.push(s + a, s + b, s + c); else roofs.idx.push(s + a, s + c, s + b); // face up
      }
    }
  }
  roofStart.v = walls.idx.length;
  for (const i of roofs.idx.a) walls.idx.push(i);
  return {
    pos: pos.f32(), nrm: nrm.f32(), uv: uv.f32(), col: col.f32(), bid: new Float32Array(bid.a), idx: walls.idx.u32(),
    wallCount: roofStart.v, samples: samples.f32(), sampleOff: sampleOff.u32(), count: nb, footprints,
  };
}

// Road ribbons: segments split to ≤ 16 m so they drape over the terrain, mitred at the joints.
function roads(layer, S) {
  const pos = new Buf(), uv = new Buf(), geo = new Buf(), kind = new Buf(), bridge = new Buf(), idx = new Buf();
  const lines = []; // centrelines for driving / navigation later: { pts: [x, z, ...], cls, oneway, bridge }
  const k = S / EXT;
  for (let f = 0; f < layer.length; f++) {
    const feat = layer.feature(f);
    const p = feat.properties;
    const spec = ROAD[p.class];
    if (!spec || p.brunnel === 'tunnel' || p.indoor) continue;
    if (feat.type !== 2) continue;
    let [hw, kd] = spec;
    if (p.ramp) hw *= 0.75;
    for (const line of feat.loadGeometry()) {
      // densify
      const pts = [];
      for (let i = 0; i < line.length; i++) {
        const x = line[i].x * k, z = line[i].y * k;
        if (i) {
          const px = pts[pts.length - 2], pz = pts[pts.length - 1];
          const L = Math.hypot(x - px, z - pz), n = Math.ceil(L / 16);
          for (let j = 1; j < n; j++) pts.push(px + ((x - px) * j) / n, pz + ((z - pz) * j) / n);
        }
        pts.push(x, z);
      }
      const n = pts.length / 2;
      if (n < 2) continue;
      lines.push({ pts, cls: p.class, oneway: !!p.oneway, bridge: p.brunnel === 'bridge', hw });
      const s = pos.length / 3;
      let run = 0;
      for (let i = 0; i < n; i++) {
        const x = pts[i * 2], z = pts[i * 2 + 1];
        const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
        let dx = pts[b * 2] - pts[a * 2], dz = pts[b * 2 + 1] - pts[a * 2 + 1];
        const L = Math.hypot(dx, dz) || 1;
        dx /= L; dz /= L;
        if (i) run += Math.hypot(x - pts[i * 2 - 2], z - pts[i * 2 - 1]);
        const nx = -dz * hw, nz = dx * hw;
        pos.push(x + nx, 0, z + nz, x - nx, 0, z - nz);
        uv.push(0, run, 1, run);
        geo.push((x + nx) / S, (z + nz) / S, (x - nx) / S, (z - nz) / S);
        kind.push(kd, kd);
        bridge.push(p.brunnel === 'bridge' ? 1 : 0, p.brunnel === 'bridge' ? 1 : 0);
        if (i) { const q = s + (i - 1) * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } // faces up
      }
    }
  }
  return { pos: pos.f32(), uv: uv.f32(), geo: geo.f32(), kind: new Float32Array(kind.a), bridge: new Float32Array(bridge.a), idx: idx.u32(), lines };
}

let tileURL = null;
async function template() {
  if (tileURL) return tileURL;
  const j = await (await fetch('https://tiles.openfreemap.org/planet')).json();
  return (tileURL = j.tiles[0]);
}

self.onmessage = async (e) => {
  const { id, z, x, y, S } = e.data;
  try {
    const url = (await template()).replace('{z}', z).replace('{x}', x).replace('{y}', y);
    const r = await fetch(url);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const vt = new VectorTile(new Pbf(new Uint8Array(await r.arrayBuffer())));
    const b = vt.layers.building ? buildings(vt.layers.building, S) : null;
    const rd = vt.layers.transportation ? roads(vt.layers.transportation, S) : null;
    const transfer = [];
    for (const o of [b, rd]) if (o) for (const v of Object.values(o)) if (ArrayBuffer.isView(v)) transfer.push(v.buffer);
    self.postMessage({ id, b, rd }, transfer);
  } catch (err) {
    self.postMessage({ id, error: String(err) });
  }
};
