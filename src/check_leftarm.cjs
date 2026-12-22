const {checkOutlets,sampleGrid}=require('./downstream_geometry_lib.cjs');
const assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const baseline=process.argv.includes('leftarm-baseline');
const {traceAt,depthSampler}=sampleGrid({y0:830,y1:1020,u0:2,u1:240,step:.5});
const saved=path.resolve(__dirname,'../../tmp/leftarm');
const head=['平時','門況','區段','計算點數','左汊乾點','最大轉角_deg','最小深度_m','右汊最大位移_m','右汊最大深度差_m','右汊最大通過時間差_s'];
checkOutlets(baseline?'leftarm_before':'leftarm',head,({k,progress,geo,image})=>{
 const X=traceAt(image),H=depthSampler(geo),rows=[],right=[],q=k+'_'+progress;
 const file=path.join(saved,q+'.bin');
 const base=baseline?null:new Float64Array(fs.readFileSync(file).buffer);
 for(const [name,start,end] of [['洲頭',850,905],['左汊',905,950],['洲尾',950,1001]]){
  let min=1e3,sharp=0,dry=0,n=0,delta=[0,0,0];
  for(let y=start;y<end;y+=.5){
   for(let u=2;u<=80;u+=.5){
    const x=X(u,y),h=H(x,y);min=Math.min(min,h);dry+=h<=0;n++;
    const a=Math.atan(x-X(u,y-1)),b=Math.atan(X(u,y+1)-x);
    sharp=Math.max(sharp,Math.abs(b-a)*180/Math.PI);
   }
   for(let u=90;u<=240;u+=.5){
    const x=X(u,y),i=(Math.floor(y)*image.width+Math.floor(u+80.5))*4+1;
    const t=image.data[i]*(1-y%1)+image.data[i+image.width*4]*(y%1);
    for(const v of [x,H(x,y),t]){
      const j=right.length;
      if(base)delta[j%3]=Math.max(delta[j%3],Math.abs(v-base[j]));
      right.push(v);
    }
   }
  }
  assert.equal(dry,0);
  if(!baseline)assert.deepEqual(delta,[0,0,0]);
  rows.push([k,progress?'全倒':'抬升',name,n,dry,sharp.toFixed(3),min.toFixed(3),...delta.map(v=>v.toFixed(6))]);
 }
 if(baseline)fs.writeFileSync(file,new Uint8Array(new Float64Array(right).buffer));
 else assert.equal(base.length,right.length);
 return rows
}).catch(e=>{console.error(e.stack.slice(0,450));process.exitCode=1});
