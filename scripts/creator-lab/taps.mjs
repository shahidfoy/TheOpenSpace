// Do Run, Whole and Head answer to a real finger and a real mouse? node scripts/creator-lab/taps.mjs [port]
import { chrome } from './chrome.mjs';
const c = await chrome({ port: +(process.argv[2] || 9411) }), wait = (ms) => new Promise((k) => setTimeout(k, ms)); let bad = 0;
try {
  for (const [name, w, h, mobile] of [['phone upright', 390, 844, true], ['phone on its side', 844, 390, true], ['small phone', 360, 640, true], ['desktop', 1280, 800, false]]) {
    const p = await c.page('http://localhost:5173/scripts/creator-lab/long.html', { w, h, dpr: 2, mobile }); await p.until('document.title==="ready" && idle()', 90000);
    const at = (q) => p.run(`(() => { const b = document.querySelector(${JSON.stringify(q)}).getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2, t = document.elementFromPoint(x, y); return [x, y, t.tagName + '.' + t.className]; })()`);
    const tap = async (q) => { const [x, y, top] = await at(q); if (mobile) { await p.cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await p.cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); } else for (const type of ['mousePressed', 'mouseReleased']) await p.cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); await wait(400); return top; };
    const said = [], B = '.chc-views ', see = (k, ok, top) => { said.push(`${k} ${ok ? 'ok' : 'NO (the tap lands on ' + top + ')'}`); if (!ok) bad++; };
    let t = await tap(B + '[data-v=head]'); see('Head', await p.run('C.stage.view === "head"'), t); t = await tap(B + '[data-v=full]'); await p.run('0'); see('Whole', await p.run('C.stage.view === "full" && document.querySelector(".chc-views [data-v=full]").getAttribute("aria-pressed") === "true"'), t);
    t = await tap(B + '[data-a=run]'); see('Run', await p.run('C.stage.moving'), t); t = await tap(B + '[data-a=run]'); see('Run again', !(await p.run('C.stage.moving')), t);
    // and the figure is still turned by a finger beside them
    const yaw = await p.run('C.stage.yaw'), [sx, sy] = await p.run('(() => { const b = document.querySelector(".chc-stage").getBoundingClientRect(); return [b.x + b.width * .4, b.y + b.height * .4]; })()');
    if (mobile) { await p.cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: sx, y: sy }] }); for (let i = 1; i < 8; i++) await p.cdp('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: sx + i * 10, y: sy }] }); await p.cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); } else { await p.cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x: sx, y: sy, button: 'left', clickCount: 1 }); for (let i = 1; i < 8; i++) await p.cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: sx + i * 10, y: sy, button: 'left', buttons: 1 }); await p.cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: sx + 70, y: sy, button: 'left', clickCount: 1 }); }
    see('Turning', Math.abs(await p.run('C.stage.yaw') - yaw) > .2, ''); console.log(name + ':', said.join(', ')); await p.run('C.leave()');
  }
} catch (e) { console.log('FAILED', String(e).slice(0, 500)); bad++; } finally { await c.close(); } process.exit(bad ? 1 : 0);
