const assert=require('node:assert/strict');
const {checkOutlets,sampleGrid}=require('./downstream_geometry_lib.cjs');
const gates=[64,86,108,130,196],fixed=[14.5,40.5,153.5,179],extra=[56.6,59.2,136,194.65];
const hdr=['平時','門角_deg','堰前EL_m','越流堰段','五孔出流數','五孔及轉流線最大轉角_deg_per_m','五孔及轉流線最大速差_pct','速差位置_u_Y','固定堰最大轉角_deg_per_m','固定堰最大速差_pct','無水樣點','消能池護床斷點','護床尾水交點_Y_m'];
checkOutlets('both_turn',hdr,({lib,reach,k,progress,geo,image,uniforms})=>{
 if(progress)return [];
 const depth=sampleGrid({y0:0,y1:100,u0:0,u1:1,step:.5}).depthSampler(geo);
 const routes=[...gates,...extra,...fixed].map(u=>{
   const at=sampleGrid({y0:1,y1:100,u0:u,u1:u,step:.5}).traceAt(image);
   const col=Math.round(u)+80,clock=y=>image.data[4*(y*image.width+col)+1];
   let angle=0,jump=0,prior=1.08,dir=0,where;
   const dry=[];
   for(let y=.5;y<=100;y+=.5){
     const x=at(u,y);
     if(y>=30&&depth(x,y)<=0)dry.push([x,y]);
     if(y%1)continue;
     const dx=x-at(u,y-1),v=Math.hypot(1,dx)/(clock(y)-clock(y-1));
     assert(v>0);
     const change=Math.abs(v/prior-1)*100;
     if(change>jump){jump=change;where=u+'_'+y}
     angle=Math.max(angle,Math.abs(Math.atan(dx)-dir)*180/Math.PI);
     prior=v;dir=Math.atan(dx);
   }
   console.log({k,u,jump,angle,where,dry:dry.length});
   return {u,angle,jump,where,dry}
 });
 const stats=rr=>{
   const worst=rr.reduce((a,b)=>a.jump>b.jump?a:b);
   return [Math.max(...rr.map(a=>a.angle)).toFixed(3),worst.jump.toFixed(3),worst.where]
 };
 const normal=stats(routes.slice(0,9)),fw=stats(routes.slice(9));
 const rows=[];
 for(let i=0;i<=400;i++){
   const f=lib.loweringFrame(k-1,i/4000),m=lib.waterGeometry(f.stage,f.angles);
   reach.sync(true,true,m,k-1);
   assert.equal(geo,reach.tail.geometry);
   const wet=m.wet.filter(n=>n.startsWith('FW')).length;
   assert.equal(wet,f.stage>13.5?4:0);assert.equal(m.wet.length-wet,5);
   let gaps=0,dry=0,join;
   for(const {u,dry:holes} of routes){
     const spill=fixed.indexOf(u);
     if(spill>=0&&!wet)continue;
     const bay=spill>=0?'FW-'+(spill+1):'FG-'+(u<75?1:u<97?2:u<119?3:u<141?4:5);
     const strip=n=>m.strips.find(s=>s.name===bay+n).rows;
     const flow=strip('.Flow'),out=bay==='FG-5'?flow:strip('.Out');
     if(flow!==out&&flow.at(-1).some((v,j)=>j<5&&Math.abs(v-out[0][j])>1e-6))gaps++;
     if(flow.some(r=>u<r[0]||u>r[2]))gaps++;
     const el=uniforms.tailEL.value;
     const height=y=>{
       const j=out.findIndex(r=>r[1]>=y);if(j<1)return -Infinity;
       const a=out[j-1],b=out[j];return a[4]+(b[4]-a[4])*(y-a[1])/(b[1]-a[1])
     };
     if(u===64){
       const j=out.findIndex(r=>r[4]<=el),a=out[j-1],b=out[j];
       join=a[1]+(b[1]-a[1])*(el-a[4])/(b[4]-a[4]);
     }
     for(const [x,y] of holes)if(y>=(bay==='FG-5'?52:30)&&(height(y)<=el||x<out[0][0]||x>out[0][2]))dry++;
   }
   rows.push([k,f.angle,f.stage,wet,5,...normal,...(wet?fw.slice(0,2):['','']),dry,gaps,join.toFixed(3)]);
   assert(!dry&&!gaps,rows.at(-1).join(','));
 }
 return rows;
}).catch(e=>{console.error(e.stack.slice(0,480));process.exitCode=1});
