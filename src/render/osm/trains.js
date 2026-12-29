import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { lineOfTrack, lineOfTrackAlong, linesReady } from './railLines.js';

// TRAINS on the railway (railways.js): electric multiple units built from boxes in the look of the line they run on.
//  · the line comes from the stations along the track (railLines.js, OpenStreetMap's routes): its real colour and its
//    real formation (Yamanote 11 cars of 20 m, Ginza 6 of 16 m, the Tōkaidō Shinkansen 16 of 25 m …)
//  · a stainless car with the line's colour in a band (JR commuter, most subways), a car painted all over in it
//    where that's the line's look (the Ginza line's yellow-orange, the Marunouchi's red), the Shinkansen white with
//    a long nose; a tram one short car; a monorail astride its beam
//  · they run at line speed, stop at each station on the way for half a minute and run on along the next piece of
//    track (the next tile's, or past a junction), turning back only at the real end of the line. Only the ones near
//    you exist, and the one you're riding (trainRide.js). At night their windows and lamps are lit.

const MAX = { ultra: 9, high: 7, medium: 4, mobile: 3, low: 2 };
const NEAR = 1400, FAR = 2200; // m: spawn within, drop beyond

// car shapes (one geometry per formation look, coloured per vertex)
const geoCache = new Map();
const col = (c) => new THREE.Color(c);
function paint(g, c) {
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  if (g.index) return g.toNonIndexed();
  return g;
}
const GLASS = '#1a2027', LAMP = '#fff6d8';
function piece(parts, sx, sy, sz, x, y, z, c) {
  const g = new THREE.BoxGeometry(sx, sy, sz); g.translate(x, y + sy / 2, z);
  // (windows and lamps go apart: they light up at night)
  (c === GLASS || c === LAMP ? parts.lit || parts : parts).push(paint(g, col(c)));
}
// look: { len, w, h, body, stripe, kind ('emu'|'shinkansen'|'tram'|'monorail'), cab: -1|0|1 (front at -z / none / +z), panto }
// one station (its platforms are often mapped as more than one point, a tile apart): the same name, or near
// lines whose trains run on through into each other's track (Tokyo's through services: a Den-en-toshi train goes on
// into the Hanzōmon Line at Shibuya, a Tōyoko one into the Fukutoshin, and so on), by their line codes
const THROUGH = [['DT', 'Z'], ['TY', 'F'], ['MG', 'N'], ['MG', 'I'], ['TY', 'MM']];
const runsOn = (a, b) => a.en === b.en || THROUGH.some(([p, q]) => (a.ref === p && b.ref === q) || (a.ref === q && b.ref === p));
// (two tram stops of one name are two stops, one for each way, unless they stand in the same place: at is in map tiles)
function sameStation(a, b) { return !!a && !!b && (a === b || (a.at && b.at ? Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]) * a.at[2] < 60 : (!!a.name && a.name === b.name) || (!!a.en && a.en === b.en))); }
// the height eased in over a ramp: dy at its start s0, nothing len metres on (either way along)
function rampY(r, s) { const f = Math.max(0, 1 - Math.abs(s - r.s0) / r.len); return r.dy * f * f * (3 - 2 * f); }
// how far over its rails a train is at s on a leg L: a step at its start still easing away, one at its end eased to before it (out)
const lift = (L, s) => (L.ramp ? rampY(L.ramp, s) : 0) + (L.out ? rampY(L.out, s) : 0);
// the doors of a car: their middles along it (car metres, +z the cab end of a head car)
export function carDoors(look, cab = 0) {
  const L = look.len, n = look.kind === 'tram' ? 2 : look.kind === 'shinkansen' ? 2 : L > 18 ? 4 : 3, gap = L / n, out = [];
  for (let d = 0; d < n; d++) {
    const z = look.kind === 'shinkansen' ? (d ? 1 : -1) * (L / 2 - 1.6) : -L / 2 + gap * (d + 0.5);
    if (cab && Math.abs(z * cab - L / 2) < 2.2) continue;
    if (look.kind === 'shinkansen' && cab && z * cab > 0) continue;
    out.push(z);
  }
  return out;
}
function carGeo(look) {
  const key = JSON.stringify(look);
  if (geoCache.has(key)) return geoCache.get(key);
  const { len: L, w: W, h: H, body, stripe, kind, cab, panto } = look;
  const parts = [], glass = GLASS, dark = '#2a2c30', roof = kind === 'shinkansen' ? '#e9ecef' : '#8c9096';
  parts.lit = [];
  const y0 = kind === 'monorail' ? -1.3 : 0.95; // the body's floor line (a monorail's hangs down round the beam)
  // the body, with a nose shaped into it at a cab end (a Shinkansen's long one, an EMU's slight slope)
  {
    const g = new THREE.BoxGeometry(W, H - y0, L, 2, 4, kind === 'shinkansen' ? 24 : 6);
    g.translate(0, y0 + (H - y0) / 2, 0);
    const p = g.attributes.position, nose = kind === 'shinkansen' ? 9.5 : kind === 'tram' ? 0.6 : 0.9;
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i), f = cab ? Math.max(0, (z * cab - (L / 2 - nose)) / nose) : 0; // 0 … 1 into the nose
      if (f <= 0) continue;
      const e = kind === 'shinkansen' ? f * f : f;
      const y = p.getY(i), mid = y0 + (H - y0) * 0.35;
      p.setY(i, y > mid ? y - (y - mid) * e * (kind === 'shinkansen' ? 0.92 : 0.12) : y);
      p.setX(i, p.getX(i) * (1 - e * (kind === 'shinkansen' ? 0.45 : 0.03)));
    }
    g.computeVertexNormals();
    parts.push(paint(g, col(body)));
  }
  const band = (y, h, c, inset = 0) => piece(parts, W + 0.03, h, L - 2 * inset - (cab ? (kind === 'shinkansen' ? 9 : 1) : 0), 0, y, cab ? (-cab * (kind === 'shinkansen' ? 9 : 1)) / 2 : 0, c);
  if (kind === 'shinkansen') {
    band(1.45, 0.28, stripe); band(1.85, 0.12, stripe);
    band(2.25, 0.55, glass, 1.2);
    if (look.top) band(2.85, H - 2.95, look.top); // (the upper body in the trainset's colour: E5 green, E6 red …)
  } else {
    // windows between the doors, the doors themselves, the line's colour band
    const doors = kind === 'tram' ? 2 : L > 18 ? 4 : 3, gap = L / doors;
    band(2.0, 0.85, glass, 0.6);
    for (let d = 0; d < doors; d++) {
      const z = -L / 2 + gap * (d + 0.5);
      if (cab && Math.abs(z * cab - L / 2) < 2.2) continue;
      piece(parts, W + 0.05, 1.85, 1.3, 0, 1.05, z, body);   // the door leaves
      piece(parts, W + 0.07, 0.8, 0.5, 0, 2.05, z - 0.33, glass); piece(parts, W + 0.07, 0.8, 0.5, 0, 2.05, z + 0.33, glass);
    }
    if (stripe) { band(1.55, 0.22, stripe); if (kind !== 'tram' && body !== stripe) band(2.95, 0.12, stripe); }
  }
  // underframe, bogies, the roof with its air-conditioners, a pantograph
  if (kind !== 'monorail') {
    piece(parts, W - 0.4, 0.5, L - 3, 0, 0.45, 0, dark);
    for (const s of kind === 'tram' ? [-1, 1] : [-1, 1]) piece(parts, W - 0.5, 0.65, 2.6, 0, 0.12, s * (L / 2 - (kind === 'tram' ? 2.4 : 3.6)), '#1d1f22');
  } else piece(parts, 0.95, 0.3, L - 1.5, 0, -1.35, 0, '#9a9ca0');
  piece(parts, W - 0.3, 0.12, L - (cab ? (kind === 'shinkansen' ? 10 : 1.5) : 0.5), 0, H - 0.04, cab ? (-cab * (kind === 'shinkansen' ? 10 : 1.5)) / 2 : 0, roof);
  if (kind === 'emu') for (const s of [-1, 1]) piece(parts, 1.7, 0.35, 2.6, 0, H, s * L * 0.22, '#b9bcc0');
  if (panto && kind !== 'monorail') {
    piece(parts, 1.9, 0.06, 0.4, 0, H + 1.15, 0, '#3a3d42'); // the pan head
    piece(parts, 0.08, 1.2, 0.08, 0, H, -0.35, '#4a4d52'); piece(parts, 0.08, 1.2, 0.08, 0, H, 0.35, '#4a4d52');
  }
  // the cab: its windscreen, a lamp each side
  if (cab) {
    const z = cab * (L / 2 - (kind === 'shinkansen' ? 7.8 : 0.35));
    if (kind === 'shinkansen') piece(parts, W * 0.5, 0.5, 2.2, 0, 2.35, z, glass);
    else { piece(parts, W - 0.2, 1.0, 0.12, 0, 1.95, cab * (L / 2 + 0.02), glass); for (const s of [-1, 1]) piece(parts, 0.3, 0.14, 0.1, s * (W / 2 - 0.35), 1.45, cab * (L / 2 + 0.04), LAMP); }
  }
  // the open doorways (on the +x side; mirrored to the platform's): dark, shown while the doors stand open
  const dw = [];
  for (const z of carDoors(look, cab)) { const b = new THREE.BoxGeometry(0.06, 1.85, 1.3); b.translate(W / 2 + 0.06, (kind === 'monorail' ? -0.2 : 1.12) + 0.925, z); dw.push(b); }
  const g = { body: mergeGeometries(parts), lit: mergeGeometries(parts.lit), door: dw.length ? mergeGeometries(dw) : null };
  g.body.computeBoundingSphere(); g.lit.computeBoundingSphere();
  geoCache.set(key, g);
  return g;
}
const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.35 });
// windows and lamps: dark glass by day; lit from inside at night (the warm glow of a carriage passing)
const litMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.15, metalness: 0.3, emissive: new THREE.Color(1, 0.93, 0.8), emissiveIntensity: 0 });
const doorMat = new THREE.MeshBasicMaterial({ color: 0x0b0c0e });
const DWELL = [22, 34]; // s at a station: doors open, people on and off

