import * as THREE from 'three';

// THE STREET LOOK. Earth's streets follow an anime city-street reference: cel (toon) shading with crisp
// soft-edged shadows, pale grey asphalt with clean white markings and zebra crossings, pale pastel
// buildings with simple window grids, and a cool blue haze into the distance. Everything here is drawn
// procedurally in the shaders (no textures to download) from per-vertex attributes the OSM worker writes,
// so a facade's windows line up with its real storeys and bays and a road gets the markings its class has.

// THE TOON RAMP (sampled at N.L * 0.5 + 0.5): the side turned from the sun takes only a sliver of it, so form shadow
// and cast shadow read as the same lavender shade (the fill, uAmb), and the terminator is a narrow soft step, not a
// gradient: the soft-edged cel look of an anime frame. The lit side rises a little more toward the sun.
export function toonRamp() {
  const n = 64, d = new Uint8Array(n * 4);
  const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) / n;
    const v = 0.1 + 0.76 * ss(0.49, 0.57, x) + 0.14 * ss(0.57, 0.8, x);
    d.fill(Math.round(v * 255), i * 4, i * 4 + 3); d[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(d, n, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

export const LAMP_POOLS = 16;
// shared uniforms, updated by the layer every frame
export function streetUniforms() {
  return {
    uCam: { value: new THREE.Vector3() },
    uNight: { value: 0 },
    uTime: { value: 0 }, // seconds (the aviation lights blink)
    uWet: { value: 0 },  // 0 dry .. 1 soaked: dark asphalt, puddles, the lights smeared across them
    uSkyZ: { value: new THREE.Color(0.25, 0.45, 0.85) },
    uSkyH: { value: new THREE.Color(0.65, 0.78, 0.92) },
    uFog: { value: new THREE.Color(0.62, 0.74, 0.9) },
    uFogK: { value: 0 },
    uAmb: { value: new THREE.Color(0.3, 0.33, 0.4) }, // the soft blue fill that keeps shadows readable
    uSeason: { value: new THREE.Vector2(0.1, 0) }, // fallen leaves 0..1, cherry blossom petals 0..1 (from the real date)
    uRim: { value: 0.8 }, // rim light on people and props (the view sets it: strong at golden hour, faint under cloud)
    uSunTint: { value: new THREE.Color(0.84, 0.76, 0.64) }, // what the toon materials do to the sun's colour (the view sets it)
    // the street lamps nearest you (world x, ground y, z, strength 0..1): their light pools are drawn where the
    // lamps really stand; further out the road falls back to its every-32 m estimate (the view fills these)
    uLamps: { value: Array.from({ length: LAMP_POOLS }, () => new THREE.Vector4(0, -1e5, 0, 0)) },
  };
}

const COMMON = /* glsl */ `
uniform vec3 uAmb; uniform vec3 uSunTint; uniform float uNight; uniform float uTime; uniform float uWet; uniform vec3 uSkyZ; uniform vec3 uSkyH; uniform vec3 uFog; uniform float uFogK; uniform vec2 uSeason;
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

// MATERIAL RESPONSE, shared by every street material. The toon direct light gets two extras:
//  - a rim: grazing edges that face the light (or sit against it) catch a thin bright line, like the edge light on
//    characters in the references; strongest at golden hour (uRim), per material RIM_K (people and props, not walls)
//  - a tight highlight (Blinn) where a material sets gSpec: glass panes and car paint glint, concrete stays matte.
// Both ride on directLight.color, so they respect cast shadows.
const TOON_LIGHT = /* glsl */ `
varying vec3 vViewPosition;
struct ToonMaterial { vec3 diffuseColor; };
uniform float uRim;
float gSpec = SPEC_K; float gShin = SHIN_K;
void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
  float nl = dot( geometryNormal, directLight.direction );
  vec3 irradiance = getGradientIrradiance( geometryNormal, directLight.direction ) * directLight.color;
  reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
  #if RIM_ON
    float fr = 1.0 - saturate( dot( geometryNormal, geometryViewDir ) );
    float rim = smoothstep( 0.55, 0.85, fr ) * smoothstep( -0.25, 0.2, nl ) * ( 0.45 + 0.55 * saturate( -dot( geometryViewDir, directLight.direction ) + 0.3 ) );
    reflectedLight.directDiffuse += directLight.color * ( material.diffuseColor * 0.6 + 0.12 ) * rim * uRim * float( RIM_K ) * 0.35;
  #endif
  if ( gSpec > 0.0 ) {
    vec3 hv = normalize( directLight.direction + geometryViewDir );
    float sp = pow( saturate( dot( geometryNormal, hv ) ), gShin );
    sp = smoothstep( 0.35, 0.6, sp ) * 0.7 + sp * 0.3; // a crisp, painted highlight
    reflectedLight.directDiffuse += directLight.color * sp * gSpec * step( 0.0, nl ) * 0.3;
  }
}
void RE_IndirectDiffuse_Toon( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
  reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct RE_Direct_Toon
#define RE_IndirectDiffuse RE_IndirectDiffuse_Toon
`;
// per material: [rim, highlight strength, shininess] (by material name; anything else: no rim, matte)
const RESPONSE = {
  'osm-prop': [1, 0, 30], 'street-person': [1.2, 0, 30], 'street-person-ds': [1.2, 0, 30], 'osm-lamp': [0.6, 0.6, 60],
  'veh-paint': [0.8, 1.4, 90], 'veh-base': [0.6, 0.5, 50], 'osm-vend': [0.6, 0.8, 70], 'osm-building': [0, 0, 120],
};

function bind(mat, U, defs) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    defs(sh);
    const [rim, spec, shin] = RESPONSE[mat.name] || [0, 0, 30];
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <lights_toon_pars_fragment>', `#define RIM_ON ${rim > 0 ? 1 : 0}\n#define RIM_K ${rim.toFixed(2)}\n#define SPEC_K ${spec.toFixed(2)}\n#define SHIN_K ${shin.toFixed(1)}\n${TOON_LIGHT}`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n  reflectedLight.directDiffuse *= uSunTint; // a warm anime sun, softer than the photographic terrain light\n  reflectedLight.indirectDiffuse = diffuseColor.rgb * uAmb; // our own fill (the view sets it per light), not the blue hemisphere');
    sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', HAZE);
  };
  mat.customProgramCacheKey = () => mat.name;
  mat.shadowSide = THREE.BackSide; // fewer shadow-acne speckles on sunlit faces
  return mat;
}

