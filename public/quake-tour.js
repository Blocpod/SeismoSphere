import {canVisit,eventDestinations} from './surface-markers.js';
import {surfaceVector,SECTION_EARTH_KM} from './section-geometry.js';

// Use the same finite-coordinate earthquake policy as the single-stop camera.
// The 600 km separation is only for visual variety, never a clustering rule.
export function earthquakeStops(events,cutoff){
 const rows=events.filter(e=>e.time<=cutoff&&canVisit(e))
   .sort((a,b)=>b.mag-a.mag||b.time-a.time||String(a.id).localeCompare(String(b.id)));
 const {strongest,deepest,newest}=eventDestinations(rows);
 const stops=[];
 function add(event,reason){
   if(event&&!stops.some(s=>s.event.id===event.id))stops.push({event,reason});
 }
 add(strongest,'Strongest');
 if(deepest?.depth>300)add(deepest,'Deepest');
 add(newest,'Newest');
 const limit=Math.cos(600/SECTION_EARTH_KM);
 for(const event of rows){
   if(stops.length>=6)break;
   const [x,y,z]=surfaceVector(event);
   if(stops.some(s=>{
     const [a,b,c]=surfaceVector(s.event);
     return a*x+b*y+c*z>limit;
   }))continue;
   add(event,'Regional');
 }
 return stops;
}

