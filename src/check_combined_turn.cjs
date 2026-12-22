const {checkOutlets,sampleGrid}=require('./downstream_geometry_lib.cjs');
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const grid=sampleGrid({y0:1,y1:310,u0:54,u1:199,step:.5});
const version=process.argv.includes('before')?'before':'after';
const headers=['平時','孔','距堰起_m','距堰迄_m','最小相鄰通過時間_s','最大相鄰速差_pct','最大轉角_deg_per_m','速差位置_u_y','轉角位置_u_y','穿牆','乾點','取樣數','順序顛倒'];
checkOutlets('combined_'+version,headers,({k,progress,image,geo,lib})=>{
 if(progress)return [];
 const x=grid.traceAt(image),depth=grid.depthSampler(geo);
 const bays=[[54,74],[76,96],[98,118],[120,140],[193,199]];
 const table=['y,'+bays.flatMap(([l,r])=>[l,(l+r)/2,r]).join(',')];
 for(let i=0;i<=620;i++){
  const y=i/2;
  table.push([y,...bays.flatMap(([l,r])=>[x(l,y),x((l+r)/2,y),x(r,y)])].join(','));
 }
 fs.writeFileSync(path.resolve(__dirname,'../../tmp/combined_turn/'+version+k+'.csv'),table.join('\n'));
 return bays.flatMap(([l,r],index)=> [[0,20],[20,55],[55,86],[86,141],[141,220],[220,310]].map(([a,b])=>{
  let min=Infinity,jump=0,turn=0,wall=0,dry=0,n=0,cross=0,jpos,tpos;
  for(let u=l;u<=r;u+=.5){
   const clock=y=>image.data[4*(y*image.width+Math.round(u)+80)+1];
   let speed=1.08,dir=0;
   for(let y=.5;y<=b;y+=.5){
    const X=x(u,y);
    if(y>a){
     n++;
     if(u>54&&X<=x(u-.5,y))cross++;
     if(y<=(index===4?52:20)&&(X<l-1e-6||X>r+1e-6))wall++;
     if(y>=(index===4?52:33)&&depth(X,y)<=0)dry++;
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
  if(version!=="before")assert(!wall&&!dry&&!cross&&min>0,JSON.stringify({wall,dry,cross,min}));
  return [k,index+1,a,b,min.toFixed(4),jump.toFixed(3),turn.toFixed(3),jpos,tpos,wall,dry,n,cross]
 }))
}).catch(e=>{console.error(e.stack.slice(0,500));process.exitCode=1})

