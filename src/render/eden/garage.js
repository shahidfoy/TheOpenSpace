import * as THREE from 'three';
import { Car, CARS } from '../drive/earthDrive.js';
import { setPose, clearPose } from '../chars/poses.js';
import { ownModel } from '../drive/vehicleModels.js';
import { ride, rides } from '../drive/ride.js';
import { makeFrame } from '../models.js';
import { paintSuit } from './suitPaint.js';
import { locker } from '../../sim/locker.js';
import { eden } from '../../sim/eden.js';
import { park, VEH_NAME, kindOf, SUIT_SKINS } from '../../data/vehicles.js';
import { label } from '../worlds/area.js';
import { lean } from '../lean.js';
import { Batch, armour, decorMats, extrude, inlay, line, shieldShape, turned } from './decor.js';
import { glowSprite } from './kit.js';

// THE GARAGE: every vehicle you own, in the hangar, painted as you painted it, each in a bay of its own round the ship's
// pad, and the flight suit in its cradle. Loaded one at a time while you are elsewhere aboard (on a phone, as you come near),
// and each shown only once the graphics chip has its shaders: made as you ran in at the door, they
// stopped the game for seconds. Walk up to one to look it over: its paint, its glow, its wrap, whether you take it down with you; and get on, to see yourself on it.

// where the bays are: [x, z, which way the nose points, for what]
const BAYS = [
  [-6.4, 22.4, 0, 'bike'], [-9.2, 22.4, 0, 'bike'], [-12.3, 36.4, Math.PI / 2, 'car'], [-12.3, 43.6, Math.PI / 2, 'car'], [12.3, 36.4, -Math.PI / 2, 'car'], [12.3, 43.6, -Math.PI / 2, 'car'],
  [-11.2, 56.2, 0.5, 'car'], [11.2, 56.2, -0.5, 'car'], [-6.6, 56.8, 0.25, 'car'], [6.6, 56.8, -0.25, 'car'],
];
const SUIT = [7.4, 22.6];
const E = (view) => view.app.state.earth || { cars: [] };

// somebody on a bike or a boat, or at the wheel of a car: their pose and place are the street's own (earthDrive.js enter).
// → a function that takes them off again, back into the scene
export function seat(car, ch, S) {
  const sp = car.spec, on = sp.bike || sp.ride;
  if (rides(car.type)) ride(car, ch);
  else if (on) {
    car.group.add(ch.root); ch.root.position.set(0, sp.stand ? sp.seat : sp.seat - ch.height * 0.5, sp.riderZ ?? 0.12); ch.root.rotation.set(0, Math.PI, 0); ch.root.visible = true; setPose(ch, sp.pose);
  } else { car.setDriver(ch.def?.id || 'emo'); ch.root.visible = false; }
  return () => { if (on) { clearPose(ch); S.add(ch.root); ch.root.rotation.set(0, 0, 0); } else car.setDriver(null); ch.root.visible = true; };
}

