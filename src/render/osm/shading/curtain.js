// THE OFFICE BLOCKS (facade.js styles 0 and 1): above the street a block of glass is one of nine real kinds of curtain
// wall, in one of eight colour ideas, both picked per building. Everything that stands proud of the glass (posts, fins,
// slab edges, sunshades) has true depth: the view ray is followed from the wall's face back to the pane, so as you walk
// a fin hides the glass behind it and you see the underside of a ledge from the street. Needs GLSL_UTIL, ROOM_GLSL,
// pick() and glassRefl().

// ---- what is behind the pane of an office floor. Whole floors are let to one trade, so a floor has one kind of
// ceiling, light and furniture, and the floor above it another. From the street you look up: the ceiling is what you
// see most of, and it carries the difference
export const FLOOR_GLSL = /* glsl */ `
// prog: 0 desks under light panels, 1 desks under long tubes, 2 a restaurant or lounge (timber, hanging lamps), 3 a
// studio (dark ceiling, one coloured wall), 4 stores and meeting rooms (shelves, a few spots). ro, rd, S as in roomRad
vec3 floorRad(vec3 ro, vec3 rd, vec3 S, vec2 rid, float prog, float on, vec3 lampL, vec3 acc, float lod) {
  float h0 = hh(rid + 0.17), h1 = hh(rid * 1.9 + 3.3), pf = 1.0 - lod;
  vec3 tp = (step(0.0, rd) * S - ro) / rd;
  float t = min(min(tp.x, tp.y), tp.z);
  vec3 p = ro + rd * t, alb, em = vec3(0.0);
  bool lounge = prog > 1.5 && prog < 2.5, studio = prog > 2.5 && prog < 3.5, desks = prog < 1.5;
  float up = 0.0;
  if (t == tp.y && rd.y > 0.0) { // the ceiling
    up = 1.0;
    float L = 0.0;
    if (prog < 0.5) { // light panels, in pairs with gaps, not a chequer
      vec2 q = p.xz / vec2(2.4, 1.8), f = fract(q);
      L = mix(box2(f, vec2(0.12, 0.3), vec2(0.62, 0.62), vec2(0.03)) * step(0.22, hh(floor(q) + rid)), 0.13, lod);
      alb = vec3(0.8, 0.81, 0.8) * (1.0 - 0.12 * pf * band(fract(p.x / 0.6), 0.5, 0.06, 0.02));
    } else if (prog < 1.5) { // long tubes, along the glass or straight in from it
      float a = h0 < 0.5 ? p.z / 1.7 : p.x / 2.2;
      L = mix(band(fract(a), 0.5, 0.09, 0.015), 0.1, lod);
      alb = vec3(0.74, 0.76, 0.78);
    } else if (lounge) { // timber slats
      alb = vec3(0.6, 0.44, 0.3) * (1.0 - 0.4 * pf * band(fract(p.x / 0.3), 0.5, 0.35, 0.08));
      L = 0.05;
    } else { // services painted dark, spots on a track
      alb = vec3(0.16, 0.16, 0.2);
      alb = mix(alb, studio ? acc : vec3(0.5, 0.52, 0.55), 0.7 * band(p.z, 2.1, 0.5, 0.03)); // a duct
      L = mix(1.0 - smoothstep(0.1, 0.13, length(vec2(fract(p.x / 1.5) * 1.5 - 0.75, p.z - 1.1))), 0.04, lod) * 1.4;
    }
    em = lampL * on * L * mix(0.9, 1.25, uNight);
  } else if (t == tp.y) alb = lounge ? vec3(0.42, 0.28, 0.18) : vec3(0.32, 0.34, 0.38);
  else if (t == tp.z) { // the back wall: now and then in the house colour, a door, a board
    alb = studio ? acc : lounge ? mix(vec3(0.66, 0.5, 0.38), acc, 0.3 * step(0.5, h1)) : mix(vec3(0.74, 0.73, 0.7), acc, step(0.6, h1) * 0.75);
    alb = mix(alb, alb * 0.5, step(fract(p.x / 4.5 + h1) * 4.5, 1.0) * step(p.y, 2.2));
    if (prog > 3.5) alb = mix(alb, vec3(0.42, 0.34, 0.28) * (0.6 + 0.7 * hh(floor(vec2(p.x / 0.5, p.y / 0.55)) + rid)), pf * step(0.1, fract(p.y / 0.55)));
  } else alb = lounge ? vec3(0.6, 0.45, 0.33) : vec3(0.72, 0.72, 0.7);
  // what stands on the floor, in two rows, one behind the other
  for (int k = 0; k < 2; k++) {
    float z0 = 1.2 + h1 * 0.6 + float(k) * 2.6, ts = (z0 - ro.z) / rd.z;
    if (ts <= 0.0 || ts >= t) continue;
    vec3 q = ro + rd * ts;
    float cell = floor(q.x / 1.6 + h0), x = (fract(q.x / 1.6 + h0) - 0.5) * 1.6, r = hh(vec2(cell, float(k)) + rid);
    vec3 c = vec3(0.0); float m = 0.0;
    if (desks) {
      if (q.y < 0.74) { m = 1.0; c = vec3(0.3, 0.31, 0.34); }
      if (r > 0.25 && abs(x - 0.3) < 0.3 && q.y > 0.8 && q.y < 1.2) { m = 1.0; c = vec3(0.05); em = mix(em, mix(vec3(0.25, 0.5, 0.9), vec3(0.8, 0.86, 0.9), r) * 0.42 * step(0.01, on), 1.0); }
    } else if (lounge) {
      if (q.y < 0.76 && abs(x) < 0.45 && (q.y > 0.7 || abs(x) < 0.05)) { m = 1.0; c = vec3(0.3, 0.18, 0.1); }
      float ld = length(vec2(x, (q.y - S.y + 0.85) * 1.3)); // a hanging lamp over every table
      if (ld < 0.24) { m = 1.0; c = vec3(0.9, 0.7, 0.4); em = lampL * vec3(1.0, 0.82, 0.52) * on * 1.5; }
      else if (abs(x) < 0.015 && q.y > S.y - 0.85) { m = pf; c = vec3(0.08); }
    } else if (!studio && q.y < 1.1 + r * 0.9 && abs(x) < 0.7) { m = 1.0; c = mix(vec3(0.6, 0.5, 0.38), acc, step(0.75, r)); }
    // someone there: standing by the window, sitting at a desk or a table
    float ph = desks || lounge ? 1.25 : 1.62;
    if (on > 0.0 && hh(vec2(cell, float(k) + 5.0) + rid) > (k == 0 ? 0.62 : 0.5)) {
      float px = x + 0.25;
      if (length(vec2(px, q.y - ph)) < 0.115 || (abs(px) < 0.21 - 0.06 * smoothstep(ph - 0.35, ph - 0.12, q.y) && q.y < ph - 0.12 && q.y > ph - 0.75)) { m = 1.0; c = q.y > ph - 0.1 ? vec3(0.12, 0.09, 0.1) : r < 0.1 ? acc : r < 0.45 ? vec3(0.85, 0.85, 0.83) : vec3(0.16, 0.18, 0.26); em = vec3(0.0); }
    }
    if (m > 0.5) { t = ts; p = q; alb = c; up = 0.0; break; }
  }
  alb = pow(alb, vec3(2.2));
  vec3 day = (uAmb * 0.2 + uSunTint * 0.05) * (1.0 - uNight) * (0.25 + 0.75 * exp(-p.z / 2.5));
  vec3 L = day + lampL * on * mix(0.4, 1.25, uNight) * (up > 0.5 ? 0.6 : 1.0) * (0.75 + 0.25 * p.y / S.y) + vec3(0.012, 0.013, 0.02) * uNight;
  // (its far corners darker)
  return alb * L * (0.6 + 0.4 * smoothstep(0.0, 0.8, min(S.z - p.z + 0.2, S.y - p.y + up))) + em;
}
`;

