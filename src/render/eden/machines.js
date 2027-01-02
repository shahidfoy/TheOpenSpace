import * as THREE from 'three';
import { lean } from '../lean.js';
import { machines, roomPaint } from '../vend/machine.js';
import { KINDS } from '../../data/vending.js';

// EDEN'S VENDING MACHINES, the same as Earth's (render/vend): all three kinds in the atrium, either side of the hangar's door, and
// drinks and snacks in the hangar, for before you fly out. [wing, kind, x, z, which way it faces]
export const SPOTS = [
  ['atrium', 'drinks', 4.4, 11.55, Math.PI], ['atrium', 'snacks', 5.52, 11.55, Math.PI], ['atrium', 'cards', -4.4, 11.55, Math.PI],
  ['hangar', 'drinks', 4.4, 18.45, 0], ['hangar', 'snacks', 5.52, 18.45, 0],
];
const BODY = new THREE.BoxGeometry(1.04, 2, 0.76);
export function buildMachines(A, ctx, wings) {
  for (const [, kind, x, z, ry] of SPOTS) {
    A.collider(x - 0.52, 0, z - 0.38, 1.04, 2.1, 0.76);
    const B = new THREE.Mesh(BODY); B.position.set(x, 1, z); B.updateMatrixWorld(); A.meshes.push(B); // (never drawn: what the camera stops at)
    A.interact.push({ pos: new THREE.Vector3(x, 0, z + Math.cos(ry) * 0.95), r: 0.85, text: KINDS[kind].name, act: 'vend', arg: kind });
  }
  // (they are made once you are aboard, one kind at a time: nobody waits for them)
  const todo = ['drinks', 'snacks', 'cards'].flatMap((k) => ['atrium', 'hangar'].map((w) => [w, SPOTS.filter((s) => s[0] === w && s[1] === k)])).filter(([, L]) => L.length); let mat = null, wait = 1.5;
  ctx.ticks.push((dt) => {
    if (!todo.length || (wait -= dt) > 0) return; wait = 0.15; const [w, L] = todo.shift(); mat ||= roomPaint();
    wings[w].add(...machines(L.map(([, kind, x, z, ry]) => ({ x, y: 0, z, ry, kind })), mat, { n: lean() ? 8 : 12 }));
  });
}