export function setupQuakeTour(earth,{rows,prepare,visit,clear,inspect,toast}){
 const camera=document.getElementById('camera-destination');
 const panel=document.createElement('div');
 panel.id='quake-tour';panel.hidden=true;
 panel.setAttribute('role','group');panel.setAttribute('aria-label','Earthquake tour');
 panel.innerHTML='<button data-prev aria-label="Previous earthquake">‹</button><button data-play></button><button data-next aria-label="Next earthquake">›</button><button data-inspect><span></span><strong></strong><i></i></button><button data-close aria-label="End earthquake tour">×</button>';
 document.querySelector('.command-wrap').append(panel);
 const find=name=>panel.querySelector('[data-'+name+']');
 const play=find('play'),detail=find('inspect');
 let stops=[],index=0,playing=false,ready=null,originalXray=false,visiting=false;
 let origin;
 let addedSlabs=false,showSlabs=true;
 function releaseSlabs(){
   if(!addedSlabs)return;
   addedSlabs=false;
   const g=earth.geology;
   g.slabsEnabled=false;g.drawSlabs();g.updateCaption();
   earth.needsFrame=true;
 }
 async function context(stop){
   const g=earth.geology;
   if(!g||g.slabsEnabled||!showSlabs||stop.event.depth<=300)return;
   try{
     await g.load();
     if(stops[index]!==stop||!earth.xray||g.slabsEnabled||!showSlabs)return;
     addedSlabs=true;
     g.slabsEnabled=true;g.drawSlabs(true);g.updateCaption();
     earth.needsFrame=true;
   }catch{
     if(stops[index]===stop)toast('Slab2 reference unavailable. Showing catalog depth only.');
   }
 }
 const manual=()=>earth.scientific||earth.reduced;
 function playback(auto){
   playing=auto&&!manual()&&stops.length>1;
   ready=null;
   play.disabled=manual()||stops.length===1;
   play.textContent=playing?'Ⅱ':'▶';
   play.setAttribute('aria-label',manual()?'Automatic motion disabled':playing?'Pause earthquake tour':'Play earthquake tour');
   panel.classList.toggle('running',playing);
 }
 const pause=()=>playback(false);
 function stop(){
   if(panel.hidden)return;
   pause();panel.hidden=true;
   earth.targetCamera=null;earth.cameraMove=null;
   stops=[];
   releaseSlabs();
 }
 function go(i,auto){
   const stop=stops[i];
   if(!stop)return;
   index=i;
   const {event,reason}=stop;
   playback(auto);
   if(event.depth<=300)releaseSlabs();
   visiting=true;
   try{visit(event);}finally{visiting=false;}
   void context(stop);
   find('prev').disabled=i===0;
   find('next').disabled=i===stops.length-1;
   const utc=new Date(event.time).toISOString().slice(0,16).replace('T',' ')+' UTC';
   const caption=(index+1)+' / '+stops.length+' · '+reason+' · '+utc;
   const title='M'+event.mag.toFixed(1)+' · '+event.place;
   detail.querySelector('span').textContent=(index+1)+' / '+stops.length+' · '+reason;
   detail.querySelector('strong').textContent=title;
   const stamp=document.createElement('time');
   stamp.dateTime=new Date(event.time).toISOString();
   stamp.textContent=' · '+utc;
   detail.querySelector('span').append(stamp);
   detail.title='Inspect '+title+' · '+event.depth.toFixed(1)+' km · '+caption;
   detail.setAttribute('aria-label',detail.title);
   detail.querySelector('i').style.width=(index+1)/stops.length*100+'%';
   earth.needsFrame=true;
 }
 function begin(){
   if(earth.geology?.section||earth.geology?.curvedPath||earth.spatialLayer?.active)return;
   const route=earthquakeStops(rows(),earth.asOf);
   if(!route.length){toast('No earthquakes match this time and filter.');return;}
   const previous=panel.hidden?null:{origin,xray:originalXray};
   stop();prepare();
   const p=earth.camera.position;
   origin=previous?.origin??{lat:Math.atan2(p.y,Math.hypot(p.x,p.z))*180/Math.PI,
     lon:Math.atan2(-p.z,p.x)*180/Math.PI,zoom:p.length()/earth.baseDistance};
   stops=route;originalXray=previous?.xray??!!earth.xray;panel.hidden=false;showSlabs=true;
   go(0,true);(play.disabled?detail:play).focus({preventScroll:true});
 }
 function tick(now){
   if(!playing)return;
   if(manual()||document.querySelector('dialog[open],:popover-open')||earth.onRecordingFrame){pause();return;}
   if(earth.targetCamera||earth.deepFocus||earth.geology?.slabFade||earth.capturing){ready=null;return;}
   ready??=now;
   if(now-ready<4200)return;
   if(index===stops.length-1)pause();
   else go(index+1,true);
 }
 function reconcile(events){
   if(panel.hidden)return;
   const rows=new Map(events.map(e=>[e.id,e]));
   for(const stop of stops){
     const next=rows.get(stop.event.id);
     if(!next||['time','lat','lon','depth','mag','place','provider','type','magType'].some(k=>stop.event[k]!==next[k])){
       stopTour();
       toast('Tour ended because the visible catalog changed.');
       return;
     }
     stop.event=next;
   }
 }
 function stopTour(){
   if(panel.hidden)return;
   stop();clear();
   if(earth.xray!==originalXray)earth.setXray(originalXray);
   earth.needsFrame=true;
 }
 function end(){
   stopTour();
   const zoom=Math.max(earth.controls.minDistance,Math.min(earth.controls.maxDistance,origin.zoom*earth.baseDistance));
   earth.focus(origin,zoom,false,{regional:true});
   camera.focus({preventScroll:true});
 }
 find('close').onclick=end;
 find('prev').onclick=()=>go(index-1,false);
 find('next').onclick=()=>go(index+1,false);
 play.onclick=()=>{
   if(playing){pause();return;}
   if(index===stops.length-1){go(0,true);return;}
   playback(true);
 };
 detail.onclick=()=>{const event=stops[index].event;stop();inspect(event);};
 earth.controls.addEventListener('start',()=>{if(!panel.hidden)pause();});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&!panel.hidden)pause();});
 document.addEventListener('keydown',event=>{
   if(panel.hidden||event.key!=='Escape'||event.defaultPrevented||document.querySelector('dialog[open],:popover-open'))return;
   event.preventDefault();end();
 },true);
 document.addEventListener('click',event=>{
   if(panel.hidden)return;
   if(event.target.closest('#slabs-toggle')){addedSlabs=false;showSlabs=false;}
   if(event.target.closest('[data-mobile="copilot"]')){stopTour();return;}
   if(event.target.closest('[data-mobile],#expand-earth,#settings-open,#layers-open,#tools-open'))pause();
 },true);
 for(const id of ['orbit-toggle','xray-toggle','section-toggle','flight-open','scientific-toggle'])
   document.getElementById(id)?.addEventListener('click',stop,true);
 earth.quakeTour={begin,tick,stop,reconcile,external:()=>{if(!visiting)stop();}};
}
