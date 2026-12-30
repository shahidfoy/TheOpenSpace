import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { personMaterial, personOutline, personRamp, loadPeopleKit } from '../chars/personLook.js';
import { fitLook } from '../chars/crowdModels.js';
import { ACTS, actOf } from '../chars/pedActs.js';

// ANIME PEDESTRIANS, drawn as instanced parts: one InstancedMesh per part shape (left and right limbs share
// one), each with a dark inverted-hull twin for the cel outline. Proportions and outfits follow the anime
// street references: slightly large heads with eyes and swept bangs; hoodies, open jackets, pleated skirts with
// knee socks, suits; chunky sneakers; backpacks and shoulder bags. Thighs and shins are separate so knees bend
// when walking, running and sitting.
//
// Every geometry's origin is its joint; a person faces -z. Joint heights (m, before per-person scale):
const HIP = 0.86, THIGH = 0.4, SHIN = 0.4, SHOULDER = 1.37, UPPER = 0.27, FORE = 0.25, HEAD = 1.565;

function hairStyles() {
  const cap = (theta = 0.56, r = 0.128) => new THREE.SphereGeometry(r, 16, 10, 0, Math.PI * 2, 0, Math.PI * theta).scale(1.03, 1.06, 1.06).translate(0, 0.012, 0.01);
  // swept anime bangs: little cones hanging over the forehead
  const bangs = () => {
    const g = [];
    for (let i = 0; i < 6; i++) {
      const x = -0.085 + i * 0.034;
      g.push(new THREE.ConeGeometry(0.028, 0.1, 5).rotateX(Math.PI + 0.35).rotateZ(x * 1.6).translate(x, 0.066, -0.112));
    }
    return g;
  };
  const spikes = () => {
    const g = [];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 1.2 - Math.PI * 0.1;
      g.push(new THREE.ConeGeometry(0.035, 0.11, 5).rotateX(-1.1).rotateY(a + Math.PI).translate(Math.sin(a) * 0.08, 0.08 + 0.03 * Math.cos(i), Math.cos(a) * 0.08 + 0.02));
    }
    return g;
  };
  return {
    short: mergeGeometries([cap(), ...bangs(), ...spikes()]),
    bob: mergeGeometries([cap(0.74, 0.134), ...bangs()]),
    long: mergeGeometries([cap(0.62), ...bangs(), new THREE.CapsuleGeometry(0.1, 0.26, 3, 10).scale(1.25, 1, 0.45).translate(0, -0.17, 0.075),
      new THREE.CapsuleGeometry(0.028, 0.2, 2, 6).translate(-0.11, -0.1, -0.03), new THREE.CapsuleGeometry(0.028, 0.2, 2, 6).translate(0.11, -0.1, -0.03)]),
    pony: mergeGeometries([cap(0.6), ...bangs(), new THREE.CapsuleGeometry(0.045, 0.24, 3, 8).rotateX(-0.5).translate(0, -0.07, 0.17)]),
    twin: mergeGeometries([cap(0.6), ...bangs(), ...[-1, 1].map((x) => new THREE.CapsuleGeometry(0.04, 0.3, 3, 8).rotateZ(x * 0.15).translate(x * 0.125, -0.19, 0.05)),
      ...[-1, 1].map((x) => new THREE.SphereGeometry(0.032, 8, 6).translate(x * 0.11, -0.01, 0.06))]),
    bun: mergeGeometries([cap(0.62), ...bangs(), new THREE.SphereGeometry(0.062, 10, 8).translate(0, 0.1, 0.085)]),
    curly: mergeGeometries([cap(0.6, 0.132), ...Array.from({ length: 13 }, (_, i) => {
      const a = (i / 13) * Math.PI * 2, up = i % 2 ? 0.07 : 0.03;
      return new THREE.SphereGeometry(0.05, 8, 6).translate(Math.sin(a) * 0.1, up + 0.02, Math.cos(a) * 0.1 + 0.01);
    })]),
    buzz: cap(0.52, 0.123),
    // more cuts, so a crowd isn't a handful of repeats: a side-swept fringe with one long lock, a layered wolf cut,
    // straight hime cut with cheek-length side locks, long waves, a mohawk over a buzz, an afro, a messy shag and a
    // side ponytail
    side: mergeGeometries([cap(0.6), ...Array.from({ length: 6 }, (_, i) => new THREE.ConeGeometry(0.03, 0.13 - i * 0.008, 5).rotateX(Math.PI + 0.4).rotateZ(0.6).translate(-0.07 + i * 0.03, 0.05 - i * 0.006, -0.11)),
      new THREE.CapsuleGeometry(0.026, 0.17, 2, 6).rotateZ(-0.12).translate(0.1, -0.06, -0.07)]),
    wolf: mergeGeometries([cap(0.62, 0.132), ...bangs(), ...spikes(), ...Array.from({ length: 5 }, (_, i) => new THREE.ConeGeometry(0.04, 0.2, 5).rotateX(0.25 + (i % 2) * 0.15).translate(-0.08 + i * 0.04, -0.12, 0.09))]),
    hime: mergeGeometries([cap(0.62), ...bangs(), new THREE.CapsuleGeometry(0.11, 0.36, 3, 10).scale(1.2, 1, 0.42).translate(0, -0.22, 0.075),
      ...[-1, 1].map((x) => new THREE.BoxGeometry(0.04, 0.17, 0.05).translate(x * 0.112, -0.06, -0.06))]),
    wavy: mergeGeometries([cap(0.64, 0.134), ...bangs(), ...Array.from({ length: 9 }, (_, i) => {
      const a = ((i % 3) - 1) * 0.09, y = -0.06 - Math.floor(i / 3) * 0.1;
      return new THREE.SphereGeometry(0.062 - Math.floor(i / 3) * 0.006, 8, 6).translate(a * 1.3, y, 0.08 + (i % 2) * 0.01);
    })]),
    mohawk: mergeGeometries([cap(0.5, 0.122), ...Array.from({ length: 6 }, (_, i) => new THREE.ConeGeometry(0.03, 0.13, 4).rotateX(-0.25 + i * 0.12).translate(0, 0.12, -0.08 + i * 0.035))]),
    afro: mergeGeometries([new THREE.SphereGeometry(0.19, 14, 10).scale(1, 0.9, 1).translate(0, 0.05, 0.03)]),
    messy: mergeGeometries([cap(0.58, 0.13), ...Array.from({ length: 14 }, (_, i) => {
      const a = (i / 14) * Math.PI * 2;
      return new THREE.ConeGeometry(0.032, 0.1, 4).rotateX(-0.9 - (i % 3) * 0.3).rotateY(a).translate(Math.sin(a) * 0.09, 0.07 + (i % 2) * 0.03, Math.cos(a) * 0.09);
    })]),
    sidepony: mergeGeometries([cap(0.6), ...bangs(), new THREE.CapsuleGeometry(0.045, 0.28, 3, 8).rotateZ(0.5).translate(0.15, -0.1, 0.05), new THREE.SphereGeometry(0.03, 8, 6).translate(0.12, 0.03, 0.03)]),
  };
}

// a hand-held weapon of length 2·half, gripped at one end, pointing on from the fist and tipped forward
const WEAPON_TIP = new THREE.Vector3(0, -0.5, -0.866);
function weapon(geo, half) {
  geo.translate(0, -half, 0).rotateX(Math.PI / 3).translate(0, -FORE - 0.02, 0);
  geo.userData.len = half * 2;
  return geo;
}

