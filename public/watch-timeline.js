import {filterWatches,futureWatches,watchFilterText} from './workspace-commands.js';

const hour=3600000;
const stamp=t=>new Date(t).toISOString().slice(0,16).replace('T',' ');

// Construct intervals at real opening/closing times. Sampling daily buckets
// would miss short windows or count drafts superseded by frozen watches.
export function watchWindows(state,anchor){
 const {analysis,asOf,issuedWatches,watchFilter,track}=state;
 const provider=state.status?.config.catalogProvider;
 if(!analysis||analysis.asOf!==asOf||!provider||track||(!state.live&&!state.future))return null;
 const end=anchor+240*hour;
 if(asOf>=end||asOf<anchor)return null;
 const times=new Set([asOf,end]);
 const issued=issuedWatches.filter(f=>f.validUntil>asOf&&f.validFrom<end&&f.issuedAt<=asOf);
 for(const f of [...analysis.candidates,...issued]){
   for(const time of [f.validFrom,f.validUntil])if(time>asOf&&time<end)times.add(time);
 }
 const ticks=[...times].sort((a,b)=>a-b),segments=[];
 for(let i=0;i<ticks.length-1;i++){
   const start=ticks[i],until=ticks[i+1];
   const active=filterWatches(futureWatches(analysis.candidates,issued,start,asOf,provider),watchFilter);
   const frozen=active.filter(f=>f.id).length;
   segments.push({start,until,frozen,drafts:active.length-frozen});
 }
 const at=time=>time<=asOf||time>end?[]:
  filterWatches(futureWatches(analysis.candidates,issued,time,asOf,provider),watchFilter);
 return {at,segments,asOf,anchor,end,provider,filter:watchFilterText(watchFilter),ledger:!!state.ledgerLoaded};
}

export function windowBands(schedule,size){
 const peak=Math.max(1,...schedule.segments.map(s=>s.frozen+s.drafts));
 const x=t=>size*(.75+(t-schedule.anchor)/(960*hour));
 const band=(field,color)=>{
   const d=schedule.segments.map(s=>{
     if(!s[field])return '';
     const y=19-(field==='frozen'?0:s.frozen*17/peak);
     return 'M'+x(s.start)+' '+y+'H'+x(s.until)+'v-'+(s[field]*17/peak)+'H'+x(s.start)+'Z';
   }).join('');
   const id='window-'+field;
   return '<linearGradient id="'+id+'" x2="0%" y2="100%"><stop stop-color="'+color+'" stop-opacity=".76"/><stop offset="1" stop-color="'+color+'" stop-opacity=".14"/></linearGradient>'+
     '<path fill="url(#'+id+')" stroke="'+color+'" stroke-width=".65" vector-effect="non-scaling-stroke" d="'+d+'"/>';
 };
 return '<g data-watch-bands><rect fill="#b49aff" opacity=".08" x="'+x(schedule.asOf)+'" width="'+(size-x(schedule.asOf))+'" height="20"/>'+
   band('frozen','#ffbf69')+band('drafts','#b89aff')+'</g>';
}

