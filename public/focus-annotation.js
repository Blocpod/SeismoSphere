import {Vector3} from 'three';
const R=6371.0088,rad=Math.PI/180;
export class FocusAnnotation{
 constructor(earth,{getState,selectEvent}){
  Object.assign(this,{earth,getState,selectEvent});earth.focusAnnotation=this;
  this.root=document.createElement('div');this.root.className='focus-annotation';this.root.hidden=true;
  this.root.innerHTML='<svg aria-hidden="true"><path/><circle r="3"/><g class="probe-guide" visibility="hidden"><path/><path/><circle r="4"/><text>Surface</text></g></svg><button class="focus-label"><span class="focus-kind"></span><strong></strong><span class="focus-measure"></span></button>';
  this.guide=this.root.querySelector('.probe-guide');
  this.ticks=document.createElementNS('http://www.w3.org/2000/svg','g');
  this.guide.append(this.ticks);
  earth.container.append(this.root);this.button=this.root.querySelector('button');this.button.onclick=()=>{const sample=this.sample();if(sample?.layer)sample.layer.dialog.showModal();else if(sample?.watch)sample.watch.inspect?.();else if(sample?.marker)sample.marker.inspect();else if(sample?.resolved)sample.resolved.inspect?.();else if(sample?.event)this.selectEvent(sample.event);};
 }
 sample(){
  const e=this.earth,state=this.getState(),id=state.selectedEvent?.id;
  const focus=e.volcanoFocus;
  if(focus&&!state.future&&!e.xray&&!e.geology?.section&&!e.geology?.curvedPath&&!e.spatialLayer?.active){
   const {layer,record:v}=focus;
   if(layer.selected!==v||!layer.group.visible||!layer.eligible())e.volcanoFocus=null;
   else{
    const point=new Vector3().setFromSphericalCoords(1.015,(90-v.lat)*rad,(90+v.lon)*rad);
    e.relief?.liftVector(point);
    const weekly=layer===e.weeklyVolcanoes;
    const checked=layer.data.checkedAt,now=state.live?Date.now():state.asOf;
    const failed=layer.lastError||layer.data.feed?.error;
    const nasa=layer===e.nasaVolcanoes;
    const stale=failed||now-checked>(weekly||nasa?240:30)*60000;
    if(nasa)return {layer,volcano:v,point,title:v.name,anchor:'NASA EONET'+(stale?' · STALE':state.live?'':' · REPLAY'),
     measure:'Point · '+new Date(v.date).toISOString().slice(0,10)};
    const stamp=weekly?Date.parse(v.publishedAt):checked;
    const date=Number.isFinite(stamp)?new Date(stamp).toISOString().slice(0,10):'Undated';
    return {layer,volcano:v,point,title:v.name,
     anchor:(weekly?'GVP':`USGS · ${date}`)+(stale?' · STALE':state.live?'':' · REPLAY'),
     measure:weekly?'Weekly · '+date:v.alertLevel+' / '+v.aviationColor};
   }
  }
  const watch=e.watchInspection;
  if(watch&&watch.forecast===state.selectedForecast&&e.forecastGroup.visible&&watch.rim.parent===e.forecastGroup&&!e.geology?.section&&!e.geology?.curvedPath&&!e.spatialLayer?.active&&!e.resolvedWatch&&!e.travelPoints?.length){
   const f=watch.forecast,s=watch.source,p=watch.probe??s??f.center;
   if(s&&state.future)return null;
   const point=new Vector3().setFromSphericalCoords(watch.probe?1.036:s?1.021:1.035,(90-p.lat)*rad,(90+p.lon)*rad);
   e.relief?.liftVector(point);
   if(watch.probe)return {watch,point,anchor:p.evidence??'RADIUS CHECK',title:p.km.toFixed(1)+' km from center',
    measure:p.marginKm===0?'On boundary':Math.abs(p.marginKm).toFixed(1)+' km '+(p.marginKm>0?'inside':'outside')};
   if(watch.tracing&&e.pathGroup.visible){
     const legs=watch.segments.length,flow=watch.segments[0]?.userData.flow;
     return {watch,point,anchor:'MODEL PATH',title:flow?.converge?'Midpoint convergence':flow?'Directional transfer':'Retained route',
       measure:Math.round(watch.pathKm).toLocaleString()+' km · '+legs+(legs===1?' leg':' legs')};
   }
   return {watch,point,title:s?s.place??s.id:e.watchRegion?.(f)??f.region,
    anchor:s?'RETAINED SOURCE':f.id?'FROZEN WATCH':'MODEL TARGET',
    measure:s?`M${s.mag} · ${Math.round(s.depth)} km deep`:`M${f.magnitude.min.toFixed(1)}–${f.magnitude.max.toFixed(1)} · ${f.radiusKm} km`};
  }
  if(state.future)return null;
  const marker=e.selectionGroup?.visible&&e.selectionGroup.children.find(c=>c.visible&&c.userData?.volcanoObservation);
  if(marker&&!e.geology?.section&&!e.geology?.curvedPath){
   const volcano=marker.userData.volcanoObservation;
   if(volcano.at!==e.asOf)return null;
   const point=new Vector3().setFromSphericalCoords(1.022,(90-volcano.lat)*rad,(90+volcano.lon)*rad);
   e.relief?.liftVector(point);
   return {marker,volcano,point,title:volcano.name,anchor:volcano.source+' · REPLAY',
    measure:volcano.source==='USGS'?volcano.ground+' / '+volcano.aviation:
      volcano.source==='NASA'?'EONET · '+new Date(volcano.pointTime).toISOString().slice(0,10):'Weekly report'};
  }
  const resolved=e.resolvedWatch;
  if(resolved&&e.selectionGroup.visible&&!e.geology?.section&&!e.geology?.curvedPath){
   const {forecast,review}=resolved,{lat,lon}=forecast.center;
   const point=new Vector3().setFromSphericalCoords(1.045,(90-lat)*rad,(90+lon)*rad);
   e.relief?.liftVector(point);
   return {resolved,point,title:forecast.region,anchor:review.result.status+' · FROZEN WATCH',measure:forecast.radiusKm+' km radius'};
  }
  if(!id)return null;
  const source=e.geology?.curvedPath?e.geology.curvedPoints?.userData.events:e.geology?.section?e.geology.sectionEvents:e.eventGroup.children.find(p=>p.userData.events)?.userData.events;
  if(this.source!==source||this.id!==id){this.source=source;this.id=id;this.event=source?.find(v=>v.id===id)??null;}
  const event=this.event;if(!event||event.time>e.asOf)return null;
  const radius=e.geology?.section?1-event.depth/R:e.xray?Math.max(.04,1-event.depth/R*e.depthScale):1.009;
  let point=new Vector3(Math.cos(event.lat*rad)*Math.cos(event.lon*rad),Math.sin(event.lat*rad),-Math.cos(event.lat*rad)*Math.sin(event.lon*rad)).multiplyScalar(radius);
  if(e.geology?.curvedPath){const projection=e.geology.projectEvent(event);if(!projection)return null;point=projection.point;}else if(e.geology?.section)point=e.geology.projected(point);else if(!e.xray)e.relief?.liftVector(point);
  const anchor=e.geology?.curvedPath?'PROJECTED CURVED PROFILE':e.geology?.section?'PROJECTED SECTION':e.xray?'HYPOCENTER':'SURFACE PROJECTION',measure=`M${event.mag.toFixed(1)} ${event.magType??''} · ${event.depth.toFixed(1)} km depth`,scale=e.geology?.section||e.geology?.curvedPath?1:e.depthScale;
  return {event,point,title:event.place,anchor,measure,scale};
 }
 project(camera=this.earth.camera,width=this.earth.container.clientWidth,height=this.earth.container.clientHeight){
  const sample=this.sample();if(!sample)return null;const e=this.earth,{point}=sample,n=point.clone().project(camera);
  if(n.z< -1||n.z>1||Math.abs(n.x)>.98||Math.abs(n.y)>.98||!e.xray&&!e.geology?.section&&point.dot(camera.position)<=point.lengthSq())return null;
  return {...sample,x:(n.x+1)*width/2,y:(1-n.y)*height/2};
 }
 updateGuide(p,width,height){
  const e=this.earth;
  const line=p.event&&(e.xray||e.depthFrame?.section)&&e.selectionGroup.children.find(child=>
    child.visible&&(child.userData.inspectionDepthLine||child.userData.sectionDepthLine));
  const surface=line&&new Vector3().fromBufferAttribute(line.geometry.attributes.position,0);
  const start=surface&&surface.clone().project(e.camera);
  const x=start&&(start.x+1)*width/2,y=start&&(1-start.y)*height/2;
  const visible=start&&Math.abs(start.x)<.98&&Math.abs(start.y)<.98&&Math.hypot(x-p.x,y-p.y)>10;
  const key=visible?[x,y,p.x,p.y,start.z*10000,p.point.length()*10000,p.event.depth,p.scale].map(n=>n.toFixed(1)).join(','):'off';
  if(key===this.guideKey)return;
  this.guideKey=key;
  this.guide.setAttribute('visibility',visible?'visible':'hidden');
  if(!visible)return;
  const [outline,core,point,label]=this.guide.children;
  const path=`M${x},${y}L${p.x},${p.y}`;
  for(const el of [outline,core])el.setAttribute('d',path);
  point.setAttribute('cx',x);point.setAttribute('cy',y);
  label.setAttribute('x',x);label.setAttribute('y',y+(y<p.y?-12:18));
  this.ticks.replaceChildren();
  const span=Math.hypot(x-p.x,y-p.y),depth=p.event.depth;
  const clamped=depth*p.scale>R*.96;
  label.textContent=p.scale>1?'Surface · '+p.scale+'×'+(clamped?' limit':''):'Surface';
  if(span<76||depth<=300||clamped)return;
  // Project each physical depth separately. Linear interpolation of screen
  // coordinates would put the intermediate ticks at the wrong distances.
  const tick=new Vector3(),dx=(p.y-y)/span,dy=(x-p.x)/span;
  const step=span>195?50:100;
  const svg='http://www.w3.org/2000/svg';
  let previous=0;
  for(let d=step;d<depth;d+=step){
    tick.lerpVectors(surface,p.point,d/depth).project(e.camera);
    const tx=(tick.x+1)*width/2,ty=(1-tick.y)*height/2;
    if(Math.hypot(tx-p.x,ty-p.y)<16)break;
    const major=d%100===0,r=major?6:3;
    const mark=document.createElementNS(svg,'line');
    for(const [name,value] of Object.entries({x1:tx-r*dx,y1:ty-r*dy,x2:tx+r*dx,y2:ty+r*dy}))mark.setAttribute(name,value);
    this.ticks.append(mark);
    const along=Math.hypot(tx-x,ty-y);
    if(!major||along-previous<43||span-along<29)continue;
    previous=along;
    const text=document.createElementNS(svg,'text');
    text.textContent=d+' km';
    text.setAttribute('x',tx+dx*22);text.setAttribute('y',ty+dy*22+4);
    this.ticks.append(text);
  }
 }
 update(){
  const p=this.project(),e=this.earth;if(!p||e.geology?.preview?.visible||document.querySelector('dialog[open]')){if(!this.root.hidden)this.root.hidden=true;return;}
  const text=[p.volcano?.id??p.resolved?.review.id??p.watch?.forecast.key??p.event?.id,p.title,p.measure,p.anchor,p.scale].join('|');if(this.text!==text){this.text=text;this.root.dataset.outcome=p.resolved?.review.result.status??'';this.root.classList.toggle('watch-label',!!p.watch);this.root.classList.toggle('volcano-label',!!p.layer);this.button.querySelector('.focus-kind').textContent=p.anchor;this.button.querySelector('strong').textContent=p.title;this.button.querySelector('.focus-measure').textContent=p.measure;this.button.setAttribute('aria-label',`Inspect ${p.title}, ${p.layer===e.volcanoActivity&&p.layer?'ground '+p.volcano.alertLevel+', aviation '+p.volcano.aviationColor:p.measure}, ${p.anchor.toLowerCase()}${p.scale>1?', depth display '+p.scale+' times exaggerated':''}`);}
  const width=e.container.clientWidth,height=e.container.clientHeight,w=e.mobile?164:210,h=72,bounds=e.container.getBoundingClientRect();
  this.updateGuide(p,width,height);
  const obstacles=[...document.querySelectorAll('.event-panel,.forecast-panel,#selection,#chat-panel,.scene-inspector,.globe-toolbar,.command-wrap,.timeline,.scene-layer-summary,.scene-heading,.scene-meta,#event-filter-reset,#expand-earth')].filter(n=>!n.hidden&&n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden').map(n=>{const r=n.getBoundingClientRect();return {left:r.left-bounds.left,right:r.right-bounds.left,top:r.top-bounds.top,bottom:r.bottom-bounds.top};});
  const candidates=[[p.x+22,p.y-h-16],[p.x-w-22,p.y-h-16],[p.x+22,p.y+16],[p.x-w-22,p.y+16],[p.x-w/2,p.y-h-28],[p.x-w/2,p.y+28]];
  if(this.guide.getAttribute('visibility')==='visible'){
   const start=this.guide.querySelector('circle'),sx=Number(start.getAttribute('cx')),sy=Number(start.getAttribute('cy'));
   const cx=Math.max(9,Math.min(width-w-9,p.x-w/2));
   candidates.unshift([cx,p.y-h-43],[cx,p.y+37]);
   for(let i=0;i<6;i++){
    const cx=sx+(p.x-sx)*i/6,cy=sy+(p.y-sy)*i/6;
    obstacles.push({left:cx-22,right:cx+22,top:cy-29,bottom:cy+23});
   }
  }
  if(p.marker){
   const radius=110/R*height/(2*Math.tan(e.camera.fov*rad/2)*p.point.distanceTo(e.camera.position));
   const gap=radius+12;
   candidates.unshift([p.x-w/2,p.y-h-gap],[p.x-w/2,p.y+gap],[p.x+gap,p.y-h/2],[p.x-w-gap,p.y-h/2]);
   obstacles.push({left:p.x-radius,right:p.x+radius,top:p.y-radius,bottom:p.y+radius});
  }
  const assessment=p.resolved?.review.basis&&p.resolved.forecast;
  if(assessment||e.sourceTarget&&e.forecastGroup.visible){
   const {center,radiusKm}=assessment||e.sourceTarget;
   const v=new Vector3().setFromSphericalCoords(1.035,(90-center.lat)*rad,(90+center.lon)*rad);
   const distance=v.distanceTo(e.camera.position);
   v.project(e.camera);
   const x=(1+v.x)*width/2,y=(1-v.y)*height/2;
   const r=Math.max(15,radiusKm/R*height/(2*Math.tan(e.camera.fov*rad/2)*distance));
   if(assessment)candidates.unshift([x-w/2,y-h-r-14],[x-w/2,y+r+14],[x+r+14,y-h/2],[x-w-r-14,y-h/2]);
   obstacles.push({left:x-r,right:x+r,top:y-r,bottom:y+r});
  }
  if(p.watch&&!p.watch.source&&p.watch.inputs?.length){
   const gap=Math.min(88,width*.14);
   candidates.unshift([p.x-w/2,p.y-h-gap],[p.x-w/2,p.y+gap]);
   const v=new Vector3();
   for(const point of p.watch.inputs){
    if(point.dot(e.camera.position)<1)continue;
    v.copy(point).project(e.camera);
    const x=(1+v.x)*width/2,y=(1-v.y)*height/2;
    obstacles.push({left:x-14,right:x+14,top:y-14,bottom:y+14});
   }
  }
  if(p.watch?.probe){
   // Keep the readout off the measured arc and its endpoints. Prefer a
   // position just beyond the perimeter when the viewport allows it.
   const {center,radiusKm}=p.watch.forecast;
   const v=new Vector3().setFromSphericalCoords(1.036,(90-center.lat)*rad,(90+center.lon)*rad);
   const r=radiusKm/R*height/(2*Math.tan(e.camera.fov*rad/2)*v.distanceTo(e.camera.position));
   v.project(e.camera);
   const x=(1+v.x)*width/2,y=(1-v.y)*height/2;
   candidates.unshift([x-w/2,y-r-h-12],[x+r+12,y-h/2],[x-w-r-12,y-h/2],[x-w/2,y+r+12]);
   if(Math.abs(v.z)<1){
    for(let i=0;i<=4;i++){
     const u=x+(p.x-x)*i/4,t=y+(p.y-y)*i/4;
     obstacles.push({left:u-9,right:u+9,top:t-9,bottom:t+9});
    }
   }
  }
  const fit=candidates.find(([x,y])=>x>=8&&x+w<=width-8&&y>=8&&y+h<=height-8&&!obstacles.some(r=>x<r.right+6&&x+w>r.left-6&&y<r.bottom+6&&y+h>r.top-6));
  // Keep the projected ruler when a narrow inspection sheet leaves no room
  // for the duplicate event card. Never cover the line just to fit a label.
  this.button.hidden=!fit;
  this.root.querySelector('path').style.display=fit?'':'none';
  this.root.querySelector('circle').style.display=fit?'':'none';
  this.root.hidden=!fit&&this.guide.getAttribute('visibility')!=='visible';
  if(!fit)return;
  const [x,y]=fit;this.button.style.transform=`translate(${x}px,${y}px)`;this.button.style.width=w+'px';
  const endX=Math.max(x,Math.min(x+w,p.x)),endY=Math.max(y,Math.min(y+h,p.y));const path=this.root.querySelector('path'),line=`M${p.x},${p.y} L${endX},${endY}`;
  if(path.getAttribute('d')!==line){path.setAttribute('d',line);const dot=this.root.querySelector('circle');dot.setAttribute('cx',p.x);dot.setAttribute('cy',p.y);}
 }
 evidence(camera,width,height){const p=this.project(camera,width,height);if(!p)return null;
  const label={place:p.title,measure:p.measure,anchor:p.anchor,world:p.point.toArray(),x:p.x,y:p.y};
  if(p.layer)return {...label,volcanoRecord:p.layer.data.id,siteId:p.volcano.id,checkedAt:p.layer.data.checkedAt};
  if(p.volcano)return {...label,volcanoRecord:p.volcano.id,observedAt:p.volcano.at};
  if(p.watch)return {...label,forecastId:p.watch.forecast.id??null,forecastKey:p.watch.forecast.key,forecastCutoff:p.watch.forecast.asOf,retainedSourceId:p.watch.source?.id??null};
  if(p.resolved)return {...label,forecastId:p.resolved.forecast.id,reviewId:p.resolved.review.id,status:p.resolved.review.result.status};
  return {...label,eventId:p.event.id,provider:p.event.provider,sourceId:p.event.sourceId,observedAt:p.event.observedAt,time:p.event.time,depthScale:p.scale};}
}
