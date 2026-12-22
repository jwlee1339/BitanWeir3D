// Run after split_views.py. The optional tmp/fixed/old.js supplies both
// the before rows and the regression reference for all five active gates.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const centres=[['平時','堰段','距堰軸Y_m','中心流線X_m','顯示高程EL_m']];
const {sampleGrid,checkOutlets}=require('./downstream_geometry_lib.cjs');
const y0=20,y1=180,step=.5;
const isRight=process.argv.includes('right');
const target=isRight?'right_fixed':'fixed';
const spans=isRight?[['FW-3',142,165],['FW-4',167,191]]:[['FW-1',2,27],['FW-2',29,52]];
const {traceAt,depthSampler,ny}=sampleGrid({y0,y1,u0:spans[0][1],u1:spans[1][2],step});

// Read exactly the channels used by downstreamAt and tailClock in scenery.js.
// Velocity is bilinear in world XY. Travel time is linear in Y on the rounded
// source column. Compare both velocity components, not just their magnitude.
const samples=[
  ...(isRight?[{bays:[[2,27],[29,52]],step:.5}]:[]),
  {bays:[[54,74],[76,96],[98,118],[120,140]],step:.5},
  {bays:[[193,199]],step:.25}
];
const baselines=new Map();
function gateFields(image,label,k,progress){
  const key=k+'/'+progress,old=baselines.get(key);
  if(label==='修正後'&&!old)return [];
  const {data,width}=image;
  const fields=[],delta=[0,0,0,0];
  const mix=(a,b,t)=>a+(b-a)*t;
  for(const {bays,step} of samples){
    const {traceAt}=sampleGrid({y0,y1,u0:bays[0][0],u1:bays.at(-1)[1],step});
    const x=traceAt(image);
    for(const [a,b] of bays){
      for(let y=y0;y<=y1;y+=step){
        const j=Math.floor(y),fy=y-j;
        const vertical=(i,c)=>{
          const q=(j*width+i)*4+c;
          return mix(data[q],data[q+4*width],fy);
        };
        for(let u=a;u<=b;u+=step){
          const X=x(u,y),col=X+400,i=Math.floor(col),fx=col-i;
          const v=c=>mix(vertical(i,c),vertical(i+1,c),fx);
          fields.push(X,v(2),v(3),vertical(Math.floor(u+80.5),1));
        }
      }
    }
  }
  if(label==='修正前'){
    baselines.set(key,Float64Array.from(fields));
    return [];
  }
  assert.equal(fields.length,old.length);
  for(let i=0;i<fields.length;i++)delta[i%4]=Math.max(delta[i%4],Math.abs(fields[i]-old[i]));
  assert.deepEqual(delta,[0,0,0,0],'FG-1..5 changed [X,Vx,Vy,time] for '+key+': '+delta);
  baselines.delete(key);
  return [fields.length/4,...delta];
}

// The fixed aprons are water strips, not depth observations. Before Y=30 the
// tail has no mesh. From Y=30, water_view.js discards strips at or below
// tailEL. Interpolate nominal rows without the time-dependent foam ripple.
function apronCoverage(model,tailEL){
  const intervals=Array.from({length:ny},()=>[]);
  for(const {options,rows} of model.strips){
    if(!options.apron)continue;
    for(let i=1;i<rows.length;i++){
      const a=rows[i-1],b=rows[i];
      assert(a[1]===a[3]&&b[1]===b[3]&&b[1]>a[1]);
      const lo=Math.max(0,Math.ceil((a[1]-y0)/step));
      const hi=Math.min(ny-1,Math.floor((b[1]-y0)/step));
      for(let r=lo;r<=hi;r++){
        const y=y0+step*r,t=(y-a[1])/(b[1]-a[1]);
        const at=c=>a[c]+t*(b[c]-a[c]);
        if(y<30||at(4)>tailEL)intervals[r].push([at(0),at(2)]);
      }
    }
  }
  return (X,y)=>intervals[(y-y0)/step].some(([a,b])=>X>=a-1e-6&&X<=b+1e-6);
}

const headings=['版本','平時','門況','角度_deg','固定堰','左界_u_m','右界_u_m','固定堰出流','流線數','取樣總點數',
  '護床覆蓋點數','其中與尾水重疊點數','純尾水點數','乾灘點數','Y33至180乾灘點數','首個乾點_u_m','首個乾點_X_m','首個乾點_Y_m',
  'Y33至180最淺水深_m','最淺_u_m','最淺_X_m','最淺_Y_m','Y66最大轉角_deg','Y66最急轉_u_m','Y66最急轉_X_m',
  '最大逐格轉角_每1mY_deg','最急轉_u_m','最急轉_X_m','最急轉_Y_m','相鄰流線最小X間距_m','最小間距_Y_m',
  '既有流線比對點數','FG最大X差_m','FG最大Vx差_m_s','FG最大Vy差_m_s','FG最大走時差_s'];

