import * as THREE from 'three';

// THE STREET'S GUARD RAILS AS LINES TO GRIND: the white pipes along the pavements, taken from what is drawn (kerbKit.js on
// the map's streets, plateauWorker.js in the surveyed ones), so the board runs along the very rail you see.
//
// railLines(pos, idx, is): the top pipes in a mesh, six numbers a stretch (from x, y, z, to x, y, z). is(v): vertex v is a
// rail's. A pipe's upper face is long and thin, its two triangles' long side runs down the middle of it; the posts' tops are
// a few cm across, and the lower pipe has the upper one over it
export function railLines(pos, idx, is) {
  const at = new Map(), S = [];
  for (let t = 0; t < idx.length; t += 3) {
    const V = [idx[t], idx[t + 1], idx[t + 2]]; if (!V.every(is)) continue;
    const [a, b, c] = V.map((v) => [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]]);
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], ny = uz * vx - ux * vz;
    if (ny <= 0 || ny < 0.7 * Math.hypot(uy * vz - uz * vy, ny, ux * vy - uy * vx)) continue; // (faces up)
    let p = null, q = null, l = 0.4; for (const [e, f] of [[a, b], [b, c], [c, a]]) { const d = Math.hypot(f[0] - e[0], f[2] - e[2]); if (d > l) { l = d; p = e; q = f; } }
    if (!p) continue;
    const mx = (p[0] + q[0]) / 2, mz = (p[2] + q[2]) / 2, my = (p[1] + q[1]) / 2, i = Math.round(mx / 0.2), j = Math.round(mz / 0.2); let s = null;
    for (let m = -1; m <= 1 && !s; m++) for (let n = -1; n <= 1 && !s; n++) s = (at.get(`${i + m},${j + n}`) || []).find((o) => Math.hypot(o.mx - mx, o.mz - mz) < 0.08 && Math.abs(o.l - l) < 0.1) || null;
    if (s) { if (my > s.my + 0.01) Object.assign(s, { p, q, my }); continue; }
    s = { p, q, mx, mz, my, l }; S.push(s); const k = `${i},${j}`; if (at.has(k)) at.get(k).push(s); else at.set(k, [s]);
  }
  return S.length ? Float32Array.from(S.flatMap((s) => [...s.p, ...s.q])) : null;
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3();
// the ones round (x, z), in the scene: [{ a, b }]
export function railsNear(osm, x, z, r, out = []) {
  out.length = 0;
  const add = (L, m) => { for (let i = 0; i < (L?.length || 0); i += 6) { _a.fromArray(L, i).applyMatrix4(m); _b.fromArray(L, i + 3).applyMatrix4(m); if (Math.min(_a.x, _b.x) < x + r && Math.max(_a.x, _b.x) > x - r && Math.min(_a.z, _b.z) < z + r && Math.max(_a.z, _b.z) > z - r) out.push({ a: _a.clone(), b: _b.clone() }); } };
  for (const t of osm.tiles.values()) for (const c of t.kit?.cells || []) if (c.mesh?.parent && c.mesh.visible) add(c.mesh.userData.rails, c.mesh.matrixWorld);
  for (const Z of osm.plateau?.zones || []) if (Z.state === 'ready' && Z.group?.visible) for (const c of Z.chunks) add(c.rails, Z.group.matrixWorld);
  return out;
}
