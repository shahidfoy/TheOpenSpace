// THE SCRAMBLE, MADE EXACT: what the survey leaves out at Shibuya's crossing, added on top of PLATEAU by
// build-shibuya.mjs. Positions are in its local frame (metres east, up, south of the anchor in the middle of the
// crossing).
//
//  - The zebra stripes. The survey's street furniture (a vehicle laser scan) only ran along Meiji-dori and Route
//    246, so the Scramble's own crossings aren't in it. Their centrelines are OpenStreetMap's (the crossing ways
//    round node 291758776, © OpenStreetMap contributors, ODbL), each band's width and offset measured off GSI's
//    aerial photo (国土地理院 シームレス空中写真), the bars laid on the surveyed road surface at Japan's standard
//    45 cm bar / 45 cm gap, only where there is carriageway under them, with a stop line before each side
//    crossing on the incoming (left-hand traffic) half.
//  - Where the two statues stand (their models: blender/build_scramble.py).
//  - The big video screens, cut from the buildings' own walls that face the crossing (so they follow QFRONT's
//    curve), in the height bands read off photos of the crossing from 2024-25. What they show is the game's own.
const D = Math.PI / 180;

export const CROSSINGS = [
  // [a, b] centreline (lat, lon), band width (m), its offset to the left of a→b (m)
  { id: 'west', a: [35.659603, 139.700243], b: [35.659446, 139.700205], w: 6.5, off: 0, stop: true },
  { id: 'north', a: [35.659672, 139.700552], b: [35.659645, 139.700715], w: 9.0, off: 0.25, stop: true },
  { id: 'east', a: [35.659387, 139.700754], b: [35.659534, 139.70078], w: 6.0, off: 1.75, stop: true },
  { id: 'south', a: [35.659364, 139.700296], b: [35.659312, 139.700606], w: 7.0, off: 0, stop: true },
  { id: 'diagonal', a: [35.659618, 139.700463], b: [35.659377, 139.700656], w: 10.0, off: -0.25, stop: false },
];
export const STATUES = [
  // Hachikō: OSM node 597685675; faces east, toward the station (photos of the plaza)
  { id: 'hachiko', lat: 35.6590597, lon: 139.7006279, heading: 90 },
  // the Moyai: since January 2025 in the small west plaza of Shibuya Fukuras on Route 246 (the building's west
  // side, by its south-west corner), looking toward Niijima (south-south-west)
  { id: 'moyai', at: [-76, 242], heading: 196 }, // (open to the sky: the cells east of it are under the next block's upper floors)
];
// screens: the building that has a point `at` (x, z) inside its footprint; its walls facing the crossing between
// heights y (above the building's base), across the share u of that face (0 left … 1 right, as you face it)
export const SCREENS = [
  { id: 'qfront_main', at: [-12, -43], y: [19, 31], u: [0.15, 0.9] },   // the corner block's big screen
  { id: 'qfront_top', at: [-12, -43], y: [33, 42], u: [0.1, 0.9] },    // and the band above it
  { id: 'magnet_roof', at: [-50, -38], y: [27, 37.5], u: [0.05, 0.95] }, // the black box on the north-west corner
  { id: 'magnet_mid', at: [-50, -38], y: [7, 17], u: [0.38, 0.78] },
  { id: 'sw_corner', at: [-53, 30], y: [36, 47], u: [0.08, 0.92] },     // the curved screen over the south-west corner
];
// the landmarks' own looks, where the photos and the usual rules get them wrong: the building with the point `at`
// inside its footprint takes this style, these flag bits (1 no windows, 2 shopfront, 64 lively) and wall colour (sRGB)
export const LOOKS = [
  { id: '109', at: [-160, -10], style: 1, flags: 1 | 2 | 64, wall: [208, 210, 214] },   // silver aluminium, windowless
  { id: 'qfront', at: [-12, -43], style: 0, wall: [92, 98, 106] },                       // dark glass curtain wall
  { id: 'magnet', at: [-50, -38], style: 1, wall: [232, 232, 228] },                      // white, the black box on top
  // the spans over the street, open underneath (`span`: the soffit, m above the street; OSM building:min_level=1,
  // the decks "地上2階レベル"; Jingū-dōri's buses pass under with room to spare). The JR–Inokashira connecting corridor
  // (the one with the great mural, windows onto the Scramble): silver fins and glass over a dark slatted soffit on
  // round grey columns along the kerbs and the median. Its neighbour, the Shibu-nishi deck, likewise
  { id: 'corridor', at: [-19, 73], minH: 8, span: 6, style: 0, flags: 1 << 7, unflag: 2, wall: [196, 200, 205] },
  // the glazed footbridge between Hikarie and Scramble Square, over Meiji-dori beside the Ginza line's station
  { id: 'hikarie-deck', at: [200, 76], minH: 8, span: 7.6, style: 0, flags: 1 << 7, unflag: 2, wall: [206, 214, 218] },
  { id: 'shibunishi', at: [29, 127], minH: 8, span: 6, style: 0, flags: 1 << 7, unflag: 2, wall: [205, 208, 212] },
];
// the billboard frame (frame.mjs) on the block at the crossing's south-west corner, the building with `at` in it: a
// wall of billboards along its face to Hachikō plaza curving round the corner to the crossing (path: the wall's
// front, plan x z, corners rounded to r), on the roof at `roof` m over the base up to `top` (the survey's prisms:
// roof 45.0, frame top 66.0 over a base of 15.3), a space frame `depth` m deep behind it in bays of `bay` m with
// chords every `lvl` m, and every `rake`-th bay a raking strut to a foot `reach` m in on the roof. From the user's
// photo over the crossing from Mark City
export const FRAMES = [
  { id: 'sw_frame', at: [-53, 30], path: [[-39.6, 55.2], [-39.6, 11.6], [-57, 11.6]], r: 9, inside: [-55, 35],
    roof: 29.75, top: 50.7, depth: 2.6, bay: 2.4, lvl: 3, rake: 3, reach: 11 },
];
const PITCH = 0.9, BAR = 0.45;

