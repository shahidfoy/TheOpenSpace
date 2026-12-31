import * as THREE from 'three';
import { VrmChar, CHARACTERS } from '../chars/vrmChar.js';
import { HumanSword } from '../chars/katana.js';
import { CLASSES } from '../chars/classes.js';
import { lightUp } from '../chars/charLight.js';
import { Aura } from '../chars/aura.js';
import { clearPose } from '../chars/poses.js';
import { UNLOCK } from '../../data/loot.js';
import { sink } from '../osm/under/sunk.js';
import { defOfCode, isMade } from '../../creator/mine.js';

// THE OTHERS in a mission, as they are on their own machines: their character, their weapon in their hand, the clip they
// are in and how far into it. Where they are comes from the mission (x, z, height over the street); out of one, from
// render/together.js (which gives the height itself: y).
const WEAPON = ['', 'sword', 'gun'];

export class Mates {
  constructor(M) { this.M = M; this.list = new Map(); }
  update(dt) {
    const S = this.M.S;
    for (const p of S.players.values()) {
      if (p.id === this.M.me || p.gone) continue;
      let m = this.list.get(p.id);
      if (m && m.char !== `${p.char}|${p.cls}`) { this.drop(m); m = null; }
      if (!m) { m = { id: p.id, char: `${p.char}|${p.cls}`, ch: null, pos: new THREE.Vector3(), clip: '' }; this.list.set(p.id, m); this.load(m, p); }
      this.step(m, p, dt);
    }
    for (const [id, m] of this.list) { const p = S.players.get(id); if (!p || p.gone) { this.drop(m); this.list.delete(id); } }
  }
  async load(m, p) {
    const V = this.M.view, made = isMade(p.char) && defOfCode(this.M.app.missions.crew?.roster.find((r) => r.id === p.id)?.made, p.char), def = made || (!isMade(p.char) && CHARACTERS.find((c) => c.id === p.char)) || CHARACTERS[0];
    try {
      const c = await VrmChar.loadLook(def, {}).catch((e) => { if (!made) throw e; console.warn('their own character could not be made here', e); return VrmChar.loadLook(CHARACTERS[0], {}); });
      lightUp(c);
      await c.warm(V.app.renderer, V.scene, V.camera, V.app.post?.composer?.readBuffer);
      if (m.off) { c.dispose(); return; }
      m.ch = c; V.scene.add(c.root); c.root.name = 'mission-mate';
      if (c.katana) m.sword = new HumanSword(c, V.walk.fx, V.scene, CLASSES.find((x) => x.id === p.cls) || CLASSES[0]);
    } catch (e) { console.warn('a team-mate could not be drawn', e); }
  }
  step(m, p, dt) {
    const M = this.M, x = p.x + M.off.x, z = p.z + M.off.z;
    m.pos.set(x, p.y ?? M.floor(p.x, p.z) + Math.max(-6, p.h || 0), z); m.p = p;
    if (!m.ch) return;
    const c = m.ch; c.root.visible = !p.lost && !p.hid; c.root.position.copy(m.pos); c.root.rotation.y = p.yaw;
    if (p.down) { c.root.rotation.x = -1.45; c.root.position.y += 0.18; } else c.root.rotation.x = 0;
    if (m.sat && (!p.seat || m.sat !== p.on)) { m.sat = null; clearPose(c); M.view.scene.add(c.root); c.root.position.copy(m.pos); c.root.rotation.set(0, p.yaw, 0); m.clip = ''; }
    if (p.seat) { p.seat(c, !m.sat); m.sat = p.on; } // (on a friend's motorbike: render/together.js)
    sink(c.root, !!M.view.osm?.rail?.sunk(m.pos.x, m.pos.y, m.pos.z)); // (on a station's steps)
    const [clip, time, speed, held] = p.anim || ['idle', 0, 1, 0];
    if (m.sat) { /* (the saddle has them) */ } else if (clip && clip !== m.clip) { m.clip = clip; c.play(clip, { fade: 0.12, time: time || 0, speed: speed || 1, restart: true }); }
    else if (c.current && Math.abs(c.current.time - time) > 0.4 && !/idle|run|walk/.test(clip)) c.current.time = time;
    const wear = M.app.missions.crew?.roster.find((r) => r.id === p.id)?.wear || [];
    (m.aura ||= new Aura(M.scene)).update(dt, c.root, c.height, UNLOCK[wear[1]]?.look || null);
    if (m.sword) { m.sword.skin = UNLOCK[wear[0]]?.look || null; m.sword.now += dt; m.sword.updateLook(dt, m); m.sword.hold(WEAPON[held] || ''); m.sword.gun.userData.update?.(dt); m.sword.ground = null; }
    if (c.spring) c.spring.breeze = M.view.walk?.air || null; // (the same wind as in yours)
    c.update(dt);
  }
  // for the lamps' sake: fallen, somebody to go to
  nearest(P, r) { let best = null; for (const m of this.list.values()) { const d = m.p && Math.hypot(m.p.x - P.x, m.p.z - P.z); if (m.p?.down && !m.p.lost && d < r) { r = d; best = m.p; } } return best; }
  drop(m) { m.off = true; m.aura?.clear(); m.sword?.dispose(); if (m.ch) { m.ch.root.removeFromParent(); m.ch.dispose(); m.ch = null; } }
  dispose() { for (const m of this.list.values()) this.drop(m); this.list.clear(); }
}
