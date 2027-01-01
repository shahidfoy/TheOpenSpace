import { busy } from '../ui/busy.js';
import * as THREE from 'three';
import { setPose } from './chars/poses.js';
import { bodyLine, Tap } from './chars/bodyNet.js';
import { Aboard, SLOW, pillion, shows } from './drive/aboard.js';
import { Sitter } from './eden/seats.js';
import { dropLoader } from '../ui/dropLoader.js';
import { esc } from '../ui/mission/parts.js';
import { freeSeat } from '../sim/seats.js';
import { LATE_S, SEND_S, Track, placeOf } from '../sim/together.js';

// EXPLORING TOGETHER: app.together. The crew that goes on missions (render/mission/missions.js, net/session.js) stays one between
// them: whoever is in it is seen by the others aboard Eden, in the training sim and in the streets of Earth, on foot and at the
// wheel, with their name over them. Each still has their own ship, story and money: friends are guests in your world.
//
//   open(join)            the friends' screen (ui/friends.js); join: from a link
//   goTo(id) · call()     to where a friend is; ask them all to come to you
//   where(id)             { k, n, … } the last they said of it, or null
//   rideNear() · rideWith()   a friend's vehicle beside you with a seat free; into it (drive/aboard.js)
const ROUND = new THREE.Quaternion(0, 1, 0, 0); // (half a turn: a character faces +z, a bike -z)
const r2 = (v) => Math.round(v * 100) / 100, AT = new THREE.Vector3(), GO_MS = 90000, ACT_S = 0.05; // (told twice as often while you fight)
const spoken = (s) => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (c) => c.toUpperCase()) : s); // (the HUD writes its places in capitals)

export class Together {
  constructor(app) { this.app = app; this.T = new Map(); this.t = 0; this.sendT = 0; this.show = null; this.cars = new Map(); this.tags = new Map(); this.dest = null;
    this.acts = []; this.tapT = 0; this.tap = new Tap(() => (this.crew?.roster.length > 1 ? { shots: !app.missions.active } : null)); } // (a mission tells of shots and arts itself)
  get crew() { const c = this.app.missions.crew; return c?.role && c.me ? c : null; }
  name(id) { return this.crew?.roster.find((r) => r.id === id)?.name || 'A friend'; }
  where(id) { return this.T.get(id)?.last || null; }
  async open(join = null) { if (this.app.missions.active) return; const { Friends } = await busy.during(import('../ui/friends.js'), 'Friends'); (this.ui ||= new Friends(this.app)).open(join); }

  // ---------------- from the others
  hear(id, w) { let q = this.T.get(id); if (!q) this.T.set(id, (q = new Track())); const was = q.last; q.push(w, this.t); if (was?.n !== w.n || was?.k !== w.k) this.ui?.dirty(); }
  // what a friend's weapon did: shown as late as they themselves are, so that it falls in with the blow
  acted(id, L) { if (this.app.missions.active) this.app.missions.run?.mates.acted(id, L); else if (this.show && this.acts.length < 40) this.acts.push({ t: this.t + LATE_S, id, L }); }
  joined(id) { if (!this.app.missions.active) this.app.hud.toast(`${this.name(id)} is with you`, 'good'); this.ui?.dirty(); }
  left(id) { const q = this.T.get(id); this.T.delete(id); if (q && !this.app.missions.active) this.app.hud.toast('A friend has left', ''); if (this.dest?.id === id) this.dest = null; this.ui?.dirty(); }
  called(id) { if (this.app.missions.active || !this.crew) return; this.ask(id); }
  ask(id) {
    this.asked?.remove(); const w = this.where(id), el = (this.asked = document.createElement('div')); el.className = 'tg-ask'; el.setAttribute('role', 'status');
    el.innerHTML = `<p><b>${esc(this.name(id))}</b> calls you${w ? ` to ${esc(w.n)}` : ''}</p><button data-go>Go there</button><button data-no>Not now</button>`;
    el.onclick = (e) => { if (e.target.closest('button')) { e.stopPropagation(); el.remove(); if (e.target.closest('[data-go]')) this.goTo(id); } }; document.body.append(el); setTimeout(() => el.remove(), 20000);
  }
  call() { this.crew?.call(); }

