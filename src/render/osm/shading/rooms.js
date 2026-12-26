import * as THREE from 'three';
import { loadPicture } from '../../pictures.js';
import { ACCENT_GLSL } from './common.js';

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
// THE ROOM behind a pane: what the ray sees and how it's lit (linear light). kind: 0 an office floor (rows of
// desks with screens, chairs and people at them, ceiling tiles and light panels, the core's doors at the back),
// 1 a home (wood floor, painted walls, a sofa, bed or bookcase, a table, a pot plant, a door and a picture, a
// ceiling lamp). (A shop's is SHOP_GLSL below.) ro: where the ray comes in (metres: x across the room, y up from its floor, z 0 at the glass), rd: its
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
  } else {
    // against the back wall a sofa, a bed or a bookcase; a table; a pot plant by the window
    float fw2 = S.x * (0.45 + 0.3 * h1), fx = (S.x - fw2) * h2;
    float fy = h3 < 0.4 ? 0.85 : h3 < 0.7 ? 0.55 : 1.9, fd = h3 < 0.4 ? 0.9 : h3 < 0.7 ? 1.9 : 0.42;
    tb = boxHit(ro, rd, vec3(fx, 0.0, S.z - fd), vec3(fx + fw2, fy, S.z - 0.01), nb);
    if (tb < t) { t = tb; n = nb; obj = 1.0; }
    if (h0 > 0.4) { tb = boxHit(ro, rd, vec3(S.x * 0.25, 0.68, 1.2), vec3(S.x * 0.25 + 0.9, 0.74, 1.95), nb); if (tb < t) { t = tb; n = nb; obj = 2.0; } }
    if (h1 > 0.55) { float px = h2 > 0.5 ? 0.12 : S.x - 0.55; tb = boxHit(ro, rd, vec3(px, 0.0, 0.3), vec3(px + 0.42, 0.45 + 0.9 * h0, 0.72), nb); if (tb < t) { t = tb; n = nb; obj = 3.0; } }
  }
  vec3 p = ro + rd * t;
  vec3 alb = vec3(0.8), em = vec3(0.0);
  vec3 wallC = kind < 0.5 ? mix(vec3(0.72, 0.72, 0.7), vec3(0.8, 0.78, 0.74), h0)
    : (h0 < 0.3 ? vec3(0.9, 0.86, 0.78) : h0 < 0.5 ? vec3(0.9, 0.9, 0.88) : h0 < 0.65 ? vec3(0.76, 0.83, 0.73) : h0 < 0.8 ? vec3(0.75, 0.8, 0.87) : vec3(0.86, 0.75, 0.63));
  if (obj < 0.5) {
    if (n.y > 0.5) { // the floor: carpet tiles, wood planks, shop tiles
      if (kind < 0.5) alb = mix(vec3(0.34, 0.36, 0.4), vec3(0.42, 0.38, 0.33), step(0.6, h2)) * (1.0 + pf * 0.08 * (hh(floor(p.xz / 0.5) + rid) - 0.5));
      else { float pl = floor(p.x / 0.15); alb = mix(vec3(0.56, 0.4, 0.26), vec3(0.74, 0.62, 0.46), step(0.55, h2)) * (1.0 + pf * 0.22 * (hh(vec2(pl, floor(p.z / 1.4 + hh(vec2(pl, 1.0))))) - 0.5)); }
      // the shade under the office desks
      if (kind < 0.5) for (int k = 0; k < 2; k++) { float z0 = zd + float(k) * 3.0; alb *= 1.0 - 0.55 * step(z0 + 0.05, p.z) * step(p.z, z0 + 0.75) * step(0.35, p.x) * step(p.x, S.x - 0.35); }
    } else if (n.y < -0.5) { // the ceiling and its lights
      alb = vec3(0.88);
      if (kind < 0.5) {
        vec2 cq = p.xz / 0.6, ci = floor(cq);
        alb *= 1.0 - pf * 0.15 * (1.0 - box2(fract(cq), vec2(0.03), vec2(0.97), vec2(0.03)));
        float pan = step(1.5, mod(ci.x + floor(h0 * 3.0), 3.0)) * step(0.5, mod(ci.y, 2.0));
        em = lampL * on * mix(0.9, 1.5, uNight) * mix(pan * box2(fract(cq), vec2(0.06), vec2(0.94), vec2(0.04)), 0.13, lod); // (far off: their average)
      } else em = lampL * on * 3.0 * (1.0 - smoothstep(0.2, 0.24, length(p.xz - vec2(S.x * 0.5, S.z * 0.45))));
    } else if (n.z < -0.5) { // the back wall
      alb = wallC;
      if (kind < 0.5) alb = mix(alb * 0.92, vec3(0.5, 0.4, 0.3), step(fract(p.x / 4.5 + h1) * 4.5, 1.0) * step(p.y, 2.2)); // the core's doors
      else {
        float dxp = h1 < 0.5 ? 0.2 : S.x - 1.05; // a door, and a picture or poster
        alb = mix(alb, mix(vec3(0.62, 0.5, 0.38), vec3(0.92), step(0.5, h3)), step(dxp, p.x) * step(p.x, dxp + 0.85) * step(p.y, 2.05));
        vec2 pq = (p.xy - vec2(S.x * (0.35 + 0.3 * h2), 1.5)) / vec2(0.45, 0.32);
        float pm = max(abs(pq.x), abs(pq.y));
        alb = mix(alb, mix(accent(h2 * 3.0) * 0.7 + 0.1, vec3(0.15), step(0.92, pm)), step(pm, 1.0) * step(0.4, h3));
      }
    } else alb = wallC;
    if (abs(n.y) < 0.5) alb = mix(alb, alb * 0.6, step(p.y, 0.09)); // skirting
  } else if (obj < 1.5) {
    if (kind < 0.5) alb = n.y > 0.5 ? mix(vec3(0.9, 0.9, 0.88), vec3(0.66, 0.52, 0.38), step(0.6, h3)) : vec3(0.3, 0.31, 0.33);
    else {
      vec3 fc = h1 < 0.3 ? vec3(0.45, 0.5, 0.58) : h1 < 0.55 ? vec3(0.7, 0.66, 0.6) : h1 < 0.75 ? vec3(0.4, 0.52, 0.42) : vec3(0.62, 0.36, 0.3);
      if (h3 < 0.4) alb = fc;
      else if (h3 < 0.7) alb = n.y > 0.5 ? vec3(0.92, 0.91, 0.88) : fc;
      else {
        float bk = floor(p.x / 0.05), sh = fract(p.y / 0.38);
        vec3 book = mix(accent(hh(vec2(bk, floor(p.y / 0.38)) + rid)), vec3(0.85, 0.8, 0.7), 0.5) * (0.7 + 0.3 * hh(vec2(bk, 2.0)));
        alb = n.z < -0.5 ? mix(vec3(0.35, 0.25, 0.17), book, step(0.12, sh) * step(sh, 0.85) * pf + 0.5 * lod) : vec3(0.5, 0.36, 0.24);
      }
    }
  } else if (obj < 2.5) alb = vec3(0.6, 0.45, 0.32); // table
  else if (obj < 3.5) alb = p.y < 0.32 ? vec3(0.66, 0.38, 0.26) : vec3(0.24, 0.44, 0.2) * (0.8 + 0.4 * vn(p.xy * 12.0)); // a pot plant
  else if (obj < 4.5) { alb = vec3(0.04); em = mix(vec3(0.3, 0.5, 0.95), vec3(0.85, 0.88, 0.92), hh(vec2(floor(p.x / 1.6 + h2), floor(p.z)) + rid)) * 0.5 * step(0.001, on); }
  else if (obj < 5.5) alb = vec3(0.1, 0.1, 0.12);
  else alb = h3 < 0.5 ? vec3(0.12, 0.13, 0.18) : vec3(0.55, 0.5, 0.45);
  alb = pow(alb, vec3(2.2));
  // daylight in through the window (strongest by the glass, on faces turned to it), and the room's own lights
  vec3 L = (uAmb * 0.2 + uSunTint * 0.05) * dayK * (0.25 + 0.75 * exp(-p.z / 2.5)) * (0.78 + 0.3 * max(-n.z, 0.0) + 0.12 * n.y);
  float k;
  if (kind > 0.5) { vec3 lv = vec3(S.x * 0.5, S.y - 0.2, S.z * 0.45) - p; float dl = length(lv); k = (0.3 + 0.7 * max(dot(n, lv / dl), 0.0)) * 2.4 / (1.0 + 0.3 * dl * dl); }
  else k = (0.5 + 0.5 * max(n.y, 0.0) - 0.35 * max(-n.y, 0.0)) * mix(0.3, 0.9, uNight);
  L += lampL * on * k + vec3(0.012, 0.013, 0.02) * uNight;
  // corners and the foot of the furniture sit in shadow
  vec3 dd = min(p, S - p); dd.z = S.z - p.z; dd += abs(n) * 9.0;
  float ao = obj < 0.5 ? 0.45 + 0.55 * smoothstep(0.0, 0.7, min(min(dd.x, dd.y), dd.z)) : 0.7 + 0.3 * smoothstep(0.0, 0.3, p.y);
  return alb * L * ao + em;
}
`;

// ================================================================== THE SHOPS
// Every shop on a street is one of twelve (ramen, izakaya, konbini, clothes, bar, café, pharmacy, arcade, bakery,
// salon, records, florist), each modelled and lit in Blender (blender/build_rooms.py) and kept as one picture of the
// room plus how deep every point of it lies. A wall's ground floor is cut into units of some 5 m; which shop a unit is,
// its colours, whether its shutter is down: all from whole-number hashes, so the shader here and the 3D pieces in
// facadeKit.js (shopUnit below) come to the same answer.
export const SET = { ramen: 0, izakaya: 1, konbini: 2, clothes: 3, bar: 4, cafe: 5, pharmacy: 6, arcade: 7, bakery: 8, salon: 9, records: 10, florist: 11 };
// the map's word for a shop (osmWorker.js, its class) → which of the twelve it is (-1: any)
export function setOf(cls, asia) {
  switch (cls) {
    case 'restaurant': case 'fast_food': return asia ? 0 : 5;
    case 'sushi': return asia ? 1 : 5;
    case 'bar': case 'pub': case 'beer': return asia ? 1 : 4;
    case 'alcohol_shop': case 'nightclub': return 4;
    case 'cafe': case 'ice_cream': return 5;
    case 'convenience': case 'grocery': case 'tobacco': return 2;
    case 'clothing_store': case 'shoes': case 'jewelry': case 'optician': case 'gift': return 3;
    case 'pharmacy': case 'doctors': case 'dentist': case 'veterinary': return 6;
    case 'cinema': case 'theatre': case 'karaoke': return 7;
    case 'bakery': case 'butcher': return 8;
    case 'hairdresser': case 'laundry': return 9;
    case 'music': case 'books': case 'electronics': case 'mobile_phone': case 'art_gallery': return 10;
    case 'florist': case 'furniture': case 'hardware': return 11;
    default: return -1;
  }
}
// what an owner paints a front in: cobalt, bottle green, vermilion, mustard, plum, ink, paper, teal (display colour).
// Side by side they are three apart on this list, so two neighbours never match and light follows dark
export const OWNER = [[0.122, 0.31, 0.659], [0.122, 0.42, 0.322], [0.784, 0.251, 0.173], [0.851, 0.635, 0.153], [0.42, 0.227, 0.431], [0.13, 0.12, 0.17], [0.93, 0.9, 0.83], [0.16, 0.5, 0.53]];
const UNIT = 5.4, STEPS = [1, 5, 7, 11];
// OUTSIDE ASIA (the script a wall is given: 2 French, 3 English there; 0 and 1 are Asia's) the ramen counter and the izakaya
// are left out, and what is lettered in Japanese in the other ten rooms is painted over (KANA)
export const west = (code) => code > 1.5;
const STEPS_W = [1, 3, 7, 9];
// [the shop, then left, right, top, foot of the lettering on its picture (1024 x 572)]: the colour beside it is drawn across
const KANA = [[2, 386, 485, 176, 208], [2, 232, 291, 292, 318], [2, 510, 600, 292, 318], [6, 448, 529, 166, 198], [6, 311, 377, 296, 328], [6, 648, 714, 296, 328], [7, 226, 366, 466, 504], [7, 660, 800, 466, 504], [8, 449, 497, 239, 267], [10, 616, 669, 154, 182]];
const perm = (x) => { x = ((x % 289) + 289) % 289; return ((34 * x + 1) * x) % 289; };
const pick = (i, seed, k) => perm(perm(perm(i) + Math.floor(seed * 997 + 0.5)) + k) / 289;
// how a wall of n bays is cut up: how many units, and the bay each one starts at
export const unitsOf = (n, bw) => Math.max(1, Math.floor((n * bw) / UNIT + 0.5));
// unit k of a wall of n bays (style's nominal bay width bw): { set, owner, var, shut (0..1: down when under SHUT.v), ... }
// type: the mapped shop's set + 1 (0: none), at unit tk
// turn: which wall of the building it is (0, 1, 0, 1 .. on the map's; counted right round on the city's own, or every facet
// of a curved front came out as the same shop): the two sides of a corner must never match
export function shopUnit(k, n, bw, seed, type = 0, tk = 0, turn = 0, w = false) {
  const i0 = Math.floor(n + 0.5), base = Math.floor(pick(i0, seed, 3) * 12) + turn * 6 + (turn >> 1), step = (w ? STEPS_W : STEPS)[Math.floor(pick(i0, seed, 9) * 4)];
  const at = (j) => (w ? 2 + ((base + j * step) % 10) : (base + j * step) % 12);
  const q = k + i0 * 7 + (turn >> 1) * 13;
  let set = at(k);
  if (type) { if (k === tk) set = type - 1; else if (set === type - 1) set = at(tk); } // (the two change places, so there is still only one of each)
  return { set, owner: (Math.floor(pick(i0, seed, 17) * 8) + turn * 4 + (turn >> 1) + k * 3) % 8, var: Math.floor(pick(q, seed, 23) * 3), shut: pick(q, seed, 5), art: pick(q, seed, 29) };
}

// ------------------------------------------------------------------ the signs over them
// Names made up for this city, three for each of the twelve, in the street's own language: 0 Japanese, 1 English, 2 French
const NAMES = [
  [['炎麺 ほむら', '麺屋 ひとすじ', '中華そば まる月'], ['酒処 ほろ宵', '居酒屋 月の裏', '炭火 とり風'], ['ナナイロマート', 'まいにち商店', 'HALO MART 24'], ['KOROMO', 'ミナモ服店', 'OFF ORBIT'], ['BAR 十三階', '夜更かし', 'BAR ORBITA'], ['喫茶 あおぞら', '珈琲 まどろみ', 'KISSA 8'],
    ['あさぎ薬局', 'すこやか薬局', 'くすりの若葉'], ['ゲーセン 流星', 'GAME ZIGZAG', '遊技場 ネオ'], ['こむぎ日和', 'パン工房 ふわり', '麦星ベーカリー'], ['美容室 ゆらぎ', 'HAIR KUMO', 'カットの凪'], ['中古盤 円盤堂', 'VINYL 33', '音盤 しずく'], ['花屋 はなうた', '花 いろは', 'HANA 花月']],
  [['NOODLE BURROW', 'SLOW BROTH', 'STEAM & SONS'], ['PAPER MOON', 'LANTERN HOUSE', 'THE LOW TABLE'], ['CORNER ORBIT 24', 'DAY & NIGHT MART', 'PENNYWELL STORES'], ['LOOSE THREADS', 'HEM & HALO', 'SECOND SLEEVE'], ['THE LATE STAR', 'COPPER FOX', 'LAST ROUND'], ['SLOWPOUR COFFEE', 'KETTLE & KITE', 'GOOD MORNING'],
    ['WELLBY PHARMACY', 'MORROW CHEMIST', 'CLOVER DRUGS'], ['TILT ARCADE', 'EXTRA LIFE', 'HIGH SCORE'], ['CRUMB & CO', 'THE WARM LOAF', 'RISE BAKERY'], ['HALF MOON HAIR', 'SNIP STREET', 'CURL THEORY'], ['SIDE B RECORDS', 'NEEDLE DROP', 'DUST & GROOVE'], ['WILD STEM', 'PETAL POST', 'BLOOM & BOUGH']],
  [['LA NOUILLE BLEUE', 'BOUILLON DU COIN', 'AU BOL FUMANT'], ['LA LANTERNE', 'TABLE BASSE', 'CAVE LUNE'], ['ÉPICERIE DU PONT', "L'ÉPI DE NUIT", 'MARCHÉ MINUIT'], ['FIL & ENVOL', 'MADAME REVERS', 'MANCHE ROUGE'], ['BAR DU PHARE', 'LE DERNIER VERRE', 'CHEZ OCTAVE'], ['CAFÉ DES TOITS', 'CAFÉ PARENTHÈSE', 'LE PETIT NOIR'],
    ['PHARMACIE DU LILAS', 'PHARMACIE CLAIRE', 'GRANDE PHARMACIE'], ['SALLE DE JEUX', 'PARTIE GRATUITE', 'LE FLIPPER'], ['AU BLÉ DORÉ', 'LE FOURNIL', 'PAIN PERDU'], ['COIFFURE MISTRAL', "BOUCLE D'OR", 'SALON CISEAUX'], ['DISQUES RAYÉS', 'FACE B', 'LE SILLON'], ["FLEURS D'AVRIL", 'LA TIGE', 'ROSE & FOUGÈRE']],
];
const CW = 640, CH = 112, COLS = 6, ROWS = 18; // one name's cell in the atlas, and how they are laid out
// a small mark for each shop, drawn in a box 100 across (white; h(): knocks a hole out of it)
const MARKS = [
  (g, h) => { g.beginPath(); g.arc(50, 48, 40, 0, Math.PI); g.fill(); g.fillRect(34, 86, 32, 8); g.lineWidth = 5; for (const x of [30, 46, 62]) { g.beginPath(); g.moveTo(x, 40); g.bezierCurveTo(x - 14, 28, x + 14, 20, x, 6); g.stroke(); } h(() => g.fillRect(16, 56, 68, 5)); },
  (g, h) => { g.beginPath(); g.ellipse(50, 50, 34, 36, 0, 0, 7); g.fill(); g.fillRect(34, 6, 32, 10); g.fillRect(34, 84, 32, 10); h(() => { for (const y of [30, 43, 56, 69]) g.fillRect(12, y, 76, 3); }); },
  (g, h) => { g.fillRect(12, 38, 76, 52); g.beginPath(); g.moveTo(6, 40); g.lineTo(18, 10); g.lineTo(82, 10); g.lineTo(94, 40); g.fill(); h(() => { g.fillRect(24, 52, 22, 38); g.fillRect(56, 52, 22, 20); for (const x of [30, 48, 66]) g.fillRect(x, 10, 4, 28); }); },
  (g) => { g.beginPath(); g.moveTo(36, 12); g.quadraticCurveTo(50, 26, 64, 12); g.lineTo(96, 30); g.lineTo(84, 50); g.lineTo(74, 44); g.lineTo(74, 90); g.lineTo(26, 90); g.lineTo(26, 44); g.lineTo(16, 50); g.lineTo(4, 30); g.fill(); },
  (g, h) => { g.beginPath(); g.moveTo(10, 12); g.lineTo(90, 12); g.lineTo(54, 54); g.lineTo(54, 84); g.lineTo(74, 92); g.lineTo(26, 92); g.lineTo(46, 84); g.lineTo(46, 54); g.fill(); h(() => { g.beginPath(); g.moveTo(26, 20); g.lineTo(74, 20); g.lineTo(66, 28); g.lineTo(34, 28); g.fill(); }); },
  (g, h) => { g.beginPath(); g.moveTo(14, 34); g.lineTo(74, 34); g.lineTo(68, 78); g.lineTo(20, 78); g.fill(); g.lineWidth = 8; g.beginPath(); g.arc(74, 52, 13, -1.4, 1.6); g.stroke(); g.fillRect(8, 84, 74, 7); g.lineWidth = 5; for (const x of [34, 52]) { g.beginPath(); g.moveTo(x, 28); g.bezierCurveTo(x - 9, 20, x + 9, 14, x, 4); g.stroke(); } },
  (g) => { g.fillRect(36, 8, 28, 84); g.fillRect(8, 36, 84, 28); },
  (g, h) => { g.beginPath(); g.roundRect(6, 30, 88, 48, 22); g.fill(); h(() => { g.fillRect(22, 48, 22, 8); g.fillRect(29, 41, 8, 22); for (const [x, y] of [[64, 60], [78, 48]]) { g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); } }); },
  (g, h) => { g.beginPath(); g.ellipse(50, 56, 44, 28, -0.2, 0, 7); g.fill(); h(() => { g.lineWidth = 6; for (const x of [30, 48, 66]) { g.beginPath(); g.moveTo(x, 40); g.lineTo(x + 10, 60); g.stroke(); } }); },
  (g) => { g.lineWidth = 8; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(50 + s * 26, 6); g.lineTo(50 - s * 14, 68); g.stroke(); g.beginPath(); g.arc(50 - s * 20, 80, 12, 0, 7); g.stroke(); } },
  (g, h) => { g.beginPath(); g.arc(50, 50, 44, 0, 7); g.fill(); h(() => { g.lineWidth = 3; for (const r of [24, 32]) { g.beginPath(); g.arc(50, 50, r, 0.3, 2.2); g.stroke(); g.beginPath(); g.arc(50, 50, r, 3.4, 5.3); g.stroke(); } g.beginPath(); g.arc(50, 50, 12, 0, 7); g.fill(); }); g.beginPath(); g.arc(50, 50, 4, 0, 7); g.fill(); },
  (g, h) => { for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(50 + 23 * Math.cos(i * 1.047), 40 + 23 * Math.sin(i * 1.047), 16, 12, i * 1.047, 0, 7); g.fill(); } g.fillRect(47, 60, 6, 36); h(() => { g.beginPath(); g.arc(50, 40, 9, 0, 7); g.fill(); }); },
];
// a made-up name for the map's kind of shop (osmWorker.js, its class): French or English, n picks which
export function madeUpName(cls, french, n) {
  const s = setOf(cls, false);
  return NAMES[french ? 2 : 1][s < 0 ? 2 + (n % 10) : s][(n >> 4) % 3];
}
// all the names in one picture: red the lettering, green the mark. Colours come from the shop's owner, in the shader
function signAtlas(k) {
  const c = document.createElement('canvas');
  c.width = CW * COLS * k; c.height = CH * ROWS * k;
  const g = c.getContext('2d');
  g.scale(k, k); g.fillStyle = '#000'; g.fillRect(0, 0, CW * COLS, CH * ROWS);
  const W0 = ['900 %px "Arial Black","Segoe UI Black","Yu Gothic","Hiragino Sans","Noto Sans JP",sans-serif', '700 %px Georgia,"Yu Mincho","Hiragino Mincho ProN","Noto Serif JP",serif', 'italic 800 %px "Trebuchet MS","Verdana","Yu Gothic","Hiragino Sans","Noto Sans JP",sans-serif'];
  const write = (s, set, v, name) => {
    const i = s * 36 + set * 3 + v, x = (i % COLS) * CW, y = Math.floor(i / COLS) * CH;
    g.save(); g.beginPath(); g.rect(x + 2, y + 2, CW - 4, CH - 4); g.clip();
    g.translate(x + 10, y + 11); g.scale(0.9, 0.9);
    g.fillStyle = g.strokeStyle = '#0f0';
    MARKS[set](g, (f) => { g.globalCompositeOperation = 'destination-out'; f(); g.globalCompositeOperation = 'source-over'; });
    g.restore(); g.save(); g.beginPath(); g.rect(x + 112, y + 2, CW - 116, CH - 4); g.clip();
    g.fillStyle = '#f00'; g.textBaseline = 'middle'; g.textAlign = 'left';
    let px = 84; g.font = W0[v].replaceAll('%', px);
    const w = g.measureText(name).width;
    if (w > CW - 140) { px *= (CW - 140) / w; g.font = W0[v].replaceAll('%', px); }
    g.fillText(name, x + 122, y + CH / 2 + 4);
    g.restore();
  };
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8;
  // (four hundred names: 0.1 s at once, half a second on a phone. Lettered a kind of shop at a time, sent when all are there)
  const all = NAMES.flatMap((L, s) => L.flatMap((V, set) => V.map((name, v) => [s, set, v, name])));
  const some = () => {
    for (const till = performance.now() + 8; all.length && performance.now() < till;) write(...all.shift());
    if (all.length) setTimeout(some, 0); else t.needsUpdate = true;
  };
  some();
  return t;
}

// the pictures, fetched once. Until they are here the rooms are a plain warm grey. A phone takes the half-size ones
const dot = (r, g, b) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t; };
export function shopUniforms() {
  const small = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
  const U = { uRoomTex: { value: dot(120, 104, 92) }, uRoomDat: { value: dot(255, 0, 0) }, uSignTex: { value: dot(0, 0, 0) }, uRoomK: { value: new THREE.Vector2(small ? 512 : 1024, small ? 7 : 16) } };
  if (typeof document === 'undefined') return U;
  const base = `${import.meta.env?.BASE_URL || '/'}textures/rooms/`;
  const get = (file, u, set) => loadPicture(base + file, (t) => { t.colorSpace = THREE.NoColorSpace; set(t); u.value = t; }, () => console.warn('shop rooms: could not load', file), { once: true });
  get(small ? 'rooms-s.webp' : 'rooms.webp', U.uRoomTex, (t) => { t.anisotropy = 4; });
  // (depth is read as it is, never blended: halfway between a lamp and the wall behind it there is nothing)
  get(small ? 'rooms-data-s.webp' : 'rooms-data.webp', U.uRoomDat, (t) => { t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; });
  U.uSignTex.value = signAtlas(small ? 0.5 : 1);
  return U;
}

// needs GLSL_UTIL, pick() (facade.js), uNight, uShut
export const SHOP_GLSL = /* glsl */ `
uniform sampler2D uRoomTex; uniform sampler2D uRoomDat; uniform sampler2D uSignTex; uniform vec2 uRoomK;
varying vec4 vShop; // along the wall (bays, from its start), its bays, what is mapped there (shopWord), units with a real sign on them
struct Unit { float k, x, w, set, own, var, shut, art, code, sign; bool front, west; };
// the unit at this point of the wall: x metres along it of its w, and all it is (shopUnit in rooms.js: the same sums)
Unit shopUnit(float seed, float bwm) {
  Unit U; float n = max(vShop.y, 0.01), i0 = floor(n + 0.5), nu = max(1.0, floor(n * bwm / ${UNIT.toFixed(1)} + 0.5));
  float word = floor(vShop.z + 0.5), type = mod(word, 16.0), mask = floor(vShop.w + 0.5);
  U.front = mod(floor(word / 16.0), 2.0) > 0.5; U.code = mod(floor(word / 32.0), 4.0); U.west = U.code > 1.5; if (U.code > 2.5) U.code = 1.0; float turn = floor(word / 128.0), t2 = floor(turn * 0.5 + 0.01);
  // (with the 3D pieces on, a unit starts where a bay does; painted, they share the wall out evenly)
  float u = clamp(vShop.x, 0.0, n - 0.0005), k = min(floor(u * nu / n), nu - 1.0), a = k * n / nu, b = (k + 1.0) * n / nu;
  if (!U.front) {
    a = floor(a + 0.001); b = floor(b + 0.001);
    if (u >= b) { k += 1.0; a = b; b = floor((k + 1.0) * n / nu + 0.001); }
  }
  U.k = k; U.x = (u - a) * bwm; U.w = max((b - a) * bwm, 0.1);
  float base = floor(pick(i0, seed, 3.0) * 12.0) + turn * 6.0 + t2, sp = floor(pick(i0, seed, 9.0) * 4.0), stp = sp < 0.5 ? 1.0 : sp < 1.5 ? 5.0 : sp < 2.5 ? 7.0 : 11.0;
  float sets = 12.0, s0 = 0.0;
  if (U.west) { sets = 10.0; s0 = 2.0; stp = sp < 0.5 ? 1.0 : sp < 1.5 ? 3.0 : sp < 2.5 ? 7.0 : 9.0; }
  U.set = s0 + mod(base + k * stp + 0.5, sets) - 0.5;
  U.sign = mod(floor(mask / exp2(k) + 0.001), 2.0) * step(k, 9.5);
  if (type > 0.5) {
    float tk = 0.0; for (int i = 0; i < 9; i++) { if (mod(floor(mask / exp2(tk) + 0.001), 2.0) > 0.5) break; tk += 1.0; }
    if (abs(k - tk) < 0.5) U.set = type - 1.0; else if (abs(U.set - type + 1.0) < 0.5) U.set = s0 + mod(base + tk * stp + 0.5, sets) - 0.5;
  }
  U.set = floor(U.set + 0.5);
  U.own = floor(mod(floor(pick(i0, seed, 17.0) * 8.0) + turn * 4.0 + t2 + k * 3.0 + 0.5, 8.0));
  float q = k + i0 * 7.0 + t2 * 13.0;
  U.var = floor(pick(q, seed, 23.0) * 3.0); U.shut = pick(q, seed, 5.0); U.art = pick(q, seed, 29.0);
  return U;
}
vec3 ownerC(float i) {
  i = mod(i + 0.5, 8.0);
  return ${OWNER.slice(0, 7).map((c, i) => `i < ${i + 1}.0 ? vec3(${c.map((v) => v.toFixed(3)).join(', ')})`).join('\n    : ')}
    : vec3(${OWNER[7].map((v) => v.toFixed(3)).join(', ')});
}
bool pale(float own) { own = mod(own + 0.5, 8.0); return own > 6.0 && own < 7.0 || own > 3.0 && own < 4.0; }
// a shop's name (x) and mark (y) at q (0..1 across its cell, 0..1 up it)
vec2 signAt(float code, float set, float var, vec2 q, vec2 dx, vec2 dy) {
  if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return vec2(0.0);
  float i = code * 36.0 + set * 3.0 + var, c = mod(i + 0.5, ${COLS}.0), r = floor((i + 0.5) / ${COLS}.0);
  vec2 S = vec2(1.0 / ${COLS}.0, 1.0 / ${ROWS}.0);
  return textureGrad(uSignTex, vec2(floor(c) + clamp(q.x, 0.01, 0.99), ${ROWS}.0 - 1.0 - r + clamp(q.y, 0.03, 0.97)) * S, dx * S, dy * S).rg;
}
// THE LINE: 12 degrees off upright, the slant everything in this city's print is cut on
const float SLANT = 0.2126;
// (outside Asia) the point of shop i's picture to read for q (0..1 across, 0..1 up), clear of its Japanese lettering
vec2 noKana(float i, vec2 q) {
  vec2 p = vec2(q.x * 1024.0, (1.0 - q.y) * 572.0);
${KANA.map(([s, a, b, c, d]) => `  if (abs(i - ${s}.0) < 0.5 && p.x > ${a}.0 && p.x < ${b}.0 && p.y > ${c}.0 && p.y < ${d}.0) q.x = ${(a / 1024).toFixed(5)};`).join('\n')}
  return q;
}
// THE ROOM of shop i. p: where the ray comes in (metres from the middle of the pane, and up from its foot), rd: its way
// (z into the room), mpp: metres to a pixel here. Returns the picture (linear) and, in w, how much of it glows.
// The picture was taken by a pinhole 7 m out from the glass, so any point of the room has one place in it, and the depth
// kept with it says whether the ray has reached what stands there yet: true parallax out of one picture
vec4 shopRad(float i, vec2 p, vec3 rd, float mpp, float lod, bool west) {
  const vec3 R = vec3(6.0, 3.35, 5.0); const float E = 7.0;
  vec3 ro = vec3(clamp(p.x, -2.99, 2.99), clamp(p.y, 0.01, 3.34), 0.0);
  vec3 lim = vec3(rd.x > 0.0 ? 3.0 : -3.0, rd.y > 0.0 ? R.y : 0.0, R.z), te = (lim - ro) / rd;
  float t1 = min(min(te.x, te.y), te.z);
  vec3 pe = ro + rd * t1;
  const vec2 C = vec2(0.0, 1.6);
  vec2 a = ro.xy, b = C + (pe.xy - C) * E / (E + pe.z); // on the picture (in metres at the glass) a straight line
  float ka = 1.0 / E, kb = 1.0 / (E + pe.z);
  vec2 org = vec2(mod(i + 0.5, 4.0), floor((i + 0.5) / 4.0)); org.x = floor(org.x);
  vec2 S = vec2(0.25, 1.0 / 3.0), h = 1.5 / vec2(uRoomK.x, uRoomK.x * 0.559);
  #define ROOM_UV(q) ((org + clamp(vec2((q).x / R.x + 0.5, (q).y / R.y), h, 1.0 - h)) * S)
  float N = max(4.0, floor(mix(uRoomK.y, 4.0, lod))), s = 1.0, s0 = 0.0, tries = 0.0, side = 0.0;
  bool ahead = true, hit = false; // (ahead: still on this side of whatever stands there)
  for (float j = 1.0; j <= 16.0; j++) {
    if (j > N) break;
    float sj = j / N, z = 1.0 / mix(ka, kb, sj) - E, d = textureLod(uRoomDat, ROOM_UV(mix(a, b, sj)), 0.0).r * R.z;
    if (d > z) ahead = true;
    else if (ahead && tries < 3.0) {
      // it has passed something since the last step: where? On its face, or round its edge: then it is a side the
      // picture never saw if it is close behind, the edge's own colour in shade; else the ray goes on behind the thing
      float lo = s0, hi = sj, g = 0.0;
      for (int k = 0; k < 6; k++) { float m = (lo + hi) * 0.5; z = 1.0 / mix(ka, kb, m) - E; d = textureLod(uRoomDat, ROOM_UV(mix(a, b, m)), 0.0).r * R.z; if (d < z) { hi = m; g = z - d; } else lo = m; }
      if (g < 0.4) { s = hi; hit = true; side = smoothstep(0.08, 0.14, g); break; }
      ahead = false; tries += 1.0;
    }
    s0 = sj;
  }
  vec2 uv = ROOM_UV(mix(a, b, s));
  if (west) { vec2 q = uv / S - org, k = noKana(i, q); if (k.x < q.x) { uv = (org + k) * S; side = 0.0; } }
  vec2 g = textureLod(uRoomDat, uv, 0.0).rg;
  // (come to the wall behind something that stands before it in the picture: nobody saw what is there. In its shade)
  float hid = hit ? 0.0 : smoothstep(0.15, 0.3, pe.z - g.x * R.z), l = clamp(log2(max(mpp * uRoomK.x / R.x, 1.0)), 0.0, 5.0);
  vec3 c = pow(textureLod(uRoomTex, uv, hid > 0.5 ? max(l, 3.0) : l).rgb, vec3(2.2)) * (1.0 - 0.45 * hid) * (1.0 - 0.3 * side);
  float zz = 1.0 / mix(ka, kb, s) - E;
  return vec4(c * mix(1.0, 0.86 + 0.3 * exp(-zz), 1.0 - uNight), g.y * (1.0 - hid));
}
// A ROLLER SHUTTER as its owner left it: steel slats with a painting over them (the name on a slanted band, the shop's
// mark on a disc, orbits, or bare with its notices), dirt risen from the street, a rubber foot, a lock. q: metres from
// its middle and up from the street; D: its width and height; f: a pixel (metres)
vec3 shutterC(vec2 q, vec2 D, Unit U, vec2 f, float seed) {
  vec3 o = ownerC(U.own), o2 = ownerC(U.own + 3.0), pap = vec3(0.93, 0.9, 0.83), ink = vec3(0.1, 0.085, 0.13);
  vec3 steel = mix(vec3(0.66, 0.68, 0.7), vec3(0.8, 0.77, 0.7), step(0.5, fract(U.art * 7.3)));
  vec2 dx = dFdx(q), dy = dFdy(q);
  float w = max(f.x, f.y), x = q.x + (q.y - 1.5) * SLANT; // (sheared: x along the falling line)
  vec3 c = steel;
  float hw = D.x * 0.5, sw = min(D.x - 0.5, 4.6), sh = sw * ${(CH / CW).toFixed(4)};
  vec2 sg = signAt(U.code, U.set, U.var, (q - vec2(-sw * 0.5, 1.62 - sh * 0.5)) / vec2(sw, sh), dx / vec2(sw, sh), dy / vec2(sw, sh));
  if (U.art < 0.38) { // the owner's band and the name on it
    float b = band(q.y, 1.62, sh + 0.5, w);
    c = mix(c, o, b);
    c = mix(c, o2, max(band(q.y, 1.62 + sh * 0.5 + 0.34, 0.09, w), band(q.y, 1.62 - sh * 0.5 - 0.34, 0.09, w)));
    c = mix(c, pale(U.own) ? ink : pap, max(sg.x, sg.y));
  } else if (U.art < 0.66) { // a door of colour cut on the slant, the mark big on a disc
    c = mix(o, o2, smoothstep(-w, w, x - hw * 0.25));
    c = mix(c, pap, band(x, hw * 0.25, 0.09, w));
    vec2 dq = q - vec2(hw * 0.25, 1.62);
    float r = min(1.02, hw * 0.75);
    c = mix(c, pap, 1.0 - smoothstep(r - w, r + w, length(dq)));
    c = mix(c, ink, band(length(dq), r - 0.09, 0.03, w));
    float ms = r * 1.3; vec2 mq = dq / ms + 0.5; // (the mark is the first sixth of the cell)
    vec2 K = vec2(0.156, 0.9), O = vec2(0.0156, 0.09);
    if (max(abs(mq.x - 0.5), abs(mq.y - 0.5)) < 0.5) c = mix(c, pale(U.own) ? ink : o, signAt(U.code, U.set, U.var, O + mq * K * vec2(0.9, 0.9), dx / ms * K, dy / ms * K).y);
  } else if (U.art < 0.86) { // orbits, printed a little out of register
    c = mix(steel, pap, 0.6);
    vec2 oc = vec2(hw * 0.55, 0.35);
    for (int i = 0; i < 4; i++) { float r = 0.7 + float(i) * 0.62; c = mix(c, i == 1 ? o2 : o, band(length((q - oc) * vec2(1.0, 1.25)), r, i == 2 ? 0.3 : 0.12, w)); }
    c = mix(c, o, 1.0 - smoothstep(0.34 - w, 0.34 + w, length(q - oc - vec2(-1.1, 1.35))));
    c = mix(c, ink, 0.9 * band(length((q - oc - vec2(0.035, -0.03)) * vec2(1.0, 1.25)), 1.32, 0.025, w));
  }
  // paper on it: the hours by the lock, a notice or two, one half torn off
  for (int i = 0; i < 3; i++) {
    float h = hh(vec2(float(i) + 3.0, U.k * 3.7) + seed), px = (float(i) - 1.0) * D.x * 0.29 + (h - 0.5) * 0.5;
    if (h < 0.4 || abs(px) > hw - 0.35) continue;
    vec2 n = vec2(q.x - px + (q.y - 1.3) * (h - 0.7) * 0.2, q.y - 1.12 - h * 0.18) / vec2(0.15, 0.2);
    float pm = box2(n, vec2(-1.0), vec2(1.0, h > 0.8 ? 0.35 + 0.3 * sin(n.x * 7.0) : 1.0), f / vec2(0.15, 0.2));
    vec3 pc = mix(vec3(0.95, 0.93, 0.86), i == 1 ? o2 : vec3(0.96, 0.8, 0.2), step(0.45, n.y) * step(0.6, h));
    pc = mix(pc, ink, 0.85 * band(fract(n.y * 3.0), 0.5, 0.3, f.y * 15.0) * step(abs(n.x), 0.75 - 0.4 * hh(vec2(floor(n.y * 3.0), h))) * (1.0 - smoothstep(0.02, 0.06, w)));
    c = mix(c, pc, pm);
  }
  // the slats: each a shallow curve, light on its shoulder, a dark joint under it (gone before they'd shimmer)
  float s = fract(q.y / 0.095), k = 1.0 - smoothstep(0.015, 0.045, f.y);
  c *= mix(0.94, 0.8 + 0.3 * smoothstep(0.15, 0.75, s) - 0.42 * (1.0 - smoothstep(0.0, 0.14, s)) - 0.12 * smoothstep(0.86, 1.0, s), k);
  // wear: flaked paint, runs of rust under the joints, the street's dirt splashed up the foot
  float gr = vn(q * vec2(9.0, 2.2) + seed * 31.0 + U.k);
  c = mix(c, steel * 0.75, smoothstep(0.7, 0.78, vn(q * vec2(7.0, 11.0) + seed * 17.0 + U.k * 3.0)) * 0.55 * k);
  c = mix(c, vec3(0.45, 0.3, 0.22), 0.3 * smoothstep(0.62, 0.85, gr) * smoothstep(1.5, 0.1, q.y));
  c *= mix(0.66, 1.0, smoothstep(0.05, 0.7, q.y + 0.25 * gr));
  c = mix(c, vec3(0.16, 0.16, 0.18), 1.0 - smoothstep(0.09 - f.y, 0.09 + f.y, q.y));
  c = mix(c, vec3(0.86, 0.68, 0.3), box2(q, vec2(-0.05, 0.13), vec2(0.05, 0.24), f)); // the lock
  c = mix(c, vec3(0.34, 0.35, 0.38), 1.0 - box2(q, vec2(-hw + 0.07, -1.0), vec2(hw - 0.07, 9.0), f)); // its rails
  c *= 1.0 - 0.45 * smoothstep(D.y - 0.5, D.y, q.y); // (in the shade of its box)
  return c;
}
`;
