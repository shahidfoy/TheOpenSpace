import * as THREE from 'three';
import { resting } from '../liveMatrices.js';
import { StructMesh } from './structMesh.js';
import { nightSign } from './signLight.js';
import { vehicleModel } from '../drive/vehicleModels.js';

// THE WEST EXIT: the forecourt between the station and Route 246. The survey has one bare sheet of asphalt there (its
// islands come and go with the rebuilding of the station). Here it is what it is in the city: a bus terminal, with
// canopied islands, numbered stops, bays painted on the road and buses waiting, a taxi rank along the kerb, and the
// works site beside it behind a printed hoarding, a tower crane standing over it. In the zone's frame (metres east, up,
// south), clear of the through roads. The layout is made up; the lettering is stop numbers and plain words.
const D = [0.514, 0.857], N = [-0.857, 0.514], E0 = [30, 120]; // the kerb in front of the station: along it, out from it, its start
const at = (t, o) => [E0[0] + D[0] * t + N[0] * o, E0[1] + D[1] * t + N[1] * o];
const ISLANDS = [{ o: 9, a: 10, b: 60, w: 1.7, stops: [1, 2, 3] }, { o: 17.6, a: 12, b: 31, w: 1.6, stops: [4] }];
const C = { kerb: 0xd9d4c7, pave: 0xc9b9a6, post: 0x2f6d78, roof: 0xd6d1c4, trim: 0xf07a35, trim2: 0x2a8f95, dark: 0x33363c, lamp: 0xffeccb, seat: 0xf5b916, yellow: 0xf5b916, white: 0xf4f3ee, crane: 0xe5472e, steel: 0x8f989e, box: 0x2a8f95, box2: 0xf07a35, box3: 0xe9e4d6 };

