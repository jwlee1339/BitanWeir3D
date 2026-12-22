const fs=require('node:fs'), path=require('node:path'),assert=require('node:assert/strict');
const pw=(()=>{try{return require('playwright')}catch{
 return require(path.join(require('node:os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))
}})();
(async()=>{
 const name=process.argv[2]||'after',before=name==='before';
 const out=path.resolve(__dirname,'../../tmp/release'),src=before?path.join(out,'before.html'):path.resolve(__dirname,'../碧潭全地形3D.html');
 fs.mkdirSync(out,{recursive:true});
 const html=fs.readFileSync(src,'utf8');
 const script=html.replace('window.review={scenery,nodes:', 'window.perftest={ren,scene,cam,step:()=>{water.time.value+=.016;scenery.advance(.016);RENDER},setProgress,setDownstreamView,draw};window.review={scenery,nodes:'.replace('RENDER',!before&&html.includes('function paintFlow(')?'paintFlow()':'ren.render(scene,cam)'));
 const test=path.join(out,name+'-test.html');fs.writeFileSync(test,script);
 const b=await pw.chromium.launch({channel:'msedge',headless:true,args:['--use-angle=swiftshader','--disable-backgrounding-occluded-windows']});
 try{
 const p=await b.newPage({viewport:{width:1440,height:850}}),errors=[];
 p.setDefaultTimeout(180000);
 p.on('pageerror',e=>{console.log(e);errors.push(e.message)});
 p.on('console',m=>{if(m.type()==='error'){console.log(m.text().slice(0,180));errors.push(m.text().slice(0,100))}});
 const start=Date.now();
 await p.goto(require('url').pathToFileURL(test).href+'?outflow=corridor&flow=5&angle=40');
 await p.waitForFunction(()=>window.perftest);
 await p.evaluate(()=>{if(document.getElementById('pauseFlow').textContent.includes('暫停'))document.getElementById('pauseFlow').click()});
 const settle=()=>p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>{const gl=perftest.ren.getContext();gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));ok()}))));
 await settle();
 const result={loadMs:Date.now()-start,views:{}}; console.log('loaded',result.loadMs);
 const snap=async key=>p.locator('#stage').screenshot({path:path.join(out,name+'-'+key+'.jpg'),quality:94});
 for(const view of ['corridor','joint']){
  await p.evaluate(view=>perftest.setDownstreamView(view),view);await settle();
  const bench=await p.evaluate(()=>{
   const {ren,scene,step,setProgress}=perftest,gl=ren.getContext(),px=new Uint8Array(4);
   const timed=f=>{const t=performance.now();f();const submit=performance.now()-t;gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);return [Math.round(performance.now()-t),Math.round(submit),ren.info.render.calls,ren.info.render.triangles]};
   const objects=[];scene.traverseVisible(o=>{if(o.geometry)objects.push([o.name,o.geometry.index?.count||o.geometry.attributes.position.count,o.material.transparent])});
   step();gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);
   const flow=Array.from({length:5},()=>timed(step));
   const gates=[.2,.35,.5].map(x=>timed(()=>setProgress(x)));
   return {flow,gates,size:[gl.drawingBufferWidth,gl.drawingBufferHeight],objects:objects.length,largest:objects.sort((a,b)=>b[1]-a[1]).slice(0,12),glError:gl.getError()};
  });
  console.log(view,JSON.stringify(bench));result.views[view]=bench;await snap(view);
  fs.writeFileSync(path.join(out,name+'.json'),JSON.stringify(result,null,2));
 }
 assert(!errors.length);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)})
