// THE NUMBER OF LAMPS NEVER CHANGES. It is part of every shader: one more light in the street, a suit's thrusters or a
// sabre being drawn, and every material of the whole city had to be made again (150 of them, in play). So down on Earth a
// thing that carries its own lamp doesn't light the street itself: its lamp is hidden from the camera, and one of the four
// that are always there (earthView.lampLights) stands in for it. Everywhere else it is the plain light it was.
import * as THREE from 'three';

const ALL = new Set(), HIDDEN = 7, _p = new THREE.Vector3();
let street = null; // (the scene of the streets, once there was one: what hangs in it stays hidden while you are elsewhere. Its shaders
// may be made just then, and those of the people were, all of them, for a street with one lamp more than it has)
export function guestLight(color, intensity, distance, decay) {
  const l = new THREE.PointLight(color, intensity, distance, decay);
  ALL.add(new WeakRef(l));
  return l;
}
// the lamps now hanging in this scene (null: none, all are themselves again), told off from the drawing
export function guests(scene, eye, out = []) {
  out.length = 0; street = scene || street;
  for (const w of ALL) {
    const l = w.deref();
    if (!l) { ALL.delete(w); continue; }
    let seen = l.visible, o = l;
    while (o.parent) { o = o.parent; seen &&= o.visible; }
    const here = !!street && o === street;
    l.layers.set(here ? HIDDEN : 0);
    if (scene && here && seen && l.intensity > 1.5 && (l.getWorldPosition(_p), _p.distanceToSquared(eye) < 3600)) out.push(l);
  }
  return out;
}
