// WHO GOES FIRST. Traffic used to look straight down its own bonnet for a car in the way, and guess at the rest: in
// a bend, or where two lanes run into one, it saw nothing until the two stood in each other. Here every car works out
// the way it is really about to drive (its own steering, played ahead a few car lengths), and every two cars near each
// other are looked at once, together, so that they never both wait and never both go:
//   - one stands or drives in the other's way: the other follows it, or stops behind it;
//   - their ways cross or join further on: one of them is first, and stays first until it is through. The other stops
//     short of the spot, or falls in behind.
// A car that could not get out of a crossing again waits in front of it, so a queue does not shut the street it stands
// across. And whatever the pedals come to, a step that would put one car into another is not taken (blocked()).

const N = 20; // steps looked ahead
export const POSE = 4; // x, z, sin, -cos of the yaw

// two boxes (x, z, forward (ax, az), half length l, half width w): do they touch?
export function touch(x0, z0, ax, az, l0, w0, x1, z1, bx, bz, l1, w1) {
  const dx = x1 - x0, dz = z1 - z0, r = l0 + w0 + l1 + w1;
  if (dx * dx + dz * dz > r * r) return false;
  const c = Math.abs(ax * bx + az * bz), s = Math.abs(ax * bz - az * bx);
  return Math.abs(dx * ax + dz * az) <= l0 + l1 * c + w1 * s && Math.abs(dz * ax - dx * az) <= w0 + l1 * s + w1 * c
    && Math.abs(dx * bx + dz * bz) <= l1 + l0 * c + w0 * s && Math.abs(dz * bx - dx * bz) <= w1 + l0 * s + w0 * c;
}

export class TrafficFlow {
  // life: route(c, s, o) and trace(c, ds, n, out) of the street life; level(a, b, tol)
  constructor(life, level) {
    this.life = life; this.level = level;
    this.first = new Map(); // (two cars whose ways meet: which goes first, until it is through)
    this.t = 0;
  }

  // the way c will take: P[i] = where it is after i steps of c.ds metres, steering as it does (updateCars)
  plan(c) {
    const P = (c.P ||= new Float32Array((N + 1) * POSE)), T = (c.T ||= { x: new Float32Array(N + 14), z: new Float32Array(N + 14), n: 0 });
    const ds = c.ds = Math.max(1.5, Math.min(4, (14 + c.speed * 1.2 + (c.speed * c.speed) / 4.4) / N));
    const Ld = Math.max(5, 3 + c.speed * 1.1), kMax = 1 / Math.max(4.2, c.len * 1.05), ahead = Ld / ds, m = N + Math.ceil(ahead) + 1;
    this.life.trace(c, ds, Math.min(m, N + 13), T);
    let x = c.pos.x, z = c.pos.z, yaw = c.yaw, sx = Math.sin(yaw), sz = -Math.cos(yaw), x0 = x, x1 = x, z0 = z, z1 = z;
    P[0] = x; P[1] = z; P[2] = sx; P[3] = sz; c.n = N;
    for (let i = 1; i <= N; i++) {
      const at = i - 1 + ahead, k = Math.min(at | 0, T.n - 1), k1 = Math.min(k + 1, T.n - 1), f = at - (at | 0);
      const tx = T.x[k] + (T.x[k1] - T.x[k]) * f - x, tz = T.z[k] + (T.z[k1] - T.z[k]) * f - z, td = tx * tx + tz * tz;
      if (i > T.n || td < 0.5) { c.n = i - 1; break; } // (the way ends here)
      // (sin of the angle to the point ahead, over its distance: the bend that leads through it)
      const curv = Math.max(-kMax, Math.min(kMax, (2 * (sx * tz - sz * tx)) / td));
      yaw += ds * curv * 0.5; x += Math.sin(yaw) * ds; z -= Math.cos(yaw) * ds; yaw += ds * curv * 0.5;
      sx = Math.sin(yaw); sz = -Math.cos(yaw);
      const o = i * POSE; P[o] = x; P[o + 1] = z; P[o + 2] = sx; P[o + 3] = sz;
      if (x < x0) x0 = x; else if (x > x1) x1 = x;
      if (z < z0) z0 = z; else if (z > z1) z1 = z;
    }
    const r = c.len / 2 + 0.6;
    c.bx0 = x0 - r; c.bx1 = x1 + r; c.bz0 = z0 - r; c.bz1 = z1 + r;
    // (breathing in: a car long in a knot nobody comes out of squeezes by, mirrors all but touching)
    const in_ = c.slim > 0 ? 0.14 : 0;
    c.hl = c.len / 2 - in_; c.hw = (c.width || (c.heavy ? 2.4 : 1.8)) / 2 - in_;
    c.tp = Math.tan(c.pitch || 0);
  }

