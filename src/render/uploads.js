import * as THREE from 'three';

// BIG SHAPES GO TO THE GPU A PIECE AT A TIME. A street tile is forty megabytes of points, and three sends all of it in the
// frame that first shows it: half a second to two seconds in which nothing moved. Here the room for it is made at once and
// it is filled over the next frames, so many megabytes in each; until all of a shape has arrived it is not drawn
// (patient.js asks). Small ones and those that change all the time go as they always did.
const NONE = new THREE.BufferGeometry();
const BIG = 384 * 1024, PIECE = 1 << 20;

const jobs = new WeakMap(); // the numbers being sent → their job
const freeing = function () { const j = jobs.get(this.array); if (j && !j.done) this.late = j; this.array = null; };
// (for an attribute's onUpload: let go of its array once it has been handed over)
export const freeArray = freeing;
// The same for one that may be there already: `noted` as its onUpload remembers that it went, and `letGo` later frees it at
// once, or as it goes. (Marked as changed only to hear of it, all of it was sent a second time: 40 MB a tile)
// (one changed since it went is let go only once that has gone too: freed before, three found nothing to send, and not one
// frame was drawn any more)
export const noted = function () { this.sent = true; this.sentAt = this.version; };
export const letGo = (a) => { if (a.sent && a.sentAt === a.version) freeing.call(a); else a.onUpload(freeing); };

// GIVEN BACK AT ONCE. Numbers nobody asks for again stay in memory until the browser next tidies up, and with a city coming
// in that was a gigabyte of them. For ones that are certainly done with: whoever still held them would find them empty. Not
// those still on their way to the card. (An older browser can't, and tidies up in its own time)
export const giveBack = (a) => {
  const b = ArrayBuffer.isView(a) ? a.buffer : null, j = b && jobs.get(a);
  if (!b?.transfer || !b.byteLength || (j && !j.done)) return 0;
  const n = b.byteLength;
  b.transfer(0);
  return n;
};

