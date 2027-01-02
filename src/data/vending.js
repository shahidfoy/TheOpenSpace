// WHAT THE VENDING MACHINES SELL, and what it does for you. Every machine in the world is one of three kinds: drinks (the
// streets, the stations, the arcades), snacks and Mythics cards (the arcades; snacks at Shinagawa too). Plain data and sums.
// A buy either acts at once (heal: health; dashes: all back; ult: of the ultimate's charge) or for a while (T seconds):
// run, power, charge, haste: so much more; armor: so much less damage taken; regen: health a second.
export const KINDS = {
  drinks: { name: 'Drinks machine', kicker: 'つめた〜い ・ あったか〜い', act: 'DRINKS', goods: ['apple', 'water', 'soda', 'beer', 'coffee', 'tea'] },
  snacks: { name: 'Snack machine', kicker: 'おかし ・ 軽食', act: 'SNACKS', goods: ['onigiri', 'melonpan', 'choco', 'crisps'] },
  cards: { name: 'Mythics', kicker: 'ミシックカード', act: 'MYTHICS', goods: [] },
};
export const GOODS = {
  apple: { name: 'Apple juice', jp: 'りんごジュース', price: 12, a: '#e2483a', b: '#ffd98a', heal: 45, line: '+45 health' },
  water: { name: 'Water', jp: '天然水', price: 6, a: '#3aa6e8', b: '#dff4ff', dashes: true, haste: 0.6, T: 90, line: 'Dashes back now, and 60% sooner for 90 s' },
  soda: { name: 'Soda', jp: 'ソーダ', price: 12, a: '#19b59b', b: '#d9fff2', run: 0.18, T: 60, line: 'Run 18% faster for 60 s' },
  beer: { name: 'Beer', jp: '生ビール', price: 18, a: '#e0a021', b: '#fff6df', armor: 0.3, T: 60, line: '30% less damage for 60 s' },
  coffee: { name: 'Coffee', jp: 'ブラック珈琲', price: 14, a: '#5b3623', b: '#e7c9a0', ult: 0.5, line: 'Half of the ultimate, at once' },
  tea: { name: 'Green tea', jp: '緑茶', price: 10, a: '#4f8f3a', b: '#e4f3c4', regen: 2.5, T: 40, line: '100 health over 40 s' },
  onigiri: { name: 'Rice ball', jp: 'おにぎり', price: 16, a: '#22272b', b: '#ffffff', heal: 75, line: '+75 health' },
  melonpan: { name: 'Melon bread', jp: 'メロンパン', price: 14, a: '#9cc24a', b: '#fff2c9', heal: 25, regen: 1.5, T: 40, line: '+25 health, and 60 more over 40 s' },
  choco: { name: 'Chocolate', jp: 'チョコレート', price: 16, a: '#6a3b2a', b: '#f3c34b', power: 0.25, T: 60, line: 'Hit 25% harder for 60 s' },
  crisps: { name: 'Crisps', jp: 'ポテトチップス', price: 12, a: '#f08a2c', b: '#fff0a8', charge: 0.6, T: 90, line: 'The ultimate charges 60% faster for 90 s' },
};
// THE MYTHICS CARDS: twelve to collect, a surprise each time. One you have already gains a star, three at most. What you find is
// yours for good, but only the cards in your SLOTS do anything. A save keeps cards: { id: stars }, holo: { id: 1 } and deck: the
// ids in the slots, null for an empty one. Three at the top are worth a drink or two
export const PACK = 60, TOP = 3, SLOTS = 3;
// one pull in ten is holographic: your copy of that card shines from then on, and is so much stronger
export const SHINE = 0.1, HOLO = 0.25;
// how RARE a card is: how often a pull is of that level (odds), and how many times as strong as a common one it is
export const RARITY = [{ name: 'Common', odds: 0.5, times: 1 }, { name: 'Rare', odds: 0.3, times: 1.25 }, { name: 'Epic', odds: 0.15, times: 1.5 }, { name: 'Mythic', odds: 0.05, times: 1.75 }];
export const STATS = ['run', 'armor', 'power', 'haste', 'charge', 'regen'];
// (the numbers here are a common card's, for one star; its rarity is reckoned in below)
export const CARDS = [
  { id: 'sprint', tier: 3, who: 'The Dawn Flame', say: 'A thousand deaths, and still it comes back with the sun.', name: 'Phoenix', jp: '鳳凰', run: 0.02, line: 'run' },
  { id: 'stairs', tier: 0, who: 'Hound of the Rift', say: 'You hear the glass first. Then you hear it stop.', name: 'Shadling', jp: '影の猟犬', run: 0.02, line: 'run' },
  { id: 'horse', tier: 0, who: 'The Walking Wall', say: 'Hit it. Everyone does, once.', name: 'Ravager', jp: '破城の巨人', armor: 0.04, line: 'guard' },
  { id: 'falls', tier: 2, who: 'Guardian of the East', say: 'Every river remembers being a dragon.', name: 'Azure Dragon', jp: '青龍', armor: 0.04, line: 'guard' },
  { id: 'cuts', tier: 1, who: 'God of Storms', say: 'Eight heads. He brought one sword, and patience.', name: 'Susanoo', jp: '須佐之男', power: 0.04, line: 'power' },
  { id: 'straw', tier: 2, who: 'Goddess of Thunder', say: 'You see the light. Then she lets you hear it.', name: 'Raijin', jp: '雷神', power: 0.04, line: 'power' },
  { id: 'step', tier: 0, who: 'The Two-Tailed Shadow', say: 'By the time you see her, she has already left.', name: 'Nekomata', jp: '猫又', haste: 0.08, line: 'dash' },
  { id: 'rope', tier: 1, who: 'Reaper of Lost Minutes', say: 'It was behind you a moment ago. It still is.', name: 'Stalker', jp: '刻の死神', haste: 0.08, line: 'dash' },
  { id: 'breath', tier: 2, who: 'The Hour Without Hands', say: 'Every clock stops for it. None of them start again.', name: 'The Riftborn', jp: '裂け目の王', charge: 0.08, line: 'ultimate' },
  { id: 'moon', tier: 3, who: 'Fox of the Night Garden', say: 'Nine tails, and a sky in every one.', name: 'Ember', jp: '九尾の狐', charge: 0.08, line: 'ultimate' },
  { id: 'sleep', tier: 0, who: 'Shepherd of Sleep', say: 'Count her, and she will count you back.', name: 'Dream Ram', jp: '夢羊', regen: 0.3, line: 'health' },
  { id: 'bath', tier: 1, who: 'The Sleeping Island', say: 'They built a shrine on its back. It has not noticed yet.', name: 'Genbu', jp: '玄武', regen: 0.3, line: 'health' },
].map((c) => { const k = STATS.find((q) => c[q]); return { ...c, [k]: c[k] * RARITY[c.tier].times }; });
// the six schools, two cards to each (any card comes in any pack): its name, its sign, its colour, deep and bright
export const SCHOOLS = { run: ['Speed', '走', '#0f7a55', '#2fd08a'], armor: ['Guard', '守', '#1d4fa8', '#5aa9ff'], power: ['Power', '力', '#a8281c', '#ff5a4a'], haste: ['Shadow', '影', '#5a2ab0', '#b07bff'], charge: ['Spirit', '気', '#a86a08', '#ffc23a'], regen: ['Life', '癒', '#b03a6c', '#ff8fbc'] };
const level = (own, id) => Math.max(0, Math.min(TOP, Math.floor(+own?.[id] || 0)));
const CARD = Object.fromEntries(CARDS.map((c) => [c.id, c])), schoolOf = (c) => STATS.find((k) => c[k]);
export const CARD_IDS = new Set(Object.keys(CARD));
// (a star is a copy, and a copy is in the save or, as an NFT, in the wallet connected to the game: data/vault.js. Both count)
export const localOf = (s, id) => level(s?.cards, id);
export const starsOf = (s, id) => { const H = s?.vault?.has?.[id]; return H ? Math.min(TOP, localOf(s, id) + H[0] + H[1]) : localOf(s, id); };
export const isHolo = (s, id) => !!((s?.holo?.[id] && localOf(s, id)) || s?.vault?.has?.[id]?.[1]);
const worth = (s, id) => starsOf(s, id) * (isHolo(s, id) ? 1 + HOLO : 1); // (in stars)
// the cards in the slots: always SLOTS long, only cards you have, none twice. A save from before there were slots gets its best
// ones put in, of different schools where it can
export function deckOf(s) {
  if (!Array.isArray(s?.deck)) {
    const own = CARDS.filter((c) => starsOf(s, c.id)).sort((a, b) => worth(s, b.id) * RARITY[b.tier].times - worth(s, a.id) * RARITY[a.tier].times), best = []; if (!own.length) return Array(SLOTS).fill(null);
    for (const other of [true, false]) for (const c of own) if (best.length < SLOTS && !best.includes(c) && !(other && best.some((q) => schoolOf(q) === schoolOf(c)))) best.push(c);
    s.deck = best.map((c) => c.id);
  }
  const D = s.deck; if (D.length !== SLOTS) { D.length = Math.min(D.length, SLOTS); while (D.length < SLOTS) D.push(null); }
  for (let i = 0; i < SLOTS; i++) if (D[i] !== null && (!CARD[D[i]] || !starsOf(s, D[i]) || D.indexOf(D[i]) < i)) D[i] = null;
  return D;
}
// a card into a slot (the first empty one, unless you say which; one already in a slot changes places). → false: no room, or not yours
export function equip(s, id, slot = -1) {
  if (!CARD[id] || !starsOf(s, id)) return false; const D = deckOf(s), at = D.indexOf(id); if (slot < 0) { if (at >= 0) return true; slot = D.indexOf(null); } if (!(slot >= 0 && slot < SLOTS)) return false;
  if (at >= 0) D[at] = D[slot]; D[slot] = id; return true;
}
export function unequip(s, id) { const D = deckOf(s), at = D.indexOf(id); if (at < 0) return false; D[at] = null; return true; }
export const complete = (s) => CARDS.every((c) => starsOf(s, c.id) >= TOP && isHolo(s, c.id));
const open = (s, c) => starsOf(s, c.id) < TOP || !isHolo(s, c.id);
// how likely each level of RARITY is now: one with nothing left in it gives its share to the rest, so that no pull is for nothing
export function odds(s) { const O = RARITY.map((r, i) => (CARDS.some((c) => c.tier === i && open(s, c)) ? r.odds : 0)), a = O.reduce((x, y) => x + y, 0); return O.map((x) => (a ? x / a : 0)); }
// a card out of the machine, into the save s: { card, level, holo: it shines, shone: only since now, slot: where it went by itself, -1 if
// nowhere, from: what it gave before, if you had it }, or null when there is nothing left to find. First how rare it is, then which of
// those. (Among them one you lack is as likely as three you have, and one at the top that does not shine yet comes back only to do so)
export function draw(s, rnd = Math.random) {
  const O = odds(s); let t = 0, q = rnd(); while (t < 3 && (q -= O[t]) >= 0) t++; while (t && !O[t]) t--; while (t < 3 && !O[t]) t++;
  const L = CARDS.filter((c) => c.tier === t && open(s, c)), w = L.map((c) => { const n = starsOf(s, c.id); return n >= TOP ? 0.5 : n ? 1 : 3; }); let r = rnd() * w.reduce((a, b) => a + b, 0), i = 0;
  if (!L.length) return null;
  while (i < L.length - 1 && (r -= w[i]) >= 0) i++;
  const { id } = L[i], was = starsOf(s, id), old = isHolo(s, id), shone = !isHolo(s, id) && (was >= TOP || rnd() < SHINE); deckOf(s); if (was < TOP || !localOf(s, id)) (s.cards ||= {})[id] = localOf(s, id) + 1; if (shone) (s.holo ||= {})[id] = 1;
  if (!was) equip(s, id); return { card: L[i], level: starsOf(s, id), holo: isHolo(s, id), shone, isNew: !was, from: was && cardText(L[i], was, old), slot: was ? -1 : deckOf(s).indexOf(id) };
}
const SAYS = { run: 'running speed', armor: 'damage taken', power: 'damage', haste: 'dash recovery', charge: 'ultimate charge' };
export const statText = (k, v) => (k === 'regen' ? `+${v.toFixed(2)} health a second` : `${k === 'armor' ? '−' : '+'}${+(v * 100).toFixed(1)}% ${SAYS[k]}`);
export const cardText = (c, n, holo) => { const k = schoolOf(c); return statText(k, c[k] * Math.max(1, n) * (holo ? 1 + HOLO : 1)); };
// what the slots give, all together: [[stat, how much]]
export const deckSum = (s) => STATS.map((k) => [k, deckOf(s).reduce((v, id) => v + (id && CARD[id][k] ? CARD[id][k] * worth(s, id) : 0), 0)]).filter(([, v]) => v > 0);

