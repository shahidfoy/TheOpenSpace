import * as THREE from 'three';
import { carShape } from '../osm/carBodies.js';

// WHEN A BOARD THROWS YOU: running into a car hard enough. The fall itself is playerDoll.js.

const HARD = 3.5; // m/s into a car: less than that only stops the board
// the car that p, going v, has just run into (or been run into by), hard enough to fall: { car, into, vx, vz: the car's own speed } or null
export function ranAtCar(p, v, cars, pad = 0.42) {
  for (const t of cars) {
    if (Math.abs(t.pos.x - p.x) > 9 || Math.abs(t.pos.z - p.z) > 9) continue;
    const S = carShape(t); if (p.y < t.pos.y - 1.2 || p.y > t.pos.y + S.hood * 0.9) continue; // (over it: an ollie high enough)
    const fx = Math.sin(t.yaw), fz = -Math.cos(t.yaw), dx = p.x - t.pos.x, dz = p.z - t.pos.z, on = dx * fx + dz * fz, sd = -dx * fz + dz * fx;
    const ox = on - THREE.MathUtils.clamp(on, -S.L, S.L), os = sd - THREE.MathUtils.clamp(sd, -S.w, S.w), d = Math.hypot(ox, os); if (d > pad) continue;
    const vx = t.vel ? t.vel.x : fx * (t.speed || 0), vz = t.vel ? t.vel.z : fz * (t.speed || 0), rx = v.x - vx, rz = v.z - vz;
    // (along it is no hit: only what goes into it counts)
    const into = d > 1e-3 ? -((rx * fx + rz * fz) * ox + (-rx * fz + rz * fx) * os) / d : Math.hypot(rx, rz);
    if (into > HARD) return { car: t, into, vx, vz };
  }
  return null;
}
