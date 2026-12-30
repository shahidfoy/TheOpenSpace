// THE FIGURE in the character creator: whoever is being made, standing or running, to be turned with a finger or the mouse.
// It has a small renderer of its own, so nothing of the game's picture is touched. A new one is built out of sight and changes
// places with the old when it is ready
import * as THREE from 'three';
import { VrmChar } from '../../render/chars/vrmChar.js';
import { defOf } from '../../creator/mine.js';
import { small } from '../../creator/forge.js';
import { letGo } from '../../creator/letGo.js';
import { breezeAt } from '../../render/chars/breeze.js';

const VIEWS = { full: [2.25, .84], head: [.62, 1.46], feet: [1.0, .34], near: [1.15, 1.26] }; // (metres seen from top to bottom, and the height looked at, of somebody whose head turns at HEAD)
const HEAD = 1.4, RUN = 5, _p = new THREE.Vector3();
export class Stage {
  constructor(el, { busy, failed }) {
    this.el = el; this.busy = busy; this.failed = failed; this.canvas();
    this.scene = new THREE.Scene(); this.key = new THREE.DirectionalLight(0xffffff, Math.PI * .8); this.scene.add(this.key, this.key.target, new THREE.AmbientLight(0xffffff, .3)); this.cam = new THREE.PerspectiveCamera(20, 1, .1, 40);
    const g = new THREE.CircleGeometry(.55, 48), c = document.createElement('canvas'); c.width = c.height = 128; const q = c.getContext('2d'), k = q.createRadialGradient(64, 64, 8, 64, 64, 64); k.addColorStop(0, 'rgba(18,16,22,.5)'); k.addColorStop(1, 'rgba(18,16,22,0)'); q.fillStyle = k; q.fillRect(0, 0, 128, 128);
    this.shade = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); this.shade.rotation.x = -Math.PI / 2; this.shade.position.y = .004; this.scene.add(this.shade);
    this.yaw = .35; this.spin = 0; this.zoom = 1; this.view = 'full'; this.tall = VIEWS.full[0]; this.cy = VIEWS.full[1]; this.moving = false; this.v = 0; this.ch = null; this.want = null; this.now = null;
    const pts = new Map(); let gap = 0;
    el.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; pts.set(e.pointerId, [e.clientX, e.clientY]); el.setPointerCapture(e.pointerId); gap = 0; });
    el.addEventListener('pointermove', (e) => { const p = pts.get(e.pointerId); if (!p) return; if (pts.size === 1) { this.yaw += (this.spin = (e.clientX - p[0]) * .011); } p[0] = e.clientX; p[1] = e.clientY; if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) this.near(gap / d); gap = d; } });
    for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, (e) => { pts.delete(e.pointerId); gap = 0; }); this.held = () => pts.size > 0;
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.near(e.deltaY > 0 ? 1.1 : .9); }, { passive: false });
  }
  // THE GRAPHICS CAN BE TAKEN AWAY at any time (a card short of memory, a laptop that wakes up), and may never be given back. Everything went on as if
  // nothing had happened, only nothing was drawn any more. So another canvas is made in place of this one, and whoever stood there is put on it
  canvas() {
    const r = (this.r = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })); r.setPixelRatio(Math.min(devicePixelRatio || 1, small() ? 1.75 : 2)); r.setClearColor(0, 0); this.el.append(r.domElement); this.w = 0;
    r.domElement.addEventListener('webglcontextlost', () => { if (this.gone || this.r !== r) return; this.busy(true); this.again(r, 300); });
  }
  again(r, ms) {
    setTimeout(() => {
      if (this.gone || this.r !== r) return; const old = this.ch; r.domElement.remove(); try { this.canvas(); } catch (e) { console.warn('no graphics yet', e); this.el.append(r.domElement); this.r = r; return this.again(r, Math.min(8000, ms * 2)); }
      r.dispose(); this.ch = null; this.now = null; if (old) this.free(old); this.want ||= this.last; if (this.want) this.show(this.want); else this.busy(false);
    }, ms);
  }
  near(k) { this.zoom = Math.min(1.25, Math.max(.55, this.zoom * k)); }
  look(view) { if (this.view === view) return; this.view = view; this.zoom = 1; }
  // show this recipe. Asked again before it is there, only the last one is made. → when what is asked for is what stands there
  show(recipe) {
    this.want = this.last = recipe; return (this.work ||= (async () => {
      await null; // (or with nothing to build it is over before `work` is even set, which then stands for ever: nothing chosen after that was loaded)
      try { while (this.want && !this.gone) { const r = this.want; this.want = null; try { const def = defOf(r), k = def.outfits[0].id; if (this.now !== k) { this.busy(true); if (!(await this.soon(this.swap(def)))) continue; this.now = k; } this.shape(r); } catch (e) { console.error('the character could not be made', e); if (!this.want && !this.gone) this.failed(e); } } } finally { this.work = null; this.busy(false); } // (one that cannot be made does not keep the next one waiting)
    })());
  }
  // (nothing that is asked for may keep the next one waiting for ever)
  soon(p) { let late; return Promise.race([p, new Promise((_, no) => { late = setTimeout(() => { this.turn++; no(new Error('it took too long')); }, 110000); })]).finally(() => clearTimeout(late)); }
  // → is it there? (not if the graphics went meanwhile: then it is asked for again)
  shape(r) { this.ch?.applyLook({ height: r.height, build: r.build }); if (this.ch) { this.ch.root.updateWorldMatrix(true, true); this.k = this.ch.vrm.humanoid.getRawBoneNode('head').getWorldPosition(_p).y / HEAD; } }
  async swap(def) {
    const on = this.r, turn = (this.turn = (this.turn || 0) + 1), off = () => this.gone || this.r !== on || this.turn !== turn, no = (c) => { this.free(c); return false; };
    const c = await VrmChar.load(def, null, null, ['idle', 'run', 'sprint']); if (off()) return no(c); c.root.traverse((m) => { m.frustumCulled = false; }); const old = this.ch;
    c.root.visible = false; this.scene.add(c.root); c.applyLook({}); if (this.r.extensions.has('KHR_parallel_shader_compile')) { c.root.visible = true; const p = this.r.compileAsync(c.root, this.cam, this.scene); c.root.visible = false; await Promise.race([p, new Promise((ok) => setTimeout(ok, 2500))]); if (off()) return no(c); }
    if (old) { c.root.position.copy(old.root.position); } const clip = this.moving ? 'run' : 'idle'; c.play(clip, { fade: 0, time: old?.currentName === clip ? old.current?.time || 0 : 0 }); for (let i = 0; i < 20; i++) c.update(1 / 60); // (its hair and clothes have come to rest before it is seen)
    c.root.visible = true; this.ch = c; if (old) this.free(old); return true;
  }
  free(c) { letGo(c.vrm.scene); c.dispose(); }
  move(on) { this.moving = on; this.ch?.play(on ? 'run' : 'idle', { fade: .25 }); }
  frame(dt) {
    if (this.gone) return; const w = this.el.clientWidth, h = this.el.clientHeight; if (!w || !h) return; if (w !== this.w || h !== this.hh) { this.w = w; this.hh = h; this.r.setSize(w, h, false); }
    const e = 1 - Math.exp(-dt * 7), [tall, cy] = VIEWS[this.view], k = this.k || 1; this.tall += (tall * this.zoom - this.tall) * e; this.cy += (cy - this.cy) * e;
    if (!this.held()) { this.yaw += this.spin; this.spin *= Math.exp(-dt * 5); if (Math.abs(this.spin) < 1e-4) this.spin = 0; } else this.spin *= .8;
    this.v += ((this.moving ? RUN : 0) - this.v) * (1 - Math.exp(-dt * 6)); const c = this.ch;
    if (c?.spring) breezeAt((c.spring.breeze ||= new THREE.Vector3()), (this.airT = (this.airT || 0) + dt)); // (an ordinary day's wind, so hair and skirts show how they move)
    if (c) { const n = dt > .02 ? 2 : 1; for (let i = 0; i < n; i++) { c.root.position.z += this.v * dt / n; c.update(dt / n); } if (c.root.position.z > 500) c.root.position.z -= 500; _p.copy(c.root.position); }
    this.aim(w / h, this.tall * k, this.cy * k, this.yaw); this.shade.position.z = _p.z; this.r.render(this.scene, this.cam);
  }
  aim(aspect, tall, cy, yaw) { const t = Math.max(tall, .62 * tall / Math.max(.3, aspect)), d = t / 2 / Math.tan(Math.PI / 18); this.cam.aspect = aspect; this.cam.position.set(_p.x + Math.sin(yaw) * d, cy + d * .035, _p.z + Math.cos(yaw) * d); this.cam.lookAt(_p.x, cy, _p.z); this.cam.updateProjectionMatrix(); this.key.target.position.copy(_p); this.key.position.set(_p.x + Math.sin(yaw + .45) * 3, 3.2, _p.z + Math.cos(yaw + .45) * 3); }
  // a picture of them for the lists: head and shoulders
  picture(size = 256) {
    const c = this.ch; if (!c) return ''; const k = this.k || 1, pr = this.r.getPixelRatio(), shade = this.shade.visible; c.play('idle', { fade: 0 }); c.update(1 / 60); _p.copy(c.root.position);
    this.r.setPixelRatio(1); this.r.setSize(size, size, false); this.shade.visible = false; this.aim(1, .62 * k, 1.44 * k, .3); this.r.render(this.scene, this.cam); const o = document.createElement('canvas'); o.width = o.height = size; const q = o.getContext('2d'), g = q.createLinearGradient(0, 0, 0, size); g.addColorStop(0, '#dfe3ec'); g.addColorStop(1, '#b9c0cf'); q.fillStyle = g; q.fillRect(0, 0, size, size); q.drawImage(this.r.domElement, 0, 0);
    this.r.setPixelRatio(pr); this.w = 0; this.shade.visible = shade; if (this.moving) c.play('run', { fade: 0 }); return o.toDataURL('image/webp', .86);
  }
  dispose() { this.gone = true; if (this.ch) this.free(this.ch); this.ch = null; this.shade.geometry.dispose(); this.shade.material.map.dispose(); this.shade.material.dispose(); this.r.dispose(); this.r.forceContextLoss(); this.r.domElement.remove(); }
}
