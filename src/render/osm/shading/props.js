import * as THREE from 'three';
import { patchFoliage } from '../../veg/foliage.js';
import { foliageNormals } from '../../veg/atlas.js';
import { COMMON, vertexPatch, clearWays, HAZE, bind } from './common.js';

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
// solid: no near dissolve (kerbs: they lie on the ground, and dissolving they left a dark slot along the pavement)
export function propMaterial(U, ramp, { solid = false, ...opts } = {}, name = 'osm-prop') {
  const m = new THREE.MeshToonMaterial({ gradientMap: ramp, ...opts });
  m.name = name;
  return bind(m, U, (sh) => {
    // a kit piece drawn in one go (streetKit 'all'): its painted parts (aBase 1) keep their colour, the rest take
    // the instance's tint (a geometry without aBase reads 0: tinted all over, as before)
    vertexPatch(sh, 'attribute float aBase;');
    clearWays(sh);
    sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
#if ( defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR ) ) && defined( USE_COLOR )
  vColor.xyz = mix(vColor.xyz, color.xyz, aBase);
#endif`);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', `${COMMON}\nvoid main() {\n${solid ? '' : NEAR_FADE}`);
    // (the replica's own paving mirrors when wet, its lawns don't; see InkShader)
    if (name === 'plt-ground') sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  if (diffuseColor.g < max(diffuseColor.r, diffuseColor.b) + 0.02) gl_FragColor.a = 2.6;');
  });
}
// THE PLANTS (src/render/veg): the leaf atlas cut out by its alpha (smoothly, where the picture is multisampled), both
// faces of the cards drawn with the crown's own normals, so a crown shades as rounded masses, and swaying in the wind.
// The light on leaves is their own (leafLight): three painted values, a sunlit top a little yellower than the body and a
// cool shade that is never black, the steps between them broken along the leaves by the atlas's own normals; and leaves
// between you and a light glow with it.
const LEAF_LIGHT = /* glsl */ `
varying vec3 vViewPosition;
struct ToonMaterial { vec3 diffuseColor; };
float gOpen = 1.0; // how open the leaf lies here: 1 on the outside, 0 deep in the crown
float gIsLeaf = 1.0; // 0: bark
float gMost = 3.6; // the most light a leaf takes from one lamp or the sun
void RE_Direct_Leaf( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
  float nl = dot( geometryNormal, directLight.direction ) + ( gOpen - 0.62 ) * 0.7;
  float body = smoothstep( -0.10, 0.14, nl ), top = smoothstep( 0.42, 0.66, nl );
  // (a lamp in a crown lit the leaves round it to white: no leaf takes more light than the sun gives it)
  vec3 lc = min( directLight.color, vec3( gMost ) );
  vec3 c = material.diffuseColor * ( body * 0.80 + top * vec3( 0.62, 0.54, 0.26 ) );
  // light through the leaves, from behind: the colour of the leaf itself, stronger and yellower
  float back = pow( saturate( dot( - geometryViewDir, directLight.direction ) ), 3.0 ) * 0.9 + 0.12 * ( 1.0 - body );
  c += material.diffuseColor * vec3( 1.25, 1.2, 0.45 ) * back * gIsLeaf * ( 0.35 + 0.65 * gOpen );
  reflectedLight.directDiffuse += lc * c * RECIPROCAL_PI;
}
void RE_IndirectDiffuse_Toon( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
  reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct RE_Direct_Leaf
#define RE_IndirectDiffuse RE_IndirectDiffuse_Toon
`;
// the leaf's colour: a little warmer or cooler card by card and plant by plant, and turning with the season (uSeason.x,
// from the date), each kind of tree in its own colour, some trees sooner than others and the outer leaves first.
// vLeaf: openness, kind (veg/foliage.js LEAF), random
const LEAF_COLOR = /* glsl */ `
  {
    vec3 q = texture2D( uLeafN, vMapUv ).xyz;
    float kind = vLeaf.g * 10.0;
    gIsLeaf = step( 0.5, kind );
    gMost = mix( 3.6, 1.5, uNight );
    gOpen = clamp( vLeaf.r, 0.0, 1.0 ) * mix( 1.0, 0.45 + 0.6 * q.z, 0.8 );
    float lum = dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) );
    if ( gIsLeaf > 0.5 && kind < 7.5 ) {
      float warm = ( vLeaf.b - 0.5 ) * 0.7 + ( vPlant - 0.5 ) * 0.9;
      diffuseColor.rgb *= vec3( 1.0 + 0.24 * warm, 1.0 + 0.05 * warm, 1.0 - 0.34 * warm );
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( lum ) * vec3( 0.95, 1.05, 0.95 ), kind < 1.5 ? 0.26 : 0.14 ) * 1.28;
      float turn = smoothstep( 0.0, 0.3, uSeason.x * 1.25 - vPlant * 0.75 - ( 1.0 - vLeaf.r ) * 0.2 - vLeaf.b * 0.15 );
      vec3 gold = kind < 1.5 ? vec3( 0.0 ) : kind < 2.5 ? mix( vec3( 3.3, 1.15, 0.30 ), vec3( 2.6, 1.5, 0.36 ), vLeaf.b ) // zelkova, oak: russet to amber
        : kind < 3.5 ? vec3( 2.7, 1.72, 0.20 )                                   // ginkgo: clear yellow
        : kind < 4.5 ? vec3( 0.0 ) : kind < 5.5 ? mix( vec3( 3.4, 0.9, 0.34 ), vec3( 2.9, 1.5, 0.34 ), vLeaf.b ) // cherry, birch: coral to yellow
        : kind < 6.5 ? vec3( 2.3, 1.42, 0.42 ) : vec3( 1.7, 1.35, 0.6 );         // plane: tan gold; grass: straw
      if ( kind > 1.5 && ( kind < 3.5 || kind > 4.5 ) ) diffuseColor.rgb = mix( diffuseColor.rgb, lum * 1.1 * gold, turn * ( kind > 6.5 ? 0.5 : 0.94 ) );
      // (the maple is painted in its autumn red: green until it turns, but for the red-leaved kinds)
      if ( kind > 3.5 && kind < 4.5 ) diffuseColor.rgb = mix( lum * vec3( 1.15, 1.75, 0.5 ), diffuseColor.rgb, max( turn, step( vPlant, 0.4 ) ) );
    }
  }`;
