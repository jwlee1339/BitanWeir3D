// Lateral coordinates for the animated streaks. Sample only connected water
// triangles on horizontal rows. Smooth the occupied width before integration so
// that strands bend around bars and converge in constrictions. This is a
// texture parameterisation, not a two-dimensional velocity solution.
function streakCoordinates(T,geometry,downstream,stageEL,bridgeRise,attribute='strand',outlet=null){
  const {position:p,sizes:s,flow:f}=geometry.attributes;
  const mapped=downstream&&outlet?.estimated;
  if(mapped&&geometry.userData.chart)return geometry.userData.chart;
  if(!mapped&&geometry.hasAttribute(attribute))return;
  const step=mapped?1:2,cols=(mapped?700:600)/step,rows=mapped?1190:520;
  const col=x=>(x+(mapped?400:300))/step,row=z=>((downstream?0:760)-z)/step;
  const wet=new Float32Array(cols*rows);
  function depth(i){
    if(downstream)return s.getX(i)-p.getY(i);
    return s.getZ(i)>stageEL?-1:stageEL+bridgeRise*f.getZ(i)-p.getY(i);
  }
  for(let a=0;a<p.count;a+=3){
    const x=[],y=[],d=[];
    for(let j=a;j<a+3;j++){
      x.push(col(p.getX(j)));y.push(row(p.getZ(j)));d.push(depth(j));
    }
    const lo=Math.max(0,Math.ceil(Math.min(...y))),hi=Math.min(rows-1,Math.floor(Math.max(...y)));
    for(let r=lo;r<=hi;r++){
      let l=Infinity,h=-Infinity,dl,dh;
      for(let j=0;j<3;j++){
        const k=(j+1)%3;
        if((y[j]>r)===(y[k]>r))continue;
        const t=(r-y[j])/(y[k]-y[j]),v=x[j]+(x[k]-x[j])*t,z=d[j]+(d[k]-d[j])*t;
        if(v<l){l=v;dl=z}
        if(v>h){h=v;dh=z}
      }
      if(h<=l)continue;
      for(let c=Math.max(0,Math.ceil(l));c<=Math.min(cols-1,h);c++){
        const z=dl+(dh-dl)*(c-l)/(h-l);
        if(z>.01)wet[r*cols+c]=mapped?z:.34+.66*Math.min(1,z/1.35);
      }
    }
  }
  if(mapped){
    const chart=tailChart(T,wet,cols,rows,outlet);
    geometry.userData.chart=chart;
    geometry.addEventListener('dispose',()=>chart.dispose());
    return chart;
  }
  // Integrate lateral width. In the clipped ends of the DEM, follow the
  // continuation of the channel centre instead of steering into the map edge.
  const cumulative=new Float32Array(wet.length),valid=new Uint8Array(rows);
  for(let r=0;r<rows;r++){
    let area=0;
    for(let c=0;c<cols;c++){
      const k=r*cols+c;
      cumulative[k]=area+.5*wet[k];area+=wet[k];
    }
    valid[r]=Number(area>0);
    const scale=(downstream?106:169)/Math.max(12,area);
    for(let c=0;c<cols;c++)cumulative[r*cols+c]=(cumulative[r*cols+c]-.5*area)*scale;
  }
  const smoothed=wet;
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
    let sum=0,n=0;
    for(let j=Math.max(0,r-10);j<=Math.min(rows-1,r+10);j++){
      // The reservoir ends at the weir. Empty rows are not zero-width
      // sections: including them fans the last 20 m of streaks outwards.
      if(!downstream&&!valid[j])continue;
      const w=11-Math.abs(r-j);sum+=w*cumulative[j*cols+c];n+=w;
    }
    smoothed[r*cols+c]=n?sum/n:0;
  }
  const attr=new T.BufferAttribute(new Float32Array(p.count),1);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=-p.getZ(i);
    const u=Math.min(cols-1.001,Math.max(0,col(x))),v=Math.min(rows-1.001,Math.max(0,row(-y)));
    const c=Math.floor(u),r=Math.floor(v),k=c+r*cols;
    const at=j=>smoothed[j]+(u-c)*(smoothed[j+1]-smoothed[j]);
    const q=at(k)+(v-r)*(at(k+cols)-at(k));
    const center=downstream?f.getZ(i):105+.21*y-.0001*y*y;
    const fade=Math.min(1,Math.max(0,(downstream?835-y:650+y)/66));
    const t=fade*fade*(3-2*fade)*(downstream?.78:.75);
    let lane=(x-center)*(1-t)+q*t;
    if(!downstream){
      // Here y increases towards the weir (y=0). Constant lanes converge
      // gently toward the crest, then blend back to the bent wet channel.
      const distance=Math.max(0,-y);
      const a=Math.min(1,Math.max(0,(distance-64)/132));
      const approach=.88*(x-102)/(1+.0012*distance);
      lane=approach+(lane-approach)*a*a*(3-2*a);
    }
    attr.setX(i,lane);
  }
  geometry.setAttribute(attribute,attr);
}

