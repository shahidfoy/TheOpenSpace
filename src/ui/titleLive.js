// THE START MENU'S SCENE, LIVE: the character you play, in the clothes you left them in, stands on a roof by Yoyogi Park
// with their back to us, looking over the rooftops to Shibuya, a breeze in their hair. The real city, streamed in as in
// play. It comes up behind the still of the same view (titleScreen.js), which stays until this is ready to be seen: the
// streets in, the shaders made in the background, a few frames drawn. Nothing here waits for anything on the main
// thread that can be waited for off it, and whoever presses START meanwhile simply goes.
//
//   live = new LiveTitle(app, band); live.update(dt)   per frame, in place of the Earth view's own camera
//   live.hold   nothing to draw yet      live.shown    the picture is up, the still can go      live.end()
import * as THREE from 'three';
import { EarthWalk } from '../render/earthWalk.js';
import { VrmChar, CHARACTERS, resolveOutfit } from '../render/chars/vrmChar.js';
import { lightUp } from '../render/chars/charLight.js';
import { BANDS, upright } from './scenes.js';
import { reduced } from './motion.js';

const SPOT = { lat: 35.669355, lon: 139.689472, yaw: 0.8 }; // (yaw: which way they look, 0 south, a quarter turn east)
const IDLE = { move: { x: 0, y: 0 }, lookX: 0, lookY: 0, lift: 0, zoom: 1 };
const GIVE_S = 90; // the streets still not in after this: the still stays
const BREEZE = 5.5; // m/s

// The camera, against where the character stands: how far back, how far to the side, how high, and how far up (+) or down
// it looks over 30 m. The stills are taken with the very same (their shape: scenes.js FRAME)
export function framing(aspect) {
  if (aspect < 0.8) return { fov: aspect > 9 / 19.5 ? 2 * Math.atan(Math.tan(25 * Math.PI / 180) * (9 / 19.5) / aspect) * 180 / Math.PI : 50, back: 5, side: -0.28, up: 1.9, look: -3.2 };
  // (a wider screen than the picture's shows less of its height, as the still does there)
  return { fov: aspect > 16 / 9 ? 2 * Math.atan(Math.tan(25 * Math.PI / 180) * (16 / 9) / aspect) * 180 / Math.PI : 50, back: 3.6, side: -1.1, up: 1.6, look: -0.9 };
}

// always properly dressed here, whatever is on in the wardrobe: out in the street like that, and it is their usual clothes
const BARE = new Set(['swim', 'cat']);
export function titleLook(app, def) {
  const look = { ...(app.shipView?.look?.(def.id) || {}) }, bare = () => BARE.has(resolveOutfit(def, look.outfit).outfit.id);
  if (bare()) look.outfit = null;
  if (bare()) look.outfit = def.outfits.find((o) => !BARE.has(o.id))?.id;
  return look;
}

// A few birds over the rooftops, far off: one draw call, two wings of a triangle each, beating as the shape is squashed
const FLOCK = 11, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
function flock() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0.3, 0, 0, -0.32, 0.85, 0.42, -0.12, 0, 0, 0.3, -0.85, 0.42, -0.12, 0, 0, -0.32]), 3));
  const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0x1c1a2a, side: THREE.DoubleSide }), FLOCK);
  m.frustumCulled = false; m.castShadow = m.receiveShadow = false;
  return m;
}
function fly(m, t, y) {
  const f = [Math.sin(SPOT.yaw), Math.cos(SPOT.yaw)], r = [-f[1], f[0]], n = 70, go = ((t * 6.5 + 40) % 260) - 130; // (across from the left, and again after a while)
  for (let i = 0; i < FLOCK; i++) {
    const k = Math.ceil(i / 2) * (i % 2 ? 1 : -1), s = go - Math.abs(k) * 2.6 + Math.sin(t * 0.7 + i * 2.1) * 0.6, d = n + k * 2.3 + Math.sin(t * 0.5 + i) * 0.7;
    const beat = Math.sin(t * 9 + i * 1.7) * (Math.sin(t * 0.8 + i * 0.9) > -0.35 ? 1 : 0.25);
    _p.set(f[0] * d + r[0] * s, y + 17 + Math.sin(t * 0.4 + i * 0.8) * 0.9 + k * 0.25, f[1] * d + r[1] * s);
    _q.setFromAxisAngle(_up, Math.atan2(r[0], r[1]));
    m.setMatrixAt(i, _m.compose(_p, _q, _s.set(1, beat + 0.25, 1)));
  }
  m.instanceMatrix.needsUpdate = true;
}

