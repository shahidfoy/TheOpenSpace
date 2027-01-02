import * as THREE from 'three';

// A FACE MADE OVER, and how its owner is built (goddess.js). The VRoids are young, with round faces and tall eyes. Every point of the face, and of
// every look it can take, is moved (carve), the bones are drawn out (stature), and what is painted on it is worked out in the shader by where
// on the face it is (a design's glsl.face), so it is sharp from as near as you like. GLSL here is what such painting needs: seg, line.
// Places are from the head bone, in metres, as the file has them: x to its left, y up, z ahead. measure() says where things are on a new face.
const { abs, hypot, min, max, sign } = Math, sm = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// where a point goes. iris: it is not pressed flat with the lids, they come down over it
// carving({ … }) → to(point, iris). All that is not said is as the Paper Empress has it: a girl's round face made a grown woman's, long and narrow.
// eye: the middle of the opening [x, y]; iris: how large (1: as it was); flat: how far the lids are pressed together; slant: the outer corners up;
// narrow, chin: how much slimmer over all, and below; long: the face below the eyes; brow: how far the forehead is pressed down; nose: how far it is drawn out, and how thin; smirk: one corner of the mouth up
export function carving({ eye: EYE = [0.0415, 0.0585], iris: ring = 0.86, flat = 0.3, slant = 0.24, wing = 3, narrow = 0.075, low: jaw = 0.09, chin = 0.03, long = 0.15, drop = 0.0045, brow = 0.06, nose: out = 0.0035, thin = 0.18, smirk = 0.0034 } = {}) { return function to(p, iris) {
  let [x, y, z] = p; const s = sign(x) || 1, f = sm(-0.01, 0.055, z); x = abs(x);
  if (iris) { x = EYE[0] + (x - EYE[0]) * ring; y = EYE[1] + (y - EYE[1]) * ring - 0.0005; }
  else { const ex = x - EYE[0], ey = y - EYE[1], k = (1 - sm(0.75, 2.1, hypot(ex / 0.036, ey / 0.024))) * f; y = EYE[1] + ey * (1 - flat * k) + (ex * slant + max(0, ex) ** 2 * wing) * k; x = EYE[0] + ex * (1 + 0.06 * k); }
  const low = sm(0.045, -0.02, y) * f; x *= 1 - narrow * f - jaw * low - chin * sm(0.0, -0.03, y) * f; // (narrow, and narrower to the chin)
  if (y < 0.05) y = 0.05 + (y - 0.05) * (1 + long * f); if (y < -0.004) y -= drop * sm(-0.008, -0.03, y) * f; // (and long)
  if (y > 0.085) y = 0.085 + (y - 0.085) * (1 - brow * f); // (a lower forehead)
  const nose = sm(0.014, 0.0, x) * sm(0.0, 0.02, y) * sm(0.06, 0.028, y) * f; z += out * nose; x *= 1 - thin * nose;
  const mouth = sm(0.03, 0.01, x) * sm(0.018, 0.004, abs(y + 0.004)) * f; y += mouth * (s > 0 ? smirk * sm(0.004, 0.018, x) : 0.0002); // (one corner of her mouth)
  return [x * s, y, z];
}; }
// every point of the face, and of every look it can take, moved. hd: its head bone, in the file's own places
export function carve(vrm, hd, to) {
  const done = new Map(); vrm.scene.traverse((o) => { if (!o.isMesh || !/Face/.test(o.name)) return; const name = [].concat(o.material)[0].name, P = o.geometry.attributes.position, iris = /Iris|Highlight/.test(name), used = new Set(); for (let i = 0; i < o.geometry.index.count; i++) used.add(o.geometry.index.getX(i));
    const seen = done.get(P) || done.set(P, { was: P.array.slice(), did: new Set() }).get(P), M = o.geometry.morphAttributes.position || [], W = seen.was, D = (seen.morphs ||= M.map((m) => m.array.slice()));
    for (const i of used) { if (seen.did.has(i)) continue; seen.did.add(i); const at = (x, y, z) => to([-(x - hd.x), y - hd.y, -(z - hd.z)], iris), a = at(W[i * 3], W[i * 3 + 1], W[i * 3 + 2]); P.setXYZ(i, hd.x - a[0], hd.y + a[1], hd.z - a[2]);
      M.forEach((m, n) => { const d = D[n], dx = d[i * 3], dy = d[i * 3 + 1], dz = d[i * 3 + 2]; if (!dx && !dy && !dz) return; const b = at(W[i * 3] + dx, W[i * 3 + 1] + dy, W[i * 3 + 2] + dz); m.setXYZ(i, a[0] - b[0], b[1] - a[1], a[2] - b[2]); }); } P.needsUpdate = true; });
}
// how it is built: a grown woman, eight heads tall, if nothing else is said: a small head on a long neck, long arms, shoulders that slope.
// shoulder: how much nearer (under 1) or wider the arms are set; drop: lower; up: lifted so that the robes reach the ground
export function stature(vrm, { head = 0.86, neck = [0.016, 0.012], trunk = 1.1, drop = 0.014, shoulder = 0.94, upper = 1.1, fore = 1.14, finger = 1.16, up = 0.13 } = {}) {
  const b = (n) => vrm.humanoid.getRawBoneNode(n); b('head').scale.setScalar(head); b('head').position.y += neck[0]; b('neck').position.y += neck[1]; for (const n of ['spine', 'chest', 'upperChest']) b(n).position.y *= trunk;
  for (const s of ['left', 'right']) { b(`${s}UpperArm`).position.y -= drop; b(`${s}UpperArm`).position.x *= shoulder; b(`${s}LowerArm`).position.x *= upper; b(`${s}Hand`).position.x *= fore; for (const f of ['Index', 'Middle', 'Ring', 'Little']) for (const j of ['Intermediate', 'Distal']) b(`${s}${f}${j}`)?.position.multiplyScalar(finger); }
  vrm.scene.position.y += up; vrm.scene.updateMatrixWorld(true);
}

