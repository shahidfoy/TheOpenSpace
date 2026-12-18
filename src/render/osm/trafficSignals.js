import * as THREE from 'three';

// TRAFFIC LIGHTS THAT WORK. The street kit's signals (placed by the OSM worker where a city street meets a
// junction, lamps facing the incoming drivers) are grouped into junctions. Each junction runs a two-phase cycle:
// one direction of travel green, amber, all red, then the crossing direction. The lenses in the model are dark;
// the lit lamp (and the walk / don't-walk figure lower down) is drawn here, one small glowing instance each.
// Traffic stops at the line on red (and on amber when it can), and you get a ticket if police see you run one.

const GREEN = 11, AMBER = 2.6, CLEAR = 1.4, CYCLE = 2 * (GREEN + AMBER + CLEAR);
const COL = [new THREE.Color(0.15, 3.2, 1.6), new THREE.Color(3.4, 1.7, 0.1), new THREE.Color(3.4, 0.25, 0.18)]; // green, amber, red (glowing)
const WALK = [new THREE.Color(0.2, 2.6, 1.4), new THREE.Color(3, 0.3, 0.2)];
const MAX = 480;
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return ((h >>> 0) % 10000) / 10000; };
const _v = new THREE.Vector3(), _d = new THREE.Vector3(), _m = new THREE.Matrix4(), _s = new THREE.Vector3();

export class TrafficSignals {
  constructor(scene) {
    this.junctions = [];
    this.t = 0;
    this.collectT = 0;
    const mat = new THREE.MeshBasicMaterial({ toneMapped: false, fog: false });
    this.lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.14, 10, 8), mat, MAX);
    this.lamps.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.lamps.setColorAt(0, COL[0]);
    this.lamps.count = 0;
    this.lamps.frustumCulled = false;
    scene.add(this.lamps);
  }

  // which of a junction's two directions a heading (yaw, the game's convention) belongs to
  axis(j, yaw) { return Math.abs(Math.cos(yaw - j.yaw0)) > Math.SQRT1_2 ? 0 : 1; }
  // 'G' | 'A' | 'R' for direction `ax` of junction j
  state(j, ax) {
    let p = (this.t + j.off) % CYCLE;
    if (ax === 1) p = (p + CYCLE / 2) % CYCLE;
    return p < GREEN ? 'G' : p < GREEN + AMBER ? 'A' : 'R';
  }

  // gather the signals of the tiles around you (scene space) and group them into junctions
  collect(osm, origin, fx = 0, fz = 0) {
    const sigs = [];
    for (const t of osm.tiles.values()) {
      const list = t.props?.visible && t.props.userData.signals;
      if (!list?.length) continue;
      t.mesh.updateMatrixWorld(true);
      const M = t.mesh.matrixWorld;
      list.forEach((s, i) => {
        const p = new THREE.Vector3(s.x, s.y, s.z).applyMatrix4(M);
        if (Math.abs(p.x - fx) > 450 || Math.abs(p.z - fz) > 450) return; // only the junctions around you
        // the lamps face (sin rot, cos rot); the drivers they face are heading the other way
        _d.set(Math.sin(s.rot), 0, Math.cos(s.rot)).transformDirection(M);
        const yaw = Math.atan2(-_d.x, _d.z);
        sigs.push({
          id: `${t.key}:${i}`, p, yaw, ax: 0,
          centre: p.clone().addScaledVector(_d, -9), // the junction is ~9 m past the pole, the way the traffic goes
          lamps: s.lamps.map((q) => q && q.clone().applyMatrix4(M)), stop: s.stop?.clone().applyMatrix4(M), go: s.go?.clone().applyMatrix4(M),
        });
      });
    }
    // greedy clusters: signals whose junction centres are within 30 m
    const J = [];
    for (const s of sigs) {
      let j = J.find((q) => q.c.distanceTo(s.centre) < 30);
      if (!j) { j = { sigs: [], c: s.centre.clone(), sum: new THREE.Vector3(), id: s.id }; J.push(j); }
      j.sigs.push(s); j.sum.add(s.centre); j.c.copy(j.sum).divideScalar(j.sigs.length);
      if (s.id < j.id) j.id = s.id;
    }
    for (const j of J) {
      j.x = j.c.x; j.z = j.c.z;
      j.yaw0 = j.sigs.reduce((a, s) => (s.id === j.id ? s.yaw : a), j.sigs[0].yaw);
      j.off = hash(j.id) * CYCLE;
      for (const s of j.sigs) s.ax = this.axis(j, s.yaw);
    }
    this.junctions = J;
    this.origin = origin;
  }

  update(dt, osm, origin, on, fx = 0, fz = 0) {
    this.t += dt;
    this.lamps.visible = on;
    if (!on) return;
    this.collectT -= dt;
    if (this.collectT <= 0 || origin !== this.origin) { this.collect(osm, origin, fx, fz); this.collectT = 1; }
    let n = 0;
    const put = (p, col, sc) => {
      if (!p || n >= MAX) return;
      _m.compose(p, _q0, _s.setScalar(sc));
      this.lamps.setMatrixAt(n, _m);
      this.lamps.setColorAt(n, col);
      n++;
    };
    for (const j of this.junctions) {
      for (const s of j.sigs) {
        const st = this.state(j, s.ax), k = st === 'G' ? 0 : st === 'A' ? 1 : 2;
        put(s.lamps[k], COL[k], 1);
        // the walk signal: people cross alongside the traffic that has green
        if (st === 'G') put(s.go, WALK[0], 0.85);
        else put(s.stop, WALK[1], 0.85);
      }
    }
    this.lamps.count = n;
    this.lamps.instanceMatrix.needsUpdate = true;
    if (this.lamps.instanceColor) this.lamps.instanceColor.needsUpdate = true;
  }

  // a car at (x, z) heading yaw at speed v: how far ahead must it stop (Infinity if it needn't)?
  stopAhead(x, z, yaw, v = 0) {
    const fx = Math.sin(yaw), fz = -Math.cos(yaw);
    let best = Infinity;
    for (const j of this.junctions) {
      const rx = j.x - x, rz = j.z - z, along = rx * fx + rz * fz;
      if (along < 3 || along > 60) continue;
      if (Math.abs(rx * -fz + rz * fx) > 10) continue;
      const st = this.state(j, this.axis(j, yaw));
      if (st === 'G') continue;
      const d = along - 12; // the stop line: back from the middle of the junction
      if (d < -1.5) continue; // already over the line: clear the junction
      if (st === 'A' && d < (v * v) / 10) continue; // too close to stop on amber: go
      best = Math.min(best, Math.max(0, d));
    }
    return best;
  }

  // did a move from (x0, z0) to (x1, z1) just cross into a junction on red? → the junction, else null
  ranRed(x0, z0, x1, z1, yaw) {
    const fx = Math.sin(yaw), fz = -Math.cos(yaw);
    for (const j of this.junctions) {
      const a0 = (j.x - x0) * fx + (j.z - z0) * fz, a1 = (j.x - x1) * fx + (j.z - z1) * fz;
      if (!(a0 > 12 && a1 <= 12)) continue;
      if (Math.abs((j.x - x1) * -fz + (j.z - z1) * fx) > 10) continue;
      if (this.state(j, this.axis(j, yaw)) === 'R') return j;
    }
    return null;
  }

  clear() { this.junctions = []; this.lamps.count = 0; }
}
const _q0 = new THREE.Quaternion();
