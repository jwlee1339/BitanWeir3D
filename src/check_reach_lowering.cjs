const {checkOutlets,sampleGrid}=require('./downstream_geometry_lib.cjs');
const assert=require('node:assert/strict');
const {depthSampler}=sampleGrid({y0:0,y1:1090,u0:2,u1:240,step:1});
checkOutlets('reach_lowering',['平時','門角_deg','堰前EL_m','出流孔數','越流固定段數','固定堰動畫強度_pct','有效取樣','乾點','最大相鄰速差_pct','速差位置_u_Y','最大相鄰轉角_deg','轉角位置_u_Y'],({lib,reach,k,geo,image})=>{
 const H=depthSampler(geo),W=image.width,P=image.path;
 // Within each inflow case the receiving water and its travel times
 // are cached. Evaluate each source state against that same geometry.
 function metrics(fixed){
 let n=0,dry=0,jump=0,angle=0,where='',bend='';
 for(const u of [14,40,64,86,108,130,154,179,196,43,76,94,116,166,227]){
  let last=0,prev=null;
  for(let y=1;y<=1090;y++){
   const j=y*W+u+80,x=P[j],dx=x-P[j-W];
   if(699.0411+.963040693*(x-108)-.269355943*(y-1.5)<0||932.9284-.269355943*(x-108)-.963040693*(y-1.5)<0)break;
   if((u>80&&u<90&&y>=878&&y<=974)||(y<183&&[43,76,94,116,166,227].includes(u))||(!fixed&&y<=53&&(u<53||u>141&&u<192))){last=0;prev=null;continue}
   n++;
   if(y>55&&H(x,y)<=0)dry++;
   const dt=image.data[4*j+1]-image.data[4*(j-W)+1];
   assert(dt>0);
   const v=Math.hypot(1,dx)/dt;
   if(last){
    const change=Math.abs(v/last-1)*100,turn=Math.abs(Math.atan(dx)-Math.atan(prev))*180/Math.PI;
    if(change>jump){jump=change;where=u+'_'+y}
    if(turn>angle){angle=turn;bend=u+'_'+y}
   }
   last=v;prev=dx;
  }
 }
 return [n,dry,jump.toFixed(3),where,angle.toFixed(3),bend]
 }
 const both=[metrics(false),metrics(true)],rows=[];
 for(const [n,dry,jump,,turn] of both)assert(n>14000&&!dry&&jump<5&&turn<9);
 for(let i=0;i<=200;i++){
   const f=lib.loweringFrame(k-1,i/200),m=lib.waterGeometry(f.stage,f.angles);
   reach.sync(true,true,m,k-1);
   assert.equal(geo,reach.tail.geometry);
   const fixed=m.wet.filter(a=>a.startsWith('FW-')).length;
   assert.equal(fixed,f.stage>13.50?4:0);
   assert.equal(m.wet.length-fixed,5);
   const t=Math.max(0,Math.min(1,(f.stage-13.5)/.08));
   rows.push([k,f.angle,f.stage,5,fixed,(100*t*t*(3-2*t)).toFixed(2),...both[+!!fixed]]);
 }
 return rows;
}).catch(e=>{console.error(e.stack.slice(0,500));process.exitCode=1})
