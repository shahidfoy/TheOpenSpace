import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { lineOfTrack, linesReady } from './railLines.js';

// TRAINS on the railway (railways.js): electric multiple units built from boxes in the look of the line they run on.
//  · the line comes from the stations along the track (railLines.js, OpenStreetMap's routes): its real colour and its
//    real formation (Yamanote 11 cars of 20 m, Ginza 6 of 16 m, the Tōkaidō Shinkansen 16 of 25 m …)
//  · a stainless car with the line's colour in a band (JR commuter, most subways), a car painted all over in it
//    where that's the line's look (the Ginza line's yellow-orange, the Marunouchi's red), the Shinkansen white with
//    a long nose; a tram one short car; a monorail astride its beam
//  · they run at line speed, stop at each station on the way for half a minute and turn back at the end of the track
//    (or run on along a joining one). Only the ones near you exist.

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
function piece(parts, sx, sy, sz, x, y, z, c) {
  const g = new THREE.BoxGeometry(sx, sy, sz); g.translate(x, y + sy / 2, z);
  parts.push(paint(g, col(c)));
}
// look: { len, w, h, body, stripe, kind ('emu'|'shinkansen'|'tram'|'monorail'), cab: -1|0|1 (front at -z / none / +z), panto }
function carGeo(look) {
  const key = JSON.stringify(look);
  if (geoCache.has(key)) return geoCache.get(key);
  const { len: L, w: W, h: H, body, stripe, kind, cab, panto } = look;
  const parts = [], glass = '#1a2027', dark = '#2a2c30', roof = kind === 'shinkansen' ? '#e9ecef' : '#8c9096';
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
    else { piece(parts, W - 0.2, 1.0, 0.12, 0, 1.95, cab * (L / 2 + 0.02), glass); for (const s of [-1, 1]) piece(parts, 0.3, 0.14, 0.1, s * (W / 2 - 0.35), 1.45, cab * (L / 2 + 0.04), '#fff6d8'); }
  }
  const g = mergeGeometries(parts);
  g.computeBoundingSphere();
  geoCache.set(key, g);
  return g;
}
const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.35 });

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
    kind: 'emu', panto: !(info?.body && len < 17), v: subway ? 19 : 25, // (the Ginza and Marunouchi take power from a third rail)
  };
}

export class Trains {
  constructor(rw) {
    this.rw = rw;
    this.list = [];
    this.group = new THREE.Group();
    this.spawnT = 0;
    this.added = false;
  }

  // every track of the tiles near (x, z) in scene space: [{t, T}]
  tracksNear(cam) {
    const out = [];
    for (const t of this.rw.layer.tiles.values()) {
      if (!t.mesh || !t.rail || !t.box) continue;
      const cx = (t.box[0] + t.box[1]) / 2, cz = (t.box[2] + t.box[3]) / 2;
      if (Math.hypot(cx - cam.x, cz - cam.z) > NEAR + (t.box[1] - t.box[0])) continue;
      for (const T of t.rail.tracks) if (!T.svc && T.P[T.P.length - 1].s > 120) out.push({ t, T });
    }
    return out;
  }

