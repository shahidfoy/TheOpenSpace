import * as THREE from 'three';
import { signTexture } from '../../lean.js';
import { CEIL } from './field.js';

// THE SIGNS THAT SHOW THE WAY. Hung across the passages every so often, one face for each way you may come: which way to
// each line's platforms (its colour, letter, name, and where its trains go), and which way to the numbered exits. On the
// platforms, the way to the stairs and the exits over them. The arrows aren't guessed: from every stair the floor plan is
// felt out (field.js), and a sign's arrow is where the way to that stair goes in the next few metres.
const CELL = 2, REACH = 170, LOOK = 5, EVERY = 24; // m, m, cells, m
const LOOKS = { // (each city's own manner)
  box: { bg: '#14161a', ink: '#ffffff', exit: '#ffd23c', exitInk: '#14161a', out: ['出口', 'Exit'], to: '方面' },
  ring: { bg: '#ffffff', ink: '#1c2f86', exit: '#ffd329', exitInk: '#14161a', out: ['Way out'], trains: 'Underground' },
  vault: { bg: '#123b6d', ink: '#ffffff', exit: '#123b6d', exitInk: '#ffffff', out: ['Sortie'], trains: 'Métro' },
  steel: { bg: '#111214', ink: '#ffffff', exit: '#c8202f', exitInk: '#ffffff', out: ['Exit'], trains: 'Subway', rule: true },
};
const WINDS = { ring: ['Northbound', 'Eastbound', 'Southbound', 'Westbound'], vault: ['Direction nord', 'Direction est', 'Direction sud', 'Direction ouest'], steel: ['Uptown', 'Eastbound', 'Downtown', 'Westbound'], box: ['Northbound', 'Eastbound', 'Southbound', 'Westbound'] };
// the word for trains that go along (dx, dz), where no list of the line's stations says
export const bound = (style, dx, dz) => (WINDS[style] || WINDS.box)[Math.abs(dz) >= Math.abs(dx) ? (dz < 0 ? 0 : 2) : dx > 0 ? 1 : 3];

// which way, seen by someone walking along (fx, fz), does (wx, wz) lie: 0 ahead, -1 left, 1 right, null behind them
export function arrowFor(fx, fz, wx, wz) {
  const l = Math.hypot(wx, wz) || 1, on = (wx * fx + wz * fz) / l, side = (wx * -fz + wz * fx) / l;
  return on > 0.55 ? 0 : on < -0.55 ? null : side > 0 ? 1 : -1;
}

export class WayPlan {
  // (fine: every metre, for a station with passages hardly wider than the stairs in them)
  constructor(F, fine = false) { this.F = F; this.open = new Map(); this.c = fine ? 1 : CELL; this.look = (LOOK * CELL) / this.c; }
  floor(i, j) { const k = i * 65536 + j; let v = this.open.get(k); if (v === undefined) this.open.set(k, (v = this.F.d(i * this.c, j * this.c) < -0.6)); return v; }
  cell(x, z, r = (2 * CELL) / this.c) { const i = Math.round(x / this.c), j = Math.round(z / this.c); let b = null, bd = 1e9; for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) if (this.floor(i + a, j + c)) { const d = Math.hypot((i + a) * this.c - x, (j + c) * this.c - z); if (d < bd) { bd = d; b = (i + a) * 65536 + j + c; } } return b; }
  // how far every cell within reach is from (x, z), over the floor
  from(x, z) {
    const D = new Map(), k0 = this.cell(x, z); if (k0 == null) return D; D.set(k0, 0); let ring = [k0];
    for (let s = 1; ring.length && s * this.c < REACH; s++) { const next = []; for (const k of ring) { const i = Math.floor(k / 65536), j = k % 65536; for (const [a, b] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { const q = (i + a) * 65536 + j + b; if (D.has(q) || !this.floor(i + a, j + b)) continue; D.set(q, s); next.push(q); } } ring = next; }
    return D;
  }
  // from (x, z), where the way down D has got to a few metres on: [dx, dz], how far it is in all; or null: no way
  next(D, x, z) {
    let k = this.cell(x, z); if (k == null || !D.has(k)) return null; const d0 = D.get(k); if (d0 * this.c < 2 * CELL) return null;
    for (let n = 0; n < this.look && D.get(k) > 0; n++) { const i = Math.floor(k / 65536), j = k % 65536; let b = k; for (let a = -1; a < 2; a++) for (let c = -1; c < 2; c++) { const q = (i + a) * 65536 + j + c; if (D.has(q) && D.get(q) < D.get(b)) b = q; } if (b === k) break; k = b; }
    return { dx: Math.floor(k / 65536) * this.c - x, dz: (k % 65536) * this.c - z, d: d0 * this.c };
  }
}

