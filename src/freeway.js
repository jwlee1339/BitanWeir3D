// TWD97 TM2 offsets in m from E304000 N2761000. Travel along this geometry
// from the Anken approach towards the tunnel, opposite to S traffic.
// See docs/arch/README.md for controls, estimates and range of the model.
function bitanFreeway(data){
 const configs=[
  {id:106304869,dir:'S',start:182.7,spans:[57,72,64,62,100,160,100,80,86.5],
   tie:[-431.03,737.18],mouth:[466.5,321.8],heading:[.956,.293],
   levels:[[-390,30.45],[-179.5,34.37],[-158,35.04],[-126.3,35.48],[-94,35.71],[-67,36.18],[-26.4,36.61],[5.4,36.93],[46.4,37.89],[78.8,38.41],[115.1,39.14],[150.8,39.52],[174,39.48],[210.2,39.57],[249.4,40.03],[285.7,40.56],[321.5,40.67],[435,41.87],[466.5,42.25]]},
  {id:106308593,dir:'N',start:182.3,spans:[61,76,65,71,100,160,100,85,95.7],
   tie:[-443.01,728.08],mouth:[503.5,298.7],heading:[.956,.293],
   levels:[[-405,30.67],[-184.5,35.65],[-149.2,36.23],[-117.4,36.67],[-88,36.90],[-54.5,37.51],[-6.4,38.18],[28,38.41],[72.2,39.32],[109.9,39.98],[144.7,40.22],[167,40.32],[183.7,40.47],[215.2,40.50],[242.2,40.81],[268,41.25],[301.2,41.37],[330.5,41.66],[445,42.12],[503.5,42.65]]}
 ];
 return configs.map(c=>{
   const south=c.dir==='S',points=data.bridges[c.id].map(p=>p.slice());
   // Offset the western approach within the aerial carriageway edges.
   for(const p of points){
     const f=Math.max(0,1-Math.abs(p[0]+280)/117);
     p[0]+=1.7*f;p[1]+=1.45*f;
   }
   points[points.length-1]=c.mouth;
   points.unshift(c.tie);
   const lens=[0],dist=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
   for(let j=1;j<points.length;j++)lens.push(lens.at(-1)+dist(points[j],points[j-1]));
   function tangent(j,k){
     if(j===points.length-1)return c.heading[k];
     const a=Math.max(0,j-1),b=j+1;
     return (points[b][k]-points[a][k])/(lens[b]-lens[a]);
   }
   const table=[{s:-lens[1],p:c.tie}];
   // Cubic interpolation by chord length; resample on physical arc length.
   for(let j=1;j<points.length;j++){
     const L=lens[j]-lens[j-1],n=Math.ceil(L*2);
     for(let i=1;i<=n;i++){
       const t=i/n,u=1-t;
       const p=[0,1].map(k=>u*u*(1+2*t)*points[j-1][k]+t*t*(1+2*u)*points[j][k]+
         L*t*u*(u*tangent(j-1,k)-t*tangent(j,k)));
       table.push({p,s:table.at(-1).s+dist(table.at(-1).p,p)});
     }
   }
   const first=table[0].s,last=table.at(-1).s;
   function point(s){
     if(s>=last)return c.mouth.map((v,k)=>v+(s-last)*c.heading[k]);
     let a=0,b=table.length-1;
     while(b-a>1){const j=(a+b)>>1;if(table[j].s<=s)a=j;else b=j}
     const t=(s-table[a].s)/(table[b].s-table[a].s);
     return table[a].p.map((v,k)=>v+(table[b].p[k]-v)*t);
   }
   function site(s,w=0){
     const p=point(s),a=point(s-.5),b=point(s+.5),l=dist(a,b);
     return [p[0]-(b[1]-a[1])*w/l,p[1]+(b[0]-a[0])*w/l];
   }
   function grade(s){
     const x=point(s)[0],arr=c.levels;
     let i=1;while(i<arr.length-1&&x>arr[i][0])i++;
     const [a,h]=arr[i-1],[b,k]=arr[i];
     return h+(x-a)*(k-h)/(b-a);
   }
   const supports=[c.start];
   for(const length of c.spans)supports.push(supports.at(-1)+length);
   return {...c,site,point,grade,supports,first,last};
 });
}

// Keep the cutaway and the complete arch on identical support footprints.
function freewayFoot(site,s,ground,z,spanBox,edge){
 const h=ground(site(s)),base=Math.max(h+.35,14.45)+.85;
 spanBox(z(site(s,-5.5),base),z(site(s,5.5),base),9.5,base-h+3,edge);
 return base;
}

