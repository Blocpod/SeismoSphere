import {openTerrain} from './terrain-inspector.js';
import {terrainFrame} from './terrain-profile.js';

const date=t=>new Date(t).toISOString().slice(0,10);
const utc=t=>new Date(t).toISOString().replace('T',' ').replace('Z',' UTC');
const labels={same:'Same earthquake',distinct:'Different earthquakes',unresolved:'Unresolved',unreviewed:'Awaiting review',revised:'Revised · review again'};
const signed=(v,digits=2)=>(v>0?'+':'')+v.toFixed(digits);
const day=86400000;

// Share the cutaway's local frame. The depth and plan views have separate
// rulers, and use the same pair even when the entry point was a USGS report.
function originPlot(pair){
 const {x,z}=terrainFrame(pair.emsc).project(pair.usgs);
 const range=Math.max(1,Math.ceil(pair.km/5)*5);
 const u=77+58*x/range,v=81+58*z/range;
 const floor=Math.min(0,pair.emsc.depth,pair.usgs.depth);
 const ceil=Math.max(1,pair.emsc.depth,pair.usgs.depth);
 const y=report=>30+100*(report.depth-floor)/(ceil-floor);
 const a=y(pair.emsc),b=y(pair.usgs);
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 0 320 160');
 svg.setAttribute('class','link-plot');
 svg.setAttribute('role','img');
 svg.setAttribute('aria-label','From EMSC to USGS, '+signed(x)+' km east, '+signed(-z)+' km north. Depths '+pair.emsc.depth+' and '+pair.usgs.depth+' km.');
 // Only finite numeric coordinates enter the SVG. Provider text stays in
 // the report cards and is assigned through textContent.
 svg.innerHTML=`
  <g fill="none" stroke="#8acfff" stroke-opacity=".24">
   <circle cx="77" cy="81" r="58"/><circle cx="77" cy="81" r="29"/>
   <path d="M77 23V139 M19 81H135 M157 12V148 M175 30H302 M175 80H302 M175 130H302"/>
  </g>
  <g fill="#bedbef" font-size="10" text-anchor="middle">
   <text x="77" y="16">N</text><text x="144" y="85">E</text>
   <text x="77" y="153">Radius ${range} km</text>
   <text x="238" y="16">DEPTH · KM</text>
   <text x="238" y="151" fill="#ffbf78" text-anchor="end">EMSC</text>
   <text x="253" y="151" fill="#84e8ff" text-anchor="start">USGS</text>
   <text x="190" y="25">${floor.toFixed(1)}</text><text x="190" y="126">${ceil.toFixed(1)}</text>
  </g>
  <path d="M77 81L${u} ${v} M226 ${a}L268 ${b}" stroke="#ceeaff" stroke-width="1.5" stroke-dasharray="3 3"/>
  <g fill="#ffb366" stroke="#ffce98"><circle cx="77" cy="81" r="6" fill="none" stroke-width="2"/><circle cx="226" cy="${a}" r="4"/></g>
  <g fill="#6fe8ff" stroke="#aaf2ff"><circle cx="${u}" cy="${v}" r="3.5"/><circle cx="268" cy="${b}" r="4"/></g>`;
 return svg;
}

