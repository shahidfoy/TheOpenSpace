// THE GROUND'S DETAIL TEXTURES, painted from code: node scripts/build-detail.mjs [name ...]
// Writes public/textures/detail/*.webp. Nothing here comes from a photo or a scan: every stone, crack and tar line is
// drawn below, in flat tones with hard edges, so up close the streets read as painted and not as a photograph.
//
// Two sets, both read by src/render/osm/shading/detail.js (keep the names and the order in step with it):
//  SURFACES  512 px, tileable: what a material is like up close. Four grey pictures in one, 2 x 2:
//            [slope along x, slope along y / roughness, height]. Slopes: 0.5 is flat.
//  WEAR      1024 px: what years of a street leave on it (cracks, tar, cuts, oil, rubber, covers, paint). Two grey
//            pictures side by side: [tone, 0.5 changes nothing | mask, what that means is up to each one].
// Two of the wear pictures tile (blotches, chips); the others are single marks with clear edges, laid down one by one.
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.join(import.meta.dirname, '../public/textures/detail');
const only = process.argv.slice(2);

// ---------------------------------------------------------------- numbers
const rng = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const ih = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const mod = (a, n) => ((a % n) + n) % n, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// value noise that repeats after `per` cells; x, y in cells
const noise = (x, y, per, s) => {
  const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), H = (p, q) => ih(mod(p, per), mod(q, per), s);
  return mix(mix(H(i, j), H(i + 1, j), u), mix(H(i, j + 1), H(i + 1, j + 1), u), v);
};
const fbm = (u, v, per, s, oct = 4, gain = 0.5) => { let a = 1, t = 0, n = 0; for (let o = 0; o < oct; o++) { t += a * noise(u * per, v * per, per, s + o * 17); n += a; a *= gain; per *= 2; } return t / n; };
// Worley: the nearest and second nearest of one point a cell: [distance 1, distance 2, that point's own number]
const worley = (u, v, per, s, jit = 0.9) => {
  const x = u * per, y = v * per, i = Math.floor(x), j = Math.floor(y); let d1 = 9, d2 = 9, id = 0;
  for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) {
    const ci = mod(i + p, per), cj = mod(j + q, per), dx = i + p + 0.5 + (ih(ci, cj, s) - 0.5) * jit - x, dy = j + q + 0.5 + (ih(ci, cj, s + 1) - 0.5) * jit - y, d = Math.hypot(dx, dy);
    if (d < d1) { d2 = d1; d1 = d; id = ih(ci, cj, s + 2); } else if (d < d2) d2 = d;
  }
  return [d1, d2, id];
};
const field = (n, f) => { const a = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) a[y * n + x] = f((x + 0.5) / n, (y + 0.5) / n, x, y); return a; };
const grey = (a) => Buffer.from(Uint8Array.from(a, (v) => Math.round(clamp(v) * 255)));
// strokes and shapes come as SVG, drawn by sharp: n x n, white on black, 0..1
async function svg(n, body, blur = 0) {
  let im = sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${n}" viewBox="0 0 1000 1000"><rect width="1000" height="1000" fill="#000"/>${body}</svg>`)).greyscale();
  if (blur) im = im.blur(blur);
  const { data, info } = await im.raw().toBuffer({ resolveWithObject: true }), a = new Float32Array(n * n);
  for (let i = 0; i < a.length; i++) a[i] = data[i * info.channels] / 255;
  return a;
}
async function save(name, n, planes, cols, quality) {
  if (only.length && !only.includes(name)) return;
  const im = sharp({ create: { width: n * cols, height: n * Math.ceil(planes.length / cols), channels: 3, background: '#000' } })
    .composite(planes.map((p, i) => ({ input: grey(p), raw: { width: n, height: n, channels: 1 }, left: (i % cols) * n, top: Math.floor(i / cols) * n })));
  const f = path.join(OUT, name + '.webp');
  await sharp(await im.png().toBuffer()).webp({ quality, effort: 6, smartSubsample: true }).toFile(f);
  console.log(name, Math.round(fs.statSync(f).size / 1024) + ' kB');
}

