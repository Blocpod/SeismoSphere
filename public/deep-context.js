export function sourceWatches(candidates,event){
 if(!event)return [];
 return candidates.filter(f=>!['Null','Recent-rate'].includes(f.engine)&&f.sources?.includes(event.id))
   .sort((a,b)=>b.modelMatch-a.modelMatch);
}

// A refreshed draft has a new issuance key. Only follow the same branch
// when its input IDs, retained geometry and engine still agree.
export function refreshedTarget(candidates,event,previous){
 if(!previous||!event)return null;
 const signature=f=>JSON.stringify([f.engineVersion,f.kind,f.sources,f.routeIds,f.path,f.center,f.radiusKm]);
 const key=signature(previous);
 return sourceWatches(candidates,event).find(f=>signature(f)===key)??null;
}

function branchComparison(branches,inspect){
 const details=document.createElement('details');
 details.className='evidence';
 const title=document.createElement('summary');
 title.textContent=`Compare ${branches.length} route candidates`;
 details.append(title);
 const note=document.createElement('p');
 note.textContent='Ordered by model match. Equal scores share a rank. Each score is the sum of rule points, limited to 0–100.';
 details.append(note);
 let rank=0;
 for(const [index,watch] of branches.entries()){
  if(!index||watch.modelMatch!==branches[index-1].modelMatch)rank=index+1;
  const heading=document.createElement('h4');
  heading.textContent=`#${rank} · ${watch.region} · ${watch.modelMatch}/100`;
  const target=document.createElement('p');
  target.textContent=`${watch.kind} · ${watch.center.lat.toFixed(2)}°, ${watch.center.lon.toFixed(2)}° · ${watch.radiusKm} km radius · M${watch.magnitude.min.toFixed(1)}–${watch.magnitude.max.toFixed(1)}`;
  const points=document.createElement('p');
  points.textContent=watch.factors.map(f=>`${f.rule} ${f.points>0?'+':''}${f.points}`).join(' · ');
  const open=document.createElement('button');
  open.className='secondary';open.textContent='Inspect this target';open.onclick=()=>inspect(watch);
  details.append(heading,target,points,open);
 }
 return details;
}

export async function showDeepContext(event,{earth,getState,selectForecast,autoSlabs=true}){
 if(event.depth<=300||!earth?.geology)return;
 const state=getState(),cutoff=state.asOf,root=document.createElement('section');root.className='deep-context';
 const heading=document.createElement('h3');heading.textContent='Deep-event context';
 const status=document.createElement('p');status.className='muted';status.setAttribute('role','status');status.textContent='Loading published Slab2 reference contours…';
 const note=document.createElement('p');note.className='muted';note.textContent='The white guide connects the surface to the hypocenter. Slab2 shows modeled geometry. Cinematic X-ray dims unrelated watches and the model field. Movement along the guide and model routes is illustrative.';
 root.append(heading,status,note);document.querySelector('#selection').append(root);
 const related=sourceWatches(state.track?.candidates??state.analysis?.candidates??[],event);
 const label=document.createElement('p');label.textContent=`${related.length} source-linked model watches at ${new Date(state.track?.asOf??cutoff).toISOString()} (before watch-display filters). Matching paths and targets are highlighted on Earth when their watch filters and layers permit.`;root.append(label);
 const current=()=>root.isConnected&&!document.querySelector('#selection').hidden&&getState().selectedEvent?.id===event.id&&getState().asOf===cutoff;
 const inspect=watch=>{
  if(current())selectForecast(watch);
  else status.textContent='The observation or cutoff changed. Reopen this earthquake for current targets.';
 };
 const branches=related.filter(f=>['deep-cascade','craton-progression','reflection'].includes(f.kind)).sort((a,b)=>b.modelMatch-a.modelMatch);
 if(branches.length>1)root.append(branchComparison(branches,inspect));
 for(const f of related){if(branches.length>1&&branches.includes(f))continue;const button=document.createElement('button');button.className='secondary full';button.textContent=`${f.region} · M${f.magnitude.min.toFixed(1)}–${f.magnitude.max.toFixed(1)} · ${f.modelMatch}/100`;button.onclick=()=>inspect(f);root.append(button);}
 try{
  await earth.geology.load();if(!current()){if(root.isConnected)status.textContent="The selected observation or time changed. Reopen the event to load its context.";return;}
  if(!autoSlabs&&earth.geology.slabsEnabled){
   status.textContent='Published Slab2 contours enabled. Use Layers to change their visibility.';
   return;
  }
  if(!autoSlabs||earth.xray===false&&!earth.geology.section&&!earth.geology.curvedPath){
   status.textContent='Slab2 contours are off. Use Layers to show them on Earth and in the cross-section.';
   return;
  }
  earth.geology.slabsEnabled=true;earth.geology.drawSlabs(true);earth.geology.updateCaption();
  status.textContent='Published Slab2 contours enabled. Use Layers to change their visibility. Contours are a static reference, including during historical replay.';
 }catch(error){if(current())status.textContent='Slab reference unavailable: '+error.message;}
 finally{if(current())document.querySelector('#event-section')?.drawSection?.();}
}
