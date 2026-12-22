const assert=require('node:assert/strict');
const {checkOutlets,sampleGrid}=require('./downstream_geometry_lib.cjs');
const {traceAt,depthSampler}=sampleGrid({y0:750,y1:1030,u0:2,u1:240,step:.5});
checkOutlets('north',['版本','平時','門況','Y_m','水域X_m','乾點','最小深度_m','最大轉角_deg','u_m','累計乾點'],({label,k,progress,geo,image})=>{
 const X=traceAt(image),H=depthSampler(geo),rows=[];
 let total=0,dry=0,min=99,sharp=0,where=0;
 for(let y=750;y<=1030;y+=.5){
  for(let u=2;u<=240;u+=.5){
   if(y>=878&&y<=974&&u>80&&u<90)continue;
   const x=X(u,y),h=H(x,y);
   min=Math.min(min,h);
   if(h<=0){if(!dry&&!progress)console.error(k,u,x,y);dry++;total++}
   if(Number.isInteger(y)){
     const t=Math.abs(Math.atan(X(u,y+1)-x)-Math.atan(x-X(u,y-1)))*180/Math.PI;
     if(t>sharp){sharp=t;where=u}
   }
  }
  if(y%10===0){
   let wet=false,span=[];
   for(let x=-390;x<=20;x+=.5){
    if((H(x,y)>0)!==wet){span.push(x);wet=!wet}
   }
   rows.push([label,k,progress?'全倒':'抬升',y,span.join(' '),dry,min.toFixed(2),sharp.toFixed(1),where,total]);
   dry=0;min=99;sharp=0
  }
 }
 assert.equal(total,0);
 for(const row of rows){
   const y=row[3],n=row[4].split(' ').length;
   if(y>=890&&y<=960){
     // Preserve every observed crossing in the CSV. A single half-metre
     // wet sample at the tapered margin cannot establish another arm.
     const spans=row[4].split(' ').map(Number);
     const widths=spans.filter((_,i)=>i%2).map((v,j)=>v-spans[2*j]);
     assert.equal(widths.filter(w=>w>.5).length,2,JSON.stringify(row));
     assert(widths.filter(w=>w>.5).every(w=>w>=10));
   }
   if(y===850||y===980||y===1010)assert.equal(n,2);
   if(y>=830)assert(+row[7]<4);
 }
 return rows;
}).catch(e=>{console.error(e.stack.slice(0,400));process.exitCode=1});
