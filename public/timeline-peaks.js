import {eventColor} from './event-colors.js';
import {terrain} from './watch-map.js';
import {canVisit} from './surface-markers.js';

const hour=3600000;
const utc=t=>new Date(t).toISOString().slice(0,19).replace('T',' ')+' UTC';
const mag=e=>'M'+e.mag.toFixed(1);

// One retained event per histogram bin. Use actual origin times for the pins,
// including the two ends of the interval, independent of histogram height.
export function peakRows(activity,anchor,deep=false){
 const rows=[];
 const events=deep?activity.deepest:activity.strongest;
 events.forEach((event,i)=>{
   if(!canVisit(event))return;
   rows.push({event,count:activity.bins[i],i,offset:((event.time-anchor)/hour+720)/960});
 });
 return rows.sort((a,b)=>(deep?b.event.depth-a.event.depth:b.event.mag-a.event.mag)||
   b.event.time-a.event.time||a.event.id.localeCompare(b.event.id));
}

export function peakPins(rows,width,occupied,diameter){
 const slots=occupied.slice(),pins=[];
 for(const row of rows){
   const x=row.offset*width;
   if(x<diameter/2||x>width-diameter/2||slots.some(([a,b])=>x+diameter/2>a&&x-diameter/2<b))continue;
   slots.push([x-diameter/2,x+diameter/2]);
   pins.push(row);
   if(pins.length===9)break;
 }
 return pins.sort((a,b)=>a.offset-b.offset);
}

