// Run after split_views.py. Snapshot pairs use the same camera and hydraulic state.
const fs=require('node:fs'), path=require('node:path'),assert=require('node:assert/strict');
const pw=(()=>{try{return require('playwright')}catch{
 return require(path.join(require('node:os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))
}})();
(async()=>{
 const keep=process.argv.includes('open'),out=path.resolve(__dirname,'../../docs/beam');
 const b=await pw.chromium.launch({channel:'msedge',headless:!keep,args:['--start-maximized']});
 const ctx=await b.newContext({viewport:keep?null:{width:1580,height:900}});
 const p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>{console.log(e);errors.push(e.message)});
 p.on('console',m=>{if(m.type()==='error'){console.log(m.text().slice(0,500));errors.push(m.text().slice(0,100))}});
 const link=f=>require('url').pathToFileURL(path.resolve(__dirname,f)).href;
 await p.goto(link('../碧潭全地形3D.html')+'?beam=after');
 await p.waitForFunction(()=>window.review,null,{timeout:10000});
 const click=id=>p.evaluate(id=>document.getElementById(id).click(),id);
 const view=async i=>{await p.locator('#beamViews button').nth(i).click();await p.waitForTimeout(150)};
 const stage=()=>p.evaluate(()=>['liveStage','caseNow','liveAngle'].map(id=>document.getElementById(id).innerText));
 assert(await p.isVisible('#beamPanel'));
 await click('pauseFlow');await p.waitForTimeout(850);
 console.log(await stage(),await p.locator('#playText').innerText());
 if(keep){
   await view(1);await click('beamMarks');
   const c=await ctx.newPage();await c.goto(link('../../docs/beam/index.html'));
   await c.waitForFunction(()=>[...document.images].every(i=>i.naturalWidth));
   await c.waitForFunction(()=>document.getElementById('status').innerText.startsWith('PHOTO2'),null,{timeout:20000});await c.bringToFront();console.log('Ready',await c.locator('#status').innerText());return
 }
 const start=await stage();
 const shot=async key=>{
   await p.waitForTimeout(240);
   await p.locator('#stage').screenshot({path:path.join(out,key+'.jpg'),quality:94});
 };
 for(const [i,k] of ['all','pier','left','right','top'].entries()){
   await view(i);
   for(const mode of ['Before','After']){
    await click('beam'+mode);assert.equal(await p.locator('#beam'+mode).getAttribute('aria-pressed'),'true');
    await shot(k+mode);assert.deepEqual(await stage(),start);
   }
 }
 await view(1);await click('beamMarks');await shot('marks');
 console.log(await p.locator('#tags .tag').allTextContents());
 assert((await p.locator('#tags .tag').count())>=4);
 await p.setViewportSize({width:390,height:844});await view(0);await click('beamBefore');await click('beamAfter');
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await p.screenshot({path:path.join(out,'mobile.jpg'),quality:90,fullPage:true});
 assert(!errors.length);
 await b.close();console.log('passed')
})().catch(e=>{console.error(e);process.exit(1)})