// how a line looks (from what's known of it), and its formation
function lookOf(T, info, region) {
  const sub = T.sub;
  if (sub === 'tram') return { cars: 1, len: 13, w: 2.3, h: 3.5, body: info?.colour || '#e7e3d6', stripe: '#3a6b4a', kind: 'tram', panto: true, v: 11 };
  if (sub === 'monorail') return { cars: info?.cars || 4, len: info?.carLen || 15, w: 2.98, h: 3.2, body: '#f1f2f3', stripe: info?.colour || '#1f6fb5', kind: 'monorail', panto: false, v: 16 };
  if (info?.kind === 'shinkansen') return { cars: Math.min(16, info.cars || 16), len: 25, w: 3.38, h: 3.6, body: '#f4f5f6', stripe: info.colour && info.colour !== '#ffffff' ? info.colour : '#1e50a2', kind: 'shinkansen', top: info.body || null, panto: true, v: 44 };
  const subway = sub === 'subway' || info?.kind === 'subway';
  const cars = info?.cars || (subway ? 8 : region?.asia ? 10 : 8), len = info?.carLen || 20;
  const steel = '#c9ccd0';
  return {
    cars: Math.min(cars, 12), len, w: len < 17 ? 2.55 : 2.9, h: len < 17 ? 3.45 : 3.65,
    body: info?.body || steel, stripe: info?.band || info?.colour || (subway ? '#6b7a8c' : '#3d7a54'),
    kind: 'emu', panto: !(info?.body && len < 17) && !(sub === 'subway' && !region?.asia), v: subway ? 19 : 25, // (the Ginza and Marunouchi take power from a third rail, and so do the metros outside Asia: no wire there, railways.js)
  };
}

export class Trains {
  constructor(rw) {
    this.rw = rw;
    this.list = [];
    this.group = new THREE.Group();
    this.spawnT = 0;
    this.added = false;
    this.ids = 0;
  }

  // every track of the tiles near (x, z) in scene space: [{t, T}]
  tracksNear(cam, r = NEAR, minLen = 120, svc = false) {
    const out = [];
    for (const t of this.rw.layer.tiles.values()) {
      if (!t.mesh || !t.rail || !t.box) continue;
      const cx = (t.box[0] + t.box[1]) / 2, cz = (t.box[2] + t.box[3]) / 2;
      if (Math.hypot(cx - cam.x, cz - cam.z) > r + (t.box[1] - t.box[0])) continue;
      for (const T of t.rail.tracks) if ((svc || !T.svc) && T.P[T.P.length - 1].s > minLen) out.push({ t, T });
    }
    return out;
  }

