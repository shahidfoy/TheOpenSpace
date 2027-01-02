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
//   P.ready(object, camera, target)     a promise: everything that object is made of can be drawn (few: no more than so many
//                                       in the making at once, as the driver takes them one by one, or a function that says how many;
//                                       until: given up when it says so; rest: each is let lie as long again as it took, for the driver's
//                                       own part in it (RIPE): what the browser had by from last time is there at once, and stays so;
//                                       tell: told now and then how much of it is there, 0 to 1;
//                                       other: it is on show in another scene now, and goes on being drawn there as it was)
//
// A material may also be made of several (material.userData.parts), each drawing its own share of the same mesh
// (shading/facade.js: one shader for all kinds of building took thirty seconds to make, four small ones take four).
import * as THREE from 'three';
import { ballOf } from './flatScene.js';
import { sameText } from './chars/onePerson.js';

const WAIT = new Error('a shader is not ready'); // (one for all, thrown and caught here: a new one each time costs a stack trace)
const kindOf = (o) => (o.isBatchedMesh ? 'b' : o.isInstancedMesh ? (o.instanceColor ? 'ic' : 'i') : o.isSkinnedMesh ? 's' : 'm') + (o.morphTargetInfluences ? 'm' : '');
const mapGet = Map.prototype.get;
// MADE IS NOT DONE. The browser says a shader is there, but the graphics chip's own driver is still at work on it, and the
// first thing drawn with it waits for the rest, with the whole game: one to two seconds for a shopfront's. Left alone for a
// moment it is finished without anybody waiting. So while you play, a new one is first used this long after the browser had it (ms)
// (not after it was begun: some take five seconds to be there at all)
export const RIPE = 4000;
const DUSK = 9000; // (and a shadow's: nobody sees one come a few seconds late, and it held the game up for two to five)

