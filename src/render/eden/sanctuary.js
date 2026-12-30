import * as THREE from 'three';
import { lean } from '../lean.js';
import { Batch, decorMats, line, seg } from './decor.js';
import { portal, portalGlow } from './curves.js';
import { mats, put } from './kit.js';
import { SURF } from './surfaces.js';
import { HALLS, ROOMS } from './layout.js';
import { ARCHED, BALCONY, C, DECKS, OBS, RAILS, RIBS, RIVERS, RW, STAIRS, Y, at, polar, riverAt, turn } from './grounds.js';
import { footbridge } from './timber.js';

// THE GARDEN'S ARCHITECTURE, grown rather than built: sixteen pale ribs that spring from the terrace and meet thirty-four
// metres up round a ring of light, glass between them and the stars beyond; the promenade, the terrace over it, the
// overlook at the door, stairs down to the water, the ramp that winds up the trunk and the bridges. The plan is in
// grounds.js; everything here only follows it.

const D = Math.PI / 180, V = (x, y, z) => new THREE.Vector3(x, y, z), mix = (a, b, k) => a + (b - a) * k;
let P = null;
export function pearl(env = null) {
  if (P) return P;
  const std = (o, k) => { const m = new THREE.MeshStandardMaterial(o); if (env && k) { m.envMap = env; m.envMapIntensity = k; } return m; };
  const flags = SURF.flags();
  P = {
    ceil: std({ color: 0xb4acbd, roughness: 0.85, emissive: 0x9a8ea6, emissiveIntensity: 0.32 }), // (overhead, where little light gets to)
    shell: std({ color: 0xb4acbd, roughness: 0.36, metalness: 0.04 }, 0.35), floor: std({ color: 0x8d8791, roughness: 0.48, metalness: 0.06 }, 0.5), tread: std({ color: 0x928b95, roughness: 0.42, metalness: 0.03 }, 0.35),
    gold: std({ color: 0xe9bd72, metalness: 1, roughness: 0.24 }, 1.2), stone: std({ ...flags, color: 0xa8a49c, roughness: 1 }), bark: std({ color: 0x7a5233, roughness: 0.7 }, 0.2),
    warm: std({ color: 0x120d08, emissive: 0xffd9a0, emissiveIntensity: 1.7 }), cyan: std({ color: 0x05080c, emissive: 0x62dcff, emissiveIntensity: 1.5 }), dark: std({ color: 0x10151c, roughness: 0.6 }),
  };
  // (the floor: broad plates laid out from the tree, with a fine gold seam between them, worked out where it stands)
  P.floor.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <project_vertex>', '#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt; float gm; float f1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float f2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(f1(i), f1(i + vec2(1,0)), f.x), mix(f1(i + vec2(0,1)), f1(i + vec2(1,1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 q = vAt.xz - vec2(${C[0].toFixed(1)}, ${C[1].toFixed(1)}); float r = length(q), a = atan(q.y, q.x) / 6.28318 * 64.0, row = floor((r - 24.5) / 2.5); a += mod(row, 2.0) * 0.5; float er = abs(fract((r - 24.5) / 2.5 + 0.5) - 0.5) * 2.5, ea = abs(fract(a + 0.5) - 0.5) * 6.28318 * r / 64.0, e = min(er, ea), w = fwidth(r) + 0.004;
        gm = smoothstep(0.018 + w, 0.012, e) * smoothstep(0.2, 0.02, w); float id = f1(vec2(floor(a), row)); float ve = abs(f2(q * 0.9 + id * 40.0 + f2(q * 2.3) * 1.6) - 0.5); diffuseColor.rgb *= 0.86 + 0.16 * id; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.52, 0.42), smoothstep(0.05, 0.0, ve) * 0.35); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.56, 0.26), gm); }`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(metalness, 0.95, gm);').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.3, gm);');
  };
  P.floor.customProgramCacheKey = () => 'eden-pearl-floor';
  return P;
}

// a section [[r, y], ...] (going round it anticlockwise, r to the right and y up) carried round from angle a0 to a1; lift(t): how much
// higher it is on the way; inR: r may move too. Flat faces, their ends closed
export function swept(sec, a0, a1, { lift = null, step = 1.6, caps = true, open = false, shift = null } = {}) {
  const n = Math.max(1, Math.ceil(Math.abs(a1 - a0) / (lean() ? step * 1.7 : step))), p = [], nr = [], uv = [], ix = [], m = open ? sec.length - 1 : sec.length, way = Math.sign(a1 - a0);
  for (let q = 0; q < m; q++) {
    const [r0, y0] = sec[q], [r1, y1] = sec[(q + 1) % sec.length], L = Math.hypot(r1 - r0, y1 - y0) || 1, nx = (y1 - y0) / L, ny = -(r1 - r0) / L, b = p.length / 3;
    for (let i = 0; i <= n; i++) { const t = i / n, a = mix(a0, a1, t), c = Math.cos(a * D), s = Math.sin(a * D), h = lift ? lift(t) : 0, o = shift ? shift(a) : 0; for (const [r, y, v] of [[r0 + o, y0, 0], [r1 + o, y1, L]]) { p.push(C[0] + c * r, y + h, C[1] + s * r); nr.push(nx * c, ny, nx * s); uv.push((a * D * 28) / 4, (v + y0) / 4); } if (i < n) { const k = b + i * 2; if (way > 0) ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); else ix.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }
  }
  if (caps && !open && Math.abs(a1 - a0) < 359) for (const e of [0, 1]) { const a = e ? a1 : a0, c = Math.cos(a * D), s = Math.sin(a * D), h = lift ? lift(e) : 0, b = p.length / 3, sg = (e ? 1 : -1) * way; for (const [r, y] of sec) { p.push(C[0] + c * r, y + h, C[1] + s * r); nr.push(-s * sg, 0, c * sg); uv.push(r / 4, y / 4); } for (let i = 1; i < sec.length - 1; i++) if ((e ? 1 : -1) * way > 0) ix.push(b, b + i, b + i + 1); else ix.push(b, b + i + 1, b + i); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nr, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); return g;
}
const flatTop = (r0, r1, y) => [[r1, y], [r0, y]];
const slab = (r0, r1, y0, y1) => [[r0, y0], [r1, y0], [r1, y1], [r0, y1]];
// a rounded edge to a floor or a bridge: fuller below, drawn in to the walking line
const lip = (r0, r1, y, t) => [[r0 + 0.16, y - t], [r1 - 0.16, y - t], [r1, y - t * 0.45], [r1, y - 0.03], [r1 - 0.04, y], [r0 + 0.04, y], [r0, y - 0.03], [r0, y - t * 0.45]];
// a straight bridge along the angle a: its section across, its height along
function span(q, r0, r1, t, extra = 0) {
  const n = lean() ? 14 : 26, p = [], nr = [], uv = [], ix = [], c = Math.cos(q.a * D), s = Math.sin(q.a * D), sec = lip(-q.half - extra, q.half + extra, 0, t);
  for (let k = 0; k < sec.length; k++) { const [u0, y0] = sec[k], [u1, y1] = sec[(k + 1) % sec.length], L = Math.hypot(u1 - u0, y1 - y0) || 1, nx = (y1 - y0) / L, ny = -(u1 - u0) / L, b = p.length / 3; for (let i = 0; i <= n; i++) { const l = mix(r0, r1, i / n), h = q.y((l - q.r0) / (q.r1 - q.r0)); for (const [u, y, v] of [[u0, y0, 0], [u1, y1, L]]) { p.push(C[0] + c * l + s * u, h + y, C[1] + s * l - c * u); nr.push(s * nx, ny, -c * nx); uv.push(l / 4, v / 4); } if (i < n) { const w = b + i * 2; ix.push(w, w + 1, w + 2, w + 1, w + 3, w + 2); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nr, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); return g;
}

// the dome's own line: f 0 at the terrace .. 1 at the crown → [r, y]
export const RISE = 27.6, vault = (f, off = 0) => { const q = f * 1.5; return [(31.75 + off) * Math.cos(q) ** 0.87, Y.terrace - 0.1 + (RISE + off) * Math.sin(q) ** 0.87]; };
// one of its ribs, in the plane x (out) y: broad at the foot, drawn in, its inner edge a line of light
function rib(w0, w1, d0, d1, to = 1) {
  const n = lean() ? 22 : 40, p = [], nr = [], ix = [], uv = [], prof = [[-1, 0], [-1, 0.5], [-0.42, 1], [0.42, 1], [1, 0.5], [1, 0]], edge = [], at_ = (f) => { const [r, y] = vault(f), [a, b] = vault(Math.min(1, f + 0.004)), [c, d] = vault(Math.max(0, f - 0.004)), L = Math.hypot(a - c, b - d) || 1; return { r, y, nx: -(b - d) / L, ny: (a - c) / L }; };
  for (let k = 0; k < prof.length - 1; k++) { const A = prof[k], B = prof[k + 1], b = p.length / 3; for (let i = 0; i <= n; i++) { const f = (i / n) * to, q = at_(f), w = mix(w0, w1, f ** 0.7), d = mix(d0, d1, f ** 0.6) + 0.5 * Math.max(0, 1 - f * 9) ** 2; for (const [u, v] of [A, B]) { p.push(q.r + q.nx * d * v, q.y + q.ny * d * v, u * w); const du = (B[0] - A[0]) * w, dv = (B[1] - A[1]) * d, L = Math.hypot(du, dv), a = -dv / L, c = du / L; nr.push(q.nx * c, q.ny * c, a); uv.push(f * 10, u); } if (i < n) { const s = b + i * 2; ix.push(s, s + 1, s + 2, s + 1, s + 3, s + 2); } if (k === 2 && i) edge.push(V(q.r + q.nx * (d + 0.015), q.y + q.ny * (d + 0.015), 0)); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nr, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
  return { body: g, edge };
}
// the glass: seen only where it turns away from you or catches the sun, with fine cells in it like a leaf's
function glassMat(sun) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending, uniforms: { uSun: sun },
    vertexShader: 'varying vec3 vW, vN; varying vec2 vU; void main(){ vU = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform vec3 uSun; varying vec3 vW, vN; varying vec2 vU;
      void main(){ vec3 E = normalize(vW - cameraPosition), N = normalize(vN); float f = pow(1.0 - abs(dot(E, N)), 3.0), sun = max(0.0, dot(reflect(E, N), uSun)); vec2 g = vec2(vU.x * 96.0, vU.y * 26.0); g.x += mod(floor(g.y), 2.0) * 0.5; vec2 e = abs(fract(g) - 0.5); float w = max(fwidth(g.x), fwidth(g.y)), l = smoothstep(0.5 - 0.02 - w, 0.5, max(e.x, e.y)) * smoothstep(0.5, 0.1, w);
        float low = smoothstep(15.0, 5.0, vW.y); vec3 c = vec3(0.10, 0.17, 0.34) * (f * 0.55 + l * 0.10) + vec3(1.0, 0.86, 0.62) * (pow(sun, 60.0) * 0.35 + pow(sun, 9.0) * 0.03) + vec3(0.016, 0.045, 0.17) + vec3(0.06, 0.10, 0.26) * low;
        gl_FragColor = vec4(c, 1.0);\n#include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// → the numbers garden.js needs of it
export function sanctuary(A, view, S, sun) {
  const M = pearl(view.app.env), K = mats(), B = new Batch(), small = lean(), all = [0, 360];
  // ---- floors: the promenade, its wall down to the water garden, the terrace over it
  B.add(M.floor, swept(flatTop(24.35, 32.2, 0), ...all, { open: true, caps: false }));
  B.add(M.shell, swept([[24.36, 0], [24.36, -0.06], [24.42, -0.5], [24.5, -0.6], [24.75, -0.6]], ...all, { open: true, caps: false }));
  B.add(M.warm, swept([[24.4, -0.42], [24.38, -0.36]].reverse(), ...all, { open: true, caps: false }));
  B.add(M.stone, swept([[24.62, -0.45], [24.62, -5]], ...all, { open: true, caps: false }));
  B.add(M.shell, swept(lip(27, 32.2, Y.terrace, 0.5), ...all, { caps: false }));
  B.add(M.floor, swept(flatTop(27.06, 30.4, Y.terrace + 0.012), ...all, { open: true, caps: false }));
  B.add(M.warm, swept([[27.2, Y.terrace - 0.515], [27.34, Y.terrace - 0.515]], ...all, { open: true, caps: false }));
  B.add(M.gold, swept([[26.985, Y.terrace - 0.2], [26.985, Y.terrace - 0.12]].reverse(), ...all, { open: true, caps: false }));
  // (the trough along the glass that the terrace's trees stand in)
  B.add(M.shell, swept([[30.35, Y.terrace], [30.55, Y.terrace], [30.55, Y.terrace + 0.42], [30.35, Y.terrace + 0.42]], ...all, { caps: false })).add(M.gold, swept([[30.33, Y.terrace + 0.42], [30.57, Y.terrace + 0.42], [30.57, Y.terrace + 0.45], [30.33, Y.terrace + 0.45]], ...all, { caps: false }));
  B.add(K.soil, swept(flatTop(30.5, 32.1, Y.terrace + 0.34), ...all, { open: true, caps: false }));
  // ---- the wall behind the promenade, open at the two doors
  const DW = [[4.6, 9.2], [11, 6.4]], wallSec = [[31.6, 0], [31.6, 0.35], [31.95, 0.7], [31.95, 4.6], [31.5, 5.3], [30.6, Y.terrace - 0.5]], gaps = [[8.6, 20.6], [55.8, 68.2]]; void DW;
  for (const [a, b] of [[20.6, 55.8], [68.2, 368.6]]) { B.add(M.shell, swept(wallSec.slice().reverse(), a, b, { open: true, caps: false })); for (const [r, y] of [[31.58, 0.36], [31.93, 4.62]]) B.add(M.gold, swept(slab(r - 0.02, r + 0.05, y - 0.02, y + 0.025), a, b)); B.add(M.warm, swept(slab(31.5, 31.56, 0.02, 0.07), a, b)); }
  for (const [a, b] of gaps) B.add(M.shell, swept([[31.95, 5.05], [31.5, 5.3], [30.6, Y.terrace - 0.5]].reverse(), a, b, { open: true, caps: false }));
  const door = (x, z, w, h, ry, deep, glow) => { const g = new THREE.MeshStandardMaterial({ color: 0x05080c, emissive: glow, emissiveIntensity: 1.7 }); put(S, portal(w, h, deep, 0.6, h + 0.55), M.shell, x, 0, z, { ry }); for (const s of [-1, 1]) put(S, portalGlow(w + 0.2, h + 0.1, s * (deep / 2 + 0.03)), g, x, 0, z, { ry, shadow: false }); put(S, portal(w + 0.5, h + 0.25, 0.12, 0.09, h + 0.4), M.gold, x, 0, z, { ry }); };
  door(-20.25, 0, 6, 5, Math.PI / 2, 2.6, 0xffdca0); door(-36, 20.0, 6, 4.5, 0, 4.4, 0xff9edb);
  // ---- pillars, spreading like boughs to carry the terrace
  const flare = new THREE.LatheGeometry([[0.44, 0], [0.4, 0.12], [0.27, 0.5], [0.23, 2.2], [0.27, 3.6], [0.44, 4.6], [0.85, 5.35], [1.25, 5.68]].map(([r, y]) => new THREE.Vector2(r, y)), seg(20)), band = new THREE.TorusGeometry(0.285, 0.03, 6, seg(24)); band.rotateX(Math.PI / 2);
  for (const a of RIBS) { const [x, z] = at(27.75, a); B.add(M.shell, flare, x, 0, z).add(M.gold, band, x, 3.6, z).add(M.warm, band, x, 0.62, z, { s: 0.98 }); }
  // ---- the great ribs, lighter ones between, the hoops that tie them, the ring of light at the top
  const big = rib(0.5, 0.17, 0.95, 0.42), slim = rib(0.12, 0.06, 0.24, 0.14), T = (pts, r, s = 6) => line(pts, r, false, s), bigEdge = T(big.edge, 0.035), glowEdge = T(big.edge.map((p) => p.clone()), 0.05, 5), slimEdge = T(slim.edge, 0.02, 4); void glowEdge;
  for (const a of RIBS) { B.at(C[0], 0, C[1], -a * D).add(M.shell, big.body).add(M.warm, bigEdge, 0, 0, 0).add(M.gold, bigEdge, 0.05, 0.02, 0.24).add(M.gold, bigEdge, 0.05, 0.02, -0.24); B.at(C[0], 0, C[1], -(a + 11.25) * D).add(M.shell, slim.body).add(M.gold, slimEdge); }
  const hoop = (r, y, t, m) => { const g = new THREE.TorusGeometry(r, t, 6, small ? 72 : 144); g.rotateX(Math.PI / 2); B.add(m, g, C[0], y, C[1]); };
  for (const [f, t] of [[0.17, 0.09], [0.34, 0.08], [0.52, 0.075], [0.72, 0.07]]) { const [r, y] = vault(f, -0.12); hoop(r, y, t, M.shell); hoop(r - t, y, 0.02, M.gold); }
  const [cr, cy] = vault(0.985, -0.3); hoop(cr, cy, 0.42, M.shell); hoop(cr - 0.42, cy - 0.12, 0.07, M.warm); hoop(cr, cy - 0.44, 0.03, M.gold);
  // ---- the overlook at the door and the observatory's platform, both on goblets of the same pale stone
  const front = []; for (let a = BALCONY.a0; a <= BALCONY.a1 + 0.01; a += 1.05) front.push(a);
  const apron = (y0, y1, dr, m) => { const p = [], ix = []; front.forEach((a, i) => { const r = BALCONY.front(a) + dr; for (const y of [y0, y1]) { const [x, z] = at(y === y0 ? r + (y1 - y0) * 0.35 : r, a); p.push(x, y, z); } if (i) { const k = i * 2; ix.push(k - 2, k, k - 1, k - 1, k, k + 1); } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); B.add(m, g); };
  { const p = [], ix = [], n = []; front.forEach((a, i) => { const r0 = BALCONY.front(a) - 0.06; for (const r of [r0, 24.4]) { const [x, z] = at(r, a); p.push(x, 0.004, z); n.push(0, 1, 0); } if (i) { const k = i * 2; ix.push(k - 2, k, k - 1, k - 1, k, k + 1); } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(ix); B.add(M.floor, g); }
  apron(-0.6, 0.004, -0.06, M.shell); apron(-4.3, -0.6, 0.35, M.shell); apron(-0.44, -0.38, -0.02, M.warm);
  for (const a of [BALCONY.a0, BALCONY.a1]) B.add(M.shell, swept(slab(BALCONY.front(a) - 0.05, 24.5, -4.3, 0.002), a - 0.15, a + 0.15));
  const plate = new THREE.CylinderGeometry(OBS.r, OBS.r, 0.02, seg(64)), cup = new THREE.LatheGeometry([[2.6, -5], [2.5, -4], [2.3, -2.6], [2.9, -1.4], [4.2, -0.7], [4.62, -0.5], [4.68, -0.1], [4.6, 0]].map(([r, y]) => new THREE.Vector2(r, y)), seg(64));
  B.add(M.floor, plate, OBS.at[0], 0.0, OBS.at[1]).add(M.shell, cup, OBS.at[0], 0, OBS.at[1]);
  { const g = new THREE.TorusGeometry(4.64, 0.035, 6, seg(96)); g.rotateX(Math.PI / 2); B.add(M.warm, g, OBS.at[0], -0.4, OBS.at[1]); }
  // ---- the stairs, each tread lit under its edge, and their landings
  for (const s of STAIRS) if (s.land) { B.add(M.shell, swept(slab(s.r0, 24.5, -4.3, -0.02), s.land, s.top)).add(M.floor, swept(flatTop(s.r0, 24.5, 0.004), s.land, s.top, { open: true, caps: false })).add(M.warm, swept(slab(s.r0 - 0.03, s.r0 + 0.02, -0.2, -0.13), s.land, s.top)).add(M.gold, swept(slab(s.r0 - 0.02, s.r0 + 0.04, -0.03, 0.02), s.land, s.top)); }
  for (const s of STAIRS) for (let i = 0; i < 20; i++) { const a = mix(s.top, s.foot, i / 20), b = mix(s.top, s.foot, (i + 1) / 20), y = -0.2 * (i + 1); if (i === 19) break; B.add(M.tread, swept(slab(s.r0, 24.45, -4.3, y), a, b)); const e = (s.foot > s.top ? -1 : 1) * 0; B.add(M.warm, swept(slab(s.r0 + 0.12, 24.3, y - 0.045, y - 0.02), b + e, b + Math.sign(b - a) * 0.05)); }
  // ---- ramps to the terrace, the way up the trunk, the deck round it
  for (const k of ['rampA', 'rampB', 'helix', 'deck']) {
    const q = DECKS[k], sec = lip(q.r0, q.r1, 0, k === 'deck' ? 0.4 : 0.34); B.add(M.shell, swept(sec, q.a0, q.a1, { lift: q.y, step: 2.4 }));
    B.add(k === 'deck' ? M.tread : M.tread, swept(flatTop(q.r0 + 0.12, q.r1 - 0.12, 0.012), q.a0, q.a1, { lift: q.y, step: 2.4, open: true, caps: false }));
    for (const r of k === 'helix' ? [q.r1] : [q.r0, q.r1]) { const out = r === q.r1 ? 1 : -1; B.add(M.warm, swept(out > 0 ? slab(r - 0.02, r + 0.03, -0.2, -0.13) : slab(r - 0.03, r + 0.02, -0.2, -0.13), q.a0, q.a1, { lift: q.y, step: 2.4 })); }
  }
  // (what holds the ramps up: slim stems)
  for (const k of ['rampA', 'rampB']) for (const t of [0.42, 0.62, 0.82]) { const q = DECKS[k], a = mix(q.a0, q.a1, t), y = q.y(t) - 0.3, [x, z] = at(25.8, a), g = new THREE.LatheGeometry([[0.24, 0], [0.13, 0.3], [0.11, y * 0.6], [0.2, y * 0.85], [0.7, y]].map(([r, h]) => new THREE.Vector2(r, h)), seg(14)); B.add(M.shell, g, x, 0, z); }
  // ---- the bridges
  for (const [k, t] of [['crownBridge', 0.38]]) { const q = DECKS[k]; B.add(M.shell, span(q, q.r0, q.r1, t, 0.05)).add(M.tread, span({ ...q, half: q.half - 0.12, y: (u) => q.y(u) + 0.014 }, q.r0, q.r1, 0.02)); for (const s of [-1, 1]) { const w = s * (q.half + 0.06), c = Math.cos(q.a * D), n = Math.sin(q.a * D); B.add(M.warm, line(Array.from({ length: 16 }, (_, i) => { const l = mix(q.r0, q.r1, i / 15); return V(C[0] + c * l - n * w, q.y(i / 15) - 0.16, C[1] + n * l + c * w); }), 0.026, false, 5)); } }
  // (over the water, boards with gaps between them: timber.js. The one from the lagoon meets a river's side on, which has no kerb there)
  { const lb = DECKS.lagoonBridge, L = lb.r1 - lb.r0, k = (r) => (r - lb.r0) / L, stand = (P) => P.forEach(([x, y, z]) => A.collider(x - 0.08, y - 0.3, z - 0.08, 0.16, 0.85, 0.16));
    stand(footbridge(B, { len: L - 0.02, half: lb.half, seed: 9, way: (t) => { const [x, z] = at(lb.r0 + t * (L - 0.02), lb.a); return { x, y: lb.y(t), z, ang: lb.a * D }; }, kerb: [[k(10.95), k(17.0), -1], [k(10.95), k(17.0), 1]], posts: [[k(10.95), -1], [k(10.95), 1], [k(16.75), -1], [k(16.75), 1]] }));
    RIVERS.forEach((_, i) => { const q = DECKS['river' + i], rm = (q.r0 + q.r1) / 2, W = q.a1 - q.a0, arch = i === ARCHED, meets = Math.abs(turn(lb.a, (q.a0 + q.a1) / 2)) < W / 2 && q.r0 > lb.r1 - 0.5, g = (lb.a - q.a0) / W, gap = (lb.half + 0.12) / (W * D * q.r0);
      stand(footbridge(B, { len: W * D * rm, half: (q.r1 - q.r0) / 2, seed: i + 2, way: (t) => { const a = q.a0 + W * t, [x, z] = at(rm, a); return { x, y: q.y(t), z, ang: a * D + Math.PI / 2 }; }, kerb: arch ? [] : [[0.03, 0.97, -1], ...(meets ? [[0.03, g - gap, 1], [g + gap, 0.97, 1]].filter(([a, b]) => b - a > 0.08) : [[0.03, 0.97, 1]])], posts: arch ? [] : [[0.02, -1], [0.98, -1], [0.02, 1], [0.98, 1]] })); }); }

  // ---- the railings: a gold rail on slim blades with glass under it; plain wood over the rivers
  const post = new THREE.CylinderGeometry(0.02, 0.028, 1, 6), knob = new THREE.SphereGeometry(0.045, 8, 6), gp = [], gi = [];
  for (const { pts, kind } of RAILS) {
    const m = kind === 'wood' ? M.bark : M.gold, top = pts.map((p) => V(p[0], p[1] + 1.0, p[2])); B.add(m, line(top, kind === 'wood' ? 0.05 : 0.038, false, small ? 4 : 7));
    if (kind === 'wood') B.add(m, line(pts.map((p) => V(p[0], p[1] + 0.55, p[2])), 0.03, false, 5));
    else pts.forEach((p, i) => { const k = gp.length / 3; gp.push(p[0], p[1] + 0.12, p[2], p[0], p[1] + 0.9, p[2]); if (i) gi.push(k - 2, k, k - 1, k - 1, k, k + 1); });
    const every = small ? 3 : kind === 'wood' ? 1 : 2; for (let i = 0; i < pts.length; i += every) B.add(m, post, pts[i][0], pts[i][1] + 0.5, pts[i][2], kind === 'wood' ? { sx: 1.7, sz: 1.7 } : {}); if (!small) B.add(m, knob, ...top[0].toArray()).add(m, knob, ...top.at(-1).toArray());
  }
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); g.setIndex(gi); g.computeVertexNormals(); B.add(decorMats().clear, g); }

  // ---- where the rivers leave: arches in the wall with light in them
  for (const q of RIVERS) {
    const a = riverAt(q, 24.5), [x, z] = at(24.56, a), b = B.at(x, 0, z, -a * D - Math.PI / 2), sh = (w, h) => { const s = new THREE.Shape(); s.moveTo(-w, -5); s.lineTo(-w, -4 + h - w); s.absarc(0, -4 + h - w, w, Math.PI, 0, true); s.lineTo(w, -5); return s; }, o = sh(2.05, 2.35), hole = sh(1.65, 1.95); o.holes.push(hole);
    const e = new THREE.ExtrudeGeometry(o, { depth: 0.4, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 1, curveSegments: 16 }); b.add(M.shell, e, 0, 0, -0.12).add(M.dark, new THREE.ShapeGeometry(sh(1.68, 1.98), 16), 0, 0, 0.0);
    const ln = (w, h) => sh(w, h).getSpacedPoints(40).filter((p) => p.y > -4.5).map((p) => V(p.x, p.y, 0.35)); b.add(M.gold, line(ln(1.7, 2.0), 0.03)); b.add(M.cyan, line(ln(1.5, 1.8).map((p) => p.setZ(0.06)), 0.03));
    for (let i = -3; i <= 3; i++) b.add(M.gold, new THREE.CylinderGeometry(0.025, 0.025, 1.9, 6), i * 0.42, -4.1 + (Math.abs(i) === 3 ? -0.4 : 0), 0.1);
  }
  const made = B.flush(S); for (const m of made) { if (m.material === M.warm || m.material === M.cyan || m.material === decorMats().clear) { m.castShadow = false; } if (m.material === M.floor || m.material === M.stone || m.material === K.soil || (small && m.material === M.gold)) m.castShadow = false; }

  // ---- glass, and what is beyond it: the space the ship flies through, all round
  const pr = Array.from({ length: small ? 18 : 30 }, (_, i, L) => { const [r, y] = vault(i / ((small ? 18 : 30) - 1), 0.2); return new THREE.Vector2(Math.max(0.01, r), y); });
  const glass = new THREE.Mesh(new THREE.LatheGeometry(pr, small ? 48 : 96), glassMat(sun)); glass.position.set(C[0], 0, C[1]); glass.renderOrder = 6; S.add(glass);
  const beyond = new THREE.Mesh(new THREE.SphereGeometry(140, 24, 16), view.windowMat.clone()); beyond.material.uniforms = view.windowMat.uniforms; beyond.material.side = THREE.BackSide; beyond.position.set(C[0], 0, C[1]); S.add(beyond);
  // ---- the rest of the ship as it lies outside the glass: its roofs, with a few lights burning along them (seen from out here
  // only: from inside a room its own hull is behind you)
  const hull = new Batch(), hm = new THREE.MeshStandardMaterial({ color: 0x8c879a, roughness: 0.45, metalness: 0.35 }), roof = (x0, z0, x1, z1, y0, y1) => { const s = new THREE.Shape(), c = Math.min(2.2, (x1 - x0) * 0.22), w = (x1 - x0) / 2, d = (z1 - z0) / 2; s.moveTo(-w + c, -d); s.lineTo(w - c, -d); s.lineTo(w, -d + c); s.lineTo(w, d - c); s.lineTo(w - c, d); s.lineTo(-w + c, d); s.lineTo(-w, d - c); s.lineTo(-w, -d + c); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: true, bevelThickness: 0.35, bevelSize: 0.35, bevelSegments: 2 }); hull.add(hm, g, (x0 + x1) / 2, y0, (z0 + z1) / 2, { rx: -Math.PI / 2 }); hull.add(M.gold, line(s.getSpacedPoints(48).slice(0, -1).map((p) => V(p.x * 1.02, y1 + 0.3, -p.y * 1.02)), 0.05, true), (x0 + x1) / 2, 0, (z0 + z1) / 2); for (let i = 0; i < 9; i++) hull.add(i % 3 ? M.warm : M.cyan, new THREE.BoxGeometry(0.5, 0.05, 0.16), mix(x0 + 2, x1 - 2, (i * 0.37) % 1), y1 + 0.37, mix(z0 + 2, z1 - 2, (i * 0.61) % 1)); };
  for (const r of ROOMS) if (r.id !== 'garden') roof(r.x0, r.z0, r.x1, r.z1, 5.8, Math.max(6.2, r.h + 0.4)); for (const h of HALLS) roof(Math.max(h.x0, -19), Math.max(h.z0, h.b === 'quarters' ? 20.6 : -99), h.x1, h.z1, 5.15, 5.35);
  for (const m of hull.flush(S)) { m.castShadow = false; m.name = 'outer-hull'; }
  // ---- what the camera keeps out of: a plain wall, and the ground in a few big pieces (never drawn)
  const ghost = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), no = (g, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(g, ghost); m.position.set(x, y, z); m.visible = false; m.updateMatrixWorld(true); A.meshes.push(m); S.add(m); };
  for (const [a, b] of [[20.6, 55.8], [68.2, 368.6]]) no(swept([[31.7, -1], [31.7, 6.2]], a, b, { open: true, caps: false, step: 6 }));
  { const [r, y] = [31.2, 14], g = new THREE.LatheGeometry([[r, 6], [30.5, y], [26, 22], [16, 29], [0.1, 32.5]].map(([a, b]) => new THREE.Vector2(a, b)), 32); no(g, C[0], 0, C[1]); }
  no(swept([[27, 5.7], [32, 5.7], [32, 6.2], [27, 6.2]], ...all, { step: 6, caps: false })); no(swept(flatTop(24.45, 32, 0), ...all, { step: 6, open: true, caps: false })); no(swept([[24.45, -5], [24.45, 0]], ...all, { step: 6, open: true, caps: false }));
  for (const k of ['rampA', 'rampB', 'helix', 'deck']) { const q = DECKS[k]; no(swept(slab(q.r0, q.r1, -0.35, 0), q.a0, q.a1, { lift: q.y, step: 8 })); }
  no(new THREE.CylinderGeometry(1.9, 2.6, 14, 14), C[0], 8, C[1]); no(new THREE.CylinderGeometry(7.2, 9.6, 5.4, 24), C[0], -1.75, C[1]); no(new THREE.CircleGeometry(24.4, 24).rotateX(-Math.PI / 2), C[0], -4.05, C[1]);
  return { M, glass, beyond };
}
export { polar };
