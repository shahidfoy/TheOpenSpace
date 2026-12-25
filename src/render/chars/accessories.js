import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// Accessories for the wardrobe, modelled here in code (so there's nothing to license) and fitted to whichever head
// and chest wear them. Each is built in an anchor's frame: the bone's pivot, +Z forward, +Y up, in metres.
//   head fit: { face: Box3, hair: Box3, eyeY, halfW (half the face's width at the eyes), frontZ, hairTop }
//   chest fit: { back, front (the chest's surface, behind and before the pivot), shoulderY }
export const ACCESSORIES = {
  head: [['cap', 'Cap'], ['beanie', 'Beanie'], ['phones', 'Headphones'], ['cat', 'Cat ears']],
  face: [['glasses', 'Glasses'], ['shades', 'Shades']],
  ears: [['hoops', 'Hoops'], ['studs', 'Studs']],
  back: [['pack', 'Backpack']],
};
const DEFAULT = { cap: '#1e1e24', beanie: '#c41e3a', phones: '#f2f2f4', cat: '#1e1e24', glasses: '#2a2a30', shades: '#1a1a1f', hoops: '#e6b24a', studs: '#e6e9ef', pack: '#3a3f4a' };

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
// a rod between two points
function rod(a, b, r, mat) {
  const len = _a.copy(b).sub(a).length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 6), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(_up, _b.copy(_a).normalize());
  return m;
}

// A phone, for the glance at it while standing about (chars/stances.js): in the hand's frame, +Y toward the fingertips, the
// screen on +Z. The screen gives its own light, held well under the glow
export function makePhone() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.146, 0.009, 2, 0.004), new THREE.MeshStandardMaterial({ color: 0x17151c, roughness: 0.5 }));
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.062, 0.134), new THREE.MeshBasicMaterial({ color: 0x9fb4c8 }));
  screen.position.z = 0.0052;
  g.add(body, screen);
  g.traverse((o) => { o.frustumCulled = false; });
  g.userData.dispose = () => { for (const m of [body, screen]) { m.geometry.dispose(); m.material.dispose(); } };
  return g;
}

