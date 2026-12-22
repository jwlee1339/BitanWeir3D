const fs=require('node:fs'), path=require('node:path'),assert=require('node:assert/strict');
const pw=(()=>{try{return require('playwright')}catch{
 return require(path.join(require('node:os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))
}})();
(async()=>{
 const root=path.resolve(__dirname,'../..'),out=path.join(root,'docs/downstream/acceptance');
 fs.mkdirSync(out,{recursive:true});
 const b=await pw.chromium.launch({channel:'msedge',headless:true,args:['--use-angle=swiftshader']});
 try{
 const p=await b.newPage({viewport:{width:1440,height:850}}),errors=[];
 p.setDefaultTimeout(100000);
 p.on('pageerror',e=>{console.log(e);errors.push(e.message)});
 p.on('console',m=>{if(m.type()==='error'){console.log(m.text().slice(0,190));errors.push(m.text().slice(0,100))}});
 const url=require('url').pathToFileURL(path.join(root,'Bitan3D/碧潭全地形3D.html')).href;
 await p.goto(url+'?outflow=corridor&flow=5&angle=40');
 await p.waitForFunction(()=>window.review?.scenery);
 const click=id=>p.evaluate(id=>document.getElementById(id).click(),id);
 const settle=()=>p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
 await click('pauseFlow');await settle();
 const metrics=[];
 for(const view of ['corridor','poolwide','seam','joint','reach','shoal','exit']){
  await p.evaluate(view=>document.querySelector('[data-down-view="'+view+'"]').click(),view);
  for(const k of [5,6])for(const a of [40,20,0]){
   await p.evaluate(({k,a})=>{
    const id=n=>document.getElementById(n);
    if(+id('reportFlow').value!==k-1)id('case'+k).click();
    id(a===40?'pairUp':a===20?'pairHalf':'pairDown').click();
    window.review.scenery.seek(24);
   },{k,a});await settle();
   const data=await p.evaluate(()=>{const r=window.review,s=r.scenery.inspect();
    return {angles:[...r.TILT],level:r.model.stage,wet:r.model.wet,clock:s.time,pixel:s.pixel,flow:s.visible,
      state:document.querySelector('#fastView').checked,gl:document.querySelector('#stage canvas').getContext('webgl2').getError()}});
   assert(data.angles.length===5&&data.angles.every(v=>Math.abs(a-v)<.001));
   assert(Math.abs(data.level-((k===5?11.93:11.88)+a*.0425))<1e-5);
   assert(data.wet.filter(n=>n.startsWith('FG')).length===5);
   assert(data.wet.length===(a===40?9:5)&&data.gl===0&&data.state&&data.flow&&data.clock===24,JSON.stringify(data));
   metrics.push({view,k,a,...data});
   await p.locator('#stage').screenshot({path:path.join(out,view+'-'+k+'-'+a+'.jpg'),quality:94});
  }
  console.log(view,metrics.length);
 }
 await p.evaluate(()=>document.querySelector('[data-down-view="corridor"]').click());
 await click('case5');await click('pairHalf');await settle();
 for(const id of ['fastView','fastView','waterToggle','waterToggle','particles','particles','gateMark','gateMark']){
   await click(id);await settle();
   const ok=await p.evaluate(()=>document.querySelector('#stage canvas').getContext('webgl2').getError()===0);
   assert(ok);
 }
 await click('pauseFlow');
 const timer=()=>p.evaluate(()=>window.review.scenery.inspect().time);
 const time=await timer();
 await p.waitForFunction(t=>window.review.scenery.inspect().time>t+.3,time);
 await click('playGate');
 await p.waitForFunction(()=>window.review.TILT[0]<19.2);
 await click('playGate');await click('pairHalf');await settle();
 assert.equal(await p.evaluate(()=>window.review.TILT[0]),20);
 assert(!errors.length);
 fs.writeFileSync(path.join(out,'views.json'),JSON.stringify(metrics,null,2));
 console.log('PASS',metrics.length);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)})
