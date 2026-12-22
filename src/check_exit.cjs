const {checkOutlets,sampleGrid}=require('./downstream_geometry_lib.cjs');
const assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const before=process.argv.includes('exit-baseline');
const {traceAt,depthSampler}=sampleGrid({y0:990,y1:1095,u0:2,u1:240,step:.5});
const edge=(x,y)=>Math.min(699.0411+.963040693*(x-108)-.269355943*(y-1.5),932.9284-.269355943*(x-108)-.963040693*(y-1.5));
checkOutlets(before?'exit_before':'exit',['平時','門況','Y_m','水域X_m','深槽X_m','左線X_m','右線X_m','取樣數','乾點','最大轉角_deg','已流出'],({k,progress,geo,image})=>{
 const H=depthSampler(geo),X=traceAt(image),rows=[],gone=new Set();
 const file=path.resolve(__dirname,'../../tmp/exit/prefix'+k+progress+'.bin');
 const prefix=Buffer.from(image.data.buffer,0,990*image.width*16);
 if(before)fs.writeFileSync(file,prefix);else if(fs.existsSync(file))assert(prefix.equals(fs.readFileSync(file)));
 let dry=0,total=0,max=0,min=100,end=0;
 for(let y=990;y<=1095;y+=.5){
  let n=0,d=0,m=0;
  for(let u=2;u<=240;u+=.5){
   const x=X(u,y);
   if(edge(x,y)<0){gone.add(u);continue}
   assert(!gone.has(u));n++;end=y;
   const h=H(x,y);min=Math.min(min,h);if(h<=0)d++;
   m=Math.max(m,Math.abs(Math.atan(X(u,y+1)-x)-Math.atan(x-X(u,y-1)))*180/Math.PI);
  }
  let wet=false,span=[],deep=0,at='';
  for(let i=-1500;i<=-480;i++){
   const x=i/4,h=H(x,y);
   if((h>0)!==wet){span.push(x);wet=!wet}
   if(h>deep){at=x;deep=h}
  }
  max=Math.max(m,max);total+=n;dry+=d;
  const trace=u=>edge(X(u,y),y)>=0?X(u,y).toFixed(2):'';
  rows.push([k,progress?'全倒':'抬升',y,span.join(' '),at,trace(76),trace(94),n,d,m.toFixed(3),gone.size]);
  if(k===6&&!progress&&y%5===0)console.error(rows.at(-1).join(','));
  if(gone.size===477&&!span.length)break;
 }
 console.error({k,progress,dry,total,max,min,end,exits:gone.size});
 if(!before){assert.equal(dry,0);assert.equal(gone.size,477);assert(max<2)}
 return rows
}).catch(e=>{console.error(e.stack.slice(0,550));process.exitCode=1});
