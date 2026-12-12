import {fieldSample,fieldDifference,fieldSigma} from './globe.js';
import {filterWatches,watchFilterText} from './workspace-commands.js';
import {Vector3} from 'three';

const rad=Math.PI/180;
const wrap=lon=>(lon%360+360)%360;
const format=value=>value>0&&value<.0005?'<0.001':value.toFixed(3);
const styles={waves:'Standing waves',intensity:'Intensity',contours:'Contours'};
const periods=new Map([[24,'24h'],[72,'72h'],[168,'7d'],[720,'30d']]);
const signed=v=>(v<0?'−':v>0?'+':'')+format(Math.abs(v));
const utc=ms=>new Date(ms).toISOString().slice(0,16).replace('T',' ')+' UTC';

// Pacific-centered equirectangular grid. The map is sampled at pixel centers.
// Factor the dot product by latitude so the watch sum needs no per-pixel trig.
function heatMap(canvas,targets,previous=null){
 const {width:w,height:h}=canvas,ctx=canvas.getContext('2d');
 const data=ctx.createImageData(w,h),pixels=data.data;
 const all=previous?targets.concat(previous):targets;
 const horizontal=all.map(t=>Float64Array.from({length:w},(_,x)=>{
   const lon=2*Math.PI*(x+.5)/w;
   return t.x*Math.cos(lon)-t.z*Math.sin(lon);
 }));
 const row=new Float64Array(w),old=new Float64Array(w);
 for(let y=0;y<h;y++){
   const lat=Math.PI*(.5-(y+.5)/h),c=Math.cos(lat),s=Math.sin(lat);
   row.fill(0);old.fill(0);
   for(let i=0;i<all.length;i++){
     const t=all[i],dy=t.y*s-1,output=i<targets.length?row:old;
     for(let x=0;x<w;x++){
       const d=(c*horizontal[i][x]+dy)/fieldSigma;
       if(d>-20)output[x]+=t.w*Math.exp(Math.min(0,d));
     }
   }
   for(let x=0;x<w;x++){
     const value=Math.min(1,row[x]),p=(y*w+x)*4;
     if(previous){
       const change=value-Math.min(1,old[x]),amount=Math.abs(change);
       const line=Math.max(0,1-Math.min(Math.abs(amount-.25),Math.abs(amount-.5),Math.abs(amount-.75))/.026);
       pixels[p]=change>0?255:20+148*line;
       pixels[p+1]=(change>0?82:204)+93*line;
       pixels[p+2]=change>0?24+156*line:255;
       pixels[p+3]=255*Math.max(.91*line,Math.sqrt(amount)*Math.min(1,amount/.018));
       continue;
     }
     const hot=Math.min(1,Math.max(0,(value-.18)*1.8));
     pixels[p]=5+250*hot;
     pixels[p+1]=210-120*hot+135*Math.max(0,(value-.73)/.27);
     pixels[p+2]=255-211*hot;
     pixels[p+3]=245*Math.sqrt(value);
   }
 }
 ctx.putImageData(data,0,0);
}

