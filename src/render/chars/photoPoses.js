// PHOTO POSES for the player's VRM: full-body poses on the normalized humanoid, laid over the frozen idle in photo
// mode, plus a facial expression. Conventions as in poses.js: the character faces +Z; +X on a thigh lifts it forward;
// spine +X tips back; left arm +Z lowers it (right −Z) and −Y swings it forward (right +Y). Measured here: the upper
// arm's X twist chooses where a bent elbow takes the hand (right −1.5 / left +1.5: hand on the hip; the opposite: hand
// up by the head); forearm bend is +Y on the right, −Y on the left; fingers close towards the palm on Z (left +, right −),
// and a thumb comes in across the palm on Y the same way round (left +, right −). scripts/creator-lab/hands.html shows them.
// Each pose may also drop the hips (dy, metres) for crouches.
// The street menu's poses are here too (MENU_POSES), with the mover that takes the body from one to the next.
import * as THREE from 'three';
import { twoBoneIK } from './handIK.js';
import { phoneGrip, handFor } from './phoneGrip.js';

const HIP_L = { leftUpperArm: [-1.5, 0, 0.9], leftLowerArm: [0, -1.9, 0] };
const HIP_R = { rightUpperArm: [-1.5, 0, -0.9], rightLowerArm: [0, 1.9, 0] };
const DOWN_L = { leftUpperArm: [0, 0.05, 1.2], leftLowerArm: [0, -0.15, 0] };
const DOWN_R = { rightUpperArm: [0, -0.05, -1.2], rightLowerArm: [0, 0.15, 0] };
const curl = (side, fingers, k) => Object.fromEntries(fingers.flatMap((f) => ['Proximal', 'Intermediate', 'Distal']
  .map((j) => [`${side}${f}${j}`, [0, 0, side === 'left' ? k : -k]])));
// a thumb: laid over closed fingers (1), or only relaxed (0.3)
const thumb = (side, k) => { const o = side === 'left' ? 1 : -1; return { [`${side}ThumbMetacarpal`]: [-0.95 * k, 0.35 * k * o, 0.1 * k * o], [`${side}ThumbProximal`]: [-0.3 * k, 0.5 * k * o, 0.35 * k * o], [`${side}ThumbDistal`]: [-0.2 * k, 0.6 * k * o, 0.3 * k * o] }; };
const fist = (side) => ({ ...curl(side, ['Index', 'Middle', 'Ring', 'Little'], 1.45), ...thumb(side, 1) });
const FIST_R = fist('right'), FIST_L = fist('left');
const PEACE_R = { ...curl('right', ['Ring', 'Little'], 1.5), rightIndexProximal: [0, 0.2, 0], rightMiddleProximal: [0, -0.14, 0], ...thumb('right', 1) };
const PEACE_ARM = { rightUpperArm: [1.5, 0.1, -0.7], rightLowerArm: [0, 1.95, 0], rightHand: [-0.9, 0, 0.1], ...PEACE_R };
const STANCE = { leftUpperLeg: [0, 0, -0.1], rightUpperLeg: [0, 0, 0.1], leftFoot: [0, 0, 0.1], rightFoot: [0, 0, -0.1] };

