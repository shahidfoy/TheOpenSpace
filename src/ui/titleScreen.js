// THE START MENU: whoever you play, on the terrace over Eden's Garden with their back to you, looking at the Tree of Life.
// It is there before the game is: a still of the view (taken in the game) and the
// character's own picture over it are the first things the page shows, with the menu already working on top. Whatever
// is chosen while the game is still coming down is done the moment it can be. Then, on a machine with power to spare,
// the very same scene comes up live behind the still and the still goes (titleLive.js); on the rest it stays, with a
// little depth between the two pictures.
//
//   title.show()                  the picture and the menu, before anything else is loaded (boot.js)
//   title.progress(k, text)       how far the game is
//   title.open(app, { start })    the game is ready: the menu's entries do what they say from here on
//   title.update(dt)              per frame, after the world update
//   title.active · title.hold (nothing to draw behind it) · title.rest (nor anything to move)
//
// It pulls in nothing heavy: the game's own modules reach it through `app`.
import { linked } from '../sim/together.js';
import { firstPick } from './firstPick.js';
import { undecided } from '../render/chars/roster.js';
import { titleUrl, me, thumbUrl, upright, FRAME } from './scenes.js';
import { applyTokens } from './motion.js';
import './title.css';

const SAVE_KEY = 'openspace_save_v1';
const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const CHEV = '<svg class="gi" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 4h6.500l3 5.500 3-5.500H21l-9 16z"/></svg>';
// where EARTH DROP goes from here (the whole list is on Eden's bridge). [picture, name, what, kind, id of the drop]
const DROPS = [
  ['tokyo-tower', 'Tokyo', 'On foot, Shibuya', 'act', 'tokyo-walk'], ['shinjuku', 'Shinjuku', 'By motorbike', 'act', 'tokyo-moto'],
  ['nyc-street', 'New York', 'On foot, West Village', 'act', 'nyc-walk'], ['nyc-dumbo', 'Manhattan', 'In a yellow cab', 'act', 'nyc-drive'],
  ['paris-eiffel', 'Paris', 'On foot, Le Marais', 'act', 'paris-walk'], ['london-covent', 'London', 'On foot, Covent Garden', 'act', 'london-walk'],
  ['singapore', 'Singapore', 'Flying in', 'place', 'singapore'], ['golden-gate', 'San Francisco', 'By bicycle, over the bridge', 'act', 'sf-bike'],
];

class TitleScreen {
  constructor() { this.active = false; this.hold = this.rest = false; this.sel = 0; this.sub = null; this.want = null; this.k = 0; }

