import * as THREE from 'three';
import { isTouch } from '../../ui/tutorial.js';

const _cam = new THREE.Vector3(), _aim = new THREE.Vector3(), _q2 = new THREE.Vector3(), _dir = new THREE.Vector3();
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { carDoors } from './trains.js';
import { randomLook } from './streetPeople.js';
import { audio } from '../../audio/audio.js';
import { emit } from '../../sim/state.js';

// RIDING A TRAIN, in real time. Stand on a platform beside a train with its doors open and press E: you step into
// the car beside you, and the train goes on its way with you aboard, running its own timetable (trains.js): line
// speed between stations, braking to the mark, the doors, the dwell. Inside it is a car of its own: the long
// benches of a commuter train (or the rows of a Shinkansen), poles, straps, the hanging adverts, the screen over
// each door with the next station, the lights; the city or the tunnel going by the windows. The other passengers
// sit, stand on their phones and hang on to the straps; at each station some get off and others get on, more of
// them at the rush hours. The chimes, the rumble and the motors' whine are synthesised (audio.js).
//
//   WASD walks up and down the car, the mouse looks round, Space sits down (on a free seat near you) or stands up,
//   the wheel goes outside to watch the train run (and back in), E gets off when the doors are open.

const FLOOR = 1.12; // the car's floor above the rail (a platform is 1.1)
const EYE_STAND = 1.58, EYE_SIT = 1.16;

function col(c) { return new THREE.Color(c); }
// a box into a list of parts, coloured
function box(parts, sx, sy, sz, x, y, z, c) {
  const g = new THREE.BoxGeometry(sx, sy, sz); g.translate(x, y + sy / 2, z);
  const k = col(c), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  parts.push(g);
}

// the inside of a car is lit by its own lights: the surfaces glow a little with their own colour, more at night
const shellMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.08, emissive: 0xffffff, emissiveIntensity: 0.3 });
shellMat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = emissive * vColor.rgb;'); };
const steelMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.85, emissive: 0xffffff, emissiveIntensity: 0.15 });
steelMat.onBeforeCompile = shellMat.onBeforeCompile;
const lightMat = new THREE.MeshBasicMaterial({ color: 0xfffaf0 });
const glassMat = new THREE.MeshStandardMaterial({ color: 0x9fb8c8, roughness: 0.05, metalness: 0.4, transparent: true, opacity: 0.14, depthWrite: false });
const HIDE = new THREE.MeshBasicMaterial({ visible: false });
const ADS = ['#f6c9d0', '#c9e6f6', '#fbe7a6', '#d6f0c8', '#e2d3f5', '#ffd8b5', '#f4f4f4', '#ffe066'];

// the screen over a door: the line's colour down the side, NEXT and the station's name (Japanese, then English)
class Lcd {
  constructor() {
    this.c = document.createElement('canvas'); this.c.width = 512; this.c.height = 128;
    this.tex = new THREE.CanvasTexture(this.c); this.tex.colorSpace = THREE.SRGBColorSpace;
    this.mat = new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false });
    this.key = '';
  }
  draw(line, colour, head, name, sub) {
    const key = [line, colour, head, name, sub].join('|');
    if (key === this.key) return;
    this.key = key;
    const g = this.c.getContext('2d');
    g.fillStyle = '#0b0d12'; g.fillRect(0, 0, 512, 128);
    g.fillStyle = colour || '#80c241'; g.fillRect(0, 0, 18, 128);
    g.fillStyle = '#9aa4b4'; g.font = '600 22px system-ui, sans-serif'; g.textBaseline = 'top';
    g.fillText(line || '', 34, 10);
    g.fillStyle = '#ffb02e'; g.font = '700 24px system-ui, sans-serif'; g.fillText(head, 34, 44);
    g.fillStyle = '#ffffff'; g.font = '800 46px system-ui, "Noto Sans JP", sans-serif';
    const x0 = 34 + g.measureText(head).width * 0 + 130;
    let fs = 46; while (fs > 22 && (g.font = `800 ${fs}px system-ui, "Noto Sans JP", sans-serif`, g.measureText(name).width > 512 - x0 - 12)) fs -= 2;
    g.fillText(name, x0, 40 + (46 - fs) / 2);
    if (sub) { g.fillStyle = '#7fd4ff'; g.font = '600 20px system-ui, sans-serif'; g.fillText(sub, x0, 96); }
    this.tex.needsUpdate = true;
  }
}