export function patient(renderer, sending) {
  const props = renderer.properties, draw = renderer.renderBufferDirect, programs = renderer.info.programs;
  const P = {
    on: true, missing: 0, need: 0, begun: 0, frame: 0, live: new Set(), hero: null, loading: false,
    spent: 0, budget: 4, left: new Set(), rank: 9, owed: 0,
  };
  let now = null, kind = 'm', shadow = false; // (what is being drawn at this moment, for the hooks below)
  const over = () => P.spent >= P.budget;
  const unmade = new Set(); // (begun and not there yet: while the driver is at one, anything handed to the card may have to wait for it)

  // is it made yet? asked once a frame at the most
  const made = (p) => {
    if (p.done) return true;
    if (p.asked === P.frame) return false;
    p.asked = P.frame;
    if (!p.isReady()) return false;
    p.had ||= performance.now();
    return (p.done = P.loading || !P.live.size || performance.now() - p.had > (p.dusk ? DUSK : RIPE));
  };
  // every new program: whoever asks for its uniforms (which is what waits) while it isn't made yet is sent away
  // A SHADER IS KNOWN BY ITS TEXT: the browser keeps what it has made of one and has it back at once on your next visit. three
  // writes the material's name into it, and that is whichever of the figures or cars sharing it came by first: another text
  // each time, and two seconds' work for the graphics chip again. So the name is left out
  if (!import.meta.env.DEV) {
    const ctx = renderer.getContext(), source = ctx.shaderSource;
    ctx.shaderSource = (sh, text) => source.call(ctx, sh, sameText(text.replace(/^#define SHADER_NAME .*$/m, '')));
  }

  programs.push = function (p) {
    const get = p.getUniforms;
    p.kind = kind; p.dusk = shadow; p.born = performance.now(); P.begun++; unmade.add(p);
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

  // LIKE AFTER LIKE. three draws things in the order of their materials' numbers, so two that share a shader took turns with
  // others, and the shader, with all its lights, was set up anew three hundred times a frame: here all of one shader go
  // together. (_pk: the shader a material was last drawn with)
  renderer.setOpaqueSort((a, b) => {
    if (a.groupOrder !== b.groupOrder) return a.groupOrder - b.groupOrder;
    if (a.renderOrder !== b.renderOrder) return a.renderOrder - b.renderOrder;
    const m = a.material, n = b.material;
    if (m !== n) return (P.sorted && (m._pk || 0) - (n._pk || 0)) || m.id - n.id;
    return a.materialVariant - b.materialVariant || a.z - b.z || a.id - b.id;
  });
  // ONCE IS ENOUGH. Most of what a street material tells its shader is the same for all of them (the hour, the haze, the wet:
  // one and the same object in each), yet all of it was gone through at every change of material. Within one picture it is
  // told once to each shader; after that only what is the material's own, and its textures, whose places are given out anew.
  P.sorted = P.once = true;
  let pass = 1;
  const SAMPLER = new Set([0x8b5e, 0x8b5f, 0x8b60, 0x8b62, 0x8dc1, 0x8dc4, 0x8dc5, 0x8dca, 0x8dcb, 0x8dcc, 0x8dcf, 0x8dd2, 0x8dd3, 0x8dd4, 0x8dd7]);
  const told = (u) => (u.seq ? u.seq.every(told) : !SAMPLER.has(u.type)); // (a list of lights too: nothing in it but numbers)
  const trim = (M) => {
    const p = M.currentProgram, U = M.uniforms, full = M.uniformsList;
    if (!p || !U || !full) return;
    if (M._full !== full && M._slim !== full) { M._full = full; M._slim = null; M._of = p; }
    let C = p.common;
    if (!C) { // (this shader's first material: all of it counts as shared until another one says otherwise)
      C = p.common = { ver: 1, of: new Map(), n: 0 };
      for (const u of M._full) if (told(u)) C.of.set(u.id, U[u.id]);
    }
    if (M._in !== C || M._mU !== U) {
      M._in = C; M._mU = U;
      for (const [k, v] of C.of) if (U[k] !== v) { C.of.delete(k); C.ver++; }
      if (++C.n > 1) C.ver++;
    }
    if (M._ver !== C.ver || !M._slim) { M._ver = C.ver; M._slim = C.n > 1 && C.of.size ? M._full.filter((u) => !C.of.has(u.id)) : M._full; }
    p.told = pass;
  };

  function one(camera, scene, geometry, material, object, group) {
    const M = props.get(material), had = M.currentProgram;
    if (M.next && scene && M.nextIn !== scene) M.next = null; // (it was on its way for another scene: this one has its own)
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
    const q = M.currentProgram;
    // (only the lists that are this shader's: drawn in another scene since, it may have another one)
    if (M._slim && M.uniformsList && q === M._of) M.uniformsList = P.once && q.told === pass && M._ver === q.common.ver ? M._slim : M._full;
    try {
      draw(camera, scene, geometry, material, object, group);
      const p = M.currentProgram;
      if (p) { p.used = true; if (material._pk !== p.id) material._pk = p.id; if (P.once && !shadow) trim(M); }
    }
    catch (e) {
      if (e !== WAIT && M.next) { now = null; leaveOut(material, M, object); return; } // (as it was no longer does: another scene, with other lights)
      if (e !== WAIT && M.owed) { M.__version = -1; leaveOut(material, M, object); return; } // (nor did the one lent until there is time for its own)
      if (e !== WAIT) { if (!M.odd) return void (now = null, M.odd = true, console.error('draw', material.name, e)); now = null; return; }
      const next = M.currentProgram;
      if (M.owed) { M.__version = -1; leaveOut(material, M, object); }
      else if (had && had !== next && had.done && had.kind === kind) { // (as it was, until the new one is there)
        M.next = next; M.nextIn = scene; M.currentProgram = had; M.uniformsList = null;
        try { draw(camera, scene, geometry, material, object, group); } catch { leaveOut(material, M, object); }
      } else { M.next = next; M.nextIn = scene; leaveOut(material, M, object); }
    } finally { now = null; }
    if (P.begun !== n || fresh) P.spent += performance.now() - t;
    if (M.owed) M.programVariants?.clear();
  }

  // MANY STRETCHES IN ONE CALL (meshCells.js: the squares of a tile that are in view). three is told of one draw; the call it
  // makes is turned into one with a list of stretches, on its way to the chip.
  const gl = renderer.getContext(), oneCall = gl.drawElements.bind(gl), multi = gl.getExtension('WEBGL_multi_draw');
  const run = { on: false, n: 0, sum: 0, starts: new Int32Array(256), counts: new Int32Array(256) };
  gl.drawElements = (mode, count, type, offset) => {
    if (!run.on) return oneCall(mode, count, type, offset);
    if (run.n === 1) return oneCall(mode, run.counts[0], type, run.starts[0]);
    if (multi) return multi.multiDrawElementsWEBGL(mode, run.counts, 0, type, run.starts, 0, run.n);
    for (let i = 0; i < run.n; i++) oneCall(mode, run.counts[i], type, run.starts[i]);
  };
  const add = (start, count) => {
    if (!(count > 0)) return;
    const b = start * 4, k = run.n - 1; // (the index is of whole words: joinCells)
    run.sum += count;
    if (k >= 0 && run.starts[k] + run.counts[k] * 4 === b) { run.counts[k] += count; return; }
    if (run.n === run.starts.length) for (const q of ['starts', 'counts']) { const a = new Int32Array(run.n * 2); a.set(run[q]); run[q] = a; }
    run.starts[run.n] = b; run.counts[run.n++] = count;
  };
  // (the shadows' views each see other squares than you do)
  const _f = new THREE.Frustum(), _m = new THREE.Matrix4(), some = { start: 0, count: 0, materialIndex: 0 };
  let seenBy = null, seenAt = -1;
  function manyOf(camera, scene, geometry, material, object, group, part = -1, shares = null) {
    const cells = scene === null ? object._cast : object._live, q = group ? group.materialIndex : -1;
    if (scene === null && (seenBy !== camera || seenAt !== P.frame)) { seenBy = camera; seenAt = P.frame; _f.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth); }
    run.n = run.sum = 0;
    for (const c of cells) {
      if (scene === null && !_f.intersectsSphere(ballOf(c))) continue;
      const g = c.geometry;
      if (part >= 0) {
        const R = shares?.(g);
        if (R) for (const s of R[part]) add(s.start, s.count); else add(g.drawRange.start, Math.min(g.drawRange.count, g.index.count));
      } else if (q >= 0) { for (const s of g.groups) if (s.materialIndex === q) add(s.start, s.count); } else add(g.drawRange.start, Math.min(g.drawRange.count, g.index.count));
    }
    if (!run.n) return;
    some.count = run.sum; run.on = true;
    try { if (!P.on || !P.live.size || (scene !== null && !P.live.has(scene))) draw(camera, scene, geometry, material, object, some); else one(camera, scene, geometry, material, object, some); } finally { run.on = false; }
  }

  // (drawn elsewhere, a portrait or a mirror, a material tells its shader everything)
  const whole = (m) => { const M = props.get(m); if (M._slim && M.uniformsList === M._slim && M.currentProgram === M._of) M.uniformsList = M._full; };

  // Things of one such material come one after another, and are drawn part by part, not thing by thing: every change of
  // part sends the chip all its settings again (a hundred city blocks in view made four hundred changes a frame)
  let held = [], spare = [];
  const flush = () => {
    if (!held.length) return;
    const H = held, parts = H[0].material.userData.parts;
    held = spare; spare = H;
    for (let i = 0; i < parts.length; i++) for (const h of H) {
      if (h.object._live) { manyOf(h.camera, h.scene, h.geometry, parts[i], h.object, null, i, h.material.userData.shares); continue; }
      const R = h.shares;
      if (!R) one(h.camera, h.scene, h.geometry, parts[i], h.object, h.group);
      else for (const g of R[i]) one(h.camera, h.scene, h.geometry, parts[i], h.object, g);
    }
    H.length = 0;
  };
  const aim = renderer.setRenderTarget;
  renderer.setRenderTarget = function (...a) { flush(); pass++; return aim.apply(this, a); };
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
      whole(material); parts?.forEach(whole);
      if (object._live) { if (parts) parts.forEach((p, i) => manyOf(camera, scene, geometry, p, object, null, i, material.userData.shares)); else manyOf(camera, scene, geometry, material, object, group); return; }
      if (!parts) return draw(camera, scene, geometry, material, object, group);
      for (const p of parts) draw(camera, scene, geometry, p, object, group);
      return;
    }
    shadow = scene === null;
    const parts = material.userData.parts;
    if (object._live) {
      if (parts) held.push({ camera, scene, geometry, material, object, group, shares: null }); else manyOf(camera, scene, geometry, material, object, group);
      return;
    }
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
    P.need = P.left.size; P.missing = P.need + (P.unsent > 0 ? 1 : 0); P.unsent = 0; // (need: without the shapes still being sent)
    for (const p of unmade) if (p.done || made(p)) unmade.delete(p);
    sending.making = !loading && unmade.size > 0;
    sending.frame(loading); sending.send(loading ? 32 << 20 : 3 << 20);
    if (!loading || P.closing) sending.idle(); // (closing: all is in, and the loading picture is about to go: dropLoader.js)
    // (while loading, what matters most is begun first: the rest of the queue waits its turn)
    P.rank = 9;
    for (const m of P.left) { const M = props.get(m); if (!M.currentProgram && M.rank < P.rank) P.rank = M.rank; }
    P.left.clear();
  };

  // USED ONCE, UNSEEN. And one made long ago can still have its last hand put to it when it is first drawn with: a kind of
  // person nobody had met yet stopped the street for a second as they came round the corner. So behind the loading
  // picture those you are sure to meet (`soon`) are drawn once, hidden or not, into the picture about to be cleared: one at a
  // time while the card has nothing else to make and is up with its work, and whatever is left as the picture is about to go
  // (P.closing). Not every one there is: that was as much work for the driver again as the whole city. P.unused: how many
  // there are still. (every: all there is in the scene, as behind the start menu: it is one room, and you walk into it at once)
  const SOON = new Set(['npc-vrm', 'wire-first', 'street-fight', 'sword-fx']);
  const soon = (o) => { if ([].concat(o.material).some((m) => m.name.startsWith('veh-'))) return true; for (let q = o; q; q = q.parent) if (SOON.has(q.name)) return true; return false; };
  let raw = null, sought = 0;
  const stage = new THREE.Scene(); stage.matrixWorldAutoUpdate = false;
  const fresh = (o) => { for (const m of [].concat(o.material)) for (const q of m?.userData.parts || [m]) { const M = q && props.get(q), k = kindOf(o); let p = M?.currentProgram; if (p && p.kind !== k) for (const x of M.programs?.values() || []) if (x.kind === k) p = x; if (p && !p.used && !p.tried && p.usedTimes > 0) return p; } return null; };
  P.unused = 0;
  P.firstUse = (camera, target, every = false) => {
    if (!P.on || !P.loading || !P.scene || !P.live.has(P.scene)) { raw = null; return; }
    const t = performance.now();
    if (!P.closing && (unmade.size || sending.queue.length || sending.late > 150)) return;
    if (!raw?.length) {
      if (!P.closing && t - sought < 500) return;
      sought = t;
      const of = new Set(); raw = [];
      P.scene.traverse((o) => { if (!(o.isMesh || o.isPoints || o.isSprite) || !o.material || o._live || !o.geometry || !(every || soon(o))) return; const p = fresh(o); if (p && !of.has(p)) { of.add(p); raw.push(o); } });
    }
    const now = raw.filter((o) => { const p = fresh(o); return p && made(p); });
    raw = raw.filter((o) => !now.includes(o) && fresh(o));
    if (now.length) {
      const lights = []; P.scene.traverseVisible((l) => { if (l.isLight) lights.push(l); });
      const was = renderer.getRenderTarget(), auto = renderer.autoClear, S = renderer.shadowMap, sa = S.autoUpdate, sn = S.needsUpdate;
      stage.fog = P.scene.fog; stage.environment = P.scene.environment; stage.environmentIntensity = P.scene.environmentIntensity;
      renderer.autoClear = false; S.autoUpdate = S.needsUpdate = false; renderer.setRenderTarget(target);
      for (let n = P.closing ? 99 : 1; n-- && now.length && performance.now() - t < 12;) {
        const o = now.shift(), v = o.visible, c = o.frustumCulled, kids = o.children;
        fresh(o).tried = true;
        stage.children = [...lights, o]; o.visible = true; o.frustumCulled = false; o.children = [];
        try { renderer.render(stage, camera); } catch (e) { console.warn('first use', o.name, e); }
        o.visible = v; o.frustumCulled = c; o.children = kids;
      }
      stage.children = []; renderer.setRenderTarget(was); renderer.autoClear = auto; S.autoUpdate = sa; S.needsUpdate = sn;
    }
    // (one that is still being made is waited for a little, not for ever: some never are)
    P.unused = now.length + raw.filter((o) => { const p = fresh(o); return p && t - p.born < 6000; }).length;
    raw = now.concat(raw);
  };

  // begun ahead of being seen. Handed to three's own compile() a few at a time, as if they were a scene
  const list = [], batch = { traverse(f) { for (const o of list) f(o); }, traverseVisible() {} };
  const useOf = (m, o) => `${m.id} ${kindOf(o)} ${o.morphTargetInfluences?.length || 0}`; // (one material on two sorts of mesh, a face with looks and a neck without, is two shaders)
  // (the same the first time round: the plants' material, on rows of them and on a single one. Only the first sort was made ahead,
  // the other as you set off, four seconds' work. asked: each sort once, whatever came of it)
  const asked = new WeakMap();
  const lacks = (m, o) => { const M = props.get(m), k = kindOf(o); if (!M.currentProgram) return true; if (M.currentProgram.kind === k || asked.get(m)?.has(k)) return false; for (const p of M.programs?.values() || []) if (p.kind === k) return false; return true; };
  const ask = (m, o) => { let s = asked.get(m); if (!s) asked.set(m, (s = new Set())); s.add(kindOf(o)); };
  const begin = (objs, camera, target, scene = P.scene, other = null) => {
    list.length = 0;
    for (const o of objs) {
      for (const m of [].concat(o.material)) for (const p of m?.userData.parts || [m]) {
        if (!p || (other ? other.has(useOf(p, o)) : !lacks(p, o))) continue;
        if (other) other.set(useOf(p, o), null); else ask(p, o);
        list.push(p === o.material ? o : Object.create(o, { material: { value: p } }));
      }
    }
    if (!list.length) return;
    const was = renderer.getRenderTarget(), t = performance.now(), had = other && list.map((o) => [].concat(o.material).map((p) => props.get(p).currentProgram));
    kind = kindOf(list[0]);
    try { renderer.setRenderTarget(target); renderer.compile(batch, camera, scene); } catch (e) { console.warn('shaders ahead', e); } finally { renderer.setRenderTarget(was); }
    // (other: what each was drawn with goes back in its place, and what was made for the other scene is noted instead)
    if (other) for (const [i, o] of list.entries()) for (const [k, p] of [].concat(o.material).entries()) { const M = props.get(p), old = had[i][k]; other.set(useOf(p, o), M.currentProgram); if (old && old !== M.currentProgram) { M.currentProgram = old; M.uniformsList = null; M.__version = -1; } } // (-1: whichever scene draws it next asks which one is its own)
    P.spent += performance.now() - t;
  };
  const todo = (root, into = []) => {
    const seen = new Set();
    root.traverse((o) => {
      if (!o.material || !(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return;
      for (const m of [].concat(o.material)) if (m && !seen.has(`${m.id} ${kindOf(o)}`)) {
        seen.add(`${m.id} ${kindOf(o)}`);
        if (m.visible !== false && (m.userData.parts || [m]).some((p) => lacks(p, o))) { into.push(o); break; }
      }
    });
    return into;
  };
  let queue = [], looked = 0;
  P.ahead = (camera, target) => {
    if (!P.on || !P.scene || P.rank < 9) return;
    if (!queue.length && performance.now() - looked > 700) { looked = performance.now(); queue = todo(P.scene); for (const p of programs) if (!p.done && !p.had && p.isReady()) p.had = looked; } // (its few seconds' rest counts from when it was there, seen or not)
    P.waiting = queue.length;
    while (queue.length && !over()) begin([queue.shift()], camera, target);
  };
  P.ready = (root, camera, target, most = 6000, { few = Infinity, until = null, scene, rest = false, other = false, tell = null } = {}) => {
    const objs = other ? [] : todo(root), mats = new Set(), of = other ? new Map() : null;
    if (other) root.traverse((o) => { if (o.material && (o.isMesh || o.isPoints || o.isLine || o.isSprite)) objs.push(o); });
    root.traverse((o) => { for (const m of [].concat(o.material || [])) for (const p of m.userData.parts || [m]) mats.add(p); });
    const till = performance.now() + most, limit = () => (typeof few === 'function' ? few() : few);
    const there = (p) => { if (p.done && (!rest || p.used)) return true; if (!p.had && !p.isReady()) return false; p.had ||= performance.now(); return !rest || performance.now() - p.had >= Math.min(RIPE, p.had - (p.born || p.had)); };
    const making = () => { let n = 0; for (const p of unmade) if (!p.had) { if (p.isReady()) p.had = performance.now(); else n++; } return n; }; // (not those that only lie there to ripen)
    return new Promise((done) => {
      let n = 0;
      const step = () => {
        if (performance.now() > till || until?.()) return done(false);
        if (tell && mats.size && ++n % 12 === 0) { let k = 0; for (const m of mats) { const p = props.get(m).currentProgram; if (p && (p.had || p.done || p.isReady())) k++; } tell(k / mats.size); }
        while (objs.length && !over() && making() < limit()) begin([objs.shift()], camera, target, scene, of);
        if (!objs.length && [...(of ? of.values() : mats)].every((m) => { const p = of ? m : props.get(m).currentProgram; return !p || there(p) && (p.done = true); })) return done(true);
        setTimeout(step, 16);
      };
      step();
    });
  };
  return P;
}
