import * as THREE from 'three';
import { eden, LIVERIES } from '../../sim/eden.js';

// Ship paint from the hangar's customisation console: the light hull plating of the Kestrel takes the livery's
// colour, its glows the accent. Used on the ship in the hangar and on every Kestrel the game makes (models.js), so
// the ship you fly out of the bay wears what you picked.
export function paintShip(obj, id = eden.s.livery) {
  const L = LIVERIES[id] || LIVERIES.pearl, hull = new THREE.Color(L.hull), acc = new THREE.Color(L.accent);
  obj.traverse((o) => {
    if (!o.isMesh || !o.material || o.userData.noPaint) return;
    const list = Array.isArray(o.material) ? o.material : [o.material];
    const out = list.map((m) => {
      if (!m.isMeshStandardMaterial) return m;
      // remember the original look once, on the material the model came with
      const base = m.userData.paintBase || m;
      if (!base.userData.orig) base.userData.orig = { color: base.color.clone(), emissive: base.emissive?.clone() };
      const o0 = base.userData.orig;
      const lum = o0.color.r * 0.3 + o0.color.g * 0.55 + o0.color.b * 0.15;
      const lit = o0.emissive && (o0.emissive.r + o0.emissive.g + o0.emissive.b) > 0.3;
      if (lum < 0.35 && !lit) return base;            // dark metal, glass, tyres: unpainted
      const p = m.userData.paintBase ? m : base.clone();
      p.userData.paintBase = base;
      if (lit) p.emissive.copy(acc);
      else p.color.copy(o0.color).multiply(hull).multiplyScalar(1.15);
      return p;
    });
    o.material = Array.isArray(o.material) ? out : out[0];
  });
}
