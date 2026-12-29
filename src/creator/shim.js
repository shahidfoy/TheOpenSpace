// A page's canvas, for the builder inside a worker (worker.js), which has no page: loaded before anything else there
if (typeof document === 'undefined') {
  const C = OffscreenCanvas; C.prototype.toBlob = function (done, type, quality) { this.convertToBlob({ type, quality }).then(done, () => done(null)); };
  globalThis.window = globalThis; globalThis.HTMLCanvasElement = C; globalThis.document = { createElement: (n) => { if (n !== 'canvas') throw new Error('no ' + n + ' in a worker'); return new C(1, 1); } };
}
