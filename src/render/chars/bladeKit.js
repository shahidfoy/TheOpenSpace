import * as THREE from 'three';

// The Daywalker kit shared by the VRM characters (chars/katana.js) and the mech (mech/mechPilot.js): Blade's kit from
// Marvel Rivals.
//   primary              Ancestral Sword: a five-hit slash chain / Hunter's Pistol: single bolts, twelve to a cell
//   swap                 switch between the sword and the pistol
//   Daywalker Dash       two charges (three on foot, and quicker back). A short invulnerable dash, upward too if jump is held. With the sword it ends
//                        in a cleaving strike that slows; with the pistol in a fan of shots that wounds (the target takes
//                        more damage for a while)
//   Scarlet Shroud       hold: block with the sword. Every blow it takes shortens the dash cooldown
//   Bloodline Awakening  a stance, sword only. Landing hits fills a meter that speeds the cuts up, until the chain
//                        turns into a whirlwind; every hit steals life. Drawing the pistol drops the stance (half
//                        the meter is kept)
//   Thousand-Fold Slash  the ultimate, charged by dealing damage: lay a path on the ground, confirm, and dash down
//                        it; the path is then cut to ribbons while you fight on
// This class is the kit's state (weapon, ammo, charges, meter); the two controllers own the motion and effects.

export const KIT = {
  mag: 12, fireT: 0.19, reloadT: 1.1, pellets: 1, spread: 0.02,        // the pistol: one bolt a shot
  dashN: 2, dashCd: 7, blockRefund: 1, woundT: 5, woundMul: 1.3, slowT: 3,
  meterHit: 0.085, meterHold: 2.5, meterDecay: 0.14, rageSpeed: 0.75, rageDmg: 1.15, lifesteal: 0.3, whirlAt: 0.45,
  ultFull: 420, ultT: 2.6, ultTick: 0.15, aimT: 1.1,
  breathT: 7, breathIdle: 22, breathBack: 12, breathMin: 0.3,         // the sniper's: s a full breath lasts through the scope, and beside it; s to get it back; what it takes to start
};
export const RAGE_COLOR = 0xff2a3a;
// ON FOOT a dash is how you get about as much as how you fight: three of them, each back in under two seconds, and sooner
// for every cut that lands. (The mech keeps the two slow ones above.)
export const FOOT = { dashN: 3, dashCd: 1.8, hitRefund: 0.4 };

export class BladeKit {
  // cls: the class it belongs to (chars/classes.js); none: the mech's, sword and pistol
  constructor(cls = null) { this.cls = cls; this.K = { ...KIT, ...(cls ? FOOT : null), ...cls?.kit }; this.scope = !!cls?.gun.scope; this.sights = !!cls?.twin; /* (the pistol held up to the eye: gunView.js) */ this.breathes = !!cls?.breath; this.reset(); }
  reset() {
    this.weapon = 'sword';
    this.ammo = this.K.mag; this.reload = 0; this.fireCd = 0; this.idleT = 0;
    this.dashes = this.K.dashN; this.dashCd = 0;
    this.stance = false; this.meter = this.breathes ? 1 : 0; this.meterT = 9; this.rageLock = 0;
    this.ult = 1;                          // 0..1; starts ready so it can be tried, then it has to be earned
    this.marks = 0;                        // foes marked for the sniper's ultimate
    this.aiming = false;                   // laying the ultimate's path
    this.scoped = false;                   // the eye is at the scope: no topping up meanwhile
    this.steady = 0;                       // 0..1: how still the scope is held (the rifle)
    this.aimT = 0;                         // seconds the gun stays raised after a shot
    this.boost = null;                     // what you drank (data/vending.js Boosts), on the street
    this.used = {};                        // what has been done, for the tutorial: { name: count }
  }
  mark(name) { this.used[name] = (this.used[name] || 0) + 1; }
  // (the sword's frenzy: the sniper's held breath is a stance too, but quickens nothing)
  get raging() { return this.stance && !this.breathes; }
  get speed() { return this.raging ? 1 + KIT.rageSpeed * this.meter : 1; }
  get dmg() { return (this.raging ? KIT.rageDmg : 1) * (1 + (this.boost?.of('power') || 0)); }
  get gun() { return this.weapon === 'gun'; }
  get whirl() { return this.raging && this.meter >= KIT.whirlAt; }

