import * as THREE from 'three';

// THE GPS: a route along the real streets to wherever a job (or you) wants to go.
//
// The road graph is the OpenStreetMap centrelines already loaded for the city: every vertex is a node (vertices
// within 2.5 m of each other, where streets meet, are merged into one) and every segment an edge. A* finds the
// shortest way; the route is re-planned when you stray off it. On the street the route is a ribbon of chevrons
// scrolling the way to go, in the game's yellow, and the destination a tall beam of light you can see over the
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

export class Gps {
  constructor(view) {
    this.view = view;
    this.osm = view.osm;
    this.graph = null;
    this.target = null; // { x, z, name }
    this.path = null; // [x, z, x, z, ...] from you to the target
    this.planT = 0;
    // the ribbon on the road
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide,
      uniforms: { uT: { value: 0 }, uCol: { value: new THREE.Color(1.0, 0.8, 0.12) } },
      vertexShader: 'attribute float aS; varying vec2 vUv; varying float vS; void main(){ vUv = uv; vS = aS; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      // chevrons pointing along the route, scrolling forward; fading in at your feet and out at the far end
      fragmentShader: `uniform float uT; uniform vec3 uCol; varying vec2 vUv; varying float vS;
        void main(){
          float x = abs(vUv.y - 0.5) * 2.0;
          float c = fract((vS - uT * 9.0) / 5.0 - x * 0.35);
          // solid comic chevrons with an ink edge, over a faint band
          float chev = step(0.0, c) * (1.0 - step(0.42, c));
          float ink = step(0.42, c) * (1.0 - step(0.5, c)) + step(0.92, c);
          float edge = 1.0 - step(0.92, x);
          float fade = smoothstep(4.0, 14.0, vS) * (1.0 - smoothstep(${AHEAD - 80}.0, ${AHEAD}.0, vS));
          vec3 col = mix(uCol, vec3(0.06, 0.05, 0.08), ink);
          float a = max(chev * 0.92, ink * 0.75) + 0.12;
          gl_FragColor = vec4(col, a * edge * fade);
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
  }

  // ---------------- places
  // the named shops and venues within r of (x, z), nearest first, one per name; each stands on the pavement in front
  places(x, z, r = 1500, filter = null) {
    const out = [], seen = new Set();
    for (const t of this.osm.tiles.values()) {
      const signs = t.mesh && t.data.b?.signs;
      if (!signs) continue;
      t.mesh.updateMatrixWorld(true);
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
        prev.e.push([n.id, w]); n.e.push([prev.id, w]);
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
    if (!target) this.ribbon.visible = false;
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
    if (this.ribbon.visible) this.buildRibbon(this.path);
  }

  buildRibbon(P) {
    const pos = [], uv = [], sv = [], idx = [];
    let s = 0, k = 0;
    const W = 1.6;
    // each side follows the level the route is on from the car (up onto a bridge, or along the street under one)
    const car = this.view.drive.car, lvl = { [-1]: car ? car.pos.y : undefined, [1]: car ? car.pos.y : undefined };
    for (let i = 0; i < P.length && s < AHEAD; i += 2) {
      const x = P[i], z = P[i + 1];
      const px = P[Math.max(0, i - 2)], pz = P[Math.max(1, i - 1)], nx2 = P[Math.min(P.length - 2, i + 2)], nz2 = P[Math.min(P.length - 1, i + 3)];
      let dx = nx2 - px, dz = nz2 - pz; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      if (i) s += Math.hypot(x - P[i - 2], z - P[i - 1]);
      // resample long segments so the strip follows the ground
      const segs = i ? Math.max(1, Math.ceil(Math.hypot(x - P[i - 2], z - P[i - 1]) / 6)) : 1;
      for (let q = segs - 1; q >= 0; q--) {
        const f = q / segs;
        const cx = i ? x + (P[i - 2] - x) * f : x, cz = i ? z + (P[i - 1] - z) * f : z;
        const ss = s - (i ? Math.hypot(x - P[i - 2], z - P[i - 1]) * f : 0);
        for (const side of [-1, 1]) {
          const X = cx - dz * W * side, Z = cz + dx * W * side;
          const y = this.view.standAtXZ(X, Z, lvl[side] == null ? undefined : lvl[side] + 0.5);
          lvl[side] = y;
          pos.push(X, y + 0.12, Z);
          uv.push(ss / 5, side < 0 ? 0 : 1);
          sv.push(ss);
        }
        if (k) idx.push((k - 1) * 2, k * 2, (k - 1) * 2 + 1, k * 2, k * 2 + 1, (k - 1) * 2 + 1);
        k++;
      }
    }
    const g = this.ribbon.geometry;
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aS', new THREE.Float32BufferAttribute(sv, 1));
    g.setIndex(idx);
  }

  shift(dx, dz) {
    if (this.target) { this.target.x -= dx; this.target.z -= dz; }
    if (this.path) for (let i = 0; i < this.path.length; i += 2) { this.path[i] -= dx; this.path[i + 1] -= dz; }
    this.graph = null;
  }
}
