// node scripts/rail-lab/exits.mjs <dist> [lat lon ...]
// Can you get out? Walks the floors of every underground platform round a place, 60 cm at a time, as feet do, and lists the
// platforms from which the street cannot be reached (bad), and those with no stair of their own (noStair: concourse.js).
// Without a place: central Tokyo's awkward ones, London, Paris, New York and Osaka
const [,, dist = 'dist', ...at] = process.argv, R = new URL('../', import.meta.url);
const { chrome } = await import(new URL('creator-lab/chrome.mjs', R)), { serve } = await import(new URL('ride-lab/serve.mjs', R));
const PLACES = at.length ? Array.from({ length: at.length >> 1 }, (_, i) => [at.slice(i * 2, i * 2 + 2).join(), +at[i * 2], +at[i * 2 + 1]]) : [['Shibuya', 35.6575, 139.7035], ['Sangen-jaya', 35.6437, 139.6699], ['Ikejiri-ohashi', 35.6505, 139.6845], ['Westminster', 51.501, -0.1247], ['Châtelet', 48.8583, 2.347], ['Times Square', 40.7557, -73.987], ['Umeda', 34.7025, 135.4959]];
const AUDIT = `(()=>{const V=__app.earthView,L=V.osm,H=0.6;const T=[...L.tiles.values()].filter(t=>t.mesh&&t.rail&&t.box),v=V.walk.pos.clone(),R=L.rail;
const seen=new Map(),comps=[],floor=(x,z,y)=>R.floorAt(x,z,y,true),key=(i,j,y)=>(i+40000)*1e5*64+(j+40000)*64+((Math.round(y/0.7)+32)&63);const t0=performance.now();
const names=[];for(const t of T)for(const s of t.rail.stations||[])if(s.underground){const p=R.trains.toScene(t,s.x,s.z,v.clone());names.push([p.x,p.z,s.en||s.name,s.y+t.mesh.position.y]);}
for(const t of T)for(const f of t.rail.floors){if(!f.under||!f.plat||performance.now()-t0>20000)continue;const o=(f.lo+f.hi)/2,p=f.P[0],q=f.P[1],n=f.N[0],s=R.trains.toScene(t,(p.x+q.x)/2+n[0]*o,(p.z+q.z)/2+n[1]*o,v.clone()),y0=(f.y[0]+f.y[1])/2+t.mesh.position.y;
 const i0=Math.round(s.x/H),j0=Math.round(s.z/H),y=floor(i0*H,j0*H,y0);if(y==null||seen.has(key(i0,j0,y)))continue;
 const g=V.groundAtXZ(s.x,s.z),nm=names.map(q=>[Math.hypot(q[0]-s.x,q[1]-s.z),q[2]]).sort((a,b)=>a[0]-b[0])[0];
 const c={tile:t.x+'/'+t.y,st:nm&&nm[0]<260?nm[1]:'?',at:[+s.x.toFixed(0),+y.toFixed(1),+s.z.toFixed(0)],deep:+(g-y).toFixed(1),n:0,top:-99,exit:false};comps.push(c);const Q=[[i0,j0,y]];seen.set(key(i0,j0,y),c);
 while(Q.length&&c.n<90000){const[i,j,h]=Q.pop();c.n++;const x=i*H,z=j*H;const up=h-V.groundAtXZ(x,z);if(up>c.top)c.top=+up.toFixed(1);if(up>-0.8){c.exit=true;continue;}if(!c.lift&&R.liftNear(v.set(x,h,z)))c.exit=c.lift=true;
  for(const[a,b]of[[1,0],[-1,0],[0,1],[0,-1]]){const e=floor((i+a)*H,(j+b)*H,h);if(e==null||Math.abs(e-h)>0.62)continue;const k=key(i+a,j+b,e),w=seen.get(k);if(w){if(w!==c&&w.exit)c.exit=true;continue;}seen.set(k,c);Q.push([i+a,j+b,e]);}}}
const bad=comps.filter(c=>!c.exit);return JSON.stringify({ms:Math.round(performance.now()-t0),platforms:comps.length,bad:bad.length,noStair:T.flatMap(t=>t.rail.under?.noStair||[]),list:bad}).replace(/\\},\\{/g,'},\\n{')})()`;
const site = await serve(dist), c = await chrome({ port: 9471 }), wait = (ms) => new Promise((k) => setTimeout(k, ms));
let bad = 0;
try {
  const p = await c.page(site.url + '?notitle', { w: 960, h: 560 }); await p.until('!!window.__app?.shipView?.char', 120000);
  await p.run('for (const b of document.querySelectorAll("button")) if (/ENGAGE/i.test(b.textContent)) b.click(); 1');
  for (const [name, lat, lon] of PLACES) {
    await p.run(`__app.earthView.walk.stop?.();__app.shipView.earthDrop('spot',${JSON.stringify({ name, mode: 'walk', heading: 0, lat, lon })});1`);
    await p.until('__app.mode==="earth" && !!__app.earthView.walk.ctrl && __app.earthView.walkWait==null && !__app.loader.active', 120000);
    await p.until('__app.earthView.osm.settled(700)', 60000).catch(() => console.log('(not all of it was there)')); await wait(2000);
    // (and all the city round it: half built, a square with none of its stairs yet looked like eighteen platforms shut in)
    await p.until('!__app.earthView.osm.building && !__app.earthView.osm.rail.job', 150000).catch(() => console.log('(still being built)'));
    const r = JSON.parse(await p.run(AUDIT)); bad += r.bad; console.log(name, JSON.stringify(r));
  }
} finally { await c.close(); }
process.exit(bad ? 1 : 0);
