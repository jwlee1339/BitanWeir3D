const fs=require('node:fs'), path=require('node:path'),assert=require('node:assert/strict');
const pw=(()=>{try{return require('playwright')}catch{
 return require(path.join(require('node:os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))
}})();
(async()=>{
 const out=path.resolve(__dirname,'../../tmp/release/motion/after/fine');
 fs.mkdirSync(out,{recursive:true});
 const b=await pw.chromium.launch({channel:'msedge',headless:true,args:['--use-angle=swiftshader']});
 const ctx=await b.newContext({viewport:{width:2950,height:900}});
 const p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>{console.log(e);errors.push(e.message)});
 p.on('console',m=>{if(m.type()==='error'||m.type()==='warning'){console.log(m.text().slice(0,1300));if(m.type()==='error')errors.push(m.text().slice(0,100))}});
 const link=f=>require('url').pathToFileURL(path.resolve(__dirname,f)).href;
 let file='../碧潭全地形3D.html';
 await p.goto(link(file)+'?outflow=joint');
 await p.waitForFunction(()=>window.review?.scenery,null,{timeout:160000});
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
   for(const a of [37.5]){
     await p.evaluate(a=>{const e=document.getElementById('scrub');e.step='any';e.value=String((40-a)*25);e.dispatchEvent(new Event('input'))},a);
     assert(Math.abs(await p.evaluate(()=>window.review.TILT[0])-a)<.0001);
     for(const pure of [false,true]){
       const key=k+'_'+a+(pure?'_pure':'');
       await p.evaluate(v=>window.review.scenery.isolate(v),pure);
       for(const i of [0,1]){
         await freeze(24+i*.12);await snap(key+'_'+i);
         if(pure!==true||i===1){await click('particles');await snap(key+(i?'_off':'_off0'));await click('particles')}
       }
     }
     console.log(k,a)
   }
 }
 assert(!errors.length);await b.close();console.log('passed')
})().catch(e=>{console.error(e);process.exit(1)})
