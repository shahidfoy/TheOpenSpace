// CHANGING LANES, GOING ROUND, MAKING WAY. What a driver does about a slow car ahead, one that stands there for good,
// and a siren behind. The car keeps to its line (StreetLife.route) and is moved off it sideways: c.side is how far off
// it is now, c.sideTo where it is going, c.sideL over how many metres.
const slowed = (c) => c.by && typeof c.by === 'object' && !c.polite;

// is somebody beside the car, or coming up behind, in the lane `shift` m to its right?
export function laneTaken(c, shift, others, level) {
  const sx = c.P[2], sz = c.P[3];
  for (const o of others) {
    if (o === c || o.pos === c.pos || !level(o.pos.y, c.pos.y, 1.7)) continue;
    const dx = o.pos.x - c.pos.x, dz = o.pos.z - c.pos.z, along = dx * sx + dz * sz, right = -dx * sz + dz * sx;
    if (Math.abs(right - shift) > 2.1 || along > c.hl + o.hl + 1.5) continue;
    const behind = -along - c.hl - (o.hl || 2.2);
    if (behind < 3 + Math.max(0, o.speed - c.speed) * 2.5) return true;
  }
  return false;
}

// a slower car ahead and a freer lane beside us: over there. others: everything solid (cars, you, parked cars, the police)
export function changeLane(life, F, c, others, level) {
  const r = c.r, n = life.lanes(r);
  if (n < 2 || c.heavy || c.onX || c.back > 0 || c.wait > 0 || c.sideTo || Math.abs(c.side) > 0.05 || c.speed < 2 || !slowed(c)) return false;
  if ((c.by.speed || 0) > c.vmax * 0.75 || (c.cut && c.t < c.cut.b)) return false;
  if ((c.T.turnAt >= 0 && c.T.turnAt < 45) || c.T.end < 60 || c.line < 45) return false; // (about to turn, or in the queue at a light)
  const w = c.v + c.dir, off = life.laneOff(r, c.k, c.v, w, 0), was = { k: c.k, side: c.side, sideL: c.sideL, plans: c.plans }, press = c.press;
  for (const k of [c.k - 1, c.k + 1]) {
    if (k < 0 || k >= n) continue;
    const shift = life.laneOff(r, k, c.v, w, 0) - off;
    if (Math.abs(shift) < 1.5 || laneTaken(c, shift, others, level)) continue;
    c.k = k; c.side = was.side - shift; c.sideL = 12 + c.speed; c.plans = new Map();
    F.plan(c);
    let gap = Infinity, lead = 0;
    for (const o of others) {
      if (o === c || !level(o.pos.y, c.pos.y, 1.7)) continue;
      const ox = Math.sin(o.yaw), oz = -Math.cos(o.yaw), g = F.reach(c, o.pos.x, o.pos.z, ox, oz, o.hl, o.hw, 0.2);
      if (g < gap) { gap = g; lead = Math.max(0, o.speed * (ox * c.P[2] + oz * c.P[3])); }
    }
    if (gap > 10 && (gap === Infinity ? 0 : life.pedal(c, gap, lead)) > press + 0.5) { c.blink = Math.sign(shift); c.press = Infinity; c.by = null; return true; }
    Object.assign(c, was); F.plan(c);
  }
  return false;
}

// something stands in the way and won't move (your car, one left in the road, the police): once nobody comes the other
// way, round it; too close to swing out, back a little first
export function goRound(life, F, c, others, level) {
  if (c.speed > 0.4 || !(c.stood > 2.5) || c.onX || c.back > 0 || c.sideTo || !c.by?.solid || c.by.speed > 0.5) return false;
  const sx = c.P[2], sz = c.P[3];
  for (const o of others) {
    const dx = o.pos.x - c.pos.x, dz = o.pos.z - c.pos.z, along = dx * sx + dz * sz;
    if (o !== c && o.speed > 1 && along > 0 && along < 50 && Math.abs(-dx * sz + dz * sx) < 7 && Math.sin(o.yaw) * sx - Math.cos(o.yaw) * sz < -0.3 && level(o.pos.y, c.pos.y, 2.2)) return false;
  }
  if (F.aside(c, others)) { c.press = Infinity; c.by = null; c.stopNow = c.hardNow = Infinity; c.blink = Math.sign(c.sideTo); return true; }
  if (c.stood > 4) { const d = [3, 2, 1].find((q) => !F.blocked(c, c.pos.x - sx * q, c.pos.z - sz * q, c.yaw, others)); if (d) { c.back = d; c.stood = 2; } }
  return false;
}

// a siren close behind (or coming the other way): over to the kerb. Returns the speed it slows to
export function makeWay(life, c, sirens, level) {
  for (const s of sirens) {
    const dx = c.pos.x - s.pos.x, dz = c.pos.z - s.pos.z, sx = Math.sin(s.yaw), sz = -Math.cos(s.yaw), along = dx * sx + dz * sz;
    if (along < 0 || along > 50 || Math.abs(-dx * sz + dz * sx) > 9 || !level(s.pos.y, c.pos.y, 2.6)) continue;
    const same = sx * Math.sin(c.yaw) + sz * -Math.cos(c.yaw), n = life.lanes(c.r);
    if (Math.abs(same) < 0.5) continue; // (it crosses our street)
    const outer = c.k >= n - 1;
    if (outer && !c.onX && Math.abs(c.side) < 0.05 && !c.sideTo) {
      const off = Math.abs(life.laneOff(c.r, c.k, c.v, c.v + c.dir, 0)), d = Math.min(1.6, c.r.hw - 0.3 - (c.hw || 0.9) - off);
      if (d > 0.2) { c.sideTo = d * (life.lht ? -1 : 1); c.sideL = 10; c.sideT = 3; }
    } else if (outer && c.sideTo) c.sideT = Math.max(c.sideT, 1.5);
    return same > 0 ? (outer ? 5.5 : c.vmax * 0.8) : c.vmax * 0.7;
  }
  return Infinity;
}
