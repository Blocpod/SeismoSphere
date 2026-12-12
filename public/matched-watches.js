const engines=['DS','Recent-rate','Null'];
const scored=new Set(['HIT','PARTIAL HIT','MISS']);

// Older ledger entries recorded the parent in the control key only.
function parent(f){
 if(f.engine==='DS')return f.key;
 const prefix=f.engine==='Null'?'null-':'rate-';
 return f.comparisonOf??(f.key?.startsWith(prefix)?f.key.slice(prefix.length):null);
}

export function matchedWatches(forecasts,mode,basis){
 const groups=new Map();
 let issued=0;
 for(const f of forecasts){
  if(f.mode!==mode||!engines.includes(f.engine))continue;
  if(f.engine==='DS')issued++;
  const key=parent(f);
  if(!key||!f.snapshotId||![f.validFrom,f.validUntil,f.radiusKm,f.magnitude?.min,f.magnitude?.max].every(Number.isFinite))continue;
  const id=JSON.stringify([f.experimentId,f.snapshotId,key,f.validFrom,f.validUntil,f.radiusKm,
   f.magnitude.min,f.magnitude.max,f.catalogProvider??f.config?.catalogProvider??'USGS']);
  if(!groups.has(id))groups.set(id,new Map());
  const group=groups.get(id);
  // A duplicate makes this comparison ambiguous even if one result is missing.
  const result=basis==='original'?f.resolution:f.latestResolution;
  group.set(f.engine,group.has(f.engine)||!scored.has(result?.status)?null:{forecast:f,result});
 }
 const sets=[];
 for(const group of groups.values()){
  const set=engines.map(name=>group.get(name));
  if(set.every(Boolean))sets.push(set);
 }
 const scores=engines.map((engine,i)=>{
  const hits=sets.filter(set=>set[i].result.status==='HIT').length;
  const partial=sets.filter(set=>set[i].result.status==='PARTIAL HIT').length;
  return {engine,hits,partial,misses:sets.length-hits-partial,rate:sets.length?hits/sets.length:null};
 });
 return {mode,basis,issued,sets,scores};
}

const label=mode=>mode==='hindcast'?'Historical':'Prospective';
const percent=rate=>rate===null?'—':(100*rate).toFixed(1)+'%';
const day=t=>new Date(t).toISOString().slice(0,10);
function bars(group,detail=false){
 return group.scores.map(({engine,hits,partial,misses,rate})=>
  `<span class="match-bar"><span>${engine}</span><i><i style="width:${100*rate}%"></i></i><b>${percent(rate)}</b>${detail?`<small>${hits} full · ${partial} partial · ${misses} missed</small>`:''}</span>`
 ).join('');
}

export function renderMatchedWatches(ledger,{esc,open,inspect}){
 const shortcut=document.querySelector('#match-shortcut'),panel=document.querySelector('#match-panel');
 const previous=panel.querySelector('.match-picker select')?.value;
 const previousMode=panel.querySelector('.match-heading select')?.value;
 const valid=ledger.integrity.valid&&(ledger.basis==='original'||ledger.reviewIntegrity.valid);
 shortcut.hidden=!valid;
 if(!valid){
  panel.textContent='Matched comparison unavailable. Check ledger integrity.';
  return;
 }
 const groups=['prospective','hindcast'].map(mode=>matchedWatches(ledger.forecasts,mode,ledger.basis));
 const preferred=groups.find(g=>g.sets.length)??groups[0];
 shortcut.innerHTML=`<span>${label(preferred.mode)} full hits · ${preferred.sets.length} sets <b>↗</b></span>`+
  (preferred.sets.length?bars(preferred):'Awaiting scored watches and controls');
 shortcut.onclick=open;
 panel.innerHTML=`<div class="match-heading"><h3>Matched full hits</h3><select aria-label="Comparison sample">${groups.map(g=>
  `<option value="${g.mode}" ${g===preferred?'selected':''}>${label(g.mode)} · ${g.sets.length} sets</option>`).join('')}</select></div><div class="match-body"></div>`;
 const sample=panel.querySelector('select'),body=panel.querySelector('.match-body');
 sample.onchange=()=>{
  const group=groups.find(g=>g.mode===sample.value);
  body.innerHTML=`<p>${group.basis==='original'?'Original':'Latest'} assessments · ${group.issued?group.sets.length+' of '+group.issued+' DS watches have two matching controls and three definite results.':'No '+label(group.mode).toLowerCase()+' watches issued yet.'} ${group.mode==='hindcast'?'Historical tests do not establish prospective skill.':''}</p>`;
  if(!group.sets.length)return;
  body.insertAdjacentHTML('beforeend',bars(group,true)+`
   <p>Each set shares a snapshot, window, radius and magnitude range. Only full hits count toward the percentage. Windows may overlap.</p>
   <div class="match-picker"><select aria-label="Matched watch">${group.sets.map(([{forecast:f,result}])=>
    `<option value="${esc(f.id)}" ${previous===f.id?'selected':''}>${day(f.validFrom)} · ${esc(f.region)} · ${result.status} · ${esc(f.id)}</option>`).join('')}</select>
   <button type="button" class="secondary">Compare in 3D ↗</button></div><div class="match-outcomes"></div>`);
  const picker=body.querySelector('select'),button=body.querySelector('button');
  picker.onchange=()=>{body.querySelector('.match-outcomes').textContent=group.sets[picker.selectedIndex].map(({forecast:f,result})=>f.engine+' '+result.status).join('   ·   ');};
  picker.onchange();
  button.onclick=async()=>{
   button.disabled=sample.disabled=picker.disabled=true;
   try{await inspect(group,group.sets[picker.selectedIndex]);}
   finally{button.disabled=sample.disabled=picker.disabled=false;}
  };
 };
 if(previousMode&&panel.closest('dialog').open)sample.value=previousMode;
 sample.onchange();
}

export function comparisonInspector(group,set,index,esc){
 const {forecast:f,result:r}=set[index],e=r.event;
 return `<div class="watch-inspection match-inspection">
  <span class="eyebrow">${label(group.mode)} · ${group.basis} assessment</span>
  <h2>${esc(f.region)}</h2>
  <div class="match-switch">${set.map(({forecast,result},i)=>
   `<button class="secondary" data-match="${i}" aria-pressed="${i===index}">${forecast.engine}<strong>${result.status}</strong></button>`).join('')}</div>
  <p class="watch-window">${day(f.validFrom)} – ${day(f.validUntil)} UTC<br>M${f.magnitude.min}–${f.magnitude.max} · ${f.radiusKm} km radius</p>
  ${e?`<p>M${e.mag} · ${esc(e.place??e.id)}<br>${esc(new Date(e.time).toISOString())}</p>
   <p class="match-distance">Center to epicenter · ${r.spatialErrorKm.toFixed(1)} km</p>
   <p>${r.spatialErrorKm>0.001?'The white line measures separation. ':''}The small ring marks the saved epicenter.</p>`:'<p>No assigned event in this assessment.</p>'}
  <p class="watch-note">${esc(f.id)} · Frozen target. Background events and draft watches use the revised catalog at the window end.</p>
  <div class="result-actions"><button class="secondary" data-replay-result>Replay result</button><button class="secondary" id="back-to-matches">Back to comparison</button></div>
 </div>`;
}