export function setupTimelinePeaks({earth,state,playing,inspect,replay}){
 const $=id=>document.getElementById(id);
 const ticks=document.querySelector('.timeline-ticks'),panel=$('time-panel');
 const launch=document.createElement('button');
 launch.id='time-peaks';launch.textContent='Explore earthquake peaks ↗';launch.hidden=true;
 $('time-sequences').before(launch);
 const rail=document.createElement('div');
 rail.id='peak-rail';
 ticks.after(rail);
 const dialog=document.createElement('dialog');
 dialog.id='peak-picker';
 dialog.setAttribute('aria-labelledby','peak-title');
 dialog.innerHTML=`
  <header><div><small></small><h2 id="peak-title">Earthquake peaks</h2></div>
   <button class="icon-btn" aria-label="Close earthquake peaks" autofocus>×</button></header>
  <div class="peak-tabs"><button aria-pressed="true">By magnitude</button><button aria-pressed="false">Deep · &gt;300 km</button></div>
  <p></p>
  <div class="peak-focus">
   <canvas width="288" height="216" aria-hidden="true"></canvas>
   <div><strong></strong><span></span><time></time><small></small></div>
  </div>
  <div class="peak-actions"><button>Locate</button><button>At origin</button><button>As received</button></div>
  <small class="peak-policy">At origin uses the revised catalog. As received replays only records saved here when this revision arrived.</small>
  <div class="peak-list" role="group" aria-label="Choose an earthquake"></div>`;
 document.body.append(dialog);
 const find=s=>dialog.querySelector(s);
 const list=find('.peak-list'),focus=find('.peak-focus'),canvas=find('canvas');
 const tabs=Array.from(dialog.querySelectorAll('.peak-tabs button'));
 const [locate,origin,receipt]=dialog.querySelectorAll('.peak-actions button');
 let data,rows,choice,deep=false;
 function valid(){
   return data&&!state.future&&state.events===data.events&&state.asOf===data.cutoff&&
     !$('workspace').hasAttribute('data-rewinding');
 }
 function go(mode){
   const event=choice?.event;
   if(!event||!valid())return;
   dialog.close();
   if(mode)replay(event,mode,inspect);
   else inspect(event);
 }
 locate.onclick=()=>go();
 origin.onclick=()=>go('catalog-replay');
 receipt.onclick=()=>go('strict');
 find('header button').onclick=()=>dialog.close();
 function choose(row){
   choice=row;
   focus.hidden=find('.peak-actions').hidden=!row;
   find('.peak-policy').hidden=!row||!earth;
   if(!row)return;
   const {event:e,count}=row,color=eventColor(e,deep?'depth':'magnitude');
   focus.style.setProperty('--ink',color);
   find('.peak-focus strong').textContent=e.place||e.id;
   find('.peak-focus span').textContent=mag(e)+' · '+e.depth.toFixed(1)+' km deep';
   find('time').dateTime=new Date(e.time).toISOString();
   find('time').textContent=utc(e.time);
   find('.peak-focus small').textContent=e.id+' · '+count+' in bin';
   receipt.disabled=!Number.isFinite(e.observedAt)||e.observedAt<e.time||e.observedAt>data.cutoff;
   receipt.title=receipt.disabled?'No receipt within this cutoff':utc(e.observedAt);
   origin.hidden=receipt.hidden=!earth;
   const grid=earth?.relief?.grid;
   canvas.hidden=!grid;
   if(grid){
     const ctx=canvas.getContext('2d'),x=canvas.width/2,y=canvas.height/2;
     terrain(ctx,e,5,grid);
     ctx.save();
     for(const r of [8,21,39]){
       ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);
       ctx.strokeStyle='#021025b3';ctx.lineWidth=6;ctx.stroke();
       ctx.strokeStyle=color;ctx.lineWidth=3;ctx.stroke();
     }
     ctx.fillStyle='#fff';ctx.fillRect(x-3,y-3,6,6);ctx.restore();
   }
   list.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed','false');
   const selected=list.children[rows.indexOf(row)];
   selected.setAttribute('aria-pressed','true');
   list.scrollTop=selected.offsetTop-(list.clientHeight-selected.offsetHeight)/2;
 }
 function populate(initial){
   find('header small').textContent=data.provider+' · THROUGH '+utc(data.cutoff);
   rows=peakRows(data.activity,data.anchor,deep);
   tabs.forEach((b,i)=>b.setAttribute('aria-pressed',String(!!i===deep)));
   const size=960/data.activity.bins.length;
   find('p').textContent=rows.length?(deep?'Deepest':'Strongest')+' earthquake in each '+size+'h bin, before display filters.':'No matching earthquakes in the loaded interval.';
   list.replaceChildren();
   for(const row of rows){
     const e=row.event,b=document.createElement('button');
     b.dataset.peakId=e.id;
     b.innerHTML='<b></b><span></span><time></time>';
     b.style.setProperty('--ink',eventColor(e,deep?'depth':'magnitude'));
     b.firstChild.textContent=deep?Math.round(e.depth)+' km':mag(e);
     b.children[1].textContent=e.place||e.id;
     b.lastChild.textContent=utc(e.time).slice(5,16);
     b.title=utc(e.time)+' · '+e.id;
     b.setAttribute('aria-pressed','false');
     b.onclick=()=>choose(row);
     list.append(b);
   }
   choose(rows.find(r=>r.event.id===initial?.id)??rows[0]);
 }
 tabs.forEach((b,i)=>b.onclick=()=>{deep=!!i;populate();});
 function open(event){
   if(!valid())return;
   playing(false);
   if(panel.matches(':popover-open'))panel.hidePopover();
   deep=false;
   dialog.showModal();populate(event);
 }
 launch.onclick=()=>open();
 function draw(){
   rail.replaceChildren();
   if(!data||state.future)return;
   const bounds=rail.getBoundingClientRect();
   if(!bounds.width)return;
   const occupied=[];
   for(const b of ticks.children){
     const r=b.getBoundingClientRect();
     if(r.width)occupied.push([r.left-bounds.left-4,r.right-bounds.left+4]);
   }
   const pins=peakPins(data.rows,bounds.width,occupied,innerWidth<=1024?44:32);
   for(const {event:e,offset} of pins){
     const b=document.createElement('button');
     b.dataset.peakId=e.id;
     b.style.left=offset*100+'%';
     b.style.setProperty('--ink',eventColor(e,'magnitude'));
     b.title=mag(e)+' · '+(e.place||e.id)+' · '+utc(e.time);
     b.setAttribute('aria-label','Inspect peak '+b.title);
     b.onclick=()=>open(e);
     rail.append(b);
   }
 }
 new ResizeObserver(draw).observe(rail);
 return {update(activity,anchor){
   const refresh=dialog.open&&state.live&&data?.events!==state.events;
   if(dialog.open&&!valid()&&!refresh)dialog.close();
   data=state.future?null:{activity,anchor,cutoff:state.asOf,events:state.events,
     provider:state.status?.config.catalogProvider??'Catalog',rows:peakRows(activity,anchor)};
   launch.hidden=!data?.rows.length;
   if(refresh){
     if(launch.hidden)dialog.close();
     else {
       const focused=list.contains(document.activeElement);
       populate(choice?.event);
       if(focused)list.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
     }
   }
   draw();
 }};
}
