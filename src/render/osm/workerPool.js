// WORKERS THAT GO HOME. One that has cut a city out of its map data and is asked nothing more keeps much of what it worked
// with: the browser is slow to tidy up where nothing happens. With a city at rest, that was three quarters of a gigabyte. So a
// job goes to one that is free, the first of them first, rather than round them all; and one with nothing to do for a few
// seconds is closed, and started afresh (a tenth of a second or so, beside the game) when there is work again.
// Each job is answered by one message.
//   const P = workerPool({ make: () => new Worker(…), most: 3, answer: (e) => … }); P.postMessage(job)
export function workerPool({ make, most = 1, idle = 5000, answer }) {
  const all = Array.from({ length: most }, () => ({ w: null, jobs: 0, timer: 0 }));
  const close = (s) => { clearTimeout(s.timer); s.timer = 0; s.w?.terminate(); s.w = null; s.jobs = 0; };
  const start = (s) => {
    s.w = make();
    s.w.onmessage = (e) => {
      if (--s.jobs <= 0) { s.jobs = 0; clearTimeout(s.timer); s.timer = setTimeout(close, idle, s); }
      answer(e);
    };
  };
  return {
    postMessage(job, move) {
      // (the least busy, and of those the first: one that runs already before one that would have to be started)
      let s = all[0];
      for (const q of all) if (q.jobs < s.jobs || (q.jobs === s.jobs && q.w && !s.w)) s = q;
      clearTimeout(s.timer); s.timer = 0;
      if (!s.w) start(s);
      s.jobs++;
      s.w.postMessage(job, move || []);
    },
    get running() { return all.filter((s) => s.w).length; },
  };
}
