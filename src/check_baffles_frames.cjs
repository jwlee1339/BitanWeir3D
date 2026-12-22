const fs=require('node:fs'), path=require('node:path'),assert=require('node:assert/strict');
const pw=(()=>{try{return require('playwright')}catch{
 return require(path.join(require('node:os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))
}})();
(async()=>{
 const fine=process.argv.includes('fine');
 const wide=process.argv.includes('wide'),keep=false,diagnose=process.argv.includes('diagnose');
 const out=path.resolve(__dirname,'../../tmp/baffles',diagnose?'layers':process.argv.includes('before')?'before':'after',fine?'fine':wide?'wide':'detail');
 fs.mkdirSync(out,{recursive:true});
 const b=await pw.chromium.launch({channel:'msedge',headless:!keep,args:['--start-maximized']});
 const ctx=await b.newContext({viewport:keep?null:fine?{width:4444,height:900}:{width:1580,height:900}});
 const p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>{console.log(e);errors.push(e.message)});
 p.on('console',m=>{if(m.type()==='error'||m.type()==='warning'){console.log(m.text().slice(0,1300));if(m.type()==='error')errors.push(m.text().slice(0,100))}});
 const link=f=>require('url').pathToFileURL(path.resolve(__dirname,f)).href;
 let file='../碧潭全地形3D.html';
 if(fine&&(diagnose||process.argv.includes('before')))file='../../tmp/baffles/base.html';
 if(diagnose){
   // Only the temporary QA copy can remove individual surface layers.
   const src=fs.readFileSync(path.resolve(__dirname,file),'utf8')
     .replace('if(sceneryOn>.5)col=reservoir','if(isolateInk== -1.)white=0.; if(sceneryOn>.5)col=reservoir')
     .replace('if(isolateInk>.5){','if(isolateInk== -2.)col=mix(vec3(.024,.16,.20),vec3(.855,.944,.931)+.14*(fines-.5),white); if(isolateInk>.5){');
   assert(src.includes('isolateInk== -2.'));
   file='../../tmp/baffles/diagnose.html';fs.writeFileSync(path.resolve(__dirname,file),src);
 }
 await p.goto(link(file)+'?outflow='+(wide?'combined':'baffles'));
 await p.waitForFunction(()=>window.review?.scenery,null,{timeout:60000});
 const click=id=>p.evaluate(id=>document.getElementById(id).click(),id);
 await click('pauseFlow');
 await click('gateMark');
 const freeze=t=>p.evaluate(t=>{
   window.review.scenery.seek(t);
   document.getElementById('particleRate').dispatchEvent(new Event('input'));
 },t);
 const snap=async name=>{
    await p.waitForTimeout(110);
    await p.locator('#stage').screenshot({path:path.join(out,name+'.png')});
 };
 for(const k of [5,6]){
   await click('case'+k);
   for(const a of (diagnose||fine?[37.5]:[37.5,37.45,37.55])){
     await p.evaluate(a=>{const e=document.getElementById('scrub');e.step='any';e.value=String((40-a)*25);e.dispatchEvent(new Event('input'))},a);
     assert(Math.abs(await p.evaluate(()=>window.review.TILT[0])-a)<.0001);
     for(const pure of (diagnose?[-1,-2]:[false,true])){
       const key=k+'_'+a+(diagnose?(pure===-1?'_ripple':'_foam'):pure?'_pure':'');
       await p.evaluate(v=>window.review.scenery.isolate(v),pure);
       for(const i of [0,1]){
         await freeze(24+i*(fine?.08:wide?1:.25));await snap(key+'_'+i);
         if(pure!==true||i===1){await click('particles');await snap(key+(i?'_off':'_off0'));await click('particles')}
       }
     }
     console.log(k,a)
   }
 }
 assert(!errors.length);await b.close();console.log('passed')
})().catch(e=>{console.error(e);process.exit(1)})
