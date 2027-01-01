import * as THREE from 'three';

// THE PAINT ON THE TWO STREETS THAT COME DOWN TO THE SCRAMBLE. The survey's markings stop short of them: bare asphalt, from
// the zebra to the next corner. Read off GSI's aerial photo (seamlessphoto, zoom 18: half a metre to the dot), whose kerbs
// and ours lie within half a metre of each other. Jingu-dori's brick-red lane along its west kerb, its middle and its
// lanes (the two between the middle and the east kerb lay in shadow there: shared out evenly); Dogenzaka's two solid
// lines with a lane between them, and its dashes; the red patch at the kerb by the west zebra, which every photo taken
// from that corner has in front. In the square's metres, x east, z south: [points, width, colour, dash (m, 0 solid)]
const RED = 0x8c6054, WHITE = 0xe6e6e0;
const kerb = [[-88, 20], [-78, 18], [-66, 15.5], [-54, 13], [-42, 10], [-30, 7.1]], beside = (o, a, b) => kerb.filter(([z]) => z >= a && z <= b).map(([z, x]) => [x + o, z]);
const at = (z) => { const i = Math.max(1, kerb.findIndex((k) => k[0] >= z)), [a, b] = [kerb[i - 1], kerb[i]]; return b[1] + ((a[1] - b[1]) * (b[0] - z)) / (b[0] - a[0]); };
export const PAINT = [
  [[[at(-57) + 2.7, -57], ...beside(2.7, -54, -30)], 4.5, RED, 0],
  [beside(5.3, -88, -30), 0.15, WHITE, 0], [beside(5.75, -88, -66), 0.15, WHITE, 0],
  [beside(8.8, -88, -54), 0.14, WHITE, 5], [beside(12, -88, -54), 0.14, WHITE, 5],
  [beside(8.8, -54, -30), 0.14, WHITE, 0], [beside(12, -54, -30), 0.14, WHITE, 0],
  [[[-84, -4.6], [-75, -6], [-60, -7.1], [-45, -6.6], [-32, -6.2]], 0.15, WHITE, 0],
  [[[-84, -0.8], [-75, -2.2], [-65, -3.4], [-54, -3.7], [-32, -3]], 0.15, WHITE, 0],
  [[[-84, -8.4], [-70, -10.1], [-45, -10.1], [-32, -9.4]], 0.14, WHITE, 5], [[[-80, 1.2], [-58, -0.4], [-45, -0.4], [-36, 0.2]], 0.14, WHITE, 5],
  [[[-33.6, 2.3], [-28.9, 2.9]], 3.6, RED, 0],
];

// laid on the ground it is given, a piece every metre and a half; the white over the red
export function scramblePaint(ground, mat) {
  const P = [], C = [], I = [], c = new THREE.Color();
  for (const [pts, w, hex, dash] of PAINT) {
    c.set(hex);
    let run = 0;
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = Math.ceil(L / (dash ? 1.25 : 1.5)), rows = w > 1 ? 3 : 1;
      for (let k = 0; k < n; k++) {
        const t0 = (L * k) / n, t1 = (L * (k + 1)) / n;
        if (dash && Math.floor((run + (t0 + t1) / 2) / dash) % 2) continue;
        for (let r = 0; r < rows; r++) {
          const o0 = -w / 2 + (w * r) / rows, o1 = o0 + w / rows, v = P.length / 3;
          for (const [t, o] of [[t0, o0], [t0, o1], [t1, o1], [t1, o0]]) { const x = a[0] + d[0] * t - d[1] * o, z = a[1] + d[1] * t + d[0] * o; P.push(x, ground(x, z) + (hex === RED ? 0.014 : 0.02), z); C.push(c.r, c.g, c.b); }
          I.push(v, v + 1, v + 2, v, v + 2, v + 3);
        }
      }
      run += L;
    }
  }
  const g = new THREE.BufferGeometry(), N = new Float32Array(P.length); for (let i = 1; i < N.length; i += 3) N[i] = 1;
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I); g.computeBoundingSphere(); g.boundingSphere.radius += 5;
  const m = new THREE.Mesh(g, mat); m.name = 'scramble-paint'; m.receiveShadow = true; m.renderOrder = 3;
  return m;
}
