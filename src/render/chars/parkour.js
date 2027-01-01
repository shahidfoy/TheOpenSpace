import * as THREE from 'three';
import { audio } from '../../audio/audio.js';
import { swimPose } from './swimPose.js';
import { ledgePose } from './ledgePose.js';
import { takeWall, runWall, keepWall, poseWall, sailOn } from './wallRun.js';

// Third-person parkour controller for the VRM characters: run / sprint, jump + one air jump, wall-run along the
// glowing "run" panels, climb anything (the glowing "climb" panels freely, any other tall wall on stamina), leap up
// a wall while climbing, kick off walls, grab ledges and pull up onto them. The level is made of axis-
// aligned boxes ({ min, max, kind: 'solid' | 'run' | 'climb' }); the character is a vertical cylinder (feet at pos).
// An area may also have true slopes (ctx.slope(x, z, y) → the height of the one underfoot, or null): the boxes marked
// `slope` are its blocks, passed over while you are on it. ctx.within(p, v, height, from) keeps you inside what no box can be
// the shape of (a dome). `smooth`: nothing to climb by. `rail`: [x0, z0, x1, z1], a railing's real line in its box.

// Awakened, any tall wall is run on as well, up or along (chars/wallRun.js).
// RUN and SPRINT are the calm pace, of Eden and the arcade; where there is room and a fight it is SWIFT (P.pace).

export const SWIFT = { run: 7, sprint: 10.6 };
const G = 24, RUN = 6.2, SPRINT = 9.6, AWAKE = 1.12, JUMP_V = 8.2, AIR_JUMP_V = 7.4;
const WALK_MAX = 3.1; // m/s: slower than this on the ground, the walk plays instead of the run
const WALLRUN_T = 1.6, WALLRUN_V = 9, CLIMB_V = 2.6, CLIMB_SIDE = 1.6, MANTLE_T = 0.5;
const UP = new THREE.Vector3(0, 1, 0);
const _w = new THREE.Vector3(), _f = new THREE.Vector3(), _r = new THREE.Vector3(), _t = new THREE.Vector3(), _c = new THREE.Vector3();
const lerp = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp;
const _from = new THREE.Vector3(), _wa = {}; // (scratch: the water ahead of a swimmer)
const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
// linear sample of a keyed curve
function sampleCurve(T, V, t) {
  if (t <= T[0]) return V[0];
  for (let i = 1; i < T.length; i++) if (t <= T[i]) { const k = (t - T[i - 1]) / (T[i] - T[i - 1] || 1); return V[i - 1] + (V[i] - V[i - 1]) * k; }
  return V[V.length - 1];
}

export class Parkour {
  constructor(ch) {
    this.ch = ch;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0; this.roll = 0;
    this.R = 0.3; this.H = Math.max(1.2, ch.height * 0.95);
    this.state = 'air';
    this.grounded = false; this.coyote = 0; this.airJumps = 1;
    this.jumpHeld = false;
    this.wall = null;               // { n, box } current contact
    this.wallT = 0; this.wallCool = 0; this.lastWall = null; this.landT = 0;
    this.mantle = null;
    this.stamina = 1;               // free climbing on plain walls spends it; the ground refills it
    this.leapT = 0; this.wallPush = 0; this.kickWall = null;
    this.climbOff = 0; this.wrOff = 0;
    this.run = RUN; this.sprint = SPRINT; // m/s
    this.awake = false;             // awakened (the sword says so): faster, and walls are floors
    this.flow = false; this.flowT = 0; // out of a dash with the stick held: you sprint on, without the key
    this.wr = null; this.wallK = 0; this.flip = null;
  }
  pace(p) { this.run = p?.run || RUN; this.sprint = p?.sprint || SPRINT; }
  get fast() { return (this.awake ? AWAKE : 1) * (1 + (this.boost?.of('run') || 0)); } // (boost: what you drank, data/vending.js)
  // could you stand at (x, z), at the height you are at, and is the way there free? (a step through somebody: chars/temporal.js)
  roomAt(x, z) {
    const p = this.pos, n = Math.max(1, Math.ceil(Math.hypot(x - p.x, z - p.z) / 0.25)), y = p.y; if (!this.boxes) return false;
    for (const b of this.boxes) {
      if (y + this.H <= b.min.y || y >= b.max.y - 0.45 || b.slope) continue;
      for (let i = 1; i <= n; i++) { const X = p.x + ((x - p.x) * i) / n, Z = p.z + ((z - p.z) * i) / n; if (X > b.min.x - this.R && X < b.max.x + this.R && Z > b.min.z - this.R && Z < b.max.z + this.R && this.inBox(b, X, Z)) return false; }
    }
    return this.floorNear(x, z);
  }
  inBox(b, x, z) { return this.edgeOf(b, x, z).d < this.R; }
  floorNear(x, z) { const y = this.pos.y, s = this.slope?.(x, z, y); return (s != null && Math.abs(s - y) < 1) || this.boxes.some((b) => Math.abs(b.max.y - y) < 0.7 && x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z); }
  // the nearest point of a box to (x, z)
  edgeOf(b, x, z) { const cx = clamp(x, b.min.x, b.max.x), cz = clamp(z, b.min.z, b.max.z); return { cx, cz, d: Math.hypot(x - cx, z - cz) }; }

  spawn(p, yaw) {
    this.pos.copy(p); this.vel.set(0, 0, 0); this.yaw = yaw; this.state = 'air'; this.mantle = null; this.ch.overlay = null; this.wr = null; this.flip = null; this.flow = false;
  }

