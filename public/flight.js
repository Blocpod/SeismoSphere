import {replaySources} from './forecast-sources.js';
import {surfaceVector,SECTION_EARTH_KM as R} from './section-geometry.js';

export function flightStops(forecast){
 if(!forecast||['Null','Recent-rate'].includes(forecast.engine))return [];
 const sources=replaySources(forecast);
 const same=(a,b)=>Math.abs(a.lat-b.lat)<1e-6&&Math.abs((a.lon-b.lon+540)%360-180)<1e-6;
 const path=forecast.path??[];
 if(path.some(p=>!p||!Number.isFinite(p.lat)||!Number.isFinite(p.lon)||Math.abs(p.lat)>90||Math.abs(p.lon)>180))return [];
 return path.map(p=>{
  const source=sources.find(e=>same(e,p)&&(!p.id||e.id===p.id));
  const label=source?'Source '+(sources.indexOf(source)+1)+' · M'+source.mag+' · '+Math.round(source.depth)+' km deep':
   same(forecast.center,p)?'Watch center':'Route vertex';
  return {lat:p.lat,lon:p.lon,label};
 });
}

// Use minor arcs and the original ordered stops. Never infer a connection
// across an antipodal pair or reorder a midpoint path into travel direction.
export function flightTrack(points){
 const vectors=points.map(surfaceVector),offsets=[0],legs=[];
 for(let i=1;i<vectors.length;i++){
   const a=vectors[i-1],b=vectors[i];
   const angle=2*Math.atan2(Math.hypot(...b.map((v,j)=>v-a[j])),Math.hypot(...b.map((v,j)=>v+a[j])));
   if(Math.PI-angle<1e-6)return null;
   if(angle<1e-8)continue;
   const start=offsets.at(-1),end=start+angle*R;
   legs.push({a,b,angle,start,end,from:points[i-1],to:points[i]});
   offsets.push(end);
 }
 if(!legs.length)return null;
 return {legs,offsets,total:offsets.at(-1),points:[legs[0].from,...legs.map(l=>l.to)]};
}

export function flightPosition(track,km){
 const distance=Math.max(0,Math.min(km,track.total));
 const index=track.legs.findIndex(l=>distance<l.end);
 const leg=index<0?track.legs.length-1:index;
 const {angle,a,b,start,end}=track.legs[leg];
 const fraction=(distance-start)/(end-start);
 const x=Math.sin((1-fraction)*angle)/Math.sin(angle),y=Math.sin(fraction*angle)/Math.sin(angle);
 const vector=a.map((v,i)=>v*x+b[i]*y);
 return {distance,leg,fraction,vector,lat:Math.atan2(vector[1],Math.hypot(vector[0],vector[2]))*180/Math.PI,
   lon:Math.atan2(-vector[2],vector[0])*180/Math.PI};
}

