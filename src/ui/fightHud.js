import * as THREE from 'three';
import { stamp } from '../render/drive/career.js';

// THE STREET FIGHT HUD (render/osm/streetFight.js): your health, the combo, the foes' health and daze bars over
// their heads, the lock-on diamond, the CHAIN prompt with a contact's cut-in, and the comic beats: colour flashes,
// halftone bursts, PERFECT / PARRY / COUNTER call-outs and the crew's shouts. It's all DOM over the canvas, so it
// stays crisp on phones.

const _v = new THREE.Vector3();
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class FightHud {
  constructor(app) {
    this.app = app;
    const el = (this.root = document.createElement('div'));
    el.className = 'fight-hud';
    el.innerHTML = `
      <div class="fh-me"><span>HP</span><div class="fh-hp"><i></i></div><em></em></div>
      <div class="fh-squad"></div>
      <div class="fh-assist"><b>ASSIST</b><small>SWAP NOW · 1 2 3</small></div>
      <div class="fh-combo"><b></b><small>HITS</small><div class="fh-steps"><i></i><i></i><i></i><i></i><i class="fin"></i></div></div>
      <div class="fh-bars"></div>
      <div class="fh-lock-ret"></div>
      <button class="fh-lock" type="button">◇ LOCK</button>
      <div class="fh-chain"><i></i><b>CHAIN</b><small>ATTACK NOW</small></div>
      <div class="fh-flash"></div>
      <div class="fh-hurt"></div>`;
    document.body.appendChild(el);
    this.$ = (c) => el.querySelector(c);
    this.bars = [];
    this.shouts = [];
    this.nums = [];
    this.slots = [];
    this.$('.fh-lock').addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      const v = this.app.earthView;
      if (v.walk.ctrl) v.fight.toggleLock(v.walk.ctrl);
    });
  }

  screen(p, camera) {
    _v.copy(p).project(camera);
    return { x: (_v.x + 1) / 2 * innerWidth, y: (1 - _v.y) / 2 * innerHeight, on: _v.z < 1 && _v.z > -1 };
  }

  // the squad: a portrait per member (number key, name, role, health, cooldown); tap one to switch
  squad(v, show) {
    const W = v.walk, Q = W.squad || [], box = this.$('.fh-squad');
    box.style.display = show && Q.length > 1 ? '' : 'none';
    if (!show) return;
    while (this.slots.length < Q.length) {
      const i = this.slots.length, el = document.createElement('button');
      el.type = 'button'; el.className = 'fh-mem';
      el.innerHTML = '<i class="pic"></i><b></b><small></small><em class="key"></em><div class="hp"><i></i></div><div class="cd"></div>';
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); W.swapTo(i, v.fight); });
      box.appendChild(el); this.slots.push(el);
    }
    Q.forEach((m, i) => {
      const el = this.slots[i], on = i === W.cur;
      if (el.dataset.id !== m.def.id) {
        el.dataset.id = m.def.id;
        el.querySelector('.pic').style.backgroundImage = `url("${m.thumb}")`;
        el.querySelector('b').textContent = m.def.name.split(' ').pop().toUpperCase();
        el.querySelector('small').textContent = m.role;
        el.querySelector('.key').textContent = i + 1;
        el.style.setProperty('--c', m.col);
      }
      el.classList.toggle('on', on); el.classList.toggle('down', m.down); el.classList.toggle('wait', !m.ch);
      el.querySelector('.hp i').style.width = `${Math.round((on ? v.fight.hp : m.hp))}%`;
      el.querySelector('.cd').style.transform = `scaleY(${on ? 0 : Math.min(1, (W.swapCd || 0) / 1.2)})`;
    });
  }

  frame() {
    const v = this.app.earthView, F = v?.fight, on = this.app.mode === 'earth' && v.walk.active;
    const I = on ? F.info : null;
    const sq = on && (!!I || (v.walk.swapCd || 0) > 0 || !!v.walk.squad?.some((m) => m.hp < 100));
    if (v) this.squad(v, sq);
    this.$('.fh-assist').classList.toggle('on', !!I?.assist);
    this.$('.fh-me').style.display = I ? '' : 'none';
    this.root.classList.toggle('on', !!I || sq);
    this.root.classList.toggle('fighting', !!I?.fighting);
    if (F) for (const e of F.events.splice(0)) if (on) this.event(e, v.camera);
    if (on) { this.updateShouts(v.camera); this.updateNums(v.camera); }
    if (!I) { for (const b of this.bars) b.style.display = 'none'; this.$('.fh-lock-ret').style.display = 'none'; this.$('.fh-chain').classList.remove('on'); return; }
    // you
    this.$('.fh-hp i').style.width = `${Math.round(I.hp * 100)}%`;
    this.$('.fh-me').classList.toggle('low', I.hp < 0.3);
    this.$('.fh-me em').textContent = I.counter ? 'COUNTER READY' : I.crew ? I.crew.toUpperCase() : '';
    this.$('.fh-me em').classList.toggle('ctr', I.counter);
    // the combo
    const C = this.$('.fh-combo');
    C.style.display = I.combo > 1 ? '' : 'none';
    // where you are in the sword's chain: four cuts and the finisher
    const SW = v.walk.sword, st = SW && SW.comboGap < 0.9 ? SW.combo : 0, L = SW?.moves.ground.length || 5;
    C.querySelectorAll('.fh-steps i').forEach((p, i) => { p.style.display = i < 4 && i >= L - 1 ? 'none' : ''; p.classList.toggle('on', i < 4 ? i < Math.min(st, L - 1) : st >= L); });
    if (I.combo !== this.lastCombo) { this.lastCombo = I.combo; C.querySelector('b').textContent = I.combo; C.classList.remove('pop'); void C.offsetWidth; C.classList.add('pop'); }
    // the foes
    const cam = v.camera;
    while (this.bars.length < I.bars.length) {
      const b = document.createElement('div'); b.className = 'fh-bar';
      b.innerHTML = '<i class="h"><i></i></i><i class="d"><i></i></i><em>DAZED</em>';
      this.$('.fh-bars').appendChild(b); this.bars.push(b);
    }
    this.bars.forEach((b, i) => {
      const B = I.bars[i];
      if (!B) { b.style.display = 'none'; return; }
      const s = this.screen(_v.copy(B.th.pos).setY(B.th.pos.y + B.th.height + 0.35), cam);
      if (!s.on) { b.style.display = 'none'; return; }
      b.style.display = '';
      b.style.transform = `translate(${s.x}px, ${s.y}px)`;
      b.classList.toggle('lock', B.lock); b.classList.toggle('dazed', B.dazed); b.classList.toggle('heavy', B.heavy);
      b.querySelector('.h i').style.width = `${Math.round(B.hp * 100)}%`;
      b.querySelector('.d i').style.width = `${Math.round(B.daze * 100)}%`;
    });
    // the lock-on diamond on the chest
    const R = this.$('.fh-lock-ret');
    if (I.lock) {
      const s = this.screen(_v.copy(I.lock.pos).setY(I.lock.pos.y + I.lock.height * 0.62), cam);
      R.style.display = s.on ? '' : 'none';
      R.style.transform = `translate(${s.x}px, ${s.y}px) rotate(45deg)`;
    } else R.style.display = 'none';
    this.$('.fh-lock').classList.toggle('on', !!I.lock);
    // the chain prompt and its draining ring
    const ch = this.$('.fh-chain');
    ch.classList.toggle('on', I.chain > 0);
    if (I.chain > 0) ch.style.setProperty('--k', I.chain.toFixed(3));
  }

  // ---------------- the comic beats
  flash(col, a = 0.3, ms = 240) {
    const f = this.$('.fh-flash');
    f.style.background = col; f.style.transition = 'none'; f.style.opacity = a;
    void f.offsetWidth;
    f.style.transition = `opacity ${ms}ms ease-out`; f.style.opacity = 0;
  }
  callout(text, cls = '', sub = '') {
    const el = document.createElement('div');
    el.className = `fh-call ${cls}`;
    el.innerHTML = `<b>${esc(text)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}`;
    this.root.appendChild(el);
    setTimeout(() => el.remove(), 1300);
  }
  // a cut-in: a face (a portrait, or an emoji) and a line slide across, on a halftone burst
  cutin(col, img, face, head, who, line, role = '') {
    const el = document.createElement('div');
    el.className = 'fh-cutin';
    el.style.setProperty('--c', col);
    el.innerHTML = `<span class="${img ? 'pic' : ''}"${img ? ` style="background-image:url('${esc(img)}')"` : ''}>${img ? '' : esc(face)}</span><div><small>${esc(head)}${role ? ` · ${esc(role)}` : ''}</small><b>${esc(who)}</b><em>${esc(line)}</em></div>`;
    this.root.appendChild(el);
    this.burst(col);
    setTimeout(() => el.remove(), 1400);
  }
  burst(col) {
    const el = document.createElement('div');
    el.className = 'fh-burst';
    el.style.setProperty('--c', col);
    this.root.appendChild(el);
    setTimeout(() => el.remove(), 800);
  }

  event(e, cam) {
    switch (e.kind) {
      case 'flash': this.flash(e.col, Math.min(0.5, e.a)); break;
      case 'perfect': this.flash('#7fd4ff', 0.35, 420); this.callout('PERFECT', 'blue', 'dodge · counter ready'); this.burst('#7fd4ff'); break;
      case 'parry': this.flash('#ffe08a', 0.3); this.callout('PARRY', 'gold', e.assist ? 'swap now: perfect assist' : ''); break;
      case 'swap': {
        const m = e.m;
        if (e.fight) { this.cutin(m.col, m.thumb, '', e.perfect ? 'PERFECT ASSIST' : 'ASSIST', m.def.name, m.assist, m.role); if (e.perfect) this.flash(m.col, 0.4, 500); }
        else this.callout(m.def.name.toUpperCase(), 'swap', m.role);
        break;
      }
      case 'squadwait': this.callout(e.name.toUpperCase(), 'swap', 'on the way…'); break;
      case 'counter': this.callout('COUNTER', 'blue'); this.flash('#ffffff', 0.25); break;
      case 'guardbreak': this.callout('GUARD BREAK', 'red', 'red glint: dodge it'); break;
      case 'dazed': this.callout('BREAK', 'gold', 'stunned · attack for the chain'); this.burst('#ffd23f'); this.flash('#ffd23f', 0.22, 260); break;
      case 'dmg': {
        // the damage number: pops out of the body, drifts up and to the side
        const el = document.createElement('div');
        el.className = `fh-dmg ${e.tone}`;
        el.textContent = e.n;
        this.root.appendChild(el);
        this.nums.push({ el, th: e.th, t: performance.now(), dx: (Math.random() - 0.5) * 50, y0: e.th.pos.y + e.th.height * 0.8 });
        if (this.nums.length > 24) this.nums.shift().el.remove();
        break;
      }
      case 'hurt': { const h = this.$('.fh-hurt'); h.style.transition = 'none'; h.style.opacity = 0.35 + e.k * 0.5; void h.offsetWidth; h.style.transition = 'opacity 0.6s'; h.style.opacity = 0; break; }
      case 'burst': this.burst(e.col); this.flash(e.col, 0.35, 300); break;
      case 'final': this.flash('#ffffff', 0.55, 600); this.burst(e.col); this.callout('K.O.', 'ko'); break;
      case 'banner': this.callout(e.text, 'banner', e.sub); break;
      case 'stamp': stamp(e.text, e.sub, '#ffd23f'); break;
      case 'ko': stamp('KNOCKED OUT', e.fine ? `they went through your pockets · −${e.fine}` : 'get up', '#e8343f'); this.flash('#e8343f', 0.5, 900); break;
      case 'chain': this.cutin(e.tone, e.img, e.face, 'CHAIN ATTACK', e.who, e.line, e.role); break;
      case 'shout': {
        const el = document.createElement('div');
        el.className = 'fh-shout';
        el.textContent = e.text;
        this.root.appendChild(el);
        this.shouts.push({ el, th: e.th, t: performance.now() });
        break;
      }
    }
  }
  updateNums(cam) {
    const now = performance.now();
    this.nums = this.nums.filter((n) => {
      const k = (now - n.t) / 800;
      if (k >= 1) { n.el.remove(); return false; }
      const p = this.screen(_v.set(n.th.pos.x, n.y0, n.th.pos.z), cam);
      n.el.style.display = p.on ? '' : 'none';
      n.el.style.transform = `translate(${p.x + n.dx * k}px, ${p.y - 46 * Math.sqrt(k)}px) translate(-50%, -50%) scale(${k < 0.08 ? 1.6 - k * 7.5 : 1})`;
      n.el.style.opacity = k < 0.7 ? 1 : (1 - k) / 0.3;
      return true;
    });
  }
  updateShouts(cam) {
    const now = performance.now();
    this.shouts = this.shouts.filter((s) => {
      if (now - s.t > 2400) { s.el.remove(); return false; }
      const p = this.screen(_v.copy(s.th.pos).setY(s.th.pos.y + s.th.height + 0.7), cam);
      s.el.style.display = p.on ? '' : 'none';
      s.el.style.transform = `translate(${p.x}px, ${p.y}px)`;
      return true;
    });
  }
}