  // I: sampled input; ctx: { boxes, camYaw, killY, spawn: { pos, yaw } }
  update(dt, I, ctx) {
    this.boxes = ctx.boxes; this.slope = ctx.slope; this.within = ctx.within;
    const jumpEdge = I.jump && !this.jumpHeld;
    this.jumpHeld = I.jump;
    _f.set(-Math.sin(ctx.camYaw), 0, -Math.cos(ctx.camYaw));
    _r.set(Math.cos(ctx.camYaw), 0, -Math.sin(ctx.camYaw));
    const wish = _w.set(0, 0, 0).addScaledVector(_f, I.move.y).addScaledVector(_r, I.move.x);
    if (wish.lengthSq() > 1) wish.normalize();
    this.wallCool = Math.max(0, this.wallCool - dt);
    this.landT = Math.max(0, this.landT - dt);
    const v = this.vel, st = this.state;

    if (st === 'mantle') return this.updateMantle(dt);

    // a sword move owns the body: it sets the velocity, the clip and the facing
    if (this.action) {
      this.action.drive(dt, this, wish);
      this.integrate(dt, ctx.boxes);
      if ((this.state === 'climb' || this.state === 'wallrun') && !this.wall) this.leaveWall('air'); // (it took you off the wall you were on)
      if (this.pos.y < ctx.killY) { this.action = null; this.spawn(ctx.spawn.pos, ctx.spawn.yaw); }
      this.animate(dt, true);
      return;
    }

    // WATER (ctx.water.at(x, z) → { y, base, bed, depth, slopeX, slopeZ } or null): where it's deep enough, float
    // with the chest at the surface and swim; where it's shallow, wade (slower the deeper it gets)
    const W = ctx.water, w = W && st !== 'climb' ? W.at(this.pos.x, this.pos.z) : null;
    this.wet = w ? Math.max(0, w.y - this.pos.y) : 0; // how deep the feet are
    this.inWater = !!w && this.pos.y < w.y + 0.2;
    if (w) {
      const floatY = w.y - this.H * 0.72;
      if (w.bed < floatY - (st === 'swim' ? -0.05 : 0.1) && (st === 'swim' || (this.pos.y < floatY + 0.15 && v.y <= 0.5))) return this.swim(dt, I, ctx, wish, jumpEdge, w, floatY);
    }
    if (st === 'swim') { this.state = 'air'; this.crawling = false; } // too shallow now: stand up

    if (st === 'climb') {
      const n = this.wall.n, b = this.wall.box;
      const free = b.kind !== 'climb';                               // a plain wall: on stamina
      _t.crossVectors(UP, n);                                       // along the wall, to the climber's left
      v.copy(_t).multiplyScalar(-I.move.x * CLIMB_SIDE).addScaledVector(UP, I.move.y * CLIMB_V);
      if (this.leapT > 0) { this.leapT -= dt; v.y = 2.5 + 7 * (this.leapT / 0.3); }        // climb leap: a burst up the wall
      this.yaw = Math.atan2(-n.x, -n.z);
      if (free) this.stamina -= dt * (0.08 + 0.05 * Math.abs(I.move.y) + 0.03 * Math.abs(I.move.x));
      if (jumpEdge && I.move.y > 0.3 && this.leapT <= 0 && (!free || this.stamina > 0.1)) {
        this.leapT = 0.3; if (free) this.stamina -= 0.12;
        this.ch.play('climb_up', { fade: 0.06, speed: 2.6 });
      } else if (jumpEdge) { v.copy(n).multiplyScalar(5.5); v.y = JUMP_V * 0.85; this.leaveWall('air'); this.ch.play('jump', { time: 0.25, fade: 0.1, restart: true }); }
      else if (free && this.stamina <= 0) { this.stamina = 0; v.copy(n).multiplyScalar(1.5); this.leaveWall('air'); }
      else if (I.move.y > 0.1 && this.pos.y + this.H * 0.55 > b.max.y && this.tryMantle(b, n)) return;
      else if (I.move.y < -0.1 && this.grounded) this.leaveWall('ground');
      // (nowhere to stand up there: hang on below the edge. You climbed out over it into the air, fell and began again)
      else if (this.pos.y + this.H * 0.45 > b.max.y) { v.y = Math.min(v.y, 0); this.leapT = 0; }
    } else if (st === 'wallrun' && this.wr) {
      if (runWall(this, dt, wish, jumpEdge)) return;
    } else if (st === 'wallrun') {
      const n = this.wall.n;
      _t.crossVectors(UP, n);
      const s = Math.sign(v.dot(_t)) || 1;
      this.runDir = s;
      const sp = (this.wrSpeed = Math.min(11.5, (this.wrSpeed || WALLRUN_V) + dt * 1.2));
      v.x = _t.x * s * sp - n.x * 1.5; v.z = _t.z * s * sp - n.z * 1.5;
      // light gravity at first, heavier toward the end: you rise along the wall and arc over, Titanfall-style
      v.y -= G * (0.16 + 0.6 * clamp(this.wallT / WALLRUN_T, 0, 1)) * dt;
      // stay on the glowing strip: no running up past its top edge
      if (this.pos.y + this.H * 0.55 > this.wall.box.max.y) v.y = Math.min(v.y, 0);
      this.wallT += dt;
      this.yaw = Math.atan2(_t.x * s, _t.z * s);
      if (jumpEdge) {
        // kick off away from the wall carrying your speed, with the air jump back: chain wall to wall
        const on = Math.max(sp, 8);
        v.x = n.x * 6.5 + _t.x * s * on; v.z = n.z * 6.5 + _t.z * s * on; v.y = 7.8;
        this.airJumps = 1;
        this.leaveWall('air');
        this.ch.play('jump', { time: 0.25, fade: 0.1, restart: true });
      } else if (this.wallT > WALLRUN_T || v.y < -6) this.leaveWall('air');
    } else {
      // ground / air locomotion
      // legs: gun mode's strafing (see bladeKit.strafeLegs): slower sideways and backward, and no sprinting back
      const LG = this.legs, slow = this.grounded && LG ? LG.speed : 1;
      // wading: the water holds you back, more the deeper it is (knee deep, then waist deep: a slog)
      const wade = this.grounded && this.wet > 0.15 ? clamp(1 - (this.wet - 0.15) / (this.H * 0.75), 0.3, 1) : 1;
      // (a sprint out of a dash goes on until you let the stick go)
      if (this.flow) { this.flowT = wish.lengthSq() > 0.5 ? 0 : this.flowT + dt; if (this.flowT > 0.14 || LG?.leg) this.flow = false; }
      const top = this.grounded ? ((I.boost || this.flow) && !(LG && LG.back) ? this.sprint : this.run) * this.fast * slow * wade : Math.max(this.run, Math.hypot(v.x, v.z));
      const k = 1 - Math.exp(-(this.grounded ? (this.landT > 0 ? 4 : 14) : 3) * dt);
      v.x = lerp(v.x, wish.x * top, k); v.z = lerp(v.z, wish.z * top, k);
      v.y -= G * dt;
      const hs = Math.hypot(v.x, v.z);
      // faceYaw: something else decides the facing for a moment (aiming the shotgun)
      if (this.faceYaw != null) this.yaw += angDiff(this.yaw, this.faceYaw) * (1 - Math.exp(-20 * dt));
      else if (hs > 0.4 && wish.lengthSq() > 0.01) this.yaw += angDiff(this.yaw, Math.atan2(v.x, v.z)) * (1 - Math.exp(-(this.grounded ? 12 : 5) * dt));
      // wall kick: in the air, pushing into any wall, jump kicks you off it (two close walls make a chimney)
      const K = this.wall;
      const kick = jumpEdge && !K?.inner && !this.grounded && this.coyote <= 0 && K && K.box !== this.kickWall && -wish.dot(K.n) > 0.2;
      if (kick) {
        _t.crossVectors(UP, K.n);
        const along = v.dot(_t);
        v.x = K.n.x * 7 + _t.x * along * 0.6; v.z = K.n.z * 7 + _t.z * along * 0.6; v.y = 8.4;
        this.kickWall = K.box; this.lastWall = K.box;
        this.yaw = Math.atan2(v.x, v.z);
        this.ch.play('jump', { time: 0.28, fade: 0.06, speed: 1.3, restart: true });
      } else if (jumpEdge && (this.grounded || this.coyote > 0)) {
        v.y = JUMP_V; this.grounded = false; this.coyote = 0;
        this.ch.play('jump', { time: 0.22, fade: 0.08, speed: 1.15, restart: true });
      } else if (jumpEdge && this.airJumps > 0) {
        v.y = AIR_JUMP_V; this.airJumps--; audio.play('dash', { vol: 0.45, rate: 1.2 });
        if (wish.lengthSq() > 0.05) { v.x = wish.x * Math.max(this.run, hs); v.z = wish.z * Math.max(this.run, hs); this.yaw = Math.atan2(wish.x, wish.z); }
        this.ch.play('jump', { time: 0.3, fade: 0.06, speed: 1.3, restart: true });
      }
      // walls: run along a run panel when moving fast beside it, climb a climb panel when pushing into it.
      // The wall you just left stays off-limits until you touch the ground (no endless re-runs up one wall).
      const took = !kick && takeWall(this, wish), w = !took && this.wall && this.wall.box !== this.lastWall ? this.wall : null;
      if (w) {
        const into = -wish.dot(w.n);
        _t.crossVectors(UP, w.n);
        const along = Math.abs(v.dot(_t));
        const tall = w.box.max.y - this.pos.y > this.H * 1.25;
        this.wallPush = this.grounded && into > 0.7 && w.box.kind === 'solid' ? this.wallPush + dt : 0;
        const freeClimb = w.box.kind === 'solid' && !w.box.smooth && !w.inner && tall && this.stamina > 0.08 && into > 0.55 && (!this.grounded || this.wallPush > 0.3);
        if ((w.box.kind === 'climb' && into > 0.55) || freeClimb) {
          this.state = 'climb'; v.set(0, 0, 0); this.leapT = 0; this.wallPush = 0;
          this.ch.play('climb_up', { fade: 0.15 });
        } else if (w.box.kind === 'run' && !this.grounded && along > 3 && into > -0.2) {
          this.state = 'wallrun'; this.wallT = 0; this.wr = null;
          this.wrSpeed = clamp(along, WALLRUN_V, 11);
          v.y = Math.max(v.y, 3.4);
        }
      }
      // ledge grab: reach the top of any wall while pushing into it (jumping, falling, or a low wall on foot)
      // and pull yourself up onto it
      const L = this.wall;
      if (L && this.state !== 'climb' && this.state !== 'wallrun') {
        const into = -wish.dot(L.n), reach = (L.lip ?? L.box.max.y) - this.pos.y; // (lip: a step in the roof you are on)
        const air = !this.grounded && v.y < 4.5 && reach > this.H * 0.35 && reach < this.H * 1.3;
        const runUp = this.grounded && this.runMemo > 4.5 && wish.lengthSq() > 0.5 && reach > 0.45 && reach < this.climbRise() * 0.98;
        const low = this.grounded && reach > 0.45 && reach < this.H * 0.95;
        if ((into > 0.3 && (air || (low && !L.box.rail))) || (into > 0.7 && runUp && !L.box.rail)) // (a railing holds you: jump to go over)
          { if (this.tryMantle(L.box, L.n, L.lip)) return; }
      }
    }

    // remember how fast you were running a moment ago (a wall you run into stops you dead, but you still ran at it)
    this.runMemo = Math.max(this.grounded ? Math.hypot(v.x, v.z) : 0, (this.runMemo || 0) - dt * 10);
    this.integrate(dt, ctx.boxes);
    if (this.state === 'wallrun' && this.wr) keepWall(this, dt);
    // wading into a quay or a high bank: push on into it (or jump) to haul yourself out
    if (this.bank && wish.lengthSq() > 0.2) {
      const B = this.bank;
      this.bankT = (this.bankT || 0) + dt;
      if ((jumpEdge || this.bankT > 0.4) && B.top - this.pos.y < 4.2) {
        this.bankT = 0;
        this.mantleTo(_c.set(B.x - B.nx * 0.4, B.top, B.z - B.nz * 0.4), _t.set(B.nx, 0, B.nz));
        return;
      }
    } else this.bankT = 0;
    if (this.pos.y < ctx.killY) this.spawn(ctx.spawn.pos, ctx.spawn.yaw);
    // climbing off the side of the panel or wall-running past its end
    if ((this.state === 'climb' || this.state === 'wallrun') && !this.wall) this.leaveWall('air');
    if (this.state === 'climb' && this.wall && this.wall.box.kind === 'run') this.leaveWall('air');
    if (this.state === 'wallrun' && !this.wr && this.wall && this.wall.box.kind !== 'run') this.leaveWall('air');
    if (this.state === 'wallrun' && this.grounded) this.leaveWall('ground');
    if (this.state === 'climb') this.grounded = false;
    this.animate(dt);
  }

