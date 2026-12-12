import {terrain} from './watch-map.js';
import {surfaceVector,SECTION_EARTH_KM} from './section-geometry.js';

const day=86400000;
const radius=800;
// Regional camera bookmarks. No event IDs, outcomes or later observations
// go into the model or into the starting frame.
export const sequences=[
 ['Tōhoku','Japan','2011-03-11',38,142],
 ['Sumatra','Indonesia','2004-12-26',4,96],
 ['Maule','Chile','2010-02-27',-36,-73],
 ['Gorkha','Nepal','2015-04-25',28,85],
 ['Kaikōura','New Zealand','2016-11-13',-42,173],
 ['Türkiye–Syria','East Anatolia','2023-02-06',37,37]
].map(([name,region,date,lat,lon])=>({name,region,date,lat,lon,start:Date.parse(date)-7*day}));

export function sequenceFrame(sequence,events,asOf,strict){
 const center=surfaceVector(sequence),limit=Math.cos(radius/SECTION_EARTH_KM);
 const bars=Array(10).fill(0);
 let peak=null,total=0;
 for(const e of events){
   if(e.type!=='earthquake'||!(e.time>sequence.start&&e.time<=asOf)||strict&&!(e.observedAt<=asOf))continue;
   const [x,y,z]=surfaceVector(e);
   if(!(x*center[0]+y*center[1]+z*center[2]>=limit))continue;
   const bin=Math.ceil((e.time-sequence.start)/day)-1;
   if(bin>=bars.length)continue;
   bars[bin]++;total++;
   if(!peak||peak.mag<e.mag||peak.mag===e.mag&&peak.time<e.time)peak=e;
 }
 return {bars,total,peak};
}

// Report the best single continuous global retrieval covering the run.
// This describes imports only, never a detection or completeness guarantee.
export function retrievalFloor(coverage,provider,sequence,lookback,strict){
 const start=sequence.start-lookback*day,end=sequence.start+10*day;
 const floors=coverage.filter(c=>c.provider===provider&&!c.bounds&&c.start<=start&&c.end>=end&&
    (!strict||c.observedAt<=sequence.start)&&Number.isFinite(c.minMagnitude)).map(c=>c.minMagnitude);
 return floors.length?Math.min(...floors):null;
}