// the inside of one car (car metres: +z the way its cab end points, floor at FLOOR); cached by the car's shape
const cache = new Map();
function interiorParts(look, cab) {
  const key = `${look.kind}|${look.len}|${look.w}|${look.h}|${cab}`;
  if (cache.has(key)) return cache.get(key);
  const L = look.len, W = look.w, H = look.h, hw = W / 2 - 0.1, F = FLOOR, C = Math.min(H - 0.3, F + 2.35);
  const shell = [], steel = [], lamps = [], glass = [], leaves = { '1a': [], '1b': [], '-1a': [], '-1b': [] }, seats = [], ads = [];
  const cream = '#ece8df', grey = '#c9cdd3', seatC = look.kind === 'shinkansen' ? '#3b5aa8' : look.kind === 'tram' ? '#8a3b3b' : '#2f5d9e';
  const z0 = -L / 2 + 0.2, z1 = L / 2 - 0.2, end0 = cab < 0 ? z0 + 1.6 : z0, end1 = cab > 0 ? z1 - 1.6 : z1; // (the cab: behind a partition)
  box(shell, W - 0.16, 0.05, end1 - end0, 0, F - 0.05, (end0 + end1) / 2, '#80858f'); // floor
  box(shell, 0.5, 0.012, end1 - end0, 0, F, (end0 + end1) / 2, '#9aa0aa'); // (the aisle's lighter strip)
  box(shell, W - 0.16, 0.05, end1 - end0, 0, C, (end0 + end1) / 2, '#f3f2ee'); // ceiling
  box(shell, 0.5, 0.12, end1 - end0, 0, C - 0.12, (end0 + end1) / 2, '#e4e3df'); // the duct down the middle
  for (const s of [-1, 1]) box(lamps, 0.16, 0.025, end1 - end0 - 1, s * 0.5, C - 0.03, (end0 + end1) / 2); // light strips
  for (const [z, d] of [[end0, 1], [end1, -1]]) { // the end walls, with the gangway door's window (or the cab's)
    box(shell, W - 0.16, C - F, 0.06, 0, F, z + d * 0.03, cream);
    box(shell, 0.9, 1.0, 0.02, 0, F + 0.95, z + d * 0.07, '#2c323a');
    box(steel, 0.95, 1.95, 0.02, 0, F, z + d * 0.065, grey);
  }
  const doors = carDoors(look, cab), DW = 1.3;
  // along each side: wall below and above the windows, the window glass, pillars; openings at the doors
  const cuts = doors.map((z) => [z - DW / 2 - 0.08, z + DW / 2 + 0.08]).sort((a, b) => a[0] - b[0]);
  const segs = []; let a = end0;
  for (const [c0, c1] of cuts) { if (c0 > a + 0.05) segs.push([a, c0]); a = c1; }
  if (end1 > a + 0.05) segs.push([a, end1]);
  const wy0 = F + 0.82, wy1 = F + 1.86;
  for (const s of [-1, 1]) {
    const x = s * hw;
    for (const [p, q] of segs) {
      const m = (p + q) / 2, n = q - p;
      box(shell, 0.06, wy0 - F, n, x, F, m, cream);
      box(shell, 0.06, C - wy1, n, x, wy1, m, cream);
      box(glass, 0.02, wy1 - wy0, n, x + s * 0.02, wy0, m);
      for (let z = p; z <= q + 0.01; z += Math.max(1.2, n / Math.max(1, Math.round(n / 2.2)))) box(shell, 0.1, wy1 - wy0, 0.1, x, wy0, Math.min(q - 0.05, Math.max(p + 0.05, z)), '#d8d4ca');
      box(steel, 0.05, 0.04, n, x - s * 0.04, wy0 - 0.02, m, grey); // the window sill
      if (look.kind === 'shinkansen') continue;
      // a long bench (a sitting place every 0.46 m), its back, the end screens, the rail and straps above
      if (n < 1.6) continue;
      const bn = n - 0.35, bx = x - s * 0.3;
      box(shell, 0.42, 0.33, bn, bx + s * 0.02, F, m, '#3a3d44');
      box(shell, 0.5, 0.1, bn, bx, F + 0.33, m, seatC);
      box(shell, 0.09, 0.42, bn, x - s * 0.07, F + 0.46, m, seatC);
      for (const e of [-1, 1]) box(steel, 0.6, 0.95, 0.04, x - s * 0.32, F + 0.05, m + e * (bn / 2 + 0.02), grey);
      const k = Math.max(1, Math.floor(bn / 0.46));
      for (let i = 0; i < k; i++) seats.push({ x: x - s * 0.36, z: m - bn / 2 + (bn / k) * (i + 0.5), fx: -s, fz: 0 });
      box(steel, 0.035, 0.035, bn, x - s * 0.62, F + 1.86, m, grey);
      for (let z = m - bn / 2 + 0.3; z < m + bn / 2 - 0.2; z += 0.55) { box(steel, 0.02, 0.2, 0.025, x - s * 0.62, F + 1.66, z, '#e8e8e8'); box(steel, 0.025, 0.12, 0.12, x - s * 0.62, F + 1.54, z, '#f0f0f0'); }
    }
    for (const z of doors) {
      box(shell, 0.08, C - (F + 1.92), DW + 0.2, x, F + 1.92, z, cream); // the lintel
      box(steel, 0.035, C - F, 0.035, x - s * 0.5, F, z - DW / 2 - 0.25, grey); // poles by the door
      box(steel, 0.035, C - F, 0.035, x - s * 0.5, F, z + DW / 2 + 0.25, grey);
      // the door leaves (sliding apart, see Ride.update): stainless with a tall window
      for (const [h, dz] of [['a', -DW / 4], ['b', DW / 4]]) {
        const P = leaves[`${s}${h}`];
        box(P, 0.05, 0.95, DW / 2, x + s * 0.05, F - 0.02, z + dz, '#b9bdc3');
        box(P, 0.05, 0.22, DW / 2, x + s * 0.05, F + 1.7, z + dz, '#b9bdc3');
        box(P, 0.05, 0.77, 0.08, x + s * 0.05, F + 0.93, z + dz - DW / 4 + 0.04, '#b9bdc3');
        box(P, 0.05, 0.77, 0.08, x + s * 0.05, F + 0.93, z + dz + DW / 4 - 0.04, '#b9bdc3');
      }
      box(shell, 0.05, 0.012, DW, x - s * 0.04, F, z, '#e8c638'); // the yellow line at the threshold
    }
  }
  if (look.kind === 'shinkansen') { // rows of forward-facing seats, three and two either side of the aisle
    for (let z = end0 + 1.6; z < end1 - 1.0; z += 1.04) {
      for (const x of [-1.4, -0.95, 0.4, 0.85, 1.3]) {
        box(shell, 0.44, 0.42, 0.46, x, F, z, '#3a3d44');
        box(shell, 0.46, 0.1, 0.48, x, F + 0.42, z, seatC);
        box(shell, 0.46, 0.72, 0.1, x, F + 0.5, z - 0.26, seatC);
        box(shell, 0.3, 0.14, 0.11, x, F + 1.2, z - 0.26, '#f4f4f2'); // (the headrest cover)
        seats.push({ x, z: z + 0.05, fx: 0, fz: 1 });
      }
      box(steel, 1.35, 0.05, 0.4, 0.85, F + 1.95, z, grey); box(steel, 0.9, 0.05, 0.4, -1.17, F + 1.95, z, grey); // luggage racks
    }
  } else {
    // the hanging adverts down the middle of the car, and the sliding panels' screens over the doors
    for (let z = end0 + 2.2; z < end1 - 1.6; z += 2.6) for (const x of [-0.36, 0.36]) ads.push([x, C - 0.44, z]);
  }
  for (const [x, y, z] of ads) box(shell, 0.56, 0.34, 0.012, x, y, z, ADS[(Math.abs(Math.round(z * 7 + x * 3)) | 0) % ADS.length]);
  const out = {
    shell: mergeGeometries(shell), steel: steel.length ? mergeGeometries(steel) : null, lamps: mergeGeometries(lamps), glass: mergeGeometries(glass),
    leaves: Object.fromEntries(Object.entries(leaves).map(([k, v]) => [k, v.length ? mergeGeometries(v) : null])),
    seats, doors, hw, C, end0, end1, ads,
  };
  cache.set(key, out);
  return out;
}

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ');