  leaveWall(next) {
    if (this.wall) this.lastWall = this.wall.box;
    this.wr = null;
    this.wallCool = 0.35;
    this.state = next;
  }

  // swimming: a breaststroke, or a front crawl with Shift (on stamina, which treading water and the breaststroke give
  // back). The swell lifts you and drifts you a little; a bank you can step onto you just swim up to, a quay wall stops
  // you, and pushing into it (or Space) hauls you out if it's within reach
  swim(dt, I, ctx, wish, jumpEdge, w, floatY) {
    const v = this.vel;
    if (this.state !== 'swim') {
      this.splash = clamp(-v.y / 9, 0.25, 1); // (the view reads it once and clears it)
      this.state = 'swim'; v.y *= 0.25; v.x *= 0.5; v.z *= 0.5;
    }
    this.grounded = false; this.airJumps = 0; this.wall = null;
    const moving = wish.lengthSq() > 0.05;
    this.crawling = !!I.boost && moving && (this.crawling ? this.stamina > 0.02 : this.stamina > 0.2);
    this.stamina = clamp(this.stamina + (this.crawling ? -0.07 : moving ? 0.05 : 0.14) * dt, 0, 1);
    const top = this.crawling ? 3.2 : 1.6;
    // the breaststroke surges on each pull and glides between; the crawl is steady
    const ph = (this.swimS?.phase || 0) % 1, surge = this.crawling ? 1 : 0.55 + 0.9 * Math.max(0, Math.sin(((ph - 0.3) / 0.5) * Math.PI)) * (ph > 0.3 && ph < 0.8 ? 1 : 0.35);
    const k = 1 - Math.exp(-(moving ? 2.2 : 1.2) * dt);
    v.x = lerp(v.x, wish.x * top * surge, k); v.z = lerp(v.z, wish.z * top * surge, k);
    v.x -= w.slopeX * 2.5 * dt; v.z -= w.slopeZ * 2.5 * dt; // the swell's push
    v.y += ((floatY - this.pos.y) * 16 - v.y * 5.5) * dt;   // buoyancy: a damped spring to chest depth, riding the swell
    const hs = Math.hypot(v.x, v.z);
    if (hs > 0.2 && moving) this.yaw += angDiff(this.yaw, Math.atan2(v.x, v.z)) * (1 - Math.exp(-4 * dt));
    // what's ahead: water, a bank to swim up to, or a wall to haul out over
    this.quayT = this.quayT || 0;
    if (moving && this.ground) {
      const ex = wish.x / Math.sqrt(wish.lengthSq()), ez = wish.z / Math.sqrt(wish.lengthSq());
      const ax = this.pos.x + ex * (this.R + 0.3), az = this.pos.z + ez * (this.R + 0.3);
      if (!ctx.water.at(ax, az, _wa)) {
        const g = this.ground(ax, az, w.y + 3);
        if (g != null && g > w.y + 0.35) {
          const into = v.x * ex + v.z * ez;
          if (into > 0) { v.x -= into * ex; v.z -= into * ez; }
          this.quayT += dt;
          if ((jumpEdge || this.quayT > 0.45) && g < w.y + 3.4) {
            this.quayT = 0; this.crawling = false;
            _c.set(ax + ex * 0.45, g, az + ez * 0.45);
            this.mantleTo(_c, _t.set(-ex, 0, -ez));
            return;
          }
        } else this.quayT = 0;
      } else this.quayT = 0;
    } else this.quayT = 0;
    if (jumpEdge && this.quayT === 0) { v.y = 4.2; this.state = 'air'; this.crawling = false; this.ch.play('jump', { time: 0.22, fade: 0.08, restart: true }); }
    this.integrate(dt, ctx.boxes);
    if (this.bank && moving && this.state === 'swim') {
      const B = this.bank;
      this.quayT += dt;
      if ((jumpEdge || this.quayT > 0.45) && B.top - w.y < 3.4) { this.quayT = 0; this.crawling = false; this.mantleTo(_c.set(B.x - B.nx * 0.4, B.top, B.z - B.nz * 0.4), _t.set(B.nx, 0, B.nz)); return; }
    }
    if (this.state === 'ground') this.state = 'swim';
    this.grounded = false;
    this.animate(dt);
  }

