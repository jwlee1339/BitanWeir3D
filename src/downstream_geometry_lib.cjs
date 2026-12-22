// Run with Node.js after split_views.py. Use the page's embedded Three.js
// core so this check also works on a machine without the build-time skills.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.resolve(root,f),'utf8').replaceAll('\r\n','\n').replace(/^\uFEFF/,'');
const baseline=process.argv.includes('exit-baseline')?'exit':process.argv.includes('tip-baseline')?'tip':process.argv.includes('leftarm-baseline')?'leftarm':null;
const source=read(baseline?'../tmp/'+baseline+'/碧潭全地形3D.html':'碧潭全地形3D.html').split('<script type="module">')[1].split('</script>')[0];
const modules=['fishwater.js','water.js','water_view.js'].map(f=>read('src/'+f));
const streak=read('src/scenery.js').split('function installScenery')[0];
const current=read(baseline?'../tmp/'+baseline+'/downstream.js':'src/downstream.js');
for(const part of [...modules,streak,current])assert(source.includes(part),'Rebuild 碧潭全地形3D.html first');
const lib=new Function('location',modules.join('\n')+'\n'+
  source.slice(source.indexOf('function terrainFrame('),source.indexOf('function sectionProfile('))+
  source.slice(source.indexOf('const cPatch='),source.indexOf('let reach=createReach('))+
  '\nreturn {createWater,createReach,loweringFrame,waterGeometry}')({search:'?river'});
