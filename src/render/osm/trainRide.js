import * as THREE from 'three';
import { isTouch } from '../../ui/tutorial.js';

const _cam = new THREE.Vector3(), _aim = new THREE.Vector3(), _q2 = new THREE.Vector3(), _dir = new THREE.Vector3();
import { cabin, cabinGroup, lightCabin, FLOOR } from './trainCabin.js';
import { inJapan } from '../../data/fleets.js';
import { randomLook } from './streetPeople.js';
import { audio } from '../../audio/audio.js';
import { emit } from '../../sim/state.js';

// RIDING A TRAIN, in real time. Stand on a platform beside a train with its doors open and press E: you step into
// the car beside you, and the train goes on its way with you aboard, running its own timetable (trains.js): line
// speed between stations, braking to the mark, the doors, the dwell. Inside it is a car of its own, after
// the trains of the place (trainCabin.js), with the screens over each door; the city or the tunnel going by the windows. The other passengers
// sit, stand on their phones and hang on to the straps; at each station some get off and others get on, more of
// them at the rush hours. The chimes, the rumble and the motors' whine are synthesised (audio.js).
//
//   WASD walks up and down the car, the mouse looks round, Space sits down (on a free seat near you) or stands up,
//   the wheel goes outside to watch the train run (and back in), E gets off when the doors are open.

const EYE_STAND = 1.58, EYE_SIT = 1.16;
const HIDE = new THREE.MeshBasicMaterial({ visible: false });
// the screens' words where the train is: [next, now at, the end of the line's words for a line with no name]
const WORDS = [[[42.3, -5, 51.1, 8.2], 'PROCHAINE', 'STATION'], [[46.3, 5.9, 55.1, 17.2], 'NÄCHSTER HALT', 'HALT'], [[36, -9.6, 43.9, 3.4], 'PRÓXIMA', 'ESTACIÓN'], [[36.5, 6.5, 47.1, 18.6], 'PROSSIMA', 'FERMATA'], [[14, -118, 32, -86], 'PRÓXIMA', 'ESTACIÓN'], [[34, 126, 38.7, 129.7], '다음 역', '이번 역'], [[18, 97, 54, 126], '下一站', '到达']];

// the pair of screens over a door: on one the line and the next station; on the other the way on: the stations passed and
// to come on the line's colour, or how fast it goes and how far the next one is
class Lcd {
  constructor() {
    this.c = document.createElement('canvas'); this.c.width = 1024; this.c.height = 288;
    this.tex = new THREE.CanvasTexture(this.c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4;
    this.mat = new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false });
    this.key = '';
  }
  // d: { line, colour, head, name, sub, at (stopped there), from (the station before), speed, side }
  draw(d) {
    const key = JSON.stringify(d); if (key === this.key) return; this.key = key;
    const g = this.c.getContext('2d'), F = 'system-ui, "Noto Sans JP", sans-serif', col = d.colour || '#2f7fc0', fit = (t, w, s, min, k = 800) => { let f = s; while (f > min && (g.font = `${k} ${f}px ${F}`, g.measureText(t).width > w)) f -= 3; g.font = `${k} ${f}px ${F}`; };
    g.textBaseline = 'alphabetic';
    g.fillStyle = '#f7f8fa'; g.fillRect(0, 0, 1024, 288);
    // left: the station
    g.fillStyle = '#14181f'; g.fillRect(0, 0, 512, 84); g.fillStyle = col; g.fillRect(0, 84, 512, 10);
    g.fillStyle = col; g.beginPath(); g.roundRect(20, 20, 46, 46, 12); g.fill(); g.fillStyle = '#fff'; fit(d.line || '', 410, 34, 18, 600); g.fillText(d.line || '', 84, 55);
    g.fillStyle = '#5a6472'; g.font = `700 32px ${F}`; g.fillText(d.head, 26, 138);
    g.fillStyle = '#10141a'; fit(d.name, 460, 88, 30); g.fillText(d.name, 26, 222);
    g.fillStyle = '#5a6472'; g.font = `600 28px ${F}`; g.fillText(d.sub || '', 26, 268);
    // right: the way there
    g.save(); g.translate(512, 0); g.fillStyle = '#e9ecf0'; g.fillRect(0, 0, 512, 288); g.fillStyle = '#14181f'; g.fillRect(0, 0, 512, 60);
    g.fillStyle = '#ffd34d'; g.font = `700 30px ${F}`; g.fillText(d.speed, 24, 41); if (d.side) { g.fillStyle = '#8fe0a4'; g.textAlign = 'right'; g.fillText(d.side, 490, 41); g.textAlign = 'left'; }
    g.fillStyle = '#b9c0ca'; g.fillRect(60, 150, 392, 16); g.fillStyle = col; g.fillRect(60 + 392 * d.way, 150, 392 * (1 - d.way), 16);
    for (const [x, on] of [[60, false], [452, true]]) { g.fillStyle = on ? col : '#b9c0ca'; g.beginPath(); g.arc(x, 158, 21, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, 158, 11, 0, 7); g.fill(); }
    const x = 60 + 392 * d.way; g.fillStyle = '#e23b2e'; g.beginPath(); g.moveTo(x - 20, 104); g.lineTo(x + 20, 104); g.lineTo(x, 138); g.fill();
    g.fillStyle = '#39424e'; fit(d.from || '', 210, 28, 15, 700); g.fillText(d.from || '', 24, 226); g.fillStyle = '#10141a'; fit(d.name, 240, 28, 15, 700); g.textAlign = 'right'; g.fillText(d.name, 490, 226); g.textAlign = 'left';
    g.restore();
    this.tex.needsUpdate = true;
  }
}

