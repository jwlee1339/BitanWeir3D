// SI geometry, local +Y downstream. These are illustrative surfaces, not discharge estimates.
// Tables 3-2 to 3-4, section 24.2 in the Aug 2022 technical report.
// Columns: total inflow (m³/s), headwater EL at 0°, headwater EL at ~40°.
const REPORT_CASES=[
  [2.15,11.52,12.97],[2.50,11.53,12.98],[3.56,11.53,13.01],
  [18.00,11.60,13.15],[104.70,11.93,13.63],[91.58,11.88,13.58]
];
function pairedCase(index,raised) {
  const [q,h0,h40]=REPORT_CASES[index];
  return {q,stage:raised?h40:h0,angles:Array(5).fill(raised?40:0)};
}
// Appendix 2-2, first starting configuration. The two steady-state water levels
// are the only reported samples. Progress is a display coordinate, not event time.
function loweringFrame(index, progress) {
  if(!Number.isInteger(index)||!REPORT_CASES[index]||!Number.isFinite(progress)||progress<0||progress>1)
    throw RangeError('Invalid report case or lowering progress');
  const [q,end,start]=REPORT_CASES[index];
  const angle=+(40*(1-progress)).toFixed(6);
  const stage=+(start+(end-start)*progress).toFixed(8);
  return {q,start,end,stage,angle,angles:Array(5).fill(angle),drop:+(start-stage).toFixed(8),progress};
}
const FLOW_CASES = {
  report:pairedCase(3,true),
  all:{stage:13.78, angles:[0,0,0,0,0]},
  narrow:{stage:13.40, angles:[60,60,60,60,50]},
  design:{stage:13.50, angles:[60,60,60,60,60]},
  still:{stage:12.50, angles:[60,60,60,60,60]},
  lower:{stage:12.00, angles:[60,60,60,60,60]}
};
const FLOW_BAYS = [['FW-1',2,27],['FW-2',29,52],['FG-1',54,74],['FG-2',76,96],['FG-3',98,118],['FG-4',120,140],['FW-3',142,165],['FW-4',167,191],['FG-5',193,199]];
function gateControl(degrees) {
  const t=degrees*Math.PI/180, length=(13.5-11.22-.107*.5)/Math.sin(Math.PI/3);
  return {y:3.515 + length*Math.cos(t) - .107*Math.sin(t),
          el:Math.max(11.50,11.22+length*Math.sin(t)+.107*Math.cos(t))};
}
function waterGeometry(stage,angles) {
  if(!Number.isFinite(stage)||stage<11.5||stage>13.78||angles.length!==5||
     !angles.every(n=>Number.isFinite(n)&&n>=0&&n<=60))throw RangeError('Outside illustrative envelope');
  const strips=[], wet=[];
  const strip=(name,rows,options={})=>strips.push({name,rows,options});
  const row=(a,b,y,z,f=0)=>[a,y,b,y,z,f];
  const plane=(a,b,profile)=>profile.map(([y,z,f])=>row(a,b,y,z,f));
  const reaches=FLOW_BAYS.map(([name,a,b])=>{
    const id=name.startsWith('FG')?+name.slice(-1):0;
    const {y,el}=id?gateControl(angles[id-1]):{y:1.51,el:13.50};
    const head=Math.max(0,stage-el);
    const active=head>1e-6;
    if(active)wet.push(name);
    return {name,a,b,id,y,el,head,active};
  });
  // Upstream boundary coincides with all approach sections and the fishway inlet.
  const moving=wet.length>0||stage>12.50;
  strip('Pool',plane(0,209,[[-18,stage],[-8,stage],[0,stage]]),
    {speed:moving?.48:0,depth:.98,alpha:.93,part:'pool',offset:-18});
  // Close the cut edges of the displayed upstream reach. No surveyed terrain is inferred.
  strip('Pool.Cut',plane(0,209,[[-18,stage],[-18,9.5]]),{speed:0,alpha:.73,depth:1,part:'pool',edge:true});
  for(const x of [0,209])strip('Pool.Bank'+x,[[x,-18,x,0,stage,0],[x,-18,x,0,9.5,0]],
    {speed:0,alpha:.73,depth:1,part:'pool',edge:true});
  // Short caps fill around the upstream half-round pier noses. The solid piers occlude the interior.
  for(const x of [1,28,53,75,97,119,141,166,192,200]) {
    for (const sign of [-1,1]) {
      const r=[];
      for(let j=0;j<10;j++) {
        const u=Math.PI*j/20,dx=Math.sin(u), y=1-Math.cos(u);
        r.push(row(x+sign*(dx-.006),x+sign,y,stage));
      }
      r.push(row(x+sign*.999,x+sign,1,stage));
      strip('Pool.Nose'+x+'.'+sign,r,{speed:.28,depth:.98,alpha:.93,part:'pool'});
    }
  }
  for (const [i,bay] of reaches.entries()) {
    const {name,a,b,id,y,el,head,active}=bay, narrow=id===5;
    const part=id?'spill':'fixed', opt={part,depth:.79,alpha:.89,speed:active?.94:0};
    const x0=a, x1=b;
    if(!active) {
      let contact;
      if(id) {
        const t=angles[id-1]*Math.PI/180;
        contact=stage<=11.500001?3:Math.min(y,3.515+((stage-11.22)*Math.cos(t)-.107)/Math.sin(t));
      }else {
        const h=Math.max(0,(stage-11.78)/1.72);
        contact=1.51*(1-Math.sqrt(Math.max(0,1-h*h)));
      }
      if(contact>1e-5)strip(name+'.Approach',plane(x0,x1,[[0,stage],[contact,stage]]),opt);
      if(!narrow)strip(name+'.Still',plane(a,b,[[id?10.92:11.16,8.96],[18.47,8.96]]),
        {part,depth:.53,alpha:.75,speed:0});
      continue;
    }
    const strength=Math.min(1,Math.sqrt(head/.44));
    const skin=Math.min(.63*head,.56);
    const H=el+skin, crestFoam=.10*strength;
    const p=[[0,stage,0],[y*.45,stage-(stage-H)*.06,.006],[y*.76,stage-(stage-H)*.34,.025],[y,H,crestFoam]];
    const lip=9.20+Math.min(.33,.46*head), base=10.19623;
    const f=(.62+.38*strength)*Math.min(1,Math.sqrt(head/.14));
    if(id) {
      // A free nappe leaves the rotated plate. Terminate the parabola on the apron or chute.
      const drift=.21+Math.min(1.16,head*.76);
      const length=Math.min(9.52-y,Math.sqrt(Math.max(0,H-base-.12))*Math.sqrt(drift)*1.93+.70);
      const landing=y+length;
      const bed=d=>d<8.4?base:base-.5*(d-8.4);
      const end=bed(landing)+.10+.22*strength;
      for(let j=1;j<=14;j++) {
        const t=j/14,u=y+t*length;
        p.push([u,Math.max(bed(u)+.08,H-(H-end)*t*t),f*(.14+.81*Math.pow(t,.76))]);
      }
      if(landing<8.4-.01)p.push([8.4,base+.10+.22*strength,.82*f]);
      p.push([10.02,bed(10.02)+.19+.24*strength,.74*f]);
    }else{
      // D-102 / D-104 crest → R2.15 transition → 1V:2H spill face.
      const R=2.15,t=Math.atan(.5), face=u=>13.5+.5*R*Math.tan(t/2)-.5*(u-1.51);
      for(let j=1;j<=8;j++){
        const r=t*j/8;
        p.push([1.51+R*Math.sin(r),13.50-R*(1-Math.cos(r))+skin*(1-j*.035),.15*f]);
      }
      for (const u of [3.8,6.2,8.5,10.02])p.push([u,face(u)+skin*.64+.028,(.14+.23*(u-3.8)/6)*f]);
    }
    // Downstream water surface stays below the chute teeth unless they are overtopped.
    if (narrow) {
      p.push([10.55,9.54+.25*strength,.78*f],[11.7,9.12+.24*strength,.93*f],[13.2,8.64+.29*strength,.84*f],
        [14,8.63+.24*strength,.94*f],[17,8.52+.22*strength,.52*f],[20,8.43+.22*strength,.28*f],
        [41,6.88+.22*strength,.11*f],[51.96,6.82+.23*strength,.16*f],[52.5,6.50,.75*f],[54,5.72,.86*f],[60,5.35,.27*f],[66,5.28,.03]);
    }else{
      const toe=9.14+.33*strength;
      p.push([10.54,9.55+.21*strength,.66*f],[11.9,toe,.74*f],[13.5,toe-.08,.91*f],
        [14.55,lip+.11,.97*f],[16.4,lip+.10,.63*f],[18.4,lip+.04,.34*f],[19.4,lip,.23*f],[20,lip,.24*f]);
    }
    const speed=2.25+strength*1.6;
    strip(name+'.Flow',plane(a,b,p),{part,depth:.42,alpha:.81,speed,crest:y,id,head,
       teeth:narrow?2:id?7:8,breakers:narrow?3:id?11:0});
    if(narrow)continue;
    const offset=p.reduce((sum,[v,e],i)=>i?sum+Math.hypot(v-p[i-1][0],e-p[i-1][1]):0,0);
    // Follow the block tops in D-117, joining only adjoining active flow paths.
    const l=reaches[i-1]?.active?1:0,r=i<7&&reaches[i+1]?.active?1:0;
    const out=[row(a,b,20,lip,.24*f)], lo=a-l,hi=b+r;
    const d=.067+.163*strength;
    out.push(row(a-l*.32,b+r*.32,20.42,lip-.30,.45*f),row(lo,hi,20.96,8.19+d,.85*f),
             row(lo,hi,21.42,7.2+d,1*f),row(lo,hi,22.36,7.2+d,.73*f));
    if(id) {
      for (const [j,z] of [7,6.8,6.6,6.4,6.2,6,5.8,6].entries()){
        const u=24.6+j*3.8,prev=j===7?5.8:z+.2;
        out.push(row(lo,hi,u-.80,prev+d,.14*f),row(lo,hi,u-.30,(prev+z)/2+d,.27*f),
                 row(lo,hi,u,z+d,.44*f),row(lo,hi,u+.82,z+d,.21*f));
      }
      out.push(row(lo,hi,54.94,6+d,.10*f),row(lo,hi,56,5.66,.61*f),row(lo,hi,59,5.41,.35*f));
    }else{
      out.push(row(lo,hi,26,7.12+d,.46*f),row(lo,hi,31.46,6.98+d,.39*f),
               row(lo,hi,33,6.52,.63*f),row(lo,hi,45.4,6.07,.13*f),
               row(lo,hi,55,5.75,.06*f),row(lo,hi,59,5.41,.15*f));
    }
    out.push(row(lo,hi,66,5.32,.032));
    strip(name+'.Out',out,{part:'bed',depth:.25,alpha:.64,speed,offset,apron:true});
  }
  addFishWater(strip,stage);
  return {stage,angles:[...angles],wet,strips};
}
