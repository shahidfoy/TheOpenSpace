import { KIT } from '../render/chars/bladeKit.js';

// The training sim's guided tour of the Daywalker kit (render/chars/bladeKit.js). One ability per step: what it
// does, the keys, and a task that proves it was used, read from the kit's own counters (kit.used). The same steps
// serve the characters and the mech. Finished or skipped, it stays out of the way until restarted.

const DONE_KEY = 'openspace_kit_tutorial';
// [title, what it does, keyboard keys, touch buttons, task, counter, count]
const STEPS = [
  ['ANCESTRAL SWORD', 'Keep attacking to chain five hits. The last hit is the hardest: it throws them back, and the pistol in your left hand fires after them. Pause after the second or third hit, then go on, for another combo.',
    'Hold <kbd>J</kbd> or <kbd>click</kbd>', 'Hold <kbd>ATTACK</kbd>', 'Land the full five-hit chain on a target', 'finisher', 1],
  ['HUNTER\'S PISTOL', 'It stays in your left hand, the sword in your right. Swap to it for range and aim with the crosshair. Twelve rounds, accurate at any distance; it reloads on its own.',
    '<kbd>wheel</kbd> / <kbd>R</kbd> swap · <kbd>click</kbd> fire · hold <kbd>right-click</kbd> to aim', '<kbd>SWAP</kbd> then <kbd>ATTACK</kbd> · <kbd>AIM</kbd> brings it up to your eye and down again', 'Hit a target with three shots', 'gunHit', 3],
  ['DAYWALKER DASH · SWORD', 'Two charges. With the sword out the dash ends in a cleaving strike that slows whatever it cuts.',
    '<kbd>R</kbd> to the sword · <kbd>E</kbd> dash', '<kbd>SWAP</kbd> to the sword · <kbd>DASH</kbd>', 'Dash through a target with the sword', 'dashSword', 1],
  ['DAYWALKER DASH · PISTOL', 'With the pistol out the dash ends in a fan of shots that leaves targets wounded: they take more damage for a while.',
    '<kbd>R</kbd> to the pistol · <kbd>E</kbd> dash', '<kbd>SWAP</kbd> to the pistol · <kbd>DASH</kbd>', 'Dash with the pistol out', 'dashGun', 1],
  ['DASH UPWARD', 'Hold jump as you dash and it carries you into the air: onto ledges, or over a fight.',
    'Hold <kbd>Space</kbd> + <kbd>E</kbd>', 'Hold <kbd>▲</kbd> + <kbd>DASH</kbd>', 'Dash upward once', 'dashUp', 1],
  ['SCARLET SHROUD', 'Block with the sword. It takes most of a blow from the front, and every blow it takes brings your dash back sooner. You can still walk.',
    'Hold <kbd>F</kbd> or <kbd>right-click</kbd>', 'Hold <kbd>BLOCK</kbd>', 'Raise the block', 'block', 1],
  ['BLOODLINE AWAKENING', 'A sword stance. Every hit fills the meter and speeds your cuts up, until the chain becomes a whirlwind; hits steal life. Drawing the pistol drops the stance.',
    '<kbd>B</kbd> or <kbd>C</kbd> to enter · keep attacking', '<kbd>AWAKEN</kbd> · hold <kbd>ATTACK</kbd>', 'Fill the meter until the whirlwind starts', 'whirlCut', 1],
  ['THOUSAND-FOLD SLASH', 'The ultimate, charged by dealing damage. Lay a path on the ground, confirm, and you dash down it; the path is then cut to ribbons while you fight on.',
    '<kbd>Q</kbd> to aim · <kbd>J</kbd> / <kbd>click</kbd> to confirm', '<kbd>ULT</kbd> to aim · <kbd>ATTACK</kbd> to confirm', 'Unleash it across the targets', 'ult', 1],
];

