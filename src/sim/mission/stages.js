import { makeFoe } from './foes.js';

// THE STAGES A MISSION IS MADE OF, beyond the keys, the hunt and the anchors of the first one (sim.js): a siege, a run through
// rifts, and what a god hides behind. Each mission's map says which of them it has, and in which order (stages).
export const stagesOf = (map) => map.stages || ['keys', 'hunt', 'anchors'];
export const GATE_R = 7.5; // (m: how near counts as through it)

export function enter(S, p) {
  if (p === 'gates') aim(S);
  if (p === 'hunt') S.hunted = null;
}

// ---------------- through the rifts, one after another, while each of them lasts. By car it is easy; on foot it is a run.
// Late is not lost: something fast comes out of it, and it opens again
function aim(S) {
  const G = S.gate, g = S.map.gates[G.n], from = G.n ? S.map.gates[G.n - 1] : [...S.players.values()].find((p) => S.up(p)) || S.map.start;
  const F = S.grid.field(g.x, g.z), k = S.grid.idx(from.x, from.z), d = k >= 0 && F[k] > 0 ? F[k] * S.grid.cell : Math.hypot(g.x - from.x, g.z - from.z);
  G.T = G.t = Math.round(9 + d / (S.map.pace || 10)); G.warned = false;
}
export function stepGates(S, dt) {
  const G = S.gate, L = S.map.gates, g = L[G.n]; if (!g) return;
  if (G.T <= 0) aim(S);
  if (G.n || S.phaseT > 6) G.t -= dt; // (a moment to see where it is)
  const p = S.near(g.x, g.z, GATE_R);
  if (p) {
    G.n++; S.emit('gate', { id: g.id, n: G.n, of: L.length, p: p.id }); S.give('crystal', 1); S.give('fragment', 2);
    for (let i = 0; i < 1 + (G.n % 2); i++) S.pressure(S.common(), 26, 48);
    if (G.n < L.length) return aim(S);
    const clean = G.late === 0; if (clean) { S.give('crystal', 5); S.give('filament', 3); }
    S.emit('gates', { clean }); return S.nextStage();
  }
  if (G.t > 0) return;
  G.late++; G.t = G.T; S.emit('late', { n: G.n });
  for (let i = 0; i < 1 + S.count(); i++) S.pressure('courser', 24, 44);
}

// ---------------- hold a place against wave after wave. It begins when somebody gets there
export function stepSiege(S, dt) {
  const Q = S.siege, M = S.map.siege; Q.t = (Q.t || 0) + dt;
  Q.ids = Q.ids.filter((id) => { const f = S.foes.get(id); return f && f.st !== 'dead'; }); Q.left = Q.ids.length + (Q.todo?.length || 0);
  if (!Q.n && !S.near(M.x, M.z, M.r + 5)) return;
  // (they come a few at a time, from wherever they can get to you)
  if (Q.todo?.length && (Q.nextT = (Q.nextT || 0) - dt) <= 0) {
    Q.nextT = 0.35; const type = Q.todo.shift(), a = S.R() * 6.28, f = S.pressure(type, 15, 34) || (() => { const q = S.grid.snap(M.x + Math.sin(a) * 18, M.z + Math.cos(a) * 18, 20); return q && makeFoe(S, type, q.x, q.z, { awake: true }); })();
    if (f) Q.ids.push(f.id);
    return;
  }
  // the next wave: when this one is down, or has nearly been for a while
  if (Q.n && Q.left && !(Q.n < M.waves.length && Q.left <= 2 && Q.t > 22)) return;
  if (Q.n && Q.restT === undefined) { Q.restT = 2.6; S.give('crystal', 1); } // (a breath between two)
  if (Q.n && (Q.restT -= dt) > 0) return;
  Q.restT = undefined;
  if (Q.n >= M.waves.length) { S.give('crystal', 3); S.emit('held'); return S.nextStage(); }
  const more = S.count() - 1; Q.todo = [...M.waves[Q.n], ...Array(more * 2).fill(0).map(() => S.common())]; Q.n++; Q.t = 0; Q.left = Q.todo.length;
  S.emit('wave', { n: Q.n, of: M.waves.length });
}

// ---------------- the wards of a god: stones that stand round it at every change. While one of them does, nothing touches it
export function raiseWards(S, f) {
  const n = f.T.wards + Math.max(0, S.count() - 1), a0 = S.R() * 6.28, got = [];
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * 6.28, r = 12 + S.R() * 5, q = S.grid.snap(f.x + Math.sin(a) * r, f.z + Math.cos(a) * r, 16); if (!q || got.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < 3)) continue;
    got.push(makeFoe(S, 'ward', q.x, q.z, { awake: true, group: `ward${f.id}` }));
  }
  f.shield = got.length > 0; if (f.shield) S.emit('shield', { f: f.id, on: true, n: got.length });
}
export function wardDown(S, w) {
  const left = [...S.foes.values()].filter((o) => o !== w && o.group === w.group && o.st !== 'dead').length, f = S.foes.get(+String(w.group).slice(4)); if (!f || f.st === 'dead') return;
  if (left) return S.emit('ward', { f: w.id, left });
  f.shield = false; f.daze = Math.max(f.daze, 0.55); S.emit('shield', { f: f.id, on: false }); // (and it feels it)
}
