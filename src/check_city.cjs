// Browser QA for the actual offline viewer. Optional: node check_city.cjs open
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const pw=(()=>{try{return require('playwright')}catch{
 return require(path.join(require('node:os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))
}})();
(async()=>{
 const keep=process.argv.includes('open'),out=path.resolve(__dirname,'../../docs/city');
 fs.mkdirSync(out,{recursive:true});
 const b=await pw.chromium.launch({channel:'msedge',headless:!keep,args:['--start-maximized']});
 const p=await b.newPage({viewport:keep?null:{width:1520,height:900}});
 const errors=[];
 p.on('pageerror',e=>{console.log(e);errors.push(e.message)});
 p.on('console',m=>{if(m.type()==='error'){console.log(m.text().slice(0,500));errors.push(m.text().slice(0,100))}});
 await p.goto(require('url').pathToFileURL(path.resolve(__dirname,'../碧潭全地形3D.html')).href+'?city=bridges');
 await p.waitForFunction(()=>window.review,null,{timeout:15000});
 const click=id=>p.evaluate(id=>document.getElementById(id).click(),id);
 const nav=i=>p.evaluate(i=>document.querySelectorAll('#nav button')[i].click(),i);
 const shot=async name=>{await p.waitForTimeout(550);await p.screenshot({path:path.join(out,name+'.jpg'),quality:91})};
 await p.waitForTimeout(1000);
 assert.equal(await p.locator('#title').innerText(),'碧潭三橋');
 assert.equal(await p.locator('#tags .tag').count(),3);
 if(keep){console.log('ready');return}
 await shot('bridges');
 for(let i=0;i<3;i++){
   await p.locator('#bridgeViews button').nth(i).click();
   await shot(['beam','arches','suspension'][i]);
 }
 await nav(9);await shot('town');
 for(const id of ['streets','buildings','bridges','dykes','trees'])await click(id);
 assert(!await p.isVisible('#osmCredit'));
 for(const id of ['streets','buildings','bridges','dykes','trees'])await click(id);
 await click('cityOn');assert(!await p.isVisible('#osmCredit'));await click('cityOn');
 await nav(8);assert(!await p.isChecked('#cityOn'));
 for(const id of ['leftBefore','leftAfter','case5','case6'])await click(id);
 await nav(0);assert(await p.isChecked('#cityOn'));assert(await p.isVisible('#osmCredit'));
 await click('terrain');assert(await p.isDisabled('#bridges'));await click('terrain');
 await p.setViewportSize({width:390,height:844});await nav(10);await shot('mobile');
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert(!errors.length);
 await b.close();console.log('passed')
})().catch(e=>{console.error(e);process.exit(1)})
