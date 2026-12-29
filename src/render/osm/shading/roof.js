// ROOFS, in what they are made of (roofs.js says which, by where the building stands). Everything is laid out in metres
// on the roof itself: vFUv is along the eave and up the slope, or the plan along the building's longest wall; so nothing
// swims as the world moves under you. Tiles smaller than a pixel give way to their average.
export const ROOF_GLSL = /* glsl */ `
float rh(vec2 i) { return hh(mod(i, 61.0) + 0.37); } // (a tile's own number: kept small, or a hash of it runs out of digits)
// light on a relief: g is how its height runs along x and y, whose directions in the world are X and Y
float relief(vec2 g, vec3 X, vec3 Y) { return 1.0 - dot(X * g.x + Y * g.y, vec3(uSunH.x, 0.7, uSunH.y)); }

void slopeRoof(inout vec3 alb, float packed, float seed) {
  float kind = mod(packed, 16.0), len = floor(packed / 16.0) / 20.0;
  vec2 q = vFUv, w = max(fwidth(q), vec2(1e-4));
  vec3 N = normalize(vNw), T = normalize(vec3(N.z, 0.0, -N.x) + vec3(1e-6, 0.0, 0.0)), B = cross(N, T);
  vec3 V = normalize(cameraPosition - vPw);
  // what each is laid in: how wide, how far up, how much each row is shifted, how unlike one another
  vec2 sz = kind < 0.5 ? vec2(0.29, 0.26) : kind < 1.5 ? vec2(0.32, 0.15) : kind < 2.5 ? vec2(0.27, 0.21) : kind < 3.5 ? vec2(0.19, 0.15)
          : kind < 4.5 ? vec2(0.24, 0.38) : kind < 5.5 ? vec2(0.45, 40.0) : vec2(0.15, 2.4);
  bool flatTile = kind > 0.5 && kind < 3.5, metal = kind > 4.5;
  float row = q.y / sz.y, r0 = floor(row), fy = fract(row);
  float col = q.x / sz.x + (flatTile ? mod(r0, 2.0) * 0.5 + (kind < 1.5 ? rh(vec2(r0, 3.0)) * 0.6 : 0.0) : 0.0), c0 = floor(col), fx = fract(col);
  float nx = 1.0 - smoothstep(0.18, 0.55, w.x / sz.x), ny = 1.0 - smoothstep(0.18, 0.55, w.y / sz.y), n2 = nx * ny;
  vec2 g = vec2(0.0);
  float tone = 1.0, own = rh(vec2(c0, r0) + floor(seed * 50.0));
  if (kind < 0.5) { // pantiles and kawara: a roll and a hollow to each, one course lapped over the next
    g.x = cos(fx * 6.2832) * 0.6 * nx;
    tone *= 1.0 - 0.22 * smoothstep(0.55, 0.8, fx) * (1.0 - smoothstep(0.8, 1.0, fx)) * nx;
    tone *= 1.0 + (own - 0.5) * 0.16 * n2;
  } else if (kind < 3.5) { // shingles, slates, plain clay tiles: butted side by side, each row breaking joint with the last
    float gap = band(fx, kind < 1.5 ? 0.03 : 0.04, 0.05, w.x / sz.x) * nx;
    tone *= 1.0 - (kind < 1.5 ? 0.16 : 0.34) * gap * ny;
    tone *= 1.0 + (own - 0.5) * (kind < 1.5 ? 0.24 : kind < 2.5 ? 0.3 : 0.26) * n2;
    g = vec2(own - 0.5, rh(vec2(r0, c0)) - 0.5) * 0.16 * n2; // (none of them lies quite flat)
    if (kind < 1.5) tone *= 0.94 + 0.12 * rh(floor(q * 90.0)) * (1.0 - smoothstep(0.003, 0.012, max(w.x, w.y))); // grit
  } else if (kind < 4.5) { // barrel tiles: half pipes, the dark gutter between them
    float a = fx * 2.0 - 1.0;
    g.x = clamp(a, -0.8, 0.8) * -0.95 * nx;
    tone *= mix(0.86, 1.05 - 0.55 * smoothstep(0.62, 1.0, abs(a)), nx);
    tone *= 1.0 + (own - 0.5) * 0.34 * n2;
    alb = mix(alb, alb * vec3(1.1, 1.0, 0.86), step(0.72, rh(vec2(r0, c0 + 7.0))) * 0.8 * n2); // (a straw-coloured one here and there)
  } else if (kind < 5.5) { // sheets with a seam standing up between them
    float d = fx - 0.5, sw = w.x / sz.x;
    g.x = (band(fx, 0.46, 0.05, sw) - band(fx, 0.54, 0.05, sw)) * 0.9 * nx;
    tone *= 1.0 - 0.3 * band(fx, 0.6, 0.07, sw) * nx;
    tone *= 0.97 + 0.06 * rh(vec2(c0, 5.0));
  } else { // corrugated iron: waves, sheets lapped and nailed, some newer than others
    g.x = cos(fx * 6.2832) * 0.5 * nx;
    float sheet = rh(vec2(floor(q.x / 0.9), r0) + floor(seed * 30.0));
    tone *= 0.88 + 0.22 * sheet;
    float rust = smoothstep(0.5, 0.8, vn(vec2(q.x * 1.6, q.y * 0.55) + seed * 40.0) + (sheet - 0.5) * 0.35);
    float bare = smoothstep(0.02, 0.12, max(alb.r, max(alb.g, alb.b)));
    alb = mix(alb, vec3(0.17, 0.095, 0.06), rust * 0.6 * bare);
    tone *= 1.0 - 0.25 * band(fract(q.x / 0.9), 0.03, 0.04, w.x / 0.9) * nx;
  }
  // the shadow each course drops on the one below, and the lit edge over it
  if (kind < 4.5 || kind > 5.5) {
    float hy = w.y / sz.y, deep = kind < 0.5 ? 0.42 : kind < 1.5 ? 0.24 : kind < 3.5 ? 0.38 : 0.45, cut = kind > 5.5 ? 0.975 : 0.84;
    tone *= 1.0 - deep * smoothstep(cut - hy, cut + 0.08 * step(kind, 5.5) + hy, fy) * ny;
    tone *= 1.0 - deep * 0.12 * (1.0 - ny); // (far off, the shadows' average)
    tone *= 1.0 + 0.1 * (1.0 - smoothstep(0.05, 0.16 + hy, fy)) * ny * (metal ? 0.0 : 1.0);
  }
  alb *= tone * clamp(relief(g, T, B), 0.55, 1.4);
  // the years: rain runs down it, dirt gathers toward the eave, lichen and moss take hold on tile and slate
  float big = vn(q * vec2(0.45, 0.3) + seed * 91.0), run = vn(vec2(q.x * 2.6 + seed * 37.0, q.y * 0.35));
  alb *= 0.84 + 0.2 * big + 0.12 * run;
  if (!metal) {
    float moss = smoothstep(0.62, 0.86, vn(q * 1.3 + seed * 53.0) * 0.6 + big * 0.5 + (own - 0.5) * 0.25 * n2) * step(0.45, seed);
    float l = dot(alb, vec3(0.33));
    alb = mix(alb, l * (kind > 3.5 ? vec3(1.12, 1.08, 0.9) : vec3(1.02, 1.04, 0.8)), moss * 0.4);
  }
  // capping along the ridge, a gutter along the eave
  if (len > 0.5) {
    float cap = smoothstep(len - 0.2 - w.y, len - 0.2 + w.y, q.y), under = band(q.y, len - 0.24, 0.07, w.y);
    alb *= 1.0 - 0.35 * under;
    alb *= 1.0 + cap * (0.1 - 0.3 * band(fract(q.x / 0.45), 0.5, 0.06, w.x / 0.45) * (1.0 - smoothstep(0.1, 0.4, w.x / 0.45)));
    alb *= 1.0 - 0.45 * (1.0 - smoothstep(0.07 - w.y, 0.07 + w.y, q.y));
  }
  alb *= 1.0 - 0.3 * uWet * (metal ? 0.4 : 1.0);
  // glaze and metal take a little of the sky the flatter you look along them
  float sheen = metal ? 0.22 : kind < 0.5 ? 0.1 : kind > 1.5 && kind < 2.5 ? 0.08 : 0.0;
  float F = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.0);
  fEmit += uSkyH * F * (sheen + 0.2 * uWet);
  gSpec = max(gSpec, metal ? 0.3 : kind < 0.5 ? 0.12 : 0.0);
}

void flatRoof(inout vec3 alb, float kind, float seed) {
  vec2 q = vFUv, w = max(fwidth(q), vec2(1e-4));
  float px = max(w.x, w.y), big = vn(q * 0.16 + seed * 71.0), mid = vn(q * 0.7 + seed * 23.0);
  float tone = 0.86 + 0.16 * big + 0.1 * mid;
  // what it is laid in: strips so wide and so long, or bays
  vec2 sz = kind < 0.5 ? vec2(9.0) : kind < 1.5 ? vec2(1.05, 8.0) : kind < 2.5 ? vec2(2.0, 14.0) : kind < 3.5 ? vec2(1.0, 7.0)
          : kind < 4.5 ? vec2(3.2) : kind < 5.5 ? vec2(0.5) : kind < 6.5 ? vec2(4.2) : vec2(0.55, 3.0);
  bool strips = (kind > 0.5 && kind < 3.5) || kind > 6.5;
  vec2 p = q / sz; p.y += strips ? rh(vec2(floor(p.x), 9.0)) : 0.0;
  vec2 id = floor(p), f = fract(p), e = w / sz;
  float nx = 1.0 - smoothstep(0.15, 0.5, e.x), ny = 1.0 - smoothstep(0.15, 0.5, e.y), own = rh(id + floor(seed * 40.0));
  float joint = max(band(f.x, 0.5 * 0.05 / sz.x, 0.05 / sz.x, e.x) * nx, band(f.y, 0.5 * 0.05 / sz.y, 0.05 / sz.y, e.y) * ny);
  if (kind < 0.5) { // ballast: small stones, thin in places where the wind has moved them
    tone *= 0.8 + 0.4 * rh(floor(q * 22.0)) * (1.0 - smoothstep(0.012, 0.05, px)) + 0.2 * smoothstep(0.012, 0.05, px);
    tone *= 0.94 + 0.12 * vn(q * 5.0) * (1.0 - smoothstep(0.05, 0.2, px));
    tone *= 1.0 - 0.18 * smoothstep(0.7, 0.85, mid);
  } else if (kind < 4.0) { // felt and membrane in lapped strips
    tone *= 1.0 + (own - 0.5) * 0.1 * nx;
    tone *= 1.0 - (kind > 1.5 && kind < 2.5 ? 0.14 : 0.24) * joint;
    tone *= 1.0 + 0.08 * band(f.x, 0.1, 0.06, e.x) * nx; // (the welded lap beside it)
  } else if (kind < 4.5) { // waterproof paint: worn through to the grey where feet go
    float worn = smoothstep(0.62, 0.74, vn(q * 0.55 + seed * 11.0) * 0.75 + vn(q * 3.1) * 0.25);
    alb = mix(alb, vec3(dot(alb, vec3(0.33)) * 1.12), worn * 0.75);
    tone *= 1.0 - 0.16 * joint;
  } else if (kind < 5.5) { // paving tiles
    tone *= 1.0 + (own - 0.5) * 0.22 * nx * ny;
    tone *= 1.0 - 0.3 * joint;
  } else if (kind < 6.5) { // bare concrete in bays
    tone *= 1.0 + (own - 0.5) * 0.12;
    tone *= 1.0 - 0.3 * joint;
    tone *= 0.95 + 0.1 * vn(q * 6.0) * (1.0 - smoothstep(0.04, 0.16, px));
  } else { // zinc and lead: sheets over battens
    tone *= 1.0 + (own - 0.5) * 0.1 * nx * ny;
    tone *= 1.0 - 0.32 * band(f.x, 0.16, 0.07, e.x) * nx + 0.16 * band(f.x, 0.08, 0.08, e.x) * nx - 0.16 * band(f.y, 0.01, 0.02, e.y) * ny;
    gSpec = max(gSpec, 0.2);
  }
  alb *= tone;
  // where water stands after rain: a stain; and a mended patch now and then
  float pond = vn(q * 0.23 + seed * 17.0) * 0.8 + vn(q * 1.1) * 0.2;
  alb *= 1.0 - 0.12 * smoothstep(0.56, 0.72, pond);
  if (kind > 0.5 && kind < 4.5) {
    vec2 c = q / 7.0, ci = floor(c), cf = fract(c) * 7.0, a = vec2(1.0) + 3.0 * vec2(rh(ci + 1.0), rh(ci + 2.0)), s = vec2(0.7) + 1.6 * vec2(rh(ci + 3.0), rh(ci + 4.0));
    alb *= 1.0 - (rh(ci + 5.0) - 0.35) * 0.4 * step(0.72, rh(ci + floor(seed * 20.0))) * box2(cf, a, a + s, w);
  }
  alb *= 1.0 - 0.3 * uWet;
  fEmit += uSkyH * pow(1.0 - clamp(dot(normalize(vNw), normalize(cameraPosition - vPw)), 0.0, 1.0), 4.0) * uWet * (0.1 + 0.3 * smoothstep(0.6, 0.68, pond));
}
`;