  // ---------------- where you are, for the others
  mine() {
    const app = this.app, S = app.shipView, E = app.earthView, mode = app.mode === 'map' ? app.flight : app.mode;
    if (app.missions.active) { this.dest = null; return { k: 'off', n: 'On a mission' }; }
    const body = (P, c, sword) => ({ y: r2(P.pos.y), yaw: r2(P.yaw), g: !!P.grounded, a: bodyLine(P, c, sword) });
    const resting = (o) => (o.sat && !o.sat.up ? { sit: r2(o.sat.seat.h), yaw: r2(o.sat.place.ry), ...(o.sat.seat.soft && { lap: 1 }) } : o.doll ? { down: 1 } : null); // (on a bench; knocked down)
    if (mode === 'ship') {
      const k = S.area === S.deck ? 'deck' : S.area === S.sim ? 'sim' : null, P = S.ctrl, n = k === 'deck' ? `Eden, ${(S.deck.zoneTitle?.(P?.pos || AT) || 'aboard').toLowerCase()}` : k === 'sim' ? 'The training sim' : 'The simulator';
      if (!k || !P || S.mechActive || S.onTrack) return { k: 'off', n };
      return { k, n, x: r2(P.pos.x), z: r2(P.pos.z), ...body(P, S.char, k === 'sim' ? S.sword : null), ...resting(S) };
    }
    if (mode === 'earth') {
      const at = app.hud.placeNow?.name || app.hud.cityOf(E.info)?.name, n = at ? spoken(at) : 'Somewhere on Earth', W = E.walk, C = E.drive, ll = (p) => { const g = E.toGlobe(p.x, p.z); return { la: +g.lat.toFixed(7), lo: +g.lon.toFixed(7) }; };
      const up = (p) => { const g = E.groundAtXZ(p.x, p.z); return Number.isFinite(g) ? { u: r2(p.y - g) } : null; }; // (over the ground: see sim/together.js)
      if (E.arcade?.active) { // (in its room, which is the same on every machine; its door, for whoever comes after you)
        const R = E.arcade, P = R.ctrl, d = R.door_(); if (!P || !R.ch || !d) return { k: 'off', n: R.A.name }; const q = R.sat && !R.sat.up ? R.sat.place : P.pos;
        return { k: 'arcade', n: R.A.name, room: R.A.id, ...ll(d), x: r2(q.x), z: r2(q.z), ...body(P, R.ch, E.walk.sword), ...resting(R) };
      }
      if (C.active && C.car) return { k: 'street', n, ...ll(C.car.pos), y: r2(C.car.pos.y), ...up(C.car.pos), yaw: r2(C.car.yaw), g: !C.car.air && !C.car.grind, a: ['idle', 0, 1, 0], car: C.car.type, m: C.car.model || undefined, paint: C.car.custom?.paint ?? C.car.paint ?? (C.car.rig?.paintBase || C.car.rig?.paint?.color)?.getHex?.() ?? null, p: r2(C.car.pitch), r: r2(C.car.roll) };
      if (W.active && W.ctrl) return { k: 'street', n, ...ll(W.ctrl.pos), ...body(W.ctrl, W.ch, W.sword), ...up(W.ctrl.pos), ...(W.aboard ? { on: W.aboard.id, seat: W.aboard.seat, a: ['idle', 0, 1, 0] } : resting(W)) };
      return { k: 'off', n: E.ride?.active ? `${n}, on a train` : at ? `Flying over ${n}` : 'Flying over the Earth' };
    }
    return { k: 'off', n: mode === 'surface' ? 'On another world' : app.state.aboard ? 'With the fleet' : 'Piloting a ship' };
  }

