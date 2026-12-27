import * as THREE from 'three';
import { mats, put, glowSprite, at } from './kit.js';
import { label } from '../worlds/area.js';
import { MISSIONS } from '../../data/missions.js';
import { locker } from '../../sim/locker.js';

// THE MISSION TABLE on the bridge: Earth in light over a round desk, a pin on it for every extraction mission, the live
// ones lit up to the ceiling. E at the table opens the mission board (ui/mission/missionBoard.js), the start menu's own.
const D2R = Math.PI / 180;

export function buildMissionTable(A, ctx, x, z) {
  const K = mats(), S = A.scene, R = 0.95, Y = 2.15;
  put(S, new THREE.CylinderGeometry(1.25, 1.5, 0.95, 40), K.trim, x, 0.475, z);
  put(S, new THREE.CylinderGeometry(1.2, 1.2, 0.05, 40), new THREE.MeshStandardMaterial({ color: 0x1a0d06, emissive: 0x40180a, emissiveIntensity: 1, metalness: 0.4, roughness: 0.1 }), x, 0.97, z, { shadow: false });
  A.collider(x - 1.1, 0, z - 1.1, 2.2, 1, 2.2);
  const col = new THREE.Color(), G = new THREE.Group(); G.position.set(x, Y, z); S.add(G);
  const U = { uMap: { value: null }, uOn: { value: 0 }, uC: { value: col }, uT: { value: 0 } };
  new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}planets/earth_night.jpg`, (t) => { U.uMap.value = t; U.uOn.value = 1; }, undefined, () => {});
  const globe = new THREE.Mesh(new THREE.SphereGeometry(R, 48, 32), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: U,
    vertexShader: 'varying vec2 vU; varying vec3 vN, vV; void main(){ vU = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
    fragmentShader: `varying vec2 vU; varying vec3 vN, vV; uniform sampler2D uMap; uniform vec3 uC; uniform float uOn, uT;
      void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); vec2 g = abs(fract(vU * vec2(24.0, 12.0)) - 0.5); float line = smoothstep(0.485, 0.5, max(g.x, g.y));
        float land = uOn * smoothstep(0.05, 0.5, dot(texture2D(uMap, vU).rgb, vec3(0.34))); float scan = 0.85 + 0.15 * sin(gl_FragCoord.y * 1.4 + uT * 6.0);
        gl_FragColor = vec4(uC * (0.05 + pow(f, 3.0) * 0.9 + line * 0.3 + land * 1.9) * scan * (gl_FrontFacing ? 1.0 : 0.3), 1.0); }`,
  }));
  G.add(globe);
  // (three.js' sphere has longitude 0 of a map at +x, and runs west to -z: the same as here)
  const pins = MISSIONS.map((m) => {
    const la = m.lat * D2R, lo = m.lon * D2R, n = new THREE.Vector3(Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo)), live = m.status === 'live';
    const p = new THREE.Group(); p.position.copy(n).multiplyScalar(R); p.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n); G.add(p);
    const mat = new THREE.MeshBasicMaterial({ color: live ? 0xff5a1f : 0x7f8a99 }); mat.color.multiplyScalar(live ? 2.4 : 0.8);
    p.add(new THREE.Mesh(new THREE.ConeGeometry(0.035, live ? 0.32 : 0.12, 4).rotateX(Math.PI).translate(0, live ? 0.16 : 0.06, 0), mat));
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.08, 0.1, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: mat.color, transparent: true, depthWrite: false, side: THREE.DoubleSide })); ring.position.y = 0.01; ring.visible = live; p.add(ring);
    return { ring };
  });
  for (const rad of [1.28, 1.36]) { const t = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.008, 5, 90), new THREE.MeshBasicMaterial({ color: 0xff5a1f })); t.rotation.x = Math.PI / 2 + (rad - 1.3) * 3; G.add(t); }
  S.add(at(glowSprite(0xff8a3d, 3.4, 0.1), x, 1.2, z));
  const l = label('EXTRACTION MISSIONS', 'mission table · E', '#ff9a5c'); l.position.set(x, 3.95, z); l.scale.set(3.2, 0.8, 1); S.add(l);
  A.interact.push({ pos: new THREE.Vector3(x, 0, z), r: 3.3, text: 'Mission table · extraction missions', act: 'missions' });
  let t = 0;
  ctx.ticks.push((dt) => {
    t += dt; G.rotation.y = -2.2 + Math.sin(t * 0.12) * 0.7; U.uT.value = t; col.set(locker.look('holo')?.color || '#ff8a4a');
    for (const p of pins) { const k = (t * 0.7) % 1; p.ring.scale.setScalar(1 + k * 2.4); p.ring.material.opacity = 1 - k; }
  });
}
