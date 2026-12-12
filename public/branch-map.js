import {surfaceVector} from './section-geometry.js';
import {refreshedTarget} from './deep-context.js';

const colors=['#5efae5','#ffc177','#c39bff','#ff869f','#77bcff','#d3f886','#ff97e2','#65dbff'];
const radius=22;
const ns='http://www.w3.org/2000/svg';

export function branchSources(watches,events,cutoff){
 const counts=new Map();
 for(const watch of watches){
   if(['Null','Recent-rate'].includes(watch.engine))continue;
   for(const id of new Set(watch.sources))counts.set(id,(counts.get(id)??0)+1);
 }
 return events.filter(e=>counts.get(e.id)>1&&e.type==='earthquake'&&e.time<=cutoff&&e.time>=cutoff-30*86400000)
   .map(event=>({event,count:counts.get(event.id)}))
   .sort((a,b)=>b.count-a.count||b.event.mag-a.event.mag||b.event.time-a.event.time);
}

// Numbers identify targets, not their likelihood. A tie keeps both IDs.
export function branchRows(watches){
 let rank=0;
 return watches.map((watch,index)=>{
   if(!index||watch.modelMatch!==watches[index-1].modelMatch)rank=index+1;
   return {watch,rank,number:index+1,color:colors[index%colors.length]};
 });
}

// Rule names can repeat in a model run. Combine contributions within a
// single watch while preserving the distinction between zero and no entry.
export function branchFactors(watches){
 const rules=new Map();
 watches.forEach((watch,i)=>{
   for(const {rule,points} of watch.factors??[]){
     if(!Number.isFinite(points))continue;
     if(!rules.has(rule))rules.set(rule,Array(watches.length).fill(null));
     const row=rules.get(rule);
     row[i]=(row[i]??0)+points;
   }
 });
 return [...rules].map(([rule,scores])=>({rule,scores,changes:new Set(scores).size>1}))
   .sort((a,b)=>Number(b.changes)-Number(a.changes));
}

function factorTable(rows){
 const wrapper=document.createElement('section');
 wrapper.className='branch-factors';
 const table=document.createElement('table');
 const head=table.createTHead().insertRow();
 const column=(row,text,scope)=>{
   const th=document.createElement('th');th.scope=scope;th.textContent=text;row.append(th);return th;
 };
 column(head,'Rule points','col');
 for(const row of rows)column(head,row.number,'col').style.color=row.color;
 const factors=branchFactors(rows.map(row=>row.watch)),body=table.createTBody();
 if(!factors.length)return null;
 const changed=factors.filter(f=>f.changes).length;
 const toggle=document.createElement('button');
 toggle.type='button';
 function show(all){
   body.replaceChildren();
   for(const {rule,scores,changes} of factors){
     if(!all&&!changes)continue;
     const tr=body.insertRow();
     column(tr,rule,'row');
     for(const score of scores){
       const cell=tr.insertCell();
       cell.textContent=score??'—';
       if(changes&&score!==null&&score===Math.max(...scores.filter(Number.isFinite)))cell.className='high';
     }
   }
   toggle.hidden=!changed||changed===factors.length;
   toggle.setAttribute('aria-expanded',String(all));
   toggle.textContent=all?'Only differing rules':'Show all '+factors.length+' rules';
 }
 show(!changed);
 toggle.onclick=()=>show(toggle.getAttribute('aria-expanded')!=='true');
 const scroll=document.createElement('div');
 scroll.tabIndex=0;scroll.setAttribute('role','region');scroll.setAttribute('aria-label','Rule points by numbered target');
 scroll.append(table);
 wrapper.append(scroll,toggle);
 const note=document.createElement('small');
 note.textContent=(changed?'Highest points per differing rule highlighted. ':'All rule points match. ')+'Dash means absent. Scores are capped at 100.';
 wrapper.append(note);
 return wrapper;
}

