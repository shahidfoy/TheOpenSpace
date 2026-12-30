import * as THREE from 'three';
import { eden } from '../../sim/eden.js';
import { SUIT_SKINS } from '../../data/vehicles.js';

// the flight suit in your skin: on the one in the hangar and on the one you fly
export function paintSuit(suit, id = eden.s.suit) {
  const K = SUIT_SKINS[id] || SUIT_SKINS.factory, tint = new THREE.Color(K.tint);
  suit?.traverse((o) => { const m = o.material; if (!o.isMesh || !/^suit/.test(m?.name || '')) return; m.userData.made ||= { c: m.color.clone(), e: m.emissive.clone() }; m.color.copy(m.userData.made.c).multiply(tint); if (K.glow) m.emissive.set(K.glow); else m.emissive.copy(m.userData.made.e); });
}
