// THE TITLE SCREEN, with attract mode behind it: the camera tours real cities on their real streets, each shot
// a slow cinematic move (an orbit, a crane up, a dolly past) at a time of day picked for the place: Shibuya and
// Times Square at night, the Eiffel Tower at golden hour. An ink title card, wiped across along the falling line, covers each cut while the next city
// streams in. The car radio plays underneath. The first tap or key unlocks sound and shows the menu; START puts you
// back where the game left you (aboard Eden).
//
//   title.open(app, onStart)      title.active
//   title.update(dt)              per frame, after the world update: holds the craft, places the camera, runs the cuts
import * as THREE from 'three';
import { icon } from './icons.js';
import './reentry.css';

const SHOTS = [
  { city: 'TOKYO', place: 'SHIBUYA SCRAMBLE', lat: 35.6595, lon: 139.7005, hour: 21, kind: 'orbit', r: 95, h: 42, look: 6, a0: 0.4 },
  { city: 'PARIS', place: 'TOUR EIFFEL', lat: 48.8584, lon: 2.2945, hour: 16.3, kind: 'orbit', r: 380, h: 70, look: 150, a0: 2.2 },
  { city: 'NEW YORK', place: 'TIMES SQUARE', lat: 40.7580, lon: -73.9855, hour: 20.5, kind: 'crane', r: 70, h: 90, look: 30, a0: 3.4 },
  { city: 'LONDON', place: 'WESTMINSTER', lat: 51.5007, lon: -0.1246, hour: 14.5, kind: 'dolly', r: 260, h: 55, look: 50, a0: 1.2, d: 190 },
  { city: 'TOKYO', place: 'TOKYO TOWER', lat: 35.6586, lon: 139.7454, hour: 18.5, kind: 'orbit', r: 280, h: 60, look: 110, a0: 5.0 },
];
const DUR = 17; // seconds a shot plays once the city is in

class TitleScreen {
  constructor() { this.active = false; }

  open(app, onStart) {
    this.app = app; this.onStart = onStart;
    this.active = true; this.menu = false;
    this.prevMode = app.mode;
    this.i = Math.floor(Math.random() * SHOTS.length) - 1;
    const el = (this.el = document.createElement('div'));
    el.className = 'title-screen';
    el.innerHTML = `
      <div class="ts-curtain"><b></b><i></i></div>
      <div class="ts-bars"></div><div class="ts-line"></div>
      <div class="ts-logo"><small>YEAR 2087 · THE REAL EARTH · LIVE</small><h1><b>THE OPEN<br>SPACE</b><b aria-hidden="true">THE OPEN<br>SPACE</b></h1><p>Real cities. Real weather. Real time.</p></div>
      <div class="ts-tag"><b></b><i></i></div>
      <div class="ts-press">${matchMedia('(pointer: coarse)').matches ? 'TAP TO BEGIN' : 'PRESS ANY KEY'}</div>
      <div class="ts-menu"><button class="ts-start" data-t="start">${icon('chev')}START</button><small>Eden station is waiting in low orbit. The cities below are live.</small></div>
`;
    document.body.appendChild(el);
    document.body.classList.add('title-on');
    this.onKey = (e) => {
      if (!this.menu) { this.showMenu(); return; }
      if (e.code === 'Enter' || e.code === 'Space') this.start();
    };
    this.onTap = (e) => {
      if (e.target.closest?.('[data-t=start]')) return this.start();
      if (!this.menu) this.showMenu();
    };
    addEventListener('keydown', this.onKey);
    el.addEventListener('pointerdown', this.onTap);
    this.next();
  }

  showMenu() { this.menu = true; this.el.classList.add('menu'); }

