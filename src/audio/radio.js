// THE CAR RADIO. Four stations of our own songs (songs.js; written and recorded by music/songs.py). The stations keep
// running when you are not listening, like a real dial: tune in and you land in the middle of whatever is on. Between
// songs the DJ comes in, read by the browser's speech voice: the song, the station, or the time and weather where you are.
//
//   import { radio } from '../audio/radio.js';
//   radio.update(dt, { on, context })   per frame: on = in a vehicle; context() → { city, temp, sky, hour } for the DJ
//   radio.next() / radio.prev() / radio.tune(i) / radio.off()
//   radio.now → { station, track } (for the HUD)
import { audio } from './audio.js';
import { Player, SONGS, clock } from './songs.js';

const KEY = 'openspace_radio', GAP = 7;        // s the DJ has between two songs

export const STATIONS = [
  { id: 'tideline', name: 'TIDELINE', freq: '88.1', tag: 'piano, strings and the sea', tone: '#6fc3ff', songs: ['shore', 'tide', 'above'],
    lines: ['Tideline, eighty eight point one. Keep the water on your left.', 'This is Tideline. Somebody is waiting for you on the shore.', 'Windows down. You can smell the sea from here.'] },
  { id: 'garage', name: 'GARAGE 77', freq: '77.7', tag: 'punk rock, three chords, no brakes', tone: '#ff4a4a', songs: ['loud', 'nomap', 'fight'],
    lines: ['Garage seventy seven. The neighbours have complained again.', 'Three chords and a full tank. Garage seventy seven.', 'Turn it up. No, further than that.'] },
  { id: 'lantern', name: 'LANTERN', freq: '98.7', tag: 'indie for the long way home', tone: '#ffb84a', songs: ['lanterns', 'bicycle', 'errands'],
    lines: ['Lantern, ninety eight point seven. Take the long way home.', 'Made in a bedroom, played on the road. This is Lantern.', 'You are listening to Lantern. Nice jacket, by the way.'] },
  { id: 'ferry', name: 'NIGHT FERRY', freq: '104.5', tag: 'saxophone after midnight', tone: '#b48cff', songs: ['lasttrain', 'above', 'bicycle'],
    lines: ['Night Ferry, one oh four point five. The last boat has gone. Stay a while.', 'This is the Night Ferry. Drive slowly.', 'For everyone still awake.'] },
];
const trackOf = (id) => ({ id, ...SONGS[id] });

class Radio {
  constructor() {
    this.idx = -1; // -1: off
    this.want = (() => { try { const v = localStorage.getItem(KEY); return v == null ? 0 : +v; } catch { return 0; } })();
    this.on = false; this.now = null; this.p = null; this.clock = clock();
    this.t0 = performance.now() / 1000 - 1234; // the stations have been on the air a while
    this.onChange = null; // (now) → the HUD shows the station banner
  }
  // what station i has on now: the song, how far in, and whether it is the DJ's turn
  at(i) {
    const S = STATIONS[i].songs, round = S.reduce((n, id) => n + SONGS[id].sec + GAP, 0);
    let left = (performance.now() / 1000 - this.t0 + i * 71) % round;
    for (let k = 0; ; k++) { const sec = SONGS[S[k]].sec; if (left < sec + GAP) return { k, pos: left, dj: left > sec - 8 }; left -= sec + GAP; }
  }

  next() { this.tune(this.idx < 0 ? 0 : this.idx + 1 === STATIONS.length ? -1 : this.idx + 1); }
  prev() { this.tune(this.idx < 0 ? STATIONS.length - 1 : this.idx - 1); }
  off() { this.tune(-1); }
  tune(i) {
    this.want = i;
    try { localStorage.setItem(KEY, String(i)); } catch { /* private mode */ }
    if (this.on) this.switchTo(i);
  }

  update(dt, { on = false, context = null } = {}) {
    dt = this.clock();
    this.context = context || this.context;
    if (on !== this.on) { this.on = on; this.switchTo(on ? this.want : -1, !on); }
    if (this.idx < 0 || !this.p) return;
    // the song is over: the DJ, then the next one
    if (this.p.ended && this.gapT == null) { this.gapT = GAP; this.dj(); }
    if (this.gapT != null && (this.gapT -= dt) <= 0) { this.gapT = null; this.k = (this.k + 1) % STATIONS[this.idx].songs.length; this.begin(0); }
  }

  switchTo(i, quiet = false) {
    if (!audio.ready) audio.start();
    if (!audio.ready) return;
    this.stopVoice(); this.p?.stop(0.25); this.p = null; this.gapT = null;
    this.idx = STATIONS[i] ? i : -1;
    if (this.idx < 0) { this.now = null; if (!quiet) { audio.play('scope', { bus: 'ui' }); this.onChange?.(null); } return; }
    audio.play('scope', { bus: 'ui' });
    const a = this.at(i);
    this.k = a.dj ? (a.k + 1) % STATIONS[i].songs.length : a.k;
    this.begin(a.dj ? 0 : a.pos);
  }
  begin(at) {
    const st = STATIONS[this.idx];
    this.p?.stop(0.1); this.p = new Player(audio, st.songs[this.k], { at, vol: 1, fade: 0.5 });
    this.now = { station: st, track: trackOf(st.songs[this.k]) };
    this.onChange?.(this.now);
  }

  dj() {
    const st = STATIONS[this.idx], last = this.now.track, x = this.context?.() || {}, r = Math.random();
    audio.play('next', { bus: 'music', vol: 0.8, vary: 0 });
    const say = r < 0.35 ? `That was ${last.artist}, with ${last.title}.`
      : r < 0.7 && x.city ? `${x.hour != null ? `It's ${x.hour} ` : ''}${x.temp != null ? `and ${Math.round(x.temp)} degrees` : ''}${x.sky ? `, ${x.sky.toLowerCase()}` : ''} in ${x.city}.`
      : st.lines[(Math.random() * st.lines.length) | 0];
    this.voiceT = setTimeout(() => this.speak(say), 1300);
  }
  speak(text) {
    const S = window.speechSynthesis, vol = audio.levels.music;
    if (!S || audio.muted || !vol || !this.on || this.idx < 0) return;
    const u = new SpeechSynthesisUtterance(text), vs = S.getVoices().filter((v) => /^en/i.test(v.lang));
    if (vs.length) u.voice = vs[(this.idx * 3) % vs.length];
    const calm = this.idx === 0 || this.idx === 3; u.rate = calm ? 0.94 : 1.06; u.pitch = calm ? 0.9 : 1.05; u.volume = Math.min(1, 0.9 * vol);
    S.speak(u);
  }
  stopVoice() { clearTimeout(this.voiceT); try { window.speechSynthesis?.cancel(); } catch { /* none */ } }
}

export const radio = new Radio();
