// NOBODY WALKS THROUGH ANYBODY, you included. Whoever you walk into is solid: you stop against them, they are shoved a step
// aside, and run into at a sprint they start back from you. Neither is pushed into a wall.
const WIDE = 0.52, HARD = 7.4; // m between two people's middles; m/s: a sprint (a run is 6.2)

// two people at p and q (x, z), dx, dz from p to q → how much each gives, or null when they do not touch
export function apart(px, pz, qx, qz, wide = WIDE) {
  let x = qx - px, z = qz - pz, d = Math.hypot(x, z); if (d >= wide) return null;
  if (d < 1e-3) { x = 1; z = 0; d = 1; const o = wide / 2; return { x, z, by: o * 2 }; }
  return { x: x / d, z: z / d, by: wide - d };
}
// P: your controller; free(x, z): could you stand there? → true when you ran into somebody
export function bumpPeople(life, P, free) {
  if (!life || P.action || !(P.state === 'ground' || P.state === 'air')) return false;
  let hard = false; const pos = P.pos, v = P.vel, S = life.stationPeople, own = life.view.career?.people || [];
  const meet = (p, give) => {
    if (p.down > 0 || p.sit || Math.abs(p.pos.y - pos.y) > 1.35) return; const q = apart(pos.x, pos.z, p.pos.x, p.pos.z); if (!q) return;
    const into = v.x * q.x + v.z * q.z, gave = give ? give(p, q.x * q.by * 0.7, q.z * q.by * 0.7) : false, mine = gave ? 0.3 : 1, x = pos.x - q.x * q.by * mine, z = pos.z - q.z * q.by * mine;
    if (free(x, z)) { pos.x = x; pos.z = z; }
    if (into > 0) { v.x -= q.x * into * 0.85; v.z -= q.z * into * 0.85; if (into > HARD) { hard = true; if (give && !(p.scared > 0)) { p.srcX = pos.x; p.srcZ = pos.z; p.flee = 0.5; p.fleeX = q.x; p.fleeZ = q.z; p.scared = 4; p.film = p.cheer = 0; } } }
  };
  for (const p of life.peds) meet(p, (o, dx, dz) => {
    if (life.wallIn(o.pos.x + dx, o.pos.z + dz, o.pos.y, 0.2)) return false;
    o.pos.x += dx; o.pos.z += dz; if (o.at) { o.at.x += dx; o.at.z += dz; } else { o.push.x += dx; o.push.z += dz; } return true;
  });
  // (those of the stations walk in their tile's own metres, on its floors)
  for (const p of S?.out || []) meet(p, (o, dx, dz) => {
    const a = o.t?.mesh?.rotation.y; if (a == null || o.x == null) return false; const c = Math.cos(a), s = Math.sin(a), x = o.x + dx * c - dz * s, z = o.z + dx * s + dz * c;
    if (o.y != null && o.N?.floor && o.N.floor(x, z, o.y) == null) return false; o.x = x; o.z = z; o.pos.x += dx; o.pos.z += dz; return true;
  });
  for (const p of own) meet(p, null);
  return hard;
}
