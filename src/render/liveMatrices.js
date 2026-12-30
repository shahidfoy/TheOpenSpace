import * as THREE from 'three';

// WORLD MATRICES FOR WHAT IS SHOWN. three.js works out every object's place in the world every frame, shown or not. A
// city holds tens of thousands of objects that aren't: people waiting to be used, parked traffic, far street furniture,
// trains (33,000 of 38,000 in Shibuya, 13 ms a frame). A group given here leaves its hidden branches alone, and brings a
// branch up to date the frame it is shown again. (Only for groups nobody reads a hidden object's place in: anything that
// must know calls getWorldPosition or updateWorldMatrix, which work it out there and then.)
const plain = THREE.Object3D.prototype.updateMatrixWorld;

function walk(o, force) {
  if (!o.visible && !o.isBone) { o._stale = true; return; }
  if (o._stale) { o._stale = false; force = true; }
  if (o._rests) { rest(o, force); return; }
  if (o._still && !force && o._up === o.parent) return; // (a square of a tile, set where it is for good: meshCells.js)
  if (o._still) { o._up = o.parent; force = true; }
  if (o.updateMatrixWorld !== plain) { o.updateMatrixWorld(force); return; } // (skinned meshes and the like: their own way)
  step(o, force);
}
// STILL THINGS STAY AS THEY ARE. Put together anew every frame, a thing that hadn't moved took all that hangs on it through
// the same sums again. So: has it another place, turn, size or parent than when it was last put together here? (Its place is
// held against the matrix as well, so a thing moved for a moment and put back by someone else is caught too; and against
// what it was here, for whoever asked where it is meanwhile, getWorldPosition say, brought its matrix up to date but not
// what hangs on it: whole tiles stayed behind.)
function moved(o) {
  const p = o.position, q = o.quaternion, s = o.scale, e = o.matrix.elements;
  let t = o._was;
  if (t && t.up === o.parent && t.px === p.x && t.py === p.y && t.pz === p.z && e[12] === p.x && e[13] === p.y && e[14] === p.z && t.x === q.x && t.y === q.y && t.z === q.z && t.w === q.w
    && t.a === s.x && t.b === s.y && t.c === s.z && t.m === e[0] && t.n === e[10]) return false;
  if (!t) t = o._was = { up: null, px: 0, py: 0, pz: 0, x: 0, y: 0, z: 0, w: 0, a: 0, b: 0, c: 0, m: 0, n: 0 };
  t.up = o.parent; t.px = p.x; t.py = p.y; t.pz = p.z; t.x = q.x; t.y = q.y; t.z = q.z; t.w = q.w; t.a = s.x; t.b = s.y; t.c = s.z;
  o.updateMatrix(); t.m = e[0]; t.n = e[10];
  return true;
}
function step(o, force) {
  if (o.matrixAutoUpdate && (o.isBone || o.pivot)) o.updateMatrix(); else if (o.matrixAutoUpdate) moved(o);
  else if (o._up !== o.parent) { o._up = o.parent; force = true; } // (hung up here since)
  if (o.matrixWorldNeedsUpdate || force) {
    if (o.matrixWorldAutoUpdate) { if (o.parent) o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix); else o.matrixWorld.copy(o.matrix); }
    o.matrixWorldNeedsUpdate = false;
    force = true;
  }
  const c = o.children;
  for (let i = 0; i < c.length; i++) walk(c[i], force);
}

// WHAT NEVER MOVES IN ITSELF: a surveyed street's furniture, a tile's walls. Hundreds of things were asked every frame whether
// they had moved. A group given to resting() is put in place whole, hidden parts and all, and then left alone until it is moved
// itself or something is hung up in it. (Not for a group with anything in it that turns, slides or faces you)
const stir = (e) => { for (let o = e.target; o; o = o.parent) if (o._rests) { o._stir = true; return; } };
export function resting(group) { group._rests = group._stir = true; return group; }
function rest(o, force) {
  if (o.matrixAutoUpdate) moved(o); else if (o._up !== o.parent) { o._up = o.parent; force = true; }
  if (!force && !o._stir && !o.matrixWorldNeedsUpdate) return;
  o._stir = false;
  settle(o, o.parent);
}
function settle(o, up) {
  if (o.matrixAutoUpdate) o.updateMatrix();
  if (o.matrixWorldAutoUpdate) { if (up) o.matrixWorld.multiplyMatrices(up.matrixWorld, o.matrix); else o.matrixWorld.copy(o.matrix); }
  o.matrixWorldNeedsUpdate = o._stale = false;
  if (!o._heard) { o._heard = true; o.addEventListener('childadded', stir); }
  for (const c of o.children) settle(c, o);
}

export function onlyShown(group) {
  group.updateMatrixWorld = function (force) {
    if (!this.visible) { this._stale = true; return; }
    if (this._stale) { this._stale = false; force = true; }
    step(this, force);
  };
  return group;
}

// The same for a scene, but only of what hangs in it directly: a hidden branch is left alone, whole, until it is shown (the
// ship while you walk, other people's mechs, the debris). What is shown is worked out in full, as three does it: the player's
// hands and feet are set from places read all through the frame.
export function skipHidden(scene) {
  scene.updateMatrixWorld = function (force) {
    if (this.matrixAutoUpdate) this.updateMatrix();
    if (this.matrixWorldNeedsUpdate || force) { this.matrixWorld.copy(this.matrix); this.matrixWorldNeedsUpdate = false; force = true; }
    const c = this.children;
    for (let i = 0; i < c.length; i++) {
      const o = c[i];
      if (!o.visible) { o._stale = true; continue; }
      const late = o._stale; o._stale = false;
      o.updateMatrixWorld(force || late);
    }
  };
  return scene;
}