// WHAT IS IN YOU just now. save(): the save, for the cards in its slots
export class Boosts {
  constructor(save = () => null) { this.save = save; this.on = []; }
  // id of GOODS. to: what acts at once: { heal(n), dashes(), ult(n) }
  take(id, to = {}) {
    const G = GOODS[id]; if (!G) return false;
    if (G.heal) to.heal?.(G.heal); if (G.dashes) to.dashes?.(); if (G.ult) to.ult?.(G.ult);
    if (G.T) { const b = this.on.find((q) => q.id === id); if (b) b.t = G.T; else this.on.push({ id, t: G.T, T: G.T }); } // (another of the same: its time again, not twice as strong)
    return true;
  }
  update(dt) { for (let i = this.on.length - 1; i >= 0; i--) if ((this.on[i].t -= dt) <= 0) this.on.splice(i, 1); }
  // how much of one of STATS: the drinks' and the equipped cards' together
  of(k) { let v = 0; for (const b of this.on) v += GOODS[b.id][k] || 0; const s = this.save(); if (s) for (const id of deckOf(s)) if (id && CARD[id][k]) v += CARD[id][k] * worth(s, id); return v; }
}

// the machine you stand at: one of L ({ x, y, z, ry: the way it faces, kind }) whose front you are before, or null
export function machineAt(L, P, reach = 1.45) {
  let best = null, bd = reach;
  for (const m of L) { if (Math.abs(m.y - P.y) > 1) continue; const x = P.x - m.x, z = P.z - m.z, s = Math.sin(m.ry), c = Math.cos(m.ry), f = x * s + z * c, a = Math.abs(x * c - z * s), d = Math.hypot(Math.max(0, f - 0.4), a); if (f > -0.3 && a < 0.8 && d < bd) { bd = d; best = m; } }
  return best;
}
