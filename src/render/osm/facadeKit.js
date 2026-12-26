import * as THREE from 'three';
import { streetKit } from './streetKit.js';
import { KitTiers } from './kitTiers.js';
import { SHUT } from './osmShaders.js';
import { shopUnit, unitsOf, west, OWNER } from './shading/rooms.js';
import { BAY } from './palettes.js';
import { shutterMat } from './shading/facade.js';
import { ivyProto } from '../veg/wallGrowth.js';

// THE FACADE KIT: real 3D pieces on the building walls around you, lined up with the windows the facade shader
// paints (the same storey heights, window boxes and bay counts, see FACADE in osmShaders.js), so up close a wall
// gains depth and from afar the painted version carries on:
//   New York   black iron fire escapes over two bays, a landing at every storey and the stair up to the next
//              (exactly where the shader paints them); window AC units
//   Paris      Haussmann stone balconies with wrought-iron railings (continuous on the 2nd and top storeys) and a
//              balconette at every other French window
//   London     window boxes of flowers under the sills
//   Tokyo      outdoor AC units on the apartment balconies and under the windows
//   Tokyo      small blocks: every window in an aluminium surround on a concrete sill, under a hisashi hood or behind
//              a security grille; some blocks have open-air corridors along a wall, with a steel stair up each storey
//   offices    (every region, under 70 m) deep slab ledges with a sunshade blade at every storey, or mullion fins
//              between the bays, or both
//   shops      (every region but Paris) a 3D shopfront on each ground-floor bay of a shop: pilasters, an aluminium
//              frame and door over the painted glass, a lit fascia box around the sign band; closed bays behind a
//              roller shutter, izakaya bays behind a timber lattice, some under a concrete canopy. Units pick the same
//              shop, shutter and owner's colour the shader paints (rooms.js shopUnit), so the walls carry on past NEAR
// Pieces come from the street kit (blender/build_street.py). Each tile keeps a few fixed pools of instances that
// are refilled, nearest walls first, whenever you have moved a little: only the walls within NEAR metres matter
// (from farther away the painted balconies and fire escapes read just as well).

const NEAR = 100;
const CAP = { fescape_a: 240, fescape_b: 240, balcony: 420, balconette: 640, ac_wall: 700, window_box: 500, balc_jp: 1400, laundry: 220, pipe: 360, meters: 140, sf_frame: 1100, sf_canopy: 260,
  win_hood: 1400, win_grille: 700, corridor: 700, stair_jp: 160, of_ledge: 900, of_fin: 2600 };
// ivy climbing the walls (4 m and 9 m stock patches) and vines spilling from the roof edges (src/render/veg)
const IVY = { ivy_c4: { cap: 700, h: 4, kind: 'climb' }, ivy_c9: { cap: 500, h: 9, kind: 'climb' }, ivy_drape: { cap: 600, h: 6, kind: 'drape' }, ivy_lip: { cap: 400, h: 2.2, kind: 'drape' } };
let ivyGeo = null;
const TALL = new Set([5, 24, 27, 28, 36, 38]); // (osmWorker.js IT)
const GLOW = new Set(['sf_frame', 'corridor']); // pieces with lit parts (the fascia's strip and downlights, corridor lights)
const QSCALE = { low: 0.4, mobile: 0.35, high: 0.7, ultra: 1 }; // the share of each pool used, by the quality setting
const SHADOW = new Set(['fescape_a', 'fescape_b']); // (balcony shadows would cost a second pass over thousands)
// balcony panels (frosted white, pale grey-blue, cream, sage) and downpipes (grey, cream, dark, rust brown)
const PANELS = [[0.92, 0.93, 0.92], [0.74, 0.8, 0.84], [0.93, 0.88, 0.78], [0.76, 0.82, 0.74], [0.86, 0.84, 0.8]];
const PIPES = [[0.62, 0.63, 0.64], [0.88, 0.85, 0.78], [0.22, 0.23, 0.25], [0.55, 0.36, 0.28]];
// corridor and stair steel (cream, chocolate, charcoal, sage, white) and office cladding (white, pale grey, warm grey,
// charcoal, bronze)
const RAILS = [[0.9, 0.86, 0.76], [0.36, 0.26, 0.2], [0.24, 0.25, 0.27], [0.6, 0.7, 0.6], [0.94, 0.94, 0.92]];
const CLAD = [[0.92, 0.92, 0.9], [0.74, 0.76, 0.78], [0.72, 0.67, 0.6], [0.3, 0.31, 0.33], [0.46, 0.36, 0.26]];
const FLOWERS = [[0.95, 0.35, 0.55], [0.98, 0.82, 0.2], [0.92, 0.25, 0.22], [0.96, 0.96, 0.92], [0.7, 0.45, 0.95]];
// per facade style: storey height, the window's bottom and top (fractions of a storey), its width (fraction of a bay)
const ST = { 1: { fh: 3.6, ay: 0.34, ww: 1 }, 2: { fh: 3.0, ay: 0.06, ww: 0.84 }, 3: { fh: 3.2, ay: 0.3, ww: 0.56 }, 4: { fh: 2.9, ay: 0.32, ww: 0.46 }, 6: { fh: 3.5, ay: 0.2, ww: 0.4 }, 7: { fh: 3.2, ay: 0.08, ww: 0.44 } };