  // ---------------- before the game
  show() {
    if (this.el) return;
    applyTokens();
    const el = (this.el = document.getElementById('title') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'title' })));
    el.classList.add('title-screen');
    // (?notitle, and in development a drop straight to a place: the picture and the bar only, until the game is there)
    const q = new URLSearchParams(location.search);
    this.plain = q.has('notitle') || (import.meta.env.DEV && q.has('drop')); el.classList.toggle('plain', this.plain);
    this.active = true; this.saved = !!get(SAVE_KEY); this.t = 0;
    this.picture();
    this.items = [
      ['start', this.saved ? 'Continue' : 'Start', this.saved ? 'Back to where you were' : 'Your first day aboard Eden'],
      ['missions', 'Extraction missions', 'With your own squad, or up to three friends'],
      ['drop', 'Earth drop', 'Straight down to a city'],
      ['creator', 'Create a character', 'Face, hair, clothes and gear of your own'],
      ['settings', 'Settings', 'Graphics and sound'],
      ['credits', 'Credits', 'The maps and data behind it'],
    ];
    const ui = document.createElement('div');
    ui.className = 'ts-ui';
    ui.innerHTML = `<div class="ts-shade"></div>
      <h1 class="ts-logo"><img src="${import.meta.env.BASE_URL}logo/title.svg" alt="The Open Space" draggable="false"></h1>
      <nav class="ts-list">${this.items.map(([id, name, what], i) => `<button data-t="${id}" data-i="${i}" style="--i:${i}"><b>${name}</b><small>${what}</small></button>`).join('')}</nav>
      <section class="ts-panel" hidden><header><h2></h2><button class="ts-back" data-t="back">Back</button></header><div class="ts-body"></div></section>
      <div class="ts-load"><i id="boot-bar"></i><span id="boot-sub">Loading</span></div>
      <p class="ts-credit">Map data © OpenStreetMap contributors</p>`;
    el.appendChild(ui);
    document.body.classList.add('title-on');
    this.onKey = (e) => { this.usedAt = performance.now(); this.key(e); };
    this.onMove = (e) => { this.usedAt = performance.now(); if (e.pointerType !== 'touch') this.point(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1); const b = e.target.closest?.('.ts-list button'); if (b && !this.sub) this.pick(+b.dataset.i); };
    this.onClick = (e) => { const b = e.target.closest?.('button'); if (b && el.contains(b)) this.press(b); };
    this.onSize = () => { if (upright() !== this.tall) this.picture(); };
    addEventListener('keydown', this.onKey); addEventListener('resize', this.onSize);
    el.addEventListener('pointermove', this.onMove); el.addEventListener('click', this.onClick);
    this.pick(0);
    // (the page was opened by a link to the character creator, or to somebody's character: creator/link.js. As if that had been pressed)
    if (!this.plain && /[#?&](create\b|character=)/.test(location.search + location.hash)) { this.pick(this.items.findIndex(([id]) => id === 'creator')); this.run('creator', 'link'); }
    // (or by a friend's invite: sim/together.js)
    else if (!this.plain && linked(location.hash)) this.run('friends');
  }

  // the still and the character over it, in the shape of the screen (index.html has put the first ones up already)
  picture() {
    const el = this.el, tall = (this.tall = upright()), F = FRAME[tall ? 'tall' : 'wide'];
    let f = el.querySelector('.ts-still');
    if (!f) { f = document.createElement('div'); f.className = 'ts-still'; f.innerHTML = '<img id="boot-still" alt=""><img id="boot-me" alt="">'; el.prepend(f); }
    f.style.setProperty('--ar', F.ratio);
    const [a, m] = f.children;
    const s1 = titleUrl(tall), p = me(tall), s2 = p.like || this.near ? p.url : null;
    if (a.getAttribute('src') !== s1) a.src = s1;
    // (nobody there rather than somebody else: they come in with the live view, or once it is known that there will be none)
    if (s2 && m.getAttribute('src') !== s2) { m.classList.toggle('late', !!this.near && !p.like); m.src = s2; }
    const [x, y, w, h] = F.me;
    m.style.cssText = `left:${x * 100}%;top:${y * 100}%;width:${w * 100}%;height:${h * 100}%`;
  }

  progress(k, text) {
    this.k = k;
    const b = this.el?.querySelector('#boot-bar'), s = this.el?.querySelector('#boot-sub');
    if (b) b.style.transform = `scaleX(${k})`;
    if (s && text) s.textContent = text;
  }
  fail(e) { this.el?.classList.add('failed'); this.progress(this.k, `It could not start: ${e.message}`); }

  // ---------------- the game is here. api: what the menu needs of it
  open(app, api) {
    this.show();
    this.app = app; this.api = api; this.prevMode = app.mode;
    this.el.classList.add('ready');
    this.t = 0; this.step = 'home'; this.hold = true;
    if (!api.menu) { this.start(); api.start(); return; }
    const say = (id, text) => { const s = this.el.querySelector(`.ts-list [data-t=${id}] small`); if (s) s.textContent = text; };
    if (this.saved && api.where) say('start', api.where);
    if (!api.aboard) for (const id of ['missions', 'drop', 'creator']) { const b = this.el.querySelector(`.ts-list [data-t=${id}]`); b.classList.add('off'); say(id, 'Once you are back aboard Eden'); }
    const w = this.want; this.want = null; this.el.classList.remove('waiting');
    // (whoever was picked while it was loading: they are there before the menu goes)
    if (this.me) { this.el.classList.toggle('waiting', !!w); api.play(this.me).then(() => { this.el.classList.remove('waiting'); if (w && this.active) this.run(...w); }); } else if (w) this.run(...w);
  }

  // nobody is choosing anything just now: a city behind the picture may take bigger bites of the time (main.js)
  get quiet() { return this.active && this.hold && performance.now() - (this.usedAt || 0) > 1500; }

  // ---------------- choosing
  pick(i) {
    const n = this.items.length;
    this.sel = ((i % n) + n) % n;
    this.el.querySelectorAll('.ts-list button').forEach((b, k) => b.classList.toggle('on', k === this.sel));
  }
  press(b) {
    const t = b.dataset.t;
    if (t === 'back') return this.shut();
    if (b.dataset.act) { // (the game's own settings, in this menu's panel: the same buttons do the same things)
      const a = b.dataset.act;
      if (a === 'help') return this.run('help');
      this.app?.hud.act(a, b.dataset.arg, b.dataset.arg2);
      if (this.active && this.sub) this.panel(this.sub);
      return;
    }
    if (b.closest('.ts-list')) { this.pick(+b.dataset.i); if (b.classList.contains('off')) return; }
    if (t === 'drop' || t === 'credits' || t === 'settings') return this.panel(t);
    if (t) this.run(t, b.dataset.kind, b.dataset.id);
  }
  // something that leaves this menu: now, or as soon as the game can
  run(what, kind, id) {
    // a new player says who they are first (a link to the creator, or to a character, is an answer to that already)
    if (undecided() && !(what === 'creator' && kind)) return this.ask(what, kind, id);
    if (!this.app) { this.want = [what, kind, id]; this.el.classList.add('waiting'); this.shut(); return; }
    this.start(); this.carryOn(what, kind, id);
  }
  // (next: what they were on their way to when they went to make a character)
  carryOn(what, kind, id) {
    const A = this.api;
    if (what === 'missions') A.missions(); else if (what === 'friends') A.friends(); else if (what === 'creator') A.creator(kind, id && (() => this.carryOn(...id))); else if (what === 'go') A.drop(kind, id); else if (what === 'nav') A.nav(); else if (what === 'help') A.help(); else A.start();
  }
  // who will you be? And then on to where they were going
  ask(...to) {
    const next = to[0] === 'creator' ? ['start'] : to;
    const make = () => this.run('creator', 'first', next);
    if (to[0] === 'creator') { make(); return; }
    firstPick.open({
      make, back: () => {},
      play: async (id) => { if (this.app) await this.api.play(id); else this.me = id; this.picture(); this.run(...to); },
    });
  }
  key(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.code, d = k === 'ArrowDown' || k === 'KeyS' ? [0, 1] : k === 'ArrowUp' || k === 'KeyW' ? [0, -1] : k === 'ArrowLeft' || k === 'KeyA' ? [-1, 0] : k === 'ArrowRight' || k === 'KeyD' ? [1, 0] : null;
    if (d) this.move(...d);
    else if (k === 'Enter' || k === 'Space' || k === 'KeyE') this.go();
    else if (k === 'Escape' || k === 'Backspace') this.shut();
    else return;
    e.preventDefault(); e.stopPropagation();
  }
  go() { this.press(this.sub ? (this.el.querySelector('.ts-panel button.on') || this.el.querySelector('.ts-panel button')) : this.el.querySelectorAll('.ts-list button')[this.sel]); }
  move(dx, dy) {
    if (!this.sub) { if (dy) this.pick(this.sel + dy); return; }
    // in a panel: the nearest button that way; with none, the panel scrolls
    const all = [...this.el.querySelectorAll('.ts-panel button')].filter((b) => b.offsetParent), at = all.find((b) => b.classList.contains('on')), body = this.el.querySelector('.ts-body');
    let best = null, bs = 1e9;
    if (!at) best = all.find((b) => b.closest('.ts-body')) || all[0];
    else {
      const a = at.getBoundingClientRect();
      for (const b of all) {
        const q = b.getBoundingClientRect(), x = q.left + q.width / 2 - a.left - a.width / 2, y = q.top + q.height / 2 - a.top - a.height / 2;
        const along = x * dx + y * dy, off = Math.abs(dx ? y : x);
        if (b !== at && along > 4 && along + off * 2 < bs) { bs = along + off * 2; best = b; }
      }
    }
    if (best) { this.at(best); best.scrollIntoView({ block: 'nearest' }); } else body.scrollBy({ top: dy * 120 });
  }
  at(b) { this.el.querySelectorAll('.ts-panel button.on').forEach((x) => x.classList.remove('on')); b?.classList.add('on'); }

  // ---------------- the panels, beside the list
  panel(id) {
    const app = this.app, P = this.el.querySelector('.ts-panel'), body = P.querySelector('.ts-body'), again = this.sub === id, top = body.scrollTop, on = again ? [...P.querySelectorAll('button')].findIndex((b) => b.classList.contains('on')) : -1;
    this.sub = id;
    let html = '';
    if (id === 'drop') {
      html = `<div class="ts-drops">${DROPS.map(([pic, name, what, kind, to]) => `<button data-t="go" data-kind="${kind}" data-id="${to}"><img src="${thumbUrl(pic)}" alt="" loading="lazy" decoding="async"><b>${name}</b><small>${what}</small></button>`).join('')}</div>
        <button class="ts-all" data-t="nav">All places, from Eden's bridge</button>`;
      if (app && !this.api.aboard) html = '<p>You are on the way between two worlds. The drop is open again once you are back aboard Eden.</p>';
    } else if (!app) html = '<p>In a moment: the game is still loading.</p>';
    else html = id === 'settings' ? this.api.settings() : this.api.credits();
    P.dataset.p = id; P.querySelector('h2').textContent = this.items.find(([k]) => k === id)[1];
    body.innerHTML = html; P.hidden = false; this.el.classList.add('sub');
    // (.on is where you are here; what is set is .set)
    body.querySelectorAll('button.on').forEach((b) => { b.classList.remove('on'); b.classList.add('set'); });
    if (again) { body.scrollTop = top; if (on >= 0) this.at(P.querySelectorAll('button')[on]); }
    // (so that a second Enter, or A, does what it looks like: the first place, the setting as it is, or back)
    else { body.scrollTop = 0; this.at(body.querySelector('.ts-drops button, button.set') || P.querySelector('header button')); }
  }
  shut() {
    if (!this.sub) return;
    this.sub = null; this.el.classList.remove('sub'); this.el.querySelector('.ts-panel').hidden = true;
  }

  point(x, y) { this.el.style.setProperty('--px', x.toFixed(3)); this.el.style.setProperty('--py', y.toFixed(3)); if (this.live) { this.live.mx = x; this.live.my = y; } }

  // ---------------- off: back to where the game left you
  start() {
    if (!this.active) return;
    const app = this.app;
    this.active = this.hold = this.rest = false;
    removeEventListener('keydown', this.onKey); removeEventListener('resize', this.onSize);
    this.live?.end(); this.live = null;
    app.mode = this.prevMode;
    this.el.classList.add('gone');
    setTimeout(() => this.el?.remove(), 900);
    document.body.classList.remove('title-on');
    app.hud.flash?.(); app.hud.syncNav?.();
  }

  // the pad: stick or cross to move, A to choose, B to go back
  pad() {
    if (firstPick.active || document.body.classList.contains('xm-open')) return;
    const p = [...(navigator.getGamepads?.() || [])].find((g) => g?.connected);
    if (!p) return;
    const d = (i) => !!p.buttons[i]?.pressed, ax = p.axes[0] || 0, ay = p.axes[1] || 0;
    const now = d(0) || d(9) ? 'a' : d(1) ? 'b' : d(12) || ay < -0.6 ? 'u' : d(13) || ay > 0.6 ? 'd' : d(14) || ax < -0.6 ? 'l' : d(15) || ax > 0.6 ? 'r' : '';
    if (now === this.padWas) return;
    this.padWas = now; this.usedAt = performance.now();
    if (now === 'a') this.go(); else if (now === 'b') this.shut();
    else if (now) this.move(...{ u: [0, -1], d: [0, 1], l: [-1, 0], r: [1, 0] }[now]);
  }

  update(dt) {
    if (!this.active) return;
    this.t += dt;
    this.pad();
    if (!this.active) return;
    const app = this.app;
    if (this.step === 'home') {
      // where START goes comes first: you, and the room you wake in, made ready behind the picture
      const S = app.shipView, there = app.mode !== 'ship' || !!S.char;
      if ((there && this.t > 0.5) || this.t > 12) { this.step = 'warm'; this.api.ready().finally(() => { this.step = this.step === 'warm' ? 'drawn' : this.step; this.n = 0; }); }
    } else if (this.step === 'drawn') {
      this.hold = false; // (a few pictures of it, unseen: its textures and shadows)
      if (++this.n > 3) {
        this.hold = true; this.step = 'still';
      }
    } else if (this.step === 'still') {
      if (!this.tried && this.api.live()) {
        this.tried = true; this.step = 'live';
        import('./titleLive.js').then(({ LiveTitle }) => { if (this.active) this.live = new LiveTitle(app); }).catch((e) => { console.warn('title live', e); this.step = 'still'; });
      }
    } else if (this.step === 'live' && this.live) {
      const L = this.live;
      L.update(dt);
      if (!this.api.live()) { L.failed = true; this.tried = false; } // (a lower setting chosen in the menu: back to the still)
      this.hold = L.hold;
      if (L.shown) this.el.classList.add('live');
      if (L.failed) { L.end(); this.live = null; app.mode = this.prevMode; this.step = 'still'; this.hold = true; this.el.classList.remove('live'); }
    }
    if (this.step === 'still') this.el.classList.toggle('deep', !this.api.live());
    if (this.step === 'still' && !this.near && (this.tried || !this.api.live())) { this.near = true; this.picture(); }
    this.rest = this.step === 'still' || (this.step === 'live' && !this.live);
  }
}

export const title = new TitleScreen();