  // tile-local point at distance s along T → scene space (into out)
  at(t, T, s, out) {
    const P = T.P, n = P.length;
    s = Math.max(0, Math.min(P[n - 1].s, s));
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P[m].s <= s) lo = m; else hi = m; }
    const a = P[lo], b = P[hi], f = (s - a.s) / (b.s - a.s || 1);
    const lx = a.x + (b.x - a.x) * f, lz = a.z + (b.z - a.z) * f, y = T.y[lo] + (T.y[hi] - T.y[lo]) * f;
    const m = t.mesh, th = m.rotation.y, c = Math.cos(th), sn = Math.sin(th);
    return out.set(m.position.x + lx * c + lz * sn, y, m.position.z - lx * sn + lz * c);
  }

  spawn(cam) {
    const all = this.tracksNear(cam);
    if (!all.length) return;
    const { t, T } = all[(Math.random() * all.length) | 0];
    const Ls = T.P[T.P.length - 1].s;
    if (!T.info && linesReady()) T.info = lineOfTrack(t, T.P, T.sub) || false;
    const look = lookOf(T, T.info || null, t.data.region);
    const total = look.cars * look.len;
    if (Ls < total + 20) return;
    const dir = Math.random() < 0.5 ? 1 : -1;
    // somewhere along it near you (its closest point, give or take 500 m)
    let bi = 0, bd = Infinity;
    const C = this._c ||= new THREE.Vector3();
    for (let i = 0; i < T.P.length; i += 4) { this.at(t, T, T.P[i].s, C); const d = Math.hypot(C.x - cam.x, C.z - cam.z); if (d < bd) { bd = d; bi = i; } }
    if (bd > NEAR) return;
    const s = Math.max(total, Math.min(Ls - 1, T.P[bi].s + (Math.random() - 0.5) * 1000));
    // not into another train on this track
    if (this.list.some((o) => o.T === T && Math.abs(o.s - s) < total + 150)) return;
    const g = new THREE.Group();
    for (let i = 0; i < look.cars; i++) {
      const cab = look.cars === 1 ? 0 : i === 0 ? 1 : i === look.cars - 1 ? -1 : 0; // (the cab end at local +z: the head's front)
      const m = new THREE.Mesh(carGeo({ len: look.len, w: look.w, h: look.h, body: look.body, stripe: look.stripe, top: look.top, kind: look.kind, cab: look.cars === 1 ? 0 : cab, panto: look.panto && (look.kind === 'tram' || i % 3 === 1) }), mat);
      m.castShadow = true; m.receiveShadow = true; m.rotation.order = 'YXZ';
      g.add(m);
    }
    this.group.add(g);
    // the stations along this track, by distance along it
    const stops = (t.rail.stations || []).filter((st) => st.T === T).map((st) => st.s).sort((a, b) => a - b);
    this.list.push({ t, T, rail: t.rail, s, dir, v: look.v * 0.6, vmax: look.v, look, total, g, stops, dwell: 0, lastStop: null });
  }

  update(dt, info, cam) {
    if (!this.added) { this.rw.layer.group.add(this.group); this.added = true; }
    dt = Math.min(dt, 0.1);
    const q = this.rw.view.app?.quality || 'ultra', max = info.agl < 900 ? MAX[q] ?? 6 : 0;
    this.spawnT -= dt;
    if (this.spawnT <= 0 && this.list.length < max) { this.spawnT = 0.25; this.spawn(cam); }
    const A = this._a ||= new THREE.Vector3(), B = this._b ||= new THREE.Vector3();
    for (let k = this.list.length - 1; k >= 0; k--) {
      const R = this.list[k];
      const gone = !R.t.mesh || R.t.rail !== R.rail || this.list.length > max;
      if (!gone) this.at(R.t, R.T, R.s, A);
      if (gone || Math.hypot(A.x - cam.x, A.z - cam.z) > FAR) { this.group.remove(R.g); this.list.splice(k, 1); continue; }
      const Ls = R.T.P[R.T.P.length - 1].s, head = R.s;
      // the next stop ahead, and the track's end
      let stop = null;
      for (const s of R.dir > 0 ? R.stops : [...R.stops].reverse()) if ((s - head) * R.dir > 1 && s !== R.lastStop) { stop = s; break; }
      const end = R.dir > 0 ? Ls - 2 : R.total + 2;
      const target = stop != null ? stop + (R.dir * R.total) / 2 : end; // (the train's middle at the platform's middle)
      const togo = (target - head) * R.dir;
      if (R.dwell > 0) {
        R.dwell -= dt;
        if (R.dwell <= 0 && R.turn) { R.dir = -R.dir; R.s += R.dir * R.total; R.turn = false; }
      } else {
        // brake to stop at the mark (≈ 0.9 m/s²), else up to line speed (≈ 0.8 m/s²)
        const vstop = Math.sqrt(Math.max(0, 2 * 0.9 * togo));
        R.v = Math.min(R.vmax, vstop, R.v + 0.8 * dt);
        R.v = Math.max(R.v, togo > 0.5 ? 0.6 : 0);
        R.s += R.dir * R.v * dt;
        if (togo <= 0.5) {
          R.v = 0;
          if (stop != null && Math.abs(target - head) < 3) { R.dwell = 25 + Math.random() * 15; R.lastStop = stop; }
          else { R.dwell = 40; R.turn = true; R.lastStop = null; } // the end: the driver walks to the other cab
        }
      }
      // each car between its two bogies, head first
      for (let i = 0; i < R.g.children.length; i++) {
        const m = R.g.children[i];
        const c = R.s - R.dir * (i * R.look.len + R.look.len / 2);
        this.at(R.t, R.T, c - R.look.len * 0.35, A); this.at(R.t, R.T, c + R.look.len * 0.35, B);
        m.position.set((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
        // facing the way it runs (each car's +z), pitched with the grade
        const fx = (B.x - A.x) * R.dir, fy = (B.y - A.y) * R.dir, fz = (B.z - A.z) * R.dir;
        m.rotation.set(-Math.atan2(fy, Math.hypot(fx, fz)), Math.atan2(fx, fz), 0);
      }
    }
  }
}
