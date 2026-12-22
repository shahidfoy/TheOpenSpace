// UDAGAWA-CHO AND CENTER GAI'S SHOPFRONTS. The lanes behind the Scramble (Center Gai, built over the old Udagawa
// river, tiled flat from wall to wall by its shopkeepers in the 1970s; Basketball Street; the side lanes up to
// Spain-zaka and Inokashira-dori) are shops end to end: fashion and shoe shops, burger and ramen counters, cafés,
// karaoke and game centres, drugstores spilling their shelves out of the door. The survey has the buildings and the
// paving but nothing a shop puts out in front of itself, so this lays it along the real walls that face the lanes:
// standing lit signs, banner flags, menu cases, noren and lanterns at the food shops, awnings, vending machines, a
// row of parked bikes, potted plants. The same pieces (and the same habits) as the map's own shopfronts
// (src/render/osm/osmWorker.js shopfronts), so the district looks of a piece with the city round it; the brands are
// the game's own (no real names or logos).
//
// Out: [type, x, z, rot, y, seed] per piece (type: streetProps.js ITEM; y: the surface under it, in the zone's
// frame), the street keeps a clear way down its middle: on a lane narrower than ~4 m only what stands flat to the
// wall goes out.
const IT = { vending: 5, bike: 6, scooter: 7, planter: 11, awning: 19, awningS: 20, noren: 21, stools: 22, menu: 23, stand: 24,
  lantern: 25, plants: 26, crates: 27, valance: 34, vendingB: 36, bikeB: 37, nobori: 41, noboriB: 42, plantT: 44, ashtray: 48 };
const OTHER = { [IT.vending]: IT.vendingB, [IT.vendingB]: IT.vending, [IT.bike]: IT.bikeB, [IT.bikeB]: IT.bike, [IT.nobori]: IT.noboriB, [IT.noboriB]: IT.nobori };
// what the lanes hold, by share (food and fashion first, as on Center Gai)
const KINDS = [['fast_food', 0.18], ['restaurant', 0.16], ['clothes', 0.2], ['cafe', 0.08], ['shoes', 0.06], ['karaoke', 0.05],
  ['pub', 0.07], ['chemist', 0.06], ['convenience', 0.04], ['games', 0.04], ['accessories', 0.06]];
