import { CACHES, RELICS, TIERS, UNLOCKS } from '../../data/loot.js';

// What falls out of things. All of it is rolled where the mission is run (the host), never by whoever picks it up.

// { item: [chance, from, to] } → { item: n }
export function rollMaterials(table, R, k = 1) {
  const out = {};
  for (const [id, [p, a, b]] of Object.entries(table || {})) if (R() < p * Math.max(1, k)) out[id] = Math.max(1, Math.round(R.int(a, b) * k));
  return out;
}
// one unlock, or null. `from`: what it came out of. Most things can come from anywhere; what belongs to one of the great
// ones (u.from) falls only from that one (rollOwn)
export function rollUnlock(kind, R, k = 1, want = () => true) {
  const table = CACHES[kind]?.unlock || {};
  for (const tier of Object.keys(TIERS).reverse()) { // (the best first)
    if (!table[tier] || R() >= table[tier] * k) continue;
    const pool = UNLOCKS.filter((u) => u.tier === tier && !u.from && want(u));
    if (pool.length) return R.pick(pool).id;
  }
  return null;
}
// what belongs to that boss alone: the rarest of it is the least likely
export function rollOwn(kind, R, k, from) {
  const own = CACHES[kind]?.own; if (!own || !from) return null;
  const pool = UNLOCKS.filter((u) => u.from === from); if (!pool.length || R() >= own * k) return null;
  const w = pool.map((u) => 1 / (1 + TIERS[u.tier].n)), all = w.reduce((a, b) => a + b, 0); let q = R() * all;
  for (let i = 0; i < pool.length; i++) if ((q -= w[i]) <= 0) return pool[i].id;
  return pool[pool.length - 1].id;
}
export const rollUnlocks = (kind, R, k = 1, from = null) => [rollUnlock(kind, R, k), rollOwn(kind, R, k, from)].filter(Boolean);
export function rollRelic(kind, R, k = 1, from = null) {
  if (R() >= (CACHES[kind]?.relic || 0) * k) return null;
  const great = kind === 'boss' && from === 'riftborn';
  return great && R() < 0.5 ? 'riftborn-hand' : R.pick(Object.keys(RELICS).filter((id) => great || id !== 'riftborn-hand'));
}