export function uploads(renderer) {
  const gl = renderer.getContext(), data = gl.bufferData.bind(gl), sub = gl.bufferSubData.bind(gl), bind = gl.bindBuffer.bind(gl), drop = gl.deleteBuffer.bind(gl);
  const U = { on: true, queue: [], left: 0, begun: 0 }, of = new Map();
  gl.bufferData = (target, a, usage, ...more) => {
    if (!U.on || more.length || usage !== gl.STATIC_DRAW || !ArrayBuffer.isView(a) || a.byteLength < BIG || (target !== gl.ARRAY_BUFFER && target !== gl.ELEMENT_ARRAY_BUFFER)) return data(target, a, usage, ...more);
    const buffer = gl.getParameter(target === gl.ARRAY_BUFFER ? gl.ARRAY_BUFFER_BINDING : gl.ELEMENT_ARRAY_BUFFER_BINDING); // (kept by the page itself: nothing is waited for)
    data(target, a.byteLength, usage);
    const j = { buffer, bytes: new Uint8Array(a.buffer, a.byteOffset, a.byteLength), at: 0, done: false };
    jobs.set(a, j); of.set(buffer, j); U.queue.push(j); U.left += a.byteLength; U.begun++;
  };
  const end = (j) => { U.left -= j.bytes ? j.bytes.length - j.at : 0; j.done = true; j.bytes = null; of.delete(j.buffer); j.buffer = null; };
  gl.deleteBuffer = (b) => { const j = of.get(b); if (j) end(j); drop(b); };
  // IS THE CARD BEHIND? Now and then its driver stops for a second or more, over a new shader or another program's work;
  // whoever hands it a picture or points then waits for all of that. A mark goes in with every frame, and while the last
  // but one hasn't come out again after a while, what can wait does (three seconds at the most).
  const marks = [];
  let since = 0, asked = 0, opened = 0, probe = null;
  U.frame = (loading) => {
    const now = performance.now();
    while (marks.length && gl.getSyncParameter(marks[0].s, gl.SYNC_STATUS) === gl.SIGNALED) gl.deleteSync(marks.shift().s);
    U.busy = marks.length > 0 && (now - marks[0].t > (loading ? 350 : 120) || (!loading && marks.length > 4));
    if (!U.busy) since = 0; else { since ||= now; if (now - since > 3000) U.busy = false; else U.held = (U.held || 0) + 1; }
    // (nor while a shader is being made, which patient.js says: but not for ever)
    if (!U.making) asked = 0; else asked ||= now;
    // (and the first moment in the open, when the loading picture goes and the browser lays out its screen anew)
    if (loading) opened = 0; else opened ||= now;
    U.wait = U.busy || (U.making && now - asked < 3000) || (!loading && now - opened < 1500);
    U.late = marks.length ? now - marks[0].t : 0; // (how far behind it is, in ms)
    if (marks.length < 8) { const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (s) marks.push({ s, t: now }); }
  };
  // for one picture at a time, from outside the frame: has the card just answered? Asked and, some moments later, heard
  U.clear = () => {
    if (U.wait) return false;
    if (!probe) { probe = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); return !probe; }
    if (gl.getSyncParameter(probe, gl.SYNC_STATUS) !== gl.SIGNALED) return false;
    gl.deleteSync(probe); probe = null;
    return true;
  };
  // so many bytes of it now
  U.send = (most) => {
    if (U.wait) return;
    while (U.queue.length && most > 0) {
      const j = U.queue[0];
      if (j.done) { U.queue.shift(); continue; }
      const n = Math.min(PIECE, j.bytes.length - j.at);
      bind(gl.COPY_WRITE_BUFFER, j.buffer);
      sub(gl.COPY_WRITE_BUFFER, j.at, j.bytes, j.at, n);
      j.at += n; U.left -= n; most -= n;
      if (j.at >= j.bytes.length) { end(j); U.queue.shift(); }
    }
    bind(gl.COPY_WRITE_BUFFER, null);
  };
  // SENT UNSEEN. What is let go once the card has it (letGo, freeing) stayed for good if you never looked its way: half a
  // gigabyte in a big city. So those shapes are sent when there is nothing else to send, a shape at a time. three sends
  // whatever a camera sees, and the list of its triangles only as it draws them: here a mesh that draws none, in a scene of
  // its own
  const unseen = [];
  let stage = null;
  const setStage = () => {
    stage = { ready: false, scene: new THREE.Scene(), cam: new THREE.Camera(), to: new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }), mesh: new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false })) };
    stage.mesh.frustumCulled = false; stage.scene.add(stage.mesh);
    const was = renderer.getRenderTarget();
    renderer.setRenderTarget(stage.to);
    renderer.compileAsync(stage.scene, stage.cam).then(() => { stage.ready = true; }); // (asked of it before that, the card kept the page waiting: 1.7 s)
    renderer.setRenderTarget(was);
  };
  U.unseen = (root) => { if (!stage) setStage(); root.traverse((o) => { if (o.isMesh && o.geometry && !o.isInstancedMesh && holds(o.geometry) && !unseen.includes(o.geometry)) { unseen.push(o.geometry); o.geometry.addEventListener('dispose', gone); } }); };
  // (taken down while it waited its turn: a part of it had gone and been let go, and could never be sent again)
  const gone = (e) => { const i = unseen.indexOf(e.target); if (i >= 0) { unseen.splice(i, 1); if (!i) tries = 0; } };
  const held = (a) => a.isBufferAttribute && a.array && a.onUploadCallback === freeing;
  const holds = (g) => (g.index && held(g.index)) || Object.values(g.attributes).some(held);
  // (one goes in two or three: its points, and its triangles once those have arrived. What is still held after that was on the
  // card before anyone asked to hear of it, and never goes: asked two hundred times each, a few dozen of them kept a gigabyte of
  // the city waiting behind them for a minute)
  const TRIES = 8;
  let tries = 0;
  // is the card up with what it was given? (Something from across the city is nearly always still on its way)
  U.calm = () => !U.busy && U.late < 150;
  // (several small ones in a frame: one at a time, the thousands of a big city's stations took minutes)
  U.idle = () => {
    const t0 = performance.now();
    for (let n = 0; n < 8 && !U.wait && !U.queue.length && stage?.ready && performance.now() - t0 < 1.2; n++) if (!sendOne()) return;
  };
  const sendOne = () => {
    let g = null;
    while (unseen.length && !g) { if (holds(unseen[0]) && tries < TRIES) g = unseen[0]; else { unseen.shift(); tries = 0; } }
    tries++; // (what cannot go is left be)
    if (!g) return false;
    const was = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate;
    const { start, count } = g.drawRange;
    stage.mesh.geometry = g; g.setDrawRange(0, 0);
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(stage.to);
    try { renderer.render(stage.scene, stage.cam); } catch (e) { tries = 1e9; console.warn('a shape could not be sent ahead', e); }
    renderer.setRenderTarget(was);
    renderer.shadowMap.autoUpdate = auto;
    stage.mesh.geometry = NONE; g.setDrawRange(start, count);
    return true;
  };
  const late = (a) => { const j = a && (a.late || (a.array && jobs.get(a.array))); if (!j) return false; if (j.done) { a.late = null; return false; } return true; };
  // is all of a shape there?
  U.whole = (g) => {
    if (!U.queue.length) return true;
    if (late(g.index)) return false;
    for (const k in g.attributes) if (late(g.attributes[k])) return false;
    return true;
  };
  return U;
}
