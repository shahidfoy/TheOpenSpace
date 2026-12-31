// A SHORT WAIT: a small ring that turns in the bottom right corner, with a word for what is coming. For what takes a moment and
// has no loading picture of its own (dropLoader.js has one): a door into an arcade, a screen that is fetched when first opened.
//
//   const done = busy.start('GiGO Shibuya'); … done();        busy.during(promise, 'Missions')  (gives the promise back)
//
// Nothing shows for the first LATE ms: most of these are over by then, and a flash of a ring makes them look slow. Both that and the
// turning are left to the browser's compositor (busy.css), so it comes, and keeps turning, while the page itself is hard at work.
import './busy.css';

const LINGER = 260; // ms it takes to go
class Busy {
  constructor() { this.jobs = new Map(); this.n = 0; this.el = null; }
  get active() { return this.jobs.size > 0; }
  // what: a word or two. Gives back what ends it (as often as you like)
  start(what = '') {
    const id = ++this.n; this.jobs.set(id, what); this.show();
    return () => { if (this.jobs.delete(id)) this.show(); };
  }
  during(promise, what) { const end = this.start(what); promise.then(end, end); return promise; }
  show() {
    if (typeof document === 'undefined') return;
    if (!this.el) { this.el = Object.assign(document.createElement('div'), { className: 'busy-spin', innerHTML: '<i></i><span></span>' }); this.el.setAttribute('role', 'status'); }
    const el = this.el; clearTimeout(this.gone);
    if (!this.jobs.size) { el.classList.remove('on'); this.gone = setTimeout(() => el.remove(), LINGER); return; }
    if (!el.isConnected) document.body.appendChild(el);
    el.lastChild.textContent = [...this.jobs.values()].at(-1) || 'Loading'; el.classList.add('on'); // (the latest: what you asked for just now)
  }
}
export const busy = new Busy();
