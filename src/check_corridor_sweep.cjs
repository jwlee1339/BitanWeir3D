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
 await p.goto(link('../../docs/downstream/corridor.html'));
 await p.waitForFunction(()=>document.querySelector('#map').textContent.includes('六格已套疊'),null,{timeout:100000});
 const frames=p.frames().filter(f=>f!==p.mainFrame());
 assert.equal(frames.length,6);
 const info=()=>Promise.all(frames.map(f=>f.evaluate(()=>[window.review.TILT[0],window.review.model.stage,window.review.model.wet.length,window.review.scenery.inspect().time])));
 const snap=async name=>{await p.waitForTimeout(650);await p.screenshot({path:path.join(out,'corridor-'+name+'.jpg'),quality:94})};
 const angle=async a=>{
  await p.locator('#angle').evaluate((e,a)=>{e.value=400-10*a;e.dispatchEvent(new Event('input'))},a);
  await p.waitForTimeout(400);
  const result=await info();
  for(let i=0;i<6;i++){
   const actual=i%3===0?40:i%3===1?a:0,h=(i<3?11.93:11.88)+actual*.0425;
   assert(Math.abs(result[i][0]-actual)<.001,JSON.stringify(result));
   assert(Math.abs(result[i][1]-h)<.0001);
   assert.equal(result[i][2],h>13.5?9:5);
  }
 };
 await snap('six');await p.click('[data-bank=upper]');await snap('upper');console.log(await info());
 await p.click('[data-bank=both]');await snap('seam');await p.click('[data-bank=join]');await snap('join');
 await p.click('[data-bank=piers]');await snap('shoal');await p.click('[data-bank=exit]');await snap('exit');
 await p.click('[data-bank=both]');await p.click('#sweep');await p.waitForTimeout(1500);await p.click('#sweep');
 const mid=await info();assert(mid[1][0]<40&&mid[1][0]>0&&mid[4][0]===mid[1][0]);console.log('Playback',mid[1]);
 for(const a of [38.2,38,37,36.8,20,10,0])await angle(a);
 await p.click('[data-bank=wide]');await angle(20);
 await p.click('#half');await p.click('[data-bank=wide]');await p.bringToFront();await snap('final');
 console.log(await info(),await p.locator('#map').innerText());
 assert(!errors.length);if(!keep)await b.close();console.log('Ready');
})().catch(e=>{console.error(e);process.exit(1)})
