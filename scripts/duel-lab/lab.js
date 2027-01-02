// THE DUELIST'S MOVES on a bare floor, led by a script of presses. With the dev server running:
//   http://localhost:5173/scripts/duel-lab/?who=emo&play=line&cam=side      a strip of pictures: n=<how many> from=<s> to=<s> cols=<n>
// play: line, pause, run, launch, gun, guard (PLAYS below). film=1: nothing by itself; window.frame(i, fps) draws the i-th picture (film.mjs)
//   measure=1: every play, how far each joint is bent at worst and in which move (joints.js); plain=1: without the left arm's own lead, to compare
import * as THREE from 'three'; import { Joints, LIMIT } from './joints.js';
import { HumanSword } from '/src/render/chars/katana.js'; import { SwordFx } from '/src/render/mech/swordFx.js'; import { CLASSES } from '/src/render/chars/classes.js'; import { CHARACTERS, VrmChar } from '/src/render/chars/vrmChar.js';
const q = new URLSearchParams(location.search), V = (x, y, z) => new THREE.Vector3(x, y, z), W = +q.get('w') || 480, H = +q.get('h') || 480, clamp = THREE.MathUtils.clamp;
const R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); R.setSize(W, H); R.setClearColor(0x2b2944); R.toneMapping = THREE.ACESFilmicToneMapping; R.shadowMap.enabled = true;
const hold = (a, b, k) => (t) => (t >= a && t < b ? k : null), taps = (...L) => (t, was) => (L.some((x) => was < x && t >= x) ? { attack: true } : null);
export const PLAYS = {
  line: { len: 4.4, foes: [[0, 2.6], [-2.6, 3.6], [2.4, 4.4]], keys: [hold(0.3, 3.6, { attackHold: true })] },
  pause: { len: 4.6, foes: [[0, 2.6], [-2.8, 3], [2.8, 3.8]], keys: [taps(0.3, 0.55), hold(1.75, 4, { attackHold: true })] },
  run: { len: 2.2, foes: [[0, 8.5]], keys: [hold(0, 1.3, { run: true }), taps(0.75)] },
  launch: { len: 3.4, foes: [[0, 2.2]], keys: [(t, w) => (w < 0.3 && t >= 0.3 ? { launch: true } : null), hold(0.95, 2.6, { attackHold: true })] },
  gun: { len: 3, foes: [[0, 7], [-3, 8]], keys: [(t, w) => (w < 0.2 && t >= 0.2 ? { swap: true } : null), hold(1, 2, { attackHold: true })] },
  // (foes all round: the shots for another go behind you)
  round: { len: 4.4, foes: [[0, 2.4], [-3.4, -1.5], [3.2, -2.4], [0.5, -4]], keys: [hold(0.3, 3.6, { attackHold: true })] },
  roundpause: { len: 4.6, foes: [[0, 2.4], [-3.2, -1], [3.4, -2], [-0.5, -4]], keys: [taps(0.3, 0.55), hold(1.75, 4, { attackHold: true })] },
  alone: { len: 4.4, foes: [], keys: [hold(0.3, 3.6, { attackHold: true })] },
  slow: { len: 6, foes: [[0, 2.4], [2.5, -2]], keys: [taps(0.3, 1.0, 1.7, 2.4, 3.1, 3.8, 4.5)] },
  passed: { len: 3, foes: [[0.6, 5]], keys: [hold(0, 2.2, { run: true }), taps(0.45, 1.1)] },
  dash: { len: 3, foes: [[0, 4], [2, -2]], keys: [(t, w) => ((w < 0.4 && t >= 0.4) || (w < 1.2 && t >= 1.2) ? { dodge: true } : null), hold(0.6, 2.4, { attackHold: true })] },
  rage: { len: 6, foes: [[0, 2.2], [-2.5, -2], [2.6, 1]], full: true, keys: [(t, w) => (w < 0.2 && t >= 0.2 ? { rage: true } : null), hold(0.6, 5, { attackHold: true })] },
  gunside: { len: 3.4, foes: [[6, 2], [-5, -3]], turn: (t) => t * 1.9, keys: [(t, w) => (w < 0.2 && t >= 0.2 ? { swap: true } : null), hold(0.9, 3, { attackHold: true })] },
  gunwalk: { len: 3.4, foes: [[2, 9]], walk: (t) => t * 1.9, keys: [(t, w) => (w < 0.2 && t >= 0.2 ? { swap: true } : null), hold(0.9, 3, { attackHold: true })] },
  guard: { len: 2, foes: [[0, 3]], keys: [hold(0.3, 1.8, { guard: true })] },
};
let play = PLAYS[q.get('play') || 'line'], S = new THREE.Scene(), fx = new SwordFx(S), def = CHARACTERS.find((c) => c.id === (q.get('who') || 'emo')), c = await VrmChar.loadLook(def, {});
S.add(c.root, new THREE.HemisphereLight(0xdfe4ff, 0x54406a, 1.5)); const sun = new THREE.DirectionalLight(0xfff2e0, 2.6); sun.position.set(-3, 6, 4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); for (const [k, v] of Object.entries({ left: -8, right: 8, top: 8, bottom: -8 })) sun.shadow.camera[k] = v; S.add(sun);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x4a4668, roughness: 0.9 })); floor.receiveShadow = true; S.add(floor, new THREE.GridHelper(80, 40, 0x6b6694, 0x565180)); c.root.traverse((o) => { o.frustumCulled = false; if (o.isMesh) o.castShadow = true; });
const sw = new HumanSword(c, fx, S, CLASSES.find((x) => x.id === (q.get('cls') || 'duelist')), ['', '', '', '']); window.sw = sw; window.hits = []; sw.world = (o, d, m) => (d.y < 0 && -o.y / d.y < m ? { t: -o.y / d.y, n: V(0, 1, 0) } : null);
const crowd = (L) => L.map(([x, z]) => { const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 1.1, 6, 14), new THREE.MeshStandardMaterial({ color: 0xb8a7d8, roughness: 0.6, transparent: true, opacity: 0.28, depthWrite: false })); S.add(m); const f = { pos: V(x, 0, z), radius: 0.35, height: 1.7, alive: true, m, vy: 0, lit: 0, hit(d, dir, mv) { window.hits.push([+T.toFixed(2), Math.round(d * 10) / 10, mv.gun ? 'gun' : mv.name || 'cut']); f.lit = 1; if (mv.launch) f.vy = 8.5; else if (f.pos.y > 0.1) f.vy = Math.max(f.vy, 1.6); if (mv.heavy) f.pos.addScaledVector(V(dir.x, 0, dir.z), 0.5); } }; return f; }); let foes = crowd(play.foes);
const P = { pos: V(0, 0, 0), vel: V(0, 0, 0), yaw: 0, grounded: true, state: 'ground', R: 0.3, run: 4.6, sprint: 7.4, fast: 1, action: null, fall: 0 }; const wish = V(0, 0, 0), cam = new THREE.PerspectiveCamera(32, W / H, 0.05, 100), look = V(0, 1, 0), from = { side: V(4.4, 0.5, 0.2), front: V(1.4, 0.5, 4.4), three: V(3.1, 0.6, 3), back: V(-1.6, 1.2, -4.2) }[q.get('cam') || 'three']; let T = 0, was = -1;
function tick(dt) {
  was = T; T += dt; const I = { move: { x: 0, y: 0 } }; for (const k of play.keys) Object.assign(I, k(T, was)); if (I.run) { P.vel.set(0, 0, 9.5); I.move.y = 1; }
  const tn = play.turn?.(T) || 0; if (play.walk) { const a = play.walk(T); P.vel.set(Math.sin(a) * 3.4, P.vel.y, Math.cos(a) * 3.4); I.move.y = 1; } sw.cam = null; sw.camYaw = Math.PI + tn; sw.aim = sw.kit.gun ? { o: V(P.pos.x + 0.3 * Math.cos(tn) - 2.5 * Math.sin(tn), 1.5, P.pos.z - 0.3 * Math.sin(tn) - 2.5 * Math.cos(tn)), d: V(Math.sin(tn), -0.03, Math.cos(tn)).normalize(), fps: false } : null; sw.locked = null; const d2 = sw.update(dt, I, P, foes, true);
  if (P.action) P.action.drive(d2, P, wish); else if (!P.grounded) P.vel.y -= 22 * d2; else if (!I.run && !play.walk) P.vel.multiplyScalar(Math.exp(-d2 * 10));
  P.pos.addScaledVector(P.vel, d2); for (const f of foes) { const x = P.pos.x - f.pos.x, z = P.pos.z - f.pos.z, d = Math.hypot(x, z); if (d < 0.75 && Math.abs(P.pos.y - f.pos.y) < 1.4 && d > 0.01) { P.pos.x += x / d * (0.75 - d); P.pos.z += z / d * (0.75 - d); } }
  if (P.pos.y <= 0 && P.vel.y <= 0) { P.pos.y = 0; P.vel.y = Math.max(0, P.vel.y); P.grounded = true; P.state = 'ground'; } else if (P.pos.y > 0.05) { P.grounded = false; P.state = 'air'; }
  if (!P.action) c.play(!P.grounded ? 'jump' : Math.hypot(P.vel.x, P.vel.z) > 1 ? P.runClip : P.idleClip, { fade: 0.15 });
  c.root.position.copy(P.pos); c.root.rotation.set(0, P.faceYaw ?? P.yaw, 0); c.root.updateMatrixWorld(true);
  for (const f of foes) { f.vy -= 18 * d2; f.pos.y = Math.max(0, f.pos.y + f.vy * d2); if (f.pos.y === 0) f.vy = 0; f.lit = Math.max(0, f.lit - dt * 6); f.m.material.emissive.setRGB(f.lit, f.lit * 0.9, f.lit * 0.7); f.m.position.copy(f.pos).setY(f.pos.y + 0.85); }
  c.update(d2); fx.update(d2); look.lerp(_l.set(P.pos.x, P.pos.y * 0.8 + 0.95, P.pos.z + 0.25), T < 0.05 ? 1 : 1 - Math.exp(-dt * 7));
}
const _l = V(0, 0, 0), draw = () => { cam.position.copy(look).add(from); cam.lookAt(look); R.render(S, cam); };
const FPS = 60, upTo = (t) => { while (T < t) tick(1 / FPS); };
window.len = play.len; for (let i = 0; i < 20; i++) c.update(1 / 60); if (q.has('plain') && sw.off) sw.off.pose = () => sw.seatKatana();
if (q.has('measure')) { // { play: { move: { joint: [worst, when] } } }
  const J = new Joints(c), out = {}, over = {}; for (const [k, p] of Object.entries(PLAYS)) { if (q.get('only') && !q.get('only').split(',').includes(k)) continue;
    for (const f of foes) S.remove(f.m); play = p; foes = crowd(p.foes); if (sw.act) sw.end(P); P.pos.set(0, 0, 0); P.vel.set(0, 0, 0); P.yaw = 0; P.faceYaw = null; P.grounded = true; P.state = 'ground'; P.action = null; sw.combo = 0; sw.buf = null; if (sw.kit.gun) sw.kit.swap('sword'); if (sw.kit.raging) sw.kit.toggleStance?.(); T = 0; was = -1; play = { ...p, keys: [] }; upTo(1.2); play = p; T = 0; was = -1; J.was.clear(); if (p.full) for (const k of ['rage', 'blood', 'meter', 'stanceE']) if (typeof sw.kit[k] === 'number') sw.kit[k] = 100;
    const M = (out[k] = {}); while (T < p.len) { tick(1 / 60); const o = J.read(), n = sw.act?.mv?.name || sw.act?.mv?.clip || sw.act?.kind || c.currentName, m = (M[n] ||= {}); for (const [j, v] of Object.entries(o)) { if (!m[j] || v > m[j][0]) m[j] = [+v.toFixed(j.startsWith('ribs') ? 3 : 0), +T.toFixed(2) + (j === 'jerk' ? J.jerked : '')]; if (v > LIMIT[j] && j !== 'jerk') over[j] = (over[j] || 0) + 1; } } }
  window.result = { out, over, LIMIT }; window.done = true; throw 'measured'; }
