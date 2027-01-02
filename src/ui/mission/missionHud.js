import { RULES, MissionSim } from '../../sim/mission/sim.js';
import { RYFTS } from '../../data/ryfts.js';
import { isTouch } from '../tutorial.js';
import { esc, setHtml, clock } from './parts.js';
import './mission.css';

// THE MISSION ON THE STREET'S SCREEN: what to do now along the top, a great Ryft's health under it, the others at the
// left under your own, what you can do here at the foot, what you picked up at the right. It draws only what changed.
export class MissionHud {
  constructor(app) {
    this.app = app; const el = (this.el = document.createElement('div')); el.className = 'mh'; el.hidden = true;
    el.innerHTML = `<div class="mh-top"><div class="mh-goal"></div><div class="mh-boss" hidden><b></b><div class="h"><i></i></div><div class="d"><i></i></div></div></div>
      <div class="mh-crew"></div><div class="mh-loot"></div><div class="mh-say" hidden><b></b><small></small></div><div class="mh-warn" hidden></div>
      <button class="mh-use" hidden><kbd>G</kbd><span><b></b><small></small></span><i></i></button>
      <div class="mh-down" hidden><h2>You are down</h2><p></p><div><i></i></div><button>Call the skiff's lift</button></div>`;
    app.hud.root.appendChild(el); this.$ = (q) => el.querySelector(q);
    const use = this.$('.mh-use'), on = (v) => (e) => { e.preventDefault(); e.stopPropagation(); if (v) use.setPointerCapture?.(e.pointerId); app.input.use(v); }; // (a thumb that drifts off it still holds it)
    use.addEventListener('pointerdown', on(true)); for (const k of ['pointerup', 'pointercancel', 'pointerleave']) use.addEventListener(k, on(false)); use.addEventListener('contextmenu', (e) => e.preventDefault());
    this.$('.mh-down button').addEventListener('click', () => this.M?.link.claim({ t: 'recall' }));
    this.says = []; this.sayT = 0; this.warnT = 0;
  }
  show(M) { this.M = M; this.el.hidden = false; document.body.classList.add('on-mission'); document.body.classList.toggle('mission-crew', !!M.link.coop); this.says = []; this.sayT = 0; this.told = null; this.$('.mh-loot').innerHTML = ''; this.$('.mh-say').hidden = true; }
  hide() { this.el.hidden = true; document.body.classList.remove('on-mission', 'mission-crew', 'mission-hot'); this.hot = false; this.hotT = 0; this.app.input.use(false); this.M = null; }
  // a line across the screen; one after the other
  announce(big, small = '', col = '#f4efe2', great = false) { if (this.says.length > 2) this.says.shift(); this.says.push([big, small, col, great]); if (this.sayT > 1.1) this.sayT = 1.1; }
  warn(t) { const w = this.$('.mh-warn'); w.textContent = t; w.hidden = false; this.warnT = 3; }
  wait(t) { this.waiting = t; }
  loot(name, n, T) {
    const box = this.$('.mh-loot'), was = [...box.children].find((x) => x.dataset.n === name && x._t > performance.now() - 2500);
    if (was) { was._n += n; was._t = performance.now(); was.lastChild.textContent = `+${was._n}`; return; }
    const d = document.createElement('div'); d.dataset.n = name; d._n = n; d._t = performance.now(); d.style.setProperty('--t', T.color); d.innerHTML = `<i>${T.mark}</i><span>${name}</span><b>+${n}</b>`; box.prepend(d);
    while (box.children.length > 4) box.lastChild.remove();
    const gone = () => { if (performance.now() - d._t > 2600) d.remove(); else setTimeout(gone, 600); }; setTimeout(gone, 2700);
  }
  gift(name, what, T) { this.announce(`${T.mark} ${name}`, `${T.name}. ${what}`, T.color); }
  end(r) { this.says = []; this.sayT = 0; this.announce(r.out ? 'EXTRACTED' : r.how === 'won' ? 'LEFT BEHIND' : r.how === 'cut' ? 'CONNECTION LOST' : 'MISSION LOST', '', r.out ? '#6dffb0' : '#ff4a4a'); }