export function buildAccessories(acc, col, fit) {
  const mats = [];
  const toon = (hex) => { const m = new THREE.MeshToonMaterial({ color: col || hex }); mats.push(m); return m; };
  const metal = (hex) => { const m = new THREE.MeshStandardMaterial({ color: col || hex, metalness: 0.85, roughness: 0.3 }); mats.push(m); return m; };
  const out = { head: [], chest: [], dispose: () => mats.forEach((m) => m.dispose()) };
  const H = fit.head, C = fit.chest;
  const w = H.halfW, cz = H.frontZ - w * 1.0;            // anime heads are about as deep as they are wide
  const put = (list, o) => { o.traverse((x) => { if (x.isMesh) { x.castShadow = true; x.frustumCulled = false; } }); list.push(o); };

  // ---- on the head ----
  const crown = (r, top, mat, span = 0.5, sy = 0.88) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 14, 0, Math.PI * 2, 0, Math.PI * span), mat);
    m.scale.y = sy;
    m.position.set(0, top - r * sy, cz + 0.004);
    return m;
  };
  if (acc.head === 'cap') {
    const g = new THREE.Group(), mat = toon(DEFAULT.cap), r = w * 1.2;
    const c = crown(r, H.hairTop + 0.01, mat);
    // the bill: a half disc whose back edge tucks inside the crown, so it only sticks out in front
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.8, r * 0.8, 0.008, 24, 1, false, -Math.PI / 2, Math.PI), mat);
    brim.scale.z = 1.06; brim.position.set(0, c.position.y + 0.004, cz + r * 0.45); brim.rotation.x = 0.14;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.008, 10, 8), mat);
    knob.position.set(0, H.hairTop + 0.012, cz + 0.004);
    g.add(c, brim, knob); put(out.head, g);
  } else if (acc.head === 'beanie') {
    const g = new THREE.Group(), mat = toon(DEFAULT.beanie), r = w * 1.24;
    const c = crown(r, H.hairTop + 0.022, mat, 0.52, 1.0);
    const band = new THREE.Mesh(new THREE.TorusGeometry(r * 1.0, 0.016, 8, 32), mat);
    band.rotation.x = Math.PI / 2; band.position.copy(c.position).setY(c.position.y + 0.008);
    const pom = new THREE.Mesh(new THREE.IcosahedronGeometry(0.026, 1), mat);
    pom.position.set(0, H.hairTop + 0.04, cz);
    g.add(c, band, pom); put(out.head, g);
  } else if (acc.head === 'phones') {
    const g = new THREE.Group(), mat = toon(DEFAULT.phones), pad = toon('#1e1e24');
    const y0 = H.eyeY - 0.01, sx = w * 1.16, R = Math.max(sx, H.hairTop + 0.016 - y0);
    const band = new THREE.Mesh(new THREE.TorusGeometry(R, 0.009, 8, 40, Math.PI), mat);
    band.scale.x = sx / R; band.position.set(0, y0, cz);
    g.add(band);
    for (const s of [-1, 1]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.024, 20), mat);
      cup.rotation.z = Math.PI / 2; cup.position.set(s * (sx + 0.004), y0, cz);
      const cush = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.008, 6, 20), pad);
      cush.rotation.y = Math.PI / 2; cush.position.set(s * (sx - 0.01), y0, cz);
      g.add(cup, cush);
    }
    put(out.head, g);
  } else if (acc.head === 'cat') {
    const g = new THREE.Group(), mat = toon(DEFAULT.cat), inner = toon('#ff9ec4');
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.075, 3), mat);
      e.position.set(s * w * 0.58, H.hairTop - 0.008, cz + 0.01); e.rotation.set(0, Math.PI / 6, -s * 0.38);
      const i = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.05, 3), inner);
      i.position.set(0, -0.008, 0.012); e.add(i);
      g.add(e);
    }
    put(out.head, g);
  }

  // ---- on the face ----
  if (acc.face === 'glasses' || acc.face === 'shades') {
    const g = new THREE.Group(), frame = toon(DEFAULT[acc.face]);
    const lr = w * (acc.face === 'shades' ? 0.29 : 0.26), lx = w * 0.4, y = H.eyeY + 0.002, z = H.frontZ + 0.012;
    for (const s of [-1, 1]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(lr, 0.0032, 6, 32), frame);
      rim.position.set(s * lx, y, z);
      if (acc.face === 'shades') rim.scale.y = 0.8;
      g.add(rim);
      if (acc.face === 'shades') {
        const lens = new THREE.Mesh(new THREE.CircleGeometry(lr * 0.98, 28), new THREE.MeshStandardMaterial({ color: 0x101014, metalness: 0.6, roughness: 0.12, transparent: true, opacity: 0.86 }));
        mats.push(lens.material);
        lens.position.copy(rim.position); lens.scale.y = 0.8;
        g.add(lens);
      }
      // the arm, back to the ear
      g.add(rod(new THREE.Vector3(s * (lx + lr), y, z - 0.002), new THREE.Vector3(s * w * 1.0, y + 0.004, cz + w * 0.15), 0.0028, frame));
    }
    g.add(rod(new THREE.Vector3(-(lx - lr), y + lr * 0.15, z), new THREE.Vector3(lx - lr, y + lr * 0.15, z), 0.003, frame));
    put(out.head, g);
  }

  // ---- in the ears ----
  if (acc.ears) {
    const g = new THREE.Group(), mat = metal(DEFAULT[acc.ears]);
    const y = H.eyeY - w * 0.42, z = cz + w * 0.12;
    for (const s of [-1, 1]) {
      const m = acc.ears === 'hoops'
        ? new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0022, 6, 24), mat)
        : new THREE.Mesh(new THREE.SphereGeometry(0.0045, 10, 8), mat);
      m.position.set(s * w * 0.99, acc.ears === 'hoops' ? y - 0.012 : y, z);
      m.rotation.y = Math.PI / 2;
      g.add(m);
    }
    put(out.head, g);
  }

  // ---- on the back ----
  if (acc.back === 'pack') {
    const g = new THREE.Group(), mat = toon(DEFAULT.pack), trim = toon('#1e1e24');
    const D = 0.11, Hh = 0.32, W = 0.25;
    const body = new THREE.Mesh(new RoundedBoxGeometry(W, Hh, D, 3, 0.03), mat);
    body.position.set(0, -0.05, C.back - D / 2 + 0.008);
    const pocket = new THREE.Mesh(new RoundedBoxGeometry(W * 0.7, Hh * 0.38, 0.04, 2, 0.015), mat);
    pocket.position.set(0, -0.12, C.back - D + 0.004);
    const zip = new THREE.Mesh(new THREE.BoxGeometry(W * 0.62, 0.006, 0.006), trim);
    zip.position.set(0, -0.12 + Hh * 0.19 - 0.004, C.back - D - 0.016);
    g.add(body, pocket, zip);
    // straps over the shoulders, from the pack's top to the chest
    const rs = (C.front - C.back) / 2 + 0.014, cy = C.shoulderY + 0.03 - rs;
    for (const s of [-1, 1]) {
      const strap = new THREE.Mesh(new THREE.TorusGeometry(rs, 0.008, 6, 20, Math.PI), trim);
      strap.rotation.y = Math.PI / 2;
      strap.position.set(s * 0.075, cy, (C.front + C.back) / 2);
      g.add(strap);
    }
    put(out.chest, g);
  }
  return out;
}
