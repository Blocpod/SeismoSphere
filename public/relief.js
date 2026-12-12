import * as THREE from 'three';
import {denseGrid,reliefGrid,reliefRadius,RELIEF_RADIUS_M,terrainPixels} from './relief-grid.js';
import {globalMesh} from './global-relief.js';
import {patchHeight} from './relief-patch.js';
import {sourceHash,regionalSource} from './regional-grid.js';
import {RegionalRelief} from './regional-relief.js';
const deg=180/Math.PI;
export class Relief{
 constructor(earth,{api,getState,toast}){
  Object.assign(this,{earth,api,getState,toast});earth.relief=this;this.enabled=false;this.scale=1;this.seafloor=false;this.colors=false;this.revision=0;this.originalGeometry=earth.surface.geometry;this.originalMaterial={map:earth.cinematicMaterial.map,normalMap:earth.cinematicMaterial.normalMap,specularMap:earth.cinematicMaterial.specularMap};this.originalPositions=new WeakMap();this.spritePositions=new WeakMap();this.capPositions=new WeakMap();this.inspectionLight=new THREE.DirectionalLight(0xdbeeff,1.8);this.inspectionLight.visible=false;earth.scene.add(this.inspectionLight);
  this.button=document.createElement('button');this.button.id='relief-open';this.button.textContent='△ Terrain & seafloor';document.querySelector('.globe-toolbar').append(this.button);this.caption=document.createElement('div');this.caption.className='relief-caption';this.caption.hidden=true;document.querySelector('#workspace').append(this.caption);
  this.dialog=document.createElement('dialog');this.dialog.id='relief-dialog';this.dialog.className='wide-dialog';this.dialog.innerHTML='<div class="dialog-heading"><div><span class="eyebrow">NOAA / ETOPO 2022</span><h2>The shape of Earth</h2><p>Explore land elevation and the submerged landscape.</p></div><button class="icon-btn" aria-label="Close terrain and seafloor">×</button></div><p class="muted">A static global relief model in metres above or below the EGM2008 geoid. Standard relief and AI readings use a 9′ grid. High detail uses a 6′ grid for global displacement. Zoom closer with regional detail enabled to shape the local surface from 1′ samples. Small features may still be missed.</p><div class="form-grid"><label class="check"><input id="relief-enabled" type="checkbox" disabled>Show sourced surface relief</label><label>Relief height<select id="relief-scale" disabled><option value="1">True scale · 1×</option><option value="5">5× · exaggerated</option><option value="20">20× · exaggerated</option><option value="50">50× · exaggerated</option></select></label><label class="check"><input id="relief-seafloor" type="checkbox" disabled>Expose below-sea-level relief</label><label class="check"><input id="relief-colors" type="checkbox" disabled>Color by elevation</label></div><label class="check"><input type="checkbox" id="global-detail" disabled>High detail · 6′ global relief · 13 MB</label><p id="global-status" role="status" class="muted"></p><label class="check"><input type="checkbox" id="regional-enabled">Regional detail · 1′ ETOPO shading and relief</label><p id="regional-status" class="muted" role="status"></p><p id="relief-status" role="status"></p><p class="muted">Relief exaggeration changes the surface display only. Earthquake depths stay unchanged. X-ray and geological sections use 1× relief. Surface overlays are lifted above displayed land; ocean markers remain projected above the reference datum.</p><div class="relief-presets"><button class="secondary" data-relief-place="36.5,-118.4">Sierra Nevada</button><button class="secondary" data-relief-place="28,86">Himalaya</button><button class="secondary" data-relief-place="-22,-174">Tonga trench</button><button class="secondary" data-relief-place="26,-45">Mid-Atlantic ridge</button></div><form id="relief-point-form" class="form-grid"><label>Latitude<input name="lat" type="number" min="-90" max="90" step="any" value="28" required></label><label>Longitude<input name="lon" type="number" min="-180" max="180" step="any" value="86" required></label><button class="secondary" disabled>Inspect source sample</button></form><section id="relief-detail" aria-label="Relief sample"></section><details class="evidence"><summary>Source, processing and downloads</summary><p id="relief-provenance"></p><p>Grid values are rounded to the nearest metre, then interpolated for the mesh. Longitude wraps across the date line; polar caps interpolate to the mean of the last sampled latitude ring. Heights are placed radially on a mean-radius sphere, without a geoid-to-ellipsoid conversion. This is not a local survey or crust-thickness model.</p><div class="instrument-downloads"><a class="secondary" href="/api/relief-export" download>Original source subset ↓</a><a class="secondary" href="/api/relief" download>Source metadata ↓</a><a class="secondary" href="/assets/relief.bin" download>Display grid ↓</a><a class="secondary" href="https://doi.org/10.25921/fd45-gt74" target="_blank" rel="noreferrer">NOAA source ↗</a></div></details>';
  document.body.append(this.dialog);this.status=this.dialog.querySelector('#relief-status');
  this.regional=new RegionalRelief(earth,this.dialog);
  this.detail=this.dialog.querySelector('#global-detail');
  this.detailStatus=this.dialog.querySelector('#global-status');
  this.detail.onchange=()=>{
   if(this.detail.checked)this.dialog.querySelector('#relief-enabled').checked=true;
   this.enabled=this.dialog.querySelector('#relief-enabled').checked;
   this.sync();
  };
  this.badge=document.createElement('span');
  this.badge.id='surface-scale';
  this.badge.hidden=true;
  document.querySelector('.scene-meta').append(this.badge);
  this.prepareOcean();
  this.button.onclick=()=>{this.dialog.showModal();this.load().then(()=>{if(!this.selected)this.inspect(28,86);}).catch(e=>{this.status.textContent=e.message;});};this.dialog.querySelector('.icon-btn').onclick=()=>this.dialog.close();
  for(const id of ['relief-enabled','relief-scale','relief-seafloor','relief-colors'])this.dialog.querySelector('#'+id).onchange=()=>{this.enabled=this.dialog.querySelector('#relief-enabled').checked;this.scale=Number(this.dialog.querySelector('#relief-scale').value);this.seafloor=this.dialog.querySelector('#relief-seafloor').checked;this.colors=this.dialog.querySelector('#relief-colors').checked;this.sync();};
  this.dialog.querySelector('#relief-point-form').onsubmit=e=>{e.preventDefault();const data=new FormData(e.target);try{this.inspect(Number(data.get('lat')),Number(data.get('lon')));}catch(error){this.status.textContent=error.message;}};
  for(const button of this.dialog.querySelectorAll('[data-relief-place]'))button.onclick=async()=>{try{await this.load();const [lat,lon]=button.dataset.reliefPlace.split(',').map(Number);this.enabled=true;this.dialog.querySelector('#relief-enabled').checked=true;this.inspect(lat,lon);this.sync();this.focus(lat,lon);this.dialog.close();}catch(e){this.status.textContent=e.message;}};
 }
 prepareOcean(){
  if(!navigator.connection?.saveData)this.load().catch(err=>{this.status.textContent=err.message;});
 }
 async load(){if(this.grid)return;if(this.loading)return this.loading;this.loading=(async()=>{this.status.textContent='Loading the pinned global relief grid…';const response=await fetch('/api/relief');if(!response.ok)throw new Error('Relief source unavailable. Run node scripts/setup-relief.mjs.');const metadata=await response.json(),r=await fetch('/assets/relief.bin');if(!r.ok)throw new Error('Relief grid unavailable.');const bytes=await r.arrayBuffer(),hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(v=>v.toString(16).padStart(2,'0')).join('');if(hash!==metadata.sha256)throw new Error('Relief source checksum mismatch.');this.grid=reliefGrid(bytes,metadata);this.metadata=metadata;
  this.earth.onWatchRelief?.();
  if(Math.max(metadata.width,metadata.height)<=this.earth.renderer.capabilities.maxTextureSize){
   const pixels=terrainPixels(this.grid.values,metadata.width,metadata.height);
   const texture=new THREE.DataTexture(pixels,metadata.width,metadata.height,THREE.RGBAFormat);
   texture.wrapS=THREE.RepeatWrapping;
   texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;
   texture.generateMipmaps=true;texture.needsUpdate=true;
   this.earth.oceanDepth.value=texture;
  }
  for(const element of this.dialog.querySelectorAll('input,select,#relief-point-form button'))element.disabled=false;this.dialog.querySelector('#relief-provenance').textContent=metadata.citation+'. '+metadata.terms+' Received '+metadata.receivedAt+'. Display grid SHA-256 '+metadata.sha256+'.';this.status.textContent='';this.sync();})().finally(()=>this.loading=null);return this.loading;}
 inspect(lat,lon){const sample=this.grid.nearest(lat,lon);this.selected={requestedLat:lat,requestedLon:lon,...sample};this.dialog.querySelector('#relief-detail').innerHTML=`<h3>${sample.interpolatedM.toFixed(1)} m · 9′ interpolated relief</h3><p>Requested ${lat.toFixed(4)}°, ${lon.toFixed(4)}°. Nearest retained cell: ${sample.lat.toFixed(4)}°, ${sample.lon.toFixed(4)}°, ${sample.elevationM.toLocaleString()} m (${sample.elevationM<0?'below':'above'} EGM2008).</p><p class="muted">Grid row ${sample.row}, column ${sample.column}. Rounded display cell, not an exact surveyed height at the requested point. ${Date.parse(this.metadata.receivedAt)>this.getState().asOf?'This reference was received after the displayed observation cutoff.':''}</p><p id="regional-sample" class="muted"></p><button id="relief-explain" class="secondary">Explain with my AI</button><p id="relief-explanation" class="result-text" role="status"></p>`;this.updateRegionalSample();this.explanationSerial=(this.explanationSerial??0)+1;this.dialog.querySelector('#relief-explain').onclick=()=>this.explain();this.updateAI();}
 updateRegionalSample(){
  if(!this.selected)return;
  const {requestedLat,requestedLon}=this.selected,sample=this.regional.sample(requestedLat,requestedLon);
  const field=this.dialog.querySelector('#regional-sample');
  if(field)field.textContent=sample?`Nearest 1′ source cell · ${sample.elevationM.toLocaleString()} m at ${sample.lat.toFixed(4)}°, ${sample.lon.toFixed(4)}°. AI explains the 9′ sample above.`:'';
 }
 updateAI(){if(!this.metadata)return;const state=this.getState(),eligible=!state.future&&(state.live?Date.now():state.asOf)>=Date.parse(this.metadata.receivedAt),button=this.dialog.querySelector('#relief-explain'),output=this.dialog.querySelector('#relief-explanation');if(button&&button.disabled!==(!eligible||!!this.busy))button.disabled=!eligible||!!this.busy;if(!eligible&&output&&output.textContent!=='Explanation unavailable at this observation cutoff.')output.textContent='Explanation unavailable at this observation cutoff.';return eligible;}
 async explain(){if(!this.selected||this.busy||!this.updateAI())return;this.busy=true;this.updateAI();const token=this.explanationSerial,output=this.dialog.querySelector('#relief-explanation'),state=this.getState(),point={lat:this.selected.requestedLat,lon:this.selected.requestedLon};output.textContent='Examining the retained relief sample…';try{const answer=await this.api('chat',{message:'Explain this ETOPO relief sample. State the nearest retained cell height and interpolated height in metres with one decimal place, distinguish their coordinates and explain the datum, sampling and display-exaggeration limits.',reliefPoint:point,reliefSha:this.metadata.sha256,asOf:state.live?Date.now():state.asOf,mode:state.mode});if(token===this.explanationSerial&&this.updateAI())output.textContent=answer.model+' · '+(answer.grounded?'DETERMINISTIC EVIDENCE':'AI EXPLANATION')+'\n\n'+answer.answer;}catch(error){if(token===this.explanationSerial)output.textContent=error.message;}finally{this.busy=false;this.updateAI();}}
 focus(lat,lon){
  const e=this.earth;
  if(e.xray||e.geology?.section||e.geology?.curvedPath)e.setXray(false);
  e.focus({lat,lon},this.enabled?1.18:1.39,false,{regional:true});
 }
 async inspectEvent(event){
  await this.load();
  if(this.earth.selected?.id!==event.id)return;
  this.regional.checkbox.checked=true;
  this.regional.failed=false;
  this.enabled=true;
  this.dialog.querySelector('#relief-enabled').checked=true;
  this.sync();
  this.inspect(event.lat,event.lon);
  this.sampleEvent=event;
  this.focus(event.lat,event.lon);
  this.updateEventSample();
 }
 updateEventSample(){
  const event=this.sampleEvent;
  if(!event)return;
  const field=document.querySelector('#terrain-reading');
  if(this.earth.selected?.id!==event.id||!field||field.hidden){this.sampleEvent=null;return;}
  const sample=this.regional.sample(event.lat,event.lon);
  const message=sample?
   `Nearest 1′ ETOPO cell · ${sample.elevationM.toLocaleString()} m relative to EGM2008 at ${sample.lat.toFixed(4)}°, ${sample.lon.toFixed(4)}°. Static surface reference.`:
   this.regional.status.textContent;
  if(field.textContent!==message)field.textContent=message;
 }
 get effectiveScale(){return this.earth.xray||this.earth.geology?.section?1:this.scale;}
 liftVector(vector){if(!this.enabled||!this.grid)return vector;const radius=vector.length();if(radius<.9999)return vector;const lat=Math.asin(Math.max(-1,Math.min(1,vector.y/radius)))*deg,lon=Math.atan2(-vector.z,vector.x)*deg;
  const height=this.regional.displayedHeight(lat,lon)??this.displayHeight(lat,lon);
  return vector.multiplyScalar((radius+Math.max(0,height)/RELIEF_RADIUS_M)/radius);}
 sync(){
  const close=this.earth.camera.position.length()<2.15;
  if(close!==this.close){this.close=close;this.earth.container.parentElement.classList.toggle('close-terrain',close);}
  if(this.grid){this.regional.sync();this.updateEventSample();}
  this.updateAI();const e=this.earth;this.inspectionLight.visible=(this.enabled&&!!this.grid||!!e.geology?.section)&&!e.scientific;this.inspectionLight.position.copy(e.camera.position);const key=JSON.stringify([this.enabled&&!!this.grid,this.effectiveScale,this.seafloor,this.colors,e.mobile,this.detail.checked]);
  if(key!==this.requestKey){this.requestKey=key;this.displayKey=key;this.revision++;this.rebuild();}
  this.regional.syncMesh();
  const local=!!this.regional.patch;
  if(this.badgeKey!==this.displayKey+local){
   this.badgeKey=this.displayKey+local;
   this.badge.hidden=!this.enabled;
   this.badge.textContent=`${local?'1′ LOCAL':this.dense?'6′ GLOBAL':'9′ GLOBAL'} · RELIEF ${this.effectiveScale}×${this.effectiveScale>1?' EXAGGERATED':''}`;
   this.badge.toggleAttribute('data-scaled',this.effectiveScale>1);
   this.caption.textContent=this.caption.textContent.replace(/[69]′ GRID|1′ LOCAL/,local?'1′ LOCAL':this.dense?'6′ GRID':'9′ GRID');
  }
  this.drapeOverlays();
 }
 drapeOverlays(){
  const e=this.earth;
  const roots=[e.radialSpacing?.group,e.plates,e.grid,e.field,e.forecastGroup,e.pathGroup,e.travelGroup,e.faults?.group,e.faults?.highlight,e.instruments?.group,e.volcanoes?.group,e.volcanoActivity?.group,e.weeklyVolcanoes?.group,e.nasaVolcanoes?.group,e.cratons?.group,e.geodesy?.group,e.spatialLayer?.group];if(!e.geology?.section)roots.push(e.selectionGroup);for(const group of roots.filter(Boolean))group.traverse(part=>this.drape(part));
  for(const part of e.eventGroup.children)if(!part.userData.section&&!e.xray)this.drape(part);
  if(e.geology?.section)this.shapeCaps();
 }
 drape(part){
  // Depth measurements use the catalog datum even when terrain is exaggerated.
  if(part.userData.travelCursor||part.userData.inspectionCursor||part.userData.inspectionDepthLine||part.userData.depthProbe)return;
  if(part.isSprite){let saved=this.spritePositions.get(part);if(!saved&&!this.enabled)return;if(!saved){saved={position:part.position.clone(),revision:-1};this.spritePositions.set(part,saved);}if(saved.revision===this.revision)return;part.position.copy(saved.position);this.liftVector(part.position);saved.revision=this.revision;return;}
  const geometry=part.geometry,attribute=geometry?.attributes.position;if(!attribute||attribute.itemSize!==3)return;let saved=this.originalPositions.get(geometry);if(!saved&&!this.enabled)return;if(!saved){saved={positions:attribute.array.slice(),revision:-1};this.originalPositions.set(geometry,saved);}if(saved.revision===this.revision)return;attribute.array.set(saved.positions);if(this.enabled&&this.grid){const p=new THREE.Vector3();for(let i=0;i<attribute.count;i++){p.fromArray(saved.positions,i*3);this.liftVector(p);attribute.setXYZ(i,p.x,p.y,p.z);}}attribute.needsUpdate=true;geometry.computeBoundingSphere();saved.revision=this.revision;
 }
 displayHeight(lat,lon){
  if(!this.dense)return this.grid.heightAt(lat,lon)*this.effectiveScale;
  return patchHeight(this.dense.plan,this.geometry.attributes.position.array,lat,lon);
 }
 installGeometry(width,buffers){
  const geometry=new THREE.BufferGeometry();
  geometry.parameters={widthSegments:width,heightSegments:width/2};
  for(const [name,values] of Object.entries(buffers)){
   if(name==='indices')geometry.setIndex(new THREE.BufferAttribute(values,1));
   else geometry.setAttribute(name,new THREE.BufferAttribute(values,name==='uv'?2:3));
  }
  geometry.computeBoundingSphere();
  this.geometry=geometry;
  this.earth.surface.geometry=geometry;
 }
 requestDetail(){
  const key=this.requestKey,width=this.earth.mobile?1024:2048;
  const fail=()=>{
   this.detail.checked=false;
   this.sync();
   this.detailStatus.textContent='6′ detail unavailable. Using 9′ relief. Restore detail with node scripts/setup-regional-relief.mjs.';
  };
  this.detailStatus.textContent='Building high-detail terrain…';
  try{
   const worker=this.detailWorker??=new Worker('/global-relief-worker.js',{type:'module'});
   worker.onerror=()=>{if(worker===this.detailWorker)fail();};
   worker.onmessage=({data})=>{
    if(worker!==this.detailWorker)return;
    if(data.error){fail();return;}
    if(data.key!==this.requestKey)return;
    this.regional.resetMesh();
    this.geometry.dispose();
    this.installGeometry(width,data.buffers);
    this.dense={plan:{north:90,west:-180,spacing:360/width,segments:width,rows:width/2},
      source:{...denseGrid,source:regionalSource,sourceSha256:sourceHash,receivedAt:data.receivedAt,longitudeSegments:width,latitudeSegments:width/2}};
    this.revision++;
    this.displayKey=key+'-dense';
    this.detailStatus.textContent='6′ grid · '+(21600/width).toFixed(2)+'′ vertex spacing · '+this.geometry.attributes.position.count.toLocaleString()+' vertices. AI samples use 9′.';
    this.status.textContent=this.earth.xray||this.earth.geology?.section?'True 1× relief applies in this depth view.':'';
    this.sync();
    this.earth.needsFrame=true;
   };
   worker.postMessage({key,width,scale:this.effectiveScale,seafloor:this.seafloor,colors:this.colors});
  }catch{fail();}
 }
 rebuild(){
  this.regional.resetMesh();
  const e=this.earth,active=this.enabled&&this.grid;this.geometry?.dispose();this.geometry=null;
  this.dense=null;
  this.detailStatus.textContent='';
  if(active){
   const width=e.mobile?512:1024;
   this.installGeometry(width,globalMesh(this.grid,width,this.effectiveScale,this.seafloor,this.colors));
  }else e.surface.geometry=this.originalGeometry;
  if(active&&this.detail.checked)this.requestDetail();
  else{this.detailWorker?.terminate();this.detailWorker=null;}
  for(const material of [e.cinematicMaterial,e.scientificMaterial]){material.map=active&&this.colors?null:this.originalMaterial.map;material.vertexColors=!!active&&this.colors;material.needsUpdate=true;}e.cinematicMaterial.normalMap=active?null:this.originalMaterial.normalMap;e.cinematicMaterial.specularMap=active&&this.colors?null:this.originalMaterial.specularMap;
  // The global subsample misses high peaks. Allow for the full grid's 10 km ceiling.
  const extra=active?10000*this.effectiveScale/RELIEF_RADIUS_M:0;e.clouds.scale.setScalar(1+extra);e.atmosphere.scale.setScalar(1+extra);e.halo.scale.setScalar(1+extra);e.controls.minDistance=active?1.02+extra:1.2;
  this.caption.hidden=!active;this.caption.textContent=active?`ETOPO 2022 · ${this.effectiveScale}× RELIEF${this.effectiveScale>1?' · EXAGGERATED':''} · ${this.seafloor?'SEAFLOOR EXPOSED':'BELOW-DATUM SURFACE FLATTENED'} · 9′ GRID · STATIC REFERENCE`:'';this.button.setAttribute('aria-pressed',String(!!active));this.button.classList.toggle('active',!!active);if(this.grid)this.status.textContent=`${this.metadata.width.toLocaleString()} × ${this.metadata.height.toLocaleString()} retained cells. ${active?this.geometry.attributes.position.count.toLocaleString()+' mesh vertices.':'Relief is off.'} ${e.xray||e.geology?.section?'True 1× relief applies in this depth view.':''}`;e.workbench?.sync();
 }
 shapeCaps(){const e=this.earth;e.geology.cap.updateMatrixWorld(true);for(const face of e.geology.cap.children){const mesh=face.children.find(c=>c.geometry?.type==='RingGeometry'&&c.geometry.parameters.outerRadius===1);if(!mesh)continue;const attribute=mesh.geometry.attributes.position;let saved=this.capPositions.get(mesh.geometry);if(!saved){saved={positions:attribute.array.slice(),revision:-1};this.capPositions.set(mesh.geometry,saved);}if(saved.revision===this.revision)continue;attribute.array.set(saved.positions);if(this.enabled&&this.grid){const p=new THREE.Vector3();for(let i=0;i<attribute.count;i++){p.fromArray(saved.positions,i*3);if(p.length()<.999)continue;const local=p.clone(),world=p.applyMatrix4(mesh.matrixWorld).normalize(),h=this.displayHeight(Math.asin(world.y)*deg,Math.atan2(-world.z,world.x)*deg),r=reliefRadius(h,1,this.seafloor);local.multiplyScalar(r);attribute.setXYZ(i,local.x,local.y,local.z);}}attribute.needsUpdate=true;mesh.geometry.computeBoundingSphere();saved.revision=this.revision;}}
 evidence({globalFrame=false}={}){
  const regional=globalFrame?null:this.regional.evidence();
  const oceanShading=!!this.earth.oceanDepth.value&&!this.earth.scientific&&!(this.enabled&&this.colors);
  const terrainLighting=oceanShading?'Global ETOPO slope and ridge shading with northwest fill at night':null;
  if((regional||oceanShading)&&!this.enabled)return {provenance:this.metadata,display:{regional,oceanShading,terrainLighting,method:regional?'Regional ETOPO color detail on the globe. No displacement.':'Static land and seafloor shading. No displacement.'},referenceOnly:true};
  return this.enabled&&this.grid?{provenance:this.metadata,display:{regional,oceanShading,terrainLighting,globalDisplacement:this.dense?.source,scale:this.effectiveScale,requestedScale:this.scale,seafloorExposed:this.seafloor,elevationColors:this.colors,vertices:this.geometry.attributes.position.count+(regional?.displacement?.vertices??0),lighting:this.earth.scientific?'Unlit elevation colors or imagery':'Camera-following inspection light plus cinematic scene lighting',method:'Bilinear sampled EGM2008 heights placed radially on a mean-radius sphere; longitude wrapped; polar caps use ring means. Surface overlays lift above positive displayed relief. Earthquake depths do not change.'},selectedSample:this.selected??null,referenceOnly:true}:null;}
}
