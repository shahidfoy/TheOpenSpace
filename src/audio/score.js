// THE SOUNDTRACK: which song plays where. The title has its piano; a street has a song for the day or the night, then a
// while of the city by itself, then another; Eden and orbit are quiet; the training sim is loud; and a fight breaks in on
// whatever is playing and gives it back afterwards. In a car the radio plays instead (radio.js).
//   score.update(dt, { place, night, fighting })   per frame (in the pause menu without the second: as it was).
//   place: 'street' or a key of PLACES, or null for silence.   score.won()   a crew is beaten
import { audio } from './audio.js';
import { Player, SONGS, clock } from './songs.js';

// songs in turn; gap: s of quiet between them; wait: s before the first
const PLACES = {
  title: { songs: ['tide', 'shore'], gap: 3, wait: 0.2, vol: 1 },
  day: { songs: ['errands', 'lanterns', 'bicycle'], gap: 45, wait: 4, vol: 0.85 },
  night: { songs: ['lasttrain', 'above', 'tide'], gap: 45, wait: 4, vol: 0.85 },
  eden: { songs: ['above', 'tide', 'errands'], gap: 25, wait: 2, vol: 0.8 },
  space: { songs: ['above', 'shore', 'tide'], gap: 30, wait: 2, vol: 0.85 },
  sim: { songs: ['nomap', 'loud', 'shore'], gap: 4, wait: 1, vol: 0.5 },
};

// the fight's song comes round for as long as it lasts: a second copy starts where the first one's tail begins
class Round {
  constructor(id, buf) { this.id = id; this.buf = buf; this.g = audio.ctx.createGain(); this.g.gain.value = 0; this.g.connect(audio.bus.music); this.next = audio.ctx.currentTime + 0.03; this.src = []; }
  run() { const c = audio.ctx; while (this.next < c.currentTime + 1) { const s = c.createBufferSource(); s.buffer = this.buf; s.connect(this.g); s.start(this.next); this.src.push(s); if (this.src.length > 3) this.src.shift(); this.next += SONGS[this.id].loop; } }
  to(v, sec) { const t = audio.ctx.currentTime; this.g.gain.cancelScheduledValues(t); this.g.gain.setTargetAtTime(v, t, sec / 3); }
  stop(sec) { this.to(0, sec); setTimeout(() => { for (const s of this.src) { try { s.stop(); } catch { /* not begun */ } } this.g.disconnect(); }, sec * 1400); }
}

class Score {
  constructor() { this.place = null; this.cur = null; this.waitT = 0; this.turn = {}; this.fightK = 0; this.round = null; this.now = null; this.clock = clock(); }

  update(dt, now = this.last) {
    dt = this.clock();
    if (!audio.ready || !now) return;
    this.last = now;
    let { place = null, night = false, fighting = false } = now;
    if (this.hush > 0) this.hush -= dt;
    if (place === 'street') place = night ? 'night' : 'day';
    // (day turning to night is no reason to cut a song short: the next one follows the hour)
    const same = place === this.place || (this.cur && !this.cur.ended && { day: 1, night: 1 }[place] && { day: 1, night: 1 }[this.place]);
    if (!same) {
      this.cur?.stop(place ? 2 : 1.2); this.cur = null; this.place = place; this.waitT = place ? PLACES[place].wait : 0;
    }
    this.fight(dt, fighting && !!place);
    if (!this.place || this.round) { this.now = this.round?.id || null; return; }
    const L = PLACES[this.place];
    if (this.cur?.ended) { this.cur.stop(0.1); this.cur = null; this.place = place; this.waitT = PLACES[place].gap; }
    if (this.cur) { if (!(this.hush > 0)) this.cur.resume(); }
    else if ((this.waitT -= dt) <= 0) {
      const i = this.turn[this.place] ?? (this.place === 'title' ? 0 : (Math.random() * L.songs.length) | 0);
      this.turn[this.place] = (i + 1) % L.songs.length; this.cur = new Player(audio, L.songs[i % L.songs.length], { vol: L.vol, fade: 0.6 });
    }
    this.now = this.cur?.id || null;
  }

  // the last of a crew is down: the fight's song stops there, and four bars say so
  won() { this.fightK = 0; if (this.round) { this.round.stop(0.5); this.round = null; } this.waitT = Math.max(this.waitT, 8); if (audio.ready) { this.jingle?.stop(0.2); this.jingle = new Player(audio, 'won', { vol: 0.8, fade: 0.02 }); this.hush = 7; this.cur?.pause(0.3); } }

  // in at once; out only when it has stayed quiet for a while
  fight(dt, on) {
    this.fightK = on ? 3.5 : Math.max(0, this.fightK - dt);
    if (on && !this.round && this.buf) { this.round = new Round('fight', this.buf); this.round.to(0.85, 0.25); this.cur?.pause(0.5); }
    if (on && !this.buf && !this.asked) {
      this.asked = true;
      fetch('/audio/music/fight.mp3').then((r) => r.arrayBuffer()).then((b) => audio.ctx.decodeAudioData(b)).then((b) => { this.buf = b; }).catch(() => {});
    }
    this.round?.run();
    if (this.round && this.fightK <= 0) { this.round.stop(2.5); this.round = null; this.waitT = Math.max(this.waitT, 3); }
  }
}
export const score = new Score();
