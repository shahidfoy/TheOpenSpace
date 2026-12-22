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
  if (o.updateMatrixWorld !== plain) { o.updateMatrixWorld(force); return; } // (skinned meshes and the like: their own way)
  step(o, force);
}
function step(o, force) {
  if (o.matrixAutoUpdate) o.updateMatrix();
  if (o.matrixWorldNeedsUpdate || force) {
    if (o.matrixWorldAutoUpdate) { if (o.parent) o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix); else o.matrixWorld.copy(o.matrix); }
    o.matrixWorldNeedsUpdate = false;
    force = true;
  }
  const c = o.children;
  for (let i = 0; i < c.length; i++) walk(c[i], force);
}

export function onlyShown(group) {
  group.updateMatrixWorld = function (force) {
    if (!this.visible) { this._stale = true; return; }
    if (this._stale) { this._stale = false; force = true; }
    step(this, force);
  };
  return group;
}
