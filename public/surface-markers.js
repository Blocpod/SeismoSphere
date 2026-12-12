import {overlappingEvents,setupGroupInspector} from './orbit-groups.js';
import {eventColor,markerMode,ringTilt} from './event-colors.js';

// Use the exact rendered catalog, so a jump cannot silently escape the
// current observation cutoff, search, magnitude or depth filter.
const criteria=[['strongest','mag'],['deepest','depth'],['newest','time']];
export function canVisit(event){
 return event.type==='earthquake'&&Number.isFinite(event.mag)&&Number.isFinite(event.depth)&&
   Number.isFinite(event.time)&&Number.isFinite(event.lat)&&Number.isFinite(event.lon);
}
export function eventDestinations(events){
 const result={strongest:null,deepest:null,newest:null};
 for(const event of events){
   if(!canVisit(event))continue;
   for(const [name,field] of criteria){
     const other=result[name];
     if(!other||event[field]>other[field]||event[field]===other[field]&&event.time>other.time)result[name]=event;
   }
 }
 return result;
}

// Keep the marker footprint in CSS pixels. A small phone can still fill the
// screen with a regional view, so use projected Earth size, not device type.
export function surfaceScale(camera,height){
 const d2=camera.position.lengthSq();
 const diameter=height*camera.projectionMatrix.elements[5]/Math.sqrt(Math.max(.01,d2-1));
 return Math.min(1,Math.max(.63,diameter/570));
}

// The camera projection already excludes the far side. Omit markers under
// the permanent panels too, keeping all members of a crowded group.
export function eventsInView(visible,events,{left,right,top,bottom}){
 return visible.filter(p=>p.x>=left&&p.x<=right&&p.y>=top&&p.y<=bottom)
   .map(p=>events[p.index]);
}

