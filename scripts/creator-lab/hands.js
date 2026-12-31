// THE HANDS IN EVERY POSE, close up: the street menu's (photoPoses.js) and photo mode's. With the dev server running:
//   http://localhost:5173/scripts/creator-lab/hands.html?files=remi.vrm&poses=resume,eden   (all of the menu's without `poses`; photo mode's with photo=1)
// A row for each: as the menu shows it, then each hand from the front, and each from the side its palm is on.
//   …hands.html?idle=emo,rachael,look:3      standing with the sword at the belt (chars/stances.js); look:n: a ready-made one of the creator's
//   …hands.html?idle=emo&do=phone           what they do now and then, two seconds in (neckrub, phone, nails…): the right hand
import * as THREE from 'three';
import { HumanSword } from '/src/render/chars/katana.js';
import { SwordFx } from '/src/render/mech/swordFx.js';
import { CLASSES } from '/src/render/chars/classes.js';
import { Stances } from '/src/render/chars/stances.js';
import { CHARACTERS, VrmChar } from '/src/render/chars/vrmChar.js';
import { LOOKS } from '/src/creator/looks.js';
import { defOf } from '/src/creator/mine.js';
import { loadModel } from '/src/render/chars/vrmChar.js';
import { MENU_POSES, PHOTO_POSES, PoseMover, photoPose } from '/src/render/chars/photoPoses.js';

