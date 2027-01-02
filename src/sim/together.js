// EXPLORING TOGETHER, the plain part of it: what the players of a crew (net/session.js) tell each other about where they are
// while no mission is on, read and cleaned, and how a friend moves between two such messages.
//
//   { k: where, n: its name, x, y, z, yaw, a: how the body is (render/chars/bodyNet.js), g: on the ground }   aboard Eden, or in the sim
//   the same with la, lo in place of x, z, and u: how high over the ground there                in a street on Earth
//     (y alone put friends under the street or up in the air: the ground's own height comes in finer and finer as a city loads,
//     and is not the same on two machines until it all has)
//   and with car, m (which of that kind's models), paint, p, r                                                                  at the wheel there
//   { k: 'arcade', room: which one, x, z: in its room, la, lo: its door }                        inside an arcade
//   with sit: how high the seat is they are on; or down: knocked over; or on, seat: riding along in that friend's vehicle
//   { k: 'off', n }                                                                            anywhere else: only its name
export const SEND_S = 0.1, LATE_S = 0.16;
export const KINDS = ['deck', 'sim', 'street', 'arcade'];
// two who are in the same one of these can see each other
export const placeOf = (w) => (w.k === 'arcade' ? `arcade ${w.room}` : w.k);
const num = (v, lo, hi) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : 0);
export const plain = (v, n = 40) => String(v ?? '').replace(/[^\p{L}\p{N} _.,·\-']/gu, '').trim().slice(0, n);

// how high a friend is drawn: the height itself out of a mission (world), and in one over the street under them, whatever else
// they carry (a mission's replica gives everybody a y of its own, always 0: a guest had the host 22 m under the street)
export const heightOf = (p, world, floor) => (world ? p.y : floor(p.x, p.z) + Math.max(-6, p.h || 0));

// how a body is: the first four always, the rest where there is something to say
export function cleanBody(a) {
  a = Array.isArray(a) ? a : []; const some = (v, m) => (Number.isFinite(v) ? num(v, -m, m) : null), wall = Number.isFinite(a[4]) && Number.isFinite(a[5]), more = wall || Number.isFinite(a[6]) || a[8] || a[9];
  return [typeof a[0] === 'string' && /^[\w-]{1,32}$/.test(a[0]) ? a[0] : 'idle', num(a[1], 0, 600), a[2] == null ? 1 : num(a[2], -4, 4), num(a[3], 0, 2) | 0, ...(more ? [wall ? some(a[4], 7) : null, wall ? some(a[5], 7) : null, some(a[6], 7), num(a[7], -1.6, 1.6), num(a[8], -3.2, 3.2), a[9] ? 1 : 0] : [])];
}
// what a weapon put into the air: kind → how many numbers belong to it (the last is a colour)
const ACT = { c: 16, r: 6, s: 13, b: 8, l: 8 }, ARTS = ['tdash', 'counter', 'slice', 'mark', 'echo', 'slowaim', 'mend', 'seal', 'decoy', 'shrine'];
export function cleanActs(L) {
  const out = []; for (const a of (Array.isArray(L) ? L : []).slice(0, 16)) {
    if (!Array.isArray(a)) continue; if (a[0] === 'a') { const k = a[a.length - 1], at = a.length === 5 ? a.slice(1, 4) : []; if (ARTS.includes(k) && at.every(Number.isFinite)) out.push(['a', ...at.map((v) => num(v, -60, 60)), k]); continue; } // (a seal is laid somewhere else than where they stand)
    const n = Object.hasOwn(ACT, a[0]) && ACT[a[0]]; if (!n || a.length !== n + 1 || !a.slice(1).every(Number.isFinite)) continue;
    out.push([a[0], ...a.slice(1).map((v, i) => (i === n - 1 ? num(v, 0, 0xffffff) | 0 : num(v, -500, 500)))]);
  }
  return out;
}

// what somebody is driving on a mission: [kind, model, paint, pitch, roll], or null
export function cleanRide(v) {
  if (!Array.isArray(v) || typeof v[0] !== 'string' || !/^[\w-]{1,24}$/.test(v[0])) return null;
  return [v[0], typeof v[1] === 'string' && /^[\w-]{1,32}$/.test(v[1]) ? v[1] : 0, Number.isInteger(v[2]) ? v[2] & 0xffffff : null, num(v[3], -2, 2), num(v[4], -2, 2)];
}

// somebody else's message → safe to use, or null
export function clean(w) {
  if (!w || typeof w !== 'object') return null;
  const k = KINDS.includes(w.k) ? w.k : 'off', n = plain(w.n) || 'Somewhere'; if (k === 'off') return { k, n };
  const room = k === 'arcade' && /^[a-z-]{1,32}$/.test(w.room) && w.room; if (k === 'arcade' && !(room && Number.isFinite(+w.la) && Number.isFinite(+w.lo))) return { k: 'off', n };
  const o = { k, n, y: num(w.y, -12000, 12000), yaw: num(w.yaw, -1e4, 1e4), g: !!w.g, a: cleanBody(w.a) };
  if (Number.isFinite(w.u)) o.u = num(w.u, -500, 2000);
  if (/^p\d{1,4}$/.test(w.on)) { o.on = w.on; o.seat = num(w.seat, 1, 7) | 0; } else if (w.sit) { o.sit = num(w.sit, 0.2, 1.2) || 0.45; if (w.lap) o.lap = 1; } else if (w.down) o.down = true;
  if (k === 'street') { if (!Number.isFinite(+w.la) || !Number.isFinite(+w.lo)) return { k: 'off', n }; o.la = num(w.la, -90, 90); o.lo = num(w.lo, -180, 180); if (typeof w.car === 'string' && /^[\w-]{1,24}$/.test(w.car)) { o.car = w.car; o.paint = Number.isInteger(w.paint) ? w.paint & 0xffffff : null; if (typeof w.m === 'string' && /^[\w-]{1,32}$/.test(w.m)) o.m = w.m; o.p = num(w.p, -2, 2); o.r = num(w.r, -2, 2); } }
  else { if (room) { o.room = room; o.la = num(w.la, -90, 90); o.lo = num(w.lo, -180, 180); } o.x = num(w.x, -2000, 2000); o.z = num(w.z, -2000, 2000); }
  return o;
}

const turn = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
// where a friend is now: between the last messages, a moment late, so that they walk and do not hop
export class Track {
  constructor() { this.L = []; }
  get last() { return this.L[this.L.length - 1]?.w || null; }
  push(w, t) { const was = this.last; if (was && (placeOf(was) !== placeOf(w) || (was.car || '') !== (w.car || '') || (was.on || '') !== (w.on || ''))) this.L.length = 0; this.L.push({ w, t }); if (this.L.length > 12) this.L.shift(); }
  at(t) {
    const L = this.L; if (!L.length) return null; t -= LATE_S; while (L.length > 2 && L[1].t <= t) L.shift();
    const A = L[0], B = L[1]; if (!B || t <= A.t) return A.w; const k = Math.min(1, (t - A.t) / Math.max(1e-3, B.t - A.t)), a = A.w, b = B.w; if (b.k === 'off') return b;
    const [x, z] = b.k === 'street' ? ['la', 'lo'] : ['x', 'z'], far = Math.hypot(b[x] - a[x], b[z] - a[z]) * (b.k === 'street' ? 1e5 : 1); if (far > 40) return b; // (they went somewhere else)
    return { ...b, [x]: a[x] + (b[x] - a[x]) * k, [z]: a[z] + (b[z] - a[z]) * k, y: a.y + (b.y - a.y) * k, ...(a.u != null && b.u != null && { u: a.u + (b.u - a.u) * k }), yaw: turn(a.yaw, b.yaw, k), ...(b.car && { p: a.p + (b.p - a.p) * k, r: a.r + (b.r - a.r) * k }) };
  }
}

// an invite as a link: opened, the game asks to join with it
export const linkOf = (base, { room, invite }) => `${String(base).replace(/[?#].*$/, '')}#${room ? `room=${room}` : `crew=${invite}`}`;
export function linked(hash) {
  const q = new URLSearchParams(String(hash).replace(/^#/, '')), room = q.get('room'), invite = q.get('crew');
  if (room && /^[A-Za-z0-9]{5}$/.test(room)) return { room: room.toUpperCase() }; if (invite && /^OSI[01]\.[\w-]{20,20000}$/.test(invite)) return { invite }; return null;
}