export function buildGarage(A, view, ctx) {
  const D = decorMats(), S = A.scene, B = new Batch(), G = new THREE.Group(), most = lean() ? 5 : BAYS.length; S.add(G);
  const bays = BAYS.map(([x, z, ry, kind], i) => {
    const w = kind === 'bike' ? 1.5 : 2.7, d = kind === 'bike' ? 2.7 : 5.4, b = B.at(x, 0, z, ry), c = 0.5;
    const P = [[-w / 2 + c, -d / 2], [w / 2 - c, -d / 2], [w / 2, -d / 2 + c], [w / 2, d / 2 - c], [w / 2 - c, d / 2], [-w / 2 + c, d / 2], [-w / 2, d / 2 - c], [-w / 2, -d / 2 + c], [-w / 2 + c, -d / 2]];
    const plate = extrude(new THREE.Shape(P.slice(0, -1).map(([a, q]) => new THREE.Vector2(a, q))), 0.05, 0.015); plate.rotateX(-Math.PI / 2); b.add(D.dark, plate, 0, 0.0, 0);
    inlay(b, D.gold, P, 0.05, 0.03); inlay(b, D.amber, P.map(([a, q]) => [a * 0.9, q * 0.95]), 0.025, 0.03);
    for (const s of [-1, 1]) b.add(D.gun, new THREE.BoxGeometry(0.16, 0.012, d * 0.62), s * w * 0.27, 0.03, 0);
    // a post at the nose: whose it is, on a lit plate
    b.add(D.gun, turned([[0.16, 0], [0.13, 0.05], [0.035, 0.1], [0.03, 0.9]], 12), w / 2 + 0.2, 0, d / 2 - 0.3).add(D.gold, extrude(shieldShape(0.5, 0.34), 0.04, 0.012), w / 2 + 0.2, 1.0, d / 2 - 0.3, { rx: -0.5 }).add(D.amber, new THREE.PlaneGeometry(0.26, 0.05), w / 2 + 0.2, 1.01, d / 2 - 0.27, { rx: -0.5 });
    const bay = { i, x, z, ry, w, d, kind, type: null, car: null, sign: null, boxes: [] };
    // (its length along the deck's own axes, roughly: enough for something to walk round)
    const sx = Math.abs(Math.sin(ry)), cx = Math.abs(Math.cos(ry)); bay.hx = (w * cx + d * sx) / 2 - 0.35; bay.hz = (w * sx + d * cx) / 2 - 0.35;
    bay.spot = { pos: new THREE.Vector3(x, 0, z), r: Math.max(bay.hx, bay.hz) + 1.2, act: 'garage', get arg() { return bay.type || 'list'; }, text: () => (bay.type ? `${VEH_NAME[bay.type] || bay.type} · look it over, get on, paint it` : 'Empty bay · choose something for it') };
    A.interact.push(bay.spot); return bay;
  });
  // the suit's cradle
  const cr = B.at(SUIT[0], 0, SUIT[1]);
  cr.add(D.dark, turned([[1.05, 0], [1.0, 0.12], [0.8, 0.18], [0, 0.18]], 40)).add(D.gun, armour([[0.9, 0], [1.2, 0], [1.1, 0.12], [0.75, 0.24]], 8, { gap: 0.1 })).add(D.gold, new THREE.TorusGeometry(0.8, 0.02, 6, 48).rotateX(Math.PI / 2), 0, 0.2, 0).add(D.amber, new THREE.TorusGeometry(0.66, 0.02, 6, 48).rotateX(Math.PI / 2), 0, 0.195, 0);
  for (const s of [-1, 1]) cr.add(D.gun, line([new THREE.Vector3(s * 0.85, 0.1, -0.45), new THREE.Vector3(s * 1.15, 1.2, -0.6), new THREE.Vector3(s * 0.95, 2.4, -0.5), new THREE.Vector3(s * 0.35, 2.95, -0.25)], 0.06, false, 8)).add(D.gold, line([new THREE.Vector3(s * 0.92, 0.3, -0.38), new THREE.Vector3(s * 1.2, 1.2, -0.52), new THREE.Vector3(s * 1.0, 2.38, -0.42), new THREE.Vector3(s * 0.4, 2.92, -0.18)], 0.014));
  A.collider(SUIT[0] - 0.8, 0, SUIT[1] - 0.8, 1.6, 2.6, 1.6);
  A.interact.push({ pos: new THREE.Vector3(SUIT[0], 0, SUIT[1] + 0.6), r: 1.9, text: () => `Flight suit · ${SUIT_SKINS[eden.s.suit]?.name || 'Factory'} · skins`, act: 'garage', arg: 'suit' });
  const sl = label('FLIGHT SUIT', '', '#ffc46a'); sl.position.set(SUIT[0], 3.35, SUIT[1]); sl.scale.set(2.2, 0.55, 1); S.add(sl);
  const gl = label('GARAGE', 'everything you own', '#ffc46a'); gl.position.set(-7.8, 3.0, 21.6); gl.scale.set(2.6, 0.65, 1); S.add(gl);
  B.flush(S);
  let suit = null, asked = false, busy = false, again = false, aboard = 0;
  const here = () => view.app.mode === 'ship' && view.area === A, wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  // everything this is made of got ready before it is seen (patient.js). Left for later while you are away: a city needs the chip for itself
  const prepare = async (root) => {
    const app = view.app, P = app.shaders; if (!P?.on) return;
    for (;;) { while (!here()) await wait(500); if (await P.ready(root, view.camera, app.post?.target || null, 20000, { few: 1, rest: true, scene: S, until: () => !here() }) || here()) return; }
  };
  const dress = async () => {
    const s = makeFrame(); s.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    // (without the glow its thrusters throw: one lamp more in the room, and every shader aboard had to be made again)
    const L = []; s.traverse((o) => { if (o.isLight) L.push(o); }); for (const o of L) o.removeFromParent();
    s.rotation.y = s.userData.parts ? 0 : Math.PI; s.position.set(SUIT[0], 0.22 + (s.userData.size || 1.05), SUIT[1]); paintSuit(s);
    await prepare(s); S.add(s); suit = s; paintSuit(s); view.suitShown = s;
  };
  const garage = (view.garage = {
    bays, get asked() { return asked; }, get things() { return suit ? [G, suit] : [G]; },
    // (begun: behind the start menu if it is up long enough, main.js)
    warm() { if (!asked) { asked = true; garage.made = dress().catch((e) => console.warn('flight suit', e)).then(load); } return garage.made; },
    get types() { return bays.map((b) => b.type); },
    // (again: something was bought, sold, painted or picked)
    sync() { const now = park(E(view).cars, eden.s.ride, BAYS.map((b) => b[3])); bays.forEach((b, i) => { const t = now[i]; if (b.type !== t) { clear(b); b.type = t; } b.car?.applyCustom(locker.wrap(E(view).custom?.[t] || {})); }); if (lean()) { let n = 0; for (const b of bays) if (b.type && ++n > most) { clear(b); b.type = null; } } if (suit) paintSuit(suit); },
    bayOf: (t) => bays.find((b) => b.type === t) || null,
    // someone on it: their pose and place are the street's own (earthDrive.js enter). Returns how to get off again
    mount(t, ch) {
      const b = bays.find((q) => q.type === t), car = b?.car; if (!car?.loaded || !b.sign || !ch) return null; // (sign: it is on show)
      car.show = true; // (its pedals and wheels turn while you look at yourself on it)
      const get = seat(car, ch, S), off = () => { car.show = false; get(); }, on = car.spec.bike || car.spec.ride;
      return { at: new THREE.Vector3(b.x, 0, b.z), ry: b.ry, far: on ? 3.4 : 6.2, on, off };
    },
  });
  function clear(b) { if (b.car) { G.remove(b.car.group); b.car = null; } if (b.sign) { G.remove(b.sign); b.sign.material.map.dispose(); b.sign = null; } if (b.box) { const i = A.boxes.indexOf(b.box); if (i >= 0) A.boxes.splice(i, 1); b.box = null; } }
  function fill(b) {
    const t = b.type, spec = CARS[t]; if (!spec) { b.type = null; return Promise.resolve(); }
    const car = (b.car = new Car(t, ownModel(t))); car.setDriver(null); car.group.rotation.set(0, b.ry + Math.PI, 0); car.group.position.set(b.x, 0.04, b.z); car.applyCustom(locker.wrap(E(view).custom?.[t] || {}));
    return new Promise((done) => { let n = 0; const look = setInterval(async () => { if (!car.loaded && ++n < 200) return; clearInterval(look); if (b.car !== car) return done();
      await prepare(car.group); if (b.car !== car) return done(); G.add(car.group);
      const L = car.len || 4; if (L > b.d - 0.4) car.group.scale.setScalar((b.d - 0.4) / L); // (a lorry is shown a size down)
      car.group.traverse((o) => { if (o.isMesh) o.castShadow = !lean(); });
      b.sign = label((VEH_NAME[t] || t).toUpperCase(), eden.s.ride?.[kindOf(t)] === t ? 'goes down with you' : '', '#ffc46a'); b.sign.position.set(b.x, b.kind === 'bike' ? 2.15 : 2.6, b.z); b.sign.scale.set(2.2, 0.55, 1); G.add(b.sign);
      A.collider(b.x - b.hx, 0, b.z - b.hz, b.hx * 2, 1.3, b.hz * 2); b.box = A.boxes[A.boxes.length - 1]; done(); }, 60); });
  }
  const load = async () => { if (busy) { again = true; return; } busy = true; again = false; garage.sync(); for (const b of bays) if (b.type && !b.car) await fill(b).catch((e) => console.warn('garage', b.type, e)); busy = false; if (again || bays.some((b) => b.type && !b.car)) load(); };
  garage.refresh = () => { if (!asked) return; for (const b of bays) if (b.sign) { const t = b.type; G.remove(b.sign); b.sign.material.map.dispose(); b.sign = label((VEH_NAME[t] || t).toUpperCase(), eden.s.ride?.[kindOf(t)] === t ? 'goes down with you' : '', '#ffc46a'); b.sign.position.set(b.x, b.kind === 'bike' ? 2.15 : 2.6, b.z); b.sign.scale.set(2.2, 0.55, 1); G.add(b.sign); } load(); };
  eden.on((w) => { if (w === 'garage') garage.refresh(); });
  let told = '', chk = 0;
  ctx.ticks.push((dt, t) => {
    const p = view.ctrl?.pos;
    // (bought or painted down in a city: seen when you're next in here)
    if (asked && p && p.z > 14 && (chk -= dt) < 0) { chk = 1; const now = JSON.stringify([E(view).cars, E(view).custom]); if (told && told !== now) garage.refresh(); told = now; }
    if (!asked && p && here() && (aboard += dt, lean() ? p.z > 9.5 && Math.abs(p.x) < 17 : aboard > 4)) garage.warm();
    if (suit) suit.position.y = 0.3 + (suit.userData.size || 1.05) + Math.sin(t * 0.8) * 0.03;
  });
  S.add(Object.assign(glowSprite(0xffc070, 3.4, 0.12), {})).children.at(-1).position.set(SUIT[0], 1.2, SUIT[1]);
}
