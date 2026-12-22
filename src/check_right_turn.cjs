const fs=require('node:fs'), path=require('node:path'),assert=require('node:assert/strict');
const pw=(()=>{try{return require('playwright')}catch{
 return require(path.join(require('node:os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))
}})();
(async()=>{
 const side=process.argv.includes('joint')?'joint':process.argv.includes('baffles')?'baffles':process.argv.includes('teeth')?'teeth':process.argv.includes('combined')?'combined':process.argv.includes('chute')?'chute':process.argv.includes('basin')?'basin':process.argv.includes('apron')?'apron':process.argv.includes('left')?'left':'right';
 const closeUp=side==='joint'||side==='baffles',pair=closeUp&&!process.argv.includes('six');
 const keep=process.argv.includes('open'),out=path.resolve(__dirname,'../../tmp/downstream');
 fs.mkdirSync(out,{recursive:true});
 const b=await pw.chromium.launch({channel:'msedge',headless:!keep,args:['--start-maximized',...(closeUp?['--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding','--use-angle=swiftshader']:[])]});
 const ctx=await b.newContext({viewport:keep?null:{width:1580,height:900}});
 const p=await ctx.newPage(),errors=[];
 if(closeUp)p.setDefaultTimeout(150000);
 p.on('pageerror',e=>{console.log(e);errors.push(e.message)});
 p.on('console',m=>{if(m.type()==='error'||m.type()==='warning'){console.log(m.text().slice(0,1300));if(m.type()==='error')errors.push(m.text().slice(0,100))}});
 const link=f=>require('url').pathToFileURL(path.resolve(__dirname,f)).href;
 await p.goto(link('../../docs/downstream/transfer.html')+'?'+side+(closeUp&&!pair?'&six':''));
 await p.waitForFunction(label=>document.querySelector('#map').textContent.includes(label),side==='joint'?'影像已關閉':pair?'雙格已套疊':'六格已套疊',{timeout:closeUp?220000:100000});
 const frames=p.frames().filter(f=>f!==p.mainFrame());
 assert.equal(frames.length,pair?2:6);
 const info=()=>Promise.all(frames.map(f=>f.evaluate(()=>[window.review.TILT[0],window.review.model.stage,window.review.model.wet.length,window.review.scenery.inspect().time])));
 const snap=async name=>{await p.waitForTimeout(650);await p.screenshot({path:path.join(out,side+'-turn-'+name+'.jpg'),quality:94})};
 const angle=async a=>{
  await p.locator('#angle').evaluate((e,a)=>{e.value=Math.round((40-a)*100);e.dispatchEvent(new Event('input'))},a);
  if(closeUp)await Promise.all((pair?[0,1]:[1,4]).map(i=>frames[i].waitForFunction(a=>Math.abs(window.review.TILT[0]-a)<.001,a)));
  else await p.waitForTimeout(400);
  const result=await info();
  for(let i=0;i<frames.length;i++){
   const actual=pair?a:i%3===0?38.3:i%3===1?a:36.8,h=(i<frames.length/2?11.93:11.88)+actual*.0425;
   assert(Math.abs(result[i][0]-actual)<.001,JSON.stringify(result));
   assert(Math.abs(result[i][1]-h)<.0001);
   assert.equal(result[i][2],h>13.5?9:5);
  }
 };
 await snap(pair?'pair':'six');console.log(await info());
 await p.bringToFront();await p.locator('#near').evaluate(e=>e.click());
 console.log('slow start',await p.locator('#angleOut').textContent());
 for(const a of (closeUp?[37.55,37.5,37.45,37.4]:[38.2,37.5,36.9,36])){
   await p.waitForFunction(a=>parseFloat(document.querySelector('#angleOut').textContent)<=a,a,{timeout:closeUp?240000:65000});
   console.log('Slow playback',a,await info());await snap('slow'+a);
 }
 for(const a of (side==='joint'?[37.45,37.55,37.5]:[38.12,38.11,37.55,37.5,37.45,36.95,36.94,36]))await angle(a);
 await p.click('#half');
 if(closeUp||side==='teeth'||side==='combined'||side==='chute'){
   assert(await p.isChecked('#isolate'));await snap('pure');
   await p.uncheck('#isolate');await snap('photo');
   if(closeUp){
     for(let i=1;i<=4;i++){
       await p.click('[data-bank='+(side==='joint'?'join':'gap')+i+']');await snap('gap'+i);
       await p.check('#isolate');await snap('gap'+i+'-pure');await p.uncheck('#isolate');
     }
     await p.click('[data-bank='+side+']');
   }
   await p.check('#trace');await snap('guide');await p.uncheck('#trace');await p.check('#isolate');
 }
 if(side==='basin'){
   await p.check('#isolate');await snap('pure');await p.uncheck('#isolate');
   await p.check('#trace');await snap('guide');await p.uncheck('#trace');
 }
 await p.bringToFront();await snap('final');
 console.log(await info(),await p.locator('#map').innerText());
 assert(!errors.length);if(!keep)await b.close();console.log('Ready');
})().catch(e=>{console.error(e);process.exit(1)})
