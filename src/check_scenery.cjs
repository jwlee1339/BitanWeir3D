const fs=require('node:fs'), path=require('node:path'),assert=require('node:assert/strict');
const pw=(()=>{try{return require('playwright')}catch{
 return require(path.join(require('node:os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))
}})();
(async()=>{
 const keep=process.argv.includes('open'),out=path.resolve(__dirname,'../../docs/scenery');
 fs.mkdirSync(out,{recursive:true});
 const b=await pw.chromium.launch({channel:'msedge',headless:!keep,args:['--start-maximized']});
 const ctx=await b.newContext({viewport:keep?null:{width:1580,height:900}});
 const p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>{console.log(e);errors.push(e.message)});
 p.on('console',m=>{if(m.type()==='error'||m.type()==='warning'){console.log(m.text().slice(0,1300));if(m.type()==='error')errors.push(m.text().slice(0,100))}});
 const link=f=>require('url').pathToFileURL(path.resolve(__dirname,f)).href;
 await p.goto(link('../碧潭全地形3D.html')+'?river');
 await p.waitForFunction(()=>window.review?.scenery,null,{timeout:10000});
 const click=id=>p.evaluate(id=>document.getElementById(id).click(),id);
 const inspect=()=>p.evaluate(()=>window.review.scenery.inspect());
 const view=async i=>{await p.locator('#nav button').nth(i).click();await p.waitForTimeout(180)};
 const shot=async key=>{
   await p.waitForTimeout(190);
   await p.locator('#stage').screenshot({path:path.join(out,key+'.jpg'),quality:94});
 };
 await p.waitForTimeout(650);console.log(await inspect());
 if(errors.length)throw Error('WebGL errors');
 if(keep){
    const c=await ctx.newPage();
    await c.goto(link('../../docs/scenery/index.html'));
    await c.waitForFunction(()=>[...document.images].every(img=>img.naturalWidth));
    await p.bringToFront();const t=(await inspect()).time;
    await p.waitForTimeout(750);assert((await inspect()).time>t);
    console.log('ready',await inspect());return
 }
 await click('pauseFlow');
 const testDir=path.resolve(out,'../../tmp/landtest');
 fs.mkdirSync(testDir,{recursive:true});
 const record=async key=>{
    await p.waitForTimeout(130);await p.locator('#stage').screenshot({path:path.join(testDir,key+'.png')});
 };
 const advance=dt=>p.evaluate(dt=>{
    window.review.scenery.advance(dt);
    document.getElementById('particleRate').dispatchEvent(new Event('input'));
 },dt);
 const input=(id,value)=>p.evaluate(([id,value])=>{
    const field=document.getElementById(id);field.value=value;field.dispatchEvent(new Event('input'));
 },[id,value]);
 const waterInfo=()=>p.evaluate(()=>['liveStage','caseNow','liveAngle','caseToe'].map(id=>document.getElementById(id).innerText));
 const start=await waterInfo();
 for(const k of [5,6]){
    await click('case'+k);await view(1);
    const t=(await inspect()).time;
    await record('t0_'+k);assert.equal((await inspect()).time,t);
    await advance(.5);assert.equal((await inspect()).time,t+8);
    await record('t1_'+k);await click('particles');await record('off_'+k);
    await advance(1);assert.equal((await inspect()).time,t+8);
    await click('particles');
 }
 await click('case5');
 async function compare(key){
    await shot(key);
    await click('particles');await shot(key+'Plain');
    await click('natural');await shot(key+'Before');
    assert.deepEqual(await waterInfo(),start);
    await click('natural');await click('particles');
 }
 for(const [k,i] of Object.entries({river:1,down:3,bridges:10,bar:4})){
    await view(i);await compare(k);
 }
 await click('cityView');await p.locator('#bridgeViews button').nth(1).click();await compare('arch');
 await p.locator('#archViews button').nth(3).click();await compare('portal');
 await view(1);await input('particleRate',6);await input('particleDensity',150);
 const initial=await inspect();assert.equal(initial.density,1.5);assert.equal(initial.rate,6);
 await advance(.5);assert.equal((await inspect()).time,initial.time+3);
 await click('waterToggle');assert(!(await inspect()).visible);
 await click('waterToggle');await p.selectOption('#scenario','still');await p.waitForTimeout(220);
 assert.deepEqual((await inspect()).movement,[0,0]);
 await record('still');await advance(.5);await record('still2');
 require('node:child_process').execFileSync('python',['-X','utf8',path.join(__dirname,'check_motion.py')],{stdio:'inherit'});
 await p.selectOption('#scenario','report');await click('pairDown');await view(8);
 for(const id of ['leftBefore','leftAfter','abBefore','abAfter','cBefore','cAfter']){await click(id);await p.waitForTimeout(140)}
 await click('pairUp');await view(1);
 await p.setViewportSize({width:390,height:844});
 await p.waitForTimeout(300);
 await p.screenshot({path:path.join(testDir,'phone.jpg'),quality:90});
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await click('seeFlow');assert((await inspect()).visible);
 await p.waitForTimeout(430);assert((await inspect()).time>initial.time+6);
 assert(!errors.length);await b.close();console.log('passed')
})().catch(e=>{console.error(e);process.exit(1)})
