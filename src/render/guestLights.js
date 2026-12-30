// THE NUMBER OF LAMPS NEVER CHANGES. It is part of every shader: one more light in the street, a suit's thrusters or a
// sabre being drawn, and every material of the whole city had to be made again (150 of them, in play). So down on Earth a
// thing that carries its own lamp doesn't light the street itself: its lamp is hidden from the camera, and one of the four
// that are always there (earthView.lampLights) stands in for it. Everywhere else it is the plain light it was.
import * as THREE from 'three';

const ALL = new Set(), ROOMS = new Set(), HIDDEN = 7, _p = new THREE.Vector3();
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
    if (ROOMS.has(o)) continue;
    const here = !!street && o === street;
    l.layers.set(here ? HIDDEN : 0);
    if (scene && here && seen && l.intensity > 1.5 && (l.getWorldPosition(_p), _p.distanceToSquared(eye) < 3600)) out.push(l);
  }
  return out;
}
// the same for another place with lamps of its own (the training sim: its mech's sabre went out with the mech, and the walls were
// left black, their shaders still asking for it): what is carried in this scene is hidden, and the brightest take these lamps
export function standIns(scene, lamps, out = []) {
  ROOMS.add(scene); out.length = 0;
  for (const w of ALL) {
    const l = w.deref();
    if (!l) { ALL.delete(w); continue; }
    let seen = l.visible, o = l;
    while (o.parent) { o = o.parent; seen &&= o.visible; }
    if (o !== scene) continue;
    l.layers.set(HIDDEN);
    if (seen && l.intensity > 0) out.push(l);
  }
  out.sort((a, b) => b.intensity - a.intensity);
  lamps.forEach((lamp, i) => {
    const l = out[i]; lamp.intensity = l ? l.intensity : 0;
    if (l) { l.getWorldPosition(lamp.position); lamp.color.copy(l.color); lamp.distance = l.distance; lamp.decay = l.decay; }
  });
}
