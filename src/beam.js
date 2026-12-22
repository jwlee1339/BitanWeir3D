// City route 110. Coordinates are in the existing weir frame (m), X toward right bank.
// A-015 deck readings and registration notes are in docs/beam/README.md.
function beamReference(){
 const joints=[-106.8,-66.8,-26.8,13.2,53.2,93.2,133.2,173.2,213.2];
 const first=-146.8,last=234.5;
 const axis=x=>-44.05+.0009*(x-13.2);
 // Close pairs of elevations either side of a joint are averaged.
 const levels=[[-174.7,25.92],[-137.7,26.23],[-117.3,26.36],[-91.5,26.43],
   [-63.2,26.76],[-41.7,26.83],[-1.6,26.90],[13.2,26.72],[53.2,26.77],
   [93.2,26.73],[133.2,26.61],[173.2,26.46],[213.2,26.21],[225,26.20],
   [242.9,26.03],[252,26.20],[288.5,25.69]];
 function grade(x){
   const i=levels.findIndex(p=>p[0]>=x);
   if(i<0)return levels.at(-1)[1];
   if(i===0)return levels[0][1];
   const [a,h]=levels[i-1],[b,k]=levels[i];
   return h+(k-h)*(x-a)/(b-a);
 }
 return {first,last,joints,axis,grade,levels};
}

