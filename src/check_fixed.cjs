const fs=require('node:fs'), path=require('node:path'),assert=require('node:assert/strict');
const pw=(()=>{try{return require('playwright')}catch{
 return require(path.join(require('node:os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))
}})();
(async()=>{
 const apronSweep=process.argv.includes('apron-sweep');
 const pool=['transfer','seam','poolwide','piers','fwy'].find(v=>process.argv.includes(v)),reach=process.argv.includes('reach'),exit=process.argv.includes('exit'),tip=process.argv.includes('tip');
 const leftarm=process.argv.includes('leftarm');
 const narrow=process.argv.includes('narrow');
 const shoal=process.argv.includes('shoal');
 const right=process.argv.includes('right');
 const sweep=process.argv.includes('sweep')&&(pool||reach);
 const keep=process.argv.includes('open'),out=path.resolve(__dirname,sweep?pool==='transfer'?(apronSweep?'../../tmp/both_turn/frames':'../../tmp/transfer/frames'):pool==='seam'?'../../tmp/corridor/seam':reach?'../../tmp/reach_sweep':'../../tmp/up_sweep/'+pool:pool?'../../tmp/'+pool:reach?'../../tmp/reach':exit?'../../tmp/exit':tip?'../../tmp/tip':leftarm?'../../tmp/leftarm':narrow?'../../tmp/narrow':shoal?'../../tmp/bar':right?'../../tmp/right_fixed':'../../tmp/fixed');
 fs.mkdirSync(out,{recursive:true});
 const b=await pw.chromium.launch({channel:'msedge',headless:!keep,args:['--start-maximized']});
 const ctx=await b.newContext({viewport:keep?null:{width:1580,height:900}});
 const p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>{console.log(e);errors.push(e.message)});
 p.on('console',m=>{if(m.type()==='error'||m.type()==='warning'){console.log(m.text().slice(0,1300));if(m.type()==='error')errors.push(m.text().slice(0,100))}});
 const link=f=>require('url').pathToFileURL(path.resolve(__dirname,f)).href;
 const old=process.argv.includes('old');
 await p.goto(link(old?path.join(out,'old.html'):'../碧潭全地形3D.html')+'?outflow='+(pool?pool:reach?'reach':exit?'exit':tip?'tip':leftarm?'leftarm':narrow?'narrow':shoal?'shoal':right?'right':'fixed'));
 await p.waitForFunction(()=>window.review?.scenery,null,{timeout:60000});
 const click=id=>p.evaluate(id=>document.getElementById(id).click(),id);
 await click('pauseFlow');
 await click('gateMark');
 const freeze=t=>p.evaluate(t=>{
   window.review.scenery.seek(t);
   document.getElementById('particleRate').dispatchEvent(new Event('input'));
 },t);
 const snap=async name=>{
    await p.waitForTimeout(250);
    await p.locator('#stage').screenshot({path:path.join(out,(old?'old_':'')+name+'.png')});
 };
 for(const k of [5,6]){
   await click('case'+k);
   for(const mode of (apronSweep?[38.3,37.55,37.5,37.45,36.8]:pool==='transfer'?[40,...(k===5?[37.8,37,36.9]:[39,38.2,38.1]),20,0]:sweep?['Up','Half','Down']:['Up','Down'])){
     const key=pool==='transfer'?k+'_'+mode:k+mode;
     if(pool==='transfer')await p.evaluate(([a,fine])=>{const e=document.getElementById('scrub');if(fine)e.step='any';e.value=String((40-a)*25);e.dispatchEvent(new Event('input'))},[mode,apronSweep]);
     else
     if(mode==='Half')await p.evaluate(()=>{const s=document.getElementById('scrub');s.value='500';s.dispatchEvent(new Event('input'))});
     else await click('pair'+mode);
     if(sweep&&pool!=='transfer')assert.equal(await p.evaluate(()=>window.review.TILT[0]),mode==='Half'?20:mode==='Up'?40:0);
     await freeze(24);await snap(key+'_0');
     if(old)continue;
     if(pool==='transfer'){
       if(apronSweep)assert(Math.abs((await p.evaluate(()=>window.review.TILT[0]))-mode)<.00001);
       console.log(key,await p.evaluate(()=>window.review.TILT[0]));
       if(apronSweep){await click('particles');await snap(key+'_off0');await click('particles')}
       await freeze(25);await snap(key+'_1');
       await click('particles');await snap(key+'_off');await click('particles');continue;
     }
     for(const [idx,seconds] of [[1,1],[2,4],[3,1],[4,4],[5,1]]){
       await p.evaluate(dt=>{window.review.scenery.advance(dt/16);document.getElementById('particleRate').dispatchEvent(new Event('input'))},pool==='seam'?seconds:pool?seconds*6:reach?seconds*3:seconds);
       await snap(key+'_'+idx);
     }
     await click('particles');await snap(key+'_off');await click('particles');
     assert.equal((await p.evaluate(()=>window.review.scenery.inspect())).time,pool==='seam'?35:pool?90:reach?57:35);
   }
 }
 await click('case6');await click('pairUp');await freeze(24);await click('gateMark');await snap('highlight');
 if(!right&&!shoal&&!narrow&&!leftarm&&!tip&&!exit&&!reach&&!pool){await p.locator('[data-down-view=gravel]').click();await snap('gravel')}
 assert(!errors.length);await b.close();console.log('passed')
})().catch(e=>{console.error(e);process.exit(1)})
