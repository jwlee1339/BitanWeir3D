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
const rightTurn=process.argv.includes('right-turn');
const leftTurn=process.argv.includes("left-turn"),detail=leftTurn||rightTurn;
const transfer=detail||process.argv.includes('transfer');
const corridor=process.argv.includes('corridor');
const results=[['平時','門角_deg','堰前EL_m','有效取樣數','乾點','穿墩','最大轉角_deg_per_m','相鄰動畫速差_pct','五孔代表線跨幀橫移_m']];
if(corridor)results[0].push('五孔跨堰速差_pct','五孔跨堰轉角_deg','堰軸定位誤差_m');
if(transfer)results[0]=['平時','門角_deg','堰前EL_m','固定堰越流段數','轉流顯示強度_pct','轉流路徑取樣','乾點','穿墩','最大轉角_deg_per_m','最大速差_pct','跨堰最大速差_pct'];
if(leftTurn)results[0].push("第一孔堰墩最小餘裕_m","橋墩最小橫向餘裕_m","外線最大轉角_deg_per_m","內線最大轉角_deg_per_m");
if(rightTurn)results[0].push('第五孔側牆最小餘裕_m','第四孔最大轉角_deg_per_m','第五孔最大轉角_deg_per_m');
const beam=new Function(read('src/beam.js')+';return beamReference()')();
const onBridge=(x,d)=>beam.joints.some(u=>Math.abs(x-u)<=.85&&[-10.8,-2.75,6.15,12.15].some(w=>Math.abs(d+beam.axis(u)+w)<.94));
const gl=read('src/scenery.js');
const funcs=gl.slice(gl.indexOf('float fwyWeight()'),gl.indexOf('float trail(')).replace(/(float|vec2) (\w+)\(([^)]*)\)\{/g,(_,t,name,args)=>'function '+name+'('+args.replaceAll('float ','')+'){').replaceAll('float ','let ').replaceAll('vec2 result','let result').replace('result.y','result[1]').replace('result.x','result[0]');
const evalPool=new Function('stageEL','freewayLane',`const lineX=0,{min,max,abs,sign,floor,sqrt,log,exp}=Math,clamp=(v,a,b)=>min(b,max(v,a)),mix=(a,b,t)=>a+(b-a)*t,vec2=(...v)=>v,smoothstep=(a,b,v)=>{let t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t)};
`+funcs+';return [inletLane,approachSpread(),inletExtra,approachTime,gateX,turnPath]');
for(const k of [5,6]){
 const frame=lib.loweringFrame(k-1,0);
 reach.sync(true,true,lib.waterGeometry(frame.stage,frame.angles),k-1);
 const {position:p,sizes:s,flow:f}=reach.pool.geometry.attributes;
 const rows=Array.from({length:571},()=>[]);
 for(let i=0;i<p.count;i+=3){
   const x=p.getX(i),d=p.getZ(i),a=p.getX(i+1)-x,b=p.getZ(i+1)-d,c=p.getX(i+2)-x,e=p.getZ(i+2)-d,det=a*e-b*c;
   if(Math.abs(det)<1e-6)continue;
   const tri={i,x,d,a,b,c,e,det,lo:x+Math.min(0,a,c),hi:x+Math.max(0,a,c)};
   for(let y=Math.max(0,Math.ceil(d+Math.min(0,b,e)));y<=Math.min(570,d+Math.max(0,b,e));y++)rows[y].push(tri)
 }
 const old=new Float64Array(5*571);
 let previous,peak=0,total=0;
 for(let step=0;step<=(transfer?400:200);step+=process.argv.includes("quick")?50:1){
  const frame=lib.loweringFrame(k-1,step/(detail?4000:transfer?400:200)),stage=frame.stage;
  const [field,spread,extra,travel,gateX,turnPath]=evalPool(stage,lane);
  const rise=[13.77,13.73][k-5]+step/(detail?4000:transfer?400:200)*[-1.09,-1.11][k-5]-stage;
  const h=i=>stage+rise*f.getZ(i)-p.getY(i);
  function wet(x,d){
    for(const t of rows[d]){
      if(x<t.lo||x>t.hi||s.getZ(t.i)>stage)continue;
      const l=((x-t.x)*t.e-(d-t.d)*t.c)/t.det,r=((d-t.d)*t.a-(x-t.x)*t.b)/t.det;
      if(l>=-1e-6&&r>=-1e-6&&l+r<=1.000001)return h(t.i)*(1-l-r)+l*h(t.i+1)+r*h(t.i+2)>0;
    }
    return false
  }
  let seam=0,heading=0,error=0,n=0,dry=0,hit=0,angle=0,jump=0,move=0,where='',worst='';
  if(transfer){
    const model=lib.waterGeometry(stage,frame.angles);
    const fw=model.wet.filter(a=>a.startsWith('FW-')).length;
    assert(fw===(stage>13.50?4:0)&&model.wet.length===fw+5);
    const t=Math.min(1,Math.max(0,(stage-13.50)/.08));
    const strength=1-t*t*(3-2*t);
    const turns=[0,0];
    let gap=Infinity,bridgeGap=Infinity;
    const paths=[[32,56.6,1],[43,59.2,1],[160,136,4],[182,194.65,5]];
    for(const [origin,target,bay] of (rightTurn?paths.slice(2):leftTurn?paths.slice(0,2):paths)){
      if(rightTurn){
        const half=bay===5?.85:1.16;
        const walls=bay===5?[193,199]:[120,140];
        const space=Math.min(target-walls[0],walls[1]-target)-half;
        if(bay===5)gap=space;
        assert(space>0);
      }
      if(leftTurn){
        // Full-width envelope at FG-1. The solid piers occupy x=52–54
        // and 74–76 from y=0 to 20, including the rounded end caps.
        gap=Math.min(gap,target-1.16-54,74-target-1.16);
        for(let d=0;d<=58;d+=.25){
          const [x]=turnPath(d,origin,target);
          for(const u of beam.joints)for(const w of [-10.8,-2.75,6.15,12.15]){
            if(Math.abs(d+beam.axis(u)+w)<=1.07)
              bridgeGap=Math.min(bridgeGap,Math.abs(x-u)-.85-1.16);
          }
        }
        assert(gap>0 && bridgeGap>0);
      }
      const strip=model.strips.find(a=>a.name==='FG-'+bay+'.Flow');
      assert(strip&&strip.rows.every(r=>r[0]<target&&target<r[2]));
      const q=Math.min(1,Math.max(0,(Math.abs(.88*(origin-102))/90-.15)/.85));
      const rate=.48*(1-.78*q*q*(3-2*q));
      let prior=target,seconds=0,speed=1.08,dir=0;
      for(let d=0;d<=58;d++){
        const [x,dist]=turnPath(d,origin,target);
        for(const offset of (bay===5?[-.85,0,.85]:[-1.16,0,1.16])){
          if(!wet(x+offset,d)){dry++;where=[x+offset,d]}
          if(onBridge(x+offset,d))hit++;
          n++;
        }
        if(!d){assert(Math.abs(x-target)<1e-6);continue}
        const a=Math.atan(x-prior),time=travel(dist,rate);
        const v=Math.hypot(1,x-prior)/(time-seconds);
        const diff=100*Math.abs(speed/v-1);
        jump=Math.max(jump,diff);
        if(d===1)seam=Math.max(seam,diff);
        angle=Math.max(angle,180/Math.PI*Math.abs(dir-a));
        if(leftTurn){const j=origin===32?0:1;turns[j]=Math.max(turns[j],Math.abs(dir-a)*180/Math.PI)}
        if(rightTurn)turns[bay-4]=Math.max(turns[bay-4],Math.abs(dir-a)*180/Math.PI);
        prior=x;seconds=time;speed=v;dir=a;
      }
    }
    const row=[k,frame.angle,stage,fw,(strength*100).toFixed(3),n,dry,hit,angle.toFixed(3),jump.toFixed(3),seam.toFixed(3)];
    if(leftTurn)row.push(gap.toFixed(3),bridgeGap.toFixed(3),...turns.map(t=>t.toFixed(3)));
    if(rightTurn)row.push(gap.toFixed(3),...turns.map(t=>t.toFixed(3)));
    if(step%100===0)console.log(row,where);
    assert(!dry&&!hit&&angle<6&&jump<4,JSON.stringify([row,where]));
    results.push(row);total+=n;continue;
  }
  const guides=[64,86,108,130,196].map((x,i)=>.88*((i===4?196-2.5*spread:53-15*spread+(i+.5)*(88+29*spread)/4)-102));
  for(const u of [-82,-77,-66,-54,-36,-20,0,20,36,50,56,62,69,76,82,...guides]){
   let prev,dir,speed;
   const idx=guides.indexOf(u);
   const offset=extra(u,0),target=[64,86,108,130,196][idx];
   const t=Math.min(1,Math.max(0,(Math.abs(idx<0?u:.88*(target-102))/90-.15)/.85));
   const rate=.48*(1-.78*t*t*(3-2*t));
   const time=d=>travel(d+offset-extra(u,d),rate);
   if(idx>=0)assert(Math.abs(gateX(u)-target)<.001);
   for(let d=0;d<=570;d++){
     let l=-130,r=225;
     for(let j=0;j<21;j++){const x=(l+r)*.5;if(field(x,d)[0]<u)l=x;else r=x}
     const x=(l+r)/2,[v,mask]=field(x,d);
     if(mask<.01||Math.abs(v-u)>.01){prev=dir=speed=undefined;continue}
     if(idx>=0&&d<=150){
       if(!d){error=Math.max(error,Math.abs(x-target));assert(error<.001)}
       const key=idx*571+d;
       if(step)move=Math.max(move,Math.abs(x-old[key]));
       old[key]=x;
     }
     n++;
     if(!wet(x,d)){if(!dry)where=[x,d,u];dry++}
     if(inPier(x,d)||onBridge(x,d))hit++;
     if(prev!==undefined){
       const a=Math.atan(x-prev),v=Math.hypot(1,x-prev)/(corridor?time(d)-time(d-1):1+extra(u,d-1)-extra(u,d));
       if(corridor&&idx>=0&&d===1){
         seam=Math.max(seam,100*Math.abs(1.08/v-1));
         heading=Math.max(heading,Math.abs(a)*180/Math.PI);
       }
       if(speed!==undefined){
         const turn=Math.abs(a-dir)*180/Math.PI;
         if(turn>angle){angle=turn;worst=[d,u]}
         jump=Math.max(jump,Math.abs(speed/v-1)*100);
       }
       dir=a;speed=v;
     }
     prev=x;
   }
  }
  total+=n;peak=Math.max(peak,move);
  const row=[k,frame.angle,stage,n,dry,hit,angle.toFixed(3),jump.toFixed(3),move.toFixed(4)];
  if(corridor){row.push(seam.toFixed(3),heading.toFixed(3),error.toFixed(5));assert(seam<2&&heading<3)}
  if(step%50===0)console.log(row.join(','),where,worst);
  results.push(row);
  assert(!dry&&!hit&&angle<7&&jump<5,row.join(","));
 }
 console.log({k,total,peak})
}
if(!process.argv.includes('quick'))fs.writeFileSync(path.resolve(__dirname,'../../docs/downstream/',leftTurn?'left_turn.csv':rightTurn?'right_turn.csv':transfer?'transfer.csv':corridor?'corridor.csv':'pool_lowering.csv'),'\ufeff'+results.map(r=>r.join(',')).join('\r\n'));
})().catch(e=>{console.error(e.stack.slice(0,600));process.exitCode=1});