export function setupCatalogLinks({api,earth,canWrite}){
 const dialog=document.createElement('dialog');
 dialog.id='catalog-links';dialog.setAttribute('aria-labelledby','links-heading');
 dialog.innerHTML=`
  <header><div><small class="eyebrow">USGS · EMSC</small><h2 id="links-heading">Compare earthquake reports</h2></div>
    <button class="icon-btn" data-close aria-label="Close catalog comparison">×</button></header>
  <p>Latest archived revisions across both catalogs, independent of replay. Candidates fall within 90 seconds and 120 km. Proximity alone cannot establish identity.</p>
  <div class="link-tools"><label>31 days ending UTC<input type="date" data-end required></label>
   <button class="secondary" data-load>Load</button><button class="secondary" data-latest>Latest EMSC</button>
   <a href="/api/catalog-links-export" download>Export reviews ↓</a>
   <a data-catalog hidden download>Export 31-day catalog ↓</a></div>
  <p data-status role="status"></p>
  <div class="link-source" hidden>
   <p data-coverage></p><div><button type="button" class="secondary" data-fetch></button>
    <button type="button" class="secondary" data-check>Check archive</button>
    <a data-receipt hidden download>Import receipt ↓</a></div>
  </div>
  <div class="link-workspace">
   <section><label>EMSC reports<select data-reports></select></label><div class="link-pages">
     <button class="secondary" data-prev>Previous</button><span></span><button class="secondary" data-next>Next</button></div>
     <label><span data-provider>USGS candidates</span><select data-candidates></select></label>
     <div class="link-diagram"></div><div class="link-metrics"></div>
     <button class="primary full" data-pair>Compare in 3D ↗</button>
   </section>
   <section><div class="link-records"></div><p data-decision></p>
    <form><label>Review decision<select required name="decision"><option value="">Choose a decision</option>
     <option value="same">Same earthquake</option><option value="distinct">Different earthquakes</option>
     <option value="unresolved">Unresolved</option></select></label>
     <label>Reason<textarea name="note" maxlength="600" required rows="2"></textarea></label>
     <button class="primary" type="submit">Save review</button></form>
    <p>Reviews preserve both catalogs and leave forecasts unchanged. The catalog export groups current confirmed pairs. It retains both reports when either one falls in the window.</p>
   </section>
  </div>
  <details><summary>Review history</summary><div data-history></div></details>`;
 document.body.append(dialog);
 const research=document.querySelector('#research-dialog');
 const open=document.createElement('button');
 open.id='catalog-links-open';open.className='secondary';open.textContent='Compare USGS & EMSC';
 research.querySelector('#research-ledger-open').after(open);
 const $=s=>dialog.querySelector(s),end=$('[data-end]'),reports=$('[data-reports]'),matches=$('[data-candidates]');
 const status=$('[data-status]'),form=$('form'),workspace=$('.link-workspace'),pairButton=$('[data-pair]');
 const source=$('.link-source'),retrieve=$('[data-fetch]'),receipt=$('[data-receipt]');
 let page,pair,busy=false,selected=null,inspection=null,pending=null,timer,nextView;
 const drafts=new Map();
 function remember(){
   if(!pair)return;
   const {note,decision}=form.elements;
   if(note.value||decision.value)drafts.set(pair.key,{note:note.value,decision:decision.value});
   else drafts.delete(pair.key);
 }
 function mode(event){
   remember();selected=event;inspection=null;pair=null;page=null;pending=null;
   clearTimeout(timer);
   form.reset();source.hidden=true;receipt.hidden=true;
   $('.link-tools').hidden=!!event;
   reports.parentElement.hidden=!!event;$('.link-pages').hidden=!!event;
   $('[data-provider]').textContent=event?.provider==='USGS'?'EMSC candidates':'USGS candidates';
   dialog.showModal();dialog.scrollTop=0;
 }
 function lock(value){
   busy=value;
   for(const el of dialog.querySelectorAll('.link-tools button,.link-tools input,form button,textarea,.link-workspace select,.link-source button'))el.disabled=value;
   if(page){
     $('[data-prev]').disabled=value||!page.offset;
     $('[data-next]').disabled=value||page.offset+page.groups.length>=page.total;
   }
   pairButton.disabled=value||!pair||!earth;
   if(!busy&&nextView)queueMicrotask(()=>{
     if(busy||!nextView)return;
     const show=nextView;nextView=null;show();
   });
 }
 function record(event){
   const article=document.createElement('article');
   article.innerHTML='<b></b><strong></strong><time></time><span></span><span></span><span></span><small></small>';
   article.dataset.providerName=event.provider;
   article.querySelector('b').textContent=event.provider;
   article.querySelector('strong').textContent=event.place;
   article.querySelector('time').textContent=utc(event.time);
   const rows=article.querySelectorAll('span');
   rows[0].textContent='M'+event.mag+' '+event.magType+' · '+event.depth+' km deep';
   rows[1].textContent=event.lat.toFixed(4)+'°, '+event.lon.toFixed(4)+'°';
   rows[2].textContent=event.id;
   article.querySelector('small').textContent='Received '+utc(event.observedAt);
   return article;
 }
 function selection(){
   remember();
   const group=inspection??page.groups[+reports.value];
   pair=group?.pairs[+matches.value];
   const records=$('.link-records'),metrics=$('.link-metrics'),note=$('[data-decision]');
   form.reset();records.replaceChildren();metrics.replaceChildren();$('.link-diagram').replaceChildren();
   form.hidden=!pair||!canWrite();pairButton.hidden=!pair||!earth;
   matches.disabled=!pair;
   if(group)records.append(record(inspection?.anchor??group.emsc));
   if(!pair){
     note.textContent='No '+(inspection?.provider??'USGS')+' candidate in this archive window. This does not establish that the earthquake was unreported.';
     return;
   }
   records.append(record(inspection?.provider==='EMSC'?pair.emsc:pair.usgs));
   $('.link-diagram').append(originPlot(pair));
   for(const [label,value] of [['Horizontal separation',pair.km.toFixed(2)+' km'],['USGS − EMSC origin',signed(pair.seconds,3)+' s'],
       ['Depth difference',signed(pair.depthKm,3)+' km'],['Magnitude difference',signed(pair.magnitude)]]){
     const metric=document.createElement('div');
     metric.append(label);const b=document.createElement('b');b.textContent=value;metric.append(b);metrics.append(metric);
   }
   note.textContent=labels[pair.decision]+(pair.conflict?' · A report is already linked to another earthquake.':'')+
     (canWrite()?'':' · View only')+(pair.emsc.magType!==pair.usgs.magType?' · Magnitude scales differ.':'');
   form.querySelector('[value=same]').disabled=!!pair.conflict;
   const draft=drafts.get(pair.key);
   if(draft){
     form.elements.note.value=draft.note;
     if(!pair.conflict||draft.decision!=='same')form.elements.decision.value=draft.decision;
   }
   pairButton.disabled=false;
 }
 function candidates(preferred){
   const group=inspection??page.groups[+reports.value];matches.replaceChildren();
   for(const [i,p] of (group?.pairs??[]).entries()){
     const other=inspection?.provider==='EMSC'?p.emsc:p.usgs;
     const option=new Option('M'+other.mag+' · '+utc(other.time).slice(11,19)+' · '+other.place+' · '+labels[p.decision],String(i));
     matches.add(option);if(other.id===preferred)option.selected=true;
   }
   if(!matches.length)matches.add(new Option('No local candidates',''));
   selection();
 }
 async function history(){
   const host=$('[data-history]');host.textContent='Reading reviews…';
   try{
     const {evidence}=await api('catalog-links-export');
     const states=new Map(evidence.active.map(row=>[row.id,row.current?'Current':'Report revised or removed']));
     host.replaceChildren();
     for(const row of evidence.records.reverse()){
       const p=document.createElement('p');
       p.textContent=utc(row.createdAt)+' · '+(states.get(row.id)??'Superseded')+' · '+row.actor+' · '+row.pair.emsc.id+' / '+row.pair.usgs.id+' · '+labels[row.decision]+' — '+row.note;
       host.append(p);
     }
     if(!host.childElementCount)host.textContent='No saved reviews.';
   }catch(error){host.textContent=error.message;}
 }
 async function load(until,offset=0,preferred=null){
   if(busy)return;
   lock(true);status.textContent='Comparing archived earthquake reports…';workspace.hidden=true;
   $('[data-catalog]').hidden=true;
   try{
     page=await api('catalog-links?offset='+offset+(until==null?'':'&end='+until));
     end.value=date(page.end-day);
     $('[data-catalog]').href='/api/catalog-links-export?end='+page.end;
     $('[data-catalog]').hidden=false;
     reports.replaceChildren();
     for(const [i,g] of page.groups.entries()){
       const e=g.emsc;
       const option=new Option('('+g.pairs.length+') '+utc(e.time).slice(5,19)+' · M'+e.mag+' · '+e.place,String(i));
       reports.add(option);if(e.id===preferred?.emsc.id)option.selected=true;
     }
     $('.link-pages span').textContent=(page.offset+1)+'–'+(page.offset+page.groups.length)+' / '+page.total;
     const n=page.groups.reduce((sum,g)=>sum+g.pairs.length,0);
     status.textContent=(preferred?'Review saved. ':'')+(page.groups.length?n+' candidate pairs on this page · '+page.reviewCount+' reviewed pairs in the archive.':'No EMSC earthquakes here. Import overlapping EMSC and USGS dates in Historical catalog.');
     workspace.hidden=!page.groups.length;
     if($('details').open)void history();
   }catch(error){page=null;status.textContent=error.message;}
   finally{lock(false);}
   if(page?.groups.length)candidates(preferred?.usgs.id);
 }
 function showQueue(){
   if(busy){nextView=showQueue;return;}
   const until=page?.end??null,offset=page?.offset??0;
   mode(null);void load(until,offset);
 }
 open.onclick=showQueue;
 $('[data-close]').onclick=()=>dialog.close();
 $('[data-latest]').onclick=()=>load(null);
 end.onchange=()=>{
   $('[data-catalog]').hidden=true;workspace.hidden=true;
   status.textContent='Choose Load to compare the new date range.';
 };
 $('[data-load]').onclick=()=>{if(end.reportValidity())void load(end.valueAsNumber+day);};
 $('[data-prev]').onclick=()=>load(page.end,page.offset-50);
 $('[data-next]').onclick=()=>load(page.end,page.offset+50);
 reports.onchange=()=>candidates();
 matches.onchange=selection;
 $('details').ontoggle=()=>{if($('details').open)void history();};
 pairButton.onclick=()=>openTerrain(earth,pair.emsc,[],Math.max(pair.emsc.observedAt,pair.usgs.observedAt),{pair});
 form.onsubmit=async event=>{
   event.preventDefault();if(!pair||busy||!canWrite())return;
   const {emsc,usgs,key,previous}=pair;
   const input=Object.fromEntries(new FormData(form));
   lock(true);
   try{
     await api('catalog-links',{emsc:emsc.id,usgs:usgs.id,key,previous,...input});
   }catch(error){status.textContent=error.message;status.scrollIntoView({block:'nearest'});lock(false);return;}
   drafts.delete(key);form.reset();
   lock(false);
   if(inspection)await inspectReports('Review saved. ');
   else await load(page.end,page.offset,pair);
 };
 async function inspectReports(prefix=''){
   if(busy||!selected)return;
   const preferred=inspection?.provider==='EMSC'?pair?.emsc.id:pair?.usgs.id;
   lock(true);status.textContent='Checking both archives…';workspace.hidden=true;
   source.hidden=false;retrieve.hidden=true;$('[data-coverage]').textContent='';
   try{
     inspection=await api('catalog-links?event='+encodeURIComponent(selected.id));
     const {anchor,pairs,provider,ready,covered,inactive,options}=inspection;
     const revised=anchor.id!==selected.id||anchor.observedAt!==selected.observedAt||anchor.updated!==selected.updated;
     status.textContent=prefix+(revised?'The archived report differs from your selection. Comparing its latest revision. ':'')+
       pairs.length+' '+provider+' candidate'+(pairs.length===1?'':'s')+' for '+anchor.id+'. '+
       (inactive.length?'Prior confirmation needs review after a revision or withdrawal. ':'');
     const scope='M0+ · '+utc(options.start).slice(0,19)+' to '+utc(options.end).slice(date(options.start)===date(options.end)?11:0,19)+' UTC';
     $('[data-coverage]').textContent=(covered?'Retrieval recorded. ':!ready?'The full search interval is unavailable. ':'Incomplete retrieval. ')+
       scope+'. '+(canWrite()&&ready?'Imports save reports locally. ':'')+'Catalogs may miss events.';
     retrieve.hidden=!canWrite()||!ready;
     retrieve.textContent=(covered?'Refresh ':'Import ')+provider+' reports';
     workspace.hidden=false;
     if($('details').open)void history();
   }catch(error){inspection=null;status.textContent=error.message;}
   finally{lock(false);}
   if(inspection)candidates(preferred);
 }
 function watch(job){
   if(!pending||pending!==job.id)return;
   clearTimeout(timer);
   if(['completed','failed','cancelled','paused'].includes(job.status)){
     pending=null;lock(false);
     receipt.href='/api/import-export?id='+encodeURIComponent(job.id);receipt.hidden=false;
     if(job.status==='completed')void inspectReports(job.receivedRows+(job.receivedRows===1?' row':' rows')+' retrieved. ');
     else{
       status.textContent='Import '+job.status+'. '+(job.error??job.message??'')+' See Historical catalog for controls.';
       if(pair)selection();
     }
     return;
   }
   status.textContent=job.options.provider+' import · '+job.status+' · '+job.message;
   timer=setTimeout(checkJob,4000);
 }
 async function checkJob(){
   const id=pending;
   try{
     const {jobs}=await api('import-jobs');
     if(!id||pending!==id)return;
     const job=jobs.find(j=>j.id===id);
     if(!job)throw Error('Unknown import. Check Historical catalog.');
     watch(job);
   }catch(error){
     if(id!==pending)return;
     pending=null;lock(false);status.textContent=error.message;
   }
 }
 document.addEventListener('seismo-import',event=>watch(event.detail));
 dialog.addEventListener('close',()=>{
   remember();nextView=null;
   // The host owns the import. Closing comparison detaches this view so a
   // second selection can be inspected while the previous job continues.
   if(pending){clearTimeout(timer);pending=null;lock(false);}
 });
 $('[data-check]').onclick=()=>inspectReports();
 retrieve.onclick=async()=>{
   if(!canWrite()||busy||!inspection?.ready)return;
   lock(true);status.textContent='Requesting reports…';
   try{
     const job=await api('import',inspection.options);
     if(!dialog.open){lock(false);return;}
     pending=job.id;watch(job);
   }catch(error){lock(false);status.textContent=error.message;}
 };
 function inspect(event){
   if(busy){nextView=()=>inspect(event);return;}
   mode(event);void inspectReports();
 }
 return {inspect};
}