// The main point buffer is sorted strongest first. Compare with the leading
// earthquake in each nearby cell. The size calculation follows eventPoints.
export function surfaceLayout(points,camera,width,height,enhance=true){
 const {position,eventKind,pointSize,emphasis,compact,ringGain,deepEvent}=points.geometry.attributes;
 const project=camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse).elements;
 const scale=surfaceScale(camera,height),focal=height*camera.projectionMatrix.elements[5]*.5;
 const eye=camera.position,grid=new Map(),visible=[],cell=24,cols=Math.ceil(width/cell)+6;
 const occupancy=new Map();
 const separationLimit=16+32*Math.min(1,Math.max(0,(eye.length()-1.5)/1.5));
 emphasis.array.fill(1);
 compact?.array.fill(1);
 ringGain?.array.fill(0);
 for(let i=0;i<position.count;i++){
   if(points.groupReplay){
     const rank=points.geometry.attributes.groupRank.getX(i);
     if(!rank||rank>points.groupReplay.through)continue;
   }
   const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
   if(x*eye.x+y*eye.y+z*eye.z<=x*x+y*y+z*z)continue;
   const w=project[3]*x+project[7]*y+project[11]*z+project[15];
   const u=(project[0]*x+project[4]*y+project[8]*z+project[12])/w;
   const v=(project[1]*x+project[5]*y+project[9]*z+project[13])/w;
   if(w<=0||Math.abs(u)>1||Math.abs(v)>1)continue;
   const px=(1+u)*width/2,py=(1-v)*height/2;
   const id=Math.floor(px/cell)+Math.floor(py/cell)*cols;
   // Accumulate nearby projected symbols first. Both the leading event
   // and later, smaller aftershocks need to know the local crowding.
   const point={index:i,id,x:px,y:py,w};
   if(compact&&eventKind.getX(i)===0){
     const bucket=occupancy.get(id);
     if(bucket)bucket.push(point);else occupancy.set(id,[point]);
   }
   visible.push(point);
 }
 for(const point of visible){
   const {index:i,id,x:px,y:py,w}=point;
   const size=pointSize.getX(i);
   const t=Math.max(0,Math.min(1,(size-.029)/.031)),strength=t*t*(3-2*t);
   const deep=deepEvent?.getX(i);
   const diameter=Math.min(14+270*size+38*strength,Math.max(deep?17:0,8+31*strength,size*focal/w*(1+.82*strength)));
   const lens=Math.min(1,Math.max(0,(size-.037)/.011));
   const amount=eventKind.getX(i)===0?lens*lens*(3-2*lens):0;
   const spread=1+.23*amount;
   const base=diameter*(1+(scale-1)*(.55+.45*strength))*spread*.49;
   const enhancePoint=enhance&&ringGain&&eventKind.getX(i)===0&&occupancy.get(id)?.length<40;
   let weight=1,density=0,nearest=Infinity;
   for(let j=-2;j<=2;j++)for(let k=-2;k<=2;k++){
     const key=id+j*cols+k,p=grid.get(key);
     // A dense cell already rules out enlarging nearby small symbols.
     // Bound work per event even in a month of overlapping aftershocks.
     const sparse=enhancePoint&&nearest>base*base&&Math.abs(j)<=1&&Math.abs(k)<=1;
     if(compact&&(amount>0?density<40:sparse)){
       const nearby=occupancy.get(key);
       if(!amount&&nearby?.length>=40)nearest=0;
       else if(nearby)for(const q of nearby){
         const d2=(q.x-px)**2+(q.y-py)**2;
         if(q!==point)nearest=Math.min(nearest,d2);
         if(!amount){
           if(nearest<=base*base)break;
           continue;
         }
         density+=Math.max(0,1-d2/2304);
         if(density>=40)break;
       }
     }
     if(p){
       const spacing=Math.min(separationLimit,Math.max(12*scale,.92*(base+p.r)));
       weight=Math.min(weight,((p.x-px)**2+(p.y-py)**2)/(spacing*spacing));
     }
   }
   weight=Math.sqrt(weight);
   emphasis.setX(i,weight);
   const crowd=Math.max(0,Math.min(1,(density-5)/35));
   const factor=1-amount*crowd*(.48+.38*(1-weight));
   compact?.setX(i,factor);
   // Include weaker neighbors when measuring space for a second ring.
   let gain=0;
   if(enhancePoint&&density<10){
     const room=Math.max(0,Math.min(1,(Math.sqrt(nearest)-base)/(8+8*amount)));
     gain=room*room*(3-2*room)*Math.min(1,(10-density)/6)*weight;
     ringGain.setX(i,gain);
   }
   const radius=base*factor*(1+gain*(.82-.62*strength));
   const glass=Math.max(amount,gain*.78);
   point.space=weight;point.r=Math.max(4,radius*(.48+.52*weight));point.other=eventKind.getX(i)!==0;
   if(eventKind.getX(i)===0){
     if(!grid.has(id))grid.set(id,point);
     // Keep the ellipse in CSS pixels alongside the existing label layout.
     // In camera space p = normal * length(position) + origin. Removing
     // the component parallel to p projects that normal into the image.
     if(glass>.2&&weight>.35&&radius>9){
       const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
       const m=camera.matrixWorldInverse.elements;
       const a=m[0]*x+m[4]*y+m[8]*z,b=m[1]*x+m[5]*y+m[9]*z,c=m[2]*x+m[6]*y+m[10]*z;
       const vx=a+m[12],vy=b+m[13],vz=c+m[14];
       const dot=a*vx+b*vy+c*vz,v2=vx*vx+vy*vy+vz*vz;
       const facing=Math.min(1,Math.max(0,-dot/Math.sqrt((a*a+b*b+c*c)*v2)));
       const ax=a-vx*dot/v2,ay=b-vy*dot/v2;
       const tilt=glass*(1-facing)*ringTilt;
       const k=Math.sqrt(tilt/(1-tilt))/Math.max(.001*Math.hypot(a,b,c),Math.hypot(ax,ay));
       const u=Math.min(1,Math.max(0,(weight-.08)/.87));
       point.ring={ax:ax*k,ay:-ay*k,diameter:radius/.49*(.65+.35*u*u*(3-2*u))};
     }
   }
 }
 emphasis.needsUpdate=true;
 if(compact)compact.needsUpdate=true;
 if(ringGain)ringGain.needsUpdate=true;
 return visible;
}

