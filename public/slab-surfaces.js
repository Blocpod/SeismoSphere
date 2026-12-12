import * as THREE from 'three';
import {slabPosition,slabTriangles,slabVolume,slabGridPoint,compareSlabDepth,slabFold,foldLimits} from './slab-surface-geometry.js';
import {openSlabVolume} from './slab-volume.js';
import {nearestSlabPoint} from './slab-distance.js';
const digest=async bytes=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(v=>v.toString(16).padStart(2,'0')).join('');
export class SlabSurfaces{
 constructor(earth,{api,getState,toast}){
  Object.assign(this,{earth,api,getState,toast});earth.slabSurfaces=this;this.enabled=false;this.showUncertainty=false;this.showSupplement=true;this.color='depth';this.opacity=.58;this.group=new THREE.Group();earth.scene.add(this.group);
  this.button=document.createElement('button');this.button.id='slab-surfaces-open';this.button.textContent='Slab surfaces';document.querySelector('.globe-toolbar').append(this.button);
  this.caption=document.createElement('div');this.caption.className='slab-surface-caption';this.caption.hidden=true;document.querySelector('#workspace').append(this.caption);
  this.envelopeCaption=document.createElement('div');this.envelopeCaption.className='geology-caption slab-envelope-caption';this.envelopeCaption.hidden=true;document.querySelector('#workspace').append(this.envelopeCaption);
  this.dialog=document.createElement('dialog');this.dialog.id='slab-surfaces-dialog';this.dialog.className='wide-dialog';this.dialog.innerHTML='<div class="dialog-heading"><div><span class="eyebrow">USGS / SLAB2</span><h2>Subducting Earth</h2><p>Published slab surfaces, source uncertainty and overturned branches.</p></div><button class="icon-btn" aria-label="Close slab surfaces">×</button></div><div class="form-grid"><label>Region<select id="slab-surface-region" disabled></select></label><label>Color by<select id="slab-surface-color"><option value="depth">Signed depth · 0–700 km</option><option value="uncertainty">PDF standard deviation · 0–50 km</option></select></label><label class="check"><input id="slab-surface-enabled" type="checkbox" disabled>Show slab surface</label><label class="check"><input id="slab-surface-supplement" type="checkbox" checked>Show overturned branches</label><label class="check"><input id="slab-surface-envelope" type="checkbox">Show depth ±1 SD volume</label><label>Surface opacity<input id="slab-surface-opacity" type="range" min="0.15" max="1" step="0.05" value="0.58"></label><button id="slab-surface-focus" class="secondary" disabled>Locate slab</button></div><p id="slab-surface-status" role="status"></p><p class="muted">Static geological model, not a directly measured boundary. Colors saturate outside the stated range; grey means missing uncertainty. Source gaps remain open. The volume spans the modeled depth ± one PDF standard deviation. Gold walls close the edges of valid cells. This range describes uncertainty in depth. It gives neither slab thickness nor a calibrated confidence interval. Overturned branches open as source points. The optional display mesh connects nearby depth rows separately from the grid. In cutaway, this surface retains its actual 3D shape while the existing earthquake profile is projected onto the section.</p><form id="slab-sample-form" class="form-grid"><label>Latitude<input name="lat" type="number" min="-90" max="90" step="any" value="-22" required></label><label>Longitude<input name="lon" type="number" min="-180" max="180" step="any" value="-174" required></label><button class="secondary" disabled>Inspect nearest grid node</button></form><section id="slab-surface-detail"></section><details><summary>Source and processing</summary><p id="slab-surface-provenance"></p><p>Source values are retained as Float32 numbers. Grid depth signs are reversed to positive down; negative signed depths remain above the reference radius. The surface joins adjacent valid source nodes; mobile views use every second grid node only where the intervening source cells are complete. PDF depth standard deviation is distinct from thickness and is not a calibrated confidence interval. No stress or earthquake probability is calculated.</p><div id="slab-surface-downloads" class="instrument-downloads"></div></details>';
  document.body.append(this.dialog);this.status=this.dialog.querySelector('#slab-surface-status');this.button.onclick=()=>{this.dialog.showModal();this.load().catch(e=>this.status.textContent=e.message);};this.dialog.querySelector('.icon-btn').onclick=()=>this.dialog.close();
  const explore=document.createElement('button');
  explore.className='secondary';explore.id='slab-volume-open';explore.disabled=true;
  explore.textContent='Explore 3D uncertainty';
  this.dialog.querySelector('#slab-surface-focus').after(explore);
  const branch=document.createElement('button');
  branch.className='secondary';branch.id='slab-fold-open';branch.hidden=true;
  branch.textContent='Explore 3D fold';
  explore.after(branch);
  branch.onclick=()=>{
   if(this.regionBusy||!this.supplement)return;
   try{openSlabVolume(this,this.foldGeometry());}
   catch(error){this.status.textContent=error.message;}
  };
  const mode=document.createElement('label');
  mode.className='check';mode.id='slab-fold-option';mode.hidden=true;
  mode.innerHTML='<input type="checkbox" id="slab-fold-surface">Interpolate fold on globe';
  this.dialog.querySelector('#slab-surface-supplement').parentElement.after(mode);
  mode.firstChild.onchange=e=>{this.interpolateFold=e.target.checked;this.sync();};
  explore.onclick=()=>{
   if(this.regionBusy)return;
   try{openSlabVolume(this);}
   catch(error){this.status.textContent=error.message;}
  };
  this.dialog.querySelector('#slab-surface-enabled').onchange=e=>{this.enabled=e.target.checked;if(this.enabled&&!earth.geology?.section)earth.setXray(true);this.sync();};this.dialog.querySelector('#slab-surface-region').onchange=e=>this.loadRegion(e.target.value).catch(error=>{e.target.value=this.region?.id??'ker';this.status.textContent=error.message;});this.dialog.querySelector('#slab-surface-color').onchange=e=>{this.color=e.target.value;this.sync();};this.dialog.querySelector('#slab-surface-supplement').onchange=e=>{this.showSupplement=e.target.checked;this.sync();};this.dialog.querySelector('#slab-surface-envelope').onchange=e=>{this.showUncertainty=e.target.checked;this.sync();};this.dialog.querySelector('#slab-surface-opacity').oninput=e=>{this.opacity=Number(e.target.value);this.group.traverse(p=>{if(p.material)p.material.opacity=this.opacity*(p.userData.opacityWeight??1);});};this.dialog.querySelector('#slab-surface-focus').onclick=()=>{this.enabled=true;this.dialog.querySelector('#slab-surface-enabled').checked=true;if(!earth.geology?.section)earth.setXray(true);this.sync();earth.focus(this.center,3.1);this.dialog.close();};
  this.dialog.querySelector('#slab-sample-form').onsubmit=e=>{e.preventDefault();const d=new FormData(e.target);this.inspect({lat:Number(d.get('lat')),lon:Number(d.get('lon'))}).catch(error=>this.status.textContent=error.message);};
 }
 async manifest(){
  if(this.metadata)return this.metadata;
  if(!this.fetching)this.fetching=(async()=>{
   const response=await fetch('/api/slab-surfaces');
   if(!response.ok)throw new Error('Slab2 surface assets are unavailable. Run the source downloader and converter.');
   const data=await response.json();
   const select=this.dialog.querySelector('#slab-surface-region');
   for(const r of data.regions)select.add(new Option(r.name,r.id));
   select.value='ker';this.metadata=data;
   return data;
  })().finally(()=>this.fetching=null);
  return this.fetching;
 }
 async load(){
  if(this.region)return;
  this.status.textContent='Loading pinned Slab2 sources…';
  await this.manifest();
  if(!this.region)await this.loadRegion('ker');
 }
 readGrid(region){
  if(this.region?.id===region.id)return this.cells;
  if(this.lastGrid?.hash===region.sha256)return this.lastGrid.data;
  const data=this.bytes(region.gridFile,region.sha256,region.bytes);
  this.lastGrid={hash:region.sha256,data};
  data.catch(()=>{if(this.lastGrid?.data===data)this.lastGrid=null;});
  return data;
 }
 linkEvent(root,event){
  const button=root.querySelector('button'),note=root.querySelector('p'),select=root.querySelector('select');
  const current=()=>root.isConnected&&!root.closest('[hidden]')&&this.getState().selectedEvent===event;

  button.onclick=async()=>{
   button.disabled=true;note.hidden=false;note.textContent='Checking regional depth grids…';
   try{
    const metadata=await this.manifest();
    if(!current())return;
    const matches=[];
    let retained;
    const candidates=metadata.regions.filter(region=>slabGridPoint(region,event)&&
      (select.hidden||select.value===region.id));
    for(const region of candidates){
     const cells=await this.readGrid(region);
     if(!current())return;
     const result=compareSlabDepth(region,cells,event);
     if(result){matches.push({region,result});retained=cells;}
    }
    if(!matches.length){
     note.textContent='No complete Slab2 grid cell at this epicenter. The regular grids omit some overturned branches.';
     return;
    }
    if(matches.length>1){
     select.replaceChildren(...matches.map(({region})=>new Option(region.name,region.id)));
     select.hidden=false;
     note.textContent='Multiple regional models cover this point. Choose a grid to compare.';
     select.focus();return;
    }
    const {region,result}=matches[0],state=this.getState(),cells=retained;
    const cutoff=state.asOf;
    const later=state.future||cutoff<Date.parse(metadata.source.receivedAt);
    note.textContent=region.name+' · Modeled depth '+result.depthKm.toFixed(1)+' km at the epicenter.'+(later?' Later geological reference.':'');
    // Keep the active globe layer intact, even when its region differs.
    openSlabVolume({earth:this.earth,region,cells,metadata,center:event,cutoffNotice:later,
     comparison:{event:{...event},result,nearest:nearestSlabPoint(region,cells,event),cutoff,mode:state.live?'live':state.mode},
     inspectNode:async point=>{
      this.dialog.showModal();
      try{
       if(this.region?.id!==region.id)await this.loadRegion(region.id);
       if(this.region?.id!==region.id)throw new Error('A different slab is still loading.');
       await this.inspect(point);
       this.dialog.querySelector('#slab-surface-detail').scrollIntoView({block:'nearest'});
      }catch(error){this.status.textContent=error.message;}
     }});
   }catch(error){if(current())note.textContent=error.message;}
   finally{button.disabled=false;}
  };
 }
 async bytes(file,sha256,size){const r=await fetch('/assets/slab-surfaces/'+file);if(!r.ok)throw new Error('Slab2 grid is unavailable.');const b=await r.arrayBuffer();if(b.byteLength!==size||await digest(b)!==sha256)throw new Error('Slab2 grid integrity mismatch.');const view=new DataView(b),values=new Float32Array(b.byteLength/4);for(let i=0;i<values.length;i++){values[i]=view.getFloat32(i*4,true);if(!Number.isFinite(values[i])&&!Number.isNaN(values[i]))throw new Error('Invalid Slab2 grid value.');}return values;}
 async loadRegion(id){if(this.regionBusy)return;const region=this.metadata.regions.find(r=>r.id===id);if(!region)throw new Error('Unknown slab region');this.regionBusy=true;this.dialog.querySelector('#slab-volume-open').disabled=true;this.dialog.querySelector('#slab-surface-region').disabled=true;this.status.textContent='Loading '+region.name+' source grids…';try{const cells=await this.readGrid(region),supplement=region.supplement?await this.bytes(region.supplement.file,region.supplement.sha256,region.supplement.bytes):null;if(cells.length!==region.width*region.height*5||supplement&&supplement.length!==region.supplement.count*9)throw new Error('Unexpected Slab2 grid dimensions');this.region=region;this.cells=cells;this.supplement=supplement;this.fold=null;this.foldNode=null;
  this.dialog.querySelector('#slab-fold-open').hidden=!supplement;
  this.dialog.querySelector('#slab-fold-option').hidden=!supplement;
  this.dialog.querySelector('#slab-surface-supplement').disabled=!supplement;
  this.depths=Float32Array.from({length:region.width*region.height},(_,i)=>cells[i*5]);this.selected=null;this.serial=(this.serial??0)+1;this.dialog.querySelector('#slab-surface-detail').replaceChildren();let lat=0,lon=0,count=0;for(let i=0;i<this.depths.length;i++)if(Number.isFinite(this.depths[i])){lat+=region.latitudeStart+Math.floor(i/region.width)*region.step;lon+=region.longitudeStart+i%region.width*region.step;count++;}this.center={lat:lat/count,lon:((lon/count+180)%360+360)%360-180};for(const el of this.dialog.querySelectorAll('#slab-surface-enabled,#slab-surface-focus,#slab-volume-open,#slab-sample-form button'))el.disabled=false;this.dialog.querySelector('#slab-surface-provenance').textContent=this.metadata.citation+'. '+this.metadata.doi+'. Received '+this.metadata.source.receivedAt+'. Region grid SHA-256 '+region.sha256+'.';const downloads=this.dialog.querySelector('#slab-surface-downloads');downloads.replaceChildren();for(const [field,label]of [['dep','Original depth XYZ'],['unc','Original uncertainty XYZ'],['dip','Original dip XYZ'],['str','Original strike XYZ'],['thk','Original thickness XYZ'],...(supplement?[['supplement','Original overturned nodes']]:[])]){const a=document.createElement('a');a.className='secondary';a.href='/api/slab-source?'+new URLSearchParams({id,field});a.download='';a.textContent=label+' ↓';downloads.append(a);}this.displayKey=null;this.sync();}finally{this.regionBusy=false;this.dialog.querySelector('#slab-volume-open').disabled=!this.region;this.dialog.querySelector('#slab-surface-region').disabled=false;this.dialog.querySelector('#slab-surface-region').value=this.region?.id??id;}}
 foldGeometry(){
  return this.fold??=slabFold(this.supplement);
 }
 inspectFold(i){
  this.serial=(this.serial??0)+1;this.selected=null;this.foldNode=i;
  const [lon,lat,depth,strike,dip,dz1,dz2,dz3,thickness]=this.supplement.slice(i*9,i*9+9);
  const title=document.createElement('h3'),p=document.createElement('p'),fields=document.createElement('p');
  const km=v=>Number.isFinite(v)?v.toFixed(2)+' km':'missing';
  title.textContent=this.region.name+' · Overturned node '+(i+1);
  p.textContent=`Source coordinates ${lat.toFixed(2)}°, ${lon.toFixed(2)}° · Depth ${km(depth)} · Strike ${strike.toFixed(2)}° · Dip ${dip.toFixed(2)}°`;
  fields.textContent=`dz1 ${km(dz1)} · dz2 ${km(dz2)} · dz3 ${km(dz3)} · Thickness ${km(thickness)}. Row numbers count data rows after the CSV header.`;
  const detail=this.dialog.querySelector('#slab-surface-detail');
  detail.replaceChildren(title,p,fields);
  detail.scrollIntoView({block:'nearest'});
 }
 addFold(scale){
  const data=this.supplement,geometry=new THREE.BufferGeometry();
  const positions=new Float32Array(data.length/3),colors=new Float32Array(positions.length);
  for(let i=0;i<data.length;i+=9){
   positions.set(slabPosition(data[i],data[i+1],data[i+2],scale),i/3);
   this.nodeColor(data[i+2],data[i+5]).toArray(colors,i/3);
  }
  geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
  const opts={vertexColors:true,transparent:true,opacity:this.opacity,depthWrite:false};
  if(this.interpolateFold){
   const fold=this.foldGeometry();
   geometry.setIndex(new THREE.BufferAttribute(fold.indices,1));
   this.foldMesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({...opts,side:THREE.DoubleSide,forceSinglePass:true}));
   this.group.add(this.foldMesh);
   if(!fold.isolated.length)return;
   const points=new THREE.BufferGeometry();
   points.setAttribute('position',geometry.attributes.position);
   points.setAttribute('color',geometry.attributes.color);
   points.setIndex(fold.isolated);
   this.group.add(new THREE.Points(points,new THREE.PointsMaterial({...opts,size:.004})));
  }else this.group.add(new THREE.Points(geometry,new THREE.PointsMaterial({...opts,size:.004})));
 }
 addUncertaintyEnvelope(scale){
  const v=slabVolume(this.region,this.cells,scale,this.earth.mobile?2:1);
  const position=new THREE.BufferAttribute(v.positions,3);
  this.volumeStats={pairedNodes:v.count,boundTriangles:v.indices.length/3,wallTriangles:v.sides.length/3};
  for(const [indices,color,weight] of [[v.indices,0x81d5ff,.25],[v.sides,0xffc574,.88]]){
   const geometry=new THREE.BufferGeometry();
   geometry.setAttribute('position',position);
   geometry.setIndex(new THREE.BufferAttribute(indices,1));
   const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide,transparent:true,opacity:this.opacity*weight,depthWrite:false,forceSinglePass:true}));
   mesh.userData.opacityWeight=weight;
   this.group.add(mesh);
  }
 }
 sync(){
  const eligible=this.metadata&&(this.getState().live?Date.now():this.getState().asOf)>=Date.parse(this.metadata.source.receivedAt)&&!this.getState().future,ai=this.dialog.querySelector('#slab-surface-explain'),output=this.dialog.querySelector('#slab-surface-explanation');if(ai&&ai.disabled!==(!eligible||!!this.aiBusy))ai.disabled=!eligible||!!this.aiBusy;if(!eligible&&output&&output.textContent!=='Explanation unavailable at this observation cutoff.')output.textContent='Explanation unavailable at this observation cutoff.';const notice=eligible?'':' · LATER REFERENCE';if(this.cutoffNotice!==notice){this.cutoffNotice=notice;this.caption.textContent=this.caption.textContent.replace(/ · LATER REFERENCE$/,'')+notice;}
  const e=this.earth,scale=e.geology?.section?1:e.depthScale,key=JSON.stringify([this.enabled,this.region?.id,scale,e.mobile,this.showSupplement,this.interpolateFold,this.color,this.showUncertainty]);this.group.visible=this.enabled&&!!this.cells;if(this.caption.hidden===this.group.visible)this.caption.hidden=!this.group.visible;const hideEnvelope=!this.group.visible||!this.showUncertainty;if(this.envelopeCaption.hidden!==hideEnvelope)this.envelopeCaption.hidden=hideEnvelope;if(key===this.displayKey)return;this.displayKey=key;this.envelopeCaption.textContent=this.region?'SLAB2 · '+this.region.name+' · depth ±1 SD · '+scale+'× depth · Gold edges mark grid limits.':'';this.dialog.querySelector('#slab-fold-surface').disabled=!this.showSupplement;
  e.clear(this.group);this.mesh=null;this.foldMesh=null;if(this.group.visible){const indices=slabTriangles(this.region.width,this.region.height,this.depths,e.mobile?2:1),nodes=[...new Set(indices)],mapping=new Int32Array(this.depths.length),positions=[],colors=[];nodes.forEach((source,i)=>{mapping[source]=i;const row=Math.floor(source/this.region.width),col=source%this.region.width;positions.push(...slabPosition(this.region.longitudeStart+col*this.region.step,this.region.latitudeStart+row*this.region.step,this.depths[source],scale));this.nodeColor(this.cells[source*5],this.cells[source*5+1]).toArray(colors,i*3);});const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.setIndex(new THREE.BufferAttribute(Uint32Array.from(indices,i=>mapping[i]),1));geometry.computeVertexNormals();const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,transparent:true,opacity:this.opacity,depthWrite:false}));mesh.userData.sourceIndices=nodes;this.mesh=mesh;this.group.add(mesh);if(this.showUncertainty)this.addUncertaintyEnvelope(scale);
   if(this.showSupplement&&this.supplement)this.addFold(scale);
   this.caption.textContent=`SLAB2 · ${this.region.name} · ${scale}× DEPTH${scale>1?' · EXAGGERATED':''} · ${this.region.step}° SOURCE GRID · ${this.color==='depth'?'DEPTH 0–700 km':'PDF STANDARD DEVIATION 0–50 km'}${this.showUncertainty?' · DEPTH ±1 SD VOLUME':''}${this.foldMesh?' · INTERPOLATED FOLD':''} · STATIC MODEL${notice}`;this.status.textContent=`${this.region.validNodes.toLocaleString()} valid grid nodes · ${(indices.length/3).toLocaleString()} display triangles · ${this.region.supplement?.count??0} supplied overturned nodes.${this.foldMesh?` ${(this.fold.indices.length/3).toLocaleString()} interpolated fold triangles.`:""} ${this.region.aboveDatumNodes?this.region.aboveDatumNodes+' source nodes have negative signed depth; retained above the reference radius.':''}`;
  }else if(this.region)this.status.textContent=this.region.name+' source loaded. Surface is off.';this.button.setAttribute('aria-pressed',String(this.group.visible));this.button.classList.toggle('active',this.group.visible);e.workbench?.sync();
 }
 nodeColor(depth,uncertainty){const v=this.color==='depth'?depth/700:uncertainty/50;return Number.isFinite(v)?new THREE.Color().setHSL(.48+Math.max(0,Math.min(1,v))*.32,.58,.57):new THREE.Color(0x88959b);}
 async inspect(point){const region=this.region,serial=this.serial=(this.serial??0)+1;const r=await fetch('/api/slab-sample?'+new URLSearchParams({id:region.id,...point}));const data=await r.json();if(!r.ok)throw new Error(data.error??'Slab sample unavailable');if(serial!==this.serial)return;this.foldNode=null;this.selected=data;const detail=this.dialog.querySelector('#slab-surface-detail');detail.replaceChildren();const title=document.createElement('h3');title.textContent=region.name+' · nearest source node';const description=document.createElement('p');description.textContent=`Requested ${point.lat}°, ${point.lon}°. Grid node ${data.sample.lat.toFixed(4)}°, ${data.sample.lon.toFixed(4)}°. ${data.sample.depthKm===null?'Masked depth: no grid surface here; supplementary branches may exist.':'Signed depth '+data.sample.depthKm.toFixed(2)+' km; '+data.depthText+'.'}`;detail.append(title,description);const p=document.createElement('p');p.textContent=Object.entries(data.sample).filter(([k])=>!['row','column','lat','lon','depthKm'].includes(k)).map(([k,v])=>`${({pdfStandardDeviationKm:'PDF standard deviation (km)',dipDegrees:'Dip (°)',strikeDegrees:'Strike (°)',thicknessKm:'Thickness (km)'})[k]}: ${v===null?'missing':v.toFixed(2)}`).join(' · ');detail.append(p);const button=document.createElement('button');button.id='slab-surface-explain';button.className='secondary';button.textContent='Explain with my AI';button.onclick=()=>this.explain();const output=document.createElement('p');output.id='slab-surface-explanation';output.className='result-text';output.setAttribute('role','status');detail.append(button,output);this.sync();}
 async explain(){if(!this.selected||this.aiBusy||this.dialog.querySelector('#slab-surface-explain').disabled)return;const token=this.serial,state=this.getState();this.aiBusy=true;const output=this.dialog.querySelector('#slab-surface-explanation');output.textContent='Examining the published slab node…';this.sync();try{const answer=await this.api('chat',{message:'Explain this published Slab2 node. Retain its signed depth, PDF standard deviation, dip, strike and thickness with units, distinguish missing values, and explain source and overturned-branch limitations.',slabRegion:this.region.id,slabPoint:this.selected.query,slabSha:this.region.sha256,asOf:state.live?Date.now():state.asOf,mode:state.mode});if(token===this.serial)output.textContent=answer.model+' · '+answer.answer;}catch(e){if(token===this.serial)output.textContent=e.message;}finally{this.aiBusy=false;this.sync();}}
 pick(raycaster){if(!this.group.visible||!this.mesh)return false;const hit=raycaster.intersectObjects(this.foldMesh?[this.mesh,this.foldMesh]:[this.mesh],false)[0];if(!hit)return false;if(!this.earth.xray){const e=this.earth,blocked=raycaster.intersectObjects([e.surface,...(e.geology?.section?[e.geology.cap]:[])],true).some(h=>h.distance<hit.distance-.00001&&(h.object!==e.surface||!e.geology?.section||!e.geology.planes.every(plane=>plane.distanceToPoint(h.point)<0)));if(blocked)return false;}const vertices=[hit.face.a,hit.face.b,hit.face.c],p=new THREE.Vector3(),vertex=vertices.sort((a,b)=>p.fromBufferAttribute(hit.object.geometry.attributes.position,a).distanceToSquared(hit.point)-p.fromBufferAttribute(hit.object.geometry.attributes.position,b).distanceToSquared(hit.point))[0];
  if(hit.object===this.foldMesh){this.dialog.showModal();this.inspectFold(vertex);return true;}
  const source=this.mesh.userData.sourceIndices[vertex],row=Math.floor(source/this.region.width),column=source%this.region.width;this.dialog.showModal();this.inspect({lat:this.region.latitudeStart+row*this.region.step,lon:((this.region.longitudeStart+column*this.region.step+180)%360+360)%360-180}).catch(e=>this.status.textContent=e.message);return true;}
 evidence(){return this.group.visible?{provenance:this.metadata,region:this.region.id,depthScale:this.earth.geology?.section?1:this.earth.depthScale,sourceSpacingDegrees:this.region.step,displayStride:this.earth.mobile?2:1,triangles:this.mesh.geometry.index.count/3,color:this.color,colorRange:this.color==='depth'?[0,700]:[0,50],opacity:this.opacity,uncertaintyEnvelope:this.showUncertainty?{definition:'source depth ± one PDF standard deviation',confidenceInterval:false,missingValues:'open gaps',supplementaryBranches:false,...this.volumeStats}:null,supplementaryNodes:this.showSupplement?(this.region.supplement?.count??0):0,fold:this.foldMesh?{interpolated:true,limits:foldLimits,triangles:this.fold.indices.length/3,isolatedNodes:this.fold.isolated.length}:null,selectedFoldRow:this.foldNode==null?null:this.foldNode+1,selected:this.selected?.sample??null,referenceOnly:true}:null;}
}
