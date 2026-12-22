const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),out=path.resolve(root,'../docs/suspension');
const read=f=>fs.readFileSync(path.join(root,f),'utf8').replaceAll('\r\n','\n').replace(/^\uFEFF/,'');
const source=read('碧潭全地形3D.html').split('<script type="module">')[1].split('</script>')[0];
const grid=JSON.parse(source.match(/createReach\(T,scene,water,(\{[^\n]+\}),/)[1]);
const buffer=Buffer.from(source.match(/new Float32Array\(Uint8Array.from\(atob\('([^']+)'/)[1],'base64');
const heights=new Float32Array(buffer.buffer,buffer.byteOffset,buffer.byteLength/4);
const {terrainFrame}=new Function(source.slice(source.indexOf('function terrainFrame('),source.indexOf('// Tables 3-3'))+'\nreturn {terrainFrame}')();
const frame=terrainFrame(grid),data=JSON.parse(read('QA/city.json'));
const ground=([e,n])=>frame.elevation(heights,...frame.local(e+304000,n+2761000));
const file=read('src/suspension.js');assert(source.includes(file));
const {suspensionReference,suspensionPaths,buildSuspension}=new Function(file+';return {suspensionReference,suspensionPaths,buildSuspension}')();
const ref=suspensionReference(),{site,cross,span,deck,main,stations,start,end}=ref;
const routes=suspensionPaths(ref,ground);
const close=(a,b)=>assert(Math.abs(a-b)<.00001,a+' != '+b);
const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const f=h=>+h.toFixed(3);
const write=(name,rows)=>fs.writeFileSync(path.join(out,name+'.csv'),'\uFEFF'+rows.map(a=>a.join(',')).join('\r\n')+'\r\n');
close(dist(site(0),site(span)),200);
close(dist(site(start),site(end)),186.6);
close(dist(site(100,-1.75),site(100,1.75)),3.5);
close(main(0)-deck(0),20);close(main(200)-deck(200),20);
close(main(0)-main(-52),24.32);close(main(200)-main(252),24.32);
close((main(0)+main(200))/2-main(100),ref.sag);
close(deck(100)-(deck(0)+deck(200))/2,ref.camber);
close(main(100)-deck(100),3.35);
close(deck(0),deck(start));close(deck(end),deck(span));
assert.equal(stations.length,94);
const old=data.bridges[41612547],L=dist(...old),margin=(L-186.6)/2;
const oldH=s=>26.5+.5*s/L-.9*Math.sin(Math.PI*s/L);
const oldCable=s=>oldH(s)+3.7+16.5*((s-margin)*2/186.6-1)**2;
const profile=[['新西塔起算_m','東距_TWD97_m','北距_TWD97_m','新橋面或平台_EL_m','新主索_EL_m','地表_EL_m','舊塔間相對里程_m','舊橋面_EL_m','舊主索_EL_m']];
for(const s of [0,start,...Array.from({length:19},(_,i)=>10*(i+1)),end,200]){
 const [e,n]=site(s),o=margin+186.6*s/span;
 profile.push([s,304000+e,2761000+n,deck(s),main(s),ground([e,n]),o-margin,oldH(o),oldCable(o)].map(f));
}
write('profile',profile);
// Align both elevation plots on the new horizontal axis (not a normalized span).
const projection=([x,y])=>(x-25.2)*(site(1)[0]-25.2)+(y-41.2)*(site(1)[1]-41.2);
const oldLocal=s=>projection(old[0])+s/L*(projection(old[1])-projection(old[0]));
const samples=Array.from({length:201},(_,i)=>i);
const lines={
 oldDeck:samples.map(i=>[oldLocal(i*L/200),oldH(i*L/200)].map(f)),
 oldCable:samples.map(i=>[oldLocal(margin+i*186.6/200),oldCable(margin+i*186.6/200)].map(f)),
 deck:samples.map(s=>[s,f(deck(s))]),cable:samples.map(s=>[s,f(main(s))])
};
fs.writeFileSync(path.join(out,'profile.js'),'const profiles='+JSON.stringify(lines)+';\n');
let minClear=100;
for(let s=start;s<=end+.00001;s+=.1){
 for(const w of [-1.75,0,1.75])minClear=Math.min(minClear,deck(s)-ground(site(s,w)));
 assert(main(s)-deck(s)>3.34);
}
assert(minClear>0);
const check=[['步道','入口_EL_m','末段_EL_m','接地中心_EL_m','末端最大與地表差_m','最小淨露出_m','最大階差_m']];
for(const r of routes){
 const {id,nodes,tail,steps}=r;
 close(nodes[0].level,id.startsWith('西')?deck(0):deck(200));
 let low=10,step=0;
 for(const [i,a] of nodes.entries()){
   const b=nodes[i+1];
   if(b)step=Math.max(step,a.level-b.level);
   for(let j=0;j<2;j++)for(let t=0;t<=1;t+=.125)for(let v=0;v<=1;v+=.125){
     const mix=(p,q,x)=>p.map((m,k)=>m+x*(q[k]-m));
     const edge=(pts,k)=>pts===tail?pts[k]:[...pts[k],!b?a.toe[k]:pts===a.pts||steps?a.level:b.level];
     const dest=b?b.pts:tail;
     const A=edge(a.pts,j),B=edge(dest,j),C=edge(dest,j+1),D=edge(a.pts,j+1);
     const p=t>=v?mix(mix(A,B,(t-v)/(1-v||1)),C,v):mix(mix(A,D,(v-t)/(1-t||1)),C,t);
     low=Math.min(low,p[2]-ground(p));
   }
 }
 console.log(id,'minimum path minus DEM',f(low),'largest step',f(step));
 assert(low>.01&&step<=.177,id);
 const delta=Math.max(...tail.map(pt=>pt[2]-ground(pt)));
 close(delta,.035);
 check.push([id,...[nodes[0].level,nodes.at(-1).level,tail[1][2],delta,low,steps?step:0].map(f)]);
}
write('landings',check);
const quad=(...args)=>{for(const p of args.slice(0,4))assert(p.length===3&&p.every(Number.isFinite))};
buildSuspension(ref,{ground,quad,z:(p,h)=>[p[0],p[1],h],
 spanBox:(a,b,w,h)=>{quad(a,b,a,b);assert(w>0&&h>0&&dist(a,b)>0)},post:(p,l,h)=>assert(p.every(Number.isFinite)&&h>l)});
console.log('West east',site(0),site(200),'minimum timber elevation above terrain',f(minClear),'old sag',f((oldCable(margin)+oldCable(L-margin))/2-oldCable(L/2)));
