import * as THREE from 'three';
import { resting } from '../liveMatrices.js';
import { gpuOnly, packedNormals, lean } from '../lean.js';
import { poolMeshes } from './meshCells.js';
import { propMaterial, glowMaterial } from './osmShaders.js';
import { loadKitFile } from './streetKit.js';
import { groundGlow } from '../post/ink.js';
import { SIT } from './streetSeats.js';
import { bikesOf, standOnly } from './streetRides.js';
import { KIND, PLACES, LINES, LINE_H, SHOP_BOX, GIVES, FALLEN_FRAGMENT, FRAGMENT_AT } from '../../data/heroStretch.js';
import { STREET_PLACES, LANE_LINES, STREET_SHOPS } from '../../data/stretchStreets.js';

// THE FINISHED STRETCH: the avenue's lamps and banners, the bus stop, the ramen cart, the cabinets, bikes, machines and
// shutters from Hachiko's square to the 109, each set by hand (src/data/heroStretch.js). It never moves, so everything
// in a cell of the street is put together into one shape: a cell is one draw call for what is painted and one for what
// is lit, however many pieces stand in it. Three tiers: the full pieces round you, the light ones further off, and
// beyond FEW the small things not at all. A phone has only the light ones, and only the large among them.
// THE STREETS OFF IT (src/data/stretchStreets.js) are done the same way, but a cell of theirs is put together only when
// you come near it and let go when you leave: nobody sees round their corners from the crossing.
const CELL = 22, FAR = 260, LANE = { ultra: 150, high: 130, medium: 100 }, KEEP = 50; // m
const NEAR = { ultra: 30, high: 20, medium: 10 }, FEW = { ultra: 60, high: 45, medium: 30 }, CAST = 60;
const D2R = Math.PI / 180;
// the shops' stands, by what the converter put there (streetProps.js ITEM), and what stands there now
const SWAP = { 24: ['stand_a', 'stand_b', 'stand_c', 'stand_d'], 41: ['flag_a', 'flag_c', 'flag_b'], 42: ['flag_b', 'flag_a', 'flag_c'] };
const PAINT = { scooter: [0xf1ebdc, 0xf2b01e, 0x9ccfc4] };

const within = (B, x, z) => x > B[0] && x < B[2] && z > B[1] && z < B[3];

