// Makes public/ryfts/<name>.bin out of forms/<name>.mjs: node scripts/ryft-sculpt/build.mjs [name …] (all of them without a name; each in its own thread)
import { Worker, isMainThread, workerData } from 'node:worker_threads'; import { readdirSync, writeFileSync, mkdirSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
const here = new URL('./', import.meta.url), out = new URL('../../public/ryfts/', import.meta.url);
if (isMainThread) {
  mkdirSync(out, { recursive: true }); const L = process.argv.slice(2).length ? process.argv.slice(2) : readdirSync(new URL('forms/', here)).map((f) => f.replace('.mjs', '')), queue = [...L];
  await Promise.all(Array.from({ length: Math.min(8, L.length) }, async () => { for (let n; (n = queue.shift());) await new Promise((ok) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: n }); w.on('error', (e) => { console.log(n, 'FAILED', e.stack?.slice(0, 500)); process.exitCode = 1; ok(); }); w.on('exit', ok); }); }));
} else {
  const t = Date.now(), { sculpt, pack } = await import('./kit.mjs'), { default: form } = await import(`./forms/${workerData}.mjs`), m = await sculpt(form()), b = pack(m); writeFileSync(new URL(`${workerData}.bin`, out), b);
  console.log(`${workerData}: ${m.I.length / 3} triangles, ${m.V.p.length / 3} corners, ${Math.round(b.length / 1024)} KB, ${((Date.now() - t) / 1000).toFixed(1)} s`);
}
