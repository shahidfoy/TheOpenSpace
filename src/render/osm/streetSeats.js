import { placeOn } from '../eden/seats.js';
import { latOfRow, lonOfCol } from './osmLayer.js';
import { lean } from '../lean.js';
import { SEATS as ROUND } from '../../data/shibuyaGreen.js';

// WHERE YOU CAN SIT DOWN IN A CITY: the benches and bar stools the map's shops put out, the tables of its cafés, everything a
// hand-set street has (heroStretch.js, cityStretch.js), the round seats under the plaza's trees, the bus islands, and the
// benches of every platform, up in the open and down in the metro. Each as eden/seats.js wants it: { x, y, z, ry, h, half, both }.
// A chair somebody is sitting on is not one of them.

// the seats of a piece set by hand, in its own metres, its front to +z: h how high, half how far to either side there is room,
// both: no back to it; chairs: [how far from the table's middle, how high], one at either end, facing in
const BENCH = { h: 0.48, half: 0.62, z: 0.03 }, CAFE = { chairs: [0.64, 0.485] };
export const SIT = {
  shibuya: { bench: { h: 0.47, half: 0.7, both: true }, shelter: { x: -0.25, z: -0.16, h: 0.49, half: 0.8, reach: 1.9 }, cafe: CAFE },
  paris: { bench: BENCH, cafe_a: CAFE, cafe_b: CAFE, cafe_c: CAFE },
  london: { bench: BENCH, cafe: CAFE, pub_bench: { pair: [0.62, 0.47, 0.5] } },
};
const ITEMS = { 40: { h: 0.46, half: 0.55, z: 0.02 }, 22: { h: 0.74, stools: 0.6, both: true } }; // the map's own (streetProps.js ITEM): a bench, three stools in a row
const REACH = 1.15; // m: from the place you would sit (reach: its own, where what stands round it keeps you further off)

// the seats of one thing standing at (x, y, z), turned by a → pushed to out. taken(k): is chair k somebody's?
export function seatsOf(D, x, y, z, a, out, taken = () => false) {
  const c = Math.cos(a), s = Math.sin(a), put = (u, v, turn, h, more) => out.push({ x: x + c * u + s * v, y, z: z - s * u + c * v, ry: a + turn, h, ...more });
  if (D.chairs) { for (const k of [0, 1]) if (!taken(k)) put((k ? 1 : -1) * D.chairs[0], 0, k ? -Math.PI / 2 : Math.PI / 2, D.chairs[1], { chair: true }); }
  else if (D.pair) for (const k of [1, -1]) put(0, k * D.pair[0], k > 0 ? Math.PI : 0, D.pair[1], { half: D.pair[2] });
  else if (D.stools) for (const k of [-1, 0, 1]) put(k * D.stools, 0, 0, D.h, { both: true, chair: true });
  else put(D.x || 0, D.z || 0, 0, D.h, { half: D.half, both: D.both, reach: D.reach });
  return out;
}
// the one of them nearest to P that is within reach, and on your floor
export function nearestSeat(L, P) {
  let best = null, bd = 9;
  for (const s of L) { if (Math.abs(s.y - P.y) > 0.9) continue; const q = placeOn(s, P), d = Math.hypot(q.x - P.x, q.z - P.z); if (d < bd && d < (s.reach || REACH)) { bd = d; best = s; } }
  return best;
}

export class StreetSeats {
  constructor(view) { this.view = view; this.list = []; this.of = new WeakMap(); }
  // the seats within r of P
  gather(P, r = 6) {
    const V = this.view, O = V.osm, L = (this.list = []), close = (x, z, m = r) => Math.abs(x - P.x) < m && Math.abs(z - P.z) < m, v = (this.v ||= P.clone());
    for (const t of O.tiles.values()) {
      const B = t.box, m = t.mesh; if (!m || !B || P.x < B[0] - r || P.x > B[1] + r || P.z < B[2] - r || P.z > B[3] + r) continue;
      const a = m.rotation.y, c = Math.cos(a), s = Math.sin(a), at = (x, z) => [x * c + z * s + m.position.x, -x * s + z * c + m.position.z], I = t.data?.rd?.items;
      if (I) {
        let Q = this.of.get(I); if (!Q) { Q = []; for (let i = 0; i + 5 < I.length; i += 6) if (ITEMS[I[i]]) Q.push(i); this.of.set(I, Q); }
        for (const i of Q) {
          const [x, z] = at(I[i + 1], I[i + 2]); if (!close(x, z)) continue;
          const S = t.S || O.tileSize(t.y), la = latOfRow(t.y + I[i + 2] / S), lo = lonOfCol(t.x + I[i + 1] / S); if (O.plateau?.surveyed(la, lo) || O.plateau?.openCut(la, lo)) continue; // (not drawn there)
          seatsOf(ITEMS[I[i]], x, V.standAtXZ(x, z, P.y + 0.3), z, I[i + 3] + a, L);
        }
      }
      for (const [x, y, z, ry, h, half] of [...(t.rail?.seats || []), ...(t.rail?.under?.seats || [])]) { const [X, Z] = at(x, z); if (close(X, Z)) L.push({ x: X, y, z: Z, ry: ry + a, h, half }); }
    }
    for (const Z of O.plateau?.zones || []) {
      if (Z.state !== 'ready' || Z.off == null || !Z.group.visible) continue; const g = Z.group.position, S = Z.meta?.shops || [];
      for (let i = 0; i < S.length; i += 6) if (ITEMS[S[i]] && close(S[i + 1] + g.x, S[i + 2] + g.z)) seatsOf(ITEMS[S[i]], S[i + 1] + g.x, S[i + 4] + Z.off, S[i + 2] + g.z, S[i + 3], L);
      for (const p of Z.hero?.sit || []) if (close(p.x + g.x, p.z + g.z) && (!lean() || Z.hero.kinds[p.t].big)) seatsOf(SIT.shibuya[p.t], p.x + g.x, p.y + Z.off, p.z + g.z, p.a, L);
      for (const s of Z.west?.seats || []) if (close(s.x + g.x, s.z + g.z)) L.push({ ...s, x: s.x + g.x, y: s.y + Z.off, z: s.z + g.z });
      if (Z.green) for (const [x, y, z] of ROUND) if (close(x + g.x, z + g.z)) L.push({ x: x + g.x, y: y + Z.off, z: z + g.z, ry: 0, h: 0.42, round: 1.1 });
    }
    for (const s of O.cities?.live?.values() || []) {
      const K = SIT[s.def.id]; if (!K || !s.all) continue;
      s.pieces.forEach((p, i) => { if (!K[p.t]) return; const x = s.sx(p.x, p.z), z = s.sz(p.x, p.z); if (close(x, z)) seatsOf(K[p.t], x, s.all[i].y, z, p.a + s.group.rotation.y, L, (k) => !!s.guests?.[i]?.[k]); });
    }
    for (const q of V.life?.cafes || []) if (close(q.x, q.z)) seatsOf({ chairs: [0.62, 0.47] }, q.x, q.y, q.z, -q.yaw, L, (k) => !!q.diners[k]);
    return L;
  }
  // the seat you could sit down on where you stand, or null (looked for a few times a second)
  near(P, now = performance.now()) { if (!(now - (this.at || 0) < 250)) { this.at = now; this.gather(P); } return nearestSeat(this.list, P); }
}