// ------------------------------------------------------------------ buildings (walls, roofs, rooftop boxes)
const FACADE = /* glsl */ `
varying vec4 vFac; varying vec2 vFUv; varying vec2 vGnd;
vec3 fEmit = vec3(0.0);
// street-culture accents (display colour): hot pink, cyan, acid yellow, orange, violet, mint
vec3 accent(float r) {
  r = fract(r) * 6.0;
  return r < 1.0 ? vec3(1.0, 0.24, 0.55) : r < 2.0 ? vec3(0.1, 0.82, 0.92) : r < 3.0 ? vec3(1.0, 0.84, 0.12)
       : r < 4.0 ? vec3(1.0, 0.45, 0.12) : r < 5.0 ? vec3(0.56, 0.36, 1.0) : vec3(0.3, 0.95, 0.62);
}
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
    } else if (st > 24.5 && st < 25.5) { // aviation warning light on a tower's crown: red, blinking at night
      float on = step(0.55, fract(uTime * 0.75 + seed * 7.0));
      alb = vec3(0.5, 0.06, 0.05);
      fEmit = vec3(1.0, 0.06, 0.04) * (0.15 + 2.2 * on) * uNight + vec3(0.35, 0.03, 0.02) * (1.0 - uNight) * on;
    } else if (st > 25.5 && st < 26.5) { // a tower crown's louvred screen (it hides the plant on the roof)
      float lv = vPw.y / 0.35;
      alb *= 0.82 + 0.22 * smoothstep(0.35, 0.65, fract(lv)) * (1.0 - smoothstep(0.1, 0.5, fwidth(lv)));
      alb *= 1.0 - 0.3 * band(fract(vFUv.x), 0.5, 0.03, fwidth(vFUv.x)); // mullions every bay
    } else if (st > 23.5 && st < 24.5) { // zinc mansard: standing seams and a dormer window in every bay
      vec2 c = vec2(fract(vFUv.x), vFUv.y);
      vec2 w = max(fwidth(vec2(vFUv.x, vFUv.y)), vec2(1e-4));
      float sx = vFUv.x * 6.0;
      vec3 z = pow(alb, vec3(1.0 / 2.2));
      z *= 0.94 + 0.1 * band(fract(sx), 0.5, 0.1, fwidth(sx));
      z *= 0.9 + 0.12 * smoothstep(0.0, 1.0, c.y);
      float dorm = box2(c, vec2(0.28, 0.1), vec2(0.72, 0.82), w), gl = box2(c, vec2(0.36, 0.16), vec2(0.64, 0.66), w);
      float cap = box2(c, vec2(0.24, 0.74), vec2(0.76, 0.86), w);
      vec3 stone = vec3(0.9, 0.86, 0.76);
      z = mix(z, stone, max(dorm, cap));
      float id = floor(vFUv.x) + seed * 31.0;
      vec3 inner = mix(vec3(0.1, 0.12, 0.16), vec3(0.75, 0.72, 0.66), 0.35 * step(0.6, hh(vec2(id, 7.0))));
      z = mix(z, inner, gl);
      z = mix(z, vec3(0.92), gl * band(c.x, 0.5, 0.025, w.x)); // the casement's centre bar
      alb = pow(z, vec3(2.2));
      fEmit = gl * step(hh(vec2(id, 3.0)), 0.4) * uNight * vec3(0.32, 0.2, 0.1);
    }
    return;
  }
  bool noWin = mod(fl, 2.0) > 0.5, shop = mod(floor(fl / 2.0), 2.0) > 0.5, fesc = mod(floor(fl / 4.0), 2.0) > 0.5;
  // lively: a block in a nightlife district's core (Shibuya round the Scramble): every shop lit, more rooms lit, and
  // the street's light and its signs washing up the lower floors at night
  bool lively = mod(floor(fl / 64.0), 2.0) > 0.5;
  bool tiled = mod(floor(fl / 8.0), 2.0) > 0.5, plinth = mod(floor(fl / 16.0), 2.0) > 0.5, trims = mod(floor(fl / 32.0), 2.0) > 0.5;
  // the building's trim colour: burnt orange, teal, signal red, mustard, charcoal, leaf green
  float tr = hh(vec2(seed * 91.7, 4.3)) * 6.0;
  vec3 trimC = tr < 1.0 ? vec3(0.88, 0.42, 0.2) : tr < 2.0 ? vec3(0.2, 0.5, 0.55) : tr < 3.0 ? vec3(0.74, 0.22, 0.18)
             : tr < 4.0 ? vec3(0.93, 0.7, 0.24) : tr < 5.0 ? vec3(0.28, 0.28, 0.31) : vec3(0.36, 0.55, 0.38);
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
  else if (st < 6.5) { fh = 3.5; a = vec2(0.3, 0.2); b = vec2(0.7, 0.86); frame = vec3(0.97, 0.95, 0.9); }
  else               { fh = 3.2; a = vec2(0.28, 0.08); b = vec2(0.72, 0.9); frame = min(wall * 1.1 + 0.03, vec3(1.0)); fw = 0.07; }
  bool haus = st > 6.5 && st < 7.5;
  // pale walls get aluminium sashes, not white ones (white on cream vanishes and leaves bare black holes)
  bool homey = st > 1.5 && st < 4.5;
  if (homey && dot(wall, vec3(0.33)) > 0.62) frame = vec3(0.56, 0.6, 0.66);
  if (trims && homey && hh(vec2(seed, 8.8)) < 0.45) { frame = mix(trimC, wall, 0.25); fw = 0.06; }
  float G = haus ? 4.8 : shop ? 4.3 : fh;          // ground floor height (Haussmann: shop + entresol)
  // on a slope: lg is the street's level here above the building's base, lgm the highest it gets along the building.
  // The ground floor (shopfront, door, shutters) stands on the street here (vg: height above it); the storeys above
  // are counted from the top of the slope, so they stay level, and downhill a band of wall fills the difference
  float lg = clamp(vGnd.x, 0.0, 12.0), lgm = clamp(vGnd.y, 0.0, 12.0), vg = v - lg, vL = v - lgm;
  float s = vL < G ? 0.0 : floor((vL - G) / fh) + 1.0;
  float y0 = s < 0.5 ? 0.0 : G + (s - 1.0) * fh, yh = s < 0.5 ? G : fh;
  vec2 c = vec2(fract(uv.x), s < 0.5 ? vg / G : (vL - y0) / yh);
  // downhill, between the ground floor and the level storeys: more storeys, counted down from the level ones (a
  // row cut by the ground floor stays blank wall)
  bool rowCut = false;
  if (vg >= G && vL < G) { float k = floor((vL - G) / fh); y0 = G + k * fh; yh = fh; c.y = (vL - y0) / fh; s = 100.0 - k; rowCut = y0 + lgm < lg + G - 0.05; }
  vec2 id = vec2(floor(uv.x), s);
  vec2 w = max(fwidth(vec2(uv.x, v / yh)), vec2(1e-4)) * 0.9;
  float far = smoothstep(0.22, 0.6, max(w.x, w.y)); // too small to draw: average them out
  float r = hh(id + seed * 57.3);
  // the wall itself: soft grime, contact darkening at the foot, brick courses on masonry, ribs on sheds
  wall *= 0.95 + 0.08 * vn(vec2(uv.x * 3.0, v * 0.3) + seed * 9.0);
  wall *= mix(0.82, 1.0, smoothstep(0.0, 1.0, vg));
  if (st > 5.5) {
    vec2 bk = vec2(uv.x * 12.0 + mod(floor(v / 0.077), 2.0) * 0.5, v / 0.077);
    float m = max(smoothstep(0.9, 0.97, fract(bk.x)), smoothstep(0.82, 0.95, fract(bk.y)));
    wall = mix(wall, wall * 1.18 + 0.04, m * (1.0 - smoothstep(0.08, 0.3, max(fwidth(bk.x), fwidth(bk.y)))));
  }
  if (st > 4.5 && st < 5.5) wall *= 0.95 + 0.05 * sin(uv.x * 190.0);
  // small tile cladding (the East Asian mid-rise): ~0.3 x 0.15 m tiles, each a touch lighter or darker, pale grout
  if (tiled) {
    vec2 tq = vec2(uv.x * 9.0 + mod(floor(v / 0.15), 2.0) * 0.5, v / 0.15);
    vec2 tw2 = fwidth(tq);
    float tfade = 1.0 - smoothstep(0.12, 0.45, max(tw2.x, tw2.y));
    float grout = max(1.0 - smoothstep(0.0, 0.06 + tw2.x, min(fract(tq.x), 1.0 - fract(tq.x))), 1.0 - smoothstep(0.0, 0.08 + tw2.y, min(fract(tq.y), 1.0 - fract(tq.y))));
    wall *= 1.0 + tfade * (0.09 * (hh(floor(tq) + seed * 3.0) - 0.5));
    wall = mix(wall, min(wall * 1.15 + 0.05, vec3(1.0)), grout * tfade * 0.7);
  }
  // storey lines on offices and apartments (slab edges)
  if ((st > 0.5 && st < 2.5) && s > 0.5) wall *= 1.0 - 0.12 * band(c.y, 0.0, 0.07, w.y);
  // Haussmann: rusticated (grooved) stone at the base, a cornice over every storey, heavier at the first and second
  float topS = floor((H - lgm - G) / fh + 0.001);
  if (haus) {
    if (s < 0.5) wall *= 1.0 - 0.28 * band(fract(v / 0.55), 0.0, 0.07, fwidth(v / 0.55));
    else {
      float heavy = (s < 1.5 || s > 1.5 && s < 2.5) ? 1.0 : 0.0;
      wall = mix(wall, min(wall * 1.12 + 0.04, vec3(1.0)), band(c.y, 0.97, 0.06 + 0.06 * heavy, w.y));
      wall *= 1.0 - (0.22 + 0.15 * heavy) * band(c.y, 0.91, 0.05, w.y); // the cornice's shadow
    }
  }
  // a dark stone or tile plinth on the ground floor (polished granite, brown tile), with its own joints
  if (plinth && s < 0.5 && vg > 0.0) {
    vec3 pc = mix(vec3(0.3, 0.27, 0.26), vec3(0.42, 0.33, 0.27), step(0.5, hh(vec2(seed, 2.2))));
    vec2 pq = vec2(uv.x * 3.0, v / 0.6);
    pc *= 1.0 - 0.25 * max(band(fract(pq.x), 0.0, 0.03, fwidth(pq.x)), band(fract(pq.y), 0.0, 0.04, fwidth(pq.y))) * (1.0 - far);
    wall = pc * (0.95 + 0.1 * hh(floor(pq) + seed));
  }
  // coloured trims: a band over the ground floor, one under the parapet, and painted window surrounds
  if (trims) {
    float bnd = max(band(vL, G + 0.18, 0.36, fwidth(v)), band(v, H - 0.45, 0.5, fwidth(v)));
    wall = mix(wall, mix(trimC, wall, 0.2), bnd);
  }
  bool top = v > H - 0.05;
  bool can = !noWin && !top && !rowCut && y0 + yh <= H - lgm + 0.05 && vg > 0.0;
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
  sky = mix(vec3(dot(sky, vec3(0.3, 0.59, 0.11))), sky, 0.42) * vec3(0.94, 1.0, 1.02) + 0.05; // muted, slightly teal glass
  float fres = 0.3 + 0.7 * pow(1.0 - max(dot(N, V), 0.0), 3.0);
  // (curtain walls vary only a little pane to pane, or a tower turns into a checkerboard)
  // (homes: a lit, lived-in room behind the glass, warm and soft rather than a navy hole)
  vec3 inner = (st < 1.5 ? vec3(0.15, 0.17, 0.2) : homey || st > 5.5 ? vec3(0.34, 0.33, 0.34) : vec3(0.24, 0.27, 0.32)) * (st < 0.5 ? 0.95 + 0.2 * hh(id * 3.1 + seed) : 0.7 + 0.6 * hh(id * 3.1 + seed));
  if (shop && s < 0.5) { // a shop interior: warm light, a counter line and shelving silhouettes behind the glass
    inner = mix(vec3(0.2, 0.17, 0.14), vec3(0.34, 0.27, 0.2), hh(id + 0.5));
    inner *= 0.75 + 0.35 * step(0.5, fract(c.x * 5.0 + hh(id) * 3.0)) * step(0.3, c.y) * step(c.y, 0.62);
    inner = mix(inner, vec3(0.08, 0.07, 0.07), step(c.y, 0.22));
  }
  // a glass tower reflects the sky and the city as one sheet across its whole face (clouds drifting over it,
  // brighter toward the top where it sees more sky, darker low down where it sees the street), with each pane
  // only a hair off true so the sheet breaks up a little at the pane joints
  if (st < 1.5) {
    vec2 fq = vec2(dot(vPw.xz, vec2(-N.z, N.x)), vPw.y);
    // (in world space only: a tower mapped as stacked parts must read as one sheet, with no step where they meet)
    float cl = vn(fq * vec2(0.012, 0.02)) * 0.6 + vn(fq * vec2(0.035, 0.05)) * 0.4;
    float up = smoothstep(10.0, 200.0, vPw.y);
    sky *= mix(0.78, 1.1, up) * (0.86 + 0.32 * smoothstep(0.35, 0.75, cl));
  }
  vec3 glass = mix(inner, sky * (1.0 - 0.75 * uNight), fres * (st < 0.5 ? 0.9 : 0.65));
  // the anime glint: two parallel diagonal highlight streaks across the pane, painted rather than reflected
  float dg = c.x * 0.9 + c.y * 0.55 + hh(id + seed) * 0.6;
  float glint = max(band(fract(dg), 0.42, 0.13, 0.02), 0.6 * band(fract(dg), 0.6, 0.05, 0.02));
  // (homes only, and faint: on a glass tower a streak on every pane reads as rain running down the glass)
  glass = mix(glass, mix(sky, vec3(0.95, 0.97, 1.0), 0.6), glint * 0.3 * (1.0 - uNight) * step(0.6, hh(id * 1.3 + seed)) * step(1.5, st));
  // lived-in windows (apartments, small blocks, houses, brick): curtains drawn to the sides or blinds half down,
  // in soft colours, and a lighter sill under the pane; now and then an AC unit hung beside the window
  if ((homey || (st > 5.5 && st < 6.5)) && can && s > 0.5) {
    float rc = hh(id * 2.7 + seed * 5.1);
    vec3 cc = rc < 0.25 ? vec3(0.95, 0.9, 0.8) : rc < 0.45 ? vec3(0.96, 0.72, 0.74) : rc < 0.6 ? vec3(0.66, 0.86, 0.8) : rc < 0.75 ? vec3(0.7, 0.78, 0.94) : vec3(0.9, 0.88, 0.86);
    vec2 q = (c - a) / max(b - a, vec2(1e-3)); // 0..1 inside the pane
    float cur = 0.0;
    if (rc < 0.55) { float op = 0.18 + 0.2 * hh(id + 9.1); cur = step(q.x, op) + step(1.0 - op * (0.6 + 0.8 * hh(id + 3.3)), q.x); }
    else if (rc < 0.8) { cur = step(1.0 - (0.25 + 0.5 * hh(id + 4.7)), q.y); cc *= 0.92 + 0.08 * step(0.5, fract(q.y * 14.0)); }
    cur = clamp(cur, 0.0, 1.0) * step(0.0, q.y) * step(q.y, 1.0);
    glass = mix(glass, cc * (0.8 + 0.2 * q.y), cur * 0.92);
    float sill = box2(c, vec2(a.x - fw * 1.6, a.y - fw * 2.2), vec2(b.x + fw * 1.6, a.y - fw * 0.6), w);
    wall = mix(wall, min(wall * 1.12 + 0.05, vec3(1.0)), sill);
    wall *= 1.0 - 0.3 * box2(c, vec2(a.x - fw * 1.4, a.y - fw * 3.4), vec2(b.x + fw * 1.4, a.y - fw * 2.2), w); // its shadow
    if (hh(id * 4.1 + seed) > 0.78 && b.x < 0.8) { // an outdoor AC unit with its round fan grille
      vec2 ac = vec2((c.x - (b.x + 0.04)) / 0.17, (c.y - a.y) / 0.24);
      float body = box2(ac, vec2(0.0), vec2(1.0), w / vec2(0.17, 0.24));
      float fan = band(length((ac - vec2(0.42, 0.5)) * vec2(1.0, 0.7)), 0.0, 0.62, 0.06);
      vec3 acc = vec3(0.86, 0.87, 0.85) * (1.0 - 0.35 * fan * (0.6 + 0.4 * step(0.5, fract(length(ac - vec2(0.42, 0.5)) * 9.0))));
      wall = mix(wall, acc, body);
      wall *= 1.0 - 0.3 * box2(ac, vec2(0.0, -0.18), vec2(1.0, 0.0), vec2(0.04)); // its shadow
    }
  }
  // apartments: a balcony rail across the lower part of each window
  if (st > 1.5 && st < 2.5 && can) { float rail = box2(c, vec2(-0.1, 0.0), vec2(1.1, 0.34), w); glass = mix(glass, wall * 1.04, rail * 0.9); frm *= 1.0 - rail; }
  // Haussmann: net curtains behind the French windows; wrought-iron balconies (a continuous one on the second and
  // top storeys, a balconette at every other window)
  float iron = 0.0;
  if (haus && can && s > 0.5) {
    glass = mix(glass, vec3(0.78, 0.76, 0.72), 0.45 * step(0.55, r) * box2(c, a + vec2(0.04, 0.04), b - vec2(0.04, 0.3), w));
    bool cont = (s > 1.5 && s < 2.5) || abs(s - topS) < 0.5;
    vec2 ra = cont ? vec2(-0.1, 0.0) : vec2(a.x - 0.06, a.y), rb = cont ? vec2(1.1, 0.3) : vec2(b.x + 0.06, 0.32);
    float rail = box2(c, ra, rb, w);
    float bars = max(band(fract(uv.x * 9.0), 0.5, 0.22, fwidth(uv.x * 9.0)), max(band(c.y, rb.y - 0.015, 0.03, w.y), band(c.y, ra.y + 0.03, 0.025, w.y)));
    float scroll = band(length(vec2(fract(uv.x * 4.5) - 0.5, (c.y - 0.16) * 2.2)), 0.22, 0.05, 0.02); // ironwork curls
    iron = rail * clamp(max(bars, scroll), 0.0, 1.0);
    if (cont) wall = mix(wall, wall * 0.7, box2(c, vec2(-0.1, -0.04), vec2(1.1, 0.0), w)); // the balcony slab's shadow line
  }
  // New York walk-ups: black iron fire escapes over two bays, a landing at every storey and ladders between them
  if (fesc && s > 0.5 && y0 + yh <= H - lgm + 0.05) {
    float bx = mod(floor(uv.x) + floor(seed * 5.0), 5.0);
    if (bx > 0.5 && bx < 2.5) {
      float x2 = (bx - 1.0 + c.x) * 0.5;
      float land = box2(c, vec2(-0.1, 0.0), vec2(1.1, 0.05), w);
      float rails = box2(c, vec2(-0.1, 0.05), vec2(1.1, 0.33), w) * max(band(fract(uv.x * 10.0), 0.5, 0.18, fwidth(uv.x * 10.0)), band(c.y, 0.32, 0.025, w.y));
      float dir = mod(s, 2.0) > 0.5 ? x2 : 1.0 - x2;
      float lad = band(c.y, mix(0.05, 1.0, dir), 0.06, w.y) * step(0.12, x2) * step(x2, 0.88);
      iron = max(iron, clamp(land + rails * 0.85 + lad, 0.0, 1.0));
      wall *= 1.0 - 0.25 * box2(c, vec2(-0.1, -0.08), vec2(1.1, 0.0), w);
    }
  }
  float lit = step(hh(id * 1.7 + seed * 3.0), shop && s < 0.5 ? (lively ? 1.01 : 0.95) : lively ? 0.55 : st < 1.5 ? 0.3 : 0.22);
  lit *= 0.45 + 0.55 * hh(id * 5.3 + seed); // dim table lamps to bright ceiling lights
  // rooms at night: warm lamps, cool white LED, and now and then a coloured gaming / neon glow
  float lr = hh(id + 0.31);
  vec3 lampC = lr < 0.5 ? vec3(1.0, 0.8, 0.58) : lr < 0.96 ? mix(vec3(0.82, 0.88, 0.96), vec3(1.0, 0.92, 0.8), hh(id + 4.2)) : mix(accent(lr * 7.0), vec3(1.0), 0.45);
  vec3 detail = mix(wall, frame, frm);
  detail = mix(detail, glass, win);
  // shopfronts differ bay to bay (in units of two): some closed behind a roller shutter, some glazed behind a timber
  // lattice (an izakaya's koshi), the rest open glass
  if (shop && s < 0.5 && vg > 0.0) {
    float ub = hh(vec2(floor(uv.x / 2.0) + seed * 13.0, 9.1));
    if (ub < 0.16) {
      float sh = box2(c, vec2(0.03, 0.0), vec2(0.97, 0.74), w);
      vec3 sc = mix(vec3(0.66, 0.67, 0.68), accent(ub * 7.0) * 0.55 + 0.25, step(0.11, ub));
      sc *= 0.86 + 0.14 * band(fract(vg / 0.09), 0.5, 0.5, fwidth(vg) / 0.09);
      detail = mix(detail, sc, sh);
      win *= 1.0 - sh;
    } else if (ub < 0.32) {
      float sl = band(fract(c.x * 16.0), 0.5, 0.38, fwidth(c.x * 16.0)) * win * (1.0 - far);
      detail = mix(detail, vec3(0.3, 0.2, 0.13), sl * 0.92);
    }
  }
  // the fascia over the shop glass: charcoal, a cream sign panel, dark timber or the building's trim colour, by shop
  float fr2 = hh(vec2(floor(uv.x / 3.0) + seed * 17.0, 5.5));
  vec3 fasC = trims && fr2 < 0.25 ? trimC * 0.85 : fr2 < 0.25 ? vec3(0.18, 0.19, 0.21) : fr2 < 0.55 ? vec3(0.9, 0.87, 0.8) : fr2 < 0.75 ? vec3(0.36, 0.25, 0.18) : accent(fr2 * 3.0) * 0.8;
  detail = mix(detail, fasC, fascia);
  detail = mix(detail, vec3(0.08, 0.085, 0.1), iron);
  // STREET DRESSING at eye level, the urban-anime layer: roller shutters, layered posters, graffiti and hazard
  // stripes on the walls that aren't shopfront glass. A lot of it, in loud accents over the muted city.
  if (s < 0.5 && vg > 0.0 && vg < G && st < 7.5 && !top) {
    float r2 = hh(id + seed * 13.1 + 0.37), r3 = hh(id * 2.3 + seed * 7.7);
    bool bare = win < 0.5 || noWin;
    float mv = fwidth(vg);
    float wm = 1.0 - max(win, fascia); // paint and paper go on the wall, never over the glass
    if (bare && r2 < 0.26 && !haus) { // a roller shutter, ribbed, often tagged
      float sh = box2(vec2(c.x, vg), vec2(0.06, 0.0), vec2(0.94, min(G * 0.72, 3.0)), vec2(w.x, mv));
      vec3 sc = mix(vec3(0.62, 0.64, 0.66), accent(r3) * 0.55 + 0.25, step(0.7, r3));
      sc *= 0.86 + 0.14 * band(fract(vg / 0.09), 0.5, 0.5, mv / 0.09);
      detail = mix(detail, sc, sh);
    }
    if (r2 > 0.3 && r2 < 0.58) { // a cluster of posters, pasted over each other
      for (int k = 0; k < 3; k++) {
        float fk = float(k), rk = hh(id + vec2(fk * 3.1, seed));
        vec2 p0 = vec2(0.12 + fk * 0.26 + rk * 0.05, 1.05 + rk * 0.3), sz = vec2(0.22 + rk * 0.06, 0.75 + rk * 0.3);
        vec2 q = vec2((c.x - p0.x) / sz.x, (vg - p0.y) / sz.y);
        float pst = box2(q, vec2(0.0), vec2(1.0), vec2(w.x / sz.x, mv / sz.y));
        vec3 pc = mix(vec3(0.95, 0.93, 0.88), accent(rk + fk * 0.37), step(0.55, q.y));
        pc = mix(pc, vec3(0.1, 0.08, 0.12), band(q.y, 0.66, 0.07, 0.01) * step(0.1, q.x) * step(q.x, 0.8));              // headline
        pc = mix(pc, vec3(0.25), step(q.y, 0.45) * step(0.15, q.y) * band(fract(q.y * 7.0), 0.5, 0.25, 0.05) * step(0.1, q.x) * step(q.x, 0.9 - 0.4 * hh(vec2(floor(q.y * 7.0), rk)))); // body text
        pc = mix(pc, accent(rk + 0.5), box2(q, vec2(0.55, 0.2), vec2(0.9, 0.45), vec2(0.01)) * step(0.5, rk));           // a graphic block
        detail = mix(detail, pc, pst * wm);
      }
    }
    if (r2 > (haus ? 0.94 : 0.8) || (bare && !haus && r2 < 0.1)) { // graffiti: chunky outlined lettering low on the wall
      vec2 gq = vec2(uv.x * 3.2 + seed * 11.0, vg * 1.4);
      float f = vn(gq) * 0.65 + vn(gq * 2.3 + 4.0) * 0.35;
      float zone = box2(vec2(c.x, vg), vec2(0.04, 0.25), vec2(0.96, 1.9), vec2(0.05, 0.12)) * wm;
      float fill = smoothstep(0.54, 0.56, f) * zone, edge = (smoothstep(0.49, 0.51, f) - smoothstep(0.54, 0.56, f)) * zone;
      vec3 g1 = accent(r3), g2 = accent(r3 + 0.33);
      vec3 gc = mix(g1, g2, smoothstep(0.3, 1.7, vg + 0.3 * sin(uv.x * 9.0)));
      gc = mix(gc, vec3(1.0), 0.6 * band(f, 0.6, 0.015, 0.01)); // a highlight stroke
      detail = mix(detail, gc, fill);
      detail = mix(detail, vec3(0.06, 0.04, 0.08), edge);
    }
    if (st > 4.5 && st < 5.5 && r3 < 0.5) { // hazard stripes along a warehouse base
      float hz = box2(vec2(c.x, vg), vec2(-0.1, 0.0), vec2(1.1, 0.7), vec2(w.x, mv));
      detail = mix(detail, mix(vec3(0.08), vec3(1.0, 0.8, 0.1), step(0.5, fract((uv.x * 2.0 + vg) * 1.2))), hz);
    }
    if (r3 > 0.8) { // stickers
      vec2 sq = vec2(c.x * 9.0, vg * 6.0);
      float st2 = step(0.86, hh(floor(sq) + seed)) * box2(fract(sq), vec2(0.15), vec2(0.85), vec2(0.05)) * box2(vec2(c.x, vg), vec2(0.0, 0.9), vec2(1.0, 2.0), vec2(0.01));
      detail = mix(detail, accent(hh(floor(sq) + 1.7)), st2 * wm);
    }
  }
  if (top) detail = wall * 1.08 * (1.0 - 0.3 * band(v, H + 0.02, 0.06, fwidth(v)));
  // far away: the average of the pattern
  float wa = can ? (b.x - a.x) * (b.y - a.y) : 0.0;
  vec3 avg = mix(wall, mix(inner, sky, 0.5), clamp(wa, 0.0, 1.0));
  alb = mix(detail, avg, far);
  alb = pow(max(alb, 0.0), vec3(2.2)) * (st < 20.0 ? 1.0 : 1.0);
  // lit rooms glow softly (linear light: ~0.3 reads as a warm window, not a lamp); shops a bit brighter
  // (lit from inside, the pane's lower half and its curtains glow most; the far average stays dim so a whole tower
  // doesn't turn into one orange slab)
  float pane = win * (0.75 + 0.25 * smoothstep(b.y, a.y, c.y));
  vec3 lampL = pow(lampC, vec3(2.2));
  float shopPat = 1.0;
  // (a lively district's offices and shops burn cool strip-light white more than warm home lamps)
  if (lively) lampL = mix(lampL, vec3(0.8, 0.9, 1.0), 0.65 * step(0.3, hh(id * 0.7 + seed)));
  if (!(shop && s < 0.5)) {
    // a home or office seen from the street: drawn curtains, half-closed blinds or an open room, brighter near the
    // ceiling light; so a lit tower reads as many rooms, not a wall of flat orange tiles
    float kind = hh(id * 3.1 + seed * 1.3), cw = fwidth(c.x);
    float curt = 1.0 - 0.55 * smoothstep(0.0, 0.02 + cw, 0.5 - abs(c.x - 0.5) - 0.36 + 0.3 * hh(id + 9.1)); // curtains at the sides
    float blind = 0.55 + 0.45 * smoothstep(0.35, 0.6, fract(c.y * 14.0));                               // slats
    float drop = step(c.y, 0.25 + 0.7 * hh(id + 2.7));                                                   // how far a blind is down
    shopPat = kind < 0.4 ? curt : kind < 0.7 ? mix(1.0, blind * 0.8, 1.0 - drop) : 1.0;
    shopPat *= 0.55 + 0.6 * smoothstep(0.1, 0.95, c.y) * (0.8 + 0.4 * hh(id + 5.5));                    // the ceiling light
  }
  if (shop && s < 0.5) {
    // a lit shop seen through its glass: mullions, the counter, shelving bands, brighter under the ceiling lights,
    // now and then a customer's silhouette; each shop in its own light (warm, convenience-store white, neutral)
    float hs = hh(id * 2.3 + seed);
    lampL = hs < 0.4 ? lampL : hs < 0.7 ? vec3(0.78, 0.9, 1.0) : vec3(1.0, 0.86, 0.68);
    float mul = 1.0 - 0.85 * max(band(c.x, 0.34, 0.012, fwidth(c.x)), band(c.x, 0.66, 0.012, fwidth(c.x)));
    // shelves: a dark board under each row, and on it goods of uneven widths and brightness (boxes, bottles, gaps)
    float row = floor(c.y * 9.0), gx = c.x * (5.0 + 7.0 * hh(vec2(row, 3.1) + id));
    float goods = mix(0.55, 1.0, step(0.18 + 0.25 * hh(vec2(row, 1.7) + id), fract(gx))) * mix(0.8, 1.1, hh(vec2(floor(gx), row) + id));
    float shelf = mix(0.6, goods, step(0.22, fract(c.y * 9.0))) * step(0.24, c.y) * step(c.y, 0.52) + step(0.52, c.y);
    float counter = mix(0.22, 1.0, step(0.22, c.y));
    float ceil = 0.65 + 0.6 * smoothstep(0.35, 0.72, c.y);
    float px0 = hh(id + 7.0), who = step(0.55, hh(id * 5.7 + seed));
    // (in metres: a pane is about 1.5 m wide and 3 m tall) shoulders ~0.4 m across, a head, cut off by the counter
    vec2 qb = (c - vec2(0.2 + 0.6 * px0, 0.3)) * vec2(1.5, 3.0);
    float body = who * (1.0 - smoothstep(0.0, 0.03, length(max(abs(qb) - vec2(0.17 - 0.05 * max(-qb.y, 0.0), 0.55), 0.0)) - 0.05));
    float head = who * (1.0 - smoothstep(0.11, 0.135, length((c - vec2(0.2 + 0.6 * px0, 0.555)) * vec2(1.5, 3.0))));
    shopPat = mul * shelf * counter * ceil * (1.0 - 0.85 * max(body, head));
  }
  fEmit = (pane * shopPat * (1.0 - far) + wa * far * 0.3) * lit * uNight * lampL * (shop && s < 0.5 ? (lively ? 1.5 : 0.6) : lively ? 0.38 : 0.2);
  if (lively) {
    // the street's glow on the walls: strong at the shopfronts, fading over the first ~5 storeys; tinted by the
    // signs (cool white, magenta, cyan), different along each building
    vec3 tint = mix(vec3(0.95, 0.95, 1.0), accent(seed * 3.7), 0.35);
    fEmit += pow(wall, vec3(2.2)) * tint * uNight * (0.55 * exp(-max(vg, 0.0) / 9.0) + 0.08);
  }
  // shops are lit inside by day too: through the glass, the shelves and counter glow softly
  if (shop && s < 0.5) fEmit += pane * shopPat * (1.0 - far) * lit * (1.0 - uNight) * lampL * 0.16;
  fEmit += glass * win * fres * 0.25 * (1.0 - uNight) * (1.0 - far);
  gSpec = win * (1.0 - 0.6 * far) * (st < 0.5 ? 1.5 : 1.0); // glass catches the sun in a tight glint (see TOON_LIGHT)
}`;