function partGeometries() {
  const g = {
    head: new THREE.SphereGeometry(0.12, 16, 12).scale(0.94, 1.06, 1),
    eyes: mergeGeometries([-1, 1].map((s) => new THREE.SphereGeometry(0.02, 8, 6).scale(0.8, 1.35, 0.35).translate(s * 0.043, -0.008, -0.11))),
    neck: new THREE.CylinderGeometry(0.038, 0.04, 0.09, 8).translate(0, 0.04, 0),
    torso: new THREE.CylinderGeometry(0.155, 0.125, 0.52, 12).scale(1, 1, 0.64).translate(0, 0.26, 0),
    jacket: mergeGeometries([new THREE.CylinderGeometry(0.178, 0.165, 0.58, 12).scale(1, 1, 0.7).translate(0, 0.23, 0),
      new THREE.TorusGeometry(0.1, 0.03, 6, 14).rotateX(Math.PI / 2).scale(1, 1, 0.8).translate(0, 0.52, 0)]),
    hood: new THREE.SphereGeometry(0.13, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(1.05, 0.55, 0.7).rotateX(-1.4).translate(0, 0.5, 0.1),
    hips: new THREE.CylinderGeometry(0.135, 0.15, 0.16, 12).scale(1, 1, 0.68).translate(0, 0.02, 0),
    skirt: new THREE.CylinderGeometry(0.15, 0.27, 0.3, 14, 1, true).translate(0, -0.15, 0),
    thigh: new THREE.CapsuleGeometry(0.068, THIGH - 0.08, 3, 8).translate(0, -THIGH / 2, 0),
    shin: new THREE.CapsuleGeometry(0.052, SHIN - 0.07, 3, 8).translate(0, -SHIN / 2, 0),
    shoe: new THREE.CapsuleGeometry(0.055, 0.15, 3, 8).rotateX(Math.PI / 2).scale(1.05, 0.85, 1).translate(0, -SHIN - 0.025, -0.045),
    upper: new THREE.CapsuleGeometry(0.046, UPPER - 0.06, 3, 6).translate(0, -UPPER / 2, 0),
    fore: new THREE.CapsuleGeometry(0.04, FORE - 0.06, 3, 6).translate(0, -FORE / 2, 0),
    hand: new THREE.SphereGeometry(0.042, 8, 6).scale(0.8, 1.1, 0.9).translate(0, -FORE - 0.02, 0),
    phone: new THREE.BoxGeometry(0.075, 0.15, 0.012).translate(0, -FORE - 0.05, -0.03), // held up, filming you
    // street crews: what's in the right hand (in the forearm's frame; a bat points on from the fist, a little
    // forward, so raising the arm brings it up over the shoulder), and a bandana over the lower face
    bat: weapon(new THREE.CylinderGeometry(0.03, 0.017, 0.78, 8), 0.39),
    pipe: weapon(new THREE.CylinderGeometry(0.026, 0.026, 0.95, 6), 0.47),
    knife: weapon(mergeGeometries([new THREE.BoxGeometry(0.03, 0.2, 0.006).translate(0, 0.02, 0), new THREE.BoxGeometry(0.03, 0.1, 0.03).translate(0, -0.13, 0)]), 0.1),
    pistol: mergeGeometries([new THREE.BoxGeometry(0.035, 0.18, 0.05).translate(0, -FORE - 0.11, -0.01), new THREE.BoxGeometry(0.03, 0.05, 0.1).translate(0, -FORE - 0.04, 0.03)]),
    mask: new THREE.SphereGeometry(0.129, 14, 6, Math.PI * 1.1, Math.PI * 0.8, Math.PI * 0.5, Math.PI * 0.3).scale(0.95, 1.06, 1.02), // the face is -z
    backpack: new THREE.CapsuleGeometry(0.11, 0.16, 3, 8).scale(1, 1, 0.55).translate(0, 0.28, 0.16),
    shoulderBag: new THREE.BoxGeometry(0.07, 0.24, 0.26).translate(0, -0.18, 0),
    table: mergeGeometries([new THREE.CylinderGeometry(0.38, 0.38, 0.03, 16).translate(0, 0.73, 0), new THREE.CylinderGeometry(0.03, 0.03, 0.72, 6).translate(0, 0.36, 0), new THREE.CylinderGeometry(0.22, 0.24, 0.02, 12).translate(0, 0.01, 0)]),
    chair: mergeGeometries([new THREE.BoxGeometry(0.42, 0.04, 0.4).translate(0, 0.45, 0), new THREE.BoxGeometry(0.42, 0.42, 0.03).translate(0, 0.68, 0.19),
      ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => new THREE.CylinderGeometry(0.015, 0.015, 0.45, 5).translate(x * 0.18, 0.225, z * 0.17))]),
    ...hairStyles(),
    // ---- the wardrobe: tops (torso frame, hip at 0), bottoms, layers, hats and accessories (head frame)
    puffer: mergeGeometries([
      new THREE.LatheGeometry(Array.from({ length: 21 }, (_, i) => new THREE.Vector2(0.192 + 0.026 * Math.abs(Math.sin((i / 20) * Math.PI * 4)), -0.02 + (i / 20) * 0.58)), 14).scale(1, 1, 0.72),
      new THREE.TorusGeometry(0.1, 0.045, 6, 14).rotateX(Math.PI / 2).scale(1, 1, 0.85).translate(0, 0.55, 0)]),
    coat: new THREE.LatheGeometry([[0.12, 0.6], [0.185, 0.54], [0.18, 0.3], [0.185, 0.05], [0.235, -0.22], [0.27, -0.48]].map(([r, y]) => new THREE.Vector2(r, y)), 14).scale(1, 1, 0.76),
    collar: new THREE.TorusGeometry(0.098, 0.035, 6, 14).rotateX(Math.PI / 2).scale(1, 1, 0.85).translate(0, 0.545, 0.01),
    belt: new THREE.TorusGeometry(0.19, 0.014, 4, 16).rotateX(Math.PI / 2).scale(1, 1, 0.77).translate(0, 0.06, 0),
    tie: mergeGeometries([new THREE.BoxGeometry(0.045, 0.27, 0.012).translate(0, 0.36, -0.124), new THREE.BoxGeometry(0.05, 0.04, 0.02).translate(0, 0.5, -0.118)]),
    sailor: mergeGeometries([new THREE.BoxGeometry(0.28, 0.17, 0.012).rotateX(-0.15).translate(0, 0.45, 0.112),
      ...[-1, 1].map((sd) => new THREE.BoxGeometry(0.19, 0.035, 0.012).rotateZ(sd * 0.72).translate(sd * 0.065, 0.46, -0.104))]),
    ribbon: mergeGeometries([new THREE.ConeGeometry(0.035, 0.1, 4).rotateX(Math.PI).translate(0, 0.37, -0.11), new THREE.SphereGeometry(0.022, 6, 4).translate(0, 0.42, -0.108)]),
    upperPuff: new THREE.CapsuleGeometry(0.066, UPPER - 0.06, 3, 8).translate(0, -UPPER / 2, 0),
    forePuff: new THREE.CapsuleGeometry(0.058, FORE - 0.07, 3, 8).translate(0, -FORE / 2 + 0.01, 0),
    sleeveCap: new THREE.CapsuleGeometry(0.054, 0.05, 3, 8).translate(0, -0.05, 0),
    thighWide: new THREE.CapsuleGeometry(0.086, THIGH - 0.08, 3, 8).translate(0, -THIGH / 2, 0),
    shinWide: new THREE.CylinderGeometry(0.068, 0.088, SHIN - 0.04, 10).translate(0, -SHIN / 2 + 0.01, 0),
    shorts: new THREE.CapsuleGeometry(0.078, 0.12, 3, 8).translate(0, -0.1, 0),
    longSkirt: new THREE.CylinderGeometry(0.15, 0.25, 0.64, 14, 1, true).translate(0, -0.32, 0),
    tote: mergeGeometries([new THREE.BoxGeometry(0.06, 0.3, 0.3).translate(0, -0.3, 0), new THREE.TorusGeometry(0.1, 0.008, 4, 10, Math.PI).rotateY(Math.PI / 2).translate(0, -0.15, 0)]),
    cap: mergeGeometries([new THREE.SphereGeometry(0.136, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(1, 0.85, 1.04).translate(0, 0.03, 0.005),
      new THREE.CylinderGeometry(0.085, 0.085, 0.012, 12, 1, false, Math.PI / 2, Math.PI).scale(1.1, 1, 1.25).translate(0, 0.035, -0.115)]),
    beanie: mergeGeometries([new THREE.SphereGeometry(0.138, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.56).scale(1, 1.22, 1.02).translate(0, -0.005, 0.005),
      new THREE.TorusGeometry(0.132, 0.022, 5, 16).rotateX(Math.PI / 2).translate(0, 0.0, 0.005)]),
    beret: new THREE.SphereGeometry(0.145, 12, 6).scale(1, 0.32, 1).rotateZ(0.28).translate(0.025, 0.105, 0.01),
    phonesH: mergeGeometries([new THREE.TorusGeometry(0.136, 0.013, 5, 14, Math.PI),
      ...[-1, 1].map((x) => new THREE.CylinderGeometry(0.042, 0.042, 0.04, 12).rotateZ(Math.PI / 2).translate(x * 0.132, -0.012, 0))]),
    glasses: mergeGeometries([...[-1, 1].map((x) => new THREE.TorusGeometry(0.027, 0.0055, 4, 12).translate(x * 0.044, -0.006, -0.121)),
      new THREE.BoxGeometry(0.03, 0.006, 0.006).translate(0, -0.004, -0.123)]),
    scarf: mergeGeometries([new THREE.TorusGeometry(0.068, 0.036, 6, 14).rotateX(Math.PI / 2).scale(1, 1, 0.9).translate(0, 0.03, 0),
      new THREE.BoxGeometry(0.065, 0.22, 0.025).rotateZ(-0.12).translate(0.04, -0.09, -0.085)]),
    // ---- faces: big anime eyes (tinted per person), a catch-light in each, and brows in the hair colour
    eyesBig: mergeGeometries([-1, 1].map((s) => new THREE.SphereGeometry(0.029, 10, 8).scale(0.82, 1.3, 0.32).translate(s * 0.045, -0.02, -0.11))),
    eyeShine: mergeGeometries([-1, 1].map((s) => new THREE.SphereGeometry(0.008, 6, 4).translate(s * 0.045 + 0.008, -0.006, -0.12))),
    brows: mergeGeometries([-1, 1].flatMap((s) => [new THREE.BoxGeometry(0.036, 0.007, 0.008).rotateZ(s * -0.12).translate(s * 0.047, 0.047, -0.112),
      new THREE.BoxGeometry(0.054, 0.011, 0.01).rotateZ(s * 0.16).translate(s * 0.047, 0.018, -0.114)])), // brows and upper lash lines
    // ---- street fashion: a cropped jacket (the tee shows at the waist), a techwear harness vest, sleeve stripes,
    // thigh-high socks, chunky boots, a hanging chain and a thigh strap, a crossbody strap, cat-ear and plain
    // headbands, a bucket hat, headphones round the neck and a hair clip
    crop: mergeGeometries([new THREE.CylinderGeometry(0.182, 0.176, 0.3, 12).scale(1, 1, 0.72).translate(0, 0.42, 0),
      new THREE.TorusGeometry(0.1, 0.032, 6, 14).rotateX(Math.PI / 2).scale(1, 1, 0.8).translate(0, 0.56, 0),
      new THREE.TorusGeometry(0.178, 0.018, 4, 16).rotateX(Math.PI / 2).scale(1, 1, 0.72).translate(0, 0.27, 0)]),
    vest: mergeGeometries([new THREE.CylinderGeometry(0.172, 0.16, 0.36, 12, 1, true).scale(1, 1, 0.72).translate(0, 0.36, 0),
      ...[-1, 1].map((x) => new THREE.BoxGeometry(0.05, 0.36, 0.02).rotateZ(x * 0.25).translate(x * 0.075, 0.36, -0.125)),
      ...[-1, 1].map((x) => new THREE.BoxGeometry(0.07, 0.07, 0.04).translate(x * 0.08, 0.28, -0.13))]),
    stripe: new THREE.CylinderGeometry(0.05, 0.05, UPPER - 0.04, 8, 1, true).scale(0.25, 1, 1).translate(0.04, -UPPER / 2, 0),
    thighSock: new THREE.CylinderGeometry(0.071, 0.066, THIGH * 0.55, 10).translate(0, -THIGH * 0.72, 0),
    boot: new THREE.CapsuleGeometry(0.068, 0.16, 3, 8).rotateX(Math.PI / 2).scale(1.05, 1.0, 1).translate(0, -SHIN - 0.02, -0.04),
    bootShaft: new THREE.CylinderGeometry(0.066, 0.062, SHIN * 0.5, 10).translate(0, -SHIN * 0.72, 0),
    chain: new THREE.TorusGeometry(0.11, 0.008, 4, 16, Math.PI * 0.8).rotateZ(Math.PI * 1.1).translate(0.06, -0.03, -0.11),
    thighStrap: new THREE.TorusGeometry(0.074, 0.012, 4, 14).rotateX(Math.PI / 2).translate(0, -THIGH * 0.35, 0),
    crossbody: new THREE.BoxGeometry(0.03, 0.62, 0.01).rotateZ(0.72).translate(0, 0.32, -0.13),
    catEars: mergeGeometries([new THREE.TorusGeometry(0.128, 0.008, 4, 16, Math.PI).rotateY(Math.PI / 2).translate(0, 0.02, 0),
      ...[-1, 1].map((x) => new THREE.ConeGeometry(0.045, 0.085, 3).rotateZ(x * -0.35).translate(x * 0.085, 0.15, 0.0))]),
    band: new THREE.TorusGeometry(0.129, 0.012, 4, 16, Math.PI).rotateY(Math.PI / 2).translate(0, 0.03, 0),
    bucket: mergeGeometries([new THREE.CylinderGeometry(0.115, 0.138, 0.11, 14).translate(0, 0.1, 0.005),
      new THREE.CylinderGeometry(0.2, 0.2, 0.012, 16).translate(0, 0.045, 0.005)]),
    phonesNeck: mergeGeometries([new THREE.TorusGeometry(0.105, 0.014, 5, 14, Math.PI).rotateX(Math.PI / 2).rotateY(Math.PI).translate(0, -0.03, 0.02),
      ...[-1, 1].map((x) => new THREE.CylinderGeometry(0.042, 0.042, 0.04, 12).rotateZ(Math.PI / 2).translate(x * 0.1, -0.05, -0.02))]),
    clip: new THREE.BoxGeometry(0.035, 0.012, 0.014).rotateZ(0.5).translate(-0.085, 0.07, -0.095),
  };
  // parts that only the sculpted kit (people.glb) tells apart; until it loads they borrow the simple shapes
  g.torsoF = g.torso.clone();
  g.hoodie = g.jacket.clone();
  g.upperJ = new THREE.CapsuleGeometry(0.056, UPPER - 0.06, 3, 8).translate(0, -UPPER / 2, 0);
  g.foreJ = new THREE.CapsuleGeometry(0.05, FORE - 0.06, 3, 8).translate(0, -FORE / 2, 0);
  return g;
}

const PHONE = new THREE.Color(0x15161c);
// palettes (display colours; THREE.Color converts to linear)
const P = {
  skinAsia: [0xf6dcc8, 0xf3d2bb, 0xeecaae], skin: [0xf6dcc8, 0xeccab0, 0xd8a982, 0xb07a52, 0x7c5236],
  hairAsia: [0x1a1820, 0x1f1a1c, 0x2a2026, 0x2c2a3a, 0x4a3226, 0x3a2a22], hair: [0x1a1820, 0x3a2a22, 0x6a4a30, 0xb88a52, 0xd9c08a, 0x2c2a3a],
  jacket: [0x1f2433, 0x2a2d36, 0xf1efe9, 0x3d4a5c, 0xe07a2a, 0x8a1e2a, 0x5a6b54, 0xc9b28a, 0x161618, 0xff4f8b, 0x2fd3e0, 0xf5d21f, 0x7b5cff, 0x161618],
  shirt: [0xf4f4f2, 0xe9e3d6, 0x1d1d20, 0x9cc4e4, 0xf0b8c4, 0xf2d06b, 0x8a8f96],
  trousers: [0x1c2030, 0x18181b, 0x3c5a85, 0x55595f, 0xb8a98a, 0x2f3540],
  skirt: [0x4a4d57, 0x2a2f45, 0x1d1d22, 0x7a2a32, 0xb9b2a6],
  socks: [0x18181b, 0x18181b, 0xf2f2f2, 0x2a2a3a],
  shoes: [0xf2f2f2, 0xdadde2, 0x1a1a1a, 0xc8383a, 0x5a3b26, 0xff4f8b, 0xf5d21f, 0x2fd3e0],
  bag: [0x1d1d22, 0x2a3a4a, 0x7a4a2a, 0xd0c4ae, 0xe07a2a, 0x2fd3e0, 0xff4f8b],
  dyed: [0xff7ec4, 0xe8eaf2, 0x4fb3ff, 0xb48cff, 0xff6a4a], // street-culture hair colours
  eyes: 0x2a1f2c,
};
const pick = (a) => a[(Math.random() * a.length) | 0];
const C = (h) => new THREE.Color(h);
const chance = (p) => Math.random() < p;
const weighted = (o) => { let r = Math.random() * Object.values(o).reduce((x, y) => x + y, 0); for (const [k, w] of Object.entries(o)) if ((r -= w) <= 0) return k; return Object.keys(o)[0]; };

// REGIONAL WARDROBES. Who's out on the street, per city: Tokyo's office workers, its oversized street fashion and
// school uniforms (and the face masks); New York's hoodies, puffers and caps; London's coats and scarves; Paris in
// neutrals. The weather (the live temperature) decides how wrapped up they are.
const ARCH = {
  tokyo: { office: 2, street: 3.6, y2k: 3, school: 1, casual: 2 },
  nyc: { office: 1.5, street: 3.6, y2k: 2, casual: 4 },
  london: { office: 3, smart: 3, y2k: 0.9, casual: 4 },
  paris: { office: 1.5, smart: 4.5, y2k: 0.7, casual: 4 },
  other: { office: 2, street: 2, y2k: 1.2, casual: 6 },
};
// loud street fashion (the anime-city look): bold jackets, graphic tees, accent trims
const BOLD = [0xd8282e, 0x161618, 0xf1efe9, 0x9ae62a, 0xff4f8b, 0x1f2a4a, 0xe07a2a, 0x2fd3e0, 0x7b5cff, 0xf5d21f, 0x2a2d36, 0x0f6a5a];
const GRAPHIC = [0xf4f4f2, 0x161618, 0xe9e3d6, 0xff8fb8, 0xc9f06a, 0x9cc4e4, 0x2a2d36];
const ACCENT = [0xff4f8b, 0x9ae62a, 0x2fd3e0, 0xf5d21f, 0xe07a2a, 0xd8282e, 0xf1efe9, 0x7b5cff];
const EYES = [0x3a2418, 0x4a2a1a, 0x2a3a6a, 0x2f6a5a, 0x8a5a1a, 0x6a1f2a, 0x5a3a8a, 0x1e1e26, 0x2a7a9a, 0xb8862a];
const GREYS = [0xb8bcc4, 0xd8dade, 0x8f939c, 0xe8e8ea];
const DARK = [0x1c2030, 0x24262c, 0x3a3d44, 0x18181b, 0x2a2f45, 0x5a5f6a, 0x8a8f99, 0xb9a88a, 0x3d4a5c];
const NEUTRAL = [0xb8875a, 0x18181b, 0x1f2433, 0xe8dcc4, 0x6b6b70, 0x5a1f2a, 0x4f5a3c, 0x8a7a66, 0xc9b28a];
const STREET = [0xf1efe9, 0x161618, 0xe9e3d6, 0xbfc8b4, 0xc9b6d8, 0xff4f8b, 0x2fd3e0, 0xf5d21f, 0x7b5cff, 0xe07a2a, 0x3d4a5c, 0x8a1e2a];
const PUFFER = [0x161618, 0x1f2433, 0xe07a2a, 0xf1efe9, 0x5a6b54, 0x8a1e2a, 0xf5d21f, 0x2a3a4a];
const TEE = [0xf4f4f2, 0x1d1d20, 0x9cc4e4, 0xf0b8c4, 0xf2d06b, 0x8a8f96, 0xc9e4c4, 0xff4f8b];

// a random look. w: { region: tokyo|nyc|london|paris|other, temp: °C } (or the old boolean: Asia or not).
// No two people the city has made lately are alike: a look whose cut, colours and extras match one of the last few
// hundred is drawn again.
const RECENT = [], SEEN = new Set();
const sig = (L) => [L.arch, L.top, L.bottom, L.hair, L.hat, L.headAcc, L.bag, L.boots, L.thighHigh, L.chain,
  ...[L.jacket, L.shirt, L.legs, L.hairC].map((c) => `${(c.r * 7) | 0}${(c.g * 7) | 0}${(c.b * 7) | 0}`)].join('|');
export function randomLook(w = {}) {
  let L;
  for (let i = 0; i < 8; i++) { L = makeLook(w); if (!SEEN.has(L.sig)) break; }
  SEEN.add(L.sig); RECENT.push(L.sig);
  if (RECENT.length > 400) SEEN.delete(RECENT.shift());
  return L;
}
// a colour nudged a little in hue, saturation and lightness, so two navy jackets are two different navies
const _hsl = {};
function vary(c, dh = 0.025, ds = 0.12, dl = 0.07) {
  c.getHSL(_hsl);
  return c.setHSL((_hsl.h + (Math.random() - 0.5) * 2 * dh + 1) % 1, Math.min(1, Math.max(0, _hsl.s * (1 + (Math.random() - 0.5) * 2 * ds))), Math.min(0.95, Math.max(0.03, _hsl.l + (Math.random() - 0.5) * 2 * dl)));
}
function makeLook(w = {}) {
  if (typeof w === 'boolean') w = { region: w ? 'tokyo' : 'other' };
  const reg = ARCH[w.region] ? w.region : 'other', t = w.temp ?? 15;
  const cold = t < 8, cool = t < 15, hot = t > 24, asia = reg === 'tokyo';
  const arch = weighted(ARCH[reg]);
  const fem = chance(0.5);
  const L = {
    arch, fem, top: 'shirt', bottom: 'trousers',
    hair: fem ? pick(['bob', 'long', 'pony', 'bun', 'twin', 'hime', 'wavy', 'sidepony', 'side', 'wolf']) : pick(['short', 'short', 'buzz', 'curly', 'side', 'wolf', 'messy', 'messy']),
    hat: null, faceMask: null, phones: false, glasses: chance(0.12), scarf: false, tie: false, belt: false, bag: null,
    skin: C(pick(asia ? P.skinAsia : P.skin)), hairC: C(pick(asia ? P.hairAsia : P.hair)),
    jacket: C(pick(DARK)), shirt: C(0xf4f4f2), legs: C(pick(P.trousers)), skirt: C(pick(P.skirt)), socks: C(pick(P.socks)),
    shoes: C(pick(P.shoes)), bagC: C(pick(P.bag)), hatC: C(pick(DARK)), scarfC: C(pick(NEUTRAL)), accC: C(0x1a1a20),
  };
  if (!asia && !fem && chance(0.25)) L.hair = 'curly';
  if (arch === 'office') {
    L.top = cold || (cool && chance(0.5)) ? 'coat' : 'blazer';
    L.jacket.set(pick(DARK)); L.shirt.set(pick([0xf4f4f2, 0xf4f4f2, 0xdde8f4, 0xf2e8e8]));
    L.bottom = fem && chance(0.55) ? 'skirt' : 'trousers';
    L.legs.copy(L.jacket); L.skirt.copy(L.jacket); L.socks.set(fem ? 0x2a2420 : 0x18181b);
    L.tie = !fem && chance(0.7); L.tieC = C(pick([0x2a3a6a, 0x8a1e2a, 0x3a3d44, 0x1d4a3a]));
    L.shoes.set(pick([0x1a1a1a, 0x3a2418])); L.bag = chance(0.7) ? pick(['shoulderBag', 'tote']) : null; L.bagC.set(pick([0x1d1d22, 0x3a2418, 0x2a2f45]));
    if (L.top === 'coat') { L.jacket.set(pick([0x1c2030, 0x24262c, 0xb8875a, 0x3a3d44])); L.scarf = cold && chance(0.5); }
    if (fem) L.hair = pick(['bob', 'pony', 'bun', 'long']); else L.hair = pick(['short', 'short', 'buzz']);
    // a hot day: shirt sleeves, jacket over the arm or left at the desk (Tokyo's "cool biz")
    if (t > 22 && L.top === 'blazer' && chance(0.55)) { L.top = 'shirt'; L.tie = L.tie && chance(0.3); }
  } else if (arch === 'school') { // Tokyo: sailor uniforms and gakuran
    L.hair = fem ? pick(['bob', 'long', 'twin', 'pony']) : pick(['short', 'buzz']);
    L.hairC.set(pick(P.hairAsia.slice(0, 3)));
    if (fem) { L.top = 'sailor'; L.shirt.set(0xf2f2f0); L.jacket.set(0x1f2440); L.bottom = 'skirt'; L.skirt.set(0x1f2440); L.socks.set(pick([0xf2f2f2, 0x1f2440])); L.ribbonC = C(pick([0xc8283a, 0x1f2440, 0xd8a020])); }
    else { L.top = 'blazer'; L.jacket.set(0x15161c); L.shirt.set(0xf2f2f0); L.legs.set(0x15161c); }
    if (cold) L.scarf = chance(0.4);
    L.shoes.set(pick([0x2a1a14, 0x15161c])); L.bag = pick(['shoulderBag', 'backpack']); L.bagC.set(pick([0x15161c, 0x2a1a14, 0x1f2440]));
  } else if (arch === 'street') {
    L.top = cold ? (chance(0.6) ? 'puffer' : 'hoodie') : hot ? 'tee' : pick(['hoodie', 'tee', 'jacket', 'hoodie']);
    L.jacket.set(pick(L.top === 'puffer' ? PUFFER : STREET)); L.shirt.set(pick(TEE));
    L.bottom = hot && !fem && chance(0.5) ? 'shorts' : fem && chance(0.35) ? 'longSkirt' : pick(['wide', 'wide', 'trousers']);
    L.legs.set(pick([0x18181b, 0x3c5a85, 0x55595f, 0xb8a98a, 0xe9e3d6, 0x2f3540])); L.skirt.set(pick([0x18181b, 0xe9e3d6, 0x4a4d57, 0xb8a98a, 0x5a6b54]));
    L.shoes.set(pick([0xf2f2f2, 0xf2f2f2, 0x1a1a1a, 0xc8383a, 0xff4f8b, 0xf5d21f, 0x2fd3e0]));
    L.hat = chance(cold ? 0.45 : 0.25) ? (cold ? pick(['beanie', 'beanie', 'cap']) : 'cap') : null; L.hatC.set(pick(STREET));
    L.phones = chance(0.28); L.accC.set(pick([0x1a1a20, 0xf2f2f2, 0xff4f8b]));
    L.bag = chance(0.6) ? pick(['backpack', 'tote', 'shoulderBag']) : null; L.bagC.set(pick(STREET));
    if (chance(asia ? 0.3 : 0.15)) L.hairC.set(pick(P.dyed));
  } else if (arch === 'smart') { // London, Paris: good coats, scarves, neutrals
    L.top = cool ? 'coat' : pick(['blazer', 'shirt', 'jacket']);
    L.jacket.set(pick(NEUTRAL)); L.shirt.set(pick([0xf4f4f2, 0xe9e3d6, 0x1d1d20, 0x9cc4e4]));
    L.belt = L.top === 'coat' && reg === 'london' && chance(0.45);
    L.scarf = cool && chance(0.65); L.scarfC.set(pick([...NEUTRAL, 0x8a1e2a, 0x2a3a6a]));
    L.bottom = fem && chance(0.4) ? pick(['skirt', 'longSkirt']) : 'trousers';
    L.legs.set(pick([0x18181b, 0x1f2433, 0x55595f, 0x3c5a85])); L.skirt.set(pick(NEUTRAL)); L.socks.set(0x18181b);
    L.shoes.set(pick([0x1a1a1a, 0x3a2418, 0x5a3b26, 0xf2f2f2]));
    L.hat = reg === 'paris' && chance(0.06) ? 'beret' : cold && chance(0.2) ? 'beanie' : null; L.hatC.set(pick([0x18181b, 0x8a1e2a, 0x1f2433, 0xe8dcc4]));
    L.glasses = chance(0.22);
    L.bag = chance(0.55) ? pick(['tote', 'shoulderBag']) : null; L.bagC.set(pick([0x3a2418, 0x18181b, 0xc9b28a]));
  } else if (arch === 'y2k') { // loud street fashion: cropped jackets over graphic tees, socks to the thigh, boots, hardware
    L.top = cold ? pick(['puffer', 'crop', 'hoodie', 'track']) : pick(['crop', 'crop', 'vest', 'tee', 'track', 'jacket']);
    L.jacket.set(pick(L.top === 'puffer' ? PUFFER : BOLD)); L.shirt.set(pick(GRAPHIC)); L.trim = C(pick(ACCENT));
    if (fem) {
      L.bottom = pick(['skirt', 'skirt', 'shorts', 'wide']);
      L.thighHigh = L.bottom !== 'wide' && chance(0.65);
      L.socks.set(pick([0x18181b, 0x18181b, 0xf2f2f2, 0x2a2a3a, 0x3a2a3a]));
      L.skirt.set(pick([0x18181b, 0x2a2d36, 0x1f2a4a, 0x6a1f2a, 0xe9e3d6]));
      L.strap = L.bottom !== 'wide' && chance(0.4);
    } else L.bottom = pick(['wide', 'wide', 'trousers']);
    L.legs.set(pick([0x18181b, 0x2a2d36, 0x3c5a85, 0x55595f, 0xe9e3d6]));
    L.boots = chance(0.5);
    L.shoes.set(L.boots ? pick([0x18181b, 0x2a2420, 0xf1efe9]) : pick([0xf2f2f2, 0x18181b, 0x9ae62a, 0xff4f8b, 0xd8282e]));
    L.chain = chance(0.35);
    L.headAcc = chance(0.4) ? pick(['catEars', 'band', 'clip', 'clip']) : null; L.headC = C(pick(ACCENT));
    L.neckPhones = !L.headAcc && chance(0.35); L.accC.set(pick([0x1a1a20, 0xf2f2f2, 0x9ae62a, 0xd8282e]));
    L.bag = chance(0.55) ? pick(['crossbody', 'backpack', 'crossbody']) : null; L.bagC.set(pick(BOLD));
    if (chance(asia ? 0.5 : 0.35)) L.hairC.set(pick(P.dyed));
    if (fem && chance(0.5)) L.hair = pick(['twin', 'sidepony', 'wolf', 'hime', 'bob']);
    else if (!fem) L.hair = pick(['wolf', 'messy', 'side', 'mohawk', 'short']);
  } else { // casual: what most people wear
    L.top = cold ? pick(['puffer', 'coat', 'jacket', 'hoodie']) : cool ? pick(['jacket', 'hoodie', 'shirt', 'jacket']) : pick(['tee', 'shirt', 'tee']);
    L.jacket.set(pick(L.top === 'puffer' ? PUFFER : P.jacket)); L.shirt.set(pick(L.top === 'tee' ? TEE : P.shirt));
    L.bottom = fem && chance(0.3) ? 'skirt' : hot && chance(0.3) ? 'shorts' : 'trousers';
    L.hat = cold && chance(0.2) ? 'beanie' : !cold && chance(0.08) ? 'cap' : null; L.hatC.set(pick(P.jacket));
    L.scarf = cold && chance(0.3); L.phones = chance(0.1);
    L.bag = chance(0.5) ? pick(['backpack', 'shoulderBag', 'tote']) : null;
    if (chance(0.08)) L.hairC.set(pick(P.dyed));
  }
  if (chance(asia ? 0.22 : 0.02)) L.faceMask = C(chance(0.8) ? 0xf4f4f2 : 0x1a1a1e);
  // the person under the clothes: height, build, eyes; now and then someone older
  L.size = (fem ? 0.955 : 1.02) * (0.93 + Math.random() * 0.13);
  L.build = (fem ? 0.9 : 0.98) + Math.random() * (arch === 'office' ? 0.18 : 0.26);
  L.eyeC = vary(C(pick(EYES)), 0.02, 0.1, 0.05);
  if (arch !== 'school' && arch !== 'y2k' && chance(0.13)) {
    L.old = true; L.hairC.set(pick(GREYS)); L.hair = fem ? pick(['bob', 'bun', 'short', 'wavy']) : pick(['short', 'buzz', 'side']);
    L.size *= 0.97; L.glasses = chance(0.45);
  }
  // the smaller things people pick for themselves, a little of everywhere
  if (!L.hat && !L.headAcc && arch !== 'office' && arch !== 'school' && chance(0.05)) { L.hat = 'bucket'; L.hatC.set(pick([...NEUTRAL, ...STREET])); }
  if (!L.headAcc && !L.hat && fem && chance(0.12)) { L.headAcc = 'clip'; L.headC = C(pick(ACCENT)); }
  if (!L.bag && arch !== 'office' && chance(0.12)) { L.bag = 'crossbody'; L.bagC.set(pick([...STREET, 0x1d1d22])); }
  if (arch === 'street' && !L.phones && chance(0.15)) L.neckPhones = true;
  // no two the same: every colour drifts a little
  for (const k of ['jacket', 'shirt', 'legs', 'skirt', 'shoes', 'bagC', 'hatC', 'scarfC']) vary(L[k]);
  vary(L.hairC, 0.015, 0.1, 0.05); vary(L.skin, 0.008, 0.05, 0.025);
  // the details the sculpted kit shows: a print on the tee, a contrast trim, a sneaker's sole and side panel, a face
  const lum = (c) => c.getHSL(_hsl).l;
  if (['street', 'y2k', 'casual'].includes(arch) && chance(arch === 'casual' ? 0.35 : 0.7)) L.printC = C(lum(L.shirt) > 0.55 ? pick([0x161618, 0x161618, ...ACCENT]) : pick([0xf4f4f2, 0xf4f4f2, ...ACCENT]));
  if (!L.trim && (arch === 'street' || arch === 'casual') && chance(0.35)) L.trim = C(pick(ACCENT));
  L.soleC = C(lum(L.shoes) < 0.3 ? (chance(0.75) ? 0xf2f2f2 : 0x18181b) : chance(0.2) ? pick(ACCENT) : 0xf2f2f2);
  if (chance(0.5)) L.panelC = C(pick(lum(L.shoes) > 0.6 ? [...ACCENT, 0x18181b, 0x2a2d36] : [0xf2f2f2, ...ACCENT]));
  // the VRoid model this person is up close decides their cut from afar too (chars/crowdModels.js)
  if (w.fit !== false) fitLook(L, null, t);
  L.face = +weighted(L.fem ? { 0: 6, 2: 2.5, 3: 1 } : { 1: 6, 2: 3, 3: 0.8 });
  L.sig = sig(L);
  // the older fields other code reads
  L.outfit = L.bottom === 'skirt' || L.bottom === 'longSkirt' ? 'skirt' : arch === 'office' ? 'suit' : 'casual';
  L.jacketOn = ['jacket', 'blazer', 'hoodie', 'crop', 'track'].includes(L.top);
  L.hood = L.top === 'hoodie';
  return L;
}

// THE CROWD'S COLOURS: a street reads when most of it is quiet. One passer-by in eight or so wears one loud thing; the
// rest are drawn toward navy, olive, brown and charcoal, still colours, just not all shouting at once, and the person
// you play and whoever comes at you stand out of them (those keep their own: this is only for people on the street)
const QUIET = [0x26304a, 0x1f2738, 0x4a4a32, 0x5a5638, 0x5a4030, 0x6e5440, 0x2c2c30, 0x3c3e46, 0x74695a, 0x8a8478];
const LEGS = [0x1c2030, 0x24262c, 0x18181b, 0x2a3348, 0x34414f, 0x3a3328, 0x4a4034, 0x44464c];
const LOUD = [0xd8402e, 0xe07a2a, 0xe8b428, 0xe06a8c, 0x2a9a94, 0xf1efe9, 0xc8283a];
export function quietLook(L) {
  const shows = L.top === 'tee' || L.top === 'shirt' || L.top === 'sailor' ? 'shirt' : 'jacket'; // (the one the models wear)
  const loud = chance(0.13), one = loud ? shows : null, seen = new Set();
  for (const k of ['jacket', 'shirt', 'legs', 'skirt', 'shoes', 'bagC', 'hatC', 'scarfC', 'headC', 'accC']) {
    const c = L[k];
    if (!c || k === one || seen.has(c)) continue;
    seen.add(c);
    c.getHSL(_hsl);
    // (trousers, skirts and shoes are dark, nearly all of them; white cloth is off-white, and not from head to foot)
    if (k !== shows && chance(k === 'shoes' ? 0.92 : 0.8)) vary(c.set(pick(LEGS)));
    else if (_hsl.s > 0.25 && _hsl.l > 0.12) { if (chance(0.45)) vary(c.set(pick(QUIET))); else c.setHSL(_hsl.h, _hsl.s * 0.42, _hsl.l * 0.7); }
    else if (_hsl.l > 0.6 && chance(0.5)) vary(c.set(pick(QUIET)));
    else c.setHSL(_hsl.h, _hsl.s * 0.8, Math.min(0.74, _hsl.l * 0.88));
  }
  if (loud) vary(L[one].set(pick(LOUD)));
  if (L.bottom === 'skirt' && L.top !== 'jacket' && L._vrm?.shape?.dress) L.skirt.copy(L.top === 'tee' || L.top === 'shirt' ? L.shirt : L.jacket);
  if (L._vrm?.shape?.suit) L.legs.copy(vary(L.jacket.set(pick([0x18181b, 0x1c2030, 0x24262c])))); // (leathers are black, or near it)
  L.hairC.getHSL(_hsl);
  if (_hsl.s > 0.2 && (_hsl.l > 0.42 || _hsl.s > 0.6) && chance(0.94)) L.hairC.set(pick(P.hair)); // (dyed hair once in a while)
  L._pk = null;
  return L;
}

// WHAT PEOPLE CARRY: umbrellas in the rain, shopping, a case, a phone held up. Each kind is one draw for the whole street,
// put in the hand the figure has there this frame, whichever tier draws it (chars/npcVrm.js, crowdModels.js).
const UMBS = [ // [cloth, second colour, pattern: 0 plain, 1 every other panel, 2 a band at the rim, 3 rings]
  [0x1f2636, 0x1f2636, 0], [0x24262c, 0x8a8f99, 2], [0xb02c34, 0xb02c34, 0], [0xe9e0cc, 0x2a3a5a, 2], [0x2f5a56, 0xe9e0cc, 1], [0xd98a2a, 0x3a2a22, 2], [0x4a4a78, 0xc8b8dc, 3], [0x5a4030, 0xd8c4a0, 1],
].map(([a, b, k]) => [new THREE.Color(a), new THREE.Color(b), k]);
export const umbrella = () => (chance(0.36) ? { clear: true, lift: Math.random() } : { of: pick(UMBS), lift: Math.random() });
const BAGS = [0xf1ead8, 0xf1ead8, 0xb58a5a, 0x1f2636, 0x8a2430, 0xe07a2a, 0x2f5a56, 0xd8c4a0].map((h) => new THREE.Color(h));
export const carry = (L) => (L.arch === 'office' && chance(0.7) ? { kind: 'case', c: pick([C(0x26221f), C(0x4a3222), C(0x24262c)]) } : { kind: 'bag', c: pick(BAGS), s: 0.72 + Math.random() * 0.32 });

function canopy() {
  // eight panels, taut between the ribs: each dips to its rim, and the rim draws in between two ribs
  const pos = [], uv = [], R = 0.5, ring = (t) => [Math.sin(t * 1.22) / Math.sin(1.22) * R, 0.8 - 0.23 * t * t], P3 = (a, t, dip) => { const [q, y] = ring(t); return [Math.sin(a) * q * (1 - 0.07 * dip * t), y - 0.012 * dip * (1 - t) + 0.02 * dip * t, Math.cos(a) * q * (1 - 0.07 * dip * t)]; };
  for (let i = 0; i < 8; i++) for (let h = 0; h < 2; h++) for (let k = 0; k < 4; k++) {
    const a0 = ((i + h / 2) / 8) * Math.PI * 2, a1 = ((i + (h + 1) / 2) / 8) * Math.PI * 2, d0 = h ? 1 : 0, d1 = h ? 0 : 1, t0 = k / 4, t1 = (k + 1) / 4;
    const A = P3(a0, t0, d0), B = P3(a0, t1, d0), D = P3(a1, t1, d1), E = P3(a1, t0, d1);
    pos.push(...A, ...B, ...D, ...A, ...D, ...E);
    const u0 = i + h / 2, u1 = i + (h + 1) / 2 - 1e-3;
    uv.push(u0, t0, u0, t1, u1, t1, u0, t0, u1, t1, u1, t0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}
// a phone: a slab with round corners
function slab(w, h, t, r) {
  const x = w / 2, y = h / 2, S = new THREE.Shape().moveTo(-x + r, -y).lineTo(x - r, -y).quadraticCurveTo(x, -y, x, -y + r).lineTo(x, y - r).quadraticCurveTo(x, y, x - r, y).lineTo(-x + r, y).quadraticCurveTo(-x, y, -x, y - r).lineTo(-x, -y + r).quadraticCurveTo(-x, -y, -x + r, -y);
  const lens = new THREE.BoxGeometry(0.024, 0.024, 0.004).translate(0.018, 0.053, -t / 2 - 0.001).toNonIndexed();
  return mergeGeometries([new THREE.ExtrudeGeometry(S, { depth: t, bevelEnabled: false, curveSegments: 3 }).translate(0, 0, -t / 2), lens]);
}
// what is on it: messages, as one sees them over a shoulder
function screens() {
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128; const g = cv.getContext('2d');
  g.fillStyle = '#e9eef6'; g.fillRect(0, 0, 64, 128); g.fillStyle = '#3c5a86'; g.fillRect(0, 0, 64, 16); g.fillStyle = '#ffffff'; g.fillRect(0, 114, 64, 14);
  [[0, 22, 38, 12], [1, 38, 42, 9], [0, 51, 30, 9], [0, 63, 44, 16], [1, 83, 34, 10], [1, 96, 46, 12]].forEach(([me, y, w, h]) => { g.fillStyle = me ? '#6fcf97' : '#ffffff'; g.fillRect(me ? 60 - w : 4, y, w, h); g.fillStyle = 'rgba(40,50,70,.45)'; g.fillRect((me ? 60 - w : 4) + 4, y + h / 2 - 1, w - 10, 2); });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function paperCup() {
  const part = (g, c) => { const n = g.attributes.position.count, k = new THREE.Color(c); g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [k.r, k.g, k.b]).flat(), 3)); return g; };
  return mergeGeometries([part(new THREE.CylinderGeometry(0.039, 0.029, 0.112, 14), 0xffffff), part(new THREE.CylinderGeometry(0.0375, 0.0335, 0.045, 14), 0x8a6a4c), part(new THREE.CylinderGeometry(0.036, 0.041, 0.013, 14).translate(0, 0.061, 0), 0x2b2724)]);
}
const CASES = [0x17181d, 0x17181d, 0x23262e, 0xe8e6e1, 0x6f7f96, 0xd9a3a8, 0x3f5a52, 0xb8a48a].map((h) => new THREE.Color(h)), CUPS = [0xf6f3ec, 0xf6f3ec, 0xe9dcc6, 0xc9d8cf].map((h) => new THREE.Color(h));
export class Carried {
  constructor(group, ramp, max = 160) {
    this.group = group; this.max = max; this.list = [];
    this.night = { value: 0 };
    const toon = (o) => new THREE.MeshToonMaterial({ gradientMap: ramp, ...o });
    const cloth = toon({ side: THREE.DoubleSide }), vinyl = toon({ side: THREE.DoubleSide, transparent: true, depthWrite: false, color: 0xfaf8f2 });
    cloth.onBeforeCompile = (sh) => {
      sh.vertexShader = 'attribute vec4 iSecond;\nvarying vec2 vPan;\nflat varying vec4 vSecond;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPan = uv; vSecond = iSecond;');
      sh.fragmentShader = 'varying vec2 vPan;\nflat varying vec4 vSecond;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  { float k = vSecond.a, on = k < 0.5 ? 0.0 : k < 1.5 ? mod(floor(vPan.x), 2.0) : k < 2.5 ? step(0.8, vPan.y) : step(0.5, fract(vPan.y * 3.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, vSecond.rgb, on);
    float rib = abs(fract(vPan.x + 0.5) - 0.5) * vPan.y; // the seams, and the shade under it
    diffuseColor.rgb *= mix(0.62, 1.0, smoothstep(0.01, 0.022, rib)) * (gl_FrontFacing ? 1.0 : 0.55); }`);
    };
    cloth.customProgramCacheKey = () => 'umbrella';
    vinyl.onBeforeCompile = (sh) => {
      sh.vertexShader = 'varying vec2 vPan;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPan = uv;');
      sh.fragmentShader = 'varying vec2 vPan;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  { float rib = abs(fract(vPan.x + 0.5) - 0.5) * vPan.y, edge = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition)));
    diffuseColor.a = 0.1 + 0.25 * edge * edge + 0.5 * (1.0 - smoothstep(0.008, 0.02, rib)) + 0.45 * step(0.93, vPan.y); }`);
    };
    vinyl.customProgramCacheKey = () => 'umbrella-clear';
    const G = canopy(), cyl = (r, h, y, n = 5) => new THREE.CylinderGeometry(r, r, h, n).translate(0, y, 0);
    const bag = mergeGeometries([new THREE.BoxGeometry(0.11, 0.3, 0.27).translate(0, -0.33, 0), ...[-1, 1].map((x) => new THREE.TorusGeometry(0.075, 0.007, 4, 8, Math.PI).rotateY(Math.PI / 2).scale(1, 1.7, 1).translate(x * 0.045, -0.185, 0))]).translate(0, 0.055, 0);
    const kase = mergeGeometries([new THREE.BoxGeometry(0.1, 0.27, 0.38).translate(0, -0.21, 0), new THREE.BoxGeometry(0.106, 0.02, 0.386).translate(0, -0.15, 0), new THREE.TorusGeometry(0.05, 0.011, 4, 8, Math.PI).rotateY(Math.PI / 2).translate(0, -0.07, 0)]);
    const screen = new THREE.MeshBasicMaterial({ map: screens(), toneMapped: false }), cupC = toon({ vertexColors: true });
    this.kinds = {
      cloth: this.kind(G, cloth, 4, true), clear: this.kind(G.clone(), vinyl), shaft: this.kind(mergeGeometries([cyl(0.009, 0.9, 0.4), new THREE.CylinderGeometry(0.018, 0.018, 0.13, 6).translate(0, -0.03, 0)]), toon({ color: 0x55585f })),
      bag: this.kind(bag, toon(), 0, true), case: this.kind(kase, toon(), 0, true),
      phone: this.kind(slab(0.072, 0.148, 0.0095, 0.011), toon(), 0, true), glass: this.kind(new THREE.PlaneGeometry(0.066, 0.142).translate(0, 0, 0.0051), new THREE.MeshBasicMaterial({ color: 0x0a0b0e })),
      screen: this.kind(new THREE.PlaneGeometry(0.0625, 0.136).translate(0, 0, 0.0057), screen), cup: this.kind(paperCup(), cupC, 0, true),
    };
  }
  kind(geo, mat, second = 0, tint = false) {
    const m = new THREE.InstancedMesh(geo, mat, this.max);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; m.visible = false; m.receiveShadow = !mat.transparent; m.castShadow = second > 0;
    if (tint) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    if (second) geo.setAttribute('iSecond', new THREE.InstancedBufferAttribute(new Float32Array(this.max * 4), 4).setUsage(THREE.DynamicDrawUsage));
    this.group.add(m);
    return m;
  }
  put(k, M, c = null, c2 = null, pat = 0) {
    const m = this.kinds[k], i = m.count;
    if (i >= this.max) return;
    m.count++; m.setMatrixAt(i, M);
    if (c) m.setColorAt(i, c);
    if (c2) { c2.toArray(m.geometry.attributes.iSecond.array, i * 4); m.geometry.attributes.iSecond.array[i * 4 + 3] = pat; }
  }
  // near: the figures (npcVrm.js NearCrowd), for where everybody's hands are
  end(near) {
    for (const m of Object.values(this.kinds)) m.count = 0;
    for (const s of this.list) {
      const sl = near?.slots.get(s.look), fig = sl?.fedNow && sl.fig.root.visible && sl.fig.grips ? sl.fig : null, h = s.look._an?.hand;
      let hold = null;
      if (fig) {
        fig.root.updateWorldMatrix(true, false); _hl.copy(fig.grips.left).applyMatrix4(fig.root.matrixWorld);
        if ((hold = fig.held)) _H.multiplyMatrices(fig.root.matrixWorld, fig.heldAt);
      } else if (h && h.t === near?.far.now) { _hl.copy(h.l); if ((hold = h.hold)) _H.copy(h.M); } else continue;
      if (hold === 'umb' && s.umb) {
        const u = s.umb; _B.copy(_H).scale(_s.set(1, 0.94 + u.lift * 0.16, 1));
        if (u.clear) this.put('clear', _B); else this.put('cloth', _B, ...(u.of || UMBS[0]));
        this.put('shaft', _B);
      } else if (hold === 'phone') {
        this.put('phone', _H, (s.look.caseC ||= pick(CASES))); this.put('glass', _H); if (actOf(s) !== 'call') this.put('screen', _H);
      } else if (hold === 'cup') this.put('cup', _H, (s.look.cupC ||= pick(CUPS)));
      if (s.bag && !s.sit && !(s.flee > 0 || s.down > 0)) {
        _q.setFromEuler(_e.set(0.1 * Math.sin((s.look._an?.phi || 0) * 6.28), -s.yaw, 0, 'YXZ'));
        const b = s.bag.s || 1;
        this.put(s.bag.kind, _B.compose(_hl, _q, _s.set(b, b, b)), s.bag.c);
      }
    }
    this.list.length = 0;
    for (const m of Object.values(this.kinds)) {
      m.visible = m.count > 0;
      if (!m.count) continue;
      for (const [a, n] of [[m.instanceMatrix, 16], [m.instanceColor, 3], [m.geometry.attributes.iSecond, 4]]) if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, m.count * n); a.needsUpdate = true; }
    }
  }
}
const _hl = new THREE.Vector3(), _H = new THREE.Matrix4();

