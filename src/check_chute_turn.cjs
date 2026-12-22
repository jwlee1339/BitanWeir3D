const {checkOutlets,sampleGrid}=require('./downstream_geometry_lib.cjs');
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const grid=sampleGrid({y0:1,y1:141,u0:193,u1:199,step:.25});
const version=process.argv.includes('before')?'before':'after';
const headers=['平時','距堰起_m','距堰迄_m','最小相鄰通過時間_s','最大相鄰速差_pct','最大轉角_deg_per_m','速差位置_u_y','轉角位置_u_y','穿牆','乾點','取樣數','順序顛倒'];
checkOutlets('chute_'+version,headers,({k,progress,image,geo,lib})=>{
 if(progress)return [];
 const x=grid.traceAt(image),depth=grid.depthSampler(geo);
 const table=['y,left,axis,right'];
 for(let i=0;i<=564;i++){
  const y=i/4;
  table.push([y,x(193,y),x(196,y),x(199,y)].join(','));
 }
 fs.writeFileSync(path.resolve(__dirname,'../../tmp/chute_turn/'+version+k+'.csv'),table.join('\n'));
 for(let i=0;i<=400;i++){
  const f=lib.loweringFrame(k-1,i/4000),m=lib.waterGeometry(f.stage,f.angles);
  const strip=m.strips.find(s=>s.name==='FG-5.Flow');
  assert(strip&&strip.rows.every(r=>r[0]===193&&r[2]===199)&&strip.rows.at(-1)[1]>=52);
  assert(m.wet.includes('FG-5'));
 }
 return [[0,52],[52,68],[68,86],[86,141]].map(([a,b])=>{
  let min=Infinity,jump=0,turn=0,wall=0,dry=0,n=0,cross=0,jpos,tpos;
  for(let u=193;u<=199;u+=.25){
   const clock=y=>image.data[4*(y*image.width+Math.round(u)+80)+1];
   let speed=1.08,dir=0;
   for(let y=.25;y<=b;y+=.25){
    const X=x(u,y);
    if(y>a){
     n++;
     if(u>193&&X<=x(u-.25,y))cross++;
     if(y<=52&&(X<193-1e-6||X>199+1e-6))wall++;
     if(y>=52&&depth(X,y)<=0)dry++;
    }
    if(y%1)continue;
    const dt=clock(y)-clock(y-1),dx=X-x(u,y-1),v=Math.hypot(1,dx)/dt;
    if(y>a){
     min=Math.min(min,dt);
     const t=Math.abs(Math.atan(dx)-dir)*180/Math.PI,j=Math.abs(v/speed-1)*100;
     if(j>jump){jump=j;jpos=u+'_'+y}
     if(t>turn){turn=t;tpos=u+'_'+y}
    }
    speed=v;dir=Math.atan(dx);
   }
  }
  assert(!wall&&!dry&&!cross&&min>0,JSON.stringify({wall,dry,cross,min}));
  return [k,a,b,min.toFixed(4),jump.toFixed(3),turn.toFixed(3),jpos,tpos,wall,dry,n,cross]
 })
}).catch(e=>{console.error(e.stack.slice(0,500));process.exitCode=1})
