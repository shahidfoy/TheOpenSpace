// GOING INTO AN ARCADE. At one of the fronts (front.js) press E: the picture goes dark for a moment and you are in its room
// (room.js), a scene of its own that is drawn in place of the city's (main.js draws view.drawn). The city stands still
// meanwhile. Walk up to a cabinet and press E: the camera goes to its screen, and the game itself opens (ui/arcadePlay.js).
//
//   WASD walks (Shift runs), the mouse looks round, the wheel zooms, E plays the cabinet you are at, or leaves at the door.
//   At a crane machine E starts it: WASD moves the claw, E (or Space) lets it down, Q stops. What you win is kept (state.plush).
//   arcade.dark: it is all dark, there is nothing to draw;  arcade.active; .info for the HUD: { name, jp, game, line, cab, door, playing }
import * as THREE from 'three';
import { ROOM, cabinetAt, stand } from '../../data/arcades.js';
import { Parkour } from '../chars/parkour.js';
import { charLight } from '../chars/charLight.js';
import { Room } from './room.js';
import { doorAt, doorstep, doorway, nearestArcade } from './front.js';
import { Outside } from './outside.js';
import { busy } from '../../ui/busy.js';
import { arcadePlay } from '../../ui/arcadePlay.js';
import { machineAt } from '../../data/vending.js';
import { audio } from '../../audio/audio.js';
import { emit } from '../../sim/state.js';
import { PLUSH } from '../../sim/clawGame.js';
import { Sitter, placeOn } from '../eden/seats.js';
import { nearestSeat } from '../osm/streetSeats.js';

