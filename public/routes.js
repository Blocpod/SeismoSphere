import * as THREE from 'three';
import {surfaceVector,SECTION_EARTH_KM} from './section-geometry.js';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function setupRoutes({earth,api,reload,toast,canWrite}){
 const button=document.createElement('button');button.id='routes-open';button.textContent='↝ Route network';document.querySelector('.globe-toolbar').append(button);
 const dialog=document.createElement('dialog');dialog.id='routes-dialog';dialog.className='wide-dialog route-editor';dialog.innerHTML=`<div class="dialog-heading"><div><span class="eyebrow">CONFIGURED HYPOTHESES</span><h2>Route network</h2><p>Define the paths the model can follow. Geological layers are references and never create connections.</p></div><button class="icon-btn" id="routes-close" aria-label="Close route editor">×</button></div><div class="route-network-settings form-grid"><label>Saved version<select id="routes-history"></select></label><label>Maximum downstream steps<input id="routes-hops" type="number" min="1" max="12"></label><label>Source capture radius · km<input id="routes-radius" type="number" min="10" max="1400"></label></div><div class="section-actions"><select id="route-selected" aria-label="Route to edit"></select><button id="route-new" class="secondary">Add route</button><button id="route-delete" class="secondary">Remove route</button></div><form id="route-form" class="form-grid"><label>Route ID<input name="id" maxlength="40" pattern="[-A-Za-z0-9_]+" required></label><label>Name<input name="name" maxlength="120" required></label><label>Hypothesis kind<select name="kind"><option value="research-corridor">Research corridor</option><option value="plate-corridor">Entered plate corridor</option><option value="craton-edge">Entered craton edge</option></select></label><label>Direction<select name="direction"><option value="forward">First → last point</option><option value="reverse">Last → first point</option></select></label><label class="check"><input name="termination" type="checkbox"> Reflect at this termination</label><label>Outgoing route IDs<input name="next" placeholder="Separate IDs with commas"></label><label>Provenance<select name="status"><option value="illustrative">Illustrative / untraced</option><option value="source-traced">Traced from source</option></select></label><label>Original source URL<input name="sourceUrl" type="url" maxlength="1000"></label><label>Map / page / video timestamp<input name="locator" maxlength="300"></label><label>Source and interpretation notes<textarea name="notes" maxlength="2000" rows="2"></textarea></label></form><p class="muted">Ordered waypoints · latitude, longitude. Connections require matching endpoints within 1 km. Source-traced means documented geometry, not proven forecasting skill.</p><div id="route-points"></div><div class="section-actions"><button id="route-add-point" class="secondary">Add waypoint</button><button id="route-pick" class="secondary">Pick waypoint on Earth</button><button id="route-trace" class="secondary">Trace corridor on Earth</button><button id="route-preview" class="secondary">Preview network on Earth</button></div><label class="route-note">Revision note<input id="route-note" maxlength="500" placeholder="Describe what changed"></label><div class="section-actions"><button id="routes-save" class="primary">Save and use new version</button><button id="routes-export" class="secondary">Export displayed network</button><label class="secondary route-import">Import network<input id="routes-import" type="file" accept="application/json,.json"></label></div><p id="routes-status" role="status"></p>`;document.body.append(dialog);
 const $=s=>dialog.querySelector(s),form=$('#route-form'),bar=document.createElement('div');bar.className='route-preview-bar panel';bar.hidden=true;bar.innerHTML='<span></span><button class="secondary">Return to route editor</button>';document.querySelector('#workspace').append(bar);
 const group=new THREE.Group();group.name='route-editor-preview';earth?.scene.add(group);let network,baseVersion,index=0,dirty=false,previewState=null;
 function collect(){if(!network)return;network.maxHops=Number($('#routes-hops').value);network.captureKm=Number($('#routes-radius').value);const r=network.routes[index];if(!r)return;const oldId=r.id;for(const key of ['id','name','kind','direction'])r[key]=form.elements[key].value.trim();r.termination=form.elements.termination.checked;r.next=form.elements.next.value.split(',').map(s=>s.trim()).filter(Boolean);r.provenance=Object.fromEntries(['status','sourceUrl','locator','notes'].map(k=>[k,form.elements[k].value.trim()]));r.points=[...$('#route-points').children].map(row=>({lat:row.querySelector('[data-coordinate="lat"]').value===''?NaN:Number(row.querySelector('[data-coordinate="lat"]').value),lon:row.querySelector('[data-coordinate="lon"]').value===''?NaN:Number(row.querySelector('[data-coordinate="lon"]').value)}));if(oldId!==r.id)for(const other of network.routes)other.next=other.next.map(id=>id===oldId?r.id:id);}
 function render(){const r=network.routes[index];$('#routes-hops').value=network.maxHops;$('#routes-radius').value=network.captureKm;$('#route-selected').innerHTML=network.routes.map((r,i)=>`<option value="${i}">${esc(r.name)} · ${esc(r.id)}</option>`).join('');$('#route-selected').value=String(index);form.hidden=!r;for(const id of ['route-delete','route-add-point','route-pick','route-trace'])$('#'+id).disabled=!r;$('#route-points').innerHTML='';if(!r)return;for(const k of ['id','name','kind','direction'])form.elements[k].value=r[k];form.elements.termination.checked=r.termination;form.elements.next.value=r.next.join(', ');for(const k of ['status','sourceUrl','locator','notes'])form.elements[k].value=r.provenance[k]??'';$('#route-points').innerHTML=r.points.map((p,i)=>`<div class="route-point"><span>${i+1}</span><input type="number" step="any" min="-90" max="90" data-coordinate="lat" aria-label="Waypoint ${i+1} latitude" value="${Number.isFinite(p.lat)?p.lat:''}"><input type="number" step="any" min="-180" max="180" data-coordinate="lon" aria-label="Waypoint ${i+1} longitude" value="${Number.isFinite(p.lon)?p.lon:''}"><button class="icon-btn" data-remove="${i}" aria-label="Remove waypoint ${i+1}">×</button></div>`).join('');}
 async function open(){if(dirty&&network){dialog.showModal();return;}try{const r=await api('routes');network=structuredClone(r.network);baseVersion=network.version;index=0;$('#routes-history').innerHTML=r.versions.map(v=>`<option value="${esc(v.version)}">${new Date(v.createdAt).toLocaleString()} · ${v.version.slice(0,10)}</option>`).join('');$('#routes-history').value=baseVersion;$('#routes-save').disabled=!canWrite();$('#routes-status').textContent='Active version '+baseVersion.slice(0,12)+' · '+network.status;render();dialog.showModal();}catch(e){toast(e.message,true);}}
 button.onclick=open;$('#routes-close').onclick=()=>dialog.close();dialog.addEventListener('input',e=>{if(!['routes-history','route-selected','routes-import'].includes(e.target.id))dirty=true;});
 $('#route-selected').onchange=e=>{collect();index=Number(e.target.value);render();};
 $('#routes-history').onchange=async e=>{const selected=e.target.value;if(dirty&&!confirm('Replace your unsaved edits with this saved version?')){e.target.value=network.version;return;}try{network=structuredClone((await api('routes?version='+encodeURIComponent(selected))).network);index=0;dirty=true;render();$('#routes-status').textContent='Historical version loaded for review. Saving creates a new revision; existing versions stay intact.';}catch(e){$('#routes-status').textContent=e.message;}};
 $('#route-new').onclick=()=>{collect();let id='ROUTE-'+(network.routes.length+1);while(network.routes.some(r=>r.id===id))id+='N';network.routes.push({id,name:'New research route',kind:'research-corridor',direction:'forward',points:[],next:[],termination:false,provenance:{status:'illustrative',sourceUrl:'',locator:'',notes:''}});index=network.routes.length-1;dirty=true;render();};
 $('#route-delete').onclick=()=>{collect();const id=network.routes[index].id;network.routes.splice(index,1);for(const r of network.routes)r.next=r.next.filter(x=>x!==id);index=Math.max(0,index-1);dirty=true;render();};
 $('#route-add-point').onclick=()=>{collect();network.routes[index].points.push({lat:NaN,lon:NaN});dirty=true;render();};
 $('#route-points').onclick=e=>{const b=e.target.closest('[data-remove]');if(!b)return;collect();network.routes[index].points.splice(Number(b.dataset.remove),1);dirty=true;render();};
 function finish(){if(!previewState)return;bar.querySelector('.route-trace-actions')?.remove();const done=bar.querySelector('button');done.textContent='Return to route editor';done.disabled=false;done.onclick=finish;earth.onSurfacePick=null;earth.renderer.domElement.style.cursor='';earth.clear(group);earth.routeEditorEvidence=null;earth.controls.autoRotate=previewState.orbit;previewState=null;bar.hidden=true;dialog.showModal();}
 bar.querySelector('button').onclick=finish;document.addEventListener('keydown',e=>{if(e.key==='Escape'&&previewState){e.preventDefault();finish();}});
 function begin(message){if(!earth)throw new Error('The 3D globe is unavailable.');if(earth.onSurfacePick||earth.geology?.section||earth.spatialView?.active)throw new Error('Finish the active globe tool and return to surface view first.');previewState={orbit:earth.controls.autoRotate};earth.controls.autoRotate=false;dialog.close();bar.hidden=false;bar.querySelector('span').textContent=message;}
 $('#route-pick').onclick=()=>{try{collect();begin('Pick a surface location to append a waypoint. Drag to rotate. Escape returns without adding.');earth.renderer.domElement.style.cursor='crosshair';earth.onSurfacePick=p=>{network.routes[index].points.push(p);dirty=true;finish();render();};}catch(e){$('#routes-status').textContent=e.message;}};
 function drawRoute(route){
  const color=route.provenance.status==='source-traced'?0x63e9d1:0xffbb66;
  const points=route.direction==='reverse'?[...route.points].reverse():route.points;
  for(let i=1;i<points.length;i++){
   const a=new THREE.Vector3(...surfaceVector(points[i-1])),b=new THREE.Vector3(...surfaceVector(points[i]));
   const omega=a.angleTo(b);
   if(omega<1e-9||Math.PI-omega<1e-9)continue;
   const vertices=[];
   for(let k=0;k<=40;k++){
    const t=k/40;
    vertices.push(a.clone().multiplyScalar(Math.sin((1-t)*omega)).addScaledVector(b,Math.sin(t*omega)).normalize().multiplyScalar(1.018));
   }
   group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(vertices),new THREE.LineBasicMaterial({color,transparent:true,opacity:.9})));
   const length=Math.min(.06,omega*.35);
   group.add(new THREE.ArrowHelper(vertices[23].clone().sub(vertices[20]).normalize(),vertices[20],length,color,length*.4,length*.2));
  }
 }
 $('#route-trace').onclick=()=>{
  try{
   collect();
   const route=network.routes[index],points=route.points.slice(),originalLength=points.length;
   if(points.some(p=>![p.lat,p.lon].every(Number.isFinite)||Math.abs(p.lat)>90||Math.abs(p.lon)>180))throw new Error('Complete or remove unfinished waypoints before tracing.');
   begin('');earth.renderer.domElement.style.cursor='crosshair';
   const done=bar.querySelector('button'),actions=document.createElement('div');
   actions.className='section-actions route-trace-actions';
   actions.innerHTML='<button class="secondary" data-undo>Undo last pick</button><button class="secondary" data-cancel>Cancel trace</button>';
   bar.append(actions);const undo=actions.querySelector('[data-undo]'),status=bar.querySelector('span');
   status.setAttribute('role','status');
   const draw=()=>{
    earth.clear(group);
    const draft={...route,points};
    drawRoute(draft);
    if(points.length){
     const vertices=points.map(p=>new THREE.Vector3(...surfaceVector(p)).multiplyScalar(1.02));
     group.add(new THREE.Points(new THREE.BufferGeometry().setFromPoints(vertices),new THREE.PointsMaterial({size:7,sizeAttenuation:false,color:0xffffff})));
    }
    earth.routeEditorEvidence={editing:true,route:draft,baseVersion};
    undo.disabled=points.length===originalLength;
    done.disabled=points.length<2||undo.disabled;
    status.textContent=route.name+' · '+points.length+' / 100 waypoints. Tap to trace. Drag to rotate.';
   };
   done.textContent='Keep trace';
   done.onclick=()=>{route.points=points;dirty=true;finish();render();};
   undo.onclick=()=>{points.pop();draw();};actions.querySelector('[data-cancel]').onclick=finish;
   earth.onSurfacePick=p=>{
    if(points.length>=100){status.textContent='This route already has 100 waypoints.';return;}
    if(points.length){
     const previous=new THREE.Vector3(...surfaceVector(points.at(-1))),next=new THREE.Vector3(...surfaceVector(p));
     const km=previous.angleTo(next)*SECTION_EARTH_KM;
     if(km<1||km>19000){status.textContent='Choose a waypoint between 1 and 19,000 km from the previous one.';return;}
    }
    points.push(p);draw();
   };
   draw();
  }catch(error){$('#routes-status').textContent=error.message;}
 };
 $('#route-preview').onclick=async()=>{try{collect();const result=await api('routes-preview',{network});begin('DRAFT ROUTE NETWORK · entered hypotheses, not observed pressure.');earth.routeEditorEvidence=result.network;for(const r of result.network.routes){drawRoute(r);}const first=result.network.routes[index]?.points[0];if(first)earth.focus(first,3.2);}catch(e){$('#routes-status').textContent=e.message;}};
 $('#routes-save').onclick=async()=>{try{collect();if(!form.reportValidity())return;$('#routes-save').disabled=true;const result=await api('routes-save',{network,baseVersion,note:$('#route-note').value});dirty=false;network=result.network;baseVersion=network.version;dialog.close();await reload();toast('Route revision saved. New watches use this version.');}catch(e){$('#routes-status').textContent=e.message;}finally{$('#routes-save').disabled=!canWrite();}};
 $('#routes-export').onclick=()=>{collect();const url=URL.createObjectURL(new Blob([JSON.stringify(network,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='seismosphere-route-network.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 $('#routes-import').onchange=async e=>{try{const file=e.target.files[0];if(!file)return;if(file.size>1000000)throw new Error('Network file must be under 1 MB.');if(dirty&&!confirm('Replace your unsaved edits with this imported network?'))return;const result=await api('routes-preview',{network:JSON.parse(await file.text())});network=result.network;index=0;dirty=true;render();$('#routes-status').textContent='Imported draft validated. Save a revision to use it.';}catch(e){$('#routes-status').textContent=e.message;}finally{e.target.value='';}};
 return {open};
}