export const CURTAIN_GLSL = /* glsl */ `
// a building's colour idea: its frame, the panels between, what its glass does to the sky, its one accent
void houseOf(float seed, vec3 wall, out vec3 frame, out vec3 panel, out vec3 coat, out vec3 acc) {
  float q = floor(pick(5.0, seed, 61.0) * 4.0);
  if (dot(wall, vec3(0.333)) < 0.5) { // the dark ones
    if (q < 0.5)      { frame = vec3(0.17, 0.2, 0.29);  panel = vec3(0.2, 0.32, 0.4);   coat = vec3(0.62, 0.98, 1.0);  acc = vec3(1.0, 0.42, 0.16); }
    else if (q < 1.5) { frame = vec3(0.42, 0.28, 0.2);  panel = vec3(0.3, 0.21, 0.18);  coat = vec3(1.0, 0.86, 0.68);  acc = vec3(0.98, 0.76, 0.3); }
    else if (q < 2.5) { frame = vec3(0.19, 0.23, 0.23); panel = vec3(0.14, 0.34, 0.31); coat = vec3(0.6, 1.0, 0.86);   acc = vec3(0.95, 0.86, 0.36); }
    else              { frame = vec3(0.42, 0.17, 0.17); panel = vec3(0.33, 0.24, 0.3); coat = vec3(0.86, 0.84, 1.0);  acc = vec3(1.0, 0.52, 0.42); }
  } else {
    if (q < 0.5)      { frame = vec3(0.93, 0.92, 0.88); panel = vec3(0.3, 0.52, 0.7);   coat = vec3(0.72, 0.93, 1.0);  acc = vec3(1.0, 0.45, 0.18); }
    else if (q < 1.5) { frame = vec3(0.78, 0.47, 0.34); panel = vec3(0.88, 0.78, 0.64); coat = vec3(0.74, 0.95, 0.98); acc = vec3(0.16, 0.52, 0.56); }
    else if (q < 2.5) { frame = vec3(0.66, 0.79, 0.74); panel = vec3(0.25, 0.47, 0.45); coat = vec3(0.68, 1.0, 0.92);  acc = vec3(0.98, 0.8, 0.32); }
    else              { frame = vec3(0.74, 0.77, 0.84); panel = vec3(0.42, 0.41, 0.6);  coat = vec3(0.86, 0.88, 1.0);  acc = vec3(0.95, 0.36, 0.5); }
  }
  // (what the survey or the map says of its colour still counts)
  frame = mix(frame, wall, 0.3); panel = mix(panel, wall, 0.15);
}
// the posts (or slabs) across a coordinate: 1 on one, half-width hw, one every per, averaged once too fine to draw
float bars(float q, float hw, float per, float fw) {
  float a = abs(q - per * floor(q / per + 0.5));
  return mix(1.0 - smoothstep(hw - fw, hw + fw, a), 2.0 * hw / per, smoothstep(0.2, 0.5, fw / per));
}
// how far in along the ray to the side of the next bar; 1e3: none
float barHit(float q, float dq, float hw, float per) {
  q -= per * floor(q / per + 0.5);
  float d = dq > 0.0 ? (q < 0.0 ? -hw - q : per - hw - q) : (q > 0.0 ? q - hw : q + per - hw);
  return max(d, 0.0) / max(abs(dq), 1e-4);
}
// uv: bays and metres up the level storeys (0 at the top of the ground floor), wu, wv: how much of each a pixel is.
// Gives the wall in display colour; the light in the glass goes to fEmit
vec3 curtain(vec2 uv, float wu, float wv, float st, float seed, float top, float vg, vec3 wall, vec3 V, vec3 N, float sgn, vec3 rdl, vec2 ends, bool lively, bool plain, bool tiled) {
  bool tower = st < 0.5;
  float bwm = tower ? 1.5 : 1.8, fh = tower ? 3.8 : 3.6, dayK = 1.0 - uNight;
  float X = uv.x * bwm, Y = uv.y;
  vec2 w = max(vec2(wu * bwm, wv), vec2(1e-3)); float mpp = max(w.x, w.y);
  vec3 frame, panel, coat, acc;
  houseOf(seed, wall, frame, panel, coat, acc);
  // ---- which wall. Posts: one every pp metres, half-width pw; slabs: one every sp, half-height sw, their middle at so;
  // both stand dp proud of the glass. sill, head: the pane in its storey
  float fam = plain ? 3.0 : tower ? floor(pick(3.0, seed, 51.0) * 6.0) : 6.0 + floor(pick(3.0, seed, 52.0) * 3.0);
  float pp = 0.0, pw = 0.0, sp = 0.0, sw = 0.0, so = 0.0, dp = 0.0, sill = 0.05, head = 0.88;
  if (fam < 0.5)      { pp = bwm; pw = 0.06; dp = 0.42; head = 0.8; }                                     // fins, bay by bay
  else if (fam < 1.5) { sp = fh; sw = 0.22; dp = 0.7; so = -0.08; head = 0.9; }                          // slab edges run out as ledges
  else if (fam < 2.5) { pp = bwm * 2.0; pw = 0.2; sp = fh; sw = 0.26; so = -0.1; dp = 0.5; }              // an egg crate
  else if (fam < 3.5) { dp = 0.0; }                                                                       // flush: glass and coloured panels
  else if (fam < 4.5) { pp = bwm * 5.0; pw = 0.36; sp = fh * 3.0; sw = 0.45; so = -0.2; dp = 0.75; }      // a giant frame, three storeys to a field
  else if (fam < 5.5) { sp = fh / 4.0; sw = 0.06; dp = 0.34; }                                            // sunshade blades
  else {                                                                                                  // ribbons of window in a solid wall
    sp = fh; sw = 0.24 * fh; so = 0.1 * fh; dp = 0.32; sill = 0.34; head = 0.86;
    if (fam > 7.5) { pp = bwm * 2.0; pw = 0.42; } else if (fam > 6.5) { pp = bwm * 3.0; pw = 0.16; }
  }
  float relief = 1.0 - smoothstep(0.1, 0.32, mpp);
  dp *= relief;
  vec2 dr = rdl.xy / rdl.z;
  float s = floor(Y / fh);                                  // the storey on the wall's face
  // ---- the crown: what is left over the last whole storey. A louvred screen, a plain band, or glass run up past the roof
  float nS = max(floor((top + 0.05) / fh), 0.0), cy = Y - nS * fh, hc = top - nS * fh;
  // the wall's own ends, where they are known: a corner post
  float corner = ends.y > 3.0 ? 1.0 - smoothstep(0.34 - w.x, 0.34 + w.x, min(ends.x, ends.y - ends.x) * bwm) : 0.0;
  vec3 solid = tower ? frame : mix(wall, frame, 0.35);     // (an office keeps more of its own render or tile)
  // the cladding: sheets with a joint between, each hung a hair off true, so it takes the sky a little differently
  vec2 sj = vec2(X / (bwm * 2.0), Y / (fh * 0.5)), sf2 = w / vec2(bwm * 2.0, fh * 0.5);
  float jf = 1.0 - smoothstep(0.1, 0.4, max(sf2.x, sf2.y)), sheet = hh(floor(sj) + seed * 31.0);
  float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
  vec3 skyS = mix(uSkyH, uSkyZ, 0.35 + 0.5 * sheet);
  solid *= 1.0 + 0.07 * jf * (sheet - 0.5);
  if (tiled) { // small glazed tiles
    vec2 tq = vec2(X / 0.24, Y / 0.12); float tf = 1.0 - smoothstep(0.12, 0.45, max(w.x / 0.24, w.y / 0.12)), th = hh(floor(tq) + seed);
    solid *= 1.0 + tf * 0.14 * (th - 0.5);
    solid = mix(solid, solid * 0.8, tf * 0.6 * max(band(fract(tq.x), 0.0, 0.16, w.x / 0.24), band(fract(tq.y), 0.0, 0.2, w.y / 0.12)));
  } else solid *= 1.0 - 0.22 * jf * max(band(fract(sj.x), 0.0, 0.015, sf2.x), band(fract(sj.y), 0.0, 0.03, sf2.y));
  // (rain leaves its marks: streaks down from the top edge)
  solid *= 1.0 - 0.06 * smoothstep(0.55, 0.85, vn(vec2(X * 1.6, Y * 0.09 + seed * 20.0)));
  vec3 sheen = skyS * (0.03 + 0.3 * fres) * (tower ? 1.0 : 0.45);
  float shine = tiled ? 0.5 : tower ? 0.55 : 0.15;
  // the accent as a line of light round the crown of some of the tall ones, and up their corners
  float led = top > 16.0 && !plain && pick(9.0, seed, 71.0) < 0.42 ? 1.0 : 0.0;
  if (Y > nS * fh || top < fh) {
    float kind = pick(8.0, seed, 67.0);
    vec3 c = solid;
    if (hc > 1.1 && kind < 0.55) {
      float lv = cy / 0.32;
      c *= 0.72 + 0.34 * mix(smoothstep(0.3, 0.6, fract(lv)), 0.5, smoothstep(0.2, 0.5, w.y / 0.32));
      c *= 1.0 - 0.4 * bars(X, 0.04, bwm * 2.0, w.x);
    }
    c *= 1.0 - 0.45 * (1.0 - smoothstep(0.0, 0.3, cy));                                        // the set-back under it
    float cap = smoothstep(top - 0.34 - w.y, top - 0.34 + w.y, Y);
    c = mix(c, min(frame * 1.15 + 0.03, vec3(1.0)), cap);
    float ln = led * band(Y, top - 0.5, 0.12, w.y);
    c = mix(c, acc, ln);
    fEmit = sheen + pow(acc, vec3(2.2)) * ln * uNight * 0.9;
    gSpec = shine * 0.5;
    return c;
  }
  // ---- a terrace: on some blocks every so many storeys a stretch of floor is left open, planted, behind a glass rail
  float every = 4.0 + floor(pick(11.0, seed, 73.0) * 4.0), chunk = floor(uv.x / 8.0);
  bool terrace = tower && !plain && nS > 4.5 && s > 1.5 && pick(12.0, seed, 74.0) < 0.62 && mod(s + floor(seed * 7.0), every) < 0.5 && pick(chunk + s * 5.0, seed, 75.0) < 0.6;
  if (terrace) {
    float x = X - chunk * 8.0 * bwm, y = Y - s * fh, W = 8.0 * bwm;
    float open_ = box2(vec2(x, y), vec2(0.25, 0.12), vec2(W - 0.25, fh - 0.42), w);
    vec3 ro = vec3(clamp(x, 0.26, W - 0.26), clamp(y, 0.13, fh - 0.43), 0.0), S = vec3(W - 0.25, fh - 0.42, 2.4);
    vec3 tp = (vec3(rdl.x > 0.0 ? S.x : 0.25, rdl.y > 0.0 ? S.y : 0.12, S.z) - ro) / rdl;
    float t = min(min(tp.x, tp.y), tp.z); vec3 p = ro + rdl * t, c, e = vec3(0.0);
    vec3 warm = vec3(1.0, 0.62, 0.3) * uNight; float leafLod = 1.0 - smoothstep(0.05, 0.11, mpp);
    float dl = leafLod * (1.0 - smoothstep(0.1, 0.13, length(vec2(fract(p.x / 2.0) * 2.0 - 1.0, p.z - 1.0)))) * relief;
    if (t == tp.y && rdl.y > 0.0) { c = vec3(0.62, 0.42, 0.27) * (1.0 - 0.25 * relief * band(fract(p.x / 0.4), 0.5, 0.12, 0.05)); e = warm * (0.13 + 1.4 * dl); }
    else if (t == tp.y) c = vec3(0.6, 0.55, 0.48);
    else if (t == tp.z) { float gl = box2(vec2(fract(p.x / 1.8) * 1.8, p.y), vec2(0.06, 0.2), vec2(1.74, 2.6), vec2(0.02)); c = mix(solid, vec3(0.2, 0.27, 0.32), gl); e = warm * 0.42 * gl; }
    else c = solid * 0.8;
    c *= t == tp.y && rdl.y > 0.0 ? 0.7 : 0.8;
    // two rows of green, the far one little trees (far off, only a soft green hem: leaf by leaf it was a row of specks)
    if (leafLod < 0.01) c = mix(c, vec3(0.3, 0.46, 0.25), 0.8 * step(y, 0.95));
    else for (int k = 0; k < 2; k++) {
      float z0 = k == 0 ? 0.35 : 1.3; vec3 q = ro + rdl * (z0 / rdl.z);
      if (z0 / rdl.z > t) break;
      float lf = vn(q.xy * 7.0) * 0.6 + vn(q.xy * 17.0) * 0.4, g;
      if (k == 0) g = step(q.y, 0.45 + 0.75 * vn(vec2(q.x * 0.9, s + seed * 9.0)) + 0.35 * (lf - 0.5));
      else { float i = floor(q.x / 2.6), hx = hh(vec2(i, s) + seed); vec2 d = vec2((fract(q.x / 2.6) - 0.5) * 2.6, q.y - 1.75 - 0.3 * hx); g = hx > 0.3 ? max(step(length(d) + 0.45 * (lf - 0.5), 0.72), step(abs(d.x), 0.04) * step(d.y, 0.0)) : 0.0; }
      if (g > 0.5) { c = mix(vec3(0.16, 0.33, 0.22), vec3(0.45, 0.62, 0.25), smoothstep(0.35, 0.65, lf)) * (k == 0 ? 1.0 : 0.85); e = warm * vec3(0.5, 0.5, 0.25) * 0.12; break; }
    }
    float rail = step(y, 1.15) * step(0.12, y); // the glass rail, a bright line of handrail on it
    vec3 rf = glassRefl(reflect(-V, N), N, seed);
    e = mix(e, e * 0.8 + rf * coat * 0.22, rail);
    c = mix(c, frame, band(y, 1.15, 0.07, w.y));
    fEmit = e * open_ + sheen * (1.0 - open_);
    gSpec = shine * (1.0 - open_);
    return mix(solid, c, open_);
  }
  // ---- the wall's face, then the ray on past it to a post's side, a slab's underside, or the glass
  float front = 0.0;
  if (pp > 0.0) front = bars(X, pw, pp, w.x);
  if (sp > 0.0) front = max(front, bars(Y - so, sw, sp, w.y));
  front = max(front, corner);
  float zp = pp > 0.0 && dp > 0.01 ? barHit(X, dr.x, pw, pp) : 1e3, zs = sp > 0.0 && dp > 0.01 ? barHit(Y - so, dr.y, sw, sp) : 1e3;
  float z = min(dp, min(zp, zs));
  vec2 q = vec2(X, Y) + dr * z;                             // where it lands
  vec3 c = solid; vec3 glow = vec3(0.0); float gw = 0.0;
  if (z < dp - 1e-4) { // a side: posts in half light, undersides in shade and warm from below after dark
    c = solid * (zp < zs ? 0.7 : dr.y > 0.0 ? 0.52 : 1.05);
    glow = sheen * 0.4;
  } else {
    s = floor(q.y / fh);
    float bay = floor(q.x / bwm), cx = fract(q.x / bwm), yf = q.y / fh - s;
    vec2 id = vec2(bay, s), wf = vec2(w.x / bwm, w.y / fh);
    float far = smoothstep(0.22, 0.6, max(wf.x, wf.y));
    // the mullions: thin at every bay; on the flush walls a transom too, at a height that steps from bay to bay
    float mul = bars(q.x, tower ? 0.032 : 0.045, bwm, w.x);
    if (fam > 2.5 && fam < 3.5) mul = max(mul, band(yf, 0.3 + 0.12 * floor(hh(vec2(bay, seed)) * 3.0), 0.02, wf.y));
    if (fam > 3.5 && fam < 4.5) mul = max(mul, band(yf, 0.88, 0.06, wf.y));
    float pane = smoothstep(sill - wf.y, sill + wf.y, yf) * (1.0 - smoothstep(head - wf.y, head + wf.y, yf));
    // coloured panels among the panes: in runs that step sideways floor by floor, one in a while in the accent
    float pk = 0.0, r = pick(floor((bay + s * 2.0) / 2.0) + mod(s, 16.0) * 37.0, seed, 81.0);
    if (fam > 2.5 && fam < 3.5 && !plain) pk = step(r, 0.34);
    float ar = step(pick(bay + mod(s, 16.0) * 29.0, seed, 83.0), 0.022) * step(sp, fh) * (plain || !tower ? 0.0 : 1.0);
    vec3 pc = mix(panel, mix(panel, frame, 0.5), step(0.17, r));
    pc = mix(pc, acc, ar * 0.85);
    c = mix(panel * (0.92 + 0.12 * hh(id + 3.0)), pc, max(pk, ar) * pane);
    pane *= 1.0 - max(pk, ar);
    c = mix(c, frame * 0.8, mul);
    glow = sheen * 0.8 * (1.0 - pane);
    gw = pane * (1.0 - mul);
    // ---- who has this floor: all of it, part of it, or dark. Lights go by floors, not window by window: that is the
    // rhythm of a real block after dark
    float fr = pick(s + 3.0, seed, 91.0), busy = (lively ? 0.62 : 0.42) + 0.3 * pick(2.0, seed, 92.0);
    float tw = 5.0 + floor(pick(s, seed, 93.0) * 6.0), ten = floor((bay + 100.0 + floor(fr * 5.0)) / tw);
    float tr = pick(ten + s * 7.0, seed, 94.0);
    float on = fr < busy * 0.5 ? 1.0 : fr < busy + 0.25 ? step(tr, 0.55) : step(tr, 0.07);
    on = mix(step(tr, 0.72), on, uNight) * (0.6 + 0.4 * tr);
    float pr = pick(s + 9.0, seed, 95.0), prog = s < 0.5 && lively ? (pr < 0.6 ? 2.0 : 3.0) : pr < 0.34 ? 0.0 : pr < 0.66 ? 1.0 : pr < 0.82 ? 2.0 : pr < 0.92 ? 3.0 : 4.0;
    if (s < 0.5 && lively) on = 0.9; // (the floor over the shops is a restaurant or a studio, open late)
    vec3 lampC = prog > 1.5 && prog < 2.5 ? vec3(1.0, 0.85, 0.64) : prog > 2.5 && prog < 3.5 ? mix(vec3(1.0, 0.9, 0.85), acc, 0.4) : fr * 7.0 - floor(fr * 7.0) < 0.55 ? vec3(1.0, 0.88, 0.7) : vec3(0.84, 0.93, 1.0);
    vec3 lampL = pow(lampC, vec3(2.2));
    // the pane: what it mirrors
    vec3 T0 = normalize(vec3(-N.z, 0.0, N.x) + vec3(1e-5, 0.0, 0.0));
    vec3 Np = normalize(N + T0 * (hh(id * 1.31 + seed) - 0.5) * 0.03 * (1.0 - far) + vec3(0.0, (hh(id * 2.17 + seed) - 0.5) * 0.03 * (1.0 - far), 0.0));
    vec3 refl = glassRefl(reflect(-V, Np), N, seed) * mix(coat, vec3(1.0), 0.15);
    refl = max(mix(vec3(dot(refl, vec3(0.2126, 0.7152, 0.0722))), refl, 1.0 + dayK * mix(0.5, -0.05, smoothstep(0.045, 0.12, mpp))), 0.0); // (painted glass: the colour of the sky before its brightness; calmer down the street, or whole towers were one flat cyan)
    // (long strokes of light down the whole face, on the slant all our print is cut on. They slide as you walk past)
    float sl = (q.x * sgn + q.y * 0.2126) / 13.0 + dot(V, T0) * 1.6 + seed * 5.0, sw2 = mpp / 13.0 + 0.004;
    refl *= 1.0 + dayK * (0.5 * band(fract(sl), 0.5, 0.24, sw2) + 0.32 * band(fract(sl), 0.72, 0.05, sw2));
    float F0 = mix(tower ? 0.5 : 0.34, tower ? 0.26 : 0.18, uNight), F = F0 + (1.0 - F0) * pow(1.0 - clamp(dot(Np, V), 0.0, 1.0), 5.0);
    vec3 trans = mix(vec3(0.66, 0.74, 0.76), coat, 0.35) * mix(tower ? 0.78 : 0.95, 1.0, uNight);
    vec3 dayIn = (uAmb * 0.2 + uSunTint * 0.05) * dayK;
    vec3 rad = dayIn * 0.16 + lampL * on * (prog > 2.5 ? 0.16 : 0.26);
    if (gw * (1.0 - far) > 0.002) {
      float nb = tw, rx = (bay + 100.0 + floor(fr * 5.0) - ten * tw + cx) * bwm;
      vec3 S = vec3(nb * bwm, head * fh + 0.04, 8.0), ro = vec3(clamp(rx, 0.01, S.x - 0.01), clamp(yf * fh, 0.01, S.y - 0.01), 0.0);
      float lod = smoothstep(0.03, 0.14, max(wf.x, wf.y));
      vec3 ri = floorRad(ro, rdl, S, vec2(ten, s) + seed * 71.3, prog, on, lampL, acc, lod);
      // the blinds: on some floors all let down to one height, on others each as its desk likes it; a few of them
      // white rollers, the rest slats. Lit from behind they are the soft lanterns of the night face
      float br = pick(s + 21.0, seed, 96.0), b1 = hh(id * 1.7 + seed * 3.0);
      float drop = br < 0.22 ? 0.35 + br * 1.5 : br < 0.62 ? step(0.45, b1) * (b1 - 0.35) * 1.4 : step(0.93, b1) * 0.6;
      if (prog > 1.5 && prog < 3.5) drop *= 0.25;
      float yb = (yf + rdl.y / rdl.z * 0.1 / fh - sill) / (head - sill);
      float bl = smoothstep(1.0 - drop - 0.01, 1.0 - drop + 0.01, yb) * step(0.01, drop);
      float slat = br > 0.4 ? mix(0.75, step(0.3, fract(yb * 22.0)), 1.0 - lod) : 0.94;
      vec3 bc = pow(br < 0.3 ? vec3(0.93, 0.9, 0.83) : br < 0.5 ? mix(acc, vec3(0.9), 0.55) : vec3(0.8, 0.82, 0.84), vec3(2.2));
      ri = mix(ri, bc * (dayIn * 1.1 + lampL * on * 0.5 + vec3(0.012, 0.013, 0.02) * uNight) * (0.85 + 0.15 * yb), bl * slat);
      rad = mix(ri, rad, far);
    }
    glow += (rad * trans * (1.0 - F) + refl * F) * gw;
    // ---- the stairs: a run of two bays up the whole face, landings and flights behind clear glass, lit all night
    float sb = floor(pick(1.0, seed, 97.0) * 20.0), si = mod(bay - sb, 22.0);
    if (!plain && nS > 3.5 && si < 1.5 && s > 0.5) {
      vec2 g = q + dr * 0.7; float sx = clamp((g.x / bwm - (bay - si)) / 2.0, 0.0, 1.0), k = floor(g.y / fh), fy = g.y / fh - k;
      float fl2 = mod(k, 2.0) < 0.5 ? sx : 1.0 - sx;
      float st1 = band(fy - fl2 * 0.86, 0.06, 0.09, wf.y), hr = band(fy - fl2 * 0.86, 0.33, 0.02, wf.y), ld = band(fy, 0.0, 0.05, wf.y);
      vec3 bk = mix(vec3(0.74, 0.72, 0.67), acc, 0.22 * step(0.5, pick(4.0, seed, 98.0))) * (0.72 + 0.3 * fy);
      bk = mix(bk, vec3(0.16, 0.17, 0.2), max(max(st1, ld), hr * (1.0 - far)));
      vec3 sr = pow(bk, vec3(2.2)) * (dayIn * 1.2 + vec3(1.0, 0.84, 0.6) * mix(0.1, 0.42, uNight));
      float edge = 1.0 - mul * 0.8;
      glow = (sr * (1.0 - F * 0.7) + refl * F * 0.7) * edge; c = mix(frame * 0.8, c, edge); gw = edge; c *= 1.0 - edge;
    }
    c *= 1.0 - gw;
    gSpec = gw * (1.0 - 0.6 * far) * 1.4;
    // the shade a ledge or a post lays on what is behind it
    c *= 1.0 - 0.3 * step(0.01, dp);
  }
  // the face itself over all that: its lit upper edge, the accent line at the corner
  vec3 fc = solid;
  if (sp > 0.0) { float e = (Y - so) - sp * floor((Y - so) / sp + 0.5); fc = mix(fc, min(fc * 1.12 + 0.03, vec3(1.0)), relief * band(e, sw - 0.04, 0.08, w.y)); fc *= 1.0 - 0.25 * relief * band(e, -sw + 0.03, 0.06, w.y) * step(abs(e), sw); }
  c = mix(c, fc, front);
  glow = mix(glow, sheen, front);
  float ln = led * corner * band(min(ends.x, ends.y - ends.x) * bwm, 0.17, 0.08, w.x);
  c = mix(c, acc, ln);
  glow += pow(acc, vec3(2.2)) * ln * uNight * 0.8;
  gSpec = mix(gSpec, shine, front);
  fEmit = glow;
  if (lively) fEmit += pow(c, vec3(2.2)) * mix(vec3(0.95, 0.95, 1.0), accent(seed * 3.7), 0.35) * uNight * (0.55 * exp(-max(vg, 0.0) / 9.0) + 0.08) * (1.0 - gw * (1.0 - front));
  return c;
}
`;
