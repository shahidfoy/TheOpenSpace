import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// EDEN'S CURVES: the smooth shapes the deck is built from, so nothing aboard reads as a stack of blocks.
//  · roomSurface: a room's walls and ceiling as one continuous skin: a rounded-rectangle plan, a soft cove where
//    the wall meets the floor, and a vault where it sweeps over into the ceiling; doorways and windows cut cleanly
//    out of it (the cuts fall exactly on grid lines)
//  · arch / tube: a corridor's arched section, swept along it
//  · portal: the plate round a doorway, its opening the corridor's arch
//  · ring: a rounded frame round a window
//  · softBox: a box with rounded edges and corners (for everything still box-shaped: consoles, benches, trims)

// a rounded rectangle's outline as a list of points going round it: { x, z, nx, nz (outward), side, al (the
// coordinate along a straight side), s (distance round) }. cuts: per side, the along-coordinates that must be
// sample points (the edges of the openings)
function outline(x0, z0, x1, z1, rc, cuts = {}, step = 0.5, arcN = 12) {
  const P = [];
  const line = (side, a0, a1, fixed, nx, nz, alongX) => {
    const set = new Set([a0, a1]);
    const n = Math.max(1, Math.ceil(Math.abs(a1 - a0) / step));
    for (let i = 1; i < n; i++) set.add(a0 + ((a1 - a0) * i) / n);
    for (const c of cuts[side] || []) if ((c - a0) * (c - a1) < 0) set.add(c);
    const L = [...set].sort((p, q) => (a1 > a0 ? p - q : q - p));
    for (const a of L) P.push({ x: alongX ? a : fixed, z: alongX ? fixed : a, nx, nz, side, al: a });
  };
  const arc = (cx, cz, t0, t1) => {
    for (let i = 1; i < arcN; i++) { const t = t0 + ((t1 - t0) * i) / arcN; P.push({ x: cx + rc * Math.cos(t), z: cz + rc * Math.sin(t), nx: Math.cos(t), nz: Math.sin(t), side: 'c' }); }
  };
  line('n', x0 + rc, x1 - rc, z0, 0, -1, true); arc(x1 - rc, z0 + rc, -Math.PI / 2, 0);
  line('e', z0 + rc, z1 - rc, x1, 1, 0, false); arc(x1 - rc, z1 - rc, 0, Math.PI / 2);
  line('s', x1 - rc, x0 + rc, z1, 0, 1, true); arc(x0 + rc, z1 - rc, Math.PI / 2, Math.PI);
  line('w', z1 - rc, z0 + rc, x0, -1, 0, false); arc(x0 + rc, z0 + rc, Math.PI, Math.PI * 1.5);
  P.push({ ...P[0] }); // (closed: the last point is the first again)
  let s = 0;
  for (let i = 0; i < P.length; i++) { if (i) s += Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z); P[i].s = s; }
  return P;
}

// the wall's section: in from the wall line by d, at height y, t the distance along it (for the texture)
function section(H, R, rf, ys) {
  const pts = [];
  for (let i = 0; i <= 5; i++) { const a = (i / 5) * Math.PI / 2; pts.push({ d: rf - rf * Math.sin(a), y: rf - rf * Math.cos(a) }); } // the floor cove
  const set = new Set([rf, H - R]);
  for (let y = rf; y < H - R; y += 0.6) set.add(y);
  for (const y of ys) if (y > rf && y < H - R) set.add(y);
  for (const y of [...set].sort((a, b) => a - b).slice(1)) pts.push({ d: 0, y });
  for (let i = 1; i <= 12; i++) { const a = (i / 12) * Math.PI / 2; pts.push({ d: R - R * Math.cos(a), y: H - R + R * Math.sin(a) }); } // the vault
  let t = 0;
  for (let i = 0; i < pts.length; i++) { if (i) t += Math.hypot(pts[i].d - pts[i - 1].d, pts[i].y - pts[i - 1].y); pts[i].t = t; }
  return pts;
}

