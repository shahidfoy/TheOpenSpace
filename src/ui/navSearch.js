// FINDING A PLACE AS YOU TYPE, for the bridge's navigation table. Plain text in, a ranked list out: no page, no three.js.
//
//   fold('São Paulo') → 'sao paulo'
//   coords('48.86, 2.35') → { lat, lon } or null      (also 48.86N 2.35E)
//   find(index, 'pari', { near }) → [{ item, mark }]   mark: [from, to] of the name that matched, to pick out
// An item: { name, region, also, rank }. rank lifts the well known ones when two match alike.

export const fold = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ø/g, 'o').replace(/ł/g, 'l').replace(/ʻ|['’.]/g, '').replace(/[^a-z0-9+\-°, ]+/g, ' ').replace(/\s+/g, ' ').trim();

export function coords(q) {
  const m = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*°?\s*([ns])?\s*[, ]\s*(-?\d{1,3}(?:\.\d+)?)\s*°?\s*([ew])?\s*$/i.exec(q);
  if (!m) return null;
  const lat = +m[1] * (/s/i.test(m[2] || '') ? -1 : 1), lon = +m[3] * (/w/i.test(m[4] || '') ? -1 : 1);
  return Math.abs(lat) <= 85 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}

// is b within one slip of the start of a? (a letter missed, added, changed, or two the wrong way round)
export function slip(a, b) {
  if (b.length < 4) return false;
  for (const n of [b.length, b.length - 1, b.length + 1]) {
    const s = a.slice(0, n); if (s.length !== n) continue;
    let i = 0; while (i < n && i < b.length && s[i] === b[i]) i++;
    if (s.slice(i + 1) === b.slice(i + 1) || s.slice(i) === b.slice(i + 1) || s.slice(i + 1) === b.slice(i) || (s[i] === b[i + 1] && s[i + 1] === b[i] && s.slice(i + 2) === b.slice(i + 2))) return true;
  }
  return false;
}

// how well one word asked for fits a text's words: 3 the whole of it, 2 its beginning, 1 nearly, 0 not at all
const fits = (words, w) => { let best = 0; for (const x of words) { if (x === w) return 3; if (x.startsWith(w)) best = Math.max(best, 2); else if (best < 1 && slip(x, w)) best = 1; } return best; };

export function build(items) { return items.map((item, i) => { const n = fold(item.name), r = fold(item.region), a = fold(item.also); return { item, i, n, nw: n.split(/[ ,\-]+/), rw: `${r} ${a}`.split(/[ ,\-]+/).filter(Boolean) }; }); }

export function find(index, query, { most = 40 } = {}) {
  const q = fold(query);
  if (!q) return [];
  const words = q.split(/[ ,]+/).filter(Boolean), out = [];
  for (const e of index) {
    let s = 0, ok = true;
    if (e.n === q) s += 120; else if (e.n.startsWith(q)) s += 80; else if (q.length > 2 && e.n.includes(q)) s += 30;
    for (const w of words) { const a = fits(e.nw, w), b = a > 1 ? 0 : fits(e.rw, w); if (!a && !b) { ok = false; break; } s += Math.max(a ? a * 9 + 8 : 0, b * 5); }
    if (!ok && s < 30) continue;
    out.push([s + (e.item.rank || 0) - e.n.length * 0.05, e]);
  }
  out.sort((x, y) => y[0] - x[0] || x[1].i - y[1].i);
  // the same place under two headings is listed once
  const had = new Set(), L = [];
  for (const [, e] of out) { const k = `${e.n}|${e.item.lat?.toFixed(1)}|${e.item.lon?.toFixed(1)}`; if (had.has(k)) continue; had.add(k); L.push({ item: e.item, mark: mark(e.item.name, words) }); if (L.length >= most) break; }
  return L;
}
function mark(name, words) {
  const n = fold(name); if (n.length !== name.length) return null; // (letters dropped in folding: the places no longer line up)
  for (const w of [words.join(' '), ...words]) { const at = n.split('').findIndex((_, i) => n.startsWith(w, i) && (i === 0 || /[^a-z0-9]/.test(n[i - 1]))); if (at >= 0) return [at, at + w.length]; }
  return null;
}
