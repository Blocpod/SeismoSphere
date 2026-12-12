import {volcanoTerrainCenter} from './terrain-profile.js';
import {activeReceipt,aviationColors,volcanoSequence} from './volcano-animation-state.js';
import * as THREE from 'three';
import {unit} from './fault-geometry.js';
const utc=time=>new Date(time).toISOString().slice(0,19).replace('T',' ')+' UTC';
const label={change:'Status changed',baseline:'First observation',notice:'Notice updated',report:'Weekly report'};
const heading=entry=>entry.source==='USGS'?'USGS · '+label[entry.kind]:'Smithsonian / USGS · Weekly report';
function summary(entry){
 if(entry.source!=='USGS')return [entry.period,entry.category].filter(Boolean).join(' · ')||'See saved publication';
 const change=field=>entry.previous&&entry.previous[field]!==entry[field]?entry.previous[field]+' → '+entry[field]:entry[field];
 return 'Ground '+change('ground')+' · Aviation '+change('aviation');
}
function node(tag,text,className){
 const el=document.createElement(tag);
 el.textContent=text;
 if(className)el.className=className;
 return el;
}
function sourceCard(entry,actions){
 const details=document.createElement('details');
 details.className='volcano-record';
 details.dataset.kind=entry.kind;
 const title=document.createElement('summary');
 title.append(node('span',heading(entry),'eyebrow'),node('strong',summary(entry)),node('small','Received '+utc(entry.at)));
 const published=entry.source==='USGS'?entry.noticeTime:entry.publishedAt;
 details.append(title,node('p',published?'Source date '+utc(published):'Source date unavailable','muted'));
 const download=node('a','Saved source ↓','secondary');
 download.href='/api/'+(entry.source==='USGS'?'volcano-status':'weekly-volcanoes')+'-export?id='+encodeURIComponent(entry.id)+'&raw=1';
 download.download='';
 actions.append(download);
 details.append(actions,node('blockquote',entry.text||'No text supplied in the source record.'));
 return details;
}

// A fixed-size symbol stays legible even when the live layers are filtered.
function receiptMarker(earth,entry){
 const marker=earth.ring(entry,200,0xffffff,1.022,.95);
 marker.userData.volcanoObservation=entry;
 const color=entry.source==='USGS'?aviationColors[entry.aviation]??aviationColors.UNASSIGNED:0x66dcd0;
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(unit(entry).map(x=>x*1.025),3));
 const symbol=earth.surfacePoints(geometry,{map:earth.volcanoes.texture,
  color,alphaTest:.3,size:24,sizeAttenuation:false,transparent:true,depthWrite:false,toneMapped:false});
 symbol.renderOrder=8;
 marker.add(symbol);
 earth.selectionGroup.add(marker);
 return marker;
}

