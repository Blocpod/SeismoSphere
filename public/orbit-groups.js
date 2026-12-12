// Screen groups explain overlapping marks. They are independent of the
// model's geographic bins. A distance cap prevents the limb from combining
// unrelated marks on a long line of sight.
const rad=Math.PI/180;
const earthKm=6371.0088;
function chord(a,b){
 const dy=Math.sin((a.lat-b.lat)*rad/2),dx=Math.sin((a.lon-b.lon)*rad/2);
 return dy*dy+dx*dx*Math.cos(a.lat*rad)*Math.cos(b.lat*rad);
}
const cap=Math.sin(460/(2*earthKm))**2;

export function overlappingEvents(visible,events,bounds,mobile){
 const size=mobile?14:18,seeds=new Map(),groups=[];
 // Match the strongest seed in a neighborhood. Do not chain a long
 // coastline of events together just because adjacent symbols touch.
 for(const point of visible){
   const {x,y,index}=point,row=events[index];
   if(point.other||row.type!=='earthquake'||x<bounds.left||x>bounds.right||y<bounds.top||y>bounds.bottom)continue;
   const col=Math.floor(x/size),line=Math.floor(y/size);
   const key=line*65536+col;
   let group;
   for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++){
     const cell=seeds.get(key+j*65536+k);
     if(!cell)continue;
     for(const g of cell){
       if(group&&g.index>=group.index)break;
       if((g.x-x)**2+(g.y-y)**2<=size**2&&chord(events[g.index],row)<=cap){group=g;break;}
     }
   }
   if(!group){
     group={...point,members:[]};
     if(!seeds.has(key))seeds.set(key,[]);
     seeds.get(key).push(group);groups.push(group);
   }
   group.members.push(index);
 }
 return groups.filter(g=>g.members.length>=6).sort((a,b)=>b.members.length-a.members.length||a.index-b.index);
}

function groupCenter(rows){
 let x=0,y=0,z=0;
 for(const row of rows){
   const c=Math.cos(row.lat*rad);
   x+=c*Math.cos(row.lon*rad);z+=c*Math.sin(row.lon*rad);y+=Math.sin(row.lat*rad);
 }
 return {lat:Math.atan2(y,Math.hypot(x,z))/rad,lon:Math.atan2(z,x)/rad};
}

export function groupView(rows,focal,span,minDistance,maxDistance){
 const center=groupCenter(rows);
 let angle=0;
 for(const row of rows)angle=Math.max(angle,2*Math.asin(Math.sqrt(Math.min(1,chord(center,row)))));
 // Fit the real projected ring positions with room for the controls.
 const distance=1.009*(Math.cos(angle)+focal*Math.sin(angle)/Math.max(25,span));
 return {...center,distance:Math.min(maxDistance,Math.max(minDistance,distance))};
}

export function screenSnapshot(rows,center,asOf,filters){
 const times=rows.map(row=>row.time);
 const start=filters?.hours?asOf-filters.hours*3600000:Math.min(...times);
 return {
   schema:'seismosphere.overlap.v1',asOf,filters,
   provider:[...new Set(rows.map(r=>r.provider).filter(Boolean))].join(' + ')||'Catalog',
   center:{lat:center.lat,lon:center.lon},start,
   maxMagnitude:Math.max(...rows.map(r=>r.mag)),
   method:'Overlapping front-facing markers in a filtered globe view. Membership depends on camera and display size. This group is not a swarm detection.',
   events:rows
 };
}

export function retainedGroup(rows,events,selected){
 const indices=new Map(events.map((row,i)=>[row.id,i]));
 const current=rows.map(row=>indices.get(row.id)).filter(i=>i!==undefined&&events[i].type==='earthquake');
 if(current.length<2||!current.includes(indices.get(selected)))return null;
 current.sort((a,b)=>events[b].time-events[a].time||a-b);
 return {indices:current,rows:current.map(i=>events[i]),index:current.indexOf(indices.get(selected))};
}

