// Read the packaged terrain and both versions of the viewer's real shoreline.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),out=path.resolve(root,'../docs/left-bank');
const read=f=>fs.readFileSync(path.join(root,f),'utf8').replaceAll('\r\n','\n');
const source=read('碧潭全地形3D.html').split('<script type="module">')[1].split('</script>')[0];
const modules=['fishwater.js','water.js','water_view.js'].map(f=>read('src/'+f));
assert(modules.every(m=>source.includes(m)));
const lib=new Function('location',modules.join('\n')+'\n'+
  source.slice(source.indexOf('function terrainFrame('),source.indexOf('function sectionProfile('))+
  source.slice(source.indexOf('const cPatch='),source.indexOf('let reach=createReach('))+
  '\nreturn {createWater,createReach,loweringFrame,waterGeometry,select:mode=>selectReach(true,true,true,mode),cPatch,abPatch}')({search:'?left=before'});
const grid=JSON.parse(source.match(/createReach\(T,scene,water,(\{[^\n]+\}),/)[1]);
const buffer=Buffer.from(source.match(/new Float32Array\(Uint8Array.from\(atob\('([^']+)'/)[1],'base64');
const z=new Float32Array(buffer.buffer,buffer.byteOffset,buffer.byteLength/4);
assert.deepEqual(lib.cPatch,JSON.parse(read('QA/c_zone.json')));
assert.deepEqual(grid.tailwater.stations,JSON.parse(read('QA/tailwater.json')).stations);
assert.deepEqual(grid.tailwater.cases,JSON.parse(read('QA/tailwater.json')).cases);
assert.deepEqual(lib.abPatch,JSON.parse(read('QA/ab_zone.json')));
// Plan area of connected water inside a fixed left approach window.
// Vectors are [cross-stream X, upstream distance, water minus bed].
function clip(poly,fn){
 const out=[];
 if(!poly.length)return out;
 let a=poly.at(-1),da=fn(a);
 for(const b of poly){
  const db=fn(b);
  if((da>=0)!==(db>=0))out.push(a.map((v,i)=>v+(b[i]-v)*da/(da-db)));
  if(db>=0)out.push(b);
  a=b;da=db;
 }
 return out;
}

const patch=JSON.parse(read('QA/left_approach.json'));
const ref=patch.control;
const section=x=>-ref[0][1]-(x-ref[0][0])*(ref[1][1]-ref[0][1])/(ref[1][0]-ref[0][0]);
function area(poly,x0,x1){
 for(const f of [v=>v[0]-x0,v=>x1-v[0],v=>v[1]-5,v=>50-v[1]])poly=clip(poly,f);
 let sum=0;
 for(let j=2;j<poly.length;j++){
  const a=poly[0],b=poly[j-1],c=poly[j];
  sum+=Math.abs((b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]))/2;
 }
 return sum;
}
function inspect(pool,stage,rise){
 const {position:p,flow,sizes}=pool.geometry.attributes;
 let near=0,open=0,edge=Infinity;
 for(let i=0;i<p.count;i+=3){
  if(sizes.getZ(i)>stage||p.getX(i)<-8||p.getX(i)>60||p.getZ(i)<-3||p.getZ(i)>58)continue;
  const poly=clip([i,i+1,i+2].map(j=>[p.getX(j),p.getZ(j),stage+rise*flow.getZ(j)-p.getY(j)]),v=>v[2]);
  near+=area(poly,2,12);open+=area(poly,12,52);
  for(let j=0;j<poly.length;j++){
   const a=poly[j],b=poly[(j+1)%poly.length];
   const u=a[1]-section(a[0]),v=b[1]-section(b[0]);
   if((u>=0)!==(v>=0))edge=Math.min(edge,a[0]+(b[0]-a[0])*u/(u-v));
  }
 }
 assert(Number.isFinite(edge));
 return {stage_m:stage,nearDry_m2:+(450-near).toFixed(2),openDry_m2:+(1800-open).toFixed(2),rs5691_X_m:+edge.toFixed(3)};
}
(async()=>{
 const T=await import(pathToFileURL(path.join(os.homedir(),'.codex/skills/dam-weir-3d-builder/assets/three.module.min.js')).href);
 const scene=new T.Scene(),water=lib.createWater(T,scene);
 const before=lib.createReach(T,scene,water,grid,z),after=lib.select(true);
 const A=before.ground.geometry,B=after.ground.geometry;
 const n=A.attributes.position.count;
 assert.equal(B.attributes.position.count,n+patch.extra.length);
 assert.equal(B.attributes.uv.count,B.attributes.position.count);
 assert.equal(B.attributes.normal.count,B.attributes.position.count);
 for(let i=0;i<n;i++){
  const [x,y]=before.frame.node(i);
  if(A.attributes.position.getY(i)!==B.attributes.position.getY(i))assert(x>-.8&&x<20&&y<0&&y> -56);
 }
 // Intersect the rendered mesh, including the inserted bank breaklines.
 const height=(r,x,y)=>{
   const ray=new T.Raycaster(new T.Vector3(x,200,-y),new T.Vector3(0,-1,0));
   const hit=ray.intersectObject(r.ground)[0];assert(hit);return +hit.point.y.toFixed(4);
 };
 const stats={near_m2:450,open_m2:1800,originalChanged:patch.rows.length,controls:[],cases:{}};
 for(const [x,y,z] of ref.slice(0,3)){
   const a=height(before,x,y),b=height(after,x,y);
   stats.controls.push({x,y,p02:z,before:a,after:b});
   assert(Math.abs(b-z)<.002);
 }
 const rows=['X (m),Upstream distance (m),P02 EL (m),Before EL (m),After EL (m)'];
 for(const x of [...new Set([...ref.map(row=>row[0]),...Array.from({length:81},(_,j)=>j/4)])].sort((a,b)=>a-b)){
   const d=section(x);
   const k=ref.findIndex(row=>row[0]>=x);
   const h=k>0?ref[k-1][2]+(ref[k][2]-ref[k-1][2])*(x-ref[k-1][0])/(ref[k][0]-ref[k-1][0]):x===ref[0][0]?ref[0][2]:null;
   rows.push([x.toFixed(5),d.toFixed(5),h?.toFixed(4)??'',height(before,x,-d),height(after,x,-d)].join(','));
 }
 for(const k of [5,6]){
   const pair=[];
   for(const on of [false,true]){
    const r=lib.select(on);
    for(let n=0;n<=100;n++){
     const f=lib.loweringFrame(k-1,n/100),m=lib.waterGeometry(f.stage,f.angles);
     r.sync(true,true,m,k-1);
     assert.equal(water.material.uniforms.stageEL.value,f.stage);
     assert(r.pool.visible&&r.tail.visible);
     if(n===100){
      assert.equal(f.stage,k===5?11.93:11.88);
      const q=inspect(r.pool,f.stage,water.material.uniforms.bridgeRise.value);
      q.toeWater_m=+r.level(ref[1][0],ref[1][1],f.stage).toFixed(4);
      pair.push(q);
     }
    }
   }
   for(const a of ['position','flow','sizes'])assert.deepEqual(before.tail.geometry.attributes[a].array,after.tail.geometry.attributes[a].array);
   assert.equal(pair[0].toeWater_m,pair[1].toeWater_m);
   assert(pair[1].nearDry_m2<pair[0].nearDry_m2);
   assert(Math.abs(pair[1].rs5691_X_m-ref[1][0])<.1);
   stats.cases[k]=pair;
 }
 fs.mkdirSync(out,{recursive:true});
 fs.writeFileSync(path.join(out,'section.csv'),rows.join('\n')+'\n');
 fs.writeFileSync(path.join(out,'checks.json'),JSON.stringify(stats,null,2)+'\n');
 const profile=rows.slice(1).map(s=>s.split(',').map(x=>x===''?null:+x));
 fs.writeFileSync(path.join(out,'checks.js'),'const leftChecks='+JSON.stringify(stats)+';\nconst profile='+JSON.stringify(profile)+';\n');
 console.log(stats.controls,JSON.stringify(stats.cases),'PASS');
})().catch(e=>{console.error(e.stack.slice(0,700));process.exitCode=1});
