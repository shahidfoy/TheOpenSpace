// PHOTO POSES for the player's VRM: full-body poses on the normalized humanoid, laid over the frozen idle in photo
// mode, plus a facial expression. Conventions as in poses.js: the character faces +Z; +X on a thigh lifts it forward;
// spine +X tips back; left arm +Z lowers it (right −Z) and −Y swings it forward (right +Y). Measured here: the upper
// arm's X twist chooses where a bent elbow takes the hand (right −1.5 / left +1.5: hand on the hip; the opposite: hand
// up by the head); forearm bend is +Y on the right, −Y on the left; fingers curl on Z (left −, right +).
// Each pose may also drop the hips (dy, metres) for crouches.

const HIP_L = { leftUpperArm: [-1.5, 0, 0.9], leftLowerArm: [0, -1.9, 0] };
const HIP_R = { rightUpperArm: [-1.5, 0, -0.9], rightLowerArm: [0, 1.9, 0] };
const DOWN_L = { leftUpperArm: [0, 0.05, 1.2], leftLowerArm: [0, -0.15, 0] };
const DOWN_R = { rightUpperArm: [0, -0.05, -1.2], rightLowerArm: [0, 0.15, 0] };
const curl = (side, fingers, k) => Object.fromEntries(fingers.flatMap((f) => ['Proximal', 'Intermediate', 'Distal']
  .map((j) => [`${side}${f}${j}`, [0, 0, side === 'left' ? -k : k]])));
const FIST_R = curl('right', ['Index', 'Middle', 'Ring', 'Little'], 1.4);
const PEACE_R = { ...curl('right', ['Ring', 'Little'], 1.5), rightIndexProximal: [0, -0.22, 0], rightMiddleProximal: [0, 0.22, 0], rightThumbProximal: [0, 0.6, 0.5], rightThumbDistal: [0, 0.6, 0] };
const PEACE_ARM = { rightUpperArm: [1.5, 0.1, -0.7], rightLowerArm: [0, 1.95, 0], rightHand: [0, 0, 0.25], ...PEACE_R };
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
      ...FIST_R, ...curl('left', ['Index', 'Middle', 'Ring', 'Little'], 1.4),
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
