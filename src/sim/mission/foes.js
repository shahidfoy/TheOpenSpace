import { RYFTS, ALPHA } from '../../data/ryfts.js';
import { RULES } from './sim.js';

// THE MINDS OF THE RYFTS. Run by whoever runs the mission (sim.js), against everybody in it: a Ryft picks its own target
// among all who stand, and changes its mind. What a blow does to you is settled where you are (hazards.js): here it is
// only wound up, laid down and called off.
//
//   st: rise (coming through) · idle (round its place) · chase · wind · act (the blow itself) · rest · reel (staggered) ·
//       dazed (its core open) · dead
export const STATES = ['rise', 'idle', 'chase', 'wind', 'act', 'rest', 'reel', 'dazed', 'dead'];
export const TYPES = Object.keys(RYFTS);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const _w = { x: 0, z: 0 };

export function makeFoe(S, type, x, z, o = {}) {
  const alpha = type === 'alpha', T = RYFTS[alpha ? 'stalker' : type], great = ['miniboss', 'boss'].includes(T.rank), n = S.force(great ? RULES.botGreat : undefined), D = S.diff;
  // more of you: all of them have more in them, the great ones most, but less than twice as much for two (there are more of the small ones, too)
  const team = 1 + (RULES.crew[T.rank] ?? RULES.crew.great) * (n - 1);
  const hp = Math.round(T.hp * D.hp * team * (alpha ? ALPHA.hp : 1));
  const f = {
    id: S.nextId++, type: alpha ? 'stalker' : type, T, name: alpha ? ALPHA.name : T.name, alpha, scale: alpha ? ALPHA.scale : 1, dmgK: D.dmg * (alpha ? ALPHA.dmg : 1),
    x, z, y: 0, yaw: S.R() * 6.28, hp, max: hp, daze: 0, st: 'rise', t: 0, cd: 0.6 + S.R(), cds: {}, atk: null, target: null, thinkT: 0,
    home: { x, z }, group: o.group ?? null, awake: !!o.awake, side: S.R() < 0.5 ? -1 : 1, blinkCd: 2 + S.R() * 2,
    mark: 0, slowT: 0, slowK: 1, frozen: 0, phase: 0, threat: {}, vx: 0, vz: 0, reelCd: 0,
  };
  for (const a of T.attacks) f.cds[a.id] = S.R() * (a.cd || 1) * 0.6;
  S.foes.set(f.id, f);
  S.emit('rise', { f: f.id });
  return f;
}

// the one it goes for: near, and whoever has hurt it most lately; and you sooner than an AI teammate
function choose(S, f) {
  let best = null, bs = Infinity;
  for (const p of S.players.values()) {
    if (!S.up(p) || p.inside) continue; // (inside: an AI teammate along in your car)
    const d = Math.hypot(p.x - f.x, p.z - f.z), s = d - Math.min(14, (f.threat[p.id] || 0) * 0.05) - (f.target === p.id ? 3 : 0) + (p.bot ? RULES.botLure : 0);
    if (s < bs) { bs = s; best = p; }
  }
  // a paper double: the small ones take it for the one who left it there, the great ones only look at it once in a while
  for (const q of S.decoys.values()) { const d = Math.hypot(q.x - f.x, q.z - f.z); if (d < q.pull && (f.T.rank !== 'boss' || S.R() < 0.35) && d - 22 < bs) { bs = d - 22; best = q; } }
  for (const k in f.threat) f.threat[k] *= 0.7;
  return best;
}
// the great ones strike oftener the more of you there are: one blow is for one of you, and the others would have time to rest
const haste = (S, f) => (f.T.rank === 'boss' || f.T.rank === 'miniboss' ? 1 + RULES.crew.haste * (S.force() - 1) : 1);
export const wake = (S, f) => { if (f.awake) return; f.awake = true; for (const g of S.foes.values()) if (g.group != null && g.group === f.group) g.awake = true; };
const go = (f, st) => { f.st = st; f.t = 0; };
export function interrupt(S, f) { if (f.st === 'wind' || f.st === 'act') S.emit('nohaz', { f: f.id }); f.atk = null; }