// Displace labels only. The leader always ends at the projected watch center.
export function placeBranches(points,box,source){
 const taken=source?[source]:[];
 return points.map(({x,y})=>{
   if(x<box.left||x>box.right||y<box.top||y>box.bottom)return null;
   for(const d of [32,51,74,96,122]){
     for(let i=0;i<16;i++){
       const a=(i%2?-1:1)*Math.ceil(i/2)*Math.PI/8;
       const p={x:Math.round(x+Math.sin(a)*d),y:Math.round(y-Math.cos(a)*d)};
       if(p.x-radius<box.left||p.x+radius>box.right||p.y-radius<box.top||p.y+radius>box.bottom)continue;
       if(taken.some(t=>Math.hypot(p.x-t.x,p.y-t.y)<2*radius))continue;
       if(points.some(t=>Math.hypot(p.x-t.x,p.y-t.y)<radius+5))continue;
       taken.push(p);return p;
     }
   }
   return null;
 });
}

export function compareBranches(earth,event,watches,{inspect,back,request,copilot,previous,startTour=false,revealSurface}){
 const panel=document.querySelector('#selection'),list=document.createElement('section');
 list.className='branch-list';
 list.innerHTML=`<header><button class="secondary" data-back>‹ Source</button><strong></strong><button class="secondary" data-fit>Fit all</button></header>
   <p></p><div class="branch-tour">
     <button data-prev aria-label="Previous tour stop">‹</button><button data-play></button><button data-next aria-label="Next tour stop">›</button>
     <output hidden></output></div>
   <div class="branch-rows"></div><small>Model match is a rule score. Motion is illustrative. Select a target for its evidence.</small>`;
 panel.append(list);panel.scrollTop=0;
 list.querySelector('strong').textContent=watches.length===1?'1 target':watches.length+' targets';
 list.querySelector('p').textContent='⊕  M'+event.mag.toFixed(1)+' · '+event.depth.toFixed(1)+' km · '+event.place;
 const overlay=document.createElement('div');
 overlay.className='branch-map';
 const svg=document.createElementNS(ns,'svg');
 svg.setAttribute('aria-hidden','true');overlay.append(svg);
 earth.container.append(overlay);
 if(copilot)list.querySelector('.branch-rows').before(copilot.root);
 const rows=branchRows(watches);
 const point=(p,r)=>earth.camera.position.clone().fromArray(surfaceVector(p)).multiplyScalar(r);
 const source=point(event,1.018);
 const origin=document.createElementNS(ns,'g');
 origin.innerHTML='<circle r="9" fill="#092133" stroke="#c7faff" stroke-width="1.5"/><circle r="4" fill="#a7f7ff"/><path d="M0 -14V-7 M0 7V14 M-14 0H-7 M7 0H14" stroke="white"/>';
 svg.append(origin);
 const tour=list.querySelector('.branch-tour'),play=tour.querySelector('[data-play]'),caption=tour.querySelector('output');
 const cursor=earth.selectionGroup.children.find(c=>c.userData.inspectionCursor);
 const deep=!!(cursor&&earth.xray&&earth.camera.view?.enabled&&!earth.spatialView?.active);
 const first=deep?0:1;
 const depth=document.createElement('span');
 depth.className='branch-depth';depth.hidden=true;overlay.append(depth);
 let active=null,box,dirty=true,stop=null,playing=false,elapsed=0,last=null;
 const motion=()=>!earth.reduced&&!earth.scientific&&!earth.capturing;
 function emphasize(row){
   if(stop!==null)row=rows[stop-1]??null;
   if(active===row)return;
   active=row;
   for(const target of rows){
     const dim=!!row&&target!==row;
     for(const el of [target.button,target.pin,target.line])el.classList.toggle('dim',dim);
     if(target.rim)target.rim.material.opacity=dim?.18:1;
   }
   earth.needsFrame=true;
 }
 const saved=[];
 function tint(color,value){
   const original=color.clone();color.set(value);
   saved.push(()=>color.copy(original));
 }
 for(const row of rows){
   const {watch:f,number,color,rank}=row;
   const name=earth.watchRegion?.(f)??f.region;
   const button=document.createElement('button');
   button.type='button';
   button.innerHTML='<i></i><strong></strong><span></span><b></b><small></small>';
   button.querySelector('i').textContent=number;
   button.querySelector('strong').textContent=name;
   const route=f.routeProvenance?.[0]?.status;
   button.querySelector('span').textContent='M'+f.magnitude.min.toFixed(1)+'–'+f.magnitude.max.toFixed(1)+' · '+f.kind.replaceAll('-',' ')+(route?' · '+route:'');
   button.querySelector('b').textContent=f.modelMatch+'/100';
   button.querySelector('small').textContent='Rank '+rank;
   button.title=(f.factors??[]).map(factor=>factor.rule+' '+(factor.points>0?'+':'')+factor.points).join(' · ');
   list.querySelector('.branch-rows').append(button);
   const line=document.createElementNS(ns,'path'),pin=document.createElement('button');
   pin.type='button';pin.textContent=number;
   pin.setAttribute('aria-label','Inspect target '+number+' · '+name+' · model match '+f.modelMatch+'/100');
   pin.hidden=true;
   svg.append(line);overlay.append(pin);
   for(const el of [button,pin]){
     el.style.setProperty('--branch',color);
     el.onpointerenter=e=>{if(e.pointerType!=='touch')emphasize(row);};
     el.onfocus=()=>emphasize(row);
     el.onpointerleave=el.onblur=()=>emphasize(null);
     el.onclick=()=>{if(earth.branchView===view)inspect(f);};
   }
   line.setAttribute('stroke',color);
   Object.assign(row,{name,button,line,pin,center:point(f.center,1.035)});
   for(const mesh of earth.forecastGroup.children){
     const data=mesh.userData;
     if(data.forecast===f)tint(mesh.material.uniforms.tint.value,color);
     if(data.forecastPulse?.watch===f)tint(mesh.material.color,color);
     if(data.sourceRim===f){row.rim=mesh;tint(mesh.material.color,color);}
   }
   for(const segment of earth.pathGroup.children){
     if(segment.userData.watch!==f)continue;
     if(segment.userData.sourceHighlight)tint(segment.material.uniforms.tint.value,color);
     else if(segment.visible){segment.visible=false;saved.push(()=>{segment.visible=true;});}
   }
 }
 const factors=factorTable(rows);
 if(factors)list.querySelector('.branch-rows').after(factors);
 function fit(move=true){
   const scene=earth.container.getBoundingClientRect(),sheet=panel.getBoundingClientRect();
   box={...earth.labelBounds};
   box.top=Math.max(earth.mobile?80:55,box.top);
   if(sheet.width>scene.width*.58)box.bottom=Math.min(box.bottom,sheet.top-scene.top-8);
   else if(sheet.left-scene.left<scene.width/2)box.left=Math.max(box.left,sheet.right-scene.left+6);
   else box.right=Math.min(box.right,sheet.left-scene.left-6);
   if(move){
     if(stop===0)earth.focusDepth(event,box);
     else earth.focusBranches(event,stop===null?watches:[rows[stop-1].watch],box);
   }
   dirty=true;
 }
 const matrix=earth.camera.matrixWorld.clone(),projection=earth.camera.projectionMatrix.clone();
 function update(){
   if(panel.hidden||!list.isConnected||earth.selected?.id!==event.id||!earth.depthFrame?.comparison||
      !earth.forecastGroup.visible||!earth.pathGroup.visible||earth.geology?.section||earth.geology?.curvedPath){
     close();return;
   }
   const camera=earth.camera;
   if(playing&&!motion())pause();
   if(play.dataset.motion!==String(motion()))syncTour();
   if(playing&&!earth.targetCamera){
     const now=performance.now();
     elapsed+=Math.min(160,now-(last??now));last=now;
     if(stop===0){
       const t=Math.min(1,elapsed/1400);
       earth.seekDepth(event.depth*t*t*(3-2*t));
     }
     if(elapsed>=(stop===0?2400:3500)){
       if(stop===rows.length)replay();
       else visit(stop+1,true);
       return;
     }
   }else last=null;
   if(!dirty&&stop!==0&&matrix.equals(camera.matrixWorld)&&projection.equals(camera.projectionMatrix))return;
   matrix.copy(camera.matrixWorld);projection.copy(camera.projectionMatrix);dirty=false;
   const {clientWidth:w,clientHeight:h}=earth.container;
   const project=pos=>{
     if(!earth.xray&&pos.dot(camera.position)<pos.length())return {x:Infinity,y:Infinity};
     const p=pos.clone().project(camera);
     return {x:(1+p.x)*w/2,y:(1-p.y)*h/2};
   };
   const p=project(stop===0?source.clone().normalize():source);
   const visible=p.x>=box.left&&p.x<=box.right&&p.y>=box.top&&p.y<=box.bottom;
   origin.style.display=visible?'':'none';
   if(visible)origin.setAttribute('transform','translate('+p.x+' '+p.y+')');
   if(stop===0){
     const q=project(cursor.position);
     depth.hidden=q.x<box.left||q.x>box.right||q.y<box.top||q.y>box.bottom;
     depth.textContent=(event.depth*earth.probeFraction).toFixed(1)+' km';
     const x=Math.max(box.left,Math.min(box.right-86,q.x-42));
     depth.style.transform='translate('+Math.round(x)+'px,'+Math.round(q.y>box.bottom-44?q.y-40:q.y+14)+'px)';
   }
   const points=rows.map(row=>stop===null||row.number===stop?project(row.center):{x:Infinity,y:Infinity}),places=placeBranches(points,box,p);
   rows.forEach(({pin,line},i)=>{
     const label=places[i],p=points[i];
     pin.hidden=!label;
     if(!label){line.removeAttribute('d');return;}
     pin.style.transform='translate('+(label.x-radius)+'px,'+(label.y-radius)+'px)';
     line.setAttribute('d','M'+p.x.toFixed(1)+' '+p.y.toFixed(1)+' L'+label.x+' '+label.y);
   });
 }
 function close(retainFrame=false){
   if(earth.branchView!==view)return;
   earth.controls.removeEventListener('start',pause);
   if(retainFrame)view.resume={elapsed,fraction:earth.probeFraction};
   if(stop===0)earth.seekDepth(event.depth);
   if(stop!==null)finishPaths();
   view.scrollTop=panel.scrollTop;
   view.focus=list.contains(document.activeElement)?document.activeElement:null;
   earth.branchView=null;
   earth.updateSourceHalos();
   if(event.depth<=300){
     for(const line of earth.pathGroup.children)if(line.userData.sourceHighlight)line.visible=false;
     for(const row of rows)if(row.rim)row.rim.visible=false;
   }
   if(!retainFrame&&earth.depthFrame?.comparison){
     earth.targetCamera=null;earth.cameraMove=null;earth.resetDepthFrame();
   }
   for(const restore of saved)restore();
   for(const row of rows)if(row.rim)row.rim.material.opacity=1;
   list.remove();overlay.remove();earth.needsFrame=true;
 }
 const paths=rows.map(({watch})=>earth.pathGroup.children.filter(line=>
   line.userData.sourceHighlight&&line.userData.watch===watch&&line.userData.flow)).filter(group=>group.length);
 const illuminated=new Set(paths.map(group=>group[0].userData.watch));
 function light(f){
   if(!motion()||!illuminated.has(f)||stop!==null&&active?.watch!==f)return 0;
   const t=(performance.now()-earth.routeHighlightStart-2200)/950;
   return t<0||t>1?0:Math.sin(Math.PI*t)**2;
 }
 function syncTour(){
   play.dataset.motion=String(motion());
   list.classList.toggle('at-depth',stop===0);
   play.textContent=playing?'Ⅱ  Pause tour':!motion()?'Step through':stop===null?'▶  3D path tour':'▶  Resume tour';
   caption.hidden=stop===null;
   tour.style.setProperty('--accent',rows[stop-1]?.color??'#86eeff');
   caption.textContent=stop===null?'':stop===0?'Source depth · '+event.depth.toFixed(1)+' km':
     '#'+stop+' / '+rows.length+' · '+active.name+' · '+active.watch.modelMatch+'/100';
   for(const row of rows){
     row.button.classList.toggle('in-tour',row.number===stop);
     if(row.rim)row.rim.material.opacity=stop!==null&&row.number!==stop ? .055 : active&&active!==row ? .18 : 1;
   }
 }
 function pause(){
   if(!playing)return;
   playing=false;last=null;syncTour();
   if(stop===0&&!motion())earth.seekDepth(event.depth);
 }
 function finishPaths(){
   earth.routeHighlights=paths;
   earth.routeHighlightStart=performance.now()-3200;
   earth.advanceRouteHighlights();
 }
 function visit(number,auto=false,restore=false){
   if(stop===0)earth.seekDepth(event.depth);
   finishPaths();
   stop=number;playing=auto&&motion();elapsed=0;last=null;
   depth.hidden=true;
   emphasize(null);syncTour();
   if(!restore)fit();
   if(stop===0)earth.seekDepth(playing?0:event.depth);
   else if(!restore){
     earth.routeHighlights=paths.filter(group=>group[0].userData.watch===active.watch);
     earth.routeHighlightStart=performance.now()+(earth.targetCamera?620:0);
     earth.advanceRouteHighlights();
   }
   dirty=true;earth.needsFrame=true;
 }
 const view={fit,update,close,event,watches,request,copilot,light,get stop(){return stop;},get playing(){return playing;},
   pickable:f=>stop===null?watches.includes(f):active?.watch===f,
   opacity:f=>stop!==null?(f&&active?.watch===f?1:.035):!f||!watches.includes(f) ? .08 : !active||active.watch===f ? 1 : .19,
   evidence:()=>({source:event.id,tour:stop===null?null:{stop,playing},targets:rows.map(({watch,number,color,rank})=>({key:watch.key,number,color,rank,modelMatch:watch.modelMatch})),highlight:active?.number??null})};
 earth.branchView=view;
 earth.updateSourceHalos();
 list.querySelector('[data-back]').onclick=()=>{close();back();};
 function replay(){
   if(stop===0)earth.seekDepth(event.depth);
   stop=null;playing=false;depth.hidden=true;
   emphasize(null);syncTour();
   fit();
   earth.routeHighlightStart=performance.now();
   earth.routeHighlights=paths;
   earth.advanceRouteHighlights();
 };
 list.querySelector('[data-fit]').onclick=replay;
 earth.controls.addEventListener('start',pause);
 tour.querySelector('[data-prev]').onclick=()=>visit(stop===null||stop===first?rows.length:stop-1);
 function next(){visit(stop===null||stop===rows.length?first:stop+1);}
 tour.querySelector('[data-next]').onclick=next;
 play.onclick=()=>{
   if(playing)pause();
   else if(!motion())next();
   else if(stop===null)visit(first,true);
   else if(stop===0&&earth.probeFraction===1&&elapsed===0)visit(0,true);
   else {playing=true;last=null;syncTour();earth.needsFrame=true;}
 };
 if(previous){
   fit(false);
   if(previous.stop!==null){
     const target=refreshedTarget(watches,event,previous.watches[previous.stop-1]);
     if(target||previous.stop===0&&deep){
       visit(target?watches.indexOf(target)+1:0,previous.playing,true);
       elapsed=previous.resume?.elapsed??0;
       if(stop===0)earth.seekDepth((previous.resume?.fraction??1)*event.depth);
     }
     else replay();
   }else syncTour();
   panel.scrollTop=previous.scrollTop;
   if(previous.focus?.isConnected)previous.focus.focus({preventScroll:true});
   previous=null;
 }else{
   if(startTour){
     visit(first,true);
     if(revealSurface&&stop===0&&playing)view.arrival=earth.targetCamera;
   }
   else replay();
   list.querySelector('[data-back]').focus({preventScroll:true});
 }
}