  // ---------------- each frame
  frame(dt) {
    this.t += dt; const C = this.crew, E = this.app.earthView, S = this.app.shipView;
    if (!C) { if (this.T.size || this.show) { this.T.clear(); this.clear(); this.asked?.remove(); this.dest = null; } return; }
    if (this.app.mode === 'earth') this.tap.attach(E.walk.sword, E.walk.ctrl); else if (this.app.mode === 'ship' && S.area === S.sim) this.tap.attach(S.sword, S.ctrl);
    if ((this.tapT -= dt) <= 0) { this.tapT = ACT_S; const L = this.tap.take(); if (L.length) C.act(L); }
    const me = this.mine(); this.at = me;
    if ((this.sendT -= dt) <= 0) { this.sendT = me.a && (me.a[2] === 0 || me.a[6] != null) ? ACT_S : SEND_S; const s = JSON.stringify(me); if (s !== this.told || this.t - (this.toldT || 0) > 1) { this.told = s; this.toldT = this.t; C.where(me); } }
    const kind = this.app.mode === 'map' ? null : me.k !== 'off' ? placeOf(me) : null;
    if ((this.show?.kind || null) !== kind) { this.clear(); if (kind && this.t > (this.holdT || 0)) this.stage(kind); }
    if (this.show) this.draw(dt, C);
    if (this.dest) this.onTheWay(me);
  }
  // the scene they are drawn in
  async stage(kind) {
    const app = this.app, street = kind === 'street', inside = kind.startsWith('arcade') && app.earthView.arcade.room, V = street || inside ? app.earthView : app.shipView, S = (this.show = { kind, V, players: new Map(), mates: null }), got = await import('./mission/mates.js').catch(() => null); if (this.show !== S) return;
    if (!got) { this.show = null; this.holdT = this.t + 3; return; } const { Mates } = got; // (the line dropped for a moment: once more, or they would never be seen here)
    const scene = inside ? inside.scene : street ? V.scene : kind === 'sim' ? V.sim.scene : V.deck.scene;
    S.scene = scene; S.mates = new Mates({ app, S: { players: S.players }, me: this.crew?.me, scene, off: { x: 0, z: 0 }, floor: () => 0, world: true, view: street ? V : { app, scene, get camera() { return V.camera; }, walk: { fx: inside ? null : V.simFx, air: null } } });
  }
  // where a friend in the street stands on your own ground
  spot(w) {
    const E = this.app.earthView, q = E.toScene(w.la, w.lo), g = w.u == null ? NaN : E.groundAtXZ(q.x, q.z); let y = Number.isFinite(g) ? g + w.u : w.y;
    if (w.g) { const f = E.standAtXZ(q.x, q.z, y); if (Number.isFinite(f) && Math.abs(f - y) < 3) y = f; } return { x: q.x, y, z: q.z };
  }
  draw(dt, C) {
    const S = this.show, street = S.kind === 'street', E = this.app.earthView, seen = new Set(), mine = E.walk.aboard;
    for (const r of C.roster) {
      if (r.id === C.me) continue; const w = this.T.get(r.id)?.at(this.t); if (!w || placeOf(w) !== S.kind) continue;
      const { x, y, z } = street ? this.spot(w) : w; if (street && mine?.id !== r.id && Math.hypot(x - S.V.camera.position.x, z - S.V.camera.position.z) > 900) continue;
      seen.add(r.id); const p = S.players.get(r.id) || {}; Object.assign(p, { id: r.id, char: r.char, cls: r.cls, x, y, z, yaw: w.yaw, anim: w.a, held: w.a[3], hid: !!w.car, seat: null, on: null, up: 0, down: !!w.down }); S.players.set(r.id, p); if (w.car) this.drive(p, w, dt); else this.park(r.id); if (w.sit) { p.on = 'bench'; p.seat = (ch, first) => this.bench(p, w, ch, first, dt); } else if (w.on) this.along(p, w, C);
      if (mine?.id === r.id) { const c = this.cars.get(r.id)?.car; if (!w.car || (c && c !== mine.car)) mine.out(); else if (c) mine.settle(S.V.camera); }
    }
    if (mine && !seen.has(mine.id)) mine.out(); if (E.walk.aboard) this.onlySeat(E.walk.aboard, C);
    while (this.acts.length && this.acts[0].t <= this.t) { const a = this.acts.shift(); S.mates?.acted(a.id, a.L); }
    for (const id of S.players.keys()) if (!seen.has(id)) { S.players.delete(id); this.park(id); }
    S.mates?.update(dt); this.label(C, S);
  }
  // where friends sit in the room you are in, so that you do not sit down in them
  sitting() { return this.show ? [...this.T.values()].map((T) => T.last).filter((w) => w?.sit && placeOf(w) === this.show.kind) : []; }
  // a friend on a bench
  bench(p, w, ch, first, dt) {
    const at = AT.set(p.x, p.y, p.z); if (first) p.sits = new Sitter(ch, { y: p.y, h: w.sit }, { x: p.x, z: p.z, ry: w.yaw }, at, w.yaw);
    const s = p.sits; s.t += dt; s.k = Math.min(1, s.k + dt / 0.55); s.from.copy(at); s.seat.y = p.y; s.place.x = p.x; s.place.z = p.z; s.place.ry = w.yaw; s.put();
  }
  // a friend riding along with somebody: with you, or with another
  along(p, w, C) {
    const D = this.app.earthView.drive, c = w.on === C.me ? (D.active ? D.car : null) : this.cars.get(w.on)?.car; p.up = 0.3 * w.seat; if (!c) return;
    p.x = c.pos.x; p.y = c.pos.y; p.z = c.pos.z; if (!shows(c.type)) { p.hid = true; return; } p.on = c; p.seat = (ch, first) => { if (first) pillion(c, ch, w.seat); };
  }
  taken(id, but = null) { const L = []; for (const [q, T] of this.T) if (q !== but && T.last?.on === id) L.push(T.last.seat); return L; }
  // two of you into the same seat at once: the one who was longer in the crew keeps it
  onlySeat(A, C) {
    const n = (id) => +id.slice(1); for (const [q, T] of this.T) if (T.last?.on === A.id && T.last.seat === A.seat && n(q) < n(C.me)) { const s = freeSeat(A.car.type, this.taken(A.id)); if (!s) { A.out(); this.app.hud.toast('No seat left', 'bad'); } else { A.seat = s; if (A.shown) pillion(A.car, A.walk.ch, s); } return; }
  }
  // a friend's vehicle beside you, slow enough and with a seat free: { id, name, car, seat }
  rideNear() {
    const W = this.app.earthView.walk, P = W.ctrl; if (this.show?.kind !== 'street' || !this.cars.size || !W.active || W.loading || W.held || !W.ch || !P || P.state === 'wallrun') return null; let best = null, bd = 1e9;
    for (const [id, { car }] of this.cars) {
      if (!car?.loaded || Math.abs(car.speed) > SLOW || Math.abs(car.pos.y - P.pos.y) > 2.5) continue; const d = Math.hypot(car.pos.x - P.pos.x, car.pos.z - P.pos.z) - (car.len || 4) * 0.4; if (d > 2.6 || d >= bd) continue;
      const seat = freeSeat(car.type, this.taken(id)); if (seat) { bd = d; best = { id, name: this.name(id), car, seat }; }
    }
    return best;
  }
  rideWith() { const r = this.rideNear(); if (!r) return false; this.app.earthView.walk.climbIn(new Aboard(this.app.earthView.walk, r)); return true; }
  // a friend at the wheel
  drive(p, w, dt) {
    let c = this.cars.get(p.id); if (c && (c.type !== w.car || (c.m && w.m && c.m !== w.m))) { this.park(p.id); c = null; }
    if (!c) { p.wheelT = (p.wheelT || 0) + dt; if (!w.m && p.wheelT < 2) { p.hid = true; return; } p.wheelT = 0; // (which model it is comes once theirs has loaded: the very one they drive, and not any saloon)
      c = { type: w.car, m: w.m, car: null }; this.cars.set(p.id, c); Promise.all([import('./drive/earthDrive.js'), import('./drive/ride.js')]).then(([{ Car, CARS }, R]) => { if (this.cars.get(p.id) !== c || !this.show) return; c.car = new Car(Object.hasOwn(CARS, w.car) ? w.car : 'sedan', w.m || null); c.R = R; if (w.paint != null) c.car.applyCustom({ paint: w.paint }); c.car.setDriver(p.char); this.show.scene.add(c.car.group); }).catch(() => { if (this.cars.get(p.id) === c) this.cars.delete(p.id); }); }
    if (!c.car) return; const q = c.car, was = AT.copy(q.pos), yaw = q.yaw, v = q.speed; q.pos.set(p.x, p.y, p.z); q.yaw = w.yaw; q.pitch = w.p || 0; q.roll = w.r || 0; if (dt > 0) q.vel.copy(q.pos).sub(was).divideScalar(dt); if (q.vel.length() > 120) q.vel.set(0, 0, 0);
    // (what their bars, pedals and feet go by, told from how they move)
    if (dt > 0 && q.spec.wheelbase) { const s = q.speed, r = Math.atan2(Math.sin(q.yaw - yaw), Math.cos(q.yaw - yaw)) / dt, to = s > 1 ? THREE.MathUtils.clamp(Math.atan((r * q.spec.wheelbase) / s), -0.6, 0.6) : 0; q.steer += (to - q.steer) * Math.min(1, dt * 8); q.air = !w.g; q.inThrottle = s > 0.5 && s > v - dt * 1.5 ? 1 : 0; }
    q.sync(); q.animate(dt);
    // (in the saddle you see all of them; in a car, whoever sits behind the glass)
    if (q.spec.bike || q.spec.ride) { p.hid = false; p.on = q; p.seat = (ch, first) => { const s = q.spec; if (c.R.rides(q.type)) { if (first) c.R.ride(q, ch); ch.root.position.set(0, 0, 0); ch.root.rotation.set(0, Math.PI, 0); return; } if (first) setPose(ch, s.pose); q.group.updateMatrixWorld(); q.group.localToWorld(ch.root.position.set(0, s.stand ? s.seat : s.seat - ch.height * 0.5, s.riderZ ?? 0.12)); ch.root.quaternion.copy(q.group.quaternion).multiply(ROUND); }; }
  }
  park(id) { const c = this.cars.get(id), A = this.app.earthView.walk.aboard; if (!c) return; if (A && A.car === c.car) A.out(); this.cars.delete(id); c.car?.group.removeFromParent(); }
  // their names over them, and how far when it is
  label(C, S) {
    const cam = S.V.camera, on = !document.body.classList.contains('xm-open') && !document.body.classList.contains('title-on') && !dropLoader.active;
    for (const [id, t] of this.tags) if (!S.players.has(id)) { t.remove(); this.tags.delete(id); }
    for (const r of C.roster) {
      const p = S.players.get(r.id); let t = this.tags.get(r.id); if (!p) continue;
      if (!t) { t = document.createElement('div'); t.className = 'tg-tag'; document.body.append(t); this.tags.set(r.id, t); }
      const d = cam.position.distanceTo(AT.set(p.x, p.y + 2.05 + p.up, p.z)); AT.project(cam); const ok = on && AT.z < 1 && Math.abs(AT.x) < 1.1 && Math.abs(AT.y) < 1.1; t.hidden = !ok; if (!ok) continue;
      const s = `${r.name}${d > 25 ? ` · ${Math.round(d)} m` : ''}`; if (t.textContent !== s) t.textContent = s; t.style.transform = `translate(${((AT.x + 1) / 2 * innerWidth).toFixed(1)}px, ${((1 - AT.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%, -100%)`;
    }
  }
  clear() { this.acts.length = 0; this.show?.mates?.dispose(); this.show = null; for (const id of [...this.cars.keys()]) this.park(id); for (const t of this.tags.values()) t.remove(); this.tags.clear(); }

