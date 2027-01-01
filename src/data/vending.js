// WHAT THE VENDING MACHINES SELL, and what it does for you. Every machine in the world is one of three kinds: drinks (the
// streets, the stations, the arcades), snacks and training cards (the arcades; snacks at Shinagawa too). Plain data and sums.
// A buy either acts at once (heal: health; dashes: all back; ult: of the ultimate's charge) or for a while (T seconds):
// run, power, charge, haste: so much more; armor: so much less damage taken; regen: health a second.
export const KINDS = {
  drinks: { name: 'Drinks machine', kicker: 'つめた〜い ・ あったか〜い', act: 'DRINKS', goods: ['apple', 'water', 'soda', 'beer', 'coffee', 'tea'] },
  snacks: { name: 'Snack machine', kicker: 'おかし ・ 軽食', act: 'SNACKS', goods: ['onigiri', 'melonpan', 'choco', 'crisps'] },
  cards: { name: 'Training cards', kicker: 'トレーニングカード', act: 'TRAINING CARDS', goods: [] },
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
// THE TRAINING CARDS: twelve to collect, a surprise each time. One you have already goes up a level, three at most, and what
// it gives is for good. Small: all of them at the top are about one drink's worth
export const PACK = 60, TOP = 3;
export const CARDS = [
  { id: 'sprint', name: 'Morning Run', jp: '朝ラン', run: 0.01, line: 'run' }, { id: 'stairs', name: 'Station Stairs', jp: '駅の階段', run: 0.01, line: 'run' },
  { id: 'horse', name: 'Horse Stance', jp: '騎馬立ち', armor: 0.02, line: 'guard' }, { id: 'falls', name: 'Waterfall', jp: '滝行', armor: 0.02, line: 'guard' },
  { id: 'cuts', name: 'Thousand Cuts', jp: '千本素振り', power: 0.02, line: 'power' }, { id: 'straw', name: 'Straw Post', jp: '巻藁', power: 0.02, line: 'power' },
  { id: 'step', name: 'Shadow Step', jp: '影踏み', haste: 0.04, line: 'dash' }, { id: 'rope', name: 'Jump Rope', jp: '縄跳び', haste: 0.04, line: 'dash' },
  { id: 'breath', name: 'Long Breath', jp: '呼吸法', charge: 0.04, line: 'ultimate' }, { id: 'moon', name: 'Moon Gazing', jp: '月見', charge: 0.04, line: 'ultimate' },
  { id: 'sleep', name: 'Early Night', jp: '早寝', regen: 0.15, line: 'health' }, { id: 'bath', name: 'Hot Spring', jp: '温泉', regen: 0.15, line: 'health' },
];
export const STATS = ['run', 'armor', 'power', 'haste', 'charge', 'regen'];
const level = (own, id) => Math.max(0, Math.min(TOP, Math.floor(+own?.[id] || 0)));
// a card out of the machine: { card, level } or null when every one is at the top. own: { id: level }, added to. (One you
// lack is as likely as three you have: the last of them is no long wait)
export function draw(own, rnd = Math.random) {
  const L = CARDS.filter((c) => level(own, c.id) < TOP), w = L.map((c) => (level(own, c.id) ? 1 : 3)); let r = rnd() * w.reduce((a, b) => a + b, 0), i = 0;
  if (!L.length) return null;
  while (i < L.length - 1 && (r -= w[i]) >= 0) i++;
  const card = L[i]; own[card.id] = level(own, card.id) + 1; return { card, level: own[card.id] };
}
export const cardText = (c, n) => { const k = STATS.find((s) => c[s]), v = c[k] * Math.max(1, n); return k === 'regen' ? `+${v.toFixed(2)} health a second` : `${k === 'armor' ? '−' : '+'}${Math.round(v * 100)}% ${{ run: 'running speed', armor: 'damage taken', power: 'damage', haste: 'dash recovery', charge: 'ultimate charge' }[k]}`; };

// WHAT IS IN YOU just now. own(): the cards you have
export class Boosts {
  constructor(own = () => null) { this.own = own; this.on = []; }
  // id of GOODS. to: what acts at once: { heal(n), dashes(), ult(n) }
  take(id, to = {}) {
    const G = GOODS[id]; if (!G) return false;
    if (G.heal) to.heal?.(G.heal); if (G.dashes) to.dashes?.(); if (G.ult) to.ult?.(G.ult);
    if (G.T) { const b = this.on.find((q) => q.id === id); if (b) b.t = G.T; else this.on.push({ id, t: G.T, T: G.T }); } // (another of the same: its time again, not twice as strong)
    return true;
  }
  update(dt) { for (let i = this.on.length - 1; i >= 0; i--) if ((this.on[i].t -= dt) <= 0) this.on.splice(i, 1); }
  // how much of one of STATS: the drinks' and the cards' together
  of(k) { let v = 0; for (const b of this.on) v += GOODS[b.id][k] || 0; const own = this.own(); if (own) for (const c of CARDS) if (c[k]) v += c[k] * level(own, c.id); return v; }
}

// the machine you stand at: one of L ({ x, y, z, ry: the way it faces, kind }) whose front you are before, or null
export function machineAt(L, P, reach = 1.45) {
  let best = null, bd = reach;
  for (const m of L) { if (Math.abs(m.y - P.y) > 1) continue; const x = P.x - m.x, z = P.z - m.z, s = Math.sin(m.ry), c = Math.cos(m.ry), f = x * s + z * c, a = Math.abs(x * c - z * s), d = Math.hypot(Math.max(0, f - 0.4), a); if (f > -0.3 && a < 0.8 && d < bd) { bd = d; best = m; } }
  return best;
}
