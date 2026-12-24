import * as THREE from 'three';
import { patchFoliage } from '../veg/foliage.js';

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
// shops keep hours: the share of shopfront bays with their shutter down, by the local hour. Open from 10 to 21 (only
// the empty units closed), most shut from 23 to 9, between them closing and opening. SHUT.v: the one the layer set
// last (the facade kit's 3D shutters follow it as they're built)
export const SHUT = { v: 0.16 };
export function shutShare(hour) {
  const h = ((hour % 24) + 24) % 24, k = (a, b, x) => Math.min(1, Math.max(0, (x - a) / (b - a)));
  const open = h < 12 ? k(9, 10.5, h) : 1 - k(21, 23, h);
  return 0.05 + (0.7 - 0.05) * (1 - open);
}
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
    uShut: { value: SHUT.v }, // the share of shop bays behind a roller shutter (shutShare: by the hour)
    uRim: { value: 0.8 }, // rim light on people and props (the view sets it: strong at golden hour, faint under cloud)
    uSunTint: { value: new THREE.Color(0.84, 0.76, 0.64) }, // what the toon materials do to the sun's colour (the view sets it)
    // the street lamps nearest you (world x, ground y, z, strength 0..1): their light pools are drawn where the
    // lamps really stand; further out the road falls back to its every-32 m estimate (the view fills these)
    uLamps: { value: Array.from({ length: LAMP_POOLS }, () => new THREE.Vector4(0, -1e5, 0, 0)) },
  };
}

