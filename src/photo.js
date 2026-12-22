// Projected corners in GoogleMapsCompatible tile units, NW NE SW SE.
// pyproj EPSG:3826 -> 3857, then Web Mercator at zoom 17.
function photoCoords(T,mesh){
 const uv=mesh.geometry.attributes.uv;
 const coords=new T.BufferAttribute(new Float32Array(uv.count*2),2);
 for(let i=0;i<uv.count;i++){
   const u=uv.getX(i),v=1-uv.getY(i);
   const mix=(a,b,c,d)=>(1-v)*(a*(1-u)+b*u)+v*(c*(1-u)+d*u);
   const x=mix(.244493288,5.292734352,.224836759,5.272562370);
   const y=mix(.315242003,.335273349,5.391194092,5.411211881);
   coords.setXY(i,x/6,1-(y+1)/7);
 }
 mesh.geometry.setAttribute('photoUV',coords);
}
function addPhoto(T,mesh,redraw){
 const toggle=$('photoOn'),slider=$('photoAlpha'),msg=$('photoStatus');
 const im=document.createElement('canvas');
 im.width=1536;im.height=1792; const tex=new T.CanvasTexture(im),alpha={value:0};
 tex.colorSpace=T.SRGBColorSpace;
 photoCoords(T,mesh);
 const mat=mesh.material,base=mat.onBeforeCompile;
 mat.onBeforeCompile=(s,r)=>{
   base(s,r);
   s.uniforms.orthoMap={value:tex};s.uniforms.orthoOpacity=alpha;
   s.vertexShader='attribute vec2 photoUV; varying vec2 vPhoto;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvPhoto=photoUV;');
   s.fragmentShader='uniform sampler2D orthoMap; uniform float orthoOpacity; varying vec2 vPhoto;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   if(orthoOpacity>0.0){
     vec4 ortho=texture2D(orthoMap,vPhoto);
     diffuseColor.rgb=mix(diffuseColor.rgb,ortho.rgb,ortho.a*orthoOpacity);
   }`);
 };
 mat.needsUpdate=true;
 let done=0,busy=false;
 const detail=cParams.get('outflow')==='compare';
 const missing=new Set(detail?[0,1,6,7]:Array.from({length:42},(_,i)=>i));
 function update(){
   const active=toggle.checked&&$('terrain').checked;
   slider.disabled=!active;
   $('photoValue').textContent=slider.value+'%';
   alpha.value=active&&done?1-Number(slider.value)/100:0;
   $('photoCredit').hidden=alpha.value===0;
   msg.textContent=!toggle.checked?'勾選後連線載入 PHOTO2':!active?'請開啟 5 m DEM':busy?'載入圖磚 '+done+' / 42':missing.size?'圖磚未齊，請檢查網路後重新勾選':'拍攝日期與水位未確認，僅供位置比對';
   if(detail)parent.postMessage({type:'narrow-photo',ready:done,missing:missing.size,busy,active:toggle.checked},'*');
   redraw();
 }
 async function load(){
   if(busy||!missing.size)return;
   busy=true;

   const ctx=im.getContext('2d'),queue=[...missing];
   async function worker(){
     while(queue.length&&toggle.checked&&$('terrain').checked){
       const i=queue.shift(),x=i%6,y=Math.floor(i/6);
       const tile=new Image();tile.crossOrigin='anonymous';
       tile.src='https://wmts.nlsc.gov.tw/wmts/PHOTO2/default/GoogleMapsCompatible/17/'+(56142+y)+'/'+(109783+x);
       try{
         await tile.decode();
         ctx.drawImage(tile,x*256,y*256,256,256);
         missing.delete(i);done++;
         if(done%6===0)tex.needsUpdate=true;
         update();
       }catch(e){console.warn('PHOTO2',x,y,e)}
     }
   }
   update();
   await Promise.all(Array.from({length:4},worker));
   busy=false;tex.needsUpdate=true;update();
 }
 function change(){update();if(toggle.checked&&$('terrain').checked)load()}
 toggle.onchange=()=>{
   if(toggle.checked&&!$('terrain').checked)$('terrain').click();
   change();
 };
 $('terrain').addEventListener('change',change);
 slider.oninput=update;
 update();
 return {tex,alpha};
}