const _B = new THREE.Matrix4(), _M = new THREE.Matrix4(), _J = new THREE.Matrix4(), _K = new THREE.Matrix4(), _R = new THREE.Matrix4();
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const WEAPON = new THREE.Color(0x2a2a30), GLASSES = new THREE.Color(0x1a1a20);
const EYE = new THREE.Color(P.eyes), WOOD = new THREE.Color(0x7a604a), CHAIR = new THREE.Color(0x3a3d44);
const SHINE = new THREE.Color(0xffffff), CHAIN = new THREE.Color(0xb8bcc4), STRAP = new THREE.Color(0x1a1a1e);
const _W = new THREE.Matrix4();
const HAT_CODE = { cap: 1, beanie: 2, bucket: 3, beret: 4 }; // which hat the hair is tucked under (personLook.js)

// the colours a look's zones take that the look itself doesn't name (trims, soles, prints), worked out once
const _dc = new THREE.Color();
function derive(L) {
  const dk = (c, k) => c.clone().multiplyScalar(k);
  return {
    trim: L.trim || dk(L.jacket, 0.62),
    string: L.trim || C(0xf2f2f2),
    rib: dk(L.shirt, 0.86),
    print: L.printC || L.shirt,
    sole: L.soleC || (L.shoes.getHSL(_hsl).l > 0.6 ? C(0xe8e8e8) : C(0xf4f4f4)),
    panel: L.panelC || L.shoes,
    bootSole: C(0x141416),
    band: L.trim || L.socks,
    pocket: dk(L.jacket, 0.78),
    strap: dk(L.bagC, 0.55),
    tie: L.headC || C(0xd8282e),
  };
}