export class Scramble {
  constructor(anchor) {
    this.A = anchor;
    this.cl = Math.cos(anchor.lat * D);
    this.road = [];         // carriageway and junction triangles near the crossing (x, y, z × 3)
    this.walk = [];         // pavement triangles there (for the statues' ground)
    this.bldg = [];         // buildings near the crossing: { cx, cz, x0..z1, lo, hi, tris (x, y, z × 3), nrm }
  }
  local(lat, lon) { return [(lon - this.A.lon) * 111195 * this.cl, -(lat - this.A.lat) * 111195]; }

  // ------------------------------------------------ fed by the converter as it reads the layers
  roadTris(P, tri, kind) {
    for (let t = 0; t < tri.length; t += 3) {
      const a = tri[t], b = tri[t + 1], c = tri[t + 2];
      const cx = (P[a * 3] + P[b * 3] + P[c * 3]) / 3, cz = (P[a * 3 + 2] + P[b * 3 + 2] + P[c * 3 + 2]) / 3;
      if (Math.hypot(cx, cz) > 90 && !(Math.hypot(cx + 70, cz - 238) < 40)) continue;
      const T = [P[a * 3], P[a * 3 + 1], P[a * 3 + 2], P[b * 3], P[b * 3 + 1], P[b * 3 + 2], P[c * 3], P[c * 3 + 1], P[c * 3 + 2]];
      (kind === 1 || kind === 2 ? this.road : this.walk).push(T);
    }
  }
  building(P, N, tri, lo, hi, cx, cz) {
    if (!SCREENS.some((s) => Math.hypot(s.at[0] - cx, s.at[1] - cz) < 60)) return;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    const tris = [], nrm = [];
    for (let t = 0; t < tri.length; t += 3) {
      const q = [tri[t], tri[t + 1], tri[t + 2]];
      for (const v of q) { x0 = Math.min(x0, P[v * 3]); x1 = Math.max(x1, P[v * 3]); z0 = Math.min(z0, P[v * 3 + 2]); z1 = Math.max(z1, P[v * 3 + 2]); }
      tris.push(q.flatMap((v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]));
      const [ax, ay, az, bx, by, bz, ccx, ccy, ccz] = tris[tris.length - 1];
      const ux = bx - ax, uy = by - ay, uz = bz - az, vx = ccx - ax, vy = ccy - ay, vz = ccz - az;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1;
      nrm.push([nx / l, ny / l, nz / l]);
    }
    this.bldg.push({ cx, cz, x0, x1, z0, z1, lo, hi, tris, nrm });
  }