export function stepFoe(S, f, dt0) {
  if (f.st === 'dead') { f.t += dt0; return f.t < (f.T.god ? 3.2 : 1.6); }
  if (f.T.rank === 'ward') { f.t += dt0; f.mark = Math.max(0, f.mark - dt0); f.yaw += dt0 * 0.5; if (f.st === 'rise' && f.t > 0.8) f.st = 'idle'; return true; } // (a stone: it stands there)
  const T = f.T, G = S.grid;
  f.mark = Math.max(0, f.mark - dt0); f.slowT = Math.max(0, f.slowT - dt0); f.reelCd = Math.max(0, f.reelCd - dt0);
  if (f.frozen > 0) { f.frozen -= dt0; return true; }
  // time where it stands, and what has been done to it
  let k = S.timeAt(f.x, f.z);
  if (f.slowT > 0) k = Math.min(k, f.slowK);
  if (T.rank === 'boss') k = Math.max(0.6, k); else if (T.rank === 'miniboss') k = Math.max(0.45, k); // (the great ones drag time along with them)
  f.timeK = k;
  const dt = dt0 * k;
  f.t += dt; f.cd -= dt; f.blinkCd -= dt;
  for (const id in f.cds) f.cds[id] -= dt;
  if (f.y > 0 && f.st !== 'act') f.y = Math.max(0, f.y - dt * 6);

  if ((f.thinkT -= dt) <= 0 || (f.target != null && !S.up(S.prey(f.target)))) { f.thinkT = 1.2 + S.R(); f.target = choose(S, f)?.id ?? null; }
  const P = f.target != null ? S.prey(f.target) : null;
  const dx = P ? P.x - f.x : 0, dz = P ? P.z - f.z : 0, d = Math.hypot(dx, dz) || 1e-3, face = Math.atan2(dx, dz);
  const turn = (want, r) => { f.yaw += wrap(want - f.yaw) * Math.min(1, dt * r); };
  const move = (vx, vz, sp) => {
    const l = Math.hypot(vx, vz) || 1, nx = f.x + (vx / l) * sp * dt, nz = f.z + (vz / l) * sp * dt;
    // (along a wall, not into it)
    if (G.open(nx, nz)) { f.x = nx; f.z = nz; } else if (G.open(nx, f.z)) f.x = nx; else if (G.open(f.x, nz)) f.z = nz;
  };
  // toward its target: straight where nothing is between, else down the way there
  const seek = (sp) => {
    if (d < 40 && G.clear(f.x, f.z, P.x, P.z)) return move(dx, dz, sp);
    const F = S.fieldOf(P), w = F && G.down(F, f.x, f.z, _w);
    if (w) { move(w.x, w.z, sp); turn(Math.atan2(w.x, w.z), 7); }
  };

  // (nobody stands inside anybody: whatever came down on top of you steps off again)
  if (P && d < T.radius + 0.8 && (f.st === 'chase' || f.st === 'wind' || f.st === 'rest')) move(-dx, -dz, 4.5);
  switch (f.st) {
    case 'rise': if (f.t > (T.god ? 4.2 : T.rank === 'boss' ? 2.6 : T.rank === 'miniboss' ? 1.8 : 0.8)) go(f, 'idle'); break;
    case 'idle': {
      if (P && (f.awake || d < T.see)) { if (f.awake || d < 9 || G.clear(f.x, f.z, P.x, P.z)) { wake(S, f); go(f, 'chase'); f.cd = Math.max(f.cd, 0.5 + S.R() * 0.8); break; } }
      if (T.sham) { f.yaw = f.home.yaw ??= f.yaw; break; } // (a chest does not walk)
      // round its place, now and then
      const hx = f.home.x - f.x, hz = f.home.z - f.z;
      if (Math.hypot(hx, hz) > 5) { move(hx, hz, 1.2); turn(Math.atan2(hx, hz), 3); } else if (Math.sin(f.t * 0.7 + f.id) > 0.2) { move(Math.sin(f.yaw), Math.cos(f.yaw), 0.7); f.yaw += Math.sin(f.t * 0.9 + f.id * 3) * dt; }
      break;
    }
    case 'chase': {
      if (!P) { go(f, 'idle'); break; }
      turn(face, 8);
      const rank = T.rank;
      // up on a roof, out of reach of whatever walks: a Stalker comes to you anyway
      const high = (P.h || 0) > 3 && rank !== 'boss';
      if (T.blink && f.blinkCd <= 0 && (high || (d > 7 && d < 26 && S.R() < dt * 1.4))) { blink(S, f, P, T.blink.behind); break; }
      if (f.cd <= 0 && (rank !== 'common' || S.tokens(f, P))) {
        const can = T.attacks.filter((a) => f.cds[a.id] <= 0 && d >= a.range[0] && d <= a.range[1] && (!a.from || f.phase >= a.from) && (!high || a.kind !== 'melee' || f.y > 0) && (a.kind !== 'summon' || S.load() < S.cap()) && (a.kind !== 'mend' || hurt(S, f, a.r).length));
        if (can.length) { const a = can.length > 1 && S.R() < 0.65 ? can.reduce((m, q) => ((q.cd || 0) > (m.cd || 0) ? q : m)) : S.R.pick(can); if (a.kind === 'melee' || a.kind === 'burst' || rank !== 'common' || G.clear(f.x, f.z, P.x, P.z)) { windUp(S, f, a, P, d); break; } }
      }
      const near = T.attacks[0].reach || 2.5, want = T.keep ? T.keep : f.cd <= 0 ? near * 0.72 : rank === 'common' ? 4.2 + (f.id % 3) : near * 0.9;
      const sp = T.speed * (f.phase ? 1 + 0.12 * f.phase : 1);
      if (d > want + 0.4) seek(sp * (d > 14 ? 1.25 : 1));
      else if (d < want - 1.2) move(-dx, -dz, sp * 0.5);
      else { move(-dz * f.side, dx * f.side, sp * 0.4); if (S.R() < dt * 0.4) f.side *= -1; } // (circling)
      break;
    }
    case 'wind': {
      const a = f.atk;
      if (a.kind === 'melee' && P && f.t < a.wind - 0.16) turn(face, T.rank === 'boss' ? 5 : 9);
      if (f.t < a.wind) break;
      go(f, 'act');
      if (a.kind === 'mend') { const L = hurt(S, f, a.r); for (const o of L) o.hp = Math.min(o.max, o.hp + o.max * a.heal); S.emit('mend', { f: f.id, L: L.map((o) => o.id) }); }
      if (a.kind === 'summon') {
        const n = a.n + (S.count() - 1);
        for (let i = 0; i < n; i++) { const an = (i / n) * 6.28 + S.R(), q = G.snap(f.x + Math.sin(an) * 5, f.z + Math.cos(an) * 5, 14); if (q) makeFoe(S, a.what, q.x, q.z, { awake: true }); }
      }
      break;
    }
    case 'act': {
      const a = f.atk;
      if (a.lunge && f.t < 0.2 && d > 1.5) move(Math.sin(f.yaw), Math.cos(f.yaw), a.lunge);
      if (a.rush) { move(Math.sin(f.yaw), Math.cos(f.yaw), a.rush); }
      if (a.jump) { const q = Math.min(1, f.t / 0.3); f.x += (f.to.x - f.x) * q; f.z += (f.to.z - f.z) * q; f.y = Math.sin(q * Math.PI) * 1.2; }
      // (it goes up, and takes its own with it)
      if (a.kind === 'burst' && f.t > 0.2) { for (const o of S.foes.values()) if (o !== f && o.st !== 'dead' && o.T.rank !== 'boss' && Math.hypot(o.x - f.x, o.z - f.z) < a.r + 0.6) { o.hp -= 70; if (o.hp <= 0) S.kill(o, null); } S.kill(f, null); break; }
      if (f.t > (a.rush ? a.len / a.rush : a.dur || 0.32)) { f.y = 0; f.atk = null; go(f, 'rest'); f.cd = ((T.rank === 'boss' ? 0.9 - f.phase * 0.2 : T.rank === 'miniboss' ? 1.1 : 1.3) + S.R() * 0.7) / haste(S, f); }
      break;
    }
    case 'rest': if (P) turn(face, 3); if (f.t > (T.rank === 'common' ? 0.5 : 0.7)) go(f, 'chase'); break;
    case 'reel':
      f.x = G.open(f.x + f.vx * dt, f.z) ? f.x + f.vx * dt : f.x; f.z = G.open(f.x, f.z + f.vz * dt) ? f.z + f.vz * dt : f.z;
      f.vx *= Math.exp(-dt * 7); f.vz *= Math.exp(-dt * 7);
      if (f.t > 0.5) go(f, 'chase');
      break;
    case 'dazed': if (f.t > (T.rank === 'boss' ? 5 : 4)) { f.daze = 0; go(f, 'chase'); f.cd = 0.8; } break;
  }
  return true;
}

