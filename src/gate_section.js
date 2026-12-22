// Shared wetted section for the FG-1 detail and the small SVG. Flow surface
// samples are the same ones sent to the water shader. The underside of the
// jet is schematic, ending on the concrete rather than filling the air gap.
function sectionProfile(model) {
  const flow=model.strips.find(s=>s.name==='FG-1.Flow');
  const wet=flow||model.strips.find(s=>s.name==='FG-1.Approach');
  const top=[[-18,model.stage],...wet.rows.map(r=>[r[1],r[4]])];
  const bottom=[[-18,9.5],[0,9.5],[0,11.5]];
  if(model.stage>11.500001)bottom.push([3,11.5],[3.215,11.22],[3.515,11.22]);
  if(flow){
    const rows=flow.rows, crest=rows.findIndex(r=>r[1]===flow.options.crest);
    const end=crest+14, landing=rows[end][1];
    const t=model.angles[0]*Math.PI/180;
    const lip=11.22+(13.50-11.22-.107*.5)/Math.sin(Math.PI/3)*Math.sin(t)+.107*Math.cos(t);
    const bed=y=>10.19623-.5*Math.max(0,y-8.4);
    for(let i=crest;i<=end;i++){
      const u=(i-crest)/(end-crest);
      bottom.push([rows[i][1],lip+(bed(landing)-lip)*u*u]);
    }
    if(landing<8.4)bottom.push([8.4,bed(8.4)]);
    bottom.push([10.5,bed(10.5)],[12.04,8.38],[13,8.15],[16,8.15],[19.2,9.2],[20,9.2]);
  }
  return {top,bottom,flow};
}

// Isolate the real first gate and a 20 m slice of the upstream pool.
function createSideWater(T,scene){
  const geom=new T.BufferGeometry();
  const position=new T.BufferAttribute(new Float32Array(3*128),3);
  const index=new T.BufferAttribute(new Uint16Array(128*3),1);
  geom.setAttribute('position',position);
  geom.setIndex(index);
  const face=new T.Mesh(geom,new T.MeshBasicMaterial({
    color:0x369795,transparent:true,opacity:.78,side:T.DoubleSide,depthWrite:false
  }));
  face.material.forceSinglePass=true;
  face.frustumCulled=false;
  face.renderOrder=3;
  const line=new T.InstancedMesh(new T.BoxGeometry(.024,.032,.172),
    new T.MeshBasicMaterial({color:0xffc471}),70);
  for(let i=0;i<line.count;i++)line.setMatrixAt(i,new T.Matrix4().makeTranslation(74.02,0,-2.84+i*.255));
  line.visible=face.visible=false;
  scene.add(face,line);
  function slice(model){
    const {top,bottom}=sectionProfile(model);
    const outline=top.concat(bottom.reverse()).map(([y,z])=>new T.Vector2(y,z));
    const triangles=T.ShapeUtils.triangulateShape(outline,[]);
    outline.forEach((p,i)=>position.setXYZ(i,74.002,p.y,-p.x));
    triangles.forEach(([a,b,c],i)=>index.array.set([a,b,c],3*i));
    position.needsUpdate=index.needsUpdate=true;
    geom.setDrawRange(0,triangles.length*3);
    const pool=model.strips.find(s=>s.name==='Pool');
    return {strips:[{name:'Side.Pool',options:pool.options,
        rows:pool.rows.map(r=>[54,r[1],74,r[3],r[4],r[5]])},
      ...model.strips.filter(s=>s.name.startsWith('FG-1.')&&!s.name.endsWith('.Out'))]};
  }
  function visible(on,initial){
    face.visible=on;
    line.visible=on&&Number.isFinite(initial);
    if(line.visible)line.position.y=initial;
  }
  return {slice,visible};
}

