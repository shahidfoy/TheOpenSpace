import * as THREE from 'three';
import { gpuOnly, packedNormals, lean } from '../lean.js';
import { propMaterial, glowMaterial } from './osmShaders.js';
import { loadKitFile } from './streetKit.js';
import { KIND, PLACES, LINES, LINE_H, SHOP_BOX, FALLEN_FRAGMENT, FRAGMENT_AT } from '../../data/heroStretch.js';

// THE FINISHED STRETCH: the avenue's lamps and banners, the bus stop, the ramen cart, the cabinets, bikes, machines and
// shutters from Hachiko's square to the 109, each set by hand (src/data/heroStretch.js). It never moves, so everything
// in a cell of the street is put together into one shape: a cell is one draw call for what is painted and one for what
// is lit, however many pieces stand in it. Three tiers: the full pieces round you, the light ones further off, and
// beyond FEW the small things not at all. A phone has only the light ones, and only the large among them.
const CELL = 22, FAR = 260; // m
const NEAR = { ultra: 30, high: 20, medium: 10 }, FEW = { ultra: 60, high: 45, medium: 30 }, CAST = 60;
const D2R = Math.PI / 180;
// the shops' stands, by what the converter put there (streetProps.js ITEM), and what stands there now
const SWAP = { 24: ['stand_a', 'stand_b', 'stand_c', 'stand_d'], 41: ['flag_a', 'flag_c', 'flag_b'], 42: ['flag_b', 'flag_a', 'flag_c'] };
const PAINT = { scooter: [0xf1ebdc, 0xf2b01e, 0x9ccfc4], vend_pair: [0xf1ebdc, 0xff5a1f, 0x35c4e8] };

