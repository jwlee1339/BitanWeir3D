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
 await p.goto(link('../碧潭全地形3D.html')+'?outflow=live');
 await p.waitForFunction(()=>window.review?.scenery,null,{timeout:10000});
 const click=id=>p.evaluate(id=>document.getElementById(id).click(),id);
 const inspect=()=>p.evaluate(()=>window.review.scenery.inspect());
 await click('pauseFlow');await p.waitForTimeout(450);
 assert(!errors.length);
 const snap=async name=>{
    await p.waitForTimeout(195);
    await p.locator('#stage').screenshot({path:path.join(out,name+'.png')});
 };
 for(const k of [5,6]){
   await click('case'+k);
   for(const mode of ['Up','Down']){
     const key=k+mode;await click('pair'+mode);
     await p.evaluate(()=>{window.review.scenery.seek(24);document.getElementById('particleRate').dispatchEvent(new Event('input'))});
     await snap(key+'_0');
     await p.evaluate(()=>{window.review.scenery.advance(.15);document.getElementById('particleRate').dispatchEvent(new Event('input'))});
     await snap(key+'_1');
     await click('particles');await snap(key+'_off');await click('particles');
     assert.equal((await inspect()).time,26.4);
   }
 }
 await p.locator('[data-down-view=merge]').click();await snap('mergeFull');
 await p.locator('[data-down-view=bar]').click();await snap('barFull');
 await click('seePool');await click('seeTail');
 assert.equal(await p.locator('#title').innerText(),'下游匯流');
 assert(!errors.length);
 await b.close();
 require('node:child_process').execFileSync('python',['-X','utf8',path.join(__dirname,'check_downstream_motion.py')],{stdio:'inherit'});
})().catch(e=>{console.error(e);process.exit(1)})