export function setupVolcanoHistory(earth,{api,getState,pause,showEarth,showSelection,showTerrain,toast}){
 const dialog=document.createElement('dialog');
 dialog.id='volcano-history';
 dialog.className='wide-dialog';
 dialog.setAttribute('aria-labelledby','volcano-history-name');
 dialog.innerHTML=`<div class="dialog-heading"><div><span class="eyebrow">VOLCANO ACTIVITY HISTORY</span><h2 id="volcano-history-name"></h2></div>
   <button class="icon-btn" aria-label="Close activity history">×</button></div>
   <p class="muted">Ordered by local receipt time. Gaps can include missed updates. Ground alerts and aviation colors are separate. Weekly reports are preliminary.</p>
   <div class="history-tabs"><button class="secondary" data-filter="all">All</button><button class="secondary" data-filter="change">Status changes</button><button class="secondary" data-filter="report">Weekly reports</button></div>
   <p role="status"></p><button class="primary full" id="play-volcano-history" hidden></button>
   <div class="history-list"></div>`;
 document.body.append(dialog);
 const list=dialog.querySelector('.history-list'),status=dialog.querySelector('[role=status]');
 const tabs=dialog.querySelectorAll('[data-filter]');
 const start=dialog.querySelector('#play-volcano-history');
 const loading=node('div','','receipt-loading');
 loading.hidden=true;
 const pending=node('span','');
 pending.setAttribute('role','status');
 const halt=node('button','Pause','secondary');
 loading.append(pending,halt);
 document.querySelector('#workspace').append(loading);
 let serial=0,replaying=false,timer,playing=false;
 function stop(){
   clearTimeout(timer);playing=false;
   halt.hidden=true;
   const play=document.querySelector('#volcano-replay [data-play]');
   if(play&&play.textContent==='Pause')play.textContent='Play';
 }
 halt.onclick=stop;
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
 document.addEventListener('pointerdown',event=>{
   if(playing&&event.target!==halt&&!event.target.closest('#volcano-replay [data-play]'))stop();
 },true);
 document.addEventListener('keydown',event=>{
   if(playing&&(event.key==='Escape'||event.target!==halt&&!event.target.closest('#volcano-replay [data-play]')))stop();
 },true);
 dialog.querySelector('.icon-btn').onclick=()=>dialog.close();
 dialog.onclose=()=>{serial++;list.replaceChildren();};
 async function replay(frames,index,origin,autoplay=false){
   if(replaying)return;
   const entry=frames[index];
   if(!entry)return;
   stop();
   playing=autoplay;
   replaying=true;
   const initial=dialog.open;
   if(initial){
     dialog.querySelectorAll('button:not(.icon-btn)').forEach(b=>b.disabled=true);
     dialog.scrollTop=0;
   }else{
     pending.textContent=`Loading observation ${index+1} of ${frames.length}…`;
     loading.hidden=false;
     halt.hidden=!playing;
     if(playing)halt.focus({preventScroll:true});
   }
   const ticket=serial;
   status.textContent='Loading Earth at the local receipt time…';
   let loaded=false;
   try{
     await showEarth(entry.at,()=>{
       if(ticket!==serial||initial&&!dialog.open||!activeReceipt(entry,getState()))return;
       if(initial){dialog.close();origin.close();}
       else if(document.querySelector('dialog[open]'))return;
       earth.setXray(false);
       const marker=receiptMarker(earth,entry);
       earth.focus(entry,1.55,false,{regional:true});
       const last=index===frames.length-1;
       if(last)stop();
       const inspect=()=>{
         pause();
         showSelection('<div id="volcano-replay"></div>');
         const panel=document.querySelector('#volcano-replay');
         const inspector=panel.closest('#selection');
         inspector.setAttribute('aria-label','Volcano observation at receipt');
         inspector.querySelector('.selection-header span').textContent='VOLCANO REPLAY';
         const card=sourceCard(entry,node('div','','instrument-downloads'));
         card.open=true;
         const title=card.querySelector('summary');
         title.querySelector('strong').remove();
         title.querySelector('small').remove();
         const band=node('div','','receipt-band');
         if(entry.source==='USGS'){
           for(const [field,name] of [['ground','Ground'],['aviation','Aviation']]){
             const old=entry.previous?.[field],value=entry[field];
             const cell=node('div','');
             cell.append(node('small',name),node('strong',value));
             if(field==='aviation')cell.querySelector('strong').style.color='#'+(aviationColors[value]??aviationColors.UNASSIGNED).toString(16).padStart(6,'0');
             if(old&&old!==value)cell.append(node('small','from '+old));
             band.append(cell);
           }
         }else band.append(node('strong',summary(entry)));
         panel.append(node('h2',entry.name));
         if(frames.length>1){
           const transport=node('div','','receipt-controls');
           const prev=node('button','‹','secondary'),next=node('button','›','secondary');
           const play=node('button',last?'Restart':playing?'Pause':'Play','secondary');
           play.dataset.play='';
           prev.setAttribute('aria-label','Previous saved observation');
           next.setAttribute('aria-label','Next saved observation');
           prev.disabled=index===0;next.disabled=last;
           prev.onclick=()=>replay(frames,index-1,origin);
           next.onclick=()=>replay(frames,index+1,origin);
           const schedule=()=>{
             clearTimeout(timer);
             timer=setTimeout(()=>{
               if(!playing||!activeReceipt(entry,getState())||document.hidden||!panel.isConnected||
                  inspector.hidden||marker.parent!==earth.selectionGroup||document.querySelector('dialog[open]'))return stop();
               replay(frames,index+1,origin,true);
             },3500);
           };
           play.onclick=()=>{
             if(playing)return stop();
             if(last)return replay(frames,0,origin,true);
             playing=true;play.textContent='Pause';schedule();
           };
           const count=node('span',`${index+1} / ${frames.length}`);
           transport.append(prev,play,next,count);
           const progress=node('progress','');
           progress.max=frames.length;progress.value=index+1;
           progress.setAttribute('aria-label','Saved observations in receipt order');
           panel.append(transport,progress);
           if(playing)schedule();
           panel.addEventListener('wheel',stop,{passive:true});
           panel.addEventListener('touchmove',stop,{passive:true});
         }
         const key=entry.source==='USGS'?'Triangle color shows the aviation code.':'Teal triangle marks a weekly report.';
         panel.append(band,node('p','Received '+utc(entry.at),'receipt-time'),card,node('p',key+' The white ring marks the location. Each step advances one saved observation. Gaps can include missed updates.','muted'));
         const close=inspector.querySelector('.close-selection');
         close.addEventListener('click',stop);
         (panel.querySelector('[data-play]')??close).focus({preventScroll:true});
       };
       marker.inspect=()=>{stop();inspect();};
       inspect();
       loaded=true;
     });
   }catch(e){if(dialog.open)status.textContent=e.message;else toast(e.message,true);}
   finally{
     loading.hidden=true;
     if(!loaded)stop();
     replaying=false;
     if(initial)dialog.querySelectorAll('button').forEach(b=>b.disabled=false);
   }
 }
 async function open(layer,v){
   stop();
   pause();
   const state=getState(),ticket=++serial;
   const asOf=state.live?Date.now():state.asOf;
   const query=new URLSearchParams({asOf});
   if(layer===earth.volcanoActivity)query.set('code',v.code);
   if(v.number)query.set('number',v.number);
   dialog.querySelector('h2').textContent=v.name;
   list.replaceChildren();
   start.hidden=true;start.onclick=null;
   status.textContent='Reading saved observations…';
   for(const tab of tabs){tab.disabled=true;tab.onclick=null;}
   dialog.showModal();
   dialog.scrollTop=0;
   try{
     if(state.future)throw new Error('Return to an observation time to view activity history.');
     const {entries}=await api('volcano-history?'+query);
     if(ticket!==serial||!dialog.open)return;
     const current=getState();
     if(current.future||!current.live&&current.asOf<asOf)throw new Error('The observation time changed. Reopen this history.');
     const render=filter=>{
       list.replaceChildren();
       for(const tab of tabs)tab.setAttribute('aria-pressed',String(tab.dataset.filter===filter));
       const rows=entries.filter(e=>filter==='all'||filter===e.kind);
       const frames=volcanoSequence(rows,asOf);
       start.hidden=frames.length<2;
       start.textContent=`Play ${frames.length} mapped observations · oldest first`;
       start.onclick=()=>replay(frames,0,layer.dialog,true);
       status.textContent=rows.length?rows.length+' saved '+(rows.length===1?'entry':'entries')+' through '+utc(asOf):'No matching entries were retained by this cutoff. This does not establish inactivity.';
       const positions=new Map(frames.map((entry,i)=>[entry,i]));
       for(const entry of rows){
         const actions=node('div','','instrument-downloads');
         if(positions.has(entry)){
           const button=node('button','Replay on Earth','primary');
           button.onclick=()=>replay(frames,positions.get(entry),layer.dialog);
           actions.append(button);
         }
         list.append(sourceCard(entry,actions));
       }
     };
     for(const tab of tabs){
       tab.disabled=false;
       tab.onclick=()=>render(tab.dataset.filter);
     }
     render('all');
   }catch(e){if(ticket===serial)status.textContent=e.message;}
 }
 earth.addVolcanoHistory=layer=>{
   const button=node('button','Activity history','secondary');
   button.classList.add('open-volcano-history');
   const selected=layer.selected;
   if(layer===earth.nasaVolcanoes){
    button.textContent='USGS & Smithsonian history';
    button.hidden=!selected.number;
   }
   button.onclick=()=>open(layer,selected);
   layer.detail.querySelector('h3').after(button);
   if(earth.relief&&Number.isFinite(selected.lat)&&Number.isFinite(selected.lon)){
     const terrain=node('button','Explore 3D terrain','secondary open-volcano-terrain');
     const kind=layer===earth.volcanoActivity?'status':layer===earth.weeklyVolcanoes?'weekly':layer===earth.nasaVolcanoes?'nasa':'reference';
     terrain.onclick=()=>{
       const state=getState();
       const center=!state.future&&selected===layer.selected&&(kind==='reference'||layer.eligible())&&
         volcanoTerrainCenter(kind,selected,layer.data,state.live?Date.now():state.asOf,layer.lastError);
       if(!center){layer.status.textContent='Volcano source unavailable at this cutoff. Return to live Earth or select an earlier record.';return;}
       pause();showTerrain(center);
     };
     button.after(terrain);
   }
   requestAnimationFrame(()=>{
     if(!button.isConnected||!layer.dialog.open)return;
     const box=layer.detail.getBoundingClientRect();
     if(box.top<0||box.top>innerHeight*.55)layer.detail.scrollIntoView({block:'start'});
   });
 };
}
