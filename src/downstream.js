// Display coordinates in metres. X increases to the right bank, Y downstream.
// Each column labels a streamline by its X at the crest. The final channels
// blend into the measured-mesh wet width. The offsets below are inferred from
// the two water surfaces and their depth ridges, not a solution of the 2D SWE.
function tailChart(T,depth,cols,rows,outlet){
 const smooth=(a,b,t)=>{const u=Math.max(0,Math.min(1,(t-a)/(b-a)));return u*u*(3-2*u)};
 const lerp=(a,b,t)=>a+(b-a)*t;
 const origin=400;
 const lanes=[0,27,53,64,86,108,130,141,165,191,201,221,242];
 // FG-5 must remain inside its own chute up to Y=52. The deepest part
 // of this side arm turns left sharply before the shoal at X=160–170.
 const control=[
   [32,lanes],
   [40,[37,43,54,64,86,108,130,141,162,191,201,221,242]],
   [52,[43,48,56,65,86,108,129,141,162,191,201,221,242]],
   [56,[43,48,56,65,86,108,128,140,160,188,202,213,230]],
   [61,[43,48,57,66,86,107,127,138,155,180,199,210,224]],
   [66,[45,49,58,67,86,106,125,135,151,167,192,206,216]],
   [71,[47,52,60,68,86,104,122,131,145,157,183,198,210]],
   [76,[50,54,62,69,86,102,119,127,139,147,168,185,194]],
   [81,[51,55,64,70,85,100,116,123,133,137,157,175,185]],
   [90,[53,57,65,71,84,97,110,115,120,123,144,160,173]],
   [102,[57,60,67,72,83,94,103,107,111,114,121,152,163]],
   [119,[62,65,70,74,82,90,97,100,103,105,111,145,157]],
   [144,[64,67,72,76,82,89,96,99,102,104,110,144,155]]
 ];
 const W=cols,H=rows,table=new Float32Array(W*H*4);
 const wetX=new Float32Array(W*H),maxDepth=new Float32Array(H);
 const path=new Float32Array(H*W);
 // Depth-weighted transverse distribution retains the shallow left channel
 // around the central bar. Do not infer a bend from the clipped map boundary.
 for(let y=30;y<H;y++){
   const off=y*W;
   let total=0,deep=0;
   for(let i=0;i<W;i++){
     const h=depth[off+i];
     const w=h>0?.48+.52*smooth(0,1.6,h):0;
     deep=Math.max(deep,h);
     wetX[off+i]=total+.5*w;total+=w;
   }
   maxDepth[y]=deep;
   if(total>0)for(let i=0;i<W;i++)wetX[off+i]/=total;
 }
 // Tabulate X(source,Y). Outside the surveyed width continue the outer
 // lanes monotonically. The existing water shader clips all dry fragments.
 const xAt=(j,y)=>path[y*W+j];
 for(let y=0;y<H;y++){
   let m=1;
   while(m<control.length-1&&control[m][0]<y)m++;
   const [y0,prev]=control[m-1],[y1,next]=control[m];
   const t=Math.max(0,Math.min(1,(y-y0)/(y1-y0)));
   const knots=lanes.map((_,i)=>lerp(prev[i],next[i],t));
   const from=Math.min(733,Math.max(130,y));
   const base=from*W;
   let left=0,right=W-1;
   while(left<W-2&&wetX[base+left]===0)left++;
   while(right>0&&wetX[base+right]===1)right--;
   let k=1,i=left;
   for(let j=0;j<W;j++){
     const u=j-80;
     while(k<lanes.length-1&&lanes[k]<u)k++;
     const near=lerp(knots[k-1],knots[k],(u-lanes[k-1])/(lanes[k]-lanes[k-1]));
     let far;
     // Route the fifth gate into the deep arm, not back onto the right
     // gravel shelf. The combined flow can spread after the constriction.
     const pct=u/242-.21*smooth(36,196,u)*(1-smooth(196,242,u))*(1-.62*smooth(180,325,y));
     if(u<=0)far=left-origin+u*.45;
     else if(u>=242)far=right-origin+(u-242)*.45;
     else{
       while(i<right-1&&wetX[base+i+1]<pct)i++;
       const a=wetX[base+i],b=wetX[base+i+1];
       far=i-origin+Math.min(1,Math.max(0,(pct-a)/Math.max(1e-6,b-a)));
     }
     if(y>733)far-=(y-733)*.60;
     path[y*W+j]=lerp(near,far,smooth(108,191,y));
   }
 }
 // Smooth only in the downstream direction, preserving the order of lanes.
 const smoothed=new Float32Array(W*H);
 for(let y=0;y<H;y++){
   const n=y<=52?0:Math.min(y-52,4+9*smooth(96,124,y));
   const radius=Math.ceil(n),norm=(radius+1)**2+(2*radius+1)*(n-radius);
   for(let d=-radius;d<=radius;d++){
     const w=(n+1-Math.abs(d))/norm;
     const at=Math.min(H-1,Math.max(0,y+d))*W;
     for(let j=0;j<W;j++)smoothed[y*W+j]+=path[at+j]*w;
   }
 }
 path.set(smoothed);
 // Plan-view cubic Bézier guides fitted inside the common wet corridor of
 // cases 5 and 6. Match the straight chute tangent at the mouth, then match
 // tangents across the bend. The two guides bound a 10 m band around the
 // actual 6 m opening, keeping both sides of the jet evenly spaced.
 const inner=[[191,52],[191,64],[174,65],[146,76],[125,84.25],[113,99],[105,119],[103,124],[104,134],[104,144]];
 const outer=[[201,52],[201,68],[188,68],[164,76],[140,84],[119,99],[111,119],[109,124],[110,134],[110,144]];
 const flank=[[162,52],[162,61],[150,65],[138,76],[126,87],[111,98],[103,119]];
 const margin=[[221,52],[221,65],[206,67],[185,76],[164,85],[153,100],[145,119]];
 function bendX(points,y){
   let i=0;
   while(points[i+3][1]<y)i+=3;
   const cubic=(k,t)=>{
     const s=1-t;
     return s*s*s*points[i][k]+3*s*s*t*points[i+1][k]+3*s*t*t*points[i+2][k]+t*t*t*points[i+3][k];
   };
   // Y increases strictly along all segments. Invert it on the 1 m grid.
   let a=0,b=1;
   for(let n=0;n<20;n++){
     const t=(a+b)/2;
     if(cubic(1,t)<y)a=t;else b=t;
   }
   return cubic(0,(a+b)/2);
 }
 // FG-5 only. Regularised guide offsets in m for Y=53..75, one
 // sample per map row. Fit heading differences while keeping the
 // wall ends and the downstream tangent fixed. These are display
 // corrections, not new bed or bank measurements.
 const innerShift=[-0.0013,-0.007,-0.0066,0.0133,0.0671,0.1698,0.3363,0.5793,0.905,1.3059,1.749,2.1591,2.4,2.4,2.1488,1.7153,1.2169,0.7603,0.4051,0.1655,0.0284,-0.0296,-0.0326];
 const outerShift=[-0.0001,0.0007,-0.0077,-0.0314,-0.0731,-0.1326,-0.2076,-0.2927,-0.3801,-0.4606,-0.5239,-0.5594,-0.5543,-0.4949,-0.3705,-0.1819,0.0462,0.2596,0.3914,0.4013,0.305,0.1639,0.0472];
 for(let y=53;y<Math.min(141,H);y++){
   const at=u=>xAt(u+80,y),blend=1-smooth(105,141,y);
   const left=bendX(inner,y)+(innerShift[y-53]||0),right=bendX(outer,y)+(outerShift[y-53]||0);
   const dl=y<86?(bendX(flank,y)-at(165))*(1-smooth(64,86,y)):0;
   const dr=y<101?(bendX(margin,y)-at(221))*(1-smooth(71,101,y)):0;
   const l=at(165),r=at(221);
   for(let u=142;u<242;u++){
     let x=at(u);
     if(u>165&&u<221){
       const guide=u<191?lerp(l,left,(u-165)/26):
         u<=201?lerp(left,right,(u-191)/10):lerp(right,r,(u-201)/20);
       x=lerp(x,guide,blend);
     }
     // Ease adjacent water into the new family without moving FG-4.
     if(u<191)x+=dl*Math.min((u-141)/24,(191-u)/26);
     if(u>201)x+=dr*Math.min((u-201)/20,(242-u)/21);
     path[y*W+u+80]=x;
   }
 }
 // Ease the approach to the deep lane without changing the
 // cross-stream order or the neighbouring fixed-weir coordinates.
 const centreShift=[];
 for(let y=104;y<=140;y++){
   let mean=0;
   for(let r=-6;r<=6;r++)mean+=(7-Math.abs(r))*xAt(276,y+r);
   centreShift[y]=(mean/49-xAt(276,y))*smooth(104,115,y)*(1-smooth(126,140,y));
 }
 for(let y=104;y<=140;y++)for(let u=181;u<219;u++)
   path[y*W+u+80]+=centreShift[y]*smooth(181,191,u)*(1-smooth(201,219,u));
 // FG-1 to FG-4: the last D-117 armour row ends at Y=54.2, with
 // grouting to Y=55. The tail surface already covers the lower rows
 // around Y=32. Do not start steering at this rendering boundary.
 // Two tangent-matched outer guides narrow the whole four-bay group.
 // Keep a 2 m interpolation margin outside both sides, so the inverse
 // metre grid cannot introduce sharp turns at the two outer openings.
 const mainLeft=[[53,55],[53,69],[61,78],[64,90],[67,102],[70,113],[72,125],[74,137],[76,149],[79,161]];
 const mainRight=[[141,55],[141,69],[125,78],[116,90],[107,102],[101,113],[100,125],[99,137],[99,149],[100,161]];
 for(let y=33;y<Math.min(H,161);y++){
   const lo=y<=55?53:bendX(mainLeft,y),hi=y<=55?141:bendX(mainRight,y);
   const mainX=u=>lo+(hi-lo)*(u-53)/88;
   const left=xAt(27+80,y),right=xAt(165+80,y);
   const fade=smooth(119,161,y);
   for(let u=28;u<165;u++){
     const x=u<51?lerp(left,mainX(51),(u-27)/24):
       u>143?lerp(mainX(143),right,(u-143)/22):mainX(u);
     const j=y*W+u+80;
     path[j]=lerp(x,path[j],fade);
   }
 }
 // The two fixed spans beside FG-1 have a shorter apron. When overtopped,
 // spread their turn over the reach below the pier ends. Stay on the wet
 // side of the left gravel point at Y=35–45. Leave the main band intact.
 const leftEdge=[[0,20],[0,32.5],[32.5,33],[41.25,40],[46.25,44],[44.5,48],[45,55],
   [45.5,62],[49,70],[51,75],[53,80],[54.5,86],[56,90],[59,98],[64,119],[66,126],
   [68,133],[67,160],[67,180]];
 for(let y=21;y<Math.min(H,180);y++){
   const l=bendX(leftEdge,y),r=xAt(51+80,y),fade=smooth(128,180,y);
   // Match the lane spacing at FG-1 as the fixed-spillway fan narrows.
   // A hard spacing change can turn into a kink in the inverse lookup.
   const ratio=(xAt(52+80,y)-r)*51/(r-l);
   const power=Math.max(1,2*ratio-1);
   for(let u=-80;u<51;u++){
     const j=y*W+u+80;
     const t=u/51;
     path[j]=lerp(lerp(l,r,t<=0?t:(t+t**power)/2),path[j],fade);
   }
 }
 // FW-3 and FW-4 share the short apron. Steer around the inner (river)
 // edge of the exposed bar near Y=45–53, clear of the separate FG-5 chute.
 // Keep the axes at 143 and 192 as buffers for the adjacent gates.
 const rightEdge=[[191,30],[191,41],[180,42],[173,52],[166,62],[165,63],[157,69],
   [149,75],[142,77],[137,80],[132,83],[130,86],[125,90]];
 // Retain the original chute-side interpolation stencil, including
 // fractional samples between the outer pier and the FG-5 jet.
 // Lock the right arm's animation normalization to the pre-left-arm
 // connected mesh. Each row is the former wet maximum (Float32 metres)
 // at Y=830..1003, keyed by the P02 apron EL. Only particle speed uses
 // this lookup. Geometry, wetted depth and water levels use live data.
 const previousDepth={
   "6.930043": [
     1.56595159,1.55445147,1.54888129,1.54409754,1.54332364,1.56033564,1.56224442,1.5581882,
     1.55672574,1.55017483,1.54750109,1.54603875,1.55329537,1.56414187,1.55484831,1.54555476,
     1.54131889,1.54546976,1.54677784,1.55271602,1.56554341,1.56499803,1.55576432,1.5459106,
     1.54030883,1.54546654,1.55231154,1.56288278,1.56975305,1.56198871,1.55584252,1.55271578,
     1.5547986,1.55688143,1.55806863,1.56822824,1.57231283,1.57124043,1.56885183,1.56606984,
     1.5590229,1.55663431,1.55019116,1.53412676,1.52645171,1.51877666,1.5111016,1.49194217,
     1.48143864,1.47093511,1.45428789,1.43920028,1.42242968,1.40930378,1.38959491,1.37748027,
     1.39065683,1.40383339,1.36459816,1.31589866,1.36962593,1.4143275,1.38395178,1.2744962,
     1.15517974,1.13810706,1.15829659,1.17114246,1.23958147,1.37360156,1.32887805,1.23187983,
     1.18534672,1.2049427,1.25384271,1.31724668,1.36810493,1.41066456,1.37046623,1.36388648,
     1.33717775,1.36937392,1.46276689,1.54888523,1.47281873,1.39730489,1.41527593,1.46709478,
     1.51978707,1.53986311,1.52793097,1.49443054,1.51902258,1.51218402,1.50038815,1.5039953,
     1.55478907,1.58206511,1.55978549,1.53750575,1.53390968,1.53770983,1.56154811,1.58367288,
     1.57184529,1.56477022,1.56202328,1.56689012,1.57175684,1.57417274,1.58669782,1.58518469,
     1.57980561,1.57286835,1.56107855,1.55894732,1.57476306,1.57955253,1.57515299,1.57015359,
     1.56945097,1.56874835,1.56090653,1.57093441,1.59014237,1.581424,1.57120812,1.55892229,
     1.56204772,1.56701553,1.56977105,1.58987689,1.59349728,1.58389497,1.5752089,1.56137729,
     1.56313348,1.57440937,1.58610141,1.60365498,1.59196126,1.58324945,1.5761739,1.56609368,
     1.57007265,1.5892458,1.58816385,1.58276081,1.57753813,1.57506716,1.57478666,1.57450604,
     1.5874728,1.60022533,1.58833897,1.58050752,1.56888127,1.56593418,1.57721007,1.58452821,
     1.59532785,1.58923316,1.58275425,1.57933009,1.57495463,1.5683291,1.59339535,1.59408355,
     1.58052528,1.57805991,1.5751667,1.57908893,1.58301103,1.59366727
   ],
   "6.831359": [
     1.46085215,1.44932103,1.44374204,1.43893206,1.43791461,1.45491493,1.45664132,1.45244515,
     1.45092881,1.44432366,1.4416393,1.44012296,1.44723701,1.45789623,1.44854796,1.43919981,
     1.43472803,1.43882394,1.4401226,1.44595993,1.45859241,1.45794511,1.44865596,1.43879378,
     1.4331367,1.43800092,1.44483781,1.45517612,1.46178091,1.45400119,1.44776332,1.44420004,
     1.44618618,1.44817233,1.44926298,1.45897663,1.46269763,1.46134913,1.45886242,1.45598221,
     1.44892681,1.4464401,1.43989897,1.42382681,1.41605389,1.40828097,1.40050805,1.38134134,
     1.37074029,1.36013925,1.34339416,1.32829964,1.311432,1.29820871,1.27840221,1.2658186,
     1.27889693,1.29197526,1.25273514,1.20393777,1.25357652,1.29784667,1.26689494,1.15729463,
     1.04074192,1.02565229,1.04007816,1.05277896,1.12048483,1.25435936,1.20934224,1.11234665,
     1.06490576,1.08433437,1.1332432,1.19648802,1.24675918,1.28851616,1.24812067,1.24154532,
     1.21463943,1.24583137,1.33902693,1.42494786,1.34868407,1.27196491,1.28973854,1.34156179,
     1.3940568,1.41393542,1.40140259,1.36721921,1.39169621,1.38466024,1.37266719,1.37627864,
     1.42627001,1.45294535,1.43046832,1.40799141,1.40439963,1.40699399,1.43083668,1.45254683,
     1.44051206,1.43230939,1.42956769,1.43419802,1.43882847,1.44100797,1.45257223,1.45058131,
     1.44496596,1.43779242,1.42576635,1.4224329,1.43801236,1.44232392,1.4367218,1.43172753,
     1.43078864,1.42984974,1.42192543,1.43132174,1.44956899,1.44061422,1.43016207,1.41763997,
     1.41956294,1.42429459,1.42681384,1.44595909,1.44886684,1.43927026,1.43035471,1.41629529,
     1.41690218,1.42795277,1.43918896,1.45559609,1.44367683,1.43497002,1.42766905,1.41736341,
     1.42019546,1.43914306,1.43714488,1.4310559,1.4256078,1.42314172,1.42263567,1.42212975,
     1.43441045,1.44624674,1.43436527,1.42630839,1.41445673,1.41036272,1.42141318,1.42828703,
     1.43822336,1.43173683,1.4252708,1.42167807,1.41713452,1.41034579,1.43458664,1.43494749,
     1.42139018,1.41794395,1.41505182,1.41881156,1.42257118,1.43274176
   ]
 }[outlet.apron];
 function writeField(limit,keepChute){
   // G stores cumulative seconds at (source X + 80, Y). R is the inverse
   // coordinate at (world X + 400, Y). BA store world-space ripple velocity.
   const seconds=new Float64Array(W),vx=new Float32Array(W),vy=new Float32Array(W);
   const last=new Float32Array(W);
   // Filter only along each individual streamline. Two centred box
   // passes give a triangular kernel with an 8 m half-width in Y.
   const rates=new Float32Array(limit*W),tmp=new Float32Array(limit*W);
   for(let y=0;y<limit;y++){
     const off=y*W;
     const guide=xAt(180,y),sectionSpeed=outlet.speed(guide,Math.max(55,y));
     const typical=Math.max(.85,Math.min(1.85,maxDepth[y]*.86));
     const saved=previousDepth?.[y-830];
     const rightTypical=saved===undefined?typical:Math.max(.85,Math.min(1.85,Math.fround(saved)*.86));
     for(let j=0;j<W;j++){
       const x=xAt(j,y),u=j-80;
       const i=Math.max(0,Math.min(W-2,Math.floor(x)+origin));
       const h=lerp(depth[off+i],depth[off+i+1],x-Math.floor(x));
       const side=1-smooth(3,16,Math.abs(u-196));
       const launch=smooth(30+22*side,61+18*side,y);
       const bank=smooth(0,23,Math.min(u,242-u));
       const factor=(.24+.88*smooth(.04,u>=90?rightTypical:typical,h))*(.61+.39*bank);
       const jet=1+.44*side*(1-smooth(67,111,y));
       const speed=lerp(1.08,sectionSpeed*factor*jet,launch);
       // At the rectangular crop an adjacent zero is outside the DEM.
       // Continue the last interior speed instead of braking at the cut.
       const clipped=y>1000&&(699.0411+.963040693*(x-108)-.269355943*(y-1.5)<1.5||
         932.9284-.269355943*(x-108)-.963040693*(y-1.5)<1.5);
       rates[off+j]=clipped?rates[off+j-W]:speed;
     }
   }
   for(const [from,to] of [[rates,tmp],[tmp,rates]]){
     for(let j=0;j<W;j++){
       let sum=0;
       const get=y=>from[Math.max(0,Math.min(limit-1,y))*W+j];
       for(let d=-4;d<=4;d++)sum+=get(d);
       for(let y=0;y<limit;y++){
         to[y*W+j]=sum/9;
         sum+=get(y+5)-get(y-4);
       }
     }
   }
   // Limit relative acceleration along each lane in both directions.
   // A log-speed envelope keeps shallow-bank minima and never raises the
   // target downstream of the launch transition. Keep the first chute pass.
   if(keepChute){
     for(const dir of [1,-1]){
       for(let y=dir>0?31:limit-2;y>=31&&y<limit;y+=dir){
         const off=y*W,prior=off-dir*W;
         const cap=1.034, floor=1.08*Math.pow(cap,30-y);
         for(let j=0;j<W;j++)rates[off+j]=Math.max(floor,Math.min(rates[off+j],rates[prior+j]*cap));
       }
     }
   }
   // Smooth the launch-to-tail transition in travel time. Keep the
   // established entrance speed and rejoin the unmodified river field.
   if(keepChute){
     const stop=Math.min(120,limit-8);
     for(let y=31;y<stop;y++){
       const off=y*W;
       for(let j=0;j<W;j++){
         let sum=0;
         for(let r=-8;r<=8;r++)sum+=(9-Math.abs(r))/(y+r<=30?1.08:rates[off+j+r*W]);
         tmp[off+j]=81/sum;
       }
     }
     for(let y=31;y<stop;y++){
       const off=y*W;
       for(let j=0;j<W;j++){
         const start=j>=273&&j<=279?52:30;
         const weight=smooth(start,start+8,y)*(1-smooth(92,stop,y));
         const goal=lerp(rates[off+j],tmp[off+j],weight);
         const prior=y===31?1.08:rates[off+j-W];
         const cap=1.024+.01*smooth(82,105,y)-(start===52?.005*(1-smooth(72,90,y)):0);
         const bounded=Math.max(prior/cap,Math.min(prior*cap,goal));
         rates[off+j]=lerp(bounded,goal,smooth(95,stop,y));
       }
     }
   }
   // Blend travel time per metre through the common pool only.
   if(keepChute){
     for(let y=141;y<273;y++){
       const weight=smooth(141,172,y)*(1-smooth(239,273,y));
       for(let j=0;j<W;j++){
         const i=y*W+j;
         let sum=0;
         for(let r=-23;r<=23;r++)sum+=(24-Math.abs(r))/rates[i+r*W];
         tmp[i]=lerp(rates[i],576/sum,weight);
       }
     }
     rates.set(tmp.subarray(141*W,273*W),141*W);
   }
   for(let y=0;y<limit;y++){
     const off=y*W;
     for(let j=0;j<W;j++){
       const u=j-80,speed=keepChute&&y>30?rates[off+j]:lerp(1.08,rates[off+j],smooth(30,38,y));
       const slope=y<=55&&u>=53&&u<=141?0:.5*(xAt(j,Math.min(H-1,y+1))-xAt(j,Math.max(0,y-1)));
       const normal=Math.sqrt(1+slope*slope);
       vy[j]=speed/normal;vx[j]=slope*vy[j];
       if(y)seconds[j]+=2/(last[j]+vy[j]);
       last[j]=vy[j];table[4*(off+j)+1]=seconds[j];
     }
     for(let i=0,j=1;i<W;i++){
       const x=i-origin;
       while(j<W-1&&xAt(j,y)<x)j++;
       const a=xAt(j-1,y),b=xAt(j,y);
       const f=Math.min(1,Math.max(0,(x-a)/Math.max(.0001,b-a)));
       const q=4*(off+i);
       if(keepChute&&y<=89&&table[q]>=191)continue;
       table[q]=keepChute&&y<=89?Math.min(191,j-1+f-80):j-1+f-80;
       table[q+2]=lerp(vx[j-1],vx[j],f);table[q+3]=lerp(vy[j-1],vy[j],f);
     }
   }
 }
 writeField(90,false);
 for(let y=31;y<88;y++){
   const left=xAt(143+80,y),right=bendX(rightEdge,y);
   for(let u=144;u<=191;u++){
     const j=y*W+u+80;
     path[j]=lerp(lerp(left,right,(u-143)/48),path[j],smooth(74,88,y));
   }
 }
 // Connected low-flow reach. Bounds are inset from the narrower case 6
 // waterline. Carry the shallow right arm only to the surveyed north edge.
 // Columns: downstream distance, left margin, deep lane, right margin (m).
 const section=[
   [175,68,93,151],[195,65,94,152],[220,57,98,151],[250,52,98,150],
   [280,49,94,148],[320,49,92,142],[350,54,91,137],[385,55,89,133],
   [400,51,86,129],[435,30,71,114],[460,19,62,102],[485,16,58,98],
   [515,14,56,93],[550,-8,46,83],[580,-25,28,67],[605,-34,21,56],
   [635,-34,8,42],[660,-37,-6,29],[685,-41,-18,15],[710,-51,-30,5],
   [735,-63,-44,-3],[760,-74,-56,-12],[800,-93,-75,-28]
 ];
 // Smooth the banks and thalweg together. Constant lane order keeps
 // streaks on opposite sides of the submerged ridge from crossing.
 for(let y=183;y<840;y++){
   let sum=0,L=0,M=0,R=0;
   for(let d=-30,k=1;d<=30;d++){
     const t=y+d,w=Math.exp(-d*d/180);
     while(k<section.length-1&&section[k][0]<t)k++;
     const a=section[k-1],b=section[k],s=(t-a[0])/(b[0]-a[0]);
     L+=w*lerp(a[1],b[1],s);M+=w*lerp(a[2],b[2],s);R+=w*lerp(a[3],b[3],s);sum+=w;
   }
   L/=sum;M/=sum;R/=sum;
   const mix=smooth(182,232,y);
   const fork=smooth(640,747,y);
   for(let j=0;j<W;j++){
     const u=j-80,f=(u-116)/126;
     // Spread away from the submerged shoulder as the right arm deepens.
     const b=f+.072*fork*Math.sin(2*Math.PI*(f-.72))*Math.sin(Math.PI*f)**2;
     const dl=(M-L)/116,dr=(R-M)/126,mid=2*dl*dr/(dl+dr);
     const t=u/116;
     const x=u<0?L+u*dl:u<116?lerp(L,M,t)+116*(mid-dl)*t*t*(t-1):
       u<=242?lerp(M,R,b)+126*(mid-dr)*b*(1-b)**2:R+(u-242)*dr;
     const approach=xAt(j,182)+5*(1-Math.exp(-(y-182)/5))*(xAt(j,182)-xAt(j,181));
     path[y*W+j]=lerp(approach,x,mix);
   }
 }
 // PHOTO2 bank margins and the two submerged flanks of the C bar.
 // The gap between u=80 and 90 is hidden over the island. Integrate
 // each arm's own clock up to and beyond the confluence.
 const branchRows=new Float32Array(H*4);
 const arms=[
   [740,-65,-46,-43,-6],[760,-73,-54,-51,-15],
   [780,-77,-65,-62,-23],[790,-78,-69,-66,-25],[800,-93,-76,-73,-27],
   [820,-112,-92,-89,-30],[845,-132,-116,-113,-38],
   [860,-146,-135,-128,-46],[875,-169,-155,-139,-56],
   [890,-195,-176,-146,-66],[905,-213,-193,-151,-78],
   [920,-227,-206,-158,-91],[935,-237,-217,-170,-103],
   [950,-247,-226,-186,-117],[965,-260,-233,-204,-131],
   [980,-277,-240,-222,-146],[995,-294,-249,-240,-160],
   [1020,-318,-273,-270,-184],[1050,-349,-304,-301,-214],
   [1100,-400,-356,-353,-264]
 ];
 for(let y=761;y<H;y++){
   const cross=[0,0,0,0];let sum=0;
   for(let d=-18,k=1;d<=18;d++){
     const Y=y+d,w=Math.exp(-d*d/74);
     while(k<arms.length-1&&arms[k][0]<Y)k++;
     const a=arms[k-1],b=arms[k],t=(Y-a[0])/(b[0]-a[0]);
     for(let m=0;m<4;m++)cross[m]+=w*lerp(a[m+1],b[m+1],t);
     sum+=w;
   }
   // A wider smoothing window only for the left branch. Do not
   // move either boundary of the opposite arm or its travel clock.
   const [baseL,baseA,b,r]=cross.map(x=>x/sum);
   let l=baseL,a=baseA;
   if(y>822&&y<1015){
     let outer=0,inner=0,n=0;
     for(let d=-32,k=1;d<=32;d++){
       const Y=y+d,w=Math.exp(-d*d/218);
       while(k<arms.length-1&&arms[k][0]<Y)k++;
       const p=arms[k-1],q=arms[k],t=(Y-p[0])/(q[0]-p[0]);
       outer+=w*lerp(p[1],q[1],t);inner+=w*lerp(p[2],q[2],t);n+=w;
     }
     const f=smooth(822,849,y)*(1-smooth(988,1015,y));
     l=lerp(baseL,outer/n,f);a=lerp(baseA,inner/n,f);
   }
   // Join the inner lanes over the observed depth ridge rather than
   // continuing parallel to it over the right shallows. The final
   // margins are parallel; the intermediate gap remains positive.
   let innerR=b;
   if(y>948){
     const D=y-948;
     // Smooth changes of slope, with no corner at either end.
     const bend=(d,w)=>d<=0?0:d>=w?d-w/2:w*((d/w)**3-.5*(d/w)**4);
     const innerL=-224.30-.56*D-.76*bend(D,40)+.32*bend(D-42,36);
     const gap=40.22-.56*D-.26*bend(D,24)+.82*bend(D-32,34);
     const join=smooth(948,955,y);
     a=lerp(a,innerL,join);
     innerR=lerp(b,innerL+gap,join);
   }
   // Follow the left toe to its western exit. Continue the tangent
   // beyond the crop to keep the last visible clock samples continuous.
   l+=6*smooth(995,1025,y);
   branchRows.set([l,a,innerR,r],4*y);
   for(let j=0;j<W;j++){
     const u=j-80;
     const target=u<=80?lerp(l,a,u/80):u<90?lerp(a,innerR,(u-80)/10):lerp(innerR,r,(u-90)/152);
     path[y*W+j]=lerp(xAt(j,y),target,smooth(760,817,y));
   }
 }
 // Spread the change in heading across the pool entrance. Apply the
 // same positive weights to every lane so their order is preserved.
 const poolStart=155,poolEnd=297,poolPaths=new Float32Array((poolEnd-poolStart)*W);
 for(let y=poolStart;y<poolEnd;y++){
   const weight=smooth(poolStart,199,y)*(1-smooth(250,poolEnd,y));
   for(let j=0;j<W;j++){
     let sum=0;
     for(let r=-27;r<=27;r++)sum+=(28-Math.abs(r))*xAt(j,y+r);
     poolPaths[(y-poolStart)*W+j]=lerp(xAt(j,y),sum/784,weight);
   }
 }
 path.set(poolPaths,poolStart*W);
 writeField(H,true);
 const tex=new T.DataTexture(table,W,H,T.RGBAFormat,T.FloatType);
 tex.minFilter=tex.magFilter=T.NearestFilter;
 tex.needsUpdate=true;
 // Near the left gravel point several trajectories fit within one metre.
 // Resolve the inverse coordinate there at 1/8 m in X. The other three
 // channels, the five gates and the far field keep the original map.
 const stride=8,fw=96*stride+1,fh=201;
 const fine=new Float32Array(fw*fh);
 for(let y=0;y<fh;y++){
   const fade=smooth(165,200,y);
   for(let i=0,j=1;i<fw;i++){
     const x=i/stride,cell=Math.floor(x),dx=x-cell;
     const q=4*(y*W+origin+cell);
     const coarse=lerp(table[q],table[q+4],dx);
     if(dx===0 || table[q+4]>=53 || y<=20){
       fine[y*fw+i]=coarse;
       continue;
     }
     while(j<W-1&&xAt(j,y)<x)j++;
     const a=xAt(j-1,y),b=xAt(j,y);
     const t=Math.min(1,Math.max(0,(x-a)/Math.max(.0001,b-a)));
     fine[y*fw+i]=lerp(j-1+t-80,coarse,fade);
   }
 }
 const fixed=new T.DataTexture(fine,fw,fh,T.RedFormat,T.FloatType);
 fixed.minFilter=fixed.magFilter=T.NearestFilter;
 fixed.needsUpdate=true;
 tex.fixedBand=fixed;
 tex.addEventListener('dispose',()=>fixed.dispose());
 // The right fan narrows to less than 5 m between the two gate jets.
 // Interpolate in a separate local texture without moving either jet.
 const rw=1921,detail=new Float32Array(rw*fh);
 for(let y=0;y<fh;y++){
   for(let i=0,j=1;i<rw;i++){
     const x=80+i/16,cell=Math.floor(x),dx=x-cell;
     const q=4*(y*W+origin+cell);
     const coarse=lerp(table[q],table[q+4],dx);
     while(j<W-1&&xAt(j,y)<x)j++;
     const a=xAt(j-1,y),b=xAt(j,y);
     const t=Math.min(1,Math.max(0,(x-a)/Math.max(.0001,b-a)));
     const sub=j-1+t-80;
     const weight=smooth(140,142,coarse)*(1-smooth(191,193,coarse))*(1-smooth(180,200,y));
     detail[y*rw+i]=i?Math.max(detail[y*rw+i-1],lerp(coarse,sub,weight)):coarse;
   }
 }
 const rightMap=new T.DataTexture(detail,rw,fh,T.RedFormat,T.FloatType);
 rightMap.minFilter=rightMap.magFilter=T.NearestFilter;
 rightMap.needsUpdate=true;
 // Interpolate the four branch boundaries before inverting. A 1 m
 // raster alone smears the inner margins where many lanes fit in one cell.
 const edges=new T.DataTexture(branchRows,1,H,T.RGBAFormat,T.FloatType);
 edges.minFilter=edges.magFilter=T.NearestFilter;
 edges.needsUpdate=true;tex.edges=edges;
 tex.addEventListener('dispose',()=>edges.dispose());
 tex.rightBand=rightMap;
 tex.addEventListener('dispose',()=>rightMap.dispose());
 return tex;
}
