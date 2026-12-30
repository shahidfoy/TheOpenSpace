import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { lean } from '../lean.js';
import { SURF, roomed } from './surfaces.js';

// EDEN'S ORNAMENT: what makes a room more than a shell. Great ribs that rise from the floor and sweep over into the
// ceiling, layered armour plates, gold filigree in the floors, curved workstations. Everything of a room goes through a
// Batch, which leaves one mesh per material however many pieces there are: a bench with a hundred test tubes on it costs
// two draws. On phones the round things have fewer sides (seg).

export const seg = (n) => (lean() ? Math.max(6, Math.round(n * 0.6)) : n);

const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _c = new THREE.Color();
const KEEP = new Set(['position', 'normal', 'uv']);

export class Batch {
  constructor(base = new THREE.Matrix4(), by = new Map()) { this.base = base; this.by = by; }
  // a corner of the room to build in with its own zero and its own way round
  at(x, y, z, ry = 0, s = 1) {
    return new Batch(this.base.clone().multiply(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(0, ry, 0)), _s.set(s, s, s))), this.by);
  }
  // color: for a material that takes its colour from the shape (mat.vertexColors)
  add(mat, geo, x = 0, y = 0, z = 0, { rx = 0, ry = 0, rz = 0, s = 1, sx = s, sy = s, sz = s, color = 0xffffff } = {}) {
    const g = geo.clone(); g.parameters = undefined; g.type = 'BufferGeometry'; // (else kit.js smoothen takes it for the plain ball it was cut from)
    for (const k of Object.keys(g.attributes)) if (!KEEP.has(k)) g.deleteAttribute(k);
    const n = g.attributes.position.count;
    if (!g.index) g.setIndex(Array.from({ length: n }, (_, i) => i));
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
    if (mat.vertexColors) {
      const C = new Float32Array(n * 3), P = g.attributes.position, each = typeof color === 'function'; // (a function: a colour for each point, by where it is on the piece)
      if (!each) _c.set(color);
      for (let i = 0; i < n; i++) { if (each) _c.set(color(P.getX(i), P.getY(i), P.getZ(i))); _c.toArray(C, i * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(C, 3));
    }
    g.clearGroups(); g.morphAttributes = {};
    g.applyMatrix4(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz)).premultiply(this.base));
    if (!this.by.has(mat)) this.by.set(mat, []);
    this.by.get(mat).push(g);
    return this;
  }
  // all of it into the scene (or a group), a mesh a material
  flush(parent) {
    const out = [];
    for (const [mat, L] of this.by) {
      const geo = L.length > 1 ? mergeGeometries(L) : L[0];
      if (!geo) continue;
      if (L.length > 1) for (const g of L) g.dispose();
      const m = new THREE.Mesh(geo, mat), solid = !mat.transparent && !mat.userData.lit;
      m.castShadow = solid; m.receiveShadow = solid;
      parent.add(m); out.push(m);
    }
    this.by.clear();
    return out;
  }
}
// a model made of many small meshes, as one mesh a material (or all in the one given)
export function bake(group, mat = null) {
  const B = new Batch(), G = new THREE.Group();
  group.updateMatrixWorld(true);
  group.traverse((o) => { if (o.isMesh) new Batch(o.matrixWorld.clone(), B.by).add(mat || o.material, o.geometry); });
  B.flush(G);
  return G;
}

// ---------------------------------------------------------------- materials
const canvas = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const picture = (c, tiled = true) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (tiled) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
const rng = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };

// tall narrow plating with a sheen down each, for walls
function wallTex(base, seam, line, sd) {
  const n = 512, [c, g] = canvas(n), R = rng(sd);
  g.fillStyle = base; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 4; i++) {
    const x = i * 128, gr = g.createLinearGradient(x, 0, x + 128, 0);
    gr.addColorStop(0, 'rgba(0,0,0,0.2)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.07)'); gr.addColorStop(1, 'rgba(0,0,0,0.12)');
    g.fillStyle = gr; g.fillRect(x, 0, 128, n);
    g.fillStyle = seam; g.fillRect(x, 0, 3, n);
    const y = 130 + (i % 2) * 190; g.fillRect(x, y, 128, 3); g.fillStyle = line; g.fillRect(x + 3, y + 3, 125, 1);
  }
  const im = g.getImageData(0, 0, n, n), d = im.data;
  for (let i = 0; i < d.length; i += 4) { const k = 1 + (R() - 0.5) * 0.05; d[i] *= k; d[i + 1] *= k; d[i + 2] *= k; }
  g.putImageData(im, 0, 0);
  return picture(c);
}

