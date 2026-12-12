import {presetReceiver} from './ray-geometry.js';
import {createRayScene} from './ray-scene.js';

const clock=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
const km=x=>Math.round(x).toLocaleString()+' km';
const point=p=>p.lat.toFixed(3)+'°, '+p.lon.toFixed(3)+'°';

export function openRays({event,api,earth,asOf,mode,record=null}){
 const d=document.createElement('dialog');
 d.id='ray-lab';d.setAttribute('aria-labelledby','ray-title');
 d.innerHTML=`
  <header><div><span class="eyebrow">SEISMIC RAYS · 1× DEPTH</span><h2 id="ray-title"></h2></div>
    <button aria-label="Close ray section" class="icon-btn">×</button></header>
  <button type="button" class="ray-edit" hidden aria-expanded="false" aria-controls="ray-query">Change receiver or model</button>
  <form id="ray-query">
    <label>Reference model<select name="model"><option>iasp91</option><option>ak135</option></select></label>
    <label>Receiver<select name="preset"><option value="70">70° · mantle</option><option value="147" selected>147° · core</option><option value="25">25° · regional</option><option value="custom">Coordinates</option></select></label>
    <label>Latitude<input type="number" step="any" name="lat" min="-90" max="90" required></label>
    <label>Longitude<input type="number" step="any" name="lon" min="-180" max="180" required></label>
    <button class="primary">Trace rays</button>
  </form>
  <div role="status"></div>
  <div class="ray-grid" hidden>
    <div class="ray-stage">
      <div class="ray-view"></div>
      <span class="ray-readout"></span>
      <button class="ray-home" aria-label="Reset 3D view">Reset view</button>
      <div class="ray-time"><button type="button">Play</button>
        <input type="range" min="0" step="0.01" aria-label="Seconds after earthquake origin">
        <output></output>
        <select aria-label="Playback speed"><option>10×</option><option>30×</option><option selected>90×</option><option>180×</option></select>
      </div>
    </div>
    <aside>
      <div class="ray-legend"><span>Source P</span><span>Source S</span></div>
      <label>Modeled arrivals<select aria-label="Modeled arrivals" id="ray-phases"></select></label>
      <label class="ray-solo"><input type="checkbox"> Isolate this branch</label>
      <strong class="ray-depth"></strong>
      <div class="ray-stat"></div>
      <p class="ray-info"></p>
      <button class="secondary full ray-jump">Jump to arrival</button>
      <button class="secondary full ray-save">Export ray samples ↓</button>
    </aside>
  </div>
  <details><summary>Model, source and limitations</summary>
   <p>These paths are theoretical solutions in a spherical 1D Earth. Colors identify the phase family at the source. A ray can convert between wave types. The moving marker follows calculated travel time. The shading is illustrative. The receiver is at zero depth.</p>
   <p>Times are relative to the catalog origin. This calculation cannot establish a detection or a link to a recording. Local crust, station elevation and topography are omitted.</p>
   <p class="ray-meta"></p>
  </details>`;
 document.body.append(d);
 const find=s=>d.querySelector(s),form=find('form'),fields=form.elements;
 const status=find('[role=status]'),panel=find('.ray-grid'),view=find('.ray-view');
 const slider=find('[type=range]'),speed=find('.ray-time select'),play=find('.ray-time button');
 const branch=find('#ray-phases'),solo=find('[type=checkbox]'),depth=find('.ray-depth');
 let scene,answer,frame,playing=false,last=0,version=0;
 find('h2').textContent='M'+event.mag.toFixed(1)+' · '+event.place;
 find('header button').onclick=()=>d.close();
 function stop(){
   playing=false;play.textContent='Play';cancelAnimationFrame(frame);
 }
 function clear(){
   stop();scene?.dispose();scene=null;answer=null;
   panel.hidden=true;find('.ray-meta').textContent='';
 }
 document.addEventListener('visibilitychange',stop);
 d.addEventListener('close',()=>{
   document.removeEventListener('visibilitychange',stop);
   version++;clear();d.remove();earth.raySectionOpen=false;earth.needsFrame=true;
 });
 function update(){
   if(!scene)return;
   const time=slider.valueAsNumber,index=+branch.value,a=answer.arrivals[index];
   const sample=scene.update(time,index,solo.checked);
   const elapsed=clock(time);
   find('output').textContent=elapsed;
   slider.setAttribute('aria-valuetext',elapsed+' after origin');
   const arrived=time>=a.timeSeconds;
   depth.textContent=arrived?'At receiver':km(sample[2])+' deep';
   const layer=sample[2]>answer.innerCoreKm?'Inner core':sample[2]>answer.coreKm?'Outer core':sample[2]>answer.mohoKm?'Mantle':'Crust';
   find('.ray-readout').textContent=a.phase+'  ·  '+(arrived?'At receiver':layer+'  ·  '+km(sample[2]));
   find('.ray-stat').textContent=time>=a.timeSeconds?'Arrived after '+a.timeSeconds.toFixed(1)+' s':
     (sample[1]*180/Math.PI).toFixed(1)+'° along ray · '+clock(a.timeSeconds-time)+' remaining';
 }
 function choose(){
   const a=answer.arrivals[+branch.value],max=Math.max(...a.samples.map(p=>p[2]));
   const utc=new Date(event.time+1000*a.timeSeconds).toISOString();
   find('.ray-info').textContent='Deepest point · '+km(max)+'\nTakeoff · '+a.takeoffDegrees.toFixed(1)+'°\nModeled arrival · '+utc.slice(0,10)+' '+utc.slice(11,23)+' UTC';
   update();
 }
 function tick(now){
   if(!playing)return;
   const delta=now-last;last=now;
   slider.valueAsNumber=Math.min(+slider.max,slider.valueAsNumber+delta*.001*parseInt(speed.value));
   update();
   if(slider.valueAsNumber>=+slider.max-.005)stop();else frame=requestAnimationFrame(tick);
 }
 play.onclick=()=>{
   if(playing){stop();return;}
   if(slider.valueAsNumber>=+slider.max-.005)slider.value=0;
   play.textContent='Pause';playing=true;last=performance.now();frame=requestAnimationFrame(tick);
 };
 find('.ray-jump').onclick=()=>{stop();slider.value=Math.ceil(answer.arrivals[+branch.value].timeSeconds*100)/100;update();};
 find('.ray-home').onclick=()=>scene.reset();
 find('.ray-save').onclick=()=>{
   const a=document.createElement('a');
   a.href=URL.createObjectURL(new Blob([JSON.stringify(answer)],{type:'application/json'}));
   a.download='seismosphere-rays-'+answer.model+'.json';a.click();
   setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 };
 slider.oninput=()=>{stop();update();};branch.onchange=choose;solo.onchange=update;
 function preset(){
   if(fields.preset.value==='custom'){fields.lat.focus();return;}
   const p=presetReceiver(event,+fields.preset.value);
   for(const key of ['lat','lon'])fields[key].value=p[key].toFixed(5);
 }
 const edit=find('.ray-edit');
 edit.onclick=()=>{
   form.hidden=!form.hidden;
   edit.setAttribute('aria-expanded',String(!form.hidden));
   edit.textContent=form.hidden?'Change receiver or model':'Hide receiver controls';
 };
 form.hidden=!!record;
 if(!record)preset();
 fields.preset.onchange=preset;
 fields.lat.oninput=fields.lon.oninput=()=>{fields.preset.value='custom';};
 form.oninput=()=>{clear();status.textContent='Trace rays to apply this receiver and model.';};
 form.onsubmit=async e=>{
   e?.preventDefault();clear();
   const ticket=++version;
   const query=record?{recordId:record.id}:{eventId:event.id,time:event.time,lat:event.lat,lon:event.lon,depth:event.depth,
     model:fields.model.value,receiver:{lat:fields.lat.valueAsNumber,lon:fields.lon.valueAsNumber}};
   for(const field of fields)field.disabled=true;
   status.textContent='Computing seismic paths locally…';
   try{
     const data=await api('seismic-rays',{...query,asOf,mode});
     if(ticket!==version||!d.open)return;
     const target=record?record.station.network+'.'+record.station.station:'Virtual receiver';
     status.textContent=data.model+' · '+data.distanceDegrees.toFixed(2)+'° · '+target+' · '+point(data.receiver);
     find('.ray-meta').textContent='Source '+event.id+' · '+point(event)+' · '+event.depth+' km · '+new Date(event.time).toISOString()+
       '\nObsPy '+data.implementation.obspy+' · '+data.model+' · model SHA-256 '+data.implementation.modelSha256+
       '\nCore boundary '+km(data.coreKm)+' · inner core '+km(data.innerCoreKm)+'\nRequested phases · '+data.phases.join(', ')+
       (record?'\nRecomputed from saved phase comparison '+record.id:'')+
       (data.warnings.length?'\n'+data.warnings.join('\n'):'');
     if(!data.arrivals.length){status.textContent+=' · No modeled arrivals for this phase set.';return;}
     answer=data;panel.hidden=false;
     if(!record&&matchMedia('(max-width:760px)').matches){
       edit.hidden=false;
       if(!form.hidden)edit.click();
       d.scrollTop=0;
     }
     const seen=new Map();
     branch.replaceChildren(...data.arrivals.map((a,i)=>{
       const count=(seen.get(a.phase)??0)+1;seen.set(a.phase,count);
       return new Option(a.phase+(count>1?' ('+count+')':'')+' · '+a.timeSeconds.toFixed(1)+' s',i);
     }));
     branch.value=String(Math.max(0,data.arrivals.findIndex(a=>a.phase==='PKIKP')));
     slider.max=Math.ceil(Math.max(...data.arrivals.map(a=>a.timeSeconds)));
     slider.value=0;solo.checked=false;
     scene=createRayScene(view,data);choose();
   }catch(error){
     if(ticket===version){clear();status.textContent=error.message;}
   }finally{if(ticket===version)for(const field of fields)field.disabled=false;}
 };
 d.showModal();earth.raySectionOpen=true;form.onsubmit();
}