const TEX = new Map();
function arrow(g, x, y, r, dir, ink) { // (dir: 0 up, ±1 to a side, 2 down)
  g.save(); g.translate(x, y); g.rotate(dir === 2 ? Math.PI : (dir * Math.PI) / 2); g.strokeStyle = ink; g.lineWidth = r * 0.3; g.lineCap = 'butt'; g.lineJoin = 'miter';
  g.beginPath(); g.moveTo(0, r * 0.85); g.lineTo(0, -r * 0.6); g.moveTo(-r * 0.68, -r * 0.05); g.lineTo(0, -r * 0.75); g.lineTo(r * 0.68, -r * 0.05); g.stroke(); g.restore();
}
// a sign's face. items, from left to right: { arrow, exits: ['1', …] } or { arrow, line: { colour, ref, name, en, to: [] } }; wide: its width over its height
export function signFace(items, style, wide, jp) {
  const K = LOOKS[style] || LOOKS.box, key = JSON.stringify([items, style, wide.toFixed(1), jp]); let t = TEX.get(key); if (t) return t;
  const H = 144, W = Math.round(H * wide), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), F = style === 'box' ? '"Hiragino Sans", "Yu Gothic", "Noto Sans JP", "Segoe UI", sans-serif' : '"Helvetica Neue", Arial, sans-serif';
  const fit = (s, weight, size, w) => { let z = size; do { g.font = `${weight} ${z}px ${F}`; z -= 2; } while (z > 14 && g.measureText(s).width > w); };
  g.fillStyle = K.bg; g.fillRect(0, 0, W, H); g.textBaseline = 'middle'; g.textAlign = 'left';
  const share = items.map((q) => (q.exits ? 1 : 1.75)), sum = share.reduce((a, b) => a + b, 0); let x0 = 0;
  items.forEach((q, n) => {
    const w = (W * share[n]) / sum, ink = q.exits ? K.exitInk : K.ink, right = q.arrow === 1, ax = right ? x0 + w - 62 : x0 + 62; let x = right || q.arrow == null ? x0 + 26 : x0 + 122; const room = w - (q.arrow == null ? 52 : 150);
    if (q.exits) { g.fillStyle = K.exit; g.fillRect(x0, 0, w, H); }
    if (n) { g.fillStyle = q.exits || items[n - 1].exits ? K.bg : ink; g.globalAlpha = q.exits ? 1 : 0.35; g.fillRect(x0 - 1, 12, 3, H - 24); g.globalAlpha = 1; }
    if (q.arrow != null) arrow(g, ax, H / 2, 40, q.arrow, ink); g.fillStyle = ink;
    if (q.exits) {
      const out = K.out[jp || style !== 'box' ? 0 : 1], nos = q.exits.filter(Boolean).join(' · ');
      fit(out, 700, nos || jp ? 50 : 60, room); g.fillText(out, x, nos || jp ? 50 : H / 2); if (nos || jp) { const s = (jp ? 'Exit ' : '') + nos; fit(s, 600, 38, room); g.fillText(s, x, 104); }
    } else {
      const L = q.line, r = 40, cx = x + r; g.fillStyle = L.colour || '#7a828c'; g.beginPath(); g.arc(cx, H / 2, r, 0, 7); g.fill(); if (style === 'vault' || style === 'steel') { g.strokeStyle = '#fff'; g.lineWidth = 4; g.stroke(); }
      if (style === 'box') { g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, H / 2, r * 0.7, 0, 7); g.fill(); g.fillStyle = '#14161a'; } else g.fillStyle = '#fff';
      if (L.ref) { g.textAlign = 'center'; fit(L.ref, 800, 44, r * 1.2); g.fillText(L.ref, cx, H / 2 + 2); g.textAlign = 'left'; }
      else { g.fillRect(cx - 15, H / 2 - 20, 30, 32); g.fillStyle = L.colour || '#7a828c'; g.fillRect(cx - 11, H / 2 - 15, 22, 12); g.fillRect(cx - 10, H / 2 + 3, 6, 5); g.fillRect(cx + 4, H / 2 + 3, 6, 5); } // (a train's front)
      x += r * 2 + 16; const rw = room - r * 2 - 16, a = (jp && L.name) || L.en || L.name || K.trains || 'Subway', to = (L.to || []).join(' · '), b = [jp && L.en && L.en !== a ? L.en : '', to && (L.named ? (jp ? to + K.to : 'for ' + to) : to)].filter(Boolean).join('  ');
      g.fillStyle = K.ink; fit(a, 700, b ? 48 : 58, rw); g.fillText(a, x, b ? 50 : H / 2); if (b) { fit(b, 600, 34, rw); g.fillText(b, x, 103); }
    }
    x0 += w;
  });
  if (K.rule) { g.fillStyle = '#fff'; g.fillRect(0, 7, W, 4); }
  t = signTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; TEX.set(key, t);
  if (TEX.size > 90) { const [k0, t0] = TEX.entries().next().value; TEX.delete(k0); t0.dispose(); } return t;
}

