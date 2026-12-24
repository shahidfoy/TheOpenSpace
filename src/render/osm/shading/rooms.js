import { GLSL_UTIL, ACCENT_GLSL } from './common.js';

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