// the facade shader's hash (osmShaders.js hh) in 32-bit floats, so a bay here picks what the shader paints there
const f = Math.fround, fr = (x) => f(x - Math.floor(x));
function hh(x, y) {
  let px = fr(f(x * f(443.897))), py = fr(f(y * f(441.423)));
  const d = f(f(px * f(py + f(19.19))) + f(py * f(px + f(19.19))));
  px = f(px + d); py = f(py + d);
  return fr(f(f(px + py) * px));
}
// (the shader's pick: the bay-by-bay choices, the same in both to the last one)
const perm = (x) => { x %= 289; return ((34 * x + 1) * x) % 289; };
const pick = (i, seed, k) => perm(perm(perm(i) + Math.floor(seed * 997 + 0.5)) + k) / 289;
const blindBay = (i, s, seed) => (i + s + Math.floor(seed * 997 + 0.5)) % 2 === 0 && pick(i + s * 64, seed, 31) < 0.45;
const TRIM = [[0.88, 0.42, 0.2], [0.2, 0.5, 0.55], [0.74, 0.22, 0.18], [0.93, 0.7, 0.24], [0.28, 0.28, 0.31], [0.36, 0.55, 0.38]];
const ACC = [[1.0, 0.24, 0.55], [0.1, 0.82, 0.92], [1.0, 0.84, 0.12], [1.0, 0.45, 0.12], [0.56, 0.36, 1.0], [0.3, 0.95, 0.62]];
const accent = (r) => ACC[Math.min(5, Math.floor(fr(r) * 6))];
const toLin = (c) => c.map((v) => Math.min(1, Math.max(0, v)) ** 2.2);

