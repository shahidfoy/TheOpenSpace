// THE SORTING BENCH in Eden's lab, the puzzle itself (drawn and played in ui/sortBench.js): flasks of coloured layers, four to a
// flask. What is on top of one is poured onto its own colour or into an empty one, as much of it as fits, until every
// colour stands alone. No clock and no score. A level is always the same, and can always be solved.
//
// A flask is a list of colours from the bottom up; colours are numbers, 0 and on.

export const FULL = 4, EMPTIES = 2, MOST = 10, SORT_RD = 2;
const LOOK = 20000; // boards looked at before a way is given up on

export const top = (t) => t[t.length - 1];
// how many layers of one colour lie together at the top
export const run = (t) => { let n = 0; while (n < t.length && t[t.length - 1 - n] === top(t)) n++; return n; };
export const pure = (t) => t.length === FULL && run(t) === FULL;
export const sorted = (T) => T.every((t) => !t.length || pure(t));
// how many layers go from a to b (0: none may)
export const fits = (T, a, b) => (a === b || !T[a]?.length || !T[b] || pure(T[a]) || (T[b].length && top(T[a]) !== top(T[b])) ? 0 : Math.min(run(T[a]), FULL - T[b].length));
const poured = (T, a, b, n) => { const U = T.slice(); U[a] = T[a].slice(0, -n); U[b] = [...T[b], ...T[a].slice(-n)]; return U; };

// the pours worth trying: one empty flask is as good as another, and a flask of one colour gains nothing by moving to one
function pours(T) {
  const out = [], empty = T.findIndex((t) => !t.length);
  T.forEach((t, a) => {
    if (!t.length || pure(t)) return;
    T.forEach((u, b) => { if (!u.length && (b !== empty || run(t) === t.length)) return; const n = fits(T, a, b); if (n) out.push([a, b, n]); });
  });
  return out;
}
const blocks = (T) => { let n = 0; for (const t of T) for (let i = 0; i < t.length; i++) if (!i || t[i] !== t[i - 1]) n++; return n; };
const keyOf = (T) => T.map((t) => t.join('.')).sort().join('|');

// a way to the end: [[from, to], …], or null if there is none (or none was found in time). The boards with the fewest loose
// pieces are looked at first, so it is short, if not always the shortest
export function solve(T) {
  const seen = new Set([keyOf(T)]), heap = [], rank = (q) => q.g + 2 * blocks(q.T); let low = 0;
  const put = (q) => { const r = rank(q); (heap[r] ||= []).push(q); low = Math.min(low, r); };
  put({ T, g: 0, from: null }); low = rank({ T, g: 0 });
  for (let i = 0; i < LOOK; i++) {
    while (low < heap.length && !heap[low]?.length) low++;
    const q = heap[low]?.pop(); if (!q) return null;
    if (sorted(q.T)) { const way = []; for (let p = q; p.from; p = p.from) way.unshift(p.move); return way; }
    for (const [a, b, n] of pours(q.T)) { const U = poured(q.T, a, b, n), k = keyOf(U); if (!seen.has(k)) { seen.add(k); put({ T: U, g: q.g + 1, from: q, move: [a, b] }); } }
  }
  return null;
}

// three colours at first, one more every second level; once there are ten, easier ones come in between
export const coloursAt = (level) => (level <= 15 ? Math.min(MOST, 3 + ((level - 1) >> 1)) : 7 + ((level * 3) % 4));
const random = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export function board(level) {
  const n = coloursAt(level);
  for (let go = 0; ; go++) {
    const rnd = random(level * 7919 + go * 104729), L = Array.from({ length: n * FULL }, (_, i) => (i / FULL) | 0);
    for (let i = L.length - 1; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; [L[i], L[j]] = [L[j], L[i]]; }
    const T = Array.from({ length: n + EMPTIES }, (_, i) => L.slice(i * FULL, (i + 1) * FULL));
    if (!T.some(pure) && solve(T)) return T;
  }
}

// a kept board is only trusted if it holds just what its level does
function whole(T, level) {
  const n = coloursAt(level), count = Array(n).fill(0);
  if (!Array.isArray(T) || T.length < n + EMPTIES || T.length > n + EMPTIES + 1) return false;
  for (const t of T) { if (!Array.isArray(t) || t.length > FULL) return false; for (const c of t) { if (!(c in count)) return false; count[c]++; } }
  return count.every((x) => x === FULL);
}

// one player's bench. keep: what save() gave the last time
export class Sorting {
  constructor(keep = null) {
    const level = Number.isInteger(keep?.level) && keep.level > 0 ? keep.level : 1;
    this.open(level, whole(keep?.T, level) ? keep.T.map((t) => t.slice()) : null);
  }
  open(level, T = null) { this.level = level; this.T = T || board(level); this.past = []; this.way = null; }
  save() { return { level: this.level, T: this.T }; }
  get done() { return sorted(this.T); }
  get spared() { return this.T.length > coloursAt(this.level) + EMPTIES; }
  // nothing left to pour that would change anything
  get stuck() { return !this.done && !pours(this.T).length; }
  // → how many layers went over
  pour(a, b) {
    const n = fits(this.T, a, b); if (!n) return 0;
    this.past.push(this.T); this.T = poured(this.T, a, b, n);
    const w = this.way?.[0]; this.way = w && w[0] === a && w[1] === b ? this.way.slice(1) : null; // (still on the way shown before)
    return n;
  }
  undo() { if (!this.past.length) return false; this.T = this.past.pop(); this.way = null; return true; }
  restart() { this.open(this.level); }
  next() { this.open(this.level + 1); }
  // one more empty flask, once a level
  spare() { if (this.spared) return false; this.past = this.past.map((T) => [...T, []]); this.T = [...this.T, []]; this.way = null; return true; }
  // the next pour on a way to the end, or null when there is none from here
  hint() { this.way ||= solve(this.T); return this.way?.[0] || null; }
}
