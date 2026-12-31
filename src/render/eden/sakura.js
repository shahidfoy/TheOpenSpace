import * as THREE from 'three';
import { lean } from '../lean.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// THE GREAT TREE: a cel-shaded sakura in the anime style. A gnarled, flaring trunk with roots gripping the island;
// limbs that branch three times into twigs; a broad canopy of puffy blossom clouds built from thousands of
// hand-painted flower cards (each card a spray of five-petalled blossoms with a dark rose outline), pale at the top
// and deep pink underneath, with a rim of light; weeping strands of blossom hanging from the lower limbs; paper
// lanterns; a carpet of fallen petals. Everything sways a little in the air from the vents.

const rngOf = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const canvas = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

// a three-step light ramp for the toon shading, and a rim of light on the edge facing away from you
function ramp(steps = [0.42, 0.72, 1]) {
  const d = new Uint8Array(steps.length * 4);
  steps.forEach((v, i) => d.set([v * 255, v * 255, v * 255, 255], i * 4));
  const t = new THREE.DataTexture(d, steps.length, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
  return t;
}
function toon(o, rim = 0xffe0f2, rimK = 0.45, U = null, sway = 0) {
  const m = new THREE.MeshToonMaterial({ gradientMap: ramp(), ...o });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uRim = { value: new THREE.Color(rim) }; sh.uniforms.uRimK = { value: rimK };
    if (U) sh.uniforms.uTime = U.uTime;
    if (sway) {
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 ip = instanceMatrix[3].xyz;
        #else
          vec3 ip = position;
        #endif
        float sw = ${sway.toFixed(3)} * max(0.0, ip.y - 3.0) / 8.0;
        transformed += vec3(sin(uTime * 1.1 + ip.x * 0.6 + ip.y * 0.3), sin(uTime * 1.7 + ip.z) * 0.3, cos(uTime * 0.9 + ip.z * 0.5)) * sw;`);
    }
    sh.fragmentShader = 'uniform vec3 uRim; uniform float uRimK;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
      float rimF = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));
      gl_FragColor.rgb += uRim * smoothstep(0.55, 0.95, rimF) * uRimK;`);
  };
  return m;
}

// the bark: dark warm brown with paler streaks along the grain and horizontal lenticels (sakura bark has them)
function barkTex() {
  const w = 256, h = 512, c = canvas(w, h), g = c.getContext('2d'), R = rngOf(77);
  const gr = g.createLinearGradient(0, 0, w, 0);
  gr.addColorStop(0, '#3b2a2e'); gr.addColorStop(0.5, '#5a4044'); gr.addColorStop(1, '#3b2a2e');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 70; i++) { g.strokeStyle = R() < 0.5 ? 'rgba(120,92,96,0.5)' : 'rgba(28,18,22,0.5)'; g.lineWidth = 1 + R() * 3; const x = R() * w; g.beginPath(); g.moveTo(x, 0); for (let y = 0; y <= h; y += 32) g.lineTo(x + Math.sin(y * 0.02 + i) * 6, y); g.stroke(); }
  for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(150,120,122,0.4)'; const x = R() * w, y = R() * h; g.fillRect(x, y, 8 + R() * 18, 2); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}

