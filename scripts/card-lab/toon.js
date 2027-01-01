// THE ANIME DRAWING: cel colour in two tones, with what a painter adds over it: a warm edge where light turns to shadow, a soft
// fall of light down the form, dark in the creases, a ring of shine in the hair, light spilling round the edge. The line is
// thin, and is drawn in a deep shade of whatever colour it bounds. A first pass says for each point which thing it is of, which
// way it faces and how far off it is; lines go where those change
import * as THREE from 'three';
import { canvas } from './stage.js';
const GRAD = (() => { const n = 128, t = new THREE.DataTexture(new Uint8Array(Array.from({ length: n }, (_, i) => { const x = Math.min(1, Math.max(0, (i / n - 0.60) / 0.035)), v = 255 * x * x * (3 - 2 * x); return [v, v, v, 255]; }).flat()), n, 1); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })();
export const flat = (color, o = {}) => new THREE.MeshToonMaterial({ color, gradientMap: GRAD, ...o });
export const lit = (color, k = 1, o = {}) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), ...o });
const FACE = /Face|Eye|Mouth|Brow|Lash/i;
// a character's own materials as flat ones, for the time of the picture
export function flatten(root, tint) {
  const was = [], made = new Map();
  root.traverse((m) => {
    if (!m.isMesh) return; was.push([m, m.material, m.visible]); if (m.userData.ink) { m.visible = false; return; }
    const one = (s) => { if (!s || s.isOutline) return new THREE.MeshBasicMaterial({ visible: false }); if (made.has(s)) return made.get(s);
      if (s.isMeshBasicMaterial) { made.set(s, s.clone()); return made.get(s); }
      const face = FACE.test(s.name || ''), hair = /hair/i.test(s.name || ''), o = { name: s.name, color: s.color?.clone() || new THREE.Color(1, 1, 1), map: s.map || null, side: s.side, transparent: s.transparent, alphaTest: s.transparent ? 0 : s.alphaTest || 0, depthWrite: s.depthWrite, opacity: s.opacity, polygonOffset: s.polygonOffset, polygonOffsetFactor: s.polygonOffsetFactor, polygonOffsetUnits: s.polygonOffsetUnits };
      if (face || /skin|body/i.test(s.name || '')) o.color.multiplyScalar(1.5); if (face && tint) o.color.multiply(tint); const t = face ? new THREE.MeshBasicMaterial(o) : new THREE.MeshToonMaterial({ ...o, gradientMap: GRAD, emissive: s.emissive?.clone() || new THREE.Color(0), emissiveMap: s.emissiveMap || null, emissiveIntensity: (s.emissiveIntensity ?? 1) * 0.8 }); t.userData.face = face; t.userData.hair = hair; t.visible = s.visible; made.set(s, t); return t; };
    m.material = Array.isArray(m.material) ? m.material.map(one) : one(m.material);
  });
  return () => { for (const [m, s, v] of was) { m.material = s; m.visible = v; } };
}
const PASS = { vertexShader: `#include <common>
#include <uv_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
varying vec3 vN;varying float vD;varying vec2 vT;
void main(){vT=uv;
#include <beginnormal_vertex>
#include <morphinstance_vertex>
#include <morphnormal_vertex>
#include <skinbase_vertex>
#include <skinnormal_vertex>
#include <defaultnormal_vertex>
#include <begin_vertex>
#include <morphtarget_vertex>
#include <skinning_vertex>
#include <project_vertex>
vN=transformedNormal;vD=-mvPosition.z;}`, fragmentShader: `uniform float id,cutA;uniform sampler2D tx;uniform mat3 tm;uniform float hasT;varying vec3 vN;varying float vD;varying vec2 vT;void main(){if(hasT>.5&&texture2D(tx,(tm*vec3(vT,1.)).xy).a<cutA)discard;vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;gl_FragColor=vec4(id,n.xy,vD);}` };
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), S2 = new THREE.Scene(), eye = new THREE.Camera(); S2.add(quad);
// line: [round the outside, within], in hundredths of the height. rim: [x, y to where the light is, colour, how wide]
export function toon(R, W, H, ss, scene, cam, { line = [0.15, 0.10], ink = '#2a1426', rim = null, dz = 0.05, fold = 0.25, wob = 0.5, key = null, hatch = 0, soft = 1, sky = '#cfe0ff' } = {}) {
  const w = W * ss, h = H * ss, col = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType }), geo = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  cam.aspect = W / H; cam.updateProjectionMatrix(); const sh = R.shadowMap.type; R.toneMapping = THREE.NoToneMapping; R.shadowMap.type = THREE.PCFShadowMap; R.setClearColor(0, 0); R.setRenderTarget(col); R.clear(); R.render(scene, cam);
  const was = [], by = new Map(); let n = 1;
  scene.traverse((m) => { if (!m.isMesh || !m.visible) return; was.push([m, m.material]); const one = (s) => { const thin = s.userData.noInk || (s.transparent && !s.userData.face); const key = m.userData.as || s.uuid + (m.userData.each ? m.uuid : ''); if (!by.has(key)) by.set(key, n++); const id = by.get(key) * (s.userData.face || s.userData.plain ? -1 : 1) + (s.userData.hair ? 0.4 : 0), q = new THREE.ShaderMaterial({ ...PASS, side: THREE.DoubleSide, uniforms: { id: { value: id }, cutA: { value: Math.max(0.5, s.alphaTest || 0) }, tx: { value: s.map }, hasT: { value: s.map && (s.transparent || s.alphaTest > 0) ? 1 : 0 }, tm: { value: s.map ? (s.map.updateMatrix(), s.map.matrix) : new THREE.Matrix3() } } }); q.visible = s.visible && !thin; q.polygonOffset = s.polygonOffset; q.polygonOffsetFactor = s.polygonOffsetFactor; q.polygonOffsetUnits = s.polygonOffsetUnits; return q; }; m.material = Array.isArray(m.material) ? m.material.map(one) : one(m.material); });
  R.shadowMap.autoUpdate = false; R.setRenderTarget(geo); R.clear(); R.render(scene, cam); R.shadowMap.autoUpdate = true; R.setRenderTarget(null); R.shadowMap.type = sh;
  for (const [m, s] of was) { for (const q of [m.material].flat()) q.dispose(); m.material = s; }
  const c3 = (x) => new THREE.Color(x), m = new THREE.ShaderMaterial({ depthTest: false, blending: THREE.NoBlending, uniforms: { C: { value: col.texture }, G: { value: geo.texture }, px: { value: new THREE.Vector2(1 / w, 1 / h) }, L: { value: new THREE.Vector2(line[0] * h / 100, line[1] * h / 100) }, ink: { value: c3(ink) }, dz: { value: dz }, fold: { value: fold }, wob: { value: wob }, rd: { value: rim ? new THREE.Vector2(rim[0], rim[1]).normalize().multiplyScalar((rim[3] || 0.8) * h / 100) : new THREE.Vector2() }, rc: { value: c3(rim ? rim[2] : 0) }, rk: { value: rim ? 1 : 0 }, kd: { value: key ? key.clone().normalize().transformDirection(cam.matrixWorldInverse) : new THREE.Vector3() }, ht: { value: key ? soft : 0 }, sky: { value: c3(sky) } },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `varying vec2 vUv;uniform sampler2D C,G;uniform vec2 px,L,rd;uniform vec3 ink,rc;uniform float dz,fold,wob,rk,ht;uniform vec3 kd,sky;
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float sm2(float d){return smoothstep(-.10,.10,d);}
bool free(float i){return i>0.&&fract(i)<.2;}
bool diff(vec4 a,vec4 b){return abs(a.x-b.x)>.05&&!(a.x<0.&&b.x<0.);}
void main(){vec4 g=texture2D(G,vUv);float k=1.-wob*.5+wob*ns(vUv*9.)*1.3;float e=0.;vec3 near=vec3(0.);float nw=0.;
 for(int i=0;i<12;i++){float a=float(i)*.5236;vec2 d=vec2(cos(a),sin(a));
  for(int j=1;j<=3;j++){vec2 o=d*L.x*k*(float(j)/3.)*px;vec4 q=texture2D(G,vUv+o);bool o1=g.x==0.,o2=q.x==0.;if(o1!=o2){e=1.;if(o2==false){vec4 z=texture2D(C,vUv+o*1.6);if(z.a>0.){near+=z.rgb/z.a;nw+=1.;}}}else if(!o1&&abs(g.w-q.w)>dz*6.&&diff(g,q))e=1.;}
  if(g.x!=0.){for(int j=1;j<=2;j++){vec2 o=d*L.y*k*(float(j)/2.)*px;vec4 q=texture2D(G,vUv+o),r=texture2D(G,vUv-o);if(q.x!=0.&&r.x!=0.){if(diff(g,q))e=1.;if(free(g.x)&&free(q.x)&&free(r.x)){if(abs(q.w+r.w-2.*g.w)>dz)e=1.;vec3 n1=vec3(q.yz,sqrt(max(0.,1.-dot(q.yz,q.yz)))),n2=vec3(r.yz,sqrt(max(0.,1.-dot(r.yz,r.yz))));if(dot(n1,n2)<fold)e=1.;}}}}}
 vec4 c=texture2D(C,vUv);if(c.a>0.)c.rgb/=c.a;
 vec3 n=vec3(g.yz,sqrt(max(0.,1.-dot(g.yz,g.yz))));float nl=dot(n,kd),fr=fract(abs(g.x));
 if(ht>0.&&g.x>0.){
  // creases: what stands close in front darkens
  float ao=0.;for(int i=0;i<16;i++){float a=float(i)*2.4,r=sqrt((float(i)+.5)/16.);vec4 q=texture2D(G,vUv+vec2(cos(a)*px.x/px.y,sin(a))*r*.030);float dd=g.w-q.w;if(q.x!=0.)ao+=smoothstep(.012,.06,dd)*smoothstep(.55,.20,dd);}ao/=16.;
  c.rgb*=mix(vec3(1.),vec3(.50,.42,.62),min(1.,ao*1.5)*ht);
  c.rgb*=mix(.84,1.12,smoothstep(-.3,1.,nl));
  float l=dot(c.rgb,vec3(.3,.55,.15));float band=smoothstep(.10,.19,nl)*smoothstep(.34,.22,nl);c.rgb=mix(c.rgb,max(vec3(0.),mix(vec3(l),c.rgb,1.7))*vec3(1.12,.92,.90),band*.8*ht);
  c.rgb+=sky*(.05+.10*c.rgb)*max(0.,n.y)*ht;
  float sp=smoothstep(.972,.988,nl+.02*ns(vUv*40.));if(fr<.2)c.rgb=mix(c.rgb,vec3(1.,.98,.94),sp*.22);
  if(fr>.2){float j=ns(vec2(vUv.x*150.,vUv.y*6.))*.16+ns(vec2(vUv.x*420.,3.))*.08,y=n.y+j;float ring=smoothstep(.50,.53,y)*smoothstep(.70,.64,y);c.rgb=mix(c.rgb,min(vec3(1.),c.rgb*1.9+.16),ring*.75);}
 }
 if(rk>.5&&g.x!=0.){vec4 q=texture2D(G,vUv+rd*px*(.5+.5*ns(vUv*6.+3.)));float k2=0.;for(int j=1;j<=7;j++){vec4 z=texture2D(G,vUv+rd*px*(float(j)/7.)*3.4);if(z.x==0.||z.w-g.w>.16){k2=1.-float(j-1)/7.;break;}}c.rgb+=rc*k2*k2*.20;if(q.x==0.||q.w-g.w>.16)c.rgb=mix(c.rgb,rc*1.08,.72);}
 vec3 lc=nw>0.?near/nw:c.rgb;lc=mix(pow(max(lc,0.),vec3(1.35))*.20,ink,.45);
 c.rgb=mix(12.92*c.rgb,1.055*pow(max(c.rgb,0.),vec3(1./2.4))-.055,step(.0031308,c.rgb));vec3 I=mix(12.92*lc,1.055*pow(max(lc,0.),vec3(1./2.4))-.055,step(.0031308,lc));
 c.rgb=mix(c.rgb,I,e*.92);c.a=max(c.a,e);c=clamp(c,0.,1.);gl_FragColor=vec4(c.rgb*c.a,c.a);}` });
  quad.material = m; R.setSize(w, h, false); R.render(S2, eye); const o = canvas(W, H), x = o.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(R.domElement, 0, 0, W, H); m.dispose(); col.dispose(); geo.dispose(); return o;
}
