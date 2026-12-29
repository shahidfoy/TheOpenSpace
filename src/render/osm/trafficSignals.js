import * as THREE from 'three';
import { streetKit } from './streetKit.js';
import { SCRAMBLE, inPoly } from './crossing.js';

// TRAFFIC LIGHTS THAT WORK. The street kit's signals (placed by the OSM worker where a city street meets a
// junction, lamps facing the incoming drivers) are grouped into junctions. Each junction runs a two-phase cycle:
// one direction of travel green, amber, all red, then the crossing direction. The lenses in the model are dark;
// the lit lamp (and the walk / don't-walk figure lower down) is drawn here, one small glowing instance each.
// Traffic stops at the line on red (and on amber when it can), and you get a ticket if police see you run one.

const GREEN = 11, AMBER = 2.6, CLEAR = 1.4, CYCLE = 2 * (GREEN + AMBER + CLEAR);
// THE SCRAMBLE has a third phase: every car stands and everyone on foot crosses at once, whichever way they like. WALK_GO
// s of the walk light, WALK_FLASH while it blinks (those out on the paint finish), a moment of red all round, then the
// two streets in turn.
const WALK_GO = 22, WALK_FLASH = 9, WALK_END = WALK_GO + WALK_FLASH + 3, TURN = 16, BIG = WALK_END + 2 * (TURN + AMBER + CLEAR + 0.8);
const COL = [new THREE.Color(0.15, 3.2, 1.6), new THREE.Color(3.4, 1.7, 0.1), new THREE.Color(3.4, 0.25, 0.18)]; // green, amber, red (glowing)
const WALK = [new THREE.Color(0.2, 2.6, 1.4), new THREE.Color(3, 0.3, 0.2)];
const MAX = 480;
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return ((h >>> 0) % 10000) / 10000; };
const _v = new THREE.Vector3(), _d = new THREE.Vector3(), _m = new THREE.Matrix4(), _s = new THREE.Vector3();

export class TrafficSignals {
  constructor(scene) {
    this.junctions = [];
    this.t = 0;
    this.inBox = []; // the cars in the middle of the Scramble
    this.collectT = 0;
    const mat = new THREE.MeshBasicMaterial({ toneMapped: false, fog: false });
    this.group = scene;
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
    if (j.box) {
      const p = this.big(j) - WALK_END - (ax === 1 ? BIG / 2 - WALK_END / 2 : 0);
      return p >= 0 && p < TURN ? 'G' : p >= TURN && p < TURN + AMBER ? 'A' : 'R';
    }
    let p = (this.t + j.off) % CYCLE;
    if (ax === 1) p = (p + CYCLE / 2) % CYCLE;
    return p < GREEN ? 'G' : p < GREEN + AMBER ? 'A' : 'R';
  }

  // s until the Scramble's lights belong to somebody else than direction ax, which has the green
  leftOf(j, ax) { return TURN + AMBER + CLEAR + 0.8 - (this.big(j) - WALK_END - (ax === 1 ? BIG / 2 - WALK_END / 2 : 0)); }

