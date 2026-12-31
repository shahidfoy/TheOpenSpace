// THE ANIMALS' SKINS, FOUND ONCE. Finding the skin over a cat or the fox (fauna.js, skin) takes seconds and always comes out the
// same, so it was done beforehand (scripts/bake-skins.mjs → public/eden/skins-{high,small}.bin) and is only read in. Without
// the file, or with a shape it doesn't know, the skin is found on the spot as ever: slower, and the same to look at.
// Changed a shape? Run `node scripts/bake-skins.mjs` again (test/skins.test.js says so if it is forgotten).
//
// The file (deflated): a line of JSON [{ k: name and grid, n: points, m: corners, lo, hi }], then for each: the points (16 bits
// over their box, each as its difference from the last, low bytes first), their normals (two bytes, folded on an octahedron),
// and the corners (as differences, 7 bits a byte)
const HAVE = new Map();
export const keyOf = (name, h, n) => `${name}|${h}|${n.join()}`;
export const baked = (name, h, n) => { const k = keyOf(name, h, n), q = HAVE.get(k); if (!q) return null; HAVE.delete(k); return q; }; // (kept no longer than it is wanted: fauna.js keeps what it makes of it)
export async function loadSkins(small, base = import.meta.env?.BASE_URL || '/') {
  try {
    if (typeof DecompressionStream === 'undefined') return;
    const r = await fetch(`${base}eden/skins-${small ? 'small' : 'high'}.bin`); if (!r.ok) return;
    unpack(new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()), HAVE);
  } catch (e) { console.warn('the animals are made on the spot', e); }
}
const fold = (v) => (v > 32767 ? v - 65536 : v);
export function pack(L) { // [{ k, P, N, I }] → Uint8Array
  const head = [], out = [];
  for (const { k, P, N, I } of L) {
    const n = P.length / 3, lo = [9, 9, 9], hi = [-9, -9, -9]; for (let i = 0; i < P.length; i++) { lo[i % 3] = Math.min(lo[i % 3], P[i]); hi[i % 3] = Math.max(hi[i % 3], P[i]); } head.push({ k, n, m: I.length, lo, hi });
    const a = new Uint8Array(n * 6), b = new Uint8Array(n * 2), c = [];
    for (let d = 0; d < 3; d++) { let was = 0; for (let i = 0; i < n; i++) { const q = Math.round((P[i * 3 + d] - lo[d]) / (hi[d] - lo[d]) * 65535), e = (q - was) & 65535; was = q; const z = fold(e) < 0 ? -fold(e) * 2 - 1 : fold(e) * 2; a[d * 2 * n + i] = z & 255; a[(d * 2 + 1) * n + i] = z >> 8; } }
    for (let i = 0; i < n; i++) { const x = N[i * 3], y = N[i * 3 + 1], z = N[i * 3 + 2], s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; let u = x / s, v = y / s; if (z < 0) [u, v] = [(1 - Math.abs(v)) * (u < 0 ? -1 : 1), (1 - Math.abs(u)) * (v < 0 ? -1 : 1)]; b[i] = Math.round((u + 1) * 127.5); b[n + i] = Math.round((v + 1) * 127.5); }
    let was = 0; for (const i of I) { let e = i - was; was = i; e = e < 0 ? -e * 2 - 1 : e * 2; while (e > 127) { c.push((e & 127) | 128); e >>= 7; } c.push(e); }
    out.push(a, b, Uint8Array.from(c));
  }
  const j = new TextEncoder().encode(JSON.stringify(head) + '\n'), all = new Uint8Array(j.length + out.reduce((s, q) => s + q.length, 0)); all.set(j); let at = j.length; for (const q of out) { all.set(q, at); at += q.length; } return all;
}
export function unpack(B, into = new Map()) {
  const end = B.indexOf(10), head = JSON.parse(new TextDecoder().decode(B.subarray(0, end))); let at = end + 1;
  for (const { k, n, m, lo, hi } of head) {
    const P = new Array(n * 3), N = new Float32Array(n * 3), I = new Array(m);
    for (let d = 0; d < 3; d++) { let q = 0; const s = (hi[d] - lo[d]) / 65535; for (let i = 0; i < n; i++) { const z = B[at + d * 2 * n + i] | (B[at + (d * 2 + 1) * n + i] << 8); q = (q + (z & 1 ? -(z + 1) / 2 : z / 2)) & 65535; P[i * 3 + d] = lo[d] + q * s; } } at += n * 6;
    for (let i = 0; i < n; i++) { let u = B[at + i] / 127.5 - 1, v = B[at + n + i] / 127.5 - 1; const z = 1 - Math.abs(u) - Math.abs(v); if (z < 0) [u, v] = [(1 - Math.abs(v)) * (u < 0 ? -1 : 1), (1 - Math.abs(u)) * (v < 0 ? -1 : 1)]; const l = Math.hypot(u, v, z) || 1; N[i * 3] = u / l; N[i * 3 + 1] = v / l; N[i * 3 + 2] = z / l; } at += n * 2;
    let q = 0; for (let i = 0; i < m; i++) { let e = 0, s = 0, b; do { b = B[at++]; e |= (b & 127) << s; s += 7; } while (b & 128); q += e & 1 ? -(e + 1) / 2 : e / 2; I[i] = q; }
    into.set(k, { P, N, I });
  }
  return into;
}
