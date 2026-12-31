// EXPLORING TOGETHER, the plain part of it: what the players of a crew (net/session.js) tell each other about where they are
// while no mission is on, read and cleaned, and how a friend moves between two such messages.
//
//   { k: where, n: its name, x, y, z, yaw, a: [clip, time, speed, held], g: on the ground }   aboard Eden, or in the sim
//   the same with la, lo in place of x, z                                                      in a street on Earth
//   and with car, paint, p, r                                                                  at the wheel there
//   with sit: how high the seat is they are on; or down: knocked over
//   { k: 'off', n }                                                                            anywhere else: only its name
export const SEND_S = 0.1, LATE_S = 0.16;
export const KINDS = ['deck', 'sim', 'street'];
const num = (v, lo, hi) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : 0);
export const plain = (v, n = 40) => String(v ?? '').replace(/[^\p{L}\p{N} _.,·\-']/gu, '').trim().slice(0, n);

// somebody else's message → safe to use, or null
export function clean(w) {
  if (!w || typeof w !== 'object') return null;
  const k = KINDS.includes(w.k) ? w.k : 'off', n = plain(w.n) || 'Somewhere'; if (k === 'off') return { k, n };
  const a = Array.isArray(w.a) ? w.a : [], o = { k, n, y: num(w.y, -12000, 12000), yaw: num(w.yaw, -1e4, 1e4), g: !!w.g, a: [/^[\w-]{1,32}$/.test(a[0]) ? a[0] : 'idle', num(a[1], 0, 600), num(a[2], 0, 4) || 1, num(a[3], 0, 2) | 0] };
  if (w.sit) o.sit = num(w.sit, 0.2, 1.2) || 0.45; else if (w.down) o.down = true;
  if (k === 'street') { if (!Number.isFinite(+w.la) || !Number.isFinite(+w.lo)) return { k: 'off', n }; o.la = num(w.la, -90, 90); o.lo = num(w.lo, -180, 180); if (typeof w.car === 'string' && /^[\w-]{1,24}$/.test(w.car)) { o.car = w.car; o.paint = Number.isInteger(w.paint) ? w.paint & 0xffffff : null; o.p = num(w.p, -2, 2); o.r = num(w.r, -2, 2); } }
  else { o.x = num(w.x, -2000, 2000); o.z = num(w.z, -2000, 2000); }
  return o;
}

const turn = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
// where a friend is now: between the last messages, a moment late, so that they walk and do not hop
export class Track {
  constructor() { this.L = []; }
  get last() { return this.L[this.L.length - 1]?.w || null; }
  push(w, t) { const was = this.last; if (was && (was.k !== w.k || (was.car || '') !== (w.car || ''))) this.L.length = 0; this.L.push({ w, t }); if (this.L.length > 12) this.L.shift(); }
  at(t) {
    const L = this.L; if (!L.length) return null; t -= LATE_S; while (L.length > 2 && L[1].t <= t) L.shift();
    const A = L[0], B = L[1]; if (!B || t <= A.t) return A.w; const k = Math.min(1, (t - A.t) / Math.max(1e-3, B.t - A.t)), a = A.w, b = B.w; if (b.k === 'off') return b;
    const [x, z] = b.k === 'street' ? ['la', 'lo'] : ['x', 'z'], far = Math.hypot(b[x] - a[x], b[z] - a[z]) * (b.k === 'street' ? 1e5 : 1); if (far > 40) return b; // (they went somewhere else)
    return { ...b, [x]: a[x] + (b[x] - a[x]) * k, [z]: a[z] + (b[z] - a[z]) * k, y: a.y + (b.y - a.y) * k, yaw: turn(a.yaw, b.yaw, k), ...(b.car && { p: a.p + (b.p - a.p) * k, r: a.r + (b.r - a.r) * k }) };
  }
}

// an invite as a link: opened, the game asks to join with it
export const linkOf = (base, { room, invite }) => `${String(base).replace(/[?#].*$/, '')}#${room ? `room=${room}` : `crew=${invite}`}`;
export function linked(hash) {
  const q = new URLSearchParams(String(hash).replace(/^#/, '')), room = q.get('room'), invite = q.get('crew');
  if (room && /^[A-Za-z0-9]{5}$/.test(room)) return { room: room.toUpperCase() }; if (invite && /^OSI[01]\.[\w-]{20,20000}$/.test(invite)) return { invite }; return null;
}
