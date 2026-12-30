import * as THREE from 'three';

// Eden's one clock and one sun, shared by everything that grows: uT the time, uGlow how strong the light in the Tree's wood
// is (it grows with what you bring home), uSun the way the sun lies.
export const LIFE = { uT: { value: 0 }, uGlow: { value: 1 }, uSun: { value: new THREE.Vector3(0.45, 0.78, 0.43).normalize() } };