export class LiveTitle {
  constructor(app, band) {
    this.app = app; this.hold = true; this.shown = false; this.failed = false; this.mx = this.my = 0;
    this.t = 0; this.wait = 0; this.frames = 0; this.px = this.py = 0;
    this.roof = null; this.cols = []; this.colT = 0;
    const E = (this.E = app.earthView);
    this.was = { wx: E.wxOverride, hour: E.hourOverride };
    E.enter(SPOT.lat, SPOT.lon, 60, 0, {});
    E.hourOverride = BANDS[band]; E.wxOverride = 'clear'; E.skyAcc = 99; E.wxAcc = 99;
    E.craft.visible = false;
    app.mode = 'earth';
    this.char = this.dress();
  }

  async dress() {
    let id = null;
    try { id = localStorage.getItem('openspace_char2'); } catch { /* the default, then */ }
    const def = CHARACTERS.find((c) => c.id === id) || CHARACTERS[0], app = this.app, E = this.E;
    const c = await VrmChar.loadLook(def, titleLook(app, def));
    lightUp(c);
    await c.warm(app.renderer, E.scene, E.camera, app.post?.composer?.readBuffer);
    if (this.over) { c.dispose(); return null; }
    return c;
  }

  // where the roof is, once the streets here are all in (a surveyed quarter takes the place of the map's own houses)
  findRoof() {
    const E = this.E, C = [], st = E.loadState().items.filter(([n]) => !/TOUCHDOWN|LIFE/.test(n));
    if (E.dropAGL || !st.every(([, k]) => k >= 1)) return null;
    E.osm.collidersNear(0, 0, 40, C);
    let top = null;
    for (const b of C) {
      if (!b.poly || b.min.x > 0 || b.max.x < 0 || b.min.z > 0 || b.max.z < 0) continue;
      const y = E.osm.roofAt(b, 0, 0);
      if (y != null && (top == null || y > top)) top = y;
    }
    return top;
  }

  async stand() {
    const c = await this.char, E = this.E, app = this.app;
    if (!c || this.over) return;
    // (the street's own walker, but one of ours: nothing of the game's own is touched, so nothing has to be put back)
    const W = (this.walk = new EarthWalk(E));
    W.loadChar = async () => W.attach(c);
    W.compose = false;
    await W.start(new THREE.Vector3(0, this.roof + 0.05, 0), SPOT.yaw);
    if (this.over) return;
    if (c.spring) c.spring.breeze = new THREE.Vector3();
    // (the street's light is thrown on whoever the Earth view's own walker is: them, for as long as this is up. It gets
    // its next two frames to do that in, as it is part of their shaders)
    this.mine = { ch: E.walk.ch, ctrl: E.walk.ctrl }; E.walk.ch = c; E.walk.ctrl = W.ctrl;
    await new Promise((r) => setTimeout(r, 150));
    if (this.over) return;
    // the shaders of the whole scene, made in the background for the target it is drawn into
    // (however long that takes: drawn before they are done, the page would stand still for the rest of them)
    const R = app.renderer, was = R.getRenderTarget();
    this.birds = flock(); fly(this.birds, 0, this.roof); E.scene.add(this.birds);
    this.place(0);
    let done = null;
    try { R.setRenderTarget(app.post?.target || null); done = R.compileAsync(E.scene, E.camera); } catch (e) { console.warn('title shaders', e); } finally { R.setRenderTarget(was); }
    await Promise.race([done, new Promise((r) => setTimeout(r, 180000))]);
    this.ready = true;
  }