// a hologram: bright at its edges, lines running up it
export function holoMat(color = 0x7fc8ff, k = 1) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uCol: { value: new THREE.Color(color) }, uT: HOLO_T, uK: { value: k } },
    vertexShader: 'varying vec3 vN, vV; varying float vY; void main(){ vN = normalMatrix * normal; vec4 w = modelMatrix * vec4(position,1.0); vY = w.y; vec4 mv = viewMatrix * w; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform vec3 uCol; uniform float uT, uK; varying vec3 vN, vV; varying float vY;
      void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.7); float l = 0.72 + 0.28 * sin(vY * 95.0 - uT * 5.0);
        gl_FragColor = vec4(uCol * (0.07 + f * 0.75) * l * uK, 1.0); }`,
  });
}
// clear glass: nearly nothing seen straight on, its edges catching the light, a soft window's reflection down one side
function glassMat() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vN, vV; void main(){ vN = normalMatrix * normal; vec4 mv = modelViewMatrix * vec4(position,1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
    fragmentShader: `varying vec3 vN, vV;
      void main(){ vec3 n = normalize(vN), v = normalize(vV); if (dot(n, v) < 0.0) n = -n;
        float f = pow(1.0 - abs(dot(n, v)), 2.6); vec3 r = reflect(-v, n);
        float w = smoothstep(0.35, 0.45, r.x) * smoothstep(0.75, 0.6, r.x) * smoothstep(-0.3, 0.3, r.y);
        gl_FragColor = vec4(vec3(0.62, 0.8, 0.92) * (0.35 + f * 0.75 + w * 0.35), 0.035 + f * 0.42 + w * 0.09);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
const HOLO_T = { value: 0 };
export const tickHolo = (t) => { HOLO_T.value = t; };

let D = null;
// the ones that shine, for probes.js
export const shiny = () => Object.values(D).filter((m) => m.envMap);
// env: the reflections the metals show (the rooms' own is too faint for gold to read as gold)
export function decorMats(env = null) {
  if (D) return D;
  const std = (o, k = 0) => { const m = new THREE.MeshStandardMaterial(o); if (k && env) { m.envMap = env; m.envMapIntensity = k; } return m; };
  const lit = (hex, k) => { const m = std({ color: 0x05070a, emissive: hex, emissiveIntensity: k }); m.userData.lit = true; return m; };
  D = {
    ivory: std({ color: 0xa79f90, metalness: 0.2, roughness: 0.36 }, 0.4),
    gold: std({ color: 0xe0ad58, metalness: 1, roughness: 0.27 }, 1.15),
    gun: std({ color: 0x343a45, metalness: 0.88, roughness: 0.36 }, 0.75),
    dark: std({ color: 0x14171d, metalness: 0.7, roughness: 0.42 }, 0.55),
    slate: roomed(std({ ...SURF.armour(), metalness: 0.62, roughness: 1, normalScale: new THREE.Vector2(0.9, 0.9) }, 0.8)),
    marble: roomed(std({ ...SURF.marble(), metalness: 0.12, roughness: 1, normalScale: new THREE.Vector2(0.7, 0.7) }, 1.0)),
    tile: roomed(std({ ...SURF.clean(), metalness: 0.18, roughness: 1, normalScale: new THREE.Vector2(0.8, 0.8) }, 0.7)),
    umber: std({ map: wallTex('#2b2420', '#120e0c', 'rgba(230,180,100,0.3)', 13), metalness: 0.4, roughness: 0.48 }, 0.3),
    navy: std({ map: wallTex('#20262f', '#0c0f14', 'rgba(150,200,240,0.22)', 17), metalness: 0.6, roughness: 0.42 }, 0.4),
    pale: std({ map: wallTex('#868c96', '#525964', 'rgba(255,255,255,0.4)', 19), metalness: 0.15, roughness: 0.36 }, 0.22),
    clear: glassMat(),
    paint: std({ color: 0xffffff, vertexColors: true, metalness: 0.2, roughness: 0.42 }, 0.4),
    liquid: std({ color: 0xffffff, vertexColors: true, emissive: 0xffffff, emissiveIntensity: 0.55, metalness: 0, roughness: 0.15 }, 0.4),
    cyan: lit(0x58e4ff, 1.6), amber: lit(0xffb765, 1.5), violet: lit(0xa070ff, 1.7), warm: lit(0xffdca8, 1.3),
  };
  // (a liquid glows in its own colour)
  D.liquid.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= vColor.rgb;'); };
  D.liquid.userData.lit = true;
  return D;
}

// ---------------------------------------------------------------- shapes
const smooth = (a, b, k) => a + (b - a) * (k * k * (3 - 2 * k));
const along = (keys, t) => { for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) return smooth(keys[i - 1][1], keys[i][1], (t - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0])); return keys.at(-1)[1]; };
const extrude = (shape, depth, bevel = 0.04, curve = 10) => {
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.001, depth - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: lean() ? 1 : 2, curveSegments: curve });
  g.translate(0, 0, -(depth - bevel * 2) / 2);
  return toCreasedNormals(g, 0.6);
};
const line = (pts, r, closed = false, sides = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed, 'centripetal'), Math.max(8, pts.length * (lean() ? 1 : 2)), r, sides, closed);
export { extrude, line };

