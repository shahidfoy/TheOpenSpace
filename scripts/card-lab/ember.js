// EMBER in its galaxy form, for its card: the fox of the garden (src/render/eden) as the game itself draws it, its own stars, runes,
// crystals and motes, hovering over still water under a night sky. Nothing of it is changed
import * as THREE from 'three';
import { Pet } from '/src/render/eden/pets.js';
import { canvas, finish, paint } from './stage.js'; import { SKY } from './skies.js';
const R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); document.body.append(R.domElement);
const NIGHT = `${'void fill(inout vec3 c,vec3 f,float d){c=mix(c,f,sm(.0012,-.0012,d));} float jag(vec2 p,vec2 a,vec2 b,float s,float m,float w){return 9.;} vec2 hill(vec2 p,float y0,float s,float k,float m){float y=y0+m*(ridge(p.x,s,k)-.42);return vec2(p.y-y,0.);}'}${SKY}
vec4 paint(vec2 p){vec3 c=fall(p.y,vec3(.20,.13,.46),vec3(.07,.06,.26),vec3(.015,.018,.09));vec2 o=p-vec2(.5,.62);float t=.62,al=o.x*cos(t)+o.y*sin(t),ac=-o.x*sin(t)+o.y*cos(t);vec2 q=p*3.2;float n=fbm(q+fbm(q*1.3)*1.4),m=fbm(q*2.3+n*2.+7.),b=exp(-pow((ac+.10*(n-.5))/.15,2.));
  c+=vec3(.30,.20,.62)*b*(.25+1.2*sm(.35,.7,n))*.75;c+=vec3(.62,.18,.46)*b*b*sm(.46,.72,m)*.55;c+=vec3(.08,.34,.50)*sm(.52,.78,fbm(q*.8+12.))*.35*sm(.2,.6,p.y);c*=1.-.6*sm(.50,.68,m)*exp(-pow(ac/.055,2.));
  for(int i=0;i<4;i++){float f=float(i),k=230.-58.*f;vec2 g=p*k+f*17.,j=floor(g),u=fract(g)-.5;float h=h2(j+3.);vec2 s=(vec2(h2(j+1.),h2(j+9.))-.5)*.5;float d=length(u-s),on=step(.955-.07*b+.008*f,h);c+=mix(vec3(.65,.85,1.),vec3(1.,.82,.9),h2(j+5.))*on*(sm(.26,.0,d)+.25*sm(.5,.0,d)*step(2.,f))*(.3+.9*h2(j+7.));}
  for(int i=0;i<2;i++){float f=float(i);vec2 h=hill(p,.235-.035*f,f+21.,2.2+f,.16);fill(c,mix(mix(vec3(.17,.13,.42),vec3(.07,.06,.22),f),vec3(.34,.24,.66),sm(.0,-.16,h.x)*.5),h.x);}return vec4(c,1.);}`;
