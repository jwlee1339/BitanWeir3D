const {checkOutlets,sampleGrid}=require('./downstream_geometry_lib.cjs');
const assert=require('node:assert/strict');
const grid=sampleGrid({y0:1,y1:32,u0:54,u1:140,step:.5});
checkOutlets('joint_clock',['平時','孔','門角數','齒縫數','出口幾何最大間距_m','最大橫向偏移_m','最小相鄰通過時間_s','最大相鄰速差_pct','最小動畫速度_m_per_s','最大動畫速度_m_per_s'],({k,lib,progress,image})=>{
 if(progress)return [];
 const x=grid.traceAt(image),bays=[64,86,108,130],error=bays.map(()=>0);
 for(let i=0;i<=400;i++){
  const f=lib.loweringFrame(k-1,i/4000),m=lib.waterGeometry(f.stage,f.angles);
  bays.forEach((cx,n)=>{
   const get=s=>m.strips.find(t=>t.name==='FG-'+(n+1)+s).rows;
   const a=get('.Flow').at(-1),b=get('.Out');
   assert(a[1]===20&&b.every((r,j)=>r[0]<=cx-7.5&&r[2]>=cx+7.5&&(!j||r[1]>b[j-1][1])));
   for(let j=0;j<5;j++)error[n]=Math.max(error[n],Math.abs(a[j]-b[0][j]));
  });
 }
 return bays.map((cx,n)=>{
  let shift=0,jump=0,min=Infinity,lo=Infinity,hi=0;
  for(let u=cx-7.5;u<=cx+7.5;u+=3){
   let prev=0;
   const clock=y=>image.data[4*(y*image.width+Math.round(u)+80)+1];
   for(let y=17;y<=30;y++){
    const dt=clock(y)-clock(y-1),v=Math.hypot(1,x(u,y)-x(u,y-1))/dt;
    shift=Math.max(shift,Math.abs(x(u,y)-u)); min=Math.min(min,dt);
    if(prev)jump=Math.max(jump,100*Math.abs(v/prev-1));
    lo=Math.min(lo,v);hi=Math.max(hi,v);prev=v;
   }
  }
  assert(error[n]<1e-6&&min>0&&jump<.1);
  return [k,n+1,401,6,error[n],shift,min,jump,lo,hi].map(v=>Number(v.toFixed(6)));
 })
}).catch(e=>{console.error(e.stack.slice(0,500));process.exitCode=1});
