// FG-1 through FG-4. Follow the inverse texture across the full 20 m
// openings, starting at the first *.Out row and ending in the main channel.
const assert=require('node:assert/strict');
const {sampleGrid,checkOutlets}=require('./downstream_geometry_lib.cjs');
const y0=20,y1=180,step=.5;
const gates=[[54,74],[76,96],[98,118],[120,140]];
const {depthSampler,traceAt,ny}=sampleGrid({y0,y1,u0:54,u1:140,step});

// Match water_view.js: the estimated tail starts at Y=30. In the overlap
// the nominal apron surface survives only above tailEL. Ignore the animated
// foam displacement. Strip options.depth is a colour parameter, not a depth
// measured against the DEM, so report apron coverage separately.
function apronRows(model,tailEL){
  const rows=Array.from({length:ny},()=>[]),join=new Map();
  for(const {name,rows:profile,options} of model.strips){
    if(!options.apron)continue;
    for(let i=1;i<profile.length;i++){
      const a=profile[i-1],b=profile[i];
      assert(a[1]===a[3]&&b[1]===b[3]&&a[1]<b[1]);
      if(a[4]>tailEL&&b[4]<=tailEL&&!join.has(name))
        join.set(name,a[1]+(b[1]-a[1])*(tailEL-a[4])/(b[4]-a[4]));
      const lo=Math.max(0,Math.ceil((a[1]-y0)/step));
      const hi=Math.min(ny-1,Math.floor((b[1]-y0)/step));
      for(let r=lo;r<=hi;r++){
        const y=y0+r*step,t=(y-a[1])/(b[1]-a[1]);
        const at=j=>a[j]+(b[j]-a[j])*t;
        if(y<30||at(4)>tailEL)rows[r].push([at(0),at(2)]);
      }
    }
  }
  const covers=(x,y)=>rows[(y-y0)/step].some(([l,r])=>x>=l-1e-6&&x<=r+1e-6);
  return {join,covers};
}

const headers=['版本','平時','門況','角度_deg','孔號','入口左界_u_m','入口右界_u_m','流線數','取樣總點數',
  '護床與尾水交點_Y_m','護床覆蓋點數','其中與尾水重疊點數','純尾水點數','乾灘點數','首個乾點_u_m','首個乾點_X_m','首個乾點_Y_m',
  '純尾水最淺水深_m','最淺_u_m','最淺_X_m','最淺_Y_m','Y52最大轉角_deg','Y20至80最大轉角_deg','Y81至180最大轉角_deg',
  '最大逐格轉角_每1mY_deg','最急轉_u_m','最急轉_X_m','最急轉_Y_m','相鄰流線最小X間距_m',
  'Y20至55最大橫向偏移_m','Y55至180尾水最淺水深_m','護床末端以降最淺_u_m','護床末端以降最淺_X_m','護床末端以降最淺_Y_m'];

checkOutlets('main_gates',headers,({label,k,progress,frame,model,geo,image,uniforms})=>{
  const depth=depthSampler(geo),x=traceAt(image);
  const {join,covers}=apronRows(model,uniforms.tailEL.value);
  return gates.map(([left,right],id)=>{
    const name='FG-'+(id+1),nu=1+(right-left)/step;
    assert.equal(uniforms.mainFlow.value[id],1);
    const end=join.get(name+'.Out');
    assert(Number.isFinite(end),'No apron/tailwater intersection for '+name);
    let apron=0,overlap=0,wet=0,dry=0,first=null,spacing=Infinity;
    let shallow={h:Infinity},sharp={turn:-1},at52=0,near=0,far=0;
    let drift=0,tail={h:Infinity};
    for(let y=y0;y<=y1;y+=step){
      for(let u=left;u<=right;u+=step){
        const X=x(u,y);
        if(y===y0)assert(Math.abs(X-u)<1e-5,name+' entrance shifted at u='+u);
        // The rendered tail overlaps the D-117 apron. Keep the streamlines
        // straight to its physical end, regardless of which surface is visible.
        if(y<=55)drift=Math.max(drift,Math.abs(X-u));
        if(u>left)spacing=Math.min(spacing,X-x(u-step,y));
        const h=y<30?0:depth(X,y);
        assert(Number.isFinite(h));
        if(y>=55&&h<tail.h)tail={h,u,X,y};
        if(covers(X,y)){
          apron++;
          if(h>0)overlap++;
        }else if(h>0){
          wet++;
          if(h<shallow.h)shallow={h,u,X,y};
        }else{
          dry++;
          if(!first)first={u,X,y};
        }
        if(!Number.isInteger(y))continue;
        // Y=19 and 181 supply tangents only. Use the same 1 m Y interval
        // as the FG-5 check, even though coverage is checked every 0.5 m.
        const turn=Math.abs(Math.atan(x(u,y+1)-X)-Math.atan(X-x(u,y-1)))*180/Math.PI;
        if(turn>sharp.turn)sharp={turn,u,X,y};
        if(y===52)at52=Math.max(at52,turn);
        if(y<=80)near=Math.max(near,turn);
        else far=Math.max(far,turn);
      }
    }
    assert.equal(apron+wet+dry,nu*ny);
    if(label==='修正後'){
      const where=name+' case '+k+' angle '+frame.angle;
      assert(drift<1e-5,where+' shifted '+drift+' m over Y20–55');
      assert(tail.h>0,where+' dry downstream of the apron at '+JSON.stringify(tail));
      assert.equal(dry,0,where+' dry at '+JSON.stringify(first));
      assert(wet>0&&apron>0&&spacing>0,where+' missing coverage or crossed lanes');
      assert(sharp.turn<=9,where+' turn exceeds 9 degrees at '+JSON.stringify(sharp));
    }
    return [label,k,progress?'全倒':'抬升',frame.angle,name,left,right,nu,nu*ny,
      end.toFixed(4),apron,overlap,wet,dry,first?.u,first?.X.toFixed(3),first?.y,
      shallow.h.toFixed(4),shallow.u,shallow.X.toFixed(3),shallow.y,at52.toFixed(3),near.toFixed(3),far.toFixed(3),
      sharp.turn.toFixed(3),sharp.u,sharp.X.toFixed(3),sharp.y,spacing.toFixed(4),
      drift.toFixed(4),tail.h.toFixed(4),tail.u,tail.X.toFixed(3),tail.y];
  });
}).catch(e=>{console.error(e.message,e.stack?.split('\n')[1]?.slice(0,140));process.exitCode=1});