// A RIB, in the plane across the wall: x is the way into the room, y up. It stands on a broad foot, narrows at the waist,
// is thickest where the wall turns into the ceiling, and runs out in a point along it. → { body, edge (its inner line) }
export function rib(H, R, { foot = 0.85, waist = 0.3, shoulder = 0.62, reach = 2.2, thick = 0.55 } = {}) {
  const wall = H - R, bend = R * Math.PI / 2, L = wall + bend + reach, n = lean() ? 20 : 36, outer = [], inner = [];
  const depth = [[0, foot], [0.07, foot * 0.94], [(wall * 0.42) / L, waist], [(wall + bend * 0.4) / L, shoulder], [(wall + bend) / L, shoulder * 0.62], [1, 0.05]];
  for (let i = 0; i <= n; i++) {
    const t = i / n, s = t * L, d = along(depth, t); let x, y, nx, ny;
    if (s < wall) { x = 0; y = s; nx = 1; ny = 0; }
    else if (s < wall + bend) { const a = Math.PI - (s - wall) / R; x = R + R * Math.cos(a); y = wall + R * Math.sin(a); nx = -Math.cos(a); ny = -Math.sin(a); }
    else { x = R + s - wall - bend; y = H; nx = 0; ny = -1; }
    outer.push(new THREE.Vector2(x, y)); inner.push(new THREE.Vector2(x + nx * d, y + ny * d));
  }
  const body = extrude(new THREE.Shape([...outer, ...inner.slice().reverse()]), thick, 0.05);
  return { body, edge: line(inner.map((p) => new THREE.Vector3(p.x, p.y, 0)).slice(1, -1), 0.035) , foot };
}
const TURN = { w: 0, e: Math.PI, n: -Math.PI / 2, s: Math.PI / 2 };
// ribs along a room's wall, at these places on it
export function ribs(A, B, r, SH, side, places, o, body, edge) {
  const g = (o.made ||= rib(r.h, SH.R, o));
  for (const u of places) {
    const x = side === 'w' ? r.x0 : side === 'e' ? r.x1 : u, z = side === 'n' ? r.z0 : side === 's' ? r.z1 : u;
    B.at(x, 0, z, TURN[side]).add(body, g.body).add(edge, g.edge);
    const f = g.foot, t = 0.5;
    if (side === 'w') A.collider(x, 0, z - t / 2, f, 2.4, t); else if (side === 'e') A.collider(x - f, 0, z - t / 2, f, 2.4, t);
    else if (side === 'n') A.collider(x - t / 2, 0, z, t, 2.4, f); else A.collider(x - t / 2, 0, z - f, t, 2.4, f);
  }
}
// put something on a wall, facing the room: a batch whose x runs along the wall and whose z points into the room
export const onWall = (B, r, side, u, y, off = 0.02) => B.at(side === 'w' ? r.x0 + off : side === 'e' ? r.x1 - off : u, y, side === 'n' ? r.z0 + off : side === 's' ? r.z1 - off : u, { n: 0, s: Math.PI, w: Math.PI / 2, e: -Math.PI / 2 }[side]);

