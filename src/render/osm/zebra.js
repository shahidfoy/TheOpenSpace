// WHOSE TURN IT IS ON A STATION'S CROSSING. The whole of it used to be shut to cars until the last one was over, and open to
// people again every 26 s: a wide avenue takes 25 s to walk, so its cars stood for good.
const GO = 9, CARS = 13; // s in which people set off; s at least that are the cars' alone
// may people set off at time t, over a street l m wide?
export function zebraOpen(t, l) { const all = Math.max(26, GO + l / 1.1 + CARS); return ((t % all) + all) % all < GO; }
// the part of it drivers keep clear of, as [its middle, half its length] in m from the kerb: all of it for somebody about to
// set off (f null); for one f m out, where they are and the next few steps, so the lanes behind them are free again
export function zebraHeld(f, l) {
  if (f == null) return [l / 2, Math.max(0.5, l / 2 - 0.8)];
  const a = Math.max(0.8, f - 1.2), b = Math.min(l - 0.8, f + 6.5);
  return b - a < 1 ? [Math.min(l, Math.max(0, f)), 0.5] : [(a + b) / 2, (b - a) / 2];
}