export function setupGroupInspector(earth){
 const panel=document.createElement('section'),target=document.createElement('div');
 panel.className='orbit-group';panel.hidden=true;
 panel.setAttribute('aria-label','Overlapping earthquake markers');
 panel.innerHTML=`<div><strong></strong><span></span></div>
  <button data-volume>3D replay</button>
  <button data-back aria-label="Return to previous globe view">↶ Back</button>
  <select aria-label="Earthquakes at this zoom point"></select>
  <button data-inspect>Inspect ↗</button>`;
 target.className='orbit-target';target.hidden=true;
 target.setAttribute('aria-hidden','true');
 earth.container.append(target,panel);
 const select=panel.querySelector('select'),back=panel.querySelector('[data-back]');
 const inspect=panel.querySelector('[data-inspect]'),volume=panel.querySelector('[data-volume]');
 volume.hidden=!earth.relief;
 let current;
 function close(restore=false){
   if(!current)return;
   const {prior}=current;
   current=null;panel.hidden=target.hidden=true;select.replaceChildren();
   if(restore){
     earth.focus(prior,Math.max(earth.controls.minDistance,Math.min(earth.controls.maxDistance,prior.distance)),false,{regional:true});
     earth.renderer.domElement.focus({preventScroll:true});
   }
   earth.needsFrame=true;
 }
 function mark(){
   if(!current)return;
   const {points,rows,indices,probe}=current;
   const index=select.selectedIndex;
   if(current.index!==index){
     current.index=index;
     panel.querySelector('strong').textContent=(index+1)+' / '+rows.length;
     panel.querySelector('span').textContent=new Date(rows[index].time).toISOString().slice(5,19).replace('T',' ')+' UTC';
   }
   probe.fromBufferAttribute(points.geometry.attributes.position,indices[index]);
   const front=probe.dot(earth.camera.position)>probe.lengthSq();
   probe.project(earth.camera);
   const x=(1+probe.x)*earth.renderWidth/2,y=(1-probe.y)*earth.renderHeight/2;
   const {left,right,top,bottom}=earth.labelBounds;
   const hidden=!front||x<left||x>right||y<top||y>bottom||!!earth.targetCamera;
   if(target.hidden!==hidden)target.hidden=hidden;
   if(hidden||current.x===x&&current.y===y)return;
   current.x=x;current.y=y;
   target.style.transform='translate3d('+(x-18)+'px,'+(y-18)+'px,0)';
 }
 function fill(rows,index){
   select.replaceChildren(...rows.map((row,i)=>{
     const utc=new Date(row.time).toISOString().slice(5,19).replace('T',' ');
     return new Option('M'+row.mag.toFixed(1)+' · '+row.depth.toFixed(1)+' km · '+(row.place||row.id)+' · '+utc+' UTC · '+row.id,String(i));
   }));
   select.selectedIndex=index;
 }
 function open(points,members){
   if(earth.points!==points||earth.onSurfacePick||earth.selected||earth.xray)return;
   const events=points.userData.events;
   earth.pauseForGroup?.();
   const indices=members.slice().sort((a,b)=>events[b].time-events[a].time||a-b);
   const rows=indices.map(i=>events[i]),eye=earth.camera.position;
   const prior={lat:Math.asin(eye.y/eye.length())/rad,lon:Math.atan2(-eye.z,eye.x)/rad,distance:eye.length()};
   const {left,right,top,bottom}=earth.labelBounds;
   const reset=document.getElementById('event-filter-reset');
   const panelTop=Math.max(top+8,reset&&!reset.hidden?reset.offsetTop+reset.offsetHeight+4:0);
   const width=Math.min(386,right-left-12);
   const focal=earth.renderHeight*earth.camera.projectionMatrix.elements[5]/2;
   const span=Math.min((right-left)/2-24,(bottom-top)/2-(panelTop-top)-118);
   const view=groupView(rows,focal,span,earth.controls.minDistance,eye.length());
   fill(rows,0);
   panel.style.width=width+'px';panel.style.left=((left+right-width)/2)+'px';
   panel.style.top=panelTop+'px';panel.hidden=false;
   earth.focus(view,view.distance,false,{regional:true});
   current={points,indices,rows,prior,probe:eye.clone(),bounds:earth.labelBounds,filters:JSON.stringify(earth.viewFilters)};
   mark();earth.needsFrame=true;select.focus({preventScroll:true});
 }
 volume.onclick=async()=>{
   const group=current;
   if(!group||earth.points!==group.points)return close();
   const centerPoint=groupCenter(group.rows);
   const snapshot=screenSnapshot(group.rows,centerPoint,earth.asOf,earth.viewFilters);
   const id=group.rows[select.selectedIndex].id;
   volume.disabled=true;
   try{
     const {openTerrain}=await import('./terrain-inspector.js');
     const {swarmTerrainCenter}=await import('./terrain-profile.js');
     if(group!==current)return;
     const center=swarmTerrainCenter(snapshot,'Overlapping earthquakes');
     openTerrain(earth,center,snapshot.events,snapshot.asOf,{overlap:snapshot,selectedId:id});
   }finally{volume.disabled=false;}
 };
 back.onclick=()=>close(true);
 select.onchange=mark;
 inspect.onclick=()=>{
   if(!current||earth.points!==current.points)return close();
   const {rows}=current,row=rows[select.selectedIndex];
   close();earth.onSelect(row,rows.map(r=>r.id));
 };
 document.addEventListener('keydown',e=>{
   if(current&&e.key==='Escape'&&!document.querySelector('dialog[open],:popover-open')){
     e.stopPropagation();close(true);
   }
 },true);
 earth.controls.addEventListener('start',()=>close());
 return {open,close,update(show,points){
   if(!current)return false;
   if(!show||current.bounds!==earth.labelBounds||earth.controls.autoRotate){close();return false;}
   if(current.points!==points){
     if(earth.viewFilters?.mode!=='live'||JSON.stringify(earth.viewFilters)!==current.filters){close();return false;}
     const selected=current.rows[select.selectedIndex].id;
     const group=retainedGroup(current.rows,points.userData.events,selected);
     if(!group){close();return false;}
     fill(group.rows,group.index);
     current={...current,points,indices:group.indices,rows:group.rows,index:null};
   }
   mark();return true;
 }};
}
