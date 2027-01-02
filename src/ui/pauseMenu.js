// THE STREET MENU. The world stops and its last picture stays up, printed in ink and orange; your own character drops
// into it down the falling line and strikes a pose for each entry. The menu is the drop itself, drawn as one line: Eden
// at its top, the street you came from at its foot, and it runs down to whatever you have chosen.
//
//   pause = new PauseMenu(hud, { names, esc, fmt })
//   pause.open() / pause.close(then, instant)   then: run once the street is live again
//   pause.sub(panel)                            a side panel (phone, settings…) stands beside him; null: back to the entries
//   pause.frame(dt)                             per frame, first thing: true while it draws the screen itself (the city then
//                                               neither moves nor draws, so this costs far less than play)
//   pause.pad()                                 per frame: the gamepad, here and in every panel (START opens it)
//
// The character is the real one, taken out of the street for as long as this is open (hold / release) and drawn with
// the street's own materials and lamps, so nothing has to be compiled. The pictures are put together in one shader
// (PRINT); the words are HTML over it, in the style of the rest of the street (reentry.css).
import { CARDS, starsOf } from '../data/vending.js';
import { cardPad, slots } from './mythics.js';
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { PoseMover, TOSS } from '../render/chars/photoPoses.js';
import { CK, INK_K, patchCharLight, headMiddle } from '../render/chars/charLight.js';
import { icon, vehicleIcon, vehicleShot } from './icons.js';
import { live as liveWx, compass } from '../render/liveWeather.js';
import { studio } from '../render/art/portrait.js';
import { audio } from '../audio/audio.js';
import { radio } from '../audio/radio.js';
import { photo } from './photoMode.js';
import { haptic } from '../telegram.js';
import { isTouch } from './tutorial.js';
import { TAN, reduced } from './motion.js';
import { CLASSES, classOf, setClass, whoNow } from '../render/chars/classes.js';
import { PLUSH } from '../sim/clawGame.js';
import './reentry.css';

const T_OPEN = 0.19, T_CLOSE = 0.3;
// which pose goes with a side panel
const PANEL_POSE = { phone: 'phone', settings: 'settings', base: 'eden', tech: 'eden', fleet: 'eden', market: 'eden', goals: 'eden', menu: 'settings' };
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const span = (t, a, b) => clamp((t - a) / (b - a));
const out3 = (x) => 1 - (1 - x) ** 3;
const over = (x) => 1 + 2.5 * (x - 1) ** 3 + 1.5 * (x - 1) ** 2; // (8% past and back)

