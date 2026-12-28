import * as THREE from 'three';
import { ARCADES } from '../../data/arcades.js';

// THE GPS: a route along the real streets to wherever a job (or you) wants to go.
//
// The road graph is the OpenStreetMap centrelines already loaded for the city: every vertex is a node (vertices
// within 2.5 m of each other, where streets meet, are merged into one) and every segment an edge. A* finds the
// shortest way; the route is re-planned when you stray off it. On the street the route is a slim line of arrows
// running the way to go, coloured by how fast to take what's ahead, with a sign before each sharp bend, and the destination a tall beam of light you can see over the
// rooftops. The minimap draws the same route.
//
// Places: the real shops, cafés, bars… (their names from the signs on the buildings), for jobs and the phone.

const Q = 2.5; // node merge grid (m)
const AHEAD = 320; // ribbon length (m)
const _v = new THREE.Vector3(), _n = new THREE.Vector3();

class Heap {
  constructor() { this.a = []; }
  push(k, p) { const a = this.a; a.push([k, p]); let i = a.length - 1; while (i) { const j = (i - 1) >> 1; if (a[j][1] <= a[i][1]) break; [a[i], a[j]] = [a[j], a[i]]; i = j; } }
  pop() {
    const a = this.a, top = a[0], last = a.pop();
    if (a.length) { a[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && a[l][1] < a[m][1]) m = l; if (r < a.length && a[r][1] < a[m][1]) m = r; if (m === i) break; [a[i], a[m]] = [a[m], a[i]]; i = m; } }
    return top[0];
  }
  get size() { return this.a.length; }
}