function installScenery(){
  const mode={value:1},enabled={value:1},clock={value:0},density={value:1};
  const pixel={value:1},sunMap={value:null},mirror={value:null},reflection={value:0};
  const mirrorMatrix={value:new T.Matrix4()},sunMatrix={value:light.shadow.matrix};
  const land=reach.ground.material,previous=land.onBeforeCompile,mat=water.material;
  const mask=new T.TextureLoader().load('data:image/png;base64,@@COVER@@',request);
  mask.anisotropy=4;
  const terrainCode=`
    uniform sampler2D coverMap,fieldNoise;
    uniform float sceneryOn;
    float field(vec2 p){return texture2D(fieldNoise,(p+.5)/256.).r;}
    vec3 coverColour(vec3 xyz,vec2 uv){
      vec2 pt=xyz.xz;
      vec3 zone=uv.y>1.?vec3(0.):texture2D(coverMap,uv).rgb;
      float alt=xyz.y;
      vec2 shift=vec2(field(pt*.039),field(pt*.049-57.))-.5;
      vec2 p=pt+shift*4.;
      float patchy=field(p*.016)*.50+field(p*.056)*.30+field(p*.157)*.20;
      float tufts=field(p*.31)*.46+field(p*1.35)*.34+field(pt*4.35)*.20;
      float grain=field(pt*10.23)-.5;
      float meadow=zone.g;
      float meadowTone=clamp(1.5*patchy+.62*tufts-.55,0.,1.);
      // Materials use linear RGB. The terrain's directional light, shadows,
      // user contours, streets and PHOTO2 are applied after the albedo.
      vec3 lawn=mix(vec3(.040,.114,.049),vec3(.223,.319,.093),meadowTone);
      lawn*=.76+.43*tufts+.28*grain+.11*meadow;
      vec2 crown=p*.185+.42*(vec2(field(p*.39),field(p*.47))-.5);
      float leaf=field(crown)*.62+field(crown*2.67)*.25+field(crown*6.9)*.13;
      float shade=clamp(.50+1.27*(leaf-field(crown+vec2(.34,.19))),.0,1.);
      vec3 woods=mix(vec3(.009,.039,.031),vec3(.066,.168,.056),
                     clamp(leaf*1.3+patchy*.77-.52,0.,1.));
      float leaves=smoothstep(.27,.77,field(p*1.46+tufts*.43)*.72+field(p*3.93)*.28);
      woods*=.10+.88*shade+.39*tufts+.46*leaves+.20*grain;
      woods+=vec3(.048,.061,.009)*leaves*smoothstep(.55,.79,leaf);
      float naturalForest=smoothstep(23.,46.,alt+13.*(patchy-.5));
      float forest=max(zone.r,naturalForest)*(1.-meadow);
      vec3 plants=mix(lawn,woods,forest);
      float town=zone.b;
      vec3 paving=vec3(.245,.24,.222)*(.76+.34*patchy+.13*tufts+.13*grain);
      plants=mix(plants,paving,town);
      // The downstream bed and upstream pool have different shore elevations.
      float shore=mix(12.9,mix(6.95,5.1,smoothstep(70.,825.,-xyz.z)),smoothstep(0.,52.,-xyz.z));
      float terrace=alt-shore+2.25*(patchy-.5)+.72*(tufts-.5);
      float green=smoothstep(.39,3.95,terrace);
      green=max(green,smoothstep(.44,1.5,terrace)*max(meadow,zone.r));
      float stones=field(pt*3.7+shift);
      vec3 shingle=mix(vec3(.16,.145,.122),vec3(.38,.345,.273),patchy);
      shingle*=.60+.40*stones+.38*tufts+.38*grain;
      shingle*=mix(.64,1.,smoothstep(-.16,.95,terrace));
      return mix(shingle,plants,green);
    }
  `;
  land.onBeforeCompile=(shader,r)=>{
    previous(shader,r);
    Object.assign(shader.uniforms,{coverMap:{value:mask},fieldNoise:mat.uniforms.rnd,sceneryOn:mode});
    shader.fragmentShader=terrainCode+shader.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\nif(sceneryOn>.5)diffuseColor.rgb=coverColour(landPos,streetUV);');
  };
  land.needsUpdate=true;
  Object.assign(mat.uniforms,{isolateInk:{value:0},sceneryOn:mode,showParticles:enabled,traceTime:clock,traceDensity:density,
    headSpan:{value:new T.Vector2()},metresPerPixel:pixel,sunDepth:sunMap,sunProject:sunMatrix,reflectedView:mirror,
    reflectionProject:mirrorMatrix,reflectionStrength:reflection,
    narrowMap:{value:ortho.tex},narrowOpacity:{value:0},poolPhoto:{value:0},tailMap:{value:null},edges:{value:null},rightBand:{value:null},fixedBand:{value:null},fixedOut:{value:0},gateTrace:{value:0}});
  mat.defaultAttributeValues.strand=[0];
  mat.defaultAttributeValues.lowStrand=[0];
  mat.vertexShader='uniform vec2 headSpan;attribute float strand,lowStrand;varying float lineX;\n'+mat.vertexShader
    .replace('info=sizes;', 'info=sizes;lineX=sizes.w< -4.5?strand:mix(lowStrand,strand,smoothstep(headSpan.x,headSpan.y,stageEL));');
  const surfaceCode=`
    #include <packing>
    uniform float isolateInk,sceneryOn,showParticles,traceTime,traceDensity,metresPerPixel,reflectionStrength;
    uniform float narrowOpacity,poolPhoto,stageEL;
    uniform sampler2D narrowMap;
    uniform sampler2D sunDepth,reflectedView;
    uniform highp sampler2D tailMap,fixedBand,rightBand,edges;
    uniform float fixedOut,gateTrace;
    uniform mat4 sunProject,reflectionProject;
    varying float lineX;
    float hash21(vec2 seed){
      vec3 u=fract(seed.xyx*vec3(.1031,.1030,.0973));
      u+=dot(u,u.yzx+33.33);
      return fract((u.x+u.y)*u.z);
    }
    // Display-only lateral profile in the reservoir, relative to the core.
    float poolFactor(float lane){
      return 1.-.78*smoothstep(.15,1.,abs(lane)/90.);
    }
    // Local X, upstream distance d. The 5N/S pair borders a shoaling
    // bank. Keep that side in open water even when the low pool retreats.
    // The 4N/S pair retains an outer channel. Project both 9.5 x 11 m
    // footprints onto their common oblique axis in freeway.js.
    vec2 freewayLane(float x,float d,float original,float high){
      float blend=smoothstep(140.,205.,d)*(1.-smoothstep(383.,455.,d));
      float leftTurn=smoothstep(155.,230.,d)*(1.-smoothstep(268.,356.,d));
      float lo=-14.-.196*(d-200.)+10.5*leftTurn;
      float hi=126.-.312*(d-320.)-7.*(1.-smoothstep(163.,205.,d));
      float pier=113.28-.412*(d-319.32);
      float split=mix(lo+.855*(hi-lo),pier,smoothstep(218.,299.,d)*(1.-smoothstep(362.,437.,d)));
      float radius=8.4*smoothstep(272.,310.,d)*(1.-smoothstep(356.,397.,d));
      // At low pool the bank-side strip pinches out at the 4S toe.
      // Divert it smoothly before reaching the upstream support.
      // Withdraw the outer strands before contracting the inner band.
      // No lane crosses the pier gap. high is a continuous stage weight.
      float close=smoothstep(221.,308.,d)*(1.-smoothstep(357.,445.,d));
      float end=mix(hi,pier-9.,close);
      float mid=53.-.245*(d-284.);
      float w=smoothstep(0.,.5,high);
      float outer=smoothstep(.5,1.,high);
      float inside=mix(end,split-radius,w);
      float edge=mix(86.,65.,w);
      float lane=x<mid?-86.*(mid-x)/(mid-lo):edge*(x-mid)/(inside-mid);
      float margin=smoothstep(-2.,2.,min(x-lo,hi-x));
      float clear=smoothstep(.05,1.,inside-x);
      if(high>.5)lane=min(lane,65.);
      if(x>split && high>.5){
        lane=65.+21.*(max(x,split+radius)-split-radius)/(hi-split-radius);
        clear=outer*smoothstep(.05,1.2,x-split-radius);
      }
      if(high>.5){
        clear=mix(clear,mix(1.,outer,smoothstep(-1.,1.,x-split)),outer*(1.-smoothstep(0.,1.,radius)));
      }
      return vec2(mix(original,lane,blend),mix(1.,margin*clear,blend));
    }
    // Inverse lane map. Keep each pier row at a constant lane index.
    // A single envelope spans the four columns under the twin decks.
    // Visual transfer range in EL m, independent of fixed-weir overflow.
    float fwyWeight(){return clamp((stageEL-12.08)/1.40,0.,1.);}
    // Fixed lane identities through the two bridges. Smooth the bank
    // tangents over distance, independent of the threshold for overflow.
    float approachSpread(){return mix(.78,.45,smoothstep(11.93,13.58,stageEL));}
    float poolBend(float t,float width){
      float u=clamp(t/width,0.,1.);
      return width*u*u*u*(1.-.5*u)+max(0.,t-width);
    }
    float poolAxis(float x,float d,float original){
      float t=poolBend(d-57.,24.);
      float lo=4.2727-.15*t;
      float hi=199.7273-.364*t+.207*poolBend(d-123.,36.)-8.*smoothstep(80.,145.,d);
      float mid=102.-.244*t;
      if(d>380.){
        float v=d-400.;
        lo=-45.-.14*v;
        hi=97.-.396*v-.00027*v*v-9.*smoothstep(504.,556.,d)*(1.-smoothstep(562.,612.,d));
        mid=.5*(lo+hi);
      }
      float lane=x<mid?86.*(x-mid)/(mid-lo):86.*(x-mid)/(hi-mid);
      return mix(lane,original,smoothstep(582.,650.,d));
    }
    // Integral of sqrt(1+(slope*t)^2) from zero to t.
    float inletArc(float slope,float t){
      float q=slope*t;
      float h=sqrt(1.+q*q);
      return .5*(t*h+log(q+h)/slope);
    }
    float inletExtra(float u,float d){
      if(d>=20.8)return 0.;
      float spread=approachSpread();
      float a=53.-15.*spread,b=141.+14.*spread,c=193.-12.*spread,e=199.+7.*spread;
      float x=u/.88+102.;
      float delta=x<a?53.-a:x<b?mix(53.-a,141.-b,(x-a)/(b-a)):x<c?mix(141.-b,193.-c,(x-b)/(c-b)):x<e?mix(193.-c,199.-e,(x-c)/(e-c)):199.-e;
      float slope=max(.001,4.*abs(delta)/20.8);
      float t=clamp(d/20.8,0.,1.);
      float arc=t<.5?2.*inletArc(slope,.5)-inletArc(slope,t):inletArc(slope,1.-t);
      return 20.8*(arc-(1.-t));
    }
    vec2 inletLane(float x,float d){

      float pier=13.2+40.*clamp(floor((x-13.2)/40.+.5),-3.,5.);
      float z=d-44.05+.0009*(pier-13.2);
      float radius=1.72*smoothstep(-23.,-13.4,z)*(1.-smoothstep(12.1,26.,z));
      float dx=x-pier;
      float bypass=sign(dx)*max(0.,abs(dx)-radius)*20./(20.-radius);
      float s=abs(dx)<20.?pier+bypass:x;
      float mask=mix(1.,smoothstep(radius,radius+.6,abs(dx)),smoothstep(0.,.5,radius));
      // Feed the five open bays. Contract the approach less when the
      // fixed spans also pass water. Keep the map monotone between bays.
      // Equal acceleration and deceleration after the last pier.
      float t=clamp(d/20.8,0.,1.);
      float f=t<.5?1.-2.*t*t:2.*(1.-t)*(1.-t);
      float spread=approachSpread();
      float a=53.-15.*spread,b=141.+14.*spread,c=193.-12.*spread,e=199.+7.*spread;
      float A=mix(a,53.,f),B=mix(b,141.,f),C=mix(c,193.,f),E=mix(e,199.,f);
      float src=s<A?s+a-A:s<B?mix(a,b,(s-A)/(B-A)):s<C?mix(b,c,(s-B)/(C-B)):s<E?mix(c,e,(s-C)/(E-C)):s+e-E;
      float open=max(min(s-A,B-s),min(s-C,E-s));
      mask*=mix(1.,smoothstep(-1.,.3,open),(1.-smoothstep(13.5,13.58,stageEL))*(1.-smoothstep(0.,19.,d)));
      float baseLane=poolAxis(src,d,lineX);
      vec2 result=vec2(baseLane,mask);
      if(d>140. && d<455.)result=freewayLane(x,d,baseLane,fwyWeight());
      result.y*=1.-smoothstep(82.,86.,abs(result.x))*smoothstep(61.,88.,d);
      return result;
    }
    // A particle has a single clock through the last 96 m and the apron.
    // Integrate inverse speed over the remaining curved distance. The
    // logarithmic rate gives both endpoints their original speed.
    float approachTime(float dist,float speed){
      float rate=log(1.08/max(.01,speed));
      float r=min(dist,96.)/96.;
      return (96./1.08)*(exp(rate*r)-1.)/rate+max(0.,dist-96.)/max(.01,speed);
    }
    float gateX(float u){
      float k=approachSpread(),a=53.-15.*k,b=141.+14.*k,c=193.-12.*k,e=199.+7.*k;
      float x=u/.88+102.;
      return x<a?x+53.-a:x<b?mix(53.,141.,(x-a)/(b-a)):x<c?mix(141.,193.,(x-b)/(c-b)):x<e?mix(193.,199.,(x-c)/(e-c)):x+199.-e;
    }
    // A particle has a random start, life, width and offset in a moving cell.
    // The leading tip is at the high end of increasing travel distance.
    // Arc length and plan coordinate of a secondary approach strand.
    // Both tangents parallel the river at the ends of the turn. Match the approach length to the bank.
    vec2 turnPath(float d,float origin,float target){
      float span=target>130.?42.:44.;
      float t=clamp(d/span,0.,1.);
      float q=t<.5?2.*t*t:1.-2.*(1.-t)*(1.-t);
      float slope=4.*abs(origin-target)/span;
      float lengthToGate=t<.5?inletArc(slope,t):2.*inletArc(slope,.5)-inletArc(slope,1.-t);
      return vec2(mix(target,origin,q),span*lengthToGate+max(0.,d-span));
    }
    float trail(float strandX,float distanceAlong,float pitchX,float pitchY,float width,float seed,float poolAdvance,float offset){
      float id=floor(strandX/pitchX);
      // Use one immutable speed per lane, including the offset of the
      // second population. A varying speed times total time shears trails.
      float factor=poolAdvance>=0.?poolFactor((id+.5)*pitchX-offset):1.;
      if(poolAdvance>=0. && estimated>.5){
        float rate=.48*factor;
        distanceAlong=-rate*approachTime(max(0.,-distanceAlong),rate);
      }
      distanceAlong-=factor*max(poolAdvance,0.);
      float phase=distanceAlong/pitchY+hash21(vec2(id,seed));
      vec2 cell=vec2(id,floor(phase)+seed);
      float a=hash21(cell),b=hash21(cell+vec2(16.2,1.5)),c=hash21(cell+vec2(51.,7.));
      float len=(.20+b*.36)*mix(.44,1.,factor);
      float d=(.59+.39*a-fract(phase))/len;
      float lateral=abs(fract(strandX/pitchX)-(.11+.78*c))*pitchX;
      float fade=pow(max(0.,1.-abs(d)),1.22);
      float beam=1.-smoothstep(.06,1.05,lateral/(width*(.45+.65*fade)));
      float life=.71+.29*sin(6.28318*c+traceTime*(.049+.043*b));
      return beam*fade*smoothstep(-.068,.0,d)*life*(.69+.31*a);
    }
    // Read a metre grid with manual interpolation (float filtering optional).
    vec4 downstreamAt(vec2 xy){
      vec2 a=clamp(xy+vec2(400.,0.),vec2(0.),vec2(textureSize(tailMap,0))-1.001);
      ivec2 i=ivec2(a);vec2 f=fract(a);
      vec4 field=mix(mix(texelFetch(tailMap,i,0),texelFetch(tailMap,i+ivec2(1,0),0),f.x),
                 mix(texelFetch(tailMap,i+ivec2(0,1),0),texelFetch(tailMap,i+ivec2(1,1),0),f.x),f.y);
      if(field.r<53. && xy.x>=0. && xy.x<96. && xy.y>20. && xy.y<200.){
        vec2 at=vec2(xy.x*8.,xy.y);
        ivec2 k=ivec2(at);
        vec2 d=fract(at);
        field.r=mix(mix(texelFetch(fixedBand,k,0).r,texelFetch(fixedBand,k+ivec2(1,0),0).r,d.x),
                    mix(texelFetch(fixedBand,k+ivec2(0,1),0).r,texelFetch(fixedBand,k+ivec2(1,1),0).r,d.x),d.y);
      }
      if(field.r>140. && field.r<193. && xy.x>=80. && xy.x<200. && xy.y>20. && xy.y<200.){
        vec2 at=vec2((xy.x-80.)*16.,xy.y);
        ivec2 k=ivec2(at);
        vec2 d=fract(at);
        field.r=mix(mix(texelFetch(rightBand,k,0).r,texelFetch(rightBand,k+ivec2(1,0),0).r,d.x),
                    mix(texelFetch(rightBand,k+ivec2(0,1),0).r,texelFetch(rightBand,k+ivec2(1,1),0).r,d.x),d.y);
      }
      if(xy.y>=817. && xy.y<1189.){
        vec4 e=mix(texelFetch(edges,ivec2(0,i.y),0),texelFetch(edges,ivec2(0,i.y+1),0),f.y);
        field.r=xy.x<=e.y?80.*(xy.x-e.x)/(e.y-e.x):
          xy.x<=e.z?80.+10.*(xy.x-e.y)/(e.z-e.y):90.+152.*(xy.x-e.z)/(e.w-e.z);
      }
      return field;
    }
    float outletOpen(float u){
      if(u>=193. && u<=199.)return sideFlow;
      if(u<53. || u>141.)return u>1. && u<192.?fixedOut:0.;
      return u<75.?mainFlow.x:u<97.?mainFlow.y:u<119.?mainFlow.z:mainFlow.w;
    }
    float downstreamSource(float u,float y){
      // Start the lateral exchange on the river side of the chute walls.
      // The bank beyond the mouth is dry. Fade in local surface motion
      // there only downstream of the nose of the right gravel shelf.
      float join=mix(smoothstep(55.,132.,y),smoothstep(53.,125.,y),smoothstep(176.,191.,u));
      join*=1.-smoothstep(201.,210.,u)*(1.-smoothstep(100.,154.,y));
      if(u>191. && u<193.)return smoothstep(72.,112.,y);
      float activeBay=outletOpen(u);
      if(u>141. && u<=191.){
        float wake=smoothstep(20.,20.96,y);
        activeBay*=step(142.-wake,u)*step(1.-wake,abs(u-166.));
      }
      if(u<53.){
        // The separate crest strips meet beyond the 2 m dividing pier.
        // When the fixed crest is dry, only local river motion can return.
        float wake=smoothstep(20.,20.96,y);
        activeBay*=step(2.-wake,u)*step(u,52.+wake)*step(1.-wake,abs(u-28.));
      }
      if(u>=53. && u<=141.){
        // Each main bay has a 20 m clear width. Fill a pier wake only
        // below the rounded pier end, and only where the neighbour flows.
        float centre=64.+22.*clamp(floor((u-53.)/22.),0.,3.);
        float other=outletOpen(centre+22.*sign(u-centre));
        float halfWidth=10.+other*smoothstep(20.,20.96,y);
        activeBay*=step(abs(u-centre),halfWidth);
      }
      return mix(activeBay,1.,join);
    }
    // Seven 1 m teeth on 3 m centres (weir.py). Carry the highlights
    // around both sides of the central tooth, not through the solid.
    float basinTurn(float y){
      return 1.5*smoothstep(0.,10.5,y)*(1.-smoothstep(13.5,27.,y));
    }
    float toothCover(float kind,float y){
      // Match the seven 1 m blocks in weir.py, including the rounded toe.
      if(kind<.5 || y<10.5 || y>13.5)return 1.;
      float across=pos.x-(64.+22.*(kind-1.));
      float axis=3.*clamp(floor(across/3.+.5),-3.,3.);
      if(kind>4.5){
        across=pos.x-196.;
        axis=across<0.?-1.5:1.5;
      }
      float toe=max(0.,y-13.25);
      float top=9.40+sqrt(max(0.,.0625-toe*toe));
      return max(smoothstep(.5,.58,abs(across-axis)),smoothstep(top,top+.08,pos.y));
    }
    float tailClock(float u,float y){
      float clockValue=0.;
      if(y<0.){
        // Negative Y here carries the signed remaining arc length.
        clockValue=-approachTime(-y,.48*poolFactor(.88*(u-102.)));
      }else{
      int col=clamp(int(floor(u+80.5)),0,textureSize(tailMap,0).x-1);
      float r=clamp(y,0.,float(textureSize(tailMap,0).y)-1.001);
      float a=texelFetch(tailMap,ivec2(col,int(r)),0).g;
      float b=texelFetch(tailMap,ivec2(col,int(r)+1),0).g;
      clockValue=mix(a,b,fract(r));
      }
      return clockValue;
    }
    // Exchange strength only, never multiply elapsed time by stage.
    float transferInk(float x,float y,float origin,float target,float width,bool mark){
      vec2 turn=turnPath(-y,origin,target);
      float across=y<0.?turn.x:target;
      float dx=abs(x-across);
      if(target>193. && y>0. && y<27.){
        dx=abs(x-target-.90*basinTurn(y));
        width=min(width,.82);
      }
      if(target==136. && y>0. && y<27.){
        dx=abs(dx-basinTurn(y));
        width=min(width,.82);
      }
      float downstream=target>193.?1.-smoothstep(52.,68.,y):1.-smoothstep(55.,82.,y);
      float cover=(1.-smoothstep(target>130.?42.:44.,58.,-y))*downstream;
      float clockAt=y<0.?-approachTime(turn.y,.48*poolFactor(.88*(origin-102.))):tailClock(target,y);
      float pulse=fract((clockAt-traceTime)/9.+.31);
      float tip=smoothstep(.18,.83,pulse)*(1.-smoothstep(.83,.92,pulse));
      return cover*(1.-smoothstep(.08,width,dx))*(mark?.53+.47*tip:tip);
    }
    float outletTrail(float u,float y,float pitchX,float interval,float width,float seed,float offset){
      float id=floor((u+offset)/pitchX);
      float src=(id+.5)*pitchX-offset;
      float clockAtLane=tailClock(src,y);
      return trail(u+offset,clockAtLane-traceTime,pitchX,interval,width,seed,-1.,0.);
    }
    float outletInk(vec4 flowField,float y,float scale,float depth,bool tail){
      float u=flowField.x;
      float speed=length(flowField.ba);
      float pitchX=clamp(15.*scale,1.7,21.)/sqrt(traceDensity);
      float interval=clamp(64.*scale,5.6,89.)/sqrt(traceDensity);
      float px=length(vec2(dFdx(u),dFdy(u)));
      // Suppress subpixel flecks when several tributary lanes converge.
      float width=clamp(px*1.53,scale*.47,pitchX*.49);
      // At the full-reach scale keep several moving streaks per branch.
      float wide=smoothstep(.82,1.55,scale);
      pitchX=mix(pitchX,7.5/sqrt(traceDensity),wide);
      interval=mix(interval,25./sqrt(traceDensity),wide);
      width=mix(width,min(width,pitchX*.46),wide);
      float ink=outletTrail(u,y,pitchX,interval,width,17.,0.);
      ink=max(ink,.8*outletTrail(u,y,1.59*pitchX,.86*interval,width*.86,51.,.41*pitchX));
      // Always keep a trace in the six-metre FG-5 chute, even at wide zoom.
      if(abs(u-196.)<3. && sideFlow>.5 && y<120.){
        float head=fract((tailClock(196.,y)-traceTime)/interval+.31);
        float streak=smoothstep(.29,.76,head)*(1.-smoothstep(.76,.81,head));
        ink=max(ink,streak*(1.-smoothstep(.0,min(3.,width),abs(u-196.)))*(1.-smoothstep(85.,120.,y)));
      }
      // The two FG-5 baffles flank a single central gap. Keep the
      // ordinary and transfer streaks off the blocks near their noses.
      if(u>=193. && u<=199. && y>0. && y<28.){
        float pulse=fract((tailClock(196.,y)-traceTime)/6.5+.31);
        float centre=(1.-smoothstep(.06,.86,abs(u-196.)))*smoothstep(.12,.68,pulse)*(1.-smoothstep(.68,.77,pulse));
        // At close range resolve three staggered streaks inside the 2 m
        // opening. All three use the existing FG-5 travel clock.
        float detail=1.-smoothstep(.04,.18,metresPerPixel);
        if(detail>0.){
          float lane=clamp(floor((u-196.)/.55+.5),-1.,1.);
          float phase=fract((tailClock(196.,y)-traceTime)/2.25+.31+lane*.33);
          float tip=smoothstep(.24,.72,phase)*(1.-smoothstep(.72,.81,phase));
          centre=mix(centre,tip*(1.-smoothstep(.02,.15,abs(u-196.-lane*.55))),detail);
        }
        ink=mix(ink,centre,smoothstep(1.,10.5,y)*(1.-smoothstep(13.5,27.,y)));
      }
      // In the stilling basins, favour short, staggered streaks down
      // the six gaps. Their clocks and direction match the apron field.
      if(u>=54. && u<=140. && y>0. && y<32.){
        float centre=64.+22.*clamp(floor((u-53.)/22.),0.,3.);
        float gap=centre+3.*(clamp(floor((u-centre)/3.),-3.,2.)+.5);
        float phase=fract((tailClock(gap,y)-traceTime)/5.7+hash21(vec2(gap,8.)));
        float head=smoothstep(.12,.68,phase)*(1.-smoothstep(.68,.77,phase));
        float lane=1.-smoothstep(.05,clamp(1.7*px,.29,.86),abs(u-gap));
        float blend=smoothstep(1.,9.,y)*(1.-smoothstep(22.5,32.,y));
        // Keep the six 2 m openings distinct at basin scale. Resolve
        // three narrow strands per opening only when they fit on screen.
        // Carry each tip across the lip before fading to the apron trails.
        float nearTeeth=smoothstep(5.,10.,y)*(1.-smoothstep(24.,32.,y));
        float detail=1.-smoothstep(.055,.14,metresPerPixel);
        float tips=lane*head;
        if(nearTeeth*detail>0.){
          float offset=u-gap;
          float strand=clamp(floor(offset/.55+.5),-1.,1.);
          float pulse=fract((tailClock(gap,y)-traceTime)/2.25+hash21(vec2(gap,8.))+strand*.33);
          float tip=smoothstep(.24,.72,pulse)*(1.-smoothstep(.72,.81,pulse));
          float radius=clamp(2.25*metresPerPixel,.15,.24);
          tips=mix(tips,tip*(1.-smoothstep(.02,radius,abs(offset-.55*strand))),nearTeeth*detail);
        }
        ink=mix(ink,tips,blend);
      }
      float source=downstreamSource(u,y);
      // Fade extrapolated strands at the margins of the connected channel.
      source*=mix(1.,smoothstep(2.,8.,min(u,242.-u)),smoothstep(182.,218.,y));
      // The central interval belongs to exposed gravel. Fade its
      // strands before the nose and reintroduce them beyond the tail.
      source*=1.-smoothstep(843.,878.,y)*(1.-smoothstep(974.,997.,y))*
        (1.-smoothstep(5.,13.,abs(u-85.)));
      float cover=tail?smoothstep(.035,.37,depth):.83;
      float filtered=1.-.63*smoothstep(.21,.66,px/pitchX);
      return min(1.,ink*1.32)*cover*source*filtered*mix(.69,1.,smoothstep(.07,.65,speed));
    }
    float flowInk(float kind,vec2 runXY,float speed,float depth,float flowOn,vec4 flowField){
      bool reachWater=kind< -3.5;
      bool pool=reachWater && kind> -4.5;
      bool fish=kind< -2.5 && !reachWater;
      if(flowOn<.5 || speed<=.001 || (kind< -1.5 && !reachWater && !fish))return 0.;
      // Downstream run.y is integrated travel time. Elsewhere use local
      // path length, including turns along the five folded fishway reaches.
      float across=reachWater?lineX:runXY.x;
      float coord=runXY.y;
      float scale=clamp(metresPerPixel,.045,2.1);
      if(estimated>.5 && (kind< -4.5 || kind> -1.5))
        return outletInk(flowField,-pos.z,scale,depth,kind< -4.5);
      if(!reachWater && !fish){
        coord=-pos.z;
        // A stable illustrative phase through the short spill strips.
        // Do not apply a changing gate speed to the entire elapsed clock.
        speed=1.08;
      }
      float travel=pool?coord:kind< -4.5?coord-traceTime:coord-speed*traceTime;
      float spacing=clamp(11.*scale,1.24,15.);
      float interval=clamp(60.*scale,5.,98.);
      float oblique=1.-smoothstep(.08,.65,abs(viewMatrix[1][2]));
      if(reachWater){
        float sight=abs(viewMatrix[2][2]);
        interval*=1.+2.6*oblique*sight;
        spacing*=1.+.88*oblique*(1.-sight);
      }
      if(pool)interval*=mix(1.28,.79,smoothstep(.24,.78,scale));
      if(!reachWater){spacing=min(spacing,fish?.86:3.8);interval=min(interval,fish?5.2:14.);}
      // A smooth lane distortion adds variation without changing the
      // downstream phase. Width is measured in screen pixels.
      vec2 inlet=vec2(0.,1.);
      if(pool){
        inlet=inletLane(pos.x,pos.z);
        across=inlet.x;
        travel+=inletExtra(across,pos.z)-inletExtra(across,0.);
        spacing=min(spacing,5.5);
        interval=min(interval,26.);
      }
      else across+=.10*spacing*sin(across*.46+coord*.15);
      float px=length(vec2(dFdx(across),dFdy(across)));
      float width=clamp(px*1.46,scale*.50,spacing*.26);
      float coverage=smoothstep(.055,.54,depth)*inlet.y;
      if(!reachWater)coverage=fish?.83:.60;
      float period=spacing/sqrt(traceDensity);
      float len=interval/sqrt(traceDensity);
      float poolAdvance=pool?speed*traceTime:-1.;
      float mainStroke=trail(across,travel,period,len,width,7.,poolAdvance,0.);
      float shortStroke=trail(across+period*.41,travel+4.,period*1.47,len*.91,width*.82,93.,poolAdvance,period*.41);
      float stroke=min(.99,max(mainStroke,shortStroke*.83)*1.17)*(1.-oblique*.49);
      if(pool && estimated>.5 && pos.z<40.){
        // Use the same strand ID, jitter, and travel-time origin at Y=0.
        float through=outletInk(vec4(gateX(across),0.,0.,1.),min(0.,travel),scale,depth,false);
        stroke=mix(through,stroke,smoothstep(8.,39.,pos.z));
      }
      return stroke*coverage;
    }
    float shadeAt(vec2 uv,float z){
      return step(unpackRGBAToDepth(texture2D(sunDepth,uv))+.00018,z);
    }
    float castShade(vec3 world){
      vec3 q=(sunProject*vec4(world,1.)).xyz;
      if(any(lessThan(q,vec3(0.)))||any(greaterThan(q,vec3(1.))))return 0.;
      vec2 r=vec2(.53,-.53)/vec2(textureSize(sunDepth,0));
      return .25*(shadeAt(q.xy+r.xx,q.z)+shadeAt(q.xy+r.xy,q.z)+
                  shadeAt(q.xy+r.yx,q.z)+shadeAt(q.xy+r.yy,q.z));
    }
    vec3 reservoir(float d,float kind,float wave,float relief,float gloss,float flecks,
                   float bubbles,vec2 warp){
      float glancing=1.-clamp(abs(viewMatrix[1][2]),0.,1.);
      float fresnel=glancing*glancing;
      float sheltered=kind< -3.5?1.:0.;
      float pool=kind< -3.5 && kind> -4.5?1.:0.;
      vec2 p=pos.xz;
      float tint=n(p*.012+warp*.14)*.67+n(p*.024)*.33;
      vec3 deep=mix(vec3(.057,.274,.279),vec3(.175,.439,.383),tint);
      deep+=vec3(-.027,.021,.051)*pool;
      vec3 edge=mix(vec3(.39,.475,.374),vec3(.238,.467,.402),tint);
      vec3 base=mix(edge,deep,smoothstep(.25,1.,d));
      vec3 sky=vec3(.493,.699,.788);
      float ripple=.39*wave+.61*relief-.50;
      base=mix(base,sky,clamp(.055+.39*fresnel+ripple*.27,0.,1.));
      base+=vec3(.043,.050,.054)*warp.y+vec3(.085,.103,.115)*ripple;
      if(reflectionStrength>.0 && sheltered>.5){
        vec4 clip=reflectionProject*vec4(pos.x,-pos.y,pos.z,1.);
        vec2 uv=clip.xy/clip.w*.5+.5;
        vec2 rough=vec2(warp.x*.57+ripple,warp.y*.48+ripple*1.42);
        uv+=rough*clamp(2.8/metresPerPixel,1.4,8.)/vec2(textureSize(reflectedView,0));
        vec4 reflected=texture2D(reflectedView,uv);
        vec2 limit=min(uv,1.-uv);
        float weight=reflectionStrength*reflected.a*(.34+.16*fresnel)*smoothstep(.0,.024,min(limit.x,limit.y));
        vec3 tintReflection=pow(max(reflected.rgb,vec3(.0)),vec3(.455));
        base=mix(base,tintReflection*vec3(.61,.74,.78),weight);
      }
      float shadow=castShade(pos);
      float glitter=smoothstep(.704,.95,.68*wave+.32*flecks);
      base+=vec3(.83,.91,.91)*(.31*glitter+.088*gloss)*(1.-shadow);
      base*=mix(vec3(1.),vec3(.49,.65,.75),shadow);
      return mix(base,vec3(.855,.944,.931)+.14*(flecks-.5),bubbles*(1.-.26*shadow));
    }
  `;
  // The short-scale ripple texture follows the same cross-channel speed
  // profile. Cross-fade two short clocks so surface noise never stretches
  // with uptime. In the tail use a pair of local advection clocks.
  const start=mat.fragmentShader.indexOf('vec2 broad=');
  const stop=mat.fragmentShader.indexOf('float reflections=',start);
  const pattern=mat.fragmentShader.slice(start,stop);
  const ripples=`
    vec4 rippleSample(vec2 p,float f,float v,out vec2 distortion){
      ${pattern}
      distortion=warp;
      return vec4(cloud,streak,fines,wave);
    }
  `;
  const animate=`
    vec2 warp;
    vec4 surface;
    vec4 flowField=vec4(0.);
    if(estimated>.5 && (kind< -4.5 || kind> -1.5))flowField=downstreamAt(vec2(pos.x,y));
    bool apronOut=kind> -1.5 && kind< -.5;
    if((kind< -4.5 || apronOut || (kind>4.5 && y>28.)) && estimated>.5 && v>.001){
      float a=fract(t/6.),b=fract(a+.5),weight=abs(2.*a-1.);
      vec2 wa,wb;
      vec2 vel=flowField.ba*6.*downstreamSource(flowField.x,y);
      float join=apronOut?smoothstep(20.,30.,y):kind>4.5?smoothstep(28.,51.,y):1.;
      float rate=apronOut?mix(v,1.,join):kind>4.5?mix(v,length(flowField.ba),join):v;
      vec4 first=rippleSample(vec2(pos.x,y)-vel*(a-.5),f,rate,wa);
      vec4 second=rippleSample(vec2(pos.x,y)-vel*(b-.5),f,rate,wb);
      surface=mix(first,second,weight);
      warp=mix(wa,wb,weight);
      if(join<1.){
        vec4 upstream=rippleSample(p,f,v,wa);
        surface=mix(upstream,surface,join);
        warp=mix(wa,warp,join);
      }
    }else if(kind< -3.5 && kind> -4.5 && v>.001){
      float a=fract(t/12.),b=fract(a+.5),weight=abs(2.*a-1.);
      vec2 wa,wb;
      float shift=(1.-poolFactor(inletLane(pos.x,pos.z).x))*v*12.;
      vec4 first=rippleSample(p+vec2(0.,shift*(a-.5)),f,v,wa);
      vec4 second=rippleSample(p+vec2(0.,shift*(b-.5)),f,v,wb);
      surface=mix(first,second,weight);
      warp=mix(wa,wb,weight);
    }else surface=rippleSample(p,f,v,warp);
    // Advect the local foam pattern on the particle clock in all five bays.
    float teethMask=estimated>.5 && kind>.5 && v>.001
      ?smoothstep(5.,10.,y)*(1.-smoothstep(14.,21.,y)):0.;
    // The last basin row and first apron row share the same station
    // and clock. Keep the foam on this clock through the first steps.
    float lipMask=estimated>.5 && v>.001 && ((kind>.5 && kind<4.5) ||
      (apronOut && pos.x>=54. && pos.x<=140.))
      ?smoothstep(14.,16.,y)*(1.-smoothstep(28.,34.,y)):0.;
    float surfaceMask=max(teethMask,lipMask);
    if(surfaceMask>0.){
      vec2 localWarp;
      vec4 local=rippleSample(vec2(pos.x,y-1.08*traceTime),f,v,localWarp);
      surface=mix(surface,local,surfaceMask);
      warp=mix(warp,localWarp,surfaceMask);
    }
    float cloud=surface.x,streak=surface.y,fines=surface.z,wave=surface.w;
    float relief=.31*cloud+.32*streak+.26*fines+.11*wave;
  `;
  mat.fragmentShader=mat.fragmentShader.replace(pattern,animate).replace('void main(){',surfaceCode+ripples+'\nvoid main(){')
    // Use a fixed phase origin across the rotating gate and stilling basin.
    // The geometric speed depends on head and would rescale all elapsed time.
    .replace('float phase=s-v*t;', 'float phase=estimated>.5 && kind> -1.5 && v>.001 ? y-1.08*t : s-v*t;')
    .replace('if(kind < -4.5 && estimated>.5){',
             'if(kind < -4.5 && estimated>.5 && sceneryOn<.5 && showParticles<.5){')
    .replace('gl_FragColor=vec4(col,mix(a,.985,white));',`
      // Preserve the froth on both flanks without washing out the tips.
      float gapMask=teethMask*(1.-smoothstep(.85,1.65,abs(pos.x-196.)));
      if(teethMask>0. && kind<4.5){
        float dx=pos.x-(64.+22.*(kind-1.));
        float gap=3.*(clamp(floor(dx/3.),-3.,2.)+.5);
        gapMask=teethMask*(1.-smoothstep(.73,1.15,abs(dx-gap)));
      }
      // Retain white water on the drop, with continuous contrast
      // across the change of material opacity at the lip.
      white*=1.-max(.57*gapMask,.46*lipMask);
      a=mix(a,.83,lipMask);
      if(sceneryOn>.5)col=reservoir(d,kind,wave,relief,gloss,fines,white,warp);
      if((kind< -4.5 || (kind< -3.5 && poolPhoto>.5)) && narrowOpacity>0.){
        // Same TWD97 mesh corners and z17 atlas as photoCoords.
        vec2 en=vec2(304079.0411,2761617.0716)+mat2(0.963040693,0.269355943,-0.269355943,0.963040693)*vec2(pos.x-108.,y-1.5);
        vec2 q=(en-vec2(303380.,2762320.))/1400.;
        vec2 t=mix(mix(vec2(.244493288,.315242003),vec2(5.292734352,.335273349),q.x),
                   mix(vec2(.224836759,5.391194092),vec2(5.272562370,5.411211881),q.x),-q.y);
        vec4 im=texture2D(narrowMap,vec2(t.x/6.,1.-(t.y+1.)/7.));
        col=mix(col,im.rgb,narrowOpacity*im.a);
        col=mix(col,vec3(.54,.96,.92),im.a*.7*(1.-smoothstep(.0,.055,contact.y)));
      }
      if(isolateInk>.5){
        col=vec3(.024,.16,.20);
        white=0.;
        a=1.;
      }
        // The foamy drop at Y=20–22.36 is shared by the basin and
        // the first apron step. Keep a single contrast ramp across it.
        float basinMask=((kind>.5 && kind<4.5) || (apronOut && pos.x>=54. && pos.x<=140.))
          ?smoothstep(1.,8.,y)*(1.-smoothstep(23.,30.,y)):0.;
        // Retain foam but avoid suppressing the moving tips behind glitter.
        col*=1.-.21*basinMask*white;
      if(showParticles>.5){
        vec3 clearSurface=col;
        float ink=flowInk(kind,run.xy,kind< -4.5?info.z:v,contact.y,kind< -4.5?v:1.,flowField);
        float exposed=estimated>.5?toothCover(kind,y):1.;
        col=mix(col,vec3(.944,1.,.994),ink*(1.-white*mix(.89,.25,max(basinMask,gapMask)))*exposed);
        if(gateTrace>7.5 && kind< -3.5 && kind> -4.5 && v>.001){
          vec2 inlet=inletLane(pos.x,pos.z);
          float spread=approachSpread();
          float a=53.-15.*spread,b=141.+14.*spread;
          float stepX=(b-a)*.25;
          float lane=inlet.x/.88+102.;
          float guide=a+stepX*(clamp(floor((lane-a)/stepX),0.,3.)+.5);
          float last=196.-2.5*spread;
          if(abs(lane-last)<abs(lane-guide))guide=last;
          float show=1.-smoothstep(112.,190.,pos.z);
          // A changing lateral coordinate must not rescale elapsed time.
          float phaseLane=guide>170.?82.72:.88*(64.+22.*clamp(floor((guide-a)/stepX),0.,3.)-102.);
          if(gateTrace>9.5){
            lane=inlet.x;
            float w=smoothstep(0.,.5,fwyWeight());
            guide=lane< -33.?-77.:lane<28.?0.:fwyWeight()>.5 && lane>=65.?76.:mix(73.,56.,w);
            show=smoothstep(119.,174.,pos.z)*(1.-smoothstep(401.,463.,pos.z));
          }
          float px=clamp(fwidth(lane),.08,1.6);
          float dash=fract((y+inletExtra(inlet.x,pos.z)-v*poolFactor(gateTrace>9.5 && guide>28. && guide<76.?56.:gateTrace>9.5?guide:phaseLane)*traceTime)/13.);
          if(gateTrace<9.5){
            float u=.88*(guide-102.);
            float dist=pos.z+inletExtra(u,0.)-inletExtra(u,pos.z);
            dash=fract((-approachTime(dist,.48*poolFactor(phaseLane))-traceTime)/9.+.31);
          }
          float glow=smoothstep(.18,.83,dash)*(1.-smoothstep(.83,.92,dash));
          float line=(1.-smoothstep(.25,1.35,abs(lane-guide)/px))*inlet.y;
          col=mix(col,mix(vec3(1.,.69,.18),vec3(1.,1.,.86),glow),line*(.65+.35*glow)*show);
        }
        // Wet fixed spans feed their crest. As head vanishes, retain
        // continuous particle tracks from both banks into adjacent gates.
        if(estimated>.5 && y> -58. && y<82. && v>.001 && (kind< -3.5 || kind> -1.5)){
          bool mark=gateTrace>7.5 && gateTrace<9.5;
          float width=clamp(metresPerPixel*1.85,.32,1.16);
          float x=y<0.?pos.x:flowField.x;
          float branch=0.;
          if(x<65. && mainFlow.x>.5){
            branch=max(transferInk(x,y,32.,56.6,width,mark),transferInk(x,y,43.,59.2,width,mark));
          }else if(x>130.){
            if(mainFlow.w>.5)branch=transferInk(x,y,160.,136.,width,mark);
            if(sideFlow>.5)branch=max(branch,transferInk(x,y,182.,194.65,min(width,.85),mark));
          }
          float diverted=branch*(1.-fixedOut)*exposed;
          col=mix(col,mark?vec3(1.,.85,.40):vec3(.944,1.,.994),diverted*.91);
          if(mark && fixedOut>0. && y<0. && y> -30.){
            float u=gateX(inletLane(pos.x,-y).x);
            float axis=u<28.?14.5:u<53.?40.5:u<166.?153.5:179.;
            float dist=-y+inletExtra(inletLane(pos.x,-y).x,0.)-inletExtra(inletLane(pos.x,-y).x,-y);
            float pulse=fract((tailClock(axis,-dist)-traceTime)/9.+.31);
            float tip=smoothstep(.18,.83,pulse)*(1.-smoothstep(.83,.92,pulse));
            float weight=(1.-smoothstep(18.,30.,-y))*(1.-smoothstep(.12,width,abs(u-axis)));
            col=mix(col,vec3(1.,.85,.40),fixedOut*weight*(.53+.47*tip));
          }
        }
        bool riverTrace=gateTrace>4.5;
        bool fixedTrace=gateTrace>2.5 && !riverTrace;
        bool mainTrace=gateTrace>1.5 && !fixedTrace;
        bool tracked=gateTrace>8.5?false:gateTrace>7.5?(kind> -1.5 || kind< -4.5):riverTrace?kind< -4.5:fixedTrace?(fixedOut>0. && (apronOut || abs(kind)<.5 || kind< -4.5)):
                     mainTrace?(apronOut || (kind>.5 && kind<4.5) || kind< -4.5):
                               (sideFlow>.5 && (kind>4.5 || kind< -4.5));
        if(gateTrace>.5 && estimated>.5 && tracked){
          // Use the same inverse streamline coordinate and clock as the
          // moving white streaks. The highlight stays on the water mesh.
          float axis=gateTrace>7.5?(flowField.x<85.?64.:130.):gateTrace>6.5?(flowField.x<85.?65.:154.):gateTrace>5.5?(flowField.x<85.?76.:94.):riverTrace?(y>775.?(flowField.x<85.?43.:166.):(flowField.x<163.?116.:227.)):gateTrace>3.5?(flowField.x<166.?153.5:179.):fixedTrace?(flowField.x<27.5?14.5:40.5):
                     mainTrace?64.+22.*clamp(floor((flowField.x-53.)/22.),0.,3.):196.;
          bool full=gateTrace>7.5 && gateTrace<8.5;
          if(full && y<182.){
            float u=flowField.x;
            axis=u<53.?(u<28.?14.5:40.5):u<141.?64.+22.*floor((u-53.)/22.):u<166.?153.5:u<192.?179.:196.;
          }
          float dx=abs(flowField.x-axis);
          if(axis>=64. && axis<=130. && y>0. && y<27. && (gateTrace>7.5 || (gateTrace>1.5 && gateTrace<2.5)))
            dx=abs(dx-basinTurn(y));
          float px=clamp(length(vec2(dFdx(flowField.x),dFdy(flowField.x))),.065,fixedTrace?4.:mainTrace?2.4:1.2);
          float pulse=fract((tailClock(axis,y)-traceTime)/9.+.31);
          float tip=smoothstep(.18,.83,pulse)*(1.-smoothstep(.83,.92,pulse));
          float line=1.-smoothstep(.18+1.08*tip,1.45+1.14*tip,dx/px);
          float fade=gateTrace>6.5?1.:riverTrace?smoothstep(144.,182.,y)*(1.-smoothstep(750.,775.,y))+smoothstep(775.,812.,y)*(1.-smoothstep(1030.,1070.,y)):fixedTrace?smoothstep(13.5,16.,y)*(1.-smoothstep(108.,137.,y)):
                     mainTrace?exposed*outletOpen(axis)*smoothstep(13.5,16.,y)*(1.-smoothstep(138.,166.,y)):
                              smoothstep(8.,18.,y)*(1.-smoothstep(119.,148.,y));
          if(full && y<182.){
            float extra=(axis==64. || axis==130.)?1.:1.-smoothstep(110.,182.,y);
            fade*=extra*outletOpen(axis)*exposed;
          }
          if(fixedTrace)fade*=fixedOut;
          col=mix(col,mix(vec3(1.,.74,.24),vec3(1.,1.,.78),tip),line*fade*(.65+.35*tip));
        }
        // Keep the particle footprint off the first two fixed spans'
        // dividing piers and the two sides of FG-1 (weir.py, 2 m wide).
        if(estimated>.5 && pos.x<77. && y>=0. && y<21.){
          float pier=min(min(abs(pos.x-1.),abs(pos.x-28.)),min(abs(pos.x-53.),abs(pos.x-75.)));
          float mask=mix(smoothstep(1.,1.24,pier),1.,smoothstep(20.,21.,y));
          col=mix(clearSurface,col,mask);
        }
        // D-106–109. Keep wide streaks off the 2 m guide walls.
        // Feather only the overlay, leaving water and the structure intact.
        if(estimated>.5 && y>=0. && y<53. && pos.x>190.){
          float wall=min(abs(pos.x-192.),abs(pos.x-200.));
          float open=mix(smoothstep(1.,1.24,wall),1.,smoothstep(52.,53.,y));
          col=mix(clearSurface,col,open);
        }
      }
      float film=1.;
      if(estimated>.5 && v>.001 && (abs(kind)<.5 || (apronOut && (pos.x<53. || pos.x>141.)))){
        film=mix(1.,smoothstep(0.,.04,stageEL-13.5),smoothstep(0.,1.51,y));
      }
      gl_FragColor=vec4(col,mix(a,.985,white)*film);`);
  mat.onBeforeRender=()=>{sunMap.value=light.shadow.map?.texture||null};
  mat.needsUpdate=true;
  // A small mirrored colour pass for the real bridge silhouettes, buildings
  // and hills. Cache between camera changes. The orthographic projection
  // lets us project each fragment at its own water elevation.
  const virtualCamera=new T.OrthographicCamera();
  const target=new T.WebGLRenderTarget(768,512,{depthBuffer:true});
  const mirrorPass=new T.ShaderMaterial({
    side:T.DoubleSide,vertexColors:true,
    vertexShader:`
      varying vec3 paint;
      varying float h;
      void main(){
        vec4 world=modelMatrix*vec4(position,1.);
        h=world.y-mix(13.45,6.80,smoothstep(0.,50.,-world.z));
        paint=color.rgb;
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader:`
      varying vec3 paint;
      varying float h;
      void main(){
        if(h<0.0)discard;
        gl_FragColor=vec4(paint,1.);
      }`
  });
  let signature='';
  function reflect(){
    reflection.value=mode.value && waterOn && reach.ground.visible ?
      Math.min(1,Math.max(0,(1.3-pitch)*2.65)):0;
    if(!reflection.value)return;
    const key=[center.x,center.y,center.z,yaw,pitch,span,W,H,cOn,abOn,leftOn,upOn,
      ...scene.children.filter(m=>m.isMesh).map(m=>+m.visible)].join('/');
    if(key===signature)return;
    signature=key;
    const w=Math.max(1,Math.min(960,Math.round(W*.79))),h=Math.max(1,Math.round(w*H/Math.max(1,W)));
    target.setSize(w,h);
    cam.updateMatrixWorld(true);
    const flipped=new T.Matrix4().makeScale(1,-1,1);
    virtualCamera.copy(cam);
    virtualCamera.matrixAutoUpdate=false;
    virtualCamera.matrix.multiplyMatrices(flipped,cam.matrixWorld);
    virtualCamera.updateMatrixWorld(true);
    // Mirror the sightline through the point on the local water surface.
    mirrorMatrix.value.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
    mirror.value=target.texture;
    const hidden=[water.group,reach.pool,reach.tail];
    scene.traverseVisible(m=>{
      if(m.isMesh&&!m.geometry.hasAttribute('color')||m.isLineSegments)hidden.push(m);
    });
    const visible=new Set(hidden.filter(m=>m.visible));
    for(const m of visible)m.visible=false;
    const before=ren.shadowMap.needsUpdate;
    ren.shadowMap.needsUpdate=false;scene.overrideMaterial=mirrorPass;
    try{
      ren.setRenderTarget(target);ren.render(scene,virtualCamera);
    }finally{
      scene.overrideMaterial=null;ren.setRenderTarget(null);
      ren.shadowMap.needsUpdate=before;
      for(const m of visible)m.visible=true;
    }
  }
  const bayNumbers=Array.from({length:4},(_,i)=>{
    const badge=document.createElement('span');
    badge.className='bayNumber';badge.hidden=true;badge.textContent=i+1;
    $('stage').append(badge);
    return badge;
  });
  function prepare(){
    pixel.value=span/Math.max(1,W);
    mat.uniforms.poolPhoto.value=Number(basinView===15&&['joint','join1','join2','join3','join4','baffles','gap1','gap2','gap3','gap4','teeth','combined','chute','basin','transfer','westFW','eastFW','corridor','seam','poolwide','piers','fwy'].includes(downstreamView));
    mat.uniforms.narrowOpacity.value=basinView===15&&['joint','join1','join2','join3','join4','baffles','gap1','gap2','gap3','gap4','teeth','combined','chute','basin','transfer','westFW','eastFW','corridor','seam','outlets','channel','shoal','narrow','leftarm','tip','exit','reach','poolwide','piers','fwy'].includes(downstreamView)?ortho.alpha.value:0;
    const highlight=enabled.value&&reach.tail.visible&&reach.outlet?.estimated&&
      !$('downViews').hidden&&!$('gateNote').hidden&&$('gateMark').checked;
    const main=highlight&&(downstreamView==='main'||downstreamView==='apron');
    const right=highlight&&downstreamView==='right';
    const fixed=right||highlight&&(downstreamView==='fixed'||downstreamView==='gravel');
    const river=highlight&&['joint','join1','join2','join3','join4','baffles','gap1','gap2','gap3','gap4','teeth','combined','chute','basin','transfer','westFW','eastFW','corridor','seam','outlets','bar','channel','shoal','narrow','leftarm','tip','exit','reach','poolwide','piers','fwy'].includes(downstreamView);
    mat.uniforms.gateTrace.value=highlight&&downstreamView==='fwy'?10:river?(['poolwide','piers','fwy'].includes(downstreamView)?9:['joint','join1','join2','join3','join4','baffles','gap1','gap2','gap3','gap4','teeth','combined','chute','basin','transfer','westFW','eastFW','corridor','seam','outlets','reach'].includes(downstreamView)?8:downstreamView==='exit'?7:downstreamView==='tip'?6:5):right?4:fixed?3:main?2:highlight?1:0;
    if(main||fixed)cam.updateMatrixWorld();
    bayNumbers.forEach((b,i)=>{
      b.hidden=!main&&!right&&!(fixed&&i<3);
      if(b.hidden)return;
      const spill=fixed&&i<2;
      b.classList.toggle('fixedSpan',spill);
      b.textContent=right?['FW-3','FW-4','4','5'][i]:spill?'FW-'+(i+1):fixed?'1':i+1;
      const p=new T.Vector3(right?[153.5,179,130,196][i]:fixed?[14.5,40.5,64][i]:64+i*22,stage,right&&i===2?-13:8).project(cam);
      b.hidden=Math.abs(p.x)>(spill?.90:.96)||Math.abs(p.y)>.95;
      b.style.left=(p.x+1)*50+'%';b.style.top=(1-p.y)*50+'%';
    });
    // OSM land cover is still visible when all 3D objects are hidden.
    $('osmCredit').hidden=!reach.ground.visible||(!mode.value&&
      (!$('cityOn').checked||!['bridges','buildings','dykes','streets','trees'].some(id=>$(id).checked)));
    if(reach.pool.visible){
      // Use the same two reference surfaces even when a low-water view is
      // opened first. The existing fragment shader clips at the actual EL.
      const i=$('scenario').value==='report'?Number($('reportFlow').value):-1;
      const pair=REPORT_CASES[i]||REPORT_CASES[4],levels=BRIDGE_EL[i];
      mat.uniforms.headSpan.value.set(pair[1],pair[2]);
      streakCoordinates(T,reach.pool.geometry,false,pair[2],levels?levels[1]-pair[2]:0);
      streakCoordinates(T,reach.pool.geometry,false,pair[1],levels?levels[0]-pair[1]:0,'lowStrand');
      // Continuous visual strength over the final 8 cm of overflow.
      const head=Math.max(0,Math.min(1,(model.stage-13.50)/.08));
      mat.uniforms.fixedOut.value=model.wet.some(name=>name.startsWith('FW-'))?head*head*(3-2*head):0;
      const chart=streakCoordinates(T,reach.tail.geometry,true,stage,0,'strand',reach.outlet);
      mat.uniforms.tailMap.value=chart||null;
      mat.uniforms.edges.value=chart?.edges||null;
      mat.uniforms.rightBand.value=chart?.rightBand||null;
      mat.uniforms.fixedBand.value=chart?.fixedBand||null;
    }
    reflect();
  }
  function advance(dt){
    if(enabled.value)clock.value+=dt*Number($('particleRate').value);
  }
  function update(){
    mode.value=Number($('natural').checked);
    city.setRealistic(!!mode.value);
    enabled.value=Number($('particles').checked);
    $('densityOut').textContent=$('particleDensity').value+'%';
    $('speedOut').textContent=$('particleRate').value+'×';
    density.value=Number($('particleDensity').value)*.01;
    $('particleRate').disabled=$('particleDensity').disabled=!enabled.value;
    request();
  }
  for(const id of ['natural','particles','particleDensity','particleRate','gateMark'])$(id).oninput=update;
  function seeFlow(j){
    if(!$('terrain').checked)$('terrain').click();
    if(!waterOn)$('waterToggle').click();
    if(!playing)$('pauseFlow').click();
    $('particles').checked=true;update();showArea(j);
  }
  $('seeFlow').onclick=()=>seeFlow(1);
  $('seePool').onclick=()=>seeFlow(14);
  $('seeTail').onclick=()=>seeFlow(15);
  update();
  function seek(seconds){
    clock.value=seconds;
    water.time.value=seconds/16;
  }
  return {advance,prepare,seek,isolate:on=>{mat.uniforms.isolateInk.value=Number(on)},inspect:()=>({time:clock.value,pixel:pixel.value,
    visible:waterOn&&!!enabled.value,rate:Number($('particleRate').value),density:density.value,
    movement:[mat.uniforms.poolVelocity.value,mat.uniforms.tailFlow.value],
    surface:!!mode.value,mirror:reflection.value,shadow:!!sunMap.value})};
}
