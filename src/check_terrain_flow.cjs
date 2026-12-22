// Validate the offline viewer's actual embedded data and geometry, without a browser.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const text=f=>fs.readFileSync(path.join(root,f),'utf8').replaceAll('\r\n','\n');
const html=text('碧潭堰_互動檢視.html');
const source=html.split('<script type="module">')[1].split('</script>')[0];
const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
new AsyncFunction(source);
const modules=['fishwater.js','water.js','water_view.js','terrain_flow.js'].map(n=>text('src/'+n));
assert(modules.every(s=>source.includes(s)));
const lib=new Function(modules.join('\n')+'\nreturn {createWater,createReach,loweringFrame,waterGeometry,reachTriangles,BRIDGE_EL}')();
const grid=JSON.parse(source.match(/createReach\(T,scene,water,(\{[^\n]+\}),/)[1]);
const buffer=Buffer.from(source.match(/new Float32Array\(Uint8Array.from\(atob\('([^']+)'/)[1],'base64');
const z=new Float32Array(buffer.buffer,buffer.byteOffset,buffer.byteLength/4);
const qa=JSON.parse(text('QA/dem_design_mesh.json'));
const channel=JSON.parse(text('QA/channel.json'));
assert.equal(channel.design_sha256,qa.sha256['bitan_5m_design.tif']);
assert.equal(grid.sha256,channel.sha256);
assert.deepEqual(grid.sections,channel.sections);
assert.equal(grid.source,channel.terrain);
assert.deepEqual(grid.axis,qa.axis);
assert.equal(z.length,78961);
const near=(a,b,eps=1e-5)=>assert(Math.abs(a-b)<eps,a+' vs '+b);
(async()=>{
  const assets=path.join(os.homedir(),'.codex/skills/dam-weir-3d-builder/assets/three.module.min.js');
  const T=await import(pathToFileURL(assets).href);
  const scene=new T.Scene(),water=lib.createWater(T,scene);
  const reach=lib.createReach(T,scene,water,grid,z);
  const {frame,ground,pool,tail}=reach,geo=ground.geometry;
  const coords=geo.attributes.position;
  assert.equal(geo.index.count,280*280*6);
  for(let k=0;k<z.length;k++){
    const [e,n]=frame.world(coords.getX(k),-coords.getZ(k));
    near(e,303380+k%281*5,.0001);near(n,2762320-Math.floor(k/281)*5,.0001);
    assert.equal(coords.getY(k),z[k]);
  }
  const a=pool.geometry.attributes;
  assert(a.position.count>0);
  const spans=[];
  for(let i=0;i<a.position.count;i++){
    const x=a.position.getX(i),y=-a.position.getZ(i);
    assert(y<=.0001&&x>=y*.65-.0001&&x<=209-.65*y+.0001);
    near(frame.elevation(z,x,y),a.position.getY(i),.0001);
    if(i%3===0){
      const indices=[i,i+1,i+2].filter(j=>Math.abs(a.position.getZ(j))<.0001);
      if(indices.length===2)spans.push(indices.map(j=>a.position.getX(j)).sort((a,b)=>a-b));
    }
  }
  spans.sort((a,b)=>a[0]-b[0]);near(spans[0][0],0);near(spans.at(-1)[1],209);
  for(let i=1;i<spans.length;i++)near(spans[i-1][1],spans[i][0]);
  // A low isolated triangle behind a sill must not flood at the low stage.
  const mock=lib.reachTriangles([[0,0,10],[5,0,10],[0,-5,13],[5,-5,13],[3,-10,9]],
                                    [0,1,2,1,2,3,2,3,4]);
  assert.equal(mock.at(-1).threshold,13);
  const estimates=JSON.parse(text('QA/tailwater.json'));
  assert.deepEqual(grid.tailwater.stations,estimates.stations);
  assert.deepEqual(grid.tailwater.cases,estimates.cases);
  assert.equal(estimates.channel_sha256,channel.sha256);
  const refs=estimates.stations, snapshots=[];
  const checkPoints={5:[6.93004,6.84230,6.09909],6:[6.83136,6.74905,6.01231]};
  for(const k of [4,5]){
    const c=k+1,ref=estimates.cases[c],values=ref.profile_el_m_v_ms;
    const outlet=reach.caseProfile(k),expected=checkPoints[c];
    assert.equal(values.length,37);
    near(outlet.apron,expected[0]);
    near(outlet.station('5532')[0],expected[1]);
    near(outlet.station('5131')[0],expected[2]);
    for(const [i,s] of refs.entries()){
      const [h,v]=values[i];
      assert(h>0&&v>0);
      for(let j=1;j<s.line.length;j++){
        const x=(s.line[j-1][0]+s.line[j][0])/2,y=(s.line[j-1][1]+s.line[j][1])/2;
        if(x<0||x>191)continue;
        near(outlet.level(x,y),h);near(outlet.speed(x,y),v);
      }
      assert(estimates.cases[5].profile_el_m_v_ms[i][0]>estimates.cases[6].profile_el_m_v_ms[i][0]);
    }
    const mesh=tail.geometry;
    for(let step=0;step<=100;step++){
      const f=lib.loweringFrame(k,step/100),model=lib.waterGeometry(f.stage,f.angles);
      reach.sync(true,true,model,k,true);
      const [up,down,low]=reach.compare(model);
      assert(ground.visible&&pool.visible&&tail.visible);
      near(up.ground,11.67565,.001);near(down.ground,4.6731,.001);
      near(down.level,outlet.station('Y59')[0]);near(low.level,expected[1]);
      near(water.material.uniforms.tailEL.value,outlet.apron);
      assert.equal(water.material.uniforms.estimated.value,1);
      const [lowEL,highEL]=lib.BRIDGE_EL[k];
      near(f.stage+water.material.uniforms.bridgeRise.value,highEL+(lowEL-highEL)*f.progress);
      assert(up.level>up.ground&&down.level>down.ground&&low.level>low.ground);
      assert.equal(f.q,ref.q);near(water.material.uniforms.stageEL.value,f.stage);
      assert.equal(model.wet.filter(id=>id.startsWith('FG')).length,5);
      for(const id of ['FG-1.Out','FG-2.Out','FG-3.Out','FG-4.Out','FG-5.Flow']){
        const strip=model.strips.find(r=>r.name===id);
        const y0=id==='FG-5.Flow'?52:30;
        const j=strip.rows.findIndex(r=>r[1]>=y0);
        const a=strip.rows[j-1],b=strip.rows[j];
        const first=a[4]+(b[4]-a[4])*(y0-a[1])/(b[1]-a[1]);
        assert(first>=outlet.apron-.001 && strip.rows.at(-1)[4]<outlet.apron, id+' misses pool');
      }
      if([0,50,100].includes(step)){
        snapshots.push({case:c,q_m3s:f.q,progress:f.progress,angle_deg:f.angle,head_m:f.stage,
          A_surface_m:+up.level.toFixed(4),A_diff_m:+(up.level-up.ground).toFixed(4),
          B_diff_m:+(down.level-down.ground).toFixed(4),C_diff_m:+(low.level-low.ground).toFixed(4),
          apron_m:outlet.apron,rs5532:outlet.station('5532'),rs5131:outlet.station('5131')});
      }
    }
    if(k===4)assert.equal(mesh,tail.geometry);
    const lines=scene.children.filter(o=>o.isLineSegments&&o.visible);
    assert.equal(lines.length,1);assert(lines[0].geometry.attributes.position.count>300);
    connected(tail,0,0,true);
  }
  // Every accepted wet point must be connected to a source via the minimax graph.
  // Test the farthest control, all intermediate 1 m bands and the right-bank branch.
  function connected(mesh,stage,rise,down){
    const {position:p,flow,sizes}=mesh.geometry.attributes, bands=new Set();
    let branch=false, wetEdge=0;
    for(let j=0;j<p.count;j+=3){
      if(sizes.getZ(j)>stage)continue;
      const points=[];
      for(let i=j;i<j+3;i++){
        const x=p.getX(i), y=-p.getZ(i), h=p.getY(i);
        near(frame.elevation(z,x,y),h,.00015);
        const d=(down?sizes.getX(i):stage+rise*flow.getZ(i))-h;
        if(down){
          near(sizes.getX(i),reach.outlet.level(x,y),.0001);
          near(sizes.getY(i),reach.outlet.speed(x,y),.0001);
          near(flow.getY(i),reach.outlet.travel(y),.001);
          assert(y>=29.999&&!(x>191.001&&y<51.999));
        }
        if(d>.001){
          const [e,n]=frame.world(x,y);
          if(Math.abs(n-(down?2762320:2760920))<.001)wetEdge++;
        }

        if(down&&d>0&&y<61&&x>193&&x<199)branch=true;
        points.push([y,d]);
      }
      const wet=[];
      for(let k=0;k<3;k++){
        const [y,d]=points[k],[b,v]=points[(k+1)%3];
        if(d>0)wet.push(y);
        if((d>0)!==(v>0))wet.push(y+(b-y)*d/(d-v));
      }
      for(let n=Math.ceil(Math.min(...wet));n<=Math.max(...wet);n++)bands.add(n);
    }
    if(down)assert(branch,'FG-5 is disconnected');
    console.log(down?'down':'up',stage,'wet native edge vertices',wetEdge,'range',Math.min(...bands),Math.max(...bands));
    assert(wetEdge>0,'No connected water on outer DEM boundary');
    for(let y=down?59:-630;y<=(down?735:0);y++)assert(bands.has(y),'Dry band at '+y+' m, EL '+stage);
  }

  for(const [xa,xb] of [[54,140],[193,199]]){
    for(let x=xa;x<=xb;x+=.25)for(let y=55;y<=59;y+=.25)
      assert(frame.elevation(z,x,y)<5.41,'Blocked outlet at '+[x,y]);
  }
  for(let k=0;k<6;k++){
    const f=lib.loweringFrame(k,1),model=lib.waterGeometry(f.stage,f.angles);
    reach.sync(true,true,model,k);
    const rise=water.material.uniforms.bridgeRise.value;
    near(f.stage+rise,lib.BRIDGE_EL[k][0]);
    connected(pool,f.stage,rise,false);
  }
  const dry=lib.waterGeometry(12.5,[60,60,60,60,60]);
  reach.sync(true,false,dry,-1);assert(ground.visible&&!pool.visible&&!tail.visible);
  reach.sync(true,true,dry,-1);assert(tail.visible&&water.material.uniforms.tailFlow.value===0);
  assert.equal(reach.compare(dry)[1].level,5.41);
  assert.equal(water.material.uniforms.estimated.value,0);
  reach.sync(false,true,dry,4);assert(!ground.visible&&!pool.visible&&!tail.visible);
  assert(scene.children.filter(o=>o.isLineSegments).every(o=>!o.visible));
  const summary={terrain:grid.source,sha256:grid.sha256,cells:z.length,upstream_triangles:a.position.count/3,
     downstream_triangles:tail.geometry.attributes.position.count/3,
     cases:[5,6],frames_per_case:101,local_xy_m:{A:[108,-40],B:[108,59],C:grid.sections['5532'].low_xyz_m.slice(0,2)},
     connected_y_m:[[-630,0],[59,735]],wet_dem_edges:['south','north'],tested_low_stages:6,p02_sections:12,auxiliary_sections:15,extension_sections:10,
     comparison:'Reference surface minus fitted DEM. Quasi-steady tailwater estimates per case.',snapshots};
  fs.writeFileSync(path.join(root,'QA/terrain_flow.json'),JSON.stringify(summary,null,2)+'\n');
  console.log('PASS: 2 x 101 frames, 37 sections, wet DEM edges, 5 gate outlets, shoreline overlay and legacy cases');
})().catch(e=>{console.error(e);process.exitCode=1});
