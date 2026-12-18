// THE PERFORMANCE OVERLAY (?perf=1): frame rate, frame time, draw calls, triangles, GPU resources and JS memory,
// checked against the budgets in docs/EARTH_GAME_PLAN.md. Numbers over budget turn red.

const BUDGET = { phone: { fps: 30, calls: 250 }, desktop: { fps: 60, calls: 600 } };

export class PerfOverlay {
  constructor(root, app) {
    this.app = app;
    this.el = document.createElement('div');
    this.el.className = 'perf';
    root.appendChild(this.el);
    this.n = 0; this.t = 0; this.worst = 0;
    this.b = matchMedia('(pointer: coarse)').matches ? BUDGET.phone : BUDGET.desktop;
    app.renderer.info.autoReset = false; // count the whole frame (scene plus every post pass), reset after reading
    this.last = { calls: 0, tris: 0 };
  }

  frame(dt) {
    const ri = this.app.renderer.info;
    this.last = { calls: ri.render.calls, tris: ri.render.triangles }; // the frame just drawn
    ri.reset();
    this.n++; this.t += dt; this.worst = Math.max(this.worst, dt);
    if (this.t < 0.5) return;
    const fps = this.n / this.t, info = this.app.renderer.info, mem = performance.memory;
    const bad = (v, ok) => (ok ? '' : ' class="over"');
    const calls = this.last.calls;
    this.el.innerHTML = [
      `<b${bad(0, fps >= this.b.fps - 2)}>${fps.toFixed(0)} fps</b> <span>worst ${(this.worst * 1000).toFixed(0)} ms</span>`,
      `<span${bad(0, calls <= this.b.calls)}>${calls} calls</span> <span>${(this.last.tris / 1000).toFixed(0)}k tris</span>`,
      `<span>${info.memory.geometries} geo · ${info.memory.textures} tex · ${info.programs?.length ?? 0} prog</span>`,
      mem ? `<span>${(mem.usedJSHeapSize / 1048576).toFixed(0)} MB heap</span>` : '',
      `<span>${this.app.quality} · ${(this.app.renderer.getPixelRatio()).toFixed(2)}x</span>`,
    ].join('<br>');
    this.n = 0; this.t = 0; this.worst = 0;
  }
}