// who near it has lost something and could be put right
const hurt = (S, f, r) => [...S.foes.values()].filter((o) => o !== f && o.st !== 'dead' && o.T.rank !== 'boss' && o.T.rank !== 'ward' && o.hp < o.max * 0.85 && Math.hypot(o.x - f.x, o.z - f.z) < r).slice(0, 5);

// a blow is wound up: from here on everybody can see it coming
function windUp(S, f, a, P, d) {
  go(f, 'wind'); f.atk = a; f.cds[a.id] = (a.cd || 1.5) * (S.diff.press > 1 ? 0.85 : 1) / haste(S, f);
  if (a.rush || ['line', 'melee', 'lanes', 'beam', 'cross'].includes(a.kind)) f.yaw = Math.atan2(P.x - f.x, P.z - f.z);
  const H = { f: f.id, a: a.id, T: a.wind, dmg: Math.round((a.dmg || 0) * f.dmgK), tell: a.tell }, haz = (o) => S.emit('haz', { ...H, id: S.nextId++, ...o });
  const lay = (x, z, r) => { const q = S.grid.open(x, z) ? { x, z } : S.grid.snap(x, z, 6) || { x, z }; haz({ k: 'circle', x: q.x, z: q.z, r }); return q; };
  if (a.kind === 'melee') haz({ k: 'melee', x: f.x, z: f.z, yaw: f.yaw, r: a.reach * f.scale, arc: a.arc });
  else if (a.kind === 'line') haz({ k: 'line', x: f.x, z: f.z, yaw: f.yaw, len: a.len, w: a.w, rush: a.rush || 0 });
  else if (a.kind === 'ring') for (let i = 0; i < (a.rings || 1) + (a.rings && f.phase > 1 ? 1 : 0); i++) haz({ k: 'ring', x: f.x, z: f.z, r: a.r, v: a.speed, T: a.wind + i * 0.85 });
  else if (a.kind === 'donut') haz({ k: 'donut', x: f.x, z: f.z, r0: a.r0, r: a.r });
  else if (a.kind === 'burst') haz({ k: 'circle', x: f.x, z: f.z, r: a.r });
  // (lines out of it on every side; and, a moment later, in between those)
  else if (a.kind === 'cross') for (let v = 0; v < (a.twice ? 2 : 1); v++) for (let i = 0; i < a.n; i++) haz({ k: 'line', x: f.x, z: f.z, yaw: f.yaw + ((i + v * 0.5) * Math.PI * 2) / a.n, len: a.len, w: a.w, T: a.wind + v * (a.twice || 0) });
  // (side by side over where you stand, one of them on you: the gaps are where to go)
  else if (a.kind === 'lanes') { const s = Math.sin(f.yaw), c = Math.cos(f.yaw); for (let v = 0; v < (f.phase > 1 ? 2 : 1); v++) for (let i = 0; i < a.n; i++) { const o = (i - Math.floor(a.n / 2) + v * 0.5) * a.gap; haz({ k: 'line', x: P.x - s * a.len * 0.5 + c * o, z: P.z - c * a.len * 0.5 - s * o, yaw: f.yaw, len: a.len, w: a.w, T: a.wind + v * 0.95 }); } }
  else if (a.kind === 'beam') { const turn = a.turn * (S.R() < 0.5 ? -1 : 1); for (let i = 0; i < a.n; i++) haz({ k: 'beam', x: f.x, z: f.z, yaw: f.yaw - Math.sign(turn) * 0.7 + (i * Math.PI * 2) / a.n, len: a.len, w: a.w, turn, dur: a.dur }); }
  else if (a.kind === 'hands') for (let i = 0; i < 2 + f.phase; i++) haz({ k: 'line', x: f.x, z: f.z, yaw: f.yaw + (i * Math.PI * 2) / (2 + f.phase), len: a.len, w: a.w, T: a.wind + i * 0.12 });
  else if (a.kind === 'circle') {
    if (a.self) lay(f.x, f.z, a.r);
    else if (a.scatter) {
      // on and round everybody who stands, not only the one it looks at
      const all = [...S.players.values()].filter((p) => S.up(p) && !p.inside && Math.hypot(p.x - f.x, p.z - f.z) < a.range[1] + 6), n = a.scatter + (f.phase || 0) * 2 + (all.length - 1) * 2;
      for (let i = 0; i < n; i++) { const p = all[i % all.length], first = i < all.length, an = S.R() * 6.28, q = first ? 0 : 3 + S.R() * 6; lay(p.x + Math.sin(an) * q, p.z + Math.cos(an) * q, a.r); }
    } else { f.to = lay(P.x, P.z, a.r); if (d > a.range[1]) f.to = { x: f.x, z: f.z }; }
  }
}

