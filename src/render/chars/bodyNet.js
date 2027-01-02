import * as THREE from 'three';
import { FLICK } from './mediumKit.js';
import { audio } from '../../audio/audio.js';
import { wallAngles } from './wallRun.js';

// WHAT A FRIEND SEES OF YOUR BODY, and of what you do with it: the numbers sent, and how they are played on the other side
// (render/mission/mates.js), in a mission and out of one (render/together.js). What they look like once read: sim/together.js.
//
//   bodyLine(P, ch, sword) → [clip, time, speed, held, wall, wall, aim yaw, aim pitch, leg, frenzy]
//     speed 0: the clip is led by hand, as every blow of the sword is; then the time is what counts
//   new Tap(on)    notes what your weapon puts into the air (slashes, sparks, rings, shots, arts), from where you stand:
//     attach(sword) · take() → a few of them, to send
//   replay(L, mate, fx)   does the same round a friend
const HELD = { sword: 1, gun: 2, gunfps: 2 }, r2 = (v) => Math.round((+v || 0) * 100) / 100;

export function bodyLine(P, ch, S) {
  const q = ch?.current, wr = P.state === 'wallrun' && P.wr ? wallAngles(P.wr).map(r2) : [null, null], gun = S && String(S.held).startsWith('gun') && (S.held === 'gunfps' || S.aimK > 0.5), d = S?.aimDir;
  return [ch?.currentName || 'idle', r2(q?.time), q ? r2(q.timeScale) : 1, HELD[S?.held] || 0, ...wr, gun ? r2(Math.atan2(d.x, d.z)) : null, gun ? r2(Math.asin(THREE.MathUtils.clamp(d.y, -1, 1))) : 0, r2(P.legs?.leg), S?.kit?.raging ? 1 : 0];
}

const hex = (c) => (typeof c === 'number' ? c : c?.isColor ? c.getHex() : new THREE.Color(c ?? 0xffffff).getHex()), MOST = 16;
export class Tap {
  constructor(on) { this.on = on; this.L = []; this.P = null; }
  // on: is anybody there to see it? → { shots } (a mission sends those, and the arts, itself)
  note(k, at, ...more) { const w = this.on(); if (!w || !this.P || this.L.length >= MOST || (!w.shots && 'bla'.includes(k))) return; const p = this.P.pos; this.L.push([k, ...at.flatMap((v) => [r2(v.x - p.x), r2(v.y - p.y), r2(v.z - p.z)]), ...more]); }
  attach(S, P) {
    this.P = P; if (!S || S.tap === this) return; S.tap = this; const tap = this, fx = S.fx, made = new Map(), dir = (v) => [r2(v?.x), r2(v?.y), r2(v?.z)];
    const also = {
      crescent: (c, U, V, a0, a1, dur, o = {}) => tap.note('c', [c], ...dir(U), ...dir(V), r2(a0), r2(a1), r2(dur), r2(o.radius ?? 2), r2(o.innerFrac ?? 0.45), r2(o.life ?? 0.22), hex(o.color ?? 0x9fefff)),
      ring: (p, r, o = {}) => tap.note('r', [p], r2(r), r2(o.life ?? 0.45), hex(o.color ?? 0x9fe8ff)),
      sparksAt: (p, n, o = {}) => { if (n > 3) tap.note('s', [p], n, r2(o.speed ?? 14), ...dir(o.dir), r2(o.spread ?? 1), r2(o.life ?? 0.5), Math.round((o.width ?? 0.07) * 1000), r2(o.grav ?? 3), hex(o.color ?? 0xbff4ff)); },
    };
    // (the same effects object for everybody; only what goes through this sword is noted)
    S.fx = new Proxy(fx, { get(t, k) { const v = t[k]; if (typeof v !== 'function') return v; let f = made.get(k); if (!f) made.set(k, (f = also[k] ? (...a) => { also[k](...a); return v.apply(t, a); } : v.bind(t))); return f; }, set(t, k, v) { t[k] = v; return true; } });
    const B = S.bullets, fire = B.fire.bind(B), beam = S.beam, set = beam.set.bind(beam), T = S.temporal, tell = T.tell.bind(T);
    B.fire = (a, b, o = {}) => { if (tap.P && a.distanceTo(tap.P.pos) < 4) /* (yours: a robber's shots fly through here too) */ tap.note('b', [a, b], o.gust ? 5 : o.fan ? (o.up ? 4 : 3) : o.star ? 6 : o.charm ? 2 : S.kit.scope ? 1 : 0, hex(o.color ?? 0x39d8ff)); return fire(a, b, o); };
    beam.set = (a, b, w, ...o) => { tap.note('l', [a, b], Math.round(w * 1000), 0); return set(a, b, w, ...o); };
    T.tell = (k, d = {}) => { if (d.on !== false && !(k === 'counter' && d.f)) tap.note('a', d.at ? [d.at] : [], k); return tell(k, d); };
  }
  take() { const L = this.L; if (L.length) this.L = []; return L; }
}

