// The lights near you after dark, for shading/neon.js and the character light (chars/charLight.js): a short list, each
// { x, y, z (scene), color, k (strength), r (reach, m) }, nearest and strongest first.
export class NightLights {
  constructor(view) { this.view = view; this.list = []; }
  update(dt, night) {} // called every frame from earthView, in the streets
}