export const PHOTO_POSES = {
  hero: { name: 'HERO', bones: { ...STANCE, ...HIP_L, ...HIP_R, spine: [0.05, 0, 0], neck: [-0.05, 0, 0], head: [-0.06, 0.15, 0.06] } },
  peace: {
    name: 'PEACE', bones: {
      ...HIP_L, ...PEACE_ARM,
      hips: [0, 0.12, 0.04], spine: [0, -0.1, -0.05], head: [0, -0.1, -0.18], leftUpperLeg: [0, 0, -0.03], rightUpperLeg: [0.12, 0, 0.12], rightLowerLeg: [-0.2, 0, 0],
    },
  },
  wave: { name: 'WAVE', bones: { ...DOWN_L, rightUpperArm: [1.5, 0, 1.05], rightLowerArm: [0, 1.0, 0], rightHand: [0, 0, 0.15], hips: [0, 0, 0.05], head: [0, 0.1, -0.08], leftUpperLeg: [0, 0, -0.05] } },
  cool: {
    name: 'CROSS', bones: {
      ...STANCE, leftUpperArm: [0, -0.55, 1.05], leftLowerArm: [0, -2.15, 0], rightUpperArm: [0, 0.6, -1.0], rightLowerArm: [0, 2.15, 0],
      spine: [0.06, 0, 0], head: [-0.08, -0.25, 0],
    },
  },
  look: {
    name: 'LOOK BACK', bones: {
      ...DOWN_L, ...HIP_R, hips: [0, -0.35, 0], spine: [0, 0.3, 0], chest: [0, 0.3, 0], neck: [0, 0.35, 0], head: [0.05, 0.35, 0.08],
      leftUpperLeg: [0.15, 0, 0], leftLowerLeg: [-0.3, 0, 0], leftFoot: [0.15, 0, 0],
    },
  },
  fight: {
    name: 'FIGHT', bones: {
      leftUpperLeg: [0.55, 0, -0.25], leftLowerLeg: [-0.8, 0, 0], leftFoot: [0.25, 0, 0], rightUpperLeg: [-0.15, 0, 0.3], rightLowerLeg: [-0.55, 0, 0], rightFoot: [0.3, 0, 0],
      hips: [0, 0.45, 0], spine: [-0.15, -0.2, 0], chest: [0, -0.15, 0], head: [0, -0.3, 0],
      leftUpperArm: [0, -0.9, 0.75], leftLowerArm: [0, -1.9, 0], rightUpperArm: [0, 0.55, -1.0], rightLowerArm: [0, 2.3, 0],
      ...FIST_R, ...FIST_L,
    },
    dy: -0.1,
  },
  crouch: {
    name: 'CROUCH', bones: {
      leftUpperLeg: [1.7, 0, -0.3], rightUpperLeg: [1.55, 0, 0.3], leftLowerLeg: [-2.3, 0, 0], rightLowerLeg: [-2.2, 0, 0], leftFoot: [0.6, 0, 0], rightFoot: [0.6, 0, 0],
      spine: [-0.35, 0, 0], chest: [-0.1, 0, 0], neck: [0.25, 0, 0], head: [0.2, 0, 0.1],
      leftUpperArm: [0, -0.9, 1.05], leftLowerArm: [0, -0.9, 0], ...PEACE_ARM,
    },
    dy: -0.42,
  },
};

export const FACES = [['NONE', null], ['SMILE', { happy: 1 }], ['WINK', { happy: 0.6, blinkLeft: 1 }], ['ANGRY', { angry: 1 }], ['SHOCK', { surprised: 1 }], ['CALM', { relaxed: 1 }]];
// every pose starts from a neutral body, so nothing of a frozen mid-stride frame shows through
const NEUTRAL = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head', 'leftUpperLeg', 'rightUpperLeg', 'leftLowerLeg', 'rightLowerLeg', 'leftFoot', 'rightFoot',
  'leftShoulder', 'rightShoulder', 'leftUpperArm', 'rightUpperArm', 'leftLowerArm', 'rightLowerArm', 'leftHand', 'rightHand'];
const EXPR = ['happy', 'angry', 'sad', 'relaxed', 'surprised', 'blink', 'blinkLeft', 'blinkRight'];

// an onPose hook for this pose and face, laid after whatever the character was already doing
export function photoPose(ch, key, face, prev) {
  const P = PHOTO_POSES[key], H = ch.vrm.humanoid, hips = H.getNormalizedBoneNode('hips');
  const base = hips.position.y;
  const fn = (dt) => {
    prev?.(dt);
    if (P) {
      for (const b of NEUTRAL) H.getNormalizedBoneNode(b)?.rotation.set(0, 0, 0);
      for (const [b, r] of Object.entries(P.bones)) { const n = H.getNormalizedBoneNode(b); if (n) n.rotation.set(r[0], r[1], r[2]); }
      hips.position.y = base + (P.dy || 0);
    }
    const em = ch.vrm.expressionManager;
    if (em && face) for (const e of EXPR) em.setValue(e, face[e] || 0);
  };
  fn.restore = () => { hips.position.y = base; const em = ch.vrm.expressionManager; if (em) for (const e of EXPR) em.setValue(e, 0); };
  return fn;
}

