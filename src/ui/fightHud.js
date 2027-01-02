import './fight.css';
import * as THREE from 'three';
import { studio } from '../render/art/portrait.js';
import { stamp } from '../render/drive/career.js';

// THE STREET FIGHT HUD (render/osm/streetFight.js): your health, the combo, the foes' health and daze bars over
// their heads, the lock-on corners, the CHAIN prompt, the PERFECT / PARRY / COUNTER call-outs and the crew's shouts,
// and the CUT-IN: a gash torn across the street with the real eyes of whoever is coming in behind it. It's all DOM over
// the canvas, so it stays crisp on phones. Nothing here ever lights up the whole screen: how hard a blow lands is told
// where it lands (render/art/comicFx.js).

const _v = new THREE.Vector3();
const CUT_EVERY = 12; // (s: a cut-in is an occasion)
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
      if (el.dataset.id !== m.def.id + m.role) {
        el.dataset.id = m.def.id + m.role;
        el.querySelector('b').textContent = m.def.name.split(' ').pop().toUpperCase();
        el.querySelector('small').textContent = m.role;
        el.querySelector('.key').textContent = i + 1;
        el.style.setProperty('--c', m.col);
      }
      const pic = m.faces?.calm || m.thumb; // (their own bust as soon as it is made: render/art/portrait.js)
      if (el.dataset.pic !== pic) { el.dataset.pic = pic; el.querySelector('.pic').style.backgroundImage = `url("${pic}")`; }
      el.classList.toggle('on', on); el.classList.toggle('down', m.down); el.classList.toggle('wait', !m.ch);
      el.querySelector('.hp i').style.width = `${Math.round((on ? v.fight.hp : m.hp))}%`;
      el.querySelector('.cd').style.transform = `scaleY(${on ? 0 : Math.min(1, (W.swapCd || 0) / 1.2)})`;
    });
  }

  frame() {
    const v = this.app.earthView, F = v?.fight, on = this.app.mode === 'earth' && v.walk.active;
    const sim = this.app.mode === 'ship' ? this.app.shipView?.simFight : null;
    if (sim) { this.simFrame(sim); return; }
    if (this.wasSim) { this.wasSim = false; this.$('.fh-combo').style.display = 'none'; for (const n of this.nums.splice(0)) n.el.remove(); }
    const I = on ? F.info : null;
    const sq = on && (!!I || (v.walk.swapCd || 0) > 0 || !!v.walk.relay || !!v.walk.squad?.some((m) => m.hp < 100)); // (relay: a mission with a squad. They are out there, so how they are is always to be seen)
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
    this.comboOf(I.combo, v.walk.sword);
    // the foes
    const few = v.mission && (innerWidth < 600 || innerHeight <= 520); // (a phone on a mission: nothing over those far off that you have not touched)
    this.barsOf(I.bars, v.camera, few ? v.walk.ctrl.pos : null);
    const cam = v.camera;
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

  // the run of blows, and where you are in the sword's chain: four cuts and the finisher
  comboOf(n, SW) {
    const C = this.$('.fh-combo'); C.style.display = n > 1 ? '' : 'none';
    const st = SW && SW.comboGap < 0.9 ? SW.combo : 0, L = SW?.moves.ground.length || 5;
    C.querySelectorAll('.fh-steps i').forEach((p, i) => { p.style.display = i < 4 && i >= L - 1 ? 'none' : ''; p.classList.toggle('on', i < 4 ? i < Math.min(st, L - 1) : st >= L); });
    if (n !== this.lastCombo) { this.lastCombo = n; C.querySelector('b').textContent = n; C.classList.remove('pop'); void C.offsetWidth; C.classList.add('pop'); }
  }
  // health over the heads of those in the list. few: where you stand, if only the near ones are to have it
  barsOf(list, cam, few = null) {
    while (this.bars.length < list.length) {
      const b = document.createElement('div'); b.className = 'fh-bar';
      b.innerHTML = '<i class="h"><i></i></i><i class="d"><i></i></i><em>DAZED</em>';
      this.$('.fh-bars').appendChild(b); this.bars.push(b);
    }
    this.bars.forEach((b, i) => {
      const B = list[i];
      if (!B) { b.style.display = 'none'; return; }
      const s = this.screen(_v.copy(B.th.pos).setY(B.th.pos.y + B.th.height + 0.35), cam);
      if (!s.on || (few && !B.lock && !B.dazed && B.hp > 0.995 && B.th.pos.distanceTo(few) > 12)) { b.style.display = 'none'; return; }
      b.style.display = '';
      b.style.transform = `translate(${s.x}px, ${s.y}px)`;
      b.classList.toggle('lock', !!B.lock); b.classList.toggle('dazed', !!B.dazed); b.classList.toggle('heavy', !!B.heavy);
      b.querySelector('.h i').style.width = `${Math.round(B.hp * 100)}%`;
      b.querySelector('.d i').style.width = `${Math.round(B.daze * 100)}%`;
    });
  }
  // the training sim (render/shipView.js simFight): the same numbers, bars and count over its targets
  simFrame(S) {
    this.wasSim = true; this.root.classList.add('on'); this.root.classList.remove('fighting');
    for (const s of ['.fh-me', '.fh-squad', '.fh-lock-ret']) this.$(s).style.display = 'none';
    this.$('.fh-chain').classList.remove('on'); this.$('.fh-assist').classList.remove('on');
    for (const e of S.events.splice(0)) this.event(e, S.camera);
    this.updateNums(S.camera); this.comboOf(S.combo, S.sword); this.barsOf(S.bars, S.camera);
  }

  // ---------------- the comic beats
  callout(text, cls = '', sub = '') {
    const el = document.createElement('div');
    el.className = `fh-call ${cls}`;
    el.innerHTML = `<b>${esc(text)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}`;
    this.root.appendChild(el);
    setTimeout(() => el.remove(), 1300);
  }
  // the cut-in: the gash for half a second, the name and the line a little longer. At most one in twelve seconds; the
  // rest of the time the name alone. Any press sends it away
  cutin(m, head, who, line, role = '', cast = null) {
    const now = performance.now() / 1000, full = now - (this.cutAt ?? -99) > CUT_EVERY, eyes = m?.eyes || null;
    this.root.querySelectorAll('.fc-gash, .fc-who').forEach((x) => x.remove());
    const els = [];
    const add = (cls, html, ms) => { const el = document.createElement('div'); el.className = cls; el.innerHTML = html; this.root.appendChild(el); els.push(el); setTimeout(() => el.remove(), ms); return el; };
    if (full) {
      this.cutAt = now;
      const e = add('fc-gash', `<i class="a"></i><i class="b"></i><i class="e${eyes ? '' : ' cast'}"></i>`, 530).querySelector('.e');
      if (eyes) e.style.backgroundImage = `url("${eyes}")`;
      else studio[cast ? 'speaker' : 'face'](cast || m, 'sharp').then((u) => { e.style.backgroundImage = `url("${u}")`; }).catch(() => {});
    }
    add('fc-who', `<small>${esc(head)}${role ? ` · ${esc(role)}` : ''}</small><b>${esc(who)}</b>${line ? `<em>${esc(line)}</em>` : ''}`, 1150);
    const off = () => { for (const el of els) el.remove(); removeEventListener('keydown', off); removeEventListener('pointerdown', off); };
    setTimeout(() => { addEventListener('keydown', off); addEventListener('pointerdown', off); }, 200); // (not the press that called it)
    setTimeout(off, 1200);
  }

  event(e, cam) {
    switch (e.kind) {
      case 'perfect': this.callout('PERFECT', 'blue', 'dodge · counter ready'); break;
      case 'parry': this.callout('PARRY', 'gold', e.assist ? 'swap now: perfect assist' : ''); break;
      case 'swap': {
        const m = e.m;
        if (e.fight && e.perfect) this.cutin(m, 'PERFECT ASSIST', m.def.name, m.assist, m.role);
        else this.callout(m.def.name.toUpperCase(), 'swap', m.role);
        break;
      }
      case 'squadwait': this.callout(e.name.toUpperCase(), 'swap', 'on the way…'); break;
      case 'counter': this.callout('COUNTER', 'blue'); break;
      case 'chrono': this.callout('CHRONO COUNTER', 'blue', 'stopped in time'); break;
      case 'guardbreak': this.callout('GUARD BREAK', 'red', 'red glint: dodge it'); break;
      case 'dazed': this.callout('BREAK', 'gold', 'stunned · attack for the chain'); break;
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
      case 'final': {
        const m = this.app.earthView.walk.member;
        if (m) this.cutin(m, 'K.O.', m.def.name, '', m.role); else this.callout('K.O.', 'ko');
        break;
      }
      case 'banner': this.callout(e.text, 'banner', e.sub); break;
      case 'stamp': stamp(e.text, e.sub, '#ff5a1f'); break;
      case 'ko': stamp('KNOCKED OUT', e.fine ? `they went through your pockets · −${e.fine}` : 'get up', '#e8343f'); break;
      case 'chain': this.cutin(e.m, 'CHAIN ATTACK', e.who, e.line, e.role, e.cast); break;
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
