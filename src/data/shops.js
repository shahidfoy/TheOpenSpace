// EVERY SHOP YOU CAN GO INTO FROM THE STREET. Put a new one in this list and the street keeps clear of its front by itself: no
// subway entrance is laid before it (osm/railways.js), and no stand, bicycle, awning, billboard or tree (osm/plateau.js).
// Each needs x, z: the middle of its front, in the zone's own metres (data/plateau.js); yaw: the way it faces; w: how wide it is.
import { ARCADES } from './arcades.js';

export const SHOPFRONTS = [...ARCADES];

// is (x, z), in the zone's metres, right in front of one? side: how far past its ends that still counts, out: how far from the wall
export const inFront = (x, z, side = 1, out = 4.5) => SHOPFRONTS.some((A) => { const dx = x - A.x, dz = z - A.z, s = Math.sin(A.yaw), c = Math.cos(A.yaw), d = dx * s + dz * c; return d > -1.5 && d < out && Math.abs(dx * c - dz * s) < A.w / 2 + side; });
export const CLEAR = 7.5; // m: how far out from a shop's wall no subway entrance stands
