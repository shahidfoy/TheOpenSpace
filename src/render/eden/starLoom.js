import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lean } from '../lean.js';
import { DESTINATIONS } from '../../data/destinations.js';
import { eden, UPGRADES } from '../../sim/eden.js';
import { locker } from '../../sim/locker.js';
import { percent, progress } from '../../sim/progress.js';
import { CAR_PRICES, START_CARS } from '../drive/career.js';
import { Batch } from './decor.js';
import { Y, at } from './grounds.js';
import { pearl } from './sanctuary.js';

// THE STAR LOOM, at the end of the walk round the Tree of Life: an old instrument nobody remembers building. In its middle a seed of
// glass with a small galaxy in it; about the seed two great rings turn, silver-blue for what you have DISCOVERED and gold for
// what you have COMPLETED, each lit as far round as you have come. Round its waist hang thirteen small rings, one for each kind of
// thing there is to do, and one that is full opens into a star. As you walk up, the light runs into them from nothing.

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2, HUB = 1.95, MOST = 16;
const seen = () => { try { return JSON.parse(localStorage.getItem('openspace_vistas') || '[]'); } catch { return []; } };
export const reckon = (app) => progress({ s: app?.state || app?.s || {}, e: eden.s, l: locker.s, seen: seen(), places: DESTINATIONS.filter((d) => d.status !== 'planned').map((d) => d.id), upgrades: UPGRADES, cars: { all: Object.keys(CAR_PRICES), free: [...START_CARS, 'jetski'] } });