export function setupSequences({earth,state,open,play,selectEvent,toast}){
 const $=id=>document.getElementById(id);
 const panel=$('time-panel'),toggle=$('time-sequences'),picker=$('sequence-picker');
 const grid=picker.querySelector('.sequence-grid'),strict=$('sequence-strict');
 const source=$('sequence-source'),start=$('sequence-start'),run=$('sequence-play');
 const hud=document.createElement('section');
 hud.id='sequence-hud';hud.hidden=true;hud.setAttribute('aria-label','Historical sequence');
 if(earth)earth.sequenceHud=hud;
 hud.innerHTML='<button data-region title="Center the camera on this replay region"><strong></strong><small></small></button><div class="sequence-bars" role="img"></div><button data-peak>Peak</button>';
 $('workspace').append(hud);
 const region=hud.querySelector('[data-region]'),peak=hud.querySelector('[data-peak]'),bars=hud.querySelector('.sequence-bars');
 for(let i=0;i<10;i++)bars.append(document.createElement('i'));
 let selected=sequences[0],active=null,previousStep,serial=0;
 function details(){
   const config=state.status?.config;
   const floor=config?retrievalFloor(state.status.coverage,config.catalogProvider,selected,config.lookbackDays,strict.checked):null;
   const date=new Date(selected.start).toISOString().slice(0,10);
   const note=strict.checked?'As observed locally. Playback pauses if the starting catalog is empty.':'Revised catalog. Later corrections and current routes can affect this replay.';
   const label=floor===null?'No full global import recorded.':('Global import M'+floor.toFixed(1)+'+.'+
     (floor>config.minMagnitude?' Model inputs below that floor may be missing.':''));
   source.textContent=date+' · '+(config?.catalogProvider??'Loading')+' · '+label+' '+note+' Event filters reset for this replay.';
   start.disabled=run.disabled=!config;
   for(const [i,b] of [...grid.children].entries())b.setAttribute('aria-pressed',String(selected===sequences[i]));
 }
 for(const s of sequences){
   const b=document.createElement('button');
   b.innerHTML='<canvas width="232" height="108" aria-hidden="true"></canvas><strong></strong><small></small>';
   b.querySelector('strong').textContent=s.name;
   b.querySelector('small').textContent=s.date+' UTC';
   b.title=s.region+' · '+s.date+' UTC';
   b.onclick=()=>{selected=s;details();};
   grid.append(b);
 }
 function expand(show){
   picker.hidden=!show;toggle.setAttribute('aria-expanded',String(show));
   toggle.textContent=show?'‹ Playback controls':'Historical sequences ↗';
   if(!show)return;
   strict.checked=$('time-strict').checked;
   details();panel.scrollTop=0;
   if(earth?.relief?.grid&&!grid.dataset.drawn){
     [...grid.children].forEach((button,i)=>{
       const ctx=button.querySelector('canvas').getContext('2d');
       terrain(ctx,sequences[i],9,earth.relief.grid);
     });
     grid.dataset.drawn='true';
   }
 }
 toggle.onclick=()=>expand(picker.hidden);
 strict.onchange=details;
 panel.addEventListener('beforetoggle',e=>{if(e.newState==='closed')expand(false);});
 function focus(){
   if(!active||!earth)return;
   if(earth.xray||earth.geology?.section||earth.geology?.curvedPath)earth.setXray(false);
   // Fit an 800 km regional radius with space for context and the readout.
   const {top,bottom,left,right}=earth.labelBounds;
   const span=Math.min(right-left,bottom-top);
   const distance=1+.35*earth.renderHeight/(2*Math.tan(earth.camera.fov*Math.PI/360)*Math.max(80,span));
   earth.focus(active,Math.max(1.34,distance),false,{regional:true});
 }
 region.onclick=focus;
 function stop(){
   serial++;active=null;hud.hidden=true;peak.onclick=null;
   if(previousStep){
     $('time-step').value=previousStep;$('time-step').onchange();previousStep=null;
   }
 }
 function update(){
   if(!picker.hidden)details();
   if(!active)return;
   if(state.timelineAnchor!==active.start||state.live||state.future||state.asOf<active.start||state.track){stop();return;}
   if(state.analysis?.asOf!==state.asOf){hud.hidden=true;return;}
   const data=sequenceFrame(active,state.events,state.asOf,state.mode==='strict');
   const days=(state.asOf-active.start)/day;
   hud.querySelector('strong').textContent=active.name+' · '+Number(days.toFixed(1))+' / 10 d';
   hud.querySelector('small').textContent=(!days?'Start':data.total?data.total.toLocaleString()+' quakes':'No records')+' · 800 km';
   const max=Math.max(1,...data.bars);
   for(const [i,bar] of [...bars.children].entries()){
     bar.style.height=(3+26*Math.sqrt(data.bars[i]/max))+'px';
     bar.className=i>=days?'':data.bars[i]?'recorded':'elapsed';
   }
   const description='Daily earthquake counts within 800 km of '+active.name+' since replay start. '+data.bars.slice(0,Math.ceil(days)).join(', ');
   bars.setAttribute('aria-label',description);bars.title=description;
   peak.disabled=!data.peak;
   peak.textContent=data.peak?'M'+data.peak.mag.toFixed(1)+' ↗':'M —';
   peak.title=data.peak?'Inspect strongest regional event so far · '+data.peak.place:'No regional earthquake since replay start';
   const cutoff=state.asOf;
   peak.onclick=()=>{if(data.peak&&state.asOf===cutoff&&state.events.includes(data.peak))selectEvent(data.peak);};
   hud.hidden=false;
 }
 async function begin(auto){
   const s=selected,mode=strict.checked?'strict':'catalog-replay';
   panel.hidePopover();
   stop();
   const id=serial;
   const loaded=await open(s.start,mode);
   if(!loaded||serial!==id||state.timelineAnchor!==s.start||state.asOf!==s.start||state.mode!==mode)return;
   active=s;
   previousStep=$('time-step').value;
   $('time-step').value='24';$('time-step').onchange();
   update();focus();
   if(mode==='strict'&&!state.events.length)toast('No observations were saved by this cutoff. Try the revised catalog for this sequence.');
   else if(auto)play(true);
 }
 start.onclick=()=>begin(false);run.onclick=()=>begin(true);
 return {stop,update};
}
