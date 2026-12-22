const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8').replaceAll('\r\n','\n');
const source=read('碧潭全地形3D.html').split('<script type="module">')[1].split('</script>')[0];
const modules=['fishwater.js','water.js','water_view.js'].map(f=>read('src/'+f)); assert(modules.every(m=>source.includes(m)));
const lib=new Function('location',modules.join('\n')+'\n'+
  source.slice(source.indexOf('function terrainFrame('),source.indexOf('function sectionProfile('))+
  source.slice(source.indexOf('const cPatch='),source.indexOf('let reach=createReach('))+
  '\nreturn {createWater,createReach,loweringFrame,waterGeometry,select:mode=>selectReach(true,mode),cPatch,abPatch}')({search:'?river'});
const grid=JSON.parse(source.match(/createReach\(T,scene,water,(\{[^\n]+\}),/)[1]);
const buffer=Buffer.from(source.match(/new Float32Array\(Uint8Array.from\(atob\('([^']+)'/)[1],'base64');
const z=new Float32Array(buffer.buffer,buffer.byteOffset,buffer.byteLength/4);
(async()=>{
 const T=await import(pathToFileURL(path.join(os.homedir(),'.codex/skills/dam-weir-3d-builder/assets/three.module.min.js')).href);
 const scene=new T.Scene(),water=lib.createWater(T,scene);
 const reach=lib.createReach(T,scene,water,grid,z);
 const dir=path.resolve(root,'../docs/downstream');
 const code=read('src/downstream.js').replace(/^\uFEFF/,'');
 assert(source.includes(code));
 const calc=new Function(code+'\n'+read('src/scenery.js').split('function installScenery')[0]+'\nreturn streakCoordinates')();
 const rows=[['平時','部位','左界_X_m','右界_X_m','起點_Y_m','終點_Y_m','相對動畫速度_主槽為100_pct']];
 const tracks=[['平時','孔號','距堰軸Y_m','中心流線X_m','模型顯示水深_m']];
 for(const k of [5,6]){
   const frame=lib.loweringFrame(k-1,0);
   const m=lib.waterGeometry(frame.stage,frame.angles);
   reach.sync(true,true,m,k-1,true);
   const geo=reach.tail.geometry;
   const {data:v,width:w,height:h}=calc(T,geo,true,0,0,'strand',reach.outlet).image;
   const at=(x,y,c)=>v[(w*y+x+400)*4+c];
   const p=geo.attributes.position,s=geo.attributes.sizes;
   function depth(x,y){
     for(let a=0;a<p.count;a+=3){
       const X=i=>p.getX(a+i)-x,Y=i=>-p.getZ(a+i)-y;
       const b=[0,1,2].map(i=>X((i+1)%3)*Y((i+2)%3)-Y((i+1)%3)*X((i+2)%3));
       const area=b[0]+b[1]+b[2];
       if(Math.abs(area)<1e-8||b.some(t=>t/area<-.0001))continue;
       return b.reduce((q,t,i)=>q+t/area*(s.getX(a+i)-p.getY(a+i)),0);
     }
     return -1;
   }
   for(let y=1;y<h;y++)for(let x=-210;x<=248;x++){
     assert(at(x,y,0)>=at(x-1,y,0)-1e-4);
     assert(at(x,y,1)>at(x,y-1,1));
     assert(at(x,y,3)>0);
   }
   for(const [idx,src] of [64,86,108,130,196].entries()){
     const near=src===196?52:33,list=[];
     for(let y=near;y<=180;y++){
       let x=0;
       while(x<=220&&at(x,y,0)<src)x++;
       const u=x-1+(src-at(x-1,y,0))/(at(x,y,0)-at(x-1,y,0));
       const d=depth(u,y);
       assert(d>.05,'gate '+src+' dry at '+y+' depth '+d);
       if(y===near || y%5===0)tracks.push([k,'FG-'+(idx+1),y,u.toFixed(2),d.toFixed(2)]);
       if([near,70,90,120,145,180].includes(y))list.push([y,+u.toFixed(1)]);
     }
     console.log(k,src,list);
   }
   const params=[['主槽',87,118,225,265],['左岸',51,57,225,265],['右岸礫灘',138,149,225,265],['左側分流',55,64,240,263],['淺瀨',69,74,240,263]];
   let main;
   for(const [name,l,r,y0,y1] of params){
     const speeds=[];
     for(let y=y0;y<=y1;y++)for(let x=l;x<=r;x++){
       if(depth(x,y)<.055)continue;
       speeds.push(Math.hypot(at(x,y,2),at(x,y,3)));
     }
     speeds.sort((a,b)=>a-b);
     const med=speeds[Math.floor(speeds.length/2)];
     if(!main)main=med;
     const value=+(100*med/main).toFixed(1);
     rows.push([k,name,l,r,y0,y1,value]);
     console.log(k,name,speeds.length,value);
     if(name!=='主槽')assert(value<100&&value>0);
   }
 }
 for(const [key,table] of [['speed',rows],['lanes',tracks]])fs.writeFileSync(path.join(dir,key+'.csv'),'\uFEFF'+table.map(a=>a.join(',')).join('\r\n')+'\r\n');
})().catch(e=>{console.error(e);process.exit(1)})
