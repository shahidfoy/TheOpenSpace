import * as THREE from 'three';
import { bootJob } from './bootJobs.js';

// The PBR texture set, worked out at the start (bootMaps.js; no texture downloads). Its pictures are empty until
// `materialsReady`, which the game waits for before it draws anything.
const N = 512;

function tex(data, srgb) {
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (data) t.needsUpdate = true;
  ALL.push(t);
  return t;
}
const ALL = [];

function solarTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#0b1530';
  g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const gr = g.createLinearGradient(x * 32, y * 32, x * 32 + 32, y * 32 + 32);
    gr.addColorStop(0, '#1a3a7a'); gr.addColorStop(1, '#0d1d48');
    g.fillStyle = gr;
    g.fillRect(x * 32 + 2, y * 32 + 2, 28, 28);
    g.fillStyle = 'rgba(180,200,255,0.35)';
    for (let k = 1; k < 4; k++) g.fillRect(x * 32 + 2, y * 32 + k * 7 + 2, 28, 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.repeat.set(2, 2);
  ALL.push(t);
  return t;
}

// 2x2 twill carbon-fibre weave: each tow shaded across its width so the clearcoat reads the pattern.
function carbonTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d'), s = 16;
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
    const hor = (i + j) % 4 < 2;
    const gr = hor ? g.createLinearGradient(0, j * s, 0, j * s + s) : g.createLinearGradient(i * s, 0, i * s + s, 0);
    gr.addColorStop(0, '#121418'); gr.addColorStop(0.5, '#3b3f48'); gr.addColorStop(1, '#121418');
    g.fillStyle = gr;
    g.fillRect(i * s, j * s, s, s);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.repeat.set(28, 28);
  ALL.push(t);
  return t;
}

// (the window strips' own dice)
function rand(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
function windowTex() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, 512, 64);
  const r = rand(77);
  for (let x = 0; x < 512; x += 16) {
    const on = r();
    if (on < 0.18) continue;
    const warm = on > 0.85 ? '#9fe6ff' : on > 0.4 ? '#ffd9a0' : '#ffb766';
    g.fillStyle = warm;
    g.globalAlpha = 0.55 + r() * 0.45;
    g.fillRect(x + 3, 0, 10, 64);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.repeat.set(4, 1);
  ALL.push(t);
  return t;
}

// ---------------------------------------------------------------- build
const T = {
  hull: tex(null, true), hullOrm: tex(null, false), hullN: tex(null, false),
  paint: tex(null, true), paintOrm: tex(null, false), paintN: tex(null, false),
  light: tex(null, true), lightOrm: tex(null, false), lightN: tex(null, false),
  flake: tex(null, false), foilN: tex(null, false), rockN: tex(null, false),
};
T.flake.repeat.set(60, 60);
export const materialsReady = bootJob({}).then((out) => { for (const k in out) { T[k].image.data = out[k]; T[k].needsUpdate = true; } });
const hullTex = { map: T.hull, orm: T.hullOrm }, paintTex = { map: T.paint, orm: T.paintOrm }, lightTex = { map: T.light, orm: T.lightOrm };
const { hullN, paintN, lightN, flake, foilN } = T;
export const ROCK_NORMAL = T.rockN;

// Replacement for <emissivemap_fragment> on the NEXORION suit (player mech and flight suit). Its glow is painted cyan
// into its colour texture (the trim lines) and its emissive texture (the crystals). Both become one mask (cyan-ness of
// the colour, brightness of the emissive), the colour under it goes black, and the material's emissive colour lights
// it, so the livery's light colour picks the hue.
export const SUIT_GLOW = `float glowMask = smoothstep( 0.06, 0.3, min( diffuseColor.g, diffuseColor.b ) - diffuseColor.r ) * 0.8;
#ifdef USE_EMISSIVEMAP
  vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
  glowMask = max( glowMask, smoothstep( 0.04, 0.6, dot( emissiveColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) ) );
#endif
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.03 ), min( 1.0, glowMask * 1.25 ) );
  totalEmissiveRadiance *= vec3( glowMask );`;

