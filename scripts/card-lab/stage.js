// A CARD'S PICTURE, laid in three: what is behind (painted by a shader), who is in it (with their props, in 3D) and what is in front;
// then the light that spills over the edges, and the grain of a print
import * as THREE from 'three';
export const GLSL = `
precision highp float; varying vec2 vUv; uniform float A; uniform float S;
float h1(float n){return fract(sin(n*127.1)*43758.5453);} float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 gr(vec2 i){float a=h2(i)*6.2832+h2(i+41.7)*6.2832;return vec2(cos(a),sin(a));}
float ns(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);return clamp(.5+.86*mix(mix(dot(gr(i),f),dot(gr(i+vec2(1,0)),f-vec2(1,0)),u.x),mix(dot(gr(i+vec2(0,1)),f-vec2(0,1)),dot(gr(i+vec2(1,1)),f-vec2(1,1)),u.x),u.y),0.,1.);}
float fbm(vec2 p){float a=.5,s=0.;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<7;i++){s+=a*ns(p);p=m*p+7.3;a*=.5;}return s;}
float sm(float a,float b,float x){return smoothstep(a,b,x);} float sat(float x){return clamp(x,0.,1.);}
vec3 over(vec3 a,vec3 b,float k){return mix(a,b,sat(k));}
// heaped summer clouds: how dense at p, and how lit from L
float heap(vec2 p){float b=0.,a=.55;vec2 q=p;for(int i=0;i<6;i++){b+=a*(1.-abs(2.*ns(q)-1.));q=q*2.03+3.1;a*=.5;}return b;}
vec2 cloud(vec2 p,float cover,vec2 L){float d=heap(p)*.62+fbm(p*.6)*.5,e=heap(p+L*.10)*.62+fbm((p+L*.10)*.6)*.5;return vec2(sm(1.-cover,1.-cover+.13,d),sat(.5+(d-e)*3.2));}
// a far ridge: how high it stands at x
float ridge(float x,float s,float k){float a=.5,r=0.;x=x*k+s*17.3;for(int i=0;i<6;i++){r+=a*(1.-abs(2.*ns(vec2(x,s))-1.));x*=2.07;a*=.48;}return r;}
// a far town: its roofs at x, and its windows
float town(float x,float s,float k){float i=floor(x*k+s*9.1),r=h1(i+s*31.7);return .25+.75*r*r;}
vec3 stars(vec2 p,float n){vec2 g=p*n,i=floor(g),f=fract(g)-.5;float h=h2(i+3.7);vec2 o=(vec2(h2(i+1.3),h2(i+9.1))-.5)*.7;float d=length(f-o);return vec3(.85,.92,1.)*step(.86,h)*sm(.12*h,0.,d)*(.4+.6*h2(i+5.));}
// bits that blow about: soft discs or petals, n to the height
float bits(vec2 p,float n,float r,float s){vec2 g=p*n+s*13.,i=floor(g),f=fract(g)-.5;float h=h2(i+s);vec2 o=(vec2(h2(i+1.1),h2(i+2.2))-.5)*.6;f-=o;float a=h*6.3;f=mat2(cos(a),-sin(a),sin(a),cos(a))*f;f.x*=1.8;return step(.55,h)*sm(r,r*.55,length(f));}
`;
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), flat = new THREE.Scene(), eye = new THREE.Camera(); flat.add(quad);
export const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
// src: 'vec4 paint(vec2 p)' (p.y 0..1 up, p.x 0..A)
export function paint(R, W, H, src) {
  const m = new THREE.ShaderMaterial({ transparent: true, blending: THREE.NoBlending, depthTest: false, uniforms: { A: { value: W / H }, S: { value: 1 / H } }, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `${GLSL}${src}\nvoid main(){vec4 c=vec4(0.);for(int i=0;i<4;i++){vec2 o=vec2(float(i/2)-.5,mod(float(i),2.)-.5)*.5*S;vec4 q=paint(vec2(vUv.x*A,vUv.y)+o);q.rgb*=q.a;c+=q;}c/=4.;gl_FragColor=clamp(c,0.,1.);}` });
  R.setSize(W, H, false); R.setClearColor(0, 0); quad.material = m; const was = R.toneMapping; R.toneMapping = THREE.NoToneMapping; R.render(flat, eye); R.toneMapping = was; const c = canvas(W, H); c.getContext('2d').drawImage(R.domElement, 0, 0); m.dispose(); return c;
}
export function shoot3d(R, W, H, ss, scene, cam) { R.setSize(W * ss, H * ss, false); R.setClearColor(0, 0); cam.aspect = W / H; cam.updateProjectionMatrix(); R.render(scene, cam); const c = canvas(W, H), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(R.domElement, 0, 0, W, H); return c; }
// a layer in one colour, its light kept as k
export function tinted(c, col, k = 1) { const o = canvas(c.width, c.height), g = o.getContext('2d'); g.drawImage(c, 0, 0); g.globalCompositeOperation = 'source-atop'; g.globalAlpha = k; g.fillStyle = col; g.fillRect(0, 0, o.width, o.height); return o; }
// the layers, one over another, then finished. glow: how much of the bright spills; warm/cool: the print's own lights and darks
export function finish(W, H, layers, { glow = 0.5, from = 0.62, high = '#ffe9c8', low = '#1a2450', tone = 0.16, grain = 0.05, edge = 0.35, wrap = 0.35 } = {}) {
  const c = canvas(W, H), g = c.getContext('2d');
  for (const L of layers) { const { c: l, mode = 'source-over', a = 1, x = 0, y = 0, blur = 0 } = L.c ? L : { c: L }; g.globalCompositeOperation = mode; g.globalAlpha = a; g.filter = blur ? `blur(${blur * H}px)` : 'none'; g.drawImage(l, x * H, y * H); }
  g.filter = 'none'; g.globalAlpha = 1;
  const s = canvas(W / 2, H / 2), q = s.getContext('2d', { willReadFrequently: true }); q.drawImage(c, 0, 0, W / 2, H / 2); const d = q.getImageData(0, 0, s.width, s.height), p = d.data; for (let i = 0; i < p.length; i += 4) { const l = (p[i] * 0.35 + p[i + 1] * 0.5 + p[i + 2] * 0.15) / 255, k = Math.max(0, (l - from) / (1 - from)); p[i] *= k; p[i + 1] *= k; p[i + 2] *= k; } q.putImageData(d, 0, 0);
  g.globalCompositeOperation = 'screen'; for (const [b, a] of [[0.006, 0.5], [0.022, 0.55], [0.07, 0.6]]) { g.filter = `blur(${b * H}px)`; g.globalAlpha = a * glow; g.drawImage(s, 0, 0, W, H); } g.filter = 'none';
  g.globalCompositeOperation = 'soft-light'; g.globalAlpha = tone; const l = g.createLinearGradient(0, 0, 0, H); l.addColorStop(0, high); l.addColorStop(1, low); g.fillStyle = l; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'multiply'; g.globalAlpha = edge; const v = g.createRadialGradient(W / 2, H * 0.46, H * 0.42, W / 2, H * 0.5, H * 0.86); v.addColorStop(0, '#fff'); v.addColorStop(1, low); g.fillStyle = v; g.fillRect(0, 0, W, H);
  const n = canvas(512, 512), e = n.getContext('2d'), t = e.createImageData(512, 512); let r = 7; for (let i = 0; i < t.data.length; i += 4) { r = (r * 16807) % 2147483647; const u = (r / 2147483647) * 255; t.data[i] = t.data[i + 1] = t.data[i + 2] = u; t.data[i + 3] = 255; } e.putImageData(t, 0, 0); g.globalCompositeOperation = 'overlay'; g.globalAlpha = grain; g.fillStyle = g.createPattern(n, 'repeat'); g.fillRect(0, 0, W, H);
  return c;
}