// Everything is placed by s = x + y * TAN: one value along each falling line. Left of uA ink, uA to uB paper, then the world.
const PRINT = {
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D tWorld, tHero, tName; uniform vec2 uRes, uFit; uniform float uA, uB, uInk, uPaper, uGone, uWash, uTime, uZoom, uHeroOn, uNameOn;
  uniform vec4 uBox, uName; uniform vec2 uOff; uniform float uTanL;
  const vec3 INK = vec3(0.071, 0.063, 0.086), PAPER = vec3(0.957, 0.937, 0.886), ORANGE = vec3(1.0, 0.353, 0.122);
  float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.0-15.0)+10.0); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
  vec4 hero(vec2 p){ // p: css px, from the top left. Colour laid flat (it was drawn in linear light), alpha
    vec2 q = (p - uOff - uBox.xy) / uBox.zw; if (uHeroOn < 0.5 || q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) return vec4(0.0);
    vec4 c = texture2D(tHero, vec2(q.x, 1.0 - q.y)); float a = clamp(c.a, 0.0, 1.0);
    vec3 k = clamp(c.rgb / max(a, 1e-3), 0.0, 1.0);
    return vec4(mix(k * 12.92, 1.055 * pow(k, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, k)), a);
  }
  float edge(float d){ return clamp(d + 0.5, 0.0, 1.0); } // (a clean cut, one pixel soft)
  void main(){
    vec2 p = vec2(vUv.x, 1.0 - vUv.y) * uRes; float s = p.x + p.y * uTanL;
    // the world, and its print: ink in the shade, burnt orange in the light, on a screen of falling lines
    vec2 w = (vUv - 0.5) * uFit;
    vec3 raw = texture2D(tWorld, w + 0.5).rgb;
    vec3 far = texture2D(tWorld, w / uZoom + 0.5).rgb;
    float L = smoothstep(0.04, 0.92, dot(far, vec3(0.3, 0.55, 0.15)));
    float d = abs(fract(s / 6.0) - 0.5) * 2.0, t = L + (d - 0.5) * 0.3;
    vec3 duo = mix(INK, vec3(0.34, 0.105, 0.075), smoothstep(0.12, 0.42, t)); duo = mix(duo, vec3(0.86, 0.27, 0.09), smoothstep(0.42, 0.9, t));
    duo *= 0.94 - 0.3 * smoothstep(0.45, 1.0, p.y / uRes.y);
    vec3 c = mix(raw, duo, edge(uWash - s));
    // the orbit Eden is on, over the top of everything flat
    float r = length(p - vec2(uRes.x * 0.30, -uRes.y * 1.02)), R = uRes.y * 1.13;
    float arc = max(edge(0.9 - abs(r - R)), 0.6 * edge(0.5 - abs(r - R - 11.0)));
    float an = atan(p.x - uRes.x * 0.30, p.y + uRes.y * 1.02) * 180.0 / 3.14159;
    arc = max(arc, edge(0.7 - abs(fract(an + 0.5) - 0.5) * 0.01745 * r) * step(R, r) * step(r, R + 11.0));
    // paper, dropped down the line, with the ground's contours on it and the name of the place
    float cut = p.y + (s - uA) * 0.22, onP = edge(s - uA) * edge(uB - s) * edge(uPaper - cut) * edge(cut - uGone);
    float plate = edge(s - uA - 9.0) * edge(uB + 9.0 - s) * edge(uPaper - 6.0 - cut) * edge(cut - uGone);
    c = mix(c, ORANGE, plate);
    vec3 pap = PAPER;
    if (onP > 0.0) {
      vec2 g = p / 210.0 + 3.7; float n = (n2(g) + 0.5 * n2(g * 2.1 + 7.0) + 0.22 * n2(g * 4.3)) * 8.0;
      float fw = max(fwidth(n), 1e-4), iso = (0.5 - abs(fract(n) - 0.5)) / fw, five = (0.5 - abs(fract(n * 0.2) - 0.5)) * 5.0 / fw;
      pap = mix(pap, vec3(0.86, 0.74, 0.62), max(0.7 * edge(0.15 - iso + 0.35), edge(0.9 - five)));
      vec2 q = vec2(s - uName.x, p.y - uName.y) / uName.zw;
      if (uNameOn > 0.5) { pap = mix(pap, ORANGE, texture2D(tName, vec2(q.x, 1.0 - q.y)).a * step(0.0, q.x) * step(q.x, 1.0) * step(0.0, q.y) * step(q.y, 1.0)); }
      pap = mix(pap, INK, arc * 0.55);
      c = mix(c, pap, onP);
    }
    arc *= smoothstep(uA - 300.0, uA - 40.0, s); // (it fades out before the words)
    float onI = edge(uInk - s); c = mix(c, INK, onI);
    c = mix(c, onI > 0.5 ? ORANGE : PAPER, arc * (1.0 - onP) * (1.0 - plate) * (onI > 0.5 ? 0.75 : 0.3 * edge(uWash - s)));
    // the character: his own orange plate printed out of register, then him
    float o = hero(p + vec2(13.0, -5.0)).a; vec4 H = hero(p);
    c = mix(c, onP > 0.5 ? ORANGE : mix(ORANGE, PAPER, 0.0), o);
    c = mix(c, H.rgb, H.a);
    c += (h2(p + fract(uTime)) - 0.5) * 0.02;
    gl_FragColor = vec4(c, 1.0);
  }` };

export class PauseMenu {
  constructor(hud, { names, esc, fmt }) {
    Object.assign(this, { hud, app: hud.app, names, esc, fmt, active: false, sel: 'resume', panel: null, held: {} });
    const el = (this.el = document.createElement('div'));
    el.className = 'pm'; el.hidden = true;
    el.innerHTML = `<div class="pm-head"><h2></h2><p></p><small></small></div><div class="pm-line"><i></i></div><div class="pm-mark">${icon('chev')}</div>
      <nav class="pm-list"></nav><section class="pm-tray"></section><button class="pm-x" data-close aria-label="Back to the street">${icon('x')}</button><div class="pm-keys"></div>`;
    hud.root.appendChild(el);
    this.$ = (q) => el.querySelector(q);
    const list = this.$('.pm-list');
    // a mouse chooses by pointing and takes with a click. A thumb has no pointing: the first tap chooses, the next takes
    // (RESUME goes at once: nobody waits to get back)
    list.addEventListener('pointerover', (e) => { const b = e.target.closest('[data-pm]'); if (b && e.pointerType === 'mouse') this.pick(b.dataset.pm); });
    list.addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-pm]'); if (b) { this.was = this.sel === b.dataset.pm; this.pick(b.dataset.pm); } });
    list.addEventListener('focusin', (e) => { const b = e.target.closest('[data-pm]'); if (b) this.pick(b.dataset.pm); });
    list.addEventListener('click', (e) => { const b = e.target.closest('[data-pm]'); if (!b) return; e.stopPropagation(); haptic('light'); if (e.detail && this.touch && !this.was && b.dataset.pm !== 'resume') return; this.take(b.dataset.pm); });
    addEventListener('resize', () => this.active && this.layout());
  }

  // ================= what is on it
  entries() {
    const e = this.app.earthView, I = e.info, s = this.app.state, D = this.hud.placeNow || this.hud.cityOf(I), touch = isTouch();
    const tile = (at, ic, name) => `<button class="mn-tile" ${at}>${icon(ic)}<span>${name}</span></button>`;
    const veh = (k) => { const shot = vehicleShot(this.app, k, () => { this.stale = true; }), n = this.names[k] || k; return `<button class="mn-veh" data-act="${k === 'glider' || k === 'plane' ? 'launchAir' : 'deliverCar'}" data-arg="${k}" aria-label="${n}">${shot ? `<img src="${shot}" alt="">` : icon(vehicleIcon(k))}<span>${n}</span></button>`; };
    const cars = I.onFoot || I.driving ? (s.earth?.cars || []).filter((k) => this.names[k]) : [];
    const go = I.ride ? (I.ride.doors || I.ride.wheel ? ['alight', 'exit', 'GET OFF'] : null) : I.air ? ['eject', 'exit', 'EJECT'] : I.driving ? ['exitCar', 'exit', 'GET OUT'] : I.onFoot ? ['takeoff', 'up', 'TAKE OFF'] : null;
    const W = e.walk, fight = !!I.fight?.fighting;
    const mates = (W.squad || []).map((m, i) => { const on = i === W.cur, can = I.onFoot && !on && !m.down && m.ch; return `<button class="pm-mate${on ? ' on' : ''}" data-mate="${i}" ${can ? '' : 'disabled'}><img src="${m.faces?.calm || studio.cast(m.def.id)}" alt=""><b>${this.esc(m.def.name)}</b><small>${on ? 'YOU' : m.down ? 'DOWN' : !m.ch ? 'ON THE WAY' : m.role}</small><i style="width:${Math.round(clamp((on && e.fight ? e.fight.hp : m.hp) / 100) * 100)}%"></i></button>`; }).join('');
    if (e.mission) {
      // (down on a mission: what a mission has, and a way out of it)
      const co = this.app.missions.coop;
      return [
        ...(e.mission.wheels?.on ? [{ id: 'garage', name: 'VEHICLES', sub: 'one of yours, brought to you', body: `<div class="mn-vehs">${cars.filter((k) => !['bicycle', 'skateboard', 'jetski', 'speedboat', 'fishingboat'].includes(k)).map(veh).join('')}</div>` }] : []),
        { id: 'eden', name: 'GIVE UP', sub: 'what you carry stays here', body: tile('data-act="missionQuit"', 'eden', co && this.app.missions.crew.role === 'guest' ? 'LEAVE THE CREW' : co ? 'CALL IT OFF FOR ALL' : 'CALL IT OFF') },
        ...(co || (W.squad || []).length < 2 ? [] : [{ id: 'squad', name: 'SQUAD', sub: `be another of them: ${[1, 2, 3, 4].slice(0, W.squad.length).join(' ')}`, body: `<div class="pm-mates">${mates}</div>` }]),
        { id: 'settings', name: 'SETTINGS', sub: 'graphics, sound, save', go: 'data-open="settings"', body: tile('data-open="settings"', 'gear', 'GRAPHICS · SOUND') + tile('data-open="menu:controls"', 'pad', 'CONTROLS') + tile('data-act="report"', 'flag', 'REPORT A PROBLEM') },
        { id: 'resume', name: 'RESUME', sub: co ? 'the others did not stop' : 'back to the mission', key: touch ? '' : 'M', body: tile('data-act="camView"', 'eye', 'CAMERA') + (co ? '' : tile('data-act="photo"', 'camera', 'PHOTO')) },
      ];
    }
    const cards = { id: 'cards', name: 'MYTHICS', sub: `${CARDS.filter((c) => starsOf(this.app.state, c.id)).length} of ${CARDS.length} found`, go: 'data-open="cards"', body: slots(this.app.state) + tile('data-open="cards"', 'cards', 'INVENTORY · EQUIP') };
    if (I.arcade) return [ // (indoors: the way out, what you won, and the settings)
      { id: 'eden', name: 'LEAVE', sub: 'back to the street', body: tile('data-act="arcadeOut"', 'exit', 'LEAVE THE ARCADE') },
      { id: 'plush', name: 'PLUSHIES', sub: `${PLUSH.filter((p) => this.app.state.plush?.[p.id]).length} of ${PLUSH.length} found`, body: `<div class="pm-plush">${PLUSH.map((p) => { const n = this.app.state.plush?.[p.id] || 0; return `<span class="${n ? 'on' : ''}"><b>${n ? p.name : '? ? ?'}</b>${n > 1 ? `<em>×${n}</em>` : ''}</span>`; }).join('')}</div>` },
      cards,
      { id: 'settings', name: 'SETTINGS', sub: 'graphics, sound, save', go: 'data-open="settings"', body: tile('data-open="settings"', 'gear', 'GRAPHICS · SOUND') + tile('data-open="menu:controls"', 'pad', 'CONTROLS') + tile('data-act="report"', 'flag', 'REPORT A PROBLEM') },
      { id: 'resume', name: 'RESUME', sub: 'back to the games', key: touch ? '' : 'M', body: tile('data-act="arcadeOut"', 'exit', 'LEAVE THE ARCADE') },
    ];
    return [
      { id: 'eden', name: 'EDEN', sub: 'home, in orbit', body: tile('data-act="toEden"', 'eden', 'RETURN TO EDEN') + tile('data-act="missions"', 'gem', 'EXTRACTION MISSIONS') + tile('data-act="friends"', 'pilot', 'FRIENDS') + tile('data-act="toOrbit"', 'pilot', 'PILOT YOUR SHIP') + tile('data-open="base"', 'base', 'BASE') + tile('data-open="tech"', 'tech', 'TECH') + tile('data-open="fleet"', 'fleet', 'FLEET') + tile('data-open="market"', 'market', 'MARKET') + tile('data-open="goals"', 'goal', 'OBJECTIVES') },
      { id: 'map', name: 'MAP', sub: D ? `the streets of ${D.name.toLowerCase()}` : 'the streets round you', key: '', go: 'data-open="citymap"', body: tile('data-open="citymap"', 'map', 'STREET MAP') + tile('data-open="phone:gps"', 'gps', 'CITY GPS') + tile('data-mode="map"', 'eden', 'SOLAR SYSTEM') },
      { id: 'phone', name: 'PHONE', sub: 'who is calling', go: 'data-open="phone"', body: tile('data-open="phone:jobs"', 'jobs', 'JOBS') + tile('data-open="phone:home"', 'home', 'HOME') + tile('data-open="phone:radio"', 'radio', 'RADIO') + tile('data-open="phone:gps"', 'gps', 'GPS') + (I.job ? tile('data-act="jobCancel"', 'x', 'CANCEL JOB') : '') },
      { id: 'garage', name: 'GARAGE', sub: 'bring me a ride', go: 'data-open="phone:garage"', body: (cars.length ? `<div class="mn-vehs">${cars.map(veh).join('')}${I.onFoot ? veh('glider') + veh('plane') : ''}</div>` : '') + tile('data-open="phone:garage"', 'car', 'BUY · PAINT') + (I.driving ? (I.race ? tile('data-act="endRace"', 'flag', 'END RACE') : tile('data-act="startRace"', 'flag', 'STREET RACE')) : '') + (I.driving && I.repairCost > 0 ? tile('data-act="repairCar"', 'fix', `REPAIR ${I.repairCost}`) : '') },
      { id: 'squad', name: 'SQUAD', sub: I.onFoot ? (fight ? 'swap in the fight with 1 2 3' : 'who goes on') : 'on foot only', body: `<div class="pm-mates">${mates || '<p>On foot you have company.</p>'}</div>` },
      { id: 'class', name: 'CLASS', sub: fight ? 'not in the middle of a fight' : 'what you fight with', body: `<div class="pm-classes">${CLASSES.map((c) => `<button class="pm-class${c === classOf(this.who()) ? ' on' : ''}" data-cls="${c.id}" ${fight ? 'disabled' : ''}><b>${c.name.toUpperCase()}</b><em>${c.arms}</em><small>${c.text}</small></button>`).join('')}</div>` },
      cards,
      { id: 'settings', name: 'SETTINGS', sub: 'graphics, sound, save', go: 'data-open="settings"', body: tile('data-open="settings"', 'gear', 'GRAPHICS · SOUND') + tile('data-open="menu:controls"', 'pad', 'CONTROLS') + tile('data-act="help"', 'help', 'HOW TO PLAY') + tile('data-open="menu:credits"', 'info', 'CREDITS') + tile('data-act="report"', 'flag', 'REPORT A PROBLEM') },
      { id: 'resume', name: 'RESUME', sub: D ? `back to ${D.name.toLowerCase()}` : 'back to the street', key: touch ? '' : 'M', body: (go ? tile(`data-act="${go[0]}"`, go[1], go[2]) : '') + (I.onFoot || I.driving ? tile('data-act="unstick"', 'gps', 'STUCK? BACK TO THE STREET') : '') + tile('data-act="camView"', 'eye', 'CAMERA') + tile('data-act="photo"', 'camera', 'PHOTO') + tile('data-open="phone:radio"', 'radio', 'RADIO') },
    ];
  }

  fill() {
    const e = this.app.earthView, I = e.info, s = this.app.state, D = this.hud.placeNow || this.hud.cityOf(I), w = I.wx, sea = e.sea, p = s.bases[s.presence]?._power || { prod: 0, use: 0 }, f = this.fmt;
    const set = (q, html) => { const n = this.$(q); if (n._h !== html) { n._h = html; n.innerHTML = html; } };
    this.list = this.entries();
    set('h2', this.esc(D ? D.name : 'MENU'));
    // where, when, the weather and the sea
    set('.pm-head p', [this.esc((I.local || '').slice(0, 5)), w ? `${this.esc(w.text)} ${Math.round(w.temp)}°C` : liveWx.error ? 'weather offline' : '', w ? `wind ${Math.round(w.wind)} m/s ${compass(w.windFrom)}` : '', w?.vis && w.vis < 10000 ? `sees ${(w.vis / 1000).toFixed(1)} km` : '',
      sea && e.water.near.sea > 0 ? `waves ${sea.h.toFixed(1)} m` : '', `${Math.abs(I.lat).toFixed(3)}°${I.lat >= 0 ? 'N' : 'S'} ${Math.abs(I.lon).toFixed(3)}°${I.lon >= 0 ? 'E' : 'W'}`].filter(Boolean).map((x) => `<span>${x}</span>`).join(''));
    set('.pm-head small', `<span><b>${f(s.wallet.credits)}</b> CR</span><span><b>${f(s.wallet.rp)}</b> RP</span><span><b>${f(p.prod)}/${f(p.use)}</b> MW</span>`);
    const at = document.activeElement?.closest?.('[data-pm]')?.dataset.pm;
    set('.pm-list', this.list.map((x, i) => `<button data-pm="${x.id}" style="--i:${this.list.length - 1 - i}"><b>${x.name}</b></button>`).join(''));
    if (at) this.button(at)?.focus({ preventScroll: true });
    set('.pm-keys', isTouch() ? '' : this.byPad ? '<kbd>A</kbd>choose<kbd>B</kbd>back' : '<kbd>↑↓</kbd>choose<kbd>→</kbd>more<kbd>ENTER</kbd>take it');
    this.tray(true);
  }
  button(id) { return this.el.querySelector(`[data-pm="${id}"]`); }

  // the chosen entry's own things
  tray(keep) {
    const x = this.list.find((q) => q.id === this.sel), t = this.$('.pm-tray'), html = `<h3>${x.name}<small>${this.esc(x.sub)}</small></h3><div class="pm-acts">${x.body}</div>`;
    if (t._h === html) return;
    const at = t.contains(document.activeElement) ? [...t.querySelectorAll('button')].indexOf(document.activeElement) : -1;
    t._h = html; t.innerHTML = html;
    if (at >= 0) t.querySelectorAll('button')[at]?.focus({ preventScroll: true });
    if (!keep) { t.classList.remove('in'); void t.offsetWidth; t.classList.add('in'); }
  }

  pick(id) {
    if (!this.active || this.leaving) return;
    const same = id === this.sel; this.sel = id;
    this.el.querySelectorAll('[data-pm]').forEach((b) => b.classList.toggle('on', b.dataset.pm === id));
    this.mark();
    if (same) return;
    haptic('light');
    this.tray();
    this.pose(id);
  }
  // an entry taken: RESUME goes, some open what they are named after, the others hand you to their tray
  take(id) {
    const x = this.list.find((q) => q.id === id);
    if (id === 'resume') return this.hud.close();
    if (x.go && !this.touch) { const [, k, v] = x.go.match(/data-(\w+)="([^"]*)"/); return k === 'mode' ? this.hud.go(v) : this.hud.open(v); }
    this.$('.pm-tray button:not(:disabled)')?.focus();
  }

  swap(i) {
    const e = this.app.earthView, W = e.walk;
    if (!e.info.fight?.fighting) W.swapCd = 0; // (the wait between two swaps is the fight's: the clock is stopped here)
    const old = W.ch; this.release();
    if (W.swapTo(i, e.fight)) { this.hold(W.ch); this.fall = 0; this.pose('squad', 0.001); haptic('medium'); } else this.hold(old);
    this.stale = true;
  }

  who() { return this.app.earthView.walk.member?.def.id || whoNow(); }
  // another class, for whoever is in the picture
  arm(id) {
    const W = this.app.earthView.walk, old = this.ch;
    setClass(this.who(), id);
    this.release(); W.rearm(); if (old) { this.hold(old); this.pose('class', 0.001); }
    this.app.shipView?.rearm?.(); haptic('medium');
    this.stale = true;
  }

  // ================= open and close
  open() {
    if (this.leaving) this.finish();
    if (this.active) { this.sub(null); return; }
    const e = this.app.earthView;
    this.touch = isTouch(); this.calm = reduced();
    Object.assign(this, { active: true, leaving: null, t: 0, fall: 0, clock: 0, sel: 'resume', panel: null, shot: false, k: 0, still: 0 });
    e.walk.lower(); // (the mouse, if a rifle had it)
    this.el.hidden = false; document.body.classList.add('pm-on'); this.el.classList.remove('out', 'side'); this.$('.pm-list')._h = null;
    this.fill(); this.layout(); this.pick('resume');
    this.el.classList.add('go');
    if (!this.touch) this.button('resume').focus({ preventScroll: true });
    // the street goes quiet, the radio plays on
    this.duck(0);
    if (e.walk.ch) this.hold(e.walk.ch);
    else e.walk.loadChar().then((c) => { if (this.active && !this.leaving && !this.ch) { this.fall = 0; this.hold(c); } }).catch(() => {}); // (you came by car: he is fetched, and drops in when he is here)
  }
  duck(k) { const A = audio; if (!A.ready || !A.bus) return; for (const [b, g] of [['engine', 0.8], ['sfx', 1], ['amb', 0.7]]) A.bus[b]?.gain.setTargetAtTime(g * k, A.ctx.currentTime, 0.05); }

  close(then, instant = false) {
    if (!this.active) { then?.(); return; }
    if (this.leaving) { if (then) { const a = this.leaving; this.leaving = () => { a(); then(); }; } return; }
    this.leaving = then || (() => {});
    this.t = 0; this.el.classList.add('out'); this.el.classList.remove('go');
    // (the graphics were changed in here: the new passes have no street of their own until it runs again, so straight back to it)
    if (instant || !this.shot || this.by !== this.app.post.composer) { this.finish(); return; }
    this.fresh = true; // (the street as it stands, with you in it, is what comes out from under the paper)
    this.pose('leap', 0.1);
  }
  finish() {
    if (!this.active) return;
    this.release();
    this.active = false; this.el.hidden = true; this.el.classList.remove('go'); document.body.classList.remove('pm-on'); this.duck(1);
    for (const k of ['world', 'hero', 'nameTex']) { this[k]?.dispose(); this[k] = null; }
    this.app.input.sample?.(0); // (nothing pressed in here is played out there)
    const f = this.leaving; this.leaving = null;
    f?.();
  }

  sub(panel) {
    this.panel = panel; this.el.classList.toggle('side', !!panel);
    if (panel) { const [n, a] = panel.split(':'); this.pose(n === 'phone' && a === 'garage' ? 'garage' : panel === 'citymap' || (n === 'phone' && a === 'gps') ? 'map' : PANEL_POSE[n] || 'settings'); return; }
    this.fill(); this.pose(this.sel);
    if (!this.touch) this.button(this.sel)?.focus({ preventScroll: true });
  }

  // ================= the character
  // Out of the street and into the picture: what he was doing is put by, whole, and given back by release()
  hold(ch) {
    const r = ch.root;
    this.ch = ch;
    this.was0 = { parent: r.parent, p: r.position.clone(), q: r.quaternion.clone(), order: r.rotation.order, vis: r.visible, onPose: ch.onPose, speed: ch.mixer.timeScale, look: ch.vrm.lookAt?.target };
    this.held0 = this.app.earthView.walk.sword?.held || '';
    this.mover = new PoseMover(ch, { calm: this.calm });
    ch.mixer.timeScale = 0; ch.onPose = (dt) => this.mover.pose(dt);
    this.app.earthView.scene.add(r); r.visible = true;
    this.heads = [];
    r.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) { const h = patchCharLight(m, ONE); if (h) this.heads.push(h); } });
    this.keys ||= keyring(); this.handset ||= handset();
    this.pose(this.panel ? PANEL_POSE[this.panel.split(':')[0]] || 'settings' : this.sel, 0.001);
  }
  release() {
    const ch = this.ch; if (!ch) return;
    const w = this.was0, r = ch.root;
    this.show(false);
    this.mover.release(); ch.onPose = w.onPose; ch.mixer.timeScale = w.speed;
    if (ch.vrm.lookAt) ch.vrm.lookAt.target = w.look;
    (w.parent || this.app.earthView.scene).add(r); r.position.copy(w.p); r.quaternion.copy(w.q); r.visible = w.vis;
    r.updateMatrixWorld(true);
    this.ch = null;
  }
  // (class: he shows the far weapon of the one picked; otherwise what he had in his hands)
  pose(id, s = 0.2) {
    const S = this.app.earthView.walk.sword;
    if (S && S.ch === this.ch) S.hold(id === 'class' ? 'gun' : this.held0);
    this.mover?.go(id === 'class' ? 'resume' : id, s); this.still = 0;
  }

  // only him: everything else in the street's scene is hidden while he is drawn, but its lamps count, so that his
  // materials keep the very programs they have in play
  show(alone) {
    const S = this.app.earthView.scene;
    if (alone && !this.hid) { this.hid = []; for (const o of S.children) if (o !== this.ch.root && !o.isLight && o.visible) { this.hid.push(o); o.visible = false; } this.bg = [S.background, S.matrixWorldAutoUpdate]; S.background = null; S.matrixWorldAutoUpdate = false; } else if (!alone && this.hid) { for (const o of this.hid) o.visible = true; this.hid = null; [S.background, S.matrixWorldAutoUpdate] = this.bg; }
  }

  drawHero(dt) {
    const { ch, L } = this, R = this.app.renderer, e = this.app.earthView, S = e.scene, M = this.mover;
    if (!ch) return;
    const cam = (this.cam ||= new THREE.PerspectiveCamera(27, 1, 0.5, 40)), at = this.spot || (this.spot = new THREE.Vector3());
    at.set(0, 3000, 0); // (far over the city: no lamp or wall of it reaches him)
    // his size on the screen, from the height of his own body, seen from the waist
    const [bx, by, bw, bh] = L.box, H = ch.height || 1.6, D = (H * bh) / (2 * Math.tan((cam.fov * Math.PI) / 360) * L.tall * M.b.near), eye = H * 0.46;
    cam.aspect = bw / bh; cam.position.set(at.x, at.y + eye, at.z + D); cam.rotation.set(0, 0, 0); cam.updateProjectionMatrix();
    const f = 1 / Math.tan((cam.fov * Math.PI) / 360);
    cam.projectionMatrix.elements[8] = -(((L.x - bx) / bw) * 2 - 1);
    cam.projectionMatrix.elements[9] = -(1 - ((L.foot - by) / bh) * 2 + (f * eye) / D);
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); cam.updateMatrixWorld();
    const r = ch.root; r.position.copy(at); if (L.tallP) r.position.x += M.b.x * H; r.rotation.order = 'YXZ';
    r.rotation.set(M.b.pitch, M.b.yaw, 0);
    if (ch.vrm.lookAt) ch.vrm.lookAt.target = cam;
    ch.update(dt);
    r.updateMatrixWorld(true);
    this.hold2(dt);
    // his light here: the key from the upper left as ever, the print's orange along the far edge, the shade towards ink
    const v = { on: CK.uCkOn.value, sun: CK.uCkSun.value, form: CK.uCkForm.value, lift: CK.uCkLift.value, ink: INK_K.value };
    const c = ['uCkKey', 'uCkShade', 'uCkSkin', 'uCkRim'].map((k) => [CK[k].value, CK[k].value.clone()]), q = ['uCkDir', 'uCkRimDir'].map((k) => [CK[k].value, CK[k].value.clone()]);
    CK.uCkOn.value = 1; CK.uCkSun.value = 0; CK.uCkForm.value = 1; CK.uCkLift.value = 0.022; INK_K.value = 0.2;
    CK.uCkKey.value.setRGB(1.12, 1.03, 0.95); CK.uCkShade.value.setRGB(0.42, 0.36, 0.52); CK.uCkSkin.value.setRGB(0.76, 0.6, 0.6); CK.uCkRim.value.setRGB(1.5, 0.5, 0.16);
    CK.uCkDir.value.set(0, 1, 0, 0); CK.uCkRimDir.value.set(0, 1, 0, 0);
    const bone = ch.vrm.humanoid.getRawBoneNode('head');
    if (bone) for (const h of this.heads) headMiddle(bone, h.value);
    const sh = R.shadowMap.autoUpdate, a = R.getClearAlpha(), k = R.getClearColor(new THREE.Color()), sun = [e.sun.intensity, e.hemi.intensity];
    const pr = Math.min(this.touch ? 2 : 2.5, R.getPixelRatio() * 1.5), hs = Math.min(this.touch ? 1500 : 1700, Math.round(bh * pr)), ws = Math.round((hs * bw) / bh);
    if (!this.hero || this.hero.width !== ws || this.hero.height !== hs) { this.hero?.dispose(); this.hero = new THREE.WebGLRenderTarget(ws, hs, { type: THREE.HalfFloatType, samples: 4 }); }
    try {
      this.show(true);
      e.sun.intensity = 2.6; e.hemi.intensity = 1.3; // (for what he carries: his own cloth has the light above)
      R.shadowMap.autoUpdate = false; R.setClearColor(0, 0);
      R.setRenderTarget(this.hero); R.clear(); R.render(S, cam);
    } finally {
      R.setRenderTarget(null); R.setClearColor(k, a); R.shadowMap.autoUpdate = sh; [e.sun.intensity, e.hemi.intensity] = sun;
      this.show(false);
      CK.uCkOn.value = v.on; CK.uCkSun.value = v.sun; CK.uCkForm.value = v.form; CK.uCkLift.value = v.lift; INK_K.value = v.ink;
      for (const [x, y] of [...c, ...q]) x.copy(y);
    }
  }

  // what a pose has in its hands: the keys in the air, the phone in the fingers
  hold2() {
    const M = this.mover, H = this.ch.vrm.humanoid, on = !this.leaving && M.k >= 1, root = this.ch.root, K = this.keys, P = this.handset;
    K.visible = on && M.key === 'garage' && !this.calm; P.visible = on && M.key === 'phone';
    for (const o of [K, P]) if (o.visible !== (o.parent === root)) o.visible ? root.add(o) : o.removeFromParent();
    if (!K.visible && !P.visible) return;
    const h = H.getRawBoneNode('rightHand'), m = H.getRawBoneNode('rightMiddleProximal') || h, a = h.getWorldPosition(_a), b = m.getWorldPosition(_b);
    root.worldToLocal(a); root.worldToLocal(b);
    if (K.visible) {
      const u = (M.held % TOSS) / TOSS, air = clamp((u - 0.08) / 0.8);
      K.position.copy(b).addScaledVector(_c.subVectors(b, a), 0.25); K.position.y += 0.035 + 1.5 * air * (1 - air);
      K.rotation.set(air * 9.4, air * 6.3, 0.4);
    } else if (M.phoneAt) { const G = M.phoneAt, o = H.getNormalizedBoneNode('rightHand'); o.updateWorldMatrix(true, false); root.updateWorldMatrix(true, false); P.matrix.copy(root.matrixWorld).invert().multiply(o.matrixWorld).multiply(G.at).decompose(P.position, P.quaternion, P.scale); P.scale.setScalar(P.scale.x * G.k); }
    root.updateMatrixWorld(true);
  }

  // ================= the picture
  layout() {
    const W = innerWidth, H = innerHeight, low = H <= 520 && W > H, tallP = W < 700 && !low, side = this.k || 0;
    let A, B, foot, tall, x, y0, y1, rows = this.list.length;
    if (tallP) { A = W * 0.79; B = A + W * 0.42; tall = H * 0.55; foot = H * 0.745; y0 = 150; y1 = foot - 6; x = (A + B) / 2 - H * 0.5 * TAN + 8; } else if (low) { A = W * 0.35; B = A + W * 0.17; tall = H * 0.86; foot = H * 0.98; y0 = 62; y1 = H - 10; x = (A + B) / 2 - H * 0.55 * TAN; } else { const w = Math.min(W * 0.21, H * 0.44); A = Math.min(W * 0.47, W * 0.5 - 20); B = A + w; tall = H * 0.7; foot = H * 0.955; y0 = H * 0.225; y1 = H * 0.93; x = (A + B) / 2 - H * 0.58 * TAN; }
    // (with a panel open the paper moves over to make room for it, and he with it)
    const to = tallP || low ? 0 : W * 0.32 - (A + B) / 2 + H * 0.5 * TAN, d = to * side;
    const tw = Math.min(W * 1.4, tall * 1.5);
    this.L = { W, H, A: A + d, B: B + d, x: x + d, foot, tall, box: [x + d - tw / 2, 0, tw, H], low, tallP };
    const row = (y1 - y0) / rows, gap = low ? 20 : tallP ? 16 : 34, st = this.el.style;
    st.setProperty('--row', `${row.toFixed(1)}px`); st.setProperty('--type', `${Math.min(row * (low ? 0.62 : tallP ? 0.54 : 0.74), low ? 27 : tallP ? 29 : 66).toFixed(1)}px`);
    st.setProperty('--tray-x', `${Math.round(low ? B + 26 - H * 0.1 : tallP ? 14 : B + 30 - H * 0.55 * TAN)}px`);
    this.el.classList.toggle('low', low); this.el.classList.toggle('tall', tallP);
    this.ys = {};
    [...this.$('.pm-list').children].forEach((b, i) => { const y = y0 + row * i, cy = y + row / 2; b.style.cssText = `--i:${rows - 1 - i}; top:${y.toFixed(1)}px; right:${(W - (A - cy * TAN - gap)).toFixed(1)}px`; this.ys[b.dataset.pm] = cy; });
    const ln = this.$('.pm-line'); ln.style.left = `${(A - gap / 2).toFixed(1)}px`; ln.style.height = `${H}px`;
    this.lineX = A - gap / 2;
    this.mark();
  }
  // the falling line, run down to the choice
  mark() {
    const y = this.ys?.[this.sel]; if (y == null) return;
    this.$('.pm-line i').style.transform = `scaleY(${(y / this.L.H).toFixed(4)})`;
    this.$('.pm-mark').style.transform = `translate(${(this.lineX - y * TAN).toFixed(1)}px, ${y.toFixed(1)}px)`;
  }

  // the street as it stands, copied off the screen. mine: with you in it
  capture(mine) {
    const R = this.app.renderer, e = this.app.earthView, ch = e.walk.ch, v = R.getDrawingBufferSize(new THREE.Vector2()), P = this.app.post, was = ch?.root.visible, sh = R.shadowMap.autoUpdate;
    if (mine) this.back = this.lift(); else if (ch) ch.root.visible = false;
    R.shadowMap.autoUpdate = false;
    const post = this.app.quality !== 'low';
    if (post) P.composer.render(0); else R.render(e.scene, e.camera);
    R.shadowMap.autoUpdate = sh;
    if (!this.world || this.world.image.width !== v.x || this.world.image.height !== v.y) { this.world?.dispose(); this.world = new THREE.FramebufferTexture(v.x, v.y); this.world.minFilter = this.world.magFilter = THREE.LinearFilter; }
    R.copyFramebufferToTexture(this.world);
    if (mine) this.back(); else if (ch) ch.root.visible = was;
  }
  // (him back in the street for the length of one picture)
  lift() {
    const { ch, was0: w } = this; if (!ch) return () => {};
    const r = ch.root, p = r.position.clone(), q = r.quaternion.clone();
    this.show(false);
    (w.parent || this.app.earthView.scene).add(r); r.position.copy(w.p); r.quaternion.copy(w.q); r.visible = w.vis;
    const f = ch.onPose; ch.onPose = w.onPose; ch.update(0); r.updateMatrixWorld(true);
    return () => { this.app.earthView.scene.add(r); r.position.copy(p); r.quaternion.copy(q); r.visible = true; ch.onPose = f; };
  }

  // the place's name, set down the paper behind him
  nameplate() {
    const D = this.hud.placeNow || this.hud.cityOf(this.app.earthView.info), t = D?.jp || D?.name || '';
    if (!t || (this.nameTex && this.nameTex.t === t)) return;
    const cv = document.createElement('canvas'), g = cv.getContext('2d'), n = [...t], jp = !!D.jp;
    cv.width = 512; cv.height = 1024;
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (jp) { const h = Math.min(500, 1000 / n.length); g.font = `900 ${h * 0.98}px 'Hiragino Sans','Yu Gothic UI','Yu Gothic','Noto Sans JP',sans-serif`; n.forEach((c, i) => { g.save(); g.translate(256, h * (i + 0.5) + 10); g.strokeStyle = '#fff'; g.lineWidth = h * 0.035; g.lineJoin = 'miter'; g.strokeText(c, 0, 0); g.fillText(c, 0, 0); g.restore(); }); } else { g.translate(256, 512); g.rotate(Math.PI / 2); g.font = "700 400px 'Chakra Petch',sans-serif"; const w = g.measureText(t).width; g.scale(Math.min(1.2, 1000 / w), Math.min(1.6, 1000 / w * 1.6)); g.fillText(t, 0, 20); }
    this.nameTex?.dispose(); this.nameTex = new THREE.CanvasTexture(cv); this.nameTex.colorSpace = THREE.NoColorSpace; this.nameTex.t = t;
  }

  frame(dt, own) {
    if (!this.active) return false;
    if (!own) this.pad();
    if (!this.active) return true;
    if (this.manual && !own) return true; // (film strips are stepped by hand)
    const e = this.app.earthView, R = this.app.renderer;
    if (this.app.mode !== 'earth' || photo.active || !this.hud.street()) { this.finish(); return false; }
    this.t += dt; this.clock += dt;
    radio.update(dt, { on: !!(e.drive.active && !e.drive.car?.spec?.pedal), context: null });
    if (this.stale) { this.stale = false; if (!this.panel) { this.fill(); this.layout(); this.pick(this.sel); } else this.hud.dirty = true; }
    if (this.panel && this.hud.dirty) this.hud.renderSheet();
    if (!this.shot) { this.capture(false); this.nameplate(); this.shot = true; this.by = this.app.post.composer; this.t = 0; } else if (this.fresh) { this.fresh = false; this.capture(true); this.t = 0; }
    // the panel's place, eased over
    const k = this.panel ? 1 : 0;
    if (this.k !== k) { this.k = this.calm ? k : Math.abs(k - this.k) < 0.02 ? k : this.k + (k - this.k) * Math.min(1, dt * 18); this.layout(); this.still = 0; }
    // a phone draws every other frame once he has settled: he only breathes
    if (this.touch && this.still > 0.5 && !this.leaving && (this.odd = !this.odd)) { this.owed = (this.owed || 0) + dt; return true; }
    dt += this.owed || 0; this.owed = 0; this.still += dt;
    this.fall += dt;
    if (this.ch) this.app.shaders?.begin(this.app.earthView.scene, { hero: this.ch.root }); // (new things in his hands wait for their shaders: patient.js)
    this.drawHero(dt);
    this.draw();
    if (this.leaving && this.t >= (this.calm ? 0.1 : T_CLOSE)) this.finish();
    return true;
  }

  draw() {
    const R = this.app.renderer, L = this.L, { W, H } = L, q = (this.quad ||= new FullScreenQuad(new THREE.ShaderMaterial({ ...PRINT, depthTest: false, depthWrite: false, toneMapped: false,
      uniforms: { tWorld: { value: null }, tHero: { value: null }, tName: { value: null }, uRes: { value: new THREE.Vector2() }, uFit: { value: new THREE.Vector2(1, 1) }, uOff: { value: new THREE.Vector2() }, uBox: { value: new THREE.Vector4() }, uName: { value: new THREE.Vector4() },
        uA: { value: 0 }, uB: { value: 0 }, uInk: { value: 0 }, uPaper: { value: 0 }, uGone: { value: -1e4 }, uWash: { value: 0 }, uTime: { value: 0 }, uZoom: { value: 1 }, uHeroOn: { value: 0 }, uNameOn: { value: 0 }, uTanL: { value: TAN } } })));
    const u = q.material.uniforms, end = W + H * TAN + 20, t = this.t, go = !!this.leaving;
    let ink, pap, gone = -1e4, wash, off, zoom;
    if (!go) {
      // ink from the left, paper down the line, the print spreading out from it, and him down after the paper
      const c = this.calm ? 1 : 0;
      ink = L.A * Math.max(c, out3(span(t, 0, 0.1))); pap = c ? 1e4 : -80 + (H + 260) * out3(span(t, 0.02, 0.15)); wash = c ? 1e4 : end * span(t, 0, T_OPEN) ** 1.3;
      off = c ? 0 : (1 - over(span(this.fall, 0.05, 0.25))) * -H; zoom = 1 + 0.05 * out3(span(t, 0, 0.6));
    } else {
      // out: he goes off down the line, the paper after him, and the ink draws back
      const x = this.calm ? 1 : 0;
      ink = x ? -10 : L.A * (1 - span(t, 0.1, 0.24) ** 2); gone = x ? 1e4 : -80 + (H + 200) * span(t, 0.1, 0.28) ** 1.6; pap = 1e4; wash = x ? -1e4 : end * (1 - span(t, 0.08, 0.28));
      const j = span(t, 0.03, 0.2); off = x ? 0 : -H * 0.09 * Math.sin(Math.min(1, j * 2.2) * Math.PI * 0.5) + H * 1.25 * j ** 3; zoom = 1.05 - 0.05 * span(t, 0, 0.12);
    }
    u.tWorld.value = this.world; u.tHero.value = this.hero?.texture || null; u.uHeroOn.value = this.ch && this.hero && !(go && this.calm) ? 1 : 0;
    u.uRes.value.set(W, H); u.uA.value = L.A; u.uB.value = L.B; u.uInk.value = ink; u.uPaper.value = pap; u.uGone.value = gone; u.uWash.value = wash; u.uZoom.value = zoom; u.uTime.value = 0;
    // (a window turned or resized while it is open: the old picture is cropped to the new shape, not stretched)
    const ia = this.world.image.width / this.world.image.height, sa = W / H; u.uFit.value.set(Math.min(1, sa / ia), Math.min(1, ia / sa));
    u.uBox.value.set(...L.box); u.uOff.value.set(-off * TAN, off);
    u.tName.value = this.nameTex; u.uNameOn.value = this.nameTex ? 1 : 0;
    const nw = L.B - L.A, nh = Math.min(H * 0.9, nw * 2); u.uName.value.set(L.A, H * 0.5 - nh * 0.5, nh / 2, nh); u.uName.value.x = L.A + (nw - nh / 2) / 2;
    R.setRenderTarget(null); q.render(R);
  }

  // ================= keys and gamepad
  // every key is the menu's while it is open. Up and down along the line, right into the tray, left back out
  key(e) {
    const own = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (e.ctrlKey || e.metaKey || e.altKey || /^F\d/.test(e.code)) return;
    if (['Enter', 'Space', 'Tab'].includes(e.code)) { e.stopImmediatePropagation(); if (!this.el.contains(document.activeElement)) { own(); this.button(this.sel)?.focus(); } return; } // (the browser's own: press the button, or go to the next)
    own();
    this.setPad(false);
    if (e.code === 'Escape' || e.code === 'KeyM') { if (!e.repeat) this.hud.close(); return; }
    if (e.code === 'KeyP') { this.hud.open('phone'); return; }
    const d = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] }[e.code];
    if (d) this.step(...d);
  }
  step(dx, dy) {
    const at = document.activeElement, tray = this.$('.pm-tray');
    if (tray.contains(at)) { if (!this.hud.step(dx, dy, tray) && dx < 0) this.button(this.sel)?.focus(); return; }
    if (dx > 0) { tray.querySelector('button:not(:disabled)')?.focus(); return; }
    if (!dy) return;
    const i = this.list.findIndex((x) => x.id === this.sel), n = this.list.length;
    const id = this.list[(i + dy + n) % n].id;
    this.button(id)?.focus(); this.pick(id); // (a page without the window's focus is told of no focus events: a gamepad works there too)
  }
  setPad(on) { this.hud.root.classList.toggle('by-pad', on); if (this.byPad !== on) { this.byPad = on; if (this.active && !this.panel && !this.leaving) this.stale = true; } }
  pad() {
    if (!navigator.getGamepads) return;
    const g = [...navigator.getGamepads()].find((x) => x?.connected); if (!g) return;
    const b = (i) => !!g.buttons[i]?.pressed, now = performance.now(), P = this.held, hud = this.hud, x = g.axes[0] || 0, y = g.axes[1] || 0;
    const edge = (k, v) => { const r = v && !P[k]; P[k] = v; return r; };
    const start = edge('start', b(9)), a = edge('a', b(0)), back = edge('b', b(1)), dir = b(12) || y < -0.6 ? [0, -1] : b(13) || y > 0.6 ? [0, 1] : b(14) || x < -0.6 ? [-1, 0] : b(15) || x > 0.6 ? [1, 0] : null;
    let go = null;
    if (!dir) P.dir = null; else if (P.dir !== String(dir)) { P.dir = String(dir); P.at = now + 380; go = dir; } else if (now > P.at) { P.at = now + 110; go = dir; }
    if (!hud.street() || this.app.earthView.loading || photo.active || this.leaving || document.body.classList.contains('xm-open')) return;
    if (cardPad({ a, back: back || start, turn: edge('y', b(3)), go })) return; // (a card held up large: mythics.js)
    if (start) { this.setPad(true); hud.panel ? hud.close() : hud.open('menu'); return; }
    if (!hud.panel) return;
    if (go || a || back) this.setPad(true);
    if (hud.panel === 'citymap') { hud.cityMap.pad(g, Math.min(0.1, (now - (P.now || now)) / 1000), a, back, go); P.now = now; return; } P.now = 0;
    const sheet = hud.$('sheet-body');
    if (this.panel || !this.active) { const s = g.axes[3] || 0; if (Math.abs(s) > 0.2) sheet.scrollTop += s * 14; }
    if (back) { hud.panel === 'menu' ? hud.close() : this.active ? hud.open('menu') : hud.close(); return; }
    if (a) { const f = document.activeElement; if (f && f !== document.body && hud.root.contains(f)) f.click(); return; }
    if (go) hud.panel === 'menu' ? this.step(...go) : hud.step(...go, hud.$('sheet'));
  }
}

const ONE = new THREE.Vector3(1, 1, 1), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
// two small things to hold, drawn flat like everything on this page
const flat = (hex) => new THREE.MeshBasicMaterial({ color: hex });
function keyring() {
  const G = new THREE.Group(), add = (g, m, x, y, z = 0, r = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.z = r; o.frustumCulled = false; G.add(o); };
  const steel = flat(0xcfc9bb), dark = flat(0x17141c), org = flat(0xff4a10);
  add(new THREE.TorusGeometry(0.02, 0.0028, 6, 20), steel, 0, 0.02);
  for (const [r, z] of [[0.35, 0.002], [-0.3, -0.002]]) { const c = Math.cos(r), s = Math.sin(r); add(new THREE.BoxGeometry(0.009, 0.05, 0.003), steel, s * 0.04, -c * 0.035, z, r); add(new THREE.CylinderGeometry(0.013, 0.013, 0.004, 14).rotateX(Math.PI / 2), z > 0 ? dark : steel, s * 0.01, -c * 0.008, z, r); }
  add(new THREE.BoxGeometry(0.022, 0.046, 0.008), org, -0.004, -0.038, 0.007, 0.06);
  G.scale.setScalar(1.25);
  return G;
}
function handset() {
  const G = new THREE.Group(), box = (w, h, d, m, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.z = z; o.frustumCulled = false; G.add(o); };
  box(0.074, 0.15, 0.009, flat(0xe9dfcc), 0); box(0.07, 0.145, 0.002, flat(0x17141c), 0.0042); box(0.066, 0.138, 0.002, flat(0xffb27a), 0.005); box(0.03, 0.05, 0.003, flat(0xff4a10), -0.006);
  return G;
}