// an escutcheon: a long plate, drawn in at the waist and pointed top and bottom
export function shieldShape(w, h) {
  const a = w / 2, b = h / 2, s = new THREE.Shape();
  s.moveTo(0, b); s.quadraticCurveTo(a * 0.35, b * 0.86, a, b * 0.72); s.quadraticCurveTo(a * 0.66, 0, a * 0.8, -b * 0.55);
  s.quadraticCurveTo(a * 0.4, -b * 0.8, 0, -b); s.quadraticCurveTo(-a * 0.4, -b * 0.8, -a * 0.8, -b * 0.55); s.quadraticCurveTo(-a * 0.66, 0, -a, b * 0.72); s.quadraticCurveTo(-a * 0.35, b * 0.86, 0, b);
  return s;
}
const outline = (shape, z, n = 48) => shape.getSpacedPoints(n).slice(0, -1).map((p) => new THREE.Vector3(p.x, p.y, z));
// plates one over another, a gold line round the upper one and a lit slit down the middle
export function escutcheon(B, w, h, under, over, gold, glow) {
  B.add(under, extrude(shieldShape(w, h), 0.16, 0.05), 0, 0, 0.08);
  const top = shieldShape(w * 0.7, h * 0.76);
  B.add(over, extrude(top, 0.14, 0.05), 0, h * 0.02, 0.2);
  B.add(gold, line(outline(top, 0.27), 0.018, true), 0, h * 0.02, 0);
  B.add(glow, extrude(shieldShape(w * 0.1, h * 0.46), 0.05, 0.01), 0, h * 0.03, 0.28);
}
// a pointed arch, w wide and h tall, from the floor
export function archShape(w, h) {
  const a = w / 2, s = new THREE.Shape(), k = h - a * 1.25;
  s.moveTo(-a, 0); s.lineTo(-a, k); s.quadraticCurveTo(-a, h - a * 0.35, 0, h); s.quadraticCurveTo(a, h - a * 0.35, a, k); s.lineTo(a, 0); s.lineTo(-a, 0);
  return s;
}
export const archLine = (w, h, z = 0, n = 40) => { const P = archShape(w, h).getSpacedPoints(n * 2).filter((p) => p.y > 0.01); return P.map((p) => new THREE.Vector3(p.x, p.y, z)); };

// ARMOUR ROUND AN AXIS: n plates, each a slice of a turned profile [[r, y], ...], narrowing by taper(0..1 up it)
export function armour(profile, n, { gap = 0.08, taper = () => 1, turn = 0 } = {}) {
  const P = profile.map(([r, y]) => new THREE.Vector2(r, y)), y0 = Math.min(...P.map((p) => p.y)), y1 = Math.max(...P.map((p) => p.y)), w = (Math.PI * 2) / n - gap, L = [];
  for (let i = 0; i < n; i++) {
    const g = new THREE.LatheGeometry(P, seg(Math.max(5, Math.round(40 / n))), -w / 2, w), p = g.attributes.position, mid = (i / n) * Math.PI * 2 + turn;
    for (let k = 0; k < p.count; k++) { const x = p.getX(k), z = p.getZ(k), r = Math.hypot(x, z), a = Math.atan2(x, z) * taper((p.getY(k) - y0) / (y1 - y0)) + mid; p.setXYZ(k, Math.sin(a) * r, p.getY(k), Math.cos(a) * r); }
    g.computeVertexNormals(); L.push(g);
  }
  const g = mergeGeometries(L); for (const q of L) q.dispose();
  return g;
}
export const turned = (profile, n = 32) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg(n));
export const hoop = (r, t = 0.03, n = 72) => { const g = new THREE.TorusGeometry(r, t, 6, seg(n)); g.rotateX(Math.PI / 2); return g; };