export class PeopleRenderer {
  constructor(U, ramp, group, max) {
    this.max = max;
    const G = partGeometries(), out = personOutline(U);
    this.geo = G;
    this.hi = false; // the sculpted kit has arrived
    const twoSided = new Set(['skirt', 'hood', 'mask', 'coat', 'longSkirt', 'sailor', 'beret', 'vest', 'stripe']);
    const noLine = new Set(['eyes', 'skirt', 'longSkirt', 'coat', 'glasses', 'tie', 'sailor', 'ribbon', 'belt', 'eyesBig', 'eyeShine', 'brows', 'stripe', 'chain', 'thighStrap', 'crossbody', 'clip', 'band', 'vest', 'thighSock', 'bootShaft', 'phonesNeck', 'catEars']);
    const per = { thigh: 2, shin: 2, shoe: 2, upper: 2, fore: 2, hand: 2, chair: 2, thighWide: 2, shinWide: 2, shorts: 2, upperPuff: 2, forePuff: 2, sleeveCap: 2, thighSock: 2, boot: 2, bootShaft: 2, stripe: 2, upperJ: 2, foreJ: 2 };
    // one material per kind of part (same shader program); the head's samples the face atlas
    const pr = personRamp();
    this.mat = { s: personMaterial(U, pr), ds: personMaterial(U, pr, { side: THREE.DoubleSide }), face: personMaterial(U, pr, { face: true }) };
    this.twoSided = twoSided;
    this.m = {};
    this.carried = new Carried(group, ramp);
    for (const [k, geo] of Object.entries(G)) {
      const n = max * (per[k] || 1);
      const mat = k === 'head' ? this.mat.face : twoSided.has(k) ? this.mat.ds : this.mat.s;
      const mesh = new THREE.InstancedMesh(geo, mat, n);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.setColorAt(0, new THREE.Color());
      mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      // two more colours per person and part (a jacket's trim, a sneaker's sole, the eyes and brows) and a variant
      const c2 = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
      const c3 = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
      const misc = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('iCol2', c2); geo.setAttribute('iCol3', c3); geo.setAttribute('iMisc', misc);
      // small parts inside a bigger one's silhouette add nothing to the shadow but a draw call
      mesh.castShadow = !['eyes', 'eyesBig', 'eyeShine', 'brows', 'clip', 'stripe', 'chain', 'thighStrap', 'thighSock', 'bootShaft', 'crossbody', 'catEars', 'band',
        'phonesNeck', 'phonesH', 'crop', 'vest', 'sleeveCap', 'glasses', 'tie', 'ribbon', 'belt', 'collar', 'mask', 'scarf', 'neck', 'hand', 'phone',
        'head', 'hips', 'shoe', 'hood'].includes(k); // (the head is under its hair)
      mesh.frustumCulled = false;
      mesh.count = 0;
      group.add(mesh);
      let line = null;
      if (!noLine.has(k)) {
        line = new THREE.InstancedMesh(geo, out, n);
        line.instanceMatrix = mesh.instanceMatrix; // same transforms
        line.instanceColor = mesh.instanceColor; // tinted by the part's colour
        line.frustumCulled = false;
        line.count = 0;
        group.add(line);
      }
      this.m[k] = { mesh, line, n: 0, c2, c3, misc };
    }
    // the sculpted parts replace the simple ones as soon as they arrive (the simple ones stay as the fallback)
    loadPeopleKit().then((kit) => kit && this.upgrade(kit));
  }