  // climb up to `end` (feet), facing along -n, over an edge at height lip (the top of a parapet with the roof lower down
  // behind it; without one, the edge is where you end). Three ways, by how high it is:
  //  - up to your chest: one hand on the edge and over, carrying the speed you came with
  //  - higher: the climb clip hauls you up
  //  - and where the roof lies below the edge, a drop down behind it onto your feet
  mantleTo(end, n, lip = end.y) {
    const top = Math.max(lip, end.y), h = top - this.pos.y, drop = top - end.y > 0.2 ? top - end.y : 0;
    const from = this.pos.clone(), over = end.clone();
    // (over the edge first, then down: the crest is just inside it)
    if (drop) { over.lerp(from, 0.45); over.y = top; }
    const run = Math.min(RUN, this.runMemo || 0), hop = h < this.H * 0.62 && this.state !== 'climb'; // (off a wall you hang on you pull yourself up)
    const m = (this.mantle = { t: 0, dur: MANTLE_T * clamp(h / 1.3, 0.55, 1.25) + 0.1, from, to: over, h, end: end.clone(), drop, fall: 0, hop, yaw: Math.atan2(-n.x, -n.z), keep: hop ? Math.max(1.5, run * 0.85) : 1.2 });
    this.state = 'mantle'; this.grounded = false; this.wr = null; // (off the wall: left behind, friends still saw you stand out from it, flat over the roof)
    this.vel.set(0, 0, 0);
    this.wall = null; this.wallPush = 0; // (you leave it behind: still held to be touching it, you climbed it again from the roof, over and over)
    if (hop) {
      m.dur = clamp(0.24 + h * 0.22 - run * 0.018, 0.22, 0.46);
      this.ch.play('jump', { fade: 0.08, time: 0.3, speed: 0.5, restart: true });
      return;
    }
    this.yaw = m.yaw;
    // The climb clip runs up a wall and hauls itself over the top. Start it at the point where the rise still to go
    // matches this ledge, play to the top, and move the body along the clip's own rise and travel
    const cv = this.ch.actions.wall_start?.getClip().rootCurve;
    if (cv) {
      const T = cv.times, R = cv.rise, F = cv.fwd, N = T.length;
      let ie = 0; for (let i = 0; i < N; i++) if (R[i] > R[ie]) ie = i;
      let i0 = 0; while (i0 < ie && R[i0 + 1] - R[i0] < 0.004) i0++;          // skip the run-up
      let is = i0; for (let i = ie; i >= i0; i--) if (R[ie] - R[i] >= h) { is = i; break; }
      Object.assign(m, { curve: cv, ts: T[is], te: T[ie], r0: R[is], r1: R[ie], f0: F[is], f1: F[ie] });
      m.dur = (m.te - m.ts) / 1.45 + 0.04;
      this.ch.play('wall_start', { fade: 0.1, time: m.ts, restart: true });
      this.ch.scrub(m.ts);
    } else this.ch.play('climb_up', { fade: 0.08, speed: 2.4 });
  }