  // tile-local point at distance s along T → scene space (into out); out.dx/dz: the track's heading there (+s)
  at(t, T, s, out) {
    const P = T.P, n = P.length;
    s = Math.max(0, Math.min(P[n - 1].s, s));
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P[m].s <= s) lo = m; else hi = m; }
    const a = P[lo], b = P[hi], f = (s - a.s) / (b.s - a.s || 1);
    const lx = a.x + (b.x - a.x) * f, lz = a.z + (b.z - a.z) * f, y = T.y[lo] + (T.y[hi] - T.y[lo]) * f;
    const m = t.mesh, th = m.rotation.y, c = Math.cos(th), sn = Math.sin(th);
    const ex = b.x - a.x, ez = b.z - a.z, el = Math.hypot(ex, ez) || 1;
    out.dx = (ex * c + ez * sn) / el; out.dz = (-ex * sn + ez * c) / el;
    return out.set(m.position.x + lx * c + lz * sn, y, m.position.z - lx * sn + lz * c);
  }
  toScene(t, lx, lz, out) {
    const m = t.mesh, th = m.rotation.y, c = Math.cos(th), sn = Math.sin(th);
    return out.set(m.position.x + lx * c + lz * sn, 0, m.position.z - lx * sn + lz * c);
  }
  // the nearest point of track T (tile t) to scene (x, z): { s, d, i }
  nearestOn(t, T, x, z, step = 1) {
    const m = t.mesh, th = m.rotation.y, c = Math.cos(th), sn = Math.sin(th);
    const dx = x - m.position.x, dz = z - m.position.z, lx = dx * c - dz * sn, lz = dx * sn + dz * c;
    let bs = 0, bd = Infinity, bi = 0;
    const P = T.P;
    for (let i = 0; i + 1 < P.length; i += step) {
      const a = P[i], b = P[Math.min(P.length - 1, i + step)], ex = b.x - a.x, ez = b.z - a.z, L2 = ex * ex + ez * ez || 1;
      const u = Math.max(0, Math.min(1, ((lx - a.x) * ex + (lz - a.z) * ez) / L2));
      const d = Math.hypot(a.x + ex * u - lx, a.z + ez * u - lz);
      if (d < bd) { bs = a.s + (b.s - a.s) * u; bd = d; bi = i; }
    }
    return { s: bs, d: bd, i: bi };
  }
  // is all of track T further than r from scene (x, z)? (by its bounds: every piece of every track for 600 m round was
  // measured point by point, 40 ms at a big station, for the one that begins where this one ends)
  farFrom(t, T, x, z, r) {
    let b = T.bounds;
    if (b?.P !== T.P) { b = T.bounds = { P: T.P, x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity }; for (const p of T.P) { b.x0 = Math.min(b.x0, p.x); b.x1 = Math.max(b.x1, p.x); b.z0 = Math.min(b.z0, p.z); b.z1 = Math.max(b.z1, p.z); } }
    const m = t.mesh, th = m.rotation.y, c = Math.cos(th), sn = Math.sin(th), dx = x - m.position.x, dz = z - m.position.z, lx = dx * c - dz * sn, lz = dx * sn + dz * c;
    return Math.hypot(Math.max(0, b.x0 - lx, lx - b.x1), Math.max(0, b.z0 - lz, lz - b.z1)) > r;
  }

  // ---------------------------------------------------------------- the stations on a train's way
  // every platform of the loaded tiles beside the track the train is on now (the station's tile may not be the
  // track's: the tiles overlap), as distances along it
  stopsOn(R) { const L = R.legs[R.legs.length - 1]; return this.stopsOnPiece(L.t, L.T); }
  // (kept with the piece until another tile's platforms come or go)
  stopsOnPiece(t0, T0) {
    let n = this.rw.ver * 100; for (const t of this.rw.layer.tiles.values()) if (t.mesh && t.rail) n++;
    if (T0.calls?.n !== n) T0.calls = { n, list: this.findStops(t0, T0) };
    return T0.calls.list.filter((o) => o.t.mesh);
  }
  findStops(t0, T0) {
    const L = { t: t0, T: T0 }, out = [], P = new THREE.Vector3();
    for (const t of this.rw.layer.tiles.values()) {
      if (!t.mesh || !t.rail) continue;
      for (const st of t.rail.stations) {
        if (st.underground !== !!L.T.tunnel) continue;
        this.toScene(t, st.x, st.z, P);
        if (this.farFrom(L.t, L.T, P.x, P.z, 14)) continue;
        const h = this.nearestOn(L.t, L.T, P.x, P.z, 2);
        // (a tram stop is its own track's only: the other way's, 100 m on under the same name, was stopped at instead)
        if (st.rail && this.nearestOn(L.t, L.T, this.toScene(t, st.rail[0], st.rail[1], P).x, P.z, 2).d > 1) continue;
        if (h.d > 14 || Math.abs(st.y - 1.1 - (L.T.y[h.i] ?? st.y)) > 3) continue;
        // (only where a platform is beside this track: not a station whose platform is on the line next door)
        const Q = this.at(L.t, L.T, h.s, this._q || (this._q = new THREE.Vector3())), y = Q.y + 1.1;
        if (![1, -1].some((sd) => this.rw.floorAt(Q.x - Q.dz * sd * 2.3, Q.z + Q.dx * sd * 2.3, y) != null)) continue;
        out.push({ s: h.s, st, t });
      }
    }
    out.sort((a, b) => a.s - b.s);
    return out;
  }

  // ---------------------------------------------------------------- along the track and onto the next piece
  // the point d metres behind the head, back along the pieces of track the train has come over
  behind(R, d, out) {
    for (let i = R.legs.length - 1; i >= 0; i--) {
      const L = R.legs[i], from = i === R.legs.length - 1 ? R.s : L.sOut, avail = (from - L.sIn) * L.dir;
      if (d <= avail || i === 0) { const s = from - L.dir * d; this.at(L.t, L.T, s, out); out.y += lift(L, s); return out; }
      d -= avail;
    }
    return out;
  }
  // is the point d behind the head (d < 0: ahead, on the piece it runs on now) inside a drawn tunnel: on a tunnel
  // piece, and no more than a little off its height there (a ramp easing a step between pieces lifts the train off
  // the piece it's on, and the tunnel is drawn at the piece's own height)
  inTunnel(R, d) {
    for (let i = R.legs.length - 1; i >= 0; i--) {
      const L = R.legs[i], from = i === R.legs.length - 1 ? R.s : L.sOut, avail = (from - L.sIn) * L.dir;
      if (d <= avail || i === 0) return !!L.T.tunnel && Math.abs(lift(L, from - L.dir * d)) < 1.5;
      d -= avail;
    }
    return false;
  }
  // near the end of its piece: the piece of track it runs on to (one that passes under the head going the same
  // way and reaches further), or null
  findNext(R) {
    const to = R.due && performance.now() < R.due.until && !sameStation(R.lastStop?.st, R.due.st) ? R.due.st.T : null; // (where someone waits for it: at a junction, that way)
    const A = this.nextOf(R.legs[R.legs.length - 1], R.info, to);
    // (and the one after it, when that's short: a platform two pieces on is braked for in time)
    if (A) { const reach = A.dir > 0 ? A.T.P[A.T.P.length - 1].s - A.s : A.s; if (reach < 600) A.then = this.nextOf({ t: A.t, T: A.T, dir: A.dir, ramp: null }, R.info, to); }
    return A;
  }
  // the line a piece of track belongs to (once the stations' lines are known), or null: from the stations along it,
  // and underground, from the pieces it runs on to as well (railLines.js). (On the surface, where a bundle of lines
  // run side by side into a terminus, what a piece runs on to says no more than its stations.)
  lineOf(t, T) {
    if (T.info === undefined && linesReady()) {
      T.info = !T.tunnel && T.sub !== 'subway' ? lineOfTrack(t, T.P, T.sub) || false : lineOfTrackAlong(t, T.P, T.sub, (dir) => {
        const out = [];
        let L = { t, T, dir, ramp: null }, far = 0;
        for (let i = 0; i < 6 && far < 2500; i++) {
          const nx = this.nextOf(L);
          if (!nx || nx.T === T) break;
          out.push([nx.t, nx.T.P, nx.T.sub]);
          far += nx.dir > 0 ? nx.T.P[nx.T.P.length - 1].s - nx.s : nx.s;
          L = { t: nx.t, T: nx.T, dir: nx.dir, ramp: null };
        }
        return out;
      }) || false;
    }
    return T.info || null;
  }
  // (info: the train's line. Where the track divides, a piece of its own line before one of another: a train kept
  // the line it set out on, and ran on to the other line's track where the map joins them)
  nextOf(L, info = null, to = null) {
    // (looked for where this piece ends, where the next one must begin)
    const sE = L.dir > 0 ? L.T.P[L.T.P.length - 1].s : 0, H = this.at(L.t, L.T, sE, new THREE.Vector3());
    if (L.ramp) H.y += rampY(L.ramp, sE);
    const hx = H.dx * L.dir, hz = H.dz * L.dir, left = 0;
    let best = null;
    const cands = [];
    for (const { t, T } of this.tracksNear(H, 600, 0, true)) { // (short pieces too: a bridge, a level crossing; a siding last)
      if (T === L.T || (T.sub === 'monorail') !== (L.T.sub === 'monorail')) continue;
      if (this.farFrom(t, T, H.x, H.z, 3)) continue;
      const h = this.nearestOn(t, T, H.x, H.z);
      if (h.d > 3) continue;
      const Q = this.at(t, T, h.s, new THREE.Vector3());
      const dy = H.y - Q.y;
      const endOn = h.d < 1.5 && (h.s <= 8 || h.s >= T.P[T.P.length - 1].s - 8); // (the next piece begins right here)
      if (Math.abs(dy) > (!!T.tunnel === !!L.T.tunnel ? 30 : 15) || (Math.abs(dy) > 6 && !!T.tunnel === !!L.T.tunnel && !endOn)) continue; // (a portal: down into the tunnel or up out of it; or one tunnel piece on from another a level down, end to end)
      if (Math.abs(dy) > 1.5 && !endOn && h.s > 8 && h.s < T.P[T.P.length - 1].s - 8) continue; // (end to end only: not onto a line crossing above or below)
      const dot = Q.dx * hx + Q.dz * hz;
      if (Math.abs(dot) < 0.8) continue; // (through a switch the next piece can start at an angle)
      const dir = dot > 0 ? 1 : -1, reach = dir > 0 ? T.P[T.P.length - 1].s - h.s : h.s;
      if (reach < left + 0.5) continue;
      const score = Math.min(reach, 400) * (0.5 + dot * dir) - h.d * 50 - Math.abs(dy) * (T.tunnel && L.T.tunnel ? 300 : 20) - (T.svc ? 500 : 0);
      cands.push({ t, T, s: h.s, dir, score, dy });
    }
    if (info && cands.length > 1) for (const c of cands) { const i = this.lineOf(c.t, c.T); if (i && !runsOn(i, info)) c.score -= 600; }
    if (to) for (const c of cands) if (c.T === to) c.score += 2000;
    for (const c of cands) if (!best || c.score > best.score) best = c;
    return best;
  }
  // is the end of this piece where the line ends (another loaded tile's railway is there and nothing runs on), or
  // only where the loaded map does (wait at the signal for the next tile)?
  lineEnds(R) {
    if (this.rw.queue?.length) return false; // (a tile's railway still to build: it may run on there)
    const L = R.legs[R.legs.length - 1], E = this.at(L.t, L.T, L.dir > 0 ? 1e9 : 0, new THREE.Vector3());
    for (const t of this.rw.layer.tiles.values()) {
      if (t === L.t || !t.box || !t.rail) continue;
      const m = R === this.rider ? 300 : 60; // (the train you're on: surer than that before it turns back)
      if (E.x > t.box[0] + m && E.x < t.box[1] - m && E.z > t.box[2] + m && E.z < t.box[3] - m) return true;
    }
    const b = L.t.box; // (well inside its own tile: the end of the line)
    return !!b && E.x > b[0] + 300 && E.x < b[1] - 300 && E.z > b[2] + 300 && E.z < b[3] - 300;
  }
  // the station this train calls at next, along the very track it will run on: { st, d } (m from its head to the mark),
  // or null when none is found within far metres (a station it only runs through isn't one)
  nextCall(R, far = 5000) {
    const L0 = R.legs[R.legs.length - 1];
    let L = { t: L0.t, T: L0.T, dir: L0.dir, ramp: null }, from = R.s, gone = 0;
    for (let i = 0; i < 24 && gone < far; i++) {
      let best = null;
      for (const o of i ? this.stopsOnPiece(L.t, L.T) : R.stops) {
        const d = (o.s + (L.dir * R.total) / 2 - from) * L.dir;
        if (d > -1 && !sameStation(o.st, R.lastStop?.st) && (!best || d < best.d)) best = { st: o.st, d };
      }
      if (best) return { st: best.st, d: gone + best.d };
      gone += Math.max(0, (L.dir > 0 ? L.T.P[L.T.P.length - 1].s - from : from));
      const nx = this.nextOf(L, R.info);
      if (!nx || !nx.t.mesh) return null;
      L = { t: nx.t, T: nx.T, dir: nx.dir, ramp: null }; from = nx.s;
    }
    return null;
  }
  // how far on from s0 along T a step of dy is eased away: done before the first platform there (a train came through
  // Shibuya's metres over its rails)
  rampLen(t, T, s0, dir, dy) {
    let to = Infinity;
    for (const o of this.stopsOnPiece(t, T)) { const d = (o.s - s0) * dir; if (d >= 0) to = Math.min(to, Math.max(0, d - 110)); }
    return Math.min(Math.max(120, Math.abs(dy) * 14), Math.max(25, to));
  }
  // A STEP RIGHT BEFORE A PLATFORM: no room to ease it away there, so it is done on the piece before
  easeOut(R) {
    const L = R.legs[R.legs.length - 1], A = R.ahead; if (!A?.t.mesh || L.out || Math.abs(A.dy || 0) < 0.3) return;
    const all = Math.max(120, Math.abs(A.dy) * 14), there = this.rampLen(A.t, A.T, A.s, A.dir, A.dy); if (there > all - 1) return;
    const sE = L.dir > 0 ? L.T.P[L.T.P.length - 1].s : 0; let len = Math.min(all, (sE - R.s) * L.dir);
    for (const o of this.stopsOnPiece(L.t, L.T)) len = Math.min(len, Math.abs(sE - o.s) - 110);
    if (len > there) L.out = { dy: -A.dy, s0: sE, len };
  }
  onto(R, nx) {
    const L = R.legs[R.legs.length - 1];
    L.sOut = R.s;
    // (a step in height where the pieces meet, a portal's ramp the map leaves out: eased away over the new piece.
    // nx.dy is measured from where the train really is, a ramp still easing on this piece included: adding that
    // again doubled it at every join, and trains drifted tens of metres off their track, deep into the rock)
    const dy = (nx.dy || 0) + (L.out ? rampY(L.out, L.dir > 0 ? L.T.P[L.T.P.length - 1].s : 0) : 0);
    R.legs.push({ t: nx.t, T: nx.T, rail: nx.t.rail, dir: nx.dir, sIn: nx.s, ramp: Math.abs(dy) > 0.05 ? { dy, s0: nx.s, len: this.rampLen(nx.t, nx.T, nx.s, nx.dir, dy) } : null });
    R.s = nx.s; R.dir = nx.dir; R.t = nx.t; R.T = nx.T; R.rail = nx.t.rail;
    // (only as many pieces behind as the train is long)
    let keep = 0, len = 0;
    for (let i = R.legs.length - 1; i >= 0; i--) { const Q = R.legs[i]; len += Math.abs((i === R.legs.length - 1 ? R.s : Q.sOut) - Q.sIn); keep++; if (len > R.total + 40) break; }
    R.legs.splice(0, R.legs.length - keep);
    R.stops = this.stopsOn(R); R.nextT = 0.5; R.ahead = this.findNext(R); this.easeOut(R);
    if (R.carry) { R.stops = R.stops.filter((o) => !sameStation(o.st, R.carry.st)); R.stops.push({ s: nx.s + nx.dir * (R.carry.at + 1) - (nx.dir * R.total) / 2, st: R.carry.st, t: R.carry.t }); R.stops.sort((a, b) => a.s - b.s); R.carry = null; } // (lastStop kept: the pieces overlap, the platform just left may be on this one too)
  }
  // at the end of the line: the driver walks to the other cab; the tail becomes the head
  reverse(R) {
    const legs = R.legs, last = legs.length - 1;
    // where the tail is: which piece, how far along
    let d = R.total, j = last, sTail = R.s;
    for (let i = last; i >= 0; i--) {
      const L = legs[i], from = i === last ? R.s : L.sOut, avail = (from - L.sIn) * L.dir;
      j = i;
      if (d <= avail || i === 0) { sTail = from - L.dir * Math.min(d, avail); break; }
      d -= avail;
    }
    const out = [];
    for (let i = last; i >= j; i--) {
      const L = legs[i], from = i === last ? R.s : L.sOut;
      out.push({ t: L.t, T: L.T, rail: L.rail, dir: -L.dir, sIn: from, sOut: L.sIn, ramp: L.ramp, out: L.out });
    }
    R.legs = out;
    const H = out[out.length - 1];
    R.ahead = null;
    R.rev = !R.rev; // (the cars stay as they are: the last is now the first, each facing back the way it came)
    R.s = sTail; R.dir = H.dir; R.t = H.t; R.T = H.T; R.rail = H.rail;
    R.stops = this.stopsOn(R); R.nextT = 0;
  }

  // where every train is: points along each, every 5 m, in a 5 m grid (with which way it runs there), so a train can
  // see one on the track ahead of it whichever piece of track either is on (the map's pieces overlap at joins, and two
  // pieces can run along the same rails)
  occupancy() {
    const G = new Map(), P = new THREE.Vector3(), Q = new THREE.Vector3();
    for (const R of this.list) {
      for (let d = 0; d <= R.total; d += 5) {
        this.behind(R, d, P); this.behind(R, Math.min(d + 5, R.total + 5), Q);
        const k = `${Math.floor(P.x / 5)},${Math.floor(P.z / 5)}`, hx = P.x - Q.x, hz = P.z - Q.z, hl = Math.hypot(hx, hz) || 1;
        let c = G.get(k); if (!c) G.set(k, (c = []));
        c.push({ R, x: P.x, y: P.y, z: P.z, hx: hx / hl, hz: hz / hl });
      }
    }
    return G;
  }
  // a train in the grid within 2.5 m of (x, y, z) (not R itself; with a heading, only one running that way)
  occupied(G, x, y, z, R, hx, hz) {
    const cx = Math.floor(x / 5), cz = Math.floor(z / 5);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      for (const o of G.get(`${cx + i},${cz + j}`) || []) {
        if (o.R === R || Math.abs(o.y - y) > 4 || (o.x - x) ** 2 + (o.z - z) ** 2 > 6.25) continue;
        if (hx !== undefined && o.hx * hx + o.hz * hz < 0.3) continue; // (coming the other way on a line mapped as one track: let it by)
        return o.R;
      }
    }
    return null;
  }
  // the point x m ahead of the head, on along the pieces it runs on to (null past what's known)
  aheadAt(R, x, out) {
    const L = R.legs[R.legs.length - 1], Ls = L.T.P[L.T.P.length - 1].s, room = ((L.dir > 0 ? Ls : 0) - R.s) * L.dir;
    if (x <= room) return this.at(L.t, L.T, R.s + L.dir * x, out);
    let A = R.ahead, left = x - room;
    while (A?.t.mesh) {
      const reach = A.dir > 0 ? A.T.P[A.T.P.length - 1].s - A.s : A.s;
      if (left <= reach) { this.at(A.t, A.T, A.s + A.dir * left, out); if (Math.abs(A.dy || 0) > 0.05 && !L.out) out.y += rampY({ dy: A.dy, s0: A.s, len: this.rampLen(A.t, A.T, A.s, A.dir, A.dy) }, A.s + A.dir * left); return out; }
      left -= reach; A = A.then;
    }
    return null;
  }
  // how far ahead (up to `range`) the track is clear of trains running the same way
  clearAhead(R, G, range) {
    const P = this._p ||= new THREE.Vector3(), Q = this._q ||= new THREE.Vector3();
    if (!this.aheadAt(R, 0, Q)) return range;
    for (let x = 5; x <= range; x += 5) {
      if (!this.aheadAt(R, x, P)) return range;
      const hx = P.x - Q.x, hz = P.z - Q.z, hl = Math.hypot(hx, hz) || 1;
      if (this.occupied(G, P.x, P.y, P.z, R, hx / hl, hz / hl)) return x - 5;
      Q.copy(P);
    }
    return range;
  }

  // the cars of the trains within r of (x, z), as boxes the walker's camera keeps out of: [middle x, z, cos, sin, half width,
  // half length, floor y, roof y] (it hung inside the train that pulled in behind you, and all you saw was its wall)
  carsNear(x, z, r = 25) {
    const out = [];
    for (const R of this.list) for (const m of R.g.children) {
      const p = m.position;
      if (Math.abs(p.x - x) < r && Math.abs(p.z - z) < r) out.push([p.x, p.z, Math.cos(m.rotation.y), Math.sin(m.rotation.y), R.look.w / 2, R.look.len / 2, p.y, p.y + (R.look.h || 3.7) + 0.3]);
    }
    return out;
  }
  // someone waits at a station, and no train is there or on its way: one sets off to it from a few hundred metres up the
  // line. (They ran at random over every track around, three at a time on a phone: a platform could stay empty for minutes)
  call(cam, max) {
    let at = null, bd = 110;
    const P = new THREE.Vector3(), here = [];
    for (const t of this.rw.layer.tiles.values()) for (const st of (t.mesh && t.rail?.stations) || []) {
      this.toScene(t, st.x, st.z, P);
      const d = Math.hypot(P.x - cam.x, P.z - cam.z);
      if (d > 160 || Math.abs(st.y - cam.y) > 8) continue;
      here.push({ t, st });
      if (d < bd) { bd = d; at = st; }
    }
    if (!at) return;
    const now = performance.now();
    const same = (st) => sameStation(st, at) && !!st.underground === !!at.underground; // (the subway under it is another station)
    const own = here.filter((o) => same(o.st)); // (the platform you stand on first)
    for (const o of own) o.d = this.nearestOn(o.t, o.st.T, cam.x, cam.z).d;
    own.sort((a, b) => a.d - b.d);
    const mine = own[0].st; // (a train at another of its platforms is no use to you)
    if (this.list.some((R) => (R.T === mine.T && (R.atStop || !same(R.lastStop?.st))) || (R.due?.st === mine && now < R.due.until && !same(R.lastStop?.st)))) return;
    for (let k = 0; k < 4; k++) {
      const { t, st } = own[Math.min(own.length - 1, k >> 1)], dir = (k & 1) === (this.ids & 1) ? 1 : -1;
      // back up the line from the platform, against the way it will come
      let L = { t, T: st.T, dir: -dir, ramp: null }, gone = dir > 0 ? st.s : st.T.P[st.T.P.length - 1].s - st.s;
      for (let i = 0; i < 6; i++) {
        const nx = this.nextOf(L);
        if (!nx) break;
        const Ls = nx.T.P[nx.T.P.length - 1].s, reach = nx.dir > 0 ? Ls - nx.s : nx.s, need = Math.max(0, 350 - gone);
        if (reach > need + 5) { // (its head here, and the rest of it behind)
          const n0 = this.list.length;
          if (n0 >= max) {
            const down = cam.y < this.rw.view.groundAtXZ(cam.x, cam.z) - 2;
            const out = this.list.findIndex((R) => R !== this.rider && (!!R.T.tunnel !== down || Math.hypot(R.g.children[0].position.x - cam.x, R.g.children[0].position.z - cam.z) > 700));
            if (out < 0) return;
            this.group.remove(this.list[out].g); this.list.splice(out, 1);
          }
          const n = this.list.length;
          this.spawn(cam, { t: nx.t, T: nx.T, dir: -nx.dir, s: nx.s + nx.dir * (need + 2), info: this.lineOf(t, st.T) }); // (the platform's line)
          if (this.list.length > n) { this.list[n].due = { st, until: now + 90000 }; return; }
          break;
        }
        gone += reach;
        L = { t: nx.t, T: nx.T, dir: nx.dir, ramp: null };
      }
    }
  }
  // on: { t, T, dir, s, info } sets one of a line on a track, else one goes somewhere near
  spawn(cam, on = null) {
    const all = on ? [on] : this.tracksNear(cam);
    if (!all.length) return;
    const { t, T } = all[(Math.random() * all.length) | 0];
    const Ls = T.P[T.P.length - 1].s;
    const info = on?.info || this.lineOf(t, T), look = lookOf(T, info, t.data.region);
    const total = look.cars * look.len;
    if (Ls < total + 20) return;
    const dir = on ? on.dir : Math.random() < 0.5 ? 1 : -1;
    // somewhere along it near you (its closest point, give or take 500 m)
    let bi = 0, bd = Infinity;
    const C = this._c ||= new THREE.Vector3();
    for (let i = 0; i < T.P.length; i += 4) { this.at(t, T, T.P[i].s, C); const d = Math.hypot(C.x - cam.x, C.z - cam.z); if (d < bd) { bd = d; bi = i; } }
    if (bd > NEAR) return;
    const want = on ? on.s : T.P[bi].s + (Math.random() - 0.5) * 1000;
    const s = dir > 0 ? Math.max(total, Math.min(Ls - 1, want)) : Math.min(Ls - total, Math.max(1, want));
    // not into another train on this track
    if (this.list.some((o) => o.T === T && Math.abs(o.s - s) < total + 150)) return;
    // nor onto (or just ahead of, or behind) one on another piece of track along the same rails: the map's pieces
    // overlap at joins, and a train's last cars can still be on this one
    if (this.list.length) {
      const G = this.occupancy(), P = new THREE.Vector3();
      for (let d = -100; d <= total + 100; d += 5) {
        const ss = s - dir * d;
        if (ss < 0 || ss > Ls) continue;
        this.at(t, T, ss, P);
        if (this.occupied(G, P.x, P.y, P.z, null)) return;
      }
    }
    // (nor on a level crossing or just before one: its barriers want the time to come down)
    const X = !on && !T.tunnel && this.rw.crossings?.near;
    if (X?.length) for (let d = -170; d <= total; d += 8) { const ss = s - dir * d; if (ss < 0 || ss > Ls) continue; this.at(t, T, ss, C); if (X.some((q) => Math.hypot(q.sx - C.x, q.sz - C.z) < q.r + 8)) return; }
    const g = new THREE.Group();
    for (let i = 0; i < look.cars; i++) {
      const cab = look.cars === 1 ? 0 : i === 0 ? 1 : i === look.cars - 1 ? -1 : 0; // (the cab end at local +z: the head's front)
      const G = carGeo({ len: look.len, w: look.w, h: look.h, body: look.body, stripe: look.stripe, top: look.top, kind: look.kind, cab: look.cars === 1 ? 0 : cab, panto: look.panto && (look.kind === 'tram' || i % 3 === 1) });
      const m = new THREE.Mesh(G.body, mat);
      m.castShadow = true; m.receiveShadow = true; m.rotation.order = 'YXZ';
      const lit = new THREE.Mesh(G.lit, litMat), door = G.door ? new THREE.Mesh(G.door, doorMat) : null;
      m._alike = lit._alike = true; // (the cars of one shape in one draw: flatScene.js)
      m.add(lit); if (door) { door.visible = false; m.add(door); }
      m.userData = { lit, door, cab };
      g.add(m);
    }
    this.group.add(g);
    const R = { id: ++this.ids, t, T, rail: t.rail, s, dir, v: look.v * 0.6, vmax: look.v, look, total, g, legs: [{ t, T, rail: t.rail, dir, sIn: dir > 0 ? 0 : Ls }], stops: [], dwell: 0, lastStop: null, doors: 0, info, hold: 0, nextT: 0 };
    R.stops = this.stopsOn(R);
    this.list.push(R);
  }

  update(dt, info, cam) {
    if (!this.added) { this.rw.layer.group.add(this.group); this.added = true; }
    dt = Math.min(dt, 0.1);
    const q = this.rw.view.app?.quality || 'ultra', max = info.agl < 900 || this.rider ? MAX[q] ?? 6 : 0;
    // (a tile let go, or built afresh, takes the trains on it along: before anything asks where they are)
    for (let k = this.list.length - 1; k >= 0; k--) { const R = this.list[k]; if (R.legs.some((L) => !L.t.mesh || L.t.rail !== L.rail)) { if (R === this.rider) this.onLost?.(R); this.group.remove(R.g); this.list.splice(k, 1); } }
    this.spawnT -= dt;
    if (this.spawnT <= 0 && this.list.length < max) { this.spawnT = 0.25; this.spawn(cam); }
    if (!this.rider && max && (this.callT = (this.callT ?? 3) - dt) <= 0) { this.callT = 2; this.call(cam, max); }
    litMat.emissiveIntensity = 1.1 * THREE.MathUtils.smoothstep(this.rw.layer.U?.uNight?.value ?? 0, 0.2, 0.6);
    const A = this._a ||= new THREE.Vector3(), B = this._b ||= new THREE.Vector3();
    if (this.rw.ver !== this.ver) { this.ver = this.rw.ver; for (const R of this.list) R.stops = this.stopsOn(R); } // (new platforms built)
    if ((this.occT = (this.occT ?? 0) - dt) <= 0) { this.occT = 0.5; this.occ = this.occupancy(); for (const R of this.list) R.blockT = 0; } // (where every train is, twice a second)
    for (let k = this.list.length - 1; k >= 0; k--) {
      const R = this.list[k], mine = R === this.rider;
      const gone = R.legs.some((L) => !L.t.mesh || L.t.rail !== L.rail) || (this.list.length > max && !mine);
      if (!gone) this.at(R.t, R.T, R.s, A);
      if (gone || (!mine && Math.hypot(A.x - cam.x, A.z - cam.z) > FAR)) { if (mine) this.onLost?.(R); this.group.remove(R.g); this.list.splice(k, 1); continue; }
      this.run(R, dt);
      // each car between its two bogies, head first
      for (let i = 0; i < R.g.children.length; i++) {
        const m = R.g.children[i], n = R.g.children.length;
        const c = (R.rev ? n - 1 - i : i) * R.look.len + R.look.len / 2;
        this.behind(R, c + R.look.len * 0.35, A); this.behind(R, c - R.look.len * 0.35, B);
        m.position.set((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
        // facing the way it runs (each car's +z), pitched with the grade
        const fx = B.x - A.x, fy = B.y - A.y, fz = B.z - A.z;
        m.rotation.set(-Math.atan2(fy, Math.hypot(fx, fz)) * (R.rev ? -1 : 1), Math.atan2(fx, fz) + (R.rev ? Math.PI : 0), 0);
      }
      if (R.needSide) { R.needSide = false; R.side = this.doorSide(R); }
      const open = R.doors > 0.12;
      for (const m of R.g.children) { const D = m.userData.door; if (D) { D.visible = open && m !== R.hideCar; D.scale.x = R.side || 1; } }
    }
  }

  // which side the platform is on at a stop, in the cars' own x (+1 / -1): a floor beside the middle car, else the
  // station's side of the track
  doorSide(R) {
    const m = R.g.children[(R.g.children.length / 2) | 0], W = R.look.w, ry = m.rotation.y, c = Math.cos(ry), sn = Math.sin(ry);
    const hint = m.position.y + 1.1;
    const has = (sd) => { const lx = sd * (W / 2 + 1.1); return this.rw.floorAt(m.position.x + lx * c, m.position.z - lx * sn, hint) != null; };
    const a = has(1), b = has(-1);
    if (a !== b) return a ? 1 : -1;
    if (a) { // (a floor on both sides, as at a tram stop in the street: the side you wait on)
      const C = this.rw.view.camera.position, dx = C.x - m.position.x, dz = C.z - m.position.z;
      if (Math.hypot(dx, dz) < 60) return dx * c - dz * sn >= 0 ? 1 : -1;
    }
    const o = R.atStop, P = this.toScene(o.t, o.st.x, o.st.z, new THREE.Vector3());
    return (P.x - m.position.x) * c - (P.z - m.position.z) * sn >= 0 ? 1 : -1;
  }

  // the timetable of one train: run to the next stop at line speed, brake to the mark, doors, dwell, on again
  run(R, dt) {
    const L = R.legs[R.legs.length - 1], Ls = L.T.P[L.T.P.length - 1].s, head = R.s;
    R.prevV = R.v;
    // the next stop ahead on this piece (its middle at the platform's middle)
    let stop = null;
    for (const o of R.dir > 0 ? R.stops : [...R.stops].reverse()) {
      const target = o.s + (R.dir * R.total) / 2;
      if ((target - head) * R.dir > -1 && !sameStation(o.st, R.lastStop?.st)) { stop = o; break; } // (not the one just left)
    }
    R.next = stop;
    const end = R.dir > 0 ? Ls - 1 : 1;
    // near the end of the piece: look for the piece it runs on to
    const toEnd = (end - head) * R.dir;
    if (toEnd < 450 && (R.nextT -= dt) <= 0) { R.nextT = R.ahead ? 2 : 0.5; const nx = this.findNext(R); if (nx || !R.ahead?.t.mesh) R.ahead = nx; this.easeOut(R); } // (a piece found stays found)

    // (a mark past the end of the track with nothing to run on to, a long train at a terminus: it stops at the end. It ran
    // on past it, and its front cars stood in a heap over the street)
    const mark = stop ? stop.s + (R.dir * R.total) / 2 : end, past = !!stop && !R.ahead && (mark - end) * R.dir > 0, target = past ? end : mark;
    let togo = (target - head) * R.dir;
    // a stop whose mark is past the end of this piece (a long train at a platform near the end): carried on
    R.carry = stop && R.ahead && (target - end) * R.dir > 0 ? { st: stop.st, t: stop.t, at: (target - end) * R.dir } : null;
    if (!stop && R.ahead) {
      // running on: a stop on the next piece is braked for from here (so the platform's first metres don't surprise it)
      const A = R.ahead;
      A.stops ||= this.stopsOnPiece(A.t, A.T);
      togo = 1e4;
      const look = (P, base) => {
        for (const o of P.dir > 0 ? P.stops : [...P.stops].reverse()) {
          const d = (o.s + (P.dir * R.total) / 2 - P.s) * P.dir;
          if (d > -1 && !sameStation(o.st, R.lastStop?.st)) { togo = base + Math.max(0, d); R.next = { st: o.st, ahead: true }; return true; }
        }
        return false;
      };
      const reachA = A.dir > 0 ? A.T.P[A.T.P.length - 1].s - A.s : A.s;
      if (!look(A, toEnd + 1)) {
        if (A.then) { A.then.stops ||= this.stopsOnPiece(A.then.t, A.then.T); look(A.then, toEnd + 2 + reachA); }
        else if (reachA < 600) togo = Math.min(togo, toEnd + 1 + reachA); // (nothing found past it yet: ready to stop at its end)
      }
    }
    R.togo = stop || R.next?.ahead ? togo : null;
    // a train ahead on the same rails, going the same way: stop 40 m short of its last car (a signal at danger),
    // looked for over as far as it takes to stop from this speed, and a little more
    if (R.blockT <= 0 && this.occ) { R.blockT = 0.5; const range = Math.min(600, (R.v * R.v) / 1.6 + 120); const c = this.clearAhead(R, this.occ, range); R.block = c < range ? c - 40 : Infinity; }
    if (R.block !== undefined && R.block !== Infinity) R.block -= R.v * dt; // (closing on it between looks)
    const blocked = R.block < togo;
    if (blocked) togo = Math.max(0, R.block);
    if (R.dwell > 0) {
      R.dwell -= dt;
      // doors: open a moment after stopping, close a few seconds before leaving
      R.doors = R.atStop ? THREE.MathUtils.clamp(Math.min(R.dwellT - R.dwell - 1.5, R.dwell - 4) / 2, 0, 1) : 0;
      if (R.dwell <= 0) {
        R.doors = 0;
        if (R.turn) { this.reverse(R); R.turn = false; }
        R.atStop = null;
      }
      return;
    }
    // brake to stop at the mark (≈ 0.85 m/s²), else up to line speed (≈ 0.75 m/s²), easing into both
    const vstop = Math.sqrt(Math.max(0, 2 * 0.8 * Math.max(0, togo - 2.5))) + Math.min(1.2, Math.max(0, togo) * 0.4); // (eased in to the mark at a walk)
    const want = Math.min(R.vmax, vstop);
    const acc = THREE.MathUtils.clamp((want - R.v) * 1.5, -1.25, 0.75); // (a service brake's hardest, ≈ 4.5 km/h/s)
    R.acc = (R.acc || 0) + (acc - (R.acc || 0)) * Math.min(1, dt * 3);
    R.v = Math.max(togo > 0.4 ? 0.35 : 0, R.v + R.acc * dt);
    if (want < R.v && R.v < 5) R.v = Math.max(want, R.v - 1.25 * dt, togo > 0.4 ? 0.2 : 0); // (the last metres on the curve itself: no lag, no jolt)
    if (R.haz < Infinity) { const v = Math.sqrt(5.2 * Math.max(0, R.haz - 1)); if (R.v > v) { R.v = Math.max(v, R.prevV - 4.5 * dt); R.acc = 0; } } // (a car on a level crossing ahead: levelCrossing.js)
    R.s += R.dir * Math.min(R.v * dt, Math.max(0, togo));
    // past the end of this piece onto the next
    if (R.ahead && (end - R.s) * R.dir < 1) {
      if (!R.ahead.t.mesh || !R.ahead.t.rail?.tracks.includes(R.ahead.T)) R.ahead = this.findNext(R); // (its tile was let go, or built afresh, since it was found)
      if (R.ahead) { this.onto(R, R.ahead); return; }
    }
    if (togo <= 0.45) {
      R.v = 0; R.acc = 0;
      if (blocked) { R.dwell = R.dwellT = 1; } // (held at the signal: look again in a moment)
      else if (stop && (!past || this.lineEnds(R))) { R.dwell = R.dwellT = DWELL[0] + Math.random() * (DWELL[1] - DWELL[0]); R.lastStop = stop; R.atStop = stop; R.needSide = true; }
      else if (this.lineEnds(R)) { R.dwell = R.dwellT = 40; R.turn = true; R.lastStop = null; }
      else { R.dwell = R.dwellT = 2; } // the next tile isn't here yet: wait at the signal
    }
  }
}