export class TrainRide {
  constructor(view) {
    this.view = view;
    this.active = false;
    this.lcd = new Lcd();
    this.people = [];
    this.eye = new THREE.Vector3();
    this.info = null;
  }
  get trains() { return this.view.osm.rail.trains; }

  // a train with its doors open beside the walker at P: { R, m (the car), lx, lz } or null
  near(P) {
    for (const R of this.trains.list) {
      if (!(R.doors > 0.5) || !R.side) continue;
      const W = R.look.w, L = R.look.len;
      for (const m of R.g.children) {
        const ry = m.rotation.y, c = Math.cos(ry), sn = Math.sin(ry), dx = P.x - m.position.x, dz = P.z - m.position.z;
        const lx = dx * c - dz * sn, lz = dx * sn + dz * c;
        if (Math.abs(lz) > L / 2 - 0.4 || lx * R.side < W / 2 - 0.6 || lx * R.side > W / 2 + 2.6) continue;
        if (Math.abs(P.y - (m.position.y + 1.1)) > 1.6) continue;
        return { R, m, lx, lz };
      }
    }
    return null;
  }

  board(hit) {
    const { R, m } = hit;
    this.R = R; this.m = m; this.active = true;
    this.trains.rider = R;
    this.trains.onLost = (T) => { if (T === this.R) this.lost(); };
    const I = this.I = interiorParts(R.look, m.userData.cab);
    // the car's outside goes (you're in it); its inside comes
    this.saved = m.material; m.material = HIDE;
    m.userData.lit.visible = false;
    R.hideCar = m;
    const g = this.inside = new THREE.Group();
    const add = (geo, mat, sh = true) => { if (!geo) return null; const o = new THREE.Mesh(geo, mat); o.castShadow = sh; o.receiveShadow = true; g.add(o); return o; };
    add(I.shell, shellMat); add(I.steel, steelMat, false); add(I.lamps, lightMat, false);
    const gl = add(I.glass, glassMat, false); if (gl) gl.renderOrder = 2;
    this.leaves = {};
    for (const k of Object.keys(I.leaves)) this.leaves[k] = add(I.leaves[k], steelMat, false);
    // the screens over the doors, facing in
    for (const s of [-1, 1]) for (const z of I.doors) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.215), this.lcd.mat);
      p.position.set(s * (I.hw - 0.05), FLOOR + 2.06, z); p.rotation.y = -s * Math.PI / 2;
      g.add(p);
    }
    m.add(g);
    // you, just inside the door you came through, looking across the car
    const zD = I.doors.reduce((b, z) => (Math.abs(z - hit.lz) < Math.abs(b - hit.lz) ? z : b), I.doors[0] ?? 0);
    this.x = R.side * (I.hw - 0.75); this.z = zD; this.seat = null;
    this.yaw = R.side * Math.PI / 2; this.pitch = -0.05;
    this.outside = false; this.camDist = 22; this.oyaw = 0.6; this.opitch = 0.25;
    this.populate();
    this.people = this.people.filter((p) => p.seat || Math.hypot(p.x - this.x, p.z - this.z) > 1.3); // (room where you stand)
    this.dist = 0; this.doorsWas = R.doors; this.closing = false; this.announced = null; this.moving = R.v > 0.5;
    this.tick = 0;
    audio.chime('door');
    const nm = this.nameOf(R.atStop?.st);
    emit('toast', { text: `🚆 ${this.lineName()}${nm ? ` · at ${nm}` : ''} · ${isTouch() ? 'stick to walk · SIT and OUTSIDE below · GET OFF at a station' : 'WASD walk · Space sit · wheel: outside view · E get off at a station'}` });
  }

  lineName() { const i = this.R.info; return i ? i.en || i.name : this.R.look.kind === 'shinkansen' ? 'Shinkansen' : this.R.T.tunnel ? 'Subway' : 'Local train'; }
  nameOf(st) { return st ? st.en || st.name || '' : ''; }

  // who's aboard: more at the rush hours, few late at night
  populate() {
    const h = this.view.localHour ?? 12, I = this.I;
    const rush = (h > 7 && h < 9.5) || (h > 17 && h < 19.5), late = h > 23 || h < 5.5;
    const fill = rush ? 0.95 : late ? 0.25 : 0.6;
    this.people = [];
    for (const s of I.seats) if (Math.random() < fill) this.people.push(this.person({ seat: s }));
    const standing = Math.round(rush ? 16 : late ? 0 : 3 + Math.random() * 4);
    for (let i = 0; i < standing; i++) this.people.push(this.person({ x: (Math.random() < 0.5 ? -1 : 1) * (I.hw - 0.62 - Math.random() * 0.2), z: I.end0 + 1 + Math.random() * (I.end1 - I.end0 - 2) }));
  }
  person({ seat = null, x = 0, z = 0 }) {
    const p = { look: randomLook(), scale: 0.94 + Math.random() * 0.12, phase: Math.random() * 10, gait: 0, seat, x: seat ? seat.x : x, z: seat ? seat.z : z, ax: 0, az: 1, path: null, s: { pos: new THREE.Vector3(), yaw: 0, scale: 1, gait: 0, phase: 0, sit: 0 } };
    p.look2 = 0.35; p.phone = Math.random() < (seat ? 0.55 : 0.4); p.strap = !seat && !p.phone ? true : Math.random() < 0.5;
    p.sleepy = seat && !p.phone && Math.random() < 0.35; // (dozing, head down)
    if (seat) { p.ax = seat.fx; p.az = seat.fz; seat.taken = p; }
    else { p.ax = x > 0 ? 1 : -1; p.az = 0; } // standing at the seats, facing the window
    return p;
  }
  freeSeat(x, z, r = 1.4) {
    let best = null, bd = r;
    for (const s of this.I.seats) { if (s.taken) continue; const d = Math.hypot(s.x - x, s.z - z); if (d < bd) { bd = d; best = s; } }
    return best;
  }

  // at a station: some get off (to the nearest door, out onto the platform), others get on and find a place
  exchange() {
    const I = this.I, side = this.R.side, doors = I.doors;
    if (!doors.length) return;
    const nearDoor = (z) => doors.reduce((b, d) => (Math.abs(d - z) < Math.abs(b - z) ? d : b), doors[0]);
    for (const p of this.people) {
      if (p.path || Math.random() > 0.3) continue;
      const zD = nearDoor(p.z);
      if (p.seat) { p.seat.taken = null; p.seat = null; }
      p.path = [[side * (I.hw - 0.9), zD + (Math.random() - 0.5) * 0.5], [side * (I.hw + 0.2), zD], [side * (I.hw + 1.9), zD + (Math.random() - 0.5) * 1.2]];
      p.leave = true; p.wait = Math.random() * 3;
    }
    const h = this.view.localHour ?? 12, rush = (h > 7 && h < 9.5) || (h > 17 && h < 19.5);
    const n = Math.round((rush ? 8 : 3) * (0.5 + Math.random()));
    for (let i = 0; i < n; i++) {
      const zD = doors[(Math.random() * doors.length) | 0];
      const s = this.freeSeat(side * (I.hw - 0.3), zD, 6);
      const p = this.person({ x: side * (I.hw + 1.9), z: zD + (Math.random() - 0.5) * 1.4 });
      const to = s ? [s.x, s.z] : [-side * (I.hw - 0.62), zD + (Math.random() - 0.5) * 2.5];
      p.path = [[side * (I.hw + 0.2), zD], [side * (I.hw - 0.9), zD], to];
      if (s) { s.taken = p; p.target = s; }
      p.wait = 1.5 + Math.random() * 4; p.boarding = true;
      this.people.push(p);
    }
  }

  // the passengers in the world, for the street's people renderer (called after the trains have moved this frame)
  crowd() {
    if (!this.active) return [];
    const m = this.m; m.updateWorldMatrix(true, false);
    const ry = m.rotation.y, c = Math.cos(ry), sn = Math.sin(ry), out = [];
    for (const p of this.people) {
      const S = p.s;
      if (!this.outside && !p.seat && Math.hypot(p.x - this.x, p.z - this.z) < 0.45) continue; // (not through your eyes)
      S.pos.set(p.x, FLOOR, p.z).applyMatrix4(m.matrixWorld);
      const wx = p.ax * c + p.az * sn, wz = -p.ax * sn + p.az * c;
      S.yaw = Math.atan2(wx, -wz); S.look = p.look; S.scale = p.scale; S.gait = p.gait; S.phase = p.phase;
      S.sit = p.seat && !p.path ? 1 : 0;
      S.phone = p.phone && !p.path; S.look2 = p.sleepy ? 0.7 : p.phone ? 0.4 : 0.05;
      S.armR = S.armL = S.elbowR = S.elbowL = undefined;
      if (p.path) { /* walking */ } else if (S.phone) { S.armR = 0.7; S.elbowR = 1.6; S.armL = 0.55; S.elbowL = 1.45; } else if (p.strap && !S.sit) { S.armR = 2.75; S.elbowR = 0.3; }
      out.push(S);
    }
    return out;
  }

  // sit in the nearest free seat, or stand up from it (Space, or the SIT button on a phone)
  toggleSeat() {
    if (!this.R) return;
    if (this.seat) { this.seat.taken = null; this.x = this.seat.x - Math.sign(this.seat.x || 1) * 0.5 * (this.seat.fx ? 1 : 0); this.seat = null; }
    else { const s = this.freeSeat(this.x, this.z); if (s) { this.seat = s; s.taken = this; this.yaw = Math.atan2(-s.fx, -s.fz); } }
  }
  // step outside to watch the train run, or back in (the mouse wheel, or the VIEW button on a phone)
  // how far from the train along the track (ahead of its head, or behind its tail) the outside camera can be and still
  // see it: the first of d and a few nearer steps with nothing solid (a tunnel, a station hall, another train) between
  clearDist(R, front, d, len) {
    const T = this.trains, solids = [];
    for (const L of R.legs) L.t.mesh?.traverse((o) => { if (o.userData.railSolid && !solids.includes(o)) solids.push(o); });
    for (const X of T.list) if (X !== R) for (const c of X.g.children) solids.push(c);
    const Q = T.behind(R, front ? 0.5 : len - 0.5, _aim), ray = (this.ray ||= new THREE.Raycaster());
    let k = d;
    for (const step of [d, 10, 7, 4.5]) {
      if (step > d) continue;
      k = step;
      const P = T.behind(R, front ? -step : len + step, _cam);
      P.y += 1.4; Q.y = T.behind(R, front ? 0.5 : len - 0.5, _q2).y + 1.9;
      const dir = _dir.subVectors(Q, P), dist = dir.length();
      ray.set(P, dir.normalize()); ray.far = Math.max(0.1, dist - 1);
      if (!ray.intersectObjects(solids, false).length) break;
    }
    return k;
  }
  toggleOutside() { if (!this.R) return; this.outside = !this.outside; if (this.outside) this.camDist = 24; }

  update(dt, I, camera) {
    const R = this.R, m = this.m, In = this.I;
    if (!R || !m.parent) return this.lost();
    // ---- you: look, walk, sit
    if (I.jump && !this.jumpWas) this.toggleSeat();
    this.jumpWas = I.jump;
    if (I.zoom && I.zoom !== 1) {
      if (!this.outside && I.zoom > 1.01) { this.outside = true; this.camDist = 24; }
      else if (this.outside) { this.camDist = THREE.MathUtils.clamp(this.camDist * I.zoom, 5, 140); if (this.camDist < 7 && I.zoom < 1) this.outside = false; }
    }
    if (this.outside) { this.oyaw -= I.lookX * 0.005; this.opitch = THREE.MathUtils.clamp(this.opitch + I.lookY * 0.004, -0.1, 1.3); }
    else { this.yaw -= I.lookX * 0.005; this.pitch = THREE.MathUtils.clamp(this.pitch + I.lookY * 0.004, -1.2, 1.2); }
    if (!this.seat && !this.outside && (I.move.x || I.move.y)) {
      const sp = 1.3 * dt, fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
      let x = this.x + (fx * I.move.y + -fz * I.move.x) * sp, z = this.z + (fz * I.move.y + fx * I.move.x) * sp;
      const atDoor = In.doors.some((d) => Math.abs(d - z) < 0.55);
      x = THREE.MathUtils.clamp(x, -(In.hw - (atDoor ? 0.25 : 0.68)), In.hw - (atDoor ? 0.25 : 0.68));
      z = THREE.MathUtils.clamp(z, In.end0 + 0.4, In.end1 - 0.4);
      this.x = x; this.z = z;
    }
    if (this.seat) { this.x = this.seat.x; this.z = this.seat.z; }
    // ---- the doors: slide apart on the platform's side
    const open = R.doors || 0;
    for (const s of [-1, 1]) for (const h of ['a', 'b']) { const o = this.leaves[`${s}${h}`]; if (o) o.position.z = s === R.side ? (h === 'a' ? -1 : 1) * open * 0.64 : 0; }
    // ---- the timetable as you hear it: chimes and announcements
    // the next station: the timetable's (on this piece of track), else the nearest one ahead along the way it runs
    if ((this.guessT = (this.guessT || 0) - dt) <= 0) { this.guessT = 1.5; this.guess = R.next ? null : this.ahead(R); }
    const st = R.atStop?.st, next = R.next?.st || this.guess?.st;
    if (open > 0.05 && this.doorsWas <= 0.05) {
      audio.chime('door');
      const left = (R.side > 0) !== !!R.rev;
      emit('toast', { text: `🚉 ${this.nameOf(st) || 'Station'} · the doors on the ${left ? 'left' : 'right'} are open${this.view.walk ? ' · E to get off' : ''}` });
      this.exchange(); this.closing = false;
    }
    if (R.atStop && R.dwell > 0 && R.dwell < 6.5 && !this.closing) { this.closing = true; audio.chime('close'); }
    const moving = R.v > 0.5;
    if (moving && !this.moving) { this.announced = null; const nm = this.nameOf(next); if (nm) { audio.chime('next'); emit('toast', { text: `🚆 This is the ${this.lineName()} · the next station is ${nm}` }); } }
    this.moving = moving;
    const togo = R.togo != null ? R.togo : this.guess ? this.guess.d : Infinity;
    if (next && togo < 420 && togo > 30 && this.announced !== next) { this.announced = next; audio.chime('next'); emit('toast', { text: `🚆 We will soon arrive at ${this.nameOf(next)}` }); }
    this.doorsWas = open;
    // ---- the screen over the doors (Japanese and English in turn)
    this.tick += dt;
    const jp = Math.floor(this.tick / 4) % 2 === 0, S2 = R.atStop && R.dwell > 0 ? st : next;
    const nm = S2 ? (jp ? S2.name || S2.en : S2.en || S2.name) : '';
    this.lcd.draw(this.lineName(), R.info?.colour, R.atStop && R.dwell > 0 ? (jp ? 'ただいま' : 'NOW AT') : (jp ? 'つぎは' : 'NEXT'), nm || (jp ? '—' : '—'), R.atStop && R.dwell > 0 ? '' : togo < 5000 ? `${togo > 1000 ? (togo / 1000).toFixed(1) + ' km' : Math.round(togo) + ' m'}` : '');
    // ---- the passengers: the ones on the move walk their path; the rest sway a little with the car
    const acc = R.v - (R.prevV ?? R.v);
    for (let i = this.people.length - 1; i >= 0; i--) {
      const p = this.people[i];
      p.phase += dt * (p.path ? 4.2 : 0.4);
      if (p.path) {
        if (p.wait > 0) { p.wait -= dt; if (!p.boarding) p.gait = 0; continue; }
        if (open < 0.6 && (p.boarding ? p.path.length === 3 : p.path.length <= 2)) { p.gait = 0; continue; } // (the doors are shut)
        const [tx, tz] = p.path[0], dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz), st2 = 1.15 * dt;
        p.gait = 0.85;
        if (d > 0.01) { p.ax = dx / d; p.az = dz / d; }
        if (d <= st2) { p.x = tx; p.z = tz; p.path.shift(); }
        else { p.x += (dx / d) * st2; p.z += (dz / d) * st2; }
        if (!p.path.length) {
          p.path = null; p.gait = 0;
          if (p.leave) { this.people.splice(i, 1); continue; }
          if (p.target) { p.seat = p.target; p.ax = p.seat.fx; p.az = p.seat.fz; } else { p.ax = p.x > 0 ? 1 : -1; p.az = 0; }
        }
      }
    }
    // the rails under you: a joint every 25 m, the near bogies over it one after the other
    if (R.v > 1) {
      const d0 = this.dist; this.dist += R.v * dt;
      const ph0 = d0 % 25, ph1 = this.dist % 25, k = Math.min(1, R.v / 20) * (this.outside ? 0.4 : 1);
      if (ph1 < ph0) audio.clack(k);
      if (ph0 < 14 && ph1 >= 14) audio.clack(k * 0.8);
    }
    audio.train.set(R.v, (R.v - (this.lastV ?? R.v)) / Math.max(dt, 1e-3), !this.outside);
    this.lastV = R.v;
    // ---- the camera: your eyes in the car (riding along with every sway of it), or outside watching it run
    m.updateWorldMatrix(true, false);
    const sway = Math.sin(this.tick * 1.7) * 0.004 * Math.min(1, R.v / 15) - acc * 0.0;
    const eyeY = FLOOR + (this.seat ? EYE_SIT : EYE_STAND);
    this.eye.set(this.x + sway, eyeY, this.z).applyMatrix4(m.matrixWorld);
    if (this.outside) {
      m.material = this.saved; m.userData.lit.visible = true; R.hideCar = null; this.inside.visible = false;
      const cx = m.position.x, cy = m.position.y + 2, cz = m.position.z;
      const T = this.trains, inTunnel = (x) => T.inTunnel(R, x);
      const len = R.g.children.length * R.look.len, d = THREE.MathUtils.clamp(this.camDist * 0.5, 6, 14);
      let back = d;
      while (back > 3 && !inTunnel(len + back)) back -= 1.5;
      const headIn = inTunnel(-1), tailIn = inTunnel(len + back);
      if (R.T.tunnel && (headIn || tailIn)) {
        // (underground there's only the tunnel: watch from the track itself, ahead of the train looking back at it
        // coming, or behind its last car; the track's own curve and grade keep the camera inside the tunnel. Behind,
        // only as far back as the tunnel goes: the ramp down from the street at a portal, or an open piece, would put
        // the camera under the city with nothing round it; just into the tunnel, watch from ahead. Climbing out, with
        // the head already on the portal's ramp, watch from behind; while the whole train is at the tunnel's mouth,
        // the open-air camera below keeps above the ground.)
        const front = headIn && (Math.cos(this.oyaw) >= 0 || !tailIn);
        // (and close enough to see it: a station hall's wall on a curve, or another train, can stand between; a few
        // times a second, step in along the track until the sight of the train is clear)
        if ((this.losT -= dt) <= 0 || this.losFront !== front) { this.losT = 0.25; this.losFront = front; this.losD = this.clearDist(R, front, front ? d : back, len); }
        const dd = Math.min(front ? d : back, this.losD ?? 99);
        const P = T.behind(R, front ? -dd : len + dd, _cam), Q = T.behind(R, front ? 0 : len, _aim);
        const ux = Q.x - P.x, uz = Q.z - P.z, ul = Math.hypot(ux, uz) || 1, side = Math.sin(this.oyaw) * 1.1;
        camera.position.set(P.x - (uz / ul) * side, P.y + 1.4 + Math.min(1, Math.max(0, this.opitch)) * 1.2, P.z + (ux / ul) * side);
        camera.lookAt(Q.x, Q.y + 1.9, Q.z);
      } else {
        camera.position.set(cx + Math.sin(this.oyaw) * Math.cos(this.opitch) * this.camDist, cy + Math.sin(this.opitch) * this.camDist, cz + Math.cos(this.oyaw) * Math.cos(this.opitch) * this.camDist);
        const gh = this.view.groundAtXZ?.(camera.position.x, camera.position.z);
        if (gh != null && camera.position.y < gh + 1.5) camera.position.y = gh + 1.5;
        camera.lookAt(cx, cy, cz);
      }
    } else {
      m.material = HIDE; m.userData.lit.visible = false; R.hideCar = m; this.inside.visible = true;
      camera.position.copy(this.eye);
      m.getWorldQuaternion(_q);
      camera.quaternion.copy(_q).multiply(new THREE.Quaternion().setFromEuler(_e.set(this.pitch, this.yaw, 0, 'YXZ')));
    }
    const night = this.view.osm.U.uNight.value;
    shellMat.emissiveIntensity = 0.18 + 0.22 * night + (R.T.tunnel ? 0.15 : 0);
    steelMat.emissiveIntensity = 0.08 + 0.12 * night;
    const total = Math.max(1, R.dwellT || 1);
    this.info = {
      line: this.lineName(), colour: R.info?.colour || null, speed: R.v, doors: open > 0.6, seated: !!this.seat, outside: this.outside,
      at: R.atStop && R.dwell > 0 ? this.nameOf(st) : null, next: this.nameOf(next) || null, togo: Number.isFinite(togo) ? togo : null,
      dwell: R.atStop && R.dwell > 0 ? Math.max(0, R.dwell) / total : 0, sub: !!R.T.tunnel,
    };
  }

  // a station ahead of the train (within a narrow cone of the way it's heading, below ground or not as it is)
  ahead(R) {
    const L = R.legs[R.legs.length - 1], H = this.trains.at(L.t, L.T, R.s, new THREE.Vector3()), hx = H.dx * L.dir, hz = H.dz * L.dir;
    const P = new THREE.Vector3(), last = R.lastStop?.st;
    let best = null;
    for (const t of this.view.osm.tiles.values()) {
      if (!t.mesh || !t.rail) continue;
      for (const st of t.rail.stations) {
        if (st.underground !== !!L.T.tunnel || st === last || (last && st.name && st.name === last.name)) continue;
        this.trains.toScene(t, st.x, st.z, P);
        const dx = P.x - H.x, dz = P.z - H.z, d = Math.hypot(dx, dz);
        if (d < 60 || d > 4000 || (dx * hx + dz * hz) / d < 0.82) continue;
        // (a station of this line first: another line's just as far ahead is not where it stops)
        const own = !R.info || !st.info ? 0.5 : st.info.name === R.info.name ? 0 : 1, score = d * (1 + own * 3);
        if (!best || score < best.score) best = { st, d, score };
      }
    }
    return best;
  }

  // off at a station: onto the platform outside the nearest door
  alightAt() {
    const R = this.R, m = this.m, In = this.I;
    if (!R || !(R.doors > 0.6)) return null;
    const zD = In.doors.reduce((b, z) => (Math.abs(z - this.z) < Math.abs(b - this.z) ? z : b), In.doors[0] ?? 0);
    m.updateWorldMatrix(true, false);
    const P = new THREE.Vector3(R.side * (R.look.w / 2 + 1.4), FLOOR, zD).applyMatrix4(m.matrixWorld);
    const y = this.view.osm.rail.floorAt(P.x, P.z, m.position.y + 1.1);
    P.y = (y ?? m.position.y + 1.1) + 0.05;
    const ry = m.rotation.y, wx = R.side * Math.cos(ry), wz = -R.side * Math.sin(ry);
    return { pos: P, yaw: Math.PI / 2 - Math.atan2(wx, -wz) }; // (looking along the platform: facing away from the train, the camera behind you was inside it)
  }
  stop() {
    const m = this.m;
    if (m) { m.material = this.saved || m.material; if (m.userData.lit) m.userData.lit.visible = true; if (this.inside) m.remove(this.inside); }
    if (this.R) this.R.hideCar = null;
    for (const s of this.I?.seats || []) s.taken = null;
    this.trains.rider = null; this.trains.onLost = null;
    this.active = false; this.R = null; this.m = null; this.people = []; this.info = null;
    audio.train.set(0, 0);
  }
  // the train went (its track unloaded under it): out where it was
  lost() {
    const at = this.eye.clone(); at.y -= EYE_STAND;
    this.stop();
    this.view.walk.start(at, 0);
  }
}