export function setupWatchTimeline(state,go,region){
 const summary=document.getElementById('window-summary');
 summary.querySelector('[data-return-live]').onclick=()=>{
   document.querySelector('[data-mobile="earth"]').click();
   document.getElementById('go-live').click();
 };
 const panel=document.getElementById('time-panel');
 const toggle=document.getElementById('time-windows'),view=document.getElementById('window-view');
 const options=document.getElementById('time-options');
 const range=view.querySelector('input'),list=view.querySelector('ol');
 const heading=view.querySelector('output'),note=view.querySelector('small');
 const reset=view.querySelector('[data-show-hour]');
 const fmt=n=>n.toFixed(1);
 let schedule;
 function select(hours,watch){
   if(!schedule||schedule.asOf!==state.asOf)return;
   if(panel.matches(':popover-open'))panel.hidePopover();
   go(hours,watch);
 }
 function show(){
   if(!schedule)return;
   const h=range.valueAsNumber,time=schedule.anchor+h*hour;
   const watches=schedule.at(time);
   heading.textContent=stamp(time)+' UTC';
   reset.textContent='Show on Earth · +'+h+'h';
   range.setAttribute('aria-valuetext',heading.textContent);
   note.textContent=schedule.provider+' · '+schedule.filter+' · Cutoff '+stamp(schedule.asOf)+' UTC'+
     (schedule.ledger?'':' · Frozen watches unavailable');
   renderRows(view,watches,time,h);
 }
 function renderRows(container,watches,time,h){
   const countdown=container===summary;
   const list=container.querySelector('ol');
   const frozen=watches.filter(f=>f.id).length;
   container.querySelector('[data-frozen]').textContent=schedule.ledger?frozen+' frozen':'Frozen unavailable';
   container.querySelector('[data-drafts]').textContent=(watches.length-frozen)+' drafts';
   const scroll=list.scrollTop,focus=list.contains(document.activeElement)?document.activeElement.dataset.windowId:null;
   list.replaceChildren();
   for(const f of watches){
     const item=document.createElement('li'),button=document.createElement('button');
     const title=document.createElement('b'),detail=document.createElement('span'),window=document.createElement('span');
     title.textContent=region(f);
     detail.textContent=(f.id?'Frozen':'Draft')+' · M'+fmt(f.magnitude.min)+'–'+fmt(f.magnitude.max)+' · '+f.radiusKm+' km';
     window.textContent=stamp(f.validFrom)+' → '+stamp(f.validUntil)+' UTC';
     const track=document.createElement('i'),fill=document.createElement('i'),cursor=document.createElement('i');
     const pct=t=>Math.max(0,Math.min(100,(t-schedule.anchor)/(240*hour)*100));
     fill.style.left=pct(f.validFrom)+'%';
     fill.style.width=(pct(f.validUntil)-pct(f.validFrom))+'%';
     cursor.style.left=pct(time)+'%';
     if(countdown){
       const left=f.validUntil-time;
       const hours=Math.floor(left/hour);
       const minutes=Math.floor(left/60000)%60;
       window.textContent=(hours?hours+'h ':'')+(minutes?minutes+'m ':hours?'':'<1m ')+'left · '+stamp(f.validUntil).slice(5)+' UTC';
       fill.style.left='0';
       fill.style.width=100*left/(f.validUntil-f.validFrom)+'%';
       track.append(fill);
     }else track.append(fill,cursor);
     button.dataset.windowId=f.id??f.key;
     button.className=f.id?'frozen':'draft';
     button.append(title,detail,track,window);
     button.onclick=()=>select(h,f);
     item.append(button);list.append(item);
     if(button.dataset.windowId===focus)button.focus({preventScroll:true});
   }
   list.scrollTop=scroll;
   container.querySelector('[data-empty]').hidden=!!watches.length;
 }
 function expand(open){
   options.hidden=open;view.hidden=!open;
   toggle.textContent=open?'‹ Playback controls':'Explore watch windows ↗';
   toggle.setAttribute('aria-expanded',String(open));
   if(open){
     range.value=state.future?Math.round((state.displayTime-schedule.anchor)/hour):24;
     show();panel.scrollTop=0;
   }
 }
 toggle.onclick=()=>expand(view.hidden);
 panel.addEventListener('beforetoggle',e=>{if(e.newState==='closed')expand(false);});
 range.oninput=()=>{show();list.scrollTop=0;};
 reset.onclick=()=>select(range.valueAsNumber);
 return data=>{
   schedule=data;
   document.body.classList.toggle('future-view',!!data&&state.future);
   toggle.hidden=!data;
   if(!data){expand(false);return;}
   range.min=Math.floor((data.asOf-data.anchor)/hour)+1;
   const min=Number(range.min);
   const axis=view.querySelectorAll('.window-axis span');
   axis[0].textContent='+'+min+'h';
   axis[1].textContent='+'+Math.round((min+240)/2)+'h';
   if(state.future){
     const time=state.displayTime;
     summary.querySelector('strong').textContent=stamp(time)+' UTC';
     const watches=data.at(time).sort((a,b)=>a.validUntil-b.validUntil);
     renderRows(summary,watches,time,(time-data.anchor)/hour);
   }
   if(!view.hidden)show();
 };
}
