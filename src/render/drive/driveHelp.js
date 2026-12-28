// WHAT MAKES YOUR CAR EASY TO DRIVE (yours only: the police drive without it). Pure sums, so they can be tested.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// a thumb on the stick: push it the way you want to go and the car goes there. Any way but back is the accelerator, so turning
// hard never lets go of it; pulled back it brakes, then reverses. A little play in the middle, and fine steering near it
export function stickDrive(x, y) {
  const l = Math.min(1, Math.hypot(x, y)); if (l < 0.14) return { steer: 0, throttle: 0 };
  const a = Math.abs(x), steer = a < 0.12 ? 0 : Math.sign(x) * ((a - 0.12) / 0.88) ** 1.5, k = clamp((l - 0.14) / 0.4, 0, 1);
  return { steer, throttle: y / l < -0.45 ? -k : k };
}

// how much harder your tyres hold than the plain car's (in a drift the back still steps out)
export const gripOf = (hand) => (hand ? 2.1 : 1.45);

// where the wheels go this moment. want: -1..1; now: the steering angle; lock: the most this car has; cap: the turn the tyres can
// hold (rad/s). Never more lock than the tyres can use, so it does not run wide; a tap is a nudge, and it straightens by itself
export function steerHelp(dt, { want, now, lock, v, cap, wheelbase }) {
  v = Math.abs(v); const most = v > 2 ? Math.min(lock, Math.atan((cap * 1.04 * wheelbase) / v)) : lock, to = clamp(want, -1, 1) * most;
  const back = Math.abs(to) < Math.abs(now) || to * now < 0, rate = back ? 12 : 7.5 - 3.5 * clamp((v - 6) / 20, 0, 1);
  return now + (to - now) * (1 - Math.exp(-dt * rate));
}

// a corner held on full lock and taken too fast: it slows for you, to what a street corner (r metres) allows. m/s² to take off
export function cornerBrake({ want, held, v, cap, r = 13 }) {
  if (Math.abs(want) < 0.75 || held < 0.45) return 0;
  const a = cap * Math.max(Math.abs(v), 1), fine = Math.sqrt(a * r); return clamp((Math.abs(v) - fine) * 1.6, 0, 8);
}

// hands off the wheel on a road: it turns to run along it. yaw: 0 is -z; dx, dz: the road's own line. rad/s
export function laneHelp({ yaw, dx, dz, want, v }) {
  if (Math.abs(v) < 5 || v < 0 || Math.abs(want) > 0.05) return 0;
  let off = Math.atan2(dx, -dz) - yaw; off = Math.atan2(Math.sin(off), Math.cos(off)); if (Math.abs(off) > Math.PI / 2) off -= Math.sign(off) * Math.PI;   // (either way along it)
  return Math.abs(off) > 0.42 ? 0 : clamp(off * 2.2, -0.45, 0.45);
}