// ---------------------------------------------------------------- the surfaces
// h: the height field (0..1), steep: how steep it is drawn, rough: 0 polished .. 1 dull
async function surface(name, h, steep, rough, quality = 82) {
  const n = 512, sx = new Float32Array(n * n), sy = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const k = y * n + x, r = y * n + mod(x + 1, n), l = y * n + mod(x - 1, n), d = mod(y + 1, n) * n + x, u = mod(y - 1, n) * n + x;
    sx[k] = 0.5 - (h[r] - h[l]) * steep; sy[k] = 0.5 - (h[d] - h[u]) * steep;
  }
  await save(name, n, [sx, sy, rough, h], 2, quality);
}
async function surfaces() {
  fs.mkdirSync(OUT, { recursive: true });
  const N = 512;
  { // ASPHALT, 1.3 m: chippings of three sizes sunk in binder, their tops worn flat, a few pulled out
    const h = field(N, (u, v) => {
      const [a1, a2, id] = worley(u, v, 74, 3), [b1, b2, ib] = worley(u, v, 128, 9), big = id > 0.38;
      const top = big ? ss(0.02, 0.16, a2 - a1) * (0.62 + 0.38 * id) : ss(0.02, 0.2, b2 - b1) * (0.3 + 0.34 * ib);
      const gone = ss(0.965, 0.975, ih(Math.floor(id * 9999), 1, 4)); // a stone pulled out: a pit
      return clamp(top * (1 - gone) * (0.8 + 0.35 * fbm(u, v, 6, 21)));
    });
    await surface('s-asphalt', h, 0.55, field(N, (u, v, x, y) => 0.95 - 0.45 * h[y * N + x]), 72);
  }
  { // CAST CONCRETE, 2.4 m: a trowelled skin, its sweeps, air holes, hair cracks
    const hair = await svg(N, Array.from({ length: 5 }, (_, i) => `<path d="${wander(rng(40 + i), 120 + i * 160, 180 + (i * 311) % 640, 0.9 * i, 260, 14, 0.5)}" stroke="#fff" stroke-width="2.4" fill="none"/>`).join(''));
    const h = field(N, (u, v, x, y) => {
      const sweep = fbm(u + 0.02 * Math.sin(v * 12.566), v, 5, 31, 3), fine = noise(u * 160, v * 160, 160, 33), [d, , id] = worley(u, v, 26, 35, 1);
      const pit = id > 0.84 ? 1 - ss(0.03, 0.05 + (id - 0.84) * 0.5, d) : 0;
      return clamp(0.62 + 0.3 * (sweep - 0.5) + 0.1 * (fine - 0.5) - 0.22 * pit - 0.3 * hair[y * N + x]);
    });
    await surface('s-concrete', h, 0.9, field(N, (u, v) => 0.8 + 0.2 * fbm(u, v, 8, 37)));
  }
  { // SMALL TILE, 0.8 m, 8 x 8: glazed squares a little out of level with one another, dark grout, a chip now and then
    const h = field(N, (u, v) => {
      const x = u * 8, y = v * 8, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, e = Math.min(a, 1 - a, b, 1 - b), r = ih(i, j, 51);
      const chip = r > 0.86 ? ss(0.2, 0.17, Math.hypot(a - (r > 0.93), b - (ih(i, j, 52) > 0.5)) + 0.05 * noise(u * 60, v * 60, 60, 53)) : 0;
      return clamp(ss(0.03, 0.075, e) * (0.72 + 0.12 * r + (ih(i, j, 54) - 0.5) * 0.16 * (a - 0.5) + (ih(i, j, 55) - 0.5) * 0.16 * (b - 0.5)) * (1 - 0.8 * chip));
    });
    await surface('s-tile', h, 0.8, field(N, (u, v, x, y) => (h[y * N + x] > 0.55 ? 0.18 : 0.9)));
  }
  { // BRICK, 0.9 m, 4 long x 12 high in a running bond: rough faces, soft corners, raked mortar
    const h = field(N, (u, v) => {
      const j = Math.floor(v * 12), x = u * 4 + 0.5 * (j & 1), i = mod(Math.floor(x), 4), a = x - Math.floor(x), b = v * 12 - j, e = Math.min(a, 1 - a) * 3, f = Math.min(b, 1 - b), r = ih(i, j, 61);
      const w = 0.05 * (fbm(u, v, 24, 62, 2) - 0.5);
      return clamp(0.18 + ss(0.06, 0.16, Math.min(e, f) + w) * (0.52 + 0.2 * r + 0.24 * (fbm(u, v, 40, 63, 2) - 0.5)));
    });
    await surface('s-brick', h, 0.8, field(N, () => 0.92));
  }
  { // BRUSHED METAL, 0.5 m: the grain runs along x; a few deep scratches across it
    const marks = await svg(N, Array.from({ length: 16 }, (_, i) => { const r = rng(70 + i), x = 80 + r() * 840, y = 80 + r() * 840, a = r() * 6.28, l = 20 + r() * 50; return `<path d="M${x} ${y}L${x + Math.cos(a) * l} ${y + Math.sin(a) * l}" stroke="#fff" stroke-width="1.6"/>`; }).join(''));
    // (cells of its own along each axis: value noise that repeats on the picture's edge both ways)
    const h = field(N, (u, v, x, y) => clamp(0.5 + 0.35 * (streak(u, v, 4, 256, 71) - 0.5) + 0.25 * (streak(u, v, 8, 128, 72) - 0.5) - 0.4 * marks[y * N + x]));
    await surface('s-metal', h, 0.35, field(N, (u, v, x, y) => 0.3 + 0.25 * fbm(u, v, 4, 73) + 0.3 * marks[y * N + x]));
  }
  { // PAVING, 2.4 m, 4 x 4 slabs with a joint on the picture's own edge, so a block of it can be turned any way about.
    // Each slab: a worn arris, a corner gone here and there, one cracked
    // through (the cracks go in the second plane, in place of the roughness, so only some of the blocks laid show theirs)
    const cr = await svg(N, `<path d="M250 90L296 118L330 109L382 160L420 176L500 214" stroke="#fff" stroke-width="5" fill="none"/><path d="M382 160L371 205L388 250" stroke="#fff" stroke-width="4" fill="none"/><path d="M750 660L716 700L722 742L690 790L640 818L596 880L560 890L500 938" stroke="#fff" stroke-width="5" fill="none"/>`);
    const h = field(N, (u, v, x, y) => {
      const X = u * 4, Y = v * 4, i = Math.floor(X), j = Math.floor(Y), a = X - i, b = Y - j, e = Math.min(a, 1 - a, b, 1 - b), r = ih(i, j, 81);
      const nib = 0.012 * (fbm(u, v, 48, 82, 2) - 0.5), corner = r > 0.86 ? ss(0.0, 0.012, Math.abs(a - (ih(i, j, 83) > 0.5)) + Math.abs(b - (ih(i, j, 84) > 0.5)) * (0.6 + r) - 0.1 - 0.14 * ih(i, j, 85) + nib * 5) : 1;
      const [d, , id] = worley(u, v, 64, 86, 1), pit = id > 0.8 ? 1 - ss(0.1, 0.22, d) : 0;
      return clamp(ss(0.008, 0.028, e + nib) * (0.82 + 0.1 * (fbm(u, v, 12, 87) - 0.5) + 0.05 * r - 0.09 * pit - 0.1 * (1 - ss(0.028, 0.06, e))) * mix(0.45, 1, corner));
    });
    await surface('s-paving', h, 0.8, field(N, (u, v, x, y) => 1 - cr[y * N + x]));
  }
}
function streak(u, v, pu, pv, s) {
  const x = u * pu, y = v * pv, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, H = (p, q) => ih(mod(p, pu), mod(q, pv), s);
  return mix(mix(H(i, j), H(i + 1, j), a), mix(H(i, j + 1), H(i + 1, j + 1), a), b);
}