function arcMat(U) {
  return new THREE.ShaderMaterial({
    uniforms: U, transparent: false,
    vertexShader: `attribute float aI; uniform float uK[${MOST}]; uniform vec3 uC[${MOST}]; varying vec2 vU; varying float vK, vBig; varying vec3 vC, vN, vE; void main() { int i = int(aI + 0.5); vU = uv; vK = uK[i]; vC = uC[i]; vBig = aI < 1.5 ? 1.0 : 0.0; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vE = normalize(-p.xyz); gl_Position = projectionMatrix * p; }`,
    fragmentShader: `varying vec2 vU; varying float vK, vBig; varying vec3 vC, vN, vE; uniform float uT;
      void main() { float a = vU.x, on = smoothstep(vK + 0.002, vK - 0.002, a) * step(0.0005, vK), f = pow(1.0 - abs(dot(normalize(vN), normalize(vE))), 2.0);
        float n = mix(12.0, 100.0, vBig), tick = smoothstep(0.86, 0.94, abs(fract(a * n) - 0.5) * 2.0), ten = vBig * smoothstep(0.965, 0.98, abs(fract(a * 10.0) - 0.5) * 2.0), belt = smoothstep(0.10, 0.07, abs(abs(fract(vU.y) - 0.5) - 0.25));
        vec3 metal = mix(vec3(0.035, 0.045, 0.085), vec3(0.34, 0.36, 0.46), f * 0.9 + 0.1 * max(0.0, vN.y)) + vec3(0.36, 0.27, 0.13) * (tick * 0.22 + ten) + vC * 0.05 * (1.0 - belt);
        float run = 0.75 + 0.35 * sin(a * 40.0 - uT * 2.2), head = exp(-pow((a - vK) * mix(26.0, 90.0, vBig), 2.0)) * step(0.0005, vK) * step(vK, 0.9995);
        vec3 c = mix(metal, vC * (0.95 * run + 0.5 * f + 0.7 * ten) * (1.0 - 0.22 * tick), on) + (vC * 0.6 + 0.8) * head * (0.8 + 0.3 * sin(uT * 5.0)); gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
const arc = (i, R, t, small) => { const g = new THREE.TorusGeometry(R, t, i < 2 ? 10 : 6, i < 2 ? (small ? 90 : 200) : 40); g.setAttribute('aI', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(i), 1)); return g; };

// the seed: a dark glass with a spiral of stars deep in it that brightens as the whole sum grows
function seedMat(U) {
  return new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec3 vP, vN, vW; void main() { vP = position; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 vP, vN, vW; uniform float uT, uAll; float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float h2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1,0)), f.x), mix(h1(i + vec2(0,1)), h1(i + vec2(1,1)), f.x), f.y); }
      void main() { vec3 E = normalize(cameraPosition - vW), N = normalize(vN); float f = pow(1.0 - max(0.0, dot(N, E)), 2.6), bright = 0.8 + 1.4 * uAll; vec3 c = vec3(0.012, 0.014, 0.05), o = N, d = -E;
        // (through the glass, to a disc lying aslant in the middle of it)
        for (int k = 0; k < 3; k++) { vec3 dn = normalize(E * 0.8 + vec3(0.25, 0.75, 0.0)); float t = -(dot(o, dn) + (float(k) - 1.0) * 0.07) / (dot(d, dn) + 1e-4); vec3 q = o + d * t; float r = length(q); if (t > 0.0 && r < 0.95) { float a = atan(q.z, q.x), s = 0.5 + 0.5 * cos(2.0 * a - log(r + 0.04) * 5.5 + uT * 0.35), g = exp(-r * 2.6), dust = h2(vec2(a * 3.0, r * 9.0) + uT * 0.05); c += (mix(vec3(0.25, 0.42, 1.0), vec3(1.0, 0.5, 0.8), smoothstep(0.6, 0.1, r)) * s * s * (0.35 + 0.9 * dust) * smoothstep(0.95, 0.4, r) * 0.55 + vec3(1.0, 0.86, 0.6) * g * g * 1.1) * bright * 0.6; vec2 u = q.xz * 26.0; float st = step(0.955 - 0.06 * uAll, h1(floor(u))); c += st * smoothstep(0.4, 0.0, length(fract(u) - 0.5)) * smoothstep(0.95, 0.7, r) * bright; } }
        c += mix(vec3(0.35, 0.65, 1.0), vec3(1.0, 0.8, 0.5), 0.5 + 0.5 * N.y) * f * 0.8; vec3 H = reflect(-E, N); c += smoothstep(0.93, 1.0, dot(H, normalize(vec3(-0.4, 0.8, 0.3)))) * 0.9; gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
}

export function buildStarLoom(A, ctx, S, app) {
  const [x, z] = at(5.3, 37), y = Y.deck, face = Math.atan2(at(5.3, 26)[0] - x, at(5.3, 26)[1] - z), small = lean(), M = pearl(), B = new Batch(), G = new THREE.Group(); G.position.set(x, y, z); G.name = 'star-loom'; S.add(G);
  // ---- what it stands on: three steps, a stem like a tulip's, gold in every seam
  const lathe = (rows, n = small ? 32 : 64) => new THREE.LatheGeometry(rows.map(([r, h]) => new THREE.Vector2(r, h)), n), ring = (R, t, h) => new THREE.TorusGeometry(R, t, 8, small ? 40 : 90).rotateX(Math.PI / 2).translate(0, h, 0);
  B.add(M.shell, lathe([[0.98, 0], [0.98, 0.06], [0.95, 0.09], [0.76, 0.09], [0.76, 0.15], [0.73, 0.18], [0.56, 0.18], [0.44, 0.24], [0.27, 0.36], [0.17, 0.56], [0.135, 0.78], [0.16, 0.96], [0.25, 1.1], [0.31, 1.17], [0.27, 1.2], [0.001, 1.16]]), x, y, z);
  for (const [R, t, h] of [[0.97, 0.012, 0.075], [0.75, 0.01, 0.165], [0.3, 0.016, 1.175], [0.142, 0.014, 0.8], [0.46, 0.012, 0.232]]) B.add(M.gold, ring(R, t, h), x, y, z); B.add(M.cyan, ring(0.86, 0.007, 0.094), x, y, z);
  // (five gold leaves folded up round the stem, and four fingers that hold the great ring's bearings)
  const leaf = (() => { const p = [], u = [], ix = [], n = 10; for (let i = 0; i <= n; i++) { const t = i / n, w = 0.115 * Math.sin(Math.PI * Math.min(1, t * 0.93 + 0.07)) ** 0.8 * (1 - t ** 5), r = 0.36 - 0.2 * Math.sin(t * 2.2) + 0.32 * t ** 3.2, h = 0.26 + t * 0.92; for (const s of [-1, 0, 1]) { p.push(s * w, h, r + (s ? 0 : 0.028)); u.push(s * 0.5 + 0.5, t); } if (i) for (const k of [0, 1]) { const a = (i - 1) * 3 + k; ix.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); } } const back = ix.length; for (let i = 0; i < back; i += 3) ix.push(ix[i], ix[i + 2], ix[i + 1]); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals(); { const N = g.attributes.normal, P = g.attributes.position; for (let i = 0; i < N.count; i++) { const s = (i % 3) - 1; N.setXYZ(i, s * 0.6, 0.15, 0.8); } void P; } return g; })();
  for (let k = 0; k < 5; k++) B.add(M.shell, leaf, x, y, z, { ry: (k / 5) * TAU });
  // ---- the plate in front, leaning back: the figures, in letters
  const cv = document.createElement('canvas'); cv.width = 768; cv.height = 448; const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
  const plate = new THREE.Group(); plate.position.set(Math.sin(face) * 0.98, 0.86, Math.cos(face) * 0.98); plate.rotation.set(-0.62, face, 0, 'YXZ'); G.add(plate); const pm = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.455), new THREE.MeshBasicMaterial({ map: tx, toneMapped: true })); pm.position.z = 0.021; plate.add(pm);
  { const f = new THREE.Mesh(new THREE.BoxGeometry(0.83, 0.5, 0.036), M.gold), b = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.72, 12), M.shell); f.castShadow = true; plate.add(f); b.position.set(Math.sin(face) * 0.96, 0.42, Math.cos(face) * 0.96); G.add(b); }
  // ---- what turns
  const U = { uT: { value: 0 }, uK: { value: new Array(MOST).fill(0) }, uC: { value: Array.from({ length: MOST }, () => new THREE.Color()) } }, UA = { uT: U.uT, uAll: { value: 0 } }, mat = arcMat(U);
  U.uC.value[0].set('#62d4ff'); U.uC.value[1].set('#ffb84a');
  const hub = new THREE.Group(); hub.position.y = HUB; G.add(hub); const a = new THREE.Mesh(arc(0, 1.0, 0.024, small), mat), b = new THREE.Mesh(arc(1, 0.8, 0.021, small), mat), seed = new THREE.Mesh(new THREE.SphereGeometry(0.42, small ? 28 : 48, small ? 18 : 32), seedMat(UA)); hub.add(a, b, seed);
  let now = reckon(app); const n = now.strands.length, turnAt = (i) => (i / n) * TAU, belt = new THREE.Group(); hub.add(belt);
  now.strands.forEach((q, i) => U.uC.value[i + 2].set(q.c));
  belt.add(new THREE.Mesh(mergeGeometries(now.strands.map((_, i) => arc(i + 2, 0.095, 0.015).rotateZ(Math.PI / 2).rotateY(turnAt(i)).translate(Math.sin(turnAt(i)) * 1.32, 0, Math.cos(turnAt(i)) * 1.32))), mat), new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.006, 5, 120).rotateX(Math.PI / 2), M.gold));
  // (in each small ring a bead; in a full one, a star)
  const star = (() => { const p = []; for (let k = 0; k < 8; k++) { const r = (j) => (j % 2 ? 0.026 : 0.085), c = (j) => [Math.sin((j / 8) * TAU) * r(j), Math.cos((j / 8) * TAU) * r(j), 0]; for (const s of [1, -1]) { const q = [[0, 0, 0.024 * s], c(k), c(k + 1)]; p.push(...q[0], ...(s > 0 ? [...q[2], ...q[1]] : [...q[1], ...q[2]])); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g; })();
  const beads = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.03), new THREE.MeshBasicMaterial(), n), stars = new THREE.InstancedMesh(star, new THREE.MeshBasicMaterial(), n), mx = new THREE.Matrix4(), qt = new THREE.Quaternion(), one = V(1, 1, 1), nil = V(1e-4, 1e-4, 1e-4), up = V(0, 1, 0); beads.frustumCulled = stars.frustumCulled = false; belt.add(beads, stars);
  B.flush(S);
  // ---- its figures
  const draw = () => {
    const g = cv.getContext('2d'), W = 768, H = 448, bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#0b1530'); bg.addColorStop(1, '#070a18'); g.fillStyle = bg; g.fillRect(0, 0, W, H); g.textBaseline = 'alphabetic'; g.fillStyle = '#ffe2b0'; g.font = '600 30px "Chakra Petch", sans-serif'; g.fillText('THE STAR LOOM', 34, 50);
    for (const [k, t, c, px] of [[now.found, 'DISCOVERED', '#7fdcff', 34], [now.done, 'COMPLETED', '#ffc561', 404]]) { g.fillStyle = c; g.font = '700 116px "Chakra Petch", sans-serif'; g.fillText(`${percent(k)}%`, px - 4, 178); g.font = '600 25px "Chakra Petch", sans-serif'; g.fillText(t, px, 214); }
    now.strands.forEach((q, i) => { const f = q.of === 'found', L = now.strands.filter((w) => w.of === q.of), j = L.indexOf(q), px = f ? 34 : 404, py = 248 + j * 28; g.fillStyle = 'rgba(255,255,255,0.72)'; g.font = '500 20px "Chakra Petch", sans-serif'; g.fillText(q.name, px, py + 7, 182); g.fillStyle = 'rgba(255,255,255,0.13)'; g.fillRect(px + 190, py - 5, 74, 9); g.fillStyle = q.c; g.fillRect(px + 190, py - 5, 74 * q.k, 9); g.textAlign = 'right'; g.font = '600 18px "Chakra Petch", sans-serif'; g.fillText(`${q.n}/${q.all}`, px + 334, py + 6); g.textAlign = 'left'; }); tx.needsUpdate = true;
  };
  draw(); document.fonts?.ready?.then(draw); const redraw = eden.on(() => { due = 0; }); let due = 0, near = 0, fill = 0; void redraw;
  A.round(x, y, z, 0.98, 0.18); A.round(x, y, z, 0.55, 2.4); { const px = x + Math.sin(face) * 0.98, pz = z + Math.cos(face) * 0.98; A.collider(px - 0.3, y, pz - 0.3, 0.6, 1.1, 0.6); }
  A.interact.push({ pos: V(x + Math.sin(face) * 1.5, y, z + Math.cos(face) * 1.5), r: 1.7, text: () => `The Star Loom · ${percent(now.all)}% of everything`, act: 'loom' });
  return (dt, t, P) => {
    const d = P ? Math.hypot(P.x - x, P.z - z) + Math.abs(P.y - y) * 0.7 : 99; if (d > 34) { near = fill = 0; return; } U.uT.value = t;
    near = d < 7 ? 1 : d > 11 ? 0 : near; fill = Math.max(0, Math.min(1, fill + (near ? dt / 2.6 : -dt / 1.2)));
    if ((due -= dt) <= 0) { due = 4; const was = JSON.stringify(now); now = reckon(app); if (JSON.stringify(now) !== was) draw(); }
    const e = 1 - (1 - fill) ** 3, idle = 0.35, K = U.uK.value, ks = (k) => k * (idle + (1 - idle) * e); K[0] = ks(now.found); K[1] = ks(now.done); now.strands.forEach((q, i) => { K[i + 2] = q.k * Math.max(0, Math.min(1, fill * 2.2 - i / n)); }); UA.uAll.value = now.all * (0.5 + 0.5 * e);
    a.rotation.set(0.42 + 0.1 * Math.sin(t * 0.31), t * 0.16, 0.2 * Math.sin(t * 0.23)); b.rotation.set(-0.6 + 0.12 * Math.sin(t * 0.27 + 1), -t * 0.21, 0.4 + 0.15 * Math.sin(t * 0.19)); seed.rotation.y = t * 0.12; seed.position.y = 0.02 * Math.sin(t * 0.8); belt.rotation.set(0.11, t * 0.07, 0.06 * Math.sin(t * 0.2));
    now.strands.forEach((q, i) => { const w = turnAt(i), p = V(Math.sin(w) * 1.32, 0, Math.cos(w) * 1.32), full = q.k >= 1 && K[i + 2] >= 0.999, c = U.uC.value[i + 2]; qt.setFromAxisAngle(up, w); beads.setMatrixAt(i, mx.compose(p, qt, full ? nil : one)); stars.setMatrixAt(i, mx.compose(p, qt, full ? one : nil)); beads.setColorAt(i, _c.copy(c).multiplyScalar(0.25 + 1.1 * Math.min(1, K[i + 2] * 4))); stars.setColorAt(i, _c.copy(c).multiplyScalar(1.7 + 0.4 * Math.sin(t * 2 + i))); }); beads.instanceMatrix.needsUpdate = stars.instanceMatrix.needsUpdate = true; if (beads.instanceColor) beads.instanceColor.needsUpdate = stars.instanceColor.needsUpdate = true;
  };
}
const _c = new THREE.Color();
