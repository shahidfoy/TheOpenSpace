import { hullMaps, foamMap } from './bootMaps.js';

// what bootMaps.js works out, asked of a worker (one that lives no longer than there is work), or done here if there can
// be none
let worker = null, n = 0;
const waiting = new Map();
const here = (job) => (job.foam ? { foam: foamMap(job.foam) } : hullMaps());
const fail = () => {
  const left = [...waiting.values()];
  waiting.clear(); worker?.terminate(); worker = null;
  for (const [job, done] of left) done(here(job));
};
export function bootJob(job) {
  return new Promise((done) => {
    const id = ++n;
    waiting.set(id, [job, done]);
    try {
      if (!worker) {
        worker = new Worker(new URL('./bootWorker.js', import.meta.url), { type: 'module' });
        worker.onerror = fail;
        worker.onmessage = ({ data }) => {
          const w = waiting.get(data.id);
          waiting.delete(data.id);
          w?.[1](data.out);
          if (!waiting.size) { worker?.terminate(); worker = null; }
        };
      }
      worker.postMessage({ ...job, id });
    } catch { fail(); }
  });
}
// a pause in a long piece of work, so the page can draw and hear you
export const breath = () => new Promise((r) => setTimeout(r, 0));
