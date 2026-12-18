import * as THREE from 'three';

// THE STREET LOOK. Earth's streets follow an anime city-street reference: cel (toon) shading with crisp
// soft-edged shadows, pale grey asphalt with clean white markings and zebra crossings, pale pastel
// buildings with simple window grids, and a cool blue haze into the distance. Everything here is drawn
// procedurally in the shaders (no textures to download) from per-vertex attributes the OSM worker writes,
// so a facade's windows line up with its real storeys and bays and a road gets the markings its class has.

// three tones, hard steps: the cel look
export function toonRamp() {
  const d = new Uint8Array([120, 120, 120, 255, 196, 196, 196, 255, 255, 255, 255, 255]);
  const t = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

// shared uniforms, updated by the layer every frame
export function streetUniforms() {
  return {
    uCam: { value: new THREE.Vector3() },
    uNight: { value: 0 },
    uSkyZ: { value: new THREE.Color(0.25, 0.45, 0.85) },
    uSkyH: { value: new THREE.Color(0.65, 0.78, 0.92) },
    uFog: { value: new THREE.Color(0.62, 0.74, 0.9) },
    uFogK: { value: 0 },
    uAmb: { value: new THREE.Color(0.3, 0.33, 0.4) }, // the soft blue fill that keeps shadows readable
  };
}

const COMMON = /* glsl */ `
uniform vec3 uAmb; uniform float uNight; uniform vec3 uSkyZ; uniform vec3 uSkyH; uniform vec3 uFog; uniform float uFogK;
varying vec3 vPw; varying vec3 vNw; varying float vDist;
float hh(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hh(i), hh(i + vec2(1, 0)), f.x), mix(hh(i + vec2(0, 1)), hh(i + vec2(1, 1)), f.x), f.y); }
// 1 inside the box [a, b] (antialiased by w)
float box2(vec2 p, vec2 a, vec2 b, vec2 w) { vec2 s = smoothstep(a - w, a + w, p) - smoothstep(b - w, b + w, p); return clamp(s.x, 0.0, 1.0) * clamp(s.y, 0.0, 1.0); }
// 1 on a line of width wd centred at c (antialiased)
float band(float x, float c, float wd, float fw) { return 1.0 - smoothstep(wd * 0.5 - fw, wd * 0.5 + fw, abs(x - c)); }
`;

// vertex: bend with the planet like the terrain (relative to the camera) and pass world data along
function vertexPatch(sh, extraDecl = '', extraMain = '', normal = true) {
  sh.vertexShader = sh.vertexShader
    .replace('void main() {', `uniform vec3 uCam;\nvarying vec3 vPw; varying vec3 vNw; varying float vDist;\n${extraDecl}\nvoid main() {\n${extraMain}`)
    .replace('#include <project_vertex>', `
      vec4 lpC = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        lpC = instanceMatrix * lpC;
      #endif
      vec4 wpC = modelMatrix * lpC;
      vPw = wpC.xyz;
      vNw = ${normal ? "normalize(mat3(modelMatrix) * objectNormal)" : "vec3(0.0, 1.0, 0.0)"};
      vec2 dC = wpC.xz - uCam.xz;
      vDist = length(wpC.xyz - uCam);
      wpC.y -= dot(dC, dC) / (2.0 * 6371000.0);
      vec4 mvPosition = viewMatrix * wpC;
      gl_Position = projectionMatrix * mvPosition;`);
}
// fragment: haze into the distance (the same aerial perspective the terrain uses)
const HAZE = `
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uFog, clamp(1.0 - exp(-vDist * uFogK), 0.0, 1.0));
  #include <dithering_fragment>`;

function bind(mat, U, defs) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    defs(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n  reflectedLight.directDiffuse *= 0.75; // the terrain is lit for photographs; the streets are drawn softer\n  reflectedLight.indirectDiffuse = diffuseColor.rgb * uAmb; // our own neutral fill, not the blue hemisphere');
    sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', HAZE);
  };
  mat.customProgramCacheKey = () => mat.name;
  mat.shadowSide = THREE.BackSide; // fewer shadow-acne speckles on sunlit faces
  return mat;
}

