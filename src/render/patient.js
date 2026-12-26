// NOTHING WAITS FOR A SHADER. The graphics chip's driver takes from a twentieth of a second to several seconds to make a
// shader; the browser does that on other threads, but three asks for the result the first time a material is drawn, and
// the whole game stood still until it was there (33 s in one go on a first drop into New York). Here a thing whose
// shader isn't ready is left out of the picture until it is, or, if it had another one before (the lamps came on, the fog
// changed), goes on being drawn with that. And no more than a few are begun in any one frame, the most important first.
//
//   const P = patient(renderer, uploads(renderer))
//   P.live                              the scenes it looks after (a full-screen pass, or a picture drawn only once, waits as ever)
//   P.begin(scene, { hero, loading })   per frame, before drawing: what is about to be drawn
//   P.missing                           how many materials the last frame had to leave out
//   P.ahead(camera, target)             begins the shaders of what is in the scene but not in view yet
//   P.ready(object, camera, target)     a promise: everything that object is made of can be drawn
//
// A material may also be made of several (material.userData.parts), each drawing its own share of the same mesh
// (shading/facade.js: one shader for all kinds of building took thirty seconds to make, four small ones take four).
import * as THREE from 'three';

const WAIT = new Error('a shader is not ready'); // (one for all, thrown and caught here: a new one each time costs a stack trace)
const kindOf = (o) => (o.isBatchedMesh ? 'b' : o.isInstancedMesh ? (o.instanceColor ? 'ic' : 'i') : o.isSkinnedMesh ? 's' : 'm') + (o.morphTargetInfluences ? 'm' : '');
const mapGet = Map.prototype.get;

