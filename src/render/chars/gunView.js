import * as THREE from 'three';
import { PISTOL_LEN } from './gun.js';

// Gun mode for the chase cameras (characters and mechs): with the shotgun out a crosshair marks the centre of the
// screen and the camera slides over the shoulder so the body is not in the way; holding aim pulls the camera into
// the eyes for a first-person view down the barrel, with a tighter lens. The crosshair opens with each shot, turns
// red over a target, flashes a hit marker, and carries the shell count. The view calls begin() before it places its
// chase camera, apply() after, update() for the blend weights, and ray() for the line a shot follows.

const _r = new THREE.Vector3(), _f = new THREE.Vector3();
export const ADS_FOV = 40, SIGHT_FOV = 30;     // (and the Duelist's pistol, held up to the eye)
const SCOPE = { fov: 12, min: 5, max: 22 };      // the rifle's scope: its lens, and how far the wheel turns it

export class GunView {
  constructor() {
    const el = (this.el = document.createElement('div'));
    el.className = 'crosshair'; el.hidden = true;
    el.innerHTML = '<i></i><i></i><i></i><i></i><b></b><u></u><em></em>';
    document.body.appendChild(el);
    // the rifle's scope: the world through a round glass, a ring that closes as you hold still
    const sc = (this.scope = document.createElement('div'));
    sc.className = 'scope-view'; sc.hidden = true;
    sc.innerHTML = '<svg viewBox="-100 -100 200 200"><path d="M-98 0H-9M9 0H98M0 -98V-9M0 9V98M-40 -3V3M-20 -3V3M20 -3V3M40 -3V3M-3 20H3M-3 40H3M-3 60H3"/><circle class="br" r="17" pathLength="100"/><circle class="st" r="13" pathLength="100"/><circle class="dot" r="0.9"/></svg>';
    // (inside the HUD, so that the touch buttons can lie over its black: they are how a thumb gets out again)
    (document.getElementById('ui') || document.body).appendChild(sc);
    this.scopeFov = SCOPE.fov; this.held = false; this.btn = false;
    this.$ammo = el.querySelector('em');
    this.gunK = 0; this.adsK = 0; this.kick = 0; this.hitT = 0; this.rise = 0;
    this.origin = new THREE.Vector3(); this.dir = new THREE.Vector3(0, 0, -1);
    this.off = new THREE.Vector3();          // what apply() added to the chase camera last frame
    // the first-person view model's sway: lags the look, bobs with the stride, dips to reload
    this.vm = { x: 0, y: 0, rx: 0, ry: 0, dip: 0, bob: 0 };
    this.shown = {};
  }
  // Whether aim is held, from this frame's input (null kit: no gun out). The right button aims and F still blocks; on a
  // touch screen the BLOCK button opens and shuts a rifle's scope, and brings the Duelist's pistol up and down. Through the scope the wheel is its zoom
  aiming(I, kit) {
    if (!kit) { this.held = false; this.btn = !!I.guardBtn; return false; }
    if (!kit.scope && !kit.sights) { I.guard = !!I.guardKey; return !!I.rmb; }
    if (I.guardBtn && !this.btn) this.held = !this.held;
    this.btn = !!I.guardBtn;
    I.guard = !!I.guardKey && !I.guardBtn;
    const on = !!I.rmb || this.held;
    if (on && kit.scope) { this.scopeFov = THREE.MathUtils.clamp(this.scopeFov * (I.zoom || 1), SCOPE.min, SCOPE.max); I.zoom = 1; }
    return on;
  }
  // the lens while aiming, and how much slower the view turns through it
  fov(kit) { return kit?.scope ? this.scopeFov : kit?.sights ? SIGHT_FOV : ADS_FOV; }
  sens(kit) { return kit?.scope ? 1 - this.adsK * (1 - this.scopeFov / 55) : 1 - this.adsK * 0.5; }
  // gun: the shotgun is out; ads: aim is held. o: { lookX, lookY (this frame's look input), speed (m/s over the
  // ground, in body lengths), kit (for the shell count), on (the crosshair is over a target) }. Returns the
  // first-person weight (0..1)
  update(dt, gun, ads, o = {}) {
    this.gunK += ((gun ? 1 : 0) - this.gunK) * Math.min(1, dt * 9);
    this.adsK += ((gun && ads ? 1 : 0) - this.adsK) * Math.min(1, dt * 12);
    if (this.adsK < 0.002) this.adsK = 0;
    // the camera only sits in the scene while it carries the view model (a parented camera is not refreshed by the
    // renderer when another scene is drawn)
    if (this.adsK === 0 && this.cam?.parent) this.cam.removeFromParent();
    this.kick = Math.max(0, this.kick - dt * 5);
    this.rise += (0 - this.rise) * Math.min(1, dt * 7);
    this.hitT = Math.max(0, this.hitT - dt);
    const vm = this.vm, k = Math.min(1, dt * 10), K = o.kit;
    vm.ry += (THREE.MathUtils.clamp(-(o.lookX || 0) * 0.004, -0.09, 0.09) - vm.ry) * k;
    vm.rx += (THREE.MathUtils.clamp(-(o.lookY || 0) * 0.004, -0.07, 0.07) - vm.rx) * k;
    vm.bob += dt * (4 + Math.min(1.6, o.speed || 0) * 6);
    const amp = Math.min(1, (o.speed || 0) / 1.2) * (1 - this.adsK * 0.7);
    vm.x = Math.cos(vm.bob) * 0.006 * amp; vm.y = Math.abs(Math.sin(vm.bob)) * 0.008 * amp;
    vm.dip += ((K && K.reload > 0 ? 1 : 0) - vm.dip) * Math.min(1, dt * 8);
    if (this.el.hidden === gun) this.el.hidden = !gun;
    const glass = !!(gun && K?.scope && this.adsK > 0.6);
    if (this.scope.hidden === glass) this.glass(glass);
    if (glass) { this.scope.style.setProperty('--steady', K.steady.toFixed(2)); this.scope.classList.toggle('on', !!o.on); this.scope.classList.toggle('full', K.steady >= 1); this.scope.classList.toggle('breath', K.breathes && K.stance); this.scope.style.setProperty('--breath', K.meter.toFixed(2)); }
    if (gun) {
      const set = (key, v, fn) => { if (this.shown[key] !== v) { this.shown[key] = v; fn(v); } };
      set('ads', this.adsK > 0.5, (v) => this.el.classList.toggle('ads', v));
      set('on', !!o.on, (v) => this.el.classList.toggle('on', v));
      set('hit', this.hitT > 0 ? this.hitKind : '', (v) => { this.el.classList.toggle('hit', !!v); this.el.classList.toggle('kill', v === 'kill'); });
      this.el.style.setProperty('--gap', `${(this.adsK > 0.5 ? 4 : 10) + this.kick * 14 + Math.min(1, (o.speed || 0) / 1.5) * 4 * (1 - this.adsK)}px`);
      if (K) set('ammo', K.reload > 0 ? 'RELOAD' : String(K.ammo), (v) => { this.$ammo.textContent = v; this.$ammo.classList.toggle('low', v === 'RELOAD' || +v <= 1); });
    }
    return this.adsK;
  }
  // a shot was fired: the crosshair jumps open and the muzzle climbs
  fired() { this.kick = 1; this.rise = 1; }
  // pellets landed: a hit marker, red if it finished the target
  hit(kill) { this.hitT = kill ? 0.3 : 0.16; this.hitKind = kill ? 'kill' : 'hit'; }
  // before the chase camera eases toward its place: take last frame's shoulder offset back out, so it never
  // compounds into the easing (which would leave the view skewed off the line you walk along)
  begin(camera) { camera.position.sub(this.off); this.off.set(0, 0, 0); }
  // after the chase camera is placed and aimed: slide it over the right shoulder, then into the eyes.
  // eye: world point of the first-person view; shoulder: metres to the right in third person
  apply(camera, eye, shoulder) {
    this.cam = camera;
    if (this.gunK < 0.002) return;
    const base = this.off.copy(camera.position);
    _r.set(1, 0, 0).applyQuaternion(camera.quaternion);
    camera.position.addScaledVector(_r, shoulder * this.gunK * (1 - this.adsK));
    if (this.adsK > 0) camera.position.lerp(eye, this.adsK);
    this.off.subVectors(camera.position, base);
    // the line of fire is the unkicked view; the recoil only lifts the picture
    camera.getWorldDirection(_f);
    this.origin.copy(camera.position); this.dir.copy(_f);
    if (this.rise > 0.002) camera.rotateX(this.rise * (0.012 + this.adsK * 0.014));
  }
  // the line through the crosshair: { o, d, fps }
  ray() { return this.gunK > 0.5 ? { o: this.origin, d: this.dir, fps: this.adsK > 0.6 } : null; }
  glass(on) { this.scope.hidden = !on; this.el.classList.toggle('scoped', on); document.body.classList.toggle('scoping', on); }
  hide() { this.el.hidden = true; this.glass(false); this.held = false; this.gunK = this.adsK = 0; this.off.set(0, 0, 0); if (this.cam?.parent) this.cam.removeFromParent(); }
}