  upgrade(kit) {
    for (const [k, geo] of Object.entries(kit)) {
      const v = this.m[k];
      if (!v) continue;
      for (const a of ['iCol2', 'iCol3', 'iMisc']) geo.setAttribute(a, v.mesh.geometry.getAttribute(a));
      v.mesh.geometry = geo;
      if (v.line) v.line.geometry = geo;
      // the kit's garments are closed shells with real thickness: no need to draw their insides
      if (this.twoSided.has(k)) v.mesh.material = this.mat.s;
    }
    this.hi = true;
  }

  // near: an optional tier that draws the closest people itself (chars/npcVrm.js): it sees every person first
  begin() { for (const v of Object.values(this.m)) v.n = 0; this.near?.begin(); }
  end() {
    this.near?.end();
    this.carried.end(this.near);
    for (const v of Object.values(this.m)) {
      v.mesh.count = v.n;
      // a part nobody is wearing this frame isn't drawn at all (not even set up for a draw of nothing)
      v.mesh.visible = v.n > 0;
      if (v.line) { v.line.count = v.n; v.line.visible = v.n > 0; }
      if (!v.n) continue;
      v.mesh.instanceMatrix.needsUpdate = true;
      v.mesh.instanceColor.needsUpdate = true;
      v.c2.needsUpdate = true; v.c3.needsUpdate = true; v.misc.needsUpdate = true;
    }
  }
  // one part: its matrix, its colour, and (for parts with zones) a second and third colour and a variant
  put(k, M, col, c2 = col, c3 = col, misc = 0, sk = 0) {
    const v = this.m[k];
    if (v.n >= v.mesh.instanceMatrix.count) return;
    const i = v.n;
    v.mesh.setMatrixAt(i, M);
    v.mesh.setColorAt(i, col);
    c2.toArray(v.c2.array, i * 3);
    c3.toArray(v.c3.array, i * 3);
    v.misc.array[i * 2] = misc;
    v.misc.array[i * 2 + 1] = sk; // 1: this part is bare skin (warm shade); its kit mesh's skin zones only count then
    v.n++;
  }
  // local joint transform: J = parent · T(x, y, z) · R(rx, ry, rz)
  joint(out, parent, x, y, z, rx = 0, ry = 0, rz = 0) {
    _e.set(rx, ry, rz);
    _R.makeRotationFromEuler(_e).setPosition(x, y, z);
    return out.multiplyMatrices(parent, _R);
  }