const AHEAD = 110, PACE = 0.27, JOG = 0.6; // m from a front: its room is made (its shaders can take ten seconds the first time ever); and how fast you go in there, of a full run: a stroll (1.7 m/s, what the walk is made for: sped up it was a skip), and with Shift a jog
const READY = 30000; // ms, the longest its shaders are waited for
const _pv = new THREE.Vector3(), _want = new THREE.Vector3(), _aim = new THREE.Vector3(), _q = new THREE.Vector3();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export class Arcade {
  constructor(view) {
    this.view = view; this.active = false; this.going = false; this.room = null; this.ctrl = null; this.info = null;
    this.camYaw = 0; this.camPitch = 0.12; this.camDist = 3;
    this.look = { exposure: 1, bloomT: 0.98, bloomS: 0.22, warm: 1, peak: 3, night: 0 };
    // what the light on a character asks of a view (charLight.js)
    this.lit = { walk: { ch: null, ctrl: null, pos: null }, sun: { intensity: 0, color: new THREE.Color(1, 1, 1), position: new THREE.Vector3(0, 1, 0), target: { position: new THREE.Vector3() } }, streetRim: 0, look: this.look, nightLights: { list: [] }, camera: view.camera, pos: new THREE.Vector3() };
  }
  get zone() { return this.view.osm?.plateau?.zones?.find((z) => z.Z.id === 'shibuya' && z.state === 'ready' && z.group?.visible); }

  // the arcade whose door you are at, on foot
  near() {
    const W = this.view.walk, z = this.zone; if (!z || !W.active || W.loading || this.view.mission) return null;
    const g = z.group.position, p = W.pos, A = doorAt(p.x - g.x, p.z - g.z); if (!A) return null;
    const y = this.view.osm.plateau.field(z, p.x - g.x, p.z - g.z); return y != null && Math.abs(p.y - g.y - y) < 2 ? A : null;
  }
  // (now and then, on foot: the room of an arcade you come near is made before you ask for it)
  ahead(dt) {
    if ((this.aheadT = (this.aheadT || 0) - dt) > 0) return; this.aheadT = 1; const z = this.zone; if (!z || this.going || !this.view.walk.active) return;
    const g = z.group.position, p = this.view.walk.pos, n = nearestArcade(p.x - g.x, p.z - g.z); if (n.d < AHEAD) { const R = this.make(n.A); if (R.made) this.dress(R, this.view.walk.ch); } else if (n.d > AHEAD * 4) this.drop();
  }
  make(A) {
    if (this.room?.A === A) return this.room; this.drop(); const app = this.view.app, q = app.quality;
    const R = (this.room = new Room(A, { mirror: q === 'ultra' ? 0.6 : q === 'high' ? 0.5 : 0, slow: q === 'low' || q === 'mobile', renderer: app.renderer })), S = app.shaders;
    const V = this.view, group = V.osm.plateau.zones.find((z) => z.Z.id === 'shibuya' && z.group).group.position; // (what is out there, through the doors)
    R.see(new Outside(V, () => { const [x, z] = doorstep(A); return doorway(A, group, V.groundAtXZ(x + group.x, z + group.z)); }, { ultra: { w: 1600, h: 900 }, high: { w: 1280, h: 720, every: 2 } }[q] || { w: 800, h: 450, every: 3 }));
    S.live.add(R.scene); R.scene.add(S.last()); R.ready = this.finish(R).catch((e) => { console.error('arcade room', e); R.broken = e; }); return R;
  }
  // built a little in each frame, or as fast as it goes once you stand in the dark waiting for it (never so long at a time that the
  // page stands still); then its shaders, each left alone until the graphics chip is really done with it (patient.js)
  async finish(R) {
    while (!R.step(this.going ? 24 : 2)) { if (R.gone) return; await wait(this.going ? 0 : 16); }
    if (R.gone) return; R.cranes.late = (i, toy) => this.won(i, toy); const app = this.view.app;
    R.made = await app.shaders.ready(R.scene, this.view.camera, app.post?.target || null, READY, { scene: R.scene, few: () => (this.going ? 12 : 4), until: () => R.gone, rest: true });
    await this.dress(R, this.view.walk.ch);
  }
  // and you: in its light you are drawn with other shaders than in the street's. Made only once you were inside, they had you
  // turn up four seconds after the lights came on. (Once for each room and whoever you are at the time)
  dress(R, ch) {
    if (!ch || R.gone || R.you?.ch === ch) return R.you?.done; const app = this.view.app, you = (R.you = { ch });
    return (you.done = app.shaders.ready(ch.root, this.view.camera, app.post?.target || null, READY, { scene: R.scene, few: () => (this.going ? 12 : 4), until: () => R.gone || R.you !== you, rest: true, other: true }));
  }
  drop() { if (!this.room || this.active) return; this.view.app.shaders.live.delete(this.room.scene); this.room.dispose(); this.room = null; }

  // its door, out in the street (for friends who come after you: render/together.js)
  door_() { const z = this.view.osm?.plateau?.zones?.find((q) => q.Z.id === 'shibuya' && q.group); if (!z) return null; const [x, zz] = doorstep(this.A), g = z.group.position; return { x: x + g.x, z: zz + g.z }; }
  // in at the door. False: not from here, or not now (and it says why)
  enter() {
    const A = this.near(); if (!A || this.going || this.active) return false; const v = this.view;
    if (v.walk.ctrl && v.fight.engaged(v.walk.pos, 14)) return false;
    if (v.police.info?.stars) { emit('toast', { text: 'Lose the police before you go in', kind: '' }); return true; }
    this.going = true; const free = busy.start(A.name); this.goIn(A).finally(() => { this.dark = false; }).catch((e) => { console.error('arcade', e); if (this.active) this.out(); }).finally(() => { this.going = false; arcadePlay.shade(false); free(); }); return true;
  }
  async goIn(A) {
    const v = this.view, app = v.app, W = v.walk; audio.play('call'); arcadePlay.shade(true); await wait(230); this.dark = true; // (nothing of the city is drawn behind it: main.js)
    const R = this.make(A), ch = W.ch; await R.ready; if (R.broken) { this.drop(); throw R.broken; } await this.dress(R, ch);
    if (!W.active || !this.near()) return; // (something else came of it meanwhile)
    // (its first picture: all of it is sent to the card and drawn at once, not a little in each frame as the city is (uploads.js,
    // patient.js), or machines went on turning up after the lights came on. It is dark: nobody sees it stop for a moment)
    const U = app.sending, S = app.shaders; W.stop(); v.pos.copy(W.pos); try { R.street(); U.on = S.on = false; R.light(app.renderer); } catch (e) { W.start(W.pos.clone(), A.yaw); throw e; } finally { U.on = S.on = true; } // (should it fail, you are still out on the pavement)
    this.dark = false; this.active = true; R.scene.add(ch.root); ch.root.visible = false; // (the city lets go of you, and of the last thing you were asked)
    this.ch = ch; if (ch?.spring) ch.spring.breeze = null; /* (no wind in here; the street gives it back: earthWalk.js) */ this.A = A; this.lit.walk.ch = ch; this.lit.nightLights.list = R.lights;
    const P = (this.ctrl = new Parkour(ch)); P.spawn(_q.set(0, 0.02, -3), Math.PI); this.lit.walk.ctrl = P; this.lit.walk.pos = P.pos;
    this.camYaw = 0; this.camPitch = 0.12; this.camDist = 3; this.snap = true; this.push = 0; this.cab = null; this.state = 'walk'; this.tell();
    ch.root.visible = true; await wait(60);
  }
  // out again, onto the pavement in front
  leave() {
    if (!this.active || this.going) return; this.going = true; audio.play('call'); arcadePlay.shade(true); const free = busy.start('Street');
    wait(230).then(async () => { if (this.active) this.out(); await wait(120); }).finally(() => { this.going = false; arcadePlay.shade(false); free(); });
  }
  out() {
    const v = this.view, z = v.osm?.plateau?.zones?.find((q) => q.Z.id === 'shibuya' && q.group), A = this.A; this.stop(); if (!z) return;
    const g = z.group.position, [dx, dz] = doorstep(A), x = dx + g.x, zz = dz + g.z;
    v.walk.start(new THREE.Vector3(x, v.groundAtXZ(x, zz) + 0.1, zz), A.yaw); v.setFov(55);
  }
  // (and what is left to do when you are taken away from here: to the ship, or a drop somewhere else)
  stop() {
    if (!this.active) return; if (this.sat) this.rise(); this.active = false; this.info = null; arcadePlay.close(); const v = this.view;
    if (this.ch) { this.ch.root.visible = false; v.scene.add(this.ch.root); v.rimCh = null; } this.ctrl = null; this.ch = null; this.lit.walk.ch = null; this.lit.walk.ctrl = null; this.lit.rimCh = undefined;
    Object.assign(v.info, { arcade: null });
  }

  // E, or the button: play the cabinet you are at, or go out at the door
  use() {
    if (!this.active || this.going) return; const c = this.cab;
    if (this.state === 'claw') { const K = this.room.cranes, m = K.machines[c.i]; if (m.drop()) audio.blip(true); else if (K.play(c.i)) { audio.play('perfect'); this.said = null; } return; }
    if (this.state === 'sit') { this.sat.stand(); return; } if (this.state !== 'walk') return;
    if (!c && !this.vend && this.stool) { const P = this.ctrl, s = this.stool; P.vel.set(0, 0, 0); this.sat = new Sitter(this.ch, s, placeOn(s, P.pos), P.pos, P.yaw, this.view.walk.sword); this.state = 'sit'; return; }
    if (!c && this.vend) { this.view.openVend(); return; } if (c) { this.state = 'in'; this.push = 0; if (!c.claw) arcadePlay.whole(); audio.play('perfect'); } else if (this.door) this.leave();
  }
  freeStools(R) { const L = this.view.app.together?.sitting() || []; return L.length ? R.stools.filter((s) => !L.some((w) => Math.hypot(w.x - s.x, w.z - s.z) < 0.3)) : R.stools; }
  // up from the stool
  rise() { const s = this.sat, P = this.ctrl; this.sat = null; this.state = 'walk'; s.sword?.sitWith(0, false); s.ch.onPose = s.was || null; P.spawn(s.from, s.ch.root.rotation.y); P.state = 'ground'; P.grounded = true; P.jumpHeld = true; }
  // away from the crane machine
  quit() { if (this.state !== 'claw') return; this.room.cranes.stop(); this.state = 'back'; audio.blip(false); }
  claw(dt, I) {
    const K = this.room.cranes, go = I.dodge || I.jump || I.mine; if (go && !this.pressed) this.use(); this.pressed = go; if (I.spin) { this.quit(); return; }
    this.peek = THREE.MathUtils.clamp(this.peek - I.lookX * 0.004, -0.6, 0.6); if (this.state !== 'claw' || K.on < 0) return; const m = K.machines[K.on];
    if (m.phase === 'aim' && Math.hypot(I.move.x, I.move.y) > 0.2 && (this.tickT = (this.tickT || 0) - dt) <= 0) { this.tickT = 0.22; audio.clack(0.3); }
    for (const e of K.step(dt, I.move.x, -I.move.y)) { if (e === 'grab') { this.said = 'Got one!'; audio.blip(true); } else if (e === 'miss') { this.said = 'Nothing there. Try again'; audio.blip(false); } else if (e === 'slip') { this.said = 'It slipped! Aim for the middle'; audio.blip(false); } else if (e === 'let') audio.clack(0.6); else if (e === 'win') this.won(K.on, m.won); }
  }
  won(i, toy) {
    const S = this.view.app.state, p = (S.plush ||= {}), T = PLUSH.find((q) => q.id === toy.kind), first = !p[toy.kind]; p[toy.kind] = (p[toy.kind] || 0) + 1; this.said = `You won a ${T.name}!`;
    const n = PLUSH.filter((q) => p[q.id]).length; this.room.cranes.show(i, toy); audio.chime('next'); emit('toast', { text: first ? (n === PLUSH.length ? `${T.name}: that is all ${n} of them!` : `New plushie: ${T.name} (${n} of ${PLUSH.length})`) : `Another ${T.name} (${p[toy.kind]} now)`, kind: 'good' });
  }
  open() {
    const c = this.cab; if (c.claw) { this.state = 'claw'; this.said = null; this.peek = 0; this.pressed = true; this.room.cranes.play(c.i); return; } this.state = 'play';
    arcadePlay.open(c.game, () => { if (!this.active) return; this.state = 'back'; this.view.app.input?.sample(0); }); // (what was pressed meanwhile was not for you)
  }
  clawInfo(c) {
    const K = this.room.cranes, m = K.machines[c.i], p = this.view.app.state.plush || {}, on = this.state === 'claw';
    return { on, phase: on ? m.phase : null, busy: !!K.prize, t: m.phase === 'aim' ? Math.ceil(m.t) : null, said: this.said, found: PLUSH.filter((q) => p[q.id]).length, all: PLUSH.length };
  }
  tell() {
    const c = this.cab, A = this.A; this.info = { name: A.name, jp: A.jp, address: A.address, game: c?.game.name || null, line: c?.game.line || null, main: !!c?.main, door: !!this.door, vend: this.vend?.kind || null, stool: !!this.stool, sat: !!this.sat, moving: this.state !== 'walk', claw: c?.claw ? this.clawInfo(c) : null };
    Object.assign(this.view.info, { arcade: this.info, onFoot: false, driving: false, ride: null, air: null, nearTrain: false, nearLift: false, nearCar: false, nearBoat: false, nearTraffic: false, nearArcade: null, fight: null, race: null, board: null, job: null, canLand: false, speed: 0 });
  }

  update(dt, I) {
    const R = this.room, P = this.ctrl, cam = this.view.camera, walk = this.state === 'walk' && !this.going; if (I.dodge && (walk || this.sat)) this.use(); else if (this.state === 'claw') this.claw(dt, I);
    const still = this.state !== 'walk' || this.going, boost = I.boost ? JOG : PACE, move = still ? { x: 0, y: 0 } : { x: I.move.x * boost, y: I.move.y * boost };
    if (!still) { this.camYaw -= I.lookX * 0.006; this.camPitch = THREE.MathUtils.clamp(this.camPitch + I.lookY * 0.004, -0.35, 0.7); this.camDist = THREE.MathUtils.clamp(this.camDist * (I.zoom || 1), 1.4, 4.5); }
    if (still && this.cab && this.state !== 'walk') { const w = this.cab.yaw + Math.PI, s = stand(this.cab), k = 1 - Math.exp(-dt * 9); P.yaw += Math.atan2(Math.sin(w - P.yaw), Math.cos(w - P.yaw)) * k; P.pos.x += (s.x - P.pos.x) * k; P.pos.z += (s.z - P.pos.z) * k; }
    // (how they stand is laid over the walk, and goes by the street's controller, which stands still while you are in here: told
    // whose legs these are, it lets go as you set off. Without that they slid about in their pose)
    const S = this.view.walk.sword; if (S) { if (S.stance) S.stance.P = P; S.ground = Math.hypot(P.vel.x, P.vel.z) < 0.6 ? 'full' : 'floor'; }
    if (this.sat) { if (Math.hypot(I.move.x, I.move.y) > 0.35 || I.jump) this.sat.stand(); this.camYaw -= I.lookX * 0.006; this.camPitch = THREE.MathUtils.clamp(this.camPitch + I.lookY * 0.004, -0.35, 0.7); if (this.sat.update(Math.min(dt, 0.05))) this.rise(); } else P.update(Math.min(dt, 0.05), { ...I, move, boost: false, jump: false, mine: false }, { boxes: R.boxes, camYaw: this.camYaw, killY: -5, spawn: { pos: _q.set(0, 0.02, -3), yaw: Math.PI }, water: null });
    if (this.state === 'walk') { this.cab = cabinetAt(R.spots, P.pos.x, P.pos.z); this.door = !this.cab && P.pos.z > -1.7 && Math.abs(P.pos.x) < 2.4; this.vend = this.cab || this.door ? null : machineAt(R.vends, P.pos); this.stool = this.cab || this.door ? null : nearestSeat(this.freeStools(R), P.pos); }
    this.camera(dt, cam, P); R.outside.draw(dt, cam); this.tell(); R.tick(dt, P.pos, cam, this.view.app.set?.post ? this.view.app.renderer : null);
    this.lit.pos.copy(P.pos); charLight(this.lit, 1, 0.75);
  }
  // behind you, inside the room and out of the machines; and up to the screen of the one you play
  camera(dt, cam, P) {
    const head = P.H * 0.88, cy = Math.cos(this.camPitch); _pv.set(P.pos.x, P.pos.y + head, P.pos.z); const dx = Math.sin(this.camYaw) * cy, dy = Math.sin(this.camPitch), dz = Math.cos(this.camYaw) * cy, X = ROOM.w / 2 - 0.25;
    const free = (x, y, z) => x > -X && x < X && z < -0.2 && z > -ROOM.d + 0.25 && y > 0.25 && y < ROOM.h - 0.2 && !this.room.things.some((b) => y < b.h + 0.1 && x > b.min.x - 0.15 && x < b.max.x + 0.15 && z > b.min.z - 0.15 && z < b.max.z + 0.15);
    let far = 0.3; for (let s = 0.4; s <= this.camDist + 1e-3; s += 0.1) { if (!free(_pv.x + dx * s, _pv.y + dy * s, _pv.z + dz * s)) break; far = s; }
    this.far = this.snap || far < this.far ? far : this.far + (far - this.far) * (1 - Math.exp(-dt * 4)); _want.set(_pv.x + dx * this.far, _pv.y + dy * this.far, _pv.z + dz * this.far); _aim.set(_pv.x - dx, _pv.y - dy + 0.05, _pv.z - dz);
    this.snap = false;
    if (this.state === 'in') { this.push = Math.min(1, this.push + dt / 0.65); if (this.push >= 1) this.open(); } else if (this.state === 'back') { this.push = Math.max(0, this.push - dt / 0.45); if (!this.push) this.state = 'walk'; }
    const k = this.push ? THREE.MathUtils.smootherstep(this.push, 0, 1) : 0;
    // (as near as its whole screen fits, on a phone held upright too)
    if (k && this.cab?.claw) { const c = this.cab, a = c.yaw + (this.peek || 0), out = Math.max(1.5, 0.35 + 0.7 / (0.65 * cam.aspect)); _want.lerp(_q.set(c.x + Math.sin(a) * out, 1.62, c.z + Math.cos(a) * out), k); _aim.lerp(_q.set(c.x, 1.24, c.z), k); }
    else if (k && this.cab) { const c = this.cab, s = Math.sin(c.yaw), z = Math.cos(c.yaw), S = c.size, [y, f] = c.face || [1.25 * S, 0.04 * S], wide = 0.44 / (0.65 * cam.aspect), out = f + Math.max(wide, c.face ? 0.82 : 0.68 * S), up = y + (c.face ? 0.05 : 0.17 * S); _want.lerp(_q.set(c.x + s * out, up, c.z + z * out), k); _aim.lerp(_q.set(c.x + s * f, y, c.z + z * f), k); }
    cam.up.set(0, 1, 0); cam.position.copy(_want); cam.lookAt(_aim); const fov = cam.aspect < 1 ? 66 : 58; if (cam.near !== 0.05 || cam.fov !== fov) { cam.near = 0.05; cam.fov = fov; cam.updateProjectionMatrix(); }
    if (this.ch && !this.going) this.ch.root.visible = this.far > 0.75 && k < 0.35; this.room.shadow.visible = !!this.ch?.root.visible;
  }
}
