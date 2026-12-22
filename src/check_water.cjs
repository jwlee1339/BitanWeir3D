const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const src=f=>fs.readFileSync(path.join(__dirname,f),'utf8');
const {waterGeometry:water,gateControl,FLOW_CASES:cases,pairedCase,loweringFrame}=new Function(src('fishwater.js')+'\n'+src('water.js')+'\n return {waterGeometry,gateControl,FLOW_CASES,pairedCase,loweringFrame}')();
const profile=new Function(src('gate_section.js')+'\nreturn sectionProfile')();
const raised=Array(5).fill(60),flat=Array(5).fill(0);
const sample=key=>water(cases[key].stage,cases[key].angles);
const central=water(13.0,[0,0,0,0,60]);
assert.deepEqual(central.wet,['FG-1','FG-2','FG-3','FG-4']);
assert.equal(sample('all').wet.length,9);
assert.deepEqual(sample('narrow').wet,['FG-5']);
assert.equal(sample('still').wet.length,0);
for(let i=0;i<6;i++)for(const up of [false,true]){
 const c=pairedCase(i,up), w=water(c.stage,c.angles);
 assert.equal(w.wet.length,up&&i>=4?9:5);
 assert.equal(w.strips.some(s=>s.name==='Fish.Flow'),up);
}
// Check the report endpoints separately from the illustrative interpolation.
const samples=[[2.15,12.97,11.52],[2.50,12.98,11.53],[3.56,13.01,11.53],
               [18,13.15,11.60],[104.70,13.63,11.93],[91.58,13.58,11.88]];
for(const [index,[q,start,end]] of samples.entries()){
 let previous=Infinity;
 for(let tick=0;tick<=1000;tick++){
   const p=tick/1000, f=loweringFrame(index,p), m=water(f.stage,f.angles);
   assert.equal(f.q,q);
   assert(Math.abs(f.stage-(start*(1-p)+end*p))<1e-8);
   assert(Math.abs(f.stage+f.drop-start)<1e-8);
   assert(f.stage<previous);
   previous=f.stage;
   assert(f.angles.every(a=>Math.abs(a-40*(1-p))<1e-6));
   assert.equal(m.wet.filter(s=>s.startsWith('FG')).length,5);
   assert.equal(m.wet.filter(s=>s.startsWith('FW')).length,f.stage>13.50?4:0);
   assert.equal(m.strips.some(s=>s.name==='Fish.Flow'),f.stage>12.50);
   const jet=m.strips.find(s=>s.name==='FG-1.Flow');
   assert.equal(jet.rows[0][4],f.stage);
   assert(jet.rows.every((r,i)=>r.every(Number.isFinite)&&(!i||r[1]>jet.rows[i-1][1])));
   const {top,bottom}=profile(m);
   assert.equal(top[0][1],f.stage);
   assert.equal(top.at(-1)[0],bottom.at(-1)[0]);
   assert(top.length+bottom.length<=128);
   assert(bottom.every((r,i)=>r.every(Number.isFinite)&&(!i||r[0]>=bottom[i-1][0])));
 }
}
assert.equal(loweringFrame(3,1).drop,1.55);
assert.throws(()=>loweringFrame(0,NaN));
assert.throws(()=>loweringFrame(6,0));
assert.throws(()=>loweringFrame(0,1.1));
console.log('PASS 6,006 lowering frames, including both endpoints and wet/dry transitions.');
assert.equal(sample('design').wet.length,0);
assert.deepEqual(water(13.50,raised).wet,[]);
assert.deepEqual(water(11.50,flat).wet,[]);
assert.equal(water(13.51,raised).wet.length,9);
assert.equal(water(13.50,flat).wet.length,5);
assert(!water(12.5,raised).strips.find(x=>x.name==='Fish.Flow'));
assert.equal(water(13.3,raised).strips.find(x=>x.name==='Fish.Flow').rows.at(-1)[0],200.9);
assert.throws(()=>water(NaN,flat));
let count=0;
for (const stage of [11.5,11.51,12.5,12.51,13.32,13.50,13.51,13.78]) {
 for(let a=0;a<=60;a++) {
  const model=water(stage,Array(5).fill(a));
   assert(profile(model).top.every(r=>r.every(Number.isFinite)));
  assert.equal(model.wet.includes('FG-2'),stage-gateControl(a).el>1e-6);
  for(const {name,rows} of model.strips){
   assert(rows.length>1);
   rows.forEach((r,i)=>{
     assert.equal(r.length,6);
     assert(r.every(Number.isFinite));
     if(name.startsWith('F')&&!name.startsWith('Fish')&&i) assert(r[1]>rows[i-1][1],name);
   });
   if(name.endsWith('.Out')){
     const start=model.strips.find(s=>s.name===name.replace('.Out','.Flow')).rows.at(-1);
     assert.deepEqual(start.slice(0,5),rows[0].slice(0,5));
   }
  }
  count++;
 }
}
const example=sample('report');
fs.writeFileSync(path.join(__dirname,'../QA/water.json'),JSON.stringify(example));
console.log('PASS',count,'stage/angle pairs, 12 report scenarios and illustration presets;',example.strips.length,'strips exported.');
