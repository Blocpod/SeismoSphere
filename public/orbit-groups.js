import {eventColor,markerMode} from './event-colors.js';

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

// The selector runs newest first, the scrubber oldest first. A rank is
// shared by all observations at one UTC instant, even after a live refresh.
export function groupSequence(rows){
 const starts=[],ranks=new Uint32Array(rows.length);
 for(let i=rows.length-1;i>=0;i--){
   if(rows[i].time!==rows[i+1]?.time)starts.push(i);
   else starts[starts.length-1]=i;
   ranks[i]=starts.length;
 }
 return {starts,ranks};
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
 const strip=document.createElement('section');
 strip.id='orbit-replay';strip.hidden=true;
 strip.setAttribute('aria-label','Group replay by earthquake time');
 strip.innerHTML=`<button data-run aria-label="Play group oldest first">▶</button>
  <label><span>Group replay</span><output></output><canvas width="840" height="48" aria-hidden="true"></canvas>
   <input type="range" min="1" step="1" aria-label="Group time, oldest to newest"></label>
  <button data-all>All</button>`;
 document.querySelector('.command-wrap').append(strip);
 const run=strip.querySelector('[data-run]'),bar=strip.querySelector('input'),all=strip.querySelector('[data-all]');
 const graph=strip.querySelector('canvas'),ctx=graph.getContext('2d');
 bar.title='One step per origin time. Bar height shows relative magnitude. The main timeline stays fixed.';
 const select=panel.querySelector('select'),back=panel.querySelector('[data-back]');
 const inspect=panel.querySelector('[data-inspect]'),volume=panel.querySelector('[data-volume]');
 volume.hidden=!earth.relief;
 let current;
 function pause(){
   if(!current)return;
   current.playing=false;current.next=null;current.first=null;
   run.textContent='▶';run.setAttribute('aria-label','Play group oldest first');
   strip.classList.remove('running');
 }
 function bind(group){
   Object.assign(group,groupSequence(group.rows));
   const rank=group.points.geometry.attributes.groupRank;
   rank.array.fill(0);
   group.indices.forEach((index,i)=>rank.setX(index,group.ranks[i]));
   rank.needsUpdate=true;
   group.interval=Math.max(130,Math.min(1400,24000/group.starts.length));
   bar.max=group.starts.length;
   run.disabled=earth.reduced||group.starts.length<2;
   bar.disabled=group.starts.length<2;
   group.index=null;
   group.mode=null;
 }
 function chart(group){
   const {rows,ranks,starts}=group;
   group.mode=markerMode(earth);
   const max=Math.max(1,...rows.map(r=>r.mag));
   ctx.clearRect(0,0,graph.width,graph.height);
   const step=graph.width/Math.max(1,starts.length-1);
   for(let i=0;i<rows.length;i++){
     const height=6+Math.max(0,rows[i].mag)/max*(graph.height-6);
     const x=(ranks[i]-1)*step,w=Math.max(2,Math.min(8,step*.7));
     ctx.fillStyle=eventColor(rows[i],group.mode);
     ctx.fillRect(x-w/2,graph.height-height,w,height);
   }
 }
 function seek(rank){
   const i=current.starts[rank-1];
   if(i===undefined)return;
   current.through=rank;select.selectedIndex=i;
   mark();earth.needsFrame=true;
 }
 function tick(now){
   if(!current?.playing)return;
   if(earth.reduced||document.hidden||earth.terrainOpen||document.querySelector('dialog[open]'))return pause();
   if(earth.targetCamera)return;
   if(current.next!=null&&now<current.next)return;
   const last=current.starts.length;
   const rank=current.through??last;
   if(current.first==null)current.first=rank===last?1:rank+1;
   seek(rank===last?1:rank+1);
   if(current.through===last)return pause();
   current.next=now+current.interval;
 }
 bar.oninput=()=>{pause();seek(bar.valueAsNumber);};
 all.onclick=()=>{
   pause();current.through=null;mark();earth.needsFrame=true;
 };
 run.onclick=()=>{
   if(current.playing)return pause();
   current.playing=true;
   run.textContent='Ⅱ';run.setAttribute('aria-label','Pause group replay');
   strip.classList.add('running');earth.needsFrame=true;
 };
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
 function close(restore=false){
   if(!current)return;
   const {prior}=current;
   pause();current.points.groupReplay=null;
   current=null;panel.hidden=target.hidden=strip.hidden=true;select.replaceChildren();
   if(earth.depthFrame?.overlap&&!restore)earth.resetDepthFrame();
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
   if(current.mode!==markerMode(earth))chart(current);
   if(current.index!==index||current.lastRank!==current.through){
     current.index=index;
     current.lastRank=current.through;
     const rank=current.through,count=rank==null?rows.length:rows.length-current.starts[rank-1];
     bar.value=rank??current.starts.length;
     const stamp=new Date(rows[index].time).toISOString().slice(5,19).replace('T',' ')+' UTC';
     bar.setAttribute('aria-valuetext',rank==null?'All earthquakes':stamp+' · '+count+' of '+rows.length);
     strip.querySelector('output').textContent=count+' / '+rows.length;
     all.disabled=rank==null;
     points.groupReplay={through:rank??current.starts.length,selected:indices[index],started:performance.now(),
       pulse:current.playing,interval:current.interval,first:current.first};
     panel.querySelector('strong').textContent='M'+rows[index].mag.toFixed(1)+' · '+rows[index].depth.toFixed(1)+' km';
     panel.querySelector('span').textContent=stamp;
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
     return new Option((row.place||row.id)+' · M'+row.mag.toFixed(1)+' · '+row.depth.toFixed(1)+' km · '+utc+' UTC · '+row.id,String(i));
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
   fill(rows,0);
   panel.style.width=width+'px';panel.style.left=((left+right-width)/2)+'px';
   panel.style.top=panelTop+'px';panel.hidden=false;
   strip.hidden=false;
   const inset=panelTop+panel.offsetHeight-top;
   const span=Math.min((right-left)/2-24,(bottom-top-inset)/2-24);
   const view=groupView(rows,focal,span,earth.controls.minDistance,eye.length());
   earth.focus(view,view.distance,false,{regional:true,depthFrame:{overlap:true,shiftY:-inset/2}});
   current={points,indices,rows,prior,probe:eye.clone(),bounds:earth.labelBounds,filters:JSON.stringify(earth.viewFilters)};
   bind(current);
   mark();earth.needsFrame=true;select.focus({preventScroll:true});
 }
 volume.onclick=async()=>{
   pause();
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
     openTerrain(earth,center,snapshot.events,snapshot.asOf,{overlap:snapshot,selectedId:id,
       replayTime:group.through?group.rows[select.selectedIndex].time:null,
       onInspect:id=>{
         if(current?.prior!==group.prior)return;
         const i=current.rows.findIndex(r=>r.id===id);
         if(i<0)return;
         select.selectedIndex=i;select.onchange();
       }});
   }finally{volume.disabled=false;}
 };
 back.onclick=()=>close(true);
 select.onchange=()=>{
   pause();
   if(current.through)current.through=current.ranks[select.selectedIndex];
   mark();earth.needsFrame=true;
 };
 inspect.onclick=()=>{
   if(!current||earth.points!==current.points)return close();
   const {rows,through,starts}=current,row=rows[select.selectedIndex];
   const members=through?rows.slice(starts[through-1]):rows;
   close();earth.onSelect(row,members.map(r=>r.id));
 };
 document.addEventListener('keydown',e=>{
   if(current&&e.key==='Escape'&&!document.querySelector('dialog[open],:popover-open')){
     e.stopPropagation();close(true);
   }
 },true);
 const canvas=earth.renderer.domElement;
 canvas.addEventListener('wheel',()=>close(),{capture:true,passive:true});
 canvas.addEventListener('pointerdown',e=>{
   if(!current)return;
   if(!e.isPrimary||earth.targetCamera)return close();
   pause();current.press={x:e.clientX,y:e.clientY};
 },true);
 const release=()=>{if(current)current.press=null;};
 canvas.addEventListener('pointercancel',release);
 canvas.addEventListener('pointerup',release);
 canvas.addEventListener('pointermove',e=>{
   const p=current?.press;
   if(p&&e.buttons&&Math.hypot(e.clientX-p.x,e.clientY-p.y)>6)close();
 },true);
 return {open,close,tick,get playing(){return !!current?.playing;},update(show,points){
   if(!current)return false;
   if(!show||current.bounds!==earth.labelBounds||earth.controls.autoRotate||earth.onRecordingFrame){close();return false;}
   if(current.points!==points){
     if(earth.viewFilters?.mode!=='live'||JSON.stringify(earth.viewFilters)!==current.filters){close();return false;}
     const selected=current.rows[select.selectedIndex].id;
     const group=retainedGroup(current.rows,points.userData.events,selected);
     if(!group){close();return false;}
     fill(group.rows,group.index);
     const priorRank=current.through;
     current={...current,points,indices:group.indices,rows:group.rows};
     bind(current);
     if(priorRank)current.through=current.ranks[group.index];
   }
   const disabled=earth.reduced||current.starts.length<2;
   if(run.disabled!==disabled)run.disabled=disabled;
   if(disabled&&current.playing)pause();
   mark();return true;
 }};
}
