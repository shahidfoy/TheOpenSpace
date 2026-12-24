import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// A small thing made of many little meshes (a sword's fittings, a pistol's serrations) as one mesh per material: each
// little one was a draw call of its own, and another for its shadow. (Direct children of g that never move on their own.)
export function oneMeshEach(g) {
  const by = new Map();
  for (const o of g.children) if (o.isMesh) { const l = by.get(o.material); if (l) l.push(o); else by.set(o.material, [o]); }
  for (const [mat, list] of by) {
    if (list.length < 2) continue;
    const geos = list.map((o) => { o.updateMatrix(); return o.geometry.applyMatrix4(o.matrix); });
    const m = new THREE.Mesh(mergeGeometries(geos), mat);
    m.castShadow = list[0].castShadow; m.receiveShadow = list[0].receiveShadow;
    g.remove(...list); g.add(m);
  }
  return g;
}
