// THE TITLE SCREEN'S MUSIC: its songs in turn. There is none in the background of the game itself, on foot anywhere or in
// a fight: in a vehicle the radio plays (radio.js), and that is all.
//   score.update({ place })   per frame. place: 'title', or null for silence
import { audio } from './audio.js';
import { Player, clock } from './songs.js';

// gap: s of quiet between two songs; wait: s before the first
const PLACES = { title: { songs: ['tide', 'shore'], gap: 3, wait: 0.2, vol: 1 } };

class Score {
  constructor() { this.place = null; this.cur = null; this.waitT = 0; this.turn = 0; this.now = null; this.clock = clock(); }

  update({ place = null }) {
    const dt = this.clock();
    if (!audio.ready) return;
    if (place !== this.place) { this.cur?.stop(1.2); this.cur = null; this.place = place; this.waitT = place ? PLACES[place].wait : 0; this.turn = 0; }
    const L = PLACES[this.place];
    if (L) {
      if (this.cur?.ended) { this.cur.stop(0.1); this.cur = null; this.waitT = L.gap; }
      if (!this.cur && (this.waitT -= dt) <= 0) this.cur = new Player(audio, L.songs[this.turn++ % L.songs.length], { vol: L.vol, fade: 0.6 });
    }
    this.now = this.cur?.id || null;
  }
}
export const score = new Score();
