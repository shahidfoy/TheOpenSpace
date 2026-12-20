// THE BILLBOARD FRAME on the south-west corner block of the Scramble (scramble.mjs FRAMES): a tall wall of
// billboards standing on the block's roof along its face to Hachikō plaza and curving round the corner to the
// crossing, held up from behind by a steel space frame and raking struts down to the roof (the user's photo from
// Mark City: grey galvanised lattice behind dark panel backs). PLATEAU models it as solid prisms up to its top;
// those are cut off at the real roof (clipAbove) and this is built in their place.
//
// Everything here is plain geometry for the furniture layer: 48 the steel, 50 the panels (plateauWorker FRN_COL).
// wallFront() is the face toward the crossing, handed to the screens (scramble.screens) so the big curved screen
// hangs on it.

// the path along the wall's front (plan, x z), sampled every `step` m, with each point's inward normal
export function frameLine(F, step = 0.8) {
  const pts = [];
  const seg = (a, b) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / step));
    for (let k = pts.length ? 1 : 0; k <= n; k++) pts.push([a[0] + (b[0] - a[0]) * (k / n), a[1] + (b[1] - a[1]) * (k / n)]);
  };
  // the path: straight runs joined by arcs of radius F.r round each inner corner
  const P = F.path;
  let prev = P[0];
  for (let i = 1; i < P.length; i++) {
    const b = P[i];
    if (i < P.length - 1) {
      const c = P[i + 1];
      const d1 = norm([b[0] - prev[0], b[1] - prev[1]]), d2 = norm([c[0] - b[0], c[1] - b[1]]);
      const t = Math.min(F.r, Math.hypot(b[0] - prev[0], b[1] - prev[1]) * 0.9, Math.hypot(c[0] - b[0], c[1] - b[1]) * 0.45);
      const s = [b[0] - d1[0] * t, b[1] - d1[1] * t], e = [b[0] + d2[0] * t, b[1] + d2[1] * t];
      seg(prev, s);
      // a quadratic through the corner: s → (b) → e
      const n = Math.max(4, Math.round((t * 1.6) / step));
      for (let k = 1; k <= n; k++) {
        const u = k / n, w0 = (1 - u) ** 2, w1 = 2 * u * (1 - u), w2 = u * u;
        pts.push([s[0] * w0 + b[0] * w1 + e[0] * w2, s[1] * w0 + b[1] * w1 + e[1] * w2]);
      }
      prev = e;
    } else seg(prev, b);
  }
  // inward normals (toward the block: the side of F.inside)
  const out = [];
  let run = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const d = norm([b[0] - a[0], b[1] - a[1]]);
    let n = [-d[1], d[0]];
    if ((F.inside[0] - pts[i][0]) * n[0] + (F.inside[1] - pts[i][1]) * n[1] < 0) n = [-n[0], -n[1]];
    if (i) run += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    out.push({ x: pts[i][0], z: pts[i][1], nx: n[0], nz: n[1], run });
  }
  return out;
}
const norm = (v) => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };

// how far (x, z) is from the line, and the nearest point's inward offset (+ inside the block)
export function nearLine(line, x, z) {
  let best = Infinity, off = 0;
  for (const p of line) { const d = Math.hypot(x - p.x, z - p.z); if (d < best) { best = d; off = (x - p.x) * p.nx + (z - p.z) * p.nz; } }
  return { d: best, off };
}

// a building's triangles near the frame cut off above y (convex clip, fan triangulated): the solid prisms the
// survey stood in for the frame go, the walls below the roof stay whole. Returns new P, N, tri
export function clipAbove(P, N, tri, y, keep) {
  const nP = [], nN = [], nt = [];
  const add = (p, n) => { nP.push(p[0], p[1], p[2]); nN.push(n[0], n[1], n[2]); return nP.length / 3 - 1; };
  for (let t = 0; t < tri.length; t += 3) {
    const vs = [tri[t], tri[t + 1], tri[t + 2]];
    const poly = vs.map((v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2], N[v * 3], N[v * 3 + 1], N[v * 3 + 2]]);
    const cx = (poly[0][0] + poly[1][0] + poly[2][0]) / 3, cz = (poly[0][2] + poly[1][2] + poly[2][2]) / 3;
    let out = poly;
    if (!keep(cx, cz) && poly.some((p) => p[1] > y + 0.05)) {
      out = [];
      for (let i = 0; i < 3; i++) {
        const p = poly[i], q = poly[(i + 1) % 3], fp = y - p[1], fq = y - q[1];
        if (fp >= -0.05) out.push(p);
        if ((fp >= -0.05) !== (fq >= -0.05)) { const u = fp / (fp - fq); out.push(p.map((v, k) => v + (q[k] - v) * u)); }
      }
      // (a face lying above the cut, a roof up there: gone)
      if (out.length < 3 || out.every((p) => Math.abs(p[1] - y) < 0.06) && poly.every((p) => p[1] > y + 0.05)) continue;
    }
    const ids = out.map((p) => add(p, p.slice(3)));
    for (let k = 1; k + 1 < ids.length; k++) nt.push(ids[0], ids[k], ids[k + 1]);
  }
  return { P: nP, N: nN, tri: nt };
}