if (q.get('hands')) { // (the hands from close by, at these times: a row each, the pistol's from three sides and then the sword's; hands=0.6,1.1,…)
  const L = q.get('hands').split(',').map(Number), out = document.createElement('canvas'); out.width = W * 6; out.height = H * L.length; document.body.append(out); const g = out.getContext('2d'); g.font = '600 18px sans-serif'; g.fillStyle = '#fff'; foes.forEach((f) => { f.m.visible = false; }); const at = V(0, 0, 0), C = new THREE.PerspectiveCamera(24, W / H, 0.01, 50); cam.near = 0.01;
  L.forEach((t, r) => { upTo(t); S.traverse((o) => { if (o.isInstancedMesh || o.material?.blending === THREE.AdditiveBlending) o.visible = false; }); ['left', 'right'].forEach((s, k) => { c.vrm.humanoid.getRawBoneNode(s + 'MiddleProximal').getWorldPosition(at); [[1, 0.25, 0.5], [-0.9, 0.3, 0.7], [0.1, 0.9, -0.9]].forEach((d, i) => { const y = P.yaw; C.position.set(d[0] * Math.cos(y) + d[2] * Math.sin(y), d[1], d[2] * Math.cos(y) - d[0] * Math.sin(y)).normalize().multiplyScalar(1.05).add(at); C.lookAt(at); R.render(S, C); g.drawImage(R.domElement, (k * 3 + i) * W, r * H); }); }); g.fillText(`${T.toFixed(2)} ${sw.act?.mv?.name || sw.act?.kind || sw.held}`, 8, r * H + 22); }); window.done = true;
} else if (q.get('clips')) { // (the recorded clips themselves, a row each: clips=k_swirl:0.3:1.5,…)
  const L = q.get('clips').split(','), cols = 10, out = document.createElement('canvas'); out.width = W * cols; out.height = H * L.length; document.body.append(out); const g = out.getContext('2d'); g.font = '600 18px sans-serif'; g.fillStyle = '#fff'; foes.forEach((f) => { f.m.visible = false; }); sw.hold('sword'); sw.off = null; sw.ground = 'full'; look.copy(_l.set(0, 0.95, 0));
  L.forEach((s, r) => { const [k, a, b] = s.split(':'); for (let i = 0; i < cols; i++) { const t = +a + (b - a) * i / (cols - 1); c.play(k, { fade: 0, time: t, restart: true }); c.scrub(t); c.update(1 / 60); c.update(1 / 60); draw(); g.drawImage(R.domElement, i * W, r * H); g.fillText(`${k.slice(2)} ${t.toFixed(2)}`, i * W + 6, r * H + 20); } }); window.done = true;
} else if (q.has('film')) { document.body.append(R.domElement); window.frame = (i, fps, slow = 1) => { upTo((i / fps) * slow); draw(); return sw.act?.mv?.name || ''; }; window.done = true; }
else {
  const n = +q.get('n') || 24, cols = +q.get('cols') || 8, a = +q.get('from') || 0, b = +q.get('to') || play.len, out = document.createElement('canvas'); out.width = W * cols; out.height = H * Math.ceil(n / cols); document.body.append(out); const g = out.getContext('2d'); g.font = '600 20px sans-serif'; g.fillStyle = '#fff';
  for (let i = 0; i < n; i++) { upTo(a + (b - a) * (i + 0.5) / n); draw(); g.drawImage(R.domElement, (i % cols) * W, Math.floor(i / cols) * H); g.fillText(`${T.toFixed(2)} ${sw.act?.mv?.name || sw.act?.mv?.clip || sw.act?.kind || ''}`, (i % cols) * W + 8, Math.floor(i / cols) * H + 24); } window.size = [out.width, out.height]; window.done = true;
}
