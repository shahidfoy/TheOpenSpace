import * as THREE from 'three';
import { audio } from '../../audio/audio.js';

// The medium's own: the three arts on Z X V (for chars/temporal.js, which they are part of) and the ultimate.
//
//   Mending Circle   life for everyone near, you too
//   Still Seal       a seal on the ground where you look: what stands on it moves as if through water
//   Paper Double     you, in paper, where you stood: they go for it, and then it goes off
//   Paper Shrine     the ultimate: a wall of charms round a wide circle. Inside it friends mend and get up again, and whatever
//                    came in with you is cut by paper the whole time
//
// In a mission the host decides what these do to a Ryft and who is mended (sim/mission/sim.js); here the street's thugs and
// the training bots are told.
export const JADE = 0x4dffb0, PALE = 0xc8ffe6;
export const SHRINE = { r: 7.5, t: 8, tick: 0.45, dmg: 15, end: 70, heal: 4.5 };
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), YEL = new THREE.Vector3();

// a seal, flat on the ground, one metre in radius: rings, eight brushed signs between them, two squares, and in the middle the fan
let sealTex = null;
function sealTexture() {
  return (sealTex ||= (() => {
    const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.translate(256, 256); g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = 'round';
    for (const [r, w] of [[246, 7], [232, 2], [168, 4], [66, 4]]) { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
    g.lineWidth = 3; for (const o of [0, 1]) { g.beginPath(); for (let i = 0; i <= 4; i++) { const a = (i / 4) * Math.PI * 2 + o * Math.PI / 4; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 166, Math.sin(a) * 166); } g.stroke(); }
    const S = [[[-16, -20, 16, -22], [0, -26, -1, 2], [-20, -4, 20, -6], [0, 4, -18, 24], [2, 4, 20, 22]], [[-18, -22, 18, -22], [-12, -8, 12, -9], [-20, 8, 20, 6], [0, -22, 0, 26]], [[-18, -24, -20, 22], [-18, -24, 18, -24], [18, -24, 18, 24], [-10, -6, 10, -6], [-10, 8, 10, 8]], [[0, -28, -22, 0], [0, -28, 22, 0], [-14, 4, 14, 2], [0, -8, 0, 26]]];
    for (let i = 0; i < 8; i++) { g.save(); g.rotate((i / 8) * Math.PI * 2 + 0.39); g.translate(0, -200); for (const [a, b, d, e] of S[i % 4]) { g.lineWidth = 5 + ((a * b) & 1) * 1.5; g.beginPath(); g.moveTo(a, b); g.quadraticCurveTo((a + d) / 2 + 2, (b + e) / 2 - 2, d, e); g.stroke(); } g.restore(); }
    g.translate(0, 26); for (let i = -4; i <= 4; i++) { g.save(); g.rotate(i * 0.29); g.beginPath(); g.moveTo(0, -12); g.lineTo(5, -52); g.lineTo(0, -72); g.lineTo(-5, -52); g.fill(); g.restore(); } g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 34, -Math.PI / 2 - 1.2, -Math.PI / 2 + 1.2); g.stroke(); g.lineWidth = 6; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 24); g.stroke();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  })());
}
export function sealFace(color = JADE) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: sealTexture(), color: new THREE.Color(color).multiplyScalar(1.05), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
  m.renderOrder = 4; m.visible = false; m.name = 'clock-face'; return m;
}

