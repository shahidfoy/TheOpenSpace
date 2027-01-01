import * as THREE from 'three';
import { mats } from './kit.js';

// Procedural models for Eden: the Garden's plants (one per `look` in data/flora.js), the Collection's pieces (one
// per `look` in data/collectibles.js) and the furniture. Each returns a Group standing on y = 0.

const rngOf = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const std = (o) => new THREE.MeshStandardMaterial(o);
const glow = (hex, k = 1.8) => std({ color: new THREE.Color(hex).multiplyScalar(0.25), emissive: hex, emissiveIntensity: k, roughness: 0.4 });
const mesh = (g, geo, mat, x = 0, y = 0, z = 0, sh = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = sh; m.receiveShadow = true; g.add(m); return m; };

// ---------------------------------------------------------------- plants (about 1 m tall when grown)
const LEAF = std({ color: 0x2f7a3a, roughness: 0.7, side: THREE.DoubleSide });
const STEM = std({ color: 0x3c5a2a, roughness: 0.8 });
// a curved stem from the ground to `tip`
function stem(g, tip, r = 0.012, mat = STEM) {
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(tip.x * 0.2, tip.y * 0.6, tip.z * 0.2), tip);
  return mesh(g, new THREE.TubeGeometry(curve, 8, r, 5, false), mat, 0, 0, 0, false);
}
function leaves(g, n, len, rnd, mat = LEAF) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd() * 0.5;
    const l = mesh(g, new THREE.SphereGeometry(1, 8, 4), mat, Math.cos(a) * len * 0.45, 0.05, Math.sin(a) * len * 0.45, false);
    l.scale.set(len * 0.5, 0.02, len * 0.14); l.rotation.y = -a; l.rotation.z = 0.25;
  }
}
export function plantModel(look, color, seedN = 1) {
  const g = new THREE.Group(), rnd = rngOf(seedN * 977 + 13), col = new THREE.Color(color);
  if (look === 'bulb') {
    leaves(g, 6, 0.7, rnd);
    const bulb = glow(col, 2.2);
    for (let i = 0; i < 5; i++) {
      const a = rnd() * 6.28, r = 0.1 + rnd() * 0.25, tip = new THREE.Vector3(Math.cos(a) * r, 0.55 + rnd() * 0.45, Math.sin(a) * r);
      stem(g, tip);
      const b = mesh(g, new THREE.SphereGeometry(0.07 + rnd() * 0.04, 12, 8), bulb, tip.x, tip.y, tip.z, false);
      b.scale.y = 1.3;
    }
  } else if (look === 'blossom') {
    const bark = std({ color: 0x4a3426, roughness: 0.9 });
    mesh(g, new THREE.CylinderGeometry(0.035, 0.06, 0.6, 7), bark, 0, 0.3, 0);
    const pet = std({ color: col, roughness: 0.6, emissive: col, emissiveIntensity: 0.15 });
    for (let i = 0; i < 7; i++) {
      const a = rnd() * 6.28, r = rnd() * 0.32;
      const c = mesh(g, new THREE.IcosahedronGeometry(0.16 + rnd() * 0.1, 0), pet, Math.cos(a) * r, 0.62 + rnd() * 0.38, Math.sin(a) * r);
      c.rotation.set(rnd() * 3, rnd() * 3, 0);
    }
  } else if (look === 'fern') {
    const fr = std({ color: col.clone().multiplyScalar(0.7), roughness: 0.75, side: THREE.DoubleSide });
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * 6.28 + rnd() * 0.3, f = new THREE.Group();
      const blade = mesh(f, new THREE.ConeGeometry(0.06, 0.9, 4, 1, true), fr, 0, 0.45, 0, false);
      blade.scale.z = 0.15;
      f.rotation.set(0, -a, 0.55 + rnd() * 0.35, 'YXZ');
      g.add(f);
    }
  } else if (look === 'orchid') {
    leaves(g, 4, 0.5, rnd, std({ color: 0x2f6a34, roughness: 0.5, side: THREE.DoubleSide }));
    const pet = std({ color: col, roughness: 0.45, emissive: col, emissiveIntensity: 0.25 });
    const tip = new THREE.Vector3(0.15, 0.9, 0);
    stem(g, tip, 0.01);
    for (let k = 0; k < 4; k++) {
      const p = new THREE.Vector3(0.04 + k * 0.035, 0.55 + k * 0.1, 0);
      for (let j = 0; j < 5; j++) {
        const a = (j / 5) * 6.28, pt = mesh(g, new THREE.SphereGeometry(0.05, 8, 6), pet, p.x + Math.cos(a) * 0.045, p.y + Math.sin(a) * 0.045, p.z + 0.03, false);
        pt.scale.set(1, 0.6, 0.25);
      }
    }
  } else { // crystal
    const cm = std({ color: col, emissive: col, emissiveIntensity: 1.2, roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.9 });
    leaves(g, 5, 0.45, rnd, std({ color: 0x1f3a2a, roughness: 0.6, side: THREE.DoubleSide }));
    for (let i = 0; i < 6; i++) {
      const h = 0.35 + rnd() * 0.6, c = new THREE.Group();
      mesh(c, new THREE.CylinderGeometry(0.05, 0.06, h, 6), cm, 0, h / 2, 0, false);
      mesh(c, new THREE.ConeGeometry(0.05, 0.12, 6), cm, 0, h + 0.06, 0, false);
      c.rotation.set((rnd() - 0.5) * 0.7, rnd() * 3, (rnd() - 0.5) * 0.7);
      c.position.set((rnd() - 0.5) * 0.15, 0, (rnd() - 0.5) * 0.15);
      g.add(c);
    }
  }
  return g;
}

