// The receiving pool and moving strips still share the original depth test.
// Cache opaque colour AND depth only while the camera and structures are fixed.
const fast=$('fastView'),gpu=ren.getContext();
const gpuName=gpu.getExtension('WEBGL_debug_renderer_info');
const cpuRaster=gpuName&&/swiftshader|llvmpipe|software|basic render/i.test(gpu.getParameter(gpuName.UNMASKED_RENDERER_WEBGL));
fast.checked=cParams.get('quality')!=='full';
const backdrop=new T.Scene(),screen=new T.OrthographicCamera(-1,1,1,-1,0,1);
const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
 uniforms:{base:{value:null},depth:{value:null}},
 vertexShader:'varying vec2 p; void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}',
 fragmentShader:`varying vec2 p; uniform sampler2D base,depth;
 void main(){
   gl_FragDepth=texture2D(depth,p).x;
   gl_FragColor=texture2D(base,p);
   #include <colorspace_fragment>
 }`,
 depthFunc:T.AlwaysDepth,blending:T.NoBlending
}));
quad.frustumCulled=false;backdrop.add(quad);
let layer=null,valid=false,cacheHits=0;
const bufferSize=new T.Vector2();
// Do not enqueue stale playback frames while the previous one is still
// being rasterised. Camera and manual gate updates bypass this fence.
let pendingFrame=null;
function frameAvailable(){
 if(!pendingFrame)return true;
 if(gpu.clientWaitSync(pendingFrame,0,0)===gpu.TIMEOUT_EXPIRED)return false;
 gpu.deleteSync(pendingFrame);pendingFrame=null;
 return true;
}
function markFrame(){
 if(fast.checked&&!gpu.isContextLost())pendingFrame=gpu.fenceSync(gpu.SYNC_GPU_COMMANDS_COMPLETE,0);
}
function fitBuffer(){
 const quality=fast.checked?Math.min(devicePixelRatio, cpuRaster?.72:1.4,
    Math.sqrt((cpuRaster?310000:1850000)/Math.max(1,W*H))):Math.min(devicePixelRatio,2);
 if(ren.getPixelRatio()!==quality)ren.setPixelRatio(quality);
 ren.setSize(W,H,false);valid=false;
}
fast.onchange=()=>{fitBuffer();request()};
canvas.addEventListener('webglcontextrestored',()=>{pendingFrame=null;valid=false;request()});
// Skip redundant transverse samples on distant water strips. All longitudinal
// rows, edge vertices and the underlying analytical geometry stay intact.
function stripDetail(){
 const step=fast.checked?Math.min(8,Math.max(1,Math.floor(span/W*5),cpuRaster?Math.min(5,Math.ceil(span/W*17)):1)):1;
 for(const ob of water.group.children){
   const g=ob.geometry,idx=g.index;
   if(!idx||!ob.visible)continue;
   const meta=g.userData;
   if(!meta.stride)meta.stride=idx.array[2]-1;
   const stride=meta.stride,cols=stride-1;
   if(cols<12)continue;
   // updateStrip sets the full logical count on every attribute refresh.
   if(meta.version!==g.attributes.position.version){
     meta.version=g.attributes.position.version;meta.rows=g.drawRange.count/(cols*6);
   }
   if(meta.step!==step){
     meta.step=step;
     let p=0;
     const x=[0];
     for(let j=1;j<cols;j++)if(j<=2||j>=cols-2||j%step===0)x.push(j);
     x.push(cols);meta.width=x.length-1;
     for(let r=0;r<g.attributes.position.count-stride;r+=stride){
       for(let i=1;i<x.length;i++){
         const a=r+x[i-1],b=r+x[i];
         idx.array[p++]=a;idx.array[p++]=b;idx.array[p++]=b+stride;
         idx.array[p++]=a;idx.array[p++]=b+stride;idx.array[p++]=a+stride;
       }
     }
     idx.needsUpdate=true;
   }
   g.setDrawRange(0,meta.rows*meta.width*6);
 }
}
function saveBackdrop(){
 ren.getDrawingBufferSize(bufferSize);
 const w=bufferSize.x,h=bufferSize.y;
 if(!layer){
   layer=new T.WebGLRenderTarget(w,h,{depthTexture:new T.DepthTexture(w,h),
    colorSpace:T.SRGBColorSpace,minFilter:T.NearestFilter,magFilter:T.NearestFilter});
   quad.material.uniforms.base.value=layer.texture;
   quad.material.uniforms.depth.value=layer.depthTexture;
 }
 layer.setSize(w,h);
 const hidden=[];
 scene.traverseVisible(o=>{
   if(o.material===water.material||o.renderOrder>=5)hidden.push(o);
 });
 try{
   for(const o of hidden)o.visible=false;
   ren.setRenderTarget(layer);ren.render(scene,cam);
   valid=true;
 }finally{
   ren.setRenderTarget(null);
   for(const o of hidden)o.visible=true;
 }
}
function paintFlow(){
 if(!fast.checked||!reach.ground.visible||!waterOn||preset===SIDE){
   ren.render(scene,cam);return;
 }
 if(!valid)saveBackdrop();else cacheHits++;
 // Keep lights and all transparent water in the same scene and draw order.
 const muted=[];
 scene.traverseVisible(o=>{
   if((o.isMesh||o.isLine)&&o.material!==water.material&&o.renderOrder<5){
     muted.push([o,o.layers.mask]);o.layers.mask=0;
   }
 });
 const clear=ren.autoClear;
 try{
   ren.render(backdrop,screen);ren.autoClear=false;
   ren.render(scene,cam);
 }finally{
   ren.autoClear=clear;
   for(const [o,mask] of muted)o.layers.mask=mask;
 }
}
