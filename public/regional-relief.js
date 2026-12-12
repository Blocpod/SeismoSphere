import * as THREE from 'three';
import {patchPlan,patchRows,coarsePatch,patchHeight} from './relief-patch.js';
import {regionAt,regionSample,loadTiles,packRegion,regionalSource,sourceHash,regionalManifest,regionalDetail} from './regional-grid.js';
const fragment=`
  uniform sampler2D regionalGrid;
  uniform vec2 regionalOrigin;
  uniform float regionalMix;
  uniform bool regionalLit,regionalColors;
  uniform float replayDetail;
  varying vec2 terrainUV;
  float heightM(vec2 uv){
    return dot(texture2D(regionalGrid,uv).rg,vec2(255.0,65280.0))-12000.0;
  }
  vec3 regionalTerrain(vec3 color){
    if(regionalMix<=0.0)return color;
    vec2 degrees=(terrainUV-0.5)*vec2(360.0,180.0);
    vec2 local=degrees-regionalOrigin;
    local.x=mod(local.x+360.0,360.0);
    vec2 uv=local/45.0;
    vec2 edge=min(local,45.0-local);
    float mixIn=regionalMix*smoothstep(0.15,6.0,min(edge.x,edge.y));
    if(mixIn<=0.0)return color;
    float z=heightM(uv);
    float coast=smoothstep(-12.0,4.0,z);
    vec3 sea=mix(vec3(.002,.012,.053),vec3(.013,.19,.24),exp(min(0.0,z)/1350.0));
    vec3 land=mix(vec3(.038,.103,.084),vec3(.19,.29,.156),smoothstep(0.0,500.0,z));
    land=mix(land,vec3(.49,.34,.185),smoothstep(420.0,2200.0,z));
    land=mix(land,vec3(.89,.94,1.0),smoothstep(2200.0,5600.0,z));
    if(regionalColors)color=mix(color,mix(sea,land,coast),mixIn);
    else {
      vec3 mapped=mix(sea,mix(color,land,regionalLit?0.30:0.64),coast);
      color=mix(color,mapped,mixIn*mix(0.74,0.89,coast));
    }
    if(!regionalLit)return color;
    // A fixed northwest cartographic light reveals ridges even at local night.
    // The east-west cell spacing contracts with latitude.
    vec2 stepUV=vec2(1.0/2700.0,0.0);
    float dx=heightM(uv+stepUV)-heightM(uv-stepUV);
    float dy=heightM(uv+stepUV.yx)-heightM(uv-stepUV.yx);
    vec2 slope=vec2(dx/max(.12,cos(radians(degrees.y))),dy)/3706.5;
    vec3 n=normalize(vec3(-slope*4.2,1.0));
    float shade=dot(n,vec3(-.54,.54,.645));
    color*=mix(1.0,clamp(1.0+1.42*(shade-.645),.32,1.62),mixIn);
    if(replayDetail>0.0){
      // 500 m isolines use the original ETOPO heights, before relief exaggeration.
      float density=max(.001,fwidth(z));
      float line=abs(fract(z/500.0+0.5)-0.5)*500.0;
      float fade=mixIn*replayDetail*(1.0-smoothstep(68.0,165.0,density));
      float contour=1.0-smoothstep(.18,1.1,line/density);
      float shore=1.0-smoothstep(.25,1.6,abs(z)/density);
      color+=fade*(vec3(.04,.16,.22)*contour*mix(.105,.38,coast)+vec3(.05,.36,.49)*shore);
    }
    return color;
  }`;

// Replays may look at a different continent from the live camera. Share tile
// decoding and validation, but keep the live surface and its mesh untouched.
async function regionTexture(region,manifest,cache,signal){
 await loadTiles(region.ids,manifest,cache,signal);
 const texture=new THREE.DataTexture(packRegion(region.ids.map(id=>cache.get(id))),2700,2700,THREE.RGFormat);
 texture.minFilter=texture.magFilter=THREE.LinearFilter;
 texture.needsUpdate=true;
 return texture;
}