// sizes for a room of height H and plan w × d: the vault's radius R, the corners' radius rc (≥ R + 1, so the vault
// turns the corners without folding), the floor cove's rf
export function roomCurves(H, w, d, top = 0) {
  const R = Math.max(1.5, Math.min(3.2, H * 0.3, H - top - 0.15)), rc = Math.min(R + 1.4, Math.min(w, d) * 0.2);
  return { R, rc: Math.max(rc, R + 0.8), rf: 0.32 };
}

// the skin: walls + vault (one geometry, normals inward) and the flat ceiling inside the vault (with its
// skylight cut out). holes: per side [{ a, b, y0, y1 }] (absolute along-coordinates). Returns { walls, ceil, R, rc }
export function roomSurface(r, holes, { tile = 4, skylight = null, top = 0 } = {}) {
  const H = r.h, { R, rc, rf } = roomCurves(H, r.x1 - r.x0, r.z1 - r.z0, top);
  const cuts = {}, ys = [];
  for (const k of Object.keys(holes)) for (const o of holes[k]) { (cuts[k] ||= []).push(o.a, o.b); ys.push(o.y0, o.y1); }
  const P = outline(r.x0, r.z0, r.x1, r.z1, rc, cuts), S = section(H, R, rf, ys);
  const pos = [], uv = [], idx = [], nI = P.length, nJ = S.length;
  for (const p of P) for (const q of S) { pos.push(p.x - p.nx * q.d, q.y, p.z - p.nz * q.d); uv.push(p.s / tile, q.t / tile); }
  const hole = (i, j) => {
    const a = P[i], b = P[i + 1];
    if (a.side === 'c' || a.side !== b.side) return false;
    const m = (a.al + b.al) / 2, y = (S[j].y + S[j + 1].y) / 2;
    const cove = S[j].d > 0.001 || S[j + 1].d > 0.001; // (a window leaves the cove whole; a doorway cuts through it)
    for (const o of holes[a.side] || []) if ((o.door || !cove) && m > Math.min(o.a, o.b) && m < Math.max(o.a, o.b) && y > o.y0 && y < o.y1) return true;
    return false;
  };
  for (let i = 0; i + 1 < nI; i++) for (let j = 0; j + 1 < nJ; j++) {
    if (hole(i, j)) continue;
    const a = i * nJ + j, b = (i + 1) * nJ + j, c = (i + 1) * nJ + j + 1, d = i * nJ + j + 1;
    idx.push(a, d, b, b, d, c);
  }
  const walls = new THREE.BufferGeometry();
  walls.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  walls.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  walls.setIndex(idx);
  walls.computeVertexNormals();
  // (facing in: if the first wall point's normal points out of the room, turn every triangle round)
  const n0 = new THREE.Vector3().fromBufferAttribute(walls.attributes.normal, 6);
  if (n0.x * P[0].nx + n0.z * P[0].nz > 0) { for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; } walls.setIndex(idx); walls.computeVertexNormals(); }
  // the ceiling: the plan inset by the vault, its corners rounded to match; the skylight (a rectangle or a circle) cut out
  const sh = roundRectShape(r.x0 + R, r.z0 + R, r.x1 - R, r.z1 - R, rc - R);
  if (skylight?.r) { const h = new THREE.Path(); h.absarc(skylight.x || 0, skylight.z || 0, skylight.r, 0, Math.PI * 2, true); sh.holes.push(h); }
  else if (skylight) sh.holes.push(roundRectShape(skylight.x0, skylight.z0, skylight.x1, skylight.z1, Math.min(2, (skylight.x1 - skylight.x0) * 0.15), true));
  const ceil = new THREE.ShapeGeometry(sh, 24);
  flatXZ(ceil, H, -1, tile);
  return { walls, ceil, R, rc, rf };
}

