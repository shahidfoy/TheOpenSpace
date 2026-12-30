import * as THREE from 'three';

// THE STREET, LOOKED THROUGH ONCE. three.js goes through the whole tree of a scene for the picture and again for every
// shadow map: nine thousand things round Shibuya, most of them hidden, three or four times a frame. Here the tree is gone
// through once, and for the length of the drawing the scene holds two plain lists instead: what the camera can see, and
// (while the shadows are drawn) what casts one. Where a thing stands is worked out before, in the tree as ever.
//
//   const F = flatScene(renderer, scene)
//   F.begin(camera)       from the scene's onBeforeRender, after whatever still shows or hides things
//
// The tree is put back when the drawing ends, however it ends.
const NONE = [], kind = (o) => (o.isBatchedMesh ? 3 : o.isInstancedMesh ? 2 : o.isSkinnedMesh ? 1 : 0), _m = new THREE.Matrix4(), _f = new THREE.Frustum();

// a mesh's sphere in the world, worked out again only when it moved or took another shape
export function ballOf(o) {
  const g = o.geometry, e = o.matrixWorld.elements;
  let c = o._ball;
  if (!c) {
    c = o._ball = { g: null, m: new Float64Array(16), s: new THREE.Sphere() };
    // (glass seen from both sides is drawn twice by three, back then front, and its shader looked up anew each time: in
    // one go it looks the same, for no pane here folds over itself)
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m.transparent && m.side === THREE.DoubleSide) m.forceSinglePass = true;
  }
  const m = c.m;
  // (its place, and enough of its turn and size to know: each of the three moves two of these at least)
  if (c.g !== g || m[12] !== e[12] || m[13] !== e[13] || m[14] !== e[14] || m[0] !== e[0] || m[5] !== e[5] || m[10] !== e[10] || m[8] !== e[8] || m[1] !== e[1]) {
    if (!g.boundingSphere) g.computeBoundingSphere();
    c.g = g; for (let i = 0; i < 16; i++) m[i] = e[i];
    c.s.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
  }
  return c.s;
}
const inView = (o) => _f.intersectsSphere(ballOf(o));

// THINGS OF ONE SHAPE AND ONE MATERIAL (the cars of the trains: `_alike` is set on them), in one draw: what stands in for
// them while the picture is drawn, one for what you see and one for what casts a shadow
const stands = new WeakMap(); // shape -> { material -> [seen, cast] }
function standFor(o, k) {
  let by = stands.get(o.geometry);
  if (!by) stands.set(o.geometry, (by = new Map()));
  let S = by.get(o.material);
  if (!S) by.set(o.material, (S = [null, null]));
  let M = S[k];
  if (!M || M._full) {
    const n = M ? M.instanceMatrix.count * 2 : 16;
    M?.dispose();
    M = S[k] = new THREE.InstancedMesh(o.geometry, o.material, n);
    M.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    M.name = 'alike'; M.frustumCulled = false; M.matrixAutoUpdate = M.matrixWorldAutoUpdate = false; M.castShadow = true; M._frame = -1;
  }
  return M;
}

const DARK = { holds: () => false };
export function flatScene(renderer, scene) {
  const seen = [], cast = [], bare = []; // (bare: things with children of their own, childless for the moment)
  let real = null, depth = 0, frame = 0;
  const F = { on: true, many: true, few: true, seen, cast, shadow: null };
  let sh = null; // (the sun's two maps: only what can throw a shadow into those drawn this time is listed)
  const throws = (o) => o.castShadow && (!sh || sh.holds(ballOf(o)));
  const stand = (o, k, list) => {
    const M = standFor(o, k);
    if (M._frame !== frame) { M._frame = frame; M.count = 0; M.receiveShadow = o.receiveShadow; M.renderOrder = o.renderOrder; list.push(M); M.instanceMatrix.needsUpdate = true; }
    if (M.count === M.instanceMatrix.count) { M._full = true; list.push(o); return; } // (this one by itself, and twice the room from the next picture on)
    o.matrixWorld.toArray(M.instanceMatrix.array, M.count++ * 16);
  };
  const walk = (list) => {
    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      if (!o.visible) continue;
      const kids = o.children;
      // (these three sees to itself, with all that is in them)
      if (o.isLOD || (o.isGroup && o.renderOrder !== 0)) { seen.push(o); cast.push(o); continue; }
      // (a square of a tile: the ones of one kind in one go, by the mesh that stands in for them: meshCells.js)
      const M = o._many;
      if (M && F.many && o.material === M.material && !kids.length) {
        if (M._frame !== frame) { M._frame = frame; M._live.length = M._cast.length = 0; M.matrixWorld.copy(o.matrixWorld); M.receiveShadow = o.receiveShadow; M.renderOrder = o.renderOrder; }
        if (inView(o) && M._live.push(o) === 1) seen.push(M);
        if (throws(o) && M._cast.push(o) === 1) cast.push(M);
        continue;
      }
      if (o._alike && F.many) {
        if (throws(o)) stand(o, 1, cast);
        if (inView(o)) stand(o, 0, seen);
      } else if (o.isMesh) {
        const own = !o.frustumCulled || o.isInstancedMesh || o.isSkinnedMesh || o.isBatchedMesh; // (culled some way of their own)
        if (own ? o.castShadow : throws(o)) cast.push(o);
        if (own || inView(o)) seen.push(o);
        if (kids.length) bare.push(o, kids);
      } else if (o.isLight || o.isLine || o.isPoints || o.isSprite) {
        seen.push(o); if (o.castShadow && !o.isLight) cast.push(o);
        if (kids.length) bare.push(o, kids);
      }
      if (kids.length) walk(kids);
    }
  };
  const restore = () => {
    if (!real) return;
    scene.children = real; real = null;
    for (let i = 0; i < bare.length; i += 2) bare[i].children = bare[i + 1];
    seen.length = cast.length = bare.length = 0;
  };
  F.begin = (camera) => {
    if (!F.on || depth !== 1 || real) return; // (a picture within the picture goes through the tree itself)
    _f.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
    frame++;
    sh = F.few && F.shadow?.holds && F.shadow.light.castShadow && F.shadow.light.visible && renderer.shadowMap.enabled ? F.shadow : null;
    // (at night and under cloud there are none to draw: nobody is listed)
    if (sh && !sh.autoUpdate && !sh.needsUpdate) sh = DARK; else sh?.settle();
    walk(scene.children);
    for (let i = 0; i < bare.length; i += 2) bare[i].children = NONE;
    // (all the shadows are drawn with one material: like after like, or its shader is looked up anew at every change)
    cast.sort((a, b) => kind(a) - kind(b));
    real = scene.children; scene.children = seen;
  };
  const render = renderer.render, shadows = renderer.shadowMap.render;
  renderer.render = function (s, c) {
    if (s !== scene) return render.call(this, s, c);
    if (depth) restore();
    depth++;
    try { return render.call(this, s, c); } finally { depth--; restore(); }
  };
  renderer.shadowMap.render = function (lights, s, c) {
    if (s !== scene || !real) return shadows.call(this, lights, s, c);
    scene.children = cast;
    try { return shadows.call(this, lights, s, c); } finally { scene.children = seen; }
  };
  return F;
}
