export function setupWithdrawalReview(api){
 const dialog=document.createElement('dialog');
 dialog.id='withdrawal-review';
 dialog.setAttribute('aria-labelledby','withdrawal-title');
 dialog.innerHTML=`<div class="dialog-heading">
   <div><span class="eyebrow">USGS · Catalog history</span><h2 id="withdrawal-title">Earthquake withdrawals</h2></div>
   <button type="button" class="icon-btn" aria-label="Close withdrawals">×</button></div>
   <p class="muted">These notices arrived without event IDs. A matching location and time only prompt a lookup. Each verified withdrawal has a separate USGS response for that ID. Strict replay keeps the earlier observation.</p>
   <div class="withdrawal-tools">
     <select aria-label="Verification outcome"><option value="all">All notices</option><option value="confirmed">Verified by ID</option><option value="pending">Unresolved</option></select>
     <input type="search" aria-label="Find by event ID or date" placeholder="Event ID or UTC date">
     <button type="button" class="secondary">Refresh</button>
   </div>
   <p role="status"></p><section aria-label="Retained notices"></section>
   <footer><button type="button" class="secondary" data-prev>Previous</button><span></span>
    <button type="button" class="secondary" data-next>Next</button>
    <a href="/api/catalog-quarantine" download="usgs-withdrawals.json">Export evidence ↓</a></footer>`;
 document.body.append(dialog);
 const find=s=>dialog.querySelector(s),select=find('select'),query=find('input'),refresh=find('.withdrawal-tools button');
 const status=find('[role=status]'),list=find('section'),prev=find('[data-prev]'),next=find('[data-next]');
 let rows=[],page=0,summary='';
 const stamp=t=>new Date(t).toISOString().replace('T',' ').slice(0,19)+' UTC';
 function render(){
   const text=query.value.trim().toLowerCase();
   const filtered=rows.filter(r=>(select.value==='all'||(select.value==='confirmed')===r.verified)&&r.search.includes(text));
   const start=page*10;
   status.textContent=summary+' · '+filtered.length+' shown';
   list.replaceChildren();
   for(const {entry,checks,verified} of filtered.slice(start,start+10)){
     const {properties:p,geometry}=entry.feature;
     const item=document.createElement('details'),heading=document.createElement('summary');
     const state=document.createElement('b'),origin=document.createElement('span');
     state.textContent=verified?'Verified by ID':'Unresolved';
     if(verified)state.className='verified';
     origin.textContent=stamp(p.time)+(Number.isFinite(p.mag)?' · M'+p.mag.toFixed(1):'');
     heading.append(state,origin);
     const location=document.createElement('p');
     const [lon,lat,depth]=geometry?.coordinates??[];
     location.textContent=([lat,lon,depth].every(Number.isFinite)?lat+'°, '+lon+'° · '+depth+' km · ':'')+'Notice updated '+stamp(p.updated);
     item.append(heading,location);
     if(!checks.length){
       const note=document.createElement('p');
       note.textContent='No completed ID check. This notice alone changes no observations.';
       item.append(note);
     }
     for(const check of checks){
       const note=document.createElement('p'),link=document.createElement('a');
       link.href=check.url;link.target='_blank';link.rel='noreferrer';
       link.textContent=check.id+' ↗';
       note.append(link,' · '+(check.status==='confirmed'?'Withdrawal verified':'No confirmation')+' · '+stamp(check.receivedAt));
       item.append(note);
       if(check.receipt){
         const code=document.createElement('code');
         code.textContent='Receipt '+check.receipt;item.append(code);
       }
     }
     list.append(item);
   }
   prev.disabled=!page;next.disabled=start+10>=filtered.length;
   find('footer span').textContent=filtered.length?(start+1)+'–'+Math.min(filtered.length,start+10):'0 results';
 }
 async function load(){
   prev.disabled=next.disabled=refresh.disabled=query.disabled=select.disabled=true;status.textContent='Reading local evidence…';
   try{
     const {records,checks,sync}=await api('catalog-quarantine');
     rows=records.map(entry=>{
       const items=Object.values(checks[entry.key]??{});
       const verified=items.some(c=>c.status==='confirmed');
       return {entry,checks:items,verified,search:[stamp(entry.feature.properties.time),...items.map(c=>c.id)].join(' ').toLowerCase()};
     }).sort((a,b)=>Number(b.verified)-Number(a.verified)||b.entry.feature.properties.updated-a.entry.feature.properties.updated);
     const confirmed=rows.filter(r=>r.verified).length;
     summary=confirmed+' verified notices · '+(rows.length-confirmed)+' unresolved';
     if(sync.verification?.error)summary+=' · Verification delayed';
     else if(sync.verification?.queued)summary+=' · '+sync.verification.queued+' checks queued';
     page=0;render();
   }catch(error){rows=[];list.replaceChildren();status.textContent=error.message;}
   finally{refresh.disabled=query.disabled=select.disabled=false;}
 }
 query.oninput=select.onchange=()=>{page=0;render();};
 function turn(delta){
   page+=delta;render();dialog.scrollTop=0;
   list.querySelector('summary')?.focus({preventScroll:true});
 }
 prev.onclick=()=>turn(-1);next.onclick=()=>turn(1);
 find('.icon-btn').onclick=()=>dialog.close();
 refresh.onclick=load;
 return ()=>{dialog.showModal();dialog.scrollTop=0;load();};
}