function buildBitanBridge({frame,ground,quad,spanBox,z,east,north,concrete,asphalt,ivory},piersOnly=false){
 const {first,last,joints,axis,grade}=beamReference();
 const steel=0x52676a;
 function site(x,w){
   const [e,n]=frame.world(x,axis(x)+w);
   return [e-east,n-north];
 }
 const surface=(x,w)=>grade(x)-Math.abs(w)*(w>0?.019:.005);
 function at(x,w,h=0){return z(site(x,w),surface(x,w)+h)}
 function cell(a,b,c,d,thick,color){
   quad(a,b,c,d,color);
   if(!thick)return;
   const [e,f,g,h]=[a,b,c,d].map(p=>z(p,p[2]-thick));
   quad(e,h,g,f,color);quad(a,e,f,b,color);quad(d,c,g,h,color);
   quad(a,d,h,e,color);quad(b,f,g,c,color);
 }
 function ribbon(a,b,l,r,h,t,c,step=2){
   const count=Math.ceil((b-a)/step);
   for(let i=0;i<count;i++){
     const x=a+(b-a)*i/count,y=a+(b-a)*(i+1)/count;
     cell(at(x,l,h),at(y,l,h),at(y,r,h),at(x,r,h),t,c);
   }
 }
 // The two carriageways share the crown. The former single solid box is split
 // into a continuous slab, girder webs and bottom flanges.
 if(!piersOnly){
 for(const [a,b] of [[-15,0],[0,15]])ribbon(first,last,a,b,0,.42,asphalt);
 for(let k=0;k<12;k++){
   const w=-13.2+2.4*k;
   ribbon(first,last,w-.19,w+.19,-.40,1.54,0xb2b6b3,4);
   ribbon(first,last,w-.42,w+.42,-1.90,.21,concrete,4);
 }
 ribbon(first,last,-.57,.57,.28,.29,0xe1dbc6);
 for(const s of [-1,1]){
   ribbon(first,last,13.5*s,15*s,.17,.6,concrete);
   ribbon(first,last,14.5*s,14.89*s,.66,.5,ivory);
   for(const h of [.89,1.19])ribbon(first,last,14.62*s,14.73*s,h,.1,steel);
   for(let x=first;x<last;x+=3)ribbon(x,x+.13,14.6*s,14.76*s,1.19,.58,steel);
   for(const w of [.84,12.98])ribbon(first,last,(w-.09)*s,(w+.09)*s,.028,0,w<1?0xf5d18e:ivory);
   for(const w of [4.89,8.94])for(let x=first+2;x<last-3.5;x+=9)
     ribbon(x,x+3.5,(w-.082)*s,(w+.082)*s,.026,0,ivory);
 }
 }
 for(const x of joints){
   if(!piersOnly)for(const s of [-1,1])ribbon(x-.16,x+.16,.59*s,13.5*s,.047,0,0x333e44);
   const top=grade(x)-2.08;
   if(!piersOnly)spanBox(z(site(x,-13.85),top),z(site(x,13.85),top),3.05,1.48,concrete);
   // A-015 shows two round and two rectangular supports at the right bank.
   // Repeating this section between banks is a display assumption.
   for(const w of [-10.8,-2.75,6.15,12.15]){
     const bottom=ground(site(x,w))-2.6;
     if(w<0){
       spanBox(z(site(x,w-.93),top-1.45),z(site(x,w+.93),top-1.45),1.7,top-1.45-bottom,0xbabbb3);
     }else{
       const point=i=>site(x+.85*Math.cos(i*Math.PI/8),w+.85*Math.sin(i*Math.PI/8));
       for(let k=0;k<16;k++){
         const a=point(k),b=point(k+1);
         quad(z(a,bottom),z(b,bottom),z(b,top-1.45),z(a,top-1.45),0xc1c1b8);
       }
     }
   }
 }
 if(piersOnly)return;
 // Both abutments terminate in a short approach mesh. Match the terrain at the
 // outer tie line, never sample the riverbed to define an elevated deck.
 for(const [x,end] of [[first,-182],[last,270]]){
   const west=x===first;
   const smooth=t=>t*t*(3-2*t);
   // Split the far edge onto the mapped road branches, not a full-width
   // rectangle across verges. Each branch has its own pair of terminal offsets.
   const branches=west?[
     [-1,-.15,-51.1,-44.8],[-.15,.55,-41.25,-35.05],[.55,1,-32.1,-25.8]
   ]:[[-1,-.42,-54.45,-51.65],[-.42,1,-48.05,-35.55]];
   function road(t,k,branch=branches.find(([a,b])=>k>=a&&k<=b)){
     const u=x+(end-x)*t;
     const [a,b,l,r]=branch;
     const taper=smooth(Math.max(0,(t-(west?.48:.68))/(west?.52:.32)));
     const offset=west?(k>0?3*k:1.3*k):k>0?2.7*k:-.9*k;
     const w=(15*k+offset*smooth(t))*(1-taper)+(l+(r-l)*(k-a)/(b-a)-axis(u))*taper;
     const p=site(u,w),g=ground(p);
     const f=smooth(Math.max(0,(t-.42)/.58));
     const clearance=.02+.085*(1-f);
     const h=surface(u,w)*(1-f)+(g+clearance)*f;
     return z(p,Math.max(h,g+clearance));
   }
   const count=Math.ceil(Math.abs(end-x)*1.5);
   const tint=(rgb,goal,f)=>[16,8,0].reduce((s,n)=>s+(Math.round(((rgb>>n)&255)*(1-f)+((goal>>n)&255)*f)<<n),0);
   for(let i=0;i<count;i++){
     const a=i/count,b=(i+1)/count;
     for(const group of branches)for(let j=0;j<24;j++){
       const [low,high]=group;
       const l=low+(high-low)*j/24,r=low+(high-low)*(j+1)/24;
       const A=road(a,l,group),B=road(b,l,group),C=road(b,r,group),D=road(a,r,group);
       const fade=smooth(Math.max(0,(a-.56)/.44));
       const tone=tint(asphalt,west||low===-1?0x979b9a:0x737d85,fade);
       if(!west&&i<12){
         const m=(l+r)/2,t=(a+b)/2;
         for(const [u,v] of [[a,t],[t,b]])for(const [s,e] of [[l,m],[m,r]])
           quad(road(u,s,group),road(v,s,group),road(v,e,group),road(u,e,group),tone);
       }else quad(A,B,C,D,tone);
       if(j===0||j===23){
         const [p,q]=j===0?[A,B]:[D,C];
         if((j===0?low!==-1:high!==1)&&b<(west?.48:.68))continue;
         quad(p,q,z(q,ground(q)-.45),z(p,ground(p)-.45),concrete);
       }
     }
     for(const side of [-1,1]){
       const line=(k,t)=>{const p=road(t,k*side);return z(p,p[2]+.055)};
       if(west||b<.06){
         for(const k of [.056,.866])quad(line(k-.006,a),line(k-.006,b),line(k+.006,b),line(k+.006,a),k<.1?0xf5d18e:ivory);
         if(i%13<5)for(const k of [.326,.596])quad(line(k-.006,a),line(k-.006,b),line(k+.006,b),line(k+.006,a),ivory);
       }
       if(!west&&b>.08&&b<.78&&i%7<3){
         const f=(k,t)=>line(k+(side===1?-.28:.28)*t,t);
         quad(f(.32,a),f(.32,b),f(.333,b),f(.333,a),ivory);
       }
       if(!west&&((i===1&&side<0)||(i===count-2&&side>0))){
         for(let k=.04;k<.84;k+=.04)quad(line(k,a),line(k,b),line(k+.04,b),line(k+.04,a),ivory);
       }
     }
   }
   for(let i=-20;i<20;i++){
     const a=road(0,i/20),b=road(0,(i+1)/20);
     quad(a,b,z(b,ground(b)-1),z(a,ground(a)-1),concrete);
   }
   spanBox(at(x,-14.9,-.35),at(x,14.9,-.35),1.25,west?5:8,concrete);
 }
}