// a sign come within sight, or out of it: painted, or its picture let go
export function faced(m) { const on = m.visible, M = m.material; if (on === !!M.map) return; M.map = on ? m.userData.face() : null; M.needsUpdate = true; }

// what a sign at (x, z) says to someone walking along (fx, fz). ways: [{ D: from(), line or exit: 'no', key }]
export function sayAt(plan, ways, x, z, fx, fz) {
  const lines = new Map(), exits = [];
  for (const w of ways) {
    const q = plan.next(w.D, x, z); if (!q) continue; const a = arrowFor(fx, fz, q.dx, q.dz); if (a == null) continue;
    if (w.line) { const e = lines.get(w.key); if (!e || q.d < e.d) lines.set(w.key, { d: q.d, arrow: a, line: w.line }); } else exits.push({ d: q.d, arrow: a, nos: [w.exit].flat() });
  }
  // (one line's two platforms, the same way: said once, with where both go)
  const all = []; for (const q of [...lines.values()].sort((a, b) => a.d - b.d)) { const e = all.find((o) => o.arrow === q.arrow && o.line.en === q.line.en && o.line.colour === q.line.colour); if (e) e.line = { ...e.line, to: [...new Set([...(e.line.to || []), ...(q.line.to || [])])].slice(0, 2) }; else all.push(q); }
  const L = all.slice(0, 2); exits.sort((a, b) => a.d - b.d);
  const out = L.map(({ arrow: a, line }) => ({ arrow: a, line }));
  if (exits.length) out.push({ arrow: exits[0].arrow, exits: [...new Set(exits.filter((e) => e.arrow === exits[0].arrow).flatMap((e) => e.nos.map((no) => String(no || ''))))].slice(0, 4).sort() });
  return out.sort((a, b) => a.arrow - b.arrow); // (what lies to the left stands on the left)
}

