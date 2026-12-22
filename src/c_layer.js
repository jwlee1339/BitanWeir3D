// Lazy comparison. Each variant retains its own land and connected water
// geometries. The photo (incl. uniforms) and the hydraulic inputs are shared.
const cPatch=@@PATCH@@;
const abPatch=@@AB_PATCH@@;
const leftPatch=@@LEFT_PATCH@@;
const north=@@NORTH@@;
// The terminal PHOTO2 gravel outline is narrower than two 5 m cells.
// Use the existing P02 low-flow reference surface to shape one fixed bed.
// A rounded end joins the two measured-in-image flanks without a cusp.
function tipHeight(x,y,bed,level){
  const ramp=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t)};
  // PHOTO2: blend the shadowed left toe into the open-water edge.
  // The west and north crop lines are open boundaries, never banks.
  if(y>995 && y<1050){
    const blend=ramp((y-995)/30);
    const dist=x+299.75+(y-995)*1.01-8*blend;
    const w=blend*ramp((17-Math.abs(dist))/10);
    if(w>0)return bed+w*(level(x,y)-.075*dist-bed);
  }
  const s=y-943, t=x+200.5+.81*s;
  const weight=ramp((y-941)/7)*ramp((985-y)/10)*ramp((22-Math.abs(t))/8);
  if(!weight)return bed;
  const signed=10.8-.364*s-Math.hypot(t,2.55);
  const surface=level(x,y)+.055+Math.min(.83,Math.max(-1.24,.115*signed));
  return bed+weight*(surface-bed);
}
function extendNorth(T,g,frame,grid,previous,level){
  const extra=previous?previous.slice():[],start=g.attributes.position.count;
  const indices=Array.from(g.index.array),w=grid.size,rows=north.rows;
  const tex=Array.from(g.attributes.uv.array),span=(w-1)*grid.spacing;
  const add=(c,r,z)=>{
    const e=grid.first[0]+c*grid.spacing,n=north.firstN+r*north.step;
    const [x,y]=frame.local(e,n);
    tex.push(c/(w-1),1+(n-grid.first[1])/span);
    extra.push([x,y,tipHeight(x,y,z,level)]);
    return tex.length/2-1;
  };
  rows.forEach((row,r)=>row.forEach((z,c)=>add(c,r,z)));
  // Keep all original vertex IDs. Subdivide interior cells at 0.625 m,
  // sharing the children on every edge. Fan adjacent unrefined cells to
  // their centres to avoid cracks, including in the wet triangle graph.
  const div=8,cache=new Map();
  function node(i,j){
    if(i%div===0&&j%div===0)return j<0?i/div:start+(j/div)*w+i/div;
    const key=j*w*div+i;
    if(cache.has(key))return cache.get(key);
    const c=Math.floor(i/div),r=Math.floor(j/div),a=i/div-c,b=j/div-r;
    const sw=rows[r][c],ne=rows[r+1][c+1];
    const h=a>b?(1-a)*sw+(a-b)*rows[r][c+1]+b*ne:
      (1-b)*sw+(b-a)*rows[r+1][c]+a*ne;
    const id=add(i/div,j/div,h);cache.set(key,id);return id;
  }
  const fine=(c,r)=>{
    if(c<0||c>=w-1||r<0||r>=rows.length-1)return false;
    const [x,y]=frame.local(grid.first[0]+(c+.5)*grid.spacing,north.firstN+(r+.5)*north.step);
    return y>=938&&y<=989&&Math.abs(x+200.5+.81*(y-943))<27;
  };
  const face=(i,j,d)=>{
    const a=node(i,j),b=node(i+d,j),c=node(i+d,j+d),h=node(i,j+d);
    indices.push(h,a,c,a,b,c);
  };
  for(let r=-1;r<rows.length-1;r++)for(let c=0;c<w-1;c++){
    const i=c*div,j=r*div;
    if(fine(c,r)){
      for(let a=0;a<div;a++)for(let b=0;b<div;b++)face(i+a,j+b,1);
      continue;
    }
    const side=[fine(c,r-1),fine(c+1,r),fine(c,r+1),fine(c-1,r)];
    if(!side.some(Boolean)){face(i,j,div);continue}
    const pts=[[i,j],[i+div,j],[i+div,j+div],[i,j+div]],ring=[];
    side.forEach((split,k)=>{
      const [x,y]=pts[k],[u,v]=pts[(k+1)%4];
      for(let t=0;t<div;t+=split?1:div)ring.push(node(x+(u-x)*t/div,y+(v-y)*t/div));
    });
    const centre=node(i+div/2,j+div/2);
    ring.forEach((id,k)=>indices.push(centre,id,ring[(k+1)%ring.length]));
  }
  g.setIndex(indices);g.setAttribute('uv',new T.Float32BufferAttribute(tex,2));
  for(const key of ['position','normal'])g.setAttribute(key,new T.BufferAttribute(new Float32Array(tex.length/2*3),3));
  return extra;
}
const cParams=new URLSearchParams(location.search);
let upOn=cParams.get('up')!=='before';
let leftOn=cParams.get('left')!=='before';
// Keep the first size² indices stable for existing grid checks. The land
// mesh, texture, water clipping and pointer picking share this triangulation.
function addLeftMesh(T,g,frame,grid,heights){
  if(grid.sha256!==leftPatch.source_sha256)throw Error('Stale left approach mesh');
  const n=heights.length,total=n+leftPatch.extra.length;
  const ids=g.index.array,omit=new Set(leftPatch.omit),next=[];
  for(let j=0;j<ids.length;j+=3)if(!omit.has(j/3))next.push(ids[j],ids[j+1],ids[j+2]);
  g.setIndex(next.concat(leftPatch.faces));
  const uv=new T.BufferAttribute(new Float32Array(total*2),2);
  uv.array.set(g.attributes.uv.array);
  const span=grid.spacing*(grid.size-1);
  leftPatch.extra.forEach(([x,y],j)=>{
    const [e,north]=frame.world(x,y);
    uv.setXY(n+j,(e-grid.first[0])/span,1+(north-grid.first[1])/span);
  });
  g.setAttribute('uv',uv);
  g.setAttribute('position',new T.BufferAttribute(new Float32Array(total*3),3));
  g.setAttribute('normal',new T.BufferAttribute(new Float32Array(total*3),3));
  for(const [i,z] of leftPatch.rows)heights[i]=z;
  return leftPatch.extra;
}
// D-115/116 show removal of the old weir. D-124 gives the nominal
// 23.4 m apron, with level to be adjusted on site. Model only the
// right approach. Never use stage or gate position to change the bed.
function rightApproach(grid,values){
  const frame=terrainFrame(grid);
  const ramp=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};
  for(let i=0;i<values.length;i++){
    const z=values[i];
    if(z<=11.50||z>=14.5)continue;
    const [x,y]=frame.node(i),d=-y;
    if(d<=7.1||d>=115||x<=117||x>=215)continue;
    // Reference apron elevation from the sill. Transition to the
    // fitted bed and the sloping bank is illustrative, not bathymetry.
    const t=Math.max(0,d-23.4);
    const edge=201-.22*t;
    const cap=11.50+.34*ramp(t/75)+.065*Math.max(0,x-edge);
    const blend=ramp((x-117)/22)*ramp((d-7.1)/5)*ramp((115-d)/53)*
      ramp((215-x)/12)*ramp((14.5-z)/1.3);
    if(z>cap)values[i]=z-(z-cap)*blend;
  }
  // Smooth the tie-in along the nearly north-south right bank only.
  // Stay off the apron, active channel, high ground and surveyed controls.
  const base=values.slice(),w=grid.size;
  for(let i=4*w;i<base.length-4*w;i++){
    const z=base[i];
    if(z<=11.6||z>=15)continue;
    const [x,y]=frame.node(i),d=-y;
    if(d<=32||d>=215||x<130||x>=215)continue;
    const edge=207-.245*d;
    const mix=ramp((d-32)/33)*ramp((215-d)/35)*ramp((18-Math.abs(x-edge))/9);
    if(!mix)continue;
    let mean=0;
    for(let j=-4;j<=4;j++)mean+=(5-Math.abs(j))*base[i+j*w]/25;
    values[i]+=mix*Math.max(-.48,Math.min(.48,mean-z));
  }
}
let cOn=cParams.get('cz')!=='before',selectReach;
// Original C and bank comparison URLs continue to load their historical baselines.
let abOn=cParams.has('ab')?cParams.get('version')!=='before':!cParams.has('cz')&&!cParams.has('bank');
function createReach(T, scene, water, grid, heights){
  const tail=grid.tailwater;
  if(tail.stations.at(-1).rs==='4743.27'){
    for(const {rs,line,vals} of north.stations){
      tail.stations.push({rs,line});
      for(const k of [5,6])tail.cases[k].profile_el_m_v_ms.push(vals[k]);
    }
  }
  if(grid.sha256!==cPatch.source_sha256||grid.sha256!==abPatch.source_sha256)throw Error('Mismatched comparison terrain');
  const cache=new Map();
  selectReach=(after,applyAB=abOn,applyUp=upOn,applyLeft=leftOn)=>{
    const key=Number(after)+2*Number(applyAB)+4*Number(applyUp)+8*Number(applyLeft);
    if(!cache.has(key)){
      const group=new T.Group();
      const values=smoothBank?displayBank(grid,heights):heights.slice();
      if(after)for(const [i,z] of cPatch.rows)values[i]=z;
      if(applyAB)for(const [i,z] of abPatch.rows)values[i]=z;
      if(applyUp)rightApproach(grid,values);
      const m=buildReach(T,group,water,grid,values,(T,g,frame,grid,heights,level)=>extendNorth(T,g,frame,grid,applyLeft?addLeftMesh(T,g,frame,grid,heights):[],level));
      if(cache.size){
        const old=cache.values().next().value.model;
        const coords=old.ground.geometry.getAttribute('photoUV');
        if(coords?.count===m.ground.geometry.attributes.position.count)m.ground.geometry.setAttribute('photoUV',coords);
        else if(coords)photoCoords(T,m.ground);
        m.ground.material.dispose();
        m.ground.material=old.ground.material;
        m.contours=old.contours;
      }
      scene.add(group);
      cache.set(key,{model:m,group});
    }
    for(const [mode,v] of cache)v.group.visible=mode===key;
    return cache.get(key).model;
  };
  return selectReach(cOn);
}
function initCViews(){
  function setMode(after){
    cOn=after;
    reach=selectReach(after);
    $('cBefore').setAttribute('aria-pressed',String(!after));
    $('cAfter').setAttribute('aria-pressed',String(after));
    $('abBefore').setAttribute('aria-pressed',String(!abOn));
    $('abAfter').setAttribute('aria-pressed',String(abOn));
    $('upBefore').setAttribute('aria-pressed',String(!upOn));
    $('upAfter').setAttribute('aria-pressed',String(upOn));
    $('leftBefore').setAttribute('aria-pressed',String(!leftOn));
    $('leftAfter').setAttribute('aria-pressed',String(leftOn));
    $('leftNote').textContent=leftOn?'依 RS 5691 岸頂、坡腳與護坦設計推估，未經現測。':'原 5 m 網格，保留其他各區設定。';
    $('upNote').textContent=upOn?'護坦依設計底檻推估銜接，床高未經實測。':'原 P02 斷面修整面，含右岸高灘。';
    $('abNote').textContent='C 區'+(after?'修正後':'修正前')+' · '+(abOn?'右岸採影像與 P02 推估面':'右岸未套用 A、B 修正');
    syncVisibility();request();
  }
  $('cFocus').onclick=()=>showArea(4);
  $('cBefore').onclick=()=>setMode(false);
  $('cAfter').onclick=()=>setMode(true);
  $('abBefore').onclick=()=>{abOn=false;setMode(cOn)};
  $('abAfter').onclick=()=>{abOn=true;setMode(cOn)};
  $('upBefore').onclick=()=>{upOn=false;setMode(cOn)};
  $('upAfter').onclick=()=>{upOn=true;setMode(cOn)};
  $('leftBefore').onclick=()=>{leftOn=false;setMode(cOn)};
  $('leftAfter').onclick=()=>{leftOn=true;setMode(cOn)};
  $('leftLow').onclick=()=>{
    $('scenario').value='report';
    if(!['4','5'].includes($('reportFlow').value))$('reportFlow').value='5';
    showArea(8);scenario(1);
  };
  $('upLow').onclick=()=>{
    $('scenario').value='report';
    if(!['4','5'].includes($('reportFlow').value))$('reportFlow').value='5';
    showArea(7);scenario(1);
  };
  setMode(cOn);
}

