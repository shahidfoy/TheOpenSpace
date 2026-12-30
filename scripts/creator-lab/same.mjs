// A choice that needs nothing built (only the height, or back to what is there already), and then one that does: is the second one still made?
// It once was not: the creator thought itself busy for ever, and nothing chosen after that was loaded.  node scripts/creator-lab/same.mjs [port]
import { chrome } from './chrome.mjs';
const c = await chrome({ port: +(process.argv[2] || 9431) }), wait = (ms) => new Promise((k) => setTimeout(k, ms)); let bad = 0;
try {
  const p = await c.page('http://localhost:5173/scripts/creator-lab/long.html', { w: 1060, h: 700 }); await p.until('document.title==="ready"', 60000);
  const at = async () => JSON.parse(await p.run('JSON.stringify([C.stage.now, !!C.stage.work, !!C.stage.want])'));
  const step = async (what, set, change) => { const was = await at(); await p.run(`{ C.r = { ...C.r, ${set} }; C.stage.show(C.r); 0 }`); for (let i = 0; i < 120; i++) { await wait(250); const n = await at(); if (!n[1] && !n[2] && (n[0] !== was[0]) === change) break; } const n = await at(), ok = !n[1] && !n[2] && (n[0] !== was[0]) === change; if (!ok) bad++; console.log(ok ? 'ok  ' : 'BAD ', what, n[1] ? '(still "busy")' : ''); };
  await step('another top', "top: 'Vest'", true); await step('only the height', 'height: 1.06', false); await step('another top after that', "top: 'Hoodie'", true); await step('the very same again', '', false); await step('other trousers after that', "bottom: 'Leggings'", true);
} catch (e) { bad++; console.log('FAILED', String(e).slice(0, 300)); } finally { await c.close(); }
console.log(bad ? 'BAD' : 'GOOD'); process.exitCode = bad ? 1 : 0;