  // how far c can drive (m) before it touches a box standing at (x, z) (Infinity: it doesn't), keeping `air` m to its side
  reach(c, x, z, bx, bz, l, w, air) {
    const P = c.P, hl = c.hl, hw = c.hw, R = hl + l + w + hw + 1;
    if (x < c.bx0 - R || x > c.bx1 + R || z < c.bz0 - R || z > c.bz1 + R) return Infinity;
    // (side by side closer than that already: then only what it would really touch)
    let a = air;
    if (touch(P[0], P[1], P[2], P[3], hl, hw + a, x, z, bx, bz, l, w)) {
      a = 0;
      if (touch(P[0], P[1], P[2], P[3], hl - 0.04, hw - 0.04, x, z, bx, bz, l, w)) return (x - P[0]) * P[2] + (z - P[1]) * P[3] > 0 ? 0 : Infinity; // (in it: only the one behind waits)
    }
    for (let i = 1; i <= c.n; i++) {
      const o = i * POSE;
      if (!touch(P[o], P[o + 1], P[o + 2], P[o + 3], hl, hw + a, x, z, bx, bz, l, w)) continue;
      // (between the last two steps, to a few centimetres)
      let lo = 0, hi = 1; const q = o - POSE;
      for (let k = 0; k < 5; k++) {
        const f = (lo + hi) / 2, sx = P[q + 2] + (P[o + 2] - P[q + 2]) * f, sz = P[q + 3] + (P[o + 3] - P[q + 3]) * f;
        if (touch(P[q] + (P[o] - P[q]) * f, P[q + 1] + (P[o + 1] - P[q + 1]) * f, sx, sz, hl, hw + a, x, z, bx, bz, l, w)) hi = f; else lo = f;
      }
      return (i - 1 + lo) * c.ds;
    }
    return Infinity;
  }

  // something in c's way: keep to `gap` m from it, itself doing `lead` m/s our way
  // (polite: nothing is there yet, c only lets another one by)
  hold(c, gap, lead, by, polite = false) {
    const acc = this.life.pedal(c, gap, lead);
    if (acc < c.press) { c.press = acc; c.by = by; c.polite = polite; }
    if (lead < 1.5 && gap < c.stopNow) c.stopNow = gap;
    if (lead < 1.5 && !polite && gap < c.hardNow) c.hardNow = gap;
    if (lead < 1.5 && !polite && gap < c.queue && typeof by === 'object') c.queue = gap; // (cars standing ahead)
  }

