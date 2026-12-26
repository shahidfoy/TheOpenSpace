// PICTURES WORKED OUT, NOT DRAWN: the hulls' plating and the foam on the water, a pixel at a time. Nothing but numbers in
// here (no three.js), so that a worker can do it (bootWorker.js): done on the page they held it up for three quarters of
// a second before it could show anything.

// Procedural PBR texture set, generated once at boot (no texture downloads).
// Blender exports box-projected UVs (metres / 4), so one tile covers ~4 m of hull.
export const N = 512;

function rand(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// Tileable value noise on an N x N grid with period p cells.
function tileNoise(r, p) {
  const g = new Float32Array(p * p).map(() => r());
  const out = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const fx = (x / N) * p, fy = (y / N) * p;
    const ix = Math.floor(fx), iy = Math.floor(fy);
    const tx = fx - ix, ty = fy - iy;
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const a = g[(iy % p) * p + (ix % p)], b = g[(iy % p) * p + ((ix + 1) % p)];
    const c = g[((iy + 1) % p) * p + (ix % p)], d = g[((iy + 1) % p) * p + ((ix + 1) % p)];
    out[y * N + x] = a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  }
  return out;
}
function fbm(r, base, oct = 4) {
  const out = new Float32Array(N * N);
  let amp = 0.5, tot = 0;
  for (let o = 0; o < oct; o++) {
    const n = tileNoise(r, base << o);
    for (let i = 0; i < out.length; i++) out[i] += n[i] * amp;
    tot += amp;
    amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}

const idx = (x, y) => (((y % N) + N) % N) * N + (((x % N) + N) % N);

// Hull plating: recursive panel split, seams, rivets, vents, grime and scratches.
function hullLayers(seed, opts = {}) {
  const r = rand(seed);
  const H = new Float32Array(N * N).fill(0.5);
  const A = new Float32Array(N * N).fill(1); // albedo multiplier
  const R = new Float32Array(N * N).fill(0.5); // roughness
  const M = new Float32Array(N * N).fill(1); // metalness multiplier
  const leaves = [];
  (function split(x, y, w, h, d) {
    const can = w > 48 || h > 48;
    if (d > 6 || !can || (d > 2 && r() < 0.18)) return leaves.push([x, y, w, h]);
    if ((w > h && r() < 0.8) || h <= 48) {
      const s = Math.round((0.3 + r() * 0.4) * w / 8) * 8 || w / 2;
      split(x, y, s, h, d + 1); split(x + s, y, w - s, h, d + 1);
    } else {
      const s = Math.round((0.3 + r() * 0.4) * h / 8) * 8 || h / 2;
      split(x, y, w, s, d + 1); split(x, y + s, w, h - s, d + 1);
    }
  })(0, 0, N, N, 0);

  for (const [x, y, w, h] of leaves) {
    const dh = (r() - 0.5) * 0.08, ta = 0.9 + r() * 0.12, tr = (r() - 0.5) * 0.18;
    const vent = w * h < 6000 && r() < 0.25, plate = r() < 0.12;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const k = idx(x + i, y + j);
      H[k] += dh;
      A[k] *= ta;
      R[k] += tr;
      if (vent && i > 4 && i < w - 4 && j > 4 && j < h - 4 && (j % 6) < 3) { H[k] -= 0.12; A[k] *= 0.55; }
      if (plate && i > 3 && i < w - 3 && j > 3 && j < h - 3) H[k] += 0.05;
    }
    // seams (darker grooves along the leaf border)
    for (let i = 0; i < w; i++) for (const yy of [y, y + 1]) { const k = idx(x + i, yy); H[k] = 0.3; A[k] *= 0.6; R[k] += 0.1; }
    for (let j = 0; j < h; j++) for (const xx of [x, x + 1]) { const k = idx(xx, y + j); H[k] = 0.3; A[k] *= 0.6; R[k] += 0.1; }
    // rivets
    if (r() < 0.45) {
      for (let i = 6; i < w - 4; i += 10) for (const yy of [y + 5, y + h - 5]) {
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) H[idx(x + i + a, yy + b)] += a * a + b * b > 1 ? 0.08 : 0.16;
      }
    }
  }
  const grime = fbm(r, 4, 5), streak = fbm(r, 2, 3);
  for (let i = 0; i < N * N; i++) {
    const gm = Math.max(0, grime[i] - 0.45) * 2.2;
    const y = (i / N) | 0;
    const st = Math.max(0, streak[(i % N) + ((y >> 3) % 8) * N] - 0.55) * 1.2;
    A[i] *= 1 - (gm * 0.35 + st * 0.2) * (opts.dirt ?? 1);
    R[i] += gm * 0.25;
  }
  // scratches / chips
  const chips = opts.chips ? fbm(r, 16, 3) : null;
  for (let s = 0; s < 160; s++) {
    let x = r() * N, y = r() * N;
    const a = r() * Math.PI * 2, len = 6 + r() * 30;
    for (let t = 0; t < len; t++) {
      const k = idx(Math.round(x), Math.round(y));
      R[k] -= 0.25; A[k] *= 1.15;
      x += Math.cos(a); y += Math.sin(a);
    }
  }
  if (chips) {
    for (let i = 0; i < N * N; i++) {
      // worn paint: chips appear along panel seams and in noisy patches
      const c = chips[i] > 0.66 + (opts.chips === 'light' ? 0.06 : 0) ? 1 : 0;
      if (c) { A[i] = 0.45; M[i] = 1; R[i] = 0.35; H[i] -= 0.03; } else M[i] = 0.15;
    }
  }
  return { H, A, R, M };
}

