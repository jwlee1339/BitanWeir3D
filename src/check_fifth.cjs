const fs=require('node:fs'), path=require('node:path'),assert=require('node:assert/strict');
const pw=(()=>{try{return require('playwright')}catch{
 return require(path.join(require('node:os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))
}})();
(async()=>{
 const keep=process.argv.includes('open'),out=path.resolve(__dirname,'../../tmp/fifth');
 fs.mkdirSync(out,{recursive:true});
 const b=await pw.chromium.launch({channel:'msedge',headless:!keep,args:['--start-maximized']});
 const ctx=await b.newContext({viewport:keep?null:{width:1580,height:900}});
 const p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>{console.log(e);errors.push(e.message)});
 p.on('console',m=>{if(m.type()==='error'||m.type()==='warning'){console.log(m.text().slice(0,1300));if(m.type()==='error')errors.push(m.text().slice(0,100))}});
 const link=f=>require('url').pathToFileURL(path.resolve(__dirname,f)).href;
 await p.goto(link('../碧潭全地形3D.html')+'?outflow=bend');
 await p.waitForFunction(()=>window.review?.scenery,null,{timeout:15000});
 const click=id=>p.evaluate(id=>document.getElementById(id).click(),id);
 await click('pauseFlow');
 await click('gateMark');
 const freeze=t=>p.evaluate(t=>{
   window.review.scenery.seek(t);
   document.getElementById('particleRate').dispatchEvent(new Event('input'));
 },t);
 const snap=async name=>{
    await p.waitForTimeout(250);
    await p.locator('#stage').screenshot({path:path.join(out,name+'.png')});
 };
 for(const k of [5,6]){
   await click('case'+k);
   for(const mode of ['Up','Down']){
     const key=k+mode;await click('pair'+mode);
     await freeze(24);await snap(key+'_0');
     await p.evaluate(()=>{window.review.scenery.advance(.0625);document.getElementById('particleRate').dispatchEvent(new Event('input'))});
     await snap(key+'_1');
     await click('particles');await snap(key+'_off');await click('particles');
     assert.equal((await p.evaluate(()=>window.review.scenery.inspect())).time,25);
   }
 }
 await click('gateMark');await snap('highlight');
 await p.locator('[data-down-view=fifth]').click();await snap('whole');
 assert(!errors.length);await b.close();console.log('passed')
})().catch(e=>{console.error(e);process.exit(1)})
