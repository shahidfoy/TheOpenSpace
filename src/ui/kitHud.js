import { artsOf } from '../data/temporalArts.js';
import { tick } from '../telegram.js';
import { KIT } from '../render/chars/bladeKit.js';

// The Daywalker kit's readout (see render/chars/bladeKit.js): the weapon in hand with its shells, and the three
// abilities with their cooldowns and charge. Shared by the training sim (character and mech) and the surface arena.
export class KitHud {
  // input: createInput's (its arts can be pressed on their chips) · pad: the thumb's own buttons, which then show their
  // charge themselves (on a touch screen there is no room for a second set of the same names)
  constructor(parent, input = null, pad = null) {
    this.pad = pad; this.$pad = pad ? { d: pad.querySelector('.dodge'), r: pad.querySelector('.heavy'), u: pad.querySelector('.arc'), w: pad.querySelector('.launch') } : {};
    const el = (this.el = document.createElement('div'));
    el.className = 'kit-hud'; el.hidden = true;
    el.innerHTML = `
      <div class="kit-chip kit-weapon"><kbd>R</kbd><b></b><span class="kit-shells">${'<i></i>'.repeat(KIT.mag)}</span></div>
      <div class="kit-chip kit-dash"><kbd>E</kbd><b>DASH</b><em></em></div>
      <div class="kit-chip kit-rage"><kbd>K</kbd><b>AWAKEN</b><em></em></div>
      <div class="kit-chip kit-ult"><kbd>Q</kbd><b>ULT</b><em></em></div>
      <div class="kit-arts"><div class="ka-en"><i></i><span></span></div>${'ZXV'.split('').map((k, i) => `<button type="button" class="ka" data-i="${i}"><kbd>${k}</kbd><b></b><em></em></button>`).join('')}</div>`;
    parent.appendChild(el);
    const q = (s) => el.querySelector(s);
    this.$weapon = q('.kit-weapon'); this.$wName = q('.kit-weapon b'); this.$shells = [...el.querySelectorAll('.kit-shells i')];
    this.$dash = q('.kit-dash'); this.$rage = q('.kit-rage'); this.$ult = q('.kit-ult');
    this.$arts = [...el.querySelectorAll('.ka')]; this.$en = q('.ka-en i'); this.$enN = q('.ka-en span');
    this.$arts.forEach((b, i) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); input?.art(i); if (e.pointerType === 'touch') tick(); }));
    this.last = {};
  }
  set(key, v, fn) { if (this.last[key] !== v) { this.last[key] = v; fn(v); } }
  // fill: 0..1 of the chip's bar; text: the small readout
  chip(key, $c, fill, text, state) {
    const $p = this.$pad[key];
    this.set(key + 'f', Math.round(fill * 50), () => { for (const e of [$c, $p]) e?.style.setProperty('--fill', `${Math.round(fill * 100)}%`); });
    this.set(key + 't', text, (t) => { $c.querySelector('em').textContent = t; });
    this.set(key + 's', state, (s) => { $c.dataset.state = s; if ($p) $p.dataset.state = s; });
  }
  arts(T) {
    this.set('ta', T?.S.cls.id || '', (id) => {
      this.el.classList.toggle('no-arts', !id);
      if (id) artsOf(id).forEach((a, i) => { this.$arts[i].querySelector('b').textContent = a.short; this.$arts[i].title = `${a.name}: ${a.text}`; });
    });
    if (!T) return;
    this.set('te', Math.round(T.energy), (n) => { this.$en.style.transform = `scaleX(${n / T.max})`; this.$enN.textContent = n; });
    T.arts.forEach((a, i) => {
      const cd = T.cd[a.id] || 0, on = T.on === a.id || (a.id === 'echo' && !!T.echo) || (a.id === 'counter' && T.window > 0);
      this.set(`t${i}f`, Math.round((1 - cd / a.cd) * 40), (v) => this.$arts[i].style.setProperty('--fill', `${v * 2.5}%`));
      this.set(`t${i}t`, on ? (T.echo && a.id === 'echo' ? `×${T.echo.n}` : 'ON') : cd > 0.05 ? cd.toFixed(cd < 9.95 ? 1 : 0) : String(a.cost), (v) => { this.$arts[i].querySelector('em').textContent = v; });
      this.set(`t${i}s`, on ? 'on' : cd > 0.05 ? 'cd' : T.energy < a.cost ? 'low' : 'ready', (v) => { this.$arts[i].dataset.state = v; });
      this.set(`t${i}d`, T.denied?.id === a.id && performance.now() - T.denied.t < 250, (v) => this.$arts[i].classList.toggle('no', v));
    });
  }
  // T: the character's temporal arts (chars/temporal.js); a mech has none
  update(K, T = null) {
    if (!K) { if (!this.el.hidden) { this.el.hidden = true; this.pad?.classList.remove('charged'); } return; }
    if (this.el.hidden) { this.el.hidden = false; this.pad?.classList.add('charged'); }
    const c = K.cls;
    this.set('w', `${K.weapon} ${c?.id}`, () => {
      const gun = K.weapon === 'gun';
      this.$wName.textContent = gun ? c?.gun.name || 'PISTOL' : c?.blade.name || 'SWORD'; this.$weapon.dataset.w = K.weapon;
      this.$shells.forEach((s, i) => { s.style.display = i < K.K.mag ? '' : 'none'; });
    });
    this.arts(T);
    const D = this.$pad.d, W = this.$pad.w;
    if (this.pad) { this.set('pr', K.canRage() || !!K.stance, (v) => this.$pad.r.classList.toggle('use', v)); this.set('pu', K.canUlt() || K.aiming, (v) => this.$pad.u.classList.toggle('use', v)); }
    if (D) this.set('pd', K.dashes, (n) => { D.dataset.n = '●'.repeat(n) + '○'.repeat(KIT.dashN - n); });
    if (W) this.set('pw', K.weapon !== 'gun' ? (c?.blade.name || 'SWORD') : K.reload > 0 ? 'RELOAD' : `${K.ammo}/${K.K.mag}`, (t) => { W.dataset.n = t; });
    const shells = K.reload > 0 ? -1 : K.ammo;
    this.set('a', shells, (n) => {
      this.$weapon.classList.toggle('reload', n < 0);
      this.$shells.forEach((s, i) => s.classList.toggle('on', i < n));
    });
    const sec = (t) => (t > 0.05 ? `${t.toFixed(t < 9.95 ? 1 : 0)}s` : '');
    // dash: its charges, and the next one coming back
    const full = K.dashes >= KIT.dashN;
    this.chip('d', this.$dash, full ? 1 : 1 - K.dashCd / KIT.dashCd, '●'.repeat(K.dashes) + '○'.repeat(KIT.dashN - K.dashes) + (full ? '' : ' ' + sec(K.dashCd)), K.dashes > 0 ? 'ready' : 'cd');
    // awakening: the stance and its meter
    this.set('rn', !!K.breathes, (b) => { this.$rage.querySelector('b').textContent = b ? 'BREATH' : 'AWAKEN'; });
    if (K.breathes) this.chip('r', this.$rage, K.meter, K.meter < 0.995 ? `${Math.round(K.meter * 100)}%` : '', K.stance ? 'on' : K.meter >= KIT.breathMin ? 'ready' : 'cd');
    else this.chip('r', this.$rage, K.meter, K.stance ? (K.whirl ? 'WHIRL' : `${Math.round(K.meter * 100)}%`) : K.meter > 0.01 ? `${Math.round(K.meter * 100)}%` : '', K.stance ? 'on' : 'ready');
    this.chip('u', this.$ult, K.ult, K.aiming ? (K.breathes ? `MARK ${K.marks}/6` : 'CONFIRM') : K.ult >= 1 ? '' : `${Math.floor(K.ult * 100)}%`, K.ult >= 1 ? 'ready' : 'cd');
  }
}
