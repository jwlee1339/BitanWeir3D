const {checkOutlets,sampleGrid}=require('./downstream_geometry_lib.cjs');
const assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const prior=process.argv.includes('tip-baseline');
const {traceAt,depthSampler}=sampleGrid({y0:930,y1:1030,u0:2,u1:240,step:.5});
const head=['平時','門況','Y_m','洲左緣_X_m','洲右緣_X_m','乾段數','深槽_X_m','深度_m','左汊內緣流線_X_m','右汊內緣流線_X_m','乾點','最大轉角_deg','取樣數'];
checkOutlets(prior?'tip_before':'tip',head,({k,progress,geo,image})=>{
 const X=traceAt(image),H=depthSampler(geo),rows=[];
 const file=path.resolve(__dirname,'../../tmp/tip/entry'+k+progress+'.bin');
 const prefix=image.data.slice(0,930*image.width*4);
 const reference=prior||!fs.existsSync(file)?null:fs.readFileSync(file);
 if(prior)fs.writeFileSync(file,new Uint8Array(prefix.buffer));
 else if(reference){
   const first=new Uint8Array(prefix.buffer).findIndex((v,i)=>v!==reference[i]);
   assert.equal(first,-1,'Upstream change Y='+Math.floor(first/16/image.width));
 }
 let dry=0,max=0,extra=0,tail=0,n=0,worst=0;
 for(let y=930;y<=1030;y+=.5){
   let d=0,m=0,count=0;
   for(let u=2;u<=240;u+=.5){
     if(y<=974&&u>80&&u<90)continue;
     const x=X(u,y),h=H(x,y);
     d+=h<=0;count++;
     m=Math.max(m,Math.abs(Math.atan(X(u,y+1)-x)-Math.atan(x-X(u,y-1)))*180/Math.PI);
   }
   dry+=d;n+=count;if(m>max)worst=y;max=Math.max(m,max);
   let deep=-1,at=null,cut=[],wet=true;
   for(let i=0;i<=800;i++){
     const x=X(2,y)+(X(240,y)-X(2,y))*i/800,h=H(x,y);
     if((h>0)!==wet){wet=!wet;cut.push(x)}
     if(h>deep){at=x;deep=h}
   }
   if(cut.length)tail=y;
   if(cut.length>2)extra++;
   rows.push([k,progress?'全倒':'抬升',y,cut[0]?.toFixed(2),cut.at(-1)?.toFixed(2),cut.length/2,at.toFixed(1),deep.toFixed(2),X(80,y).toFixed(2),X(90,y).toFixed(2),d,m.toFixed(3),count]);
   if(!progress&&k===6&&y%10===0)console.error(rows.at(-1).join(','));
 }
 console.error({k,progress,dry,max,extra,tail,n,worst});
 if(!prior){assert.equal(dry,0);assert.equal(extra,0);assert(tail>=960&&tail<974);assert(max<2)}
 return rows
}).catch(e=>{console.error(e.stack.slice(0,450));process.exitCode=1});
