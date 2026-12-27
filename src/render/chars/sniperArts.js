import * as THREE from 'three';
import { audio } from '../../audio/audio.js';
import { Beam } from '../mech/swordFx.js';
import { wound } from './bladeKit.js';

// The sniper's awakening and ultimate (docs/CHARACTERS_AND_CLASSES.md, the Spotter), for chars/katana.js HumanSword.
//
//   Hold Breath      with the rifle. Through the scope the world goes slowly (`calm`, which the view that drives it reads) and
//                    a weak point lights up on everyone in sight: a shot that finds it does double, gives breath back and has
//                    the next round in sooner. It lasts until you walk, miss, are hit or run out of breath
//   Clear The Line   sweep the crosshair over up to six foes to mark them, then confirm: a gun in orbit fires once at each

const BREATH = { calm: 0.38, back: 0.28, walk: 0.35, spot: 0.17, mul: 2 };        // the world's speed; breath a weak point gives; s of walking that end it; a weak point's size (m)
const LINE = { max: 6, time: 7, calm: 0.5, gap: 0.24, warn: 0.42, dmg: 150, near: 45, splash: 2.2, sky: 140 };
const SPOTS = [0.92, 0.64, 0.34];                                                  // where a weak point can be, up the body
const UP = new THREE.Vector3(0, 1, 0), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3();

// the two signs, drawn once, each with a dark edge so that it reads on a white wall: a weak point (a hot dot in a broken ring) and a mark (four corners and a drop line)
const sign = (draw) => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'); g.translate(64, 64);
  for (const [col, edge] of [['#140a12', 9], ['#fff', 0]]) { g.strokeStyle = g.fillStyle = col; draw(g, edge); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
};
let signs = null;
const signsOf = () => (signs ||= {
  weak: sign((g, e) => {
    g.beginPath(); g.arc(0, 0, 15 + e / 2, 0, 7); g.fill(); g.lineWidth = 8 + e;
    for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(0, 0, 42, i * 2.094 + 0.25, i * 2.094 + 1.85); g.stroke(); }
  }),
  mark: sign((g, e) => {
    g.lineWidth = 9 + e;
    for (const [x, y] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { g.beginPath(); g.moveTo(x * 50, y * 22); g.lineTo(x * 50, y * 50); g.lineTo(x * 22, y * 50); g.stroke(); }
    g.beginPath(); g.moveTo(0, 14); g.lineTo(-13, -8); g.lineTo(13, -8); g.closePath(); g.fill(); if (e) g.stroke();
  }),
});

