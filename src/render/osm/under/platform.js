import * as THREE from 'three';
import { posterSheet } from './surfaces.js';

// A STATION ON THE SURFACE: its platform's tiled floor, which mirrors the lamps and the roof over it, and what stands on
// it: a steel canopy on columns with arms and ribs, two rows of strip lights under it, the station's name hung between
// the columns, and benches. railways.js lays the platform along its track and asks for these.
const HIGH = 3.45, RISE = 0.35, STRIP = 1.05, STEP = 9; // m: the roof at its middle, higher at its edges; the lamps either side of it; from column to column

// the floor's own coordinates are its uv, in metres: across from the platform's middle, and along it
export function tileMaterial(U) {
  const m = new THREE.MeshStandardMaterial({ color: 0xb9b6ad, roughness: 0.55, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = U.uNight; sh.uniforms.uSkyH = U.uSkyH;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPl; varying vec2 vTl;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vPl = (modelMatrix * vec4(transformed, 1.0)).xyz; vTl = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vPl; varying vec2 vTl; uniform float uNight; uniform vec3 uSkyH; float tJoint;
float tHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  { vec2 q = vTl / 0.6, w = fwidth(vTl) + 1e-4, e = (0.5 - abs(fract(q) - 0.5)) * 0.6, g = clamp((0.005 - e) / w + 0.5, 0.0, 1.0) * clamp(1.0 - w * 4.0, 0.0, 1.0);
    tJoint = max(g.x, g.y); diffuseColor.rgb *= (0.92 + 0.12 * tHash(floor(q))) * (1.0 - 0.45 * tJoint); }`)
      .replace('#include <opaque_fragment>', `
  { vec3 c = cameraPosition - vPl; float up = max(c.y, 0.05);
    vec2 a = dFdx(vPl.xz), b = dFdy(vPl.xz), du = vec2(dFdx(vTl.x), dFdy(vTl.x)); float det = a.x * b.y - a.y * b.x;
    float side = abs(det) > 1e-12 ? dot(c.xz, vec2(du.x * b.y - du.y * a.y, du.y * a.x - du.x * b.x) / det) : 0.0;
    float hit = vTl.x - side * ${HIGH.toFixed(2)} / up, blur = 0.03 + length(c) * 0.004, lamp = 1.0 - smoothstep(0.05, 0.09 + blur, abs(abs(hit) - ${STRIP.toFixed(2)}));
    vec3 seen = mix(mix(vec3(0.16, 0.165, 0.17), vec3(0.9, 0.88, 0.82), lamp), uSkyH, smoothstep(2.6, 3.2, abs(hit)));
    float F = (0.07 + 0.7 * pow(1.0 - clamp(normalize(c).y, 0.0, 1.0), 5.0)) * (1.0 - tJoint) * (1.0 - smoothstep(40.0, 90.0, length(c)));
    outgoingLight += diffuseColor.rgb * uNight * 0.3 * (0.55 + 0.45 * exp(-pow(abs(vTl.x) - ${STRIP.toFixed(2)}, 2.0)));
    outgoingLight = mix(outgoingLight, seen, F); }
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'platform-tile';
  return m;
}

// THE WALL OF THE BUILDING A STATION STANDS IN (hallCut.js: where the map's building is cut open for the tracks): glazed
// tile with a band, white panels over it, lit posters here and there, and the platform's strip lights mirrored in it. Its uv:
// metres along it, and up from the platform (50 less beside the open track: concrete below, panels, no posters)
export function sideWallMaterial(U) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSkyH = U.uSkyH; sh.uniforms.uAds = { value: posterSheet() };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWl; varying vec3 vWp, vWn;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vWl = uv; vWp = (modelMatrix * vec4(transformed, 1.0)).xyz; vWn = mat3(modelMatrix) * objectNormal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vWl; varying vec3 vWp, vWn; uniform vec3 uSkyH; uniform sampler2D uAds; float wGloss; vec3 wGlow;
float wHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float wLine(vec2 q, vec2 cell, float t) { vec2 e = (0.5 - abs(fract(q / cell) - 0.5)) * cell, w = fwidth(q) + 1e-4, g = clamp((t - e) / w + 0.5, 0.0, 1.0) * clamp(1.4 - w / cell * 3.0, 0.0, 1.0); return max(g.x, g.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  { float open = step(vWl.y, -20.0); vec2 q = vec2(vWl.x, vWl.y + 50.0 * open); wGlow = vec3(0.0);
    float tiled = step(0.22, q.y) * step(q.y, 2.95) * (1.0 - open), foot = step(q.y, 0.22) * (1.0 - open), low = step(q.y, -0.02);
    float aa = fwidth(q.y) + 1e-4, band = smoothstep(2.5 - aa, 2.5, q.y) * (1.0 - smoothstep(2.74, 2.74 + aa, q.y));
    vec3 panel = vec3(0.66, 0.65, 0.62) * (0.96 + 0.05 * wHash(floor(q / vec2(1.8, 1.5)))) * (1.0 - 0.5 * wLine(q, vec2(1.8, 1.5), 0.008));
    vec3 tile = vec3(0.74, 0.725, 0.68) * (0.93 + 0.1 * wHash(floor(q / vec2(0.3, 0.15)))) * (1.0 - 0.4 * wLine(q, vec2(0.3, 0.15), 0.004));
    vec3 c = mix(panel, tile, tiled); c = mix(c, vec3(0.012, 0.115, 0.39), band);
    c = mix(c, vec3(0.05, 0.052, 0.06), foot); c = mix(c, vec3(0.2, 0.195, 0.185), low);
    wGloss = mix(0.35, 1.0, tiled) * (1.0 - low);
    // (a poster every 5.5 m or so, 1.17 x 1.56 m, the right way round from whichever side it is seen)
    float px = (fract(q.x / 5.5) - 0.5) * 5.5, r = wHash(vec2(floor(q.x / 5.5), 7.0)), ai = floor(r * 97.0), rim = max(abs(px) - 0.585, abs(q.y - 1.45) - 0.78);
    vec3 ad = texture2D(uAds, vec2(mod(ai, 4.0) / 4.0 + 0.004, 1.0 - floor(mod(ai, 8.0) / 4.0) / 2.0 - 0.492) + vec2(0.242, 0.484) * clamp(vec2(px * sign(dFdx(vWl.x)) / 1.17 + 0.5, (q.y - 1.45) / 1.56 + 0.5), 0.0, 1.0)).rgb;
    if (open < 0.5 && r > 0.35 && rim < 0.06) { c = rim > 0.0 ? vec3(0.1) : ad * 0.55; wGlow = rim > 0.0 ? vec3(0.0) : ad * 0.32; wGloss = 0.7; }
    diffuseColor.rgb = c; }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * 0.17 + wGlow;')
      .replace('#include <opaque_fragment>', `
  { vec3 n = normalize(vWn), d = normalize(vWp - cameraPosition); if (dot(n, d) > 0.0) n = -n; vec3 r = reflect(d, n); float h = vWl.y + 50.0 * step(vWl.y, -20.0);
    float off = r.y > 0.01 ? (3.3 - h) / r.y * dot(r, n) : 1e3, blur = 0.05 + 0.02 * abs(off), lamp = (1.0 - smoothstep(0.07, 0.1 + blur, abs(abs(off - 5.8) - ${STRIP.toFixed(2)}))) * step(0.0, off) * step(-20.0, vWl.y);
    vec3 seen = mix(mix(vec3(0.13, 0.135, 0.14), uSkyH, smoothstep(-0.05, 0.35, r.y) * step(-0.01, off) * smoothstep(7.0, 10.0, off)), vec3(1.0, 0.97, 0.9), lamp);
    float F = (0.05 + 0.75 * pow(1.0 - clamp(-dot(n, d), 0.0, 1.0), 4.0)) * wGloss; outgoingLight = mix(outgoingLight, seen, F); }
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'station-side-wall';
  return m;
}

// THE CEILING OF A STATION HALL, where a building stands over the tracks: metal panels with a shadow between them, a beam
// every 9 m, and lamps in rows along the tracks. Its uv: metres along the tracks, and across them
export function hallCeilingMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vCl;').replace('#include <project_vertex>', '#include <project_vertex>\n  vCl = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vCl; vec3 cGlow;
float cHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// (1 within h of the middle of a cell c wide; far off, where a cell is less than a pixel, its share of the whole)
float cBar(float x, float c, float h) { float w = fwidth(x) + 1e-4, d = abs(fract(x / c) - 0.5) * c; return mix(clamp((h - d) / w + 0.5, 0.0, 1.0), 2.0 * h / c, smoothstep(0.3, 0.9, w / c)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  { float seam = max(cBar(vCl.x + 0.9, 1.8, 0.012), cBar(vCl.y + 0.3, 0.6, 0.01)), beam = cBar(vCl.x, 9.0, 0.22), edge = cBar(vCl.x, 9.0, 0.3);
    float row = cBar(vCl.y, 4.8, 0.09), rim = cBar(vCl.y, 4.8, 0.2), on = 1.0 - cBar(vCl.x, 9.0, 0.7);
    vec3 c = vec3(0.42, 0.42, 0.41) * (0.94 + 0.08 * cHash(floor(vec2((vCl.x + 0.9) / 1.8 + 0.5, (vCl.y + 0.3) / 0.6 + 0.5)))) * (1.0 - 0.45 * seam);
    c = mix(c, vec3(0.1, 0.105, 0.115), max(edge * 0.6, rim * on)); c = mix(c, vec3(0.2, 0.21, 0.225), beam);
    float fall = abs(fract(vCl.y / 4.8) - 0.5) * 4.8; cGlow = c * (0.2 + 0.35 * exp(-fall * 1.1) * on) + vec3(1.0, 0.95, 0.86) * row * on * 1.1;
    diffuseColor.rgb = c; }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += cGlow;');
  };
  m.customProgramCacheKey = () => 'station-hall-ceiling';
  return m;
}

// the floor from offset a to b of the track's points P (normals N, heights y); mo: the platform's middle
export function tiledFloor(G, P, N, y, a, b, mo) {
  for (let i = 0; i + 1 < P.length; i++) {
    const at = (k, o) => [P[k].x + N[k][0] * o, y[k], P[k].z + N[k][1] * o];
    G.quad(at(i, a), at(i, b), at(i + 1, b), at(i + 1, a), [0, 1, 0], [a - mo, P[i].s, b - mo, P[i].s, b - mo, P[i + 1].s, a - mo, P[i + 1].s]);
  }
}

// where along the platform its columns stand, and the middles between them (for the name boards)
export const bays = (len) => { const n = Math.max(1, Math.round((len - 4) / STEP)), d = (len - 4) / n; return { cols: Array.from({ length: n + 1 }, (_, i) => 2 + i * d), mids: Array.from({ length: n }, (_, i) => 2 + (i + 0.5) * d) }; };

// steel, roof, light, seat: the pieces' geometry by material; hole: [from, to] along it, where a stair goes down; returns
// at(s, o, h): a point over the platform
export function canopyOver({ steel, roof, light, seat }, P, N, y, lo, hi, hole) {
  const s0 = P[0].s, len = P[P.length - 1].s - s0, mo = (lo + hi) / 2, hw = (hi - lo) / 2 + 0.3;
  const loc = (s) => { let i = 0; while (i < P.length - 2 && P[i + 1].s - s0 < s) i++; const f = Math.max(0, Math.min(1, (s - P[i].s + s0) / (P[i + 1].s - P[i].s || 1))), l = (u, v) => u + (v - u) * f, a = P[i], b = P[i + 1]; return { x: l(a.x, b.x), z: l(a.z, b.z), nx: l(N[i][0], N[i + 1][0]), nz: l(N[i][1], N[i + 1][1]), y: l(y[i], y[i + 1]) }; };
  const at = (s, o, h) => { const q = loc(s); return [q.x + q.nx * (mo + o), q.y + h, q.z + q.nz * (mo + o)]; };
  const turn = (s) => { const q = loc(s); return Math.atan2(q.nx, q.nz); };
  // a beam from a to b, w wide and h tall
  const beam = (G, a, b, w, h) => {
    const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, nx = (-dz / l) * w * 0.5, nz = (dx / l) * w * 0.5, c = (p, u, v) => [p[0] + nx * u, p[1] + h * 0.5 * v, p[2] + nz * u];
    for (const f of [1, -1]) { G.quad(c(a, f, -1), c(b, f, -1), c(b, f, 1), c(a, f, 1), [nx * f, 0, nz * f].map((v) => v / (w * 0.5))); G.quad(c(a, -1, f), c(b, -1, f), c(b, 1, f), c(a, 1, f), [0, f, 0]); }
  };
  const roofAt = (o) => HIGH + (RISE * Math.abs(o)) / hw, cut = new Set([0, len]); for (const p of P) cut.add(p.s - s0);
  const C = [...cut].sort((a, b) => a - b);
  for (let i = 0; i + 1 < C.length; i++) { const a = C[i], b = C[i + 1]; if (b - a < 0.02) continue;
    for (const f of [-1, 1]) {
      roof.quad(at(a, 0, HIGH + 0.1), at(a, f * hw, roofAt(hw) + 0.1), at(b, f * hw, roofAt(hw) + 0.1), at(b, 0, HIGH + 0.1), [0, 1, 0]);
      roof.quad(at(a, 0, HIGH + 0.04), at(a, f * hw, roofAt(hw) + 0.04), at(b, f * hw, roofAt(hw) + 0.04), at(b, 0, HIGH + 0.04), [0, -1, 0]);
      beam(steel, at(a, f * hw, roofAt(hw) + 0.06), at(b, f * hw, roofAt(hw) + 0.06), 0.08, 0.24);
      beam(steel, at(a, f * hw * 0.55, roofAt(hw * 0.55) - 0.02), at(b, f * hw * 0.55, roofAt(hw * 0.55) - 0.02), 0.08, 0.12);
      beam(light, at(a, f * STRIP, HIGH - 0.14), at(b, f * STRIP, HIGH - 0.14), 0.12, 0.05); beam(steel, at(a, f * STRIP, HIGH - 0.08), at(b, f * STRIP, HIGH - 0.08), 0.2, 0.07);
    }
    beam(steel, at(a, 0, HIGH - 0.04), at(b, 0, HIGH - 0.04), 0.16, 0.2);
  }
  const { cols, mids } = bays(len), stair = (s, m) => hole && s > hole[0] - m && s < hole[1] + m;
  for (let s = 1; s < len; s += 3) for (const f of [-1, 1]) beam(steel, at(s, 0, HIGH), at(s, f * hw, roofAt(hw) + 0.01), 0.07, 0.1); // (the ribs)
  for (const s of cols) {
    const [x, h, z] = at(s, 0, 0), a = turn(s);
    steel.box(x, h, z, 0.2, HIGH, 0.26, a); steel.box(x, h, z, 0.38, 0.05, 0.44, a);
    for (const f of [-1, 1]) beam(steel, at(s, f * 0.1, HIGH - 0.75), at(s, f * hw * 0.55, roofAt(hw * 0.55) - 0.06), 0.1, 0.12);
  }
  const seats = [];
  mids.forEach((s, i) => {
    if (i % 2 || stair(s, 2)) return;
    for (const f of hw > 2.2 ? [-1, 1] : [1]) { const a = turn(s), [x, h, z] = at(s, f * 0.32, 0.42); // two seats back to back
      seats.push([x, h - 0.42, z, f > 0 ? a : a + Math.PI, 0.48, 0.7]); seat.box(x, h, z, 1.9, 0.06, 0.42, a); const [u, v, w] = at(s, f * 0.1, 0.5); seat.box(u, v, w, 1.9, 0.36, 0.05, a);
      for (const d of [-0.75, 0.75]) { const [p, q, r] = at(s + d, f * 0.32, 0); steel.box(p, q, r, 0.06, 0.42, 0.36, a); } }
  });
  return { at, turn, seats, mids: mids.filter((s) => !stair(s, 2)), len };
}