const _p = new THREE.Vector3(), _u = new THREE.Vector3(), _v = new THREE.Vector3(), _q = new THREE.Vector3();
export function replay(L, m, fx, ear = null) {
  const S = m.sword, at = (a, i, out) => out.set(a[i], a[i + 1], a[i + 2]).add(m.pos), vol = ear ? THREE.MathUtils.clamp(1 - ear.distanceTo(m.pos) / 45, 0, 1) * 0.6 : 0.4;
  for (const a of L) {
    const k = a[0];
    if (k === 'c') { fx?.crescent(at(a, 1, _p), _u.set(a[4], a[5], a[6]), _v.set(a[7], a[8], a[9]), a[10], a[11], Math.max(0.03, a[12]), { radius: a[13], innerFrac: a[14], life: a[15], color: a[16] }); if (vol > 0.02) audio.play(S?.kit.scope ? 'scythe' : 'slash', { vol, gap: 0.05 }); }
    else if (k === 'r') fx?.ring(at(a, 1, _p), a[4], { life: a[5], color: a[6] });
    else if (k === 's') fx?.sparksAt(at(a, 1, _p), Math.max(0, Math.min(40, a[4])), { speed: a[5], dir: a[6] || a[7] || a[8] ? _u.set(a[6], a[7], a[8]) : null, spread: a[9], life: a[10], width: a[11] / 1000, grav: a[12], color: a[13] });
    else if (!S) continue;
    else if (k === 'b' && a[7] === 2) { S.bullets.fire(at(a, 1, _p).clone(), at(a, 4, _q).clone(), { charm: true, color: a[8], side: Math.random() - 0.5 }); S.gun.userData.fire?.(); S.recoil = 1; S.aimK = Math.max(S.aimK, 0.6); if (vol > 0.02) audio.play('slash', { vol: vol * 0.6, rate: 1.7, gap: 0.05 }); }
    else if (k === 'b' && a[7] === 6) { S.bullets.fire(at(a, 1, _p).clone(), at(a, 4, _q).clone(), { star: true, color: a[8], wait: FLICK }); if (!(S.flick < 0.05)) { S.gun.userData.fire?.(FLICK); S.flick = 0; S.aimK = Math.max(S.aimK, 0.9); if (vol > 0.02) audio.play('slash', { vol: vol * 0.6, rate: 1.9, gap: 0.05 }); } }
    else if (k === 'b' && a[7] >= 3) { const from = at(a, 1, _p).clone(), to = at(a, 4, _q).clone(); if (S.cls.fan) { if (a[7] === 5) S.blowGust(from, to.sub(from).normalize()); else S.spin(from, to, a[7] === 4); } }
    else if (k === 'b') { S.bullets.fire(at(a, 1, _p).clone(), at(a, 4, _q).clone(), { kind: 'air', color: a[8], speed: a[7] ? 420 : undefined }); if (S.off) S.off.seen(_v.set(a[4] - a[1], a[5] - a[2], a[6] - a[3])); S.gun.userData.fire?.(); S.recoil = 1; S.aimK = Math.max(S.aimK, 0.6); if (vol > 0.02) audio.play(a[7] ? 'rifle' : 'pistol', { vol, gap: 0.05 }); }
    else if (k === 'l') { S.beam.set(at(a, 1, _p), at(a, 4, _q), Math.min(0.5, Math.abs(a[7]) / 1000), 1, 1); S.beamT = 0.35; }
    else if (k === 'a') S.temporal.seen(a[a.length - 1], m, a.length > 2 ? at(a, 1, new THREE.Vector3()) : null);
  }
}