const _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ');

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
    const I = this.I = cabin(R.look, m.userData.cab);
    // the car's outside goes (you're in it); its inside comes. The cars before and behind it too, seen through the ends
    this.saved = m.material; m.material = HIDE;
    m.userData.lit.visible = false;
    R.hideCar = m;
    const g = this.inside = cabinGroup(I); this.leaves = g.leaves;
    const cars = R.g.children, n = cars.indexOf(m); this.beside = [cars[n - 1], cars[n + 1]].filter(Boolean).map((c) => { const q = cabinGroup(cabin(R.look, c.userData.cab)); c.add(q); return [c, q, c.material]; });
    for (const o of [g, ...this.beside.map((q) => q[1])]) this.addScreens(o, o === g ? I : cabin(R.look, this.beside.find((q) => q[1] === o)[0].userData.cab));
    this.showInside(true);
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

  // (the two halves of the picture on the two screens over each door)
  addScreens(g, I) {
    if (!I.screenGeo) {
      const P = []; const U = [], N = [];
      for (const [x, y, z, nx, half, nz] of I.screens) { const w = 0.29, h = 0.082, tx = nz ? nz : 0, tz = nz ? 0 : -nx; const q = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]; for (const [a, b] of q) { P.push(x + tx * a * w, y + b * h, z + tz * a * w); U.push((half + (a + 1) / 2) / 2, (b + 1) / 2); N.push(nx, 0, nz || 0); } }
      const o = I.screenGeo = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); o.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    }
    g.add(new THREE.Mesh(I.screenGeo, this.lcd.mat));
  }
  // in the car, or outside watching it: which of its two sides is drawn
  showInside(on) {
    const m = this.m, R = this.R; m.material = on ? HIDE : this.saved; m.userData.lit.visible = !on; R.hideCar = on ? m : null; this.inside.visible = on;
    for (const [c, q, mat] of this.beside || []) { c.material = on ? HIDE : mat; c.userData.lit.visible = !on; q.visible = on; }
  }
  lineName() { const i = this.R.info; return i ? i.en || i.name : this.R.look.kind === 'shinkansen' ? 'Shinkansen' : this.R.look.kind === 'tram' ? 'Tram' : this.R.T.tunnel ? 'Subway' : 'Local train'; }
  nameOf(st) { return st ? st.en || st.name || '' : ''; }

  // who's aboard: more at the rush hours, few late at night
  populate() {
    const h = this.view.localHour ?? 12, I = this.I;
    const rush = (h > 7 && h < 9.5) || (h > 17 && h < 19.5), late = h > 23 || h < 5.5;
    const fill = rush ? 0.95 : late ? 0.25 : 0.6;
    this.people = [];
    for (const s of I.seats) if (Math.random() < fill) this.people.push(this.person({ seat: s }));
    const standing = this.rows() ? 0 : Math.round(rush ? 16 : late ? 0 : 3 + Math.random() * 4);
    for (let i = 0; i < standing; i++) this.people.push(this.person({ ...this.stand() }));
  }
  person({ seat = null, x = 0, z = 0 }) {
    const p = { look: randomLook(), scale: 0.94 + Math.random() * 0.12, phase: Math.random() * 10, gait: 0, seat, x: seat ? seat.x : x, z: seat ? seat.z : z, ax: 0, az: 1, path: null, s: { pos: new THREE.Vector3(), yaw: 0, scale: 1, gait: 0, phase: 0, sit: 0 } };
    p.look2 = 0.35; p.phone = Math.random() < (seat ? 0.55 : 0.4); p.strap = !seat && !p.phone ? true : Math.random() < 0.5;
    p.sleepy = seat && !p.phone && Math.random() < 0.35; // (dozing, head down)
    if (seat) { p.ax = seat.fx; p.az = seat.fz; seat.taken = p; }
    else { p.ax = x > 0 ? 1 : -1; p.az = 0; } // standing at the seats, facing the window
    return p;
  }
  // seats in rows across the car, an aisle between them: nobody stands among them, and all walk by the aisle
  rows() { return !!this.I.rows; }
  stand() { const I = this.I; return { x: (Math.random() < 0.5 ? -1 : 1) * (I.hw - 0.62 - Math.random() * 0.2), z: I.end0 + 1 + Math.random() * (I.end1 - I.end0 - 2) }; }
  aisle() { const I = this.I; if (I.aisle == null) { let a = -9, b = 9; for (const s of I.seats) if (s.x < 0) a = Math.max(a, s.x); else b = Math.min(b, s.x); I.aisle = a > -9 && b < 9 ? (a + b) / 2 : 0; } return I.aisle; }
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
      const zD = nearDoor(p.z), z0 = p.z;
      if (p.seat) { p.seat.taken = null; p.seat = null; }
      p.path = [[side * (I.hw - 0.9), zD + (Math.random() - 0.5) * 0.5], [side * (I.hw + 0.2), zD], [side * (I.hw + 1.9), zD + (Math.random() - 0.5) * 1.2]];
      if (this.rows()) p.path.unshift([this.aisle(), z0], [this.aisle(), zD]);
      p.leave = true; p.wait = Math.random() * 3;
    }
    const h = this.view.localHour ?? 12, rush = (h > 7 && h < 9.5) || (h > 17 && h < 19.5);
    const n = Math.round((rush ? 8 : 3) * (0.5 + Math.random()));
    for (let i = 0; i < n; i++) {
      const zD = doors[(Math.random() * doors.length) | 0];
      const rows = this.rows(), s = this.freeSeat(side * (I.hw - 0.3), zD, rows ? 14 : 6); if (rows && !s) continue;
      const p = this.person({ x: side * (I.hw + 1.9), z: zD + (Math.random() - 0.5) * 1.4 });
      const to = s ? [s.x, s.z] : [-side * (I.hw - 0.62), zD + (Math.random() - 0.5) * 2.5];
      p.path = [[side * (I.hw + 0.2), zD], [side * (I.hw - 0.9), zD], to];
      if (rows) p.path.splice(2, 0, [this.aisle(), zD], [this.aisle(), s.z]);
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
      S.yaw = Math.atan2(wx, -wz); S.look = p.look; S.scale = p.scale; S.gait = p.gait; S.phase = p.phase; S.pace = p.gait ? 1.15 : 0;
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
    for (const s of [-1, 1]) for (const h of ['a', 'b']) { const o = this.leaves[`${s}${h}`]; if (o) o.position.z = s === R.side ? (h === 'a' ? -1 : 1) * open * (In.rows ? 0.84 : 0.64) : 0; }
    // ---- the timetable as you hear it: chimes and announcements
    // the next station: the timetable's (on this piece of track), else the next one along the track it will call at
    if ((this.guessT = (this.guessT || 0) - dt) <= 0) { this.guessT = 1.5; this.guess = R.next ? null : this.trains.nextCall(R); }
    const st = R.atStop?.st, next = R.next?.st || this.guess?.st;
    if (open > 0.05 && this.doorsWas <= 0.05) {
      audio.chime('door');
      const left = (R.side > 0) !== !!R.rev;
      emit('toast', { text: `🚉 ${this.nameOf(st) || 'Station'} · the doors on the ${left ? 'left' : 'right'} are open${isTouch() ? ' · GET OFF below' : ' · E to get off'}` });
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
    const [la, lo] = this.view.info?.lat != null ? [this.view.info.lat, this.view.info.lon] : [35.7, 139.7], home = inJapan(la, lo), W = home ? null : WORDS.find(([q]) => la > q[0] && lo > q[1] && la < q[2] && lo < q[3]);
    const own = Math.floor(this.tick / 4) % 2 === 0, stopped = R.atStop && R.dwell > 0, S2 = stopped ? st : next;
    const nm = S2 ? (own ? S2.name || S2.en : S2.en || S2.name) : '', far = togo < 9000 ? (togo > 950 ? (togo / 1000).toFixed(1) + ' km' : Math.round(togo / 50) * 50 + ' m') : '';
    if (stopped) { this.from = st; this.gap = 0; } else if (Number.isFinite(togo)) this.gap = Math.max(this.gap || 0, togo);
    this.lcd.draw({ line: this.lineName(), colour: R.info?.colour, head: stopped ? (own && home ? 'ただいま' : own && W ? W[2] : 'NOW AT') : own && home ? 'つぎは' : own && W ? W[1] : 'NEXT', name: nm || '—', sub: stopped ? '' : far, from: this.from ? (own ? this.from.name || this.from.en : this.from.en || this.from.name) : '', way: stopped ? 1 : this.gap ? Math.round((1 - Math.min(1, togo / this.gap)) * 40) / 40 || 0 : 0, speed: `${Math.round((R.v * 3.6) / 5) * 5} km/h`, side: open > 0.05 ? 'OPEN' : '' });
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
      if (this.inside.visible) this.showInside(false);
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
      if (!this.inside.visible) this.showInside(true);
      camera.position.copy(this.eye);
      m.getWorldQuaternion(_q);
      camera.quaternion.copy(_q).multiply(new THREE.Quaternion().setFromEuler(_e.set(this.pitch, this.yaw, 0, 'YXZ')));
    }
    const night = this.view.osm.U.uNight.value;
    lightCabin(0.2 + 0.2 * night + (R.T.tunnel ? 0.14 : 0));
    const total = Math.max(1, R.dwellT || 1);
    this.info = {
      line: this.lineName(), colour: R.info?.colour || null, speed: R.v, doors: open > 0.6, seated: !!this.seat, outside: this.outside,
      at: R.atStop && R.dwell > 0 ? this.nameOf(st) : null, next: this.nameOf(next) || null, togo: Number.isFinite(togo) ? togo : null,
      dwell: R.atStop && R.dwell > 0 ? Math.max(0, R.dwell) / total : 0, sub: !!R.T.tunnel,
    };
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
    if (m) { if (this.inside && this.R) this.showInside(false); if (this.inside) m.remove(this.inside); for (const [c, q] of this.beside || []) c.remove(q); this.beside = null; }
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