  // (nobody sets off while a car is still on its way out of the middle: the walk light waits for the last of them)
  waitClear(dt) {
    const j = this.junctions.find((q) => q.box);
    this.inBox.length = 0;
    if (j) for (const c of this.cars || []) if (c.live && Math.abs(c.pos.x - j.x) < 48 && Math.abs(c.pos.z - j.z) < 48 && this.bodyIn(j.box, c)) this.inBox.push(c);
    // (nor is a street's green run down by the other street's last cars still turning in there: it starts when they're out)
    const p = j ? this.big(j) - WALK_END : -1, ax = p >= 0 && p < 0.4 ? 0 : p >= BIG / 2 - WALK_END / 2 && p < BIG / 2 - WALK_END / 2 + 0.4 ? 1 : -1;
    if (ax < 0) this.wait = 0;
    else if (this.inBox.some((c) => this.axis(j, c.yaw) !== ax) && (this.wait = (this.wait || 0) + dt) < 14) this.lag = (this.lag || 0) + dt;
    if (!j || this.big(j) < BIG - 0.4) { this.held = 0; return; }
    if ((this.held = (this.held || 0) + dt) < 20 && this.inBox.length) this.lag = (this.lag || 0) + dt;
  }
  // any of its body, not only the middle of it: a bus with its tail still on the paint counted as gone, and the walk light
  // came on round it
  bodyIn(box, c) {
    const l = (c.len || 4.4) * 0.45, s = Math.sin(c.yaw) * l, k = -Math.cos(c.yaw) * l;
    return inPoly(box, c.pos.x, c.pos.z) || inPoly(box, c.pos.x + s, c.pos.z + k) || inPoly(box, c.pos.x - s, c.pos.z - k);
  }
  big(j) { return this.hold ?? (((this.t + j.off - (this.lag || 0)) % BIG) + BIG) % BIG; } // (hold: a moment of the cycle kept, for pictures)
  // the Scramble's walk phase: go (the light is green), on (people may be out on it), t (s since it came on), left (s
  // until the cars may move)
  walk(j) {
    const t = this.big(j);
    return { go: t < WALK_GO, on: t < WALK_END - 2, t, left: Math.max(0, WALK_END - t), flash: t >= WALK_GO && t < WALK_GO + WALK_FLASH };
  }

  // may someone at (x, z), on the crossing of a street, set off heading yaw? (their own direction has the green, or no lights stand there)
  mayCross(x, z, yaw) {
    let j = null, d = 45; for (const q of this.junctions || []) { const e = Math.hypot(q.x - x, q.z - z); if (e < d) { d = e; j = q; } }
    return !j || (j.box ? this.walk(j).go : this.state(j, this.axis(j, yaw)) === 'G' && this.state(j, 1 - this.axis(j, yaw)) === 'R');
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
    // (the two halves of one big crossing, over a divided road: one set of lights. Each had its own time, and the cars
    // let into the middle by the one stood there before the other)
    J.forEach((j, i) => { const q = J.slice(0, i).find((o) => o.c.distanceTo(j.c) < 62 && Math.abs(Math.sin(2 * (o.yaw0 - j.yaw0))) < 0.5); if (q) { j.off = q.off; j.yaw0 = q.yaw0; for (const s of j.sigs) s.ax = this.axis(j, s.yaw); } });
    const S = this.scramble(osm);
    // (the map's own lights in the middle of it go: a car let into the crossing stood there at them, and shut it)
    this.junctions = S ? [...J.filter((j) => Math.hypot(j.x - S.x, j.z - S.z) > 32), S] : J;
    this.origin = origin;
  }

