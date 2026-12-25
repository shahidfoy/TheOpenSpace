import * as THREE from 'three';
import { SCREEN_GLOW } from './wideScreens.js';
import { groundGlow } from '../post/ink.js';

// LIGHT ON THE GROUND AT NIGHT: a soft warm pool under every street lamp, and over the Scramble the wash its
// screens throw across the crossing, in the colour of what they are showing. The nearest lights are lit properly, by the
// street's own materials (nightLights.js); this carries them on into the distance. Flat additive glows a few cm over the road; one draw call for
// the lamps, one for the crossing; invisible by day.
function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const mat = (map, color) => groundGlow(new THREE.MeshBasicMaterial({
  map, color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: true,
  polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
}));

export class LightPools {
  constructor(lights, crossing) {
    this.group = new THREE.Group();
    this.group.name = 'plateau-light-pools';
    const tex = glowTexture(), plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.lamp = mat(tex, new THREE.Color(1.0, 0.82, 0.6));
    this.wash = mat(tex, new THREE.Color(0.85, 0.9, 1.0));
    if (lights.length) {
      const m = new THREE.InstancedMesh(plane, this.lamp, lights.length), M = new THREE.Matrix4();
      lights.forEach(([x, y, z], i) => m.setMatrixAt(i, M.makeScale(13, 1, 13).setPosition(x, y + 0.06, z)));
      m.frustumCulled = false; m.renderOrder = 2;
      this.group.add(m);
    }
    if (crossing) {
      const w = new THREE.Mesh(plane, this.wash);
      w.scale.set(95, 1, 95); w.position.set(crossing[0], crossing[1] + 0.08, crossing[2]);
      w.frustumCulled = false; w.renderOrder = 2;
      this.group.add(w);
    }
  }
  update(hour, wet = 0) {
    const night = hour < 5.5 || hour > 18.5 ? 1 : hour < 6.5 ? 6.5 - hour : hour > 17.5 ? hour - 17.5 : 0;
    const dark = 1 - 0.5 * wet; // (wet asphalt is darker: it soaks the light up, and mirrors the lamps instead)
    this.lamp.opacity = 0.26 * night * dark;
    this.wash.opacity = 0.1 * night * dark * dark;
    this.wash.color.copy(SCREEN_GLOW);
    this.group.visible = night > 0;
  }
}
