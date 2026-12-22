// Run after split_views.py. Snapshot pairs use the same camera and hydraulic state.
const fs=require('node:fs'), path=require('node:path'),assert=require('node:assert/strict');
const pw=(()=>{try{return require('playwright')}catch{
 return require(path.join(require('node:os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))
}})();
(async()=>{
 const keep=process.argv.includes('open'),out=path.resolve(__dirname,'../../docs/suspension');
 const b=await pw.chromium.launch({channel:'msedge',headless:!keep,args:['--start-maximized']});
 const ctx=await b.newContext({viewport:keep?null:{width:1580,height:900}});
 const p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>{console.log(e);errors.push(e.message)});
 p.on('console',m=>{if(m.type()==='error'){console.log(m.text().slice(0,500));errors.push(m.text().slice(0,100))}});
 const link=f=>require('url').pathToFileURL(path.resolve(__dirname,f)).href;
 await p.goto(link('../碧潭全地形3D.html')+'?susp=after');
 await p.waitForFunction(()=>window.review,null,{timeout:10000});
 const click=id=>p.evaluate(id=>document.getElementById(id).click(),id);
 const view=async i=>{await p.locator('#suspViews button').nth(i).click();await p.waitForTimeout(150)};
 const stage=()=>p.evaluate(()=>['liveStage','caseNow','liveAngle'].map(id=>document.getElementById(id).textContent));
 assert(await p.isVisible('#suspPanel'));
 await click('pauseFlow');await p.waitForTimeout(850);
 console.log(await stage(),await p.locator('#playText').innerText());
 if(keep){
   await view(0);
   const c=await ctx.newPage();await c.goto(link('../../docs/suspension/index.html'));
   await c.waitForFunction(()=>[...document.images].every(i=>i.naturalWidth));
   await c.waitForFunction(()=>document.getElementById('status').innerText.startsWith('PHOTO2'),null,{timeout:20000});await c.bringToFront();console.log('Ready',await c.locator('#status').innerText());return
 }
 const start=await stage();
 const clean=await p.addStyleTag({content:'#stage nav,#stage .tools,#stage #hint,#stage #caseFlag{visibility:hidden!important}'});
 const shot=async key=>{
   await p.waitForTimeout(240);
   await p.locator('#stage').screenshot({path:path.join(out,key+'.jpg'),quality:94});
 };
 for(const [i,k] of ['main','cable','west','east','deck','top'].entries()){
   await view(i);
   for(const mode of ['Before','After']){
    await click('susp'+mode);assert.equal(await p.locator('#susp'+mode).getAttribute('aria-pressed'),'true');
    await shot(k+mode);assert.deepEqual(await stage(),start);
   }
 }
 await view(5);await click('suspMarks');await shot('marks');
 console.log(await p.locator('#tags .tag').allTextContents());
 assert((await p.locator('#tags .tag').count())===3);
 await clean.evaluate(el=>el.remove());
 await click('bridges');await p.waitForTimeout(300);assert.equal(await p.locator('#tags .tag').count(),0);
 await click('suspBefore');assert(await p.isChecked('#bridges'));
 await p.waitForFunction(()=>document.getElementById('tags').innerText.includes('25.85'));
 await click('suspAfter');await click('suspMarks');
 for(const i of [0,1,2]){
   await p.locator('#bridgeViews button').nth(i).click();
   assert.equal(await p.isVisible('#suspPanel'),i===2);
 }
 await p.setViewportSize({width:390,height:844});await view(0);await click('suspBefore');await click('suspAfter');
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await p.screenshot({path:path.join(out,'mobile.jpg'),quality:90,fullPage:true});
 assert(!errors.length);
 const c=await ctx.newPage();
 c.on('pageerror',e=>errors.push(e.message));
 await c.goto(link('../../docs/suspension/index.html'));
 for(const i of [0,1,2,3,4,5]){
   await c.locator('nav button').nth(i).click();
   await c.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())));
   await c.waitForFunction(()=>document.getElementById('status').innerText.startsWith('PHOTO2'),null,{timeout:25000});
   if(i===1){
     assert((await c.locator('#readout').innerText()).includes('3.35 m'));
     await c.locator('#station').fill('200');
     assert((await c.locator('#readout').innerText()).includes('25.94 m'));
     await c.locator('#station').fill('100');
   }
 }
 for(const id of ['before','after','after','before'])await c.click('#'+id);
 assert.equal(await c.locator('tbody tr').count(),8);
 await c.locator('nav button').nth(2).click();
 await p.goto(await c.locator('.go').evaluate(el=>el.href));
 await p.waitForSelector('#suspViews button.active');
 assert.equal(await p.locator('#suspViews button.active').innerText(),'西岸');
 await c.setViewportSize({width:390,height:844});
 assert(await c.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert(!errors.length);
 await b.close();console.log('passed')
})().catch(e=>{console.error(e);process.exit(1)})




