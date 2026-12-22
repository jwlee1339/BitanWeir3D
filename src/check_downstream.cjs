const fs=require('node:fs'), path=require('node:path'),assert=require('node:assert/strict');
const pw=(()=>{try{return require('playwright')}catch{
 return require(path.join(require('node:os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))
}})();
(async()=>{
 const keep=process.argv.includes('open'),out=path.resolve(__dirname,'../../tmp/downstream');
 fs.mkdirSync(out,{recursive:true});
 const b=await pw.chromium.launch({channel:'msedge',headless:!keep,args:['--start-maximized']});
 const ctx=await b.newContext({viewport:keep?null:{width:1580,height:900}});
 const p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>{console.log(e);errors.push(e.message)});
 p.on('console',m=>{if(m.type()==='error'||m.type()==='warning'){console.log(m.text().slice(0,1300));if(m.type()==='error')errors.push(m.text().slice(0,100))}});
 const link=f=>require('url').pathToFileURL(path.resolve(__dirname,f)).href;
 const start=process.argv.includes('fwy')?'fwy':process.argv.includes('poolwide')?'poolwide':process.argv.includes('piers')?'piers':process.argv.includes("reach")?"reach":process.argv.includes("exit")?"exit":process.argv.includes('tip')?'tip':process.argv.includes('leftarm')?'leftarm':process.argv.includes('bend')?'bend':process.argv.includes('main')?'main':'narrow';
 await p.goto(link('../../docs/downstream/index.html')+'?view='+start);
 await p.waitForFunction(()=>document.querySelector('#status').dataset.state==='running',null,{timeout:90000});
 const frames=p.frames().filter(f=>f!==p.mainFrame());
 assert.equal(frames.length,4);
 const info=async()=>Promise.all(frames.map(f=>f.evaluate(()=>({
    title:document.getElementById('title').innerText,
    stage:window.review.model.stage,tilt:window.review.TILT[0],wet:window.review.model.wet,
    time:window.review.scenery.inspect().time,width:document.querySelector('canvas').width,
    height:document.querySelector('canvas').height
 }))));
 await p.waitForTimeout(900);const a=await info();console.log(a);
 await p.waitForFunction(()=>document.querySelector('#status').dataset.state==='running');
 let b1=a;
 for(let n=0;n<15&&!b1.every((c,i)=>c.time>a[i].time);n++){
   await p.waitForTimeout(500);b1=await info();
 }
 assert(b1.every((c,i)=>c.time>a[i].time));
 assert.deepEqual(a.map(c=>c.stage).sort(),[11.88,11.93,13.58,13.63]);
 for(const c of a)assert.equal(c.wet.length,c.tilt===40?9:5);
 assert.equal(await p.locator('#'+start).getAttribute('aria-pressed'),'true');
 assert(await p.locator('#trace').isChecked());
 if(['leftarm','narrow','tip','exit','reach','poolwide','piers','fwy'].includes(start)){
   await p.waitForFunction(()=>document.querySelector('#mapState').textContent.includes('已套疊'),null,{timeout:22000}).catch(()=>console.log('PHOTO2 incomplete'));
   console.log(await p.locator('#mapState').innerText());
   await p.screenshot({path:path.join(out,start+'-photo.jpg'),quality:94});
   await p.uncheck('#orthoOn');await p.waitForTimeout(500);
   await p.screenshot({path:path.join(out,start+'-model.jpg'),quality:94});
   await p.check('#orthoOn');await p.waitForTimeout(500);
 }
 if(start==='poolwide'){
   await p.click('#piers');await p.waitForTimeout(1450);
   await p.screenshot({path:path.join(out,'piers-live.jpg'),quality:95});
   await p.click('#poolwide');await p.waitForTimeout(1400);
 }
 if(keep){await p.bringToFront();await p.screenshot({path:path.join(out,start+'-live.jpg'),quality:92});console.log('Ready');return}
 await p.click('#play');await p.waitForTimeout(650);
 const times=(await info()).map(v=>v.time);
 assert.equal(new Set(times).size,1);
 for(const view of ['overview','merge','bar','fifth','bend','apron','main','gravel','fixed','right','channel','shoal','narrow','leftarm','tip','exit','reach','poolwide','piers','fwy']){
   await p.click('#'+view);await p.waitForTimeout(600);
   assert.equal(await p.locator('#trace').isVisible(),['fifth','bend','main','apron','fixed','gravel','right','bar','channel','shoal','narrow','leftarm','tip','exit','reach','poolwide','piers','fwy'].includes(view));
   if(view!=='gravel'&&view!=='right')for(const f of frames)assert.equal(await f.locator('.bayNumber:visible').count(),['main','apron'].includes(view)?4:view==='fixed'?3:0);
   assert((await p.locator('a.expand').first().getAttribute('href')).includes('outflow='+(view==='overview'?'live':view)));
   await p.screenshot({path:path.join(out,view+'.jpg'),quality:94,fullPage:true});
   assert.deepEqual((await info()).map(v=>v.time),times);
 }
 await p.uncheck('#trace');await p.waitForTimeout(400);
 for(const f of frames)assert.equal(await f.locator('#gateMark').isChecked(),false);
 await p.screenshot({path:path.join(out,'shoal-plain.jpg'),quality:94,fullPage:true});
 await p.check('#trace');await p.waitForTimeout(400);
 for(const f of frames)assert.equal(await f.locator('#gateMark').isChecked(),true);
 await p.selectOption('#rate','8');await p.click('#play');await p.waitForTimeout(500);
 assert((await info()).every(v=>v.time>times[0]));
 for(const width of [1240,1024,905,680,360,390]){
   await p.setViewportSize({width,height:844});await p.waitForTimeout(250);
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow at '+width);
 }
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await p.locator('iframe').last().scrollIntoViewIfNeeded();
 await p.waitForTimeout(600);
 await p.screenshot({path:path.join(out,'mobile-bottom.jpg'),quality:90});
 await p.setViewportSize({width:390,height:1380});await p.waitForTimeout(650);
 await p.screenshot({path:path.join(out,'mobile.jpg'),quality:90,fullPage:true});
 assert(!errors.length);await b.close();console.log('passed');
})().catch(e=>{console.error(e);process.exit(1)})