// FILIGREE for a floor: rings, and blades pointing out between them, lying flat
export function rosette(B, mat, x, z, r0, r1, n, y = 0.012) {
  for (const [a, w] of [[r0, 0.06], [r0 + 0.17, 0.035], [r1, 0.06]]) B.add(mat, new THREE.RingGeometry(a, a + w, seg(96)), x, y, z, { rx: -Math.PI / 2 });
  const k = r1 - r0, b = new THREE.Shape(), wd = Math.min(0.42, (r0 * 3.2) / n);
  b.moveTo(0, r0 + k * 0.16); b.quadraticCurveTo(wd * 0.6, r0 + k * 0.4, wd * 0.12, r0 + k * 0.62); b.lineTo(0, r1 - 0.06); b.lineTo(-wd * 0.12, r0 + k * 0.62); b.quadraticCurveTo(-wd * 0.6, r0 + k * 0.4, 0, r0 + k * 0.16);
  const hole = new THREE.Path(); hole.moveTo(0, r0 + k * 0.24); hole.quadraticCurveTo(-wd * 0.34, r0 + k * 0.4, 0, r0 + k * 0.58); hole.quadraticCurveTo(wd * 0.34, r0 + k * 0.4, 0, r0 + k * 0.24); b.holes.push(hole);
  const g = new THREE.ShapeGeometry(b, 6);
  for (let i = 0; i < n; i++) B.add(mat, g, x, y, z, { rx: -Math.PI / 2, rz: ((i + 0.5) / n) * Math.PI * 2 });
}
// a line inlaid in the floor through these [x, z] points
export function inlay(B, mat, pts, w = 0.06, y = 0.012) {
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = pts[i - 1], [c, d] = pts[i], L = Math.hypot(c - a, d - b);
    B.add(mat, new THREE.PlaneGeometry(L + w, w), (a + c) / 2, y, (b + d) / 2, { rx: -Math.PI / 2, rz: -Math.atan2(d - b, c - a) });
  }
}

// a curved sheet of light in front of whoever stands at the middle of it: its picture reads the right way from there
export function curvedScreen(rad, h, arc) {
  const g = new THREE.CylinderGeometry(rad, rad, h, seg(20), 1, true, Math.PI - arc / 2, arc), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
  return g;
}
export const screenMat = (map, k = 0.95) => { const m = new THREE.MeshBasicMaterial({ map, transparent: true, opacity: k, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }); m.userData.lit = true; return m; };