// ---------------- Z X V. (this: the TemporalKit)
export const mediumTurns = {
  mend(a, P) {
    this.spend(a); this.S.onHeal?.(a.heal); this.mended(P, a.r); this.tell('mend', {});
    audio.play('perfect', { rate: 0.9, vol: 0.5 }); this.S.flashCb?.('#4dffb0', 0.08);
  },
  // (seen from a friend's side too)
  mended(P, r) {
    const S = this.S, H = S.ch.height; this.lay(P.pos, r, 1.5);
    this.sheets.ring(P.pos, 8, { r: 1, h: H * 0.6, life: 1.1, spin: 5, tilt: 0.35 });
    S.fx.ring(_a.copy(P.pos).setY(P.pos.y + 0.08), r, { life: 0.7, color: JADE }); S.fx.ring(_a, r * 0.6, { life: 0.5, color: PALE });
    S.fx.sparksAt(_a.copy(P.pos).setY(P.pos.y + 0.4), 30, { color: JADE, speed: 4, life: 0.9, width: 0.035, grav: -3, dir: UP, spread: 1.1 });
  },
  seal(a, P, I, targets) {
    const S = this.S, t = this.under(P, targets, a.range), y = S.camForward(), at = new THREE.Vector3();
    if (t) at.copy(t.pos); else { at.set(P.pos.x + Math.sin(y) * 7, P.pos.y, P.pos.z + Math.cos(y) * 7); }
    this.spend(a); this.laid(at, a); this.seals[this.seals.length - 1].mine = true; this.tell('seal', { at });
    // (it is thrown there: a charm, out of the hand)
    S.bullets.fire(_a.copy(P.pos).setY(P.pos.y + S.ch.height * 0.8).clone(), at.clone().setY(at.y + 0.1), { charm: true, color: JADE, side: 0.6 });
    audio.play('marked', { rate: 0.7, gap: 0 });
  },
  laid(at, a) { const m = this.lay(at, a.r, a.dur); this.seals.push({ at: at.clone(), r: a.r, t: a.dur, m }); this.S.fx.ring(_a.copy(at).setY(at.y + 0.08), a.r, { life: 0.6, color: JADE }); this.sheets.burst(_a.copy(at).setY(at.y + 0.6), 10, { r: a.r * 0.5, speed: 2, floor: at.y }); },
  stand(a, P) {
    const S = this.S; this.spend(a); this.lure && this.goOff(P, []);
    const g = this.doubles.leave({ hold: a.dur, tear: 0.35 }), at = P.pos.clone();
    this.lure = { pos: at, t: a.dur, g, r: a.r, a }; this.tell('decoy', { at });
    // (and you are a step back from it)
    const y = S.camForward(), bx = P.pos.x - Math.sin(y) * 2.4, bz = P.pos.z - Math.cos(y) * 2.4; this.image(P, 0.4); if (!P.roomAt || P.roomAt(bx, bz)) { P.pos.x = bx; P.pos.z = bz; }
    this.hang = 0.3; this.sheets.burst(_a.copy(at).setY(at.y + 1), 12, { r: 0.4, speed: 3, floor: at.y }); S.fx.ring(_a.copy(at).setY(at.y + 0.06), 2.2, { life: 0.5, color: JADE });
    audio.play('call', { rate: 1.3, vol: 0.6 });
  },
  // the double goes off
  goOff(P, targets) {
    const L = this.lure, S = this.S; this.lure = null; this.doubles.tear(L.g, 0.35);
    const at = _b.copy(L.pos).setY(L.pos.y + 1).clone(); this.sheets.burst(at, 34, { r: 0.5, speed: 7, floor: L.pos.y }); S.fx.ring(_a.copy(L.pos).setY(L.pos.y + 0.1), L.r, { life: 0.45, color: JADE }); S.fx.sparksAt(at, 40, { color: JADE, speed: 13, life: 0.5, width: 0.04, grav: 3, floor: L.pos.y });
    audio.play('hitBig', { rate: 0.8, gap: 0 });
    for (const t of targets) { if (!t.alive || Math.hypot(t.pos.x - L.pos.x, t.pos.z - L.pos.z) > L.r + t.radius || Math.abs(t.pos.y - L.pos.y) > 4) continue; S.hit(t, { dmg: L.a.dmg, heavy: true, hitstop: 0.05, zone: true, art: true, slow: true }, P, YEL.set(t.pos.x - L.pos.x, 0, t.pos.z - L.pos.z).normalize().clone()); }
  },
  mediumStep(dt, P, targets) {
    for (const q of this.seals) if (q.mine) for (const t of targets) if (t.alive && Math.hypot(t.pos.x - q.at.x, t.pos.z - q.at.z) < q.r + t.radius && Math.abs(t.pos.y - q.at.y) < 3) this.slowFoe(t, { slowT: 0.35 });
    if (this.lure && (this.lure.t -= dt) <= 0) this.goOff(P, targets);
  },
  // the seals on the ground: a pool of a few, each coming up, staying and going
  lay(at, r, life) {
    let m = this.faces.find((x) => !x.visible); if (!m) { if (this.faces.length < 5) { m = sealFace(JADE); this.scene.add(m); this.faces.push(m); } else m = this.faces.reduce((x, y) => (y.userData.t / y.userData.life > x.userData.t / x.userData.life ? y : x)); }
    m.position.copy(at); m.position.y += 0.09; m.visible = true; Object.assign(m.userData, { t: 0, life, r }); return m;
  },
  faceStep(dt) {
    for (const m of this.faces) { if (!m.visible) continue; const u = m.userData, k = (u.t += dt) / u.life; if (k >= 1) { m.visible = false; continue; } const e = Math.min(1, u.t / 0.28); m.scale.setScalar(u.r * (1 - (1 - e) ** 3)); m.material.opacity = 0.62 * Math.min(1, e * 1.4) * Math.min(1, (u.life - u.t) / 0.5); m.rotation.y += dt * 0.5; }
    for (const q of this.seals) q.t -= dt; if (this.seals.length) this.seals = this.seals.filter((q) => q.t > 0);
  },
};