// a rounded rectangle in the XZ plan as a THREE.Shape (shape x = x, shape y = z)
export function roundRectShape(x0, z0, x1, z1, rr, hole = false) {
  rr = Math.max(0.01, Math.min(rr, (x1 - x0) / 2 - 0.01, (z1 - z0) / 2 - 0.01));
  const s = hole ? new THREE.Path() : new THREE.Shape();
  s.moveTo(x0 + rr, z0);
  s.lineTo(x1 - rr, z0); s.absarc(x1 - rr, z0 + rr, rr, -Math.PI / 2, 0, false);
  s.lineTo(x1, z1 - rr); s.absarc(x1 - rr, z1 - rr, rr, 0, Math.PI / 2, false);
  s.lineTo(x0 + rr, z1); s.absarc(x0 + rr, z1 - rr, rr, Math.PI / 2, Math.PI, false);
  s.lineTo(x0, z0 + rr); s.absarc(x0 + rr, z0 + rr, rr, Math.PI, Math.PI * 1.5, false);
  return s;
}
// a shape geometry made in (x, z) turned flat at height y, facing up (+1) or down (−1), its UVs in tiles
export function flatXZ(g, y, face, tile) {
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getY(i); p.setXYZ(i, x, y, z); uv.setXY(i, x / tile, z / tile); }
  // (ShapeGeometry faces +z; laid into XZ as above its normal points down when the shape winds anticlockwise in x→z)
  const idx = g.index.array, wantUp = face > 0;
  g.computeVertexNormals();
  const ny = g.attributes.normal.getY(0);
  if ((ny > 0) !== wantUp) { for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; } g.index.needsUpdate = true; g.computeVertexNormals(); }
  return g;
}

