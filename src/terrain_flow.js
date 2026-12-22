// Shared registration with the DEM review page. Local X points towards WP2,
// Y increases downstream. The viewer uses (X, EL, -Y), at true vertical scale.
function terrainFrame(grid){
  const [[e0,n0],[e1,n1]]=grid.axis, d=Math.hypot(e1-e0,n1-n0);
  const u=(e1-e0)/d,v=(n1-n0)/d, east=(e0+e1)/2,north=(n0+n1)/2;
  function local(e,n){
    return [108+u*(e-east)+v*(n-north),1.5-v*(e-east)+u*(n-north)];
  }
  function world(x,y){
    return [east+u*(x-108)-v*(y-1.5),north+v*(x-108)+u*(y-1.5)];
  }
  function node(k){
    return local(grid.first[0]+grid.spacing*(k%grid.size),
                 grid.first[1]-grid.spacing*Math.floor(k/grid.size));
  }
  function elevation(heights,x,y){
    const [e,n]=world(x,y);
    const w=grid.size;
    function cell(v){
      if(v<-.0001||v>w-1+.0001)throw RangeError('Outside DEM');
      return Math.max(0,Math.min(w-1,v));
    }
    const col=cell((e-grid.first[0])/grid.spacing),row=cell((grid.first[1]-n)/grid.spacing);
    const i=Math.min(w-2,Math.floor(col)),j=Math.min(w-2,Math.floor(row)),a=col-i,b=row-j,k=j*w+i;
    return a+b<=1?(1-a-b)*heights[k]+a*heights[k+1]+b*heights[k+w]:
      (a+b-1)*heights[k+w+1]+(1-a)*heights[k+w]+(1-b)*heights[k+1];
  }
  return {node,world,local,elevation};
}

// Tables 3-3 and 3-4: section 25 (H25 at P02 RS 6092), flat / raised.
// The longitudinal drawdown curve and tailwater beyond the apron are illustrative.
const BRIDGE_EL=[[11.97,13],[11.98,13],[12.01,13.03],[12.18,13.21],[12.68,13.77],[12.62,13.73]];
// Other report cases and manual modes retain the original illustrative waterline.
const SCHEMATIC_TAIL=5.41;
function tailProfile(grid,index){
  const data=grid.tailwater.cases[index+1];
  if(!data)return {estimated:false,top:SCHEMATIC_TAIL,apron:SCHEMATIC_TAIL,
    level:()=>SCHEMATIC_TAIL,speed:()=>1.06,travel:y=>y/1.06};
  if(data.q!==REPORT_CASES[index][0])throw Error('Tailwater case mismatch');
  const values=data.profile_el_m_v_ms;
  const stations=grid.tailwater.stations;
  function lineY(line,x){
    let i=1;
    while(i<line.length-1&&x>line[i][0])i++;
    const [a,b]=line[i-1],[c,d]=line[i];
    return b+(d-b)*Math.min(1,Math.max(0,(x-a)/(c-a)));
  }
  // Follow the actual oblique cross sections. Interpolate only between
  // adjacent waterlines, holding the first and last values at the display ends.
  function sample(x,y,col){
    let lower=lineY(stations[0].line,x);
    if(y<=lower)return values[0][col];
    for(let i=1;i<stations.length;i++){
      const upper=lineY(stations[i].line,x);
      if(y<=upper)return values[i-1][col]+(values[i][col]-values[i-1][col])*(y-lower)/(upper-lower);
      lower=upper;
    }
    return values.at(-1)[col];
  }
  const level=(x,y)=>sample(x,y,0),speed=(x,y)=>sample(x,y,1);
  // Advect a common phase by integrated travel time. Varying v*t directly
  // would stretch the texture progressively more with every playback loop.
  const travel=new Float64Array(Math.ceil(grid.size*grid.spacing*Math.SQRT2)+2), guide=grid.axisGuide;
  let k=1;
  for(let y=1;y<travel.length;y++){
    while(k<guide.length-1&&y>guide[k][0])k++;
    const [a,b]=guide[k-1],[c,d]=guide[k];
    const x=b+(d-b)*Math.min(1,Math.max(0,(y-a)/(c-a)));
    travel[y]=travel[y-1]+1/speed(x,y-.5);
  }
  const at=y=>travel[Math.floor(y)]+(y%1)*(travel[Math.floor(y)+1]-travel[Math.floor(y)]);
  return {estimated:true,apron:values[0][0],top:Math.max(...values.map(v=>v[0])),
    level,speed,travel:y=>at(y)-travel[55]+55,
    station:rs=>values[stations.findIndex(s=>s.rs===rs)]};
}
function headProfile(section,index){
  const pair=BRIDGE_EL[index];
  if(!pair)return {fraction:()=>0,rise:()=>0,required:p=>p[2]};
  const [,lo,hi]=REPORT_CASES[index], gain=(pair[1]-pair[0])/(hi-lo);
  const fraction=(x,y)=>Math.sqrt(Math.max(0,Math.min(1,y/Math.min(-300,section.intercept_m+section.gradient*x))));
  const rise=stage=>pair[0]+gain*(stage-lo)-stage;
  // Invert local EL as a function of headwater EL before tracing connectivity.
  function required([x,y,h]){
    const t=fraction(x,y);
    return (h-t*(pair[0]-gain*lo))/(1+t*(gain-1));
  }
  return {fraction,rise,required};
}
function terrainChecks(frame,heights,sections,profile,downstream){
  const [cx,cy]=sections['5532'].low_xyz_m;
  const points=[{id:'A',x:108,y:-40},{id:'B',x:108,y:59},{id:'C',x:cx,y:cy}];
  for(const p of points)p.ground=frame.elevation(heights,p.x,p.y);
  function compare(model){
    const f=profile();
    points[0].level=model.stage+f.rise(model.stage)*f.fraction(points[0].x,points[0].y);
    for(const i of [1,2])points[i].level=downstream().level(points[i].x,points[i].y);
    return points;
  }
  return compare;
}

