// Procedural riding poses on the VRM's normalized humanoid, laid over the idle clip (VrmChar.onPose), so bikes,
// gliders and boards work with any character and without extra animation files. The character faces +Z with
// +X on its left. Angles in radians; Euler order XYZ (Z applied first). Measured on the normalized rig: +X flexes
// a hip forward and tips the spine back; on the left arm +Z lowers it and −Y swings it forward (mirrored on the right).

const P = {
  // astride a bike: seated, leaning forward, hands on the bars
  bike: {
    spine: [-0.32, 0, 0], chest: [-0.12, 0, 0], neck: [0.3, 0, 0],
    leftUpperLeg: [1.25, 0, -0.25], rightUpperLeg: [1.25, 0, 0.25], leftLowerLeg: [-1.35, 0, 0], rightLowerLeg: [-1.35, 0, 0],
    leftUpperArm: [0, -0.8, -0.1], rightUpperArm: [0, 0.8, 0.1], leftLowerArm: [0, -0.4, 0], rightLowerArm: [0, 0.4, 0],
  },
  // standing at a boat's wheel: knees soft against the swell, hands forward on the wheel at waist height
  helm: {
    spine: [-0.08, 0, 0], neck: [0.06, 0, 0],
    leftUpperLeg: [0.18, 0, -0.08], rightUpperLeg: [0.18, 0, 0.08], leftLowerLeg: [-0.32, 0, 0], rightLowerLeg: [-0.32, 0, 0], leftFoot: [0.14, 0, 0], rightFoot: [0.14, 0, 0],
    leftUpperArm: [0, -0.75, 1.0], rightUpperArm: [0, 0.75, -1.0], leftLowerArm: [0, -0.9, 0], rightLowerArm: [0, 0.9, 0],
  },
  // road bicycle: a long reach, back flat-ish, hands on the hoods (the legs are driven by the cranks)
  bicycle: {
    hips: [-0.5, 0, 0], spine: [-0.1, 0, 0], chest: [-0.05, 0, 0], neck: [0.45, 0, 0], head: [0.25, 0, 0],
    leftUpperLeg: [1.6, 0, -0.1], rightUpperLeg: [1.6, 0, 0.1], leftLowerLeg: [-1.45, 0, 0], rightLowerLeg: [-1.45, 0, 0],
    leftUpperArm: [0, -1.0, -0.2], rightUpperArm: [0, 1.0, 0.2], leftLowerArm: [0, -0.15, 0], rightLowerArm: [0, 0.15, 0],
  },
  // prone under a hang glider: the root is tipped forward separately; arms up to the control bar
  glide: {
    spine: [0.1, 0, 0], neck: [0.9, 0, 0], head: [0.2, 0, 0],
    leftUpperLeg: [-0.12, 0, -0.04], rightUpperLeg: [-0.12, 0, 0.04], leftLowerLeg: [-0.25, 0, 0], rightLowerLeg: [-0.25, 0, 0],
    leftUpperArm: [0, -1.35, -0.35], rightUpperArm: [0, 1.35, 0.35], leftLowerArm: [0, -1.1, 0], rightLowerArm: [0, 1.1, 0],
  },
  // skiing: knees and ankles flexed, arms out front for the poles
  ski: {
    hips: [0, 0, 0], spine: [-0.35, 0, 0], neck: [0.3, 0, 0],
    leftUpperLeg: [0.75, 0, -0.06], rightUpperLeg: [0.75, 0, 0.06], leftLowerLeg: [-1.1, 0, 0], rightLowerLeg: [-1.1, 0, 0], leftFoot: [0.35, 0, 0], rightFoot: [0.35, 0, 0],
    leftUpperArm: [0, -0.7, 1], rightUpperArm: [0, 0.7, -1], leftLowerArm: [0, -0.5, 0], rightLowerArm: [0, 0.5, 0],
  },
  // snowboard: sideways stance (the body yaws 90° on the board), knees bent, arms balancing
  board: {
    spine: [-0.2, 0, 0], neck: [0, 0.9, 0], head: [0, 0.3, 0],
    leftUpperLeg: [0.6, 0, -0.35], rightUpperLeg: [0.6, 0, 0.35], leftLowerLeg: [-0.95, 0, 0], rightLowerLeg: [-0.95, 0, 0], leftFoot: [0.3, 0, 0], rightFoot: [0.3, 0, 0],
    leftUpperArm: [0, -0.3, 0.45], rightUpperArm: [0, 0.3, -0.45],
  },
};

export function setPose(ch, name, extra = null) {
  const pose = P[name];
  if (!ch) return;
  if (!pose) { ch.onPose = null; return; }
  ch.play('idle', { fade: 0.1 });
  const H = ch.vrm.humanoid;
  ch.onPose = (dt) => {
    for (const [bone, r] of Object.entries(pose)) {
      const n = H.getNormalizedBoneNode(bone);
      if (n) n.rotation.set(r[0], r[1], r[2]);
    }
    extra?.(H, dt);
  };
}
export const clearPose = (ch) => { if (ch) ch.onPose = null; };
