const fs=require('node:fs'), path=require('node:path'),assert=require('node:assert/strict');
const pw=(()=>{try{return require('playwright')}catch{
 return require(path.join(require('node:os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))
}})();
(async()=>{
 const keep=process.argv.includes('open'),out=path.resolve(__dirname,'../../tmp/forebay');
 fs.mkdirSync(out,{recursive:true});
 const b=await pw.chromium.launch({channel:'msedge',headless:!keep,args:['--start-maximized']});
 const ctx=await b.newContext({viewport:keep?null:{width:1580,height:900}});
 const p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>{console.log(e);errors.push(e.message)});
 p.on('console',m=>{if(m.type()==='error'||m.type()==='warning'){console.log(m.text().slice(0,1300));if(m.type()==='error')errors.push(m.text().slice(0,100))}});
 const link=f=>require('url').pathToFileURL(path.resolve(__dirname,f)).href;
 await p.goto(link('../碧潭全地形3D.html')+'?forebay');
 await p.waitForFunction(()=>window.review?.scenery,null,{timeout:10000});
 const click=id=>p.evaluate(id=>document.getElementById(id).click(),id);
 const inspect=()=>p.evaluate(()=>window.review.scenery.inspect());
 await p.waitForTimeout(650);
 assert(!errors.length);
 assert.equal(await p.locator('#title').innerText(),'堰前流向');
 if(keep){
    const bridge=await ctx.newPage();
    await bridge.goto(link('../碧潭全地形3D.html')+'?susp=after&suspView=2');
    await bridge.waitForSelector('#suspPanel');
    await bridge.locator('#pauseFlow').click();
    const c=await ctx.newPage();
    await c.goto(link('../../docs/suspension/index.html'));
    await c.waitForFunction(()=>[...document.images].every(i=>i.naturalWidth));
    await c.waitForFunction(()=>document.getElementById('status').innerText.startsWith('PHOTO2'),null,{timeout:25000});
    console.log(await c.locator('#status').innerText());
    await p.bringToFront();const t=(await inspect()).time;
    await p.waitForTimeout(850);assert((await inspect()).time>t);
    console.log('ready',await inspect());return
 }
 await click('pauseFlow');
 const record=async key=>{
   await p.waitForTimeout(100);
   await p.locator('#stage').screenshot({path:path.join(out,key+'.png')});
 };
 const advance=dt=>p.evaluate(dt=>{
   window.review.scenery.advance(dt);
   document.getElementById('particleRate').dispatchEvent(new Event('input'));
 },dt);
 const info=()=>p.evaluate(()=>['liveStage','caseNow','liveAngle','caseToe'].map(id=>document.getElementById(id).innerText));
 console.log(await inspect());
 for(const k of [5,6]){
   await click('case'+k);
   for(const state of ['Up','Down']){
     await click('pair'+state);await p.waitForTimeout(200);
     const start=await info(),t=(await inspect()).time;
     const key=k+state;
     console.log(key,start);
     await record('p0_'+key);
     await advance(.175);await record('p1_'+key);
     assert(Math.abs((await inspect()).time-t-2.8)<.0001);
     await click('particles');await record('off_'+key);
     await click('particles');assert.deepEqual(await info(),start);
   }
 }
 await click('case5');await click('pairUp');
 await advance(3600);await record('p0_long');await advance(.175);await record('p1_long');
 await click('particles');await record('off_long');await click('particles');
 await p.selectOption('#scenario','still');await p.waitForTimeout(160);
 assert.deepEqual((await inspect()).movement,[0,0]);
 await record('still');await advance(.5);await record('still2');
 await p.selectOption('#scenario','report');
 await p.locator('#nav button').nth(1).click();await click('seePool');await p.waitForTimeout(300);
 assert.equal(await p.locator('#title').innerText(),'堰前流向');
 const t=(await inspect()).time;await p.waitForTimeout(600);
 assert((await inspect()).time>t);
 await p.setViewportSize({width:390,height:844});
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert(!errors.length);await b.close();
 require('node:child_process').execFileSync('python',['-X','utf8',path.join(__dirname,'check_forebay_motion.py')],{stdio:'inherit'});
})().catch(e=>{console.error(e);process.exit(1)})