// three fat inked chevrons pointing right, on nothing (the board is mirrored for a left turn)
function turnTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 192;
  const g = c.getContext('2d'); g.lineJoin = 'round';
  const chev = (x) => { g.beginPath(); g.moveTo(x, 24); g.lineTo(x + 62, 24); g.lineTo(x + 122, 96); g.lineTo(x + 62, 168); g.lineTo(x, 168); g.lineTo(x + 60, 96); g.closePath(); };
  for (const [w, col] of [[34, '#fff8e6'], [20, '#121016']]) { g.lineWidth = w; g.strokeStyle = col; for (const x of [44, 194, 344]) { chev(x); g.stroke(); } }
  for (const [x, col] of [[44, '#ff8a1f'], [194, '#ff5a3c'], [344, '#ff2e88']]) { chev(x); g.fillStyle = col; g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export class Gps {
  constructor(view) {
    this.view = view;
    this.osm = view.osm;
    this.graph = null;
    this.target = null; // { x, z, name }
    this.path = null; // [x, z, x, z, ...] from you to the target
    this.planT = 0;
    // the line on the road: two thin rails with solid arrowheads between them, running the way to go. Its colour says how
    // to take what's coming at the speed you're doing: cyan flat out, yellow lift off, pink brake (vK, see buildRibbon)
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide,
      uniforms: { uT: { value: 0 } },
      vertexShader: 'attribute float aS; attribute float aK; varying vec2 vUv; varying float vS; varying float vK; void main(){ vUv = uv; vS = aS; vK = aK; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uT; varying vec2 vUv; varying float vS; varying float vK;
        void main(){
          float x = abs(vUv.y - 0.5) * 2.0, fx = fwidth(x) + 1e-4;
          vec3 col = mix(vec3(0.1, 0.85, 1.0), vec3(1.0, 0.86, 0.1), smoothstep(0.86, 1.0, vK));
          col = mix(col, vec3(1.0, 0.16, 0.42), smoothstep(1.06, 1.2, vK));
          // an arrowhead every 9 m: its tip ahead, its barbs behind (q: metres from the tip back), notched at the back
          float q = fract(1.0 - (vS - uT * 7.0) / 9.0) * 9.0, fq = fwidth(vS) + 1e-3;
          float w = x / 0.62; // (0 at the middle, 1 at the barbs)
          float head = smoothstep(-fq, fq, q - w * 2.6) * (1.0 - smoothstep(-fq, fq, q - 1.5 - w * 2.6)) * (1.0 - smoothstep(1.0 - fx * 2.0, 1.0, w));
          float ink = smoothstep(-fq, fq, q + 0.3 - w * 2.6) * (1.0 - smoothstep(-fq, fq, q - 1.8 - w * 2.6)) * (1.0 - smoothstep(1.12 - fx * 2.0, 1.12, w));
          float rail = smoothstep(0.84 - fx, 0.84, x) * (1.0 - smoothstep(0.95 - fx, 0.95, x));
          float fade = smoothstep(5.0, 16.0, vS) * (1.0 - smoothstep(${AHEAD - 110}.0, ${AHEAD}.0, vS));
          float a = max(max(rail * 0.85, head), max(ink * 0.7, 0.07 * step(x, 0.95)));
          vec3 c = mix(vec3(0.05, 0.05, 0.1), col, clamp(max(head, rail) + step(ink, 0.01), 0.0, 1.0));
          gl_FragColor = vec4(c, a * fade);
        }`,
    });
    this.ribbon = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    this.ribbon.frustumCulled = false;
    this.ribbon.renderOrder = 2;
    // the destination: a beam of light up from the street, and a ring on the ground
    const beamMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.78, 0.12), transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 140, 20, 1, true).translate(0, 70, 0), beamMat);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(4.2, 5, 40).rotateX(-Math.PI / 2), beamMat.clone());
    this.ring.material.opacity = 0.8;
    this.mark = new THREE.Group();
    // a target that moves (a person you're chasing): no beam or ring round them, which washed them out; a solid
    // arrow over their head instead, in ink with a bright rim so it reads against sky and street alike
    const arrow = new THREE.Shape([new THREE.Vector2(-0.42, 0.5), new THREE.Vector2(0.42, 0.5), new THREE.Vector2(0, -0.2)]);
    const ag = new THREE.ExtrudeGeometry(arrow, { depth: 0.12, bevelEnabled: false }).translate(0, 0, -0.06);
    this.arrow = new THREE.Group();
    const rim = new THREE.Mesh(ag, new THREE.MeshBasicMaterial({ color: 0x111114, fog: false, toneMapped: false }));
    rim.scale.setScalar(1.25); rim.position.y = 0.02;
    const core = new THREE.Mesh(ag, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.55, 0.2), fog: false, toneMapped: false }));
    core.position.z = 0.02; core.renderOrder = 1;
    this.arrow.add(rim, core);
    this.arrow.visible = false;
    this.mark.add(this.beam, this.ring, this.arrow);
    this.mark.visible = this.ribbon.visible = false;
    view.scene.add(this.ribbon, this.mark);
    // the turn signs: a board of chevrons floating over the road before a sharp bend, pointing round it
    const st = turnTexture(), sg = new THREE.PlaneGeometry(6.4, 2.4);
    this.turns = [0, 1].map(() => { const m = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ map: st, transparent: true, side: THREE.DoubleSide, fog: false, toneMapped: false, depthWrite: false })); m.visible = false; m.renderOrder = 3; view.scene.add(m); return m; });
  }

  // ---------------- places
  // the named shops and venues within r of (x, z), nearest first, one per name; each stands on the pavement in front
  places(x, z, r = 1500, filter = null) {
    const out = [], seen = new Set();
    for (const t of this.osm.tiles.values()) {
      const signs = t.mesh && t.data.b?.signs;
      if (!signs) continue;
      t.mesh.updateWorldMatrix(true, false);
      for (const s of signs) {
        if (!s.name || seen.has(s.name) || (filter && !filter(s))) continue;
        _v.set(s.x + s.nx * 3.5, 0, s.z + s.nz * 3.5).applyMatrix4(t.mesh.matrixWorld);
        const d = Math.hypot(_v.x - x, _v.z - z);
        if (d > r) continue;
        seen.add(s.name);
        out.push({ name: s.name, cls: s.cls, x: _v.x, z: _v.z, d });
      }
    }
    return out.sort((a, b) => a.d - b.d);
  }

  // the game centres you can go into (data/arcades.js), nearest first: to their doors
  arcades(x, z, r = 2500) {
    const g = this.osm.plateau?.zones?.find((q) => q.Z.id === 'shibuya' && q.state === 'ready' && q.group)?.group.position; if (!g) return [];
    return ARCADES.map((A) => { const ax = A.x + Math.sin(A.yaw) * 2 + g.x, az = A.z + Math.cos(A.yaw) * 2 + g.z; return { name: A.name, cls: 'arcade · go in and play', x: ax, z: az, d: Math.hypot(ax - x, az - z) }; }).filter((q) => q.d < r).sort((a, b) => a.d - b.d);
  }

  // ---------------- the road graph
  buildGraph(cx = 0, cz = 0) {
    const nodes = new Map(); // key -> { id, x, z, e: [[id, len], ...] }
    const list = [];
    // a vertex joins any node within 1.8 m (the 3×3 cells around it), so streets that meet a little apart, or
    // across a tile edge, still connect
    const node = (x, z) => {
      const cx = Math.floor(x / Q), cz = Math.floor(z / Q);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const a = nodes.get(`${cx + i},${cz + j}`);
        if (a) for (const n of a) if ((n.x - x) ** 2 + (n.z - z) ** 2 < 3.3) return n;
      }
      const n = { id: list.length, x, z, e: [] };
      const k = `${cx},${cz}`;
      (nodes.get(k) || nodes.set(k, []).get(k)).push(n);
      list.push(n);
      return n;
    };
    const RAD = 3200; // the streets within ~3 km of you
    for (const r of this.osm.roads(2.4)) {
      if (r.cls === 'raceway') continue;
      const P = r.pts;
      if (Math.abs(P[0] - cx) > RAD && Math.abs(P[P.length - 2] - cx) > RAD) continue;
      if (Math.abs(P[1] - cz) > RAD && Math.abs(P[P.length - 1] - cz) > RAD) continue;
      let prev = node(P[0], P[1]);
      for (let i = 2; i < P.length; i += 2) {
        const n = node(P[i], P[i + 1]);
        if (n === prev) continue;
        const L = Math.hypot(n.x - prev.x, n.z - prev.z);
        // motorways are quick, service roads and alleys slow: weight the length a little by class
        const w = L * (r.cls === 'motorway' || r.cls === 'trunk' ? 0.7 : r.cls === 'service' ? 1.4 : 1);
        // (against the traffic only where there is no other way, and never for long on a motorway)
        prev.e.push([n.id, w]); n.e.push([prev.id, r.oneway ? w * (r.cls === 'motorway' ? 40 : 6) : w]);
        prev = n;
      }
    }
    // connected pieces: routes start and end on the main network, not a stray car park or service road
    const comp = new Int32Array(list.length).fill(-1), size = [];
    for (let i = 0; i < list.length; i++) {
      if (comp[i] >= 0) continue;
      const c = size.length, st = [i]; comp[i] = c; let k = 0;
      while (st.length) { const a = st.pop(); k++; for (const [j] of list[a].e) if (comp[j] < 0) { comp[j] = c; st.push(j); } }
      size.push(k);
    }
    const main = size.indexOf(Math.max(...size, 0));
    this.graph = { list, comp, main, ver: this.osm.roadVer, org: this.view.origin, x: cx, z: cz, t: performance.now() };
  }

  nearestNode(x, z) {
    let best = null, bd = Infinity;
    const G = this.graph;
    for (const n of G.list) { if (G.comp[n.id] !== G.main) continue; const d = (n.x - x) ** 2 + (n.z - z) ** 2; if (d < bd) { bd = d; best = n; } }
    return best;
  }

  // A*: a list of points [x, z, ...] from (x0, z0) to (x1, z1) along the streets, or null
  route(x0, z0, x1, z1) {
    const G = this.graph;
    // rebuild when the origin moved, you've driven far from where it was built, or new streets have loaded (at
    // most every 15 s: building it takes a moment)
    if (!G || G.org !== this.view.origin || Math.hypot(x0 - G.x, z0 - G.z) > 1500 || Math.hypot(x1 - G.x, z1 - G.z) > 3000 || (G.ver !== this.osm.roadVer && performance.now() - G.t > 15000)) this.buildGraph(x0, z0);
    const L = this.graph.list;
    if (!L.length) return null;
    const a = this.nearestNode(x0, z0), b = this.nearestNode(x1, z1);
    if (!a || !b) return null;
    const g = new Float64Array(L.length).fill(Infinity), from = new Int32Array(L.length).fill(-1), done = new Uint8Array(L.length);
    const h = (n) => Math.hypot(n.x - b.x, n.z - b.z);
    const H = new Heap();
    g[a.id] = 0; H.push(a.id, h(a));
    let found = false, it = 0;
    while (H.size && it++ < 250000) {
      const i = H.pop();
      if (done[i]) continue;
      done[i] = 1;
      if (i === b.id) { found = true; break; }
      for (const [j, w] of L[i].e) {
        const ng = g[i] + w;
        if (ng < g[j]) { g[j] = ng; from[j] = i; H.push(j, ng + h(L[j])); }
      }
    }
    if (!found) return null;
    const out = [];
    for (let i = b.id; i !== -1; i = from[i]) out.push(L[i].x, L[i].z);
    const pts = [];
    for (let k = out.length - 2; k >= 0; k -= 2) pts.push(out[k], out[k + 1]);
    pts.push(x1, z1);
    return pts;
  }

  // ---------------- following a route
  set(target) {
    this.target = target;
    this.path = null;
    this.planT = 0;
    this.mark.visible = !!target;
    const mover = !!target?.mover;
    this.beam.visible = this.ring.visible = !mover;
    this.arrow.visible = mover;
    if (!target) this.hide();
  }

  // metres left along the route (or straight-line if none)
  get left() {
    if (!this.path) return this.target ? this._d || 0 : 0;
    let s = 0; const P = this.path;
    for (let i = 2; i < P.length; i += 2) s += Math.hypot(P[i] - P[i - 2], P[i + 1] - P[i - 1]);
    return s;
  }

  update(dt, me, time) {
    const T = this.target;
    if (!T) return;
    this._d = Math.hypot(T.x - me.x, T.z - me.z);
    // re-plan: now and then, and whenever you leave the route
    this.planT -= dt;
    let off = 0;
    if (this.path) {
      // drop the points behind you; how far are you from the line?
      const P = this.path;
      let best = Infinity, bi = 0;
      for (let i = 0; i + 3 < Math.min(P.length, 40); i += 2) {
        const ax = P[i], az = P[i + 1], ex = P[i + 2] - ax, ez = P[i + 3] - az, LL = ex * ex + ez * ez || 1;
        let u = ((me.x - ax) * ex + (me.z - az) * ez) / LL; u = u < 0 ? 0 : u > 1 ? 1 : u;
        const d = (me.x - ax - ex * u) ** 2 + (me.z - az - ez * u) ** 2;
        if (d < best) { best = d; bi = i; }
      }
      off = Math.sqrt(best);
      if (bi > 0) this.path.splice(0, bi);
      this.path[0] = me.x; this.path[1] = me.z;
    }
    if (this.planT <= 0 || off > 22) {
      this.path = this.route(me.x, me.z, T.x, T.z);
      if (this.path) { this.path[0] = me.x; this.path[1] = me.z; }
      this.planT = 4;
    }
    // the beacon
    const gy = T.mover ? T.y ?? this.view.groundAtXZ(T.x, T.z) : this.view.groundAtXZ(T.x, T.z);
    this.mark.position.set(T.x, gy + 0.2, T.z);
    if (T.mover) {
      // over their head, bobbing, turned to face the camera, and bigger the further off they are
      const cam = this.view.camera.position, dd = Math.hypot(cam.x - T.x, cam.z - T.z);
      this.arrow.position.y = 2.1 + 0.1 * Math.sin(time * 6) + Math.min(1.2, dd * 0.008);
      this.arrow.rotation.y = Math.atan2(cam.x - T.x, cam.z - T.z);
      this.arrow.scale.setScalar(THREE.MathUtils.clamp(dd / 18, 0.6, 3));
    }
    const pulse = 0.85 + 0.15 * Math.sin(time * 4);
    this.ring.scale.setScalar(pulse);
    this.beam.material.opacity = 0.05 + 0.4 * THREE.MathUtils.smoothstep(this._d, 15, 120); // fades away as you arrive
    // the ribbon: a strip ~3 m wide along the first stretch of the route, just above the road
    this.ribbon.material.uniforms.uT.value = time;
    this.ribbon.visible = !!this.path && this.view.drive.active;
    if (this.ribbon.visible) this.buildRibbon(this.path); else this.hide();
  }

  // the ribbon along a line that isn't a planned route (a race's course: [x, z, ...], `from`: how far along it you were
  // last, as an index); returns how far along it you are now. null: put it away
  guide(P, me, time, from = 0) {
    if (!P || this.target) { if (!this.target) this.hide(); return from; }
    let bi = from, bd = Infinity;
    for (let i = from; i + 3 < Math.min(P.length, from + 60); i += 2) {
      const ax = P[i], az = P[i + 1], ex = P[i + 2] - ax, ez = P[i + 3] - az, l2 = ex * ex + ez * ez || 1, u = Math.max(0, Math.min(1, ((me.x - ax) * ex + (me.z - az) * ez) / l2));
      const d = (me.x - ax - ex * u) ** 2 + (me.z - az - ez * u) ** 2;
      if (d < bd) { bd = d; bi = i; }
    }
    this.ribbon.material.uniforms.uT.value = time;
    this.ribbon.visible = true;
    this.buildRibbon([me.x, me.z, ...P.slice(bi + 2, bi + 62)]);
    return bi;
  }

  hide() { this.ribbon.visible = false; for (const t of this.turns) t.visible = false; }

  buildRibbon(P0) {
    const W = 1.25, ST = 4, car = this.view.drive.car, V = car ? Math.abs(car.speed) : 0;
    // the course at even steps, its corners rounded off as you'd drive them
    let X = [P0[0]], Z = [P0[1]], left = ST;
    for (let i = 2; i < P0.length && X.length * ST < AHEAD; i += 2) {
      let ax = P0[i - 2], az = P0[i - 1], L = Math.hypot(P0[i] - ax, P0[i + 1] - az);
      const ux = (P0[i] - ax) / (L || 1), uz = (P0[i + 1] - az) / (L || 1);
      while (L >= left) { ax += ux * left; az += uz * left; L -= left; left = ST; X.push(ax); Z.push(az); }
      left -= L;
    }
    const n = X.length;
    if (n < 3) { this.hide(); return; }
    for (let it = 0; it < 5; it++) { const a = X.slice(), b = Z.slice(); for (let i = 1; i < n - 1; i++) { a[i] = (X[i - 1] + 2 * X[i] + X[i + 1]) / 4; b[i] = (Z[i - 1] + 2 * Z[i] + Z[i + 1]) / 4; } X = a; Z = b; }
    // how fast each place can be taken (its bend at about 1 g), and so how fast you may come up to it, braking
    const head = (i) => { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); return Math.atan2(X[b] - X[a], Z[b] - Z[a]); };
    const wrap = (d) => Math.atan2(Math.sin(d), Math.cos(d)), H = Array.from({ length: n }, (_, i) => head(i)), lim = new Float64Array(n).fill(90), bend = new Float64Array(n);
    for (let i = 3; i < n - 3; i++) { const d = wrap(H[i + 3] - H[i - 3]); bend[i] = d; lim[i] = Math.min(90, Math.sqrt((9.5 * 6 * ST) / Math.max(1e-3, Math.abs(d)))); }
    for (let i = n - 2; i >= 0; i--) lim[i] = Math.min(lim[i], Math.sqrt(lim[i + 1] ** 2 + 2 * 8 * ST));
    const pos = new Float32Array(n * 6), uv = new Float32Array(n * 4), sv = new Float32Array(n * 2), kv = new Float32Array(n * 2), idx = [];
    // each side follows the level the route is on from the car (up onto a bridge, or along the street under one)
    let l0 = car ? car.pos.y : null, l1 = l0;
    for (let i = 0; i < n; i++) {
      const dx = Math.sin(H[i]), dz = Math.cos(H[i]);
      for (const side of [0, 1]) {
        const o = side ? W : -W, x = X[i] - dz * o, z = Z[i] + dx * o, was = side ? l1 : l0, y = this.view.standAtXZ(x, z, was == null ? undefined : was + 0.5), k = i * 2 + side;
        if (side) l1 = y; else l0 = y;
        pos[k * 3] = x; pos[k * 3 + 1] = y + 0.12; pos[k * 3 + 2] = z;
        uv[k * 2] = i * ST; uv[k * 2 + 1] = side; sv[k] = i * ST; kv[k] = V / lim[i];
      }
      if (i) idx.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2, i * 2 + 1, i * 2 - 1);
    }
    const g = this.ribbon.geometry;
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('aS', new THREE.BufferAttribute(sv, 1));
    g.setAttribute('aK', new THREE.BufferAttribute(kv, 1));
    g.setIndex(idx);
    // the signs: at the next two bends of over ~35° in 40 m, a little before the bend, facing you
    let at = 0;
    for (let i = 6; i + 5 < n && at < this.turns.length; i++) {
      const d = wrap(H[Math.min(n - 1, i + 5)] - H[i - 5]);
      if (Math.abs(d) < 0.6) continue;
      let j = i; while (j + 1 < n - 3 && Math.abs(bend[j + 1]) >= Math.abs(bend[j])) j++;
      const q = Math.max(3, j - 1), m = this.turns[at++], t = this.ribbon.material.uniforms.uT.value, near = Math.min(1, Math.max(0, (q * ST - 8) / 14));
      m.position.set(X[q], pos[q * 6 + 1] + 4.6, Z[q]);
      m.rotation.y = H[Math.max(0, q - 5)] + Math.PI; // (the approach's heading, turned to face back along it)
      m.scale.set((d < 0 ? 1 : -1) * (1 + 0.06 * Math.sin(t * 7)), 1 + 0.06 * Math.sin(t * 7), 1);
      m.material.opacity = near * Math.min(1, Math.max(0, (AHEAD - q * ST) / 60));
      m.visible = near > 0.01;
      i = j + 8;
    }
    for (; at < this.turns.length; at++) this.turns[at].visible = false;
  }

  shift(dx, dz) {
    if (this.target) { this.target.x -= dx; this.target.z -= dz; }
    if (this.path) for (let i = 0; i < this.path.length; i += 2) { this.path[i] -= dx; this.path[i + 1] -= dz; }
    this.graph = null;
  }
}