export function buildingMaterial(U, ramp) {
  const m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp });
  m.name = 'osm-building';
  return bind(m, U, (sh) => {
    vertexPatch(sh, 'attribute vec4 aFac; attribute vec2 aGnd; varying vec4 vFac; varying vec2 vFUv; varying vec2 vGnd;', 'vFac = aFac; vFUv = uv; vGnd = aGnd;');
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `${COMMON}\n${FACADE}\nvoid main() {`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n  facade(diffuseColor.rgb);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += fEmit;');
  });
}

// ------------------------------------------------------------------ roads, sidewalks, paths, rail
const ROADS = /* glsl */ `
varying vec4 vRd; varying vec2 vJn; varying vec2 vRUv; varying float vKind; varying vec2 vMg;
vec3 rEmit = vec3(0.0);
void roadDry(inout vec3 alb);
// GROUND DECALS: what a street collects. Each is drawn only while its detail is bigger than a pixel, so far
// pavements stay calm instead of shimmering.
float near(float fw, float size) { return 1.0 - smoothstep(size * 0.25, size * 0.6, fw); }
// fallen leaves (autumn, blown into drifts) and cherry blossom petals (Tokyo in spring); k: how much lands here
void fallen(inout vec3 c, vec2 p, float k, bool petals) {
  float lv = uSeason.x * k, pt = petals ? uSeason.y * k : 0.0;
  if (lv + pt < 0.01) return;
  float fw0 = fwidth(p.x);
  float clump = vn(p * 0.4) * 0.7 + vn(p * 1.7) * 0.3;
  // far away: just the colour of the drifts
  float farK = 1.0 - near(fw0, 0.05);
  c = mix(c, vec3(0.74, 0.5, 0.2), farK * 0.45 * lv * smoothstep(0.35, 0.75, clump));
  c = mix(c, vec3(0.98, 0.82, 0.86), farK * 0.4 * pt * smoothstep(0.35, 0.75, clump));
  if (farK > 0.99) return;
  for (int j = 0; j < 2; j++) {
    vec2 q = p / 0.28 + float(j) * vec2(0.37, 0.61);
    vec2 cid = floor(q) + float(j) * 31.0, f = fract(q) - 0.5;
    float dens = min(1.0, (lv + pt) * (0.1 + 1.3 * smoothstep(0.3, 0.8, clump)));
    if (hh(cid) > dens) continue;
    bool petal = hh(cid + 4.4) * (lv + pt) < pt;
    vec2 d = f - (vec2(hh(cid + 1.3), hh(cid + 2.1)) - 0.5) * 0.45;
    float a = hh(cid + 3.7) * 6.283;
    d = mat2(cos(a), -sin(a), sin(a), cos(a)) * d;
    float sz = petal ? 0.1 : 0.17 + 0.12 * hh(cid + 5.5); // in cell units (0.28 m)
    float e = length(d / vec2(sz, sz * (petal ? 0.75 : 0.55)));
    float m = 1.0 - smoothstep(0.85, 1.0 + fwidth(e), e);
    float hc = hh(cid + 6.1);
    vec3 col = petal ? vec3(1.0, 0.8, 0.86) : hc < 0.35 ? vec3(0.92, 0.5, 0.12) : hc < 0.7 ? vec3(0.96, 0.78, 0.18) : vec3(0.62, 0.32, 0.12);
    col *= 1.0 - 0.25 * step(abs(d.y), 0.012) * (petal ? 0.0 : 1.0); // a leaf's midrib
    c = mix(c, col, m * (1.0 - farK));
  }
}
// WET ROADS: after rain (and with a light sheen on any city night) the asphalt darkens and puddles gather in
// the dips; the puddles mirror the sky by angle and smear every street light into a long streak towards you
void road(inout vec3 alb) {
  roadDry(alb);
  if (uWet < 0.01) return;
  float kd = floor(vKind + 0.5);
  float hard = kd > 1.5 ? 0.6 : 1.0;                           // pavements and setts drain better
  float pd = vn(vPw.xz * 0.16) * 0.65 + vn(vPw.xz * 0.6) * 0.35;
  float puddle = smoothstep(0.7 - 0.12 * uWet, 0.75 - 0.1 * uWet, pd) * uWet * hard;
  float damp = uWet * hard;
  alb *= mix(1.0, 0.5, damp) * mix(1.0, 0.4, puddle);
  vec3 V = normalize(cameraPosition - vPw);
  float fres = 0.04 + 0.6 * pow(1.0 - max(V.y, 0.0), 5.0);
  vec3 sky = mix(uSkyH, uSkyZ, 0.35);
  float k = max(puddle, damp * 0.4);
  rEmit = rEmit * (1.0 + 0.5 * k) + sky * fres * k * mix(0.22, 0.05, uNight);
  // by day the puddles are dark little mirrors: near you they show the dark ground, far down the street (at a
  // grazing angle) they catch the bright sky
  float fg = pow(1.0 - max(V.y, 0.0), 4.0);
  rEmit += sky * 0.7 * max(puddle, damp * 0.25) * (0.02 + 0.9 * fg) * (1.0 - uNight);
  // (the lights' reflections come from the real lamp pools above: the old smeared neon streaks read as rain bugs)
}
uniform vec4 uLamps[${LAMP_POOLS}];
// warm light under the real lamps near you: a soft round pool with a brighter core, cut off by height (a lamp
// lights the pavement it stands on, not a deck or rooftop metres above or below it)
float lampPools() {
  float s = 0.0;
  for (int i = 0; i < ${LAMP_POOLS}; i++) {
    vec4 L = uLamps[i];
    vec2 d = vPw.xz - L.xz;
    float r2 = dot(d, d);
    s += L.w * (0.75 * exp(-r2 / 34.0) + 0.45 * exp(-r2 / 7.0)) * (1.0 - smoothstep(1.5, 4.0, abs(vPw.y - L.y)));
  }
  return min(s, 1.4);
}
// the estimated pools are only for the distance, beyond the real lamps the view tracks
float farPools() { return smoothstep(55.0, 75.0, vDist); }
void roadDry(inout vec3 alb) {
  float cls = vRd.x, hw = vRd.y, lanes = vRd.z, fl = vRd.w;
  bool oneway = mod(fl, 2.0) > 0.5, am = mod(floor(fl / 2.0), 2.0) > 0.5, dense = mod(floor(fl / 4.0), 2.0) > 0.5, asia = fl > 7.5;
  float along = vRUv.y;
  float kd = floor(vKind + 0.5);
  float fwa = fwidth(along);
  // street-light pools at night, matching where the lamps / poles stand (every 32 m)
  float k = floor(along / 32.0);
  bool poles = (asia || am) && cls > 3.5 && cls < 6.5;
  bool lamps = (dense && cls < 5.5) || cls < 2.5 || poles;
  if (kd > 3.5) { // ---- a bridge's concrete: u 0 its sides and parapets, 0.5 the parapet's top, 1 the slab's underside, 2 columns
    float u = vRUv.x;
    vec3 con = vec3(0.6, 0.59, 0.56) * (0.9 + 0.12 * vn(vPw.xz * 0.35 + vPw.y * 0.5)) * (0.96 + 0.06 * vn(vPw.xz * 3.1));
    con *= 1.0 - 0.1 * band(fract(along / 24.0), 0.0, 0.01, fwa / 24.0) * near(fwa, 0.2); // joints between the deck's sections
    con *= u > 1.5 ? 0.82 : u > 0.75 ? 0.5 : u > 0.25 ? 1.05 : 0.88; // shade: under the deck it's dark
    con = mix(con, con * vec3(0.78, 0.8, 0.76), smoothstep(0.4, 0.9, vn(vPw.xz * 0.08 + vec2(vPw.y * 0.2)))); // weathering
    alb = pow(con, vec3(2.2));
    return;
  }
  if (kd > 2.5) { // ---- sidewalk: u = metres from the kerb
    float u = vRUv.x;
    vec3 pave = vec3(0.62, 0.6, 0.56);
    vec2 t = vPw.xz / 0.6; // laid in world space: where sidewalks meet or overlap at a corner the paving runs on unbroken
    float joints = max(band(fract(t.x), 0.0, 0.06, fwidth(t.x)), band(fract(t.y), 0.0, 0.06, fwidth(t.y))) * (1.0 - smoothstep(0.1, 0.4, fwidth(t.y)));
    pave *= 0.94 + 0.08 * hh(floor(t)) - 0.12 * joints;
    pave = mix(pave, vec3(0.76, 0.75, 0.72), step(u, 0.3));     // kerb stones
    float fwu = fwidth(u);
    // Tokyo: the yellow tactile guide strip down the pavement, ribbed along the way you walk
    if (asia && dense) {
      float strip = box2(vec2(u, 0.0), vec2(1.05, -1.0), vec2(1.35, 1.0), vec2(fwu));
      float rib = band(fract((u - 1.05) / 0.075), 0.5, 0.45, fwu / 0.075) * near(fwu, 0.075);
      float tile = band(fract(along / 0.3), 0.0, 0.04, fwa / 0.3) * near(fwa, 0.3);
      pave = mix(pave, vec3(0.95, 0.74, 0.12) * (1.0 - 0.18 * rib - 0.2 * tile), strip);
    }
    // the dropped kerb where the pavement ramps down to a crossing: a band of tactile blisters across the pavement
    // (yellow in East Asia and the Americas, buff elsewhere) at the foot of the ramp, so you see where the kerb drops
    {
      float djn = min(vJn.x, vJn.y), fwj = fwidth(djn);
      float pad = box2(vec2(u, djn), vec2(0.35, 6.75), vec2(40.0, 7.55), vec2(fwu, fwj));
      if (pad > 0.0) {
        vec2 bq = fract(vPw.xz / 0.065) - 0.5;
        float dot2 = 1.0 - smoothstep(0.18, 0.3, length(bq));
        vec3 tc = asia || am ? vec3(0.95, 0.76, 0.16) : vec3(0.8, 0.7, 0.52);
        pave = mix(pave, tc * (1.0 - 0.16 * dot2 * near(fwidth(vPw.x), 0.065)), pad);
      }
    }
    // utility covers: small square plates, some iron with a grip pattern, some concrete-filled
    float ck = floor(along / 13.0), ch = hh(vec2(ck, cls + 7.7));
    if (ch < 0.55) {
      float sz = ch < 0.25 ? 0.3 : 0.2;
      vec2 cp = vec2(u - (0.7 + ch * 1.4), along - (ck * 13.0 + 3.0 + ch * 7.0));
      vec2 fwc = vec2(fwu, fwa);
      float cv = box2(cp, vec2(-sz), vec2(sz), fwc);
      float rim = cv - box2(cp, vec2(-sz + 0.035), vec2(sz - 0.035), fwc);
      float grip = step(0.5, fract((cp.x + cp.y) / 0.06)) * near(fwu, 0.06);
      vec3 plate = ch < 0.3 ? vec3(0.4, 0.39, 0.38) * (0.92 + 0.12 * grip) : pave * 0.92;
      pave = mix(pave, mix(plate, vec3(0.34), rim), cv);
    }
    // chewing gum, pressed flat: thickest in busy western cities (Tokyo's pavements stay clean)
    {
      vec2 gq = vPw.xz / 0.5, gc = floor(gq), gf = fract(gq) - 0.5;
      float gumK = asia ? 0.02 : dense ? 0.2 : 0.06;
      if (hh(gc + 11.3) < gumK * (0.5 + smoothstep(2.5, 0.5, u))) {
        float r = length(gf - (vec2(hh(gc + 1.7), hh(gc + 2.9)) - 0.5) * 0.6) * 0.5;
        float sg = 0.012 + 0.012 * hh(gc + 5.1), fr = fwidth(r);
        pave *= 1.0 - 0.32 * (1.0 - smoothstep(sg - fr, sg + fr, r)) * near(fr, 0.02);
      }
    }
    // a damp stain or two under the drips and bins
    pave *= 1.0 - 0.07 * smoothstep(0.62, 0.8, vn(vPw.xz * 0.45 + 3.1));
    fallen(pave, vPw.xz, 0.5 + 0.8 * smoothstep(1.5, 0.3, u), asia);
    pave *= 1.0 - 0.35 * band(u, 0.0, 0.08, fwu);          // the kerb's shadow line
    alb = pow(pave, vec3(2.2));
    if (lamps) {
      float side = poles ? 1.0 : (mod(k, 2.0) > 0.5 ? 1.0 : -1.0);
      float dz = along - (k * 32.0 + 16.0);
      rEmit = alb * vec3(1.0, 0.86, 0.68) * exp(-dz * dz / 45.0 - (u - 0.6) * (u - 0.6) / 8.0) * uNight * 0.7 * farPools();
    }
    rEmit += alb * vec3(1.0, 0.82, 0.6) * lampPools() * uNight * 0.9;
    return;
  }
  float x = (vRUv.x - 0.5) * 2.0 * hw; // metres from the centreline
  float fwx = fwidth(x);
  if (kd > 1.5 && hw > 2.0) { // ---- pedestrian street: warm setts in a stretcher bond between pale stone borders
    vec2 b = vec2(x / 0.22, along / 0.11);
    b.x += 0.5 * mod(floor(b.y), 2.0);
    vec2 bw = fwidth(b), bf = fract(b);
    float fade = 1.0 - smoothstep(0.2, 0.6, max(bw.x, bw.y));
    float jt = max(1.0 - smoothstep(0.0, 0.08 + bw.x, min(bf.x, 1.0 - bf.x)), 1.0 - smoothstep(0.0, 0.1 + bw.y, min(bf.y, 1.0 - bf.y)));
    float rb = hh(floor(b));
    vec3 sett = mix(vec3(0.66, 0.58, 0.54), vec3(0.58, 0.56, 0.58), step(0.55, rb)) * (0.92 + 0.14 * hh(floor(b) + 3.7));
    sett = mix(sett, vec3(0.62, 0.6, 0.58), 1.0 - fade) * (1.0 - 0.22 * jt * fade);
    float edge = step(hw - 0.6, abs(x));
    vec3 stone = vec3(0.76, 0.75, 0.72) * (1.0 - 0.15 * band(fract(along / 0.9), 0.0, 0.04, fwa / 0.9));
    alb = pow(mix(sett, stone, edge), vec3(2.2));
    rEmit += alb * vec3(1.0, 0.82, 0.6) * lampPools() * uNight * 0.9;
    return;
  }
  if (kd > 1.5) { // ---- footpath / track: pale concrete slabs
    alb = vec3(0.66, 0.64, 0.6) * (0.95 + 0.08 * vn(vPw.xz * 0.8));
    alb *= 1.0 - 0.1 * band(fract(along / 1.5), 0.0, 0.04, fwa / 1.5);
    fallen(alb, vPw.xz, 1.0, asia);
    alb = pow(alb, vec3(2.2));
    rEmit += alb * vec3(1.0, 0.82, 0.6) * lampPools() * uNight * 0.9;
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
  // under another road (one merging in, crossing at a shallow angle, the other half of a dual carriageway): how far
  // in from each edge; this road's own paint (lines, crossings, gutter, drains) fades out there
  float under = max(vMg.x > 0.01 ? 1.0 - smoothstep(vMg.x - 0.4, vMg.x, x + hw) : 0.0, vMg.y > 0.01 ? 1.0 - smoothstep(vMg.y - 0.4, vMg.y, hw - x) : 0.0);
  // there, and inside a junction box, it is plain asphalt (only what is laid in world space): where two ribbons
  // overlap they then look the same, whichever one the depth test picks far away
  float plain = max(under, 1.0 - smoothstep(4.0, 5.0, min(vJn.x, vJn.y)));
  vec3 asph = vec3(0.52, 0.53, 0.56) * (0.94 + 0.08 * vn(vPw.xz * 0.35) + 0.05 * vn(vPw.xz * 3.0));
  float lw = 2.0 * hw / max(lanes, 1.0);
  float fl2 = fract((x + hw) / lw);
  asph *= 1.0 - 0.05 * (band(fl2, 0.27, 0.12, fwx / lw) + band(fl2, 0.73, 0.12, fwx / lw)) * (1.0 - plain);
  if (dense && cls < 6.5) asph = mix(asph, vec3(0.5, 0.5, 0.5), step(hw - 0.35, abs(x)) * (1.0 - plain) * step(-0.5, x < 0.0 ? vMg.x : vMg.y)); // concrete gutter (none where a slip road joins)
  // oil stains down the middle of each lane, and a round manhole cover now and then
  float lc = (fract((x + hw) / lw) - 0.5) * lw;
  asph *= 1.0 - 0.1 * smoothstep(0.55, 0.75, vn(vec2(lc * 1.6, along * 0.35))) * (1.0 - smoothstep(0.4, 0.9, abs(lc))) * (1.0 - plain);
  float mk = floor(along / 23.0), mh = hh(vec2(mk, cls + 3.0));
  if (mh < 0.45) {
    vec2 mp = vec2(x - (floor(mh * 7.0) - 3.0) * 0.6, along - (mk * 23.0 + 6.0 + mh * 10.0));
    float r = length(mp), fr = fwidth(r);
    float cover = 1.0 - smoothstep(0.34 - fr, 0.34 + fr, r);
    vec3 iron = vec3(0.34, 0.33, 0.33) * (0.85 + 0.25 * step(0.5, fract((mp.x + mp.y) * 6.0)));
    iron *= 1.0 - 0.45 * band(r, 0.3, 0.035, fr);
    asph = mix(asph, iron, cover * (1.0 - plain));
  }
  // cracks, and the black tar that seals them: wandering lines over older stretches
  {
    vec2 cp = vPw.xz;
    float n = vn(cp * 0.55 + vec2(vn(cp * 1.9), vn(cp * 1.9 + 7.0)) * 0.9);
    float old = smoothstep(0.66, 0.8, vn(cp * 0.07 + 13.0)) * (asia ? 0.35 : 1.0); // Tokyo keeps its roads tidy
    float fn = fwidth(n);
    float crack = (1.0 - smoothstep(0.003, 0.003 + fn, abs(n - 0.5))) * near(fn, 0.006);
    float seal = (1.0 - smoothstep(0.006, 0.006 + fn, abs(n - 0.5))) * smoothstep(0.5, 0.65, vn(cp * 0.2 + 5.0)) * near(fn, 0.012);
    asph = mix(asph, vec3(0.3, 0.3, 0.32), max(seal * 0.5, crack * 0.4) * old * near(max(fwx, fwa), 0.05)); // close up only
  }
  // patch repairs: darker, newer rectangles cut into a lane, outlined by their seams
  {
    float pk = floor(along / 19.0), ph = hh(vec2(pk, cls + 21.0));
    if (ph < (asia ? 0.08 : 0.18)) {
      float pl = 0.9 + ph * 8.0, pw = 0.5 + hh(vec2(pk, 2.0)) * 0.9;
      vec2 pp = vec2(lc + (hh(vec2(pk, 4.0)) - 0.5) * 0.6, along - (pk * 19.0 + 4.0 + ph * 20.0));
      vec2 fwp = vec2(fwx, fwa);
      float pt = box2(pp, vec2(-pw, -pl), vec2(pw, pl), fwp);
      float seam = pt - box2(pp, vec2(-pw + 0.06, -pl + 0.06), vec2(pw - 0.06, pl - 0.06), fwp);
      asph = mix(asph, asph * 0.9, pt * (1.0 - plain));
      asph = mix(asph, vec3(0.32), seam * 0.45 * (1.0 - plain));
    }
  }
  // drain grates in the gutter, both sides, every 25 m or so
  if (cls < 6.5 && hw > 2.5) {
    float gk = floor(along / 25.0), gh = hh(vec2(gk, cls + 31.0));
    float gx = abs(x) - (hw - 0.32);
    vec2 gp = vec2(gx, along - (gk * 25.0 + 6.0 + gh * 12.0 + (x > 0.0 ? 7.0 : 0.0)));
    vec2 fwg = vec2(fwx, fwa);
    float gr = box2(gp, vec2(-0.2, -0.42), vec2(0.2, 0.42), fwg) * (1.0 - plain);
    if (gr > 0.0) {
      float slot = band(fract(gp.y / 0.07), 0.5, 0.45, fwa / 0.07) * near(fwa, 0.07) * box2(gp, vec2(-0.15, -0.37), vec2(0.15, 0.37), fwg);
      asph = mix(asph, mix(vec3(0.33, 0.32, 0.31), vec3(0.06), slot), gr);
    }
  }
  float dj = min(vJn.x, vJn.y);
  bool box = dj < 5.0;                                  // inside the junction: no lane paint
  vec3 white = vec3(0.86), yellow = vec3(0.86, 0.6, 0.08);
  float paint = 0.0; vec3 pc = white;
  bool major = cls < 2.5, mid = cls > 2.5 && cls < 4.5;
  if (!box && cls < 7.5) {
    if (major) { // the edge lines, dashed where a slip road merges in or leaves
      float e = band(abs(x), hw - 0.45, 0.15, fwx);
      if ((x < 0.0 ? vMg.x : vMg.y) < -0.5) e *= step(fract(along / 6.0), 0.5);
      paint = max(paint, e);
    }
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
  // straight-ahead arrows in the lanes coming up to the stop line
  if (dense && cls > 1.5 && cls < 5.5 && dj > 12.0 && dj < 17.5 && lanes > 0.5) {
    float lcx = (floor((x + hw) / lw) + 0.5) * lw - hw;
    if (oneway || lcx < 0.0) {
      float a = dj - 12.0; // 0 at the tip, pointing at the junction
      float head = smoothstep(-fwa, fwa, a) * (1.0 - smoothstep(1.5 - fwa, 1.5 + fwa, a)) * (1.0 - smoothstep(-fwx, fwx, abs(lc) - a / 1.5 * 0.45));
      float shaft = smoothstep(1.5 - fwa, 1.5 + fwa, a) * (1.0 - smoothstep(5.0 - fwa, 5.0 + fwa, a)) * band(lc, 0.0, 0.18, fwx);
      paint = max(paint, max(head, shaft));
      pc = white;
    }
  }
  // the paint wears through where the tyres run: crossings and arrows go patchy in the wheel paths
  float wp = band(fl2, 0.27, 0.2, fwx / lw) + band(fl2, 0.73, 0.2, fwx / lw);
  paint *= 1.0 - 0.55 * min(wp, 1.0) * smoothstep(0.3, 0.7, vn(vPw.xz * 2.3)) * near(fwx, 0.1);
  // worn paint
  paint *= 0.8 + 0.2 * vn(vPw.xz * 1.7);
  paint *= 1.0 - under;
  vec3 road = mix(asph, pc, paint);
  // leaves blow into the gutters
  fallen(road, vPw.xz, 0.25 + 1.0 * smoothstep(hw - 1.4, hw - 0.2, abs(x)) * (1.0 - plain), asia);
  alb = pow(road, vec3(2.2));
  if (lamps && cls < 6.5) {
    float side = poles ? 1.0 : (mod(k, 2.0) > 0.5 ? 1.0 : -1.0);
    float lx = -side * (hw + 0.55);
    float dz = along - (k * 32.0 + 16.0);
    rEmit = alb * vec3(1.0, 0.86, 0.68) * exp(-dz * dz / 50.0 - (x - lx) * (x - lx) / 18.0) * uNight * 0.8 * farPools();
  }
  rEmit += alb * vec3(1.0, 0.82, 0.6) * lampPools() * uNight * 0.9;
}`;

