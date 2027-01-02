import { FALL } from './eden/pond.js';
import { Sitter, placeOn } from './eden/seats.js';
import { rootTop } from './eden/rootField.js';
import { FALLS, at as gardenAt } from './eden/grounds.js';
import { dropLoader } from '../ui/dropLoader.js';
import * as THREE from 'three';
import { VrmChar, CHARACTERS, SWATCHES, EYE_SWATCHES, SKIN_SWATCHES, lookKey, resolveOutfit, picOf } from './chars/vrmChar.js';
import { decided, undecided } from './chars/roster.js';
import { creator } from '../ui/creator/open.js';
import { firstPick } from '../ui/firstPick.js';
import { mine } from '../creator/mine.js';
import { ACCESSORIES } from './chars/accessories.js';
import { Parkour, SWIFT } from './chars/parkour.js';
import { MechPilot } from './mech/mechPilot.js';
import { FRAMES, loadFrame, saveFrame } from './mech/frames.js';
import { SwordFx } from './mech/swordFx.js';
import { HumanSword } from './chars/katana.js';
import { Aura } from './chars/aura.js';
import { CLASSES, classOf, setClass } from './chars/classes.js';
import { armsKey } from './chars/arsenal.js';
import { SparBots } from './chars/sparBots.js';
import { GunView, ADS_FOV } from './chars/gunView.js';
import { worldOfBoxes } from './chars/bullets.js';
import { KitTutorial } from '../ui/kitTutorial.js';
import { LunarArena, ARENA } from './arena.js';
import { S as MECH_S } from './mech/mechRig.js';
import { floorTexture, hexStoneTextures, worldBox, concreteTexture, facadeTexture, brickTexture, ladderTexture } from './chars/simTextures.js';
import { Area, label, label as sign } from './worlds/area.js';
import { SIM_PLACES, placeAt } from '../data/simPlaces.js';
import { SimHud } from '../ui/simHud.js';
import { standIns } from './guestLights.js';
import { isTouch } from '../ui/tutorial.js';
import { PLACES } from './earthView.js';
import { ACTIVITIES, activityReady } from '../data/activities.js';
import { portalGate } from './worlds/portal.js';
import { buildSingapore, SG_SPOTS } from './worlds/singapore.js';
import { buildEden } from './eden/index.js';
import { breath } from './bootJobs.js';
import { roomAt, ROOM, EXPOSURE } from './eden/layout.js';
import { EdenUi } from '../ui/edenUi.js';
import { eden } from '../sim/eden.js';
import { kindOf } from '../data/vehicles.js';

// Inside the mothership: you dock with the station and walk it as one of the playable characters.
// Hangar deck: a long hall whose whole outer wall is glass, the airlock back to space, the door to the training
// sim and a side door into the wardrobe (character select). Down a short corridor is the command deck, glass on
// three sides and overhead, with the helm. The windows show the live orbit scene (LocalView): it is rendered every
// frame from the station with the camera's own orientation and sampled in screen space, so Earth, the Sun, the
// stars, drones and your parked ship sit where they really are, at infinity, with no fake backdrop.
// Training sim: a holographic gray-box course for parkour, plus a mech yard with training dummies where you can
// take the NEXORION mech out, and a portal atrium whose gates open onto simulated areas (worlds/), each built on its
// first visit: Singapore's Marina Bay is the first.

const CHAR_KEY = 'openspace_char2', MECH_KEY = 'openspace_sim_mech', LOOK_KEY = 'openspace_look';
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
const _size = new THREE.Vector2();
// deck-frame basis around NADIR (about 50° off straight down, off the bow: it fills the bridge's front glass, and its limb stands to the right of the Tree as you come into the Garden)
const NADIR = new THREE.Vector3(-0.2, -0.16, -0.97).normalize();
const DECK_FRAME_INV = (() => {
  const b = new THREE.Vector3().crossVectors(NADIR, new THREE.Vector3(0, 0, 1)).normalize();
  const c = new THREE.Vector3().crossVectors(NADIR, b);
  return new THREE.Matrix4().makeBasis(NADIR, b, c).transpose();
})();
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };

// Holographic sparring for the mech yard: the lunar arena's enemy waves (lancers, gunners, brutes with telegraphed
// attacks, parries and dodges) projected by the sim. Nothing here pays out or counts toward your arena record.
class HoloArena extends LunarArena {
  pay() {}
  end(reason) {
    const st = this.view.app.state.stats, best = st.arenaBest;
    super.end(reason);
    st.arenaBest = best;
  }
}

