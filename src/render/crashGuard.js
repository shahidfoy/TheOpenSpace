// AFTER A CRASH, LIGHTER. A phone that runs short of memory closes the page without a word: nothing in it can catch that. But
// it can be told the next time: a mark is made while the city is up and in front of you, and wiped when you leave or put the
// phone away; still there when the game starts, it never got to leave. Each such end takes the next start a step lighter
// (0 as chosen, 1 less of the city kept round you, 2 the lightest picture too), and a good long stretch of play takes a step back.
//   const guard = new CrashGuard(localStorage);  guard.level;  guard.fell (true: the last visit ended that way)
//   guard.playing(on)  each frame or so: is the city up and in front?   guard.wipe()  leaving, or hidden
const MARK = 'openspace_playing', LEVEL = 'openspace_lighter';
const WELL = 40 * 60; // s of play without a crash before it dares a step more again
export class CrashGuard {
  constructor(store, now = () => Date.now()) {
    this.store = store; this.now = now; this.on = false; this.good = 0; this.at = 0;
    const [level, good] = (this.read(LEVEL) || '').split(',').map(Number);
    this.level = Math.min(2, Math.max(0, level | 0)); this.good = good > 0 ? good : 0;
    this.fell = this.read(MARK) === '1';
    if (this.fell) { this.level = Math.min(2, this.level + 1); this.good = 0; this.keep(); this.write(MARK, null); }
  }
  read(k) { try { return this.store.getItem(k); } catch { return null; } }
  write(k, v) { try { if (v == null) this.store.removeItem(k); else this.store.setItem(k, v); } catch { /* (private window) */ } }
  keep() { this.write(LEVEL, this.level ? `${this.level},${Math.round(this.good)}` : null); }
  playing(on) {
    if (on === this.on) return;
    this.on = on;
    if (on) { this.at = this.now(); this.write(MARK, '1'); return; }
    this.write(MARK, null);
    this.good += Math.max(0, (this.now() - this.at) / 1000);
    if (this.level && this.good > WELL) { this.level--; this.good = 0; } // (counts from the next start on)
    if (this.level) this.keep(); else this.write(LEVEL, null);
  }
  wipe() { this.playing(false); }
}