export class WestExit {
  // ground(x, z): the zone's height; mats: { struct, paint }
  constructor(ground, mats) {
    this.group = resting(new THREE.Group()); this.group.name = 'west-exit';
    this.solids = []; this.lights = []; this.seats = [];
    this.ground = ground;
    const B = new StructMesh(), P = new StructMesh();
    this.boards = [];
    for (const I of ISLANDS) this.island(I, B, P);
    this.paint(P);
    this.site(B);
    const m = P.mesh(mats.paint, 'west-exit-paint', false); m.renderOrder = 3;
    this.group.add(B.mesh(mats.struct, 'west-exit'), m, this.signs());
    this.vehicles();
  }
  solid(ring, y0, y1) { this.solids.push({ ring, y0, y1 }); }
  // a run of road paint from a to b (plan points), w wide, following the ground
  stripe(P, a, b, w, col, dash = 0, lift = 0.035) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L, st = dash || 2;
    for (let s = 0; s < L - 0.01; s += dash ? dash * 2 : st) {
      const e = Math.min(L, s + st), q = [[s, -1], [e, -1], [e, 1], [s, 1]].map(([u, k]) => { const x = a[0] + tx * u - tz * k * w / 2, z = a[1] + tz * u + tx * k * w / 2; return [x, this.ground(x, z) + lift, z, u, k]; });
      P.poly(79, col, q, [0, 1, 0]);
    }
  }

  island({ o, a, b, w, stops }, B, P) {
    const G = this.ground, H = 0.2, len = b - a;
    // the platform, a 4 m length at a time so it follows the fall of the forecourt
    for (let t = a; t < b - 0.01; t += 4) {
      const e = Math.min(b, t + 4), y0 = G(...at(t, o)) + H, y1 = G(...at(e, o)) + H;
      const c = (u, k, y) => { const [x, z] = at(u, o + k * w); return [x, y, z]; };
      B.poly(71, C.pave, [[...c(t, -1, y0), 0, t], [...c(e, -1, y1), 0, e], [...c(e, 1, y1), w * 2, e], [...c(t, 1, y0), w * 2, t]], [0, 1, 0]);
      for (const k of [-1, 1]) {
        B.poly(79, C.kerb, [c(t, k, y0), c(e, k, y1), c(e, k, y1 - H - 0.2), c(t, k, y0 - H - 0.2)], [N[0] * k, 0, N[1] * k]);
        // yellow guide blocks along both edges
        const g = (u, y, d) => { const [x, z] = at(u, o + k * (w - d)); return [x, y + 0.012, z]; };
        B.poly(79, C.yellow, [g(t, y0, 0.3), g(e, y1, 0.3), g(e, y1, 0.6), g(t, y0, 0.6)], [0, 1, 0]);
      }
    }
    for (const [t, s] of [[a, -1], [b, 1]]) { const y = G(...at(t, o)) + H, c = (k, dy) => { const [x, z] = at(t, o + k * w); return [x, y + dy, z]; }; B.poly(79, C.kerb, [c(-1, 0), c(1, 0), c(1, -0.4), c(-1, -0.4)], [D[0] * s, 0, D[1] * s]); }
    // the canopy: Y posts every 6 m, a pale roof with a coloured edge, strip lights under it
    const y = Math.max(G(...at(a, o)), G(...at(b, o)));
    const n = Math.round((len - 4) / 6), mid = at((a + b) / 2, o);
    for (let i = 0; i <= n; i++) {
      const t = a + 2 + (i * (len - 4)) / n, [x, z] = at(t, o), g = G(x, z) + H;
      B.tube(79, C.post, [x, g, z], [x, y + 3.0, z], 0.09, 8);
      for (const k of [-1, 1]) { const [px, pz] = at(t, o + k * 1.5); B.tube(79, C.post, [x, y + 2.7, z], [px, y + 3.35, pz], 0.05, 6); }
      if (i < n) { // between the posts: a bench or a glazed screen with the timetable
        const [bx, bz] = at(t + (len - 4) / n / 2, o), bg = G(bx, bz) + H;
        if (i % 2) { this.seats.push({ x: bx, y: bg, z: bz, ry: Math.atan2(N[0], N[1]), h: 0.49, half: 0.95, both: true }); B.box(79, C.seat, [bx, bg + 0.42, bz], D, 1.2, 0.22, 0.07, { bottom: true }); for (const e of [-0.9, 0.9]) B.box(79, C.dark, [bx + D[0] * e, bg, bz + D[1] * e], D, 0.05, 0.18, 0.42); }
        else { B.box(81, 0x9fc6cc, [bx, bg + 0.35, bz], D, 1.4, 0.03, 1.75); B.box(79, C.post, [bx, bg + 2.1, bz], D, 1.45, 0.06, 0.08); for (const e of [-1.4, 1.4]) B.box(79, C.post, [bx + D[0] * e, bg, bz + D[1] * e], D, 0.05, 0.06, 2.15); }
      }
    }
    B.box(75, C.roof, [mid[0], y + 3.35, mid[1]], D, len / 2 + 0.6, w + 0.75, 0.2, { top: 90, topCol: 0x86a9a8, bottom: true, sd: 5 });
    for (const [k, col] of [[-1, C.trim], [1, C.trim2]]) { const [x, z] = at((a + b) / 2, o + k * (w + 0.78)); B.box(79, col, [x, y + 3.28, z], D, len / 2 + 0.62, 0.05, 0.34, { bottom: true }); }
    for (let t = a + 2; t < b - 1; t += 3) { const [x, z] = at(t, o); if (Math.round((t - a - 2) / 3) % 3 === 0) this.lights.push([x, G(x, z) + H, z]); B.box(96, C.lamp, [x, y + 3.3, z], D, 0.9, 0.09, 0.05, { bottom: true }); }
    // the stops: a post with a round number board at each bay, either side
    stops.forEach((s, i) => { const t = a + (i + 0.5) * (len / stops.length), [x, z] = at(t, o - w + 0.35), g = G(x, z) + H; B.tube(79, C.dark, [x, g, z], [x, g + 2.5, z], 0.04, 6); this.boards.push([x, g + 2.35, z, s]); });
    // its bays, painted on the road along it
    stops.forEach((s, i) => {
      const t0 = a + i * (len / stops.length) + 1.2, t1 = t0 + Math.min(12.5, len / stops.length - 2.2), o0 = o - w - 0.35, o1 = o0 - 3.1;
      for (const [p, q] of [[[t0, o0], [t1, o0]], [[t0, o1], [t1, o1]], [[t0, o0], [t0, o1]], [[t1, o0], [t1, o1]]]) this.stripe(P, at(...p), at(...q), 0.15, C.yellow);
    });
    const r = [];
    for (const [t, k] of [[a, -1], [b, -1], [b, 1], [a, 1]]) r.push(...at(t, o + k * w));
    this.solid(r, y - 1.2, y + H - 0.02);
  }

  paint(P) {
    // the bus lane's brick-red surfacing, as Tokyo's are
    this.stripe(P, at(6, 2.5), at(70, 2.5), 3.7, 0xb96a52, 0, 0.018);
    // the through roads over the forecourt (the map's own lines, both ways round): edge lines, a dashed middle
    const ways = [[[5, 119], [13, 134], [15, 141], [14, 150], [12, 158], [10, 167], [10, 174], [14, 185], [18, 197], [22, 206], [26, 214]], [[13, 208], [9, 198], [2, 183], [-4, 171], [-7, 162], [-9, 152], [-13, 140], [-17, 126], [-19, 117], [-22, 102], [-24, 80]]];
    for (const W of ways) for (let i = 0; i + 1 < W.length; i++) {
      const [a, b] = [W[i], W[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
      this.stripe(P, a, b, 0.14, C.white, 2.5);
      for (const k of [-3.4, 3.4]) this.stripe(P, [a[0] + n[0] * k, a[1] + n[1] * k], [b[0] + n[0] * k, b[1] + n[1] * k], 0.14, C.white);
      if (i % 3 === 1) for (const k of [-1.7]) { // an arrow in the lane
        const m = [(a[0] + b[0]) / 2 + n[0] * k, (a[1] + b[1]) / 2 + n[1] * k], t = [n[1], -n[0]], p = (u, s) => { const x = m[0] + t[0] * u + n[0] * s, z = m[1] + t[1] * u + n[1] * s; return [x, this.ground(x, z) + 0.035, z]; };
        P.poly(79, C.white, [p(-1.6, -0.09), p(0.5, -0.09), p(0.5, 0.09), p(-1.6, 0.09)], [0, 1, 0]); P.poly(79, C.white, [p(0.5, -0.38), p(1.7, 0), p(0.5, 0.38)], [0, 1, 0]);
      }
    }
    // the hatched dead ground between the terminal and the through road, edged in yellow
    for (let k = 0; k < 9; k++) this.stripe(P, [22.5 + k * 1.05, 163 + k * 1.75], [27 + k * 1.05, 160.5 + k * 1.75], 0.45, C.white);
    this.stripe(P, [22, 163.5], [31.5, 179.5], 0.16, C.yellow); this.stripe(P, [27.6, 160], [36.5, 174.8], 0.16, C.yellow);
    // the way round: a dashed lane line up the outside, hatching at the islands' noses, arrows
    this.stripe(P, at(2, 4.4), at(70, 4.4), 0.14, C.white, 3);
    this.stripe(P, at(4, 0.5), at(70, 0.5), 0.14, C.white);
    for (const I of ISLANDS) for (const [t, s] of [[I.a, -1], [I.b, 1]]) for (let k = 1; k < 6; k++) this.stripe(P, at(t + s * k * 0.9, I.o - I.w * (1 - k / 7)), at(t + s * (k * 0.9 + 0.7), I.o + I.w * (1 - k / 7)), 0.22, C.white);
    for (const t of [6, 34, 64]) { // straight-on arrows, going the way the buses go
      const c = at(t, 2.6), p = (u, k) => { const x = c[0] - D[0] * u + N[0] * k, z = c[1] - D[1] * u + N[1] * k; return [x, this.ground(x, z) + 0.035, z]; };
      P.poly(79, C.white, [p(-2.2, -0.1), p(0.6, -0.1), p(0.6, 0.1), p(-2.2, 0.1)], [0, 1, 0]); P.poly(79, C.white, [p(0.6, -0.42), p(2, 0), p(0.6, 0.42)], [0, 1, 0]);
    }
    // a crossing from the station front over to the first island
    for (let k = 0; k < 6; k++) this.stripe(P, at(35 - 1.8, 1.1 + k * 1.05), at(35 + 1.8, 1.1 + k * 1.05), 0.52, C.white);
  }

  // the works: a printed hoarding round it, site cabins, pipes, and the crane
  site(B) {
    const G = this.ground, ring = [[36, 181], [58, 184.5], [62.5, 197.5], [37, 198.5]];
    const cx = 48, cz = 190;
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % 4], L = Math.hypot(q[0] - p[0], q[1] - p[1]), t = [(q[0] - p[0]) / L, (q[1] - p[1]) / L];
      let n = [t[1], -t[0]]; if ((p[0] - cx) * n[0] + (p[1] - cz) * n[1] < 0) n = [-n[0], -n[1]];
      const y0 = G(...p) - 0.1, y1 = G(...q) - 0.1, sd = i * 3 + 1;
      for (const s of [1, -1]) {
        const e = s > 0 ? 0.05 : -0.05;
        B.poly(s > 0 ? 100 : 75, C.white, [[p[0] + n[0] * e, y0, p[1] + n[1] * e, 0, 0], [q[0] + n[0] * e, y1, q[1] + n[1] * e, L, 0], [q[0] + n[0] * e, y1 + 3, q[1] + n[1] * e, L, 3], [p[0] + n[0] * e, y0 + 3, p[1] + n[1] * e, 0, 3]], [n[0] * s, 0, n[1] * s], sd);
      }
      B.poly(79, C.trim, [[p[0] - n[0] * 0.1, y0 + 3, p[1] - n[1] * 0.1], [q[0] - n[0] * 0.1, y1 + 3, q[1] - n[1] * 0.1], [q[0] + n[0] * 0.1, y1 + 3, q[1] + n[1] * 0.1], [p[0] + n[0] * 0.1, y0 + 3, p[1] + n[1] * 0.1]], [0, 1, 0]);
      for (let s = 1.5; s < L; s += 3) { const x = p[0] + t[0] * s, z = p[1] + t[1] * s; B.box(96, [C.lamp, 0xff4f3a][(s / 3 | 0) % 2], [x, G(x, z) + 2.95, z], t, 0.08, 0.08, 0.2); }
      this.solid([p[0] + n[0] * 0.15, p[1] + n[1] * 0.15, q[0] + n[0] * 0.15, q[1] + n[1] * 0.15, q[0] - n[0] * 0.15, q[1] - n[1] * 0.15, p[0] - n[0] * 0.15, p[1] - n[1] * 0.15], Math.min(y0, y1), Math.max(y0, y1) + 3);
    });
    const g = G(cx, cz);
    // cabins, two storeys of them, with windows and an outside stair
    [[41, 186, 0, C.box], [41, 189.2, 0, C.box3], [41, 186, 2.6, C.box3], [41, 189.2, 2.6, C.box2]].forEach(([x, z, y, col], i) => {
      B.box(75, col, [x, g + y, z], [1, 0], 2.9, 1.25, 2.5, { top: 79, topCol: C.steel, sd: i + 20 });
      for (const e of [-1.4, 1.2]) B.box(81, 0x9fc6cc, [x + e, g + y + 0.95, z + 1.26], [1, 0], 0.7, 0.02, 0.95);
    });
    for (let i = 0; i < 7; i++) B.box(79, C.steel, [44.4 + i * 0.3, g + 2.4 - i * 0.36, 187], [1, 0], 0.16, 0.45, 0.05, { bottom: true });
    for (let i = 0; i < 9; i++) { const r = Math.floor(i / 5), k = i - r * 5; B.tube(79, C.steel, [50 + k * 0.62 + r * 0.31, g + 0.3 + r * 0.54, 186.5], [50 + k * 0.62 + r * 0.31, g + 0.3 + r * 0.54, 191.5], 0.29, 10); }
    // the tower crane: a red and white lattice mast, a jib over the station, a counter-jib with its weights, a cab
    const mx = 53, mz = 194.5, hM = 58, seg = 2.9, r = 0.9;
    B.box(76, C.kerb, [mx, g - 0.2, mz], [1, 0], 2.2, 2.2, 1.0);
    for (let i = 0; i * seg < hM; i++) {
      const y0 = g + 0.8 + i * seg, y1 = y0 + seg, col = i % 4 < 2 ? C.crane : C.white, cs = [[-r, -r], [r, -r], [r, r], [-r, r]];
      cs.forEach(([a, b], k) => { const [c, d] = cs[(k + 1) % 4]; B.tube(79, col, [mx + a, y0, mz + b], [mx + a, y1, mz + b], 0.11, 5); B.tube(79, col, [mx + a, y0, mz + b], [mx + c, y1, mz + d], 0.055, 4); B.tube(79, col, [mx + a, y1, mz + b], [mx + c, y1, mz + d], 0.055, 4); });
    }
    const top = g + 0.8 + Math.ceil(hM / seg) * seg, J = [-0.55, -0.835], K = [0.835, -0.55];
    const lattice = (L0, L1, w, h, step) => {
      const p = (s, k, y) => [mx + J[0] * s + K[0] * k, top + 1 + y, mz + J[1] * s + K[1] * k];
      let i = 0;
      for (let s = L0; Math.abs(s - L1) > 0.01; s += step, i++) {
        const e = s + step, col = i % 4 < 2 ? C.crane : C.white;
        for (const [k, y] of [[-w, 0], [w, 0], [0, h]]) B.tube(79, col, p(s, k, y), p(e, k, y), 0.08, 5);
        for (const k of [-w, w]) { B.tube(79, col, p(s, k, 0), p((s + e) / 2, 0, h), 0.045, 4); B.tube(79, col, p((s + e) / 2, 0, h), p(e, k, 0), 0.045, 4); }
        B.tube(79, col, p(s, -w, 0), p(e, w, 0), 0.045, 4);
      }
      return p;
    };
    const p = lattice(0, 42, 0.7, 1.5, 3); lattice(0, -15, 0.7, 1.0, -3);
    B.box(79, C.white, [mx + K[0] * 1.5, top - 1.4, mz + K[1] * 1.5], J, 1.0, 0.75, 2.1, { bottom: true }); B.box(81, 0x9fc6cc, [mx + K[0] * 1.5 + J[0] * 0.2, top - 0.8, mz + K[1] * 1.5 + J[1] * 0.2], J, 0.9, 0.78, 1.1);
    for (const s of [-14, -12.4]) { const q = p(s, 0, -1.7); B.box(76, C.steel, q, J, 0.65, 0.9, 2.4, { bottom: true }); }
    const apex = [mx, top + 8, mz];
    for (const a of [-0.7, 0.7]) B.tube(79, C.crane, p(0, a, 0), apex, 0.1, 5);
    for (const s of [18, 36, -13]) B.tube(79, C.dark, apex, p(s, 0, 1.4), 0.035, 4);
    const tr = p(27, 0, -0.1); B.box(79, C.dark, [tr[0], tr[1] - 0.3, tr[2]], J, 0.7, 0.7, 0.3, { bottom: true }); B.tube(79, C.dark, tr, [tr[0], tr[1] - 26, tr[2]], 0.035, 4); B.box(79, C.yellow, [tr[0], tr[1] - 27, tr[2]], J, 0.3, 0.2, 1.0, { bottom: true });
    for (const q of [apex, p(42, 0, 1.5)]) B.box(96, 0xff3a2a, q, J, 0.18, 0.18, 0.3);
    this.solid([mx - 2.2, mz - 2.2, mx + 2.2, mz - 2.2, mx + 2.2, mz + 2.2, mx - 2.2, mz + 2.2], g - 1, g + 0.8);
  }

  // the stops' boards: a number in a ring over のりば, lit
  signs() {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 256;
    const g = c.getContext('2d'), F = "'Hiragino Sans','Yu Gothic','Meiryo','Noto Sans JP',sans-serif", col = ['#ff2e88', '#19a5b8', '#ff7a1f', '#7a4dff'];
    for (let i = 0; i < 4; i++) {
      const x = i * 256;
      g.fillStyle = '#f7f3e8'; g.fillRect(x, 0, 256, 256); g.fillStyle = col[i]; g.fillRect(x, 0, 256, 168);
      g.fillStyle = '#121016'; g.fillRect(x, 164, 256, 8);
      g.save(); g.translate(x + 92, 88); g.transform(1, 0, -0.16, 1, 0, 0); g.font = `900 150px Arial Black, ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 22; g.strokeStyle = '#121016'; g.strokeText(i + 1, 0, 4); g.fillStyle = '#fff'; g.fillText(i + 1, 0, 4); g.restore();
      g.fillStyle = '#fff'; g.font = `900 46px ${F}`; g.textAlign = 'center'; g.fillText('バス', x + 196, 66); g.fillText('BUS', x + 196, 122);
      g.fillStyle = '#121016'; g.font = `900 58px ${F}`; g.fillText('のりば', x + 128, 226);
      g.strokeStyle = '#121016'; g.lineWidth = 12; g.strokeRect(x + 6, 6, 244, 244);
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const pos = [], uv = [], idx = [], S = 0.85;
    for (const [x, y, z, n] of this.boards) for (const f of [1, -1]) {
      const s = pos.length / 3; // (square to the way you walk along the island, readable from both sides)
      for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const k = (a - 0.5) * S * f; pos.push(x + N[0] * k - D[0] * 0.03 * f, y + (b - 0.1) * S, z + N[1] * k - D[1] * 0.03 * f); uv.push((n - 1 + a) / 4, b); }
      idx.push(s, s + 1, s + 2, s, s + 2, s + 3);
    }
    const G = new THREE.BufferGeometry();
    G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G.setIndex(idx);
    const m = new THREE.Mesh(G, nightSign(new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide, color: 0xe8e8e8 })));
    m.frustumCulled = false; m.name = 'west-exit-boards';
    return m;
  }

  // buses at their stops, a rank of taxis by the kerb
  vehicles() {
    const yaw = Math.atan2(D[0], D[1]) + Math.PI; // (facing back along the kerb: −z is a model's front)
    const put = (type, t, o, L, w, h) => {
      const [x, z] = at(t, o);
      vehicleModel(type).then((m) => {
        const g = new THREE.Group(); g.add(m);
        // (sat on the forecourt's fall)
        const y0 = this.ground(...at(t - 3, o)), y1 = this.ground(...at(t + 3, o));
        g.position.set(x, (y0 + y1) / 2 + 0.02, z); g.rotation.set(Math.atan2(y0 - y1, 6), yaw + Math.PI, 0, 'YXZ');
        this.group.add(g); g.updateMatrix();
        // (yours to drive off in: streetRides.js)
        const it = { g, type, model: m.userData.real, hw: w / 2, hl: L / 2, paint: m.userData.rig?.paint?.color.getHex() ?? null, off: () => { g.removeFromParent(); this.standing.splice(this.standing.indexOf(it), 1) }, solid: box };
        (this.standing ||= []).push(it);
      }).catch(() => {});
      const r = [];
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) r.push(...at(t + a * L / 2, o + b * w / 2));
      const g = this.ground(x, z);
      const box = { ring: r, y0: g - 0.5, y1: g + h }; this.solids.push(box);
    };
    put('bus', 18.5, 9 - 1.7 - 1.95, 10.5, 2.5, 3); put('bus', 51, 9 - 1.7 - 1.95, 10.5, 2.5, 3); put('bus', 20, 17.6 - 1.6 - 1.95, 10.5, 2.5, 3);
    for (const t of [44, 50, 56, 62]) put('tokyotaxi', t, 1.75, 4.6, 1.8, 1.6);
  }
}