// Probe the diagonals first, then the open space around the outside of
// dense clusters. Keep the full 54 × 44 tap target clear, including near
// the limb where much of the available room lies beyond the globe.
const directions=[[1,-1],[-1,-1],[1,1],[-1,1],[1,0],[-1,0],[0,-1],[0,1]];
for(const radius of [1.35,1.72,2.08]){
 for(let i=0;i<24;i++){
   const angle=i*Math.PI/12;
   directions.push([radius*Math.cos(angle),radius*Math.sin(angle)]);
 }
}
export function placeMagnitudes(visible,events,bounds,obstacles,mobile,groups=[],magnitudes=true){
 const placed=[],boxes=obstacles.slice(),limit=mobile?3:5;
 const groupLimit=mobile?1:2;
 if(!magnitudes&&!groups.length)return [];
 let counts=0,labels=0;
 const candidates=groups.length?[
   ...(mobile?groups:[]),
   ...(magnitudes?visible.filter(q=>events[q.index].mag>=4):[]),
   ...(mobile?[]:groups)
 ]:visible;
 for(const p of candidates){
   const event=events[p.index];
   if(p.members){
     if(counts===groupLimit)continue;
   }else if(event.mag<4||labels===limit){
     if(!groups.length)break;
     continue;
   }
   if(p.other||(!p.members&&p.space<.67)||p.x<bounds.left||p.x>bounds.right||p.y<bounds.top||p.y>bounds.bottom)continue;
   if(placed.some(q=>Math.hypot(p.x-q.x,p.y-q.y)<(p.members||q.members?42:mobile?82:108)))continue;
   const offset=Math.round(p.r+10);
   const halfWidth=p.members&&event.mag>=4?48:28;
   for(const [dx,dy] of directions){
     const cx=Math.round(p.x+dx*(offset+30)),cy=Math.round(p.y+dy*(offset+17));
     if(Math.hypot(cx-p.x,cy-p.y)>(mobile?95:132))continue;
     const left=cx-halfWidth,right=cx+halfWidth,top=cy-22,bottom=cy+22;
     if(left<bounds.left||right>bounds.right||top<bounds.top||bottom>bounds.bottom)continue;
     if(boxes.some(b=>b.left<right&&b.right>left&&b.top<bottom&&b.bottom>top))continue;
     if(visible.some(q=>q.x+q.r>left&&q.x-q.r<right&&q.y+q.r>top&&q.y-q.r<bottom))continue;
     // Never draw a leader through another magnitude badge or through a
     // different prominent epicenter. The end of a line is hidden by its label.
     const x=cx-p.x,y=cy-p.y,d=x*x+y*y;
     const crosses=(a,b,r)=>{
       const u=((a-p.x)*x+(b-p.y)*y)/d;
       return u>0&&u<1&&(a-p.x-u*x)**2+(b-p.y-u*y)**2<r*r;
     };
     if(placed.some(q=>crosses(q.cx,q.cy,29))||
        visible.some(q=>q!==p&&q.space>.5&&(!p.members||!p.members.includes(q.index))&&crosses(q.x,q.y,Math.min(8,q.r*.46))))continue;
     if(p.members)counts++;else labels++;
     placed.push({...p,event,cx,cy});
     boxes.push({left,right,top,bottom});
     break;
   }
 }
 return placed;
}

