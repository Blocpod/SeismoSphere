import {requestForReceipt,sameReceipt} from './volcano-question.js';
import {terrainFrame,volcanoTerrainCenter} from './terrain-profile.js';
import {SECTION_EARTH_KM} from './section-geometry.js';
import {activeReceipt,aviationColors,volcanoSequence} from './volcano-animation-state.js';
import * as THREE from 'three';
import {unit} from './fault-geometry.js';
const utc=time=>new Date(time).toISOString().slice(0,19).replace('T',' ')+' UTC';
const label={change:'Status changed',baseline:'First observation',notice:'Notice updated',report:'Weekly report'};
const heading=entry=>entry.source==='NASA'?'NASA EONET · '+entry.eventId:
 entry.source==='USGS'?'USGS · '+label[entry.kind]:'Smithsonian / USGS · Weekly report';
const colorOf=e=>e.source==='NASA'?0xc49aff:e.source==='GVP'?0x66dcd0:aviationColors[e.aviation]??aviationColors.UNASSIGNED;
const tint=e=>'#'+colorOf(e).toString(16).padStart(6,'0');
function summary(entry){
 if(entry.source==='NASA')return 'Open event · Point dated '+utc(entry.pointTime).slice(0,10);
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
 details.style.setProperty('--receipt-color',tint(entry));
 const title=document.createElement('summary');
 title.append(node('span',heading(entry),'eyebrow'),node('strong',summary(entry)),node('small','Received '+utc(entry.at)));
 const published=entry.source==='USGS'?entry.noticeTime:entry.publishedAt;
 const nasa=entry.source==='NASA';
 details.append(title,node('p',nasa?'Point dated '+utc(entry.pointTime)+' · '+entry.lat+'°, '+entry.lon+'°':
  published?'Source date '+utc(published):'Source date unavailable','muted'));
 const download=node('a','Saved source ↓','secondary');
 const endpoint=nasa?'eonet':entry.source==='USGS'?'volcano-status':'weekly-volcanoes';
 download.href='/api/'+endpoint+'-export?id='+encodeURIComponent(entry.id)+'&raw=1';
 download.download='';
 actions.append(download);
 details.append(actions);
 if(nasa){
   details.append(node('p','The event had no closing date in this snapshot. A location date does not confirm an eruption or its duration.','muted'));
   for(const source of entry.sources){
     const link=node('a',source.id+' ↗','secondary');
     link.href=source.url;link.target='_blank';link.rel='noreferrer';actions.append(link);
   }
 }else details.append(node('blockquote',entry.text||'No text supplied in the source record.'));
 return details;
}

// Use the terrain sampler's local coordinates, including at the date line.
function receiptMarker(earth,entry,plan){
 const marker=earth.ring(entry,110,0xffffff,1.022,.82);
 marker.userData.volcanoObservation=entry;
 marker.renderOrder=6;
 const color=colorOf(entry);
 const outline=[],half=plan.width/2;
 for(const [x,z] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
   const dx=x===z?-2*x:0,dz=x===z?0:-2*z;
   for(let i=0;i<12;i++){
     const p=plan.frame.location((x+dx*i/12)*half,(z+dz*i/12)*half);
     outline.push(...unit(p).map(c=>c*1.022));
   }
 }
 const border=new THREE.BufferGeometry();
 border.setAttribute('position',new THREE.Float32BufferAttribute(outline,3));
 const box=new THREE.LineLoop(border,new THREE.LineBasicMaterial({color,transparent:true,depthWrite:false}));
 box.renderOrder=7;
 marker.add(box);
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(unit(entry).map(x=>x*1.025),3));
 const symbol=earth.surfacePoints(geometry,{map:earth.volcanoes.texture,
  color,alphaTest:.3,size:24,sizeAttenuation:false,transparent:true,depthWrite:false,toneMapped:false});
 symbol.renderOrder=8;
 marker.add(symbol);
 earth.selectionGroup.add(marker);
 return marker;
}

function frameReceipt(earth,marker){
 const bounds=earth.labelBounds,scene=earth.container.getBoundingClientRect();
 const panel=document.getElementById('selection').getBoundingClientRect();
 let {left,right,top,bottom}=bounds;
 if(earth.mobile&&panel.height){
   if(panel.width>scene.width*.6)bottom=Math.min(bottom,panel.top-scene.top-8);
   else left=Math.max(left,panel.right-scene.left+8);
 }
 const span=Math.max(64,Math.min(214,(right-left)*.6,(bottom-top)*.72));
 const focal=earth.renderHeight/(2*Math.tan(earth.camera.fov*Math.PI/360));
 const distance=Math.max(earth.controls.minDistance,1.21,1.022+2*focal*1.022*110/(SECTION_EARTH_KM*span));
 return {distance,frame:{guide:true,receipt:marker,shiftX:(bounds.left+bounds.right-left-right)/2,
   shiftY:(bounds.top+bounds.bottom-top-bottom)/2}};
}

