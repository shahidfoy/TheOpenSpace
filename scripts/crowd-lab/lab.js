// THE STREET'S PEOPLE, side by side, as the game draws them: the near figure (npcVrm.js Figure) and the lighter one (crowdModels.js BakedCrowd).
// Pictures are taken by shoot.mjs. shot(list, opt): list of { key, act..., t } (a state as streetLife.js hands it over)
import * as THREE from 'three';
import { CROWD, BakedCrowd, fitLook } from '../../src/render/chars/crowdModels.js';
import { __template, __Figure as Figure } from '../../src/render/chars/npcVrm.js';
import { randomLook, quietLook, Carried } from '../../src/render/osm/streetPeople.js';
import { momentOf } from '../../src/render/chars/pedActs.js';

const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true;
document.body.append(r.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color('#c9ccd2');
const hemi = new THREE.HemisphereLight(0xffffff, 0x9a94a8, 1.7), sun = new THREE.DirectionalLight(0xfff4e4, 2.4); sun.position.set(-3, 5, 6); scene.add(hemi, sun);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x9a9ca4 })); scene.add(floor);
const cam = new THREE.PerspectiveCamera(22, 1, 0.05, 300);
const view = { camera: cam, app: { quality: 'high', renderer: r }, sun, hemi };
const WB = { value: new THREE.Color(1, 1, 1) }, FL = { value: 1 };
const far = new BakedCrowd(view, scene, { FLOOR: FL, WB, skinRef: new THREE.Color(0xf6dccb) });
const ramp = null, carried = new Carried(scene, ramp);
const baked = new Set(), looks = new Map();
export const keys = () => CROWD.map((e) => e.key);
const entry = (k) => CROWD.find((e) => e.key === k);
// a look for a model; the same number, the same look
function lookOf(e, seed, region = 'tokyo') {
  const id = e.key + seed; if (looks.has(id)) return looks.get(id);
  const R = Math.random; let s = seed * 7919 + 13; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
  try { const L = quietLook(fitLook(randomLook({ region, temp: 15, fit: false }), e)); looks.set(id, L); return L; } finally { Math.random = R; }
}
// from: { yaw (camera round them, 0 the front), h (looks at), d, fov }
export async function shot(list, { w = 1500, h = 700, yaw = 0, up = 0.9, d = null, fov = 22, gap = 0.95, tall = 2.1, lift = 0, lite = false, cols = null, high = 0.25, bare = false } = {}) {
  r.setSize(w, h); cam.aspect = w / h; cam.fov = fov; cam.updateProjectionMatrix();
  const figs = [], out = [];
  carried.list.length = 0;
  const n = cols || list.length, rows = Math.ceil(list.length / n), D = d ?? Math.max(tall / 2 / Math.tan((fov * Math.PI) / 360), (n * gap) / 2 / Math.tan((fov * Math.PI) / 360) / cam.aspect) * 1.02;
  cam.position.set(Math.sin(yaw) * D, up + high * D * 0.2, Math.cos(yaw) * D); cam.lookAt(0, up + lift, 0); cam.updateMatrixWorld();
  const near = { slots: new Map(), far: { now: 5 } };
  far.begin(5);
  for (const [i, q] of list.entries()) {
    const e = entry(q.key), tpl = await __template(e); if (!tpl) { out.push([q.key, 'FAILED']); continue; }
    const L = lookOf(e, q.seed ?? i + 1, q.region), x = ((i % n) - (n - 1) / 2) * gap;
    const p = { look: L, scale: 1, phase: q.phase ?? 1.2, pos: { x, y: 0, z: 0 }, yaw: Math.PI + (q.yaw || 0), gait: 0, down: 0, flee: 0, ...q.p };
    const U = p.act; momentOf(p, q.t ?? 2); if (q.p && 'act' in q.p) p.act = U; if (q.u != null) p.actU = q.u;
    if (lite) {
      if (!baked.has(e)) { await far.bake(e, tpl.lite, Figure); baked.add(e); }
      L._an = null; far.now = 5; far.take(p); L._an.in = 1; if (q.p?.gait) { for (let k = 0; k < 30; k++) { far.now += 0.03; p.pos.z += 0.04 * q.p.gait; } }
      L._an = null; p.pos.z = 0; far.now = 5; for (const M of far.models.values()) M.near.count = M.far.count = M.near.count; out.push([q.key, 'lite']);
      carried.list.push(p); figs.push({ p }); continue;
    }
    const f = new Figure(tpl); scene.add(f.root); f.dress(p); f.phi = q.phi ?? 0.1;
    if (bare) for (const m of f.mats) if (m.userData.recolor) m.userData.recolor.amt.value = 0;
    f.speed = (p.gait || 0) * 1.35; const steps = 40;
    for (let k = 0; k < steps; k++) { f.last = null; f.pose(p, 1 / 30); }
    f.root.visible = true; figs.push({ p, f }); near.slots.set(L, { fig: f, fedNow: true }); carried.list.push(p);
    out.push([q.key, +tpl.height.toFixed(2), +f.k.toFixed(2), f.mats.map((m) => m.name.replace(/^N00_|^F00_/, '')).join(' ')]);
  }
  if (lite) { // (all of them again, in one go)
    far.begin(5); for (const { p } of figs) { p.look._an = { phi: 0.1, x: p.pos.x, z: p.pos.z, t: 5, v: (p.gait || 0) * 1.35, clip: null, row: 0, was: 0, turn: -9, seed: q0(p), act: {}, w: {}, in: 1, go: p.gait > 0 }; far.take(p); }
  }
  far.end(); scene.updateMatrixWorld(true); carried.end(near);
  if (lite) for (const M of far.models.values()) for (const m of [M.near, M.far]) if (m.count) m.geometry.attributes.iC.needsUpdate = true;
  r.render(scene, cam); r.render(scene, cam);
  const url = r.domElement.toDataURL('image/jpeg', 0.92);
  for (const { f } of figs) f?.dispose();
  return { url, out };
}
const q0 = (p) => (p.actU != null ? (p.actU - 5) / 10 : 0.3);
window.LAB = { shot, keys, far, scene, cam, r, entry, lookOf };
document.title = 'ready';
