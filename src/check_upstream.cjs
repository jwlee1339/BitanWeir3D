// Read the packaged terrain and both versions of the viewer's real shoreline.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),out=path.resolve(root,'../docs/upstream');
const read=f=>fs.readFileSync(path.join(root,f),'utf8').replaceAll('\r\n','\n');
const source=read('碧潭全地形3D.html').split('<script type="module">')[1].split('</script>')[0];
const modules=['fishwater.js','water.js','water_view.js'].map(f=>read('src/'+f));
assert(modules.every(m=>source.includes(m)));
const lib=new Function('location',modules.join('\n')+'\n'+
  source.slice(source.indexOf('function terrainFrame('),source.indexOf('function sectionProfile('))+
  source.slice(source.indexOf('const cPatch='),source.indexOf('let reach=createReach('))+
  '\nreturn {createWater,createReach,loweringFrame,waterGeometry,select:mode=>selectReach(true,true,mode),cPatch,abPatch}')({search:'?up=before'});
const grid=JSON.parse(source.match(/createReach\(T,scene,water,(\{[^\n]+\}),/)[1]);
const buffer=Buffer.from(source.match(/new Float32Array\(Uint8Array.from\(atob\('([^']+)'/)[1],'base64');
const z=new Float32Array(buffer.buffer,buffer.byteOffset,buffer.byteLength/4);
assert.deepEqual(lib.cPatch,JSON.parse(read('QA/c_zone.json')));
assert.deepEqual(grid.tailwater.stations,JSON.parse(read('QA/tailwater.json')).stations);
assert.deepEqual(grid.tailwater.cases,JSON.parse(read('QA/tailwater.json')).cases);
assert.deepEqual(lib.abPatch,JSON.parse(read('QA/ab_zone.json')));
// Plan area of connected water inside a fixed right approach window.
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
function windowArea(pool,stage,rise){
 const {position:p,flow,sizes}=pool.geometry.attributes;
 let wet=0;
 for(let j=0;j<p.count;j+=3){
  if(sizes.getZ(j)>stage||p.getX(j)<132||p.getX(j)>208||p.getZ(j)<7||p.getZ(j)>88)continue;
  let poly=[j,j+1,j+2].map(i=>[p.getX(i),p.getZ(i),stage+rise*flow.getZ(i)-p.getY(i)]);
  for(const guard of [v=>v[0]-140,v=>200-v[0],v=>v[1]-15,v=>80-v[1],v=>v[2]])poly=clip(poly,guard);
  for(let i=2;i<poly.length;i++){
   const a=poly[0],b=poly[i-1],c=poly[i];
   wet+=Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))/2;
  }
 }
 return +(3900-wet).toFixed(2);
}
(async()=>{
 const T=await import(pathToFileURL(path.join(os.homedir(),'.codex/skills/dam-weir-3d-builder/assets/three.module.min.js')).href);
 const scene=new T.Scene(),water=lib.createWater(T,scene);
 const before=lib.createReach(T,scene,water,grid,z),after=lib.select(true);
 const rows=['X (m),Upstream distance (m),E (m),N (m),Before EL (m),After EL (m),Delta (m)'];
 const values=[before,after].map(r=>Float32Array.from(z,(_,i)=>r.ground.geometry.attributes.position.getY(i)));
 const changes=[];
 for(let i=0;i<z.length;i++){
  const a=values[0][i],b=values[1][i];
  if(a===b)continue;
  const [x,y]=after.frame.node(i);
  assert(y< -7.1&&y> -215&&x>117&&x<215);
  changes.push(b-a);
  rows.push([x,-y,...after.frame.world(x,y),a,b,b-a].map(v=>v.toFixed(5)).join(','));
 }
 const summary={cells:changes.length,delta_m:[Math.min(...changes),Math.max(...changes)],window_m2:3900,cases:{}};
 for(const k of [5,6]){
  const readings=[];
  for(const [i,r] of [before,after].entries()){
   lib.select(!!i);
   for(let n=0;n<=100;n++){
    const f=lib.loweringFrame(k-1,n/100),m=lib.waterGeometry(f.stage,f.angles);
    r.sync(true,true,m,k-1);
    assert.equal(water.material.uniforms.stageEL.value,f.stage);
    assert(r.pool.visible&&r.tail.visible);
    if(n===100){
     assert.equal(f.stage,k===5?11.93:11.88);
     assert(!m.strips.some(s=>s.name==='Fish.Flow'));
     const dry=windowArea(r.pool,f.stage,water.material.uniforms.bridgeRise.value);
     const ground=r.frame.elevation(values[i],180,-27),level=r.level(180,-27,f.stage);
     readings.push({stage_m:f.stage,dry_m2:dry,bed180_27_m:+ground.toFixed(3),level180_27_m:+level.toFixed(3)});
    }
   }
  }
  for(const attr of ['position','flow','sizes'])assert.deepEqual(before.tail.geometry.attributes[attr].array,after.tail.geometry.attributes[attr].array);
  assert(readings[0].level180_27_m===readings[1].level180_27_m);
  assert(readings[1].dry_m2>=0&&readings[1].dry_m2<readings[0].dry_m2);
  assert(readings[0].bed180_27_m>readings[0].level180_27_m&&readings[1].bed180_27_m<readings[1].level180_27_m);
  summary.cases[k]=readings;
 }
 fs.mkdirSync(out,{recursive:true});
 fs.writeFileSync(path.join(out,'cells.csv'),rows.join('\n')+'\n');
 fs.writeFileSync(path.join(out,'checks.json'),JSON.stringify(summary,null,2)+'\n');
 fs.writeFileSync(path.join(out,'checks.js'),'const upChecks='+JSON.stringify(summary)+';\n');
 console.log(JSON.stringify(summary),'PASS');
})().catch(e=>{console.error(e.message.slice(0,600));process.exitCode=1});
