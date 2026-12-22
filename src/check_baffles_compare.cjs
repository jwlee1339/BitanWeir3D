const fs=require('node:fs'), path=require('node:path'),assert=require('node:assert/strict');
const pw=(()=>{try{return require('playwright')}catch{
 return require(path.join(require('node:os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))
}})();
(async()=>{
 const side=process.argv.includes('baffles')?'baffles':process.argv.includes('teeth')?'teeth':process.argv.includes('combined')?'combined':process.argv.includes('chute')?'chute':process.argv.includes('basin')?'basin':process.argv.includes('apron')?'apron':process.argv.includes('left')?'left':'right';
 const keep=process.argv.includes('open'),out=path.resolve(__dirname,'../../tmp/downstream');
 fs.mkdirSync(out,{recursive:true});
 const b=await pw.chromium.launch({channel:'msedge',headless:!keep,args:['--start-maximized']});
 const ctx=await b.newContext({viewport:keep?null:{width:1580,height:900}});
 const p=await ctx.newPage(),errors=[];
 if(side==='baffles')p.setDefaultTimeout(150000);
 p.on('pageerror',e=>{console.log(e);errors.push(e.message)});
 p.on('console',m=>{if(m.type()==='error'||m.type()==='warning'){console.log(m.text().slice(0,1300));if(m.type()==='error')errors.push(m.text().slice(0,100))}});
 const link=f=>require('url').pathToFileURL(path.resolve(__dirname,f)).href;
 await p.goto(link('../../tmp/baffles/compare.html'));
 for(const i of [0,2,3,4,1]){
   await p.selectOption('#bay',{index:i});
   for(const checked of [true,false]){
     await p.setChecked('#pure',checked);
     await p.click('#step');
     await p.evaluate(()=>Promise.all([...document.images].map(im=>im.decode())));
     assert.equal(await p.locator('img').count(),4);
   }
 }
 assert(!errors.length);
 await p.bringToFront();
 await p.screenshot({path:path.join(out,'baffles-compare.jpg'),quality:92});
 console.log('Ready');
 if(!keep)await b.close();
})().catch(e=>{console.error(e);process.exit(1)})