  tryMantle(b, n) {
    // stand on top of the box, a little in from its edge
    const end = _c.copy(this.pos).addScaledVector(n, -(this.R + 0.45));
    const top = this.boxes.find((o) => o.max.y > b.max.y - 0.35 && o.max.y < b.max.y + 0.7 && end.x >= o.min.x && end.x <= o.max.x && end.z >= o.min.z && end.z <= o.max.z);
    if (!top) return false;
    // nothing in the way where you'd stand
    const clear = !this.boxes.some((o) => o !== top && end.x > o.min.x - this.R * 0.6 && end.x < o.max.x + this.R * 0.6 && end.z > o.min.z - this.R * 0.6 && end.z < o.max.z + this.R * 0.6
      && o.min.y < top.max.y + this.H * 0.9 && o.max.y > top.max.y + 0.05);
    if (!clear) return false;
    end.y = top.max.y;
    this.mantleTo(end, n);
    return true;
  }

  // how high the climb clip can carry you from a run (its full rise on this character)
  climbRise() {
    const cv = this.ch.actions.wall_start?.getClip().rootCurve;
    return cv ? Math.max(...cv.rise) : this.H * 0.95;
  }

  updateMantle(dt) {
    const m = this.mantle, e = (x) => x * x * (3 - 2 * x);
    this.yaw += angDiff(this.yaw, m.yaw) * (1 - Math.exp(-18 * dt));
    if (m.fall > 0) { // down behind the edge
      m.fallT = Math.min(m.fall, m.fallT + dt);
      const k = m.fallT / m.fall;
      this.pos.set(lerp(m.to.x, m.end.x, k), m.to.y - m.drop * k * k, lerp(m.to.z, m.end.z, k));
      m.pose = m.hop ? 0.6 + 0.4 * k : 1;
      if (k >= 1) this.endMantle(m);
    } else if (m.sail) { if (sailOn(this, dt)) this.endMantle(m); } else {
      m.t = Math.min(1, m.t + dt / m.dur);
      let up, fw;
      if (m.hop) { up = 1 - (1 - m.t) ** 2; fw = e(clamp((m.t - 0.15) / 0.85, 0, 1)); m.pose = m.t * (m.drop ? 0.6 : 1); }
      else if (m.curve) {
        const tc = m.ts + (m.te - m.ts) * m.t, cv = m.curve;
        up = clamp((sampleCurve(cv.times, cv.rise, tc) - m.r0) / Math.max(1e-3, m.r1 - m.r0), 0, 1);
        // travel over the lip: the clip's own forward motion where it has some, else a late step
        const fr = m.f1 - m.f0 > 0.05 ? clamp((sampleCurve(cv.times, cv.fwd, tc) - m.f0) / (m.f1 - m.f0), 0, 1) : Math.max(0, (m.t - 0.6) / 0.4);
        fw = e(Math.max(fr, Math.max(0, (up - 0.85) / 0.15) * 0.6));
        this.ch.scrub(tc);
      } else {
        // a short catch at the edge, the haul (rises fast), then the step over the lip
        const hauling = Math.max(0, (m.t - 0.12) / 0.88);
        up = e(Math.min(1, hauling / 0.62)); fw = e(Math.max(0, (hauling - 0.5) / 0.5));
      }
      this.pos.set(lerp(m.from.x, m.to.x, fw), m.from.y + m.h * up, lerp(m.from.z, m.to.z, fw));
      if (m.t >= 1) {
        if (m.drop) { m.fall = Math.max(0.16, Math.sqrt((2 * m.drop) / G)); m.fallT = 0; if (!m.hop) this.ch.play('fall', { fade: 0.12 }); }
        else this.endMantle(m);
      }
    }
    if (m.hop) this.ch.overlay = this.state === 'mantle' ? (this.ledgeHook ||= () => this.mantle && ledgePose(this.ch.vrm.humanoid, { k: this.mantle.pose, tuck: this.mantle.drop ? 1 : 0.75 })) : null;
    this.animate(dt);
  }
  endMantle(m) {
    this.pos.copy(m.end); this.state = 'ground'; this.grounded = true; this.mantle = null; this.airJumps = 1; this.lastWall = null; this.coyote = 0.12;
    this.vel.set(Math.sin(m.yaw) * m.keep, 0, Math.cos(m.yaw) * m.keep); // (on you go, not to a dead stop)
    if (m.drop > 0.5) { audio.play('land', { vol: 0.5, gap: 0.12 }); if (!m.hop && !m.sail) { this.landT = 0.14; this.ch.play('land', { time: 0.22, fade: 0.08, speed: 1.9, restart: true }); } }
  }