  // the Scramble's own lights. The survey leaves the signals out there (so the traffic drove straight over the crossing):
  // the street kit's, one at the kerb of each road in, its arm over the lanes
  scramble(osm) {
    const Z = osm.plateau?.zones?.find((z) => z.Z.id === 'shibuya' && z.state === 'ready' && z.off != null && z.group?.visible);
    if (this.posts) this.posts.visible = !!Z;
    if (!Z) return null;
    const g = Z.group.position, K = streetKit()?.signal_R, view = osm.view || osm.plateau.view, box = SCRAMBLE.box.map(([x, z]) => [x + g.x, z + g.z]);
    if (K && !this.posts) {
      this.posts = new THREE.Group();
      for (const k of K.all ? ['all'] : ['base', 'tint']) if (K[k]) {
        const m = new THREE.InstancedMesh(K[k], osm.props.mat, SCRAMBLE.poles.length);
        m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(SCRAMBLE.poles.length * 3).fill(1), 3);
        m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
        this.posts.add(m);
      }
      this.group.add(this.posts);
    }
    const sigs = SCRAMBLE.poles.map(([x, z, rot], i) => {
      const p = new THREE.Vector3(x + g.x, 0, z + g.z);
      p.y = view.standAtXZ(p.x, p.z) - 0.02;
      const M = new THREE.Matrix4().makeRotationY(rot).setPosition(p), at = (k) => K?.marks[k]?.clone().applyMatrix4(M);
      for (const m of this.posts?.children || []) { m.setMatrixAt(i, M); m.instanceMatrix.needsUpdate = true; }
      return { id: 'scramble:' + i, p, yaw: Math.PI - rot, ax: 0, lamps: [at('lamp_0'), at('lamp_1'), at('lamp_2')], stop: at('walk_stop'), go: at('walk_go') };
    });
    const j = { id: 'scramble', sigs, box, off: 0, yaw0: SCRAMBLE.yaw0, x: g.x, z: g.z };
    for (const s of sigs) s.ax = this.axis(j, s.yaw);
    return j;
  }

  update(dt, osm, origin, on, fx = 0, fz = 0) {
    this.t += dt;
    this.lamps.visible = on;
    if (!on) return;
    this.waitClear(dt);
    this.collectT -= dt;
    if (this.collectT <= 0 || origin !== this.origin) { this.collect(osm, origin, fx, fz); this.collectT = 1; }
    // (which lamp shines on each: worked out every frame, sent only when one of them has changed)
    const was = this.shown ||= new Uint8Array(MAX * 2);
    let n = 0, q = 0, same = this.shownOf === this.junctions;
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
        // the walk signal: people cross alongside the traffic that has green
        // (at the Scramble all of them together, on their own phase; blinking before it ends)
        const w = j.box ? this.walk(j) : null;
        const f = w ? w.go || w.flash : st === 'G', c = 1 + k * 3 + (f ? (!w?.flash || (w.t * 2.5) % 1 < 0.55 ? 1 : 2) : 0);
        if (q >= was.length) break;
        if (was[q] !== c) { was[q] = c; same = false; }
        q++;
      }
    }
    if (same) return;
    this.shownOf = this.junctions; q = 0;
    for (const j of this.junctions) for (const s of j.sigs) {
      if (q >= was.length) break;
      const c = was[q++] - 1, k = Math.floor(c / 3), f = c % 3;
      put(s.lamps[k], COL[k], 1);
      if (f === 1) put(s.go, WALK[0], 0.85); else if (!f) put(s.stop, WALK[1], 0.85);
    }
    this.lamps.count = n;
    this.lamps.instanceMatrix.needsUpdate = true;
    if (this.lamps.instanceColor) this.lamps.instanceColor.needsUpdate = true;
  }

  // a car at (x, z) heading yaw at speed v: how far ahead must it stop (Infinity if it needn't)?
  // (room: how far it is to where it would have to stand behind the cars ahead; wait: how long it has stood)
  // (len: how long it is, bumper to bumper)
  stopAhead(x, z, yaw, v = 0, room = Infinity, wait = 0, len = 4.2) {
    const fx = Math.sin(yaw), fz = -Math.cos(yaw);
    let best = Infinity, best2 = Infinity, first = Infinity; // (the first line we come to: held at two at once, with their greens never together, a car stood for good)
    for (const j of this.junctions) {
      if (j.box) { best = Math.min(best, this.stopBox(j, x, z, yaw, v, fx, fz, len)); continue; }
      const rx = j.x - x, rz = j.z - z, along = rx * fx + rz * fz;
      if (along < 3 || along > 60) continue;
      if (Math.abs(rx * -fz + rz * fx) > 10) continue;
      const d = along - 12; // the stop line: back from the middle of the junction
      if (d < -1.5 || d >= first) continue; // already over the line: clear the junction
      first = d; best2 = Infinity;
      const st = this.state(j, this.axis(j, yaw));
      if (st === 'G' && !(room < along + 7 && d > -0.5 && wait < 9)) continue; // (green, but no room beyond: it would stand in the other street's way)
      if (st === 'A' && d < (v * v) / 10) continue; // too close to stop on amber: go
      best2 = Math.max(0, d);
    }
    return Math.min(best, best2);
  }

  // the same for the Scramble: the line is where our way comes to the crossings' edge. And whoever is out on the paint
  // in front of us, light or no light, is let over
  stopBox(j, x, z, yaw, v, fx, fz, len = 4.2) {
    if (Math.abs(x - j.x) > 95 || Math.abs(z - j.z) > 95) return Infinity;
    let d = Infinity, far = 0, inside = false;
    const B = j.box;
    for (let i = 0, k = B.length - 1; i < B.length; k = i++) {
      const [ax, az] = B[k], [bx, bz] = B[i], ex = bx - ax, ez = bz - az, den = fx * ez - fz * ex;
      if ((az > z) !== (bz > z) && x < (ex * (z - az)) / ez + ax) inside = !inside;
      if (Math.abs(den) < 1e-6) continue;
      const t = ((ax - x) * ez - (az - z) * ex) / den, u = ((ax - x) * fz - (az - z) * fx) / den;
      if (t > 0 && u >= 0 && u <= 1) { d = Math.min(d, t); far = Math.max(far, t); }
    }
    let out = Infinity;
    if (!inside && d < 60) {
      const s = d - 0.9 - len / 2; // (the bonnet, not the middle of it, stops at the line: a lorry held as if it were a car stood with its front on the paint)
      const ax = this.axis(j, yaw), st = this.state(j, ax);
      if (st !== 'G' && s > -1.5 && !(st === 'A' && s < (v * v) / 10)) out = Math.max(0, s);
      // (and with the green, not into a crossing we couldn't get out of: someone standing about in the middle of it, or
      // cars at a stand in there or just past it)
      else if (s > -1.5 && d < 25) {
        const stuck = (q, w, far) => { const rx = q.x - x, rz = q.z - z, l = rx * fx + rz * fz; return l > d && l < d + far && Math.abs(-rx * fz + rz * fx) < w; };
        const same = (c) => Math.sin(c.yaw) * fx - Math.cos(c.yaw) * fz;
        // (nor before the other street's last cars are out of it: two streams nose to nose in there never come apart)
        // (nor so late that the walk light would find it out there: a bus takes twice as long over it as a car)
        const slow = len > 5.5, time = (far + len / 2) / (slow ? 5.5 : 6.5) + (v < 3 ? (slow ? 5 : 3) : 0);
        if (s > (v * v) / 7 && time > this.leftOf(j, ax) + 3) out = Math.max(0, s);
        if ((this.me && stuck(this.me, 3, 48)) || this.inBox.some((c) => Math.abs(same(c)) < 0.6 || (c.speed < 1 && same(c) > 0)) || this.cars?.some((c) => c.live && c.speed < 1 && same(c) > 0.6 && stuck(c.pos, 2.2, 52))) out = Math.max(0, s);
      }
    }
    if (inside || d < 25) for (const p of this.walkers || []) {
      // (a car already in the middle has to get out of it: it stops for whoever is walking across its bonnet, and those
      // who stand waiting for it to go let it by)
      if (!p.crossing || (inside && !(p.at?.v > 0.35))) continue;
      const rx = p.pos.x - x, rz = p.pos.z - z, along = rx * fx + rz * fz;
      if (along > 1 && along < (inside ? 5.9 + len / 2 : 24) && Math.abs(-rx * fz + rz * fx) < 1.9) out = Math.min(out, Math.max(0, along - 1.5 - len / 2));
    }
    return out;
  }

  // did a move from (x0, z0) to (x1, z1) just cross into a junction on red? → the junction, else null
  ranRed(x0, z0, x1, z1, yaw) {
    const fx = Math.sin(yaw), fz = -Math.cos(yaw);
    for (const j of this.junctions) {
      if (j.box) {
        if (!inPoly(j.box, x0, z0) && inPoly(j.box, x1, z1) && this.state(j, this.axis(j, yaw)) === 'R') return j;
        continue;
      }
      const a0 = (j.x - x0) * fx + (j.z - z0) * fz, a1 = (j.x - x1) * fx + (j.z - z1) * fz;
      if (!(a0 > 12 && a1 <= 12)) continue;
      if (Math.abs((j.x - x1) * -fz + (j.z - z1) * fx) > 10) continue;
      if (this.state(j, this.axis(j, yaw)) === 'R') return j;
    }
    return null;
  }

  clear() { this.junctions = []; this.lamps.count = 0; if (this.posts) this.posts.visible = false; }
}
const _q0 = new THREE.Quaternion();