const grid=JSON.parse(source.match(/createReach\(T,scene,water,(\{[^\n]+\}),/)[1]);
const buffer=Buffer.from(source.match(/new Float32Array\(Uint8Array.from\(atob\('([^']+)'/)[1],'base64');
const z=new Float32Array(buffer.buffer,buffer.byteOffset,buffer.byteLength/4);
const core=source.match(/const core=makeModule\(atob\("([^"]+)"/)[1];

function sampleGrid({y0,y1,u0,u1,step}){
  const ny=1+(y1-y0)/step,nu=1+(u1-u0)/step;

  // Index connected water triangles by sample row. Interpolate the original
  // vertex depths, independent of the chart's metre-grid rasterisation.
  function depthSampler(geometry){
    const {position:p,sizes:s}=geometry.attributes;
    const rows=Array.from({length:ny},()=>[]);
    for(let i=0;i<p.count;i+=3){
      const y=-p.getZ(i),yb=-p.getZ(i+1),yc=-p.getZ(i+2);
      const low=Math.max(0,Math.ceil((Math.min(y,yb,yc)-y0)/step));
      const high=Math.min(ny-1,Math.floor((Math.max(y,yb,yc)-y0)/step));
      if(low>high)continue;
      const x=p.getX(i),xb=p.getX(i+1),xc=p.getX(i+2);
      const bx=xb-x,by=yb-y,cx=xc-x,cy=yc-y,det=bx*cy-cx*by;
      if(Math.abs(det)<1e-8)continue;
      const h=j=>s.getX(j)-p.getY(j);
      const tri={x,y,bx,by,cx,cy,det,a:h(i),b:h(i+1),c:h(i+2),lo:Math.min(x,xb,xc),hi:Math.max(x,xb,xc)};
      for(let r=low;r<=high;r++)rows[r].push(tri);
    }
    return (x,y)=>{
      for(const t of rows[(y-y0)/step]){
        if(x<t.lo-1e-7||x>t.hi+1e-7)continue;
        const dx=x-t.x,dy=y-t.y;
        const b=(dx*t.cy-dy*t.cx)/t.det,c=(dy*t.bx-dx*t.by)/t.det;
        if(b>=-1e-7&&c>=-1e-7&&b+c<=1+1e-7)return (1-b-c)*t.a+b*t.b+c*t.c;
      }
      return 0;
    };
  }

  // The shader reads u(X,Y) with bilinear interpolation (downstreamAt in
  // scenery.js). Interpolate R in Y first and then invert its linear X segments.
  function trace(image,y){
    if(image.edges&&y>=817&&y<1189){
      const row=Math.floor(y),f=y-row,D=image.edges.data;
      const [l,a,b,r]=[0,1,2,3].map(i=>D[4*row+i]*(1-f)+D[4*row+4+i]*f);
      assert(l<a&&a<b&&b<r);
      return Array.from({length:nu},(_,i)=>{
        const u=u0+i*step;
        return u<=80?l+(a-l)*u/80:u<=90?a+(b-a)*(u-80)/10:b+(r-b)*(u-90)/152;
      });
    }
    // Only the left fixed spans use the 1/8 m red-channel inset. The
    // main gates retain the original four-channel metre grid throughout.
    const right=image.right&&u0>=142&&u1<=191&&y>20&&y<200;
    const inset=right||Boolean(image.fixed)&&u1<=53&&y>20&&y<200;
    const {data,width,height}=right?image.right:inset?image.fixed:image;
    if(inset){
      assert.equal(width,right?1921:769);
      assert.equal(height,201);
      assert(data instanceof Float32Array&&data.length===width*height,'Invalid fixed-band R texture');
    }
    const stride=inset?1:4,scale=right?16:inset?8:1,origin=right?-80:inset?0:400;
    const r=Math.floor(y),f=y-r,base=width*r;
    assert(r>=0&&r+1<height);
    const at=i=>data[stride*(base+i)]*(1-f)+data[stride*(base+i+width)]*f;
    const xs=[];
    let u=u0,a=at(0);
    if(inset&&(u0<a||u1>at(width-1)))return trace({...image,fixed:undefined,right:undefined},y);
    assert(a<=u0);
    for(let i=1;i<width;i++){
      const b=at(i);
      assert(b>=a,'Folded downstream texture at X='+(i/scale-origin)+', Y='+y);
      while(u<=u1&&u<=b){
        assert(b>a);
        xs.push((i-1)/scale-origin+(u-a)/(b-a)/scale);
        u+=step;
      }
      a=b;
    }
    assert.equal(xs.length,nu);
    return xs;
  }

  function traceAt(image){
    // Sample one additional metre at either end for centered turn angles.
    const lines=Array.from({length:ny+2/step},(_,r)=>trace(image,y0-1+r*step));
    return (u,y)=>lines[(y-y0+1)/step][(u-u0)/step];
  }
  return {depthSampler,traceAt,ny,nu};
}

async function checkOutlets(name,headers,evaluate){
  const T=await import('data:text/javascript;base64,'+core);
  const scene=new T.Scene(),water=lib.createWater(T,scene);
  const reach=lib.createReach(T,scene,water,grid,z);
  const old=path.resolve(root,'../tmp',name,'old.js');
  const versions=fs.existsSync(old)&&!process.argv.includes("current-only")?[['修正前',read(old).replace('const origin=300;', 'const origin=400;')],['修正後',current]]:[['修正後',current]];
  const rows=[headers];
  for(const [label,code] of versions){
    const inspect=process.argv.includes('branch-reference');
    const chart=new Function((name.startsWith('reach')?code.replace('return tex;', 'tex.path=path;return tex;'):inspect?code.replace('return tex;', 'tex.typical=Array.from(maxDepth);tex.apron=outlet.apron;return tex;'):code)+'\n'+streak+'\nreturn streakCoordinates')();
    for(const k of [5,6])for(const progress of (name==="reach_lowering"?[0]:[0,1])){
      const frame=lib.loweringFrame(k-1,progress);
      const model=lib.waterGeometry(frame.stage,frame.angles);
      reach.sync(true,true,model,k-1,true);
      const geo=reach.tail.geometry;
      // The page caches charts on geometry.userData. Keep every version
      // independent while sharing the exact same water triangle attributes.
      const copy=new T.BufferGeometry();
      for(const name of ['position','sizes','flow'])copy.setAttribute(name,geo.getAttribute(name));
      const texture=chart(T,copy,true,0,0,'strand',reach.outlet);
      if(inspect&&!progress){
        fs.writeFileSync(path.resolve(root,'../tmp/leftarm/',(baseline?'old':'new')+k+'.json'),JSON.stringify({depth:texture.typical,level:texture.apron}));
      }
      const image={...texture.image,path:texture.path,fixed:texture.fixedBand?.image,right:texture.rightBand?.image,edges:texture.edges?.image};
      try{
        for(const row of evaluate({lib,reach,label,k,progress,frame,model,geo,image,uniforms:water.material.uniforms})){
          rows.push(row);
          console.log(row.join(','));
        }
      }finally{copy.dispose()}
    }
  }
  const dir=path.resolve(root,'../docs/downstream');
  fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(path.join(dir,name+(process.argv.includes('current-only')?'_current':'')+'.csv'),'\uFEFF'+rows.map(a=>a.join(',')).join('\r\n')+'\r\n');
}

module.exports={sampleGrid,checkOutlets};
