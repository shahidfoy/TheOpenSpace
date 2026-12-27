// A steady beat that goes on while the page is behind another one (a browser stops drawing it there, and the mission
// everybody is in may be running on this machine): from a worker, which is left alone.
export function ticker(ms, fn) {
  let w = null, id = null, last = performance.now();
  const beat = () => { const now = performance.now(), dt = (now - last) / 1000; last = now; fn(dt); };
  try {
    const url = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${ms})`], { type: 'text/javascript' }));
    w = new Worker(url); URL.revokeObjectURL(url); w.onmessage = beat; w.onerror = () => { w.terminate(); w = null; id ??= setInterval(beat, ms); };
  } catch { id = setInterval(beat, ms); }
  return () => { w?.terminate(); clearInterval(id); w = id = null; };
}
