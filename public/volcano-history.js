import {volcanoTerrainCenter} from './terrain-profile.js';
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

export function setupVolcanoHistory(earth,{api,getState,pause,showEarth,showSelection,showTerrain}){
 const dialog=document.createElement('dialog');
 dialog.id='volcano-history';
 dialog.className='wide-dialog';
 dialog.setAttribute('aria-labelledby','volcano-history-name');
 dialog.innerHTML=`<div class="dialog-heading"><div><span class="eyebrow">VOLCANO ACTIVITY HISTORY</span><h2 id="volcano-history-name"></h2></div>
   <button class="icon-btn" aria-label="Close activity history">×</button></div>
   <p class="muted">Ordered by local receipt time. Gaps can include missed updates. Ground alerts and aviation colors are separate. Weekly reports are preliminary.</p>
   <div class="history-tabs"><button class="secondary" data-filter="all">All</button><button class="secondary" data-filter="change">Status changes</button><button class="secondary" data-filter="report">Weekly reports</button></div>
   <p role="status"></p><div class="history-list"></div>`;
 document.body.append(dialog);
 const list=dialog.querySelector('.history-list'),status=dialog.querySelector('[role=status]');
 const tabs=dialog.querySelectorAll('[data-filter]');
 let serial=0,replaying=false;
 dialog.oncancel=e=>{if(replaying)e.preventDefault();};
 dialog.querySelector('.icon-btn').onclick=()=>dialog.close();
 dialog.onclose=()=>{serial++;list.replaceChildren();};
 async function replay(entry,origin){
   if(replaying)return;
   replaying=true;
   dialog.querySelectorAll('button').forEach(b=>b.disabled=true);
   status.textContent='Loading Earth at the local receipt time…';
   try{
     await showEarth(entry.at,()=>{
       if(!dialog.open)return;
       dialog.close();
       origin.close();
       earth.setXray(false);
       const marker=earth.ring(entry,200,0xffffff,1.022,.95);
       marker.userData.volcanoObservation=entry;
       earth.selectionGroup.add(marker);
       earth.focus(entry,2.5);
       marker.inspect=()=>{
         pause();
         showSelection('<div id="volcano-replay"></div>');
         const panel=document.querySelector('#volcano-replay');
         const inspector=panel.closest('#selection');
         inspector.setAttribute('aria-label','Volcano observation at receipt');
         inspector.querySelector('.selection-header span').textContent='VOLCANO REPLAY';
         const card=sourceCard(entry,node('div','','instrument-downloads'));
         card.open=true;
         panel.append(node('h2',entry.name),card,node('p','The white ring marks the reported location. Its size has no physical meaning.','muted'));
         inspector.querySelector('.close-selection').focus({preventScroll:true});
       };
       marker.inspect();
     });
   }catch(e){status.textContent=e.message;}
   finally{replaying=false;dialog.querySelectorAll('button').forEach(b=>b.disabled=false);}
 }
 async function open(layer,v){
   pause();
   const state=getState(),ticket=++serial;
   const asOf=state.live?Date.now():state.asOf;
   const query=new URLSearchParams({asOf});
   if(layer===earth.volcanoActivity)query.set('code',v.code);
   if(v.number)query.set('number',v.number);
   dialog.querySelector('h2').textContent=v.name;
   list.replaceChildren();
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
       status.textContent=rows.length?rows.length+' saved '+(rows.length===1?'entry':'entries')+' through '+utc(asOf):'No matching entries were retained by this cutoff. This does not establish inactivity.';
       for(const entry of rows){
         const actions=node('div','','instrument-downloads');
         if(Number.isFinite(entry.lat)&&Number.isFinite(entry.lon)){
           const button=node('button','Replay on Earth','primary');
           button.onclick=()=>replay(entry,layer.dialog);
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
   button.onclick=()=>open(layer,selected);
   layer.detail.querySelector('h3').after(button);
   if(earth.relief&&Number.isFinite(selected.lat)&&Number.isFinite(selected.lon)){
     const terrain=node('button','Explore 3D terrain','secondary open-volcano-terrain');
     const kind=layer===earth.volcanoActivity?'status':layer===earth.weeklyVolcanoes?'weekly':'reference';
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
