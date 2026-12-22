// A-016 and PHOTO2, TWD97 TM2 offsets in m. Station zero is the western tower.
// Span, walking surface and adjacent paths are independent of the DEM mesh.
function suspensionReference(){
 const u=199.4/Math.hypot(199.4,17.8),v=17.8/Math.hypot(199.4,17.8);
 const site=(s,w=0)=>[25.2+u*s-v*w,41.2+v*s+u*w];
 const cross=([e,n])=>(n-41.2)*u-(e-25.2)*v;
 const span=200,length=186.6,start=(span-length)/2,end=span-start;
 const hWest=26.45,hEast=25.94,rise=20,sag=15.5,camber=1.15;
 const deck=s=>{
   const t=Math.max(0,Math.min(1,(s-start)/length));
   return hWest+(hEast-hWest)*t+4*camber*t*(1-t);
 };
 // A sag measured from the saddle chord, independent of the deck camber.
 function main(s){
   if(s<0||s>span)return (s<0?hWest:hEast)+rise-24.32*Math.max(-s,s-span)/52;
   const t=s/span;
   return hWest+(hEast-hWest)*t+rise-4*sag*t*(1-t);
 }
 const strand=s=>3.3-1.22*4*s*(span-s)/(span*span);
 const stations=Array.from({length:94},(_,i)=>start+length*i/93);
 return {site,cross,span,length,start,end,hWest,hEast,rise,sag,camber,deck,main,strand,stations};
}

// All routes run from landing to street or footpath. The final strip conforms
// to the existing terrain. The tread count and intermediate heights are visual estimates.
function suspensionPaths(ref,ground){
 const {site,hWest,hEast}=ref;
 function route(id,from,to,width,h0,h1,count,steps,cross=false){
   function section(t){
     // West stair turns towards the riverside trail. Keep its last
     // tread approximately parallel to the local contours at the foot.
     if(cross){
       const dy=to[1]-from[1],dx=to[0]-from[0],power=dy/dx;
       const s=from[0]+dx*t**power,w=from[1]+dy*t;
       const a=Math.atan(t**(power-1));
       return [-.5,0,.5].map(k=>site(s+k*width*Math.cos(a),w-k*width*Math.sin(a)));
     }
     const s=from[0]+(to[0]-from[0])*t,w=from[1]+(to[1]-from[1])*t;
     return [-.5,0,.5].map(k=>site(s,w+k*width));
   }
   const nodes=Array.from({length:count+1},(_,i)=>{
     const t=i/count,pts=section(t);
     const level=Math.max(h0+(h1-h0)*t,...pts.map(p=>ground(p)+.06));
     return {pts,level};
   });
   // Keep the approach going downhill and limit abrupt transitions above steep banks.
   for(let i=count-1;i>0;i--)nodes[i].level=Math.max(nodes[i].level,nodes[i+1].level);
   if(steps)for(let i=1;i<=count;i++)nodes[i].level=Math.max(nodes[i].level,nodes[i-1].level-.176);
   const dist=Math.hypot(to[0]-from[0],to[1]-from[1]);
   const tail=section(1+(cross?.43:.95)/dist);
   // Break the slope at the last riser. The toe follows the local crossfall
   // and ends just above the DEM so it remains visible in the renderer.
   if(steps)nodes.push({pts:section(1+(cross?.23:.34)/dist),level:nodes.at(-1).level});
   const foot=nodes.at(-1);
   foot.toe=foot.pts.map(pt=>Math.max(ground(pt)+.055,foot.level-(steps?.13:0)));
   tail.forEach(pt=>pt[2]=ground(pt)+.035);
   return {id,steps,nodes,tail};
 }
 return [
   route('西岸路口',[-1.25,0],[-17.9,1.55],3.8,hWest,25.81,32,false),
   route('西岸北階',[2.4,4.3],[3.55,15.1],1.8,hWest,19.94,41,true,true),
   route('東岸新店路',[203.7,.85],[215,1.05],3.5,hEast,23.01,19,true),
   route('東岸河濱北階',[194.7,6.2],[180.6,6.2],1.8,hEast,20.46,33,true),
   route('東岸河濱南階',[194.7,-4.1],[180.4,-4.1],1.8,hEast,20.58,35,true)
 ];
}

