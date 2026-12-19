// PHOTO MODE. The world freezes mid-moment (cars, people, rain, your character mid-stride); a free camera orbits
// the spot you were at. The panel has the field of view, roll, time of day, a filter, the ink outline, the vignette,
// a frame (cinema bars, a postcard, or a ZZZ-style location tag), and a toggle to hide yourself. The shutter
// saves a PNG of the frame as drawn, with the frame and caption burned in.
//
//   photo.open(app) / photo.close()      photo.active
//   photo.camera(view)                   per frame, after the world update: places the photo camera
//   photo.post(grade, ink)               per frame: the filter and outline settings into the post passes
//   photo.capture(canvas)                per frame, right after drawing: takes the shot if the shutter was pressed
import * as THREE from 'three';
import { PHOTO_POSES, FACES, photoPose } from '../render/chars/photoPoses.js';

const FILTERS = [['ZZZ', 0], ['MANGA', 1], ['FILM', 2], ['NEON', 3], ['NOIR', 4], ['OFF', 5]];
const FRAMES = ['none', 'cinema', 'postcard', 'tag'];

class PhotoMode {
  constructor() { this.active = false; this.el = null; }

  open(app) {
    if (this.active) return;
    const E = app.earthView, cam = E.camera;
    this.app = app;
    // orbit the player (or the car) from where the game camera is now
    const tgt = (E.drive.active && E.drive.car ? E.drive.car.group.position : E.walk.active && E.walk.ctrl ? E.walk.ctrl.pos : E.pos).clone();
    tgt.y += E.drive.active ? 1.0 : E.walk.active ? 1.1 : 0;
    const off = cam.position.clone().sub(tgt);
    this.s = {
      tgt, dist: Math.max(1.5, off.length()), yaw: Math.atan2(off.x, off.z), pitch: Math.asin(THREE.MathUtils.clamp(off.y / off.length(), -0.99, 0.99)),
      roll: 0, fov: cam.fov, fov0: cam.fov, filter: 0, ink: 1, vig: 1, frame: 'none', hideMe: false,
      hour: null, pan: new THREE.Vector3(), pose: null, face: 0,
    };
    this.active = true;
    document.body.classList.add('photo-mode', 'photo-on');
    this.build();
  }

  close() {
    if (!this.active) return;
    const E = this.app.earthView;
    this.active = false;
    E.camera.fov = this.s.fov0; E.camera.up.set(0, 1, 0); E.camera.updateProjectionMatrix();
    E.hourOverride = null; E.skyAcc = 99;
    this.me(false);
    this.unpose();
    document.body.classList.remove('photo-mode', 'photo-on');
    this.el?.remove(); this.el = null;
    removeEventListener('keydown', this.onKey);
    this.app.input.sample?.(0); // drop any drag the game input collected meanwhile
  }

  me(hide) {
    const E = this.app.earthView;
    if (E.walk.ch) E.walk.ch.root.visible = !hide;
    if (E.drive.car) E.drive.car.group.visible = !hide;
  }