function normalFrom(H, strength) {
  const d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (H[idx(x + 1, y)] - H[idx(x - 1, y)]) * strength;
    const dy = (H[idx(x, y + 1)] - H[idx(x, y - 1)]) * strength;
    const l = Math.hypot(dx, dy, 1), k = (y * N + x) * 4;
    d[k] = (-dx / l * 0.5 + 0.5) * 255;
    d[k + 1] = (-dy / l * 0.5 + 0.5) * 255;
    d[k + 2] = (1 / l * 0.5 + 0.5) * 255;
    d[k + 3] = 255;
  }
  return d;
}

function pack(L, rough0, rough1) {
  const albedo = new Uint8Array(N * N * 4), orm = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) {
    const a = Math.min(1, Math.max(0, L.A[i])) * 255;
    albedo.set([a, a, a, 255], i * 4);
    const ro = Math.min(1, Math.max(0, rough0 + (L.R[i] - 0.5) * (rough1 - rough0) * 2));
    orm.set([255, ro * 255, Math.min(1, L.M[i]) * 255, 255], i * 4);
  }
  return { map: albedo, orm };
}

// Metallic-flake normals for automotive paint: tiny randomly tilted facets under a smooth clearcoat.
function flakeNormal() {
  const d = new Uint8Array(N * N * 4), r = rand(91);
  for (let i = 0; i < N * N; i++) {
    const x = (r() - 0.5) * 0.9, y = (r() - 0.5) * 0.9, z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
    d.set([(x * 0.5 + 0.5) * 255, (y * 0.5 + 0.5) * 255, (z * 0.5 + 0.5) * 255, 255], i * 4);
  }
  return d;
}

// FOAM, as a tile that repeats: a lace of bubbles (the walls between scattered points, at three sizes), brighter where
// the net is thick. 0 open water .. 1 the thickest strands, spread evenly so a cover of 30 % whitens about 30 %
export function foamMap(n) {
  let s = 99;
  const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const H = new Float32Array(n * n);
  for (const [g, w] of [[9, 1], [21, 0.7], [47, 0.4]]) {
    const P = new Float32Array(g * g * 2);
    for (let i = 0; i < P.length; i++) P[i] = R();
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const fx = (x / n) * g, fy = (y / n) * g, cx = Math.floor(fx), cy = Math.floor(fy);
      let d1 = 9, d2 = 9;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const k = (((cy + j + g) % g) * g + ((cx + i + g) % g)) * 2, dx = cx + i + P[k] - fx, dy = cy + j + P[k + 1] - fy, d = Math.hypot(dx, dy);
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
      }
      H[y * n + x] += w * Math.exp(-(d2 - d1) * 5.5);
    }
  }
  // spread evenly over 0..1 by rank
  const order = Float32Array.from(H).sort(), out = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    let lo = 0, hi = n * n - 1; const v = H[i];
    while (lo < hi) { const m = (lo + hi) >> 1; if (order[m] < v) lo = m + 1; else hi = m; }
    out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = Math.round((lo / (n * n)) * 255); out[i * 4 + 3] = 255;
  }
  return out;
}

// all of the hulls' maps, by name
export function hullMaps() {
  const hull = hullLayers(1), paint = hullLayers(2, { chips: true, dirt: 0.8 }), light = hullLayers(3, { chips: 'light', dirt: 0.6 });
  const h = pack(hull, 0.38, 0.75), p = pack(paint, 0.48, 0.78), l = pack(light, 0.42, 0.7);
  return {
    hull: h.map, hullOrm: h.orm, hullN: normalFrom(hull.H, 3.2),
    paint: p.map, paintOrm: p.orm, paintN: normalFrom(paint.H, 2.6),
    light: l.map, lightOrm: l.orm, lightN: normalFrom(light.H, 2.6),
    flake: flakeNormal(), foilN: normalFrom(fbm(rand(4), 32, 3), 14), rockN: normalFrom(fbm(rand(5), 8, 6), 10),
  };
}
