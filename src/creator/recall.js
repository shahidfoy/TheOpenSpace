// WHAT WAS WORKED OUT BEFORE: the builder's slow sums over a piece of cloth, kept by everything that went into them. Another colour or
// another hat, and the rest of the outfit takes no time. (every number counts towards the key, whole: a point moved by a hair is another piece)
export const KNOWN = { most: 0, had: new Map(), hits: 0 };
const D = new Float64Array(4096), W = new Uint32Array(D.buffer);
export class Sum {
  constructor(s = '') { this.a = 2166136261; this.b = 5381; this.n = 0; for (let i = 0; i < s.length; i++) this.int(s.charCodeAt(i)); }
  int(x) { this.a = Math.imul(this.a ^ x, 16777619); this.a ^= this.a >>> 15; this.b = (Math.imul(this.b, 1566083941) + x) | 0; this.b ^= this.b >>> 13; return this; }
  num(x) { D[this.n++] = x; if (this.n === D.length) this.flush(); return this; }
  flush() { for (let i = 0, e = this.n * 2; i < e; i++) this.int(W[i]); this.n = 0; return this; }
  points(P) { for (const p of P) { this.num(p.x); this.num(p.y); this.num(p.z); } return this.flush().int(P.length); }
  list(I) { for (let i = 0; i < I.length; i++) this.int(I[i]); return this.int(I.length); }
  get key() { this.flush(); return `${this.a >>> 0}.${this.b >>> 0}`; }
}
// → what make() gives, or gave the last time for this key. (numbers only, and never written to afterwards)
export function recall(key, make) { if (!KNOWN.most) return make(); let r = KNOWN.had.get(key); if (r !== undefined) { KNOWN.had.delete(key); KNOWN.hits++; } else r = make(); KNOWN.had.set(key, r); for (const k of KNOWN.had.keys()) { if (KNOWN.had.size <= KNOWN.most) break; KNOWN.had.delete(k); } return r; }
export const flat = (P) => { const a = new Float64Array(P.length * 3); P.forEach((p, i) => { a[i * 3] = p.x; a[i * 3 + 1] = p.y; a[i * 3 + 2] = p.z; }); return a; };