  build() {
    const el = (this.el = document.createElement('div'));
    el.className = 'photo-ui';
    const S = this.s;
    const slider = (k, label, min, max, step, v) => `<label><span>${label}</span><input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${v}"></label>`;
    const h0 = parseInt(this.app.earthView.info.local, 10) || 12;
    el.innerHTML = `
      <div class="pf pf-cinema"></div><div class="pf pf-postcard"><em></em></div><div class="pf pf-tag"><b></b><i></i></div>
      <div class="photo-panel">
        <div class="pp-h">PHOTO MODE <button class="pp-x" data-a="close" title="Close (Esc)">✕</button></div>
        ${slider('fov', 'FIELD OF VIEW', 15, 100, 1, S.fov)}
        ${slider('roll', 'ROLL', -30, 30, 1, 0)}
        ${slider('hour', 'TIME OF DAY', 0, 23.75, 0.25, h0)}
        ${slider('ink', 'OUTLINE', 0, 1.5, 0.05, 1)}
        ${slider('vig', 'VIGNETTE', 0, 2, 0.05, 1)}
        <div class="pp-row"><span>FILTER</span>${FILTERS.map(([n, i]) => `<button class="btn sm ${i === 0 ? '' : 'ghost'}" data-a="filter" data-v="${i}">${n}</button>`).join('')}</div>
        <div class="pp-row"><span>FRAME</span>${FRAMES.map((f) => `<button class="btn sm ${f === 'none' ? '' : 'ghost'}" data-a="frame" data-v="${f}">${f.toUpperCase()}</button>`).join('')}</div>
        ${this.app.earthView.walk.active && this.app.earthView.walk.ch ? `<div class="pp-row"><span>POSE</span><button class="btn sm" data-a="pose" data-v="">AS IS</button>${Object.entries(PHOTO_POSES).map(([k, p]) => `<button class="btn sm ghost" data-a="pose" data-v="${k}">${p.name}</button>`).join('')}</div>
        <div class="pp-row"><span>FACE</span>${FACES.map(([n], i) => `<button class="btn sm ${i ? 'ghost' : ''}" data-a="face" data-v="${i}">${n}</button>`).join('')}</div>` : ''}
        <div class="pp-row"><button class="btn sm ghost" data-a="me">HIDE ME</button><button class="btn sm ghost" data-a="ui">HIDE PANEL (H)</button></div>
        <p class="pp-note">Drag to orbit · wheel or pinch to zoom · right-drag or two fingers to pan</p>
      </div>
      <button class="pp-show" data-a="ui" title="Show the panel (H)">☰</button>
      <button class="photo-shutter" data-a="shoot" title="Take the photo (Space)"></button>`;
    document.body.appendChild(el);
    this.caption();
    el.addEventListener('input', (e) => {
      const k = e.target.dataset.k; if (!k) return;
      const v = +e.target.value;
      if (k === 'hour') { S.hour = v; this.app.earthView.hourOverride = v; this.app.earthView.skyAcc = 99; this.caption(); } else S[k] = v;
    });
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      const a = b.dataset.a;
      if (a === 'close') this.close();
      else if (a === 'shoot') this.shoot = true;
      else if (a === 'me') { S.hideMe = !S.hideMe; this.me(S.hideMe); b.classList.toggle('ghost', !S.hideMe); }
      else if (a === 'ui') el.classList.toggle('bare');
      else if (a === 'filter' || a === 'frame' || a === 'pose' || a === 'face') {
        S[a] = a === 'filter' || a === 'face' ? +b.dataset.v : b.dataset.v || null;
        if (a === 'pose' || a === 'face') this.repose();
        b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('ghost', x !== b));
        el.dataset.frame = S.frame;
      }
    });
    // the orbit: drag (mouse or one finger), zoom (wheel or pinch), pan (right/middle drag or two fingers)
    const pts = new Map();
    let pinch = 0;
    const cv = this.cv || document.querySelector('canvas');
    const down = (e) => { if (e.target !== cv) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button }); pinch = 0; };
    const move = (e) => {
      const p = pts.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (pts.size === 2) {
        const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch) S.dist = THREE.MathUtils.clamp(S.dist * (pinch / d), 0.6, 400);
        pinch = d;
        this.panBy(dx * 0.5, dy * 0.5);
      } else if (p.b === 2 || p.b === 1) this.panBy(dx, dy);
      else { S.yaw -= dx * 0.006; S.pitch = THREE.MathUtils.clamp(S.pitch + dy * 0.005, -1.4, 1.5); }
    };
    const up = (e) => { pts.delete(e.pointerId); pinch = 0; };
    const wheel = (e) => { if (e.target !== cv) return; S.dist = THREE.MathUtils.clamp(S.dist * Math.exp(e.deltaY * 0.001), 0.6, 400); };
    const menu = (e) => { if (e.target === cv) e.preventDefault(); };
    addEventListener('pointerdown', down, true); addEventListener('pointermove', move, true); addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
    addEventListener('wheel', wheel, { passive: true }); addEventListener('contextmenu', menu);
    this.onKey = (e) => {
      if (e.code === 'Escape') this.close();
      else if (e.code === 'Space') { e.preventDefault(); this.shoot = true; }
      else if (e.code === 'KeyH') el.classList.toggle('bare');
    };
    addEventListener('keydown', this.onKey);
    const off = () => { removeEventListener('pointerdown', down, true); removeEventListener('pointermove', move, true); removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true); removeEventListener('wheel', wheel); removeEventListener('contextmenu', menu); };
    const rm = el.remove.bind(el); el.remove = () => { off(); rm(); };
  }

  // the pose and face, as an onPose hook laid over whatever the character was doing (re-hooked if the game swaps it)
  repose() {
    const ch = this.app.earthView.walk.ch, S = this.s;
    this.unpose();
    if (!ch || (!S.pose && !S.face)) return;
    this.poseCh = ch; this.prevPose = ch.onPose;
    this.poseFn = photoPose(ch, S.pose, FACES[S.face][1], this.prevPose);
    ch.onPose = this.poseFn;
  }
  unpose() {
    if (!this.poseFn) return;
    this.poseFn.restore();
    if (this.poseCh.onPose === this.poseFn) this.poseCh.onPose = this.prevPose;
    this.poseFn = this.poseCh = null;
  }

  panBy(dx, dy) {
    const S = this.s, k = S.dist * 0.0016;
    const right = new THREE.Vector3(Math.cos(S.yaw), 0, -Math.sin(S.yaw));
    S.pan.addScaledVector(right, -dx * k);
    S.pan.y += dy * k;
  }

  // the place and time, for the frames' captions
  caption() {
    const E = this.app.earthView, el = this.el; if (!el) return;
    const region = E.life?.wardrobe?.region;
    const city = { tokyo: 'TOKYO', nyc: 'NEW YORK', london: 'LONDON', paris: 'PARIS' }[region] || `${E.info.lat.toFixed(3)}°, ${E.info.lon.toFixed(3)}°`;
    const hh = this.s.hour != null ? this.s.hour : parseFloat(E.info.local) || 12;
    const time = this.s.hour != null ? `${String(Math.floor(hh)).padStart(2, '0')}:${String(Math.round((hh % 1) * 60)).padStart(2, '0')}` : (E.info.local || '').slice(0, 5);
    const d = new Date(), date = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
    this.cap = { city, time, date, wx: E.info.wx ? `${Math.round(E.info.wx.temp)}°C ${E.info.wx.text || ''}`.trim() : '' };
    el.querySelector('.pf-postcard em').textContent = `${city} · ${date} · ${time}`;
    el.querySelector('.pf-tag b').textContent = city;
    el.querySelector('.pf-tag i').textContent = `${time} · ${this.cap.wx}`;
  }

  camera(view) {
    if (!this.active) return;
    const S = this.s, cam = view.camera;
    if (S.hideMe) this.me(true); // the walk controller sets your visibility every frame; hide again after it
    if (this.poseFn && this.poseCh.onPose !== this.poseFn) { this.prevPose = this.poseCh.onPose; this.repose(); }
    const c = S.tgt.clone().add(S.pan);
    cam.position.set(c.x + S.dist * Math.cos(S.pitch) * Math.sin(S.yaw), c.y + S.dist * Math.sin(S.pitch), c.z + S.dist * Math.cos(S.pitch) * Math.cos(S.yaw));
    cam.up.set(0, 1, 0);
    cam.lookAt(c);
    cam.rotateZ(S.roll * Math.PI / 180);
    if (cam.fov !== S.fov) { cam.fov = S.fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  }

  post(grade, ink) {
    if (!grade) return;
    const on = this.active;
    grade.uniforms.uFilter.value = on ? this.s.filter : 0;
    grade.uniforms.uVig.value = on ? this.s.vig : 1;
    if (on) { grade.uniforms.uAmt.value = Math.max(grade.uniforms.uAmt.value, this.s.filter === 5 ? 0 : 1); ink.uniforms.uAmt.value *= this.s.ink; }
  }

  // right after the frame is drawn (the drawing buffer is still intact): burn in the frame and save a PNG
  capture(canvas) {
    if (!this.active || !this.shoot) return;
    this.shoot = false;
    const W = canvas.width, H = canvas.height, out = document.createElement('canvas');
    const F = this.s.frame, pad = F === 'postcard' ? Math.round(W * 0.035) : 0, foot = F === 'postcard' ? Math.round(W * 0.07) : 0;
    out.width = W + pad * 2; out.height = H + pad + Math.max(pad, foot);
    const g = out.getContext('2d');
    if (F === 'postcard') { g.fillStyle = '#f4efe6'; g.fillRect(0, 0, out.width, out.height); }
    g.drawImage(canvas, pad, pad);
    const u = W / 1000;
    if (F === 'cinema') { const bar = Math.max(0, (H - W / 2.39) / 2); g.fillStyle = '#000'; g.fillRect(0, 0, W, bar); g.fillRect(0, H - bar, W, bar); }
    if (F === 'postcard') {
      g.fillStyle = '#2a2622'; g.font = `600 ${Math.round(26 * u)}px "Courier New", monospace`; g.textBaseline = 'middle';
      g.fillText(`${this.cap.city} · ${this.cap.date} · ${this.cap.time}`, pad, H + pad + foot / 2);
      g.textAlign = 'right'; g.fillText('THE OPEN SPACE', out.width - pad, H + pad + foot / 2);
    }
    if (F === 'tag') {
      // a slanted yellow-and-black location tag, bottom left
      const x = 40 * u, y = H - 150 * u;
      g.save(); g.translate(x, y); g.transform(1, 0, -0.2, 1, 0, 0);
      g.font = `900 italic ${Math.round(64 * u)}px system-ui, sans-serif`;
      const tw = g.measureText(this.cap.city).width;
      g.fillStyle = '#111'; g.fillRect(0, 0, tw + 70 * u, 86 * u);
      g.fillStyle = '#f5d21f'; g.fillRect(0, 86 * u, tw + 70 * u, 34 * u); g.fillRect(-14 * u, 0, 8 * u, 120 * u);
      g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(this.cap.city, 30 * u, 45 * u);
      g.fillStyle = '#111'; g.font = `700 ${Math.round(20 * u)}px "Courier New", monospace`; g.fillText(`${this.cap.time} · ${this.cap.wx}`.toUpperCase(), 30 * u, 104 * u);
      g.restore();
    }
    out.toBlob((b) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = `openspace-${this.cap.city.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }, 'image/png');
    // the shutter flash
    const f = document.createElement('div'); f.className = 'photo-flash'; document.body.appendChild(f); setTimeout(() => f.remove(), 500);
    this.lastShot = { w: out.width, h: out.height };
  }
}

export const photo = new PhotoMode();
