// THE AZURE DRAGON's picture, drawn by this lab: the set behind and in front (painted by a shader), the dragon and its carp, the
// light, and the pen (toon.js). The creature is sculpted in beasts.js. The other cards are made in Blender (blender/)
import { finish, paint } from './stage.js';
import * as THREE from 'three';
import { toon } from './toon.js';
import { koi } from './props.js';
import { B, F, SKY } from './skies.js';
import { dragon } from './beasts.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// ---- shapes with ink round them. I: the ink. d: how far outside the shape, in heights
const SHAPES = `
const vec3 I=vec3(.082,.051,.11);
void fill(inout vec3 c,vec3 f,float d){c=mix(c,f,sm(.0012,-.0012,d));} void line(inout vec3 c,float d,float w){c=mix(c,c*vec3(.62,.58,.72),.55*sm(w*.45+.0009,w*.45-.0009,abs(d)));} void cut(inout vec3 c,vec3 f,float d,float w){fill(c,f,d);}
float dots(vec2 p,float n,float k){return 0.;}
// painted cloud: d is how far outside its outline, a its lit side, b its shade
vec4 vapour(vec2 p,float d,float s,vec3 a,vec3 b){float n=fbm(p*7.+s*5.),h=heap(p*vec2(5.,6.5)+s*3.);d+=(n-.5)*.040+(h-.5)*.020;float t=sat(-d/.15);vec3 c=mix(a,b,sm(.06,.62,t+(n-.5)*.35));c=mix(c,min(a*1.06,1.),sm(.028,.0,-d));return vec4(c,sm(.0035,-.0045,d));}
// a bank of cloud with round tops at y; k puffs to the height, each about r
float bank(vec2 p,float y,float k,float r,float s){float d=p.y-y+r*.5,i=floor(p.x*k);r=max(r,.60/k);for(int n=-2;n<=2;n++){float q=i+float(n),h=h1(q+s*31.),g=h1(q*1.7+s*9.);vec2 c=vec2((q+.5+(h-.5)*.35)/k,y-r*.42+(g-.5)*r*.75);d=min(d,length(p-c)-r*(.72+.42*h));d=min(d,length(p-c-vec2(.52/k,-.10*r))-r*(.46+.2*g));}return d;}
float puff(vec2 p,vec2 c,float s,float e){p=(p-c)/s;float d=max(length(p*vec2(.42,1.5))-.5,-.5-p.y*9.);for(int i=0;i<7;i++){float f=float(i)/6.-.5,h=h1(float(i)+e*17.);d=min(d,length(p-vec2(f*1.9,(.25-f*f)*.95*(.6+.6*h)))-(.24+.16*h)*(1.25-abs(f)*1.1));}return max(d,-.16-p.y)*s;}
// clouds in two tones and a light along the top
void clouds(inout vec3 c,vec2 p,float y,float k,float r,float s,vec3 a,vec3 b,float w){vec4 v=vapour(p,bank(p,y,k,r,s),s,a,b);c=mix(c,v.rgb,v.a);}
void island(inout vec3 c,vec2 p,vec2 o,float s,float e,vec3 a,vec3 b,float w){vec4 v=vapour(p,puff(p,o,s*1.15,e),e,a,b);c=mix(c,v.rgb,v.a*sm(-.20,.02,(p.y-o.y)/s));}
float fan(vec2 p,vec2 o,float n,float t){float a=atan(p.y-o.y,p.x-o.x)/6.2832*n+t;return abs(fract(a)-.5)*2.;}
// a range of hills: how far above it, and whether that slope is in the light
vec2 hill(vec2 p,float y0,float s,float k,float m){float y=y0+m*(ridge(p.x,s,k)-.42),g=(ridge(p.x+.002,s,k)-ridge(p.x-.002,s,k))*250.*m,x=p.x+(y-p.y)*.55;return vec2((p.y-y)/sqrt(1.+g*g*.7),step(0.,ridge(x+.03,s,k)-ridge(x-.03,s,k)+(ns(p*9.)-.5)*.03));}
`;
const sh = (body) => `${SHAPES}${SKY}vec4 paint(vec2 p){vec3 c=vec3(0.);float d,W=.0042;${body}return vec4(c,1.);}`, over = (body) => `${SHAPES}${SKY}vec4 o=vec4(0.);void lay(vec3 f,float d,float w){float a=sm(w*.4+.0010,w*.4-.0010,d);o=mix(vec4(o.a<.004?f:o.rgb,o.a),vec4(f,1.),a);}void near(vec2 p,float y,float k,float r,float s,vec3 a,vec3 b){vec4 v=vapour(p,bank(p,y,k,r,s),s,a,b);o=mix(vec4(o.a<.004?v.rgb:o.rgb,o.a),vec4(v.rgb,1.),v.a);}vec4 paint(vec2 p){o=vec4(0.);float d,W=.0042;${body}return o;}`;

