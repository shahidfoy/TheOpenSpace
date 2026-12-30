// A ROW THAT RUNS OFF THE SIDE, FOR A MOUSE: the wheel moves it along, and so does pulling it by hand (fingers can already).
// A pull is no click on what lay under the pointer. Does nothing while the row fits.
export function sideScroll(el) {
  const over = () => el.scrollWidth - el.clientWidth > 2 && /auto|scroll/.test(getComputedStyle(el).overflowX) && !(el.scrollHeight - el.clientHeight > 2 && /auto|scroll/.test(getComputedStyle(el).overflowY));
  let from = null, pulled = false;
  el.addEventListener('wheel', (e) => { if (!over() || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; e.preventDefault(); el.scrollLeft += e.deltaMode ? e.deltaY * 30 : e.deltaY; }, { passive: false });
  el.addEventListener('pointerdown', (e) => { pulled = false; from = e.pointerType === 'mouse' && e.button === 0 && over() ? { x: e.clientX, at: el.scrollLeft } : null; });
  addEventListener('pointermove', (e) => { if (!from) return; if (!e.buttons) { from = null; return; } const d = e.clientX - from.x; if (Math.abs(d) > 5) pulled = true; if (pulled) el.scrollLeft = from.at - d; });
  addEventListener('pointerup', () => { from = null; });
  el.addEventListener('click', (e) => { if (pulled) { e.preventDefault(); e.stopPropagation(); pulled = false; } }, true);
  el.addEventListener('dragstart', (e) => e.preventDefault());
}