  // one person. s: { pos, yaw, scale, look, gait: 0 idle..1 walk..2 run, phase, spin (lying), sit (0..1), lean, armsUp,
  //   film (a phone held up at you), cower (crouched, arms over the head) }
  draw(s) {
    // everyone is a VRoid character now (chars/npcVrm.js, near and distant tiers): the old sculpted kit figures
    // are no longer drawn. Whoever the VRoid tiers don't take this frame (past their range, or beyond how many
    // they hold) is simply not drawn
    if (this.near?.enabled) {
      if (this.near.take(s) && (s.umb || s.bag || ACTS[actOf(s)]?.hold || s.look._an?.held || this.near.slots.get(s.look)?.fig.holds)) this.carried.list.push(s);
      return;
    }
    if (this.near?.take(s)) return;
    const L = s.look, sc = s.scale * (L.size || 1), ph = s.phase, g = s.gait, bw = L.build || 1;
    const D = L.derived ||= derive(L), SK = L.skin;
    const bottom = L.bottom || (L.outfit === 'skirt' ? 'skirt' : 'trousers');
    const top = L.top || (L.jacketOn ? (L.hood ? 'hoodie' : 'jacket') : 'shirt');
    const skirtish = bottom === 'skirt' || bottom === 'longSkirt', wide = bottom === 'wide', shorts = bottom === 'shorts';
    const outer = top === 'jacket' || top === 'blazer' || top === 'hoodie' || top === 'puffer' || top === 'coat' || top === 'crop' || top === 'track';
    const walk = Math.min(1, g), run = Math.max(0, g - 1);
    const sw = Math.sin(ph) * (0.42 * walk + 0.4 * run);
    const bob = g > 0.05 ? Math.abs(Math.cos(ph)) * (0.03 + 0.05 * run) : Math.sin(ph * 0.3) * 0.004;
    const sit = s.sit || (s.cower > 0 ? 1 : 0); // cowering: a crouch
    _e.set(-(s.spin || 0), -s.yaw, 0, 'YXZ');
    _q.setFromEuler(_e);
    _B.compose(_p.set(s.pos.x, s.pos.y + bob - sit * (HIP - 0.47) + (s.spin ? 0.13 : 0), s.pos.z), _q, _s.set(sc, sc, sc));
    // legs (knees bend on the back-swing; seated: thighs forward, shins down)
    for (const side of [-1, 1]) {
      const a = side * sw;
      const knee = sit ? -Math.PI / 2 : -Math.max(0, -Math.sin(ph + (side > 0 ? Math.PI : 0) + 0.6)) * (0.55 + 0.7 * run) - 0.04;
      const thighA = sit ? Math.PI / 2 - 0.05 : a;
      this.joint(_J, _B, side * 0.085 * bw, HIP, 0, thighA, 0, side * -0.03);
      this.put(wide ? 'thighWide' : 'thigh', _J, skirtish || shorts ? SK : L.legs, undefined, undefined, 0, skirtish || shorts ? 1 : 0);
      if (shorts) this.put('shorts', _J, L.legs);
      if (L.thighHigh && (skirtish || shorts)) this.put('thighSock', _J, L.socks, D.band);
      if (L.strap && side > 0 && (skirtish || shorts)) this.put('thighStrap', _J, STRAP);
      this.joint(_K, _J, 0, -THIGH, 0, knee);
      const shinC = skirtish || (shorts && L.thighHigh) ? L.socks : shorts ? SK : L.legs;
      this.put(wide ? 'shinWide' : 'shin', _K, shinC, undefined, undefined, 0, shinC === SK ? 1 : 0);
      if (L.boots) { this.put('boot', _K, L.shoes, D.bootSole, D.bootSole); if (!wide) this.put('bootShaft', _K, L.shoes, CHAIN); } else this.put('shoe', _K, L.shoes, D.sole, D.panel);
    }
    // body
    const lean = (s.lean || 0) + run * 0.22 + (sit ? -0.08 : 0) + (s.cower > 0 ? 0.45 : 0) + (L.old && !sit ? 0.12 : 0);
    const widen = _W.makeScale(bw, 1, 0.88 + 0.12 * bw);
    this.joint(_J, _B, 0, HIP, 0, 0);
    _J.multiply(widen);
    this.put('hips', _J, skirtish ? L.skirt : L.legs);
    if (L.chain) this.put('chain', _J, CHAIN);
    if (skirtish) { this.joint(_K, _B, 0, HIP + 0.1, 0, sit ? 0.9 : 0); this.put(bottom, _K.multiply(widen), L.skirt); }
    this.joint(_J, _B, 0, HIP, 0, -lean); // torso frame
    const T = _M.copy(_J); // (the arms hang from the unscaled frame)
    _J.multiply(widen);
    this.put(L.fem ? 'torsoF' : 'torso', _J, L.shirt, D.rib, D.print);
    if (top === 'jacket' || top === 'blazer' || top === 'track') this.put('jacket', _J, L.jacket, D.trim);
    else if (top === 'hoodie') this.put('hoodie', _J, L.jacket, D.string);
    else if (top === 'crop') this.put('crop', _J, L.jacket, D.trim);
    else if (top === 'vest') this.put('vest', _J, L.jacket, D.pocket);
    else if (top === 'puffer') this.put('puffer', _J, L.jacket);
    else if (top === 'coat') {
      this.put('coat', _J, L.jacket); this.put('collar', _J, L.jacket);
      if (L.belt) this.put('belt', _J, L.beltC ||= L.jacket.clone().multiplyScalar(0.6));
    } else if (top === 'sailor') { this.put('sailor', _J, L.jacket); this.put('ribbon', _J, L.ribbonC || L.jacket); }
    if (top === 'hoodie') this.put('hood', _J, L.jacket);
    if (L.tie) this.put('tie', _J, L.tieC || L.jacket);
    if (L.bag === 'backpack') this.put('backpack', _J, L.bagC, D.strap);
    if (L.bag === 'crossbody') this.put('crossbody', _J, L.bagC);
    // arms swing opposite the legs; elbows bent a little (more when running)
    for (const side of [-1, 1]) {
      const film = s.film > 0 && side > 0, cower = s.cower > 0;
      const own = side > 0 ? s.armR : s.armL; // a fighter's arm, posed by its move
      const a = own != null ? own : cower ? 2.55 : film ? 1.3 : sit ? 0.7 : -side * sw * 0.85 + (s.armsUp || 0);
      const puff = top === 'puffer';
      this.joint(_K, T, side * (puff ? 0.205 : this.hi ? (L.fem ? 0.168 : 0.178) : 0.19) * bw, SHOULDER - HIP, 0, a, 0, side * (this.hi ? 0.065 + (outer ? 0.035 : 0) + (puff ? 0.06 : 0) : 0.1 + (outer ? 0.04 : 0) + (puff ? 0.05 : 0)));
      const sleeve = outer ? L.jacket : L.shirt, bare = top === 'tee';
      const jk = outer && !puff;
      this.put(puff ? 'upperPuff' : jk ? 'upperJ' : 'upper', _K, bare ? SK : sleeve, D.trim, undefined, 0, bare ? 1 : 0);
      if (bare) this.put('sleeveCap', _K, L.shirt);
      if (top === 'track' || (top === 'crop' && L.trim)) { _R.makeScale(side, 1, 1); this.put('stripe', _R.premultiply(_K), L.trim || L.shirt); }
      const elbow = own != null ? (side > 0 ? s.elbowR : s.elbowL) ?? 0.3 : cower ? 1.9 : film ? 1.25 : sit ? 0.6 : 0.25 + run * 0.9;
      this.joint(_R.identity(), _K, 0, -UPPER, 0, elbow);
      const fore = _R.clone();
      this.put(puff ? 'forePuff' : jk ? 'foreJ' : 'fore', fore, bare ? SK : sleeve, D.trim, undefined, 0, bare ? 1 : 0);
      this.put('hand', fore, SK, SK, SK, 0, 1);
      if (film || (side > 0 && s.phone)) this.put('phone', fore, PHONE);
      if (side > 0 && s.weapon) {
        this.put(s.weapon, fore, s.weaponC || WEAPON);
        // where the weapon's business end is, in the world (the tell's glint sits there)
        const len = this.geo[s.weapon].userData.len;
        if (s.tip) s.tip.copy(len ? _p.copy(WEAPON_TIP).multiplyScalar(len).add(_s.set(0, -FORE - 0.02, 0)) : _p.set(0, -FORE - 0.2, 0)).applyMatrix4(fore);
      }
      if ((L.bag === 'shoulderBag' || L.bag === 'tote' || L.bag === 'crossbody') && side > 0) { this.joint(_R, T, 0.2 * bw + (puff ? 0.03 : 0), SHOULDER - HIP - 0.08, 0.02, 0, 0, 0.05); this.put(L.bag === 'crossbody' ? 'shoulderBag' : L.bag, _R, L.bagC, D.strap); }
    }
    // head: neck, face, eyes, hair
    this.joint(_K, T, 0, HEAD - HIP - 0.13, 0);
    this.put('neck', _K, SK, SK, SK, 0, 1);
    if (L.scarf) this.put('scarf', _K, L.scarfC);
    if (L.neckPhones) this.put('phonesNeck', _K, L.accC);
    this.joint(_K, T, 0, HEAD - HIP, -run * 0.03, run * 0.15 - (s.look2 || 0), s.turn || 0, 0);
    const hs = this.hi ? 1.0 : 1.08; // the sculpted head and hair carry their own volume
    _K.multiply(_W.makeScale(hs, hs, hs));
    this.put('head', _K, SK, L.eyeC || EYE, L.hairC, L.face ?? (L.fem ? 0 : 1), 1);
    if (this.hi) { /* the face (eyes, brows, mouth) is in the head's atlas */ } else if (L.eyeC) {
      this.put('eyesBig', _K, L.eyeC);
      this.put('eyeShine', _K, SHINE);
      this.put('brows', _K, L.browC ||= L.hairC.clone().multiplyScalar(0.55));
    } else this.put('eyes', _K, EYE);
    this.put(L.hair, _K, L.hairC, D.tie, undefined, this.hi && L.hat ? HAT_CODE[L.hat] || 0 : 0); // (the shader tucks the hair under the kit's hat)
    if (L.hat) this.put(L.hat, _K, L.hatC); // (the kit's hats are cut to sit over the fuller hair)
    if (L.headAcc && !L.hat) this.put(L.headAcc, _K, L.headC || L.accC);
    if (L.phones) this.put('phonesH', _K, L.accC);
    if (L.glasses) this.put('glasses', _K, GLASSES);
    if (s.mask || L.faceMask) this.put('mask', _K, s.mask || L.faceMask);
  }

  // a café table with two chairs (x, y, z: table foot; yaw: the line through both chairs)
  table(x, y, z, yaw) {
    _e.set(0, -yaw, 0); _q.setFromEuler(_e);
    _B.compose(_p.set(x, y, z), _q, _s.set(1, 1, 1));
    this.put('table', _B, WOOD);
    for (const side of [-1, 1]) {
      this.joint(_M, _B, side * 0.62, 0, 0, 0, side * Math.PI / 2, 0);
      this.put('chair', _M, CHAIR);
    }
  }
}