  goal(M) {
    const S = M.S, pips = (list) => `<span class="mh-pips">${list.map((k) => `<i style="--k:${k}"></i>`).join('')}</span>`;
    if (this.waiting) return ['Stand by', esc(this.waiting), ''];
    switch (S.phase) {
      case 'keys': { const n = S.keys.filter((k) => k.got).length; return ['Find the echoes', `${n} of ${S.keys.length}. Clear the Ryfts round each one, then take it`, pips(S.keys.map((k) => (k.got ? 1 : 0)))]; }
      case 'hunt': { const L = S.map.hunt; return [`Take ${L.length > 1 ? 'them' : L[0].name}`, `Bring down the ${L.map((h) => RYFTS[h.type].name).join(' and the ')}`, '']; }
      case 'gates': { const G = S.gate; return ['Through the rifts', M.wheels.on && !M.wheels.driving ? 'One after another. It is a long way on foot' : 'One after another, before each one closes', `${pips(S.map.gates.map((_, i) => (i < G.n ? 1 : 0)))}<strong class="${G.t < 6 ? 'hot' : ''}">${clock(Math.max(0, G.t))}</strong>`]; }
      case 'siege': { const Q = S.siege; return [`Hold ${esc(S.map.siege.name)}`, Q.n ? `Wave ${Q.n} of ${Q.of}. ${Q.left ? `${Q.left} of them left` : 'A breath'}` : 'It begins when you get there', pips(Array.from({ length: Q.of }, (_, i) => (i < Q.n - 1 ? 1 : i === Q.n - 1 ? 0.5 : 0)))]; }
      case 'god': { let w = 0, b = null; for (const f of S.foes.values()) if (f.st !== 'dead') { if (f.T.rank === 'ward') w++; if (f.T.god) b = f; } return [esc(M.great.name), !b ? 'It is waiting for you' : w ? `Nothing touches it. Break ${w > 1 ? `the ${w} wards` : 'the last ward'} first` : 'Dodge red, parry yellow. Open its core', '']; }
      case 'anchors': { const live = S.anchors.find((a) => a.on && a.k < 1 && a.blocked); return ['Close the breach', live ? 'A Ryft is on the anchor: get it off' : S.anchors.some((a) => a.on && a.k < 1) ? 'Stay in the ring until it closes' : 'Start an anchor', pips(S.anchors.map((a) => a.k.toFixed(2)))]; }
      case 'choice': return S.bossDone ? ['Get out', S.caches.some((c) => c.after && !c.open && !c.hid) ? 'Open what it sat on, then call the skiff on the pad' : 'Call the skiff on the beacon pad', ''] : ['Your call', 'Call the skiff on the pad, or wake what is behind the tear', ''];
      case 'boss': return [esc(M.great.name), 'Dodge red, parry yellow. Open its core', ''];
      case 'extract': return ['Hold out', 'The skiff is on its way to the pad', `<strong>${clock(S.extractT)}</strong>`];
      case 'land': return ['Get aboard', S.leave > 0 ? 'Leaving' : 'Everybody into the ring', `<strong class="hot">${clock(S.extractT)}</strong>`];
      default: return ['', '', ''];
    }
  }
  frame(M, dt) {
    const S = M.S, me = M.player, touch = isTouch();
    const [a, b, c] = this.goal(M), worth = MissionSim.worth(me?.haul);
    setHtml(this.$('.mh-goal'), a ? `<b>${a}</b><p>${b}</p>${c}<small>${clock(S.t)}${worth ? ` · carrying ${worth}` : ''}${S.recalls ? ` · ${S.recalls} lift${S.recalls > 1 ? 's' : ''}` : ''}</small>` : '');
    // (a phone says how once, when it changes; after that the headline is enough)
    if (this.told !== a + b) { this.told = a + b; this.toldT = 7; } else if (this.toldT > 0) this.toldT -= dt;
    this.$('.mh-goal').classList.toggle('brief', this.toldT <= 0);
    // the great one nearest to you
    let big = null; for (const f of S.foes.values()) if ((f.T.rank === 'boss' || f.T.rank === 'miniboss') && f.st !== 'dead' && f.st !== 'rise' && (!big || f.max > big.max)) big = f;
    const B = this.$('.mh-boss'); B.hidden = !big; B.parentNode.classList.toggle('fight', !!big && (S.phase === 'boss' || S.phase === 'god'));
    if (big) { setHtml(B.firstChild, `${esc(big.T.name)}${big.T.title ? `<small>${esc(big.T.title)}</small>` : ''}${big.T.phases ? `<em>${'◆'.repeat(big.T.phases.length - big.phase)}</em>` : ''}`); B.children[1].firstChild.style.transform = `scaleX(${Math.max(0, big.hp / big.max).toFixed(3)})`; B.children[2].firstChild.style.transform = `scaleX(${(big.st === 'dazed' ? 1 : big.daze).toFixed(3)})`; B.classList.toggle('open', big.st === 'dazed'); B.classList.toggle('god', !!big.T.god); B.classList.toggle('warded', !!big.shield); B.style.setProperty('--bc', `#${big.T.color.toString(16).padStart(6, '0')}`); }
    // (in the thick of it a phone shows less: what to do is known by then)
    for (const f of S.foes.values()) if (me && f.st !== 'dead' && f.st !== 'idle' && Math.hypot(f.x - me.x, f.z - me.z) < 16) { this.hotT = 2.5; break; }
    this.hotT = (this.hotT || 0) - dt; if (this.hot !== this.hotT > 0) document.body.classList.toggle('mission-hot', (this.hot = this.hotT > 0));
    // the crew
    setHtml(this.$('.mh-crew'), [...S.players.values()].filter((p) => p.id !== M.me && !p.gone).map((p) => `<div class="${p.lost ? 'lost' : p.down ? 'down' : ''}"><b>${esc(p.name)}</b><small>${p.lost ? 'Out' : p.down ? (p.bot ? 'Down' : `Down, ${Math.ceil(p.bleed)} s`) : `${Math.round(Math.hypot(p.x - (me?.x || 0), p.z - (me?.z || 0)))} m`}</small><i><i style="transform:scaleX(${((p.down ? p.bleed / (p.bot ? RULES.botUpT : RULES.bleedT) : p.hp / 100) || 0).toFixed(2)})"></i></i></div>`).join(''));
    // what you can do here
    const U = this.$('.mh-use'), N = M.downed ? null : M.near; U.hidden = !N;
    if (N) { U.classList.toggle('off', !N.id); U.classList.toggle('touch', touch); const t = U.children[1]; setHtml(t.firstChild, esc(N.label)); setHtml(t.lastChild, `${touch && N.id ? 'Hold · ' : ''}${esc(N.sub)}`); U.lastChild.style.transform = `scaleX(${(M.useK || 0).toFixed(2)})`; } else if (this.hadUse) this.app.input.use(false);
    this.hadUse = !!N;
    // down
    const D = this.$('.mh-down'); D.hidden = !M.downed || S.over;
    if (M.downed && me) { const crew = [...S.players.values()].filter((p) => !p.gone), all = crew.filter((p) => !p.bot).length > 1 && crew.every((p) => p.down || p.lost), help = [...S.players.values()].some((p) => p.using === `rev:${M.me}`); setHtml(D.children[1], all ? 'Nobody is left standing. The mission is lost' : me.lost ? 'Nobody can reach you any more. The others can still get out.' : help ? 'Somebody has you' : `${M.link.coop ? 'Hold on until somebody reaches you' : 'The skiff can lift you out of there'}${S.recalls ? `${touch ? '' : ', or press G for the lift'}` : ''}`); D.children[2].firstChild.style.transform = `scaleX(${Math.max(0, me.bleed / RULES.bleedT).toFixed(2)})`; const q = D.lastChild; q.hidden = all || me.lost || !S.recalls; setHtml(q, `Lift me out (${S.recalls} left)`); }
    // the lines across the screen
    const Y = this.$('.mh-say');
    if ((this.sayT -= dt) <= 0) { const s = this.says.shift(); if (s) { Y.hidden = false; Y.style.setProperty('--c', s[2]); Y.classList.toggle('great', !!s[3]); Y.firstChild.textContent = s[0]; Y.lastChild.textContent = s[1]; Y.classList.remove('in'); void Y.offsetWidth; Y.classList.add('in'); this.sayT = 2.6; } else Y.hidden = true; }
    if (this.warnT > 0 && (this.warnT -= dt) <= 0) this.$('.mh-warn').hidden = true;
  }
}