// Clip native triangles at the approach plane, never through the weir or
// around a gate. The two flanks open upstream from the existing pool ends.
// Z values at new vertices come from the same triangles used for rendering.
function reachTriangles(points,indices,down=false,required=p=>p[2],inlet=()=>false){
  const vertices=[],faces=[],links=[],ids=new Map(),seeds=[];
  const start=down?.estimated?30:55;
  // The outer limits are the actual DEM edges. RS 6092 and RS 5131 are
  // internal controls, not cut planes. Retain only hydraulically connected cells.
  const planes=down?[p=>p[1]-start]:
    [p=>-p[1],p=>p[0]-.65*p[1],p=>209-p[0]-.65*p[1]];
  function clip(poly,side){
    const out=[];
    let a=poly.at(-1),da=side(a);
    for(const b of poly){
      const db=side(b);
      if((db>=0)!==(da>=0)){
        const t=da/(da-db);
        out.push(a.map((x,j)=>x+t*(b[j]-x)));
      }
      if(db>=0)out.push(b);
      a=b;da=db;
    }
    return out;
  }
  function key(p){
    const k=Math.round(p[0]*1e5)+','+Math.round(p[1]*1e5);
    if(!ids.has(k)){
      const i=vertices.length;
      ids.set(k,i);vertices.push(p);links.push(new Set());
      if(down?p[1]>=55&&p[1]<=60&&p[0]>=54&&p[0]<=140:
          Math.abs(p[1])<1e-6||inlet(p))seeds.push(i);
    }
    return ids.get(k);
  }
  for(let i=0;i<indices.length;i+=3){
    const a=points[indices[i]],b=points[indices[i+1]],c=points[indices[i+2]];
    if((down?Math.max(a[1],b[1],c[1])<start:Math.min(a[1],b[1],c[1])>0)||
       Math.min(a[2],b[2],c[2])>(down?down.top:13.80))continue;
    let poly=[a,b,c];
    for(const side of planes){
      poly=clip(poly,side);
      if(poly.length<3)break;
    }
    if(poly.length<3)continue;
    // Leave the FG-5 chute and the fishway to their dedicated strip geometry.
    if(down?.estimated&&Math.min(a[1],b[1],c[1])<52){
      addPolygon(clip(clip(poly,p=>52-p[1]),p=>191-p[0]));
      addPolygon(clip(poly,p=>p[1]-52));
    }else addPolygon(poly);
  }
  function addPolygon(poly){
    if(poly.length<3)return;
    const p=poly.map(key);
    for(let j=2;j<p.length;j++){
      const face=[p[0],p[j-1],p[j]];
      if(new Set(face).size<3)continue;
      faces.push(face);
      for(let k=0;k<3;k++){
        const u=face[k],v=face[(k+1)%3];
        links[u].add(v);links[v].add(u);
      }
    }
  }
  // Reservoir water connects to the weir face or the incoming channel at
  // the south edge. A high shoal at low flow can separate the two sources.
  const cost=down?vertices.map(([x,y,z])=>z-down.level(x,y)):vertices.map(required);
  const level=new Float64Array(vertices.length).fill(Infinity);
  const queue=seeds.slice();
  for(const k of seeds)level[k]=cost[k];
  for(let i=0;i<queue.length;i++){
    const k=queue[i];
    for(const j of links[k]){
      const candidate=Math.max(level[k],cost[j]);
      if(candidate<level[j]){level[j]=candidate;queue.push(j)}
    }
  }
  // A wet part of a planar triangle is connected to its lowest vertex.
  const triangles=[];
  for(const f of faces){
    const threshold=Math.min(...f.map(i=>level[i]));
    if(threshold<=(down?0:13.78))triangles.push({threshold,points:f.map(i=>vertices[i])});
  }
  return triangles;
}