function replayCopilot(api,earth,brain,inspect){
 const root=node('details','','branch-copilot receipt-copilot');
 root.innerHTML=`<summary>Ask about this replay</summary><form>
   <select aria-label="Replay answer source"><option value="local">Local AI</option><option value="astra">Astra · ChatGPT</option><option value="rules">Recorded facts</option></select>
   <div><button type="button">Source timing</button><button type="button">Nearby quakes</button></div>
   <textarea aria-label="Question about the replay" placeholder="Ask about this observation…" rows="2" required maxlength="6000"></textarea>
   <button type="submit">Ask Copilot</button></form>
   <p class="branch-scope muted"></p><section hidden aria-live="polite"></section>`;
 const form=root.querySelector('form'),[select,timing,nearby,question,submit]=form.elements;
 const scope=root.querySelector('.branch-scope'),out=root.querySelector('section');
 select.value=({codex:'astra',deterministic:'rules'})[brain]??'local';
 select.onchange=()=>{
   submit.textContent=select.value==='rules'?'Show recorded facts':'Ask Copilot';
   question.hidden=question.disabled=select.value==='rules';
   timing.parentElement.hidden=question.hidden;
   scope.textContent='Only this observation and the filtered 104 km square at receipt.'+
    (select.value==='astra'?' Sends your question and evidence to ChatGPT.':'');
 };
 select.onchange();
 timing.onclick=()=>{question.value='How does the source date differ from the receipt time? What did the source actually report?';question.focus();};
 nearby.onclick=()=>{question.value='Which earthquakes were strongest and closest to this volcano? What can we infer from that?';question.focus();};
 let shown;
 earth.checkVolcanoReply=()=>{
   if(!root.isConnected){earth.checkVolcanoReply=null;return;}
   if(shown&&!sameReceipt(shown,earth.volcanoRequest(false)))out.hidden=true;
 };
 form.onsubmit=async event=>{
   event.preventDefault();
   const request=earth.volcanoRequest();
   if(!request||submit.disabled)return;
   shown=null;submit.disabled=true;out.hidden=false;out.textContent='Checking the archive…';
   try{
     const message=select.value==='rules'?'Show recorded facts':question.value;
     const result=await api('chat',{...request,message,brain:select.value});
     if(!root.isConnected)return;
     if(!sameReceipt(request,result.volcanoReference)||!sameReceipt(request,earth.volcanoRequest()))throw Error('The replay or filters changed. Ask again for this view.');
     shown=request;
     out.replaceChildren(node('strong',result.model),node('p',result.answer));
     if(result.strongestId&&earth.relief){
       const focus=node('button','View strongest in 3D ↗');
       focus.onclick=()=>{if(sameReceipt(shown,earth.volcanoRequest()))inspect(result.strongestId);};
       out.append(focus);
     }
     if(result.receiptSummary)out.append(node('p',result.receiptSummary));
   }catch(error){out.textContent=error.message;}
   finally{
     submit.disabled=false;
     if(root.isConnected&&root.open)out.scrollIntoView({block:'nearest'});
   }
 };
 return root;
}