// U: the station's builder (concourse.js); strips: its passages. Hangs the signs, and gives U.exitsOf(X): the exits near stair X
export function* hangSigns(U, strips, order) {
  const plan = new WayPlan(U.field, U.fine), ways = [], end = (X) => [X.m[0] + X.u[0] * (X.run + 1.6), X.m[1] + X.u[1] * (X.run + 1.6)];
  for (const X of U.wells) { const [x, z] = end(X), D = plan.from(x, z); if (D.size > 4) for (const line of X.plat ? [X.line].flat() : [0]) ways.push(X.plat ? { X, D, line, key: `${line?.en}|${line?.colour}|${line?.to}` } : { X, D, exit: X.no }); yield; }
  // (from a lower storey: up the stairs to the ways out of the one above)
  for (const { X, of } of U.ups || []) { const D = plan.from(X.m[0] - X.u[0] * 1.6, X.m[1] - X.u[1] * 1.6), exit = of.exitsOf?.(X) || []; if (D.size > 4 && exit.length) ways.push({ X, D, exit, up: true }); yield; }
  for (const { x, z, exit } of U.beyond || []) { const D = plan.from(x, z); if (D.size > 4) ways.push({ X: { plat: false }, D, exit, up: true }); yield; } // (ways out past the tile's edge)
  const put = (x, y, z, fx, fz, w, items) => { // (seen by whoever walks along f)
    if (!items.length) return; if (w < 3.6 && items.length > 2) items = items.filter((q, i) => i !== items.map((e) => !!e.line).lastIndexOf(true)); const h = 0.52, m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial());
    m.visible = false; m.userData.face = () => signFace(items, U.style, w / h, U.jp); // (painted once you are near: railways.js, faced)
    m.position.set(x - fx * 0.05, y, z - fz * 0.05); m.rotation.y = Math.atan2(-fx, -fz); m.renderOrder = order; m.name = 'way-sign'; m.userData.far = 60; m.userData.says = items; U.signs.push(m);
  };
  const near = [];
  for (const s of strips) {
    let run = EVERY / 2; for (let i = 0; i + 1 < s.P.length; i++) {
      const [ax, az] = s.P[i], [bx, bz] = s.P[i + 1], l = Math.hypot(bx - ax, bz - az); if (l < 0.5) continue; const vx = (bx - ax) / l, vz = (bz - az) / l;
      for (; run < l; run += EVERY) {
        for (const o of [0, 3, -3, 6, -6]) { const at = run + o, x = ax + vx * at, z = az + vz * at; if (at < 0 || at > l || x < 3 || z < 3 || x > U.S - 3 || z > U.S - 3 || near.some(([a, b]) => Math.hypot(a - x, b - z) < EVERY * 0.6)) continue;
          let w = 0; for (const k of [5, 4.2, 3.4, 2.8]) if ([-1, -0.5, 0, 0.5, 1].every((e) => U.field.d(x - vz * e * (k / 2 + 0.3), z + vx * e * (k / 2 + 0.3)) < -0.05)) { w = k; break; } if (!w) continue;
          const A = sayAt(plan, ways, x, z, vx, vz), B = sayAt(plan, ways, x, z, -vx, -vz); if (!A.length && !B.length) continue;
          // (nothing on from here that way: the station's name, not a blank)
          const H = U.near(x, z) || U.lower.map((L) => L.near(x, z)).find(Boolean), who = H?.name ? [{ arrow: null, line: { colour: '#7a828c', name: H.name, en: H.en } }] : []; if (!A.length) A.push(...who); if (!B.length) B.push(...who);
          const y = U.field.y(x, z) + 2.62; put(x, y, z, vx, vz, w, A); put(x, y, z, -vx, -vz, w, B); U.hanger(x, y, z, [-vz, vx], w, U.field.y(x, z) + CEIL); near.push([x, z]); break; }
      }
      run -= l; yield;
    }
  }
  // the platforms: to the stairs, and what is up them
  U.exitsOf = (X) => { if (X.exits) return X.exits; const [x, z] = end(X), k = plan.cell(x, z), L = []; for (const w of ways) if (!w.line && (w.up || !w.X.plat) && w.D.has(k)) for (const no of [w.exit].flat()) L.push([w.D.get(k), String(no || '')]); return [...new Set(L.sort((a, b) => a[0] - b[0]).map((e) => e[1]))].slice(0, 4); };
  for (const Q of U.platSigns || []) {
    const say = (sg) => { if (Q.says) return Q.says; let b = null; for (const X of Q.mine) { const d = (X.s0 - Q.s) * sg; if (d > 1 && (!b || d < b.d)) b = { d, X }; } return b ? [{ arrow: 0, exits: U.exitsOf(b.X) }] : Q.line ? [{ arrow: null, line: Q.line }] : null; }; // (no stair that way: whose platform this is)
    const A = say(1), B = say(-1), t = Q.t; if (A?.length) put(Q.x, Q.y, Q.z, t[0], t[1], Q.w, A); if (B?.length) put(Q.x, Q.y, Q.z, -t[0], -t[1], Q.w, B); if (A?.length || B?.length) U.hanger(Q.x, Q.y, Q.z, [-t[1], t[0]], Q.w, Q.top); yield;
  }
}