function buildFreeway(routes,{ground,quad,tri,spanBox,z,concrete,ivory,asphalt}){
 const smooth=x=>{const t=Math.min(1,Math.max(0,x));return t*t*(3-2*t)};
 const [S,N]=routes;
 const pale=0xe7e5d9,edge=0xb9bfbb,dark=0x48565a;
 for(const r of routes){
   const {first,last,site,grade,supports:q}=r;
   const top=(s,w)=>{
     const p=site(s,w),f=smooth((s-first)/(-first-4)),h=grade(s)-w*.018;
     if(s<0)return (ground(p)+.035)*(1-f)+Math.max(h,ground(p)+.045)*f;
     return h;
   };
   const at=(s,w,h=0)=>z(site(s,w),top(s,w)+h);
   // A solid sweep with shared cross sections at both ends of every panel.
   function sweep(a,b,section,color,step=3){
     const n=Math.ceil((b-a)/step);
     let prev;
     for(let i=0;i<=n;i++){
       const s=a+(b-a)*i/n,ring=section(s);
       if(i)for(let j=0;j<ring.length;j++){
         const k=(j+1)%ring.length;
         quad(prev[j],ring[j],ring[k],prev[k],color);
       }
       if(!i||i===n)for(let j=1;j<ring.length-1;j++)tri(ring[0],ring[j],ring[j+1],color);
       prev=ring;
     }
   }
   function band(a,b,w,width,h,d,color,step=2){
     sweep(a,b,s=>[at(s,w-width/2,h),at(s,w+width/2,h),at(s,w+width/2,h-d),at(s,w-width/2,h-d)],color,step);
   }
   const half=8.175,roadHalf=s=>half-(1-smooth((s-first)/(-first)))*(half-(r===S?4.875:6.5));
   function pave(a,b,n){
     const end=s=>roadHalf(s);
     for(let i=0;i<n;i++){
       const u=-1+i*2/n,v=-1+(i+1)*2/n;
       sweep(a,b,s=>[at(s,u*end(s)),at(s,v*end(s)),at(s,v*end(s),-.5),at(s,u*end(s),-.5)],asphalt,a<0?.65:2);
     }
   }
   pave(first,0,18);pave(0,last,1);
   function taper(a,b,w,color){
     sweep(a,b,s=>{
       const offset=w*roadHalf(s)/half;
       return [at(s,offset-.09,.045),at(s,offset+.09,.045),at(s,offset+.09),at(s,offset-.09)];
     },color,.55);
   }
   for(const sign of [-1,1]){
     taper(first,0,sign*6.3,sign===(r===S?-1:1)?0xf2c464:ivory);
     for(let s=-11;s>first;s-=12)taper(s,s+5,sign*1.85,ivory);
     const gap=r===S?24:58;
     const runs=sign===(r===S?-1:1)?[[0,last-gap],[last-gap+10,last]]:[[0,last]];
     for(const [a,b] of runs){
       band(a,b,sign*7.95,.45,1.04,1.57,ivory);
       band(a,b,sign*7.96,.49,.15,.7,edge);
       band(a,b,sign*7.87,.19,1.16,.15,dark);
     }
     band(0,last,sign*6.3,.18,.028,.035,sign===(r===S?-1:1)?0xf2c464:ivory);
   }
   // Original three-lane tunnel section. Freeway lane markings are illustrative.
   for(const w of [-1.85,1.85])for(let s=1;s<last-5;s+=12)band(s,s+5,w,.17,.032,.035,ivory);
   for(const s of [q[0],q[9]])band(s-.18,s+.18,0,15.4,.045,.065,0x363f42);
   // Continuous box girder with cantilevered deck edges.
   sweep(0,q[9],s=>[at(s,-8.16,-.41),at(s,8.16,-.41),at(s,8.16,-.79),at(s,5.8,-1.36),
       at(s,5.3,-2.8),at(s,-5.3,-2.8),at(s,-5.8,-1.36),at(s,-8.16,-.79)],pale);
   function column(s){
     const low=ground(site(s))-3,cap=grade(s)-2.65;
     const rect=(w,l,t,color)=>{
       const ring=h=>[[s-l,-w],[s+l,-w],[s+l,w],[s-l,w]].map(([d,v])=>z(site(d,v),h));
       const a=ring(cap),b=ring(t);
       for(let j=0;j<4;j++){const k=(j+1)%4;quad(a[j],a[k],b[k],b[j],color)}
       quad(...a,color);quad(...b,color);
     };
     rect(4.25,1.8,low,0xc7cac2);rect(5.5,2.45,cap-1.65,edge);
   }
   for(const j of [0,1,2,3,4,7,8])column(q[j]);
   // The adjoining approach viaduct is outside the nine documented spans.
   for(const f of [.25,.5,.75])column(q[0]*f);
   for(const s of [0,q[9]]){
     const p=site(s),h=grade(s);
     spanBox(at(s,-8,-.3),at(s,8,-.3),2,Math.max(h-ground(p)+2,3),concrete);
   }
   // 5 and 4 are the two river piers, each with a hollow inverted triangle.
   // The two arms blend into the deck. There are no posts across the opening.
   for(const [s,side] of [[q[5],-1],[q[6],1]]){
     const base=freewayFoot(site,s,ground,z,spanBox,edge);
     for(const dir of [-1,1]){
       const run=dir===side?63:80;
       const lift=grade(s)-base;
       function arch(d){
         const x=Math.abs(d-s),t=x/run,m=Math.min(1,x/35);
         const floor=grade(d)-2.78-(lift-2.78)*Math.pow(1-t,1.77);
         const inner=grade(d)-2.6-(lift-6.3)*Math.pow(1-m,1.14);
         const lower=Math.min(floor,inner-1.45*(1-smooth((x-29)/18)));
         const upper=x>=35?grade(d)-2.55:inner;
         const w=4.5+.8*smooth(x/40);
         return [z(site(d,-w),upper),z(site(d,w),upper),z(site(d,w),lower),z(site(d,-w),lower)];
       }
       sweep(dir<0?s-run:s,dir<0?s:s+run,arch,0xe5e6de,.85);
       // Rounded underside of the upper box over the triangular opening.
       function crown(d){
         const x=Math.abs(d-s),h=grade(d)-2.68-.95*Math.pow(1-x/35,1.6);
         return [at(d,-5.2,-2.3),at(d,5.2,-2.3),z(site(d,5.2),h),z(site(d,-5.2),h)];
       }
       sweep(dir<0?s-35:s,dir<0?s:s+35,crown,pale,1.4);
     }
   }
   // Transition to the two tunnel mouths. Keep the original terrain grid intact.
   sweep(q[9],last,s=>[at(s,-8.17,-.35),at(s,8.17,-.35),
     z(site(s,8.17),Math.min(ground(site(s,8.17))-1,grade(s)-1)),
     z(site(s,-8.17),Math.min(ground(site(s,-8.17))-1,grade(s)-1))],edge,1);
   const mouth=last,depth=15;
   const portal=(s,a,k=0)=>z(site(s,(7+k)*Math.cos(a)),grade(s)+3.1+(4.65+k)*Math.sin(a));
   for(let j=0;j<32;j++){
     const a=j*Math.PI/32,b=(j+1)*Math.PI/32;
     quad(portal(mouth,a),portal(mouth,b),portal(mouth,b,1.2),portal(mouth,a,1.2),ivory);
     quad(portal(mouth,a,1.2),portal(mouth,b,1.2),portal(mouth+depth,b,1.2),portal(mouth+depth,a,1.2),edge);
     quad(portal(mouth,a),portal(mouth,b),portal(mouth+depth,b),portal(mouth+depth,a),0x434d50);
     tri(at(mouth+depth,0),portal(mouth+depth,a),portal(mouth+depth,b),0x14202a);
   }
   for(const side of [-1,1]){
     const k=side===1?0:Math.PI;
     quad(at(mouth,7*side,-.4),portal(mouth,k),portal(mouth,k,1.2),at(mouth,8.2*side,-.4),ivory);
     for(const offset of [0,1.2]){
       quad(at(mouth,(7+offset)*side,-.3),portal(mouth,k,offset),
         portal(mouth+depth,k,offset),at(mouth+depth,(7+offset)*side,-.3),offset?edge:dark);
     }
     tri(at(mouth+depth,0),at(mouth+depth,7*side),portal(mouth+depth,k),0x14202a);
     for(let j=1;j<14;j+=3)band(mouth+j,mouth+j+1.6,side*5.7,.26,5.68,.15,0xfde1a2);
     for(const w of [side*6.3,side*1.85])band(mouth,mouth+depth,w,.16,.04,.04,0xbfbca3);
   }
   band(mouth,mouth+depth,0,14,.005,.42,0x48515b);
 }
 // Short connecting pavement visible in PHOTO2 between the tunnel approaches.
 const corners=[[S,24,-8],[S,14,-8],[N,48,8],[N,58,8]].map(([r,d,w])=>{
   const s=r.last-d;return z(r.site(s,w),r.grade(s)-.018*w);
 });
 const base=corners.map(([e,n,h])=>[e,n,Math.min(ground([e,n])-1,h-1)]);
 quad(...corners,0xb3a17b);
 for(const i of [1,3]){
   const j=(i+1)%4;
   quad(corners[i],corners[j],base[j],base[i],edge);
 }
}
