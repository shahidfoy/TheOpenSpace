import * as THREE from 'three';
import { Parkour } from '../chars/parkour.js';

// The parkour controller on the real planet: the floor is the terrain (a height function) and the walls are
// OpenStreetMap building outlines, any shape and orientation, instead of axis-aligned boxes. Each collider is
// { kind: 'solid', poly: [x0, z0, x1, z1, ...] (scene metres), min, max } where min / max is the outline's
// bounding box and its base / roof heights, so the parent's climbing, wall-running and mantling (which read
// box.max.y and an AABB) carry over unchanged.

const _n = { x: 0, z: 0, d: 0, cx: 0, cz: 0 };

export function insidePoly(poly, x, z) {
  let c = false;
  for (let i = 0, n = poly.length, j = n - 2; i < n; j = i, i += 2) {
    const xi = poly[i], zi = poly[i + 1], xj = poly[j], zj = poly[j + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
// nearest point on the outline to (x, z) → _n { cx, cz, d }
export function nearestEdge(poly, x, z) {
  let best = Infinity;
  for (let i = 0, n = poly.length, j = n - 2; i < n; j = i, i += 2) {
    const ax = poly[j], az = poly[j + 1], bx = poly[i], bz = poly[i + 1];
    const ex = bx - ax, ez = bz - az, L = ex * ex + ez * ez;
    let t = L > 0 ? ((x - ax) * ex + (z - az) * ez) / L : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const px = ax + ex * t, pz = az + ez * t, d = (x - px) ** 2 + (z - pz) ** 2;
    if (d < best) { best = d; _n.cx = px; _n.cz = pz; }
  }
  _n.d = Math.sqrt(best);
  return _n;
}

export class StreetParkour extends Parkour {
  // ground(x, z) → terrain height (m) at a scene point
  constructor(ch, ground) {
    super(ch);
    this.ground = ground;
  }

  integrate(dt, boxes) {
    const v = this.vel, p = this.pos, R = this.R;
    if (this.grounded) this.stamina = Math.min(1, this.stamina + dt * 0.45);
    const steps = Math.max(1, Math.ceil((v.length() * dt) / 0.2));
    const h = dt / steps;
    const wasGrounded = this.grounded;
    let ground = false, wall = null;
    for (let s = 0; s < steps; s++) {
      const prevY = p.y;
      p.addScaledVector(v, h);
      for (const b of boxes) {
        if (p.y + this.H <= b.min.y || p.y >= b.max.y + 0.001) continue;
        if (p.x < b.min.x - R || p.x > b.max.x + R || p.z < b.min.z - R || p.z > b.max.z + R) continue;
        const inside = insidePoly(b.poly, p.x, p.z);
        const e = nearestEdge(b.poly, p.x, p.z);
        if (!inside && e.d >= R) continue;
        if (prevY >= b.max.y - 0.06 && v.y <= 0.01 && (inside || e.d < R * 0.6)) { p.y = b.max.y; v.y = 0; ground = true; continue; } // on the roof
        if (prevY + this.H <= b.min.y + 0.06 && v.y > 0) { p.y = b.min.y - this.H; v.y = 0; continue; }                         // head bump
        if (b.max.y - p.y < 0.45 && (wasGrounded || ground) && this.state !== 'climb') { p.y = b.max.y; v.y = Math.max(0, v.y); ground = true; continue; } // step up
        let nx, nz;
        if (e.d < 1e-5) continue;
        if (inside) { nx = (e.cx - p.x) / e.d; nz = (e.cz - p.z) / e.d; } else { nx = (p.x - e.cx) / e.d; nz = (p.z - e.cz) / e.d; }
        p.x = e.cx + nx * R; p.z = e.cz + nz * R;
        const vn = v.x * nx + v.z * nz;
        if (vn < 0) { v.x -= vn * nx; v.z -= vn * nz; }
        if (!wall) wall = { n: new THREE.Vector3(nx, 0, nz), box: b };
      }
      // the planet itself
      const g = this.ground(p.x, p.z);
      if (p.y <= g + 0.001) {
        if (v.y <= 0.01 || prevY <= g) { p.y = g; if (v.y < 0) v.y = 0; ground = true; }
      }
    }
    if (!ground && v.y <= 0) {
      // still on a roof?
      for (const b of boxes) {
        if (Math.abs(p.y - b.max.y) > 0.05) continue;
        if (insidePoly(b.poly, p.x, p.z) || nearestEdge(b.poly, p.x, p.z).d < R * 0.6) { ground = true; p.y = b.max.y; v.y = 0; break; }
      }
      // walking downhill: stay on the slope instead of bouncing off it
      if (!ground && wasGrounded && this.state !== 'climb') {
        const g = this.ground(p.x, p.z);
        if (p.y - g < 0.35) { p.y = g; v.y = 0; ground = true; }
      }
    }
    // keep touching the wall being climbed / run along
    if (!wall && (this.state === 'climb' || this.state === 'wallrun') && this.wall) {
      const b = this.wall.box, n = this.wall.n, e = nearestEdge(b.poly, p.x, p.z);
      const vert = p.y + this.H * 0.3 < b.max.y && p.y + this.H > b.min.y;
      if (e.d < R + 0.12 && vert) { wall = this.wall; p.x = e.cx + n.x * R; p.z = e.cz + n.z * R; }
    }
    if (ground && !wasGrounded) this.onLand(v);
    this.grounded = ground;
    if (ground) { this.airJumps = 1; this.coyote = 0.12; this.lastWall = null; this.kickWall = null; if (this.state === 'air') this.state = 'ground'; }
    else { this.coyote = Math.max(0, this.coyote - dt); if (this.state === 'ground') this.state = 'air'; }
    this.wall = wall;
    this.lastVy = v.y;
  }

  // mantle only onto a roof whose outline is really under the landing point
  tryMantle(b, n) {
    const end = this.pos.clone().addScaledVector(n, -(this.R + 0.45));
    const saved = this.boxes;
    this.boxes = saved.filter((o) => o === b || insidePoly(o.poly, end.x, end.z));
    const ok = super.tryMantle(b, n);
    this.boxes = saved;
    return ok;
  }
}
