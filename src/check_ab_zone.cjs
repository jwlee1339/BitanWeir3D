// Read the packaged terrain and both versions of the viewer's real shoreline.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),out=path.resolve(root,'../docs/AB-zone');
const read=f=>fs.readFileSync(path.join(root,f),'utf8').replaceAll('\r\n','\n');
const source=read('碧潭全地形3D.html').split('<script type="module">')[1].split('</script>')[0];
const modules=['fishwater.js','water.js','water_view.js'].map(f=>read('src/'+f));
assert(modules.every(m=>source.includes(m)));
const lib=new Function('location',modules.join('\n')+'\n'+
  source.slice(source.indexOf('function terrainFrame('),source.indexOf('function sectionProfile('))+
  source.slice(source.indexOf('const cPatch='),source.indexOf('let reach=createReach('))+
  '\nreturn {createWater,createReach,loweringFrame,waterGeometry,select:mode=>selectReach(true,mode),cPatch,abPatch}')({search:'?ab=B&version=before'});
const grid=JSON.parse(source.match(/createReach\(T,scene,water,(\{[^\n]+\}),/)[1]);
const buffer=Buffer.from(source.match(/new Float32Array\(Uint8Array.from\(atob\('([^']+)'/)[1],'base64');
const z=new Float32Array(buffer.buffer,buffer.byteOffset,buffer.byteLength/4);
assert.deepEqual(lib.cPatch,JSON.parse(read('QA/c_zone.json')));
assert.deepEqual(grid.tailwater.stations,JSON.parse(read('QA/tailwater.json')).stations);
assert.deepEqual(grid.tailwater.cases,JSON.parse(read('QA/tailwater.json')).cases);
assert.deepEqual(lib.abPatch,JSON.parse(read('QA/ab_zone.json')));
const previous=JSON.parse(read('../docs/C-zone/shore.js').split('const shores=')[1].split(';')[0]);
function cross(lines,n){
 const hits=[];
 for(const [[x,y],[u,v]] of lines){
  if(y===v||n<Math.min(y,v)||n>Math.max(y,v))continue;
  const e=+(x+(u-x)*(n-y)/(v-y)).toFixed(2);
  if(!hits.includes(e))hits.push(e);
 }
 return hits.sort((a,b)=>a-b)
}
(async()=>{
 const T=await import(pathToFileURL(path.join(os.homedir(),'.codex/skills/dam-weir-3d-builder/assets/three.module.min.js')).href);
 const scene=new T.Scene(),water=lib.createWater(T,scene);
 const before=lib.createReach(T,scene,water,grid,z);
 const results={},stats={},table=['Case,Northing (m),Right before E (m),Right after E (m),Right shift E (m),Left before E (m),Left after E (m)'];
 const samples=[];
 for(const state of ['Before','After']){
  const reach=lib.select(state==='After'),{ground,frame}=reach;
  assert(ground.parent.visible);
  assert.equal(before.ground.parent.visible,state==='Before');
  if(state==='After'){
   const a=before.ground.geometry.attributes.position,b=ground.geometry.attributes.position;
   const cells=new Map(lib.abPatch.rows),protectedC=new Map(lib.cPatch.rows);
   for(let i=0;i<z.length;i++){
    if(protectedC.has(i)){assert(!cells.has(i));assert.equal(a.getY(i),Math.fround(protectedC.get(i)))}
    assert.equal(a.getX(i),b.getX(i));assert.equal(a.getZ(i),b.getZ(i));
    if(!cells.has(i))assert.equal(a.getY(i),b.getY(i));
    else assert(Math.abs(b.getY(i)-cells.get(i))<.00001);
   }
  }
  for(const k of [5,6]){
   const key=state+k;
   // The orange comparison line in the other case is this case's shoreline.
   const f=lib.loweringFrame(10-k,0);
   reach.sync(true,true,lib.waterGeometry(f.stage,f.angles),10-k,true);
   const lines=ground.parent.children.filter(m=>m.isLineSegments&&m.visible);
   assert.equal(lines.length,1);
   const p=lines[0].geometry.attributes.position,segments=[];
   for(let j=0;j<p.count;j+=2){
    const pts=[j,j+1].map(i=>frame.world(p.getX(i),-p.getZ(i)).map(v=>+v.toFixed(4)));
    if(Math.max(pts[0][1],pts[1][1])>=2761930)segments.push(pts)
   }
   if(state==='Before')assert.deepEqual(segments,previous["After"+k]);
   results[key]=segments;
   for(let step=0;step<=100;step++){
    const frame0=lib.loweringFrame(k-1,step/100);
    reach.sync(true,true,lib.waterGeometry(frame0.stage,frame0.angles),k-1,true);
    assert.equal(reach.outlet.station('5131')[0],grid.tailwater.cases[k].profile_el_m_v_ms.at(-11)[0]);
    assert(reach.tail.visible&&reach.pool.visible);
   }
   for(const [e,n] of [[303675,2762280],[303725,2762280],[303900,2762160],[303850,2762220],[303805,2762280]]){
    const [x,y]=frame.local(e,n),el=ground.geometry.attributes.position.getY((2762320-n)/5*281+(e-303380)/5);
    samples.push({key,e,n,el:+el.toFixed(3),water:+reach.outlet.level(x,y).toFixed(3)});
   }
   if(state==='After'){
    let last=Infinity;
    for(let n=2762140;n<=2762320;n+=.25){
     const b=cross(segments,n);
     assert.equal(b.length,2,'Check wet sections near N '+n);
     assert(b[1]<=last,'Check right-bank turn near N '+n);
     last=b[1];
    }
    for(let n=2762120;n<=2762320;n+=5){
     const a=cross(results['Before'+k],n),b=cross(segments,n);
     assert.deepEqual(b.slice(0,-1),a.slice(0,-1));assert.equal(b.length,2,'Unexpected channel count at '+n);
     table.push([k,n,a.at(-1),b.at(-1),(b.at(-1)-a.at(-1)).toFixed(2),a[0],b[0]].join(','));
    }
   }
   stats[key]=Object.fromEntries([2762130,2762160,2762220,2762280].map(n=>[n,cross(segments,n)]));
  }
 }
 assert.equal(lib.select(false),before);
 fs.mkdirSync(out,{recursive:true});
 fs.writeFileSync(path.join(out,'sections.csv'),table.join('\n')+'\n');
 fs.writeFileSync(path.join(out,'shore.js'),'const shores='+JSON.stringify(results)+';\nconst readings='+JSON.stringify(stats)+';\n');
 fs.writeFileSync(path.join(out,'checks.json'),JSON.stringify({stats,samples,changed:lib.abPatch.rows.length,protectedC:lib.cPatch.rows.length,framesPerCase:101},null,2));
 console.log(stats,'PASS');
})().catch(e=>{console.error(e.message.slice(0,900));process.exitCode=1});