// ---------------------------------------------------------------- collectibles (about 0.5 m)
export function itemModel(c) {
  const g = new THREE.Group(), col = new THREE.Color(c.color), rnd = rngOf(c.id.length * 131 + c.id.charCodeAt(0));
  const mat = std({ color: col, roughness: 0.6, metalness: 0.1 });
  const shiny = std({ color: col, roughness: 0.2, metalness: 0.9 });
  const lit = std({ color: col, emissive: col, emissiveIntensity: 0.9, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.92 });
  switch (c.look) {
    case 'crystal':
      for (let i = 0; i < 7; i++) {
        const h = 0.18 + rnd() * 0.3, k = new THREE.Group();
        mesh(k, new THREE.CylinderGeometry(0.035, 0.045, h, 6), lit, 0, h / 2, 0, false);
        mesh(k, new THREE.ConeGeometry(0.035, 0.08, 6), lit, 0, h + 0.04, 0, false);
        k.rotation.set((rnd() - 0.5) * 1.1, rnd() * 3, (rnd() - 0.5) * 1.1); g.add(k);
      }
      mesh(g, new THREE.DodecahedronGeometry(0.09, 0), std({ color: 0x3a3a40, roughness: 0.9 }), 0, 0.04, 0, false).scale.y = 0.5;
      break;
    case 'geode': {
      const shell = mesh(g, new THREE.SphereGeometry(0.17, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), std({ color: 0x6b5d50, roughness: 0.95, side: THREE.DoubleSide }), 0, 0.17, 0, false);
      shell.rotation.x = -1.1;
      for (let i = 0; i < 10; i++) mesh(g, new THREE.ConeGeometry(0.025, 0.08, 5), lit, (rnd() - 0.5) * 0.18, 0.12 + rnd() * 0.12, 0.02 + rnd() * 0.08, false).rotation.set(1.2 + rnd(), rnd() * 3, 0);
      break;
    }
    case 'rock': {
      const geo = new THREE.IcosahedronGeometry(0.17, 2), p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) { const k = 0.8 + rnd() * 0.35; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.8, p.getZ(i) * k); }
      geo.computeVertexNormals();
      mesh(g, geo, std({ color: col, roughness: 0.85, metalness: 0.35, flatShading: true }), 0, 0.15, 0, false);
      break;
    }
    case 'fossil': {
      // an ammonite: a flattening spiral of ribbed chambers
      const bone = std({ color: col, roughness: 0.8 });
      for (let i = 0; i < 26; i++) {
        const a = i * 0.42, r = 0.025 + i * 0.0068, s = 0.018 + i * 0.0021;
        const k = mesh(g, new THREE.TorusGeometry(s, s * 0.4, 5, 10), bone, Math.cos(a) * r, 0.2 + Math.sin(a) * r, 0, false);
        k.rotation.set(0, Math.PI / 2, a);
      }
      mesh(g, new THREE.BoxGeometry(0.4, 0.06, 0.2), std({ color: 0x4a4038, roughness: 0.95 }), 0, 0.03, 0, false);
      break;
    }
    case 'skull': {
      const bone = std({ color: col, roughness: 0.75 });
      const cr = mesh(g, new THREE.SphereGeometry(0.11, 14, 10), bone, -0.05, 0.16, 0, false); cr.scale.set(1.2, 0.85, 0.85);
      const sn = mesh(g, new THREE.ConeGeometry(0.06, 0.26, 8), bone, 0.14, 0.13, 0, false); sn.rotation.z = -Math.PI / 2; sn.scale.z = 0.7;
      const jaw = mesh(g, new THREE.BoxGeometry(0.28, 0.025, 0.08), bone, 0.08, 0.06, 0, false); jaw.rotation.z = -0.15;
      for (const z of [-0.05, 0.05]) mesh(g, new THREE.SphereGeometry(0.03, 8, 6), std({ color: 0x111111 }), 0.02, 0.18, z, false);
      for (let i = 0; i < 7; i++) mesh(g, new THREE.ConeGeometry(0.008, 0.035, 4), bone, 0.02 + i * 0.03, 0.085, 0.03, false).rotation.x = Math.PI;
      break;
    }
    case 'relic':
      mesh(g, new THREE.TorusKnotGeometry(0.1, 0.025, 80, 8, 2, 3), c.cat === 'artifact' && c.id === 'neon-kanji' ? lit : shiny, 0, 0.2, 0, false);
      mesh(g, new THREE.CylinderGeometry(0.06, 0.08, 0.06, 16), std({ color: 0x1a1d24, metalness: 0.8, roughness: 0.3 }), 0, 0.03, 0, false);
      break;
    case 'device': {
      const body = std({ color: 0x2a2f3a, metalness: 0.8, roughness: 0.35 });
      mesh(g, new THREE.BoxGeometry(0.26, 0.12, 0.16), body, 0, 0.08, 0, false);
      mesh(g, new THREE.CylinderGeometry(0.04, 0.04, 0.2, 12), shiny, 0, 0.2, 0, false);
      mesh(g, new THREE.SphereGeometry(0.035, 12, 8), lit, 0, 0.32, 0, false);
      mesh(g, new THREE.BoxGeometry(0.2, 0.02, 0.005), lit, 0, 0.09, 0.082, false);
      break;
    }
    case 'orb':
      if (c.cat === 'artifact') { const coin = mesh(g, new THREE.CylinderGeometry(0.12, 0.12, 0.02, 32), shiny, 0, 0.2, 0, false); coin.rotation.x = Math.PI / 2; }
      else mesh(g, new THREE.SphereGeometry(0.13, 24, 16), lit, 0, 0.2, 0, false);
      mesh(g, new THREE.CylinderGeometry(0.05, 0.07, 0.07, 16), std({ color: 0x1a1d24, metalness: 0.8, roughness: 0.3 }), 0, 0.035, 0, false);
      break;
    case 'tile': {
      const t = mesh(g, new THREE.BoxGeometry(0.3, 0.03, 0.22), mat, 0, 0.18, 0, false); t.rotation.x = -1.0;
      mesh(g, new THREE.BoxGeometry(0.04, 0.2, 0.04), std({ color: 0x1a1d24 }), 0, 0.08, -0.04, false);
      break;
    }
    case 'flower': {
      const frame = mesh(g, new THREE.BoxGeometry(0.3, 0.38, 0.03), mats().glass, 0, 0.22, 0, false); frame.castShadow = false;
      const p = plantModel(c.color === '#ff9ccf' ? 'blossom' : 'bulb', c.color, 3); p.scale.setScalar(0.3); p.position.set(0, 0.06, 0.02); g.add(p);
      mesh(g, new THREE.BoxGeometry(0.34, 0.03, 0.07), std({ color: 0x3a2a1c, roughness: 0.6 }), 0, 0.015, 0, false);
      break;
    }
    case 'jar':
      mesh(g, new THREE.CylinderGeometry(0.1, 0.1, 0.3, 20, 1, true), mats().glass, 0, 0.18, 0, false).castShadow = false;
      for (const y of [0.03, 0.34]) mesh(g, new THREE.CylinderGeometry(0.11, 0.11, 0.04, 20), shiny, 0, y, 0, false);
      mesh(g, new THREE.SphereGeometry(0.045, 14, 10), lit, 0, 0.18, 0, false).scale.y = 1.4;
      break;
  }
  return g;
}