const q = new URLSearchParams(location.search), idle = q.get('idle')?.split(',') || [], photo = q.has('photo'), files = idle.length ? [] : (q.get('files') || 'outfits/remi_hoodie.vrm').split(','), poses = q.get('poses')?.split(',') || Object.keys(photo ? PHOTO_POSES : MENU_POSES), N = +q.get('size') || 300, V = (x, y, z) => new THREE.Vector3(x, y, z);
const R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); R.setPixelRatio(1); R.setSize(N, N); R.setClearColor(0xe9e4d8);
const out = document.createElement('canvas'); out.width = N * 5; out.height = N * (poses.length * files.length + idle.length); document.body.append(out); const g = out.getContext('2d'); g.font = '16px sans-serif'; let row = 0;
for (const f of files) {
  const got = await loadModel(f), vrm = got.vrm || got, S = new THREE.Scene(), turn = new THREE.Group(); turn.add(vrm.scene); S.add(turn, new THREE.AmbientLight(0xffffff, 1.6)); const L = new THREE.DirectionalLight(0xffffff, 2); L.position.set(-1, 2, 3); S.add(L);
  const slab = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.155, 0.009), new THREE.MeshStandardMaterial({ color: 0x222230 })); S.add(slab); vrm.scene.traverse((o) => { o.frustumCulled = false; });
  for (const key of poses) {
    const P = (photo ? PHOTO_POSES : MENU_POSES)[key], M = photo ? null : new PoseMover({ vrm }, { calm: true }), fn = photo ? photoPose({ vrm }, key, null) : (dt) => M.pose(dt); M?.go(key, 0.001); turn.rotation.set(P.pitch || 0, P.yaw || 0, 0, 'YXZ');
    for (let i = 0; i < 40; i++) { fn(1 / 30); vrm.update(1 / 30); } fn.restore?.(); S.updateMatrixWorld(true);
    const H = vrm.humanoid, at = (b) => H.getRawBoneNode(b).getWorldPosition(V(0, 0, 0)), cam = new THREE.PerspectiveCamera(20, 1, 0.02, 40), shot = (i, to, from, up = V(0, 1, 0)) => { cam.up.copy(up); cam.position.copy(from); cam.lookAt(to); R.render(S, cam); g.drawImage(R.domElement, i * N, row * N); };
    slab.visible = key === 'phone' && !photo; if (slab.visible) { const o = H.getNormalizedBoneNode('rightHand'); o.matrixWorld.clone().multiply(M.phoneAt.at).decompose(slab.position, slab.quaternion, slab.scale); slab.updateMatrixWorld(); }
    const mid = V(0, 0.82, 0); shot(0, mid, V(0, 0.82, 5.6));
    ['right', 'left'].forEach((s, i) => {
      const a = at(s + 'Hand'), m = at(s + 'MiddleProximal'), c = m.clone(), along = m.clone().sub(a).normalize(), row1 = at(s + 'IndexProximal').sub(at(s + 'LittleProximal')).normalize(), palm = along.clone().cross(row1).multiplyScalar(s === 'right' ? -1 : 1).normalize();
      shot(1 + i * 2, c, c.clone().add(V(0, 0, 0.95))); shot(2 + i * 2, c, c.clone().addScaledVector(palm, 0.8).addScaledVector(row1, 0.5), along);
    });
    g.fillStyle = '#c00'; g.fillText(`${key} ${f}`, 6, row * N + 18); ['right, front', 'right, palm', 'left, front', 'left, palm'].forEach((t, i) => g.fillText(t, (i + 1) * N + 6, row * N + 18)); row++;
  }
  vrm.scene.traverse((o) => o.geometry?.dispose());
}
for (const id of idle) {
  const def = id.startsWith('look:') ? defOf(LOOKS[+id.slice(5)].r, {}) : CHARACTERS.find((c) => c.id === id), c = await VrmChar.loadLook(def, {}), S = new THREE.Scene(); S.add(c.root, new THREE.AmbientLight(0xffffff, 1.6)); const L = new THREE.DirectionalLight(0xffffff, 2); L.position.set(-1, 2, 3); S.add(L);
  const sw = new HumanSword(c, new SwordFx(S), S, CLASSES.find((x) => x.id === q.get('cls')) || CLASSES[0]); sw.stance = new Stances(c); sw.stance.P = { grounded: true, state: 'ground', vel: V(0, 0, 0), yaw: 0, landT: 0 }; sw.ground = 'full'; if (q.get('do')) { sw.stance.set = { ...sw.stance.set, breaks: [q.get('do')] }; sw.stance.next = 0.1; } c.onPose = (dt) => sw.pose(dt); c.root.traverse((o) => { o.frustumCulled = false; });
  for (let i = 0; i < 70; i++) { sw.updateLook?.(1 / 30, { pos: c.root.position, yaw: 0 }); c.update(1 / 30); } S.updateMatrixWorld(true);
  const at = (b) => c.vrm.humanoid.getRawBoneNode(b).getWorldPosition(V(0, 0, 0)), cam = new THREE.PerspectiveCamera(20, 1, 0.02, 40), m = at(q.get('do') ? 'rightMiddleProximal' : 'leftMiddleProximal'), h = c.height / 2, shot = (i, to, from, fov = 20) => { cam.fov = fov; cam.updateProjectionMatrix(); cam.position.copy(from); cam.lookAt(to); R.render(S, cam); g.drawImage(R.domElement, i * N, row * N); };
  if (q.get('do')) { shot(0, V(0, h * 1.5, 0), V(-0.9, h * 1.5 + 0.2, 2.9)); shot(1, m, at('head').add(V(-0.02, 0.02, 0.19)), 34); shot(2, m, m.clone().add(V(0, -0.1, 1))); shot(3, m, m.clone().add(V(-0.9, 0, 0.2))); shot(4, m, m.clone().add(V(0.9, 0.1, 0.2))); g.fillStyle = '#c00'; [q.get('do') + ' ' + id, 'their own eyes', 'front', 'their right', 'their left'].forEach((t, i) => g.fillText(t, i * N + 6, row * N + 18)); row++; continue; }
  shot(0, V(0, h, 0), V(1.2, h + 0.4, 5.4)); shot(1, m, m.clone().add(V(0.25, 0.1, 0.8))); shot(2, m, m.clone().add(V(0.8, 0.05, 0.15))); shot(3, m, m.clone().add(V(0.3, 0.75, 0.3))); shot(4, m, m.clone().add(V(0.3, -0.6, 0.55))); g.fillStyle = '#c00'; ['idle ' + id, 'front', 'his left', 'above', 'below'].forEach((t, i) => g.fillText(t, i * N + 6, row * N + 18)); row++;
}
window.done = out.height;