export function roadMaterial(U, ramp, under) {
  const m = new THREE.MeshToonMaterial({ gradientMap: ramp, polygonOffset: true, polygonOffsetFactor: under ? -1 : -2, polygonOffsetUnits: under ? -2 : -4 });
  m.name = under ? 'osm-walk' : 'osm-road';
  return bind(m, U, (sh) => {
    vertexPatch(sh, 'attribute vec4 aRd; attribute vec2 aJn; attribute float aKind; attribute vec2 aMg; varying vec4 vRd; varying vec2 vJn; varying vec2 vRUv; varying float vKind; varying vec2 vMg;', 'vRd = aRd; vJn = aJn; vRUv = uv; vKind = aKind; vMg = aMg;');
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `${COMMON}\n${ROADS}\nvoid main() {`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n  road(diffuseColor.rgb);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += rEmit;');
  });
}

// ------------------------------------------------------------------ props and signs: plain toon, bent and hazed
// anything the camera is about to pass through (a utility pole between the chase camera and your car, a tree
// branch) dissolves in a screen-door dither instead of filling the screen
const NEAR_FADE = `{
    float camD = length(vViewPosition);
    if (camD < 2.6) {
      float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      if (smoothstep(1.4, 2.6, camD) < n) discard;
    }
  }`;