// a card of blossom: a spray of five-petalled flowers with notched petals, a white heart and pink stamens, a dark
// rose outline (the painted line of the style), on transparency
function blossomTex() {
  const n = 512, c = canvas(n), g = c.getContext('2d'), R = rngOf(31);
  const flower = (x, y, r, rot, tone) => {
    g.save(); g.translate(x, y); g.rotate(rot);
    for (let k = 0; k < 5; k++) {
      g.save(); g.rotate((k / 5) * Math.PI * 2);
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(-r * 0.55, -r * 0.25, -r * 0.6, -r * 0.95, -r * 0.16, -r);
      g.lineTo(0, -r * 0.84); g.lineTo(r * 0.16, -r);
      g.bezierCurveTo(r * 0.6, -r * 0.95, r * 0.55, -r * 0.25, 0, 0);
      const pg = g.createLinearGradient(0, 0, 0, -r);
      pg.addColorStop(0, `hsl(335,${70 + tone * 10}%,${72 - tone * 8}%)`); pg.addColorStop(0.45, `hsl(340,80%,${88 - tone * 6}%)`); pg.addColorStop(1, '#fff6fb');
      g.fillStyle = pg; g.fill();
      g.lineWidth = Math.max(1.2, r * 0.07); g.strokeStyle = 'rgba(176,58,110,0.85)'; g.stroke();
      g.restore();
    }
    g.fillStyle = '#fff3c4'; g.beginPath(); g.arc(0, 0, r * 0.16, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(214,70,120,0.9)'; g.lineWidth = Math.max(1, r * 0.04);
    for (let k = 0; k < 9; k++) { const a = (k / 9) * Math.PI * 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * r * 0.32, Math.sin(a) * r * 0.32); g.stroke(); g.fillStyle = '#ffd36e'; g.fillRect(Math.cos(a) * r * 0.32 - 1.5, Math.sin(a) * r * 0.32 - 1.5, 3, 3); }
    g.restore();
  };
  // buds and a few fresh leaves under the flowers
  for (let i = 0; i < 6; i++) {
    const x = 80 + R() * 350, y = 80 + R() * 350, a = R() * 6.28;
    g.save(); g.translate(x, y); g.rotate(a);
    g.fillStyle = '#7fcf6a'; g.strokeStyle = 'rgba(40,90,40,0.8)'; g.lineWidth = 2;
    g.beginPath(); g.ellipse(0, 0, 14, 34, 0, 0, Math.PI * 2); g.fill(); g.stroke(); g.restore();
  }
  const spots = [];
  for (let i = 0; i < 26; i++) {
    let x, y, r, ok = false;
    for (let t = 0; t < 30 && !ok; t++) {
      r = 34 + R() * 40; const a = R() * 6.28, d = R() * (n / 2 - r - 8);
      x = n / 2 + Math.cos(a) * d; y = n / 2 + Math.sin(a) * d;
      ok = spots.every((s) => Math.hypot(s[0] - x, s[1] - y) > (s[2] + r) * 0.62);
    }
    if (ok) spots.push([x, y, r]);
  }
  spots.sort((a, b) => a[1] - b[1]).forEach(([x, y, r], i) => flower(x, y, r, R() * 6.28, i % 3));
  for (let i = 0; i < 10; i++) { const x = 60 + R() * 390, y = 60 + R() * 390; g.fillStyle = '#e06b9e'; g.strokeStyle = 'rgba(150,40,90,0.9)'; g.lineWidth = 2; g.beginPath(); g.ellipse(x, y, 7, 11, R() * 3, 0, Math.PI * 2); g.fill(); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// a tube that tapers from r0 to r1 along a curve, its surface a little knotted
function taper(curve, r0, r1, seg, radial, R, knot = 0.08) {
  const pos = [], uv = [], idx = [], L = curve.getLength(), fr = curve.computeFrenetFrames(seg, false);
  const ph = R() * 10;
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, p = curve.getPointAt(t), N = fr.normals[i], B = fr.binormals[i];
    const r = THREE.MathUtils.lerp(r0, r1, Math.pow(t, 0.8));
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2, k = 1 + knot * (Math.sin(a * 3 + t * 9 + ph) + 0.6 * Math.sin(a * 5 - t * 13));
      const cx = Math.cos(a) * r * k, cy = Math.sin(a) * r * k;
      pos.push(p.x + N.x * cx + B.x * cy, p.y + N.y * cx + B.y * cy, p.z + N.z * cx + B.z * cy);
      uv.push(j / radial * Math.max(1, Math.round(r * 4)), (t * L) / 2);
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < radial; j++) { const a = i * (radial + 1) + j, b = a + radial + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

export function greatTree(S, x, z) {
  const R = rngOf(20251), g = new THREE.Group(); g.position.set(x, 0.6, z); S.add(g);
  const U = { uTime: { value: 0 } };
  const v3 = (a, b, c) => new THREE.Vector3(a, b, c);
  const geos = [], tips = [], hangs = [];

  // ---- wood: trunk, roots, limbs, branches, twigs
  const branch = (from, dir, len, r0, r1, depth) => {
    const bend = v3((R() - 0.5) * 0.5, (R() - 0.3) * 0.35, (R() - 0.5) * 0.5).multiplyScalar(len);
    const mid = from.clone().addScaledVector(dir, len * 0.5).add(bend.clone().multiplyScalar(0.6));
    const end = from.clone().addScaledVector(dir, len).add(bend.clone().multiplyScalar(0.3));
    if (depth >= 2) end.y -= len * 0.12 * (depth - 1); // (the outer twigs droop with their blossom)
    const curve = new THREE.CatmullRomCurve3([from, from.clone().lerp(mid, 0.5).add(bend.clone().multiplyScalar(0.2)), mid, end]);
    geos.push(taper(curve, r0, r1, depth < 2 ? 18 : 8, depth < 1 ? 14 : depth < 2 ? 10 : 6, R, depth < 2 ? 0.1 : 0.04));
    if (depth >= 3) { tips.push(end); return; }
    const out = end.clone().sub(curve.getPointAt(0.85)).normalize();
    const kids = depth === 0 ? 3 : 2 + (R() < 0.6 ? 1 : 0);
    for (let k = 0; k < kids; k++) {
      const yaw = (k - (kids - 1) / 2) * (0.75 + R() * 0.3) + (R() - 0.5) * 0.3;
      const d = out.clone().applyAxisAngle(v3(0, 1, 0), yaw);
      d.y = depth === 0 ? 0.25 + R() * 0.25 : 0.05 + R() * 0.3; d.normalize();
      branch(end, d, len * (0.55 + R() * 0.15), r1, r1 * 0.45, depth + 1);
    }
    // a side shoot from the middle of a limb, and a weeping strand of blossom hanging from a low branch
    if (depth <= 1) {
      const t = 0.45 + R() * 0.2, p = curve.getPointAt(t), d = out.clone().applyAxisAngle(v3(0, 1, 0), (R() < 0.5 ? -1 : 1) * (1 + R() * 0.4));
      d.y = 0.15 + R() * 0.2; d.normalize();
      branch(p, d, len * 0.5, THREE.MathUtils.lerp(r0, r1, t) * 0.55, r1 * 0.3, depth + 2);
    }
    if (depth >= 1) hangs.push(curve.getPointAt(0.7));
  };
  // the trunk: thick, flared at the foot, leaning a little and twisting as it rises
  const trunkC = new THREE.CatmullRomCurve3([v3(0, -0.2, 0), v3(0.15, 1.4, 0.05), v3(-0.1, 2.8, 0.2), v3(0.25, 4.1, -0.05)]);
  const tg = taper(trunkC, 1.25, 0.72, 24, 20, R, 0.16);
  const tp = tg.attributes.position;
  for (let i = 0; i < tp.count; i++) { const y = tp.getY(i), f = 1 + Math.max(0, 1 - y / 1.4) ** 2 * 0.7; tp.setX(i, tp.getX(i) * f); tp.setZ(i, tp.getZ(i) * f); }
  tg.computeVertexNormals(); geos.push(tg);
  // roots gripping the island and spilling over its edge
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + R() * 0.4, L = 2.4 + R() * 1.6, c = Math.cos(a), s = Math.sin(a);
    const curve = new THREE.CatmullRomCurve3([v3(c * 0.6, 0.9, s * 0.6), v3(c * 1.5, 0.25, s * 1.5), v3(c * (1.5 + L * 0.5), 0.02, s * (1.5 + L * 0.5)), v3(c * (1.4 + L), -0.15, s * (1.4 + L))]);
    geos.push(taper(curve, 0.42, 0.06, 14, 9, R, 0.12));
  }
  // five main limbs from the crown of the trunk, reaching wide (a sakura's canopy is broader than it is tall)
  const top = trunkC.getPointAt(1);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + R() * 0.5, d = v3(Math.cos(a), 0.55 + R() * 0.35, Math.sin(a)).normalize();
    const from = trunkC.getPointAt(0.82 + R() * 0.18);
    branch(from, d, 3.6 + R() * 1.2, 0.58, 0.32, 0);
  }
  // and one leader straight up through the middle
  branch(top, v3(0.1, 1, 0.05).normalize(), 3.2, 0.5, 0.26, 1);
  const wood = new THREE.Mesh(mergeGeometries(geos), toon({ map: barkTex(), color: 0xffffff }, 0xffc0dc, 0.25));
  wood.castShadow = true; wood.receiveShadow = true; g.add(wood);

  // ---- blossom clouds: round every twig tip, a cloud of flower cards facing outwards; a darker core inside
  // each so the canopy reads full, not see-through
  const clouds = [];
  for (const t of tips) clouds.push({ c: t.clone().add(v3(0, 0.2, 0)), r: 0.9 + R() * 0.5, sx: 1.15 + R() * 0.35, sy: 0.65 + R() * 0.2, sz: 1.15 + R() * 0.35, yaw: R() * 6.28 });
  // (and a lump or two beside each: the clouds bulge and run together instead of reading as balls)
  for (const k of clouds.slice()) for (let j = 0; j < 2; j++) { const a = R() * 6.28; clouds.push({ c: k.c.clone().add(v3(Math.cos(a) * k.r * 0.9, (R() - 0.3) * 0.5, Math.sin(a) * k.r * 0.9)), r: k.r * (0.55 + R() * 0.25), sx: 1.1, sy: 0.75, sz: 1.1, yaw: a }); }
  // (merge clouds that sit almost on top of each other into bigger ones: the canopy is a few big masses)
  const cardGeo = new THREE.PlaneGeometry(1, 1);
  const cardMat = toon({ map: blossomTex(), alphaTest: 0.45, side: THREE.DoubleSide, color: 0xffffff }, 0xfff0f8, 0, U, 0.12); // (no rim: a card seen edge-on would flash white)
  const perCloud = lean() ? 46 : 130, broad = lean() ? 1.5 : 1, // (phones: fewer flowers, each broader)
     N = clouds.length * perCloud;
  const cards = new THREE.InstancedMesh(cardGeo, cardMat, N + hangs.length * 14);
  cards.castShadow = true;
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Sv = new THREE.Vector3(), C = new THREE.Color(), up = v3(0, 0, 1);
  let lo = Infinity, hi = -Infinity;
  for (const k of clouds) { lo = Math.min(lo, k.c.y - k.r); hi = Math.max(hi, k.c.y + k.r); }
  let n = 0;
  const card = (p, nrm, sc, tint) => {
    Q.setFromUnitVectors(up, nrm);
    Q.multiply(new THREE.Quaternion().setFromAxisAngle(up, R() * 6.28));
    M.compose(p, Q, Sv.set(sc, sc, sc)); cards.setMatrixAt(n, M);
    cards.setColorAt(n, tint); n++;
  };
  for (const k of clouds) {
    for (let i = 0; i < perCloud; i++) {
      // (more cards on the top and the outside of each cloud, a few deeper inside)
      const u = R() * 2 - 1, a = R() * 6.28, sq = Math.sqrt(1 - u * u);
      const nrm = v3(sq * Math.cos(a), Math.abs(u) * (u > -0.4 ? 1 : -0.6), sq * Math.sin(a)).normalize();
      const d = k.r * (0.7 + R() * 0.32);
      const off = v3(nrm.x * k.sx, nrm.y * k.sy, nrm.z * k.sz).applyAxisAngle(v3(0, 1, 0), k.yaw).multiplyScalar(d);
      const p = k.c.clone().add(off); p.y -= (nrm.y < 0 ? 0.2 : 0) * k.r;
      // colour: deep rose under the canopy and inside, pale blush and near white on top in the light
      const h = (p.y - lo) / Math.max(1, hi - lo), lit = THREE.MathUtils.clamp(h * 0.7 + nrm.y * 0.35 + 0.1, 0, 1);
      C.setHSL(0.94 - lit * 0.02 + (R() - 0.5) * 0.02, 0.6 - lit * 0.3, 0.76 + lit * 0.2);
      card(p, nrm.clone().lerp(v3(0, 1, 0), 0.25).normalize(), (0.5 + R() * 0.4) * broad, C);
    }
  }
  // weeping strands of blossom hanging from the lower limbs
  for (const h of hangs) {
    const L = 1.2 + R() * 1.8;
    for (let i = 0; i < 14; i++) {
      const t = i / 13, p = h.clone().add(v3(Math.sin(t * 3 + h.x) * 0.15, -t * L, Math.cos(t * 2 + h.z) * 0.15));
      C.setHSL(0.93, 0.7, 0.72 + t * 0.1);
      card(p, v3(R() - 0.5, 0.2, R() - 0.5).normalize(), 0.42 - t * 0.18, C);
    }
  }
  cards.count = n;
  cards.instanceMatrix.needsUpdate = true; if (cards.instanceColor) cards.instanceColor.needsUpdate = true;
  g.add(cards);
  // the cores: soft rose blobs filling each cloud
  const coreGeo = lean() ? new THREE.SphereGeometry(1, 11, 8) : new THREE.SphereGeometry(1, 14, 10); // (deep in the blossom: nobody sees how round it is)
  // (the cores wear the same blossom over a solid rose ground: no transparency inside the canopy)
  const cc = canvas(512), cg = cc.getContext('2d'); cg.fillStyle = '#e38aae'; cg.fillRect(0, 0, 512, 512);
  for (const [dx, dy] of [[0, 0], [256, 256], [-256, 256], [256, -256], [-256, -256]]) cg.drawImage(cardMat.map.image, dx, dy);
  const coreTex = new THREE.CanvasTexture(cc); coreTex.colorSpace = THREE.SRGBColorSpace; coreTex.wrapS = coreTex.wrapT = THREE.RepeatWrapping; coreTex.repeat.set(4, 2);
  const cores = new THREE.InstancedMesh(coreGeo, toon({ color: 0xffffff, map: coreTex }, 0xffd0e6, 0, U, 0.12), clouds.length);
  clouds.forEach((k, i) => {
    M.compose(k.c.clone().add(v3(0, -0.1, 0)), Q.setFromAxisAngle(v3(0, 1, 0), k.yaw), Sv.set(k.r * 0.62 * k.sx, k.r * 0.6 * k.sy, k.r * 0.62 * k.sz));
    cores.setMatrixAt(i, M); cores.setColorAt(i, C.setHSL(0.95, 0.5, 0.46 + ((k.c.y - lo) / (hi - lo)) * 0.1));
  });
  cores.castShadow = true; g.add(cores);

  // ---- paper lanterns hanging under the canopy on fine cords
  const lights = [], cordMat = new THREE.MeshBasicMaterial({ color: 0x2a1c20 });
  const lanternGeo = new THREE.SphereGeometry(0.2, 20, 14); lanternGeo.scale(1, 1.25, 1);
  const capGeo = new THREE.CylinderGeometry(0.09, 0.11, 0.06, 16);
  const cap = new THREE.MeshStandardMaterial({ color: 0x2a1c20, metalness: 0.4, roughness: 0.5 });
  for (let i = 0; i < 16; i++) {
    const t = hangs[(i * 7) % hangs.length] || tips[i % tips.length], y = t.y - 1.2 - R() * 1.6;
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, t.y - y, 3), cordMat); cord.position.set(t.x, (t.y + y) / 2, t.z); g.add(cord);
    const warm = i % 4 !== 0;
    const lm = new THREE.MeshStandardMaterial({ color: warm ? 0xffe2c8 : 0xd8f6ff, emissive: warm ? 0xffa86a : 0x7fe8ff, emissiveIntensity: 2.2, roughness: 0.6 });
    const l = new THREE.Mesh(lanternGeo, lm); l.position.set(t.x, y - 0.25, t.z); g.add(l); lights.push(l);
    for (const s of [1, -1]) { const c = new THREE.Mesh(capGeo, cap); c.position.set(t.x, y - 0.25 + s * 0.26, t.z); g.add(c); }
  }

  // ---- fallen petals: a pink drift on the island and scattered on the lawn round it
  const petal = new THREE.CircleGeometry(0.05, lean() ? 4 : 6); petal.scale(1, 1.6, 1); petal.rotateX(-Math.PI / 2);
  const fallen = new THREE.InstancedMesh(petal, toon({ color: 0xffffff, side: THREE.DoubleSide }, 0xffffff, 0), 2600);
  for (let i = 0; i < 2600; i++) {
    const a = R() * 6.28, onIsland = i < 1500, d = onIsland ? Math.sqrt(R()) * 4.3 : 4.9 + Math.pow(R(), 1.6) * 5;
    const y = onIsland ? 0.045 : -0.57;
    M.compose(v3(Math.cos(a) * d, y + R() * 0.01, Math.sin(a) * d), Q.setFromAxisAngle(v3(0, 1, 0), R() * 6.28), Sv.set(1, 1, 1).multiplyScalar(0.8 + R() * 0.7));
    fallen.setMatrixAt(i, M); fallen.setColorAt(i, C.setHSL(0.94, 0.7, 0.8 + R() * 0.12));
  }
  fallen.receiveShadow = true; g.add(fallen);

  return { group: g, lights, U, top: hi + 0.6 };
}