// ------------------------------------------------------------------ buildings (walls, roofs, rooftop boxes)
const FACADE = /* glsl */ `
varying vec4 vFac; varying vec2 vFUv;
vec3 fEmit = vec3(0.0);
void facade(inout vec3 alb) {
  // snap the per-building values: interpolation leaves float noise that a hash would turn into speckle
  float st = floor(vFac.x + 0.5), seed = floor(vFac.y * 997.0 + 0.5) / 997.0, H = vFac.z, fl = floor(vFac.w + 0.5);
  vec2 uv = vFUv;
  // ---- roofs and rooftop boxes
  if (st > 19.5) {
    if (st < 20.5) { // pitched: rows of tiles
      float row = vPw.y / 0.24;
      alb *= 0.9 + 0.12 * hh(vec2(floor(row), floor((vPw.x + vPw.z) / 0.3 + floor(row) * 0.5)));
      alb *= 1.0 - 0.25 * smoothstep(0.75, 0.95, fract(row)) * (1.0 - smoothstep(0.1, 0.5, fwidth(row)));
    } else if (st < 21.5) { // flat: gravel and stains
      alb *= 0.88 + 0.14 * vn(vPw.xz * 2.5) + 0.08 * vn(vPw.xz * 0.15);
    } else if (st < 22.5) { // AC units: grille stripes
      alb *= 0.9 + 0.1 * step(0.5, fract(vPw.y * 6.0));
    }
    return;
  }
  bool noWin = mod(fl, 2.0) > 0.5, shop = fl > 1.5;
  float v = uv.y;
  vec3 wall = pow(alb, vec3(1.0 / 2.2)); // vertex colours are linear; patterns are worked in display colour
  // per style: storey height, the window box in a bay x storey cell, frame colour
  float fh = 3.3; vec2 a = vec2(0.3, 0.25), b = vec2(0.7, 0.85); vec3 frame = vec3(0.92); float fw = 0.05;
  if (st < 0.5)      { fh = 3.8; a = vec2(0.03, 0.03); b = vec2(0.97, 0.86); frame = wall * 0.8; fw = 0.02; }
  else if (st < 1.5) { fh = 3.6; a = vec2(-0.1, 0.34); b = vec2(1.1, 0.86); frame = wall * 0.82; fw = 0.025; }
  else if (st < 2.5) { fh = 3.0; a = vec2(0.08, 0.06); b = vec2(0.92, 0.8); frame = vec3(0.75, 0.77, 0.8); }
  else if (st < 3.5) { fh = 3.2; a = vec2(0.22, 0.3); b = vec2(0.78, 0.84); }
  else if (st < 4.5) { fh = 2.9; a = vec2(0.27, 0.32); b = vec2(0.73, 0.8); }
  else if (st < 5.5) { fh = 5.5; a = vec2(0.08, 0.72); b = vec2(0.92, 0.9); frame = wall * 0.8; }
  else               { fh = 3.5; a = vec2(0.3, 0.2); b = vec2(0.7, 0.86); frame = vec3(0.97, 0.95, 0.9); }
  float G = shop ? 4.3 : fh;          // ground floor height
  float s = v < G ? 0.0 : floor((v - G) / fh) + 1.0;
  float y0 = s < 0.5 ? 0.0 : G + (s - 1.0) * fh, yh = s < 0.5 ? G : fh;
  vec2 c = vec2(fract(uv.x), (v - y0) / yh);
  vec2 id = vec2(floor(uv.x), s);
  vec2 w = max(fwidth(vec2(uv.x, v / yh)), vec2(1e-4)) * 0.9;
  float far = smoothstep(0.22, 0.6, max(w.x, w.y)); // too small to draw: average them out
  float r = hh(id + seed * 57.3);
  // the wall itself: soft grime, contact darkening at the foot, brick courses on masonry, ribs on sheds
  wall *= 0.95 + 0.08 * vn(vec2(uv.x * 3.0, v * 0.3) + seed * 9.0);
  wall *= mix(0.82, 1.0, smoothstep(0.0, 1.0, v));
  if (st > 5.5) {
    vec2 bk = vec2(uv.x * 12.0 + mod(floor(v / 0.077), 2.0) * 0.5, v / 0.077);
    float m = max(smoothstep(0.9, 0.97, fract(bk.x)), smoothstep(0.82, 0.95, fract(bk.y)));
    wall = mix(wall, wall * 1.18 + 0.04, m * (1.0 - smoothstep(0.08, 0.3, max(fwidth(bk.x), fwidth(bk.y)))));
  }
  if (st > 4.5 && st < 5.5) wall *= 0.95 + 0.05 * sin(uv.x * 190.0);
  // storey lines on offices and apartments (slab edges)
  if ((st > 0.5 && st < 2.5) && s > 0.5) wall *= 1.0 - 0.12 * band(c.y, 0.0, 0.07, w.y);
  bool top = v > H - 0.05;
  bool can = !noWin && !top && y0 + yh <= H + 0.05 && v > 0.0;
  float win = can ? box2(c, a, b, w) : 0.0;
  if (st > 3.5 && st < 4.5 && r < 0.28) win = 0.0;                          // houses: some blind bays
  // shopfront: wide glass and a fascia above it (the real shop's sign is mounted there)
  float fascia = 0.0;
  if (shop && s < 0.5) { win = box2(c, vec2(0.05, 0.03), vec2(0.95, 0.72), w); fascia = box2(c, vec2(0.0, 0.76), vec2(1.0, 0.98), w); }
  float frm = can ? clamp(box2(c, a - fw, b + fw, w) - win, 0.0, 1.0) : 0.0;
  // the glass: sky reflection by angle, a dim interior behind, lit rooms at night
  vec3 V = normalize(cameraPosition - vPw), N = normalize(vNw);
  vec3 Rf = reflect(-V, N);
  vec3 sky = Rf.y < 0.0 ? uSkyH * 0.55 : mix(uSkyH, uSkyZ, smoothstep(0.0, 0.6, Rf.y));
  float fres = 0.3 + 0.7 * pow(1.0 - max(dot(N, V), 0.0), 3.0);
  vec3 inner = vec3(0.1, 0.12, 0.15) * (0.6 + 0.8 * hh(id * 3.1 + seed));
  vec3 glass = mix(inner, sky * (1.0 - 0.75 * uNight), fres * (st < 0.5 ? 0.9 : 0.65));
  // apartments: a balcony rail across the lower part of each window
  if (st > 1.5 && st < 2.5 && can) { float rail = box2(c, vec2(-0.1, 0.0), vec2(1.1, 0.34), w); glass = mix(glass, wall * 1.04, rail * 0.9); frm *= 1.0 - rail; }
  float lit = step(hh(id * 1.7 + seed * 3.0), shop && s < 0.5 ? 0.95 : st < 1.5 ? 0.45 : 0.33);
  vec3 lampC = mix(vec3(1.0, 0.76, 0.48), vec3(0.82, 0.9, 1.0), step(0.65, hh(id + 0.31)));
  vec3 detail = mix(wall, frame, frm);
  detail = mix(detail, glass, win);
  detail = mix(detail, vec3(0.16, 0.17, 0.19), fascia);
  if (top) detail = wall * 1.08 * (1.0 - 0.3 * band(v, H + 0.02, 0.06, fwidth(v)));
  // far away: the average of the pattern
  float wa = can ? (b.x - a.x) * (b.y - a.y) : 0.0;
  vec3 avg = mix(wall, mix(inner, sky, 0.5), clamp(wa, 0.0, 1.0));
  alb = mix(detail, avg, far);
  alb = pow(max(alb, 0.0), vec3(2.2)) * (st < 20.0 ? 1.0 : 1.0);
  // lit rooms glow softly (linear light: ~0.3 reads as a warm window, not a lamp); shops a bit brighter
  fEmit = (win * (1.0 - far) + wa * far * 0.6) * lit * uNight * pow(lampC, vec3(2.2)) * (shop && s < 0.5 ? 0.6 : 0.3);
  fEmit += glass * win * fres * 0.25 * (1.0 - uNight) * (1.0 - far);
}`;