export class HeroStretch {
  // z: the zone; ground(x, z): the street's height there; props: the street furniture's materials (StreetProps)
  constructor(z, ground, props, quality) {
    this.group = new THREE.Group(); this.group.name = 'hero-stretch';
    this.props = props; this.ground = ground; this.quality = quality;
    this.kinds = KIND; this.paint = PAINT;
    this.cells = [];
    z.group.add(this.group);
    const all = [...PLACES, ...(FALLEN_FRAGMENT ? [FRAGMENT_AT] : [])].map(([t, x, s, a]) => ({ t, x, z: s, a: a * D2R, y: ground(x, s) }));
    // the lines over the street: a metre of cord, flag and lamp at a time, each tilted along the line's sag
    for (const [x0, z0, x1, z1, sag] of LINES) {
      const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L), y0 = ground(x0, z0) + LINE_H, y1 = ground(x1, z1) + LINE_H;
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        all.push({ t: 'garland_' + 'abac'[i % 4], x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t, a: Math.atan2(z0 - z1, x1 - x0), y: y0 + (y1 - y0) * t - sag * 4 * t * (1 - t), tilt: (y1 - y0 - sag * 4 * (1 - 2 * t)) / L, dir: [(x1 - x0) / L, (z1 - z0) / L] });
      }
    }
    // the stands and flags of the shops along here: taken from the converter's list, put back as ours on the same spots
    const S = z.meta.shops || [], keep = [];
    for (let i = 0; i < S.length; i += 6) {
      const L = SWAP[S[i]], x = S[i + 1], s = S[i + 2];
      if (!L || x < SHOP_BOX[0] || x > SHOP_BOX[2] || s < SHOP_BOX[1] || s > SHOP_BOX[3]) { for (let q = 0; q < 6; q++) keep.push(S[i + q]); continue; }
      if (PLACES.some(([t, a, b]) => t.startsWith('shutter') && Math.hypot(a - x, b - s) < 2)) continue; // (nothing trades in front of a shut door)
      all.push({ t: L[Math.floor(Math.abs(x * 3.1 + s * 1.7)) % L.length], x, z: s, a: S[i + 3], y: S[i + 4] });
    }
    if (z.meta.shops) z.meta.shops = keep;
    // what each stands on is known before its shape is in: people, the crossing's crowd and you go round it from the
    // start (plateau.js collidersNear)
    for (const P of all) {
      const B = KIND[P.t].box;
      if (!B) continue;
      const c = Math.cos(P.a), s = Math.sin(P.a), ring = [];
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const a = u * B[0], b = v * B[1] + B[3]; ring.push(P.x + c * a + s * b, P.z - s * a + c * b); }
      z.solids.push({ ring, y0: P.y - 0.3, y1: P.y + B[2] });
    }
    // (its lamps light the ground and the people under them like the survey's own: lightPools.js, nightLights.js)
    if (z.meta.lights) z.meta.lights = z.meta.lights.concat(all.filter((P) => P.t === 'lamp').map((P) => [P.x, P.y, P.z]));
    loadKitFile('shibuya_kit.glb', { print: true }).then((kit) => this.build(kit, all)).catch((e) => console.warn('the Shibuya kit failed to load', e));
  }

  build(kit, all) {
    const small = lean(), P0 = this.props, map = Object.values(kit)[0].map;
    // the picture: from a phone's memory at half its size
    if (small && map.image?.width) { const c = document.createElement('canvas'); c.width = map.image.width / 2; c.height = map.image.height / 2; c.getContext('2d').drawImage(map.image, 0, 0, c.width, c.height); map.image = c; map.needsUpdate = true; }
    map.anisotropy = small ? 2 : 8;
    this.mat = propMaterial(P0.U, P0.ramp, { vertexColors: true, map });
    // what is lit shines in its picture's own colours
    const G = this.glow = glowMaterial(P0.U, P0.ramp), made = G.onBeforeCompile;
    G.name = 'osm-hero-glow'; G.map = map;
    G.onBeforeCompile = (sh, r) => {
      made(sh, r);
      sh.fragmentShader = sh.fragmentShader.replace('emissive * signGlow(vColor.rgb)', 'vec3(0.0)').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = emissive * signGlow(diffuseColor.rgb);');
    };
    this.fill(kit, all);
    map.onUpdate = () => { map.source.data?.close?.(); map.onUpdate = null; };
  }

  // the pieces put together, cell by cell (its own step: cityStretch.js does it again when the ground under a city changes)
  fill(kit, all) {
    const small = lean(), cells = new Map();
    for (const p of all) {
      const big = !!this.kinds[p.t].big;
      if (small && !big) continue;
      const k = Math.floor(p.x / CELL) + ',' + Math.floor(p.z / CELL);
      let c = cells.get(k);
      if (!c) cells.set(k, (c = { x0: Math.floor(p.x / CELL) * CELL, z0: Math.floor(p.z / CELL) * CELL, big: [], small: [] }));
      c[big ? 'big' : 'small'].push(p);
    }
    for (const c of cells.values()) {
      const e = { x0: c.x0, z0: c.z0, near: [], far: [], few: [], state: -1 };
      if (!small) this.meshes(kit, [...c.big, ...c.small], '', e.near);
      this.meshes(kit, c.big, '__lo', e.far);
      if (!small) this.meshes(kit, c.small, '__lo', e.few);
      this.cells.push(e);
    }
  }

  // the pieces P of one tier, as one painted and one lit mesh
  meshes(kit, P, tier, out) {
    for (const lit of [false, true]) {
      const parts = [];
      let nv = 0, ni = 0;
      P.forEach((p) => {
        const A = kit[p.t + tier];
        for (const k of lit ? ['glow'] : ['base', 'tint']) if (A?.[k]) { parts.push([p, A[k], k]); nv += A[k].attributes.position.count; ni += A[k].index.count; }
      });
      if (!nv) continue;
      const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), uv = new Uint16Array(nv * 2), col = new Uint16Array(nv * 4), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
      const tint = new THREE.Color();
      let v = 0, q = 0;
      for (const [p, g, k] of parts) {
        const { position: gp, normal: gn, uv: gu, color: gc } = g.attributes, I = g.index, c = Math.cos(p.a), s = Math.sin(p.a);
        // it stands on the street's slope with its sides upright: its foot follows the ground, as the guard rails do
        const flat = this.kinds[p.t].wall && !p.t.startsWith('cloth'), gx = flat ? 0 : (this.ground(p.x + 0.8, p.z) - this.ground(p.x - 0.8, p.z)) / 1.6, gz = flat ? 0 : (this.ground(p.x, p.z + 0.8) - this.ground(p.x, p.z - 0.8)) / 1.6;
        const kx = p.dir ? p.dir[0] * p.tilt : Math.abs(gx) < 0.2 ? gx : 0, kz = p.dir ? p.dir[1] * p.tilt : Math.abs(gz) < 0.2 ? gz : 0;
        const L = k === 'tint' && this.paint[p.t]; tint.setHex(L ? L[Math.floor(Math.abs(p.x * 7.7)) % L.length] : 0xffffff);
        if (L) { const w = tint.clone().setHex(0xf1ebdc); tint.r /= w.r; tint.g /= w.g; tint.b /= w.b; } // (it was built in paper white)
        for (let i = 0; i < I.count; i++) idx[q++] = I.getX(i) + v;
        for (let i = 0; i < gp.count; i++, v++) {
          const x = gp.getX(i), z = gp.getZ(i), dx = c * x + s * z, dz = -s * x + c * z, a = gn.getX(i), b = gn.getZ(i);
          pos[v * 3] = p.x + dx; pos[v * 3 + 1] = p.y + gp.getY(i) + dx * kx + dz * kz; pos[v * 3 + 2] = p.z + dz;
          nrm[v * 3] = c * a + s * b; nrm[v * 3 + 1] = gn.getY(i); nrm[v * 3 + 2] = -s * a + c * b;
          uv[v * 2] = gu.getX(i) * 65535; uv[v * 2 + 1] = gu.getY(i) * 65535;
          // (sixteen bits: eight are too few for the dark end of a linear colour, and the ink came out in three shades)
          col[v * 4] = Math.min(65535, gc.getX(i) * tint.r * 65535); col[v * 4 + 1] = Math.min(65535, gc.getY(i) * tint.g * 65535); col[v * 4 + 2] = Math.min(65535, gc.getZ(i) * tint.b * 65535); col[v * 4 + 3] = 65535;
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', packedNormals(nrm));
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true));
      g.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      g.computeBoundingSphere(); g.boundingSphere.radius += 5; // (the street bends with the Earth in the shader)
      gpuOnly(g);
      const m = new THREE.Mesh(g, lit ? this.glow : this.mat);
      m.name = `hero-stretch${tier}`; m.receiveShadow = !lit; m.visible = false; m.userData.lit = lit;
      out.push(m); this.group.add(m);
    }
  }

  // you at the zone's (px, pz)
  update(px, pz) {
    if (!this.glow) return;
    this.glow.emissiveIntensity = this.props.glowMat.emissiveIntensity * 0.8;
    const near = NEAR[this.quality] ?? 0, few = FEW[this.quality] ?? 0;
    for (const c of this.cells) {
      const d = Math.hypot(Math.max(0, c.x0 - px, px - c.x0 - CELL), Math.max(0, c.z0 - pz, pz - c.z0 - CELL)), had = c.state === 3;
      const s = c.near.length && d < near + (had ? 3 : 0) ? 3 : d < few ? 2 : d < FAR ? 1 : 0, cast = d < CAST; // (a step back and forth does not change it over and over)
      if (s === c.state && cast === c.cast) continue;
      c.state = s; c.cast = cast;
      for (const [L, on] of [[c.near, s === 3], [c.far, s === 1 || s === 2], [c.few, s === 2]]) for (const m of L) { m.visible = on; m.castShadow = on && cast && !m.userData.lit; }
    }
  }
}
