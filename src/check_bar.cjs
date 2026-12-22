const {sampleGrid,checkOutlets}=require('./downstream_geometry_lib.cjs');
const assert=require('node:assert/strict');
const {traceAt,depthSampler}=sampleGrid({y0:180,y1:760,u0:2,u1:240,step:.5});
const prev=new Map();
checkOutlets('bar',['版本','平時','門況','Y起_m','Y迄_m','取樣數','乾點','最小深度_m','最大轉角_deg','轉角位置_u_m','Y_m','乾點範圍Y_m','乾點範圍u_m'],({label,k,progress,image,geo})=>{
 const rows=[],key=k+'-'+progress;
 const signature=image.data.slice(0,182*image.width*4);
 if(label==='修正前')prev.set(key,signature);
 else if(prev.has(key))assert(signature.every((v,i)=>v===prev.get(key)[i]),'changed apron');
 const x=traceAt(image),h=depthSampler(geo);
 for(const [a,b] of [[180,329.5],[330,529.5],[530,639.5],[640,760]]){
  let n=0,dry=0,min=Infinity,turn=0,at,where,lo=999,hi=0,l=999,r=0;
  for(let y=a;y<=b;y+=.5)for(let u=2;u<=240;u+=.5){
    const X=x(u,y),z=h(X,y);
    if(z<=0){dry++;lo=Math.min(lo,y);hi=Math.max(hi,y);l=Math.min(l,u);r=Math.max(r,u)}
    n++;min=Math.min(min,z);
    if(Number.isInteger(y)){
      const t=Math.abs(Math.atan(x(u,y+1)-X)-Math.atan(X-x(u,y-1)))*180/Math.PI;
      if(t>turn){turn=t;at=u;where=y}
    }
  }
  rows.push([label,k,progress?'全倒':'抬升',a,b,n,dry,min.toFixed(4),turn.toFixed(3),at,where,dry?lo+'~'+hi:'',dry?l+'~'+r:'']);
 }
 return rows
}).catch(e=>{console.error(e.message);process.exitCode=1});
