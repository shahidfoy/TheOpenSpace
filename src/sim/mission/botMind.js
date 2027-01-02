import { inBlow, outOf } from './shapes.js';
import { RULES } from './sim.js';

// THE MIND OF AN AI TEAMMATE: what it would press just now, if it had a pad in its hands. It knows what a player can see (the
// mission's state and the marks of the blows on the ground) and nothing else. In the game a real body does it
// (render/mission/squad.js), with the class's own moves and the walls of the street; in the tests a point that walks.
//
// What it does, the first of these that holds: out of the way of a blow; help up whoever is down; fight whatever is at you;
// be where you are. It opens nothing, calls nothing and starts nothing: where the mission goes is for you to say.
export const MIND = {
  see: 19, ring: 9.5,              // m from you that it goes after something; and where an anchor has to be held
  close: 2.1,                      // m between it and what it cuts at
  far: { duelist: 9, sniper: 7.5, medium: 6.5 }, // m from which the other weapon is the better one
  stand: { duelist: 2, sniper: 17, medium: 10 }, // m it likes to keep from a foe (the nearest it goes to, for who shoots)
  lost: 48, lostT: 4,              // m and s: it has fallen so far behind that it comes round another way
  think: 0.22,                     // s between two thoughts
};
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const _o = {};

export const freshMind = (slot = 0, R = Math.random) => ({ slot, R, t: slot * 0.07, goal: null, foe: null, help: null, lostT: 0, path: { a: null, k: -2, t: -9 }, burst: 0, rest: 0, met: new Map(), pause: 0 });

// the blows of theirs that will land where it stands, the soonest first. left: s until then
function coming(haz, p) {
  let best = null, left = 9;
  for (const h of haz) {
    if (h.done || h.k === 'ring' && h.t > h.T + h.r / (h.v || 9)) continue;
    let l = h.T - h.t;
    if (h.k === 'ring') l += Math.max(0, dist(h, p) - 0.8) / (h.v || 9); // (it comes along the ground: when it is here)
    if (l < (h.k === 'beam' || h.rush ? -(h.dur || 0.6) : -0.05) || l > 1.7 || l >= left) continue;
    if (inBlow(h, p.x, p.z, 0, 0.7)) { best = h; left = l; }
  }
  return best && { h: best, left };
}
const worth = (S, f) => f.st !== 'dead' && f.st !== 'rise' && f.st !== 'idle' && !(f.y < -0.5);

// who is to be followed: the nearest player who stands; if none does, the nearest who lies there
function leaderOf(S, p) {
  let best = null, bk = Infinity; for (const q of S.players.values()) { if (q.bot || q.gone || q.lost) continue; const k = dist(p, q) + (q.down ? 1000 : 0); if (k < bk) { bk = k; best = q; } } return best;
}
// who of those who lie there is this one's to help: the players first, and two never run to the same one
function helpOf(S, p) {
  const down = [...S.players.values()].filter((q) => q.down && !q.lost && !q.gone && q !== p).sort((a, b) => a.bot - b.bot || a.bleed - b.bleed); if (!down.length) return null;
  const free = [...S.players.values()].filter((q) => q.bot && S.up(q) && !q.inside);
  for (const d of down) { if ([...S.players.values()].some((q) => !q.bot && q.using === `rev:${d.id}`)) continue; free.sort((a, b) => dist(a, d) - dist(b, d) || (a.id < b.id ? -1 : 1)); const who = free.shift(); if (!who) return null; if (who === p) return dist(p, d) < 70 ? d : null; }
  return null;
}
// what to fight: what is near and near you, what is after somebody who lies there, and not all of them the same one
function foeOf(S, p, L, M, room) {
  let best = null, bk = Infinity; const K = M.foe;
  for (const f of S.foes.values()) {
    if (!worth(S, f) || f.shield && f.T.rank !== 'boss') continue; const r = f.T.radius * (f.scale || 1), dl = L ? dist(f, L) - r : 0, d = dist(f, p) - r; if (dl > room && d > 5) continue;
    let k = d + dl * 0.35 + (f.id === K ? -5 : 0) + (f.target === p.id ? -3 : 0) + (f.shield ? 30 : 0);
    for (const q of S.players.values()) { if (q !== p && q.bot && q.aimAt === f.id && f.T.rank === 'common') k += 6; if (q.down && f.target === q.id) k -= 6; }
    if (k < bk) { bk = k; best = f; }
  }
  return best;
}

// where to go from here to there: straight on where nothing is between, else round by the grid
function way(S, p, to, M, out) {
  const d = dist(p, to); if (d < 0.05) return null;
  if (d < 2 || S.grid.clear(p.x, p.z, to.x, to.z)) { out.x = (to.x - p.x) / d; out.z = (to.z - p.z) / d; return out; }
  const F = M.path, k = S.grid.idx(to.x, to.z); if (!F.a || (F.k !== k && S.t - F.t > 0.7)) { F.a = S.grid.field(to.x, to.z, F.a); F.k = k; F.t = S.t; }
  return S.grid.down(F.a, p.x, p.z, out) || ((out.x = (to.x - p.x) / d), (out.z = (to.z - p.z) / d), out);
}

