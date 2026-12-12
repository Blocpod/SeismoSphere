import {freshCatalog} from './live-events.js';

const utc=t=>Number.isFinite(t)?new Date(t).toISOString().slice(0,19).replace('T',' ')+' UTC':'Unavailable';
export function catalogDetails(state,now=Date.now()){
 const {feed={},config={}}=state.status??{};
 const imported=config.catalogProvider==='EMSC';
 let newest=null;
 for(const e of state.events){
  if(e.type==='earthquake'&&Number.isFinite(e.time)&&e.time<=state.asOf&&(!newest||newest.time<e.time))newest=e;
 }
 const rows=[['Workspace cutoff',utc(state.asOf)]];
 if(!imported)rows.push(['USGS generated',utc(feed.generated)],['Host received',utc(feed.fetchedAt)]);
 if(!state.future)rows.push(['Latest earthquake',newest?utc(newest.time):'None in this catalog']);
 let note;
 if(state.future)note='This view shows model hypotheses. Return to live Earth for current observations.';
 else if(!state.live)note='Replay uses the chosen cutoff. A refresh leaves that cutoff in place.';
 else if(imported)note='EMSC uses imported records. Choose USGS in Settings for automatic live updates.';
 else if(state.catalogError||feed.error){
  note=state.catalogError||feed.error;
  if(/^(Failed to fetch|Load failed|NetworkError)/i.test(note))note='Could not reach the host. Check your connection to SeismoSphere and retry.';
 }
 else if(!Number.isFinite(feed.fetchedAt))note='Waiting for the first successful USGS download.';
 else if(!freshCatalog(feed,now))note='This catalog is outside the 15-minute freshness window. Saved observations remain available.';
 else note='The host checks USGS every five minutes. The latest origin time can be earlier than the feed timestamp.';
 return {rows,note,imported,event:state.future?null:newest};
}

export function setupCatalogDetails({state,refresh,viewer,renderCatalogBadge,onStale}){
 const button=document.querySelector('#feed-status'),dialog=document.createElement('dialog');
 dialog.id='catalog-details';dialog.setAttribute('aria-labelledby','catalog-title');
 dialog.innerHTML=`<div class="dialog-heading"><div><span class="eyebrow">EARTHQUAKE CATALOG</span>
  <h2 id="catalog-title"></h2></div><button class="icon-btn" aria-label="Close catalog status">×</button></div>
  <div class="catalog-body"><div class="catalog-latest"><strong></strong><span></span></div>
  <dl></dl><p role="status"></p><button class="primary full"></button></div>`;
 document.body.append(dialog);
 const find=s=>dialog.querySelector(s),retry=find('.primary'),latest=find('.catalog-latest');
 find('.icon-btn').onclick=()=>dialog.close();
 let label='',busy=false,expiry;
 function show(){
  const {rows,event,imported,note}=catalogDetails(state);
  const provider=imported?'EMSC':'USGS';
  find('h2').textContent=label;
  latest.hidden=!event;
  if(event){
   latest.querySelector('strong').textContent='M'+event.mag.toFixed(1)+' · '+(event.place||event.id);
   latest.querySelector('span').textContent=provider+' · Latest in catalog before display filters · '+event.depth.toFixed(1)+' km deep';
  }
  const list=find('dl');list.replaceChildren();
  for(const [name,value] of rows){
   const term=document.createElement('dt'),detail=document.createElement('dd');
   term.textContent=name;detail.textContent=value;list.append(term,detail);
  }
  const waiting=busy||label.startsWith('SYNCING');
  find('p').textContent=waiting?'Checking the catalog. Saved observations remain available.':note;
  retry.hidden=!state.live||imported;
  retry.disabled=waiting;
  retry.textContent=waiting?'Updating…':viewer?'Reload from host':'Refresh now';
 }
 retry.onclick=async()=>{
  busy=true;show();
  try{await refresh();}finally{busy=false;show();}
 };
 button.onclick=()=>{renderCatalogBadge();show();dialog.showModal();};
 return value=>{
  label=value;
  clearTimeout(expiry);
  if(label==='LIVE DATA'){
   const {generated,fetchedAt}=state.status.feed;
   const deadline=Math.min(generated,fetchedAt)+900001;
   expiry=setTimeout(()=>renderCatalogBadge(),Math.max(1,deadline-Date.now()));
  }else if(!label.startsWith('SYNCING'))onStale();
  if(dialog.open)show();
  button.setAttribute('aria-label',label+' · Earthquake catalog status');
 };
}