  // move with sub-steps and resolve the cylinder against every box
  integrate(dt, boxes) {
    const v = this.vel, p = this.pos;
    if (this.grounded) this.stamina = Math.min(1, this.stamina + dt * 0.45);
    const steps = Math.max(1, Math.ceil((v.length() * dt) / 0.2));
    const h = dt / steps;
    const wasGrounded = this.grounded;
    let ground = false, wall = null;
    for (let s = 0; s < steps; s++) {
      const prevY = p.y; _from.copy(p);
      p.addScaledVector(v, h); this.within?.(p, v, this.H, _from);
      const feet = this.slope && (this.state === 'ground' || this.state === 'air'), on = feet ? this.slope(p.x, p.z, Math.max(p.y, prevY)) : null, riding = on != null && p.y < on + 0.35;
      let top = false; // (a box underfoot, this step)
      for (const b of boxes) {
        if (p.y + this.H <= b.min.y || p.y >= b.max.y + 0.001) continue;
        if (feet && b.slope && ((riding && b.max.y < on + 0.6) || (b.slope === 'over' && b.max.y - Math.max(p.y, prevY) < 0.45))) continue;
        let cx = clamp(p.x, b.min.x, b.max.x), cz = clamp(p.z, b.min.z, b.max.z);
        if (b.rail && b.max.y - p.y > 0.1) { const [ax, az, bx, bz] = b.rail, ex = bx - ax, ez = bz - az, u = clamp(((p.x - ax) * ex + (p.z - az) * ez) / (ex * ex + ez * ez || 1), 0, 1); cx = ax + ex * u; cz = az + ez * u; }
        // (on a slope that meets a floor: the floor is yours once you are over it, not a foot's width before)
        else if (riding && Math.abs(b.max.y - on) < 0.3 && (cx !== p.x || cz !== p.z)) continue;
        let dx = p.x - cx, dz = p.z - cz;
        const d = Math.hypot(dx, dz);
        if (d >= this.R) continue;
        const thin = b.kind !== 'solid' && Math.min(b.max.x - b.min.x, b.max.z - b.min.z) < 0.3;   // panel lips are not floors
        if (!thin && prevY >= b.max.y - 0.06 && v.y <= 0.01) { p.y = b.max.y; v.y = 0; ground = top = true; continue; }        // landed on top
        if (prevY + this.H <= b.min.y + 0.06 && v.y > 0) { p.y = b.min.y - this.H; v.y = 0; continue; }         // head bump
        if (b.max.y - p.y < 0.45 && (wasGrounded || ground) && this.state !== 'climb') { p.y = b.max.y; v.y = Math.max(0, v.y); ground = top = true; continue; }   // step up
        let nx, nz, pen;
        if (d > 1e-5) { nx = dx / d; nz = dz / d; pen = this.R - d; }
        else {
          // centre inside the box footprint: leave by the nearest face
          const o = [[p.x - b.min.x, -1, 0], [b.max.x - p.x, 1, 0], [p.z - b.min.z, 0, -1], [b.max.z - p.z, 0, 1]].sort((a, c) => a[0] - c[0])[0];
          nx = o[1]; nz = o[2]; pen = o[0] + this.R;
        }
        p.x += nx * pen; p.z += nz * pen;
        const vn = v.x * nx + v.z * nz;
        if (vn < 0) { v.x -= vn * nx; v.z -= vn * nz; }
        if (!wall || b.kind !== 'solid') wall = { n: new THREE.Vector3(nx, 0, nz), box: b };
      }
      // (sliding down a wall you climb, on to a slope: you stand on it, not in it)
      if (this.state === 'climb' && this.slope && v.y <= 0.01) { const y = this.slope(p.x, p.z, p.y + 0.3); if (y != null && p.y < y) { p.y = y; v.y = 0; ground = true; } }
      // on a slope the feet keep to it, up and down
      if (feet && v.y <= 0.01) {
        const y = this.slope(p.x, p.z, Math.max(p.y, prevY));
        if (y != null && (p.y <= y || (!top && wasGrounded && p.y - y < 0.35))) { p.y = y > p.y ? (y - p.y < 0.5 ? Math.min(y, p.y + 5 * h) : y) : Math.max(y, p.y - (0.7 + 0.7 * Math.hypot(v.x, v.z)) * h); v.y = 0; ground = true; } // (a small step up or down is taken in stride, not in one frame)
      }
    }
    // still on a top surface (not moving down this frame)?
    if (!ground && v.y <= 0) {
      for (const b of boxes) {
        if (Math.abs(p.y - b.max.y) > 0.05) continue;
        if (b.kind !== 'solid' && Math.min(b.max.x - b.min.x, b.max.z - b.min.z) < 0.3) continue;
        const cx = clamp(p.x, b.min.x, b.max.x), cz = clamp(p.z, b.min.z, b.max.z);
        if (Math.hypot(p.x - cx, p.z - cz) < this.R * 0.6) { ground = true; p.y = b.max.y; v.y = 0; break; }
      }
    }
    // keep touching the wall we climb / run on even when not pushing into it this frame
    if (!wall && (this.state === 'climb' || this.state === 'wallrun') && this.wall) {
      const b = this.wall.box, n = this.wall.n;
      const cx = clamp(p.x, b.min.x, b.max.x), cz = clamp(p.z, b.min.z, b.max.z);
      const d = Math.hypot(p.x - cx, p.z - cz);
      const vert = p.y + this.H * 0.3 < b.max.y && p.y + this.H > b.min.y;
      if (d < this.R + 0.12 && vert) { wall = this.wall; p.x = cx + n.x * this.R; p.z = cz + n.z * this.R; }
    }
    if (ground && !wasGrounded) this.onLand(v);
    this.grounded = ground;
    if (ground) { this.airJumps = 1; this.coyote = 0.12; this.lastWall = null; this.kickWall = null; if (this.state === 'air') this.state = 'ground'; }
    else { this.coyote = Math.max(0, this.coyote - dt); if (this.state === 'ground') this.state = 'air'; }
    this.wall = wall;
    this.lastVy = v.y;
  }