export function setupVolcanoHistory(earth,{api,getState,viewer,pause,showEarth,showSelection,showTerrain,toast}){
 const dialog=document.createElement('dialog');
 dialog.id='volcano-history';
 dialog.className='wide-dialog';
 dialog.setAttribute('aria-labelledby','volcano-history-name');
 dialog.innerHTML=`<div class="dialog-heading"><div><span class="eyebrow">VOLCANO ACTIVITY HISTORY</span><h2 id="volcano-history-name"></h2></div>
   <button class="icon-btn" aria-label="Close activity history">×</button></div>
   <p class="muted">Ordered by local receipt time. Gaps can include missed updates. Ground alerts and aviation colors are separate. Weekly reports are preliminary.</p>
   <div class="history-tabs"><button class="secondary" data-filter="all">All</button><button class="secondary" data-filter="change">Status changes</button><button class="secondary" data-filter="report">Weekly reports</button><button class="secondary" data-filter="point">NASA locations</button></div>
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
 earth.volcanoRequest=(pauseReplay=true)=>{
   if(!document.querySelector('#selection:not([hidden]) #volcano-replay'))return null;
   const entry=earth.selectionGroup.children.find(c=>c.visible&&c.userData.volcanoObservation)?.userData.volcanoObservation;
   const state=getState();
   if(!entry||!activeReceipt(entry,state))return null;
   if(pauseReplay)stop();
   return requestForReceipt(entry,state);
 };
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
       const plan={width:104,frame:terrainFrame(entry)};
       const marker=receiptMarker(earth,entry,plan);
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
           const rail=node('div','','receipt-rail'),track=node('div','');
           const seek=node('input','');
           seek.type='range';seek.min=1;seek.max=frames.length;seek.value=index+1;
           seek.setAttribute('aria-label','Saved observations in receipt order');
           const readout=node('output','');
           for(const frame of frames){
             const tick=node('i','');
             tick.style.background=tint(frame);track.append(tick);
           }
           seek.oninput=()=>{
             stop();
             const frame=frames[seek.value-1];
             const text=heading(frame)+' · '+utc(frame.at);
             readout.textContent=text;seek.setAttribute('aria-valuetext',text);
             readout.hidden=Number(seek.value)===index+1;
           };
           seek.onchange=()=>{
             if(Number(seek.value)!==index+1)replay(frames,seek.value-1,origin);
           };
           seek.setAttribute('aria-valuetext',heading(entry)+' · '+utc(entry.at));
           readout.hidden=true;rail.append(track,seek);panel.append(transport,rail,readout);
           if(playing)schedule();
           panel.addEventListener('wheel',stop,{passive:true});
           panel.addEventListener('touchmove',stop,{passive:true});
         }
         const key=entry.source==='NASA'?'Violet marks a NASA location.':entry.source==='USGS'?'Triangle color shows the aviation code.':'Teal marks a weekly report.';
         panel.append(band,node('p','Received '+utc(entry.at),'receipt-time'));
         const inspectDepth=selectedId=>{
           stop();
           if(!activeReceipt(entry,getState())||marker.parent!==earth.selectionGroup)return;
           showTerrain({volcano:true,place:entry.name,id:entry.eventId??entry.number??entry.code,
             lat:entry.lat,lon:entry.lon,blockWidth:plan.width,interpolate:true,
             summary:entry.source+' · '+summary(entry),date:'Received '+utc(entry.at)},selectedId);
         };
         if(earth.relief){
           const terrain=node('button','3D depths ↗','secondary receipt-depth');
           terrain.setAttribute('aria-label','Inspect 3D depths at this observation time');
           terrain.onclick=()=>inspectDepth();
           inspector.querySelector('.close-selection').before(terrain);
         }
         if(!viewer())panel.append(replayCopilot(api,earth,getState().status.config.aiProvider,inspectDepth));
         panel.append(node('p',key+' The square outlines the 104 km terrain view. Cinematic terrain uses 500 m contours where regional detail is available. Nearby earthquakes alone do not establish a volcanic cause.','muted'),card);
         const close=inspector.querySelector('.close-selection');
         const release=()=>{
           stop();
           if(earth.depthFrame?.receipt===marker)earth.resetDepthFrame();
         };
         close.addEventListener('click',release);
         for(const section of [panel,close.parentElement])
           section.addEventListener('keydown',e=>{if(e.key==='Escape')release();});
         (panel.querySelector('[data-play]')??close).focus({preventScroll:true});
       };
       function show(){
         inspect();
         const {frame,distance}=frameReceipt(earth,marker);
         earth.focus(entry,distance,false,{regional:true,depthFrame:frame});
       }
       marker.inspect=()=>{stop();show();};
       marker.receiptFrame=()=>frameReceipt(earth,marker).frame;
       show();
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
 async function open(layer,v,origin=layer.dialog){
   stop();
   pause();
   const state=getState(),ticket=++serial;
   const asOf=state.live?Date.now():state.asOf;
   const query=new URLSearchParams({asOf});
   if(layer===earth.volcanoActivity)query.set('code',v.code);
   if(v.number)query.set('number',v.number);
   else if(layer===earth.nasaVolcanoes)query.set('eventId',v.id);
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
       start.onclick=()=>replay(frames,0,origin,true);
       status.textContent=rows.length?rows.length+' saved '+(rows.length===1?'entry':'entries')+' through '+utc(asOf):'No matching entries were retained by this cutoff. This does not establish inactivity.';
       const positions=new Map(frames.map((entry,i)=>[entry,i]));
       for(const entry of rows){
         const actions=node('div','','instrument-downloads');
         if(positions.has(entry)){
           const button=node('button','Replay on Earth','primary');
           button.onclick=()=>replay(frames,positions.get(entry),origin);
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
 earth.openVolcanoHistory=open;
 earth.addVolcanoHistory=layer=>{
   const button=node('button','Activity history','secondary');
   button.classList.add('open-volcano-history');
   const selected=layer.selected;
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