function createReach(T,scene,water,grid,heights){
  const frame=terrainFrame(grid), size=grid.size;
  if(heights.length!==size*size)throw Error('DEM length mismatch');
  const g=new T.PlaneGeometry(1,1,size-1,size-1);
  const stops=[3,6,9,12,14,18,25,45,85,170];
  const palette=['#998e7c','#b9ad98','#cabea4','#d3c6a8','#c1bc94','#94aa80',
                 '#829c77','#798e6c','#948c73','#b6ab89'].map(s=>new T.Color(s));
  const points=[],rgb=new T.BufferAttribute(new Float32Array(3*heights.length),3);
  const col=new T.Color();
  for(let i=0;i<heights.length;i++){
    const [x,y]=frame.node(i),h=heights[i];
    points.push([x,y,h]);g.attributes.position.setXYZ(i,x,h,-y);
    let j=0;
    while(j<stops.length-2&&h>stops[j+1])j++;
    col.copy(palette[j]).lerp(palette[j+1],(h-stops[j])/(stops[j+1]-stops[j]));
    rgb.setXYZ(i,col.r,col.g,col.b);
  }
  g.setAttribute('color',rgb);g.computeVertexNormals();g.computeBoundingSphere();
  const contours={value:0};
  const land=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  land.onBeforeCompile=shader=>{
    shader.uniforms.showContours=contours;
    shader.vertexShader='varying vec3 landPos;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nlandPos=position;');
    shader.fragmentShader='varying vec3 landPos; uniform float showContours;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
      float h=landPos.y*.5;
      float width=max(fwidth(h),.0002);
      float ink=1.-smoothstep(.10,.95,abs(fract(h+.5)-.5)/width);
      float fade=smoothstep(.002,.016,width)*(1.-smoothstep(.3,.55,width));
      diffuseColor.rgb*=1.-showContours*.30*ink*fade;`);
  };
  const ground=new T.Mesh(g,land);
  ground.name='5 m DEM';ground.receiveShadow=true;scene.add(ground);
  function axisX(y){
    const a=grid.axisGuide;
    let i=1;
    while(i<a.length-1&&y>a[i][0])i++;
    const [y0,x0]=a[i-1],[y1,x1]=a[i];
    return x0+(x1-x0)*Math.max(0,Math.min(1,(y-y0)/(y1-y0)));
  }
  function surface(down,profile){
    const pos=[],flow=[],sizes=[];
    const south=grid.first[1]-(grid.size-1)*grid.spacing;
    const inlet=([x,y])=>y< -600&&x> -220&&x<60&&Math.abs(frame.world(x,y)[1]-south)<.001;
    for(const face of reachTriangles(points,g.index.array,down,profile?.required,inlet)){
      for(const [x,y,z] of face.points){
        pos.push(x,z,-y);
        flow.push(x,down?down.travel(y):y,down?axisX(y):profile.fraction(x,y),0);
        sizes.push(down?down.level(x,y):.98,down?down.speed(x,y):.985,face.threshold,down?-5:-4);
      }
    }
    const mesh=new T.BufferGeometry();
    for(const [key,array,n] of [['position',pos,3],['flow',flow,4],['sizes',sizes,4]])
      mesh.setAttribute(key,new T.Float32BufferAttribute(array,n));
    return mesh;
  }
  const cases=new Map();
  // Reference shoreline of the other case, using its connected mesh only.
  function waterline(geometry){
    const {position:p,sizes:s}=geometry.attributes,segments=[];
    for(let i=0;i<p.count;i+=3){
      const ends=[];
      for(let j=0;j<3;j++){
        const a=i+j,b=i+(j+1)%3;
        const da=s.getX(a)-p.getY(a),db=s.getX(b)-p.getY(b);
        if((da>0)===(db>0))continue;
        const t=da/(da-db);
        const x=p.getX(a)*(1-t)+p.getX(b)*t,y=-p.getZ(a)*(1-t)-p.getZ(b)*t;
        if(y>=55)ends.push(x,s.getX(a)*(1-t)+s.getX(b)*t+.025,-y);
      }
      if(ends.length===6)segments.push(...ends);
    }
    const geometryLine=new T.BufferGeometry();
    geometryLine.setAttribute('position',new T.Float32BufferAttribute(segments,3));
    const line=new T.LineSegments(geometryLine,new T.LineBasicMaterial({
      color:0xffba49,transparent:true,opacity:.95,depthTest:false,depthWrite:false}));
    line.visible=false;line.renderOrder=5;scene.add(line);
    return line;
  }
  function getGeometry(i){
    if(!cases.has(i)){
      const head=headProfile(grid.sections['6092'],i),outlet=tailProfile(grid,i);
      const down=surface(outlet);
      cases.set(i,{head,outlet,up:surface(false,head),down,line:outlet.estimated?waterline(down):null});
    }
    return cases.get(i);
  }
  let index=4,state=getGeometry(index);
  const pool=new T.Mesh(state.up,water.material);
  const tail=new T.Mesh(state.down,water.material);
  pool.name='堰前連通水面';tail.name='護床工下游深槽';
  for(const ob of [pool,tail]){ob.renderOrder=2;ob.frustumCulled=false;scene.add(ob)}
  tail.renderOrder=1; // Draw the receiving pool beneath the short apron runout.
  function sync(active,wet,model,scenario=4,otherLine=false){
    if(scenario!==index){
      index=scenario;state=getGeometry(index);
      pool.geometry=state.up;tail.geometry=state.down;
    }
    ground.visible=active;pool.visible=tail.visible=active&&wet;
    if(otherLine&&state.outlet.estimated)getGeometry(9-index);
    for(const [i,c] of cases)if(c.line)c.line.visible=!!(active&&wet&&otherLine&&state.outlet.estimated&&i!==index);
    const u=water.material.uniforms;
    u.terrainOn.value=active?1:0;
    u.stageEL.value=model.stage;
    u.bridgeRise.value=state.head.rise(model.stage);
    u.tailEL.value=state.outlet.apron;
    u.estimated.value=state.outlet.estimated?1:0;
    u.tailFlow.value=model.wet.length?1:0;
    u.sideFlow.value=model.wet.includes('FG-5')?1:0;
    for(let j=0;j<4;j++)u.mainFlow.value[j]=model.wet.includes('FG-'+(j+1))?1:0;
    u.poolVelocity.value=model.strips.find(s=>s.name==='Pool').options.speed;
  }
  return {ground,pool,tail,frame,sync,contours,sections:grid.sections,
          get outlet(){return state.outlet},caseProfile:i=>getGeometry(i).outlet,
          level:(x,y,h)=>y<0?h+state.head.rise(h)*state.head.fraction(x,y):state.outlet.level(x,y),
          compare:terrainChecks(frame,heights,grid.sections,()=>state.head,()=>state.outlet)};
}