  update(dt) {
    this.fireCd = Math.max(0, this.fireCd - dt);
    this.rageLock = Math.max(0, this.rageLock - dt);
    this.aimT = Math.max(0, this.aimT - dt);
    // dash charges come back one at a time
    const N = this.K.dashN;
    if (this.dashes < N) { this.dashCd -= dt * (1 + (this.boost?.of('haste') || 0)); if (this.dashCd <= 0) { this.dashes++; this.dashCd = this.dashes < N ? this.K.dashCd : 0; } }
    // the awakening meter holds for a moment after the last hit, then drains
    this.meterT += dt;
    if (this.breathes) this.meter = Math.max(0, Math.min(1, this.meter + dt * (this.stance ? -1 / (this.scoped ? KIT.breathT : KIT.breathIdle) : 1 / KIT.breathBack)));
    else if (this.meterT > KIT.meterHold) this.meter = Math.max(0, this.meter - KIT.meterDecay * dt);
    // reloading: on an empty magazine at once, on a partly used one after a quiet moment
    this.idleT += dt;
    if (this.reload > 0) { this.reload -= dt; if (this.reload <= 0) { this.reload = 0; this.ammo = this.K.mag; } }
    else if (this.ammo <= 0 || (!this.scoped && this.ammo < this.K.mag && this.idleT > 2.2)) this.reload = this.K.reloadT;
  }

  // drawing the pistol drops the awakening stance, keeping half the meter (the sniper's: putting the rifle away)
  swap(to = null) {
    const w = to || (this.weapon === 'sword' ? 'gun' : 'sword');
    if (w !== this.weapon) { this.weapon = w; this.mark('swap'); if (this.stance && (w === 'gun') !== this.breathes) this.leaveStance(); }
    return this.weapon;
  }
  // (a rifle being topped up fires what it has; the pistol finishes first)
  canFire() { return this.fireCd <= 0 && (this.reload <= 0 || this.scope) && this.ammo > 0; }
  // one round; free: the dash's fan of shots costs nothing
  fire(free = false) {
    if (!free) { this.ammo--; this.fireCd = this.K.fireT; this.reload = 0; this.mark('shot'); }
    this.idleT = 0; this.aimT = this.K.aimT; this.steady = 0;
  }
  canDash() { return this.dashes > 0; }
  useDash() { if (this.dashes === this.K.dashN) this.dashCd = this.K.dashCd; this.dashes--; this.mark(this.gun ? 'dashGun' : 'dashSword'); this.mark('dash'); }
  blocked() { if (this.dashes < this.K.dashN) this.dashCd -= KIT.blockRefund; this.mark('blocked'); }
  canRage() { return this.rageLock <= 0 && (!this.breathes || this.stance || this.meter >= KIT.breathMin); }
  // toggles the stance; returns whether it is now on
  toggleStance() {
    this.rageLock = 0.4;
    if (this.stance) this.leaveStance(); else { this.stance = true; this.weapon = this.breathes ? 'gun' : 'sword'; this.meterT = 0; this.mark('awaken'); }
    return this.stance;
  }
  leaveStance() { this.stance = false; if (!this.breathes) this.meter *= 0.5; }
  // a sword hit landed
  swordHit() { this.mark('swordHit'); if (this.K.hitRefund && this.dashes < this.K.dashN) this.dashCd -= this.K.hitRefund; if (this.raging) { this.meter = Math.min(1, this.meter + KIT.meterHit); this.meterT = 0; if (this.whirl) this.mark('whirl'); } }
  // damage dealt charges the ultimate
  dealt(dmg) { this.ult = Math.min(1, this.ult + (dmg * (1 + (this.boost?.of('charge') || 0))) / KIT.ultFull); }
  canUlt() { return this.ult >= 1; }
  useUlt() { this.ult = 0; this.aiming = false; this.mark('ult'); }
}

// The ultimate's path marker: a strip on the ground from its origin along +Z, unit sized (scale x = width, z =
// length). setLane() lays it from a point along a yaw.
export function makeLane() {
  const g = new THREE.Group();
  const mat = (o) => new THREE.MeshBasicMaterial({ color: new THREE.Color(RAGE_COLOR).multiplyScalar(2.2), transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  g.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5), mat(0.16)));
  for (const x of [-0.5, 0.5]) g.add(new THREE.Mesh(new THREE.PlaneGeometry(0.03, 1).rotateX(-Math.PI / 2).translate(x, 0.01, 0.5), mat(0.9)));
  g.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 0.012).rotateX(-Math.PI / 2).translate(0, 0.01, 1), mat(0.9)));
  for (let i = 1; i < 6; i++) g.add(new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.006).rotateX(-Math.PI / 2).translate(0, 0.01, i / 6), mat(0.5)));
  g.traverse((o) => { o.frustumCulled = false; o.renderOrder = 2; });
  g.visible = false;
  return g;
}
export function setLane(g, from, yaw, len, width) {
  g.position.copy(from); g.position.y += 0.07;
  g.rotation.set(0, yaw, 0);
  g.scale.set(width, 1, len);
  g.visible = true;
}
export function distToLane(p, a, b) {
  const abx = b.x - a.x, abz = b.z - a.z, l2 = abx * abx + abz * abz;
  const t = l2 > 1e-6 ? Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.z - a.z) * abz) / l2)) : 0;
  return Math.hypot(p.x - (a.x + abx * t), p.z - (a.z + abz * t));
}