// small shader helpers shared by the street materials and the sim worlds: hashes and value noise, antialiased
// boxes and lines
export const GLSL_UTIL = /* glsl */ `
float hh(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hh(i), hh(i + vec2(1, 0)), f.x), mix(hh(i + vec2(0, 1)), hh(i + vec2(1, 1)), f.x), f.y); }
// 1 inside the box [a, b] (antialiased by w)
float box2(vec2 p, vec2 a, vec2 b, vec2 w) { vec2 s = smoothstep(a - w, a + w, p) - smoothstep(b - w, b + w, p); return clamp(s.x, 0.0, 1.0) * clamp(s.y, 0.0, 1.0); }
// 1 on a line of width wd centred at c (antialiased)
float band(float x, float c, float wd, float fw) { return 1.0 - smoothstep(wd * 0.5 - fw, wd * 0.5 + fw, abs(x - c)); }
`;
const ACCENT_GLSL = /* glsl */ `
// street-culture accents (display colour): hot pink, cyan, acid yellow, orange, violet, mint
vec3 accent(float r) {
  r = fract(r) * 6.0;
  return r < 1.0 ? vec3(1.0, 0.24, 0.55) : r < 2.0 ? vec3(0.1, 0.82, 0.92) : r < 3.0 ? vec3(1.0, 0.84, 0.12)
       : r < 4.0 ? vec3(1.0, 0.45, 0.12) : r < 5.0 ? vec3(0.56, 0.36, 1.0) : vec3(0.3, 0.95, 0.62);
}
`;
// the rooms behind the glass (interior mapping), shared with the sim worlds' buildings. Needs GLSL_UTIL, and uAmb,
// uSunTint and uNight (uniforms here; constants where a world has no day and night)
export const ROOM_GLSL = /* glsl */ `
${ACCENT_GLSL}// a ray into an axis box [b0, b1]: how far in (1e9: a miss), and the face's normal
float boxHit(vec3 ro, vec3 rd, vec3 b0, vec3 b1, out vec3 n) {
  vec3 t0 = (b0 - ro) / rd, t1 = (b1 - ro) / rd;
  vec3 tn = min(t0, t1), tf = max(t0, t1);
  float ta = max(max(tn.x, tn.y), tn.z), tb = min(min(tf.x, tf.y), tf.z);
  n = ta == tn.x ? vec3(-sign(rd.x), 0.0, 0.0) : ta == tn.y ? vec3(0.0, -sign(rd.y), 0.0) : vec3(0.0, 0.0, -sign(rd.z));
  return ta < tb && ta > 0.0 ? ta : 1e9;
}
// a shop's stocked shelving (display colour): rows of goods of uneven widths and brightness on dark boards. q:
// along the shelf and up it (metres)
vec3 goods(vec2 q, vec2 rid, float pf) {
  float row = q.y / 0.38, ri = floor(row);
  float gx = q.x * (3.0 + 4.0 * hh(vec2(ri, 3.0) + rid)), gi = floor(gx);
  vec3 gc = mix(vec3(0.84, 0.81, 0.75), accent(hh(vec2(gi, ri) + rid)), 0.38) * mix(0.62, 1.05, hh(vec2(gi, ri + 9.0)));
  gc = mix(gc, gc * 0.55, step(0.82, fract(gx)) * pf); // the gaps between items
  return mix(vec3(0.3), gc, step(0.18, fract(row)) * step(0.3, q.y) * step(q.y, 2.1));
}
// THE ROOM behind a pane: what the ray sees and how it's lit (linear light). kind: 0 an office floor (rows of
// desks with screens, chairs and people at them, ceiling tiles and light panels, the core's doors at the back),
// 1 a home (wood floor, painted walls, a sofa, bed or bookcase, a table, a pot plant, a door and a picture, a
// ceiling lamp), 2 a shop (tiled floor, strip lights, shelving rows and the back wall stocked, a counter, a
// customer). ro: where the ray comes in (metres: x across the room, y up from its floor, z 0 at the glass), rd: its
// direction (z into the room), S: the room's width, height and depth, on: its lights (0 off .. 1), lod: 1 when
// it's too small on screen for fine patterns
vec3 roomRad(vec3 ro, vec3 rd, vec3 S, float kind, vec2 rid, float on, vec3 lampL, bool lively, float lod) {
  float h0 = hh(rid + 0.17), h1 = hh(rid * 1.9 + 3.3), h2 = hh(rid * 2.7 + 7.1), h3 = hh(rid * 3.3 + 1.9);
  float dayK = 1.0 - uNight, pf = 1.0 - lod;
  vec3 tp = (step(0.0, rd) * S - ro) / rd;
  float t = min(min(tp.x, tp.y), tp.z);
  vec3 n = t == tp.x ? vec3(-sign(rd.x), 0.0, 0.0) : t == tp.y ? vec3(0.0, -sign(rd.y), 0.0) : vec3(0.0, 0.0, -1.0);
  float obj = 0.0; // 0 the room itself, 1-3 furniture, 4 a screen, 5 a chair, 6 a person
  vec3 nb; float tb;
  float zd = 1.3 + h1 * 0.7; // an office's first row of desks
  if (kind < 0.5) {
    for (int k = 0; k < 2; k++) {
      float z0 = zd + float(k) * 3.0;
      tb = boxHit(ro, rd, vec3(0.3, 0.0, z0), vec3(S.x - 0.3, 0.75, z0 + 0.8), nb);
      if (tb < t) { t = tb; n = nb; obj = 1.0; }
      // the screens along the desk, facing the window side
      float ts = (z0 + 0.5 - ro.z) / rd.z; vec3 ps = ro + rd * ts; float pp = fract(ps.x / 1.6 + h2);
      if (ts < t && ps.y > 0.8 && ps.y < 1.22 && pp > 0.12 && pp < 0.52 && ps.x > 0.35 && ps.x < S.x - 0.35) { t = ts; n = vec3(0.0, 0.0, -1.0); obj = 4.0; }
      // a chair at every place, now and then someone in it (seen from behind, at their screen)
      float tc = (z0 - 0.4 - ro.z) / rd.z; vec3 pc = ro + rd * tc;
      float cx = (fract(pc.x / 1.6 + h2 + 0.02) - 0.32) * 1.6;
      bool occ = on > 0.0 && hh(vec2(floor(pc.x / 1.6 + h2 + 0.02), float(k)) + rid) > 0.5;
      float chair = step(abs(cx), 0.22) * step(0.45, pc.y) * step(pc.y, 1.05);
      float pers = occ ? max(step(abs(cx), 0.2) * step(0.5, pc.y) * step(pc.y, 1.24), step(length(vec2(cx, pc.y - 1.37)), 0.11)) : 0.0;
      if (tc < t && pc.x > 0.2 && pc.x < S.x - 0.2 && max(chair, pers) > 0.5) { t = tc; n = vec3(0.0, 0.0, -1.0); obj = pers > 0.5 ? 6.0 : 5.0; }
    }
  } else if (kind < 1.5) {
    // against the back wall a sofa, a bed or a bookcase; a table; a pot plant by the window
    float fw2 = S.x * (0.45 + 0.3 * h1), fx = (S.x - fw2) * h2;
    float fy = h3 < 0.4 ? 0.85 : h3 < 0.7 ? 0.55 : 1.9, fd = h3 < 0.4 ? 0.9 : h3 < 0.7 ? 1.9 : 0.42;
    tb = boxHit(ro, rd, vec3(fx, 0.0, S.z - fd), vec3(fx + fw2, fy, S.z - 0.01), nb);
    if (tb < t) { t = tb; n = nb; obj = 1.0; }
    if (h0 > 0.4) { tb = boxHit(ro, rd, vec3(S.x * 0.25, 0.68, 1.2), vec3(S.x * 0.25 + 0.9, 0.74, 1.95), nb); if (tb < t) { t = tb; n = nb; obj = 2.0; } }
    if (h1 > 0.55) { float px = h2 > 0.5 ? 0.12 : S.x - 0.55; tb = boxHit(ro, rd, vec3(px, 0.0, 0.3), vec3(px + 0.42, 0.45 + 0.9 * h0, 0.72), nb); if (tb < t) { t = tb; n = nb; obj = 3.0; } }
  } else {
    // two rows of shelving running in, a counter by the window, now and then a customer
    for (int k = 0; k < 2; k++) {
      float xc = S.x * (0.3 + 0.4 * float(k)) + (h1 - 0.5) * 0.3;
      tb = boxHit(ro, rd, vec3(xc - 0.35, 0.0, 1.9), vec3(xc + 0.35, 1.45, S.z - 1.3), nb);
      if (tb < t) { t = tb; n = nb; obj = 1.0; }
    }
    float cx0 = h2 > 0.5 ? 0.15 : S.x - 1.95;
    tb = boxHit(ro, rd, vec3(cx0, 0.0, 0.7), vec3(cx0 + 1.8, 0.98, 1.25), nb);
    if (tb < t) { t = tb; n = nb; obj = 2.0; }
    if (h3 > 0.35) {
      float zp = 1.6 + 2.6 * h0, tq = (zp - ro.z) / rd.z; vec3 pq = ro + rd * tq; float dx = pq.x - S.x * (0.2 + 0.6 * h1);
      float pers = max(step(abs(dx), 0.2 - 0.04 * step(pq.y, 0.85)) * step(0.0, pq.y) * step(pq.y, 1.45), step(length(vec2(dx, pq.y - 1.58)), 0.12));
      if (tq < t && pers > 0.5) { t = tq; n = vec3(0.0, 0.0, -1.0); obj = 6.0; }
    }
  }
  vec3 p = ro + rd * t;
  vec3 alb = vec3(0.8), em = vec3(0.0);
  vec3 wallC = kind < 0.5 ? mix(vec3(0.72, 0.72, 0.7), vec3(0.8, 0.78, 0.74), h0)
    : kind < 1.5 ? (h0 < 0.3 ? vec3(0.9, 0.86, 0.78) : h0 < 0.5 ? vec3(0.9, 0.9, 0.88) : h0 < 0.65 ? vec3(0.76, 0.83, 0.73) : h0 < 0.8 ? vec3(0.75, 0.8, 0.87) : vec3(0.86, 0.75, 0.63))
    : (h3 < 0.6 ? vec3(0.8, 0.8, 0.78) : mix(accent(h3 * 5.0), vec3(0.8), 0.72));
  if (obj < 0.5) {
    if (n.y > 0.5) { // the floor: carpet tiles, wood planks, shop tiles
      if (kind < 0.5) alb = mix(vec3(0.34, 0.36, 0.4), vec3(0.42, 0.38, 0.33), step(0.6, h2)) * (1.0 + pf * 0.08 * (hh(floor(p.xz / 0.5) + rid) - 0.5));
      else if (kind < 1.5) { float pl = floor(p.x / 0.15); alb = mix(vec3(0.56, 0.4, 0.26), vec3(0.74, 0.62, 0.46), step(0.55, h2)) * (1.0 + pf * 0.22 * (hh(vec2(pl, floor(p.z / 1.4 + hh(vec2(pl, 1.0))))) - 0.5)); }
      else alb = vec3(0.84, 0.84, 0.82) * (1.0 - pf * 0.16 * (1.0 - box2(fract(p.xz / 0.6), vec2(0.03), vec2(0.97), vec2(0.02))));
      // the shade under the office desks
      if (kind < 0.5) for (int k = 0; k < 2; k++) { float z0 = zd + float(k) * 3.0; alb *= 1.0 - 0.55 * step(z0 + 0.05, p.z) * step(p.z, z0 + 0.75) * step(0.35, p.x) * step(p.x, S.x - 0.35); }
    } else if (n.y < -0.5) { // the ceiling and its lights
      alb = vec3(0.88);
      if (kind < 0.5) {
        vec2 cq = p.xz / 0.6, ci = floor(cq);
        alb *= 1.0 - pf * 0.15 * (1.0 - box2(fract(cq), vec2(0.03), vec2(0.97), vec2(0.03)));
        float pan = step(1.5, mod(ci.x + floor(h0 * 3.0), 3.0)) * step(0.5, mod(ci.y, 2.0));
        em = lampL * on * mix(1.6, 3.2, uNight) * mix(pan * box2(fract(cq), vec2(0.06), vec2(0.94), vec2(0.04)), 0.13, lod); // (far off: their average)
      } else if (kind < 1.5) em = lampL * on * 3.0 * (1.0 - smoothstep(0.2, 0.24, length(p.xz - vec2(S.x * 0.5, S.z * 0.45))));
      else em = lampL * on * (lively ? 5.0 : 3.6) * mix(0.4, 1.0, uNight) * mix(band(fract(p.x / 1.2), 0.5, 0.1, 0.02), 0.09, lod) * step(0.4, p.z);
    } else if (n.z < -0.5) { // the back wall
      alb = wallC;
      if (kind < 0.5) alb = mix(alb * 0.92, vec3(0.5, 0.4, 0.3), step(fract(p.x / 4.5 + h1) * 4.5, 1.0) * step(p.y, 2.2)); // the core's doors
      else if (kind < 1.5) {
        float dxp = h1 < 0.5 ? 0.2 : S.x - 1.05; // a door, and a picture or poster
        alb = mix(alb, mix(vec3(0.62, 0.5, 0.38), vec3(0.92), step(0.5, h3)), step(dxp, p.x) * step(p.x, dxp + 0.85) * step(p.y, 2.05));
        vec2 pq = (p.xy - vec2(S.x * (0.35 + 0.3 * h2), 1.5)) / vec2(0.45, 0.32);
        float pm = max(abs(pq.x), abs(pq.y));
        alb = mix(alb, mix(accent(h2 * 3.0) * 0.7 + 0.1, vec3(0.15), step(0.92, pm)), step(pm, 1.0) * step(0.4, h3));
      } else alb = mix(wallC, goods(p.xy, rid, pf), step(p.y, 2.15)); // shelving the whole wall
    } else alb = kind > 1.5 ? mix(wallC, goods(vec2(p.z, p.y), rid + 5.0, pf), step(p.y, 2.15) * step(0.9, p.z)) : wallC; // the side walls (a shop's stocked too)
    if (abs(n.y) < 0.5) alb = mix(alb, alb * 0.6, step(p.y, 0.09)); // skirting
  } else if (obj < 1.5) {
    if (kind < 0.5) alb = n.y > 0.5 ? mix(vec3(0.9, 0.9, 0.88), vec3(0.66, 0.52, 0.38), step(0.6, h3)) : vec3(0.3, 0.31, 0.33);
    else if (kind < 1.5) {
      vec3 fc = h1 < 0.3 ? vec3(0.45, 0.5, 0.58) : h1 < 0.55 ? vec3(0.7, 0.66, 0.6) : h1 < 0.75 ? vec3(0.4, 0.52, 0.42) : vec3(0.62, 0.36, 0.3);
      if (h3 < 0.4) alb = fc;
      else if (h3 < 0.7) alb = n.y > 0.5 ? vec3(0.92, 0.91, 0.88) : fc;
      else {
        float bk = floor(p.x / 0.05), sh = fract(p.y / 0.38);
        vec3 book = mix(accent(hh(vec2(bk, floor(p.y / 0.38)) + rid)), vec3(0.85, 0.8, 0.7), 0.5) * (0.7 + 0.3 * hh(vec2(bk, 2.0)));
        alb = n.z < -0.5 ? mix(vec3(0.35, 0.25, 0.17), book, step(0.12, sh) * step(sh, 0.85) * pf + 0.5 * lod) : vec3(0.5, 0.36, 0.24);
      }
    } else if (abs(n.x) > 0.5) alb = goods(vec2(p.z, p.y), rid + n.x * 3.0, pf);
    else alb = n.y > 0.5 ? vec3(0.8) : mix(accent(h2 * 4.0), vec3(0.88), 0.55);
  } else if (obj < 2.5) alb = kind < 1.5 ? vec3(0.6, 0.45, 0.32) : (n.y > 0.5 ? vec3(0.4) : vec3(0.86, 0.86, 0.84)); // table, counter
  else if (obj < 3.5) alb = p.y < 0.32 ? vec3(0.66, 0.38, 0.26) : vec3(0.24, 0.44, 0.2) * (0.8 + 0.4 * vn(p.xy * 12.0)); // a pot plant
  else if (obj < 4.5) { alb = vec3(0.04); em = mix(vec3(0.3, 0.5, 0.95), vec3(0.85, 0.88, 0.92), hh(vec2(floor(p.x / 1.6 + h2), floor(p.z)) + rid)) * 0.5 * step(0.001, on); }
  else if (obj < 5.5) alb = vec3(0.1, 0.1, 0.12);
  else alb = h3 < 0.5 ? vec3(0.12, 0.13, 0.18) : vec3(0.55, 0.5, 0.45);
  alb = pow(alb, vec3(2.2));
  // daylight in through the window (strongest by the glass, on faces turned to it), and the room's own lights
  vec3 L = (uAmb * 0.2 + uSunTint * 0.05) * dayK * (0.25 + 0.75 * exp(-p.z / 2.5)) * (0.78 + 0.3 * max(-n.z, 0.0) + 0.12 * n.y);
  float k;
  if (kind > 0.5 && kind < 1.5) { vec3 lv = vec3(S.x * 0.5, S.y - 0.2, S.z * 0.45) - p; float dl = length(lv); k = (0.3 + 0.7 * max(dot(n, lv / dl), 0.0)) * 2.4 / (1.0 + 0.3 * dl * dl); }
  else k = (0.5 + 0.5 * max(n.y, 0.0) - 0.35 * max(-n.y, 0.0)) * (kind > 1.5 ? (lively ? 1.9 : 1.4) * mix(0.22, 1.0, uNight) : mix(0.3, 0.9, uNight));
  L += lampL * on * k + vec3(0.012, 0.013, 0.02) * uNight;
  // corners and the foot of the furniture sit in shadow
  vec3 dd = min(p, S - p); dd.z = S.z - p.z; dd += abs(n) * 9.0;
  float ao = obj < 0.5 ? 0.45 + 0.55 * smoothstep(0.0, 0.7, min(min(dd.x, dd.y), dd.z)) : 0.7 + 0.3 * smoothstep(0.0, 0.3, p.y);
  return alb * L * ao + em;
}
`;

