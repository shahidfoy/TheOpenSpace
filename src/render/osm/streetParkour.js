import * as THREE from 'three';
import { Parkour } from '../chars/parkour.js';
import { insidePoly, nearestEdge, findLedge } from './ledge.js';
export { insidePoly, nearestEdge };

// The parkour controller on the real planet: the floor is the terrain (a height function) and the walls are
// OpenStreetMap building outlines, any shape and orientation, instead of axis-aligned boxes. Each collider is
// { kind: 'solid', poly: [x0, z0, x1, z1, ...] (scene metres), min, max } where min / max is the outline's
// bounding box and its base / roof heights, so the parent's climbing, wall-running and mantling (which read
// box.max.y and an AABB) carry over unchanged.

const _end = new THREE.Vector3();
const DOWN = 1; // m: over a parapet onto a roof no farther below the one you are on

export class StreetParkour extends Parkour {
  // ground(x, z, hint) → the street or terrain height (m) at a scene point (hint: the feet's height now);
  // roof(box, x, z) → the drawn roof height over (x, z) on that building, or null
  constructor(ch, ground, roof = () => null) {
    super(ch);
    this.ground = ground;
    this.roof = roof;
  }

  edgeOf(b, x, z) { return nearestEdge(b.poly, x, z); }
  inBox(b, x, z) { const o = b.open?.(x, z, this.pos.y); return !(o != null && this.pos.y + this.H <= o) && (insidePoly(b.poly, x, z) || nearestEdge(b.poly, x, z).d < this.R); }
  floorNear(x, z) { return Math.abs(this.ground(x, z, this.pos.y + 0.3) - this.pos.y) < 1; }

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
        // (a gap between two of its faces: go on at the height you were)
        const top = roof ?? (inside && wasGrounded && prevY > b.max.y + 0.2 && prevY < b.max.y + 5 && insidePoly(b.poly, px, pz) ? prevY : b.max.y);
        // up on a flat roof, the parapet round it is a wall from this side too: you stood in the middle of it, a foot out over
        // the street
        if (inside && !b.thin && e.d < R && e.d > 1e-5 && b.max.y - top > 0.45 && p.y < b.max.y - 0.1 && prevY >= top - 0.06) {
          const nx = (p.x - e.cx) / e.d, nz = (p.z - e.cz) / e.d, vn = v.x * nx + v.z * nz;
          p.x = e.cx + nx * R; p.z = e.cz + nz * R;
          if (vn < 0) { v.x -= vn * nx; v.z -= vn * nz; }
          if (!wall) wall = { n: new THREE.Vector3(nx, 0, nz), box: b, inner: true };
        }
        if (p.y >= top + 0.001) continue;
        if (!b.thin && prevY >= top - 0.06 && v.y <= 0.01 && (inside || e.d < R * 0.6)) { p.y = top; v.y = 0; ground = true; continue; } // on the roof
        if (prevY + this.H <= b.min.y + 0.06 && v.y > 0) { p.y = b.min.y - this.H; v.y = 0; continue; }                         // head bump
        if (!b.thin && top - p.y < 0.45 && (wasGrounded || ground) && this.state !== 'climb') { p.y = top; v.y = Math.max(0, v.y); ground = true; continue; } // step up
        // already up on this roof and walking into something taller (its parapet at the edge): stop there, don't get
        // pushed out through the building's walls
        if (!b.thin && insidePoly(b.poly, px, pz)) { // (thin: bikes and the like have no top to stand on, you slide off beside them)
          const pr = this.roof(b, px, pz);
          if ((pr == null ? wasGrounded && prevY > b.max.y + 0.2 : prevY >= pr - 0.06)) {
            const mx = p.x - px, mz = p.z - pz, l = Math.hypot(mx, mz);
            if (!wall && l > 1e-5 && top - prevY < this.H * 1.3) wall = { n: new THREE.Vector3(-mx / l, 0, -mz / l), box: b, inner: true, lip: top }; // (a step up in it: over that as over any ledge)
            p.x = px; p.z = pz; v.x = 0; v.z = 0; continue;
          }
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

  // over the edge of a building onto whatever roof is really there (ledge.js)
  tryMantle(b, n, lip = b.max.y) {
    if (b.fence || b.thin) return false; // (a railing has nothing to stand on: you'd be set down on the far side of it)
    const L = findLedge({ boxes: this.boxes, roof: this.roof, at: this.pos, n, lip, R: this.R, H: this.H });
    if (!L || L.y < this.pos.y - DOWN) return false;
    this.mantleTo(_end.set(L.x, L.y, L.z), n, L.lip);
    return true;
  }
}
