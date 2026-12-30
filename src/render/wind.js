import { Vector2 } from 'three';
// THE WIND, one for everything in the street: the trees and their leaves (veg/foliage.js), what drifts over the ground and the steam
// (ambientFx.js), and hair and clothes (chars/breeze.js) all bend the same way, in the same gusts. The live weather says which way.
export const DIR = [0.86, 0.51]; // where it goes (scene x east, z south), a unit long; until the weather is known
export const WIND_DIR = { value: new Vector2(DIR[0], DIR[1]) }; // the same, for the shaders

// deg: where the weather says it comes from. In steps, and not at every breath: the gusts are waves laid out over the whole map
// along this line, and would all rush sideways if it crept
export function setWindFrom(deg) {
  if (!Number.isFinite(deg)) return;
  const a = deg * Math.PI / 180, x = -Math.sin(a), z = Math.cos(a);
  if (x * DIR[0] + z * DIR[1] > 0.97) return; // (within 14 degrees)
  DIR[0] = x; DIR[1] = z; WIND_DIR.value.set(x, z);
}

// how hard it blows at (x, z), 0.1 .. 1: the trees' own gusts (leafWind's g), so the leaf on the ground lifts, and hair with it, as the
// crown over it leans
export function gustAt(x, z, t) {
  const d = x * DIR[0] + z * DIR[1], c = -x * DIR[1] + z * DIR[0];
  const g = 0.5 + 0.5 * Math.sin((d - 6 * t) * 0.2513 + 0.9 * Math.sin(c * 0.09 + t * 0.21));
  return 0.22 + 0.78 * g * g * (0.62 + 0.38 * Math.sin(t * 0.37 + c * 0.03));
}