  update(dt) {
    const E = this.E;
    this.t += dt; this.wait += dt;
    E.speed = 0; E.craft.visible = false;
    if (this.roof == null) {
      if ((this.look = (this.look || 0) + dt) > 0.4) { this.look = 0; this.roof = this.findRoof(); if (this.roof != null) this.stand().catch((e) => { console.warn('title scene', e); this.failed = true; }); }
      if (this.wait > GIVE_S) this.failed = true;
      return;
    }
    const W = this.walk, P = W?.ctrl;
    if (P && W.active) {
      if ((this.colT -= dt) <= 0) { this.colT = 1; E.osm.collidersNear(0, 0, 30, this.cols); }
      const pdt = Math.min(dt, 0.05), S = W.sword, br = W.ch.spring?.breeze;
      if (S?.stance) S.stance.P = P;
      if (S) S.update(pdt, IDLE, P, [], false);
      P.update(pdt, IDLE, { boxes: this.cols, camYaw: SPOT.yaw + Math.PI, killY: -1e4, spawn: W.safe, water: E.water });
      W.fx?.update(dt);
      // a breeze from the left, in gusts
      if (br) { const g = BREEZE * (0.55 + 0.3 * Math.sin(this.t * 0.9) + 0.25 * Math.sin(this.t * 2.3 + 1)); br.set(-Math.cos(SPOT.yaw) * g, 0, Math.sin(SPOT.yaw) * g); }
    }
    if (!this.ready) return;
    this.hold = false;
    if (!this.shown && ++this.frames > 8) { this.shown = true; this.t0 = this.t; }
    fly(this.birds, reduced() ? 8 : this.t, this.roof);
    this.place(this.shown && !reduced() ? this.t - this.t0 : 0);
  }

  // the camera at t s: where the still was taken from, and from there a slow drift; px, py: the pointer, -1..1
  place(t) {
    const E = this.E, cam = E.camera, F = framing(cam.aspect), y = this.walk?.ctrl?.pos.y ?? this.roof;
    this.px += (this.mx - this.px) * 0.04; this.py += (this.my - this.py) * 0.04; // (the pointer, followed at leisure)
    this.y = this.y == null ? y : this.y + (y - this.y) * 0.05;
    const f = [Math.sin(SPOT.yaw), Math.cos(SPOT.yaw)], r = [-f[1], f[0]];
    const k = Math.min(1, t / 6), tall = cam.aspect < 0.8 ? 0.4 : 1;
    const dx = k * (0.34 * Math.sin(t * 0.11) + this.px * 0.1) * tall, dy = k * (0.12 * Math.sin(t * 0.083) - this.py * 0.05), dz = k * 0.25 * Math.sin(t * 0.06);
    const s = F.side + dx, b = F.back + dz;
    cam.position.set(-f[0] * b + r[0] * s, this.y + F.up + dy, -f[1] * b + r[1] * s);
    cam.up.set(0, 1, 0);
    // (it turns a little against the drift, so the near things move and the skyline hardly does)
    cam.lookAt(f[0] * 30 + r[0] * (F.side + dx * 0.4), this.y + F.up + F.look, f[1] * 30 + r[1] * (F.side + dx * 0.4));
    if (Math.abs(cam.fov - F.fov) > 0.01) { cam.fov = F.fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  }

  end() {
    this.over = true;
    const E = this.E, W = this.walk;
    if (this.mine) Object.assign(E.walk, this.mine);
    if (this.birds) { E.scene.remove(this.birds); this.birds.geometry.dispose(); this.birds.material.dispose(); this.birds.dispose(); }
    if (W) { W.active = false; W.sword?.dispose(); W.ch?.dispose(); }
    else this.char.then((c) => c?.dispose());
    E.hourOverride = this.was.hour ?? null; E.wxOverride = this.was.wx; E.skyAcc = E.wxAcc = 99; E.craft.visible = true;
  }
}