// the frame itself: { steel: {P,N,I}, panel: {P,N,I}, roof: {P,N,I}, front: {P,N,tri} }
export function buildFrame(F, line, y0, y1) {
  const steel = mesh(), panel = mesh(), roof = mesh(), front = mesh();
  const H = y1 - y0, D = F.depth;
  const at = (p, off, y) => [p.x + p.nx * off, y, p.z + p.nz * off];
  // the panels: a slab 0.35 m thick at the front, from 1 m over the roof to the top
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i];
    const qa = (o, y) => at(a, o, y), qb = (o, y) => at(b, o, y);
    const ya = y0 + 1.0;
    quad(front, qa(0, ya), qb(0, ya), qb(0, y1), qa(0, y1));                  // the front (screens and adverts)
    quad(panel, qb(0.35, ya), qa(0.35, ya), qa(0.35, y1), qb(0.35, y1));      // the back
    quad(panel, qa(0, y1), qb(0, y1), qb(0.35, y1), qa(0.35, y1));            // the top edge
    quad(panel, qa(0.35, ya), qb(0.35, ya), qb(0, ya), qa(0, ya));            // the underside
    // the roof under the frame, where the survey's prisms stood: flat, out to the back stays
    quad(roof, qa(F.reach + 1, y0 + 0.03), qb(F.reach + 1, y0 + 0.03), qb(-0.6, y0 + 0.03), qa(-0.6, y0 + 0.03));
  }
  // the front's ends
  for (const p of [line[0], line[line.length - 1]]) quad(panel, at(p, 0, y0 + 1), at(p, 0.35, y0 + 1), at(p, 0.35, y1), at(p, 0, y1));
  // the space frame: bays of `bay` m along the wall, posts on its front (just behind the panels) and back planes,
  // chords every `lvl` m up both planes, ties between them, a diagonal in every bay of the back plane
  const bays = [];
  const total = line[line.length - 1].run;
  const nb = Math.max(2, Math.round(total / F.bay));
  for (let k = 0; k <= nb; k++) {
    const r = (total * k) / nb;
    let i = 1; while (i < line.length - 1 && line[i].run < r) i++;
    const a = line[i - 1], b = line[i], u = Math.min(1, Math.max(0, (r - a.run) / Math.max(1e-6, b.run - a.run)));
    const nx = a.nx + (b.nx - a.nx) * u, nz = a.nz + (b.nz - a.nz) * u, l = Math.hypot(nx, nz);
    bays.push({ x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, nx: nx / l, nz: nz / l });
  }
  const lv = Math.max(2, Math.round(H / F.lvl));
  const ys = Array.from({ length: lv + 1 }, (_, k) => y0 + (H * k) / lv);
  const fo = 0.75, bo = 0.75 + D; // the front and back planes' offsets behind the panel's face
  for (const [k, p] of bays.entries()) {
    beam(steel, at(p, fo, y0), at(p, fo, y1 - 0.1), 0.32);
    beam(steel, at(p, bo, y0), at(p, bo, y1 - 0.4), 0.32);
    for (const y of ys.slice(1)) beam(steel, at(p, fo, Math.min(y, y1 - 0.3)), at(p, bo, Math.min(y, y1 - 0.5)), 0.16);
    if (k) {
      const q = bays[k - 1];
      for (const y of ys.slice(1)) { const yy = Math.min(y, y1 - 0.4); beam(steel, at(q, fo, yy), at(p, fo, yy), 0.18); beam(steel, at(q, bo, yy), at(p, bo, yy), 0.18); }
      for (let j = 1; j < ys.length; j++) {
        const lo = ys[j - 1] + 0.1, hi = Math.min(ys[j], y1 - 0.4);
        if ((j + k) % 2) beam(steel, at(q, bo, lo), at(p, bo, hi), 0.12); else beam(steel, at(p, bo, lo), at(q, bo, hi), 0.12);
      }
    }
    // every other bay: a raking strut from the back plane's top down to a foot on the roof `reach` m in, a
    // short post there, and a horizontal tie back to it at mid height (the long members of the photo)
    if (k % F.rake === 0) {
      const top = at(p, bo, y1 - 1.5), foot = at(p, F.reach, y0), mid = y0 + H * 0.45;
      beam(steel, top, foot, 0.36);
      beam(steel, foot, at(p, F.reach, mid), 0.3);
      beam(steel, at(p, bo, mid), at(p, F.reach, mid), 0.22);
      // a base plate under the foot
      beam(steel, at(p, F.reach - 0.6, y0 + 0.1), at(p, F.reach + 0.6, y0 + 0.1), 0.5);
    }
  }
  return { steel, panel, roof, front: { P: front.P, N: front.N, tri: front.I } };
}

const mesh = () => ({ P: [], N: [], I: [] });
function quad(M, a, b, c, d) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1;
  nx /= l; ny /= l; nz /= l;
  const s = M.P.length / 3;
  for (const p of [a, b, c, d]) { M.P.push(p[0], p[1], p[2]); M.N.push(nx, ny, nz); }
  M.I.push(s, s + 1, s + 2, s, s + 2, s + 3);
}
// a square-section member from a to b, w wide
function beam(M, a, b, w) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d) || 1;
  d[0] /= L; d[1] /= L; d[2] /= L;
  let r = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  let u = [d[1] * r[2] - d[2] * r[1], d[2] * r[0] - d[0] * r[2], d[0] * r[1] - d[1] * r[0]]; const ul = Math.hypot(...u); u = u.map((v) => (v / ul) * (w / 2));
  let v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]]; const vl = Math.hypot(...v); v = v.map((q) => (q / vl) * (w / 2));
  const c = (p, su, sv) => [p[0] + u[0] * su + v[0] * sv, p[1] + u[1] * su + v[1] * sv, p[2] + u[2] * su + v[2] * sv];
  const k = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  for (let i = 0; i < 4; i++) {
    const [s1, t1] = k[i], [s2, t2] = k[(i + 1) % 4];
    quad(M, c(a, s1, t1), c(a, s2, t2), c(b, s2, t2), c(b, s1, t1));
  }
}
