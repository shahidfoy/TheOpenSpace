import * as THREE from 'three';
import { emit } from '../../sim/state.js';
import { audio } from '../../audio/audio.js';
import { haptic } from '../../telegram.js';
import { randomLook } from './streetPeople.js';
import { insidePoly, nearestEdge } from './streetParkour.js';
import { ComicFx, struck } from '../art/comicFx.js';
import { studio } from '../art/portrait.js';
import { ranInto } from './carBodies.js';
import { reduced } from '../../ui/motion.js';

// STREET FIGHTS: the training sim's katana and pistol (chars/katana.js) against crews on the real streets, with the
// feel of an action anime brawler:
//   TELLS      every attack is wound up where you can read it, and a star glints on the weapon just before it lands:
//              yellow, you can block or parry it; red, you can't, get out of the way
//   PERFECT    dash through a blow as it lands: the world drops into slow motion and your next cut is a counter
//   PARRY      raise the guard just before a yellow blow: the attacker reels, and their daze jumps
//   DAZE       hits fill a foe's daze meter; when it's full they're stunned and take more damage, and the CHAIN prompt
//              comes up: attack in time and one of your contacts cuts in for a team strike on everyone near
//   LOCK-ON    Tab (or LOCK): the camera holds the target; Tab again for the next one
//   FINISH     the last foe of a crew goes down in slow motion against one tall printed tear
//   FEEDBACK   every hit stops the whole street for a beat (hit-stop, 30-140 ms by weight), leaves a mark whose size is
//              its weight (art/comicFx.js) and throws up its damage number; a heavy one prints the two of you in two
//              colours for two frames; a full daze meter BREAKS with a slow-motion beat
//   THE CITY   steps back while you fight: a quarter less colour and a little darker, so the fighters stand out of it
// CREWS are street gangs (original): they loiter at real places in the city and show on the radar; walk up and they
// come for you. The phone's contacts also hand out jobs to clear a crew, and the story uses them.
// The foes are drawn by the street's own people renderer (streetPeople.js), with a weapon and a bandana.

export const CREWS = [
  { name: 'Red Vipers', col: 0xd8283a, mask: 0x7a0f1c },
  { name: 'Static Teal', col: 0x16b4ac, mask: 0x0b4a48 },
  { name: 'Jackal Yellow', col: 0xf2c418, mask: 0x18181b },
  { name: 'Violet Hum', col: 0x7b4cff, mask: 0x261656 },
];
const TYPES = {
  brawler: { hp: 90, speed: 3.4, reach: 1.9, wind: 0.62, dmg: 14, daze: 0.016, weapon: 'bat', tell: 'yellow', scale: 1 },
  // (the rusher is the flanker: quick, it works its way round behind you before it cuts)
  rusher: { hp: 60, speed: 4.6, reach: 1.55, wind: 0.42, dmg: 8, daze: 0.022, weapon: 'knife', tell: 'yellow', scale: 0.95, combo: 2, flank: true },
  gunner: { hp: 55, speed: 3.0, range: [7, 12], wind: 1.15, dmg: 12, daze: 0.024, weapon: 'pistol', tell: 'yellow', scale: 1, ranged: true },
  heavy: { hp: 240, speed: 2.5, reach: 2.2, wind: 0.95, dmg: 26, daze: 0.0075, weapon: 'pipe', tell: 'red', scale: 1.22, charge: true, poise: true },
};
const SHOUTS = ['This is our block!', 'Wrong street, hero.', 'Get them!', 'You lost?', 'Nice sword. Mine now.', 'Nobody walks here.'];
const TELL = 0.28;                     // the glint shows this long before a blow lands
const MAX_HP = 100;
const YELLOW = new THREE.Color(1.0, 0.82, 0.15), RED = new THREE.Color(1.0, 0.16, 0.2);
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _k = new THREE.Vector3(), _d = new THREE.Vector3();
const ease = (t) => t * t * (3 - 2 * t);
const angTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

