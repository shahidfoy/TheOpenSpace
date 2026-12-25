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
  // ground(x, z, hint) → the street or terrain height (m) at a scene point (hint: the feet's height now);
  // roof(box, x, z) → the drawn roof height over (x, z) on that building, or null
  constructor(ch, ground, roof = () => null) {
    super(ch);
    this.ground = ground;
    this.roof = roof;
  }

  integrate(dt, boxes) {
    const v = this.vel, p = this.pos, R = this.R;
    if (this.grounded) this.stamina = Math.min(1, this.stamina + dt * 0.45);
    const steps = Math.max(1, Math.ceil((v.length() * dt) / 0.2));
    const h = dt / steps;
    const wasGrounded = this.grounded;
    let ground = false, wall = null, bank = null;
    for (let s = 0; s < steps; s++) {
      const prevY = p.y, px = p.x, pz = p.z;
      p.addScaledVector(v, h);
      for (const b of boxes) {
        if (p.y + this.H <= b.min.y) continue;
        if (p.x < b.min.x - R || p.x > b.max.x + R || p.z < b.min.z - R || p.z > b.max.z + R) continue;
        const inside = insidePoly(b.poly, p.x, p.z);
        const e = nearestEdge(b.poly, p.x, p.z);
        if (!inside && e.d >= R) continue;
        // a building opened over a road (b.open): under the opening, here or at the wall you'd touch, walk on
        if (b.open) { const o = b.open(inside ? p.x : e.cx, inside ? p.z : e.cz, p.y); if (o != null && p.y + this.H <= o) continue; }
        // the top here: the drawn roof over this point (a pitched roof's slope, inside a parapet), else the wall tops
        const roof = inside ? this.roof(b, p.x, p.z) : null;
        const top = roof ?? b.max.y;
        if (p.y >= top + 0.001) continue;
        if (!b.thin && prevY >= top - 0.06 && v.y <= 0.01 && (inside || e.d < R * 0.6)) { p.y = top; v.y = 0; ground = true; continue; } // on the roof
        if (prevY + this.H <= b.min.y + 0.06 && v.y > 0) { p.y = b.min.y - this.H; v.y = 0; continue; }                         // head bump
        if (!b.thin && top - p.y < 0.45 && (wasGrounded || ground) && this.state !== 'climb') { p.y = top; v.y = Math.max(0, v.y); ground = true; continue; } // step up
        // already up on this roof and walking into something taller (its parapet at the edge): stop there, don't get
        // pushed out through the building's walls
        if (!b.thin && insidePoly(b.poly, px, pz)) { // (thin: bikes and the like have no top to stand on, you slide off beside them)
          const pr = this.roof(b, px, pz);
          if (pr != null && prevY >= pr - 0.06) { p.x = px; p.z = pz; v.x = 0; v.z = 0; continue; }
        }
        let nx, nz;
        if (e.d < 1e-5) continue;
        if (inside) { nx = (e.cx - p.x) / e.d; nz = (e.cz - p.z) / e.d; } else { nx = (p.x - e.cx) / e.d; nz = (p.z - e.cz) / e.d; }
        const tx = e.cx + nx * R, tz = e.cz + nz * R;
        if (b.car && this.walled(boxes, p.x, p.z, tx, tz)) continue; // (a car can't shove you through a wall)
        p.x = tx; p.z = tz;
        const vn = v.x * nx + v.z * nz;
        if (vn < 0) { v.x -= vn * nx; v.z -= vn * nz; }
        if (!wall) wall = { n: new THREE.Vector3(nx, 0, nz), box: b };
      }
      // the planet itself
      let g = this.ground(p.x, p.z, prevY);
      // out of the water onto a bank or quay well above you: it's a wall (haul yourself out: Parkour.update)
      if (this.inWater && g > prevY + 0.55 && this.state !== 'mantle') {
        const ex = p.x - px, ez = p.z - pz, el = Math.hypot(ex, ez) || 1;
        bank = { nx: -ex / el, nz: -ez / el, top: g, x: p.x, z: p.z };
        p.x = px; p.z = pz;
        const vn = v.x * ex / el + v.z * ez / el;
        if (vn > 0) { v.x -= vn * ex / el; v.z -= vn * ez / el; }
        g = this.ground(p.x, p.z, prevY);
      }
      if (p.y <= g + 0.001) {
        if (v.y <= 0.01 || prevY <= g) { p.y = g; if (v.y < 0) v.y = 0; ground = true; }
      }
    }
    if (!ground && v.y <= 0) {
      // still on a roof? (walking down a pitched one: stay on the slope)
      for (const b of boxes) {
        const inside = !b.thin && insidePoly(b.poly, p.x, p.z);
        if (b.thin || (!inside && nearestEdge(b.poly, p.x, p.z).d >= R * 0.6)) continue;
        if (b.open) { const o = b.open(p.x, p.z, p.y); if (o != null && p.y + this.H <= o) continue; } // (opened there: no roof to stand on)
        const top = (inside ? this.roof(b, p.x, p.z) : null) ?? b.max.y, dy = p.y - top;
        if (dy >= -0.05 && dy <= (wasGrounded && this.state !== 'climb' ? 0.35 : 0.05)) { ground = true; p.y = top; v.y = 0; break; }
      }
      // walking downhill: stay on the slope instead of bouncing off it
      if (!ground && wasGrounded && this.state !== 'climb') {
        const g = this.ground(p.x, p.z, p.y);
        if (p.y - g < 0.35) { p.y = g; v.y = 0; ground = true; }
      }
    }
    // keep touching the wall being climbed / run along
    if (!wall && (this.state === 'climb' || this.state === 'wallrun') && this.wall) {
      const b = this.wall.box, n = this.wall.n, e = nearestEdge(b.poly, p.x, p.z);
      const vert = p.y + this.H * 0.3 < b.max.y && p.y + this.H > b.min.y;
      if (e.d < R + 0.12 && vert) { wall = this.wall; p.x = e.cx + n.x * R; p.z = e.cz + n.z * R; }
    }
    this.bank = bank;
    if (ground && !wasGrounded) this.onLand(v);
    this.grounded = ground;
    if (ground) { this.airJumps = 1; this.coyote = 0.12; this.lastWall = null; this.kickWall = null; if (this.state === 'air') this.state = 'ground'; }
    else { this.coyote = Math.max(0, this.coyote - dt); if (this.state === 'ground') this.state = 'air'; }
    this.wall = wall;
    this.lastVy = v.y;
  }

  // is there a wall anywhere on the way from (x, z) to (tx, tz), at the height you stand?
  walled(boxes, x, z, tx, tz) {
    const y = this.pos.y, n = Math.max(1, Math.ceil(Math.hypot(tx - x, tz - z) / 0.12));
    for (const b of boxes) {
      if (b.car || y + this.H <= b.min.y || y >= b.max.y - 0.45) continue;
      if (Math.max(x, tx) < b.min.x || Math.min(x, tx) > b.max.x || Math.max(z, tz) < b.min.z || Math.min(z, tz) > b.max.z) continue;
      for (let i = 1; i <= n; i++) {
        const X = x + ((tx - x) * i) / n, Z = z + ((tz - z) * i) / n;
        if (!insidePoly(b.poly, X, Z)) continue;
        const o = b.open?.(X, Z, y);
        if (o == null || y + this.H > o) return true;
      }
    }
    return false;
  }

  // mantle only onto a roof whose outline is really under the landing point, and finish on the drawn roof there
  tryMantle(b, n) {
    if (b.fence || b.thin) return false; // (a railing has nothing to stand on: you'd be set down on the far side of it)
    const end = this.pos.clone().addScaledVector(n, -(this.R + 0.45));
    const saved = this.boxes;
    this.boxes = saved.filter((o) => o === b || insidePoly(o.poly, end.x, end.z));
    const ok = super.tryMantle(b, n);
    this.boxes = saved;
    if (ok && this.mantle) {
      const r = this.roof(b, this.mantle.to.x, this.mantle.to.z);
      if (r != null && r > this.mantle.to.y - 1.5 && r < this.mantle.to.y + 1.5) this.mantle.to.y = r;
    }
    return ok;
  }
}
