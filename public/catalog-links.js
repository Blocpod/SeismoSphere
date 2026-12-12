import {openTerrain} from './terrain-inspector.js';

const date=t=>new Date(t).toISOString().slice(0,10);
const utc=t=>new Date(t).toISOString().replace('T',' ').replace('Z',' UTC');
const labels={same:'Same earthquake',distinct:'Different earthquakes',unresolved:'Unresolved',unreviewed:'Awaiting review',revised:'Revised · review again'};
const signed=(v,digits=2)=>(v>0?'+':'')+v.toFixed(digits);
const day=86400000;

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
  <div class="link-workspace">
   <section><label>EMSC reports<select data-reports></select></label><div class="link-pages">
     <button class="secondary" data-prev>Previous</button><span></span><button class="secondary" data-next>Next</button></div>
     <label>USGS candidates<select data-candidates></select></label>
     <div class="link-metrics"></div>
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
 let page,pair,busy=false;
 function lock(value){
   busy=value;
   for(const el of dialog.querySelectorAll('.link-tools button,.link-tools input,form button,.link-workspace select'))el.disabled=value;
   if(page){
     $('[data-prev]').disabled=value||!page.offset;
     $('[data-next]').disabled=value||page.offset+page.groups.length>=page.total;
   }
   pairButton.disabled=value||!pair||!earth;
 }
 function record(event){
   const article=document.createElement('article');
   article.innerHTML='<b></b><strong></strong><time></time><span></span><span></span><span></span><small></small>';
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
   const group=page.groups[+reports.value];
   pair=group?.pairs[+matches.value];
   const records=$('.link-records'),metrics=$('.link-metrics'),note=$('[data-decision]');
   form.reset();records.replaceChildren();metrics.replaceChildren();
   form.hidden=!pair||!canWrite();pairButton.hidden=!pair||!earth;
   matches.disabled=!pair;
   if(group)records.append(record(group.emsc));
   if(!pair){
     note.textContent='No USGS candidate in the local archive for this window. Check provider import coverage.';
     return;
   }
   records.append(record(pair.usgs));
   for(const [label,value] of [['Horizontal separation',pair.km.toFixed(2)+' km'],['USGS − EMSC origin',signed(pair.seconds,3)+' s'],
       ['Depth difference',signed(pair.depthKm,3)+' km'],['Magnitude difference',signed(pair.magnitude)]]){
     const metric=document.createElement('div');
     metric.append(label);const b=document.createElement('b');b.textContent=value;metric.append(b);metrics.append(metric);
   }
   note.textContent=labels[pair.decision]+(pair.conflict?' · A report is already linked to another earthquake.':'')+
     (canWrite()?'':' · View only')+(pair.emsc.magType!==pair.usgs.magType?' · Magnitude scales differ.':'');
   form.querySelector('[value=same]').disabled=!!pair.conflict;
   pairButton.disabled=false;
 }
 function candidates(preferred){
   const group=page.groups[+reports.value];matches.replaceChildren();
   for(const [i,p] of (group?.pairs??[]).entries()){
     const option=new Option('M'+p.usgs.mag+' · '+utc(p.usgs.time).slice(11,19)+' · '+p.usgs.place+' · '+labels[p.decision],String(i));
     matches.add(option);if(p.usgs.id===preferred)option.selected=true;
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
 open.onclick=()=>{dialog.showModal();if(!form.elements.note.value)void load(page?.end??null,page?.offset??0);};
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
   lock(false);await load(page.end,page.offset,pair);
 };
}