// a four-pointed star with a soft glow: the tell
function starTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const rg = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(0.18, 'rgba(255,255,255,0.7)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#fff';
  for (const [w, h] of [[5, 62], [62, 5]]) { g.beginPath(); g.moveTo(64 - w, 64); g.lineTo(64, 64 - h); g.lineTo(64 + w, 64); g.lineTo(64, 64 + h); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class StreetFight {
  constructor(view) {
    this.view = view;
    this.crews = [];
    // foes that are not a crew: a mission's Ryfts (render/mission/ryfts.js). { state: 'fight', style: { name, col }, thugs }.
    // They are fought like any other (locked on to, marked, chained), but somebody else thinks for them and draws them
    this.foreign = null;
    // a mission's rules while one is on: { live: others are here, so no slow motion; down(): you fell }
    this.rules = null;
    this.hp = MAX_HP; this.hurtT = 9;
    this.slowT = 0; this.slowK = 1;       // slow motion (real seconds left, time scale)
    this.stopT = 0;                       // hit-stop: the whole street holds still this long (real seconds)
    this.counterT = 0;                    // after a perfect dodge: the next cut is a counter
    this.chain = null;                    // { th, t }: the CHAIN prompt
    this.assistT = 0;                     // after a parry: a squad swap now is a PERFECT ASSIST
    this.pending = [];                    // delayed blows (the chain strike) in real time
    this.lock = null;
    this.combo = 0; this.comboT = 0;
    this.nextCrewT = 25;
    this.koAt = 0;
    this.events = [];                     // for the HUD: { kind, ... }
    this.info = null;
    this.group = new THREE.Group(); this.group.name = 'street-fight';
    view.scene.add(this.group);
    studio.use(view.app);
    // the city's step back (moodK): its brightness goes through the street's exposure, which the character light works
    // against, so the people keep theirs; its colour through the grade's hold on the hues that are not the place's own
    this.moodK = 0; this.quietOff = 0; this.moodAt = 0;
    let ex = view.look.exposure;
    Object.defineProperty(view.look, 'exposure', { enumerable: true, configurable: true, get: () => ex * (1 - 0.13 * (performance.now() - this.moodAt < 400 ? this.moodK : 0)), set: (v) => { ex = v; } });
    this.struckT = 0; this.struckAt = -1; this.unstrike = null;
    const tex = starTexture();
    this.glints = Array.from({ length: 10 }, () => {
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: YELLOW, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
      m.visible = false; m.renderOrder = 20; this.group.add(m);
      return { m, t: 0, life: 0, th: null };
    });
    // the impact flashes: a white star where a blow lands, for a few frames
    this.impacts = Array.from({ length: 8 }, () => {
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: 0xffffff, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
      m.visible = false; m.renderOrder = 21; this.group.add(m);
      return { m, t: 0, life: 0, size: 1 };
    });
    // what a crew carries and wears over the face (chars/npcVrm.js gear), and a gunner's laser, are made as they turn
    // up: these, never seen, have the shaders made with the street's, or the first bat drawn stopped the fight for five seconds
    const speck = new THREE.BufferGeometry();
    for (const k of ['position', 'normal']) speck.setAttribute(k, new THREE.BufferAttribute(new Float32Array(9), 3));
    speck.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(6), 2));
    this.comic = new ComicFx(this.group); // the comic page's bursts and sound effects
    this.laserMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.15, 0.12), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
    this.laserGeo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2); // along +z, from the origin
    for (const mat of [new THREE.MeshLambertMaterial(), new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), this.laserMat]) { const m = new THREE.Mesh(speck, mat); m.name = 'fight-first'; m.visible = false; this.group.add(m); }
  }

  get S() { return this.view.app.state; }
  get sides() { return this.foreign ? [...this.crews, this.foreign] : this.crews; }
  get thugs() { return this.sides.flatMap((c) => c.thugs); }
  // (breathK: the sniper's held breath, which slows the street but not you: chars/sniperArts.js, set by earthWalk.js)
  timeScale() { return this.beat() * (this.breathK || 1); }
  beat() { return this.stopT > 0 ? 0.03 : this.slowT > 0 ? this.slowK : 1; }
  // (with others in the mission the world cannot stand still for one of you: a blow holds you for a blink, no more)
  hitStop(t) { this.stopT = Math.max(this.stopT, this.rules?.live ? Math.min(t * 0.4, 0.035) : t); }
  impact(p, size, col = 0xffffff) {
    const g = this.impacts.find((x) => x.life <= 0) || this.impacts[0];
    g.t = 0; g.life = 0.12; g.size = size; g.m.position.copy(p); g.m.material.color.set(col); g.m.material.rotation = Math.random() * 3; g.m.visible = true;
  }
  slow(k, t) { if (this.rules?.live) return; if (this.slowT <= 0 || k <= this.slowK) { this.slowK = k; this.slowT = Math.max(this.slowT, t); } }
  fx(kind, data = {}) { this.events.push({ kind, ...data }); }

  // the foes the sword can reach: the locked one first if it's in reach
  // (reach: a rifle's is longer)
  targets(P, reach = 30) {
    if (reach <= 30 && this.lock?.alive && Math.hypot(this.lock.pos.x - P.pos.x, this.lock.pos.z - P.pos.z) < 6.5) return [this.lock];
    return this.thugs.filter((t) => t.alive && Math.abs(t.pos.x - P.pos.x) < reach && Math.abs(t.pos.z - P.pos.z) < reach);
  }
  // a fight is on near (x, z)
  engaged(p, r = 16) { return this.sides.some((c) => c.state === 'fight' && c.thugs.some((t) => t.alive && Math.hypot(t.pos.x - p.x, t.pos.z - p.z) < r)); }

  // ---------------- crews
  // a crew at (x, z): comp is a list of types (or picked by level); job crews come for you from further away
  spawnCrew(x, z, { comp = null, level = 0, job = false, name = null } = {}) {
    const style = CREWS.find((c) => c.name === name) || CREWS[(Math.random() * CREWS.length) | 0];
    if (!comp) {
      const n = 3 + Math.min(2, Math.floor(level / 3) + (Math.random() < 0.4 ? 1 : 0));
      comp = ['brawler', 'rusher'];
      while (comp.length < n) comp.push(Math.random() < 0.35 ? 'gunner' : Math.random() < 0.5 ? 'rusher' : 'brawler');
      if (level >= 2 && Math.random() < 0.5 + level * 0.05) comp[comp.length - 1] = 'heavy';
    }
    const crew = { style, thugs: [], x, z, state: 'idle', job, t: 0, reward: 0 };
    comp.forEach((type, i) => {
      const T = TYPES[type], a = (i / comp.length) * Math.PI * 2 + Math.random() * 0.4, r = 1.3 + Math.random() * 0.8;
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      const look = randomLook(false);
      // the crew's colour on the top, whatever the cut (the look was fitted to its VRoid model, near and far alike:
      // chars/crowdModels.js); dark legs
      look.jacketOn = true; look.jacket = new THREE.Color(style.col);
      if (look.top === 'tee' || look.top === 'shirt' || look.top === 'crop') look.shirt = new THREE.Color(style.col);
      look.legs = new THREE.Color(0x1c1d22);
      Object.assign(look, { tie: false, hat: null, faceMask: null, phones: false, scarf: false });
      const th = {
        type, T, crew, pos: new THREE.Vector3(px, this.view.standAtXZ(px, pz), pz), vel: new THREE.Vector3(),
        yaw: Math.atan2(x - px, -(z - pz)), scale: T.scale * (0.97 + Math.random() * 0.06), look, gait: 0, phase: Math.random() * 6,
        weapon: T.weapon, weaponC: type === 'heavy' ? new THREE.Color(0x6a6f78) : null, mask: new THREE.Color(style.mask), tip: new THREE.Vector3(),
        radius: 0.45, height: 1.8 * T.scale, alive: true, hp: T.hp, daze: 0, state: 'idle', t: 0, cd: 0.6 + Math.random() * 1.4,
        side: Math.random() < 0.5 ? -1 : 1, hits: 0, armR: 0.35, elbowR: 0.4, armL: null, lean: 0, spin: 0,
        slowUntil: 0, woundUntil: 0,
      };
      th.hit = (dmg, dir, mv) => this.damage(th, dmg, dir, mv);
      crew.thugs.push(th);
    });
    crew.reward = 40 + comp.length * 22 + (comp.includes('heavy') ? 90 : 0) + Math.round(Math.random() * 40);
    this.crews.push(crew);
    return crew;
  }

  // a crew hanging out at a real place nearby, now and then
  spawnTurf(P) {
    const pl = this.view.gps.places(P.x, P.z, 420).filter((p) => { const d = Math.hypot(p.x - P.x, p.z - P.z); return d > 130 && d < 400; });
    if (!pl.length) return;
    const homes = this.view.career?.homes?.() || [];
    const p = pl[(Math.random() * pl.length) | 0];
    if (homes.some((h) => Math.hypot(h.x - p.x, h.z - p.z) < 150)) return; // not on your doorstep
    const crew = this.spawnCrew(p.x, p.z, { level: this.view.app.state.earth?.fights || 0 });
    crew.place = p.name;
  }

  aggro(crew) {
    if (crew.state !== 'idle') return;
    crew.state = 'fight';
    // an opening beat: they square up and come in one after another, not all at once
    crew.thugs.filter((t) => t.alive).forEach((t, i) => { t.cd = Math.max(t.cd || 0, 1.1 + i * 0.7 + Math.random() * 0.3); });
    const lead = crew.thugs.find((t) => t.alive);
    if (lead) this.fx('shout', { th: lead, text: SHOUTS[(Math.random() * SHOUTS.length) | 0] });
    this.fx('banner', { text: 'STREET FIGHT', sub: crew.style.name, col: '#' + new THREE.Color(crew.style.col).getHexString() });
    this.view.life?.panic?.(crew.x, crew.z, 35);
    audio.play('crew');
  }

  // ---------------- damage both ways
  damage(th, dmg, dir, mv = {}) {
    if (!th.alive) return;
    if (!th.take) this.aggro(th.crew);
    let counter = false;
    const M = this.view.walk?.member, mine = !mv.chain && !mv.assist; // (the one you play: their role's weight)
    if (M && mine) dmg *= M.dmg;
    if (this.counterT > 0 && !mv.gun && !mv.assist) { dmg *= 2.2; counter = true; this.counterT = 0; th.daze += 0.4; }
    const wasDazed = th.state === 'dazed';
    // (a Ryft: the mission says what the blow did, armour and all)
    const said = th.take ? th.take(dmg, { ...mv, heavy: mv.heavy || counter, mine, daze: (mv.dazeAdd || 0) + (counter ? 0.3 : 0) + (mv.finisher ? 0.06 : 0) }) : null;
    if (said) { if (said.miss) return this.fx('dmg', { th, n: 'MISS', tone: 'gun' }); dmg = said.dmg; }
    else { if (wasDazed) dmg *= 1.5; th.hp -= dmg; }
    // the feedback: a mark on the body where it lands (toward you), the number, a beat of hit-stop for blows that don't
    // come through the sword (its own cuts set theirs: HumanSword.hit)
    const big = mv.heavy || mv.finisher || mv.launch || counter || mv.chain;
    const at = _w.copy(th.pos).addScaledVector(dir || _v.set(0, 0, 0), -0.25); at.y = th.pos.y + th.height * 0.62;
    // the mark it leaves, by its weight. The last of a crew gets the big one, whatever felled him
    const dead = said ? said.dead : th.hp <= 0, last = dead && (said ? !!th.T.poise : th.crew.thugs.every((t) => t === th || !t.alive));
    const rank = last ? 'ko' : dead || counter || mv.launch ? 'wedge' : big ? 'heavy' : 'light';
    if (mv.gun && !dead) this.impact(at, 0.4);
    else if (!mv.light || dead || Math.random() < 0.5) this.mark(at, rank, th, dir, counter); // (not every one of a flurry: the page would fill up)
    if (rank !== 'light') this.strikeFrame(th, mine);
    if (mv.finisher && !dead) this.slow(0.4, 0.26); // (the end of the last cut is held where you can see it)
    this.fx('dmg', { th, n: Math.max(1, Math.round(dmg)), tone: said?.marked ? 'counter' : counter ? 'counter' : wasDazed ? 'dazed' : big ? 'big' : mv.gun ? 'gun' : '' });
    if (mv.chain) this.hitStop(0.14);
    if (th.state !== 'dazed') th.daze += dmg * th.T.daze * (th.state === 'tired' ? 2 : 1) * (M && mine ? M.daze : 1) + (mv.finisher ? 0.08 : 0) + (mv.dazeAdd || 0);
    this.combo++; this.comboT = 2.4;
    if (!mine) audio.play('hitBig', { gap: 0.05 });                                // (your own blows sound where they land: HumanSword.hit)
    else if (counter) audio.play('weak');
    if (counter) { this.fx('counter'); this.slow(0.3, 0.22); this.view.walk.sword?.fx.ring(_v.copy(th.pos).setY(th.pos.y + 0.1), 3, { color: 0x7fd4ff, life: 0.4 }); }
    if (said) return this.struckForeign(th, said, last);
    if (dead) return this.knockOut(th, dir, true);
    if (th.daze >= 1 && th.state !== 'dazed') {
      this.breakDaze(th);
      return;
    }
    if (th.state === 'dazed') return;
    if (th.T.poise && !big) { th.flinch = 0.15; return; }   // the heavy shrugs off light cuts
    if (th.state === 'charge') return;                       // ... and nothing stops a charge
    th.state = 'stagger'; th.t = 0;
    th.vel.copy(dir).setY(0).multiplyScalar(big ? 6.5 : mv.light ? 1.2 : 3);
  }

  // what is left to do for a Ryft: its end, and its core opening
  struckForeign(th, said, last) {
    if (said.dead) {
      th.alive = false; audio.play('ko', { vol: 0.8 });
      if (this.lock === th) this.lock = null;
      if (last) { this.slow(0.2, 0.9); this.fx('final', {}); haptic?.('heavy'); }
    } else if (said.dazed) { this.chain = this.rules?.live ? null : { th, t: 2.6 }; this.hitStop(0.12); this.slow(0.3, 0.4); this.fx('dazed', { th }); audio.play('daze'); }
  }

  // the printed mark, lying the way the blade was going (or the blow, when it was not the blade's)
  mark(at, rank, th, dir, pale = false) {
    const T = this.view.walk?.sword?.trail, along = _d.set(0, 0, 0);
    if (T && this.view.walk.sword.act?.mv) along.subVectors(T.tip[0], T.tip[2]);
    if (along.lengthSq() < 0.004 || along.lengthSq() > 9) along.copy(dir || along);
    this.comic.hit(at, rank, this.view.camera, { along: along.normalize(), ground: th.pos.y, tint: pale, still: reduced() });
  }
  // two frames in two colours, you and the one you hit (comicFx.js struck): not for those who asked for less motion, and
  // never twice inside half a second
  // (a squad-mate's blow leaves you as you are)
  strikeFrame(th, mine = true) {
    const now = performance.now() / 1000;
    if (this.unstrike || now - this.struckAt < 0.5 || reduced()) return;
    this.struckAt = now;
    const foe = th.look ? this.view.life?.people?.near?.slots.get(th.look)?.fig.scene : null, a = struck(mine ? this.view.walk?.ch?.vrm.scene : null, false), b = struck(foe, true);
    this.unstrike = () => { a(); b(); }; this.struckN = 0; this.struckT = 0;
  }
  // before the first blow: the lettering is made, and the squad sits for its pictures.
  // Asked again while a fight is on, for a squad-mate who was still loading
  prime() {
    const W = this.view.walk;
    if (!W?.ch) return;
    const key = `${W.ch.key}|${W.squad.filter((m) => m.ch).length}`;
    this.comic.warm();
    if (this.primed === key) return;
    this.primed = key;
    const S = W.sword, hide = S ? [S.mount, S.katana, S.gun] : [];
    for (const m of [W.member, ...W.squad.filter((x) => x !== W.member)]) if (m?.ch) { studio.face(m, 'calm', m.ch === W.ch ? hide : []); studio.gash(m, m.ch === W.ch ? hide : []); }
  }

  // the daze meter fills: the foe BREAKS. A slow-motion beat, a gold shockwave, then the chain prompt
  breakDaze(th) {
    th.state = 'dazed'; th.t = 0; th.daze = 1;
    this.chain = { th, t: 2.6 };
    this.hitStop(0.12); this.slow(0.3, 0.4);
    const fxs = this.view.walk.sword?.fx;
    fxs?.ring(_v.copy(th.pos).setY(th.pos.y + 0.1), 3.2, { color: 0xffd23f, life: 0.5 });
    fxs?.sparksAt(_v.copy(th.pos).setY(th.pos.y + th.height * 0.7), 30, { color: 0xffd23f, speed: 10, life: 0.5, width: 0.035, floor: th.pos.y });
    this.fx('dazed', { th });
    audio.play('daze');
  }

  knockOut(th, dir, marked = false) {
    audio.play('ko', { vol: 0.9 });
    th.alive = false; th.state = 'down'; th.t = 0; th.hp = 0;
    if (!marked) this.mark(_k.copy(th.pos).setY(th.pos.y + th.height * 0.6), th.crew.thugs.every((t) => !t.alive) ? 'ko' : 'wedge', th, dir);
    th.vel.copy(dir || _v.set(0, 0, 0)).setY(0).multiplyScalar(5);
    if (this.lock === th) this.lock = null;
    if (this.chain?.th === th) this.chain = null;
    const fxs = this.view.walk.sword?.fx;
    fxs?.sparksAt(_v.copy(th.pos).setY(th.pos.y + 1.1), 30, { color: th.crew.style.col, speed: 8, life: 0.6, width: 0.035, floor: th.pos.y });
    const crew = th.crew;
    if (crew.thugs.every((t) => !t.alive) && crew.state !== 'done') this.cleared(crew, th);
  }

  // the last one down: the finishing beat, then the reward
  cleared(crew, last) {
    crew.state = 'done'; crew.t = 0;
    this.slow(0.2, 0.9);
    this.fx('final', { col: '#' + new THREE.Color(crew.style.col).getHexString() });
    this.view.walk.sword?.fx.ring(_v.copy(last.pos).setY(last.pos.y + 0.1), 5, { color: 0xffffff, life: 0.6 });
    haptic?.('heavy');
    const E = this.view.career?.E;
    if (E) E.fights = (E.fights || 0) + 1;
    if (!crew.job) {
      this.S.wallet.credits += crew.reward;
      if (E) E.earned = (E.earned || 0) + crew.reward;
      emit('changed');
      setTimeout(() => this.fx('stamp', { text: `CREW DOWN · +${crew.reward}`, sub: `${crew.style.name} cleared off ${crew.place || 'the block'}` }), 1500); // (once the blow's own word has gone: they lay over each other)
    }
    this.view.life?.cheer?.(last.pos.x, last.pos.z, 45);
    crew.onClear?.();
  }

  // the dodge counter: attacking with the counter ready closes the gap at once, so the cut lands
  lunge(P) {
    let best = null, bd = 13;
    for (const t of this.thugs) { const d = Math.hypot(t.pos.x - P.pos.x, t.pos.z - P.pos.z); if (t.alive && d < bd) { bd = d; best = t; } }
    if (!best || bd < 1.8) return;
    const dx = best.pos.x - P.pos.x, dz = best.pos.z - P.pos.z, k = (bd - 1.4) / bd;
    const fxs = this.view.walk.sword?.fx;
    fxs?.sparksAt(_v.copy(P.pos).setY(P.pos.y + 0.9), 18, { color: 0x7fd4ff, speed: 6, life: 0.3, width: 0.03, grav: 0 });
    P.pos.x += dx * k; P.pos.z += dz * k; P.vel.set(0, 0, 0);
    P.yaw = Math.atan2(dx, dz);
    fxs?.ring(_v.copy(P.pos).setY(P.pos.y + 0.1), 2.5, { color: 0x7fd4ff, life: 0.35 });
  }

  // you're mid-dash, and the dash started within r of the foe: the blow was meant for you
  dodging(th, sword, r) {
    const a = sword?.act;
    return a?.kind === 'dash' && Math.hypot(a.from.x - th.pos.x, a.from.z - th.pos.z) < r;
  }

  // a blow reaches you. kind: 'yellow' (blockable) or 'red'. Returns what happened
  strike(th, P, sword) {
    if (th.lured) { const L = sword.temporal.lure; if (L) sword.temporal.sheets.burst(_v.copy(L.pos).setY(L.pos.y + 1.1), 8, { r: 0.3, speed: 3, floor: L.pos.y }); return 'paper'; }
    if (sword.temporal?.catch(th, P)) { this.fx('chrono'); this.graceT = 0.6; return 'counter'; }
    const res = sword.takeHit(th.pos, P);
    const at = _v.copy(P.pos).setY(P.pos.y + 1.1);
    if (res === 'dodge') {
      // dashing through the blow as it lands: slow motion, and the counter
      this.slow(0.22, 0.6); this.counterT = 1.8;
      this.fx('perfect');
      sword.fx.ring(_w.copy(P.pos).setY(P.pos.y + 0.1), 4, { color: 0x7fd4ff, life: 0.5 });
      audio.play('perfect');
      return res;
    }
    if (res === 'block') {
      if (th.T.tell === 'red') { this.hurt(th.T.dmg * 0.6, th); this.fx('guardbreak'); return 'hit'; }
      const parry = sword.t < 0.28;
      if (parry) {
        th.daze += 0.35; th.state = 'stagger'; th.t = 0; th.vel.set(th.pos.x - P.pos.x, 0, th.pos.z - P.pos.z).normalize().multiplyScalar(4);
        if (th.daze >= 1) this.breakDaze(th);
        this.slow(0.35, 0.25);
        this.assistT = 1.6;
        this.fx('parry', { assist: (this.view.walk?.squad?.filter((m) => !m.down && m.ch).length || 0) > 1 });
        sword.fx.sparksAt(at, 26, { color: 0xffe08a, speed: 10, life: 0.4, width: 0.03 });
      } else sword.fx.sparksAt(at, 12, { color: 0xbfe8ff, speed: 7, life: 0.3, width: 0.03 });
      return parry ? 'parry' : res;
    }
    this.hurt(th.T.dmg, th);
    return res;
  }

  // (a drink or a bite: never past the full, and not for someone who is down)
  heal(n) { if (this.hp <= 0) return; this.hp = Math.min(MAX_HP, this.hp + n); const m = this.view.walk?.member; if (m) m.hp = this.hp; }
  hurt(dmg, th) {
    // a beat of grace after each hit: blows that land on top of it (two at once, a shot as you reel) only graze
    if (this.graceT > 0) dmg *= 0.35;
    this.graceT = 0.55;
    dmg *= 1 - Math.min(0.6, this.view.boosts?.of('armor') || 0);
    audio.play('hurt', { gap: 0.2 });
    this.hp -= dmg; this.hurtT = 0; this.combo = 0;
    this.fx('hurt', { k: Math.min(1, dmg / 25) });
    haptic?.('medium');
    if (this.hp > 0) return;
    if (this.rules?.solo) { this.hp = 0; this.rules.down(); return; }
    // down: the next of the squad who's still standing takes over; only when all three are down is it a KO
    const W = this.view.walk, M = W?.member;
    if (M && W.ctrl) {
      M.hp = 0; M.down = true;
      const next = W.squad.findIndex((m) => !m.down && m.ch);
      if (next >= 0) {
        this.hp = 0; const did = W.swapTo(next, this, true);
        if (did || !W.relay) { if (!W.relay) this.fx('stamp', { text: `${M.def.name.toUpperCase()} IS DOWN`, sub: `${W.member.def.name} steps in` }); return; }
      }
    }
    this.knockedOut();
  }

  // you're down: a fine (they go through your pockets), and the fight's over
  knockedOut() {
    if (this.rules) { this.hp = 0; this.lock = null; this.chain = null; this.rules.down(); return; }
    const fine = Math.min(300, Math.round(this.S.wallet.credits * 0.1));
    this.S.wallet.credits -= fine; emit('changed');
    this.hp = MAX_HP; this.koAt = performance.now();
    for (const m of this.view.walk?.squad || []) { m.hp = MAX_HP; m.down = false; }
    this.fx('ko', { fine });
    this.lock = null; this.chain = null; this.counterT = 0;
    for (const c of this.crews) if (c.state === 'fight') { c.state = 'leave'; c.t = 0; }
  }

  // ---------------- lock-on
  toggleLock(P) {
    const live = this.thugs.filter((t) => t.alive && Math.hypot(t.pos.x - P.pos.x, t.pos.z - P.pos.z) < 22)
      .sort((a, b) => Math.hypot(a.pos.x - P.pos.x, a.pos.z - P.pos.z) - Math.hypot(b.pos.x - P.pos.x, b.pos.z - P.pos.z));
    if (!live.length) { this.lock = null; return; }
    const i = live.indexOf(this.lock);
    this.lock = i < 0 ? live[0] : i + 1 < live.length ? live[i + 1] : null;
    if (this.lock && !this.lock.take) this.aggro(this.lock.crew);
  }

  // the chain: one of your contacts cuts in, and everyone near the stunned foe takes a team strike
  chainAttack(P) {
    const th = this.chain.th;
    this.chain = null;
    // a benched squad member cuts in (or, with nobody on the bench, one of your phone's contacts)
    const W = this.view.walk, bench = (W?.squad || []).filter((m) => m !== W.member && !m.down);
    const sq = bench.length ? bench[(Math.random() * bench.length) | 0] : null;
    const who = sq ? [sq.def.name, null, sq.col, sq.line, sq.thumb, sq.role]
      : [['Kiko', 'Kiko', '#ff4fa3', 'Coming through!'], ['Rosa', 'Rosa', '#ffd23f', 'Need a lift? Ha!'], ['Vee', 'Vee', '#7b5cff', 'My turn.'], ['The Fixer', 'The Fixer', '#e8343f', 'Allow me.']][(Math.random() * 4) | 0];
    this.fx('chain', { who: who[0], tone: who[2], line: who[3], role: who[5], m: sq, cast: who[1] });
    this.slow(0.12, 0.85);
    audio.play('call');
    this.pending.push({ t: 0.5, run: () => {
      const fxs = this.view.walk.sword?.fx;
      for (const t of this.thugs) {
        if (!t.alive || Math.hypot(t.pos.x - th.pos.x, t.pos.z - th.pos.z) > 8) continue;
        fxs?.sparksAt(_v.copy(t.pos).setY(t.pos.y + 1.1), 34, { color: new THREE.Color(who[2]).getHex(), speed: 11, life: 0.5, width: 0.04 });
        this.damage(t, t === th ? 70 : 26, _w.set(t.pos.x - P.pos.x, 0, t.pos.z - P.pos.z).normalize(), { heavy: true, chain: true });
      }
      fxs?.ring(_v.copy(th.pos).setY(th.pos.y + 0.1), 8, { color: new THREE.Color(who[2]).getHex(), life: 0.6 });
      audio.play('ultEnd');
    } });
  }

  // a squad swap: in a fight the one coming in dashes at the nearest foe with an assist strike; just after a parry
  // it's a PERFECT ASSIST (slow motion, a heavy blow, the target's daze shoots up)
  onSwap(P, from, to, forced) {
    const col = new THREE.Color(to.col).getHex(), fxs = this.view.walk.sword?.fx;
    fxs?.ring(_v.copy(P.pos).setY(P.pos.y + 0.1), 2.2, { color: col, life: 0.35 });
    fxs?.sparksAt(_v.copy(P.pos).setY(P.pos.y + 1), 20, { color: col, speed: 7, life: 0.35, width: 0.03 });
    audio.play('dash');
    if (forced || !this.engaged(P.pos, 14)) { this.fx('swap', { m: to, perfect: false, fight: false }); return; }
    const perfect = this.assistT > 0;
    this.assistT = 0;
    this.lunge(P);
    if (perfect) { this.slow(0.2, 0.7); this.counterT = 1.2; }
    this.fx('swap', { m: to, perfect, fight: true });
    const r = perfect ? 5.5 : 3.6;
    this.pending.push({ t: perfect ? 0.18 : 0.08, run: () => {
      for (const t of this.thugs) {
        if (!t.alive) continue;
        const d = Math.hypot(t.pos.x - P.pos.x, t.pos.z - P.pos.z);
        if (d > r) continue;
        fxs?.sparksAt(_v.copy(t.pos).setY(t.pos.y + 1.1), perfect ? 30 : 16, { color: col, speed: 9, life: 0.4, width: 0.035 });
        this.damage(t, (perfect ? 46 : 20) * to.dmg, _w.set(t.pos.x - P.pos.x, 0, t.pos.z - P.pos.z).normalize(), { heavy: true, assist: true, dazeAdd: perfect ? 0.3 : 0.12 });
      }
      fxs?.ring(_v.copy(P.pos).setY(P.pos.y + 0.1), r, { color: col, life: 0.45 });
      this.hitStop(perfect ? 0.12 : 0.06);
      audio.play(perfect ? 'ko' : 'hitBig');
    } });
  }

  // ---------------- the frame
  // dt: game time (slowed); real: wall time. P: the on-foot controller (null in a car); car: the car you drive
  update(dt, real, I, P, sword, car = null) {
    if (this.slowT > 0) this.slowT -= real;
    if (this.stopT > 0) this.stopT -= real;
    this.updateImpacts(real);
    this.comic.update(real, this.view.camera);
    sword?.fx.setPrint(true); // (the swings in the same three inks as the marks: mech/swordFx.js)
    // (counted in frames as well as time: a slow machine still shows it, a fast one does not miss it)
    if (this.unstrike) { this.struckT += real; if (++this.struckN > 2 && this.struckT > 0.045) { this.unstrike(); this.unstrike = null; } }
    this.mood(dt, real, P ? P.pos : car ? car.pos : null);
    this.counterT = Math.max(0, this.counterT - real);
    this.assistT = Math.max(0, this.assistT - real);
    this.graceT = Math.max(0, (this.graceT || 0) - dt);
    for (const p of this.pending) { p.t -= real; if (p.t <= 0) p.run(); }
    this.pending = this.pending.filter((p) => p.t > 0);
    this.comboT -= real; if (this.comboT <= 0) this.combo = 0;
    const me = P ? P.pos : car ? car.pos : null;
    if (!me) return;
    // healing when the fight's over
    this.hurtT += dt;
    const tea = this.view.boosts?.of('regen') || 0; if (tea && this.hp > 0) this.hp = Math.min(MAX_HP, this.hp + tea * dt);
    const calm = this.hurtT > 5 && !this.engaged(me, 30);
    if (calm && !this.rules) this.hp = Math.min(MAX_HP, this.hp + 8 * dt);
    if (this.rules && this.hp > 0 && this.hurtT > 7) this.hp = Math.min(Math.max(this.hp, 45), this.hp + 3 * dt); // (in a mission only so far, by itself)
    // the bench gets its breath back; once the fight's over the ones who went down get up again
    const W = this.view.walk;
    if (P && W?.squad) for (const m of W.squad) {
      if (m === W.member) { m.hp = this.hp; m.down = false; continue; } if (W.relay) continue; // (they are out there: the mission has their health)
      if (m.down && calm) { m.down = false; m.hp = Math.max(m.hp, 30); }
      if (!m.down) m.hp = Math.min(MAX_HP, m.hp + (calm ? 8 : 2.5) * dt);
    }
    // crews now and then, on foot
    if (P && !this.rules && !this.crews.some((c) => !c.job && c.state !== 'done')) { this.nextCrewT -= dt; if (this.nextCrewT <= 0) { this.nextCrewT = 70 + Math.random() * 70; this.spawnTurf(me); } }
    // input: lock, chain
    if (P && I) {
      const press = I.attack || (I.attackHold && !this._held); this._held = I.attackHold;
      if (I.lockSwitch) this.toggleLock(P);
      if (this.chain) { this.chain.t -= real; if (this.chain.t <= 0 || !this.chain.th.alive || this.chain.th.state !== 'dazed') this.chain = null; else if (press) this.chainAttack(P); }
    }
    if (this.lock && (!this.lock.alive || Math.hypot(this.lock.pos.x - me.x, this.lock.pos.z - me.z) > 26)) this.lock = null;
    const cols = this.view.walk.cols;
    // who may swing: two at a time across every crew on you (a second crew joining in doesn't double it)
    let melee = 0;
    for (const crew of this.crews) for (const t of crew.thugs) if (t.alive && (t.state === 'wind' || t.state === 'strike' || t.state === 'charge')) melee++;
    for (const crew of this.crews) {
      crew.t += dt;
      const dC = Math.hypot(crew.x - me.x, crew.z - me.z);
      if (crew.state === 'idle' && P && dC < (crew.job ? 20 : 15)) this.aggro(crew);
      for (const th of crew.thugs) {
        const was = th.state;
        this.think(th, dt, me, P, sword, car, crew, melee < 2);
        if (was !== th.state && (th.state === 'wind' || th.state === 'charge') && was !== 'wind') melee++;
      }
      // keep apart, out of the buildings
      for (const th of crew.thugs) {
        if (th.state === 'down') continue;
        for (const o of crew.thugs) {
          if (o === th || o.state === 'down') continue;
          const ox = th.pos.x - o.pos.x, oz = th.pos.z - o.pos.z, od = Math.hypot(ox, oz);
          if (od < 0.9 && od > 1e-3) { th.pos.x += ox / od * (0.9 - od) * 0.5; th.pos.z += oz / od * (0.9 - od) * 0.5; }
        }
        if (P) { const px = th.pos.x - me.x, pz = th.pos.z - me.z, pd = Math.hypot(px, pz); if (pd < 0.85 && pd > 1e-3) { th.pos.x += px / pd * (0.85 - pd); th.pos.z += pz / pd * (0.85 - pd); } }
        for (const b of cols) {
          if (th.pos.x < b.min.x || th.pos.x > b.max.x || th.pos.z < b.min.z || th.pos.z > b.max.z || !insidePoly(b.poly, th.pos.x, th.pos.z)) continue;
          const n = nearestEdge(b.poly, th.pos.x, th.pos.z), ex = n.cx - th.pos.x, ez = n.cz - th.pos.z, el = Math.hypot(ex, ez) || 1;
          th.pos.x = n.cx + ex / el * 0.35; th.pos.z = n.cz + ez / el * 0.35;
        }
        th.pos.y = this.view.standAtXZ(th.pos.x, th.pos.z, th.pos.y);
      }
    }
    // crews you've left behind, or that are done, fade out
    this.crews = this.crews.filter((c) => {
      const d = Math.hypot(c.x - me.x, c.z - me.z);
      if (c.state === 'done' && c.t > 8) return false;
      if (c.state === 'leave' && c.t > 6) return false;
      if (!c.job && d > 650) return false;
      return true;
    });
    this.updateGlints(real);
    this.updateInfo(me);
  }

  // the city steps back while a fight is on near you, in 0.4 s, and comes forward again in as long
  mood(dt, real, me) {
    if (performance.now() - this.moodAt > 400) { this.moodK = 0; this.quietOff = 0; } // (you were away: up in the air, or aboard)
    this.moodAt = performance.now();
    const on = !!me && this.sides.some((c) => c.state === 'fight' && c.thugs.some((t) => t.alive && Math.hypot(t.pos.x - me.x, t.pos.z - me.z) < 20));
    // (behind the loading picture too: nobody waits for the squad's pictures there, and a fight would)
    if ((on || (me && this.view.loading)) && (this.primeT = (this.primeT || 0) - real) <= 0) { this.primeT = 1; this.prime(); }
    this.moodK = THREE.MathUtils.clamp(this.moodK + (on ? real : -real) / 0.4, 0, 1);
    const key = this.view.look.key;
    if (!key) return;
    // (the place's key is eased toward its own values once a frame, after this: the offset is taken off, and put back
    // that much larger, so what the grade reads is exactly the place's hold plus ours)
    const off = 0.24 * this.moodK;
    key.quiet += off * Math.exp(dt * 1.8) - this.quietOff; this.quietOff = off;
  }

  // one foe's mind and body
  think(th, dt, me, P, sword, car, crew, token) {
    const T = th.T;
    if (th.freezeUntil > (sword?.now ?? 0) && th.state !== 'down') { th.vel.set(0, 0, 0); if (th.laserMesh) th.laserMesh.visible = false; if (th.state === 'wind') { th.state = 'chase'; th.t = 0; th.cd = 0.8; th.glinted = false; } return; } // (stopped in time: chars/temporal.js)
    // (a medium's paper double: whoever is near it takes it for you)
    const lure = sword?.temporal?.lure; th.lured = !!lure && !!P && Math.hypot(lure.pos.x - th.pos.x, lure.pos.z - th.pos.z) < lure.a.pull; if (th.lured) me = lure.pos;
    th.t += dt; th.cd -= dt; th.phase += dt * (th.gait > 0.1 ? 4 + th.gait * 4 : 1.5);
    th.flinch = Math.max(0, (th.flinch || 0) - dt);
    const dx = me.x - th.pos.x, dz = me.z - th.pos.z, d = Math.hypot(dx, dz) || 1;
    const face = Math.atan2(dx, -dz);
    const turn = (want, k = 9) => { th.yaw += angTo(th.yaw, want) * Math.min(1, dt * k); };
    const move = (vx, vz, sp) => { const l = Math.hypot(vx, vz) || 1; th.pos.x += vx / l * sp * dt; th.pos.z += vz / l * sp * dt; th.gait = sp / 2.2; };
    const slow = th.slowUntil > (sword?.now ?? 0) ? 0.45 : 1;
    th.gait = 0; th.lean = 0; th.armL = null; th.spin = 0;
    // run over by your car
    const run = car && Math.abs(car.speed) > 6 && Math.abs(car.pos.y - th.pos.y) < 2.6 && ranInto(car, th.pos, 0.3), dolls = this.view.life?.dolls;
    if (run && th.alive) { this.aggro(crew); this.knockOut(th, _v.set(-dx / d, 0, -dz / d)); audio.play('runover'); th.stay = true; dolls?.start(th, car); }
    if (th.state === 'down') {
      if (th.rag) { th.rag.step(dt); return; } // (limp: chars/ragdoll.js. They stay down)
      th.pos.addScaledVector(th.vel, dt); th.vel.multiplyScalar(Math.exp(-dt * 6));
      th.spin = Math.min(1.5, th.t * 6); th.armR = 2.8; th.elbowR = 0.2; th.armL = 2.8;
      return;
    }
    if (crew.state === 'idle' || crew.state === 'leave' || !P) {
      // hanging out: facing in, a little sway; leaving: walking off
      if (crew.state === 'leave') { move(-dx, -dz, 2.2); turn(Math.atan2(-dx, dz)); th.armR = 0.3; return; }
      turn(Math.atan2(crew.x - th.pos.x, -(crew.z - th.pos.z)), 2);
      th.armR = 0.35 + Math.sin(th.phase * 0.7) * 0.08; th.elbowR = 0.5; th.lean = -0.05;
      if (P && crew.state === 'fight') turn(face);
      return;
    }
    // ---- in the fight
    switch (th.state) {
      case 'idle': th.state = 'chase'; th.t = 0; break;
      case 'stagger':
        th.flanked = false; // (knocked back: it goes round again)
        th.pos.addScaledVector(th.vel, dt); th.vel.multiplyScalar(Math.exp(-dt * 7));
        th.lean = -0.35 * Math.max(0, 1 - th.t / 0.45); th.armR = 0.9; th.armL = 0.9;
        if (th.t > 0.45) { th.state = 'chase'; th.t = 0; th.cd = Math.max(th.cd, 0.4); }
        break;
      case 'dazed':
        // stunned: wobbling, arms down, stars over the head (the HUD)
        th.lean = 0.25 + Math.sin(th.t * 5) * 0.1; th.armR = 0.15; th.armL = 0.15; th.yaw += Math.sin(th.t * 3) * dt * 0.8;
        if (th.t > 5) { th.state = 'chase'; th.t = 0; th.daze = 0; th.cd = 0.6; }
        break;
      case 'tired':
        th.lean = 0.35; th.armR = 0.2; th.armL = 0.2;
        if (th.t > 1.6) { th.state = 'chase'; th.t = 0; }
        break;
      case 'chase': {
        turn(face);
        th.daze = Math.max(0, th.daze - dt * 0.03);
        th.armR = 0.55 + Math.sin(th.phase) * 0.1; th.elbowR = 0.7;
        if (T.ranged) {
          const [r0, r1] = T.range;
          if (d < r0) move(-dx, -dz, T.speed * slow);
          else if (d > r1) move(dx, dz, T.speed * slow);
          else move(-dz * th.side, dx * th.side, 1.4 * slow);         // strafing
          if (d < r1 + 4 && th.cd <= 0 && token) { th.state = 'wind'; th.t = 0; }
        } else {
          const want = th.cd <= 0 && token ? T.reach * 0.8 : 3.4 + (th.side > 0 ? 0.6 : 0);
          // the flanker: runs a wide arc round to your back first (where the camera can't see it coming)
          if (T.flank && P && d < 12 && !th.flanked) {
            const bx = me.x - Math.sin(P.yaw) * 2.4, bz = me.z - Math.cos(P.yaw) * 2.4, fx = bx - th.pos.x, fz = bz - th.pos.z, fd = Math.hypot(fx, fz);
            // (round the side, not through you: a step out sideways while still in front)
            const front = (th.pos.x - me.x) * Math.sin(P.yaw) + (th.pos.z - me.z) * Math.cos(P.yaw) > 0;
            if (fd > 0.8) move(fx + (front ? -dz * th.side * 1.5 : 0), fz + (front ? dx * th.side * 1.5 : 0), T.speed * 1.1 * slow);
            if (fd < 1.2 || th.t > 3.5) { th.flanked = true; th.cd = Math.min(th.cd, 0.1); }
            break;
          }
          if (d > want + 0.3) move(dx, dz, T.speed * slow * (d > 10 ? 1.25 : 1));
          else if (d < want - 0.6) move(-dx, -dz, 2 * slow);
          else move(-dz * th.side, dx * th.side, 1.3 * slow);           // circling
          if (Math.random() < dt * 0.3) th.side *= -1;
          if (th.cd <= 0 && token && (T.charge ? d < 9 && d > 3 : d < T.reach + 0.4)) { th.state = 'wind'; th.t = 0; th.hits = 0; }
        }
        break;
      }
      case 'wind': {
        th.flanked = false; // (after this blow the flanker goes round again)
        // the windup: you can read it, then the glint
        const W = th.hits ? T.wind * 0.6 : T.wind, k = Math.min(1, th.t / W);
        if (th.t < W - 0.12) turn(face, 12);                            // tracks you until the very end
        if (T.weapon === 'pistol') { th.armR = 1.5 * ease(Math.min(1, k * 2)); th.elbowR = 0.05; this.laser(th, me, k); }
        else if (T.weapon === 'knife') { th.armR = -0.7 * ease(k); th.elbowR = 1.6; th.lean = -0.1 * k; }
        else if (T.charge) { th.armR = 0.4; th.armL = 0.4; th.lean = 0.45 * ease(k); }
        else { th.armR = 0.4 + 2.4 * ease(k); th.elbowR = 0.5; th.lean = -0.12 * k; }
        if (th.t >= W - TELL && !th.glinted) { th.glinted = true; this.glint(th, T.tell === 'red' ? RED : YELLOW); }
        if (th.t >= W) {
          th.glinted = false; th.t = 0;
          if (T.ranged) { th.state = 'recover'; th.cd = 2 + Math.random() * 1.4; this.shoot(th, me, P, sword); }
          else if (T.charge) { th.state = 'charge'; th.dir = Math.atan2(dx, -dz); th.struck = false; }
          else { th.state = 'strike'; th.struck = false; }
        }
        break;
      }
      case 'strike': {
        // the blow: the arm comes down (bat) or thrusts (knife); the hit lands on the first frame
        const k = Math.min(1, th.t / 0.16);
        if (T.weapon === 'knife') { th.armR = -0.7 + 2.3 * k; th.elbowR = 1.6 - 1.5 * k; th.lean = 0.15 * k; move(Math.sin(th.yaw), -Math.cos(th.yaw), 3 * (1 - k)); }
        else { th.armR = 2.8 - 2.4 * k; th.elbowR = 0.3; th.lean = 0.2 * k; }
        if (!th.struck) {
          th.struck = true;
          const ahead = (dx * Math.sin(th.yaw) - dz * Math.cos(th.yaw)) / d;
          // in reach, or dashing out of a blow that would have reached you (that's the perfect dodge)
          if ((d < T.reach + 0.55 && ahead > 0.4 && Math.abs(P.pos.y - th.pos.y) < 1.6) || this.dodging(th, sword, T.reach + 1)) this.strike(th, P, sword);
          audio.play('slash', { vol: 0.5, rate: 0.85 });
        }
        if (th.t > 0.22) {
          th.hits++;
          if (T.combo && th.hits < T.combo) { th.state = 'wind'; th.t = 0; }
          else { th.state = 'recover'; th.t = 0; th.cd = 1.1 + Math.random() * 1.2; }
        }
        break;
      }
      case 'charge': {
        // the heavy's rush: straight on, unblockable; hits once, then he's winded
        th.lean = 0.5; th.armR = 1.2; th.armL = 1.2; th.elbowR = 0.6;
        th.pos.x += Math.sin(th.dir) * 9 * dt; th.pos.z -= Math.cos(th.dir) * 9 * dt; th.gait = 2; th.yaw = th.dir;
        if (!th.struck && ((d < 1.4 && Math.abs(P.pos.y - th.pos.y) < 1.6) || (d < 4 && this.dodging(th, sword, 4)))) { th.struck = true; this.strike(th, P, sword); }
        if (th.t > 0.9) { th.state = 'tired'; th.t = 0; th.cd = 2.5; }
        break;
      }
      case 'recover':
        th.armR = 0.5; th.elbowR = 0.5; turn(face, 3);
        if (th.t > 0.5) { th.state = 'chase'; th.t = 0; }
        break;
    }
    if (th.flinch > 0) th.lean -= 0.2;
    if (th.state !== 'wind' && th.laserMesh) th.laserMesh.visible = false;
  }

  // the gunner's aim: a red line that firms up, then the shot
  laser(th, me, k) {
    if (!th.laserMesh) { th.laserMesh = new THREE.Mesh(this.laserGeo, this.laserMat.clone()); th.laserMesh.frustumCulled = false; this.group.add(th.laserMesh); }
    const L = th.laserMesh, to = _w.set(me.x, me.y + 1.1, me.z);
    L.visible = true; L.position.copy(th.tip); L.lookAt(to);
    const len = th.tip.distanceTo(to), w = 0.008 + 0.03 * k;
    L.scale.set(w, w, len);
    L.material.opacity = 0.15 + 0.6 * k;
  }
  shoot(th, me, P, sword) {
    if (th.laserMesh) th.laserMesh.visible = false;
    const to = _w.set(me.x, me.y + 1.1, me.z);
    const res = this.strike(th, P, sword);
    sword.bullets.fire(th.tip.clone(), res === 'hit' ? to.clone() : to.clone().add(_v.set(Math.random() - 0.5, 0.3, Math.random() - 0.5)), { kind: 'air', color: 0xff5a3a });
    sword.fx.sparksAt(th.tip, 6, { color: 0xffa060, speed: 5, life: 0.12, width: 0.02, grav: 0 });
    audio.play('pistol', { vol: 0.5, rate: 0.9 });
  }

  glint(th, col) {
    const g = this.glints.find((x) => x.life <= 0) || this.glints[0];
    g.th = th; g.t = 0; g.life = TELL + 0.1; g.m.material.color.copy(col); g.m.visible = true;
  }
  updateGlints(dt) {
    for (const g of this.glints) {
      if (g.life <= 0) continue;
      g.t += dt;
      if (g.t >= g.life || !g.th.alive) { g.life = 0; g.m.visible = false; continue; }
      const k = g.t / g.life, s = 0.25 + 1.25 * Math.sin(Math.PI * Math.min(1, k * 1.15));
      g.m.position.copy(g.th.tip);
      g.m.scale.setScalar(s);
      g.m.material.rotation = k * 1.2;
    }
  }

  updateImpacts(dt) {
    for (const g of this.impacts) {
      if (g.life <= 0) continue;
      g.t += dt;
      if (g.t >= g.life) { g.life = 0; g.m.visible = false; continue; }
      const k = g.t / g.life;
      g.m.scale.setScalar(g.size * (0.6 + 0.9 * k));
      g.m.material.opacity = 1 - k * k;
    }
  }

  updateInfo(me) {
    const bars = [];
    for (const c of this.sides) {
      if (c.state !== 'fight') continue;
      for (const t of c.thugs) {
        if (!t.alive || Math.hypot(t.pos.x - me.x, t.pos.z - me.z) > 30) continue;
        if (t.big) continue; // (its health is at the top of the screen)
        bars.push({ th: t, hp: t.hp / (t.max || t.T.hp), daze: Math.min(1, t.daze), dazed: t.state === 'dazed', lock: t === this.lock, heavy: !!t.T.poise });
      }
    }
    const fighting = bars.length > 0;
    this.info = fighting || this.hp < MAX_HP || this.combo ? {
      hp: this.hp / MAX_HP, fighting, combo: this.combo, counter: this.counterT > 0, chain: this.chain ? this.chain.t / 2.6 : 0, lock: this.lock, bars,
      crew: this.sides.find((c) => c.state === 'fight')?.style.name || '', assist: this.assistT > 0,
    } : null;
  }

  // crews hanging out, for the radar
  markers() { return this.crews.filter((c) => c.state === 'idle' || c.state === 'fight').map((c) => ({ x: c.x, z: c.z, fight: c.state === 'fight', job: c.job })); }

  shift(dx, dz) {
    this.comic.shift(dx, dz);
    for (const c of this.crews) { c.x -= dx; c.z -= dz; for (const t of c.thugs) { t.pos.x -= dx; t.pos.z -= dz; } }
  }
}
