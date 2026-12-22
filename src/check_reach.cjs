const {checkOutlets,sampleGrid}=require('./downstream_geometry_lib.cjs');
const assert=require('node:assert/strict');
const {depthSampler}=sampleGrid({y0:0,y1:1090,u0:2,u1:240,step:1});
const cuts=[0,30,90,182,232,640,760,817,878,975,1030,1090];
const refs=new Map();
checkOutlets('reach',['版本','平時','門況','Y起_m','Y末_m','有效段','乾點','動畫中位速度_m_s','最大相鄰速差_pct','位置_u_Y','最大轉角_deg'],({label,k,progress,geo,image})=>{
 const H=depthSampler(geo),W=image.width,P=image.path;
 const id=k+'-'+progress;
 if(refs.has(id))assert(Buffer.from(P.buffer).equals(refs.get(id)),'path moved');
 else refs.set(id,Buffer.from(P.buffer));
 const groups=cuts.slice(1).map(()=>({speeds:[],jump:0,dry:0,angle:0}));
 for(const u of [14,40,64,86,108,130,154,179,196,43,76,94,116,166,227]){
  let last=0,prev=null;
  for(let y=1;y<=1090;y++){
   const j=y*W+u+80,x=P[j],dx=x-P[j-W];
   if(699.0411+.963040693*(x-108)-.269355943*(y-1.5)<0||932.9284-.269355943*(x-108)-.963040693*(y-1.5)<0)break;
   if((u>80&&u<90&&y>=878&&y<=974)||(y<183&&[43,76,94,116,166,227].includes(u))||(progress&&y<133&&(u<53||u>141&&u<192))){last=0;prev=null;continue}
   const dt=image.data[4*j+1]-image.data[4*(j-W)+1];
   assert(dt>0);
   const v=Math.hypot(1,dx)/dt,g=groups[cuts.findIndex(c=>c>=y)-1];
   if(y>55&&H(x,y)<=0)g.dry++;
   g.speeds.push(v);
   if(last){
    const change=Math.abs(v/last-1)*100;
    if(change>g.jump){g.jump=change;g.where=u+'_'+y}
    g.angle=Math.max(g.angle,Math.abs(Math.atan(dx)-Math.atan(prev))*180/Math.PI);
   }
   last=v;prev=dx;
  }
 }
 return groups.map((g,i)=>[label,k,progress?'全倒':'抬升',cuts[i],cuts[i+1],g.speeds.length,g.dry,g.speeds.sort((a,b)=>a-b)[g.speeds.length>>1].toFixed(3),g.jump.toFixed(2),g.where,g.angle.toFixed(2)])
}).catch(e=>{console.error(e.stack.slice(0,500));process.exitCode=1})