checkOutlets(target,headings,({label,k,progress,frame,model,image,geo,uniforms})=>{
  const regression=gateFields(image,label,k,progress);
  // Same switch as mat.uniforms.fixedOut. Local river motion below the
  // apron continues when the fixed crest is dry and is not fixed-crest flow.
  const fixedOut=model.wet.some(name=>name.startsWith('FW-'));
  assert.equal(fixedOut,progress===0);
  const x=traceAt(image),depth=depthSampler(geo),covers=apronCoverage(model,uniforms.tailEL.value);
  return spans.map(([name,left,right])=>{
    assert.equal(model.wet.includes(name),fixedOut);
    for(const suffix of ['.Flow','.Out']){
      const strip=model.strips.find(s=>s.name===name+suffix);
      assert.equal(Boolean(strip),fixedOut,name+suffix+' activation mismatch');
      if(strip)assert(strip.options.speed>0);
    }
    const row=[label,k,progress?'全倒':'抬升',frame.angle,name,left,right,fixedOut?'有':'無'];
    const finish=()=>{
      row.length=headings.indexOf('既有流線比對點數');
      row.push(...regression);
      row.length=headings.length;
      return row;
    };
    if(!fixedOut){row.push(0,0);return finish()}
    const nu=1+(right-left)/step;
    let apron=0,overlap=0,wet=0,dry=0,dry33=0,first;
    let at66={turn:-1},sharp={turn:-1},spacing={dx:Infinity},shallow={h:Infinity};
    for(let y=y0;y<=y1;y+=step){
      for(let u=left;u<=right;u+=step){
        const X=x(u,y),h=y<30?0:depth(X,y);
        assert(Number.isFinite(h));
        if(y===y0)assert(Math.abs(X-u)<1e-5,name+' shifted at entry');
        if(u>left){
          const dx=X-x(u-step,y);
          if(dx<spacing.dx)spacing={dx,y};
        }
        const covered=covers(X,y);
        if(covered){
          apron++;
          if(h>0)overlap++;
        }else if(h>0)wet++;
        else{
          dry++;
          if(!first)first={u,X,y};
          if(y>=33)dry33++;
        }
        if(y>=33&&!covered&&h<shallow.h)shallow={h,u,X,y};
        if(!Number.isInteger(y))continue;
        const turn=Math.abs(Math.atan(x(u,y+1)-X)-Math.atan(X-x(u,y-1)))*180/Math.PI;
        if(turn>sharp.turn)sharp={turn,u,X,y};
        if(y===66&&turn>at66.turn)at66={turn,u,X};
      }
    }
    assert.equal(apron+wet+dry,nu*ny);
    assert(spacing.dx>0,name+' crossed trajectories at Y='+spacing.y);
    if(label==='修正後'&&!process.argv.includes('survey')){
      assert.equal(dry,0,name+' dry point '+JSON.stringify(first));
      assert(apron&&wet&&shallow.h>0);
      assert(sharp.turn<9 && (isRight||at66.turn<3),name+' excessive change in heading');
      const strip=model.strips.find(s=>s.name===name+'.Out').rows;
      for(let y=y0;y<=y1;y++){
        const X=x((left+right)/2,y);
        let level=uniforms.tailEL.value;
        const index=strip.findIndex(a=>a[1]>=y);
        if(index===0)level=strip[0][4];
        if(index>0){
          const a=strip[index-1],b=strip[index];
          level=Math.max(level,a[4]+(b[4]-a[4])*(y-a[1])/(b[1]-a[1]));
        }
        centres.push([k,name,y,X.toFixed(4),level.toFixed(3)]);
      }
    }
    row.push(nu,nu*ny,apron,overlap,wet,dry,dry33,first?.u,first?.X.toFixed(3),first?.y,
      shallow.h.toFixed(4),shallow.u,shallow.X.toFixed(3),shallow.y,
      at66.turn.toFixed(3),at66.u,at66.X.toFixed(3),sharp.turn.toFixed(3),sharp.u,sharp.X.toFixed(3),sharp.y,
      spacing.dx.toFixed(5),spacing.y);
    return finish();
  });
}).then(()=>{
  fs.mkdirSync(path.resolve(__dirname,'../../tmp/'+target),{recursive:true});
  fs.writeFileSync(path.resolve(__dirname,'../../tmp/'+target+'/centres.csv'),centres.map(r=>r.join(',')).join('\n'));
}).catch(e=>{console.error(e.message,e.stack?.split('\n')[1]?.slice(0,140));process.exitCode=1});