// ---------------- the ultimate, in the shape HumanSword asks of a class's own (chars/katana.js this.arts)
export class MediumArts {
  constructor(S, scene) { this.S = S; this.scene = scene; this.calm = 1; this.marks = null; this.on = null; this.rings = []; }
  lose() {} shot() {} cancel() {} fire() {}
  begin(P) {
    const S = this.S; S.kit.useUlt(); this.on = { at: P.pos.clone(), t: SHRINE.t, tick: 0.3, n: 0 };
    this.raise(P.pos); S.temporal.tell('shrine', { at: this.on.at });
    S.flashCb?.('#4dffb0', 0.22); S.punchCb?.(0.8); S.shake = Math.max(S.shake, 0.4);
  }
  // what there is to see of it (a friend's too)
  raise(at) {
    const T = this.S.temporal, p = at.clone(); T.lay(p, SHRINE.r, SHRINE.t); this.S.fx.ring(_a.copy(p).setY(p.y + 0.1), SHRINE.r, { life: 0.8, color: JADE });
    this.rings = [[22, 0.5, 0.35], [22, 1.35, -0.28], [22, 2.2, 0.35]].map(([n, h, spin]) => T.sheets.ring(p, n, { r: SHRINE.r, h, life: SHRINE.t, spin, size: 2.3, tilt: 0.12 }));
    audio.play('ult', { rate: 0.8 }); audio.play('awaken', { rate: 1.3, vol: 0.6 });
  }
  update(dt, I, P, targets) {
    const Z = this.on, S = this.S; if (!Z) return;
    Z.t -= dt; Z.tick -= dt; const done = Z.t <= 0; if (Z.tick > 0 && !done) return; Z.tick = SHRINE.tick; Z.n++;
    const inside = Math.hypot(P.pos.x - Z.at.x, P.pos.z - Z.at.z) < SHRINE.r; if (inside) S.onHeal?.(SHRINE.heal); S.onGive?.(SHRINE.heal, true);
    let k = 0;
    for (const t of targets) {
      if (!t.alive || Math.hypot(t.pos.x - Z.at.x, t.pos.z - Z.at.z) > SHRINE.r + t.radius || Math.abs(t.pos.y - Z.at.y) > 5) continue;
      // (a sheet out of the wall, through it)
      const a = Math.random() * 6.28; if (k++ < 8) S.bullets.fire(_a.set(Z.at.x + Math.cos(a) * SHRINE.r, Z.at.y + 0.6 + Math.random() * 1.8, Z.at.z + Math.sin(a) * SHRINE.r).clone(), _b.copy(t.pos).setY(t.pos.y + (t.height || 1.7) * 0.6).clone(), { charm: true, color: JADE, of: t.pos, h: (t.height || 1.7) * 0.6, side: Math.random() - 0.5 });
      S.temporal.slowFoe(t, { slowT: 0.8 });
      S.hit(t, done ? { dmg: SHRINE.end, heavy: true, finisher: true, hitstop: 0.1, zone: true, slow: true } : { dmg: SHRINE.dmg, light: true, hitstop: 0.008, zone: true, slow: true }, P, _b.subVectors(t.pos, Z.at).setY(0).normalize().clone());
    }
    if (!done) return; this.on = null;
    S.temporal.sheets.burst(_a.copy(Z.at).setY(Z.at.y + 1.2), 50, { r: SHRINE.r * 0.8, speed: 6, floor: Z.at.y }); S.fx.ring(_a.copy(Z.at).setY(Z.at.y + 0.1), SHRINE.r * 1.2, { life: 0.6, color: PALE }); audio.play('ultEnd'); S.shake = Math.max(S.shake, 0.5); S.punchCb?.(0.7);
  }
  stop() { if (this.on) { this.on = null; for (const r of this.rings) r.end(); for (const m of this.S.temporal.faces) m.visible = false; } }
  dispose() { this.stop(); for (const r of this.rings) r.end(); }
}