// Gun mode keeps the body on the crosshair, so the legs have to follow the ground instead: the hips turn toward the
// way you are moving (up to about 80 degrees, the spine twisting back onto the aim) and the run plays forward; past
// that the hips turn the other way and the same run plays backward, a backpedal. s: { leg, back } kept by the
// caller; (vx, vz): ground velocity; yaw: the facing; on: gun mode on the ground. Returns s, with s.leg the hips'
// turn (radians, added to the facing) and s.back whether the stride runs in reverse.
const LEG_MAX = 1.4, WAIST = 0.6; // (the legs against the aim; and how much of it the waist takes up, the rest of it the arms)
export const waistFor = (leg) => Math.max(-WAIST, Math.min(WAIST, leg));
export function strafeLegs(s, vx, vz, yaw, on, dt) {
  let want = 0;
  if (on && Math.hypot(vx, vz) > 0.6) {
    const m = Math.atan2(vx, vz) - yaw, a = Math.atan2(Math.sin(m), Math.cos(m));
    s.back = Math.abs(a) > (s.back ? 1.45 : 1.85);              // sticky, so a diagonal does not flicker
    want = Math.max(-LEG_MAX, Math.min(LEG_MAX, s.back ? a - Math.sign(a) * Math.PI : a));
  } else s.back = false;
  s.leg += (want - s.leg) * Math.min(1, dt * 12);
  if (Math.abs(s.leg) < 1e-3 && want === 0) s.leg = 0;
  // how fast you can go that way: full speed ahead, a little less sideways, less again backward
  s.speed = s.back ? 0.7 : 1 - 0.15 * Math.abs(s.leg) / LEG_MAX;
  return s;
}

// A target counts as wounded for a while after the sword dash: it takes more damage from everything.
export function wound(t, now) { t.woundUntil = now + KIT.woundT; }
export function woundMul(t, now) { return t.woundUntil && t.woundUntil > now ? KIT.woundMul : 1; }
// The sword dash's cleaving strike slows what it hits (anything that moves reads t.slowUntil against the same clock).
export function slow(t, now) { t.slowUntil = now + KIT.slowT; t.slowT = KIT.slowT; }

const _d = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3();
// How far along a line (from `o`, along the unit `d`) a target is met, or null: the target's circle seen from above, then
// the height at that distance.
export function hitsBody(o, d, t, tall = 1.9) {
  const ox = o.x - t.pos.x, oz = o.z - t.pos.z, R = t.radius * 1.05;
  const A = d.x * d.x + d.z * d.z, B = ox * d.x + oz * d.z, C = ox * ox + oz * oz - R * R;
  let tt = 0;
  if (C > 0) {
    if (A < 1e-8) return null;
    const disc = B * B - A * C;
    if (disc < 0) return null;
    tt = (-B - Math.sqrt(disc)) / A;
    if (tt < 0) return null;
  }
  const y = o.y + d.y * tt, h = t.height || tall * (t.scale || 1);
  return y < t.pos.y - 0.2 || y > t.pos.y + h + 0.2 ? null : tt;
}
// One pull of the trigger: pellets in a cone (the pistol fires one, the dash's fan several) from `origin` along `dir` (unit). Each pellet stops at the first target it
// meets; targets are upright capsules { pos (feet), radius, height?, alive }. Returns
// { hits: Map(target -> pellets), ends: [Vector3] } with every pellet's end point for the tracers.
// world: an optional (origin, dir, max) -> { t, n } ray against the level (chars/bullets.js): a pellet stops at the
// first wall or floor, and nothing behind it is hit. shots: per pellet { to, kind: 'target' | 'world' | 'air', n }.
export function shotgun(origin, dir, targets, { range = 22, spread = KIT.spread, pellets = KIT.pellets, tall = 1.9, world = null } = {}) {
  const hits = new Map(), ends = [], shots = [];
  _r.set(dir.z, 0, -dir.x); if (_r.lengthSq() < 1e-6) _r.set(1, 0, 0); _r.normalize();
  _u.crossVectors(dir, _r).normalize();
  for (let i = 0; i < pellets; i++) {
    // an even disc: the first pellet flies true, the rest ring it
    const a = Math.random() * Math.PI * 2, s = i === 0 ? 0 : Math.sqrt(Math.random()) * spread;
    _d.copy(dir).addScaledVector(_r, Math.cos(a) * s).addScaledVector(_u, Math.sin(a) * s).normalize();
    let best = null, bt = range, wn = null;
    const w = world ? world(origin, _d, range) : null;
    if (w) { bt = w.t; wn = w.n.clone(); }
    for (const t of targets) {
      if (!t.alive) continue;
      const tt = hitsBody(origin, _d, t, tall);
      if (tt == null || tt >= bt) continue;
      best = t; bt = tt;
    }
    const to = new THREE.Vector3().copy(origin).addScaledVector(_d, bt);
    ends.push(to);
    shots.push({ to, kind: best ? 'target' : wn ? 'world' : 'air', n: best ? null : wn });
    if (best) hits.set(best, (hits.get(best) || 0) + 1);
  }
  return { hits, ends, shots };
}
