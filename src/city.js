// Scene-only context in TWD97 TM2. All offsets and model dimensions are metres.
function addCity(T,scene,reach,redraw){
 const data=@@CITY_DATA@@;
 const [east,north]=data.origin, frame=reach.frame;
 const local=([x,y])=>frame.local(east+x,north+y);
 const elevations=Float32Array.from({length:281*281},(_,i)=>reach.ground.geometry.attributes.position.getY(i));
 const ground=p=>frame.elevation(elevations,...local(p));
 const z=(p,h)=>[p[0],p[1],h];
 const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
 const colors=new Map(),objects={};
 let positions=[],rgb=[],deckUV=null;
 function tri(a,b,c,color){
   if(!colors.has(color))colors.set(color,new T.Color(color).toArray());
   for(const p of [a,b,c]){
     const [x,y]=local(p);
     positions.push(x,p[2],-y);rgb.push(...colors.get(color));
     if(deckUV){
       // Road coordinates are in metres along and across the actual alignment.
       if(color===asphalt||color===0x9a6649){
         if(p.road)deckUV.push(...p.road);
         else deckUV.push(x,y-beam.axis(x),2);
       }else deckUV.push(x+.43*p[2],y+.71*p[2],cement.has(color)?-1:0);
     }
   }
 }
 function quad(a,b,c,d,color){tri(a,b,c,color);tri(a,c,d,color)}
 function finish(id){
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
   g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
   g.computeVertexNormals();g.computeBoundingSphere();
   const mesh=new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
   if(deckUV){
     g.setAttribute('deckUV',new T.Float32BufferAttribute(deckUV,3));
     mesh.material.onBeforeCompile=shadeDeck;
     deckUV=[];
   }
   mesh.name=id;mesh.castShadow=mesh.receiveShadow=true;
   scene.add(mesh);objects[id]=mesh;positions=[];rgb=[];
 }
 // A vertical section swept between two stations. Point order is east, north, elevation.
 function spanBox(a,b,width,depth,color){
   const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);
   const u=len?dx/len:1,v=len?dy/len:0;
   function ring(p){
     return [[-1,0],[1,0],[1,1],[-1,1]].map(([k,f])=>
       [p[0]-v*k*width/2,p[1]+u*k*width/2,p[2]-f*depth]);
   }
   const r=ring(a),s=ring(b);
   for(let i=0;i<4;i++){const j=(i+1)%4;quad(r[i],s[i],s[j],r[j],color)}
   quad(...r,color);quad(...s.reverse(),color);
 }
 function post(p,base,top,width,color,thick=width){
   if(top<=base)return;
   spanBox([p[0]-thick/2,p[1],top],[p[0]+thick/2,p[1],top],width,top-base,color);
 }
 for(const [id,height,source,kind,rings] of data.buildings){
   const samples=rings[0].map(ground).sort((a,b)=>a-b);
   const base=samples[Math.floor(samples.length/2)],floor=samples[0]-1;
   const top=Math.max(base+height,samples[samples.length-1]+1);
   const walls=[0xe9e2d6,0xc9c8bf,0xdcd5c9,0xd4d3cc,0xe6d8bd][Math.abs(id)%5];
   const cap=kind==='temple'?0xb76749:[0xbebcb2,0xc6cdc9,0xb6bdbe,0xd6cfc1][Math.abs(id)%4];
   for(const ring of rings){
     const side=T.ShapeUtils.isClockWise(ring.map(p=>new T.Vector2(...p)))?-.045:.045;
     for(let i=0;i<ring.length;i++){
       const a=ring[i],b=ring[(i+1)%ring.length];
       const wall=(l,h,c)=>quad(z(a,l),z(b,l),z(b,h),z(a,h),c);
       if(kind==='roof'){wall(top-.5,top,cap);post(a,floor,top,.25,walls);continue}
       wall(floor,top,walls);
       const len=Math.hypot(b[0]-a[0],b[1]-a[1]);
       if(len<2.7||height<5)continue;
       const left=mix(a,b,.09),right=mix(a,b,.91);
       const off=(p,f)=>[p[0]+f*(b[1]-a[1])/len,p[1]-f*(b[0]-a[0])/len];
       const l=off(left,side),r=off(right,side);
       for(let h=top-2.35;h>base+.4;h-=3.2)
         quad(z(l,h),z(r,h),z(r,h+1.32),z(l,h+1.32),height>40?0x79909a:0x8b999c);
     }
   }
   const [shell,...holes]=rings.map(r=>r.map(p=>new T.Vector2(...p)));
   const roof=[shell,...holes].flat().map(p=>[p.x,p.y,top]);
   for(const [a,b,c] of T.ShapeUtils.triangulateShape(shell,holes))tri(roof[a],roof[b],roof[c],cap);
 }
 finish('buildings');
 const foreground={value:0};
 objects.buildings.material.onBeforeCompile=shader=>{
   shader.uniforms.foreground=foreground;
   shader.fragmentShader='uniform float foreground;\n'+shader.fragmentShader.replace('#include <color_fragment>',
     '#include <color_fragment>\nif(vViewPosition.z<foreground) discard;');
 };

 const suspension=suspensionReference();
 function wall(crest,dyke){
   const w=dyke?3.4:1;
   for(let i=1;i<crest.length;i++){
     const a=crest[i-1],b=crest[i];
     spanBox(a,b,w,2.8,dyke?0xb6a887:0x969792);
     spanBox(z(a,a[2]+.09),z(b,b[2]+.09),w+.15,.17,dyke?0xe1d1ab:0xd0cec1);
   }
 }
 // The east footway is also mapped as a dyke. Join its cap flush with
 // the landing instead of drawing a second, higher path across the steps.
 let eastCrest;
 for(const [id,kind,line] of data.walls){
   const dyke=kind==='dyke';
   const crest=line.map(p=>z(p,ground(p)+(dyke?.58:1.15)));
   if(id===216574474)eastCrest=crest;
   else wall(crest,dyke);
 }
 finish('dykes');
 wall(eastCrest,true);finish('pathOld');
 for(const side of [-1,1]){
   const w=side===1?7.25:-5.2;
   const points=eastCrest.filter(p=>side*(suspension.cross(p)-w)>4.5);
   if(side>0)points.reverse();
   // Sweep the end section normal to the platform edge and the remote
   // section normal to the next dyke segment to close both outside corners.
   const [a,b]=points,len=Math.hypot(b[0]-a[0],b[1]-a[1]);
   for(const [width,dh,depth,color] of [[3.4,-.09,2.8,0xb6a887],[3.55,0,.17,0xe1d1ab]]){
     const edge=(k,d)=>z(suspension.site(196.55+k*width,w),suspension.hEast+dh-d);
     const tip=(k,d)=>[a[0]+k*width*side*(b[1]-a[1])/len,a[1]-k*width*side*(b[0]-a[0])/len,a[2]+dh+.09-d];
     const ring=[[-.5,0],[.5,0],[.5,depth],[-.5,depth]];
     for(const [i,r] of ring.entries()){
       const t=ring[(i+1)%4];quad(edge(...r),edge(...t),tip(...t),tip(...r),color);
     }
   }
   wall(points,true);
 }
 finish('pathNew');
 const {pathOld,pathNew}=objects;
 delete objects.pathOld;delete objects.pathNew;
 for(const [i,p] of data.trees.entries()){
   const h=ground(p),r=1.7+i%4*.34;
   post(p,h-.4,h+3,.4,0x725639);
   const at=j=>[p[0]+r*Math.cos(j*Math.PI/4),p[1]+r*Math.sin(j*Math.PI/4),h+3.8];
   for(let j=0;j<8;j++)for(const end of [2,4.3+r])
     tri(at(j),at(j+1),z(p,h+end),[0x47795a,0x50734a,0x659051][i%3]);
 }
 finish('trees');

 const concrete=0xc9c8be,asphalt=0x555f69,steel=0x56716e,ivory=0xf4edd8;
 const cement=new Set([concrete,0xe7e5d9,0xb9bfbb,0xe5e6de,0xc7cac2,0xbabbb3,0xc1c1b8,0xb2b6b3]);
 const beam=beamReference(),realistic={value:1};
 // One seeded mipmapped noise channel, shared by every bridge. Filtering
 // suppresses subpixel aggregate and timber grain in the distant views.
 const pixels=new Uint8Array(256*256);
 let seed=6037;
 for(let i=0;i<pixels.length;i++){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;pixels[i]=seed>>>24;
 }
 const grain=new T.DataTexture(pixels,256,256,T.RedFormat);
 grain.wrapS=grain.wrapT=T.RepeatWrapping;
 grain.magFilter=T.LinearFilter;grain.minFilter=T.LinearMipmapLinearFilter;
 grain.generateMipmaps=true;grain.anisotropy=4;grain.needsUpdate=true;
 function shadeDeck(shader){
   shader.uniforms.deckOn=realistic;
   shader.uniforms.deckGrain={value:grain};
   shader.vertexShader='attribute vec3 deckUV; varying vec3 vDeck;\n'+shader.vertexShader.replace(
     '#include <begin_vertex>','#include <begin_vertex>\nvDeck=deckUV;');
   shader.fragmentShader=`varying vec3 vDeck;
     uniform sampler2D deckGrain;
     uniform float deckOn;
     float grit(vec2 q){return texture2D(deckGrain,q/256.).r*2.-1.;}
   `+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   if(deckOn>.5 && abs(vDeck.z)>.5){
     vec2 p=vDeck.xy;
     float kind=vDeck.z, s=p.x, w=p.y;
     float patina=grit(p*vec2(.071,.19)+38.);
     float fleck=grit(p*vec2(1.5,2.5));
     float sand=grit(p*16.);
     if(kind<0.){
       diffuseColor.rgb*=.94+.046*patina+.037*fleck+.08*sand;
     }else if(abs(kind-3.)<.5){
       // The suspension bridge has a timber-coloured walking surface.
       float closeUp=1.-smoothstep(.055,.24,fwidth(s));
       float joint=1.-smoothstep(.0,.08,abs(fract(s/.24)-.5));
       float wood=grit(p*vec2(19.,.85)+patina*.6);
       diffuseColor.rgb=vec3(.284,.167,.095)*(.98+.14*patina+.1*fleck+.17*wood-.38*joint*closeUp);
     }else{
       // PHOTO2 medians over the freeway and route 110 differ by about
       // 10 sRGB levels. Preserve lane paint, expansion joints and shadows.
       bool cityRoad=abs(kind-2.)<.5||abs(kind-5.)<.5;
       vec3 baseTone=cityRoad?vec3(.194,.165,.160):vec3(.16,.141,.142);
       float fade=1.,spacing=3.70,offset=0.,edge=6.1;
       if(kind<1.5)fade=smoothstep(-30.,0.,s);
       else if(kind<2.5){
         spacing=4.05;offset=2.865;edge=12.95;
         fade=smoothstep(${beam.first-18},${beam.first},s)*(1.-smoothstep(${beam.last},${beam.last+18},s));
       }else if(kind<4.5){spacing=3.77;offset=1.88;edge=7.;}
       else if(kind<5.5){spacing=6.1;offset=3.05;edge=11.8;}
       else {spacing=3.4;offset=1.7;edge=3.;}
       float blur=fwidth(w), drift=.10*grit(vec2(s*.035,w*.15)+7.);
       float lane=mod(abs(w)+drift-offset+spacing*.5,spacing)-spacing*.5;
       float wear=1.-smoothstep(.055,.49+blur*.35,abs(abs(lane)-.87));
       wear*=(1.-smoothstep(.25,1.4,blur))*(1.-smoothstep(edge-.62,edge,abs(w)));
       float shoulder=smoothstep(edge-.52,edge+.63,abs(w));
       float stain=grit(p*vec2(.26,1.36)+17.);
       float value=1.+.076*patina+.052*stain+.073*fleck+.21*sand;
       value-=wear*(.127+.055*stain)+shoulder*.12;
       diffuseColor.rgb=mix(diffuseColor.rgb,baseTone*value,fade);
     }
   }`);
 }
 function setRealistic(on){
   const next=Number(!!on);
   if(next!==realistic.value){realistic.value=next;redraw();}
 }
 deckUV=[];
 // Local station and normal along each mapped centerline, shared by deck, piers and rails.
 function crossing(id,type,width){
   const line=data.bridges[id],s=[0];
   for(let i=1;i<line.length;i++)s.push(s[i-1]+Math.hypot(...line[i].map((v,k)=>v-line[i-1][k])));
   const length=s.at(-1),start=ground(line[0]),end=ground(line.at(-1));
   const freeway=type==='arch',susp=type==='suspension',road=type==='beam';
   function pt(d){
     d=Math.max(0,Math.min(length,d));
     let i=1;while(s[i]<d)i++;
     return mix(line[i-1],line[i],(d-s[i-1])/(s[i]-s[i-1]));
   }
   function deck(d){
     const t=d/length;
     if(susp)return 26.5+.5*t-.9*Math.sin(t*Math.PI);
     if(road)return 26+1.45*Math.sin(t*Math.PI);
     return start+(end-start)*t+(freeway?10:2.5)*Math.sin(t*Math.PI)+.27;
   }
   function at(d,w=0,h=0){
     const a=pt(d-5),b=pt(d+5),p=pt(d),ang=Math.atan2(b[1]-a[1],b[0]-a[0]);
     const q=[p[0]-w*Math.sin(ang),p[1]+w*Math.cos(ang),deck(d)+h];
     q.road=[d,w,susp?3:road?5:freeway?(id===106304869?1:4):6];
     return q;
   }
   function strip(w,b,h,depth,color,step=6){
     for(let d=0;d<length;d+=step){
       const e=Math.min(length,d+step),A=at(d,w-b/2,h),B=at(e,w-b/2,h),C=at(e,w+b/2,h),D=at(d,w+b/2,h);
       quad(A,B,C,D,color);
       if(depth){
         const [a,b0,c,d0]=[A,B,C,D].map(p=>{
           const q=z(p,p[2]-depth);q.road=p.road;return q;
         });
         quad(a,d0,c,b0,color);quad(a,b0,B,A,color);quad(d0,D,C,c,color);
         if(!d)quad(a,A,D,d0,color);
         if(e===length)quad(b0,c,C,B,color);
       }
     }
   }
   strip(0,width,0,susp?.4:.92,susp?0x9a6649:concrete);
   const carriage=width-(road?5.6:1.2);
   if(!susp){
     strip(0,carriage,.035,0,asphalt);
     for(const side of [-1,1])strip(side*(carriage/2-.45),.18,.07,0,ivory);
     if(road)strip(0,.85,.38,.36,ivory);
     else if(!freeway)strip(0,.2,.07,0,0xf3c555);
     const lanes=freeway?(id===106304869?3:4):4;
     for(let k=1;k<lanes;k++){
       if(!freeway&&k===2)continue;
       const w=carriage*(k/lanes-.5);
       for(let d=0;d<length-4;d+=10)spanBox(at(d,w,.075),at(d+4,w,.075),.16,.025,ivory);
     }
     strip(0,width*.75,-.89,road?1.35:1.65,0xb8b9b2);
   }
   for(const side of [-1,1]){
     const w=side*(width/2-.14);
     strip(w,susp?.12:.32,1.13,susp?.13:1.15,susp?0xc5693c:ivory);
     if(susp)strip(w,.09,.55,.08,steel);
   }
   if(susp){
     const margin=(length-186.6)/2;
     for(const d of [0,length]){
       const p=pt(d);
       spanBox(at(d,-2,-.38),at(d,2,-.38),1.8,Math.max(1,deck(d)-ground(p)+1),concrete);
     }
     for(const d of [margin,length-margin]){
       for(const side of [-1,1]){
         const p=at(d,side*2.65);
         post(p,ground(p)-2,p[2]+20,1.55,0xd9e6d2,2);
         post(p,p[2]+19,p[2]+20.5,2.25,steel);
       }
       for(const h of [5.5,17.7])spanBox(at(d,-3.2,h),at(d,3.2,h),1.55,1.35,0xd9e6d2);
     }
     for(const side of [-1,1]){
       const cable=t=>at(margin+t*186.6,side*2.65,3.7+16.5*(2*t-1)**2);
       for(let j=0;j<62;j++){
         const t=j/62,p=cable(t),a=at(margin+t*186.6,side*1.7);
         spanBox(p,cable((j+1)/62),.27,.27,0x8eb1a9);
         spanBox(a,p,.105,.12,steel);
         post(a,a[2],a[2]+1.13,.105,steel);
       }
     }
     return;
   }
   function pier(d,arch=false){
     const p=pt(d),bottom=ground(p)-3,top=deck(d)-(arch?19:2.6);
     if(road){
       for(const w of [-9,0,9]){
         const foot=at(d,w);
         post(foot,ground(foot)-2,top,2,concrete,2.4);
       }
     }else post(p,bottom,top,arch?8:4,concrete,arch?5:3);
     spanBox(at(d,-width*.42,top-deck(d)+.35),at(d,width*.42,top-deck(d)+.35),3.5,2,concrete);
   }
   if(freeway){
     // Both east abutments meet the two OSM Bitan Tunnel centerline endpoints.
     const face=length-3;
     for(const w of [-8.2,8.2])post(at(face,w),end-2,end+6.8,1.3,concrete,1.6);
     spanBox(at(face,-8.8,7),at(face,8.8,7),2.1,1,concrete);
     quad(at(face+.6,-8.1),at(face+.6,8.1),at(face+.6,8.1,6.2),at(face+.6,-8.1,6.2),0x273640);
     let mid=0;
     for(let d=1;d<length;d++)if(Math.abs(pt(d)[0]-105)<Math.abs(pt(mid)[0]-105))mid=d;
     const stops=[mid-180,mid-80,mid+80,mid+180];
     stops.forEach((d,i)=>pier(d,i===1||i===2));
     for(let i=0;i<3;i++){
       const a=stops[i],b=stops[i+1];
       const arch=t=>at(a+(b-a)*t,0,-2.28-16.5*(2*t-1)**2);
       if(i!==1){
         const d=i===0?a:b;
         post(pt(d),Math.min(ground(pt(d))-2,deck(d)-20),deck(d)-2.35,9,concrete,4);
       }
       for(let j=0;j<36;j++){
         const p=arch(j/36);
         spanBox(p,arch((j+1)/36),9.5,2.35,0xd6d3c9);
         if(j%6===0&&j)post(p,p[2]-.5,deck(a+(b-a)*j/36)-2,6,concrete,1.7);
       }
     }
     for(let d=stops[0]-44;d>15;d-=44)pier(d);
     for(let d=stops[3]+44;d<length-15;d+=44)pier(d);
   }else for(let i=1;i<10;i++)pier(length*i/10);
 }
 crossing(772191745,'beam',30);
 finish('beamOld');
 buildBitanBridge({frame,ground,quad,spanBox,z,east,north,concrete,asphalt,ivory});
 finish('beamNew');
 buildBitanBridge({frame,ground,quad,spanBox,z,east,north,concrete,asphalt,ivory},true);
 finish('pierSection');
 const pierSection=objects.pierSection;delete objects.pierSection;
 let cutaway=false;
 const oldBeam=objects.beamOld,newBeam=objects.beamNew;
 delete objects.beamOld;delete objects.beamNew;
 crossing(106304869,'arch',16.25);crossing(106308593,'arch',16.25);
 finish('freewayOld');
 const routes=bitanFreeway(data);
 // Pass the freeway's existing arc length and offset through to its vertices.
 const deckRoutes=routes.map(r=>({...r,site:(s,w=0)=>{
   const p=r.site(s,w);p.road=[s,w,1];return p;
 }}));
 const deckPoint=(p,h)=>{const q=z(p,h);q.road=p.road;return q};
 buildFreeway(deckRoutes,{ground,quad,tri,spanBox,z:deckPoint,concrete,ivory,asphalt});
 finish('freewayNew');
 for(const r of routes)for(const i of [5,6])freewayFoot(r.site,r.supports[i],ground,z,spanBox,0xb9bfbb);
 finish('freewayFeet');
 const freewayFeet=objects.freewayFeet;delete objects.freewayFeet;
 const oldArch=objects.freewayOld,newArch=objects.freewayNew;
 delete objects.freewayOld;delete objects.freewayNew;
 const archVisible={value:0};
 // Clip only terrain fragments within the short entrance barrels.
 const cuts=routes.map(r=>{
   const approach=[];
   for(let b=r.last;b>r.supports[9]-4;b-=12){
     const [e,n]=local(r.point(b-12)),[u,v]=local(r.point(b));
     approach.push(`{
       vec2 tangent=normalize(vec2(${(u-e).toFixed(6)},${(v-n).toFixed(6)}));
       vec2 rel=vec2(landPos.x,-landPos.z)-vec2(${e.toFixed(6)},${n.toFixed(6)});
       float along=dot(rel,tangent);
       if(along>-.55 && along<13.05 && abs(dot(rel,vec2(-tangent.y,tangent.x)))<7.83
         && landPos.y>${(r.grade(b-12)-.44).toFixed(5)} && landPos.y<${(r.grade(b)+7).toFixed(5)})discard;
     }`);
   }
   const [x,y]=local(r.mouth),[x1,y1]=local(r.point(r.last+1));
   return approach.join('\n')+`{
    vec2 axis=normalize(vec2(${(x1-x).toFixed(7)},${(y1-y).toFixed(7)}));
    vec2 q=vec2(landPos.x,-landPos.z)-vec2(${x.toFixed(5)},${y.toFixed(5)});
    float s=dot(axis,q),w=dot(vec2(-axis.y,axis.x),q);
    float h=landPos.y-${r.grade(r.last).toFixed(5)}+.018*w;
    if(s>-5. && s<15. && abs(w)<7.12 && h>-.4 && h<8. &&
       (s<0. || h<3.2+4.8*sqrt(max(0.,1.-w*w/50.7))))discard;
   }`;
 }).join('\n');
 crossing(41612547,'suspension',3.5);
 finish('suspOld');
 const oldSusp=objects.suspOld;
 delete objects.suspOld;
 buildSuspension(suspension,{ground,quad,spanBox,z,post});
 finish('bridges');
 crossing(106308561,'street',8);
 finish('streets');
 deckUV=null;

 const tex=new T.TextureLoader().load('data:image/png;base64,@@ROAD_IMG@@',redraw);
 tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
 const enabled={value:1},mat=reach.ground.material,base=mat.onBeforeCompile;
 mat.onBeforeCompile=(shader,r)=>{
   base(shader,r);
   shader.uniforms.streetMap={value:tex};shader.uniforms.streetOn=enabled;
   shader.uniforms.archVisible=archVisible;
   shader.fragmentShader='uniform float archVisible;\n'+shader.fragmentShader.replace('#include <color_fragment>',
     '#include <color_fragment>\nif(archVisible>.5){'+cuts+'}\n');
   shader.vertexShader='varying vec2 streetUV;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nstreetUV=uv;');
   shader.fragmentShader='uniform sampler2D streetMap; uniform float streetOn; varying vec2 streetUV;\n'+shader.fragmentShader.replace('#include <alphamap_fragment>',`#include <alphamap_fragment>
     if(streetOn>.5){
       vec4 road=texture2D(streetMap,streetUV);
       diffuseColor.rgb=mix(diffuseColor.rgb,road.rgb,road.a);
     }`);
 };
 mat.needsUpdate=true;
 let closeUp=false,previous=true,improved=cParams.get('beam')!=='before';
 let corrected=cParams.get('arch')!=='before';
 let modern=cParams.get('susp')!=='before';
 function showSuspension(){
   $('suspBefore').setAttribute('aria-pressed',String(!modern));
   $('suspAfter').setAttribute('aria-pressed',String(modern));
   $('suspNote').textContent=modern?'塔距 200 m。依 A-016 與正射影像定位。橋面縱坡、主索垂度及階梯配置為推估。':'原塔距 186.6 m，橋面跨中下凹，兩岸未建銜接步道。';
 }
 showSuspension();
 for(const id of ['suspBefore','suspAfter'])$(id).onclick=()=>{
   modern=id==='suspAfter';
   for(const key of ['terrain','cityOn','bridges'])if(!$(key).checked)$(key).click();
   showSuspension();sync();redraw();
 };
 $('suspMarks').onchange=redraw;
 function showArch(){
   $('archBefore').setAttribute('aria-pressed',String(!corrected));
   $('archAfter').setAttribute('aria-pressed',String(corrected));
   $('archNote').textContent=corrected?'依 A-015 分向取高程。主跨 160 m，4、5 號主墩位置以跨距推估。':'舊版由兩端地形加正弦曲線推估橋面，以同一東距決定雙向跨中。';
 }
 showArch();
 for(const id of ['archBefore','archAfter'])$(id).onclick=()=>{
   corrected=id==='archAfter';
   for(const key of ['terrain','cityOn','bridges'])if(!$(key).checked)$(key).click();
   showArch();sync();redraw();
 };
 $('archMarks').onchange=redraw;
 const beamState=()=>{
   $('beamBefore').setAttribute('aria-pressed',String(!improved));
   $('beamAfter').setAttribute('aria-pressed',String(improved));
   $('beamNote').textContent=improved?'按 A-015 伸縮縫推估墩軸，河段橋面約 EL 26.21–26.77 m。兩端引道漸接地形。':'原模型將 9 排墩等距配置，橋面採 EL 26.00–27.45 m 正弦曲線，無引道過渡。';
 };
 beamState();
 function chooseBeam(on){
   improved=on;
   for(const id of ['terrain','cityOn','bridges'])if(!$(id).checked)$(id).click();
   beamState();sync();redraw();
 }
 $('beamBefore').onclick=()=>chooseBeam(false);
 $('beamAfter').onclick=()=>chooseBeam(true);
 function sync(active=$('terrain').checked){
   pierSection.visible=active&&cutaway===true;
   freewayFeet.visible=active&&cutaway==='fwy';
   const on=active&&$('cityOn').checked;
   for(const [key,mesh] of Object.entries(objects)){
     $(key).disabled=!on;mesh.visible=on&&$(key).checked;
   }
   enabled.value=Number(objects.streets.visible);
   oldBeam.visible=objects.bridges.visible&&!improved;
   newBeam.visible=(objects.bridges.visible||freewayFeet.visible)&&improved;
   newArch.visible=objects.bridges.visible&&corrected;
   oldArch.visible=objects.bridges.visible&&!corrected;
   archVisible.value=Number(newArch.visible);
   $('osmCredit').hidden=!Object.values(objects).some(m=>m.visible);
   oldSusp.visible=objects.bridges.visible&&!modern;
   objects.bridges.visible=objects.bridges.visible&&modern;
   pathNew.visible=objects.dykes.visible&&objects.bridges.visible;
   pathOld.visible=objects.dykes.visible&&!objects.bridges.visible;
 }
 for(const key of ['cityOn',...Object.keys(objects)])$(key).onchange=()=>{
   if(!$('terrain').checked)$('terrain').click();
   sync();redraw();
 };
 function focus(j){
   const detail=j>=4&&j<=8||j===15;
   if(detail!==closeUp){
     if(detail){previous=$('cityOn').checked;$('cityOn').checked=false}
     else $('cityOn').checked=previous;
     closeUp=detail;
   }
   sync();
 }
 function names(){
   if(!objects.bridges.visible&&!oldSusp.visible)return [];
   if(basinView===13){
     if(!$('suspMarks').checked)return [];
     const [a,b]=data.bridges[41612547];
     return ['西端','跨中','東端'].map((label,i)=>{
       const t=i/2,s=suspension.start+t*suspension.length;
       const [x,y]=local(modern?suspension.site(s):mix(a,b,t));
       const h=modern?suspension.deck(s):26.5+.5*t-.9*Math.sin(Math.PI*t);
       return [label+' · '+(h+1e-9).toFixed(2)+' m',x,h,-y,'bridgeName'];
     });
   }
   if(basinView===12){
     if(!$('archMarks').checked||!corrected)return [];
     return routes.flatMap(r=>[5,6,4,7,0,9].map(i=>{
       const s=r.supports[i],[x,y]=local(r.point(s)),h=r.grade(s);
       return [(10-i)+r.dir+' · '+h.toFixed(2)+' m',x,h,-y,'bridgeName'];
     }));
   }
   if(basinView===11){
     if(!$('beamMarks').checked)return [];
     const ref=beamReference(),[a,b]=data.bridges[772191745].map(local);
     return ref.joints.map((s,i)=>{
       const t=(i+1)/10,[x,y]=improved?[s,ref.axis(s)]:mix(a,b,t);
       const h=improved?ref.grade(x):26+1.45*Math.sin(t*Math.PI);
       return ['P'+(i+1)+' · '+h.toFixed(2)+' m',x,h,-y,'bridgeName'];
     });
   }
   return [['市道 110 碧潭大橋',66,567,27],['國道 3 號碧潭橋',103,325,corrected?40:47],['碧潭吊橋',124,52,27]]
     .map(([name,e,n,h])=>{const [x,y]=local([e,n]);return [name,x,h,-y,'bridgeName']});
 }
 $('beamMarks').onchange=redraw;
 return {focus,sync,names,foreground,setRealistic,cut(v){cutaway=v;sync()}};
}
