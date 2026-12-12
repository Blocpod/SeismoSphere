export function freshCatalog(feed,now=Date.now()){
 return feed?.status==='live'&&[feed.generated,feed.fetchedAt].every(t=>Number.isFinite(t)&&t<=now&&now-t<=900000);
}

const identities=e=>[e.id,...e.aliases??[]];
const byStrength=(a,b)=>b.mag-a.mag||b.time-a.time;

// Session-local arrival detection: revisions and the initial catalog are not new events.
export class LiveEventTracker {
 constructor(){this.reset();}
 reset(){this.started=null;this.seen=new Set();this.pending=[];this.previous=null;}
 get current(){return this.pending[0]??null;}
 update(events,{live,provider,now,feed,triggerDepth,minMagnitude,strictDepth=false}){
  if(!live||provider!=='USGS'){this.reset();return [];}
  if(!freshCatalog(feed,now)){this.pending=[];return [];}
  const prior=this.previous;
  if(prior&&(now<prior.now||now-prior.now>900000||feed.generated<prior.generated||feed.fetchedAt<prior.fetchedAt))this.reset();
  this.previous={now,generated:feed.generated,fetchedAt:feed.fetchedAt};
  this.started??=now;
  const active=new Map(),arrivals=[];
  for(const [index,row] of this.pending.entries())for(const id of identities(row))active.set(id,index);
  const retained=[];
  for(const event of events){
    if(!event.id||event.provider&&event.provider!==provider)continue;
    const ids=identities(event),known=ids.some(id=>this.seen.has(id));
    for(const id of ids)this.seen.add(id);
    if(event.type!=='earthquake'||event.status==='deleted'||!(event.time>this.started&&event.time<=now)||
       !Number.isFinite(event.mag)||!Number.isFinite(event.depth)||(strictDepth?event.depth<=triggerDepth:event.depth<triggerDepth)||event.mag<minMagnitude)continue;
    if(!known)arrivals.push(event);
    else if(active.size){
      const id=ids.find(key=>active.has(key));
      if(id)retained[active.get(id)]=event;
    }
  }
  arrivals.sort(byStrength);
  this.pending=triggerDepth===-Infinity?[]:[...retained.filter(Boolean),...arrivals];
  return arrivals;
 }
}
// Only newly observed earthquakes in a fresh live session get an arrival
// animation. Keep this independent of the opt-in deep earthquake notices.
export function liveMarkerArrivals(tracker,s){
 const {feed,config}=s.status;
 if(!s.live||s.future||s.catalogError||feed?.error||!freshCatalog(feed,s.asOf)){
  tracker.reset();
  return [];
 }
 const arrivals=tracker.update(s.events,{live:true,provider:config.catalogProvider,now:s.asOf,feed,triggerDepth:-Infinity,minMagnitude:-Infinity});
 return arrivals.filter(e=>s.asOf-e.time<=900000);
}
export function setupLiveEvents({getState,selectEvent,onArrivals,targets}){
 const markerTracker=new LiveEventTracker();
 const tracker=new LiveEventTracker(),setting=document.createElement('label');setting.className='check';
 const toggle=document.createElement('input');toggle.type='checkbox';toggle.id='live-event-notices';
 setting.append(toggle,document.createTextNode('Show new source earthquake notices on this device'));
 const help=document.createElement('p');help.className='muted';help.textContent='Checks USGS observations against your trigger depth and minimum magnitude while Live Earth is open. Notices begin with the next new earthquake. Initial catalogs, revisions and replay are excluded. These are research notices only.';
 document.querySelector('#settings-form').after(setting,help);
 try{toggle.checked=localStorage.getItem('seismosphere-live-notices')==='true';}catch{}
 const panel=document.createElement('section');panel.className='live-event-notice panel';panel.hidden=true;panel.setAttribute('aria-label','New source earthquake');
 panel.innerHTML=`<header><strong role="status"></strong><button data-hide aria-label="Dismiss this observation">×</button></header>
   <select aria-label="New USGS source earthquakes"></select><p></p>
   <footer><button class="secondary" data-inspect>Inspect depth</button><button class="primary" data-tour></button></footer>`;
 const badge=document.createElement('button');
 badge.className='live-source-count';badge.hidden=true;
 document.querySelector('#workspace').append(panel,badge);
 const find=s=>panel.querySelector(s),picker=find('select'),tour=find('[data-tour]');
 let active,collapsed=false;
 const hide=()=>{tracker.reset();active=null;panel.hidden=badge.hidden=true;};
 function paint(){
   const rows=tracker.pending;
   if(!rows.length){active=null;panel.hidden=badge.hidden=true;return;}
   active=rows.find(e=>e.id===active?.id||e.aliases?.includes(active?.id))??tracker.current;
   panel.hidden=collapsed;badge.hidden=!collapsed;
   badge.textContent=rows.length+' new · USGS ↗';
   const title='USGS · '+rows.length+' new '+(rows.length===1?'observation':'observations');
   if(find('strong').textContent!==title)find('strong').textContent=title;
   picker.replaceChildren(...rows.map(e=>new Option('M'+e.mag.toFixed(1)+' · '+(e.place||e.id),e.id)));
   picker.value=active.id;
   const count=targets(active);
   const utc=new Date(active.time).toISOString().slice(5,19).replace('T',' ')+' UTC';
   find('p').textContent=active.depth.toFixed(1)+' km deep · '+utc+' · '+(count?count+' model target'+(count===1?'':'s'):'No visible model targets');
   tour.hidden=!count;tour.textContent='3D path tour';
 }
 picker.onchange=()=>{active=tracker.pending.find(e=>e.id===picker.value);paint();};
 badge.onclick=()=>{collapsed=false;update();if(!panel.hidden)picker.focus();};
 function handle(action){
   const previous=active;
   update();
   if(!active||active.id!==previous?.id||['time','mag','depth','lat','lon'].some(k=>previous[k]!==active[k]))return;
   const event=active;
   tracker.pending=tracker.pending.filter(e=>e!==event);
   active=null;collapsed=action!=='dismiss';paint();
   if(action!=='dismiss')selectEvent(event,action==='tour');
   else if(!panel.hidden)picker.focus();
 }
 find('[data-hide]').onclick=()=>handle('dismiss');
 find('[data-inspect]').onclick=()=>handle('inspect');
 tour.onclick=()=>handle('tour');
 toggle.onchange=()=>{hide();try{localStorage.setItem('seismosphere-live-notices',String(toggle.checked));}catch{}update();};
 function update(){
  const s=getState(),feed=s.status?.feed,config=s.status?.config;
  if(!toggle.checked||!s.live||s.future||s.catalogError||feed?.error||!freshCatalog(feed))return hide();
  const arrivals=tracker.update(s.events,{live:true,provider:config.catalogProvider,now:Date.now(),feed,triggerDepth:config.triggerDepth,minMagnitude:config.minMagnitude,strictDepth:true});
  if(arrivals.length)collapsed=!!document.querySelector('#selection:not([hidden]),#quake-tour:not([hidden]),.orbit-group:not([hidden])');
  paint();
 }
 return {hide,repaint:paint,update(){
  update();
  onArrivals?.(liveMarkerArrivals(markerTracker,getState()));
 }};
}