// gone, and there again behind you
export function blink(S, f, P, behind) {
  const a = (P.yaw || 0) + Math.PI + (S.R() - 0.5) * 1.4, high = (P.h || 0) > 3;
  let q = { x: P.x + Math.sin(a) * behind, z: P.z + Math.cos(a) * behind };
  if (!high) q = S.grid.snap(q.x, q.z, 8) || { x: f.x, z: f.z };
  S.emit('blink', { f: f.id, x: f.x, z: f.z });
  f.x = q.x; f.z = q.z; f.y = high ? P.h : 0;
  f.yaw = Math.atan2(P.x - f.x, P.z - f.z); f.blinkCd = f.T.blink.cd * (f.alpha ? 0.7 : 1); f.cd = Math.min(f.cd, 0.35);
  f.st = 'chase'; f.t = 0;
}
// out of the way of a shot
export function sidestep(S, f, from) {
  const dx = f.x - from.x, dz = f.z - from.z, l = Math.hypot(dx, dz) || 1, s = S.R() < 0.5 ? -1 : 1;
  const q = S.grid.snap(f.x + (-dz / l) * s * 3.4, f.z + (dx / l) * s * 3.4, 6);
  if (!q) return false;
  S.emit('blink', { f: f.id, x: f.x, z: f.z });
  f.x = q.x; f.z = q.z; f.blinkCd = f.T.blink.cd * 0.6;
  return true;
}
