// Render the local three.js scene to deterministic animation frames. No external page or network.
const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const {once}=require('node:events');
const pw=require(process.env.PW_PACKAGE||'C:/Users/user/AppData/Local/ms-playwright-go/1.57.0/package');
const ffmpeg=process.env.FFMPEG||'D:/AI/Install/ffmpeg-9.1-essentials_build/bin/ffmpeg.exe';
const root=path.join(__dirname,'..'), fps=24;
const shots=[{id:0,key:'report',n:72,title:'閘門抬升約 40°',sub:'總入流 18.00 m³/s'},
  {id:4,key:'report',n:72,title:'倒伏堰與消能池',sub:'抬升約 40°   /   FG-1'},
  {id:4,key:'report',n:72,title:'閘門全倒 0°',sub:'總入流 18.00 m³/s'},
  {id:6,key:'narrow',n:72,title:'右岸調節槽與魚道',sub:'規劃常水位   /   FG-5'},
  {id:0,key:'all',n:72,title:'全堰溢流示意',sub:'固定堰及五座閘門'}];
(async()=>{
 const br=await pw.chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 let proc;
 try{
  const p=await br.newPage({viewport:{width:1280,height:720}});
  await p.route("**/*",r=>r.abort());
  const src=fs.readFileSync(path.join(root,'碧潭堰_互動檢視.html'),'utf8');
  const test=src.replace('playing=true,waterOn','playing=false,waterOn')
    .replace('window.review={nodes:nodes.length', 'window.review={renderShot, nodes:nodes.length')
    .replace('const water=createWater(T,scene);','const water=createWater(T,scene);\n'+renderShot.toString())
    .replace('</style>','main,#workbench{display:block;height:100vh}#stage{height:100vh}aside,header,#stage>*:not(canvas),#cycle{display:none!important}</style>');
  await p.setContent(test);
  await p.waitForFunction(()=>window.review?.renderShot);
  const render=(shot,i,j)=>p.evaluate(([a,b,c])=>window.review.renderShot(a,b,c),[shot,i,j]);
  if(process.argv.includes('--proof')){
   for(let [j,shot] of shots.entries()){
    const bytes=await render(shot,0,j);
    fs.writeFileSync(path.join(root,'../tmp/water','shot'+j+'.jpg'),Buffer.from(bytes,'base64'));
   }
   return;
  }
  proc=spawn(ffmpeg,['-loglevel','error','-y','-f','mjpeg','-framerate',String(fps),'-i','pipe:0',
    '-an','-vcodec','libx264','-crf','17','-preset','veryfast','-pix_fmt','yuv420p','-movflags','+faststart',
    path.join(root,'Bitan_Water.mp4')],{stdio:['pipe','ignore','inherit'],windowsHide:true});
  const done=once(proc,'close');
  for(let [j,shot] of shots.entries()){
   for(let i=0;i<shot.n;i++){
    const bytes=await render(shot,i,j);
    if(!proc.stdin.write(Buffer.from(bytes,'base64'))) await once(proc.stdin,'drain');
   }
   console.log('Shot',j+1,'done',shot.n);
  }
  proc.stdin.end();const [exit]=await done;
  if(exit)throw new Error('FFmpeg exit '+exit);
 }finally{proc?.stdin.end();await br.close()}
})().catch(e=>{console.error(e.message.slice(0,540));process.exitCode=1});

function renderShot(shot,i,j){
  if(!i){
    // Existing storyboard uses case 4 and isolated structures.
    $('reportFlow').value='3';$('terrain').checked=false;
    $('scenario').value=shot.key;scenario(j===2?1:0);view(shot.id);labels=false;draw();
    if(!window.movieFrame){window.movieFrame=document.createElement('canvas');movieFrame.width=1280;movieFrame.height=720}
  }
  const out=window.movieFrame,c=out.getContext('2d'),u=i/(shot.n-1),ease=u*u*(3-2*u);
  const settings=[
    [[107,7,-23],2.84+.13*ease,.91-.12*ease,245-11*ease],
    [[64,10,-10],-2.79-.18*ease,.62+.10*ease,38-5*ease],
    [[64,10,-10],-2.97+.18*ease,.72-.10*ease,33+5*ease],
    [[204,8,-26],-1.84+.19*ease,1.03+.11*ease,64-4*ease],
    [[106,7,-25],3.17+.21*ease,.99-.18*ease,235+11*ease]
  ][j];
  const [at,az,alt,w]=settings;
  center.set(...at);cam.position.set(Math.sin(az)*Math.cos(alt),Math.sin(alt),Math.cos(az)*Math.cos(alt)).multiplyScalar(430).add(center);
  cam.lookAt(center);cam.left=-w/2;cam.right=w/2;cam.top=w*9/32;cam.bottom=-cam.top;
  cam.updateProjectionMatrix();water.time.value=i/24;
  ren.render(scene,cam);
  const sky=c.createLinearGradient(0,0,0,720);
  sky.addColorStop(0,'#e3efec');sky.addColorStop(.66,'#f6f9f6');sky.addColorStop(1,'#e2ecea');
  c.fillStyle=sky;c.fillRect(0,0,1280,720);c.drawImage(canvas,0,0);
  c.fillStyle='rgba(8,43,48,.92)';c.beginPath();c.roundRect(28,24,367,86,10);c.fill();
  c.fillStyle='#a6e0d6';c.font='bold 17px "Microsoft JhengHei"';c.fillText('碧潭堰   /   0'+(j+1)+'     '+shot.sub,46,54);
  c.fillStyle='white';c.font='bold 27px "Microsoft JhengHei"';c.fillText(shot.title,45,90);
  c.fillStyle='rgba(8,43,48,.90)';c.beginPath();c.roundRect(827,656,426,43,8);c.fill();
  c.fillStyle='#ffffff';c.font='bold 17px "Microsoft JhengHei"';c.fillText((j<3?'試算':'示意')+'水位 EL '+model.stage.toFixed(2)+' m   ｜   流向示意，未計算三維流場',845,683);
  return out.toDataURL('image/jpeg',.96).split(',')[1];
}