// a corridor's arched section, w wide and h to the crown: [x, y] from the left floor edge over to the right one
export function arch(w, h, n = 16) {
  const hs = Math.min(h * 0.44, h - w * 0.3), rise = h - hs, out = [];
  out.push([-w / 2 + 0.25, 0]);
  for (let i = 1; i <= 4; i++) { const a = (i / 4) * Math.PI / 2; out.push([-w / 2 + 0.25 - 0.25 * Math.sin(a), 0.25 - 0.25 * Math.cos(a)]); }
  out.push([-w / 2, hs]);
  for (let i = 1; i < n; i++) { const a = Math.PI - (i / n) * Math.PI; out.push([(Math.cos(a) * w) / 2, hs + Math.sin(a) * rise]); }
  out.push([w / 2, hs]);
  for (let i = 3; i >= 0; i--) { const a = (i / 4) * Math.PI / 2; out.push([w / 2 - 0.25 + 0.25 * Math.sin(a), 0.25 - 0.25 * Math.cos(a)]); }
  return out;
}
// an arched tube from a to b along x or z, centred on c across it, the section above; facing in
export function tube(sec, along, a, b, c, tile = 4) {
  const pos = [], uv = [], idx = [];
  let t = 0;
  const T = sec.map((p, i) => (i ? (t += Math.hypot(p[0] - sec[i - 1][0], p[1] - sec[i - 1][1])) : 0));
  const n = Math.max(1, Math.ceil(Math.abs(b - a)));
  for (let i = 0; i <= n; i++) {
    const u = a + ((b - a) * i) / n;
    for (let j = 0; j < sec.length; j++) {
      const [x, y] = sec[j];
      if (along === 'z') pos.push(c + x, y, u); else pos.push(u, y, c + x);
      uv.push(u / tile, T[j] / tile);
    }
  }
  const m = sec.length;
  for (let i = 0; i < n; i++) for (let j = 0; j + 1 < m; j++) { const p = i * m + j, q = (i + 1) * m + j; idx.push(p, q, p + 1, q, q + 1, p + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  // (facing in: the normal at the crown points down)
  if (g.attributes.normal.getY(Math.floor(m / 2)) > 0) { for (let k = 0; k < idx.length; k += 3) { const s = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = s; } g.setIndex(idx); g.computeVertexNormals(); }
  return g;
}
// a rib round the inside of an arched corridor at u (a round bar following the section, `inset` in from it)
export function archRib(sec, along, u, c, inset = 0.06, radius = 0.06, from = 4, to = 4) {
  const pts = sec.slice(from, sec.length - to).map(([x, y]) => {
    const k = 1 - inset / Math.max(0.5, Math.abs(x) + 0.001);
    const px = x * Math.min(1, k + 0.0), py = y - (y > 0.3 ? inset * 0.7 : 0);
    return along === 'z' ? new THREE.Vector3(c + px, py, u) : new THREE.Vector3(u, py, c + px);
  });
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), 64, radius, 8, false);
}
// a round bar along a closed outline of (x, z) points at height y (a glowing line round a room, a rail)
export function loopTube(pts, y, radius = 0.03, closed = true, seg = 8) {
  const P = pts.map((p) => new THREE.Vector3(p.x, y, p.y));
  if (closed && P.length > 2 && P[0].distanceTo(P[P.length - 1]) < 0.01) P.pop();
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P, closed, 'centripetal', 0.5), Math.max(64, P.length * 2), radius, seg, closed);
}
// a vertical ribbon y0..y1 along a closed outline of (x, z) points (a glass balustrade round a curved ledge)
export function ribbon(pts, y0, y1) {
  const pos = [], idx = [];
  for (const p of pts) pos.push(p.x, y0, p.y, p.x, y1, p.y);
  for (let i = 0; i + 1 < pts.length; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
// the outline of a rounded rectangle as (x, z) points
export function roundRectPts(x0, z0, x1, z1, rr, n = 96) { return roundRectShape(x0, z0, x1, z1, rr).getSpacedPoints(n); }

// the plate round a doorway w wide and h tall: an arched opening in a rounded slab, `deep` thick, centred on the
// wall line; made facing +z (turned by the caller)
export function portal(w, h, deep = 1.3, margin = 0.55, top = h + margin) {
  const W = w / 2 + margin;
  const s = new THREE.Shape();
  s.moveTo(-W, 0); s.lineTo(W, 0); s.lineTo(W, top - 0.6); s.quadraticCurveTo(W, top, W - 0.6, top); s.lineTo(-W + 0.6, top); s.quadraticCurveTo(-W, top, -W, top - 0.6); s.lineTo(-W, 0);
  const hole = new THREE.Path(), A = arch(w, h);
  hole.moveTo(-w / 2, 0);
  for (const [x, y] of A.slice(5, A.length - 4)) hole.lineTo(x, y);
  hole.lineTo(w / 2, 0); hole.lineTo(-w / 2, 0);
  s.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(s, { depth: deep - 0.12, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 3, curveSegments: 16 });
  g.translate(0, 0, -(deep - 0.12) / 2);
  return g;
}
// the glowing line round a doorway's arch (a thin tube), on one face of the portal
export function portalGlow(w, h, z) {
  const A = arch(w - 0.12, h - 0.06), pts = [new THREE.Vector3(-w / 2 + 0.06, 0.02, z), ...A.slice(5, A.length - 4).map(([x, y]) => new THREE.Vector3(x, y, z)), new THREE.Vector3(w / 2 - 0.06, 0.02, z)];
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), 96, 0.035, 6, false);
}
// a rounded frame round a window w × h (centred, facing +z), t its width, deep its depth
export function ring(w, h, t = 0.22, deep = 0.35, rr = 0.5) {
  const out = roundRectShape(-w / 2 - t, -h / 2 - t, w / 2 + t, h / 2 + t, rr + t);
  out.holes.push(roundRectShape(-w / 2, -h / 2, w / 2, h / 2, rr, true));
  const g = new THREE.ExtrudeGeometry(out, { depth: deep, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2, curveSegments: 12 });
  g.translate(0, 0, -deep / 2);
  return g;
}

// a box with rounded edges: radius from its smallest side (a thin strip stays a strip, a desk gets soft edges)
const softCache = new Map();
export function softBox(w, h, d, tile = 0) {
  const k = `${w.toFixed(3)}|${h.toFixed(3)}|${d.toFixed(3)}|${tile}`;
  if (softCache.has(k)) return softCache.get(k).clone();
  const r = Math.min(0.14, Math.min(w, h, d) * 0.42);
  const g = new RoundedBoxGeometry(w, h, d, r < 0.03 ? 1 : 3, r);
  if (tile) {
    // (a tiled texture, laid on each face from its position, like worldBox's)
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)), x = p.getX(i) + w / 2, y = p.getY(i) + h / 2, z = p.getZ(i) + d / 2;
      if (ay >= ax && ay >= az) uv.setXY(i, x / tile, z / tile); else if (ax >= az) uv.setXY(i, z / tile, y / tile); else uv.setXY(i, x / tile, y / tile);
    }
  }
  softCache.set(k, g);
  return g.clone();
}
