import * as THREE from 'three';
import { VrmChar, CHARACTERS, applyColours } from './chars/vrmChar.js';
import { StreetParkour, insidePoly } from './osm/streetParkour.js';

// ON FOOT ON EARTH: your character (the one picked in the ship's wardrobe) walks, sprints, jumps, climbs and
// wall-runs anywhere on the real planet. The ground is the streamed terrain; the walls are the OpenStreetMap
// buildings around you, so every real building can be climbed and every roof stood on. Third-person camera,
// pulled in when a building gets between it and you.

const CHAR_KEY = 'openspace_char';
const _v = new THREE.Vector3(), _d = new THREE.Vector3();

export class EarthWalk {
  constructor(view) {
    this.view = view;
    this.active = false;
    this.ch = null; this.ctrl = null;
    this.cols = []; this.colT = 0;
    this.camYaw = 0; this.camPitch = 0.22; this.camDist = 4.2;
    this.loading = null;
  }

  async loadChar() {
    let id = null;
    try { id = localStorage.getItem(CHAR_KEY); } catch {}
    const def = CHARACTERS.find((c) => c.id === id) || CHARACTERS[0];
    const look = this.view.app.shipView?.look?.(def.id) || {};
    const outfit = def.outfits.find((o) => o.id === look.outfit) || def.outfits[0];
    const key = `${def.id}:${outfit.id}`;
    if (this.ch?.key === key) return this.ch;
    const c = await VrmChar.load(def, outfit);
    c.key = key;
    applyColours(c.vrm, look);
    this.ch?.dispose();
    if (this.ch) this.view.scene.remove(this.ch.root);
    this.ch = c;
    this.view.scene.add(c.root);
    return c;
  }

  // step out at scene point `pos`, facing `yaw` (radians, scene frame: 0 = -z / north)
  async start(pos, yaw) {
    if (this.loading) return this.loading;
    this.loading = (async () => {
      const c = await this.loadChar();
      this.ctrl = new StreetParkour(c, (x, z) => this.view.standAtXZ(x, z));
      this.ctrl.spawn(pos.clone(), yaw);
      this.safe = { pos: pos.clone(), yaw };
      this.camYaw = yaw + Math.PI; this.snap = true; // behind the character (same convention as the ship)
      c.root.visible = true;
      this.active = true;
      this.colT = 0;
    })().finally(() => { this.loading = null; });
    return this.loading;
  }

  stop() {
    this.active = false;
    if (this.ch) this.ch.root.visible = false;
  }

  // floating-origin recentre
  shift(dx, dz) {
    if (!this.ctrl) return;
    this.ctrl.pos.x -= dx; this.ctrl.pos.z -= dz;
    this.safe.pos.x -= dx; this.safe.pos.z -= dz;
    this.colT = 0;
  }

  get pos() { return this.ctrl.pos; }

  update(dt, I, camera) {
    const P = this.ctrl;
    this.colT -= dt;
    if (this.colT <= 0) { this.view.osm.collidersNear(P.pos.x, P.pos.z, 90, this.cols); this.colT = 0.25; }
    this.camYaw -= I.lookX * 0.006;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + I.lookY * 0.004, -0.6, 1.2);
    this.camDist = THREE.MathUtils.clamp(this.camDist * (I.zoom || 1), 1.8, 14);
    const g = this.view.groundAtXZ(P.pos.x, P.pos.z);
    P.update(Math.min(dt, 0.05), I, {
      boxes: this.cols, camYaw: this.camYaw, killY: g - 60, spawn: this.safe,
      water: { y: 0, contains: (x, z) => this.view.groundAtXZ(x, z, true) < -1 },
    });
    // remember a safe spot to come back to after a bad fall
    if (P.grounded && P.state === 'ground') { this.safeT = (this.safeT || 0) + dt; if (this.safeT > 1) { this.safe.pos.copy(P.pos); this.safe.yaw = P.yaw; this.safeT = 0; } }

    // camera: orbit behind, pulled in front of buildings, kept above the ground
    const head = _v.copy(P.pos); head.y += P.H * 0.88;
    const dir = _d.set(Math.sin(this.camYaw) * Math.cos(this.camPitch), Math.sin(this.camPitch), Math.cos(this.camYaw) * Math.cos(this.camPitch));
    let dist = this.camDist;
    for (let s = 0.4; s < dist; s += 0.35) {
      const x = head.x + dir.x * s, y = head.y + dir.y * s, z = head.z + dir.z * s;
      if (this.cols.some((b) => y > b.min.y && y < b.max.y && x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z && insidePoly(b.poly, x, z))) { dist = Math.max(0.3, s - 0.3); break; }
    }
    const want = head.clone().addScaledVector(dir, dist);
    want.y = Math.max(want.y, this.view.groundAtXZ(want.x, want.z) + 0.35);
    if (this.snap) { camera.position.copy(want); this.snap = false; } else camera.position.lerp(want, 1 - Math.exp(-dt * 14));
    camera.lookAt(head);
    camera.near = 0.08;
    // squeezed against a wall the camera would sit inside your head: hide the body instead
    if (this.ch) this.ch.root.visible = camera.position.distanceTo(head) > 0.75;
  }
}
