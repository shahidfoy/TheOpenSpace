// WHERE A BLOW OF THEIRS LANDS: is a point (zone metres, up: over the ground) in the shape of it? The same answer for what you see on
// the ground (render/mission/hazards.js) and for a teammate who has to get out of it (botMind.js).
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export function inBlow(h, x, z, up = 0, pad = 0.35) {
  const dx = x - h.x, dz = z - h.z, d = Math.hypot(dx, dz);
  if (h.k === 'circle') return d < h.r + pad && up < 2.6;
  if (h.k === 'donut') return d > h.r0 - pad && d < h.r + pad && up < 4;
  if (h.k === 'melee') return d < h.r + pad && up < 3.6 && (d < 1 || Math.abs(wrap(Math.atan2(dx, dz) - h.yaw)) < h.arc + 0.15);
  if (h.k === 'ring') return d < h.r + pad && up < 0.7;
  const a = dx * Math.sin(h.yaw) + dz * Math.cos(h.yaw), b = dx * Math.cos(h.yaw) - dz * Math.sin(h.yaw);
  return a > -0.6 && a < h.len + pad && Math.abs(b) < h.w / 2 + pad && up < (h.k === 'beam' ? 1.1 : 3);
}
// the way out of it from there: a unit vector
export function outOf(h, x, z, out = {}) {
  let dx = x - h.x, dz = z - h.z; const d = Math.hypot(dx, dz);
  if (h.k === 'donut') { const s = d < (h.r0 + h.r) / 2 ? -1 : 1; dx *= s; dz *= s; } // (in to the middle, where it is safe, or out)
  else if (h.k === 'line' || h.k === 'beam') { const s = dx * Math.cos(h.yaw) - dz * Math.sin(h.yaw) < 0 ? -1 : 1; dx = Math.cos(h.yaw) * s; dz = -Math.sin(h.yaw) * s; }
  const l = Math.hypot(dx, dz); if (l < 0.05) { out.x = Math.sin(h.yaw || 0); out.z = Math.cos(h.yaw || 0); } else { out.x = dx / l; out.z = dz / l; }
  return out;
}
