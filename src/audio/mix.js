// between which two loops a speed is, and how much of each: [loop, share] (their gains together keep the loudness)
export function mixAt(rpms, rpm) {
  const n = rpms.length, g = new Array(n).fill(0);
  if (rpm <= rpms[0]) { g[0] = 1; return g; }
  if (rpm >= rpms[n - 1]) { g[n - 1] = 1; return g; }
  let i = 0; while (rpm > rpms[i + 1]) i++;
  let w = Math.log(rpm / rpms[i]) / Math.log(rpms[i + 1] / rpms[i]);
  w = Math.min(1, Math.max(0, (w - 0.15) / 0.7)); w = w * w * (3 - 2 * w);
  g[i] = (1 - w) ** 0.7; g[i + 1] = w ** 0.7; return g;
}
