// THE PAINTED SKIES behind (B) and in front (F) of each picture, in glsl: p is the point (0..1), c the paint so far, o what is in front
export const SKY = `
void glow(inout vec3 c,vec2 p,vec2 o,float r,vec3 k){float d=length(p-o)/r;c+=k*exp(-d*d);}
vec3 fall(float y,vec3 a,vec3 b,vec3 d){return y<.45?mix(a,b,sm(0.,.45,y)):mix(b,d,sm(.45,1.05,y));}
void wisp(inout vec3 c,vec2 p,float s,vec3 a,float k){vec2 q=p*vec2(1.6,7.)+s;float n=fbm(q+fbm(q*.7)*1.4);c=mix(c,a,sm(.52,.80,n)*k);}
void shafts(inout vec3 c,vec2 p,vec2 o,vec3 a,float k){vec2 q=p-o;float t=atan(q.y,q.x);float n=ns(vec2(t*9.,1.))*.6+ns(vec2(t*23.,5.))*.4;c+=a*k*sm(.42,.85,n)*sm(1.2,.1,length(q));}
void orb(inout vec3 c,vec2 p,vec2 o,float r,vec3 a,vec3 b){float d=length(p-o)-r,n=fbm(p*9.+3.);c+=b*.26*exp(-max(d,0.)*11.);vec3 m=mix(a,b,sm(.44,.62,n)*.45+.35*sm(-.3*r,-1.6*r,(p.x-o.x)-(p.y-o.y)*.4-r));fill(c,m,d);}
void wind(inout vec3 c,vec2 p,float s,vec3 a){for(int i=0;i<7;i++){float f=float(i)+s*7.,y=h1(f*3.1),x0=h1(f*1.7)*.8-.2,l=.35+.5*h1(f*5.3),t=(p.x-x0)/l;if(t>0.&&t<1.){float w=y+.045*sin(t*5.+f)+.05*t-p.y;c=mix(c,a,sm(.0042*sin(t*3.14),.0,abs(w))*.75);}}}
void water(inout vec3 c,vec2 p,float y,vec3 a,vec3 b,vec3 g){if(p.y<y){float d=(y-p.y),z=1./(d+.05);vec2 q=vec2((p.x-.5)*z*.9,z*2.6);float n=ns(q*vec2(1.6,3.))*.6+ns(q*vec2(4.,7.)+3.)*.4;c=mix(a,b,sm(0.,.30,d)+(n-.5)*.5);c=mix(c,g,sm(.62,.68,n)*.75);}}
`;
export const B = {
  falls: `c=fall(p.y,vec3(.10,.42,.66),vec3(.16,.52,.80),vec3(.50,.86,.96));vec2 q=vec2(p.x*9.,p.y*1.1);float n=fbm(q+vec2(0.,fbm(q*2.)*.3)),m=fbm(q*vec2(3.2,1.4)+4.);vec3 w=mix(vec3(.20,.56,.86),vec3(.72,.93,1.),sm(.36,.60,n));w=mix(w,vec3(1.),sm(.52,.66,m)*.9);w=mix(w,vec3(.12,.42,.74),sm(.42,.30,m)*.55);float e=abs(p.x-.47)-.31-.03*ns(vec2(p.y*6.,2.));fill(c,w,e);
    vec2 k=p*vec2(7.,4.)+3.;float rn=heap(k),rl=heap(k+vec2(-.10,.10));vec3 rk=mix(vec3(.10,.16,.34),vec3(.28,.42,.60),sm(-.06,.14,rn-rl));rk=mix(rk,vec3(.24,.52,.46),sm(.62,.78,rn)*.8);float z=.31+.03*ns(vec2(p.y*6.,2.))+.02*ns(vec2(p.y*22.,8.))-abs(p.x-.47);fill(c,rk,z);c=mix(c,vec3(.66,.90,1.),.55*sm(-.05,.0,z)*step(z,0.));shafts(c,p,vec2(.55,1.08),vec3(.80,.98,1.),.40);glow(c,p,vec2(.5,.05),.30,vec3(.20,.28,.30));clouds(c,p,.15,3.6,.11,4.,vec3(1.),vec3(.58,.84,.97),W);`,
};
export const F = {
  falls: `for(int i=0;i<26;i++){float f=float(i),h=h1(f*3.7);vec2 q=p-vec2(h1(f*9.1),.05+.5*h*h);lay(vec3(.92,.99,1.),length(q)-.003-.007*h1(f),.0006);}near(p,.015,3.6,.10,9.,vec3(1.),vec3(.66,.88,1.));`,
};