  // ------------------------------------------------ heights
  // the top surface under (x, z) among triangles T, or null
  static hit(T, x, z) {
    let top = null;
    for (const q of T) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = q;
      const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (Math.abs(det) < 1e-9) continue;
      const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / det, l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / det, l3 = 1 - l1 - l2;
      if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
      const y = l1 * ay + l2 * by + l3 * cy;
      if (top == null || y > top) top = y;
    }
    return top;
  }

  // ------------------------------------------------ the stripes: quads (4 corners each), code 10 bars, 11 stop lines
  stripes() {
    const quads = [];
    const put = (code, cx, cz, dx, dz, along, across) => { // a rectangle centred (cx, cz), long side across n
      const nx = -dz, nz = dx, c = [];
      for (const [s, t] of [[-along / 2, -across / 2], [along / 2, -across / 2], [along / 2, across / 2], [-along / 2, across / 2]]) {
        const x = cx + dx * s + nx * t, z = cz + dz * s + nz * t, y = Scramble.hit(this.road, x, z);
        if (y == null) return false;
        c.push([x, y + 0.012, z]);
      }
      quads.push({ code, c });
      return true;
    };
    for (const X of CROSSINGS) {
      let [ax, az] = this.local(...X.a), [bx, bz] = this.local(...X.b);
      const L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L, nx = -dz, nz = dx;
      ax += nx * X.off; az += nz * X.off; bx += nx * X.off; bz += nz * X.off;
      let n = 0;
      for (let s = -5; s <= L + 5; s += PITCH) {
        const cx = ax + dx * s, cz = az + dz * s;
        if (Scramble.hit(this.road, cx, cz) == null) continue; // (on the pavement: no bar)
        if (put(10, cx, cz, dx, dz, BAR, X.w)) n++;
      }
      // the stop line: 2 m out from the band, across the half of the road whose traffic comes in toward the
      // crossing (driving on the left); 'out' is away from the middle of the junction
      if (X.stop) {
        const mx = (ax + bx) / 2, mz = (az + bz) / 2, sgn = nx * mx + nz * mz > 0 ? 1 : -1, ox = nx * sgn, oz = nz * sgn;
        // incoming traffic heads h = -out; a heading's left, in (x east, z south), is (hz, -hx): here (-oz, ox).
        // Driving on the left, the incoming lanes are on that side of the road
        const lx = -oz, lz = ox;
        const side = lx * dx + lz * dz > 0 ? 1 : -1; // along d, toward the incoming half
        const ox2 = mx + ox * (X.w / 2 + 2.2), oz2 = mz + oz * (X.w / 2 + 2.2);
        const cx = ox2 + dx * side * L / 4, cz = oz2 + dz * side * L / 4;
        put(11, cx, cz, dx, dz, L / 2 - 0.6, 0.45);
      }
      console.log(`crossing ${X.id}: ${n} bars, ${L.toFixed(1)} m`);
    }
    return quads;
  }

  // ------------------------------------------------ statues: where, on what ground
  statues(field) {
    return STATUES.map((S) => {
      let [x, z] = S.at || this.local(S.lat, S.lon);
      if (S.at) { // (the plaza: the nearest open spot, not in a building or on the carriageway)
        let best = null;
        for (let r = 0; r <= 10 && !best; r += 0.5) for (let a = 0; a < 16 && !best; a++) {
          const px = x + Math.cos((a / 16) * Math.PI * 2) * r, pz = z + Math.sin((a / 16) * Math.PI * 2) * r;
          if (field.covered(px, pz) & 2) continue;
          if (Scramble.hit(this.road, px, pz) != null) continue;
          best = [px, pz];
        }
        if (best) [x, z] = best;
      }
      const y = Scramble.hit(this.walk, x, z) ?? field.height(x, z);
      console.log(`statue ${S.id} at ${x.toFixed(1)}, ${y.toFixed(2)}, ${z.toFixed(1)}`);
      return { id: S.id, x: +x.toFixed(2), y: +y.toFixed(2), z: +z.toFixed(2), heading: S.heading };
    });
  }

  // ------------------------------------------------ screens: { id, pos: [x, y, z…], uv: [u, v…], idx: […] }
  screens() {
    const out = [];
    for (const S of SCREENS) {
      const B = this.bldg.filter((b) => S.at[0] > b.x0 && S.at[0] < b.x1 && S.at[1] > b.z0 && S.at[1] < b.z1)
        .sort((a, b) => Math.hypot(a.cx - S.at[0], a.cz - S.at[1]) - Math.hypot(b.cx - S.at[0], b.cz - S.at[1]))[0];
      if (!B) { console.warn(`screen ${S.id}: no building at ${S.at}`); continue; }
      // the walls facing the crossing (its middle at the origin)
      const tx = -B.cx, tz = -B.cz, tl = Math.hypot(tx, tz), fx = tx / tl, fz = tz / tl;
      const y0 = B.lo + S.y[0], y1 = B.lo + S.y[1];
      let polys = [];
      for (let i = 0; i < B.tris.length; i++) {
        const n = B.nrm[i];
        if (Math.abs(n[1]) > 0.3) continue;
        const h = Math.hypot(n[0], n[2]);
        if ((n[0] * fx + n[2] * fz) / h < Math.cos(65 * D)) continue;
        const q = B.tris[i];
        let poly = [[q[0], q[1], q[2]], [q[3], q[4], q[5]], [q[6], q[7], q[8]]];
        poly = clip(poly, (p) => p[1] - y0);
        poly = clip(poly, (p) => y1 - p[1]);
        if (poly.length >= 3) polys.push({ poly, n: [n[0] / h, 0, n[2] / h] });
      }
      if (!polys.length) { console.warn(`screen ${S.id}: no wall faces the crossing`); continue; }
      // across the face: along t = up × the faces' mean normal (left to right as you look at it)
      let mx = 0, mz = 0;
      for (const p of polys) { mx += p.n[0]; mz += p.n[2]; }
      const ml = Math.hypot(mx, mz), nx = mx / ml, nz = mz / ml, ttx = nz, ttz = -nx;
      let u0 = Infinity, u1 = -Infinity;
      for (const p of polys) for (const v of p.poly) { const u = v[0] * ttx + v[2] * ttz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); }
      const a = u0 + (u1 - u0) * S.u[0], b = u0 + (u1 - u0) * S.u[1];
      const pos = [], uv = [], idx = [];
      for (const p of polys) {
        let poly = clip(p.poly, (v) => v[0] * ttx + v[2] * ttz - a);
        poly = clip(poly, (v) => b - (v[0] * ttx + v[2] * ttz));
        if (poly.length < 3) continue;
        const base = pos.length / 3;
        for (const v of poly) {
          pos.push(+(v[0] + p.n[0] * 0.3).toFixed(3), +v[1].toFixed(3), +(v[2] + p.n[2] * 0.3).toFixed(3)); // (0.3 m off the glass)
          uv.push(+((v[0] * ttx + v[2] * ttz - a) / (b - a)).toFixed(4), +((v[1] - y0) / (y1 - y0)).toFixed(4));
        }
        for (let k = 1; k + 1 < poly.length; k++) idx.push(base, base + k, base + k + 1);
      }
      // (the screen's normal, for its frame and for facing: the faces' mean)
      out.push({ id: S.id, n: [+nx.toFixed(3), 0, +nz.toFixed(3)], w: +(b - a).toFixed(1), h: +(y1 - y0).toFixed(1), pos, uv, idx });
      console.log(`screen ${S.id}: ${(b - a).toFixed(1)} × ${(y1 - y0).toFixed(1)} m, ${idx.length / 3} triangles`);
    }
    return out;
  }
}

// a convex polygon clipped to f(p) >= 0
function clip(poly, f) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], fp = f(p), fq = f(q);
    if (fp >= 0) out.push(p);
    if ((fp >= 0) !== (fq >= 0)) { const t = fp / (fp - fq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]); }
  }
  return out;
}