// ---------------- THE STREET MENU'S POSES
// One per entry (ui/pauseMenu.js). As above, plus: yaw (the whole body turned, 0 facing you), pitch (tipped forward),
// near (drawn that much larger), x (aside on a narrow screen, in heights), reach (hands led by IK, because arms differ from one character to the next: to a bone and
// off it, or at a spot on the ground), air (no foot on the ground) and move (what keeps going).
const LOOSE = Object.assign({}, ...['left', 'right'].map((s) => ({ ...curl(s, ['Index'], 0.22), ...curl(s, ['Middle'], 0.3), ...curl(s, ['Ring', 'Little'], 0.38), ...thumb(s, 0.3) })));
const PINCH_R = { ...curl('right', ['Middle', 'Ring', 'Little'], 0.9), ...curl('right', ['Index'], 0.6), ...thumb('right', 0.6) };

const POCKET_L = { leftUpperArm: [-0.35, 0.25, 1.2], leftLowerArm: [0, -0.5, 0] };

export const MENU_POSES = {
  // the street: low over the front leg, about to go
  resume: {
    yaw: 0.5, face: { happy: 0.45 }, bones: {
      ...LOOSE, ...FIST_R, ...FIST_L, hips: [-0.16, -0.1, 0.1], spine: [-0.2, 0.2, 0], chest: [-0.06, 0.16, 0], neck: [0.16, -0.25, 0], head: [0.14, -0.4, 0.05],
      leftUpperLeg: [1.05, 0, -0.16], leftLowerLeg: [-0.95, 0, 0], leftFoot: [0.05, 0, 0.1], rightUpperLeg: [-0.42, 0, 0.22], rightLowerLeg: [-0.5, 0, 0], rightFoot: [0.35, 0, -0.1],
      leftUpperArm: [0, 0.75, 1.0], leftLowerArm: [0, -1.35, 0], rightUpperArm: [0, 0.95, -0.85], rightLowerArm: [0, 1.75, 0], leftHand: [0.8, 0, 0], rightHand: [0.8, 0, 0], // (runner's fists: thumbs up)
    },
  },
  // taken from the menu: off the ground, one knee up, out along the falling line
  leap: {
    yaw: 0.75, pitch: 0.3, air: true, face: { happy: 0.9 }, bones: {
      ...LOOSE, hips: [-0.1, 0, 0.12], spine: [-0.2, 0, 0], neck: [0.2, -0.1, 0], head: [0.2, -0.3, 0],
      leftUpperLeg: [1.65, 0, -0.1], leftLowerLeg: [-1.9, 0, 0], leftFoot: [-0.3, 0, 0], rightUpperLeg: [-0.55, 0, 0.12], rightLowerLeg: [-0.85, 0, 0], rightFoot: [-0.6, 0, 0],
      leftUpperArm: [0, 0.7, 0.5], leftLowerArm: [0, -0.7, 0], rightUpperArm: [0, 1.1, 0.35], rightLowerArm: [0, 0.35, 0],
    },
  },
  // the map: down on one knee, a hand to the ground, looking up at where to drop
  map: {
    yaw: 1.0, near: 1.22, x: -0.1, face: { angry: 0.15 }, bones: {
      ...LOOSE, hips: [-0.2, 0, 0], spine: [-0.34, -0.1, 0], chest: [-0.16, -0.12, 0], neck: [0.36, -0.2, 0], head: [0.3, -0.42, 0.04],
      leftUpperLeg: [1.95, 0, -0.4], leftLowerLeg: [-1.95, 0, 0], leftFoot: [0.25, 0, 0.25], rightUpperLeg: [0.45, 0, 0.3], rightLowerLeg: [-1.95, 0, 0], rightFoot: [-0.35, 0, 0],
      leftUpperArm: [0, -0.8, 0.75], leftLowerArm: [0, -0.8, 0], rightUpperArm: [0, 0.6, -1.1], rightLowerArm: [0, 0.2, 0], rightHand: [0, 0, 0.9],
    },
    reach: [{ hand: 'right', at: [-0.27, 0.07, 0.3] }, { hand: 'left', to: 'leftLowerLeg', off: [0.02, 0.07, 0.07] }],
  },
  // the squad: walking off, looking back over the shoulder, a hand up: come on
  squad: {
    yaw: 2.05, face: { happy: 0.6 }, bones: {
      ...LOOSE, hips: [0, 0, -0.04], spine: [0.02, -0.32, 0], chest: [0, -0.36, 0], neck: [0, -0.45, 0.04], head: [0.04, -0.62, 0.1],
      leftUpperLeg: [-0.38, 0, -0.03], leftLowerLeg: [-0.35, 0, 0], leftFoot: [0.55, 0, 0], rightUpperLeg: [0.36, 0, 0.03], rightLowerLeg: [-0.1, 0, 0], rightFoot: [-0.18, 0, 0],
      ...POCKET_L, rightUpperArm: [1.5, 0, 0.55], rightLowerArm: [0, 1.25, 0], rightHand: [0, 0, -0.25],
    },
  },
  // the garage: hip out, keys going up and down
  garage: {
    yaw: -0.3, face: { happy: 0.7 }, bones: {
      ...LOOSE, ...HIP_L, hips: [0, 0.1, 0.13], spine: [0.04, 0, -0.15], chest: [0, -0.05, -0.06], neck: [0, -0.1, 0.04], head: [0.05, 0.05, 0.12],
      leftUpperLeg: [0.12, 0, -0.3], leftLowerLeg: [-0.2, 0, 0], leftFoot: [0.06, 0, 0.16], rightUpperLeg: [0, 0, -0.06], rightFoot: [0, 0, -0.08],
      rightUpperArm: [0.6, 0.55, -0.95], rightLowerArm: [0, 1.25, 0], rightHand: [0.9, 0, 0.6],
    },
    // (the forearm throws and gives with the catch)
    move: (R, t) => { const u = (t % TOSS) / TOSS; const k = u < 0.12 ? Math.sin((u / 0.12) * Math.PI) * 0.22 : u > 0.86 ? -Math.sin(((u - 0.86) / 0.14) * Math.PI) * 0.12 : 0; R('rightLowerArm', 0, k, k * 0.8); R('head', k * 0.3, 0, 0); },
  },
  // the phone: a hand in the pocket, reading what came in
  phone: {
    yaw: 0.45, face: { relaxed: 0.25 }, bones: {
      ...LOOSE, hips: [0.03, -0.1, -0.1], spine: [0.05, 0, 0.12], chest: [-0.05, 0, 0.03], neck: [-0.16, -0.05, -0.04], head: [-0.24, -0.08, -0.05],
      leftUpperLeg: [-0.05, 0, 0.04], leftFoot: [0, 0, 0.04], rightUpperLeg: [0.32, 0, 0.2], rightLowerLeg: [-0.5, 0, 0], rightFoot: [0.18, 0, -0.1],
      ...POCKET_L, rightUpperArm: [0.4, 0.55, -1.15], rightLowerArm: [0, 1.85, 0], rightHand: [0.3, 0, 0.1], ...PINCH_R,
    },
    reach: [{ hand: 'left', to: 'hips', off: [0.1, -0.01, 0.085] }, ],
    phone: [-0.1, 0.06, 0.31], // (where it is, from the chest: the hand and its fingers go where that puts them)
  },
  // home: a finger to the sky, where the station goes over
  eden: {
    yaw: 0.35, face: { relaxed: 0.5 }, bones: {
      ...LOOSE, ...curl('left', ['Middle', 'Ring', 'Little'], 1.45), leftIndexProximal: [0, 0, 0], leftIndexIntermediate: [0, 0, 0], leftIndexDistal: [0, 0, 0], ...thumb('left', 1),
      hips: [0, -0.05, 0.1], spine: [0.1, 0, -0.08], chest: [0.1, 0, -0.04], neck: [0.2, 0, -0.05], head: [0.18, 0.1, -0.1],
      leftUpperLeg: [0.05, 0, -0.06], leftFoot: [0, 0, 0.03], rightUpperLeg: [0.12, 0, 0.26], rightLowerLeg: [-0.2, 0, 0], rightFoot: [0.06, 0, -0.16],
      ...HIP_R, leftUpperArm: [0, -0.25, -1.3], leftLowerArm: [0, -0.1, 0],
    },
  },
  // settings: straightening a cuff
  settings: {
    yaw: 0.3, face: { relaxed: 0.3 }, bones: {
      ...LOOSE, ...PINCH_R, ...FIST_L, hips: [0, -0.1, 0.05], spine: [-0.02, -0.05, -0.05], neck: [-0.1, 0, 0], head: [-0.14, 0.2, -0.06],
      leftUpperLeg: [0.1, 0, -0.2], leftLowerLeg: [-0.12, 0, 0], leftFoot: [0, 0, 0.16], rightUpperLeg: [-0.06, 0, 0.1], rightFoot: [0.06, 0, -0.08],
      leftUpperArm: [0, -0.95, 1.05], leftLowerArm: [0, -1.05, 0], leftHand: [0, 0, 0.2], rightUpperArm: [0, 0.65, -0.95], rightLowerArm: [0, 1.75, 0],
    },
    reach: [{ hand: 'left', to: 'chest', off: [0.02, -0.06, 0.36] }, { hand: 'right', to: 'leftHand', off: [0.05, -0.03, 0.06] }],
    move: (R, t) => { const k = Math.max(0, Math.sin(t * 1.9)) ** 6; R('leftHand', k * 0.45, 0, 0); },
  },
};
export const TOSS = 1.15; // seconds between two throws of the keys