  onLand() {
    const vy = this.fallV ?? 0;
    if (vy < -2.5) audio.play('land', { vol: Math.min(1.3, 0.35 - vy * 0.06), gap: 0.12 });
    if (vy < -11) { this.landT = 0.32; this.ch.play('land', { time: 0.18, fade: 0.06, speed: 1.6, restart: true }); }
  }

  animate(dt, locked = false) {
    const c = this.ch, st = this.state, v = this.vel;
    if (st !== 'swim' && this.swimHook && c.onPose === this.swimHook) c.onPose = null;
    const idle = this.idleClip || 'idle', run = this.runClip || 'run';
    this.fallV = this.grounded ? 0 : v.y;
    const hs = Math.hypot(v.x, v.z);
    if (locked) {
      // the sword move drives the clip
    } else if (st === 'climb') {
      const mv = v.y;
      c.play(mv < -0.1 ? 'climb_down' : 'climb_up', { fade: 0.15, speed: Math.abs(mv) > 0.1 || Math.abs(hs) > 0.1 ? 1 : 0 });
    } else if (st === 'wallrun') {
      c.play(c.actions.k_run ? 'k_run' : 'sprint', { fade: 0.12, speed: this.wr ? clamp((this.wrSpeed || 0) / WALLRUN_V, this.wrSpeed > 1 ? 0.7 : 0.05, 1.6) : clamp((this.wrSpeed || WALLRUN_V) / WALLRUN_V, 0.95, 1.35) });
    } else if (st === 'mantle') {
      // the climb clip at speed sells the pull-up
    } else if (st === 'swim') {
      // the strokes are drawn over the idle clip (chars/swimPose.js): treading still, breaststroke, crawl with Shift
      c.play('idle', { fade: 0.3 });
      const S = (this.swimS ||= { phase: 0, move: 0, crawl: 0 });
      S.move += (clamp((hs - 0.25) / 1.0, 0, 1) - S.move) * Math.min(1, dt * 3);
      S.crawl += ((this.crawling ? 1 : 0) - S.crawl) * Math.min(1, dt * 3);
      S.phase += dt * lerp(0.75, lerp(0.72, 0.62, S.crawl), S.move);
      this.swimHook ||= () => swimPose(this.ch.vrm.humanoid, this.swimS);
      c.onPose = this.swimHook;
    } else if (this.grounded) {
      if (this.landT > 0 && c.currentName === 'land') { /* let the landing play */ }
      else if (hs < 0.35) c.play(idle, { fade: 0.25 });
      // walking pace (the stick part-pushed): a real walk, its stride matched to the speed, rather than the run
      // slowed down (that slid the feet: the slowest run stride still covers ~3.4 m/s)
      else if (hs < WALK_MAX && run === 'run' && c.actions.walk && !this.legs?.back) c.play('walk', { fade: 0.25, speed: clamp(hs / (c.walkSpeed || 1.8), 0.45, 1.75) });
      // backpedalling: the same stride, run in reverse
      else if (hs < (this.run + 1.2) * this.fast) c.play(run, { fade: 0.2, speed: clamp(hs / RUN, 0.5, 1.35) * (run === 'run' ? 1 : 0.9) * (this.legs?.back ? -1 : 1) });
      else c.play('sprint', { fade: 0.2, speed: clamp(hs / SPRINT, 0.8, 1.2 + Math.max(0, hs - 11.5) * 0.06) }); // (past that the stride lengthens instead: the feet are a blur)
    } else {
      const jumping = c.currentName === 'jump' && !c.done() && v.y > -2;
      if (!jumping) c.play('fall', { fade: 0.3 });
    }
    // wall-run lean: tilt away from the wall
    let wantRoll = 0;
    if (st === 'wallrun' && this.wall && !this.wr) {
      // which side the wall is on (+1 left); lean the head away from it with the feet planted on the wall
      // (positive roll tips the head toward the character's right, local -X)
      const n = this.wall.n, leftX = Math.cos(this.yaw), leftZ = -Math.sin(this.yaw);
      this.wallSide = Math.sign(-(n.x * leftX + n.z * leftZ)) || 1;
      wantRoll = 0.8 * this.wallSide;           // ~45 degrees: running on the wall, not beside it
    }
    this.roll += (wantRoll - this.roll) * Math.min(1, dt * 12);
    const root = c.root;
    // (a kerb or a step the feet are set on at once: the body follows in a moment)
    { const d = this.pos.y - (this.lastY ?? this.pos.y), far = Math.abs(d) > 0.6 || !this.grounded || !this.onFoot; this.settle = far ? 0 : Math.max(-0.45, Math.min(0.45, (this.settle || 0) - (Math.abs(d) > 0.09 ? d : 0))) * Math.exp(-dt * 13); this.lastY = this.pos.y; this.onFoot = this.grounded; }
    root.position.copy(this.pos); root.position.y += this.settle;
    if (this.drawOff) root.position.add(this.drawOff); // (drawn beside where you stand, for a moment: chars/temporal.js cuts)
    // contact: slide the body along the wall normal so the hands (climbing) or the nearer foot (wall-running) meet
    // the wall; measured after each pose and settled over a few frames
    const contact = (st === 'climb' || (st === 'wallrun' && !this.wr)) && this.wall;
    if (!contact) { this.climbOff *= 0.8; this.wrOff *= 0.8; }
    if (this.wall && (st === 'climb' || Math.abs(this.climbOff) > 1e-3)) root.position.addScaledVector(this.wall.n, this.climbOff);
    if (this.wall && ((st === 'wallrun' && !this.wr) || Math.abs(this.wrOff) > 1e-3)) root.position.addScaledVector(this.wall.n, this.wrOff);
    // swimming: the body tips from upright (treading) toward flat (breaststroke, flatter still in the crawl), turning
    // about the chest so the chest stays at the surface
    const S = this.swimS, swimTilt = st === 'swim' && S ? lerp(0.12, lerp(1.12, 1.4, S.crawl), S.move) : 0;
    this.pitch = (this.pitch || 0) + (swimTilt - (this.pitch || 0)) * Math.min(1, dt * 4);
    if (this.pitch > 0.02) {
      const ch = this.H * 0.72;
      root.position.y += ch * (1 - Math.cos(this.pitch)) - 0.06 * Math.sin(this.pitch);
      root.position.x -= Math.sin(this.yaw) * ch * Math.sin(this.pitch) * 0.6;
      root.position.z -= Math.cos(this.yaw) * ch * Math.sin(this.pitch) * 0.6;
    }
    root.rotation.set(this.pitch, this.yaw + (this.legs?.leg || 0), this.roll, 'YXZ');
    poseWall(this, root, dt);
    c.update(dt);
    if (contact) {
      root.updateMatrixWorld(true);
      const H = c.vrm.humanoid, n = this.wall.n;
      const wallX = this.pos.x - n.x * this.R, wallZ = this.pos.z - n.z * this.R;          // a point on the wall face
      const dist = (b) => { const nd = H.getNormalizedBoneNode(b); if (!nd) return null; _c.setFromMatrixPosition(nd.matrixWorld); return (_c.x - wallX) * n.x + (_c.z - wallZ) * n.z; };
      if (st === 'climb') {
        const l = dist('leftHand'), r = dist('rightHand');
        if (l != null && r != null) this.climbOff = clamp(this.climbOff + (0.06 - (l + r) / 2) * 0.5, -0.45, 0.45);
      } else {
        const ds = ['leftFoot', 'rightFoot', 'leftToes', 'rightToes'].map(dist).filter((x) => x != null);
        if (ds.length) this.wrOff = clamp(this.wrOff + (0.03 - Math.min(...ds)) * 0.5, -0.9, 0.3);
      }
    }
  }
}