const hash = (a, b, c) => { let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

export class FacadeKit {
  // gnd(t, x, z): the ground under a point of tile t (for the shopfronts, which stand on the street on a slope)
  constructor(mat, quality = () => 'high', glowMat = null, gnd = null) {
    this.mat = mat;
    this.glowMat = glowMat;
    this.gnd = gnd;
    this.quality = quality;
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._p = new THREE.Vector3(); this._s = new THREE.Vector3();
    this._c = new THREE.Color();
  }

  // the tile's pools (made once the street kit has loaded)
  pools(t) {
    if (t.facade) return t.facade;
    const K = streetKit();
    if (!K || !t.data.b?.fwall?.length || !t.base) return null;
    const g = new THREE.Group();
    g.name = 'facade-kit';
    // (each piece in as much shape as can be seen from where you are, and only those in the picture: kitTiers.js)
    const P = {}, tiers = new KitTiers(g);
    for (const [name, cap] of Object.entries(CAP)) {
      const A = K[name];
      if (!A) continue;
      P[name] = [];
      for (const k of [...(A.all ? ['all'] : ['base', 'tint']), ...(GLOW.has(name) && this.glowMat ? ['glow'] : [])]) {
        if (!A[k]) continue;
        const m = new THREE.InstancedMesh(A[k], k === 'glow' ? this.glowMat : this.mat, cap);
        m.name = `facade:${name}:${k}`;
        m.count = 0; m.frustumCulled = false;
        m.castShadow = SHADOW.has(name) && k !== 'glow'; m.receiveShadow = k !== 'glow';
        // (the untinted ones get a white of their own: batches with and without colours on one material had three.js set
        // the material up again at every change from one kind to the other)
        if (k !== 'glow') m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
        m.userData.tint = k !== 'base' && k !== 'glow';
        tiers.take(m);
        P[name].push(m);
      }
    }
    if (this.ivyMat) {
      ivyGeo ||= Object.fromEntries(Object.entries(IVY).map(([k, v], i) => [k, ivyProto(v.kind, v.h, i + 1)]));
      for (const [name, v] of Object.entries(IVY)) {
        // (the patch's own leaves, and where on its wall each one hangs, for the material to keep them off the windows)
        const geo = new THREE.BufferGeometry(), src = ivyGeo[name];
        for (const k in src.attributes) geo.setAttribute(k, src.attributes[k]);
        geo.setIndex(src.index);
        geo.setAttribute('aWall', new THREE.InstancedBufferAttribute(new Float32Array(v.cap * 4), 4));
        geo.setAttribute('aWall2', new THREE.InstancedBufferAttribute(new Float32Array(v.cap * 4), 4));
        const m = new THREE.InstancedMesh(geo, this.ivyMat, v.cap);
        m.name = `facade:${name}`; m.count = 0; m.frustumCulled = false;
        m.castShadow = false; m.receiveShadow = true;
        m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(v.cap * 3), 3);
        m.userData.tint = true;
        g.add(m);
        P[name] = [m];
      }
    }
    let sheet = null;
    if (shutterMat.mat) { // (the roller shutters: a sheet standing on its foot, its middle at 0)
      const geo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), uv = geo.attributes.uv, cap = 320;
      for (let i = 0; i < 4; i++) uv.setXY(i, geo.attributes.position.getX(i), geo.attributes.position.getY(i));
      for (const k of ['aUnit', 'aUnit2']) geo.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4));
      sheet = new THREE.InstancedMesh(geo, shutterMat.mat, cap);
      sheet.name = 'facade:shutters'; sheet.count = 0; sheet.frustumCulled = false; sheet.receiveShadow = true;
      g.add(sheet);
    }
    t.mesh.add(g);
    return (t.facade = { g, P, sheet, tiers, at: null });
  }

  drop(t) {
    if (!t.facade) return;
    t.facade.g.parent?.remove(t.facade.g);
    t.facade.tiers.dispose();
    for (const m of t.facade.g.children) {
      m.dispose();
      if (m === t.facade.sheet) m.geometry.dispose();
      if (!m.geometry.attributes.aWall) continue;
      // (its own wall data goes; the leaves are every tile's, so they are let go of first)
      for (const k in m.geometry.attributes) if (!k.startsWith('aWall')) m.geometry.deleteAttribute(k);
      m.geometry.setIndex(null); m.geometry.dispose();
    }
    t.facade = null;
  }

  // cx, cz: the camera in tile space
  update(t, cx, cz, agl) {
    const F = this.pools(t);
    if (!F) return;
    F.g.visible = agl < 260;
    if (!F.g.visible) return;
    const q = QSCALE[this.quality()] ?? 0.7;
    if (F.at && F.q === q && Math.hypot(cx - F.at.x, cz - F.at.z) < 12) return;
    F.at = { x: cx, z: cz }; F.q = q;
    this.fill(t, F, cx, cz);
    F.tiers.changed();
  }

  fill(t, F, cx, cz) {
    const W = t.data.b.fwall, HID = t.data.b.fhide || [], base = t.base, region = t.data.region || {};
    for (const list of Object.values(F.P)) for (const m of list) m.count = 0;
    this.F = F;
    if (F.sheet) F.sheet.count = 0;
    const cap = {};
    for (const k in CAP) cap[k] = Math.floor(CAP[k] * F.q);
    for (const k in IVY) cap[k] = Math.floor(IVY[k].cap * F.q);
    // the walls within reach, nearest first
    const near = [];
    for (let o = 0; o < W.length; o += 12) {
      const ax = W[o], az = W[o + 1], bx = W[o + 2], bz = W[o + 3];
      const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
      const u = Math.max(0, Math.min(1, ((cx - ax) * dx + (cz - az) * dz) / L2));
      const d = Math.hypot(ax + dx * u - cx, az + dz * u - cz);
      if (d < NEAR) near.push([d, o]);
    }
    near.sort((a, b) => a[0] - b[0]);
    let hid = -Infinity; // how high the building next door stands against the wall in hand: nothing goes on it below that
    const put = (name, x, y, z, rot, sx, tint, sy = 1) => {
      if (y < hid) return false;
      const list = F.P[name];
      if (!list || list[0].count >= cap[name]) return false;
      // (nothing in a station's hall, cut out of the building: hallCut.js. A ledge is as long as its wall: tried along it)
      if (this.open && t.halls?.length) {
        const half = name === 'of_ledge' ? sx / 2 : 0, n = half ? Math.ceil(half / 3) : 0, c = Math.cos(rot), s = Math.sin(rot);
        for (let k = -n; k <= n; k++) { const u = n ? (k / n) * half : 0, h = this.open(t, x + c * u, z - s * u, y + 2.5); if (h != null && y < h) return false; }
        // (a shopfront stands on the pavement and is 4.3 m tall: a highway's deck can come through at its sign)
        if (name.startsWith('sf_')) { const h = this.open(t, x, z, y + 4.5 + 4.6); if (h != null && h - 4.6 - 1.5 < y + 4.4) return false; }
      }
      this._q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, rot);
      this._m.compose(this._p.set(x, y, z), this._q, this._s.set(sx, sy, 1));
      for (const m of list) {
        m.setMatrixAt(m.count, this._m);
        if (m.userData.tint) m.setColorAt(m.count, this._c.setRGB(...(tint || [1, 1, 1])));
        m.count++;
      }
      return true;
    };
    // signs on the walls (vertical signs, tenant boards, billboards) keep their storeys clear of balconies, washing
    // and AC units: [x, z, radius along the wall, from y, to y] (heights above the building's base), per building
    const keep = new Map();
    for (const sg of t.data.b.signs || []) {
      const tx = sg.nz, tz = -sg.nx, w = sg.w || 0, list = keep.get(sg.b) || [];
      if (sg.tower) list.push([sg.x, sg.z, 1.6, 0, 1e4]);
      if (sg.tall) { const e = w / 2 + 0.3 + 0.55; list.push([sg.x + tx * e, sg.z + tz * e, 1.3, 3.5, 9]); }
      if (sg.bill) { const bw = Math.min(sg.wallL - 1, 7.5), bh = Math.min(4.2, bw * 0.62), yb = Math.min(Math.max(sg.h * 0.55, 7.5), sg.h - bh - 1); list.push([sg.x, sg.z, bw / 2 + 0.6, yb - 1, yb + bh + 0.5]); }
      if (sg.round) { const e = -w / 2 - 0.25; list.push([sg.x + tx * e, sg.z + tz * e, 1.4, 3.5, 6]); }
      keep.set(sg.b, list);
    }
    // each building's longest wall in the tile (the one a small block's open corridor runs along)
    if (!F.longest) {
      F.longest = new Map();
      for (let o = 0; o < W.length; o += 12) { const L = Math.hypot(W[o + 2] - W[o], W[o + 3] - W[o + 1]), k = F.longest.get(W[o + 11]); if (!k || L > k[0]) F.longest.set(W[o + 11], [L, o]); }
    }
    const clear = (b, x, z, y0, y1) => { for (const [kx, kz, r, k0, k1] of keep.get(b) || []) if (Math.hypot(x - kx, z - kz) < r && y1 > k0 && y0 < k1) return false; return true; };
    for (const [, o] of near) {
      const ax = W[o], az = W[o + 1], bx = W[o + 2], bz = W[o + 3], nx = W[o + 4], nz = W[o + 5];
      const st = W[o + 6], word = W[o + 7], sd8 = W[o + 8], fl = word & 2 ? word & 255 : word, seed = Math.floor((sd8 - Math.floor(sd8)) * 997 + 0.5) / 997, H = W[o + 9], n = W[o + 10], b = W[o + 11];
      const S = ST[st];
      if (!S || fl & 1) continue;
      const shop = (fl & 2) !== 0, fesc = (fl & 4) !== 0;
      const L = Math.hypot(bx - ax, bz - az), bw = L / n, dxu = (bx - ax) / L, dzu = (bz - az) / L;
      const rs = t.rise?.[b] || 0, yb = base[b] ?? 0, y00 = yb + rs; // storeys are counted from the top of a slope
      const rot = Math.atan2(nx, nz);
      const along = dxu * nz - dzu * nx > 0; // the model's +X runs along the wall's u
      const G = st === 7 ? 4.8 : shop ? 4.3 : S.fh, fh = S.fh;
      const nS = Math.floor((H - rs + 0.05 - G) / fh); // storeys above the ground floor that fit under the roof
      const topS = Math.floor((H - rs - G) / fh + 0.001);
      const at = (u) => [ax + dxu * u * bw, az + dzu * u * bw];
      const id = o / 12;
      // the front door's bay, as the shader has it (-1: none in this wall): nothing on the piers beside it
      const door = (fl >> 8) - 1, atDoor = (i) => door >= 0 && (i === door || (st !== 4 && (i - door) % 9 === 0)), byDoor = (i) => atDoor(i) || atDoor(i - 1);
      hid = HID[id] ? yb + HID[id] - 0.3 : -Infinity;
      if (st === 6 && fesc && region.americas) {
        // fire escapes over bays (i, i + 1) where the shader's bx is 1 (one pair in every five bays)
        for (let i = 0; i + 1 < n; i++) {
          if ((i + Math.floor(seed * 5)) % 5 !== 1) continue;
          const [x, z] = at(i + 1);
          for (let s = 1; s <= nS; s++) {
            const up = s % 2 === 1; // the stair climbs toward increasing u on odd storeys
            put(up === along ? 'fescape_a' : 'fescape_b', x, y00 + G + (s - 1) * fh, z, rot, (2 * bw) / 5.6);
          }
        }
      }
      // East Asian apartments: a real balcony on every bay of most walls, with washing out on some
      const jpBalc = region.asia && st === 2 && hash(id, 99, 7) < 0.85 && bw > 2.2;
      const panel = PANELS[Math.floor(hash(b, 3, 1) * PANELS.length)].map((v) => v ** 2.2);
      // a downpipe from the roof to the pavement at a pier between two bays (two on a long wall)
      if (shop && st !== 7) this.shopfront(t, put, { ax, az, bx, bz, dxu, dzu, bw, n, rot, yb, rs, seed, st, nx, nz, word: Math.floor(word / 256), mask: Math.floor(sd8) });
      if (st === 1) { if (H < 70) this.office(put, { ax, az, dxu, dzu, bw, n, rot, y00, G, fh, nS, yb, H, L, b, id }); continue; }
      if (n >= 2 && (region.asia || region.americas || region.uk) && st !== 7) {
        const pc = PIPES[Math.floor(hash(b, 5, 2) * PIPES.length)].map((v) => v ** 2.2);
        const i1 = 1 + Math.floor(hash(id, 1, 3) * (n - 1));
        for (const i of n >= 6 ? [i1, (i1 + Math.floor(n / 2)) % (n - 1) + 1] : [i1]) {
          const p = byDoor(i) ? [i + 1, i - 1, i + 2, i - 2].find((j) => j > 0 && j < n && !byDoor(j)) : i;
          if (!p) continue;
          const [x, z] = at(p);
          put('pipe', x, yb - 0.2, z, rot, 1, pc, H + 0.2);
        }
      }
      // meters and conduits by the door of a small block (on the pier, not over a window)
      if ((st === 3 || st === 6) && !shop && rs < 0.3 && n >= 2 && (region.asia || region.americas) && hash(id, 2, 9) < 0.55) {
        const i = 1 + Math.floor(hash(id, 4, 4) * (n - 1)), [x, z] = at(i);
        if (!byDoor(i)) put('meters', x, y00, z, rot, 1);
      }
      // small Japanese blocks: an open corridor along some walls (not over a shopfront), a steel stair at its end
      const jpSmall = region.asia && (st === 3 || st === 4);
      const corr = st === 3 && jpSmall && n >= 3 && bw > 2 && F.longest.get(b)?.[1] === o && hash(b, 61, 5) < 0.6;
      const rail = toLin(RAILS[Math.floor(hash(b, 8, 3) * RAILS.length)]);
      const sd = f(seed), tr = Math.min(5, Math.floor(hh(f(sd * f(91.7)), 4.3) * 6));
      const hood = toLin((fl & 32) && hh(sd, 8.8) < 0.45 ? TRIM[tr].map((v) => v * 0.75 + 0.2) : [0.86, 0.85, 0.82]);
      if (corr) {
        const uo = along ? n - 2.4 / bw : 2.4 / bw, [sx2, sz2] = at(uo);
        for (let s = shop ? 1 : 0; s < nS; s++) {
          const ys = s ? y00 + G + (s - 1) * fh : yb;
          put('stair_jp', sx2, ys, sz2, rot, 1, rail, s ? 1 : (y00 + G - yb) / fh);
        }
      }
      // their windows (and a house's): the ground floor's too where it isn't a shop (on the flat), skipping the blind
      // bays the shader leaves on houses
      if (jpSmall) {
        const ws = (S.ww * bw) / 1.46, wsy = st === 4 ? (0.48 * fh) / 1.73 : 1;
        for (let i = 0; i < n; i++) {
          const [x, z] = at(i + 0.5);
          for (let s = shop || rs > 0.3 ? 1 : 0; s <= nS; s++) {
            const y0 = s ? y00 + G + (s - 1) * fh : yb;
            if (corr && s) put('corridor', x, y0, z, rot, bw / 2.6, rail);
            if ((st === 4 && blindBay(i, s, seed)) || (!s && atDoor(i))) continue;
            if (!clear(b, x, z, y0 - yb, y0 - yb + fh)) continue;
            const wy = y0 + S.ay * fh;
            if (corr || (s <= 1 && hash(id, i, 31 + s) < 0.6)) put('win_grille', x, wy, z, rot, ws, null, wsy);
            else put('win_hood', x, wy, z, rot, ws, hood, wsy);
          }
        }
      }
      if (st === 4) continue;
      for (let i = 0; i < n; i++) {
        const [x, z] = at(i + 0.5);
        for (let s = 1; s <= nS; s++) {
          const y0 = y00 + G + (s - 1) * fh, r = hash(id, i, s);
          if (!clear(b, x, z, y0 - yb, y0 - yb + fh)) continue;
          if (st === 7) {
            const cont = s === 2 || s === topS;
            if (cont) put('balcony', x, y0, z, rot, bw / 2.6);
            else if ((i + s) % 2 === 0) put('balconette', x, y0 + S.ay * fh, z, rot, ((S.ww + 0.12) * bw) / 1.4);
          } else if (st === 6 && region.uk && s <= 2 && r < 0.4) {
            put('window_box', x, y0 + S.ay * fh - 0.08, z, rot, Math.min(1.2, (S.ww * bw * 1.15) / 1.0), FLOWERS[Math.floor(hash(i, s, id) * FLOWERS.length)].map((v) => v ** 2.2));
          } else if (region.asia && (st === 2 || st === 3)) {
            if (jpBalc) {
              put('balc_jp', x, y0, z, rot, bw / 3.0, panel);
              if (hash(i, s, id + 7) < 0.16) put('laundry', x, y0 + 0.16, z, rot, Math.min(1, bw / 3.0));
            }
            if (r < 0.42) {
              const off = st === 2 ? (r < 0.21 ? -0.28 : 0.28) * bw : 0; // on the balcony, to one side; under the window
              put('ac_wall', x + dxu * off, y0 + (st === 2 ? (jpBalc ? 0.17 : 0.05) : S.ay * fh - 0.72), z + dzu * off, rot, 1);
            }
          } else if (st === 6 && region.americas && !region.uk && r < 0.1) {
            put('ac_wall', x, y0 + S.ay * fh - 0.15, z, rot, 0.8); // a window unit
          }
        }
      }
    }
    hid = -Infinity;
    if (F.P.ivy_c4) this.ivy(t, F, W, near, base, region, put, clear);
    F.fills = (F.fills || 0) + 1;
    if (F.sheet) {
      F.sheet.visible = F.sheet.count > 0 || F.fills === 1;
      F.sheet.instanceMatrix.needsUpdate = F.sheet.geometry.attributes.aUnit.needsUpdate = F.sheet.geometry.attributes.aUnit2.needsUpdate = true;
    }
    for (const list of Object.values(F.P)) for (const m of list) {
      // (an empty batch costs as much to send as a full one. The ivy is let through once: its shader is made then, behind
      // the loading screen, not when you first come to a green wall)
      m.visible = m.count > 0 || (F.fills === 1 && m.material === this.ivyMat);
      if (!m.count) continue;
      m.instanceMatrix.needsUpdate = true;
      if (m.userData.tint) m.instanceColor.needsUpdate = true;
      const A = m.geometry.attributes;
      if (A.aWall) A.aWall.needsUpdate = A.aWall2.needsUpdate = true;
    }
  }

  // green walls: ivy up from the pavement on some walls (never over a shopfront), vines down from the roof edge on
  // others; more of both in the green cities (Tokyo's back streets, London), fewer in the dry ones. Its leaves keep to
  // the wall between the windows (osmShaders.js ivyMaterial)
  ivy(t, F, W, near, base, region, put, clear) {
    const climb = region.asia ? 0.34 : region.uk ? 0.36 : region.americas ? 0.2 : 0.28, drape = climb * 0.6;
    // (what stands tall against the walls, vending machines, cabinets, crates, stands: no climb over the front of one)
    const it = t.data.rd?.items;
    if (it && t.tallOf !== it) { t.tallOf = it; t.tall = []; for (let i = 0; i + 5 < it.length; i += 6) if (TALL.has(it[i])) t.tall.push(it[i + 1], it[i + 2]); }
    const free = (x, z) => { for (let i = 0, T = t.tall || []; i < T.length; i += 2) if (Math.abs(T[i] - x) < 2.4 && Math.abs(T[i + 1] - z) < 2.4 && Math.hypot(T[i] - x, T[i + 1] - z) < 2.4) return false; return true; };
    for (const [, o] of near) {
      const ax = W[o], az = W[o + 1], bx = W[o + 2], bz = W[o + 3], nx = W[o + 4], nz = W[o + 5];
      const fl = W[o + 7] & 2 ? W[o + 7] & 255 : W[o + 7], H = W[o + 9], b = W[o + 11], id = o / 12;
      const L = Math.hypot(bx - ax, bz - az), st = W[o + 6], shop = (fl & 2) !== 0;
      if (L < 3 || H < 3 || (t.data.b.fhide?.[id] || 0) > (H > 9 ? H - 3 : 0)) continue; // (nor in the gap against the house next door)
      const dxu = (bx - ax) / L, dzu = (bz - az) / L, rot = Math.atan2(nx, nz), yb = base[b] ?? 0, r = hash(id, 77, 13);
      const rs = t.rise?.[b] || 0, bw = L / W[o + 10], dir = dxu * nz - dzu * nx > 0 ? 1 : -1;
      // (the street's level at the wall there, above the building's base: where a climb starts on a slope)
      const lift = (x, z) => (this.gnd && rs > 0.05 ? Math.min(Math.max(this.gnd(t, x, z) - yb, 0), rs) : 0);
      const hang = (name, x, z, u, y, sx, sy, lg) => {
        const m = F.P[name][0], i = m.count;
        if (!put(name, x + nx * 0.02, yb + y, z + nz * 0.02, rot, sx, tint(), sy)) return;
        m.geometry.attributes.aWall.setXYZW(i, u / bw, dir * sx / bw, st + (shop ? 16 : 0), rs);
        m.geometry.attributes.aWall2.setXYZW(i, y, H, lg, W[o + 10] + 512 * (fl >> 8));
      };
      // (a wall of windows is no trellis: leaves kept off the glass were left with the piers between, and stood there as
      // green stripes. On one a plant fills a corner of the ground floor, or spills a little way over the roof's edge in
      // a tuft or two; the tall climbs and the long falls go to the blank walls)
      const blank = (fl & 1) !== 0;
      let ti = 0;
      const tint = () => { const v = 0.8 + hash(id, ti++, 5) * 0.32; return [v * (0.92 + hash(id, ti, 6) * 0.12), v, v * 0.94]; };
      // (none up an office's ribbon of glass; under an apartment block's balconies, not through them)
      if (r < climb * (blank ? 1.6 : 0.6) && !shop && st !== 1 && !t.data.b.fhide?.[id]) {
        const hgt = Math.min(H - 0.4, st === 2 ? 2.8 : blank ? 20 : st === 7 ? 4.2 : 3, 2.5 + hash(id, 3, 21) * 11), name = hgt > 6 ? 'ivy_c9' : 'ivy_c4', sy = Math.min(1.4, Math.max(0.6, hgt / IVY[name].h));
        const cov = blank ? 0.35 + 0.65 * hash(id, 5, 22) : Math.min(0.5, 4 / L), n = Math.max(1, Math.round((L * cov) / 4.2)), u0 = (blank ? hash(id, 6, 23) : Math.round(hash(id, 6, 23))) * L * (1 - cov);
        for (let k = 0; k < n; k++) {
          const u = Math.min(L - 1.5, Math.max(1.5, u0 + (k + 0.5) * (L * cov) / n)), x = ax + dxu * u, z = az + dzu * u;
          if (!clear(b, x, z, 0, hgt) || !free(x, z)) continue;
          const lg = lift(x, z);
          hang(name, x, z, u, lg - 0.05, Math.min(1.3, Math.max(0.6, (L * cov) / n / 4.6)), Math.min(sy, (H - lg) / IVY[name].h), lg);
        }
      } else if (r < climb + drape && H > 6 && st !== 1 && this.quality() !== 'mobile') { // (up at the roof's edge, on a phone's screen: a few leaves)
        const name = blank ? 'ivy_drape' : 'ivy_lip', n = Math.max(1, Math.round(L / 5.2)), sy = blank ? Math.min(1.3, Math.max(0.5, (H * (0.25 + hash(id, 8, 24) * 0.35)) / IVY.ivy_drape.h)) : 0.7 + 0.5 * hash(id, 8, 24);
        for (let k = 0; k < n; k++) {
          if (n > 2 && hash(id, k, 25) < (blank ? 0.3 : 0.68)) continue;
          const u = Math.min(L - 1, Math.max(1, (k + 0.2 + 0.6 * hash(id, k, 26)) * L / n)), x = ax + dxu * u, z = az + dzu * u;
          if (!clear(b, x, z, H - sy * IVY[name].h, H)) continue;
          hang(name, x, z, u, H, Math.min(1.2, L / n / 5) * (blank ? 1 : 0.55 + 0.45 * hash(id, k, 27)), sy, lift(x, z));
        }
      }
    }
  }

  // an office wall above the ground floor: slab ledges (with a sunshade blade over each window band), or deep fins
  // between the bays, or both, in one of the cladding colours per building
  office(put, w) {
    const { ax, az, dxu, dzu, bw, n, rot, y00, G, fh, nS, yb, H, L, b, id } = w;
    const kind = hash(b, 21, 4), clad = toLin(CLAD[Math.floor(hash(b, 22, 6) * CLAD.length)]);
    if (nS < 1) return;
    const mx = ax + dxu * L / 2, mz = az + dzu * L / 2;
    if (kind < 0.8) for (let s = 1; s <= nS; s++) put('of_ledge', mx, y00 + G + (s - 1) * fh + 0.34 * fh - 0.3, mz, rot, L + 0.1, clad);
    if (kind > 0.45) {
      const h = yb + H - (y00 + G);
      for (let i = 0; i <= n; i++) put('of_fin', ax + dxu * i * bw, y00 + G, az + dzu * i * bw, rot, 1, clad.map((v) => v * 0.9), h);
    }
  }

  // one wall's shop ground floor, bay by bay (the shader's: glass up to 3.1 m, the fascia from 3.27 m to 4.21 m)
  shopfront(t, put, w) {
    const { ax, az, bx, bz, dxu, dzu, bw, n, rot, yb, rs, seed } = w;
    // the street under each end of the wall, above the building's base (the shader runs its ground floor between them)
    const lift = (x, z) => (this.gnd && rs > 0.05 ? Math.min(Math.max(this.gnd(t, x, z) - yb, 0), rs) : 0);
    const la = lift(ax, az), lb = lift(bx, bz);
    const sx = bw / 3.0;
    const BW = BAY[w.st] || 3, nu = unitsOf(n, BW), type = Math.floor(w.word / 256) % 16, code = Math.floor(w.word / (256 * 32)) % 4, turn = Math.floor(w.word / (256 * 128));
    let tk = 0; while (tk < 9 && !((w.mask >> tk) & 1)) tk++; // (the unit the mapped shop is in, as the shader finds it)
    for (let k = 0; k < nu; k++) {
      const i0 = Math.floor((k * n) / nu + 0.001), i1 = Math.floor(((k + 1) * n) / nu + 0.001), S = shopUnit(k, n, BW, seed, type, tk, turn, west(code));
      const own = OWNER[S.owner], shut = S.shut <= SHUT.v; // (shut: an empty unit, or outside the shop's hours, as the shader has it)
      const canopy = !shut && S.set !== 1 && hash(k, seed * 101, 5) < 0.2;
      for (let i = i0; i < i1; i++) {
        const u = i + 0.5, x = ax + dxu * u * bw, z = az + dzu * u * bw, y = yb + la + (lb - la) * (u / n);
        put('sf_frame', x, y, z, rot, sx, toLin(own.map((v) => v * 0.8)));
        if (canopy) put('sf_canopy', x, y, z, rot, sx);
      }
      if (!shut || i1 <= i0) continue;
      // one sheet of shutter across the whole unit, just before the frames' middle posts, painted by the shader (its slats, name and dirt): shading/facade.js
      const m = this.F?.sheet, um = (i0 + i1) / 2, wd = (i1 - i0) * bw - 0.16;
      if (!m || m.count >= m.instanceMatrix.count) continue;
      this._q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, rot);
      this._m.compose(this._p.set(ax + dxu * um * bw + w.nx * 0.23, yb + la + (lb - la) * (um / n), az + dzu * um * bw + w.nz * 0.23), this._q, this._s.set(wd, 3.1, 1));
      const A = m.geometry.attributes, c = m.count++;
      m.setMatrixAt(c, this._m);
      A.aUnit.setXYZW(c, S.set, S.owner, S.var, code > 2 ? 1 : code);
      A.aUnit2.setXYZW(c, S.art, k, seed, wd);
    }
  }
}