export function propMaterial(U, ramp, opts = {}, name = 'osm-prop') {
  const m = new THREE.MeshToonMaterial({ gradientMap: ramp, ...opts });
  m.name = name;
  return bind(m, U, (sh) => {
    // a kit piece drawn in one go (streetKit 'all'): its painted parts (aBase 1) keep their colour, the rest take
    // the instance's tint (a geometry without aBase reads 0: tinted all over, as before)
    vertexPatch(sh, 'attribute float aBase;');
    sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
#if defined( USE_INSTANCING_COLOR ) && defined( USE_COLOR )
  vColor.xyz = mix(vColor.xyz, color.xyz, aBase);
#endif`);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', `${COMMON}\nvoid main() {\n${NEAR_FADE}`);
  });
}
// GLOSSY SURFACES (cars: clearcoat paint, dark glass, chrome, rubber, satin trim): physically based, reflecting the car
// environment the view keeps (see vehicleModels.updateCarEnv), with the street's bend and haze so they sit in the
// same picture as the toon city. Fill light: the street's own (uAmb), like everything else here.
export function glossyMaterial(U, opts = {}, name = 'veh-gloss') {
  const m = new THREE.MeshPhysicalMaterial(opts);
  m.name = name;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    vertexPatch(sh);
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', 'uniform vec3 uFog; uniform float uFogK; uniform vec3 uAmb; varying vec3 vPw; varying vec3 vNw; varying float vDist;\nvoid main() {')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n  reflectedLight.indirectDiffuse += diffuseColor.rgb * uAmb * 0.6;')
      .replace('#include <dithering_fragment>', HAZE);
  };
  m.customProgramCacheKey = () => name + (opts.vertexColors ? 'vc' : '');
  return m;
}

// lit parts of the street kit (lamp lenses, vending displays, signal lights): emissive in their own vertex colour
export function glowMaterial(U, ramp) {
  const m = new THREE.MeshToonMaterial({ gradientMap: ramp, vertexColors: true, emissive: 0xffffff, emissiveIntensity: 0.4 });
  m.name = 'osm-glow';
  return bind(m, U, (sh) => {
    vertexPatch(sh);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', `${COMMON}\nvoid main() {\n${NEAR_FADE}`)
      .replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = emissive * vColor.rgb;');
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
