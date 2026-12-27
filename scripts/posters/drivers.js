// THE PEOPLE AT THE WHEEL (src/render/osm/shading/gloss.js): the game's own characters sat as if driving and
// photographed from five sides, ahead to behind (the other side is the mirror image), for the windows of cars. Open
// http://localhost:5173/scripts/posters/drivers.html with the dev server running: when the sheet is done it is offered as
// drivers.webp, for public/cars/. Each picture is a metre square, its foot at the hips. The order is DRIVERS in
// src/render/drive/vehicleModels.js. The models' licences are in public/characters/CREDITS.txt.
import * as THREE from 'three';
import { loadModel } from '/src/render/chars/vrmChar.js';

const FILES = ['emo', 'rachael', 'outfits/remi_hoodie', 'toma', 'sena', 'ao', 'clara', 'm9', 'akane', 'himari', 'nemesia', 'tsunoko', 'jiangshi', 'tbb', 'actor5', 'actor3', 'crowd/yesterday', 'crowd/blue', 'crowd/shamu', 'crowd/distil', 'crowd/kalgang', 'crowd/haku'];
const POSE = {
  spine: [0.04, 0, 0], neck: [0.04, 0, 0], leftUpperLeg: [1.45, 0, -0.12], rightUpperLeg: [1.45, 0, 0.12], leftLowerLeg: [-1.1, 0, 0], rightLowerLeg: [-1.1, 0, 0],
  leftUpperArm: [0, -1.05, 0.5], rightUpperArm: [0, 1.05, -0.5], leftLowerArm: [0, -0.55, 0], rightLowerArm: [0, 0.55, 0],
};
const C = 128, SS = 4;
const R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
R.setPixelRatio(1); R.setSize(C * SS, C * SS, false); R.setClearColor(0, 0);
const out = document.createElement('canvas'); out.width = C * 10; out.height = C * Math.ceil(FILES.length / 2); document.body.append(out);
const g = out.getContext('2d'); g.imageSmoothingQuality = 'high';
for (const [n, f] of FILES.entries()) {
  const got = await loadModel(f + '.vrm'), vrm = got.vrm || got, S = new THREE.Scene(), H = vrm.humanoid, z = vrm.meta?.metaVersion === '1' ? -1 : 1; // (the newer files face the other way: they bend the other way too)
  S.add(vrm.scene, new THREE.AmbientLight(0xffffff, 1.5));
  const L = new THREE.DirectionalLight(0xffffff, 1.8); S.add(L, L.target);
  for (let i = 0; i < 120; i++) { for (const [b, r] of Object.entries(POSE)) H.getNormalizedBoneNode(b)?.rotation.set(r[0] * z, r[1], r[2] * z); vrm.update(1 / 60); } // (the hair comes to rest)
  vrm.scene.updateMatrixWorld(true);
  const hip = H.getRawBoneNode('hips').getWorldPosition(new THREE.Vector3()), head = H.getRawBoneNode('head').getWorldPosition(new THREE.Vector3());
  const k = Math.max(0.85, (head.y - hip.y + 0.3) / 0.92); // (everyone fits the same seat)
  const cam = new THREE.OrthographicCamera(-0.5 * k, 0.5 * k, 0.94 * k, -0.06 * k, 0.1, 20);
  for (let v = 0; v < 5; v++) {
    const a = (v * Math.PI) / 4;
    cam.position.set(hip.x - Math.sin(a) * 5, hip.y, hip.z + Math.cos(a) * 5); cam.lookAt(hip.x, hip.y, hip.z);
    L.position.set(cam.position.x, hip.y + 5, cam.position.z);
    R.render(S, cam);
    g.drawImage(R.domElement, ((n % 2) * 5 + v) * C + 1, Math.floor(n / 2) * C + 1, C - 2, C - 2);
  }
}
window.sheet = out.toDataURL('image/webp', 0.9);
const link = document.createElement('a'); link.download = 'drivers.webp'; link.href = window.sheet; link.textContent = 'drivers.webp'; document.body.append(link);
window.done = true;