const FOOD = new Set(['fast_food', 'restaurant', 'cafe', 'pub']);

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export class Shopfronts {
  constructor(box) { this.box = box; this.walls = []; }
  inBox(x, z) { const B = this.box; return x > B.x0 && x < B.x1 && z > B.z0 && z < B.z1; }
  // a building's walls at its foot: the bottom edges of its upright faces, each with its outward normal. In the
  // lanes every wall; beyond them (Dogenzaka, Miyashita, the station's east side, the streets south) the walls of the
  // buildings the survey records with a shop on the ground floor (shop), whose street fronts were bare glass
  building(P, tri, lo, H, hash, shop = false) {
    if (H < 3) return;
    for (let t = 0; t < tri.length; t += 3) {
      const v = [tri[t], tri[t + 1], tri[t + 2]];
      const ux = P[v[1] * 3] - P[v[0] * 3], uy = P[v[1] * 3 + 1] - P[v[0] * 3 + 1], uz = P[v[1] * 3 + 2] - P[v[0] * 3 + 2];
      const wx = P[v[2] * 3] - P[v[0] * 3], wy = P[v[2] * 3 + 1] - P[v[0] * 3 + 1], wz = P[v[2] * 3 + 2] - P[v[0] * 3 + 2];
      let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      const l = Math.hypot(nx, ny, nz);
      if (l < 1e-6 || Math.abs(ny / l) > 0.2) continue;
      const h = Math.hypot(nx, nz); nx /= h; nz /= h;
      for (let e = 0; e < 3; e++) {
        const a = v[e], b = v[(e + 1) % 3];
        if (P[a * 3 + 1] > lo + 0.4 || P[b * 3 + 1] > lo + 0.4) continue;
        const ax = P[a * 3], az = P[a * 3 + 2], bx = P[b * 3], bz = P[b * 3 + 2];
        if (Math.hypot(bx - ax, bz - az) < 0.3) continue;
        const lane = this.inBox((ax + bx) / 2, (az + bz) / 2);
        if (!lane && !shop) continue;
        this.walls.push({ ax, az, bx, bz, nx, nz, hash, lane });
      }
    }
  }
  // the walls' pieces joined into straight runs (by facing to 4°, plane to 0.3 m)
  runs() {
    const by = new Map();
    for (const w of this.walls) {
      const ang = Math.round(Math.atan2(w.nx, w.nz) / (4 * Math.PI / 180)), off = Math.round((w.ax * w.nx + w.az * w.nz) / 0.3);
      const k = `${w.hash},${ang},${off}`;
      let a = by.get(k); if (!a) by.set(k, (a = []));
      a.push(w);
    }
    const out = [];
    for (const ws of by.values()) {
      const { nx, nz, hash, lane } = ws[0], tx = nz, tz = -nx;
      const ivs = ws.map((w) => { const p = w.ax * tx + w.az * tz, q = w.bx * tx + w.bz * tz; return [Math.min(p, q), Math.max(p, q), w]; }).sort((a, b) => a[0] - b[0]);
      let cur = null;
      const flush = () => {
        if (!cur || cur[1] - cur[0] < 2.4) return;
        const w = cur[2], off = w.ax * nx + w.az * nz;
        out.push({ x0: tx * cur[0] + nx * off, z0: tz * cur[0] + nz * off, len: cur[1] - cur[0], tx, tz, nx, nz, hash, lane });
      };
      for (const iv of ivs) {
        if (cur && iv[0] <= cur[1] + 0.2) cur[1] = Math.max(cur[1], iv[1]);
        else { flush(); cur = iv.slice(); }
      }
      flush();
    }
    return out;
  }
  // surface(x, z): the walkable surface's height there (lane or pavement), or null; blocked(x, z): inside a building
  build(surface, blocked) {
    const items = [];
    const taken = new Map();
    const free = (x, z, r) => {
      for (let gx = Math.floor((x - 2) / 4); gx <= Math.floor((x + 2) / 4); gx++) for (let gz = Math.floor((z - 2) / 4); gz <= Math.floor((z + 2) / 4); gz++)
        for (const [px, pz, pr] of taken.get(gx * 65536 + gz) || []) if (Math.hypot(px - x, pz - z) < pr + r) return false;
      return true;
    };
    const take = (x, z, r) => { const k = Math.floor(x / 4) * 65536 + Math.floor(z / 4); let a = taken.get(k); if (!a) taken.set(k, (a = [])); a.push([x, z, r]); };
    let fronts = 0;
    const skip = { runs: 0, bare: 0, blocked: 0 };
    for (const W of this.runs()) {
      const R = rng(W.hash * 7 + Math.round(W.x0 * 10) * 31 + Math.round(W.z0 * 10));
      // the ground in front of this wall: walkable at all (not a yard, a gap between two buildings, a road) and how
      // much clear way it leaves (to the next wall or the street's edge)
      const P = (along, out) => [W.x0 + W.tx * along + W.nx * out, W.z0 + W.tz * along + W.nz * out];
      // (the survey's paving often stops short of the walls, up to ~2.5 m: the strip between is the zone's ground,
      // levelled to it, so what stands there takes the paving's height where it begins)
      skip.runs++;
      let edge = null;
      for (let o = 0.3; o <= 2.6; o += 0.1) { const q = P(W.len / 2, o); if (surface(...q) != null) { edge = o; break; } }
      if (edge == null) { skip.bare++; continue; }
      if (blocked(...P(W.len / 2, edge + 0.05))) { skip.blocked++; continue; }
      let clear = edge;
      while (clear < 8) { const q = P(W.len / 2, clear + 0.25); if (surface(...q) == null || blocked(...q)) break; clear += 0.25; }
      // (from the wall: the walkable width in front of it)
      const roomy = clear >= 4;
      // the run as shops side by side, 3.5-7 m each (the real units are narrow)
      let a = 0.2;
      while (a < W.len - 2.2) {
        const w = Math.min(W.len - a - 0.2, 3.5 + R() * 3.5);
        if (w < 2.2) break;
        const c = a + w / 2;
        a += w;
        if (!W.lane && R() < 0.35) continue; // (beyond the lanes a front is now and then a lobby or a blank wall)
        fronts++;
        let u = R(), cls = KINDS[0][0];
        for (const [k, p] of KINDS) { if (u < p) { cls = k; break; } u -= p; }
        const food = FOOD.has(cls), face = Math.atan2(W.nx, W.nz);
        // along: from the shop's middle; out: from the wall; r: its footprint radius (0: hung on the wall, takes no
        // ground); dy: a height offset
        const place = (type, along, out, rot, r = 0.4, seed = R(), dy = 0) => {
          const at = c + along;
          if (at < 0.15 || at > W.len - 0.15) return false;
          // (on a narrow lane only what stands flat to the wall: the middle stays a walkway)
          if (r && out > (roomy ? clear - 2.4 : 0.9)) return false;
          const [x, z] = P(at, out);
          let y = surface(x, z);
          if (y == null) { // (short of the paving: its height where it starts, straight out from here)
            if (out > edge + 0.3) return false;
            for (let o = out; o <= edge + 0.5 && y == null; o += 0.1) y = surface(...P(at, o));
            if (y == null) return false;
          } else if (blocked(x, z)) return false;
          if (r && !free(x, z, r)) return false;
          items.push(type, +x.toFixed(2), +z.toFixed(2), +rot.toFixed(3), +(y + dy).toFixed(2), +seed.toFixed(3));
          if (r) take(x, z, r);
          return true;
        };
        // an awning over the shop's glass (modules of 2.4 m), or a cloth valance at a noodle bar or izakaya
        if (R() < (food ? 0.45 : 0.25)) {
          const m = Math.max(1, Math.min(3, Math.round((w + 0.4) / 2.4))), sd = R();
          const kind = food && R() < 0.4 ? IT.valance : R() < 0.25 ? IT.awningS : IT.awning;
          if (kind === IT.valance || roomy) for (let i = 0; i < m; i++) place(kind, -m * 1.2 + 1.2 + i * 2.4, kind === IT.valance ? 0.02 : 0.05, face, 0, sd, -0.25);
        }
        const door = (R() < 0.5 ? -1 : 1) * Math.min(w * 0.22, 1.0);
        if (food && R() < 0.55) place(IT.noren, door, 0.04, face, 0);
        if ((food || cls === 'karaoke') && R() < 0.45) place(IT.lantern, -door * 1.2, 0.04, face, 0);
        if (food && R() < 0.5) place(IT.menu, -door * 0.2 + (door > 0 ? -1 : 1) * Math.max(0.6, w / 2 - 0.7), 0.3, face, 0.5);
        // the standing lit sign out by the door: on nearly every front in these lanes
        if (R() < 0.75) { const sd = R() < 0.5 ? 1 : -1; place(IT.stand, sd * (w / 2 - 0.5), roomy ? 1.0 + R() * 0.4 : 0.45, face + Math.PI / 2, 0.35); }
        // banner flags at the shop's edge, alternating designs
        if (R() < (food ? 0.6 : 0.35)) {
          const nf = 1 + Math.floor(R() * 3), f0 = R() < 0.5 ? IT.nobori : IT.noboriB, a0 = (R() - 0.5) * Math.max(0, w - nf * 0.9);
          for (let i = 0; i < nf; i++) place(i % 2 ? OTHER[f0] : f0, a0 + (i - (nf - 1) / 2) * 0.9, roomy ? 1.3 + R() * 0.3 : 0.35, face + Math.PI / 2 + (R() - 0.5) * 0.3, 0.25);
        }
        // a chemist's or a fashion shop's racks and baskets out on the street
        if ((cls === 'chemist' || cls === 'clothes' || cls === 'accessories' || cls === 'shoes') && R() < 0.6) {
          for (let i = 0, n = 1 + Math.floor(R() * 3); i < n; i++) place(IT.crates, (R() - 0.5) * w * 0.7, 0.35, face + (R() - 0.5) * 0.3, 0.4);
        }
        if (R() < 0.35) place(IT.plants, (R() < 0.5 ? -1 : 1) * (w / 2 - 0.3), 0.35, face + (R() - 0.5) * 0.6, 0.4);
        if (R() < 0.15) place(IT.plantT, door + (door > 0 ? 0.7 : -0.7), 0.3, R() * 6.28, 0.3);
        if (food && roomy && R() < 0.25) place(IT.stools, (R() - 0.5) * w * 0.3, 0.8, face, 0.9);
        if (R() < 0.3) { // a machine or two at the end of the front
          const side = R() < 0.5 ? 1 : -1, a0 = side * (w / 2 - 0.6), v = R() < 0.5 ? IT.vending : IT.vendingB;
          if (place(v, a0, 0.5, face, 0.55) && R() < 0.4) place(OTHER[v], a0 - side * 1.08, 0.5, face, 0.55);
        }
        if (roomy && R() < 0.3) { // bikes leaning in a row along the wall, maybe a scooter
          const nb = 1 + Math.floor(R() * 3), a0 = (R() - 0.5) * w * 0.5, b0 = R() < 0.5 ? IT.bike : IT.bikeB;
          for (let i = 0; i < nb; i++) place(i % 2 ? OTHER[b0] : b0, a0 + i * 0.65, 0.9, face + Math.PI / 2 + (R() - 0.5) * 0.25, 0.32);
          if (R() < 0.4) place(IT.scooter, a0 + nb * 0.65 + 0.5, 1.0, face + Math.PI / 2 + (R() - 0.5) * 0.3, 0.5);
        }
        if (cls === 'convenience' && R() < 0.7) place(IT.ashtray, (R() < 0.5 ? -1 : 1) * (w / 2 - 0.3), 0.8, face, 0.3);
      }
    }
    return { items, fronts, skip };
  }
}
