// The samples' hair alone, one lock one colour, from four sides: to see how each is built.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRMLoaderPlugin } from '@pixiv/three-vrm';
import { SRC, locksOf } from '../../src/creator/sample.js';
const L = new GLTFLoader(); L.register((p) => new VRMLoaderPlugin(p)); const ids = Object.keys(SRC), W = innerWidth, H = innerHeight, r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(W, H); r.autoClear = false; r.setScissorTest(true); document.body.style.overflow = 'hidden'; document.body.appendChild(r.domElement); window.PARTS = {}; const cw = W / ids.length, ch = H / 3;
for (const [i, id] of ids.entries()) { const { locks } = await locksOf(L, id), s = new THREE.Scene(); PARTS[id] = locks; s.add(new THREE.HemisphereLight(0xffffff, 0x445566, 3)); for (const l of locks) s.add(new THREE.Mesh(l.G, new THREE.MeshLambertMaterial({ side: 2, color: l.back ? '#777' : new THREE.Color().setHSL((l.i * .381) % 1, .75, .55) })));
  [0, 1.57, Math.PI].forEach((a, j) => { const c = new THREE.PerspectiveCamera(20, cw / ch, .05, 9), d = 1.35; c.position.set(Math.sin(a) * d, .08, Math.cos(a) * d); c.lookAt(0, .04, 0); r.setViewport(i * cw, H - (j + 1) * ch, cw, ch); r.setScissor(i * cw, H - (j + 1) * ch, cw, ch); r.setClearColor(0xeef0f4); r.clear(); r.render(s, c); }); }
document.title = 'ready';
