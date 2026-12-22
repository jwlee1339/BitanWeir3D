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
const results=[['平時','角度_deg','堰前EL_m','固定堰越流','5S岸側濕格','4S岸側濕格','5N岸側濕格','4N岸側濕格','取樣數','乾點','穿墩','最大相鄰轉角_deg','主流線橫移_m']];
const weight=read('src/scenery.js').match(/float fwyWeight\(\)\{return clamp\(\(stageEL-([0-9.]+)\)\/([0-9.]+)/);
assert(weight);
for(const k of [5,6]){
 const frame=lib.loweringFrame(k-1,0);
 reach.sync(true,true,lib.waterGeometry(frame.stage,frame.angles),k-1);
 const {position:p,sizes:s,flow:f}=reach.pool.geometry.attributes;
 const rows=Array.from({length:384},()=>[]);
 for(let i=0;i<p.count;i+=3){
   const x=p.getX(i),d=p.getZ(i),a=p.getX(i+1)-x,b=p.getZ(i+1)-d,c=p.getX(i+2)-x,e=p.getZ(i+2)-d,det=a*e-b*c;
   if(Math.abs(det)<1e-6)continue;
   const tri={i,x,d,a,b,c,e,det,lo:x+Math.min(0,a,c),hi:x+Math.max(0,a,c)};
   for(let y=Math.max(205,Math.ceil(d+Math.min(0,b,e)));y<=Math.min(383,d+Math.max(0,b,e));y++)rows[y].push(tri)
 }
 const old=new Float64Array(384);
 let previous,peak=0,total=0;
 for(let step=0;step<=200;step++){
  const frame=lib.loweringFrame(k-1,step/200),stage=frame.stage;
  const high=Math.min(1,Math.max(0,(stage-Number(weight[1]))/Number(weight[2])));
  const rise=[13.77,13.73][k-5]+step/200*[-1.09,-1.11][k-5]-stage;
  const h=i=>stage+rise*f.getZ(i)-p.getY(i);
  function wet(x,d){
    for(const t of rows[d]){
      if(x<t.lo||x>t.hi||s.getZ(t.i)>stage)continue;
      const l=((x-t.x)*t.e-(d-t.d)*t.c)/t.det,r=((d-t.d)*t.a-(x-t.x)*t.b)/t.det;
      if(l>=-1e-6&&r>=-1e-6&&l+r<=1.000001)return h(t.i)*(1-l-r)+l*h(t.i+1)+r*h(t.i+2)>0;
    }
    return false
  }
  for(const pt of pts)for(let i=-11;i<=11;i++)for(let j=-10;j<=10;j++){
    const x=pt.x+i*.5*pt.tx+j*.475*pt.td,d=pt.d+i*.5*pt.td-j*.475*pt.tx;
    assert(lane(x,d,0,high)[1]<.0001,'Pier overlap at '+pt.name+' '+frame.angle);
  }
  const banks=pts.map(p=>{
    let n=0;
    for(let i=0;i<=20;i++)for(let j=-10;j<=10;j++){
      const x=Math.round(p.x)+(p.name[0]==='5'?-i:i),d=Math.round(p.d)+j;
      if(!inPier(x,d)&&wet(x,d))n++;
    }
    return n
  });
  if(previous)assert(banks.every((n,i)=>n<=previous[i]));
  previous=banks;
  let count=0,dry=0,hit=0,turn=0,move=0;
  const w=Math.min(1,high*2),guide=73-17*w*w*(3-2*w);
  for(const u of new Set([-83,-77,-65,-45,-18,0,20,40,50,56,60,64,66,70,76,80,83,guide])){
    let last,slope;
    for(let d=205;d<=383;d++){
      let l=-100,r=200;
      for(let n=0;n<20;n++){
        const x=(l+r)/2;
        if(lane(x,d,0,high)[0]<u)l=x;else r=x;
      }
      const x=(l+r)/2;
      if(lane(x,d,0,high)[1]<.01){last=slope=undefined;continue}
      if(u===guide){
        if(step)move=Math.max(move,Math.abs(x-old[d]));
        old[d]=x;
      }
      if(!wet(x,d))dry++;
      if(inPier(x,d))hit++;
      count++;
      if(last!==undefined){
       const a=Math.atan(x-last);
       if(slope!==undefined)turn=Math.max(turn,Math.abs(a-slope)*180/Math.PI);
       slope=a;
      }
      last=x;
    }
  }
  const row=[k,frame.angle,stage,stage>13.5?1:0,...banks,count,dry,hit,turn.toFixed(3),move.toFixed(3)];
  results.push(row);total+=count;peak=Math.max(peak,move);
  if(step%100===0)console.log(row.join(','));
  assert(!dry&&!hit&&turn<3&&move<1,row.join(','));
 }
 console.log({k,total,peak})
}
fs.writeFileSync(path.resolve(__dirname,'../../docs/downstream/fwy_lowering.csv'),'\ufeff'+results.map(r=>r.join(',')).join('\r\n'));
})().catch(e=>{console.error(e.stack.slice(0,500));process.exitCode=1});