// ---------------------------------------------------------------- strokes
// a line that wanders: from (x, y) heading a for len, in steps, turning by up to `turn` each
function wander(R, x, y, a, len, step, turn) {
  let d = `M${x.toFixed(1)} ${y.toFixed(1)}`, b = a;
  for (let l = 0; l < len; l += step) { b = a + (b - a) * 0.8 + (R() - 0.5) * turn * 2; const s = step * (0.5 + R()); x += Math.cos(b) * s; y += Math.sin(b) * s; d += `L${x.toFixed(1)} ${y.toFixed(1)}`; }
  wander.end = [x, y, b];
  return d;
}
// a crack: it thins as it runs and sends off thinner ones. Returns [path, width] pieces
function crack(R, x, y, a, len, w, depth = 0, out = []) {
  const n = Math.max(3, Math.round(len / 45));
  for (let i = 0; i < n; i++) {
    const t = i / n, k = w * (1 - t * 0.85);
    const d = wander(R, x, y, a, len / n, 9, 0.75);
    out.push([d, k]);
    [x, y] = wander.end; a += (R() - 0.5) * 0.5;
    if (depth < 3 && R() < 0.42) crack(R, x, y, a + (R() < 0.5 ? -1 : 1) * (0.5 + R() * 0.8), len * (1 - t) * (0.3 + 0.4 * R()), k * 0.7, depth + 1, out);
  }
  return out;
}
const draw = (L, grow = 0, min = 1.1) => L.map(([d, w]) => `<path d="${d}" stroke="#fff" stroke-width="${Math.max(min, w + grow).toFixed(2)}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
const shift = (body, dx, dy) => `<g transform="translate(${dx} ${dy})">${body}</g>`;
// (a mark has to be gone before its picture ends)
const rim = (u, v, r0 = 0.4, r1 = 0.485) => 1 - ss(r0, r1, Math.hypot(u - 0.5, v - 0.5));

// ---------------------------------------------------------------- the wear
async function wear() {
  const N = 1024, put = (name, tone, mask, q = 80) => save(name, N, [tone, mask], 2, q);
  const want = (name) => !only.length || only.includes(name);
  if (want('w0-blotch')) { // BLOTCHES (tiles): how a road's colour drifts. Flat washes with a darker rim where each dried, as
    // paint does; the mask: a finer drift, for wear and damp
    const T = [0.36, 0.45, 0.55, 0.66];
    const w = (u, v, s) => fbm(u + 0.09 * (fbm(u, v, 5, s + 5, 3) - 0.5), v + 0.09 * (fbm(u, v, 5, s + 6, 3) - 0.5), 5, s, 5, 0.46);
    const tone = field(N, (u, v) => {
      const f = 0.5 + (w(u, v, 101) - 0.5) * 1.5; let t = 0.24, line = 0;
      T.forEach((q) => { t += 0.13 * ss(q - 0.006, q + 0.006, f); line = Math.max(line, f < q ? 1 - ss(0, 0.016, q - f) : 0); });
      return t - 0.07 * line + 0.05 * (fbm(u, v, 64, 111, 2) - 0.5);
    });
    await put('w0-blotch', tone, field(N, (u, v) => clamp(0.5 + (fbm(u, v, 9, 121, 5, 0.55) - 0.5) * 2.0)), 78);
  }
  if (want('w1-chips')) { // CHIPS (tiles): the field a painted line wears away by. Its level is how much paint is gone: 8% of it
    // lies under 0.08. Flakes with straight broken edges, big ones and small ones, gathered where the coat is thin
    const f = field(N, (u, v) => {
      const uu = u + 0.006 * (fbm(u, v, 40, 131, 2) - 0.5), vv = v + 0.006 * (fbm(u, v, 40, 132, 2) - 0.5);
      const a = worley(uu, vv, 13, 133, 1), b = worley(uu, vv, 34, 136, 1), c = worley(uu, vv, 90, 139, 1);
      return Math.min(a[2] + 0.05 + a[0] * 0.12, b[2] * 0.8 + 0.02 + b[0] * 0.1, c[2] * 0.75) + 0.55 * (fbm(u, v, 4, 141, 3) - 0.35);
    });
    const order = Float32Array.from(f).sort(), rank = (x) => { let lo = 0, hi = order.length; while (lo < hi) { const m = (lo + hi) >> 1; if (order[m] < x) lo = m + 1; else hi = m; } return lo / order.length; };
    // (stretched so that levels 0..0.5, all that is ever asked for, have the whole range)
    await put('w1-chips', Float32Array.from(f, (x) => clamp(rank(x) * 2)), field(N, (u, v) => fbm(u, v, 24, 145, 3)), 88);
  }
  if (want('w2-cracks')) { // A WEB OF CRACKS where the ground under it gave way: plates, closest set in the middle, long arms out of it
    const R = rng(201), L = []; for (let i = 0; i < 7; i++) crack(R, 500 + (R() - 0.5) * 200, 500 + (R() - 0.5) * 200, i * 0.9 + R() * 0.5, 330 + R() * 90, 4.6, 0, L);
    const arms = await svg(N, draw(L)), lip = await svg(N, shift(draw(L), 1.8, 1.8));
    const mid = (u, v) => Math.hypot(u - 0.5, v - 0.5) + 0.22 * (fbm(u, v, 6, 215, 3) - 0.5);
    const at = (u, v) => worley(u + 0.02 * (fbm(u, v, 20, 211, 3) - 0.5), v + 0.02 * (fbm(u, v, 20, 212, 3) - 0.5), 21, 213, 1);
    const pl = field(N, (u, v) => { const [a, b] = at(u, v); return (1 - ss(0.02, 0.05, b - a)) * (1 - ss(0.15, 0.21, mid(u, v))); });
    const pi = field(N, (u, v) => (1 - ss(0.2, 0.205, mid(u, v))) * (0.4 + 0.6 * at(u, v)[2]));
    await put('w2-cracks', field(N, (u, v, x, y) => { const k = y * N + x, d = Math.max(arms[k], pl[k]); return 0.5 + rim(u, v) * (0.09 * lip[k] * (1 - d) - 0.06 * pi[k] - 0.36 * d); }), field(N, (u, v, x, y) => 0.6 * Math.max(arms[y * N + x], pl[y * N + x]) * rim(u, v)), 84);
  }
  if (want('w3-tar')) { // TAR over old cracks: a fat glossy bead with ragged edges, a light line along one side of it
    const R = rng(311), L = []; crack(R, 60, 380, 0.25, 960, 17, 1, L); crack(R, 300, 940, -1.25, 820, 14, 2, L);
    const fat = L.map(([d, w]) => [d, Math.max(9, w)]);
    const t = await svg(N, draw(fat, 0), 0.8), hi = await svg(N, shift(draw(fat, -5), -2.5, -3.5), 1.2);
    const spill = await svg(N, L.filter((_, i) => i % 5 === 1).map(([d]) => { const [x, y] = d.slice(1).split('L')[0].split(' ').map(Number); return `<ellipse cx="${x}" cy="${y}" rx="${10 + R() * 14}" ry="${8 + R() * 8}" fill="#fff"/>`; }).join(''));
    const m = field(N, (u, v, x, y) => { const k = y * N + x; return ss(0.42, 0.58, Math.max(t[k], spill[k]) + 0.5 * (fbm(u, v, 60, 321, 2) - 0.5)) * rim(u, v, 0.45, 0.495); });
    await put('w3-tar', field(N, (u, v, x, y) => { const k = y * N + x; return 0.5 - m[k] * (0.3 - 0.2 * ss(0.5, 0.9, hi[k]) * ss(0.4, 0.6, noise(u * 40, v * 40, 40, 322))); }), m);
  }
  // CUTS where a pipe was laid and the road put back: a newer, darker fill, sealed round the edge in tar, saw lines run
  // past the corners. One a trench with a jog in it, the other two bays side by side, one sunk and patched again
  const cut = async (name, seed, poly, extra = '') => {
    if (!want(name)) return;
    const R = rng(seed), P = poly.split(' ').map((p) => p.split(',').map(Number)), saw = P.map((p, i) => { const q = P[(i + 1) % P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), o = 12 + R() * 22, dx = (q[0] - p[0]) / l * o, dy = (q[1] - p[1]) / l * o; return `<path d="M${p[0] - dx} ${p[1] - dy}L${q[0] + dx} ${q[1] + dy}" stroke="#fff" stroke-width="2.6"/>`; }).join('');
    const inside = await svg(N, `<polygon points="${poly}" fill="#fff"/>`), line = await svg(N, `<polygon points="${poly}" fill="none" stroke="#fff" stroke-width="7.5" stroke-linejoin="round"/>${extra}`, 0.8), sw = await svg(N, saw);
    const seal = field(N, (u, v, x, y) => ss(0.4, 0.6, line[y * N + x] + 0.75 * (fbm(u, v, 48, seed + 3, 3) - 0.5) * line[y * N + x]));
    await put(name, field(N, (u, v, x, y) => { const k = y * N + x, pass = 0.035 * (noise(u * 7, v * 3, 7, seed + 5) > 0.5 ? 1 : -1); return 0.5 - inside[k] * (0.1 + pass + 0.1 * (fbm(u, v, 14, seed + 7) - 0.5)) - 0.2 * seal[k] - 0.16 * sw[k] * (1 - inside[k]); }), field(N, (u, v, x, y) => Math.max(seal[y * N + x], 0.34 * inside[y * N + x])));
  };
  await cut('w4-trench', 401, '80,405 560,405 560,350 920,350 920,530 640,530 640,585 80,585');
  await cut('w5-patch', 503, '215,250 790,250 790,740 215,740', '<path d="M505 250L505 740" stroke="#fff" stroke-width="6"/><path d="M590 395L728 395L728 600L590 600Z" stroke="#fff" stroke-width="6" fill="none"/>');
  if (want('w6-oil')) { // OIL: drips where cars stand waiting, each with a dark heart and a rim, run together in the middle
    const R = rng(601); let a = '', b = '';
    for (let i = 0; i < 46; i++) { const r = Math.pow(R(), 1.7) * 380, t = R() * 6.28, x = 500 + Math.cos(t) * r * 0.62, y = 500 + Math.sin(t) * r, s = 5 + Math.pow(R(), 3) * 78 * (1 - r / 430); a += `<ellipse cx="${x}" cy="${y}" rx="${s}" ry="${s * (0.8 + R() * 0.7)}" fill="#fff"/>`; if (s > 16) b += `<ellipse cx="${x}" cy="${y}" rx="${s * 0.55}" ry="${s * 0.6}" fill="#fff"/>`; }
    const o = await svg(N, a, 3), c = await svg(N, b, 3), n = (u, v) => 0.7 * (fbm(u, v, 18, 611, 4) - 0.5);
    const near = (f) => (u, v, x, y) => f(o[y * N + x] > 0.01 ? o[y * N + x] + n(u, v) : 0) * rim(u, v);
    const m = field(N, near((q) => ss(0.46, 0.54, q))), e = field(N, near((q) => ss(0.36, 0.42, q)));
    await put('w6-oil', field(N, (u, v, x, y) => { const k = y * N + x; return 0.5 - 0.09 * m[k] - 0.1 * ss(0.45, 0.55, c[k] + n(u, v)) * m[k] - 0.05 * (e[k] - m[k]); }), field(N, (u, v, x, y) => m[y * N + x] * (0.35 + 0.65 * ss(0.45, 0.55, c[y * N + x] + n(u, v)))));
  }
  if (want('w7-rubber')) { // RUBBER: somebody left in a hurry. A pair of tracks that swing out and straighten, broken up by the road's grain
    const pair = (d, w) => [-34, 34].map((o) => `<g transform="translate(${o} ${o * 0.35})"><path d="${d}" stroke="#fff" stroke-width="${w}" fill="none"/></g>`).join('');
    const t = await svg(N, pair('M340 60C300 330 380 560 640 690C760 750 860 740 930 720', 22) + pair('M170 330C260 520 300 640 290 900', 17), 1);
    const m = field(N, (u, v, x, y) => t[y * N + x] * ss(0.3, 0.62, noise(u * 7, v * 7, 7, 701) * 0.6 + 0.5 * fbm(u, v, 90, 702, 2)) * rim(u, v, 0.36, 0.49) * (0.72 + 0.28 * (noise((u + v) * 60, (u - v) * 3, 60, 703) > 0.45)));
    await put('w7-rubber', field(N, (u, v, x, y) => 0.5 - 0.19 * m[y * N + x]), m);
  }
  if (want('w8-cover')) { // A MANHOLE COVER, 1 m across the picture, the cover 0.62 m. Every town in Japan casts its own; this one's is ours:
    // orbits round a falling line, contour lines under it (no real town's cover). Mask: 1 iron, 0.5 the tar ring about it
    const g = 'stroke="#fff" fill="none"', C = (r, w) => `<circle cx="500" cy="500" r="${r}" stroke-width="${w}" ${g}/>`;
    const lugs = Array.from({ length: 28 }, (_, i) => `<rect x="486" y="218" width="28" height="20" fill="#fff" transform="rotate(${i * 360 / 28} 500 500)"/>`).join('');
    const orb = [[215, 78], [168, 58], [118, 38]].map(([a, b], i) => `<ellipse cx="500" cy="430" rx="${a}" ry="${b}" stroke-width="${13 - i}" ${g} transform="rotate(-12 500 430)"/>`).join('');
    const con = [0, 1, 2, 3].map((i) => `<path d="M${285 + i * 14} ${590 + i * 34}C380 ${540 + i * 38} 440 ${640 + i * 32} 520 ${592 + i * 36}S650 ${560 + i * 38} ${716 - i * 16} ${600 + i * 34}" stroke-width="11" ${g}/>`).join('');
    const fall = `<path d="M590 262L506 590" stroke="#000" stroke-width="44"/><path d="M590 262L506 590" stroke="#fff" stroke-width="20"/><path d="M462 548L500 622L560 572" stroke="#000" stroke-width="40" fill="none"/><path d="M462 548L500 622L560 572" stroke-width="20" ${g}/><circle cx="694" cy="394" r="20" fill="#fff"/><circle cx="338" cy="452" r="14" fill="#fff"/>`;
    const relief = await svg(N, `<clipPath id="c"><circle cx="500" cy="500" r="238"/></clipPath>${C(292, 12)}${lugs}${C(250, 10)}<g clip-path="url(#c)">${orb}${con}${fall}</g><circle cx="500" cy="752" r="13" fill="#000"/>`, 0.8);
    const ragged = (u, v) => 0.02 * (fbm(u, v, 24, 801, 3) - 0.5);
    await put('w8-cover', field(N, (u, v, x, y) => {
      const k = y * N + x, r = Math.hypot(u - 0.5, v - 0.5), iron = 1 - ss(0.309, 0.312, r), ring = 1 - ss(0.4, 0.404, r + ragged(u, v));
      const lit = relief[mod(y + 4, N) * N + mod(x + 4, N)] - relief[mod(y - 4, N) * N + mod(x - 4, N)];
      const c = 0.27 + 0.13 * relief[k] + 0.12 * lit + 0.05 * (fbm(u, v, 9, 803, 3) - 0.5);
      return iron > 0 ? mix(0.12, c, 1 - ss(0.3, 0.306, r)) : 0.5 - 0.17 * ring;
    }), field(N, (u, v) => { const r = Math.hypot(u - 0.5, v - 0.5); return r < 0.311 ? 1 : 0.5 * (1 - ss(0.4, 0.404, r + ragged(u, v))); }), 88);
  }
  if (want('w9-spray')) { // THE SURVEYORS' SPRAY: arrows, a boxed cross, ticks along a pipe, a level's chevron. Mask: the paint
    const R = rng(901), S = (d, w = 17) => `<path d="${d}" stroke="#fff" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
    const b = S('M190 700L470 660L760 640') + S('M690 590L768 640L700 700') + S('M250 640L262 745') + S('M400 615L412 722') + S('M560 600L568 706') + S('M330 330L520 316L532 482L344 500Z', 15) + S('M360 352L508 466M500 346L372 474', 14) + S('M640 300L672 450L742 326', 19) + S('M628 250L760 238', 14);
    let dots = ''; for (let i = 0; i < 150; i++) dots += `<circle cx="${180 + R() * 620}" cy="${230 + R() * 500}" r="${1 + R() * 2.6}" fill="#fff"/>`;
    const s = await svg(N, b, 4), d = await svg(N, dots);
    await put('w9-spray', field(N, () => 0.5), field(N, (u, v, x, y) => { const k = y * N + x; return clamp(Math.max(s[k] > 0.01 ? ss(0.18, 0.62, s[k] + 0.5 * (fbm(u, v, 110, 911, 2) - 0.5)) : 0, d[k] * 0.8) * (0.55 + 0.6 * ss(0.3, 0.5, fbm(u, v, 30, 912, 2)))); }));
  }
  if (want('w10-tomare')) { // 止まれ, STOP, as a road crew lays it: three signs down the lane, tall so a driver reads them, even strokes
    // square at the ends. Drawn 1.6 m across by 5 m deep (the shader stretches it), top of the picture farthest away
    const K = (d) => `<path d="${d}" stroke="#fff" stroke-width="44" fill="none" stroke-linejoin="round"/>`;
    const tome = K('M505 40L505 276') + K('M505 142L720 142') + K('M335 130L335 276') + K('M225 280L790 280');
    const ma = K('M255 420L760 420') + K('M285 500L735 500') + K('M520 362L520 585C520 645 460 652 400 645C320 632 318 570 400 562C520 552 640 592 740 642');
    const re = K('M365 710L365 975') + K('M215 795L420 795C350 868 290 910 225 940') + K('M365 838C440 780 520 752 575 768C640 790 600 850 592 902C586 958 660 965 790 905');
    await put('w10-tomare', field(N, () => 0.5), await svg(N, tome + ma + re));
  }
}
await surfaces();
await wear();