// the sniper's own words for the steps that differ, by their counter (the tasks and their count may differ too)
const SNIPER = {
  finisher: ['SCYTHE', 'Slow and wide: every cut reaches further than a sword\'s and hits harder. Five in a row, the last one hardest.', , , 'Land the full five-hit chain on a target'],
  gunHit: ['RIFLE', 'Swap to the rifle and look through the scope. Stand still until the ring closes: that shot hits hardest and goes through everyone in line. A head counts for more. Five rounds; it reloads on its own.',
    '<kbd>wheel</kbd> / <kbd>R</kbd> swap · hold <kbd>right-click</kbd> scope, <kbd>wheel</kbd> its zoom · <kbd>click</kbd> fire', '<kbd>SWAP</kbd> · <kbd>SCOPE</kbd> opens and closes the scope, <kbd>−</kbd> <kbd>+</kbd> its zoom · <kbd>ATTACK</kbd>'],
  dashSword: ['DASH · SCYTHE', 'Two charges. With the scythe out the dash ends in a cut that slows whatever it passes.', '<kbd>R</kbd> to the scythe · <kbd>E</kbd> dash', '<kbd>SWAP</kbd> to the scythe · <kbd>DASH</kbd>', 'Dash through a target with the scythe'],
  dashGun: ['LEAP BACK · RIFLE', 'With the rifle out the dash is a leap away from what is in front of you, and ends in a shot that slows and wounds it.', '<kbd>R</kbd> to the rifle · <kbd>E</kbd> leap', '<kbd>SWAP</kbd> to the rifle · <kbd>DASH</kbd>', 'Leap back with the rifle out'],
  block: ['BLOCK', 'Block with the scythe\'s shaft. It takes most of a blow from the front, and every blow it takes brings your dash back sooner.', 'Hold <kbd>F</kbd> (or <kbd>right-click</kbd> with the scythe out)', 'Hold <kbd>BLOCK</kbd> with the scythe out'],
  whirlCut: ['HOLD BREATH', 'Look through the scope and everything slows down but you. A weak point lights up on each target: hit it for double damage, and it gives you breath back. Walking, missing or being hit ends it.',
    '<kbd>B</kbd> or <kbd>C</kbd> to hold it · <kbd>right-click</kbd> scope · <kbd>click</kbd> fire', '<kbd>AWAKEN</kbd> · <kbd>SCOPE</kbd> · <kbd>ATTACK</kbd>', 'Hit two weak points', 'weakHit', 2],
  ult: ['CLEAR THE LINE', 'The ultimate, charged by dealing damage. Sweep the crosshair over up to six targets to mark them, then confirm: a gun in orbit fires once at each. Dash or block calls it off, and costs nothing.',
    '<kbd>Q</kbd> to mark · <kbd>click</kbd> or <kbd>Q</kbd> to fire', '<kbd>ULT</kbd> to mark · <kbd>ATTACK</kbd> to fire', 'Mark a target and fire'],
};
// and the medium's
const MEDIUM = {
  launch: ['RISING GUST', 'A rising cut that carries you up, and sends a gust of wind ahead that throws enemies into the air.'],
  finisher: ['BLADE FAN', 'A fan whose every leaf is a blade. Five in a row: the third cut gives you and your team life, and the last throws the fan out and back.', , , 'Land the full five-hit chain on a target'],
  gunHit: ['THROWING STARS', 'One flick sends three in a flat fan: close by, all three land. Aim, and they go one after another straight at the crosshair. They slow whoever they stick in, and six in one foe go off together.',
    '<kbd>wheel</kbd> / <kbd>R</kbd> swap · <kbd>click</kbd> throw · hold <kbd>right-click</kbd> to aim', '<kbd>SWAP</kbd> then <kbd>ATTACK</kbd>', 'Hit a target with three stars'],
  dashSword: ['DASH · FAN', 'With the fan out the dash ends in a cut that slows whatever it passes.', '<kbd>R</kbd> to the fan · <kbd>E</kbd> dash', '<kbd>SWAP</kbd> to the fan · <kbd>DASH</kbd>', 'Dash through a target with the fan'],
  dashGun: ['DASH · STARS', 'With the stars out the dash ends in seven of them at once, and leaves targets wounded.', '<kbd>R</kbd> to the stars · <kbd>E</kbd> dash', '<kbd>SWAP</kbd> to the stars · <kbd>DASH</kbd>', 'Dash with the stars out'],
  block: ['BLOCK', 'Block with the open fan. It takes most of a blow from the front, and every blow it takes brings your dash back sooner. You can still walk.'],
  whirlCut: ['SACRED DANCE', 'A fan stance. Every cut gives life to you and whoever fights beside you, and comes sooner than the last, until you are a whirlwind. Drawing the stars ends it.', , , 'Fill the meter until the whirlwind starts'],
  ult: ['PAPER SHRINE', 'The ultimate, charged by dealing damage. A wall of charms goes up round you. Inside it your team heals, and gets up again if they were down. Whatever came in with you is cut by paper the whole time.',
    '<kbd>Q</kbd>', '<kbd>ULT</kbd>', 'Raise it with a target inside'],
};
const WORDS = { sniper: SNIPER, medium: MEDIUM };
const stepsOf = (kit) => (!WORDS[kit?.cls?.id] ? STEPS : STEPS.map((s) => { const o = WORDS[kit.cls.id][s[5]]; return o ? s.map((x, i) => o[i] ?? x) : s; }));