export class SniperArts {
  // S: the HumanSword it belongs to
  constructor(S, scene) {
    this.S = S; this.scene = scene;
    this.calm = 1;                       // the world's speed against yours: 1 as ever
    this.walkT = 0; this.weak = new Map(); this.marks = null; this.t = 0; this.shots = [];
    const pool = (map, n, color) => Array.from({ length: n }, () => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: new THREE.Color(color), transparent: true, depthWrite: false, depthTest: false, toneMapped: false }));
      s.visible = false; s.renderOrder = 6; scene.add(s); return s;
    });
    this.weakS = pool(signsOf().weak, 8, 0xffc21a); this.markS = pool(signsOf().mark, LINE.max, S.cls.glow);
    this.beams = Array.from({ length: LINE.max }, () => new Beam(scene, S.cls.glow));
  }

  // ---------------- Hold Breath
  // in and out of it. Returns whether it is now on
  breath(P) {
    const S = this.S, K = S.kit, on = K.toggleStance();
    this.walkT = 0; this.weak.clear();
    if (on) { audio.play('breathIn', { vary: 0 }); this.beatT = 1.2; S.hold('gun'); S.drawnT = 3; S.flashCb?.('#ff4fa8', 0.12); }
    S.fx.ring(_a.copy(P.pos).setY(P.pos.y + 0.05), on ? 2.6 : 1.4, { life: on ? 0.6 : 0.3, color: S.cls.glow });
    return on;
  }
  lose() { if (this.S.kit.stance) { this.S.kit.leaveStance(); audio.play('breathOut', { gap: 0.3 }); } this.weak.clear(); }
  // where a foe's weak point is now
  spotOf(t, out) { return out.set(t.pos.x, t.pos.y + (t.height || 1.8) * SPOTS[this.weak.get(t)], t.pos.z); }
  // does a shot from `o` along `d` find it? (on the body at the height it passes: the body is a post to a bullet)
  finds(t, o, d) {
    if (!this.weak.has(t)) return false;
    this.spotOf(t, _a).sub(o);
    const k = _a.dot(d), off = _a.addScaledVector(d, -k).length();
    return off < BREATH.spot + k * 0.0012;
  }
  // after a scoped shot: found = weak points hit, any = whether it hit anybody
  shot(found, any) {
    const K = this.S.kit;
    if (!K.stance) return;
    if (!any) return this.lose();
    for (const t of found) {
      K.mark('weakHit'); K.meter = Math.min(1, K.meter + BREATH.back); K.fireCd *= 0.5;
      audio.play('weak', { gap: 0.05 });
      const was = this.weak.get(t); this.weak.set(t, (was + 1 + (Math.random() * 2 | 0)) % SPOTS.length); // (it moves on)
    }
  }

  // ---------------- Clear The Line
  begin(P) {
    const S = this.S, K = S.kit;
    if (!K.gun) S.swap(P, 'gun');
    audio.play('call', { vary: 0 });
    this.marks = []; this.t = 0; K.aiming = true; K.marks = 0;
    S.fx.ring(_a.copy(P.pos).setY(P.pos.y + 0.05), 3, { life: 0.5, color: S.cls.glow });
  }
  // given up: nothing is spent
  cancel(fired = false) { if (this.marks && !fired) audio.play('uiBack', { gap: 0.2 }); this.marks = null; this.S.kit.aiming = false; this.S.kit.marks = 0; }
  fire(P) {
    const S = this.S, m = this.marks.filter((t) => t.alive);
    this.cancel(m.length > 0);
    if (!m.length) return;
    S.kit.useUlt(); S.kit.fireCd = 0.6;                                          // (the press that confirms is no shot)
    this.shots = m.map((t, i) => ({ t, at: t.pos, wait: 0.25 + i * LINE.gap, life: 0, hit: false, beam: this.beams[i] }));
    S.flashCb?.('#ff4fa8', 0.2); S.punchCb?.(0.6);
  }

  // dt: your own time. Runs every frame, whatever is in the hand
  update(dt, I, P, targets) {
    const S = this.S, K = S.kit, A = S.aim, scoped = K.scoped;
    // breath: walking ends it, and so does having none left
    if (K.stance) {
      this.walkT = scoped && Math.hypot(P.vel.x, P.vel.z) > 0.8 ? this.walkT + dt : 0;
      if (this.walkT > BREATH.walk || K.meter <= 0) this.lose();
    }
    if (K.stance && scoped && (this.beatT = (this.beatT || 0) - dt) <= 0) { this.beatT = 0.95; audio.play('heart', { vol: 0.8, vary: 0 }); }
    const slow = this.marks ? LINE.calm : K.stance && scoped ? BREATH.calm : 1;
    this.calm += (slow - this.calm) * Math.min(1, dt * 9);
    if (Math.abs(this.calm - slow) < 0.01) this.calm = slow;
    this.showWeak(K.stance && scoped ? targets : null, A);
    if (this.marks) this.sweep(dt, P, targets, A);
    this.showMarks();
    this.strike(dt, P, targets);
  }

  // is there nothing between the eye and a point?
  sees(A, p) { const d = _d.subVectors(p, A.o), l = d.length(); d.divideScalar(l || 1); return !wallIn(this.S.world, A.o, d, l - 0.3); }

  showWeak(targets, A) {
    let n = 0;
    if (targets && A) {
      const near = targets.filter((t) => t.alive).map((t) => ({ t, k: _a.copy(t.pos).setY(t.pos.y + 1).sub(A.o).normalize().dot(A.d) })).filter((x) => x.k > 0.9).sort((a, b) => b.k - a.k);
      for (const { t } of near) {
        if (n >= this.weakS.length) break;
        if (!this.weak.has(t)) this.weak.set(t, Math.random() * SPOTS.length | 0);
        const p = this.spotOf(t, _b);
        if (!this.sees(A, p)) continue;
        const s = this.weakS[n++], far = p.distanceTo(A.o);
        s.visible = true; s.position.copy(p); s.scale.setScalar((BREATH.spot + far * 0.0012) * 2.6 * (1 + 0.1 * Math.sin(clock() * 7)));
      }
    }
    for (let i = n; i < this.weakS.length; i++) this.weakS[i].visible = false;
  }

  sweep(dt, P, targets, A) {
    const K = this.S.kit;
    this.t += dt;
    this.marks = this.marks.filter((t) => t.alive);
    if (A) for (const t of targets) {
      if (this.marks.length >= LINE.max) break;
      if (!t.alive || this.marks.includes(t)) continue;
      _b.copy(t.pos); _b.y += (t.height || 1.8) * 0.6;
      const k = _a.subVectors(_b, A.o).dot(A.d);
      if (k < 1 || _a.addScaledVector(A.d, -k).length() > (A.fps ? 0.5 + k * 0.006 : 0.7 + k * 0.03) || !this.sees(A, _b)) continue;
      this.marks.push(t); K.mark('marked'); audio.play('marked', { vary: 0, rate: 1 + this.marks.length * 0.06, gap: 0 }); this.S.onGunHit?.(false);
    }
    K.marks = this.marks.length;
    if (this.t > LINE.time) { if (this.marks.length) this.fire(P); else this.cancel(); }
  }
  showMarks() {
    const L = this.marks || this.shots.filter((s) => !s.hit).map((s) => s.t), cam = this.S.cam;
    this.markS.forEach((s, i) => {
      const t = L[i];
      if (!(s.visible = !!t)) return;
      s.position.copy(t.pos); s.position.y += (t.height || 1.8) * 0.55;
      const far = cam ? s.position.distanceTo(cam.position) * Math.tan((cam.fov * Math.PI) / 360) : 10;
      s.scale.setScalar(Math.max(t.height || 1.8, far * 0.11));                   // (never too small to see)
    });
  }

  strike(dt, P, targets) {
    if (!this.shots.length) return;
    const S = this.S;
    for (const s of this.shots) {
      if ((s.wait -= dt) > 0) continue;
      if (!s.life) audio.play('orbit', { vol: 0.9, gap: 0 });                   // (its fall lasts as long as the warning)
      s.life += dt;
      const foot = _b.copy(s.at), sky = _a.copy(foot).addScaledVector(UP, LINE.sky); sky.x += 14; sky.z += 9;
      if (s.life < LINE.warn) { s.beam.set(sky, foot, 0.03 + 0.05 * (s.life / LINE.warn), 0.55, 0); continue; } // the line it will come down
      if (!s.hit) {
        s.hit = true; s.at = foot.clone();
        _d.subVectors(s.at, P.pos).setY(0).normalize();
        const dir = _d.clone();
        if (s.t.alive) { wound(s.t, S.now); S.hit(s.t, { dmg: LINE.dmg, heavy: true, finisher: true, hitstop: 0.05, zone: true, gun: true }, P, dir); }
        for (const o of targets) if (o !== s.t && o.alive && Math.hypot(o.pos.x - s.at.x, o.pos.z - s.at.z) < LINE.splash + o.radius && Math.abs(o.pos.y - s.at.y) < 2.5) S.hit(o, { dmg: LINE.near, heavy: true, hitstop: 0.02, zone: true }, P, dir);
        S.fx.ring(s.at.clone().setY(s.at.y + 0.08), 3.4, { life: 0.45, color: S.cls.glow });
        S.fx.sparksAt(s.at.clone().setY(s.at.y + 0.3), 36, { speed: 12, dir: UP, spread: 1.3, life: 0.5, width: 0.04, floor: s.at.y, color: 0xffd0e8 });
        S.shake = Math.max(S.shake, 0.45);
      }
      const k = 1 - (s.life - LINE.warn) / 0.45;
      if (k > 0) { sky.copy(s.at).addScaledVector(UP, LINE.sky); sky.x += 14; sky.z += 9; s.beam.set(sky, s.at, 0.42 * k + 0.05, k, 1, s.life); } else { s.beam.hide(); s.over = true; }
    }
    this.shots = this.shots.filter((s) => !s.over);
  }

  // put away: the weapons are sheathed (a menu, the water, the deck)
  stop() {
    if (this.marks) this.cancel();
    this.lose(); this.calm = 1; this.shots = [];
    for (const s of [...this.weakS, ...this.markS]) s.visible = false;
    for (const b of this.beams) b.hide();
  }
  dispose() {
    this.stop();
    for (const s of [...this.weakS, ...this.markS]) { s.removeFromParent(); s.material.dispose(); }
    for (const b of this.beams) { b.mesh.removeFromParent(); b.mat.dispose(); }
  }
}
const clock = () => performance.now() / 1000;
const wallIn = (world, o, d, l) => (l > 0 ? world?.(o, d, l) : null);