async function sitting(W, { t = 24, seed = 1, water = 0.2, cam = [0.34, 0.6, 3.5], to = [0, 0.57, 0], fov = 31 } = {}) {
  let z = seed; Math.random = () => { z = (z * 16807) % 2147483647; return z / 2147483647; }; // (the same moment every time)
  const p = new Pet('Ember', 'fox', [{ x: 0, z: 0, ry: 0, acts: ['sit'], y: 0 }], { loyal: 1, speed: 1, form: 1 }), M = p.mind; M.step = () => {}; Object.assign(M, { x: 0, y: 0, z: 0, yaw: 0, act: 'sit', v: 0, form: 1, hop: null, joy: 0 }); M.news ||= []; p.t0 = 99; p.seen = true; p.B.root.visible = true; const go = (n, dt = 1 / 60) => { for (let i = 0; i < n; i++) p.update(dt, { x: 0.3, y: -0.8, z: 3 }); }; go(t * 60);
  const S = new THREE.Scene(), bg = new THREE.CanvasTexture(paint(R, W, W, NIGHT)), c = new THREE.PerspectiveCamera(fov, 1, 0.02, 50), out = canvas(W, W), g = out.getContext('2d'), l = new THREE.DirectionalLight('#dfe4ff', 2); bg.colorSpace = THREE.SRGBColorSpace; S.background = bg; l.position.set(2, 3, 4); S.add(p.B.root, l, new THREE.AmbientLight('#b0b8ff', 1)); p.shade.visible = false; p.fire = () => {};
  const planes = []; p.B.root.traverse((m) => { if (m.isMesh && (m.geometry.type === 'PlaneGeometry')) planes.push(m); }); planes.forEach((m) => { m.visible = false; }); // (the foxfire's flat cards and the glow under it are made for the floor of the garden)
  let first = true; const draw = (u = 0) => { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, W);
  c.position.set(...cam); c.lookAt(...to); R.setSize(W * 2, W * 2, false); if (first) R.render(S, c); first = false; p.B.root.traverse((m) => { const q = R.properties.get(m.material || {}).uniforms?.uRunes?.value; if (q && q.generateMipmaps) { q.generateMipmaps = false; q.minFilter = THREE.LinearFilter; q.needsUpdate = true; } const H = m.material?.uniforms?.uH; if (H) H.value = W * 2; }); R.render(S, c); g.imageSmoothingQuality = 'high'; g.drawImage(R.domElement, 0, 0, W, W);
  // the water: what is above it, again, upside down, drawn out a little by the ripples
  const s = canvas(W, W), x = s.getContext('2d'); x.drawImage(out, 0, 0); const y0 = Math.round(W * (1 - water)); for (let y = y0; y < W; y++) { const d = (y - y0) / (W - y0), k = (y - y0) / W, from = y0 - (y - y0) * 1.05 - W * 0.0022 * Math.sin(260 * Math.sqrt(k + 0.002) - u * 12.56637) * (0.5 + d), dx = W * (0.0012 + 0.006 * d) * Math.sin(y / W * 900 + 3 * Math.sin(y / W * 170 + u * 6.28319)); g.drawImage(s, 0, Math.max(0, from), W, 1, dx - 0.01 * W, y, W * 1.02, 1); }
  const v = g.createLinearGradient(0, y0, 0, W); v.addColorStop(0, 'rgba(150,140,255,0.28)'); v.addColorStop(0.04, 'rgba(20,16,70,0.22)'); v.addColorStop(1, 'rgba(6,6,34,0.66)'); g.fillStyle = v; g.fillRect(0, y0, W, W - y0);
  return finish(W, W, [out], { glow: 0.42, from: 0.62, tone: 0.06, grain: 0.02, edge: 0.3 }); };
  return { go, draw };
}
window.shot = async (W = 2000, type = 'image/png', how) => (await sitting(W, how)).draw().toDataURL(type, 0.94).split(',')[1];
// (where its foil shows, if it is holographic: the night, and a little on the fox, by how far each point is from the night's own blue)
window.mask = async () => { const c = canvas(480, 480), g = c.getContext('2d', { willReadFrequently: true }); g.filter = 'blur(3px)'; g.drawImage((await sitting(960)).draw(), 0, 0, 480, 480); const d = g.getImageData(0, 0, 480, 480), a = d.data; for (let i = 0; i < a.length; i += 4) { const l = (a[i] + a[i + 1] + a[i + 2]) / 765, k = Math.min(1, Math.max(0, (l - 0.28) / 0.2)); a[i] = a[i + 1] = a[i + 2] = 0; a[i + 3] = 255 * (0.9 - 0.7 * k); } g.filter = 'none'; g.putImageData(d, 0, 0); return c.toDataURL('image/webp', 0.8).split(',')[1]; };
// its loop: n pictures. The tails never come back to where they were, so the time itself sways: `far` seconds on, slowing down, and back
let reel = null;
window.moment = async (i, n = 120, W = 960, far = 2.6) => { const h = n / 2, when = (k) => (far * (1 - Math.cos(Math.PI * k / h))) / 2; if (!i) reel = { s: await sitting(Math.round(W * 1.25)), all: [] };
  if (i <= h) { if (i) { const d = when(i) - when(i - 1), m = Math.ceil(d * 60); for (let k = 0; k < m; k++) reel.s.go(1, d / m); } const o = canvas(W, W); o.getContext('2d').drawImage(reel.s.draw(when(i) / 4), 0, 0, W, W); reel.all.push(o.toDataURL('image/jpeg', 0.96).split(',')[1]); } return reel.all[i <= h ? i : n - i]; };
window.ready = true;