const LEAF_NORMAL = /* glsl */ `
  { // the leaf's own normal over the crown's, laid out along the card by how its uv runs across the screen
    vec3 q = texture2D( uLeafN, vMapUv ).xyz * 2.0 - 1.0, px = dFdx( - vViewPosition ), py = dFdy( - vViewPosition );
    vec2 ux = dFdx( vMapUv ), uy = dFdy( vMapUv );
    vec3 fN = cross( px, py ), a = cross( py, fN ), b = cross( fN, px ), T = a * ux.x + b * uy.x, B = a * ux.y + b * uy.y;
    float k = max( dot( T, T ), dot( B, B ) );
    if ( k > 0.0 ) normal = normalize( normal + ( T * q.x + B * q.y ) * inversesqrt( k ) * ( gl_FrontFacing ? 0.85 : -0.85 ) );
  }`;
// (what is about to touch the lens dissolves: gone by 0.9 m, whole again at 1.7 m)
const LEAF_NEAR = NEAR_FADE.replace('camD < 2.6', 'camD < 1.7').replace('smoothstep(1.4, 2.6, camD)', 'smoothstep(0.9, 1.7, camD)');
export function foliageMaterial(U, ramp, map) {
  const m = new THREE.MeshToonMaterial({ gradientMap: ramp, map, alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide, vertexColors: true });
  m.name = 'osm-foliage';
  return bind(m, U, (sh) => {
    sh.uniforms.uLeafN = { value: foliageNormals() };
    patchFoliage(sh, true);
    vertexPatch(sh);
    clearWays(sh);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', `${COMMON}\nuniform sampler2D uLeafN;\nvoid main() {\n${LEAF_NEAR}`)
      .replace('#include <lights_toon_pars_fragment>', LEAF_LIGHT)
      // (a card seen nearly edge-on is a green splinter: it goes before it gets there. Not the moss and the grass, 0.65+)
      .replace('#include <alphatest_fragment>', `
  if ( vLeaf.g > 0.05 && ( vLeaf.g < 0.65 || vLeaf.g > 0.75 ) ) { vec3 e = normalize( cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ) ); diffuseColor.a *= smoothstep( 0.10, 0.34, abs( dot( e, normalize( vViewPosition ) ) ) ); }
  #include <alphatest_fragment>
${LEAF_COLOR}`)
      .replace('nonPerturbedNormal = normal;', `nonPerturbedNormal = normal;\n${LEAF_NORMAL}`)
      // the shade: bluer and dimmer the deeper it lies. After dark the city's violet-blue sky glow, which keeps a crown a
      // shape and not a hole in the picture
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  float open_ = smoothstep( 0.1, 0.85, gOpen );
  reflectedLight.indirectDiffuse *= mix( vec3( 0.68, 0.86, 1.04 ), vec3( 1.06, 1.04, 0.96 ), open_ );
  reflectedLight.indirectDiffuse += ( diffuseColor.rgb * vec3( 0.8, 1.25, 0.8 ) + dot( diffuseColor.rgb, vec3( 0.08, 0.15, 0.03 ) ) ) * vec3( 0.19, 0.17, 0.38 ) * uNight * mix( 0.45, 1.0, gIsLeaf ) * ( 0.35 + 0.65 * open_ ) * ( 0.75 + 0.25 * normal.y );`)
      // (marked for the ink pass, post.js: a line round every leaf made a crown a black scribble. 1.5: whole leaf; less
      // than 1: a leaf's edge, let through by the multisampling)
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  if (gl_FragColor.a > 0.98) gl_FragColor.a = 1.5;');
  });
}
// THE STREET'S IVY (facadeKit.js): the same leaves, kept to the wall. A gardener cuts ivy back round a window, so each
// card over a window is moved to the pier beside it and those at its edge drawn small enough to clear it; a vine from
// the roof hangs past the top windows only down the piers. The wall is reckoned as the facade shader does (facade()):
// aWall: bays along the wall at the patch's middle, bays per metre across it (signed), style (+16: a shop), the
// slope's rise; aWall2: the patch's height above the building's base, the wall's height, the street's level there, bays.
const IVY_CLEAR = /* glsl */ `
attribute vec4 aCard; attribute vec4 aWall; attribute vec4 aWall2;
void ivyClear(inout vec3 p) {
  float sx = length(instanceMatrix[0].xyz), sy = length(instanceMatrix[1].xyz), half_ = aCard.z * max(sx, sy);
  float shop = step(15.5, aWall.z), st = aWall.z - 16.0 * shop, bw = sx / abs(aWall.y), rs = aWall.w, H = aWall2.y, lg = aWall2.z;
  float u = aWall.x + aCard.x * aWall.y, y = aWall2.x + aCard.y * sy;
  // the window with its frame, in a bay by a storey: how far in from the sides it starts, its bottom and top
  float fh, ax, ay, by;
  if (st < 1.5) { fh = 3.6; ax = 0.0; ay = 0.3; by = 0.9; }
  else if (st < 2.5) { fh = 3.0; ax = 0.03; ay = 0.0; by = 0.85; }
  else if (st < 3.5) { fh = 3.2; ax = 0.16; ay = 0.2; by = 0.9; }
  else if (st < 4.5) { fh = 2.9; ax = 0.21; ay = 0.22; by = 0.86; }
  else if (st < 6.5) { fh = 3.5; ax = 0.24; ay = 0.1; by = 0.92; }
  else { fh = 3.2; ax = 0.2; ay = 0.0; by = 0.98; }
  float G = st > 6.5 ? 4.8 : shop > 0.5 ? 4.3 : fh;
  // the head of the top row of windows: above it the wall is bare
  float nS = floor((H - rs - G + 0.05) / fh), head = nS < 0.5 ? lg + G * by : rs + G + (nS - 1.0 + by) * fh;
  // (nor out past the wall's own ends, round the corner of the building)
  float n = mod(aWall2.w, 512.0), dbay = floor(aWall2.w / 512.0) - 1.0, em = min(half_ * 0.7 / bw, n * 0.5), uc = clamp(u, em, n - em), slip = (uc - u) / aWall.y;
  u = uc;
  if (y - (aCard.w > 0.5 ? half_ * 0.8 : half_ * 0.5) > head) { p.x += slip; return; }
  float vg = y - lg, vL = y - rs, yh = fh, cy;
  if (vg < 3.4 && dbay > -0.5 && abs(floor(u) - dbay) < 0.5) { ax = min(ax, 0.5 - 1.1 / bw); ay = 0.0; } // (a door: down to its foot)
  if (vg < G) { yh = G; cy = max(vg, 0.0) / G; } else cy = fract((vL - G) / fh);
  float cx = fract(u), off = cx - floor(cx + 0.5), pier = ax * bw; // (off: from the middle of the nearest pier, in bays)
  float dy = cy > by ? min((cy - by) * yh, (1.0 - cy + ay) * fh) : cy < ay ? (ay - cy) * yh : 0.0;
  bool foot = shop > 0.5 && vg < G + 0.3;
  if (aWall2.x > H - 0.1 || foot) { // (a hanging vine keeps its line: each strand is there or it isn't)
    if (foot || aCard.w < 0.5 || abs(off) * bw > max(pier - 0.2, 0.15)) p = vec3(aCard.xy, 0.0);
    p.x += slip;
    return;
  }
  // (each plant its own: a third of the piers bare, the rest grown to different heights and thinning toward the top;
  // evenly up every one they were a row of green posts)
  float pr = fract(sin(dot(vec2(floor(u + 0.5), H + aWall2.w), vec2(41.3, 17.9))) * 9187.3), up = fract(pr * 7.31);
  float grown = pr < 0.34 ? 0.0 : (y - aWall2.z) / (sy * mix(3.0, 9.5, up * up));
  float taper = pr < 0.34 ? 0.0 : (1.0 - smoothstep(0.55, 1.0, grown + 0.22 * sin(aCard.x * 9.0 + pr * 6.0) * grown));
  float d = max(dy, pier - abs(off) * bw), move = 0.0, tall = 1.0;
  if (dy < half_ * 0.6 && pier > 0.15) { // beside or over a window: gathered in onto the pier
    float o2 = off * 2.0 * max(pier - 0.3, 0.05) / bw;
    float at = floor(u + 0.5), corner = at < 0.5 ? 1.0 : at > n - 0.5 ? -1.0 : 0.0;
    if (corner != 0.0) o2 = corner * 0.5 * pier / bw; // (half a pier, at the wall's end)
    move = (o2 - off) / aWall.y;
    tall = 1.6; // (grown into one another up it, not a string of tufts)
    d = max(dy, corner != 0.0 ? pier * 0.5 : pier - abs(o2) * bw);
  }
  float k = clamp((d + 0.1) / half_, 0.0, 1.0);
  k *= pier > 0.15 ? taper : 1.0;
  k = k < 0.25 ? 0.0 : k;
  p.xy = aCard.xy + (p.xy - aCard.xy) * vec2(k, k * tall); p.z *= k > 0.0 ? mix(0.6, 1.0, k) : 0.0; // (gone altogether: left its depth, it was a speck on the wall)
  p.x += move + slip;
}
`;
export function ivyMaterial(U, ramp, map) {
  const m = foliageMaterial(U, ramp, map), base = m.onBeforeCompile;
  m.name = 'osm-ivy';
  m.onBeforeCompile = (sh) => {
    base(sh);
    sh.vertexShader = sh.vertexShader.replace('void main() {', `${IVY_CLEAR}\nvoid main() {`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  ivyClear(transformed);');
  };
  return m;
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
// (solid: no near dissolve, for what you are inside of: flyer.js)
export function glowMaterial(U, ramp, { solid = false } = {}) {
  const m = new THREE.MeshToonMaterial({ gradientMap: ramp, vertexColors: true, emissive: 0xffffff, emissiveIntensity: 0.4 });
  m.name = solid ? 'osm-glow-solid' : 'osm-glow';
  return bind(m, U, (sh) => {
    vertexPatch(sh);
    clearWays(sh);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', `${COMMON}\nvoid main() {\n${solid ? '' : NEAR_FADE}`)
      .replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = emissive * signGlow(vColor.rgb);');
  });
}
// GLASS YOU CAN SEE THROUGH (the conservatories at Gardens by the Bay, the Flyer's capsules): clear where you look straight
// into it, the sky in it where you look along it, with a painter's streaks of light across the panes. The picture's own alpha
// says what is ground (post/ink.js), so it is left as it is. clear: how much it hides, seen straight on
export function glassMaterial(U, ramp, clear = 0.16) {
  const m = new THREE.MeshToonMaterial({ gradientMap: ramp, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  m.name = 'osm-glass';
  m.clear = { value: clear };
  return bind(m, U, (sh) => {
    sh.uniforms.uClear = m.clear;
    vertexPatch(sh);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', `uniform float uClear;\n${COMMON}\nvoid main() {`)
      .replace('#include <dithering_fragment>', `
  {
    vec3 gv = normalize(vPw - cameraPosition), gn = normalize(vNw);
    float gf = pow(1.0 - abs(dot(gv, gn)), 3.0), up = clamp(reflect(gv, gn * -sign(dot(gv, gn))).y, 0.0, 1.0);
    float gs = vPw.y * 0.16 + (vPw.x + vPw.z) * 0.11, streak = smoothstep(0.86, 0.9, fract(gs)) * (1.0 - smoothstep(0.97, 1.0, fract(gs)));
    vec3 sky = mix(uSkyH, uSkyZ, up);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, sky, 0.25 + 0.6 * gf);
    gl_FragColor.a = clamp(uClear + 0.62 * gf + 0.1 * streak * (1.0 - uNight), 0.0, 0.9);
  }
  #include <dithering_fragment>`);
  });
}
// the light of lamps on what lies under them, added to it: each corner's alpha says how much (roadCut.js). The picture's
// own alpha says what is ground (post/ink.js), so it is left as it is; far off it goes out in the haze
export function poolMaterial(U) {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.76, 0.5), vertexColors: true, transparent: true, opacity: 0, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  m.name = 'osm-pool';
  return bind(m, U, (sh) => {
    vertexPatch(sh, '', '', false);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', `${COMMON}\nvoid main() {`)
      .replace('#include <dithering_fragment>', 'gl_FragColor.a *= exp(-max(vDist - uHz.x, 0.0) * uFogK * 2.0);');
  });
}
// THIN THINGS SEEN FROM FAR OFF (a bridge's hangers and cables): under a pixel wide they break up into dots, so each is
// drawn at least a pixel or so wide, its round sides pushed out along their normals. uPx: how much of the screen's
// height a pixel is (set as it is drawn)
export function wireMaterial(U, ramp) {
  const m = new THREE.MeshToonMaterial({ gradientMap: ramp, vertexColors: true, emissive: 0xffffff, emissiveIntensity: 0 });
  m.name = 'osm-landmark-wire';
  m.px = { value: 1 / 720 };
  return bind(m, U, (sh) => {
    sh.uniforms.uPx = m.px;
    sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed += objectNormal * clamp(1.1 * uPx * length((modelMatrix * vec4(transformed, 1.0)).xyz - uCam) / projectionMatrix[1][1] - 0.1, 0.0, 2.5);`);
    vertexPatch(sh, 'uniform float uPx;');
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