// one picture. o: { cam: [from, to, fov], roll, key: [dir, colour, k], amb: [colour, k], rim, line, behind, front, make(X) }
function pic(o) {
  return async ({ R, W, H, ss, bare }) => {
    const S = new THREE.Scene(), cam = new THREE.PerspectiveCamera(o.cam[2], W / H, 0.05, 60), X = { S };
    cam.position.set(...o.cam[0]); cam.up.set(Math.sin(o.roll || 0), Math.cos(o.roll || 0), 0); cam.lookAt(...o.cam[1]);
    const k = new THREE.DirectionalLight(o.key[1], Math.PI * o.key[2]), at = V(...o.cam[1]); k.target.position.copy(at); k.position.set(...o.key[0]).normalize().multiplyScalar(9).add(at); k.castShadow = true; k.shadow.mapSize.set(8192, 8192); k.shadow.bias = -0.0004; k.shadow.normalBias = 0.018; Object.assign(k.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: 1, far: 20 }); S.add(k, k.target, new THREE.AmbientLight(o.amb[0], Math.PI * o.amb[1]));
    await o.make?.(X); S.updateMatrixWorld(true);
    const back = paint(R, W, H, o.behind), body = toon(R, W, H, ss, S, cam, { rim: o.rim, line: o.line, ink: o.ink, dz: o.dz, fold: o.fold, key: V(...o.key[0]), hatch: o.hatch }), out = bare ? body : finish(W, H, [back, { c: back, blur: 0.0014 }, body, ...(o.front ? [paint(R, W, H, o.front)] : [])], { glow: 0.5, from: 0.70, tone: 0.20, grain: 0.025, edge: 0.26, ...o.fin });
    S.traverse((m) => { if (m.isMesh && !m.isSkinnedMesh) m.geometry.dispose(); }); return out;
  };
}
export const SCENES = {
  // THE AZURE DRAGON, up out of its waterfall
  falls: pic({ cam: [[0, 1.0, 7.2], [0, 1.12, 0], 24], key: [[0.5, 0.9, 1], '#fffdf0', 0.62], amb: ['#7a90d8', 0.5], rim: [-0.8, 0.7, '#d8fbff', 0.34], dz: 0.06,
    make: ({ S }) => { S.add(dragon({ skin: '#2f86e8', dark: '#1a52b8', belly: '#fff0c8', belly2: '#f4bc60', mane: '#f2fdff', tip: '#56dcf0', horn: '#e0a030', eye: '#ffe23a' }, [V(1.72, 2.5, -1.4), V(1.18, 1.85, -1.1), V(0.9, 1.15, -0.7), V(1.05, 0.45, -0.3), V(0.45, 0.02, 0.1), V(-0.5, 0.05, 0.15), V(-1.05, 0.5, -0.2), V(-1.0, 1.15, -0.6), V(-0.45, 1.6, -0.8), V(0.1, 1.95, -0.5), V(0.14, 1.92, 0.05), V(0.02, 1.66, 0.4)], { r: 0.27, rep: [9, 34], hs: 0.98, look: V(-0.75, 1.05, 2.1), head: { open: 0.7, up: V(0.12, 1, 0.1), sd: 3 }, up: V(0, 0.3, -1), legs: [{ t: 0.68, s: -1, root: 0.35, joints: [V(-0.66, 0.42, 0.42), V(-0.36, 0.72, 0.72)], toes: V(0.45, 0.75, 0.42), top: V(-0.3, -0.25, 1), tuft: V(-0.5, -0.8, 0.1) }, { t: 0.345, s: 1, root: 0.1, joints: [V(1.30, 0.98, 0.20), V(1.13, 0.64, 0.52)], toes: V(-0.25, -0.75, 0.5), top: V(0.15, 0.5, 0.85), tuft: V(0.45, 0.95, -0.1), thigh: 1.5 }] })); S.add(koi([V(0.62, 0.42, 0.9), V(0.42, 0.66, 0.9), V(0.16, 0.74, 0.92), V(-0.06, 0.66, 0.96)], 0.085), koi([V(-1.34, 0.05, 0.6), V(-1.30, 0.28, 0.6), V(-1.16, 0.46, 0.6), V(-0.98, 0.52, 0.62)], 0.066, '#f0c030')); },
    behind: sh(B.falls),
    front: over(F.falls) }),
};