// where the eyes, the mouth and the edges of a face are, before it is carved: for the numbers of a new design (scripts/mission-lab: ?show=goddess&measure=1)
export function measure(vrm, hd) {
  const out = {}; vrm.scene.traverse((o) => { if (!o.isMesh || !/Face/.test(o.name)) return; const n = [].concat(o.material)[0].name, k = /Iris/.test(n) ? 'iris' : /Eyeline/.test(n) ? 'lid' : /Brow/.test(n) ? 'brow' : /Mouth/.test(n) ? 'mouth' : /Face_\d+_SKIN/.test(n) ? 'skin' : null; if (!k) return; const P = o.geometry.attributes.position, b = [9, 9, 9, -9, -9, -9]; for (let i = 0; i < o.geometry.index.count; i++) { const q = o.geometry.index.getX(i), x = -(P.getX(q) - hd.x), y = P.getY(q) - hd.y, z = -(P.getZ(q) - hd.z); if (x < 0 && k !== 'skin' && k !== 'mouth') continue; [x, y, z].forEach((v, j) => { b[j] = min(b[j], v); b[j + 3] = max(b[j + 3], v); }); } out[k] = b.map((v) => +v.toFixed(4)); });
  const q = out.iris; if (q) out.eye = { x: +((q[0] + q[3]) / 2).toFixed(4), y: +((q[1] + q[4]) / 2).toFixed(4), r: +((q[4] - q[1]) / 2).toFixed(4) }; return out; // (each: least x y z, most x y z)
}
export const GLSL = `
  float seg(vec2 p, vec2 a, vec2 b){ vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0)); }
  float line(float d, float w){ float a = fwidth(d) + 1e-5; return 1.0 - smoothstep(w - a, w + a, d); }`;