export class RegionalRelief{
 constructor(earth,dialog){
   this.earth=earth;
   this.status=dialog.querySelector('#regional-status');
   this.checkbox=dialog.querySelector('#regional-enabled');
   this.checkbox.checked=!navigator.connection?.saveData;
   this.checkbox.onchange=()=>{this.failed=false;earth.needsFrame=true;this.sync();};
   this.cache=new Map();
   this.uniforms={regionalGrid:{value:null},regionalOrigin:{value:new THREE.Vector2()},
     regionalMix:{value:0},regionalColors:{value:false},replayDetail:{value:0}};
   for(const material of [earth.cinematicMaterial,earth.scientificMaterial]){
     const compile=material.onBeforeCompile;
     material.onBeforeCompile=shader=>{
       compile.call(material,shader);
       Object.assign(shader.uniforms,this.uniforms,{regionalLit:{value:material===earth.cinematicMaterial}});
       shader.vertexShader='varying vec2 terrainUV;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nterrainUV=uv;');
       shader.fragmentShader=fragment+'\n'+shader.fragmentShader.replace('#include <opaque_fragment>','outgoingLight=regionalTerrain(outgoingLight);\n#include <opaque_fragment>');
     };
     material.needsUpdate=true;
   }
 }
 report(text){if(this.status.textContent!==text)this.status.textContent=text;}
 async load(region,signal){
   this.manifest??=await regionalManifest(signal);
   // Limit simultaneous decompression on phones. Keep only overlapping tiles
   // as the camera crosses a boundary.
   for(const id of this.cache.keys())if(!region.ids.includes(id))this.cache.delete(id);
   const texture=await regionTexture(region,this.manifest,this.cache,signal);
   if(signal.aborted||this.earth.onRecordingFrame){texture.dispose();return;}
   this.resetMesh();
   this.uniforms.regionalGrid.value?.dispose();
   this.uniforms.regionalGrid.value=texture;
   this.uniforms.regionalOrigin.value.set(region.west,region.south);
   if(!this.current)this.loadedAt=performance.now();
   this.current=region;
   this.earth.relief.updateRegionalSample();
   this.earth.needsFrame=true;
 }
 async replayGrid({lat,lon},signal){
   if(!this.checkbox.checked||this.failed||this.earth.renderer.capabilities.maxTextureSize<2700||!globalThis.DecompressionStream)return;
   const region=regionAt(lat,lon);
   const manifest=this.manifest??await regionalManifest(signal);
   const cache=new Map(region.ids.filter(id=>this.cache.has(id)).map(id=>[id,this.cache.get(id)]));
   const texture=await regionTexture(region,manifest,cache,signal);
   return {texture,origin:new THREE.Vector2(region.west,region.south)};
 }
 release(){
   this.resetMesh();
   this.pending?.abort();this.pending=null;
   this.uniforms.regionalGrid.value?.dispose();
   this.uniforms.regionalGrid.value=null;
   this.uniforms.regionalMix.value=0;
   this.cache.clear();this.current=this.target=null;
   this.earth.relief.updateRegionalSample();
 }
 sync(){
   const e=this.earth,u=this.uniforms,now=performance.now();
   // A receipt has a fixed destination. Decode its grid during the flight.
   const receipt=e.depthFrame?.receipt;
   const camera=receipt&&e.targetCamera?e.targetCamera:e.camera.position,distance=camera.length();
   const allowed=this.checkbox.checked&&!e.xray&&!e.geology?.section&&!e.geology?.curvedPath&&!e.spatialView?.active;
   if(e.onRecordingFrame&&allowed){this.report('Regional terrain is fixed during recording.');return;}
   const focal=e.renderHeight*e.renderer.getPixelRatio()/(2*Math.tan(e.camera.fov*Math.PI/360));
   const detail=regionalDetail(distance,e.watchInspection&&e.forecastGroup.visible,focal,e.baseDistance);
   if(!allowed||!detail||this.failed){
     if(this.current||this.target)this.release();
     this.report(this.failed?'Regional grid unavailable. Using global relief. Run node scripts/setup-regional-relief.mjs to restore detail.':
       !this.checkbox.checked?'Regional detail off.':!allowed?'Regional shading paused in this view.':'Zoom in to load local 1′ terrain detail.');
     return;
   }
   u.regionalColors.value=e.relief.enabled&&e.relief.colors;
   u.replayDetail.value=receipt?THREE.MathUtils.smoothstep(1.65-e.camera.position.length(),0,.4):0;
   const displayDetail=camera===e.camera.position?detail:regionalDetail(e.camera.position.length(),false,focal,e.baseDistance);
   u.regionalMix.value=this.current?displayDetail*
     (e.reduced||e.scientific?1:Math.min(1,(now-this.loadedAt)/420)):0;
   if((e.targetCamera&&!receipt)||e.controls.autoRotate){this.report('Regional detail loads when the camera settles.');return;}
   const lat=Math.asin(camera.y/distance)*180/Math.PI,lon=Math.atan2(-camera.z,camera.x)*180/Math.PI;
   const region=regionAt(lat,lon);
   if(region.key!==this.target?.key){
     this.pending?.abort();this.pending=null;
     this.target=region;this.since=now;
   }
   if(this.current?.key===region.key){
     this.report(this.meshFailed?'Regional shading only. Local mesh unavailable.':
       this.patch?`Local surface · 1′ ETOPO · ${(this.patch.plan.spacing*60).toFixed(2)}′ vertex spacing. AI samples use 9′.`:
       e.relief.enabled?'1′ shading active. Zoom closer for local displacement.':'1′ shading active. Enable sourced surface relief for local displacement.');
     return;
   }
   if(this.pending||(!receipt&&now-this.since<200))return;
   if(e.renderer.capabilities.maxTextureSize<2700||!globalThis.DecompressionStream){this.failed=true;return;}
   const controller=this.pending=new AbortController();
   this.report('Loading local 1′ terrain…');
   this.load(region,controller.signal).catch(()=>{
     if(!controller.signal.aborted){controller.abort();this.failed=true;}
   }).finally(()=>{if(this.pending===controller)this.pending=null;});
 }
 // Cut out the coarse cells only once their replacement is ready. Keeping
 // their indices allows exact restoration for zoom-out and global figures.
 showPatch(visible){
   const patch=this.patch;
   if(!patch||patch.mesh.visible===visible)return;
   const index=patch.geometry.index;
   for(const {start,count,original} of patch.rows){
     if(visible)index.array.fill(0,start,start+count);
     else index.array.set(original,start);
     index.addUpdateRange(start,count);
   }
   index.needsUpdate=true;
   patch.mesh.visible=visible;
   this.earth.relief.revision++;
 }
 clearPatch(){
   if(!this.patch)return;
   this.showPatch(false);
   this.patch.mesh.removeFromParent();
   this.patch.mesh.geometry.dispose();
   this.patch=null;
 }
 resetMesh(){
   this.clearPatch();
   this.worker?.terminate();
   this.worker=this.pendingMesh=this.ready=this.candidate=null;
   this.meshFailed=false;
 }
 syncMesh(){
   const e=this.earth,r=e.relief,now=performance.now(),camera=e.camera.position,distance=camera.length();
   if(this.patch)this.patch.mesh.material=e.surface.material;
   if(e.onRecordingFrame)return;
   if(!r.enabled||!r.geometry||!this.current||distance>=1.65){
     if(this.worker||this.patch)this.resetMesh();
     return;
   }
   if(this.meshFailed||e.targetCamera||e.controls.autoRotate)return;
   const lat=Math.asin(camera.y/distance)*180/Math.PI,lon=Math.atan2(-camera.z,camera.x)*180/Math.PI;
   if(regionAt(lat,lon).key!==this.current.key)return;
   const plan=patchPlan(lat,lon,r.geometry.parameters.widthSegments);
   if(this.candidate!==plan.key){this.candidate=plan.key;this.settledAt=now;}
   if(this.ready){
     const data=this.ready;this.ready=null;
     if(data.plan.key===plan.key)this.install(data,r.geometry);
   }
   if(this.patch?.plan.key===plan.key||this.pendingMesh||now-this.settledAt<150)return;
   const fail=()=>{this.resetMesh();this.meshFailed=true;e.needsFrame=true;};
   try{
     let bytes;
     if(!this.worker){
       const worker=this.worker=new Worker('/relief-worker.js',{type:'module'});
       worker.onmessage=({data})=>{
         if(this.worker!==worker)return;
         this.ready=data;this.pendingMesh=false;e.needsFrame=true;
       };
       worker.onerror=()=>{if(this.worker===worker)fail();};
       bytes=this.uniforms.regionalGrid.value.image.data;
     }
     this.pendingMesh=true;
     const base=coarsePatch(plan,r.geometry.attributes.position.array);
     this.worker.postMessage({plan,region:this.current,bytes,base,scale:r.effectiveScale,seafloor:r.seafloor,colors:r.colors},[base.buffer]);
   }catch{fail();}
 }
 install({plan,buffers},geometry){
   const e=this.earth,detail=new THREE.BufferGeometry();
   for(const [name,values] of Object.entries(buffers)){
     if(name==='indices')detail.setIndex(new THREE.BufferAttribute(values,1));
     else detail.setAttribute(name,new THREE.BufferAttribute(values,name==='uv'?2:3));
   }
   detail.computeBoundingSphere();
   const mesh=new THREE.Mesh(detail,e.surface.material);
   mesh.visible=false;
   this.clearPatch();
   const rows=patchRows(plan).map(({start,count})=>({start,count,original:geometry.index.array.slice(start,start+count)}));
   this.patch={plan,mesh,rows,geometry};
   e.surface.add(mesh);
   this.showPatch(true);
   e.needsFrame=true;
 }
 displayedHeight(lat,lon){
   const patch=this.patch;
   return patch?.mesh.visible?patchHeight(patch.plan,patch.mesh.geometry.attributes.position.array,lat,lon):null;
 }
 sample(lat,lon){
   if(!this.current)return null;
   return regionSample(this.current,this.uniforms.regionalGrid.value.image.data,lat,lon);
 }
 evidence(){
   if(!this.current||!this.uniforms.regionalMix.value)return null;
   const {west,south,ids}=this.current;
   return {source:regionalSource,sha256:sourceHash,receivedAt:this.manifest.receivedAt,west,south,spanDegrees:45,
     tiles:ids.map(id=>({id,sha256:this.manifest.hashes[id]})),arcSeconds:60,
     mix:this.uniforms.regionalMix.value,shading:this.earth.scientific?'Unlit':'Northwest cartographic light',
     displacement:this.patch?{...this.patch.plan,vertices:this.patch.mesh.geometry.attributes.position.count,
      method:'Bilinear ETOPO heights with a 14% transition to the global triangles at each edge.'}:null,
     use:this.patch?'Static local relief and shading. Catalog depths and AI samples unchanged.':'Static display color only. Mesh, earthquake depths and AI inputs unchanged.'};
 }
}