export class HeroStretch {
  // z: the zone; ground(x, z): the street's height there; props: the street furniture's materials (StreetProps)
  constructor(z, ground, props, quality) {
    this.group = resting(new THREE.Group()); this.group.name = 'hero-stretch';
    this.props = props; this.ground = ground; this.quality = quality;
    this.kinds = KIND; this.paint = PAINT;
    this.cells = [];
    z.group.add(this.group);
    const at = (lane) => ([t, x, s, a]) => ({ t, x, z: s, a: a * D2R, y: ground(x, s), lane });
    let all = [...[...PLACES, ...(FALLEN_FRAGMENT ? [FRAGMENT_AT] : [])].map(at(false)), ...STREET_PLACES.map(at(true))];
    // the lines over the street: a metre of cord, flag and lamp at a time, each tilted along the line's sag
    for (const [x0, z0, x1, z1, sag, h] of [...LINES, ...LANE_LINES]) {
      const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L), y0 = ground(x0, z0) + (h || LINE_H), y1 = ground(x1, z1) + (h || LINE_H);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        all.push({ t: 'garland_' + 'abac'[i % 4], lane: !!h, x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t, a: Math.atan2(z0 - z1, x1 - x0), y: y0 + (y1 - y0) * t - sag * 4 * t * (1 - t), tilt: (y1 - y0 - sag * 4 * (1 - 2 * t)) / L, dir: [(x1 - x0) / L, (z1 - z0) / L] });
      }
    }
    // the stands and flags of the shops along here: taken from the converter's list, put back as ours on the same spots
    const S = z.meta.shops || [], keep = [];
    for (let i = 0; i < S.length; i += 6) {
      const L = SWAP[S[i]], x = S[i + 1], s = S[i + 2];
      const hero = within(SHOP_BOX, x, s);
      if (!L || (!hero && !STREET_SHOPS.some((B) => within(B, x, s)))) { for (let q = 0; q < 6; q++) keep.push(S[i + q]); continue; }
      if ((hero ? PLACES : STREET_PLACES).some(([t, a, b]) => t.startsWith('shutter') && Math.hypot(a - x, b - s) < 2)) continue; // (nothing trades in front of a shut door)
      all.push({ t: L[Math.floor(Math.abs(x * 3.1 + s * 1.7)) % L.length], x, z: s, a: S[i + 3], y: S[i + 4], lane: !hero });
    }
    // (its bikes and scooters are the street's own kind, for you to ride off on: streetRides.js)
    for (const p of all) keep.push(...(p.t === 'scooter' ? [7, p.x, p.z, p.a, p.y, Math.abs(p.x * 0.77) % 1] : bikesOf(p, p.y)));
    // (and its pairs of machines the street's own, to buy at: vendSpots.js)
    for (const p of all) if (p.t === 'vend_pair') for (const s of [-1, 1]) keep.push(s < 0 ? 5 : 36, p.x + Math.cos(p.a) * s * 0.53, p.z - Math.sin(p.a) * s * 0.53, p.a, p.y, Math.abs(p.x * 0.77 + s * 0.3) % 1);
    all = all.filter((p) => p.t !== 'scooter');
    z.meta.shops = keep;
    this.sit = all.filter((P) => SIT.shibuya[P.t]); // (where one may sit down: streetSeats.js)
    // what each stands on is known before its shape is in: people, the crossing's crowd and you go round it from the
    // start (plateau.js collidersNear)
    for (const P of all) {
      const K = KIND[P.t], c = Math.cos(P.a), s = Math.sin(P.a);
      for (const [m, w, d, h, f] of K.feet ? K.feet.map(([m, w]) => [m, w, w, K.h, 0]) : K.box ? [[0, ...K.box]] : []) {
        const ring = [];
        for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const a = m + u * w, b = v * d + f; ring.push(P.x + c * a + s * b, P.z - s * a + c * b); }
        z.solids.push({ ring, y0: P.y - 0.3, y1: P.y + h, thin: K.thin });
      }
    }
    // (its lamps light the ground and the people under them like the survey's own: lightPools.js, nightLights.js)
    if (z.meta.lights) z.meta.lights = z.meta.lights.concat(all.filter((P) => P.t === 'lamp').map((P) => [P.x, P.y, P.z]));
    this.shine(all);
    loadKitFile('shibuya_kit.glb', { print: true }).then((kit) => this.build(kit, all.filter((p) => p.t !== 'vend_pair'))).catch((e) => console.warn('the Shibuya kit failed to load', e));
  }

  // THE WARM ISLANDS. this.lights: what the lit pieces give the walls and people round them (nightLights.js reads it).
  // And drawn here: a pool on the paving under each, lying on its slope, and a small soft halo at the lamps' heads, kept
  // low: the light should lie on the street, not blaze at you
  shine(all) {
    this.lights = []; const pools = [], heads = [];
    for (const P of all) {
      const G = GIVES[P.t];
      if (!G) continue;
      const [col, k, r, y, f, w] = G, x = P.x + Math.sin(P.a) * f, z = P.z + Math.cos(P.a) * f;
      if (k) this.lights.push({ x, y: P.y + y, z, color: new THREE.Color(col), k, r });
      for (const d of P.t === 'lamp' ? [1.5, -0.85] : [0]) if (w) pools.push([x + Math.sin(P.a) * d, z + Math.cos(P.a) * d, d < 0 ? w * 0.65 : w, col]);
      if (P.t === 'lamp') for (const [d, h] of [[1.6, 6.92], [-0.88, 5.78]]) heads.push([P.x + Math.sin(P.a) * d, P.y + h, P.z + Math.cos(P.a) * d, 1.7]);
      if (P.t === 'walllamp') heads.push([P.x + Math.sin(P.a) * 0.4, P.y + 2.5, P.z + Math.cos(P.a) * 0.4, 1]);
    }
    this.shed(pools, heads);
  }

  // pools: [x, z, across, colour, height of the paving there?]; heads: [x, y, z, size] (cityStretch.js has its lamps shine with it too)
  shed(pools, heads) {
    const C = new THREE.Color(), c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), R = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (const [a, b] of [[0, 1], [0.25, 0.62], [0.6, 0.16], [1, 0]]) R.addColorStop(a, `rgba(255,255,255,${b})`);
    g.fillStyle = R; g.fillRect(0, 0, 64, 64);
    const map = new THREE.CanvasTexture(c), glow = { map, transparent: true, opacity: 0, depthWrite: false, toneMapped: false };
    const M = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
    this.poolMat = groundGlow(new THREE.MeshBasicMaterial({ ...glow, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    this.pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), this.poolMat, pools.length);
    pools.forEach(([x, z, w, col, y = this.ground(x, z)], i) => {
      const e = w * 0.35, gx = (this.ground(x + e, z) - this.ground(x - e, z)) / (2 * e), gz = (this.ground(x, z + e) - this.ground(x, z - e)) / (2 * e), ok = Math.abs(gx) < 0.35 && Math.abs(gz) < 0.35;
      X.set(w, ok ? gx * w : 0, 0); Y.set(0, 1, 0); Z.set(0, ok ? gz * w : 0, w);
      this.pools.setMatrixAt(i, M.makeBasis(X, Y, Z).setPosition(x, y + 0.07, z));
      this.pools.setColorAt(i, C.set(col));
    });
    this.pools.frustumCulled = false; this.pools.renderOrder = 2;
    const H = new THREE.BufferGeometry();
    H.setAttribute('position', new THREE.Float32BufferAttribute(heads.flatMap((h) => h.slice(0, 3)), 3));
    H.setAttribute('size', new THREE.Float32BufferAttribute(heads.map((h) => h[3]), 1));
    // (its light is added and the picture's alpha left alone: the wet street is read from it)
    this.haloMat = new THREE.PointsMaterial({ ...glow, color: 0xff9a3c, size: 1, sizeAttenuation: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    this.haloMat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('uniform float size;', 'attribute float size;'); };
    this.halos = new THREE.Points(H, this.haloMat);
    this.halos.frustumCulled = false; this.halos.renderOrder = 4;
    this.pools.visible = this.halos.visible = false;
    this.group.add(this.pools, this.halos);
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
      const k = (p.lane ? 'l' : '') + Math.floor(p.x / CELL) + ',' + Math.floor(p.z / CELL);
      let c = cells.get(k);
      if (!c) cells.set(k, (c = { lane: p.lane, x0: Math.floor(p.x / CELL) * CELL, z0: Math.floor(p.z / CELL) * CELL, big: [], small: [] }));
      c[big ? 'big' : 'small'].push(p);
    }
    for (const c of cells.values()) {
      const e = { x0: c.x0, z0: c.z0, near: [], far: [], few: [], state: -1 };
      this.cells.push(e);
      if (c.lane) { e.lane = c; continue; }
      if (!small) this.meshes(kit, [...c.big, ...c.small], '', e.near);
      this.meshes(kit, c.big, '__lo', e.far);
      if (!small) this.meshes(kit, c.small, '__lo', e.few);
    }
    // (thirty cells of the street in view were sixty draws: a tenth of all there were at the Scramble)
    for (const tier of ['far', 'few']) for (const lit of [false, true]) poolMeshes(this.cells.flatMap((c) => (c.lane ? [] : c[tier].filter((m) => m.userData.lit === lit))));
    this.kit = kit; this.small = small;
  }

  // the pieces P of one tier, as one painted and one lit mesh
  meshes(kit, P, tier, out) {
    for (const lit of [false, true]) {
      const parts = [];
      let nv = 0, ni = 0;
      P.forEach((p) => {
        const A = kit[p.t + tier];
        for (const k of lit ? ['glow'] : ['base', 'tint']) if (A?.[k]) { const I = standOnly(A[k], p.t); if (!I.length) continue; parts.push([p, A[k], k, I]); nv += A[k].attributes.position.count; ni += I.length; }
      });
      if (!nv) continue;
      const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), uv = new Uint16Array(nv * 2), col = new Uint16Array(nv * 4), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
      const tint = new THREE.Color();
      let v = 0, q = 0;
      for (const [p, g, k, I] of parts) {
        const { position: gp, normal: gn, uv: gu, color: gc } = g.attributes, c = Math.cos(p.a), s = Math.sin(p.a);
        // it stands on the street's slope with its sides upright: its foot follows the ground, as the guard rails do
        const flat = this.kinds[p.t].wall && !p.t.startsWith('cloth'), gx = flat ? 0 : (this.ground(p.x + 0.8, p.z) - this.ground(p.x - 0.8, p.z)) / 1.6, gz = flat ? 0 : (this.ground(p.x, p.z + 0.8) - this.ground(p.x, p.z - 0.8)) / 1.6;
        const kx = p.dir ? p.dir[0] * p.tilt : Math.abs(gx) < 0.2 ? gx : 0, kz = p.dir ? p.dir[1] * p.tilt : Math.abs(gz) < 0.2 ? gz : 0;
        const L = k === 'tint' && this.paint[p.t]; tint.setHex(L ? L[Math.floor(Math.abs(p.x * 7.7)) % L.length] : 0xffffff);
        if (L) { const w = tint.clone().setHex(0xf1ebdc); tint.r /= w.r; tint.g /= w.g; tint.b /= w.b; } // (it was built in paper white)
        for (let i = 0; i < I.length; i++) idx[q++] = I[i] + v;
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

  // a tier of a lane's cell, put together when it is first wanted: one a frame, so that nobody feels it
  ready(c, tier) {
    if (!c.lane || (c.made ||= {})[tier]) return true;
    if (this.busy) return false;
    this.busy = c.made[tier] = true;
    const { big, small } = c.lane;
    if (tier === 'near') this.meshes(this.kit, [...big, ...small], '', c.near);
    else if (tier === 'far') this.meshes(this.kit, big, '__lo', c.far);
    else this.meshes(this.kit, small, '__lo', c.few);
    c.state = -1;
    return true;
  }
  drop(c) {
    for (const L of [c.near, c.far, c.few]) { for (const m of L) { m.removeFromParent(); m.geometry.dispose(); } L.length = 0; }
    c.made = null; c.state = 0;
  }

  // you at the zone's (px, pz)
  update(px, pz) {
    if (!this.glow) return;
    this.glow.emissiveIntensity = this.props.glowMat.emissiveIntensity * 0.8;
    const n = Math.max(0, (this.props.glowMat.emissiveIntensity - 0.18) / 1.05); // (how far into the night)
    if (this.pools) {
      this.pools.visible = this.halos.visible = n > 0.02;
      this.poolMat.opacity = 0.46 * n; this.haloMat.opacity = 0.42 * n;
    }
    const near = NEAR[this.quality] ?? 0, few = FEW[this.quality] ?? 0, lane = LANE[this.quality] ?? 80;
    this.busy = false;
    for (const c of this.cells) {
      const d = Math.hypot(Math.max(0, c.x0 - px, px - c.x0 - CELL), Math.max(0, c.z0 - pz, pz - c.z0 - CELL)), had = c.state === 3;
      if (c.lane && d > lane + KEEP) { if (c.made) this.drop(c); continue; }
      let s = (c.near.length || (c.lane && !this.small)) && d < near + (had ? 3 : 0) ? 3 : d < few ? 2 : d < (c.lane ? lane : FAR) ? 1 : 0; // (a step back and forth does not change it over and over)
      const cast = d < CAST;
      if (c.lane) { if (s === 3 && !this.ready(c, 'near')) s = 2; if (s === 2 && !this.small && !this.ready(c, 'few')) s = 1; if (s && s < 3 && !this.ready(c, 'far')) s = 0; }
      if (s === c.state && cast === c.cast) continue;
      c.state = s; c.cast = cast;
      for (const [L, on] of [[c.near, s === 3], [c.far, s === 1 || s === 2], [c.few, s === 2]]) for (const m of L) { m.visible = on; m.castShadow = on && cast && !m.userData.lit; }
    }
  }
}
