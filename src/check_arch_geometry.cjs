const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),out=path.resolve(root,'../docs/arch');
const read=f=>fs.readFileSync(path.join(root,f),'utf8').replaceAll('\r\n','\n').replace(/^\uFEFF/,'');
const source=read('碧潭全地形3D.html').split('<script type="module">')[1].split('</script>')[0];
const file=read('src/freeway.js');assert(source.includes(file));
const grid=JSON.parse(source.match(/createReach\(T,scene,water,(\{[^\n]+\}),/)[1]);
const buffer=Buffer.from(source.match(/new Float32Array\(Uint8Array.from\(atob\('([^']+)'/)[1],'base64');
const heights=new Float32Array(buffer.buffer,buffer.byteOffset,buffer.byteLength/4);
const {terrainFrame,bitanFreeway,buildFreeway}=new Function(file+'\n'+source.slice(source.indexOf('function terrainFrame('),source.indexOf('// Tables 3-3'))+'\nreturn {terrainFrame,bitanFreeway,buildFreeway}')();
const frame=terrainFrame(grid),data=JSON.parse(read('QA/city.json'));
const ground=([e,n])=>frame.elevation(heights,...frame.local(e+304000,n+2761000));
const routes=bitanFreeway(data),fix=x=>+x.toFixed(3);
const checks=[];
for(const r of routes){
 const line=data.bridges[r.id],s=[0],L=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
 for(let i=1;i<line.length;i++)s.push(s.at(-1)+L(line[i],line[i-1]));
 const len=s.at(-1),start=ground(line[0]),end=ground(line.at(-1));
 function old(d){
   const t=d/len;let i=1;while(s[i]<d)i++;
   return [line[i-1].map((v,k)=>v+(line[i][k]-v)*(d-s[i-1])/(s[i]-s[i-1])),start+(end-start)*t+10*Math.sin(t*Math.PI)+.27];
 }
 let mid=0;for(let i=1;i<len;i++)if(Math.abs(old(i)[0][0]-105)<Math.abs(old(mid)[0][0]-105))mid=i;
 const rows=r.supports.map((d,i)=>{
   const p=r.point(d),h=r.grade(d),a=mid+[-180,-80,80,180][i-4];
   let nearest=0;
   for(let j=0;j<len;j+=.2)if(Math.abs(old(j)[0][0]-p[0])<Math.abs(old(nearest)[0][0]-p[0]))nearest=j;
   const [q]=old(a||0);
   return {name:(10-i)+r.dir,p:p.map(fix),s:fix(d-r.start),level:fix(h),previous:fix(old(nearest)[1]),delta:fix(h-old(nearest)[1]),oldP:a?q.map(fix):null,shift:a?fix(L(q,p)):null};
 });
 assert.equal(rows.length,10);
 assert.deepEqual(r.spans.slice(4,7),[100,160,100]);
 assert.equal(rows[9].s,r.dir==='S'?781.5:813.7);
 assert(r.supports[9]<r.last);
 assert(L(r.point(r.last),r.mouth)<.001);
 assert(L(r.point(r.first),r.tie)<.001);
 assert(Math.abs(L(r.site(r.last,-7),r.site(r.last,7))-14)<.001);
 for(let w=-8;w<=8;w+=.5)assert(ground(r.site(0,w))+.045<=r.grade(0)-w*.018);
 const mask=[];
 for(let b=r.last;b>r.supports[9]-4;b-=12){
   const a=r.point(b-12),c=r.point(b),dx=(c[0]-a[0])/L(a,c),dy=(c[1]-a[1])/L(a,c);
   mask.push(([x,y],h)=>{
     const t=(x-a[0])*dx+(y-a[1])*dy,w=-(x-a[0])*dy+(y-a[1])*dx;
     return t>-.55&&t<13.05&&Math.abs(w)<7.83&&h>r.grade(b-12)-.44&&h<r.grade(b)+7;
   });
 }
 let clipped=0,exposed=0;
 for(let d=0;d<r.last;d+=.5){
   for(let w=-7.5;w<=7.5;w+=.5){
     const p=r.site(d,w),h=ground(p),diff=h-(r.grade(d)-w*.018);
     if(diff<=0)continue;
     if(mask.some(fn=>fn(p,h)))clipped++;else exposed=Math.max(exposed,diff);
   }
 }
 console.log(r.dir,'clipped samples',clipped,'visible DEM excess m',exposed);
 assert(exposed<=.01);
 const ctrl=r.dir==='S'?[[-270,552],[435,316]]:[[-284.5,538],[445,285]];
 const residuals=[L(ctrl[0],rows[0].p),L(ctrl[1],rows[9].p)];
 console.log('seam offsets m',residuals.map(fix));
 assert(Math.max(...residuals)<3);
 const path=[];for(let d=0;d<r.last;d+=3)path.push(r.point(d).map(fix));
 checks.push({dir:r.dir,rows,path,portal:r.mouth,ctrl});
}
fs.writeFileSync(path.join(out,'data.js'),'const checks='+JSON.stringify(checks)+';\n');
fs.writeFileSync(path.join(out,'supports.csv'),'\uFEFF支承編號,由安坑端起算_m,TWD97_E_m,TWD97_N_m,同東距原橋面EL_m,新橋面EL_m,變化_m,主橋墩平移距離_m\n'+checks.flatMap(c=>c.rows.map(t=>[t.name,t.s,fix(t.p[0]+304000),fix(t.p[1]+2761000),t.previous,t.level,t.delta,t.shift].join(','))).join('\n')+'\n');