export class ShipView {
  constructor(app) {
    this.app = app;
    this.camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.05, 2000);
    this.camYaw = Math.PI; this.camPitch = 0.22; this.camDist = 4.2; this.mechDist = 20;
    this.char = null; this.ctrl = null; this.loading = null;
    this.mech = null; this.mechActive = false;
    this.simMech = store.get(MECH_KEY) === '1';
    try { this.looks = JSON.parse(store.get(LOOK_KEY) || '{}') || {}; } catch { this.looks = {}; }
    this.helm = false;
    this.time = 0;
    this.hex = hexStoneTextures();
    // the view out of the windows
    this.spaceRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    this.spaceCam = new THREE.PerspectiveCamera(60, 1, 0.5, 30000);
    this.windowMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { tSpace: { value: this.spaceRT.texture }, res: { value: new THREE.Vector2(1, 1) } },
      vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform sampler2D tSpace; uniform vec2 res;
        void main(){
          vec3 c = texture2D(tSpace, gl_FragCoord.xy / res).rgb;
          gl_FragColor = vec4(c * 0.96 + vec3(0.004, 0.007, 0.012), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
  }
  // (the inside of the ship, after the constructor: it takes its time)
  async build() {
    this.deck = await buildEden(this);
    this.sim = this.buildSim();
    await breath();
    this.area = this.deck;
    this.scene = this.deck.scene;
    this.ray = new THREE.Raycaster();
    this.buildHud();
    this.ui = new EdenUi(this, this.hud);
  }

  get scenes() { return [this.deck.scene, this.sim.scene]; }
  // the exposure for where you stand in Eden (null elsewhere: the other areas keep the default)
  get exposure() {
    const p = this.ctrl?.pos;
    if (this.area !== this.deck || !p) return null;
    return EXPOSURE[roomAt(p.x, p.z)?.id] ?? 0.9;
  }

  // how much of the Garden you hear from where you stand aboard (audio/garden.js), or null: all of it inside, less and less
  // down its corridors; the waterfall by how far off it is and to which side
  get hears() {
    const p = this.ctrl?.pos;
    if (this.area !== this.deck || !p) return null;
    const G = ROOM.garden, out = Math.hypot(Math.max(G.x0 - p.x, 0, p.x - G.x1), Math.max(G.z0 - p.z, 0, p.z - G.z1)), near = Math.max(0, 1 - out / 22);
    // (four falls come down round the Tree: the nearest is the one you hear)
    let dx = 0, dz = 0, d = 1e9; for (const f of FALLS) { const [x, z] = gardenAt(9, f.a), q = Math.hypot(x - p.x, z - p.z); if (q < d) { d = q; dx = x - p.x; dz = z - p.z; } }
    const fx = -Math.sin(this.camYaw), fz = -Math.cos(this.camYaw);
    // (the koi pond's little fall is heard close to, over the great one)
    const px = FALL[0] - p.x, pz = FALL[1] - p.z, q = Math.hypot(px, pz), big = 1.15 / (1 + (d / 7) ** 2), small = 0.5 / (1 + (q / 2.6) ** 2), all = big + small, side = (x, z, l) => (l > 1 ? (z * fx - x * fz) / l : 0);
    return { near: out ? near * 0.55 : 1, fall: near * near * all * (out ? 0.6 : 1), pan: (side(dx, dz, d) * big + side(px, pz, q) * small) / all };
  }
  // a glass pane looking into space: a plane at the given centre, facing `normal` (into the room)
  pane(A, cx, cy, cz, w, h, normal) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.windowMat);
    m.position.set(cx, cy, cz);
    m.lookAt(_v.set(cx, cy, cz).add(normal));
    A.scene.add(m);
    A.meshes.push(m);
    return m;
  }

  // ---------------- the training sim ----------------
  buildSim() {
    const A = new Area('sim'), S = A.scene;
    const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { top: { value: new THREE.Color(0x3d7fd6) }, hor: { value: new THREE.Color(0xd8ecff) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top, hor; varying vec3 vP; void main(){ float h = clamp(vP.y, 0.0, 1.0); gl_FragColor = vec4(mix(hor, top, pow(h, 0.55)), 1.0); }',
    }));
    S.add(sky);
    const cc = document.createElement('canvas'); cc.width = cc.height = 128;
    const cg = cc.getContext('2d'), grd = cg.createRadialGradient(64, 64, 4, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,255,255,0.95)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    cg.fillStyle = grd; cg.fillRect(0, 0, 128, 128);
    const cloudMat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cc), transparent: true, depthWrite: false, fog: false });
    for (let i = 0; i < 40; i++) {
      const s = new THREE.Sprite(cloudMat);
      const a = (i / 40) * Math.PI * 2 + Math.random() * 0.3, r = 300 + Math.random() * 260;
      s.position.set(40 + Math.cos(a) * r, 40 + Math.random() * 90, Math.sin(a) * r);
      s.scale.set(90 + Math.random() * 90, 30 + Math.random() * 20, 1);
      S.add(s);
    }
    S.fog = new THREE.Fog(0xd8ecff, 140, 650);

    // a city block: cast-concrete walls, stone paving, brick for the walls you run along, steel ladder frames for
    // the ones you climb, and buildings all around
    const label = (text, sub, color) => sign(text, sub, color, true); // (out in daylight: on boards)
    const concrete = new THREE.MeshStandardMaterial({ map: concreteTexture(), roughness: 0.92 });
    const ground = new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 0.9 });
    const runMat = new THREE.MeshStandardMaterial({ map: brickTexture(), roughness: 0.9 });
    const climbMat = new THREE.MeshStandardMaterial({ map: ladderTexture(), roughness: 0.5, metalness: 0.6 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x2c2f35, roughness: 0.95 });
    const fronts = [['#6f7480', 0.3, 41], ['#8a7566', 0.22, 52], ['#55606e', 0.4, 63], ['#7d8086', 0.15, 74]].map(([c, l, sd]) => {
      const f = facadeTexture(c, l, sd);
      return new THREE.MeshStandardMaterial({ map: f.map, emissiveMap: f.emissive, emissive: 0xffffff, emissiveIntensity: 0.45, roughness: 0.85 });
    });
    // a building: storeys of windows under a flat roof. Solid all the way through, and you can stand on the roof
    const building = (x, z, w, d, h, look = 0) => {
      A.box(x, 0, z, w, h, d, fronts[look % fronts.length], { tile: 4 });
      A.box(x, h, z, w, 0.4, d, roofMat, {});
    };
    const pad = new THREE.MeshStandardMaterial({ color: 0x0f2230, emissive: 0x3fd8ff, emissiveIntensity: 1.6 });
    const amberPad = new THREE.MeshStandardMaterial({ color: 0x2a1a06, emissive: 0xffa030, emissiveIntensity: 1.6 });
    const T = 1;

    A.box(-90, -1, -70, 270, 1, 200, ground, { tile: T });

    // ===== parkour course (panels sit nearly flush with their walls so nothing catches on their edges) =====
    for (let i = 0; i < 4; i++) A.box(1 + i * 1.6, 0, -9, 1.6, 0.5 + i * 0.5, 3, concrete, { tile: 3 });
    A.box(-3, 0, 18, 6, 10, 6, concrete, { tile: 3 });
    A.box(-1.5, 0, 17.95, 3, 10, 0.25, climbMat, { kind: 'climb', tile: 1.5 });
    A.box(-1.25, 8.8, 24, 2.5, 1.2, 17, runMat, { kind: 'run', tile: 3 });
    A.box(-3, 0, 41, 6, 10, 6, concrete, { tile: 3 });
    A.box(2.8, 0, 42.5, 0.25, 10, 3, climbMat, { kind: 'climb', tile: 1.5 });
    A.box(9, 0, 0, 1, 7, 34, concrete, { tile: 3 });
    A.box(8.95, 1.4, 3, 0.25, 4.6, 28, runMat, { kind: 'run', tile: 3 });
    A.box(10, 0, 32, 6, 3.5, 6, concrete, { tile: 3 });
    A.box(-10, 0, 4, 1, 8, 30, concrete, { tile: 3 });
    A.box(-9.2, 1.6, 7, 0.25, 4.8, 24, runMat, { kind: 'run', tile: 3 });
    for (const [x, y, z] of [[-6, 1.6, 8], [-6.5, 3, 13], [-5.5, 4.4, 18], [-6.2, 5.8, 23]]) A.box(x, y, z, 2, 0.5, 2, concrete, { tile: 3 });
    A.box(-24, 0, 26, 5, 16, 5, concrete, { tile: 3 });
    A.box(-19.2, 0, 27, 0.25, 16, 3, climbMat, { kind: 'climb', tile: 1.5 });
    A.box(-23, 14.8, 31, 3, 1.2, 26, runMat, { kind: 'run', tile: 3 });
    A.box(-25, 0, 57, 5, 16, 5, concrete, { tile: 3 });
    for (let i = 0; i < 6; i++) A.box(16 + (i % 2) * 3, 1 + i * 1.3, 8 + i * 4, 3, 0.6, 3, concrete, { tile: 3 });
    const exitPad = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.08, 40), pad);
    exitPad.position.set(22, 0.04, -17); S.add(exitPad);
    const el = label('EXIT SIM', 'back to the deck'); el.position.set(22, 2.6, -17); S.add(el);
    A.interact.push({ pos: new THREE.Vector3(22, 0, -17), r: 2, text: 'Leave the sim · back to the deck', act: 'deck' });
    const pk = label('PARKOUR COURSE', 'climb · wall run · ledges'); pk.position.set(12, 5, -4); pk.scale.set(6, 1.5, 1); S.add(pk);
    const hint = label('CLIMB', 'push into the ladder wall'); hint.position.set(0, 3.2, 16.8); S.add(hint);
    const hint2 = label('WALL RUN', 'sprint beside it · jump at it'); hint2.position.set(6.5, 3.4, 4); S.add(hint2);

    // ===== wall-run gauntlet: alternating glowing walls between two raised platforms; wall-jump from one to the next =====
    for (let i = 0; i < 3; i++) A.box(44, 0, 3 + i * 1.6, 4, 1 + i, 1.6, concrete, { tile: 3 });     // stairs up
    A.box(40, 0, 7.8, 12, 4, 5, concrete, { tile: 3 });                                                // start platform (top 4 m)
    A.box(40, 0, 14, 1, 9, 12, concrete, { tile: 3 }); A.box(40.8, 2.4, 15, 0.25, 5, 10, runMat, { kind: 'run', tile: 3 });   // left
    A.box(47, 0, 22, 1, 9, 12, concrete, { tile: 3 }); A.box(46.95, 2.4, 23, 0.25, 5, 10, runMat, { kind: 'run', tile: 3 });  // right
    A.box(40, 0, 30, 1, 9, 12, concrete, { tile: 3 }); A.box(40.8, 2.4, 31, 0.25, 5, 10, runMat, { kind: 'run', tile: 3 });   // left
    A.box(40, 0, 44, 12, 4, 5, concrete, { tile: 3 });                                                 // finish platform
    const gl = label('WALL RUN GAUNTLET', 'run the right wall · jump across to the next'); gl.position.set(46, 6.4, 9); gl.scale.set(6, 1.5, 1); S.add(gl);
    const gl2 = label('FINISH', ''); gl2.position.set(46, 6, 46.5); S.add(gl2);
    A.box(-3, 0, 8, 6, 2.2, 1, concrete, { tile: 3 });                                                // a 2.2 m wall to run up and over
    const hint3 = label('LEDGE', 'sprint into it to run up and climb over'); hint3.position.set(0, 3.4, 7.6); S.add(hint3);

    // ===== mech bay and the mech yard =====
    const bayPad = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 0.08, 40), amberPad);
    bayPad.position.set(38, 0.04, -17); S.add(bayPad);
    const bl = label('MECH BAY', 'board your mech', '#ffc46a'); bl.position.set(38, 3, -17); S.add(bl);
    A.interact.push({ pos: new THREE.Vector3(38, 0, -17), r: 2.4, text: 'Board your mech', act: 'mech' });
    this.bayPos = new THREE.Vector3(38, 0, -14);
    const YC = new THREE.Vector3(110, 0, 10);
    this.yard = { center: YC, R: 46 };
    const yl = label('MECH YARD', 'dummies · Enter: holo sparring', '#ffc46a'); yl.position.set(YC.x - 40, 8, YC.z); yl.scale.set(12, 3, 1); S.add(yl); this.yardSign = yl;
    // training dummies: posts that wobble when struck, burst when broken and come back
    this.dummies = [];
    const postMat = new THREE.MeshStandardMaterial({ map: concreteTexture('#6c7078'), roughness: 0.7, metalness: 0.3 });
    const headMat = new THREE.MeshStandardMaterial({ color: 0x0f2230, emissive: 0x3fd8ff, emissiveIntensity: 1.2 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, r = i % 2 ? 26 : 16;
      const g = new THREE.Group();
      const post = new THREE.Mesh(worldBox(1.6, 4.6, 1.6, 1), postMat); post.position.y = 2.3; post.castShadow = true;
      const head = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.7, 2.4), headMat); head.position.y = 5.4; head.castShadow = true;
      const arm = new THREE.Mesh(worldBox(5.5, 0.7, 0.7, 1), postMat); arm.position.y = 3.6; arm.castShadow = true;
      g.add(post, head, arm);
      g.position.set(YC.x + Math.cos(a) * r, 0, YC.z + Math.sin(a) * r);
      g.rotation.y = -a;
      S.add(g);
      this.dummies.push({ group: g, pos: g.position, radius: 2, height: 6, alive: true, hp: 60, maxHp: 60, wobble: 0, respawnAt: 0 });
    }

    // ===== dojo: human-scale dummies for katana practice =====
    this.simFx = new SwordFx(S);
    this.simLamps = [0, 1].map(() => { const l = new THREE.PointLight(0xffffff, 0, 26, 2); S.add(l); return l; }); // (the sabres': guestLights.js)
    this.dojo = [];
    const dl = label('PRACTICE RANGE', 'follow the tutorial · weapons and abilities'); dl.position.set(30, 4.2, 1); dl.scale.set(6, 1.5, 1); S.add(dl);
    // a low wall behind the targets and two side walls frame the range
    A.box(20, 0, 3.5, 20, 3, 0.8, concrete, { tile: 3 });
    A.box(19.2, 0, -6, 0.8, 1.2, 9.5, concrete, { tile: 3 }); A.box(40, 0, -6, 0.8, 1.2, 9.5, concrete, { tile: 3 });
    const dojoPad = new THREE.Mesh(new THREE.CylinderGeometry(8, 8, 0.05, 48), new THREE.MeshStandardMaterial({ color: 0x33373d, roughness: 0.9 }));
    dojoPad.position.set(30, 0.025, -6); dojoPad.receiveShadow = true; S.add(dojoPad);
    const wood = new THREE.MeshStandardMaterial({ color: 0xb08356, roughness: 0.8 });
    const straw = new THREE.MeshStandardMaterial({ color: 0xd6c08a, roughness: 0.95 });
    const dummy = (x, z, yaw, headMat = straw) => {
      const g = new THREE.Group();
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.9, 10), wood); post.position.y = 0.95;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.9, 12), straw); body.position.y = 1.25;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8), headMat); head.position.y = 1.9;
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 8), wood); arm.rotation.z = Math.PI / 2; arm.position.y = 1.45;
      for (const m of [post, body, head, arm]) { m.castShadow = true; g.add(m); }
      g.position.set(x, 0, z);
      g.rotation.y = yaw;
      S.add(g);
      const d = { group: g, pos: g.position, radius: 0.35, height: 2, alive: true, hp: 60, maxHp: 60, wobble: 0, respawnAt: 0, small: true };
      d.hit = (dmg, dir, mv) => this.damageDummy(d, dmg, this.simFx, dir, mv);
      this.dojo.push(d);
      return d;
    };
    for (let i = 0; i < 5; i++) { const a = -0.9 + i * 0.45, r = 4.5; dummy(30 + Math.sin(a) * r, -6 + Math.cos(a) * r, a + Math.PI); }

    // ===== long range: a 120 m lane behind the pit, for the rifle. Lit heads; half of the dummies slide across it =====
    A.box(47.4, 0, -65, 0.5, 0.75, 11, concrete, { tile: 3 });
    const red = new THREE.MeshStandardMaterial({ color: 0x2a0818, emissive: 0xff4fa8, emissiveIntensity: 1.5 });
    for (const [far, z, slide] of [[25, -62, 0], [40, -57, 2.5], [40, -63, 0], [60, -60, 3], [80, -57, 0], [80, -63, 2.5], [100, -60, 3.5], [118, -58, 0]]) { const d = dummy(50 - far, z, Math.PI / 2, red); if (slide) d.slide = { z, w: slide, k: 1.6 / slide }; }
    for (const far of [25, 40, 60, 80, 100]) { const l = label(`${far} M`, '', '#ff9ac8'); const k = 1 + far / 40; l.position.set(50 - far, 2.6 + k * 0.5, -67.5); l.scale.set(2 * k, 0.5 * k, 1); S.add(l); }
    const lr = label('LONG RANGE', 'for the sniper · hold right-click to look through the scope', '#ff9ac8'); lr.position.set(46, 3.6, -48.5); lr.scale.set(6, 1.5, 1); S.add(lr);

    // ===== rooftop run: a street of buildings to climb and leap across (each one solid, none touching) =====
    building(-60, 70, 14, 14, 8, 0); building(-42, 70, 12, 14, 12, 1); building(-26, 72, 14, 12, 12, 2);
    building(-8, 70, 12, 14, 16, 3); building(8, 70, 14, 14, 12, 0);
    A.box(-55, 0, 69.75, 3, 8.4, 0.25, climbMat, { kind: 'climb', tile: 1.5 });                  // the way up
    const rl = label('ROOFTOP RUN', 'climb the ladder · leap roof to roof'); rl.position.set(-53.5, 4, 67); rl.scale.set(6, 1.5, 1); S.add(rl);
    const rf = label('FINISH', ''); rf.position.set(15, 15, 77); S.add(rf);

    // ===== dash course: gaps a jump will not clear, and ledges a dash carries you up =====
    A.box(-40, 0, -34, 4, 3, 6, concrete, { tile: 3 }); A.box(-51, 0, -34, 4, 3, 6, concrete, { tile: 3 });
    A.box(-62, 0, -34, 4, 4.5, 6, concrete, { tile: 3 }); A.box(-73, 0, -34, 4, 6, 6, concrete, { tile: 3 });
    const dc = label('DASH COURSE', 'E across the gaps · Space + E up the ledges'); dc.position.set(-33, 3.4, -31); dc.scale.set(6, 1.5, 1); S.add(dc);
    const df = label('FINISH', ''); df.position.set(-71, 8.6, -31); S.add(df);

    // ===== battle areas: sparring bots that fight back, in waves =====
    // the pit: a walled square with a gate facing the range
    A.box(19.2, 0, -24, 8.8, 2.5, 0.8, concrete, { tile: 3 }); A.box(32, 0, -24, 8.8, 2.5, 0.8, concrete, { tile: 3 });
    A.box(19.2, 0, -46.8, 21.6, 2.5, 0.8, concrete, { tile: 3 });
    A.box(19.2, 0, -46, 0.8, 2.5, 22, concrete, { tile: 3 }); A.box(40, 0, -46, 0.8, 2.5, 22, concrete, { tile: 3 });
    const pl = label('SPARRING PIT', 'bots fight back · block, dash, cut them down', '#ff9a6a'); pl.position.set(30, 4.2, -24); pl.scale.set(6, 1.5, 1); S.add(pl);
    // the alley: a long walled lane, made for the dash and the Thousand-Fold Slash
    A.box(51.2, 0, -46, 0.8, 3, 36, concrete, { tile: 3 }); A.box(58, 0, -46, 0.8, 3, 36, concrete, { tile: 3 });
    A.box(51.2, 0, -46.8, 7.6, 3, 0.8, concrete, { tile: 3 });
    const al = label('AMBUSH ALLEY', 'a lane of bots · dash and ultimate down the line', '#ff9a6a'); al.position.set(55, 4.6, -10); al.scale.set(6, 1.5, 1); S.add(al);
    this.bots = new SparBots(S, this.simFx, [
      { name: 'SPARRING PIT', rect: [20, 40, -46, -24.5], count: 3, max: 6 },
      { name: 'AMBUSH ALLEY', rect: [52, 58, -46, -11], count: 4, max: 7 },
    ], (Z, n) => this.app.hud?.toast(`${Z.name} · WAVE ${n}`, 'good'), { hit: (b, dmg, mv) => this.simHit(b, dmg, mv), struck: (res) => this.simStruck(res) });
    this.simTargets = [...this.dojo, ...this.bots.targets];

    // ===== portal atrium: gates onto the simulated areas =====
    const atrium = new THREE.MeshStandardMaterial({ map: this.hex.map, emissiveMap: this.hex.emissive, emissive: 0xffffff, emissiveIntensity: 0.9, bumpMap: this.hex.bump, bumpScale: 3, roughness: 0.4, metalness: 0.2 });
    A.box(-70, 0, -24, 30, 0.4, 48, atrium, { tile: 4 });
    const gates = [];
    [[-12, { colA: 0xff3a4a, colB: 0xf2d6da, title: 'SINGAPORE', sub: 'Marina Bay · walk in to travel', labelColor: '#ff9aa4' }, 'portal'],
     [0, { title: 'AREA 02', sub: 'offline · not yet simulated', online: false, labelColor: '#8a98a8' }, 'offline'],
     [12, { title: 'AREA 03', sub: 'offline · not yet simulated', online: false, labelColor: '#8a98a8' }, 'offline']].forEach(([z, opt, act]) => {
      const g = portalGate(opt);
      g.group.position.set(-62, 0.4, z); g.group.rotation.y = Math.PI / 2; S.add(g.group);
      A.collider(-63.1, 0.4, z - 3.2, 2.2, 0.5, 6.4);
      A.collider(-62.3, 0.4, z - 2.75, 0.6, 2, 0.5); A.collider(-62.3, 0.4, z + 2.25, 0.6, 2, 0.5);
      A.interact.push({ pos: new THREE.Vector3(-59, 0.4, z), r: 2.6, text: act === 'portal' ? 'Step through · choose where to arrive' : 'Gate offline', act });
      gates.push(g);
    });
    const pal = label('PORTAL ATRIUM', 'gates to simulated areas'); pal.position.set(-50, 9, 0); pal.scale.set(10, 2.5, 1); S.add(pal);
    const pal2 = label('PORTAL ATRIUM', 'simulated areas · head west', '#ff9aa4'); pal2.position.set(14, 3.4, -14); pal2.scale.set(5, 1.25, 1); S.add(pal2);
    let gt = 0;
    A.tick = (dt) => { gt += dt; for (const g of gates) g.tick(gt); };

    S.add(new THREE.HemisphereLight(0xcfe6ff, 0x8a8f96, 1.1));
    const sun = new THREE.DirectionalLight(0xfff2dd, 2.4);
    sun.position.set(30, 60, -20); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -50, right: 50, top: 50, bottom: -50, near: 1, far: 180 });
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
    S.add(sun, sun.target);
    this.sun = sun; A.sun = sun;
    A.spawn.pos.set(30, 0, -13); A.spawn.yaw = 0;
    A.killY = -20;
    A.title = 'TRAINING SIM';
    return A;
  }

  // ---------------- entering / areas ----------------
  enter(baseName = 'EDEN') {
    this.baseName = baseName;
    const craft = this.app.localView.craft;
    if (craft) craft.visible = false;          // you're inside now
    this.go(this.deck);
    this.hud.hidden = false;
    this.ensureChar();
  }
  leave() {
    this.hud.hidden = true; this.closeWardrobe();
    this.gunView.hide(); this.app.input?.setAim?.(false);
    this.stopMech(false); this.setHelm(false); this.getOff(); this.standUp(true); if (this.onTrack) { this.track.leave(); this.area = this.deck; this.scene = this.deck.scene; }
    const craft = this.app.localView.craft;
    if (craft) craft.visible = true;
  }

  go(area, at = null) {
    if (this.area === this.sim && area !== this.sim) this.stopMech(false);
    this.setHelm(false); this.getOff(); this.standUp(true);
    if (this.onTrack && area !== this.track.area) { this.track.leave(); this.camera.fov = 60; this.camera.updateProjectionMatrix(); if (area === this.deck && !at) at = { pos: [0, 0, 26], yaw: 0 }; } // (home to the hangar)
    // back on the deck from a simulated area: an expedition launched from the bridge ends here
    if (area === this.deck && this.area !== this.deck) this.app.finishExpedition?.(['sim']);
    this.area = area;
    this.scene = area.scene;
    const far = area.far || 2000;
    if (this.camera.far !== far) { this.camera.far = far; this.camera.updateProjectionMatrix(); }
    const sp = at ? { pos: new THREE.Vector3(...at.pos), yaw: at.yaw } : area.spawn;
    if (this.ctrl) { this.ctrl.spawn(sp.pos, sp.yaw); area.scene.add(this.char.root); this.char.root.visible = true; }
    this.camYaw = sp.yaw + Math.PI; this.snapCam = true;
    this.zone = '';
    this.syncButtons();
    if (area === this.sim && this.simMech && !at) this.startMech();
  }

  // ---------------- portals: simulated areas, each built the first time you go ----------------
  get portalAreas() {
    return [
      { id: 'sim', name: 'TRAINING SIM', sub: 'ranges · sparring · courses · mechs', spots: SIM_PLACES },
      { id: 'sg', name: 'SINGAPORE', sub: 'Marina Bay · half-scale city sim', spots: SG_SPOTS },
      { id: '', name: 'AREA 02', sub: 'offline · not yet simulated', spots: [] },
    ];
  }
  openPortal() {
    const spot = (a, s, i) => '<button class="sh-spot" data-area="' + a.id + '" data-i="' + i + '"><b>' + s.name + '</b><small>' + (s.sub || '') + '</small></button>';
    this.$portal.querySelector('.sh-dests').innerHTML = this.portalAreas.map((a) =>
      '<div class="sh-dest' + (a.id ? '' : ' off') + '"><b>' + a.name + '</b><small>' + a.sub + '</small><div class="sh-spots">' + a.spots.map((s, i) => spot(a, s, i)).join('') + '</div></div>').join('');
    this.$portal.hidden = false;
  }
  closePortal() { this.$portal.hidden = true; }
  get uiOpen() { return !this.$ward.hidden || !this.$portal.hidden || !!this.ui?.open || document.body.classList.contains('xm-open'); }

  // ---------------- EARTH DROP (launched from the navigation table, ui/edenUi.js)
  earthDrop(kind, id, instant = false) {
    // (a spot: any place at all, carrying its own drop; navIndex.js)
    const a = kind === 'spot' ? id : kind === 'act' ? ACTIVITIES.find((x) => x.id === id) : PLACES.find((x) => x.id === id);
    if (!a) return;
    const drop = kind === 'place' ? { ...a, alt: 1500, heading: 60 } : a;
    // the world streams in under a loading screen (src/ui/dropLoader.js) until it's all there
    // (which gets a moment's start: once the city is being built there is little time to draw anything)
    const up = dropLoader.show({ name: a.name, sub: kind === 'place' ? null : a.sub, lat: a.lat, lon: a.lon });
    if (instant) this.app.setMode('earth', drop);
    else up.then(() => this.fade(() => this.app.setMode('earth', drop)));
  }
  travel(id, i) {
    const spot = this.portalAreas.find((a) => a.id === id)?.spots[i];
    if (!spot) return;
    this.closePortal();
    if (id === 'sim') { this.fade(() => this.go(this.sim, spot)); return; }
    if (this.sg) { this.fade(() => this.go(this.sg, spot)); return; }
    // first visit: build the city behind the fade
    this.$fade.classList.add('on');
    this.$load.hidden = false; this.$load.textContent = 'SIMULATING SINGAPORE…';
    setTimeout(() => {
      try {
        const t0 = performance.now();
        this.sg = buildSingapore(this.app.renderer);
        console.info(`Singapore built in ${Math.round(performance.now() - t0)} ms · ${this.sg.boxes.length} colliders · ${this.sg.treeCount} trees`);
        this.go(this.sg, spot);
      } catch (e) {
        console.error('singapore build failed', e);
        this.app.hud?.toast("Couldn't simulate Singapore", 'bad');
      }
      this.$load.hidden = true;
      setTimeout(() => this.$fade.classList.remove('on'), 120);
    }, 320);
  }

  look(id) { return (this.looks[id] ||= { outfit: null, cloth: null, hair: null }); }   // (the wardrobe adds the rest as it's chosen)
  saveLooks() { store.set(LOOK_KEY, JSON.stringify(this.looks)); }

  // load (or switch to) a character in its saved outfit and colours
  async ensureChar(id = null) {
    id = id || store.get(CHAR_KEY) || CHARACTERS[0].id;
    const def = CHARACTERS.find((c) => c.id === id) || CHARACTERS[0];
    const look = this.look(def.id);
    const key = lookKey(def, look);
    if (this.char?.key === key) { this.char.applyLook(look); return; }
    if (this.loading === key) return;
    this.loading = key;
    this.$load.hidden = false; this.$load.textContent = `LOADING ${def.name.toUpperCase()}…`;
    try {
      const c = await VrmChar.loadLook(def, look, (k) => { this.$load.textContent = `LOADING ${def.name.toUpperCase()} · ${Math.round(k * 100)}%`; });
      if (this.loading !== key) { c.dispose(); return; }
      c.key = key;
      c.applyLook(this.look(def.id));
      await c.warm(this.app.renderer, this.area.scene, this.camera, this.app.post?.composer?.readBuffer);
      if (this.loading !== key) { c.dispose(); return; }
      const keep = this.ctrl ? { pos: this.ctrl.pos.clone(), yaw: this.ctrl.yaw } : null;
      this.char?.dispose();
      this.char = c;
      this.ctrl = new Parkour(c);
      this.arm(c);
      this.area.scene.add(c.root);
      c.root.visible = !this.mechActive && !this.helm;
      if (keep) this.ctrl.spawn(keep.pos, keep.yaw); else this.ctrl.spawn(this.area.spawn.pos, this.area.spawn.yaw);
      if (!this.$ward.hidden) this.renderWardrobe();
    } catch (e) {
      console.error('character load failed', e);
      this.app.hud?.toast(`Couldn't load ${def.name}`, 'bad');
    }
    this.loading = null;
    this.$load.hidden = true;
  }

  // ---------------- mech in the sim ----------------
  startMech() {
    if (!this.mech) {
      this.mech = new MechPilot(this.sim.scene, { clone: true });
      const A = (this.arena = new HoloArena({
        scene: this.sim.scene, pilot: this.mech, terrain: { height: () => 0 }, app: this.app,
        puff: () => {}, cfg: { g: 9.81 }, ctx: null,
      }));
      A.center.copy(this.yard.center); A.R = this.yard.R;
      A.build(this.sim.scene, () => 0);
      this.mechCtx = {
        g: 9.81, height: () => 0, bound: this.yard.R - 2, center: A.center, camYaw: 0,
        targets: this.dummies, enemies: this.dummies,
        onHit: (t, mv, p) => {
          const c = t.isEnemy ? A.hitEnemy(t, mv, p) : this.hitDummy(t, mv);
          this.punch(mv.heavy || mv.finisher || mv.launch ? 1 : 0.35);
          if (mv.finisher || mv.heavy) this.flash('#ffffff', 0.18);
          return c;
        },
        onDeath: () => A.onPlayerDeath(),
        onPerfect: () => { A.banner('PERFECT DODGE', 'witch time', 0.8); this.flash('#7fd4ff', 0.22); },
        onSpend: () => {},
      };
      A.view.ctx = this.mechCtx;
      this.arenaView = { info: { arena: A.info }, pilot: this.mech, camera: this.camera, arena: A };
    }
    const M = this.mech;
    M.reset();
    M.pos.copy(this.yard.center).add(_v.set(0, 0, -this.yard.R + 15));
    M.yaw = 0;
    M.setVisible(true);
    this.mechActive = true;
    if (this.char) this.char.root.visible = false;
    this.camYaw = Math.PI; this.camPitch = 0.25; this.snapCam = true;
    this.near = null; this.$prompt.hidden = this.$also.hidden = true;
    this.syncButtons();
  }
  stopMech(placeHuman = true) {
    if (!this.mechActive) return;
    if (this.arena?.fighting || this.arena?.state === 'down') this.arena.end('leave');
    this.mechActive = false; this.yardSign.visible = true;
    this.camera.fov = 60; this.camera.updateProjectionMatrix();
    this.mech?.setVisible(false);
    if (this.char) this.char.root.visible = true;
    if (placeHuman && this.ctrl) { this.ctrl.spawn(this.bayPos, 0); this.camYaw = Math.PI; this.snapCam = true; }
    this.syncButtons();
  }
  hitDummy(t, mv) { return this.damageDummy(t, mv.dmg || 10, this.mech.fx, null, mv); }
  // a blow in the sim, told to its readout (ui/simHud.js) and drawn over the target (ui/fightHud.js)
  simHit(t, dmg, mv = null) {
    this.simHud.practice.hit(dmg, performance.now() / 1000); this.simCombo = this.time - (this.simComboT ?? -9) < 2 ? this.simCombo + 1 : 1; this.simComboT = this.time; t.shownT = this.time;
    this.simEvents.push({ kind: 'dmg', n: Math.max(1, Math.round(dmg)), th: t, tone: mv?.finisher || mv?.heavy ? 'big' : mv?.gun ? 'gun' : '' });
  }
  simStruck(res) {
    if (res === 'hit') { this.simCombo = 0; this.simHud.practice.struck(); this.simEvents.push({ kind: 'hurt', k: 0.5 }); }
    else if (res === 'dodge') this.simEvents.push({ kind: 'banner', text: 'DODGED' });
  }
  // what the fight HUD draws over the sim: who has been hit lately, and the run of blows; null outside it
  get simFight() {
    if (this.area !== this.sim || this.uiOpen || this.app.mode !== 'ship') return null;
    const list = this.mechActive ? (this.arena?.fighting ? [] : this.dummies) : this.simTargets;
    return { camera: this.camera, events: this.simEvents, sword: this.mechActive ? null : this.sword, combo: this.time - (this.simComboT ?? -9) < 2 ? this.simCombo : 0,
      bars: list.filter((t) => t.alive && t.shownT != null && this.time - t.shownT < 5).map((t) => ({ th: t, hp: Math.max(0, t.hp / (t.maxHp || 1)), daze: 0 })) };
  }
  // a dummy takes a hit: wobble away from the blow, burst when broken, come back after a few seconds
  damageDummy(t, dmg, fx, dir = null, mv = null) {
    t.hp -= dmg; this.simHit(t, dmg, mv);
    t.wobble = 1;
    t.wobbleDir = dir ? Math.atan2(dir.x, dir.z) : 0;
    if (t.hp <= 0 && t.alive) {
      t.alive = false;
      t.group.visible = false;
      t.respawnAt = this.time + 4;
      const s = t.small ? 0.25 : 1;
      fx.sparksAt(_v.copy(t.pos).setY(5 * s), t.small ? 40 : 70, { color: 0xffb040, speed: 24 * s + 4, life: 0.9, floor: 0, width: t.small ? 0.035 : 0.07 });
      fx.ring(_v.copy(t.pos).setY(0.2), 9 * s + 1, { color: 0xffa030, life: 0.6 });
    }
    return 0xffc46a;
  }
  punch(k) { this.fovKick = Math.max(this.fovKick || 0, k); }
  // what they fight with, by their class; rearm: it was changed
  arm(c) {
    this.sword?.dispose();
    this.sword = c.katana ? new HumanSword(c, this.simFx, this.sim.scene, classOf(c.def.id)) : null;
    if (this.sword) { this.sword.flashCb = (col, a) => this.flash(col, a); this.sword.punchCb = (k) => this.punch(k); }
  }
  rearm() {
    if (!this.char || !this.sword || this.sword.key === armsKey(classOf(this.char.def.id))) return;
    if (this.ctrl) this.ctrl.action = null;
    this.arm(this.char); this.syncButtons();
  }
  // climbing stamina (shown while it's not full) and the sword-dash charge pips
  updateMeters(P) {
    const st = P.stamina ?? 1, showS = st < 0.995 || (P.state === 'climb' && P.wall?.box.kind !== 'climb');
    if (this.$stam.classList.contains('on') !== showS) this.$stam.classList.toggle('on', showS);
    if (showS) { this.$stamBar.style.width = `${Math.round(st * 100)}%`; this.$stam.classList.toggle('low', st < 0.25); }
    const kit = this.area === this.sim && this.sword && !this.uiOpen ? this.sword.kit : null;
    this.tutorial.update(kit, !isTouch());
  }
  flash(color, a) {
    const f = this.$impact;
    f.style.transition = 'none'; f.style.background = color; f.style.opacity = a;
    requestAnimationFrame(() => { f.style.transition = 'opacity 0.22s ease-out'; f.style.opacity = 0; });
  }

  // ---------------- helm (seated, looking out of the command deck) ----------------
  // seated (the helm, or the sofa in the quarters: seat and the way it faces, as a camera yaw)
  setHelm(on, seat = this.helmSeat, yaw = 0) {
    if (this.helm === on) return;
    this.helm = on;
    this.seat = seat; this.seatYaw = yaw;
    if (this.char) this.char.root.visible = !on && !this.mechActive;
    if (on) { this.camYaw = yaw; this.camPitch = 0.05; }
    else if (this.ctrl) { this.camYaw = 0; this.camPitch = 0.2; this.snapCam = true; }
    this.syncButtons();
  }

  // ---------------- the proving ground (render/worlds/proving.js): one of your vehicles on the sim's circuit
  get onTrack() { return !!this.track && this.area === this.track.area; }
  testDrive(type = null) {
    const own = this.app.state.earth.cars; type = type || (own.includes(eden.s.ride?.car) ? eden.s.ride.car : own.find((t) => kindOf(t) === 'car') || own[0] || 'sedan'); // (nothing of your own yet: the hatchback, on loan)
    if (this.onTrack) { this.track.take(type); return; }
    this.getOff(); this.$fade.classList.add('on'); this.$load.hidden = false; this.$load.textContent = 'DRAWING THE CIRCUIT…';
    setTimeout(async () => {
      try { const { Proving } = await import('./worlds/proving.js'); if (!this.track) { this.track = new Proving(this); this.app.shaders?.live?.add(this.track.area.scene); } this.track.hud.bind(this.app.input); this.go(this.track.area); this.track.take(type); }
      catch (e) { console.error('proving ground', e); this.app.hud?.toast("Couldn't draw the circuit", 'bad'); }
      this.$load.hidden = true; setTimeout(() => this.$fade.classList.remove('on'), 120);
    }, 300);
  }
  // ---------------- on one of your own vehicles in the hangar, to see how you look (render/eden/garage.js)
  getOn(type) {
    this.getOff(); this.standUp(true); this.setHelm(false);
    const m = this.garage?.mount(type, this.char);
    if (!m) { this.app.hud?.toast('Still being brought up · try again in a moment', ''); return false; }
    this.astride = m; this.camPitch = 0.14; this.camDist = m.far;
    // (seen from whichever side nothing stands in the way: a robot arm, the tool racks)
    { let best = -1; const from = new THREE.Vector3(m.at.x, 1.3, m.at.z), to = new THREE.Vector3(); for (const a of [0.75, -0.75, 0.3, -0.3, 1.2, -1.2]) { const y = m.ry + Math.PI + a; to.set(Math.sin(y), 0.14, Math.cos(y)).normalize(); this.ray.set(from, to); this.ray.far = m.far + 1; const L = []; this.scene.traverseVisible((o) => { if (o.isMesh && !o.isSkinnedMesh) L.push(o); }); const hit = this.ray.intersectObjects(L, false).find((h) => h.distance > (m.on ? 1.2 : 2.9)), d = hit ? hit.distance : 99; if (d > best + 0.3) { best = d; this.camYaw = y; } } }
    this.snapCam = true; this.near = null; this.$prompt.hidden = this.$also.hidden = true;
    this.syncButtons(); return true;
  }
  getOff() {
    const m = this.astride; if (!m) return;
    this.astride = null; m.off(); this.camDist = 4.2;
    if (this.ctrl) { this.ctrl.spawn(_v.set(m.at.x * 0.72, 0, 40 + (m.at.z - 40) * 0.78), Math.atan2(m.at.x, m.at.z - 40)); this.snapCam = true; }
    this.syncButtons();
  }

  // ---------------- on a bench, a sofa or a stool aboard Eden (render/eden/seats.js)
  sitDown(s) {
    const P = this.ctrl; if (!P || !this.char || this.sat || !P.grounded) return;
    this.sat = new Sitter(this.char, s, placeOn(s, P.pos, [...(this.pets || []).map((q) => q.mind), ...(this.app.together?.sitting() || [])]), P.pos, P.yaw, this.sword); P.vel.set(0, 0, 0); P.pos.set(this.sat.place.x, s.y, this.sat.place.z);
    if (s.soft) { this.camYaw = s.ry + Math.PI + 0.35; this.camPitch = 0.12; } // (the sofas look out at the stars)
    this.near = null; this.$prompt.hidden = this.$also.hidden = true; this.syncButtons();
  }
  standUp(now = false) {
    const s = this.sat; if (!s) return; if (!now) { s.stand(); return; }
    this.sat = null; s.sword?.sitWith(0, !!s.seat.soft); s.ch.onPose = s.was || null; this.ctrl?.spawn(s.from, s.ch.root.rotation.y); this.syncButtons();
  }

  act(a, it) {
    if (this.ui.act(a, it)) return;
    if (a === 'tutorial') this.tutorial.restart();
    else if (a === 'settings') { const H = this.app.hud; if (H.panel) H.close(); else H.open('settings'); }
    else if (a === 'vend') this.app.hud.open('vend:' + it.arg); // (eden/machines.js)
    else if (a === 'wardrobe') this.openWardrobe();
    else if (a === 'missions') this.app.missions.open();
    else if (a === 'friends') this.app.together.open();
    else if (a === 'sim') this.fade(() => this.go(this.sim));
    else if (a === 'deck') this.fade(() => this.go(this.deck));
    else if (a === 'exit') this.fade(() => this.app.setMode('local'));
    else if (a === 'deckmap') this.ui.show('map');
    else if (a === 'drop') { if (this.helm) this.setHelm(false); this.ui.quickDrop(); }
    else if (a === 'mech') this.fade(() => this.startMech());
    else if (a === 'leaveMech') this.fade(() => this.stopMech(true));
    else if (a === 'spar') { if (this.arena && !this.arena.fighting && this.mech?.alive) this.arena.start(); }
    else if (a === 'helm') { if (this.sat) this.standUp(); else if (this.astride) this.getOff(); else this.setHelm(!this.helm); }
    else if (a === 'portal') this.openPortal();
    else if (a === 'offline') this.app.hud?.toast('This gate is offline · that area has not been simulated yet', 'bad');
  }

  fade(fn) {
    this.$fade.classList.add('on');
    setTimeout(() => { fn(); setTimeout(() => this.$fade.classList.remove('on'), 60); }, 260);
  }

  // ---------------- HUD (own overlay; the pilot HUD is hidden in this mode) ----------------
  buildHud() {
    const el = document.createElement('div');
    el.className = 'ship-hud'; el.hidden = true;
    el.innerHTML = `
      <div class="sh-title"></div>
      <div class="sh-btns"><div class="sh-drop" hidden><button class="sh-drop-go" data-act="drop"><i>⤓</i><span><b>DROP TO EARTH</b><small></small></span><kbd>T</kbd></button><button class="sh-drop-more" data-act="nav" title="Pick another destination at the navigation table">⋯</button></div><button class="sh-btn" data-act="leaveMech" hidden>⏏ LEAVE MECH <kbd>X</kbd></button><button class="sh-btn" data-act="tutorial" hidden>↻ TUTORIAL</button><button class="sh-btn" data-act="portal" hidden>◎ PLACES</button><button class="sh-btn sim-set" data-act="settings" hidden aria-label="Settings">⚙</button><button class="sh-btn" data-act="deckmap" hidden>⌗ DECK MAP <kbd>M</kbd></button><button class="sh-btn" data-act="friends">⚇ FRIENDS</button><button class="sh-btn" data-act="deck" hidden>⟲ EXIT SIM</button><button class="sh-btn" data-act="helm" hidden>STAND UP <kbd>E</kbd></button><button class="sh-btn spar" data-act="spar" hidden>⚔ START SPARRING <kbd>Enter</kbd></button></div>
      <div class="sh-help"></div>
      <button class="sh-prompt" hidden></button><button class="sh-prompt sh-also" hidden></button>
      <div class="sh-load" hidden></div>
      <div class="sh-fade"></div>
      <div class="sh-impact"></div>
      <div class="sh-meters"><div class="sh-stam"><i></i></div><div class="sh-charge"><b></b><b></b><b></b></div></div>
      <div class="sh-ward" hidden><div class="sh-card-wrap"><h3>WARDROBE</h3>
        <div class="sh-class"><div class="sh-sec">CLASS</div><div class="sh-cards sh-classes"></div></div>
        <div class="sh-sec">CHARACTER</div><div class="sh-cards sh-chars"></div>
        <div class="sh-look"><div class="sh-sec">OUTFIT</div><div class="sh-cards sh-outfits"></div>
        <details class="sh-more"><summary>BORROW AN OUTFIT</summary><div class="sh-cards sh-borrow"></div></details>
        <details class="sh-more"><summary>HAIR · YOURS OR ANOTHER'S</summary><div class="sh-cards sh-hairs"></div></details>
        <div class="sh-sec">COLOURS</div>
        <div class="sh-crow"><span>OUTFIT</span><div class="sh-sw" data-k="cloth"></div></div>
        <div class="sh-crow"><span>HAIR</span><div class="sh-sw" data-k="hair"></div></div>
        <div class="sh-crow"><span>EYES</span><div class="sh-sw" data-k="eyes"></div></div>
        <div class="sh-crow"><span>SKIN</span><div class="sh-sw" data-k="skin"></div></div>
        <div class="sh-sec">BODY</div>
        <label class="sh-slider"><span>HEIGHT</span><input type="range" data-k="height" min="0.9" max="1.1" step="0.01"><b></b></label>
        <label class="sh-slider"><span>BUILD</span><input type="range" data-k="build" min="0.88" max="1.14" step="0.01"><b></b></label>
        <div class="sh-sec">ACCESSORIES</div>
        ${Object.entries(ACCESSORIES).map(([slot, items]) => `<div class="sh-crow"><span>${slot.toUpperCase()}</span><div class="sh-acc" data-slot="${slot}"><button data-id="">None</button>${items.map(([id, n]) => `<button data-id="${id}">${n}</button>`).join('')}</div></div>`).join('')}
        <div class="sh-crow"><span>COLOUR</span><div class="sh-sw" data-k="accCol"></div></div>
        <button class="sh-reset">RESET THIS LOOK</button></div>
        <div class="sh-made" hidden><button class="sh-edit">CHANGE THIS CHARACTER</button></div>
        <div class="sh-mechnote" hidden>Mechs are piloted in the training sim's mech yard, and on the surface of other worlds.</div>
        <button class="sh-close">DONE</button></div></div>
      <div class="sh-portal" hidden><div class="sh-card-wrap"><h3>PLACES</h3>
        <div class="sh-sec">SIMULATED AREAS · CHOOSE WHERE TO ARRIVE</div><div class="sh-dests"></div>
        <button class="sh-close sh-pclose">CLOSE</button></div></div>`;
    document.body.appendChild(el);
    this.hud = el;
    this.$title = el.querySelector('.sh-title');
    this.$help = el.querySelector('.sh-help');
    this.$prompt = el.querySelector('.sh-prompt'); this.$also = el.querySelector('.sh-also');
    this.$load = el.querySelector('.sh-load');
    this.$fade = el.querySelector('.sh-fade');
    this.$ward = el.querySelector('.sh-ward');
    this.$portal = el.querySelector('.sh-portal');
    this.$portal.addEventListener('click', (e) => {
      const b = e.target.closest('.sh-spot');
      if (b) this.travel(b.dataset.area, +b.dataset.i);
      else if (e.target.closest('.sh-pclose') || e.target === this.$portal) this.closePortal();
    });
    addEventListener('keydown', (e) => { if (e.code === 'Escape' && !this.$portal.hidden) this.closePortal(); });
    this.$btns = el.querySelector('.sh-btns');
    this.$impact = el.querySelector('.sh-impact');
    this.$stam = el.querySelector('.sh-stam'); this.$stamBar = el.querySelector('.sh-stam i');
    this.$charge = el.querySelector('.sh-charge');
    this.gunView = new GunView();
    this.simHud = new SimHud(el); this.simEvents = [];
    this.tutorial = new KitTutorial(el, el.querySelector('[data-act="tutorial"]'));
    const chars = () => { el.querySelector('.sh-chars').innerHTML = `<button class="sh-card sh-new" data-id="new"><i>+</i><b>Make your own</b><small>Face, hair, clothes, gear</small></button>` + [...CHARACTERS.filter((c) => c.made), ...CHARACTERS.filter((c) => !c.made)].map((c) => `
      <button class="sh-card" data-id="${c.id}"><img src="${picOf(c.thumb)}" alt=""><b>${c.name}</b><small>${c.blurb}</small></button>`).join('') + FRAMES.map((f) => `
      <button class="sh-card mech" data-id="mech:${f.id}"><div class="sh-mech-pic"><span>${f.name}</span></div><b>${f.name}</b><small>${f.blurb} · mech</small></button>`).join(''); };
    chars(); mine.on.add(chars);
    el.querySelector('.sh-classes').innerHTML = CLASSES.map((c) => `<button class="sh-card" data-id="${c.id}"><b>${c.name}</b><em>${c.arms}</em><small>${c.text}</small></button>`).join('');
    el.querySelector('.sh-classes').addEventListener('click', (e) => {
      const b = e.target.closest('.sh-card');
      if (!b || !this.wardSel) return;
      setClass(this.wardSel, b.dataset.id);
      if (this.char?.def.id === this.wardSel) this.rearm();
      this.renderWardrobe();
    });
    // colour rows: preset swatches, then any colour at all
    const SW = { cloth: SWATCHES, hair: SWATCHES, eyes: EYE_SWATCHES, skin: SKIN_SWATCHES, accCol: SWATCHES };
    el.querySelectorAll('.sh-sw').forEach((d) => (d.innerHTML = SW[d.dataset.k].map((h) => `<button class="sw${h ? '' : ' orig'}" data-c="${h || ''}" style="${h ? `background:${h}` : ''}" title="${h || 'Original'}"></button>`).join('')
      + '<label class="sw pick" title="Any colour"><input type="color"></label>'));
    const borrow = [];
    for (const c of CHARACTERS.filter((x) => !x.made)) for (const o of c.outfits) borrow.push(`<button class="sh-card sm" data-id="${c.id}/${o.id}" data-char="${c.id}"><img src="/characters/${o.thumb}" alt="" loading="lazy"><b>${c.name}</b><small>${o.name}</small></button>`);
    el.querySelector('.sh-borrow').innerHTML = borrow.join('');
    el.querySelector('.sh-hairs').innerHTML = CHARACTERS.filter((c) => !c.made).map((c) => `<button class="sh-card sm" data-id="${c.id}"><img src="/characters/${c.thumb}" alt="" loading="lazy"><b>${c.name}</b></button>`).join('');
    el.querySelector('.sh-chars').addEventListener('click', (e) => {
      const b = e.target.closest('.sh-card');
      if (!b) return;
      if (b.dataset.id === 'new') { this.openCreator(); return; }
      if (b.dataset.id.startsWith('mech:')) {
        const id = b.dataset.id.slice(5), f = FRAMES.find((x) => x.id === id);
        this.simMech = true; store.set(MECH_KEY, '1');
        // the frame is yours everywhere: the sim's mech yard and the surface of other worlds
        saveFrame(id);
        this.mech?.setFrame(id);
        this.app.surfaceView?.pilot?.setFrame(id);
        this.app.hud?.toast(`You'll pilot the ${f.name} in the training sim · or board it at the MECH BAY there`, 'good');
      } else {
        this.simMech = false; store.set(MECH_KEY, '0');
        this.wardSel = b.dataset.id;
        store.set(CHAR_KEY, b.dataset.id); // (only a pick is kept: until then you're the roster's first, Kuro)
        this.ensureChar(b.dataset.id);
      }
      this.renderWardrobe();
    });
    // what's chosen here is saved per character and applied at once: outfit and hair reload the model, the rest is live
    const edit = (fn, reload = false) => {
      if (!this.wardSel) return;
      fn(this.look(this.wardSel)); this.saveLooks();
      if (reload) this.ensureChar(this.wardSel);
      else if (this.char?.def.id === this.wardSel) this.char.applyLook(this.look(this.wardSel));
      this.renderWardrobe();
    };
    for (const sel of ['.sh-outfits', '.sh-borrow']) el.querySelector(sel).addEventListener('click', (e) => {
      const b = e.target.closest('.sh-card');
      if (b) edit((L) => { L.outfit = b.dataset.char === this.wardSel ? b.dataset.id.split('/')[1] : b.dataset.id; }, true);
    });
    el.querySelector('.sh-hairs').addEventListener('click', (e) => {
      const b = e.target.closest('.sh-card');
      if (b) edit((L) => { L.hairFrom = b.dataset.id === this.wardSel ? null : b.dataset.id; }, true);
    });
    el.querySelectorAll('.sh-sw').forEach((d) => {
      d.addEventListener('click', (e) => {
        const b = e.target.closest('button.sw');
        if (b) edit((L) => { L[d.dataset.k] = b.dataset.c || null; });
      });
      d.querySelector('input').addEventListener('input', (e) => edit((L) => { L[d.dataset.k] = e.target.value; }));
    });
    el.querySelectorAll('.sh-slider input').forEach((r) => r.addEventListener('input', () => edit((L) => {
      L[r.dataset.k] = +r.value;
      if (this.ctrl && this.char?.def.id === this.wardSel) this.ctrl.H = Math.max(1.2, this.char.baseHeight * (L.height || 1) * 0.95);
    })));
    el.querySelectorAll('.sh-acc').forEach((d) => d.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b) edit((L) => { L.acc = { ...L.acc, [d.dataset.slot]: b.dataset.id || null }; });
    }));
    el.querySelector('.sh-edit').addEventListener('click', () => this.openCreator(this.wardSel));
    el.querySelector('.sh-reset').addEventListener('click', () => edit((L) => {
      for (const k of Object.keys(L)) L[k] = null;
    }, true));
    el.querySelector('.sh-ward .sh-close').addEventListener('click', () => this.closeWardrobe());
    this.$prompt.addEventListener('click', () => { if (this.near) this.act(this.near.act, this.near); });
    this.$btns.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b) this.act(b.dataset.act); });
    // (some things can be done two ways: the second on F)
    const also = () => { const a = !this.$also.hidden && this.near?.also; if (a) { this.act(a.act, a); this.nearText = null; } }; this.$also.addEventListener('click', also);
    addEventListener('keydown', (e) => { if (e.code === 'KeyF' && !e.repeat && this.app.mode === 'ship' && !this.uiOpen && !this.$prompt.hidden && !e.target.closest?.('input,textarea')) also(); });
    // X leaves the mech (E is the mech's dodge)
    addEventListener('keydown', (e) => { if (e.code === 'KeyX' && !e.repeat && this.mechActive && this.app.mode === 'ship') this.act('leaveMech'); });
    // T: drop to Earth from anywhere on the deck
    addEventListener('keydown', (e) => {
      if (e.code !== 'KeyT' || e.repeat || this.app.mode !== 'ship' || e.target.closest?.('input,textarea')) return;
      if (this.area !== this.deck || this.mechActive || this.uiOpen || document.body.classList.contains('title-on')) return;
      this.act('drop');
    });
  }
  syncButtons() {
    if (!this.$btns) return;
    const inSim = this.area !== this.deck;
    this.$btns.querySelector('[data-act="leaveMech"]').hidden = !this.mechActive;
    this.$btns.querySelector('[data-act="deck"]').hidden = !inSim;
    this.$btns.querySelector('[data-act="portal"]').hidden = !inSim || this.mechActive;
    this.$btns.querySelector('[data-act="settings"]').hidden = this.area !== this.sim;
    if (this.area !== this.sim) { this.tutorial.update(null); this.simEvents.length = 0; }
    this.$btns.querySelector('[data-act="deckmap"]').hidden = this.area !== this.deck || this.mechActive || this.helm;
    const drop = this.$btns.querySelector('.sh-drop');
    drop.hidden = this.area !== this.deck || this.mechActive;
    if (!drop.hidden && this.ui) { const t = this.ui.dropTarget(); drop.querySelector('small').textContent = `${t.d.name} · ${t.o?.label?.split(' · ')[0] || 'On foot'}`; }
    { const b = this.$btns.querySelector('[data-act="helm"]'); b.hidden = !this.helm && !this.astride && !this.sat; b.firstChild.textContent = this.astride ? 'GET OFF ' : 'STAND UP '; }
    this.$btns.querySelector('[data-act="spar"]').hidden = !this.mechActive || !!this.arena?.fighting;
    this.$help.hidden = this.mechActive;             // the arena HUD shows the mech's controls
    this.$help.textContent = this.mechActive
      ? 'WASD move · Space jump/fly · click attack · wheel swap · gun: right-click aims · E dash · F/right-click block · B awaken · Q ultimate · X leave'
      : this.helm ? 'Drag to look around · E to stand up'
      : this.area === this.deck ? 'WASD move · Shift sprint · Space jump · drag to look · E interact · M deck map'
      : this.sg && this.area === this.sg ? 'WASD move · Shift sprint · Space jump (again in the air) · climb any wall · drag to look · E interact · ◎ portals'
      : this.area === this.sim ? 'Click attack · right-click block, or aim a gun · L launcher · Shift sprint · Space jump, wall kick'
      : 'WASD move · Shift sprint · Space jump (again in the air) · drag to look · E interact';
    if (this.astride) this.$help.textContent = 'Drag to look round · E to get off';
    if (this.sat) this.$help.textContent = 'Drag to look round · move or E to stand up';
    if (this.helm || this.mechActive || this.astride || this.sat) { this.near = null; this.$prompt.hidden = this.$also.hidden = true; }
  }
  openWardrobe() {
    this.$ward.hidden = false;
    this.wardSel = this.char?.def.id || CHARACTERS[0].id;
    // step onto the pedestal, facing the camera, for a preview beside the panel
    if (this.ctrl && this.area === this.deck) { this.ctrl.spawn(this.pedestal, Math.PI / 2); this.snapCam = true; }
    this.renderWardrobe();
  }
  // the character creator (ui/creator): over everything, the ship standing still behind it. Whoever is saved there is who you are
  // then: what comes next. A new player who leaves without a character is asked who they are (ui/firstPick.js) before that
  openCreator(id = null, given = null, then = null) {
    const closed = () => { if (undecided()) firstPick.open({ play: async (now) => { await this.playAs(now); then?.(); }, make: () => this.openCreator(null, null, then) }); else then?.(); };
    creator.open(this.app, { id, given, closed, saved: (now) => { decided(); this.simMech = false; store.set(MECH_KEY, '0'); store.set(CHAR_KEY, now); this.wardSel = now; this.ensureChar(now); this.renderWardrobe(); },
      dropped: (was) => { if (store.get(CHAR_KEY) === was) { store.set(CHAR_KEY, CHARACTERS[0].id); this.wardSel = CHARACTERS[0].id; this.ensureChar(CHARACTERS[0].id); } this.renderWardrobe(); } });
  }
  // to be somebody else from here on. Done once they are there (or cannot be had)
  async playAs(id) {
    this.simMech = false; store.set(MECH_KEY, '0'); store.set(CHAR_KEY, id); this.wardSel = id; this.ensureChar(id);
    for (let i = 0; i < 200 && this.loading; i++) await new Promise((k) => setTimeout(k, 100));
  }
  closeWardrobe() {
    if (this.$ward.hidden) return;
    this.$ward.hidden = true;
    this.camYaw = Math.PI / 2; this.camPitch = 0.22; this.snapCam = true;
  }
  renderWardrobe() {
    const W = this.$ward, mech = this.simMech;
    W.querySelectorAll('.sh-chars .sh-card').forEach((b) => b.classList.toggle('on', mech ? b.dataset.id === 'mech:' + loadFrame() : b.dataset.id === this.wardSel));
    const made = !mech && !!mine.find(this.wardSel); // (one of the player's own is changed in the creator)
    W.querySelector('.sh-class').hidden = mech; W.querySelector('.sh-look').hidden = mech || made; W.querySelector('.sh-made').hidden = !made;
    W.querySelectorAll('.sh-classes .sh-card').forEach((b) => b.classList.toggle('on', b.dataset.id === classOf(this.wardSel).id));
    W.querySelector('.sh-mechnote').hidden = !mech;
    if (mech || made) return;
    const def = CHARACTERS.find((c) => c.id === this.wardSel) || CHARACTERS[0], look = this.look(def.id);
    const { outfit, from } = resolveOutfit(def, look.outfit);
    W.querySelector('.sh-outfits').innerHTML = def.outfits.map((o) => `
      <button class="sh-card sm${!from && o.id === outfit.id ? ' on' : ''}" data-id="${def.id}/${o.id}" data-char="${def.id}"><img src="/characters/${o.thumb}" alt=""><b>${o.name}</b></button>`).join('');
    W.querySelectorAll('.sh-borrow .sh-card').forEach((b) => { b.hidden = b.dataset.char === def.id; b.classList.toggle('on', !!from && b.dataset.id === `${from.id}/${outfit.id}`); });
    const hairFrom = look.hairFrom || def.id;
    W.querySelectorAll('.sh-hairs .sh-card').forEach((b) => b.classList.toggle('on', b.dataset.id === hairFrom));
    const can = this.char?.def.id === def.id ? this.char.colourable() : null;
    for (const d of W.querySelectorAll('.sh-sw')) {
      if (d.dataset.k !== 'accCol') d.closest('.sh-crow').hidden = !!can && !can.has(d.dataset.k);
      const v = look[d.dataset.k] || '';
      let hit = false;
      d.querySelectorAll('button.sw').forEach((b) => { const on = b.dataset.c === v; hit ||= on; b.classList.toggle('on', on); });
      const pick = d.querySelector('.pick');
      pick.classList.toggle('on', !hit);
      pick.style.background = !hit && v ? v : '';
      if (v) pick.querySelector('input').value = v;
    }
    for (const r of W.querySelectorAll('.sh-slider input')) {
      r.value = look[r.dataset.k] || 1;
      r.nextElementSibling.textContent = `${Math.round((look[r.dataset.k] || 1) * 100)}%`;
    }
    for (const d of W.querySelectorAll('.sh-acc')) {
      const v = look.acc?.[d.dataset.slot] || '';
      d.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.id === v));
    }
  }

  // ---------------- the view out of the windows ----------------
  renderSpace() {
    const lv = this.app.localView, r = this.app.renderer;
    if (lv.mode !== 'base' || !lv.planet) return;
    r.getDrawingBufferSize(_size);
    const w = Math.max(2, Math.round(_size.x * 0.5)), h = Math.max(2, Math.round(_size.y * 0.5));
    if (this.spaceRT.width !== w || this.spaceRT.height !== h) this.spaceRT.setSize(w, h);
    this.windowMat.uniforms.res.value.copy(_size);
    // station frame -> space. The station flies tilted so the planet hangs low in the big windows: the deck's
    // NADIR direction (down, out through the hangar glass and the command deck's front) points at the planet's
    // centre, and the frame's roll about that axis is pinned to the Sun.
    const A = _v.copy(lv.planet.position).normalize();
    const B = _v2.crossVectors(A, Math.abs(A.dot(lv.sunDir)) < 0.95 ? lv.sunDir : _v3.set(0, 0, 1)).normalize();
    const C = _v3.crossVectors(A, B);
    _m.makeBasis(A, B, C).multiply(DECK_FRAME_INV);
    _q.setFromRotationMatrix(_m);
    const sc = this.spaceCam;
    sc.quaternion.copy(_q).multiply(this.camera.quaternion);
    sc.position.copy(A).multiplyScalar(-26);
    sc.fov = this.camera.fov; sc.aspect = this.camera.aspect; sc.updateProjectionMatrix();
    sc.updateMatrixWorld();
    lv.sky.position.copy(sc.position);
    const prev = r.getRenderTarget();
    r.setRenderTarget(this.spaceRT);
    r.render(lv.scene, sc);
    r.setRenderTarget(prev);
  }

  // ---------------- per frame ----------------
  update(dt, input) {
    this.time += dt;
    const calm = this.area === this.sim && !this.mechActive ? Math.min(this.sword?.arts?.calm ?? 1, this.sword?.temporal?.calm ?? 1) : 1; // (a sniper's held breath slows all but you)
    this.slideT = (this.slideT || 0) + dt * calm;
    this.area.tick?.(dt, this);
    if (this.area === this.sim) standIns(this.sim.scene, this.simLamps, (this.lampList ||= []));
    const I = input.sample(dt);
    if (this.uiOpen) { I.move.x = I.move.y = 0; I.jump = false; I.dodge = 0; I.attack = I.heavy = I.swap = I.rage = I.spin = I.launch = 0; I.attackHold = I.guard = false; }
    // the kit in play (mech, or a character in the sim): the wheel swaps weapons; with the shotgun out the right
    // button looks down the sights instead of blocking, and the mouse is captured to aim
    const kit = this.app.mode !== 'ship' || this.uiOpen ? null : this.mechActive ? this.mech.kit : this.area === this.sim && !this.helm ? this.sword?.kit : null;
    let ads = false;
    if (kit) {
      if (I.wheel && !(kit.gun && kit.scope && I.rmb)) { I.swap = (I.swap || 0) + 1; I.zoom = 1; } // (through a scope the wheel is its zoom)
    }
    ads = this.gunView.aiming(I, kit?.gun ? kit : null);
    input.setAim?.(!!kit?.gun);
    const body = this.mechActive ? this.mech : this.ctrl;
    const adsK = this.gunView.update(dt, !!kit?.gun, ads, { lookX: I.lookX, lookY: I.lookY, kit, on: this.mechActive ? this.mech.aimOn : this.sword?.aimOn,
      speed: body ? Math.hypot(body.vel.x, body.vel.z) / (this.mechActive ? MECH_S * 4 : 4) : 0 }), sens = this.gunView.sens(kit);
    this.gunView.begin(this.camera);
    this.camYaw -= I.lookX * 0.006 * sens;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + I.lookY * 0.004 * sens, kit?.gun ? -1.1 : -0.6, 1.2);
    if (this.mechActive) this.mechDist = THREE.MathUtils.clamp(this.mechDist * I.zoom, 10, 45);
    else this.camDist = THREE.MathUtils.clamp(this.camDist * I.zoom, 1.8, 9);
    this.ui.update(dt);

    if (this.area === this.sim) { this.updateDummies(dt); this.simFx.update(dt); }
    if (this.mechActive) { this.updateMech(dt, I, adsK); return; }
    if (this.onTrack) { this.track.update(dt, I, this.camera); return; }

    const P = this.ctrl;
    if (!P) {
      const { pos: p, yaw: y } = this.area.spawn; this.camera.position.set(p.x - Math.sin(y) * 4, p.y + 2, p.z - Math.cos(y) * 4); this.camera.lookAt(p.x, p.y + 1.4, p.z);
      if (this.area === this.deck) { this.app.localView.tickWorld(dt); this.camera.updateMatrixWorld(); this.renderSpace(); }
      return;
    }

    if (this.helm) {
      if (I.dodge) this.setHelm(false);
      this.char.update(dt);
      const dir = _v2.set(Math.sin(this.camYaw) * Math.cos(this.camPitch), Math.sin(this.camPitch), Math.cos(this.camYaw) * Math.cos(this.camPitch));
      this.camera.position.copy(this.seat || this.helmSeat);
      this.camera.lookAt(_v.copy(this.camera.position).sub(dir));
    } else if (this.sat) {
      const s = this.sat; if (I.dodge || I.jump || Math.hypot(I.move.x, I.move.y) > 0.35) s.stand();
      if (s.update(dt)) this.standUp(true);
      const h = s.ch.root.position; this.camDist = THREE.MathUtils.clamp(this.camDist, 1.6, 7.5); this.chaseCam(dt, _v.set(h.x, s.from.y + this.char.height * (0.88 - 0.16 * s.k), h.z), this.camDist, true);
    } else if (this.astride) {
      if (I.dodge) this.getOff();
      else { this.char.update(dt); this.camDist = THREE.MathUtils.clamp(this.camDist, 2.2, 7.5); this.chaseCam(dt, _v.copy(this.astride.at).setY(this.astride.on ? 1.15 : 0.95), this.camDist, false); }
    } else {
      // interaction prompt first: E interacts when something is in reach, otherwise it's the dodge
      let near = null;
      if (!this.uiOpen) for (const it of this.area.interact) if (_v.copy(it.pos).setY(P.pos.y).distanceTo(P.pos) < it.r && Math.abs(P.pos.y - it.pos.y) < 2) near = it;
      // (a station's text can be live: a bed's growth, the lab's progress)
      const txt = near ? (typeof near.text === 'function' ? near.text() : near.text) : '';
      if (near !== this.near || txt !== this.nearText) {
        this.near = near; this.nearText = txt; if (near?.act !== 'vend' && this.app.hud.panel?.startsWith('vend')) this.app.hud.close(); // (you walked off)
        this.$prompt.hidden = !near; this.$also.hidden = !near?.also; if (near?.also) this.$also.innerHTML = `${isTouch() ? '' : '<kbd>F</kbd> '}${near.also.text()}`;
        if (near) this.$prompt.innerHTML = `${isTouch() ? '' : '<kbd>E</kbd> '}${txt}`;
      }
      if (near && I.dodge) { this.act(near.act, near); I.dodge = 0; }
      // the katana: drawn in the sim, sheathed on the deck. Its hitstop slows the whole body for a beat
      if (this.sword) this.sword.camYaw = this.camYaw;
      const fighting = this.area === this.sim && !this.uiOpen;
      if (this.sword) { this.sword.aim = this.gunView.ray(); this.sword.cam = this.camera; this.sword.ads = this.gunView.adsK > 0.05; this.sword.world = this.simWorld ||= worldOfBoxes(this.sim.boxes); this.sword.onFire = () => this.gunView.fired(); this.sword.onGunHit = (k) => this.gunView.hit(k); this.sword.vm = this.gunView.vm; }
      const pdt = this.sword ? this.sword.update(dt, I, P, this.simTargets, fighting) : dt;
      // (the scabbard turns in behind the leg where a bench, a chair or a root is in its way)
      if (this.sword && this.area !== this.sim) { const near = this.area.boxes.filter((b) => b.max.y > P.pos.y + 0.05 && b.min.y < P.pos.y + 1.2 && b.min.x < P.pos.x + 1.3 && b.max.x > P.pos.x - 1.3 && b.min.z < P.pos.z + 1.3 && b.max.z > P.pos.z - 1.3); this.sword.foldScabbard(dt, (x, y, z) => near.some((b) => x > b.min.x - 0.03 && x < b.max.x + 0.03 && y > b.min.y && y < b.max.y + 0.03 && z > b.min.z - 0.03 && z < b.max.z + 0.03) || (rootTop(x, z) ?? -99) > y); }
      if (this.sword && this.area === this.sim) this.bots.update(pdt * calm, P, this.sword, fighting);
      P.pace(this.area === this.sim ? SWIFT : null); // (Eden is for walking about)
      P.update(pdt, I, { boxes: this.area.boxes, camYaw: this.camYaw, killY: this.area.killY, spawn: this.area.spawn, water: this.area.water, slope: this.area.slope, within: this.area.within });
      this.updateMeters(P);
      if (!this.$ward.hidden && this.area === this.deck) {
        // wardrobe preview: face-on, framed to the left of the panel
        this.camYaw = Math.PI / 2; this.camPitch = 0.1;
        const head = _v.copy(P.pos).add(_v2.set(0, P.H * 0.62, 0));
        head.addScaledVector(_v3.set(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw)), innerWidth > 700 ? 0.75 : 0);
        this.chaseCam(dt, head, 3.4, true);
      } else {
        this.chaseCam(dt, _v.copy(P.pos).add(_v2.set(0, P.H * 0.88, 0)), this.camDist, true);
        // gun mode: over the shoulder, and into the eyes while aim is held
        this.gunView.apply(this.camera, _v.copy(P.pos).add(_v2.set(0, P.H * 0.9, 0)), 0.55);
        this.char.root.visible = adsK < 0.6;
      }
      // wall-run camera: tilt the horizon away from the wall, widen the lens with speed
      const wr = P.state === 'wallrun';
      this.camRoll = (this.camRoll || 0) + ((wr ? -0.09 * (P.wallSide || 1) : 0) - (this.camRoll || 0)) * Math.min(1, dt * 6);
      if (Math.abs(this.camRoll) > 1e-3) this.camera.rotateZ(this.camRoll);
      const hs = Math.hypot(P.vel.x, P.vel.z);
      const fovWant = THREE.MathUtils.lerp(this.area !== this.deck ? 60 + (wr ? 7 : THREE.MathUtils.clamp((hs - 6.5) * 1.2, 0, 4)) : 60, this.gunView.fov(kit), adsK);
      if (!this.navLook && !this.director && Math.abs(this.camera.fov - fovWant) > 0.05) { this.camera.fov += (fovWant - this.camera.fov) * Math.min(1, dt * (adsK > 0 ? 14 : 5)); this.camera.updateProjectionMatrix(); }
      const sk = this.sword?.shake || 0;
      if (sk > 0) { const k = sk * sk * 0.12; this.camera.position.x += (Math.random() - 0.5) * k; this.camera.position.y += (Math.random() - 0.5) * k; }
      if ((this.navOpen || this.dive) && this.area === this.deck) this.navCam(dt);
      else if (this.navLook) {
        this.navLook = this.navPos = null; this.navShift = this.navShiftY = 0;
        this.camera.clearViewOffset(); this.char.root.visible = !this.helm && !this.mechActive;
      }
    }

    if (this.char) { if (this.auraIn !== this.area.scene) { this.aura?.clear(); this.auraIn = this.area.scene; this.aura = new Aura(this.auraIn); } this.aura.update(dt, this.char.root, this.char.height); }
    const zone = this.area.zoneTitle ? this.area.zoneTitle(P.pos) : this.area.title;
    if (zone !== this.zone) { this.zone = zone; this.$title.textContent = `${this.baseName} · ${zone}`; }
    if (this.area === this.sim) this.simHud.update(`${this.baseName} · ${zone}`, placeAt(P.pos.x, P.pos.z)?.name || 'Open floor');
    const sun = this.area.sun;
    if (sun) { const o = this.area.sunOff || [30, 60, -20]; sun.position.set(P.pos.x + o[0], P.pos.y + o[1], P.pos.z + o[2]); sun.target.position.copy(P.pos); }
    else { this.app.localView.tickWorld(dt); this.camera.updateMatrixWorld(); this.renderSpace(); }
  }

  // at the navigation table: the camera rises and circles the hologram slowly; launching dives into it
  navCam(dt) {
    const T = this.navTable, C = this.camera;
    if (!T) return;
    this.navT = (this.navT || 0) + dt;
    // a phone held upright: a wider lens so the whole hologram fits the gap between the list and the card
    // (the observatory's table from over its own rail, close and wide: past that are treetops)
    const portrait = innerWidth < innerHeight, G = ROOM.garden.round, inG = Math.hypot(T.x - G.x, T.z - G.z) < G.r, a = Math.sin(this.navT * 0.12) * 0.05 + (inG ? Math.atan2(G.x - T.x, G.z - T.z) : T.from || 0), M = this.galaxy.view, base = this.galaxy.group.position.y + (portrait && this.galaxy.level === 'sol' ? 1.05 : 0), full = M.rad * (portrait ? 1.12 : 1), rad = inG ? Math.min(6, full) : full;
    // (as near as the map asks for: what it cannot step back it takes with a wider lens)
    const baseFov = 2 * Math.atan(Math.tan((portrait ? 78 : 56) * Math.PI / 360) * full / rad) * 180 / Math.PI;
    const want = _v.set(T.x + Math.sin(a) * rad, base + M.look + (M.y - M.look) * rad / full, T.z + Math.cos(a) * rad);
    const look = _v2.set(T.x, base + M.look, T.z);
    this.char.root.visible = false;
    // centre the hologram in the gap the table's UI leaves (between the mode column and the destination card)
    const L = document.querySelector('.evn-find')?.getBoundingClientRect(), R = document.querySelector('.evn-card')?.getBoundingClientRect();
    const D = document.querySelector('.evn-modes')?.getBoundingClientRect();
    let gapX = innerWidth / 2, gapY = innerHeight / 2;
    if (!this.dive && L && R) {
      if (R.left > L.right + 80) gapX = (L.right + R.left) / 2; // side by side: the gap between the columns
      else if (D && R.top > D.bottom + 80) gapY = (D.bottom + R.top) / 2; // stacked (phones): the gap between list and card
    }
    const k = Math.min(1, dt * 4);
    this.navShift = (this.navShift || 0) + (innerWidth / 2 - gapX - (this.navShift || 0)) * k;
    this.navShiftY = (this.navShiftY || 0) + (innerHeight / 2 - gapY - (this.navShiftY || 0)) * k;
    C.setViewOffset(innerWidth, innerHeight, this.navShift, this.navShiftY, innerWidth, innerHeight);
    if (this.dive) {
      this.dive.t += dt;
      const k = Math.min(1, this.dive.t / 1.6), e = k * k * (3 - 2 * k);
      want.lerp(_v3.set(T.x, 4.4, T.z + 0.2), e);
      look.set(T.x, 4.4, T.z);
      C.fov = baseFov + e * 35; C.updateProjectionMatrix();
    } else if (Math.abs(C.fov - baseFov) > 0.05) { C.fov += (baseFov - C.fov) * Math.min(1, dt * 3); C.updateProjectionMatrix(); }
    if (!this.navLook) { this.navLook = new THREE.Vector3(); C.getWorldDirection(this.navLook).multiplyScalar(6).add(C.position); }
    const f = this.dive ? 1 - Math.exp(-dt * 8) : 1 - Math.exp(-dt * 2.6);
    // (from where it was, not from where the camera behind your back has just put it)
    C.position.copy((this.navPos ||= C.position.clone()).lerp(want, f));
    this.navLook.lerp(look, f);
    C.lookAt(this.navLook); C.updateMatrixWorld(); this.ui.mapFrame(C);
  }

  updateMech(dt, I, adsK = 0) {
    const M = this.mech, ctx = this.mechCtx, A = this.arena;
    const fight = A.fighting || A.state === 'down';
    // inside a sparring round: 1 g plating, the holo wall, the projected enemies as the only targets
    ctx.g = fight ? ARENA.G : 9.81;
    ctx.targets = ctx.enemies = fight ? A.targets : this.dummies;
    ctx.bound = fight ? A.R - 1.5 : this.yard.R - 2;
    ctx.camYaw = this.camYaw;
    ctx.world = this.simWorld ||= worldOfBoxes(this.sim.boxes);
    ctx.ads = adsK > 0.05;
    ctx.aim = this.gunView.ray(); ctx.onFire = () => this.gunView.fired(); ctx.onGunHit = (k) => this.gunView.hit(k); M.vm = this.gunView.vm;
    M.fpsCam = adsK > 0.6 ? this.camera : null;
    if (I.arena && !A.fighting && M.alive) A.start();
    for (const d of this.dummies) d.group.visible = d.alive && !fight;
    M.update(dt, I, ctx);
    A.update(dt, dt);
    this.tutorial.update(A.fighting ? null : M.kit, !isTouch());
    const wasFighting = this.sparBtnState;
    if (wasFighting !== A.fighting) { this.sparBtnState = A.fighting; this.syncButtons(); }

    // lock-on: swing the camera behind you, facing the locked target (a drag overrides it for a moment)
    if (I.lookX) this.lockYawHold = 1.2;
    this.lockYawHold = Math.max(0, (this.lockYawHold || 0) - dt);
    const L = M.lock && M.lock.alive ? M.lock : null;
    if (L && this.lockYawHold <= 0 && M.alive) {
      const want = Math.atan2(M.pos.x - L.pos.x, M.pos.z - L.pos.z);
      this.camYaw += Math.atan2(Math.sin(want - this.camYaw), Math.cos(want - this.camYaw)) * Math.min(1, dt * 2.2);
    }
    const head = _v.copy(M.pos).add(_v2.set(0, 1.4 * MECH_S, 0));
    if (L) { head.x += (L.pos.x - M.pos.x) * 0.3; head.z += (L.pos.z - M.pos.z) * 0.3; head.y += THREE.MathUtils.clamp(L.pos.y - M.pos.y, -3, 6) * 0.3; }
    this.chaseCam(dt, head, this.mechDist * (fight ? 1.15 : 1), false);
    this.gunView.apply(this.camera, _v2.copy(M.pos).setY(M.pos.y + 1.72 * MECH_S), 2.6);
    this.yardSign.visible = false;
    A.clearPosts(this.camera.position, M.pos);
    M.body.root.visible = adsK < 0.6;
    // impact zoom on big hits, a wider lens while dashing
    this.fovKick = Math.max(0, (this.fovKick || 0) - dt * 3.5);
    const fov = THREE.MathUtils.lerp(60 - 7 * this.fovKick + (M.state === 'dodge' ? 5 : 0), ADS_FOV, adsK);
    if (Math.abs(this.camera.fov - fov) > 0.01) { this.camera.fov += (fov - this.camera.fov) * Math.min(1, dt * 18); this.camera.updateProjectionMatrix(); }
    if (M.shake > 0) { const k = M.shake * M.shake * 0.6; this.camera.position.x += (Math.random() - 0.5) * k; this.camera.position.y += (Math.random() - 0.5) * k; }
    if (this.zone !== 'MECH YARD') { this.zone = 'MECH YARD'; this.$title.textContent = `${this.baseName} · TRAINING SIM · MECH YARD`; }
    this.simHud.update(`${this.baseName} · TRAINING SIM`, 'Mech yard');
    this.sun.position.set(M.pos.x + 30, 80, M.pos.z - 20); this.sun.target.position.copy(M.pos);
  }

  updateDummies(dt) {
    for (const d of [...this.dummies, ...this.dojo]) {
      if (!d.alive) {
        if (this.time > d.respawnAt) { d.alive = true; d.hp = d.maxHp; d.group.visible = true; d.group.scale.setScalar(0.01); d.grow = 0; }
        continue;
      }
      if (d.grow !== undefined) { d.grow = Math.min(1, d.grow + dt * 2); d.group.scale.setScalar(Math.max(0.01, d.grow)); if (d.grow >= 1) delete d.grow; }
      if (d.slide) d.pos.z = d.slide.z + Math.sin(this.slideT * d.slide.k) * d.slide.w;
      if (d.wobble > 0) {
        d.wobble = Math.max(0, d.wobble - dt * 2.5);
        // rock away from the blow and spring back
        const k = Math.sin(this.time * 22) * 0.18 * d.wobble * d.wobble;
        d.group.rotation.x = Math.cos(d.wobbleDir || 0) * k; d.group.rotation.z = -Math.sin(d.wobbleDir || 0) * k;
      }
    }
  }

  // third-person camera around `head`, pulled in when something is between it and the character
  chaseCam(dt, head, distWant, collide) {
    if (this.director) { this.director(dt); return; } // (somebody else holds the camera: the start menu, ui/titleLive.js)
    const cp = this.camPitch;
    const want = _v2.set(Math.sin(this.camYaw) * Math.cos(cp), Math.sin(cp), Math.cos(this.camYaw) * Math.cos(cp));
    let dist = distWant;
    if (collide) {
      this.ray.set(head, want); this.ray.far = distWant;
      const hit = this.ray.intersectObjects(this.area.meshes, false)[0];
      if (hit) dist = Math.max(0.2, hit.distance - 0.25);
    }
    const target = want.multiplyScalar(dist).add(head);
    if (!collide) target.y = Math.max(target.y, 1.2);
    const W = this.area.water;                          // keep the lens above the surface
    if (W && target.y < W.y + 0.45 && W.contains(target.x, target.z)) target.y = W.y + 0.45;
    if (this.snapCam) { this.camera.position.copy(target); this.snapCam = false; }
    else this.camera.position.lerp(target, 1 - Math.exp(-14 * dt));
    this.camera.lookAt(head);
  }
}