const COMMON = /* glsl */ `
uniform vec3 uAmb; uniform vec3 uSunTint; uniform float uNight; uniform float uTime; uniform float uWet; uniform vec3 uSkyZ; uniform vec3 uSkyH; uniform vec3 uFog; uniform float uFogK; uniform vec2 uSeason; uniform float uShut;
varying vec3 vPw; varying vec3 vNw; varying float vDist;
${GLSL_UTIL}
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
  'osm-foliage': [1.1, 0, 30], 'osm-ivy': [1.1, 0, 30], 'veh-paint': [0.8, 1.4, 90], 'veh-base': [0.6, 0.5, 50], 'osm-vend': [0.6, 0.8, 70], 'osm-building': [0, 0, 120], 'plt-struct': [0.35, 0, 60],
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
// ---- GLASS YOU CAN SEE THROUGH
// Every window is a pane of real glass over a real room. The room is ray-traced here (interior mapping): the view
// ray enters at the pane and runs on into a box the size of the room behind it (floor, ceiling, side walls, back
// wall) and the furniture standing in it, so walking past you see into it with true depth and parallax. The glass
// mirrors the sky and the city across the street by Fresnel: look straight at it and you see in, at a glancing
// angle it turns to a mirror. All of it is linear light and goes out as emission (the toon sun doesn't shade what
// you see through or in a pane); the sun's glint stays on top (gSpec).

// what a pane mirrors (R: the reflected ray): the sky with its clouds, the city's blocks standing on the horizon
// (two rows deep, their windows lit at night) and the street below. sd: per building, so neighbours differ
vec3 glassRefl(vec3 R, float sd) {
  float dayK = 1.0 - uNight;
  float az = atan(R.z, R.x) * 0.159155;
  vec3 sky = mix(uSkyH, uSkyZ, smoothstep(0.02, 0.55, R.y));
  vec2 cq = R.xz / max(R.y + 0.15, 0.05) * 1.4 + vec2(uTime * 0.003, 0.0);
  float cl = vn(cq) * 0.65 + vn(cq * 2.7 + 3.1) * 0.35;
  sky = mix(sky, uSkyH * 1.1 + 0.04 * dayK, smoothstep(0.5, 0.8, cl) * 0.6 * smoothstep(0.03, 0.3, R.y));
  float bx = az * 46.0 + sd * 37.0, bx2 = az * 90.0 + sd * 11.0;
  float h1 = 0.04 + 0.32 * hh(vec2(floor(bx), sd * 9.1)) * hh(vec2(floor(bx), 3.7));
  float h2 = 0.02 + 0.1 * hh(vec2(floor(bx2), sd));
  float ew = max(fwidth(R.y), 0.002);
  float nearB = 1.0 - smoothstep(h1 - ew, h1 + ew, R.y), backB = 1.0 - smoothstep(h2 - ew, h2 + ew, R.y);
  vec3 cityA = uSkyH * mix(0.42, 0.78, hh(vec2(floor(bx), 1.3))) * mix(vec3(0.95, 0.97, 1.0), vec3(1.04, 0.98, 0.9), hh(vec2(floor(bx), 5.1))) + vec3(0.003);
  vec3 cityB = uSkyH * 0.8;
  // their windows: a faint grid by day, lit rooms at night (faded out before they'd shimmer)
  vec2 wq = vec2(bx * 7.0, R.y * 70.0);
  float wf = 1.0 - smoothstep(0.25, 0.7, max(fwidth(wq.x), fwidth(wq.y)));
  float wl = box2(fract(wq), vec2(0.25, 0.3), vec2(0.75, 0.75), vec2(0.08)) * wf;
  float lon = step(0.7, hh(floor(wq) + sd));
  cityA = mix(cityA, cityA * 0.72 + uSkyZ * 0.12, wl * dayK);
  cityA += wl * lon * uNight * mix(vec3(1.0, 0.62, 0.32), vec3(0.62, 0.78, 1.0), step(0.5, hh(floor(wq) + 2.0))) * 0.35;
  vec3 c = mix(mix(sky, cityB, backB), cityA, nearB);
  vec3 gnd = uSkyH * 0.34 + uAmb * 0.1 + vec3(0.004);
  return mix(c, gnd, 1.0 - smoothstep(-0.04, 0.0, R.y));
}
${ROOM_GLSL}
// a choice the shader and the 3D kit (facadeKit.js pick) must make alike, bay by bay: in whole numbers, which come out
// the same on every GPU and in JavaScript (hh doesn't: a quarter of the bays got the other's shutter or lattice)
float mod289(float x) { return x - 289.0 * floor((x + 0.5) / 289.0); }
float perm(float x) { x = mod289(x); return mod289((34.0 * x + 1.0) * x); }
float pick(float i, float sd, float k) {
  float s = floor(sd * 997.0 + 0.5);
  return perm(perm(perm(i) + s) + k) / 289.0;
}
// a house's blind bays: never two side by side, nor one over the other
bool blindBay(vec2 id, float sd) {
  float q = id.x + id.y + floor(sd * 997.0 + 0.5);
  return q - 2.0 * floor(q / 2.0 + 0.25) < 0.5 && pick(id.x + id.y * 64.0, sd, 31.0) < 0.45;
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
      // sheets of membrane lapped every metre and a bit, screed bays between, patches where it was mended
      vec2 rq = vFUv / vec2(1.2, 6.0), rb = vFUv / 6.0;
      float rf = 1.0 - smoothstep(0.15, 0.5, fwidth(rq.x));
      alb *= 1.0 - 0.1 * band(fract(rq.x), 0.5, 0.05, fwidth(rq.x)) * rf;
      alb *= 0.93 + 0.12 * hh(floor(rb) + seed);
      alb *= 1.0 - 0.2 * max(band(fract(rb.x), 0.5, 0.012, fwidth(rb.x)), band(fract(rb.y), 0.5, 0.012, fwidth(rb.y))) * (1.0 - smoothstep(0.1, 0.4, fwidth(rb.x)));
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
    } else if (st > 26.5 && st < 27.5) { // the stair housing on a flat roof: a coping round its top, a steel door on one side
      vec2 hq = vFUv, hw = max(fwidth(hq), vec2(1e-4));
      alb *= 0.92 + 0.1 * vn(hq * 1.7);
      alb *= 1.0 - 0.35 * band(hq.y, 2.13, 0.06, hw.y);
      alb = mix(alb, min(alb * 1.2 + 0.03, vec3(1.0)), smoothstep(2.16 - hw.y, 2.16 + hw.y, hq.y));
      if (seed > 0.5) {
        alb = mix(alb, vec3(0.6), box2(hq, vec2(-0.53, 0.0), vec2(0.53, 2.02), hw));
        alb = mix(alb, vec3(0.16, 0.2, 0.23), box2(hq, vec2(-0.45, 0.06), vec2(0.45, 1.95), hw));
        alb = mix(alb, vec3(0.6), box2(hq, vec2(0.28, 0.95), vec2(0.36, 1.15), hw));
      }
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
      // the dormer's glass: real glass over an attic room (a chambre de bonne), as the facade windows below (see GLASS).
      // A dormer's window stands upright, so the room and the reflection take the face's level outward direction
      vec3 V = normalize(cameraPosition - vPw), N = normalize(vNw);
      vec3 Nh = normalize(vec3(N.x, 0.0, N.z) + vec3(1e-5, 0.0, 0.0)), T0 = vec3(-Nh.z, 0.0, Nh.x);
      float sgn = dot(dFdx(vPw), T0) * dFdx(vFUv.x) + dot(dFdy(vPw), T0) * dFdy(vFUv.x) < 0.0 ? -1.0 : 1.0;
      float far = smoothstep(0.22, 0.6, max(w.x, w.y * 0.4));
      vec2 rid = vec2(id, 47.0);
      float on = step(hh(rid * 1.7 + 3.0), mix(0.06, 0.4, uNight)) * (0.45 + 0.55 * hh(rid * 5.3));
      vec3 lampL = pow(hh(rid + 0.31) < 0.6 ? vec3(1.0, 0.8, 0.58) : vec3(0.9, 0.92, 0.96), vec3(2.2));
      vec3 Np = normalize(Nh + T0 * (hh(rid * 1.31) - 0.5) * 0.02);
      vec3 refl = glassRefl(reflect(-V, Np), seed);
      float F = 0.08 + 0.92 * pow(1.0 - clamp(dot(Np, V), 0.0, 1.0), 5.0);
      vec3 trans = vec3(0.88, 0.93, 0.9);
      vec3 dayIn = (uAmb * 0.2 + uSunTint * 0.05) * (1.0 - uNight);
      vec3 glassRad = (dayIn * 0.16 + lampL * on * 0.3) * trans * (1.0 - F) + refl * F;
      float lod = smoothstep(0.03, 0.14, max(w.x, w.y * 0.4));
      if (gl * (1.0 - far) > 0.002) {
        vec3 rdl = vec3(sgn * dot(-V, T0), -V.y, max(dot(-V, -Nh), 0.03));
        if (abs(rdl.x) < 1e-4) rdl.x = 1e-4;
        if (abs(rdl.y) < 1e-4) rdl.y = 1e-4;
        vec3 RS = vec3(2.6, 2.5, 3.5);
        vec3 ro = vec3(c.x * RS.x, 0.9 + (c.y - 0.16) / 0.5 * 1.3, 0.0);
        vec3 rad = roomRad(ro, rdl, RS, 1.0, rid, on, lampL, false, lod);
        // a net curtain over the lower half, now and then
        rad = mix(rad, pow(vec3(0.86, 0.84, 0.8), vec3(2.2)) * (dayIn * 0.85 + lampL * on * 0.75), 0.6 * step(0.55, hh(rid + 2.0)) * step(c.y, 0.42));
        glassRad = rad * trans * (1.0 - F) + refl * F;
      }
      float bar = gl * max(band(c.x, 0.5, 0.025, w.x), band(c.y, 0.45, 0.02, w.y)); // the casement's centre bar and glazing bar
      float gw = gl * (1.0 - bar);
      z = mix(z * (1.0 - gl), vec3(0.92), bar);
      alb = pow(z, vec3(2.2));
      fEmit = glassRad * gw;
      gSpec = gw * (1.0 - 0.6 * far);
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
  else if (st < 7.5) { fh = 3.2; a = vec2(0.28, 0.08); b = vec2(0.72, 0.9); frame = min(wall * 1.1 + 0.03, vec3(1.0)); fw = 0.07; }
  else               { fh = 7.5; a = vec2(0.37, 0.2); b = vec2(0.63, 0.84); frame = min(wall * 1.12 + 0.03, vec3(1.0)); fw = 0.045; }
  bool church = st > 7.5;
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
  vec2 w = max(vec2(fwidth(uv.x), fwidth(v) / yh), vec2(1e-4)) * 0.9; // (yh jumps between storeys: outside the fwidth, or a dotted line runs along the join)
  float far = smoothstep(0.22, 0.6, max(w.x, w.y)); // too small to draw: average them out
  float r = hh(id + seed * 57.3);
  // the wall itself: soft grime, contact darkening at the foot, brick courses on masonry, ribs on sheds
  wall *= 0.95 + 0.08 * vn(vec2(uv.x * 3.0, v * 0.3) + seed * 9.0);
  wall *= mix(0.82, 1.0, smoothstep(0.0, 1.0, vg));
  if (church) { // coursed stone, and a moulding round the building at each stage
    vec2 bl = vec2(uv.x * 4.5 + 0.5 * mod(floor(v / 0.45), 2.0), v / 0.45), bw2 = fwidth(bl);
    float bf = 1.0 - smoothstep(0.15, 0.5, max(bw2.x, bw2.y));
    wall *= 1.0 + bf * 0.08 * (hh(floor(bl) + seed) - 0.5);
    wall *= 1.0 - 0.2 * bf * max(band(fract(bl.y), 0.0, 0.05, bw2.y), band(fract(bl.x), 0.0, 0.03, bw2.x));
    wall = mix(wall, min(wall * 1.12 + 0.03, vec3(1.0)), band(c.y, 0.96, 0.045, w.y));
    wall *= 1.0 - 0.25 * band(c.y, 0.93, 0.02, w.y);
  }
  if (st > 5.5 && st < 6.5) {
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
    if (s < 0.5) { // (big dressed blocks, 0.55 m high and half a bay long, each course set half a block on)
      vec2 bl = vec2(uv.x * 2.0 + 0.25 + 0.5 * mod(floor(v / 0.55), 2.0), v / 0.55), bw2 = fwidth(bl);
      wall *= 0.97 + 0.05 * hh(floor(bl) + seed);
      wall *= 1.0 - 0.28 * max(band(fract(bl.y), 0.0, 0.07, bw2.y), 0.6 * band(fract(bl.x), 0.0, 0.022, bw2.x) * (1.0 - smoothstep(0.02, 0.1, bw2.x)));
    }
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
  // the front door: the wall and the bay the map worker chose, facing the street (its bay from 1 in the flags); a long
  // block of flats has more, every ninth bay
  float dbay = floor(fl / 256.0) - 1.0, doff = abs(floor(uv.x) - dbay);
  bool house = st > 3.5 && st < 4.5;
  bool door = s < 0.5 && dbay > -0.5 && H - lg > 2.9 && (doff < 0.5 || (!house && mod(doff + 0.5, 9.0) < 1.0));
  bool fits = !noWin && !top && !rowCut && !door && (s < 0.5 ? lg + G : y0 + yh + lgm) <= H + 0.05 && vg > 0.0;
  bool blind = house && fits && blindBay(id, seed), can = fits && !blind;
  float win = can ? box2(c, a, b, w) : 0.0;
  float arch = 1.0, archF = 1.0; // (a church's windows come to a point)
  if (church) {
    float ax = abs(c.x - 0.5), wy = w.y + 0.004;
    arch = 1.0 - smoothstep(-wy, wy, c.y - b.y + 0.22 * pow(min(ax / 0.13, 1.0), 1.7));
    archF = 1.0 - smoothstep(-wy, wy, c.y - b.y - 0.025 + 0.22 * pow(min(ax / 0.175, 1.0), 1.7));
    win *= arch;
  }
  // shopfront: wide glass and a fascia above it (the real shop's sign is mounted there)
  float fascia = 0.0;
  if (shop && s < 0.5) { win = box2(c, vec2(0.05, 0.03), vec2(0.95, 0.72), w); fascia = box2(c, vec2(0.0, 0.76), vec2(1.0, 0.98), w); }
  float frm = can ? clamp(box2(c, a - fw, b + fw, w) * archF - win, 0.0, 1.0) : 0.0;
  // ---- the glass (see GLASS above): the room behind each pane, ray-traced, and what the pane mirrors
  vec3 V = normalize(cameraPosition - vPw), N = normalize(vNw);
  vec3 T0 = normalize(vec3(-N.z, 0.0, N.x) + vec3(1e-5, 0.0, 0.0)); // along the wall
  // (which way u counts along this wall: a map wall's bays can run either way round)
  float sgn = dot(dFdx(vPw), T0) * dFdx(uv.x) + dot(dFdy(vPw), T0) * dFdy(uv.x) < 0.0 ? -1.0 : 1.0;
  float dayK = 1.0 - uNight;
  bool towerG = st < 0.5, shopG = shop && s < 0.5, office = !shopG && (st < 1.5 || (st > 4.5 && st < 5.5));
  float kind = shopG ? 2.0 : office ? 0.0 : 1.0;
  // the room: an office floor spans several bays (open plan), a shop two, a home's room one; its ceiling just over
  // the window head (a curtain wall's flush with it)
  float nbays = shopG ? 2.0 : st < 0.5 ? 4.0 : st < 1.5 ? 3.0 : 1.0;
  float bwm = st < 0.5 ? 1.5 : st < 1.5 ? 1.8 : st < 2.5 ? 3.0 : st < 3.5 ? 2.6 : st < 4.5 ? 3.0 : st < 5.5 ? 6.0 : st < 6.5 ? 2.8 : 2.6;
  vec3 RS = vec3(nbays * bwm, shopG ? 0.72 * yh + 0.25 : towerG ? b.y * yh + 0.02 : min(yh - 0.08, b.y * yh + 0.3),
    shopG ? 6.5 : towerG ? 9.0 : st < 1.5 ? 7.0 : st > 4.5 && st < 5.5 ? 12.0 : haus ? 5.0 : 4.2);
  vec2 rid = vec2(floor(uv.x / nbays), s) + vec2(seed * 71.3, seed * 13.7);
  // its lights: shops lit all day, most offices by day too, homes mostly after dark (a lively district's more)
  float on = step(hh(rid * 1.7 + 3.0), mix(shopG ? 0.9 : office ? 0.7 : 0.08, shopG ? (lively ? 1.01 : 0.95) : lively ? 0.55 : st < 1.5 ? 0.3 : 0.22, uNight));
  on *= 0.45 + 0.55 * hh(rid * 5.3 + seed); // dim table lamps to bright ceiling lights
  // rooms at night: warm lamps, cool white LED, and now and then a coloured gaming / neon glow; offices strip-lit
  float lr = hh(rid + 0.31);
  vec3 lampC = lr < 0.5 ? vec3(1.0, 0.8, 0.58) : lr < 0.96 ? mix(vec3(0.82, 0.88, 0.96), vec3(1.0, 0.92, 0.8), hh(rid + 4.2)) : mix(accent(lr * 7.0), vec3(1.0), 0.45);
  if (office) lampC = mix(vec3(0.9, 0.95, 1.0), vec3(1.0, 0.93, 0.82), step(0.65, lr));
  if (shopG) { float hs = hh(rid * 2.3 + seed); lampC = hs < 0.4 ? lampC : hs < 0.7 ? vec3(0.86, 0.94, 1.0) : vec3(1.0, 0.9, 0.76); }
  vec3 lampL = pow(lampC, vec3(2.2));
  if (lively && !shopG) lampL = mix(lampL, vec3(0.8, 0.9, 1.0), 0.65 * step(0.3, hh(rid * 0.7 + seed)));
  // what the glass mirrors, each pane a hair off true (a tower's sheet breaks up a little at the joints), by Fresnel:
  // clear glass in homes, a light tint on offices, coated glass on the towers
  vec3 Np = normalize(N + T0 * (hh(id * 1.31 + seed) - 0.5) * (towerG ? 0.035 : 0.015) + vec3(0.0, (hh(id * 2.17 + seed) - 0.5) * 0.025, 0.0));
  vec3 refl = glassRefl(reflect(-V, Np), seed);
  // (F0: a double-glazed unit reflects from all four of its faces, ~10-15% even head-on; coated tower glass more)
  float F0 = towerG ? 0.2 : st < 1.5 ? 0.14 : shopG ? 0.09 : 0.1;
  float F = F0 + (1.0 - F0) * pow(1.0 - clamp(dot(Np, V), 0.0, 1.0), 5.0);
  vec3 trans = towerG ? vec3(0.46, 0.56, 0.6) : st < 1.5 ? vec3(0.62, 0.7, 0.71) : vec3(0.86, 0.92, 0.9);
  // (too small to trace: the room's average, daylight into it or its lights)
  vec3 dayIn = (uAmb * 0.2 + uSunTint * 0.05) * dayK;
  vec3 farIn = dayIn * (shopG ? 0.3 : 0.16) + lampL * on * (shopG ? 0.7 : 0.3);
  vec3 farGlass = farIn * trans * (1.0 - F) + refl * F;
  vec3 glassRad = farGlass;
  float lod = smoothstep(0.03, 0.14, max(w.x, w.y));
  float slatK = 1.0 - smoothstep(0.25, 0.6, w.y * yh / 0.055); // a blind's slats, while they're bigger than a pixel
  if (win * (1.0 - far) > 0.002) {
    vec3 rd0 = -V;
    vec3 rdl = vec3(sgn * dot(rd0, T0), rd0.y, max(dot(rd0, -N), 0.03));
    if (abs(rdl.x) < 1e-4) rdl.x = 1e-4;
    if (abs(rdl.y) < 1e-4) rdl.y = 1e-4;
    vec3 ro = vec3(clamp(fract(uv.x / nbays) * RS.x, 0.01, RS.x - 0.01), clamp(c.y * yh, 0.01, RS.y - 0.01), 0.0);
    vec3 rad = roomRad(ro, rdl, RS, kind, rid, on, lampL, lively, lod);
    // what hangs just behind a home's glass: curtains drawn to the sides (with their folds), a blind part-way down
    // (light and the room between the slats), net curtains behind French windows. Lit by the day and, from behind,
    // by the room's lamps
    if (kind > 0.5 && kind < 1.5) {
      vec2 pc = ro.xy + rdl.xy * (0.12 / rdl.z);
      vec2 q = (vec2(pc.x / bwm, pc.y / yh) - a) / max(b - a, vec2(1e-3));
      float rc = hh(id * 2.7 + seed * 5.1);
      vec3 cc = rc < 0.25 ? vec3(0.95, 0.9, 0.8) : rc < 0.45 ? vec3(0.96, 0.72, 0.74) : rc < 0.6 ? vec3(0.66, 0.86, 0.8) : rc < 0.75 ? vec3(0.7, 0.78, 0.94) : vec3(0.9, 0.88, 0.86);
      vec3 back = dayIn * 0.85 + lampL * on * 0.75 + vec3(0.01, 0.011, 0.016) * uNight;
      float cur = 0.0;
      if (haus) { cc = vec3(0.86, 0.84, 0.8); cur = 0.6 * step(0.55, r) * step(q.y, 0.7); }
      else if (rc < 0.55) {
        float op = 0.18 + 0.2 * hh(id + 9.1);
        cur = step(q.x, op) + step(1.0 - op * (0.6 + 0.8 * hh(id + 3.3)), q.x);
        cc *= 0.84 + 0.16 * sin(pc.x * 38.0 + rc * 20.0) * (1.0 - lod);
      } else if (rc < 0.8) cur = step(1.0 - (0.25 + 0.5 * hh(id + 4.7)), q.y) * mix(0.62, step(0.38, fract(pc.y / 0.055)), slatK);
      rad = mix(rad, pow(cc, vec3(2.2)) * back, clamp(cur, 0.0, 1.0));
    }
    glassRad = rad * trans * (1.0 - F) + refl * F;
    // the pane itself: a little dust and the odd smudge catch the light, so it reads as a surface
    glassRad += (refl * 0.5 + dayIn * 0.5) * 0.06 * (0.4 + vn(vPw.xy * 2.3 + vPw.zy * 1.7) + 0.6 * smoothstep(0.65, 0.9, vn(vPw.xz * 0.9 + vPw.y * 1.3)));
  }
  // the anime glint: two parallel diagonal highlight streaks across the pane (homes only, and faint: on a glass
  // tower a streak on every pane reads as rain running down the glass)
  float dg = c.x * 0.9 + c.y * 0.55 + hh(id + seed) * 0.6;
  float glint = max(band(fract(dg), 0.42, 0.13, 0.02), 0.6 * band(fract(dg), 0.6, 0.05, 0.02));
  glassRad += (refl + 0.2) * glint * 0.12 * dayK * step(0.6, hh(id * 1.3 + seed)) * step(1.5, st);
  // lived-in windows (apartments, small blocks, houses, brick): a lighter sill under the pane; now and then an AC
  // unit hung beside the window
  if ((homey || (st > 5.5 && st < 6.5)) && can && s > 0.5) {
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
  float railM = 0.0;
  if (st > 1.5 && st < 2.5 && can) { float rail = box2(c, vec2(-0.1, 0.0), vec2(1.1, 0.34), w); railM = rail * 0.9; frm *= 1.0 - rail; }
  // Haussmann: wrought-iron balconies (a continuous one on the second and top storeys, a balconette at every other
  // window)
  float iron = 0.0;
  if (haus && can && s > 0.5) {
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
  vec3 detail = mix(wall, frame, frm);
  // the glass itself takes no paint: what you see in it is light (glassRad), added below; gw is how much of this
  // pixel is still open glass once bars, rails, shutters and ironwork are drawn over it
  float gw = win;
  detail *= 1.0 - win;
  if (blind) { // not left bare: a small frosted window (a bathroom's), a vent, or a panel set into the wall
    vec2 q = vec2((c.x - 0.5) * bwm, c.y * yh), qw = max(vec2(fwidth(uv.x) * bwm, fwidth(v)), vec2(1e-3));
    float kd = pick(id.x + s * 64.0, seed, 7.0);
    if (kd < 0.6) {
      detail = mix(detail, frame, box2(q, vec2(-0.36, 1.25), vec2(0.36, 2.15), qw));
      vec3 fg = mix(vec3(0.62, 0.7, 0.74), vec3(1.0, 0.86, 0.62), uNight * step(0.65, r)) * mix(1.0, 0.5, uNight * step(r, 0.65));
      detail = mix(detail, fg * (0.94 + 0.08 * step(0.0, q.x)), box2(q, vec2(-0.29, 1.32), vec2(0.29, 2.08), qw));
      detail = mix(detail, frame * 0.95, box2(q, vec2(-0.29, 1.68), vec2(0.29, 1.72), qw));
      detail = mix(detail, wall * 0.72, box2(q, vec2(-0.42, 1.13), vec2(0.42, 1.19), qw));
    } else if (kd < 0.8) {
      detail = mix(detail, vec3(0.7, 0.71, 0.72), box2(q, vec2(-0.2, 2.0), vec2(0.2, 2.36), qw));
      detail = mix(detail, vec3(0.36, 0.37, 0.39), box2(q, vec2(-0.16, 2.04), vec2(0.16, 2.32), qw) * band(fract(q.y / 0.07), 0.5, 0.5, qw.y / 0.07));
    } else {
      float rim = box2(c, a, b, w);
      detail = mix(detail, wall * 0.93, rim);
      detail = mix(detail, wall * 0.72, rim * (1.0 - box2(c, a + vec2(0.012, -0.1), b - vec2(0.012, 0.03), w)));
    }
  }
  if (door && vg > 0.0) { // in metres from the middle of the bay: a frame, the leaf (two in a carriage door) with its panels, a light over it
    vec2 dq = vec2((c.x - 0.5) * bwm, vg), dw = max(vec2(fwidth(uv.x) * bwm, fwidth(v)), vec2(1e-3));
    vec2 ds = haus ? vec2(1.0, 3.3) : st < 4.5 && st > 3.5 ? vec2(0.5, 2.2) : vec2(0.68, 2.6);
    float hd = hh(vec2(seed * 41.0, 6.6)), leafN = haus || st < 3.5 ? 2.0 : 1.0;
    vec3 dc = hd < 0.2 ? vec3(0.17, 0.3, 0.27) : hd < 0.4 ? vec3(0.19, 0.25, 0.4) : hd < 0.6 ? vec3(0.46, 0.17, 0.15) : hd < 0.8 ? vec3(0.42, 0.28, 0.18) : vec3(0.22, 0.22, 0.25);
    float leaf = box2(dq, vec2(-ds.x, 0.0), ds, dw), lite = box2(dq, vec2(-ds.x + 0.08, ds.y - 0.42), ds - 0.08, dw);
    vec2 pq = vec2(fract((dq.x + ds.x) / (2.0 * ds.x) * leafN), dq.y / (ds.y - 0.5) * 2.0), pw = vec2(dw.x / (2.0 * ds.x) * leafN, dw.y / (ds.y - 0.5) * 2.0);
    float pan = box2(vec2(pq.x, fract(pq.y)), vec2(0.17, 0.12), vec2(0.83, 0.9), pw) * step(pq.y, 2.0);
    float panIn = box2(vec2(pq.x, fract(pq.y)), vec2(0.23, 0.16), vec2(0.77, 0.86), pw) * step(pq.y, 2.0);
    dc *= 1.0 - 0.35 * (pan - panIn);
    if (leafN > 1.5) dc *= 1.0 - 0.6 * band(dq.x, 0.0, 0.03, dw.x);
    dc = mix(dc, mix(vec3(0.2, 0.25, 0.3), vec3(1.0, 0.8, 0.5), uNight * 0.8), lite);
    dc = mix(dc, vec3(0.8, 0.72, 0.5), box2(dq, vec2(ds.x * (leafN > 1.5 ? 0.12 : 0.66), 0.98), vec2(ds.x * (leafN > 1.5 ? 0.12 : 0.66) + 0.07, 1.14), dw));
    detail = mix(detail, frame, box2(dq, vec2(-ds.x - 0.12, 0.0), ds + 0.12, dw));
    detail = mix(detail, dc, leaf);
    detail = mix(detail, vec3(0.62, 0.61, 0.59), box2(dq, vec2(-ds.x - 0.25, 0.0), vec2(ds.x + 0.25, 0.1), dw)); // the step
  }
  // glazing bars: a sliding window's meeting stiles (Japan), a sash window's meeting rail (brick), a French window's
  // centre bar and glazing bars (Haussmann), an office ribbon's mullions at every bay
  if (win > 0.0 && !shopG) {
    float mx = (a.x + b.x) * 0.5, gb = 0.0;
    if (homey) gb = band(c.x, mx, 0.035, w.x);
    else if (st > 5.5 && st < 6.5) gb = band(c.y, (a.y + b.y) * 0.5, 0.04, w.y);
    else if (haus) gb = max(band(c.x, mx, 0.03, w.x), max(band(c.y, mix(a.y, b.y, 0.36), 0.02, w.y), band(c.y, mix(a.y, b.y, 0.68), 0.02, w.y)));
    else if (st > 0.5 && st < 1.5) gb = band(abs(c.x - 0.5), 0.5, 0.05, w.x);
    gb *= win * (1.0 - far);
    detail = mix(detail, frame * 0.92, gb);
    gw *= 1.0 - gb;
  }
  detail = mix(detail, wall * 1.04, railM * win);
  gw *= 1.0 - railM;
  // shopfronts differ bay to bay (in units of two): some closed behind a roller shutter (an empty unit, or a shop
  // outside its hours: uShut), some glazed behind a timber lattice (an izakaya's koshi), the rest open glass
  if (shop && s < 0.5 && vg > 0.0) {
    float ub = pick(floor(uv.x / 2.0), seed, 13.0), u2 = pick(floor(uv.x / 2.0), seed, 5.0);
    if (u2 < uShut) {
      float sh = box2(c, vec2(0.03, 0.0), vec2(0.97, 0.74), w);
      vec3 sc = mix(vec3(0.66, 0.67, 0.68), accent(ub * 7.0) * 0.55 + 0.25, step(0.7, ub));
      sc *= 0.86 + 0.14 * band(fract(vg / 0.09), 0.5, 0.5, fwidth(vg) / 0.09);
      detail = mix(detail, sc, sh);
      win *= 1.0 - sh;
      gw *= 1.0 - sh;
    } else if (ub < 0.16) {
      // (upright slats on three rails. Painted, so they blend away smoothly with distance: 3D ones broke up into a moire)
      float sl = max(band(fract(c.x * 20.0), 0.5, 0.36, fwidth(uv.x) * 20.0), max(band(vg, 0.12, 0.2, fwidth(vg)), max(band(vg, 1.15, 0.07, fwidth(vg)), band(vg, 2.25, 0.07, fwidth(vg)))));
      sl *= win * (1.0 - far);
      detail = mix(detail, vec3(0.3, 0.2, 0.13), sl * 0.92);
      gw *= 1.0 - sl * 0.92;
    }
  }
  // the fascia over the shop glass: charcoal, a cream sign panel, dark timber or the building's trim colour, by shop
  float fr2 = pick(floor(uv.x / 3.0), seed, 19.0);
  vec3 fasC = trims && fr2 < 0.25 ? trimC * 0.85 : fr2 < 0.25 ? vec3(0.18, 0.19, 0.21) : fr2 < 0.55 ? vec3(0.9, 0.87, 0.8) : fr2 < 0.75 ? vec3(0.36, 0.25, 0.18) : accent(fr2 * 3.0) * 0.8;
  detail = mix(detail, fasC, fascia);
  detail = mix(detail, vec3(0.08, 0.085, 0.1), iron);
  gw *= 1.0 - iron;
  // stained glass: leaded panes in deep colours, dark by day from outside, glowing softly after dark
  vec3 stained = vec3(0.0);
  if (church && win > 0.0) {
    vec2 lq = vec2(c.x * 4.5 / 0.24, c.y * yh / 0.34), lw = fwidth(vec2(uv.x * 4.5 / 0.24, v / 0.34));
    vec3 pane = mix(vec3(0.12, 0.16, 0.26), accent(hh(floor(lq) + id) * 4.0) * 0.42, 0.5 * (1.0 - smoothstep(0.3, 0.9, max(lw.x, lw.y))));
    float lead = max(band(fract(lq.x), 0.0, 0.1, lw.x), band(fract(lq.y), 0.0, 0.07, lw.y)) * (1.0 - smoothstep(0.2, 0.7, max(lw.x, lw.y)));
    pane = mix(pane, vec3(0.06, 0.06, 0.08), max(lead, band(c.x, 0.5, 0.012, w.x)));
    if (mod(floor(fl / 128.0), 2.0) > 0.5) pane = mix(vec3(0.16, 0.19, 0.23), vec3(0.06, 0.06, 0.08), lead); // (a town hall's tower, a mosque: plain leaded glass)
    detail = mix(detail, pane, win);
    gw *= 1.0 - win;
    stained = pow(pane * 1.6, vec3(2.2)) * vec3(1.0, 0.85, 0.65) * win * uNight * 0.8 * (1.0 - far);
  }
  // STREET DRESSING at eye level, the urban-anime layer: roller shutters, layered posters, graffiti and hazard
  // stripes on the walls that aren't shopfront glass. A lot of it, in loud accents over the muted city; houses keep their
  // fronts clean, and so do the buildings beside a monument (128).
  if (s < 0.5 && vg > 0.0 && vg < G && st < 7.5 && !house && !top && !door && mod(floor(fl / 128.0), 2.0) < 0.5) {
    float r2 = hh(id + seed * 13.1 + 0.37), r3 = hh(id * 2.3 + seed * 7.7);
    // is this whole bay bare at eye level? (no window in it, or one set high up, or a shop's shutter down)
    bool shut = shopG && pick(floor(uv.x / 2.0), seed, 5.0) < uShut;
    bool bare = shopG ? shut : !can || a.y * G > 3.2, paint = !shopG || shut;
    float mv = fwidth(vg);
    // paint and paper go on the wall, clear of the window with its frame and sill
    vec2 wa0 = vec2(a.x - fw, a.y - fw * 3.0), wa1 = b + fw;
    float wm = shopG ? 1.0 - max(win, fascia) : bare ? 1.0 : 1.0 - box2(c, wa0, wa1, w);
    if (bare && r2 < 0.26 && !haus && !shopG) { // a roller shutter, ribbed, often tagged
      float sh = box2(vec2(c.x, vg), vec2(0.06, 0.0), vec2(0.94, min(G * 0.72, 3.0)), vec2(w.x, mv));
      vec3 sc = mix(vec3(0.62, 0.64, 0.66), accent(r3) * 0.55 + 0.25, step(0.7, r3));
      sc *= 0.86 + 0.14 * band(fract(vg / 0.09), 0.5, 0.5, mv / 0.09);
      detail = mix(detail, sc, sh);
    }
    // the bare strip each side of a window, in bays: a poster is hung there only where a whole one fits
    float side = wa0.x - 0.05;
    if (r2 > 0.3 && r2 < 0.58 && paint && (bare || side * bwm > 0.3)) { // a cluster of posters, pasted over each other
      for (int k = 0; k < 3; k++) {
        float fk = float(k), rk = hh(id + vec2(fk * 3.1, seed));
        vec2 p0 = vec2(0.12 + fk * 0.26 + rk * 0.05, 1.05 + rk * 0.3), sz = vec2(0.22 + rk * 0.06, 0.75 + rk * 0.3);
        if (!bare) { // (beside a window: one on either side of it at most)
          if (k == 2 || rk < 0.35) continue;
          sz = vec2(side, side * bwm * 1.42);
          p0.x = k == 0 ? 0.025 : 0.975 - side;
        }
        vec2 q = vec2((c.x - p0.x) / sz.x, (vg - p0.y) / sz.y);
        float pst = box2(q, vec2(0.0), vec2(1.0), vec2(w.x / sz.x, mv / sz.y));
        vec3 pc = mix(vec3(0.95, 0.93, 0.88), accent(rk + fk * 0.37), step(0.55, q.y));
        pc = mix(pc, vec3(0.1, 0.08, 0.12), band(q.y, 0.66, 0.07, 0.01) * step(0.1, q.x) * step(q.x, 0.8));              // headline
        pc = mix(pc, vec3(0.25), step(q.y, 0.45) * step(0.15, q.y) * band(fract(q.y * 7.0), 0.5, 0.25, 0.05) * step(0.1, q.x) * step(q.x, 0.9 - 0.4 * hh(vec2(floor(q.y * 7.0), rk)))); // body text
        pc = mix(pc, accent(rk + 0.5), box2(q, vec2(0.55, 0.2), vec2(0.9, 0.45), vec2(0.01)) * step(0.5, rk));           // a graphic block
        detail = mix(detail, pc, pst * wm);
      }
    }
    // (between windows a tag fills the pier, from one window to the next, so it is picked by the pier, not the bay; one at
    // most in every seven bays, or the same writer's turned up twice on a wall)
    float tagU = bare ? floor(uv.x) : floor(uv.x + 0.5), tagAt = floor(pick(floor(tagU / 7.0), seed, 23.0) * 7.0);
    float rg = bare ? r2 : hh(vec2(floor(uv.x + 0.5), 1.0) + seed * 13.1 + 0.37);
    if (paint && abs(tagU - floor(tagU / 7.0) * 7.0 - tagAt) < 0.5 && (bare || side * bwm > 0.3 && uv.x > 0.5) && (rg > (haus ? 0.94 : 0.8) || (bare && !haus && rg < 0.1))) { // graffiti: chunky outlined lettering low on the wall
      vec2 gq = vec2(uv.x * 3.2 + seed * 11.0, vg * 1.4);
      float f = vn(gq) * 0.65 + vn(gq * 2.3 + 4.0) * 0.35;
      // (it closes up its outline short of a window, as a painter works round one, rather than being cut by the frame)
      if (!bare) {
        vec2 gd = max(wa0 - c, c - wa1) * vec2(bwm, G);
        f += 0.1 - 0.34 * (1.0 - smoothstep(0.02, 0.26, max(gd.x, gd.y)));
      }
      float zone = box2(vec2(c.x, vg), vec2(bare ? 0.04 : -1.0, 0.25), vec2(bare ? 0.96 : 2.0, 1.9), vec2(0.05, 0.12)) * wm;
      float fill = smoothstep(0.54, 0.56, f) * zone, edge = (smoothstep(0.49, 0.51, f) - smoothstep(0.54, 0.56, f)) * zone;
      float gk = bare ? r3 : rg * 5.0;
      vec3 g1 = accent(gk), g2 = accent(gk + 0.33);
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
      detail = mix(detail, accent(hh(floor(sq) + 1.7)), st2 * wm * (paint ? 1.0 : 0.0));
    }
  }
  if (top) { detail = wall * 1.08 * (1.0 - 0.3 * band(v, H + 0.02, 0.06, fwidth(v))); gw = 0.0; }
  // far away: the average of the pattern (the wall, and the glass's average light)
  float wa = can && !church ? clamp((b.x - a.x) * (b.y - a.y), 0.0, 1.0) : 0.0;
  alb = mix(detail, wall * (1.0 - wa), far);
  alb = pow(max(alb, 0.0), vec3(2.2));
  fEmit = glassRad * gw * (1.0 - far) + farGlass * wa * far + stained;
  if (lively) {
    // the street's glow on the walls: strong at the shopfronts, fading over the first ~5 storeys; tinted by the
    // signs (cool white, magenta, cyan), different along each building
    vec3 tint = mix(vec3(0.95, 0.95, 1.0), accent(seed * 3.7), 0.35);
    fEmit += pow(wall, vec3(2.2)) * tint * uNight * (0.55 * exp(-max(vg, 0.0) / 9.0) + 0.08) * (1.0 - gw);
  }
  gSpec = max(gw * (1.0 - far), wa * far) * (1.0 - 0.6 * far) * (towerG ? 1.5 : 1.0); // glass catches the sun in a tight glint (see TOON_LIGHT)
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
// the water's still level at a cell of its grid (earthWater.js surfData)
uniform sampler2D uQH; uniform float uQRef; uniform vec2 uQA, uQT; uniform mat2 uQJi;
float quayLv(ivec2 i) { vec4 t = texelFetch(uQH, i, 0); return uQRef + (floor(t.r * 255.0 + 0.5) * 65536.0 + floor(t.g * 255.0 + 0.5) * 256.0 + floor(t.b * 255.0 + 0.5) - 8388608.0) / 64.0; } // (as waterShaders.js dec)
void roadDry(inout vec3 alb) {
  // (whole numbers, the same at every corner, but interpolated they come out a hair off: 3.99999 for 4 flipped the
  // flags and the hashes below from pixel to pixel, a black speckle over the asphalt and holes in its paint)
  float cls = floor(vRd.x + 0.5), hw = vRd.y, lanes = floor(vRd.z + 0.5), fl = floor(vRd.w + 0.5);
  bool oneway = mod(fl, 2.0) > 0.5, am = mod(floor(fl / 2.0), 2.0) > 0.5, dense = mod(floor(fl / 4.0), 2.0) > 0.5, asia = fl > 7.5;
  float along = vRUv.y;
  float kd = floor(vKind + 0.5);
  float fwa = fwidth(along);
  // street-light pools at night, matching where the lamps / poles stand (every 32 m)
  float k = floor(along / 32.0);
  bool poles = (asia || am) && cls > 3.5 && cls < 6.5;
  bool lamps = (dense && cls < 5.5) || cls < 2.5 || poles;
  if (kd > 5.5) { // ---- a quay wall under a pavement: the stone courses and the weedy waterline of the banks (waterShaders.js BANK_FRAG)
    vec2 g = clamp((uQT + uQJi * (vPw.xz - uQA)) * 64.0, vec2(0.0), vec2(319.0)), gf = fract(g); // (the water's grid: HG cells a tile)
    ivec2 gi = ivec2(g);
    float h = vPw.y - mix(mix(quayLv(gi), quayLv(gi + ivec2(1, 0)), gf.x), mix(quayLv(gi + ivec2(0, 1)), quayLv(gi + ivec2(1, 1)), gf.x), gf.y);
    float top = vMg.y; // metres under the pavement's edge
    vec3 fn = cross(dFdx(vPw), dFdy(vPw));
    float al = abs(fn.x) > abs(fn.z) ? vPw.z : vPw.x;
    vec2 q = vec2(al / 1.5, h / 0.62); q.x += 0.5 * mod(floor(q.y), 2.0);
    vec2 o = fract(q), w = fwidth(q) + 0.02;
    float joint = max(1.0 - smoothstep(0.015, 0.03 + w.x, min(o.x, 1.0 - o.x)), 1.0 - smoothstep(0.03, 0.06 + w.y, min(o.y, 1.0 - o.y))) * (1.0 - smoothstep(0.3, 0.9, max(w.x, w.y)));
    // (darker than there: a road's surface is lit as flat ground, and this stands upright)
    alb = vec3(0.265, 0.26, 0.245) * (0.9 + 0.2 * hh(floor(q))) * (1.0 - 0.35 * joint);
    float r = vn(vec2(al * 0.35, h * 1.1)) * 0.6 + vn(vec2(al * 1.3, h * 2.6)) * 0.4;
    alb = mix(alb, vec3(0.06, 0.09, 0.045), 0.85 * (1.0 - smoothstep(0.2, 0.8, h + 0.3 * r - 0.1)));
    // the coping: one row of long pale stones, and its shadow on the wall
    float ft = fwidth(top), cj = band(fract(al / 1.2), 0.0, 0.02, fwidth(al) / 1.2) * near(fwidth(al), 0.3);
    alb *= 1.0 - 0.45 * smoothstep(0.42, 0.26, top);
    alb = mix(vec3(0.4, 0.39, 0.36) * (1.0 - 0.3 * cj), alb, smoothstep(0.26 - ft, 0.26 + ft, top));
    rEmit += alb * vec3(1.0, 0.82, 0.6) * lampPools() * uNight * 0.9;
    return;
  }
  if (kd > 4.5) { // ---- a raised road's earth bank, out in the open: rough mown grass, worn paler near the top
    vec2 gq = vPw.xz + vec2(vPw.y * 0.8, -vPw.y * 0.6); // (the slope's own surface, not its plan: no streaks down it)
    float gn = vn(gq * 0.45) * 0.6 + vn(gq * 2.3) * 0.4;
    vec3 grass = mix(vec3(0.3, 0.37, 0.19), vec3(0.4, 0.45, 0.24), gn);
    grass = mix(grass, vec3(0.48, 0.45, 0.33), 0.35 * smoothstep(0.65, 0.9, vn(gq * 0.12 + 7.0))); // dry patches
    alb = pow(grass * (0.92 + 0.12 * vn(gq * 9.0)), vec3(2.2));
    return;
  }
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
    // along a quay (vMg.y runs up to the pavement's width at that edge) it ends in the wall's coping stones
    if (vMg.y > 0.5) {
      float wd = cls < 3.5 ? 3.2 : 2.4, cop = smoothstep(wd - 0.45 - fwu, wd - 0.45 + fwu, u) * step(wd - 0.6, vMg.y);
      float cj = max(band(fract(along / 1.2), 0.0, 0.02, fwa / 1.2) * near(fwa, 0.3), 1.0 - smoothstep(0.0, 0.03 + fwu, abs(u - wd + 0.45)));
      pave = mix(pave, vec3(0.78, 0.77, 0.73) * (1.0 - 0.18 * cj), cop);
    }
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
    float edge = step(hw - 0.6, abs(x)) * step(x < 0.0 ? vMg.x : vMg.y, 0.5); // (none where that side runs into another such street)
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
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += rEmit;')
      // (alpha 2 to 3: ground that mirrors the street when wet, and how hard it is; see InkShader)
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor.a = vKind > 1.5 ? 2.6 : 3.0;');
  });
}

// ------------------------------------------------------------------ built structures: expressway, decks, walls
// The bridges, the expressway and everything concrete or steel about them (plateau.js, expressway.js, westExit.js).
// Each vertex says what its surface is and where it is on it: aSt = (kind, metres along, metres up from its foot,
// seed); its colour is the paint. Kinds:
//   71 a pedestrian deck's tiles    72 plain asphalt        73 a deck's soffit, light strips let into it
//   74 a road slab's underside      75 enamelled panels     76 cast concrete wall (formwork, stains, throw-ups)
//   79 plain paint                  81 glass                90 painted steel plate (stiffeners, bolted splices)
//   91 barrier concrete             92 sound wall louvres   93 a pier (hazard bands, paste-ups, rings)
//   94 clear sound wall panel       96 a lamp               100 a site hoarding printed as a comic strip
const STRUCT = /* glsl */ `
varying vec4 vSt;
vec3 sEmit = vec3(0.0);
float sline(float x, float wd) { float fw = fwidth(x); return band(fract(x), 0.0, wd, fw) + band(fract(x), 1.0, wd, fw); }
float sfade(float x, float per) { return 1.0 - smoothstep(per * 0.2, per * 0.5, fwidth(x)); }
vec3 hazard(float u, float v) { return mix(vec3(0.1, 0.09, 0.12), vec3(1.0, 0.8, 0.08), smoothstep(-0.04, 0.04, abs(fract((u + v) * 0.9) - 0.5) - 0.25)); }
// a throw-up: fat outlined letters with a drop of the second colour and a highlight
vec3 throwUp(vec3 c, vec2 q, float zone, float r) {
  float f = vn(q * 1.1) * 0.65 + vn(q * 2.6 + 4.0) * 0.35;
  float aa = fwidth(f) + 0.004;
  float fill = smoothstep(0.55 - aa, 0.55 + aa, f) * zone, ink = smoothstep(0.49 - aa, 0.49 + aa, f) * zone;
  vec3 g = mix(accent(r), accent(r + 0.34), smoothstep(0.3, 0.75, fract(q.y * 0.4 + r)));
  vec2 hp = fract(q * 5.0) - 0.5; // halftone in the fill
  g = mix(g, g * 0.72, (1.0 - smoothstep(0.24, 0.3, length(hp))) * sfade(q.x * 5.0, 1.0));
  g = mix(g, vec3(1.0), 0.75 * band(f, 0.63, 0.018, aa));
  return mix(mix(c, vec3(0.08, 0.06, 0.11), ink), g, fill);
}
void structure(inout vec3 alb) {
  float kd = floor(vSt.x + 0.5), u = vSt.y, v = vSt.z, sd = floor(vSt.w * 256.0 + 0.5) / 256.0; // (snapped: the hashes would turn interpolation noise into speckle)
  vec3 c = pow(alb, vec3(1.0 / 2.2));
  float grime = vn(vPw.xz * 0.35 + vPw.y * 0.4), fine = vn(vPw.xz * 2.7 + vPw.y * 2.1);
  float streak = smoothstep(0.55, 0.9, vn(vec2(u * 1.7, v * 0.12 + 3.0))); // run-off, down the face
  if (kd < 71.5) { // tiles: big pale slabs, a coloured course every few metres, a dark joint
    vec2 t = vec2(u, v) / 0.6, id = floor(t);
    c *= 0.94 + 0.1 * hh(id) + 0.05 * grime;
    float course = step(mod(id.y, 10.0), 0.5);
    c = mix(c, mix(vec3(0.86, 0.47, 0.32), vec3(0.24, 0.55, 0.6), step(0.5, hh(vec2(floor(id.y / 20.0), 3.0)))), course * 0.75);
    c *= 1.0 - 0.22 * max(sline(t.x, 0.05), sline(t.y, 0.05)) * sfade(t.x + t.y, 1.0);
  } else if (kd < 72.5) c *= 0.93 + 0.08 * grime + 0.05 * fine;
  else if (kd < 73.5) { // soffit panels and light strips
    vec2 t = vec2(u / 1.2, v / 2.4);
    c *= 0.95 + 0.06 * hh(floor(t));
    c *= 1.0 - 0.25 * max(sline(t.x, 0.03), sline(t.y, 0.015)) * sfade(t.x + t.y, 1.0);
    vec2 l = vec2(fract(u / 3.6) * 3.6 - 1.8, fract(v / 4.8) * 4.8 - 2.4);
    float lamp = box2(l, vec2(-0.09, -1.0), vec2(0.09, 1.0), vec2(fwidth(u), fwidth(v)));
    c = mix(c, vec3(0.97, 0.96, 0.9), lamp);
    sEmit = vec3(1.0, 0.93, 0.8) * lamp * mix(0.35, 1.25, uNight) + pow(c, vec3(2.2)) * vec3(1.0, 0.85, 0.65) * 0.22 * uNight;
  } else if (kd < 74.5) { // the slab over the girders: pour lines, damp blooms
    c *= 0.9 + 0.14 * grime;
    c *= 1.0 - 0.18 * sline(u / 4.0, 0.012) * sfade(u, 4.0);
    c = mix(c, c * vec3(0.8, 0.84, 0.86), smoothstep(0.55, 0.85, vn(vec2(u, v) * 0.22)));
  } else if (kd < 75.5) { // enamelled panels: some coloured, a dark reveal between, a bright top edge
    vec2 t = vec2(u / 1.8, v / 1.2), id = floor(t);
    float r = hh(id + sd);
    vec3 tint = mix(vec3(0.23, 0.56, 0.62), vec3(0.93, 0.52, 0.27), step(0.5, hh(vec2(floor(id.x / 9.0), sd))));
    c = mix(c, tint, step(0.86, r) * 0.85);
    c *= 0.96 + 0.05 * r;
    c *= 1.0 - 0.4 * max(sline(t.x, 0.02), sline(t.y, 0.025)) * sfade(t.x + t.y, 1.0);
    c = mix(c, c * 0.84, streak * 0.5);
  } else if (kd < 76.5) { // cast concrete: formwork boards, tie holes, rain streaks, and what the night left on it
    vec2 t = vec2(u / 1.8, v / 0.9), id = floor(t);
    c *= 0.93 + 0.07 * hh(id + sd) + 0.05 * fine;
    c *= 1.0 - 0.28 * max(sline(t.x, 0.012), sline(t.y, 0.025)) * sfade(t.x + t.y, 1.0);
    vec2 h = (abs(fract(t) - 0.5) - vec2(0.3, 0.0)) * vec2(1.8, 0.9);
    c *= 1.0 - 0.4 * (1.0 - smoothstep(0.035, 0.05, length(h))) * sfade(t.x, 0.3);
    c = mix(c, c * vec3(0.72, 0.74, 0.74), streak * 0.6);
    float bay = floor(u / 9.0), rb = hh(vec2(bay, 7.0 + sd));
    float edge = abs(fract(u / 9.0) - 0.5);
    if (rb < 0.62) c = throwUp(c, vec2(u, v) * 0.8 + rb * 40.0, box2(vec2(edge, v), vec2(-1.0, 0.25), vec2(0.4, 2.7), vec2(0.03, 0.12)), rb * 3.0);
    c = mix(c, hazard(u, v), step(v, 0.22) * step(-0.5, v));
  } else if (kd < 79.5) c *= 0.97 + 0.04 * fine;
  else if (kd < 81.5) { // glass: the sky in it, a painted streak
    vec3 V = normalize(cameraPosition - vPw), N = normalize(vNw);
    float F = 0.12 + 0.88 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.0);
    vec3 R = reflect(-V, N);
    c *= 0.75;
    sEmit = mix(uSkyH, uSkyZ, smoothstep(0.0, 0.5, R.y)) * F * 0.7 + vec3(1.0, 0.9, 0.72) * 0.3 * uNight;
    float dg = fract((u * 0.7 + v * 0.6) * 0.35);
    sEmit += uSkyH * 0.16 * (band(dg, 0.4, 0.1, 0.01) + band(dg, 0.55, 0.035, 0.01)) * (1.0 - uNight);
    gSpec = 1.0;
  } else if (kd < 90.5) { // painted steel: stiffeners every 1.5 m, a bolted splice every 12, rust at the seams
    float st = sline(u / 1.5, 0.05) * sfade(u, 1.5);
    c *= 1.0 - 0.2 * st;
    c = mix(c, min(c * 1.18, vec3(1.0)), sline(u / 1.5 + 0.06, 0.035) * sfade(u, 1.5));
    float sp = abs(fract(u / 12.0) - 0.5) * 12.0;
    float plate = 1.0 - smoothstep(0.55, 0.55 + fwidth(sp), sp);
    c = mix(c, c * 0.88, plate);
    vec2 b = fract(vec2(u, v) / 0.22) - 0.5;
    c = mix(c, c * 0.6, plate * (1.0 - smoothstep(0.2, 0.28, length(b))) * sfade(u, 0.22));
    c = mix(c, mix(c, vec3(0.55, 0.3, 0.2), 0.55), smoothstep(0.74, 0.9, vn(vec2(u * 0.9, v * 0.5 + sd))) * 0.8);
  } else if (kd < 91.5) { // barrier concrete
    c *= 0.94 + 0.08 * fine;
    c *= 1.0 - 0.35 * sline(u / 2.0, 0.018) * sfade(u, 2.0);
    c = mix(c, c * 0.78, streak * 0.45);
    float rf = box2(vec2(fract(u / 6.0) * 6.0 - 3.0, v), vec2(-0.09, 0.55), vec2(0.09, 0.7), vec2(fwidth(u), fwidth(v)) + 1e-3); // reflectors
    c = mix(c, vec3(1.0, 0.62, 0.1), rf);
    sEmit = vec3(1.0, 0.5, 0.08) * rf * uNight * 0.6;
  } else if (kd < 92.5) { // the sound wall: louvred panels in bays, the line's colours running through them in steps
    float bay = floor(u / 4.0), row = floor(v / 0.55);
    float k = hh(vec2(floor(bay / 5.0), sd));
    vec3 tc = k < 0.34 ? vec3(0.2, 0.56, 0.62) : k < 0.67 ? vec3(0.95, 0.55, 0.25) : vec3(0.88, 0.32, 0.45);
    float stairs = step(row, mod(bay, 5.0) - 0.5);
    c = mix(c, tc, stairs * 0.88);
    c *= 0.86 + 0.18 * smoothstep(0.2, 0.7, fract(v / 0.11)) * sfade(v, 0.11) + 0.09 * (1.0 - sfade(v, 0.11));
    c *= 1.0 - 0.45 * max(sline(u / 4.0, 0.02) * sfade(u, 4.0), sline(v / 0.55, 0.04) * sfade(v, 0.55));
    c = mix(c, c * 0.8, streak * 0.35);
  } else if (kd < 93.5) { // a pier: hazard bands at the foot, posters and tags above them, pour rings up the shaft
    c *= 0.93 + 0.1 * grime + 0.04 * fine;
    c *= 1.0 - 0.2 * sline(v / 1.5, 0.02) * sfade(v, 1.5);
    c = mix(c, c * vec3(0.74, 0.76, 0.78), streak * 0.55);
    c = throwUp(c, vec2(u * 1.3, v) + sd * 17.0, box2(vec2(0.0, v), vec2(-1.0, 1.55), vec2(1.0, 3.3), vec2(0.1, 0.12)) * step(0.3, hh(vec2(sd, 2.0))), sd * 5.0);
    c = mix(c, hazard(u, v), step(v, 1.3) * step(0.0, v));
    c = mix(c, vec3(0.95), band(v, 1.36, 0.1, fwidth(v)));
  } else if (kd < 94.5) { // clear panels: pale blue-green, the sky through them
    float fr = max(sline(u / 2.0, 0.035) * sfade(u, 2.0), sline(v / 1.0, 0.05));
    float dg = fract((u + v) * 0.35);
    sEmit = mix(uSkyH, uSkyZ, 0.25) * (0.3 + 0.2 * band(dg, 0.5, 0.16, 0.02)) * (1.0 - fr);
    c = mix(c * 0.62, vec3(0.42, 0.47, 0.5), fr);
  } else if (kd < 96.5) { sEmit = alb * mix(0.55, 1.5, uNight); } // (bright, with a small halo: at 4.0 a hall of them was white fog)
  else { // a hoarding: white steel sheets printed right across with a comic strip (panels, dots, bursts, speed lines)
    float pw = 5.4, pi = floor(u / pw), r = hh(vec2(pi, 3.0 + sd)), r2 = hh(vec2(pi, 9.0 + sd));
    vec2 q = vec2(fract(u / pw) * pw - pw * 0.5, v - 1.5);
    q.x += q.y * (r2 - 0.5) * 0.5;
    vec3 a1 = accent(r), a2 = accent(r + 0.5);
    float ang = atan(q.y + 0.4, q.x - (r2 - 0.5) * 2.0), rad = length(q - vec2((r2 - 0.5) * 2.0, -0.4));
    vec3 art;
    if (r < 0.36) { // a burst over dots
      vec2 hp = fract((q * mat2(0.8, 0.6, -0.6, 0.8)) / 0.16) - 0.5;
      art = mix(a1, a2, 1.0 - smoothstep(0.0, 0.05, length(hp) - 0.12 - 0.12 * (q.y + 1.5) / 3.0));
      float sp = 0.85 + 0.35 * abs(fract(ang * 2.228) - 0.5) * 2.0;
      art = mix(art, vec3(0.08, 0.06, 0.1), 1.0 - smoothstep(sp + 0.1, sp + 0.13, rad));
      art = mix(art, vec3(1.0, 0.97, 0.88), 1.0 - smoothstep(sp, sp + 0.03, rad));
      art = mix(art, a1, (1.0 - smoothstep(0.03, 0.05, abs(q.y + 0.4 + (q.x) * 0.25) - 0.12)) * step(rad, 0.62));
    } else if (r < 0.7) { // speed lines
      float n = vn(vec2(ang * 11.0, 2.0 + sd));
      art = mix(vec3(1.0, 0.97, 0.88), a1, smoothstep(0.48, 0.52, n) * smoothstep(0.5, 1.6, rad));
      art = mix(art, vec3(0.08, 0.06, 0.1), smoothstep(0.66, 0.69, n) * smoothstep(0.7, 1.3, rad));
      art = mix(art, a2, 1.0 - smoothstep(0.42, 0.45, rad)); art = mix(art, vec3(0.08, 0.06, 0.1), band(rad, 0.47, 0.07, 0.01));
    } else art = throwUp(a1 * 0.35 + 0.62, q * 1.1 + r * 30.0, 1.0, r2);
    float gut = max(step(pw * 0.5 - 0.09, abs(fract(u / pw) * pw - pw * 0.5)), max(step(v, 0.3), step(2.75, v)));
    c = mix(art, vec3(0.95, 0.95, 0.93), gut);
    c = mix(c, hazard(u, v), step(v, 0.22));
    c *= 1.0 - 0.14 * sline(u / 0.9, 0.03) * sfade(u, 0.9); // the sheets' joints
    c *= 0.97 + 0.03 * fine;
  }
  alb = pow(max(c, 0.0), vec3(2.2));
  sEmit += alb * vec3(1.0, 0.82, 0.6) * uNight * 0.06; // the city's own glow on it after dark
}`;
export function structMaterial(U, ramp, opts = {}) { // (opts: a polygon offset, for paint lying on a road)
  const m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp, ...opts });
  m.name = 'plt-struct';
  return bind(m, U, (sh) => {
    vertexPatch(sh, 'attribute vec4 aSt; varying vec4 vSt;', 'vSt = aSt;');
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `${COMMON}\n${ACCENT_GLSL}\n${STRUCT}\nvoid main() {`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n  structure(diffuseColor.rgb);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += sEmit;')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  if (vSt.x > 70.5 && vSt.x < 72.5) gl_FragColor.a = 2.6; // (deck tiles and asphalt mirror when wet, like the roads)');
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
// solid: no near dissolve (kerbs: they lie on the ground, and dissolving they left a dark slot along the pavement)
export function propMaterial(U, ramp, { solid = false, ...opts } = {}, name = 'osm-prop') {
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
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', `${COMMON}\nvoid main() {\n${solid ? '' : NEAR_FADE}`);
    // (the replica's own paving mirrors when wet, its lawns don't; see InkShader)
    if (name === 'plt-ground') sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  if (diffuseColor.g < max(diffuseColor.r, diffuseColor.b) + 0.02) gl_FragColor.a = 2.6;');
  });
}
// THE PLANTS (src/render/veg): the prop toon with the leaf atlas cut out by its alpha, both faces of the cards drawn
// with the crown's own normals (so a crown shades as one rounded mass), swaying in the wind (aWind), and a little
// light let through the leaves on the side turned from the sun
export function foliageMaterial(U, ramp, map) {
  const m = new THREE.MeshToonMaterial({ gradientMap: ramp, map, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true });
  m.name = 'osm-foliage';
  return bind(m, U, (sh) => {
    patchFoliage(sh);
    vertexPatch(sh);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', `${COMMON}\nvoid main() {\n${NEAR_FADE}`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n  reflectedLight.indirectDiffuse += diffuseColor.rgb * uAmb * 0.25;');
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
  k = k < 0.25 ? 0.0 : k;
  p.xy = aCard.xy + (p.xy - aCard.xy) * vec2(k, k * tall); p.z *= mix(0.6, 1.0, k);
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
export function glowMaterial(U, ramp) {
  const m = new THREE.MeshToonMaterial({ gradientMap: ramp, vertexColors: true, emissive: 0xffffff, emissiveIntensity: 0.4 });
  m.name = 'osm-glow';
  return bind(m, U, (sh) => {
    vertexPatch(sh);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', `${COMMON}\nvoid main() {\n${NEAR_FADE}`)
      .replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = emissive * vColor.rgb;');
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
