// Shared clock and light-weight, tileable value noise. Units in the shader are for display only.
function createWater(T,scene) {
  const group=new T.Group();
  group.name='Water';
  scene.add(group);
  const time={value:0}, pixels=new Uint8Array(256*256);
  let seed=3686;
  for(let i=0;i<pixels.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;pixels[i]=seed>>>24;
  }
  const tex=new T.DataTexture(pixels,256,256,T.RedFormat);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;tex.needsUpdate=true;
  const mat=new T.ShaderMaterial({
    uniforms:{elapsed:time,rnd:{value:tex},stageEL:{value:0},poolVelocity:{value:0},terrainOn:{value:0},
      bridgeRise:{value:0},tailEL:{value:0},estimated:{value:0},tailFlow:{value:0},sideFlow:{value:0},
      mainFlow:{value:new Float32Array(4)}},
    side:T.DoubleSide,transparent:true,depthWrite:false,
    vertexShader:`
    attribute vec4 flow;
    attribute vec4 sizes;
    uniform float elapsed;
    uniform float stageEL,poolVelocity,bridgeRise,tailEL,tailFlow;
    varying vec4 run;
    varying vec4 info;
    varying vec3 pos;
    varying vec2 contact;
    void main(){
      info=sizes;
      pos=position;
      run=flow;
      contact=vec2(1.);
      if(sizes.w < -4.5){
        pos.y=sizes.x;
        contact=vec2(-sizes.z,pos.y-position.y);
        run.x=flow.z;
        run.z=tailFlow;
        info=vec4(.98,.985,sizes.y,-5.);
      }else if(sizes.w < -3.5){
        pos.y=stageEL+bridgeRise*flow.z;
        contact=vec2(stageEL-sizes.z,pos.y-position.y);
        run.z=poolVelocity;
        info=vec4(.98,.99,1.,-4.);
      }
      float s=flow.y-flow.z*elapsed;
      float choppy=sin(flow.x*2.4+s*4.3)*sin(2.3*s-flow.x*1.65);
      float crest=sin(6.9*s+.8*sin(flow.x*3.4+s*.6));
      pos.y+=flow.w*flow.w*(choppy*.072+crest*.035);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
    }`,
    fragmentShader:`
    uniform float elapsed,terrainOn,sideFlow,tailEL,estimated;
    uniform vec4 mainFlow;
    uniform sampler2D rnd;
    varying vec4 run,info;
    varying vec3 pos;
    varying vec2 contact;
    float n(vec2 x){return texture2D(rnd,(x+.5)/256.).r;}
    void main(){
      float t=elapsed;
      float v=run.z;
      float s=run.y;
      float x=info.w < -2.5?run.x:pos.x;
      float y=-pos.z;
      float f=run.w;
      float d=info.x;
      float a=info.y;
      float edge=info.z;
      float kind=info.w;
      if(kind < -3.5){
        if(contact.x<0. || contact.y<=0.)discard;
        if(kind < -4.5){
          // The receiving pool feeds a narrower channel. Deflect the
          // texture at the right-bank confluence without changing water EL.
          x=pos.x;
          float branch=smoothstep(132.,173.,x)*(1.-smoothstep(70.,91.,y));
          float crossFlow=x-run.x;
          float along=run.y;
          float lateral=clamp((196.-x)/60.,0.,1.);
          float bend=59.+15.*lateral+5.*sin(3.14159*lateral);
          // Slight lateral steering at the regulating gate. Avoid distorting
          // the time coordinate across the broad backwater pool.
          s=estimated>.5?along-branch*.42*(x-150.):mix(along,75.+143.-x,branch);
          float rollers=estimated>.5?1.-smoothstep(35.,60.,y):1.-smoothstep(59.,74.,y);
          float gate=x<75.?mainFlow.x:x<97.?mainFlow.y:x<119.?mainFlow.z:mainFlow.w;
          float jets=smoothstep(48.,56.,x)*(1.-smoothstep(138.,146.,x))*gate;
          float ribs=pow(.5+.5*cos((x-55.5)*1.653),2.);
          f=rollers*jets*(.12+.34*ribs)*min(v,1.)+
            .33*sideFlow*smoothstep(185.,194.,x)*(1.-smoothstep(52.,64.,y));
          x=estimated>.5?crossFlow+branch*.26*(y-bend):mix(crossFlow,y-bend+48.,branch);
          d=mix(.39,.98,smoothstep(0.,estimated>.5?1.75:.82,contact.y));
        }else{
          d=mix(.38,.98,smoothstep(0.,1.4,contact.y));
          float bankDistance=min(pos.x,209.-pos.x)-.65*y;
          a*=smoothstep(0.,1.5,bankDistance);
        }
        a*=mix(.56,1.,smoothstep(0.,.22,contact.y));
      }
      // Join the central and right-bank strips to the same outlet waterline.
      if(terrainOn>.5 && (kind>4.5 || (kind<-.5 && kind>-1.5))){
        if(estimated>.5 && y>=(kind>4.5?52.:30.)){
          if(pos.y<=tailEL)discard;
          a*=smoothstep(0.,.055,pos.y-tailEL);
        }else if(y>59.)discard;
      }
      float phase=s-v*t;
      vec2 p=vec2(x,phase);
      vec2 broad=p*vec2(.36,.27);
      vec2 warp=vec2(n(broad),n(broad+vec2(18.,42.)))-.5;
      vec2 q=p+warp*(.54+f*.88);
      float squeeze=1.-.55*smoothstep(1.,2.,v);
      float cloud=n(q*vec2(1.9,1.*squeeze));
      float streak=n(q*vec2(4.4,1.9*squeeze)+.18*warp);
      float fines=n(q*vec2(11.6,5.8*squeeze));
      float wave=n(p*vec2(.84,4.8)+warp*1.27);
      float relief=.31*cloud+.32*streak+.26*fines+.11*wave;
      float reflections=smoothstep(.615,.88,wave*.56+streak*.24+cloud*.2);
      float gloss=pow(max(0.,1.-abs(wave-.71)*8.),3.)*smoothstep(.44,.73,cloud);
      float shallow=clamp(1.-d+.14*warp.x+.18*(relief-.5),0.,1.);
      vec3 col=mix(vec3(.069,.31,.337),vec3(.17,.60,.61),shallow);
      col+=vec3(.075,.13,.12)*warp.y+vec3(.18,.24,.235)*(relief-.50);
      col+=vec3(.31,.34,.32)*(reflections*.46+gloss*.54);
      if(kind < -4.5 && estimated>.5){
        // Short, intermittent surface streaks, advected by the section
        // travel coordinate. Their spacing and brightness are illustrative.
        float streakX=x+.50*sin(.106*y+.4*x)+.21*warp.x;
        float trace=1.-smoothstep(.016,.067,abs(fract(.105*streakX+.5)-.5));
        float pulse=smoothstep(.55,.9,n(vec2(floor(.105*streakX+.5)*6.,phase*.16)));
        col+=vec3(.25,.33,.32)*trace*pulse*smoothstep(.27,1.0,contact.y)*smoothstep(52.,84.,y);
      }
      if(kind>0.) {
        float period=kind==5.?1.65:1.78;
        float jet=abs(fract((run.x+.065*warp.y)/period+.50)-.5)*period;
        float ribs=(1.-smoothstep(.08,.34,jet))*smoothstep(4.8,6.4,y)*(1.-smoothstep(9.,12.,y));
        f+=ribs*.31;
        f*=.87+.23*cloud;
      }
      if(kind<-.5 && kind>-1.5) {
        float lines=abs(fract((y-20.4+.16*warp.y)/3.8+.5)-.5);
        f+=.14*(1.-smoothstep(.045,.12,lines))*(1.-smoothstep(51.,56.,y));
        col*=.86+.18*n(vec2(x*.52,phase*.28));
      }
      float bank=1.-smoothstep(.01,.50,edge);
      if(kind>-1.5)col*=1.-bank*.18;
      float air=clamp(.07+f*.69+(relief-.50)*1.52,0.,1.);
      float white=clamp(smoothstep(.28,.85,air)*smoothstep(.035,.33,f)*.84+f*.28,0.,1.);
      col=mix(col,vec3(.865,.963,.97)+.16*(fines-.5),white);
      gl_FragColor=vec4(col,mix(a,.985,white));
    }`
  });
  mat.forceSinglePass=true;
  // A strip keeps its mesh and triangle indices while the waterline moves.
  // Spare rows absorb small changes in the number of profile subdivisions.
  const cache=new Map();
  const lengths=[],steps=[],sample=new Float64Array(6);
  function allocate(cols,n,fine) {
    const capacity=fine?Math.ceil((n+4)/16)*16:n;
    const stride=cols+1,count=capacity*stride;
    const g=new T.BufferGeometry();
    for(const [key,size] of [['position',3],['flow',4],['sizes',4]]) {
      const attr=new T.BufferAttribute(new Float32Array(count*size),size);
      g.setAttribute(key,attr.setUsage(T.DynamicDrawUsage));
    }
    const Index=count<=65535?Uint16Array:Uint32Array;
    const idx=new Index((capacity-1)*cols*6);
    let p=0;
    for(let row=1;row<capacity;row++)for(let j=1;j<=cols;j++) {
      const i=row*stride+j;
      idx[p++]=i-stride-1;idx[p++]=i-stride;idx[p++]=i;
      idx[p++]=i-stride-1;idx[p++]=i;idx[p++]=i-1;
    }
    g.setIndex(new T.BufferAttribute(idx,1));
    g.boundingSphere=new T.Sphere();
    return g;
  }
  function updateStrip({name,rows,options:o},dynamic) {
    const fish=o.part==='fish',fine=!!o.crest||o.apron;
    const width=r=>Math.hypot(r[0]-r[2],r[1]-r[3]);
    const cols=fine?Math.ceil(width(rows[0])/.20):1;
    const stride=cols+1;
    let n=1;
    for(let j=1;j<rows.length;j++) {
      const a=rows[j-1],b=rows[j];
      lengths[j]=Math.hypot((b[0]+b[2]-a[0]-a[2])*.5,(b[1]+b[3]-a[1]-a[3])*.5,b[4]-a[4]);
      steps[j]=fine?Math.max(1,Math.ceil(lengths[j]/.23)):1;
      n+=steps[j];
    }
    const speed=o.speed??1;
    let item=cache.get(name);
    if(!item) {
      const ob=new T.Mesh(allocate(cols,n,fine),mat);
      ob.name=name;ob.userData.part=o.part;ob.renderOrder=o.edge?1:2;
      group.add(ob);
      item={ob,cols,speed,phase:0};cache.set(name,item);
    }else if(cols!==item.cols||n*stride>item.ob.geometry.attributes.position.count) {
      item.ob.geometry.dispose();
      item.ob.geometry=allocate(cols,n,fine);
      item.cols=cols;
    }
    // A speed change must not apply retroactively to the whole elapsed clock.
    if(dynamic||item.dynamic)item.phase+=(speed-item.speed)*time.value;
    else if(speed!==item.speed)item.phase=0;
    item.speed=speed;item.dynamic=dynamic;
    const g=item.ob.geometry,attr=g.attributes;
    const verts=attr.position.array,flow=attr.flow.array,sizes=attr.sizes.array;
    const approach=name.endsWith('.Approach'),pool=approach||o.part==='pool'&&!o.edge;
    const kind=fish?-3:o.part==='pool'||approach?-2:o.apron?-1:o.id||0;
    const depth=o.depth??.4,opacity=o.alpha??.8;
    let s=(o.offset||0)+item.phase,v=0,u=0;
    let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
    function emit(r) {
      const x=r[0],y=r[1],xx=r[2],yy=r[3],h=r[4],bubbles=r[5];
      x0=Math.min(x0,x,xx);y0=Math.min(y0,y,yy);z0=Math.min(z0,h);
      x1=Math.max(x1,x,xx);y1=Math.max(y1,y,yy);z1=Math.max(z1,h);
      const w=width(r),mid=o.id?(xx+x)*.5:0;
      const blend=pool?1:o.crest?Math.max(0,1-y/o.crest):0;
      const d=depth+blend*(.98-depth),a=opacity+blend*(.99-opacity);
      for(let j=0;j<stride;j++){
        const k=j/cols,px=x+(xx-x)*k;
        verts[v++]=px;verts[v++]=h;verts[v++]=-y-(yy-y)*k;
        flow[u]=fish?w*(k-.5):px-mid;flow[u+1]=s;flow[u+2]=speed;flow[u+3]=bubbles;
        sizes[u]=d;sizes[u+1]=a;sizes[u+2]=Math.min(k,1-k)*w;sizes[u+3]=kind;
        u+=4;
      }
    }
    emit(rows[0]);
    for(let j=1;j<rows.length;j++) {
      const a=rows[j-1],b=rows[j],sub=steps[j];
      for(let k=1;k<sub;k++) {
        s+=lengths[j]/sub;
        for(let i=0;i<6;i++)sample[i]=a[i]+(b[i]-a[i])*k/sub;
        emit(sample);
      }
      s+=lengths[j]/sub;emit(b);
    }
    // Only the active rows participate in drawing and frustum tests.
    g.setDrawRange(0,(n-1)*cols*6);
    g.boundingSphere.center.set((x0+x1)*.5,(z0+z1)*.5,-(y0+y1)*.5);
    g.boundingSphere.radius=Math.hypot(x1-x0,y1-y0,z1-z0)*.5+.15;
    attr.position.needsUpdate=attr.flow.needsUpdate=attr.sizes.needsUpdate=true;
  }
  function setVisible(parts,on){
    group.visible=on;
    for(const o of group.children)o.visible=parts[o.userData.part]!==false;
  }
  function rebuild(model,dynamic=false){
    const active=new Set();
    for(const strip of model.strips) {
      active.add(strip.name);
      updateStrip(strip,dynamic);
    }
    for(const [name,{ob}] of cache)if(!active.has(name)) {
      group.remove(ob);ob.geometry.dispose();cache.delete(name);
    }
  }
  return {group,time,rebuild,setVisible,material:mat};
}