  start() {
    if (!this.active) return;
    const app = this.app, E = app.earthView;
    this.active = false;
    removeEventListener('keydown', this.onKey);
    E.hourOverride = null; E.skyAcc = 99; E.craft.visible = true;
    this.el.classList.add('gone');
    setTimeout(() => this.el?.remove(), 900);
    document.body.classList.remove('title-on');
    app.mode = this.prevMode; // straight back to where the game left you; the Earth view is reset by the next drop
    app.hud.flash?.();
    app.hud.syncNav?.();
    this.onStart?.();
  }

  // cut to the next city: the curtain comes down, the place streams in under it, then the shot rolls
  next() {
    const app = this.app, E = app.earthView;
    this.i = (this.i + 1) % SHOTS.length;
    const S = (this.shot = SHOTS[this.i]);
    this.t = 0; this.loading = 0;
    const c = this.el.querySelector('.ts-curtain');
    c.querySelector('b').textContent = S.city; c.querySelector('i').textContent = S.place;
    this.el.classList.add('cut');
    E.enter(S.lat, S.lon, S.h + 20, 0, {});
    E.hourOverride = S.hour; E.skyAcc = 99;
    app.mode = 'earth';
  }

  update(dt) {
    if (!this.active) return;
    const E = this.app.earthView, S = this.shot;
    // (a gamepad: any button for the menu, A or START to go)
    const pad = [...(navigator.getGamepads?.() || [])].find((g) => g?.connected), hit = pad ? pad.buttons.findIndex((b) => b.pressed) : -1;
    if (hit >= 0 && !this.hit) { this.hit = true; if (!this.menu) this.showMenu(); else if (hit === 0 || hit === 9) { this.start(); return; } } else if (hit < 0) this.hit = false;
    E.speed = 0; E.craft.visible = false;
    if (this.el.classList.contains('cut')) {
      this.loading += dt;
      const ready = !E.dropAGL && (E.osm.nearestRoad(E.pos.x, E.pos.z, 200) || E.osm.nearestRoad(E.pos.x, E.pos.z, 120, 0, true));
      if ((ready && this.loading > 3.2) || this.loading > 11) {
        this.el.classList.remove('cut');
        const w = E.info.wx;
        this.el.querySelector('.ts-tag b').textContent = S.city;
        this.el.querySelector('.ts-tag i').textContent = `${S.place} · ${String(Math.floor(S.hour)).padStart(2, '0')}:${String(Math.round((S.hour % 1) * 60)).padStart(2, '0')}${w ? ` · ${Math.round(w.temp)}°C ${w.text || ''}` : ''}`;
        this.el.classList.remove('tag-in'); void this.el.offsetWidth; this.el.classList.add('tag-in');
      }
    } else {
      this.t += dt;
      if (this.t > DUR) this.next();
    }
    // the camera move, eased over the shot
    const cam = E.camera, gh = E.lastGh ?? E.pos.y - S.h - 20, u = Math.min(1, this.t / DUR), e = u * u * (3 - 2 * u);
    const tgt = new THREE.Vector3(0, gh + S.look, 0);
    if (S.kind === 'orbit') {
      const a = S.a0 + u * 0.7;
      cam.position.set(Math.sin(a) * S.r, gh + S.h, Math.cos(a) * S.r);
    } else if (S.kind === 'crane') {
      const a = S.a0 + u * 0.25, r = S.r * (1.25 - 0.35 * e);
      cam.position.set(Math.sin(a) * r, gh + 4 + (S.h - 4) * e, Math.cos(a) * r);
      tgt.y = gh + 12 + (S.look - 12) * e;
    } else {
      const side = new THREE.Vector3(Math.cos(S.a0), 0, -Math.sin(S.a0)), back = new THREE.Vector3(Math.sin(S.a0), 0, Math.cos(S.a0));
      cam.position.copy(back.multiplyScalar(S.d)).addScaledVector(side, (u - 0.5) * S.r).setY(gh + S.h);
    }
    cam.up.set(0, 1, 0);
    cam.lookAt(tgt);
    if (cam.fov !== 50) { cam.fov = 50; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  }
}

export const title = new TitleScreen();
