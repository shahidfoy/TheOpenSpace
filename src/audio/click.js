// a decoder adds some silence in front, not the same in every browser: the click at 0.05 s tells how much
export function lateBy(d, rate) {
  const n = Math.min(d.length, Math.round(rate * 0.2)); let top = 0;
  for (let i = 0; i < n; i++) top = Math.max(top, Math.abs(d[i]));
  for (let i = 0; i < n; i++) if (Math.abs(d[i]) > top * 0.5) return i / rate - 0.05;
  return 0;
}