  // everybody's way, and everybody's reasons to brake: c.press (m/s²), c.by (what for)
  update(dt, live) {
    this.t += dt;
    for (const c of live) {
      if (c.fresh) continue;
      c.stop = c.hardNow ?? Infinity; // (as it was a moment ago: how far it could get if everyone let it by)
      // (letting others by for a while now, and nobody comes: it takes its turn)
      c.shy = c.speed < 0.4 && c.polite && c.by ? (c.shy || 0) + dt : c.speed > 1.5 ? 0 : c.shy || 0;
      c.press = Infinity; c.by = null; c.polite = false; c.stopNow = c.hardNow = c.queue = Infinity;
      // (its step aside: held for a while, then back to its line)
      if (c.sideTo && (c.sideT -= dt) < 0) c.sideTo = 0;
      this.plan(c);
      if (c.wait > 0 && (c.wait -= dt) < 3.5) this.hold(c, 0, 0, 'wait', true);
    }
    for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) if (!live[i].fresh && !live[j].fresh) this.pair(live[i], live[j]);
    // knots: one car a frame is asked, each every second or so
    for (const c of live) {
      if (c.fresh) continue;
      c.knot = c.speed < 0.3 && this.ring(c) ? (c.knot || 0) + dt : 0;
      c.knots = c.knot > 0 ? (c.knots || 0) + dt : c.speed > 2.5 ? 0 : c.knots || 0;
      if (c.slim > 0) c.slim -= dt; else if (c.knots > 14) { c.slim = 8; c.knots = 4; }
    }
    const k = live[(this.turn = ((this.turn || 0) + 1) % (live.length || 1))];
    if (k && !k.fresh && k.knot > 0 && k.knots > 10 && k.stood > 40 && !this.life.seen(k.pos.x, k.pos.y, k.pos.z)) this.life.park(k); // (gone, where you can't see it)
    else if (k && k.knot > 2 && !k.fresh && !(k.sideTo && k.sideT > 7)) {
      if (this.aside(k, live)) { k.shy = 9; k.press = Infinity; k.by = null; k.stopNow = k.hardNow = Infinity; }
      else if (k.knot > 5 && !(k.wait > 0) && Math.min(k.stopNow, k.jam ? 0 : 9) < 3) {
        // (one of them backs up a little, as far as it can, and lets the other go)
        const d = [2, 1.3, 0.7].find((q) => !this.blocked(k, k.pos.x - k.P[2] * q, k.pos.z - k.P[3] * q, k.yaw, live));
        if (d) { k.back = d; k.wait = 6; k.knot = 0; }
      }
    }
    if (this.first.size > 400) for (const [k, f] of this.first) if (this.t - f.t > 1) this.first.delete(k);
  }

  pair(a, b) {
    if (a.bx0 > b.bx1 || b.bx0 > a.bx1 || a.bz0 > b.bz1 || b.bz0 > a.bz1) return;
    const A = a.P, B = b.P, d = Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z), lv = (u, v) => this.level(v.pos.y, u.pos.y + u.tp * Math.min(d, 20) * Math.sign((v.pos.x - u.pos.x) * u.P[2] + (v.pos.z - u.pos.z) * u.P[3]), 1.7 + Math.min(d, 45) * 0.02);
    if (!lv(a, b) && !lv(b, a)) return; // (one on a deck, one in the street under it)
    const air = 0.2;
    const ga = this.reach(a, B[0], B[1], B[2], B[3], b.hl, b.hw, air), gb = this.reach(b, A[0], A[1], A[2], A[3], a.hl, a.hw, air);
    const cos0 = A[2] * B[2] + A[3] * B[3];
    if (ga < Infinity) this.hold(a, ga, Math.max(0, b.speed * cos0), b);
    if (gb < Infinity) this.hold(b, gb, Math.max(0, a.speed * cos0), a);
    if (ga < Infinity || gb < Infinity) return;
    // ---- where their ways meet further on
    let ia = -1, jb = -1, ea = 0, eb = 0;
    const ra = a.hl + a.hw + b.hl + b.hw, r2 = ra * ra;
    for (let i = 0; i <= a.n; i++) {
      const o = i * POSE, x = A[o], z = A[o + 1];
      if (x < b.bx0 || x > b.bx1 || z < b.bz0 || z > b.bz1) continue;
      for (let j = 0; j <= b.n; j++) {
        const q = j * POSE, dx = B[q] - x, dz = B[q + 1] - z;
        if (dx * dx + dz * dz > r2) continue;
        if (!touch(x, z, A[o + 2], A[o + 3], a.hl, a.hw + 0.15, B[q], B[q + 1], B[q + 2], B[q + 3], b.hl, b.hw + 0.15)) continue;
        if (ia < 0) ia = i;
        ea = i;
        if (jb < 0 || j < jb) jb = j;
        if (j > eb) eb = j;
      }
    }
    if (ia < 0) return;
    const da = Math.max(0, ia - 1) * a.ds, db = Math.max(0, jb - 1) * b.ds;
    // (the same way at the end of what we can see: they join there, and one falls in behind the other)
    const oa = Math.min(ea, a.n) * POSE, ob = Math.min(eb, b.n) * POSE, join = A[oa + 2] * B[ob + 2] + A[oa + 3] * B[ob + 3] > 0.7;
    if (!this.level(a.pos.y + a.tp * da, b.pos.y + b.tp * db, 2.1)) return;
    const key = a.uid * 4096 + b.uid;
    let f = this.first.get(key);
    // can it get there at all, and (where the ways cross) out again?
    const sa = a.stop, sb = b.stop;
    const ca = sa > da + 0.5 && (join || sa > Math.min(ea + 1, a.n) * a.ds), cb = sb > db + 0.5 && (join || sb > Math.min(eb + 1, b.n) * b.ds);
    if (!f || this.t - f.t > 0.4) {
      // whoever is there sooner; one that turns off lets the others by; one that can't stop any more goes
      const late = (c, l) => l / Math.max(2.5, c.speed) + (c.turning ? 1.2 : 0) + (l < (c.speed * c.speed) / 7 ? -8 : 0);
      const ta = late(a, da) + (ca ? 0 : 20), tb = late(b, db) + (cb ? 0 : 20);
      f = { a: ta === tb ? a.uid < b.uid : ta < tb, t: 0, s: 0 };
      this.first.set(key, f);
    } else if (f.s > -1 && (f.a ? cb && b.shy > 3 && a.speed < 0.6 : ca && a.shy > 3 && b.speed < 0.6)) { f.a = !f.a; f.s = -8; } // (and for some seconds it stays its turn)
    else if (f.s < 0) f.s = Math.min(0, f.s + this.t - f.t);
    else if (f.a ? !ca && cb : !cb && ca) { // (the first is held up short of it, and the other has room to go)
      if ((f.s += this.t - f.t) > 0.5) { f.a = !f.a; f.s = 0; }
    } else f.s = 0;
    if (!!a.onX !== !!b.onX) f.a = !!a.onX; // (off the rails first: levelCrossing.js)
    f.t = this.t;
    const l = f.a ? b : a, w = f.a ? a : b, dl = f.a ? db : da, dw = f.a ? da : db;
    // short of the spot, or behind the first one as if it were in our lane already: whichever asks less
    const gap = Math.max(0, dl - 0.4);
    if (join && dl > dw && this.life.pedal(l, dl - dw, w.speed) > this.life.pedal(l, gap, 0)) this.hold(l, dl - dw, w.speed, w, true);
    else this.hold(l, gap, 0, w, true);
    // (and nobody stops in the middle of it)
    if (!join && dw > 0.5 && !w.onX && !(f.a ? ca : cb) && (f.a ? sa : sb) > dw) this.hold(w, Math.max(0, dw - 0.4), 0, l, true);
  }

  // c stands because of a car that stands because of ... c? (none of them will ever move by itself)
  ring(c) {
    for (let o = c.by || c.jam, k = 0; o && typeof o === 'object' && o.uid !== undefined && k < 8; o = o.by || o.jam, k++) { if (o === c) return true; if (o.speed > 0.3) return false; }
    return false;
  }
  // The way out of such a knot: past whoever stands there, a little to one side of its line, as a driver would. The
  // smallest step aside that leaves it a clear way, on the carriageway; c.sideTo, taken up over the next few metres.
  aside(c, live) {
    const r = c.r, off = Math.abs(this.life.laneOff(r, c.k, c.v, c.v + c.dir, 0)), sg = Math.sign(this.life.laneOff(r, c.k, c.v, c.v + c.dir, 0)) || 1;
    for (const d of [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8, 2.4, -2.4, 3, -3, 3.6, -3.6]) {
      if (Math.abs(off + d) > r.hw - 0.6) continue; // (d > 0: away from the middle)
      c.sideTo = d * sg; c.sideL = 4;
      this.plan(c);
      let ok = true;
      for (const o of live) {
        if (o === c || !o.P || !this.level(o.pos.y, c.pos.y, 1.7)) continue;
        if (this.reach(c, o.pos.x, o.pos.z, o.P[2], o.P[3], o.hl, o.hw, 0.1) < 10) { ok = false; break; }
      }
      if (ok) { c.sideT = 9; return true; }
    }
    c.sideTo = 0;
    // (or another way on from the corner it stands at)
    if (c.T.turnAt < 0 || c.T.turnAt > 14) return false;
    const old = new Map(c.plans);
    for (let n = 0; n < 3; n++) {
      c.plans.clear();
      this.plan(c);
      if (live.every((o) => o === c || !o.P || !this.level(o.pos.y, c.pos.y, 1.7) || this.reach(c, o.pos.x, o.pos.z, o.P[2], o.P[3], o.hl, o.hw, 0.1) >= 10)) return true;
    }
    c.plans = old;
    this.plan(c);
    return false;
  }

  // would c, at (x, z) with that yaw, stand in another car it doesn't stand in now?
  blocked(c, x, z, yaw, live) {
    const sx = Math.sin(yaw), sz = -Math.cos(yaw), cx = Math.sin(c.yaw), cz = -Math.cos(c.yaw), l = c.hl || c.len / 2, w = c.hw || 0.9;
    for (const o of live) {
      if (o === c || !o.live || o.fresh || Math.abs(o.pos.x - x) > 14 || Math.abs(o.pos.z - z) > 14 || !this.level(o.pos.y, c.pos.y, 2.2)) continue;
      const ox = Math.sin(o.yaw), oz = -Math.cos(o.yaw), ol = o.hl || o.len / 2, ow = o.hw || 0.9;
      if (!touch(x, z, sx, sz, l, w, o.pos.x, o.pos.z, ox, oz, ol, ow)) continue;
      // (in it already, a body that grew as its model came or one knocked aside: any step that leads away and no deeper in)
      if (touch(c.pos.x, c.pos.z, cx, cz, l, w, o.pos.x, o.pos.z, ox, oz, ol, ow) && Math.hypot(o.pos.x - x, o.pos.z - z) > Math.hypot(o.pos.x - c.pos.x, o.pos.z - c.pos.z)
        && (!touch(x, z, sx, sz, l - 0.1, w - 0.1, o.pos.x, o.pos.z, ox, oz, ol, ow) || touch(c.pos.x, c.pos.z, cx, cz, l - 0.1, w - 0.1, o.pos.x, o.pos.z, ox, oz, ol, ow))) continue;
      return o;
    }
    return null;
  }
}