export function setupFieldExplorer(earth,{pause,show,api,getState,replay,toast}){
 const open=document.createElement('button');
 open.id='field-inspect';open.innerHTML='◎ <span>Explore D-SPF</span>';
 document.querySelector('.globe-toolbar').append(open);
 const preview=document.createElement('button');
 preview.id='field-preview';
 preview.innerHTML='<canvas width="216" height="108" aria-hidden="true"></canvas><span>Explore D-SPF<small></small></span><b aria-hidden="true">↗</b>';
 document.querySelector('.forecast-panel .panel-description').replaceWith(preview);
 const dialog=document.createElement('dialog');
 dialog.id='field-explorer';dialog.setAttribute('aria-labelledby','field-title');
 dialog.innerHTML=`
   <header><div><small>D-SPF · EXPERIMENTAL MODEL</small><h2 id="field-title">Watch intensity</h2></div>
     <button class="icon-btn" aria-label="Close field explorer" autofocus>×</button></header>
   <div class="field-toolbar"><label>Globe style <select aria-label="Globe field style">
     <option value="waves">Standing waves</option><option value="intensity">Intensity</option><option value="contours">Contours</option>
   </select></label><span class="field-style"></span></div>
   <div class="field-periods" role="group" aria-label="Change from earlier model run">
     <button data-hours="0" aria-pressed="true">Intensity</button>
     <button data-hours="24">24h</button><button data-hours="72">72h</button>
     <button data-hours="168">7d</button><button data-hours="720">30d</button>
   </div>
   <div class="field-history-status" role="status"></div>
   <div class="field-layout">
     <section>
       <div class="field-map">
         <canvas width="960" height="480" tabindex="0" aria-label="Sample the watch field. Click, tap, or use arrow keys for one degree and Shift for ten."></canvas>
         <i aria-hidden="true"></i>
       </div>
       <div class="field-legend"><span>0</span><i></i><span>1</span><span>Unitless · capped at 1</span></div>
       <div class="field-shifts" hidden><button data-shift="1">Largest rise</button><button data-shift="-1">Largest fall</button></div>
       <form><label>Latitude<input type="number" aria-label="Latitude" required min="-90" max="90" step="any"></label>
        <label>Longitude<input type="number" aria-label="Longitude" required min="-180" max="180" step="any"></label>
        <button class="secondary">Sample</button></form>
       <div class="field-actions"><button class="secondary" data-center>Camera center</button><button class="primary" data-show>Show on Earth ↗</button></div>
     </section>
     <section class="field-readings">
       <div class="field-total" role="status"></div>
       <div class="field-pair" hidden></div>
       <button class="secondary" data-earlier hidden>Open earlier replay ↗</button>
       <h3>Contributing drafts</h3>
       <div class="field-contributors"></div>
     </section>
   </div>
   <footer><div class="field-date"></div>
   <p>This score is a model hypothesis. It has no pressure units and gives no earthquake probability.</p>
   <details><summary>How the field is calculated</summary>
   <p>Choose an interval to subtract the earlier capped intensity from the current one at every location. Both runs use the same engine settings and watch filter. A rise or fall can reflect changes in catalog coverage, route revisions or draft ranking. It does not demonstrate physical transfer or release. Largest shifts compare the draft centers from both runs. The light on the contours is decorative. Scientific mode holds it still.</p>
   <p>Each current draft contributes its match score divided by 100, multiplied by exp((cos θ − 1) / 0.004). θ is the angle between the sample and the draft center. The map shows the sum capped at one. Frozen overlays and tracked results do not add weight.</p>
   <p>The map is centered on the Pacific. Tap a location or use the arrow keys. The globe's standing waves vary brightness every six seconds at fixed intensity bands. They illustrate the field and encode no measured motion or arrival time.</p></details></footer>`;
 document.body.append(dialog);
 const find=s=>dialog.querySelector(s),canvas=find('canvas'),map=find('.field-map'),marker=find('.field-map i');
 const select=find('select'),[latitude,longitude]=dialog.querySelectorAll('input');
 const contributions=find('.field-contributors'),sample=find('.field-total');
 map.classList.add('has-base');preview.classList.add('has-base');
 let point,targets=[],drafts=[],signature,pinned,previous=null,context,request=0;
 const status=find('.field-history-status'),pair=find('.field-pair'),earlier=find('[data-earlier]');
 const buttons=[...dialog.querySelectorAll('[data-hours]')],legend=find('.field-legend');
 const contextKey=()=>{const s=getState();return JSON.stringify([s.analysis?.analysisId,s.live,s.future,s.mode,s.watchFilter]);};
 let interval=0;
 const pin=document.createElement('div');
 pin.className='field-pin';pin.hidden=true;
 pin.innerHTML='<i></i><button aria-label="Reopen sampled field"></button><button aria-label="Dismiss field sample">×</button>';
 earth.container.append(pin);
 const anchor=new Vector3(),projected=new Vector3();
 const value=pin.querySelector('button');
 function pinValue(){
   if(!pinned)return;
   const score=previous?'Δ '+signed(fieldDifference(targets,previous,pinned).change):format(fieldSample(targets,pinned).intensity);
   value.textContent=previous?periods.get(earth.fieldReference.hours)+' '+score:'D-SPF '+score;
   value.setAttribute('aria-label','Reopen sampled field, '+score);
 }
 function dismiss(){
   pinned=null;pin.hidden=true;
 }
 pin.lastElementChild.onclick=()=>{dismiss();if(interval)compare(0);};
 earth.updateFieldPin=()=>{
   if(!pinned)return;
   if(!earth.field.visible||earth.selected||earth.watchInspection||earth.resolvedWatch||earth.onSurfacePick||earth.spatialView?.active){
     dismiss();return;
   }
   const {camera,renderWidth:w,renderHeight:h,labelBounds:b}=earth;
   projected.copy(anchor).project(camera);
   const x=(1+projected.x)*w/2,y=(1-projected.y)*h/2;
   const visible=b&&anchor.dot(camera.position)>1.03&&x>b.left+72&&x<b.right-72&&y>b.top+66&&y<b.bottom-15;
   if(pin.hidden===!!visible)pin.hidden=!visible;
   if(visible){
     const transform='translate('+Math.round(x)+'px,'+Math.round(y)+'px)';
     if(pin.style.transform!==transform)pin.style.transform=transform;
   }
 };
 const center=()=>{
   const v=earth.camera.position.clone().normalize();
   return {lat:Math.asin(v.y)/rad,lon:Math.atan2(-v.z,v.x)/rad};
 };
 function probe(p,keepInputs=false){
   point={lat:p.lat,lon:p.lon};
   if(!keepInputs){
     latitude.value=Number(p.lat.toFixed(5));longitude.value=Number(p.lon.toFixed(5));
   }
   marker.style.left=wrap(p.lon)/3.6+'%';marker.style.top=(90-p.lat)/1.8+'%';
   const delta=previous&&fieldDifference(targets,previous,p);
   const {intensity,sum,contributions:rows}=delta?.after??fieldSample(targets,p);
   const score=document.createElement('strong');
   score.textContent=delta?signed(delta.change):format(intensity);
   sample.replaceChildren(score,delta?'Δ intensity':'Intensity · sum '+format(sum));
   pair.hidden=earlier.hidden=!delta;
   pair.replaceChildren();
   if(delta){
     score.style.color=delta.change<0?'#61dcff':delta.change>0?'#ffac76':'';
     pair.append('Earlier '+format(delta.before.intensity)+' → Current '+format(intensity));
     for(const row of delta.before.contributions){
       if(row.value<.0005)break;
       const line=document.createElement('div');
       line.textContent=earth.fieldReference.drafts[row.index].region+' · '+format(row.value);
       pair.append(line);
     }
   }
   find('.field-readings h3').textContent=delta?'Current contributors':'Contributing drafts';
   contributions.replaceChildren();
   for(const row of rows){
     if(row.value<.0005)break;
     const f=drafts[row.index],button=document.createElement('button');
     button.innerHTML='<strong></strong><b></b><small></small><i></i>';
     button.querySelector('strong').textContent=f.region;
     button.querySelector('b').textContent=format(row.value);
     button.querySelector('small').textContent=Math.round(row.distanceKm)+' km to center · '+f.modelMatch+'/100 match';
     button.querySelector('i').style.width=(100*row.value/sum)+'%';
     button.onclick=()=>{
       const current=earth.fieldDrafts[row.index];
       if(current!==f)return;
       dismiss();dialog.close();
       earth.onSelectForecast(f);
     };
     contributions.append(button);
     for(const source of f.sourceEvents??[]){
       const geometry=earth.sourcePulse.available(f,source);
       if(!geometry)continue;
       const pulse=document.createElement('button');
       pulse.className='field-source';
       pulse.innerHTML='<span></span><b>3D pulse ↗</b><small></small>';
       pulse.querySelector('span').textContent=source.place;
       pulse.querySelector('small').textContent='M'+source.mag.toFixed(1)+' · '+source.depth.toFixed(1)+' km deep · '+geometry.distanceKm.toFixed(1)+' km chord';
       pulse.onclick=()=>{
         if(!earth.sourcePulse.available(f,source)){refresh();return;}
         dismiss();dialog.close();earth.sourcePulse.open(f,source);
       };
       contributions.append(pulse);
     }
   }
   const note=document.createElement('p');
   note.textContent=!targets.length?'No drafts match this time and filter.':!contributions.childElementCount?
     'No draft contributes 0.0005 or more here. Tap a bright area to inspect it.':
     'Select a draft for evidence. A 3D pulse illustrates the straight distance from a cited earthquake to its target. Contributions below 0.0005 count toward the sum.';
   contributions.append(note);contributions.scrollTop=0;
 }
 function draw(repaint=true,keepInputs=false){
   if(!dialog.open)return;
   const {watchDisplayTime}=earth;
   find('.field-date').textContent=drafts.length+' drafts · '+(Number.isFinite(watchDisplayTime)?new Date(watchDisplayTime).toISOString().slice(0,19).replace('T',' ')+' UTC':'Time unavailable');
   if(repaint)heatMap(canvas,targets,previous);
   probe(point??drafts[0]?.center??center(),keepInputs);
 }
 async function compare(hours,renew=false){
   const id=++request;
   interval=hours;
   if(earth.fieldReference)earth.compareField(null);
   if(!renew)refresh();
   if(!hours)return;
   const {analysis,watchFilter}=getState();
   const query=new URLSearchParams({analysisId:analysis.analysisId,hours});
   status.textContent='Rebuilding the '+periods.get(hours)+' comparison…';
   try{
     const {candidates,...frame}=await api('field-history?'+query);
     if(id!==request||contextKey()!==context)return;
     if(frame.analysisId!==analysis.analysisId||frame.hours!==hours)throw Error('This comparison expired. Try again.');
     earth.compareField({...frame,drafts:filterWatches(candidates,watchFilter),filter:watchFilterText(watchFilter)});
     if(!renew&&!earth.field.visible&&!toggle.disabled)toggle.click();
     refresh();
   }catch(error){
     if(id===request){
       interval=0;status.textContent=error.message;
       if(!dialog.open)toast(error.message,true);
     }
   }
 }
 for(const button of buttons)button.onclick=()=>compare(Number(button.dataset.hours));
 earlier.onclick=async()=>{
   const frame=earth.fieldReference,location=point;
   dismiss();dialog.close();compare(0);
   try{
     await replay(frame.asOf,frame.mode,location);
     if(earth.watchDisplayTime===frame.asOf)pinAt(location);
   }catch(error){toast(error.message);}
 };
 function historyControls(frame){
   const available=getState().analysis?.analysisId&&!getState().future;
   for(const button of buttons){
     button.disabled=!available&&button.dataset.hours!=='0';
     button.setAttribute('aria-pressed',Number(button.dataset.hours)===(frame?.hours??0));
   }
   find('#field-title').textContent=frame?'Change in watch intensity':'Watch intensity';
   find('.field-shifts').hidden=!frame;
   legend.classList.toggle('difference',!!frame);
   legend.firstElementChild.textContent=frame?'−1':'0';
   legend.lastElementChild.textContent=frame?'Cyan ↓ · Orange ↑':'Unitless · capped at 1';
   if(!frame){
     status.textContent=available?'Compare with an earlier run':'Return to live Earth or replay to compare runs.';
     return;
   }
   status.textContent=utc(frame.asOf)+' → '+utc(frame.referenceTime)+' · '+frame.provider+' · '+
     (frame.mode==='strict'?'As observed':'Revised catalog')+' · '+frame.filter+' · '+frame.drafts.length+' earlier drafts';
   if(!frame.covered){
     const warning=document.createElement('div');
     warning.textContent='Earlier coverage incomplete. Changes may reflect missing observations.';
     status.append(warning);
   }
   const shifts=[...drafts,...frame.drafts].map(({center})=>({center,delta:fieldDifference(targets,previous,center).change}));
   for(const button of dialog.querySelectorAll('[data-shift]')){
     const sign=Number(button.dataset.shift);
     const best=shifts.sort((a,b)=>sign*(b.delta-a.delta))[0];
     button.disabled=!best||best.delta*sign<.0005;
     button.textContent=(sign>0?'Largest rise':'Largest fall')+(button.disabled?'':' '+signed(best.delta));
     button.onclick=()=>probe(best.center);
   }
 }
 function refresh(){
   const keyNow=contextKey();
   let renew=false;
   if(context!==keyNow){
     context=keyNow;request++;
     renew=interval&&getState().live&&!getState().future&&(dialog.open||earth.field.visible);
     if(!renew)interval=0;
     if(earth.fieldReference)earth.compareField(null);
   }
   drafts=earth.fieldDrafts;
   const {targets:uniform,targetCount,previousTargets,previousCount}=earth.field.material.uniforms;
   targets=uniform.value.slice(0,targetCount.value);
   previous=earth.fieldReference?previousTargets.value.slice(0,previousCount.value):null;
   historyControls(earth.fieldReference);
   const key=JSON.stringify([targets,previous]);
   const changed=signature!==key;
   if(changed){
     signature=key;
     heatMap(preview.querySelector('canvas'),targets,previous);
   }
   preview.querySelector('small').textContent=previous?periods.get(earth.fieldReference.hours)+' change · ↓ cyan ↑ orange':targets.length+(targets.length===1?' draft':' drafts')+' · model field';
   pinValue();draw(changed,true);
   if(renew)void compare(interval,true);
 }
 function sync(){
   const mode=earth.activeFieldMode();
   select.value=mode==='change'?'contours':mode;
   select.disabled=earth.scientific||mode==='change';
   select.querySelector('[value=waves]').disabled=earth.reduced;
   find('.field-style').textContent=mode==='change'?'Change · fixed levels':earth.scientific?'Scientific · fixed contours':earth.reduced?'Reduced motion · static field':
     mode==='waves'?'Illustrative brightness cycle':'Static display';
   const caption=document.querySelector('.field-caption');
   const text=mode==='change'?'D-SPF · '+periods.get(earth.fieldReference.hours)+' change · ↓ cyan ↑ orange':'D-SPF · '+styles[mode]+' · Unitless model field';
   if(caption.textContent!==text)caption.replaceChildren(document.createElement('i'),text);
 }
 function inspect(start){
   if(open.disabled)return;
   pause();point=start;dialog.showModal();dialog.scrollTop=0;sync();draw();
 }
 open.onclick=preview.onclick=()=>inspect(null);
 value.onclick=()=>inspect(pinned);
 find('header button').onclick=()=>dialog.close();
 select.onchange=()=>{
   earth.fieldMode=select.value;earth.syncField();
   if(!earth.field.visible&&!toggle.disabled)toggle.click();
   try{localStorage.setItem('seismosphere-field-style',select.value);}catch{}
 };
 find('form').onsubmit=e=>{e.preventDefault();probe({lat:latitude.valueAsNumber,lon:longitude.valueAsNumber});};
 find('[data-center]').onclick=()=>probe(center());
 find('[data-show]').onclick=()=>{
   if(!find('form').reportValidity())return;
   if(+latitude.value!==+point.lat.toFixed(5)||+longitude.value!==+point.lon.toFixed(5))
     probe({lat:latitude.valueAsNumber,lon:longitude.valueAsNumber});
   dialog.close();show(point);pinAt(point);
 };
 function pinAt(point){
   pinned=point;
   const lat=point.lat*rad,lon=point.lon*rad;
   anchor.set(Math.cos(lat)*Math.cos(lon),Math.sin(lat),-Math.cos(lat)*Math.sin(lon)).multiplyScalar(1.011);
   pinValue();earth.needsFrame=true;
 }
 canvas.onclick=e=>{
   const r=canvas.getBoundingClientRect();
   probe({lon:wrap(360*(e.clientX-r.left)/r.width+180)-180,lat:Math.max(-90,Math.min(90,90-180*(e.clientY-r.top)/r.height))});
 };
 canvas.onkeydown=e=>{
   const step=e.shiftKey?10:1;
   const dx=Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft'),dy=Number(e.key==='ArrowUp')-Number(e.key==='ArrowDown');
   if(dx||dy){e.preventDefault();probe({lat:Math.max(-90,Math.min(90,point.lat+dy*step)),lon:wrap(point.lon+dx*step+180)-180});}
 };
 earth.onFieldDrafts=refresh;earth.onFieldStyle=sync;
 const toggle=document.querySelector('#field-toggle');
 toggle.addEventListener('click',()=>{if(!earth.field.visible&&interval)compare(0);});
 const availability=()=>{open.disabled=preview.disabled=toggle.disabled;};
 new MutationObserver(availability).observe(toggle,{attributes:true,attributeFilter:['disabled']});
 try{
   const saved=localStorage.getItem('seismosphere-field-style');
   if(Object.hasOwn(styles,saved))earth.fieldMode=saved;
 }catch{}
 availability();refresh();earth.syncField();
}