// ---------------------------------------------------------------- furniture
export const SOFA_FRONT = 0.42; // (its cushions' front edge, from its middle)
export function sofa(w = 3, color = 0xd9d3c8) {
  const K = mats(), g = new THREE.Group(), f = std({ color, roughness: 0.95 });
  mesh(g, new THREE.BoxGeometry(w, 0.42, 0.86), f, 0, 0.21, -0.045); // (the cushions reach a little past it, so there is room for your calves)
  mesh(g, new THREE.BoxGeometry(w, 0.55, 0.25), f, 0, 0.7, -0.38);
  for (const s of [-1, 1]) mesh(g, new THREE.BoxGeometry(0.25, 0.35, 0.95), f, s * (w / 2 - 0.12), 0.55, 0);
  for (let i = 0; i < Math.round(w / 0.9); i++) mesh(g, new THREE.BoxGeometry(w / Math.round(w / 0.9) - 0.06, 0.14, 0.7), f, -w / 2 + (i + 0.5) * (w / Math.round(w / 0.9)), 0.49, SOFA_FRONT - 0.35);
  // (and as many at your back)
  for (let i = 0, n = Math.round(w / 0.9), W = w - 0.5; i < n; i++) mesh(g, new THREE.BoxGeometry(W / n - 0.03, 0.38, 0.2), f, -W / 2 + (i + 0.5) * (W / n), 0.74, -0.165).rotation.x = -0.08;
  mesh(g, new THREE.BoxGeometry(w + 0.1, 0.06, 1), K.trim, 0, 0.03, 0);
  return g;
}
export function bed(color = 0x2c3242) {
  const K = mats(), g = new THREE.Group();
  mesh(g, new THREE.BoxGeometry(2.3, 0.35, 2.3), K.wood, 0, 0.175, 0);
  mesh(g, new THREE.BoxGeometry(2.2, 0.25, 2.1), std({ color: 0xeeeae2, roughness: 0.95 }), 0, 0.47, 0.05);
  mesh(g, new THREE.BoxGeometry(2.22, 0.08, 1.3), std({ color, roughness: 0.95 }), 0, 0.62, 0.45);
  for (const x of [-0.55, 0.55]) mesh(g, new THREE.BoxGeometry(0.8, 0.16, 0.42), std({ color: 0xf4f1ea, roughness: 0.95 }), x, 0.66, -0.75);
  mesh(g, new THREE.BoxGeometry(2.5, 1.3, 0.12), K.wood, 0, 0.65, -1.18);
  return g;
}
export function table(w, d, h = 0.45, top) {
  const K = mats(), g = new THREE.Group();
  mesh(g, new THREE.BoxGeometry(w, 0.05, d), top || K.wood, 0, h, 0);
  mesh(g, new THREE.CylinderGeometry(0.06, 0.18, h, 12), K.chrome, 0, h / 2, 0);
  return g;
}
export function lamp(color = 0xffd9a0) {
  const K = mats(), g = new THREE.Group();
  mesh(g, new THREE.CylinderGeometry(0.15, 0.2, 0.04, 16), K.trim, 0, 0.02, 0);
  mesh(g, new THREE.CylinderGeometry(0.015, 0.015, 1.5, 8), K.chrome, 0, 0.77, 0);
  mesh(g, new THREE.CylinderGeometry(0.18, 0.25, 0.3, 20, 1, true), glow(color, 1.4), 0, 1.55, 0, false);
  return g;
}
// a console desk with a sloped, lit screen (screen material passed in)
export function consoleDesk(screenMat, w = 1.6) {
  const K = mats(), g = new THREE.Group();
  mesh(g, new THREE.BoxGeometry(w, 0.8, 0.7), K.trim, 0, 0.4, 0);
  mesh(g, new THREE.BoxGeometry(w + 0.04, 0.04, 0.74), K.chrome, 0, 0.8, 0);
  const s = mesh(g, new THREE.PlaneGeometry(w - 0.12, 0.55), screenMat, 0, 1.08, -0.12, false);
  s.rotation.x = -0.35;
  mesh(g, new THREE.BoxGeometry(w - 0.04, 0.62, 0.05), K.dark, 0, 1.07, -0.16).rotation.x = -0.35;
  return g;
}
// an articulated robot arm (hangar): its joints are returned for animation
export function robotArm(accent = 0xffb040) {
  const K = mats(), g = new THREE.Group(), paint = std({ color: 0xe8e4da, roughness: 0.45, metalness: 0.3 });
  const stripe = std({ color: accent, roughness: 0.5 });
  mesh(g, new THREE.CylinderGeometry(0.7, 0.9, 0.5, 20), K.trim, 0, 0.25, 0);
  const yaw = new THREE.Group(); yaw.position.y = 0.5; g.add(yaw);
  mesh(yaw, new THREE.CylinderGeometry(0.5, 0.55, 0.8, 16), paint, 0, 0.4, 0);
  const sh = new THREE.Group(); sh.position.y = 0.9; yaw.add(sh);
  mesh(sh, new THREE.SphereGeometry(0.42, 16, 12), K.trim, 0, 0, 0);
  mesh(sh, new THREE.BoxGeometry(0.45, 3.2, 0.5), paint, 0, 1.6, 0);
  mesh(sh, new THREE.BoxGeometry(0.47, 0.5, 0.52), stripe, 0, 2.2, 0);
  const el = new THREE.Group(); el.position.y = 3.2; sh.add(el);
  mesh(el, new THREE.SphereGeometry(0.32, 14, 10), K.trim, 0, 0, 0);
  mesh(el, new THREE.BoxGeometry(0.34, 2.6, 0.36), paint, 0, 1.3, 0);
  const wr = new THREE.Group(); wr.position.y = 2.6; el.add(wr);
  mesh(wr, new THREE.CylinderGeometry(0.2, 0.2, 0.4, 12), K.trim, 0, 0.1, 0);
  mesh(wr, new THREE.SphereGeometry(0.09, 10, 8), glow(0x58e4ff, 2.5), 0, 0.38, 0, false);
  for (const s of [-1, 1]) mesh(wr, new THREE.BoxGeometry(0.06, 0.4, 0.14), K.chrome, s * 0.14, 0.45, 0);
  return { group: g, yaw, sh, el, wr };
}
// a planter box with soil on top (w × d, h tall), its rim in `rim`
export function planterGeo(w, d, h) { return new THREE.BoxGeometry(w, h, d); }
