// Included inside the WebGL viewer, after the camera, mechanical and water updates.
const updateSection=createGateSection($('gateSection'));
const playSeconds=16;
let frame, running=false, hold=0;
function showComparison(index,active){
 const on=index===4||index===5;
 $('comparison').hidden=!on;
 $('caseFlag').hidden=!(on&&waterOn&&active&&preset===CHANNEL);
 if(!on)return;
 const put=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text};
 const current=index+1;
 $('lineLabel').hidden=!active||!waterOn||preset!==CHANNEL;
 if($('comparison').dataset.case!==String(current)){
   $('comparison').dataset.case=current;
   for(const k of [5,6]){
     const p=reach.caseProfile(k-1);
     $('case'+k).setAttribute('aria-pressed',String(k===current));
     put('toe'+k,p.apron.toFixed(2));
     for(const [id,rs,field] of [['near','5532',0],['far','5131',0],['vn','5532',1],['vf','5131',1]])
       put(id+k,p.station(rs)[field].toFixed(2));
   }
   put('caseNow','平時 '+current+'　'+REPORT_CASES[index][0].toFixed(2)+' m³/s');
   put('caseToe','護床末端 EL '+reach.outlet.apron.toFixed(2)+' m');
   put('otherText','平時 '+(11-current)+' 的下游水際線');
 }
 for(const k of [5,6])put('h'+k,loweringFrame(k-1,frame.progress).stage.toFixed(2));
}
function compareAtAngle(index){
 $('reportFlow').value=String(index);
 setProgress(frame.progress,false);
 last=0;
}
function displayFrame(){
 const {progress:p,start,end,drop,angle}=frame;
 const atStart=p===0,atEnd=p===1,between=!atStart&&!atEnd;
 $('pairUp').setAttribute('aria-pressed',String(atStart));
 $('pairDown').setAttribute('aria-pressed',String(atEnd));
 $('scrub').value=p*1000;
 $('percent').textContent=(p*100).toFixed(1)+'%';
 $('scrub').setAttribute('aria-valuetext',`${$('percent').textContent}，仰角 ${angle.toFixed(1)} 度，水位 ${stage.toFixed(2)} 公尺`);
 $('startEL').textContent='EL '+start.toFixed(2);
 $('endEL').textContent='EL '+end.toFixed(2);
 $('stamp').textContent=between?'線性內插':atStart?'表 3-4 · 抬升':'表 3-3 · 全倒';
 $('stamp').classList.toggle('estimated',between);
 $('liveStage').textContent=stage.toFixed(2);
 $('drop').textContent=drop.toFixed(2);
 $('liveAngle').textContent=angle.toFixed(1);
 const fixed=model.wet.some(n=>n.startsWith('FW'));
 const fish=model.strips.some(s=>s.name==='Fish.Flow');
 $('fixedState').textContent=fixed?'固定堰越流':'固定堰未越流';
 $('fishState').textContent=fish?'魚道進水':'魚道無入流';
 $('fixedState').classList.toggle('wet',fixed);
 $('fishState').classList.toggle('wet',fish);
 $('phase').textContent=atEnd?'全倒':atStart?'抬升':running?'放倒中':'已暫停';
 $('playText').textContent=running?'暫停倒伏':atEnd?'重新播放':atStart?'播放倒伏':'繼續倒伏';
 $('playIcon').setAttribute('d',running?'M3 2H7V14H3ZM9 2H13V14H9Z':'M3 1L15 8L3 15Z');
 updateSection(model,start);
}
function setProgress(progress,dynamic=true){
 frame=loweringFrame(Number($('reportFlow').value),progress);
 stage=frame.stage;
 $('head').value=stage;
 tilt(frame.angles,dynamic);
}
function stopGate(){
 running=false;
 hold=0;
}
function manual(){
 stopGate();
 $('scenario').value='manual';
}
function scenario(progress=0){
 stopGate();
 waterOn=true;controls();
 if($('scenario').value==='report')setProgress(progress,false);
 else {
   const info=FLOW_CASES[$('scenario').value];
   stage=info.stage;$('head').value=stage;
   tilt(info.angles);
 }
 fit();
}
function stepGate(dt){
 if(hold>0){
   hold=Math.max(0,hold-dt);
   if(hold===0&&frame.progress===1){
     if(!$('loop').checked){stopGate();displayFrame();return}
     const idx=Number($('reportFlow').value);
     if($('alternate').checked&&(idx===4||idx===5))$('reportFlow').value=String(9-idx);
     setProgress(0);hold=1.6;
   }
   return;
 }
 const p=Math.min(1,frame.progress+dt*Number($('rate').value)/playSeconds);
 if(p===1){
   if($('loop').checked)hold=1.6;
   else stopGate();
 }
 setProgress(p);
}
$('playGate').onclick=()=>{
 if(running)stopGate();
 else {
   running=true;
   if(frame.progress===1)setProgress(0);
   last=0;
 }
 displayFrame();
};
$('scrub').oninput=e=>{
 stopGate();
 setProgress(Number(e.target.value)/1000);
};
$('rewind').onclick=()=>scenario(0);
$('scenario').onchange=()=>scenario();
$('backToReport').onclick=()=>{$('scenario').value='report';scenario()};
REPORT_CASES.forEach(([q],i)=>$('reportFlow').add(new Option('平時 '+(i+1)+'　入流 '+q.toFixed(2)+' m³/s',i)));
$('reportFlow').value='4';
$('loop').checked=true;
$('loop').onchange=()=>{$('alternate').disabled=!$('loop').checked};
$('otherLine').onchange=()=>{syncVisibility();request()};
for(const k of [5,6])$('case'+k).onclick=()=>compareAtAngle(k-1);
$('reportFlow').onchange=()=>{
 const i=Number($('reportFlow').value);
 if((i===4||i===5)&&waterOn&&[104.7,91.58].includes(frame.q))compareAtAngle(i);
 else scenario(frame.progress);
};
$('pairDown').onclick=()=>scenario(1);
$('pairUp').onclick=()=>scenario(0);
$('head').oninput=e=>{manual();stage=Number(e.target.value);refreshWater()};
$('waterToggle').onclick=()=>{stopGate();waterOn=!waterOn;controls();refreshWater();fit()};
$('pauseFlow').onclick=()=>{playing=!playing;controls()};
document.addEventListener('visibilitychange',()=>{last=0});
function tick(now){
 if(waterOn&&(playing||running)&&!document.hidden){
   if(!last)last=now;
   if(now-last>=31){
     const dt=Math.min(.25,(now-last)/1000);
     last=now;
     if(playing)water.time.value+=dt;
     const moving=running&&hold===0;
     if(running)stepGate(dt);
     if(playing&&!moving&&!dirty)ren.render(scene,cam);
   }
 }
 requestAnimationFrame(tick);
}