export function buildingMaterial(U, ramp) {
  const m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp });
  m.name = 'osm-building';
  return bind(m, U, (sh) => {
    vertexPatch(sh, 'attribute vec4 aFac; varying vec4 vFac; varying vec2 vFUv;', 'vFac = aFac; vFUv = uv;');
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `${COMMON}\n${FACADE}\nvoid main() {`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n  facade(diffuseColor.rgb);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += fEmit;');
  });
}

// ------------------------------------------------------------------ roads, sidewalks, paths, rail
const ROADS = /* glsl */ `
varying vec4 vRd; varying vec2 vJn; varying vec2 vRUv; varying float vKind;
vec3 rEmit = vec3(0.0);
void road(inout vec3 alb) {
  float cls = vRd.x, hw = vRd.y, lanes = vRd.z, fl = vRd.w;
  bool oneway = mod(fl, 2.0) > 0.5, am = mod(floor(fl / 2.0), 2.0) > 0.5, dense = mod(floor(fl / 4.0), 2.0) > 0.5, asia = fl > 7.5;
  float along = vRUv.y;
  float kd = floor(vKind + 0.5);
  float fwa = fwidth(along);
  // street-light pools at night, matching where the lamps / poles stand (every 32 m)
  float k = floor(along / 32.0);
  bool poles = (asia || am) && cls > 3.5 && cls < 6.5;
  bool lamps = (dense && cls < 5.5) || cls < 2.5 || poles;
  if (kd > 2.5) { // ---- sidewalk: u = metres from the kerb
    float u = vRUv.x;
    vec3 pave = vec3(0.62, 0.6, 0.56);
    vec2 t = vec2(u / 0.6, along / 0.6);
    float joints = max(band(fract(t.x), 0.0, 0.06, fwidth(t.x)), band(fract(t.y), 0.0, 0.06, fwidth(t.y))) * (1.0 - smoothstep(0.1, 0.4, fwidth(t.y)));
    pave *= 0.94 + 0.08 * hh(floor(t)) - 0.12 * joints;
    pave = mix(pave, vec3(0.76, 0.75, 0.72), step(u, 0.3));     // kerb stones
    pave *= 1.0 - 0.35 * band(u, 0.0, 0.08, fwidth(u));          // the kerb's shadow line
    alb = pow(pave, vec3(2.2));
    if (lamps) {
      float side = poles ? 1.0 : (mod(k, 2.0) > 0.5 ? 1.0 : -1.0);
      float dz = along - (k * 32.0 + 16.0);
      rEmit = alb * vec3(1.0, 0.86, 0.68) * exp(-dz * dz / 45.0 - (u - 0.6) * (u - 0.6) / 8.0) * uNight * 0.7;
    }
    return;
  }
  float x = (vRUv.x - 0.5) * 2.0 * hw; // metres from the centreline
  float fwx = fwidth(x);
  if (kd > 1.5) { // ---- footpath / track: pale concrete slabs
    alb = vec3(0.66, 0.64, 0.6) * (0.95 + 0.08 * vn(vPw.xz * 0.8));
    alb *= 1.0 - 0.1 * band(fract(along / 1.5), 0.0, 0.04, fwa / 1.5);
    alb = pow(alb, vec3(2.2));
    return;
  }
  if (kd > 0.5) { // ---- rail: ballast, sleepers, two steel rails
    alb = vec3(0.42, 0.39, 0.36) * (0.85 + 0.25 * vn(vPw.xz * 6.0));
    alb = mix(alb, vec3(0.3, 0.24, 0.2), band(fract(along / 0.65), 0.5, 0.35, fwa / 0.65) * step(abs(x), 1.25));
    alb = mix(alb, vec3(0.6, 0.6, 0.62), max(band(x, -0.72, 0.08, fwx), band(x, 0.72, 0.08, fwx)));
    alb = pow(alb, vec3(2.2));
    return;
  }
  // ---- asphalt: pale grey, patched, with tyre-polished lanes
  vec3 asph = vec3(0.52, 0.53, 0.56) * (0.94 + 0.08 * vn(vPw.xz * 0.35) + 0.05 * vn(vPw.xz * 3.0));
  float lw = 2.0 * hw / max(lanes, 1.0);
  float fl2 = fract((x + hw) / lw);
  asph *= 1.0 - 0.05 * (band(fl2, 0.27, 0.12, fwx / lw) + band(fl2, 0.73, 0.12, fwx / lw));
  if (dense && cls < 6.5) asph = mix(asph, vec3(0.5, 0.5, 0.5), step(hw - 0.35, abs(x))); // concrete gutter
  float dj = min(vJn.x, vJn.y);
  bool box = dj < 5.0;                                  // inside the junction: no lane paint
  vec3 white = vec3(0.86), yellow = vec3(0.86, 0.6, 0.08);
  float paint = 0.0; vec3 pc = white;
  bool major = cls < 2.5, mid = cls > 2.5 && cls < 4.5;
  if (!box && cls < 7.5) {
    if (major) paint = max(paint, band(abs(x), hw - 0.45, 0.15, fwx));
    if (!oneway && (major || mid || (asia && cls < 5.5))) {
      if (am && cls > 0.5) { float yl = max(band(x, -0.13, 0.11, fwx), band(x, 0.13, 0.11, fwx)); if (yl > paint) { paint = yl; pc = yellow; } }
      else { float dash = major ? 1.0 : step(fract(along / 9.0), 0.33); paint = max(paint, band(x, 0.0, 0.15, fwx) * dash); }
    }
    // lane lines between same-direction lanes
    float f = (x + hw) / lw, i = floor(f + 0.5);
    bool centre = !oneway && abs(i - lanes * 0.5) < 0.1;
    if (i > 0.5 && i < lanes - 0.5 && !centre) paint = max(paint, band(f, i, 0.13 / lw, fwx / lw) * step(fract(along / 12.0), 0.33));
  }
  // zebra crossings just outside city junctions
  if (dense && cls > 1.5 && cls < 5.5 && dj > 5.0 && dj < 8.5 && abs(x) < hw - 0.3) {
    paint = max(paint, step(0.5, fract(x / 1.1 + 0.25)) * (1.0 - smoothstep(0.3, 0.6, fwx)));
    pc = white;
  }
  if (dense && cls > 1.5 && cls < 5.5 && dj > 8.9 && dj < 9.35) paint = max(paint, step(0.0, oneway ? 1.0 : -x)); // stop line
  // worn paint
  paint *= 0.8 + 0.2 * vn(vPw.xz * 1.7);
  alb = pow(mix(asph, pc, paint), vec3(2.2));
  if (lamps && cls < 6.5) {
    float side = poles ? 1.0 : (mod(k, 2.0) > 0.5 ? 1.0 : -1.0);
    float lx = -side * (hw + 0.55);
    float dz = along - (k * 32.0 + 16.0);
    rEmit = alb * vec3(1.0, 0.86, 0.68) * exp(-dz * dz / 50.0 - (x - lx) * (x - lx) / 18.0) * uNight * 0.8;
  }
}`;