// S: the mission; p: its player; M: its mind (freshMind); haz: the blows on their way; can: { gun: the far weapon is out, ult,
// rage, raging, dash, arts: [what it could do now], busy: in the middle of something }
// → { x, z: which way to go (or 0, 0), run, warp: {x, z}|null, far, foe, attack, guard, dodge, jump, ult, rage, art, use }
export function decide(S, p, M, haz, can, dt) {
  const I = { x: 0, z: 0, run: false, warp: null, far: can.gun, foe: null, attack: false, guard: false, dodge: false, jump: false, ult: false, rage: false, art: null, use: null };
  if (!S.up(p)) { M.foe = null; p.aimAt = null; return I; }
  const L = leaderOf(S, p), cls = MIND.stand[p.cls] ? p.cls : 'duelist', shoots = cls !== 'duelist';
  M.pause = Math.max(0, M.pause - dt);
  // fallen far behind, or shut in somewhere: round another way, out of a corner near you
  if (L && !L.down) {
    const d = dist(p, L); M.lostT = d > MIND.lost ? M.lostT + dt : 0;
    if (M.lostT > MIND.lostT || d > 110 || (M.stuckT || 0) > 5) { const a = (L.yaw || 0) + Math.PI + (M.R() - 0.5) * 1.6, q = S.grid.snap(L.x + Math.sin(a) * 9, L.z + Math.cos(a) * 9, 14) || S.grid.snap(L.x, L.z, 20); if (q) { I.warp = q; M.lostT = M.stuckT = 0; M.foe = null; return I; } }
  }
  if ((M.t -= dt) <= 0) {
    M.t = MIND.think; M.ring = S.phase === 'anchors' ? S.anchors.find((a) => a.on && a.k < 1 && L && dist(a, L) < RULES.anchorR) : null;
    M.help = helpOf(S, p); M.aboard = S.phase === 'land' && L && S.aboard?.(L); M.foe = foeOf(S, p, M.ring || L, M, M.ring ? MIND.ring : M.aboard ? 7 : MIND.see)?.id ?? null; p.aimAt = M.foe;
    M.hurt = [...S.players.values()].filter((q) => S.up(q) && q.hp < 62 && dist(p, q) < 8.5).length;
    M.near = 0; for (const f of S.foes.values()) if (worth(S, f) && dist(f, p) < 9) M.near += f.T.rank === 'common' ? 1 : 3;
  }
  const f = M.foe != null ? S.foes.get(M.foe) : null, on = f && worth(S, f) ? f : null; I.foe = on?.id ?? null;
  const go = (to, near) => { if (dist(p, to) > near && way(S, p, to, M, _o)) { I.x = _o.x; I.z = _o.z; return true; } return false; };

  // ---- a blow on its way here
  // (with somebody's hand in theirs they bear a small one, as long as they can)
  const c = coming(haz, p), holds = M.help?.down && p.using === `rev:${M.help.id}` && p.hp > 40 && c && c.h.dmg < 26;
  if (c && !holds) {
    const { h, left } = c; let m = M.met.get(h.id); if (!m) { M.met.set(h.id, (m = { k: M.R(), did: false })); if (M.met.size > 40) M.met.delete(M.met.keys().next().value); }
    // (each has its own way with it, and now and then it is too slow)
    const late = m.k < 0.14, close = h.k === 'melee' || h.rush, hold = h.tell !== 'red' && close && !can.gun && m.k > 0.5;
    if (hold) { if (left < 0.34) { I.guard = true; return I; } }
    else if (!late) {
      if (h.k === 'ring' || h.k === 'beam') { if (left < 0.3 && left > -0.2 && !m.did) { m.did = true; I.jump = true; } }
      if (h.k !== 'ring') {
        outOf(h, p.x, p.z, _o); let x = _o.x, z = _o.z; if (!S.grid.open(p.x + x * 3, p.z + z * 3)) { for (const a of [1, -1, 2, -2]) { const c2 = Math.cos(a * 0.8), s2 = Math.sin(a * 0.8), X = x * c2 - z * s2, Z = x * s2 + z * c2; if (S.grid.open(p.x + X * 3, p.z + Z * 3)) { x = X; z = Z; break; } } }
        if (left < 1.15) { I.x = x; I.z = z; I.run = true; I.attack = false; if (left < 0.26 && left > -0.1 && !m.did && can.dash) { m.did = true; I.dodge = true; } return I; } // (the last moment is the best one: the blow goes through where it was)
      }
    }
  }
  // ---- somebody is down
  const d = M.help && M.help.down ? M.help : null;
  if (d) {
    if (dist(p, d) < RULES.reach - 0.5) { I.use = `rev:${d.id}`; return I; }
    // (not with something at its heels it could be rid of first, if there is time)
    if (!(on && dist(on, p) < 3.4 && on.T.rank === 'common' && d.bleed > 12)) { go(d, 1); I.run = true; I.dodge = can.dash && dist(p, d) > 14 && M.R() < dt * 0.8; return I; }
  }
  // ---- what helps everybody
  if (can.arts.includes('mend') && M.hurt && (M.hurt > 1 || p.hp < 45 || (L && L.hp < 45) || M.R() < dt)) { I.art = 'mend'; return I; }
  // ---- a fight
  if (on) {
    const r = on.T.radius * (on.scale || 1), gap = dist(on, p) - r, high = (on.T.hover || 0) > 2.4 && !(on.daze >= 1), sees = S.grid.clear(p.x, p.z, on.x, on.z), big = on.T.rank !== 'common';
    I.far = high || (can.gun ? gap > MIND.far[cls] * 0.55 : gap > MIND.far[cls]) ; if (shoots && gap < 3.4 && !high) I.far = false;
    const want = I.far ? (shoots ? MIND.stand[cls] : 7) : MIND.close - 0.3;
    if (gap > want + 1.2 || !sees) { go(on, 0); I.run = gap > want + 6; if (!I.far && can.dash && gap > 6 && gap < 11 && M.R() < dt * 1.2) I.dodge = true; }
    else if (shoots && gap < want * 0.45 && I.far) { outOf({ k: 'circle', x: on.x, z: on.z, yaw: 0 }, p.x, p.z, _o); if (S.grid.open(p.x + _o.x * 2, p.z + _o.z * 2)) { I.x = _o.x; I.z = _o.z; } }
    else if (I.far) { const a = Math.atan2(p.x - on.x, p.z - on.z) + (M.slot % 2 ? 1.57 : -1.57), s = Math.sin(S.t * 0.6 + M.slot * 2); if (Math.abs(s) > 0.55 && S.grid.open(p.x + Math.sin(a) * 2 * Math.sign(s), p.z + Math.cos(a) * 2 * Math.sign(s))) { I.x = Math.sin(a) * Math.sign(s) * 0.5; I.z = Math.cos(a) * Math.sign(s) * 0.5; } } // (it does not stand there like a post)
    // (strings of blows, and a breath between them)
    M.burst -= dt; if (M.burst < -M.rest) { M.burst = 1.4 + M.R() * 2.2; M.rest = 0.25 + M.R() * 0.5; }
    I.attack = M.burst > 0 && sees && (I.far ? gap < 42 : gap < 3.2);
    if (sees && gap < 12 && (big || M.near > 3)) {
      const k = dt * 0.7; if (can.ult && gap < 9 && M.R() < k) I.ult = true; else if (can.rage && !can.raging && M.R() < k) I.rage = true;
      const A = can.arts.filter((a) => a !== 'mend' && a !== 'slowaim' && !(a === 'slice' && (gap > 8 || !big)) && !(a === 'counter' && on.target !== p.id) && !(a === 'decoy' && on.target !== p.id)); if (!I.ult && A.length && M.R() < dt * 0.35) I.art = A[Math.min(A.length - 1, Math.floor(M.R() * A.length))];
    }
    return I;
  }
  // ---- nothing to fight: with you, each in its own place behind you (in the ring with you, while it has to be held)
  I.far = false; if (!L) return I;
  let to; const a = (L.yaw || 0) + [1.3, -1.3, -1.7][M.slot % 3], r = [2.8, 2.8, 4.8][M.slot % 3]; // (beside them: behind them is where they look from)
  if (M.ring) to = { x: M.ring.x + Math.sin(M.slot * 2.1) * 4.6, z: M.ring.z + Math.cos(M.slot * 2.1) * 4.6 };
  else if (M.aboard) to = { x: S.map.beacon.x + Math.sin(M.slot * 2.1) * 2, z: S.map.beacon.z + Math.cos(M.slot * 2.1) * 2 };
  else to = { x: L.x + Math.sin(a) * r, z: L.z + Math.cos(a) * r };
  if (!S.grid.open(to.x, to.z)) to = { x: L.x, z: L.z };
  const g = dist(p, to), still = M.still && g < 2.6; M.still = still || g < 0.7; // (it does not shuffle after every step of yours)
  if (!M.still) { go(to, 0.5); I.run = g > 6.5; const s = g < 2.4 ? 0.45 : 1; I.x *= s; I.z *= s; if (g > 22 && can.dash && M.R() < dt * 0.9) I.dodge = true; }
  return I;
}
export const turnTo = (a, b, k) => a + wrap(b - a) * k;
