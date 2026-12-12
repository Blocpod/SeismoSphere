import {activitySnapshot,activityReplay,activityRule,ActivityMonitor} from './activity-monitor.js';
import {openTerrain} from './terrain-inspector.js';
import {swarmTerrainCenter} from './terrain-profile.js';
import {eventColor} from './event-colors.js';

const stamp=t=>new Date(t).toISOString().slice(5,16).replace('T',' ')+' UTC';
function el(tag,text,cls){
 const node=document.createElement(tag);node.textContent=text;
 if(cls)node.className=cls;
 return node;
}
export function setupActivityPanel({earth,state,region,selectEvent}){
 const monitor=new ActivityMonitor();
 const launch=el('button','','activity-open');
 launch.hidden=true;launch.id='activity-open';
 launch.innerHTML='<svg width="22" height="22" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M2 12h4l3-8 4 16 3-11 2 3h4"/></svg><span></span>';
 document.querySelector('#refresh').before(launch);
 const mobile=document.querySelector('[data-mobile="events"]');
 const notice=el('span','','activity-sr');notice.setAttribute('role','status');launch.after(notice);
 const d=el('dialog','');d.id='activity-panel';d.setAttribute('aria-labelledby','activity-title');
 d.innerHTML=`<header><div><small>USGS · LIVE OBSERVATIONS</small><h2 id="activity-title">Seismic activity</h2></div>
 <button class="icon-btn" aria-label="Close activity">×</button></header>
 <div class="activity-period"><label>Compare <select aria-label="Observation window"><option value="1">1 hour</option><option value="6">6 hours</option><option value="24" selected>24 hours</option></select></label><small></small></div>
 <div class="activity-tabs"><button data-kind="increases"></button><button data-kind="significant"></button></div>
 <p class="activity-key"></p>
 <div class="activity-scroll"></div>
 <footer><details><summary>How notices work</summary><p></p></details></footer>`;
 document.body.append(d);
 const find=s=>d.querySelector(s),period=find('select'),list=find('.activity-scroll');
 const tabs=[...d.querySelectorAll('[data-kind]')];
 const note=' The badge counts new M4.5+ earthquakes and newly qualifying cells after monitoring starts. A new earthquake must have occurred in the last 15 minutes. Opening this panel clears the badge. These observations are not official alerts or forecasts.';
 find('footer p').textContent=activityRule+note;
 let snapshot,kind='increases',lastEvents,expiry;
 const marked=new Set();
 function acknowledge(){
   for(const key of monitor.pending.keys())marked.add(key);
   monitor.read();
 }
 d.addEventListener('close',()=>marked.clear());
 try{
   const saved=localStorage.getItem('seismosphere-activity-period');
   if(['1','6','24'].includes(saved))period.value=saved;
 }catch{}
 function badge(){
   const count=monitor.pending.size,hasNew=count>0;
   const title='Seismic activity · '+snapshot.increases.length+' increases · '+snapshot.significant.length+' M4.5+ · '+count+' new';
   launch.setAttribute('aria-label',title);launch.title=title;
   launch.querySelector('span').textContent=hasNew?String(count):'';
   mobile.toggleAttribute('data-activity',hasNew);
   if(hasNew)mobile.setAttribute('aria-label','Events · '+count+' new activity notices');
   else mobile.removeAttribute('aria-label');
   const message=hasNew?count+' new seismic activity '+(count===1?'notice':'notices'):'';
   if(notice.textContent!==message)notice.textContent=message;
 }
 function stop(){
   clearTimeout(expiry);monitor.reset();marked.clear();snapshot=null;lastEvents=null;
   if(d.open)d.close();
   launch.hidden=true;notice.textContent='';
   mobile.removeAttribute('data-activity');mobile.removeAttribute('aria-label');
   list.replaceChildren();
 }
 function inspect(row){
   if(!current())return;
   d.close();selectEvent(row);
 }
 function current(){
   if(snapshot&&snapshot.asOf===state.asOf&&lastEvents===state.events&&state.live&&!state.future&&
      !state.catalogError&&Date.now()<=Math.min(snapshot.feed.generated,snapshot.feed.fetchedAt,snapshot.asOf)+900000)return true;
   stop();return false;
 }
 function cards(){
   if(!snapshot)return;
   const {hours,asOf}=snapshot;
   find('.activity-period small').textContent='Ending '+stamp(asOf);
   for(const b of tabs){
     const name=b.dataset.kind;
     b.setAttribute('aria-pressed',String(kind===name));
     b.textContent=(name==='increases'?'Cell increases':'M4.5+')+' · '+snapshot[name].length;
     b.toggleAttribute('data-new',snapshot[name].some(item=>marked.has(item.key??item.id)));
   }
   find('.activity-key').textContent=kind==='increases'?
    'Previous '+hours+'h → latest '+hours+'h · 2° cells with 5+ earthquakes and at least twice the previous count. All regions before filters.':
    'Newest first · all USGS earthquakes of M4.5 or above in the latest '+hours+'h, before display filters.';
   const isNew=item=>marked.has(item.key??item.id);
   const items=snapshot[kind].slice().sort((a,b)=>Number(isNew(b))-Number(isNew(a)));
   const active=document.activeElement?.dataset.focus;
   const scrollTop=list.scrollTop;
   list.replaceChildren();
   if(!items.length)list.append(el('p',kind==='increases'?'No cells meet both criteria for this interval.':'No matching earthquakes in this interval.'));
   for(const item of items){
     if(kind==='significant'){
       const b=el('button','','activity-quake');
       b.style.setProperty('--tone',eventColor(item,'magnitude'));
       b.dataset.focus=item.id;
       b.append(el('b','M'+item.mag.toFixed(1)),el('strong',item.place||item.id),el('small',stamp(item.time)+' · '+item.depth.toFixed(1)+' km deep'));
       if(isNew(item))b.querySelector('strong').prepend(el('em','New'));
       b.onclick=()=>inspect(item);list.append(b);continue;
     }
     const {latest,early,late,peak,center,histogram}=item;
     const name=region(center)||latest.place||item.key;
     const card=el('article',''),spark=el('div','','activity-spark');
     const title=el('h3',name),counts=el('b',early+' → '+late);
     if(isNew(item))title.prepend(el('em','New'));
     const detail=el('small','Latest '+stamp(latest.time)+' · Peak M'+peak.mag.toFixed(1));
     const max=Math.max(...histogram);
     spark.setAttribute('role','img');
     spark.setAttribute('aria-label','Earthquakes per '+hours*5+' minutes, oldest first. '+histogram.join(', '));
     histogram.forEach((value,i)=>{
       const bar=el('i','');
       bar.style.height=(value?Math.max(6,100*value/max):2)+'%';
       bar.title=stamp(snapshot.start+(i+1)*hours*300000)+' · '+value;
       spark.append(bar);
     });
     const buttons=el('div','','activity-actions');
     const replay=el('button','3D replay','secondary'),last=el('button','Latest M'+latest.mag.toFixed(1)+' ↗','secondary');
     replay.hidden=!earth?.relief;replay.dataset.focus=item.key;last.dataset.focus='last'+item.key;
     replay.onclick=()=>{
       if(!current()||!snapshot.increases.includes(item))return;
       const saved=activityReplay(snapshot,item);
       openTerrain(earth,swarmTerrainCenter(saved,name),saved.events,saved.asOf,{activity:saved});
     };
     last.onclick=()=>inspect(latest);
     buttons.append(replay,last);
     card.append(title,counts,el('small',item.south+'° to '+(item.south+2)+'° lat · '+item.west+'° to '+(item.west+2)+'° lon'),spark,detail,buttons);
     list.append(card);
   }
   list.scrollTop=scrollTop;
   if(active)[...list.querySelectorAll('button')].find(b=>b.dataset.focus===active)?.focus({preventScroll:true});
 }
 function update(label){
   if(label.startsWith('SYNCING')){
     if(snapshot&&(state.events!==lastEvents||state.asOf!==snapshot.asOf))launch.hidden=true;
     return;
   }
   if(label!=='LIVE DATA'){stop();return;}
   const hours=Number(period.value);
   if(snapshot&&!launch.hidden&&snapshot.asOf===state.asOf&&lastEvents===state.events&&snapshot.hours===hours&&
      snapshot.feed.fetchedAt===state.status.feed.fetchedAt&&snapshot.feed.generated===state.status.feed.generated&&!state.status.feed.error)return;
   snapshot=activitySnapshot(state,hours);
   if(!snapshot){stop();return;}
   lastEvents=state.events;
   clearTimeout(expiry);
   expiry=setTimeout(stop,Math.max(1,Math.min(snapshot.feed.generated,snapshot.feed.fetchedAt,snapshot.asOf)+900001-Date.now()));
   monitor.update(snapshot);launch.hidden=false;
   if(d.open){
     if(!document.querySelector('#terrain-inspector[open]'))acknowledge();
     cards();
   }
   badge();
 }
 period.onchange=()=>{
   marked.clear();
   try{localStorage.setItem('seismosphere-activity-period',period.value);}catch{}
   update('LIVE DATA');list.scrollTop=0;
 };
 for(const tab of tabs)tab.onclick=()=>{kind=tab.dataset.kind;cards();list.scrollTop=0;};
 find('header button').onclick=()=>d.close();
 launch.onclick=()=>{
   if(!current())return;
   kind=(!snapshot.increases.length&&snapshot.significant.length)||
     (monitor.pending.size&&![...monitor.pending.keys()].some(k=>snapshot.increases.some(c=>c.key===k)))?'significant':'increases';
   acknowledge();badge();cards();d.showModal();list.scrollTop=0;
 };
 return update;
}