export function roadMaterial(U, ramp, under) {
  const m = new THREE.MeshToonMaterial({ gradientMap: ramp, polygonOffset: true, polygonOffsetFactor: under ? -1 : -2, polygonOffsetUnits: under ? -2 : -4 });
  m.name = under ? 'osm-walk' : 'osm-road';
  return bind(m, U, (sh) => {
    vertexPatch(sh, 'attribute vec4 aRd; attribute vec2 aJn; attribute float aKind; varying vec4 vRd; varying vec2 vJn; varying vec2 vRUv; varying float vKind;', 'vRd = aRd; vJn = aJn; vRUv = uv; vKind = aKind;');
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `${COMMON}\n${ROADS}\nvoid main() {`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n  road(diffuseColor.rgb);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += rEmit;');
  });
}

// ------------------------------------------------------------------ props and signs: plain toon, bent and hazed
export function propMaterial(U, ramp, opts = {}, name = 'osm-prop') {
  const m = new THREE.MeshToonMaterial({ gradientMap: ramp, ...opts });
  m.name = name;
  return bind(m, U, (sh) => {
    vertexPatch(sh);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', `${COMMON}\nvoid main() {`);
  });
}
export function lineMaterial(U, color) {
  const m = new THREE.LineBasicMaterial({ color });
  m.name = 'osm-wire';
  return bind(m, U, (sh) => {
    vertexPatch(sh, '', '', false);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', `${COMMON}\nvoid main() {`);
  });
}
