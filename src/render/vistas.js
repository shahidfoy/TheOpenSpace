import * as THREE from 'three';
import { VISTAS, SIGHTS } from '../data/vistas.js';

// THE CAMERA'S OWN EYE, while you stand still or arrive somewhere:
//   Arrivals   the first time you come to one of the places in src/data/vistas.js, the camera sinks to the pavement behind
//              you and looks up at it with a wide lens for a moment, then gives the street back
//   Composer   after a few seconds of standing about it turns, slowly, to the best view there is from where you are
// Neither moves you, and any input takes the camera back at once. earthWalk.js does the framing and keeps it out of walls.

const SEEN = 'openspace_vistas';
const IN = 0.45, HOLD = 1.4;       // s
const { clamp } = THREE.MathUtils;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (k) => k * k * (3 - 2 * k);
const still = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const zoneOf = (view) => view.osm?.plateau?.zones?.find((z) => z.Z.id === 'shibuya' && z.state === 'ready' && z.group);

export class Arrivals {
  constructor(view) {
    this.view = view; this.on = null; this.k = 0; this.t = 0; this.ground = 0;
    try { this.seen = new Set(JSON.parse(localStorage.getItem(SEEN) || '[]')); } catch { this.seen = new Set(); }
  }
  mark(id) { this.seen.add(id); try { localStorage.setItem(SEEN, JSON.stringify([...this.seen])); } catch {} }

  // P: the walker; busy: a fight, water, a passage; touched: something was pressed anew this frame. Sets k (0..1, eased) and `on`
  // room(yaw): how much of the camera's distance is free that way, 0..1 (a view from up against a wall is none: it waits)
  update(dt, P, busy, touched, phone, room) {
    if (this.on) {
      this.t += dt;
      const end = this.span + HOLD;
      if ((touched || busy) && this.t < end) { this.t = end + this.span * (1 - this.raw); } // (skipped: back from wherever it had got to)
      this.raw = this.t < this.span ? this.t / this.span : this.t < end ? 1 : 1 - (this.t - end) / this.span;
      this.k = ease(clamp(this.raw, 0, 1));
      if (this.raw <= 0 && this.t >= end) { this.on = null; this.k = 0; }
      return;
    }
    this.ground = P.grounded && !busy ? this.ground + dt : 0;
    if (this.ground < 0.6 || this.seen.size >= VISTAS.length || (this.wait = (this.wait || 0) - dt) > 0) return;
    this.wait = 0.25;
    const z = zoneOf(this.view);
    if (!z || still()) return;
    const x = P.pos.x - z.group.position.x, s = P.pos.z - z.group.position.z;
    for (const V of VISTAS) {
      if (this.seen.has(V.id) || (phone && !V.phone) || Math.hypot(x - V.x, s - V.z) > V.r) continue;
      this.yaw = Math.atan2(-(V.look[0] - x), -(V.look[1] - s));
      if (room(this.yaw) < 0.9) continue;
      this.mark(V.id);
      this.on = V; this.t = 0; this.raw = 0;
      // (a wide turn takes a little longer, or it whips)
      this.span = IN * (1 + 0.8 * clamp((Math.abs(wrap(this.yaw - (this.camYaw || 0))) - 1) / 2, 0, 1));
      return;
    }
  }
}

const WAIT = 4, TURN = 2.6, DEEP = 90; // s before it looks for a view, s to get there, m that count as open
export class Composer {
  constructor(view) { this.view = view; this.reset(); }
  reset() { this.idle = 0; this.i = 0; this.best = null; this.go = null; }

  // walls(x, y, z): is there a building there; room(yaw): how much of the camera's own distance is free that way (0..1);
  // Returns the camera's yaw. One heading a frame is looked at, so the looking costs nothing you could notice
  update(dt, P, camYaw, off, walls, room) {
    if (off) { this.reset(); return camYaw; }
    this.idle += dt;
    if (this.idle < WAIT) return camYaw;
    if (this.i < 8) {
      const yaw = camYaw + this.i * Math.PI / 4, s = this.score(P, yaw, walls, room) - 0.3 * Math.abs(wrap(yaw - camYaw)) / Math.PI;
      // (the way you left it wins unless another is clearly better: you may well be looking at something)
      if (!this.i) this.best = { yaw, s: s + 0.14 }; else if (s > this.best.s) this.best = { yaw, s };
      if (++this.i === 8 && this.best.yaw !== camYaw) this.go = { from: camYaw, by: wrap(this.best.yaw - camYaw), t: 0 };
      return camYaw;
    }
    if (!this.go || this.go.t >= 1) return camYaw;
    const G = this.go;
    G.t = Math.min(1, G.t + dt / (TURN * (0.6 + 0.4 * Math.abs(G.by) / 1.6)));
    return G.from + G.by * ease(G.t);
  }

  score(P, yaw, walls, room) {
    const y = P.pos.y + 1.7, far = (a) => { for (let d = 2, n = 0; d < DEEP; d += 1 + d * 0.06, n++) if (walls(P.pos.x - Math.sin(a) * d, y, P.pos.z - Math.cos(a) * d)) return d; return DEEP; };
    const m = far(yaw), l = far(yaw + 0.32), r = far(yaw - 0.32);
    let s = 0.55 * m / DEEP + 0.2 * (l + r) / (2 * DEEP);
    if (Math.min(m, l, r) < 4) s -= 0.6;                    // a wall in your face
    s -= 1.2 * (1 - room(yaw));                             // or in the camera's back
    // something the city is known for, not hidden behind the nearest wall
    let best = 0;
    this.sights((x, z, k) => {
      const dx = x - P.pos.x, dz = z - P.pos.z, d = Math.hypot(dx, dz), a = Math.abs(wrap(Math.atan2(-dx, -dz) - yaw));
      if (d < 18 || a > 0.45) return;
      best = Math.max(best, k * (1 - a) * (m > Math.min(d, DEEP) * 0.55 ? 1 : 0.25));
    });
    s += 0.4 * best;
    // and your own face, three-quarters on, is worth something too
    const turn = Math.abs(wrap(P.yaw - (yaw + Math.PI)));
    return s + 0.16 * Math.max(0, 1 - Math.abs(turn - 2.45) / 0.8);
  }
  sights(cb) {
    const z = zoneOf(this.view);
    if (z) for (const [x, s, k] of SIGHTS) cb(x + z.group.position.x, s + z.group.position.z, k);
    for (const it of this.view.osm?.landmarks?.items || []) if (it.g?.visible) cb(it.g.position.x, it.g.position.z, it.L.far > 5000 ? 1 : 0.7);
  }
}
