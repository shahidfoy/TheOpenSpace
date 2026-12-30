// The character creator by itself, for long.mjs to use for a long time. (every worker it starts is noted, so that one can be stopped under it)
const Real = Worker; window.made = []; window.Worker = class extends Real { constructor(...a) { if (window.updated && /creator/.test(String(a[0]))) a[0] = '/nothing-here.js'; super(...a); this.at = String(a[0]).slice(0, 90); made.push(this); } };
const { Creator } = await import('../../src/ui/creator/creator.js');
window.start = () => { window.C = new Creator({}, { id: null, saved: (id) => { window.savedAs = id; }, dropped() {}, done() { window.left = true; } }); };
start(); let t = performance.now(); const go = (n) => { window.C.el && C.frame(Math.min(.05, (n - t) / 1000)); t = n; requestAnimationFrame(go); }; requestAnimationFrame(go);
// (the middle of Run, Whole or Head, and what a finger there would touch)
window.spot = (n) => { const b = document.querySelectorAll('.chc-views button')[n].getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2, t = document.elementFromPoint(x, y); return [x, y, `${t.tagName}.${t.className}`]; };
window.idle = () => !C.stage.work && C.stage.now; document.title = 'ready';