export function setupFlight({earth,getForecast,toast,prepare}){
 if(!earth)return;
 const button=document.createElement('button');
 button.id='flight-open';button.textContent='↗ Fly path';button.setAttribute('aria-label','Fly model path');
 document.querySelector('.globe-toolbar').appendChild(button);
 const panel=document.createElement('section');
 panel.className='flight-panel panel';panel.hidden=true;panel.setAttribute('aria-label','Model path flight');
 panel.innerHTML=`
   <span class="eyebrow" id="flight-kind"></span>
   <strong id="flight-name"></strong>
   <p id="flight-progress" role="status"></p>
   <div class="flight-measure"><span id="flight-km"></span><span id="flight-coordinates"></span></div>
   <label class="flight-track"><input type="range" min="0" step="any" aria-label="Distance along model path in kilometers"><span></span></label>
   <div class="flight-actions">
     <button id="flight-prev" class="secondary" aria-label="Previous stop">‹</button>
     <button id="flight-pause" class="secondary">Pause</button>
     <button id="flight-next" class="secondary">Next stop</button>
     <select id="flight-rate" aria-label="Camera speed"><option value=".5">½×</option><option value="1" selected>1×</option><option value="2">2×</option></select>
   </div>
   <small>Camera distance only. No propagation speed or model time.</small>
   <button id="flight-stop" class="secondary">End flight</button>`;
 document.querySelector('#workspace').appendChild(panel);
 const find=s=>panel.querySelector(s),pause=find('#flight-pause'),next=find('#flight-next'),prev=find('#flight-prev');
 const slider=find('input'),rate=find('select'),progress=find('#flight-progress');
 const manual=()=>earth.reduced||earth.scientific;
 let track,source,location,paused,stage,last,zoom,elapsed,segment,origin,duration;
 const format=new Intl.NumberFormat(undefined,{maximumFractionDigits:0});
 const number=value=>format.format(value);
 const kmText=find('#flight-km').appendChild(document.createTextNode(''));
 const coordText=find('#flight-coordinates').appendChild(document.createTextNode(''));
 // Move the optical center into the uncovered part of the globe. Keep
 // the ordinary orbit framing intact for manual takeover or End flight.
 function frame(){
   const bounds=earth.labelBounds,view=earth.camera.view;
   if(!view?.enabled||!bounds)return;
   const {fullWidth:w,fullHeight:h}=view;
   let {left,right,top,bottom}=bounds;
   if(track&&earth.mobile){
     const rect=earth.container.getBoundingClientRect(),box=panel.parentElement.getBoundingClientRect();
     if(box.width<w*.55&&w>=540&&h<=600)right=Math.min(right,box.left-rect.left);
     else bottom=Math.min(bottom,box.top-rect.top);
   }
   earth.camera.setViewOffset(w,h,(w-left-right)/2,(h-top-bottom)/2,w,h);
   earth.needsFrame=true;
 }
 new ResizeObserver(()=>{if(track)frame();}).observe(panel);
 function describe(){
   const {leg,fraction}=location,index=leg+(fraction===1?1:0),lastStop=index===track.points.length-1;
   const stop=track.points[index];
   const title='Stop '+(index+1)+' of '+track.points.length+' · '+stop.label+(paused&&!lastStop?' · paused':'');
   if(progress.textContent!==title)progress.textContent=title;
   pause.textContent=paused?'Resume':'Pause';
   pause.disabled=manual()||lastStop;
   prev.disabled=location.distance===0;
   next.textContent=lastStop?'Restart':'Next stop';
   rate.disabled=manual();
 }
 function display(km,move=true){
   const oldLeg=location?.leg;
   location=flightPosition(track,km);
   const {distance,vector,lat,lon}=location;
   if(move){
     earth.targetCamera=null;earth.cameraMove=null;
     earth.camera.position.fromArray(vector).normalize().multiplyScalar(zoom);
   }
   earth.setFlightPosition(vector,distance/track.total);
   slider.value=distance;
   slider.style.setProperty('--progress',distance/track.total*100+'%');
   const label=number(distance)+' / '+number(track.total)+' km';
   slider.setAttribute('aria-valuetext',label);
   if(kmText.data!==label)kmText.data=label;
   coordText.data=lat.toFixed(2)+'°, '+lon.toFixed(2)+'°';
   prev.disabled=distance===0;
   if(oldLeg!==location.leg||distance===track.total)describe();
 }
 function beginLeg(){
   segment=track.legs[location.leg];origin=location.distance;elapsed=0;
   duration=Math.max(950,Math.min(13500,1900+(segment.end-origin)*1.55));
   stage='travel';
 }
 function jump(index){
   const point=track.points[index];
   display(track.offsets[index],false);
   earth.focus(point,zoom,true,{regional:true});
   stage='approach';elapsed=0;last=null;describe();
 }
 function hold({finishApproach=false}={}){
   if(!track)return;
   paused=true;last=null;
   earth.targetCamera=null;earth.cameraMove=null;
   if(finishApproach)display(location.distance);
   describe();
 }
 function stop(){
   if(!track)return;
   track=null;source=null;location=null;last=null;
   earth.targetCamera=null;earth.cameraMove=null;
   panel.hidden=true;earth.showTravelPath([]);frame();earth.needsFrame=true;
 }
 function tick(now){
   if(!track)return;
   if(source.corridor&&source.version!==earth.corridors?.version){stop();return;}
   if(paused||manual()||earth.capturing)return;
   if(document.querySelector('dialog[open]')){hold();return;}
   const delta=last===null?0:Math.min(200,Math.max(0,now-last));
   last=now;
   if(earth.targetCamera||location.distance>=track.total)return;
   elapsed+=delta*Number(rate.value);
   if(stage==='approach'){
     if(elapsed>=680)beginLeg();
     return;
   }
   const t=Math.min(1,elapsed/duration);
   // Ease into each bend, without cutting across the saved waypoint.
   display(t===1?segment.end:origin+(segment.end-origin)*t*t*(3-2*t));
   if(t===1){stage='approach';elapsed=0;}
 }
 function start(points,info){
   const path=flightTrack(points);
   if(!path){toast('Choose a route with distinct stops and unambiguous great-circle legs.');return;}
   stop();prepare?.(info);earth.spatialLayer?.clear();
   if(earth.xray||earth.geology?.section||earth.geology?.curvedPath)earth.setXray(false);
   if(!earth.pathGroup.visible)document.querySelector('#paths-toggle').click();
   track=path;source=info;paused=manual();
   earth.resetDepthFrame();
   earth.showTravelPath(track.points,track.offsets);
   find('#flight-kind').textContent=info.corridor?(info.traced?'SOURCE-TRACED':'ILLUSTRATIVE')+' · '+info.version.slice(0,10):'MODEL PATH · STORED ORDER';
   find('#flight-name').textContent=info.name;
   slider.max=track.total;
   find('.flight-track span').replaceChildren(...track.offsets.slice(1,-1).map(km=>{
     const tick=document.createElement('i');tick.style.left=100*km/track.total+'%';return tick;
   }));
   const {left,right,top,bottom}=earth.labelBounds;
   const focal=earth.container.clientHeight/(2*Math.tan(earth.camera.fov*Math.PI/360));
   const reach=Math.min(.47,Math.max(.08,track.total/R*.42));
   zoom=Math.min(earth.controls.maxDistance,Math.max(1.35,Math.cos(reach)+focal*Math.sin(reach)/Math.max(80,.4*Math.min(right-left,bottom-top))));
   panel.hidden=false;frame();jump(0);next.focus({preventScroll:true});
 }
 earth.flight={start,tick,stop,frame,get source(){return source;},get moving(){return !!track&&!paused&&location.distance<track.total;},
   evidence:()=>track?{...source,km:location.distance,totalKm:track.total,lat:location.lat,lon:location.lon,leg:location.leg+1}:null};
 earth.onExternalFocus=stop;earth.controls.addEventListener('start',stop);
 window.addEventListener('resize',()=>{
   if(!track)return;
   hold({finishApproach:true});
   frame();
 });
 document.addEventListener('visibilitychange',()=>{if(document.hidden)hold();});
 for(const id of ['section-toggle','xray-toggle','orbit-toggle','paths-toggle'])
   document.querySelector('#'+id)?.addEventListener('click',stop);
 button.onclick=()=>{
   const forecast=getForecast(),points=flightStops(forecast);
   if(points.length<2){toast('Select a model watch with at least two path stops.');return;}
   start(points,{name:forecast.region,key:forecast.key,id:forecast.id,asOf:forecast.asOf});
 };
 slider.oninput=()=>{hold();display(slider.valueAsNumber);stage='travel';describe();};
 pause.onclick=()=>{
   if(!paused){hold();return;}
   paused=false;last=null;
   if(stage==='approach')jump(location.leg);else beginLeg();
   describe();
 };
 next.onclick=()=>jump(location.distance===track.total?0:location.leg+1);
 prev.onclick=()=>jump(Math.max(0,location.leg-(location.fraction===0?1:0)));
 find('#flight-stop').onclick=()=>{
   const restore=!source?.corridor;
   stop();
   const view=earth.watchInspection;
   if(restore&&view?.inspect){
     const probe=view.probe;
     earth.focusWatch(view.forecast,view.source);
     if(probe)earth.showWatchProbe(probe);
     view.inspect();
   }else earth.renderer.domElement.focus({preventScroll:true});
 };
 panel.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();find('#flight-stop').click();}};
}
