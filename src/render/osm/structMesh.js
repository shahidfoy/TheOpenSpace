import * as THREE from 'three';

// A builder for the built structures drawn by structMaterial (osmShaders.js): flat-shaded polygons that each say what
// they are (kind), where on it each corner is (metres along, metres up) and their paint.
const lin = new Map();
const colour = (h) => { let c = lin.get(h); if (!c) lin.set(h, (c = new THREE.Color(h))); return c; }; // (three keeps it linear)

export class StructMesh {
  constructor() { this.P = []; this.N = []; this.C = []; this.S = []; this.I = []; }
  // a convex polygon, corners [x, y, z, u, v]; out: a direction its front should face (its winding is made to agree)
  poly(kind, col, pts, out, sd = 0) {
    const [a, b, c] = pts, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    let nx = 0, ny = 0, nz = 0, l = 0;
    for (let k = 2; k < pts.length && l < 1e-6; k++) {
      const q = pts[k], vx = q[0] - a[0], vy = q[1] - a[1], vz = q[2] - a[2];
      nx = uy * vz - uz * vy; ny = uz * vx - ux * vz; nz = ux * vy - uy * vx; l = Math.hypot(nx, ny, nz);
    }
    void c;
    if (l < 1e-6) return;
    nx /= l; ny /= l; nz /= l;
    const flip = nx * out[0] + ny * out[1] + nz * out[2] < 0;
    if (flip) { nx = -nx; ny = -ny; nz = -nz; }
    const s = this.P.length / 3, cc = colour(col);
    for (const q of pts) { this.P.push(q[0], q[1], q[2]); this.N.push(nx, ny, nz); this.C.push(cc.r, cc.g, cc.b); this.S.push(kind, q[3] || 0, q[4] || 0, sd); }
    for (let k = 1; k + 1 < pts.length; k++) if (flip) this.I.push(s, s + k + 1, s + k); else this.I.push(s, s + k, s + k + 1);
  }
  // a box: centre of its foot o, half sizes along t (tx, tz) and across it, height h; kinds for its walls and its top
  box(kind, col, o, t, hl, hw, h, { top = kind, topCol = col, bottom = false, sd = 0, v0 = 0 } = {}) {
    const [x, y, z] = o, [tx, tz] = t, nx = -tz, nz = tx;
    const c = (a, b, dy) => [x + tx * a * hl + nx * b * hw, y + dy, z + tz * a * hl + nz * b * hw];
    const side = (p, q, out, L) => this.poly(kind, col, [[...c(...p, 0), 0, v0], [...c(...q, 0), L, v0], [...c(...q, h), L, v0 + h], [...c(...p, h), 0, v0 + h]], out, sd);
    side([-1, 1], [1, 1], [nx, 0, nz], hl * 2); side([-1, -1], [1, -1], [-nx, 0, -nz], hl * 2);
    side([1, -1], [1, 1], [tx, 0, tz], hw * 2); side([-1, -1], [-1, 1], [-tx, 0, -tz], hw * 2);
    const cap = (dy, up) => this.poly(top, topCol, [[...c(-1, -1, dy), 0, 0], [...c(1, -1, dy), hl * 2, 0], [...c(1, 1, dy), hl * 2, hw * 2], [...c(-1, 1, dy), 0, hw * 2]], [0, up, 0], sd);
    cap(h, 1); if (bottom) cap(0, -1);
  }
  // a round post or pipe from a to b
  tube(kind, col, a, b, r, n = 8, sd = 0) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(); d.normalize();
    const p = new THREE.Vector3(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize(), q = d.clone().cross(p);
    const at = (o, k) => { const t = (k / n) * Math.PI * 2, c = Math.cos(t) * r, s = Math.sin(t) * r; return [o[0] + p.x * c + q.x * s, o[1] + p.y * c + q.y * s, o[2] + p.z * c + q.z * s]; };
    for (let k = 0; k < n; k++) {
      const t = ((k + 0.5) / n) * Math.PI * 2, o = [p.x * Math.cos(t) + q.x * Math.sin(t), p.y * Math.cos(t) + q.y * Math.sin(t), p.z * Math.cos(t) + q.z * Math.sin(t)];
      const w = (r * Math.PI * 2) / n;
      this.poly(kind, col, [[...at(a, k), k * w, 0], [...at(a, k + 1), (k + 1) * w, 0], [...at(b, k + 1), (k + 1) * w, L], [...at(b, k), k * w, L]], o, sd);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    g.setAttribute('aSt', new THREE.Float32BufferAttribute(this.S, 4));
    g.setIndex(this.I);
    return g;
  }
  mesh(mat, name, cast = true) {
    const m = new THREE.Mesh(this.geometry(), mat);
    m.geometry.computeBoundingSphere(); m.geometry.boundingSphere.radius += 5;
    m.name = name; m.castShadow = cast; m.receiveShadow = true; // (bent with the Earth in the shader: the 5 m)
    return m;
  }
}