  // ---------------- to a friend
  goTo(id) {
    const w = this.where(id), app = this.app, no = (t) => { app.hud.toast(t, 'bad'); return false; };
    if (!w || app.missions.active) return no('They cannot be reached just now'); if (w.k === 'off') return no(`${this.name(id)} is where you cannot follow: ${w.n}`);
    const earth = w.k === 'street' || w.k === 'arcade'; if (earth && (app.state.presence !== 'earth' || app.state.aboard)) return no('Your Eden is not over the Earth. Bring it home first'); if (!earth && app.state.aboard) return no('You are travelling with the fleet. Rejoin Eden first');
    this.ui?.close(); this.asked?.remove(); this.dest = { id, k: w.k, at: performance.now(), step: '' }; return true;
  }
  onTheWay(me) {
    const D = this.dest, w = this.where(D.id), app = this.app, S = app.shipView, E = app.earthView; if (!w || w.k === 'off' || performance.now() - D.at > GO_MS) { this.dest = null; return; } if (w.k !== D.k) { D.k = w.k; D.step = ''; }
    const once = (k, f) => { if (D.step !== k) { D.step = k; f(); } };
    if (w.k === 'arcade' && placeOf(me) === placeOf(w)) { this.dest = null; return; }
    if (w.k === 'street' || w.k === 'arcade') { // (to an arcade: as far as its door)
      const near = app.mode === 'earth' && (() => { const q = E.toScene(w.la, w.lo), c = E.camera.position; return Math.hypot(q.x - c.x, q.z - c.z) < 400 && q; })();
      if (near && E.walk.active && E.walk.ctrl && !dropLoader.active) { const off = w.k === 'arcade' ? 0 : 1.6, x = near.x + Math.sin(w.yaw) * off, z = near.z + Math.cos(w.yaw) * off, at = off ? this.spot(w).y : E.groundAtXZ(x, z), y = E.standAtXZ(x, z, at); E.walk.letGo(); E.walk.ctrl.spawn(AT.set(x, Number.isFinite(y) ? y + 0.05 : at, z).clone(), w.yaw + Math.PI); this.dest = null; return; }
      once('drop', () => { const drop = { name: w.n, lat: w.la, lon: w.lo, heading: 0, mode: 'walk' }, off = () => app.setMode('earth', drop); dropLoader.show({ name: w.n, sub: `To ${this.name(D.id)}`, lat: w.la, lon: w.lo }).then(() => (app.mode === 'ship' ? S.fade(off) : off())); });
    } else if (app.mode !== 'ship') once('home', () => { if (app.mode === 'map') app.setMode(app.flight); app.returnToEden(); });
    else if (S.ctrl && me.k === w.k) { S.standUp?.(true); S.ctrl.spawn(AT.set(w.x + Math.sin(w.yaw) * 1.3, w.y + 0.05, w.z + Math.cos(w.yaw) * 1.3).clone(), w.yaw + Math.PI); S.camYaw = w.yaw; S.snapCam = true; this.dest = null; }
    else if (S.ctrl) once(w.k, () => S.fade(() => S.go(w.k === 'sim' ? S.sim : S.deck)));
  }
}
