const {checkOutlets,sampleGrid}=require('./downstream_geometry_lib.cjs');
const assert=require('node:assert/strict');
const {traceAt}=sampleGrid({y0:1,y1:68,u0:54,u1:140,step:.5});
checkOutlets('basin_clock',['平時','閘孔','檢查流線數','距堰起_m','距堰迄_m','非正時間差','最大相鄰速差_pct','最大相鄰轉角_deg_per_m','齒間粒子中心最小淨距_m'],({k,progress,image})=>{
 if(progress)return [];
 const x=traceAt(image),rows=[];
 for(let i=0;i<4;i++){
  const c=64+i*22;
  for(const [a,b] of [[0,8],[8,20],[20,55],[55,68]]){
   let jump=0,angle=0,reverse=0;
   for(let u=c-10;u<=c+10;u+=.5){
    const clock=y=>image.data[4*(y*image.width+Math.round(u)+80)+1];
    let v=1.08,dir=0;
    for(let y=1;y<=b;y++){
      const dx=x(u,y)-x(u,y-1),dt=clock(y)-clock(y-1),speed=Math.hypot(1,dx)/dt;
      if(y>a){
       if(dt<=0)reverse++;
       jump=Math.max(jump,100*Math.abs(speed/v-1));
       angle=Math.max(angle,Math.abs(Math.atan(dx)-dir)*180/Math.PI);
      }
      v=speed;dir=Math.atan(dx);
    }
   }
   let gap=Infinity;
   for(let n=-3;n<3;n++)for(let y=10.5;y<=13.5;y+=.5){
     const u=c+3*(n+.5);
     for(let tooth=-3;tooth<=3;tooth++)gap=Math.min(gap,Math.abs(x(u,y)-c-3*tooth)-.5);
   }
   assert(!reverse&&gap>.99);
   rows.push([k,i+1,41,a,b,reverse,jump.toFixed(3),angle.toFixed(3),a===8?gap.toFixed(2):'']);
  }
 }
 return rows;
}).catch(e=>{console.error(e.stack.slice(0,500));process.exitCode=1})