export class SurfaceMarkers{
 constructor(earth){
   this.earth=earth;
   this.inspector=setupGroupInspector(earth);
   this.groups=true;
   this.enhance=true;
   try{this.enhance=localStorage.getItem('seismosphere-ring-detail')!=='off';}catch{}
   try{this.groups=localStorage.getItem('seismosphere-overlap-labels')!=='off';}catch{}
   this.root=document.createElement('div');
   this.root.className='magnitude-labels';
   this.root.hidden=true;
   earth.container.append(this.root);
   this.filters=document.querySelector('#event-filter-reset');
   this.enabled=true;
   try{this.enabled=localStorage.getItem('seismosphere-magnitude-labels')!=='off';}catch{}
 }
 pickRing(pointer,rect){
   const e=this.earth;
   if(!this.layout||this.layout!==e.points||!this.layout.visible||!e.eventGroup.visible||
      e.xray||e.scientific||e.spatialView?.active||e.targetCamera||
      !this.view.equals(e.camera.matrixWorld)||!this.projection.equals(e.camera.projectionMatrix))return null;
   // This fallback runs only after all epicenter, volcano and station picks.
   // Hit the painted bands, never the empty corners of a point sprite.
   const pad=pointer.pointerType==='touch'?4:2.5;
   const hits=[];
   for(const p of this.rings){
     if(this.layout.groupReplay){
       const rank=this.layout.geometry.attributes.groupRank.getX(p.index);
       if(!rank||rank>this.layout.groupReplay.through)continue;
     }
     const {ax,ay,diameter}=p.ring;
     const x=pointer.clientX-rect.left-p.x,y=pointer.clientY-rect.top-p.y;
     const r=Math.hypot(x,y,x*ax+y*ay);
     const distance=Math.min(Math.abs(r-.32*diameter),Math.abs(r-.46*diameter));
     if(distance<=pad)hits.push({event:this.layout.userData.events[p.index],distance});
   }
   if(!hits.length)return null;
   hits.sort((a,b)=>a.distance-b.distance);
   return {event:hits[0].event,ids:hits.map(hit=>hit.event.id)};
 }
 toggleGroups(){
   this.groups=!this.groups;
   try{localStorage.setItem('seismosphere-overlap-labels',this.groups?'on':'off');}catch{}
   this.earth.needsFrame=true;
 }
 toggle(){
   this.enabled=!this.enabled;
   try{localStorage.setItem('seismosphere-magnitude-labels',this.enabled?'on':'off');}catch{}
   this.earth.needsFrame=true;
 }
 update(){
   const e=this.earth,{points,camera}=e;
   if(!points?.visible||!points.userData.projection||e.xray||!e.eventGroup.visible||e.scientific||e.spatialView?.active){
     if(this.visiblePoints){
       this.visiblePoints=null;
       this.onViewChange?.();
     }
     this.inspector.update(false);
     if(!this.root.hidden)this.root.hidden=true;
     this.layout=null;
     return;
   }
   camera.updateMatrixWorld();
   const attr=points.geometry.attributes.position;
   const width=e.renderWidth,height=e.renderHeight;
   if(!width||!height)return;
   const show=(this.enabled||this.groups)&&!e.onSurfacePick&&!e.watchInspection&&!e.selected&&!e.resolvedWatch&&!e.spatialLayer?.active&&!e.travelPoints?.length&&!e.selectionGroup.children.length;
   const volcanoes=[e.volcanoActivity,e.weeklyVolcanoes,e.nasaVolcanoes,e.volcanoes].map(layer=>layer?.group.visible&&layer.group.children[0]?.geometry.attributes.position).filter(Boolean);
   const filtered=this.filters&&!this.filters.hidden;
   const inspecting=this.inspector.update(show&&this.groups,points);
   const hud=e.sequenceHud;
   const key=[attr.version,width,height,show,inspecting,points.groupReplay?.through,this.enabled,this.groups,!!e.targetCamera,markerMode(e),e.expanded,e.labelsEnabled,e.plates.visible,filtered,hud?.hidden,...volcanoes.map(a=>a.id+'-'+a.version)].join('|');
   if(this.layout===points&&this.key===key&&this.view.equals(camera.matrixWorld)&&this.projection.equals(camera.projectionMatrix))return;
   this.layout=points;this.key=key;
   (this.view??=camera.matrixWorld.clone()).copy(camera.matrixWorld);
   (this.projection??=camera.projectionMatrix.clone()).copy(camera.projectionMatrix);
   const visible=surfaceLayout(points,camera,width,height,this.enhance);
   this.visiblePoints=visible;
   this.onViewChange?.();
   this.rings=visible.filter(p=>p.ring);
   e.orbitalScale=surfaceScale(camera,height);
   if(!show||inspecting){this.root.hidden=true;return;}
   const bounds={...e.labelBounds};
   bounds.top+=e.mobile?7:12;bounds.bottom-=e.mobile?4:6;
   const obstacles=[],point=camera.position.clone();
   if(hud&&!hud.hidden){
     const box=hud.getBoundingClientRect(),origin=e.container.getBoundingClientRect();
     obstacles.push({left:box.left-origin.left,right:box.right-origin.left,top:box.top-origin.top,bottom:box.bottom-origin.top});
   }
   if(e.mobile){
     const box=e.coordinates?.parentElement;
     if(box?.offsetWidth)obstacles.push({left:box.offsetLeft,right:box.offsetLeft+box.offsetWidth,
       top:box.offsetTop,bottom:box.offsetTop+box.offsetHeight});
   }
   if(filtered)bounds.top=Math.max(bounds.top,118);
   for(const positions of volcanoes)for(let i=0;i<positions.count;i++){
     point.fromBufferAttribute(positions,i);
     if(point.dot(camera.position)<=point.lengthSq())continue;
     point.project(camera);
     const x=(1+point.x)*width/2,y=(1-point.y)*height/2;
     obstacles.push({left:x-11,right:x+11,top:y-11,bottom:y+11});
   }
   if(e.labelsEnabled&&e.plates.visible)for(const {p} of e.labelPoints){
     if(p.dot(camera.position)<=1.32)continue;
     const v=p.clone().project(camera),x=(1+v.x)*width/2,y=(1-v.y)*height/2;
     if(x<bounds.left+52||x>bounds.right-52||y<bounds.top+12||y>bounds.bottom-12)continue;
     const halfWidth=e.mobile?46:59,halfHeight=e.mobile?9:14;
     obstacles.push({left:x-halfWidth,right:x+halfWidth,top:y-halfHeight,bottom:y+halfHeight});
   }
   const events=points.userData.events;
   const groups=this.groups&&!e.targetCamera?overlappingEvents(visible,events,bounds,e.mobile):[];
   const placements=placeMagnitudes(visible,events,bounds,obstacles,e.mobile,groups,this.enabled);
   this.root.hidden=!placements.length;
   for(let i=0;i<Math.max(this.root.children.length,placements.length);i++){
     let button=this.root.children[i];
     const hit=placements[i];
     if(!hit){button.hidden=true;continue;}
     if(!button){
       button=document.createElement('button');
       button.innerHTML='<i></i><span></span>';
       button.onclick=()=>{
         if(e.onSurfacePick||this.layout!==e.points)return;
         if(button.members)this.inspector.open(this.layout,button.members);
         else e.onSelect(button.event);
       };
       this.root.append(button);
     }
     const {event,x,y,cx,cy}=hit;
     button.hidden=false;
     button.members=hit.members;
     button.toggleAttribute('data-group',!!hit.members);
     if(hit.members){
       const n=hit.members.length;
       button.event=null;
       button.lastChild.textContent=event.mag>=4?'M'+event.mag.toFixed(1)+' · '+n:String(n);
       const title='Zoom to '+n+' overlapping earthquakes · largest M'+event.mag.toFixed(1)+' · '+event.place;
       button.title=title;button.setAttribute('aria-label',title);
       button.removeAttribute('data-deep');
     }else if(button.event!==event){
       button.event=event;
       button.lastChild.textContent='M'+event.mag.toFixed(1);
       button.toggleAttribute('data-deep',event.depth>300);
       const title=button.lastChild.textContent+' · '+event.place+' · '+event.depth.toFixed(1)+' km deep';
       button.title=title;button.setAttribute('aria-label','Inspect '+title);
     }
     button.style.setProperty('--tone',hit.members?'#92f3ff':eventColor(event,markerMode(e)));
     const wide=!!hit.members&&event.mag>=4;
     button.style.width=wide?'94px':'54px';
     button.style.transform='translate3d('+(cx-(wide?47:27))+'px,'+(cy-22)+'px,0)';
     button.firstChild.style.width=Math.max(0,Math.hypot(x-cx,y-cy)-hit.r)+'px';
     button.firstChild.style.transform='rotate('+Math.atan2(y-cy,x-cx)+'rad)';
   }
 }
}