// A WORKSTATION: a wing-shaped desk on a splayed foot, its controls lit, and a curved screen standing in the air over it.
// Whoever works there stands at +z of it, facing −z
export function workstation(B, screen, { w = 1, body, top, trim, glow }) {
  const arc = 1.5 * w, r = 1.35, sec = (r0, r1, a) => { const s = new THREE.Shape(); s.absarc(0, 0, r1, Math.PI / 2 - a / 2, Math.PI / 2 + a / 2, false); s.absarc(0, 0, r0, Math.PI / 2 + a / 2, Math.PI / 2 - a / 2, true); return s; };
  const flat = (g) => { g.rotateX(-Math.PI / 2); return g; }, z = r - 0.3; // (the middle of the arc: where you stand)
  B.add(body, flat(extrude(sec(r - 0.38, r + 0.24, arc), 0.1, 0.03, 16)), 0, 0.9, z);
  B.add(top, flat(extrude(sec(r - 0.3, r + 0.1, arc * 0.93), 0.05, 0.015, 16)), 0, 0.96, z);
  B.add(glow, flat(new THREE.ShapeGeometry(sec(r - 0.2, r - 0.17, arc * 0.86), 16)), 0, 0.992, z);
  for (let i = -3; i <= 3; i++) { const a = i * arc * 0.115; B.add(i % 3 ? body : glow, new THREE.BoxGeometry(0.12, 0.02, 0.07), Math.sin(a) * (r - 0.06), 0.99, z - Math.cos(a) * (r - 0.06), { ry: -a }); }
  B.add(trim, line(Array.from({ length: 14 }, (_, i) => { const a = -arc / 2 + (arc * i) / 13; return new THREE.Vector3(Math.sin(a) * (r + 0.26), 0.92, z - Math.cos(a) * (r + 0.26)); }), 0.022));
  // the foot: two blades leaning out from a spine
  const leg = new THREE.Shape(); leg.moveTo(-0.34, 0); leg.lineTo(0.42, 0); leg.quadraticCurveTo(0.12, 0.2, 0.1, 0.5); leg.quadraticCurveTo(0.1, 0.74, 0.4, 0.88); leg.lineTo(-0.3, 0.88); leg.quadraticCurveTo(-0.1, 0.5, -0.34, 0);
  const L = extrude(leg, 0.14, 0.03, 8);
  for (const s of [-1, 1]) B.add(body, L, s * 0.42 * w, 0, z - r + 0.1, { ry: Math.PI / 2 + s * 0.35 });
  B.add(trim, new THREE.BoxGeometry(0.9 * w, 0.05, 0.08), 0, 0.42, z - r + 0.08);
  B.add(screen, curvedScreen(r + 0.12, 0.66, arc * 0.84), 0, 1.5, z);
  for (const s of [-1, 1]) { const a = s * arc * 0.43; B.add(trim, new THREE.CylinderGeometry(0.018, 0.028, 0.94, 6), Math.sin(a) * (r + 0.12), 1.4, z - Math.cos(a) * (r + 0.12)); }
}

// a readout: rows of figures, a trace, a dial and a map of dots, never twice the same
export function readout(sd, tint, title = '', w = 512, h = 192) {
  const [c, g] = canvas(w, h), R = rng(sd * 7919 + 1);
  g.fillStyle = 'rgba(4,16,24,0.62)'; g.fillRect(0, 0, w, h);
  g.strokeStyle = g.fillStyle = tint; g.lineWidth = 1; g.globalAlpha = 0.16;
  for (let x = 0; x < w; x += 24) g.fillRect(x, 0, 1, h); for (let y = 0; y < h; y += 24) g.fillRect(0, y, w, 1);
  g.globalAlpha = 0.9; g.lineWidth = 2; g.strokeRect(5, 5, w - 10, h - 10); g.fillRect(5, 5, 60, 5);
  g.font = '700 17px "Chakra Petch", sans-serif'; g.fillText(title, 18, 32);
  g.beginPath(); for (let x = 0; x < 210; x += 3) g.lineTo(18 + x, 100 - Math.sin(x * 0.05 + sd) * 22 - Math.sin(x * 0.17 + sd * 2) * 9 - R() * 5); g.stroke();
  g.globalAlpha = 0.35; for (let i = 0; i < 26; i++) { const k = 6 + R() * 34; g.fillRect(18 + i * 8, h - 16 - k, 5, k); }
  g.globalAlpha = 0.9; const cx = 300, cy = 100; for (const [r, a] of [[52, 1], [42, 0.55], [30, 0.8]]) { g.globalAlpha = a * 0.8; g.lineWidth = r === 42 ? 6 : 2; g.beginPath(); g.arc(cx, cy, r, sd + r, sd + r + 2 + R() * 3.5); g.stroke(); }
  g.globalAlpha = 1; g.font = '700 22px "Share Tech Mono", monospace'; g.textAlign = 'center'; g.fillText(String(Math.floor(R() * 90 + 10)), cx, cy + 8); g.textAlign = 'left';
  g.font = '500 13px "Share Tech Mono", monospace';
  for (let i = 0; i < 8; i++) { g.globalAlpha = 0.85; g.fillText(`${(R() * 1e4 | 0).toString(16).toUpperCase().padStart(4, '0')}`, 376, 34 + i * 19); g.globalAlpha = 0.5; g.fillRect(420, 26 + i * 19, 12 + R() * 66, 8); }
  return picture(c, false);
}