// the gun as a first-person view model: on the camera, low and to the right, barrel down the view. vm: GunView.vm
const FPS_Q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0)));
const _q = new THREE.Quaternion(), _e = new THREE.Euler();
// side: 1 the right hand, -1 the left. sights: held up to the eye in the middle, so that you look along the top of it (its sights are
// a little above its barrel) and the front one stands just under the crosshair
export function mountFps(gun, camera, scene, recoil = 0, vm = null, side = 1, sights = false) {
  if (camera.parent !== scene) scene.add(camera);
  if (gun.parent !== camera) { camera.add(gun); gun.scale.set(1, 1, 1); }
  const s = (gun.userData.size || PISTOL_LEN) / PISTOL_LEN, v = vm || { x: 0, y: 0, rx: 0, ry: 0, dip: 0 };
  gun.position.set((0.1 * side + v.x) * s, (-0.135 + v.y + recoil * 0.02 - v.dip * 0.14) * s, (-0.46 + recoil * 0.07) * s);
  gun.quaternion.copy(_q.setFromEuler(_e.set(v.rx + recoil * 0.13 - v.dip * 0.7, v.ry, v.ry * 0.6 + v.dip * 0.25))).multiply(FPS_Q);
  if (sights) {
    gun.position.set(v.x * 0.35 * s, -(gun.userData.muzzle?.y ?? 0.058 * s) - (0.041 - v.y * 0.35 + v.dip * 0.16) * s, (-0.5 + recoil * 0.05) * s);
    gun.quaternion.copy(_q.setFromEuler(_e.set(v.rx * 0.3 + recoil * 0.1 - v.dip * 0.6, v.ry * 0.3, v.ry * 0.4 + v.dip * 0.25))).multiply(FPS_Q);
  }
  // (the stars: across from the middle, tipped so that their faces show; out to the side as they go)
  if (gun.userData.stars) { gun.position.set((0.02 + v.x + recoil * 0.2) * s, (-0.115 + v.y - v.dip * 0.14) * s, -0.42 * s); gun.rotateY(0.9 - recoil * 1.5); gun.rotateX(-0.5); }
}
