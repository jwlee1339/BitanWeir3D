const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const base=fs.readFileSync(path.join(__dirname,'downstream_geometry_lib.cjs'),'utf8').split('function sampleGrid')[0];
const {lib,grid,z,core,read}=new Function('require','__dirname',base+';return {lib,grid,z,core,read}')(require,__dirname);
(async()=>{
const T=await import('data:text/javascript;base64,'+core);
const scene=new T.Scene(),water=lib.createWater(T,scene),reach=lib.createReach(T,scene,water,grid,z);
const routes=new Function(read('src/freeway.js')+';return bitanFreeway') ( )(JSON.parse(read('QA/city.json')));
const pts=[];
for(const r of routes)for(const i of [5,6]){
 const s=r.supports[i],local=w=>{const [e,n]=r.site(s,w),[x,y]=reach.frame.local(304000+e,2761000+n);return [x,-y]};
 const [x,d]=local(0),[a,b]=local(1);
 pts.push({name:(10-i)+r.dir,x,d,tx:a-x,td:b-d});
}
const output=[['平時','門況','5S中心鄰格水深_m','4S中心鄰格水深_m','5N中心鄰格水深_m','4N中心鄰格水深_m','取樣數','乾點','穿墩','最大相鄰轉角_deg','足跡遮罩錯誤']];
const code=read('src/scenery.js').split('vec2 freewayLane(')[1].split('    // Inverse lane')[0].slice(0,-1).split('){').slice(1).join('){').trim().slice(0,-1).replaceAll('float ','let ');
const lane=new Function('x','d','original','high','const {min,max,abs}=Math,mix=(a,b,t)=>a+(b-a)*t,vec2=(...v)=>v,smoothstep=(a,b,v)=>{let t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t)};'+code);
const inPier=(x,d)=>pts.some(p=>Math.abs((x-p.x)*p.tx+(d-p.d)*p.td)<=5.5&&Math.abs((x-p.x)*p.td-(d-p.d)*p.tx)<=4.75);
let leaks=0;
for(const p of pts)for(let i=-55;i<=55;i++)for(let j=-47;j<=47;j++){
 const x=p.x+.1*(i*p.tx+j*p.td),d=p.d+.1*(i*p.td-j*p.tx);
 if([0,1].some(h=>lane(x,d,0,h)[1]>.0001))leaks++;
}
for(const k of [5,6])for(const up of [true,false]){
 const frame=lib.loweringFrame(k-1,up?0:1),m=lib.waterGeometry(frame.stage,frame.angles);
 reach.sync(true,true,m,k-1);
 const {position:p,sizes:s,flow:f}=reach.pool.geometry.attributes,rows=Array.from({length:501},()=>new Float32Array(321));
 const h=i=>m.stage+water.material.uniforms.bridgeRise.value*f.getZ(i)-p.getY(i);
 for(let i=0;i<p.count;i+=3){
 if(s.getZ(i)>m.stage)continue;
 const x=p.getX(i),d=p.getZ(i),a=p.getX(i+1)-x,b=p.getZ(i+1)-d,c=p.getX(i+2)-x,e=p.getZ(i+2)-d,det=a*e-b*c;
 if(Math.abs(det)<1e-6)continue;
 for(let y=Math.max(0,Math.ceil(d+Math.min(0,b,e)));y<=Math.min(500,d+Math.max(0,b,e));y++)
 for(let u=Math.max(-110,Math.ceil(x+Math.min(0,a,c)));u<=Math.min(210,x+Math.max(0,a,c));u++){
 const l=((u-x)*e-(y-d)*c)/det,r=((y-d)*a-(u-x)*b)/det;
 if(l>=-1e-5&&r>=-1e-5&&l+r<=1.00001)rows[y][u+110]=Math.max(0,h(i)*(1-l-r)+l*h(i+1)+r*h(i+2));
 }
 }
 let dry=0,hit=0,count=0,turn=0,worst;
 for(let u=-83;u<=83;u++){
   if(up&&u===65)continue;
   let prev,slope;
   for(let d=205;d<=383;d++){
     let l=-100,r=200;
     for(let n=0;n<24;n++){
       const x=(l+r)*.5;
       if(lane(x,d,0,+up)[0]<u)l=x;else r=x;
     }
     const x=(l+r)/2;
     const [v,mask]=lane(x,d,0,+up);
     if(mask<.01){prev=slope=undefined;continue}
     count++;if(inPier(x,d))hit++;
     if(!rows[d][Math.round(x)+110]){if(!dry)console.log('dry',d,x,u);dry++}
     if(prev!==undefined){
       const a=Math.atan(x-prev);
       if(slope!==undefined&&Math.abs(a-slope)>turn){turn=Math.abs(a-slope);worst=[u,d]}
       slope=a
     }
     prev=x;
   }
 }
 const row=[k,up?'抬升':'全倒',...pts.map(v=>rows[Math.round(v.d)][110+Math.round(v.x)].toFixed(2)),count,dry,hit,(turn*180/Math.PI).toFixed(3),leaks];
 console.log(row.join(','),worst);output.push(row)
}
fs.writeFileSync(path.resolve(__dirname,'../../docs/downstream/fwy.csv'),'\ufeff'+output.map(r=>r.join(',')).join('\r\n'));
for(const r of output.slice(1))assert(!r[7]&&!r[8]&&!r[10]&&r[9]<3);
})().catch(e=>{console.error(e.stack.slice(0,500));process.exitCode=1})


