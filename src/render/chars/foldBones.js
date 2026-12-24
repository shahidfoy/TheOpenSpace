import * as THREE from 'three';

// FEWER BONES FOR THE CROWD. A VRoid body has some 126 bones and 40 helper nodes: fingers, hair, skirt, sleeves, the
// springs' colliders. On the street only the twenty or so the clips turn ever move; the others follow their parent
// rigidly, yet each was placed, listed for drawing and sent to the graphics card every frame, for every person (two
// thirds of everything the renderer walked through in New York). Here a branch in which nothing moves is folded into
// the bone it hangs from: its vertices take that bone, and the branch goes.
//
// A vertex sits at (bone's place · the bone's inverse at binding). For a bone that never moves against its parent that is
// the parent's own product, as long as the model rests in the pose it was bound in; each fold is checked for it, and a
// bone that rests elsewhere is kept.
const _rel = new THREE.Matrix4(), _inv = new THREE.Matrix4();
function carry(m, moved) {
  const g = m.geometry.attributes, I = g.skinIndex, W = g.skinWeight, v = new THREE.Vector3(), t = new THREE.Vector3(), to = new THREE.Vector3();
  const C = m.skeleton.bones.map((b) => moved.get(b) || null);
  for (let i = 0; i < I.count; i++) {
    if (![0, 1, 2, 3].some((c) => W.getComponent(i, c) > 0 && C[I.getComponent(i, c)])) continue;
    for (const [a, dir] of [[g.position, false], [g.normal, true]]) {
      if (!a) continue;
      v.fromBufferAttribute(a, i); to.set(0, 0, 0);
      let sum = 0;
      for (let c = 0; c < 4; c++) {
        const w = W.getComponent(i, c), M = C[I.getComponent(i, c)];
        t.copy(v); if (M) { if (dir) t.transformDirection(M); else t.applyMatrix4(M); }
        to.addScaledVector(t, w); sum += w;
      }
      if (dir) to.normalize(); else to.divideScalar(sum || 1);
      a.setXYZ(i, to.x, to.y, to.z);
    }
  }
}
const same = (a, b) => a.elements.every((v, i) => Math.abs(v - b.elements[i]) < 1e-4);

// scene: the figure at rest, its world matrices up to date; moving: the names of the nodes that move or are held on to
// bake: a bone resting elsewhere than it was bound is folded too, its vertices moved to where it holds them now (the
// distant figures' curled fingers); the geometry must be this figure's own
export function foldBones(scene, moving, bake = false) {
  const moved = new Map(); // bone -> how far its vertices go
  const bound = [], skels = new Map();
  scene.traverse((o) => { if (o.isSkinnedMesh) bound.push(o); });
  for (const m of bound) skels.set(m.skeleton, null);
  // what must stay: whatever moves, whatever draws, and everything above them
  const keep = new Set([scene]);
  const hold = (o) => { for (; o && !keep.has(o); o = o.parent) keep.add(o); };
  scene.traverse((o) => { if (o.isMesh || moving.has(o.name)) hold(o); });
  const onto = (b) => { while (b && !keep.has(b)) b = b.parent; return b; };
  // (a bone resting off its bind pose, or with no bone above it to take over, stays too: and so all above it)
  // (and again until nothing changes: a bone kept late may now be the one others fold into)
  for (let n = -1; n !== keep.size;) { n = keep.size; for (const k of skels.keys()) k.bones.forEach((b, i) => {
    if (keep.has(b)) return;
    const a = onto(b), j = k.bones.indexOf(a);
    if (j < 0) { hold(b); return; }
    _rel.multiplyMatrices(_inv.copy(a.matrixWorld).invert(), b.matrixWorld).multiply(k.boneInverses[i]);
    if (same(_rel, k.boneInverses[j])) return;
    if (bake) moved.set(b, new THREE.Matrix4().copy(k.boneInverses[j]).invert().multiply(_rel)); else hold(b);
  }); }
  // the shorter skeletons, and where each old bone's vertices go
  for (const k of skels.keys()) {
    const bones = [], inverses = [], at = new Map();
    k.bones.forEach((b, i) => { if (keep.has(b) && !at.has(b)) { at.set(b, bones.length); bones.push(b); inverses.push(k.boneInverses[i]); } });
    const to = k.bones.map((b) => at.get(onto(b)));
    if (to.some((t) => t === undefined)) return null; // (nothing has been changed yet)
    skels.set(k, { skeleton: new THREE.Skeleton(bones, inverses), to });
  }
  if (moved.size) for (const m of bound) carry(m, moved);
  // (parts may share their vertices and still hang from different skeletons: each skeleton its own copy)
  const owner = new Map(), done = new Map();
  for (const m of bound) {
    const g = m.geometry;
    if (!owner.has(g)) owner.set(g, m.skeleton);
    else if (owner.get(g) !== m.skeleton) { m.geometry = g.clone(); owner.set(m.geometry, m.skeleton); }
  }
  for (const m of bound) {
    const { skeleton, to } = skels.get(m.skeleton), old = m.geometry.attributes.skinIndex;
    if (!done.has(m.skeleton)) done.set(m.skeleton, new Map());
    const mine = done.get(m.skeleton);
    if (!mine.has(m.geometry)) {
      let fresh = mine.get(old);
      if (!fresh) {
        fresh = old.clone();
        for (let i = 0; i < old.count; i++) for (let c = 0; c < 4; c++) fresh.setComponent(i, c, to[old.getComponent(i, c)] ?? 0);
        mine.set(old, fresh);
      }
      m.geometry.setAttribute('skinIndex', fresh);
      mine.set(m.geometry, true);
    }
    m.bind(skeleton, m.bindMatrix);
  }
  const gone = [];
  scene.traverse((o) => { if (!keep.has(o) && keep.has(o.parent)) gone.push(o); });
  for (const o of gone) o.removeFromParent();
  return { bones: [...skels.values()].map((s) => s.skeleton.bones.length), gone: gone.length };
}