function buildSuspension(ref,{ground,quad,spanBox,z,post}){
 const {site,span,start,end,deck,main,strand,stations,hWest,hEast}=ref;
 const white=0xe7e5d9,edge=0xb9bfbb,base=0xc1c1b8,cable=0x252d31,iron=0x485354;
 const red=0xb43a32,grille=0xe4e4da;
 const p=(s,w,h)=>z(site(s,w),h),at=(s,w,d=0)=>p(s,w,deck(s)+d);
 // Oriented tubes, including vertical hangers. Widths are graphic approximations.
 function tube(a,b,r,color,n=6){
   const x=b[0]-a[0],y=b[1]-a[1],v=b[2]-a[2],len=Math.hypot(x,y,v),d=Math.hypot(x,y);
   if(len<1e-5)return;
   const ux=d?x/d:1,uy=d?y/d:0;
   function offset(i){
     const t=2*Math.PI*i/n,c=r*Math.cos(t),h=r*Math.sin(t);
     return [-uy*c-ux*h*v/len,ux*c-uy*h*v/len,h*d/len];
   }
   let A,B;
   for(let i=0;i<=n;i++){
     const q=offset(i),C=q.map((v,j)=>a[j]+v),D=q.map((v,j)=>b[j]+v);
     if(i)quad(A,B,D,C,color);
     A=C;B=D;
   }
 }
 function slab(a,b,c,d,depth,mat){
   const upper=[a,b,c,d],lower=upper.map(pt=>z(pt,pt[2]-depth));
   quad(a,b,c,d,mat);quad(...lower,iron);
   for(let i=0;i<4;i++){
     const j=(i+1)%4;
     quad(upper[i],upper[j],lower[j],lower[i],edge);
   }
 }
 function plaza(a,b,w1,w2,h){
   const pts=[p(a,w1,h),p(b,w1,h),p(b,w2,h),p(a,w2,h)];
   slab(...pts,h-Math.min(...pts.map(ground))+.75,base);
   for(let s=a+.75;s<b-.04;s+=.75)
     spanBox(p(s,w1,h+.004),p(s,w2,h+.004),.02,.018,0x85877f);
 }
 plaza(-1.25,4.65,-4.3,4.3,hWest);
 plaza(4.65,start,-2.15,2.15,hWest);
 plaza(end,194.7,-2.15,2.15,hEast);
 plaza(194.7,201.2,-5.2,7.25,hEast);
 plaza(201.2,203.7,-2.3,3.1,hEast);
 for(const route of suspensionPaths(ref,ground)){
   const {nodes,tail,steps}=route;
   for(let i=0;i<nodes.length;i++){
     const a=nodes[i],b=nodes[i+1],h=a.level;
     const near=k=>z(a.pts[k],b?h:a.toe[k]);
     const far=k=>b?z(b.pts[k],steps?h:b.level):tail[k];
     const depth=h-Math.min(...a.pts.map(ground),...(b?b.pts:tail).map(ground))+.45;
     for(const k of [0,1])slab(near(k),far(k),far(k+1),near(k+1),depth,steps?white:base);
     if(!steps||!b)continue;
     spanBox(far(0),far(2),.048,.044,0x797a72);
     for(const k of [0,2]){
       const rail=z(a.pts[k],h+1);
       tube(rail,z(b.pts[k],b.level+1),.042,iron);
       if(i%3===0)tube(near(k),rail,.04,iron);
       if(i===nodes.length-2)tube(z(b.pts[k],b.level),z(b.pts[k],b.level+1),.04,iron);
     }
   }
 }
 for(const s of [0,span]){
   // Tapered tower legs, two X panels and saddles. Dimensions other than
   // the 20 m rise are interpreted from site photographs.
   function leg(side,h,ws,ds){
     const w=side*(3.72-.42*h/20);
     return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>at(s+i*ds/2,w+j*ws/2,h));
   }
   for(const side of [-1,1]){
     const a=leg(side,.4,1.38,1.78),b=leg(side,19.85,1.06,1.32);
     for(let i=0;i<4;i++)quad(a[i],a[(i+1)%4],b[(i+1)%4],b[i],white);
     quad(...b,white);
     const foot=at(s,side*3.71),top=at(s,side*3.3);
     post(foot,ground(foot)-1.8,foot[2]+1.12,1.76,edge,2.1);
     post(foot,foot[2]+1.1,foot[2]+1.34,1.89,white,2.19);
     post(top,top[2]+19.52,top[2]+19.9,1.52,edge,1.85);
     post(top,top[2]+19.9,top[2]+20.37,.74,iron,1.45);
     for(const [lo,hi] of [[7.25,13.35],[13.35,19.33]]){
       const A=at(s,side*(3.72-.021*lo),lo+.32),B=at(s,-side*(3.72-.021*hi),hi+.32);
       spanBox(A,B,.53,.65,white);
     }
   }
   for(const h of [7.25,13.35,19.33]){
     const w=3.72-.021*h;
     spanBox(at(s,-w,h+.38),at(s,w,h+.38),1.13,.76,white);
     spanBox(at(s,-w,h+.45),at(s,w,h+.45),1.24,.09,edge);
   }
 }
 const wood=(s,w)=>{const pt=at(s,w);pt.road=[s,w,3];return pt};
 for(const [i,s] of stations.entries()){
   const b=stations[i+1];
   spanBox(at(s,-2.24,-.27),at(s,2.24,-.27),.19,.26,edge);
   if(!b)continue;
   slab(wood(s,-1.75),wood(b,-1.75),wood(b,1.75),wood(s,1.75),.14,0x9a6649);
   for(const side of [-1,1]){
     const w=1.65*side;
     spanBox(at(s,w,-.12),at(b,w,-.12),.22,.24,iron);
     tube(at(s,w,1.18),at(b,w,1.18),.069,red,8);
     for(const h of [.12,.52,.96])spanBox(at(s,w,h),at(b,w,h),.044,.046,grille);
     for(let j=1;j<=10;j++){
       const v=s+(b-s)*j/11;
       for(const [a,d] of [[-.014,.014],[.014,-.014]])
         quad(at(v-.015,w+a,.1),at(v+.015,w+d,.1),at(v+.015,w+d,1.15),at(v-.015,w+a,1.15),grille);
     }
   }
 }
 for(const side of [-1,1]){
   const axis=s=>p(s,side*strand(s),main(s));
   const wind=s=>at(s,side*(2.26+3.45*((s-100)/(100-start))**2),-1.36);
   tube(at(2.8,side*4.1,-1.67),wind(start),.061,cable);
   tube(at(196,side*3.8,-1.67),wind(end),.061,cable);
   tube(p(-52,side*3.3,main(-52)),axis(0),.14,cable,8);
   tube(axis(span),p(span+52,side*3.3,main(span+52)),.14,cable,8);
   let last=0;
   for(const [i,s] of stations.entries()){
     tube(axis(last),axis(s),.14,cable,8);last=s;
     const upper=axis(s),lower=at(s,side*2.12,-.39);
     tube(lower,upper,.043,iron);
     post(upper,upper[2]-.19,upper[2]+.15,.29,0x525955,.15);
     tube(at(s,side*1.65),at(s,side*1.65,1.19),.059,red);
     if(i%2===0||s===end)tube(lower,wind(s),.028,iron,4);
     if(i)tube(wind(stations[i-1]),wind(s),.061,cable);
   }
   tube(axis(end),axis(span),.14,cable,8);
   for(const [a,b] of [[start,4.65],[end,194.7]]){
     tube(at(a,side*1.65,1.18),at(b,side*1.65,1.18),.069,red);
     tube(at(b,side*1.65),at(b,side*1.65,1.18),.059,red);
     for(const h of [.16,.63])tube(at(a,side*1.65,h),at(b,side*1.65,h),.033,grille);
     const outer=side*(b<100?4.2:side>0?5.3:3.2);
     for(const h of [.48,1.08])tube(at(b,side*1.65,h),at(b,outer,h),.045,iron);
     for(const w of [outer,(side*1.65+outer)/2])tube(at(b,w),at(b,w,1.08),.04,iron);
   }
 }
}