const FINGERS = ['left', 'right'].flatMap((s) => ['Thumb', 'Index', 'Middle', 'Ring', 'Little'].flatMap((f) => (f === 'Thumb' ? ['Metacarpal', 'Proximal', 'Distal'] : ['Proximal', 'Intermediate', 'Distal']).map((j) => `${s}${f}${j}`)));
const MOVED = [...NEUTRAL, ...FINGERS], _t = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _qr = new THREE.Quaternion(), _qh = new THREE.Quaternion();

// Takes a character through MENU_POSES: from wherever the body is to the next pose in `s` seconds, 8% past it and back,
// then only breath and blinking. Used as its onPose hook, so its own clips do not show through.
export class PoseMover {
  constructor(ch, { calm = false } = {}) {
    const H = (this.H = ch.vrm.humanoid);
    this.ch = ch; this.calm = calm; this.t = 0; this.held = 0; this.k = 1; this.dur = 0.2;
    this.n = MOVED.map((b) => [b, H.getNormalizedBoneNode(b)]).filter(([, n]) => n);
    this.by = Object.fromEntries(this.n.map(([b, n], i) => [b, i]));
    this.cur = this.n.map(() => [0, 0, 0]); this.from = this.n.map(() => [0, 0, 0]); this.to = this.n.map(() => [0, 0, 0]);
    this.b = { dy: 0, yaw: 0, pitch: 0, near: 1, x: 0 }; this.b0 = { ...this.b }; this.b1 = { ...this.b };
    this.hips = H.getNormalizedBoneNode('hips');
    this.rest = new THREE.Vector3().fromArray(H.normalizedRestPose?.hips?.position || this.hips.position.toArray());
    this.size = this.rest.y / 0.9; // (a crouch drops as far as this body's legs are long)
    this.add = (b, x, y, z) => { const n = this.n[this.by[b]]?.[1]; if (n) { n.rotation.x += x; n.rotation.y += y; n.rotation.z += z; } };
  }
  go(key, s = 0.2) {
    const P = (this.P = MENU_POSES[key] || MENU_POSES.resume);
    this.key = key; this.held = 0; this.k = 0; this.dur = this.calm ? 0.001 : s;
    this.n.forEach(([b], i) => { this.from[i] = this.cur[i].slice(); this.to[i] = P.bones[b] || [0, 0, 0]; });
    this.b0 = { ...this.b }; this.b1 = { dy: P.air ? 0 : this.stand(), yaw: P.yaw || 0, pitch: P.pitch || 0, near: P.near || 1, x: P.x || 0 };
  }
  // how far the hips drop so that the lowest of toes, heels and knees is on the ground in the pose to come
  stand() {
    const g = (b) => this.H.getNormalizedBoneNode(b), S = this.ch.vrm.scene, y = (b) => S.worldToLocal(g(b).getWorldPosition(_t)).y;
    const at = ['leftFoot', 'rightFoot', 'leftToes', 'rightToes', 'leftLowerLeg', 'rightLowerLeg'].filter(g);
    this.hips.position.copy(this.rest);
    if (!this.floor) { for (const [, n] of this.n) n.rotation.set(0, 0, 0); this.hips.parent.updateWorldMatrix(true, true); this.floor = at.map((b) => (/Leg/.test(b) ? 0.055 * this.size : y(b))); }
    this.n.forEach(([, n], i) => n.rotation.set(...this.to[i]));
    this.hips.parent.updateWorldMatrix(true, true);
    return -Math.min(...at.map((b, i) => y(b) - this.floor[i]));
  }
  pose(dt) {
    this.t += dt; this.held += dt;
    this.k = Math.min(1, this.k + dt / this.dur);
    const u = this.k - 1, e = 1 + 2.5 * u * u * u + 1.5 * u * u, sm = Math.min(1, Math.max(0, e)); // (e passes 1 by 8%)
    this.n.forEach(([, n], i) => { const a = this.from[i], b = this.to[i], c = this.cur[i]; for (let k = 0; k < 3; k++) c[k] = a[k] + (b[k] - a[k]) * e; n.rotation.set(c[0], c[1], c[2]); });
    for (const k in this.b) this.b[k] = this.b0[k] + (this.b1[k] - this.b0[k]) * e;
    this.hips.position.copy(this.rest); this.hips.position.y += this.b.dy;
    // breath: the ribs open, the shoulders rise, the head stays level
    const br = Math.sin(this.t * 1.7);
    this.add('chest', 0.014 * br, 0, 0); this.add('spine', 0.008 * br, 0, 0); this.add('neck', -0.016 * br, 0, 0);
    this.add('leftShoulder', 0, 0, -0.018 * br); this.add('rightShoulder', 0, 0, 0.018 * br);
    if (!this.calm) this.P?.move?.(this.add, this.held);
    for (const R of this.P?.reach || []) {
      const g = (b) => this.H.getNormalizedBoneNode(R.hand + b);
      this.hips.parent.updateWorldMatrix(true, true);
      const [x, y, z] = R.off || R.at; _t.set(-x, y, -z).multiplyScalar(this.size); // (written with +Z in front and +X to his left; the rig itself has both the other way)
      twoBoneIK(g('UpperArm'), g('LowerArm'), g('Hand'), R.to ? this.H.getNormalizedBoneNode(R.to).localToWorld(_t) : this.ch.vrm.scene.localToWorld(_t), sm);
    }
    if (this.P?.phone) this.reads(this.P.phone, sm);
    const em = this.ch.vrm.expressionManager;
    if (em) {
      const bl = this.t % 3.7, shut = bl < 0.12 ? Math.sin((bl / 0.12) * Math.PI) : 0;
      for (const x of EXPR) em.setValue(x, (this.P?.face?.[x] || 0) * sm + (x === 'blink' ? shut : 0));
    }
  }
  // the phone in the right hand, its glass to the eyes. phoneAt: its frame in that hand's (the menu draws it there)
  reads([x, y, z], k) {
    const g = (b) => this.H.getNormalizedBoneNode(b), hand = g('rightHand'), G = (this.grip ??= phoneGrip(g, 'right', { dir: _t.copy(g('rightMiddleProximal')?.position || _y.set(1, 0, 0)).setY(0).normalize(), palm: _y.set(0, -1, 0), axis: _z.crossVectors(_t, _y) }, {}) || false);
    if (!G) return;
    this.phoneAt = G; this.hips.parent.updateWorldMatrix(true, true);
    const root = this.hips.parent, R = root.getWorldQuaternion(_qr), C = g('chest').getWorldPosition(new THREE.Vector3()).add(_t.set(-x, y, -z).multiplyScalar(this.size).applyQuaternion(R));
    const n = g('head').getWorldPosition(new THREE.Vector3()).add(_t.set(0, 0.06, -0.07).multiplyScalar(this.size).applyQuaternion(R)).sub(C).normalize();
    handFor(G, C, n, _y.set(0, 1, 0), _qh, _t, root.getWorldScale(_z).x); twoBoneIK(g('rightUpperArm'), g('rightLowerArm'), hand, _t, k, { handQ: _qh, pole: _z.set(1, -1, 0.2).applyQuaternion(R) }); G.set(k);
  }
  // the face put back; the body is its clips' again from the next frame
  release() { this.hips.position.copy(this.rest); const em = this.ch.vrm.expressionManager; if (em) for (const e of EXPR) em.setValue(e, 0); }
}
