import { CACHES, RELICS, TIERS, UNLOCKS } from '../../data/loot.js';

// What falls out of things. All of it is rolled where the mission is run (the host), never by whoever picks it up.

// { item: [chance, from, to] } → { item: n }
export function rollMaterials(table, R, k = 1) {
  const out = {};
  for (const [id, [p, a, b]] of Object.entries(table || {})) if (R() < p * Math.max(1, k)) out[id] = Math.max(1, Math.round(R.int(a, b) * k));
  return out;
}
// one unlock, or null. from: only the ones tied to a source ('riftborn'), or free ones
export function rollUnlock(kind, R, k = 1) {
  const table = CACHES[kind]?.unlock || {};
  for (const tier of Object.keys(TIERS).reverse()) { // (the best first)
    if (!table[tier] || R() >= table[tier] * k) continue;
    const pool = UNLOCKS.filter((u) => u.tier === tier && (!u.from || (u.from === 'riftborn' && kind === 'boss')));
    if (pool.length) return R.pick(pool).id;
  }
  return null;
}
export function rollRelic(kind, R, k = 1) {
  if (R() >= (CACHES[kind]?.relic || 0) * k) return null;
  const pool = Object.keys(RELICS).filter((id) => (id === 'riftborn-hand' ? kind === 'boss' : true));
  return kind === 'boss' && R() < 0.5 ? 'riftborn-hand' : R.pick(pool);
}
