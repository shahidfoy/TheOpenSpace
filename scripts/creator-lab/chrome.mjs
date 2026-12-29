// A Chrome of our own for taking pictures: no window, its own empty profile, closed again afterwards. (Node talks to it by its debugging port)
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
export async function chrome({ port = 9333 } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'film-')), exe = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const p = spawn(exe, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, '--no-first-run', '--mute-audio', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', 'about:blank'], { stdio: 'ignore' });
  const at = `http://127.0.0.1:${port}`; for (let i = 0; i < 60; i++) { try { await (await fetch(at + '/json/version')).json(); break; } catch { await new Promise((k) => setTimeout(k, 250)); } }
  const page = async (url, { w = 1080, h = 1350, dpr = 1, mobile = false, before = '' } = {}) => {
    const t = await (await fetch(`${at}/json/new?about:blank`, { method: 'PUT' })).json(), ws = new WebSocket(t.webSocketDebuggerUrl), wait = new Map(); let n = 0; const log = []; await new Promise((k) => { ws.onopen = k; });
    ws.onmessage = ({ data }) => { const m = JSON.parse(data); if (m.id) { const [ok, no] = wait.get(m.id); wait.delete(m.id); m.error ? no(new Error(m.error.message)) : ok(m.result); } else if (m.method === 'Runtime.exceptionThrown') log.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') log.push(m.params.args.map((a) => a.value || a.description).join(' ')); };
    const cdp = (method, params = {}) => new Promise((ok, no) => { wait.set(++n, [ok, no]); ws.send(JSON.stringify({ id: n, method, params })); });
    await cdp('Page.enable'); await cdp('Runtime.enable'); await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile }); if (mobile) await cdp('Emulation.setTouchEmulationEnabled', { enabled: true }); if (before) await cdp('Page.addScriptToEvaluateOnNewDocument', { source: before }); await cdp('Page.navigate', { url });
    const run = async (expression) => { const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
    const shot = async (file, quality = 95) => fs.writeFileSync(file, Buffer.from((await cdp('Page.captureScreenshot', { format: 'jpeg', quality })).data, 'base64'));
    return { cdp, run, shot, log, until: async (e, ms = 60000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await run(e)) return true; } catch { /* (not there yet) */ } await new Promise((k) => setTimeout(k, 150)); } throw new Error('never: ' + e + '\n' + log.slice(-4).join('\n')); } };
  };
  return { page, close: async () => { p.kill(); await new Promise((k) => setTimeout(k, 800)); try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* (still held: it is in the temporary folder) */ } } };
}