export function patient(renderer, sending) {
  const props = renderer.properties, draw = renderer.renderBufferDirect, programs = renderer.info.programs;
  const P = {
    on: true, missing: 0, begun: 0, frame: 0, live: new Set(), hero: null, loading: false,
    spent: 0, budget: 4, left: new Set(), rank: 9, owed: 0,
  };
  let now = null, kind = 'm', shadow = false; // (what is being drawn at this moment, for the hooks below)
  const over = () => P.spent >= P.budget;

  // is it made yet? asked once a frame at the most
  const made = (p) => {
    if (p.done) return true;
    if (p.asked === P.frame) return false;
    p.asked = P.frame;
    return (p.done = p.isReady());
  };
  // every new program: whoever asks for its uniforms (which is what waits) while it isn't made yet is sent away
  programs.push = function (p) {
    const get = p.getUniforms;
    p.kind = kind; P.begun++;
    p.getUniforms = function () {
      if (now && !made(p)) throw WAIT;
      p.getUniforms = get;
      return get.call(p);
    };
    return Array.prototype.push.call(programs, p);
  };

  const rankOf = (m, o) => {
    if (/^(osm-(building|road|walk|ground)|terrain)/.test(m.name)) return 0;
    for (let q = o; q; q = q.parent) if (q === P.hero) return 1;
    return 2;
  };
  const leaveOut = (m, M, o) => { M.rank ??= rankOf(m, o); if (!shadow) P.left.add(m); };

  function one(camera, scene, geometry, material, object, group) {
    const M = props.get(material), had = M.currentProgram;
    if (M.next) { // (a newer one was on its way)
      if (M.next.usedTimes > 0 && made(M.next) && !over()) { M.currentProgram = M.next; M.uniformsList = null; M.next = null; }
      else if (!had || had === M.next || had.kind !== kindOf(object)) { if (M.next.usedTimes > 0) { leaveOut(material, M, object); return; } M.next = null; }
    } else if (!had) {
      M.rank ??= rankOf(material, object);
      if (over() || sending.busy || (P.loading && M.rank > P.rank)) { leaveOut(material, M, object); return; }
    }
    if (M.owed && !over()) { M.owed = false; M.__version = -1; } // (ask again)
    // a material's own list of programs: a missing one is made only while there is time for it this frame
    if (M.programs && !M.programs.patient) {
      M.programs.patient = true;
      M.programs.get = function (key) {
        const p = mapGet.call(this, key);
        if (p || !now || !over()) return p;
        const old = now.currentProgram;
        if (!old?.done || old.kind !== kind) { now.owed = true; throw WAIT; }
        now.owed = true; P.owed++;
        return old;
      };
    }
    const n = P.begun, t = performance.now(), fresh = !M.currentProgram?.used;
    now = M; kind = kindOf(object);
    try { draw(camera, scene, geometry, material, object, group); if (M.currentProgram) M.currentProgram.used = true; }
    catch (e) {
      if (e !== WAIT) { if (!M.odd) return void (now = null, M.odd = true, console.error('draw', material.name, e)); now = null; return; }
      const next = M.currentProgram;
      if (M.owed) { M.__version = -1; leaveOut(material, M, object); }
      else if (had && had !== next && had.done && had.kind === kind) { // (as it was, until the new one is there)
        M.next = next; M.currentProgram = had; M.uniformsList = null;
        try { draw(camera, scene, geometry, material, object, group); } catch { leaveOut(material, M, object); }
      } else { M.next = next; leaveOut(material, M, object); }
    } finally { now = null; }
    if (P.begun !== n || fresh) P.spent += performance.now() - t;
    if (M.owed) M.programVariants?.clear();
  }

  // Things of one such material come one after another, and are drawn part by part, not thing by thing: every change of
  // part sends the chip all its settings again (a hundred city blocks in view made four hundred changes a frame)
  let held = [], spare = [];
  const flush = () => {
    if (!held.length) return;
    const H = held, parts = H[0].material.userData.parts;
    held = spare; spare = H;
    for (let i = 0; i < parts.length; i++) for (const h of H) {
      const R = h.shares;
      if (!R) one(h.camera, h.scene, h.geometry, parts[i], h.object, h.group);
      else for (const g of R[i]) one(h.camera, h.scene, h.geometry, parts[i], h.object, g);
    }
    H.length = 0;
  };
  const aim = renderer.setRenderTarget;
  renderer.setRenderTarget = function (...a) { flush(); return aim.apply(this, a); };
  // (and at the end of a scene, whatever is still held: the last thing in it, which draws nothing itself)
  P.last = () => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); g.setDrawRange(0, 0);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, colorWrite: false }));
    m.name = 'last'; m.frustumCulled = false; m.renderOrder = 1e9; m.onBeforeRender = flush;
    return m;
  };

  renderer.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
    if (held.length && (material !== held[0].material || camera !== held[0].camera)) flush();
    if (P.on && !sending.whole(geometry)) { if (scene !== null) P.unsent++; return; }
    if (!P.on || !P.live.size || (scene !== null && !P.live.has(scene))) {
      const parts = material.userData.parts;
      if (!parts) return draw(camera, scene, geometry, material, object, group);
      for (const p of parts) draw(camera, scene, geometry, p, object, group);
      return;
    }
    shadow = scene === null;
    const parts = material.userData.parts;
    if (!parts) return one(camera, scene, geometry, material, object, group);
    const R = material.userData.shares?.(geometry);
    if (!shadow && !material.transparent) { held.push({ camera, scene, geometry, material, object, group, shares: R }); return; }
    for (let i = 0; i < parts.length; i++) {
      if (!R) one(camera, scene, geometry, parts[i], object, group);
      else for (const g of R[i]) one(camera, scene, geometry, parts[i], object, g);
    }
  };

  P.begin = (scene, { hero = null, loading = false, budget = loading ? 24 : 4 } = {}) => {
    P.frame++; P.scene = scene; P.hero = hero; P.loading = loading; P.budget = budget; P.spent = 0;
    P.missing = P.left.size + (P.unsent > 0 ? 1 : 0); P.unsent = 0;
    sending.frame(loading); sending.send(loading ? 32 << 20 : 3 << 20);
    // (while loading, what matters most is begun first: the rest of the queue waits its turn)
    P.rank = 9;
    for (const m of P.left) { const M = props.get(m); if (!M.currentProgram && M.rank < P.rank) P.rank = M.rank; }
    P.left.clear();
  };

  // begun ahead of being seen. Handed to three's own compile() a few at a time, as if they were a scene
  const list = [], batch = { traverse(f) { for (const o of list) f(o); }, traverseVisible() {} };
  const begin = (objs, camera, target) => {
    list.length = 0;
    for (const o of objs) {
      for (const m of [].concat(o.material)) for (const p of m?.userData.parts || [m]) {
        if (!p || props.get(p).currentProgram) continue;
        list.push(p === o.material ? o : Object.create(o, { material: { value: p } }));
      }
    }
    if (!list.length) return;
    const was = renderer.getRenderTarget(), t = performance.now();
    kind = kindOf(list[0]);
    try { renderer.setRenderTarget(target); renderer.compile(batch, camera, P.scene); } catch (e) { console.warn('shaders ahead', e); } finally { renderer.setRenderTarget(was); }
    P.spent += performance.now() - t;
  };
  const todo = (root, into = []) => {
    const seen = new Set();
    root.traverse((o) => {
      if (!o.material || !(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return;
      for (const m of [].concat(o.material)) if (m && !seen.has(m)) {
        seen.add(m);
        if (m.visible !== false && !(m.userData.parts || [m]).every((p) => props.get(p).currentProgram)) { into.push(o); break; }
      }
    });
    return into;
  };
  let queue = [], looked = 0;
  P.ahead = (camera, target) => {
    if (!P.on || !P.scene || P.rank < 9) return;
    if (!queue.length && performance.now() - looked > 700) { looked = performance.now(); queue = todo(P.scene); }
    P.waiting = queue.length;
    while (queue.length && !over()) begin([queue.shift()], camera, target);
  };
  P.ready = (root, camera, target, most = 6000) => {
    const objs = todo(root), mats = new Set();
    root.traverse((o) => { for (const m of [].concat(o.material || [])) for (const p of m.userData.parts || [m]) mats.add(p); });
    const till = performance.now() + most;
    return new Promise((done) => {
      const step = () => {
        if (performance.now() > till) return done(false);
        while (objs.length && !over()) begin([objs.shift()], camera, target);
        if (!objs.length && [...mats].every((m) => { const p = props.get(m).currentProgram; return !p || p.done || (p.done = p.isReady()); })) return done(true);
        setTimeout(step, 16);
      };
      step();
    });
  };
  return P;
}