export class KitTutorial {
  // again: the button that starts it over, shown once it is done
  constructor(parent, again) {
    const el = (this.el = document.createElement('div'));
    el.className = 'kit-tut'; el.hidden = true;
    el.innerHTML = `
      <div class="kt-head"><span class="kt-step"></span><b class="kt-title"></b><button class="kt-skip">SKIP</button><button class="kt-end" aria-label="Close the tutorial">✕</button></div>
      <p class="kt-text"></p>
      <div class="kt-keys"></div>
      <div class="kt-task"><i></i><span></span><em></em></div>
      <div class="kt-dots"></div>`;
    parent.appendChild(el);
    this.again = again;
    this.q = (s) => el.querySelector(s);
    this.q('.kt-skip').addEventListener('click', () => this.next());
    this.q('.kt-end').addEventListener('click', () => { this.i = STEPS.length - 1; this.next(); });
    this.q('.kt-dots').innerHTML = STEPS.map(() => '<i></i>').join('');
    let done = false;
    try { done = localStorage.getItem(DONE_KEY) === '1'; } catch { /* private mode */ }
    this.i = done ? STEPS.length : 0;
    this.base = null; this.shown = -2; this.flashT = 0; this.kit = null;
  }
  restart() { this.i = 0; this.base = null; this.shown = -2; try { localStorage.removeItem(DONE_KEY); } catch { /* ignore */ } }
  next() {
    this.i++; this.base = null;
    if (this.i >= STEPS.length) { try { localStorage.setItem(DONE_KEY, '1'); } catch { /* ignore */ } }
  }
  // kit: the BladeKit in play (null hides everything)
  update(kit, keyboard = true) {
    if (!kit) { this.el.hidden = true; this.again.hidden = true; this.kit = null; return; }
    if (kit !== this.kit) { this.kit = kit; this.base = null; }
    const over = this.i >= STEPS.length;
    this.el.hidden = over; this.again.hidden = !over;
    if (over) return;
    const st = stepsOf(kit)[this.i], [title, text, keys, touch, task, key, need] = st;
    if (!this.base) {
      this.base = { ...kit.used };
      // each step starts with what it needs in hand
      if (key === 'ult') kit.ult = 1;
      if (key === 'weakHit') kit.meter = 1;
      if (key.startsWith('dash')) { kit.dashes = kit.K.dashN; kit.dashCd = 0; }
    }
    const n = Math.min(need, (kit.used[key] || 0) - (this.base[key] || 0));
    const sig = `${this.i}|${keyboard}|${kit.cls?.id}`;
    if (this.shown !== sig) {
      this.shown = sig;
      this.q('.kt-step').textContent = `${this.i + 1}/${STEPS.length}`;
      this.q('.kt-title').textContent = title;
      this.q('.kt-text').textContent = kit.K.dashN > 2 ? text.replace('Two charges.', 'Three charges, soon back; keep moving after one and you sprint on.') : text; // (the mech has two)
      if (kit.cls && (key === 'whirlCut' || key === 'weakHit')) this.q('.kt-text').textContent += ' On foot it also lets you run up walls, and along them.';
      this.q('.kt-keys').innerHTML = keyboard ? keys : touch;
      this.q('.kt-task span').textContent = task;
      this.q('.kt-dots').querySelectorAll('i').forEach((d, k) => { d.className = k < this.i ? 'done' : k === this.i ? 'on' : ''; });
      this.el.classList.remove('ok');
      this.lastN = -1;
    }
    if (n !== this.lastN) {
      this.lastN = n;
      this.q('.kt-task em').textContent = need > 1 ? `${n}/${need}` : '';
      if (n >= need) { this.el.classList.add('ok'); this.doneAt = performance.now(); }
    }
    // a beat to read the tick, then on to the next ability
    if (n >= need && performance.now() - this.doneAt > 1100) this.next();
  }
}
