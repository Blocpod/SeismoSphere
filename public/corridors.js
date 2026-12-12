import * as THREE from 'three';

export function setupCorridors(earth,api){
  const group=new THREE.Group();
  group.visible=false;
  earth.scene.add(group);
  const key='seismosphere-corridors';
  let enabled=true,network=null,pending=null,serial=0,highlight=null,until=0;
  try{enabled=localStorage.getItem(key)!=='off';}catch{}
  const toolbar=document.querySelector('.globe-toolbar');
  function control(id,label){
    const b=document.createElement('button');
    b.id=id;b.innerHTML=label;toolbar.append(b);
    return b;
  }
  const toggle=control('corridors-toggle','↝ <span>Route corridors</span>');
  const inspect=control('corridors-open','◎ <span>Inspect routes</span>');
  const dialog=document.createElement('dialog');
  dialog.id='corridor-dialog';
  dialog.setAttribute('aria-labelledby','corridor-title');
  dialog.innerHTML=`
    <div class="dialog-heading"><div><span class="eyebrow">EXPERIMENTAL GEOMETRY</span>
      <h2 id="corridor-title">Route corridors</h2></div><button aria-label="Close">×</button></div>
    <div class="corridor-content">
      <select aria-label="Saved route"></select>
      <strong aria-live="polite"></strong>
      <div class="corridor-stats"></div>
      <p class="corridor-detail"></p>
      <p class="corridor-source"></p>
      <a target="_blank" rel="noopener noreferrer" hidden>View source ↗</a>
      <small></small>
      <p class="muted">The light follows the saved waypoint order. Speed and height are visual cues. These research paths do not measure pressure or predict earthquakes.</p>
      <button class="primary full">Show on Earth →</button>
      <button class="secondary full" id="corridor-fly">Fly this corridor ↗</button>
    </div>`;
  document.body.append(dialog);
  const find=s=>dialog.querySelector(s),select=find('select'),show=find('.primary');
  find('button').onclick=()=>dialog.close();
  const ordered=r=>r.direction==='reverse'?[...r.points].reverse():r.points;
  const coord=p=>p.lat.toFixed(2)+'°, '+p.lon.toFixed(2)+'°';
  const selected=()=>group.children[select.selectedIndex];
  select.onchange=()=>{
    const {corridor:r,km}=selected().userData,points=ordered(r),source=r.provenance;
    const traced=source.status==='source-traced';
    find('strong').textContent=r.name+'\n'+(traced?'Source-traced':'Illustrative')+' · '+r.kind.replaceAll('-',' ');
    find('.corridor-stats').textContent=Math.round(km).toLocaleString()+' km  ·  '+points.length+' waypoints  ·  '+r.direction;
    find('.corridor-detail').textContent=coord(points[0])+'  →  '+coord(points.at(-1))+'\n'+
      (r.termination?'Terminal route':r.next.length?'Continues to '+r.next.join(', '):'No onward link');
    find('.corridor-source').textContent=[source.locator,source.notes].filter(Boolean).join(' · ');
    const a=find('a');
    a.removeAttribute('href');a.hidden=true;
    if(traced&&/^https?:\/\//i.test(source.sourceUrl)){a.href=source.sourceUrl;a.hidden=false;}
    find('small').textContent='Revision '+network.version.slice(0,12)+' · '+new Date(network.createdAt).toISOString().slice(0,10);
  };
  function open(route){
    if(!group.children.length)return;
    select.replaceChildren(...group.children.map(({userData:{corridor:r}})=>new Option(r.name,r.id)));
    if(route)select.value=route.id;
    select.onchange();dialog.showModal();
  }
  inspect.onclick=()=>open();
  function setEnabled(value){
    enabled=value;
    try{localStorage.setItem(key,value?'on':'off');}catch{}
    sync();
  }
  toggle.onclick=()=>setEnabled(!enabled);
  const fly=find('#corridor-fly');
  fly.onclick=()=>{
    const line=selected();
    if(!line||fly.disabled)return;
    const r=line.userData.corridor,points=ordered(r);
    const stops=points.map((p,i)=>({...p,label:i===0?'Start':i<points.length-1?'Waypoint':r.termination?'Termination':'Route end'}));
    dialog.close();
    earth.flight.start(stops,{name:r.name,corridor:r.id,version:network.version,traced:r.provenance.status==='source-traced'});
  };
  show.onclick=()=>{
    const line=selected();
    if(!line||toggle.disabled)return;
    dialog.close();setEnabled(true);
    if(highlight)highlight.userData.inspection=false;
    highlight=line;highlight.userData.inspection=true;until=performance.now()+6500;
    const pos=line.geometry.attributes.position,anchors=[],axis=new THREE.Vector3();
    for(let i=0;i<pos.count;i+=2){
      const p=new THREE.Vector3().fromBufferAttribute(pos,i);
      anchors.push(p);axis.add(p);
    }
    if(axis.lengthSq()<1e-6)axis.copy(anchors[0]);
    earth.frameWatch(null,axis.normalize(),anchors);
    earth.needsFrame=true;
  };
  function sync(){
    const blocked=!group.children.length||!earth.pathGroup.visible||earth.xray||earth.scientific||
      earth.onSurfacePick||earth.geology?.section||earth.geology?.curvedPath||earth.spatialLayer?.active||
      earth.spatialView?.active||earth.routeEditorEvidence||earth.watchInspection||earth.resolvedWatch||
      earth.sourceTarget||earth.sourcePulse?.draft;
    const available=!!earth.flight&&group.children.length&&!earth.onSurfacePick&&!earth.spatialView?.active&&
      !earth.routeEditorEvidence&&!earth.geology?.section&&!earth.geology?.curvedPath&&!earth.resolvedWatch;
    if(fly.disabled!==!available)fly.disabled=!available;
    const visible=enabled&&!blocked&&!earth.flightCursor;
    if(group.visible!==visible){
      group.visible=visible;earth.needsFrame=true;
      toggle.setAttribute('aria-pressed',String(visible));
    }
    if(toggle.disabled!==!!blocked)toggle.disabled=show.disabled=!!blocked;
    if(inspect.disabled!==!group.children.length)inspect.disabled=!group.children.length;
    if(highlight&&(!visible||earth.capturing||performance.now()>until)){
      highlight.userData.inspection=false;highlight=null;earth.needsFrame=true;
    }
  }
  async function load(version,current){
    if(version&&(version===network?.version||version===pending))return;
    const ticket=++serial;
    pending=version;network=null;
    if(dialog.open)dialog.close();
    earth.clear(group);sync();
    if(!version)return;
    try{
      const data=current?.version===version?current:(await api('routes?version='+encodeURIComponent(version))).network;
      if(ticket!==serial||data?.version!==version)return;
      for(const r of data.routes)earth.drawForecastPath(group,ordered(r),0x00cdff,.94,null,r);
      network=data;
    }catch(error){
      if(ticket===serial){earth.clear(group);console.warn('Route revision unavailable',error);}
    }finally{
      if(ticket===serial){pending=null;sync();}
    }
  }
  earth.corridors={group,load,sync,open,get version(){return network?.version;},
    get label(){return network?.routes.every(r=>r.provenance.status==='source-traced')?'traced routes':'illustrative routes';},
    evidence:()=>group.visible?network:null};
  sync();
}
