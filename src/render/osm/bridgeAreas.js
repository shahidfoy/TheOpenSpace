// THE BRIDGES AS THEY ARE MAPPED, by their outlines: [flat ring, x0, z0, x1, z1] in metres
export function bridgeAreas(layer, k, S) {
  const out = [];
  for (let i = 0; i < layer.length; i++) {
    const f = layer.feature(i); if (f.type !== 3 || f.properties.class !== 'bridge') continue;
    for (const r of f.loadGeometry()) {
      const P = r.flatMap((q) => [q.x * k, q.y * k]), X = r.map((q) => q.x * k), Z = r.map((q) => q.y * k), b = [Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z)];
      if (b[2] > -50 && b[3] > -50 && b[0] < S + 50 && b[1] < S + 50) out.push([P, ...b]);
    }
  }
  return out;
}
export const areaAt = (areas, x, z) => areas.find(([P, a, b, c, d]) => x > a && x < c && z > b && z < d && inPoly(x, z, P));
// does this way (x[], z[]) run over one of them?
export const flatOn = (areas, x, z) => x.some((v, i) => i && !!areaAt(areas, (v + x[i - 1]) / 2, (z[i] + z[i - 1]) / 2));
export function inPoly(x, z, P) { // P: flat [x, z, ...]
  let c = false;
  for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) {
    const xi = P[i], zi = P[i + 1], xj = P[j], zj = P[j + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
