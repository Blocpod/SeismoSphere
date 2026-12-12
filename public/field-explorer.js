import {fieldSample,fieldSigma} from './globe.js';
import {Vector3} from 'three';

const rad=Math.PI/180;
const wrap=lon=>(lon%360+360)%360;
const format=value=>value>0&&value<.0005?'<0.001':value.toFixed(3);
const styles={waves:'Standing waves',intensity:'Intensity',contours:'Contours'};

// Pacific-centered equirectangular grid. The map is sampled at pixel centers.
// Factor the dot product by latitude so the watch sum needs no per-pixel trig.
function heatMap(canvas,targets){
 const {width:w,height:h}=canvas,ctx=canvas.getContext('2d');
 const data=ctx.createImageData(w,h),pixels=data.data;
 const horizontal=targets.map(t=>Float64Array.from({length:w},(_,x)=>{
   const lon=2*Math.PI*(x+.5)/w;
   return t.x*Math.cos(lon)-t.z*Math.sin(lon);
 }));
 const row=new Float64Array(w);
 for(let y=0;y<h;y++){
   const lat=Math.PI*(.5-(y+.5)/h),c=Math.cos(lat),s=Math.sin(lat);
   row.fill(0);
   for(let i=0;i<targets.length;i++){
     const t=targets[i],dy=t.y*s-1;
     for(let x=0;x<w;x++){
       const d=(c*horizontal[i][x]+dy)/fieldSigma;
       if(d>-20)row[x]+=t.w*Math.exp(Math.min(0,d));
     }
   }
   for(let x=0;x<w;x++){
     const value=Math.min(1,row[x]),p=(y*w+x)*4;
     const hot=Math.min(1,Math.max(0,(value-.18)*1.8));
     pixels[p]=5+250*hot;
     pixels[p+1]=210-120*hot+135*Math.max(0,(value-.73)/.27);
     pixels[p+2]=255-211*hot;
     pixels[p+3]=245*Math.sqrt(value);
   }
 }
 ctx.putImageData(data,0,0);
}

export function setupFieldExplorer(earth,{pause,show}){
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
   <div class="field-layout">
     <section>
       <div class="field-map">
         <canvas width="960" height="480" tabindex="0" aria-label="Sample the watch field. Click, tap, or use arrow keys for one degree and Shift for ten."></canvas>
         <i aria-hidden="true"></i>
       </div>
       <div class="field-legend"><span>0</span><i></i><span>1</span><span>Unitless · capped at 1</span></div>
       <form><label>Latitude<input type="number" aria-label="Latitude" required min="-90" max="90" step="any"></label>
        <label>Longitude<input type="number" aria-label="Longitude" required min="-180" max="180" step="any"></label>
        <button class="secondary">Sample</button></form>
       <div class="field-actions"><button class="secondary" data-center>Camera center</button><button class="primary" data-show>Show on Earth ↗</button></div>
     </section>
     <section class="field-readings">
       <div class="field-total" role="status"></div>
       <h3>Contributing drafts</h3>
       <div class="field-contributors"></div>
     </section>
   </div>
   <footer><div class="field-date"></div>
   <p>This score is a model hypothesis. It has no pressure units and gives no earthquake probability.</p>
   <details><summary>How the field is calculated</summary>
   <p>Each current draft contributes its match score divided by 100, multiplied by exp((cos θ − 1) / 0.004). θ is the angle between the sample and the draft center. The map shows the sum capped at one. Frozen overlays and tracked results do not add weight.</p>
   <p>The map is centered on the Pacific. Tap a location or use the arrow keys. The globe's standing waves vary brightness every six seconds at fixed intensity bands. They illustrate the field and encode no measured motion or arrival time.</p></details></footer>`;
 document.body.append(dialog);
 const find=s=>dialog.querySelector(s),canvas=find('canvas'),map=find('.field-map'),marker=find('.field-map i');
 const select=find('select'),[latitude,longitude]=dialog.querySelectorAll('input');
 const contributions=find('.field-contributors'),sample=find('.field-total');
 map.classList.add('has-base');preview.classList.add('has-base');
 let point,targets=[],drafts=[],signature,pinned;
 const pin=document.createElement('div');
 pin.className='field-pin';pin.hidden=true;
 pin.innerHTML='<i></i><button aria-label="Reopen sampled field"></button><button aria-label="Dismiss field sample">×</button>';
 earth.container.append(pin);
 const anchor=new Vector3(),projected=new Vector3();
 const value=pin.querySelector('button');
 function pinValue(){
   if(!pinned)return;
   const score=format(fieldSample(targets,pinned).intensity);
   value.textContent='D-SPF '+score;
   value.setAttribute('aria-label','Reopen sampled field, intensity '+score);
 }
 function dismiss(){
   pinned=null;pin.hidden=true;
 }
 pin.lastElementChild.onclick=dismiss;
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
   const {intensity,sum,contributions:rows}=fieldSample(targets,p);
   const score=document.createElement('strong');
   score.textContent=format(intensity);
   sample.replaceChildren(score,'Intensity · sum '+format(sum));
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
   if(repaint)heatMap(canvas,targets);
   probe(point??drafts[0]?.center??center(),keepInputs);
 }
 function refresh(){
   drafts=earth.fieldDrafts;
   const {targets:uniform,targetCount}=earth.field.material.uniforms;
   targets=uniform.value.slice(0,targetCount.value);
   const key=JSON.stringify(targets);
   const changed=signature!==key;
   if(changed){
     signature=key;
     heatMap(preview.querySelector('canvas'),targets);
   }
   preview.querySelector('small').textContent=targets.length+(targets.length===1?' draft':' drafts')+' · model field';
   pinValue();draw(changed,true);
 }
 function sync(){
   const mode=earth.activeFieldMode();
   select.value=mode;
   select.disabled=earth.scientific;
   select.querySelector('[value=waves]').disabled=earth.reduced;
   find('.field-style').textContent=earth.scientific?'Scientific · fixed contours':earth.reduced?'Reduced motion · static field':
     mode==='waves'?'Illustrative brightness cycle':'Static display';
   const caption=document.querySelector('.field-caption');
   const text='D-SPF · '+styles[mode]+' · Unitless model field';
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
   dialog.close();show(point);
   pinned=point;
   const lat=point.lat*rad,lon=point.lon*rad;
   anchor.set(Math.cos(lat)*Math.cos(lon),Math.sin(lat),-Math.cos(lat)*Math.sin(lon)).multiplyScalar(1.011);
   pinValue();earth.needsFrame=true;
 };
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
 const availability=()=>{open.disabled=preview.disabled=toggle.disabled;};
 new MutationObserver(availability).observe(toggle,{attributes:true,attributeFilter:['disabled']});
 try{
   const saved=localStorage.getItem('seismosphere-field-style');
   if(Object.hasOwn(styles,saved))earth.fieldMode=saved;
 }catch{}
 availability();refresh();earth.syncField();
}
