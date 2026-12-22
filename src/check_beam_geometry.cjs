const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),out=path.resolve(root,'../docs/beam');
const read=f=>fs.readFileSync(path.join(root,f),'utf8').replaceAll('\r\n','\n').replace(/^\uFEFF/,'');
const source=read('碧潭全地形3D.html').split('<script type="module">')[1].split('</script>')[0];
const beam=read('src/beam.js');
assert(source.includes(beam));
const grid=JSON.parse(source.match(/createReach\(T,scene,water,(\{[^\n]+\}),/)[1]);
const buffer=Buffer.from(source.match(/new Float32Array\(Uint8Array.from\(atob\('([^']+)'/)[1],'base64');
const heights=new Float32Array(buffer.buffer,buffer.byteOffset,buffer.byteLength/4);
const {terrainFrame,beamReference,buildBitanBridge}=new Function(beam+'\n'+source.slice(source.indexOf('function terrainFrame('),source.indexOf('// Tables 3-3'))+'\nreturn {terrainFrame,beamReference,buildBitanBridge}')();
const frame=terrainFrame(grid),[a,b]=JSON.parse(read('QA/city.json')).bridges['772191745'].map(([e,n])=>frame.local(e+304000,n+2761000));
const ref=beamReference(),fix=n=>+n.toFixed(3);
const rows=ref.joints.map((x,i)=>{
 const t=(i+1)/10,before=a[0]+(b[0]-a[0])*t;
 const [e,n]=frame.world(x,ref.axis(x));
 const prev=26+1.45*Math.sin((x-a[0])/(b[0]-a[0])*Math.PI);
 return ['P'+(i+1),...[before,x,x-before,e,n,prev,ref.grade(x),ref.grade(x)-prev].map(fix)];
});
const ground=([e,n])=>frame.elevation(heights,...frame.local(e+304000,n+2761000));
const h=(x,y)=>frame.elevation(heights,x,y);
const offset=(x,w)=>ref.grade(x)-Math.abs(w)*(w>0?.019:.005)-h(x,ref.axis(x)+w);
const seam=[ref.first,ref.last].map((x,i)=>{
 const offsets=Array.from({length:301},(_,j)=>offset(x,j/10-15));
 const orig=i?b:a;
 return {x,oldGapAtAxis_m:fix(26-h(...orig)),oldEL_m:26,roadEL_m:fix(ref.grade(x)),minClearance_m:fix(Math.min(...offsets)),maxClearance_m:fix(Math.max(...offsets))};
});
const terminal=[[],[]],edge=[[],[]];
function quad(a,b,c,d,color){
 const xs=[a,b,c,d].map(([e,n])=>frame.local(e+304000,n+2761000)[0]);
 const approach=Math.min(...xs)<ref.first-.001||Math.max(...xs)>ref.last+.001;
 for(const p of [a,b,c,d]){
  assert(p.every(Number.isFinite));
  const [x,y]=frame.local(p[0]+304000,p[1]+2761000);
  if(approach&&color!==100&&color!==102&&color!==0xf5d18e){
   for(const [i,u] of [-182,270].entries())if(Math.abs(u-x)<.0001)terminal[i].push(p[2]-ground(p));
   for(const [i,u] of [ref.first,ref.last].entries())if(Math.abs(u-x)<.0001)edge[i].push(p[2]-ref.grade(x)+Math.abs(y-ref.axis(x))*(y>ref.axis(x)?.019:.005));
  }
 }
}
buildBitanBridge({frame,ground,quad,spanBox(){},z:(p,h)=>[p[0],p[1],h],east:304000,north:2761000,concrete:100,asphalt:101,ivory:102});
seam.forEach((s,i)=>{
 s.tieCount=terminal[i].length;
 s.maxTieOffset_m=fix(Math.max(...terminal[i].map(Math.abs)));
 s.maxAbutmentStep_m=fix(Math.max(...edge[i].map(Math.abs)));
 assert(s.tieCount>30&&s.maxTieOffset_m<=.021&&s.maxAbutmentStep_m===0);
});
console.log(rows,seam);
assert.equal(rows.length,9);
for(let i=1;i<9;i++)assert(Math.abs(rows[i][2]-rows[i-1][2]-40)<.001);
fs.mkdirSync(out,{recursive:true});
fs.writeFileSync(path.join(out,'control.csv'),'\uFEFF排號,舊X_m,新X_m,向右岸位移_m,TWD97_E_m,TWD97_N_m,新墩軸處原橋面EL_m,新橋面EL_m,同位置高程變化_m\n'+rows.map(r=>r.join(',')).join('\n')+'\n');
fs.writeFileSync(path.join(out,'checks.json'),JSON.stringify({seam,rows},null,2));
fs.writeFileSync(path.join(out,'controls.js'),'const controls='+JSON.stringify(rows)+';\n');