const std = (o) => new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1, ...o });
const metalMat = (color, metal, maps, n, nScale = 0.7) => std({
  color, metalness: metal, map: maps.map, roughnessMap: maps.orm, metalnessMap: maps.orm,
  normalMap: n, normalScale: new THREE.Vector2(nScale, nScale),
});
const emissive = (hex, k) => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: hex, emissiveIntensity: k, roughness: 0.6, metalness: 0 });

export const PBR = {
  hull: metalMat(0x6a6e76, 0.85, hullTex, hullN),
  hullLight: metalMat(0xc4c4bf, 1, lightTex, lightN, 0.5),
  hullDark: metalMat(0x2c2e33, 0.9, hullTex, hullN, 0.5),
  accent: metalMat(0xd9611a, 1, paintTex, paintN, 0.5),
  yellow: metalMat(0xd9a01c, 1, paintTex, paintN, 0.5),
  paintRed: metalMat(0x8a2416, 1, paintTex, paintN, 0.5),
  paintBlue: metalMat(0x1f4a82, 1, paintTex, paintN, 0.5),
  paintOlive: metalMat(0x5d6328, 1, paintTex, paintN, 0.5),
  paintTeal: metalMat(0x18706c, 1, paintTex, paintN, 0.5),
  paintWhite: metalMat(0xc9c9c2, 1, paintTex, paintN, 0.5),
  // Vesper exosuit, finished like a supercar: pearlescent paint (metallic flake under a glass-smooth
  // clearcoat, with a colour shift at grazing angles), candy-blue accents, gloss carbon-fibre tub,
  // polished chrome rings, gold sun visor, lamps
  pearl: new THREE.MeshPhysicalMaterial({ color: 0xe9edf2, metalness: 0.3, roughness: 0.32, normalMap: flake, normalScale: new THREE.Vector2(0.22, 0.22),
    clearcoat: 1, clearcoatRoughness: 0.03, iridescence: 0.4, iridescenceIOR: 1.5, iridescenceThicknessRange: [180, 520], envMapIntensity: 2.2 }),
  candy: new THREE.MeshPhysicalMaterial({ color: 0x0b2f6e, metalness: 0.75, roughness: 0.34, normalMap: flake, normalScale: new THREE.Vector2(0.3, 0.3),
    clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 2.2 }),
  carbon: new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: carbonTex(), metalness: 0.25, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.8 }),
  chrome: std({ color: 0xdfe3e8, metalness: 1, roughness: 0.08, envMapIntensity: 2.6 }),
  visor: new THREE.MeshPhysicalMaterial({ color: 0xd8a24a, metalness: 1, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 2 }),
  lamp: emissive(0xfff2dc, 1.6),
  foil: std({ color: 0xd9a54a, metalness: 1, roughness: 0.32, normalMap: foilN, normalScale: new THREE.Vector2(1, 1) }),
  solar: std({ color: 0xffffff, map: solarTex(), metalness: 0.6, roughness: 0.28 }),
  glass: std({ color: 0x0a1016, metalness: 1, roughness: 0.04, emissive: 0xff9a40, emissiveIntensity: 0.12 }),
  window: new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: windowTex(), emissiveIntensity: 2.2 }),
  cyan: emissive(0x00e5ff, 2.2),
  magenta: emissive(0xff1aa8, 2.2),
  amber: emissive(0xff8a10, 2.4),
  red: emissive(0xff1020, 4),
  green: emissive(0x10ff60, 4),
  engine: emissive(0x2f7dff, 0.75),
  engineHot: emissive(0x6fc4ff, 1.4),
};
for (const k in PBR) PBR[k].name = k;
PBR.hull.envMapIntensity = PBR.hullDark.envMapIntensity = 1.4;

// Swap glTF materials (matched by name) for the shared textured set.
export function upgrade(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    const swap = (m) => PBR[m.name.replace(/\.\d+$/, '')] || m;
    o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
  });
  return root;
}

export function setAnisotropy(n) {
  for (const t of ALL) { t.anisotropy = n; t.needsUpdate = true; }
}
