const fs=require('node:fs'), path=require('node:path'),assert=require('node:assert/strict');
const pw=(()=>{try{return require('playwright')}catch{
 return require(path.join(require('node:os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))
}})();
(async()=>{
 const root=path.resolve(__dirname,'../..'),out=path.join(root,'docs/downstream/acceptance');
 fs.mkdirSync(out,{recursive:true});
 const b=await pw.chromium.launch({channel:'msedge',headless:true,args:['--use-angle=swiftshader']});
 try{
 const p=await b.newPage({viewport:{width:1440,height:850}}),errors=[];
 p.setDefaultTimeout(100000);
 p.on('pageerror',e=>{console.log(e);errors.push(e.message)});
 p.on('console',m=>{if(m.type()==='error'){console.log(m.text().slice(0,190));errors.push(m.text().slice(0,100))}});
 const url=require('url').pathToFileURL(path.join(root,'Bitan3D/碧潭全地形3D.html')).href;
 const release=require('url').pathToFileURL(path.join(root,'docs/downstream/release.html')).href;
 await p.goto(release);
 for(let i=0;i<7;i++){
   await p.locator('nav button').nth(i).click();
   await p.waitForFunction(i=>document.querySelectorAll('nav button')[i].getAttribute('aria-pressed')==='true',i);
   await p.evaluate(()=>Promise.all([...document.images].map(im=>im.decode())));
   assert.equal(await p.locator('.shot').count(),6);
 }
 await p.locator('nav button').first().click();
 await p.waitForFunction(()=>document.querySelector('.shot').href.includes('outflow=corridor'));
 await p.screenshot({path:path.join(out,'overview.jpg'),fullPage:true,quality:92});
 await p.locator('.shot').nth(4).click();
 await p.waitForFunction(()=>window.review?.scenery);
 const click=id=>p.evaluate(id=>document.getElementById(id).click(),id);
 const check=await p.evaluate(()=>[window.review.TILT[0],window.review.model.stage]);
 assert.deepEqual(check,[20,12.73]);
 const sample=()=>p.evaluate(()=>new Promise(resolve=>{
    let t=performance.now(),prev=window.review.scenery.inspect().time,n=0;
    function count(now){
      const a=window.review.scenery.inspect().time;
      if(a>prev)n++;prev=a;
      if(now-t<3600)requestAnimationFrame(count);
      else resolve({frames:n,ms:Math.round(now-t),fps:+(1000*n/(now-t)).toFixed(1)});
    }requestAnimationFrame(count)
 }));
 await p.waitForTimeout(1250);
 const rate=await sample();
 assert(rate.frames>1);
 await click('pairUp');await click('loop');
 await p.selectOption('#rate','2');
 await click('playGate');
 await p.waitForFunction(()=>window.review.TILT[0]===0,null,{timeout:130000});
 assert.equal(await p.evaluate(()=>window.review.model.stage),11.88);
 await click('pauseFlow');await click('pairHalf');
 await p.evaluate(()=>window.review.scenery.seek(24));
 await p.waitForTimeout(600);
 await p.screenshot({path:path.join(out,'viewer.jpg'),quality:92});
 await p.goto(url);
 await p.waitForFunction(()=>window.review?.scenery);
 await p.waitForFunction(()=>window.review.TILT[0]<40,null,{timeout:90000});
 await click('playGate');await click('pairHalf');
 await p.waitForTimeout(800);
 await p.screenshot({path:path.join(out,'default.jpg'),quality:91});
 assert(!errors.length);
 console.log('PASS links, default and gate cycle',rate);
 fs.writeFileSync(path.join(out,'play.json'),JSON.stringify(rate,null,2));
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)})