// Side elevation through FG-1. Distances and elevations share one scale (m).
function createGateSection(container) {
  const scale=21.5, x=y=>(y+4)*scale, v=z=>(14.5-z)*scale;
  const point=(y,z)=>x(y).toFixed(2)+','+v(z).toFixed(2);
  // Sill, hinge, leaf and cylinder centres follow weir.py, looking across the bay.
  const pivot=point(3.515,11.22),anchor=point(5.38,10.33);
  const length=(13.50-11.22-.107*.5)/Math.sin(Math.PI/3);
  const bed=y=>10.19623-.5*Math.max(0,y-8.4);
  const concrete=[[0,9],[0,11.5],[3,11.5],[3.10,11.43],[3.215,11.43],
    [3.215,10.94],[3.565,10.94],[3.565,10.60],[4.16,bed(4.16)],[8.4,bed(8.4)],
    [11,bed(11)],[11,9]];
  container.innerHTML=`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 352 106" preserveAspectRatio="xMidYMid meet"
         role="img" aria-label="中央倒伏門縱剖面，水流由左向右"
         style="display:block;width:100%;height:100%;background:#f4f8f7;font:600 12px 'Segoe UI','Microsoft JhengHei',sans-serif;font-variant-numeric:tabular-nums">
      <g stroke-linecap="round" stroke-linejoin="round">
        <path class="sheet" fill="#a5ddd8"/>
        <path d="M${concrete.map(p=>point(...p)).join('L')}Z" fill="#ddd7cb" stroke="#968e7e" stroke-width="1.2"/>
        <text x="118" y="83" font-size="11.5" fill="#4b453b" text-anchor="middle">底檻 11.50</text>
        <g class="reference">
          <path d="M87 0H351" stroke="#799693" stroke-dasharray="4 4"/>
          <text x="345" y="14" text-anchor="end" fill="#476764"></text>
        </g>
        <path class="surface" stroke="#087572" stroke-width="1.8" fill="none"/>
        <g class="stage" fill="#064d50">
          <text x="9" y="-5" font-size="13.5"></text>
          <path d="M14 11H53m-5-4 5 4-5 4" fill="none" stroke="#187776" stroke-width="1.8"/>
        </g>
        <path class="piston" fill="none" stroke="#597073" stroke-width="3.7"/>
        <path d="M${point(5.09,10.23)}H${x(5.67)}" stroke="#4a595c" stroke-width="2.5"/>
        <g transform="translate(${pivot})">
          <g class="leaf">
            <g transform="scale(${scale} ${-scale})" stroke-linejoin="round">
              <path d="M.09 .08H${length}V-.525H.09Z" fill="#ffe3bb" stroke="#a3521b" stroke-width=".06"/>
              <path d="M.16-.5L.91.04l.65-.54.94.54" fill="none" stroke="#c86b29" stroke-width=".07"/>
              <path d="M.03 .02H${length}" stroke="#e47820" stroke-width=".174" stroke-linecap="butt"/>
              <circle cx=".91" cy="-.543" r=".12" fill="#485c60"/>
            </g>
          </g>
          <circle r="4.3" fill="#424f50"/><circle r="2" fill="#fff5e3"/>
        </g>
      </g>
    </svg>`;
  const svg=container.querySelector('svg'),part=s=>svg.querySelector('.'+s);
  const sheet=part('sheet'),surface=part('surface'),leaf=part('leaf'),piston=part('piston');
  const stage=part('stage'),reference=part('reference');
  const stageLabel=stage.querySelector('text'),referenceLabel=reference.querySelector('text');
  return function update(model,initialStage) {
    const {top,bottom,flow}=sectionProfile(model);
    svg.style.display=flow?'block':'none';
    if(!flow)return;
    const angle=model.angles[0], t=angle*Math.PI/180, c=Math.cos(t), s=Math.sin(t);
    leaf.setAttribute('transform','rotate('+(-angle)+')');
    piston.setAttribute('d','M'+anchor+'L'+point(3.515+.91*c+.543*s,11.22+.91*s-.543*c));
    stage.setAttribute('transform','translate(0 '+v(model.stage)+')');
    stageLabel.textContent='EL '+model.stage.toFixed(2);
    reference.setAttribute('transform','translate(0 '+v(initialStage)+')');
    referenceLabel.textContent='起始 EL '+initialStage.toFixed(2);

    const line='M'+top.map(p=>point(...p)).join('L');
    surface.setAttribute('d',line);
    sheet.setAttribute('d',line+'L'+bottom.reverse().map(p=>point(...p)).join('L')+'Z');
  };
}
