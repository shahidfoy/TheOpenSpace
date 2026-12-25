// HOW SHARP THE PICTURE CAN BE. When the game runs slow, fewer pixels help only if the graphics card is the slow part. In
// a busy city it is mostly this program getting the frame ready, and a coarser picture there is only a blurry one. No
// clock in a browser tells the two apart for certain (the card's own counts the time it waits for us), so it is tried
// out: fewer pixels for a moment, kept if the game got faster for it, put back if not, and then left alone for a while.
//
// next() is asked every couple of seconds. fps: over that time; busy: the milliseconds a frame takes our own program;
// pr: the pixel ratio now, between min and max; goal: the frame rate to hold; phone: hold it at any price.
// Returns { pr, wait }: the ratio to use, and how long to leave it (ms).
const GAIN = 1.06; // how much faster counts as faster
export class PixelBudget {
  constructor() { this.reset(); }
  reset() { this.trial = null; this.raised = null; this.quietTill = 0; this.fullTill = 0; this.patience = 60000; }

  next({ fps, busy, now, pr, min, max, goal, phone }) {
    const keep = { pr, wait: 0 }, to = (v, wait) => ({ pr: Math.min(max, Math.max(min, v)), wait });
    if (fps <= 8) { this.trial = this.raised = null; return keep; } // (a throttled background tab: the browser, not the card)
    // (a phone holds 30 fps: it gives up pixels under 28 and takes them back over 40. Its card is the slow part)
    if (phone) return fps < goal * 0.8 && pr > min ? to(pr - 0.15, 3000) : fps > goal * 1.35 && pr < max ? to(pr + 0.1, 5000) : keep;

    // a trial running: did fewer pixels make it faster?
    if (this.trial) {
      const T = this.trial;
      if (fps > T.fps * GAIN) { this.trial = null; this.patience = 60000; }
      else if (T.steps < 2 && pr > min) { T.steps++; return to(pr - 0.15, 500); } // (a screen's fixed rhythm can hide the first step)
      else { // no: back to where it was, and not again for a while (longer each time)
        this.trial = null; this.quietTill = now + this.patience; this.patience = Math.min(480000, this.patience * 2);
        return to(T.pr, 500);
      }
    }
    const slow = fps < goal * 0.8;
    // more pixels a moment ago: did that make it slower?
    if (this.raised) {
      const Q = this.raised;
      this.raised = null;
      if (fps * GAIN < Q.fps && fps < goal * 0.97) { this.fullTill = now + 60000; return to(Q.pr, 3000); }
      if (slow) this.quietTill = Math.max(this.quietTill, now + 60000); // (no slower for it: it isn't the pixels, so on up)
    }
    const ours = busy * 1.25 > 1000 / fps; // (nearly the whole frame is our own work)
    if (slow && !ours && now > this.quietTill && pr > min) { this.trial = { fps, pr, steps: 1 }; return to(pr - 0.15, 500); }
    // pixels given up are taken back once there is time to spare, or once they are not what costs it (at the least it can
    // draw and still slow, it looks now and then: you may have come from open country into a city since)
    if (pr < max && now > this.fullTill && (fps > goal * 0.97 || ours || now < this.quietTill || (slow && pr <= min))) { this.raised = { fps, pr }; return to(pr + 0.1, 500); }
    return keep;
  }
}

// AND WHEN FEWER PIXELS ARE NOT ENOUGH, on a phone: a little less of the city, a step at a time. Asked with next(), after the
// pixels are settled; returns 0 (all of it), 1 or 2, which the street furniture's reach and how many people are drawn in full
// go by (kitTiers.js, crowdModels.js, npcVrm.js). A step down after six slow seconds, a step back only after a long quick stretch at full
// sharpness, and each time that turns out too soon it waits twice as long: no going back and forth. The light never changes.
export class Ease {
  constructor() { this.reset(); }
  reset() { this.level = 0; this.slow = this.quick = 0; this.till = 0; this.backAt = -1e9; this.patience = 30000; }
  next({ fps, busy, now, goal, atLeast, atMost }) {
    if (fps <= 8 || now < this.till) return this.level; // (a tab in the background; or it has only just changed)
    const slow = fps < goal * 0.8 && (atLeast || busy * 1.25 > 1000 / fps);
    this.slow = slow ? this.slow + 1 : 0;
    if (!(fps > goal * 1.5 && atMost)) this.quick = 0; else if (!this.quick) this.quick = now;
    if (this.slow >= 3 && this.level < 2) {
      if (now - this.backAt < 90000) this.patience = Math.min(960000, this.patience * 2);
      this.level++; this.slow = this.quick = 0; this.till = now + 10000;
    } else if (this.level && this.quick && now - this.quick > this.patience) { this.level--; this.backAt = now; this.slow = this.quick = 0; this.till = now + 10000; }
    return this.level;
  }
}
