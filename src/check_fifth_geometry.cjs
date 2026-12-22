const assert=require('node:assert/strict');
const {sampleGrid,checkOutlets}=require('./downstream_geometry_lib.cjs');
const y0=52,y1=141,u0=193,u1=199,step=.25;
const {depthSampler,traceAt,ny,nu}=sampleGrid({y0,y1,u0,u1,step});

function measure(image,depth){
  const at=traceAt(image),x=(i,y)=>at(u0+i*step,y);
  let sharp={turn:-1},shallow={h:Infinity},dry=0,spacing=Infinity,mouth=0,bend=0;
  for(let i=0;i<nu;i++){
    const u=u0+i*step;
    assert(Math.abs(x(i,51)-u)<1e-5&&Math.abs(x(i,52)-u)<1e-5,'FG-5 chute moved at u='+u);
    for(let y=y0;y<=y1;y+=step){
      const X=x(i,y),h=depth(X,y);
      assert(Number.isFinite(h));
      if(h<=0)dry++;
      if(h<shallow.h)shallow={h,u,X,y};
      if(i>0)spacing=Math.min(spacing,X-x(i-1,y));
      if(Number.isInteger(y)){
        const incoming=Math.atan(X-x(i,y-1)),outgoing=Math.atan(x(i,y+1)-X);
        const turn=Math.abs(outgoing-incoming)*180/Math.PI;
        if(y===y0)mouth=Math.max(mouth,turn);
        if(y<=86)bend=Math.max(bend,turn);
        if(turn>sharp.turn)sharp={turn,u,X,y};
      }
    }
  }
  return {sharp,shallow,dry,spacing,mouth,bend};
}

// Invert the rendered lane coordinate, including the visible transfer
// band, at quarter-metre spacing along the guide walls and their outlet.
function checkGuide(image){
  // traceAt uses the same spacing in X and Y. Sample the exact band
  // boundaries and its centre as independent lanes instead.
  let gap=Infinity,peak=0,jump=0;
  for(const u of [193.8,194.65,195.5]){
    const at=sampleGrid({y0:1,y1:68,u0:u,u1:u,step:.25}).traceAt(image);
    for(let y=0;y<=52;y+=.25){
      const a=at(u,y);
      gap=Math.min(gap,a-193,199-a);
      assert(Math.abs(a-u)<.0001);
    }
    let prior=1.08;
    for(let y=1;y<=68;y++){
      const j=y*image.width+275;
      const dt=image.data[4*j+1]-image.data[4*(j-image.width)+1];
      const v=Math.hypot(1,at(u,y)-at(u,y-1))/dt;
      jump=Math.max(jump,Math.abs(v/prior-1)*100);prior=v;
      peak=Math.max(peak,Math.abs(Math.atan(at(u,y+1)-at(u,y))-Math.atan(at(u,y)-at(u,y-1)))*180/Math.PI);
    }
  }
  assert(gap>.799 && jump<6 && peak<9);
  return [gap.toFixed(3),jump.toFixed(3),peak.toFixed(3)];
}
const headers=['版本','平時','門況','角度_deg','流線數','水深取樣點數','乾灘點數','最淺水深_m','最淺_u_m','最淺_X_m','最淺_Y_m',
               '出口Y52最大轉角_deg','彎道Y52至86最大轉角_deg','最大逐格轉角_每1mY_deg','最急轉_u_m','最急轉_X_m','最急轉_Y_m','相鄰流線最小X間距_m'];
checkOutlets('fifth',headers,({label,k,progress,frame,geo,image,uniforms})=>{
  assert.equal(uniforms.sideFlow.value,1);
  const {sharp,shallow,dry,spacing,mouth,bend}=measure(image,depthSampler(geo));
  if(label==='修正後'){
    assert(sharp.turn<=9,'FG-5 turn exceeds 9 degrees at Y='+sharp.y);
    assert.equal(dry,0,'FG-5 crosses a dry bar');
    assert(spacing>0,'FG-5 streamlines cross');
  }
  if(process.argv.includes('right-turn'))console.log('Right chute [clearance, speed change, turn]',checkGuide(image));
  return [[label,k,progress?'全倒':'抬升',frame.angle,nu,ny*nu,dry,shallow.h.toFixed(4),shallow.u,shallow.X.toFixed(3),shallow.y,
           mouth.toFixed(3),bend.toFixed(3),sharp.turn.toFixed(3),sharp.u,sharp.X.toFixed(3),sharp.y,spacing.toFixed(4)]];
}).catch(e=>{console.error(e.message,e.stack?.split('\n')[1]?.slice(0,140));process.exitCode=1});
