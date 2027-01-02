// Which 3 m cells of a mission's area can be stood on: paste this into the console of the running game (npm run dev), on
// foot, with the area's middle as the drop. It copies the text that build-mission-grid.mjs wants.
//
// (A bigger area: set window.__gridN first, in cells of 3 m. scripts/mission-lab/scan.mjs does all of this by itself)
//
// A thing closes a cell only at the height of somebody standing there (a street under a railway is open), and the thin
// walls of a railway or its bank close whatever they pass through: they fell between the middles of two cells, and what is
// inside the bank at Miyashita was open ground to the Ryfts, with an echo in it.
// (Water is closed too: what walks does not swim. A bridge over it is open)
(()=>{const v=__app.earthView,N=window.__gridN||110,C=3,at=(k)=>(k-N/2+.5)*C,rows=[];
const seg=(x,z,ax,az,bx,bz)=>{const ex=bx-ax,ez=bz-az,u=Math.max(0,Math.min(1,((x-ax)*ex+(z-az)*ez)/(ex*ex+ez*ez||1)));return Math.hypot(ax+ex*u-x,az+ez*u-z)};
const inside=(P,x,z)=>{let c=false;for(let i=0,j=P.length-2;i<P.length;j=i,i+=2)if((P[i+1]>z)!==(P[j+1]>z)&&x<((P[j]-P[i])*(z-P[i+1]))/(P[j+1]-P[i+1])+P[i])c=!c;return c};
for(let j=0;j<N;j++){let r='';for(let i=0;i<N;i++){const x=at(i),z=at(j),y=v.standAtXZ(x,z);let o=!v.osm.postsNear(x,z,.9,[]).some(b=>b.min.y<y+1.7&&b.max.y>y+.5);
if(o)for(const b of v.osm.collidersNear(x,z,2.2,[])){if(b.min.y>y+1.7||b.max.y<y+.6)continue;const P=b.poly;if(b.open){const t=b.open(x,z,y);if(t!=null&&y+1.7<=t)continue}if(b.roof&&!b.bank&&!b.rail){const t=b.roof(x,z);if(t!=null&&t<y+.6&&inside(P,x,z))continue}
if(inside(P,x,z)){o=false;break}const m=b.rail||b.bank?1.55:.5;for(let a=0,q=P.length-2;a<P.length;q=a,a+=2)if(seg(x,z,P[q],P[q+1],P[a],P[a+1])<m){o=false;break}if(!o)break}if(o){const w=v.water?.at(x,z,{});if(w&&y<w.base+.6)o=false}r+=o?'.':'#'}rows.push(r)}copy(rows.join("\n")); return rows.length + " rows copied"})()
